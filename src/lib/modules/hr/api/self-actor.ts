// self-actor.ts — ผู้กระทำของ op "ของฉัน" (/me/*) → SelfActor ของ hr/self.ts (HRAPI-10/11 · มติ B5)
//
// 🔴 ตัวตนมาจากบัญชีเท่านั้น: ไม่มีฟังก์ชันใดรับ employeeId · ทุกแถวค้นด้วย (ร้าน, ระบบ, พนักงานของบัญชีนี้, id) ⇒ id ของคนอื่น/สาขาอื่น/ร้านอื่น/ไม่มีจริง = null เหมือนกัน
// 🔴 บัญชีเดียวผูกพนักงานสองระบบในร้านเดียว: หน้า "ของฉัน" ใช้ระบบเดียว (employeeOfUser) — ระบบที่ขอไม่ใช่ระบบนั้น หรือพนักงานคนละแถว = ปฏิเสธ (ไม่ทำงานให้อีกคนเงียบ ๆ)
// hr/self.ts ลาก `@/lib/env` มาด้วย ⇒ โหลดตอนเรียก (fitness F10)
import type { ApiActor } from "@/lib/api/actor";
import { ApiError } from "@/lib/api/respond";
import { tenantDb } from "@/lib/core/db";
import { thaiDateKey } from "@/lib/ui/date";
import type { SelfActor } from "../self";
import { hrPersonOf, hrSelfEmployee, isShopOwner } from "./actor";
import type { HrTarget } from "./access";
import { hrForbidden, hrNotFound, hrNotLinked, hrUnprocessable } from "./http-errors";
import { leaveRefusalText, planLeaveRequest } from "../leave";
import { LEAVE_TEXT } from "../leave-rules";

export const selfSvc = () => import("../self");
export const slipSvc = () => import("../payslip");

const OTHER_SYSTEM_TH = "บัญชีนี้ใช้หน้า \"ของฉัน\" กับระบบงานบุคคลอีกระบบหนึ่งของร้าน — ไม่ต้องระบุระบบ แล้วลองใหม่อีกครั้ง";
const OTHER_SYSTEM_EN = "This account's self-service belongs to another HR system of the shop. Leave hrSystemId out.";
const ENDED_TH = "สถานะพนักงานของคุณสิ้นสุดแล้ว — ดูประวัติของตัวเองได้ แต่ยื่นหรือแก้คำขอไม่ได้";

/** ตัวพนักงานเองของคำขอนี้ */
export type Mine = { sa: SelfActor; ctx: { tenantId: string; systemId: string }; employeeId: string; userId: string; role: string; active: boolean };

/** ตัวตนของคนใน actor ตามกติกาของหน้า "ของฉัน" — ไม่ผูก = 403 · คนละระบบ = 403 (อ่านได้แม้พ้นสภาพ) */
export async function mineOf(actor: ApiActor): Promise<Mine> {
  const p = hrPersonOf(actor);
  if (!p) throw hrNotLinked();
  const sa: SelfActor = { tenantId: actor.tenantId, userId: p.userId, role: p.role, unitAccess: p.unitAccess, permissions: p.permissions };
  const me = await (await selfSvc()).resolveSelf(sa);
  if (!me) throw hrNotLinked();
  if (me.ctx.systemId !== actor.systemId) throw hrForbidden(OTHER_SYSTEM_TH, OTHER_SYSTEM_EN);
  return { sa, ctx: me.ctx, employeeId: me.employeeId, userId: p.userId, role: p.role, active: me.active };
}
/** งานเขียน: ต้องยังทำงานอยู่ และเป็นพนักงานแถวเดียวกับที่ด่านของฐานเห็น (hrSelfEmployee) */
export async function mineForWrite(actor: ApiActor): Promise<Mine> {
  const me = await mineOf(actor);
  if (!me.active) throw hrForbidden(ENDED_TH, "This employment has ended. Reading is still possible, requests are not.");
  if ((await hrSelfEmployee(actor)).employeeId !== me.employeeId) throw hrNotLinked();
  return me;
}
/** ใบของคนนี้มีผลทันทีไหม (เจ้าของร้าน — service.ts requestLeave / correction.ts / swap.ts ตัดสินด้วยสมาชิกภาพเดียวกัน) */
export const isOwnerSelf = (me: Mine): Promise<boolean> => isShopOwner(me.ctx.tenantId, me.userId);

/** ผลของ hr/self.ts: ไม่พบ/ไม่ใช่ของตัวเอง = 404 เดียว · ไม่ผูก = 403 · อื่น ๆ คืนตามเดิม (ตัวห่อแปลง ok:false เป็นคำปฏิเสธ) */
type Outcome = { ok: true } | { ok: false; reason: string; code?: string };
type Done<R> = Extract<R, { ok: true }>;
export async function selfResult<R extends Outcome>(r: R, code = "REFUSED"): Promise<Done<R> | { ok: false; code: string; reason: string }> {
  if (r.ok) return r as Done<R>;
  const { SELF_TEXT } = await selfSvc();
  if (r.reason === SELF_TEXT.notFound || r.code === "NO") throw hrNotFound();
  if (r.reason === SELF_TEXT.noEmployee) throw hrNotLinked();
  return { ok: false, code: r.code ?? code, reason: r.reason };
}
/** ตัวอ่านของ hr/self.ts — ปฏิเสธ = โยน */
export async function selfRead<R extends Outcome>(r: R): Promise<Done<R>> {
  const x = await selfResult(r);
  if (!x.ok) throw hrNotFound();
  return x as Done<R>;
}

/**
 * เป้าหมายของข้อเสนอที่ตอนนี้ทำไม่ได้: ตอนเสนอ = บอกเหตุผล · ตอนเจ้าตัวกดยืนยัน = `gone` (ปล่อยให้ลงมือแล้วล้มครั้งเดียวเพราะข้อมูลเปลี่ยน — ไม่ใช่เรื่องสิทธิ์)
 */
export function cannotNow(actor: ApiActor, e: ApiError): HrTarget {
  if (actor.kind === "assistant") throw e;
  return { ok: false, gone: true };
}
export const GONE: HrTarget = { ok: false, gone: true };

/**
 * คำนวณครั้งเดียวต่อการเรียกเครื่องมือ/การกดยืนยันหนึ่งครั้ง (actor สร้างใหม่ทุกครั้ง) — target · basis · card ใช้ภาพเดียวกัน (HRAPI-10-FIX · N9)
 *   ตอนกดยืนยัน actor เป็นตัวใหม่เสมอ ⇒ ข้อมูลที่เปลี่ยนระหว่างรอยังถูกจับด้วย basis
 */
const ONCE = new WeakMap<ApiActor, Map<string, Promise<unknown>>>();
export function oncePerCall<T>(actor: ApiActor, key: unknown, fn: () => Promise<T>): Promise<T> {
  let m = ONCE.get(actor);
  if (!m) ONCE.set(actor, (m = new Map()));
  const k = JSON.stringify(key);
  if (!m.has(k)) m.set(k, fn());
  return m.get(k) as Promise<T>;
}

// ═════════════ ใบลาก่อนยื่น (me.leaves.preview และ me.leaves.create ใช้ตัวเดียวกัน — HRAPI-10-FIX · F4) ═════════════
export type LeaveIn = { policyId: string; fromDate: string; toDate: string; halfDay?: "AM" | "PM"; hours?: number };
/** สิ่งที่หน้าจอโชว์ก่อนกดส่ง: ชื่อประเภท · จำนวนวัน · กะที่ทับ · คงเหลือหลังลา — ประเภทที่ใช้ไม่ได้ ครึ่งวัน/ชั่วโมงที่ไม่อนุญาต และกติกาอื่นของการยื่น = ปฏิเสธด้วยข้อความของบริการ */
export async function leavePlan(m: Mine, i: LeaveIn) {
  const s = await selfSvc();
  const form = await s.myLeaveForm(m.sa);
  const pol = form.ok ? form.policies.find((p) => p.id === i.policyId) : undefined;
  if (!form.ok || !pol) throw hrUnprocessable(LEAVE_TEXT.policyNf);
  try {
    await planLeaveRequest(m.ctx, { employeeId: m.employeeId, type: pol.category, policyId: pol.id, fromDate: i.fromDate, toDate: i.toDate, halfDay: i.halfDay ?? null, hours: i.hours ?? null });
  } catch (e) {
    const t = leaveRefusalText(e);
    throw t ? hrUnprocessable(t) : e;
  }
  const pv = await s.myLeavePreview(m.sa, { policyId: i.policyId, fromDate: i.fromDate, toDate: i.toDate, halfDay: i.halfDay, hours: i.hours });
  if (!pv.ok) throw hrUnprocessable(pv.reason);
  return { name: pol.name, category: String(pol.category), days: pv.days, unlimited: form.balances.find((b) => b.policyId === pol.id)?.unlimited === true, after: pv.availableAfter, shifts: pv.shifts };
}

// ═════════════ แถวของตัวเองตาม id (null = ไม่มี/ไม่ใช่ของตัวเอง) ═════════════
const own = (me: Mine, id: string | undefined) => ({ id: id ?? "", tenantId: me.ctx.tenantId, systemId: me.ctx.systemId, employeeId: me.employeeId });
const dayOf = (d: Date | null | undefined): string | null => (d ? d.toISOString().slice(0, 10) : null);

export async function ownLeave(me: Mine, id: string | undefined) {
  const l = await tenantDb(me.ctx).hrLeave.findFirst({ where: own(me, id), select: { type: true, fromDate: true, toDate: true, days: true, halfDay: true, hours: true, status: true, decidedById: true, policy: { select: { name: true } } } });
  return l && { type: String(l.type), policyName: l.policy?.name ?? null, from: dayOf(l.fromDate)!, to: dayOf(l.toDate)!, days: l.days === null ? null : Number(l.days), halfDay: l.halfDay, hours: l.hours === null ? null : Number(l.hours), status: String(l.status), decidedById: l.decidedById };
}
export async function ownOt(me: Mine, id: string | undefined) {
  const o = await tenantDb(me.ctx).hrOtRequest.findFirst({ where: own(me, id), select: { date: true, startAt: true, endAt: true, minutes: true, status: true } });
  return o && { day: dayOf(o.date)!, startAt: o.startAt, endAt: o.endAt, minutes: o.minutes, status: String(o.status) };
}
export async function ownCorrection(me: Mine, id: string | undefined) {
  const c = await tenantDb(me.ctx).hrTimeCorrection.findFirst({ where: own(me, id), select: { action: true, kind: true, day: true, originalAt: true, proposedAt: true, status: true } });
  return c && { action: String(c.action), kind: String(c.kind), day: dayOf(c.day), originalAt: c.originalAt, proposedAt: c.proposedAt, status: String(c.status) };
}
/** การลงเวลาที่ยังมีผลของตัวเอง — ตัวอ่านเดียวกับฟอร์มของหน้าจอ (ไม่เพิ่มตัวอ่าน HrAttendance ใหม่ · h2.6 S1.3) · ย้อนได้สุดเพดานของตัวอ่าน 62 วัน (ขอแก้ได้ 35 วันอยู่แล้ว) */
export async function ownPunch(me: Mine, id: string | undefined) {
  const to = todayTh();
  const from = new Date(Date.parse(`${to}T00:00:00Z`) - 61 * 86_400_000).toISOString().slice(0, 10);
  const r = await (await selfSvc()).myCorrectablePunches(me.sa, { from, to });
  const p = r.ok ? r.items.find((x) => x.id === id) : undefined;
  return p ? { kind: p.kind, at: p.at } : null;
}
export async function ownAdvance(me: Mine, id: string | undefined) {
  return tenantDb(me.ctx).hrPayAdjustment.findFirst({ where: { ...own(me, id), kind: "ADVANCE" }, select: { periodKey: true, amountSatang: true, status: true, runId: true, requestedById: true } });
}
/** ใบเบิกล่วงหน้าที่ยังเปิดอยู่ของตัวเอง (รออนุมัติ · อนุมัติแล้วยังไม่เข้ารอบจ่าย — กติกาเดียวกับ payroll.ts openAdvanceWhere) */
export async function openAdvances(me: Mine): Promise<number> {
  return tenantDb(me.ctx).hrPayAdjustment.count({ where: { tenantId: me.ctx.tenantId, systemId: me.ctx.systemId, employeeId: me.employeeId, kind: "ADVANCE", runId: null, status: { in: ["PENDING", "APPROVED"] } } });
}
export async function ownSalaryCert(me: Mine, id: string | undefined) {
  return tenantDb(me.ctx).hrSalaryCertificate.findFirst({ where: own(me, id), select: { status: true, purpose: true, requestedAt: true } });
}
export type SwapSide = { day: string; startMin: number; endMin: number; crossesMidnight: boolean; shiftName: string; holderId: string };
/** คำขอสลับกะที่ตัวเองเป็นผู้ขอ/ผู้รับ (ตาม `as`) + กะสองฝั่งตอนนี้ + ฝ่ายใดเป็นเจ้าของร้านไหม (เจ้าของร้าน = ตอบรับแล้วกะย้ายทันที) */
export async function ownSwap(me: Mine, id: string | undefined, as: "REQUESTER" | "TARGET") {
  const db = tenantDb(me.ctx);
  const s = await db.hrShiftSwapRequest.findFirst({
    where: { id: id ?? "", tenantId: me.ctx.tenantId, systemId: me.ctx.systemId, ...(as === "TARGET" ? { targetEmployeeId: me.employeeId } : { requesterEmployeeId: me.employeeId }) },
    select: { status: true, fromEntryId: true, toEntryId: true, requesterEmployeeId: true, targetEmployeeId: true },
  });
  if (!s) return null;
  const peerId = as === "TARGET" ? s.requesterEmployeeId : s.targetEmployeeId;
  const [entries, people] = await Promise.all([
    db.hrRosterEntry.findMany({ where: { id: { in: [s.fromEntryId, ...(s.toEntryId ? [s.toEntryId] : [])] } }, select: { id: true, employeeId: true, date: true, startMin: true, endMin: true, crossesMidnight: true, shift: { select: { name: true } } } }),
    db.hrEmployee.findMany({ where: { id: { in: [s.requesterEmployeeId, ...(s.targetEmployeeId ? [s.targetEmployeeId] : [])] } }, select: { id: true, name: true, linkedUserId: true } }),
  ]);
  const side = (entryId: string | null): SwapSide | null => {
    const e = entries.find((x) => x.id === entryId);
    return e ? { day: dayOf(e.date)!, startMin: e.startMin, endMin: e.endMin, crossesMidnight: e.crossesMidnight, shiftName: e.shift.name, holderId: e.employeeId } : null;
  };
  let ownerParty = false;
  for (const p of people) ownerParty ||= await isShopOwner(me.ctx.tenantId, p.linkedUserId);
  return { status: String(s.status), peerName: people.find((p) => p.id === peerId)?.name ?? "", from: side(s.fromEntryId), to: side(s.toEntryId), trade: s.toEntryId !== null, ownerParty };
}

/**
 * รับกะที่มีกะของ "วันนี้" อยู่ในคำขอ (HRAPI-10-FIX · F9): กะที่จะได้เริ่ม/เลิกไปแล้วไหม · กะที่จะเสียลงเวลาเข้าไว้แล้วไหม — บริการกันแค่วันที่ผ่านไปแล้ว
 *   ลงเวลาเข้า = มีเวลาเข้าในช่วง 4 ชั่วโมงก่อนกะถึงเลิกกะ (ตัวอ่านเดียวกับ ownPunch)
 */
export async function swapTodayFacts(me: Mine, s: { from: SwapSide | null; to: SwapSide | null }): Promise<{ started: boolean; over: boolean; clockedIn: boolean }> {
  const now = bkkOf(new Date());
  const min = Number(now.time.slice(0, 2)) * 60 + Number(now.time.slice(3));
  const [get, lose] = [s.from, s.to].map((x) => (x?.day === now.day ? x : null));
  let clockedIn = false;
  if (lose) {
    const r = await (await selfSvc()).myCorrectablePunches(me.sa, { from: now.day, to: now.day });
    clockedIn = r.ok && r.items.some((p) => { const t = bkkOf(p.at).time; const at = Number(t.slice(0, 2)) * 60 + Number(t.slice(3)); return p.kind === "IN" && at >= lose.startMin - 240 && (lose.crossesMidnight || at <= lose.endMin); });
  }
  return { started: !!get && min >= get.startMin, over: !!get && !get.crossesMidnight && min >= get.endMin, clockedIn };
}

// ═════════════ ข้อความ ═════════════
export const todayTh = (): string => thaiDateKey();
/** นาทีจากเที่ยงคืน → "08:00" */
export const hmOf = (min: number): string => `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
/** เวลาไทยของจุดเวลา → { day, time } */
export function bkkOf(at: Date | string): { day: string; time: string } {
  const s = new Date(new Date(at).getTime() + 7 * 3_600_000).toISOString();
  return { day: s.slice(0, 10), time: s.slice(11, 16) };
}
