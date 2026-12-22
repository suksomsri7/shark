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
import { memberOfViewer } from "./gated-common";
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
const nameOf = (e: { name: string; code: string | null }): string => (e.code ? `${e.name} · รหัส ${e.code}` : e.name);
const unitTh = (names: Map<string, string>, id: string | null): string => (id ? (names.get(id) ?? "ไม่ทราบชื่อสาขา") : "ยังไม่ระบุสาขาประจำ");

/** สายอนุมัติเป็นเจ้าของการตัดสิน (คำขออนุมัติที่ไม่ถูกยกเลิก) */
async function chainSet(ctx: Ctx, entityType: string, ids: string[]): Promise<Set<string>> {
  const rows = await tenantDb({ tenantId: ctx.tenantId }).approvalRequest.findMany({ where: { entityType, entityId: { in: ids }, status: { not: "CANCELLED" } }, select: { entityId: true }, take: 1000 });
  return new Set(rows.map((r) => r.entityId));
}
const reasonLine = (reason: string | null): [string, string][] => (reason?.trim() ? [["เหตุผลของผู้ขอ", "มี — อ่านได้ที่หน้าจอคำขอ"]] : []);

// ═════════════ ใบลา ═════════════
const CATEGORY_TH: Readonly<Record<string, string>> = { SICK: "ลาป่วย", PERSONAL: "ลากิจ", VACATION: "ลาพักร้อน", OTHER: "อื่น ๆ" };
export async function leaveFacts(ctx: Ctx, v: HrViewer, leaveIds: readonly string[]): Promise<Map<string, DecisionFacts>> {
  const out = new Map<string, DecisionFacts>();
  const ids = idsOf(leaveIds);
  if (!ids.length || !isPersonViewer(v) || !has(v, "hr.leave.decide")) return out;
  const rows = await tenantDb(ctx).hrLeave.findMany({
    where: { id: { in: ids } },
    select: { id: true, type: true, fromDate: true, toDate: true, days: true, halfDay: true, hours: true, status: true, reason: true, decidedById: true, policy: { select: { name: true, attachmentAfterDays: true } }, employee: { select: EMP } },
  });
  const scope = hrScopeOf(memberOfViewer(v));
  const [chain, units] = [await chainSet(ctx, "HrLeave", ids), await unitNamesOf(ctx.tenantId, rows.map((r) => unitOfDay(r.employee, dayOf(r.fromDate))))];
  for (const r of rows) {
    const e = r.employee;
    const t = unitTargetOf(scope, { unitId: e.unitId, borrowings: e.units }, r.fromDate);
    if (!t.ok || !has(v, "hr.leave.decide", t.unitId)) continue;
    const [from, to, days, hours] = [dayOf(r.fromDate), dayOf(r.toDate), r.days === null ? null : Number(r.days), r.hours === null ? null : Number(r.hours)];
    const kind = r.policy?.name ?? CATEGORY_TH[r.type] ?? r.type;
    const part = [r.halfDay === "AM" ? "ครึ่งวันเช้า" : r.halfDay === "PM" ? "ครึ่งวันบ่าย" : "", hours ? `${hours} ชั่วโมง` : ""].filter(Boolean).join(" + ") || "เต็มวัน";
    const after = r.policy?.attachmentAfterDays ?? null;
    const inChain = chain.has(r.id) || r.decidedById === "approval-engine";
    out.set(r.id, {
      id: r.id,
      employeeId: e.id,
      who: nameOf(e),
      status: r.status,
      own: !!e.linkedUserId && e.linkedUserId === v.userId,
      chain: inChain,
      mark: JSON.stringify(["LEAVE", r.id, r.status, e.id, kind, from, to, days, part, inChain]),
      what: `${kind} · ${span(from, to)}${part === "เต็มวัน" ? "" : ` · ${part}`}${days === null ? "" : ` · ${days} วัน`}`,
      lines: [
        ["พนักงาน", nameOf(e)],
        ["สาขา", unitTh(units, unitOfDay(e, from))],
        ["ประเภทการลา", kind],
        ["วันที่ลา", span(from, to)],
        ["ช่วงเวลา", `${part}${days === null ? "" : ` · รวม ${days} วัน`}`],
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
  return {
    id: r.id,
    employeeId: e.id,
    who: nameOf(e),
    status: r.status,
    own: !!e.linkedUserId && e.linkedUserId === v.userId,
    chain: false,
    // ไม่ใช้ updatedAt: ตัวจ่ายรายชั่วโมงเขียนแถวที่ "รอ" ทุกรอบ
    mark: JSON.stringify(["OT", r.id, r.status, r.startAt.toISOString(), r.endAt.toISOString(), r.decidedAt?.toISOString() ?? null, paid]),
    what: `${formatThaiDateFull(day)} ${formatThaiTime(r.startAt)}–${formatThaiTime(r.endAt)} · ${r.minutes} นาที`,
    lines: [
      ["พนักงาน", nameOf(e)],
      ["สาขา", unitTh(units, unit)],
      ["วันที่ทำ OT", `${formatThaiDateFull(day)}${it ? ` (${it.dayClass === "HOLIDAY" ? "วันหยุด" : "วันทำงาน"})` : ""}`],
      ["เวลา", `${formatThaiTime(r.startAt)}–${formatThaiTime(r.endAt)} · ${r.minutes} นาที`],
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
  const rows = await db.hrShiftSwapRequest.findMany({ where: { id: { in: ids } }, select: { id: true, requesterEmployeeId: true, targetEmployeeId: true, fromEntryId: true, toEntryId: true, status: true, reason: true, updatedAt: true } });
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
    const side = (e: typeof from): string => (e ? `${formatThaiDateFull(dayOf(e.date))} · ${e.shift.name} ${hm(e.startMin)}–${hm(e.endMin)}` : "กะนี้ไม่อยู่ในตารางแล้ว");
    const shape = r.toEntryId ? "แลกกะกัน" : "ยกกะให้เพื่อน";
    out.set(r.id, {
      id: r.id,
      employeeId: a.id,
      who: nameOf(a),
      status: r.status,
      own: [a, b].some((x) => !!x?.linkedUserId && x.linkedUserId === v.userId),
      chain: chain.has(r.id),
      mark: JSON.stringify(["SWAP", r.id, r.status, r.updatedAt.toISOString(), chain.has(r.id), from?.updatedAt.toISOString() ?? null, to?.updatedAt.toISOString() ?? null]),
      what: `${shape} กับ ${b?.name ?? "ไม่ทราบชื่อ"} · ${side(from)}${r.toEntryId ? ` ⇄ ${side(to)}` : ""}`,
      lines: [
        ["ผู้ขอ", nameOf(a)],
        ["เพื่อนที่รับกะ", b ? nameOf(b) : "ไม่ทราบชื่อ"],
        ["รูปแบบ", shape],
        ["กะของผู้ขอ", side(from)],
        ...(r.toEntryId ? ([["กะของเพื่อน", side(to)]] as [string, string][]) : []),
        ["สาขา", unitTh(units, from?.unitId ?? null)],
        ...(pv.warnings.length ? ([["คำเตือนตารางกะ", `${pv.warnings.length} ข้อ (ชั่วโมงงาน/เวลาพัก) — ดูที่หน้าจอตารางกะ`]] as [string, string][]) : []),
        ...reasonLine(r.reason),
      ],
    });
  }
  return out;
}

// ═════════════ ผลลงเวลาของวัน (คิดใหม่) ═════════════
const JUDGE_TH: Readonly<Record<string, string>> = { ON_TIME: "ตรงเวลา", LATE: "สาย", ABSENT: "ขาดงาน", LEAVE: "ลา", DAY_OFF: "วันหยุด", NO_SCHEDULE: "ไม่มีตาราง", EARLY_OUT: "ออกก่อนเวลา" };
export async function attendanceDayFacts(ctx: Ctx, v: HrViewer, dayId: string): Promise<DecisionFacts | null> {
  if (!dayId || !isPersonViewer(v) || !has(v, "hr.employee.create")) return null;
  const r = await tenantDb(ctx).hrAttendanceDay.findFirst({ where: { id: dayId }, select: { id: true, date: true, unitId: true, status: true, lateMin: true, earlyOutMin: true, workedMin: true, otMin: true, missingOut: true, version: true, employee: { select: EMP } } });
  if (!r || !covers(hrScopeOf(memberOfViewer(v)), r.unitId)) return null;
  const e = r.employee;
  const units = await unitNamesOf(ctx.tenantId, [r.unitId]);
  const day = dayOf(r.date);
  const now = `${JUDGE_TH[r.status] ?? r.status} · สาย ${r.lateMin} · ออกก่อน ${r.earlyOutMin} · ทำงาน ${r.workedMin} · OT ${r.otMin} นาที${r.missingOut ? " · ลืมลงเวลาออก" : ""}`;
  return {
    id: r.id,
    employeeId: e.id,
    who: nameOf(e),
    status: r.status,
    own: v.role !== "OWNER" && !!e.linkedUserId && e.linkedUserId === v.userId, // เจ้าของร้านคิดผลแถวของตัวเองได้ (กติกาเดียวกับ judge.ts)
    chain: false,
    mark: JSON.stringify(["DAY", r.id, r.version]),
    what: `${formatThaiDateFull(day)} · ${now}`,
    lines: [
      ["พนักงาน", nameOf(e)],
      ["สาขา", unitTh(units, r.unitId)],
      ["วันที่", formatThaiDateFull(day)],
      ["ผลตอนนี้", now],
      ["ผลใหม่", "คิดจากการลงเวลา กะ และใบลาที่มีอยู่ ณ ตอนกดยืนยัน — นาทีสาย/ทำงาน/OT อาจเปลี่ยน"],
    ],
  };
}

// ═════════════ เผยแพร่ตารางกะ ═════════════
export type RosterPublishFacts = { entries: number; people: number; removed: number; warnings: number; unit: string; mark: string };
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
  return {
    entries: open.length,
    people: new Set(open.map((e) => e.employeeId)).size,
    removed: r.unpublishedCount - open.length,
    warnings: r.warnings.length,
    unit: unitId ? names.get(unitId)! : scope.unitIds === "*" ? "ทุกสาขา" : `เฉพาะสาขา ${[...names.values()].join(", ")}`,
    mark: JSON.stringify([r.unpublishedCount, open.map((e) => [e.id, e.employeeId, e.date, e.shiftId, e.unitId, e.startMin, e.endMin, e.breakMin])]),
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
export async function clockForFacts(ctx: Ctx, v: HrViewer, employeeId: string): Promise<DecisionFacts | null> {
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
      ["เวลาที่จะบันทึก", `เวลาจริงตอนกดยืนยัน (ใช้ได้เฉพาะวันนี้ ${formatThaiDateFull(today)})`],
      ["ลงเวลาล่าสุด", last ? `${PUNCH_TH[last.kind] ?? last.kind} ${stamp(last.at)}` : "ไม่มีใน 36 ชั่วโมงที่ผ่านมา"],
    ],
  };
}
