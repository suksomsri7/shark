// ops/giftcards.ts — op ของ "บัตรกำนัล" (MEMBER-API §2.12 · M2.10 · พิมพ์เขียว §5.9 · D3)
//
// บัตรกำนัล = **เงินของลูกค้าที่ร้านถือไว้** ไม่ใช่ส่วนลด ⇒ ขายแล้วเป็นหนี้สินของร้าน (เงินรับล่วงหน้า)
// และไม่ให้แต้มตอนขาย (ให้ตอนใช้จ่ายจริง) — กติกาพวกนี้อยู่ในโมดูลบัตรกำนัล ที่นี่แค่เปิดทาง
//
// 🔴 PIN คืน **ครั้งเดียว** ตอนขายสำเร็จ: ระบบไม่เก็บ PIN ดิบไว้ที่ไหนเลย ⇒ ยิงซ้ำด้วย
//    `Idempotency-Key` เดิมได้บัตรใบเดิมแต่ `pin: null` (ประกาศผ่าน `replaySecrets` — ดู `api/op.ts`)
//    ถ้าลูกค้าทำ PIN หาย ไม่มีทางอ่านของเดิมกลับมา — ผู้ดูแลบัตรออก PIN ใหม่ให้ใบเดิม (`giftcards.pin.reissue`)
// 🔴 ทางเข้าแอป (native M5b): เลขเต็มส่งในช่อง `cardNumber` ซึ่งไม่ถูกเก็บในแถวกันซ้ำเหมือน `pin` — ตอบซ้ำเหลือ `giftCardId` + เลขปิดบัง
//    (คีย์ API ใช้ช่อง `number` ตามสัญญาเดิม — ห้ามเปลี่ยน)
// 🔴 `giftcards.balance` เปิดให้คีย์ระดับอ่านใช้ได้ (ต้องรู้หมายเลขเต็มอยู่แล้วถึงจะถามได้) แต่การ
//    **ตัดยอด** ต้องมี PIN เสมอ — ยอดคงเหลือไม่ใช่ความลับ ความลับคือสิทธิ์ใช้เงินในบัตร

import { z } from "zod";
import { LEGAL_WARNING_CODES } from "@/lib/core/settings/legal/warnings";
import * as giftcard from "@/lib/modules/giftcard";
import { isAgentActor, type ApiActor } from "@/lib/api/actor";
import { ApiError, nothingWritten } from "@/lib/api/respond";
import { memberActorOf } from "../actor";
import { assertGiftReload, assertGiftSale, assertKnownCard, countCardLookup, giftKeys } from "../app-loyalty";
import { releaseUnbooked, retrySafe } from "../http-errors";
import { giftCardCtx, loyaltyCtx } from "../loyalty";
import { defineMemberOp, type ApiOp } from "../op";
import { jsonSafe } from "../serialize";

const numberOf = (v: string | undefined): string => (v ?? "").trim();

// เงินจริงเท่านั้น — มัดจำ/ลงห้องพักบริการไม่รับ (giftcard/service.ts `GIFT_CARD_SALE_PAY_TYPES`)
const PAY_TYPES = ["CASH", "TRANSFER", "PROMPTPAY"] as const;

const ONCE = ["pin", "cardNumber"] as const;
const isApp = (actor: ApiActor): boolean => actor.via === "app";
/** ด่านก่อนทำงานของทางที่ไม่ใช่แอป (ทางแอปตรวจใน guard ก่อนแถวกันซ้ำแล้ว) — ปฏิเสธที่นี่ = ยังไม่มีอะไรถูกบันทึก */
const unlessApp = async (actor: ApiActor, check: () => Promise<void>): Promise<void> => {
  if (!isApp(actor)) await check().catch((e) => { throw nothingWritten(e as Error); });
};

const payMethods = z
  .array(z.object({ type: z.enum(PAY_TYPES), amountSatang: z.coerce.number().int().min(1) }).strict())
  .min(1)
  .max(5)
  .describe("How the buyer paid. The total must match the value of the card.");

const list = defineMemberOp({
  id: "giftcards.list",
  method: "GET",
  path: "/giftcards",
  kind: "read",
  rate: "report",
  action: "member.giftcard.manage",
  summary:
    "Gift cards of this shop with the money numbers that matter: sold this month, still outstanding (the shop's liability) and spent this month. An API key gets the full card number in `number` next to `numberMasked`; an AI caller gets both masked, and `q` then matches a card only when the number is complete and each search with a complete number counts as a card lookup (same caps as `giftcards.balance`, 429 above them) - work with the `id` instead.",
  label: "รายการบัตรกำนัล",
  input: z
    .object({
      status: z.enum(["ACTIVE", "DEPLETED", "EXPIRED", "SUSPENDED"]).optional(),
      q: z.string().trim().max(60).optional().describe("Match on card number. AI callers see masked numbers: only a complete number matches, refer to a card by its id."),
      take: z.coerce.number().int().min(1).max(500).optional(),
    })
    .strict(),
  test: "M2.10-S1.1",
  async handler({ actor, input }) {
    if (isAgentActor(actor) && /^(?:GC-)?\d{8}$/i.test(input.q ?? "")) await countCardLookup(actor); // เลขครบก็ยังไล่ลองได้ ⇒ นับถังเดียวกับการเช็คยอด · ชื่อ/เลขไม่ครบไม่ตรงใบใดอยู่แล้ว (`numberExact`)
    const b = await loyaltyCtx(actor);
    const res = await giftcard.list(giftCardCtx(b), {
      viewer: memberActorOf(actor),
      ...(isAgentActor(actor) ? { numberExact: true } : {}),
      ...(input.status ? { status: input.status } : {}),
      ...(input.q ? { q: input.q } : {}),
      ...(input.take ? { take: input.take } : {}),
    });
    return jsonSafe(res);
  },
});

const sell = defineMemberOp({
  id: "giftcards.sell",
  method: "POST",
  path: "/giftcards",
  kind: "write",
  action: "member.giftcard.sell",
  replaySecrets: ONCE,
  summary:
    "Sell a gift card. Money is taken through POS, so the branch and the payment methods are required. The PIN is returned once and only once - store it or hand it to the buyer immediately.",
  label: "ขายบัตรกำนัล",
  tool: {
    name: "member_giftcards_sell",
    hint: "Use this when somebody wants to buy a gift card. It always needs a human to confirm, because it takes money.",
  },
  input: z
    .object({
      satang: z.coerce.number().int().min(1).describe("Value of the card in satang."),
      buyerCustomerId: z.string().trim().max(40).nullish().describe("The member who paid, when they are one."),
      recipient: z
        .union([
          z.object({ customerId: z.string().trim().min(1).max(40) }).strict(),
          z.object({ contact: z.object({ name: z.string().trim().max(80).nullish(), phone: z.string().trim().max(30).nullish() }).strict() }).strict(),
          z.object({ print: z.literal(true) }).strict(),
        ])
        .describe("Who gets the card: an existing member, a name and phone, or a printed card handed over at the counter."),
      message: z.string().trim().max(300).nullish(),
      expiresAt: z.coerce.date().nullish().describe("Leave out to use the shop's gift card settings."),
      payMethods,
      unitId: z.string().trim().min(1).max(40),
    })
    .strict(),
  test: "M2.10-S2.4",
  async handler({ actor, input, idempotencyKey }) {
    // คีย์ API และคนที่กดยืนยันข้อเสนอ: ผู้ซื้อ/ผู้รับต้องมองเห็นได้ และสาขาต้องเป็นของตน — เท่ากับทางแอป (ซึ่งตรวจก่อนแถวกันซ้ำแล้ว)
    await unlessApp(actor, () => assertGiftSale(actor, input));
    const res = await retrySafe(actor, async () =>
      giftcard.sell(giftCardCtx(await loyaltyCtx(actor, input.unitId)), memberActorOf(actor), {
        satang: input.satang,
        ...(input.buyerCustomerId === undefined ? {} : { buyerCustomerId: input.buyerCustomerId }),
        recipient: input.recipient,
        ...(input.message === undefined ? {} : { message: input.message }),
        ...(input.expiresAt === undefined ? {} : { expiresAt: input.expiresAt }),
        payMethods: input.payMethods,
        unitId: input.unitId,
        idempotencyKey: giftKeys.sell(idempotencyKey ?? `${input.unitId}:${Date.now()}`),
      }),
    );
    if (!isApp(actor)) return jsonSafe(res);
    return jsonSafe({ giftCardId: res.giftCardId, cardNumber: res.number, numberMasked: giftcard.maskNumber(res.number), pin: res.pin, expiresAt: res.expiresAt });
  },
});

const balance = defineMemberOp({
  id: "giftcards.balance",
  method: "GET",
  path: "/giftcards/{number}/balance",
  kind: "read",
  action: "member.customer.read",
  summary:
    "What is left on a card, when it expires, whether it is usable and whether it can be topped up. No PIN needed, and the answer never says whose card it is. A number that is not a card of this member system answers `null`. Lookups are capped (30 a minute and 500 a day per caller, 3000 a day per shop; 429 above that) because the answer reveals whether a number exists.",
  label: "ยอดคงเหลือในบัตรกำนัล",
  tool: { name: "member_giftcard_balance", hint: "Use this when a customer reads out their gift card number and asks how much is left." },
  test: "M2.10-S5.3",
  async handler({ actor, params }) {
    if (!isApp(actor)) await countCardLookup(actor); // ทางแอปนับใน guard แล้ว
    return jsonSafe(await giftcard.staffBalance(giftCardCtx(await loyaltyCtx(actor)), numberOf(params.number)));
  },
});

const use = defineMemberOp({
  id: "giftcards.use",
  method: "POST",
  path: "/giftcards/{number}/use",
  kind: "write",
  action: "member.giftcard.sell",
  summary: "Charge a sale to a gift card. The PIN is required and too many wrong tries lock the card for a while. What is booked depends on the card's type, fixed when it was sold (`vatTiming`): a money-value card (MONEY_VALUE) is booked with output VAT at use when the shop's book is VAT registered, but no tax invoice is issued by this call - the calling system must issue the tax invoice for the sale itself; a specified-service card (SPECIFIED_SERVICE) already carried output VAT and its tax invoice when it was sold, so the use books no VAT and needs no second tax invoice. A specified-service card sold while the book was not VAT registered and used after it registered is refused (409) until the owner chooses, per card, whether its use carries VAT (`giftcards.preRegVat`): CHARGE books it like a money-value card, NO_VAT books the full amount as revenue without output VAT. For a sale made in SHARK POS, pay with the gift card as a tender at the register instead. Each call counts as a card lookup (same caps as `giftcards.balance`, 429 above them) and a number that is not a card of this member system answers 404.",
  label: "ตัดยอดจากบัตรกำนัล",
  input: z
    .object({
      pin: z.string().trim().min(1).max(10),
      satang: z.coerce.number().int().min(1),
      saleId: z.string().trim().min(1).max(40).describe("The POS sale being paid."),
    })
    .strict(),
  test: "M2.10-S1.1",
  async handler({ actor, params, input, idempotencyKey }) {
    const number = numberOf(params.number);
    await unlessApp(actor, () => assertKnownCard(actor, number));
    const b = await loyaltyCtx(actor);
    return jsonSafe(
      await releaseUnbooked(() => giftcard.use(giftCardCtx(b), {
        number,
        pin: input.pin,
        satang: input.satang,
        saleId: input.saleId,
        idempotencyKey: `api.giftcards.use:${idempotencyKey ?? `${number}:${input.saleId}`}`,
      })),
    );
  },
});

const reload = defineMemberOp({
  id: "giftcards.reload",
  method: "POST",
  path: "/giftcards/{number}/reload",
  kind: "write",
  action: "member.giftcard.sell",
  summary: "Top a card up with more money, taken through POS like a sale. Only works when the shop allows reloading, and only for money-value cards: a specified-service card (`vatTiming` SPECIFIED_SERVICE) cannot be topped up - sell a new card instead. The branch must be one the caller works in. Each call counts as a card lookup (same caps as `giftcards.balance`, 429 above them) and a number that is not a card of this member system answers 404.",
  label: "เติมเงินบัตรกำนัล",
  input: z.object({ satang: z.coerce.number().int().min(1), payMethods, unitId: z.string().trim().min(1).max(40) }).strict(),
  test: "M2.10-S1.1",
  async handler({ actor, params, input, idempotencyKey }) {
    const number = numberOf(params.number);
    await unlessApp(actor, () => assertGiftReload(actor, number, input.unitId));
    const res = await retrySafe(actor, async () =>
      giftcard.reload(giftCardCtx(await loyaltyCtx(actor, input.unitId)), memberActorOf(actor), {
        number,
        satang: input.satang,
        payMethods: input.payMethods,
        unitId: input.unitId,
        ...(isApp(actor) ? { refuseLapsed: true } : {}),
        idempotencyKey: giftKeys.reload(idempotencyKey ?? `${number}:${Date.now()}`),
      }),
    );
    return jsonSafe(isApp(actor) ? { balanceAfter: res.balanceAfter } : res);
  },
});

const transfer = defineMemberOp({
  id: "giftcards.transfer",
  method: "POST",
  path: "/giftcards/{number}/transfer",
  kind: "write",
  action: "member.giftcard.sell",
  summary: "Move a card to another member. The PIN proves the caller is holding the card, so only somebody who really has it can give it away.",
  label: "โอนบัตรกำนัลให้สมาชิกอีกคน",
  input: z.object({ pin: z.string().trim().min(1).max(10), toCustomerId: z.string().trim().min(1).max(40) }).strict(),
  test: "M2.10-S1.1",
  async handler({ actor, params, input }) {
    const b = await loyaltyCtx(actor);
    return jsonSafe(
      await giftcard.transfer(giftCardCtx(b), memberActorOf(actor), {
        number: numberOf(params.number),
        pin: input.pin,
        toCustomerId: input.toCustomerId,
      }),
    );
  },
});

const suspend = defineMemberOp({
  id: "giftcards.suspend",
  method: "POST",
  path: "/giftcards/{number}/suspend",
  kind: "write",
  action: "member.giftcard.manage",
  summary: "Freeze a card that was lost or looks stolen, or unfreeze one with `suspended: false`. The money stays on the card either way.",
  label: "ระงับ/ปลดระงับบัตรกำนัล",
  input: z
    .object({
      suspended: z.boolean().optional().describe("False lifts the freeze. Default true."),
      reason: z.string().trim().max(300).nullish(),
    })
    .strict(),
  test: "M2.10-S1.1",
  async handler({ actor, params, input }) {
    const b = await loyaltyCtx(actor);
    const number = numberOf(params.number);
    const gctx = giftCardCtx(b);
    const who = memberActorOf(actor);
    if (input.suspended === false) return jsonSafe(await giftcard.unsuspend(gctx, who, { number }));
    return jsonSafe(await giftcard.suspend(gctx, who, { number, ...(input.reason === undefined ? {} : { reason: input.reason }) }));
  },
});

// native M5b ▸ ชั้น 4: ให้สิทธิ์ใช้เงินในบัตรแก่คนที่ถือ PIN ใหม่ และตัดสิทธิ์ของ PIN เดิมทันที ◂
const pinReissue = defineMemberOp({
  id: "giftcards.pin.reissue",
  method: "POST",
  path: "/giftcards/{number}/pin/reissue",
  kind: "danger",
  action: "member.giftcard.manage",
  replaySecrets: ONCE,
  summary:
    "Issue a new PIN for an existing gift card, for when the buyer never received it or lost it. `{number}` is the card number or its `giftCardId`. The old PIN stops working immediately, a lock caused by wrong PINs is lifted, and the balance does not change. The new PIN and the full card number (`cardNumber`) are returned once: a replay with the same Idempotency-Key answers `null` for both, so send a new request to issue another PIN. Refused for a frozen or expired card. Send `confirm: true` and a `reason`; who asked and why is kept in the audit log. Only a person signed in to the app can do this: an API key gets 403 `human_confirmation_required`.",
  label: "ออก PIN ใหม่ของบัตรกำนัล",
  input: z.object({ reason: z.string().trim().min(5).max(300).describe("Why a new PIN is needed. Kept in the audit log.") }).strict(),
  test: "M5.2-S10",
  // แถว audit ที่ชี้บัตร (ใคร เหตุผล ช่องทาง) เขียนในธุรกรรมเดียวกับ PIN ที่บริการ — แถวกลางของ op เป็นส่วนเสริม
  async handler({ actor, params, input, requestId, idempotencyKey }) {
    // ชั้น 4 ต้องมีคนยืนยันบนจอ และคำตอบมี PIN ใช้เงินได้ทันที ⇒ คีย์ API เรียกตรงไม่ได้
    if (actor.kind === "apikey") throw nothingWritten(new ApiError(403, "human_confirmation_required", "ออก PIN ใหม่ต้องให้คนที่ดูแลบัตรทำในแอป — คีย์ API ทำแทนไม่ได้", "A new PIN can only be issued by a person in the app, not with an API key."));
    const res = await retrySafe(actor, async () => {
      const gctx = giftCardCtx(await loyaltyCtx(actor));
      const card = await giftcard.staffCard(gctx, numberOf(params.number));
      if (!card) throw new giftcard.GiftCardNotFoundError();
      return giftcard.reissuePin(gctx, memberActorOf(actor), {
        giftCardId: card.id,
        idempotencyKey: giftKeys.pin(idempotencyKey ?? `${card.id}:${Date.now()}`),
        reason: input.reason,
        audit: { opId: "giftcards.pin.reissue", requestId, ...(actor.via ? { via: actor.via } : {}) },
      });
    });
    return { giftCardId: res.giftCardId, cardNumber: res.number, numberMasked: giftcard.maskNumber(res.number), pin: res.pin };
  },
});

// native M5b ▸ ชั้น 1: รับเงินแล้วแต่ยังไม่ลงบัญชี — งานรายวันลงให้เอง · ที่ต้องมีคนแก้/ตัดสิน ให้ร้านและ AI ภายนอกเห็นเหตุผล ◂
const postingsPending = defineMemberOp({
  id: "giftcards.postings.pending",
  method: "GET",
  path: "/giftcards/postings/pending",
  kind: "read",
  rate: "report",
  action: "member.giftcard.manage",
  summary:
    "Gift card sales and top-ups whose money was taken but which are not in the accounting book yet, oldest first (up to 200; `total` counts them all). `reason` says why: `not_tried`, `temporary` and `waiting_sale` are retried by the daily job; `period_closed`, `legal_ack`, `book_unlinked` and `rejected` need a person to fix the cause (the job keeps retrying, at most 7 days apart); `needs_decision` is never posted on its own, because the shop may already have booked it by hand, there is no proof it was meant to be booked, or its point of sale was linked to another book after the money was taken (`message` says so); `sale_excluded` is a top-up of a card whose sale was marked as not to be posted. `needsAction: true` means a person has to act. Answer a row with `giftcards.postings.post` or `giftcards.postings.dismiss`. `status=dismissed` lists the rows marked as not to be posted, with the reason given in `message`. Cards sold while posting to the book was off, or before the point of sale was linked to a book, are not listed: they are never posted.",
  label: "รายการบัตรที่ยังไม่ลงบัญชี",
  input: z.object({ status: z.enum(["open", "dismissed"]).optional().describe("Default `open`.") }).strict(),
  test: "M5.2-S7",
  async handler({ actor, input }) {
    return jsonSafe(await giftcard.listUnposted(giftCardCtx(await loyaltyCtx(actor)), memberActorOf(actor), { dismissed: input.status === "dismissed" }));
  },
});

/** ข้อมูลประกอบ audit ของคำสั่งต่อรายการค้าง (แถวผูกกับบัตร เขียนในธุรกรรมเดียวกับการเปลี่ยน) */
const postingAudit = (opId: string, actor: ApiActor, requestId: string) => ({ opId, requestId, ...(actor.via ? { via: actor.via } : {}), ...(actor.keyId ? { keyId: actor.keyId } : {}) });

// ชั้น 3: ลงรายการบัญชีจริงหนึ่งใบ (แก้ได้ที่สมุดบัญชีเท่านั้น)
const postingsPost = defineMemberOp({
  id: "giftcards.postings.post",
  method: "POST",
  path: "/giftcards/postings/{id}/post",
  kind: "write",
  action: "member.giftcard.manage",
  summary:
    "Post one row of `giftcards.postings.pending` to the accounting book now, dated the day the money was taken. Check first that the shop has not booked it by hand. It goes to the book the point of sale is linked to now. Answers `posted: true` when it is in the book (also when it already was - it is never posted twice), or `posted: false` with `reason` and `message` when the book refuses it for now; the daily job then keeps trying, so do not send it again. A top-up can only be posted after the sale of its card (409 until then), and a row marked as not to be posted must be restored first (409).",
  label: "ลงบัญชีรายการบัตรที่ค้าง",
  test: "M5.2-S7",
  async handler({ actor, params, requestId }) {
    return retrySafe(actor, async () =>
      jsonSafe(await giftcard.postNow(giftCardCtx(await loyaltyCtx(actor)), memberActorOf(actor), { id: numberOf(params.id), audit: postingAudit("giftcards.postings.post", actor, requestId) })),
    );
  },
});

// ชั้น 3: ระบบจะไม่ลงรายการนี้อีกเลย · คำสั่งคู่ = restore
const postingsDismiss = defineMemberOp({
  id: "giftcards.postings.dismiss",
  method: "POST",
  path: "/giftcards/postings/{id}/dismiss",
  kind: "write",
  action: "member.giftcard.manage",
  summary:
    "Mark one row of `giftcards.postings.pending` as already booked by hand, or not to be booked: the daily job and every other path then skip it. A reason is required and kept in the audit log (for example the voucher number). When the row is the sale of a card, the system also stops posting that card's top-ups, its expiry and use through `giftcards.use` or `wallet.apply`: the accountant books those by hand. It does NOT stop a SHARK POS bill paid with the card: that bill is still booked as usual and takes the amount off prepaid gift cards (Dr 2110), so nothing is booked by hand for it, and the liability of the sale (Cr 2110) must really be in the book or 2110 goes negative. Undo with `giftcards.postings.restore`. Refused (409) when the row is already in the book, or when it is the sale of a specified-service card that carried VAT: without that sale in the book, VAT would be charged again when the card is used. The shop owner gets an in-app notice.",
  label: "ทำเครื่องหมายว่าลงบัญชีเองแล้ว/ไม่ต้องลง",
  input: z.object({ reason: z.string().trim().min(5).max(300).describe("Why the system must not post it. Kept in the audit log.") }).strict(),
  test: "M5.2-S7",
  async handler({ actor, params, input, requestId }) {
    return retrySafe(actor, async () =>
      jsonSafe(await giftcard.dismissPosting(giftCardCtx(await loyaltyCtx(actor)), memberActorOf(actor), { id: numberOf(params.id), reason: input.reason, audit: postingAudit("giftcards.postings.dismiss", actor, requestId) })),
    );
  },
});

const postingsRestore = defineMemberOp({
  id: "giftcards.postings.restore",
  method: "POST",
  path: "/giftcards/postings/{id}/restore",
  kind: "write",
  action: "member.giftcard.manage",
  summary: "Undo `giftcards.postings.dismiss`: the row goes back to what it was before - retried by the daily job, or waiting for a decision when it is an older row.",
  label: "ย้อนเครื่องหมายไม่ต้องลงบัญชี",
  test: "M5.2-S7",
  async handler({ actor, params, requestId }) {
    return retrySafe(actor, async () =>
      jsonSafe(await giftcard.restorePosting(giftCardCtx(await loyaltyCtx(actor)), memberActorOf(actor), { id: numberOf(params.id), audit: postingAudit("giftcards.postings.restore", actor, requestId) })),
    );
  },
});

const settingsGet = defineMemberOp({
  id: "giftcards.settings.get",
  method: "GET",
  path: "/giftcards/settings",
  kind: "read",
  action: "member.giftcard.manage",
  summary: "Gift card settings: whether they are sold at all, how long they last, the preset values, whether sales are posted to the accounting book, and the type of card sold for VAT (`vatTiming`).",
  label: "การตั้งค่าบัตรกำนัล",
  test: "M2.10-S1.1",
  async handler({ actor }) {
    const b = await loyaltyCtx(actor);
    return jsonSafe(await giftcard.getSettings(giftCardCtx(b)));
  },
});

const settingsSet = defineMemberOp({
  id: "giftcards.settings.set",
  method: "PUT",
  path: "/giftcards/settings",
  kind: "write",
  action: "member.giftcard.manage",
  summary: "Change gift card settings. Send only what you want to move. Cards already sold keep the expiry they were sold with.",
  label: "บันทึกการตั้งค่าบัตรกำนัล",
  // TAXOPT2 งาน 4 ▸ ผู้ช่วย/MCP: ข้อเสนอให้คนยืนยัน (การ์ดบอกชนิดบัตร ก่อน → หลัง) ◂
  tool: {
    name: "member_giftcards_settings_set",
    hint: "Use when the owner asks to change gift card settings, e.g. the type of card sold for VAT (vatTiming). Read the current settings first and say what changes. Always confirmed by a human.",
  },
  input: z
    .object({
      enabled: z.boolean().optional(),
      accountingLink: z.boolean().optional().describe("Post sales as deferred revenue and recognise it when the card is spent."),
      expiryMonths: z.coerce.number().int().min(1).max(120).optional(),
      denominations: z.array(z.coerce.number().int().min(1)).max(20).optional().describe("Preset values in satang."),
      transferable: z.boolean().optional(),
      reloadable: z.boolean().optional(),
      vatTiming: z
        .enum(["MONEY_VALUE", "SPECIFIED_SERVICE"])
        .optional()
        .describe("Type of card the shop sells, for VAT. MONEY_VALUE (default): a stored-money card, VAT when it is spent. SPECIFIED_SERVICE: a voucher for a stated service of this shop, VAT and tax invoice when it is sold, none when it is used. Applies to cards sold afterwards; cards already sold keep their type. SPECIFIED_SERVICE requires accountingLink to be on (the VAT is booked when the card is sold), so choosing it with the link off, or turning the link off while it is chosen, is refused."),
      acknowledge: z
        .array(z.enum(LEGAL_WARNING_CODES))
        .max(20)
        .optional()
        .describe("Legal warning codes the user has read and accepted (from a 409 legal_ack_required). An expiry shorter than the system default of 12 months needs GIFTCARD_EXPIRY_BELOW_DEFAULT."),
    })
    .strict(),
  test: "M2.10-S1.1",
  async handler({ actor, input }) {
    const b = await loyaltyCtx(actor);
    const { acknowledge, ...patch } = input;
    return jsonSafe(await giftcard.setSettings(giftCardCtx(b), memberActorOf(actor), patch, { ack: acknowledge ?? [] }));
  },
});

// TAXOPT2 งาน 4 ▸ การเลือกการคิด VAT ของบัตรแลกบริการที่ขายก่อนจด VAT (ตัวเดียวกับหน้ารายการบัตร) ◂
const preRegVat = defineMemberOp({
  id: "giftcards.preRegVat",
  method: "POST",
  path: "/giftcards/pre-registration-vat",
  kind: "write",
  action: "member.giftcard.manage",
  summary:
    "Choose, for a specified-service card sold while the shop's book was not VAT registered, whether its use now carries VAT: CHARGE (VAT at use, like a money-value card) or NO_VAT (the service was fully paid before registration; the full amount is revenue without output VAT and the card's share is left out of the bill's tax invoice). Until chosen, such a card cannot be used at a VAT-registered point of sale. Send `number` for one card or `allUndecided: true` for every card still waiting. A reason of at least 5 characters is required and kept in the audit log under the person behind the key or the person who confirmed. A choice can be changed only while the card has not been used at a VAT-registered point of sale under it. NO_VAT is accepted only for a card whose sale was posted, at the time of sale, to a linked book that was not VAT registered (otherwise only CHARGE; with `allUndecided` such cards are skipped), and a NO_VAT card can then only be used at points of sale of the book that sold it. The answer gives `total` (cards matched on the server), `decided` and `skipped`. Not confirmed by a Revenue Department ruling - check with the shop's accountant.",
  label: "เลือกการคิด VAT ของบัตรแลกบริการที่ขายก่อนจด VAT",
  tool: {
    name: "member_giftcards_prereg_vat",
    hint: "Use when the owner says whether a service gift card sold before VAT registration should carry VAT when used. Always confirmed by a human; say the rule is unconfirmed and should be checked with the accountant.",
  },
  input: z
    .object({
      number: z.string().trim().min(1).max(40).optional().describe("Card number (GC-… or the digits). Leave out with allUndecided."),
      allUndecided: z.boolean().optional().describe("True = every such card of this shop that has no choice yet."),
      decision: z.enum(["CHARGE", "NO_VAT"]),
      reason: z.string().trim().min(5).max(500).describe("Why. At least 5 characters. Kept in the audit log."),
    })
    .strict(),
  test: "M2.6-S20.1", // TAXOPT2 REVIEW-FIX N10 ▸ test id ของตัวเอง (รูป M<x>.<y>-S… ตามกติกาทะเบียนสมาชิก M1.11-S1.1/M2.10-S1.1 · ข้อสอบ: scripts/qc-account-api-taxopt2.mts ข้อ M2.6-S20.1 + TAXOPT2-M4 M5 M7–M9 · ทางเข้า scripts/qc-member-taxopt2.mts) — เดิมยืม M2.10-S1.1 ◂
  async handler({ actor, input }) {
    if (!!input.number === (input.allUndecided === true)) throw new giftcard.GiftCardInputError("ส่ง number ของบัตรหนึ่งใบ หรือ allUndecided: true อย่างใดอย่างหนึ่ง");
    const b = await loyaltyCtx(actor);
    return jsonSafe(
      await giftcard.decidePreRegUseVat(giftCardCtx(b), memberActorOf(actor), {
        ...(input.number ? { number: input.number } : {}),
        allUndecided: input.allUndecided === true,
        decision: input.decision,
        reason: input.reason,
      }),
    );
  },
});

export const GIFTCARDS_OPS: ApiOp[] = [list, sell, balance, use, reload, transfer, suspend, pinReissue, postingsPending, postingsPost, postingsDismiss, postingsRestore, settingsGet, settingsSet, preRegVat];
