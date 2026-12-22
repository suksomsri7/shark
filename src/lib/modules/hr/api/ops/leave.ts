// ops/leave.ts — ประเภทการลา · ใบลา · ยอดวันลา · ยื่นใบลาแทนพนักงาน (ใบ H4.8 · brief §4 ข้อ 8–11 · มติ Q4/Q5)
//   ตัวอ่านเดียวกับหน้าจอ: settings.ts listLeavePolicies · privacy.ts leaveItemsForViewer (+ leave.ts leaveDetailsMany) · leave.ts teamLeaveBalances
//   ยื่นใบลา = service.ts requestLeave ทางเดียวกับหน้าจอ (ตรวจวัน/ประเภท/ครึ่งวัน/ชั่วโมง/ซ้อน/คงเหลือ · ล็อกต่อพนักงาน · สายอนุมัติ)
//   🔴 รับเฉพาะใบ "รออนุมัติ": พนักงานที่ผูกบัญชีเจ้าของร้าน (ใบของเจ้าของอนุมัติทันที — F6) หรือผูกผู้ออกคีย์ = 403 ไม่เขียนอะไร
//   🔴 ไม่มีช่องเหตุผล (อาจเป็นข้อมูลสุขภาพ — Q5) · ไม่มีไฟล์แนบ · ช่องที่ไม่รู้จัก = 422 · ต้องมี Idempotency-Key (แกน)
import { z } from "zod";
import { withExtra } from "@/lib/api/respond";
import { evaluate } from "@/lib/core/rbac";
import { formatThaiDateFull } from "@/lib/ui/date";
import { endedEmployeeIds, hrOpUserId, hrPersonOf, hrReadViewer, isEndedEmployee, isShopOwner } from "../actor";
import { hrForbidden, hrNotFound, hrValidation, leaveRefusalHttp } from "../http-errors";
import { defineHrOp, HR_DAY, HR_ID, line, personTh, typed, type HrApiOp, type HrTargetCtx } from "../op";
import { serializeLeave, serializeLeavePolicy, serializeLeaveBalances } from "../serialize";
import { leaveDetailsMany, teamLeaveBalances, LEAVE_TEXT } from "../../leave";
import { hrPageAccessOf, leaveItemsForViewer } from "../../privacy";
import { employeeUnitsOf, hrScopeOf, unitTargetOf } from "../../scope";
import { getEmployee, HrLeaveRequestError, requestLeave } from "../../service";
import { listLeavePolicies } from "../../settings";

const TEST = "qc-hr-h4.8";
const ID = HR_ID;
const DAY = HR_DAY;
/** เพดานของตัวอ่าน leaveItemsForViewer (pendingLeaves/listLeaves take 100) — เต็มเพดาน = อาจมีมากกว่านี้ */
const LEAVE_CAP = 100;
/** เพดานของ teamLeaveBalances (TEAM_MAX ใน leave.ts) */
const TEAM_CAP = 1000;
const CATEGORIES = ["SICK", "PERSONAL", "VACATION", "OTHER"] as const;

const policiesList = defineHrOp({
  id: "leavePolicies.list",
  method: "GET",
  path: "/leave-policies",
  kind: "read",
  action: "hr.leave.read",
  summary: "Active leave types of the HR system (category, quota, half-day and hour rules). Use id as policyId when filing a leave.",
  label: "ประเภทการลา",
  tool: { name: "hr_leave_policies_list", skill: "hr_time" },
  test: TEST,
  input: z.object({}).strict(),
  async handler({ actor }) {
    const ctx = { tenantId: actor.tenantId, systemId: actor.systemId };
    return (await listLeavePolicies(ctx, { scope: hrScopeOf(hrReadViewer(actor)) })).map(serializeLeavePolicy);
  },
});

const leavesList = defineHrOp({
  id: "leaves.list",
  method: "GET",
  path: "/leaves",
  kind: "read",
  action: "hr.leave.read",
  summary: "Leave requests. status=PENDING (default): the requests waiting for a decision. status=HISTORY: the 100 most recently filed requests of any status. Ordered by fromDate (newest first) then id. Leave of ended employees, reasons, who filed and attachments are never returned. truncated: true when the list hit its limit of 100.",
  label: "ใบลา",
  tool: { name: "hr_leaves_list", skill: "hr_time" },
  hr: { private: { strip: ["type", "policyName"] } }, // HRAPI-FINAL-FIX N1 ▸ ประเภทการลา (ลาป่วย) = เรื่องส่วนตัว: ห้องที่มีคนอื่น = ตัดออก ◂
  test: TEST,
  input: z.object({ status: z.enum(["PENDING", "HISTORY"]).optional().describe("PENDING (default) or HISTORY.") }).strict(),
  async handler({ actor, input }) {
    const ctx = { tenantId: actor.tenantId, systemId: actor.systemId };
    const viewer = hrReadViewer(actor);
    const all = await leaveItemsForViewer(ctx, viewer);
    const items = input.status === "HISTORY" ? all.history : all.pending;
    const details = await leaveDetailsMany(ctx, viewer, items.map((i) => i.id));
    const ended = await endedEmployeeIds(ctx);
    const out = items.flatMap((i) => {
      const d = details.get(i.id);
      return d && d.ok && !ended.has(d.item.employeeId) ? [serializeLeave(i, d.item)] : [];
    });
    out.sort((a, b) => ((a.fromDate ?? "") > (b.fromDate ?? "") ? -1 : (a.fromDate ?? "") < (b.fromDate ?? "") ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return items.length >= LEAVE_CAP ? withExtra(out, { truncated: true }) : out;
  },
});

const balancesList = defineHrOp({
  id: "leaveBalances.list",
  method: "GET",
  path: "/leave-balances",
  kind: "read",
  action: "hr.leave.read",
  summary: "Leave balances of every working employee for one leave year, per leave type: granted, carried, used, adjusted, expired, balance, pending and available days (decimal strings).",
  label: "ยอดวันลาคงเหลือ",
  tool: { name: "hr_leave_balances_list", skill: "hr_time" },
  hr: { handTool: "hr_leave_balance", private: true }, // HRAPI-FINAL-FIX ▸ ส่วนตัวเท่า hr_leave_balance ◂
  test: TEST,
  input: z
    .object({
      year: z.coerce.number().int().min(2000).max(2600).optional().describe("Leave year, e.g. 2026. Default this year."),
      unitId: ID.optional().describe("Only employees whose home branch is this unit."),
    })
    .strict(),
  async handler({ actor, input }) {
    const ctx = { tenantId: actor.tenantId, systemId: actor.systemId };
    const year = input.year ?? Number(new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 4));
    const t = await teamLeaveBalances(ctx, hrReadViewer(actor), { year, unitId: input.unitId ?? null });
    if (!t) throw hrNotFound();
    const data = serializeLeaveBalances(t);
    return t.rows.length >= TEAM_CAP ? withExtra(data, { truncated: true }) : data;
  },
});

const createInput = z
  .object({
    employeeId: ID.describe("Employee id (from GET /employees)."),
    policyId: ID.optional().describe("Leave type id (from GET /leave-policies). Send policyId or type."),
    type: z.enum(CATEGORIES).optional().describe("Leave category when no policyId is sent: SICK, PERSONAL, VACATION or OTHER."),
    fromDate: DAY.describe("First day of leave, YYYY-MM-DD (Asia/Bangkok)."),
    toDate: DAY.describe("Last day of leave, YYYY-MM-DD."),
    halfDay: z.enum(["AM", "PM"]).optional().describe("Half day (one day only, when the leave type allows it)."),
    hours: z.number().int().min(1).max(7).optional().describe("Hours (1 to 7, one day only, when the leave type allows it)."),
  })
  .strict();

const OWNER_TH = "ยื่นใบลาของเจ้าของร้านผ่าน API ไม่ได้ — ใบลาของเจ้าของร้านอนุมัติทันที ให้ทำในแอป";
const OWNER_EN = "Leave of the shop owner cannot be filed through the API (it would be approved at once). Use the app.";
const NEED_KIND_TH = "ต้องระบุประเภทการลา (policyId) หรือหมวดการลา (type)";
const KIND_MISMATCH_TH = "หมวดการลา (type) ไม่ตรงกับประเภทการลาที่เลือก (policyId)";

/**
 * พนักงานของใบลาในสายตาของผู้กระทำ (กติกายื่นแทนของหน้าจอ — actions.ts requestLeaveAction): ในระบบนี้ · ยังทำงานอยู่ · สาขา ณ วันเริ่มลา + คีย์ ณ สาขานั้น
 *   null = ไม่พบ/ไม่มีสิทธิ์ (คำตอบเดียวกัน)
 */
async function leaveEmployeeOf(c: Pick<HrTargetCtx, "actor" | "ctx">, employeeId: string, fromDate: string) {
  const emp = await getEmployee(c.ctx, employeeId);
  if (!emp || isEndedEmployee(emp)) return null; // พ้นสภาพแล้ว = เหมือน id ที่ไม่มี (มติรอบแก้ ข้อ 5)
  const units = await employeeUnitsOf(c.ctx, emp.id);
  const t = units ? unitTargetOf(hrScopeOf(hrReadViewer(c.actor)), units, new Date(`${fromDate}T00:00:00Z`)) : null;
  if (!t?.ok) return null;
  const person = hrPersonOf(c.actor);
  if (person && !evaluate(person, { module: "hr", action: "hr.leave.request", ...(t.unitId ? { unitId: t.unitId } : {}) })) return null;
  return emp;
}

const CATEGORY_TH: Readonly<Record<string, string>> = { SICK: "ลาป่วย", PERSONAL: "ลากิจ", VACATION: "ลาพักร้อน", OTHER: "อื่น ๆ" };
/** ประเภทของใบ (policyId ชนะ type · สองช่องต้องตรงกัน) — ตัวเดียวกับตอนเสนอ (การ์ด) และตอนยื่น */
async function leaveKindOf(c: Pick<HrTargetCtx, "actor" | "ctx">, input: { policyId?: unknown; type?: unknown }): Promise<{ type: (typeof CATEGORIES)[number]; policyName: string | null }> {
  if (!input.policyId && !input.type) throw hrValidation(NEED_KIND_TH, "Send policyId or type.", "policyId");
  if (!input.policyId) return { type: input.type as (typeof CATEGORIES)[number], policyName: null };
  const pol = (await listLeavePolicies(c.ctx, { scope: hrScopeOf(hrReadViewer(c.actor)) })).find((p) => p.id === input.policyId);
  if (!pol) throw leaveRefusalHttp(LEAVE_TEXT.policyNf);
  if (input.type && input.type !== pol.category) throw hrValidation(KIND_MISMATCH_TH, "type does not match the category of policyId.", "type");
  return { type: pol.category, policyName: pol.name };
}
/** การ์ดยืนยัน: พนักงาน · ประเภทการลา · วันที่ · เต็มวัน/ครึ่งวัน/ชั่วโมง */
async function leaveCard(input: Record<string, unknown>, c: HrTargetCtx) {
  const [emp, kind] = [await getEmployee(c.ctx, String(input.employeeId)), await leaveKindOf(c, input)];
  const from = formatThaiDateFull(String(input.fromDate));
  const to = formatThaiDateFull(String(input.toDate));
  const part = [input.halfDay === "AM" ? "ครึ่งวันเช้า" : input.halfDay === "PM" ? "ครึ่งวันบ่าย" : "", typeof input.hours === "number" ? `${input.hours} ชั่วโมง` : ""].filter(Boolean).join(" + ") || "เต็มวัน";
  return [
    line("employeeId", "พนักงาน", emp ? personTh(emp) : "ไม่พบ"),
    line(["policyId", "type"], "ประเภทการลา", kind.policyName ? `${typed(kind.policyName)} (${CATEGORY_TH[kind.type] ?? kind.type})` : (CATEGORY_TH[kind.type] ?? kind.type)),
    line(["fromDate", "toDate"], "วันที่ลา", from === to ? from : `${from} ถึง ${to}`),
    line(["halfDay", "hours"], "ช่วงเวลา", part),
  ];
}

const leavesCreate = defineHrOp({
  id: "leaves.create",
  method: "POST",
  path: "/leaves",
  kind: "write",
  action: "hr.leave.request",
  summary: "File a leave request for an employee. It is created PENDING (the answer carries the stored status) and goes through the shop's normal approval; nothing is approved here. Needs hr.leave.request and hr.leave.decide (the app's rule for filing on someone's behalf). No reason field: medical details stay out of the API. Requires Idempotency-Key and Content-Type: application/json (415 otherwise).",
  label: "ยื่นใบลาแทนพนักงาน",
  tool: { name: "hr_leaves_create", skill: "hr_time", hint: "Read hr_leave_policies_list first for the policyId." },
  hr: {
    // กติกายื่นแทนของหน้าจอ (actions.ts requestLeaveAction): hr.leave.request + (hr.employee.create | hr.leave.decide) + สาขา ณ วันเริ่มลา
    channel: "rest+tool",
    tier: 2,
    needs: ["hr.leave.decide"],
    private: true, // การ์ดบอกชื่อคนกับประเภทการลา (ลาป่วย) — HRAPI-INT
    personKeys: ["hr.leave.request"],
    personGate: (v) => hrPageAccessOf(v).leaveOnBehalf,
    target: async ({ actor, ctx, input }) => {
      const emp = await leaveEmployeeOf({ actor, ctx }, String(input.employeeId), String(input.fromDate));
      if (emp && (await isShopOwner(actor.tenantId, emp.linkedUserId ?? null))) throw hrForbidden(OWNER_TH, OWNER_EN);
      return emp ? { ok: true, label: typed(emp.name) ?? "" } : { ok: false };
    },
    card: leaveCard,
    doneTh: "ยื่นใบลาแล้ว — รออนุมัติตามขั้นตอนปกติ",
  },
  test: TEST,
  input: createInput,
  auditTarget: ({ data }) => {
    const id = data && typeof data === "object" ? (data as { id?: unknown }).id : null;
    return typeof id === "string" ? { targetType: "HrLeave", targetId: id } : null;
  },
  async handler({ actor, input }) {
    if (!input.policyId && !input.type) throw hrValidation(NEED_KIND_TH, "Send policyId or type.", "policyId"); // ก่อนหาพนักงาน (ลำดับคำตอบเดิม)
    const ctx = { tenantId: actor.tenantId, systemId: actor.systemId };
    const filer = await hrOpUserId(actor); // ผู้ยื่นแทน = ผู้ออกคีย์ / คนที่กดยืนยัน
    const emp = await leaveEmployeeOf({ actor, ctx }, input.employeeId, input.fromDate);
    if (!emp) throw hrNotFound();
    if (await isShopOwner(actor.tenantId, emp.linkedUserId ?? null)) throw hrForbidden(OWNER_TH, OWNER_EN);
    const { type } = await leaveKindOf({ actor, ctx }, input);
    try {
      const made = await requestLeave(ctx, {
        employeeId: emp.id,
        type,
        policyId: input.policyId ?? null,
        fromDate: input.fromDate,
        toDate: input.toDate,
        halfDay: input.halfDay ?? null,
        hours: input.hours ?? null,
        reason: null,
        actorUserId: filer,
      });
      // สถานะที่บันทึกจริง (ไม่ใช่ค่าคงที่ — มติรอบแก้ ข้อ 6) · ผู้ดูสังเคราะห์ถือ hr.leave.decide ⇒ เห็นแถวนี้เสมอ
      const stored = (await leaveDetailsMany(ctx, hrReadViewer(actor), [made.id])).get(made.id);
      return { id: made.id, status: stored && stored.ok ? String(stored.item.status) : "PENDING" };
    } catch (e) {
      if (e instanceof HrLeaveRequestError) throw leaveRefusalHttp(e.message);
      throw e;
    }
  },
});

export const LEAVE_OPS: HrApiOp[] = [policiesList, leavesList, balancesList, leavesCreate];
