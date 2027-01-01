// proposals-batch-b.ts — ลงมือข้อเสนอชุด B ของ MCP (16 ธ.ค.) · booking · queue · chat · meeting · kb · coupon · inventory
//
// ผู้เรียก: proposals.ts — `executeProposal` (ด่านก่อนจอง `batchBPreClaim` · ไม่ผ่าน = คง PENDING) และ `dispatch` (`dispatchBatchB`)
// กติกา (เท่ากับ kind เดิมทุกข้อ + ด่านรายแถว):
//   - payload อ่านจากแถวข้อเสนอในฐานเท่านั้น · id ใน payload ไม่ใช่ใบผ่าน: โหลดแถวใหม่ "ในร้านนี้" ทุกครั้ง
//   - คนกด (m · userId) ต้องมองเห็นแถวแบบเดียวกับหน้าเว็บ (สาขา `canAccessUnit` · ห้องแชท `canAccessConvUnit` · สมาชิกห้อง `isChannelMember`)
//     และผ่านคีย์ของปุ่มเว็บด้วยตัวตัดสินของโมดูล (`canBookingAction` รายสถานะ/รายสาขา · `evaluate` พร้อม unitId ของคิว · `membershipCan`)
//   - สถานะเปลี่ยนตั้งแต่เสนอ (ยกเลิกแล้ว · บัตรถูกเรียกไปแล้ว · บทความถูกแก้ · คูปองถูกลบ) = ข้อความไทย ไม่ลงมือ
//   - ลงมือด้วย service ตัวเดียวกับปุ่มเว็บ (ผลข้างเคียง/บันทึก/outbox เท่าเว็บ) · ไม่มีการเขียนฐานตรงในไฟล์นี้
// service ของโมดูลโหลดตอนเรียก (ไฟล์นี้ถูก import แบบ lazy จาก proposals.ts)

import { ownAiEnabled } from "@/lib/core/own-ai"; // H2-R2 ▸ ข้อความตามสวิตช์ ◂
import { prisma, tenantDb } from "@/lib/core/db";
import { canAccessUnit, evaluate, type MembershipCtx } from "@/lib/core/rbac";
import type { BatchBKind } from "./kind-tables";
import { maskName } from "./mask-name"; // AIGAP2 ◂
import type { AppointmentStatus } from "@prisma/client";
import { contactDataRefusal, findContactData } from "./contact-data";

export type BConf = { tenantId: string; m: MembershipCtx; userId: string | null; proposalId: string };
type Ent = { type: string; id: string; unitId?: string | null };
/** run(out) — ตั้ง out.entity เมื่อรู้ id ของแถวที่แตะ (บันทึกการกระทำของเลขา แบบ kind เดิม · SEC S1.8) */
type Prepared = { note: string } | { run: (out: { entity?: Ent | null }) => Promise<string> };
type P = Record<string, unknown>;

const s = (v: unknown, max = 200): string => (typeof v === "string" ? v.trim().slice(0, max) : "");
const NO_PERSON = "รายการนี้ต้องรู้ตัวผู้กดยืนยัน — เปิดจากแอป/เว็บแล้วกดอีกครั้ง";
const NO_PERM = "คุณยังไม่มีสิทธิ์ทำรายการนี้ ให้ผู้มีสิทธิ์เป็นผู้กดยืนยัน";
const STALE = (what: string) => `${what} — ข้อเสนอนี้จึงใช้ไม่ได้แล้ว ให้ผู้ช่วยเสนอใหม่จากข้อมูลล่าสุด`;

export const BOOKING_STATUS_TH: Record<string, string> = {
  PENDING: "รอยืนยัน", CONFIRMED: "ยืนยันแล้ว", ARRIVED: "มาถึงแล้ว", DONE: "เสร็จแล้ว", NO_SHOW: "ไม่มา", CANCELLED: "ยกเลิก", QUEUED: "รอคิว", IN_SERVICE: "กำลังให้บริการ", LATE: "มาสาย",
};
/**
 * การแจ้งลูกค้าเมื่อเลื่อนนัด — service ไม่ส่งข้อความถึงลูกค้าเอง แต่ event `booking.rescheduled` ผ่าน `withAutomation`
 *   (กฎอัตโนมัติของร้านที่ตั้ง "เมื่อร้านเลื่อนนัด" ส่งข้อความได้) และ waitlist (ช่องเดิมอาจถูกเสนอให้ลูกค้าในรายชื่อรอ) — outbox-consumers.ts
 */
/**
 * เพดานข้อความเต็มบนการ์ดยืนยัน (meeting_post_message · kb_update_article) — สิ่งที่คนเห็นก่อนกด = ทั้งหมดที่จะถูกเขียน
 *   (การ์ดแชท AiChat · การ์ดอนุมัติของห้องเลขา/แอป แสดง summary เต็ม · กล่องรออนุมัติตัดที่ 200 ตัวอักษร — ดูรายงาน)
 */
export const CARD_BODY_MAX = 1500;
export const RESCHEDULE_NOTIFY_NOTE = "ระบบไม่ส่งข้อความแจ้งลูกค้าโดยตรง · กฎอัตโนมัติของร้าน (ถ้ามี) ยังทำงานตามปกติ และช่องเวลาเดิมอาจถูกเสนอให้ลูกค้าในรายชื่อรอ";
export const QUEUE_STATUS_TH: Record<string, string> = { WAITING: "รอเรียก", CALLED: "กำลังเรียก", SERVING: "กำลังให้บริการ", DONE: "เสร็จแล้ว", SKIPPED: "ข้ามไว้", CANCELLED: "ยกเลิก", NO_SHOW: "ไม่มา" };

// ─────────────────────────── ด่านการมองเห็น (ใช้ทั้งผู้เสนอ — tools-write-* — และคนกด) ───────────────────────────

/**
 * กิจการนี้ "เห็นนัด" ได้ไหม — ตัวเดียวกับ `apptUnits` ของเครื่องมืออ่าน (requireUnit = canAccessUnit ·
 *   กิจการคิวแถวเดียว ต้องผ่าน lineAccess(m).view เว้น OWNER) · m = null (คีย์ API กลาง) = ทุกกิจการของร้าน
 */
export async function apptUnitVisible(m: MembershipCtx | null, tenantId: string, unitId: string): Promise<boolean> {
  const unit = await prisma.businessUnit.findFirst({ where: { tenantId, id: unitId }, select: { id: true } });
  if (!unit) return false;
  if (!m) return true;
  if (!canAccessUnit(m, unitId)) return false;
  if (m.role === "OWNER") return true;
  const [{ lineSettingsOf }, { lineAccess }] = await Promise.all([import("@/lib/modules/booking/planner-run"), import("@/lib/modules/booking/line-access")]);
  return !(await lineSettingsOf(tenantId, unitId)) || lineAccess(m, unitId).view;
}

/** กิจการชนิดนี้ของร้านนี้ที่ m เปิดได้ (requireUnit) · m = null = คีย์กลาง (ทั้งร้าน) */
export async function unitOfType(m: MembershipCtx | null, tenantId: string, unitId: string, type: "BOOKING" | "QUEUE"): Promise<{ id: string; name: string } | null> {
  const u = await prisma.businessUnit.findFirst({ where: { tenantId, id: unitId, type }, select: { id: true, name: true } });
  if (!u) return null;
  return !m || canAccessUnit(m, u.id) ? u : null;
}

/** unitAccess ที่ส่งให้ service ของแชท — undefined = ทั้งร้าน (OWNER) · ตัวเดียวกับ chatUnitAccess ของเครื่องมืออ่าน */
export const chatUnitAccessOf = (m: MembershipCtx | null): string[] | undefined => (!m || m.role === "OWNER" ? undefined : m.unitAccess);

/**
 * ห้องแชทลูกค้าของร้านนี้ที่ m มองเห็น (ไม่ซ่อน · สาขาตาม canAccessConvUnit) ·
 *   m ต้องอ่านแชทได้ด้วย (`chat.conversation.read` — ตัวตัดสินเดียวกับเครื่องมืออ่าน chat_get_thread) ไม่งั้นคนที่ถือแค่คีย์ติดป้าย/มอบหมาย
 *   จะรู้ชื่อลูกค้าจาก id ได้ · ใช้ทั้งผู้เสนอ (tools-write-chat) และคนกด (prepChat) · m = null (คีย์ API กลาง) = ระดับร้าน
 */
export async function visibleConversation(m: MembershipCtx | null, tenantId: string, conversationId: string) {
  if (!conversationId) return null;
  if (m) {
    const { membershipCan } = await import("./tool-access");
    if (!membershipCan(m, { module: "chat", action: "chat.conversation.read" })) return null;
  }
  const conv = await prisma.chatConversation.findFirst({
    where: { id: conversationId, tenantId, hiddenAt: null },
    select: { id: true, systemId: true, unitId: true, status: true, assigneeUserId: true, contactId: true, tags: true, contact: { select: { displayName: true, customerId: true } } },
  });
  if (!conv) return null;
  const { canAccessConvUnit } = await import("@/lib/modules/chat/service");
  return canAccessConvUnit(chatUnitAccessOf(m), conv.unitId) ? conv : null;
}

/** ห้องแชทภายในของร้านนี้ (ระบบ MEETING · ไม่เก็บถาวร) */
export async function meetingChannelOf(tenantId: string, channelId: string) {
  if (!channelId) return null;
  const ch = await prisma.meetingChannel.findFirst({ where: { id: channelId, tenantId, archivedAt: null }, select: { id: true, name: true, systemId: true, kind: true } });
  if (!ch) return null;
  const sys = await prisma.appSystem.findFirst({ where: { id: ch.systemId, tenantId, type: "MEETING" }, select: { id: true } });
  return sys ? ch : null;
}

/** ระบบของร้านนี้ตามชนิด (id ต้องเป็นของร้านนี้และชนิดนี้) */
export async function systemOf(tenantId: string, systemId: string, type: "CHAT" | "MEETING" | "COUPON" | "INVENTORY") {
  if (!systemId) return null;
  return prisma.appSystem.findFirst({ where: { id: systemId, tenantId, type }, select: { id: true, name: true } });
}

/** โค้ดเฉพาะคน (perMemberCode) — คีย์เดียวกับ REST คูปองของระบบสมาชิก ตัดสินด้วย hasMemberPerm (ตัวเดียวกับ coupon_list/coupon_get) */
async function canManagePersonalCodes(m: MembershipCtx, userId: string | null): Promise<boolean> {
  const { membershipCan } = await import("./tool-access");
  return membershipCan(m, { module: "member", action: "member.promo.manage" }, userId ?? "");
}

/** โค้ดเฉพาะคนบนการ์ด/ผลลัพธ์ (การ์ดอาจถูกเห็นในห้องรวมโดยคนที่ไม่มี member.promo.manage) — 2 ตัวแรก + *** */
export const maskPersonalCode = (code: string, personal: boolean): string => (personal ? `${[...code].slice(0, 2).join("")}***` : code);

/** สภาพวันพิเศษของวันนั้นตอนเสนอ (booking_add_closure) — null = ยังไม่มี · เทียบตอนกดว่าไม่มีใครตั้ง/แก้ในระหว่างนั้น */
export type ClosureState = { id: string; closed: boolean; openMin: number | null; closeMin: number | null; note: string | null } | null;
export async function closureStateOf(tenantId: string, unitId: string, date: string): Promise<ClosureState> {
  const r = await prisma.bookingClosure.findFirst({ where: { tenantId, unitId, date }, select: { id: true, closed: true, openMin: true, closeMin: true, note: true } });
  return r ? { id: r.id, closed: r.closed, openMin: r.openMin, closeMin: r.closeMin, note: r.note } : null;
}
function sameClosure(a: ClosureState, b: unknown): boolean {
  if (a === null || b === null || b === undefined || typeof b !== "object") return a === null && (b === null || b === undefined);
  const x = b as Record<string, unknown>;
  return a.id === x.id && a.closed === x.closed && a.openMin === (x.openMin ?? null) && a.closeMin === (x.closeMin ?? null) && a.note === (x.note ?? null);
}

/** ฟิลด์ของสินค้าที่ inventory_update_item แก้ได้ — เทียบรายฟิลด์ (ไม่ใช้ updatedAt: ขาย/รับ/ปรับสต็อกแตะแถว InvItem ทุกครั้ง) */
export const INV_EDIT_FIELDS = ["name", "sku", "unitLabel", "barcode", "category", "reorderPoint", "priceSatang", "depositSatang", "durationMin"] as const;

// ─────────────────────────── ตัวเตรียมต่อ kind ───────────────────────────

const bookingSvc = () => import("@/lib/modules/booking/service");
const queueSvc = () => import("@/lib/modules/queue/service");
const chatSvc = () => import("@/lib/modules/chat/service");
const meetSvc = () => import("@/lib/modules/meeting/service");

/** สถานะต้นทางที่เครื่องมือยอมเสนอ (ไม่ปลุกนัดที่ยกเลิก/ไม่มา — ทางนั้นแตะการริบ/คืนมัดจำ) */
export const BOOKING_STATUS_FROM: Record<"CONFIRMED" | "ARRIVED", readonly string[]> = { CONFIRMED: ["PENDING"], ARRIVED: ["PENDING", "CONFIRMED", "LATE"] };
/** สถานะบัตรที่ service ของแต่ละปุ่มรับ (queue/service.ts transition) */
export const QUEUE_FROM: Record<string, readonly string[]> = {
  queue_recall: ["CALLED"], queue_skip: ["CALLED"], queue_serve: ["CALLED"], queue_mark_done: ["CALLED", "SERVING"],
  queue_cancel_ticket: ["WAITING", "CALLED", "SERVING", "SKIPPED"], queue_recall_skipped: ["SKIPPED"], queue_transfer: ["CALLED", "SERVING"],
};
const QUEUE_KEY: Record<string, string> = {
  queue_call_next: "queue.ticket.callNext", queue_recall: "queue.ticket.recall", queue_skip: "queue.ticket.skip", queue_serve: "queue.ticket.serve",
  queue_mark_done: "queue.ticket.done", queue_cancel_ticket: "queue.ticket.cancel", queue_recall_skipped: "queue.ticket.recallSkipped", queue_transfer: "queue.ticket.transfer",
};
const QUEUE_FAIL: Record<string, string> = {
  NOT_FOUND: "ไม่พบบัตรคิวนี้แล้ว", BAD_STATE: "สถานะบัตรคิวเปลี่ยนไปแล้ว ทำรายการนี้ไม่ได้", NO_COUNTER: "ไม่พบเคาน์เตอร์นี้",
  COUNTER_CLOSED: "เคาน์เตอร์นี้ปิดอยู่ — เปิดเคาน์เตอร์ก่อนเรียกคิว", NO_WAITING: "ไม่มีคิวรอเรียกของเคาน์เตอร์นี้", CONTENTION: "มีคนเรียกคิวพร้อมกัน ลองใหม่อีกครั้ง",
};

async function prepBooking(c: BConf, kind: BatchBKind, p: P): Promise<Prepared> {
  const { canBookingAction } = await import("@/lib/modules/booking/access");
  const unitId = s(p.unitId, 60);
  if (kind === "booking_set_status" || kind === "booking_reschedule") {
    const appt = await prisma.appointment.findFirst({
      where: { tenantId: c.tenantId, id: s(p.appointmentId, 60), unitId },
      select: { id: true, unitId: true, status: true, kind: true, startAt: true, staffId: true, customerName: true },
    });
    if (!appt || !(await apptUnitVisible(c.m, c.tenantId, appt.unitId))) return { note: "ไม่พบนัดนี้ในสาขาที่คุณดูได้" };
    if (kind === "booking_set_status") {
      const to = s(p.status, 20) as "CONFIRMED" | "ARRIVED";
      if (!(to in BOOKING_STATUS_FROM)) return { note: "ข้อเสนอนี้ระบุสถานะที่ไม่รองรับ" };
      if (!canBookingAction(c.m, appt.unitId, "setStatusAction", { status: to })) return { note: NO_PERM };
      if (appt.status !== s(p.fromStatus, 20) || !BOOKING_STATUS_FROM[to].includes(appt.status)) {
        return { note: STALE(`สถานะนัดเปลี่ยนไปแล้ว (ตอนนี้: ${BOOKING_STATUS_TH[appt.status] ?? appt.status})`) };
      }
      const from: AppointmentStatus = appt.status;
      return {
        run: async (out) => {
          const { setAppointmentStatus } = await bookingSvc();
          // onlyFrom = service ตัดสินจากสถานะที่มันอ่านเองว่ายังเป็นสถานะตอนเสนอ (CAS ของ service ⇒ ไม่มีช่องที่นัดถูกยกเลิกแล้วโดนปลุก)
          const st = await setAppointmentStatus(c.tenantId, appt.unitId, appt.id, to, { actorUserId: c.userId, onlyFrom: [from] });
          if (st.ok === false) throw new Error(st.reason);
          out.entity = { type: "booking.appointment", id: appt.id, unitId: appt.unitId };
          return `เปลี่ยนนัดของ ${maskName(appt.customerName)} เป็น "${BOOKING_STATUS_TH[to]}" เรียบร้อยแล้ว`;
        },
      };
    }
    // booking_reschedule
    if (!c.userId) return { note: NO_PERSON };
    if (!canBookingAction(c.m, appt.unitId, "moveAppointmentAction")) return { note: NO_PERM };
    if (appt.startAt.toISOString() !== s(p.expectStartAt, 40) || appt.staffId !== s(p.expectStaffId, 60)) {
      return { note: STALE("นัดนี้ถูกเลื่อนหรือเปลี่ยนผู้ให้บริการไปแล้ว") };
    }
    const userId = c.userId;
    return {
      run: async (out) => {
        const { moveAppointment } = await import("@/lib/modules/booking/calendar");
        const staffId = s(p.staffId, 60);
        const r = await moveAppointment(
          { role: c.m.role, unitAccess: c.m.unitAccess, permissions: c.m.permissions, userId },
          { tenantId: c.tenantId, unitId: appt.unitId },
          appt.id,
          { dateStr: s(p.dateStr, 10), startMin: Number(p.startMin), ...(staffId ? { staffId } : {}) },
          { expect: { startAt: s(p.expectStartAt, 40), staffId: s(p.expectStaffId, 60) } },
        );
        if (!r.ok) throw new Error(r.reason || "เลื่อนนัดไม่สำเร็จ");
        out.entity = { type: "booking.appointment", id: appt.id, unitId: appt.unitId };
        return `เลื่อนนัดของ ${maskName(appt.customerName)} เรียบร้อยแล้ว (${RESCHEDULE_NOTIFY_NOTE})`;
      },
    };
  }
  const unit = await unitOfType(c.m, c.tenantId, unitId, "BOOKING");
  if (!unit) return { note: "ไม่พบร้านรับจองนี้ในสาขาที่คุณดูได้" };
  if (kind === "booking_add_closure") {
    if (!canBookingAction(c.m, unit.id, "addClosureAction")) return { note: NO_PERM };
    // วันพิเศษของวันนั้นต้องเหมือนตอนเสนอ (expectClosure: null = ยังไม่มี) — มีคนตั้ง/แก้ระหว่างรอ = ข้อเสนอใช้ไม่ได้ (การ์ดบอก "แทนค่าเดิม" ตามที่เห็นตอนเสนอ)
    const date = s(p.date, 10);
    if (!sameClosure(await closureStateOf(c.tenantId, unit.id, date), p.expectClosure)) return { note: STALE(`วันพิเศษของวันที่ ${date} ถูกตั้งหรือแก้ไขหลังจากเสนอ`) };
    return {
      run: async () => {
        const { setClosure } = await bookingSvc();
        const closed = p.closed !== false;
        const r = await setClosure({ tenantId: c.tenantId, unitId: unit.id }, {
          date, closed, openMin: closed ? null : Number(p.openMin), closeMin: closed ? null : Number(p.closeMin), note: s(p.note, 200) || null,
        });
        if (!r.ok) throw new Error(r.reason ?? "บันทึกวันพิเศษไม่สำเร็จ");
        return `บันทึกวันพิเศษ ${date} ของ ${unit.name} เรียบร้อยแล้ว`;
      },
    };
  }
  if (kind === "booking_remove_closure") {
    if (!canBookingAction(c.m, unit.id, "removeClosureAction")) return { note: NO_PERM };
    const row = await prisma.bookingClosure.findFirst({ where: { tenantId: c.tenantId, unitId: unit.id, id: s(p.closureId, 60) }, select: { id: true, date: true } });
    if (!row) return { note: STALE("วันพิเศษนี้ถูกลบหรือเปลี่ยนไปแล้ว") };
    return {
      run: async (out) => {
        const { removeClosure } = await bookingSvc();
        out.entity = { type: "booking.closure", id: row.id, unitId: unit.id };
        await removeClosure({ tenantId: c.tenantId, unitId: unit.id }, row.id);
        return `ลบวันพิเศษ ${row.date} ของ ${unit.name} เรียบร้อยแล้ว`;
      },
    };
  }
  // booking_set_service_offered (ctx = { tenantId, unitId } แบบปุ่มเว็บ — service กระจาย ctx ลงแถวที่สร้าง)
  if (!canBookingAction(c.m, unit.id, "setServiceOfferedAction")) return { note: NO_PERM };
  const itemId = s(p.itemId, 60);
  const offered = p.offered === true;
  const cur = await prisma.bookingService.findFirst({ where: { tenantId: c.tenantId, unitId: unit.id, itemId }, select: { active: true } });
  if ((cur?.active ?? false) === offered) return { note: STALE(offered ? "บริการนี้เปิดรับจองอยู่แล้ว" : "บริการนี้ปิดรับจองอยู่แล้ว") };
  return {
    run: async () => {
      const { setServiceOffered } = await bookingSvc();
      const r = await setServiceOffered({ tenantId: c.tenantId, unitId: unit.id }, itemId, offered);
      if (!r.ok) throw new Error(r.reason ?? "เปลี่ยนการรับจองบริการไม่สำเร็จ");
      return `${offered ? "เปิด" : "ปิด"}รับจองบริการ "${s(p.serviceName, 120)}" ที่ ${unit.name} เรียบร้อยแล้ว`;
    },
  };
}

async function prepQueue(c: BConf, kind: BatchBKind, p: P): Promise<Prepared> {
  const unit = await unitOfType(c.m, c.tenantId, s(p.unitId, 60), "QUEUE");
  if (!unit) return { note: "ไม่พบจุดออกบัตรคิวนี้ในสาขาที่คุณดูได้" };
  // ปุ่มเว็บ: ticketCtxOf → assertCan(m, { module: "queue", action: <คีย์ของปุ่มนั้น>, unitId }) — คีย์ของแต่ละปุ่มแยกกัน
  if (!evaluate(c.m, { module: "queue", action: QUEUE_KEY[kind]!, unitId: unit.id })) return { note: NO_PERM };
  const qctx = { tenantId: c.tenantId, unitId: unit.id };
  const counterOf = async (id: string) => {
    if (!id) return null;
    const { listCounters } = await queueSvc();
    return (await listCounters(qctx)).find((x) => x.id === id) ?? null;
  };
  const actor = c.userId ?? undefined;
  if (kind === "queue_call_next") {
    const counter = await counterOf(s(p.counterId, 60));
    if (!counter) return { note: STALE("ไม่พบเคาน์เตอร์นี้แล้ว") };
    return {
      run: async (out) => {
        const { callNext } = await queueSvc();
        const r = await callNext(qctx, counter.id, actor);
        if (!r.ok) throw new Error(QUEUE_FAIL[r.code] ?? "เรียกคิวไม่สำเร็จ");
        out.entity = { type: "queue.ticket", id: r.ticket.id, unitId: unit.id };
        return `เรียกคิว ${r.ticket.number} ที่ ${counter.name} แล้ว`;
      },
    };
  }
  const t = await prisma.queueTicket.findFirst({ where: { tenantId: c.tenantId, unitId: unit.id, id: s(p.ticketId, 60) }, select: { id: true, number: true, status: true } });
  if (!t) return { note: STALE("ไม่พบบัตรคิวนี้แล้ว") };
  if (t.status !== s(p.expectStatus, 20) || !(QUEUE_FROM[kind] ?? []).includes(t.status)) {
    return { note: STALE(`บัตรคิว ${t.number} เปลี่ยนสถานะไปแล้ว (ตอนนี้: ${QUEUE_STATUS_TH[t.status] ?? t.status})`) };
  }
  let counter: { id: string; name: string } | null = null;
  if (kind === "queue_recall_skipped" || kind === "queue_transfer") {
    counter = await counterOf(s(p.counterId, 60));
    if (!counter) return { note: STALE("ไม่พบเคาน์เตอร์ปลายทางแล้ว") };
  }
  const label: Record<string, string> = {
    queue_recall: "เรียกซ้ำ", queue_skip: "ข้าม", queue_serve: "เริ่มให้บริการ", queue_mark_done: "ปิดว่าเสร็จ", queue_cancel_ticket: "ยกเลิก", queue_recall_skipped: "เรียกกลับ", queue_transfer: "โอน",
  };
  // onlyFrom = service ยอมเฉพาะสถานะตอนเสนอ (ปุ่มที่รับหลายสถานะ: done · cancel · transfer — ปุ่มสถานะเดียว service ตรวจสถานะเดียวกันอยู่แล้ว)
  const only = { onlyFrom: [t.status] };
  return {
    run: async (out) => {
      const q = await queueSvc();
      const r =
        kind === "queue_recall" ? await q.recall(qctx, t.id, actor)
        : kind === "queue_skip" ? await q.skip(qctx, t.id, actor)
        : kind === "queue_serve" ? await q.serve(qctx, t.id, actor)
        : kind === "queue_mark_done" ? await q.markDone(qctx, t.id, actor, only)
        : kind === "queue_cancel_ticket" ? await q.cancel(qctx, t.id, "STAFF", actor, only)
        : kind === "queue_recall_skipped" ? await q.recallSkipped(qctx, t.id, counter!.id, actor)
        : await q.transfer(qctx, t.id, { toCounterId: counter!.id }, actor, only);
      if (!r.ok) throw new Error(QUEUE_FAIL[r.code] ?? "ทำรายการคิวไม่สำเร็จ");
      out.entity = { type: "queue.ticket", id: t.id, unitId: unit.id };
      return `${label[kind]}บัตรคิว ${t.number}${counter ? ` (${counter.name})` : ""} เรียบร้อยแล้ว`;
    },
  };
}

async function prepChat(c: BConf, kind: BatchBKind, p: P): Promise<Prepared> {
  if (!c.userId) return { note: NO_PERSON };
  const conv = await visibleConversation(c.m, c.tenantId, s(p.conversationId, 60));
  if (!conv || conv.systemId !== s(p.systemId, 60)) return { note: "ไม่พบห้องแชทนี้ในสาขาที่คุณดูได้" };
  const key = { chat_assign: "chat.conversation.assign", chat_set_status: "chat.conversation.setStatus", chat_link_customer: "chat.customer.link", chat_tag: "chat.conversation.tag" }[kind as string]!;
  if (!evaluate(c.m, { module: "chat", action: key })) return { note: NO_PERM }; // assertChatCan ของปุ่มเว็บ (ไม่มี unitId — สาขาตรวจที่ห้องข้างบน)
  const base = { tenantId: c.tenantId, systemId: conv.systemId, conversationId: conv.id, actorUserId: c.userId, unitAccess: chatUnitAccessOf(c.m) };
  const who = maskName(conv.contact.displayName?.trim() || "ลูกค้า"); // AIGAP2 ◂
  if (kind === "chat_assign") {
    const expect = p.expectAssignee === null ? null : s(p.expectAssignee, 60) || null;
    if ((conv.assigneeUserId ?? null) !== expect) return { note: STALE("ผู้ดูแลห้องนี้เปลี่ยนไปแล้ว") };
    const assigneeUserId = p.assigneeUserId === null ? null : s(p.assigneeUserId, 60) || null;
    return {
      run: async (out) => {
        out.entity = { type: "chat.conversation", id: conv.id };
        const { assign } = await chatSvc();
        // onlyIfAssignee = เปลี่ยนเฉพาะเมื่อผู้ดูแลยังเป็นคนเดิม (compare-and-swap ของ service — กันชนกับคนที่กดรับห้องพร้อมกัน)
        const r = await assign({ ...base, assigneeUserId }, { onlyIfAssignee: expect });
        if (!r.ok) throw new Error(r.reason ?? "มอบหมายห้องแชทไม่สำเร็จ");
        return assigneeUserId ? `มอบหมายห้องแชทของ ${who} เรียบร้อยแล้ว` : `ปล่อยห้องแชทของ ${who} ให้ไม่มีผู้ดูแลแล้ว`;
      },
    };
  }
  if (kind === "chat_set_status") {
    const to = s(p.status, 20) as "OPEN" | "PENDING" | "RESOLVED";
    if (!["OPEN", "PENDING", "RESOLVED"].includes(to)) return { note: "ข้อเสนอนี้ระบุสถานะที่ไม่รองรับ" };
    if (conv.status !== s(p.expectStatus, 20)) return { note: STALE("สถานะห้องแชทเปลี่ยนไปแล้ว") };
    return {
      run: async (out) => {
        out.entity = { type: "chat.conversation", id: conv.id };
        const { setStatus } = await chatSvc();
        const r = await setStatus({ ...base, status: to });
        if (!r.ok) throw new Error(r.reason ?? "เปลี่ยนสถานะห้องแชทไม่สำเร็จ");
        return `เปลี่ยนสถานะห้องแชทของ ${who} เรียบร้อยแล้ว`;
      },
    };
  }
  if (kind === "chat_link_customer") {
    if (conv.contactId !== s(p.contactId, 60)) return { note: STALE("ผู้ติดต่อของห้องนี้ไม่ตรงกับข้อเสนอ") };
    if (conv.contact.customerId) return { note: STALE("ผู้ติดต่อนี้ผูกกับสมาชิกไปแล้ว") };
    const phone = s(p.phone, 30);
    return {
      run: async (out) => {
        out.entity = { type: "chat.conversation", id: conv.id };
        const { linkCustomer } = await chatSvc();
        const r = await linkCustomer({ tenantId: c.tenantId, systemId: conv.systemId, contactId: conv.contactId, actorUserId: c.userId!, phone, unitAccess: chatUnitAccessOf(c.m) });
        if (!r.ok) throw new Error(r.reason ?? "ผูกสมาชิกไม่สำเร็จ");
        return `ผูก ${who} กับสมาชิกเรียบร้อยแล้ว`;
      },
    };
  }
  // chat_tag
  const tag = s(p.tag, 40);
  const on = p.on === true;
  const has = (Array.isArray(conv.tags) ? (conv.tags as unknown[]) : []).some((x) => typeof x === "string" && x.toLocaleLowerCase() === tag.toLocaleLowerCase());
  if (has === on) return { note: STALE(on ? `ห้องนี้มีป้าย "${tag}" อยู่แล้ว` : `ห้องนี้ไม่มีป้าย "${tag}" แล้ว`) };
  return {
    run: async (out) => {
      out.entity = { type: "chat.conversation", id: conv.id };
      const labels = await import("@/lib/modules/chat/labels");
      const args = { tenantId: c.tenantId, systemId: conv.systemId, conversationId: conv.id, tag };
      const r = on ? await labels.addConversationTag(args) : await labels.removeConversationTag(args);
      if (!r.ok) throw new Error(r.reason ?? "แก้ป้ายห้องแชทไม่สำเร็จ");
      return `${on ? "ติด" : "เอา"}ป้าย "${tag}" ${on ? "ให้" : "ออกจาก"}ห้องแชทของ ${who} เรียบร้อยแล้ว`;
    },
  };
}

async function prepMeeting(c: BConf, kind: BatchBKind, p: P): Promise<Prepared> {
  if (!c.userId) return { note: NO_PERSON };
  const userId = c.userId;
  const key = { meeting_post: "meeting.message.post", meeting_create_channel: "meeting.channel.create", meeting_join_channel: "meeting.channel.join", meeting_invite: "meeting.channel.invite" }[kind as string]!;
  if (!evaluate(c.m, { module: "meeting", action: key })) return { note: NO_PERM };
  const svc = await meetSvc();
  if (kind === "meeting_create_channel") {
    const sys = await systemOf(c.tenantId, s(p.systemId, 60), "MEETING");
    if (!sys) return { note: STALE("ไม่พบระบบแชทภายในนี้แล้ว") };
    return {
      run: async (out) => {
        const r = await svc.createChannel({ tenantId: c.tenantId, systemId: sys.id, name: s(p.name, 80), kind: p.kind === "PRIVATE" ? "PRIVATE" : "PUBLIC", topic: s(p.topic, 200) || null, createdByUserId: userId });
        if (!r.ok) throw new Error(r.reason);
        out.entity = { type: "meeting.channel", id: r.id };
        return `สร้างห้อง #${s(p.name, 80).replace(/^#/, "")} เรียบร้อยแล้ว (ผู้กดยืนยันเป็นแอดมินห้อง)`;
      },
    };
  }
  const ch = await meetingChannelOf(c.tenantId, s(p.channelId, 60));
  if (!ch || ch.systemId !== s(p.systemId, 60)) return { note: STALE("ไม่พบห้องนี้แล้ว (อาจถูกเก็บถาวร)") };
  const member = await svc.isChannelMember(ch.id, userId);
  if (kind === "meeting_join_channel") {
    if (ch.kind !== "PUBLIC") return { note: "ไม่พบห้องนี้แล้ว (อาจถูกเก็บถาวร)" }; // ห้องส่วนตัวเข้าเองไม่ได้ (เว็บแสดงปุ่มเข้าร่วมเฉพาะห้องสาธารณะ)
    if (member) return { note: STALE(`คุณอยู่ในห้อง #${ch.name} อยู่แล้ว`) };
    return {
      run: async () => {
        const r = await svc.joinChannel(c.tenantId, ch.systemId, ch.id, userId); // service ตรวจซ้ำ: ร้าน/workspace · ไม่เก็บถาวร · PUBLIC ◂
        if (!r.ok) throw new Error(r.reason);
        return `เข้าร่วมห้อง #${ch.name} เรียบร้อยแล้ว`;
      },
    };
  }
  // post / invite ต้องเป็นสมาชิกห้อง (ปุ่มเว็บ isChannelMember · addChannelMember ตรวจซ้ำ)
  if (!member) return { note: "ผู้กดยืนยันไม่ได้อยู่ในห้องนี้ — ให้สมาชิกของห้องเป็นผู้กดยืนยัน" };
  if (kind === "meeting_post") {
    // ข้อความที่โพสต์ต้องเป็นข้อความเต็มที่อยู่บนการ์ด (เพดานเดียวกับตอนเสนอ) — payload ที่ยาวกว่านั้น = ไม่โพสต์
    const body = typeof p.body === "string" ? p.body.trim() : "";
    if (!body || [...body].length > CARD_BODY_MAX) return { note: `ข้อความยาวเกิน ${CARD_BODY_MAX.toLocaleString("th-TH")} ตัวอักษร (เกินที่การ์ดแสดงเต็ม) — ให้ผู้ช่วยเสนอใหม่แบบสั้นลง` };
    const parentId = s(p.threadParentId, 60) || null;
    if (parentId) {
      const parent = await prisma.meetingMessage.findFirst({ where: { id: parentId, tenantId: c.tenantId, systemId: ch.systemId, channelId: ch.id, threadParentId: null, deletedAt: null }, select: { id: true } });
      if (!parent) return { note: STALE("ข้อความต้นเธรดถูกลบหรือไม่อยู่ในห้องนี้แล้ว") };
    }
    return {
      run: async (out) => {
        const r = await svc.postMessage({ tenantId: c.tenantId, systemId: ch.systemId, channelId: ch.id, authorUserId: userId, body, threadParentId: parentId });
        if (!r.ok) throw new Error(r.reason);
        out.entity = { type: "meeting.message", id: r.id };
        return `โพสต์ในห้อง #${ch.name} เรียบร้อยแล้ว (ในนามผู้กดยืนยัน)`;
      },
    };
  }
  // meeting_invite
  const target = s(p.targetUserId, 60);
  if (await svc.isChannelMember(ch.id, target)) return { note: STALE("คนนี้อยู่ในห้องแล้ว") };
  return {
    run: async () => {
      const r = await svc.addChannelMember(c.tenantId, ch.systemId, ch.id, userId, target);
      if (!r.ok) throw new Error(r.reason);
      return `เชิญ ${s(p.targetName, 80) || "สมาชิก"} เข้าห้อง #${ch.name} เรียบร้อยแล้ว`;
    },
  };
}

async function prepKb(c: BConf, p: P): Promise<Prepared> {
  if (!evaluate(c.m, { module: "kb", action: "kb.article.update" })) return { note: NO_PERM };
  const a = await prisma.kbArticle.findFirst({ where: { tenantId: c.tenantId, id: s(p.articleId, 60) }, select: { id: true, title: true, updatedAt: true } });
  if (!a) return { note: STALE("ไม่พบบทความนี้แล้ว") };
  if (a.updatedAt.toISOString() !== s(p.expectUpdatedAt, 40)) return { note: STALE(`บทความ "${a.title}" ถูกแก้ไขหลังจากเสนอ`) };
  const raw = (p.patch && typeof p.patch === "object" ? p.patch : {}) as P;
  const patch: { title?: string; body?: string; category?: string | null; active?: boolean } = {};
  if (typeof raw.title === "string") patch.title = raw.title;
  if (typeof raw.body === "string") patch.body = raw.body;
  if (raw.category === null || typeof raw.category === "string") patch.category = raw.category === null ? null : String(raw.category);
  if (typeof raw.active === "boolean") patch.active = raw.active;
  if ((patch.title !== undefined && !patch.title.trim()) || (patch.body !== undefined && !patch.body.trim())) return { note: "ชื่อและเนื้อหาบทความต้องไม่ว่าง" }; // ด่านเดียวกับ updateArticleAction
  if (Object.keys(patch).length === 0) return { note: "ข้อเสนอนี้ไม่มีอะไรให้แก้" };
  // เนื้อหาใหม่ต้องอยู่บนการ์ดเต็ม (เพดานเดียวกับตอนเสนอ) · ห้ามข้อมูลติดต่อของบุคคล (ด่านเดียวกับ kb_auto_save — คลังความรู้ทุกคนในร้านอ่าน)
  if (patch.body !== undefined && [...patch.body.trim()].length > CARD_BODY_MAX) return { note: `เนื้อหาใหม่ยาวเกิน ${CARD_BODY_MAX.toLocaleString("th-TH")} ตัวอักษร (เกินที่การ์ดแสดงเต็ม) — ให้ผู้ช่วยเสนอใหม่แบบสั้นลง` };
  const contact = findContactData(`${patch.title ?? ""}\n${patch.body ?? ""}\n${patch.category ?? ""}`);
  if (contact.length > 0) return { note: contactDataRefusal(contact, "ลงคลังความรู้") };
  return {
    run: async (out) => {
      const { updateArticle } = await import("@/lib/modules/kb/service");
      await updateArticle({ tenantId: c.tenantId }, a.id, patch);
      out.entity = { type: "kb.article", id: a.id };
      return `แก้บทความ "${patch.title?.trim() || a.title}" เรียบร้อยแล้ว`;
    },
  };
}

async function prepCoupon(c: BConf, p: P): Promise<Prepared> {
  if (!evaluate(c.m, { module: "coupon", action: "coupon.coupon.toggle" })) return { note: NO_PERM };
  const sys = await systemOf(c.tenantId, s(p.systemId, 60), "COUPON");
  const cp = sys ? await prisma.coupon.findFirst({ where: { tenantId: c.tenantId, systemId: sys.id, id: s(p.couponId, 60) }, select: { id: true, code: true, active: true, perMemberCode: true } }) : null;
  if (!sys || !cp) return { note: STALE("ไม่พบคูปองนี้แล้ว (อาจถูกลบ)") };
  if (cp.perMemberCode && !(await canManagePersonalCodes(c.m, c.userId))) return { note: "คูปองนี้เป็นโค้ดเฉพาะคน — ต้องมีสิทธิ์จัดการโปรโมชันของระบบสมาชิก (member.promo.manage) จึงจะกดยืนยันได้" };
  const active = p.active === true;
  const shown = maskPersonalCode(cp.code, cp.perMemberCode); // ผลลัพธ์ขึ้นการ์ด/ห้องรวม — โค้ดเฉพาะคนปิดไว้
  if (cp.active === active) return { note: STALE(`คูปอง ${shown} ${active ? "เปิดใช้" : "ปิดใช้"}อยู่แล้ว`) };
  return {
    run: async (out) => {
      const { setCouponActive } = await import("@/lib/modules/coupon/service");
      const r = await setCouponActive(c.tenantId, sys.id, cp.id, active);
      if (!r.ok) throw new Error(r.reason);
      out.entity = { type: "coupon.coupon", id: cp.id };
      return `${active ? "เปิด" : "ปิด"}ใช้คูปอง ${shown} เรียบร้อยแล้ว`;
    },
  };
}

async function prepInventory(c: BConf, kind: BatchBKind, p: P): Promise<Prepared> {
  const key = kind === "inventory_transfer" ? "inventory.movement.transfer" : "inventory.item.update";
  if (!evaluate(c.m, { module: "inventory", action: key })) return { note: NO_PERM };
  const sys = await systemOf(c.tenantId, s(p.systemId, 60), "INVENTORY");
  if (!sys) return { note: STALE("ไม่พบระบบสินค้า/บริการนี้แล้ว") };
  const ictx = { tenantId: c.tenantId, systemId: sys.id, ...(c.userId ? { actorUserId: c.userId } : {}) };
  const item = await tenantDb({ tenantId: c.tenantId, systemId: sys.id }).invItem.findFirst({ where: { id: s(p.itemId, 60) }, select: { id: true, name: true, kind: true, archivedAt: true, updatedAt: true, sku: true, unitLabel: true, barcode: true, category: true, reorderPoint: true, priceSatang: true, depositSatang: true, durationMin: true } });
  if (!item) return { note: STALE("ไม่พบสินค้านี้แล้ว") };
  const inv = await import("@/lib/modules/inventory/service");
  if (kind === "inventory_archive_item") {
    if (item.archivedAt) return { note: STALE(`"${item.name}" ถูกเก็บถาวรไปแล้ว`) };
    return {
      run: async (out) => {
        await inv.archiveItem(ictx, item.id);
        out.entity = { type: "inventory.item", id: item.id };
        return `เก็บ "${item.name}" ถาวรเรียบร้อยแล้ว (ไม่แสดงในรายการขาย/สต็อกอีก)`;
      },
    };
  }
  if (item.archivedAt) return { note: STALE(`"${item.name}" ถูกเก็บถาวรแล้ว`) };
  if (kind === "inventory_update_item") {
    const raw = (p.patch && typeof p.patch === "object" ? p.patch : {}) as P;
    const patch: Record<string, unknown> = {};
    for (const k of ["name", "sku", "unitLabel"] as const) if (typeof raw[k] === "string") patch[k] = raw[k];
    for (const k of ["barcode", "category"] as const) if (raw[k] === null || typeof raw[k] === "string") patch[k] = raw[k];
    for (const k of ["reorderPoint", "priceSatang", "depositSatang", "durationMin"] as const) if (typeof raw[k] === "number" && Number.isFinite(raw[k])) patch[k] = Math.round(raw[k] as number);
    if (item.kind !== "SERVICE" && ("priceSatang" in patch || "depositSatang" in patch || "durationMin" in patch)) return { note: "ราคา/มัดจำ/เวลาแก้ได้เฉพาะรายการชนิดบริการ" };
    if (Object.keys(patch).length === 0) return { note: "ข้อเสนอนี้ไม่มีอะไรให้แก้" };
    // สถานะเก่า: เทียบเฉพาะฟิลด์ที่แก้กับค่าตอนเสนอ (expect) — ไม่ใช้ updatedAt เพราะขาย/รับ/ปรับสต็อกอัปเดตแถว InvItem (onHand/ต้นทุน) ทุกครั้ง
    //   ข้อเสนอที่ไม่มี expect (รุ่นก่อน) = เทียบ updatedAt แบบเดิม
    const expect = p.expect && typeof p.expect === "object" ? (p.expect as P) : null;
    const cur = item as unknown as Record<string, unknown>;
    const changed = expect
      ? Object.keys(patch).some((k) => !(INV_EDIT_FIELDS as readonly string[]).includes(k) || !(k in expect) || (cur[k] ?? null) !== (expect[k] ?? null))
      : item.updatedAt.toISOString() !== s(p.expectUpdatedAt, 40);
    if (changed) return { note: STALE(`"${item.name}" ถูกแก้ไขหลังจากเสนอ`) };
    return {
      run: async (out) => {
        await inv.updateItem(ictx, item.id, patch as Parameters<typeof inv.updateItem>[2]);
        out.entity = { type: "inventory.item", id: item.id };
        return `แก้ข้อมูล "${(patch.name as string | undefined)?.trim() || item.name}" เรียบร้อยแล้ว`;
      },
    };
  }
  // inventory_transfer
  const locs = await inv.listLocations({ tenantId: c.tenantId, systemId: sys.id });
  const from = locs.find((l) => l.id === s(p.fromLocationId, 60));
  const to = locs.find((l) => l.id === s(p.toLocationId, 60));
  if (!from || !to) return { note: STALE("คลังต้นทางหรือปลายทางถูกเก็บหรือลบไปแล้ว") };
  const qty = Math.round(Number(p.qty));
  return {
    run: async (out) => {
      const r = await inv.transfer(ictx, { itemId: item.id, fromLocationId: from.id, toLocationId: to.id, qty, idempotencyKey: `ai-tf-${c.proposalId}`, note: ownAiEnabled() ? "โอนย้ายโดยผู้ช่วย AI" : "โอนย้ายตามข้อเสนอจาก AI" });
      if (!r.ok) throw new Error("รายการโอนนี้ทำไปแล้ว");
      out.entity = { type: "inventory.item", id: item.id };
      return `โอน "${item.name}" ${qty} หน่วย จาก ${from.name} ไป ${to.name} เรียบร้อยแล้ว`;
    },
  };
}

async function prepare(c: BConf, kind: BatchBKind, p: P): Promise<Prepared> {
  if (kind.startsWith("booking_")) return prepBooking(c, kind, p);
  if (kind.startsWith("queue_")) return prepQueue(c, kind, p);
  if (kind.startsWith("chat_")) return prepChat(c, kind, p);
  if (kind.startsWith("meeting_")) return prepMeeting(c, kind, p);
  if (kind === "kb_update_article") return prepKb(c, p);
  if (kind === "coupon_set_active") return prepCoupon(c, p);
  return prepInventory(c, kind, p);
}

/** ด่านก่อนจอง — null = ผ่าน · string = ข้อความไทย (executeProposal คง PENDING) · อ่านฐานล้ม = ปฏิเสธไทย (ไม่ throw) */
export async function batchBPreClaim(c: BConf, kind: BatchBKind, payload: P): Promise<string | null> {
  try {
    const r = await prepare(c, kind, payload);
    return "note" in r ? r.note : null;
  } catch {
    return "ตรวจข้อมูลก่อนทำรายการไม่ได้ชั่วคราว ลองใหม่อีกครั้ง";
  }
}

/** ลงมือ (หลังจองแล้ว) — ตรวจซ้ำทุกข้อ (ช่องว่างระหว่างด่านก่อนจองกับตอนนี้) · ไม่ผ่าน = โยน (ข้อเสนอเป็น FAILED พร้อมเหตุผล) */
export async function dispatchBatchB(c: BConf, kind: BatchBKind, payload: P, out?: { entity?: Ent | null }): Promise<string> {
  const r = await prepare(c, kind, payload);
  if ("note" in r) throw new Error(r.note);
  // entity ของแถวที่แตะ → บันทึกการกระทำของเลขา (entityType/entityId) แบบ kind เดิม · ไม่มี out (เช่นถูกเรียกตรง) = ทิ้ง
  return r.run(out ?? {});
}
