// app-loyalty.ts — เงื่อนไขเฉพาะทางเข้าแอปของตรา/แต้ม/ของรางวัล/กระเป๋าสิทธิ์/บัตรของขวัญ (native M5a · M5b) · ใช้จาก `app-access.ts` + ops
//
// บริการของตรา แต้ม และของรางวัลเขียนให้ผู้เรียกที่เห็นทั้งร้าน (หน้าขาย · คีย์ API) — ไม่ตรวจว่าพนักงานคนนี้มองเห็นสมาชิกคนนั้นไหม
// 🔴 id ที่ไม่ใช่สมาชิก (เหตุการณ์ตรา · ใบแลก): หาเจ้าของก่อน แล้วใช้การมองเห็นตัวเดียวกับหน้าโปรไฟล์ (`loadVisibleMember`)
//    มองไม่เห็น = ไม่มีจริง = คำตอบเดียวกันทุกตัวอักษร (ไม่บอกใบ้ว่ามีรายการนั้นในสาขาอื่น)
// 🔴 คำตอบประกอบจากรายชื่อช่องที่อนุญาต — ช่องใหม่ของบริการไม่ออกเองจนกว่าจะเติมที่นี่

import type { ApiActor } from "@/lib/api/actor";
import type { AppGuard, AppOpen } from "@/lib/api/app-access";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import * as coupon from "@/lib/modules/coupon";
import * as giftcard from "@/lib/modules/giftcard";
import * as reward from "@/lib/modules/reward";
import * as stamp from "@/lib/modules/stamp";
import { getUnitSystems } from "@/lib/modules/system";
import * as voucher from "@/lib/modules/voucher";
import { checkRateLimitDb } from "@/lib/core/rate-limit-db";
import { coversUnit, isUnitScoped } from "../access";
import { maskContactText } from "../contact-mask";
import { MemberNotFoundError } from "../errors";
import { ownMemberIds } from "../list";
import { loadVisibleMember } from "../profile";
import { clearStaffPinAttempts, takeStaffPinAttempt } from "../staff-app";
import { actionUnits } from "../units";
import { memberActorOf, memberCtxOf } from "./actor";
import { giftCardCtx, loyaltyCtx, memberScopedCtx, rewardCtx } from "./loyalty";
import { restoreLostAnswer } from "./lost-answer";

type Filter = NonNullable<AppOpen["filter"]>;
type Row = Record<string, unknown>;

const notFound = (th: string): ApiError => new ApiError(404, "not_found", th, "The requested resource was not found.");
const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const rows = (v: unknown): Row[] => (Array.isArray(v) ? (v as Row[]) : []);
const pick = (o: unknown, keys: readonly string[]): Row => Object.fromEntries(keys.filter((k) => (o as Row)?.[k] !== undefined).map((k) => [k, (o as Row)[k]]));

// ───────────────────────── ใคร ─────────────────────────

/** คนนี้มองเห็นสมาชิกคนนี้ไหม (ตัวตัดสินเดียวกับหน้าโปรไฟล์) */
export const seesMember = async (actor: ApiActor, customerId: string): Promise<boolean> => {
  try {
    await loadVisibleMember(memberCtxOf(actor), memberActorOf(actor), customerId);
    return true;
  } catch (e) {
    if (e instanceof MemberNotFoundError) return false;
    throw e;
  }
};

/** มองไม่เห็นสมาชิกคนนี้ (คนละสาขา · คนละระบบ · ไม่มีจริง) = 404 เหมือนหน้าโปรไฟล์ */
export const visibleMember: AppGuard = async ({ actor, params }) => {
  await loadVisibleMember(memberCtxOf(actor), memberActorOf(actor), params.id ?? "");
};

const visibleStampEvent: AppGuard = async ({ actor, params }) => {
  const owner = await stamp.customerOfStampEvent(memberScopedCtx(memberCtxOf(actor)), params.id ?? "");
  if (!owner || !(await seesMember(actor, owner))) throw notFound("ไม่พบรายการตราที่จะยกเลิก — รีเฟรชแล้วลองใหม่อีกครั้ง");
};

const visibleRedemption: AppGuard = async ({ actor, params }) => {
  const owner = await reward.customerOfRedemption(rewardCtx(await loyaltyCtx(actor)), params.id ?? "");
  if (!owner || !(await seesMember(actor, owner))) throw notFound("ไม่พบรายการแลกของรางวัลนี้ — รีเฟรชแล้วลองใหม่อีกครั้ง");
};

// ───────────────────────── สาขาไหน ─────────────────────────

/** คนที่ถูกจำกัดสาขาและดูแลสาขาเดียว = สาขานั้น · นอกนั้น null */
export function soleUnitOf(actor: ApiActor): string | null {
  const m = memberActorOf(actor);
  return isUnitScoped(m) && m.unitAccess.length === 1 ? m.unitAccess[0]! : null;
}

/** สาขาที่จะบันทึกกับงานนี้: ที่ส่งมา → (เฉพาะแอป) สาขาเดียวที่คนนี้ดูแล → null · คีย์ API/ข้อเสนอ = ค่าที่ส่งมาเท่านั้น */
export function recordedUnitOf(actor: ApiActor, sent: string | null | undefined): string | null {
  return sent || actor.via !== "app" ? (sent ?? null) : soleUnitOf(actor);
}

/** สาขาที่จะบันทึก (ส่งมาเอง หรือระบบใส่ให้) ต้องอยู่ในชุดเดียวกับ `units.mine`: ผูกกับระบบสมาชิกนี้ และคนนี้ดูแล */
async function assertOwnUnit(actor: ApiActor, sent: string): Promise<void> {
  const unitId = recordedUnitOf(actor, sent);
  if (!unitId) return;
  const { items } = await actionUnits(memberCtxOf(actor), memberActorOf(actor));
  if (!items.some((u) => u.id === unitId)) throw notFound("ไม่พบสาขานี้ในสาขาที่คุณดูแล — เลือกสาขาใหม่อีกครั้ง");
}

/** สาขาที่ส่งมาต้องเป็นของคนนี้ · ดูแลหลายสาขาแต่ไม่ใช่ทั้งร้านแล้วไม่ส่ง = ให้เลือก (ห้ามเดา) · เห็นทั้งร้านไม่ส่งได้ */
async function assertBranchChosen(actor: ApiActor, field: "unitId" | "homeUnitId", sent: string, th: string): Promise<void> {
  await assertOwnUnit(actor, sent);
  if (!recordedUnitOf(actor, sent) && isUnitScoped(memberActorOf(actor))) {
    throw new ApiError(422, "validation", th, "Choose which of your branches this belongs to.", undefined, [{ path: field, message: "เลือกสาขา" }]);
  }
}

// ───────────────────────── เงื่อนไขต่อคำสั่ง ─────────────────────────

/** คำตอบ "เบอร์นี้เป็นสมาชิกแล้ว" ใช้ไล่ตรวจเบอร์ได้ ⇒ เพดานต่อคนต่ำกว่างานเขียนทั่วไป (นับก่อนรู้ผล ทุกครั้งที่ส่ง) */
const CREATE_RATE = { limit: 30, windowMs: 60_000 } as const;

export const createGuard: AppGuard = async ({ actor, input }) => {
  const rl = await checkRateLimitDb(`member:app-create:${actor.tenantId}:${actor.userId ?? "unknown"}`, CREATE_RATE);
  if (!rl.ok) throw new ApiError(429, "rate_limited", `สมัครสมาชิกถี่เกินไป — รออีกประมาณ ${rl.retryAfterSec ?? 60} วินาทีแล้วลองใหม่อีกครั้ง`, "Too many sign-ups in a minute from this account.");
  await assertBranchChosen(actor, "homeUnitId", text(input.homeUnitId), "เลือกสาขาของสมาชิกใหม่ก่อน");
};

export const earnPurchaseGuard: AppGuard = async (c) => {
  await visibleMember(c);
  await assertBranchChosen(c.actor, "unitId", text(c.input.unitId), "เลือกสาขาที่ลูกค้าซื้อก่อน");
};

export const stampAddGuard: AppGuard = async (c) => {
  await visibleMember(c);
  await assertOwnUnit(c.actor, text(c.input.unitId));
};
export const stampVoidGuard = visibleStampEvent;

/**
 * PIN ของใบสแตมป์ — บังคับเท่าจอแอปเดิม (`staff-app.ts#staffStamp`) และนับครั้งที่เดาในถังเดียวกัน (5 ครั้ง/15 นาที ต่อคนต่อใบ)
 * อยู่ใน `precondition` (ไม่ใช่ guard): คำตอบซ้ำจากรหัสกันซ้ำเดิมไม่กินโควตา · 409/429 ไม่ค้าง ⇒ แก้ PIN แล้วส่งรหัสเดิมได้
 */
export const stampPin: AppGuard = async ({ actor, input }) => {
  const cardId = text(input.cardId);
  const check = await stamp.staffPinCheck(memberScopedCtx(memberCtxOf(actor)), cardId);
  if (!check.required) return;
  const pin = text(input.byPin);
  if (!/^\d{4,6}$/.test(pin)) throw new ApiError(409, "state_conflict", "ใส่ PIN ของใบนี้ 4–6 หลักก่อนกดประทับ", "This stamp card needs its staff PIN.", "pin_required");
  const who = { tenantId: actor.tenantId, userId: actor.userId ?? "", cardId };
  const wait = await takeStaffPinAttempt(who);
  if (wait !== null) throw new ApiError(429, "rate_limited", `ใส่ PIN ผิดหลายครั้งเกินไป — รออีกประมาณ ${wait} นาทีแล้วลองใหม่อีกครั้ง`, "Too many PIN attempts for this card.");
  if (!check.matches(pin)) throw new ApiError(409, "state_conflict", "PIN ไม่ถูกต้อง — ตรวจ PIN กับผู้จัดการร้านแล้วลองอีกครั้ง", "The staff PIN does not match.", "pin_incorrect");
  await clearStaffPinAttempts(who);
};

export const quoteEarnGuard: AppGuard = async ({ actor, input }) => {
  await loadVisibleMember(memberCtxOf(actor), memberActorOf(actor), text(input.customerId));
  await assertOwnUnit(actor, text((input.cart as Row | undefined)?.unitId));
};

export const fulfilGuard: AppGuard = async (c) => {
  await visibleRedemption(c);
  await assertBranchChosen(c.actor, "unitId", text(c.input.unitId), "เลือกสาขาที่ส่งมอบก่อน");
};
export const cancelGuard = visibleRedemption;

/** แลกให้สมาชิกคนนี้ที่สาขานี้ได้ไหม — ด่านเดียวของทุกทาง (แอป · คีย์ API · ข้อเสนอที่คนกดยืนยัน) */
export async function assertRedeemFor(actor: ApiActor, customerId: string, unitId: unknown): Promise<void> {
  await loadVisibleMember(memberCtxOf(actor), memberActorOf(actor), customerId);
  await assertBranchChosen(actor, "unitId", text(unitId), "เลือกสาขาที่แลกก่อน");
}
/** รหัสกันซ้ำของบริการแลก จากรหัสของคำขอ */
export const redeemKey = (idem: string): string => `api.rewards.redeem:${idem}`;

export const redeemGuard: AppGuard = async (c) => {
  await assertRedeemFor(c.actor, c.params.id ?? "", c.input.unitId);
  await restoreLostAnswer(c, (k) => reward.redeemedBy(c.actor.tenantId, redeemKey(k)));
};

// ───────────────────────── บัตรของขวัญ ─────────────────────────

/** รหัสกันซ้ำของบริการบัตร จากรหัสของคำขอ (ใช้ทั้งตอนทำงานและตอนหาผลที่เกิดไปแล้ว) */
export const giftKeys = {
  sell: (idem: string): string => `api.giftcards.sell:${idem}`,
  reload: (idem: string): string => `api.giftcards.reload:${idem}`,
  pin: (idem: string): string => `api.giftcards.pin:${idem}`,
} as const;

/** ยอดขาย/เติมต่อครั้งจากแอป (สตางค์) = 1 ล้านบาท เท่ากับเพดานยอดซื้อของการให้แต้ม — เกินนี้คือพิมพ์ผิด */
const MAX_GIFT_SATANG = 100_000_000;
const capAmount = (satang: unknown): void => {
  if (Number(satang) > MAX_GIFT_SATANG) throw new ApiError(422, "validation", "ยอดต่อครั้งต้องไม่เกิน 1 ล้านบาท — ตรวจตัวเลขแล้วลองใหม่", "The amount is above the 1,000,000 baht limit per request.", undefined, [{ path: "satang", message: "ไม่เกิน 1 ล้านบาท" }]);
};

/**
 * คำสั่งที่รับ "เลขบัตร" ตอบได้ว่าเลขนั้นมีจริงไหม ⇒ จำกัดครั้งที่ลองต่อผู้เรียก (คน · คีย์ API · ผู้ช่วยของร้าน) และรวมทั้งร้านทุกทางเข้า · นับทุกครั้งก่อนรู้ผล
 * หน้าร้านจริงดูยอดไม่กี่ใบต่อนาที · เลขมี 10⁸ แบบ ⇒ เพดานต่อวันทำให้ไล่ไม่ไหว
 */
const CARD_LOOKUPS = [
  { who: "caller", limit: 30, windowMs: 60_000 },
  { who: "caller", limit: 500, windowMs: 86_400_000 },
  { who: "shop", limit: 3_000, windowMs: 86_400_000 },
] as const;

/** คีย์ API ถือ `userId` ของคนออกคีย์ด้วย ⇒ ดูคีย์ก่อน · ผู้ช่วย/MCP ที่อ่านแทนคนไม่มีตัวคนส่งมา = ถังเดียวต่อร้าน (คำขอถึงฐาน) */
const callerOf = (actor: ApiActor): string => (actor.keyId ? `k:${actor.keyId}` : actor.userId ? `u:${actor.userId}` : "a:assistant");

export async function countCardLookup(actor: ApiActor): Promise<void> {
  for (const r of CARD_LOOKUPS) {
    const scope = r.who === "caller" ? `${actor.tenantId}:${callerOf(actor)}` : actor.tenantId;
    const rl = await checkRateLimitDb(`member:app-giftcard:${scope}:${r.windowMs}`, r);
    if (rl.ok) continue;
    const sec = rl.retryAfterSec ?? r.windowMs / 1000;
    throw nothingWritten(new ApiError(429, "rate_limited", `ค้นเลขบัตรถี่เกินไป — รออีกประมาณ ${sec > 90 ? `${Math.ceil(sec / 60)} นาที` : `${sec} วินาที`}แล้วลองใหม่อีกครั้ง`, "Too many gift card lookups. Wait and try again."));
  }
}

const cardNotFound = () => notFound("ไม่พบบัตรของขวัญนี้ — ตรวจเลขบนบัตรอีกครั้ง");
const cardCtx = async (actor: ApiActor) => giftCardCtx(await loyaltyCtx(actor));

export const giftBalanceGuard: AppGuard = async ({ actor }) => countCardLookup(actor);

/** ขายบัตรให้คนนี้ที่สาขานี้ได้ไหม — ด่านเดียวของทุกทาง (แอป · คีย์ API · ข้อเสนอที่คนกดยืนยัน) */
export async function assertGiftSale(actor: ApiActor, input: { buyerCustomerId?: unknown; recipient?: unknown; unitId?: unknown }): Promise<void> {
  const to = text((input.recipient as Row | undefined)?.customerId);
  for (const id of new Set([text(input.buyerCustomerId), to].filter(Boolean))) await loadVisibleMember(memberCtxOf(actor), memberActorOf(actor), id);
  await assertOwnUnit(actor, text(input.unitId));
}

export const giftSellGuard: AppGuard = async (c) => {
  await assertGiftSale(c.actor, c.input);
  capAmount(c.input.satang);
  // รูปเดียวกับคำตอบจริงของแอป (ops/giftcards.ts) — PIN/เลขเต็มคืนครั้งเดียว ⇒ ที่นี่เป็น null เสมอ
  await restoreLostAnswer(c, async (k) => {
    const s = await giftcard.soldBy(c.actor.tenantId, giftKeys.sell(k));
    return s && { giftCardId: s.giftCardId, cardNumber: null, numberMasked: giftcard.maskNumber(s.number), pin: null, expiresAt: s.expiresAt };
  });
};

/** คำสั่งที่รับเลขบัตรแล้วเขียน (เติม · ใช้): นับการค้นก่อนรู้ผล แล้วบัตรต้องเป็นของระบบสมาชิกนี้ — ตอบเหมือน `balance` ทุกทางเข้า */
export async function assertKnownCard(actor: ApiActor, number: string): Promise<void> {
  await countCardLookup(actor);
  if (!(await giftcard.staffCard(await cardCtx(actor), number))) throw cardNotFound();
}

/** บัตรใช้ได้ทุกสาขา ⇒ เติมให้บัตรที่ขายจากสาขาอื่นได้ แต่เงินต้องลงสาขาของคนที่รับ — ด่านเดียวของทุกทาง (แอป · คีย์ API · ข้อเสนอที่คนกดยืนยัน) */
export async function assertGiftReload(actor: ApiActor, number: string, unitId: unknown): Promise<void> {
  await countCardLookup(actor);
  await assertOwnUnit(actor, text(unitId));
  if (!(await giftcard.staffCard(await cardCtx(actor), number))) throw cardNotFound();
}

export const giftReloadGuard: AppGuard = async (c) => {
  const { actor, params, input } = c;
  await assertGiftReload(actor, params.number ?? "", input.unitId);
  capAmount(input.satang);
  await restoreLostAnswer(c, async (k) => {
    const r = await giftcard.reloadedBy(actor.tenantId, giftKeys.reload(k));
    return r && { balanceAfter: r.balanceAfter };
  });
};

/**
 * ออก PIN = ให้สิทธิ์ใช้เงินในบัตร ⇒ คนที่ถูกจำกัดสาขา: บัตรมีเจ้าของ = ต้องมองเห็นเจ้าของ (ขายจากสาขาตนอย่างเดียวไม่พอ) ·
 * บัตรไม่มีเจ้าของในระบบ (พิมพ์/ให้คนนอก) = เฉพาะที่ขายจากสาขาตน · นอกนั้น = ไม่มีจริง
 */
export const giftPinGuard: AppGuard = async (c) => {
  const { actor, params } = c;
  await countCardLookup(actor);
  const card = await giftcard.staffCard(await cardCtx(actor), params.number ?? "");
  if (!card) throw cardNotFound();
  const who = memberActorOf(actor);
  if (isUnitScoped(who) && !(card.ownerCustomerId ? await seesMember(actor, card.ownerCustomerId) : card.unitId && coversUnit(who, card.unitId))) throw cardNotFound();
  await restoreLostAnswer(c, async (k) => {
    const r = await giftcard.pinReissuedBy(actor.tenantId, giftKeys.pin(k));
    return r && { giftCardId: r.giftCardId, cardNumber: null, numberMasked: giftcard.maskNumber(r.number), pin: null };
  });
};

// ───────────────────────── คำตอบ ─────────────────────────

/** ชื่อพนักงานที่ออกจอ: บริการใช้อีเมลแทนเมื่อไม่ได้ตั้งชื่อ (หน้าเว็บแสดงแบบนั้น) — ทางแอปไม่ส่งอีเมลออก ให้จอเขียน "พนักงานอีกคน" */
const staffName = (v: unknown): string | null => (typeof v === "string" && v !== "" && !v.includes("@") ? v : null);

/** รหัสรับของเห็นเฉพาะคนที่ส่งมอบได้ — ใครถือรหัส = รับของได้ */
const canSeeCode = (actor: ApiActor): boolean => actor.can("member.loyalty.fulfil");

/** กระเป๋าสิทธิ์เท่าที่แท็บ "กระเป๋าสิทธิ์" บนเว็บวาด (`components/member/MemberWallet.tsx`): ไม่มีโค้ด voucher · รหัสรับของเข้มกว่าเว็บ
 * 🔴 คูปอง: บริการคืนทุกใบที่เปิดอยู่ของร้าน รวมโค้ดเฉพาะคนของลูกค้าคนอื่น ⇒ ที่นี่ส่งเฉพาะคูปองทั่วไป และไม่ส่งโค้ด */
export const walletForApp: Filter = async (data, { actor, params }) => {
  const w = data as Row;
  const anyCoupon = text(rows(w.coupons)[0]?.id);
  const shared = anyCoupon ? await coupon.listSharedCouponsBeside(actor.tenantId, anyCoupon) : [];
  const codes = canSeeCode(actor);
  const minOf = new Map(rows(w.vouchers).length ? (await voucher.listForCustomer(memberScopedCtx(memberCtxOf(actor)), params.id ?? "")).map((v) => [v.id, v.config.minSatang ?? null]) : []);
  return {
    can: { redeem: codes, sellGiftCard: actor.can("member.giftcard.sell") }, // ซ่อนปุ่มในจอเท่านั้น — ประตูของคำสั่งเขียนตรวจเอง
    points: { balance: (w.points as Row).balance, expiringSoon: rows((w.points as Row).expiringSoon).map((e) => pick(e, ["points", "expiresAt"])) },
    vouchers: rows(w.vouchers).map((v) => ({ ...pick(v, ["id", "name", "kind", "value", "expiresAt", "status"]), minSatang: minOf.get(text(v.id)) ?? null })),
    coupons: shared.map((c) => pick(c, ["id", "name", "type", "percent", "valueSatang", "minSpendSatang", "endAt"])),
    giftCards: rows(w.giftCards).map((g) => pick(g, ["id", "numberMasked", "balanceSatang", "expiresAt", "status"])),
    rewardsPending: rows(w.rewardsPending).map((r) => ({ ...pick(r, ["redemptionId", "rewardName", "expiresAt"]), qrCode: codes ? r.qrCode : null })),
    stamps: rows(w.stamps).map((s) => pick(s, ["cardId", "name", "stamps", "slots", "cycle"])),
    tierBenefits: pick(w.tierBenefits, ["tier", "discountPct", "discountMaxSatang", "discountFixedSatang", "pointMultiplier", "priorityBookingDays", "noPointExpiry", "cancelFeeDiscountPct", "freeServices"]),
  };
};

export const rewardsForApp: Filter = (data) => {
  const d = data as Row;
  return { items: rows(d.items).map((r) => pick(r, ["id", "name", "description", "pointsCost", "stampCardId", "stampsCost", "stock", "active", "showToCustomer", "startAt", "endAt", "tierDefIds", "unitIds", "pickupDays"])), total: d.total };
};

/** ค่าตั้งบัตรที่หน้าร้านต้องรู้ — ไม่มีค่าบัญชี/ภาษี · `posReady` = มีสาขาที่คนนี้ดูแลอย่างน้อยหนึ่งสาขาที่ผูกระบบขาย (ไม่มี = รับเงินไม่ได้) */
export const giftSettingsForApp: Filter = async (data, { actor }) => {
  const { items } = await actionUnits(memberCtxOf(actor), memberActorOf(actor));
  const linked = await Promise.all(items.map((u) => getUnitSystems(actor.tenantId, u.id)));
  return {
    ...pick(data, ["enabled", "reloadable", "denominations", "expiryMonths"]),
    posReady: linked.some((s) => !!s.POS),
    can: { sell: actor.can("member.giftcard.sell"), reissuePin: actor.can("member.giftcard.manage") },
  };
};

export const redemptionsForApp: Filter = (data, { actor }) => {
  const d = data as Row;
  const codes = canSeeCode(actor);
  return {
    items: rows(d.items).map((r) => ({ ...pick(r, ["id", "rewardName", "memberName", "status", "unitName", "createdAt", "expiresAt"]), ...(r.fulfilledByName === undefined ? {} : { fulfilledByName: staffName(r.fulfilledByName) }), code: codes ? r.code : null })),
    total: d.total,
  };
};

/** ค้นจากรหัส: ใบของสมาชิกที่มองไม่เห็น = null เท่ากับรหัสที่ไม่มีจริง */
export const lookupForApp: Filter = async (data, { actor }) => {
  const d = data as { redemption: unknown; reward: unknown; member: Row; fulfilledBy?: unknown } | null;
  const id = text(d?.member.customerId);
  if (!d || !(await seesMember(actor, id))) return null;
  const own = await ownMemberIds(memberCtxOf(actor), memberActorOf(actor), [id]);
  return {
    redemption: pick(d.redemption, ["id", "status", "expiresAt", "createdAt", "pointsCost", "stampsCost"]),
    reward: pick(d.reward, ["id", "name", "kind"]),
    member: { ...pick(d.member, ["customerId", "name", "memberCode", "tierName"]), ...(own && !own.has(id) ? { name: maskContactText(text(d.member.name)) } : {}) },
    ...(d.fulfilledBy ? { fulfilledBy: { name: staffName((d.fulfilledBy as Row).name) } } : {}),
  };
};
