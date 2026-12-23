// ─────────────────────────────────────────────────────────────
// trips/capacity-core.ts — ค่าคงที่ · ผังสถานะ hold/รายการรอ · ฟังก์ชันบริสุทธิ์ของเครื่องยนต์ความจุ · RUN TRIPS T0.4
// ใบสั่ง ledger/trips-briefs/T0.4.md §3.1 · CC §D.3 §D.5
//
// 🔴 บริสุทธิ์: import type เท่านั้น (ข้อสอบ S-5) · ไม่มี I/O · ไม่อ่านนาฬิกาเครื่อง (ผู้เรียกส่ง now)
// 🔴 ไม่มีตัวเลขธุรกิจ — ระยะถือ/เพดานมาจากค่าตั้ง T5 T9 X2 X10 ที่ผู้เรียกส่งเข้า · ค่าคงที่ที่นี่ = ค่าในสัญญาเท่านั้น
// ─────────────────────────────────────────────────────────────
import type { CapacityRowRef, SellActor, SellChannel } from "@/lib/core/sellable";
import { addDaysYmd, localToUtc } from "./departures-core"; // TRIPS A1.4a1 ▸ releaseAtOf (เที่ยงคืนเวลาร้าน · DST จัดการแล้ว) ◂

// ── T0.4 capacity ──
// ───────────────────────── สถานะ ─────────────────────────
export const HOLD_STATUSES = ["ACTIVE", "CONVERTED", "EXPIRED", "RELEASED"] as const;
export type HoldStatus = (typeof HOLD_STATUSES)[number];
export const HOLD_PURPOSES = ["PAYMENT", "SHOP_CONFIRM", "AGENT_REQUEST", "SUPPLIER_REQUEST", "WAITLIST_OFFER", "AGENT_HOLD"] as const;
export type HoldPurpose = (typeof HOLD_PURPOSES)[number];
export const WAITLIST_STATUSES = ["WAITING", "OFFERED", "ACCEPTED", "DECLINED", "EXPIRED", "CANCELLED"] as const;
export type WaitlistStatus = (typeof WAITLIST_STATUSES)[number];

/** ช่องทางที่ผู้กระทำ PUBLIC ใช้ได้ (ใบสั่ง §2) */
export const PUBLIC_CHANNELS: readonly SellChannel[] = ["WEB", "LIFF", "EMBED", "CHAT_AI"];
/** ช่องทางที่ใช้ตัดสินปิดรับของรายการรอ (ใบสั่ง §3.6 · §11 ข้อ 1(ค)) */
export const WAITLIST_CHANNEL: SellChannel = "WEB";

// ───────────────────────── ค่าในสัญญา (ไม่ใช่ตัวเลขธุรกิจ) ─────────────────────────
/** ตัวกวาดอ่านทีละหน้า (CC §D.4 ข้อ 1) */
export const SWEEP_PAGE_SIZE = 200;
/** 40P01/55P03 ⇒ ลองใหม่สูงสุด (ใบสั่ง §4 ข้อ 4) แล้ว BUSY */
export const LOCK_RETRIES = 3;
/** listAvailability ช่วงวันสูงสุด (รวมวันแรกและวันสุดท้าย) */
export const LIST_SPAN_MAX_DAYS = 62;
/** qty ต่อคำขอ (ใบสั่ง §2) */
export const QTY_MIN = 1;
export const QTY_MAX = 50;
export const MS_PER_MINUTE = 60_000;
export const MS_PER_HOUR = 3_600_000;
/** หน้าต่าง rate limit ถือที่สาธารณะ (CC §J.3 · ชั่วโมงละ) */
export const RATE_WINDOW_MS = 3_600_000;

// ───────────────────────── ผังสถานะ ─────────────────────────
const HOLD_NEXT: Readonly<Record<string, readonly string[]>> = { ACTIVE: ["CONVERTED", "EXPIRED", "RELEASED"] };
const WAITLIST_NEXT: Readonly<Record<string, readonly string[]>> = {
  WAITING: ["OFFERED", "CANCELLED", "EXPIRED"],
  OFFERED: ["ACCEPTED", "DECLINED", "EXPIRED", "CANCELLED"],
};

/** ACTIVE → CONVERTED|EXPIRED|RELEASED เท่านั้น · สถานะอื่นจบ */
export function canTransitionHold(from: string, to: string): boolean {
  return (HOLD_NEXT[from] ?? []).includes(to);
}
/** WAITING → OFFERED|CANCELLED|EXPIRED · OFFERED → ACCEPTED|DECLINED|EXPIRED|CANCELLED · ที่เหลือจบ */
export function canTransitionWaitlist(from: string, to: string): boolean {
  return (WAITLIST_NEXT[from] ?? []).includes(to);
}

export function isHoldPurpose(v: unknown): v is HoldPurpose {
  return typeof v === "string" && (HOLD_PURPOSES as readonly string[]).includes(v);
}

// ───────────────────────── ที่ว่าง (R2 · CC §D.3) ─────────────────────────
export type CounterShape = { capacity: number; sold: number; held: number; reserved: number };
/** capacity − sold − held − reserved ตรงตัว — ไม่ clamp (ติดลบ = บั๊กต้องเห็น) · ไม่ปั้น/ไม่ปัด */
export function publicLeftOf(c: CounterShape): number {
  return c.capacity - c.sold - c.held - c.reserved;
}

// ───────────────────────── เวลาหมดของ hold (CC §D.4 ข้อ 3 · แหล่งเดียว M-3) ─────────────────────────
export type HoldDurations = {
  holdMinutes?: number; // T5 trips.sell.holdMinutes — PAYMENT ไม่มีเอเจนซี่
  waitlistHoldMinutes?: number; // T9 trips.sell.waitlistHoldMinutes — WAITLIST_OFFER
  shopConfirmHours?: number; // X2 trips.sell.shopConfirmHours — SHOP_CONFIRM
  agentHoldMinutes?: number; // A16 agency.hold.duration — AGENT_HOLD / PAYMENT ของเอเจนซี่ (A1.x)
  agentRequestHours?: number; // A19 agency.quota.requestResponseHours — AGENT_REQUEST (A1.x)
  supplierHours?: number; // trips.supplier.respondHours (+ shopDecisionHours) — SUPPLIER_REQUEST
  // TRIPS S1.2a2a ▸ X23 แยกตัว (supplierWindowOf · supplierPayUntilOf) — supplierHours ข้างบนคงไว้ให้ holdExpiresAt ◂
  supplierRespondHours?: number;
  supplierDecisionHours?: number;
  supplierAutoCancel?: boolean;
  supplierPayHours?: number;
};
const positive = (n: number | undefined): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;

/** expiresAt ตาม purpose · ค่าที่ต้องใช้ไม่มี ⇒ null (ผู้เรียกคืน VALIDATION/STATE_CONFLICT) */
export function holdExpiresAt(purpose: string, d: HoldDurations, now: Date): Date | null {
  const at = (ms: number) => new Date(now.getTime() + ms);
  switch (purpose) {
    case "PAYMENT":
      return positive(d.holdMinutes) ? at(d.holdMinutes * MS_PER_MINUTE) : null;
    case "WAITLIST_OFFER":
      return positive(d.waitlistHoldMinutes) ? at(d.waitlistHoldMinutes * MS_PER_MINUTE) : null;
    case "SHOP_CONFIRM":
      return positive(d.shopConfirmHours) ? at(d.shopConfirmHours * MS_PER_HOUR) : null;
    case "AGENT_HOLD":
      return positive(d.agentHoldMinutes) ? at(d.agentHoldMinutes * MS_PER_MINUTE) : null;
    case "AGENT_REQUEST":
      return positive(d.agentRequestHours) ? at(d.agentRequestHours * MS_PER_HOUR) : null;
    case "SUPPLIER_REQUEST":
      return positive(d.supplierHours) ? at(d.supplierHours * MS_PER_HOUR) : null;
    default:
      return null;
  }
}

// ───────────────────────── TRIPS S1.2a2a ▸ เวลาของคำขอไปผู้ให้บริการ (ใบ S1.2 §2.3 · NQ3) — ที่เดียวที่คิด ─────────────────────────
/** ลูกค้าเว็บ: ผู้ให้บริการตอบ/ร้านตัดสินได้ถึงกี่นาทีก่อนออก (เหลือเวลาให้ลูกค้าจ่าย) · รับคำขอเมื่อเหลืออย่างน้อยกี่นาที */
export const SUPPLIER_PUBLIC_TAIL_MINUTES = 60;
export const SUPPLIER_PUBLIC_MIN_LEAD_MINUTES = 120;
const hoursOk = (n: number): boolean => Number.isSafeInteger(n) && n > 0;
/**
 * respondBy = ผู้ให้บริการตอบได้ถึง · holdUntil = ที่ถือหมด (รวมช่วงร้านตัดสินแทน · autoCancel ⇒ ไม่มีช่วงนั้น) · หนีบด้วยเวลาออก (เว็บ: ก่อนออก 60 นาที)
 * null = รับคำขอไม่ได้: เว็บเหลือ < 120 นาที · รอบเริ่มแล้ว · ค่าตั้ง/เวลาเสีย
 */
export function supplierWindowOf(i: { public: boolean; now: Date; startsAt: Date; respondHours: number; decisionHours: number; autoCancel: boolean }): { respondBy: Date; holdUntil: Date } | null {
  const now = i.now.getTime();
  const start = i.startsAt.getTime();
  if (!Number.isFinite(now) || !Number.isFinite(start) || !hoursOk(i.respondHours) || !hoursOk(i.decisionHours)) return null;
  if (i.public && start - now < SUPPLIER_PUBLIC_MIN_LEAD_MINUTES * MS_PER_MINUTE) return null;
  const latest = i.public ? start - SUPPLIER_PUBLIC_TAIL_MINUTES * MS_PER_MINUTE : start;
  if (latest <= now) return null;
  const respondBy = Math.min(now + i.respondHours * MS_PER_HOUR, latest);
  const holdUntil = i.autoCancel ? respondBy : Math.min(respondBy + i.decisionHours * MS_PER_HOUR, latest);
  return { respondBy: new Date(respondBy), holdUntil: new Date(holdUntil) };
}
/** supplierWindowOf จากค่าตั้งของรอบ (ค่าตั้งขาด ⇒ null) */
export function supplierWindowFor(d: HoldDurations, i: { public: boolean; now: Date; startsAt: Date }): { respondBy: Date; holdUntil: Date } | null {
  return supplierWindowOf({ ...i, respondHours: d.supplierRespondHours ?? 0, decisionHours: d.supplierDecisionHours ?? 0, autoCancel: d.supplierAutoCancel === true });
}
/** เวลาจ่ายหลังผู้ให้บริการยืนยัน (ผู้ใช้จริง = a2b) · รอบเริ่มแล้ว/ค่าเสีย ⇒ null */
export function supplierPayUntilOf(i: { now: Date; startsAt: Date; payHours: number }): Date | null {
  const now = i.now.getTime();
  const start = i.startsAt.getTime();
  if (!Number.isFinite(now) || !Number.isFinite(start) || !hoursOk(i.payHours) || start <= now) return null;
  return new Date(Math.min(now + i.payHours * MS_PER_HOUR, start));
}
// ◂ TRIPS S1.2a2a

// ───────────────────────── ลำดับล็อกเฟส 1 (CC §D.5) ─────────────────────────
const LAYER_ORDER: Readonly<Record<string, number>> = { "1a": 0, "1b": 1, "1c": 2 };
/** ลำดับชนิดตาม PRODUCT_KINDS (TRIP, TICKET, HOTEL) จากชื่อตาราง */
function kindIndexOfTable(table: string): number {
  if (table.startsWith("Trip") || table.startsWith("Agent") || table === "CabinAssignment") return 0;
  if (table.startsWith("Ticket")) return 1;
  if (table.startsWith("Hotel")) return 2;
  return 3;
}
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
/** เรียง (layer, kindIndex, table, sortKey, id) · คืน array ใหม่ (ไม่แก้ของเดิม) */
export function sortCapacityRows(rows: readonly CapacityRowRef[]): CapacityRowRef[] {
  return [...rows].sort(
    (a, b) =>
      (LAYER_ORDER[a.layer] ?? 9) - (LAYER_ORDER[b.layer] ?? 9) ||
      kindIndexOfTable(a.table) - kindIndexOfTable(b.table) ||
      cmp(a.table, b.table) ||
      cmp(a.sortKey, b.sortKey) ||
      cmp(a.id, b.id),
  );
}

// ───────────────────────── คีย์กันซ้ำ (CC §C ข้อ 3 · m-8) ─────────────────────────
/** pub:<basketTokenHash>:<key> · ag:<agentAccountId>:<key> · st:<userId>:<key> · sys:<job>:<key> */
/** คำนำหน้าคีย์กันซ้ำของผู้กระทำ PUBLIC (แหล่งเดียว · T0.4d G2: เพดาน PUBLIC นับตามคำนำหน้านี้) */
export const PUBLIC_IDEM_PREFIX = "pub:";
export function idemKeyFor(actor: SellActor, key: string, basketTokenHash?: string): string {
  switch (actor.kind) {
    case "PUBLIC":
      return `${PUBLIC_IDEM_PREFIX}${basketTokenHash ?? ""}:${key}`;
    case "AGENT":
      return `ag:${actor.agentAccountId}:${key}`;
    case "STAFF":
      return `st:${actor.userId}:${key}`;
    case "SYSTEM":
      return `sys:${actor.job}:${key}`;
  }
}

/** capKey ของผู้กระทำที่ไม่ใช่สาธารณะ (ใบสั่ง §4 ข้อ 7) — ไม่ถูกนับเพดาน · ไม่ปนกับ basket ใด */
export function ownCapKeyOf(actor: SellActor): string {
  switch (actor.kind) {
    case "PUBLIC":
      return `public:${actor.clientKey}`;
    case "AGENT":
      return `agent:${actor.agentAccountId}`;
    case "STAFF":
      return `st:${actor.userId}`;
    case "SYSTEM":
      return `sys:${actor.job}`;
  }
}
export const waitlistCapKey = (waitlistId: string) => `waitlist:${waitlistId}`;
export const waitlistOfferIdemKey = (waitlistId: string) => `wl:${waitlistId}`;

/** วันรวมปลายทั้งสองของช่วง YYYY-MM-DD (UTC ล้วน) */
export function inclusiveDaysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / (24 * MS_PER_HOUR)) + 1;
}
// ── /T0.4 capacity ──
// ── A1.4 quota ── TRIPS A1.4a1 ▸ โควตาเอเจนซี่: กฎรับบัญชีแหล่งเดียว · วันคืน · แหล่งที่นั่ง (ใบ A1.4 §1.3 §1.5 · Q-9 · H7) ◂
/** กฎรับบัญชีเอเจนซี่แหล่งเดียว (Q-9): ACTIVE ∧ (ไม่จำกัดหน่วย ∨ มีหน่วยนี้) — agency/rates.ts (port ราคา) เรียกตัวนี้ */
export function agentAccountAdmits(a: { status: string; unitIds: readonly string[] }, unitId: string): boolean {
  return a.status === "ACTIVE" && (a.unitIds.length === 0 || a.unitIds.includes(unitId));
}
/** วันคืนโควตา = เที่ยงคืนเวลาร้าน N วันก่อนวันเดินทาง (localDate) · ไม่เกิน startsAt (I11) · tz ที่ไม่รู้จัก ⇒ Asia/Bangkok (normalizeTimezone) */
export function releaseAtOf(tz: unknown, localDate: string, daysBefore: number, startsAt: Date): Date {
  const at = localToUtc(tz, addDaysYmd(localDate, -daysBefore), 0);
  return at.getTime() < startsAt.getTime() ? at : new Date(startsAt.getTime());
}
/** แหล่งที่นั่งของการถือของเอเจนซี่ (§1.5): โควตาก่อน nAllot = min(n, allotLeft) · ส่วนที่เหลือจากที่ว่างสาธารณะเฉพาะเมื่อ freeSale — ไม่พอ ⇒ null (INSUFFICIENT_ALLOTMENT) */
export function splitAgentQty(n: number, allotLeft: number, freeSale: boolean): { nAllot: number; nPublic: number } | null {
  const nAllot = Math.max(0, Math.min(n, allotLeft));
  const nPublic = n - nAllot;
  return nPublic > 0 && !freeSale ? null : { nAllot, nPublic };
}
/** TRIPS A1.4a2 ▸ ช่องทางของผู้กระทำ AGENT (parseAgentCtx · §5.3) — อื่น ⇒ VALIDATION field channel ◂ */
export const AGENT_SELL_CHANNELS: readonly SellChannel[] = ["AGENT_PORTAL", "AGENT_LINK", "AGENT_API"];
// ── /A1.4 quota ──
