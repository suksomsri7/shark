// ชั้นเรียกคำสั่งของจอสมาชิก (native M5a) — ทางเข้าแอป /api/mobile/v1/member/* (CONTRACT 8.1)
// ทำไมไม่ใช้ `api()` ของ client.ts ตรง ๆ: ใส่ header เพิ่มไม่ได้ (X-Shark-System · Idempotency-Key) และอ่านซองข้อผิดพลาด
//   { error: { code, message_th, message_en } } ไม่ได้ — แบบเดียวกับ features/kanban/api.ts (ดู REQUESTS: ขอตัวเรียกกลาง B5)
// ทุกคำสั่งมีรหัสคำสั่งเป็นค่าคงที่ใน `OP` (ตัวตรวจ ปุ่ม→คำสั่ง ค้นหาได้)
import { ApiError, BASE_URL, api } from "@/src/api/client";
import { getLang } from "@/src/i18n";
import { getTenantId, getToken } from "@/src/lib/session";
import { mbTranslate, type MbKey } from "./strings";

type OpDef = { id: string; method: "GET" | "POST"; path: string };
const def = (id: string, method: OpDef["method"], path: string): OpDef => ({ id, method, path });

export const OP = {
  search: def("members.search", "GET", "/members/search"),
  brief: def("members.brief", "GET", "/members/brief"),
  get: def("members.get", "GET", "/members/{id}"),
  create: def("members.create", "POST", "/members"),
  layout: def("fields.layout", "GET", "/fields/layout"),
  stampProgress: def("stamps.progress", "GET", "/members/{id}/stamps"),
  stampCards: def("stamps.cards.list", "GET", "/stamps/cards"),
  stampAdd: def("stamps.add", "POST", "/members/{id}/stamps"),
  stampVoid: def("stamps.void", "POST", "/stamps/events/{id}/void"),
  quoteEarn: def("points.quoteEarn", "POST", "/points/quote-earn"),
  redemptions: def("rewards.redemptions.list", "GET", "/rewards/redemptions"),
  lookup: def("rewards.redemptions.lookup", "GET", "/rewards/redemptions/lookup"),
  fulfil: def("rewards.fulfil", "POST", "/rewards/redemptions/{id}/fulfil"),
  cancel: def("rewards.cancel", "POST", "/rewards/redemptions/{id}/cancel"),
  wallet: def("wallet.get", "GET", "/members/{id}/wallet"),
  earnPurchase: def("points.earnPurchase", "POST", "/members/{id}/points/earn-purchase"),
  units: def("units.mine", "GET", "/units/mine"),
  rewardList: def("rewards.list", "GET", "/rewards"),
  redeem: def("rewards.redeem", "POST", "/members/{id}/rewards/redeem"),
  giftSettings: def("giftcards.settings.get", "GET", "/giftcards/settings"),
  giftSell: def("giftcards.sell", "POST", "/giftcards"),
  giftBalance: def("giftcards.balance", "GET", "/giftcards/{number}/balance"),
  giftReload: def("giftcards.reload", "POST", "/giftcards/{number}/reload"),
  giftPin: def("giftcards.pin.reissue", "POST", "/giftcards/{number}/pin/reissue"),
} as const;

export class MemberApiError extends ApiError {
  messageEn?: string;
  /** `error.hint` ของเซิร์ฟเวอร์ เช่น pin_required · pin_incorrect */
  hint?: string;
  /** `error.details` ของเซิร์ฟเวอร์ (422 validation: [{ path, … }]) */
  details?: unknown;
  /** งานเขียนที่ยังไม่รู้ผล: เครือข่ายล้ม/หมดเวลา/5xx/idempotency_in_progress/idempotency_outcome_unknown/idempotency_conflict */
  unsure: boolean;
  /** คำสั่งที่ตอบมา (รหัสใน `OP`) */
  op: string;
  constructor(status: number, code: string, messageTh?: string, messageEn?: string, hint?: string, unsure = false, details?: unknown, op = "") {
    super(status, code, messageTh);
    this.messageEn = messageEn;
    this.hint = hint;
    this.unsure = unsure;
    this.details = details;
    this.op = op;
  }
}

/** งานเขียนที่ยังไม่รู้ว่าสำเร็จหรือไม่ — จอต้องบอกตรง ๆ + ให้ "ตรวจอีกครั้ง" ด้วยรหัสเดิม (ห้ามส่งด้วยรหัสใหม่) */
export const isUnsure = (e: unknown): boolean => e instanceof MemberApiError && e.unsure;
/** 422 ที่ชี้ว่าขาดช่องนี้ (details[].path) */
export const missingField = (e: unknown, path: string): boolean => e instanceof MemberApiError && e.status === 422 && Array.isArray(e.details) && (e.details as { path?: unknown }[]).some((d) => d?.path === path || (Array.isArray(d?.path) && (d.path as unknown[]).join(".") === path));

// ───────── รายการที่ยังไม่รู้ผล (หน่วยความจำของ session แอป) ─────────
// ตรึง "รหัสกันกดซ้ำ + เนื้อคำขอ" ตั้งแต่กดครั้งแรกจนได้คำตอบชัดเจน (สำเร็จ / ปฏิเสธแน่นอน) · scope ห้ามมียอดแต้ม จำนวนตรา หรือวัน
// (ยอดใหม่เข้ามาระหว่างยังไม่รู้ผลแล้ว scope เปลี่ยน = รหัสหลุด = ให้ซ้ำได้) · เนื้อ (รวมรหัสพนักงานของบัตร) อยู่ที่นี่เท่านั้น และล้างเมื่อรู้ผล
export type Pinned<B> = { key: string; body: B; meta?: Record<string, number | string>; /** กุญแจในที่เก็บ (ผู้ใช้+ร้าน+scope) */ readonly id: string };
// ตัวตรึงแยกกล่องตาม "ผู้ใช้ + ร้าน": เปลี่ยนผู้ใช้/ร้าน/ออกจากระบบ = แค่เปลี่ยนกล่องที่มองเห็น ไม่ล้าง
//   ⇒ คนเดิมกลับมาร้านเดิม เห็นรายการค้างและตรวจด้วยรหัสเดิมได้ · คนอื่น/ร้านอื่นไม่เห็นและไม่ได้ใช้รหัสของกัน
//   (เซิร์ฟเวอร์ผูกรหัสกันกดซ้ำกับคนที่เรียก — รหัสเดิมจากอีกคน = รายการใหม่) · อยู่ถึงปิดแอป (หน่วยความจำเท่านั้น)
// เรียก pinBind ตอนเปิดจอสมาชิกทุกครั้ง (hook ใน util.ts)
const pinned = new Map<string, Pinned<unknown>>();
let pinOwner = "-|-";
let anonRaw = "";
let anonNo = 0;
/** ระบุผู้ใช้+ร้านปัจจุบัน · ไม่รู้ว่าใคร (user ว่าง) = กล่องใหม่ทุกช่วง ไม่ปนกับใคร */
export function pinBind(userId: string | null | undefined, tenantId: string | null | undefined): void {
  if (userId) {
    pinOwner = `${userId}|${tenantId ?? "-"}`;
    anonRaw = "";
    return;
  }
  const raw = `?|${tenantId ?? "-"}`;
  if (raw === anonRaw) return;
  anonRaw = raw;
  pinOwner = `?${++anonNo}|${tenantId ?? "-"}`;
}
export const pinOwnerId = (): string => pinOwner;
const pk = (scope: string): string => `${pinOwner}§${scope}`;
/** รายการที่ค้างอยู่ของ scope นี้ (ไม่มี = null) */
export const pinGet = <B,>(scope: string): Pinned<B> | null => (pinned.get(pk(scope)) as Pinned<B> | undefined) ?? null;
/** รายการค้างตัวแรกที่ scope ขึ้นต้นด้วย prefix (ของผู้ใช้+ร้านนี้เท่านั้น) */
export function pinFind<B>(prefix: string): { rest: string; p: Pinned<B> } | null {
  const head = pk(prefix);
  for (const [k, p] of pinned) if (k.startsWith(head)) return { rest: k.slice(head.length), p: p as Pinned<B> };
  return null;
}
/** ตรึงรายการใหม่ (ถ้ามีอยู่แล้วคืนของเดิม — ห้ามทับ) */
export function pinOpen<B>(scope: string, body: B, meta?: Pinned<B>["meta"]): Pinned<B> {
  const id = pk(scope);
  const cur = pinned.get(id);
  if (cur) return cur as Pinned<B>;
  const p: Pinned<B> = { key: newKey(), body, meta, id };
  pinned.set(id, p);
  return p;
}
/** รายการนี้ยังเป็นของผู้ใช้+ร้านที่ใช้งานอยู่ไหม — คำตอบที่มาถึงหลังเปลี่ยนคน/ร้านแล้ว ห้ามแสดงและห้ามล้าง
 *  (คงไว้ให้เจ้าของรายการกลับมาตรวจ: รหัสเดิมได้ผลเดิม) */
export const pinMine = (p: Pinned<unknown>): boolean => p.id.startsWith(`${pinOwner}§`);
/** รู้ผลแล้ว (สำเร็จ หรือถูกปฏิเสธชัดเจน) หรือพนักงานเลือกทำรายการใหม่ — ปล่อยรหัสและล้างเนื้อ */
export const pinClear = (scope: string): void => void pinned.delete(pk(scope));
/** ตรวจซ้ำ (ยิงรหัสเดิม) แล้วได้คำตอบที่ "ไม่ใช่ผลชี้ขาด": 401/403/404/429 · 5xx · เน็ตหลุด · idempotency_* */
export const isInconclusive = (e: unknown): boolean =>
  e instanceof MemberApiError && (e.status === 0 || e.status >= 500 || e.status === 401 || e.status === 403 || e.status === 404 || e.status === 429 || /^idempotency_/.test(e.code ?? ""));
/** จบงานเขียน: ยังไม่รู้ผล = คงไว้ · ตรวจซ้ำแล้วไม่ใช่ผลชี้ขาด = คงไว้ · อย่างอื่น = ปล่อย · คืน true ถ้าคงรายการไว้ */
export function pinSettle(scope: string, e?: unknown, recheck = false): boolean {
  if (isUnsure(e) || (recheck && isInconclusive(e))) return true;
  pinClear(scope);
  return false;
}
/** ข้อความของการตรวจซ้ำที่ยังไม่ชี้ขาด (รายการยังค้าง) */
export function recheckText(e: unknown): string {
  const lang = getLang();
  if (e instanceof MemberApiError && e.status === 429) return mbTranslate(lang, "recheckBusy");
  if (e instanceof MemberApiError && e.status === 401) return mbTranslate(lang, "recheckSignIn");
  return mbErrorText(e);
}
const TIMEOUT_MS = 20_000;
/** ขาย/เติมบัตรของขวัญ: เซิร์ฟเวอร์เปิดบิลในธุรกรรมเดียว (เพดาน 30 วินาที) และ PIN ส่งมาครั้งเดียว ⇒ รอนานกว่างานอื่น ไม่ตัดสายก่อนเซิร์ฟเวอร์ตอบ */
const GIFT_TIMEOUT_MS = 50_000;

/** รหัสกันกดซ้ำ — ออกใหม่ 1 ตัวต่อการกด 1 ครั้ง · ลองใหม่ของการกดเดิมใช้ตัวเดิม */
export function newKey(): string {
  const r = () => Math.random().toString(36).slice(2, 12);
  return `mb-${Date.now().toString(36)}-${r()}${r()}`;
}

type CallOpts = { systemId: string; params?: Record<string, string>; query?: Record<string, string>; body?: unknown; key?: string; timeoutMs?: number };

async function call<T>(op: OpDef, o: CallOpts): Promise<T> {
  const [token, tenantId] = await Promise.all([getToken(), getTenantId()]);
  const headers: Record<string, string> = { "content-type": "application/json", "X-Shark-System": o.systemId };
  if (token) headers.authorization = `Bearer ${token}`;
  if (tenantId) headers["x-tenant-id"] = tenantId;
  if (op.method !== "GET") headers["Idempotency-Key"] = o.key ?? newKey();
  const path = op.path.replace(/\{(\w+)\}/g, (_m, k: string) => encodeURIComponent(o.params?.[k] ?? ""));
  const qs = o.query ? `?${new URLSearchParams(o.query).toString()}` : "";
  const write = op.method !== "GET";
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), o.timeoutMs ?? TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}/api/mobile/v1/member${path}${qs}`, { method: op.method, headers, body: o.body === undefined ? undefined : JSON.stringify(o.body), signal: ctl.signal });
  } catch {
    // เน็ตหลุด/หมดเวลา: งานเขียนอาจถึงเซิร์ฟเวอร์แล้ว ⇒ ยังไม่รู้ผล
    throw new MemberApiError(0, ctl.signal.aborted ? "timeout" : "network", undefined, undefined, undefined, write, undefined, op.id);
  } finally {
    clearTimeout(timer);
  }
  const json = (await res.json().catch(() => null)) as { data?: T; error?: { code?: string; message_th?: string; message_en?: string; hint?: string; details?: unknown } } | null;
  // ตอบสำเร็จแต่ไม่มีเนื้อที่อ่านได้ (ว่าง/ไม่ใช่ JSON/ไม่มี data) ของงานเขียน = ยังไม่รู้ผล ห้ามปล่อยรหัส
  const emptyOk = write && res.ok && (!json || json.data === undefined);
  if (!res.ok || !json || emptyOk) {
    const code = json?.error?.code ?? (emptyOk ? "empty_response" : "error");
    // idempotency_conflict = รหัสนี้เคยถูกใช้กับเนื้ออื่น ⇒ ไม่รู้ผลของรายการเดิม (ไม่ใช่ล้มเหลว) — จอยิงเนื้อเดิมซ้ำ ไม่ปล่อยรหัส
    const unsure = write && (emptyOk || res.status >= 500 || code === "idempotency_in_progress" || code === "idempotency_outcome_unknown" || code === "idempotency_conflict");
    throw new MemberApiError(res.status, code, json?.error?.message_th, json?.error?.message_en, json?.error?.hint, unsure, json?.error?.details, op.id);
  }
  return json.data as T;
}

/** 403 = บัญชีนี้ยังไม่มีสิทธิ์ทำรายการนี้ (ไม่ใช่จอพัง) */
export const isDenied = (e: unknown): boolean => e instanceof ApiError && e.status === 403;
/** 403 เพราะคนนี้ไม่มีสิทธิ์ของคำสั่งนั้นจริง ๆ (403 มีเหตุอื่นด้วย — สองตัวล่าง) */
export const isNoScope = (e: unknown): boolean => isDenied(e) && (e as ApiError).code === "scope_missing";
/** 403 เพราะระบบใน X-Shark-System ไม่ใช่ของร้านที่ใช้งานอยู่ */
export const isSysMismatch = (e: unknown): boolean => isDenied(e) && (e as ApiError).code === "system_mismatch";
/** 403 ของด่านร้าน: ร้านถูกระงับ/ปิด · ถูกถอดจากร้าน (details ชี้ X-Tenant-Id) — ข้อความของเซิร์ฟเวอร์บอกเหตุ */
export const isShopRefused = (e: unknown): boolean => isDenied(e) && e instanceof MemberApiError && e.code === "forbidden" && Array.isArray(e.details) && (e.details as { path?: unknown }[]).some((d) => d?.path === "X-Tenant-Id");
/** 404 = ไม่พบ หรืออยู่นอกสาขาที่ดูแล (แยกไม่ออกโดยตั้งใจ) */
export const isNotFound = (e: unknown): boolean => e instanceof ApiError && e.status === 404;
/** ซ่อนแถว/ส่วนนั้นเงียบ ๆ ได้ (ไม่มีสิทธิ์ หรือคำสั่งนั้นยังไม่เปิดให้แอป) */
export const isHidden = (e: unknown): boolean => isDenied(e) || isNotFound(e);

/** `error.hint` ของ rewards.redeem (409 state_conflict · M5B-COMMANDS.md ข้อ 3) → ข้อความของจอ · ไม่มี hint = ข้อความของเซิร์ฟเวอร์ */
const HINT_TEXT: Record<string, MbKey> = {
  points_not_enough: "noPoints",
  stamps_not_enough: "noStamps",
  reward_out_of_stock: "rewardGone",
  reward_monthly_limit: "rewardMonthly",
  reward_tier_required: "rewardTier",
  reward_unit_mismatch: "rewardUnit",
  reward_closed: "rewardClosed",
};
/** ข้อผิดพลาด → ข้อความในจอ ตามภาษา · ข้อความดิบเรื่อง Idempotency-Key ไม่ขึ้นจอ · PIN ของบัตรสะสมตราเรียก "รหัสพนักงาน" (PIN ของบัตรของขวัญเป็นคนละอย่าง คงคำเดิม) */
export function mbErrorText(e: unknown): string {
  const lang = getLang();
  if (!(e instanceof ApiError)) return mbTranslate(lang, "offline");
  const known = e instanceof MemberApiError && !e.unsure ? HINT_TEXT[e.hint ?? ""] : undefined;
  if (known) return mbTranslate(lang, known);
  if (e instanceof MemberApiError && e.unsure) return mbTranslate(lang, "unsure");
  if (e instanceof MemberApiError && e.hint === "pin_incorrect") return mbTranslate(lang, "pinWrong");
  if (e instanceof MemberApiError && e.hint === "pin_required") return mbTranslate(lang, "pinNeeded");
  if (e.status === 0) return mbTranslate(lang, "offline");
  if (e.status === 401) return mbTranslate(lang, "signedOut");
  if (isShopRefused(e) || isSysMismatch(e)) return (lang === "en" ? (e as MemberApiError).messageEn : e.detail) ?? mbTranslate(lang, "denied");
  if (e.status === 403) return mbTranslate(lang, "denied");
  if (e.status === 404) return mbTranslate(lang, "notFound");
  if (e.status === 409 || e.status === 422 || e.status === 429) {
    const own = lang === "en" ? (e instanceof MemberApiError ? e.messageEn : undefined) : e.detail;
    if (own && !/idempotency/i.test(own) && e instanceof MemberApiError && e.op.startsWith("giftcards.")) return own.replace(/บัตรกำนัล/g, "บัตรของขวัญ"); // คำเดียวกับที่จอเรียก
    if (own && !/idempotency/i.test(own)) return own.replace(/\bPIN\b/g, lang === "en" ? "staff code" : "รหัสพนักงาน");
  }
  return mbTranslate(lang, "failed");
}

// ───────── จำว่าใครให้แต้มไม่ได้ (ต่อ ร้าน+ระบบ+ผู้ใช้ · อยู่ถึงปิดแอป) ─────────
// ไม่มีคำสั่งกลางบอก "งานที่ฉันทำได้" และห้ามใช้ค่าบทบาทจาก ping (CONTRACT 8.1) ⇒ รอ 403 ครั้งแรกจากคำสั่งคิดแต้ม/ให้แต้มแล้วจำไว้ (ดู REQUESTS)
const noEarn = new Set<string>();
let noEarnVer = 0;
const noEarnSubs = new Set<() => void>();
export const earnKey = (tenantId: string | null | undefined, systemId: string, userId: string | null | undefined): string => `${tenantId ?? "-"}|${systemId}|${userId ?? "-"}`;
export function markEarnDenied(k: string): void {
  if (noEarn.has(k)) return;
  noEarn.add(k);
  noEarnVer++;
  noEarnSubs.forEach((f) => f());
}
/** ผู้ใช้ดึงรีเฟรชจอสมาชิก = ลองใหม่ (ล้างค่าที่จำว่าให้แต้มไม่ได้) */
export function clearEarnDenied(): void {
  if (noEarn.size === 0) return;
  noEarn.clear();
  noEarnVer++;
  noEarnSubs.forEach((f) => f());
}
export const isEarnDenied = (k: string): boolean => noEarn.has(k);
export const subscribeEarnDenied = (f: () => void): (() => void) => (noEarnSubs.add(f), () => void noEarnSubs.delete(f));
export const earnDeniedVersion = (): number => noEarnVer;

// ───────── ชนิดของคำตอบ (เฉพาะช่องที่จอใช้ · ไม่ใช้ partyId / referredById / attribution) ─────────
export type Tier = { id?: string; name: string; color?: string } | null;
export type MemberRow = { id: string; memberCode: string; name: string; phoneMasked: string; tier: Tier; points: number };
export type MemberFull = { id: string; memberCode: string; name: string; phoneMasked: string; tier: Tier; points: number };
export type WalletReward = { redemptionId: string; rewardName: string; qrCode: string; expiresAt: string | null };
/** ใช้เฉพาะช่องที่จอแสดง · ไม่มีช่องโค้ดของ voucher/คูปอง (จอไม่อ่านแม้เซิร์ฟเวอร์ส่งมา) */
export type WalletVoucher = { id: string; name: string; kind: string; value: number; minSatang: number | null; expiresAt: string | null };
export type WalletCoupon = { id: string; name: string; type: string; percent: number | null; valueSatang: number | null; minSatang: number | null; endAt: string | null };
export type WalletGift = { id: string; numberMasked: string; balanceSatang: number; expiresAt: string | null };
/** can = งานที่คนนี้ทำได้ (เซิร์ฟเวอร์ตัดสิน) — ไม่มีช่องนี้ = ทำไม่ได้ ⇒ ไม่แสดงปุ่ม */
export type Wallet = { points: number; rewards: WalletReward[]; vouchers: WalletVoucher[]; coupons: WalletCoupon[]; gifts: WalletGift[]; giftSatang: number; giftCount: number; can: { redeem: boolean; sellGiftCard: boolean } };
export type Reward = { id: string; name: string; description: string | null; pointsCost: number; stampCardId: string | null; stampsCost: number; stock: number | null; tierDefIds: string[]; unitIds: string[]; pickupDays: number };
/** รหัสรับของ: ใครถือรหัส = รับของได้ ⇒ อยู่ในแผ่นผลเท่านั้น ไม่เก็บ */
export type RedeemResult = { redemptionId: string; qrCode: string; code: string; expiresAt: string | null };
export type PayType = "CASH" | "TRANSFER" | "PROMPTPAY";
export type GiftShop = { enabled: boolean; reloadable: boolean; posReady: boolean; denominations: number[]; canSell: boolean; canReissuePin: boolean };
export type GiftCardInfo = { numberMasked: string; balanceSatang: number; expiresAt: string | null; status: string; reloadable: boolean };
/** เลขเต็ม + PIN มีครั้งเดียว — คำตอบซ้ำของรหัสเดิมเป็น null ทั้งคู่ (เซิร์ฟเวอร์ไม่เก็บ) เหลือ id + เลขปิดบัง */
export type GiftSecret = { giftCardId: string; cardNumber: string | null; numberMasked: string; pin: string | null };
export type GiftSold = GiftSecret & { expiresAt: string | null };
export type GiftSellBody = { satang: number; pay: PayType; unitId: string; buyerId: string | null; forOther: boolean; otherName: string };
export type GiftReloadBody = { satang: number; pay: PayType; unitId: string };
export type StampCard = { id: string; name: string; slots: number; pinRequired: boolean; rewardKind: string; rewardPoints: number | null; active: boolean; staffOk: boolean; unitIds: string[] };
export type StampProg = { cardId: string; stamps: number; slots: number; cycle: number };
/** satangPerPoint: อัตราฐานจากเซิร์ฟเวอร์ (null = ร้านปิดการให้แต้ม) · daily: เพดานของวันนี้ก่อนรายการนี้ (null = ไม่ตั้งเพดาน) */
export type Quote = { points: number; base: { satang: number; points: number }; breakdown: { kind: string; points: number }[]; capped: boolean; satangPerPoint: number | null; daily: { cap: number; earned: number; remaining: number } | null };
/** pending = ส่งขออนุมัติ ยังไม่มีแต้มเข้า (points = จำนวนที่ขอ) */
export type EarnResult = { pending: boolean; points: number; balanceAfter: number | null; capped: boolean };
export type Unit = { id: string; name: string };
export type Units = { items: Unit[]; scoped: boolean };
/** by = ชื่อคนที่ส่งมอบ · byOther = มีคนส่งมอบแต่ไม่มีชื่อ (name: null) ⇒ "พนักงานอีกคน" */
export type FulfilResult = { already: boolean; by: string | null; byOther: boolean; at: string | null };
export type CancelResult = { already: boolean; refundedPoints: number; refundedStamps: number };
export type StampResult = { stamps: number; cycle: number; completed: boolean; eventId: string; undoUntil: string | null };
export type Redemption = { id: string; code: string; qrCode: string | null; rewardName: string; memberName: string; status: string; createdAt: string; expiresAt: string | null };
export type FieldDef = { id: string; key: string; label: string; type: string; required: boolean; isSystem: boolean; systemKey: string | null; sensitive: boolean; options: { choices?: { value: string; label: string }[] } };
export type Section = { id: string; key: string; label: string; sensitive: boolean; fields: FieldDef[] };

type Raw = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const rowOf = (m: Raw): MemberRow => ({
  id: String(m.id),
  memberCode: String(m.memberCode ?? ""),
  name: String(m.name ?? ""),
  phoneMasked: String(m.phoneMasked ?? ""),
  tier: m.tier ? { name: String(m.tier.name), color: m.tier.color } : null,
  points: Number(m.points ?? 0),
});

const posOrNull = (v: unknown): number | null => (typeof v === "number" && v > 0 ? v : null);
const past = (v: unknown): boolean => typeof v === "string" && new Date(v).getTime() < Date.now();

export const memberApi = {
  /** op members.search */
  search: async (systemId: string, q: string): Promise<MemberRow[]> => {
    const r = await call<{ items: Raw[] }>(OP.search, { systemId, query: { q, take: "20" } });
    return (r.items ?? []).map(rowOf);
  },
  /** op members.brief — ป้ายของรายการ "เปิดล่าสุด" */
  brief: async (systemId: string, ids: string[]): Promise<MemberRow[]> => {
    if (ids.length === 0) return [];
    const r = await call<{ items: Raw[] }>(OP.brief, { systemId, query: { ids: ids.join(",") } });
    return (r.items ?? []).map(rowOf);
  },
  /** op members.get — เก็บเฉพาะช่องที่จอใช้ */
  get: async (systemId: string, id: string): Promise<MemberFull> => {
    const r = await call<Raw>(OP.get, { systemId, params: { id } });
    const p = r.profile ?? {};
    return { id: String(p.id ?? id), memberCode: String(p.memberCode ?? ""), name: String(p.name ?? ""), phoneMasked: String(p.phoneMasked ?? ""), tier: p.tier ? { id: p.tier.id ? String(p.tier.id) : undefined, name: String(p.tier.name), color: p.tier.color } : null, points: Number(r.stats?.points ?? 0) };
  },
  /** op wallet.get */
  wallet: async (systemId: string, id: string): Promise<Wallet> => {
    const r = await call<Raw>(OP.wallet, { systemId, params: { id } });
    const gifts = (Array.isArray(r.giftCards) ? r.giftCards : []).filter((g: Raw) => String(g.status ?? "ACTIVE").toUpperCase() === "ACTIVE" && !past(g.expiresAt));
    return {
      points: Number(r.points?.balance ?? 0),
      rewards: (Array.isArray(r.rewardsPending) ? r.rewardsPending : []).map((x: Raw) => ({ redemptionId: String(x.redemptionId), rewardName: String(x.rewardName ?? ""), qrCode: String(x.qrCode ?? ""), expiresAt: x.expiresAt ?? null })),
      vouchers: (Array.isArray(r.vouchers) ? r.vouchers : []).filter((v: Raw) => v.status === "ACTIVE" && !past(v.expiresAt)).map((v: Raw) => ({ id: String(v.id), name: String(v.name ?? ""), kind: String(v.kind ?? ""), value: Number(v.value ?? 0), minSatang: posOrNull(v.minSatang), expiresAt: v.expiresAt ?? null })),
      coupons: (Array.isArray(r.coupons) ? r.coupons : []).map((x: Raw) => ({ id: String(x.id), name: String(x.name ?? ""), type: String(x.type ?? ""), percent: posOrNull(x.percent), valueSatang: posOrNull(x.valueSatang), minSatang: posOrNull(x.minSpendSatang), endAt: x.endAt ?? null })),
      gifts: gifts.map((g: Raw) => ({ id: String(g.id), numberMasked: String(g.numberMasked ?? ""), balanceSatang: Number(g.balanceSatang ?? 0), expiresAt: g.expiresAt ?? null })),
      can: { redeem: r.can?.redeem === true, sellGiftCard: r.can?.sellGiftCard === true },
      giftSatang: gifts.reduce((s: number, g: Raw) => s + Number(g.balanceSatang ?? 0), 0),
      giftCount: gifts.length,
    };
  },
  /** op stamps.progress */
  stampProgress: async (systemId: string, id: string): Promise<StampProg[]> => {
    const r = await call<{ items: Raw[] }>(OP.stampProgress, { systemId, params: { id } });
    return (r.items ?? []).map((p) => ({ cardId: String(p.cardId), stamps: Number(p.stamps ?? 0), slots: Number(p.slots ?? 0), cycle: Number(p.cycle ?? 1) }));
  },
  /** op stamps.cards.list */
  stampCards: async (systemId: string): Promise<StampCard[]> => {
    const r = await call<{ items: Raw[] }>(OP.stampCards, { systemId });
    return (r.items ?? []).map((c) => ({
      id: String(c.id),
      name: String(c.name ?? ""),
      slots: Number(c.slots ?? 0),
      pinRequired: c.pinRequired === true,
      rewardKind: String(c.rewardKind ?? ""),
      rewardPoints: c.rewardKind === "POINTS" && Number(c.rewardConfig?.points) > 0 ? Number(c.rewardConfig.points) : null,
      active: c.active !== false,
      staffOk: c.ruleConfig?.allowStaffScan !== false,
      unitIds: Array.isArray(c.unitIds) ? c.unitIds.map(String) : [],
    }));
  },
  /** op stamps.add — undoUntil: ย้อนกลับเองได้ถึงเมื่อไร (null = ย้อนไม่ได้/ครบใบ) */
  stampAdd: (systemId: string, id: string, cardId: string, pin: string | null, unitId: string | null, key: string) =>
    call<Raw>(OP.stampAdd, { systemId, params: { id }, key, body: { cardId, ...(pin ? { byPin: pin } : {}), ...(unitId ? { unitId } : {}) } }).then(
      (r): StampResult => ({ stamps: Number(r.stamps ?? 0), cycle: Number(r.cycle ?? 1), completed: r.completed === true, eventId: String(r.eventId ?? ""), undoUntil: typeof r.undoUntil === "string" ? r.undoUntil : null }),
    ),
  /** op stamps.void */
  stampVoid: (systemId: string, eventId: string, key: string) => call<{ voided: number }>(OP.stampVoid, { systemId, params: { id: eventId }, key, body: {} }),
  /** op points.quoteEarn — แสดงล่วงหน้าเท่านั้น · จำนวนแต้มคิดที่เซิร์ฟเวอร์ (ห้ามคิดสูตรในแอป) */
  quoteEarn: async (systemId: string, customerId: string, satang: number, unitId: string | null): Promise<Quote> => {
    const r = await call<Raw>(OP.quoteEarn, { systemId, body: { customerId, cart: { lines: [], netSatang: satang, ...(unitId ? { unitId } : {}) } } });
    return {
      points: Number(r.points ?? 0),
      base: { satang: Number(r.base?.satang ?? 0), points: Number(r.base?.points ?? 0) },
      breakdown: Array.isArray(r.breakdown) ? r.breakdown.map((b: Raw) => ({ kind: String(b.kind ?? ""), points: Number(b.points ?? 0) })) : [],
      capped: r.cappedBy != null,
      satangPerPoint: typeof r.satangPerPoint === "number" && r.satangPerPoint > 0 ? r.satangPerPoint : null,
      daily: r.daily && typeof r.daily.remaining === "number" ? { cap: Number(r.daily.cap ?? 0), earned: Number(r.daily.earned ?? 0), remaining: Number(r.daily.remaining) } : null,
    };
  },
  /** op points.earnPurchase — ส่งยอดซื้ออย่างเดียว เซิร์ฟเวอร์คิดและบันทึก · คืนแต้มที่ให้จริง */
  earnPurchase: async (systemId: string, id: string, satang: number, unitId: string | null, note: string, key: string): Promise<EarnResult> => {
    const r = await call<Raw>(OP.earnPurchase, { systemId, params: { id }, key, body: { amountSatang: satang, ...(unitId ? { unitId } : {}), ...(note ? { note } : {}) } });
    return { pending: r.pending === true, points: Number(r.points ?? 0), balanceAfter: typeof r.balanceAfter === "number" ? r.balanceAfter : null, capped: r.capped === true };
  },
  /** op units.mine — สาขาที่คนนี้ทำรายการได้ */
  units: async (systemId: string): Promise<Units> => {
    const r = await call<Raw>(OP.units, { systemId });
    return { items: (Array.isArray(r.items) ? r.items : []).map((u: Raw) => ({ id: String(u.id), name: String(u.name ?? "") })), scoped: r.scoped === true };
  },
  /** op rewards.redemptions.list */
  pending: async (systemId: string): Promise<Redemption[]> => {
    const r = await call<{ items: Raw[] } | Raw[]>(OP.redemptions, { systemId, query: { status: "PENDING", take: "100" } });
    const items = Array.isArray(r) ? r : ((r as { items?: Raw[] }).items ?? []);
    return items.map(redOf);
  },
  /** op rewards.redemptions.lookup — ไม่พบ = null */
  lookup: async (systemId: string, code: string): Promise<{ row: Redemption; status: string } | null> => {
    const r = await call<Raw | null>(OP.lookup, { systemId, query: { code } });
    if (!r?.redemption) return null;
    const row: Redemption = { id: String(r.redemption.id), code, qrCode: null, rewardName: String(r.reward?.name ?? ""), memberName: String(r.member?.name ?? ""), status: String(r.redemption.status), createdAt: String(r.redemption.createdAt ?? ""), expiresAt: r.redemption.expiresAt ?? null };
    return { row, status: row.status };
  },
  /** op rewards.fulfil — already = มีคนส่งมอบไปก่อนแล้ว */
  fulfil: async (systemId: string, id: string, unitId: string | null, key: string): Promise<FulfilResult> => {
    const r = await call<Raw>(OP.fulfil, { systemId, params: { id }, key, body: unitId ? { unitId } : {} });
    const named = typeof r.fulfilledBy?.name === "string" && r.fulfilledBy.name.trim() !== "";
    return { already: r.already === true, by: named ? r.fulfilledBy.name : null, byOther: r.already === true && !named && r.fulfilledBy != null, at: typeof r.fulfilledAt === "string" ? r.fulfilledAt : null };
  },
  /** op rewards.cancel — already = ยกเลิกไปก่อนแล้ว (ตัวเลข = ที่คืนไปตอนแรก) */
  cancel: async (systemId: string, id: string, reason: string, key: string): Promise<CancelResult> => {
    const r = await call<Raw>(OP.cancel, { systemId, params: { id }, key, body: { reason } });
    return { already: r.already === true, refundedPoints: Number(r.refundedPoints ?? 0), refundedStamps: Number(r.refundedStamps ?? 0) };
  },
  /** op rewards.list — เฉพาะที่ลูกค้าแลกได้ตอนนี้ (เปิดอยู่ · แสดงกับลูกค้า · อยู่ในช่วงวันที่) */
  rewards: async (systemId: string): Promise<Reward[]> => {
    const r = await call<{ items: Raw[] }>(OP.rewardList, { systemId });
    return (r.items ?? [])
      .filter((x) => x.active !== false && x.showToCustomer !== false && !past(x.endAt) && !(typeof x.startAt === "string" && new Date(x.startAt).getTime() > Date.now()))
      .map((x) => ({ id: String(x.id), name: String(x.name ?? ""), description: x.description ? String(x.description) : null, pointsCost: Number(x.pointsCost ?? 0), stampCardId: x.stampCardId ?? null, stampsCost: Number(x.stampsCost ?? 0), stock: typeof x.stock === "number" ? x.stock : null, tierDefIds: Array.isArray(x.tierDefIds) ? x.tierDefIds.map(String) : [], unitIds: Array.isArray(x.unitIds) ? x.unitIds.map(String) : [], pickupDays: Number(x.pickupDays ?? 0) }));
  },
  /** op rewards.redeem — ยิงซ้ำรหัสเดิม = ใบแลกเดิม (ไม่ตัดแต้มซ้ำ) */
  redeem: async (systemId: string, id: string, rewardId: string, unitId: string | null, key: string): Promise<RedeemResult> => {
    const r = await call<Raw>(OP.redeem, { systemId, params: { id }, key, body: { rewardId, ...(unitId ? { unitId } : {}) } });
    return { redemptionId: String(r.redemptionId ?? ""), qrCode: String(r.qrCode ?? ""), code: String(r.code ?? ""), expiresAt: r.expiresAt ?? null };
  },
  /** op giftcards.settings.get — เท่าที่หน้าร้านต้องรู้ */
  giftShop: async (systemId: string): Promise<GiftShop> => {
    const r = await call<Raw>(OP.giftSettings, { systemId });
    return { enabled: r.enabled === true, reloadable: r.reloadable === true, posReady: r.posReady === true, denominations: (Array.isArray(r.denominations) ? r.denominations : []).map(Number).filter((n: number) => n > 0), canSell: r.can?.sell === true, canReissuePin: r.can?.reissuePin === true };
  },
  /** op giftcards.balance — ไม่พบ = null */
  giftBalance: async (systemId: string, number: string): Promise<GiftCardInfo | null> => {
    const r = await call<Raw | null>(OP.giftBalance, { systemId, params: { number } });
    if (!r) return null;
    return { numberMasked: String(r.numberMasked ?? maskGift(number)), balanceSatang: Number(r.balanceSatang ?? 0), expiresAt: r.expiresAt ?? null, status: String(r.status ?? ""), reloadable: r.reloadable === true };
  },
  /** op giftcards.sell — 🔴 คำตอบมี PIN ครั้งเดียว: ผู้เรียกเก็บไว้ใน state ของแผ่นผลเท่านั้น ห้ามเข้า pin store/ที่เก็บในเครื่อง/ล็อก */
  giftSell: async (systemId: string, b: GiftSellBody, key: string): Promise<GiftSold> => {
    const recipient = !b.buyerId ? { print: true } : b.forOther ? { contact: b.otherName ? { name: b.otherName } : {} } : { customerId: b.buyerId };
    const r = await call<Raw>(OP.giftSell, { systemId, key, timeoutMs: GIFT_TIMEOUT_MS, body: { satang: b.satang, ...(b.buyerId ? { buyerCustomerId: b.buyerId } : {}), recipient, payMethods: [{ type: b.pay, amountSatang: b.satang }], unitId: b.unitId } });
    return { ...secretOf(r), expiresAt: r.expiresAt ?? null };
  },
  /** op giftcards.reload */
  giftReload: async (systemId: string, number: string, b: GiftReloadBody, key: string): Promise<{ balanceAfter: number }> => {
    const r = await call<Raw>(OP.giftReload, { systemId, params: { number }, key, timeoutMs: GIFT_TIMEOUT_MS, body: { satang: b.satang, payMethods: [{ type: b.pay, amountSatang: b.satang }], unitId: b.unitId } });
    return { balanceAfter: Number(r.balanceAfter ?? 0) };
  },
  /** op giftcards.pin.reissue (ชั้น 4) — ref = giftCardId (เลขเต็มใช้เมื่อไม่มี id) · 🔴 คำตอบมี PIN ครั้งเดียว กติกาเดียวกับการขาย */
  giftPinReissue: async (systemId: string, ref: string, reason: string, key: string): Promise<GiftSecret> =>
    secretOf(await call<Raw>(OP.giftPin, { systemId, params: { number: ref }, key, timeoutMs: GIFT_TIMEOUT_MS, body: { confirm: true, reason } })),
  /** op fields.layout */
  layout: async (systemId: string): Promise<Section[]> => {
    const r = await call<{ sections: Raw[] }>(OP.layout, { systemId });
    return (r.sections ?? []).map((s) => ({
      id: String(s.id),
      key: String(s.key),
      label: String(s.label ?? ""),
      sensitive: s.sensitive === true,
      fields: (Array.isArray(s.fields) ? s.fields : []).map((f: Raw) => ({ id: String(f.id), key: String(f.key), label: String(f.label ?? ""), type: String(f.type), required: f.required === true, isSystem: f.isSystem === true, systemKey: f.systemKey ?? null, sensitive: f.sensitive === true, options: f.options ?? {} })),
    }));
  },
  /** op members.create — created:false = เบอร์/อีเมลซ้ำ (มี duplicate) */
  create: async (systemId: string, body: Record<string, unknown>, key: string): Promise<{ created: boolean; customerId: string; duplicate: MemberRow | null }> => {
    const r = await call<Raw>(OP.create, { systemId, key, body });
    return { created: r.created === true, customerId: String(r.customerId ?? r.duplicate?.id ?? ""), duplicate: r.duplicate ? rowOf(r.duplicate) : null };
  },
  /** สแกนบัตร: ใช้ทางเดิมจนกว่าจะมีคำสั่งแทน (ข้อยกเว้นเดียวของ /api/mobile/member/*) */
  scan: async (token: string): Promise<{ id: string }> => {
    const r = await api<{ member: { id: string } }>("/api/mobile/member/scan", { body: { token } });
    return { id: r.member.id };
  },
};

const strOrNull = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const secretOf = (r: Raw): GiftSecret => ({ giftCardId: String(r.giftCardId ?? ""), cardNumber: strOrNull(r.cardNumber), numberMasked: String(r.numberMasked ?? ""), pin: strOrNull(r.pin) });
const redOf = (x: Raw): Redemption => ({ id: String(x.id), code: String(x.code ?? ""), qrCode: x.qrCode ?? null, rewardName: String(x.rewardName ?? ""), memberName: String(x.memberName ?? ""), status: String(x.status ?? "PENDING"), createdAt: String(x.createdAt ?? ""), expiresAt: x.expiresAt ?? null });

/** เลขบัตรที่พิมพ์/ยิงมา → รูปที่ระบบใช้ (พิมพ์แค่ 8 หลัก = เติม GC-) */
export function giftNumberOf(raw: string): string {
  const v = raw.replace(/\s+/g, "").toUpperCase();
  return /^\d{8}$/.test(v) ? `GC-${v}` : v.replace(/^GC(?=\d)/, "GC-");
}
export const maskGift = (number: string): string => `GC-****${number.slice(-4)}`;

// ───────── ระบบสมาชิกของร้าน (ทะเบียนเดียวกับแถบบน · GET secretary/systems) ─────────
export async function memberSystemId(): Promise<string | null> {
  const r = await api<{ items?: { code: string; href: string }[] }>("/api/mobile/secretary/systems");
  for (const x of r.items ?? []) {
    const m = x.code === "MEMBER" ? /^\/app\/sys\/([^/?#]+)/.exec(x.href) : null;
    if (m) return decodeURIComponent(m[1]!);
  }
  return null;
}
