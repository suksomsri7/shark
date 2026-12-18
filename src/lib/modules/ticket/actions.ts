"use server";
// ─────────────────────────────────────────────────────────────
// ticket/actions.ts — server action ของจอตั๋วฝั่งร้าน (RUN TRIPS K1.2 b1a · ใบ K1.2-current §8.4.2)
//   ตัวส่งต่อบาง ๆ: requireUnit(unitSlug) → ctx = {tenantId จาก session, actorUserId จาก session} → ตัวห่อ …As / ตัวอ่าน a2v → revalidatePath
// 🔴 ห้ามรับ actorUserId/tenantId จากฟอร์ม (ลบทิ้งจาก input ก่อนส่ง · unitId มาจาก slug ทับค่าใน input)
// 🔴 ไม่ตรวจสิทธิ์รายคำสั่งซ้ำ — บริการตรวจ (FORBIDDEN) · ชั้นนี้มีแค่ด่านหยาบระดับโมดูล (มีสิทธิ์ตั๋วอย่างน้อยหนึ่งข้อในหน่วยนี้ · F6 ของ fitness)
//    ห้ามเรียกคำสั่งแกน (createOrder/markPaid/cancelOrder/checkIn/… แบบไม่มี As)
// ─────────────────────────────────────────────────────────────
import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { requireUnit } from "@/lib/core/context";
import { assertCan, evaluate, type MembershipCtx } from "@/lib/core/rbac";
import {
  addTicketTypeAs,
  archiveEventAs,
  cancelOrderAs,
  checkInAs,
  createEventAs,
  markPaidAs,
  sellAtCounterAs,
  setEventStatusAs,
  updateEventAs,
  updateTicketTypeAs,
  type CheckInResult,
} from "./service";
import { createSessions, setChannelQuotaAs, setSessionCapacity, setSessionStatus, setTypeDefaultQuota, setTypeQuota, updateSession } from "./sessions";
import { listSessionOrders, previewTypeDefaultQuota } from "./screens";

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
export async function markPaidAction(unitSlug: string, input: unknown) {
  return write(unitSlug, input, markPaidAs);
}
export async function cancelOrderAction(unitSlug: string, input: unknown) {
  return write(unitSlug, input, cancelOrderAs);
}
/** ตัวอ่าน (ไม่เขียน) — ออเดอร์ของรอบ แบ่งหน้า */
export async function listSessionOrdersAction(unitSlug: string, input: unknown) {
  const e = await enter(unitSlug, input);
  return listSessionOrders(e.ctx, e.input);
}

// ─────────────────────────── เช็กอิน (จอเดิม · b1b ทำจอใหม่) ───────────────────────────
/** จอเช็กอินเดิม (useActionState) — ส่งต่อ checkInAs · ผลรูป CheckInResult เดิม (ล้มที่ด่าน ⇒ ข้อความจาก ticket.json) */
export async function checkInAction(unitSlug: string, _prev: unknown, formData: FormData): Promise<CheckInResult> {
  const code = String(formData.get("code") ?? "");
  const eventId = String(formData.get("eventId") ?? "") || undefined;
  const e = await enter(unitSlug, { code, ...(eventId ? { eventId } : {}) });
  const r = await checkInAs(e.ctx, e.input);
  refresh(unitSlug);
  if (r.ok) return { ok: true, admission: { code: r.admission.code, typeName: r.admission.typeName, buyerName: r.admission.buyerName, eventName: r.admission.eventName } };
  const known = ["NOT_FOUND", "ALREADY", "VOID", "UNPAID", "WRONG_EVENT", "NOT_YET", "EXPIRED"] as const;
  type K = (typeof known)[number];
  const isKnown = (c: string): c is K => (known as readonly string[]).includes(c);
  // ล้มที่ด่าน/สิทธิ์/รูปข้อมูล (reason เป็นรหัส) ⇒ ข้อความจากไฟล์ข้อความ · ผลของแกน (reason เป็นข้อความเดิม) ⇒ คงเดิม
  if (r.reason && r.reason !== r.code && !/^[A-Z_]+$/.test(r.reason) && isKnown(r.code)) return { ok: false, reason: r.reason, code: r.code };
  const t = await getTranslations("ticket");
  const key = r.code === "FORBIDDEN" ? "FORBIDDEN" : r.code === "VALIDATION" ? "VALIDATION" : "NOT_FOUND";
  return { ok: false, reason: t(`err.${key}.title`), code: isKnown(r.code) ? r.code : "NOT_FOUND" };
}
