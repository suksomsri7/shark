// ─────────────────────────────────────────────────────────────
// platform/ticket-buy.ts — ชั้นหน้าเว็บซื้อตั๋วของลูกค้าไม่ล็อกอิน (RUN TRIPS K1.3 a2 · ระดับเต็ม · แบบ platform/trips-book แต่ไม่ import trips)
// ใบ ledger/trips-briefs/K1.3-current.md (รอบ a2) · K1.3.md §3.6 §5 · OQ279 (Q8 Q10) · สัญญาที่ข้อสอบตรึง wo-notes/trips-K1.3a2-oracle.md
//
// ด่าน (ลำดับตายตัว · ด่านล่ม ⇒ ไม่เรียกบริการ): 1 IP → 2 ถัง (SQL เดียว · พัง ⇒ ปิด) → 3 ร้าน resolvePublicUnit(…,"TICKET") →
//   4 สวิตช์ (เส้นขาย 5 ตัว · ผ่าน publicEventsOf) → 5 กุญแจ SESSION_SECRET ≥ 32 → 6 คุกกี้เครื่อง → 7 ฟอร์ม/nonce → 8 บริการ
// 🔴 clientKey ที่ส่งเข้าบริการ = รหัสเครื่องจากคุกกี้ tk_dev ที่ลายเซ็นถูกเท่านั้น (ห้าม IP · IP ใช้กับถังเท่านั้น และเป็นค่าแฮช)
// 🔴 tk_hold / tk_ord เข้ารหัส AES-256-GCM (ทึบ + ยืนยันความถูกต้อง) ผูกร้าน+หน่วย · tk_hold ผูกเครื่องด้วย · ผลนอก setCookies ไม่มี id ภายใน/token
// 🔴 ไม่อ่านค่าตั้ง/ตารางเอง (นอก ChatRateBucket ผ่าน rateBucketCte) · ไม่ import next/headers (คุกกี้เข้า/ออกเป็นข้อมูล) · ไม่ throw · ไม่ log ผู้ซื้อ
// ─────────────────────────────────────────────────────────────
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/core/db";
import { rateBucketCte } from "@/lib/core/rate-limit-db";
import { resolvePublicUnit } from "@/lib/core/storefront";
import { canonicalClientIp } from "./client-ip";
import {
  cancelPublicOrder,
  publicEventsOf,
  publicNamesOf,
  publicOrderOf,
  publicShopContactOf,
  releasePublicHold,
  sellView,
  submitTicketSlip as submitSlipOfOrder,
  ticketPaymentIntent,
  ticketSellable,
  ticketSlipStateOf,
  type PublicEventCard,
  type PublicOrderView,
  type PublicSlipView,
  type TicketSlipFile,
  type TicketSlipOpts,
} from "@/lib/modules/ticket";
import { SLIP_ACCEPT_TYPES, SLIP_MAX_BYTES } from "@/lib/payment/slip-shared";
import {
  TICKET_CONFIRM_LIMIT,
  TICKET_COOKIES,
  TICKET_DEVICE_MAX_AGE_SEC,
  TICKET_FORM_MAX_SEC,
  TICKET_FORM_MIN_SEC,
  TICKET_HOLD_COOKIE_MAX_SEC,
  TICKET_HOLD_LIMIT,
  TICKET_LIMITER_DOWN_RETRY_SEC,
  TICKET_MAX_QTY,
  TICKET_ORDER_KEEP,
  TICKET_ORDER_MAX_AGE_SEC,
  TICKET_PICK_DAYS,
  TICKET_READ_LIMIT,
  TICKET_SHOP_DAYS,
  TICKET_SLIP_QR_MAX,
  TICKET_SLIP_SEND_LIMIT,
  ticketBuyFailOf,
  type TicketBuyErrorCode,
  type TicketBuyFail,
  type TicketCookie,
} from "./ticket-buy-core";

// ═══════════════ ชนิด ═══════════════
/** 🔴 opts = ฝั่งเซิร์ฟเวอร์/ข้อสอบเท่านั้น (put/del = ที่เก็บรูปสลิป) — action/route ห้ามส่งค่าจากคำขอเข้ามา */
export type TicketBuyOpts = { now?: Date; deps?: { query?: (sql: unknown) => Promise<unknown[]> } & NonNullable<TicketSlipOpts["deps"]> };
type Base = { tenantSlug: unknown; unitSlug: unknown; ip: unknown; cookies: unknown };
type Ok<T> = { ok: true; setCookies: TicketCookie[] } & T;
export type TicketShopResult =
  | Ok<{ shop: { name: string }; events: { ref: string; name: string; nameEn: string | null; venue: string | null; cover: string | null; minPriceSatang: number; nextStartsAt: string }[] }>
  | TicketBuyFail;
export type TicketPickResult =
  | Ok<{
      event: { ref: string; name: string; nameEn: string | null; venue: string | null; cover: string | null };
      types: { ref: string; name: string; nameEn: string | null; description: string | null; priceSatang: number }[];
      sessions: { ref: string; startsAt: string; localDate: string; status: string; publicLeft: number; left: Record<string, number> }[];
      nonce: string;
      serverNow: string;
    }>
  | TicketBuyFail;
export type TicketHoldResult = Ok<{ expiresAt: string }> | TicketBuyFail;
export type TicketCheckoutResult =
  /** r1 (M-3) ▸ hold นี้ยืนยันเป็นออเดอร์แล้ว ⇒ จอพาไปหน้าออเดอร์ `orderCode` (ออก tk_ord + ลบ tk_hold แล้ว) ◂ */
  | Ok<{ orderCode: string }>
  | Ok<{
      vm: { eventName: string; session: { startsAt: string; localDate: string }; lines: { typeName: string; qty: number; unitSatang: number }[]; totalSatang: number; expiresAt: string };
      nonce: string;
      serverNow: string;
    }>
  | TicketBuyFail;
export type TicketConfirmResult = Ok<{ code: string }> | TicketBuyFail;
export type TicketOrderResult = Ok<{ order: PublicOrderView }> | TicketBuyFail;
export type TicketPayResult = Ok<{ amountSatang: number; qrSvgDataUrl: string; receiverName: string; payBy: string; serverNow: string }> | TicketBuyFail;
/** K1.3 c2 ▸ ok = ร้านรับสลิปไว้แล้ว (ไม่ใช่ "จ่ายสำเร็จ" — ดูจาก order.status = PAID เท่านั้น) ◂ */
/** existing = ร้านมีสลิปใบก่อนรอตรวจอยู่ ⇒ รูปที่ส่งครั้งนี้ไม่ถูกเก็บ (at = เวลาของใบเดิม) ◂ */
export type TicketSlipSendResult = Ok<{ slip: PublicSlipView; existing?: true }> | TicketBuyFail;
export type TicketSlipStateResult = Ok<{ enabled: boolean; canSubmit: boolean; remaining: number; slip: PublicSlipView | null }> | TicketBuyFail;
export type TicketNamesResult = Ok<{ eventNameEn: string | null; types: { typeName: string; nameEn: string }[] }> | TicketBuyFail;
/** K1.3 b2c ▸ ชื่อร้าน + เบอร์/LINE ของร้าน (ร้านไม่ได้ตั้ง ⇒ null) ◂ */
export type TicketContactResult = Ok<{ shop: { name: string; phone: string | null; line: string | null } }> | TicketBuyFail;
export type TicketDoneResult = Ok<Record<never, never>> | TicketBuyFail;

// ═══════════════ ตัวช่วย ═══════════════
const SECRET_MIN = 32;
const DAY_MS = 86_400_000;
const isRec = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** อ่านช่องของ object จากผู้ใช้แบบไม่ throw (getter/Proxy) */
const field = (o: unknown, k: string): unknown => {
  try {
    return isRec(o) ? o[k] : undefined;
  } catch {
    return undefined;
  }
};
const str = (o: unknown, k: string, max = 4096): string | null => {
  const v = field(o, k);
  return typeof v === "string" && v.length <= max ? v : null;
};
const nowOf = (o: TicketBuyOpts | undefined): Date => (o?.now instanceof Date && Number.isFinite(o.now.getTime()) ? o.now : new Date());
const queryOf = (o: TicketBuyOpts | undefined): ((sql: unknown) => Promise<unknown[]>) =>
  typeof o?.deps?.query === "function" ? o.deps.query : (sql: unknown) => prisma.$queryRaw<unknown[]>(sql as Prisma.Sql);
const sha256hex = (s: string): string => createHash("sha256").update(s).digest("hex");
const mac = (secret: string, msg: string): Buffer => createHmac("sha256", secret).update(msg).digest();
const safeEq = (a: string, b: string): boolean => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
const intOf = (v: unknown): number | null => {
  const n = typeof v === "bigint" ? Number(v) : v;
  return typeof n === "number" && Number.isInteger(n) ? n : null;
};
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;
const REF_RE = /^[A-Za-z0-9_-]{22}$/;
const ymdTh = (d: Date): string => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
const isYmd = (s: unknown): s is string => typeof s === "string" && YMD_RE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const addDays = (ymd: string, n: number): string => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
/** m-7 (r1) ▸ กุญแจติดป้าย+รุ่น แบบ core/signed-link (`<ป้าย>` + SESSION_SECRET) · ทุก HMAC/กุญแจเข้ารหัสของชั้นนี้แตกจากตัวนี้ (แยกโดเมนด้วยข้อความ) ◂ */
const KEY_LABEL = "ticket-cookie:v1:";
const secretOf = (): string | null => {
  const s = process.env.SESSION_SECRET;
  return typeof s === "string" && s.length >= SECRET_MIN ? `${KEY_LABEL}${s}` : null;
};

const fail = (code: TicketBuyErrorCode, setCookies: TicketCookie[], extra?: Pick<TicketBuyFail, "fields" | "totalSatang" | "retryAfterSec" | "reason" | "slipReceived">): TicketBuyFail => ({
  ok: false,
  code,
  setCookies,
  ...(extra ?? {}),
});
/** ร้าน/หน่วยไม่พบ · สวิตช์ปิด · อีเวนต์ไม่รู้จัก ⇒ รูปเดียวกันทุกไบต์ (ไม่ออกคุกกี้) */
const notFound = (): TicketBuyFail => ({ ok: false, code: "NOT_FOUND", setCookies: [] });
const limiterDown = (): TicketBuyFail => fail("RATE_LIMITED", [], { reason: "LIMITER_DOWN", retryAfterSec: TICKET_LIMITER_DOWN_RETRY_SEC });
const noClient = (): TicketBuyFail => fail("RATE_LIMITED", [], { reason: "NO_CLIENT", retryAfterSec: TICKET_LIMITER_DOWN_RETRY_SEC });
/** ผลพลาดของบริการ ⇒ รหัสลูกค้า (ตาราง core · ไม่ส่ง details/messageTh ต่อ) */
const fromService = (r: unknown, setCookies: TicketCookie[]): TicketBuyFail => {
  const m = ticketBuyFailOf(r);
  return fail(m.code, setCookies, { ...(m.fields ? { fields: m.fields } : {}), ...(m.slipReceived ? { slipReceived: true as const } : {}) });
};
/** ทุกฟังก์ชันไม่ throw: ข้อผิดพลาดที่ไม่คาด ⇒ BUSY (ไม่ log ข้อมูลผู้ซื้อ) */
async function safe<T>(name: string, fn: () => Promise<T | TicketBuyFail>): Promise<T | TicketBuyFail> {
  try {
    return await fn();
  } catch (e) {
    console.error(`[ticket-buy] ${name}`, e instanceof Error ? e.name : "error");
    return fail("BUSY", []);
  }
}

// ═══════════════ ref สาธารณะ (HMAC ผูกร้าน · ≠ id · คงที่ข้ามคำขอ) ═══════════════
type RefKind = "event" | "session" | "type";
const refOf = (secret: string, tenantId: string, kind: RefKind, id: string): string => mac(secret, `ticket.public.ref.v1:${tenantId}:${kind}:${id}`).toString("base64url").slice(0, 22);

// ═══════════════ nonce ของฟอร์ม (ผูกร้าน + วัตถุประสงค์ · แบบ trips-book checkNonce · โดเมนของตั๋วเอง) ═══════════════
type Purpose = "hold" | "confirm";
const nonceMsg = (head: string, _x: string, tenantId: string, purpose: Purpose): string => `ticket.public.nonce.v2:${purpose}:${tenantId}:${head}`;
/**
 * r1 (M-1) ▸ nonce ยืนยันผูก hold ที่หน้ายืนยันแสดง: ส่วน `bind` = HMAC(sha256(holdId)) อยู่ในข้อความที่ลงลายเซ็น
 *   รูปถือ `<สุ่ม>.<วินาที>.<MAC>` · รูปยืนยัน `<สุ่ม>.<วินาที>.<bind 16>.<MAC>` (MAC อยู่ท้ายเสมอ ⇒ แก้ไบต์ใด = INVALID)
 *   ตรวจ: ลายเซ็น (INVALID) → อายุ (TOO_FAST/STALE_FORM) → ผู้เรียกเทียบ bind กับ hold ปัจจุบัน (ไม่ตรง ⇒ STALE_FORM) ◂
 */
const holdBind = (secret: string, holdId: string): string => mac(secret, `ticket.public.nonce-hold.v1:${sha256hex(holdId)}`).toString("base64url").slice(0, 16);
function issueNonce(secret: string, now: Date, tenantId: string, purpose: Purpose, holdId?: string): string {
  const rand = randomBytes(16).toString("base64url");
  const sec = String(Math.floor(now.getTime() / 1000));
  const head = holdId === undefined ? `${rand}.${sec}` : `${rand}.${sec}.${holdBind(secret, holdId)}`;
  return `${head}.${mac(secret, nonceMsg(head, "", tenantId, purpose)).toString("base64url").slice(0, 22)}`;
}
type NonceOk = { ok: true; nonce: string; bind: string | null };
function checkNonce(secret: string, v: unknown, now: Date, tenantId: string, purpose: Purpose): NonceOk | { ok: false; code: "INVALID" | "TOO_FAST" | "STALE_FORM" } {
  if (typeof v !== "string" || v.length > 100) return { ok: false, code: "INVALID" };
  const m = purpose === "confirm" ? /^([A-Za-z0-9_-]{22})\.(\d{1,12})\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{22})$/.exec(v) : /^([A-Za-z0-9_-]{22})\.(\d{1,12})()\.([A-Za-z0-9_-]{22})$/.exec(v);
  if (!m) return { ok: false, code: "INVALID" };
  const [, rand = "", sec = "", bind = "", got = ""] = m;
  const head = purpose === "confirm" ? `${rand}.${sec}.${bind}` : `${rand}.${sec}`;
  if (!safeEq(mac(secret, nonceMsg(head, "", tenantId, purpose)).toString("base64url").slice(0, 22), got)) return { ok: false, code: "INVALID" };
  const age = Math.floor(now.getTime() / 1000) - Number(sec);
  if (age < TICKET_FORM_MIN_SEC) return { ok: false, code: "TOO_FAST" };
  if (age > TICKET_FORM_MAX_SEC) return { ok: false, code: "STALE_FORM" };
  return { ok: true, nonce: v, bind: purpose === "confirm" ? bind : null };
}
const nonceFail = (code: "INVALID" | "TOO_FAST" | "STALE_FORM", set: TicketCookie[]): TicketBuyFail => (code === "INVALID" ? fail("INVALID", set, { fields: ["nonce"] }) : fail(code, set));

// ═══════════════ คุกกี้ ═══════════════
const cookie = (name: string, value: string, maxAgeSec: number, path: string): TicketCookie => ({ name, value, maxAgeSec, path, httpOnly: true, sameSite: "lax", secure: true });
const cookieIn = (cookies: unknown, name: string): string | null => str(cookies, name, 8192);

/** รหัสเครื่อง = `<สุ่ม 128 บิต>.<HMAC 22>` · ไม่มี/ผิดรูป/ลายเซ็นผิด ⇒ ออกใหม่ (เครื่องใหม่ ไม่ใช่เครื่องของเจ้าของค่าเดิม) */
const DEV_RE = /^([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{22})$/;
const devMac = (secret: string, rand: string): string => mac(secret, `ticket.public.device.v1:${rand}`).toString("base64url").slice(0, 22);
type Device = { rand: string; clientKey: string; set: TicketCookie[] };
function deviceOf(secret: string, cookies: unknown, path: string): Device {
  const v = cookieIn(cookies, TICKET_COOKIES.device);
  const m = v ? DEV_RE.exec(v) : null;
  if (m && safeEq(devMac(secret, m[1] ?? ""), m[2] ?? "")) {
    const rand = m[1] ?? "";
    return { rand, clientKey: `tkd_${rand}`, set: [] };
  }
  const rand = randomBytes(16).toString("base64url");
  return { rand, clientKey: `tkd_${rand}`, set: [cookie(TICKET_COOKIES.device, `${rand}.${devMac(secret, rand)}`, TICKET_DEVICE_MAX_AGE_SEC, path)] };
}

/** ซองเข้ารหัส AES-256-GCM (กุญแจแยกโดเมนจาก SESSION_SECRET · AAD = ชื่อคุกกี้ + ร้าน + หน่วย) ⇒ `v1.<iv|tag|ciphertext base64url>` */
const encKey = (secret: string): Buffer => mac(secret, "ticket.public.cookie.enc");
function seal(secret: string, aad: string, payload: unknown): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", encKey(secret), iv);
  c.setAAD(Buffer.from(aad, "utf8"));
  const ct = Buffer.concat([c.update(JSON.stringify(payload), "utf8"), c.final()]);
  return `v1.${Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64url")}`;
}
function unseal(secret: string, aad: string, v: string | null): unknown {
  if (!v || v.length > 6000) return null;
  const m = /^v1\.([A-Za-z0-9_-]{40,6000})$/.exec(v);
  if (!m) return null;
  try {
    const buf = Buffer.from(m[1] ?? "", "base64url");
    if (buf.length < 29) return null;
    const d = createDecipheriv("aes-256-gcm", encKey(secret), buf.subarray(0, 12));
    d.setAAD(Buffer.from(aad, "utf8"));
    d.setAuthTag(buf.subarray(12, 28));
    const pt = Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString("utf8");
    return JSON.parse(pt) as unknown;
  } catch {
    return null;
  }
}
const aadOf = (name: string, o: Opened): string => `${name}|${o.tenantId}|${o.unitId}`;

/** tk_hold: hold ล่าสุดของเครื่องในหน่วย (id ภายในอยู่ในซองเข้ารหัสเท่านั้น) */
type HoldCk = { h: string; q: string; e: string; s: string; d: string; a: string; x: number; t: number; p: [string, number][]; v: string };
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;
function readHoldCk(secret: string, o: Opened, cookies: unknown, dev: Device): HoldCk | null {
  const j = unseal(secret, aadOf(TICKET_COOKIES.hold, o), cookieIn(cookies, TICKET_COOKIES.hold));
  if (!isRec(j)) return null;
  const { h, q, e, s, d, a, x, t, p, v } = j;
  if (typeof v !== "string" || !safeEq(v, dev.rand)) return null; // ของเครื่องอื่น ⇒ เท่ากับไม่มี
  if (typeof h !== "string" || !ID_RE.test(h) || typeof q !== "string" || q.length > 200 || typeof e !== "string" || !ID_RE.test(e) || typeof s !== "string" || !ID_RE.test(s)) return null;
  if (!isYmd(d) || typeof a !== "string" || Number.isNaN(Date.parse(a)) || !Number.isSafeInteger(x) || !Number.isSafeInteger(t)) return null;
  if (!Array.isArray(p) || !p.length || p.length > TICKET_MAX_QTY) return null;
  const lines: [string, number][] = [];
  for (const l of p) {
    if (!Array.isArray(l) || typeof l[0] !== "string" || !ID_RE.test(l[0]) || !Number.isSafeInteger(l[1]) || (l[1] as number) < 1) return null;
    lines.push([l[0], l[1] as number]);
  }
  return { h, q, e, s, d, a, x: x as number, t: t as number, p: lines, v };
}
/** tk_ord: ออเดอร์ล่าสุดของคำขอ [{code, token ดิบ}] (ไม่มี orderId) */
/** สถานะที่ชั้นนี้เคยเห็น (ใช้เลือกตัวดันออกเท่านั้น · ไม่ใช่ความจริงของฐาน): p ค้าง/ไม่รู้ · d จ่ายแล้ว · x ยกเลิก/หมดเวลา */
type OrdSt = "p" | "d" | "x";
type OrdEntry = [code: string, token: string, st: OrdSt];
function readOrders(secret: string, o: Opened, cookies: unknown): OrdEntry[] {
  const j = unseal(secret, aadOf(TICKET_COOKIES.order, o), cookieIn(cookies, TICKET_COOKIES.order));
  if (!isRec(j) || !Array.isArray(j.o)) return [];
  const out: OrdEntry[] = [];
  for (const x of j.o.slice(0, TICKET_ORDER_KEEP))
    if (Array.isArray(x) && typeof x[0] === "string" && typeof x[1] === "string" && x[0].length <= 64 && x[1].length <= 256 && (x[2] === "p" || x[2] === "d" || x[2] === "x")) out.push([x[0], x[1], x[2]]);
  return out;
}
/**
 * r1 (m-4) ▸ ใส่ออเดอร์ไว้หน้าสุด (ใหม่สุดก่อน · code ซ้ำ ⇒ แทนที่) · เต็ม TICKET_ORDER_KEEP ⇒ ดันออก: ยกเลิก/หมดเวลาที่เก่าสุด → ค้างจ่าย/ไม่รู้ที่เก่าสุด → เก่าสุด
 *   สถานะมาจากที่ชั้นนี้เห็นตอนเปิดออเดอร์/ยกเลิก (ไม่เรียกบริการเพิ่ม) ◂
 */
function withOrder(list: OrdEntry[], e: OrdEntry): OrdEntry[] {
  const rest = list.filter(([c]) => c !== e[0]);
  while (rest.length >= TICKET_ORDER_KEEP) {
    const pickLast = (st: OrdSt) => { for (let i = rest.length - 1; i >= 0; i--) if (rest[i]?.[2] === st) return i; return -1; };
    const i = [pickLast("x"), pickLast("p")].find((n) => n >= 0) ?? rest.length - 1;
    rest.splice(i, 1);
  }
  return [e, ...rest];
}
const ordCookie = (secret: string, o: Opened, list: OrdEntry[]): TicketCookie => cookie(TICKET_COOKIES.order, seal(secret, aadOf(TICKET_COOKIES.order, o), { o: list }), TICKET_ORDER_MAX_AGE_SEC, o.path);
const entryOf = (orders: OrdEntry[], code: unknown): OrdEntry | null => {
  if (typeof code !== "string" || !code || code.length > 64) return null;
  return orders.find(([c]) => safeEq(c, code)) ?? null;
};
/** r1 (M-3) ▸ token ของออเดอร์ PUBLIC กำหนดได้ (ผูกร้าน + hold + เครื่อง) ⇒ คำตอบแรกหายก็คำนวณซ้ำได้ตอน replay ◂ */
const orderToken = (secret: string, tenantId: string, holdId: string, devRand: string): string => mac(secret, `ticket.public.order.v1:${tenantId}:${holdId}:${devRand}`).toString("base64url");
const delHold = (o: Opened): TicketCookie => cookie(TICKET_COOKIES.hold, "", 0, o.path);

// ═══════════════ ถังกันยิง (คำสั่ง SQL เดียวต่อคำขอ · ปิดเมื่อพัง · คีย์ = ค่าแฮชของ IP) ═══════════════
type Bucket = { name: string; key: string; limit: number; windowMs: number };
const retryOf = (ws: unknown, windowMs: number, nowMs: number): number => {
  const start = ws instanceof Date && Number.isFinite(ws.getTime()) ? ws.getTime() : nowMs;
  return Math.min(Math.ceil(windowMs / 1000), Math.max(1, Math.ceil((start + windowMs - nowMs) / 1000)));
};
/** ถังถัดไปนับเมื่อถังก่อนผ่าน (ไม่นับเกินจริง) · ผ่าน ⇒ null · เกิน ⇒ LIMIT · ล้ม/ไม่คืนเลขนับ ⇒ LIMITER_DOWN */
async function gate(buckets: readonly Bucket[], now: Date, opts: TicketBuyOpts | undefined): Promise<TicketBuyFail | null> {
  const nowMs = now.getTime();
  let sql: Prisma.Sql;
  try {
    const ctes = buckets.map((b, i) => rateBucketCte(b.name, b.key, b.windowMs, nowMs, i > 0 ? { after: buckets[i - 1]?.name ?? "", limit: buckets[i - 1]?.limit ?? 0 } : undefined));
    const cols = buckets.map((b) => Prisma.sql`(SELECT "count" FROM ${Prisma.raw(b.name)}) AS ${Prisma.raw(`"${b.name}c"`)}, (SELECT "windowStart" FROM ${Prisma.raw(b.name)}) AS ${Prisma.raw(`"${b.name}w"`)}`);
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
    if (c === null) return limiterDown();
    if (c < 1) return fail("RATE_LIMITED", [], { reason: "LIMIT", retryAfterSec: retryOf(row[`${buckets[0]?.name}w`], buckets[0]?.windowMs ?? b.windowMs, nowMs) }); // ถังก่อนหน้าเกิน (ไม่ได้นับ)
    if (c > b.limit) return fail("RATE_LIMITED", [], { reason: "LIMIT", retryAfterSec: retryOf(row[`${b.name}w`], b.windowMs, nowMs) });
  }
  return null;
}

// ═══════════════ ส่วนต้นของทุกฟังก์ชัน: ข้อ 1–3 ═══════════════
type Kind = "read" | "hold" | "confirm" | "slip";
type Opened = { tenantId: string; unitId: string; tenantSlug: string; unitSlug: string; shopName: string; path: string; now: Date };
async function openShop(i: unknown, opts: TicketBuyOpts | undefined, kind: Kind): Promise<Opened | TicketBuyFail> {
  // 1. IP (ใช้กับถังเท่านั้น)
  // r1 (M-2) ▸ รูปมาตรฐานตัวเดียวกับทัวร์: IPv4-mapped ⇒ IPv4 · IPv6 ⇒ /64 · รับรูป `…::/64` ของตัวอ่านหัว ◂
  const ip = canonicalClientIp(field(i, "ip"));
  if (ip === null) return noClient();
  // 2. ถัง (ก่อนรู้ร้าน · อ่านข้ามร้าน · ถือ/ยืนยันผูกร้านจาก slug ที่ขอ)
  const tSlug = str(i, "tenantSlug", 200) ?? "";
  const uSlug = str(i, "unitSlug", 200) ?? "";
  const ipKey = sha256hex(`ticket.ip.v1:${ip}`);
  const shopKey = sha256hex(`ticket.shop.v1:${tSlug.trim()}`).slice(0, 24);
  const now = nowOf(opts);
  const buckets: Bucket[] = [{ name: "rb", key: `ticket:r:${ipKey}`, ...TICKET_READ_LIMIT }];
  if (kind === "hold") buckets.push({ name: "hb", key: `ticket:h:${shopKey}:${ipKey}`, ...TICKET_HOLD_LIMIT });
  if (kind === "confirm") buckets.push({ name: "cb", key: `ticket:c:${shopKey}:${ipKey}`, ...TICKET_CONFIRM_LIMIT });
  if (kind === "slip") buckets.push({ name: "sb", key: `ticket:s:${shopKey}:${ipKey}`, ...TICKET_SLIP_SEND_LIMIT }); // K1.3 c2
  const g = await gate(buckets, now, opts);
  if (g) return g;
  // 3. ร้าน + หน่วยตั๋ว
  if (!tSlug.trim() || !uSlug.trim()) return notFound();
  const r = await resolvePublicUnit(tSlug, uSlug, "TICKET");
  if (!r) return notFound();
  return {
    tenantId: r.tenant.id,
    unitId: r.unit.id,
    tenantSlug: r.tenant.slug,
    unitSlug: r.unit.slug,
    shopName: r.unit.name || r.tenant.name,
    path: `/s/${r.tenant.slug}/${r.unit.slug}/ticket`,
    now,
  };
}
const isFail = (v: unknown): v is TicketBuyFail => isRec(v) && v.ok === false;
const gOf = (o: Opened) => ({ tenantId: o.tenantId, unitId: o.unitId });
const ctxOf = (o: Opened, dev: Device) => ({ tenantId: o.tenantId, unitId: o.unitId, channel: "WEB" as const, actor: { kind: "PUBLIC" as const, clientKey: dev.clientKey }, locale: "th" as const });

/** 4. สวิตช์ผ่านบริการ: หน่วยปิด/ไม่ใช่ตั๋ว ⇒ NOT_FOUND · ได้รายการอีเวนต์ที่ขายได้ในช่วง (ชั้น PRODUCT ปิด ⇒ ไม่อยู่ในรายการ) */
async function saleEvents(o: Opened, from: string, to: string): Promise<PublicEventCard[] | TicketBuyFail> {
  const r = await publicEventsOf(gOf(o), { from, to });
  if (!r.ok) return r.code === "NOT_FOUND" ? notFound() : fail(ticketBuyFailOf(r).code, []);
  return r.events;
}
const wideRange = (): { from: string; to: string } => {
  const today = ymdTh(new Date());
  return { from: today, to: addDays(today, 366) };
};
/** 5. กุญแจ (อ่านทุกคำขอ · ไม่มี ⇒ UNAVAILABLE ไม่ออกคุกกี้ · ไม่มีกุญแจสำรอง) */
const keyOrFail = (): string | TicketBuyFail => secretOf() ?? fail("UNAVAILABLE", []);

// ═══════════════ loadTicketShop ═══════════════
/** รายการงานที่ขายออนไลน์ได้ (ค่าเริ่ม วันนี้ไทย .. +90 วัน) */
export async function loadTicketShop(input: Base & { from?: unknown; to?: unknown }, opts?: TicketBuyOpts): Promise<TicketShopResult> {
  return safe("loadTicketShop", async () => {
    const o = await openShop(input, opts, "read");
    if (isFail(o)) return o;
    const today = ymdTh(new Date());
    const fRaw = field(input, "from"), tRaw = field(input, "to");
    const from = fRaw === undefined || fRaw === null ? today : fRaw;
    const to = tRaw === undefined || tRaw === null ? (isYmd(from) ? addDays(from, TICKET_SHOP_DAYS) : today) : tRaw;
    const range = isYmd(from) && isYmd(to) && from <= to && to <= addDays(from, 366) ? { from, to } : null;
    const events = await saleEvents(o, range?.from ?? today, range?.to ?? addDays(today, TICKET_SHOP_DAYS));
    if (isFail(events)) return events;
    const secret = keyOrFail();
    if (isFail(secret)) return secret;
    const dev = deviceOf(secret, field(input, "cookies"), o.path);
    if (!range) return fail("INVALID", dev.set, { fields: [isYmd(from) ? "to" : "from"] });
    return {
      ok: true as const,
      shop: { name: o.shopName },
      events: events.map((e) => ({
        ref: refOf(secret, o.tenantId, "event", e.id),
        name: e.name,
        nameEn: e.nameEn,
        venue: e.venue,
        cover: e.cover,
        minPriceSatang: e.minPriceSatang,
        nextStartsAt: e.nextSession.startsAt,
      })),
      setCookies: dev.set,
    };
  });
}

// ═══════════════ loadTicketPick ═══════════════
/** หน้าเลือกรอบ/ประเภท: อีเวนต์จาก ref + รอบ 7 วันจาก `from` (ค่าเริ่ม วันนี้ไทย) + nonce ฟอร์มถือ */
export async function loadTicketPick(input: Base & { eventRef: unknown; from?: unknown }, opts?: TicketBuyOpts): Promise<TicketPickResult> {
  return safe("loadTicketPick", async () => {
    const o = await openShop(input, opts, "read");
    if (isFail(o)) return o;
    const w = wideRange();
    const events = await saleEvents(o, w.from, w.to);
    if (isFail(events)) return events;
    const secret = keyOrFail();
    if (isFail(secret)) return secret;
    const dev = deviceOf(secret, field(input, "cookies"), o.path);
    const ref = str(input, "eventRef", 64);
    const ev = ref && REF_RE.test(ref) ? events.find((e) => safeEq(refOf(secret, o.tenantId, "event", e.id), ref)) : undefined;
    if (!ev) return fail("NOT_FOUND", dev.set);
    const fRaw = field(input, "from");
    const from = fRaw === undefined || fRaw === null ? ymdTh(new Date()) : fRaw;
    if (!isYmd(from)) return fail("INVALID", dev.set, { fields: ["from"] });
    const v = await sellView(ctxOf(o, dev), ev.id, from, addDays(from, TICKET_PICK_DAYS - 1));
    if (!v) return fail("NOT_FOUND", dev.set);
    const tref = (id: string) => refOf(secret, o.tenantId, "type", id);
    const known = new Set(v.types.map((t) => t.id));
    return {
      ok: true as const,
      event: { ref: refOf(secret, o.tenantId, "event", v.event.id), name: v.event.name, nameEn: v.event.nameEn, venue: v.event.venue, cover: v.event.cover },
      types: v.types.map((t) => ({ ref: tref(t.id), name: t.name, nameEn: t.nameEn, description: t.description, priceSatang: t.priceSatang })),
      sessions: v.sessions.map((s) => ({
        ref: refOf(secret, o.tenantId, "session", s.slotId),
        startsAt: s.startsAt,
        localDate: s.localDate,
        status: s.status,
        publicLeft: s.publicLeft,
        left: Object.fromEntries(Object.entries(s.left).filter(([id]) => known.has(id)).map(([id, n]) => [tref(id), n])),
      })),
      nonce: issueNonce(secret, o.now, o.tenantId, "hold"),
      serverNow: new Date().toISOString(),
      setCookies: dev.set,
    };
  });
}

// ═══════════════ startTicketHold ═══════════════
const P_ITEM_RE = /^([A-Za-z0-9_-]{1,64}):(\d{1,4})$/;
/** ฟอร์มถือ `{e, d, s, p:"typeRef:qty,…", nonce}` ⇒ hold (คีย์ `kh_`+sha256(nonce) · ส่งซ้ำ nonce เดิม ⇒ hold เดิม) + คุกกี้ tk_hold */
export async function startTicketHold(input: Base & { form: unknown }, opts?: TicketBuyOpts): Promise<TicketHoldResult> {
  return safe("startTicketHold", async () => {
    const o = await openShop(input, opts, "hold");
    if (isFail(o)) return o;
    const w = wideRange();
    const events = await saleEvents(o, w.from, w.to);
    if (isFail(events)) return events;
    const secret = keyOrFail();
    if (isFail(secret)) return secret;
    const dev = deviceOf(secret, field(input, "cookies"), o.path);
    const set = [...dev.set];
    const form = field(input, "form");
    const n = checkNonce(secret, field(form, "nonce"), o.now, o.tenantId, "hold");
    if (!n.ok) return nonceFail(n.code, set);
    const e = str(form, "e", 64);
    const ev = e && REF_RE.test(e) ? events.find((x) => safeEq(refOf(secret, o.tenantId, "event", x.id), e)) : undefined;
    if (!ev) return fail("NOT_FOUND", set);
    const d = str(form, "d", 10);
    if (!isYmd(d)) return fail("INVALID", set, { fields: ["d"] });
    // p: "typeRef:qty,…" (ไม่ซ้ำ · qty ≥ 1)
    const pRaw = str(form, "p", 2000);
    const items = pRaw ? pRaw.split(",") : [];
    const parsed: [string, number][] = [];
    for (const it of items) {
      const m = P_ITEM_RE.exec(it.trim());
      const qty = m ? Number(m[2]) : 0;
      if (!m || qty < 1 || parsed.some(([r]) => r === m[1])) return fail("INVALID", set, { fields: ["p"] });
      parsed.push([m[1] ?? "", qty]);
    }
    if (!parsed.length || parsed.length > TICKET_MAX_QTY) return fail("INVALID", set, { fields: ["p"] });
    if (parsed.reduce((a, [, q]) => a + q, 0) > TICKET_MAX_QTY) return fail("TOO_MANY", set);
    const ctx = ctxOf(o, dev);
    const v = await sellView(ctx, ev.id, d, d);
    if (!v) return fail("NOT_FOUND", set);
    const sRef = str(form, "s", 64);
    const ses = sRef && REF_RE.test(sRef) ? v.sessions.find((x) => safeEq(refOf(secret, o.tenantId, "session", x.slotId), sRef)) : undefined;
    if (!ses) return fail("INVALID", set, { fields: ["s"] });
    const pax: { paxTypeId: string; qty: number }[] = [];
    for (const [r, qty] of parsed) {
      const t = REF_RE.test(r) ? v.types.find((x) => safeEq(refOf(secret, o.tenantId, "type", x.id), r)) : undefined;
      if (!t) return fail("INVALID", set, { fields: ["p"] });
      pax.push({ paxTypeId: t.id, qty });
    }
    const lines = [{ productKind: "TICKET" as const, unitId: o.unitId, productId: ev.id, slotId: ses.slotId, pax }];
    const q = await ticketSellable.quote(ctx, { lines });
    if (!q.ok) return fromService(q, set);
    if (!(q.value.totals.payable.satang > 0)) return fail("UNAVAILABLE", set); // r1 (M-4) ▸ ยอด 0 ไม่มีทางจ่าย/ออกตั๋วอัตโนมัติ ⇒ ไม่สร้าง hold (หนี้: ตั๋วฟรีออนไลน์) ◂
    const h = await ticketSellable.hold(ctx, { quote: { lines }, quoteId: q.value.quoteId, idempotencyKey: `kh_${sha256hex(n.nonce)}` });
    if (!h.ok) return fromService(h, set);
    const holdId = h.value.holdIds[0];
    const exp = Date.parse(h.value.expiresAt);
    if (typeof holdId !== "string" || !Number.isFinite(exp)) return fail("BUSY", set);
    if (exp <= o.now.getTime()) return fail("HOLD_EXPIRED", set); // r1 (m-2) ▸ ส่งฟอร์มถือซ้ำหลัง hold เดิมหมดเวลา ⇒ ไม่บอกว่าถือได้ ◂
    const ck: HoldCk = { h: holdId, q: q.value.quoteId, e: ev.id, s: ses.slotId, d: ses.localDate, a: ses.startsAt, x: exp, t: q.value.totals.payable.satang, p: pax.map((x) => [x.paxTypeId, x.qty]), v: dev.rand };
    const maxAge = Math.max(1, Math.min(TICKET_HOLD_COOKIE_MAX_SEC, Math.floor((exp - o.now.getTime()) / 1000)));
    set.push(cookie(TICKET_COOKIES.hold, seal(secret, aadOf(TICKET_COOKIES.hold, o), ck), maxAge, o.path));
    return { ok: true as const, expiresAt: new Date(exp).toISOString(), setCookies: set };
  });
}

// ═══════════════ loadTicketCheckout ═══════════════
/** หน้ายืนยัน: อ่าน tk_hold ของเครื่องนี้ ⇒ สรุปยอด (จากบริการ) + nonce ฟอร์มยืนยัน · ไม่มี/เสีย/ของเครื่องอื่น/หมดเวลา ⇒ HOLD_EXPIRED รูปเดียว */
export async function loadTicketCheckout(input: Base, opts?: TicketBuyOpts): Promise<TicketCheckoutResult> {
  return safe("loadTicketCheckout", async () => {
    const o = await openShop(input, opts, "read");
    if (isFail(o)) return o;
    const w = wideRange();
    const events = await saleEvents(o, w.from, w.to);
    if (isFail(events)) return events;
    const secret = keyOrFail();
    if (isFail(secret)) return secret;
    const cookies = field(input, "cookies");
    const dev = deviceOf(secret, cookies, o.path);
    const hk = readHoldCk(secret, o, cookies, dev);
    if (!hk) return fail("HOLD_EXPIRED", dev.set);
    // r1 (M-3) ▸ hold นี้มีออเดอร์แล้ว (คำตอบยืนยันหาย/กลับมาหน้าเดิม) ⇒ พาไปออเดอร์ + ออก tk_ord + ลบ tk_hold ◂
    const token = orderToken(secret, o.tenantId, hk.h, dev.rand);
    const done = await publicOrderOf(gOf(o), token);
    if (done.ok) {
      const list = withOrder(readOrders(secret, o, cookies), [done.order.code, token, stOf(done.order.status)]);
      return { ok: true as const, orderCode: done.order.code, setCookies: [...dev.set, ordCookie(secret, o, list), delHold(o)] };
    }
    if (hk.x <= o.now.getTime()) return fail("HOLD_EXPIRED", dev.set);
    const ctx = ctxOf(o, dev);
    const ev = events.find((x) => x.id === hk.e);
    if (!ev) {
      // r1 (m-6) ▸ หลุดรายการเพราะรอบปิดขาย/เลยเวลาปิดขาย ⇒ SLOT_CLOSED · อื่น (ชั้น PRODUCT ปิด/ไม่เผยแพร่) ⇒ NOT_FOUND ◂
      const v = await sellView(ctx, hk.e, hk.d, hk.d);
      const ses = v?.sessions.find((x) => x.slotId === hk.s);
      return fail(ses && ses.status !== "OPEN" ? "SLOT_CLOSED" : "NOT_FOUND", dev.set);
    }
    const lines = [{ productKind: "TICKET" as const, unitId: o.unitId, productId: hk.e, slotId: hk.s, pax: hk.p.map(([paxTypeId, qty]) => ({ paxTypeId, qty })) }];
    const q = await ticketSellable.quote(ctx, { lines });
    if (!q.ok) return fromService(q, dev.set);
    const total = q.value.totals.payable.satang;
    if (q.value.quoteId !== hk.q) return fail("PRICE_CHANGED", dev.set, { totalSatang: total });
    return {
      ok: true as const,
      vm: {
        eventName: ev.name,
        session: { startsAt: hk.a, localDate: hk.d },
        lines: q.value.lines.flatMap((l) => l.items.map((it) => ({ typeName: it.label, qty: it.qty, unitSatang: it.unit.satang }))),
        totalSatang: total,
        expiresAt: new Date(hk.x).toISOString(),
      },
      nonce: issueNonce(secret, o.now, o.tenantId, "confirm", hk.h),
      serverNow: new Date().toISOString(),
      setCookies: dev.set,
    };
  });
}

// ═══════════════ confirmTicketHold ═══════════════
/**
 * ฟอร์มยืนยัน `{name?, phone, nonce, seen}` ⇒ ออเดอร์ค้างจ่าย `{code}` + tk_ord (token ดิบในซองเข้ารหัส)
 * seen ≠ ยอดของ hold ⇒ PRICE_CHANGED (ไม่เรียกบริการ) · ยืนยันซ้ำ/ดับเบิลคลิก ⇒ บริการคืนออเดอร์เดิม token ว่าง ⇒ **ไม่ส่ง tk_ord** (ไม่ทับของคำขอแรก)
 */
export async function confirmTicketHold(input: Base & { form: unknown }, opts?: TicketBuyOpts): Promise<TicketConfirmResult> {
  return safe("confirmTicketHold", async () => {
    const o = await openShop(input, opts, "confirm");
    if (isFail(o)) return o;
    const today = ymdTh(new Date());
    const sw = await saleEvents(o, today, today); // สวิตช์หน่วย (ชั้น PRODUCT ตรวจที่บริการ FORBIDDEN ⇒ NOT_FOUND)
    if (isFail(sw)) return sw;
    const secret = keyOrFail();
    if (isFail(secret)) return secret;
    const cookies = field(input, "cookies");
    const dev = deviceOf(secret, cookies, o.path);
    const set = [...dev.set];
    const form = field(input, "form");
    const n = checkNonce(secret, field(form, "nonce"), o.now, o.tenantId, "confirm");
    if (!n.ok) return nonceFail(n.code, set);
    const hk = readHoldCk(secret, o, cookies, dev);
    if (!hk) return fail("HOLD_EXPIRED", set);
    if (n.bind === null || !safeEq(n.bind, holdBind(secret, hk.h))) return fail("STALE_FORM", set); // r1 (M-1) ▸ ฟอร์มของ hold อื่น (สองแท็บ/ย้อนกลับ) ◂
    const seen = str(form, "seen", 16);
    if (!seen || !/^\d{1,12}$/.test(seen) || Number(seen) !== hk.t) return fail("PRICE_CHANGED", set, { totalSatang: hk.t });
    const nameRaw = field(form, "name");
    if (nameRaw !== undefined && nameRaw !== null && (typeof nameRaw !== "string" || nameRaw.length > 100)) return fail("INVALID", set, { fields: ["name"] });
    const phone = str(form, "phone", 40);
    if (phone === null) return fail("INVALID", set, { fields: ["phone"] });
    const r = await ticketSellable.confirm(ctxOf(o, dev), {
      holdIds: [hk.h],
      idempotencyKey: `kc_${sha256hex(n.nonce)}`,
      quoteId: hk.q,
      booker: { name: typeof nameRaw === "string" ? nameRaw.trim() : "", phone },
      pay: { method: "PAY_NOW" },
      publicToken: orderToken(secret, o.tenantId, hk.h, dev.rand),
    } as Parameters<typeof ticketSellable.confirm>[1]);
    if (!r.ok) return fromService(r, set);
    const ref = r.value[0];
    if (!ref || typeof ref.code !== "string" || !ref.code) return fail("BUSY", set);
    // r1 (M-3) ▸ token กำหนดได้ ⇒ ออก tk_ord เสมอ (ครั้งแรกและ replay ได้ค่าเดียวกัน · ลำดับ Set-Cookie ใดก็เปิดได้) ·
    //   replay (บริการคืน token ว่าง = hold มีออเดอร์อยู่แล้ว) ⇒ ลบ tk_hold ด้วย (ปิด m-3) · ครั้งแรกคง tk_hold ไว้ให้ยืนยันซ้ำได้ผลเดิม ◂
    const token = orderToken(secret, o.tenantId, hk.h, dev.rand);
    set.push(ordCookie(secret, o, withOrder(readOrders(secret, o, cookies), [ref.code, token, "p"])));
    if (!ref.publicToken) set.push(delHold(o));
    return { ok: true as const, code: ref.code, setCookies: set };
  });
}

// ═══════════════ หลังขาย (ไม่ตรวจสวิตช์ · ลูกค้าที่มีออเดอร์/hold แล้วยังใช้ได้) ═══════════════
type After = { o: Opened; secret: string; dev: Device; cookies: unknown };
async function openAfter(input: unknown, opts: TicketBuyOpts | undefined, kind: Kind = "read"): Promise<After | TicketBuyFail> {
  const o = await openShop(input, opts, kind);
  if (isFail(o)) return o;
  const secret = keyOrFail();
  if (isFail(secret)) return secret;
  const cookies = field(input, "cookies");
  return { o, secret, dev: deviceOf(secret, cookies, o.path), cookies };
}
/** token ของ `code` จาก tk_ord ของคำขอ (ไม่มี ⇒ null = เท่ากับออเดอร์ไม่มีจริง) */
const tokenFor = (a: After, input: unknown): string | null => entryOf(readOrders(a.secret, a.o, a.cookies), field(input, "code"))?.[1] ?? null;
const stOf = (status: string): OrdSt => (status === "PAID" ? "d" : status === "CANCELLED" ? "x" : "p");
/** r1 (m-4) ▸ จำสถานะที่เห็นลง tk_ord (เปลี่ยนเท่านั้น) — ใช้เลือกตัวดันออก ◂ */
function noteStatus(a: After, code: string, st: OrdSt): TicketCookie[] {
  const list = readOrders(a.secret, a.o, a.cookies);
  const i = list.findIndex(([c]) => c === code);
  const e = list[i];
  if (!e || e[2] === st) return [];
  list[i] = [e[0], e[1], st];
  return [ordCookie(a.secret, a.o, list)];
}

/** สถานะออเดอร์ (PublicOrderView ของ a1 ทุกคีย์) · code ที่ไม่อยู่ใน tk_ord ⇒ NOT_FOUND */
export async function loadTicketOrder(input: Base & { code: unknown }, opts?: TicketBuyOpts): Promise<TicketOrderResult> {
  return safe("loadTicketOrder", async () => {
    const a = await openAfter(input, opts);
    if (isFail(a)) return a;
    const token = tokenFor(a, input);
    if (!token) return fail("NOT_FOUND", a.dev.set);
    const r = await publicOrderOf(gOf(a.o), token);
    if (!r.ok) return fromService(r, a.dev.set);
    return { ok: true as const, order: r.order, setCookies: [...a.dev.set, ...noteStatus(a, r.order.code, stOf(r.order.status))] };
  });
}

/** QR พร้อมเพย์ยอดล็อก + ผู้รับ + เวลาจ่ายก่อน (payBy) */
export async function loadTicketPay(input: Base & { code: unknown }, opts?: TicketBuyOpts): Promise<TicketPayResult> {
  return safe("loadTicketPay", async () => {
    const a = await openAfter(input, opts);
    if (isFail(a)) return a;
    const token = tokenFor(a, input);
    if (!token) return fail("NOT_FOUND", a.dev.set);
    const r = await ticketPaymentIntent(gOf(a.o), token);
    if (!r.ok) return fromService(r, a.dev.set);
    return { ok: true as const, amountSatang: r.amountSatang, qrSvgDataUrl: r.svgDataUrl, receiverName: r.displayName, payBy: r.payBy, serverNow: r.serverNow, setCookies: a.dev.set };
  });
}

/** ปล่อยที่ที่ถือ (hold จาก tk_hold ของเครื่องนี้เท่านั้น) ⇒ ลบ tk_hold · ไม่มี/ของเครื่องอื่น ⇒ HOLD_EXPIRED */
export async function releaseTicketHold(input: Base, opts?: TicketBuyOpts): Promise<TicketDoneResult> {
  return safe("releaseTicketHold", async () => {
    const a = await openAfter(input, opts);
    if (isFail(a)) return a;
    const hk = readHoldCk(a.secret, a.o, a.cookies, a.dev);
    if (!hk) return fail("HOLD_EXPIRED", a.dev.set);
    const r = await releasePublicHold(gOf(a.o), { holdId: hk.h, clientKey: a.dev.clientKey });
    if (!r.ok) return fromService(r, a.dev.set);
    return { ok: true as const, setCookies: [...a.dev.set, delHold(a.o)] };
  });
}

/** ยกเลิกออเดอร์ค้างจ่ายของตัวเอง (code ที่มี token ใน tk_ord) */
export async function cancelTicketOrder(input: Base & { code: unknown }, opts?: TicketBuyOpts): Promise<TicketDoneResult> {
  return safe("cancelTicketOrder", async () => {
    const a = await openAfter(input, opts);
    if (isFail(a)) return a;
    const token = tokenFor(a, input);
    if (!token) return fail("NOT_FOUND", a.dev.set);
    const r = await cancelPublicOrder(gOf(a.o), { token });
    if (!r.ok) return fromService(r, a.dev.set);
    const code = field(input, "code");
    return { ok: true as const, setCookies: [...a.dev.set, ...(typeof code === "string" ? noteStatus(a, code, "x") : [])] };
  });
}

// ═══════════════ สลิปโอนเงิน (K1.3 c2) ═══════════════
/**
 * อ่านไฟล์จากคำขอ (`File` ของ FormData): ชนิด/ขนาดที่แจ้งผิด ⇒ null โดยไม่อ่านไบต์ · อ่านไม่ได้/ขนาดจริงเกิน ⇒ null
 * ไบต์หัวของรูปตรวจที่ชั้นสลิปกลาง (VALIDATION ⇒ INVALID file) · คืนเฉพาะ {data, contentType} — ช่องอื่นของ object ที่ส่งมาไม่ไปต่อ
 */
async function readSlipFile(f: unknown): Promise<TicketSlipFile | null> {
  try {
    const size = field(f, "size");
    const contentType = (str(f, "type", 100) ?? "").split(";")[0]!.trim().toLowerCase();
    const okSize = (n: unknown): boolean => typeof n === "number" && n > 0 && n <= SLIP_MAX_BYTES;
    if (!okSize(size) || !SLIP_ACCEPT_TYPES.includes(contentType)) return null;
    const data = new Uint8Array(await (f as Blob).arrayBuffer());
    return okSize(data.length) ? { data, contentType } : null;
  } catch {
    return null;
  }
}

/**
 * ลูกค้าส่งสลิปของออเดอร์ค้างจ่าย (code ที่มี token ใน tk_ord) · ลำดับ: IP → ถังอ่าน + ถังสลิป 10/ชม./IP/ร้าน → ร้าน → คุกกี้ → **จึงอ่านไฟล์** → บริการ
 * จากคำขอใช้แค่ `code` `file` และ `qrPayload` (ข้อมูลประกอบ · ยาวเกิน/ผิดชนิด ⇒ ทิ้ง สลิปยังเข้าคิวให้ร้านตรวจ) — ยอด/ร้าน/ที่เก็บมาจากฐานและ opts ของเซิร์ฟเวอร์
 * ok = มีสลิปให้ร้านตรวจ · ใบที่ไม่เข้าคิว (ระบบตีซ้ำทันที · ร้านอนุมัติใบก่อนไปแล้วจึงไม่รับใบใหม่) ⇒ SLIP_CONTACT_SHOP ไม่ตอบ ok
 */
export async function submitTicketSlip(input: Base & { code: unknown; file: unknown; qrPayload?: unknown }, opts?: TicketBuyOpts): Promise<TicketSlipSendResult> {
  return safe("submitTicketSlip", async () => {
    const a = await openAfter(input, opts, "slip");
    if (isFail(a)) return a;
    const token = tokenFor(a, input);
    if (!token) return fail("NOT_FOUND", a.dev.set);
    const file = await readSlipFile(field(input, "file"));
    if (!file) return fail("INVALID", a.dev.set, { fields: ["file"] });
    const qrPayload = str(input, "qrPayload", TICKET_SLIP_QR_MAX);
    const { put, del } = opts?.deps ?? {};
    const r = await submitSlipOfOrder(gOf(a.o), token, file, { ...(qrPayload ? { qrPayload } : {}), deps: { ...(put ? { put } : {}), ...(del ? { del } : {}) } });
    if (!r.ok) return fromService(r, a.dev.set);
    // APPROVED = พนักงานอนุมัติไปแล้ว: เกือบทุกครั้งคือใบก่อนหน้า (อนุมัติบางส่วน หรืออนุมัติเต็มแล้วคิวยังไม่ลงเงิน) ⇒ รูปที่ส่งครั้งนี้ไม่ถูกเก็บ ·
    //   ใบที่เพิ่งส่งก็เป็นได้ถ้าพนักงานอนุมัติก่อนบริการอ่านกลับ · แยกความหมายให้จอไม่ได้ที่นี่ ⇒ ไม่ตอบว่ารับแล้ว จออ่าน loadTicketSlip/order ต่อ (r1 m4)
    if (r.slip.status === "REJECTED" || r.slip.status === "APPROVED") return fail("SLIP_CONTACT_SHOP", a.dev.set);
    return { ok: true as const, slip: { status: r.slip.status, at: r.slip.at }, ...(r.existing ? { existing: true as const } : {}), setCookies: a.dev.set };
  });
}

/** สถานะสลิปของออเดอร์สำหรับจอ: รับสลิปได้ไหม (สวิตช์ + ที่เก็บไฟล์) · ส่งได้ตอนนี้ไหม · ส่งได้อีกกี่ใบ · สลิปล่าสุด (ไม่มี id/รูป/เหตุ) */
export async function loadTicketSlip(input: Base & { code: unknown }, opts?: TicketBuyOpts): Promise<TicketSlipStateResult> {
  return safe("loadTicketSlip", async () => {
    const a = await openAfter(input, opts);
    if (isFail(a)) return a;
    const token = tokenFor(a, input);
    if (!token) return fail("NOT_FOUND", a.dev.set);
    const r = await ticketSlipStateOf(gOf(a.o), token, { deps: opts?.deps });
    if (!r.ok) return fromService(r, a.dev.set);
    return { ok: true as const, enabled: r.enabled, canSubmit: r.canSubmit, remaining: r.remaining, slip: r.slip, setCookies: a.dev.set };
  });
}

/** หนี้ b1 ▸ ชื่ออังกฤษของงาน/ประเภทตั๋ว: ส่ง `code` ⇒ ของออเดอร์นั้น (หน้าออเดอร์) · ไม่ส่ง ⇒ ของ tk_hold (หน้ายืนยัน) · แยกตัวอ่านเพราะชุดคีย์ checkout/order ถูกตรึง ◂ */
export async function loadTicketNames(input: Base & { code?: unknown }, opts?: TicketBuyOpts): Promise<TicketNamesResult> {
  return safe("loadTicketNames", async () => {
    const a = await openAfter(input, opts);
    if (isFail(a)) return a;
    const byCode = field(input, "code") !== undefined;
    const token = byCode ? tokenFor(a, input) : null;
    const hk = byCode ? null : readHoldCk(a.secret, a.o, a.cookies, a.dev);
    if (!token && !hk) return fail(byCode ? "NOT_FOUND" : "HOLD_EXPIRED", a.dev.set);
    const r = await publicNamesOf(gOf(a.o), hk ? { eventId: hk.e, typeIds: hk.p.map(([id]) => id) } : { token });
    if (!r.ok) return fromService(r, a.dev.set);
    return { ok: true as const, eventNameEn: r.eventNameEn, types: r.types, setCookies: a.dev.set };
  });
}

/**
 * K1.3 b2c ▸ หัวร้าน + ช่องทางติดต่อของหน้าเลือก/ยืนยัน/ออเดอร์ — แยกตัวอ่านเพราะชุดคีย์ shop/order ถูกตรึง ·
 *   หน้าเหล่านี้เคยเรียก loadTicketShop เพื่อชื่อร้านอย่างเดียว ⇒ ใช้ตัวนี้แทน (ถังอ่านเท่าเดิม คำสั่ง SQL น้อยลง) · ไม่ตรวจสวิตช์: ร้านปิดขายแล้ว ลูกค้าที่จ่ายไปยังต้องเห็น ◂
 */
export async function loadTicketContact(input: Base, opts?: TicketBuyOpts): Promise<TicketContactResult> {
  return safe("loadTicketContact", async () => {
    const o = await openShop(input, opts, "read");
    if (isFail(o)) return o;
    return { ok: true as const, shop: { name: o.shopName, ...(await publicShopContactOf(gOf(o))) }, setCookies: [] };
  });
}
