// ops/lifecycle-write.ts — สิ้นสุดการจ้าง · ผ่านทดลองงาน · บันทึก/ตักเตือน/ประเมิน (ใบ HRAPI-4 · E13 E19 E20 E23)
//   ทุกตัว = lifecycle-gated.ts (สาขาประจำเท่านั้น · ไม่ใช่ของตัวเอง) · เริ่ม/ติ๊กรายการรับเข้า-ออก (E21 E22) อยู่ที่ใบ HRAPI-2 ops/checklist-write.ts
//   เนื้อบันทึก + หมายเหตุสิ้นสุดการจ้าง: รับเข้าอย่างเดียว ไม่ขึ้นการ์ด ไม่กลับในคำตอบ (มติ R3)
import { z } from "zod";
import { formatThaiDateFull } from "@/lib/ui/date";
import { hrOpViewer } from "../actor";
import { assertDone, employeeBasis, employeeTarget, homeRow, offboardPlan, type MasterRow, type OffboardPlan } from "../employee-target";
import { hrForbidden, hrNotFound, hrStateConflict, hrUnprocessable } from "../http-errors";
import { defineHrOp, HR_DAY, line, privateLine, type HrApiOp, type HrCardLine } from "../op";
import { ctxOf } from "../read-scope";
import { serializeNoteAdded, serializeOffboarded, serializeProbationPassed } from "../serialize-employees";
import { canSeeLifecycle, LIFE_TEXT } from "../../lifecycle";
import { addReviewNoteAs, confirmProbationAs, offboardEmployeeAs } from "../../lifecycle-gated";

const TEST = "qc-hr-api-4";
const SCOPE = "hr.employee.write";
const KEYS = ["hr.employee.create"] as const;
const info = (th: string): HrCardLine => ({ f: [], th });
const auditEmployee = ({ params }: { params: Record<string, string> }) => ({ targetType: "HrEmployee", targetId: params.employeeId ?? "" });

// ── สิ้นสุดการจ้าง ──
const REASON_TH: Readonly<Record<string, string>> = { RESIGNED: "ลาออก", CONTRACT_END: "ครบสัญญาจ้าง", PROBATION_FAILED: "ไม่ผ่านทดลองงาน", TERMINATED: "เลิกจ้าง", OTHER: "อื่น ๆ" };
/** วันที่/สถานะที่บริการจะปฏิเสธแน่ — บอกก่อนสร้างการ์ด (และเป็นเหตุผลของข้อเสนอที่ล้มเมื่อสถานะเปลี่ยนระหว่างรอ) */
function assertEndable(row: MasterRow, p: OffboardPlan): void {
  if (!row.active) throw hrStateConflict(LIFE_TEXT.ended);
  if (p.end > p.today) throw hrUnprocessable(LIFE_TEXT.endFuture);
  if (p.startsAt && p.end < p.startsAt) throw hrUnprocessable(LIFE_TEXT.endBefore);
}
/** กติกาบัญชีแอปของบริการ (lifecycle.ts มติ r2-1): ผูกเจ้าของร้าน = ไม่ได้เลย · ถอนบัญชีที่ไม่ใช่ STAFF / เก็บสิทธิ์สวนค่าตั้ง = เจ้าของร้านเท่านั้น */
function assertAccountRights(p: OffboardPlan, isOwner: boolean): void {
  const en = "The linked app account needs the shop owner to do this. See message_th.";
  if (p.account?.role === "OWNER") throw hrForbidden(LIFE_TEXT.revokeOwner, en);
  if (!p.account || isOwner) return;
  if (!p.revoke && p.shopRevokes) throw hrForbidden(LIFE_TEXT.keepAccess, en);
  if (p.revoke && p.account.role && p.account.role !== "STAFF") throw hrForbidden(LIFE_TEXT.revokeManager, en);
}
const accountText = (p: OffboardPlan): string =>
  !p.account ? `พนักงานคนนี้ไม่มีบัญชีแอปที่ผูกไว้ (${p.revoke ? "ถ้ามีจะถอน" : "ถ้ามีจะเก็บไว้"})` : p.revoke ? `ถอนทันที — บัญชี ${p.account.name ?? "ไม่มีชื่อ"} เข้าร้านนี้ไม่ได้อีก และถูกเลิกผูกกับพนักงาน` : `เก็บไว้ — บัญชี ${p.account.name ?? "ไม่มีชื่อ"} ยังเข้าร้านนี้ได้`;

const offboard = defineHrOp({
  id: "employees.offboard",
  method: "POST",
  path: "/employees/{employeeId}/offboard",
  kind: "write",
  action: SCOPE,
  summary: "End the employment of a working employee (also the way to remove somebody from the staff list: reasonCode OTHER). Clears the clock-in code and the app access as the shop is set, cancels leave, shift swaps and shifts after the last day and starts the offboarding checklist. Pay is worked out up to the last day.",
  label: "สิ้นสุดการจ้าง",
  tool: { name: "hr_employees_offboard", skill: "hr", risk: "DESTRUCTIVE", hint: "Always ask the user for the reason and the last working day." },
  hr: {
    channel: "tool",
    tier: 3,
    personKeys: KEYS,
    private: true, // เหตุผลเลิกจ้าง
    target: employeeTarget({ notSelf: true, rights: async (c, row) => assertAccountRights(await offboardPlan(c, row), (await hrOpViewer(c.actor)).role === "OWNER") }),
    basis: employeeBasis(async (c, row) => {
      const p = await offboardPlan(c, row);
      assertEndable(row, p);
      const { today: _today, ...seen } = p;
      return seen;
    }),
    card: async (i, c) => {
      const row = await homeRow(c);
      if (!row) throw hrNotFound();
      const p = await offboardPlan(c, row);
      return [
        line("reasonCode", "เหตุผล", REASON_TH[String(i.reasonCode)] ?? i.reasonCode),
        line("endDate", "วันสุดท้ายของการจ้าง", `${formatThaiDateFull(p.end)}${i.endDate === undefined ? " (วันนี้)" : ""}`),
        ...(i.note === undefined ? [] : [privateLine("note", "หมายเหตุ", i.note)]),
        line("revokeAccess", "สิทธิ์เข้าแอป", `${accountText(p)}${i.revokeAccess === undefined && p.account ? " (ตามค่าตั้งของร้าน)" : ""}`),
        info(p.clearsPin ? "PIN ลงเวลา: ล้างทันที" : "PIN ลงเวลา: ร้านตั้งให้เก็บไว้ แต่ใช้ลงเวลาไม่ได้เพราะพ้นสภาพแล้ว"),
        info(`ยกเลิกหลังวันสุดท้าย: ใบลา ${p.leaves} ใบ · คำขอสลับกะที่ค้าง ${p.swaps} รายการ · กะในตาราง ${p.roster} วัน`),
        ...(p.spanning ? [info(`ใบลาที่คร่อมวันสุดท้าย ${p.spanning} ใบ ไม่ถูกแก้ — ต้องจัดการเอง`)] : []),
        info("เงินเดือน: คิดถึงวันสุดท้ายนี้ และงวดหลังจากนั้นไม่มีชื่อ — ค่าจ้างงวดสุดท้ายต้องทำที่หน้าเงินเดือนเอง"),
        info("กู้คืนพนักงานได้ภายหลัง แต่สิทธิ์แอป PIN ใบลา และกะที่ยกเลิกแล้วไม่กลับมา"),
      ];
    },
    doneTh: (d) => {
      const r = d as ReturnType<typeof serializeOffboarded>;
      const access = r.accessRevoked ? " · ถอนสิทธิ์เข้าแอปแล้ว" : r.accessKept ? " · บัญชีแอปยังเข้าร้านได้" : "";
      return `สิ้นสุดการจ้างแล้ว${access} · ยกเลิกใบลา ${r.cancelled.leaves} ใบ สลับกะ ${r.cancelled.swaps} รายการ กะ ${r.cancelled.rosterDays} วัน`;
    },
  },
  test: TEST,
  input: z
    .object({
      reasonCode: z.enum(["RESIGNED", "CONTRACT_END", "PROBATION_FAILED", "TERMINATED", "OTHER"]).describe("Why the employment ends."),
      endDate: HR_DAY.optional().describe("Last day of employment, YYYY-MM-DD, not after today. Default today."),
      note: z.string().trim().min(1).max(500).optional().describe("Private HR remark. Stored with the record, never shown on the card or returned."),
      revokeAccess: z.boolean().optional().describe("true = close the linked app account's access to this shop, false = keep it (shop owner only when the shop is set to close it). Default: the shop's setting."),
    })
    .strict(),
  auditTarget: auditEmployee,
  async handler({ actor, input, params }) {
    const r = await offboardEmployeeAs(ctxOf(actor), await hrOpViewer(actor), {
      employeeId: params.employeeId ?? "",
      reason: input.reasonCode,
      ...(input.endDate === undefined ? {} : { endDate: input.endDate }),
      ...(input.note === undefined ? {} : { note: input.note }),
      ...(input.revokeAccess === undefined ? {} : { revokeAccess: input.revokeAccess }),
    });
    assertDone(r);
    return serializeOffboarded(r);
  },
});

// ── ผ่านทดลองงาน ──
const confirmProbation = defineHrOp({
  id: "employees.confirmProbation",
  method: "POST",
  path: "/employees/{employeeId}/probation/confirm",
  kind: "write",
  action: SCOPE,
  summary: "Pass the probation of an employee: PROBATION becomes ACTIVE. Refused when the employee is not on probation and for the acting person's own record. Failing probation is ending the employment (tool hr_employees_offboard, reasonCode PROBATION_FAILED).",
  label: "ผ่านทดลองงาน",
  tool: { name: "hr_employees_confirm_probation", skill: "hr" },
  hr: {
    channel: "rest+tool",
    tier: 2,
    personKeys: KEYS,
    personGate: canSeeLifecycle, // เจ้าของร้านหรือคีย์ที่ให้ชัด — บทบาทผู้จัดการอย่างเดียวไม่พอ (เท่าหน้าจอ)
    target: employeeTarget({ notSelf: true }),
    basis: employeeBasis((_c, r) => {
      if (!r.active || r.employmentStatus !== "PROBATION") throw hrStateConflict(LIFE_TEXT.notProbation);
      return r.employmentStatus;
    }),
    card: () => [info("สถานะการจ้าง: ทดลองงาน → ประจำ")],
    doneTh: "บันทึกผ่านทดลองงานแล้ว",
  },
  test: TEST,
  input: z.object({}).strict(),
  auditTarget: auditEmployee,
  async handler({ actor, params }) {
    const r = await confirmProbationAs(ctxOf(actor), await hrOpViewer(actor), { employeeId: params.employeeId ?? "" });
    if (!r.ok && r.code === "NOT_PROBATION") throw hrStateConflict(LIFE_TEXT.notProbation);
    assertDone(r);
    return serializeProbationPassed(r.employeeId);
  },
});

// ── บันทึก / ตักเตือน / ประเมิน ──
const KIND_TH: Readonly<Record<string, string>> = { NOTE: "บันทึก", VERBAL_WARNING: "ตักเตือนด้วยวาจา", WRITTEN_WARNING: "หนังสือเตือน", REVIEW: "ประเมินผล" };
type NoteShape = { kind?: unknown; periodLabel?: unknown; score?: unknown; visibleToEmployee?: unknown };
/** ผลจริงของช่อง "ให้พนักงานเห็น" (กติกาของ lifecycle.ts addReviewNote): หนังสือเตือน = เห็นเสมอ · ไม่ส่ง = ตามชนิด */
const visibleOf = (i: NoteShape): boolean => (i.kind === "WRITTEN_WARNING" ? true : typeof i.visibleToEmployee === "boolean" ? i.visibleToEmployee : i.kind !== "NOTE");
const noteCreate = defineHrOp({
  id: "notes.create",
  method: "POST",
  path: "/employees/{employeeId}/notes",
  kind: "write",
  action: SCOPE,
  summary: "Add an HR note, warning or performance review to an employee's file. Entries can never be changed or deleted. A WRITTEN_WARNING is always visible to the employee; warnings and reviews are visible unless visibleToEmployee is false; a NOTE is private unless it is true. The text is never returned. Refused for the acting person's own record.",
  label: "เพิ่มบันทึกในแฟ้มพนักงาน",
  tool: { name: "hr_notes_create", skill: "hr", hint: "Private HR data: repeat the exact text to the user before proposing, because the confirmation card shows only its length." },
  hr: {
    channel: "rest+tool",
    tier: 2,
    personKeys: KEYS,
    personGate: canSeeLifecycle,
    private: true, // เนื้อบันทึก/หนังสือเตือน/คะแนน
    target: employeeTarget({ notSelf: true }),
    card: (i) => [
      line("kind", "ชนิด", KIND_TH[String(i.kind)] ?? i.kind),
      privateLine("title", "หัวข้อ", i.title),
      privateLine("body", "รายละเอียด", i.body),
      ...(i.periodLabel === undefined ? [] : [line("periodLabel", "ไตรมาส", i.periodLabel)]),
      ...(i.score === undefined ? [] : [line("score", "คะแนน", `${String(i.score)} จาก 5`)]),
      line("visibleToEmployee", "พนักงานเห็นบันทึกนี้", visibleOf(i) ? (i.kind === "WRITTEN_WARNING" ? "เห็น (หนังสือเตือนพนักงานเห็นเสมอ)" : "เห็น") : "ไม่เห็น"),
      info("บันทึกแล้วแก้หรือลบไม่ได้"),
    ],
    doneTh: "เพิ่มบันทึกในแฟ้มพนักงานแล้ว",
  },
  test: TEST,
  input: z
    .object({
      kind: z.enum(["NOTE", "VERBAL_WARNING", "WRITTEN_WARNING", "REVIEW"]).describe("Kind of entry."),
      title: z.string().trim().min(1).max(120).describe("Heading, up to 120 characters."),
      body: z.string().trim().min(1).max(4000).describe("Text, up to 4,000 characters."),
      periodLabel: z.string().regex(/^\d{4}-Q[1-4]$/).optional().describe("Quarter such as 2026-Q4. Required for REVIEW, not allowed otherwise."),
      score: z.number().int().min(1).max(5).optional().describe("1 to 5, REVIEW only."),
      visibleToEmployee: z.boolean().optional().describe("Whether the employee sees it. false is refused for WRITTEN_WARNING."),
    })
    .strict()
    .refine((v) => (v.kind === "REVIEW") === (v.periodLabel !== undefined), { message: LIFE_TEXT.period, path: ["periodLabel"] })
    .refine((v) => v.kind === "REVIEW" || v.score === undefined, { message: LIFE_TEXT.score, path: ["score"] })
    .refine((v) => v.kind !== "WRITTEN_WARNING" || v.visibleToEmployee !== false, { message: "หนังสือเตือนพนักงานเห็นเสมอ ซ่อนไม่ได้", path: ["visibleToEmployee"] }),
  auditTarget: auditEmployee,
  async handler({ actor, input, params }) {
    const r = await addReviewNoteAs(ctxOf(actor), await hrOpViewer(actor), {
      employeeId: params.employeeId ?? "",
      kind: input.kind,
      title: input.title,
      body: input.body,
      periodLabel: input.periodLabel ?? null,
      score: input.score ?? null,
      ...(input.visibleToEmployee === undefined ? {} : { visibleToEmployee: input.visibleToEmployee }),
    });
    assertDone(r);
    return serializeNoteAdded(r, input.kind, visibleOf(input));
  },
});

export const LIFECYCLE_WRITE_OPS: HrApiOp[] = [offboard, confirmProbation, noteCreate];
