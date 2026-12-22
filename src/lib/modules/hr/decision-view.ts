// decision-view.ts — "ข้อเท็จจริงที่ผู้ตัดสินต้องเห็น" ของคำขอ/งานที่รออยู่ (ใบ HRAPI-3) — ตัวอ่านล้วน ไม่เขียนอะไร
//
// ใช้กับการ์ดยืนยันของข้อเสนอ + ด่าน 404 ของ REST: คืนเฉพาะแถวที่ผู้ดูคนนี้ "ตัดสินได้" (คีย์ + สาขา ณ วันของแถว) — ด่านเดียวกับบริการตัดสินของชนิดนั้น
//   ไม่พบ · ร้าน/ระบบอื่น · นอกสาขา · ไม่มีคีย์ = ไม่อยู่ในผล (แยกจากกันไม่ได้)
//   ผู้ตัดสินจริงยังเป็นบริการเดิม (decideLeaveAs · decideCorrection · decideOtRequest · decideSwap · recomputeAttendanceDay · rosterOpCore · clockForEmployeeAs) — ไฟล์นี้ไม่ใช่ด่านของการเขียน
// 🔴 ไม่คืนเหตุผล/หมายเหตุ/พิกัด/บัญชีที่ผูก — บอกแค่ "มีเหตุผลไหม" · `own` = ผู้ดูเป็นเจ้าของ/คู่กรณี/ผู้ยื่น (กติกาห้ามตัดสินของตัวเอง)
// `mark` = ลายนิ้วมือของสถานะ + เนื้อที่ขึ้นการ์ด · ห้ามขึ้นกับผู้ดู (ผู้เสนอกับผู้กดยืนยันเป็นคนละคนได้)
import type { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { evaluate } from "@/lib/core/rbac";
import { formatThaiDateFull, formatThaiTime, thaiDateKey } from "@/lib/ui/date";
import { personTh, typed } from "./api/card"; // pure (ไม่มีฐาน ไม่มี env)
import { memberOfViewer } from "./gated-common";
import { otDaySpans, recomputeAttendanceDay } from "./judge";
import { leaveApprovalPreview, type LeavePreview } from "./leave";
import { otRequestList } from "./ot";
import type { HrViewer } from "./privacy";
import { listRoster, unitOfDay } from "./roster";
import { hrScopeOf, unitNamesOf, unitTargetOf, type HrScope } from "./scope";
import { swapPreview } from "./swap";

type Ctx = { tenantId: string; systemId: string };
export type DecisionFacts = {
  id: string;
  employeeId: string;
  who: string;
  status: string;
  /** ผู้ดูเป็นเจ้าของคำขอ/คู่กรณี/ผู้ยื่นที่ชนิดนั้นห้ามตัดสินเอง */
  own: boolean;
  /** ผู้ดูเป็นคนยื่นแทน (OT: ยื่นแล้วอนุมัติเองไม่ได้ เว้นเจ้าของร้าน) */
  filedByViewer?: boolean;
  /** อยู่ในสายอนุมัติ — ตัดสินที่หน้าอนุมัติเท่านั้น */
  chain: boolean;
  mark: string;
  /** บรรทัดเดียว (การ์ดแบบหลายรายการ) */
  what: string;
  /** ป้าย + ค่า (การ์ดแบบรายการเดียว) */
  lines: [label: string, value: string][];
};
export const STATUS_TH: Readonly<Record<string, string>> = { PENDING: "รออนุมัติ", APPROVED: "อนุมัติแล้ว", REJECTED: "ไม่อนุมัติ", CANCELLED: "ยกเลิกแล้ว", AWAITING_PEER: "รอเพื่อนตอบรับ" };
const st = (s: string): string => STATUS_TH[s] ?? s;

const dayOf = (d: Date): string => d.toISOString().slice(0, 10);
const shiftDay = (day: string, n: number): string => dayOf(new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000));
const mondayKey = (day: string): string => shiftDay(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
const span = (a: string, b: string): string => (a === b ? formatThaiDateFull(a) : `${formatThaiDateFull(a)} ถึง ${formatThaiDateFull(b)}`);
const hm = (min: number): string => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
const idsOf = (ids: readonly string[]): string[] => [...new Set(ids.filter((x) => typeof x === "string" && x !== ""))].slice(0, 100);
const covers = (s: HrScope, unit: string | null): boolean => s.unitIds === "*" || (!!unit && s.unitIds.includes(unit));
const isPersonViewer = (v: HrViewer | null | undefined): v is HrViewer => !!v?.userId && !v.userId.startsWith("apikey:");
const has = (v: HrViewer, action: string, unitId?: string): boolean => evaluate(memberOfViewer(v), { module: "hr", action, ...(unitId ? { unitId } : {}) });
/** ผู้ตัดสินคำขอแก้เวลา/สลับกะ (correction.ts · swap.ts isDecider): เจ้าของร้าน หรือคีย์ที่ให้ไว้ชัด — บทบาทผู้จัดการอย่างเดียวไม่พอ */
export function isExplicitHrDecider(v: HrViewer): boolean {
  const p = memberOfViewer(v).permissions;
  return isPersonViewer(v) && (v.role === "OWNER" || p["hr.employee.create"] === true || p["hr.*"] === true);
}

const UNITS = { select: { id: true, unitId: true, fromDate: true, toDate: true }, take: 200 } as const;
const EMP = { id: true, name: true, code: true, unitId: true, active: true, linkedUserId: true, units: UNITS } as const satisfies Prisma.HrEmployeeSelect;
type Emp = Prisma.HrEmployeeGetPayload<{ select: typeof EMP }>;
const nameOf = personTh; // ชื่อ/สาขา/กะ/ประเภทลาที่คนพิมพ์อยู่ใน «…» เสมอ (api/card.ts typed)
const unitTh = (names: Map<string, string>, id: string | null): string => (id ? (typed(names.get(id)) ?? "ไม่ทราบชื่อสาขา") : "ยังไม่ระบุสาขาประจำ");

/** สายอนุมัติเป็นเจ้าของการตัดสิน (คำขออนุมัติที่ไม่ถูกยกเลิก) */
async function chainSet(ctx: Ctx, entityType: string, ids: string[]): Promise<Set<string>> {
  const rows = await tenantDb({ tenantId: ctx.tenantId }).approvalRequest.findMany({ where: { entityType, entityId: { in: ids }, status: { not: "CANCELLED" } }, select: { entityId: true }, take: 1000 });
  return new Set(rows.map((r) => r.entityId));
}
const reasonLine = (reason: string | null): [string, string][] => (reason?.trim() ? [["เหตุผลของผู้ขอ", "มี — อ่านได้ที่หน้าจอคำขอ"]] : []);

// ═════════════ ใบลา ═════════════
/** ผลต่อค่าจ้าง + วันลา ถ้าอนุมัติ ณ ตอนนี้ (นับใหม่ด้วยตัวเดียวกับตอนอนุมัติ) */
function leavePayTh(p: LeavePreview | undefined): string {
  if (!p || p.paid === null) return "ไม่ทราบ — ใบลานี้ไม่ได้ผูกประเภทการลา";
  if (!p.paid) return "ไม่ได้รับค่าจ้างในวันลา";
  return p.unpaidDays > 0 ? `ได้รับค่าจ้างบางส่วน — เกินวันที่เหลือ ${p.unpaidDays} วัน ไม่ได้ค่าจ้าง` : "ได้รับค่าจ้างตามปกติ";
}
const PROBLEM_TH: Readonly<Record<string, string>> = { BALANCE: "อนุมัติไม่ได้: วันลาคงเหลือไม่พอ", ZERO_DAYS: "ถ้าอนุมัติ ใบนี้จะถูกยกเลิก เพราะนับเป็นวันลาได้ 0 วัน (วันหยุด/วันไม่มีกะ)", OUT_OF_EMPLOYMENT: "อนุมัติไม่ได้: วันลาอยู่นอกช่วงการจ้าง" };
const CATEGORY_TH: Readonly<Record<string, string>> = { SICK: "ลาป่วย", PERSONAL: "ลากิจ", VACATION: "ลาพักร้อน", OTHER: "อื่น ๆ" };
export async function leaveFacts(ctx: Ctx, v: HrViewer, leaveIds: readonly string[]): Promise<Map<string, DecisionFacts>> {
  const out = new Map<string, DecisionFacts>();
  const ids = idsOf(leaveIds);
  if (!ids.length || !isPersonViewer(v) || !has(v, "hr.leave.decide")) return out;
  const rows = await tenantDb(ctx).hrLeave.findMany({
    where: { id: { in: ids } },
    select: { id: true, type: true, fromDate: true, toDate: true, days: true, halfDay: true, hours: true, status: true, reason: true, decidedById: true, policy: { select: { id: true, name: true, attachmentAfterDays: true, paid: true } }, employee: { select: EMP } },
  });
  const scope = hrScopeOf(memberOfViewer(v));
  const money = await leaveApprovalPreview(ctx, rows.filter((r) => r.status === "PENDING").map((r) => r.id).sort());
  const policies = new Map(rows.map((r) => [r.id, r.policy ? r.policy.paid !== false : null]));
  const [chain, units] = [await chainSet(ctx, "HrLeave", ids), await unitNamesOf(ctx.tenantId, rows.map((r) => unitOfDay(r.employee, dayOf(r.fromDate))))];
  for (const r of rows) {
    const e = r.employee;
    const t = unitTargetOf(scope, { unitId: e.unitId, borrowings: e.units }, r.fromDate);
    if (!t.ok || !has(v, "hr.leave.decide", t.unitId)) continue;
    const [from, to, days, hours] = [dayOf(r.fromDate), dayOf(r.toDate), r.days === null ? null : Number(r.days), r.hours === null ? null : Number(r.hours)];
    const kind = typed(r.policy?.name) ?? CATEGORY_TH[r.type] ?? r.type;
    const part = [r.halfDay === "AM" ? "ครึ่งวันเช้า" : r.halfDay === "PM" ? "ครึ่งวันบ่าย" : "", hours ? `${hours} ชั่วโมง` : ""].filter(Boolean).join(" + ") || "เต็มวัน";
    const after = r.policy?.attachmentAfterDays ?? null;
    const inChain = chain.has(r.id) || r.decidedById === "approval-engine";
    const pay = money.get(r.id);
    const recount = pay?.days ?? days;
    const paidNow = policies.get(r.id) ?? null;
    const started = from <= thaiDateKey(new Date());
    out.set(r.id, {
      id: r.id,
      employeeId: e.id,
      who: nameOf(e),
      status: r.status,
      own: !!e.linkedUserId && e.linkedUserId === v.userId,
      chain: inChain,
      mark: JSON.stringify(["LEAVE", r.id, r.status, e.id, kind, from, to, days, part, inChain, r.policy?.id ?? null, paidNow, pay ?? null, r.status === "APPROVED" && started]),
      what: `${kind} · ${span(from, to)}${part === "เต็มวัน" ? "" : ` · ${part}`}${recount === null ? "" : ` · ${recount} วัน`}${paidNow === false ? " · ไม่ได้ค่าจ้าง" : pay && pay.unpaidDays > 0 ? ` · ไม่ได้ค่าจ้าง ${pay.unpaidDays} วัน` : ""}${pay?.problem ? ` · ${PROBLEM_TH[pay.problem]}` : ""}`,
      lines: [
        ["พนักงาน", nameOf(e)],
        ["สาขา", unitTh(units, unitOfDay(e, from))],
        ["ประเภทการลา", kind],
        ["วันที่ลา", span(from, to)],
        ["ช่วงเวลา", `${part}${recount === null ? "" : ` · รวม ${recount} วัน`}${recount !== null && days !== null && recount !== days ? ` (ตอนยื่นนับได้ ${days} วัน)` : ""}`],
        ["ค่าจ้าง", r.status === "PENDING" ? leavePayTh(pay) : paidNow === false ? "ไม่ได้รับค่าจ้างในวันลา" : "ได้รับค่าจ้างตามปกติ"],
        ...(pay && pay.balance !== null ? ([["วันลาคงเหลือของประเภทนี้", `${pay.balance} วัน (ก่อนอนุมัติใบนี้)`]] as [string, string][]) : []),
        ...(pay?.problem ? ([["ข้อควรรู้", PROBLEM_TH[pay.problem]!]] as [string, string][]) : []),
        ...(r.status === "APPROVED" ? ([["ถ้าถอนอนุมัติ", `วันเหล่านี้กลับเป็นวันทำงานปกติ${started ? " รวมวันที่ผ่านไปแล้ว — ไม่ได้ลงเวลา = ขาดงาน และผลลงเวลาที่ปิดแล้วต้องคิดใหม่" : ""} มีผลกับค่าจ้างของงวดที่ยังไม่อนุมัติ`]] as [string, string][]) : []),
        ...(after !== null && days !== null && days >= after ? ([["เอกสารประกอบ", "ประเภทนี้ต้องมีเอกสาร — ตรวจที่หน้าจอใบลา"]] as [string, string][]) : []),
        ...reasonLine(r.reason),
      ],
    });
  }
  return out;
}

// ═════════════ คำขอแก้เวลา ═════════════
export const PUNCH_TH: Readonly<Record<string, string>> = { IN: "เข้างาน", OUT: "ออกงาน", BREAK_START: "เริ่มพัก", BREAK_END: "กลับจากพัก" };
const ACTION_TH: Readonly<Record<string, string>> = { ADD: "เพิ่มเวลาที่ลืมลง", CHANGE: "แก้เวลาที่ลงไว้", VOID: "ยกเลิกเวลาที่ลงไว้" };
const stamp = (d: Date): string => `${formatThaiDateFull(thaiDateKey(d))} ${formatThaiTime(d)}`;
export async function correctionFacts(ctx: Ctx, v: HrViewer, correctionIds: readonly string[]): Promise<Map<string, DecisionFacts>> {
  const out = new Map<string, DecisionFacts>();
  const ids = idsOf(correctionIds);
  if (!ids.length || !isExplicitHrDecider(v)) return out;
  const rows = await tenantDb(ctx).hrTimeCorrection.findMany({
    where: { id: { in: ids } },
    select: { id: true, action: true, kind: true, day: true, originalAt: true, proposedAt: true, status: true, reason: true, requestedByUserId: true, updatedAt: true, employee: { select: EMP } },
  });
  const scope = hrScopeOf(memberOfViewer(v));
  const dayAt = (r: { day: Date | null; proposedAt: Date }): string => (r.day ? dayOf(r.day) : thaiDateKey(r.proposedAt));
  const [chain, units] = [await chainSet(ctx, "HrTimeCorrection", ids), await unitNamesOf(ctx.tenantId, rows.map((r) => unitOfDay(r.employee, dayAt(r))))];
  for (const r of rows) {
    const e = r.employee;
    const day = dayAt(r);
    const unit = unitOfDay(e, day);
    if (!covers(scope, unit) && v.role !== "OWNER") continue;
    const act = `${ACTION_TH[r.action] ?? r.action} · ${PUNCH_TH[r.kind] ?? r.kind}`;
    const [was, next] = [r.originalAt ? stamp(r.originalAt) : null, r.action === "VOID" ? null : stamp(r.proposedAt)];
    const times = r.action === "ADD" ? `เวลาที่ขอ ${next}` : r.action === "VOID" ? `ยกเลิก ${was ?? ""}` : `${was ?? "ไม่มี"} → ${next}`;
    out.set(r.id, {
      id: r.id,
      employeeId: e.id,
      who: nameOf(e),
      status: r.status,
      own: (!!e.linkedUserId && e.linkedUserId === v.userId) || r.requestedByUserId === v.userId,
      chain: chain.has(r.id),
      mark: JSON.stringify(["CORRECTION", r.id, r.status, r.updatedAt.toISOString(), chain.has(r.id)]),
      what: `${act} · ${times}`,
      lines: [
        ["พนักงาน", nameOf(e)],
        ["สาขา", unitTh(units, unit)],
        ["คำขอ", act],
        ["วันของรอบงาน", formatThaiDateFull(day)],
        ["เวลาเดิม → เวลาที่ขอ", times],
        ...(r.requestedByUserId && r.requestedByUserId !== e.linkedUserId ? ([["ผู้ยื่น", "คนอื่นยื่นแทนพนักงาน"]] as [string, string][]) : []),
        ...reasonLine(r.reason),
      ],
    });
  }
  return out;
}

// ═════════════ คำขอ OT (ไม่มีจำนวนเงินทุกช่อง) ═════════════
export async function otFacts(ctx: Ctx, v: HrViewer, otRequestId: string): Promise<DecisionFacts | null> {
  if (!otRequestId || !isPersonViewer(v) || !has(v, "hr.payadjust.approve")) return null;
  const r = await tenantDb(ctx).hrOtRequest.findFirst({
    where: { id: otRequestId },
    select: { id: true, date: true, startAt: true, endAt: true, minutes: true, status: true, reason: true, requestedByUserId: true, decidedAt: true, settledAt: true, paidMinutes: true, employee: { select: EMP } },
  });
  if (!r) return null;
  const e = r.employee;
  const day = dayOf(r.date);
  const unit = unitOfDay(e, day);
  if (v.role !== "OWNER" && !covers(hrScopeOf(memberOfViewer(v)), unit)) return null;
  // ชนิดวัน + เตือนเกิน 36 ชม./สัปดาห์ = ตัวอ่านเดียวกับหน้าจอ
  const list = await otRequestList(ctx, v, { from: day, to: day });
  const it = list.ok ? list.items.find((x) => x.id === r.id) : undefined;
  const units = await unitNamesOf(ctx.tenantId, [unit]);
  const paid = r.settledAt ? `${r.paidMinutes ?? 0} นาที` : "ยังไม่คิด";
  // นาทีที่ทำจริงในช่วงที่ขอ — วิธีเดียวกับกล่องคำขอบนหน้าจอ (inbox.ts)
  const measured = (await otDaySpans(ctx, [e.id], shiftDay(day, -1), shiftDay(day, 1))).reduce<number | null>((sum, sp) => {
    const ov = sp.inAt && sp.outAt ? Math.min(r.endAt.getTime(), sp.outAt.getTime()) - Math.max(r.startAt.getTime(), sp.inAt.getTime()) : 0;
    return ov > 0 ? (sum ?? 0) + Math.floor(ov / 60_000) : sum;
  }, null);
  return {
    id: r.id,
    employeeId: e.id,
    who: nameOf(e),
    status: r.status,
    own: !!e.linkedUserId && e.linkedUserId === v.userId,
    filedByViewer: !!r.requestedByUserId && r.requestedByUserId === v.userId,
    chain: false,
    // ไม่ใช้ updatedAt: ตัวจ่ายรายชั่วโมงเขียนแถวที่ "รอ" ทุกรอบ
    mark: JSON.stringify(["OT", r.id, r.status, r.startAt.toISOString(), r.endAt.toISOString(), r.decidedAt?.toISOString() ?? null, paid, measured]),
    what: `${formatThaiDateFull(day)} ${formatThaiTime(r.startAt)}–${formatThaiTime(r.endAt)} · ${r.minutes} นาที`,
    lines: [
      ["พนักงาน", nameOf(e)],
      ["สาขา", unitTh(units, unit)],
      ["วันที่ทำ OT", `${formatThaiDateFull(day)}${it ? ` (${it.dayClass === "HOLIDAY" ? "วันหยุด" : "วันทำงาน"})` : ""}`],
      ["เวลา", `${formatThaiTime(r.startAt)}–${formatThaiTime(r.endAt)} · ${r.minutes} นาที`],
      ["ลงเวลาจริงในช่วงนี้", measured === null ? "ยังไม่มีการลงเวลาเข้า-ออกครบ" : `${measured} นาที`],
      ...(r.status === "PENDING" ? ([["ถ้าอนุมัติ", "กลายเป็นค่าแรงในงวดที่ยังไม่อนุมัติ คิดจากนาทีที่ทำจริงในช่วงนี้ (ไม่เกินที่ขอ) ไม่ใช่นาทีที่ขอ"]] as [string, string][]) : []),
      ...(r.status === "APPROVED" ? ([["นาทีที่คิดค่าแรงแล้ว", paid]] as [string, string][]) : []),
      ...(it?.warnWeek ? ([["คำเตือน", "OT ของสัปดาห์นี้เกิน 36 ชั่วโมง"]] as [string, string][]) : []),
      ...(r.requestedByUserId && r.requestedByUserId !== e.linkedUserId ? ([["ผู้ยื่น", "คนอื่นยื่นแทนพนักงาน"]] as [string, string][]) : []),
      ...reasonLine(r.reason),
    ],
  };
}

// ═════════════ คำขอสลับกะ ═════════════
export async function swapFacts(ctx: Ctx, v: HrViewer, swapIds: readonly string[]): Promise<Map<string, DecisionFacts>> {
  const out = new Map<string, DecisionFacts>();
  const ids = idsOf(swapIds);
  if (!ids.length || !isExplicitHrDecider(v)) return out;
  const db = tenantDb(ctx);
  const rows = await db.hrShiftSwapRequest.findMany({ where: { id: { in: ids } }, select: { id: true, requesterEmployeeId: true, targetEmployeeId: true, fromEntryId: true, toEntryId: true, status: true, reason: true, peerDecidedAt: true, updatedAt: true } });
  const entries = new Map(
    (await db.hrRosterEntry.findMany({ where: { id: { in: rows.flatMap((r) => [r.fromEntryId, ...(r.toEntryId ? [r.toEntryId] : [])]) } }, select: { id: true, date: true, startMin: true, endMin: true, unitId: true, updatedAt: true, shift: { select: { name: true } } } })).map((e) => [e.id, e] as const),
  );
  const emps = new Map((await db.hrEmployee.findMany({ where: { id: { in: rows.flatMap((r) => [r.requesterEmployeeId, r.targetEmployeeId ?? ""]) } }, select: EMP })).map((e): [string, Emp] => [e.id, e]));
  const [chain, units] = [await chainSet(ctx, "HrShiftSwapRequest", ids), await unitNamesOf(ctx.tenantId, [...entries.values()].map((e) => e.unitId))];
  for (const r of rows) {
    const [a, b] = [emps.get(r.requesterEmployeeId), emps.get(r.targetEmployeeId ?? "")];
    // ด่านสาขาของทั้งสองกะ + คำเตือนหลังสลับ = ตัวเดียวกับหน้าจอ
    const pv = await swapPreview(ctx, v, r.id);
    if (!pv.ok || !a) continue;
    const [from, to] = [entries.get(r.fromEntryId), r.toEntryId ? entries.get(r.toEntryId) : undefined];
    const side = (e: typeof from): string => (e ? `${formatThaiDateFull(dayOf(e.date))} · ${typed(e.shift.name)} ${hm(e.startMin)}–${hm(e.endMin)}` : "กะนี้ไม่อยู่ในตารางแล้ว");
    const shape = r.toEntryId ? "แลกกะกัน" : "ยกกะให้เพื่อน";
    // กะของวันนี้/ลงเวลาไปแล้ว: เปลี่ยนเจ้าของทันที = สาย/ขาดย้ายคน ⇒ คนกดต้องเห็น และการ์ดค้างเมื่อสภาพนี้เปลี่ยน
    const today = thaiDateKey(new Date());
    const live: { d: string; today: boolean; past: boolean; punched: number }[] = [];
    for (const e of [from, to]) if (e) live.push({ d: dayOf(e.date), today: dayOf(e.date) === today, past: dayOf(e.date) < today, punched: await punchesOnEntry(ctx, e.id) });
    const hot = live.filter((x) => x.today || x.past || x.punched > 0);
    out.set(r.id, {
      id: r.id,
      employeeId: a.id,
      who: nameOf(a),
      status: r.status,
      own: [a, b].some((x) => !!x?.linkedUserId && x.linkedUserId === v.userId),
      chain: chain.has(r.id),
      mark: JSON.stringify(["SWAP", r.id, r.status, r.updatedAt.toISOString(), chain.has(r.id), from?.updatedAt.toISOString() ?? null, to?.updatedAt.toISOString() ?? null, live]),
      what: `${shape} กับ ${typed(b?.name) ?? "ไม่ทราบชื่อ"} · ${side(from)}${r.toEntryId ? ` ⇄ ${side(to)}` : ""}`,
      lines: [
        ["ผู้ขอ", nameOf(a)],
        ["เพื่อนที่รับกะ", b ? nameOf(b) : "ไม่ทราบชื่อ"],
        ["รูปแบบ", shape],
        ["กะของผู้ขอ", side(from)],
        ...(r.toEntryId ? ([["กะของเพื่อน", side(to)]] as [string, string][]) : []),
        ["สาขา", !r.toEntryId || from?.unitId === to?.unitId ? unitTh(units, from?.unitId ?? null) : `กะผู้ขอ ${unitTh(units, from?.unitId ?? null)} · กะเพื่อน ${unitTh(units, to?.unitId ?? null)}`],
        ...(r.peerDecidedAt ? ([["เพื่อนตอบรับเมื่อ", stamp(r.peerDecidedAt)]] as [string, string][]) : []),
        ["ถ้าอนุมัติ", "กะที่ประกาศแล้วเปลี่ยนเจ้าของทันที และคิดสาย ขาด วันหยุดของทั้งสองคนด้วยกะใหม่ (มีผลกับค่าจ้าง)"],
        ...(hot.length ? ([["ระวัง", hot.map((x) => `${formatThaiDateFull(x.d)} ${x.past ? "เป็นวันที่ผ่านไปแล้ว" : x.today ? "เป็นกะของวันนี้" : "มีการลงเวลาผูกอยู่"}${x.punched ? ` ลงเวลาไว้แล้ว ${x.punched} ครั้ง — จะถูกปลดออกจากกะ เจ้าของเดิมหลุดกะ คนใหม่อาจสายหรือขาด` : ""}`).join(" · ")]] as [string, string][]) : []),
        ...(pv.warnings.length ? ([["คำเตือนตารางกะ", `${pv.warnings.length} ข้อ (ชั่วโมงงาน/เวลาพัก) — ดูที่หน้าจอตารางกะ`]] as [string, string][]) : []),
        ...reasonLine(r.reason),
      ],
    });
  }
  return out;
}

// ═════════════ ผลลงเวลาของวัน (คิดใหม่) ═════════════
const JUDGE_TH: Readonly<Record<string, string>> = { ON_TIME: "ตรงเวลา", LATE: "สาย", ABSENT: "ขาดงาน", LEAVE: "ลา", DAY_OFF: "วันหยุด", NO_SCHEDULE: "ไม่มีตาราง", EARLY_OUT: "ออกก่อนเวลา" };
const judgeText = (x: Record<string, unknown>): string => `${JUDGE_TH[String(x.status)] ?? String(x.status)} · สาย ${String(x.lateMin)} · ออกก่อน ${String(x.earlyOutMin)} · ทำงาน ${String(x.workedMin)} · OT ${String(x.otMin)} นาที${x.missingOut ? " · ลืมลงเวลาออก" : ""}`;
/** `next` = ผลที่จะได้ (คิดจริงแบบไม่เขียน — judge.ts dryRun): unchanged · voided = แถวถูกลบ · refused = ทำไม่ได้พร้อมเหตุ */
export type RecomputeFacts = DecisionFacts & { next: { state: "changed" | "unchanged" | "voided" } | { state: "refused"; reason: string } };
export async function attendanceDayFacts(ctx: Ctx, v: HrViewer, dayId: string): Promise<RecomputeFacts | null> {
  if (!dayId || !isPersonViewer(v) || !has(v, "hr.employee.create")) return null;
  const r = await tenantDb(ctx).hrAttendanceDay.findFirst({ where: { id: dayId }, select: { id: true, date: true, unitId: true, status: true, lateMin: true, earlyOutMin: true, workedMin: true, otMin: true, missingOut: true, version: true, employee: { select: EMP } } });
  if (!r || !covers(hrScopeOf(memberOfViewer(v)), r.unitId)) return null;
  const e = r.employee;
  const units = await unitNamesOf(ctx.tenantId, [r.unitId]);
  const day = dayOf(r.date);
  const now = judgeText(r);
  const own = v.role !== "OWNER" && !!e.linkedUserId && e.linkedUserId === v.userId; // เจ้าของร้านคิดผลแถวของตัวเองได้ (กติกาเดียวกับ judge.ts)
  const p = own ? null : await recomputeAttendanceDay(ctx, v, { dayId: r.id, reason: "ดูผลก่อนยืนยัน" }, { dryRun: true });
  const next: RecomputeFacts["next"] = !p ? { state: "unchanged" } : !p.ok ? { state: "refused", reason: p.reason } : { state: p.voided ? "voided" : p.changed ? "changed" : "unchanged" };
  const nextText = !p ? "" : !p.ok ? p.reason : p.voided ? "แถวผลลงเวลานี้จะถูกลบ — ไม่มีกะหรือรอบงานของวันนั้นรองรับแล้ว" : p.changed && p.after ? judgeText(p.after) === now ? "นาทีเท่าเดิม แต่กะ/ใบลา/การลงเวลาที่อ้างถึงเปลี่ยน" : judgeText(p.after) : "เหมือนเดิม";
  return {
    next,
    id: r.id,
    employeeId: e.id,
    who: nameOf(e),
    status: r.status,
    own,
    chain: false,
    mark: JSON.stringify(["DAY", r.id, r.version, next.state, p?.ok ? p.after : null]),
    what: `${formatThaiDateFull(day)} · ${now}`,
    lines: [
      ["พนักงาน", nameOf(e)],
      ["สาขา", unitTh(units, r.unitId)],
      ["วันที่", formatThaiDateFull(day)],
      ["ผลตอนนี้", now],
      ["ผลใหม่", nextText],
      ["ผลต่อค่าจ้าง", "ใช้ผลใหม่กับงวดที่ยังไม่อนุมัติ · โอทีที่อนุมัติแล้วของวันนั้นคิดค่าแรงใหม่"],
    ],
  };
}

// ═════════════ เผยแพร่ตารางกะ ═════════════
/** `firstShift` = คนที่ใช้ตารางประจำและยังไม่มีกะประกาศในสัปดาห์นั้น — ประกาศกะแรก = วันอื่นของสัปดาห์กลายเป็นวันหยุด (judge.ts) */
export type RosterPublishFacts = { entries: number; people: number; removed: number; warnings: number; firstShift: number; unit: string; mark: string };
async function firstShiftPeople(ctx: Ctx, fresh: readonly { employeeId: string; date: string }[]): Promise<number> {
  if (!fresh.length) return 0;
  const db = tenantDb(ctx);
  const ids = [...new Set(fresh.map((e) => e.employeeId))];
  const weeks = [...new Set(fresh.map((e) => mondayKey(e.date)))].sort();
  const [fixed, live] = await Promise.all([
    db.hrWorkSchedule.findMany({ where: { employeeId: { in: ids } }, select: { employeeId: true }, distinct: ["employeeId"] }),
    db.hrRosterEntry.findMany({ where: { employeeId: { in: ids }, publishedAt: { not: null }, date: { gte: new Date(`${weeks[0]}T00:00:00Z`), lte: new Date(`${shiftDay(weeks[weeks.length - 1]!, 6)}T00:00:00Z`) } }, select: { employeeId: true, date: true } }),
  ]);
  const has = new Set(live.map((e) => `${e.employeeId}|${mondayKey(dayOf(e.date))}`));
  const onFixed = new Set(fixed.map((s) => s.employeeId));
  return new Set(fresh.filter((e) => onFixed.has(e.employeeId) && !has.has(`${e.employeeId}|${mondayKey(e.date)}`)).map((e) => e.employeeId)).size;
}
/** null = ไม่มีคีย์/สาขานอกขอบเขต/ไม่มีสาขานี้ในร้าน · string = คำปฏิเสธของตัวอ่าน (ช่วงวัน) */
export async function rosterPublishFacts(ctx: Ctx, v: HrViewer, input: { from: string; to: string; unitId?: string | null }): Promise<RosterPublishFacts | string | null> {
  if (!isPersonViewer(v) || !has(v, "hr.employee.create")) return null;
  const scope = hrScopeOf(memberOfViewer(v));
  const unitId = input.unitId || null;
  if (unitId && !covers(scope, unitId)) return null;
  const names = await unitNamesOf(ctx.tenantId, unitId ? [unitId] : scope.unitIds === "*" ? [] : scope.unitIds);
  if (unitId && !names.has(unitId)) return null;
  const r = await listRoster(ctx, v, { from: input.from, to: input.to, unitId });
  if (!r.ok) return r.reason;
  const open = r.entries.filter((e) => !e.published);
  const firstShift = await firstShiftPeople(ctx, open.filter((e) => !e.publishedAt));
  const unit = unitId ? (typed(names.get(unitId)) ?? "สาขาที่ไม่มีชื่อ") : scope.unitIds === "*" ? "ทุกสาขา" : `เฉพาะสาขา ${[...names.values()].map((n) => typed(n)).join(", ")}`;
  return {
    firstShift,
    entries: open.length,
    people: new Set(open.map((e) => e.employeeId)).size,
    removed: r.unpublishedCount - open.length,
    warnings: r.warnings.length,
    unit,
    // ขอบเขตสาขาอยู่ในลายนิ้วมือ: ผู้กดดูแลสาขาไม่เท่าผู้เสนอ = คนละขอบเขต ⇒ ไม่เผยแพร่ (N8)
    mark: JSON.stringify([unitId ?? (scope.unitIds === "*" ? "*" : [...scope.unitIds].sort()), firstShift, r.unpublishedCount, open.map((e) => [e.id, e.employeeId, e.date, e.shiftId, e.unitId, e.startMin, e.endMin, e.breakMin])]),
  };
}

// ═════════════ การลงเวลาที่งานอื่นจะกระทบ (HRAPI-24-FIX) ═════════════
/** จำนวนการลงเวลาที่ผูกกับกะนี้ (ย้ายวัน/ย้ายคน/ลบกะ = ถูกปลดออกจากกะ) */
export async function punchesOnEntry(ctx: Ctx, entryId: string): Promise<number> {
  return entryId ? tenantDb(ctx).hrAttendance.count({ where: { rosterEntryId: entryId, voidedAt: null } }) : 0;
}
/** กำลังลงเวลาอยู่ไหม (เวลาเข้างานของรอบที่ยังไม่ออก ใน 36 ชั่วโมง) + จำนวนวันที่เข้างานหลังวัน `after` */
export async function punchStateOf(ctx: Ctx, employeeId: string, after?: string): Promise<{ openSince: string | null; daysAfter: number }> {
  const db = tenantDb(ctx);
  const recent = await db.hrAttendance.findMany({ where: { employeeId, voidedAt: null, at: { gte: new Date(Date.now() - 36 * 3_600_000) } }, orderBy: [{ at: "desc" }, { id: "desc" }], select: { kind: true, at: true }, take: 50 });
  const open = recent[0] && recent[0].kind !== "OUT" ? (recent.find((r) => r.kind === "IN") ?? recent[0]) : null;
  const later = after ? await db.hrAttendance.findMany({ where: { employeeId, voidedAt: null, kind: "IN", at: { gte: new Date(Date.parse(`${after}T00:00:00+07:00`) + 86_400_000) } }, select: { at: true }, take: 2000 }) : [];
  return { openSince: open ? open.at.toISOString() : null, daysAfter: new Set(later.map((r) => thaiDateKey(r.at))).size };
}

// ═════════════ ลงเวลาแทน ═════════════
/** ข้อเสนอลงเวลาแทนใช้ได้กี่นาทีหลังเสนอ */
export const CLOCK_FOR_MINUTES = 15;
/** `at` = เวลาที่จะบันทึก (นาทีที่เสนอ) — ขึ้นการ์ดและเป็นเวลาที่บันทึกจริง · `kind` = คำเตือนลำดับ (ลงซ้ำ/ออกโดยไม่มีเข้า) */
export async function clockForFacts(ctx: Ctx, v: HrViewer, employeeId: string, at: Date = new Date(), kind?: string): Promise<DecisionFacts | null> {
  if (!employeeId || !isPersonViewer(v) || !has(v, "hr.attendance.clock") || !has(v, "hr.employee.create")) return null;
  const db = tenantDb(ctx);
  const e = await db.hrEmployee.findFirst({ where: { id: employeeId, active: true }, select: EMP });
  const now = new Date();
  const t = e ? unitTargetOf(hrScopeOf(memberOfViewer(v)), { unitId: e.unitId, borrowings: e.units }, now) : null;
  if (!e || !t?.ok || !has(v, "hr.attendance.clock", t.unitId)) return null;
  const last = await db.hrAttendance.findFirst({ where: { employeeId, voidedAt: null, at: { gte: new Date(now.getTime() - 36 * 3_600_000) } }, orderBy: [{ at: "desc" }, { id: "desc" }], select: { id: true, kind: true, at: true } });
  const today = thaiDateKey(now);
  const unit = unitOfDay(e, today);
  const units = await unitNamesOf(ctx.tenantId, [unit]);
  const isOpen = !!last && last.kind !== "OUT";
  const onLeave = await db.hrLeave.count({ where: { employeeId, status: "APPROVED", fromDate: { lte: new Date(`${today}T00:00:00Z`) }, toDate: { gte: new Date(`${today}T00:00:00Z`) } } });
  const warn = [
    ...(kind === "IN" && isOpen ? [`ลงเข้างานซ้ำ — มีรอบที่ยังไม่ออกตั้งแต่ ${stamp(last!.at)}`] : []),
    ...(kind === "OUT" && !isOpen ? ["ลงออกงานทั้งที่ไม่มีรอบที่เข้างานอยู่"] : []),
    ...(onLeave ? ["วันนี้พนักงานมีใบลาที่อนุมัติแล้ว"] : []),
  ];
  return {
    id: e.id,
    employeeId: e.id,
    who: nameOf(e),
    status: last?.kind ?? "NONE",
    own: !!e.linkedUserId && e.linkedUserId === v.userId,
    chain: false,
    mark: JSON.stringify(["CLOCK", e.id, today, last?.id ?? null]), // วันเปลี่ยน/มีการลงเวลาใหม่ = การ์ดเก่าใช้ไม่ได้
    what: "",
    lines: [
      ["สาขา", unitTh(units, unit)],
      ["เวลาที่จะบันทึก", `${stamp(at)} — เวลาที่เสนอ (ต้องกดยืนยันภายใน ${CLOCK_FOR_MINUTES} นาที)`],
      ...(warn.length ? ([["คำเตือน", warn.join(" · ")]] as [string, string][]) : []),
      ["ลงเวลาล่าสุด", last ? `${PUNCH_TH[last.kind] ?? last.kind} ${stamp(last.at)}` : "ไม่มีใน 36 ชั่วโมงที่ผ่านมา"],
    ],
  };
}
