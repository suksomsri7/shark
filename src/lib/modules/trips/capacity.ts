// ─────────────────────────────────────────────────────────────
// trips/capacity.ts — ชั้น "ในธุรกรรม" ของเครื่องยนต์ความจุ: คำสั่งตัวนับ · CAS hold · เสนอที่รายการรอ · ทุกฟังก์ชัน *InTx · RUN TRIPS T0.4
// ใบสั่ง ledger/trips-briefs/T0.4.md §2–§7 (§12–§13 มติผู้คุมชนะ) · CC §C §D.0–§D.6 · รอบแก้ r2 ข้อ 1–14
//
// 🔴 ด่านคงที่ (r2 ข้อ 1 · pool): ไฟล์นี้ทำงานผ่าน `tx` ที่ผู้เรียกส่งมาเท่านั้น — ห้าม import `@/lib/core/db` · `@/lib/core/settings` ·
//    `@/lib/core/rate-limit-db` · `@/lib/core/ops` · `./resources` · `./capacity-service` และห้ามมีชื่อ prisma / tenantDb / resolveSettings / systemGate / logOps
//    (ตรวจ: `grep -nE "^import.*(core/(db|settings|rate-limit-db|ops)|\./(resources|capacity-service|waitlist))|(tenantDb|resolveSettings\w*|systemGate|logOps)\(|\bprisma\." capacity.ts` ต้องว่าง)
//    ค่าตั้งเข้ามาเป็นอาร์กิวเมนต์ `CapacityPolicies` จาก `loadCapacityPolicies` (capacity-service.ts) ที่ผู้เรียกรัน "ก่อน" เปิด tx
//    (หรือแคชของกระบวนการที่ตัวโหลดเติมไว้ — ไม่มีทั้งคู่ ⇒ ข้ามการเสนอที่ หรือปฏิเสธ VALIDATION reason POLICIES_REQUIRED)
// 🔴 ตัวนับ = UPDATE คำสั่งเดียวต่อแถว เงื่อนไขทั้งหมดใน WHERE + RETURNING + expectRows (0 แถว ⇒ CapacityAbort ⇒ rollback) · ห้ามอ่านแล้วเขียน
//    สถานะหลังตัวนับเปลี่ยน = นิพจน์ร่วมของ T0.3 (setFull) ใน SET เดียวกัน · used = sold + held หลังเปลี่ยน (ไม่รวม reserved)
// 🔴 ลำดับล็อก (CC §D.5 · r2 ข้อ 5): ชั้น 0 advisory เพดาน → สินค้า FOR SHARE (assertProductSellableInTx · หลังจากนั้นไม่แตะแถวสินค้า) →
//    1a แถวรอบ (เรียง id) → 2a TripHold (CAS/INSERT) → 2a′ TripWaitlist → 2b TripBooking (เรียง id) → 2h outbox
// 🔴 นาฬิกาเดียว = ctx.now · เงื่อนไขเวลาใน SQL ใช้ค่าจาก ctx (ไม่ใช้ now() ของฐาน) · ไม่มีการลบแถว · ไม่มี any
// ─────────────────────────────────────────────────────────────
import { createHmac, randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { sha256 } from "@/lib/core/hash";
import { emitOutboxMany } from "@/lib/core/outbox";
import {
  SELL_CHANNELS,
  type CapacityRowRef,
  type ReserveIntent,
  type Reservation,
  type SellActor,
  type SellChannel,
  type SellErrorCode,
  type SellResult,
} from "@/lib/core/sellable";
import {
  AGENT_SELL_CHANNELS,
  HOLD_PURPOSES,
  PUBLIC_CHANNELS,
  PUBLIC_IDEM_PREFIX,
  QTY_MAX,
  QTY_MIN,
  WAITLIST_CHANNEL,
  holdExpiresAt,
  idemKeyFor,
  ownCapKeyOf,
  publicLeftOf,
  sortCapacityRows,
  splitAgentQty,
  supplierWindowFor,
  waitlistCapKey,
  waitlistOfferIdemKey,
  type HoldDurations,
  type HoldPurpose,
} from "./capacity-core";
import { cutoffsFor, normalizeTimezone, saleBlockReason, type SaleBlockReason, type T6Value } from "./departures-core";
import { departureGuaranteedAtAfterCountersSql, departureStatusAfterCountersSql } from "./departures";
import { TripProductNotSellableError, assertProductSellableInTx } from "./products";
import { closeSupplierRequestsInTx, supplierSaleAllows } from "./supplier-sale"; // TRIPS S1.2a2a ◂
import { berthChannelOpen, berthLineChannelOpen, type BerthMode } from "./liveaboard/berths"; // TRIPS L1.5a1a ▸ ตัวตัดสินช่องทางตัวเดียว (ฟังก์ชันล้วน · ไม่มีคำสั่ง) ◂
import { convertAllotTx, lockAllotsOfHoldsTx, releaseHeldSeatsTx, settleRequestsTx } from "./quota"; // TRIPS A1.4a1 ▸ ฝั่งโควตาของปล่อย/กวาด/แปลง (§1.7 · Q-9) ◂
import { agentGateTx, agentStopSellsTx, allotLeftOf, holdFromAllotTx, insertAgentRequestTx, lockAllotOfAgent, requestIdOfHoldTx } from "./quota"; // TRIPS A1.4a2 ▸ ผู้กระทำ AGENT ◂

// ── T0.4 capacity ──
export type Tx = Prisma.TransactionClient;
export type Gate = { tenantId: string; unitId: string; tz: string };
/** นาฬิกาของคำขอ (Date + ISO สำหรับ ::timestamp) */
export type Clock = { now: Date; iso: string };
/** ข้อเสนอรายการรอที่ล้ม (ย้อนเฉพาะ SAVEPOINT ของข้อเสนอนั้น · การปล่อยที่ยัง commit) — ตัวห่อบันทึก ops หลังธุรกรรม (r3 N4) · ไม่มีข้อมูลบุคคล */
export type OfferFailure = { departureId: string; waitlistId: string; code: string; incident?: string };
export type Ctx = { tenantId: string; unitId: string; channel: SellChannel; actor: SellActor; clock: Clock; offerFailures: OfferFailure[] };

// ═══════════════════════ ผลพลาด ═══════════════════════
const MESSAGES: Record<SellErrorCode, string> = {
  VALIDATION: "ข้อมูลไม่ถูกต้อง",
  NOT_FOUND: "ไม่พบรายการที่ขอ",
  FORBIDDEN: "ไม่มีสิทธิ์ทำรายการนี้",
  KIND_NOT_SUPPORTED: "ยังไม่รองรับรายการชนิดนี้",
  CURRENCY_NOT_ALLOWED: "สกุลเงินนี้ใช้กับรายการนี้ไม่ได้",
  SOLD_OUT: "ที่นั่งไม่พอสำหรับจำนวนที่ขอ",
  INSUFFICIENT_ALLOTMENT: "โควตาไม่พอสำหรับจำนวนที่ขอ",
  BERTH_TAKEN: "ที่นอนนี้ถูกจองแล้ว",
  SLOT_CLOSED: "รอบนี้ไม่เปิดรับจอง",
  CUTOFF_PASSED: "เลยเวลาปิดรับจองของรอบนี้แล้ว",
  PRICE_CHANGED: "ราคาเปลี่ยนแล้ว",
  BELOW_MIN_SELL_PRICE: "ราคาต่ำกว่าราคาขายขั้นต่ำ",
  DISCOUNT_OVER_CAP: "ส่วนลดเกินเพดาน",
  HOLD_EXPIRED: "ที่ถือไว้หมดเวลาหรือถูกปล่อยแล้ว",
  HOLD_NOT_FOUND: "ไม่พบที่ถือไว้",
  HOLD_LIMIT: "ถือที่พร้อมกันครบจำนวนที่กำหนดแล้ว",
  AGENT_SUSPENDED: "บัญชีเอเจนซี่ถูกระงับ",
  CREDIT_LIMIT: "เกินวงเงินเครดิต",
  REQUIRES_APPROVAL: "รายการนี้ต้องได้รับอนุมัติก่อน",
  IDEMPOTENCY_CONFLICT: "รหัสกันซ้ำนี้ถูกใช้กับคำขออื่นแล้ว",
  RATE_LIMITED: "ทำรายการถี่เกินไป กรุณารอสักครู่แล้วลองใหม่",
  BUSY: "ระบบกำลังทำรายการเดียวกันอยู่ กรุณาลองใหม่อีกครั้ง",
  STATE_CONFLICT: "สถานะของรายการเปลี่ยนไปแล้ว ทำรายการนี้ไม่ได้",
};
const RETRYABLE: ReadonlySet<SellErrorCode> = new Set<SellErrorCode>(["RATE_LIMITED", "BUSY"]);
/** ข้อความของเหตุเฉพาะ (details.reason) */
export const REASON_TH: Record<string, string> = {
  SETTINGS_INVALID: "ค่าตั้งของหน่วยไม่ถูกต้อง กรุณาตรวจค่าตั้งทัวร์ก่อน",
  POLICIES_REQUIRED: "ต้องโหลดค่าตั้งด้วย loadCapacityPolicies ก่อนเปิดธุรกรรม",
  AGENCY_NOT_ENABLED: "ระบบเอเจนซี่ยังไม่เปิดใช้",
  PUBLIC_NOT_ALLOWED: "ทำรายการนี้ผ่านหน้าสาธารณะไม่ได้",
  // T0.4c: เพดานที่ลูกค้าออนไลน์ถือรอชำระต่อรอบ (ไม่ใช่ "ที่นั่งไม่พอ" · ไม่บอกจำนวน)
  PUBLIC_UNPAID_SHARE: "ที่นั่งรอบนี้ถูกลูกค้าคนอื่นถือไว้ชั่วคราวระหว่างรอชำระ ลองใหม่ในอีกไม่กี่นาที",
  // TRIPS A1.4 ▸ โควตาเอเจนซี่ (ใบ A1.4 §5.9) ◂
  AGENT_STOP_SELL: "เอเจนซี่นี้ถูกหยุดขายรอบนี้",
  AGENT_SEATS_CAP: "ถือที่พร้อมกันครบเพดานของเอเจนซี่แล้ว",
  AGENT_NOT_IN_UNIT: "เอเจนซี่นี้ไม่ได้รับสิทธิ์ขายสินค้านี้",
  ALLOTMENT_RELEASED: "โควตานี้คืนเข้าที่ว่างรวมแล้ว",
  RELEASE_PASSED: "เลยวันคืนโควตาของรอบนี้แล้ว",
  BELOW_USED: "ลดโควตาต่ำกว่าที่ขาย/ถืออยู่ไม่ได้",
  QUOTA_ONLY: "รอบนี้มีโควตาของเอเจนซี่ค้างอยู่ ต้องคืนโควตาก่อน",
  EXTEND_STAFF_ONLY: "ต่ออายุที่ถือได้เฉพาะร้าน",
  // TRIPS S1.1c ▸ m2: เหตุของด่านกันขายสินค้าผู้ให้บริการ (แนบเฉพาะผู้เรียก STAFF · S1.2 ถอด) ◂
  SUPPLIER_NOT_WIRED: "สินค้าของผู้ให้บริการยังขายไม่ได้จนกว่าระบบส่งคำขอจองจะพร้อม",
  // TRIPS S1.2a2a ▸ การจองที่มีคำขอไปผู้ให้บริการ ◂
  PRODUCT_SOURCE_CHANGED: "ผู้ขายของสินค้านี้เพิ่งเปลี่ยน — โหลดหน้าใหม่แล้วทำรายการอีกครั้ง",
  SUPPLIER_ARCHIVED: "ผู้ให้บริการของสินค้านี้ถูกเก็บแล้ว — คืนผู้ให้บริการก่อนรับจอง",
  COST_OVERFLOW: "ต้นทุนรวมของการจองนี้สูงเกินที่ระบบรับได้ — ตรวจแถวต้นทุนของสินค้า",
  SUPPLIER_TOO_LATE: "ใกล้เวลาออกเดินทางเกินกว่าจะรอผู้ให้บริการยืนยัน — ติดต่อร้านโดยตรง",
  // TRIPS S1.2a2b ▸ ปุ่มอนุมัติ/ปฏิเสธเดิม · เวลาออกเปลี่ยนระหว่างลูกค้ายืนยัน ◂
  SUPPLIER_REQUEST_USE_RESPOND: "การจองนี้รอคำตอบจากผู้ให้บริการ — บันทึกคำตอบของผู้ให้บริการแทนการอนุมัติหรือปฏิเสธ",
  DEPARTURE_TIME_CHANGED: "เวลาออกของรอบนี้เพิ่งเปลี่ยน — โหลดหน้าใหม่แล้วทำรายการอีกครั้ง",
  SUPPLIER_CHANGE_NOT_READY: "การจองนี้ส่งคำขอไปผู้ให้บริการแล้ว ยังแก้จำนวนหรือเลื่อนวันไม่ได้ — ยกเลิกแล้วจองใหม่แทน",
  // TRIPS L1.3a1 ▸ ด่านโหมดเตียง (มติ M5) ◂
  BERTH_MODE: "ทริปนี้ขายเป็นเตียงตามผังเรือ ยังจองแบบนับที่นั่งไม่ได้",
  // TRIPS L1.4a1a ▸ แกนตัวนับเตียง (ใบ L1.4 §2.5) ◂
  BERTH_QTY_MISMATCH: "จำนวนที่ขอต้องเท่ากับจำนวนเตียงที่เลือก",
  BERTH_DUPLICATE_ID: "เลือกเตียงเดียวกันซ้ำ",
  NOT_BERTH_MODE: "ทริปนี้ขายแบบนับที่นั่ง เลือกเตียงไม่ได้",
  CABIN_WHOLE_ONLY: "ตอนนี้ขายได้เฉพาะทั้งห้อง — เลือกเตียงหลักให้ครบทุกเตียงของห้องที่เลือก",
  BERTH_CHANGE_NOT_READY: "การจองทริปที่ขายเป็นเตียงยังแก้ไขรายการไม่ได้ — ยกเลิกแล้วจองใหม่แทน",
  BERTH_BOOKING_REQUIRED: "ทริปที่ขายเป็นเตียงต้องคืนผ่านการจองที่ระบุเท่านั้น",
  BERTH_NONE_SOLD: "การจองนี้ไม่มีเตียงที่ขายแล้วบนทริปนี้ให้คืน",
  BERTH_HELD_MISMATCH: "ข้อมูลเตียงที่ถือไว้ไม่ตรงกับรายการถือ — แจ้งผู้ดูแลระบบ",
  BERTH_TO_RESERVED: "ทริปที่ขายเป็นเตียงคืนเข้าโควตาเอเจนซี่ไม่ได้",
  INTEGRITY: "ข้อมูลเตียงของทริปไม่ตรงกับผังเรือ — แจ้งผู้ดูแลระบบ",
  // TRIPS L1.4a1b ▸ ขายเหมาเคบินผ่านตะกร้า (ใบ L1.4 §3.9) ◂
  BERTH_CHANNEL_CLOSED: "ทริปที่ขายเป็นเตียงเปิดจองได้เฉพาะพนักงานที่หน้าร้านในตอนนี้",
  BERTH_REQUIRED: "ทริปนี้ขายเป็นเตียงตามผังเรือ — เลือกห้องที่จะจองก่อน",
  BERTH_LINE_SHAPE: "รายการเตียงไม่ถูกรูปแบบ — เลือกทั้งห้อง และเลือกเตียงเสริมได้เฉพาะของห้องที่เลือก",
  MIXED_CABIN_TYPES: "หนึ่งรายการเลือกห้องได้ประเภทเดียว — แยกรายการต่อประเภทห้อง",
  BERTH_PAX_MISMATCH: "จำนวนผู้เดินทาง (ไม่นับทารก) ต้องเท่ากับจำนวนเตียงของห้องที่เลือก — ขายพักเดี่ยวใช้การแก้ราคา",
  EXTRA_WITHOUT_CABIN: "เลือกเตียงเสริมได้เฉพาะห้องที่จองทั้งห้องในรายการเดียวกัน",
  HOLD_PURPOSE_STAFF_ONLY: "การถือห้องให้ลูกค้าหลายวันทำได้เฉพาะพนักงาน",
  HOLD_MISMATCH: "รายการที่ยืนยันไม่ตรงกับที่ถือไว้ — ถือใหม่หรือใช้ห้องเดิม",
  MULTI_CABIN_SPLIT_REQUIRED: "ห้องต่างประเภทในทริปเดียวกันจะแยกเป็นหลายการจอง — ตรวจค่าที่คิดซ้ำ/ส่วนลดที่หาย แล้วยืนยันการแยก",
  CABIN_CHANGED: "ประเภทห้องเปลี่ยนตั้งแต่เสนอราคา — เสนอราคาใหม่ก่อนจอง",
  LOCK_ORDER: "ลำดับการล็อกเตียงไม่ถูกต้อง — แจ้งผู้ดูแลระบบ",
  // TRIPS L1.4a2 ▸ ขายแยกเตียง + แชร์เคบิน + จับคู่เพศ (ใบ L1.4 §4.8) · ข้อความไม่มีค่าเพศ ◂
  SHARE_NOT_READY: "ห้องนี้ยังขายแยกเตียงไม่ได้ — จองทั้งห้อง",
  SHARE_GENDER: "ห้องนี้รับผู้เข้าพักเพศอื่น — เลือกห้องอื่นหรือจองทั้งห้อง",
  SHARE_NEEDS_SHOP: "ต้องให้พนักงานยืนยันการแชร์ห้องนี้",
  SHARE_NEEDS_SHOP_UNKNOWN_SEX: "ต้องให้พนักงานยืนยันการแชร์ห้องนี้ · ห้องนี้มีผู้เข้าพักที่ไม่ทราบเพศ — ตรวจรายชื่อก่อนยืนยัน",
  SEX_REQUIRED: "ระบุเพศของผู้เข้าพักทุกเตียงที่แชร์",
  SEX_NOT_NEEDED: "ห้องนี้ไม่ต้องใช้ข้อมูลเพศ",
  SHARE_INFANT: "เด็กเล็กเข้าพักห้องแชร์กับผู้อื่นไม่ได้ — จองทั้งห้อง",
  EXTRA_PAX_INVALID: "ประเภทผู้เดินทางของเตียงเสริมไม่อยู่ในรายการ",
};

export type Failure = { ok: false; code: SellErrorCode; messageTh: string; retryable: boolean; details?: Record<string, unknown> };
export function sellFail(code: SellErrorCode, details?: Record<string, unknown>, messageTh?: string): Failure {
  const reason = typeof details?.reason === "string" ? (typeof details.why === "string" ? REASON_TH[`${details.reason}_${details.why}`] : undefined) ?? REASON_TH[details.reason] : undefined; // L1.4a2: ข้อความตาม why (UNKNOWN_SEX)
  return { ok: false, code, messageTh: messageTh ?? reason ?? MESSAGES[code], retryable: RETRYABLE.has(code), ...(details ? { details } : {}) };
}

/**
 * ผลปฏิเสธในธุรกรรม — โยนเพื่อ rollback ทั้ง tx · ตัวห่อ (capacity-service) แปลงเป็น SellResult · ใน *InTx ผู้เรียกเป็นคน rollback
 * `incident` = ความผิดปกติของข้อมูล (CHECK 23514 / ตัวนับไม่ตรงแถว hold) — ผู้ห่อบันทึก ops หลัง rollback (reportCapacityIncident)
 */
export class CapacityAbort extends Error {
  readonly code: SellErrorCode;
  readonly details?: Record<string, unknown>;
  readonly incident?: string;
  constructor(code: SellErrorCode, details?: Record<string, unknown>, incident?: string) {
    super(MESSAGES[code]);
    this.name = "CapacityAbort";
    this.code = code;
    this.details = details;
    this.incident = incident;
  }
}
/** คำสั่งตัวนับ/CAS ต้องได้แถว — 0 แถว ⇒ CapacityAbort(code) (ไม่มีการปล่อยผ่าน · CC §D.0 ข้อ 2) */
export function expectRows<T>(rows: readonly T[], code: SellErrorCode, details?: Record<string, unknown>, incident?: string): T {
  const first = rows[0];
  if (first === undefined) throw new CapacityAbort(code, details, incident);
  return first;
}
function abortOf(f: Failure): never {
  throw new CapacityAbort(f.code, f.details);
}

// ═══════════════════════ แฮช (r2 ข้อ 10) ═══════════════════════
/**
 * แฮชของ capKey (basket:/contact:/agent:/st:/sys:/waitlist:) = HMAC-SHA256 ด้วยกุญแจเซิร์ฟเวอร์ (SESSION_SECRET ติดป้าย — แบบแผนเดียวกับ
 * core/signed-link · core/phone-auth: อ่าน env ตอนเรียก · ไม่มีกุญแจ (สคริปต์ที่ env ไม่ครบ) ⇒ sha256 ติดป้าย) — เบอร์โทรไล่เดาจากฐานไม่ได้ (X8)
 */
export function holdCapKeyHash(capKey: string): string {
  // r3 N2: การทดสอบกุญแจแบบเดียวกับ core/signed-link (SESSION_SECRET เป็นสตริงยาว ≥ 32) · production ไม่มีกุญแจ ⇒ ปิดแบบล้ม (throw)
  //   sha256 ติดป้ายเหลือไว้เฉพาะนอก production (QC/dev ให้ข้อสอบรันได้) · หมุนกุญแจ = hold สาธารณะที่ค้างอยู่หาเจ้าของไม่เจอไม่เกินอายุถือ (T5)
  const secret = process.env.SESSION_SECRET;
  if (typeof secret === "string" && secret.length >= 32) return createHmac("sha256", `trips-holdcap:v1:${secret}`).update(capKey).digest("hex");
  if (process.env.NODE_ENV === "production") throw new Error("[trips/capacity] ไม่ได้ตั้งค่า SESSION_SECRET — คำนวณแฮชเพดานถือไม่ได้");
  return sha256(`trips-holdcap:${capKey}`);
}
function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v !== null && typeof v === "object" && !(v instanceof Date)) {
    const o = v as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(o)
        .filter((k) => o[k] !== undefined)
        .sort()
        .map((k) => [k, canonical(o[k])]),
    );
  }
  return v;
}
/** canonical JSON (คีย์เรียง · ตัด undefined) → sha256 hex — ไม่ขึ้นกับลำดับคีย์ */
export function holdRequestHash(req: Record<string, unknown>): string {
  return sha256(JSON.stringify(canonical(req)));
}
const newId = (prefix: string) => `${prefix}${randomUUID().replace(/-/g, "")}`;
/** คีย์กันซ้ำที่เก็บ = namespace ของผู้เรียก (idemKeyFor) + หน่วย (r2 ข้อ 6: ค้น/ชนเฉพาะในหน่วยเดียวกัน) */
const storedIdemKey = (g: Gate, actor: SellActor, key: string, basketHash?: string) => `${idemKeyFor(actor, key, basketHash)}@${g.unitId}`;

// ═══════════════════════ ctx · input ═══════════════════════
export const ID = z.string().trim().min(1).max(128);
export const QTY = z.number().int().min(QTY_MIN).max(QTY_MAX);
export const IDEM_KEY = z.string().regex(/^[A-Za-z0-9_-]{8,100}$/);
export const CAP_KEY = z.string().min(1).max(200);
const ACTOR = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("STAFF"), userId: ID }),
  z.object({ kind: z.literal("AGENT"), agentAccountId: ID, agentUserId: ID }),
  z.object({ kind: z.literal("PUBLIC"), clientKey: z.string().min(1).max(256) }),
  z.object({ kind: z.literal("SYSTEM"), job: z.string().min(1).max(64) }),
]);
const CTX = z.object({ tenantId: ID, unitId: ID, channel: z.enum(SELL_CHANNELS), actor: ACTOR, now: z.date().optional(), locale: z.enum(["th", "en"]).optional() });

/** ctx → Ctx · ผิดรูป/ช่องทางสาธารณะผิด ⇒ VALIDATION · AGENT ⇒ FORBIDDEN (AGENCY_NOT_ENABLED จน A1.4) */
export function parseCtx(raw: unknown): { ok: true; c: Ctx } | Failure {
  const p = CTX.safeParse(raw);
  if (!p.success) return sellFail("VALIDATION");
  const v = p.data;
  const now = v.now ?? new Date();
  if (!Number.isFinite(now.getTime())) return sellFail("VALIDATION");
  if (v.actor.kind === "AGENT") return sellFail("FORBIDDEN", { reason: "AGENCY_NOT_ENABLED" });
  if (v.actor.kind === "PUBLIC" && !PUBLIC_CHANNELS.includes(v.channel)) return sellFail("VALIDATION", { field: "channel" });
  return { ok: true, c: { tenantId: v.tenantId, unitId: v.unitId, channel: v.channel, actor: v.actor, clock: { now, iso: now.toISOString() }, offerFailures: [] } };
}
export function invalidInput(e: z.ZodError): Failure {
  return sellFail("VALIDATION", { fields: [...new Set(e.issues.map((i) => i.path.join(".") || "(root)"))].slice(0, 10) });
}
export const isPublic = (c: Ctx) => c.actor.kind === "PUBLIC";
/** งานของร้าน (คืน/ย้าย/โควตา/เสนอรายการรอ) — ผู้กระทำสาธารณะทำไม่ได้ */
export function staffOnly(c: Ctx): Failure | null {
  return isPublic(c) ? sellFail("FORBIDDEN", { reason: "PUBLIC_NOT_ALLOWED" }) : null;
}
/** หน่วย TRIPS ผ่าน tx ของผู้เรียก (ไม่ขอ connection ที่สอง) · ไม่ใช่ ⇒ null ⇒ NOT_FOUND ข้อความเดียวกับ id ที่ไม่มีจริง (X1) */
export async function gateOfTx(tx: Tx, c: { tenantId: string; unitId: string }): Promise<Gate | null> {
  const rows = await tx.$queryRaw<{ id: string; type: string; settings: unknown }[]>`
    SELECT "id", "type"::text AS "type", "settings" FROM "BusinessUnit" WHERE "id" = ${c.unitId} AND "tenantId" = ${c.tenantId}`;
  const u = rows[0];
  if (!u || u.type !== "TRIPS") return null;
  const st = u.settings !== null && typeof u.settings === "object" && !Array.isArray(u.settings) ? (u.settings as Record<string, unknown>) : {};
  return { tenantId: c.tenantId, unitId: u.id, tz: normalizeTimezone(st.timezone) };
}
export function asTx(tx: unknown): Tx {
  if (tx === null || typeof tx !== "object" || typeof (tx as { $queryRaw?: unknown }).$queryRaw !== "function") throw new Error("capacity: ต้องส่ง tx ของ Prisma");
  return tx as Tx;
}

// ═══════════════════════ ค่าตั้งที่ส่งเข้ามา (r2 ข้อ 1 · แหล่งเดียวของระยะถือ/เพดาน §4 ข้อ 10) ═══════════════════════
/** ค่าตั้งของรอบ (T5 T6 T9 X2 X6 X31 + ผู้ให้บริการ) ณ {unitId, productId, departureId} */
export type DeparturePolicy = {
  departureId: string; productId: string; t6: T6Value; durations: HoldDurations; showLeftAtOrBelow: number; unpaidHoldMaxPct: number;
  /** TRIPS L1.4a2 ▸ T31 กติกาแชร์เคบิน + สวิตช์ ⚖️ trips.pax.cabinShareBySex (ชั้น U_V_D · โหลดพร้อมค่าตั้งอื่นคำสั่งเดียว) ◂ */
  cabinSharing: CabinSharing; shareBySex: boolean;
};
export type CabinSharing = "SAME_GENDER" | "ANY" | "SHOP_CONFIRM";
/** ผลของ loadCapacityPolicies — ส่งให้ *InTx ทุกตัวที่ต้องใช้ค่าตั้ง (อ่านก่อนเปิด tx) */
export type CapacityPolicies = { tenantId: string; unitId: string; holdCap: number; departures: Readonly<Record<string, DeparturePolicy>> };

/**
 * แคชของกระบวนการ = ตัวสำรองเท่านั้น (r3 N1) — เติมโดย loadCapacityPolicies และ capacityRowsOf เท่านั้น (ที่ว่าง/ตัวห่ออื่นไม่เติม)
 * ลำดับที่ใช้: intent.policies (reserveInTx) → อาร์กิวเมนต์ policies → แคช → ไม่มี ⇒ VALIDATION POLICIES_REQUIRED (details.retryable)
 * อายุ 60 วิ (ค่าตั้งที่ร้านเพิ่งแก้มีผลกับเส้นทางที่ใช้แคชภายใน 60 วิ) · ล้นเพดาน ⇒ ทิ้งตัวหมดอายุก่อน แล้วตัวเก่าสุด (ลำดับใส่ของ Map) · ไม่ล้างทั้งก้อน
 */
const POLICY_CACHE_MS = 60_000;
const POLICY_CACHE_MAX = 5_000;
let depCache = new Map<string, { p: DeparturePolicy; at: number }>();
let unitCache = new Map<string, { holdCap: number; at: number }>();
/** ทำที่ให้ `room` แถว: ทิ้งตัวหมดอายุก่อน แล้วตัวที่ใส่นานสุด (ตาม at) · คืน Map ใหม่ (ไม่ล้างทั้งก้อน) */
function evicted<V extends { at: number }>(m: Map<string, V>, room: number, now: number): Map<string, V> {
  if (m.size + room <= POLICY_CACHE_MAX) return m;
  const live = [...m.entries()].filter(([, v]) => now - v.at <= POLICY_CACHE_MS);
  const keep = Math.max(0, POLICY_CACHE_MAX - room);
  return new Map(live.length > keep ? live.sort((a, b) => a[1].at - b[1].at).slice(live.length - keep) : live);
}
export function rememberPolicies(p: CapacityPolicies): void {
  const at = Date.now();
  const deps = Object.values(p.departures);
  unitCache = evicted(unitCache, 1, at);
  depCache = evicted(depCache, deps.length, at);
  unitCache.set(`${p.tenantId}|${p.unitId}`, { holdCap: p.holdCap, at });
  for (const d of deps) depCache.set(`${p.tenantId}|${p.unitId}|${d.departureId}`, { p: d, at });
}
const fresh = (at: number) => Date.now() - at <= POLICY_CACHE_MS;
function explicitOf(policies: CapacityPolicies | undefined, g: Gate): CapacityPolicies | null {
  if (!policies || typeof policies !== "object") return null;
  if (policies.tenantId !== g.tenantId || policies.unitId !== g.unitId) throw new CapacityAbort("VALIDATION", { reason: "POLICIES_REQUIRED", retryable: true, detail: "policies ของหน่วยอื่น" });
  return policies;
}
/** ค่าตั้งของรอบ: อาร์กิวเมนต์ → แคช → null */
export function departurePolicyOf(policies: CapacityPolicies | undefined, g: Gate, departureId: string): DeparturePolicy | null {
  const ex = explicitOf(policies, g);
  if (ex) return ex.departures[departureId] ?? null;
  const c = depCache.get(`${g.tenantId}|${g.unitId}|${departureId}`);
  return c && fresh(c.at) ? c.p : null;
}
/** เพดานถือ X10 ของหน่วย: อาร์กิวเมนต์ → แคช → null */
export function holdCapOf(policies: CapacityPolicies | undefined, g: Gate): number | null {
  const ex = explicitOf(policies, g);
  if (ex) return ex.holdCap;
  const c = unitCache.get(`${g.tenantId}|${g.unitId}`);
  return c && fresh(c.at) ? c.holdCap : null;
}
/** ไม่มีค่าตั้ง ⇒ ปิดแบบล้ม · details.retryable = true (ผู้เรียกโหลด loadCapacityPolicies ใหม่แล้วลองซ้ำได้ · r3 N1) */
function requirePolicy(policies: CapacityPolicies | undefined, g: Gate, departureId: string): DeparturePolicy {
  const p = departurePolicyOf(policies, g, departureId);
  if (!p) throw new CapacityAbort("VALIDATION", { reason: "POLICIES_REQUIRED", retryable: true, departureId });
  return p;
}
function requireHoldCap(policies: CapacityPolicies | undefined, g: Gate): number {
  const n = holdCapOf(policies, g);
  if (n === null) throw new CapacityAbort("VALIDATION", { reason: "POLICIES_REQUIRED", retryable: true });
  return n;
}

// ═══════════════════════ แถวรอบ ═══════════════════════
export type DepRow = {
  id: string;
  productId: string;
  optionId: string | null;
  localDate: string;
  startsAt: Date;
  status: string;
  capacity: number;
  sold: number;
  held: number;
  reserved: number;
  minPax: number | null;
  cutoffAt: Date | null;
  stopSell: unknown;
};
export type Counters = { capacity: number; sold: number; held: number; reserved: number; status: string };
/** คอลัมน์รอบ (นามแฝง d) — ใช้ร่วมกับ capacity-service (JOIN สินค้า) */
export const DEP_COLS = Prisma.raw(
  `d."id", d."productId", d."optionId", to_char(d."localDate", 'YYYY-MM-DD') AS "localDate", d."startsAt", d."status", d."capacity", d."sold", d."held", d."reserved", d."minPax", d."cutoffAt", d."stopSell"`,
);
const CNT = Prisma.raw(`"capacity", "sold", "held", "reserved", "status"`);

/** อ่านแถวรอบไม่ล็อกผ่าน tx (หา productId ก่อนล็อกตามลำดับ) */
export async function readDepartureTx(tx: Tx, g: Gate, id: string): Promise<DepRow | null> {
  const rows = await tx.$queryRaw<DepRow[]>`SELECT ${DEP_COLS} FROM "TripDeparture" d WHERE d."id" = ${id} AND d."tenantId" = ${g.tenantId} AND d."unitId" = ${g.unitId}`;
  return rows[0] ?? null;
}
/** ล็อกแถวรอบ (ชั้น 1a) — ผู้เรียกที่ต้องล็อกหลายรอบเรียก id จากน้อยไปมาก */
export async function lockDeparture(tx: Tx, g: Gate, id: string): Promise<DepRow | null> {
  const rows = await tx.$queryRaw<DepRow[]>`
    SELECT ${DEP_COLS}
    FROM "TripDeparture" d WHERE d."id" = ${id} AND d."tenantId" = ${g.tenantId} AND d."unitId" = ${g.unitId} FOR UPDATE`;
  return rows[0] ?? null;
}
const withCounters = (d: DepRow, c: Counters): DepRow => ({ ...d, capacity: c.capacity, sold: c.sold, held: c.held, reserved: c.reserved, status: c.status });

/** เหตุขายไม่ได้ของช่องทาง (saleBlockReason ของ T0.3) · fullIsOpen: FULL ไม่ใช่เหตุบล็อก (ที่ว่าง 0 ตามสูตร) · agentAccountId = ผู้กระทำ AGENT (A1.4a2 · Q-7) */
export function blockOf(d: DepRow, pol: DeparturePolicy, tz: string, channel: string, now: Date, fullIsOpen: boolean, agentAccountId: string | null = null): SaleBlockReason | null {
  const ref = { localDate: d.localDate, startsAt: d.startsAt };
  return saleBlockReason({ status: fullIsOpen && d.status === "FULL" ? "OPEN" : d.status, startsAt: d.startsAt, cutoffs: cutoffsFor(ref, pol.t6, tz), stopSell: d.stopSell }, channel, agentAccountId, now);
}
/** เหตุบล็อก ⇒ รหัสของการถือ/ขาย (ใบสั่ง §3.3) */
function blockAbort(d: DepRow, b: SaleBlockReason): CapacityAbort {
  if (b === "STATUS") return d.status === "FULL" ? new CapacityAbort("SOLD_OUT", { publicLeft: 0 }) : new CapacityAbort("SLOT_CLOSED");
  if (b === "STARTED" || b === "CUTOFF") return new CapacityAbort("CUTOFF_PASSED");
  return new CapacityAbort("SLOT_CLOSED");
}

// ═══════════════════════ คำสั่งตัวนับ (คำสั่งเดียวต่อแถว · CC §D.1) ═══════════════════════
/**
 * รันคำสั่งตัวนับ — CHECK 23514 (ด่านสุดท้าย) ไม่ใช่ผล 0 แถวปกติ: โยน CapacityAbort(code) ที่ติด incident "CHECK_23514" ทันที
 * (tx ถูก Postgres ยกเลิกแล้ว ⇒ ห้ามรันคำสั่งต่อ — ไม่มี 25P02 ถึงผู้เรียก) · ผู้ห่อบันทึก ops หลัง rollback (r2 ข้อ 11)
 */
async function counterSql(tx: Tx, sql: Prisma.Sql, code: SellErrorCode): Promise<Counters[]> {
  try {
    return await tx.$queryRaw<Counters[]>(sql);
  } catch (e) {
    if (isCheckViolation(e)) throw new CapacityAbort(code, { reason: "INTEGRITY" }, "CHECK_23514");
    throw e;
  }
}
/** SQLSTATE ตัวแรกที่พบในสาย error (Prisma → adapter → pg) · ไม่พบ ⇒ null */
function sqlStateOf(e: unknown): string | null {
  const seen = new Set<unknown>();
  const stack: unknown[] = [e];
  let depth = 0;
  while (stack.length && depth++ < 32) {
    const cur = stack.pop();
    if (!cur || typeof cur !== "object" || seen.has(cur)) continue;
    seen.add(cur);
    const o = cur as Record<string, unknown>;
    for (const k of ["originalCode", "code", "sqlState"]) if (typeof o[k] === "string" && /^[0-9A-Z]{5}$/.test(o[k] as string)) return o[k] as string;
    if (typeof o.message === "string" && /deadlock detected/i.test(o.message)) return "40P01";
    if (o.cause) stack.push(o.cause);
    if (o.meta && typeof o.meta === "object") stack.push(o.meta);
  }
  return null;
}
function isCheckViolation(e: unknown): boolean {
  const seen = new Set<unknown>();
  const stack: unknown[] = [e];
  let depth = 0;
  while (stack.length && depth++ < 32) {
    const cur = stack.pop();
    if (!cur || typeof cur !== "object" || seen.has(cur)) continue;
    seen.add(cur);
    const o = cur as Record<string, unknown>;
    if (o.code === "23514" || o.originalCode === "23514") return true;
    if (typeof o.message === "string" && /violates check constraint/i.test(o.message)) return true;
    if (o.cause) stack.push(o.cause);
  }
  return false;
}
/**
 * SET ของสถานะ/guaranteedAt หลังตัวนับเปลี่ยน — นิพจน์ร่วมของ T0.3 (มติผู้คุม §13) · c = ค่า "หลังเปลี่ยน"
 * used = sold + held หลังเปลี่ยน (ใบสั่ง §4 ข้อ 3 · r2 ข้อ 13: FULL = ไม่เหลือที่นอกโควตา · ขายหมดสาธารณะดูจาก capacity − sold − held − reserved)
 */
function statusAfter(used: Prisma.Sql, sold: Prisma.Sql, clock: Clock): Prisma.Sql {
  const c = { capacity: Prisma.sql`"capacity"`, used, sold };
  return Prisma.sql`"status" = ${departureStatusAfterCountersSql(c, { setFull: true })}, "guaranteedAt" = ${departureGuaranteedAtAfterCountersSql(c, { setFull: true, nowIso: clock.iso })}, "version" = "version" + 1, "updatedAt" = now()`;
}

// TRIPS L1.3a1 ▸ ด่านโหมดเตียง (ใบ L1.3 §2.4 · มติ M5): รอบที่มีผังเรือ (deckPlanVersionId ไม่ว่าง) ปิดทางเพิ่มที่นั่ง/รายการรอ/โควตา จน L1.4 ต่อทางเตียง
//   4 คำสั่งเพิ่มตัวนับมีเงื่อนไข "deckPlanVersionId" IS NULL ในตัว · 0 แถว ⇒ ตัวแยกเหตุอ่านคอลัมน์นี้ก่อนเหตุอื่น (อ่านใต้ล็อก 1a ของผู้เรียกเท่านั้น · CC :369) ◂
async function isBerthModeTx(tx: Tx, g: Gate, id: string): Promise<boolean> {
  const rows = await tx.$queryRaw<{ b: boolean }[]>`
    SELECT ("deckPlanVersionId" IS NOT NULL) AS "b" FROM "TripDeparture" WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
  return rows[0]?.b === true;
}
const berthModeAbort = () => new CapacityAbort("SLOT_CLOSED", { reason: "BERTH_MODE" });
/** แถวรอบ + ผังเรือ — ล็อก 1a แทน lockDeparture เฉพาะทางที่ต้องรู้โหมด (ทางล้มของ D.1(1) · รายการรอ) · ไม่มีคำสั่งเพิ่ม (แทนคำสั่งล็อกเดิม) */
export type BerthDepRow = DepRow & { deckPlanVersionId: string | null };
/** TRIPS L1.4a1a ▸ อ่านแถวรอบ + ผัง (ไม่ล็อก · ทาง preview ที่ต้องรู้โหมดในคำสั่งเดิม) ◂ */
export async function readDepartureWithPlanTx(tx: Tx, g: Gate, id: string): Promise<BerthDepRow | null> {
  const rows = await tx.$queryRaw<BerthDepRow[]>`SELECT ${DEP_COLS}, d."deckPlanVersionId" FROM "TripDeparture" d WHERE d."id" = ${id} AND d."tenantId" = ${g.tenantId} AND d."unitId" = ${g.unitId}`;
  return rows[0] ?? null;
}
export async function lockDepartureWithPlan(tx: Tx, g: Gate, id: string): Promise<BerthDepRow | null> {
  const rows = await tx.$queryRaw<BerthDepRow[]>`
    SELECT ${DEP_COLS}, d."deckPlanVersionId"
    FROM "TripDeparture" d WHERE d."id" = ${id} AND d."tenantId" = ${g.tenantId} AND d."unitId" = ${g.unitId} FOR UPDATE`;
  if (rows[0]) noteBerthLocked(tx, rows[0].id); // L1.4a1b a1b-m4: ชุด 1a ที่ tx นี้ถือแล้ว (ไม่มีคำสั่งเพิ่ม)
  return rows[0] ?? null;
}
/**
 * TRIPS L1.4a1b ▸ LOCK_ORDER (a1b-m4): รอบที่ธุรกรรมนี้ล็อก 1a แล้วทางเตียง (lockDepartureWithPlan + แถว 1a ของ reserveInTx ที่ intent มี unitIds)
 * แถว 1c ของ reserveInTx ที่รอบไม่อยู่ในชุด ⇒ STATE_CONFLICT LOCK_ORDER · ทางทัวร์ไม่แตะ ◂
 */
const BERTH_LOCKED = new WeakMap<object, Set<string>>();
function noteBerthLocked(tx: Tx, departureId: string): void {
  const k = tx as unknown as object;
  const s = BERTH_LOCKED.get(k) ?? new Set<string>();
  s.add(departureId);
  BERTH_LOCKED.set(k, s);
}
const berthLockedIn = (tx: Tx, departureId: string): boolean => BERTH_LOCKED.get(tx as unknown as object)?.has(departureId) === true;
/**
 * ช่องทางขายเตียง (เข็มขัดของทุกทางเข้า capacity · a1b-m2) — TRIPS L1.5a1a ▸ ตัดสินด้วย berthChannelOpen(kind, channel, mode) ตัวเดียว (SN-1):
 * STAFF+COUNTER ทุก mode · PUBLIC+WEB เฉพาะ WHOLE · อื่น ⇒ SLOT_CLOSED BERTH_CHANNEL_CLOSED (ไม่มีคำสั่ง) · ผู้เรียกส่ง mode ที่ตัดสินแล้ว
 * (ทางที่ยังไม่รู้ mode ก่อนล็อก — placeHold ตรง · reserveInTx แถว 1c — ส่ง "BERTH" ⇒ เปิดเฉพาะช่องที่เปิดทุก mode) ◂
 */
function assertBerthChannel(c: Ctx, mode: BerthMode): void {
  if (!berthChannelOpen(c.actor.kind, c.channel, mode)) throw new CapacityAbort("SLOT_CLOSED", { reason: "BERTH_CHANNEL_CLOSED" });
}
/** ผลพลาด "ที่ไม่พอ" ของทางเพิ่มที่นั่ง — รอบโหมดเตียง ⇒ SLOT_CLOSED BERTH_MODE (ไม่ใช่ SOLD_OUT) · อ่านเฉพาะทางล้ม */
async function soldOutOrBerth(tx: Tx, g: Gate, d: DepRow): Promise<CapacityAbort> {
  return (await isBerthModeTx(tx, g, d.id)) ? berthModeAbort() : new CapacityAbort("SOLD_OUT", { publicLeft: Math.max(0, publicLeftOf(d)) });
}
const isBerthAbort = (e: unknown): boolean => e instanceof CapacityAbort && e.code === "SLOT_CLOSED" && e.details?.reason === "BERTH_MODE";

/** 0 แถวของ D.1(1) (tx ยังดี — UPDATE 0 แถวไม่ยกเลิก tx) ⇒ แยกเหตุจากแถว */
async function holdFailure(tx: Tx, g: Gate, id: string, clock: Clock): Promise<CapacityAbort> {
  const d = await lockDepartureWithPlan(tx, g, id);
  if (!d) return new CapacityAbort("NOT_FOUND");
  if (d.deckPlanVersionId) return berthModeAbort(); // L1.3a1 M5: ก่อนเหตุอื่น
  if (d.status === "FULL") return new CapacityAbort("SOLD_OUT", { publicLeft: 0 });
  if (d.status !== "OPEN" && d.status !== "GUARANTEED") return new CapacityAbort("SLOT_CLOSED");
  if (d.cutoffAt && d.cutoffAt.getTime() <= clock.now.getTime()) return new CapacityAbort("CUTOFF_PASSED");
  return new CapacityAbort("SOLD_OUT", { publicLeft: Math.max(0, publicLeftOf(d)) });
}

// ═══════════════════════ TRIPS L1.4a1a ▸ แกนตัวนับเตียง (ใบ L1.4-current §2.2 · ทุกเส้นถือ 1a ของรอบก่อน 1c เสมอ · หลัก 1.4) ◂ ═══════════════════════
export type BerthRow = { id: string; cabinId: string; berthId: string; status: string; holdId: string | null; bookingItemId: string | null; shareSex: string | null };
/** 1c: ล็อกแถวเตียงของรอบ (ผู้เรียกถือ 1a ของรอบนี้แล้ว) เรียง sortKey,id ใน SQL · ชุด = ทุกเตียงของเคบิน (ถือ) หรือเตียงของ hold (แปลง/ปล่อย/คืน) */
export async function lockBerthsTx(tx: Tx, g: Gate, departureId: string, by: { cabins: readonly string[] } | { holds: readonly string[] }): Promise<BerthRow[]> {
  const set = "cabins" in by ? Prisma.sql`"cabinId" = ANY(${[...by.cabins]}::text[])` : Prisma.sql`"holdId" = ANY(${[...by.holds]}::text[])`;
  if (("cabins" in by ? by.cabins : by.holds).length === 0) return [];
  return tx.$queryRaw<BerthRow[]>`
    SELECT "id", "cabinId", "berthId", "status", "holdId", "bookingItemId", "shareSex" FROM "TripUnit"
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${departureId} AND ${set}
    ORDER BY "sortKey", "id" FOR UPDATE`;
}
/** FREE → HELD ผูก hold + (L1.4a2) เพศของเตียงแชร์/ประเภทคนของเตียงเสริมต่อเตียงด้วย unnest ในคำสั่งเดียวกัน · ไม่ครบ ⇒ BERTH_TAKEN */
async function holdBerthsSql(tx: Tx, g: Gate, departureId: string, unitIds: readonly string[], holdId: string, sexOf?: ReadonlyMap<string, string>, paxOf?: ReadonlyMap<string, string>): Promise<void> {
  const ids = [...unitIds];
  const rows = await tx.$queryRaw<{ id: string }[]>`
    UPDATE "TripUnit" AS u SET "status" = 'HELD', "holdId" = ${holdId}, "shareSex" = x."s", "paxTypeId" = x."p", "version" = u."version" + 1, "updatedAt" = now()
    FROM unnest(${ids}::text[], ${ids.map((id) => sexOf?.get(id) ?? null)}::text[], ${ids.map((id) => paxOf?.get(id) ?? null)}::text[]) AS x("uid", "s", "p")
    WHERE u."tenantId" = ${g.tenantId} AND u."unitId" = ${g.unitId} AND u."departureId" = ${departureId} AND u."id" = x."uid" AND u."status" = 'FREE'
    RETURNING u."id"`;
  if (rows.length !== unitIds.length) throw new CapacityAbort("BERTH_TAKEN");
}
/** ตัวนับของการถือเตียง: held + n (รอบเตียงเท่านั้น) · 0 แถว ⇒ แยกเหตุแบบ holdFailure โดยไม่มีสาขา BERTH_MODE */
async function holdBerthCountersSql(tx: Tx, g: Gate, id: string, n: number, clock: Clock): Promise<Counters> {
  const set = statusAfter(Prisma.sql`("sold" + "held" + ${n})`, Prisma.sql`"sold"`, clock);
  const rows = await counterSql(tx, Prisma.sql`UPDATE "TripDeparture" SET "held" = "held" + ${n}, ${set}
    WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" IN ('OPEN', 'GUARANTEED')
      AND ("cutoffAt" IS NULL OR "cutoffAt" > ${clock.iso}::timestamp) AND "sold" + "held" + "reserved" + ${n} <= "capacity" AND "deckPlanVersionId" IS NOT NULL
    RETURNING ${CNT}`, "SOLD_OUT");
  if (rows.length) return expectRows(rows, "SOLD_OUT");
  const d = await lockDepartureWithPlan(tx, g, id);
  if (!d) throw new CapacityAbort("NOT_FOUND");
  if (!d.deckPlanVersionId) throw new CapacityAbort("VALIDATION", { reason: "NOT_BERTH_MODE" });
  if (d.status === "FULL") throw new CapacityAbort("SOLD_OUT", { publicLeft: 0 });
  if (d.status !== "OPEN" && d.status !== "GUARANTEED") throw new CapacityAbort("SLOT_CLOSED");
  if (d.cutoffAt && d.cutoffAt.getTime() <= clock.now.getTime()) throw new CapacityAbort("CUTOFF_PASSED");
  throw new CapacityAbort("SOLD_OUT", { publicLeft: Math.max(0, publicLeftOf(d)) });
}
/** HELD → SOLD ของ hold · ≠ q ⇒ STATE_CONFLICT incident */
async function convertBerthsSql(tx: Tx, g: Gate, departureId: string, holdId: string, q: number): Promise<void> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    UPDATE "TripUnit" SET "status" = 'SOLD', "version" = "version" + 1, "updatedAt" = now()
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${departureId} AND "holdId" = ${holdId} AND "status" = 'HELD'
    RETURNING "id"`;
  if (rows.length !== q) throw new CapacityAbort("STATE_CONFLICT", { reason: "BERTH_HELD_MISMATCH" }, "BERTH_HELD_MISMATCH");
}
/** HELD → FREE ของหลาย hold (ล้าง holdId และ bookingItemId · B-1 · L1.4a2 ล้างเพศ/ประเภทคนในคำสั่งเดียวกัน) · ≠ Σq ⇒ STATE_CONFLICT incident */
async function releaseBerthsSql(tx: Tx, g: Gate, departureId: string, holdIds: readonly string[], q: number): Promise<void> {
  if (!holdIds.length) return;
  const rows = await tx.$queryRaw<{ id: string }[]>`
    UPDATE "TripUnit" SET "status" = 'FREE', "holdId" = NULL, "bookingItemId" = NULL, "shareSex" = NULL, "paxTypeId" = NULL, "version" = "version" + 1, "updatedAt" = now()
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${departureId} AND "holdId" = ANY(${[...holdIds]}::text[]) AND "status" = 'HELD'
    RETURNING "id"`;
  if (rows.length !== q) throw new CapacityAbort("STATE_CONFLICT", { reason: "BERTH_HELD_MISMATCH" }, "BERTH_HELD_MISMATCH");
}
/** SOLD → FREE ของแถวที่ล็อกแล้ว (คืนหลังขาย · ล้าง holdId/bookingItemId · L1.4a2 ล้างเพศ/ประเภทคน) · ≠ n ⇒ STATE_CONFLICT */
async function returnBerthsSql(tx: Tx, g: Gate, departureId: string, unitIds: readonly string[]): Promise<void> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    UPDATE "TripUnit" SET "status" = 'FREE', "holdId" = NULL, "bookingItemId" = NULL, "shareSex" = NULL, "paxTypeId" = NULL, "version" = "version" + 1, "updatedAt" = now()
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${departureId} AND "id" = ANY(${[...unitIds]}::text[]) AND "status" = 'SOLD'
    RETURNING "id"`;
  if (rows.length !== unitIds.length) throw new CapacityAbort("STATE_CONFLICT", { reason: "BERTH_HELD_MISMATCH" }, "BERTH_HELD_MISMATCH");
}
/**
 * ผูกเตียง SOLD ของ hold กับบรรทัด SEAT ของการจอง (usesCapacity) — เตียงเรียง sortKey,id · บรรทัดเรียง (paxTypeCode, id) ตาม qty ·
 * เตียงเกินจำนวนคน (เตียงเสริม) ⇒ บรรทัดสุดท้าย · ไม่มีบรรทัด ⇒ ไม่ผูก (ผูกตอนแปลงภายหลัง) · ไม่ขอล็อกใหม่ (1c ถือแล้วในการแปลง)
 */
export async function linkBerthItemsTx(tx: Tx, g: Gate, departureId: string, holdId: string, bookingId: string): Promise<number> {
  const units = await tx.$queryRaw<{ id: string; paxTypeId: string | null }[]>`
    SELECT "id", "paxTypeId" FROM "TripUnit" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${departureId} AND "holdId" = ${holdId} AND "status" = 'SOLD'
    ORDER BY "sortKey", "id"`;
  if (!units.length) return 0;
  const items = await tx.$queryRaw<{ id: string; qty: number; paxTypeId: string | null }[]>`
    SELECT i."id", i."qty", i."paxTypeId" FROM "TripBookingItem" i
    LEFT JOIN "TripPaxType" p ON p."id" = i."paxTypeId" AND p."tenantId" = i."tenantId"
    WHERE i."tenantId" = ${g.tenantId} AND i."bookingId" = ${bookingId} AND i."active" AND i."kind" = 'SEAT' AND COALESCE(p."countsCapacity", true)
    ORDER BY p."code" NULLS LAST, i."id"`;
  if (!items.length) return 0;
  // TRIPS L1.4a2 ▸ §4.5: เตียงเสริมที่มี paxTypeId (extraBerthPaxTypeId) ⇒ บรรทัด SEAT ของประเภทนั้นก่อน (กินจำนวนของบรรทัดนั้น) · ที่เหลือ = ลำดับเดิม/บรรทัดสุดท้าย ◂
  const left = new Map(items.map((it) => [it.id, it.qty] as [string, number]));
  const fixed = new Map<string, string>();
  for (const u of units) {
    const it = u.paxTypeId ? items.find((x) => x.paxTypeId === u.paxTypeId) : undefined;
    if (!it) continue;
    fixed.set(u.id, it.id);
    left.set(it.id, Math.max(0, (left.get(it.id) ?? 0) - 1));
  }
  const pool: string[] = [];
  for (const it of items) for (let j = 0; j < (left.get(it.id) ?? 0); j++) pool.push(it.id);
  const itemOf: string[] = units.map((u) => fixed.get(u.id) ?? pool.shift() ?? items[items.length - 1].id);
  const rows = await tx.$queryRaw<{ id: string }[]>`
    UPDATE "TripUnit" AS u SET "bookingItemId" = x."i", "version" = u."version" + 1, "updatedAt" = now()
    FROM unnest(${units.map((u) => u.id)}::text[], ${itemOf}::text[]) AS x("uid", "i")
    WHERE u."id" = x."uid" AND u."tenantId" = ${g.tenantId} AND u."unitId" = ${g.unitId} AND u."holdId" = ${holdId} AND u."status" = 'SOLD'
    RETURNING u."id"`;
  if (rows.length !== units.length) throw new CapacityAbort("STATE_CONFLICT", { reason: "BERTH_HELD_MISMATCH" }, "BERTH_HELD_MISMATCH");
  return rows.length;
}
/** คืนที่ขายแล้วของรอบนับที่นั่ง (ทางคืน/ย้าย) — สำเนา returnSoldSql + ด่านโหมดเตียง · 0 แถว + รอบเตียง ⇒ SLOT_CLOSED BERTH_MODE (ผู้เรียกจับได้) */
async function returnSoldSeatSql(tx: Tx, g: Gate, id: string, n: number, clock: Clock): Promise<Counters> {
  const set = statusAfter(Prisma.sql`("sold" - ${n} + "held")`, Prisma.sql`("sold" - ${n})`, clock);
  const rows = await counterSql(tx, Prisma.sql`UPDATE "TripDeparture" SET "sold" = "sold" - ${n}, ${set}
    WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "sold" >= ${n} AND "deckPlanVersionId" IS NULL
    RETURNING ${CNT}`, "STATE_CONFLICT");
  if (!rows.length && (await isBerthModeTx(tx, g, id))) throw berthModeAbort();
  return expectRows(rows, "STATE_CONFLICT");
}
const sameIds = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && [...a].sort().join("|") === [...b].sort().join("|");
/** TRIPS L1.4a1a ▸ MJ-1: คืนเข้าโควตาของรอบนับที่นั่ง — สำเนา returnSoldToReservedSql + ด่านโหมดเตียง · 0 แถว + รอบเตียง ⇒ VALIDATION BERTH_TO_RESERVED (อ่านเฉพาะทางล้ม) ◂ */
async function returnSoldToReservedSeatSql(tx: Tx, g: Gate, id: string, n: number, clock: Clock): Promise<Counters> {
  const set = statusAfter(Prisma.sql`("sold" - ${n} + "held")`, Prisma.sql`("sold" - ${n})`, clock);
  const rows = await counterSql(tx, Prisma.sql`UPDATE "TripDeparture" SET "sold" = "sold" - ${n}, "reserved" = "reserved" + ${n}, ${set}
    WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "sold" >= ${n} AND "deckPlanVersionId" IS NULL
    RETURNING ${CNT}`, "STATE_CONFLICT");
  if (!rows.length && (await isBerthModeTx(tx, g, id))) throw new CapacityAbort("VALIDATION", { reason: "BERTH_TO_RESERVED" });
  return expectRows(rows, "STATE_CONFLICT");
}
type PlanBerth = { berthId: string; cabinId: string; bedKind: string; sellable: boolean; cabinTypeId: string; sellPerBerth: boolean };
/** เตียงของผังที่รอบชี้ (ไม่ล็อก · ผู้เรียกถือ 1a) เฉพาะเคบินที่แตะ */
async function planBerthsOf(tx: Tx, g: Gate, versionId: string, cabins: readonly string[]): Promise<PlanBerth[]> {
  return tx.$queryRaw<PlanBerth[]>`
    SELECT b."id" AS "berthId", b."cabinId", b."bedKind", b."sellable", c."cabinTypeId", c."sellPerBerth" FROM "VesselBerth" b
    JOIN "VesselCabin" c ON c."id" = b."cabinId" AND c."tenantId" = b."tenantId" AND c."unitId" = b."unitId"
    WHERE b."tenantId" = ${g.tenantId} AND b."unitId" = ${g.unitId} AND b."versionId" = ${versionId} AND b."cabinId" = ANY(${[...cabins]}::text[])`;
}
// ═══════════════════════ TRIPS L1.4a2 ▸ กติกาแชร์เคบิน + จับคู่เพศ (ใบ L1.4 §4.4 · ตัดสินจากแถว 1c ที่ล็อกแล้ว) ◂ ═══════════════════════
export type ShareSex = "M" | "F" | "X";
export type BerthLineMode = "WHOLE" | "BERTH";
/** ข้อมูลแชร์ของคำขอถือเตียง (บรรทัด BERTH/holdInput) — berthSex เป็นข้อมูลส่วนบุคคล: ไม่ลง audit/log/hash · ใช้ตัดสินแล้วเขียนลง TripUnit.shareSex เท่านั้น */
export type BerthShareInput = { mode?: BerthLineMode; berthSex?: readonly { unitId: string; sex: ShareSex }[]; confirmShare?: boolean; extraPaxTypeId?: string };
export type ShareWhy = "UNKNOWN_SEX" | "SHOP_CONFIRM" | "UNSPECIFIED";
type ShareCabin = { cabinId: string; mine: readonly string[]; others: readonly (string | null)[] };
type ShareVerdict = { ok: true; sexOf: Map<string, ShareSex>; confirms: { cabinId: string; why: ShareWhy }[] } | { ok: false; code: SellErrorCode; details: Record<string, unknown> };
/**
 * ตาราง §4.4 (ฟังก์ชันบริสุทธิ์ · ใช้ทั้งใต้ 1c และด่านก่อนเปิดธุรกรรม) — "ผู้อื่น" (others) = เพศของแถว HELD/SOLD ของ hold อื่นในเคบิน (null = ไม่ทราบ)
 * ไม่เก็บเพศ ⇒ sexOf ว่าง · เก็บเฉพาะ SAME_GENDER + สวิตช์เปิด · OC-1: คนแรกของเคบินว่างเป็น X ถือได้โดยไม่ต้อง confirmShare
 */
export function berthShareVerdict(pol: { cabinSharing: CabinSharing; shareBySex: boolean }, cabins: readonly ShareCabin[], s: BerthShareInput): ShareVerdict {
  const no = (code: SellErrorCode, details: Record<string, unknown>): ShareVerdict => ({ ok: false, code, details });
  const mine = new Set(cabins.flatMap((c) => c.mine));
  const sexIn = new Map<string, ShareSex>();
  for (const x of s.berthSex ?? []) {
    if (sexIn.has(x.unitId) || !mine.has(x.unitId)) return no("VALIDATION", { fields: ["berthSex"] });
    sexIn.set(x.unitId, x.sex);
  }
  const busy = cabins.filter((c) => c.others.length > 0);
  if (!(pol.cabinSharing === "SAME_GENDER" && pol.shareBySex)) {
    if (pol.cabinSharing === "SAME_GENDER" && busy.length < cabins.length) return no("SLOT_CLOSED", { reason: "SHARE_NOT_READY" });
    if (sexIn.size) return no("VALIDATION", { reason: "SEX_NOT_NEEDED" });
    const why: ShareWhy | null = pol.cabinSharing === "SAME_GENDER" ? "UNKNOWN_SEX" : pol.cabinSharing === "SHOP_CONFIRM" ? "SHOP_CONFIRM" : null;
    const confirms = why ? busy.map((c) => ({ cabinId: c.cabinId, why })) : [];
    if (confirms.length && !s.confirmShare) return no("SLOT_CLOSED", { reason: "SHARE_NEEDS_SHOP", why: confirms[0].why });
    return { ok: true, sexOf: new Map(), confirms };
  }
  if ([...mine].some((u) => !sexIn.has(u))) return no("VALIDATION", { reason: "SEX_REQUIRED" });
  const sexes = new Set(sexIn.values());
  if (sexes.size !== 1) return no("SLOT_CLOSED", { reason: "SHARE_GENDER" }); // OQ-A5: ต่างเพศในบรรทัดเดียว ⇒ จองทั้งห้อง
  const me = [...sexes][0];
  for (const c of busy) if (me !== "X" && c.others.some((o) => (o === "M" || o === "F") && o !== me)) return no("SLOT_CLOSED", { reason: "SHARE_GENDER" });
  const confirms: { cabinId: string; why: ShareWhy }[] = [];
  for (const c of busy) {
    if (c.others.some((o) => o === null)) confirms.push({ cabinId: c.cabinId, why: "UNKNOWN_SEX" });
    else if (me === "X" || c.others.includes("X")) confirms.push({ cabinId: c.cabinId, why: "UNSPECIFIED" });
  }
  if (confirms.length && !s.confirmShare) return no("SLOT_CLOSED", { reason: "SHARE_NEEDS_SHOP", why: confirms[0].why });
  return { ok: true, sexOf: sexIn, confirms };
}
/** เคบินที่แตะ ⇒ {ของฉัน · เพศของผู้อื่น} จากแถวเตียงของเคบินเหล่านั้น (HELD/SOLD ที่ไม่ใช่เตียงที่ขอ) */
function shareCabinsOf(rows: readonly { id: string; cabinId: string; status: string; shareSex: string | null }[], want: ReadonlySet<string>): ShareCabin[] {
  const by = new Map<string, { mine: string[]; others: (string | null)[] }>();
  for (const r of rows) {
    const c = by.get(r.cabinId) ?? { mine: [], others: [] };
    if (want.has(r.id)) c.mine.push(r.id);
    else if (r.status === "HELD" || r.status === "SOLD") c.others.push(r.shareSex);
    by.set(r.cabinId, c);
  }
  return [...by.entries()].filter(([, c]) => c.mine.length > 0).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([cabinId, c]) => ({ cabinId, ...c }));
}
/**
 * TRIPS L1.4a2 ▸ ด่านแชร์ก่อนเปิดธุรกรรมของตะกร้า (อ่านไม่ล็อก · คำสั่งเดียว · เฉพาะบรรทัด BERTH) — ตัดสินซ้ำใต้ 1c ตอนถือเสมอ
 * ใช้ให้คำขอที่แชร์ไม่ได้ได้เหตุแชร์ก่อนเหตุราคา (ไม่มีการเขียน) · ผ่าน ⇒ null ◂
 */
export async function berthSharePrecheck(db: Tx, g: { tenantId: string; unitId: string }, departureId: string, unitIds: readonly string[], pol: DeparturePolicy, s: BerthShareInput): Promise<Failure | null> {
  const rows = await db.$queryRaw<{ id: string; cabinId: string; status: string; shareSex: string | null }[]>`
    SELECT u."id", u."cabinId", u."status", u."shareSex" FROM "TripUnit" u
    WHERE u."tenantId" = ${g.tenantId} AND u."unitId" = ${g.unitId} AND u."departureId" = ${departureId}
      AND u."cabinId" IN (SELECT x."cabinId" FROM "TripUnit" x WHERE x."tenantId" = ${g.tenantId} AND x."unitId" = ${g.unitId} AND x."departureId" = ${departureId} AND x."id" = ANY(${[...unitIds]}::text[]))`;
  const v = berthShareVerdict(pol, shareCabinsOf(rows, new Set(unitIds)), s);
  return v.ok ? null : sellFail(v.code, v.details);
}
/**
 * ใต้ 1a ของรอบเตียง: 1c ทุกเตียงของเคบินที่แตะ → ตรวจ §2.1 (ของรอบ · FREE) → รูป WHOLE (เหมาเคบิน MJ-6 · เตียงเสริมเลือกเพิ่มได้) / BERTH (L1.4a2 แยกเตียง · เคบิน sellPerBerth)
 * → กติกาแชร์ §4.4 จากแถวที่ล็อก (BERTH) → FREE→HELD (+เพศ/ประเภทคน) → held + n → audit ยืนยันแชร์ (ไม่มีค่าเพศ)
 * mode ไม่ส่ง (placeHold) ⇒ ทุกเคบินที่แตะขอครบเตียงหลัก = WHOLE ไม่งั้น BERTH · `policy` = ค่าตั้งของรอบ (กติกาแชร์) · publicShare = ตรวจส่วนแบ่งสาธารณะ
 * คืน cabinTypeId (เดียว ⇒ id · หลายประเภท ⇒ เรียงคั่นจุลภาค) · ไม่เขียน TripHold (ผู้เรียก INSERT ด้วย holdId เดียวกัน)
 */
async function holdBerthsCoreTx(tx: Tx, g: Gate, c: Ctx, d: BerthDepRow, unitIds: readonly string[], holdId: string, policy: DeparturePolicy, publicShare: boolean, share: BerthShareInput = {}): Promise<{ counters: Counters; cabinTypeId: string | null }> {
  if (!d.deckPlanVersionId) throw new CapacityAbort("VALIDATION", { reason: "NOT_BERTH_MODE" });
  const want = new Set(unitIds);
  const req = await tx.$queryRaw<{ id: string; cabinId: string }[]>`
    SELECT "id", "cabinId" FROM "TripUnit" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${d.id} AND "id" = ANY(${[...unitIds]}::text[])`;
  if (req.length !== want.size) throw new CapacityAbort("NOT_FOUND");
  const cabins = [...new Set(req.map((r) => r.cabinId))].sort();
  const locked = await lockBerthsTx(tx, g, d.id, { cabins }); // 1c
  const mine = locked.filter((u) => want.has(u.id));
  if (mine.length !== want.size) throw new CapacityAbort("BERTH_TAKEN");
  const busy = mine.filter((u) => u.status !== "FREE");
  if (busy.length) throw new CapacityAbort("BERTH_TAKEN", isPublic(c) ? undefined : { unitIds: busy.map((u) => u.id), status: busy.map((u) => u.status) });
  const plan = await planBerthsOf(tx, g, d.deckPlanVersionId, cabins);
  // m-3: แถวเตียงของรอบต้องตรงผังที่รอบชี้ (ทุกเคบินที่แตะมีเตียงในผัง · ทุกแถวที่ล็อกมี berthId ในผัง) — ไม่ตรง ⇒ ปฏิเสธ ไม่ผ่านเงียบ
  const planIds = new Set(plan.map((b) => b.berthId));
  if (cabins.some((cb) => !plan.some((b) => b.cabinId === cb)) || locked.some((u) => !planIds.has(u.berthId))) {
    throw new CapacityAbort("STATE_CONFLICT", { reason: "INTEGRITY" }, "BERTH_PLAN_MISMATCH");
  }
  const unitOfBerth = new Map(locked.map((u) => [u.berthId, u.id] as [string, string]));
  const planOfUnit = new Map(locked.map((u) => [u.id, plan.find((b) => b.berthId === u.berthId)] as [string, PlanBerth | undefined]));
  const isMain = (b: PlanBerth) => b.sellable && b.bedKind !== "EXTRA";
  // TRIPS L1.5a1a ▸ M4 เข็มขัดใต้ 1c (ไม่มีคำสั่งเพิ่ม): ช่องที่เปิดเฉพาะ WHOLE (PUBLIC+WEB) ⇒ เตียงเสริมไม่ได้ ◂
  if (!berthChannelOpen(c.actor.kind, c.channel, "BERTH") && mine.some((u) => planOfUnit.get(u.id)?.bedKind === "EXTRA")) throw new CapacityAbort("SLOT_CLOSED", { reason: "BERTH_CHANNEL_CLOSED" });
  const covers = plan.filter(isMain).every((b) => want.has(unitOfBerth.get(b.berthId) ?? ""));
  const mode: BerthLineMode = share.mode ?? (covers ? "WHOLE" : "BERTH");
  let sexOf = new Map<string, ShareSex>();
  const paxOf = new Map<string, string>();
  let confirms: { cabinId: string; why: ShareWhy }[] = [];
  if (mode === "WHOLE") {
    // TRIPS L1.5a1a r1 ข้อ 4 ▸ ช่องที่เปิดเฉพาะ WHOLE (PUBLIC+WEB): เคบินที่ร้านปิดบางเตียงหลัก ⇒ ไม่ว่าง (ไม่เผยเหตุ · แถวผังเดิม ไม่มีคำสั่งเพิ่ม) ◂
    if (!berthChannelOpen(c.actor.kind, c.channel, "BERTH") && plan.some((b) => b.bedKind !== "EXTRA" && !b.sellable)) throw new CapacityAbort("BERTH_TAKEN");
    for (const b of plan) {
      if (!isMain(b)) continue;
      const u = unitOfBerth.get(b.berthId);
      if (!u || !want.has(u)) throw new CapacityAbort("VALIDATION", { reason: "CABIN_WHOLE_ONLY" });
    }
    if (share.berthSex?.length) throw new CapacityAbort("VALIDATION", { reason: "SEX_NOT_NEEDED" }); // เหมาเคบินไม่เก็บเพศ
    if (share.extraPaxTypeId) {
      // §4.5: เตียงเสริมที่เลือก ⇒ ประเภทคนนั้น (ต้องเป็นประเภทนับที่ของสินค้าของรอบ · ไม่มีเตียงเสริม ⇒ EXTRA_PAX_INVALID)
      const extras = mine.filter((u) => planOfUnit.get(u.id)?.bedKind === "EXTRA").map((u) => u.id);
      const pt = extras.length
        ? await tx.$queryRaw<{ id: string }[]>`
            SELECT "id" FROM "TripPaxType" WHERE "id" = ${share.extraPaxTypeId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "productId" = ${d.productId} AND "countsCapacity" AND "active"`
        : [];
      if (!pt.length) throw new CapacityAbort("VALIDATION", { reason: "EXTRA_PAX_INVALID" });
      for (const u of extras) paxOf.set(u, share.extraPaxTypeId);
    }
  } else {
    // L1.4a2 §4.3: แยกเตียง = เตียงหลักขายได้ของเคบิน sellPerBerth เท่านั้น · เตียงเสริม/เคบินขายทั้งห้อง ⇒ CABIN_WHOLE_ONLY
    if (mine.some((u) => { const b = planOfUnit.get(u.id); return !b || !isMain(b) || !b.sellPerBerth; })) throw new CapacityAbort("VALIDATION", { reason: "CABIN_WHOLE_ONLY" });
    if (share.extraPaxTypeId) throw new CapacityAbort("VALIDATION", { reason: "EXTRA_PAX_INVALID" });
    const v = berthShareVerdict(policy, shareCabinsOf(locked, want), share);
    if (!v.ok) throw new CapacityAbort(v.code, v.details);
    sexOf = v.sexOf;
    confirms = v.confirms;
  }
  if (isPublic(c) && publicShare) await assertPublicShareInTx(tx, g, c, d, unitIds.length, policy, 0);
  await holdBerthsSql(tx, g, d.id, unitIds, holdId, sexOf, paxOf);
  const counters = await holdBerthCountersSql(tx, g, d.id, unitIds.length, c.clock);
  // §4.4: พนักงานยืนยันแชร์ ⇒ audit ต่อเคบิน (ไม่มีค่าเพศ · A2-M3)
  for (const x of confirms) await berthAudit(tx, g, c, "trips.berth.share_confirmed", holdId, { departureId: d.id, cabinId: x.cabinId, holdId, why: x.why });
  const types = [...new Set(plan.filter((b) => cabins.includes(b.cabinId)).map((b) => b.cabinTypeId))].sort();
  return { counters, cabinTypeId: types.length ? types.join(",") : null };
}
/**
 * TRIPS L1.4a2 ▸ คำขอลบข้อมูลผู้เดินทาง (A2-B1 · OQ-A4): ล้างเพศทุกเตียงของการจอง — ธุรกรรมแยกของผู้เรียก (pdpa.ts) หลัง advisory erase:
 * 1a lockDepartureWithPlan → 1c เตียงของ hold ที่ผูกการจอง → UPDATE "shareSex" = NULL (ซ้ำได้ ผลเดียว) · รอบไม่ใช่เตียง ⇒ 0 ◂
 */
export async function clearBookingShareSexInTx(tx: Tx, g: Gate, input: { bookingId: string; departureId: string }): Promise<number> {
  const d = await lockDepartureWithPlan(tx, g, input.departureId); // 1a
  if (!d || !d.deckPlanVersionId) return 0;
  const holds = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "TripHold" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${d.id} AND "bookingId" = ${input.bookingId} ORDER BY "id"`;
  const locked = await lockBerthsTx(tx, g, d.id, { holds: holds.map((h) => h.id) }); // 1c
  const ids = locked.filter((u) => u.shareSex !== null).map((u) => u.id);
  if (!ids.length) return 0;
  return tx.$executeRaw`
    UPDATE "TripUnit" SET "shareSex" = NULL, "updatedAt" = now()
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${d.id} AND "id" = ANY(${ids}::text[]) AND "shareSex" IS NOT NULL`;
}
/**
 * TRIPS L1.4a3 ▸ ข้อเท็จจริงของ "เตียงเดิม" ของการจองที่รับเงินหลังหมดเวลา (ใบ L1.4-current §5.3 · §5.11) — ผู้เรียกถือ 1a ของรอบเตียง (d.deckPlanVersionId ไม่ว่าง) แล้ว
 * reviveable = ชุดครอบทุกเตียงหลักขายได้ (sellable ∧ ไม่ใช่ EXTRA) ของทุกเคบินที่แตะ ∧ ทุกเตียงอยู่ในผังที่รอบชี้ ∧ ประเภทเคบินเดียว (= เหมาเคบิน · สูตรเดียวกับ holdBerthsCoreTx)
 * free = ทุกแถวที่ขอ FREE · lock ⇒ 1c ทุกเตียงของเคบินที่แตะ (lockBerthsTx {cabins} — ห้ามใช้ {holds} ของ hold เก่า) · unitIds ว่าง ⇒ ไม่มีคำสั่ง · ≤ 3 คำสั่ง · ไม่เขียน ◂
 */
export async function berthReviveFactsTx(tx: Tx, g: Gate, d: BerthDepRow, unitIds: readonly string[], opts: { lock: boolean }): Promise<{ reviveable: boolean; free: boolean; cabinTypeId: string | null }> {
  const no = { reviveable: false, free: false, cabinTypeId: null };
  const want = new Set(unitIds);
  if (!unitIds.length || want.size !== unitIds.length || !d.deckPlanVersionId) return no;
  const req = await tx.$queryRaw<{ id: string; cabinId: string; berthId: string; status: string }[]>`
    SELECT "id", "cabinId", "berthId", "status" FROM "TripUnit" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${d.id} AND "id" = ANY(${[...want]}::text[])`;
  if (req.length !== want.size) return no;
  const cabins = [...new Set(req.map((r) => r.cabinId))].sort();
  const rows = opts.lock ? (await lockBerthsTx(tx, g, d.id, { cabins })).filter((u) => want.has(u.id)) : req; // 1c
  const plan = await planBerthsOf(tx, g, d.deckPlanVersionId, cabins);
  const mine = new Set(rows.map((u) => u.berthId));
  const planIds = new Set(plan.map((b) => b.berthId));
  const types = [...new Set(plan.map((b) => b.cabinTypeId))];
  const reviveable = rows.length === want.size && [...mine].every((b) => planIds.has(b)) && plan.filter((b) => b.sellable && b.bedKind !== "EXTRA").every((b) => mine.has(b.berthId)) && types.length === 1;
  return { reviveable, free: rows.length === want.size && rows.every((u) => u.status === "FREE"), cabinTypeId: types.length === 1 ? types[0] : null };
}
async function berthAudit(tx: Tx, g: Gate, c: Ctx, action: string, holdId: string, after: Record<string, unknown>, targetType = "TripHold"): Promise<void> {
  if (c.actor.kind !== "STAFF" && c.actor.kind !== "SYSTEM") return;
  await tx.auditLog.create({
    data: {
      tenantId: g.tenantId,
      unitId: g.unitId,
      actorType: c.actor.kind === "STAFF" ? "USER" : "SYSTEM",
      actorId: c.actor.kind === "STAFF" ? c.actor.userId : null,
      action,
      targetType,
      targetId: holdId,
      after: after as Prisma.InputJsonValue,
      ...(c.actor.kind === "SYSTEM" && c.actor.job === "trips.public.self" ? { actorId: c.actor.job, after: { ...after, by: "PUBLIC" } as Prisma.InputJsonValue } : {}), // m-1: เหมือน audit() ของเส้นลูกค้า W1.3
    },
  });
}

/** D.1(1) ถือที่สาธารณะ: held + n */
async function holdSeatsSql(tx: Tx, g: Gate, id: string, n: number, clock: Clock): Promise<Counters> {
  const set = statusAfter(Prisma.sql`("sold" + "held" + ${n})`, Prisma.sql`"sold"`, clock);
  const rows = await counterSql(tx, Prisma.sql`UPDATE "TripDeparture" SET "held" = "held" + ${n}, ${set}
    WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" IN ('OPEN', 'GUARANTEED')
      AND ("cutoffAt" IS NULL OR "cutoffAt" > ${clock.iso}::timestamp) AND "sold" + "held" + "reserved" + ${n} <= "capacity" AND "deckPlanVersionId" IS NULL
    RETURNING ${CNT}`, "SOLD_OUT");
  if (!rows.length) throw await holdFailure(tx, g, id, clock);
  return expectRows(rows, "SOLD_OUT");
}
/** D.1(2) ครึ่งรอบ: ถือจากโควตา held + n, reserved − n */
async function holdFromReservedSql(tx: Tx, g: Gate, id: string, n: number, clock: Clock): Promise<Counters> {
  const set = statusAfter(Prisma.sql`("sold" + "held" + ${n})`, Prisma.sql`"sold"`, clock);
  const rows = await counterSql(tx, Prisma.sql`UPDATE "TripDeparture" SET "held" = "held" + ${n}, "reserved" = "reserved" - ${n}, ${set}
    WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" IN ('OPEN', 'GUARANTEED') AND "reserved" >= ${n}
      AND ("cutoffAt" IS NULL OR "cutoffAt" > ${clock.iso}::timestamp) AND "deckPlanVersionId" IS NULL
    RETURNING ${CNT}`, "INSUFFICIENT_ALLOTMENT");
  if (!rows.length && (await isBerthModeTx(tx, g, id))) throw berthModeAbort();
  return expectRows(rows, "INSUFFICIENT_ALLOTMENT");
}
/** D.1(3e) ถือ → ขาย: held − q, sold + q (q จากแถว hold ที่ CAS ได้ · 0 แถว = ตัวนับไม่ตรงแถว hold ⇒ incident) */
async function convertSeatsSql(tx: Tx, g: Gate, id: string, q: number, clock: Clock): Promise<Counters> {
  const set = statusAfter(Prisma.sql`("sold" + "held")`, Prisma.sql`("sold" + ${q})`, clock);
  const rows = await counterSql(tx, Prisma.sql`UPDATE "TripDeparture" SET "held" = "held" - ${q}, "sold" = "sold" + ${q}, ${set}
    WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "held" >= ${q}
    RETURNING ${CNT}`, "STATE_CONFLICT");
  return expectRows(rows, "STATE_CONFLICT", { reason: "INTEGRITY" }, "HELD_BELOW_HOLDS");
}
/** D.1(4) ปล่อยที่ถือ (หมดเวลา/ยกเลิก): held − q (q = ผลรวมของแถว hold ที่ CAS ได้จริง · 0 แถว ⇒ incident) */
async function releaseSeatsSql(tx: Tx, g: Gate, id: string, q: number, clock: Clock): Promise<Counters> {
  const set = statusAfter(Prisma.sql`("sold" + "held" - ${q})`, Prisma.sql`"sold"`, clock);
  const rows = await counterSql(tx, Prisma.sql`UPDATE "TripDeparture" SET "held" = "held" - ${q}, ${set}
    WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "held" >= ${q}
    RETURNING ${CNT}`, "STATE_CONFLICT");
  return expectRows(rows, "STATE_CONFLICT", { reason: "INTEGRITY" }, "HELD_BELOW_HOLDS");
}
/** D.1(4) ครึ่งรอบ (โควตายังไม่คืน): held − n, reserved + n */
async function unholdToReservedSql(tx: Tx, g: Gate, id: string, n: number, clock: Clock): Promise<Counters> {
  const set = statusAfter(Prisma.sql`("sold" + "held" - ${n})`, Prisma.sql`"sold"`, clock);
  const rows = await counterSql(tx, Prisma.sql`UPDATE "TripDeparture" SET "held" = "held" - ${n}, "reserved" = "reserved" + ${n}, ${set}
    WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "held" >= ${n}
    RETURNING ${CNT}`, "STATE_CONFLICT");
  return expectRows(rows, "STATE_CONFLICT");
}
/** D.1(5a)/(5c) คืนที่ขายแล้วกลับสาธารณะ: sold − n (ต้นทางของการย้ายด้วย) */
async function returnSoldSql(tx: Tx, g: Gate, id: string, n: number, clock: Clock): Promise<Counters> {
  const set = statusAfter(Prisma.sql`("sold" - ${n} + "held")`, Prisma.sql`("sold" - ${n})`, clock);
  const rows = await counterSql(tx, Prisma.sql`UPDATE "TripDeparture" SET "sold" = "sold" - ${n}, ${set}
    WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "sold" >= ${n}
    RETURNING ${CNT}`, "STATE_CONFLICT");
  return expectRows(rows, "STATE_CONFLICT");
}
/** D.1(5b) ครึ่งรอบ: ที่จากโควตากลับเข้าโควตา sold − n, reserved + n */
async function returnSoldToReservedSql(tx: Tx, g: Gate, id: string, n: number, clock: Clock): Promise<Counters> {
  const set = statusAfter(Prisma.sql`("sold" - ${n} + "held")`, Prisma.sql`("sold" - ${n})`, clock);
  const rows = await counterSql(tx, Prisma.sql`UPDATE "TripDeparture" SET "sold" = "sold" - ${n}, "reserved" = "reserved" + ${n}, ${set}
    WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "sold" >= ${n}
    RETURNING ${CNT}`, "STATE_CONFLICT");
  return expectRows(rows, "STATE_CONFLICT");
}
/** ย้ายเข้า (ปลายทาง): sold + n ใต้เงื่อนไขสถานะ + ความจุ */
async function moveInSql(tx: Tx, g: Gate, id: string, n: number, clock: Clock): Promise<Counters> {
  const set = statusAfter(Prisma.sql`("sold" + ${n} + "held")`, Prisma.sql`("sold" + ${n})`, clock);
  const rows = await counterSql(tx, Prisma.sql`UPDATE "TripDeparture" SET "sold" = "sold" + ${n}, ${set}
    WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" IN ('OPEN', 'GUARANTEED')
      AND "sold" + "held" + "reserved" + ${n} <= "capacity" AND "deckPlanVersionId" IS NULL
    RETURNING ${CNT}`, "SOLD_OUT");
  if (!rows.length && (await isBerthModeTx(tx, g, id))) throw berthModeAbort();
  return expectRows(rows, "SOLD_OUT");
}
/** D.1(7) ครึ่งรอบ: สร้าง/เพิ่มโควตา reserved + q */
async function reserveSeatsSql(tx: Tx, g: Gate, id: string, q: number, clock: Clock): Promise<Counters> {
  const set = statusAfter(Prisma.sql`("sold" + "held")`, Prisma.sql`"sold"`, clock);
  const rows = await counterSql(tx, Prisma.sql`UPDATE "TripDeparture" SET "reserved" = "reserved" + ${q}, ${set}
    WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "sold" + "held" + "reserved" + ${q} <= "capacity" AND "deckPlanVersionId" IS NULL
    RETURNING ${CNT}`, "SOLD_OUT");
  if (!rows.length && (await isBerthModeTx(tx, g, id))) throw berthModeAbort();
  return expectRows(rows, "SOLD_OUT");
}
/** D.1(6) ครึ่งรอบ: คืนโควตา reserved − q (M-1: 0 แถว ⇒ STATE_CONFLICT ไม่ปล่อยผ่าน) */
async function unreserveSeatsSql(tx: Tx, g: Gate, id: string, q: number, clock: Clock): Promise<Counters> {
  const set = statusAfter(Prisma.sql`("sold" + "held")`, Prisma.sql`"sold"`, clock);
  const rows = await counterSql(tx, Prisma.sql`UPDATE "TripDeparture" SET "reserved" = "reserved" - ${q}, ${set}
    WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "reserved" >= ${q}
    RETURNING ${CNT}`, "STATE_CONFLICT");
  return expectRows(rows, "STATE_CONFLICT");
}

// ═══════════════════════ แถว hold ═══════════════════════
export type HoldRow = {
  id: string;
  departureId: string;
  status: string;
  purpose: string;
  channel: string;
  qtyPublic: number;
  qtyAllot: number;
  expiresAt: Date;
  requestHash: string;
  capKeyHash: string;
  bookingId: string | null;
  allotmentId: string | null;
  agentAccountId: string | null;
  /** TRIPS L1.4a1a ▸ เตียงที่ hold ถือ (ว่าง = hold แบบนับที่นั่ง) ◂ */
  unitIds: string[];
};
const HOLD_COLS = Prisma.raw(`"id", "departureId", "status", "purpose", "channel", "qtyPublic", "qtyAllot", "expiresAt", "requestHash", "capKeyHash", "bookingId", "allotmentId", "agentAccountId", "unitIds"`);
export async function readHold(db: Tx, g: Gate, id: string): Promise<HoldRow | null> {
  const rows = await db.$queryRaw<HoldRow[]>`SELECT ${HOLD_COLS} FROM "TripHold" WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
  return rows[0] ?? null;
}
/** ค้นคีย์กันซ้ำในหน่วยเดียวกัน (r2 ข้อ 6) · anyUnit = ทั้งร้าน (ทางเอเจนซี่ · A1.4a2 P3) */
export async function readHoldByKey(db: Tx, g: Gate, key: string, anyUnit = false): Promise<HoldRow | null> {
  const unit = anyUnit ? Prisma.empty : Prisma.sql`AND "unitId" = ${g.unitId}`;
  const rows = await db.$queryRaw<HoldRow[]>`SELECT ${HOLD_COLS} FROM "TripHold" WHERE "tenantId" = ${g.tenantId} ${unit} AND "idempotencyKey" = ${key}`;
  return rows[0] ?? null;
}
/** ผู้กระทำสาธารณะต้องแสดง capKey ของ hold เอง (ความลับของตะกร้า · r2 ข้อ 9) — ไม่ใช่ ⇒ HOLD_NOT_FOUND (ไม่บอกว่ามีอยู่) */
function assertHoldOwner(c: Ctx, h: HoldRow, capKey: string | undefined): void {
  if (!isPublic(c)) return;
  if (h.agentAccountId !== null) throw new CapacityAbort("HOLD_NOT_FOUND"); // A1.4a2 P1: hold ของเอเจนซี่ปิดสำหรับสาธารณะโดยชนิด (ไม่พึ่งความลับของ id)
  if (!capKey || holdCapKeyHash(capKey) !== h.capKeyHash) throw new CapacityAbort("HOLD_NOT_FOUND");
}

type NewHold = {
  id: string;
  departureId: string;
  channel: SellChannel;
  qty: number;
  purpose: HoldPurpose;
  capKeyHash: string;
  requestHash: string;
  idempotencyKey: string;
  expiresAt: Date;
  bookingId: string | null;
  basketId: string | null;
  /** A1.4a2: hold ของผู้กระทำ AGENT (qty = ส่วนสาธารณะ · I7) */
  agent?: { agentAccountId: string; allotmentId: string | null; qtyAllot: number };
  /** TRIPS L1.4a1a ▸ เตียงที่ถือ (ทางเตียง) ◂ */
  unitIds?: readonly string[];
};
/** INSERT hold (ชั้น 2a) · ชนคีย์กันซ้ำ ⇒ false (ผู้เรียกตัดสิน) */
async function insertHoldRow(tx: Tx, g: Gate, h: NewHold): Promise<boolean> {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    INSERT INTO "TripHold" ("id", "tenantId", "unitId", "departureId", "basketId", "bookingId", "channel", "qtyPublic", "qtyAllot", "agentAccountId", "allotmentId", "unitIds", "purpose",
      "capKeyHash", "requestHash", "idempotencyKey", "status", "expiresAt", "createdAt", "updatedAt")
    VALUES (${h.id}, ${g.tenantId}, ${g.unitId}, ${h.departureId}, ${h.basketId}, ${h.bookingId}, ${h.channel}, ${h.qty}, ${h.agent?.qtyAllot ?? 0},
      ${h.agent?.agentAccountId ?? null}, ${h.agent?.allotmentId ?? null}, ${[...(h.unitIds ?? [])]}::text[], ${h.purpose},
      ${h.capKeyHash}, ${h.requestHash}, ${h.idempotencyKey}, 'ACTIVE', ${h.expiresAt.toISOString()}::timestamp, clock_timestamp(), clock_timestamp())
    ON CONFLICT ("tenantId", "idempotencyKey") DO NOTHING
    RETURNING "id"`;
  return rows.length === 1;
}

// ═══════════════════════ outbox · audit ═══════════════════════
type Evt = { type: string; key: string; payload: Record<string, unknown> };
async function emit(tx: Tx, g: Gate, evts: readonly Evt[]) {
  if (!evts.length) return;
  await emitOutboxMany(
    tx,
    evts.map((e) => ({ tenantId: g.tenantId, unitId: g.unitId, type: e.type, idempotencyKey: `${e.type}:${e.key}`, payload: e.payload })),
  );
}
const holdEvt = (type: "trips.hold.created" | "trips.hold.expired", h: { id: string; departureId: string; qty: number; channel: string; agentAccountId?: string | null }): Evt => ({
  type,
  key: h.id,
  payload: { holdId: h.id, departureId: h.departureId, qty: h.qty, channel: h.channel, ...(h.agentAccountId ? { agentAccountId: h.agentAccountId } : {}) }, // A1.4a2 §5.8
});
/** audit ใน tx เดียวกับการเขียน (ไม่มีข้อมูลบุคคล) · ผู้กระทำ PUBLIC ไม่ลง audit (ไม่มีตัวตน · event พอ) */
export async function audit(tx: Tx, g: Gate, c: Ctx, action: string, targetType: string, targetId: string, after: Record<string, string | number | boolean | null>) {
  if (c.actor.kind !== "STAFF" && c.actor.kind !== "SYSTEM") return;
  await tx.auditLog.create({
    data: {
      tenantId: g.tenantId,
      unitId: g.unitId,
      actorType: c.actor.kind === "STAFF" ? "USER" : "SYSTEM",
      actorId: c.actor.kind === "STAFF" ? c.actor.userId : null,
      action,
      targetType,
      targetId,
      after: { ...after },
      ...(c.actor.kind === "SYSTEM" && c.actor.job === "trips.public.self" ? { actorId: c.actor.job, after: { ...after, by: "PUBLIC" } } : {}), // TRIPS W1.3 ▸ L5 · K3 เส้นลูกค้า ◂
    },
  });
}

// ═══════════════════════ เพดานถือ §D.6 (ชั้น 0) ═══════════════════════
async function lockCap(tx: Tx, capKeyHash: string): Promise<void> {
  await tx.$queryRaw`SELECT 1 AS "locked" FROM pg_advisory_xact_lock(hashtext('trips-holdcap:' || ${capKeyHash}))`;
}
/** ไม่รอ: ใช้ในเฟส 1 (หลังชั้น 0 ของตะกร้า) — ล็อกที่ tx นี้ถืออยู่แล้วได้ทันที (advisory ซ้อนได้) · คนอื่นถือ ⇒ false (ไม่เกิดวงรอ) */
async function tryLockCap(tx: Tx, capKeyHash: string): Promise<boolean> {
  const rows = await tx.$queryRaw<{ ok: boolean }[]>`SELECT pg_try_advisory_xact_lock(hashtext('trips-holdcap:' || ${capKeyHash})) AS "ok"`;
  return rows[0]?.ok === true;
}
/**
 * นับเพดานของ capKey ทั้งร้าน (ไม่แยกหน่วย · r2 ข้อ 6: ตะกร้า/ผู้ติดต่อข้ามหน่วยในร้านเดียวกันได้ ⇒ เพดานเป็นของผู้ซื้อ ไม่ใช่ของหน่วย)
 * นับเฉพาะ ACTIVE ที่ยังไม่หมดเวลา (expiresAt > $now)
 */
async function countCap(tx: Tx, tenantId: string, capKeyHash: string, clock: Clock): Promise<{ holds: number; seats: number }> {
  const rows = await tx.$queryRaw<{ holds: number; seats: number }[]>`
    SELECT count(*)::int AS "holds", COALESCE(sum("qtyPublic" + "qtyAllot"), 0)::int AS "seats" FROM "TripHold"
    WHERE "tenantId" = ${tenantId} AND "capKeyHash" = ${capKeyHash} AND "status" = 'ACTIVE' AND "expiresAt" > ${clock.iso}::timestamp`;
  return rows[0] ?? { holds: 0, seats: 0 };
}

// ═══════════════════════ สินค้า (r2 ข้อ 4) ═══════════════════════
/** TRIPS S1.1c ▸ m2: เหตุ SUPPLIER_NOT_WIRED บอกเฉพาะพนักงาน (จอร้านแปลเป็นข้อความได้) — สาธารณะ/เอเจนซี่/งานระบบ ⇒ ไม่มี details (รูปคำตอบเดิม) ◂ */
export const supplierGateDetails = (c: { actor: { kind: string } }, code: string): { reason: string } | undefined => (c.actor.kind === "STAFF" && code === "SUPPLIER_NOT_WIRED" ? { reason: code } : undefined);
/** A1.4a2 P4: เอเจนซี่ใช้กติกาสินค้าเดียวกับ PUBLIC (เห็น/ถือได้เฉพาะสินค้าที่เปิดขาย) */
const publicRule = (c: Ctx) => isPublic(c) || c.actor.kind === "AGENT";
/**
 * สินค้า FOR SHARE (หลังชั้น 0 ก่อน 1a) · สาธารณะ: เฉพาะสินค้า ACTIVE + ตัวเลือกเปิด (อื่น ⇒ NOT_FOUND ข้อความเดียวกับไม่มีจริง)
 * พนักงาน/ระบบ: DRAFT ได้ · ARCHIVED/ตัวเลือกปิด ⇒ SLOT_CLOSED (ไม่มีใครถือบนสินค้า ARCHIVED ได้)
 */
async function productGateInTx(tx: Tx, g: Gate, c: Ctx, d: { productId: string; optionId: string | null }, supplierSale = false): Promise<{ supplier: boolean }> {
  try {
    const p = await assertProductSellableInTx(tx, { tenantId: g.tenantId, unitId: g.unitId, productId: d.productId, optionId: d.optionId }, { forSale: true, supplierSale }); // S1.1a1 ทางถือที่ · S1.2a2a ธงเฉพาะเส้นตะกร้า
    if (publicRule(c) && p.status !== "ACTIVE") throw new CapacityAbort("NOT_FOUND");
    return { supplier: p.sourceKind === "SUPPLIER" };
  } catch (e) {
    if (e instanceof TripProductNotSellableError) throw new CapacityAbort(publicRule(c) || e.code === "NOT_FOUND" ? "NOT_FOUND" : "SLOT_CLOSED", supplierGateDetails(c, e.code));
    throw e;
  }
}

// ═══════════════════════ เฟส 1 ของการถือ (placeHold + reserveInTx · r2 ข้อ 3: ฟังก์ชันเดียว) ═══════════════════════
type Phase1 = {
  departureId: string;
  qty: number;
  policy: DeparturePolicy;
  /** เพดาน: BLOCK = placeHold (ชั้น 0 ตามลำดับ) · TRY = reserveInTx (ชั้น 0 ทำโดยตะกร้าแล้ว — ห้ามรอหลัง 1a) */
  cap?: { hash: string; limit: number; lock: "BLOCK" | "TRY" };
  /** ตรวจคีย์ซ้ำหลังได้ล็อก (คำขอซ้อน) — คืนแถวเดิม ⇒ หยุด ไม่แตะตัวนับ */
  dupCheck?: () => Promise<HoldRow | null>;
  /** T0.4d D4: ที่นั่งของตะกร้าเดียวกันบนรอบนี้ที่ก้อนก่อนหน้าใน tx นี้กันไว้แล้ว (ยังไม่มีแถว hold) — นับเข้าเพดาน PUBLIC */
  prior?: number;
  /** TRIPS S1.2a2a ▸ ผลตัดสินธงขายสินค้าผู้ให้บริการ (เส้นตะกร้าเท่านั้น) ◂ */
  supplierSale?: boolean;
};
/**
 * ชั้น 0 (BLOCK) → สินค้า FOR SHARE → [TRY ชั้น 0] → นับเพดาน → 1a ล็อกรอบ → ตรวจปิดรับ/หยุดขาย/สถานะของ ctx.channel + ที่ว่าง → D.1(1)
 */
async function phase1HoldInTx(tx: Tx, g: Gate, c: Ctx, a: Phase1): Promise<{ dep: DepRow; counters: Counters } | { dup: HoldRow }> {
  if (a.cap?.lock === "BLOCK") await lockCap(tx, a.cap.hash);
  if (a.dupCheck) {
    const dup = await a.dupCheck();
    if (dup) return { dup };
  }
  const d0 = await readDepartureTx(tx, g, a.departureId);
  if (!d0) throw new CapacityAbort("NOT_FOUND");
  const { supplier } = await productGateInTx(tx, g, c, d0, a.supplierSale === true);
  if (a.cap) {
    if (a.cap.lock === "TRY" && !(await tryLockCap(tx, a.cap.hash))) throw new CapacityAbort("BUSY");
    const n = await countCap(tx, g.tenantId, a.cap.hash, c.clock);
    if (n.holds + 1 > a.cap.limit) throw new CapacityAbort("HOLD_LIMIT", { limit: a.cap.limit });
  }
  const d = await lockDeparture(tx, g, a.departureId); // 1a
  if (!d) throw new CapacityAbort("NOT_FOUND");
  if (a.dupCheck) {
    const dup = await a.dupCheck();
    if (dup) return { dup };
  }
  const b = blockOf(d, a.policy, g.tz, c.channel, c.clock.now, false);
  if (b) throw blockAbort(d, b);
  // TRIPS S1.2a2a ▸ สินค้าผู้ให้บริการ: เวลาเหลือไม่พอให้ถามผู้ให้บริการ ⇒ ปฏิเสธตั้งแต่ถือ (ตรวจซ้ำตอนยืนยัน) ◂
  if (supplier && !supplierWindowFor(a.policy.durations, { public: isPublic(c), now: c.clock.now, startsAt: new Date(d.startsAt) })) throw new CapacityAbort("CUTOFF_PASSED", { reason: "SUPPLIER_TOO_LATE" });
  if (publicLeftOf(d) < a.qty) throw await soldOutOrBerth(tx, g, d); // L1.3a1 M5
  if (isPublic(c)) await assertPublicShareInTx(tx, g, c, d, a.qty, a.policy, a.prior ?? 0, supplier);
  return { dep: d, counters: await holdSeatsSql(tx, g, d.id, a.qty, c.clock) };
}

/**
 * T0.4c เพดานที่ถือไม่จ่ายของผู้กระทำ PUBLIC ต่อรอบ (X31) — เรียกใต้ล็อก 1a ของรอบนี้เท่านั้น (SELECT ไม่ล็อก · ทุกเส้นทางที่ INSERT hold PUBLIC
 * ของรอบถือล็อกแถวรอบอยู่ ⇒ นับ+เพิ่มเป็นลำดับเดียว) · hold ที่นับ: ACTIVE · expiresAt > ctx.now · ผู้กระทำ PUBLIC (คำนำหน้าคีย์กันซ้ำ · T0.4d D3) · PAYMENT|SHOP_CONFIRM
 * เพดาน = ceil(ความจุ × % / 100) · ยังไม่มีที่ถือที่นับ ⇒ ถือได้แม้เกิน (ตะกร้าแรก · Q1) · เกิน ⇒ HOLD_LIMIT reason PUBLIC_UNPAID_SHARE + retryAfterSec (ไม่บอกจำนวน)
 * TRIPS S1.2a2a ▸ นับที่ถือรอผู้ให้บริการ (SUPPLIER_REQUEST) ด้วย · สินค้าผู้ให้บริการ (`supplier`): ไม่มีข้อยกเว้นตะกร้าแรก (NQ1 — ที่ถืออยู่ได้เป็นวัน คนเดียวปิดทั้งรอบไม่ได้)
 *   และไม่บอก retryAfterSec (Q3) ◂
 */
async function assertPublicShareInTx(tx: Tx, g: Gate, c: Ctx, d: DepRow, qty: number, pol: DeparturePolicy, prior: number, supplier = false): Promise<void> {
  const rows = await tx.$queryRaw<{ seats: number; first: Date | null }[]>`
    SELECT COALESCE(sum("qtyPublic" + "qtyAllot"), 0)::int AS "seats", min("expiresAt") AS "first" FROM "TripHold"
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${d.id} AND "status" = 'ACTIVE' AND "expiresAt" > ${c.clock.iso}::timestamp
      AND left("idempotencyKey", ${PUBLIC_IDEM_PREFIX.length}) = ${PUBLIC_IDEM_PREFIX} AND "purpose" IN ('PAYMENT', 'SHOP_CONFIRM', 'SUPPLIER_REQUEST')`;
  const seats = rows[0]?.seats ?? 0;
  const first = rows[0]?.first ?? null;
  // ตะกร้าแรก = ยังไม่มีแถวที่นับ (ไม่รวมก้อนของตะกร้านี้เอง · ข้อยกเว้นเดิม) · มีแล้ว ⇒ นับก้อนก่อนหน้าของตะกร้านี้ด้วย (D4)
  if ((seats === 0 && !supplier) || seats + prior + qty <= Math.ceil(((d.capacity - d.reserved) * pol.unpaidHoldMaxPct) / 100)) return; // TRIPS A1.4a1 ▸ ฐาน = ความจุ − โควตา (Q-12) ◂
  if (supplier) throw new CapacityAbort("HOLD_LIMIT", { reason: "PUBLIC_UNPAID_SHARE" });
  // มติผู้คุม (PH-8): ไม่บอกลูกค้าให้รอนานกว่าเวลาถือรอชำระของร้าน (T5) — ที่ถือแบบรอร้านยืนยัน (X2) อายุเป็นชั่วโมง ไม่ใช่เวลาที่ควรกลับมาลอง
  const untilFirst = Math.max(1, Math.ceil(((first ? new Date(first).getTime() : c.clock.now.getTime()) - c.clock.now.getTime()) / 1000));
  const retryAfterSec = pol.durations.holdMinutes ? Math.min(untilFirst, pol.durations.holdMinutes * 60) : untilFirst;
  throw new CapacityAbort("HOLD_LIMIT", { reason: "PUBLIC_UNPAID_SHARE", retryAfterSec });
}

/**
 * T0.4c จุดตรวจ 1a′ ของการยืนยัน (ต้น finalizeCoreInTx): รอบของทุกบรรทัดยังขายได้สำหรับ ctx.channel ในธุรกรรมเดียวกับล็อกรอบ —
 * lockDeparture เรียง id (แถวที่ tx นี้ถืออยู่แล้ว = ไม่รอ) · blockOf(fullIsOpen) — FULL ขายได้ (ที่ของเราอยู่ใน held แล้ว) · ค่าตั้งจาก policies ที่โหลดก่อน tx
 * STATUS/STOP_SELL ⇒ SLOT_CLOSED · STARTED/CUTOFF ⇒ CUTOFF_PASSED (ตาราง blockAbort) · ไม่ส่งออกทาง index.ts
 * TRIPS S1.2a2b ▸ คืนเวลาออกจริงของแต่ละรอบใต้ล็อก (ผู้เรียกเทียบกับ snapshot ของบรรทัดผู้ให้บริการ · ไม่มีคำสั่งเพิ่ม) ◂
 */
export async function assertDeparturesSellableInTx(tx: Tx, c: Ctx, policies: CapacityPolicies, departureIds: readonly string[]): Promise<Map<string, Date>> {
  const g = await gateOfTx(tx, c);
  if (!g) throw new CapacityAbort("NOT_FOUND");
  const startsAt = new Map<string, Date>();
  for (const id of [...new Set(departureIds)].sort()) {
    const d = await lockDeparture(tx, g, id);
    if (!d) throw new CapacityAbort("NOT_FOUND");
    const b = blockOf(d, requirePolicy(policies, g, id), g.tz, c.channel, c.clock.now, true);
    if (b) throw blockAbort(d, b);
    startsAt.set(id, new Date(d.startsAt));
  }
  return startsAt;
}

// ═══════════════════════ เฟส 2a: แถว hold (ส่งออกให้ T0.6 · r2 ข้อ 3 / m12) ═══════════════════════
const PURPOSES_BY_ACTOR: Record<SellActor["kind"], readonly HoldPurpose[]> = {
  PUBLIC: ["PAYMENT"],
  STAFF: ["PAYMENT", "SHOP_CONFIRM"],
  SYSTEM: ["SUPPLIER_REQUEST"],
  AGENT: ["AGENT_HOLD", "AGENT_REQUEST"], // A1.4a2 §1.5 (ไม่มี PAYMENT ของเอเจนซี่ = A1.5) · ใช้ผ่าน agentHoldInTx เท่านั้น
};
const BASKET_CAP = /^basket:([A-Za-z0-9_-]{8,128})$/;
export const holdInput = z.strictObject({
  departureId: ID,
  qty: QTY,
  idempotencyKey: IDEM_KEY,
  purpose: z.enum(HOLD_PURPOSES).optional(),
  capKey: CAP_KEY.optional(),
  bookingId: ID.optional(),
  basketId: ID.optional(),
  unitIds: z.array(ID).min(1).max(QTY_MAX).optional(), // TRIPS L1.4a1a ▸ มี ⇒ ทางเตียง (เหมาเคบิน) · ไม่มี ⇒ ทางนับที่นั่งเดิมทุกบิต ◂
  // TRIPS L1.4a2 ▸ แยกเตียง/แชร์ (§4.3): เพศต่อเตียง (ไม่เข้าแฮช) · พนักงานยืนยันแชร์ · ประเภทคนของเตียงเสริม — ใช้ได้เฉพาะทางเตียง ◂
  berthSex: z.array(z.strictObject({ unitId: ID, sex: z.enum(["M", "F", "X"]) })).min(1).max(QTY_MAX).optional(),
  confirmShare: z.literal(true).optional(),
  extraBerthPaxTypeId: ID.optional(),
});
export type HoldInput = z.infer<typeof holdInput>;
/** ข้อมูลแถว hold ที่ตรวจแล้ว (purpose ตามผู้กระทำ · capKey · คีย์กันซ้ำ · แฮชคำขอ · เวลาหมดจากค่าตั้งของรอบ — แหล่งเดียว M-3) */
export type HoldPlan = { purpose: HoldPurpose; capKeyHash: string; counted: boolean; idemKey: string; requestHash: string; expiresAt: Date; bookingId: string | null; basketId: string | null };
/** ตรวจรูปคำขอถือที่ไม่ต้องใช้ค่าตั้ง (ก่อน rate limit · ไม่กินโควตา) — purpose ตามผู้กระทำ · capKey ของตะกร้า · ref ที่ไม่เชื่อ */
export function holdShapeError(c: Ctx, v: HoldInput, opts: { trustRefs: boolean }): Failure | null {
  const purpose: HoldPurpose = v.purpose ?? "PAYMENT";
  const kind = c.actor.kind;
  if (kind === "AGENT") return sellFail("FORBIDDEN", { reason: "AGENCY_NOT_ENABLED" });
  // TRIPS L1.4a2 ▸ ทางเตียงเปิดเฉพาะ STAFF + COUNTER (มติรอบ 3 ข้อ 5) — ด่านช่องทางก่อนด่านรูปคำขออื่น (แบบด่านราคา: ช่องทางก่อนตัวแก้เตียง) · ไม่มีคำสั่ง ◂
  // TRIPS L1.5a1a ▸ ทางตะกร้า (trustRefs · insertHoldInTx หลัง holdBerthsForBasketInTx ตัดสินเหมาเคบินแล้ว) = WHOLE · placeHold ตรง (mode ยังไม่รู้ก่อนล็อก) = BERTH ⇒ PUBLIC คงปิด ◂
  if (v.unitIds && !berthChannelOpen(kind, c.channel, opts.trustRefs ? "WHOLE" : "BERTH")) return sellFail("SLOT_CLOSED", { reason: "BERTH_CHANNEL_CLOSED" });
  if (!PURPOSES_BY_ACTOR[kind].includes(purpose)) return sellFail("VALIDATION", { fields: ["purpose"] });
  if (!v.unitIds && (v.berthSex || v.confirmShare || v.extraBerthPaxTypeId)) return sellFail("VALIDATION", { fields: ["berthSex", "confirmShare", "extraBerthPaxTypeId"].filter((k) => (v as Record<string, unknown>)[k] !== undefined) }); // L1.4a2
  if (v.unitIds) {
    if (new Set(v.unitIds).size !== v.unitIds.length) return sellFail("VALIDATION", { reason: "BERTH_DUPLICATE_ID" });
    if (v.qty !== v.unitIds.length) return sellFail("VALIDATION", { reason: "BERTH_QTY_MISMATCH" });
  }
  if (kind === "PUBLIC") {
    if (!BASKET_CAP.test(v.capKey ?? "")) return sellFail("VALIDATION", { fields: ["capKey"] });
    // r2 ข้อ 9: bookingId/basketId จากผู้เรียกสาธารณะไม่เชื่อ (ตัวกวาดจะไปหมดอายุการจองที่อ้าง) · ตะกร้าของระบบ (T0.6) ส่งผ่าน insertHoldInTx (trustRefs)
    if (!opts.trustRefs && (v.bookingId !== undefined || v.basketId !== undefined)) return sellFail("VALIDATION", { fields: ["bookingId", "basketId"] });
  }
  return null;
}
export function planHold(g: Gate, c: Ctx, v: HoldInput, policy: DeparturePolicy, opts: { trustRefs: boolean }): HoldPlan | Failure {
  const shape = holdShapeError(c, v, opts);
  if (shape) return shape;
  const purpose: HoldPurpose = v.purpose ?? "PAYMENT";
  const basketHash = c.actor.kind === "PUBLIC" ? BASKET_CAP.exec(v.capKey ?? "")?.[1] : undefined;
  const expiresAt = holdExpiresAt(purpose, policy.durations, c.clock.now);
  if (!expiresAt) return sellFail("VALIDATION", { fields: ["purpose"] });
  const capKey = c.actor.kind === "PUBLIC" ? (v.capKey ?? "") : ownCapKeyOf(c.actor);
  const bookingId = v.bookingId ?? null;
  const basketId = v.basketId ?? null;
  return {
    purpose,
    capKeyHash: holdCapKeyHash(capKey),
    counted: c.actor.kind === "PUBLIC",
    idemKey: storedIdemKey(g, c.actor, v.idempotencyKey, basketHash),
    requestHash: holdRequestHash({ departureId: v.departureId, qty: v.qty, purpose, bookingId, basketId, ...(v.unitIds ? { unitIds: [...v.unitIds].sort() } : {}),
      ...(v.confirmShare ? { confirmShare: true } : {}), ...(v.extraBerthPaxTypeId ? { extraBerthPaxTypeId: v.extraBerthPaxTypeId } : {}) }), // L1.4a1a: unitIds เฉพาะเมื่อมี (MJ-3(6)) · L1.4a2: berthSex ไม่เข้าแฮช (A2-M2 · OQ-A3)
    expiresAt,
    bookingId,
    basketId,
  };
}
export type PlaceHoldValue = { holdId: string; departureId: string; qty: number; purpose: string; status: string; expiresAt: string; publicLeft: number; duplicated: boolean };
/** INSERT hold + event + audit (2a · 2h) — คีย์ชน ⇒ CapacityAbort IDEMPOTENCY_CONFLICT (details.holdId · sameRequest) ⇒ ผู้เรียก rollback ตัวนับเฟส 1 */
/** TRIPS L1.4a1b ▸ hold เตียงที่ผูกเตียงไว้แล้วใน tx นี้ (id สร้างก่อน) + ข้อมูลใบเสนอของบรรทัดสำหรับ audit (A1B-M2 · ไม่มีข้อมูลบุคคล) ◂ */
export type HoldPre = { holdId: string; unitIds: readonly string[]; cabinTypeId?: string | null; pax?: readonly (readonly [string, number])[]; payableSatang?: number };
async function writeHoldTx(tx: Tx, g: Gate, c: Ctx, departureId: string, qty: number, plan: HoldPlan, pre?: HoldPre): Promise<string> {
  const holdId = pre?.holdId ?? newId("th_"); // L1.4a1a: REHOLD ใช้ id ที่ holdBerthsForBasketInTx ผูกเตียงไว้แล้ว
  const ok = await insertHoldRow(tx, g, {
    id: holdId,
    departureId,
    channel: c.channel,
    qty,
    purpose: plan.purpose,
    capKeyHash: plan.capKeyHash,
    requestHash: plan.requestHash,
    idempotencyKey: plan.idemKey,
    expiresAt: plan.expiresAt,
    bookingId: plan.bookingId,
    basketId: plan.basketId,
    ...(pre ? { unitIds: pre.unitIds } : {}),
  });
  if (!ok) {
    const h = await readHoldByKey(tx, g, plan.idemKey);
    throw new CapacityAbort("IDEMPOTENCY_CONFLICT", { holdId: h?.id ?? null, sameRequest: h?.requestHash === plan.requestHash });
  }
  await emit(tx, g, [holdEvt("trips.hold.created", { id: holdId, departureId, qty, channel: c.channel })]);
  if (pre) {
    await berthAudit(tx, g, c, "trips.hold.place", holdId, {
      departureId, qty, purpose: plan.purpose, unitIds: [...pre.unitIds], cabinTypeId: pre.cabinTypeId ?? null, // m-2
      ...(pre.pax ? { pax: pre.pax.map(([id, n]) => [id, n]) } : {}), ...(pre.payableSatang !== undefined ? { payableSatang: pre.payableSatang } : {}), // L1.4a1b A1B-M2 M3: ยอดตอนถือ (ไม่มีชื่อ/เบอร์)
    });
  }
  else await audit(tx, g, c, "trips.hold.place", "TripHold", holdId, { departureId, qty, purpose: plan.purpose });
  return holdId;
}

/** placeHold ทั้งก้อนในธุรกรรมของตัวห่อ (capacity-service) — คืน dup เมื่อคำขอซ้อน */
export async function placeHoldTx(tx: Tx, g: Gate, c: Ctx, v: HoldInput, policy: DeparturePolicy, holdCap: number, plan: HoldPlan): Promise<{ dup: HoldRow } | { value: PlaceHoldValue }> {
  if (v.unitIds) return placeBerthHoldTx(tx, g, c, v, v.unitIds, policy, holdCap, plan); // TRIPS L1.4a1a ▸ ทางเตียง (ไม่ผ่าน phase1HoldInTx) ◂
  const r = await phase1HoldInTx(tx, g, c, {
    departureId: v.departureId,
    qty: v.qty,
    policy,
    cap: plan.counted ? { hash: plan.capKeyHash, limit: holdCap, lock: "BLOCK" } : undefined,
    dupCheck: () => readHoldByKey(tx, g, plan.idemKey),
  });
  if ("dup" in r) return r;
  const holdId = await writeHoldTx(tx, g, c, r.dep.id, v.qty, plan);
  return {
    value: { holdId, departureId: r.dep.id, qty: v.qty, purpose: plan.purpose, status: "ACTIVE", expiresAt: plan.expiresAt.toISOString(), publicLeft: publicLeftOf(r.counters), duplicated: false },
  };
}

/**
 * TRIPS L1.4a1a ▸ ถือเตียง (§2.3 แถว "ถือเตียง"): 0 เพดาน → สินค้า SHARE → [นับเพดาน] → 1a (รอบ+ผัง) → blockOf → 1c ทุกเตียงของเคบิน →
 * ตรวจ §2.1 → [ส่วนแบ่งสาธารณะ] → FREE→HELD → held + n → 2a INSERT hold (id สร้างก่อน · unitIds) → audit (unitIds · cabinTypeId) → event ◂
 */
async function placeBerthHoldTx(tx: Tx, g: Gate, c: Ctx, v: HoldInput, unitIds: readonly string[], policy: DeparturePolicy, holdCap: number, plan: HoldPlan): Promise<{ dup: HoldRow } | { value: PlaceHoldValue }> {
  assertBerthChannel(c, "BERTH"); // TRIPS L1.4a1b ▸ a1b-m2: a1a เปิด PUBLIC ไว้ ⇒ ปิด (ไม่มีคำสั่ง) ◂ · L1.5a1a: placeHold ตรงของ PUBLIC คงปิด (MU-11)
  if (plan.counted) await lockCap(tx, plan.capKeyHash);
  const dup0 = await readHoldByKey(tx, g, plan.idemKey);
  if (dup0) return { dup: dup0 };
  const d0 = await readDepartureTx(tx, g, v.departureId);
  if (!d0) throw new CapacityAbort("NOT_FOUND");
  await productGateInTx(tx, g, c, d0);
  if (plan.counted) {
    const n = await countCap(tx, g.tenantId, plan.capKeyHash, c.clock);
    if (n.holds + 1 > holdCap) throw new CapacityAbort("HOLD_LIMIT", { limit: holdCap });
  }
  const d = await lockDepartureWithPlan(tx, g, v.departureId); // 1a
  if (!d) throw new CapacityAbort("NOT_FOUND");
  const dup1 = await readHoldByKey(tx, g, plan.idemKey);
  if (dup1) return { dup: dup1 };
  if (!d.deckPlanVersionId) throw new CapacityAbort("VALIDATION", { reason: "NOT_BERTH_MODE" });
  const b = blockOf(d, policy, g.tz, c.channel, c.clock.now, false);
  if (b) throw blockAbort(d, b);
  const holdId = newId("th_");
  const r = await holdBerthsCoreTx(tx, g, c, d, unitIds, holdId, policy, true, { ...(v.berthSex ? { berthSex: v.berthSex } : {}), ...(v.confirmShare ? { confirmShare: true } : {}), ...(v.extraBerthPaxTypeId ? { extraPaxTypeId: v.extraBerthPaxTypeId } : {}) });
  const ids = [...unitIds];
  const ok = await insertHoldRow(tx, g, {
    id: holdId, departureId: d.id, channel: c.channel, qty: ids.length, purpose: plan.purpose, capKeyHash: plan.capKeyHash, requestHash: plan.requestHash,
    idempotencyKey: plan.idemKey, expiresAt: plan.expiresAt, bookingId: plan.bookingId, basketId: plan.basketId, unitIds: ids,
  });
  if (!ok) {
    const h = await readHoldByKey(tx, g, plan.idemKey);
    throw new CapacityAbort("IDEMPOTENCY_CONFLICT", { holdId: h?.id ?? null, sameRequest: h?.requestHash === plan.requestHash });
  }
  await emit(tx, g, [holdEvt("trips.hold.created", { id: holdId, departureId: d.id, qty: ids.length, channel: c.channel })]);
  await berthAudit(tx, g, c, "trips.hold.place", holdId, { departureId: d.id, qty: ids.length, purpose: plan.purpose, unitIds: ids, cabinTypeId: r.cabinTypeId });
  return { value: { holdId, departureId: d.id, qty: ids.length, purpose: plan.purpose, status: "ACTIVE", expiresAt: plan.expiresAt.toISOString(), publicLeft: publicLeftOf(r.counters), duplicated: false } };
}
/**
 * TRIPS L1.4a1a ▸ REHOLD ของตะกร้า (MJ-2 · booking.ts confirmTx): ถือ "ชุดเตียงเดิม" ใต้ 1a ที่ผู้เรียกถือแล้ว — ไม่ครบ ⇒ BERTH_TAKEN (ไม่เลือกเตียงใหม่)
 * ไม่เขียน TripHold (ผู้เรียก INSERT ภายหลังด้วย holdId นี้ผ่าน insertHoldInTx + unitIds) · ไม่นับเพดาน/ส่วนแบ่ง (ชั้น 0 ของตะกร้า)
 */
export async function holdBerthsForBasketInTx(
  tx: unknown,
  ctx: unknown,
  input: { departureId: string; unitIds: readonly string[]; holdId: string; expectCabinTypeId?: string | null; policy?: DeparturePolicy; prior?: number } & BerthShareInput,
): Promise<SellResult<{ holdId: string; qty: number; cabinTypeId: string | null }>> {
  const t = asTx(tx);
  const pc = parseCtx(ctx);
  if (!pc.ok) abortOf(pc);
  // TRIPS L1.4a1b ▸ a1b-m2 เข็มขัด (ส่งออก · ไม่เพิ่มคำสั่ง) ◂ · L1.5a1a ▸ mode ที่ผู้เรียกตัดสินแล้ว (ไม่ส่ง ⇒ BERTH) + M4 ฟิลด์แชร์/เพศ/เตียงเสริมของช่องที่เปิดเฉพาะ WHOLE ◂
  assertBerthChannel(pc.c, input.mode ?? "BERTH");
  if (!berthLineChannelOpen(pc.c.actor.kind, pc.c.channel, { mode: input.mode ?? "BERTH", extraUnitIds: [] }, { extraBerthPaxTypeId: input.extraPaxTypeId, berthSex: input.berthSex, confirmShare: input.confirmShare })) {
    throw new CapacityAbort("SLOT_CLOSED", { reason: "BERTH_CHANNEL_CLOSED" });
  }
  const g = await gateOfTx(t, pc.c);
  if (!g) throw new CapacityAbort("NOT_FOUND");
  // TRIPS L1.4a2 ▸ A2-M1: ค่าตั้งของรอบบังคับ (กติกาแชร์ตัดสินใต้ 1c) · ไม่มี ⇒ POLICIES_REQUIRED ◂
  if (!input.policy || input.policy.departureId !== input.departureId) throw new CapacityAbort("VALIDATION", { reason: "POLICIES_REQUIRED", retryable: true, departureId: input.departureId });
  const d = await lockDepartureWithPlan(t, g, input.departureId); // 1a (ผู้เรียกถือแล้ว · ไม่รอ)
  if (!d) throw new CapacityAbort("NOT_FOUND");
  // TRIPS L1.5a1a ▸ B1 เพดาน X31 ของ PUBLIC ใต้ 1a ก่อน 1c: qty = เตียงของบรรทัด · prior = เตียงของบรรทัดก่อนหน้าบนรอบเดียวกันในตะกร้านี้ (แบบ reserveHoldsInTx) · STAFF ไม่มีคำสั่งเพิ่ม ◂
  if (isPublic(pc.c)) await assertPublicShareInTx(t, g, pc.c, d, input.unitIds.length, input.policy, input.prior ?? 0);
  const r = await holdBerthsCoreTx(t, g, pc.c, d, input.unitIds, input.holdId, input.policy, false, {
    ...(input.mode ? { mode: input.mode } : {}), ...(input.berthSex ? { berthSex: input.berthSex } : {}), ...(input.confirmShare ? { confirmShare: true } : {}), ...(input.extraPaxTypeId ? { extraPaxTypeId: input.extraPaxTypeId } : {}),
  });
  // TRIPS L1.4a1b ▸ A1B-B1: ประเภทเคบินของเตียงใต้ล็อก ≠ ประเภทที่คิดราคา ⇒ PRICE_CHANGED CABIN_CHANGED (โยน ⇒ ผู้เรียก rollback ทั้งตะกร้า) ◂
  if (input.expectCabinTypeId !== undefined && input.expectCabinTypeId !== null && r.cabinTypeId !== input.expectCabinTypeId) throw new CapacityAbort("PRICE_CHANGED", { reason: "CABIN_CHANGED" });
  return { ok: true, value: { holdId: input.holdId, qty: input.unitIds.length, cabinTypeId: r.cabinTypeId } };
}

/**
 * TRIPS L1.4a1b ▸ 1a ของรอบเตียงในตะกร้า (§3.5): ช่องทาง → lockDepartureWithPlan (เติมชุด LOCK_ORDER) → ไม่ใช่เตียง ⇒ NOT_BERTH_MODE → blockOf ของช่องทาง
 * ไม่แตะตัวนับ (ตัวนับเปลี่ยนใน holdBerthsForBasketInTx ต่อบรรทัด) · ผู้เรียกเรียงทุกรอบของตะกร้าตาม id ร่วมกับรอบทัวร์ ◂
 */
export async function lockBerthDeparturesInTx(tx: unknown, ctx: unknown, departureIds: readonly string[], policies: CapacityPolicies, mode: BerthMode): Promise<void> {
  const t = asTx(tx);
  const pc = parseCtx(ctx);
  if (!pc.ok) abortOf(pc);
  assertBerthChannel(pc.c, mode); // TRIPS L1.5a1a ▸ ไม่มี mode ในตัว ⇒ ผู้เรียกส่งผลที่ตัดสินแล้ว (ทุกบรรทัดเตียงของรอบ WHOLE ⇒ WHOLE · อื่น BERTH) ◂
  const g = await gateOfTx(t, pc.c);
  if (!g) throw new CapacityAbort("NOT_FOUND");
  for (const id of [...new Set(departureIds)].sort()) {
    const d = await lockDepartureWithPlan(t, g, id);
    if (!d) throw new CapacityAbort("NOT_FOUND");
    if (!d.deckPlanVersionId) throw new CapacityAbort("VALIDATION", { reason: "NOT_BERTH_MODE" });
    const b = blockOf(d, requirePolicy(policies, g, id), g.tz, pc.c.channel, pc.c.clock.now, false);
    if (b) throw blockAbort(d, b);
  }
}

/**
 * เฟส 2a ของตะกร้า (T0.6 finalizeInTx): INSERT แถว hold ของบรรทัดที่ reserveInTx ปรับตัวนับไว้แล้ว — ไม่แตะตัวนับ · ไม่นับเพดาน (ชั้น 0 ทำแล้ว)
 * 🔴 เรียกได้เฉพาะหลัง reserveInTx(HOLD) สำเร็จ สำหรับรอบและจำนวนเดียวกันในธุรกรรมเดียวกัน — ไม่งั้น held ≠ Σ hold ACTIVE
 * ต้องมี `policies` (loadCapacityPolicies ก่อน tx) · คีย์ชน ⇒ โยน IDEMPOTENCY_CONFLICT (details.sameRequest) ให้ผู้เรียก rollback แล้วอ่านผลเดิม
 */
export async function insertHoldInTx(tx: unknown, ctx: unknown, input: unknown, policies: CapacityPolicies, pre?: HoldPre): Promise<SellResult<{ holdId: string; departureId: string; qty: number; purpose: string; expiresAt: string }>> {
  const t = asTx(tx);
  const pc = parseCtx(ctx);
  if (!pc.ok) abortOf(pc);
  const p = holdInput.safeParse(input);
  if (!p.success) abortOf(invalidInput(p.error));
  // TRIPS L1.5a1a r1 ข้อ 3 ▸ PUBLIC ที่มี unitIds ต้องมาจากตะกร้า: pre (holdBerthsForBasketInTx ผูกเตียงแล้วใน tx นี้) และเซตเตียงตรงกัน — ไม่งั้นปิด (ไม่มีคำสั่ง) ◂
  if (pc.c.actor.kind === "PUBLIC" && p.data.unitIds) {
    const want = new Set(p.data.unitIds);
    if (!pre || pre.unitIds.length !== want.size || new Set(pre.unitIds).size !== want.size || pre.unitIds.some((u) => !want.has(u))) throw new CapacityAbort("SLOT_CLOSED", { reason: "BERTH_CHANNEL_CLOSED" });
  }
  const g = await gateOfTx(t, pc.c);
  if (!g) throw new CapacityAbort("NOT_FOUND");
  const policy = requirePolicy(policies, g, p.data.departureId);
  const plan = planHold(g, pc.c, p.data, policy, { trustRefs: true });
  if ("ok" in plan) abortOf(plan);
  const holdId = await writeHoldTx(t, g, pc.c, p.data.departureId, p.data.qty, plan, pre);
  return { ok: true, value: { holdId, departureId: p.data.departureId, qty: p.data.qty, purpose: plan.purpose, expiresAt: plan.expiresAt.toISOString() } };
}

// ═══════════════════════ ผู้กระทำ AGENT (TRIPS A1.4a2 · ใบ A1.4 §1.4 §1.5 §4.1 §5.3) ═══════════════════════
/** ctx ของผู้กระทำ AGENT — ทางเข้าเดียวของ AGENT (parseCtx เดิมคงปิด · §1.9) · ช่องทาง ∉ AGENT_* ⇒ VALIDATION field channel · ผู้กระทำอื่น ⇒ FORBIDDEN */
export function parseAgentCtx(raw: unknown): { ok: true; c: Ctx; agentAccountId: string; agentUserId: string } | Failure {
  const p = CTX.safeParse(raw);
  if (!p.success) return sellFail("VALIDATION");
  const v = p.data;
  const now = v.now ?? new Date();
  if (v.actor.kind !== "AGENT") return sellFail("FORBIDDEN", { reason: "AGENCY_NOT_ENABLED" });
  if (!AGENT_SELL_CHANNELS.includes(v.channel)) return sellFail("VALIDATION", { field: "channel" });
  if (!Number.isFinite(now.getTime())) return sellFail("VALIDATION");
  const c: Ctx = { tenantId: v.tenantId, unitId: v.unitId, channel: v.channel, actor: v.actor, clock: { now, iso: now.toISOString() }, offerFailures: [] };
  return { ok: true, c, agentAccountId: v.actor.agentAccountId, agentUserId: v.actor.agentUserId };
}
const AGENT_POLICY = z.strictObject({
  agentAccountId: ID,
  tierId: ID.nullable(),
  freeSale: z.boolean(),
  requestFirst: z.boolean(),
  holdMinutes: z.number().int().min(1).max(525_600),
  requestHours: z.number().int().min(1).max(8_760),
  maxSeats: z.number().int().min(0).max(100_000),
  releaseDays: z.number().int().min(0).max(3_650),
});
const agentHoldInput = z.strictObject({ departureId: ID, qty: QTY, idempotencyKey: IDEM_KEY, policy: AGENT_POLICY });
export type AgentHoldValue = { holdId: string; purpose: string; qtyAllot: number; qtyPublic: number; allotmentId: string | null; requestId: string | null; expiresAt: string; agentLeft: number; duplicated: boolean; holdStatus?: string };
/** agentLeft (§1.8) = allotLeft + (freeSale ? publicLeft : 0) */
const agentLeftOf = (allotLeft: number, k: Counters, freeSale: boolean) => Math.max(0, allotLeft) + (freeSale ? Math.max(0, publicLeftOf(k)) : 0);
/** ผลของคีย์ซ้ำ (hold เดิม · อ่านไม่ล็อก) · holdStatus = สถานะจริง (A1.4a2 P2: ACTIVE ที่เลยเวลาแล้ว ⇒ EXPIRED) */
async function agentDupValue(t: Tx, g: Gate, h: HoldRow, freeSale: boolean, now: Date): Promise<AgentHoldValue> {
  const d = await readDepartureTx(t, g, h.departureId);
  const a = h.agentAccountId ? await lockAllotOfAgent(t, g, h.departureId, h.agentAccountId, false) : null;
  const agentLeft = d ? agentLeftOf(a ? allotLeftOf(a, now) : 0, d, freeSale) : 0;
  const requestId = await requestIdOfHoldTx(t, g, h.id);
  return { holdId: h.id, purpose: h.purpose, qtyAllot: h.qtyAllot, qtyPublic: h.qtyPublic, allotmentId: h.allotmentId, requestId, expiresAt: h.expiresAt.toISOString(), agentLeft, duplicated: true,
    holdStatus: h.status === "ACTIVE" && h.expiresAt.getTime() <= now.getTime() ? "EXPIRED" : h.status };
}
/**
 * เอเจนซี่ถือ/ขอ (§4.1 แถวแรก): 0 advisory trips-agentcap:<agent> → คีย์ซ้ำ (hold เดิม ACTIVE ⇒ ผลเดิม · มติ §15) → 0′ บัญชี FOR SHARE → เพดาน A17 (I8) →
 * สินค้า FOR SHARE → หยุดขายทั้งสินค้า → 1a → ปิดรับ/หยุดขายของช่องทาง (blockOf + agentAccountId) → หยุดขายระบุรอบ → 1b โควตาของเอเจนซี่ →
 * (2) ครึ่งรอบจากโควตา แล้ว (1) สาธารณะ → (2b) ฝั่งโควตา → 2a INSERT hold → 2a′ คำขอ (requestFirst) → 2h · `policies` = loadCapacityPolicies ก่อน tx (หรือแคช)
 */
export async function agentHoldInTx(tx: unknown, ctx: unknown, input: unknown, policies?: CapacityPolicies): Promise<SellResult<AgentHoldValue>> {
  const t = asTx(tx);
  const pc = parseAgentCtx(ctx);
  if (!pc.ok) abortOf(pc);
  const p = agentHoldInput.safeParse(input);
  if (!p.success) abortOf(invalidInput(p.error));
  const { c, agentAccountId: acc } = pc;
  const v = p.data;
  const pol = v.policy;
  if (pol.agentAccountId !== acc) abortOf(sellFail("FORBIDDEN"));
  const g = await gateOfTx(t, c);
  if (!g) throw new CapacityAbort("NOT_FOUND");
  const idemKey = idemKeyFor(c.actor, v.idempotencyKey); // A1.4a2 P3: ทั้งร้าน (ไม่ต่อ @unit) ⇒ คีย์เดิมกับรอบ/หน่วยอื่น = IDEMPOTENCY_CONFLICT
  const requestHash = holdRequestHash({ departureId: v.departureId, qty: v.qty }); // purpose ไม่อยู่ในแฮช (MINOR-14)
  await t.$queryRaw`SELECT 1 AS "locked" FROM pg_advisory_xact_lock(hashtext('trips-agentcap:' || ${acc}))`; // ชั้น 0
  const dup = await readHoldByKey(t, g, idemKey, true);
  if (dup && dup.requestHash !== requestHash) throw new CapacityAbort("IDEMPOTENCY_CONFLICT", { holdId: dup.id, sameRequest: false });
  if (dup?.status === "ACTIVE") return { ok: true, value: await agentDupValue(t, g, dup, pol.freeSale, c.clock.now) };
  await agentGateTx(t, g, acc); // 0′ (agentAccountAdmits)
  if (dup) return { ok: true, value: await agentDupValue(t, g, dup, pol.freeSale, c.clock.now) };
  const seats = await t.$queryRaw<{ n: number }[]>`
    SELECT COALESCE(sum("qtyPublic" + "qtyAllot"), 0)::int AS "n" FROM "TripHold"
    WHERE "tenantId" = ${g.tenantId} AND "agentAccountId" = ${acc} AND "status" = 'ACTIVE' AND "expiresAt" > ${c.clock.iso}::timestamp`;
  const count = seats[0]?.n ?? 0;
  if (count + v.qty > pol.maxSeats) throw new CapacityAbort("HOLD_LIMIT", { reason: "AGENT_SEATS_CAP", count, limit: pol.maxSeats });
  const d0 = await readDepartureTx(t, g, v.departureId);
  if (!d0) throw new CapacityAbort("NOT_FOUND");
  await productGateInTx(t, g, c, d0); // สินค้า FOR SHARE
  const stop = { agentAccountId: acc, productId: d0.productId, channel: c.channel, now: c.clock.now };
  if ((await agentStopSellsTx(t, g, { ...stop, slotIds: [] })).length) throw new CapacityAbort("SLOT_CLOSED", { reason: "AGENT_STOP_SELL" });
  const d = await lockDeparture(t, g, d0.id); // 1a
  if (!d) throw new CapacityAbort("NOT_FOUND");
  const b = blockOf(d, requirePolicy(policies, g, d.id), g.tz, c.channel, c.clock.now, false, acc);
  if (b) throw blockAbort(d, b);
  if ((await agentStopSellsTx(t, g, { ...stop, slotIds: [d.id] })).length) throw new CapacityAbort("SLOT_CLOSED", { reason: "AGENT_STOP_SELL" });
  const a = await lockAllotOfAgent(t, g, d.id, acc); // 1b
  const allotLeft = a ? allotLeftOf(a, c.clock.now) : 0;
  const split = splitAgentQty(v.qty, allotLeft, pol.freeSale);
  if (!split) throw new CapacityAbort("INSUFFICIENT_ALLOTMENT", { allotLeft }); // ไม่บอกที่ว่างสาธารณะ
  if (publicLeftOf(d) < split.nPublic) throw await soldOutOrBerth(t, g, d); // L1.3a1 M5
  let k: Counters = d;
  if (split.nAllot > 0) k = await holdFromReservedSql(t, g, d.id, split.nAllot, c.clock); // (2)
  if (split.nPublic > 0) k = await holdSeatsSql(t, g, d.id, split.nPublic, c.clock); // (1)
  const left = a && split.nAllot > 0 ? await holdFromAllotTx(t, g, d.id, acc, a.id, split.nAllot, c.clock) : allotLeft; // (2b)
  const purpose = PURPOSES_BY_ACTOR.AGENT[pol.requestFirst ? 1 : 0];
  const exp = holdExpiresAt(purpose, { agentHoldMinutes: pol.holdMinutes, agentRequestHours: pol.requestHours }, c.clock.now);
  if (!exp) throw new CapacityAbort("VALIDATION", { fields: ["policy"] });
  const holdId = newId("th_");
  const allotmentId = a && split.nAllot > 0 ? a.id : null;
  const okIns = await insertHoldRow(t, g, { id: holdId, departureId: d.id, channel: c.channel, qty: split.nPublic, purpose, capKeyHash: holdCapKeyHash(ownCapKeyOf(c.actor)), requestHash,
    idempotencyKey: idemKey, expiresAt: exp, bookingId: null, basketId: null, agent: { agentAccountId: acc, allotmentId, qtyAllot: split.nAllot } }); // 2a
  if (!okIns) throw new CapacityAbort("IDEMPOTENCY_CONFLICT", { sameRequest: false });
  await emit(t, g, [holdEvt("trips.hold.created", { id: holdId, departureId: d.id, qty: v.qty, channel: c.channel, agentAccountId: acc })]);
  const requestId = purpose === "AGENT_REQUEST"
    ? await insertAgentRequestTx(t, g, { holdId, agentAccountId: acc, agentUserId: pc.agentUserId, productId: d.productId, slotId: d.id, qty: v.qty, idempotencyKey: idemKey }) // 2a′
    : null;
  return { ok: true, value: { holdId, purpose, qtyAllot: split.nAllot, qtyPublic: split.nPublic, allotmentId, requestId, expiresAt: exp.toISOString(), agentLeft: agentLeftOf(left, k, pol.freeSale), duplicated: false } };
}
/** เอเจนซี่ปล่อย hold ของตัวเอง (D.1(4) สองสาขา + ปิดคำขอ CANCELLED) · ของคนอื่น/ลูกค้า/ไม่มีจริง ⇒ HOLD_NOT_FOUND ข้อความเดียว */
export async function agentReleaseInTx(tx: unknown, ctx: unknown, input: unknown, policies?: CapacityPolicies): Promise<SellResult<ReleaseValue & { requestId?: string }>> {
  const t = asTx(tx);
  const pc = parseAgentCtx(ctx);
  if (!pc.ok) abortOf(pc);
  const p = z.strictObject({ holdId: ID }).safeParse(input);
  if (!p.success) abortOf(invalidInput(p.error));
  const g = await gateOfTx(t, pc.c);
  const h = g ? await readHold(t, g, p.data.holdId) : null;
  if (!g || !h || h.agentAccountId !== pc.agentAccountId) throw new CapacityAbort("HOLD_NOT_FOUND");
  const r = await releaseCoreTx(t, g, pc.c, { holdId: h.id, reason: "AGENT_RELEASED" }, policies);
  const requestId = await requestIdOfHoldTx(t, g, h.id);
  return { ok: true, value: withOfferFailures({ ...r, ...(requestId ? { requestId } : {}) }, pc.c) };
}

// ═══════════════════════ รายการรอ: เสนอที่ในธุรกรรมที่ปล่อยที่ (ใบสั่ง §3.6 · r2 ข้อ 2) ═══════════════════════
/**
 * ใต้ล็อกแถวรอบ (ผู้เรียกล็อกแล้ว · d = ตัวนับล่าสุด) — การเสนอ "ไม่มีวัน" ทำให้ธุรกรรมที่ปล่อยที่ล้ม:
 * ไม่มีค่าตั้ง/รอบไม่ OPEN|GUARANTEED/ปิดรับ WEB/หยุดขาย/เริ่มแล้ว/คอลัมน์ cutoffAt เลยแล้ว (ค่าเก่า) ⇒ ไม่เสนอเงียบ ๆ · แต่ละคนทำใต้ SAVEPOINT
 * (ล้ม ⇒ ย้อนเฉพาะข้อเสนอนั้นแล้วหยุด) · FIFO เคร่ง (หัวคิวต้องการมากกว่าที่ว่าง ⇒ หยุด) · ทีละคน: D.1(1) → INSERT hold WAITLIST_OFFER (2a ·
 * คีย์ wl:<id> ซ้ำ = ไม่มีข้อเสนอที่สอง) → CAS WAITING → OFFERED (2a′) → event · ไม่นับเพดาน (capKey = waitlist:<id> ไม่ปนกับ basket ใด ·
 * ไม่ขอ advisory หลัง 1a — คีย์ไม่ซ้ำกับใคร จึงไม่มีอะไรให้เรียงลำดับ)
 */
export async function offerNextInTx(tx: Tx, g: Gate, d: DepRow, pol: DeparturePolicy | null, clock: Clock, sink: OfferFailure[]): Promise<{ offered: string[]; dep: DepRow }> {
  const offered: string[] = [];
  if (!pol || (d.status !== "OPEN" && d.status !== "GUARANTEED")) return { offered, dep: d };
  if (d.cutoffAt && d.cutoffAt.getTime() <= clock.now.getTime()) return { offered, dep: d };
  if (blockOf(d, pol, g.tz, WAITLIST_CHANNEL, clock.now, false) !== null) return { offered, dep: d };
  const exp = holdExpiresAt("WAITLIST_OFFER", pol.durations, clock.now);
  if (!exp || publicLeftOf(d) <= 0) return { offered, dep: d };
  // TRIPS S1.1a1 r1 ▸ สินค้าของผู้ให้บริการ (กันขายจน S1.2) ⇒ ไม่เสนอที่ — เงื่อนไขอยู่ในคำสั่งเดิม (ไม่เพิ่มคำสั่ง · ไม่ล็อกสินค้าหลังล็อกรอบ ⇒ ลำดับล็อกเดิม) · S1.2 ถอด ◂
  const waiting = await tx.$queryRaw<{ id: string; qty: number }[]>`
    SELECT "id", "qty" FROM "TripWaitlist"
    WHERE "departureId" = ${d.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'WAITING'
      AND NOT EXISTS (SELECT 1 FROM "TripProduct" p WHERE p."id" = ${d.productId} AND p."tenantId" = ${g.tenantId} AND p."sourceKind" = 'SUPPLIER')
    ORDER BY "createdAt", "id"`;
  let cur = d;
  for (const w of waiting) {
    if (w.qty > publicLeftOf(cur)) break; // FIFO เคร่ง
    await tx.$executeRaw`SAVEPOINT trips_t04_offer`;
    try {
      const holdId = newId("th_");
      const counters = await holdSeatsSql(tx, g, d.id, w.qty, clock);
      const ok = await insertHoldRow(tx, g, {
        id: holdId,
        departureId: d.id,
        channel: WAITLIST_CHANNEL,
        qty: w.qty,
        purpose: "WAITLIST_OFFER",
        capKeyHash: holdCapKeyHash(waitlistCapKey(w.id)),
        requestHash: holdRequestHash({ departureId: d.id, qty: w.qty, purpose: "WAITLIST_OFFER" }),
        idempotencyKey: waitlistOfferIdemKey(w.id),
        expiresAt: exp,
        bookingId: null,
        basketId: null,
      });
      if (!ok) throw new CapacityAbort("STATE_CONFLICT"); // เคยเสนอแล้ว (แถวที่เคย OFFERED ไม่กลับเป็น WAITING)
      const upd = await tx.$queryRaw<{ id: string }[]>`
        UPDATE "TripWaitlist" SET "status" = 'OFFERED', "offerHoldId" = ${holdId}, "offerExpiresAt" = ${exp.toISOString()}::timestamp, "updatedAt" = now()
        WHERE "id" = ${w.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'WAITING'
        RETURNING "id"`;
      expectRows(upd, "STATE_CONFLICT");
      await emit(tx, g, [
        holdEvt("trips.hold.created", { id: holdId, departureId: d.id, qty: w.qty, channel: WAITLIST_CHANNEL }),
        { type: "trips.waitlist.offered", key: w.id, payload: { waitlistId: w.id, departureId: d.id, holdId } },
      ]);
      await tx.$executeRaw`RELEASE SAVEPOINT trips_t04_offer`;
      cur = withCounters(cur, counters);
      offered.push(w.id);
    } catch (e) {
      await tx.$executeRaw`ROLLBACK TO SAVEPOINT trips_t04_offer`;
      await tx.$executeRaw`RELEASE SAVEPOINT trips_t04_offer`;
      // L1.3a1 M5: รอบโหมดเตียง ⇒ D.1(1) มีเงื่อนไข deckPlanVersionId IS NULL ⇒ ไม่เสนอเงียบ ๆ (ไม่ใช่เหตุผิดปกติ · ไม่มีคำสั่งอ่านเพิ่มบนรอบนับที่นั่ง)
      if (isBerthAbort(e)) break;
      // r3 N4: ไม่กลืนเงียบ — จดรหัส (CapacityAbort / SQLSTATE เช่น 40P01 23514) ให้ตัวห่อบันทึก ops หลังธุรกรรม · การปล่อยที่ยัง commit
      sink.push({ departureId: d.id, waitlistId: w.id, code: e instanceof CapacityAbort ? e.code : (sqlStateOf(e) ?? "ERROR"), ...(e instanceof CapacityAbort && e.incident ? { incident: e.incident } : {}) });
      break;
    }
  }
  return { offered, dep: cur };
}

/** CAS แถวรายการรอของข้อเสนอที่ hold นี้ถืออยู่ (OFFERED → to) — ชั้น 2a′ หลัง CAS hold */
async function settleOfferRows(tx: Tx, g: Gate, holdIds: readonly string[], to: "ACCEPTED" | "EXPIRED" | "CANCELLED" | "DECLINED"): Promise<number> {
  if (!holdIds.length) return 0;
  const rows = await tx.$queryRaw<{ id: string }[]>`
    UPDATE "TripWaitlist" SET "status" = ${to}, "updatedAt" = now()
    WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "offerHoldId" = ANY(${[...holdIds]}::text[]) AND "status" = 'OFFERED'
    RETURNING "id"`;
  return rows.length;
}

const withOfferFailures = <T extends object>(v: T, c: Ctx): T & { offerFailures?: OfferFailure[] } => (c.offerFailures.length ? { ...v, offerFailures: [...c.offerFailures] } : v);

// ═══════════════════════ แปลง (D.1(3) · M-3) ═══════════════════════
export const holdRefInput = z.strictObject({ holdId: ID, capKey: CAP_KEY.optional() });
export type ConvertValue = { holdId: string; departureId: string; qty: number; sold: number; unitIds?: string[] }; // L1.4a1a: unitIds เฉพาะ hold เตียง
/** อ่าน hold ไม่ล็อก → 1a ล็อกรอบ → CAS hold ACTIVE → CONVERTED (expiresAt > now) → held − q, sold + q ด้วย q ของแถว → ข้อเสนอ ⇒ ACCEPTED */
export async function convertCoreTx(tx: Tx, g: Gate, c: Ctx, holdId: string, capKey: string | undefined, forBookingId?: string, allowAllot = false): Promise<ConvertValue> {
  const h0 = await readHold(tx, g, holdId);
  if (!h0) throw new CapacityAbort("HOLD_NOT_FOUND");
  assertHoldOwner(c, h0, capKey);
  // T0.6 S1 ▸ hold ที่ผูกการจองแล้วแปลงได้เฉพาะผ่านการจองนั้น (booking.ts ส่ง forBookingId) — ก่อนและหลังล็อกรอบ ◂
  if (h0.bookingId !== null && h0.bookingId !== forBookingId) throw new CapacityAbort("STATE_CONFLICT", { reason: "HOLD_HAS_BOOKING" });
  if (h0.qtyAllot > 0 && !allowAllot) throw new CapacityAbort("STATE_CONFLICT", { reason: "AGENCY_NOT_ENABLED" }); // A1.4a1: allowAllot = primitive ภายใน (ทางที่ส่งออกคงด่านจน A1.5 · MAJOR-4)
  if (h0.agentAccountId !== null && !allowAllot) throw new CapacityAbort("STATE_CONFLICT", { reason: "AGENCY_NOT_ENABLED" }); // A1.4a2 P1: hold เอเจนซี่ qtyAllot 0 ด้วย
  // TRIPS L1.4a1a ▸ MJ-3 (ผู้คุมเลือก ก): hold เตียงยืนยันได้ผ่านการจองเท่านั้น — ไม่งั้นเตียง SOLD ไม่มีการจองและไม่มีทางคืน ◂
  if (h0.unitIds.length && forBookingId === undefined) throw new CapacityAbort("STATE_CONFLICT", { reason: "BERTH_BOOKING_REQUIRED" });
  const d = await lockDeparture(tx, g, h0.departureId); // 1a
  if (!d) throw new CapacityAbort("HOLD_NOT_FOUND");
  if (h0.qtyAllot > 0) await lockAllotsOfHoldsTx(tx, g, [d.id], [h0.id]); // 1b
  const h1 = await readHold(tx, g, holdId);
  if (h1 && h1.bookingId !== null && h1.bookingId !== forBookingId) throw new CapacityAbort("STATE_CONFLICT", { reason: "HOLD_HAS_BOOKING" });
  if (d.status === "CANCELLED") throw new CapacityAbort("SLOT_CLOSED");
  const berth = h0.unitIds.length ? await lockBerthsTx(tx, g, d.id, { holds: [h0.id] }) : null; // L1.4a1a 1c (หลัง 1a)
  const cas = await tx.$queryRaw<{ qtyPublic: number; qtyAllot: number; purpose: string; unitIds: string[] }[]>`
    UPDATE "TripHold" SET "status" = 'CONVERTED', "updatedAt" = now()
    WHERE "id" = ${h0.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${d.id} AND "status" = 'ACTIVE' AND "expiresAt" > ${c.clock.iso}::timestamp
    RETURNING "qtyPublic", "qtyAllot", "purpose", "unitIds"`;
  if (!cas.length) {
    const cur = await readHold(tx, g, h0.id);
    throw new CapacityAbort(!cur ? "HOLD_NOT_FOUND" : cur.status === "CONVERTED" ? "STATE_CONFLICT" : "HOLD_EXPIRED");
  }
  const h = expectRows(cas, "HOLD_EXPIRED");
  const q = h.qtyPublic + h.qtyAllot;
  if (h.unitIds.length && !sameIds(h.unitIds, (berth ?? []).filter((u) => u.status === "HELD").map((u) => u.id))) {
    throw new CapacityAbort("STATE_CONFLICT", { reason: "BERTH_HELD_MISMATCH" }, "BERTH_HELD_MISMATCH");
  }
  const counters = await convertSeatsSql(tx, g, d.id, q, c.clock);
  if (h.unitIds.length) {
    await convertBerthsSql(tx, g, d.id, h0.id, h.unitIds.length); // L1.4a1a HELD → SOLD
    if (forBookingId) await linkBerthItemsTx(tx, g, d.id, h0.id, forBookingId); // บรรทัดมีแล้ว ⇒ ผูก (ไม่มี ⇒ finalize ผูกหลัง insertItems)
  }
  if (h.qtyAllot > 0 && h0.allotmentId) await convertAllotTx(tx, g, d.id, h0.allotmentId, h.qtyAllot); // (3e′)
  if (h.purpose === "WAITLIST_OFFER") await settleOfferRows(tx, g, [h0.id], "ACCEPTED");
  if (h.unitIds.length) await berthAudit(tx, g, c, "trips.hold.convert", h0.id, { departureId: d.id, qty: q, unitIds: h.unitIds });
  else await audit(tx, g, c, "trips.hold.convert", "TripHold", h0.id, { departureId: d.id, qty: q });
  return { holdId: h0.id, departureId: d.id, qty: q, sold: counters.sold, ...(h.unitIds.length ? { unitIds: h.unitIds } : {}) };
}
/**
 * แปลงในธุรกรรมของผู้เรียก (T0.6 confirm) — ไม่ใช้ค่าตั้ง · ปฏิเสธ ⇒ โยน CapacityAbort
 * ลำดับของผู้เรียก (T0.6): rekeyHoldsToContactInTx ก่อน (rekey ทำได้เฉพาะ hold ACTIVE · เป็นชั้น 0) → แปลงทีละ hold เรียงรอบตาม id → การจอง (2b) → โค้ดส่วนลด → outbox
 * ไม่ถือล็อกรอบอื่นที่ id มากกว่าไว้ก่อน · ผู้กระทำสาธารณะส่ง capKey ของตะกร้า · ยกเลิก (T0.7): คืน/ปล่อยที่ (returnSoldInTx/releaseHoldInTx) ก่อนปล่อยโค้ดส่วนลด
 */
export async function convertHoldInTx(tx: unknown, ctx: unknown, input: unknown): Promise<SellResult<ConvertValue>> {
  return convertHoldTx(tx, ctx, input, undefined);
}
/**
 * T0.6 F4 ▸ แปลง hold ที่ผูกการจอง `forBookingId` (เฉพาะ trips/booking.ts — import ตรงจาก ./capacity · ไม่ส่งออกทาง trips/index.ts) ◂
 * hold ที่ผูกการจองอื่น/ไม่ผูก ก็ผ่านกติกาเดียวกับ convertHoldInTx (ผูกการจองอื่น ⇒ HOLD_HAS_BOOKING)
 */
export async function convertHoldForBookingInTx(tx: unknown, ctx: unknown, input: unknown, forBookingId: string): Promise<SellResult<ConvertValue>> {
  return convertHoldTx(tx, ctx, input, forBookingId);
}
async function convertHoldTx(tx: unknown, ctx: unknown, input: unknown, forBookingId: string | undefined): Promise<SellResult<ConvertValue>> {
  const t = asTx(tx);
  const pc = parseCtx(ctx);
  if (!pc.ok) abortOf(pc);
  const p = holdRefInput.safeParse(input);
  if (!p.success) abortOf(invalidInput(p.error));
  const g = await gateOfTx(t, pc.c);
  if (!g) throw new CapacityAbort("HOLD_NOT_FOUND");
  return { ok: true, value: await convertCoreTx(t, g, pc.c, p.data.holdId, p.data.capKey, forBookingId) };
}

// ═══════════════════════ ปล่อย (D.1(4)) ═══════════════════════
/** offerFailures: ข้อเสนอรายการรอที่ล้มใน tx นี้ (เฉพาะ *InTx — ผู้เรียกส่งให้ reportOfferFailures หลัง commit) */
export type ReleaseValue = { holdId: string; status: "RELEASED"; duplicated: boolean; offerFailures?: OfferFailure[] };
export const releaseInput = z.strictObject({ holdId: ID, reason: z.string().trim().min(1).max(200), capKey: CAP_KEY.optional() });

/** ปล่อย hold ที่ CAS ได้ใต้ล็อกรอบ (ผู้เรียกล็อกรอบแล้ว) — คืนตัวนับ · ข้อเสนอที่ถืออยู่ ⇒ แถวรายการรอ (offerTo) · คืนแถวรอบล่าสุด */
export async function releaseLockedHold(tx: Tx, g: Gate, c: Ctx, d: DepRow, holdId: string, reason: string, offerTo: "CANCELLED" | "DECLINED", requestTo: "CANCELLED" | "REJECTED" = "CANCELLED", berthUnitIds?: readonly string[]): Promise<{ dep: DepRow; released: boolean; current: string | null }> {
  const allots = await lockAllotsOfHoldsTx(tx, g, [d.id], [holdId]); // TRIPS A1.4a1 ▸ 1b ของ hold โควตา ก่อน CAS (§4.1) ◂
  if (berthUnitIds?.length) await lockBerthsTx(tx, g, d.id, { holds: [holdId] }); // L1.4a1a 1c (หลัง 1a ของผู้เรียก)
  const cas = await tx.$queryRaw<{ qtyPublic: number; qtyAllot: number; purpose: string; allotmentId: string | null; unitIds: string[] }[]>`
    UPDATE "TripHold" SET "status" = 'RELEASED', "releasedReason" = ${reason}, "updatedAt" = now()
    WHERE "id" = ${holdId} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${d.id} AND "status" = 'ACTIVE'
    RETURNING "qtyPublic", "qtyAllot", "purpose", "allotmentId", "unitIds"`;
  if (!cas.length) {
    const cur = await readHold(tx, g, holdId);
    return { dep: d, released: false, current: cur?.status ?? null };
  }
  const h = expectRows(cas, "HOLD_EXPIRED");
  if (h.unitIds.length && !berthUnitIds?.length) throw new CapacityAbort("STATE_CONFLICT", { reason: "BERTH_HELD_MISMATCH" }, "BERTH_HELD_MISMATCH"); // ผู้เรียกที่ไม่รู้เตียง (quota.ts) ไปไม่ถึงใน a1a
  const counters = await releaseHeldSeatsTx(tx, g, d.id, [h], allots, c.clock); // D.1(4) สองสาขาตาม releasedAt
  if (h.unitIds.length) await releaseBerthsSql(tx, g, d.id, [holdId], h.unitIds.length); // L1.4a1a HELD → FREE (B-1)
  if (h.purpose === "WAITLIST_OFFER") await settleOfferRows(tx, g, [holdId], offerTo);
  if (h.purpose === "AGENT_REQUEST") await settleRequestsTx(tx, g, [holdId], requestTo); // 2a′ (Q-3 · I9 · ปฏิเสธ = REJECTED a2)
  return { dep: withCounters(d, counters), released: true, current: "RELEASED" };
}

export async function releaseCoreTx(tx: Tx, g: Gate, c: Ctx, v: z.infer<typeof releaseInput>, policies: CapacityPolicies | undefined, forBookingId?: string): Promise<ReleaseValue> {
  const h0 = await readHold(tx, g, v.holdId);
  if (!h0) throw new CapacityAbort("HOLD_NOT_FOUND");
  assertHoldOwner(c, h0, v.capKey);
  // T0.6 R9 ▸ hold ที่ผูกการจองแล้วปล่อยได้เฉพาะผ่านการยกเลิก/ปฏิเสธการจองนั้น (booking.ts ส่ง forBookingId) ◂
  if (h0.bookingId !== null && h0.bookingId !== forBookingId) throw new CapacityAbort("STATE_CONFLICT", { reason: "HOLD_HAS_BOOKING" });
  if (h0.status === "RELEASED") return { holdId: v.holdId, status: "RELEASED", duplicated: true };
  if (h0.status === "CONVERTED") throw new CapacityAbort("STATE_CONFLICT");
  if (h0.status === "EXPIRED") throw new CapacityAbort("HOLD_EXPIRED");
  const pol = departurePolicyOf(policies, g, h0.departureId); // ไม่มี ⇒ ไม่เสนอ (งาน 5 นาทีเป็นตัวสำรอง)
  const d = await lockDeparture(tx, g, h0.departureId); // 1a
  if (!d) throw new CapacityAbort("HOLD_NOT_FOUND");
  const h1 = await readHold(tx, g, v.holdId); // T0.6 R9 ▸ อ่านซ้ำใต้ล็อกรอบ (การผูกการจองทำใต้ล็อกรอบเดียวกัน) ◂
  if (h1 && h1.bookingId !== null && h1.bookingId !== forBookingId) throw new CapacityAbort("STATE_CONFLICT", { reason: "HOLD_HAS_BOOKING" });
  const r = await releaseLockedHold(tx, g, c, d, v.holdId, v.reason, "CANCELLED", "CANCELLED", h0.unitIds); // 2a (+2a′) · L1.4a1a เตียงของ hold
  if (!r.released) {
    if (r.current === "RELEASED") return { holdId: v.holdId, status: "RELEASED", duplicated: true };
    throw new CapacityAbort(r.current === "CONVERTED" ? "STATE_CONFLICT" : r.current === null ? "HOLD_NOT_FOUND" : "HOLD_EXPIRED");
  }
  await offerNextInTx(tx, g, r.dep, pol, c.clock, c.offerFailures);
  await audit(tx, g, c, "trips.hold.release", "TripHold", v.holdId, { departureId: d.id });
  return { holdId: v.holdId, status: "RELEASED", duplicated: false };
}
/**
 * ปล่อยในธุรกรรมของผู้เรียก · `policies` (ไม่บังคับ) ใช้เสนอที่ให้รายการรอในทีเดียวกัน — ไม่ส่ง (และแคชไม่มี) ⇒ ปล่อยได้ แต่ไม่เสนอ
 */
export async function releaseHoldInTx(tx: unknown, ctx: unknown, input: unknown, policies?: CapacityPolicies): Promise<SellResult<ReleaseValue>> {
  return releaseHoldTx(tx, ctx, input, policies, undefined);
}
/** T0.6 F4 ▸ ปล่อย hold ที่ผูกการจอง `forBookingId` (ยกเลิก/ปฏิเสธการจองนั้น · เฉพาะ trips/booking.ts — ไม่ส่งออกทาง trips/index.ts) ◂ */
export async function releaseHoldForBookingInTx(tx: unknown, ctx: unknown, input: unknown, policies: CapacityPolicies | undefined, forBookingId: string): Promise<SellResult<ReleaseValue>> {
  return releaseHoldTx(tx, ctx, input, policies, forBookingId);
}
async function releaseHoldTx(tx: unknown, ctx: unknown, input: unknown, policies: CapacityPolicies | undefined, forBookingId: string | undefined): Promise<SellResult<ReleaseValue>> {
  const t = asTx(tx);
  const pc = parseCtx(ctx);
  if (!pc.ok) abortOf(pc);
  const p = releaseInput.safeParse(input);
  if (!p.success) abortOf(invalidInput(p.error));
  const g = await gateOfTx(t, pc.c);
  if (!g) throw new CapacityAbort("HOLD_NOT_FOUND");
  return { ok: true, value: withOfferFailures(await releaseCoreTx(t, g, pc.c, p.data, policies, forBookingId), pc.c) };
}

// ═══════════════════════ ต่ออายุ (r2 m13) ═══════════════════════
/** CAS expiresAt ใต้ล็อกรอบ · รอบยกเลิก/เริ่มแล้ว ⇒ SLOT_CLOSED · PAYMENT/WAITLIST_OFFER ต่อไม่ได้ · เอเจนซี่ (ไม่มีระยะ) ⇒ STATE_CONFLICT */
export async function extendCoreTx(tx: Tx, g: Gate, c: Ctx, holdId: string, capKey: string | undefined, policies: CapacityPolicies | undefined, agentMinutes?: number): Promise<{ holdId: string; expiresAt: string }> {
  const h = await readHold(tx, g, holdId);
  if (!h) throw new CapacityAbort("HOLD_NOT_FOUND");
  assertHoldOwner(c, h, capKey);
  // T0.6 S1 ▸ hold ที่ผูกการจองแล้วต่ออายุไม่ได้ (เวลาของการจองเปลี่ยนผ่านอนุมัติ/T0.7 เท่านั้น) ◂
  if (h.bookingId !== null) throw new CapacityAbort("STATE_CONFLICT", { reason: "HOLD_HAS_BOOKING" });
  if (h.purpose === "PAYMENT" || h.purpose === "WAITLIST_OFFER" || (agentMinutes !== undefined) !== (h.purpose === "AGENT_HOLD")) throw new CapacityAbort("STATE_CONFLICT", { reason: "PURPOSE_NOT_EXTENDABLE" });
  // A1.4a2 (MINOR-12 · OQ104): hold ของเอเจนซี่ต่อด้วย holdMinutes ของ AgentSellPolicy ที่ร้านส่งมา (extendAgentHoldInTx) — ไม่ใช้ค่าตั้งของรอบ
  const exp = agentMinutes !== undefined ? new Date(c.clock.now.getTime() + agentMinutes * 60_000) : holdExpiresAt(h.purpose, requirePolicy(policies, g, h.departureId).durations, c.clock.now);
  if (!exp) throw new CapacityAbort("STATE_CONFLICT", { reason: "PURPOSE_NOT_EXTENDABLE" });
  const d = await lockDeparture(tx, g, h.departureId); // 1a
  if (!d) throw new CapacityAbort("HOLD_NOT_FOUND");
  if (d.status === "CANCELLED" || d.startsAt.getTime() <= c.clock.now.getTime()) throw new CapacityAbort("SLOT_CLOSED");
  const rows = await tx.$queryRaw<{ id: string }[]>`
    UPDATE "TripHold" SET "expiresAt" = ${exp.toISOString()}::timestamp, "updatedAt" = now()
    WHERE "id" = ${h.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'ACTIVE' AND "expiresAt" > ${c.clock.iso}::timestamp
    RETURNING "id"`;
  if (!rows.length) {
    const cur = await readHold(tx, g, h.id);
    throw new CapacityAbort(!cur ? "HOLD_NOT_FOUND" : cur.status === "CONVERTED" ? "STATE_CONFLICT" : "HOLD_EXPIRED");
  }
  await audit(tx, g, c, "trips.hold.extend", "TripHold", h.id, { expiresAt: exp.toISOString() });
  return { holdId: h.id, expiresAt: exp.toISOString() };
}

// ═══════════════════════ คืน · ย้าย (ใบสั่ง §3.4) ═══════════════════════
export type CountersValue = { departureId: string; capacity: number; sold: number; held: number; reserved: number; status: string; offerFailures?: OfferFailure[] };
const cv = (id: string, k: Counters): CountersValue => ({ departureId: id, capacity: k.capacity, sold: k.sold, held: k.held, reserved: k.reserved, status: k.status });
export const returnInput = z.strictObject({ departureId: ID, qty: QTY, toReserved: z.boolean().optional() }); // คืนมือของพนักงาน (capacity-service) — ไม่รับ bookingId (L1.4a1a MJ-2)
/** TRIPS L1.4a1a ▸ MJ-2: สคีมาของ returnSoldInTx เท่านั้น (ผู้เรียกในโมดูลที่ CAS การจองเป็นยกเลิกแล้ว: refund · cancel-departure · agency-cancel) · bookingId = ทางเตียง (n จากเตียง SOLD) ◂ */
const returnInTxInput = z.strictObject({ departureId: ID, qty: QTY, toReserved: z.boolean().optional(), bookingId: ID.optional() });

export async function returnCoreTx(tx: Tx, g: Gate, c: Ctx, v: z.infer<typeof returnInTxInput>, policies: CapacityPolicies | undefined): Promise<CountersValue> {
  const pol = v.toReserved ? null : departurePolicyOf(policies, g, v.departureId);
  const d = await lockDeparture(tx, g, v.departureId);
  if (!d) throw new CapacityAbort("NOT_FOUND");
  let k: Counters;
  if (v.toReserved) k = await returnSoldToReservedSeatSql(tx, g, d.id, v.qty, c.clock); // L1.4a1a MJ-1: รอบเตียง ⇒ VALIDATION (ด่านในคำสั่ง · ทัวร์ไม่มีคำสั่งเพิ่ม)
  else {
    try {
      k = await returnSoldSeatSql(tx, g, d.id, v.qty, c.clock);
    } catch (e) {
      if (!isBerthAbort(e)) throw e;
      return returnBerthsCoreTx(tx, g, c, d, v.bookingId, pol); // TRIPS L1.4a1a ▸ รอบเตียง: n = เตียง SOLD ของการจอง (B-3) ◂
    }
  }
  const o = await offerNextInTx(tx, g, withCounters(d, k), pol, c.clock, c.offerFailures);
  await audit(tx, g, c, "trips.seat.return", "TripDeparture", d.id, { qty: v.qty, toReserved: v.toReserved === true });
  return cv(d.id, o.dep);
}
/** TRIPS L1.4a1a ▸ คืนหลังขายบนรอบเตียง (ใต้ 1a ของ returnCoreTx): 1c เตียงของ hold CONVERTED ของการจอง → n = count(SOLD) → sold − n → SOLD→FREE ◂ */
async function returnBerthsCoreTx(tx: Tx, g: Gate, c: Ctx, d: DepRow, bookingId: string | undefined, pol: DeparturePolicy | null): Promise<CountersValue> {
  if (!bookingId) throw new CapacityAbort("STATE_CONFLICT", { reason: "BERTH_BOOKING_REQUIRED" });
  const holds = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "TripHold" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${d.id} AND "bookingId" = ${bookingId} AND "status" = 'CONVERTED'
    ORDER BY "id"`;
  const sold = (await lockBerthsTx(tx, g, d.id, { holds: holds.map((h) => h.id) })).filter((u) => u.status === "SOLD"); // 1c
  if (!sold.length) throw new CapacityAbort("STATE_CONFLICT", { reason: "BERTH_NONE_SOLD" });
  const ids = sold.map((u) => u.id);
  const k = await returnSoldSql(tx, g, d.id, ids.length, c.clock);
  await returnBerthsSql(tx, g, d.id, ids);
  const o = await offerNextInTx(tx, g, withCounters(d, k), pol, c.clock, c.offerFailures);
  await berthAudit(tx, g, c, "trips.seat.return", d.id, { qty: ids.length, toReserved: false, bookingId, n: ids.length, unitIds: ids }, "TripDeparture");
  return cv(d.id, o.dep);
}
/** คืนที่ขายแล้วในธุรกรรมของผู้เรียก (T0.6/T0.7 ยกเลิก · A1.4 ส่ง toReserved) · `policies` ไม่บังคับ: ใช้เสนอรายการรอ (ไม่มี ⇒ ไม่เสนอ) */
export async function returnSoldInTx(tx: unknown, ctx: unknown, input: unknown, policies?: CapacityPolicies): Promise<SellResult<CountersValue>> {
  const t = asTx(tx);
  const pc = parseCtx(ctx);
  if (!pc.ok) abortOf(pc);
  const so = staffOnly(pc.c);
  if (so) abortOf(so);
  const p = returnInTxInput.safeParse(input);
  if (!p.success) abortOf(invalidInput(p.error));
  const g = await gateOfTx(t, pc.c);
  if (!g) throw new CapacityAbort("NOT_FOUND");
  return { ok: true, value: withOfferFailures(await returnCoreTx(t, g, pc.c, p.data, policies), pc.c) };
}

export const moveInput = z.strictObject({ fromDepartureId: ID, toDepartureId: ID, qty: QTY }).refine((v) => v.fromDepartureId !== v.toDepartureId, { message: "รอบต้นทางและปลายทางต้องต่างกัน" });
export type MoveValue = { from: CountersValue; to: CountersValue; qty: number; offerFailures?: OfferFailure[] };
/**
 * สินค้าปลายทาง FOR SHARE → ล็อกทั้งสองรอบเรียง id (1a) → ปลายทางตรวจปิดรับของ ctx.channel → ต้นทาง sold − n → ปลายทาง sold + n →
 * เสนอรายการรอของต้นทาง · ผลรวม sold คงที่ · ไม่นับเพดาน (CC :502)
 */
export async function moveCoreTx(tx: Tx, g: Gate, c: Ctx, v: z.infer<typeof moveInput>, policies: CapacityPolicies | undefined): Promise<MoveValue> {
  const polTo = requirePolicy(policies, g, v.toDepartureId);
  const polFrom = departurePolicyOf(policies, g, v.fromDepartureId);
  const to0 = await readDepartureTx(tx, g, v.toDepartureId);
  if (!to0 || !(await readDepartureTx(tx, g, v.fromDepartureId))) throw new CapacityAbort("NOT_FOUND");
  await productGateInTx(tx, g, c, to0);
  const locked = new Map<string, DepRow>();
  for (const id of [v.fromDepartureId, v.toDepartureId].sort()) {
    const d = await lockDeparture(tx, g, id);
    if (!d) throw new CapacityAbort("NOT_FOUND");
    locked.set(id, d);
  }
  const from = locked.get(v.fromDepartureId);
  const to = locked.get(v.toDepartureId);
  if (!from || !to) throw new CapacityAbort("NOT_FOUND");
  const b = blockOf(to, polTo, g.tz, c.channel, c.clock.now, false);
  if (b) throw blockAbort(to, b);
  const kFrom = await returnSoldSeatSql(tx, g, from.id, v.qty, c.clock); // L1.4a1a m-4: ต้นทางเป็นรอบเตียง ⇒ SLOT_CLOSED BERTH_MODE
  const kTo = await moveInSql(tx, g, to.id, v.qty, c.clock);
  const o = await offerNextInTx(tx, g, withCounters(from, kFrom), polFrom, c.clock, c.offerFailures);
  await audit(tx, g, c, "trips.seat.move", "TripDeparture", from.id, { toDepartureId: to.id, qty: v.qty });
  return { from: cv(from.id, o.dep), to: cv(to.id, kTo), qty: v.qty };
}
/**
 * ย้ายในธุรกรรมของผู้เรียก — `policies` บังคับ (ปิดรับของปลายทาง) · ผู้เรียกต้องไม่ถือล็อกแถวรอบใดไว้ก่อน (ฟังก์ชันนี้ล็อกสินค้าแล้วสองรอบเรียง id เอง)
 */
export async function moveSoldInTx(tx: unknown, ctx: unknown, input: unknown, policies: CapacityPolicies): Promise<SellResult<MoveValue>> {
  const t = asTx(tx);
  const pc = parseCtx(ctx);
  if (!pc.ok) abortOf(pc);
  const so = staffOnly(pc.c);
  if (so) abortOf(so);
  const p = moveInput.safeParse(input);
  if (!p.success) abortOf(invalidInput(p.error));
  const g = await gateOfTx(t, pc.c);
  if (!g) throw new CapacityAbort("NOT_FOUND");
  return { ok: true, value: withOfferFailures(await moveCoreTx(t, g, pc.c, p.data, policies), pc.c) };
}

// ═══════════════════════ ครึ่งฝั่งรอบของโควตา (A1.4 เรียก · ใบสั่ง §3.4) ═══════════════════════
const seatsInput = z.strictObject({ departureId: ID, qty: QTY });
type SeatsSql = (tx: Tx, g: Gate, id: string, n: number, clock: Clock) => Promise<Counters>;
async function seatsInTx(tx: unknown, ctx: unknown, input: unknown, stmt: SeatsSql): Promise<SellResult<CountersValue>> {
  const t = asTx(tx);
  const pc = parseCtx(ctx);
  if (!pc.ok) abortOf(pc);
  const so = staffOnly(pc.c);
  if (so) abortOf(so);
  const p = seatsInput.safeParse(input);
  if (!p.success) abortOf(invalidInput(p.error));
  const g = await gateOfTx(t, pc.c);
  if (!g) throw new CapacityAbort("NOT_FOUND");
  const d = await lockDeparture(t, g, p.data.departureId); // 1a
  if (!d) throw new CapacityAbort("NOT_FOUND");
  return { ok: true, value: cv(d.id, await stmt(t, g, d.id, p.data.qty, pc.c.clock)) };
}
/** D.1(7) ครึ่งรอบ: reserved + q ใต้ความจุ (0 แถว ⇒ SOLD_OUT) */
export async function reserveSeatsInTx(tx: unknown, ctx: unknown, input: unknown): Promise<SellResult<CountersValue>> {
  return seatsInTx(tx, ctx, input, reserveSeatsSql);
}
/** D.1(6) ครึ่งรอบ: reserved − q (0 แถว ⇒ STATE_CONFLICT · M-1) · ไม่เสนอรายการรอ (งาน 5 นาทีเป็นตัวสำรอง · A1.4 ตัดสิน) */
export async function unreserveSeatsInTx(tx: unknown, ctx: unknown, input: unknown): Promise<SellResult<CountersValue>> {
  return seatsInTx(tx, ctx, input, unreserveSeatsSql);
}
/** D.1(2) ครึ่งรอบ: held + n, reserved − n (0 แถว ⇒ INSUFFICIENT_ALLOTMENT) */
export async function holdFromReservedInTx(tx: unknown, ctx: unknown, input: unknown): Promise<SellResult<CountersValue>> {
  return seatsInTx(tx, ctx, input, holdFromReservedSql);
}
/** D.1(4) ครึ่งรอบ โควตายังไม่คืน: held − n, reserved + n (0 แถว ⇒ STATE_CONFLICT) */
export async function unholdToReservedInTx(tx: unknown, ctx: unknown, input: unknown): Promise<SellResult<CountersValue>> {
  return seatsInTx(tx, ctx, input, unholdToReservedSql);
}

// ═══════════════════════ Sellable เฟส 1 (CC :338 · N-8 · r2 ข้อ 3) ═══════════════════════
const INTENT = z.object({
  op: z.enum(["HOLD", "CONVERT", "RELEASE", "MOVE"]),
  qtyPublic: z.number().int().min(0).max(QTY_MAX),
  qtyAllot: z.number().int().min(0).max(QTY_MAX),
  allotmentId: ID.optional(),
  unitIds: z.array(ID).max(QTY_MAX).optional(),
  capKey: CAP_KEY.optional(),
});
const ROW = z.object({ layer: z.enum(["1a", "1b", "1c"]), table: z.string().min(1).max(64), id: ID, sortKey: z.string().max(256) });
/**
 * intent ของ trips: ReserveIntent + capKey ของตะกร้า (บังคับเมื่อผู้กระทำสาธารณะ — เพดานถือ) + policies (ผล loadCapacityPolicies — ส่งผ่านเรียก Sellable
 * 4 อาร์กิวเมนต์ได้แน่นอน ไม่พึ่งแคช · r3 N1)
 */
export type TripReserveIntent = ReserveIntent & { capKey?: string; policies?: CapacityPolicies; prior?: number; supplierSale?: unknown };
/** TRIPS S1.2a2a ▸ ธงขายสินค้าผู้ให้บริการจาก intent ดิบ — ต้องเป็นตัว object ที่ลงทะเบียน (true/รูปธงธรรมดา = ปิด) ◂ */
const intentSupplierSale = (intent: unknown, c: Ctx): boolean => intent !== null && typeof intent === "object" && supplierSaleAllows((intent as { supplierSale?: unknown }).supplierSale, c);
function intentPolicies(intent: unknown): CapacityPolicies | undefined {
  const p = intent !== null && typeof intent === "object" ? (intent as { policies?: unknown }).policies : undefined;
  if (p === undefined) return undefined;
  const ok = p !== null && typeof p === "object" && typeof (p as CapacityPolicies).tenantId === "string" && typeof (p as CapacityPolicies).unitId === "string"
    && typeof (p as CapacityPolicies).holdCap === "number" && (p as CapacityPolicies).departures !== null && typeof (p as CapacityPolicies).departures === "object";
  if (!ok) throw new CapacityAbort("VALIDATION", { fields: ["intent.policies"] });
  return p as CapacityPolicies;
}
/**
 * เฟส 1 ทีละแถว (ตะกร้าเรียกตามลำดับ sortCapacityRows หลังชั้น 0 = SellBasket + acquireHoldCapInTx) —
 * HOLD = ตรวจเดียวกับ placeHold (phase1HoldInTx: สินค้า/ตัวเลือก · ปิดรับ/หยุดขาย/สถานะของ ctx.channel · เพดานของ capKey แบบไม่รอ) แล้ว D.1(1) ด้วย qtyPublic
 * qtyAllot > 0 ⇒ FORBIDDEN AGENCY_NOT_ENABLED (จน A1.4 มีแถวโควตา) · CONVERT/RELEASE/MOVE = SELECT … FOR UPDATE อย่างเดียว
 * ค่าตั้ง: intent.policies → `policies` (ตัวที่ 5) → แคชที่ capacityRowsOf/loadCapacityPolicies เติมไว้ก่อน tx — ไม่มี ⇒ VALIDATION POLICIES_REQUIRED (retryable)
 * ตะกร้าหลายสินค้า (T0.6): หลังชั้น 0 ให้ล็อกสินค้าทุกตัวของตะกร้าด้วย assertProductSellableInTx เรียง id ก่อนเฟส 1 (การขอ SHARE ซ้ำในแถวที่ถืออยู่ไม่รอ)
 * ปฏิเสธ ⇒ โยน CapacityAbort
 */
export async function reserveInTx(tx: unknown, ctx: unknown, rows: unknown, intent: unknown, policies?: CapacityPolicies): Promise<SellResult<Reservation>> {
  const t = asTx(tx);
  policies = intentPolicies(intent) ?? policies;
  const pc = parseCtx(ctx);
  if (!pc.ok) abortOf(pc);
  const c = pc.c;
  const pr = z.array(ROW).min(1).max(QTY_MAX).safeParse(rows);
  if (!pr.success) abortOf(invalidInput(pr.error));
  const pi = INTENT.extend({ prior: z.number().int().min(0).max(2_147_483_647).optional() }).safeParse(intent);
  if (!pi.success) abortOf(invalidInput(pi.error));
  const it = pi.data;
  if (it.qtyAllot > 0) throw new CapacityAbort("FORBIDDEN", { reason: "AGENCY_NOT_ENABLED" });
  if (it.op === "HOLD" && it.qtyPublic === 0) abortOf(sellFail("VALIDATION", { fields: ["qtyPublic"] }));
  let capHash: string | null = null;
  if (it.op === "HOLD" && isPublic(c)) {
    if (!it.capKey || !BASKET_CAP.test(it.capKey)) abortOf(sellFail("VALIDATION", { fields: ["capKey"] }));
    capHash = holdCapKeyHash(it.capKey);
  }
  const g = await gateOfTx(t, c);
  if (!g) throw new CapacityAbort("NOT_FOUND");
  // TRIPS L1.4a1b ▸ ทางเตียง (§3.4 · MJ-3): intent มี unitIds หรือมีแถว 1c ⇒ 1a = ล็อก+ด่าน (ไม่แตะตัวนับ) · 1c = ล็อกอย่างเดียว ◂
  const sorted = sortCapacityRows(pr.data);
  const berth = (it.unitIds?.length ?? 0) > 0 || sorted.some((r) => r.layer === "1c");
  if (berth) return reserveBerthRowsTx(t, g, c, sorted, it, policies);
  let slotId = "";
  for (const r of sorted) {
    if (r.table !== "TripDeparture") throw new CapacityAbort("KIND_NOT_SUPPORTED");
    if (it.op === "HOLD") {
      const policy = requirePolicy(policies, g, r.id);
      const cap = capHash ? { hash: capHash, limit: requireHoldCap(policies, g), lock: "TRY" as const } : undefined;
      const res = await phase1HoldInTx(t, g, c, { departureId: r.id, qty: it.qtyPublic, policy, cap, prior: it.prior, supplierSale: intentSupplierSale(intent, c) });
      if ("dup" in res) throw new CapacityAbort("STATE_CONFLICT");
      slotId = res.dep.id;
    } else {
      const d = await lockDeparture(t, g, r.id); // 1a
      if (!d) throw new CapacityAbort("NOT_FOUND");
      slotId = d.id;
    }
  }
  return { ok: true, value: { kind: "TRIP", slotId, qtyPublic: it.qtyPublic, qtyAllot: 0, unitIds: it.unitIds ?? [] } };
}

/**
 * TRIPS L1.4a1b ▸ reserveInTx ทางเตียง: ช่องทาง STAFF+COUNTER → แถว 1a: lockDepartureWithPlan (เติมชุด LOCK_ORDER) · ไม่ใช่เตียง ⇒ NOT_BERTH_MODE · blockOf →
 * แถว 1c (TripUnit): อ่าน departureId ของ id (ไม่ล็อก) → ทุกรอบต้องถือ 1a ทางเตียงใน tx นี้แล้ว (ไม่งั้น LOCK_ORDER) → ล็อกคำสั่งเดียวต่อรอบ ORDER BY sortKey,id ·
 * ไม่แตะตัวนับ/สถานะเตียง (FREE→HELD + ตัวนับ = holdBerthsForBasketInTx หลังแถว 1c สุดท้ายของตะกร้า · CC N-8 ORACLE-EDIT) · Reservation.unitIds = เตียงของบรรทัด ◂
 */
async function reserveBerthRowsTx(t: Tx, g: Gate, c: Ctx, rows: readonly { layer: string; table: string; id: string; sortKey: string }[], it: z.infer<typeof INTENT>, policies: CapacityPolicies | undefined): Promise<SellResult<Reservation>> {
  assertBerthChannel(c, "BERTH"); // TRIPS L1.5a1a ▸ intent ไม่มีรูปบรรทัด ⇒ เปิดเฉพาะช่องที่เปิดทุก mode (ทาง Sellable ของ PUBLIC = a1b) ◂
  let slotId = "";
  const units: string[] = [];
  for (const r of rows) {
    if (r.layer === "1a") {
      if (r.table !== "TripDeparture") throw new CapacityAbort("KIND_NOT_SUPPORTED");
      const d = await lockDepartureWithPlan(t, g, r.id); // 1a
      if (!d) throw new CapacityAbort("NOT_FOUND");
      if (!d.deckPlanVersionId) throw new CapacityAbort("VALIDATION", { reason: "NOT_BERTH_MODE" });
      const b = blockOf(d, requirePolicy(policies, g, d.id), g.tz, c.channel, c.clock.now, false);
      if (b) throw blockAbort(d, b);
      slotId = d.id;
    } else if (r.layer === "1c") {
      if (r.table !== "TripUnit") throw new CapacityAbort("KIND_NOT_SUPPORTED");
      units.push(r.id);
    } else throw new CapacityAbort("KIND_NOT_SUPPORTED");
  }
  if (units.length) {
    const ids = [...new Set(units)];
    const deps = await t.$queryRaw<{ id: string; departureId: string }[]>`
      SELECT "id", "departureId" FROM "TripUnit" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "id" = ANY(${ids}::text[])`;
    if (deps.length !== ids.length) throw new CapacityAbort("NOT_FOUND");
    const byDep = new Map<string, string[]>();
    for (const u of deps) byDep.set(u.departureId, [...(byDep.get(u.departureId) ?? []), u.id]);
    for (const dep of [...byDep.keys()].sort()) if (!berthLockedIn(t, dep)) throw new CapacityAbort("STATE_CONFLICT", { reason: "LOCK_ORDER" });
    for (const dep of [...byDep.keys()].sort()) {
      const want = byDep.get(dep) ?? [];
      const locked = await t.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "TripUnit" WHERE "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ${dep} AND "id" = ANY(${want}::text[])
        ORDER BY "sortKey", "id" FOR UPDATE`; // 1c
      if (locked.length !== want.length) throw new CapacityAbort("NOT_FOUND");
      if (!slotId) slotId = dep;
    }
  }
  // รอบแก้ m-4: ทางนี้ไม่แตะตัวนับ ⇒ คืน qtyPublic 0 (ไม่ให้ผู้เรียกในอนาคตเชื่อว่า "ปรับตัวนับแล้ว" แล้ว INSERT hold ที่ไม่มีตัวนับ/เตียง HELD · ขายซ้อนเงียบ)
  //   การปฏิเสธทั้งทาง (KIND_NOT_SUPPORTED) ชนข้อสอบ R-2 R-4 ที่ตรึง ok ⇒ ไม่ทำ (รายงานผู้คุม)
  return { ok: true, value: { kind: "TRIP", slotId, qtyPublic: 0, qtyAllot: 0, unitIds: it.unitIds ?? [] } };
}

const capInput = z.strictObject({ capKey: CAP_KEY, mode: z.enum(["HOLDS", "SEATS"]), add: z.number().int().min(0).max(2_147_483_647), limit: z.number().int().min(0).max(2_147_483_647) });
/** ชั้น 0 (เรียกก่อนทุกล็อกอื่นของ tx): advisory lock ของ capKey แล้วนับ ACTIVE ที่ยังไม่หมดเวลา (HOLDS = แถว · SEATS = Σ qty) · count + add > limit ⇒ HOLD_LIMIT */
export async function acquireHoldCapInTx(tx: unknown, ctx: unknown, input: unknown): Promise<SellResult<{ count: number }>> {
  const t = asTx(tx);
  const pc = parseCtx(ctx);
  if (!pc.ok) abortOf(pc);
  const p = capInput.safeParse(input);
  if (!p.success) abortOf(invalidInput(p.error));
  const v = p.data;
  const h = holdCapKeyHash(v.capKey);
  await lockCap(t, h);
  const n = await countCap(t, pc.c.tenantId, h, pc.c.clock);
  const count = v.mode === "HOLDS" ? n.holds : n.seats;
  if (count + v.add > v.limit) throw new CapacityAbort("HOLD_LIMIT", { count, limit: v.limit });
  return { ok: true, value: { count } };
}

const rekeyInput = z.strictObject({ holdIds: z.array(ID).min(1).max(QTY_MAX), contactKey: CAP_KEY });
/**
 * ตรวจเพดานซ้ำด้วยผู้ติดต่อตอน confirm (D.6 :500 · T0.6 เรียก "ก่อน" ล็อกอื่นของ tx — เป็นชั้น 0 · ก่อน convertHoldInTx เสมอ: หลังแปลงแล้ว hold ไม่ ACTIVE จึง rekey ไม่ได้):
 * เฉพาะ hold สาธารณะ (purpose PAYMENT ช่องทางสาธารณะ) ของหน่วยนี้ · อื่น/หน่วยอื่น ⇒ HOLD_NOT_FOUND (r2 ข้อ 8)
 * นับของ contact (ไม่รวม holdIds) + |holdIds| > X10 ⇒ HOLD_LIMIT ไม่แก้อะไร · X10 จาก `policies` (หรือแคช) — ไม่มี ⇒ VALIDATION POLICIES_REQUIRED
 */
export async function rekeyHoldsToContactInTx(tx: unknown, ctx: unknown, input: unknown, policies: CapacityPolicies): Promise<SellResult<{ holdIds: string[] }>> {
  const t = asTx(tx);
  const pc = parseCtx(ctx);
  if (!pc.ok) abortOf(pc);
  const p = rekeyInput.safeParse(input);
  if (!p.success) abortOf(invalidInput(p.error));
  const c = pc.c;
  const ids = [...new Set(p.data.holdIds)].sort();
  const g = await gateOfTx(t, c);
  if (!g) throw new CapacityAbort("HOLD_NOT_FOUND");
  const limit = requireHoldCap(policies, g);
  const h = holdCapKeyHash(p.data.contactKey);
  await lockCap(t, h);
  const mine = await t.$queryRaw<{ id: string; status: string; expiresAt: Date }[]>`
    SELECT "id", "status", "expiresAt" FROM "TripHold"
    WHERE "id" = ANY(${ids}::text[]) AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "purpose" = 'PAYMENT' AND "channel" = ANY(${[...PUBLIC_CHANNELS]}::text[])`;
  if (mine.length !== ids.length) throw new CapacityAbort("HOLD_NOT_FOUND");
  const rows = await t.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS "n" FROM "TripHold"
    WHERE "tenantId" = ${g.tenantId} AND "capKeyHash" = ${h} AND "status" = 'ACTIVE' AND "expiresAt" > ${c.clock.iso}::timestamp AND NOT ("id" = ANY(${ids}::text[]))`;
  const count = rows[0]?.n ?? 0;
  if (count + ids.length > limit) throw new CapacityAbort("HOLD_LIMIT", { count, limit });
  const upd = await t.$queryRaw<{ id: string }[]>`
    UPDATE "TripHold" SET "capKeyHash" = ${h}, "updatedAt" = now()
    WHERE "id" = ANY(${ids}::text[]) AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'ACTIVE' AND "expiresAt" > ${c.clock.iso}::timestamp
    RETURNING "id"`;
  if (upd.length !== ids.length) throw new CapacityAbort("HOLD_EXPIRED");
  return { ok: true, value: { holdIds: ids } };
}

// ═══════════════════════ ตัวกวาด (CC §D.4 · ตัวห่อใน capacity-service · งานใน jobs.ts) ═══════════════════════
type ExpiredHold = { id: string; departureId: string; qtyPublic: number; qtyAllot: number; bookingId: string | null; channel: string; purpose: string; allotmentId: string | null; agentAccountId: string | null; unitIds: string[] };
export type SweepGroup = { departureId: string; holdIds: readonly string[] };
/**
 * หลายรอบของหน่วยเดียวในธุรกรรมเดียว (r2 ข้อ 12 · throughput): 1a ล็อกทุกรอบเรียง id (คำสั่งเดียว) → 2a CAS hold ที่ครบกำหนดจริงทั้งหมด
 * (ACTIVE ∧ expiresAt ≤ now — เวลาที่เก็บในแถว · ไม่พึ่งค่าตั้ง · r2 ข้อ 7) → คืนตัวนับ "คำสั่งเดียวต่อรอบ" ด้วยผลรวมของแถวที่ CAS ได้ →
 * 2a′ ข้อเสนอของ hold เหล่านั้น ⇒ EXPIRED → เสนอคนถัดไป (2a/2a′ · เฉพาะรอบที่มีค่าตั้ง · ไม่มีวันทำให้ tx ล้ม) →
 * 2b การจอง HOLD|PENDING ⇒ EXPIRED (CAS · เรียง id) → 2g คำขอผู้ให้บริการของการจองเหล่านั้น → 2h outbox + audit · ซ้อนกัน = ผลเดียว (X5) · รอบที่ไม่พบ = `missing`
 */
export async function sweepDeparturesTx(tx: Tx, g: Gate, groups: readonly SweepGroup[], policies: CapacityPolicies | undefined, clock: Clock): Promise<{ expired: number; offered: number; departures: number; missing: string[]; offerFailures: OfferFailure[] }> {
  const offerFailures: OfferFailure[] = [];
  const depIds = [...new Set(groups.map((x) => x.departureId))].sort();
  const locked = await tx.$queryRaw<BerthDepRow[]>`
    SELECT ${DEP_COLS}, d."deckPlanVersionId"
    FROM "TripDeparture" d WHERE d."id" = ANY(${depIds}::text[]) AND d."tenantId" = ${g.tenantId} AND d."unitId" = ${g.unitId} ORDER BY d."id" FOR UPDATE`;
  const byId = new Map<string, DepRow>(locked.map((d) => [d.id, d]));
  const berthDeps = new Set(locked.filter((d) => d.deckPlanVersionId).map((d) => d.id)); // L1.4a1a รอบเตียงในชุด
  const missing = depIds.filter((id) => !byId.has(id));
  const ids = [...new Set(groups.filter((x) => byId.has(x.departureId)).flatMap((x) => x.holdIds))].sort();
  if (!ids.length) return { expired: 0, offered: 0, departures: 0, missing, offerFailures };
  const allots = await lockAllotsOfHoldsTx(tx, g, [...byId.keys()], ids); // TRIPS A1.4a1 ▸ 1b โควตาที่ hold ในชุดอ้าง เรียง id (§4.1) ◂
  for (const id of [...berthDeps].sort()) {
    const hs = [...new Set(groups.filter((x) => x.departureId === id).flatMap((x) => x.holdIds))].sort();
    if (hs.length) await lockBerthsTx(tx, g, id, { holds: hs }); // L1.4a1a 1c ก่อน CAS
  }
  // TRIPS L1.4a1b ▸ m-7: CAS ต่อกลุ่ม — hold ต้องอยู่ในรอบของกลุ่มที่อ้าง (กลุ่มเดียวกับที่ล็อก 1c) · อยู่ผิดกลุ่ม ⇒ ไม่ถูกกวาดลอย ๆ (คำสั่งเดียวเท่าเดิม) ◂
  const pairs = groups.filter((x) => byId.has(x.departureId)).flatMap((x) => x.holdIds.map((h) => [h, x.departureId] as const));
  const cas = await tx.$queryRaw<ExpiredHold[]>`
    UPDATE "TripHold" SET "status" = 'EXPIRED', "updatedAt" = now()
    WHERE "id" = ANY(${ids}::text[]) AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "departureId" = ANY(${[...byId.keys()]}::text[])
      AND ("id", "departureId") IN (SELECT * FROM unnest(${pairs.map((x) => x[0])}::text[], ${pairs.map((x) => x[1])}::text[]))
      AND "status" = 'ACTIVE' AND "expiresAt" <= ${clock.iso}::timestamp
    RETURNING "id", "departureId", "qtyPublic", "qtyAllot", "bookingId", "channel", "purpose", "allotmentId", "agentAccountId", "unitIds"`;
  if (!cas.length) return { expired: 0, offered: 0, departures: 0, missing, offerFailures };
  const totals = new Map<string, number>();
  for (const h of cas) totals.set(h.departureId, (totals.get(h.departureId) ?? 0) + h.qtyPublic + h.qtyAllot);
  const after = new Map<string, DepRow>();
  for (const id of [...totals.keys()].sort()) {
    const d = byId.get(id);
    if (!d) continue;
    after.set(id, withCounters(d, await releaseHeldSeatsTx(tx, g, id, cas.filter((h) => h.departureId === id), allots, clock)));
    const bh = cas.filter((h) => h.departureId === id && h.unitIds.length);
    if (bh.length) {
      if (!berthDeps.has(id)) throw new CapacityAbort("STATE_CONFLICT", { reason: "BERTH_HELD_MISMATCH" }, "BERTH_HELD_MISMATCH");
      await releaseBerthsSql(tx, g, id, bh.map((h) => h.id), bh.reduce((n, h) => n + h.unitIds.length, 0)); // L1.4a1a HELD → FREE (B-1)
    }
  }
  await settleOfferRows(tx, g, cas.filter((h) => h.purpose === "WAITLIST_OFFER").map((h) => h.id), "EXPIRED");
  await settleRequestsTx(tx, g, cas.filter((h) => h.purpose === "AGENT_REQUEST").map((h) => h.id), "EXPIRED"); // 2a′ (Q-3)
  let offered = 0;
  for (const [id, d] of [...after.entries()].sort(([a], [b]) => (a < b ? -1 : 1))) {
    offered += (await offerNextInTx(tx, g, d, departurePolicyOf(policies, g, id), clock, offerFailures)).offered.length;
  }
  const evts: Evt[] = cas.map((h) => holdEvt("trips.hold.expired", { id: h.id, departureId: h.departureId, qty: h.qtyPublic + h.qtyAllot, channel: h.channel, agentAccountId: h.agentAccountId }));
  const depOfBooking = new Map(cas.filter((h) => h.bookingId).map((h) => [h.bookingId as string, h.departureId]));
  const bookingIds = [...depOfBooking.keys()].sort();
  if (bookingIds.length) {
    const bs = await tx.$queryRaw<{ id: string; channel: string; grossSatang: number; payableSatang: number | null; agentAccountId: string | null; supplier: boolean }[]>`
      WITH "locked" AS (
        SELECT "id" FROM "TripBooking" WHERE "id" = ANY(${bookingIds}::text[]) AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" IN ('HOLD', 'PENDING')
        ORDER BY "id" FOR UPDATE
      )
      UPDATE "TripBooking" b SET "status" = 'EXPIRED', "version" = b."version" + 1, "updatedAt" = now()
      FROM "locked" WHERE b."id" = "locked"."id" AND b."status" IN ('HOLD', 'PENDING')
      RETURNING b."id", b."channel", b."grossSatang", (b."policySnapshot"->'totals'->>'payableSatang')::int AS "payableSatang", b."agentAccountId", (b."policySnapshot"->'supplier') IS NOT NULL AS "supplier"`; // TRIPS T0.7 ▸ ยอด payable จาก snapshot (§9.4) ◂
    await closeSupplierRequestsInTx(tx, g, bs.filter((b) => b.supplier).map((b) => b.id), "EXPIRED", clock.now); // TRIPS S1.2a2b ▸ 2g ครั้งเดียวทั้งชุด ก่อน outbox ◂
    for (const b of bs.sort((x, y) => (x.id < y.id ? -1 : 1))) {
      evts.push({
        type: "trips.booking.expired",
        key: b.id,
        payload: { bookingId: b.id, unitId: g.unitId, departureId: depOfBooking.get(b.id) ?? null, status: "EXPIRED", channel: b.channel, amountSatang: b.payableSatang ?? b.grossSatang, ...(b.agentAccountId ? { agentAccountId: b.agentAccountId } : {}) },
      });
    }
  }
  await emit(tx, g, evts);
  await tx.auditLog.createMany({
    data: [...totals.entries()].map(([id, qty]) => ({
      tenantId: g.tenantId,
      unitId: g.unitId,
      actorType: "SYSTEM" as const,
      actorId: null,
      action: "trips.hold.expire",
      targetType: "TripDeparture",
      targetId: id,
      after: { expired: cas.filter((h) => h.departureId === id).length, qty },
    })),
  });
  return { expired: cas.length, offered, departures: totals.size, missing, offerFailures };
}

// ═══════════════════════ รายการรอ (ส่วนในธุรกรรม · wrapper อยู่ waitlist.ts) ═══════════════════════
export type WaitRow = { id: string; departureId: string; status: string; qty: number; offerHoldId: string | null; offerExpiresAt: Date | null; createdAt: Date };
export async function readWait(db: Tx, g: Gate, id: string): Promise<WaitRow | null> {
  const rows = await db.$queryRaw<WaitRow[]>`
    SELECT "id", "departureId", "status", "qty", "offerHoldId", "offerExpiresAt", "createdAt" FROM "TripWaitlist"
    WHERE "id" = ${id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId}`;
  return rows[0] ?? null;
}
function isUniqueViolation(e: unknown): boolean {
  const seen = new Set<unknown>();
  const stack: unknown[] = [e];
  let depth = 0;
  while (stack.length && depth++ < 32) {
    const cur = stack.pop();
    if (!cur || typeof cur !== "object" || seen.has(cur)) continue;
    seen.add(cur);
    const o = cur as Record<string, unknown>;
    if (o.code === "23505" || o.originalCode === "23505") return true;
    if (typeof o.message === "string" && /duplicate key value|unique constraint/i.test(o.message)) return true;
    if (o.cause) stack.push(o.cause);
    if (o.meta && typeof o.meta === "object") stack.push(o.meta);
  }
  return false;
}

/** ฝากชื่อใต้ล็อกรอบ · createdAt เพิ่มขึ้นเคร่งต่อรอบ (GREATEST(clock_timestamp(), ล่าสุด + 1 ms) · r2 ข้อ 12: FIFO ไม่พึ่ง id สุ่ม) */
export async function joinWaitlistTx(tx: Tx, g: Gate, c: Ctx, v: { departureId: string; qty: number; partyId: string }, pol: DeparturePolicy): Promise<{ id: string; duplicated: boolean }> {
  const d = await lockDepartureWithPlan(tx, g, v.departureId); // 1a (+ ผังเรือ ในคำสั่งเดียว)
  if (!d) throw new CapacityAbort("NOT_FOUND");
  if (d.deckPlanVersionId) throw berthModeAbort(); // L1.3a1 M5 · รอบ 2 ข้อ 2: ก่อนด่านสถานะอื่น
  const mine = async () =>
    (
      await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "TripWaitlist"
        WHERE "departureId" = ${d.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "partyId" = ${v.partyId} AND "status" IN ('WAITING', 'OFFERED')
        ORDER BY "createdAt", "id" LIMIT 1`
    )[0];
  const existing = await mine();
  if (existing) return { id: existing.id, duplicated: true };
  if (d.status !== "OPEN" && d.status !== "GUARANTEED" && d.status !== "FULL") throw new CapacityAbort("SLOT_CLOSED");
  const b = blockOf(d, pol, g.tz, WAITLIST_CHANNEL, c.clock.now, true);
  if (b === "STARTED" || b === "CUTOFF") throw new CapacityAbort("CUTOFF_PASSED");
  if (b !== null) throw new CapacityAbort("SLOT_CLOSED");
  const left = publicLeftOf(d);
  if (left >= v.qty) throw new CapacityAbort("STATE_CONFLICT", { publicLeft: left });
  const id = newId("tw_");
  let inserted = 0;
  await tx.$executeRaw`SAVEPOINT trips_t04_join`;
  try {
    // TRIPS S1.1a1 r1 ▸ รอบของสินค้าผู้ให้บริการ ⇒ ไม่เขียนแถว (NOT EXISTS ในคำสั่งเดิม · ไม่เพิ่มคำสั่ง SQL · ไม่ล็อกสินค้าหลังล็อกรอบ) แล้วปฏิเสธรหัสเดียวกับทางขายด้านล่าง
    //   สินค้าของร้านเองผลเดิมทุกบิต · S1.2 ถอด ◂
    inserted = (
      await tx.$queryRaw<{ id: string }[]>`
      INSERT INTO "TripWaitlist" ("id", "tenantId", "unitId", "departureId", "partyId", "channel", "qty", "status", "createdAt", "updatedAt")
      SELECT ${id}, ${g.tenantId}, ${g.unitId}, ${d.id}, ${v.partyId}, ${WAITLIST_CHANNEL}, ${v.qty}, 'WAITING',
        GREATEST(clock_timestamp()::timestamp(3), (SELECT max("createdAt") + interval '1 millisecond' FROM "TripWaitlist" WHERE "departureId" = ${d.id} AND "tenantId" = ${g.tenantId})), clock_timestamp()
      WHERE NOT EXISTS (SELECT 1 FROM "TripProduct" p WHERE p."id" = ${d.productId} AND p."tenantId" = ${g.tenantId} AND p."sourceKind" = 'SUPPLIER')
      RETURNING "id"`
    ).length;
    await tx.$executeRaw`RELEASE SAVEPOINT trips_t04_join`;
  } catch (e) {
    await tx.$executeRaw`ROLLBACK TO SAVEPOINT trips_t04_join`;
    await tx.$executeRaw`RELEASE SAVEPOINT trips_t04_join`;
    if (!isUniqueViolation(e)) throw e;
    const again = await mine(); // unique บางส่วน (departureId, partyId) = ด่านสุดท้าย ⇒ แถวเดิม
    if (again) return { id: again.id, duplicated: true };
    throw new CapacityAbort("STATE_CONFLICT");
  }
  if (inserted === 0) throw new CapacityAbort(publicRule(c) ? "NOT_FOUND" : "SLOT_CLOSED", supplierGateDetails(c, "SUPPLIER_NOT_WIRED")); // S1.1a1 r1: สินค้าผู้ให้บริการ (S1.2 ถอด)
  await audit(tx, g, c, "trips.waitlist.join", "TripWaitlist", id, { departureId: d.id, qty: v.qty });
  return { id, duplicated: false };
}

export type ExitValue = { waitlistId: string; status: string; offered: string[] };
/** 1a ล็อกรอบ → (มีข้อเสนอ) 2a ปล่อย hold ของข้อเสนอ + แถวรายการรอ → 2a′ CAS แถว (ตรวจจำนวนแถว) → เสนอคนถัดไปในทีเดียวกัน */
export async function exitWaitlistTx(tx: Tx, g: Gate, c: Ctx, waitlistId: string, mode: "LEAVE" | "DECLINE", pol: DeparturePolicy | null): Promise<ExitValue> {
  const w0 = await readWait(tx, g, waitlistId);
  if (!w0) throw new CapacityAbort("NOT_FOUND");
  const d = await lockDeparture(tx, g, w0.departureId); // 1a
  if (!d) throw new CapacityAbort("NOT_FOUND");
  const w = await readWait(tx, g, waitlistId); // อ่านใต้ล็อกรอบ (ทุกผู้เขียนรายการรอล็อกรอบก่อน)
  if (!w) throw new CapacityAbort("NOT_FOUND");
  const allowed = mode === "DECLINE" ? ["OFFERED"] : ["WAITING", "OFFERED"];
  if (!allowed.includes(w.status)) throw new CapacityAbort("STATE_CONFLICT");
  const to = mode === "DECLINE" ? "DECLINED" : "CANCELLED";
  let dep: DepRow = d;
  let settled = false;
  if (w.status === "OFFERED" && w.offerHoldId) {
    const r = await releaseLockedHold(tx, g, c, d, w.offerHoldId, mode === "DECLINE" ? "ลูกค้าปฏิเสธข้อเสนอจากรายการรอ" : "ลูกค้าออกจากรายการรอ", to);
    dep = r.dep;
    settled = r.released;
  }
  if (!settled) {
    const upd = await tx.$queryRaw<{ id: string }[]>`
      UPDATE "TripWaitlist" SET "status" = ${to}, "updatedAt" = now()
      WHERE "id" = ${w.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = ${w.status}
      RETURNING "id"`;
    expectRows(upd, "STATE_CONFLICT");
  }
  const o = await offerNextInTx(tx, g, dep, pol, c.clock, c.offerFailures);
  await audit(tx, g, c, "trips.waitlist.leave", "TripWaitlist", w.id, { departureId: d.id, status: to });
  return { waitlistId: w.id, status: to, offered: o.offered };
}

export type OfferResult = { offered: string[]; expired: number };
/** ใต้ล็อกรอบ: รอบยกเลิก/เริ่มแล้ว (ทุกสถานะ)/ปิดรับ WEB ⇒ WAITING → EXPIRED · ไม่งั้นเสนอ FIFO เคร่ง */
export async function offerWaitlistTx(tx: Tx, g: Gate, c: Ctx, departureId: string, pol: DeparturePolicy | null): Promise<OfferResult> {
  const d = await lockDepartureWithPlan(tx, g, departureId); // 1a (+ ผังเรือ ในคำสั่งเดียว)
  if (!d) throw new CapacityAbort("NOT_FOUND");
  if (d.deckPlanVersionId) throw berthModeAbort(); // L1.3a1 M5 · รอบ 2 ข้อ 2: ก่อนด่านสถานะอื่น
  const started = d.startsAt.getTime() <= c.clock.now.getTime();
  const b = pol ? blockOf(d, pol, g.tz, WAITLIST_CHANNEL, c.clock.now, true) : null;
  if (d.status === "CANCELLED" || started || b === "STARTED" || b === "CUTOFF") {
    const ex = await tx.$queryRaw<{ id: string }[]>`
      UPDATE "TripWaitlist" SET "status" = 'EXPIRED', "updatedAt" = now()
      WHERE "departureId" = ${d.id} AND "tenantId" = ${g.tenantId} AND "unitId" = ${g.unitId} AND "status" = 'WAITING'
      RETURNING "id"`;
    return { offered: [], expired: ex.length };
  }
  const o = await offerNextInTx(tx, g, d, pol, c.clock, c.offerFailures);
  if (o.offered.length) await audit(tx, g, c, "trips.waitlist.offer", "TripDeparture", d.id, { offered: o.offered.length });
  return { offered: o.offered, expired: 0 };
}
// TRIPS A1.4a1 ▸ คำสั่ง SQL ฝั่งรอบให้ quota.ts (ส่งออกระหว่างไฟล์ใน modules/trips/ เท่านั้น · ไม่ผ่าน index.ts · §1.9) ◂
export { releaseSeatsSql, unholdToReservedSql, reserveSeatsSql, unreserveSeatsSql, returnSoldSql, returnSoldToReservedSql };
// ── /T0.4 capacity ──
