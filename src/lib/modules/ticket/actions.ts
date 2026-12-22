"use server";
// ─────────────────────────────────────────────────────────────
// ticket/actions.ts — server action ของจอตั๋วฝั่งร้าน (RUN TRIPS K1.2 b1a · ใบ K1.2-current §8.4.2)
//   ตัวส่งต่อบาง ๆ: requireUnit(unitSlug) → ctx = {tenantId จาก session, actorUserId จาก session} → ตัวห่อ …As / ตัวอ่าน a2v → revalidatePath
// 🔴 ห้ามรับ actorUserId/tenantId จากฟอร์ม (ลบทิ้งจาก input ก่อนส่ง · unitId มาจาก slug ทับค่าใน input)
// 🔴 ไม่ตรวจสิทธิ์รายคำสั่งซ้ำ — บริการตรวจ (FORBIDDEN) · ชั้นนี้มีแค่ด่านหยาบระดับโมดูล (มีสิทธิ์ตั๋วอย่างน้อยหนึ่งข้อในหน่วยนี้ · F6 ของ fitness)
//    ห้ามเรียกคำสั่งแกน (createOrder/markPaid/cancelOrder/checkIn/… แบบไม่มี As)
// ─────────────────────────────────────────────────────────────
import { revalidatePath } from "next/cache";
import { getAuth, requireUnit } from "@/lib/core/context";
import { assertCan, evaluate, type MembershipCtx } from "@/lib/core/rbac";
import {
  addTicketTypeAs,
  archiveEventAs,
  cancelOrderAs,
  checkInAs,
  createEventAs,
  sellAtCounterAs,
  setEventStatusAs,
  updateEventAs,
  updateTicketTypeAs,
  type CheckInAsResult,
} from "./service";
import { createSessions, setChannelQuotaAs, setSessionCapacity, setSessionStatus, setTypeDefaultQuota, setTypeQuota, updateSession } from "./sessions";
import { decideTicketSlipAs, markPaidNoSlipAs, resolveTicketSlipUnapplied, ticketSlipImageAs } from "./slip-review";
import { previewTypeDefaultQuota } from "./screens"; // ออเดอร์ของรอบโหลดฝั่งหน้า server แล้วตัดช่อง (redact.ts) — ไม่มี action อ่านออเดอร์ (MAJOR-3)

type Body = Record<string, unknown>;
const isRec = (v: unknown): v is Body => typeof v === "object" && v !== null && !Array.isArray(v);

/** สิทธิ์ของโมดูลตั๋วทั้งหมด (core/permissions.ts) — ด่านหยาบ: ต้องมีอย่างน้อยหนึ่งข้อ (สิทธิ์รายคำสั่งตัดสินในบริการ) */
const TICKET_ACTIONS = [
  "ticket.event.create", "ticket.event.setStatus", "ticket.event.archive", "ticket.type.create", "ticket.type.delete",
  "ticket.order.create", "ticket.order.markPaid", "ticket.order.cancel", "ticket.checkin.scan",
  "ticket.settings.edit", "ticket.settings.money", "ticket.session.edit", "ticket.quota.edit",
] as const;

/** ด่านของทุก action: หน่วยจาก slug (ไม่ใช่ของร้าน/เข้าไม่ได้ ⇒ 404) · มีสิทธิ์ตั๋วอย่างน้อยหนึ่งข้อ · ctx จาก session เท่านั้น */
async function enter(unitSlug: string, input: unknown) {
  const { auth, unit } = await requireUnit(unitSlug);
  const m: MembershipCtx = { role: auth.active.role, unitAccess: auth.active.unitAccess as string[], permissions: auth.active.permissions as Record<string, unknown> };
  if (!TICKET_ACTIONS.some((action) => evaluate(m, { module: "ticket", action, unitId: unit.id }))) assertCan(m, { module: "ticket", action: TICKET_ACTIONS[0], unitId: unit.id });
  const body: Body = isRec(input) ? { ...input } : {};
  delete body.actorUserId;
  delete body.tenantId;
  body.unitId = unit.id;
  return { ctx: { tenantId: auth.active.tenantId, actorUserId: auth.user.id }, input: body };
}
function refresh(unitSlug: string) {
  revalidatePath(`/app/u/${unitSlug}/ticket`, "layout");
}
/** เขียน → ผลของตัวห่อตรงตัว · สำเร็จ ⇒ revalidate */
async function write<R>(unitSlug: string, input: unknown, fn: (ctx: { tenantId: string; actorUserId: string }, input: Body) => Promise<R>): Promise<R> {
  const e = await enter(unitSlug, input);
  const r = await fn(e.ctx, e.input);
  refresh(unitSlug);
  return r;
}

// ─────────────────────────── อีเวนต์ (B1 · B2 หัว) ───────────────────────────
export async function createEventAction(unitSlug: string, input: unknown) {
  return write(unitSlug, input, createEventAs);
}
export async function updateEventAction(unitSlug: string, input: unknown) {
  return write(unitSlug, input, updateEventAs);
}
export async function setEventStatusAction(unitSlug: string, input: unknown) {
  return write(unitSlug, input, setEventStatusAs);
}
export async function archiveEventAction(unitSlug: string, input: unknown) {
  return write(unitSlug, input, archiveEventAs);
}

// ─────────────────────────── รอบ (B2 ชุด · B3 แผง) ───────────────────────────
export async function createSessionsAction(unitSlug: string, input: unknown) {
  return write(unitSlug, input, createSessions);
}
export async function updateSessionAction(unitSlug: string, input: unknown) {
  return write(unitSlug, input, updateSession);
}
export async function setSessionStatusAction(unitSlug: string, input: unknown) {
  return write(unitSlug, input, setSessionStatus);
}
export async function setSessionCapacityAction(unitSlug: string, input: unknown) {
  return write(unitSlug, input, setSessionCapacity);
}
export async function setTypeQuotaAction(unitSlug: string, input: unknown) {
  return write(unitSlug, input, setTypeQuota);
}
export async function setChannelQuotaAction(unitSlug: string, input: unknown) {
  return write(unitSlug, input, setChannelQuotaAs);
}

// ─────────────────────────── ประเภทตั๋ว (B4) ───────────────────────────
export async function addTypeAction(unitSlug: string, input: unknown) {
  return write(unitSlug, input, addTicketTypeAs);
}
export async function updateTypeAction(unitSlug: string, input: unknown) {
  return write(unitSlug, input, updateTicketTypeAs);
}
/** ปิดขายประเภท = updateTicketTypeAs {active:false} (บริการตรวจ ticket.type.delete) */
export async function removeTypeAction(unitSlug: string, input: unknown) {
  const ticketTypeId = isRec(input) ? input.ticketTypeId : undefined;
  return write(unitSlug, { ticketTypeId, active: false }, updateTicketTypeAs);
}
export async function setTypeDefaultQuotaAction(unitSlug: string, input: unknown) {
  return write(unitSlug, input, setTypeDefaultQuota);
}
/** ตัวอ่าน (ไม่เขียน) — ผลตัวอย่างก่อนบันทึกโควตาตั้งต้น (D8) */
export async function previewTypeDefaultQuotaAction(unitSlug: string, input: unknown) {
  const e = await enter(unitSlug, input);
  return previewTypeDefaultQuota(e.ctx, e.input);
}

// ─────────────────────────── ขายหน้าร้าน (B5) ───────────────────────────
/** ขายหน้าร้าน — sellAtCounterAs เท่านั้น (requestId มาจากฟอร์ม · คงที่เมื่อส่งซ้ำ) */
export async function sellAtCounterAction(unitSlug: string, input: unknown) {
  return write(unitSlug, input, sellAtCounterAs);
}
/** K1.3 b2a (มติ Q7) ▸ ออเดอร์ที่มีสลิปรอตรวจ ⇒ STATE_CONFLICT/SLIP_WAITING (ต้องตัดสินสลิปก่อน) · ไม่มี ⇒ markPaidAs เดิม ◂ */
export async function markPaidAction(unitSlug: string, input: unknown) {
  return write(unitSlug, input, markPaidNoSlipAs);
}
export async function cancelOrderAction(unitSlug: string, input: unknown) {
  return write(unitSlug, input, cancelOrderAs);
}

// ─────────────────────────── คิวสลิป (K1.3 b2a · จอ /ticket/slips) ───────────────────────────
/**
 * ทางเข้าของสลิป (J-5): ไม่ใช้ด่านหยาบ enter() เพราะผู้มีแค่ payments.slip.review (ไม่มีสิทธิ์ ticket.* เลย) ต้องตรวจสลิปได้
 *   ด่าน = requireUnit (หน่วยของร้านที่เข้าได้) → บริการตัดสินสิทธิ์จากสมาชิกภาพสด (payments.slip.review · + ticket.order.cancel เมื่อยกเลิกด้วย)
 */
async function enterSlip(unitSlug: string, input: unknown) {
  const { auth, unit } = await requireUnit(unitSlug);
  const body: Body = isRec(input) ? { ...input } : {};
  delete body.actorUserId;
  delete body.tenantId;
  body.unitId = unit.id;
  return { ctx: { tenantId: auth.active.tenantId, actorUserId: auth.user.id }, input: body };
}
/** ตัดสินสลิป · สำเร็จ ⇒ ปลุกคิวทันที (ลงเงิน/ออกตั๋วไม่รอ cron) */
export async function decideSlipAction(unitSlug: string, input: unknown) {
  const e = await enterSlip(unitSlug, input);
  const r = await decideTicketSlipAs(e.ctx, e.input);
  if (r.ok) (await import("@/lib/outbox-consumers")).scheduleDrain();
  refresh(unitSlug);
  return r;
}
export async function resolveUnappliedAction(unitSlug: string, input: unknown) {
  const e = await enterSlip(unitSlug, input);
  const r = await resolveTicketSlipUnapplied(e.ctx, e.input);
  refresh(unitSlug);
  return r;
}
/** ลิงก์รูปสลิป ≤ 300 วิ — ออกตอนกดดูเท่านั้น (ไม่ revalidate) */
export async function slipImageAction(unitSlug: string, input: unknown) {
  const e = await enterSlip(unitSlug, input);
  return ticketSlipImageAs(e.ctx, e.input);
}

// ─────────────────────────── เช็กอิน (B8 · K1.2 b1b) ───────────────────────────
/**
 * เช็กอิน = checkInAs เท่านั้น (ticket.checkin.scan ตรวจในบริการ ⇒ ไม่มีสิทธิ์ = FORBIDDEN) · ผลรูปขยาย D10 ตรงตัว (entries · maxEntries · validFrom/validTo · ครั้งแรก)
 * ไม่ revalidatePath — สแกนติดกันต้องได้ผลเร็ว (ไม่รอเรนเดอร์หน้าใหม่ทั้งหน้า) · จอเรียก router.refresh เองหลังผ่านเพื่ออัปเดตยอดหัวหน้า
 * กันนับซ้ำ = UPDATE อะตอมของบริการ (ดับเบิลสแกน ⇒ ใบที่สองได้ ALREADY)
 */
export async function checkInAction(unitSlug: string, input: unknown): Promise<CheckInAsResult | { ok: false; code: string; reason?: string; details?: Record<string, unknown> }> {
  // m3: เซสชันหมด ⇒ บอกให้ล็อกอินใหม่ (ไม่ redirect กลางการสแกน · ไม่ใช่ "ไม่ทราบผล")
  if (!(await getAuth())) return { ok: false, code: "AUTH_REQUIRED", reason: "AUTH_REQUIRED" };
  const e = await enter(unitSlug, input);
  const r = await checkInAs(e.ctx, e.input);
  // m2: ตั๋วของงานอื่น ⇒ ไม่ส่งข้อมูลตั๋ว (ช่วงวัน/ครั้งที่ใช้/เวลาเข้า) กลับไปที่จอ
  if (!r.ok && r.code === "WRONG_EVENT") return { ok: false, code: r.code, reason: r.reason };
  return r;
}
