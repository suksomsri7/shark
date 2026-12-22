// ops/salary-profile-write.ts — ตั้งเงินเดือนพนักงาน (ใบ HRAPI-7 · P8) — tier 3 · เสนอให้คนยืนยันเท่านั้น · ด่าน = ปุ่มบันทึกของหน้าเงินเดือน
//   🔴 ไม่รับเลขผู้เสียภาษี · เลขประกันสังคม · บัญชีธนาคาร (มติผู้คุม: ช่องอ่อนไหวรอใบอื่น) — ส่งมา = 422 · รูปแบบค่าจ้างรายวัน/รายชั่วโมงไม่มีบนหน้าจอ จึงไม่รับ
//   ช่องที่ไม่ส่ง = คงเดิม (รวมเลขผู้เสียภาษีที่เก็บไว้) · การอ่าน-เทียบ-เขียนอยู่ใต้ล็อกแถวเดียวกัน (setSalaryProfileAs) ⇒ สองคนแก้พร้อมกันไม่ทับกัน
import { z } from "zod";
import { hrExpected, hrOpViewer } from "../actor";
import { bahtTh, change, defineHrOp, line, payView, typed, type HrApiOp, type HrCardLine, type HrTargetCtx } from "../op";
import { info, isPerson, must, refuse, targetOf } from "../payroll-card";
import { ctxOf } from "../read-scope";
import { serializeSalarySaved } from "../serialize-payroll-write";
import { BASE_SALARY_REQUIRED_TH, salaryProfileNowAs, setSalaryProfileAs, type SalaryProfileNow } from "../../payroll-gated";

const INT4 = 2_147_483_647;
const now = async (c: HrTargetCtx) => salaryProfileNowAs(c.ctx, await hrOpViewer(c.actor), { employeeId: c.params.employeeId ?? "" });
const ENDED_TH = "พนักงานคนนี้พ้นสภาพแล้ว — หน้าเงินเดือนไม่เปิดให้ตั้งเงินเดือน";
const otTh = (v: number | null): string => (v === null ? "คิดจากค่าจ้างตามกฎหมาย" : `${bahtTh(v)} ต่อชั่วโมง`);

/** ทุกช่องของคนนี้ เดิม → ใหม่ (ช่องที่ไม่ส่ง = บอกค่าที่คงไว้) */
function profileLines(i: Record<string, unknown>, p: SalaryProfileNow): HrCardLine[] {
  const row = (f: string, label: string, was: string | null, next: string | null): HrCardLine => (i[f] === undefined ? info(p.exists ? `${label}: ${was} (คงเดิม)` : `${label}: ${was} (ค่าเริ่มต้น)`) : p.exists ? change(f, label, was, next) : line(f, label, next));
  const pay = p.payType === "MONTHLY" ? [] : [info(`ระวัง: คนนี้ตั้งเป็นค่าจ้าง${p.payType === "DAILY" ? "รายวัน" : "รายชั่วโมง"} — รอบจ่ายยังไม่รองรับ`)];
  return [
    row("baseSalarySatang", "เงินเดือนต่อเดือน", bahtTh(p.baseSalarySatang), bahtTh(i.baseSalarySatang as number)),
    row("ssoEligible", "หักประกันสังคม", p.ssoEligible ? "หัก" : "ไม่หัก", i.ssoEligible ? "หัก" : "ไม่หัก"),
    row("spouse", "ลดหย่อนคู่สมรส", p.spouse ? "มี" : "ไม่มี", i.spouse ? "มี" : "ไม่มี"),
    row("children", "ลดหย่อนบุตร", `${p.children} คน`, `${String(i.children)} คน`),
    row("otHourlyRateSatang", "อัตรา OT", otTh(p.otHourlyRateSatang), otTh(i.otHourlyRateSatang as number | null)),
    ...pay,
    ...(p.draftPeriods.length ? [info(`รอบร่างงวด ${p.draftPeriods.join(", ")} มีคนนี้อยู่ — ต้องคำนวณใหม่จึงใช้ค่านี้`)] : []),
    ...(i.baseSalarySatang === 0 ? [info("ระวัง: เงินเดือนฐาน 0 บาท — รอบของเครื่องคิดรุ่น 2 จะสร้างไม่ได้ทั้งร้านจนกว่าจะตั้งเงินเดือนคนนี้")] : []),
    info("รอบที่อนุมัติหรือจ่ายแล้วไม่เปลี่ยน"),
  ];
}

const salaryProfilePut = defineHrOp({
  id: "salaryProfiles.put",
  method: "PUT",
  path: "/employees/{employeeId}/salary-profile",
  kind: "write",
  action: "hr.payroll.write",
  summary: "Set the monthly salary of one employee, social security deduction, tax allowances (spouse, number of children) and an own overtime rate. Money is in satang (1 baht = 100 satang). Fields not sent stay as they are. A new profile needs baseSalarySatang. Tax id, social security number and bank account are not accepted here.",
  label: "ตั้งเงินเดือนพนักงาน",
  tool: { name: "hr_salary_profiles_update", skill: "hr_payroll", risk: "DESTRUCTIVE", hint: "Confirm the amount in baht with the user before proposing. Runs that are still drafts must be recomputed afterwards." },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: ["hr.payroll.create"],
    personGate: payView,
    params: { employeeId: { description: "Employee id (from hr_employees_list)." } },
    ownTh: async (c) => { const p = await now(c); return p.ok && p.isViewer ? "นี่คือเงินเดือนของผู้กดยืนยันเอง" : null; },
    target: async (c) => {
      const p = await now(c);
      if (p.ok && p.ended && c.actor.kind === "user") return { ok: false, gone: true }; // พ้นสภาพหลังเสนอ = ล้มครั้งเดียว · ตอนเสนอ = card บอกเหตุผล
      return targetOf(p, () => `${typed((p as SalaryProfileNow).name) ?? "ไม่มีชื่อ"}${(p as SalaryProfileNow).unitName ? ` · ${typed((p as SalaryProfileNow).unitName) ?? ""}` : ""}`);
    },
    card: async (i, c) => {
      const p = await now(c);
      must(p);
      if (p.ended) refuse("ENDED", ENDED_TH);
      if (!p.exists && i.baseSalarySatang === undefined) refuse("BASE_SALARY_REQUIRED", BASE_SALARY_REQUIRED_TH);
      return [...profileLines(i, p), ...(isPerson(c.actor) && p.isViewer ? [info("นี่คือเงินเดือนของผู้สั่งเอง")] : [])];
    },
    basis: async (c) => {
      const p = await now(c);
      must(p);
      return { version: p.version, exists: p.exists, ended: p.ended };
    },
    expect: ["version"],
    doneTh: (d) => ((d as { created?: boolean }).created ? "ตั้งเงินเดือนแล้ว" : "แก้เงินเดือนแล้ว — รอบที่ยังเป็นร่างต้องคำนวณใหม่"),
  },
  // ประวัติของพนักงานคนนั้นต้องบอกว่าใครแก้เงินเดือนและแก้ช่องไหน (ไม่มียอดเงิน) — FIX-4
  auditTarget: ({ params }) => ({ targetType: "HrEmployee", targetId: params.employeeId ?? "" }),
  auditExtra: ({ data }) => ({ changed: (data as { changed?: string[] } | null)?.changed ?? [] }),
  test: "qc-hr-api-7",
  input: z
    .object({
      baseSalarySatang: z.number().int().min(0).max(INT4).optional().describe("Monthly salary in satang (30,000 baht = 3000000)."),
      ssoEligible: z.boolean().optional().describe("Deduct social security."),
      spouse: z.boolean().optional().describe("Tax allowance for a spouse without income."),
      children: z.number().int().min(0).max(99).optional().describe("Number of children for the tax allowance."),
      otHourlyRateSatang: z.number().int().min(1).max(INT4).nullable().optional().describe("Own overtime rate per hour in satang (the 1.5x already included), null = compute from the salary. Below the legal floor is refused."),
    })
    .strict()
    .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "ต้องส่งอย่างน้อย 1 ช่องที่ต้องการเปลี่ยน" }),
  async handler({ actor, params, input }) {
    const e = hrExpected<{ version: string; exists: boolean }>(actor);
    const employeeId = params.employeeId ?? "";
    const viewer = await hrOpViewer(actor);
    // ค่าเดิมอ่านก่อนเขียน · บริการเทียบ version ใต้ล็อก ⇒ ถ้าเขียนผ่าน ค่านี้คือค่าเดิมจริง
    const was = await salaryProfileNowAs(ctxOf(actor), viewer, { employeeId });
    must(was);
    const r = await setSalaryProfileAs(ctxOf(actor), viewer, { employeeId, ...input }, { expect: { version: e.version } });
    must(r); // ทุกคำปฏิเสธของตัวห่อนี้เกิดก่อนเขียน/ย้อนทั้งธุรกรรม
    const sent = input as Record<string, unknown>;
    return serializeSalarySaved(r.employeeId, e.exists, Object.keys(sent).filter((k) => sent[k] !== undefined && (!e.exists || sent[k] !== (was as unknown as Record<string, unknown>)[k])));
  },
});

export const SALARY_PROFILE_WRITE_OPS: HrApiOp[] = [salaryProfilePut];
