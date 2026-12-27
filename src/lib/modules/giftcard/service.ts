// service.ts — บัตรกำนัล (Gift Card) · M2.6
// สัญญา: ledger/MEMBER-RUN.md §2 M2.6 · พิมพ์เขียว docs/modules/06-member-v2.md §4.2 §4.3 §5.7 §9.1 §9.4 §11.6
//
// ── หลักคิดของโมดูลนี้ ────────────────────────────────────────────────────────────────
// 1) **ขายบัตรกำนัลไม่ใช่รายได้** — เป็นเงินรับล่วงหน้า (หนี้สิน 2110) จนกว่าลูกค้าจะเอาบัตรมาใช้
//    ⇒ บิล POS ของการขายบัตรถูก "ปักธง" ด้วย `PosSale.giftCardId` แล้ว consumer `pos.sale.paid`
//      จะข้ามบิลนั้นทั้งใบ (ไม่ลงบัญชีขาย · ไม่ให้แต้ม) — โมดูลนี้ลงบัญชีเองผ่าน facade บัญชี
// 2) **สวิตช์ผูกบัญชี (D3) มีผลไปข้างหน้าเท่านั้น** (§11.6) — บัตรที่ขายตอนสวิตช์ปิดจะไม่มี
//    `accountingDocId` ตลอดไป ⇒ ตอนใช้/หมดอายุก็ไม่ลงบัญชี (ไม่งั้นงบจะมีขา Cr 2110 ที่ไม่เคยมีขา Dr)
// 3) **PIN ไม่เคยถูกเก็บดิบ** — เก็บ sha256(`<number>:<pin>`) · ผิด 5 ครั้งระงับ 15 นาที (§11.6)
//    การนับครั้งที่ผิดเขียน **นอก transaction ของรายการ** โดยตั้งใจ: ถ้าเขียนใน tx เดียวกัน การ throw
//    จะ rollback ตัวนับทิ้ง ⇒ เดา PIN ได้ไม่จำกัดครั้ง (ด่านที่ดูเหมือนมีแต่ไม่ทำงาน)
// 4) เงินทุกช่อง = **สตางค์ (Int)** · ทุกทางเข้ามี idempotencyKey (ยิงซ้ำ/retry ไม่เบิ้ล)
//
// 🔴 import ข้ามโมดูลผ่าน **facade เท่านั้น** (fitness F2): `@/lib/modules/pos` · `@/lib/modules/account`
//    · `@/lib/modules/member` — ห้ามล้วง service/gl ของโมดูลอื่นตรง ๆ

import { Prisma } from "@prisma/client";
import type { PosPayType, GiftCard as GiftCardRow, GiftCardStatus, GiftCardKind, GiftCardVatTiming, GiftCardPreRegUseVat } from "@prisma/client";
import { mulDivHalfUpInt, prepaidVatLeft, prepaidVatOnRestore, prepaidVatOnUse } from "@/lib/money/prepaid-vat"; // TAXOPT F1 ◂
import { randomCode, safeEqualHex, sha256 } from "@/lib/core/hash";
import { emitOutbox } from "@/lib/core/outbox";
import { logOps } from "@/lib/core/ops"; // audit 1214 R2 กลาง 19 ◂
import { writeAudit } from "@/lib/core/audit"; // TAXOPT-REVIEW ข้อ 6 ◂
import { callerTx } from "@/lib/core/caller-tx"; // HF-TX ▸ createSale ในธุรกรรมของเรา (ซ่อน $transaction · ไม่มี savepoint ซ้อน) ◂
import * as account from "@/lib/modules/account";
import * as pos from "@/lib/modules/pos";
import { coversUnit, hasMemberPerm, isUnitScoped, memberRefs, namesForViewer, type MemberActor } from "@/lib/modules/member";
import { prisma } from "./db";
import { NO_INVOICE_MESSAGE, OLD_BOOK_MESSAGE, clearNote, isUniqueViolation, lockCard, noteFailure, noteOf, openNote, tellOwners, type PostReason } from "./posting-notes"; // native M5b ◂
import { saleUnbookedMessage, useUnpostedMessage } from "./unbooked"; // native M5b รอบแก้ที่เจ็ด ◂
import { pendingReloads, pendingSales, postAutoSince, receiptEntry, receiptEntryId, salePostingOf } from "./pending"; // native M5b ◂
import { recordLegalAckInTx } from "@/lib/core/legal-ack";
import { LegalAckRequiredError, legalWarning, unacknowledged } from "@/lib/core/settings/legal/warnings";
import {
  GiftCardForbiddenError,
  GiftCardInputError,
  GiftCardNotFoundError,
  GiftCardStateError,
  GiftCardUnbookedError,
  GiftCardTenderError, // POS P2.9 ◂
} from "./errors";

type Tx = Prisma.TransactionClient;
type Db = Tx | typeof prisma;

/** ctx ของโมดูล — `posSystemId` = ระบบ POS ที่รับเงิน (ไม่มี = ขาย/เติมเงินไม่ได้ แต่ยังดูยอด/ใช้บัตรได้) */
export type GiftCardCtx = {
  tenantId: string;
  systemId: string; // AppSystem.id ของระบบสมาชิก
  posSystemId?: string | null;
  actorUserId?: string | null;
};

// ───────────────────────── ค่าคงที่ของกติกา (§11.6) ─────────────────────────

/**
 * อายุบัตรค่าเริ่มต้นของระบบ (เดือน) — T0.4: เดิมเขียนว่า "ขั้นต่ำตามกฎหมาย" แล้วบล็อก แต่ skill ไม่พบกฎหมายกำหนดขั้นต่ำ
 *   (consumer §4: บัตรกำนัลไม่อยู่ในธุรกิจควบคุมสัญญา สคบ. — อายุบัตร = ค่าตั้งของร้าน ใต้ พ.ร.บ.ข้อสัญญาที่ไม่เป็นธรรม ม.4)
 *   ⇒ ร้านตั้งสั้นกว่านี้ได้หลังกดยืนยันคำเตือน `GIFTCARD_EXPIRY_BELOW_DEFAULT` (บันทึกผู้ยืนยันใน AuditLog)
 */
export const GIFTCARD_DEFAULT_EXPIRY_MONTHS = 12;
/** @deprecated ชื่อเดิม (ไม่ใช่ขั้นต่ำตามกฎหมาย) — ใช้ GIFTCARD_DEFAULT_EXPIRY_MONTHS */
export const GIFTCARD_MIN_EXPIRY_MONTHS = GIFTCARD_DEFAULT_EXPIRY_MONTHS;
/** ใส่ PIN ผิดกี่ครั้งจึงระงับ */
export const GIFTCARD_PIN_MAX_FAIL = 5;
/** ระงับนานกี่นาทีเมื่อ PIN ผิดครบ */
export const GIFTCARD_PIN_LOCK_MINUTES = 15;

const DIGITS = "0123456789";

export const GIFTCARD_SETTINGS_DEFAULT = Object.freeze({
  enabled: false,
  accountingLink: false,
  expiryMonths: 24,
  denominations: [100_000, 200_000, 500_000] as number[],
  transferable: true,
  reloadable: true,
  vatTiming: "MONEY_VALUE" as GiftCardVatTiming, // TAXOPT F1 ◂
});

export type GiftCardSettingsDto = {
  enabled: boolean;
  accountingLink: boolean;
  expiryMonths: number;
  denominations: number[];
  transferable: boolean;
  reloadable: boolean;
  /** TAXOPT F1 ▸ ชนิดบัตรที่ร้านขาย (จุดเกิดภาษีขาย) — มีผลกับบัตรที่ขายหลังบันทึกเท่านั้น ◂ */
  vatTiming: GiftCardVatTiming;
};

// ───────────────────────── TAXOPT F1 ▸ ภาษีขายของบัตรแลกบริการที่ระบุ ─────────────────────────
// SPECIFIED_SERVICE: VAT + ใบกำกับตอนขาย (CVI §8 [V]) · ตอนใช้ไม่มี VAT/ใบกำกับซ้ำ — แต่ละรายการ USE เก็บ "ส่วนภาษีที่ปล่อย" (vatSatang)
//   ⇒ บัญชีตอนใช้ลด 2110 / รับรู้รายได้ ด้วยยอดสุทธิภาษี · MONEY_VALUE = 0 ทุกช่อง (ทางเดิมทุกไบต์)
export const GIFTCARD_VAT_TIMINGS: readonly GiftCardVatTiming[] = ["MONEY_VALUE", "SPECIFIED_SERVICE"];
export const SPECIFIED_SERVICE_NEEDS_LINK_MSG = "บัตรแลกบริการที่ระบุต้องเปิด \"ลงบัญชีการขายบัตร\" — ภาษีขายของบัตรชนิดนี้ออกตอนขายและต้องเข้าสมุดบัญชีทันที · เปิดสวิตช์ลงบัญชีก่อน หรือเลือกบัตรมูลค่าเงิน"; // TAXOPT-REVIEW ข้อ 1 ◂
export const SPECIFIED_SERVICE_RELOAD_MSG = "บัตรแลกบริการที่ระบุเติมเงินไม่ได้ — ภาษีขายออกไปแล้วตอนขายบัตร ขายบัตรใบใหม่แทน";
/** ภาษีที่ปล่อยไปแล้วสุทธิของบัตร (Σ USE − Σ REFUND ของ vatSatang) */
async function releasedVatOf(db: Db, giftCardId: string): Promise<number> {
  const g = await db.giftCardTxn.groupBy({ by: ["type"], where: { giftCardId, type: { in: ["USE", "REFUND"] } }, _sum: { vatSatang: true } });
  let n = 0;
  for (const x of g) n += (x.type === "USE" ? 1 : -1) * (x._sum.vatSatang ?? 0);
  return n;
}
// TAXOPT-REVIEW ข้อ 1+2 ▸ ตัวตัดสินเดียว "บัตรนี้พาภาษีขายที่ออกและลงสมุดแล้วตอนขาย" = SPECIFIED_SERVICE ∧ saleVat > 0 ∧ JV ขายลงแล้ว (accountingDocId)
//   ไม่ครบข้อใดข้อหนึ่ง (ขายตอนสมุดยังไม่จด VAT · ขายตอนสวิตช์ลงบัญชีปิด · JV ขายยังไม่ลง) = มูลค่าเงินทุกทาง (POS · REST · คืน · หมดอายุ) —
//   หัก VAT ตอนใช้ได้เฉพาะภาษีที่อยู่ในสมุดจริง (ไม่งั้นภาษีขายหาย) · ตาข่ายลงบัญชีที่มาทีหลังกับบัตรที่ถูกใช้แบบมูลค่าเงินไปแล้ว = ลงแบบมูลค่าเงิน (ensureGiftCardSalePosted) ◂
export const SPECIFIED_SERVICE_WHERE = { vatTiming: "SPECIFIED_SERVICE", saleVatSatang: { gt: 0 }, accountingDocId: { not: null } } satisfies Prisma.GiftCardWhereInput;
export function carriesSaleVat(c: { vatTiming: GiftCardVatTiming; saleVatSatang: number; accountingDocId: string | null } | null | undefined): boolean {
  return !!c && c.vatTiming === "SPECIFIED_SERVICE" && c.saleVatSatang > 0 && !!c.accountingDocId;
}
const SS_SELECT = { tenantId: true, vatTiming: true, saleVatSatang: true, accountingDocId: true, initialSatang: true, balanceSatang: true, saleId: true, preRegUseVat: true } as const;

// ───────────────────────── native M5b ▸ ใช้บัตรแลกบริการระหว่างที่การขายยังลงบัญชีไม่ครบ ─────────────────────────
// ใบสำคัญการขาย (ภาษีขายอยู่ในสมุดแล้ว) กับการผูก `accountingDocId` มีช่วงห่าง (รอใบกำกับอย่างย่อ) — `carriesSaleVat` ยังเท็จ ⇒ ใช้ตอนนั้น = VAT ซ้ำ
//   ก่อนเปิดธุรกรรมใช้บัตร: ลงการขายให้ครบหนึ่งครั้ง (`settleSaleBeforeUse`) · ใต้ล็อกแถวบัตร: ยังไม่ครบ = ปฏิเสธ ลองใหม่ได้ (`saleHalfPosted`)
//   `saleHalfPosted` (ทุกทางใช้บัตร รวมหน้าขาย): สถานะ `auto` และใบสำคัญอยู่เล่มที่จุดขายผูกอยู่
//   `unbookedSaleBlock` (`use` เท่านั้น = giftcards.use · wallet.apply · รอบแก้ที่หก): การขายไม่อยู่ในสมุดไม่ว่าเพราะอะไร = การใช้ก็ไม่ถูกลง แล้วการขายจะถูกลงทีหลังแบบไม่มีภาษี ⇒ ภาษีหาย — จึงปฏิเสธ
//     หน้าขายไม่เข้าด่านนี้: บิลลงภาษีและ 2110 ของตัวเองอยู่แล้ว (มูลค่าเงิน)
export const SALE_POSTING_MSG = "กำลังลงบัญชีของบัตรใบนี้ ลองใหม่อีกครั้ง — ยังไม่ได้ตัดยอดบัตร";
type SaleVatCard = { tenantId: string; saleId: string | null; vatTiming: GiftCardVatTiming; saleVatSatang: number; accountingDocId: string | null };
/** บัตรที่มีภาษีขายแต่ยังไม่ผูกใบสำคัญ — บัตรปกติทุกใบจบที่นี่โดยไม่มี query */
const saleUnbound = (c: SaleVatCard | null | undefined): c is SaleVatCard & { saleId: string } => !!c && c.vatTiming === "SPECIFIED_SERVICE" && c.saleVatSatang > 0 && !c.accountingDocId && !!c.saleId;

/** ใบสำคัญการขายลงแล้วแต่ยังไม่ครบ และระบบทำต่อเองได้ — อ่านใต้ล็อกแถวบัตร */
async function saleHalfPosted(db: Db, giftCardId: string, c: SaleVatCard | null): Promise<boolean> {
  if (!saleUnbound(c)) return false;
  const entry = await receiptEntry(c.tenantId, "PosSale", c.saleId, db);
  if (!entry || (await salePostingOf(c.tenantId, giftCardId, db)) !== "auto") return false;
  const sale = await db.posSale.findUnique({ where: { id: c.saleId }, select: { systemId: true } });
  return !!sale && (await account.posBookId(c.tenantId, sale.systemId)) === entry.book;
}

/**
 * ลงการขายให้ครบก่อนใช้บัตร (หนึ่งครั้ง · ล้ม = จดไว้ในรายการค้างแล้วไปต่อ ให้ตัวตรวจใต้ล็อกตัดสิน) · คืนว่าได้ลองลง (ผู้เรียกต้องอ่านบัตรใหม่)
 * 🔴 เรียกก่อนล็อกแถวบัตรเสมอ: การลงล็อกแถวเดียวกันใน connection อื่น — แถวถูกล็อกอยู่ (กำลังลงบัญชี · หรือธุรกรรมของผู้เรียกเอง) = ข้าม ไม่รอ
 */
async function settleSaleBeforeUse(giftCardId: string, c: SaleVatCard): Promise<boolean> {
  if (!saleUnbound(c)) return false;
  const state = await salePostingOf(c.tenantId, giftCardId);
  if (state === "dismissed" || (state !== "auto" && !(await receiptEntryId(c.tenantId, "PosSale", c.saleId)))) return false;
  const free = await prisma.$queryRaw<unknown[]>`SELECT id FROM "GiftCard" WHERE id = ${giftCardId} FOR UPDATE SKIP LOCKED`;
  if (free.length === 0) return false;
  await ensureGiftCardSalePosted(c.tenantId, giftCardId, { accountingLink: true }).catch(() => null);
  return true;
}

/**
 * การขายบัตรแลกบริการที่มีภาษีขายยังไม่อยู่ในสมุด ทั้งที่ร้านเปิดลงบัญชีบัตรและจุดขายผูกสมุดที่จด VAT → เหตุ + ทางทำต่อ · ใช้ได้ตามเดิม = null
 * อ่านใต้ล็อกแถวบัตร หลัง `settleSaleBeforeUse` ลองลงให้แล้ว · บัตรอื่นทุกใบจบที่บรรทัดแรกโดยไม่มี query
 */
async function unbookedSaleBlock(db: Db, giftCardId: string, c: SaleVatCard | null, link: boolean, usePosSystemId: string | null): Promise<string | null> {
  if (!link || !saleUnbound(c)) return null;
  const bill = await db.posSale.findUnique({ where: { id: c.saleId }, select: { systemId: true, status: true } });
  const tills = [...new Set([bill?.systemId, usePosSystemId].filter((x): x is string => !!x))];
  if (!(await Promise.all(tills.map((id) => account.posBookVatRateBp(c.tenantId, id)))).some((bp) => bp > 0)) return null;
  const state = await salePostingOf(c.tenantId, giftCardId, db);
  if (state === "auto") {
    const sold = await db.giftCardTxn.findFirst({ where: { giftCardId, type: "SELL" }, select: { id: true } });
    return saleUnbookedMessage("auto", sold ? await noteOf(c.tenantId, sold.id, db) : null);
  }
  if (state === "decide") return saleUnbookedMessage((await saleStuckInOldBook(c.tenantId, c.saleId)) === "stuck" ? "old_book" : "decide");
  if (state === "dismissed") return saleUnbookedMessage("dismissed");
  return saleUnbookedMessage(bill?.status !== "PAID" ? "voided" : "never");
}

// ───────────────────────── TAXOPT2 ▸ บัตรแลกบริการที่ขายตอนสมุดยังไม่จด VAT แล้วใช้ตอนจด VAT แล้ว ─────────────────────────
// บัตร SPECIFIED_SERVICE ที่ไม่มีภาษีตอนขาย (saleVatSatang 0 — สมุดไม่จด VAT ตอนขาย) เมื่อใช้ที่จุดขายของสมุดที่จด VAT:
//   ระบบ **ไม่ตัดสินเอง** (นักบัญชี: บริการที่ชำระครบก่อนจด มีเหตุผลว่าไม่เกิด VAT ตอนใช้ — กค 0811/พ.13044 จุดรับผิด = รับเงิน —
//   แต่ "จ่ายก่อน-ใช้หลังจด" ยังไม่มีคำวินิจฉัยตรง ⇒ รอยืนยันก่อนทำเป็นกติกาอัตโนมัติ) ⇒ เจ้าของเลือกต่อใบที่หน้ารายการบัตร (`preRegUseVat`):
//   null = ปฏิเสธการใช้ทุกทาง (POS ใหม่/รุ่นเดิม · REST giftcards.use · wallet.apply) · CHARGE = VAT ตอนใช้แบบมูลค่าเงิน (ทางเดิม) ·
//   NO_VAT = ใช้ Dr 2110 / Cr รายได้ เต็มยอด ไม่มีภาษีขาย · VAT ของบิลลดส่วนของบัตรแบบส่วนภาษีของบัตร SS (กลไกเดียวกัน — USE.vatSatang = ส่วนที่หักจากบิล)
//   สมุดที่ใช้ไม่จด VAT = เหมือนเดิม (ไม่ต้องเลือก) · บัตรมูลค่าเงิน = เหมือนเดิม ◂
export const PRE_REG_DECISION_MSG =
  "บัตรแลกบริการใบนี้ขายตอนร้านยังไม่จด VAT — ใช้ที่จุดขายที่จด VAT แล้วไม่ได้จนกว่าเจ้าของร้านจะเลือกว่าการใช้บัตรใบนี้มี VAT หรือไม่ (เมนู สมาชิก › โปรโมชัน › Gift Card ที่แถวของบัตรใบนี้) · ยังไม่ได้ตัดยอดบัตร";
export const PRE_REG_USE_VATS: readonly GiftCardPreRegUseVat[] = ["CHARGE", "NO_VAT"];
/** บัตรแลกบริการที่ไม่มีภาษีตอนขาย (ขายตอนสมุดไม่จด VAT) — ต้องเลือกเมื่อใช้ที่สมุดที่จด VAT */
export function isPreRegServiceCard(c: { vatTiming: GiftCardVatTiming; saleVatSatang: number } | null | undefined): boolean {
  return !!c && c.vatTiming === "SPECIFIED_SERVICE" && c.saleVatSatang === 0;
}
/** เลือก "ไม่มี VAT ตอนใช้" แล้ว */
export function preRegNoVat(c: { vatTiming: GiftCardVatTiming; saleVatSatang: number; preRegUseVat: GiftCardPreRegUseVat | null } | null | undefined): boolean {
  return isPreRegServiceCard(c) && c!.preRegUseVat === "NO_VAT";
}
/** ด่านเดียวของทุกทางใช้: บัตรก่อนจด VAT ที่ยังไม่เลือก + สมุดที่ใช้จด VAT ⇒ โยน (ผู้เรียกแปลงเป็นชนิดของทางตัวเอง) */
function preRegBlocked(c: { vatTiming: GiftCardVatTiming; saleVatSatang: number; preRegUseVat: GiftCardPreRegUseVat | null }, useVatRateBp: number): boolean {
  return isPreRegServiceCard(c) && useVatRateBp > 0 && !c.preRegUseVat;
}
export const SS_CROSS_BOOK_MSG = "บัตรแลกบริการใบนี้ขายผ่านสมุดบัญชีอีกเล่ม (ภาษีขายของบัตรอยู่ในสมุดนั้น) — ใช้ได้เฉพาะจุดขายที่ลงสมุดเล่มเดียวกับตอนขายบัตร";
/** TAXOPT-REVIEW ข้อ 14 ▸ บัตร SS ใช้ได้เฉพาะจุดขายที่ลงสมุดเล่มเดียวกับบิลขายบัตร (ร้านสมุดเดียว = ผ่านเสมอ) */
async function sameBookAsSale(db: Db, card: { saleId: string | null }, usePosSystemId: string | null | undefined): Promise<boolean> {
  if (!usePosSystemId || !card.saleId) return true;
  const sale = await db.posSale.findUnique({ where: { id: card.saleId }, select: { tenantId: true, systemId: true } });
  if (!sale || sale.systemId === usePosSystemId) return true;
  const [a, b] = await Promise.all([account.posBookId(sale.tenantId, sale.systemId), account.posBookId(sale.tenantId, usePosSystemId)]);
  return a === b;
}
/**
 * ผลทางภาษีของแถวชำระด้วยบัตรหนึ่งแถว (อ่านแถวบัตร + รายการภายใต้ล็อกของผู้เรียก · createSale):
 *   SS = บัตรแลกบริการที่พาภาษีขาย (vatSatang = ส่วนภาษีที่ออกแล้วตอนขายบัตร) · ข้ามสมุด = GIFT_CARD_CHANGED
 *   TAXOPT2 ▸ บัตรก่อนจด VAT ที่สมุดที่ใช้จด VAT: ยังไม่เลือก = GIFT_CARD_DECISION_REQUIRED · CHARGE = VAT ตอนใช้ (vatSatang 0) ·
 *     NO_VAT = ส่วนของ VAT บิลตามสัดส่วน — **ผู้เรียกคิดเอง** (รู้ส่วนประกอบของบิล · `proRataVatShares`) vatSatang ที่คืน = 0
 *   TAXOPT2 REVIEW-FIX S1 ▸ NO_VAT ใช้ได้เฉพาะจุดขายของสมุดที่ขายบัตร (หนี้สิน 2110 ของบัตรอยู่ในสมุดนั้น · "ก่อนจด VAT" เป็นเรื่องของสมุดนั้น) — สมุดอื่น = ปฏิเสธแบบบัตร SS ◂
 *   kind null = บัตรมูลค่าเงิน / บัตรก่อนจด VAT ใช้ที่สมุดไม่จด VAT (ทางเดิม ไม่มีเครื่องหมาย)
 */
export type TenderTax = { kind: "SS" | "NO_VAT" | "CHARGE" | null; vatSatang: number };
export async function serviceTenderTax(db: Db, giftCardId: string, satang: number, usePosSystemId?: string | null, useVatRateBp?: number /* TAXOPT2 ▸ อัตราของบิล (0 = สมุดไม่จด VAT) ◂ */): Promise<TenderTax> {
  const c = await db.giftCard.findUnique({ where: { id: giftCardId }, select: SS_SELECT });
  if (c && isPreRegServiceCard(c)) {
    const rate = Math.max(0, Math.trunc(useVatRateBp ?? 0));
    if (preRegBlocked(c, rate)) throw tenderErr("GIFT_CARD_DECISION_REQUIRED");
    if (!(rate > 0)) return { kind: null, vatSatang: 0 };
    if (c.preRegUseVat !== "NO_VAT") return { kind: "CHARGE", vatSatang: 0 };
    if (!(await sameBookAsSale(db, c, usePosSystemId))) throw tenderErr("GIFT_CARD_CHANGED", SS_CROSS_BOOK_MSG);
    return { kind: "NO_VAT", vatSatang: 0 };
  }
  if (await saleHalfPosted(db, giftCardId, c)) throw tenderErr("GIFT_CARD_CHANGED", SALE_POSTING_MSG); // native M5b ◂
  if (!c || !carriesSaleVat(c)) return { kind: null, vatSatang: 0 };
  if (!(await sameBookAsSale(db, c, usePosSystemId))) throw tenderErr("GIFT_CARD_CHANGED", SS_CROSS_BOOK_MSG);
  return { kind: "SS", vatSatang: prepaidVatOnUse({ ...c, releasedVatSatang: await releasedVatOf(db, giftCardId) }, satang) };
}
/**
 * ส่วนภาษีที่คืนเข้าบัตรเมื่อคืนยอด `satang` (ก่อนเพิ่มยอด) — TAXOPT-REVIEW ข้อ 7 ▸ คืนของบิลที่บัตรใบนี้จ่ายด้วยการใช้ครั้งเดียว (sourceSaleId) =
 *   ส่วนภาษีที่การใช้นั้นปล่อยจริง (คืนบางส่วน = ตามสัดส่วนสะสมของการใช้นั้น ปัดครึ่งขึ้น · ใบที่ทำให้ครบ = ที่เหลือพอดี) · อื่น = ย้อนยอดสะสมของบัตร (เดิม)
 */
async function serviceVatOnRestore(db: Db, tenantId: string, giftCardId: string, satang: number, sourceSaleId?: string | null): Promise<number> {
  const c = await db.giftCard.findUnique({ where: { id: giftCardId }, select: SS_SELECT });
  if (!c || !carriesSaleVat(c)) return 0;
  const released = await releasedVatOf(db, giftCardId);
  if (sourceSaleId) {
    const pays = await db.posPayment.findMany({ where: { tenantId, saleId: sourceSaleId, type: "GIFT_CARD", giftCardTxnId: { not: null } }, select: { giftCardTxnId: true } });
    const uses = pays.length ? await db.giftCardTxn.findMany({ where: { id: { in: pays.map((p) => p.giftCardTxnId!) }, type: "USE", giftCardId }, select: { satang: true, vatSatang: true } }) : [];
    if (uses.length === 1 && uses[0]!.satang > 0) {
      const u = uses[0]!;
      const refundIds = (await db.posSale.findMany({ where: { tenantId, refSaleId: sourceSaleId, docType: "REFUND" }, select: { id: true } })).map((r) => r.id);
      const prior = refundIds.length
        ? await db.giftCardTxn.aggregate({ where: { tenantId, giftCardId, type: "REFUND", refType: "PosRefund", refId: { in: refundIds } }, _sum: { satang: true, vatSatang: true } })
        : { _sum: { satang: 0, vatSatang: 0 } };
      const priorSat = prior._sum.satang ?? 0;
      const priorVat = prior._sum.vatSatang ?? 0;
      const remVat = Math.max(0, u.vatSatang - priorVat);
      const want = satang >= u.satang - priorSat ? remVat : Math.max(0, Math.min(remVat, mulDivHalfUpInt(u.vatSatang, Math.min(u.satang, priorSat + satang), u.satang) - priorVat));
      return Math.max(0, Math.min(want, released, satang));
    }
  }
  return prepaidVatOnRestore({ ...c, releasedVatSatang: released }, satang);
}
/** บิลนี้จ่ายด้วยบัตรแลกบริการที่ระบุ (ตัวตัดสินเดียว): Σ ยอด (gross) + Σ ภาษีที่ปล่อย ของ USE แถวชำระ (refType PosPayment ของแถวชำระบิลนี้) */
/**
 * TAXOPT2 ▸ + บัตรก่อนจด VAT ที่เลือก NO_VAT (เฉพาะการใช้ที่สมุดที่จด VAT — สมุดไม่จด VAT = ทางเดิม):
 *   grossSatang/vatSatang = รวมทั้งสองชนิด (VAT บิล/เอกสารลดเท่านี้) · noVatSatang = ส่วนของ NO_VAT (ไม่ตัด 2110 — หนี้สินของบัตรนี้เต็มยอด · ไปอยู่ในรายได้แทน) ◂
 * TAXOPT2 REVIEW-FIX N1/N5 ▸ ตัวบอก = เครื่องหมายบนรายการ USE (`preRegUseVat = NO_VAT` เขียนตอนใช้ใต้ล็อกแถวบัตร) — ไม่ใช่ค่าปัจจุบันบนบัตร/`vatSatang > 0`
 *   (แถวเล็กที่ส่วนภาษีปัดได้ 0 ยังนับเป็นส่วนของบัตรที่ไม่คิด VAT) ◂
 */
export async function serviceTenderOfSale(tenantId: string, saleId: string, db: Db = prisma): Promise<{ grossSatang: number; vatSatang: number; noVatSatang: number }> {
  const pays = await db.posPayment.findMany({ where: { tenantId, saleId, type: "GIFT_CARD", giftCardTxnId: { not: null } }, select: { giftCardTxnId: true } });
  if (!pays.length) return { grossSatang: 0, vatSatang: 0, noVatSatang: 0 };
  const uses = await db.giftCardTxn.findMany({
    where: { id: { in: pays.map((p) => p.giftCardTxnId!) }, type: "USE", OR: [{ giftCard: SPECIFIED_SERVICE_WHERE }, { preRegUseVat: "NO_VAT" }] },
    select: { satang: true, vatSatang: true, preRegUseVat: true },
  });
  return {
    grossSatang: uses.reduce((n, u) => n + u.satang, 0),
    vatSatang: uses.reduce((n, u) => n + u.vatSatang, 0),
    noVatSatang: uses.filter((u) => u.preRegUseVat === "NO_VAT").reduce((n, u) => n + u.vatSatang, 0),
  };
}
/**
 * ใบคืน POS นี้คืนเข้าบัตรแลกบริการที่ระบุเท่าไร: Σ ยอด + Σ ส่วนภาษีที่กลับเข้าบัตร (REFUND refType PosRefund) —
 * TAXOPT2 ▸ + คืนเข้าบัตรก่อนจด VAT ของบิลที่บัตรนั้นจ่ายแบบ NO_VAT (ยอดเท่านั้น · ส่วนภาษี 0 = Cr 2110 เต็มยอด) ◂
 */
export async function serviceRestoreOfRefund(tenantId: string, refundSaleId: string, db: Db = prisma): Promise<{ grossSatang: number; vatSatang: number }> {
  const rows = await db.giftCardTxn.findMany({
    where: { tenantId, type: "REFUND", refType: "PosRefund", refId: refundSaleId, OR: [{ giftCard: SPECIFIED_SERVICE_WHERE }, { giftCard: { vatTiming: "SPECIFIED_SERVICE", saleVatSatang: 0 } }] },
    select: { satang: true, vatSatang: true, giftCardId: true, giftCard: { select: { saleVatSatang: true } } },
  });
  let keep = rows.filter((r) => r.giftCard.saleVatSatang > 0);
  const nv = rows.filter((r) => r.giftCard.saleVatSatang === 0);
  if (nv.length) {
    const src = (await db.posSale.findUnique({ where: { id: refundSaleId }, select: { refSaleId: true } }))?.refSaleId ?? null;
    const shared = src ? await serviceNoVatCardsOfSale(db, tenantId, src) : new Set<string>();
    keep = keep.concat(nv.filter((r) => shared.has(r.giftCardId)));
  }
  return { grossSatang: keep.reduce((n, u) => n + u.satang, 0), vatSatang: keep.reduce((n, u) => n + u.vatSatang, 0) };
}
/** TAXOPT2 ▸ บัตรที่จ่ายบิลนี้แบบ NO_VAT (USE แถวชำระที่มีเครื่องหมาย NO_VAT — REVIEW-FIX N1/N5) */
async function serviceNoVatCardsOfSale(db: Db, tenantId: string, saleId: string): Promise<Set<string>> {
  const pays = await db.posPayment.findMany({ where: { tenantId, saleId, type: "GIFT_CARD", giftCardTxnId: { not: null } }, select: { giftCardTxnId: true } });
  if (!pays.length) return new Set();
  const uses = await db.giftCardTxn.findMany({ where: { id: { in: pays.map((p) => p.giftCardTxnId!) }, type: "USE", preRegUseVat: "NO_VAT" }, select: { giftCardId: true } });
  return new Set(uses.map((u) => u.giftCardId));
}
/** TAXOPT2 ▸ ส่วนของบัตรใบนี้บนบิลนี้ไม่มีภาษีขาย (SS ที่พาภาษีขาย หรือ NO_VAT ที่หัก VAT บิลจริง) — ใบคืน: นับเป็นส่วนที่คืนเข้าบัตรแบบไม่มี VAT · ห้ามคืนเป็นเงิน ◂ */
export async function useExcludedFromVatOnSale(tenantId: string, giftCardId: string, saleId: string, db: Db = prisma): Promise<boolean> {
  if (await isSpecifiedService(tenantId, giftCardId, db)) return true;
  return (await serviceNoVatCardsOfSale(db, tenantId, saleId)).has(giftCardId);
}
/** บัตรแลกบริการที่ระบุที่พาภาษีขายไหม (ตัวตัดสินเดียว · อ่านอย่างเดียว) */
export async function isSpecifiedService(tenantId: string, giftCardId: string, db: Db = prisma): Promise<boolean> {
  return (await db.giftCard.count({ where: { id: giftCardId, tenantId, ...SPECIFIED_SERVICE_WHERE } })) > 0;
}
/** ภาษีที่ยังค้างกับยอดคงเหลือของบัตร (หมดอายุ: Dr 2110 = คงเหลือ − ส่วนนี้ · ภาษีที่ออกแล้วคงไว้ [U] DSC §3.6) */
async function serviceVatLeft(db: Db, giftCardId: string): Promise<number> {
  const c = await db.giftCard.findUnique({ where: { id: giftCardId }, select: SS_SELECT });
  if (!c || !carriesSaleVat(c)) return 0;
  return prepaidVatLeft({ saleVatSatang: c.saleVatSatang, releasedVatSatang: await releasedVatOf(db, giftCardId) });
}

// ───────────────────────── ตัวช่วยพื้นฐาน ─────────────────────────

async function withTx<T>(tx: Tx | undefined, fn: (db: Db) => Promise<T>): Promise<T> {
  if (tx) return fn(tx);
  return prisma.$transaction((inner) => fn(inner), { timeout: 30_000, maxWait: 15_000 });
}

/** จำนวนเต็มสตางค์ที่มากกว่า 0 — ไม่ใช่ = โยนข้อความไทยบอกช่องที่ผิด */
function positiveSatang(v: unknown, label: string): number {
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) {
    throw new GiftCardInputError(`${label}ต้องเป็นจำนวนเงินที่มากกว่า 0 บาท — ใส่ยอดใหม่แล้วลองอีกครั้ง`);
  }
  return n;
}

/** บวกเดือนแบบไม่ข้ามเดือน (31 ม.ค. + 1 เดือน = 28/29 ก.พ. ไม่ใช่ 2/3 มี.ค.) */
export function addMonths(from: Date, months: number): Date {
  const d = new Date(from.getTime());
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, lastDay));
  return d;
}

/** ต้นเดือนปัจจุบันตามเวลาไทย (KPI "เดือนนี้" ต้องตรงกับปฏิทินที่เจ้าของร้านดู ไม่ใช่ UTC) */
export function thaiMonthStart(now: Date = new Date()): Date {
  const s = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return new Date(`${s.slice(0, 7)}-01T00:00:00.000+07:00`);
}

/** หมายเลขบัตรแบบปิดบัง — ตาราง/รายงานเห็นได้ แต่เอาไปใช้แทนบัตรจริงไม่ได้ */
export function maskNumber(number: string): string {
  return `GC-****${number.slice(-4)}`;
}

function toDate(v: Date | string | null | undefined): Date | null {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * audit 1214 S3-H3 ▸ ช่องทางที่ขาย/เติมบัตรได้ = เงินจริงเท่านั้น (เงินสด · โอน · พร้อมเพย์ · บัตร)
 *   DEPOSIT (ไม่อ้างใบรับมัดจำ) = Dr 2110 / Cr 2110 ⇒ ยอดในบัตรเกิดโดยไม่มีเงิน · ROOM_CHARGE = Dr ลูกหนี้ไม่มีคู่ค้า
 *   (บัตรที่ลงห้องพักไม่มีใครตามเก็บ) ⇒ ปฏิเสธที่ service (REST/จอ/AI ผ่านตัวนี้ทั้งหมด) ◂
 */
export const GIFT_CARD_SALE_PAY_TYPES: readonly PosPayType[] = ["CASH", "TRANSFER", "PROMPTPAY", "CARD"];
function assertSalePayTypes(payMethods: { type: PosPayType }[]): void {
  const bad = payMethods.find((p) => !GIFT_CARD_SALE_PAY_TYPES.includes(p.type));
  if (bad) throw new GiftCardInputError("ขาย/เติมบัตรกำนัลรับได้เฉพาะเงินสด โอน พร้อมเพย์ หรือบัตร — มัดจำ/ลงห้องพักใช้ซื้อบัตรกำนัลไม่ได้");
}

/** ช่องทางเงินของ POS → ช่องทางที่ facade บัญชีเข้าใจ (โมดูลนี้ไม่รู้เลขบัญชี) */
function accountChannel(type: PosPayType): "CASH" | "TRANSFER" | "PROMPTPAY" | "DEPOSIT" | "ROOM_CHARGE" {
  switch (type) {
    case "CASH":
      return "CASH";
    case "PROMPTPAY":
      return "PROMPTPAY";
    case "DEPOSIT":
      return "DEPOSIT";
    case "ROOM_CHARGE":
      return "ROOM_CHARGE";
    default:
      return "TRANSFER";
  }
}

// ───────────────────────── สิทธิ์ (§6.1) ─────────────────────────
//
// ขาย/ใช้/เติมเงิน = `member.giftcard.sell` (พนักงานหน้าร้านทำได้เมื่อได้รับมอบสิทธิ์)
// ตั้งค่า/ระงับ/โอนแทนลูกค้า = `member.giftcard.manage` — **MANAGER ไม่ได้โดยปริยาย** (1 ใน 4 คีย์ยกเว้น)

function assertSell(actor: MemberActor): void {
  if (!hasMemberPerm(actor, "member.giftcard.sell")) {
    throw new GiftCardForbiddenError("บัญชีของคุณยังไม่ได้รับสิทธิ์ขาย/ใช้บัตรกำนัล — ขอสิทธิ์จากเจ้าของร้านก่อน");
  }
}

export function assertManage(actor: MemberActor): void {
  if (!hasMemberPerm(actor, "member.giftcard.manage")) {
    throw new GiftCardForbiddenError("งานนี้ต้องมีสิทธิ์ดูแลบัตรกำนัล — ขอสิทธิ์จากเจ้าของร้านก่อน");
  }
}

// ───────────────────────── ตั้งค่า ─────────────────────────

export async function getSettings(ctx: GiftCardCtx): Promise<GiftCardSettingsDto> {
  const row = await prisma.giftCardSettings.findFirst({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId },
  });
  if (!row) return { ...GIFTCARD_SETTINGS_DEFAULT, denominations: [...GIFTCARD_SETTINGS_DEFAULT.denominations] };
  return {
    enabled: row.enabled,
    accountingLink: row.accountingLink,
    expiryMonths: row.expiryMonths,
    denominations: [...row.denominations],
    transferable: row.transferable,
    reloadable: row.reloadable,
    vatTiming: row.vatTiming, // TAXOPT F1 ◂
  };
}

export async function setSettings(
  ctx: GiftCardCtx,
  actor: MemberActor,
  patch: Partial<GiftCardSettingsDto>,
  opts: { ack?: readonly string[] | null } = {},
): Promise<GiftCardSettingsDto> {
  assertManage(actor);
  const current = await getSettings(ctx);
  const next: GiftCardSettingsDto = { ...current, ...patch, denominations: [...(patch.denominations ?? current.denominations)] };

  if (!Number.isInteger(next.expiryMonths) || next.expiryMonths < 1) {
    throw new GiftCardInputError("อายุบัตรกำนัลต้องเป็นจำนวนเดือนเต็มตั้งแต่ 1 เดือนขึ้นไป — ตั้งค่าใหม่อีกครั้ง");
  }
  // T0.4 ▸ อายุสั้นกว่าค่าเริ่มต้น = คำเตือน (ไม่บล็อก) · เตือนเฉพาะตอน "เปลี่ยน" อายุบัตรลงมาต่ำกว่าค่าเริ่ม (แก้ช่องอื่นไม่ต้องยืนยันซ้ำ) ◂
  const legal =
    patch.expiryMonths !== undefined && next.expiryMonths !== current.expiryMonths && next.expiryMonths < GIFTCARD_DEFAULT_EXPIRY_MONTHS
      ? [legalWarning("GIFTCARD_EXPIRY_BELOW_DEFAULT", { months: next.expiryMonths, default: GIFTCARD_DEFAULT_EXPIRY_MONTHS })]
      : [];
  if (unacknowledged(legal, opts.ack).length > 0) throw new LegalAckRequiredError(legal);
  if (!Array.isArray(next.denominations) || next.denominations.some((d) => !Number.isInteger(d) || d <= 0)) {
    throw new GiftCardInputError("มูลค่าบัตรที่ตั้งไว้ต้องเป็นจำนวนเงินที่มากกว่า 0 บาททุกช่อง — แก้ค่าที่ผิดแล้วบันทึกใหม่");
  }
  if (!GIFTCARD_VAT_TIMINGS.includes(next.vatTiming)) throw new GiftCardInputError("ชนิดบัตรไม่ถูกต้อง — เลือก \"บัตรมูลค่าเงิน\" หรือ \"บัตรแลกบริการที่ระบุ\""); // TAXOPT F1 ◂
  // TAXOPT-REVIEW ข้อ 1 ▸ บัตรแลกบริการที่ระบุ = ภาษีขายตอนขายบัตร ซึ่งเข้าสมุดผ่านการลงบัญชีการขายบัตรเท่านั้น ⇒ ต้องเปิดสวิตช์ลงบัญชี
  //   (เลือก SS ขณะสวิตช์ปิด / ปิดสวิตช์ขณะตั้ง SS = ปฏิเสธ · บัตร SS ที่ลงภาษีตอนขายแล้วใช้ต่อได้ตามเดิมแม้ร้านเปลี่ยนค่าภายหลัง) ◂
  if (next.vatTiming === "SPECIFIED_SERVICE" && !next.accountingLink) throw new GiftCardInputError(SPECIFIED_SERVICE_NEEDS_LINK_MSG);

  const data = {
    enabled: next.enabled,
    accountingLink: next.accountingLink,
    expiryMonths: next.expiryMonths,
    denominations: next.denominations,
    transferable: next.transferable,
    reloadable: next.reloadable,
    vatTiming: next.vatTiming, // TAXOPT F1 ◂
  };
  await prisma.$transaction(async (tx) => {
    await tx.giftCardSettings.upsert({
      where: { systemId: ctx.systemId },
      create: { tenantId: ctx.tenantId, systemId: ctx.systemId, ...data },
      update: data,
    });
    await recordLegalAckInTx(tx, {
      tenantId: ctx.tenantId,
      ack: {
        codes: opts.ack ?? [],
        actorId: actor.apiRole ? (actor.keyId ?? null) : actor.userId,
        actorType: actor.apiRole ? "API_KEY" : "USER",
      },
      op: "giftcard.settings.update",
      targetType: "GiftCardSettings",
      targetId: ctx.systemId,
      warnings: legal,
    });
  });
  // TAXOPT-REVIEW ข้อ 6 ▸ เปลี่ยนชนิดบัตร (จุดเกิดภาษีขาย) = AuditLog before/after + ผู้กดจริง (คีย์ API ⇒ API_KEY + คนที่ออกคีย์) ◂
  if (next.vatTiming !== current.vatTiming) {
    const byUserId = actor.apiRole && actor.keyId ? ((await prisma.apiKey.findFirst({ where: { id: actor.keyId, tenantId: ctx.tenantId }, select: { createdById: true } }))?.createdById ?? null) : null;
    await writeAudit({
      tenantId: ctx.tenantId,
      actorType: actor.apiRole ? "API_KEY" : "USER",
      actorId: actor.apiRole ? (actor.keyId ?? null) : actor.userId,
      action: "member.giftcard.settings.vatTiming",
      targetType: "GiftCardSettings",
      targetId: ctx.systemId,
      before: { vatTiming: current.vatTiming },
      after: { vatTiming: next.vatTiming, ...(byUserId ? { byUserId } : {}) },
    });
  }
  return next;
}

// ───────────────────────── ตัวช่วยของตัวบัตร ─────────────────────────

async function loadByNumber(ctx: GiftCardCtx, number: unknown): Promise<GiftCardRow> {
  const n = String(number ?? "").trim().toUpperCase();
  if (!n) throw new GiftCardInputError("ยังไม่ได้ใส่หมายเลขบัตร — พิมพ์หมายเลขบนหน้าบัตรแล้วลองใหม่");
  const card = await prisma.giftCard.findFirst({ where: { tenantId: ctx.tenantId, number: n } });
  // POS P2.9 ▸ fix1 F4 (มติ 7): เครดิตร้าน (SC-…) ไม่ใช่บัตรกำนัล — เติมเงิน/ระงับ/โอน/ใช้แบบเดิม = ไม่พบ ◂
  if (!card || card.kind === "STORE_CREDIT") throw new GiftCardNotFoundError();
  return card;
}

/**
 * HF-TX ▸ P2002 (unique ชน) ของธุรกรรมขาย/เติมบัตร — ใต้ `callerTx` createSale ไม่ลองใหม่เอง (แถวตัวนับใบเสร็จของเดือนใหม่ที่สองบิล upsert พร้อมกัน ·
 *   หมายเลขบัตรชน) ⇒ ทั้งธุรกรรม rollback แล้วผู้เรียกลองใหม่ ≤ 3 รอบ (คีย์กันซ้ำทำให้ปลอดภัย) ◂
 */
const SALE_TX_ATTEMPTS = 3;

/** หมายเลขใหม่ที่ยังไม่ซ้ำในร้านนี้ — `GC-` + 8 หลักสุ่มจาก crypto (ห้าม Math.random กับรหัสที่ใช้ยืนยันสิทธิ์) */
async function nextNumber(tenantId: string): Promise<string> {
  for (let i = 0; i < 20; i += 1) {
    const number = `GC-${randomCode(8, DIGITS)}`;
    const dup = await prisma.giftCard.findUnique({
      where: { tenantId_number: { tenantId, number } },
      select: { id: true },
    });
    if (!dup) return number;
  }
  throw new GiftCardStateError("ออกหมายเลขบัตรใหม่ไม่สำเร็จในตอนนี้ — ลองกดขายอีกครั้ง");
}

/**
 * ตรวจ PIN + นับครั้งที่ผิด (§11.6)
 * 🔴 เขียนตัวนับด้วย `prisma` (นอก transaction ของรายการ) โดยตั้งใจ — ดูหมายเหตุข้อ 3 ที่หัวไฟล์
 */
// POS P2.9 ▸ fix2: pinDb = ตัวเขียนตัวนับ (ปริยาย prisma นอก tx) — ทางตรวจก่อนบิลของ POS ส่ง tx สั้นที่ commit เสมอ (ผลผิดคืนหลัง commit) ◂
async function verifyPin(card: GiftCardRow, pin: unknown, pinDb: Db = prisma): Promise<void> {
  const lockedMsg = `บัตรใบนี้ถูกระงับชั่วคราวเพราะใส่ PIN ผิดหลายครั้ง — รออีกสักครู่ (ระงับครั้งละ ${GIFTCARD_PIN_LOCK_MINUTES} นาที) แล้วลองใหม่`;
  if (card.pinLockedUntil && card.pinLockedUntil.getTime() > Date.now()) throw new GiftCardStateError(lockedMsg);
  // POS P2.9 ▸ fix2 H2/N3 (มติ 2): "จองสิทธิ์ก่อนเทียบ" — ทุกครั้งที่จะเทียบ hash ต้องได้ช่องจากตัวนับก่อน (คำสั่งเดียว · ≤ 5 ช่องต่อรอบล็อก) ·
  //   ช่องที่ 5 ตั้งล็อกในคำสั่งเดียวกัน · ไม่ได้ช่อง (ล็อกอยู่/ครบ 5) = LOCKED โดยไม่เทียบ hash · รอบล็อกหมดแล้ว = เริ่มนับใหม่ที่ 1 ◂
  const MAX = GIFTCARD_PIN_MAX_FAIL;
  const MIN = GIFTCARD_PIN_LOCK_MINUTES;
  const rows = await pinDb.$queryRaw<{ pinFailedCount: number }[]>`
    UPDATE "GiftCard"
       SET "pinFailedCount" = (CASE WHEN "pinLockedUntil" IS NOT NULL AND "pinLockedUntil" <= now() THEN 0 ELSE "pinFailedCount" END) + 1,
           "pinLockedUntil" = CASE WHEN (CASE WHEN "pinLockedUntil" IS NOT NULL AND "pinLockedUntil" <= now() THEN 0 ELSE "pinFailedCount" END) + 1 >= ${MAX}::int
                                   THEN now() + make_interval(mins => ${MIN}::int) ELSE NULL END,
           "updatedAt" = now()
     WHERE id = ${card.id}
       AND (("pinLockedUntil" IS NULL AND "pinFailedCount" < ${MAX}::int) OR "pinLockedUntil" <= now())
     RETURNING "pinFailedCount"`;
  if (!rows[0]) throw new GiftCardStateError(lockedMsg);
  const slot = Number(rows[0].pinFailedCount);
  const given = String(pin ?? "");
  if (given && safeEqualHex(card.pinHash, sha256(`${card.number}:${given}`))) {
    // ถูก: คืนช่อง (ตัวนับ = 0 · ล้างล็อกที่ช่องนี้ตั้งเอง) เฉพาะเมื่อแถวไม่ได้ถูกล็อกโดยคำขอผิดอื่น — ถูกล็อกไปแล้ว = LOCKED ◂
    const reset = await pinDb.$executeRaw`
      UPDATE "GiftCard" SET "pinFailedCount" = 0, "pinLockedUntil" = NULL, "updatedAt" = now()
       WHERE id = ${card.id} AND ("pinLockedUntil" IS NULL OR "pinFailedCount" = ${slot}::int)`;
    if (reset === 0) throw new GiftCardStateError(lockedMsg);
    return;
  }
  if (slot >= MAX) {
    throw new GiftCardStateError(`ใส่ PIN ผิดครบ ${MAX} ครั้ง — ระงับการใช้บัตรใบนี้ ${MIN} นาที แล้วลองใหม่อีกครั้ง`);
  }
  throw new GiftCardInputError(`PIN ไม่ถูกต้อง — เหลืออีก ${MAX - slot} ครั้งก่อนบัตรจะถูกระงับ ${MIN} นาที`);
}

/** บัตรใบนี้พร้อมตัดยอดไหม (สถานะ + วันหมดอายุ) */
function assertUsable(card: GiftCardRow, now: Date = new Date()): void {
  if (card.status === "SUSPENDED") {
    throw new GiftCardStateError("บัตรใบนี้ถูกระงับอยู่ — ติดต่อผู้จัดการร้านให้ปลดระงับก่อนใช้");
  }
  if (card.status === "EXPIRED") {
    throw new GiftCardStateError("บัตรใบนี้หมดอายุแล้ว — ออกบัตรใบใหม่ให้ลูกค้าแทน");
  }
  if (card.status === "DEPLETED") {
    throw new GiftCardStateError("ยอดในบัตรใบนี้ถูกใช้หมดแล้ว — เติมเงินเข้าบัตรก่อนจึงจะใช้ต่อได้");
  }
  if (card.expiresAt && card.expiresAt.getTime() <= now.getTime()) {
    throw new GiftCardStateError("บัตรใบนี้หมดอายุแล้ว — ออกบัตรใบใหม่ให้ลูกค้าแทน");
  }
}

/** สมาชิกของระบบนี้จริงไหม (ผ่าน facade member) — ไม่ใช่ = ข้อความไทยบอกให้สมัครก่อน */
async function assertMember(ctx: GiftCardCtx, customerId: string, label: string): Promise<void> {
  const refs = await memberRefs({ tenantId: ctx.tenantId, systemId: ctx.systemId, actorUserId: ctx.actorUserId ?? null }, [customerId]);
  if (refs.length === 0) {
    throw new GiftCardInputError(`${label}ยังไม่ได้เป็นสมาชิกของร้านนี้ — สมัครสมาชิกให้ก่อนแล้วทำรายการใหม่`);
  }
}

/** ระบบ POS ที่รับเงินของบัตรใบนี้ (ใช้ตอนลงบัญชี) — ctx ก่อน แล้วค่อยย้อนจากบิลที่ขายบัตร */
async function posSystemIdOf(ctx: GiftCardCtx | null, card: { saleId: string | null }): Promise<string | null> {
  if (ctx?.posSystemId) return ctx.posSystemId;
  if (!card.saleId) return null;
  const sale = await prisma.posSale.findUnique({ where: { id: card.saleId }, select: { systemId: true } });
  return sale?.systemId ?? null;
}

// POS HF-GC ▸ H2 ตาข่ายหนี้สิน 2110 ของการขายบัตร ◂
/**
 * ลงบัญชี "รับเงินล่วงหน้า" (Dr ช่องทางเงิน · Cr 2110) ของบัตรที่ขายแล้วให้ครบ **ครั้งเดียว** แล้วผูก `accountingDocId`
 * — **ผู้เขียน accountingDocId ตัวเดียว** (มติ §9 ข้อ 1) · เรียกจาก 3 ทาง: ขายปกติหลัง commit · ขายซ้ำคีย์เดิม · consumer `giftcard.sold` (ตาข่าย)
 * เหตุ: เดิมลงบัญชีนอกธุรกรรมขาย — พังระหว่าง commit กับการผูก = บัตรใช้ได้แต่ไม่มีหนี้สิน 2110 และใช้/หมดอายุก็ไม่ลงตลอดไป (ดูข้อ 2 หัวไฟล์)
 * 🔴 `accountingLink` = การตัดสินตอนขาย (payload `giftcard.sold` — ทั้ง consumer และทางขายซ้ำ · fix 1) ⇒ false = ไม่ลงย้อนหลังเด็ดขาด
 * 🔴 native M5b ▸ `justSold` = เรียกจากการขายที่เพิ่งรับเงินในคำขอนี้ ⇒ ลงทันที · ทางอื่นทั้งหมด (ขายซ้ำคีย์เดิม · consumer · ตัวกวาด · คนสั่งลง) ลงได้เฉพาะ
 *   รายการที่เกณฑ์ใน `pending.ts` บอกว่า `auto` — ก่อนจุดตัด/รอคนตัดสิน/ไม่ต้องลง/จุดขายย้ายสมุด = ไม่ลง · บิลถูกยกเลิก = ไม่ลงทุกทาง ◂
 * idempotent: gl.ts `postGiftCardSale` ข้ามคีย์ `GiftCard#<id>#GIFTCARD_SOLD` ที่มีแล้ว (alreadyPosted) + unique (tenantId, idempotencyKey) ของ JV
 *   กันการลงพร้อมกัน (แพ้ = P2002) ⇒ ทั้งสองกรณีอ่าน id ของ JV เดิมตามอ้างอิงแล้วผูก (updateMany เงื่อนไข accountingDocId null)
 */
export async function ensureGiftCardSalePosted(
  tenantId: string,
  giftCardId: string,
  opts: { accountingLink: boolean; justSold?: boolean },
): Promise<string | null> {
  if (!opts.accountingLink) return null;
  const sold = await prisma.giftCardTxn.findFirst({ where: { tenantId, giftCardId, type: "SELL" }, select: { id: true, tenantId: true, giftCardId: true, balanceAfter: true } });
  const card0 = await prisma.giftCard.findFirst({ where: { id: giftCardId, tenantId }, select: { id: true, accountingDocId: true, saleId: true } });
  if (!card0) return null;
  if (card0.accountingDocId) {
    if (sold) await clearNote(tenantId, sold.id);
    return card0.accountingDocId;
  }
  const posSystemId = await posSystemIdOf(null, card0);
  if (!posSystemId || !card0.saleId) return null;
  // native M5b ▸ ล้ม = จดไว้ให้อ่านได้และให้งานรายวันลงซ้ำ (posting-notes.ts · postings.ts) แล้วโยนต่อเหมือนเดิม · สำเร็จ = ล้างที่จดในธุรกรรมเดียวกัน ◂
  try {
    const res = await postCardSale(tenantId, card0.id, card0.saleId, posSystemId, sold?.id ?? null, opts.justSold === true);
    if (res === "unlinked" || res === "old_book") {
      if (sold && (await noteOf(tenantId, sold.id))) await noteFailure(sold, "book_unlinked", res === "old_book" ? OLD_BOOK_MESSAGE : undefined);
      return null;
    }
    return res;
  } catch (e) {
    if (sold) await (e instanceof PostingRetryError ? noteFailure(sold, "temporary", e.say) : noteFailure(sold, e));
    throw e;
  }
}

/** native M5b — ยังลงบัญชีไม่ครบแต่ลองใหม่ได้: ชนค่าไม่ซ้ำของสมุดโดยที่รายการนี้ยังไม่มีใบสำคัญ · ใบสำคัญลงแล้วแต่ใบกำกับอย่างย่อยังไม่ออก */
class PostingRetryError extends Error {
  /** `say` = ข้อความบนรายการค้าง (ไม่ส่ง = "ระบบไม่ว่าง") */
  constructor(message: string, readonly say?: string) {
    super(message);
    this.name = "PostingRetryError";
  }
}

/**
 * native M5b ▸ การขายบัตรแลกบริการที่มีภาษีขายต้องมีใบกำกับอย่างย่อในสมุด (เกณฑ์เดียวกับ `account.postGiftCardServiceSale`) แต่ยังไม่มี
 * 🔴 ต้องตรวจเอง: ใบสำคัญกับใบกำกับเป็นคนละธุรกรรม และขั้นออกใบกำกับล้มโดยไม่โยน (คำตอบบอกแค่ว่าใบสำคัญลงแล้ว)
 */
async function saleInvoiceMissing(tenantId: string, book: string | null, saleId: string, vatSatang: number): Promise<boolean> {
  if (!book || vatSatang <= 0) return false;
  const [vat, own] = await Promise.all([account.vatConfigOf(book), prisma.accountSettings.findFirst({ where: { systemId: book, tenantId }, select: { taxId: true } })]);
  if (!vat.vatRegistered || !vat.posAbbreviatedInvoice || !own?.taxId?.trim()) return false;
  // อ่านจากสมุดของใบสำคัญตรง ๆ (ไม่ผ่าน `account.posSaleAccountingRef` ซึ่งดูเล่มที่จุดขายผูกอยู่ตอนนี้ — จุดขายย้ายสมุดได้) · ใบเต็มรูปที่ออกแทนใบอย่างย่อนับด้วย
  return (await prisma.accountDocument.count({ where: { tenantId, systemId: book, refType: "PosSale", refId: saleId, OR: [{ docType: "TAX_INVOICE_ABB" }, { docType: "TAX_INVOICE", status: { not: "CANCELLED" } }] } })) === 0;
}
/** จุดขายไม่ได้ผูกเล่มของใบสำคัญ และใบกำกับในเล่มนั้นยังไม่ออก = ระบบทำต่อเองไม่ได้ (รายการค้างใช้เลือกข้อความ) */
export async function saleStuckInOldBook(tenantId: string, saleId: string): Promise<"stuck" | "complete" | null> {
  const [entry, bill, card] = await Promise.all([
    receiptEntry(tenantId, "PosSale", saleId),
    prisma.posSale.findFirst({ where: { id: saleId, tenantId }, select: { systemId: true } }),
    prisma.giftCard.findFirst({ where: { saleId, tenantId }, select: { saleVatSatang: true } }),
  ]);
  if (!entry || !bill || !card || (await account.posBookId(tenantId, bill.systemId)) === entry.book) return null;
  return (await saleInvoiceMissing(tenantId, entry.book, saleId, card.saleVatSatang)) ? "stuck" : "complete";
}

/** บัตรแลกบริการถูกใช้ก่อนการขายลงบัญชีครบ: เตือนครั้งเดียวต่อบัตร (ทางนี้ถูกลองซ้ำทุกครั้งที่ใช้บัตรและในงานรายวัน) · ไม่โยน — ห้ามทับผลจริงของการลง */
async function warnUsedUnbooked(tenantId: string, giftCardId: string): Promise<void> {
  const [source, message, detail] = ["giftcard-sale-post", "บัตรแลกบริการถูกใช้ระหว่างที่การขายลงบัญชีไม่ครบ — ภาษีขายอาจถูกคิดซ้ำตอนใช้ ให้ผู้ทำบัญชีตรวจ", `giftCardId=${giftCardId}`];
  const told = await prisma.opsEvent.findFirst({ where: { source, tenantId, message, detail }, select: { id: true } }).catch(() => null);
  if (!told) await logOps("WARN", source, message, { tenantId, detail });
}

async function postCardSale(tenantId: string, giftCardId: string, saleId: string, posSystemId: string, soldTxnId: string | null, justSold: boolean): Promise<string | "unlinked" | "old_book" | null> {
  // TAXOPT-REVIEW ข้อ 1 ▸ ตัดสิน + ลง + ผูก accountingDocId ใต้ล็อกแถวบัตร (การใช้ POS/REST ล็อกแถวเดียวกันก่อนอ่าน carriesSaleVat) ⇒
  //   บัตร SS ที่ถูกใช้ไปแล้วก่อน JV ขายลง (ถูกใช้แบบมูลค่าเงิน: VAT ตอนใช้) = ลงแบบมูลค่าเงิน + saleVat/VAT บิลขาย = 0 (ไม่มีภาษีซ้ำ) ◂
  const warns: string[] = []; // บันทึกเตือนเขียนหลัง commit เท่านั้น — ธุรกรรมย้อน = ไม่มีบันทึกของสิ่งที่ไม่เกิด (`logOps` ไม่โยน)
  let usedUnbooked = false; // ยกเว้นตัวนี้: "ถูกใช้ไปแล้ว" เกิดก่อนการลองครั้งนี้ ไม่ถูกย้อนไปด้วย ⇒ เตือนแม้ลองไม่สำเร็จ
  const res = await prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM "GiftCard" WHERE id = ${giftCardId} FOR UPDATE`;
      const card = (await tx.giftCard.findUnique({
        where: { id: giftCardId },
        select: { id: true, number: true, accountingDocId: true, saleId: true, initialSatang: true, createdAt: true, vatTiming: true, saleVatSatang: true },
      }))!;
      if (card.accountingDocId) return card.accountingDocId;
      // native M5b ▸ ตัดสินใต้ล็อกแถวบัตร + ล็อกแถวบิล (การยกเลิกบิลพร้อมกันต้องรอ หรือเรารอแล้วเห็นว่ายกเลิก) ◂
      const [bill] = await tx.$queryRaw<{ status: string }[]>`SELECT status::text AS status FROM "PosSale" WHERE id = ${saleId} FOR SHARE`;
      if (bill?.status !== "PAID") return null;
      const [open] = await pendingSales(Prisma.sql`c.id = ${card.id}`, Prisma.sql`true LIMIT 1`, { fresh: justSold, db: tx });
      if (open?.state === "dismissed") return null; // คนทำเครื่องหมายว่าลงเองแล้ว/ไม่ต้องลง
      const bind = async (entryId: string): Promise<string> => {
        await tx.giftCard.updateMany({ where: { id: card.id, accountingDocId: null }, data: { accountingDocId: entryId } });
        if (soldTxnId) await clearNote(tenantId, soldTxnId, tx);
        return entryId;
      };
      /** ลงแบบมูลค่าเงิน: ชนิดบนบัตรและ VAT ของบิลขายต้องตรงกับใบสำคัญ (ไม่งั้นตอนใช้หักภาษีที่ไม่มีในสมุด) */
      const asMoneyValue = async (reason: string): Promise<void> => {
        const [was] = await tx.$queryRaw<{ vatSatang: number; unitId: string }[]>`SELECT "vatSatang", "unitId" FROM "PosSale" WHERE id = ${saleId}`;
        // TAXOPT2 ▸ ชนิดบนบัตรเป็นมูลค่าเงินด้วย (ถูกใช้แบบมูลค่าเงินแล้ว) — ไม่ใช่ "บัตรแลกบริการที่ขายก่อนจด VAT" (saleVat 0 ของ SS = ต้องให้เจ้าของเลือก) ◂
        await tx.giftCard.update({ where: { id: card.id }, data: { saleVatSatang: 0, vatTiming: "MONEY_VALUE" } });
        await tx.posSale.update({ where: { id: saleId }, data: { vatSatang: 0 } });
        // VAT ของบิลที่ปิดแล้วเปลี่ยน (รายงานภาษีของจุดขายอ่านสด · ลูกค้าถือใบที่แสดงภาษีไปแล้ว) ⇒ ร่องรอย + แจ้งเจ้าของร้าน ในธุรกรรมเดียวกัน — ย้อน = ไม่เกิดทั้งหมด
        await tx.auditLog.create({
          data: {
            tenantId,
            unitId: was?.unitId ?? null,
            actorType: "SYSTEM",
            action: "member.giftcard.vat_downgrade",
            targetType: "GiftCard",
            targetId: card.id,
            before: { vatTiming: card.vatTiming, saleVatSatang: card.saleVatSatang, billVatSatang: was?.vatSatang ?? null },
            after: { vatTiming: "MONEY_VALUE", saleVatSatang: 0, billVatSatang: 0, saleId, reason },
          },
        });
        await tellOwners(tx, tenantId, { title: "บัตรแลกบริการถูกบันทึกเป็นบัตรมูลค่าเงิน", body: `บัตร ${maskNumber(card.number)} ถูกบันทึกเป็นบัตรมูลค่าเงิน (${reason}) ใบเสร็จเดิมที่แสดงภาษีอาจต้องเรียกคืน ให้ผู้ทำบัญชีตรวจ` });
      };
      const vatCard = card.vatTiming === "SPECIFIED_SERVICE" && card.saleVatSatang > 0;
      // มีใบสำคัญของการขายนี้แล้ว (พังก่อนผูกกับบัตร) = ทำขั้นที่เหลือให้ครบแล้วผูก ไม่ใช่การลงใหม่ ⇒ ไม่ถามเกณฑ์ค้าง
      const asMoney = await receiptEntryId(tenantId, "GiftCard", card.id);
      if (asMoney) {
        if (vatCard) {
          // ใบนี้ไม่มีภาษีขาย: ธุรกรรมที่ลดชนิดบัตรถอยไปหลังใบสำคัญลง
          await asMoneyValue("ใบสำคัญของการขายลงไว้แบบไม่มีภาษีขาย");
          warns.push("บัตรแลกบริการมีใบสำคัญการขายแบบไม่มีภาษีขาย — ลดเป็นบัตรมูลค่าเงิน (VAT ตอนใช้) และ VAT ของบิลขายเป็น 0");
        }
        return bind(asMoney);
      }
      const asService = await receiptEntry(tenantId, "PosSale", saleId);
      if (asService && !vatCard) return bind(asService.id);
      const book = await account.posBookId(tenantId, posSystemId);
      if (asService) {
        // ใบกำกับออกได้เฉพาะในเล่มที่ใบสำคัญอยู่ — จุดขายผูกเล่มอื่น/ตัดการเชื่อม: ออกไว้ครบแล้วผูกได้เลย · ยังไม่ออก = ค้างไว้ให้เห็นจนกว่าจะผูกเล่มเดิมกลับ
        if (asService.book !== book) return (await saleInvoiceMissing(tenantId, asService.book, saleId, card.saleVatSatang)) ? "old_book" as const : bind(asService.id);
      } else {
        if (open && open.state !== "auto") return null;
        // ไม่อยู่ในเกณฑ์ค้าง (จุดขายยังไม่เชื่อมสมุดตอนรับเงิน): เฉพาะ consumer/ขายซ้ำของการขายหลังจุดตัดเท่านั้นที่ลงให้ตามเดิม
        if (!open && !justSold && card.createdAt.getTime() < Date.parse(`${postAutoSince().replace(" ", "T")}Z`)) return null;
      }
      // TAXOPT F1 ▸ บัตรแลกบริการที่ระบุ: JV คีย์ PosSale#<บิลขายบัตร>#GIFTCARD_SOLD (Dr เงิน / Cr 2110 สุทธิ / Cr ภาษีขาย) + ใบกำกับอย่างย่อของบิล (ชั้นเอกสาร POS เดิม) ◂
      let svc = card.vatTiming === "SPECIFIED_SERVICE";
      const usedBefore = vatCard && (await tx.giftCardTxn.count({ where: { giftCardId: card.id, type: "USE" } })) > 0;
      if (usedBefore && asService) {
        // ภาษีขายของบิลขายอยู่ในสมุดแล้ว ลดชนิดบัตรไม่ได้ — การใช้ที่เกิดก่อนผูกคิด VAT ไปแล้วเช่นกัน ⇒ ให้ผู้ทำบัญชีดู
        usedUnbooked = true;
      } else if (usedBefore) {
        svc = false;
        await asMoneyValue("บัตรถูกใช้ก่อนที่การขายจะลงบัญชี");
        warns.push("บัตรแลกบริการถูกใช้ก่อนลงบัญชีการขาย — ลงแบบบัตรมูลค่าเงิน (VAT ตอนใช้ · ไม่มีภาษีตอนขาย)");
      }
      // ช่องทางเงินจากบิลขายบัตรเอง (แถวเดียวกับที่บิลเก็บ — ไม่พึ่งค่าที่ผู้เรียกส่งมา)
      const pays = await tx.posPayment.findMany({ where: { tenantId, saleId }, select: { type: true, amountSatang: true }, orderBy: { id: "asc" } });
      const ref = svc
        ? { tenantId, sourceSystemId: posSystemId, refType: "PosSale" as const, refId: saleId }
        : { tenantId, sourceSystemId: posSystemId, refType: "GiftCard" as const, refId: card.id };
      let entryId: string | null = null;
      let clash: unknown;
      try {
        const posted = svc
          ? await account.postGiftCardServiceSale({
              tenantId,
              sourceSystemId: posSystemId,
              saleId,
              receiptNo: (await tx.posSale.findUnique({ where: { id: saleId }, select: { receiptNo: true } }))?.receiptNo ?? null,
              cardNumber: card.number,
              occurredAt: card.createdAt,
              satang: card.initialSatang,
              vatSatang: card.saleVatSatang,
              payMethods: pays.map((p) => ({ channel: accountChannel(p.type), amountSatang: p.amountSatang })),
            })
          : await account.postGiftCardSale({
              tenantId,
              sourceSystemId: posSystemId,
              refType: "GiftCard",
              refId: card.id,
              occurredAt: card.createdAt,
              satang: card.initialSatang,
              payMethods: pays.map((p) => ({ channel: accountChannel(p.type), amountSatang: p.amountSatang })),
            });
        if (posted.reason === "unlinked") return "unlinked" as const; // ร้านไม่ได้เชื่อมบัญชีกับ POS = ไม่ลง (เชื่อมทีหลัง → consumer/ขายซ้ำลงให้)
        entryId = posted.entryId ?? null;
      } catch (e) {
        if (!isUniqueViolation(e)) throw e; // อีกทางลงไปพร้อมกันแล้ว → อ่านตามอ้างอิงข้างล่าง
        clash = e;
      }
      entryId ??= await account.giftCardSaleEntryId(ref);
      // native M5b ▸ ชนคีย์แต่ไม่มีใบสำคัญของการขายนี้ = ชนอย่างอื่น (เช่นเลขที่ใบสำคัญ) ไม่ใช่ลงแล้ว ⇒ ยังค้าง ◂
      if (!entryId && clash) entryId = await receiptEntryId(tenantId, ref.refType, ref.refId);
      if (!entryId && clash) throw new PostingRetryError("ลงบัญชีชนกับรายการอื่นพอดี — ลองใหม่อีกครั้ง");
      if (!entryId) return null;
      if (svc && (await saleInvoiceMissing(tenantId, book, saleId, card.saleVatSatang))) throw new PostingRetryError("ลงใบสำคัญแล้ว แต่ยังออกใบกำกับภาษีอย่างย่อของการขายบัตรไม่สำเร็จ", NO_INVOICE_MESSAGE);
      return bind(entryId);
    },
    { timeout: 30_000, maxWait: 15_000 },
  ).finally(() => (usedUnbooked ? warnUsedUnbooked(tenantId, giftCardId) : undefined));
  for (const w of warns) await logOps("WARN", "giftcard-sale-post", w, { tenantId, detail: `giftCardId=${giftCardId}` });
  return res;
}

// POS HF-GC ▸ fix 1 (รีวิว F1): การตัดสินสวิตช์ผูกบัญชี "ตอนขาย" ของบัตรใบนี้ = payload `accountingLink` ของแถว outbox `giftcard.sold#<id>`
//   (เขียนในธุรกรรมขายเดียวกับตัวบัตร · แหล่งเดียวกับ consumer) · ไม่มีแถว/แถวก่อน HF-GC ไม่มีธง = false (ไม่ลงย้อนหลัง) ◂
async function soldWithAccountingLink(tenantId: string, giftCardId: string): Promise<boolean> {
  const e = await prisma.outboxEvent.findUnique({
    where: { tenantId_idempotencyKey: { tenantId, idempotencyKey: `giftcard.sold#${giftCardId}` } },
    select: { payload: true },
  });
  return (e?.payload as { accountingLink?: unknown } | null)?.accountingLink === true;
}

// ───────────────────────── ขาย ─────────────────────────

/** คีย์กันซ้ำบนรายการบัตรจากรหัสของผู้เรียก */
const sellKey = (idem: string): string => `giftcard-sell-${idem}`;
const reloadKey = (idem: string): string => `giftcard-reload-${idem}`;
const pinKey = (idem: string): string => `giftcard-pin-${idem}`;
/** native M5b — ผลที่เกิดไปแล้วด้วยรหัสนี้ (อ่านอย่างเดียว · ไม่มี PIN) · ยังไม่เกิด = null */
export const soldBy = (tenantId: string, idem: string) => sellReplay(tenantId, sellKey(idem));
export const reloadedBy = (tenantId: string, idem: string) => reloadReplay(tenantId, reloadKey(idem));
export async function pinReissuedBy(tenantId: string, idem: string): Promise<{ giftCardId: string; number: string } | null> {
  const done = await prisma.giftCardTxn.findUnique({ where: { tenantId_idempotencyKey: { tenantId, idempotencyKey: pinKey(idem) } }, select: { giftCardId: true, giftCard: { select: { number: true } } } });
  return done ? { giftCardId: done.giftCardId, number: done.giftCard.number } : null;
}

export type SellRecipient =
  | { customerId: string }
  | { contact: { name?: string | null; line?: string | null; email?: string | null; phone?: string | null } }
  | { print: true };

export type SellInput = {
  satang: number;
  buyerCustomerId?: string | null;
  recipient: SellRecipient;
  message?: string | null;
  expiresAt?: Date | string | null;
  payMethods: { type: PosPayType; amountSatang: number }[];
  unitId: string;
  idempotencyKey: string;
};

export type SellResult = {
  giftCardId: string;
  number: string;
  /** 🔴 คืน **ครั้งเดียว** ตอนขายสำเร็จ — ยิงซ้ำด้วยคีย์เดิมได้ `null` (ระบบไม่เก็บ PIN ดิบไว้ที่ไหนเลย) */
  pin: string | null;
  saleId: string;
  expiresAt: Date | null;
  accountingDocId: string | null;
};

// POS HF-TX ▸ ตัวคืนผลเดิมของการขาย (แยกจากด่านทางเข้าเดิม) — ใช้ซ้ำในทางลองใหม่หลัง P2002 ◂
/** ขายด้วยคีย์นี้ไปแล้ว → ผลเดิม (pin null) · ยังไม่มี = null — ใช้ทั้งตอนเข้า และตอนลองใหม่หลัง P2002 */
async function sellReplay(tenantId: string, key: string): Promise<SellResult | null> {
  const done = await prisma.giftCardTxn.findUnique({
    where: { tenantId_idempotencyKey: { tenantId, idempotencyKey: key } },
    include: { giftCard: true },
  });
  if (!done) return null;
  return {
    giftCardId: done.giftCardId,
    number: done.giftCard.number,
    pin: null,
    saleId: done.giftCard.saleId ?? "",
    expiresAt: done.giftCard.expiresAt,
    accountingDocId: done.giftCard.accountingDocId,
  };
}

/**
 * งานหลังรับเงิน/ออกบัตร commit แล้ว (ระบายคิว · ลงบัญชี) — ล้มแล้ว **ห้ามโยน** (native M5b)
 * 🔴 เดิมโยนต่อ ⇒ ผู้ขายได้คำตอบ "ไม่สำเร็จ" ทั้งที่บัตรกับบิลเกิดแล้ว และ PIN ที่คืนครั้งเดียวหายไป → ขายซ้ำ เก็บเงินลูกค้าสองรอบ
 *    ⇒ ลองซ้ำหนึ่งครั้ง (ลงซ้ำไม่ได้ — คีย์ต่อรายการ) แล้วแจ้ง ops · รายการที่ยังไม่ลงถูกจดไว้ (`posting-notes.ts`) และงานรายวันลงให้ (`postings.ts`)
 */
async function afterMoneyTaken<T>(tenantId: string, what: string, fn: () => Promise<T>): Promise<T | null> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (e) {
      if (attempt < 2) continue;
      await logOps("ERROR", "giftcard-post", "บัตรกำนัล: รับเงินและบันทึกบัตรแล้ว แต่งานต่อท้าย (ลงบัญชี/ระบายคิว) ไม่สำเร็จ", { tenantId, detail: `${what} error=${e instanceof Error ? e.message.slice(0, 160) : "unknown"}` });
      return null;
    }
  }
}

export async function sell(ctx: GiftCardCtx, actor: MemberActor, input: SellInput): Promise<SellResult> {
  assertSell(actor);
  const idem = String(input.idempotencyKey ?? "").trim();
  if (!idem) throw new GiftCardInputError("รายการนี้ไม่มีรหัสกันซ้ำ — รีเฟรชหน้าแล้วกดขายใหม่อีกครั้ง");
  const key = sellKey(idem);

  // ยิงซ้ำด้วยคีย์เดิม → คืนบัตรใบเดิม (ไม่มีบัตร/บิลใบที่สอง · ไม่คืน PIN ซ้ำ)
  // POS HF-GC ▸ H2(b): ขายซ้ำคีย์เดิม = ผลเดิม + ตาข่ายลงบัญชี (ช่วงพังหลัง commit) · fix 1 (รีวิว F1): การตัดสินมาจาก payload ตอนขาย
  //   (แถว outbox `giftcard.sold#<id>` — แหล่งเดียวกับ consumer) ไม่ใช่สวิตช์ปัจจุบัน ⇒ ขายตอนปิดแล้วเปิดทีหลัง + ขายซ้ำ = ไม่ลงย้อนหลัง ◂
  const replayed = async (): Promise<SellResult | null> => {
    const r = await sellReplay(ctx.tenantId, key);
    if (r && !r.accountingDocId) {
      r.accountingDocId = await afterMoneyTaken(ctx.tenantId, `giftCardId=${r.giftCardId}`, async () =>
        ensureGiftCardSalePosted(ctx.tenantId, r.giftCardId, { accountingLink: await soldWithAccountingLink(ctx.tenantId, r.giftCardId) }),
      );
    }
    return r;
  };
  const done = await replayed();
  if (done) return done;

  const settings = await getSettings(ctx);
  if (!settings.enabled) {
    throw new GiftCardStateError("ร้านยังไม่ได้เปิดใช้บัตรกำนัล — เปิดที่หน้าตั้งค่าบัตรกำนัลก่อนจึงจะขายได้");
  }
  if (!ctx.posSystemId) {
    throw new GiftCardStateError("ยังไม่ได้ผูกระบบขายหน้าร้าน (POS) กับระบบสมาชิก — ผูกก่อนจึงจะรับเงินค่าบัตรได้");
  }

  const satang = positiveSatang(input.satang, "มูลค่าบัตร");
  const payMethods = input.payMethods ?? [];
  assertSalePayTypes(payMethods); // S3-H3 ◂
  const paid = payMethods.reduce((n, p) => n + (Number(p.amountSatang) || 0), 0);
  if (paid !== satang) {
    throw new GiftCardInputError(
      `ยอดที่รับชำระ (${(paid / 100).toLocaleString("th-TH")} บาท) ไม่เท่ากับมูลค่าบัตร (${(satang / 100).toLocaleString("th-TH")} บาท) — แก้ยอดให้ตรงกันก่อน`,
    );
  }

  // อายุบัตร: ไม่ระบุ = ตามที่ร้านตั้ง · ระบุเองต้องไม่สั้นกว่านั้น (กติกาของร้านเอง §11.6 — T0.4: ไม่ใช่ขั้นต่ำตามกฎหมาย)
  const now = new Date();
  const minExpiry = addMonths(now, settings.expiryMonths);
  const wanted = toDate(input.expiresAt);
  if (wanted && wanted.getTime() < minExpiry.getTime()) {
    throw new GiftCardInputError(
      `วันหมดอายุที่เลือกสั้นกว่าอายุขั้นต่ำที่ร้านตั้งไว้ (${settings.expiryMonths} เดือน) — เลือกวันใหม่หรือแก้ที่หน้าตั้งค่า`,
    );
  }
  const expiresAt = wanted ?? minExpiry;

  const buyerCustomerId = input.buyerCustomerId ? String(input.buyerCustomerId) : null;
  if (buyerCustomerId) await assertMember(ctx, buyerCustomerId, "ผู้ซื้อที่เลือก");

  const recipient = input.recipient ?? ({ print: true } as SellRecipient);
  let ownerCustomerId: string | null = buyerCustomerId;
  let recipientContact: Prisma.InputJsonValue | undefined;
  if ("customerId" in recipient && recipient.customerId) {
    await assertMember(ctx, recipient.customerId, "ผู้รับที่เลือก");
    ownerCustomerId = recipient.customerId;
  } else if ("contact" in recipient && recipient.contact) {
    // ผู้รับยังไม่ใช่สมาชิก (ส่งทาง LINE/อีเมล) → บัตรยังไม่มีเจ้าของในระบบ จนกว่าจะโอนให้
    ownerCustomerId = null;
    recipientContact = {
      name: recipient.contact.name ?? null,
      line: recipient.contact.line ?? null,
      email: recipient.contact.email ?? null,
      ...(recipient.contact.phone ? { phone: recipient.contact.phone } : {}), // native M5b ▸ เดิมเบอร์ที่ REST รับมาหายเงียบ ◂
    } as Prisma.InputJsonValue;
  }

  const posSystemId = ctx.posSystemId;
  const vatTiming: GiftCardVatTiming = settings.vatTiming; // TAXOPT F1 ▸ ค่าของร้าน ณ ตอนขาย → สำเนาบนบัตร ◂
  if (vatTiming === "SPECIFIED_SERVICE" && !settings.accountingLink) throw new GiftCardStateError(SPECIFIED_SERVICE_NEEDS_LINK_MSG); // TAXOPT-REVIEW ข้อ 1 ▸ ค่าร้านเดิม (ก่อนรอบแก้) ◂

  const book = settings.accountingLink ? await account.posBookId(ctx.tenantId, posSystemId) : null; // native M5b ▸ สมุดที่การขายนี้ต้องลง ◂

  // 🔴 บิล POS + ตัวบัตร + ธง `PosSale.giftCardId` ต้องอยู่ใน transaction เดียวกัน
  //    ไม่งั้น event `pos.sale.paid` อาจถูกระบายก่อนที่ธงจะถูกตั้ง ⇒ บัญชีบันทึก "ขายสินค้า" ให้บิล
  //    ขายบัตรไปแล้ว (รายได้เกิดสองรอบ: ตอนขายบัตร + ตอนใช้บัตร)
  // HF-TX ▸ switched: createSale(…, callerTx(tx)) = บิลอยู่ใน xid เดียวกับบัตร (เดิม tx ดิบ ⇒ savepoint ซ้อน + ระบายคิวก่อน commit) ·
  //   งานหลัง commit = pos.afterSaleCommitted หลังธุรกรรม · P2002 ⇒ ลองใหม่ทั้งก้อน ≤ 3 รอบ (หมายเลข/PIN ใหม่ทุกรอบ · คีย์ถูกบันทึกแล้ว = ผลเดิม) ◂
  let created: { card: GiftCardRow; saleId: string; number: string; pin: string; saleInput: pos.CreateSaleInput } | null = null;
  for (let attempt = 1; !created; attempt++) {
    const number = await nextNumber(ctx.tenantId);
    const pin = randomCode(6, DIGITS);
    const saleInput: pos.CreateSaleInput = {
      tenantId: ctx.tenantId,
      unitId: input.unitId,
      systemId: posSystemId,
      // 🔴 ไม่ส่ง memberId/pointSystemId โดยตั้งใจ — ซื้อบัตรกำนัลไม่ให้แต้ม (§9.1)
      sourceModule: "MEMBER",
      sourceId: idem,
      idempotencyKey: key,
      lines: [{ name: `Gift Card ${number}`, qty: 1, unitPriceSatang: satang }],
      payMethods: payMethods.map((p) => ({ type: p.type, amountSatang: p.amountSatang })),
    };
    try {
      created = await prisma.$transaction(
        async (tx) => {
          const sale = await pos.createSale(saleInput, callerTx(tx));
          const card = await tx.giftCard.create({
            data: {
              tenantId: ctx.tenantId,
              systemId: ctx.systemId,
              number,
              pinHash: sha256(`${number}:${pin}`),
              initialSatang: satang,
              balanceSatang: satang,
              buyerCustomerId,
              ownerCustomerId,
              ...(recipientContact !== undefined ? { recipientContact } : {}),
              message: input.message ? String(input.message) : null,
              status: "ACTIVE",
              expiresAt,
              saleId: sale.saleId,
              vatTiming, // TAXOPT F1 ▸ สำเนาชนิดตอนขาย ◂
            },
          });
          // POS P1.6 R4 H4: บิลขาย/เติมบัตรไม่ลงบัญชีขาย (consumer ข้ามบิลที่มี giftCardId) ⇒ VAT บนบิลต้องเป็น 0 ให้ตรงสมุด
          // TAXOPT F1 ▸ บัตรแลกบริการที่ระบุ: VAT ของบิลคงไว้ (= ภาษีขายตอนขายบัตร · ใบเสร็จเป็นใบกำกับอย่างย่อตามกติกา POS เดิม) + สำเนาบนบัตร ◂
          if (vatTiming === "SPECIFIED_SERVICE") {
            const v = (await tx.posSale.findUniqueOrThrow({ where: { id: sale.saleId }, select: { vatSatang: true } })).vatSatang;
            await tx.posSale.update({ where: { id: sale.saleId }, data: { giftCardId: card.id } });
            if (v > 0) await tx.giftCard.update({ where: { id: card.id }, data: { saleVatSatang: v } });
          } else {
            await tx.posSale.update({ where: { id: sale.saleId }, data: { giftCardId: card.id, vatSatang: 0 } });
          }
          const txn = await tx.giftCardTxn.create({
            data: {
              tenantId: ctx.tenantId,
              giftCardId: card.id,
              type: "SELL",
              satang,
              balanceAfter: satang,
              refType: "PosSale",
              refId: sale.saleId,
              byUserId: ctx.actorUserId ?? actor.userId ?? null,
              idempotencyKey: key,
            },
          });
          if (book) await openNote(tx, txn, { book }); // native M5b ▸ เครื่องตายหลังรับเงินก่อนลงบัญชี = ยังรู้ว่าโค้ดรุ่นนี้ต้องลง (pending.ts) ◂
          await emitOutbox(tx, {
            tenantId: ctx.tenantId,
            type: "giftcard.sold",
            idempotencyKey: `giftcard.sold#${card.id}`,
            payload: {
              giftCardId: card.id,
              number,
              satang,
              buyerCustomerId,
              ownerCustomerId,
              saleId: sale.saleId,
              accountingLink: settings.accountingLink, // POS HF-GC ▸ H2(3): การตัดสินตอนขาย — consumer ตาข่ายลงบัญชีเฉพาะ true ◂
              vatTiming, // TAXOPT F1 ◂
            },
            systemId: ctx.systemId,
            unitId: input.unitId,
          });
          return { card, saleId: sale.saleId, number, pin, saleInput };
        },
        { timeout: 30_000, maxWait: 15_000 },
      );
    } catch (e) {
      if (!isUniqueViolation(e) || attempt >= SALE_TX_ATTEMPTS) throw e;
      const replay = await replayed(); // POS HF-GC ▸ ผลเดิม + ตาข่ายลงบัญชี ◂
      if (replay) return replay;
    }
  }
  const { card: newCard, saleInput: soldInput, saleId: soldSaleId } = created;
  await afterMoneyTaken(ctx.tenantId, `giftCardId=${newCard.id}`, () => pos.afterSaleCommitted(soldInput, soldSaleId)); // HF-TX ▸ ระบายคิว (+ ตัดสต็อกถ้ามี) หลัง commit ◂

  // ── บัญชี (D3) — เปิดสวิตช์ + ร้านเชื่อมบัญชีกับ POS แล้วเท่านั้น ──
  // POS HF-GC ▸ H2(a): ลงทันทีผ่านตัวช่วยเดียว (มติ §9 ข้อ 1 — เร็ว · ผลรูปเดิม) · พังตรงนี้ = consumer giftcard.sold / ขายซ้ำ ลงให้ภายหลัง ◂
  const accountingDocId = await afterMoneyTaken(ctx.tenantId, `giftCardId=${newCard.id}`, () => ensureGiftCardSalePosted(ctx.tenantId, newCard.id, { accountingLink: settings.accountingLink, justSold: true }));

  // POS HF-TX ▸ หมายเลข/PIN มาจากรอบที่ commit จริง (ออกใหม่ทุกรอบที่ลองซ้ำ) ◂
  return { giftCardId: created.card.id, number: created.number, pin: created.pin, saleId: created.saleId, expiresAt, accountingDocId };
}

// ───────────────────────── ทางเข้าแอปของพนักงาน (native M5b) ─────────────────────────

const lapsed = (card: { status: GiftCardStatus; expiresAt: Date | null }, now = new Date()): boolean =>
  card.status === "EXPIRED" || (!!card.expiresAt && card.expiresAt.getTime() <= now.getTime());

export type StaffCard = { id: string; number: string; ownerCustomerId: string | null; buyerCustomerId: string | null; saleId: string | null };

/** บัตรของ **ระบบสมาชิกนี้** จาก id หรือเลขบัตร (ไม่สนตัวพิมพ์) · ร้านอื่น/ระบบอื่น/ไม่มีจริง = null เหมือนกัน */
export async function staffCard(ctx: GiftCardCtx, ref: string): Promise<StaffCard | null> {
  const v = String(ref ?? "").trim();
  if (!v) return null;
  const card = await prisma.giftCard.findFirst({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, OR: [{ id: v }, { number: v.toUpperCase() }] } });
  if (!card) return null;
  return { id: card.id, number: card.number, ownerCustomerId: card.ownerCustomerId, buyerCustomerId: card.buyerCustomerId, saleId: card.saleId };
}

export type StaffBalanceDto = { numberMasked: string; balanceSatang: number; expiresAt: Date | null; status: GiftCardStatus; reloadable: boolean };

/** ยอดบัตรที่หน้าร้านเห็น: ไม่บอกว่าเป็นของใคร · เลยวันหมดอายุแต่งานประจำวันยังไม่กวาด = EXPIRED · `reloadable` = เงื่อนไขเดียวกับที่ `reload` ตรวจ */
export async function staffBalance(ctx: GiftCardCtx, number: string): Promise<StaffBalanceDto | null> {
  const n = String(number ?? "").trim().toUpperCase();
  const card = n ? await prisma.giftCard.findFirst({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, number: n } }) : null;
  if (!card) return null;
  const gone = lapsed(card);
  const { reloadable } = await getSettings(ctx);
  return {
    numberMasked: maskNumber(card.number),
    balanceSatang: card.balanceSatang,
    expiresAt: card.expiresAt,
    status: gone ? "EXPIRED" : card.status,
    reloadable: reloadable && !gone && card.kind === "GIFT" && card.vatTiming !== "SPECIFIED_SERVICE" && card.status !== "SUSPENDED",
  };
}

/**
 * คนนี้ออก PIN ใหม่ให้บัตรใบนี้ได้ไหม — PIN = สิทธิ์ใช้เงินในบัตร ⇒ คนที่ถูกจำกัดสาขา: เฉพาะบัตรที่ขายจากสาขาตน · ไม่ถูกจำกัด = ได้ทุกใบ
 * สาขาที่ขาย = สาขาของบิลขาย (`saleId` เขียนครั้งเดียวตอนขาย · โอน/รวมสมาชิก/เติมเงินไม่แตะ) · ไม่มีบิล = คนจำกัดสาขาออกไม่ได้
 * 🔴 ไม่ดูเจ้าของบัตรเลย (มติ 27 ธ.ค.): "คนของสาขาตน" ทำให้เกิดเองได้ด้วยบิล 1 บาทที่แนบสมาชิก หรือย้ายสาขาหลัก · ไม่ถามสวิตช์ "เห็นสมาชิกทุกสาขา"
 * ผู้เรียกตอบ "ไม่พบบัตร" เมื่อได้ false
 */
export async function mayReissuePin(ctx: GiftCardCtx, actor: MemberActor, card: { saleId: string | null }, db: Db = prisma): Promise<boolean> {
  if (!isUnitScoped(actor)) return true;
  const sale = card.saleId ? await db.posSale.findFirst({ where: { id: card.saleId, tenantId: ctx.tenantId }, select: { unitId: true } }) : null;
  return !!sale && coversUnit(actor, sale.unitId);
}

/** ระงับ · ปลดระงับ · โอนเจ้าของโดยพนักงาน (รอบ 16) = กฎสาขาเดียวกับการออก PIN: บัตรที่ขายจากสาขาตน · ไม่ใช่ = เหมือนไม่มีบัตรนี้ */
async function assertOwnCard(ctx: GiftCardCtx, actor: MemberActor, card: { saleId: string | null }): Promise<void> {
  if (!(await mayReissuePin(ctx, actor, card))) throw new GiftCardNotFoundError();
}

export type ReissuePinResult = { giftCardId: string; number: string; /** คืนครั้งเดียว — ยิงซ้ำด้วยคีย์เดิมได้ `null` */ pin: string | null };

/**
 * ออก PIN ใหม่ให้บัตรใบเดิม (ลูกค้าไม่ได้รับ/ทำหาย) — PIN เดิมใช้ไม่ได้ทันทีที่ commit · ล้างการล็อกจากการใส่ผิด · ยอดเงินไม่เปลี่ยน
 * ร่องรอย: รายการ ADJUST `refType: "PIN_REISSUE"` บนบัตร (ใคร เมื่อไร) + AuditLog (ใคร เหตุผล ช่องทาง) ในธุรกรรมเดียวกัน · ไม่เก็บ PIN ที่ไหน
 * 🔴 เขียน AuditLog ตรงใน `tx` ไม่ผ่าน `writeAudit` (ตัวนั้นกลืนข้อผิด): บันทึกว่าใครขอไม่ได้ = ไม่ออก PIN
 */
export async function reissuePin(ctx: GiftCardCtx, actor: MemberActor, input: { giftCardId: string; idempotencyKey: string; reason: string; /** ช่องทาง + เลขคำขอ (ลง audit) */ audit?: Record<string, unknown> }): Promise<ReissuePinResult> {
  assertManage(actor);
  const idem = String(input.idempotencyKey ?? "").trim();
  if (!idem) throw new GiftCardInputError("รายการนี้ไม่มีรหัสกันซ้ำ — เริ่มรายการใหม่อีกครั้ง");
  const key = pinKey(idem);
  return prisma.$transaction(async (tx) => {
    // ล็อกแถวก่อน: ออกพร้อมกันหลายเครื่องต่อคิวกัน ⇒ PIN ที่ใช้ได้มีตัวเดียวคือตัวล่าสุด
    await tx.$queryRaw`SELECT id FROM "GiftCard" WHERE id = ${input.giftCardId} AND "tenantId" = ${ctx.tenantId} FOR UPDATE`;
    const card = await tx.giftCard.findFirst({ where: { id: input.giftCardId, tenantId: ctx.tenantId, systemId: ctx.systemId } });
    if (!card || card.kind !== "GIFT" || !(await mayReissuePin(ctx, actor, card, tx))) throw new GiftCardNotFoundError();
    const done = await tx.giftCardTxn.findUnique({ where: { tenantId_idempotencyKey: { tenantId: ctx.tenantId, idempotencyKey: key } }, select: { id: true } });
    if (done) return { giftCardId: card.id, number: card.number, pin: null };
    if (card.status === "SUSPENDED") throw new GiftCardStateError("บัตรใบนี้ถูกระงับอยู่ — ปลดระงับก่อนจึงจะออก PIN ใหม่ได้");
    if (lapsed(card)) throw new GiftCardStateError("บัตรใบนี้หมดอายุแล้ว — ออก PIN ใหม่ไม่ได้");
    let pin = randomCode(6, DIGITS);
    while (sha256(`${card.number}:${pin}`) === card.pinHash) pin = randomCode(6, DIGITS);
    await tx.giftCard.update({ where: { id: card.id }, data: { pinHash: sha256(`${card.number}:${pin}`), pinFailedCount: 0, pinLockedUntil: null } });
    await tx.giftCardTxn.create({
      data: {
        tenantId: ctx.tenantId,
        giftCardId: card.id,
        type: "ADJUST",
        satang: 0,
        balanceAfter: card.balanceSatang,
        refType: "PIN_REISSUE",
        byUserId: ctx.actorUserId ?? actor.userId ?? null,
        idempotencyKey: key,
      },
    });
    await tx.auditLog.create({
      data: { tenantId: ctx.tenantId, actorType: "USER", actorId: ctx.actorUserId ?? actor.userId ?? null, action: "member.giftcard.manage", targetType: "GiftCard", targetId: card.id, after: { ...input.audit, reason: input.reason } },
    });
    return { giftCardId: card.id, number: card.number, pin };
  });
}

// ───────────────────────── ดูยอด ─────────────────────────

export type BalanceDto = {
  balanceSatang: number;
  expiresAt: Date | null;
  status: GiftCardStatus;
  ownerCustomerId: string | null;
};

/**
 * ยอดคงเหลือของบัตร — **ไม่ต้องใช้ PIN** (พนักงานต้องบอกลูกค้าได้ว่าเหลือเท่าไหร่โดยไม่ต้องขอรหัส)
 * ลูกค้าที่ล็อกอินเอง (`role: "CUSTOMER"`) ดูได้เฉพาะบัตรที่ตัวเองเป็นเจ้าของ
 */
export async function balance(
  ctx: GiftCardCtx,
  input: { number: string },
  actor?: MemberActor,
): Promise<BalanceDto | null> {
  const n = String(input?.number ?? "").trim().toUpperCase();
  if (!n) return null;
  const card = await prisma.giftCard.findFirst({ where: { tenantId: ctx.tenantId, number: n } });
  if (!card) return null;
  if (actor?.role === "CUSTOMER" && card.ownerCustomerId !== (actor.customerId ?? null)) {
    throw new GiftCardForbiddenError("บัตรใบนี้ไม่ได้อยู่ในชื่อของคุณ — ตรวจหมายเลขบนบัตรอีกครั้ง");
  }
  return {
    balanceSatang: card.balanceSatang,
    expiresAt: card.expiresAt,
    status: card.status,
    ownerCustomerId: card.ownerCustomerId,
  };
}

// ───────────────────────── ใช้บัตร ─────────────────────────

export type UseInput = {
  number: string;
  pin: string;
  satang: number;
  saleId: string;
  idempotencyKey: string;
};

export type UseResult = { txnId: string; balanceAfter: number };

/** งานที่ต้องทำหลังธุรกรรมของผู้เรียก commit แล้ว (บันทึกเตือน) — ผู้เปิดธุรกรรมสร้าง array ส่งลงมา แล้วเรียกทุกตัวเมื่อ commit สำเร็จ */
export type AfterCommit = (() => Promise<void>)[];

/**
 * ตัดยอดจากบัตร (POS/จอง/ออนไลน์เรียกตัวนี้)
 * `tx` = ให้ตัดยอดอยู่ใน transaction ของบิลผู้เรียก (บิล rollback = ยอดบัตรกลับมาเอง)
 * `after` = คู่กับ `tx`: บันทึกเตือนถูกฝากไว้ให้ผู้เรียกเขียนหลัง commit
 * 🔴 ส่ง `tx` โดยไม่ส่ง `after` = ที่นี่ไม่รู้ผลของธุรกรรมผู้เรียก จึงเขียนบันทึกทันที — บิลย้อนทีหลัง บันทึกจะยังอยู่ (รหัสรายการในบันทึกจะหาไม่เจอ)
 */
export async function use(ctx: GiftCardCtx, input: UseInput, tx?: Tx, after?: AfterCommit): Promise<UseResult> {
  const idem = String(input.idempotencyKey ?? "").trim();
  if (!idem) throw new GiftCardInputError("รายการนี้ไม่มีรหัสกันซ้ำ — เริ่มรายการใหม่อีกครั้ง");
  const key = `giftcard-use-${idem}`;
  const done = await prisma.giftCardTxn.findUnique({
    where: { tenantId_idempotencyKey: { tenantId: ctx.tenantId, idempotencyKey: key } },
  });
  if (done) return { txnId: done.id, balanceAfter: done.balanceAfter };

  const now = new Date();
  let card = await loadByNumber(ctx, input.number);
  assertUsable(card, now);
  await verifyPin(card, input.pin);
  if (await settleSaleBeforeUse(card.id, card)) card = await loadByNumber(ctx, input.number); // native M5b ▸ การขายลงไม่ครบ = ลงให้ครบก่อน ◂

  const satang = positiveSatang(input.satang, "ยอดที่ตัดจากบัตร");
  if (satang > card.balanceSatang) {
    throw new GiftCardStateError(
      `ยอดในบัตรเหลือ ${(card.balanceSatang / 100).toLocaleString("th-TH")} บาท ไม่พอสำหรับยอด ${(satang / 100).toLocaleString("th-TH")} บาท — ตัดเท่าที่เหลือแล้วรับส่วนต่างด้วยวิธีอื่น`,
    );
  }

  const settings = await getSettings(ctx);
  const posSystemId = await posSystemIdOf(ctx, card);
  // TAXOPT-REVIEW ข้อ 14 ▸ บัตร SS ใช้ผ่านจุดขายของสมุดอื่นไม่ได้ (ก่อนตัดยอด · ร้านสมุดเดียว = ผ่าน) ◂
  if (carriesSaleVat(card) && !(await sameBookAsSale(prisma, card, ctx.posSystemId))) throw new GiftCardStateError(SS_CROSS_BOOK_MSG);
  // TAXOPT2 ▸ บัตรแลกบริการที่ขายก่อนจด VAT + สมุดที่ใช้จด VAT + ยังไม่เลือก ⇒ ปฏิเสธก่อนตัดยอด (ตรวจซ้ำใต้ล็อกแถวบัตรข้างล่าง) ◂
  const useRateBp = isPreRegServiceCard(card) && posSystemId ? await account.posBookVatRateBp(ctx.tenantId, posSystemId) : 0;
  if (preRegBlocked(card, useRateBp)) throw new GiftCardStateError(PRE_REG_DECISION_MSG);
  // TAXOPT2 REVIEW-FIX S1 ▸ "ไม่คิด VAT" ใช้ได้เฉพาะจุดขายของสมุดที่ขายบัตร (ตรวจก่อนตัดยอด + ซ้ำใต้ล็อกเพราะการเลือกเปลี่ยนได้) ◂
  const preRegSameBook = useRateBp > 0 ? await sameBookAsSale(prisma, card, posSystemId) : true;
  if (useRateBp > 0 && preRegNoVat(card) && !preRegSameBook) throw new GiftCardStateError(SS_CROSS_BOOK_MSG);

  const res = await withTx(tx, async (db) => {
    // 🔴 ตัดยอดด้วยคำสั่งเดียว + เงื่อนไข `gte` — สองเครื่อง POS ตัดพร้อมกันไม่ทำให้ยอดติดลบ
    const upd = await db.giftCard.updateMany({
      where: { id: card.id, status: "ACTIVE", balanceSatang: { gte: satang } },
      data: { balanceSatang: { decrement: satang } },
    });
    if (upd.count === 0) {
      throw new GiftCardStateError("ยอดในบัตรถูกใช้ไปก่อนหน้านี้แล้ว — ตรวจยอดคงเหลือแล้วทำรายการใหม่");
    }
    // POS HF-GC ▸ H1: ยอดหลังตัด = อ่านจากแถวที่ธุรกรรมนี้ล็อกอยู่ (หลัง updateMany) — ไม่ใช่ยอดที่อ่านก่อนธุรกรรม
    //   (สองเครื่องตัดพร้อมกัน: ยอดในคอลัมน์ถูกเพราะ decrement แต่ balanceAfter บนรายการ/ที่คืนไปซ้ำกัน) ◂
    const after = (await db.giftCard.findUniqueOrThrow({ where: { id: card.id }, select: { balanceSatang: true } })).balanceSatang;
    if (after === 0) await db.giftCard.update({ where: { id: card.id }, data: { status: "DEPLETED" } });
    // TAXOPT F1 ▸ ส่วนภาษีที่การใช้ครั้งนี้ปล่อย (ยอดก่อนตัด = after + satang · แถวถูกล็อกโดย updateMany แล้ว) ◂
    //   TAXOPT-REVIEW ข้อ 1+2 ▸ ตัวตัดสินเดียว อ่านจากแถวที่ล็อกแล้ว (ตาข่ายลงบัญชีขายตัดสินใต้ล็อกเดียวกัน) ◂
    const locked = await db.giftCard.findUniqueOrThrow({ where: { id: card.id }, select: { tenantId: true, saleId: true, vatTiming: true, saleVatSatang: true, accountingDocId: true, preRegUseVat: true } });
    if (await saleHalfPosted(db, card.id, locked)) throw new GiftCardUnbookedError(SALE_POSTING_MSG); // native M5b ▸ ใต้ล็อก ◂
    const unbooked = await unbookedSaleBlock(db, card.id, locked, settings.accountingLink, posSystemId);
    if (unbooked) throw new GiftCardUnbookedError(unbooked); // native M5b รอบแก้ที่หก ▸ ห้าม "ใช้สำเร็จแต่ไม่มีอะไรลงสมุด" ◂
    if (preRegBlocked(locked, useRateBp)) throw new GiftCardStateError(PRE_REG_DECISION_MSG); // TAXOPT2 ▸ ใต้ล็อก ◂
    const noVatUse = useRateBp > 0 && preRegNoVat(locked); // TAXOPT2 ▸ ไม่มี VAT ตอนใช้ (Dr 2110 / Cr รายได้ เต็มยอด) ◂
    if (noVatUse && !preRegSameBook) throw new GiftCardStateError(SS_CROSS_BOOK_MSG); // TAXOPT2 REVIEW-FIX S1 ▸ ใต้ล็อก ◂
    // TAXOPT2 REVIEW-FIX N1/N5 ▸ เครื่องหมายของการใช้ครั้งนี้ (สมุดที่จด VAT เท่านั้น): การคิด VAT ที่ใช้จริง — ล็อกการเลือก/คืนเงิน/ลงบัญชีอ่านจากนี่ ◂
    const preRegMark = useRateBp > 0 && isPreRegServiceCard(locked) ? locked.preRegUseVat : null;
    const ssUse = carriesSaleVat(locked);
    // native M5b ▸ การขายเพิ่งลงครบระหว่างที่เรารอล็อก: ด่านข้ามสมุดข้างบนอ่านตอนยังไม่ผูก ◂
    if (ssUse && !carriesSaleVat(card) && !(await sameBookAsSale(db, card, ctx.posSystemId))) throw new GiftCardStateError(SS_CROSS_BOOK_MSG);
    const vatSatang = ssUse
      ? prepaidVatOnUse({ initialSatang: card.initialSatang, balanceSatang: after + satang, saleVatSatang: locked.saleVatSatang, releasedVatSatang: await releasedVatOf(db, card.id) }, satang)
      : 0;

    const txn = await db.giftCardTxn.create({
      data: {
        tenantId: ctx.tenantId,
        giftCardId: card.id,
        type: "USE",
        satang,
        vatSatang, // TAXOPT F1 ◂
        ...(preRegMark ? { preRegUseVat: preRegMark } : {}), // TAXOPT2 REVIEW-FIX ◂
        balanceAfter: after,
        refType: "PosSale",
        refId: input.saleId ?? null,
        byUserId: ctx.actorUserId ?? null,
        idempotencyKey: key,
      },
    });
    await emitOutbox(db as Tx, {
      tenantId: ctx.tenantId,
      type: "giftcard.used",
      idempotencyKey: `giftcard.used#${txn.id}`,
      payload: {
        giftCardId: card.id,
        number: card.number,
        satang,
        saleId: input.saleId ?? null,
        balanceAfter: after,
        ownerCustomerId: card.ownerCustomerId,
      },
      systemId: ctx.systemId,
    });
    // native M5b รอบแก้ที่หก ▸ บัตรที่พาภาษีขาย: ลงการใช้ในธุรกรรมเดียวกับการตัดยอด — ลงแล้วล้ม = ไม่ตัดยอด (เดิมลงหลัง commit แล้วล้ม = ใช้ไปแล้วแต่ไม่มีในสมุดตลอดไป)
    //   จุดขายไม่ได้ผูกสมุดแล้ว = บัญชีไม่โยน แต่ไม่ลงอะไร (`unlinked`): การใช้ยังสำเร็จ และบันทึก WARN ท้ายฟังก์ชัน ◂
    let posting: account.GiftCardPostResult | null = null;
    if (ssUse && settings.accountingLink && posSystemId) {
      try {
        posting = await account.postGiftCardUse({ tenantId: ctx.tenantId, sourceSystemId: posSystemId, refId: txn.id, occurredAt: now, satang, prepaidVatSatang: vatSatang }, db as Tx);
      } catch (e) {
        throw new GiftCardUnbookedError(useUnpostedMessage(e));
      }
    }
    return { txnId: txn.id, balanceAfter: after, ssUse, noVatUse, saleBooked: !!locked.accountingDocId, posting };
  });

  // บัญชี: รับรู้รายได้ตอน "ใช้" — เฉพาะบัตรที่ **ขายตอนสวิตช์เปิด** (มี accountingDocId) และสวิตช์ยังเปิดอยู่
  let posting = res.posting;
  if (settings.accountingLink && res.saleBooked && !res.ssUse && posSystemId) { // native M5b ▸ ค่าใต้ล็อก (เดิมอ่านก่อนล็อก ⇒ การขายที่เพิ่งลงเสร็จพอดี = การใช้ไม่ลงบัญชี) ◂
    posting = await account.postGiftCardUse(
      {
        tenantId: ctx.tenantId,
        sourceSystemId: posSystemId,
        refId: res.txnId,
        occurredAt: now,
        satang,
        ...(res.noVatUse ? { prepaidVatSatang: 0 } : {}), // TAXOPT F1 ▸ บัตรที่พาภาษีขาย = ลงในธุรกรรมข้างบนแล้ว ◂ · TAXOPT2 ▸ NO_VAT = เต็มยอด ไม่มี 2200 ◂
      },
      tx,
    );
  }
  // native M5b รอบแก้ที่หก ข ▸ การขายอยู่ในสมุดแต่การใช้ไม่ถูกลง ⇒ 2110 ค้างเกินจริง ไม่มีใครลงให้ย้อนหลัง — ต้องมีบันทึกให้ตามได้ (`posted-before` = ลงแล้ว หรือยอดสุทธิ 0) ◂
  if (posting?.reason === "unlinked") {
    const warn = () => logOps("WARN", "giftcard-use-post", "บัตรกำนัลถูกใช้แล้วแต่ไม่ได้ลงบัญชีการใช้ เพราะจุดขายไม่ได้ผูกสมุดบัญชี — ให้ผู้ทำบัญชีลงรายการนี้เอง", { tenantId: ctx.tenantId, detail: `txnId=${res.txnId} giftCardId=${card.id} satang=${satang}` });
    if (tx && after) after.push(warn);
    else await warn();
  }
  return { txnId: res.txnId, balanceAfter: res.balanceAfter };
}

// ───────────────────────── เติมเงิน ─────────────────────────

export type ReloadInput = {
  number: string;
  satang: number;
  payMethods: { type: PosPayType; amountSatang: number }[];
  unitId: string;
  /** native M5b (ทางเข้าแอป) — บัตรที่เลยวันหมดอายุแต่งานประจำวันยังไม่กวาด = เติมไม่ได้ (ไม่งั้นเงินที่เพิ่งเติมหายตอนกวาด) · ไม่ส่ง = เดิม */
  refuseLapsed?: boolean;
  idempotencyKey: string;
};

// POS HF-TX ▸ ตัวคืนผลเดิมของการเติมเงิน (แยกจากด่านทางเข้าเดิม) — ใช้ซ้ำในทางลองใหม่หลัง P2002 ◂
/**
 * native M5b — ลงบัญชีรับล่วงหน้าของการ **เติมเงิน** หนึ่งรายการที่เปิดแถวช่วยจำไว้ (ลงซ้ำไม่ได้ — คีย์ต่อรายการ) · ไม่มีแถวช่วยจำ = ลงแล้ว/ไม่ต้องลง
 * ใช้ 4 ทาง: หลังเติมสำเร็จ (`justReloaded` — ลงทันที) · ส่งรหัสเดิมซ้ำ · งานรายวัน · คนสั่งลง (สามทางหลังลงเฉพาะสถานะ `auto` ของ `pending.ts`) · คืน true = ไม่ค้างแล้ว
 */
export async function postReload(tenantId: string, txnId: string, { justReloaded = false }: { justReloaded?: boolean } = {}): Promise<boolean> {
  const t = await prisma.giftCardTxn.findFirst({ where: { id: txnId, tenantId, type: "RELOAD" } });
  if (!t) return true;
  const sale = t.refId ? await prisma.posSale.findFirst({ where: { id: t.refId, tenantId }, select: { id: true, systemId: true } }) : null;
  const pays = sale ? await prisma.posPayment.findMany({ where: { tenantId, saleId: sale.id }, select: { type: true, amountSatang: true }, orderBy: { id: "asc" } }) : [];
  let out: "done" | "held" | PostReason;
  try {
    // ตัดสิน + ลง + ลบแถวช่วยจำ ใต้ล็อกแถวบัตรในธุรกรรมเดียว ⇒ คนกด "ไม่ต้องลง" พร้อมกัน = เกิดอย่างใดอย่างหนึ่ง
    out = await prisma.$transaction(
      async (tx) => {
        const card = await lockCard(tx, t.giftCardId);
        const note = await noteOf(tenantId, txnId, tx);
        if (!note || note.hold === "OFF") return "done";
        if (note.hold === "DISMISSED") return "held";
        const [bill] = sale ? await tx.$queryRaw<{ status: string }[]>`SELECT status::text AS status FROM "PosSale" WHERE id = ${sale.id} FOR SHARE` : [];
        if (!sale || bill?.status !== "PAID") {
          await clearNote(tenantId, txnId, tx); // บิลเติมถูกยกเลิก = ไม่มีเงินให้ลง
          return "done";
        }
        if (await receiptEntryId(tenantId, "GiftCardTxn", t.id)) {
          await clearNote(tenantId, txnId, tx);
          return "done";
        }
        const [open] = await pendingReloads(Prisma.sql`t.id = ${t.id}`, Prisma.sql`true LIMIT 1`, { fresh: justReloaded, db: tx });
        if (open?.state !== "auto") return "held"; // ก่อนจุดตัด · รอคนตัดสิน · จุดขายย้ายสมุด
        if (!card?.accountingDocId) return "waiting_sale"; // หนี้สินของบัตรยังไม่เกิดในสมุด — การขายต้องลงก่อน
        const res = await account.postGiftCardSale(
          { tenantId, sourceSystemId: sale.systemId, refType: "GiftCardTxn", refId: t.id, occurredAt: t.createdAt, satang: t.satang, payMethods: pays.map((p) => ({ channel: accountChannel(p.type), amountSatang: p.amountSatang })) },
          tx,
        );
        if (res.reason === "unlinked") return "book_unlinked";
        await clearNote(tenantId, txnId, tx);
        return "done";
      },
      { timeout: 30_000, maxWait: 15_000 },
    );
  } catch (e) {
    // 🔴 ชนค่าไม่ซ้ำ ≠ ลงแล้ว (เลขที่ใบสำคัญก็ชนได้) — ลบแถวช่วยจำเฉพาะเมื่อมีใบสำคัญของรายการนี้จริง
    const clash = isUniqueViolation(e);
    if (clash && (await receiptEntryId(tenantId, "GiftCardTxn", t.id))) {
      await clearNote(tenantId, txnId);
      return true;
    }
    await noteFailure(t, clash ? "temporary" : e);
    throw e;
  }
  if (out === "done") return true;
  if (out !== "held") await noteFailure(t, out);
  return false;
}

/** เติมด้วยคีย์นี้ไปแล้ว → ผลเดิม · ยังไม่มี = null — ใช้ทั้งตอนเข้า และตอนลองใหม่หลัง P2002 */
async function reloadReplay(tenantId: string, key: string): Promise<{ txnId: string; saleId: string; balanceAfter: number } | null> {
  const done = await prisma.giftCardTxn.findUnique({
    where: { tenantId_idempotencyKey: { tenantId, idempotencyKey: key } },
  });
  return done ? { txnId: done.id, saleId: done.refId ?? "", balanceAfter: done.balanceAfter } : null;
}

export async function reload(
  ctx: GiftCardCtx,
  actor: MemberActor,
  input: ReloadInput,
): Promise<{ txnId: string; saleId: string; balanceAfter: number }> {
  assertSell(actor);
  const idem = String(input.idempotencyKey ?? "").trim();
  if (!idem) throw new GiftCardInputError("รายการนี้ไม่มีรหัสกันซ้ำ — เริ่มรายการใหม่อีกครั้ง");
  const key = reloadKey(idem);
  const done = await reloadReplay(ctx.tenantId, key);
  if (done) {
    await afterMoneyTaken(ctx.tenantId, `giftCardTxnId=${done.txnId}`, () => postReload(ctx.tenantId, done.txnId));
    return done;
  }

  const settings = await getSettings(ctx);
  if (!settings.reloadable) {
    throw new GiftCardStateError("ร้านปิดการเติมเงินเข้าบัตรกำนัลไว้ — เปิดที่หน้าตั้งค่าบัตรกำนัลก่อน");
  }
  if (!ctx.posSystemId) {
    throw new GiftCardStateError("ยังไม่ได้ผูกระบบขายหน้าร้าน (POS) กับระบบสมาชิก — ผูกก่อนจึงจะรับเงินเติมบัตรได้");
  }
  const card = await loadByNumber(ctx, input.number);
  if (card.vatTiming === "SPECIFIED_SERVICE") throw new GiftCardStateError(SPECIFIED_SERVICE_RELOAD_MSG); // TAXOPT F1 ◂
  if (card.status === "SUSPENDED") {
    throw new GiftCardStateError("บัตรใบนี้ถูกระงับอยู่ — ปลดระงับก่อนจึงจะเติมเงินได้");
  }
  if (card.status === "EXPIRED" || (input.refuseLapsed && lapsed(card))) {
    throw new GiftCardStateError("บัตรใบนี้หมดอายุแล้ว — ออกบัตรใบใหม่ให้ลูกค้าแทนการเติมเงิน");
  }

  const satang = positiveSatang(input.satang, "ยอดที่เติมเข้าบัตร");
  const payMethods = input.payMethods ?? [];
  assertSalePayTypes(payMethods); // S3-H3 ◂
  const paid = payMethods.reduce((n, p) => n + (Number(p.amountSatang) || 0), 0);
  if (paid !== satang) {
    throw new GiftCardInputError(
      `ยอดที่รับชำระ (${(paid / 100).toLocaleString("th-TH")} บาท) ไม่เท่ากับยอดที่เติม (${(satang / 100).toLocaleString("th-TH")} บาท) — แก้ยอดให้ตรงกันก่อน`,
    );
  }
  const posSystemId = ctx.posSystemId;
  // ลงบัญชีการเติมไหม ตัดสินตอนรับเงิน: ร้านเปิดลงบัญชี · จุดขายเชื่อมสมุดอยู่ · การขายของบัตรใบนี้ลงแล้วหรือยังค้าง (เกณฑ์เดียวกับตัวกวาด — `pending.ts`)
  //   บัตรที่ขายตอนปิดลงบัญชี/ตอนจุดขายยังไม่เชื่อมสมุด = การขายไม่มีวันถูกลง ⇒ ไม่ลงตลอดอายุบัตร และไม่เปิดรายการค้าง
  //   ร้านปิดลงบัญชีอยู่ทั้งที่การขายอยู่ในสมุด = จดไว้ว่าตั้งใจไม่ลง (ไม่งั้นแยกไม่ออกจากการเติมที่หาย)
  const saleInBook = (await salePostingOf(ctx.tenantId, card.id)) !== null;
  const book = settings.accountingLink && saleInBook ? await account.posBookId(ctx.tenantId, posSystemId) : null;

  const saleInput: pos.CreateSaleInput = {
    tenantId: ctx.tenantId,
    unitId: input.unitId,
    systemId: posSystemId,
    sourceModule: "MEMBER",
    sourceId: idem,
    idempotencyKey: key,
    lines: [{ name: `Gift Card ${card.number} (เติมเงิน)`, qty: 1, unitPriceSatang: satang }],
    payMethods: payMethods.map((p) => ({ type: p.type, amountSatang: p.amountSatang })),
  };
  // HF-TX ▸ switched: createSale(…, callerTx(tx)) (xid เดียวกับบัตร/รายการบัตร) · งานหลัง commit = pos.afterSaleCommitted หลังธุรกรรม ·
  //   P2002 ⇒ ลองใหม่ทั้งก้อน ≤ 3 รอบ (คีย์ถูกบันทึกแล้ว = ผลเดิม) ◂
  let res: { txnId: string; saleId: string; balanceAfter: number } | null = null;
  for (let attempt = 1; !res; attempt++) {
    try {
      res = await prisma.$transaction(
        async (tx) => {
          const sale = await pos.createSale(saleInput, callerTx(tx));
          // POS P1.6 R4 H4: บิลขาย/เติมบัตรไม่ลงบัญชีขาย (consumer ข้ามบิลที่มี giftCardId) ⇒ VAT บนบิลต้องเป็น 0 ให้ตรงสมุด
          await tx.posSale.update({ where: { id: sale.saleId }, data: { giftCardId: card.id, vatSatang: 0 } });
          // POS HF-GC ▸ H1: balanceAfter = ผลของ increment ในธุรกรรมนี้ (แถวถูกล็อกแล้ว) — เดิม `card.balanceSatang + satang`
          //   จากการอ่านก่อนธุรกรรม ⇒ เติมพร้อมกันได้ balanceAfter ซ้ำกันทุกแถว (คอลัมน์ยอดถูก แต่ร่องรอยผิด) ◂
          // POS HF-GC2 ▸ F3: เขียนเฉพาะบัตรที่ยัง ACTIVE/DEPLETED (เงื่อนไขอยู่ในคำสั่งเขียน — ด่านก่อนธุรกรรมอ่านแถวเก่า)
          //   เดิม `update` ไม่มีเงื่อนไขสถานะ ⇒ การระงับ/หมดอายุที่ commit ระหว่างด่านกับคำสั่งนี้ถูกลบทิ้งเงียบ (บัตรกลับเป็น ACTIVE + ยอดเติม)
          //   ไม่ตรง = โยน GiftCardStateError ในธุรกรรมนี้ ⇒ บิล createSale (callerTx) rollback ไปด้วย ◂
          const upd = await tx.giftCard.updateMany({
            where: { id: card.id, status: { in: ["ACTIVE", "DEPLETED"] } },
            data: { balanceSatang: { increment: satang }, status: "ACTIVE" },
          });
          if (upd.count === 0) {
            const cur = await tx.giftCard.findUnique({ where: { id: card.id }, select: { status: true } });
            throw new GiftCardStateError(
              cur?.status === "SUSPENDED"
                ? "บัตรใบนี้ถูกระงับอยู่ — ปลดระงับก่อนจึงจะเติมเงินได้"
                : "บัตรใบนี้หมดอายุแล้ว — ออกบัตรใบใหม่ให้ลูกค้าแทนการเติมเงิน",
            );
          }
          // POS HF-GC ▸ H1 (คงเดิมหลัง HF-GC2): ยอดหลังเติม = อ่านจากแถวที่ธุรกรรมนี้ล็อกอยู่ (หลัง updateMany · แบบเดียวกับ use) ◂
          const after = (await tx.giftCard.findUniqueOrThrow({ where: { id: card.id }, select: { balanceSatang: true } })).balanceSatang;
          const txn = await tx.giftCardTxn.create({
            data: {
              tenantId: ctx.tenantId,
              giftCardId: card.id,
              type: "RELOAD",
              satang,
              balanceAfter: after,
              refType: "PosSale",
              refId: sale.saleId,
              byUserId: ctx.actorUserId ?? actor.userId ?? null,
              idempotencyKey: key,
            },
          });
          if (saleInBook && !settings.accountingLink) await openNote(tx, txn, { hold: "OFF" });
          if (book) await openNote(tx, txn, { book }); // เครื่องตายหลังรับเงินก่อนลงบัญชี = ยังรู้ว่าต้องลง
          return { txnId: txn.id, saleId: sale.saleId, balanceAfter: after };
        },
        { timeout: 30_000, maxWait: 15_000 },
      );
    } catch (e) {
      if (!isUniqueViolation(e) || attempt >= SALE_TX_ATTEMPTS) throw e;
      const replay = await reloadReplay(ctx.tenantId, key);
      if (replay) return replay;
    }
  }
  const { txnId, saleId } = res;
  await afterMoneyTaken(ctx.tenantId, `giftCardTxnId=${txnId}`, () => pos.afterSaleCommitted(saleInput, saleId)); // HF-TX ▸ ระบายคิว (+ ตัดสต็อกถ้ามี) หลัง commit ◂

  if (book) await afterMoneyTaken(ctx.tenantId, `giftCardTxnId=${txnId} (เติมเงิน ${satang} สตางค์)`, () => postReload(ctx.tenantId, txnId, { justReloaded: true }));
  return res;
}

// ───────────────────────── โอนเจ้าของ ─────────────────────────

export async function transfer(
  ctx: GiftCardCtx,
  actor: MemberActor,
  input: { number: string; pin: string; toCustomerId: string },
): Promise<{ ok: true; ownerCustomerId: string }> {
  const settings = await getSettings(ctx);
  if (!settings.transferable) {
    throw new GiftCardStateError("ร้านปิดการโอนเจ้าของบัตรกำนัลไว้ — เปิดที่หน้าตั้งค่าบัตรกำนัลก่อน");
  }
  const card = await loadByNumber(ctx, input.number);

  // ลูกค้าโอนบัตรของตัวเองได้ · พนักงานโอนแทนต้องมีสิทธิ์ดูแลบัตรกำนัล
  if (actor.role === "CUSTOMER") {
    if (!actor.customerId || card.ownerCustomerId !== actor.customerId) {
      throw new GiftCardForbiddenError("บัตรใบนี้ไม่ได้อยู่ในชื่อของคุณ จึงโอนให้คนอื่นไม่ได้");
    }
  } else {
    assertManage(actor);
    await assertOwnCard(ctx, actor, card);
  }

  assertUsable(card);
  await verifyPin(card, input.pin);

  const to = String(input.toCustomerId ?? "");
  if (!to) throw new GiftCardInputError("ยังไม่ได้เลือกผู้รับโอน — ค้นหาสมาชิกที่จะรับบัตรก่อน");
  if (to === card.ownerCustomerId) {
    throw new GiftCardInputError("บัตรใบนี้อยู่ในชื่อของคนนี้อยู่แล้ว — เลือกผู้รับคนอื่น");
  }
  await assertMember(ctx, to, "ผู้รับโอนที่เลือก");

  await prisma.$transaction(async (tx) => {
    const upd = await tx.giftCard.update({ where: { id: card.id }, data: { ownerCustomerId: to }, select: { balanceSatang: true } }); // POS HF-GC ▸ H1: ยอดจากแถวที่ล็อก ◂
    await tx.giftCardTxn.create({
      data: {
        tenantId: ctx.tenantId,
        giftCardId: card.id,
        type: "TRANSFER",
        satang: 0,
        balanceAfter: upd.balanceSatang,
        refType: "Customer",
        refId: to,
        byUserId: ctx.actorUserId ?? actor.userId ?? null,
        idempotencyKey: `giftcard-transfer-${card.id}-${to}-${Date.now()}`,
      },
    });
  });
  return { ok: true, ownerCustomerId: to };
}

// ───────────────────────── ระงับ / ปลดระงับ ─────────────────────────

export async function suspend(
  ctx: GiftCardCtx,
  actor: MemberActor,
  input: { number: string; reason?: string | null },
): Promise<{ ok: true }> {
  assertManage(actor);
  const card = await loadByNumber(ctx, input.number);
  await assertOwnCard(ctx, actor, card);
  if (card.status === "SUSPENDED") return { ok: true };
  await prisma.$transaction(async (tx) => {
    const upd = await tx.giftCard.update({ where: { id: card.id }, data: { status: "SUSPENDED" }, select: { balanceSatang: true } }); // POS HF-GC ▸ H1: ยอดจากแถวที่ล็อก ◂
    await tx.giftCardTxn.create({
      data: {
        tenantId: ctx.tenantId,
        giftCardId: card.id,
        type: "ADJUST",
        satang: 0,
        balanceAfter: upd.balanceSatang,
        refType: "SUSPEND",
        refId: input.reason ? String(input.reason).slice(0, 200) : null,
        byUserId: ctx.actorUserId ?? actor.userId ?? null,
        idempotencyKey: `giftcard-suspend-${card.id}-${Date.now()}`,
      },
    });
  });
  return { ok: true };
}

export async function unsuspend(
  ctx: GiftCardCtx,
  actor: MemberActor,
  input: { number: string },
): Promise<{ ok: true; status: GiftCardStatus }> {
  assertManage(actor);
  const card = await loadByNumber(ctx, input.number);
  await assertOwnCard(ctx, actor, card);
  if (card.status !== "SUSPENDED") return { ok: true, status: card.status };
  // ปลดระงับแล้วกลับไปสถานะที่ "ควรจะเป็น" ตามยอดคงเหลือ (ยอด 0 = ใช้หมด ไม่ใช่พร้อมใช้)
  const status: GiftCardStatus = card.balanceSatang > 0 ? "ACTIVE" : "DEPLETED";
  await prisma.$transaction(async (tx) => {
    const upd = await tx.giftCard.update({ where: { id: card.id }, data: { status }, select: { balanceSatang: true } }); // POS HF-GC ▸ H1: ยอดจากแถวที่ล็อก ◂
    await tx.giftCardTxn.create({
      data: {
        tenantId: ctx.tenantId,
        giftCardId: card.id,
        type: "ADJUST",
        satang: 0,
        balanceAfter: upd.balanceSatang,
        refType: "UNSUSPEND",
        byUserId: ctx.actorUserId ?? actor.userId ?? null,
        idempotencyKey: `giftcard-unsuspend-${card.id}-${Date.now()}`,
      },
    });
  });
  return { ok: true, status };
}

// ───────────────────────── คืนยอด (void บิลที่ใช้บัตร) ─────────────────────────

export async function refundUse(
  ctx: GiftCardCtx,
  input: { txnId: string },
): Promise<{ refunded: boolean; txnId?: string; balanceAfter?: number }> {
  const src = await prisma.giftCardTxn.findFirst({
    where: { id: String(input.txnId ?? ""), tenantId: ctx.tenantId },
    include: { giftCard: true },
  });
  if (!src) throw new GiftCardNotFoundError("ไม่พบรายการใช้บัตรที่จะคืนยอด — ตรวจเลขรายการอีกครั้ง");
  if (src.type !== "USE") {
    throw new GiftCardInputError("คืนยอดได้เฉพาะรายการที่ตัดยอดจากบัตร — รายการนี้เป็นรายการชนิดอื่น");
  }
  const key = `giftcard-refund-${src.id}`;
  const card = src.giftCard;
  // audit 1214 R2 กลาง 19 ▸ กลับรายการบัญชีของการใช้ครั้งนั้น — idempotent (ไม่มี JV/กลับแล้ว = ไม่ทำอะไร) · เรียกทั้งตอนคืนครั้งแรกและตอนเรียกซ้ำ
  //   (เดิมคืนยอดสำเร็จแล้วการกลับรายการล้มครั้งเดียว ⇒ เรียกซ้ำเจอแถว REFUND แล้วคืนเร็ว ⇒ รายได้ไม่ถูกกลับตลอดไป) ◂
  const reverseUsePosting = async () => {
    if (!card.accountingDocId) return;
    const posSystemId = await posSystemIdOf(ctx, card);
    if (!posSystemId) return;
    await account.reverseGiftCardPosting({
      tenantId: ctx.tenantId,
      sourceSystemId: posSystemId,
      refType: "GiftCardTxn",
      refId: src.id,
      reason: "คืนยอดบัตรกำนัล (ยกเลิกบิล)",
    });
  };
  const done = await prisma.giftCardTxn.findUnique({
    where: { tenantId_idempotencyKey: { tenantId: ctx.tenantId, idempotencyKey: key } },
  });
  if (done) {
    await reverseUsePosting();
    return { refunded: false, txnId: done.id, balanceAfter: done.balanceAfter };
  }

  const res = await prisma.$transaction(async (tx) => {
    // POS HF-GC ▸ H1: ยอด/สถานะหลังคืน = แถวที่ธุรกรรมนี้ล็อก (ผลของ increment) — เดิมอ่านก่อนธุรกรรม ⇒ คืนพร้อมการใช้/คืนอีกใบ
    //   ได้ balanceAfter ผิด และบัตรที่เพิ่งถูกใช้จนหมดระหว่างนั้นค้าง DEPLETED ทั้งที่มียอด ◂
    await tx.$queryRaw`SELECT id FROM "GiftCard" WHERE id = ${card.id} FOR UPDATE`; // TAXOPT F1 ▸ ภาษีที่คืนเข้าบัตร = ของรายการใช้นั้นเต็ม ◂
    const upd = await tx.giftCard.update({
      where: { id: card.id },
      data: { balanceSatang: { increment: src.satang } },
      select: { balanceSatang: true, status: true },
    });
    const after = upd.balanceSatang;
    // บัตรที่ใช้จนหมด (DEPLETED) กลับมาใช้ได้เมื่อคืนยอด · บัตรที่ถูกระงับ/หมดอายุ คงสถานะเดิม
    if (upd.status === "DEPLETED") await tx.giftCard.update({ where: { id: card.id }, data: { status: "ACTIVE" } });
    const txn = await tx.giftCardTxn.create({
      data: {
        tenantId: ctx.tenantId,
        giftCardId: card.id,
        type: "REFUND",
        satang: src.satang,
        vatSatang: src.vatSatang, // TAXOPT F1 ◂
        balanceAfter: after,
        refType: "GiftCardTxn",
        refId: src.id,
        byUserId: ctx.actorUserId ?? null,
        idempotencyKey: key,
      },
    });
    return { txnId: txn.id, balanceAfter: after };
  });

  // บัญชี: กลับรายการ "รับรู้รายได้" ของการใช้ครั้งนั้น (ไม่มี JV = ไม่มีอะไรกลับ · เรียกซ้ำได้)
  await reverseUsePosting();
  return { refunded: true, ...res };
}

/**
 * คืนยอดของ **ทุกรายการใช้บัตรในบิลใบหนึ่ง** (บิลถูก void) — ผู้เรียกรู้แค่ `saleId`
 * (M2.7 `member.releaseOnVoid` → M2.8 consumer `pos.sale.voided`) · idempotent ตาม `refundUse`
 */
export async function refundUsesForSale(
  ctx: GiftCardCtx,
  input: { saleId: string },
): Promise<{ refunded: number }> {
  const saleId = String(input?.saleId ?? "").trim();
  if (!saleId) return { refunded: 0 };
  const uses = await prisma.giftCardTxn.findMany({
    where: { tenantId: ctx.tenantId, type: "USE", refType: "PosSale", refId: saleId },
    select: { id: true },
    orderBy: { createdAt: "asc" },
  });
  let refunded = 0;
  for (const u of uses) {
    const res = await refundUse(ctx, { txnId: u.id });
    if (res.refunded) refunded += 1;
  }
  return { refunded };
}

// ───────────────────────── หมดอายุ (cron รายวัน) ─────────────────────────

/**
 * บัตรที่ถึงวันหมดอายุแล้วทุกร้าน → EXPIRED (ยอดที่เหลือกลายเป็นรายได้อื่นเมื่อผูกบัญชีไว้)
 * idempotent: `updateMany` มีเงื่อนไข `status: ACTIVE` ⇒ รันซ้ำวันเดียวกันไม่ทำรายการซ้ำ
 */
export async function expireDue(now: Date = new Date()): Promise<{ expired: number }> {
  const due = await prisma.giftCard.findMany({
    where: { status: "ACTIVE", expiresAt: { not: null, lte: now } },
    orderBy: { expiresAt: "asc" },
    take: 1000,
  });
  let expired = 0;
  for (const card of due) {
    try {
      const settings = await getSettings({ tenantId: card.tenantId, systemId: card.systemId });
      const posSystemId = await posSystemIdOf(null, card);

      // POS HF-GC2 ▸ FU-1: ยอดที่หมดอายุ + accountingDocId = อ่านจากแถวที่ธุรกรรมนี้ล็อกไว้ (FOR UPDATE) ก่อนเขียน — ไม่ใช่แถวจาก findMany ก่อนธุรกรรม
      //   (เดิม: การใช้บัตรที่ commit ระหว่าง findMany กับ updateMany ⇒ EXPIRE + JV 4900 เกินเท่ายอดที่ใช้ · 2110 ของบัตรติดลบ)
      //   ไม่ใช้ `UPDATE … RETURNING` คำสั่งเดียว: RETURNING ให้ค่า "หลัง" SET (= 0) · `RETURNING OLD` ต้อง PostgreSQL 18 ◂
      const res = await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<{ balanceSatang: number; accountingDocId: string | null; status: GiftCardStatus }[]>`
          SELECT "balanceSatang", "accountingDocId", "status" FROM "GiftCard" WHERE id = ${card.id} FOR UPDATE`;
        const row = locked[0];
        if (!row || row.status !== "ACTIVE") return null; // มีคนกวาด/ระงับ/ใช้หมดไปก่อนแล้ว
        const upd = await tx.giftCard.updateMany({
          where: { id: card.id, status: "ACTIVE" },
          data: { status: "EXPIRED", balanceSatang: 0 },
        });
        if (upd.count === 0) return null; // มีคนกวาดไปก่อนแล้ว
        const leftover = Number(row.balanceSatang);
        if (leftover <= 0) return { txnId: "", leftover, accountingDocId: row.accountingDocId };
        const vatLeft = Math.min(leftover, await serviceVatLeft(tx, card.id)); // TAXOPT F1 ▸ ภาษีที่ออกตอนขายของยอดที่หมดอายุ (คงไว้ [U]) ◂
        const txn = await tx.giftCardTxn.create({
          data: {
            tenantId: card.tenantId,
            giftCardId: card.id,
            type: "EXPIRE",
            satang: leftover,
            vatSatang: vatLeft, // TAXOPT F1 ◂
            balanceAfter: 0,
            refType: "GiftCard",
            refId: card.id,
            idempotencyKey: `giftcard-expire-${card.id}`,
          },
        });
        return { txnId: txn.id, leftover: leftover - vatLeft, accountingDocId: row.accountingDocId }; // TAXOPT F1 ▸ JV = ส่วนสุทธิภาษี (MONEY_VALUE: vatLeft 0 = เดิม) ◂
      });
      if (res === null) continue;
      expired += 1;
      const { txnId, leftover } = res; // POS HF-GC2 ▸ ค่าจากแถวที่ล็อก ◂

      if (txnId && leftover > 0 && settings.accountingLink && res.accountingDocId && posSystemId) { // POS HF-GC2 ▸ ประตู JV ใช้ accountingDocId ใต้ล็อก ◂
        await account.postGiftCardExpire({
          tenantId: card.tenantId,
          sourceSystemId: posSystemId,
          refId: txnId,
          occurredAt: now,
          satang: leftover,
        });
      }
    } catch (e) {
      // บัตรใบเดียวพังต้องไม่ล้มทั้งรอบ (cron รายวัน — รอบพรุ่งนี้ได้ใหม่ · เงื่อนไข ACTIVE ยังคุมอยู่)
      await logOps("WARN", "giftcard-expire", "บัตรกำนัลหมดอายุ: ทำรายการไม่สำเร็จ (รอบหน้าทำต่อ)", { tenantId: card.tenantId, detail: `giftCardId=${card.id} error=${e instanceof Error ? e.message.slice(0, 160) : "unknown"}` });
    }
  }
  // audit 1214 R2 กลาง 19 ▸ บัตรที่ตั้ง EXPIRED แล้วแต่ลงบัญชีล้ม (เงื่อนไข ACTIVE ไม่เลือกมาอีก) — ลงซ้ำทุกรอบจนสำเร็จ (คีย์ JV ต่อรายการ EXPIRE กันซ้ำ) ◂
  const since = new Date(now.getTime() - 90 * 86_400_000);
  const pending = await prisma.giftCardTxn.findMany({
    where: { type: "EXPIRE", satang: { gt: 0 }, createdAt: { gte: since }, giftCard: { accountingDocId: { not: null } } },
    include: { giftCard: true },
    orderBy: { createdAt: "asc" },
    take: 500,
  });
  for (const t of pending) {
    try {
      const settings = await getSettings({ tenantId: t.giftCard.tenantId, systemId: t.giftCard.systemId });
      const posSystemId = await posSystemIdOf(null, t.giftCard);
      if (!settings.accountingLink || !posSystemId) continue;
      await account.postGiftCardExpire({ tenantId: t.tenantId, sourceSystemId: posSystemId, refId: t.id, occurredAt: t.createdAt, satang: t.satang - t.vatSatang }); // TAXOPT F1 ◂
    } catch (e) {
      await logOps("WARN", "giftcard-expire", "บัตรกำนัลหมดอายุ: ลงบัญชีไม่สำเร็จ (รอบหน้าลองใหม่)", { tenantId: t.tenantId, detail: `txnId=${t.id} error=${e instanceof Error ? e.message.slice(0, 160) : "unknown"}` });
    }
  }
  return { expired };
}

// ───────────────────────── TAXOPT2 ▸ เจ้าของเลือกการคิด VAT ของบัตรแลกบริการที่ขายก่อนจด VAT ─────────────────────────

export type PreRegDecisionInput = { giftCardId?: string | null; number?: string | null /* TAXOPT2 งาน 4 ▸ REST/ผู้ช่วยอ้างด้วยหมายเลขบัตร ◂ */; allUndecided?: boolean; decision: GiftCardPreRegUseVat; reason: string };
export const PRE_REG_REASON_MIN = 5;
/**
 * มีการใช้บัตรภายใต้การเลือกแล้วหรือยัง (เลือกแล้วเปลี่ยนได้จนกว่าจะมีการใช้ที่สมุดที่จด VAT) —
 * TAXOPT2 REVIEW-FIX N1/S5 ▸ นับจากเครื่องหมายบนรายการ USE (เขียนใต้ล็อกแถวบัตรเฉพาะการใช้ที่สมุดที่จด VAT) ไม่เทียบเวลา ·
 *   การใช้ตอนสมุดยังไม่จด VAT (ไม่มีเครื่องหมาย — ไม่ได้ลงบัญชีตามการเลือก) ไม่ล็อก ◂
 */
async function usedUnderDecision(db: Db, giftCardId: string): Promise<boolean> {
  return (await db.giftCardTxn.count({ where: { giftCardId, type: "USE", preRegUseVat: { not: null } } })) > 0;
}

// TAXOPT2 REVIEW-FIX S2(b) ▸ หลักฐานว่า "ขายตอนสมุดยังไม่จด VAT" — ระบบไม่มีประวัติวันที่จด VAT ของสมุด ⇒ ใช้หลักฐานทางอ้อมที่มีจริง:
//   ภาษีตอนขายของบัตร = อัตราของสมุดที่จุดขายเชื่อมอยู่ **ตอนขาย** (posVatRateBp) — เป็น 0 ได้สองเหตุ: (ก) สมุดที่เชื่อมอยู่ไม่จด VAT (ข) ตอนนั้นจุดขายไม่ได้เชื่อมสมุด
//   แยกสองเหตุด้วย JV ขายบัตร: บัตรแลกบริการที่ขายผ่านสมุดที่เชื่อมอยู่ถูกลงทันทีหลังขาย (คีย์ PosSale#<บิล>#GIFTCARD_SOLD) ·
//   ไม่มี JV / JV คีย์อื่น / JV ลงช้ากว่าการขายเกิน PRE_REG_SALE_POST_WINDOW_MS (เชื่อมสมุดทีหลังแล้วค่อยลง) = ไม่มีหลักฐาน ⇒ ไม่ให้เลือก "ไม่คิด VAT" (เลือก "คิด VAT" ได้)
//   ข้อจำกัด: JV ขายที่ลงช้าเพราะเหตุขัดข้องชั่วคราว (ตาข่าย giftcard.sold ลงให้ภายหลัง) ถูกนับว่าไม่มีหลักฐาน — เจ้าของเลือกได้แค่ "คิด VAT" ◂
export const PRE_REG_SALE_POST_WINDOW_MS = 15 * 60_000;
export const PRE_REG_NO_EVIDENCE_MSG =
  "เลือก \"ไม่คิด VAT ตอนใช้\" กับบัตรใบนี้ไม่ได้ — ไม่มีหลักฐานในระบบว่าบัตรขายผ่านสมุดบัญชีที่เชื่อมกับจุดขายและยังไม่จด VAT ตอนขาย (เช่น ตอนขายจุดขายยังไม่ได้เชื่อมสมุดบัญชี) · เลือก \"คิด VAT ตอนใช้\" ได้ หรือปรึกษานักบัญชี";
export type PreRegSaleInfo = {
  /** วันที่ขายบัตร */
  soldAt: Date;
  /** สมุดบัญชีที่การขายบัตรลง (ไม่มี JV = สมุดที่จุดขายที่ขายเชื่อมอยู่ตอนนี้) · null = หาไม่พบ */
  sellingBookName: string | null;
  /** สถานะจด VAT **ปัจจุบัน** ของสมุดนั้น (ระบบไม่มีประวัติวันที่จด) · null = ไม่ทราบ */
  sellingBookVatRegistered: boolean | null;
  /** วันที่ค่าตั้งของสมุดถูกเปลี่ยนเป็น "จด VAT" ครั้งล่าสุด เท่าที่ระบบมีประวัติ (AuditLog หน้า นโยบายบัญชี) · null = ไม่มีประวัติ — เป็นวันที่ตั้งค่าในระบบ ไม่ใช่วันจดทะเบียนจริง */
  sellingBookVatSince: Date | null;
  /** มีหลักฐานว่าขายผ่านสมุดที่เชื่อมอยู่และไม่จด VAT ตอนขาย ⇒ เลือก "ไม่คิด VAT" ได้ */
  noVatAllowed: boolean;
};
type PreRegCardRef = { id: string; saleId: string | null; accountingDocId: string | null; createdAt: Date };
async function preRegSaleInfo(tenantId: string, cards: PreRegCardRef[]): Promise<{ byCard: Map<string, PreRegSaleInfo>; anyBookRegistered: boolean }> {
  const books = await account.posBooksOfTenant(tenantId);
  const anyBookRegistered = books.some((b) => b.vatRegistered);
  const byCard = new Map<string, PreRegSaleInfo>();
  if (!cards.length) return { byCard, anyBookRegistered };
  const saleIds = [...new Set(cards.map((c) => c.saleId).filter((x): x is string => !!x))];
  const [sales, entries] = await Promise.all([
    saleIds.length ? prisma.posSale.findMany({ where: { tenantId, id: { in: saleIds } }, select: { id: true, systemId: true } }) : Promise.resolve([]),
    account.journalEntryRefs(tenantId, cards.map((c) => c.accountingDocId ?? "")),
  ]);
  const posOfSale = new Map(sales.map((x) => [x.id, x.systemId]));
  const entryById = new Map(entries.map((e) => [e.id, e]));
  // ประวัติค่าตั้ง "จด VAT" ของสมุด (เท่าที่มี): ใช้ (ก) แสดงวันที่ตั้งเป็นจด VAT (ข) ค้านหลักฐาน — ประวัติบอกว่าตอนขายสมุดตั้งเป็นจด VAT อยู่แล้ว = ไม่ให้เลือก "ไม่คิด VAT"
  const changes = await account.bookVatRegisteredChanges(tenantId, [...new Set([...books.map((b) => b.bookSystemId), ...entries.map((e) => e.systemId)])]);
  for (const c of cards) {
    const e = c.accountingDocId ? entryById.get(c.accountingDocId) : undefined;
    const pos = c.saleId ? posOfSale.get(c.saleId) : undefined;
    const bookId = e?.systemId ?? books.find((b) => b.posSystemId === pos)?.bookSystemId ?? null;
    const book = bookId ? books.find((b) => b.bookSystemId === bookId) : undefined;
    const hist = bookId ? changes.filter((x) => x.systemId === bookId) : [];
    const atSale = hist.filter((x) => x.at.getTime() <= c.createdAt.getTime()).pop(); // การเปลี่ยนครั้งล่าสุดก่อนขาย (ไม่มี = ไม่รู้จากประวัติ)
    const since = hist.filter((x) => x.to).pop()?.at ?? null;
    byCard.set(c.id, {
      soldAt: c.createdAt,
      sellingBookName: book ? book.bookName || null : null,
      sellingBookVatRegistered: book ? book.vatRegistered : null,
      sellingBookVatSince: since,
      noVatAllowed: !!e && !!c.saleId && e.idempotencyKey === `PosSale#${c.saleId}#GIFTCARD_SOLD` && Math.abs(e.createdAt.getTime() - c.createdAt.getTime()) <= PRE_REG_SALE_POST_WINDOW_MS && atSale?.to !== true,
    });
  }
  return { byCard, anyBookRegistered };
}
const PRE_REG_UNDECIDED_WHERE = { kind: "GIFT", vatTiming: "SPECIFIED_SERVICE", saleVatSatang: 0, preRegUseVat: null } satisfies Prisma.GiftCardWhereInput;
/** TAXOPT2 REVIEW-FIX S3/N4 ▸ จำนวนบัตรก่อนจด VAT ที่ยังไม่เลือกของระบบสมาชิกนี้ (ทั้งระบบ · ชุดเดียวกับที่ "เลือกทุกใบ" จะแตะ) ◂ */
export async function preRegUndecidedCount(ctx: GiftCardCtx): Promise<number> {
  return prisma.giftCard.count({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, ...PRE_REG_UNDECIDED_WHERE } });
}
/** TAXOPT2 REVIEW-FIX S2(b) ▸ ข้อมูลตอนขายของบัตรก่อนจด VAT หนึ่งใบ (การ์ดข้อเสนอของผู้ช่วย) — ไม่พบ/ไม่ใช่บัตรชนิดนี้ = null ◂ */
export async function preRegCardSaleInfo(ctx: GiftCardCtx, number: string): Promise<PreRegSaleInfo | null> {
  const num = String(number ?? "").trim().toUpperCase();
  if (!num) return null;
  const c = await prisma.giftCard.findFirst({
    where: { number: { in: [num, num.replace(/^GC-/, ""), `GC-${num.replace(/^GC-/, "")}`] }, tenantId: ctx.tenantId, systemId: ctx.systemId, kind: "GIFT" },
    select: { id: true, saleId: true, accountingDocId: true, createdAt: true, vatTiming: true, saleVatSatang: true },
  });
  if (!c || !isPreRegServiceCard(c)) return null;
  return (await preRegSaleInfo(ctx.tenantId, [c])).byCard.get(c.id) ?? null;
}
/**
 * เลือกการคิด VAT ของบัตรแลกบริการที่ขายตอนสมุดยังไม่จด VAT (ต่อใบ หรือ ทุกใบที่ยังไม่เลือกของระบบสมาชิกนี้) —
 * สิทธิ์ `member.giftcard.manage` · คนจริงเท่านั้น (คีย์ API ไม่ได้) · เหตุผล ≥ 5 ตัวอักษร · AuditLog `member.giftcard.preRegUseVat` (ผู้กดจริง · ธุรกรรมเดียวกัน) ·
 * ใต้ล็อกแถวบัตร (การใช้ทุกทางอ่านการเลือกใต้ล็อกเดียวกัน) · เปลี่ยนได้เฉพาะเมื่อยังไม่มีการใช้ที่สมุดที่จด VAT ภายใต้การเลือก
 * TAXOPT2 REVIEW-FIX ▸ S2(b): NO_VAT เฉพาะบัตรที่มีหลักฐานการขายผ่านสมุดที่ไม่จด VAT (ต่อใบ = ปฏิเสธ · ทุกใบ = ข้าม) ·
 *   S3: คืน total = จำนวนที่เซิร์ฟเวอร์จับได้ (ทุกใบที่ยังไม่เลือกทั้งระบบ ณ ตอนกด) ให้หน้าจอ/ข้อเสนอแสดง ◂
 */
export async function decidePreRegUseVat(ctx: GiftCardCtx, actor: MemberActor, input: PreRegDecisionInput): Promise<{ decided: number; skipped: number; total: number }> {
  assertManage(actor);
  // คนจริงเบื้องหลัง: ผู้ใช้ที่ล็อกอิน/ผู้ยืนยันข้อเสนอ · คีย์ API = ผู้ออกคีย์ (AuditLog API_KEY + byUserId · TAXOPT2 งาน 4) ◂
  const keyId = actor.apiRole ? (actor.keyId ?? null) : null;
  const humanId = actor.apiRole
    ? ((keyId ? (await prisma.apiKey.findFirst({ where: { id: keyId, tenantId: ctx.tenantId }, select: { createdById: true } }))?.createdById : null) ?? null)
    : actor.userId || null;
  if (!humanId) throw new GiftCardForbiddenError("การเลือกนี้ต้องมีผู้รับผิดชอบที่เป็นคน — ใช้บัญชีผู้ใช้ของเจ้าของร้าน/ผู้ดูแล หรือคีย์ที่มีผู้ออกคีย์");
  const decision = input?.decision;
  if (!PRE_REG_USE_VATS.includes(decision)) throw new GiftCardInputError("เลือก \"คิด VAT ตอนใช้\" หรือ \"ไม่คิด VAT ตอนใช้\" ก่อนบันทึก");
  const reason = String(input?.reason ?? "").trim();
  if ([...reason].length < PRE_REG_REASON_MIN) throw new GiftCardInputError(`ใส่เหตุผลอย่างน้อย ${PRE_REG_REASON_MIN} ตัวอักษร (เช่น "นักบัญชีแนะนำให้ไม่คิด VAT")`);
  let ids: string[];
  if (input.allUndecided) {
    ids = (await prisma.giftCard.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, ...PRE_REG_UNDECIDED_WHERE }, select: { id: true }, orderBy: { id: "asc" } })).map((c) => c.id);
  } else {
    const id = String(input.giftCardId ?? "").trim();
    const num = String(input.number ?? "").trim().toUpperCase();
    const one = id
      ? await prisma.giftCard.findFirst({ where: { id, tenantId: ctx.tenantId, systemId: ctx.systemId, kind: "GIFT" }, select: { id: true, vatTiming: true, saleVatSatang: true } })
      : num
        ? await prisma.giftCard.findFirst({ where: { number: { in: [num, num.replace(/^GC-/, ""), `GC-${num.replace(/^GC-/, "")}`] }, tenantId: ctx.tenantId, systemId: ctx.systemId, kind: "GIFT" }, select: { id: true, vatTiming: true, saleVatSatang: true } })
        : null;
    if (!one) throw new GiftCardNotFoundError("ไม่พบบัตรกำนัลใบนี้ในระบบสมาชิกนี้ — รีเฟรชหน้าแล้วลองใหม่");
    if (!isPreRegServiceCard(one)) throw new GiftCardStateError("บัตรใบนี้ไม่ต้องเลือก — เลือกได้เฉพาะบัตรแลกบริการที่ขายตอนร้านยังไม่จด VAT");
    ids = [one.id];
  }
  // TAXOPT2 REVIEW-FIX S2(b) ▸ หลักฐานตอนขาย (ข้อมูลนิ่ง: วันที่ขาย · บิลขาย · JV ขาย) ◂
  const evidence =
    decision === "NO_VAT"
      ? (await preRegSaleInfo(ctx.tenantId, await prisma.giftCard.findMany({ where: { id: { in: ids } }, select: { id: true, saleId: true, accountingDocId: true, createdAt: true } }))).byCard
      : null;
  let decided = 0;
  let skipped = 0;
  for (const id of ids) {
    if (evidence && !evidence.get(id)?.noVatAllowed) {
      if (!input.allUndecided) throw new GiftCardStateError(PRE_REG_NO_EVIDENCE_MSG);
      skipped += 1;
      continue;
    }
    const ok = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "GiftCard" WHERE id = ${id} FOR UPDATE`;
      const c = await tx.giftCard.findUnique({ where: { id }, select: { id: true, vatTiming: true, saleVatSatang: true, preRegUseVat: true, preRegDecidedAt: true, preRegDecidedById: true, preRegDecisionReason: true } });
      if (!c || !isPreRegServiceCard(c)) return false;
      if (input.allUndecided && c.preRegUseVat) return false; // อีกคนเลือกไปก่อน — ไม่ทับ
      if (c.preRegUseVat && (await usedUnderDecision(tx, c.id))) {
        if (input.allUndecided) return false;
        throw new GiftCardStateError("เปลี่ยนการเลือกไม่ได้แล้ว — บัตรใบนี้ถูกใช้หลังการเลือกครั้งก่อน (การใช้นั้นลงบัญชีตามที่เลือกไว้)");
      }
      const at = new Date();
      await tx.giftCard.update({ where: { id }, data: { preRegUseVat: decision, preRegDecidedAt: at, preRegDecidedById: humanId, preRegDecisionReason: reason.slice(0, 500) } });
      await tx.auditLog.create({
        data: {
          tenantId: ctx.tenantId,
          actorType: keyId ? "API_KEY" : "USER",
          actorId: keyId ?? humanId,
          action: "member.giftcard.preRegUseVat",
          targetType: "GiftCard",
          targetId: id,
          before: { preRegUseVat: c.preRegUseVat, decidedAt: c.preRegDecidedAt?.toISOString() ?? null, decidedById: c.preRegDecidedById, reason: c.preRegDecisionReason } as Prisma.InputJsonValue,
          after: { preRegUseVat: decision, decidedAt: at.toISOString(), decidedById: humanId, reason: reason.slice(0, 500), bulk: !!input.allUndecided, ...(keyId ? { byUserId: humanId } : {}) } as Prisma.InputJsonValue,
        },
      });
      return true;
    });
    if (ok) decided += 1;
    else skipped += 1;
  }
  return { decided, skipped, total: ids.length };
}

// ───────────────────────── รายการ + KPI (หน้าจอ · ภาพ 20) ─────────────────────────

export type GiftCardRowDto = {
  id: string;
  number: string;
  numberMasked: string;
  buyerName: string;
  ownerName: string;
  initialSatang: number;
  balanceSatang: number;
  status: GiftCardStatus;
  expiresAt: Date | null;
  accountingDocId: string | null;
  createdAt: Date;
  /** TAXOPT F1 ▸ ชนิดบัตรตอนขาย (สำเนา) ◂ */
  vatTiming: GiftCardVatTiming;
  /**
   * TAXOPT2 ▸ บัตรแลกบริการที่ขายก่อนจด VAT: การเลือกของเจ้าของ (null ทั้งก้อน = ไม่ใช่บัตรชนิดนี้) · locked = ใช้ที่สมุดที่จด VAT ภายใต้การเลือกแล้ว เปลี่ยนไม่ได้ ◂
   * TAXOPT2 REVIEW-FIX ▸ needsDecision = ยังไม่เลือก และร้านมีสมุดที่จด VAT (S5 — ร้านไม่จด VAT ไม่ต้องเตือน) · ข้อมูลตอนขาย + noVatAllowed (S2b) ◂
   */
  preReg: ({ decision: GiftCardPreRegUseVat | null; decidedAt: Date | null; reason: string | null; locked: boolean; needsDecision: boolean } & PreRegSaleInfo) | null;
};

export type GiftCardKpi = {
  soldThisMonthSatang: number;
  soldThisMonthCount: number;
  outstandingSatang: number;
  usedThisMonthSatang: number;
  /** TAXOPT2 REVIEW-FIX S3 ▸ บัตรก่อนจด VAT ที่ยังไม่เลือก — นับทั้งระบบด้วยคิวรีแยก (ไม่ขึ้นกับตัวกรอง/คำค้น/จำนวนแถวของหน้า) ◂ */
  preRegUndecided: number;
  /** TAXOPT2 REVIEW-FIX S5 ▸ ร้านมีจุดขายที่เชื่อมสมุดที่จด VAT อยู่ไหม (ไม่มี = ไม่ต้องเตือนให้เลือก — ยังไม่มีอะไรถูกปฏิเสธ) ◂ */
  preRegPromptActive: boolean;
};

/** เลขบัตรครบใบ (มี/ไม่มี `GC-`) → เลข 8 หลัก · อย่างอื่น = null · 🔴 ตัวค้นแบบ `numberExact` และตัวนับเพดานค้นใช้ตัวนี้ตัวเดียว: ค้นเจอได้ = ถูกนับ */
export const fullCardDigits = (q: string | null | undefined): string | null => /^(?:GC-)?(\d{8})$/i.exec((q ?? "").trim())?.[1] ?? null;

export async function list(
  ctx: GiftCardCtx,
  input: { status?: GiftCardStatus | null; q?: string | null; take?: number; preReg?: "UNDECIDED" | null /* TAXOPT2 REVIEW-FIX S3 ▸ ตัวกรอง "ยังไม่ได้เลือก" ◂ */; viewer?: MemberActor /* native M5a ▸ คนดู: ชื่อที่เป็นเบอร์/อีเมลของสมาชิกสาขาอื่นปิดบัง ◂ */; numberExact?: boolean /* รอบ 17 ▸ ผู้เรียกเห็นเลขแบบปิดบัง: คำค้นตรงได้ต่อเมื่อส่งเลขมาครบ (ไล่เดาทีละหลักไม่ได้) ◂ */ } = {},
): Promise<{ rows: GiftCardRowDto[]; kpi: GiftCardKpi }> {
  const take = Math.min(Math.max(1, Number(input.take) || 50), 200);
  const q = String(input.q ?? "").trim();
  const digits = q.toUpperCase().replace(/^GC-/, "");
  const full = fullCardDigits(q);
  const where: Prisma.GiftCardWhereInput = {
    tenantId: ctx.tenantId,
    systemId: ctx.systemId,
    kind: "GIFT", // POS P2.9 ▸ fix1 F4: หน้ารายการบัตรกำนัลไม่แสดงเครดิตร้าน ◂
    ...(input.status ? { status: input.status } : {}),
    ...(q ? { number: input.numberExact ? { in: full ? [full, `GC-${full}`] : [] } : { contains: digits, mode: "insensitive" as const } } : {}),
    ...(input.preReg === "UNDECIDED" ? PRE_REG_UNDECIDED_WHERE : {}),
  };
  const cards = await prisma.giftCard.findMany({ where, orderBy: { createdAt: "desc" }, take });
  // TAXOPT2 ▸ บัตรที่เลือกแล้ว: มีการใช้ภายใต้การเลือกไหม (ล็อกการเปลี่ยน) ◂ · REVIEW-FIX N11 ▸ groupBy ครั้งเดียว (เดิมนับทีละใบ) ◂
  const preRegCards = cards.filter((c) => isPreRegServiceCard(c));
  const decidedIds = preRegCards.filter((c) => c.preRegUseVat).map((c) => c.id);
  const lockedIds = new Set<string>(
    decidedIds.length
      ? (await prisma.giftCardTxn.groupBy({ by: ["giftCardId"], where: { giftCardId: { in: decidedIds }, type: "USE", preRegUseVat: { not: null } }, _count: { _all: true } })).map((g) => g.giftCardId)
      : [],
  );
  const [preRegInfo, preRegUndecided] = await Promise.all([preRegSaleInfo(ctx.tenantId, preRegCards), preRegUndecidedCount(ctx)]);

  const ids = [
    ...new Set(cards.flatMap((c) => [c.buyerCustomerId, c.ownerCustomerId]).filter((x): x is string => !!x)),
  ];
  const refs = await memberRefs(
    { tenantId: ctx.tenantId, systemId: ctx.systemId, actorUserId: ctx.actorUserId ?? null },
    ids,
  );
  const names = new Map(refs.map((r) => [r.id, r.name || r.memberCode]));
  const nameById = input.viewer ? await namesForViewer(ctx, input.viewer, names) : names;
  const contactName = (c: (typeof cards)[number]): string => {
    const contact = (c.recipientContact ?? null) as { name?: unknown; line?: unknown; email?: unknown } | null;
    const v = [contact?.name, contact?.line, contact?.email].find((x) => typeof x === "string" && x);
    return typeof v === "string" ? v : "ไม่ระบุ (แจกพนักงาน)";
  };

  const monthStart = thaiMonthStart();
  const [sold, used, outstanding] = await Promise.all([
    prisma.giftCardTxn.aggregate({
      where: { tenantId: ctx.tenantId, type: "SELL", createdAt: { gte: monthStart }, giftCard: { systemId: ctx.systemId, kind: "GIFT" } },
      _sum: { satang: true },
      _count: { _all: true },
    }),
    prisma.giftCardTxn.aggregate({
      where: { tenantId: ctx.tenantId, type: "USE", createdAt: { gte: monthStart }, giftCard: { systemId: ctx.systemId, kind: "GIFT" } },
      _sum: { satang: true },
    }),
    prisma.giftCard.aggregate({
      where: { tenantId: ctx.tenantId, systemId: ctx.systemId, status: "ACTIVE", kind: "GIFT" }, // POS P2.9 ▸ fix1 F4 ◂
      _sum: { balanceSatang: true },
    }),
  ]);

  return {
    rows: cards.map((c) => ({
      id: c.id,
      number: c.number,
      numberMasked: maskNumber(c.number),
      buyerName: c.buyerCustomerId ? (nameById.get(c.buyerCustomerId) ?? "ไม่ระบุ") : "ไม่ระบุ (ลูกค้าทั่วไป)",
      ownerName: c.ownerCustomerId ? (nameById.get(c.ownerCustomerId) ?? "ไม่ระบุ") : contactName(c),
      initialSatang: c.initialSatang,
      balanceSatang: c.balanceSatang,
      status: c.status,
      expiresAt: c.expiresAt,
      accountingDocId: c.accountingDocId,
      createdAt: c.createdAt,
      vatTiming: c.vatTiming, // TAXOPT F1 ◂
      preReg: isPreRegServiceCard(c)
        ? {
            decision: c.preRegUseVat,
            decidedAt: c.preRegDecidedAt,
            reason: c.preRegDecisionReason,
            locked: lockedIds.has(c.id),
            needsDecision: !c.preRegUseVat && preRegInfo.anyBookRegistered,
            ...(preRegInfo.byCard.get(c.id) ?? { soldAt: c.createdAt, sellingBookName: null, sellingBookVatRegistered: null, sellingBookVatSince: null, noVatAllowed: false }),
          }
        : null, // TAXOPT2 ◂
    })),
    kpi: {
      soldThisMonthSatang: sold._sum.satang ?? 0,
      soldThisMonthCount: sold._count._all ?? 0,
      outstandingSatang: outstanding._sum.balanceSatang ?? 0,
      usedThisMonthSatang: used._sum.satang ?? 0,
      preRegUndecided,
      preRegPromptActive: preRegInfo.anyBookRegistered,
    },
  };
}

// ───────────────────────── บัตรของสมาชิกคนเดียว (กระเป๋าสิทธิ์ · M2.7) ─────────────────────────

/** บัตรในมือของสมาชิกคนหนึ่ง — **ไม่มีหมายเลขเต็ม/PIN** (กระเป๋าสิทธิ์ · LIFF · แผงสิทธิ์หน้าขาย) */
export type CustomerGiftCardDto = {
  id: string;
  /** POS P2.9 ▸ fix1 F4: GIFT = บัตรกำนัล · STORE_CREDIT = เครดิตร้าน (ชิปเครดิตของจอชำระ P2.9U อ่านจากตัวนี้) ◂ */
  kind: GiftCardKind;
  numberMasked: string;
  balanceSatang: number;
  expiresAt: Date | null;
  status: GiftCardStatus;
};

/**
 * บัตรที่สมาชิกคนนี้เป็นเจ้าของ (เรียงใบที่ใช้ได้ก่อน · ยอดมากก่อน)
 * 🔴 คืน `numberMasked` เท่านั้นโดยตั้งใจ — หน้าจอที่แสดง "บัตรของฉัน" ไม่ต้องใช้เลขเต็ม
 *    (เลขเต็ม + PIN = ตัวบัตร ⇒ ส่งออกจาก service เมื่อไหร่ ก็หลุดเข้า log/แคชหน้าจอเมื่อนั้น)
 */
export async function listForCustomer(ctx: GiftCardCtx, customerId: string): Promise<CustomerGiftCardDto[]> {
  const cards = await prisma.giftCard.findMany({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId, ownerCustomerId: customerId },
    orderBy: [{ createdAt: "desc" }],
  });
  const rank = (s: GiftCardStatus): number => (s === "ACTIVE" ? 0 : 1);
  return cards
    .map((c) => ({
      id: c.id,
      kind: c.kind, // POS P2.9 ▸ fix1 F4 ◂
      numberMasked: c.kind === "STORE_CREDIT" ? maskTenderNumber(c.number, c.kind) : maskNumber(c.number),
      balanceSatang: c.balanceSatang,
      expiresAt: c.expiresAt,
      status: c.status,
    }))
    .sort((a, b) => rank(a.status) - rank(b.status) || b.balanceSatang - a.balanceSatang || a.id.localeCompare(b.id));
}

// ───────────────────────── รวมสมาชิกซ้ำ (§11.1) ─────────────────────────

/** บัตรของคนที่ถูกรวม (ทั้งฐานะผู้ซื้อและเจ้าของ) → คนที่เก็บไว้ · เรียกจาก `member/profile.ts#mergeMembers` */
export async function mergeGiftCards(
  ctx: { tenantId: string; systemId: string },
  input: { keepId: string; mergeId: string },
  tx?: Tx,
): Promise<{ moved: number }> {
  const db: Db = tx ?? prisma;
  const scope = { tenantId: ctx.tenantId, systemId: ctx.systemId };
  await foldStoreCreditOnMerge(tx ?? null, scope, input); // POS P2.9 ▸ เครดิตร้าน 1 ใบต่อสมาชิก (unique) — รวมยอดก่อนย้ายเจ้าของ ◂
  const asBuyer = await db.giftCard.updateMany({
    where: { ...scope, buyerCustomerId: input.mergeId },
    data: { buyerCustomerId: input.keepId },
  });
  const asOwner = await db.giftCard.updateMany({
    where: { ...scope, ownerCustomerId: input.mergeId },
    data: { ownerCustomerId: input.keepId },
  });
  return { moved: asBuyer.count + asOwner.count };
}

// ═════════════════════════ POS P2.9 ▸ บัตรของขวัญ/เครดิตร้านเป็น "วิธีชำระ" (brief P2.9 §2 R2–R7 · มติผู้คุมงาน 1 3 4 5 10) ◂ ═════════════════════════
//
// 🔴 ต่างจาก `use()` (ทางส่วนลดเดิม · P1.12 Z2 — ไม่แตะ): แถวชำระ "ไม่ลงบัญชีเอง" — บิลขายลง Dr 2110 ของแถวนี้ + รายได้/VAT เต็มบิล (มติ 1)
//    ⇒ ไม่มี postGiftCardUse · ย้อน (void) ไม่มี JV ของตัวเอง (JV ขายถูกกลับทั้งใบ — คืน 2110 ให้เอง)
// 🔴 ลำดับล็อก: ผู้เรียก (createSale) ตรวจ+PIN (prepare*) แล้วล็อกแถวบัตร (lockTenderCards — เรียง id) **ก่อน** ตัวนับใบเสร็จ
//    ⇒ สองบิลที่ใช้บัตรใบเดียวกันไม่ล็อกไขว้กับแถวตัวนับ · ตัดยอดจริง (useTender) หลังเขียนบิล/แถวชำระ ด้วยเงื่อนไข ACTIVE + ยอดพอ
// 🔴 PIN ผิด: ตัวนับเขียนนอก tx (verifyPin เดิม) ⇒ บิลย้อนแต่ตัวนับคงอยู่ (มติ 3) · เครดิตร้านไม่มี PIN — เจ้าของบิลต้องเป็นเจ้าของ (มติ 3 5)

const TENDER_MSG: Record<GiftCardTenderError["code"], string> = {
  GIFT_CARD_NOT_FOUND: "ไม่พบบัตรของขวัญหมายเลขนี้ — ตรวจหมายเลขบนบัตรอีกครั้ง",
  GIFT_CARD_PIN: "PIN ของบัตรไม่ถูกต้อง",
  GIFT_CARD_LOCKED: `บัตรใบนี้ถูกระงับชั่วคราวเพราะใส่ PIN ผิดหลายครั้ง — รออีก ${GIFTCARD_PIN_LOCK_MINUTES} นาทีแล้วลองใหม่`,
  GIFT_CARD_CHANGED: "ยอดหรือสถานะของบัตรเปลี่ยนไป — ตรวจยอดบัตรอีกครั้งแล้วทำรายการใหม่",
  STORE_CREDIT_NOT_OWNER: "เครดิตร้านใช้ได้เฉพาะสมาชิกเจ้าของเครดิต — เลือกสมาชิกของบิลให้ถูกคนก่อน",
  GIFT_CARD_DECISION_REQUIRED: PRE_REG_DECISION_MSG, // TAXOPT2 ◂
};
const tenderErr = (code: GiftCardTenderError["code"], message?: string) => new GiftCardTenderError(code, message ?? TENDER_MSG[code]);
const normNumber = (n: unknown) => String(n ?? "").trim().toUpperCase();

/** เลขปิดบังของแถวชำระ/ใบเสร็จ (R10) — GC-••••1234 · เครดิตร้าน SC-••••1234 */
export function maskTenderNumber(number: string, kind: GiftCardKind | string = "GIFT"): string {
  return `${kind === "STORE_CREDIT" ? "SC" : "GC"}-••••${String(number).slice(-4)}`;
}

/** เหตุที่บัตรใช้ชำระไม่ได้ตอนนี้ (null = ใช้ได้) — อ่านอย่างเดียว */
function tenderBlock(card: Pick<GiftCardRow, "status" | "expiresAt" | "pinLockedUntil" | "balanceSatang">, now = new Date()): "SUSPENDED" | "EXPIRED" | "DEPLETED" | "PIN_LOCKED" | null {
  if (card.status === "SUSPENDED") return "SUSPENDED";
  if (card.status === "EXPIRED" || (card.expiresAt && card.expiresAt.getTime() <= now.getTime())) return "EXPIRED";
  if (card.status === "DEPLETED" || card.balanceSatang <= 0) return "DEPLETED";
  if (card.pinLockedUntil && card.pinLockedUntil.getTime() > now.getTime()) return "PIN_LOCKED";
  return null;
}

export type TenderLookupDto = {
  numberMasked: string;
  balanceSatang: number;
  status: GiftCardStatus;
  expiresAt: Date | null;
  usable: boolean;
  reason: "SUSPENDED" | "EXPIRED" | "DEPLETED" | "PIN_LOCKED" | null;
};
/** R2 — ดูบัตรของขวัญก่อนใช้ชำระ (ไม่ต้องใช้ PIN · ไม่เขียนอะไร) · ไม่พบ/ร้านอื่น/เลขเครดิตร้าน = null (ผู้เรียกตอบข้อความเดียวกัน · X2) */
export async function tenderLookup(tenantId: string, number: unknown): Promise<TenderLookupDto | null> {
  const n = normNumber(number);
  if (!n || n.length > 40) return null;
  const card = await prisma.giftCard.findFirst({ where: { tenantId, number: n } });
  if (!card || card.kind !== "GIFT") return null;
  const reason = tenderBlock(card);
  return { numberMasked: maskTenderNumber(card.number), balanceSatang: card.balanceSatang, status: card.status, expiresAt: card.expiresAt, usable: reason === null, reason };
}

/**
 * R3 — เตรียมแถวบัตรของขวัญ (ก่อนตัวนับใบเสร็จ · ไม่ตัดยอด): หาบัตร (ร้านนี้ · ชนิด GIFT) → ล็อก PIN อยู่? → ใช้ได้/ยอดพอ? → PIN (ตัวนับนอก tx)
 * คืน id บัตร · โยน GiftCardTenderError (NOT_FOUND · LOCKED · CHANGED · PIN)
 */
export async function prepareGiftTender(tenantId: string, input: { number: string; pin: string; satang: number }, db: Db = prisma, pinDb: Db = prisma): Promise<{ giftCardId: string; systemId: string }> {
  const n = normNumber(input.number);
  const card = n ? await db.giftCard.findFirst({ where: { tenantId, number: n } }) : null;
  if (!card || card.kind !== "GIFT") throw tenderErr("GIFT_CARD_NOT_FOUND");
  const block = tenderBlock(card);
  if (block === "PIN_LOCKED") throw tenderErr("GIFT_CARD_LOCKED");
  if (block || !Number.isInteger(input.satang) || input.satang <= 0 || input.satang > card.balanceSatang) throw tenderErr("GIFT_CARD_CHANGED");
  await settleSaleBeforeUse(card.id, card); // native M5b ▸ ก่อนตรวจ PIN (การจองช่อง PIN ล็อกแถวบัตรใน pinDb) · ยังไม่ครบ = `serviceTenderTax` ปฏิเสธใต้ล็อก ◂
  try {
    await verifyPin(card, input.pin, pinDb);
  } catch (e) {
    if (e instanceof GiftCardStateError) throw tenderErr("GIFT_CARD_LOCKED");
    if (e instanceof GiftCardInputError) throw tenderErr("GIFT_CARD_PIN", e.message);
    throw e;
  }
  return { giftCardId: card.id, systemId: card.systemId };
}

/**
 * POS P2.9 ▸ fix2: ตรวจบัตรของขวัญซ้ำใน tx ของบิล **หลัง** ผ่าน PIN ในขั้นตรวจก่อนบิลของคำขอเดียวกันแล้ว (ไม่เทียบ PIN ซ้ำ · ไม่ใช้ connection ที่สอง):
 * ชนิด GIFT · ล็อก PIN · สถานะ/ยอด — ไม่ได้ให้สิทธิ์ใช้บัตรเอง (ตัดยอดจริง = useTender ใต้ล็อกหลังตัวนับ) ◂
 */
export async function recheckGiftTender(tenantId: string, input: { number: string; satang: number }, db: Db = prisma): Promise<{ giftCardId: string; systemId: string }> {
  const n = normNumber(input.number);
  const card = n ? await db.giftCard.findFirst({ where: { tenantId, number: n } }) : null;
  if (!card || card.kind !== "GIFT") throw tenderErr("GIFT_CARD_NOT_FOUND");
  const block = tenderBlock(card);
  if (block === "PIN_LOCKED") throw tenderErr("GIFT_CARD_LOCKED");
  if (block || !Number.isInteger(input.satang) || input.satang <= 0 || input.satang > card.balanceSatang) throw tenderErr("GIFT_CARD_CHANGED");
  return { giftCardId: card.id, systemId: card.systemId };
}

/** R7 — เครดิตร้านของสมาชิกในระบบสมาชิกนี้ (อ่านอย่างเดียว · ไม่มี = null) */
export async function storeCreditCardOf(tenantId: string, systemId: string, customerId: string, db: Db = prisma): Promise<{ id: string; balanceSatang: number; status: GiftCardStatus; number: string } | null> {
  if (!customerId || !systemId) return null;
  return db.giftCard.findFirst({ where: { tenantId, systemId, ownerCustomerId: customerId, kind: "STORE_CREDIT" }, select: { id: true, balanceSatang: true, status: true, number: true } });
}

/** R7 — เตรียมแถวเครดิตร้าน (ไม่มี PIN): ต้องมีเครดิตของสมาชิกของบิล · ใช้ได้ + ยอดพอ — โยน STORE_CREDIT_NOT_OWNER / GIFT_CARD_CHANGED */
export async function prepareStoreCreditTender(tenantId: string, input: { systemId: string; customerId: string; satang: number }, db: Db = prisma): Promise<{ giftCardId: string; systemId: string }> {
  const card = input.customerId ? await db.giftCard.findFirst({ where: { tenantId, systemId: input.systemId, ownerCustomerId: input.customerId, kind: "STORE_CREDIT" } }) : null;
  if (!card) throw tenderErr("STORE_CREDIT_NOT_OWNER");
  const block = tenderBlock({ ...card, pinLockedUntil: null });
  if (block || !Number.isInteger(input.satang) || input.satang <= 0 || input.satang > card.balanceSatang) throw tenderErr("GIFT_CARD_CHANGED");
  return { giftCardId: card.id, systemId: card.systemId };
}

/** ล็อกแถวบัตรของบิล (เรียง id ตายตัว) — เรียกใน tx ของบิล ก่อนตัวนับใบเสร็จ */
export async function lockTenderCards(tx: Tx, giftCardIds: string[]): Promise<void> {
  const ids = [...new Set(giftCardIds)].sort();
  if (!ids.length) return;
  await tx.$queryRaw`SELECT id FROM "GiftCard" WHERE id = ANY(${ids}::text[]) ORDER BY id FOR UPDATE`;
}

/**
 * R3 R7 — ตัดยอดของแถวชำระ (ใน tx ของบิล · หลังเขียนบิล + แถวชำระ): USE refType "PosPayment" refId = แถวชำระ · คีย์ `pos-gct-<saleId>-<cardId>` ·
 * ยอดหลังตัด = แถวที่ล็อก (HF-GC H1) · ไม่ลงบัญชี (มติ 1) · event giftcard.used (ไทม์ไลน์สมาชิก · tender: true) · ACTIVE/ยอดไม่พอแล้ว = GIFT_CARD_CHANGED
 */
export async function useTender(
  tenantId: string,
  input: { giftCardId: string; satang: number; saleId: string; paymentId: string; byUserId?: string | null; vatSatang?: number /* TAXOPT F1 ▸ ส่วนภาษีที่ createSale หักจาก VAT บิล ◂ */; preRegUseVat?: GiftCardPreRegUseVat | null /* TAXOPT2 REVIEW-FIX ▸ เครื่องหมายของการใช้ (serviceTenderTax kind CHARGE/NO_VAT) ◂ */ },
  tx: Tx,
): Promise<{ txnId: string; balanceAfter: number }> {
  const key = `pos-gct-${input.saleId}-${input.giftCardId}`;
  const done = await tx.giftCardTxn.findUnique({ where: { tenantId_idempotencyKey: { tenantId, idempotencyKey: key } } });
  if (done) return { txnId: done.id, balanceAfter: done.balanceAfter };
  const satang = input.satang;
  if (!Number.isInteger(satang) || satang <= 0) throw tenderErr("GIFT_CARD_CHANGED");
  const upd = await tx.giftCard.updateMany({
    where: { id: input.giftCardId, tenantId, status: "ACTIVE", balanceSatang: { gte: satang } },
    data: { balanceSatang: { decrement: satang } },
  });
  if (upd.count === 0) throw tenderErr("GIFT_CARD_CHANGED");
  const card = await tx.giftCard.findUniqueOrThrow({ where: { id: input.giftCardId }, select: { balanceSatang: true, systemId: true, number: true, ownerCustomerId: true } });
  const after = card.balanceSatang;
  if (after === 0) await tx.giftCard.update({ where: { id: input.giftCardId }, data: { status: "DEPLETED" } });
  const txn = await tx.giftCardTxn.create({
    data: { tenantId, giftCardId: input.giftCardId, type: "USE", satang, vatSatang: Math.max(0, input.vatSatang ?? 0), ...(input.preRegUseVat ? { preRegUseVat: input.preRegUseVat } : {}), balanceAfter: after, refType: "PosPayment", refId: input.paymentId, byUserId: input.byUserId ?? null, idempotencyKey: key },
  });
  await emitOutbox(tx, {
    tenantId,
    type: "giftcard.used",
    idempotencyKey: `giftcard.used#${txn.id}`,
    payload: { giftCardId: input.giftCardId, number: card.number, satang, saleId: input.saleId, balanceAfter: after, ownerCustomerId: card.ownerCustomerId, tender: true },
    systemId: card.systemId,
  });
  return { txnId: txn.id, balanceAfter: after };
}

/**
 * R5 (มติ 10) — ย้อน USE ของแถวชำระทั้งรายการ (void บิล · งานหลักของคิว pos.sale.voided — walk-in ได้): REFUND คีย์ `giftcard-refund-<USE>` ·
 * เพิ่มยอดบนแถวที่ล็อก · DEPLETED → ACTIVE (ระงับ/หมดอายุคงสถานะ) · ไม่มี JV (JV ขายถูกกลับทั้งใบ) · เรียกซ้ำ/พร้อมกัน = ครั้งเดียว
 */
export async function refundTenderUse(tenantId: string, input: { txnId: string }): Promise<{ refunded: boolean; txnId?: string; balanceAfter?: number }> {
  const src = await prisma.giftCardTxn.findFirst({ where: { id: String(input.txnId ?? ""), tenantId } });
  if (!src || src.type !== "USE" || src.refType !== "PosPayment") return { refunded: false };
  const key = `giftcard-refund-${src.id}`;
  const expireKey = `giftcard-refund-expire-${src.id}`; // POS P2.9 ▸ fix1 H4 ◂
  const done = await prisma.giftCardTxn.findUnique({ where: { tenantId_idempotencyKey: { tenantId, idempotencyKey: key } } });
  if (done) {
    await postRestoreExpire(tenantId, expireKey); // ลองลง JV ของ EXPIRE ที่ค้าง (idempotent) ◂
    return { refunded: false, txnId: done.id, balanceAfter: done.balanceAfter };
  }
  // POS P2.9 ▸ fix1 H3 (มติ 4): เครดิตร้านที่ถูกรวมไปแล้ว (ไม่มีเจ้าของ) ⇒ คืนเข้าใบของผู้เก็บตามรายการ ADJUST MERGE ◂
  let res: { refunded: boolean; txnId?: string; balanceAfter?: number };
  try {
    res = await prisma.$transaction(async (tx) => {
      // POS P2.9 ▸ fix2 H3 (มติ 3): ล็อกใบเดิมก่อน แล้วค่อยหาปลายทาง (เห็นการรวมสมาชิกที่ commit ก่อนเราได้ล็อก) แล้วล็อกใบผู้เก็บ ·
      //   ไม่ตายกับการรวม: การรวมล็อกสองใบพร้อมกัน — ถ้ามันยังไม่ commit เราไม่เห็น MERGE (คืนเข้าใบเดิม แล้วการรวมย้ายยอดให้) · ถ้า commit แล้วก็ปล่อยล็อกแล้ว ◂
      await tx.$queryRaw`SELECT id FROM "GiftCard" WHERE id = ${src.giftCardId} FOR UPDATE`;
      const target = await lockMergeTarget(tx, src.giftCardId); // POS P2.9 ▸ fix3 N5 ◂
      const again = await tx.giftCardTxn.findUnique({ where: { tenantId_idempotencyKey: { tenantId, idempotencyKey: key } } });
      if (again) return { refunded: false, txnId: again.id, balanceAfter: again.balanceAfter };
      const upd = await tx.giftCard.update({ where: { id: target }, data: { balanceSatang: { increment: src.satang } }, select: { balanceSatang: true, status: true } });
      if (upd.status === "DEPLETED") await tx.giftCard.update({ where: { id: target }, data: { status: "ACTIVE" } });
      // TAXOPT F1 ▸ void บิล = คืนภาษีของรายการใช้นั้นเข้าบัตรเต็ม (JV บิลถูกกลับทั้งใบ) ◂ · TAXOPT2 ▸ เฉพาะบัตรที่มีภาษีตอนขาย (NO_VAT: ส่วนภาษีของ USE = ที่หักจากบิล ไม่ได้ค้างกับบัตร) ◂
      const vy = target === src.giftCardId && src.vatSatang > 0 && ((await tx.giftCard.findUnique({ where: { id: src.giftCardId }, select: { saleVatSatang: true } }))?.saleVatSatang ?? 0) > 0 ? src.vatSatang : 0;
      const txn = await tx.giftCardTxn.create({
        data: { tenantId, giftCardId: target, type: "REFUND", satang: src.satang, vatSatang: vy, balanceAfter: upd.balanceSatang, refType: "GiftCardTxn", refId: src.id, idempotencyKey: key },
      });
      // POS P2.9 ▸ fix1 H4 (มติ 5): บัตรที่ "ถูกตัดหมดอายุแล้ว" (สถานะ EXPIRED บนแถวที่ล็อก) ⇒ REFUND แล้ว EXPIRE ยอดเดียวกันทันที (ไม่ค้างหนี้สิน 2110) ·
      //   fix2 G1/N1 (มติ 1): เลยวันแต่ยัง ACTIVE (expireDue ยังไม่รัน) = คงสถานะ ยอด B + X ⇒ expireDue รอบถัดไปตัดทั้งก้อน (อ่านใต้ล็อก · JV เดียว) ◂
      const expired = upd.status === "EXPIRED";
      if (expired) {
        const after = (await tx.giftCard.update({ where: { id: target }, data: { balanceSatang: { decrement: src.satang }, status: "EXPIRED" }, select: { balanceSatang: true } })).balanceSatang;
        await tx.giftCardTxn.create({ data: { tenantId, giftCardId: target, type: "EXPIRE", satang: src.satang, vatSatang: vy, balanceAfter: after, refType: "GiftCardTxn", refId: txn.id, idempotencyKey: expireKey } });
        return { refunded: true, txnId: txn.id, balanceAfter: after };
      }
      return { refunded: true, txnId: txn.id, balanceAfter: upd.balanceSatang };
    });
  } catch (e) {
    if (!isUniqueViolation(e)) throw e;
    const d = await prisma.giftCardTxn.findUnique({ where: { tenantId_idempotencyKey: { tenantId, idempotencyKey: key } } });
    res = { refunded: false, txnId: d?.id, balanceAfter: d?.balanceAfter };
  }
  await postRestoreExpire(tenantId, expireKey);
  return res;
}

/**
 * POS P2.9 ▸ fix1 H3: ปลายทางของการคืนเข้าเครดิตร้าน — ใบ STORE_CREDIT ที่ไม่มีเจ้าของเพราะถูกรวมสมาชิก ⇒ ตามรายการ ADJUST refType MERGE
 * (refId = ใบของผู้เก็บ) ต่อกันได้ ≤ 5 ชั้น · ใบอื่น = ตัวเอง ◂
 */
async function mergeTargetOf(db: Db, giftCardId: string): Promise<string> {
  let id = giftCardId;
  for (let hop = 0; hop < 5; hop++) {
    const c = await db.giftCard.findUnique({ where: { id }, select: { kind: true, ownerCustomerId: true } });
    if (!c || c.kind !== "STORE_CREDIT" || c.ownerCustomerId) return id;
    const m = await db.giftCardTxn.findFirst({ where: { giftCardId: id, type: "ADJUST", refType: "MERGE", refId: { not: null } }, orderBy: { createdAt: "desc" }, select: { refId: true } });
    if (!m?.refId || m.refId === id) return id;
    id = m.refId;
  }
  return id;
}

/**
 * POS P2.9 ▸ fix3 N5: ปลายทางที่ "ล็อกแล้วและนิ่ง" — ใบเริ่มต้นถูกล็อกโดยผู้เรียกแล้ว · หาปลายทาง → ล็อก → หาซ้ำจากใบที่ล็อก
 * จนไม่เปลี่ยน (≤ 5 รอบ) ⇒ ผู้เก็บถูกรวมต่ออีกทอดระหว่างที่เรารอล็อก = ตามไปใบใหม่ (ไม่คืนเข้าใบที่เพิ่งไม่มีเจ้าของ) ◂
 */
async function lockMergeTarget(tx: Tx, lockedCardId: string): Promise<string> {
  let cur = lockedCardId;
  for (let i = 0; i < 5; i++) {
    const next = await mergeTargetOf(tx, cur);
    if (next === cur) return cur;
    await tx.$queryRaw`SELECT id FROM "GiftCard" WHERE id = ${next} FOR UPDATE`;
    cur = next;
  }
  return cur;
}

/** POS P2.9 ▸ fix1 H4: ลง JV หมดอายุ (Dr 2110 / Cr 4900) ของ EXPIRE ที่เกิดจากการคืนเข้าบัตรที่หมดอายุ — กติกาเดียวกับ expireDue · idempotent ◂ */
async function postRestoreExpire(tenantId: string, expireKey: string): Promise<void> {
  const ex = await prisma.giftCardTxn.findUnique({ where: { tenantId_idempotencyKey: { tenantId, idempotencyKey: expireKey } }, include: { giftCard: true } });
  if (!ex || ex.satang <= 0 || !ex.giftCard.accountingDocId) return;
  const settings = await getSettings({ tenantId, systemId: ex.giftCard.systemId });
  const posSystemId = await posSystemIdOf(null, ex.giftCard);
  if (!settings.accountingLink || !posSystemId) return;
  await account.postGiftCardExpire({ tenantId, sourceSystemId: posSystemId, refId: ex.id, occurredAt: ex.createdAt, satang: ex.satang - ex.vatSatang }); // TAXOPT F1 ◂
}

/** R6 — บัตรรับเงินคืนได้ไหม (อ่านอย่างเดียว · ใช้ตอนวางแผนคืน): ACTIVE/DEPLETED และยังไม่หมดอายุ */
export async function tenderRefundable(tenantId: string, giftCardId: string, db: Db = prisma): Promise<boolean> {
  const c = await db.giftCard.findFirst({ where: { id: giftCardId, tenantId }, select: { status: true, expiresAt: true } });
  return !!c && (c.status === "ACTIVE" || c.status === "DEPLETED") && !(c.expiresAt && c.expiresAt.getTime() <= Date.now());
}

/**
 * R6 — คืนเงินเข้าบัตรเดิม (ใน tx ของใบคืน · บางส่วนได้): REFUND refType "PosRefund" refId = ใบคืน · คีย์จากผู้เรียก (`pos-refund-<refundId>-<cardId>`) ·
 * เงื่อนไขบนแถว: ACTIVE/DEPLETED + ยังไม่หมดอายุ (ระงับ/หมดอายุ = GIFT_CARD_CHANGED → ผู้เรียกปฏิเสธ REFUND_METHOD_INVALID) · DEPLETED → ACTIVE
 */
export async function refundToCard(
  tenantId: string,
  input: { giftCardId: string; satang: number; idempotencyKey: string; refundSaleId: string; byUserId?: string | null; sourceSaleId?: string | null /* TAXOPT-REVIEW ข้อ 7 ▸ บิลเดิม ◂ */ },
  tx: Tx,
): Promise<{ txnId: string; balanceAfter: number; vatSatang: number }> {
  const done = await tx.giftCardTxn.findUnique({ where: { tenantId_idempotencyKey: { tenantId, idempotencyKey: input.idempotencyKey } } });
  if (done) return { txnId: done.id, balanceAfter: done.balanceAfter, vatSatang: done.vatSatang };
  if (!Number.isInteger(input.satang) || input.satang <= 0) throw tenderErr("GIFT_CARD_CHANGED");
  const now = new Date();
  await tx.$queryRaw`SELECT id FROM "GiftCard" WHERE id = ${input.giftCardId} FOR UPDATE`; // POS P2.9 ▸ fix2 H3: ล็อกก่อนหาปลายทาง ◂
  const cardId = await lockMergeTarget(tx, input.giftCardId); // POS P2.9 ▸ fix1 H3 · fix3 N5 ◂
  input = { ...input, giftCardId: cardId };
  const vy = await serviceVatOnRestore(tx, tenantId, cardId, input.satang, input.sourceSaleId); // TAXOPT F1 ▸ ส่วนภาษีที่คืนกลับเข้าบัตร (ก่อนเพิ่มยอด · ใต้ล็อก) ◂ · TAXOPT-REVIEW ข้อ 7 ◂
  const upd = await tx.giftCard.updateMany({
    where: { id: input.giftCardId, tenantId, status: { in: ["ACTIVE", "DEPLETED"] }, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
    data: { balanceSatang: { increment: input.satang }, status: "ACTIVE" },
  });
  if (upd.count === 0) throw tenderErr("GIFT_CARD_CHANGED", "คืนเข้าบัตรไม่ได้ — บัตรถูกระงับหรือหมดอายุ เลือกเงินสดหรือเครดิตร้าน");
  const after = (await tx.giftCard.findUniqueOrThrow({ where: { id: input.giftCardId }, select: { balanceSatang: true } })).balanceSatang;
  const txn = await tx.giftCardTxn.create({
    data: { tenantId, giftCardId: input.giftCardId, type: "REFUND", satang: input.satang, vatSatang: vy, balanceAfter: after, refType: "PosRefund", refId: input.refundSaleId, byUserId: input.byUserId ?? null, idempotencyKey: input.idempotencyKey },
  });
  return { txnId: txn.id, balanceAfter: after, vatSatang: vy };
}

/**
 * R7 (มติ 5) — ออก/เติมเครดิตร้านของสมาชิกจากการคืนเงิน (ใน tx ของใบคืน): 1 ใบต่อ (ระบบสมาชิก, ลูกค้า) — INSERT … ON CONFLICT DO NOTHING
 * (unique index บางส่วน) แล้วล็อกใบของสมาชิก → เพิ่มยอด · REFUND refType "PosRefund" · ไม่มี PIN ที่ใช้ได้ (hash ของค่าสุ่ม) · ไม่หมดอายุ (expiresAt null)
 */
export async function issueStoreCredit(
  tenantId: string,
  input: { systemId: string; customerId: string; satang: number; idempotencyKey: string; refundSaleId: string; byUserId?: string | null },
  tx: Tx,
): Promise<{ giftCardId: string; txnId: string; balanceAfter: number }> {
  const done = await tx.giftCardTxn.findUnique({ where: { tenantId_idempotencyKey: { tenantId, idempotencyKey: input.idempotencyKey } } });
  if (done) return { giftCardId: done.giftCardId, txnId: done.id, balanceAfter: done.balanceAfter };
  if (!input.systemId || !input.customerId || !Number.isInteger(input.satang) || input.satang <= 0) throw tenderErr("STORE_CREDIT_NOT_OWNER");
  let cardId: string | null = null;
  for (let i = 0; i < 5 && !cardId; i++) {
    const number = `SC-${randomCode(8, DIGITS)}`;
    await tx.$executeRaw`
      INSERT INTO "GiftCard" ("id", "tenantId", "systemId", "number", "pinHash", "initialSatang", "balanceSatang", "buyerCustomerId", "ownerCustomerId", "status", "kind", "createdAt", "updatedAt")
      VALUES (${`sc${randomCode(23, "0123456789abcdefghijklmnopqrstuvwxyz")}`}, ${tenantId}, ${input.systemId}, ${number}, ${sha256(`${number}:${randomCode(32, DIGITS)}`)}, ${input.satang}, 0,
              ${input.customerId}, ${input.customerId}, 'ACTIVE'::"GiftCardStatus", 'STORE_CREDIT'::"GiftCardKind", now(), now())
      ON CONFLICT DO NOTHING`;
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "GiftCard" WHERE "tenantId" = ${tenantId} AND "systemId" = ${input.systemId} AND "ownerCustomerId" = ${input.customerId} AND kind = 'STORE_CREDIT'::"GiftCardKind" FOR UPDATE`;
    cardId = rows[0]?.id ?? null;
  }
  if (!cardId) throw tenderErr("GIFT_CARD_CHANGED", "ออกเครดิตร้านไม่สำเร็จ — ลองอีกครั้ง");
  // POS P2.9 ▸ fix1 H3 (มติ 4): อ่านสถานะสมาชิกซ้ำใต้ล็อกบัตร — ถูกรวมไปแล้ว (MERGED) ⇒ ไม่ออกเครดิตให้คนที่ไม่มีอยู่แล้ว (ธุรกรรมย้อนทั้งก้อน) ◂
  const owner = await tx.customer.findFirst({ where: { id: input.customerId, tenantId }, select: { status: true } });
  if (!owner || owner.status === "MERGED") throw tenderErr("STORE_CREDIT_NOT_OWNER", "สมาชิกนี้ถูกรวมกับสมาชิกอื่นแล้ว — คืนเป็นเครดิตของสมาชิกที่เก็บไว้หรือวิธีอื่น");
  const upd = await tx.giftCard.update({ where: { id: cardId }, data: { balanceSatang: { increment: input.satang } }, select: { balanceSatang: true, status: true } });
  if (upd.status === "DEPLETED") await tx.giftCard.update({ where: { id: cardId }, data: { status: "ACTIVE" } });
  const txn = await tx.giftCardTxn.create({
    data: { tenantId, giftCardId: cardId, type: "REFUND", satang: input.satang, balanceAfter: upd.balanceSatang, refType: "PosRefund", refId: input.refundSaleId, byUserId: input.byUserId ?? null, idempotencyKey: input.idempotencyKey },
  });
  return { giftCardId: cardId, txnId: txn.id, balanceAfter: upd.balanceSatang };
}

/** POS P2.9 ▸ fix3 N4: id บัตร → หมายเลขบัตร (เทียบคำขอซ้ำของบิลเดิม · ฝั่งเซิร์ฟเวอร์เท่านั้น ไม่ส่งออกไปจอ) ◂ */
export async function tenderCardNumbers(tenantId: string, giftCardIds: string[], db: Db = prisma): Promise<Map<string, string>> {
  const ids = [...new Set(giftCardIds.filter(Boolean))];
  if (!ids.length) return new Map();
  const rows = await db.giftCard.findMany({ where: { tenantId, id: { in: ids } }, select: { id: true, number: true } });
  return new Map(rows.map((r) => [r.id, r.number]));
}

/** R2 (ช่องจอชำระ) — ร้านนี้เปิดใช้บัตรกำนัลในระบบสมาชิกใดอยู่ไหม (อ่านอย่างเดียว · บัตรใช้ข้ามสาขาได้ทั้งร้าน — CD11) */
export async function tenderEnabled(tenantId: string): Promise<boolean> {
  return (await prisma.giftCardSettings.count({ where: { tenantId, enabled: true } })) > 0;
}

/** R10 — ข้อมูลบัตรของแถวชำระ/แถวคืน (ใบเสร็จ · รายละเอียดบิล): ชนิด · เลขปิดบัง · ยอดหลังรายการนั้น (อ่านอย่างเดียว) */
export async function tenderCardInfo(tenantId: string, txnIds: string[]): Promise<{ txnId: string; giftCardId: string; kind: GiftCardKind; numberMasked: string; balanceAfterSatang: number }[]> {
  const ids = [...new Set(txnIds.filter(Boolean))];
  if (!ids.length) return [];
  const rows = await prisma.giftCardTxn.findMany({ where: { tenantId, id: { in: ids } }, select: { id: true, giftCardId: true, balanceAfter: true, giftCard: { select: { number: true, kind: true } } } });
  return rows.map((r) => ({ txnId: r.id, giftCardId: r.giftCardId, kind: r.giftCard.kind, numberMasked: maskTenderNumber(r.giftCard.number, r.giftCard.kind), balanceAfterSatang: r.balanceAfter }));
}

/**
 * รวมสมาชิกซ้ำ: ทั้งสองคนมีเครดิตร้าน (unique 1 ใบต่อสมาชิก) ⇒ ย้ายยอดของคนที่ถูกรวมเข้าใบของคนที่เก็บไว้ (ADJUST คู่ · ไม่มี JV — 2110 สมุดเดียวกัน)
 * ใบที่ว่างแล้วไม่มีเจ้าของ (DEPLETED) ⇒ การย้ายเจ้าของด้านหลังไม่ชน unique · มีคนเดียว/ไม่มี = ไม่ทำอะไร
 */
async function foldStoreCreditOnMerge(tx: Tx | null, scope: { tenantId: string; systemId: string }, input: { keepId: string; mergeId: string }): Promise<void> {
  const db: Db = tx ?? prisma;
  const both = await db.giftCard.findMany({ where: { ...scope, kind: "STORE_CREDIT", ownerCustomerId: { in: [input.keepId, input.mergeId] } }, select: { id: true, ownerCustomerId: true }, orderBy: { id: "asc" } });
  const keep = both.find((c) => c.ownerCustomerId === input.keepId);
  const gone = both.find((c) => c.ownerCustomerId === input.mergeId);
  if (!keep || !gone) return;
  const run = async (t: Tx) => {
    await t.$queryRaw`SELECT id FROM "GiftCard" WHERE id = ANY(${[keep.id, gone.id].sort()}::text[]) ORDER BY id FOR UPDATE`;
    const g = await t.giftCard.findUniqueOrThrow({ where: { id: gone.id }, select: { balanceSatang: true } });
    const k = await t.giftCard.update({ where: { id: keep.id }, data: { balanceSatang: { increment: g.balanceSatang }, ...(g.balanceSatang > 0 ? { status: "ACTIVE" } : {}) }, select: { balanceSatang: true } });
    await t.giftCard.update({ where: { id: gone.id }, data: { balanceSatang: 0, status: "DEPLETED", ownerCustomerId: null } });
    const stamp = `${gone.id}-${keep.id}`;
    await t.giftCardTxn.create({ data: { tenantId: scope.tenantId, giftCardId: gone.id, type: "ADJUST", satang: g.balanceSatang, balanceAfter: 0, refType: "MERGE", refId: keep.id, idempotencyKey: `giftcard-merge-out-${stamp}` } });
    await t.giftCardTxn.create({ data: { tenantId: scope.tenantId, giftCardId: keep.id, type: "ADJUST", satang: g.balanceSatang, balanceAfter: k.balanceSatang, refType: "MERGE", refId: gone.id, idempotencyKey: `giftcard-merge-in-${stamp}` } });
  };
  if (tx) await run(tx);
  else await prisma.$transaction((t) => run(t));
}
