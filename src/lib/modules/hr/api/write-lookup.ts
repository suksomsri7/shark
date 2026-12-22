// write-lookup.ts — อ่านแถวเดียวตามรหัส เพื่อทำการ์ดยืนยัน + ตรวจว่าผู้กระทำมองเห็นเป้าหมาย (ใบ HRAPI-2) — อ่านอย่างเดียว ไม่เขียนอะไร
//
// ใช้ใน `hr.target` / `hr.card` / `hr.basis` เท่านั้น — ตอนลงมือ บริการตรวจเองทั้งหมดอีกครั้งใต้ล็อก
// ทุกแถวอ่านผ่าน tenantDb ของ (ร้าน, ระบบ HR) ⇒ รหัสของร้าน/ระบบอื่น = ไม่พบ · เลือกช่องตามชื่อ ไม่อ่านเหตุผล/หมายเหตุ/พิกัด
import { tenantDb } from "@/lib/core/db";
import { hrScopeOf, unitsForScope } from "../scope";
import { unitOfDay } from "../roster";
import { correctablePunches } from "../correction";
import { CORRECTION_RULES } from "../correction-rules";
import { addDays, bkkDayKey } from "../time-rules";
import type { HrViewer } from "./access";

/** สาขาของพนักงานในวันนั้น (ยืมตัวชนะสาขาประจำ) — สาขาที่แถวตารางกะจะได้เมื่อเขียน */
export async function unitOnDay(ctx: LookupCtx, employeeId: string, day: string): Promise<string | null> {
  const e = await employeeLite(ctx, employeeId);
  return e ? unitOfDay(e, day) : null;
}
export type LookupCtx = { tenantId: string; systemId: string };
const dayOf = (d: Date): string => d.toISOString().slice(0, 10);

/** สาขาอยู่ในขอบเขตของผู้กระทำไหม (null = ยังไม่ระบุสาขา ⇒ เฉพาะผู้ดูแลทุกสาขา) */
export function coversUnit(v: HrViewer, unitId: string | null): boolean {
  const s = hrScopeOf(v);
  return s.unitIds === "*" || (!!unitId && s.unitIds.includes(unitId));
}

const EMP = { id: true, name: true, code: true, unitId: true, active: true, linkedUserId: true, units: { select: { id: true, unitId: true, fromDate: true, toDate: true }, take: 200 } } as const;
export async function employeeLite(ctx: LookupCtx, id: string) {
  return id ? tenantDb(ctx).hrEmployee.findFirst({ where: { id }, select: EMP }) : null;
}
export type EmployeeLite = NonNullable<Awaited<ReturnType<typeof employeeLite>>>;
/** สาขาของพนักงาน ณ วันนั้น (ยืมตัวชนะสาขาประจำ) อยู่ในขอบเขตไหม — กติกาเดียวกับ correction.ts / ot.ts */
export const coversEmployeeOn = (v: HrViewer, e: EmployeeLite, day: string): boolean => coversUnit(v, unitOfDay(e, day));
export const employeeLabel = (e: { name: string; code?: string | null } | null | undefined): string => (e ? [e.name, e.code ? `รหัส ${e.code}` : ""].filter(Boolean).join(" · ") : "ไม่พบ");

/** ชื่อสาขาในขอบเขตของผู้กระทำ — ไม่รู้จัก/นอกขอบเขต = null */
export async function unitNameFor(ctx: LookupCtx, v: HrViewer, unitId: string): Promise<string | null> {
  return (await unitsForScope(ctx.tenantId, hrScopeOf(v))).find((u) => u.id === unitId)?.name ?? null;
}
export async function shiftLite(ctx: LookupCtx, id: string) {
  return id ? tenantDb(ctx).hrShift.findFirst({ where: { id }, select: { id: true, name: true, startMin: true, endMin: true, breakMin: true, crossesMidnight: true, active: true, unitId: true } }) : null;
}

/** กะในตาราง 1 แถว + จำนวนคำขอสลับกะที่ยังเปิดบนแถวนี้ (ย้าย/ลบ = ถูกยกเลิกไปด้วย) */
export async function rosterEntryLite(ctx: LookupCtx, id: string) {
  const db = tenantDb(ctx);
  const r = id
    ? await db.hrRosterEntry.findFirst({
        where: { id },
        select: { id: true, employeeId: true, date: true, shiftId: true, unitId: true, startMin: true, endMin: true, published: true, publishedAt: true, employee: { select: { name: true, code: true } }, shift: { select: { name: true } } },
      })
    : null;
  if (!r) return null;
  const openSwaps = await db.hrShiftSwapRequest.count({ where: { status: { in: ["AWAITING_PEER", "PENDING"] }, OR: [{ fromEntryId: r.id }, { toEntryId: r.id }] } });
  return { ...r, day: dayOf(r.date), openSwaps };
}
export type RosterEntryLite = NonNullable<Awaited<ReturnType<typeof rosterEntryLite>>>;

const PUNCH_BACK_DAYS = CORRECTION_RULES.BACK_DAYS + 5;
/**
 * การลงเวลาที่ยังมีผลและผู้กระทำแก้ได้ — ผ่านตัวอ่านของฟอร์มหน้าจอ (correction.ts correctablePunches: ตัดแถวที่ยกเลิก + ตรวจสาขา ณ วันท้ายช่วง) ไม่อ่านตารางลงเวลาเอง
 *   `day` = วันของเวลาใหม่ (ถ้ามี) ลองก่อน แล้วจึงวันนี้ · เก่ากว่าเพดานของการขอแก้ = ไม่พบ
 */
export async function punchFor(ctx: LookupCtx, v: HrViewer, employeeId: string, id: string, day?: string) {
  const today = bkkDayKey(new Date());
  for (const to of new Set([...(day ? [day] : []), today])) {
    const hit = (await correctablePunches(ctx, v, { employeeIds: [employeeId], from: addDays(to, -PUNCH_BACK_DAYS), to })).find((p) => p.id === id);
    if (hit) return hit;
  }
  return null;
}
/** การลงเวลาที่ยังมีผลของพนักงานในวันนั้น — ให้การเสนอ "เพิ่มเวลาที่ขาด" รู้ว่ามีคนเพิ่ม/แก้ไปแล้วระหว่างรอยืนยัน */
export const punchesOn = async (ctx: LookupCtx, v: HrViewer, employeeId: string, day: string): Promise<string[]> =>
  (await correctablePunches(ctx, v, { employeeIds: [employeeId], from: day, to: day })).map((p) => `${p.id}:${p.kind}:${new Date(p.at).toISOString()}`).sort();
export async function correctionLite(ctx: LookupCtx, id: string) {
  return tenantDb(ctx).hrTimeCorrection.findFirst({
    where: { id },
    select: { id: true, status: true, action: true, kind: true, proposedAt: true, originalAt: true, requestedByUserId: true, employee: { select: { name: true, linkedUserId: true } } },
  });
}
export async function otRequestLite(ctx: LookupCtx, id: string) {
  return tenantDb(ctx).hrOtRequest.findFirst({ where: { id }, select: { id: true, status: true, startAt: true, endAt: true, requestedByUserId: true, employee: { select: { name: true, linkedUserId: true } } } });
}
/**
 * ใบลา + ผู้กระทำเป็นคู่กรณีไหม (เจ้าของใบ · ผู้ยื่นแทน · ผู้ยื่นในสายอนุมัติ) · canCancel = ใบที่รออยู่ ผู้กระทำยกเลิกได้ตามกติกาของ service.ts cancelLeave:
 *   มีสายอนุมัติที่รออยู่ ⇒ เฉพาะผู้ยื่นในสาย (พนักงานที่มีบัญชี = ตัวเขาเอง ไม่ใช่ผู้ยื่นแทน) · ไม่มีสาย ⇒ เจ้าของใบหรือผู้ยื่นแทน
 */
export async function leaveLite(ctx: LookupCtx, id: string, userId: string) {
  const db = tenantDb(ctx);
  const r = await db.hrLeave.findFirst({ where: { id }, select: { id: true, status: true, type: true, days: true, fromDate: true, toDate: true, employeeId: true, filedById: true, decidedById: true, employee: { select: { name: true, linkedUserId: true } } } });
  if (!r) return null;
  const chain = await db.approvalRequest.findMany({ where: { tenantId: ctx.tenantId, entityType: "HrLeave", entityId: id }, select: { status: true, requestedById: true }, take: 20 });
  const linked = r.employee.linkedUserId === userId;
  const party = linked || r.filedById === userId;
  const open = chain.find((c) => c.status === "PENDING");
  const canCancel = open ? open.requestedById === userId || (open.requestedById === r.employeeId && linked) : party;
  return { ...r, linked, mine: party || chain.some((c) => c.requestedById === userId), canCancel, from: dayOf(r.fromDate), to: dayOf(r.toDate) };
}
export async function checklistTaskLite(ctx: LookupCtx, id: string) {
  return tenantDb(ctx).hrOnboardingTask.findFirst({ where: { id }, select: { id: true, employeeId: true, kind: true, title: true, doneAt: true, employee: { select: { name: true, linkedUserId: true } } } });
}
