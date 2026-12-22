// ─────────────────────────────────────────────────────────────
// platform/trips-book.ts — เส้นจองทัวร์หน้าสาธารณะ `/book/[shop]` ฝั่งเซิร์ฟเวอร์ · RUN TRIPS W1.2a (ใบสั่ง ledger/trips-briefs/W1.2.md §3.2 §4)
//
// เลือกคน/รับส่ง/เสริม (ยอดจากบริการราคา) → ถือที่ (holdTrips) → หน้ายืนยัน → ยืนยัน (confirmTrips) → หน้าการจอง (QR ยอดล็อก / วอเชอร์)
//
// 🔴 ไม่ต้องล็อกอิน ⇒ ผู้เรียกไม่น่าไว้ใจทุกช่อง · ทุกฟังก์ชันไม่ throw (อินพุตทุกรูป ⇒ ผลที่มีรหัส) · ไม่สะท้อนค่าที่ส่งมา
// 🔴 ลำดับด่าน (§4): กุญแจเครื่อง (ไม่ถามฐาน) → ร้าน/สินค้า (ไม่พบ = ถังเดาของ W1.1) → ถังอ่าน **คำสั่ง SQL เดียว** ปิดเมื่อพัง
//    → ปุ่มจองเปิดไหม (ค่าตั้งร้าน) → ฟอร์ม (nonce · ยอดที่เห็น · ผู้จอง) → ref → id → (ถือ) ถังถือ+ถังต่อรอบ คำสั่งเดียว → บริการ
//    ฟอร์มผิด/ด่านล่ม ⇒ ไม่เรียกบริการ ⇒ ไม่มีที่ถือ ไม่มีการจอง ไม่มี Party ใหม่
// 🔴 เงิน: สตางค์จำนวนเต็ม · ยอดทุกตัวมาจาก quoteTripLine/quoteTrips (ก่อนจอง) · snapshot ของการจอง (หลังจอง) · tripPaymentIntent (QR)
//    บรรทัด VAT (ร้านคิดภาษีเพิ่ม) = payable − Σ บรรทัดอื่น คิดที่นี่ที่เดียว (มติ R16 ข้อ 3) — จอห้ามคิด
// 🔴 ไม่มี id ภายในออกจากไฟล์นี้: ref สาธารณะ = HMAC มีกุญแจ · token ตะกร้า/การเลือก (`sel`) เซ็นด้วยกุญแจ · ไม่มีกุญแจ ⇒ ปิด (ไม่มีสูตรสำรอง)
// 🔴 ไม่บันทึก log/ops ที่มีข้อมูลผู้จอง · คีย์ถังมีแค่ร้าน/รอบ/กุญแจเครื่อง
// ─────────────────────────────────────────────────────────────
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { Prisma } from "@prisma/client";
import QRCode from "qrcode";
import { prisma } from "@/lib/core/db";
import { rateBucketCte } from "@/lib/core/rate-limit-db";
import { resolveSettings } from "@/lib/core/settings";
import {
  basketAttributionOf, // TRIPS A1.8a ◂
  bookingLinkBrandOf, // TRIPS A1.8b ◂
  linkBrandOf, // TRIPS A1.8b ◂
  bookingPublicToken,
  confirmTrips,
  findBookBasket,
  findBookDepCancel, // TRIPS T1.6b ◂
  findBookReservation,
  findBookSelfFacts,
  getAvailability,
  holdTrips,
  lateStateOf, // TRIPS W1.4b ◂
  findFirstBerthMonth, // TRIPS L1.5b2 ◂
  loadBookBerthRange, // TRIPS L1.5a2 ◂
  loadBookCabins, // TRIPS L1.5a1b ◂
  loadBookReservationLa, // TRIPS L1.5a2 ◂
  loadBookCatalog,
  loadBookDay,
  loadBookDeparture,
  loadBookingCabinIds, // TRIPS L1.5a1b ◂
  outstandingOf,
  loadPricingInput, // TRIPS W1.5c ◂
  quoteTripLine,
  quoteTrips,
  resolveTripPrice, // TRIPS W1.5c ◂
  releaseHold,
  tripPaymentIntent,
  tripsHhmm,
  utcToLocal,
  type BookBerthDepRow, // TRIPS L1.5a2 ◂
  type BookCabinRow, // TRIPS L1.5a2 ◂
  type BookCatalog,
  type BookDaySlot,
  type BookDepartureRow,
  type BookReservationRow,
} from "@/lib/modules/trips/public";
import { localize, type I18nText } from "@/lib/modules/trips/products-core"; // TRIPS L1.5b1 ▸ ไฟล์บริสุทธิ์ (ตัวเลือกภาษาเดียวกับหน้าทัวร์) ◂
import { bookBrandOf, bookCabinRef, bookFullOf, bookLinkOf, bookMiss, bookPublicRef, bookSaleState, bookSlotToken, bookVisibleLiveaboard, bookVisibleProduct, offsetMinOf, resolveBookShop, resolveBookStaff, type BookShop } from "./trips-public";
import { BOOK_CODE_RE, BOOK_LIMITER_DOWN_RETRY_SEC, BOOK_READ_LIMIT, BOOK_SLOT_TOKEN_RE, bookLocaleOf, cancelRowsOf, isBookYmd, type BookBrandVM, type BookCancelRow, type BookLocale, type BookText } from "./trips-public-core";
import {
  BOOK_BASKET_TOKEN_RE,
  BOOK_CABIN_MAX, // TRIPS L1.5a1b ◂
  BOOK_CABIN_REF_RE, // TRIPS L1.5a1b ◂
  parseBookCabins, // TRIPS L1.5a1b ◂
  BOOK_CONFIRM_PER_HOUR,
  BOOK_FORM_FIELDS,
  BOOK_FORM_MAX_SEC,
  BOOK_FORM_MIN_SEC,
  BOOK_HOLD_USABLE_SEC,
  BOOK_MAX_SEATS,
  BOOK_PAX_CODE_RE,
  BOOK_PAY_MARGIN_SEC,
  BOOK_REF_RE,
  BOOK_RES_TOKEN_RE,
  BOOK_SEL_MAX,
  BOOK_SLOT_HOLD_PER_HOUR,
  BOOK_TERMS_VERSION,
  bookerEmailOf,
  bookerNameOf,
  bookerPhoneOf,
  bookFillMinutes,
  bookHoldTooShort,
  bookSelectHref,
  reholdSelectionOf,
  type BookExpiredVM,
  bookTodoOf,
  cancelDeadlinesOf,
  parseBookSelection,
  reservationStateOf,
  selectionFieldsOf,
  selectionQuery,
  selectionSeatsOk,
  type BookCabinTypeVM, // TRIPS L1.5a2 ◂
  type BookCabinRateVM, // TRIPS L1.5a2 ◂
  type BookLaSlotState, // TRIPS L1.5a2 ◂
  type BookCabinVM, // TRIPS L1.5a2 ◂
  type BookCabinLineVM, // TRIPS L1.5a2 ◂
  type BookDueVM, // TRIPS L1.5a2 ◂
  type BookResDueVM, // TRIPS L1.5a2 ◂
  type BookLaDepartureVM, // TRIPS L1.5a2 ◂
  type BookLiveaboardVM, // TRIPS L1.5a2 ◂
  type BookCheckoutVM,
  type BookErrorCode,
  type BookFormField,
  type BookLineVM,
  type BookOptionsVM,
  type BookPayVM,
  type BookRehold,
  type BookReservationVM,
  type BookSelection,
  type BookShopInfo,
  type BookSummaryVM,
  bookLateOf, // TRIPS W1.4b2 ◂
  bookDepCancelOf, // TRIPS T1.6b ◂
} from "./trips-book-core";
import { selfManageVMOf } from "./trips-self-core"; // TRIPS W1.3 ▸ ก้อน "จัดการการจอง" ◂
import { issueSelfFormNonce } from "./trips-self"; // TRIPS W1.3 ▸ nonce ฟอร์มยืนยันเบอร์ออกจากตัวเปิดหน้า (มติ L6) ◂

// ═══════════════ ชนิดผล ═══════════════
export type BookFlowOpts = { now?: Date; deps?: { query?: (sql: unknown) => Promise<unknown[]> } };
/** ผลไม่สำเร็จของทุกฟังก์ชัน — รหัสใน BOOK_ERROR_CODES · ช่องเสริมตามรหัส (ใบสั่ง §3.2) */
export type BookFail = {
  ok: false;
  code: BookErrorCode;
  reason?: string;
  retryAfterSec?: number;
  fields?: BookFormField[];
  totalSatang?: number;
  heldTotalSatang?: number;
  rehold?: BookRehold;
  token?: string;
  /** slug จริงของร้าน (ตัวเล็ก) — ให้ action ทำ redirect (ไม่ใช้ค่าจากคำขอ · มติ R14) */
  shopSlug?: string;
  /** (ถือไม่สำเร็จ) หน้าสินค้าพร้อมการเลือกเดิม — ค่าที่ตรวจรูปแล้วเท่านั้น */
  back?: BookRehold;
  /** ภาษาที่ตรวจแล้ว (th/en) จากฟอร์ม — action พาข้าม redirect (มติ W5) */
  lang?: BookLocale | null;
  /** (ถือ · RATE_LIMITED) ถังถือ/ถังต่อรอบของเครื่องนี้เต็มจริง — ไม่ใช่ถังอ่าน/ด่านล่ม (มติ Y5) */
  holdLimited?: true;
  /** (หน้าการจอง · UNAVAILABLE reason PENDING) รหัสการจอง + ผู้ขาย ให้ข้อความ "ติดต่อร้าน … พร้อมรหัสการจอง" (มติ Y6) */
  pending?: { bookingCode: string; shop: BookShopInfo };
  /** (หน้ายืนยัน · PRICE_CHANGED · ทางเรือทุกผลหลังอ่านตะกร้าได้) ตราสินค้าของร้านสำหรับหัวหน้าที่จองต่อไม่ได้ — จอไม่แก้ร้านเอง */
  brand?: BookBrandVM;
  /** TRIPS L1.5b2 ▸ (หน้ายืนยันทางเรือ · PRICE_CHANGED reason "DUE") กำหนดจ่ายใหม่จากใบเสนอล่าสุด — ยอดรวมเท่าเดิม ◂ */
  schedule?: BookDueVM[];
  /** TRIPS L1.5b2 ▸ (หน้ายืนยันทางเรือ · ร้านปิดรับจองออนไลน์) ผู้ขาย ให้หน้าหยุดบอกทางติดต่อ ◂ */
  shop?: BookShopInfo;
};
/**
 * `nonce` = nonce ของฟอร์มถือที่ (โดเมน hold ผูกร้าน · มติ W5) — มีเมื่อมีสรุปยอด · ไม่มีกุญแจ ⇒ null
 * `shop` = ผู้ขาย (ชื่อ/เบอร์/LINE) ให้ข้อความ "ถือถี่เกิน — ลองใหม่ภายหลังหรือติดต่อร้าน" (มติ W2)
 */
export type BookQuoteResult = { ok: true; options: BookOptionsVM; summary: BookSummaryVM | null; nonce: string | null; shop: BookShopInfo } | BookFail;
export type BookHoldResult = { ok: true; basketToken: string; sel: string; expiresAt: string; shopSlug: string; lang: BookLocale | null } | BookFail;
export type BookCheckoutResult = { ok: true; vm: BookCheckoutVM } | BookFail;
export type BookConfirmResult = { ok: true; token: string; shopSlug: string; lang: BookLocale | null } | BookFail;
/** ถือใหม่จากหน้ายืนยัน (มติ W2): ปล่อยที่ถือของตะกร้าเดิมแล้วพากลับหน้าสินค้าพร้อมการเลือกเดิม */
export type BookReleaseResult = { ok: true; shopSlug: string; back: BookRehold } | BookFail;
export type BookReservationResult = { ok: true; vm: BookReservationVM } | BookFail;

// ═══════════════ ค่าคงที่ภายใน ═══════════════
const CLIENT_KEY_RE = /^pc_[0-9a-f]{40}$/;
const SECRET_MIN = 32;
const HOUR_MS = 3_600_000;
const K_RATE = "trips.public.rateLimits";
const K_HOLD_MIN = "trips.sell.holdMinutes";
const K_CONTACT = "trips.public.shopContact";
const K_LICENSE = "trips.license.fields";
const K_WAIVER = "trips.waiver.requiredFor";
const NOT_FOUND = (): BookFail => ({ ok: false, code: "NOT_FOUND" });
const fail = (code: BookErrorCode, extra?: Omit<BookFail, "ok" | "code">): BookFail => ({ ok: false, code, ...(extra ?? {}) });
const limiterDown = (): BookFail => ({ ok: false, code: "RATE_LIMITED", reason: "LIMITER_DOWN", retryAfterSec: BOOK_LIMITER_DOWN_RETRY_SEC });
const noClient = (): BookFail => ({ ok: false, code: "RATE_LIMITED", reason: "NO_CLIENT", retryAfterSec: BOOK_LIMITER_DOWN_RETRY_SEC });

const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** อ่านช่องของ object จากผู้ใช้แบบไม่ throw (getter/Proxy) */
const field = (o: unknown, k: string): unknown => {
  try {
    return isRec(o) ? o[k] : undefined;
  } catch {
    return undefined;
  }
};
const str = (o: unknown, k: string): string | null => {
  const v = field(o, k);
  return typeof v === "string" ? v : null;
};
/** สำเนา object จากผู้ใช้เป็นสตริงล้วน (ทิ้งค่าอื่น · ไม่เกิน 200 คีย์) */
function plainForm(o: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    if (!isRec(o)) return out;
    let n = 0;
    for (const k of Object.keys(o)) {
      if (++n > 200) break;
      const v = o[k];
      if (typeof v === "string" && k.length <= 64 && v.length <= 4096) out[k] = v;
    }
  } catch {
    return {};
  }
  return out;
}
const nowOf = (o: BookFlowOpts | undefined): Date => (o?.now instanceof Date && Number.isFinite(o.now.getTime()) ? o.now : new Date());
const queryOf = (o: BookFlowOpts | undefined): ((sql: unknown) => Promise<unknown[]>) =>
  typeof o?.deps?.query === "function" ? o.deps.query : (sql: unknown) => prisma.$queryRaw<unknown[]>(sql as Prisma.Sql);
const sha256hex = (s: string): string => createHash("sha256").update(s).digest("hex");
const intOf = (v: unknown): number | null => {
  const n = typeof v === "bigint" ? Number(v) : v;
  return typeof n === "number" && Number.isInteger(n) ? n : null;
};
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v);

// ═══════════════ กุญแจ · ลายเซ็น ═══════════════
const secretOf = (): string | null => {
  const s = process.env.SESSION_SECRET;
  return typeof s === "string" && s.length >= SECRET_MIN ? s : null;
};
const mac = (secret: string, msg: string): Buffer => createHmac("sha256", secret).update(msg).digest();
/** ref สาธารณะของแถว (12 ตัว a-z2-7) — ผูกร้าน + ชนิด · ไม่ย้อนกลับเป็น id ได้ (สูตรเดียวกับตัวอ้างรอบ `t` ของหน้าสินค้า) */
const refOf = (secret: string, tenantId: string, kind: "product" | "extra" | "zone", id: string): string => bookPublicRef(secret, tenantId, kind, id);
/** TRIPS L1.5a1b ▸ ref เคบินของหน้าเรือ = ผูกร้าน + รอบ (ref ของรอบอื่น/ร้านอื่นที่ใช้ผังเดียวกันไม่ตรง) ◂ */
const cabinRefOf = (secret: string, tenantId: string, departureId: string, cabinId: string): string => bookCabinRef(secret, tenantId, departureId, cabinId); // TRIPS L1.5a2 ▸ ตัวช่วยเดียวจาก trips-public ◂
const safeEq = (a: string, b: string): boolean => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** ฟอร์มที่ nonce ใช้ได้ (มติ W5: MAC แยกโดเมน ถือ/ยืนยัน + ผูกร้าน) */
export type BookNonceScope = { tenantId: string; purpose: "hold" | "confirm" };
const nonceMsg = (rand: string, sec: string, scope: BookNonceScope): string => `trips.public.nonce.v2:${scope.purpose}:${scope.tenantId}:${rand}.${sec}`;
/**
 * nonce ของฟอร์ม = `<สุ่ม 22>.<วินาที>.<HMAC 22>` · ไม่มีกุญแจ ⇒ null
 * `scope` = ร้าน + ฟอร์ม (บังคับ · หน้าสินค้า = hold ผ่าน quoteBookSelection · หน้ายืนยัน = confirm ผ่าน loadBookCheckout)
 * ไม่มี scope/scope ผิดรูป ⇒ null — ไม่มีรูปที่ไม่ผูกร้าน/ฟอร์มอีกแล้ว (มติ Y7)
 */
export function issueBookFormNonce(opts?: { now?: Date; scope?: BookNonceScope }): string | null {
  const secret = secretOf();
  if (!secret) return null;
  const now = opts?.now instanceof Date && Number.isFinite(opts.now.getTime()) ? opts.now : new Date();
  const sc = opts?.scope;
  const scope = sc && typeof sc.tenantId === "string" && sc.tenantId && (sc.purpose === "hold" || sc.purpose === "confirm") ? { tenantId: sc.tenantId, purpose: sc.purpose } : null;
  if (!scope) return null;
  const rand = randomBytes(16).toString("base64url");
  const sec = String(Math.floor(now.getTime() / 1000));
  return `${rand}.${sec}.${mac(secret, nonceMsg(rand, sec, scope)).toString("base64url").slice(0, 22)}`;
}
type NonceCheck = { ok: true; nonce: string } | { ok: false; code: "INVALID" | "TOO_FAST" | "STALE_FORM" };
/** ลายเซ็นต้องตรงโดเมนของฟอร์มนี้ที่ร้านนี้ (nonce ของร้านอื่น/ของอีกฟอร์ม/รูปที่ไม่ผูก scope ⇒ INVALID · มติ W5 Y7) */
function checkNonce(secret: string, v: unknown, now: Date, scope: BookNonceScope): NonceCheck {
  if (typeof v !== "string" || v.length > 80) return { ok: false, code: "INVALID" };
  const m = /^([A-Za-z0-9_-]{22})\.(\d{1,12})\.([A-Za-z0-9_-]{22})$/.exec(v);
  if (!m) return { ok: false, code: "INVALID" };
  const rand = m[1] ?? "";
  const sec = m[2] ?? "";
  const got = m[3] ?? "";
  if (!safeEq(mac(secret, nonceMsg(rand, sec, scope)).toString("base64url").slice(0, 22), got)) return { ok: false, code: "INVALID" };
  const age = Math.floor(now.getTime() / 1000) - Number(sec);
  if (age < BOOK_FORM_MIN_SEC) return { ok: false, code: "TOO_FAST" };
  if (age > BOOK_FORM_MAX_SEC) return { ok: false, code: "STALE_FORM" };
  return { ok: true, nonce: v };
}

/** ตัวอ้าง QR ของวอเชอร์ = `<รหัสการจอง>.<HMAC 16>` (ผูกร้าน · ไม่มี token/id/ข้อมูลบุคคล) */
export function bookVoucherQrPayload(tenantId: string, code: string): string | null {
  const secret = secretOf();
  if (!secret || typeof tenantId !== "string" || !tenantId || typeof code !== "string" || !/^[A-Za-z0-9-]{1,40}$/.test(code)) return null;
  return `${code}.${mac(secret, `trips.public.voucher.v1:${tenantId}:${code}`).toString("base64url").slice(0, 16)}`;
}
/** ตรวจ QR วอเชอร์ของร้านนี้ ⇒ รหัสการจอง · ผิด/ร้านอื่น ⇒ null */
export function verifyBookVoucherQr(tenantId: string, payload: unknown): string | null {
  if (typeof payload !== "string" || payload.length > 80) return null;
  const cut = payload.lastIndexOf(".");
  if (cut <= 0) return null;
  const code = payload.slice(0, cut);
  const want = bookVoucherQrPayload(tenantId, code);
  return want !== null && safeEq(want, payload) ? code : null;
}

// ═══════════════ sel (มติ R6 · R9) ═══════════════
type SelPayload = { p: string; s: string | null; n: [string, number][]; x: [string, number][]; z: string | null; q: string; t: number; ra?: string | null; rs?: string | null /* TRIPS A1.8a ▸ รหัส ?a ?s ของหน้าที่ถือ (พาต่อตอนถือใหม่ · ไม่ใช้คิดเงิน) ◂ */; c?: string[] | null /* TRIPS L1.5a1b ▸ ref เคบินของหน้าเรือ (ไม่ใช่ id) ◂ */; g?: string | null /* TRIPS L1.5b2 ▸ ลายนิ้วมืองวดตอนถือ (scheduleMark · ทางเรือ) ◂ */ };
/** TRIPS L1.5b2 ▸ ลายนิ้วมือของกำหนดจ่าย (ชนิด · ยอด · วันครบตามเวลาร้าน) 12 ตัว — ใช้บอกว่า "กำหนดจ่ายเปลี่ยน" ต่างจากเงื่อนไขอื่น · ไม่ใช้ตัดสินเงิน ◂ */
const SCHEDULE_MARK_RE = /^[0-9a-f]{12}$/;
const scheduleMark = (s: BookDueVM[] | null): string | null => s && sha256hex(JSON.stringify(s.map((d) => [d.kind, d.amountSatang, d.dueLocal]))).slice(0, 12);
const selMac = (secret: string, tenantId: string, unitId: string, basketToken: string, part: string): string =>
  mac(secret, `trips.public.sel.v1:${tenantId}:${unitId}:${sha256hex(basketToken)}:${part}`).toString("base64url").slice(0, 22);
function makeSel(secret: string, tenantId: string, unitId: string, basketToken: string, p: SelPayload): string {
  const part = Buffer.from(JSON.stringify({ p: p.p, s: p.s, n: p.n, x: p.x, z: p.z, q: p.q, t: p.t, ...(p.ra ? { ra: p.ra } : {}), ...(p.rs ? { rs: p.rs } : {}), ...(p.c && p.c.length ? { c: p.c } : {}), ...(p.g ? { g: p.g } : {}) }), "utf8").toString("base64url");
  return `v1.${part}.${selMac(secret, tenantId, unitId, basketToken, part)}`;
}
/** ตรวจลายเซ็นแล้วถอด · ผิด/ร้านอื่น/หน่วยอื่น/ตะกร้าอื่น ⇒ null (ผู้เรียกตอบ NOT_FOUND รูปเดียว) */
function readSel(secret: string, tenantId: string, unitId: string, basketToken: string, sel: string): SelPayload | null {
  const m = /^v1\.([A-Za-z0-9_-]{1,1000})\.([A-Za-z0-9_-]{22})$/.exec(sel);
  if (!m || sel.length > BOOK_SEL_MAX) return null;
  const part = m[1] ?? "";
  if (!safeEq(selMac(secret, tenantId, unitId, basketToken, part), m[2] ?? "")) return null;
  let j: unknown;
  try {
    j = JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!isRec(j)) return null;
  const pairs = (v: unknown, re: RegExp): [string, number][] | null => {
    if (!Array.isArray(v) || v.length > 50) return null;
    const out: [string, number][] = [];
    for (const x of v) {
      if (!Array.isArray(x) || x.length !== 2 || typeof x[0] !== "string" || !re.test(x[0]) || !isInt(x[1]) || x[1] < 1 || x[1] > BOOK_MAX_SEATS) return null;
      out.push([x[0], x[1]]);
    }
    return out;
  };
  const n = pairs(j.n, BOOK_PAX_CODE_RE);
  const x = pairs(j.x, BOOK_REF_RE);
  if (typeof j.p !== "string" || !BOOK_REF_RE.test(j.p) || !n || !x) return null;
  if (!(j.s === null || (typeof j.s === "string" && BOOK_SLOT_TOKEN_RE.test(j.s)))) return null;
  if (!(j.z === null || (typeof j.z === "string" && BOOK_REF_RE.test(j.z)))) return null;
  if (typeof j.q !== "string" || !/^[0-9a-f]{64}$/.test(j.q) || !isInt(j.t) || j.t < 0) return null;
  const code = (v: unknown): string | null => (typeof v === "string" && BOOK_CODE_RE.test(v) ? v : null);
  // TRIPS L1.5a1b ▸ c: ไม่มี ⇒ null (ทัวร์) · มีแต่ผิดรูป ⇒ ทั้ง sel ใช้ไม่ได้ ◂
  let c: string[] | null = null;
  if (j.c !== undefined) {
    if (!Array.isArray(j.c) || j.c.length < 1 || j.c.length > BOOK_CABIN_MAX || !j.c.every((r) => typeof r === "string" && BOOK_CABIN_REF_RE.test(r)) || new Set(j.c).size !== j.c.length) return null;
    c = j.c as string[];
  }
  return { p: j.p, s: j.s, n, x, z: j.z, q: j.q, t: j.t, ra: code(j.ra), rs: code(j.rs), c, g: typeof j.g === "string" && SCHEDULE_MARK_RE.test(j.g) ? j.g : null };
}
const selectionOfSel = (p: SelPayload): BookSelection => ({ pax: p.n.map(([code, qty]) => ({ code, qty })), extras: p.x.map(([ref, qty]) => ({ ref, qty })), zone: p.z });

// ═══════════════ ด่านอัตรา (คำสั่ง SQL เดียวต่อด่าน · ปิดเมื่อพัง) ═══════════════
type Bucket = { name: string; key: string; limit: number; windowMs: number };
const retryOf = (ws: unknown, windowMs: number, nowMs: number): number => {
  const start = ws instanceof Date && Number.isFinite(ws.getTime()) ? ws.getTime() : nowMs;
  return Math.min(Math.ceil(windowMs / 1000), Math.max(1, Math.ceil((start + windowMs - nowMs) / 1000)));
};
/**
 * ถังหลายถังในคำสั่งเดียว (ถังถัดไปนับเมื่อถังก่อนผ่าน) + อ่านถังเดา token แบบไม่นับ (`peek`)
 * ผ่าน ⇒ null · เกิน ⇒ RATE_LIMITED LIMIT · คำสั่งล้ม/ไม่คืนเลขนับ ⇒ LIMITER_DOWN
 */
async function gate(buckets: readonly Bucket[], now: Date, opts: BookFlowOpts | undefined, peek?: { key: string; limit: number; windowMs: number }): Promise<BookFail | null> {
  const nowMs = now.getTime();
  let sql: Prisma.Sql;
  try {
    const ctes = buckets.map((b, i) => rateBucketCte(b.name, b.key, b.windowMs, nowMs, i > 0 ? { after: buckets[i - 1]?.name ?? "", limit: buckets[i - 1]?.limit ?? 0 } : undefined));
    const cols = buckets.map((b) => Prisma.sql`(SELECT "count" FROM ${Prisma.raw(b.name)}) AS ${Prisma.raw(`"${b.name}c"`)}, (SELECT "windowStart" FROM ${Prisma.raw(b.name)}) AS ${Prisma.raw(`"${b.name}w"`)}`);
    if (peek) {
      const cut = new Date(nowMs - peek.windowMs);
      cols.push(Prisma.sql`(SELECT CASE WHEN k."windowStart" > ${cut} THEN k."count" ELSE 0 END FROM "ChatRateBucket" k WHERE k."key" = ${peek.key}) AS "pkc", (SELECT k."windowStart" FROM "ChatRateBucket" k WHERE k."key" = ${peek.key}) AS "pkw"`);
    }
    sql = Prisma.sql`WITH ${Prisma.join(ctes, ", ")} SELECT ${Prisma.join(cols, ", ")}`;
  } catch {
    return limiterDown();
  }
  let rows: unknown;
  try {
    rows = await queryOf(opts)(sql);
  } catch {
    return limiterDown();
  }
  const row = Array.isArray(rows) && isRec(rows[0]) ? rows[0] : null;
  if (!row) return limiterDown();
  for (const b of buckets) {
    const c = intOf(row[`${b.name}c`]);
    if (c === null || c < 1) return limiterDown();
    if (c > b.limit) return { ok: false, code: "RATE_LIMITED", reason: "LIMIT", retryAfterSec: retryOf(row[`${b.name}w`], b.windowMs, nowMs) };
  }
  if (peek) {
    const raw = row.pkc;
    const c = raw === null || raw === undefined ? 0 : intOf(raw);
    if (c === null) return limiterDown();
    if (c >= peek.limit) return { ok: false, code: "RATE_LIMITED", reason: "LIMIT", retryAfterSec: retryOf(row.pkw, peek.windowMs, nowMs) };
  }
  return null;
}
const readBucket = (shop: BookShop, clientKey: string): Bucket => ({ name: "rb", key: `trips:book:${shop.tenantId}:${clientKey}`, limit: BOOK_READ_LIMIT.limit, windowMs: BOOK_READ_LIMIT.windowMs });
/** เพดาน X8 ของหน่วย (ถือที่/ชม./เครื่อง · เดา token/ชม./เครื่อง) — อ่านไม่ได้ ⇒ null (ผู้เรียกปิด) */
async function rateLimitsOf(tenantId: string, unitId: string, now: Date): Promise<{ hold: number; token: number } | null> {
  try {
    const v = (await resolveSettings({ tenantId }, [K_RATE], { unitId }, now))[K_RATE]?.value;
    const hold = field(v, "holdPerHourPerContact");
    const token = field(v, "tokenPerHourPerDevice");
    return isInt(hold) && hold >= 1 && isInt(token) && token >= 1 ? { hold, token } : null;
  } catch {
    return null;
  }
}

// ═══════════════ ร้าน · ส่วนต้นของทุกฟังก์ชัน ═══════════════
type Opened = { shop: BookShop; clientKey: string; now: Date; secret: string };
/** ข้อ 1–3 ของ §4: กุญแจเครื่อง → ร้าน (ไม่พบ ⇒ ถังเดา) → ถังอ่าน (+ถังเพิ่ม) */
async function openShop(i: unknown, opts: BookFlowOpts | undefined, extra?: (shop: BookShop) => Promise<{ buckets: Bucket[]; peek?: { key: string; limit: number; windowMs: number } } | null>): Promise<Opened | BookFail> {
  const clientKey = str(i, "clientKey");
  if (clientKey === null || !CLIENT_KEY_RE.test(clientKey)) return noClient();
  const r = await resolveBookShop(field(i, "shop"));
  if (!r.ok) return bookMiss(clientKey, opts);
  const now = nowOf(opts);
  const more = extra ? await extra(r.shop) : { buckets: [] };
  if (more === null) return limiterDown();
  const g = await gate([readBucket(r.shop, clientKey), ...more.buckets], now, opts, more.peek);
  if (g) return { ...g, shopSlug: r.shop.slug };
  const secret = secretOf();
  if (!secret) return fail("UNAVAILABLE", { shopSlug: r.shop.slug });
  return { shop: r.shop, clientKey, now, secret };
}
const isFail = (v: unknown): v is BookFail => isRec(v) && v.ok === false;
const ctxOf = (o: Opened, unitId: string, locale: BookLocale) => ({ tenantId: o.shop.tenantId, unitId, channel: "WEB" as const, actor: { kind: "PUBLIC" as const, clientKey: o.clientKey }, now: o.now, locale });
const unitOf = (shop: BookShop, unitId: string): { id: string; tz: string } | null => shop.units.find((u) => u.id === unitId) ?? null;
const localHm = (tz: string, d: Date): string => tripsHhmm(utcToLocal(tz, d).minutes);

/** ข้อมูลผู้ขายของร้าน (มติ R13): ชื่อร้าน + ช่องทางติดต่อจากค่าตั้ง (ว่าง = ไม่มีคีย์) · เลขใบอนุญาต (null ไม่บล็อก) */
async function shopInfoOf(shop: BookShop, unitId: string, now: Date): Promise<{ info: BookShopInfo; licenseNo: string | null }> {
  const info: BookShopInfo = { name: shop.name, contact: {} };
  let licenseNo: string | null = null;
  try {
    const r = await resolveSettings({ tenantId: shop.tenantId }, [K_CONTACT, K_LICENSE], { unitId }, now);
    const c = r[K_CONTACT]?.value;
    const phone = str(c, "phone");
    const line = str(c, "line");
    const address = str(c, "address");
    if (phone && phone.trim()) info.contact.phone = phone.trim();
    if (line && line.trim()) info.contact.line = line.trim();
    if (address && address.trim()) info.address = address.trim();
    const no = str(r[K_LICENSE]?.value, "number");
    licenseNo = no && no.trim() ? no.trim() : null;
  } catch {
    // ค่าตั้งอ่านไม่ได้ ⇒ แสดงชื่อร้านอย่างเดียว (ไม่บล็อกการจอง)
  }
  return { info, licenseNo };
}

// ═══════════════ การเลือก → บรรทัดของบริการ ═══════════════
type Mapped = { pax: { paxTypeId: string; qty: number }[]; extras: { extraId: string; qty: number }[]; zoneId: string | null; seatCodes: string[] };
/** ref/code ของการเลือก → id ของร้าน/หน่วย/สินค้านี้ (ประเภทคน/เสริม/โซน ที่ปิดแล้ว ⇒ ช่องผิด · ปิดหนี้ pricing.ts:184) */
function mapSelection(secret: string, tenantId: string, cat: BookCatalog, sel: BookSelection): { ok: true; m: Mapped } | { ok: false; fields: BookFormField[] } {
  const fields: BookFormField[] = [];
  const pax: Mapped["pax"] = [];
  for (const p of sel.pax) {
    const t = cat.paxTypes.find((x) => x.active && x.code === p.code);
    if (!t) {
      if (!fields.includes("pax")) fields.push("pax");
      continue;
    }
    pax.push({ paxTypeId: t.id, qty: p.qty });
  }
  const optional = cat.extras.filter((e) => e.active && e.productLevel && !e.mandatory);
  const extras: Mapped["extras"] = [];
  for (const x of sel.extras) {
    const e = optional.find((o) => refOf(secret, tenantId, "extra", o.id) === x.ref);
    if (!e) {
      if (!fields.includes("extras")) fields.push("extras");
      continue;
    }
    extras.push({ extraId: e.id, qty: x.qty });
  }
  let zoneId: string | null = null;
  if (sel.zone !== null) {
    const z = cat.zones.find((o) => o.active && refOf(secret, tenantId, "zone", o.id) === sel.zone);
    if (!z) fields.push("zone");
    else zoneId = z.id;
  }
  if (fields.length) return { ok: false, fields };
  return { ok: true, m: { pax, extras, zoneId, seatCodes: cat.paxTypes.filter((p) => p.active && p.seat).map((p) => p.code) } };
}
type LineReq = { productKind: "TRIP"; unitId: string; productId: string; slotId: string; optionId?: string; pax: { paxTypeId: string; qty: number }[]; extras?: { extraId: string; qty: number }[]; pickupZoneId?: string; wholeCabinIds?: string[] /* TRIPS L1.5a1b ▸ หน้าเรือ: เหมาเคบิน ◂ */ };
const lineOf = (unitId: string, productId: string, departureId: string, optionId: string | null, m: Pick<Mapped, "pax" | "extras" | "zoneId">): LineReq => ({
  productKind: "TRIP",
  unitId,
  productId,
  slotId: departureId,
  ...(optionId ? { optionId } : {}),
  pax: m.pax,
  ...(m.extras.length ? { extras: m.extras } : {}),
  ...(m.zoneId ? { pickupZoneId: m.zoneId } : {}),
});

// ═══════════════ บรรทัดเงิน (ตัวสรุปเดียว: ก่อนจอง = ใบเสนอราคา · หลังจอง = snapshot) ═══════════════
type PricedLike = { kind: string; paxTypeId: string | null; paxTypeCode: string | null; extraId: string | null; itemRef: string; qty: number; unitMinor: number; amountSatang: number; vatSatang: number; passThrough: boolean; usesCapacity: boolean; agentDiscountSatang: number /* TRIPS A1.8b ◂ */ };
type TotalsLike = { grossSatang: number; discountSatang: number; passThroughSatang: number; vatSatang: number; payableSatang: number; agentDiscountSatang?: number };
/** บรรทัดของ snapshot/ใบเสนอราคา (JSON) ⇒ รูปที่ตรวจแล้ว · ผิดรูป ⇒ null */
function pricedOf(v: unknown): PricedLike[] | null {
  if (!Array.isArray(v)) return null;
  const out: PricedLike[] = [];
  for (const l of v) {
    if (!isRec(l) || typeof l.kind !== "string" || !isInt(l.qty) || !isInt(l.unitMinor) || !isInt(l.amountSatang)) return null;
    out.push({
      kind: l.kind,
      paxTypeId: typeof l.paxTypeId === "string" ? l.paxTypeId : null,
      paxTypeCode: typeof l.paxTypeCode === "string" ? l.paxTypeCode : null,
      extraId: typeof l.extraId === "string" ? l.extraId : null,
      itemRef: typeof l.itemRef === "string" ? l.itemRef : "",
      qty: l.qty,
      unitMinor: l.unitMinor,
      amountSatang: l.amountSatang,
      vatSatang: isInt(l.vatSatang) ? l.vatSatang : 0,
      passThrough: l.passThrough === true,
      usesCapacity: l.kind === "SEAT" && l.usesCapacity !== false,
      agentDiscountSatang: isInt(l.agentDiscountSatang) && l.agentDiscountSatang > 0 ? l.agentDiscountSatang : 0, // TRIPS A1.8b ▸ ส่วนลดจากคอมฯ ของบรรทัด (บริการ/snapshot) ◂
    });
  }
  return out;
}
function totalsOf(v: unknown): TotalsLike | null {
  if (!isRec(v)) return null;
  const t = { grossSatang: v.grossSatang, discountSatang: v.discountSatang, passThroughSatang: v.passThroughSatang, vatSatang: v.vatSatang, payableSatang: v.payableSatang };
  return isInt(t.grossSatang) && isInt(t.discountSatang) && isInt(t.passThroughSatang) && isInt(t.vatSatang) && isInt(t.payableSatang)
    ? { grossSatang: t.grossSatang, discountSatang: t.discountSatang, passThroughSatang: t.passThroughSatang, vatSatang: t.vatSatang, payableSatang: t.payableSatang, ...(isInt(v.agentDiscountSatang) ? { agentDiscountSatang: v.agentDiscountSatang } : {}) }
    : null;
}
const joinText = (a: BookText, b: BookText | null): BookText => (b && b.text ? { text: `${a.text ?? ""} · ${b.text}`.trim(), fallback: a.fallback || b.fallback } : a);
/**
 * บรรทัดที่ลูกค้าเห็น: ป้ายตามภาษาจากแคตตาล็อก (ประเภทคน/รายการเสริม/โซน) · ยอดของบรรทัด = ยอดของบริการตรงตัว
 * ร้านคิดภาษีเพิ่ม (payable > gross − discount) ⇒ บรรทัด VAT เดียว = payable − Σ บรรทัด (ที่เดียว · มติ R12 R16) · ผลรวมไม่ตรงด้วยเหตุอื่น ⇒ null (ไม่ปั้นเลข)
 */
// TRIPS A1.8b รอบแก้ ▸ มติรอบ 6 ข้อ 6: แยกบรรทัดส่วนลด (`split`) เฉพาะการจอง/ใบเสนอราคาผ่านลิงก์ — การจองพอร์ทัล A1.5 แสดงบรรทัดสุทธิแบบเดิมทุกตัวอักษร ◂
function lineVMs(items: PricedLike[], totals: TotalsLike, cat: BookCatalog, agent: { split: boolean; label: BookText | null } = { split: false, label: null }): { lines: BookLineVM[]; seats: number; added: boolean } | null {
  const lines: BookLineVM[] = [];
  let sum = 0;
  let seats = 0;
  let agentDisc = 0; // TRIPS A1.8b ▸ ส่วนลดจากคอมฯ: บรรทัดสินค้าแสดงยอดก่อนลด + บรรทัด "ส่วนลดจาก …" ยอดติดลบหนึ่งบรรทัด (ผลรวมเท่าเดิม · ไม่ปั้นเลข) ◂
  for (const it of items) {
    if (it.kind !== "SEAT" && it.kind !== "EXTRA" && it.kind !== "PICKUP") return null;
    const paxOf = (id: string | null, code: string | null) => cat.paxTypes.find((p) => (id !== null && p.id === id) || (id === null && code !== null && p.code === code)) ?? null;
    let label: BookText = { text: null, fallback: false };
    if (it.kind === "SEAT") {
      const p = paxOf(it.paxTypeId, it.paxTypeCode);
      label = p ? p.label : { text: it.paxTypeCode, fallback: false };
      if (it.usesCapacity) seats += it.qty;
    } else if (it.kind === "EXTRA") {
      const e = cat.extras.find((x) => x.id === it.extraId);
      const p = it.paxTypeCode !== null ? paxOf(null, it.paxTypeCode) : null;
      label = joinText(e ? e.name : { text: null, fallback: false }, p ? p.label : null);
    } else {
      const zoneId = it.itemRef.startsWith("pickup:") ? it.itemRef.slice("pickup:".length) : "";
      const z = cat.zones.find((x) => x.id === zoneId);
      label = z ? z.name : { text: null, fallback: false };
    }
    lines.push({ kind: it.kind, label, qty: it.qty, unitSatang: it.unitMinor, amountSatang: it.amountSatang + (agent.split ? it.agentDiscountSatang : 0), passThrough: it.passThrough });
    sum += it.amountSatang;
    agentDisc += it.agentDiscountSatang;
  }
  if (agent.split) {
    if (totals.agentDiscountSatang !== undefined && totals.agentDiscountSatang !== agentDisc) return null; // บรรทัดกับยอดรวมไม่ตรงกัน ⇒ ไม่แสดงสรุป (ไม่ปั้นเลข)
    if (agentDisc > 0) lines.push({ kind: "AGENT_DISCOUNT", label: agent.label ?? { text: null, fallback: false }, qty: 1, unitSatang: -agentDisc, amountSatang: -agentDisc, passThrough: false, discountSatang: agentDisc });
  }
  const added = totals.vatSatang > 0 && totals.payableSatang > totals.grossSatang - totals.discountSatang - (totals.agentDiscountSatang ?? 0); // TRIPS A1.8a ▸ ส่วนลดจากคอมฯ ◂
  const diff = totals.payableSatang - sum;
  if (diff !== 0) {
    if (!added || diff < 0) return null;
    lines.push({ kind: "VAT", label: { text: null, fallback: false }, qty: 1, unitSatang: diff, amountSatang: diff, passThrough: false });
  }
  return { lines, seats, added };
}

// ═══════════════ แปลงรหัสของบริการ (ตาราง R9) ═══════════════
type SellFailLike = { ok: false; code: string; details?: Record<string, unknown> };
const payableOfQuote = (q: unknown): number | null => {
  const v = field(field(field(q, "totals"), "payable"), "satang");
  return isInt(v) ? v : null;
};
/** TRIPS L1.5a1b ▸ เวลารอของหน้าเรือ = ช่วงกว้าง (พหุคูณ BOOK_LA_RETRY_STEP ใน [STEP, MAX]) — ไม่ให้เดาอายุที่ถือของคนอื่นได้ละเอียด ◂ */
const BOOK_LA_RETRY_STEP = 300;
const BOOK_LA_RETRY_MAX = 3600;
const laRetryOf = (sec: unknown): number => Math.min(BOOK_LA_RETRY_MAX, Math.max(BOOK_LA_RETRY_STEP, Math.ceil((isInt(sec) && sec > 0 ? sec : 1) / BOOK_LA_RETRY_STEP) * BOOK_LA_RETRY_STEP));
function mapService(r: SellFailLike, la = false): BookFail {
  const d = isRec(r.details) ? r.details : {};
  switch (r.code) {
    case "HOLD_LIMIT":
      // T0.4d D1: เพดานที่ถือยังไม่จ่ายของรอบ (ไม่ใช่เพดานของเบอร์) ⇒ SLOT_BUSY + เวลารอ (ไม่บอกจำนวนที่นั่ง) · ทั้งเส้นถือและเส้นยืนยัน
      if (d.reason === "PUBLIC_UNPAID_SHARE" && la) return fail("SLOT_BUSY", { retryAfterSec: laRetryOf(d.retryAfterSec) }); // TRIPS L1.5a1b ▸ หน้าเรือ: ช่วงกว้าง ◂
      if (d.reason === "PUBLIC_UNPAID_SHARE") return fail("SLOT_BUSY", isInt(d.retryAfterSec) && d.retryAfterSec > 0 ? { retryAfterSec: d.retryAfterSec } : undefined);
      return fail(r.code);
    case "BERTH_TAKEN":
      return fail("CABIN_TAKEN"); // TRIPS L1.5a1b ▸ เคบินไม่ว่าง (ไม่พา details) ◂
    case "SOLD_OUT":
    case "CUTOFF_PASSED":
    case "SLOT_CLOSED":
    case "HOLD_EXPIRED":
      return fail(r.code);
    case "PRICE_CHANGED": {
      const total = payableOfQuote(d.quote);
      return fail("PRICE_CHANGED", total !== null ? { totalSatang: total } : undefined);
    }
    case "IDEMPOTENCY_CONFLICT":
      return fail("STALE_FORM");
    case "VALIDATION": {
      if (d.reason === "BASKET_TOKEN_USED") return fail("STALE_FORM");
      const ours = Array.isArray(d.fields) ? BOOK_FORM_FIELDS.filter((f) => (d.fields as unknown[]).includes(f)) : [];
      return ours.length ? fail("INVALID", { fields: ours }) : fail("UNAVAILABLE");
    }
    case "NOT_FOUND":
    case "HOLD_NOT_FOUND":
    case "FORBIDDEN":
      return NOT_FOUND();
    default:
      return fail("BUSY");
  }
}

// ═══════════════ รอบของวัน ═══════════════
/**
 * รอบที่หน้าสินค้าอ้าง (GET · quoteBookSelection เท่านั้น): ตัวอ้างตรง (ref ของ id รอบ · มติ W5) ⇒ รอบนั้น · ไม่งั้นรอบแรกที่ขายได้ · ไม่มี ⇒ รอบแรก
 * ฟอร์มถือ (POST) ไม่ใช้ตัวนี้ — ต้องมี `t` ที่ชี้รอบจริง (มติ W7 Y2)
 */
function chooseSlot(tenantId: string, day: BookDaySlot[], token: string | null): { slot: BookDaySlot; token: string | null } | null {
  if (!day.length) return null;
  // มติ Y3: รอบที่ลูกค้าแยกจากกันไม่ได้ (เวลาออก · ช่วงเวลา · ชื่อตัวเลือก ซ้ำกันในวันเดียว) ไม่มีตัวอ้าง — กติกาเดียวกับหน้าสินค้า (slotTokensOfDay)
  const keyOf = (s: BookDaySlot): string => JSON.stringify([Date.parse(s.startsAt), s.timeText, s.optionName.text, s.optionName.fallback]);
  const seen = new Map<string, number>();
  for (const s of day) seen.set(keyOf(s), (seen.get(keyOf(s)) ?? 0) + 1);
  const tokens = day.map((s) => ((seen.get(keyOf(s)) ?? 0) > 1 ? null : bookSlotToken(tenantId, s.departureId)));
  const byToken = token === null ? -1 : tokens.findIndex((t) => t !== null && t === token);
  const sellable = day.findIndex((s) => s.saleBlock === null && (s.freeCabins ?? s.publicLeft) > 0); // TRIPS L1.5a2 r1 ▸ m-3: ทางเรือนับเคบินว่าง (ทัวร์ไม่มี freeCabins ⇒ ที่นั่งเดิม) ◂
  const i = byToken >= 0 ? byToken : sellable >= 0 ? sellable : 0;
  const slot = day[i];
  return slot ? { slot, token: tokens[i] ?? null } : null;
}
const blockCode = (b: string | null): BookErrorCode | null => (b === null ? null : b === "CUTOFF" || b === "STARTED" ? "CUTOFF_PASSED" : "SLOT_CLOSED");

// ═══════════════ ตัวเลือก (ราคาต่อหน่วยจากบริการราคา · คนเดียวต่อใบเสนอ แบบ W1.1 X3) ═══════════════
type QuoteCtx = ReturnType<typeof ctxOf>;
type Priced = Extract<Awaited<ReturnType<typeof quoteTripLine>>, { ok: true }>["value"];
const addedOf = (v: Priced): boolean => v.totals.vatSatang > 0 && v.totals.payableSatang > v.totals.grossSatang - v.totals.discountSatang;
/** ราคาต่อหน่วยที่แสดง: ร้านคิดภาษีเพิ่ม ⇒ ยอดจ่ายจริงของบรรทัดจำนวน 1 (สุทธิ + ภาษีของบรรทัด · ทั้งคู่จากบริการ · มติ X12) */
const unitShown = (it: Priced["items"][number], added: boolean): number => (added && it.qty === 1 ? it.amountSatang + it.vatSatang : it.unitMinor);
async function optionsOf(o: Opened, ctx: QuoteCtx, base: { unitId: string; productId: string; slot: BookDaySlot; token: string | null }, cat: BookCatalog): Promise<BookOptionsVM | null> {
  // TRIPS W1.5c ▸ ข้อมูลราคาของรอบอ่านครั้งเดียวในคำขอนี้ แล้วคิดทุกใบเสนอด้วย resolveTripPrice (สองขั้นเดียวกับ quoteTripLine · ไม่มีโซน/โค้ด/เอเจนซี่) ◂
  let input: ReturnType<typeof loadPricingInput> | null = null;
  const q = async (pax: { paxTypeId: string; qty: number }[], extras: { extraId: string; qty: number }[]): Promise<Priced | null> => {
    const b = await (input ??= loadPricingInput(ctx, lineOf(base.unitId, base.productId, base.slot.departureId, base.slot.optionId, { pax, extras, zoneId: null })));
    const r = b.ok ? resolveTripPrice({ ...b.value, pax, requestedExtras: extras }) : b;
    return r.ok && r.value.currency === "THB" ? r.value : null;
  };
  const active = cat.paxTypes.filter((p) => p.active);
  const solo = await Promise.all(active.map((p) => q([{ paxTypeId: p.id, qty: 1 }], [])));
  const lead = active.find((p, k) => p.seat && solo[k]?.items.some((i) => i.kind === "SEAT" && i.paxTypeId === p.id)) ?? null;
  const pax: BookOptionsVM["pax"] = [];
  for (let k = 0; k < active.length; k++) {
    const p = active[k];
    if (!p) continue;
    let v = solo[k] ?? null;
    if (!v && !p.seat && lead) v = await q([{ paxTypeId: lead.id, qty: 1 }, { paxTypeId: p.id, qty: 1 }], []);
    const it = v?.items.find((i) => i.kind === "SEAT" && i.paxTypeId === p.id && i.qty === 1);
    if (!v || !it) continue; // ประเภทคนที่ยังไม่มีราคา ⇒ ไม่แสดงแถวนั้น (W1.1 X7)
    pax.push({ code: p.code, label: p.label, ageMin: p.ageMin, ageMax: p.ageMax, seat: p.seat, unitSatang: unitShown(it, addedOf(v)) });
  }
  if (!pax.some((p) => p.seat) || !lead) return null;
  const optional = cat.extras.filter((e) => e.active && e.productLevel && !e.mandatory);
  const withExtras = optional.length ? await q([{ paxTypeId: lead.id, qty: 1 }], optional.map((e) => ({ extraId: e.id, qty: 1 }))) : null;
  const extras: BookOptionsVM["extras"] = [];
  for (const e of optional) {
    const it = withExtras?.items.find((i) => i.kind === "EXTRA" && i.extraId === e.id && i.qty === 1);
    if (!withExtras || !it) continue;
    extras.push({ ref: refOf(o.secret, o.shop.tenantId, "extra", e.id), name: e.name, note: e.note, basis: e.basis, unitSatang: unitShown(it, addedOf(withExtras)) });
  }
  const zones: BookOptionsVM["zones"] = cat.zones
    .filter((z) => z.active)
    .map((z) => ({ ref: refOf(o.secret, o.shop.tenantId, "zone", z.id), kind: z.kind, name: z.name, areas: z.areas, surchargeSatang: z.surchargeSatang }));
  return { pax, extras, zones, maxSeats: BOOK_MAX_SEATS, left: base.slot.publicLeft, slot: { token: base.token, timeText: base.slot.timeText } };
}

/**
 * เวลาถือของช่องทาง WEB = `trips.sell.holdMinutes` ที่ขอบเขตเดียวกับบริการ (capacity-service policiesFor: หน่วย/สินค้า/รอบ · chain U_P · hold PAYMENT)
 * อ่านไม่ได้/ผิดรูป ⇒ null (ผู้เรียกปิด)
 */
async function holdMinutesOf(tenantId: string, unitId: string, productId: string, departureId: string | null, now: Date): Promise<number | null> {
  try {
    const v = (await resolveSettings({ tenantId }, [K_HOLD_MIN], { unitId, productId, ...(departureId ? { departureId } : {}) }, now))[K_HOLD_MIN]?.value;
    return isInt(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

/** สรุปยอดของการเลือก (quoteTripLine · บรรทัดมี id ให้ติดป้ายตามภาษา) */
async function summaryOf(ctx: QuoteCtx, line: LineReq, cat: BookCatalog, meta: { date: string; token: string | null; timeText: string; tenantId: string; tz?: string }, linkId: string | null = null, la = false): Promise<{ ok: true; s: BookSummaryVM } | BookFail> {
  const r = await quoteTripLine(ctx, line, linkId ? { linkId } : undefined); // TRIPS A1.8a ▸ ราคาทางลิงก์ = ลิงก์ที่เซิร์ฟเวอร์ผูกเอง (L2) ◂
  if (!r.ok) return mapService(r, la);
  const v = r.value;
  if (v.currency !== "THB") return fail("UNAVAILABLE");
  // TRIPS A1.8b ▸ ป้ายบรรทัดส่วนลด: ชื่อเอเจนซี่เฉพาะเมื่อลิงก์ตั้งแสดงชื่อ (D2: ไม่แสดง ⇒ "ส่วนลดพิเศษ") — อ่านจากลิงก์ที่เซิร์ฟเวอร์ผูกเอง ◂
  const brand = linkId && v.totals.agentDiscountSatang > 0 ? await linkBrandOf(meta.tenantId, linkId) : null;
  const built = lineVMs(pricedOf(v.items) ?? [], v.totals, cat, { split: linkId !== null, label: brand?.name ? { text: brand.name, fallback: false } : null });
  const hm = await holdMinutesOf(meta.tenantId, line.unitId, line.productId, line.slotId, ctx.now);
  if (!built || hm === null) return fail("UNAVAILABLE");
  return {
    ok: true,
    s: {
      date: meta.date,
      slotToken: meta.token,
      timeText: meta.timeText,
      seats: built.seats,
      lines: built.lines,
      totalSatang: v.totals.payableSatang,
      passThroughSatang: v.totals.passThroughSatang,
      vatNote: v.totals.vatSatang === 0 ? "NONE" : built.added ? "ADDED" : "INCLUDED",
      cancelRows: cancelRowsOf(v.cancelLadder),
      holdMinutes: hm,
      fillMinutes: bookFillMinutes(hm),
      ...(la ? { schedule: dueVMs(v.paymentSchedule, meta.tz ?? "") } : {}), // TRIPS L1.5a2 ▸ งวดจากใบเสนอของบริการ (หน้าเรือ) ◂
    },
  };
}
/** TRIPS L1.5a2 ▸ งวดของใบเสนอ ⇒ VM (ยอดของบริการตรงตัว · วันครบ = วันตามเวลาร้านของ dueAt · จ่ายตอนจอง ⇒ null) ◂ */
function dueVMs(rows: Priced["paymentSchedule"], tz: string): BookDueVM[] {
  return rows.map((r) => ({ kind: r.kind, amountSatang: r.amountSatang, dueLocal: r.dueAtBooking ? null : utcToLocal(tz, new Date(r.dueAt)).ymd }));
}
/**
 * TRIPS L1.5b2 ▸ งวดของใบเสนอทั้งใบ (quoteTrips · หนึ่งบรรทัด) ⇒ VM เดียวกับ dueVMs โดยไม่คิดราคาซ้ำ (ไม่มี SQL เพิ่ม)
 * งวดที่ครบตอนจอง = dueAt ตรงกับเวลาคิดราคาของบรรทัด (`policyAt` · pricing-core ใส่ค่าเดียวกัน) ◂
 */
function quoteDueVMs(q: Extract<Awaited<ReturnType<typeof quoteTrips>>, { ok: true }>["value"], tz: string): BookDueVM[] | null {
  const at = Date.parse(str(q.lines[0], "policyAt") ?? "");
  if (!Number.isFinite(at)) return null; // ไม่รู้เวลาคิดราคา ⇒ แยกงวดตอนจองไม่ได้ ⇒ ไม่อ้างเรื่องกำหนดจ่าย
  return q.paymentSchedule.map((d) => ({ kind: d.kind === "DEPOSIT" ? "DEPOSIT" : "BALANCE", amountSatang: d.amount.satang, dueLocal: Date.parse(d.dueAt) === at ? null : utcToLocal(tz, new Date(d.dueAt)).ymd }));
}

/**
 * มติ Y1: ร้านตั้งเวลาถือ WEB สั้นกว่า BOOK_HOLD_MIN_SEC (< 10 นาที) ⇒ ไม่ให้ถือตั้งแต่ต้น (ไม่ออก nonce · ไม่กินถังถือ · ไม่เรียกบริการ)
 * ใช้คู่กับด่าน "เปิดปุ่ม" ของ openProduct · อ่านค่าตั้งไม่ได้ ⇒ UNAVAILABLE (ปิดเมื่อพัง)
 */
async function holdTimeGate(o: OpenedProduct): Promise<BookFail | null> {
  const hm = await holdMinutesOf(o.shop.tenantId, o.unit.id, o.productId, null, o.now);
  if (hm === null) return fail("UNAVAILABLE");
  return bookHoldTooShort(hm) ? fail("UNAVAILABLE", { reason: "HOLD_TOO_SHORT" }) : null;
}

// ═══════════════ 1) เลือก: ตัวเลือก + สรุปยอด ═══════════════
/** หน้าสินค้า: ตัวเลือกของรอบที่เลือก (ประเภทคน/รายการเสริม/โซน + ราคาต่อหน่วย) + สรุปยอดของการเลือก (null = ยังไม่เลือกคน) · อ่านอย่างเดียว */
export async function quoteBookSelection(input: { shop: unknown; productSlug: unknown; kind?: unknown; query?: unknown; acceptLanguage?: unknown; clientKey: unknown }, opts?: BookFlowOpts): Promise<BookQuoteResult> {
  try {
    const o = await openProduct(input, opts);
    if (isFail(o)) return o;
    const short = await holdTimeGate(o);
    if (short) return { ...short, shopSlug: o.shop.slug };
    const q = field(input, "query");
    const locale = bookLocaleOf(str(q, "lang"), field(input, "acceptLanguage"));
    const d = str(q, "d");
    if (!isBookYmd(d)) return fail("INVALID", { fields: ["d"] });
    const sel = parseBookSelection(plainSelection(q, o.la));
    if (!sel) return fail("INVALID", { fields: selectionFieldsOf(plainSelection(q, o.la)) });
    const day = await loadBookDay({ tenantId: o.shop.tenantId, unitId: o.unit.id, productId: o.productId, tz: o.unit.tz }, d, o.la ? { now: o.now, locale, berthOnly: true, freeCabins: true } : { now: o.now, locale });
    if (!day) return fail("UNAVAILABLE");
    const chosen = chooseSlot(o.shop.tenantId, day, slotParam(q));
    if (!chosen) return fail("INVALID", { fields: ["d"] });
    const cat = await loadBookCatalog({ tenantId: o.shop.tenantId, unitId: o.unit.id, productId: o.productId }, locale);
    const ctx = ctxOf(o, o.unit.id, locale);
    const mapped = mapSelection(o.secret, o.shop.tenantId, cat, sel);
    if (!mapped.ok) return fail("INVALID", { fields: mapped.fields });
    if (sel.pax.length && !selectionSeatsOk(sel, mapped.m.seatCodes, BOOK_MAX_SEATS)) return fail("INVALID", { fields: ["pax"] });
    if (o.la) return await laQuoteOf(o, ctx, q, { date: d, slot: chosen.slot, token: chosen.token }, cat, sel, mapped.m, locale); // TRIPS L1.5a1b ▸ หน้าเรือ ◂
    const options = await optionsOf(o, ctx, { unitId: o.unit.id, productId: o.productId, slot: chosen.slot, token: chosen.token }, cat);
    if (!options) return fail("UNAVAILABLE");
    const { info } = await shopInfoOf(o.shop, o.unit.id, o.now);
    if (!sel.pax.length) return { ok: true, options, summary: null, nonce: null, shop: info };
    const link = await bookLinkOf(o.shop.tenantId, o.productId, o.unit.id, str(q, "a")); // TRIPS A1.8a ▸ ?a ผูกฝั่งเซิร์ฟเวอร์ (ไม่ผูก = การจองตรง) ◂
    const s = await summaryOf(ctx, lineOf(o.unit.id, o.productId, chosen.slot.departureId, chosen.slot.optionId, mapped.m), cat, { date: d, token: chosen.token, timeText: chosen.slot.timeText, tenantId: o.shop.tenantId }, link?.linkId ?? null);
    if (!s.ok) return s.code === "NOT_FOUND" ? NOT_FOUND() : s;
    return { ok: true, options, summary: s.s, nonce: issueBookFormNonce({ now: o.now, scope: { tenantId: o.shop.tenantId, purpose: "hold" } }), shop: info };
  } catch {
    return fail("BUSY");
  }
}
/** เฉพาะคีย์ของการเลือก (n.* x.* z) ที่เป็นสตริง — ค่าอื่นทำให้ parseBookSelection ได้ null ตามตั้งใจ · TRIPS L1.5a1b ▸ หน้าเรือ (`la`) = n.* เท่านั้น (x.* z ไม่รับ · ทิ้ง) ◂ */
function plainSelection(q: unknown, la = false): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  try {
    if (!isRec(q)) return out;
    for (const k of Object.keys(q)) if (k.startsWith("n.") || (!la && (k === "z" || k.startsWith("x.")))) out[k] = q[k];
  } catch {
    return {};
  }
  return out;
}
const slotParam = (q: unknown): string | null => {
  const t = str(q, "t");
  return t !== null && BOOK_SLOT_TOKEN_RE.test(t) ? t : null;
};
type OpenedProduct = Opened & { productId: string; productSlug: string; unit: { id: string; tz: string }; la: boolean };
/**
 * ร้าน + สินค้าที่มองเห็น (ไม่พบ ⇒ ถังเดา) → ถังอ่าน → ปุ่มจองเปิดไหม
 * TRIPS L1.5a1b ▸ สองทางด้วย `input.kind`: ไม่มี ⇒ ตัวหาทัวร์เดิม (bookVisibleProduct · ทุกบิตเท่าเดิม) · "liveaboard" ⇒ ตัวหาเรืออย่างเดียว (ไม่ถอยข้ามชนิด) · ค่าอื่น ⇒ ไม่พบ ◂
 */
async function openProduct(input: unknown, opts: BookFlowOpts | undefined, extra?: (shop: BookShop) => Promise<{ buckets: Bucket[] } | null>): Promise<OpenedProduct | BookFail> {
  const clientKey = str(input, "clientKey");
  if (clientKey === null || !CLIENT_KEY_RE.test(clientKey)) return noClient();
  const r = await resolveBookShop(field(input, "shop"));
  if (!r.ok) return bookMiss(clientKey, opts);
  const kind = field(input, "kind");
  const la = kind === "liveaboard";
  const p = kind === undefined ? await bookVisibleProduct(r.shop, field(input, "productSlug")) : la ? await bookVisibleLiveaboard(r.shop, field(input, "productSlug")) : null;
  if (!p) return bookMiss(clientKey, opts);
  const now = nowOf(opts);
  const more = extra ? await extra(r.shop) : { buckets: [] };
  if (more === null) return limiterDown();
  const where = { shopSlug: r.shop.slug, back: { ...(la ? { kind: "liveaboard" as const } : {}), productSlug: p.productSlug, query: {} } };
  const g = await gate([readBucket(r.shop, clientKey), ...more.buckets], now, opts);
  if (g) return { ...g, ...where };
  const secret = secretOf();
  if (!secret) return fail("UNAVAILABLE", where);
  const st = await bookSaleState({ tenantId: r.shop.tenantId, unitId: p.unit.id, productId: p.productId }, now);
  if (st === "BOOKING_OFF" || st === "SHOP_CONFIRMS") return fail("UNAVAILABLE", { reason: st, ...where });
  if (st !== "OPEN") return fail("UNAVAILABLE", where);
  return { shop: r.shop, clientKey, now, secret, productId: p.productId, productSlug: p.productSlug, unit: p.unit, la };
}

// ═══════════════ TRIPS L1.5a1b ▸ หน้าเรือ: ref เคบิน → เคบินของรอบ (ด่าน platform ก่อนบริการ · ไม่มีการเขียน · ไม่กินถังถือ) ◂ ═══════════════
/**
 * `c` (ref คั่น ",") → id เคบินของผังที่รอบชี้ · ref ผิดทุกเหตุ (รูป/ปลอม/รอบอื่น/ร้านอื่น) หรือต่างประเภท ⇒ INVALID[c] รูปเดียว ·
 * คนที่นับที่ ≠ Σ เตียงหลัก (Q4 · ทารกไม่นับ) ⇒ INVALID[pax] (ไม่บอกจำนวน) · ร้านปิดบางเตียงหลัก ⇒ CABIN_TAKEN (ไม่บอกเหตุ)
 * TRIPS L1.5a2 ▸ m-1: เตียงหลักที่ขายได้ซึ่งไม่ FREE (ถือ/ขาย/กัน) ⇒ CABIN_TAKEN ที่นี่ (ก่อนถังถือ) — ยกเว้นเตียงของ hold ใน `mine`
 *   (ตะกร้าของ nonce เดิม · ส่งซ้ำได้ผลเดิม F-12) · `rows` = แถวที่ผู้เรียกอ่านแล้ว (GET ใช้แถวของผังชุดเดียว · ไม่อ่านซ้ำ) ◂
 */
async function laCabinsOf(o: Opened, unitId: string, departureId: string, refs: string[] | null, sel: BookSelection, seatCodes: readonly string[], src: { rows?: BookCabinRow[]; mine?: readonly string[] } = {}): Promise<{ ids: string[]; refs: string[]; picked: BookCabinRow[] } | BookFail> {
  if (!refs) return fail("INVALID", { fields: ["c"] });
  const rows = src.rows ?? (await loadBookCabins({ tenantId: o.shop.tenantId, unitId }, departureId, { mine: src.mine ?? [] }));
  const byRef = new Map(rows.map((r) => [cabinRefOf(o.secret, o.shop.tenantId, departureId, r.cabinId), r] as const));
  const picked = refs.map((r) => byRef.get(r));
  const got = picked.filter((x): x is NonNullable<typeof x> => x !== undefined);
  if (got.length !== refs.length || new Set(got.map((x) => x.cabinTypeId)).size !== 1) return fail("INVALID", { fields: ["c"] });
  let seats = 0;
  for (const p of sel.pax) if (seatCodes.includes(p.code)) seats += p.qty;
  if (seats !== got.reduce((n, x) => n + x.main, 0)) return fail("INVALID", { fields: ["pax"] });
  if (got.some((x) => !laFree(x))) return fail("CABIN_TAKEN"); // L1.5a2 ▸ ปิด/ถือ/ขาย/ไม่มีเตียงหลัก (r1 m-4) = รูปเดียว ◂
  return { ids: got.map((x) => x.cabinId).sort(), refs, picked: rows.filter((r) => got.includes(r)) }; // picked เรียงตามผัง (ไม่ใช่ลำดับ ref)
}

// ═══════════════ TRIPS L1.5a2 ▸ ผังเคบินที่ลูกค้าเห็น + ราคาต่อประเภทเคบิน (ใบ L1.5 §2.6 · Q2 · §5) ◂ ═══════════════
type LaMap = { cabins: BookCabinVM[]; cabinTypes: BookCabinTypeVM[]; left: number; rows: BookCabinRow[]; cancelRows: BookCancelRow[] };
/** เคบินว่างที่ลูกค้าเห็น (นิยามเดียวของผัง · ตรงกับ freeCabins ของ loadBookBerthRange): มีเตียงหลัก + ไม่มีเตียงหลักที่ร้านปิด + เตียงหลักทุกเตียง FREE */
const laFree = (r: BookCabinRow): boolean => r.main > 0 && !r.closed && !r.busy;
const laLine = (r: BookCabinRow): BookCabinLineVM => ({ code: r.code, deck: r.deck, typeName: r.typeName });
/**
 * ผังของรอบ: แถวเคบินคำสั่งเดียว (loadBookCabins) + ราคา = ขั้นเดียวกับ quoteTripLine (loadPricingInput ครั้งเดียวต่อคำขอ → resolveTripPrice ต่อประเภทเคบิน
 * · แบบ optionsOf W1.5c · ไม่มีสูตรเงินใหม่) ⇒ จำนวนคำสั่งไม่ขึ้นกับจำนวนเคบิน/ประเภท
 * cabinSatang = ยอดจ่ายของผู้ใหญ่ (ADULT · ไม่มีราคา ⇒ ประเภทนับที่แรกที่มีราคา) × เตียงหลักของเคบิน รวมรายการบังคับ = ยอดใบเสนอ/ยอดถือของเคบินนั้นห้องเดียวเมื่อเลือกคนแบบนั้น
 * state: FREE ⇔ รอบขายได้ + laFree · อย่างอื่น UNAVAILABLE (ไม่แยกเหตุ · Q2)
 */
async function laMapOf(o: Opened, ctx: QuoteCtx, base: { unitId: string; productId: string; slot: BookDaySlot }, cat: BookCatalog, locale: BookLocale): Promise<LaMap> {
  const rows = await loadBookCabins({ tenantId: o.shop.tenantId, unitId: base.unitId }, base.slot.departureId, { locale });
  const typeIds: string[] = [];
  for (const r of rows) if (!typeIds.includes(r.cabinTypeId)) typeIds.push(r.cabinTypeId);
  const free = (r: BookCabinRow): boolean => base.slot.saleBlock === null && laFree(r); // r1 m-1: รอบขายไม่ได้ ⇒ ไม่มีเคบินว่าง
  let input: ReturnType<typeof loadPricingInput> | null = null;
  type PaxQty = { paxTypeId: string; qty: number }[];
  const load = (pax: PaxQty) => (input ??= loadPricingInput(ctx, lineOf(base.unitId, base.productId, base.slot.departureId, base.slot.optionId, { pax, extras: [], zoneId: null })));
  const q = async (cabinTypeId: string, pax: PaxQty): Promise<Priced | null> => {
    const b = await load(pax);
    const r = b.ok ? resolveTripPrice({ ...b.value, pax, requestedExtras: [], cabinTypeId }) : b;
    return r.ok && r.value.currency === "THB" ? r.value : null;
  };
  /**
   * r1b (มติ X12): ราคาต่อคนที่ลูกค้าเห็นรวม VAT เสมอ — ตัวคิดเดียวกับหน้าทัวร์ (unitShown ของบรรทัดจำนวน 1 จากแกนราคา · ไม่มีสูตร VAT/การปัดที่นี่)
   * ร้านภาษีเพิ่ม: ให้แกนคิดภาษีของ "หนึ่งคนที่ราคาหลังกฎแล้ว" (แถวราคาเดียว = ราคาต่อหน่วยของบรรทัดเต็มเตียง · ไม่มีกฎ/รายการเสริม เพราะราคานั้นผ่านกฎมาแล้ว) · ร้านอื่น ⇒ ราคาต่อหน่วยเดิม
   */
  const shownOf = async (cabinTypeId: string, it: Priced["items"][number], v: Priced): Promise<number | null> => {
    if (!addedOf(v) || it.paxTypeId === null) return unitShown(it, false);
    const pax = [{ paxTypeId: it.paxTypeId, qty: 1 }];
    const b = await load(pax);
    if (!b.ok) return null;
    const price = { id: "book-shown-unit", optionId: null, paxTypeId: it.paxTypeId, cabinTypeId, seasonId: null, departureId: null, currency: "THB", amountMinor: it.unitMinor, weekdayMask: null, bookFrom: null, bookTo: null, travelFrom: null, travelTo: null, priority: 0 };
    const r = resolveTripPrice({ ...b.value, pax, requestedExtras: [], cabinTypeId, prices: [price], rules: [], extras: [] });
    const one = r.ok ? seatOf(r.value, it.paxTypeId) : null;
    return r.ok && one && one.qty === 1 && one.unitMinor === it.unitMinor ? unitShown(one, addedOf(r.value)) : null;
  };
  const active = cat.paxTypes.filter((p) => p.active);
  const seatOf = (v: Priced | null, paxTypeId: string): Priced["items"][number] | null => {
    const xs = v?.items.filter((i) => i.kind === "SEAT" && i.paxTypeId === paxTypeId) ?? [];
    return xs.find((i) => !i.itemRef.endsWith(":free")) ?? xs[0] ?? null; // FREE_LEADER แตกบรรทัดฟรี ⇒ ใช้บรรทัดที่จ่ายจริง (ฟรีหมด ⇒ 0)
  };
  const types: BookCabinTypeVM[] = [];
  const cabinPrice = new Map<string, number | null>();
  let ladder: Priced["cancelLadder"] = []; // L1.5b1: เงื่อนไขยกเลิกของใบเสนอแรกที่คิดได้ (ตารางผูกสินค้า/รอบ ไม่ผูกประเภทเคบิน)
  for (const t of typeIds) {
    const own = rows.filter((r) => r.cabinTypeId === t);
    const rates: BookCabinRateVM[] = [];
    // r1 M-1: คิดที่จำนวนคน = เตียงหลัก ต่อขนาดเคบินที่มีจริง (คนน้อยกว่าเตียงจองไม่ได้ · กฎตามจำนวนคนต้องมีผลเหมือนใบเสนอ)
    for (const n of [...new Set(own.map((r) => r.main))].filter((x) => x > 0).sort((x, y) => x - y)) {
      const full = new Map<string, Priced>();
      for (const p of active) {
        const v = p.seat ? await q(t, [{ paxTypeId: p.id, qty: n }]) : null;
        if (v && seatOf(v, p.id)) full.set(p.id, v);
      }
      const lead = active.find((p) => p.code === "ADULT" && full.has(p.id)) ?? active.find((p) => full.has(p.id)) ?? null; // r1 m-5: ผู้ใหญ่ก่อนเสมอ
      const leadQuote = lead ? (full.get(lead.id) ?? null) : null;
      if (leadQuote && !ladder.length) ladder = leadQuote.cancelLadder;
      const pax: BookOptionsVM["pax"] = [];
      for (const p of active) {
        const v = p.seat ? (full.get(p.id) ?? null) : lead ? await q(t, [{ paxTypeId: lead.id, qty: n }, { paxTypeId: p.id, qty: 1 }]) : null;
        const it = seatOf(v, p.id);
        // ราคาต่อคน = ราคาต่อหน่วยของบรรทัดใบเสนอเต็มเตียง → shownOf (รวม VAT · X12) · ราคาต่อหน่วยต้องเท่ายอดบรรทัด ÷ จำนวนพอดี (ส่วนลดระดับบรรทัดมีเฉพาะโค้ด/ลิงก์/แก้มือ ซึ่งทางเรือไม่มี) — ไม่เท่า ⇒ ไม่แสดงแถว ไม่ปัดเอง
        if (!it || it.unitMinor * it.qty !== it.amountSatang) continue;
        const shown = v ? await shownOf(t, it, v) : null;
        if (shown === null) continue;
        pax.push({ code: p.code, label: p.label, ageMin: p.ageMin, ageMax: p.ageMax, seat: p.seat, unitSatang: shown });
      }
      rates.push({ nMain: n, pax });
      cabinPrice.set(`${t}:${n}`, leadQuote ? leadQuote.totals.payableSatang : null);
    }
    types.push({ name: own[0] ? own[0].typeName : { text: null, fallback: false }, rates, free: own.filter(free).length });
  }
  const cabins: BookCabinVM[] = rows.map((r) => ({
    ref: cabinRefOf(o.secret, o.shop.tenantId, base.slot.departureId, r.cabinId),
    code: r.code,
    deck: r.deck,
    type: typeIds.indexOf(r.cabinTypeId),
    typeName: r.typeName,
    nMain: r.main,
    state: free(r) ? "FREE" : "UNAVAILABLE",
    cabinSatang: cabinPrice.get(`${r.cabinTypeId}:${r.main}`) ?? null,
  }));
  return { cabins, cabinTypes: types, left: cabins.filter((c) => c.state === "FREE").length, rows, cancelRows: cancelRowsOf(ladder) };
}
/** r1 m-1: สถานะของรอบที่เลือก (นิยามเดียวกับ laDeparturesOf) */
const laSlotState = (slot: BookDaySlot, left: number): BookLaSlotState => (slot.saleBlock !== null ? "CLOSED" : left > 0 ? "OPEN" : "FULL");
/** ตัวเลือกของหน้าเรือ: pax = ราคาต่อคนของเคบินที่เลือก (`at0` = ตำแหน่งในผัง · ประเภท + เตียงหลักของเคบินนั้น) · ไม่งั้นเคบิน FREE แรกในผัง · ไม่งั้นเคบินแรก */
function laOptionsOf(map: LaMap, at: { slot: BookDaySlot; token: string | null }, at0: number): BookOptionsVM {
  const c = map.cabins[at0] ?? map.cabins.find((x) => x.state === "FREE") ?? map.cabins[0];
  const pax = c ? (map.cabinTypes[c.type]?.rates.find((r) => r.nMain === c.nMain)?.pax ?? []) : [];
  return { pax, extras: [], zones: [], maxSeats: BOOK_MAX_SEATS, left: map.left, slot: { token: at.token, timeText: at.slot.timeText, state: laSlotState(at.slot, map.left) }, cabins: map.cabins, cabinTypes: map.cabinTypes };
}
/** หน้าเรือ (GET): ตัวเลือก + ผังของรอบ (laMapOf) · มี `c` + คน ⇒ สรุปยอดของบริการ + nonce ฟอร์มถือ · ไม่มี `c` ⇒ สรุป null · ไม่ผูกลิงก์ (Q7) */
async function laQuoteOf(o: OpenedProduct, ctx: QuoteCtx, q: unknown, at: { date: string; slot: BookDaySlot; token: string | null }, cat: BookCatalog, sel: BookSelection, m: Mapped, locale: BookLocale): Promise<BookQuoteResult> {
  const map = await laMapOf(o, ctx, { unitId: o.unit.id, productId: o.productId, slot: at.slot }, cat, locale);
  const raw = field(q, "c");
  const refs = raw === undefined ? null : parseBookCabins(raw);
  const blocked = blockCode(at.slot.saleBlock);
  if (blocked && raw !== undefined) return fail(blocked); // r1 m-1: รอบขายไม่ได้ ⇒ รหัสเดียวกับฟอร์มถือ · ไม่มีสรุป/nonce
  const options = laOptionsOf(map, at, refs ? map.cabins.findIndex((c) => c.ref === refs[0]) : -1);
  const { info } = await shopInfoOf(o.shop, o.unit.id, o.now);
  if (raw === undefined || !sel.pax.length) return { ok: true, options, summary: null, nonce: null, shop: info };
  const cab = await laCabinsOf(o, o.unit.id, at.slot.departureId, refs, sel, m.seatCodes, { rows: map.rows });
  if (isFail(cab)) return cab;
  const line: LineReq = { ...lineOf(o.unit.id, o.productId, at.slot.departureId, at.slot.optionId, m), wholeCabinIds: cab.ids };
  const s = await summaryOf(ctx, line, cat, { date: at.date, token: at.token, timeText: at.slot.timeText, tenantId: o.shop.tenantId, tz: o.unit.tz }, null, true);
  if (!s.ok) return s.code === "NOT_FOUND" ? NOT_FOUND() : s;
  return { ok: true, options, summary: { ...s.s, cabins: cab.picked.map(laLine) }, nonce: issueBookFormNonce({ now: o.now, scope: { tenantId: o.shop.tenantId, purpose: "hold" } }), shop: info };
}

/**
 * TRIPS L1.5b1 ▸ เนื้อหาที่เผยแพร่ของสินค้าเรือ — ช่อง/ตัวเลือกภาษาชุดเดียวกับหน้าทัวร์ (loadPublicProduct: title · body.summary/itinerary/includes · meetingPoint.text)
 * อ่านด้วยเงื่อนไขมองเห็นชุดเดิม (ACTIVE + LIVEABOARD + ร้าน/หน่วยนี้) อีกครั้ง · ไม่พบ ⇒ null · คำสั่งเดียว ◂
 */
async function laContentOf(o: OpenedProduct, locale: BookLocale): Promise<BookLiveaboardVM["product"] | null> {
  const p = await prisma.tripProduct.findFirst({ where: { id: o.productId, tenantId: o.shop.tenantId, unitId: o.unit.id, status: "ACTIVE", productType: "LIVEABOARD" }, select: { title: true, body: true, meetingPoint: true } });
  if (!p) return null;
  const text = (v: unknown): BookText => {
    const l = localize(isRec(v) ? (v as I18nText) : null, locale);
    return { text: l.text, fallback: l.fallback };
  };
  const part = (v: unknown, k: string): BookText => text(isRec(v) ? v[k] : null);
  return { title: text(p.title), summary: part(p.body, "summary"), itinerary: part(p.body, "itinerary"), includes: part(p.body, "includes"), meeting: part(p.meetingPoint, "text") };
}
/**
 * TRIPS L1.5a2 ▸ หน้าเรือ (GET · อ่านอย่างเดียว · ใบ L1.5 §2.6): รอบที่มีผังของเดือน `m` (YYYY-MM · ไม่ส่ง ⇒ เดือนของ `d` · ไม่งั้นเดือนปัจจุบันตามเวลาร้าน)
 * + ผังเคบินของรอบที่เลือก (`d` + `t` · กติกาเลือกรอบเดียวกับ quoteBookSelection) — ด่านเดียวกับ quoteBookSelection ทางเรือ (ร้าน/สินค้า/ถังอ่าน/ปุ่มจอง/เวลาถือ)
 * ไม่มี id ภายใน · ไม่มีจำนวนเตียง/เหตุไม่ว่าง/ผู้ถือ/เวลา · ทัวร์/สินค้าที่มองไม่เห็น ⇒ NOT_FOUND รูปเดียว (ตัวหาเรือ)
 */
export type BookLiveaboardResult = { ok: true; vm: BookLiveaboardVM } | BookFail;
export async function loadBookLiveaboardVM(input: { shop: unknown; productSlug: unknown; query?: unknown; acceptLanguage?: unknown; clientKey: unknown }, opts?: BookFlowOpts): Promise<BookLiveaboardResult> {
  try {
    const o = await openProduct({ shop: field(input, "shop"), productSlug: field(input, "productSlug"), kind: "liveaboard", clientKey: field(input, "clientKey") }, opts);
    if (isFail(o)) return o;
    const short = await holdTimeGate(o);
    if (short) return { ...short, shopSlug: o.shop.slug };
    const q = field(input, "query");
    const locale = bookLocaleOf(str(q, "lang"), field(input, "acceptLanguage"));
    const dRaw = str(q, "d");
    const d = dRaw === null ? null : isBookYmd(dRaw) ? dRaw : undefined;
    if (d === undefined) return fail("INVALID", { fields: ["d"] });
    const mRaw = str(q, "m");
    const month = mRaw !== null && /^\d{4}-(0[1-9]|1[0-2])$/.test(mRaw) ? mRaw : d ? d.slice(0, 7) : utcToLocal(o.unit.tz, o.now).ymd.slice(0, 7);
    const ref = { tenantId: o.shop.tenantId, unitId: o.unit.id, productId: o.productId, tz: o.unit.tz };
    const range = await loadBookBerthRange(ref, `${month}-01`, laMonthEnd(month), { now: o.now, locale });
    if (!range) return fail("UNAVAILABLE");
    const [{ info }, brand, product] = await Promise.all([shopInfoOf(o.shop, o.unit.id, o.now), bookBrandOf(o.shop), laContentOf(o, locale)]);
    if (!product) return NOT_FOUND();
    const vm: BookLiveaboardVM = { shop: info, brand, locale, product, tz: { name: o.unit.tz, offsetMin: offsetMinOf(o.unit.tz, o.now) }, cancelRows: [], month, departures: laDeparturesOf(o.shop.tenantId, range), slot: null, cabins: [], cabinTypes: [], left: 0, maxSeats: BOOK_MAX_SEATS };
    // TRIPS L1.5b2 ▸ F5: ไม่ระบุเดือน/วัน และเดือนนี้ไม่มีรอบให้เลือก ⇒ บอกเดือนแรกข้างหน้าที่มีรอบ (หน้าเปิดเดือนนั้น · `month` ความหมายเดิม) ◂
    if (d === null) {
      const first = str(q, "m") === null && vm.departures.every((x) => x.state === "CLOSED") ? await findFirstBerthMonth(ref, laMonthEnd(month), o.now) : null;
      return { ok: true, vm: first ? { ...vm, firstMonth: first } : vm };
    }
    const day = await loadBookDay(ref, d, { now: o.now, locale, berthOnly: true, freeCabins: true });
    if (!day) return fail("UNAVAILABLE");
    const chosen = chooseSlot(o.shop.tenantId, day, slotParam(q));
    if (!chosen) return fail("INVALID", { fields: ["d"] });
    const cat = await loadBookCatalog({ tenantId: o.shop.tenantId, unitId: o.unit.id, productId: o.productId }, locale);
    const map = await laMapOf(o, ctxOf(o, o.unit.id, locale), { unitId: o.unit.id, productId: o.productId, slot: chosen.slot }, cat, locale);
    return { ok: true, vm: { ...vm, slot: { date: d, token: chosen.token, timeText: chosen.slot.timeText, state: laSlotState(chosen.slot, map.left) }, cabins: map.cabins, cabinTypes: map.cabinTypes, left: map.left, cancelRows: map.cancelRows, tz: { name: o.unit.tz, offsetMin: offsetMinOf(o.unit.tz, new Date(chosen.slot.startsAt)) } } };
  } catch {
    return fail("BUSY");
  }
}
const laMonthEnd = (month: string): string => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y ?? 1970, m ?? 1, 0)).toISOString().slice(0, 10);
};
/** รอบของเดือน ⇒ VM (token ตามกติกา Y3 ของ chooseSlot: รอบที่แยกกันไม่ได้ในวันเดียวกัน ⇒ token null) · state ไม่บอกจำนวน */
function laDeparturesOf(tenantId: string, rows: BookBerthDepRow[]): BookLaDepartureVM[] {
  const keyOf = (s: BookBerthDepRow): string => JSON.stringify([s.localDate, Date.parse(s.startsAt), s.timeText, s.optionName.text, s.optionName.fallback]);
  const seen = new Map<string, number>();
  for (const s of rows) seen.set(keyOf(s), (seen.get(keyOf(s)) ?? 0) + 1);
  return rows.map((s) => ({
    token: (seen.get(keyOf(s)) ?? 0) > 1 ? null : bookSlotToken(tenantId, s.departureId),
    date: s.localDate,
    endDate: s.endDate,
    timeText: s.timeText,
    optionName: s.optionName,
    state: s.saleBlock !== null ? "CLOSED" : s.freeCabins > 0 ? "OPEN" : "FULL", // นับเคบินว่าง ไม่ใช่เตียง (Q2) ◂
    freeCabins: s.saleBlock !== null ? 0 : s.freeCabins, // มติผู้คุม 03ก ข้อ 1 ◂
  }));
}

// ═══════════════ 2) ถือที่ ═══════════════
/** ฟอร์มของหน้าสินค้า ⇒ ถือที่ (holdTrips) · nonce เดิม = ตะกร้าเดิม (ส่งซ้ำ/ยิงพร้อมกันได้ผลเดียว) */
export async function startBookHold(input: { shop: unknown; productSlug: unknown; kind?: unknown; form: unknown; acceptLanguage?: unknown; clientKey: unknown }, opts?: BookFlowOpts): Promise<BookHoldResult> {
  try {
    const form = plainForm(field(input, "form"));
    // TRIPS L1.5a1b ▸ หน้าเรือ: ?a= ตัดทิ้งเงียบก่อนทุกอย่าง (Q7 · ไม่ผูกลิงก์ · ไม่มีส่วนลด) · c = ref เคบิน · x.* z ไม่รับ ◂
    const laAsk = field(input, "kind") === "liveaboard";
    if (laAsk) delete form.a;
    const cRefs = laAsk ? parseBookCabins(form.c) : null;
    const d = isBookYmd(form.d) ? form.d : null;
    const selRaw = parseBookSelection(plainSelection(form, laAsk));
    const backQuery: Record<string, string> = {
      ...(form.lang === "th" || form.lang === "en" ? { lang: form.lang } : {}),
      ...(d ? { m: d.slice(0, 7), d } : {}),
      ...(slotParam(form) ? { t: slotParam(form) ?? "" } : {}),
      ...(cRefs ? { c: cRefs.join(",") } : {}),
      ...(selRaw ? selectionQuery(selRaw) : {}),
      ...(typeof form.a === "string" && BOOK_CODE_RE.test(form.a) ? { a: form.a } : {}), // TRIPS A1.8a ▸ พารหัสกลับหน้าสินค้า (§3.3) ◂
      ...(typeof form.s === "string" && BOOK_CODE_RE.test(form.s) ? { s: form.s } : {}),
    };
    const lang: BookLocale | null = form.lang === "th" || form.lang === "en" ? form.lang : null;
    const o = await openProduct(input, opts);
    if (isFail(o)) return o.back ? { ...o, back: { ...o.back, query: backQuery }, lang } : o;
    const locale = bookLocaleOf(lang, field(input, "acceptLanguage"));
    const back: BookRehold = { ...(o.la ? { kind: "liveaboard" as const } : {}), productSlug: o.productSlug, query: backQuery };
    const withBack = (f: BookFail): BookFail => (f.code === "NOT_FOUND" ? NOT_FOUND() : { ...f, shopSlug: o.shop.slug, back, lang });
    // ข้อ 4 (ต่อ · มติ Y1): เวลาถือของร้านสั้นเกิน ⇒ ปิดก่อนถังถือ/บริการ
    const short = await holdTimeGate(o);
    if (short) return withBack(short);
    // ข้อ 5: ฟอร์ม (ผิด = ไม่กินโควตาถือ ไม่เรียกบริการ)
    const nc = checkNonce(o.secret, form.nonce, o.now, { tenantId: o.shop.tenantId, purpose: "hold" });
    if (!nc.ok) return withBack(nc.code === "INVALID" ? fail("INVALID", { fields: ["nonce"] }) : fail(nc.code));
    const seenRaw = form.seen;
    if (typeof seenRaw !== "string" || !/^\d{1,12}$/.test(seenRaw)) return withBack(fail("INVALID", { fields: ["seen"] }));
    const seen = Number(seenRaw);
    if (!d) return withBack(fail("INVALID", { fields: ["d"] }));
    if (!selRaw) return withBack(fail("INVALID", { fields: selectionFieldsOf(plainSelection(form, o.la)) })); // TRIPS L1.5a1b r1 ▸ m-2: ทางเรือไม่รายงานช่อง extras/zone ◂
    if (!selRaw.pax.length) return withBack(fail("INVALID", { fields: ["pax"] }));
    if (o.la && !cRefs) return withBack(fail("INVALID", { fields: ["c"] })); // TRIPS L1.5a1b ▸ ◂
    // มติ Y2 (ปิด W7): ฟอร์มถือต้องระบุรอบ — ไม่มี `t` ⇒ INVALID(t) · ไม่ถอยไปรอบแรกที่ขายได้ (ทางสำรองนั้นมีเฉพาะ GET · quoteBookSelection)
    const askedSlot = typeof form.t === "string" && form.t !== "" ? form.t : null;
    if (askedSlot === null) return withBack(fail("INVALID", { fields: ["t"] }));
    // ข้อ 6: ref → id
    const day = await loadBookDay({ tenantId: o.shop.tenantId, unitId: o.unit.id, productId: o.productId, tz: o.unit.tz }, d, o.la ? { now: o.now, locale, berthOnly: true } : { now: o.now, locale });
    if (!day) return withBack(fail("UNAVAILABLE"));
    // ตัวอ้างรอบต้องชี้รอบจริงของวันนั้น — หาไม่เจอ (รอบถูกลบ/ไม่อยู่ในรายการขายแล้ว/รูปเดิม HHMM จากหน้าที่เปิดค้าง) ⇒ SLOT_CLOSED กลับหน้าสินค้า
    // ห้ามถอยไปถือรอบอื่น (มติ W7 · คู่ W5) · พบแต่ขายไม่ได้ ⇒ blockCode ข้างล่าง
    const k = BOOK_SLOT_TOKEN_RE.test(askedSlot) ? day.findIndex((x) => bookSlotToken(o.shop.tenantId, x.departureId) === askedSlot) : -1;
    const slot = k >= 0 ? day[k] : undefined;
    if (!slot) return withBack(fail("SLOT_CLOSED"));
    const chosen = { slot, token: askedSlot };
    const cat = await loadBookCatalog({ tenantId: o.shop.tenantId, unitId: o.unit.id, productId: o.productId }, locale);
    const mapped = mapSelection(o.secret, o.shop.tenantId, cat, selRaw);
    if (!mapped.ok) return withBack(fail("INVALID", { fields: mapped.fields }));
    if (!selectionSeatsOk(selRaw, mapped.m.seatCodes, BOOK_MAX_SEATS)) return withBack(fail("INVALID", { fields: ["pax"] }));
    // TRIPS L1.5a2 ▸ m-1: หน้าเรืออ่านตะกร้าของ nonce นี้ก่อนด่านเคบิน (เตียงที่ตะกร้าเดิมถืออยู่ไม่นับว่าไม่ว่าง ⇒ ส่งซ้ำได้ผลเดิม) · ทัวร์อ่านที่เดิม ◂
    const basketToken = mac(o.secret, `trips.public.basket.v1:${o.shop.tenantId}:${nc.nonce}`).toString("base64url");
    const basketOfNonce = () => findBookBasket({ tenantId: o.shop.tenantId, unitIds: o.shop.units.map((u) => u.id) }, sha256hex(basketToken));
    const cabinsWith = (b: Awaited<ReturnType<typeof findBookBasket>>) => laCabinsOf(o, o.unit.id, chosen.slot.departureId, cRefs, selRaw, mapped.m.seatCodes, { mine: b ? b.holds.map((x) => x.id) : [] }); // TRIPS L1.5a1b ▸ ด่าน platform ก่อนบริการ ◂
    let early = o.la ? await basketOfNonce() : undefined;
    let cab = o.la ? await cabinsWith(early ?? null) : null;
    if (cab && isFail(cab) && cab.code === "CABIN_TAKEN" && early === null) {
      // r1 m-2: ฟอร์มเดียวกันยิงซ้อน — ตะกร้าของ nonce นี้อาจเพิ่งบันทึกหลังอ่านครั้งแรก ⇒ อ่านซ้ำหนึ่งครั้ง (พบ ⇒ ตรวจเคบินใหม่โดยยกเว้นเตียงของตะกร้านั้น)
      early = await basketOfNonce();
      if (early) cab = await cabinsWith(early);
    }
    if (cab && isFail(cab)) return withBack(cab);
    const blocked = blockCode(chosen.slot.saleBlock);
    if (blocked) return withBack(fail(blocked));
    // ตะกร้าของ nonce นี้ (มติ W2): มีแล้ว ⇒ ส่งซ้ำ/ดับเบิลคลิก — ข้ามถัง แล้ววิ่งเส้นผลซ้ำของ holdTrips (คีย์เดิม ⇒ ผลเดิม · คำขอต่าง ⇒ STALE_FORM)
    // มติ Y7: ตะกร้ายังไม่ยืนยันแต่ไม่มีที่ถือที่ยังมีผล (ปล่อยแล้วด้วย "ถือใหม่"/หมดเวลา) ⇒ ฟอร์มนี้ใช้ไม่ได้แล้ว STALE_FORM กลับหน้าสินค้า
    const existing = early !== undefined ? early : await findBookBasket({ tenantId: o.shop.tenantId, unitIds: o.shop.units.map((u) => u.id) }, sha256hex(basketToken));
    if (existing && existing.status !== "CHECKED_OUT" && !existing.holds.some((x) => x.status === "ACTIVE" && Date.parse(x.expiresAt) > o.now.getTime())) {
      return withBack(fail("STALE_FORM"));
    }
    // ข้อ 8 (ก่อนถังถือ · มติ Y4): ยอดที่ลูกค้าเห็นต้องเท่ายอดของบริการตอนนี้ (มติ R6) — ราคาเปลี่ยน ⇒ PRICE_CHANGED โดยไม่เสียโควตาถือ (ถังอ่านนับแล้ว)
    const ctx = ctxOf(o, o.unit.id, locale);
    const line: LineReq = cab ? { ...lineOf(o.unit.id, o.productId, chosen.slot.departureId, chosen.slot.optionId, mapped.m), wholeCabinIds: cab.ids } : lineOf(o.unit.id, o.productId, chosen.slot.departureId, chosen.slot.optionId, mapped.m);
    // TRIPS A1.8a ▸ ตรึง attribution ตอนถือ: ผูก a/s ฝั่งเซิร์ฟเวอร์อีกครั้ง (ไม่เชื่อค่าจากการเปิดหน้า) · ลิงก์มีผลเฉพาะเมื่อคิดราคาได้จริง (OE-13) ◂
    const link = o.la ? null : await bookLinkOf(o.shop.tenantId, o.productId, o.unit.id, form.a); // TRIPS L1.5a1b ▸ Q7 ◂
    const staffUserId = typeof form.s === "string" ? await resolveBookStaff(o.shop.tenantId, o.unit.id, form.s) : null;
    const attribution = { ...(link ? { linkId: link.linkId } : {}), ...(staffUserId ? { staffCode: staffUserId } : {}) };
    const quote = { lines: [line], ...(link || staffUserId ? { attribution } : {}) };
    const qt = await quoteTrips(ctx, quote);
    if (!qt.ok) return withBack(mapService(qt, o.la));
    // nonce เดิม = ตะกร้าเดิม: ลิงก์/พนักงานขายต่างจากที่ตะกร้าตรึงไว้ ⇒ STALE_FORM (ไม่ได้ตะกร้าที่สองหรือ attribution ใหม่)
    if (existing && existing.status !== "CHECKED_OUT") {
      const att = await basketAttributionOf(o.shop.tenantId, existing.basketId);
      if ((att?.linkId ?? null) !== (qt.value.agent && link ? link.linkId : null) || (att?.staffUserId ?? null) !== staffUserId) return withBack(fail("STALE_FORM"));
    }
    const payable = qt.value.totals.payable.satang;
    if (qt.value.totals.payable.currency !== "THB" || !isInt(payable)) return withBack(fail("UNAVAILABLE"));
    if (payable !== seen) return withBack(fail("PRICE_CHANGED", { totalSatang: payable }));
    // ข้อ 7: ถังถือต่อเครื่อง (X8) + ถังต่อรอบต่อเครื่อง (R7 · มติ W2: นับเฉพาะตะกร้าใหม่) — คำสั่งเดียว ปิดเมื่อพัง
    // เต็มจริง ⇒ holdLimited (ข้อความ "เครื่องนี้ถือที่รอบนี้หลายครั้งแล้ว" · มติ Y5) · ค่าตั้งอ่านไม่ได้/ด่านล่ม ⇒ ข้อความกลาง
    if (!existing) {
      const lim = await rateLimitsOf(o.shop.tenantId, o.unit.id, o.now);
      if (!lim) return withBack(limiterDown());
      const hg = await gate(
        [
          { name: "hb", key: `trips:hold:${o.shop.tenantId}:${o.clientKey}`, limit: lim.hold, windowMs: HOUR_MS },
          { name: "sb", key: `trips:slot:${o.shop.tenantId}:${chosen.slot.departureId}:${o.clientKey}`, limit: BOOK_SLOT_HOLD_PER_HOUR, windowMs: HOUR_MS },
        ],
        o.now,
        opts,
      );
      if (hg) return withBack(hg.reason === "LIMIT" ? { ...hg, holdLimited: true } : hg);
    }
    const h = await holdTrips(ctx, { quote, quoteId: qt.value.quoteId, quoteExpiresAt: qt.value.expiresAt, idempotencyKey: `bh_${sha256hex(nc.nonce).slice(0, 64)}`, basketToken });
    if (!h.ok) return withBack(mapService(h, o.la));
    const sel = makeSel(o.secret, o.shop.tenantId, o.unit.id, basketToken, {
      p: refOf(o.secret, o.shop.tenantId, "product", o.productId),
      s: chosen.token,
      n: selRaw.pax.map((p) => [p.code, p.qty]),
      x: selRaw.extras.map((x) => [x.ref, x.qty]),
      z: selRaw.zone,
      q: qt.value.quoteId,
      t: payable,
      ra: link && typeof form.a === "string" ? form.a : null,
      rs: staffUserId && typeof form.s === "string" ? form.s : null,
      c: cab ? cab.refs : null, // TRIPS L1.5a1b ▸ ref ไม่ใช่ id ◂
      g: cab ? scheduleMark(quoteDueVMs(qt.value, o.unit.tz)) : null, // TRIPS L1.5b2 ◂
    });
    return { ok: true, basketToken, sel, expiresAt: h.value.expiresAt, shopSlug: o.shop.slug, lang };
  } catch {
    return fail("BUSY");
  }
}

// ═══════════════ ตะกร้าจาก token + sel (หน้ายืนยัน · ยืนยัน) ═══════════════
type Held = {
  o: Opened;
  unit: { id: string; tz: string };
  basket: NonNullable<Awaited<ReturnType<typeof findBookBasket>>>;
  payload: SelPayload;
  dep: BookDepartureRow;
  basketToken: string;
  rehold: BookRehold;
  /** TRIPS L1.5a1b ▸ ตะกร้าของสินค้าเรือ (ตัดสินจากสินค้าของรอบที่ถือ · ไม่ใช่จากคำขอ) ◂ */
  la: boolean;
};
/** token ตะกร้า + sel ⇒ ตะกร้าของร้านนี้ (ลายเซ็นถูก · สินค้าตรง) — ผิดทุกกรณี ⇒ NOT_FOUND รูปเดียว */
async function heldBasket(o: Opened, basketToken: unknown, sel: unknown, locale: BookLocale, lang: string | null): Promise<Held | BookFail> {
  if (typeof basketToken !== "string" || !BOOK_BASKET_TOKEN_RE.test(basketToken) || typeof sel !== "string" || sel.length > BOOK_SEL_MAX) return NOT_FOUND();
  const basket = await findBookBasket({ tenantId: o.shop.tenantId, unitIds: o.shop.units.map((u) => u.id) }, sha256hex(basketToken));
  if (!basket || basket.channel !== "WEB" || basket.holds.length !== 1) return NOT_FOUND();
  const unit = unitOf(o.shop, basket.unitId);
  if (!unit) return NOT_FOUND();
  const payload = readSel(o.secret, o.shop.tenantId, unit.id, basketToken, sel);
  if (!payload) return NOT_FOUND();
  const dep = await loadBookDeparture({ tenantId: o.shop.tenantId, unitId: unit.id, tz: unit.tz }, basket.holds[0]?.departureId ?? "", locale);
  if (!dep || refOf(o.secret, o.shop.tenantId, "product", dep.productId) !== payload.p) return NOT_FOUND();
  const la = dep.product.productType === "LIVEABOARD";
  if (la !== (payload.c !== null && payload.c !== undefined)) return NOT_FOUND();
  // TRIPS L1.5a1b ▸ หน้าเรือ: kind + c (ref เดิม) + n.* · ไม่มี a (Q7) ◂
  const rehold: BookRehold = la ? {
    kind: "liveaboard",
    productSlug: dep.product.slug,
    query: { ...(lang === "th" || lang === "en" ? { lang } : {}), m: dep.localDate.slice(0, 7), d: dep.localDate, ...(payload.s ? { t: payload.s } : {}), c: (payload.c ?? []).join(","), ...selectionQuery(selectionOfSel(payload)), ...(payload.rs ? { s: payload.rs } : {}) },
  } : {
    productSlug: dep.product.slug,
    query: { ...(lang === "th" || lang === "en" ? { lang } : {}), m: dep.localDate.slice(0, 7), d: dep.localDate, ...(payload.s ? { t: payload.s } : {}), ...selectionQuery(selectionOfSel(payload)), ...(payload.ra ? { a: payload.ra } : {}), ...(payload.rs ? { s: payload.rs } : {}) },
  };
  return { o, unit, basket, payload, dep, basketToken, rehold, la };
}
/** ตะกร้ายืนยันแล้ว ⇒ DONE + token ของการจองในตะกร้า */
function doneOf(h: Held): BookFail | null {
  if (h.basket.status !== "CHECKED_OUT") return null;
  const id = h.basket.bookingIds[0];
  const token = id ? bookingPublicToken(id) : null;
  return token ? { ok: false, code: "DONE", token, shopSlug: h.o.shop.slug } : fail("UNAVAILABLE");
}
/**
 * ที่ถือยังใช้ยืนยันได้ ⇒ เวลาหมด · หมด/ตะกร้าไม่ OPEN ⇒ null
 * มติ W1: เหลือเวลาถือ < BOOK_HOLD_USABLE_SEC (ระยะ "อย่าโอน" + เวลากรอก/โอน) ⇒ ถือว่าหมดแล้ว — ไม่สร้างการจองที่จ่ายไม่ทัน
 */
function holdUntilOf(h: Held): string | null {
  if (h.basket.status !== "OPEN") return null;
  const usableFrom = h.o.now.getTime() + BOOK_HOLD_USABLE_SEC * 1000;
  const live = h.basket.holds.filter((x) => x.status === "ACTIVE" && Date.parse(x.expiresAt) > usableFrom);
  if (live.length !== h.basket.holds.length || !live.length) return null;
  return live.map((x) => x.expiresAt).sort()[0] ?? null;
}
async function lineOfHeld(h: Held, locale: BookLocale): Promise<{ ok: true; line: LineReq; cat: BookCatalog; cabins?: BookCabinLineVM[] } | { ok: false; fields: BookFormField[] }> {
  const cat = await loadBookCatalog({ tenantId: h.o.shop.tenantId, unitId: h.unit.id, productId: h.dep.productId }, locale);
  const mapped = mapSelection(h.o.secret, h.o.shop.tenantId, cat, selectionOfSel(h.payload));
  if (!mapped.ok) return mapped;
  const line = lineOf(h.unit.id, h.dep.productId, h.dep.departureId, h.dep.optionId, mapped.m);
  if (!h.la) return { ok: true, line, cat };
  // TRIPS L1.5a1b ▸ ref ของ sel → เคบินของรอบ (ref ที่ไม่ตรงแล้ว ⇒ ช่อง c) ◂
  const rows = await loadBookCabins({ tenantId: h.o.shop.tenantId, unitId: h.unit.id }, h.dep.departureId, { locale });
  const got = (h.payload.c ?? []).map((r) => rows.find((x) => cabinRefOf(h.o.secret, h.o.shop.tenantId, h.dep.departureId, x.cabinId) === r));
  if (!got.length || got.some((x) => x === undefined)) return { ok: false, fields: ["c"] };
  const picked = rows.filter((r) => got.includes(r)); // เรียงตามผัง (ไม่ใช่ลำดับ ref)
  return { ok: true, line: { ...line, wholeCabinIds: picked.map((x) => x.cabinId).sort() }, cat, cabins: picked.map(laLine) }; // TRIPS L1.5a2 ▸ + เคบินของสรุป ◂
}

// ═══════════════ 3) หน้ายืนยัน ═══════════════
/** หน้ายืนยัน (ผู้จอง + สรุป + ผู้ขาย + ยอมรับ) — ราคาเปลี่ยนตั้งแต่ถือ ⇒ PRICE_CHANGED (ยอดเดิม + ยอดใหม่ + ลิงก์ถือใหม่ · ห้ามแสดงยอดใหม่เงียบ ๆ) */
export async function loadBookCheckout(input: { shop: unknown; basketToken: unknown; sel: unknown; lang?: unknown; acceptLanguage?: unknown; clientKey: unknown }, opts?: BookFlowOpts): Promise<BookCheckoutResult> {
  try {
    const o = await openShop(input, opts);
    if (isFail(o)) return o;
    const lang = str(input, "lang");
    const locale = bookLocaleOf(lang, field(input, "acceptLanguage"));
    const h = await heldBasket(o, field(input, "basketToken"), field(input, "sel"), locale, lang);
    if (isFail(h)) return h;
    const done = doneOf(h);
    if (done) return done;
    // TRIPS L1.5b2 ▸ F3: ทางเรือ ผลที่จองต่อไม่ได้ทุกแบบพาทางกลับไปเลือกเคบิน + ตราร้าน (ทัวร์: ผลเดิมทุกคีย์) ◂
    const stop = async (f: BookFail): Promise<BookFail> => {
      if (!h.la || f.code === "NOT_FOUND") return f;
      const brand = await bookBrandOf(o.shop).catch(() => null);
      return { ...f, shopSlug: o.shop.slug, rehold: h.rehold, ...(brand ? { brand } : {}) };
    };
    const st = await bookSaleState({ tenantId: o.shop.tenantId, unitId: h.unit.id, productId: h.dep.productId }, o.now);
    // ร้านปิดรับจองออนไลน์ (ไม่ใช่เรื่องเคบิน) ⇒ ทางเรือบอกเหตุ + ทางติดต่อร้านเสมอ ให้จอไม่พูดว่าเคบินหลุด
    if (st !== "OPEN") return await stop(fail("UNAVAILABLE", { shopSlug: o.shop.slug, ...(h.la || st === "BOOKING_OFF" || st === "SHOP_CONFIRMS" ? { reason: st } : {}), ...(h.la ? { shop: (await shopInfoOf(o.shop, h.unit.id, o.now)).info } : {}) }));
    const holdUntil = holdUntilOf(h);
    // ทางเรือ: ที่ถือถูกปล่อย (ปุ่มเปลี่ยนเคบิน/ร้านปล่อย) ไม่ใช่หมดเวลา ⇒ เหตุ "RELEASED" (จอไม่พูดว่าหมดเวลา)
    const released = h.la && h.basket.holds.some((x) => x.status === "RELEASED");
    if (!holdUntil) return await stop(fail("HOLD_EXPIRED", { shopSlug: o.shop.slug, rehold: h.rehold, ...(released ? { reason: "RELEASED" } : {}) }));
    const l = await lineOfHeld(h, locale);
    if (!l.ok) return await stop(fail("UNAVAILABLE", { shopSlug: o.shop.slug, rehold: h.rehold }));
    const ctx = ctxOf(o, h.unit.id, locale);
    // TRIPS A1.8a ▸ ลิงก์ของตะกร้า (ฝั่งเซิร์ฟเวอร์ · L2) — ลิงก์ใช้ไม่ได้แล้ว ⇒ ราคาตรง ≠ ราคาตอนถือ ⇒ PRICE_CHANGED (ยอดเดิม/ยอดใหม่ · OE-9) ◂
    const linkId = (await basketAttributionOf(o.shop.tenantId, h.basket.basketId))?.linkId ?? null;
    const qt = await quoteTrips(ctx, { lines: [l.line], ...(linkId ? { attribution: { linkId } } : {}) });
    if (!qt.ok) return await stop({ ...mapService(qt, h.la), ...(qt.code === "NOT_FOUND" ? {} : { shopSlug: o.shop.slug }) });
    const payable = qt.value.totals.payable.satang;
    // TRIPS A1.8b ▸ ตะกร้าผูกลิงก์แต่ใบเสนอราคาไม่มีชั้นเอเจนซี่แล้ว (ลิงก์เพิกถอน/หมดอายุ/เอเจนซี่ระงับ) ⇒ เหตุ "LINK" ให้หน้าบอกว่าส่วนลดจากลิงก์ใช้ไม่ได้แล้ว ◂
    const linkGone = linkId !== null && !qt.value.agent;
    const changed = async (): Promise<BookFail> => {
      const brand = await bookBrandOf(o.shop).catch(() => null); // อ่านตราสินค้าไม่ได้ ⇒ ยังบอกราคาเปลี่ยนได้
      // TRIPS L1.5b2 ▸ F1: ทางเรือ ยอดเท่าเดิมแต่งวดต่างจากตอนถือ ⇒ เหตุ "DUE" + งวดใหม่ (sel รุ่นเก่าไม่มีลายนิ้วมือ ⇒ ไม่อ้าง) ◂
      const schedule = h.la && payable === h.payload.t && h.payload.g ? quoteDueVMs(qt.value, h.unit.tz) : null;
      const due = schedule && scheduleMark(schedule) !== h.payload.g ? { reason: "DUE", schedule } : {};
      return fail("PRICE_CHANGED", { ...(brand ? { brand } : {}), heldTotalSatang: h.payload.t, totalSatang: payable, rehold: h.rehold, shopSlug: o.shop.slug, ...(linkGone ? { reason: "LINK" } : {}), ...due });
    };
    if (qt.value.quoteId !== h.payload.q) return await changed();
    const s0 = await summaryOf(ctx, l.line, l.cat, { date: h.dep.localDate, token: h.payload.s, timeText: h.dep.timeText, tenantId: o.shop.tenantId, ...(h.la ? { tz: h.unit.tz } : {}) }, linkId, h.la);
    if (!s0.ok) return s0.code === "NOT_FOUND" ? NOT_FOUND() : await stop({ ...s0, shopSlug: o.shop.slug });
    const s = l.cabins ? { ...s0, s: { ...s0.s, cabins: l.cabins } } : s0; // TRIPS L1.5a2 ▸ หน้าเรือ: เคบินของสรุป ◂
    if (s.s.totalSatang !== payable) return await changed();
    const bar = linkId && !linkGone ? await linkBrandOf(o.shop.tenantId, linkId) : null; // TRIPS A1.8b ▸ แถบจากตะกร้า (ไม่ใช่ URL · L2) ◂
    const nonce = issueBookFormNonce({ now: o.now, scope: { tenantId: o.shop.tenantId, purpose: "confirm" } });
    if (!nonce) return await stop(fail("UNAVAILABLE"));
    const [{ info, licenseNo }, brand] = await Promise.all([shopInfoOf(o.shop, h.unit.id, o.now), bookBrandOf(o.shop)]);
    return {
      ok: true,
      vm: {
        shop: info,
        brand,
        locale,
        product: { slug: h.dep.product.slug, title: h.dep.product.title },
        date: h.dep.localDate,
        ...(h.la ? { endDate: h.dep.endDate } : {}), // TRIPS L1.5b2 ◂
        timeText: h.dep.timeText,
        summary: s.s,
        holdUntil,
        holdUntilLocal: localHm(h.unit.tz, new Date(holdUntil)),
        confirmByLocal: localHm(h.unit.tz, new Date(Date.parse(holdUntil) - BOOK_HOLD_USABLE_SEC * 1000)),
        cancelRows: s.s.cancelRows,
        legal: { licenseNo, termsVersion: BOOK_TERMS_VERSION },
        form: { nonce },
        agent: bar?.name ? { name: bar.name } : null,
      },
    };
  } catch {
    return fail("BUSY");
  }
}

// ═══════════════ 4) ยืนยันการจอง ═══════════════
/** ฟอร์มหน้ายืนยัน ⇒ confirmTrips (จ่ายตอนนี้ · การจอง HOLD จนร้านรับเงิน) · ผู้จองตรวจเข้ม (§4.1) ก่อนถึงบริการ */
export async function confirmBookHold(
  input: { shop: unknown; basketToken: unknown; sel: unknown; form: unknown; clientKey: unknown },
  opts?: BookFlowOpts,
): Promise<BookConfirmResult> {
  try {
    const clientKey = str(input, "clientKey");
    const o = await openShop(input, opts, async (shop) =>
      clientKey === null ? null : { buckets: [{ name: "cb", key: `trips:confirm:${shop.tenantId}:${clientKey}`, limit: BOOK_CONFIRM_PER_HOUR, windowMs: HOUR_MS }] },
    );
    if (isFail(o)) return o;
    const form = plainForm(field(input, "form"));
    const lang: BookLocale | null = form.lang === "th" || form.lang === "en" ? form.lang : null;
    const locale = bookLocaleOf(lang, null);
    const h = await heldBasket(o, field(input, "basketToken"), field(input, "sel"), locale, lang);
    if (isFail(h)) return h;
    const done = doneOf(h);
    if (done) return { ...done, lang };
    const slug = { shopSlug: o.shop.slug, lang };
    const st = await bookSaleState({ tenantId: o.shop.tenantId, unitId: h.unit.id, productId: h.dep.productId }, o.now);
    if (st !== "OPEN") return fail("UNAVAILABLE", { ...slug, ...(st === "BOOKING_OFF" || st === "SHOP_CONFIRMS" ? { reason: st } : {}) });
    if (!holdUntilOf(h)) return fail("HOLD_EXPIRED", { ...slug, rehold: h.rehold });
    // ข้อ 5: ฟอร์ม — ผิด ⇒ ไม่เรียกบริการ (ไม่มีการจอง · ไม่มี Party ใหม่ · มติ R10)
    const nc = checkNonce(o.secret, form.nonce, o.now, { tenantId: o.shop.tenantId, purpose: "confirm" });
    if (!nc.ok) return nc.code === "INVALID" ? fail("INVALID", { ...slug, fields: ["nonce"] }) : fail(nc.code, slug);
    const seenRaw = form.seen;
    if (typeof seenRaw !== "string" || !/^\d{1,12}$/.test(seenRaw)) return fail("INVALID", { ...slug, fields: ["seen"] });
    if (form.accept !== "on" && form.accept !== "1" && form.accept !== "true") return fail("ACCEPT_REQUIRED", slug);
    const name = bookerNameOf(form.name);
    const phone = bookerPhoneOf(form.phone);
    const email = bookerEmailOf(form.email);
    const bad: BookFormField[] = [];
    if (name === null) bad.push("name");
    if (phone === null) bad.push("phone");
    if (email === null) bad.push("email");
    if (bad.length) return fail("INVALID", { ...slug, fields: bad });
    if (Number(seenRaw) !== h.payload.t) return fail("PRICE_CHANGED", { ...slug, heldTotalSatang: h.payload.t, totalSatang: h.payload.t, rehold: h.rehold });
    const l = await lineOfHeld(h, locale);
    if (!l.ok) return fail("INVALID", { ...slug, fields: l.fields });
    // ข้อ 8: รอบปิด/เลยเวลาปิดรับหลังถือ — บริการไม่ตรวจเอง (หนี้ §12 ข้อ 1 · T0.4c) ⇒ ตรวจก่อนเรียก
    const ctx = ctxOf(o, h.unit.id, locale);
    const av = await getAvailability(ctx, { departureId: h.dep.departureId });
    if (!av.ok) return av.code === "NOT_FOUND" ? NOT_FOUND() : fail("BUSY", slug);
    const blocked = blockCode(av.value.saleBlock);
    if (blocked) return fail(blocked, slug);
    const booker = { name: name ?? "", phone: phone ?? "", ...(email ? { email } : {}) };
    const r = await confirmTrips(ctx, {
      holdIds: h.basket.holds.map((x) => x.id),
      basketId: h.basket.basketId,
      basketToken: h.basketToken,
      quote: { lines: [l.line] },
      quoteId: h.payload.q,
      idempotencyKey: `bc_${sha256hex(nc.nonce).slice(0, 64)}`,
      booker,
      pay: { method: "PAY_NOW" },
    });
    if (r.ok) {
      const token = r.value[0]?.publicToken;
      return typeof token === "string" ? { ok: true, token, shopSlug: o.shop.slug, lang } : fail("BUSY", slug);
    }
    // ยืนยันไม่ ok ⇒ อ่านตะกร้าใหม่ก่อนแปลง (มติ R9)
    const again = await heldBasket(o, h.basketToken, field(input, "sel"), locale, lang);
    if (!isFail(again)) {
      const d2 = doneOf(again);
      if (d2) return { ...d2, lang };
    }
    // TRIPS A1.8a r2 ▸ G2 (m-1): ลิงก์ใช้ไม่ได้ตอนยืนยัน ⇒ "ราคาเปลี่ยน" (ยอดตอนถือ · ยอดตรงไม่มีลิงก์) + ถือใหม่โดยไม่พารหัสลิงก์ (ไม่ใช่ BUSY วนซ้ำ) ◂
    if (r.code === "STATE_CONFLICT" && isRec(r.details) && r.details.reason === "LINK_INVALID") {
      const direct = await quoteTrips(ctx, { lines: [l.line] });
      const q0 = Object.fromEntries(Object.entries(h.rehold.query).filter(([k]) => k !== "a"));
      return fail("PRICE_CHANGED", { ...slug, reason: "LINK", heldTotalSatang: h.payload.t, ...(direct.ok ? { totalSatang: direct.value.totals.payable.satang } : {}), rehold: { ...h.rehold, query: q0 } }); // TRIPS A1.8b ▸ reason ◂
    }
    const m = mapService(r, h.la);
    if (m.code === "NOT_FOUND") return m;
    if (m.code === "PRICE_CHANGED") return { ...m, ...slug, heldTotalSatang: h.payload.t, rehold: h.rehold };
    if (m.code === "HOLD_EXPIRED") return { ...m, ...slug, rehold: h.rehold };
    return { ...m, ...slug };
  } catch {
    return fail("BUSY");
  }
}

// ═══════════════ 4b) ถือใหม่จากหน้ายืนยัน (มติ W2) ═══════════════
/**
 * ปุ่ม "ถือใหม่" ของหน้ายืนยัน (ราคาเปลี่ยน/ใกล้หมดเวลา): ปล่อยที่ถือของตะกร้าเดิมด้วยสิทธิ์ของ token ตะกร้า (capKey `basket:<sha256>` ของบริการ)
 * แล้วคืนหน้าสินค้าพร้อมการเลือกเดิม — ตะกร้ายืนยันแล้ว ⇒ DONE · ที่ถือหมด/ปล่อยแล้ว = ไม่มีอะไรต้องปล่อย · บริการปฏิเสธด้วยเหตุอื่น ⇒ BUSY (ไม่พาไปถือซ้อน)
 * ไม่มีฟอร์มให้ตรวจ (ไม่มีค่าที่กรอก) · ไม่กินถังถือ (การปล่อยไม่เพิ่มที่ถือ)
 */
export async function releaseBookHold(input: { shop: unknown; basketToken: unknown; sel: unknown; lang?: unknown; clientKey: unknown }, opts?: BookFlowOpts): Promise<BookReleaseResult> {
  try {
    const o = await openShop(input, opts);
    if (isFail(o)) return o;
    const lr = field(input, "lang");
    const lang: BookLocale | null = lr === "th" || lr === "en" ? lr : null;
    const locale = bookLocaleOf(lang, null);
    const h = await heldBasket(o, field(input, "basketToken"), field(input, "sel"), locale, lang);
    if (isFail(h)) return h;
    const done = doneOf(h);
    if (done) return { ...done, lang };
    const slug = { shopSlug: o.shop.slug, lang };
    if (h.basket.status === "OPEN") {
      const ctx = ctxOf(o, h.unit.id, locale);
      const capKey = `basket:${sha256hex(h.basketToken)}`;
      for (const x of h.basket.holds) {
        if (x.status !== "ACTIVE") continue;
        const r = await releaseHold(ctx, { holdId: x.id, reason: "public.rehold", capKey });
        if (!r.ok && r.code !== "HOLD_EXPIRED" && r.code !== "HOLD_NOT_FOUND") return fail("BUSY", { ...slug, rehold: h.rehold });
      }
    }
    return { ok: true, shopSlug: o.shop.slug, back: h.rehold };
  } catch {
    return fail("BUSY");
  }
}

// ═══════════════ 5) หน้าการจอง ═══════════════
/** หน้าการจองของลูกค้าจาก token (ผูกร้านใน URL) — จ่าย (QR ยอดล็อกของบริการ) / วอเชอร์ / หมดเวลา / ยกเลิก / จบแล้ว */
export async function openBookReservation(input: { shop: unknown; token: unknown; lang?: unknown; acceptLanguage?: unknown; clientKey: unknown }, opts?: BookFlowOpts): Promise<BookReservationResult> {
  try {
    const clientKey = str(input, "clientKey");
    let tokenLimit = 0;
    const o = await openShop(input, opts, async (shop) => {
      const lim = await rateLimitsOf(shop.tenantId, shop.units[0]?.id ?? "", nowOf(opts));
      if (!lim || clientKey === null) return null;
      tokenLimit = lim.token;
      return { buckets: [], peek: { key: `trips:token:${shop.tenantId}:${clientKey}`, limit: lim.token, windowMs: HOUR_MS } };
    });
    if (isFail(o)) return o;
    const token = field(input, "token");
    /** ค้นไม่เจอ ⇒ +1 ถังเดา token ของเครื่อง (คำสั่งแยก · หนี้ที่รับในมติ) — นับไม่ได้ ⇒ ปิด */
    const missed = async (): Promise<BookFail> => {
      if (tokenLimit < 1) return limiterDown();
      try {
        const sql = Prisma.sql`WITH ${rateBucketCte("tb", `trips:token:${o.shop.tenantId}:${o.clientKey}`, HOUR_MS, o.now.getTime())} SELECT (SELECT "count" FROM tb) AS "tc"`;
        const rows = await queryOf(opts)(sql);
        const c = Array.isArray(rows) && isRec(rows[0]) ? intOf(rows[0].tc) : null;
        return c === null ? limiterDown() : NOT_FOUND();
      } catch {
        return limiterDown();
      }
    };
    if (typeof token !== "string" || !BOOK_RES_TOKEN_RE.test(token)) return missed();
    const row = await findBookReservation({ tenantId: o.shop.tenantId, unitIds: o.shop.units.map((u) => u.id) }, sha256hex(token));
    if (!row) return missed();
    const unit = unitOf(o.shop, row.unitId);
    const lang = str(input, "lang");
    const locale = bookLocaleOf(lang, field(input, "acceptLanguage"));
    if (!unit) return NOT_FOUND();
    const dep = await loadBookDeparture({ tenantId: o.shop.tenantId, unitId: unit.id, tz: unit.tz }, row.departureId, locale);
    const snap = isRec(row.policySnapshot) ? row.policySnapshot : null;
    const items = pricedOf(snap?.lines);
    const totals = totalsOf(snap?.totals);
    // รอร้านยืนยัน (AWAIT_SHOP = W1.2b) ⇒ ข้อความของตัวเอง ไม่ใช่ "ยังจองออนไลน์ไม่ได้" (มติ W5) + รหัสการจอง/ทางติดต่อร้าน (มติ Y6 · ไม่สัญญาว่าร้านจะติดต่อ)
    if (row.status === "PENDING") return fail("UNAVAILABLE", { reason: "PENDING", pending: { bookingCode: row.code, shop: (await shopInfoOf(o.shop, unit.id, o.now)).info } });
    const state = reservationStateOf({ status: row.status, holdExpiresAt: row.holdExpiresAt, now: o.now.toISOString() });
    if (!dep || !items || !totals || !state || snap?.currency !== "THB") return fail("UNAVAILABLE");
    const cat = await loadBookCatalog({ tenantId: o.shop.tenantId, unitId: unit.id, productId: dep.productId }, locale);
    const link = await bookingLinkBrandOf(o.shop.tenantId, row.bookingId); // TRIPS A1.8b ▸ D10: การจองผ่านลิงก์ (ชื่อเฉพาะเมื่อ showBrand) ◂
    const built = lineVMs(items, totals, cat, { split: link !== null, label: link?.name ? { text: link.name, fallback: false } : null });
    if (!built) return fail("UNAVAILABLE");
    const ladder = Array.isArray(snap.cancelLadder)
      ? snap.cancelLadder.flatMap((s) => (isRec(s) && isInt(s.daysBefore) && isInt(s.refundBp) ? [{ daysBefore: s.daysBefore, refundBp: s.refundBp }] : []))
      : [];
    const total = totals.payableSatang;
    const outstanding = outstandingOf({ status: row.status, payableSatang: total, paidSatang: row.paidSatang });
    let people = 0;
    for (const it of items) if (it.kind === "SEAT") people += it.qty;
    const waiverRequired = await waiverRequiredOf(o.shop.tenantId, unit.id, dep, o.now);
    const ctx = ctxOf(o, unit.id, locale);
    // TRIPS T1.6b ▸ รอบปัจจุบันถูกร้านยกเลิก (ใบสั่ง T1.6b §5.3): อ่านก่อนก้อนจ่าย/วอเชอร์ · ได้ค่า ⇒ ไม่สร้าง QR/ไม่มีจัดการ · อ่านไม่ได้/ผิดรูป ⇒ BUSY (ไม่ใช่วอเชอร์) ◂
    const dcRow = state === "VOUCHER" || state === "CANCELLED" ? await findBookDepCancel({ tenantId: o.shop.tenantId, unitId: unit.id }, row.bookingId, row.departureId) : null;
    const depCancel = dcRow ? bookDepCancelOf(dcRow, { paidSatang: dcRow.paidSatang, refundedSatang: dcRow.refundedSatang, now: o.now, tz: unit.tz }) : null;
    if (dcRow && !depCancel) return fail("BUSY");

    let finalState = state;
    let pay: BookPayVM = null;
    let voucher: BookReservationVM["voucher"] = null;
    const holdUntil = state === "PAY" ? row.holdExpiresAt : null;
    if (state === "PAY" && holdUntil) {
      // เหลือเวลาถือน้อยกว่าระยะเผื่อ ⇒ ไม่ออก QR (ตัดสินที่ตัวโหลด · มติ R8)
      // QR เฉพาะการจองที่ร้านเป็นผู้เก็บเงิน (มติ W5 Y7) — AGENT ⇒ เอเจนซี่เก็บเงินเอง · ค่าอื่นที่ไม่ใช่ SHOP ⇒ ไม่มี QR + ข้อความกลาง
      if (row.collectMode === "AGENT") pay = { unavailable: "AGENT_COLLECTS" };
      else if (row.collectMode !== "SHOP") pay = { unavailable: "NOT_SHOP" };
      else if (Date.parse(holdUntil) - o.now.getTime() < BOOK_PAY_MARGIN_SEC * 1000) pay = { unavailable: "TOO_LATE" };
      else {
        const pi = await tripPaymentIntent(ctx, { publicToken: token });
        if (pi.ok) pay = { amountSatang: pi.value.amountSatang, qrSvgDataUrl: pi.value.svgDataUrl, receiverName: pi.value.displayName };
        else if (pi.code === "STATE_CONFLICT" && pi.details?.reason === "NO_PROMPTPAY_RECEIVER") pay = { unavailable: "NO_RECEIVER" };
        else if (pi.code === "STATE_CONFLICT" && pi.details?.reason === "NOTHING_DUE") pay = { unavailable: "NOTHING_DUE" };
        else if (pi.code === "HOLD_EXPIRED") finalState = "EXPIRED";
        else return fail("BUSY");
      }
    } else if (state === "VOUCHER" && !depCancel) {
      const payload = bookVoucherQrPayload(o.shop.tenantId, row.code);
      if (!payload) return fail("UNAVAILABLE");
      const svg = await QRCode.toString(payload, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
      voucher = { qrSvgDataUrl: `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}` };
    }
    const live = finalState === "PAY" && holdUntil !== null;
    const [{ info }, brand] = await Promise.all([shopInfoOf(o.shop, unit.id, o.now), bookBrandOf(o.shop)]);
    // TRIPS W1.3 ▸ ก้อน "จัดการการจอง" (ใบสั่ง W1.3 §3.2 · K8 K10) — ข้อเท็จจริงอ่านไม่ได้ ⇒ ไม่มีปุ่ม (ENDED) · ไม่มี id/ข้อมูลบุคคล ◂
    const facts = depCancel ? null : await findBookSelfFacts({ tenantId: o.shop.tenantId, unitId: unit.id }, row.bookingId).catch(() => null);
    const manage = selfManageVMOf({ status: row.status, startsAt: dep.startsAt, now: o.now.toISOString(), holdExpiresAt: row.holdExpiresAt, paidSatang: row.paidSatang, facts, productType: dep.product.productType }); // TRIPS L1.5a1b ▸ Q6 ◂
    // TRIPS W1.4a ▸ ก้อนหมดเวลา (ใบสั่ง W1.4 §4.2) — สถานะอื่น ⇒ null ◂
    const expired = finalState === "EXPIRED" ? await expiredVMOf(o, unit, dep, row, items, cat, facts, lang === "th" || lang === "en" ? lang : null, locale) : null;
    const laRes = dep.product.productType === "LIVEABOARD" ? await laReservationOf(o.shop.tenantId, unit, dep.productId, row.bookingId, locale, o.now) : null; // TRIPS L1.5a2 ▸ ทัวร์ไม่อ่านเพิ่ม ◂
    return {
      ok: true,
      vm: {
        shop: info,
        brand,
        locale,
        code: row.code,
        state: finalState,
        product: { slug: dep.product.slug, title: dep.product.title },
        date: dep.localDate,
        timeText: dep.timeText,
        lines: built.lines,
        totalSatang: total,
        paidSatang: row.paidSatang,
        outstandingSatang: outstanding,
        holdUntil: live ? holdUntil : null,
        holdUntilLocal: live && holdUntil ? localHm(unit.tz, new Date(holdUntil)) : null,
        payByLocal: live && holdUntil ? localHm(unit.tz, new Date(Date.parse(holdUntil) - BOOK_PAY_MARGIN_SEC * 1000)) : null,
        payByDate: live && holdUntil ? utcToLocal(unit.tz, new Date(Date.parse(holdUntil) - BOOK_PAY_MARGIN_SEC * 1000)).ymd : null,
        pay: finalState === "PAY" ? pay : null,
        voucher,
        todo: bookTodoOf({ status: row.status, outstandingSatang: outstanding, people, named: row.named, waiverRequired, waiversSigned: row.waiversSigned }),
        cancelRows: cancelRowsOf(ladder),
        cancelUntil: cancelDeadlinesOf(ladder, dep.localDate, utcToLocal(unit.tz, o.now).ymd),
        manage,
        selfCancelled: facts?.cancelledBySelf === true,
        selfVerifyNonce: manage.cancel !== null ? issueSelfFormNonce({ now: o.now, scope: { tenantId: o.shop.tenantId, purpose: "verify", token } }) : null,
        expired,
        ...(depCancel && { outstandingSatang: 0, todo: [], cancelRows: [], cancelUntil: [] }), // TRIPS T1.6b ▸ §5.3 ◂
        depCancel,
        link: link ? { agentName: link.name } : null, // TRIPS A1.8b ◂
        ...(laRes ? { ...laRes, endDate: dep.endDate } : {}), // TRIPS L1.5a2 ▸ เรือ: cabins · dues · reminderDays ◂ · L1.5b2 endDate
      },
    };
  } catch {
    return fail("BUSY");
  }
}
/**
 * TRIPS W1.4a ▸ ก้อนหมดเวลา: ที่ว่างของรอบเดิมตอนนี้ (getAvailability WEB) · ลิงก์ถือที่ใหม่ = GET ไปหน้าสินค้าพร้อมการเลือกเดิม (ไม่มี token เดิม/ข้อมูลผู้จอง · มติ C-2 C-3)
 * ไม่มีลิงก์เมื่อ: ร้านปิดจอง/สินค้าไม่ขายสาธารณะ · รอบเดิมปิด · การจองผ่านเอเจนซี่ · snapshot อ่านไม่ได้ · รอบเดิมเต็ม ⇒ ลิงก์ + ก้อนรอบเต็มของวันเดิม — อ่านอย่างเดียว ◂
 */
async function expiredVMOf(o: Opened, unit: { id: string; tz: string }, dep: BookDepartureRow, row: BookReservationRow, items: PricedLike[], cat: BookCatalog, facts: { channel: string; agentAccountId: string | null } | null, lang: BookLocale | null, locale: BookLocale): Promise<BookExpiredVM> {
  const tenantId = o.shop.tenantId;
  const held = row.heldUntil ? new Date(row.heldUntil) : null;
  const av = await getAvailability(ctxOf(o, unit.id, locale), { departureId: row.departureId }).catch(() => null);
  const a = av && av.ok ? av.value : null;
  const la = dep.product.productType === "LIVEABOARD";
  // TRIPS L1.5b2 ▸ F4: การจองเรือ ⇒ นับเคบินที่ลูกค้าเลือกได้จริง (laFree เดียวกับผัง) ไม่ใช่เตียง · อ่านไม่ได้ ⇒ null (ไม่บอกที่ว่าง) ◂
  const cabins = la && a && a.saleBlock === null ? await loadBookCabins({ tenantId, unitId: unit.id }, row.departureId, { locale }).then((rs) => rs.filter(laFree).length).catch(() => null) : null;
  const now: BookExpiredVM["now"] = !a ? null : a.saleBlock !== null ? { state: "CLOSED", left: 0 } : la ? (cabins === null ? null : { state: cabins > 0 ? "OPEN" : "FULL", left: cabins }) : { state: a.publicLeft <= 0 ? "FULL" : a.showLeft ? "LOW" : "OPEN", left: a.publicLeft };
  const agent = row.collectMode === "AGENT" || !facts || facts.channel.startsWith("AGENT") || facts.agentAccountId !== null;
  const secret = o.secret;
  const lateState = await lateStateOf({ tenantId, unitId: unit.id }, row.bookingId).catch(() => null); // TRIPS W1.4b2 ▸ ผลเดียวใช้ทั้งซ่อนลิงก์ (เดิม) และก้อนลูกค้า (bookLateOf) ◂
  const late = row.paidSatang > 0 || lateState?.hadLateRequest !== false; // TRIPS W1.4b ▸ มีเงิน/คำขอ LATE ⇒ ไม่มีลิงก์ถือใหม่ · ก้อนรอบเต็ม (อ่านไม่ได้ ⇒ ซ่อน) ◂
  const open = !late && now !== null && now.state !== "CLOSED" && !agent && (await bookSaleState({ tenantId, unitId: unit.id, productId: dep.productId }, o.now)) === "OPEN"; // TRIPS W1.4b ▸ !late ◂
  // มติ D13: รายการเสริมที่พาไปได้ = ที่หน้าสินค้าเสนอจริง (optionsOf ตัวเดียวกับหน้า) · ที่หน้าไม่เสนอ (เช่นต่อวัน/ต่อคืนของทริปหลายวัน) ⇒ ไม่พา + partial
  const slot: BookDaySlot = { departureId: row.departureId, optionId: dep.optionId, optionName: { text: null, fallback: false }, startsAt: dep.startsAt, startTime: dep.startTime, timeText: dep.timeText, status: "OPEN", publicLeft: now?.left ?? 0, saleBlock: null };
  // TRIPS L1.5a1b ▸ การจองเรือ: ลิงก์ถือใหม่ = หน้าเรือ (path l/) + ref เคบินเดิมของรอบ (c) + n.* · ไม่มีเสริม/โซน/a · ไม่มีก้อนรอบเต็ม (ทางเลือกของก้อนนั้นเป็นหน้าทัวร์) ◂
  const laC = la && open ? (await loadBookingCabinIds({ tenantId, unitId: unit.id }, row.bookingId).catch(() => [] as string[])).map((id) => cabinRefOf(secret, tenantId, row.departureId, id)).sort() : [];
  if (la) {
    const lsel = open && laC.length ? reholdSelectionOf(items, { paxCodes: cat.paxTypes.filter((p) => p.active).map((p) => p.code), extras: [], zones: [], skipExtras: cat.extras.map((e) => e.id) }) : null;
    const lt = bookSlotToken(tenantId, row.departureId);
    const lq = { ...(lang ? { lang } : {}), m: dep.localDate.slice(0, 7), d: dep.localDate, ...(lt ? { t: lt } : {}), c: laC.join(","), ...(lsel?.query ?? {}) };
    const lrh = lsel && now?.state !== "FULL" ? { href: bookSelectHref(o.shop.slug, { kind: "liveaboard", productSlug: dep.product.slug, query: lq }), partial: lsel.partial } : null;
    return { heldUntilDate: held ? utcToLocal(unit.tz, held).ymd : null, heldUntilLocal: held ? localHm(unit.tz, held) : null, now, rehold: lrh, full: null, open, agency: agent, late: bookLateOf(lateState) };
  }
  const offered = open ? new Set((await optionsOf(o, ctxOf(o, unit.id, locale), { unitId: unit.id, productId: dep.productId, slot, token: null }, cat).catch(() => null))?.extras.map((e) => e.ref) ?? []) : new Set<string>();
  const sel = open
    ? reholdSelectionOf(items, {
        paxCodes: cat.paxTypes.filter((p) => p.active).map((p) => p.code),
        extras: cat.extras.map((e) => ({ id: e.id, ref: refOf(secret, tenantId, "extra", e.id) })).filter((e) => offered.has(e.ref)),
        zones: cat.zones.filter((z) => z.active).map((z) => ({ id: z.id, ref: refOf(secret, tenantId, "zone", z.id) })),
        skipExtras: cat.extras.filter((e) => e.mandatory).map((e) => e.id),
      })
    : null;
  const t = bookSlotToken(tenantId, row.departureId);
  const back = { ...(lang ? { lang } : {}), m: dep.localDate.slice(0, 7), d: dep.localDate, ...(t ? { t } : {}) };
  // E1: รอบเดิมเต็ม ⇒ ไม่มีลิงก์ถือที่ใหม่ (หน้าปลายทางจะถอยไปวันอื่น) — ก้อนรอบเต็ม (วันใกล้เคียง) เป็นทางไปต่อ
  const rehold = sel && now?.state !== "FULL" ? { href: bookSelectHref(o.shop.slug, { productSlug: dep.product.slug, query: { ...back, ...sel.query } }), partial: sel.partial } : null;
  const seats = items.reduce((n, it) => n + (it.usesCapacity ? it.qty : 0), 0);
  const nq = Object.fromEntries(Object.entries(sel?.query ?? {}).filter(([k]) => k.startsWith("n.")));
  // ก้อนรอบเต็มเฉพาะเมื่อถือใหม่ทางเว็บได้ (ไม่ใช่เอเจนซี่ · สินค้ายังรับจองทันที · มติ D4)
  const full = open && now?.state === "FULL" ? await bookFullOf(o.shop, { productId: dep.productId, productSlug: dep.product.slug, unit, date: dep.localDate, slot: t, error: null, want: seats > 0 ? seats : null, nq, lang, locale }, o.now) : null;
  return { heldUntilDate: held ? utcToLocal(unit.tz, held).ymd : null, heldUntilLocal: held ? localHm(unit.tz, held) : null, now, rehold, full, open, agency: agent, late: bookLateOf(lateState) }; // TRIPS W1.4b2 ▸ late ◂
}
/**
 * TRIPS L1.5a2 ▸ ก้อนเรือของหน้าการจอง (ใบ L1.5 §2.6 · Q9 ก): เคบิน + งวดจากคำสั่งเดียว (loadBookReservationLa) · reminderDays = T16 ของสินค้า เฉพาะเมื่อ
 * ข้อความเตือนงวดถึงลูกค้าจริง — ชนิด paymentDue เปิด (trips.msg.enabled ชั้นสินค้า) + ผูกแชตกับการจองแล้ว (ทางเดียวที่การจอง WEB มีผู้รับ) + มีงวดค้าง (OPEN/PARTLY_PAID) ที่ยังไม่ครบ
 * อ่านค่าตั้งไม่ได้ ⇒ [] (ไม่สัญญาสิ่งที่ไม่รู้) ◂
 */
async function laReservationOf(tenantId: string, unit: { id: string; tz: string }, productId: string, bookingId: string, locale: BookLocale, now: Date): Promise<{ cabins: BookCabinLineVM[]; dues: BookResDueVM[]; reminderDays: number[] }> {
  const r = await loadBookReservationLa({ tenantId, unitId: unit.id }, bookingId, locale);
  const dues: BookResDueVM[] = r.dues.map((d) => ({ kind: d.kind, amountSatang: d.amountSatang, paidSatang: d.paidSatang, state: d.status, dueLocal: utcToLocal(unit.tz, d.dueAt).ymd }));
  const pending = r.dues.some((d) => (d.status === "OPEN" || d.status === "PARTLY_PAID") && d.dueAt.getTime() > now.getTime());
  let reminderDays: number[] = [];
  if (r.linked && pending) {
    try {
      const S = await resolveSettings({ tenantId }, [K_MSG_ENABLED, K_REMINDER_DAYS], { unitId: unit.id, productId }, now);
      const en = S[K_MSG_ENABLED]?.value;
      const days = S[K_REMINDER_DAYS]?.value;
      if (isRec(en) && en.paymentDue === true && Array.isArray(days)) reminderDays = [...new Set(days.filter((x): x is number => isInt(x) && x >= 0))].sort((a, b) => b - a);
    } catch {
      reminderDays = [];
    }
  }
  return { cabins: r.cabins, dues, reminderDays };
}
const K_MSG_ENABLED = "trips.msg.enabled";
const K_REMINDER_DAYS = "trips.pay.reminderDaysBefore";
/** สินค้านี้ต้องเซ็นเอกสารรับทราบความเสี่ยงไหม (ค่าตั้ง trips.waiver.requiredFor · อ่านไม่ได้ ⇒ ไม่แสดงรายการนี้) */
async function waiverRequiredOf(tenantId: string, unitId: string, dep: BookDepartureRow, now: Date): Promise<boolean> {
  try {
    const v = (await resolveSettings({ tenantId }, [K_WAIVER], { unitId, productId: dep.productId }, now))[K_WAIVER]?.value;
    return v === "ALL" || (v === "SCUBA_ONLY" && dep.product.deepDive);
  } catch {
    return false;
  }
}
