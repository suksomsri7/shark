// account/index.ts — facade เดียวที่โมดูลอื่นได้รับอนุญาตให้ import (fitness F2.2 บังคับ)
// เงินทุกบาทจากระบบภายนอก (POS) เข้าบัญชีผ่านที่นี่ — โมดูลอื่นไม่รู้เลขบัญชี/gl เลย
// WO-0002 (contract 2.4): applyExternalSale (ขายสด) + reverseExternalSale (void)
//
// 🔴 ห้าม import raw prisma ที่นี่ (F5 baseline freeze) — query ผ่าน service.ts / gl.ts เท่านั้น

import type { AccountDocType, Prisma } from "@prisma/client";
import { handleBeamPaid, handleBeamFailed, cancelPaymentRequest } from "./payment-request";
import {
  convertDocument,
  createDocument,
  findExternalSaleDoc,
  upsertExternalCreditNoteDocument,
  findAccountLinkFor,
  findAccountLinkForPos,
  findDocByRef,
  findOrCreateCustomerContact,
  ensureNamedCustomerContact, // POS P2.1 ▸ ผู้ติดต่อของช่องทาง = ชื่อเดียวกัน 1 รายต่อสมุด (CD6 · ล็อกต่อสมุด+ชื่อ · รีวิว F2) ◂
  resolveProductIdsForExternalSale,
  setDocExternalRef,
  externalInvoiceWinner,
  setQuotationResponse,
  upsertExternalSaleDocument,
  supersedeExternalSaleAbb,
  bookTaxIdOf,
  vatConfigOf,
  voidExternalSaleDocument,
  type ExternalSaleDocLine,
} from "./service";
// CRM v2 · C0.3-A: ชนิด+คณิตศาสตร์บรรทัดเอกสาร (ไฟล์ `totals.ts` บริสุทธิ์ ไม่แตะ prisma) + ตัวจัดรูปเงิน
import { lineAmount, type LineInput } from "./totals";
import { baht, familyCreditByInvoice } from "./service";
// POS P3.6 ▸ วางบิล (เครดิตเทอม): ใบแจ้งหนี้ของบิล + ตัวอ่านภาพหนี้/เทอม/สถานะรับชำระ (service.ts · บล็อก POS P3.6) ◂
import { upsertPosCreditInvoiceDocument, posCreditTermsOfParty, posCreditOpenDocs, posCreditInvoicePaidInTx, posCreditAgingByParty, posCreditInvoiceState as posCreditInvoiceStateOf, posCreditRefundRoomInTx, ensureAccountContact as ensurePartyContact, normalizeTaxId as normTaxId } from "./service"; // POS P3.6 fix2 F1 ▸ ผู้ติดต่อตาม partyId เท่านั้น ◂
// ตัวกันข้อความเทคนิค (Prisma/SDK) หลุดถึงผู้ใช้ — ใช้ตอนแปลง exception เป็น `{ok:false, reason}` ของ facade
import { safeReason } from "./errors";
import { findOrCreateNoTaxIdBuyerContact } from "./service"; // ACC T2.11 ◂
// POS P1.6 ▸ ถอด VAT สูตรเดียวกับบิล POS ◂
import { splitIncludedVat } from "@/lib/money/vat";
import { DEFAULT_TIP_TREATMENT } from "@/lib/core/settings/defs/account";
import { docRateOfTreatment, treatmentOf } from "@/lib/money/vat-lines"; // ACC T1.8 ◂
// CRM C1.3 ▸ `accountSystemForCrm` (ท้ายไฟล์) — tenantDb (ไม่ใช่ prisma ดิบ · F5) + ตาม Party ที่ถูกรวมไปตัวปลายทาง
import { tenantDb as crmTenantDb } from "@/lib/core/db";
import * as crmPartyFacade from "@/lib/modules/party";
// ◂ CRM C1.3

// ราคาขายสินค้า POS (master data — ไม่กระทบ GL) เปิดผ่าน facade ให้โมดูล pos เรียก
export {
  updateAccountProductSalePrice,
  createAccountProductWithSalePrice,
} from "./service";

// POS P1.10 ▸ ใบเสร็จ/ใบกำกับภาษีอย่างย่อของ POS: config VAT ของสมุดที่ผูก (อ่านล้วน · vatRegistered · vatRateBp · posAbbreviatedInvoice) ◂
export { vatConfigOf } from "./service";
// ACC T0.1/T0.2 ▸ ตัวอ่านเดียวของค่ากฎหมาย + ประเภทผู้ประกอบการ (เฟสหลังและโมดูลอื่นอ่านผ่าน facade นี้) ◂
export {
  legalValueAt,
  vatRateBpAt,
  filingDeadlineOf,
  entityKindOf,
  isJuristicPayer,
  type EntityKind,
  type LegalValue,
  type LegalWarning,
} from "./legal-values";
import { vatRateBpAt, loadBookLegal } from "./legal-values"; // ACC T4.7 ◂ loadBookLegal (ทิป)

// M3.7 (ระบบสมาชิก v2 · ไทม์ไลน์ประวัติ) — เอกสารขาออกของ party หนึ่ง (อ่านอย่างเดียว · read-through)
//   ผู้เรียก: `member/history.ts` (dynamic import — account/index อยู่ในวงจรโหลดไฟล์ของโมดูลบัญชีเอง)
export { listDocsByParty, type PartyDocRow } from "./service";
// audit 1214 UR8 ▸ ตัวสร้างลิงก์ "หน้าเอกสาร" กลาง (pure) — ปฏิทิน (`calendar/links.ts`) และการ์ดบอร์ดงาน (`kanban/link-resolvers.ts`)
//   ใช้ผ่าน facade นี้ (dynamic import) แทนการต่อ `/docs/<type>/<id>` เอง (เอกสารฝั่งจ่าย/50 ทวิ เปิดแล้ว 404) ◂
export { accountDocHref, accountDocHrefFor } from "./doc-links";
export { isExpenseDocType, isExpenseSideDoc } from "./doc-side"; // audit 1214 S2-A ▸ บอร์ดงานตัดสินด่านดูเอกสารตามฝั่ง ◂ · RV2 (SF9) ▸ + ตามทิศ (50 ทวิ) ◂

// WO 4.1 (MAP §F.11) — คลังเรียกกลับเข้ามาเมื่อ item เปลี่ยน (ชื่อ/sku/หน่วย/ต้นทุน)
//   chokepoint inventory→account · ไม่ throw · ไม่ผูก/ไม่มีระบบ = { synced:false, reason }
export { syncItemToAccountProduct, type SyncResult } from "./inventory-link";

// WO 7.2 (§12 กล่องขาเข้า) — 🔴 **ห้าม re-export `./inbox` ที่นี่**: index.ts อยู่ในวงจร
//   service → bundle → inventory/service → inventory/account-bridge → account/index
//   ⇒ ถ้า index ดึง `./inbox` (ซึ่ง import service/attachment ต่อ) จะเกิดวงกลม
//   "Cannot access 'VISIBLE_DOC_TYPES' before initialization" ตั้งแต่ตอนโหลดโมดูล (เจอจริงตอน seed)
//   ตัวเรียกจริงคือ `src/lib/outbox-consumers.ts` ซึ่งเป็น composition root (อยู่นอก src/lib/modules
//   จึงไม่ติดกฎ F2.2) → ให้ import `@/lib/modules/account/inbox` ตรง ๆ เหมือนที่ทำกับ pos/account-bridge

/** ระบบบัญชีที่ผูกกับ POS ระบบนี้ (systemId) — null = ยังไม่เชื่อมบัญชี */
export async function posAccountSystemId(
  tenantId: string,
  posSystemId: string,
): Promise<string | null> {
  const link = await findAccountLinkForPos(tenantId, posSystemId);
  return link?.systemId ?? null;
}
import {
  postExternalSale,
  postExternalRefund,
  postExternalChannelCommission, // POS P2.1 ◂
  posSaleEntryPosted, // POS P2.1 ▸ fix round 1 (F1) ◂
  posSaleEntryInOtherBook, // POS HF-FU2 ▸ ACC-1 ◂
  posSalePaidContact, // POS P2.1 ▸ fix round 1 (F3) ◂
  ensureAccounting, // POS P2.1 ▸ ก่อนโพสต์คีย์ช่องทาง (R7) ◂
  externalSalePosted,
  postGiftCardSale as postGiftCardSaleGl,
  postGiftCardUse as postGiftCardUseGl,
  postGiftCardExpire as postGiftCardExpireGl,
  giftCardSaleEntryId as giftCardSaleEntryIdGl, // POS HF-GC ◂
  liabilityLedgerOf, // POS P2.9 ▸ R9 บัญชีพักทิป ◂
  postExternalDepositReceipt, // POS P2.9b ▸ R3 ◂
  postExternalDepositRefund, // POS P2.9b ▸ R8 ◂
  recordExternalSaleZeroEntry, // POS P2.9b ▸ fix4 มติ 1: เครื่องหมาย zero entry (แถวเดียวต่อบิล · ล้ม = โยน) ◂
  externalSaleZeroEntryRecorded, // POS P2.9b ▸ fix4 มติ 1: ประตูค่าคอมฯ ◂
  reverseFor,
  resolveMapping, // ACC T1.8 ▸ บัญชีเก็บแทน (COLLECTED_ON_BEHALF) ◂
  type GlCtx,
} from "./gl";
// WO 4.3 (§8.2) — บิล POS ที่มีรายการจัดชุด: ตัดสต็อกส่วนประกอบหลังสร้างเอกสารบิล
import { consumeBundleComponentsForDoc } from "./product";
import { createExpenseDoc as createExpenseDocRaw } from "./expense";

/**
 * รับยอดขายสดจากระบบภายนอก (POS) เข้าบัญชี
 * 1) หา AccountSystemLink (POS↔Account) — ไม่เจอ = ไม่ post (หลัก standalone) ห้าม throw
 * 2) ถอด VAT จากยอดรวม: จด VAT → ฐาน = round(gross / (1 + rate)) · VAT = gross − ฐาน · ไม่จด → ฐาน = gross
 * 3) โพสต์ผ่าน gl.postExternalSale (idempotent ต่อ PosSale#refId#PAID)
 *
 * WO 4.2 (MAP §F.13) — ของเพิ่มที่ "ไม่ส่งก็ได้" (ไม่ส่ง = พฤติกรรมเดิมเป๊ะทุกบรรทัด):
 *   `lines`    → สร้าง **เอกสารบัญชี 1 ใบต่อบิล** พร้อมบรรทัดสินค้า ⇒ รายงาน "ขายอะไรดี" เห็นยอด POS
 *   `customer` → ผูกผู้ติดต่อฝั่งบัญชี (partyId ก่อน ตาม WO 3.1) ⇒ รายงาน "ขายใคร" เห็นยอด POS
 *   🔴 GL ไม่เปลี่ยนแม้แต่สตางค์เดียวไม่ว่าจะส่ง lines หรือไม่ — JV ยังคิดจาก grossSatang/payMethods เส้นเดิม
 *      เอกสารเป็นชั้น "รายงาน" เท่านั้น (ไม่โพสต์ GL ซ้ำ — ดู service.EXTERNAL_SALE_DOC_TYPE)
 */
export async function applyExternalSale(input: {
  tenantId: string;
  sourceSystemId: string; // POS AppSystem.id
  refId: string; // PosSale.id
  occurredAt: Date;
  grossSatang: number; // ยอดรวม (ราคารวม VAT ถ้าร้านจด)
  // ส่วนของยอดรวมที่มาจาก "บริการ" — ไม่ระบุ = ถือเป็นขายสินค้าทั้งก้อน (พฤติกรรมเดิม)
  serviceGrossSatang?: number;
  // POS P2.9 ▸ STORED_VALUE = บัตรของขวัญ/เครดิตร้านของ POS (เงินรับล่วงหน้า) → Dr 2110 (มติ 1 · CD1b · เพิ่มล้วน) ◂
  // POS P3.6 ▸ ON_ACCOUNT = วางบิล (เครดิตเทอม) → Dr 1100 ผู้ติดต่อของบริษัท (onAccount ต้องส่งคู่กัน) ◂
  payMethods: { channel: "CASH" | "TRANSFER" | "PROMPTPAY" | "DEPOSIT" | "ROOM_CHARGE" | "PLATFORM" | "STORED_VALUE" | "ON_ACCOUNT"; amountSatang: number }[];
  /**
   * POS P3.6 ▸ R7 มติ 3 4 (เพิ่มล้วน · ไม่ส่ง = เดิมทุกไบต์): บิลวางบิลของลูกค้าองค์กร — partyId = Party ของบริษัท (ผู้ติดต่อสมุดหาด้วย partyId ก่อน) ·
   *   dueDate = วันครบกำหนด "YYYY-MM-DD" (วันไทย) · termDays = เทอมที่ใช้ ⇒ JV Dr 1100 (ผู้ติดต่อบริษัท) / Cr รายได้ + 2200 (postExternalSale เดิม JV เดียว) ·
   *   เอกสาร = INVOICE AWAITING_PAYMENT + dueDate (ไม่ใช่ ABB/TAX_INVOICE · ไม่ขึ้นกับสวิตช์ใบกำกับอย่างย่อ) ◂
   */
  onAccount?: { partyId: string; dueDate: string; termDays: number };
  /**
   * POS P2.9 ▸ R9 (มติ 7 · เพิ่มล้วน): ทิปที่อยู่ในเงินที่รับ (Σ payMethods = gross + tip) → Cr บัญชีพักทิป `ledgerId` (LIABILITY ของสมุดที่ผูกเท่านั้น)
   *   ไม่ส่ง = เดิมทุกไบต์ (ผู้เรียกตัดทิปออกจาก payMethods เอง) · บัญชีไม่ใช่หนี้สินของสมุดนี้/ถูกเก็บ = โยน (คิวลองใหม่ — เงินเกินห้ามหายเงียบ) ◂
   */
  tip?: { satang: number; ledgerId: string };
  /** POS P2.1 (เพิ่มล้วน · มติ 1 / CD6): ชื่อช่องทางขาย — แถว PLATFORM ลงลูกหนี้ 1100 ผูกผู้ติดต่อชื่อนี้ (ไม่ส่ง/ไม่มีแถว PLATFORM = เดิมทุกไบต์) */
  channelName?: string | null;
  /** WO 4.2 — บรรทัดของบิล (สตางค์ · ราคาต่อหน่วยตามที่ขายจริง = รวม VAT เมื่อร้านจด VAT)
   *  Σ(qty×unitPriceSatang − discountSatang) ต้องเท่ากับ grossSatang เป๊ะ ไม่งั้นไม่บันทึกอะไรเลย */
  lines?: {
    itemId?: string | null; // InvItem.id (คลังกลาง — WO 4.1)
    accountProductId?: string | null; // AccountProduct.id (ถ้าผู้เรียกรู้ตรง ๆ)
    name: string;
    qty: number;
    unitPriceSatang: number;
    vatRateBp?: number;
    discountSatang?: number;
    /** ACC T1.8 (เพิ่มล้วน · ไม่ส่งทุกบรรทัด = ทางเดิมทุกไบต์): ชนิด VAT ของบรรทัด STANDARD | ZERO_RATED | EXEMPT | ON_BEHALF (ยอดบรรทัด = หลังเกลี่ยส่วนลดระดับบิลแล้ว) */
    vatTreatment?: string | null;
  }[];
  /** WO 4.2 — ลูกค้าของบิล (ไม่ส่ง/ไม่มี = ลูกค้าเดินเข้าร้าน → เอกสารไม่ผูกผู้ติดต่อ) */
  customer?: {
    memberId?: string | null;
    partyId?: string | null;
    name?: string | null;
    phone?: string | null;
  };
  /** เลขใบเสร็จของ POS — ใช้เป็นเลขที่เอกสารถ้ายังว่างในสมุดเล่มนี้ */
  receiptNo?: string | null;
  /** POS P1.13 (R2 · CD1 · CD4 · เพิ่มล้วน): ผู้ซื้อขอใบกำกับภาษีเต็มรูปตอนชำระ — สมุดจด VAT ⇒ ชั้นเอกสารเป็น TAX_INVOICE (แทน ABB)
   *  ผู้ติดต่อ = ผู้ซื้อ (จับด้วยเลขผู้เสียภาษี+สาขาก่อน · ไม่ผูก partyId ของสมาชิก — มติ 1) · GL เหมือนบิลไม่มีผู้ซื้อทุกสตางค์ · ไม่ส่ง = เดิมทุกไบต์ */
  buyer?: { kind: "PERSON" | "JURISTIC"; name: string; taxId: string; branchCode: string; address: string; email: string | null };
  /**
   * POS P2.9b ▸ R5 มติ 1 15 (เพิ่มล้วน · ไม่ส่ง = JV/เอกสารเดิมทุกไบต์) — บิลที่ใช้มัดจำของ POS (แถว DEPOSIT ที่อ้างใบรับมัดจำ):
   *   depositVatSatang = Σ VAT ของมัดจำที่ใช้ (VAT ออกไปแล้วตอนรับมัดจำ) ⇒ Dr 2110 = ยอดมัดจำ − depositVat · Cr 2200 = VAT(ยอด) − depositVat (ไม่มี VAT ซ้ำ) ·
   *   depositGrossSatang = ยอดมัดจำที่หัก (รวม VAT) → เอกสาร depositDeducted + VAT สุทธิ (รูปเดียวกับใบแจ้งหนี้หักมัดจำ gl.ts INVOICE)
   *   owner line: เจ้าของบัญชียืนยัน VAT ตอนรับมัดจำ (O24 family) ก่อนเปิดใช้จริง ◂
   */
  depositVatSatang?: number;
  depositGrossSatang?: number;
  /**
   * TAXOPT F1 (เพิ่มล้วน · ไม่ส่ง = เดิมทุกไบต์) — บิลที่ชำระด้วยบัตรแลกบริการที่ระบุ (แถว STORED_VALUE ของบัตร SPECIFIED_SERVICE):
   *   storedValueVatSatang = Σ ส่วนภาษีที่ออกแล้วตอนขายบัตร ⇒ Dr 2110 ลดเท่านี้ · ภาษีขายของบิลลดเท่านี้ (ไม่มี VAT ซ้ำตอนใช้ · CVI §8 [V]) ·
   *   storedValueGrossSatang = ยอดที่บัตรจ่าย (รวม VAT) → ชั้นเอกสารหักออกแบบเดียวกับมัดจำ (ใบกำกับของบิลไม่รวมส่วนของบัตร) ◂
   */
  storedValueVatSatang?: number;
  storedValueGrossSatang?: number;
  /**
   * TAXOPT2 (เพิ่มล้วน · ไม่ส่ง = เดิมทุกไบต์) — ส่วนหนึ่งของ storedValueVatSatang ที่มาจากบัตรแลกบริการที่ขายก่อนจด VAT ซึ่งเจ้าของเลือก "ไม่คิด VAT ตอนใช้":
   *   ภาษีขาย/เอกสารลดเท่ากับบัตร SS แต่ **ไม่ตัด Dr 2110** (หนี้สินของบัตรนี้เต็มยอด — ไม่มีภาษีตอนขาย) ⇒ ส่วนนี้อยู่ในรายได้ (Dr 2110 / Cr รายได้ เต็มยอด) ◂
   */
  storedValueNoVatSatang?: number;
}): Promise<{ posted: boolean; reason?: string; docId?: string; fullTaxInvoice?: boolean; zeroEntry?: true; creditInvoice?: true /* POS P3.6 ▸ F2 ใบแจ้งหนี้ของบิลวางบิล ◂ */ }> {
  const link = await findAccountLinkForPos(input.tenantId, input.sourceSystemId);
  if (!link) return { posted: false, reason: "unlinked" };

  const ctx: GlCtx = { tenantId: input.tenantId, systemId: link.systemId };
  const { vatRegistered, vatRateBp, posAbbreviatedInvoice } = await vatConfigOf(link.systemId);

  const gross = input.grossSatang;
  // ACC T1.8 ▸ บิลที่มีบรรทัดไม่ใช่มาตรฐาน: VAT ถอดจากยอดบรรทัดมาตรฐานเท่านั้น (0%/ยกเว้น VAT 0 · เก็บแทนนอกฐานและไม่ใช่รายได้ → Cr บัญชีเก็บแทน) ·
  //   สูตรเดียวกับ PosSale (src/lib/money/vat-lines.ts splitBillVat — บรรทัดที่ส่งมาเกลี่ยส่วนลดแล้ว) · ไม่มีชนิด = ทางเดิมทุกไบต์ ◂
  const t18 = (input.lines ?? []).some((l) => treatmentOf(l.vatTreatment) !== "STANDARD");
  const t18Amt = (l: { qty: number; unitPriceSatang: number; discountSatang?: number }) => l.qty * l.unitPriceSatang - (l.discountSatang ?? 0);
  const onBehalf = t18 ? (input.lines ?? []).filter((l) => treatmentOf(l.vatTreatment) === "ON_BEHALF").reduce((n, l) => n + t18Amt(l), 0) : 0;
  const t18StdGross = t18 ? (input.lines ?? []).filter((l) => treatmentOf(l.vatTreatment) === "STANDARD").reduce((n, l) => n + t18Amt(l), 0) : gross;
  // POS P1.6 ▸ สูตรเดียวกับ PosSale.vatSatang (src/lib/money/vat.ts) ◂
  const { vatSatang: vatFull } = vatRegistered ? splitIncludedVat(t18StdGross, vatRateBp) : { vatSatang: 0 };
  const baseFull = gross - onBehalf - vatFull;
  // POS P2.9b ▸ R5: VAT ของมัดจำที่ใช้ (สมุดไม่จด VAT = 0 · ไม่เกิน VAT ของบิล/ยอดมัดจำ) — ไม่ส่ง = 0 ⇒ ทุกบรรทัดเดิม ◂
  const depositRows = input.payMethods.filter((p) => p.channel === "DEPOSIT").reduce((n, p) => n + p.amountSatang, 0);
  // POS P2.9b ▸ fix1 มติ 3 (hunt D2): หักตามที่บันทึก/ลงไว้ตอนรับมัดจำเสมอ (สมุดเลิกจด VAT ภายหลัง = ไม่คิดใหม่ — ส่วนเกิน VAT ของบิลลดฐานรายได้) ◂
  const depositVat = Number.isInteger(input.depositVatSatang) && input.depositVatSatang! > 0 ? Math.min(input.depositVatSatang!, depositRows) : 0;
  // POS P2.9b ▸ fix1 มติ 1 (R1 F2): VAT มัดจำที่ปล่อยเกิน VAT ของบิล (เศษสตางค์ที่ออกกับแถวสุดท้าย) = ส่วนที่ "รวม VAT ไปแล้ว" ⇒ ลดฐานรายได้ของบิล (ไม่ตัดทิ้ง) ⇒ 2110 สุทธิ 0 ◂
  // TAXOPT F1 ▸ ส่วนภาษีของบัตรแลกบริการ (ไม่เกินยอดแถว STORED_VALUE) — รวมกับมัดจำเป็น "ภาษีที่ออกไปแล้ว" ชุดเดียว ◂
  const svRows = input.payMethods.filter((p) => p.channel === "STORED_VALUE").reduce((n, p) => n + p.amountSatang, 0);
  const svVat = Number.isInteger(input.storedValueVatSatang) && input.storedValueVatSatang! > 0 ? Math.min(input.storedValueVatSatang!, svRows) : 0;
  const prepaidVat = depositVat + svVat;
  // TAXOPT2 REVIEW-FIX ▸ บิลที่บัตรที่ไม่มี VAT ตอนใช้ (บัตรแลกบริการ · บัตรก่อนจด VAT ที่ไม่คิด VAT) + มัดจำ จ่ายครบมูลค่าขาย = ไม่มีมูลค่าขายใหม่ (ไม่มีชั้นเอกสารของบิลนี้ — เงื่อนไขเดียวกับข้างล่าง
  //   และกับ PosSale.vatSatang ของ createSale) ⇒ ภาษีขายของบิล 0 พอดี · เศษปัดที่เหลือ (ภาษีสะสมของบัตร 1,962 กับ VAT ของบิล 1,963) ไปอยู่ในฐานรายได้ —
  //   เดิมค้างเป็น Cr 2200 1 สตางค์ที่ไม่มีใบกำกับ (รายงานภาษีขายถูกธงฐาน×อัตรา) · บิลที่ไม่ส่ง storedValueGrossSatang = เดิมทุกไบต์ ◂
  const svCovers = (input.storedValueGrossSatang ?? 0) > 0 && (input.storedValueGrossSatang ?? 0) + (input.depositGrossSatang ?? 0) >= gross - onBehalf;
  const vatRest = Math.max(0, vatFull - prepaidVat);
  const vat = svCovers ? 0 : vatRest;
  // TAXOPT2 ▸ ส่วน NO_VAT: ไม่ตัด 2110 → เพิ่มฐานรายได้เท่ากัน (สมดุล: Dr ลดเท่า SS เท่านั้น) ◂
  const svNoVat = Number.isInteger(input.storedValueNoVatSatang) && input.storedValueNoVatSatang! > 0 ? Math.min(input.storedValueNoVatSatang!, svVat) : 0;
  const base = baseFull - Math.max(0, prepaidVat - vatFull) + svNoVat + (svCovers ? vatRest : 0);

  // ── WO 4.2: ตรวจบรรทัดก่อนแตะอะไรทั้งสิ้น — ไม่ตรงยอด = ไม่โพสต์ ไม่สร้างเอกสาร (บิลเพี้ยนห้ามเข้าบัญชี) ──
  const lines = input.lines;
  if (lines && lines.length > 0) {
    const bad = lines.find(
      (l) =>
        !Number.isInteger(l.qty) ||
        l.qty <= 0 ||
        !Number.isInteger(l.unitPriceSatang) ||
        l.unitPriceSatang < 0 ||
        (l.discountSatang !== undefined && (!Number.isInteger(l.discountSatang) || l.discountSatang < 0)),
    );
    if (bad)
      return {
        posted: false,
        reason: `บรรทัด "${bad.name}" มีจำนวน/ราคา/ส่วนลดไม่ถูกต้อง (ต้องเป็นจำนวนเต็มสตางค์ และไม่ติดลบ) — ไม่บันทึกบัญชี`,
      };
    const sum = lines.reduce((n, l) => n + l.qty * l.unitPriceSatang - (l.discountSatang ?? 0), 0);
    if (sum !== gross)
      return {
        posted: false,
        reason: `ยอดรวมของบรรทัด (${sum} สตางค์) ไม่เท่ากับยอดบิล (${gross} สตางค์) — ไม่บันทึกบัญชี`,
      };
  }

  // ช่องทางเงิน → บัญชีขา Dr (ขา Cr รายได้/VAT คงเดิม):
  //   CASH → 1000 (CASH) · TRANSFER/PROMPTPAY → 1010 (BANK)
  //   DEPOSIT → 2110 (DEPOSIT_RECEIVED ลดหนี้สินมัดจำรับ) · ROOM_CHARGE → 1100 (AR ลูกหนี้)
  //   POS P2.1: PLATFORM → ลูกหนี้แพลตฟอร์ม (PLATFORM_RECEIVABLE = 1100 · option A) ผูกผู้ติดต่อของช่องทาง
  const channelToKey = (
    ch: "CASH" | "TRANSFER" | "PROMPTPAY" | "DEPOSIT" | "ROOM_CHARGE" | "PLATFORM" | "STORED_VALUE" | "ON_ACCOUNT", // POS P3.6 ◂
  ): "CASH" | "BANK" | "DEPOSIT_RECEIVED" | "AR" => {
    switch (ch) {
      case "ON_ACCOUNT": // POS P3.6 ▸ วางบิล = ลูกหนี้การค้า 1100 ผูกผู้ติดต่อของบริษัท ◂
        return "AR";
      case "CASH":
        return "CASH";
      case "DEPOSIT":
        return "DEPOSIT_RECEIVED";
      case "STORED_VALUE": // POS P2.9 ▸ บัตรของขวัญ/เครดิตร้าน = ลดเงินรับล่วงหน้า 2110 (มติ 1 · มติ 9 บัญชีเดียวกับมัดจำ) ◂
        return "DEPOSIT_RECEIVED";
      case "ROOM_CHARGE":
        return "AR";
      case "PLATFORM":
        return CHANNEL_GL_KEY["PLATFORM_RECEIVABLE"];
      default:
        return "BANK";
    }
  };
  // POS P2.1 ▸ มีแถว PLATFORM เท่านั้นที่ seed ผัง/หาผู้ติดต่อ (บิลอื่นไม่แตะอะไรเพิ่ม — JV เดิมทุกไบต์) ◂
  const hasPlatform = input.payMethods.some((p) => p.channel === "PLATFORM");
  if (hasPlatform) await ensureAccounting(ctx); // R7: คีย์ลูกหนี้แพลตฟอร์มต้องจับคู่ได้ก่อนโพสต์ (ห้ามตก 9999)
  const platformContactId = hasPlatform ? await platformContact(ctx, input.channelName) : null;
  // POS P3.6 ▸ R7: ผู้ติดต่อของบริษัท (partyId ก่อน · ผู้ซื้อ/ชื่อ Party เป็นข้อมูลตอนสร้างใหม่) — ก่อนโพสต์ JV (ขา 1100 ผูกผู้ติดต่อนี้) ◂
  const creditContactId = input.onAccount && input.payMethods.some((p) => p.channel === "ON_ACCOUNT") ? await posCreditContact(ctx, input.onAccount.partyId, input.buyer) : null;
  // POS P2.9b ▸ R5: ขา Dr 2110 ของแถวมัดจำลดด้วย depositVat (ส่วนที่เป็น VAT จ่ายไปแล้วตอนรับมัดจำ) · depositVat 0 = บรรทัดเดิม ◂
  let depVatLeft = depositVat;
  let svVatLeft = svVat - svNoVat; // TAXOPT F1 ◂ · TAXOPT2 ▸ เฉพาะส่วนของบัตร SS ◂
  const drLines = input.payMethods.map((p) => {
    let cut = p.channel === "DEPOSIT" ? Math.min(depVatLeft, p.amountSatang) : 0;
    depVatLeft -= cut;
    if (p.channel === "STORED_VALUE" && svVatLeft > 0) {
      const c2 = Math.min(svVatLeft, p.amountSatang);
      svVatLeft -= c2;
      cut += c2;
    }
    return {
      key: channelToKey(p.channel),
      amountSatang: p.amountSatang - cut,
      ...(p.channel === "PLATFORM" && platformContactId ? { contactId: platformContactId } : {}),
      ...(p.channel === "ON_ACCOUNT" && creditContactId ? { contactId: creditContactId } : {}), // POS P3.6 ◂
    };
  }).filter((l) => l.amountSatang > 0 || prepaidVat === 0);

  // ถอด VAT จากฝั่งบริการด้วยอัตราส่วนเดียวกับทั้งบิล แล้ว clamp ไม่ให้เกินฐานรวม
  const svcGross = Math.min(Math.max(0, Math.round(input.serviceGrossSatang ?? 0)), gross - onBehalf);
  const svcBase = gross - onBehalf > 0 ? Math.min(base, Math.round((base * svcGross) / (gross - onBehalf))) : 0;

  // POS P2.9 ▸ R9: ทิป → Cr บัญชีพักทิป (หนี้สินของสมุดนี้) · ตรวจทุกครั้งก่อนลง (บัญชีถูกเก็บ/ผิดชนิด = โยน ⇒ คิวลองใหม่ ไม่ลงผิดที่) ◂
  let tipCr: { accountId: string; amountSatang: number; note: string }[] | undefined;
  // ACC T4.7 (J6) ▸ ทิป 3 ทางตามค่าตั้งของสมุด `account.pos.tipTreatment` (skill domain-shark-accounting-cases §1.8 · คำเตือนที่ค่าตั้ง):
  //   LIABILITY (ทางเดิม P2.9 ทุกไบต์) · REVENUE_VAT (ค่าเริ่ม) = Cr รายได้ทิป + ภาษีขาย (ทิปรวม VAT) · STAFF_DIRECT = ทิปส่วนที่เป็นเงินสดไม่ผ่านบัญชีร้าน (ลดขา Dr เงินสด) ส่วนที่เหลือ = ทางเดิม ◂
  if (input.tip && input.tip.satang > 0) {
    const tipMode = (await loadBookLegal(ctx)).tipTreatment ?? DEFAULT_TIP_TREATMENT;
    let liab = input.tip.satang;
    if (tipMode === "REVENUE_VAT") {
      await ensureAccounting(ctx);
      const tv = vatRegistered ? splitIncludedVat(input.tip.satang, vatRateBp).vatSatang : 0;
      tipCr = [{ accountId: await resolveMapping(ctx, "TIP_REVENUE"), amountSatang: input.tip.satang - tv, note: "รายได้ทิป" }];
      if (tv > 0) tipCr.push({ accountId: await resolveMapping(ctx, "VAT_OUTPUT"), amountSatang: tv, note: "ภาษีขายของทิป" });
      liab = 0;
    } else if (tipMode === "STAFF_DIRECT") {
      const cashRow = drLines.find((l) => l.key === "CASH");
      const cut = cashRow ? Math.min(cashRow.amountSatang, liab) : 0;
      if (cashRow && cut > 0) cashRow.amountSatang -= cut;
      liab -= cut;
      tipCr = [];
    }
    if (liab > 0) {
      const ledger = await liabilityLedgerOf(ctx, input.tip.ledgerId);
      if (!ledger) throw new Error("บัญชีพักทิปของจุดขายนี้ใช้ไม่ได้ (ไม่ใช่หนี้สินของสมุดที่ผูก หรือถูกเก็บแล้ว) — แก้ที่ตั้งค่าการชำระเงินของ POS");
      tipCr = [...(tipCr ?? []), { accountId: ledger.id, amountSatang: liab, note: "ทิปรอจ่ายพนักงาน" }];
    }
    if (tipCr && tipCr.length === 0) tipCr = undefined;
  }
  // ACC T1.8 ▸ เก็บแทน → Cr บัญชีตาม mapping COLLECTED_ON_BEHALF (ผัง 2160 · ไม่ใช่รายได้ ไม่อยู่ในฐาน VAT — VAT §3) ◂
  if (onBehalf > 0) {
    await ensureAccounting(ctx);
    tipCr = [...(tipCr ?? []), { accountId: await resolveMapping(ctx, "COLLECTED_ON_BEHALF"), amountSatang: onBehalf, note: "เก็บแทนบุคคลอื่น (นอกฐาน VAT)" }];
  }
  // POS P2.9b ▸ fix3 มติ 1 (R3 F1): ทุกบรรทัดบัญชีสุทธิ 0 (เช่น บิลสุดท้ายที่มัดจำปล่อย VAT ครอบทั้งยอดหลังสมุดเลิกจด VAT) — ไม่มี JV ให้ลง ·
  //   ข้าม JV (ไม่โยน ⇒ คิว pos.sale.paid จบ DONE) · ชั้นเอกสารยังเขียนตามปกติ + เครื่องหมาย zeroEntry (fix4 มติ 1 3) ·
  //   fix4 มติ 4 (R4 F3 / hunter N3): เข้าเงื่อนไขนี้ด้วย = บิล ฿0 (ส่วนลด 100% · ไม่มีแถวจ่าย) — เดิม commitEntry โยน "ไม่มีบรรทัดบัญชี" ⇒ คิว DEAD ·
  //   ตอนนี้จบ DONE + เครื่องหมาย ไม่มี JV ไม่มีเอกสาร (บิลส่ง lines เฉพาะยอด > 0) · บิลอื่นทั้งหมด (มีบรรทัดบัญชีไม่ใช่ 0) = ทางเดิมทุกไบต์ ◂
  const zeroEntry = base === 0 && vat === 0 && !tipCr && drLines.every((l) => l.amountSatang === 0);
  const res = zeroEntry
    ? ({ skipped: true } as const)
    : await postExternalSale(ctx, {
        refId: input.refId,
        date: input.occurredAt,
        baseSatang: base,
        vatSatang: vat,
        serviceBaseSatang: svcBase,
        drLines,
        ...(tipCr ? { crExtra: tipCr } : {}), // POS P2.9 ◂
      });
  const posted = "entryId" in res;
  // POS HF-FU ▸ z fix2 (hunter H2): JV ขายของบิลนี้อยู่ในสมุดอื่นของร้านแล้ว (POS ถูกย้ายไปผูกสมุดนี้ทีหลัง) — จบก่อนชั้นเอกสาร: ไม่มีเอกสารขาย/เลขใบกำกับซ้ำในสมุดใหม่
  //   (เดิม P2002 โยนก่อนถึงชั้นเอกสาร ⇒ ผลที่เห็นเท่าเดิม ไม่มีข้อผิดพลาด) ◂
  if ("reason" in res && res.reason === "other-book") return { posted: false, reason: "other-book" };
  // POS P2.9b ▸ fix4 มติ 1 (R4 F2 / hunter N1): zero entry = เครื่องหมายแถวเดียวต่อบิล (gl.recordExternalSaleZeroEntry · ล้ม = โยน ⇒ คิวลองใหม่) —
  //   ประตูค่าคอมฯ (applyExternalChannelCommission) นับเครื่องหมายนี้แทน JV PAID ⇒ ค่าคอมฯ ของบิลนี้ลงได้ ◂
  if (zeroEntry) await recordExternalSaleZeroEntry(ctx, input.refId, { zeroEntry: true, refId: input.refId, grossSatang: gross, depositVatSatang: depositVat, vatFullSatang: vatFull });
  const zeroMark = zeroEntry ? ({ zeroEntry: true } as const) : {};

  // ── WO 4.2: ชั้นเอกสาร (ไม่มี lines = ข้ามทั้งบล็อก → เส้นทางเดิมทุกประการ) ──
  //    WO 8.1: เจ้าของปิด "ใบกำกับอย่างย่อจาก POS" ในหน้าตั้งค่า (§9.2) = ไม่สร้างชั้นเอกสารนี้
  //    POS P1.13: ผู้ซื้อขอใบกำกับเต็มรูป + สมุดจด VAT = สร้างใบเต็มรูปเสมอ (ลูกค้าขอเอกสารเอง ไม่ขึ้นกับสวิตช์ใบอย่างย่อ)
  // follow-up 3 (ป้องกัน): ใบเต็มรูปเฉพาะเมื่อสมุด "ออกใบกำกับได้" ณ ตอนลงบัญชี (จด VAT · เปิดใบอย่างย่อจาก POS · มีเลขผู้เสียภาษี · บิลมี VAT)
  //   ไม่ครบ = ถอยไปเส้น ABB/ใบเสร็จเดิม (ไม่ล้างสำเนาผู้ซื้อ · ฝั่ง POS เตือน ops) — หน้าขายปฏิเสธ NOT_ELIGIBLE ตั้งแต่ตอนชำระแล้ว
  // POS P3.6 ▸ R7 มติ 4: บิลวางบิล = ใบแจ้งหนี้ AWAITING_PAYMENT + dueDate เสมอ (ไม่ขึ้นกับสวิตช์ใบกำกับอย่างย่อ · ไม่มี ABB/TAX_INVOICE ของบิลนี้) ◂
  // POS P3.6 ▸ F2 (CD-P36-F2 · W16/W23): ใบแจ้งหนี้นี้ = "ใบแจ้งหนี้/ใบกำกับภาษี" ของบิลวางบิล (ไม่มี TAX_INVOICE แยก) · creditInvoice ⇒ ฝั่ง POS ไม่เตือน pos.taxInvoice ◂
  if (creditContactId && input.onAccount) return { posted, ...(await posCreditInvoiceLayer(ctx, input, lines, creditContactId, { vatRegistered, vatRateBp, ...(t18 && vatRegistered ? { vatSatang: vatFull } : {}) })), creditInvoice: true as const, ...zeroMark };
  const full = !!input.buyer && vatRegistered && posAbbreviatedInvoice && vat > 0 && (await bookTaxIdOf(link.systemId)) !== "";
  if (!lines || lines.length === 0 || (!posAbbreviatedInvoice && !full)) return { posted, ...zeroMark };
  // TAXOPT F1 ▸ บิลที่บัตรแลกบริการจ่ายครบ = ไม่มีมูลค่าขายใหม่/ใบกำกับใบที่สอง (ใบกำกับออกตอนขายบัตรแล้ว · CVI §8 "ตอนใช้ไม่ออกซ้ำ") ⇒ ไม่มีชั้นเอกสาร ◂
  if ((input.storedValueGrossSatang ?? 0) > 0 && (input.storedValueGrossSatang ?? 0) + (input.depositGrossSatang ?? 0) >= gross - onBehalf) return { posted, ...zeroMark };

  const contactId = full ? await resolveBuyerContact(ctx, input.buyer!) : await resolveExternalSaleContact(ctx, input.customer);
  const map = await resolveProductIdsForExternalSale(ctx.systemId, {
    itemIds: lines.map((l) => l.itemId ?? "").filter(Boolean),
    productIds: lines.map((l) => l.accountProductId ?? "").filter(Boolean),
  });
  // ACC T1.8 ▸ เอกสาร = มูลค่าขาย: บรรทัดเก็บแทนไม่อยู่ในเอกสาร · 0% / ยกเว้น ติดอัตราต่อบรรทัด (รายงานภาษีขาย/ภ.พ.30 อ่านกลุ่มจากนี่) ◂
  const docSrc = t18 ? lines.filter((l) => treatmentOf(l.vatTreatment) !== "ON_BEHALF") : lines;
  if (docSrc.length === 0) return { posted, ...zeroMark }; // บิลเก็บแทนล้วน = ไม่มีมูลค่าขาย ไม่มีเอกสารขาย (JV ลง 2120 แล้ว)
  const docLines: ExternalSaleDocLine[] = docSrc.map((l) => ({
    description: l.name,
    qty: l.qty,
    unitPrice: l.unitPriceSatang,
    discount: l.discountSatang ?? 0,
    vatRateBp: l.vatRateBp ?? (t18 ? docRateOfTreatment(treatmentOf(l.vatTreatment)) : null),
    productId:
      (l.accountProductId ? map.byProductId.get(l.accountProductId) : undefined) ??
      (l.itemId ? map.byItemId.get(l.itemId) : undefined) ??
      null,
  }));

  const doc = await upsertExternalSaleDocument({
    tenantId: ctx.tenantId,
    systemId: ctx.systemId,
    refSystemId: input.sourceSystemId,
    refId: input.refId,
    docNo: input.receiptNo ?? null,
    occurredAt: input.occurredAt,
    contactId,
    // ร้านจด VAT: ราคาหน้าร้าน "รวม VAT แล้ว" (เส้นเดียวกับที่ JV ถอด VAT ออกจากยอดรวม)
    vatMode: vatRegistered ? "INCLUDE" : "NONE",
    vatRegistered,
    vatRateBp,
    grandTotalSatang: gross - onBehalf,
    note: (input.receiptNo ? `ขายหน้าร้าน POS · ใบเสร็จ ${input.receiptNo}` : "ขายหน้าร้าน POS") + (onBehalf > 0 ? ` · เก็บแทน ฿${(onBehalf / 100).toFixed(2)} (นอกมูลค่าขาย)` : ""),
    lines: docLines,
    ...(t18 && vatRegistered ? { vatSatang: vatFull } : {}), // ACC T1.8 ▸ VAT เอกสาร = VAT ของ JV (ถอดจากกลุ่มมาตรฐาน) ◂
    ...(full ? { fullTaxInvoice: true, buyer: input.buyer } : {}), // POS P1.13 ▸ R2 · fix F4 สำเนาผู้ซื้อตามที่กรอก ◂
    // POS P2.9b ▸ มติ 15: หักมัดจำ (gross) + VAT สุทธิ ◂
    ...(input.depositGrossSatang && input.depositGrossSatang > 0 ? { depositDeductedSatang: input.depositGrossSatang, depositVatSatang: depositVat } : {}),
    // TAXOPT F1 ▸ ส่วนที่บัตรแลกบริการจ่าย = หักออกจากเอกสารแบบมัดจำ (ภาษีของส่วนนั้นอยู่ในใบกำกับตอนขายบัตร) ◂
    ...(input.storedValueGrossSatang && input.storedValueGrossSatang > 0 && !(input.depositGrossSatang && input.depositGrossSatang > 0) ? { depositDeductedSatang: input.storedValueGrossSatang, depositVatSatang: svVat } : {}),
    ...(input.storedValueGrossSatang && input.storedValueGrossSatang > 0 && input.depositGrossSatang && input.depositGrossSatang > 0 ? { depositDeductedSatang: input.depositGrossSatang + input.storedValueGrossSatang, depositVatSatang: prepaidVat } : {}),
  });
  // POS P2.9b ▸ fix4 มติ 3 (R4 F1 / hunter N4): บิล zero entry ไม่มี JV — เอกสารคือร่องรอยเดียวของบิลในบัญชี ⇒ สร้างเอกสารไม่สำเร็จ = โยน (คิวลองใหม่ · upsert idempotent ต่อ refId ·
  //   เครื่องหมาย zero entry มีแล้วไม่เขียนซ้ำ) แทนการจบ DONE โดยไม่มีเอกสาร · "ไม่โยน" ของ fix3 มติ 1 ใช้กับ JV ว่างเท่านั้น · บิลอื่น = ทางเดิม ◂
  if (!doc.ok && zeroEntry) throw new Error(`บิล POS ${input.refId} (ไม่มีบรรทัดบัญชี): สร้างเอกสารขายไม่สำเร็จ — ${doc.reason} · ลองใหม่อัตโนมัติ`);
  if (!doc.ok) return { posted, reason: doc.reason, ...zeroMark };
  // WO 4.3 (§8.2): บิล POS ที่ขาย "รายการจัดชุด" → ตัดสต็อกส่วนประกอบ
  //   ตัดเฉพาะตอนเอกสารถูก "สร้างใหม่" (created) — ยิงซ้ำด้วย refId เดิม upsert คืนใบเดิม ⇒ ไม่ตัดซ้ำ
  //   (ตัวที่ผูกคลังยังมีคีย์ idempotent ต่อบรรทัดซ้อนอีกชั้น)
  if (doc.created) await consumeBundleComponentsForDoc(ctx, doc.docId);
  return { posted, docId: doc.docId, ...(full ? { fullTaxInvoice: true } : {}), ...zeroMark };
}

// ─────────────────────────────────────────────────────────────
// POS P2.9b ▸ มัดจำของ POS — ใบรับเงินมัดจำ (VAT ตอนรับเงิน) + คืนเงินมัดจำคงเหลือ (มติ 1 3 5 · R3 R8) ◂
// 🔴 owner line (POS-OWNER-PENDING P2.9b): เจ้าของบัญชียืนยันโมเดล VAT ตอนรับมัดจำ (O24 family) + บัญชีเดียว 2110 (CD9) ก่อนเปิดใช้จริง ·
//    ย้อนได้ตราบที่ยังไม่มีมัดจำจริงใน prod · ไม่ผูกสมุด = {posted:false, reason:"unlinked"} ไม่ throw (มัดจำยังใช้ได้) · GL ล้ม = โยน ⇒ คิวลองใหม่
// POS ไม่รู้เลขบัญชี — ส่งยอด/VAT/ช่องทาง (CASH | TRANSFER | PROMPTPAY → 1000/1010)
const depositChannelKey = (ch: string): "CASH" | "BANK" => (ch === "CASH" ? "CASH" : "BANK");
/**
 * R3 — ใบรับเงินมัดจำของ POS (PosSale sourceModule POS_DEPOSIT): JV คีย์ PosSale#<ใบรับ>#PAID = Dr เงิน / Cr 2110 ฐาน / Cr 2200 VAT (ไม่มีรายได้) ·
 * เอกสาร DEPOSIT_RECEIPT (ชื่อ "ใบรับเงินมัดจำ" · + "/ใบกำกับภาษีอย่างย่อ" เมื่อสมุดจด VAT + เปิดใบกำกับอย่างย่อจาก POS — มติ 3) ไม่โพสต์ GL ซ้ำ
 */
export async function applyExternalDepositReceipt(input: {
  tenantId: string;
  sourceSystemId: string; // POS AppSystem.id
  refId: string; // PosSale.id ของใบรับมัดจำ
  occurredAt: Date;
  grossSatang: number;
  /** VAT ของมัดจำ (PosDeposit.vatSatang = PosSale.vatSatang ของใบรับ) — สมุดไม่จด VAT = 0 */
  vatSatang: number;
  payMethods: { channel: "CASH" | "TRANSFER" | "PROMPTPAY"; amountSatang: number }[];
  receiptNo?: string | null;
  lineName?: string;
  customer?: { memberId?: string | null; partyId?: string | null; name?: string | null; phone?: string | null };
}): Promise<{ posted: boolean; reason?: string; docId?: string }> {
  const link = await findAccountLinkForPos(input.tenantId, input.sourceSystemId);
  if (!link) return { posted: false, reason: "unlinked" };
  const ctx: GlCtx = { tenantId: input.tenantId, systemId: link.systemId };
  const { vatRegistered, vatRateBp, posAbbreviatedInvoice } = await vatConfigOf(link.systemId);
  const gross = input.grossSatang;
  if (!Number.isInteger(gross) || gross <= 0) return { posted: false, reason: "ยอดมัดจำต้องเป็นจำนวนเต็มสตางค์มากกว่า 0 — ไม่บันทึกบัญชี" };
  const paySum = input.payMethods.reduce((n, p) => n + p.amountSatang, 0);
  if (paySum !== gross) return { posted: false, reason: `ยอดรับมัดจำแยกตามวิธี (${paySum}) ไม่เท่ากับยอดมัดจำ (${gross}) — ไม่บันทึกบัญชี` };
  // POS P2.9b ▸ fix1 มติ 3: VAT ของใบรับ = VAT ที่ POS บันทึกตอนรับเงิน (PosDeposit.vatSatang) — ไม่คิดใหม่ตามค่าตั้งสมุด ณ เวลาลงบัญชี (ลงช้า/เลิกจดภายหลัง) ◂
  const vat = Number.isInteger(input.vatSatang) && input.vatSatang >= 0 && input.vatSatang <= gross ? input.vatSatang : 0;
  const res = await postExternalDepositReceipt(ctx, {
    refId: input.refId,
    date: input.occurredAt,
    baseSatang: gross - vat,
    vatSatang: vat,
    drLines: input.payMethods.map((p) => ({ key: depositChannelKey(p.channel), amountSatang: p.amountSatang })),
  });
  const posted = "entryId" in res;
  // POS HF-FU ▸ z fix2 (hunter H2): JV ของใบรับอยู่ในสมุดอื่นของร้านแล้ว (ย้ายสมุด) — จบก่อนชั้นเอกสาร (ไม่มีใบรับซ้ำในสมุดใหม่ · เดิม P2002 โยนก่อนถึงตรงนี้) ◂
  if ("reason" in res && res.reason === "other-book") return { posted: false, reason: "other-book" };
  const title = vatRegistered && posAbbreviatedInvoice && vat > 0 ? "ใบรับเงินมัดจำ/ใบกำกับภาษีอย่างย่อ" : "ใบรับเงินมัดจำ";
  const contactId = await resolveExternalSaleContact(ctx, input.customer);
  const doc = await upsertExternalSaleDocument({
    tenantId: ctx.tenantId,
    systemId: ctx.systemId,
    refSystemId: input.sourceSystemId,
    refId: input.refId,
    docNo: input.receiptNo ?? null,
    occurredAt: input.occurredAt,
    contactId,
    vatMode: vatRegistered ? "INCLUDE" : "NONE",
    vatRegistered,
    vatRateBp,
    grandTotalSatang: gross,
    note: input.receiptNo ? `${title} POS · ใบรับ ${input.receiptNo}` : `${title} POS`,
    lines: [{ description: input.lineName || "มัดจำ", qty: 1, unitPrice: gross, discount: 0, vatRateBp: null, productId: null }],
    depositReceipt: true,
    vatSatang: vat,
  });
  if (!doc.ok) return { posted, reason: doc.reason };
  return { posted, docId: doc.docId };
}

/**
 * R8 — คืนเงินมัดจำคงเหลือ (ใบคืน REFUND ของใบรับมัดจำ): JV คีย์ PosSale#<ใบคืน>#REFUNDED = Dr 2110 ฐาน + Dr 2200 VAT / Cr เงินตามวิธีคืน ·
 * ใบลดหนี้ (CREDIT_NOTE) อ้างเอกสาร DEPOSIT_RECEIPT ของใบรับ · ไม่แตะรายได้
 */
export async function applyExternalDepositRefund(input: {
  tenantId: string;
  sourceSystemId: string;
  refId: string; // PosSale.id ของใบคืน (docType REFUND)
  receiptRefId: string; // PosSale.id ของใบรับมัดจำ
  occurredAt: Date;
  grossSatang: number;
  /** VAT ของส่วนที่คืน (PosDepositTxn REFUND.vatSatang) */
  vatSatang: number;
  payMethods: { channel: "CASH" | "TRANSFER" | "PROMPTPAY"; amountSatang: number }[];
  docNo?: string | null;
  reason?: string | null;
}): Promise<{ posted: boolean; reason?: string; docId?: string }> {
  const link = await findAccountLinkForPos(input.tenantId, input.sourceSystemId);
  if (!link) return { posted: false, reason: "unlinked" };
  const ctx: GlCtx = { tenantId: input.tenantId, systemId: link.systemId };
  const { vatRegistered, vatRateBp } = await vatConfigOf(link.systemId);
  const gross = input.grossSatang;
  if (!Number.isInteger(gross) || gross <= 0) return { posted: false, reason: "ยอดคืนมัดจำต้องเป็นจำนวนเต็มสตางค์มากกว่า 0 — ไม่บันทึกบัญชี" };
  const paySum = input.payMethods.reduce((n, p) => n + p.amountSatang, 0);
  if (paySum !== gross) return { posted: false, reason: `ยอดคืนมัดจำแยกตามวิธี (${paySum}) ไม่เท่ากับยอดคืน (${gross}) — ไม่บันทึกบัญชี` };
  // POS P2.9b ▸ fix2 มติ 2 (hunter N1): VAT ของการคืน = VAT ที่มัดจำยังไม่ปล่อย (บันทึกตอนรับ) — ไม่คิดใหม่ตามค่าตั้งสมุด ณ ตอนคืน (เลิกจด VAT ภายหลัง) ⇒ 2110 สุทธิ 0 ◂
  const vat = Number.isInteger(input.vatSatang) && input.vatSatang >= 0 && input.vatSatang <= gross ? input.vatSatang : 0;
  const res = await postExternalDepositRefund(ctx, {
    refId: input.refId,
    date: input.occurredAt,
    baseSatang: gross - vat,
    vatSatang: vat,
    crLines: input.payMethods.map((p) => ({ key: depositChannelKey(p.channel), amountSatang: p.amountSatang })),
  });
  const posted = "entryId" in res;
  const src = await findDocByRef(link.systemId, "DEPOSIT_RECEIPT", "PosSale", input.receiptRefId);
  const reason = (input.reason ?? "").trim() || "คืนเงินมัดจำ";
  const doc = await upsertExternalCreditNoteDocument({
    tenantId: ctx.tenantId,
    systemId: ctx.systemId,
    refSystemId: input.sourceSystemId,
    refId: input.refId,
    sourceDocId: src?.id ?? null,
    docNo: input.docNo ?? null,
    occurredAt: input.occurredAt,
    contactId: null, // ใบรับมัดจำ walk-in ไม่มีผู้ติดต่อ · สมาชิก = เอกสารต้นทางถือผู้ติดต่อ (findDocByRef อ่าน id อย่างเดียว)
    vatMode: vatRegistered ? "INCLUDE" : "NONE",
    vatRegistered,
    vatRateBp,
    grandTotalSatang: gross,
    vatSatang: vat,
    reason,
    note: input.docNo ? `คืนเงินมัดจำ POS · ใบคืน ${input.docNo}` : "คืนเงินมัดจำ POS",
    lines: [{ description: "คืนเงินมัดจำ", qty: 1, unitPrice: gross, discount: 0, vatRateBp: null, productId: null }],
  });
  if (!doc.ok) return { posted, reason: doc.reason };
  return { posted, docId: doc.docId };
}
// ◂ POS P2.9b

/**
 * POS P1.13 (มติ 1 · CD4) — ผู้ติดต่อของผู้ซื้อใบกำกับเต็มรูป: เลขผู้เสียภาษี + สาขาชนะชื่อ (ใช้ผู้ติดต่อเดิมของร้านที่เลขตรง)
 * ไม่ส่ง partyId (ไม่งั้นผู้ติดต่อของสมาชิกที่ไม่มีเลขภาษีจะชนะ) · สร้างใหม่ = มีเลข/สาขา/ที่อยู่/อีเมล/ชนิดครบ
 */
async function resolveBuyerContact(
  ctx: GlCtx,
  buyer: { kind: "PERSON" | "JURISTIC"; name: string; taxId: string; branchCode: string; address: string; email: string | null },
): Promise<string> {
  // ACC T2.11 ▸ ไม่มีเลขผู้ซื้อ = กติกาจับคู่ของผู้ซื้อไม่มีเลข (ชื่อ+ที่อยู่+อีเมล · เฉพาะผู้ติดต่อที่ไม่มีเลข) ◂
  if (normTaxId(buyer.taxId) === "")
    return (await findOrCreateNoTaxIdBuyerContact({ tenantId: ctx.tenantId, systemId: ctx.systemId }, { name: buyer.name, address: buyer.address, email: buyer.email ?? null, legalType: buyer.kind === "PERSON" ? "PERSON" : "COMPANY" })).id;
  const contact = await findOrCreateCustomerContact(
    { tenantId: ctx.tenantId, systemId: ctx.systemId },
    {
      name: buyer.name,
      taxId: buyer.taxId,
      branchCode: buyer.branchCode || "00000",
      email: buyer.email ?? null,
      address: buyer.address,
      legalType: buyer.kind === "PERSON" ? "PERSON" : "COMPANY",
    },
  );
  return contact.id;
}

/**
 * POS P1.13 (R3 · CD1 · CD2 · มติ 4) — ออกใบกำกับภาษีเต็มรูปทีหลังแทนใบกำกับอย่างย่อของบิล POS (ทางเฉพาะของ POS · ไม่แตะ GL)
 * {ok:true, docId, docNo, created} | {ok:false, code}:
 *   UNLINKED (POS ไม่ผูกสมุด) · NOT_VAT (สมุดไม่จด VAT) · NO_ABB (ยังไม่มี ABB ของบิล — consumer ยังไม่ทำงาน · ลองใหม่ได้) ·
 *   NOT_LIVE (ABB ถูกยกเลิก/แทนไปแล้วโดยไม่มีใบเต็มรูป) · INTERNAL
 * ยิงซ้ำหลังออกแล้ว = ใบเดิม (created:false) · ไม่เคย throw
 */
export async function supersedeAbbWithTaxInvoice(input: {
  tenantId: string;
  sourceSystemId: string; // POS AppSystem.id
  refId: string; // PosSale.id
  buyer: { kind: "PERSON" | "JURISTIC"; name: string; taxId: string; branchCode: string; address: string; email: string | null };
}): Promise<{ ok: true; docId: string; docNo: string | null; created: boolean; buyerMatches?: boolean } | { ok: false; code: "UNLINKED" | "NOT_VAT" | "NO_ABB" | "NOT_LIVE" | "INTERNAL"; reason: string }> {
  try {
    const link = await findAccountLinkForPos(input.tenantId, input.sourceSystemId);
    if (!link) return { ok: false, code: "UNLINKED", reason: "POS นี้ยังไม่ผูกสมุดบัญชี" };
    const { vatRegistered } = await vatConfigOf(link.systemId);
    if (!vatRegistered) return { ok: false, code: "NOT_VAT", reason: "สมุดบัญชีไม่ได้จดภาษีมูลค่าเพิ่ม" };
    const ctx: GlCtx = { tenantId: input.tenantId, systemId: link.systemId };
    const abb = await findDocByRef(link.systemId, "TAX_INVOICE_ABB", "PosSale", input.refId);
    if (!abb) return { ok: false, code: "NO_ABB", reason: "ระบบบัญชียังไม่มีใบกำกับภาษีอย่างย่อของบิลนี้" };
    const contactId = await resolveBuyerContact(ctx, input.buyer);
    const res = await supersedeExternalSaleAbb({
      tenantId: input.tenantId,
      systemId: link.systemId,
      abbDocId: abb.id,
      contactId,
      buyer: input.buyer, // POS P1.13 fix F1 (ตรวจผู้ซื้อของใบเดิม) + F4 (สำเนาผู้ซื้อตามที่กรอก) ◂
    });
    if (!res.ok) return { ok: false, code: res.code === "NOT_FOUND" ? "NO_ABB" : res.code, reason: res.reason };
    return res;
  } catch (e) {
    return { ok: false, code: "INTERNAL", reason: safeReason(e, "ออกใบกำกับภาษีเต็มรูปไม่สำเร็จ") };
  }
}
/** ชื่อตามข้อสอบ P1.13 (ตารางชื่อ #16) — ตัวเดียวกับ supersedeAbbWithTaxInvoice */
export const convertAbbToTaxInvoice = supersedeAbbWithTaxInvoice;

// POS P1.13 ▸ R5 · CD3: ค้นนิติบุคคลกรมพัฒน์ฯ — POS เรียกผ่าน facade เท่านั้น (กุญแจอยู่ใน env ของ prod · ไม่มีกุญแจ = DBD_REASON.noKey) ◂
export { lookupJuristic, isDbdConfigured, DBD_REASON, type DbdLookupResult } from "./dbd";

/**
 * ผู้ติดต่อของบิล POS — partyId ก่อน (WO 3.1) แล้วค่อยเบอร์/ชื่อ ตามลำดับของ `findOrCreateCustomerContact`
 * ไม่มีข้อมูลลูกค้าเลย = **ลูกค้าเดินเข้าร้าน** → คืน null (เอกสารไม่ผูกผู้ติดต่อ · รายงานจัดเป็น "ไม่ระบุคู่ค้า")
 * — ตั้งใจไม่สร้างผู้ติดต่อ "ลูกค้าทั่วไป" ก้อนเดียวรวมทุกคน เพราะจะกลายเป็นลูกค้าอันดับ 1 ปลอม ๆ ในรายงาน
 */
async function resolveExternalSaleContact(
  ctx: GlCtx,
  customer?: { memberId?: string | null; partyId?: string | null; name?: string | null; phone?: string | null },
): Promise<string | null> {
  if (!customer) return null;
  const name = (customer.name ?? "").trim();
  const phone = (customer.phone ?? "").trim();
  if (!customer.partyId && !name && !phone) return null;
  const contact = await findOrCreateCustomerContact(
    { tenantId: ctx.tenantId, systemId: ctx.systemId },
    {
      // ไม่มีชื่อ (สมาชิกที่กรอกแค่เบอร์) → ใช้เบอร์เป็นชื่อชั่วคราว เหมือนกติกา Party ของ WO 3.1
      name: name || phone || "ลูกค้า POS",
      phone: phone || null,
      partyId: customer.partyId ?? null,
    },
  );
  return contact.id;
}

/**
 * กลับรายการยอดขาย POS ที่ถูก void — reversal ครบทุกขา (idempotent)
 * ไม่เชื่อมบัญชี = ไม่มีอะไรกลับ (posted: false)
 * WO 4.2: ถ้าบิลนั้นมีเอกสารบัญชี (POS ส่ง lines) → ยกเลิกเอกสารด้วย (VOIDED ไม่ลบบรรทัด)
 */
export async function reverseExternalSale(input: {
  tenantId: string;
  sourceSystemId: string;
  refId: string;
}): Promise<{ posted: boolean; docVoided?: boolean }> {
  const link = await findAccountLinkForPos(input.tenantId, input.sourceSystemId);
  if (!link) return { posted: false };

  const ctx: GlCtx = { tenantId: input.tenantId, systemId: link.systemId };
  const reversed = await reverseFor(ctx, "PosSale", input.refId, "POS void บิล");
  const voided = await voidExternalSaleDocument(input.tenantId, link.systemId, input.refId, "POS void บิล");
  return { posted: reversed.length > 0, docVoided: voided.voided };
}

// ─────────────────────────────────────────────────────────────
// POS P1.8 ▸ คืนเงินหน้าร้าน → ใบลดหนี้ + กลับรายการตามสัดส่วน (REVIEW #6) ◂
//
// 🔴 ร้านที่ไม่ผูกบัญชีกับ POS = { posted:false, reason:"unlinked" } **ห้าม throw** (หลัก standalone เดียวกับ applyExternalSale)
// 🔴 GL: Dr รายได้ (สินค้า/บริการตามสัดส่วนบรรทัดบริการ) + Dr ภาษีขาย · Cr เงินสด/ธนาคารตามวิธีคืน — idempotent ต่อใบคืน
//    VAT ถอดด้วย splitIncludedVat สูตรเดียวกับ PosSale.vatSatang ของใบคืน · JV/ใบกำกับของบิลเดิมไม่ถูกแตะ (CD6)
// 🔴 ชั้นเอกสาร: CREDIT_NOTE 1 ใบต่อใบคืน อ้าง ABB ของบิลเดิม (findDocByRef) · เลขที่ = เลขใบคืนของ POS
//    สร้างเฉพาะเมื่อส่ง lines และร้านเปิด "ใบกำกับอย่างย่อจาก POS" (กติกาเดียวกับชั้นเอกสารของ applyExternalSale)
//    POS ไม่เห็นเลขบัญชีใด ๆ (D3)
export async function applyExternalRefund(input: {
  tenantId: string;
  sourceSystemId: string; // POS AppSystem.id
  refId: string; // PosSale.id ของใบคืน (docType REFUND)
  saleRefId: string; // PosSale.id ของบิลเดิม (หา ABB)
  occurredAt: Date;
  grossSatang: number; // ยอดคืน (รวม VAT ถ้าร้านจด)
  /** ส่วนของยอดคืนที่เป็นบริการ (กลับ 4030) — ไม่ส่ง = สินค้าทั้งก้อน */
  serviceGrossSatang?: number;
  // POS P2.9 ▸ STORED_VALUE = คืนเข้าบัตรของขวัญ/เครดิตร้าน → Cr 2110 (R6 R7 · เพิ่มล้วน) ◂
  // POS P3.6 ▸ ON_ACCOUNT = คืนบนบิลวางบิล → Cr 1100 ผู้ติดต่อของบิล (ลดหนี้) + ใบลดหนี้อ้างใบแจ้งหนี้ ◂
  payMethods: { channel: "CASH" | "TRANSFER" | "PROMPTPAY" | "DEPOSIT" | "ROOM_CHARGE" | "PLATFORM" | "STORED_VALUE" | "ON_ACCOUNT"; amountSatang: number }[];
  /** POS P2.1 (เพิ่มล้วน): ชื่อช่องทางขาย — แถว PLATFORM (แพลตฟอร์มคืนลูกค้า) ลดลูกหนี้ 1100 ของผู้ติดต่อนี้ */
  channelName?: string | null;
  /** บรรทัดของใบคืน (Σ qty×unitPrice − discount = grossSatang เป๊ะ) — ไม่ส่ง/ว่าง = ไม่มีชั้นเอกสาร */
  lines?: { itemId?: string | null; name: string; qty: number; unitPriceSatang: number; discountSatang?: number; vatTreatment?: string | null /* ACC T1.8 ◂ */ }[];
  docNo?: string | null; // เลขใบคืนของ POS
  reason?: string | null;
  // POS P1.16 ▸ R5b(a): VAT ของใบคืน POS (PosSale.vatSatang) — ส่งมา = ใช้ตัวนี้ทั้ง JV และใบลดหนี้ (สมุดจด VAT)
  //   ⇒ คืนครบหลายใบ Σ VAT = VAT ของบิลเป๊ะ · 2200 ของบิลสุทธิ 0 · ไม่ส่ง/ผิดรูป = ถอดจากยอดแบบเดิม ◂
  vatSatang?: number;
  /** POS P2.9b ▸ fix4 มติ 2 (เพิ่มล้วน): บิลเดิมจ่ายด้วยมัดจำ (VAT ส่วนนั้นออกไปแล้วตอนรับมัดจำ) — VAT ของใบคืนใช้ตามที่ส่งมาแม้สมุดเลิกจด VAT ภายหลัง ◂ */
  depositPaid?: boolean;
  /**
   * TAXOPT F1 (เพิ่มล้วน · ไม่ส่ง = เดิมทุกไบต์) — ส่วนที่คืนกลับเข้าบัตรแลกบริการที่ระบุ: storedValueGrossSatang = ยอด (รวม VAT) ที่คืนเข้าบัตร SS ·
   *   storedValueVatSatang = ส่วนภาษีที่ออกตอนขายบัตรซึ่งกลับไปค้างกับบัตร ⇒ Cr 2110 / Dr รายได้ ลดเท่านี้ (ไม่แตะภาษีขาย) ·
   *   ใบลดหนี้ไม่รวมส่วนของบัตร (ใบกำกับของบิลก็ไม่รวม — ภาษีส่วนนั้นอยู่ในใบกำกับตอนขายบัตร) ◂
   */
  storedValueGrossSatang?: number;
  storedValueVatSatang?: number;
}): Promise<{ posted: boolean; reason?: string; docId?: string }> {
  // ไม่ผูก = จบเงียบ · ความล้มของ GL (งวดปิด/ผังไม่ครบ) โยนต่อแบบ applyExternalSale ⇒ คิวลองใหม่ ไม่ปิดเงียบ ๆ
  const link = await findAccountLinkForPos(input.tenantId, input.sourceSystemId);
  if (!link) return { posted: false, reason: "unlinked" };
  const ctx: GlCtx = { tenantId: input.tenantId, systemId: link.systemId };
  const { vatRegistered, vatRateBp, posAbbreviatedInvoice } = await vatConfigOf(link.systemId);
  const gross = input.grossSatang;
  if (!Number.isInteger(gross) || gross <= 0) return { posted: false, reason: "ยอดคืนต้องเป็นจำนวนเต็มสตางค์มากกว่า 0 — ไม่บันทึกบัญชี" };
  const paySum = input.payMethods.reduce((n, p) => n + p.amountSatang, 0);
  if (paySum !== gross) return { posted: false, reason: `ยอดคืนแยกตามวิธี (${paySum}) ไม่เท่ากับยอดใบคืน (${gross}) — ไม่บันทึกบัญชี` };
  const lines = input.lines ?? [];
  if (lines.length > 0) {
    const bad = lines.find((l) => !Number.isInteger(l.qty) || l.qty <= 0 || !Number.isInteger(l.unitPriceSatang) || l.unitPriceSatang < 0 || (l.discountSatang !== undefined && (!Number.isInteger(l.discountSatang) || l.discountSatang < 0)));
    if (bad) return { posted: false, reason: `บรรทัด "${bad.name}" ของใบคืนมีจำนวน/ราคา/ส่วนลดไม่ถูกต้อง — ไม่บันทึกบัญชี` };
    const sum = lines.reduce((n, l) => n + l.qty * l.unitPriceSatang - (l.discountSatang ?? 0), 0);
    if (sum !== gross) return { posted: false, reason: `ยอดรวมของบรรทัดใบคืน (${sum}) ไม่เท่ากับยอดคืน (${gross}) — ไม่บันทึกบัญชี` };
  }
  // POS P2.9b ▸ fix4 มติ 2 (hunter N2): บิลที่ใช้มัดจำ + สมุดเลิกจด VAT ภายหลัง — VAT ของใบคืน (> 0) ใช้ตามที่ส่งมา แบบ applyExternalDepositRefund (7d38de9a) ⇒
  //   Dr 2200 / Cr เงิน ส่วน VAT · รายได้ไม่ถูกแตะส่วนนั้น · ใบลดหนี้แสดง VAT เท่าใบคืน POS · สมุดจด VAT / บิลไม่มีมัดจำ = ทางเดิมทุกไบต์ ◂
  const keepVat = vatRegistered || (input.depositPaid === true && Number.isInteger(input.vatSatang) && input.vatSatang! > 0);
  const explicitVat = keepVat && Number.isInteger(input.vatSatang) && input.vatSatang! >= 0 && input.vatSatang! <= gross ? input.vatSatang! : null;
  const cnVat = vatRegistered || explicitVat !== null; // fix4 มติ 2: ใบลดหนี้แบบรวม VAT เมื่อใบคืนมี VAT ที่ต้องกลับ
  // ACC T1.8 ▸ ใบคืนของบิลผสม: เก็บแทนที่คืน → Dr บัญชีเก็บแทน (ไม่แตะรายได้/VAT) · VAT ไม่ส่งมา = ถอดจากยอดมาตรฐาน · ไม่มีชนิด = ทางเดิมทุกไบต์ ◂
  const t18 = lines.some((l) => treatmentOf(l.vatTreatment) !== "STANDARD");
  const t18Amt = (l: { qty: number; unitPriceSatang: number; discountSatang?: number }) => l.qty * l.unitPriceSatang - (l.discountSatang ?? 0);
  const onBehalf = t18 ? lines.filter((l) => treatmentOf(l.vatTreatment) === "ON_BEHALF").reduce((n, l) => n + t18Amt(l), 0) : 0;
  const stdGross = t18 ? lines.filter((l) => treatmentOf(l.vatTreatment) === "STANDARD").reduce((n, l) => n + t18Amt(l), 0) : gross;
  const vat = explicitVat !== null ? explicitVat : vatRegistered ? splitIncludedVat(stdGross, vatRateBp).vatSatang : 0;
  // TAXOPT F1 ▸ ส่วนภาษีที่กลับไปค้างกับบัตรแลกบริการ (ไม่เกินแถว STORED_VALUE) ◂
  const svRowsR = input.payMethods.filter((p) => p.channel === "STORED_VALUE").reduce((n, p) => n + p.amountSatang, 0);
  const svVatR = Number.isInteger(input.storedValueVatSatang) && input.storedValueVatSatang! > 0 ? Math.min(input.storedValueVatSatang!, svRowsR) : 0;
  const base = gross - onBehalf - vat - svVatR;
  const svcGross = Math.min(Math.max(0, Math.round(input.serviceGrossSatang ?? 0)), gross - onBehalf);
  const svcBase = gross - onBehalf > 0 ? Math.min(base, Math.round((base * svcGross) / (gross - onBehalf))) : 0;
  // คืนได้เฉพาะเงินสด/ธนาคาร (มัดจำ/ลงห้อง ถูกปฏิเสธตั้งแต่ POS — R5) · ที่เหลือ = ธนาคาร
  //   POS P2.1 ▸ PLATFORM = แพลตฟอร์มคืนลูกค้า ⇒ Cr ลูกหนี้แพลตฟอร์ม (1100) ผูกผู้ติดต่อของช่องทาง (R9) ◂
  //   fix round 1 (F3) ▸ ผู้ติดต่อ = ผู้ติดต่อบนบรรทัด 1100 ของ JV ขาย (PAID) ของบิลเดิม · ไม่มี = ชื่อช่องทางปัจจุบัน ◂
  const refundPlatformContact = input.payMethods.some((p) => p.channel === "PLATFORM")
    ? ((await posSalePaidContact(ctx, input.saleRefId, CHANNEL_GL_KEY["PLATFORM_RECEIVABLE"])) ?? (await platformContact(ctx, input.channelName)))
    : null;
  // POS P3.6 ▸ R7: คืนบนบิลวางบิล — ผู้ติดต่อ = ผู้ติดต่อบนขา 1100 ของ JV ขาย (PAID) ของบิลเดิม · ไม่มี = ผู้ติดต่อของใบแจ้งหนี้ ◂
  const refundCreditContact = input.payMethods.some((p) => p.channel === "ON_ACCOUNT")
    ? ((await posSalePaidContact(ctx, input.saleRefId, "AR")) ?? (await findExternalSaleDoc(link.systemId, input.saleRefId))?.contactId ?? null)
    : null;
  const crLines = input.payMethods.map((p) =>
    p.channel === "ON_ACCOUNT" // POS P3.6 ◂
      ? { key: "AR" as const, amountSatang: p.amountSatang, ...(refundCreditContact ? { contactId: refundCreditContact } : {}) }
      : p.channel === "PLATFORM"
      ? { key: CHANNEL_GL_KEY["PLATFORM_RECEIVABLE"], amountSatang: p.amountSatang, ...(refundPlatformContact ? { contactId: refundPlatformContact } : {}) }
      : p.channel === "STORED_VALUE" // POS P2.9 ▸ คืนเข้าบัตร/เครดิตร้าน = เพิ่มเงินรับล่วงหน้า 2110 (R6 R7) ◂
        ? { key: "DEPOSIT_RECEIVED" as const, amountSatang: p.amountSatang }
        : { key: (p.channel === "CASH" ? "CASH" : "BANK") as "CASH" | "BANK", amountSatang: p.amountSatang },
  );
  // TAXOPT F1 ▸ ตัดส่วนภาษีของบัตรแลกบริการออกจากขา Cr 2110 (ตามลำดับแถว) ◂
  for (let left = svVatR, i = 0; left > 0 && i < crLines.length; i++) {
    if (input.payMethods[i]!.channel !== "STORED_VALUE") continue;
    const cut = Math.min(left, crLines[i]!.amountSatang);
    crLines[i]!.amountSatang -= cut;
    left -= cut;
  }
  if (onBehalf > 0) await ensureAccounting(ctx);
  const drExtra = onBehalf > 0 ? [{ accountId: await resolveMapping(ctx, "COLLECTED_ON_BEHALF"), amountSatang: onBehalf, note: "คืนเงินเก็บแทน (นอกฐาน VAT)" }] : undefined;
  const res = await postExternalRefund(ctx, { refId: input.refId, date: input.occurredAt, baseSatang: base, vatSatang: vat, serviceBaseSatang: svcBase, crLines, ...(drExtra ? { drExtra } : {}) });
  const posted = "entryId" in res;
  const onAccountRefund = input.payMethods.some((p) => p.channel === "ON_ACCOUNT"); // POS P3.6 ▸ ใบลดหนี้ของบิลวางบิลออกเสมอ (ลดหนี้ของใบแจ้งหนี้) ◂
  if (lines.length === 0 || (!posAbbreviatedInvoice && !onAccountRefund)) return { posted };

  const abb = await findExternalSaleDoc(link.systemId, input.saleRefId);
  const map = await resolveProductIdsForExternalSale(ctx.systemId, { itemIds: lines.map((l) => l.itemId ?? "").filter(Boolean), productIds: [] });
  const docSrc = t18 ? lines.filter((l) => treatmentOf(l.vatTreatment) !== "ON_BEHALF") : lines; // ACC T1.8 ◂
  if (docSrc.length === 0) return { posted };
  // TAXOPT F1 ▸ ส่วนที่คืนเข้าบัตรแลกบริการ = ไม่อยู่ในใบลดหนี้ (เกลี่ยเป็นส่วนลดของบรรทัดตามสัดส่วน · ครบทั้งใบ = ไม่มีใบลดหนี้) ◂
  const svGrossR = Math.max(0, Math.min(gross - onBehalf, Math.round(input.storedValueGrossSatang ?? 0)));
  if (svGrossR > 0 && svGrossR >= gross - onBehalf) return { posted };
  const svCut = svGrossR > 0 ? allocateLargestRemainder(docSrc.map((l) => l.qty * l.unitPriceSatang - (l.discountSatang ?? 0)), svGrossR) : docSrc.map(() => 0);
  const docLines: ExternalSaleDocLine[] = docSrc.map((l, i) => ({
    description: l.name,
    qty: l.qty,
    unitPrice: l.unitPriceSatang,
    discount: (l.discountSatang ?? 0) + svCut[i]!,
    vatRateBp: t18 ? docRateOfTreatment(treatmentOf(l.vatTreatment)) : null,
    productId: (l.itemId ? map.byItemId.get(l.itemId) : undefined) ?? null,
  }));
  const reason = (input.reason ?? "").trim() || "คืนสินค้า/คืนเงินหน้าร้าน";
  const doc = await upsertExternalCreditNoteDocument({
    tenantId: ctx.tenantId,
    systemId: ctx.systemId,
    refSystemId: input.sourceSystemId,
    refId: input.refId,
    sourceDocId: abb?.id ?? null,
    docNo: input.docNo ?? null,
    occurredAt: input.occurredAt,
    contactId: abb?.contactId ?? null,
    vatMode: cnVat ? "INCLUDE" : "NONE",
    vatRegistered: cnVat,
    vatRateBp,
    grandTotalSatang: gross - onBehalf - svGrossR, // TAXOPT F1 ◂
    ...(explicitVat !== null ? { vatSatang: explicitVat } : t18 && cnVat ? { vatSatang: vat } : {}), // POS P1.16 ▸ CD-O8: เอกสาร = ใบคืน POS = JV ◂ · ACC T1.8 ◂
    reason,
    note: input.docNo ? `คืนเงินหน้าร้าน POS · ใบคืน ${input.docNo}${abb?.docNo ? ` · อ้างใบเสร็จ ${abb.docNo}` : ""}` : "คืนเงินหน้าร้าน POS",
    lines: docLines,
  });
  if (!doc.ok) return { posted, reason: doc.reason };
  return { posted, docId: doc.docId };
}

/** TAXOPT F1 ▸ เกลี่ย total ตามสัดส่วน weights (largest remainder · Σ = total พอดี · ไม่เกิน weight) */
function allocateLargestRemainder(weights: number[], total: number): number[] {
  const W = weights.reduce((n, w) => n + Math.max(0, w), 0);
  if (W <= 0) return weights.map(() => 0);
  const raw = weights.map((w) => (Math.max(0, w) * total) / W);
  const out = raw.map((x) => Math.floor(x));
  let rest = total - out.reduce((n, x) => n + x, 0);
  const order = raw.map((x, i) => [x - Math.floor(x), i] as const).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let k = 0; rest > 0 && k < order.length; k++, rest--) {
    const j = order[k]![1];
    out[j] = out[j]! + 1;
  }
  return out;
}

// ─────────────────────────────────────────────────────────────
// POS P2.1 ▸ ช่องทางขาย: ลูกหนี้แพลตฟอร์ม + ค่าคอมฯ ช่องทาง (R7 R9 · §9 Q1 option A · CD5 CD6) ◂
//
// 🔴 คีย์ของช่องทาง (§9 Q1): ตั้งชื่อไว้ตอนนี้ ชี้ไปบัญชีเดิมของผัง (option A — ผังไม่เปลี่ยน) ·
//    เจ้าของบัญชีเลือก option B ทีหลัง (1120 ลูกหนี้แพลตฟอร์ม / 6520 ค่าคอมมิชชันแพลตฟอร์ม · POS-OWNER-PENDING O25) = แก้ตารางนี้ที่เดียว
// 🔴 POS ไม่เห็นเลขบัญชี — ส่งแค่ยอด/payout/ชื่อช่องทาง · ไม่ผูกสมุด = {posted:false, reason:"unlinked"} ไม่ throw ·
//    ความล้มของ GL (งวดปิด ฯลฯ) โยนต่อ ⇒ คิวลองใหม่ (แบบ applyExternalSale)
const CHANNEL_GL_KEY = {
  "PLATFORM_RECEIVABLE": "AR", // ลูกหนี้แพลตฟอร์ม (option A = 1100 ลูกหนี้การค้า · แยกรายแพลตฟอร์มด้วยผู้ติดต่อ)
  "PLATFORM_COMMISSION": "PAYMENT_FEE", // ค่าคอมฯ แพลตฟอร์ม (option A = 6500 ค่าธรรมเนียมชำระเงิน)
  "CHANNEL_COMMISSION_PAYABLE": "AP", // ค่าคอมฯ ค้างจ่ายของช่องทางที่ร้านเก็บเงินเอง (2100)
  "CHANNEL_COMMISSION_VAT": "VAT_INPUT_UNDUE", // VAT บนค่าคอมฯ รอใบกำกับจากแพลตฟอร์ม (1155 · Q2/O26)
} as const;

/**
 * ผู้ติดต่อของช่องทาง (ชื่อเดียวกัน 1 รายต่อสมุด · CD6) — ชื่อว่าง = null (บรรทัดไม่ผูกผู้ติดต่อ)
 * fix round 1 (รีวิว F2): หา-แล้ว-สร้างอยู่ใต้ pg_advisory_xact_lock(hashtext(สมุด:ชื่อ)) ใน transaction เดียว
 *   + หาตัวเก่าสุดก่อน (createdAt asc) — ตัวล็อกอยู่ใน service (facade ห้ามแตะ prisma ดิบ · F5) ⇒ ensureNamedCustomerContact
 */
async function platformContact(ctx: GlCtx, channelName: string | null | undefined): Promise<string | null> {
  const name = (channelName ?? "").trim();
  if (!name) return null;
  return (await ensureNamedCustomerContact({ tenantId: ctx.tenantId, systemId: ctx.systemId }, name)).id;
}

/**
 * POS P2.1 (R7 R9) — JV ค่าคอมฯ ของช่องทางขาย แยกจาก JV ขาย (PAID) · idempotent ต่อคีย์ของตัวเอง:
 *   ปกติ: `PosSale#<บิล>#COMMISSION` · reverse (คืนเงินตามสัดส่วน): `PosSale#<ใบคืน>#COMMISSION_REFUNDED`
 *   PLATFORM: Dr ค่าคอมฯ (6500) + Dr ภาษีซื้อรอใบกำกับ (1155) / Cr ลูกหนี้แพลตฟอร์ม (1100) ⇒ ลูกหนี้เหลือ = ยอดที่แพลตฟอร์มจะโอน
 *   DIRECT:   Dr ค่าคอมฯ (6500) + Dr 1155 / Cr เจ้าหนี้ (2100) · สมุดไม่จด VAT ⇒ VAT รวมเข้าค่าคอมฯ (ไม่มี 1155)
 *   ค่าคอมฯ 0 ⇒ {posted:false, reason:"zero"} · ไม่ผูกสมุด ⇒ {posted:false, reason:"unlinked"} · void = reverseFor ของบิลกลับให้เอง
 */
export async function applyExternalChannelCommission(input: {
  tenantId: string;
  sourceSystemId: string; // POS AppSystem.id
  refId: string; // PosSale.id ของบิล (ปกติ) หรือของใบคืน (reverse)
  occurredAt: Date;
  commissionSatang: number;
  commissionVatSatang: number;
  payout: "PLATFORM" | "DIRECT";
  channelName: string;
  /** เลขใบเสร็จ/เลขใบคืนของ POS — ใส่ใน memo */
  receiptNo?: string | null;
  /** true = กลับรายการตามส่วนแบ่งของใบคืน (refId = ใบคืน) */
  reverse?: boolean;
  /** fix round 1 (เพิ่มล้วน): reverse — PosSale.id ของบิลเดิม ⇒ กลับได้เฉพาะเมื่อบิลมี JV COMMISSION แล้ว + ใช้ผู้ติดต่อของ PAID (F1 F3) */
  saleRefId?: string | null;
}): Promise<{ posted: boolean; reason?: string; entryId?: string }> {
  const c = Number.isInteger(input.commissionSatang) && input.commissionSatang > 0 ? input.commissionSatang : 0;
  const v = Number.isInteger(input.commissionVatSatang) && input.commissionVatSatang > 0 ? input.commissionVatSatang : 0;
  const link = await findAccountLinkForPos(input.tenantId, input.sourceSystemId);
  if (!link) return { posted: false, reason: "unlinked" };
  if (c + v === 0) return { posted: false, reason: "zero" };
  const ctx: GlCtx = { tenantId: input.tenantId, systemId: link.systemId };
  // fix round 1 (รีวิว F1) ▸ ลำดับเงิน: ห้ามมี COMMISSION โดยไม่มี PAID · ห้ามกลับ (COMMISSION_REFUNDED) ค่าคอมฯ ที่บิลไม่เคยลง ◂
  //   คีย์ของตัวเองมีแล้ว = จบก่อนแตะผัง/ผู้ติดต่อ (ผลเดิม "already")
  const saleId = input.reverse ? (input.saleRefId ?? null) : input.refId;
  if (await posSaleEntryPosted(ctx, input.refId, input.reverse ? "COMMISSION_REFUNDED" : "COMMISSION")) return { posted: false, reason: "already" };
  // POS P2.9b ▸ fix4 มติ 1 (R4 F2 / hunter N1): บิล zero entry (ทุกบรรทัดบัญชี 0 · ไม่มี JV PAID ตลอดไป) นับว่า "ลงขายแล้ว" ด้วยเครื่องหมายของบิล ⇒ ค่าคอมฯ ลงครั้งเดียว ·
  //   ฝั่งคืนเงินกลับค่าคอมฯ ได้ตามปกติ (มี COMMISSION ของบิลแล้ว) ◂
  if (!input.reverse && !(await posSaleEntryPosted(ctx, input.refId, "PAID")) && !(await externalSaleZeroEntryRecorded(ctx, input.refId))) return { posted: false, reason: "no-paid" };
  if (input.reverse && saleId && !(await posSaleEntryPosted(ctx, saleId, "COMMISSION"))) {
    // POS HF-FU2 ▸ ACC-1 (มติ 1): ค่าคอมฯ ของบิลลงไว้ในสมุดอื่น (ย้ายสมุดหลังขาย) ⇒ "other-book" — ไม่โพสต์ข้ามสมุด · ผู้เรียก (POS) เตือน ops ให้ปรับมือในสมุดเดิม (W8) ◂
    //   ใบคืนนี้กลับค่าคอมฯ ไว้ในสมุดเดิมแล้ว (ลงก่อนย้ายสมุด · เล่นซ้ำหลังย้าย) = "already" — ไม่เตือนซ้ำว่าต้องปรับมือ
    if (await posSaleEntryInOtherBook(ctx, input.refId, "COMMISSION_REFUNDED")) return { posted: false, reason: "already" };
    if (await posSaleEntryInOtherBook(ctx, saleId, "COMMISSION")) return { posted: false, reason: "other-book" };
    return { posted: false, reason: "no-commission" };
  }
  await ensureAccounting(ctx); // R7: ผัง/การจับคู่คีย์ครบก่อนโพสต์ — ห้ามตก 9999 SUSPENSE
  const { vatRegistered } = await vatConfigOf(link.systemId);
  // fix round 1 (รีวิว F3) ▸ PLATFORM: ผู้ติดต่อ = ผู้ติดต่อบนบรรทัด 1100 ของ PAID ของบิล (ช่องทางเปลี่ยนชื่อทีหลังก็ยังเป็นรายเดิม) · ไม่มี = ชื่อช่องทาง ◂
  const paidContact = input.payout === "PLATFORM" && saleId ? await posSalePaidContact(ctx, saleId, CHANNEL_GL_KEY["PLATFORM_RECEIVABLE"]) : null;
  const contactId = paidContact ?? (await platformContact(ctx, input.channelName));
  const name = (input.channelName ?? "").trim() || "ช่องทางขาย";
  const no = (input.receiptNo ?? "").trim();
  const memo = input.reverse ? `คืนค่าคอมฯ ช่องทาง ${name}${no ? ` · ใบคืน ${no}` : ""}` : `ค่าคอมฯ ช่องทาง ${name}${no ? ` · บิล ${no}` : ""}`;
  const res = await postExternalChannelCommission(ctx, {
    refId: input.refId,
    date: input.occurredAt,
    commissionSatang: c,
    commissionVatSatang: v,
    foldVat: !vatRegistered,
    keys: {
      expense: CHANNEL_GL_KEY["PLATFORM_COMMISSION"],
      vatInput: CHANNEL_GL_KEY["CHANNEL_COMMISSION_VAT"],
      counter: input.payout === "PLATFORM" ? CHANNEL_GL_KEY["PLATFORM_RECEIVABLE"] : CHANNEL_GL_KEY["CHANNEL_COMMISSION_PAYABLE"],
    },
    contactId,
    memo,
    reverse: !!input.reverse,
  });
  return "entryId" in res ? { posted: true, entryId: res.entryId } : { posted: false, reason: "reason" in res && res.reason ? res.reason : "already" }; // POS HF-FU ▸ z fix2 (H2): other-book = คีย์อยู่ในสมุดอื่น ◂
}

/**
 * POS P1.8 F8 — บิล POS นี้ลง JV ขายแล้วหรือยัง (คีย์ PosSale#<refId>#PAID ของสมุดที่ผูกกับ POS)
 * null = ไม่ผูกบัญชี (ไม่มีอะไรให้ลง) · ใช้ตัดสินว่าตัวรับคืนเงินต้องลงบิลเดิมแทน pos.sale.paid ที่ข้ามไปหรือไม่
 */
/** TAXOPT-REVIEW ข้อ 14 ▸ สมุดบัญชีที่จุดขายนี้ลงอยู่ (null = ไม่ผูก/ตัดการเชื่อม) — ใช้ตัดสินบัตรแลกบริการข้ามสมุด ◂ */
export async function posBookId(tenantId: string, posSystemId: string): Promise<string | null> {
  return (await findAccountLinkForPos(tenantId, posSystemId))?.systemId ?? null;
}

/** TAXOPT2 ▸ อัตรา VAT (bp) ของสมุดที่จุดขายนี้ลงอยู่ — 0 = ไม่ผูก/ไม่จด VAT (กติกาเดียวกับสะพานบัญชี vatConfigOf) · ใช้ตัดสินการใช้บัตรแลกบริการที่ขายก่อนจด VAT ◂ */
export async function posBookVatRateBp(tenantId: string, posSystemId: string): Promise<number> {
  const link = await findAccountLinkForPos(tenantId, posSystemId);
  if (!link) return 0;
  const { vatRegistered, vatRateBp } = await vatConfigOf(link.systemId);
  return vatRegistered && Number.isInteger(vatRateBp) && vatRateBp > 0 ? vatRateBp : 0;
}

// TAXOPT2 REVIEW-FIX S2(b)/S5 ▸ ตัวอ่านของโมดูลบัตรกำนัล (สมุดของจุดขาย + หลักฐาน JV ขายบัตร) ◂
export { posBooksOfTenant, journalEntryRefs, bookVatRegisteredChanges } from "./service";

export async function posSalePosted(input: { tenantId: string; sourceSystemId: string; refId: string }): Promise<boolean | null> {
  const link = await findAccountLinkForPos(input.tenantId, input.sourceSystemId);
  if (!link) return null;
  const ctx = { tenantId: input.tenantId, systemId: link.systemId };
  if (await externalSalePosted(ctx, input.refId)) return true;
  // POS HF-FU ▸ z1 (มติ 8): บิล zero entry (ไม่มี JV PAID ตลอดไป) = ลงแล้ว เมื่อมีเครื่องหมายของสมุดนี้ **และ** เอกสารขายของบิล —
  //   เครื่องหมายที่ไม่มีเอกสาร (เอกสารหายหลังลองซ้ำล้ม · R5 F1) = false ⇒ ตัวรับคืนเงินยังลงบิลเดิมซ่อมเอกสารได้ ◂
  return (await externalSaleZeroEntryRecorded(ctx, input.refId)) && !!(await findExternalSaleDoc(link.systemId, input.refId));
}

/** POS P1.8 R9 — เอกสารบัญชี (ใบกำกับอย่างย่อ) ของบิล POS — null = ไม่ผูกบัญชี/ยังไม่มีเอกสาร (อ่านอย่างเดียว · ไม่ throw) */
export async function posSaleAccountingRef(input: { tenantId: string; sourceSystemId: string; refId: string }): Promise<{ docId: string; docNo: string | null } | null> {
  try {
    const link = await findAccountLinkForPos(input.tenantId, input.sourceSystemId);
    if (!link) return null;
    const doc = await findExternalSaleDoc(link.systemId, input.refId);
    return doc ? { docId: doc.id, docNo: doc.docNo } : null;
  } catch {
    return null;
  }
}

// ─────────────────────────────────────────────────────────────
// บัตรกำนัล (M2.6 · D3 · §9.4) — โมดูล giftcard เรียกผ่าน 4 ฟังก์ชันนี้เท่านั้น
//
// 🔴 ผู้เรียกไม่รู้เลขบัญชี: ส่งแค่ "เงินเท่าไหร่ เข้าทางไหน อ้างอิงอะไร" — mapping 2110/4030/4900 อยู่ที่ gl.ts
// 🔴 ร้านที่ยังไม่เชื่อมบัญชีกับ POS = ไม่ post (คืน { posted: false, reason: "unlinked" }) **ห้าม throw**
//    (หลัก standalone เดียวกับ applyExternalSale — ระบบสมาชิกต้องขายบัตรได้แม้ร้านไม่ได้ใช้โมดูลบัญชี)
// ─────────────────────────────────────────────────────────────

export type GiftCardPayMethod = {
  channel: "CASH" | "TRANSFER" | "PROMPTPAY" | "DEPOSIT" | "ROOM_CHARGE";
  amountSatang: number;
};

export type GiftCardPostResult = { posted: boolean; entryId?: string; reason?: string };

/** ระบบบัญชีที่ผูกกับ POS ของร้าน + ctx ของ GL — null = ยังไม่เชื่อมบัญชี */
async function giftCardCtx(tenantId: string, posSystemId: string): Promise<GlCtx | null> {
  const link = await findAccountLinkForPos(tenantId, posSystemId);
  return link ? { tenantId, systemId: link.systemId } : null;
}

/** ขายบัตรกำนัล / เติมเงินเข้าบัตร → รับเงินล่วงหน้า (Dr เงินสด-ธนาคาร · Cr 2110) */
export async function postGiftCardSale(input: {
  tenantId: string;
  sourceSystemId: string; // AppSystem.id ของ POS ที่รับเงิน
  refId: string; // GiftCard.id (ขายใบใหม่) หรือ GiftCardTxn.id (เติมเงิน)
  refType?: "GiftCard" | "GiftCardTxn";
  occurredAt: Date;
  satang: number;
  payMethods: GiftCardPayMethod[];
}, tx?: Prisma.TransactionClient): Promise<GiftCardPostResult> {
  const ctx = await giftCardCtx(input.tenantId, input.sourceSystemId);
  if (!ctx) return { posted: false, reason: "unlinked" };
  const res = await postGiftCardSaleGl(ctx, {
    refType: input.refType ?? "GiftCard",
    refId: input.refId,
    date: input.occurredAt,
    satang: input.satang,
    drLines: input.payMethods.map((p) => ({ key: giftCardChannelKey(p.channel), amountSatang: p.amountSatang })),
  }, tx);
  return "entryId" in res ? { posted: true, entryId: res.entryId } : { posted: false, reason: "posted-before" };
}

// POS HF-GC ▸ อ่านอย่างเดียว: JV ขายบัตรที่ลงไว้แล้ว — ให้ตาข่ายของ giftcard ผูก accountingDocId คืนได้ เมื่อ postGiftCardSale
//   ตอบ "posted-before" (ไม่มี entryId) หรือแพ้ unique ตอนลงพร้อมกัน · ไม่เชื่อมบัญชี = null ◂
export async function giftCardSaleEntryId(input: {
  tenantId: string;
  sourceSystemId: string;
  refType?: "GiftCard" | "GiftCardTxn" | "PosSale"; // TAXOPT F1 ▸ PosSale = บัตรแลกบริการที่ระบุ ◂
  refId: string;
}): Promise<string | null> {
  const ctx = await giftCardCtx(input.tenantId, input.sourceSystemId);
  return ctx ? giftCardSaleEntryIdGl(ctx, input.refType ?? "GiftCard", input.refId) : null;
}

/**
 * TAXOPT F1 ▸ ขายบัตรแลกบริการที่ระบุ (CVI §8 แถวแรก [V] — ภาษีขาย + ใบกำกับตอนรับเงินขายบัตร):
 *   JV คีย์ PosSale#<บิลขายบัตร>#GIFTCARD_SOLD = Dr ช่องทางเงิน G / Cr 2110 (G − V) / Cr ภาษีขาย V (V = VAT บนบิล POS ที่ createSale ถอดไว้)
 *   ชั้นเอกสาร = ใบกำกับภาษีอย่างย่อของบิลขายบัตร (กติกาเดียวกับบิล POS: สมุดจด VAT + เปิดใบกำกับอย่างย่อจาก POS + มีเลขผู้เสียภาษี + V > 0) —
 *   รายงานภาษีขาย/ภ.พ.30 อ่านแถวนี้ในเดือนที่ขาย (ต้นทาง PosSale) · ไม่ผูกสมุด = unlinked ◂
 */
export async function postGiftCardServiceSale(input: {
  tenantId: string;
  sourceSystemId: string;
  saleId: string;
  receiptNo?: string | null;
  cardNumber?: string | null;
  occurredAt: Date;
  satang: number;
  vatSatang: number;
  payMethods: GiftCardPayMethod[];
}): Promise<GiftCardPostResult> {
  const ctx = await giftCardCtx(input.tenantId, input.sourceSystemId);
  if (!ctx) return { posted: false, reason: "unlinked" };
  const { vatRegistered, vatRateBp, posAbbreviatedInvoice } = await vatConfigOf(ctx.systemId);
  // สมุดเลิกจด VAT หลังขาย (คิวมาลงช้า) = ไม่มีภาษีขายในสมุด แต่ใช้ตามที่บิลถอดไว้ (กติกาเดียวกับมัดจำ POS P2.9b fix1 มติ 3)
  const vat = Math.max(0, Math.min(input.satang, Math.round(input.vatSatang)));
  const res = await postGiftCardSaleGl(ctx, {
    refType: "PosSale",
    refId: input.saleId,
    date: input.occurredAt,
    satang: input.satang,
    vatSatang: vat,
    drLines: input.payMethods.map((p) => ({ key: giftCardChannelKey(p.channel), amountSatang: p.amountSatang })),
  });
  if (vat > 0 && vatRegistered && posAbbreviatedInvoice && (await bookTaxIdOf(ctx.systemId)) !== "") {
    await upsertExternalSaleDocument({
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      refSystemId: input.sourceSystemId,
      refId: input.saleId,
      docNo: input.receiptNo ?? null,
      occurredAt: input.occurredAt,
      contactId: null,
      vatMode: "INCLUDE",
      vatRegistered: true,
      vatRateBp,
      grandTotalSatang: input.satang,
      note: `ขายบัตรแลกบริการ${input.cardNumber ? ` ${input.cardNumber}` : ""}${input.receiptNo ? ` · ใบเสร็จ ${input.receiptNo}` : ""} (ภาษีขายตอนขายบัตร · ตอนใช้ไม่ออกใบกำกับซ้ำ)`,
      lines: [{ description: `บัตรแลกบริการ${input.cardNumber ? ` ${input.cardNumber}` : ""}`, qty: 1, unitPrice: input.satang, discount: 0, vatRateBp: null, productId: null }],
      vatSatang: vat,
    });
  }
  return "entryId" in res ? { posted: true, entryId: res.entryId } : { posted: false, reason: "posted-before" };
}

/** ใช้บัตรกำนัลชำระบิล → รับรู้รายได้ (Dr 2110 · Cr 4030) */
export async function postGiftCardUse(input: {
  tenantId: string;
  sourceSystemId: string;
  refId: string; // GiftCardTxn.id
  occurredAt: Date;
  satang: number;
  /** TAXOPT F1 ▸ บัตรแลกบริการที่ระบุ: ส่วนภาษีที่ออกแล้วตอนขาย (ไม่ส่ง = บัตรมูลค่าเงิน · VAT ตอนใช้ตามเดิม) ◂ */
  prepaidVatSatang?: number;
}, tx?: Prisma.TransactionClient): Promise<GiftCardPostResult> {
  const ctx = await giftCardCtx(input.tenantId, input.sourceSystemId);
  if (!ctx) return { posted: false, reason: "unlinked" };
  const res = await postGiftCardUseGl(ctx, { refId: input.refId, date: input.occurredAt, satang: input.satang, ...(input.prepaidVatSatang !== undefined ? { prepaidVatSatang: input.prepaidVatSatang } : {}) }, tx);
  return "entryId" in res ? { posted: true, entryId: res.entryId } : { posted: false, reason: "posted-before" };
}

/** บัตรกำนัลหมดอายุทั้งที่มียอดเหลือ → รายได้อื่น (Dr 2110 · Cr 4900) */
export async function postGiftCardExpire(input: {
  tenantId: string;
  sourceSystemId: string;
  refId: string; // GiftCardTxn.id (รายการ EXPIRE)
  occurredAt: Date;
  satang: number;
}, tx?: Prisma.TransactionClient): Promise<GiftCardPostResult> {
  const ctx = await giftCardCtx(input.tenantId, input.sourceSystemId);
  if (!ctx) return { posted: false, reason: "unlinked" };
  const res = await postGiftCardExpireGl(ctx, { refId: input.refId, date: input.occurredAt, satang: input.satang }, tx);
  return "entryId" in res ? { posted: true, entryId: res.entryId } : { posted: false, reason: "posted-before" };
}

/**
 * กลับรายการบัญชีของบัตรกำนัล (void บิลที่ใช้บัตร) — ใช้ `reverseFor` ตัวเดิมของ GL
 * idempotent: เรียกซ้ำได้ (reverseFor ข้าม entry ที่ถูกกลับไปแล้ว)
 */
export async function reverseGiftCardPosting(input: {
  tenantId: string;
  sourceSystemId: string;
  refType: "GiftCard" | "GiftCardTxn";
  refId: string;
  reason: string;
}): Promise<{ posted: boolean }> {
  const ctx = await giftCardCtx(input.tenantId, input.sourceSystemId);
  if (!ctx) return { posted: false };
  const reversed = await reverseFor(ctx, input.refType, input.refId, input.reason);
  return { posted: reversed.length > 0 };
}

/** ช่องทางเงินของ POS → คีย์บัญชีขา Dr (เส้นเดียวกับ applyExternalSale) */
function giftCardChannelKey(
  channel: GiftCardPayMethod["channel"],
): "CASH" | "BANK" | "DEPOSIT_RECEIVED" | "AR" {
  switch (channel) {
    case "CASH":
      return "CASH";
    case "DEPOSIT":
      return "DEPOSIT_RECEIVED";
    case "ROOM_CHARGE":
      return "AR";
    default:
      return "BANK";
  }
}

// ─────────────────────────────────────────────────────────────
// ตรวจของที่ผู้เรียกภายนอกส่งเข้ามา (CRM v2 · C0.3) — **ปฏิเสธ ไม่ใช่แอบปัดให้**
//
// 🔴 ทำไมต้องตรวจที่นี่ ไม่ใช่ใน `createDocument`: `computeTotals` clamp ส่วนลดที่ "เอาไปคิด"
//    (`Math.min(Math.max(0,d), baseSum)`) แต่ `createDocument` **เก็บค่าดิบ** ลงคอลัมน์ `discountAmount`
//    และ `gl.postDocument` คิดฐานรายได้จากค่าที่เก็บ (`subTotal − discountAmount`)
//    ⇒ ส่งส่วนลด ฿1,500 ให้ใบ ฿1,000: เอกสารพิมพ์ออกมาว่าลด ฿1,500 แต่ยอดรวม ฿0 (ขัดกันเอง)
//      แปลงเป็นใบแจ้งหนี้แล้วกด "ออกเอกสาร" จะเด้ง "ลงบัญชีไม่สมดุล…" ตลอดกาล — ใบนั้นออกไม่ได้อีกเลย
//      ส่วนลดติดลบร้ายกว่า: เงียบจนถึงตอนออกเอกสาร แล้วบันทึกรายได้ **สูงกว่า** ที่เสนอราคาไว้
//    หน้าจอเอกสารของคนในร้านผ่าน `computeDocTotals` ที่ clamp มาก่อนแล้ว — facade นี้คือผู้เรียกรายแรก
//    ที่ยิงตรงถึง `createDocument` ได้ · `createDocument` เป็นโค้ดเงินที่ใช้ร่วมกัน ใบนี้เป็น additive-only
//    จึงแก้ที่ปากทางนี้ (ข้อบกพร่องที่ลึกกว่านั้นบันทึกเป็นหนี้ของโมดูลบัญชี ไม่แก้ในใบนี้)
//    🔴 แอบ clamp ให้เงียบ ๆ ไม่ได้: ฿1,500 ที่กลายเป็น ฿1,000 เองคือการปิดบังความผิดพลาดของคนกรอก
// ─────────────────────────────────────────────────────────────

/** จำนวนของบรรทัด: คอลัมน์เป็น Decimal(12,4) — ปัดที่ปากทางให้ตรงกับที่ฐานเก็บ (ไม่งั้นใบพิมพ์ขัดกันเอง) */
const roundQty4 = (qty: number): number =>
  Number.isFinite(qty) ? Math.round(qty * 10_000) / 10_000 : qty;

const isSatang = (n: unknown): boolean => typeof n === "number" && Number.isFinite(n) && Number.isInteger(n);

// ─── เพดาน "เท่าที่ฐานข้อมูลเก็บได้จริง" ───────────────────────────────────────
// 🔴 ด่าน "จำนวนเต็ม/ไม่ติดลบ" อย่างเดียวไม่พอ: `unitPrice` · `discount` · `amount` ของบรรทัด และ
//    `AccountDocument.discountAmount`/`subTotal` เป็น Postgres `int4` ส่วน `qty` เป็น `Decimal(12,4)`
//    (prisma/schema/account.prisma:215-232) ⇒ ค่าที่ใหญ่เกินผ่านด่านเดิมได้สบาย แล้วไปตายที่ฐานข้อมูล
//    (`value out of range for type integer` · `numeric field overflow`) เป็น **exception ที่หลุดออกจาก
//    facade ซึ่งสัญญาไว้ว่าคืน `{ok:false, reason}` เสมอ** ⇒ route ฝั่ง CRM ตอบ 500 แทนข้อความไทย
const MAX_SATANG = 2_147_483_647; // int4 = ฿21,474,836.47
const MAX_QTY = 99_999_999.9999; // Decimal(12,4) = 8 หลักหน้าจุด + 4 หลักหลังจุด
const MAX_QTY_TEXT = MAX_QTY.toLocaleString("th-TH", { maximumFractionDigits: 4 });
/** จำนวนบรรทัดสูงสุดที่รับจากระบบภายนอก — อาร์เรย์ไม่จำกัดคือทางที่สองที่ทำให้ใบนี้ระเบิด
 *  (เทียบเคียงเพดานเดิมของโมดูล `TEMPLATE_MAX_LINES` = 100 แล้วเผื่อไว้ให้ดีลใหญ่) */
const MAX_EXTERNAL_LINES = 200;

/**
 * ปัญหาของ input (ถ้ามี) เป็นข้อความไทยที่ **บอกตัวเลขที่ได้รับจริง** — ไม่มีปัญหา = null
 * `checkLines` = ผู้เรียกส่ง `lines` มาเอง (บรรทัดที่ระบบสร้างเองจาก title/valueSatang คงพฤติกรรมเดิมเป๊ะ)
 */
function externalQuotationProblem(
  lines: LineInput[],
  checkLines: boolean,
  discountAmount: number | null | undefined,
  valueSatang: number,
): string | null {
  if (checkLines) {
    if (lines.length > MAX_EXTERNAL_LINES)
      return `จำนวนรายการมากเกินไป (สูงสุด ${MAX_EXTERNAL_LINES} รายการ · ได้รับ ${lines.length} รายการ)`;
    for (let i = 0; i < lines.length; i += 1) {
      const l = lines[i];
      const at = `รายการที่ ${i + 1}`;
      if (typeof l.qty !== "number" || !Number.isFinite(l.qty) || l.qty < 0)
        return `${at}: จำนวนต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป (ได้รับ ${String(l.qty)})`;
      if (l.qty > MAX_QTY)
        return `${at}: จำนวนสูงเกินกว่าที่ระบบเก็บได้ (สูงสุด ${MAX_QTY_TEXT} · ได้รับ ${String(l.qty)})`;
      if (!isSatang(l.unitPrice) || l.unitPrice < 0)
        return `${at}: ราคาต่อหน่วยต้องเป็นจำนวนเต็มสตางค์ตั้งแต่ 0 ขึ้นไป (ได้รับ ${String(l.unitPrice)})`;
      if (l.unitPrice > MAX_SATANG)
        return `${at}: ราคาต่อหน่วยสูงเกินกว่าที่ระบบเก็บได้ (สูงสุด ฿${baht(MAX_SATANG)} · ได้รับ ฿${baht(l.unitPrice)})`;
      const disc = l.discount ?? 0;
      if (!isSatang(disc) || disc < 0)
        return `${at}: ส่วนลดต้องเป็นจำนวนเต็มสตางค์ตั้งแต่ 0 ขึ้นไป (ได้รับ ${String(l.discount)})`;
      if (disc > MAX_SATANG)
        return `${at}: ส่วนลดสูงเกินกว่าที่ระบบเก็บได้ (สูงสุด ฿${baht(MAX_SATANG)} · ได้รับ ฿${baht(disc)})`;
      const gross = Math.round(l.qty * l.unitPrice);
      if (gross > MAX_SATANG)
        return `${at}: ยอดของรายการสูงเกินกว่าที่ระบบเก็บได้ (สูงสุด ฿${baht(MAX_SATANG)} · ได้รับ ฿${baht(gross)})`;
      if (disc > gross)
        return `${at}: ส่วนลด ฿${baht(disc)} มากกว่ายอดของรายการ ฿${baht(gross)} — ตรวจส่วนลดของรายการนี้อีกครั้ง`;
      if (l.vatRateBp !== undefined && l.vatRateBp !== null) {
        const bp = l.vatRateBp;
        if (!isSatang(bp) || bp < -1 || bp > 10_000)
          return `${at}: อัตราภาษีต้องเป็นจำนวนเต็ม basis point (0 = 0% · -1 = ยกเว้น · 1% = 100) (ได้รับ ${String(bp)})`;
      }
    }
  } else {
    // ── เส้นทางเดิม (`valueSatang` → บรรทัดเดียว) ต้องถูกตรวจเหมือนกัน ──────────────────
    // 🔴 เดิมเส้นนี้ไม่ถูกตรวจเลย: `valueSatang: -150000` ทำให้แถวบรรทัดเก็บ `unitPrice = -150000`
    //    แต่ `amount = lineAmount = Math.max(0, -150000) = 0` (totals.ts:31-32) ⇒ subTotal/grandTotal = 0
    //    เอกสารพิมพ์ออกมาเป็น "บรรทัดติดลบบนใบที่ยอดรวมศูนย์" — ขัดกันเองแบบเดียวกับส่วนลดเกินยอดข้างบน
    //    ผู้เรียกที่มีอยู่วันนี้บังเอิญกัน `valueSatang <= 0` ไว้เอง (crm/service.ts:303) แต่ใบนี้ประกาศ
    //    ตัวเองเป็น "ประตูที่ตรวจให้" แล้ว และ C1.5 กำลังจะเพิ่มผู้เรียก ⇒ ตรวจที่นี่ ไม่ฝากความหวังไว้กับผู้เรียก
    if (!isSatang(valueSatang))
      return `มูลค่าดีลต้องเป็นจำนวนเต็มสตางค์ (ได้รับ ${String(valueSatang)})`;
    if (valueSatang < 0)
      return `มูลค่าดีลต้องเป็นศูนย์หรือมากกว่า (ได้รับ ฿${baht(valueSatang)})`;
    if (valueSatang > MAX_SATANG)
      return `มูลค่าดีลสูงเกินกว่าที่ระบบเก็บได้ (สูงสุด ฿${baht(MAX_SATANG)} · ได้รับ ฿${baht(valueSatang)})`;
  }
  // ยอดรวมฐานของทุกบรรทัด: `subTotal` ก็เป็น int4 ⇒ หลายบรรทัดที่แต่ละบรรทัดไม่เกินเพดาน รวมกันทะลุได้
  const baseSum = lines.reduce((sum, l) => sum + lineAmount(l), 0);
  if (baseSum > MAX_SATANG)
    return `ยอดรวมรายการสูงเกินกว่าที่ระบบเก็บได้ (สูงสุด ฿${baht(MAX_SATANG)} · ได้รับ ฿${baht(baseSum)}) — แยกออกเป็นหลายใบ`;
  if (discountAmount !== undefined && discountAmount !== null) {
    if (!isSatang(discountAmount))
      return `ส่วนลดท้ายบิลต้องเป็นจำนวนเต็มสตางค์ (ได้รับ ${String(discountAmount)})`;
    if (discountAmount < 0)
      return `ส่วนลดท้ายบิลต้องเป็นศูนย์หรือมากกว่า (ได้รับ ฿${baht(discountAmount)})`;
    if (discountAmount > MAX_SATANG)
      return `ส่วนลดท้ายบิลสูงเกินกว่าที่ระบบเก็บได้ (สูงสุด ฿${baht(MAX_SATANG)} · ได้รับ ฿${baht(discountAmount)})`;
    if (discountAmount > baseSum)
      return `ส่วนลดท้ายบิล ฿${baht(discountAmount)} มากกว่ายอดรวมรายการ ฿${baht(baseSum)} — ตรวจยอดส่วนลดอีกครั้ง`;
  }
  return null;
}

// ─────────────────────────────────────────────────────────────
// ใบเสนอราคาจากระบบภายนอก (contract 2.4 ฝั่งเอกสาร) — ผู้ใช้แรก: CRM Deal (WO-0010)
// caller ห้ามรู้เรื่องเลขบัญชี/VAT — ส่งแค่ "ลูกค้าใคร มูลค่าเท่าไหร่ ชื่องานอะไร"
// idempotent ต่อ (refType, refId): เรียกซ้ำได้ใบเดิม
// ─────────────────────────────────────────────────────────────
export async function createExternalQuotation(input: {
  tenantId: string;
  sourceSystemId: string; // AppSystem.id ของระบบต้นทาง (CRM)
  sourceKind: "CRM";
  refType: string; // "CrmDeal"
  refId: string; // dealId
  title: string;
  valueSatang: number;
  /** C4.4-fix ▸ ลูกค้าที่เป็นบริษัท (ดีล CRM ที่ผูกบริษัท) ส่งเลขภาษี/สาขามาด้วย — ใช้หา/สร้างผู้ติดต่อบัญชีแบบบริษัท (additive) ◂ */
  customer: { name: string; phone?: string | null; email?: string | null; taxId?: string | null; branchCode?: string | null };
  // WO 3.1 (MAP §F.5): CRM ส่ง partyId ของ CrmContact ต้นทางมาด้วย — ใช้เป็นกุญแจจับคู่ผู้ติดต่อฝั่งบัญชี
  // ตัวแรกก่อน taxId/phone/name+email (lookup แทนการเดาจากชื่อ/เบอร์) · sourceContactId เก็บไว้เผื่อ debug/audit
  partyId?: string | null;
  sourceContactId?: string | null;
  // ── CRM v2 · C0.3-A1 · additive ทั้งก้อน — ไม่ส่งสักตัว = เอกสาร/บรรทัดเหมือนเดิมทุกคอลัมน์ ──
  /** บรรทัดจริงของดีล (หลายบรรทัด · VAT/ส่วนลดต่อบรรทัด) — **มี `lines` เมื่อไหร่ ยอดคิดจาก `lines` เท่านั้น
   *  และ `valueSatang` ถูกละทิ้งทั้งตัว** (มติผู้คุมงาน C0.3 ข้อ 2 — ห้าม "เกลี่ย" สองตัวเลขให้ตรงกัน) */
  lines?: LineInput[];
  /** ส่วนลดท้ายบิล (สตางค์) — กระจายตามสัดส่วนฐานของแต่ละบรรทัดโดย `computeTotals` */
  discountAmount?: number | null;
  validUntil?: Date | null;
  note?: string | null;
  createdById?: string | null;
}): Promise<{ ok: true; docId: string; created: boolean } | { ok: false; reason: string }> {
  // 1) หา link → ระบบบัญชีปลายทาง (opt-in — ไม่เชื่อม = ไม่ออก)
  const link = await findAccountLinkFor(input.tenantId, input.sourceKind, input.sourceSystemId);
  if (!link) return { ok: false, reason: "ยังไม่เชื่อมระบบบัญชี" };
  const ctx = { tenantId: input.tenantId, systemId: link.systemId };

  // 2) idempotent: มีใบเสนอราคาอ้างดีลนี้แล้ว → คืนใบเดิม
  const existing = await findDocByRef(ctx.systemId, "QUOTATION", input.refType, input.refId);
  if (existing) return { ok: true, docId: existing.id, created: false };

  // 3) findOrCreate ผู้ติดต่อฝั่งบัญชี — partyId ก่อน (ถ้ามี) แล้วค่อยเทียบเบอร์/ชื่อ
  const contact = await findOrCreateCustomerContact(ctx, { ...input.customer, partyId: input.partyId ?? null });

  // 3.5) ตรวจของที่ผู้เรียกส่งมาใหม่ **ก่อนแตะเงิน** (ดูหมายเหตุที่ `externalQuotationProblem`)
  const lines: LineInput[] =
    input.lines && input.lines.length > 0
      ? input.lines.map((l) => ({ ...l, qty: roundQty4(l.qty) }))
      : [{ description: input.title, qty: 1, unitPrice: input.valueSatang }];
  const problem = externalQuotationProblem(
    lines,
    input.lines != null && input.lines.length > 0,
    input.discountAmount,
    input.valueSatang,
  );
  if (problem) return { ok: false, reason: problem };

  // 4) สร้างใบเสนอราคา (DRAFT — พนักงานตรวจ/ส่งเองในระบบบัญชี) + ผูก ref กลับดีล
  //    ไม่ส่ง `lines` = บรรทัดเดียวจาก title+valueSatang (เส้นทางเดิมเป๊ะ) · ส่ง `lines` = ยอดมาจากบรรทัด
  const doc = await createDocument({
    tenantId: ctx.tenantId,
    systemId: ctx.systemId,
    docType: "QUOTATION",
    contactId: contact.id,
    lines,
    // ทุกช่องด้านล่างเป็น optional ของ `createDocument` อยู่แล้ว — ไม่ส่งมา = undefined = ค่าเดิม (0/null)
    discountAmount: input.discountAmount ?? undefined,
    validUntil: input.validUntil ?? undefined,
    note: input.note ?? undefined,
    createdById: input.createdById ?? undefined,
    // audit 1214 FIN (B2 ต่ำ) ▸ กุญแจอ้างอิงเขียนพร้อมการสร้าง (เดิมเขียนแยกขั้นหลังสร้าง — ล้มระหว่างทาง/เรียกซ้อน = ร่างที่หา findDocByRef ไม่เจอ ⇒ ร่างซ้ำ) ◂
    refType: input.refType,
    refId: input.refId,
  });
  await setDocExternalRef(doc.id, { refSystemId: input.sourceSystemId, refType: input.refType, refId: input.refId });
  // audit 1214 FIN (B2 ต่ำ) ▸ สองคำขอสร้างพร้อมกัน (ทางที่ไม่ผ่านล็อกของดีล) — ใบแรกตามเวลาสร้างชนะ · ใบที่แพ้ (ร่างไม่มีเลข) ลบทิ้งแล้วคืนใบที่ชนะ ◂
  const winner = await externalInvoiceWinner(ctx.systemId, input.refType, input.refId, doc.id);
  if (winner !== doc.id) return { ok: true, docId: winner, created: false };
  return { ok: true, docId: doc.id, created: true };
}

// ═══════════════════════════════════════════════════════════════
// CRM v2 · ใบ C0.3 ส่วน A — สิ่งที่ CRM ต้องเรียกจากโมดูลบัญชี (ทั้งหมดเป็นของเพิ่ม)
//   · ตัวห่อ = บาง: ด่าน/ข้อความไทย/ธุรกรรม อยู่ที่ service เดิมทั้งหมด ไม่มีตรรกะซ้ำที่นี่
//   · ทุกตัวผูก `ctx {tenantId, systemId}` ⇒ id ของร้านอื่น = "ไม่พบเอกสาร" ไม่ใช่ข้อมูลรั่ว (X1)
// ═══════════════════════════════════════════════════════════════

export type AccountCtx = { tenantId: string; systemId: string };

/**
 * ใบเสนอราคา → ใบแจ้งหนี้ (ใบใหม่เป็น DRAFT · `sourceDocId` ชี้กลับใบเสนอราคา · relation CONVERT)
 * ต้นทางยังเป็นร่าง = ปฏิเสธพร้อมเหตุผลไทย (ด่านของ `convertDocument` — ห้ามข้าม)
 */
export async function convertQuotationToInvoice(
  ctx: AccountCtx,
  quotationDocId: string,
  opts: { createdById?: string | null } = {},
): Promise<{ ok: true; docId: string } | { ok: false; reason: string }> {
  const res = await convertDocument(ctx.tenantId, ctx.systemId, quotationDocId, "INVOICE", opts.createdById ?? null);
  return res.ok ? { ok: true, docId: res.newId } : res;
}

// CRM C1.5 ▸ ใบแจ้งหนี้จากดีล (เพิ่มอย่างเดียว · แบบเดียวกับ `createExternalQuotation` ทุกด่าน) — ผู้เรียก: `crm/deals.ts#issueInvoice`
//   ใช้เมื่อดีลยังไม่มีใบเสนอราคาที่ "ออกแล้ว" ให้แปลงต่อ (ร่างแปลงไม่ได้ — ด่านของ convertDocument) · idempotent ต่อ (refType, refId)
//   ใบใหม่เป็น DRAFT (พนักงานตรวจ/ออกเองในระบบบัญชี) · ไม่เชื่อมบัญชี = ไม่ออก · ตรวจบรรทัด/ส่วนลดด้วยตัวตรวจเดียวกัน
//   ⚠️ นอกไฟล์ที่ใบ C1.5 เป็นเจ้าของ — ผู้คุมงานตัดสิน (รายงานของ builder) · ใบ C2.7 (`createInvoiceFromLines`) รับช่วงต่อ
export async function createExternalInvoice(input: {
  tenantId: string;
  sourceSystemId: string;
  sourceKind: "CRM";
  refType: string;
  refId: string;
  title: string;
  valueSatang: number;
  /** C4.4-fix ▸ ลูกค้าที่เป็นบริษัท (ดีล CRM ที่ผูกบริษัท) ส่งเลขภาษี/สาขามาด้วย — ใช้หา/สร้างผู้ติดต่อบัญชีแบบบริษัท (additive) ◂ */
  customer: { name: string; phone?: string | null; email?: string | null; taxId?: string | null; branchCode?: string | null };
  partyId?: string | null;
  sourceContactId?: string | null;
  lines?: LineInput[];
  discountAmount?: number | null;
  note?: string | null;
  createdById?: string | null;
}): Promise<{ ok: true; docId: string; created: boolean } | { ok: false; reason: string }>;
// SVC D.2 ▸ overload หอพัก (ใบสั่ง D.2 §3.1) — ทางเดิมของ CRM ข้างบน/ข้างล่างไม่เปลี่ยนแม้แต่ไบต์เดียว · แยกไปที่ `createDormExternalInvoice` ◂
export async function createExternalInvoice(input: DormExternalInvoiceInput): Promise<DormExternalInvoiceResult | DormFail>;
export async function createExternalInvoice(input: CrmExternalInvoiceInput | DormExternalInvoiceInput): Promise<
  { ok: true; docId: string; created: boolean } | { ok: false; reason: string } | DormExternalInvoiceResult | DormFail
> {
  if (input.sourceKind === "DORM") return createDormExternalInvoice(input);
  const link = await findAccountLinkFor(input.tenantId, input.sourceKind, input.sourceSystemId);
  if (!link) return { ok: false, reason: "ยังไม่เชื่อมระบบบัญชี" };
  const ctx = { tenantId: input.tenantId, systemId: link.systemId };
  const existing = await findDocByRef(ctx.systemId, "INVOICE", input.refType, input.refId);
  if (existing) return { ok: true, docId: existing.id, created: false };
  const contact = await findOrCreateCustomerContact(ctx, { ...input.customer, partyId: input.partyId ?? null });
  const lines: LineInput[] =
    input.lines && input.lines.length > 0
      ? input.lines.map((l) => ({ ...l, qty: roundQty4(l.qty) }))
      : [{ description: input.title, qty: 1, unitPrice: input.valueSatang }];
  const problem = externalQuotationProblem(lines, input.lines != null && input.lines.length > 0, input.discountAmount, input.valueSatang);
  if (problem) return { ok: false, reason: problem };
  const doc = await createDocument({
    tenantId: ctx.tenantId,
    systemId: ctx.systemId,
    docType: "INVOICE",
    contactId: contact.id,
    lines,
    discountAmount: input.discountAmount ?? undefined,
    note: input.note ?? undefined,
    createdById: input.createdById ?? undefined,
    // audit 1214 FIN (B2 ต่ำ) ▸ กุญแจอ้างอิงเขียนพร้อมการสร้าง (เดิมเขียนแยกขั้นหลังสร้าง — ล้มระหว่างทาง/เรียกซ้อน = ร่างที่หา findDocByRef ไม่เจอ ⇒ ร่างซ้ำ) ◂
    refType: input.refType,
    refId: input.refId,
  });
  await setDocExternalRef(doc.id, { refSystemId: input.sourceSystemId, refType: input.refType, refId: input.refId });
  // audit 1214 FIN (B2 ต่ำ) ▸ สองคำขอสร้างพร้อมกัน (ทางที่ไม่ผ่านล็อกของดีล) — ใบแรกตามเวลาสร้างชนะ · ใบที่แพ้ (ร่างไม่มีเลข) ลบทิ้งแล้วคืนใบที่ชนะ ◂
  const winner = await externalInvoiceWinner(ctx.systemId, input.refType, input.refId, doc.id);
  if (winner !== doc.id) return { ok: true, docId: winner, created: false };
  return { ok: true, docId: doc.id, created: true };
}

/**
 * ใบแจ้งหนี้ที่ "แปลงมาจาก" ใบเสนอราคาใบนี้แล้ว (CONVERT · sourceDocId) และยังไม่ถูกยกเลิก — อ่านอย่างเดียว · ไม่พบ = null
 * ผู้เรียก: `crm/deals.ts#issueInvoice` (รีวิว C1.5 S9 — ใช้ใบเดิมแทนการออกซ้ำ) · ผูก ctx ⇒ เอกสารร้าน/สมุดอื่น = null
 */
export async function invoiceConvertedFrom(ctx: AccountCtx, quotationDocId: string): Promise<{ docId: string } | null> {
  if (!ctx.tenantId || !ctx.systemId || !quotationDocId) return null;
  const doc = await crmTenantDb({ tenantId: ctx.tenantId, systemId: ctx.systemId }).accountDocument.findFirst({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId, docType: "INVOICE", sourceDocId: quotationDocId, status: { notIn: ["VOIDED", "CANCELLED"] } },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return doc ? { docId: doc.id } : null;
}
// ◂ CRM C1.5

/**
 * ลูกค้าตอบใบเสนอราคา (ตอบรับ/ปฏิเสธ) + **เก็บหลักฐานผู้เซ็นไว้ในแถว audit ของเอกสารใบนั้น**
 * ยังบังคับสถานะ `AWAITING_ACCEPT` เหมือนเดิม (ตัวห่อไม่มีสิทธิ์ข้ามด่านของ `setQuotationResponse`)
 * 🔴 PDPA (X8): หลักฐานที่เก็บมีแค่ ชื่อผู้เซ็น · ip ที่ hash แล้ว · user agent — ไม่มีเบอร์/อีเมล
 */
export async function respondQuotation(
  ctx: AccountCtx,
  docId: string,
  accepted: boolean,
  opts: {
    by: "STAFF" | "PORTAL";
    signer?: { name: string; ipHash: string; userAgent: string } | null;
    /** ผู้ใช้ที่กดฝั่งร้าน (by = STAFF) — ฝั่งพอร์ทัลลูกค้าไม่มี User ⇒ actorType = SYSTEM */
    actorUserId?: string | null;
    // CRM C3.5 ▸ เหตุผลที่ลูกค้าปฏิเสธ (เก็บ "ฝั่งร้าน" ในแถว audit ของเอกสารเท่านั้น — ไม่เคยอยู่ใน payload ของ event · X8) ·
    //   event เพิ่มเติมของผู้เรียกที่ต้องเกิดเฉพาะกับคำตอบที่ชนะ (ส่งต่อให้ `setQuotationResponse.alsoEmit`) ◂
    reason?: string | null;
    alsoEmit?: { type: string; idempotencyKey: string; payload: unknown; systemId?: string | null }[];
    /** CRM C3.5 ▸ (มติผู้คุมงาน S4) id ของสิทธิ์พอร์ทัล/ผู้ติดต่อที่ตอบ — ลง audit ของเอกสาร (id ล้วน) ◂ */
    portal?: { accessId: string; contactId: string } | null;
  } = { by: "STAFF" },
): Promise<{ ok: true } | { ok: false; reason: string }> {
  // 🔴 หลักฐานเขียน **ในธุรกรรมเดียวกับการเปลี่ยนสถานะ** (ดูหมายเหตุที่ `setQuotationResponse`):
  //    ถ้าเขียนทีหลังผ่าน `writeAudit` (ซึ่งกลืน error ทุกชนิดโดยตั้งใจ) ใบที่ลูกค้ากดตอบรับจากพอร์ทัล
  //    อาจจบเป็น ACCEPTED โดยไม่มีบันทึกว่าใครเซ็น จาก ip ไหน ด้วยเบราว์เซอร์อะไร
  //    …แต่ "ย้อนกลับทั้งใบ" ต้องออกมาเป็น `{ok:false, reason}` ภาษาไทย **ไม่ใช่ exception**:
  //    ผู้เรียกคือหน้า/route ของพอร์ทัลลูกค้า ถ้าปล่อยให้หลุด ลูกค้าจะเจอหน้า 500 แทนข้อความที่บอกให้ลองใหม่
  //    (`safeReason` กันข้อความเทคนิคของ Prisma หลุดไปโชว์ลูกค้า — ข้อความไทยที่เราเขียนเองผ่านได้ตามเดิม)
  try {
    return await setQuotationResponse(ctx.tenantId, ctx.systemId, docId, accepted, {
      audit: {
        actorType: opts.by === "PORTAL" ? "SYSTEM" : "USER",
        actorId: opts.by === "PORTAL" ? null : opts.actorUserId ?? null,
        action: accepted ? "account.quotation.accept" : "account.quotation.reject",
        after: {
          accepted,
          by: opts.by,
          signer: opts.signer
            ? { name: opts.signer.name, ipHash: opts.signer.ipHash, userAgent: opts.signer.userAgent }
            : null,
          // CRM C3.5 ▸ มีเฉพาะเมื่อผู้เรียกส่งมา (ผู้เรียกเดิมได้แถว audit รูปเดิมเป๊ะ) ◂
          ...(opts.reason ? { reason: String(opts.reason).slice(0, 500) } : {}),
          ...(opts.portal ? { accessId: opts.portal.accessId, contactId: opts.portal.contactId } : {}),
        },
      },
      ...(opts.alsoEmit?.length ? { alsoEmit: opts.alsoEmit } : {}),
    });
  } catch (e) {
    return { ok: false, reason: safeReason(e, "บันทึกคำตอบใบเสนอราคาไม่สำเร็จ — ลองใหม่อีกครั้ง") };
  }
}

// ลิงก์+QR เก็บเงินของเอกสาร 1 ใบ (ยอด = ยอดคงค้างจริง ณ ตอนนี้ · ด่านชนิด/สถานะ/ช่องทางอยู่ใน service)
export { createPaymentRequest as createPaymentRequestForDoc, type CreatePaymentRequestResult } from "./payment-request";

// ยอดค้างรับต่อผู้ติดต่อ (1 query ครอบทุกราย) · ข้อมูลเชื่อมโยงของเอกสาร (event บัญชีส่งมาแค่ documentId)
// · "หนึ่ง Party = หนึ่งผู้ติดต่อต่อสมุด" (idempotent + กันยิงพร้อมกันที่ฐานข้อมูล — X3)
// CRM C2.7 ▸ `listDocPayments` = การรับ/จ่ายชำระของเอกสาร 1 ใบ (อ่านล้วน · ของเดิมใน service.ts ไม่แตะ)
//   ทำไมต้องเปิดผ่าน facade: ทางเดินเงินของ CRM ต้องรู้ว่า "แถวเงินของดีลแถวไหนเป็นของเอกสารใบที่ถูกยกเลิก"
//   (มติผู้คุมงาน C2.7 รอบ 2 · SF-1) — ยกเลิกใบแจ้งหนี้ต้องไม่ไปถอนเงินมัดจำของอีกใบ · CRM อ่านตารางบัญชีเองไม่ได้
export {
  outstandingByContacts,
  docLinkInfo,
  listDocPayments,
  ensureAccountContact,
  type DocLinkInfo,
  type DocPaymentRow,
  type EnsureAccountContactInput,
} from "./service";

// CRM C2.7-fix ▸ (รอบ 3–4 · N9) สมุดการรับชำระของเอกสาร 1 ใบแบบผอม (อ่านล้วน · รวมยอดใน SQL · รับ tx ของผู้เรียกได้)
//   ทางเดินเงินของ CRM ตัดสิน "ยกเลิกแล้ว/ครบแล้ว/ส่วนต่าง WHT" ในธุรกรรมที่ถือล็อกเงิน — ของเดิมใน service.ts ไม่แตะ ◂
export { docPaymentLedger, type DocPaymentLedger } from "./service";

// รวมผู้ติดต่อซ้ำ (ใช้ตอน CRM รวมบริษัท/ผู้ติดต่อแล้วต้องรวมฝั่งบัญชีตาม) — ธุรกรรมเดียว ครบทุกตาราง
export { mergeContacts, type MergeContactsInput, type MergeResult } from "./contact-merge";
// CRM C3.3 ▸ ฐานคอมมิชชันก่อน VAT ของเอกสาร (subTotal − discountAmount · อ่านล้วน) — ผู้เรียก: crm/commissions.ts (เส้น crm→account เดิม) ◂
export { docNetBeforeVat, commissionDocRatios } from "./service";
export { docWonBasis, type DocWonBasis, creditMoneyDocOf, docFamilyIds } from "./service"; // CRM C5.4-C ▸ ฐานมูลค่าที่ชนะของเอกสารหลัก (ก่อน VAT / รวม VAT − ใบลดหนี้) ◂

// Payroll posting (WO-0036) — จุดเดียวที่ hr เรียกลงบัญชีเงินเดือน
// reverseEntry (WO Wave2-K) — hr เรียกกลับ JV เงินเดือนตาม journalEntryId (immutable ledger)
export { postPayrollJV, reverseEntry, type PayrollPostingInput } from "./gl";
// HR H3.7 ▸ payroll accounting v2 (accrual · pay · strict mapping · posting key hr-payroll#<runId>#accrual|pay) + HR→ACCOUNT book link ◂
export { PAYROLL_REF_TYPE, PAYROLL_ACCOUNTS, payrollAccrualTemplate, ensurePayrollLedgersInTx, postPayrollAccrualJV, postPayrollPayJV, reversePayrollRunJV, payrollPayAccountsOf, postPayrollV1KeyedJV, type PayrollAccrualAmounts, type PayrollAccountKey, type PayrollPostCode, type PayrollPostResult } from "./gl"; // HR H3.7
export { inventoryBookOf } from "./connections"; // audit 1214 R2 กลาง 17 ◂
export { payrollBookOf, payrollLinkRemoved, linkPayrollBook, setPayrollLinkPosting, payrollOwnerOk, HR_LINK_OWNER, type PayrollBook } from "./connections"; // HR H3.7
export { payrollEntryStateInTx, payrollMappingTypeOk } from "./gl"; // HR H3.7 ▸ fix r1 F3/F7 ◂
export { journalEntryBookOf, payrollPayDatesInTx, bookDayOpen /* TAXOPT-REVIEW ข้อ 9 ◂ */ } from "./gl"; // audit 1214 REL §5 ▸ hr อ่านใบสำคัญผ่าน facade (H3.7 S1.4) ◂

// Perpetual inventory (WO Inventory→Account) — จุดเดียวที่ inventory เรียกลงบัญชีต้นทุนสต็อก
// (idempotent ต่อ movementId · Dr=Cr เสมอ · ไม่มีระบบ ACCOUNT → inventory ข้ามก่อนถึงที่นี่)
export { postInventoryGl, type GlCtx } from "./gl";

// รายงานอายุหนี้ (WO-0039) — ลูกหนี้/เจ้าหนี้ค้างชำระ (UI/รายงานเรียกผ่าน facade)
export {
  agingReport,
  type AgingReport,
  type AgingRow,
  type AgingGrand,
} from "./reports";

// ปิดงวดบัญชีอัตโนมัติ (WO-0039) — cron ระดับแพลตฟอร์มเรียก
export { sweepAutoClosePeriods } from "./period-sweep";

// ─────────────────────────────────────────────────────────────
// WO 5.5 — เก็บเงินผ่านลิงก์+QR PromptPay
//   · หน้าสาธารณะ `/pay/<token>` เรียก `getPublicPaymentPage` (ไม่มี auth — token คือ capability)
//   · webhook ของ Beam เรียก `handleAccountCharge` (จุดเดียวที่เงินเข้าจากภายนอกโมดูล)
//   · cron เรียก `expirePaymentRequests`
// ─────────────────────────────────────────────────────────────
export {
  getPublicPaymentPage,
  expireRequests as expirePaymentRequests,
  type PublicPaymentPage,
} from "./payment-request";

/**
 * ปลายทางของ webhook Beam เมื่อ referenceId ขึ้นต้นด้วย "acc:" — แปลงสถานะของผู้ให้บริการเป็นการกระทำ
 * จ่ายสำเร็จ → บันทึกรับชำระ + JV + จับคู่ statement · สถานะอื่น → แตะแค่สถานะคำขอ (ไม่ยุ่งกับเงิน)
 * 🔴 ไม่คืนข้อมูลลูกค้าใด ๆ กลับไปให้ route (route เอาไป log ได้อย่างปลอดภัย)
 */
export async function handleAccountCharge(input: {
  referenceId: string;
  chargeId: string;
  paidSatang: number;
  status: string;
}): Promise<{ ok: true; handled: "paid" | "closed" | "ignored" } | { ok: false; reason: string; retry?: true }> {
  const status = String(input.status ?? "").toUpperCase();
  if (["SUCCEEDED", "SUCCESS", "PAID", "COMPLETED"].includes(status)) {
    if (!input.chargeId) return { ok: false, reason: "ไม่มีเลขที่รายการชำระเงิน" };
    const res = await handleBeamPaid({
      referenceId: input.referenceId,
      chargeId: input.chargeId,
      paidSatang: input.paidSatang,
    });
    return res.ok ? { ok: true, handled: "paid" } : { ok: false, reason: res.reason, ...(res.retry ? { retry: true as const } : {}) };
  }
  if (["FAILED", "FAILURE", "EXPIRED", "CANCELLED", "CANCELED"].includes(status)) {
    const next = status === "EXPIRED" ? "EXPIRED" : status.startsWith("CANCEL") ? "CANCELLED" : "FAILED";
    const res = await handleBeamFailed({ referenceId: input.referenceId, status: next });
    return res.ok ? { ok: true, handled: "closed" } : { ok: false, reason: res.reason };
  }
  // PENDING/PROCESSING/สถานะที่ไม่รู้จัก — รับทราบเฉย ๆ (ห้ามเดาว่าจ่ายแล้ว)
  return { ok: true, handled: "ignored" };
}

// ประวัติการแก้ไข (WO Wave6-B) — writeAudit เปิดให้โมดูลอื่น (เช่น hr payroll) เขียน log
// ผ่าน facade เดียว + service อ่าน/ป้ายไทยสำหรับหน้า "ประวัติการแก้ไข"
export {
  writeAudit,
  listAuditLogs,
  listAuditActions,
  auditActionLabelTh,
  type AuditLogRow,
  type AuditLogPage,
  type ListAuditLogsInput,
} from "./access";

// POS P4.3 ▸ CD-P43-2 · CD-P43-O10 — ธงสิทธิ์บัญชีสำหรับ "ซ่อน/แสดงลิงก์" ในหน้า POS (บิลวันนี้ → เอกสารบัญชี · ตั้งค่าใบเสร็จ → ตั้งค่าบัญชี)
//   ผ่าน pos/account-links.ts posAccountLinks เท่านั้น · กติกาเดียวกับด่านของหน้าบัญชี (accountCan ⇒ IMPLIES doc.create/issue/approve → doc.view) ·
//   ด่านจริงยังอยู่ที่หน้าบัญชีเหมือนเดิม ◂
export { accountCanMember } from "./access";

// ─────────────────────────────────────────────────────────────
// บันทึกค่าใช้จ่าย/ใบเสร็จเข้าบัญชี (facade — ผู้ช่วย AI เรียกผ่านที่นี่, feedback เจ้าของ #4)
// caller ส่งแค่ ยอด/ผู้ขาย/บันทึก — ไม่ต้องรู้เลขบัญชี/VAT · สร้างเป็น DRAFT (docType EXPENSE)
// user ตรวจแล้วออกเอกสารจริงในระบบบัญชีเอง (ยังไม่โพสต์ GL ที่นี่)
// ─────────────────────────────────────────────────────────────
export async function createExpenseDoc(input: {
  tenantId: string;
  systemId: string;
  vendor?: string | null;
  note: string;
  amountSatang: number;
  date?: string;
  createdById?: string | null;
}): Promise<{ docId: string; grandTotal: number }> {
  const parsed = input.date ? new Date(input.date) : new Date();
  const issueDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  const vendor = input.vendor?.trim() ?? "";
  const note = input.note?.trim() ?? "";
  const description = note || vendor || "ค่าใช้จ่าย";
  const noteText = vendor ? `ผู้ขาย: ${vendor}${note ? ` — ${note}` : ""}` : note || null;
  const doc = await createExpenseDocRaw({
    tenantId: input.tenantId,
    systemId: input.systemId,
    docType: "EXPENSE",
    issueDate,
    note: noteText,
    lines: [{ description, qty: 1, unitPrice: Math.round(input.amountSatang) }],
    createdById: input.createdById ?? null,
  });
  return { docId: doc.id, grandTotal: doc.grandTotal };
}

// CRM C1.3 ▸ ระบบบัญชีของระบบ CRM (มติผู้คุมงาน C1.3 ข้อ 2) — **อ่านอย่างเดียว** ฟังก์ชันเดียว
//   = `AccountSystemLink{ linkedKind: "CRM", linkedId: crmSystemId, enabled, !archived }` ของร้านนี้ (null = ไม่ได้เชื่อม)
//   ตัวเลือกเสริม (อ่านในสมุดเล่มนั้นเท่านั้น · ไม่ใช่ของร้าน/สมุดอื่น):
//     • `partyId`    → ผู้ติดต่อฝั่งบัญชีที่ยังใช้งานของตัวตนนั้น (ตามสาย mergedIntoId ของ Party ก่อน) — ใช้ผูก accountContactId ตอนสร้างบริษัท
//     • `contactIds` → ข้อมูลย่อของผู้ติดต่อที่ขอ (ยังใช้งาน · ไม่ถูกรวม) — ใช้ตอน "นำเข้าจากบัญชี"
//   ผู้เรียก: `crm/companies.ts` (ผ่าน facade นี้เท่านั้น — ไม่มีโมดูลอื่นอ่านตาราง AccountSystemLink/AccountContact ตรง)
export type CrmAccountContactBrief = {
  id: string;
  name: string;
  taxId: string | null;
  branchCode: string | null;
  legalType: "PERSON" | "COMPANY";
  partyId: string | null;
  phone: string | null;
  email: string | null;
};
export async function accountSystemForCrm(
  tenantId: string,
  crmSystemId: string,
  opts: { partyId?: string | null; contactIds?: readonly string[]; bookId?: string | null } = {},
): Promise<{ systemId: string; contactOfParty: string | null; contacts: CrmAccountContactBrief[] } | null> {
  if (!tenantId || !crmSystemId) return null;
  let link: { systemId: string; createdAt: Date } | null = null;
  // CRM C3.6 ▸ `opts.bookId` = สมุดที่ CRM เลือกเป็นปลายทาง (`settings.crm.targets.accountSystemId` ผ่านตัวตัดสินของ CRM)
  //   ⇒ ใช้เล่มนั้นเมื่อ **ยังมี AccountSystemLink CRM ที่เปิดอยู่กับระบบ CRM นี้** (ด่าน §9.5 — ไม่เชื่อม = ไม่เขียนสมุด) ·
  //   AUDIT-CLASS X1: ต้องเป็นสมุด ACCOUNT ที่ active ของร้านนี้ · ไม่ผ่านข้อใด = null ◂
  const wantBook = typeof opts.bookId === "string" ? opts.bookId.trim() : "";
  if (wantBook) {
    const b = await crmTenantDb({ tenantId }).appSystem.findFirst({ where: { id: wantBook, tenantId, type: "ACCOUNT", active: true }, select: { id: true } });
    if (!b) return null;
    const l = await crmTenantDb({ tenantId, systemId: b.id }).accountSystemLink.findFirst({
      where: { tenantId, systemId: b.id, linkedKind: "CRM", linkedId: crmSystemId, enabled: true, archivedAt: null },
      select: { systemId: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    });
    if (!l) return null;
    link = l;
  } else {
    // สมุดที่ยังใช้งาน (AppSystem.active) ของร้านนี้ เรียงเก่า → ใหม่ แล้วหาลิงก์ CRM ที่เปิดอยู่ · หลายเล่มผูกระบบ CRM เดียวกันได้
    //   ⇒ เลือกลิงก์ที่สร้างก่อนสุด (ผลคงที่ทุกครั้ง ไม่ขึ้นกับลำดับที่ฐานคืนมา) · tenantDb ต่อเล่ม (AccountSystemLink = sys scope)
    const books = await crmTenantDb({ tenantId }).appSystem.findMany({
      where: { tenantId, type: "ACCOUNT", active: true },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    });
    for (const b of books) {
      const l = await crmTenantDb({ tenantId, systemId: b.id }).accountSystemLink.findFirst({
        where: { tenantId, systemId: b.id, linkedKind: "CRM", linkedId: crmSystemId, enabled: true, archivedAt: null },
        select: { systemId: true, createdAt: true },
        orderBy: { createdAt: "asc" },
      });
      if (l && (!link || l.createdAt < link.createdAt)) link = l;
    }
  } // ◂ CRM C3.6
  if (!link) return null;
  const db = crmTenantDb({ tenantId, systemId: link.systemId });
  let contactOfParty: string | null = null;
  const asked = (opts.partyId ?? "").trim();
  if (asked) {
    const partyId = await crmPartyFacade.resolveCanonical(tenantId, asked);
    const hit = await db.accountContact.findFirst({
      where: { tenantId, systemId: link.systemId, partyId, archivedAt: null, mergedIntoId: null },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    });
    contactOfParty = hit?.id ?? null;
  }
  const ids = [...new Set((opts.contactIds ?? []).filter((x) => typeof x === "string" && x))].slice(0, 1_000);
  const contacts = ids.length
    ? await db.accountContact.findMany({
        where: { tenantId, systemId: link.systemId, id: { in: ids }, archivedAt: null, mergedIntoId: null },
        select: { id: true, name: true, taxId: true, branchCode: true, legalType: true, partyId: true, phone: true, email: true },
      })
    : [];
  return { systemId: link.systemId, contactOfParty, contacts };
}
// ◂ CRM C1.3

// CRM C3.6 ▸ สมุดบัญชีที่ "เชื่อมกับระบบ CRM นี้" (AccountSystemLink CRM ที่เปิดอยู่ · ไม่เก็บถาวร · สมุด active) เรียงตามลิงก์เก่า → ใหม่
//   = ตัวเลือกเดียวที่ CRM ตั้งเป็นปลายทางบัญชีได้ (ปลายทางต้องไม่ข้ามด่าน §9.5 "ไม่เชื่อม = ไม่ลงบัญชีให้") · อ่านอย่างเดียว
//   + `accountContactsInOtherBooks` — จำนวนผู้ติดต่อบัญชี (จาก id ที่ CRM ถืออยู่) ที่อยู่ในสมุดเล่มอื่นที่ไม่ใช่ `bookId`
//     (CRM ใช้ปฏิเสธการสลับสมุดเมื่อบริษัทผูกผู้ติดต่อของเล่มเดิมไว้แล้ว) · AUDIT-CLASS X1: ผูก tenantId ทุกคำสั่ง
/** ช่องทางอ่านที่รับ tx ของผู้เรียกได้ (CRM ตรวจการสลับสมุดใต้ล็อกแถวของตัวเอง) — ไม่ส่ง = client ที่ผูกร้าน */
type CrmReadDb = Pick<Prisma.TransactionClient, "$queryRaw">;

export async function crmLinkedBooks(tenantId: string, crmSystemId: string, db?: CrmReadDb): Promise<string[]> {
  if (!tenantId || !crmSystemId) return [];
  // คำสั่งเดียวสำหรับทุกเล่ม (ไม่วนทีละสมุด) · เรียงลิงก์เก่า → ใหม่ แล้ว id (ผลคงที่) · ลิงก์ละหนึ่งแถวต่อเล่ม (unique systemId+kind+linkedId)
  const q = db ?? crmTenantDb({ tenantId });
  const rows = await q.$queryRaw<{ id: string }[]>`
    SELECT l."systemId" AS "id"
    FROM "AccountSystemLink" l JOIN "AppSystem" s ON s."id" = l."systemId"
    WHERE l."tenantId" = ${tenantId} AND s."tenantId" = ${tenantId} AND s."type" = 'ACCOUNT' AND s."active" = true
      AND l."linkedKind" = 'CRM' AND l."linkedId" = ${crmSystemId} AND l."enabled" = true AND l."archivedAt" IS NULL
    ORDER BY l."createdAt" ASC, l."id" ASC
    LIMIT 50`;
  return rows.map((r) => r.id);
}

export async function accountContactsInOtherBooks(tenantId: string, bookId: string, contactIds: readonly string[], db?: CrmReadDb): Promise<number> {
  const ids = [...new Set(contactIds.filter((x) => typeof x === "string" && x))].slice(0, 10_000);
  if (!tenantId || ids.length === 0) return 0;
  const q = db ?? crmTenantDb({ tenantId });
  const r = await q.$queryRaw<{ n: number }[]>`
    SELECT count(*)::int AS "n" FROM "AccountContact"
    WHERE "tenantId" = ${tenantId} AND "systemId" <> ${bookId} AND "id" = ANY(${ids}::text[])`;
  return Number(r[0]?.n ?? 0);
}
// ◂ CRM C3.6

// CRM C3.5 ▸ พอร์ทัลลูกค้าองค์กร (`crm/portal.ts`) — ทางอ่าน/เขียนของบัญชีที่พอร์ทัลใช้ **ผ่าน facade นี้ทางเดียว** (F2.2)
//   • listPortalDocs      — เอกสารขาออก (ไม่รวม DRAFT) ของ "บริษัทลูกค้า" = ผู้ติดต่อบัญชีที่ผูก Party เดียวกับบริษัท (ทุกสมุดของร้าน)
//                           ช่องครบที่พอร์ทัลต้องใช้ (validUntil · dueDate · paidTotal) — `listDocsByParty` ของ M3.7 ไม่มีช่องพวกนี้และรวม DRAFT
//   • firstReceiveFinanceId — ช่องทางรับเงินแรกของสมุด (ใช้ตัดสินลิงก์ `/pay/<token>` ผ่าน `createPaymentRequestForDoc` เดิม — ไม่มีทางเงินใหม่)
//   • attachPrivateFileToDoc — สลิปจากพอร์ทัลเข้า "คลังไฟล์แนบของเอกสาร" เดิม (AccountAttachment LINKED) โดย `fileUrl` เป็นค่าหมาย
//                           `private://…` ของไฟล์ส่วนตัว (C0.4) — ไม่ใช่ URL ที่เปิดได้ · `createAttachment` เดิมรับเฉพาะ http(s) จึงแยกทาง
//   AUDIT-CLASS X1: ทุกตัวกรอง tenantId (+ Party / id เอกสาร) · เอกสารของร้านอื่น/Party อื่น = ไม่พบ (ว่าง/null)
export type PortalDocRow = {
  id: string;
  systemId: string;
  docType: AccountDocType;
  docNo: string | null;
  status: string;
  issueDate: Date;
  validUntil: Date | null;
  dueDate: Date | null;
  grandTotal: number;
  paidTotal: number;
  createdAt: Date;
  /** CRM C5.4-C ▸ (cross-lane ACCOUNT) Σ ใบลดหนี้ที่ยังมีผลซึ่งอ้างอิงเอกสารนี้ — ยอดค้างที่ลูกค้าเห็น = grand − paid − ค่านี้ (F-05) ◂ */
  creditNoteTotal: number;
};

export async function listPortalDocs(
  tenantId: string,
  partyId: string,
  opts: { docTypes: readonly AccountDocType[]; id?: string | null; take?: number },
): Promise<PortalDocRow[]> {
  if (!tenantId || !partyId || opts.docTypes.length === 0) return [];
  const take = Math.min(Math.max(1, Math.trunc(opts.take ?? 200)), 500);
  // ทุกสมุดของร้าน (แบบเดียวกับ `listDocsByParty`) — tenantDb ต่อเล่ม เพราะ AccountDocument เป็น sys scope
  const books = await crmTenantDb({ tenantId }).appSystem.findMany({ where: { tenantId, type: "ACCOUNT" }, select: { id: true }, orderBy: { createdAt: "asc" } });
  const out: PortalDocRow[] = [];
  for (const b of books) {
    const rows = await crmTenantDb({ tenantId, systemId: b.id }).accountDocument.findMany({
      where: {
        tenantId,
        systemId: b.id,
        direction: "OUT",
        docType: { in: [...opts.docTypes] },
        status: { notIn: ["DRAFT"] },
        contact: { partyId, tenantId },
        ...(opts.id ? { id: opts.id } : {}),
      },
      orderBy: [{ issueDate: "desc" }, { id: "desc" }],
      take,
      select: { id: true, systemId: true, docType: true, docNo: true, status: true, issueDate: true, validUntil: true, dueDate: true, grandTotal: true, paidTotal: true, createdAt: true },
    });
    // CRM C5.4-C ▸ ใบลดหนี้ของใบแจ้งหนี้ในหน้านี้ (รวมใน SQL ต่อเล่ม) ◂
    //   hunt F1: ใบลดหนี้ของทั้งครอบครัว (ใบแจ้งหนี้ + ใบเสร็จ/ใบกำกับที่แปลงจากมัน) — ตัวช่วยชุดเดียวของบริการบัญชี
    const cnOf = await familyCreditByInvoice(crmTenantDb({ tenantId, systemId: b.id }) as unknown as Prisma.TransactionClient, b.id, rows.filter((r) => r.docType === "INVOICE").map((r) => r.id));
    for (const r of rows) out.push({ ...r, status: String(r.status), creditNoteTotal: cnOf.get(r.id) ?? 0 });
  }
  return out.sort((a, b) => b.issueDate.getTime() - a.issueDate.getTime() || (a.id < b.id ? 1 : -1)).slice(0, take);
}

export async function firstReceiveFinanceId(ctx: AccountCtx, opts?: { nonCash?: boolean }): Promise<string | null> {
  if (!ctx.tenantId || !ctx.systemId) return null;
  // SVC G2-F F3 ▸ nonCash: เงินโอน/พร้อมเพย์ต้องลงบัญชีธนาคาร/e-wallet เท่านั้น (ห้ามเงินสด/เงินสดย่อย) · มีพร้อมเพย์ก่อน · ไม่มี ⇒ null (mapping BANK)
  //   ไม่ส่ง opts = พฤติกรรมเดิมทุกไบต์ (ลิงก์จ่าย D.8 · พอร์ทัล CRM) ◂
  if (opts?.nonCash) {
    const rows = await crmTenantDb({ tenantId: ctx.tenantId, systemId: ctx.systemId }).accountFinance.findMany({
      where: { tenantId: ctx.tenantId, systemId: ctx.systemId, useForReceive: true, archivedAt: null, type: { in: ["BANK", "E_WALLET"] } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, promptpayId: true },
      take: 50,
    });
    return (rows.find((r) => !!r.promptpayId) ?? rows[0])?.id ?? null;
  }
  const row = await crmTenantDb({ tenantId: ctx.tenantId, systemId: ctx.systemId }).accountFinance.findFirst({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId, useForReceive: true, archivedAt: null },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true },
  });
  return row?.id ?? null;
}

export async function attachPrivateFileToDoc(
  ctx: AccountCtx,
  documentId: string,
  file: { fileAssetId: string; fileName: string; mimeType: string; sizeBytes: number },
): Promise<{ ok: true; id: string } | { ok: false; reason: string }> {
  const db = crmTenantDb({ tenantId: ctx.tenantId, systemId: ctx.systemId });
  const doc = await db.accountDocument.findFirst({ where: { id: documentId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { id: true, docType: true } });
  if (!doc) return { ok: false, reason: "ไม่พบเอกสาร" };
  const asset = await crmTenantDb({ tenantId: ctx.tenantId }).fileAsset.findFirst({ where: { id: file.fileAssetId, tenantId: ctx.tenantId }, select: { id: true, cdnUrl: true } });
  if (!asset || !asset.cdnUrl.startsWith("private://")) return { ok: false, reason: "ไม่พบไฟล์ที่อัปโหลด — ลองอัปโหลดใหม่อีกครั้ง" };
  const row = await db.accountAttachment.create({
    data: {
      tenantId: ctx.tenantId,
      systemId: ctx.systemId,
      documentId: doc.id,
      // eslint-disable-next-line no-control-regex
      fileName: String(file.fileName ?? "").replace(/[\\/]+/g, "-").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 200) || "slip",
      fileUrl: asset.cdnUrl,
      mimeType: file.mimeType,
      sizeBytes: Math.max(0, Math.round(file.sizeBytes || 0)),
      docTypeHint: doc.docType,
      status: "LINKED",
      source: "UPLOAD",
      folder: "สลิปจากพอร์ทัลลูกค้า",
    },
    select: { id: true },
  });
  return { ok: true, id: row.id };
}
// ◂ CRM C3.5

// POS P1.18 ▸ R8 (CD2): สวิตช์ "ลงบัญชีบิลของ POS นี้" จากหน้าตั้งค่า POS — การ์ด ACCOUNT การ์ดเดียวที่ POS สลับได้ ·
//   ห่อ connect/disconnect ของ ./connections ตรง ๆ (soft: แถว · ตัวเลือก · บัญชีที่ผูกอยู่ครบ — แค่หยุด/เริ่มลงบัญชี) ·
//   ctx = ระบบบัญชีที่ผูก POS นี้ (ผู้เรียกหาแถว AccountSystemLink เอง) · สิทธิ์/ยืนยัน/audit ตรวจที่ผู้เรียก (composition root src/lib/pos-integrations.ts) ·
//   แก้รอบ 1 F7: POS ผูกได้หลายระบบบัญชี ⇒ ผู้เรียกวนทุกแถวใน transaction เดียวแล้วส่ง tx มา (connect/disconnect ใส่ขอบเขตร้าน+ระบบเอง)
import { connect as connectPosLink, disconnect as disconnectPosLink } from "./connections";
export async function setPosLinkEnabled(
  ctx: AccountCtx,
  posSystemId: string,
  enabled: boolean,
  actorUserId: string | null,
  tx?: Prisma.TransactionClient,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  return enabled ? connectPosLink(ctx, "POS", posSystemId, actorUserId, tx) : disconnectPosLink(ctx, "POS", posSystemId, actorUserId, tx);
}
// ◂ POS P1.18

// ═══════════════════ POS P3.6 ▸ วางบิล (เครดิตเทอม) ของลูกค้าองค์กร — โค้ดเลนบัญชีที่เลน POS เขียน (เพิ่มล้วน · owner line OP §ACCOUNT) ═══════════════════
// POS ไม่รู้เลขบัญชี/ไม่เขียนแถวบัญชี: ส่ง partyId + วันครบกำหนด · อ่านภาพหนี้/เทอมผ่านที่นี่ (มติ 3 · CD-9)

/**
 * ผู้ติดต่อสมุดของบริษัท — CD-P36-F1 (R1 F1 High): ตาม **partyId เท่านั้น** (ensureAccountContact: ล็อกต่อ (สมุด, Party) · ไม่มี = สร้าง) ·
 *   ห้ามถอยไปจับคู่ด้วยเลขภาษีของผู้ซื้อ (findOrCreateCustomerContact ข้อ 1) — ผู้ติดต่อเดิมเลขภาษีเดียวกันของ Party อื่นจะดูดใบแจ้งหนี้ ⇒ วงเงินรั่ว ·
 *   เลขภาษี/สาขาของผู้ซื้อใช้ตอนสร้างใหม่ (ชนของ Party อื่น = ensureAccountContact สร้างโดยไม่ใส่เลขภาษี) และยังพิมพ์บนเอกสาร (สำเนาผู้ซื้อ)
 */
async function posCreditContact(
  ctx: GlCtx,
  partyId: string,
  buyer?: { kind: "PERSON" | "JURISTIC"; name: string; taxId: string; branchCode: string; address: string; email: string | null },
): Promise<string> {
  const name = buyer?.name?.trim() || (await crmPartyFacade.listBriefsByIds(ctx.tenantId, [partyId]))[0]?.name || "ลูกค้าองค์กร POS";
  const tax = normTaxId(buyer?.taxId ?? null);
  const c = await ensurePartyContact(
    { tenantId: ctx.tenantId, systemId: ctx.systemId },
    { partyId, name, taxId: /^\d{13}$/.test(tax) ? tax : null, branchCode: buyer?.branchCode || "00000", email: buyer?.email ?? null, legalType: "COMPANY" },
  );
  return c.id;
}

/** ชั้นเอกสารของบิลวางบิล: INVOICE AWAITING_PAYMENT · dueDate = เที่ยงคืนไทยของวันครบกำหนด · ไม่มีบรรทัดที่ลงตัว = บรรทัดเดียวยอดเต็ม */
async function posCreditInvoiceLayer(
  ctx: GlCtx,
  input: Parameters<typeof applyExternalSale>[0],
  lines: Parameters<typeof applyExternalSale>[0]["lines"],
  contactId: string,
  vat: { vatRegistered: boolean; vatRateBp: number; /** ACC T1.8b ▸ VAT ของ JV เมื่อบิลผสม ◂ */ vatSatang?: number },
): Promise<{ docId?: string; reason?: string }> {
  const src = lines && lines.length > 0 ? lines : [{ name: "ขายหน้าร้าน POS (วางบิล)", qty: 1, unitPriceSatang: input.grossSatang, discountSatang: 0, itemId: null, accountProductId: null }];
  const map = await resolveProductIdsForExternalSale(ctx.systemId, {
    itemIds: src.map((l) => l.itemId ?? "").filter(Boolean),
    productIds: src.map((l) => l.accountProductId ?? "").filter(Boolean),
  });
  // ACC T1.8b ▸ บิลผสม: อัตราต่อบรรทัดตามชนิด (มาตรฐาน = อัตราสมุด · 0% = 0 · ยกเว้น = −1) · บรรทัดเก็บแทนคงอยู่ในใบ (ลูกหนี้ = ยอดบิลเต็ม)
  //   แต่ผูกบัญชีเก็บแทน + อัตรา −1 + ป้าย ⇒ รายงานภาษีขายตัดออก (ไม่ใช่มูลค่าขาย — skill VAT §3) · ไม่มีชนิด = ทางเดิมทุกไบต์ ◂
  const t18 = src.some((l) => treatmentOf((l as { vatTreatment?: unknown }).vatTreatment) !== "STANDARD");
  const onBehalfAcct = t18 && src.some((l) => treatmentOf((l as { vatTreatment?: unknown }).vatTreatment) === "ON_BEHALF") ? await resolveMapping(ctx, "COLLECTED_ON_BEHALF") : null;
  const docLines: ExternalSaleDocLine[] = src.map((l) => {
    const tr = treatmentOf((l as { vatTreatment?: unknown }).vatTreatment);
    return {
      description: t18 && tr === "ON_BEHALF" ? `${l.name} (เก็บแทน — ไม่ใช่มูลค่าขาย)` : l.name,
      qty: l.qty,
      unitPrice: l.unitPriceSatang,
      discount: l.discountSatang ?? 0,
      vatRateBp: l.vatRateBp ?? (t18 ? (tr === "ON_BEHALF" ? -1 : docRateOfTreatment(tr)) : null),
      productId: (l.accountProductId ? map.byProductId.get(l.accountProductId) : undefined) ?? (l.itemId ? map.byItemId.get(l.itemId) : undefined) ?? null,
      ...(t18 && tr === "ON_BEHALF" && onBehalfAcct ? { accountId: onBehalfAcct } : {}),
    };
  });
  const ymd = /^\d{4}-\d{2}-\d{2}$/.test(input.onAccount!.dueDate) ? input.onAccount!.dueDate : new Date(input.occurredAt.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
  const doc = await upsertPosCreditInvoiceDocument({
    tenantId: ctx.tenantId,
    systemId: ctx.systemId,
    refSystemId: input.sourceSystemId,
    refId: input.refId,
    occurredAt: input.occurredAt,
    dueDate: new Date(`${ymd}T00:00:00+07:00`),
    contactId,
    vatMode: vat.vatRegistered ? "INCLUDE" : "NONE",
    vatRegistered: vat.vatRegistered,
    vatRateBp: vat.vatRateBp,
    grandTotalSatang: input.grossSatang,
    note: input.receiptNo ? `ขายหน้าร้าน POS (วางบิล ${input.onAccount!.termDays} วัน) · ใบเสร็จ ${input.receiptNo}` : `ขายหน้าร้าน POS (วางบิล ${input.onAccount!.termDays} วัน)`,
    lines: docLines,
    ...(input.buyer ? { buyer: input.buyer } : {}),
    ...(vat.vatSatang !== undefined ? { vatSatang: vat.vatSatang } : {}), // ACC T1.8b ◂
  });
  if (!doc.ok) throw new Error(`บิล POS ${input.refId} (วางบิล): สร้างใบแจ้งหนี้ไม่สำเร็จ — ${doc.reason} · ลองใหม่อัตโนมัติ`); // ลูกหนี้ต้องมีเอกสาร ⇒ ล้ม = คิวลองใหม่ (upsert idempotent)
  return { docId: doc.docId };
}

/** POS P3.6 ▸ R4 Q6: สมุดที่ผูก POS นี้ + เทอมของผู้ติดต่อ (partyId · 0 = ไม่ตั้ง CD-3) + ค่าปริยายของสมุด — ไม่ผูก = { linked:false } */
export async function posCreditBook(input: { tenantId: string; sourceSystemId: string; partyId: string }): Promise<{ linked: false } | { linked: true; contactTermDays: number | null; defaultDueDays: number }> {
  const link = await findAccountLinkForPos(input.tenantId, input.sourceSystemId);
  if (!link) return { linked: false };
  const t = await posCreditTermsOfParty(input.tenantId, link.systemId, input.partyId);
  return { linked: true, ...t };
}

/**
 * POS P3.6 ▸ CD-9: ภาพหนี้ของบริษัทในสมุดที่ผูก POS (คำสั่งเดียว · อ่านด้วย client ของผู้เรียกได้ — createSale ถือล็อกวงเงินในธุรกรรม) ·
 *   open = เอกสารค้างของผู้ติดต่อที่ผูก partyId (หักใบลดหนี้ที่มีผล) · docRefIds = บิลใน saleRefIds ที่มีเอกสารแล้ว · ไม่ผูก = null
 */
export async function posCreditExposureParts(
  input: { tenantId: string; sourceSystemId: string; partyId: string; saleRefIds: readonly string[] },
  db?: Prisma.TransactionClient,
): Promise<{ open: { docId: string; refType: string | null; refId: string | null; outstandingSatang: number }[]; docRefIds: string[] } | null> {
  const link = await findAccountLinkForPos(input.tenantId, input.sourceSystemId);
  if (!link) return null;
  return posCreditOpenDocs(link.systemId, input.partyId, input.saleRefIds, db);
}

/** POS P3.6 ▸ R8: ล็อกใบแจ้งหนี้ของบิลวางบิลใน tx ของ voidSale แล้วตอบว่ามีรับชำระที่ยังมีผลไหม (มี = CREDIT_INVOICE_PAID) · ไม่ผูก/ไม่มีใบ = false */
export async function posCreditInvoicePaid(tx: Prisma.TransactionClient, input: { tenantId: string; sourceSystemId: string; refId: string }): Promise<boolean> {
  const link = await findAccountLinkForPos(input.tenantId, input.sourceSystemId);
  if (!link) return false;
  return posCreditInvoicePaidInTx(tx, input.tenantId, link.systemId, input.refId);
}

/** POS P3.6 fix2 H2: ที่ว่างให้คืนแบบวางบิลของบิล (ล็อกใบแจ้งหนี้ใน tx ของผู้เรียก) — null = ไม่ผูก/ยังไม่มีใบแจ้งหนี้ */
export async function posCreditRefundRoom(tx: Prisma.TransactionClient, input: { tenantId: string; sourceSystemId: string; refId: string; refundRefIds: readonly string[] }): Promise<{ remainingSatang: number; docRefundIds: string[] } | null> {
  const link = await findAccountLinkForPos(input.tenantId, input.sourceSystemId);
  if (!link) return null;
  return posCreditRefundRoomInTx(tx, input.tenantId, link.systemId, input.refId, input.refundRefIds);
}

/** POS P3.6 fix2 H3: ใบแจ้งหนี้ของบิลวางบิลในสมุดที่ผูก POS + สถานะ (null = ไม่ผูก/ไม่มีใบ) — void ใช้ตรวจว่ายกเลิกใบได้จริง */
export async function posCreditInvoiceState(input: { tenantId: string; sourceSystemId: string; refId: string }): Promise<{ docId: string; status: string } | null> {
  const link = await findAccountLinkForPos(input.tenantId, input.sourceSystemId);
  if (!link) return null;
  const d = await posCreditInvoiceStateOf(link.systemId, input.refId);
  return d ? { docId: d.id, status: d.status } : null;
}

/** POS P3.6 ▸ R9: อายุหนี้ของบริษัท (partyIds) ในสมุดที่ผูก POS — รายงาน "credit" ของ POS (อ่านอย่างเดียว · สูตรเดียวกับ agingReport) · ไม่ผูก = null */
export async function posCreditAging(input: { tenantId: string; sourceSystemId: string; partyIds: readonly string[]; asOf?: Date }): Promise<Map<string, { outstandingSatang: number; overdueSatang: number; oldestDueDate: string | null; contactName: string | null }> | null> {
  const link = await findAccountLinkForPos(input.tenantId, input.sourceSystemId);
  if (!link) return null;
  return posCreditAgingByParty(link.systemId, input.partyIds, input.asOf ?? new Date());
}
// ◂ POS P3.6

// ═══════════════════════════════════════════════════════════════
// SVC D.2 ▸ facade บัญชีสำหรับหอพัก (ใบสั่ง svc-brief-d.2 §3 · ชื่อ/ชนิดผูกกับข้อสอบ qc-svc-d.2)
//   · หน่วยหอ (BusinessUnit DORM) ผูกสมุดด้วย AccountSystemLink { linkedKind BUSINESS · linkedId unitId · enabled } — ไม่มี/ปิด/ข้ามร้าน ⇒ NOT_LINKED
//   · ปฏิเสธ = { ok:false, code, reason ไทย } เสมอ (ไม่ throw) · เงินสตางค์จำนวนเต็ม · วันที่ของหอ = "YYYY-MM-DD" วันไทย
//   · ตรรกะเงิน/ธุรกรรม/ล็อกอยู่ที่ service.ts + gl.ts บล็อก "SVC D.2" (ไฟล์นี้ห้ามแตะ prisma — F5) · ที่นี่ = ตรวจอินพุต + เลือกสมุด + แปลงผล
//   · โมดูลอื่นไม่รู้เลขบัญชี — เงินเกินบิล = 2110 · เงินประกัน = บัญชีหนี้สิน TENANT_SECURITY_DEPOSIT (lazy · ⚠️ J4 รอผู้ตรวจบัญชี)
// ═══════════════════════════════════════════════════════════════
import {
  dormUpsertDocument,
  dormSourceInvoice,
  dormRecordPayment,
  dormPostSecurityDeposit,
  dormSecurityDepositHeld,
  dormSettleSecurityDeposit,
  dormReverseSettlement,
  findAccountLinksFor,
} from "./service";

export type DormTaxKind = "EXEMPT" | "VAT7" | "NONE";
export type ExternalDocLine = { description: string; qty: number; unitPriceSatang: number; taxKind: DormTaxKind; meta?: Record<string, string | number> };
export type DormVat = { registered: boolean; pricesIncludeVat: boolean };
type DormFail = { ok: false; code: string; reason: string };
type DormChannel = "CASH" | "TRANSFER" | "PROMPTPAY";

/** ชนิดอินพุตทางเดิมของ CRM (สำเนาของ overload แรก — ใช้เป็นชนิดของตัว implementation เท่านั้น) */
type CrmExternalInvoiceInput = {
  tenantId: string;
  sourceSystemId: string;
  sourceKind: "CRM";
  refType: string;
  refId: string;
  title: string;
  valueSatang: number;
  customer: { name: string; phone?: string | null; email?: string | null; taxId?: string | null; branchCode?: string | null };
  partyId?: string | null;
  sourceContactId?: string | null;
  lines?: LineInput[];
  discountAmount?: number | null;
  note?: string | null;
  createdById?: string | null;
};
export type DormExternalInvoiceInput = {
  tenantId: string; sourceKind: "DORM"; unitId: string; refType: string; refId: string;
  customer: { name: string; phone?: string | null; email?: string | null; taxId?: string | null; branchCode?: string | null };
  partyId?: string | null; lines: ExternalDocLine[]; vat: DormVat;
  issueDate?: string; dueDate?: string | null; draft?: boolean; note?: string | null; createdById?: string | null;
};
export type DormExternalInvoiceResult = { ok: true; docId: string; created: boolean; docNo: string | null; status: string; subTotalSatang: number; vatSatang: number; totalSatang: number };
export type DormExternalNoteInput = {
  tenantId: string; unitId: string; sourceDocId: string; refType: string; refId: string; reason: string;
  lines: ExternalDocLine[]; vat: DormVat; issueDate?: string; createdById?: string | null;
  /** SVC D.3 ▸ หมายเหตุบนเอกสาร (เช่น อ้างอิงใบกำกับภาษีเลขที่ … ลงวันที่ …) — ไม่ส่ง = ไม่มีหมายเหตุ (เดิม) ◂ */
  note?: string | null;
};
export type DormExternalNoteResult = { ok: true; docId: string; created: boolean; docNo: string | null; subTotalSatang: number; vatSatang: number; totalSatang: number };

const dormFail = (code: string, reason: string): DormFail => ({ ok: false, code, reason });
const DORM_MAX_LINES = 200;
const DORM_TAX_KINDS: readonly DormTaxKind[] = ["EXEMPT", "VAT7", "NONE"];
const DORM_CHANNELS: readonly DormChannel[] = ["CASH", "TRANSFER", "PROMPTPAY"];
const DORM_NOT_LINKED = "หอนี้ยังไม่ได้เชื่อมระบบบัญชี — เชื่อมสมุดบัญชีให้หอก่อน แล้วลองใหม่";
const nonEmpty = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const DORM_KEY_MAX = 200;

/**
 * สมุดบัญชีที่ผูกหน่วยหอนี้ (ผูกด้วย tenantId ⇒ หน่วยของร้านอื่น = ไม่พบ) — F4: ผูกหลายสมุดพร้อมกัน ⇒ AMBIGUOUS_LINK (ไม่สุ่มเลือก)
 */
async function dormBook(tenantId: string, unitId: string): Promise<{ systemId: string } | DormFail> {
  if (!nonEmpty(tenantId) || !nonEmpty(unitId)) return dormFail("NOT_LINKED", DORM_NOT_LINKED);
  const ids = await findAccountLinksFor(tenantId, "BUSINESS", unitId);
  if (ids.length === 0) return dormFail("NOT_LINKED", DORM_NOT_LINKED);
  if (ids.length > 1)
    return dormFail("AMBIGUOUS_LINK", `หอนี้ผูกสมุดบัญชีไว้ ${ids.length} เล่มพร้อมกัน — ระบบไม่เดาว่าจะลงเล่มไหน ให้ตัดการเชื่อมเล่มที่ไม่ใช้ก่อน`);
  return { systemId: ids[0] };
}

/** "YYYY-MM-DD" (วันไทย) → เที่ยงวันเวลาไทย · ผิดรูป/วันไม่มีจริง = null */
function dormYmd(v: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T12:00:00+07:00`);
  if (Number.isNaN(d.getTime())) return null;
  const back = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  return back === v ? d : null;
}

/** ตรวจบรรทัดของหอ (§3.1) — คืนข้อความไทย หรือ null */
function dormLinesProblem(lines: unknown): string | null {
  if (!Array.isArray(lines) || lines.length === 0) return "ต้องมีรายการอย่างน้อย 1 รายการ";
  if (lines.length > DORM_MAX_LINES) return `รายการมากเกินไป (สูงสุด ${DORM_MAX_LINES} รายการต่อใบ · ได้รับ ${lines.length}) — แยกออกเป็นหลายใบ`;
  let sum = 0;
  for (const [i, raw] of (lines as unknown[]).entries()) {
    const at = `รายการที่ ${i + 1}`;
    if (!raw || typeof raw !== "object") return `${at}: รูปแบบรายการไม่ถูกต้อง`;
    const l = raw as Partial<ExternalDocLine>;
    if (!nonEmpty(l.description)) return `${at}: ต้องมีคำอธิบายรายการ`;
    if (typeof l.qty !== "number" || !Number.isInteger(l.qty) || l.qty < 1) return `${at}: จำนวนต้องเป็นจำนวนเต็มตั้งแต่ 1 ขึ้นไป`;
    if (!isSatang(l.unitPriceSatang) || (l.unitPriceSatang as number) < 0) return `${at}: ราคาต่อหน่วยต้องเป็นจำนวนเต็มสตางค์ตั้งแต่ 0 ขึ้นไป`;
    const amount = l.qty * (l.unitPriceSatang as number);
    if (amount > MAX_SATANG) return `${at}: ยอดของรายการสูงเกินกว่าที่ระบบเก็บได้ (สูงสุด ฿${baht(MAX_SATANG)})`;
    if (!l.taxKind || !DORM_TAX_KINDS.includes(l.taxKind)) return `${at}: ชนิดภาษีต้องเป็น EXEMPT (ยกเว้น) · VAT7 (ภาษี 7%) หรือ NONE (ไม่มีภาษี)`;
    sum += amount;
  }
  if (sum > MAX_SATANG) return `ยอดรวมรายการสูงเกินกว่าที่ระบบเก็บได้ (สูงสุด ฿${baht(MAX_SATANG)}) — แยกออกเป็นหลายใบ`;
  return null;
}

/**
 * บรรทัดหอ → บรรทัดเอกสาร: VAT7 = อัตรามาตรฐานจากตารางค่ากฎหมายของสมุด ณ วันออกเอกสาร (ACC T0.2 · เดิมฝัง 700)
 *   · EXEMPT / NONE = −1 (ไม่ใช่ 0 = อัตรา 0% ส่งออก · ⚠️ J4)
 */
const dormDocLines = async (ctx: { tenantId: string; systemId: string }, lines: ExternalDocLine[], issueDate: Date): Promise<LineInput[]> => {
  const std = await vatRateBpAt(ctx, issueDate);
  return lines.map((l) => ({ description: l.description.trim(), qty: l.qty, unitPrice: l.unitPriceSatang, vatRateBp: l.taxKind === "VAT7" ? std : -1 }));
};

const dormVatOk = (v: unknown): v is DormVat =>
  !!v && typeof v === "object" && typeof (v as DormVat).registered === "boolean" && typeof (v as DormVat).pricesIncludeVat === "boolean";
const dormVatMode = (v: DormVat): "INCLUDE" | "EXCLUDE" | "NONE" => (v.registered ? (v.pricesIncludeVat ? "INCLUDE" : "EXCLUDE") : "NONE");

/** ค่าตั้ง VAT ของหอต้องตรงสมุด (ทั้งสองทิศ) — ไม่ตรง = ปฏิเสธ ไม่เดา (ใบสั่ง D.2 §3.1 · §5 ข้อ 5) */
async function dormVatMismatch(systemId: string, vat: DormVat): Promise<DormFail | null> {
  const cfg = await vatConfigOf(systemId);
  if (cfg.vatRegistered === vat.registered) return null;
  return dormFail(
    "VAT_SETTING_MISMATCH",
    vat.registered
      ? "หอตั้งว่าจดทะเบียน VAT แต่สมุดบัญชีที่ผูกไว้ยังไม่จด VAT — แก้ค่าตั้งให้ตรงกันก่อน ยอดใบแจ้งหนี้จะได้ตรงกับบิล"
      : "หอตั้งว่าไม่จดทะเบียน VAT แต่สมุดบัญชีที่ผูกไว้จด VAT แล้ว — แก้ค่าตั้งให้ตรงกันก่อน ยอดใบแจ้งหนี้จะได้ตรงกับบิล",
  );
}

async function createDormExternalInvoice(input: DormExternalInvoiceInput): Promise<DormExternalInvoiceResult | DormFail> {
  try {
    if (!nonEmpty(input.tenantId) || !nonEmpty(input.unitId) || !nonEmpty(input.refType) || !nonEmpty(input.refId))
      return dormFail("INVALID_INPUT", "ข้อมูลอ้างอิงของบิลไม่ครบ (ร้าน · หอ · ชนิด/เลขอ้างอิง)");
    if (!input.customer || !nonEmpty(input.customer.name)) return dormFail("INVALID_INPUT", "ต้องมีชื่อผู้เช่าสำหรับออกใบแจ้งหนี้");
    if (!dormVatOk(input.vat)) return dormFail("INVALID_INPUT", "ค่าตั้ง VAT ของหอไม่ครบ (จดทะเบียนหรือไม่ · ราคารวม VAT หรือไม่)");
    const lp = dormLinesProblem(input.lines);
    if (lp) return dormFail("INVALID_LINE", lp);
    const issueDate = input.issueDate === undefined ? new Date() : dormYmd(input.issueDate);
    if (!issueDate) return dormFail("INVALID_INPUT", "วันที่ออกเอกสารต้องเป็นรูปแบบ ปปปป-ดด-วว");
    const dueDate = input.dueDate === undefined || input.dueDate === null ? null : dormYmd(input.dueDate);
    if (input.dueDate !== undefined && input.dueDate !== null && !dueDate) return dormFail("INVALID_INPUT", "วันครบกำหนดต้องเป็นรูปแบบ ปปปป-ดด-วว");
    const book = await dormBook(input.tenantId, input.unitId);
    if ("ok" in book) return book;
    const systemId = book.systemId;
    const mm = await dormVatMismatch(systemId, input.vat);
    if (mm) return mm;
    const ctx = { tenantId: input.tenantId, systemId };
    const r = await dormUpsertDocument({
      tenantId: input.tenantId, systemId, unitId: input.unitId, docType: "INVOICE", refType: input.refType, refId: input.refId,
      lines: await dormDocLines(ctx, input.lines, issueDate), vatMode: dormVatMode(input.vat), issueDate, dueDate, draft: input.draft === true,
      note: input.note ?? null, adjustReason: null, sourceDocId: null, createdById: input.createdById ?? null,
      resolveContactId: async () => (await findOrCreateCustomerContact(ctx, { ...input.customer, partyId: input.partyId ?? null })).id,
    });
    if (!r.ok) return r;
    return { ok: true, docId: r.docId, created: r.created, docNo: r.docNo, status: r.status, subTotalSatang: r.subTotal, vatSatang: r.vatAmount, totalSatang: r.grandTotal };
  } catch (e) {
    return dormFail("ACCOUNT_REJECTED", safeReason(e, "ออกใบแจ้งหนี้ของหอพักไม่สำเร็จ — ลองใหม่อีกครั้ง"));
  }
}

async function createDormNote(docType: "CREDIT_NOTE" | "DEBIT_NOTE", input: DormExternalNoteInput): Promise<DormExternalNoteResult | DormFail> {
  try {
    if (!nonEmpty(input.tenantId) || !nonEmpty(input.unitId) || !nonEmpty(input.sourceDocId) || !nonEmpty(input.refType) || !nonEmpty(input.refId))
      return dormFail("INVALID_INPUT", "ข้อมูลอ้างอิงไม่ครบ (ร้าน · หอ · ใบแจ้งหนี้ต้นทาง · ชนิด/เลขอ้างอิง)");
    if (!nonEmpty(input.reason)) return dormFail("INVALID_INPUT", "ต้องระบุเหตุผลการออกเอกสาร (ตามประกาศสรรพากร)");
    if (!dormVatOk(input.vat)) return dormFail("INVALID_INPUT", "ค่าตั้ง VAT ของหอไม่ครบ (จดทะเบียนหรือไม่ · ราคารวม VAT หรือไม่)");
    const lp = dormLinesProblem(input.lines);
    if (lp) return dormFail("INVALID_LINE", lp);
    const issueDate = input.issueDate === undefined ? new Date() : dormYmd(input.issueDate);
    if (!issueDate) return dormFail("INVALID_INPUT", "วันที่ออกเอกสารต้องเป็นรูปแบบ ปปปป-ดด-วว");
    const book = await dormBook(input.tenantId, input.unitId);
    if ("ok" in book) return book;
    const systemId = book.systemId;
    const src = await dormSourceInvoice(input.tenantId, systemId, input.unitId, input.sourceDocId);
    if (!src) return dormFail("NOT_FOUND", "ไม่พบใบแจ้งหนี้ต้นทางในบัญชีของหอนี้");
    // F6 ▸ ต้นทางร่าง/ยกเลิก ⇒ NOT_PAYABLE (ตรวจซ้ำใต้ล็อกใน dormUpsertDocument)
    if (!src.live) return dormFail("NOT_PAYABLE", "ใบแจ้งหนี้ต้นทางยังเป็นร่างหรือถูกยกเลิกแล้ว — ออกใบลด/เพิ่มหนี้ไม่ได้");
    const mm = await dormVatMismatch(systemId, input.vat);
    if (mm) return mm;
    const r = await dormUpsertDocument({
      tenantId: input.tenantId, systemId, unitId: input.unitId, docType, refType: input.refType, refId: input.refId,
      lines: await dormDocLines({ tenantId: input.tenantId, systemId }, input.lines, issueDate), vatMode: dormVatMode(input.vat), issueDate, dueDate: null, draft: false,
      note: typeof input.note === "string" && input.note.trim() ? input.note.trim().slice(0, 500) : null, // SVC D.3 ▸ ◂
      adjustReason: input.reason.trim(), sourceDocId: src.id, createdById: input.createdById ?? null,
      resolveContactId: async () => src.contactId,
    });
    if (!r.ok) return r;
    return { ok: true, docId: r.docId, created: r.created, docNo: r.docNo, subTotalSatang: r.subTotal, vatSatang: r.vatAmount, totalSatang: r.grandTotal };
  } catch (e) {
    return dormFail("ACCOUNT_REJECTED", safeReason(e, "ออกเอกสารปรับยอดของหอพักไม่สำเร็จ — ลองใหม่อีกครั้ง"));
  }
}

/** ใบลดหนี้ของใบแจ้งหนี้หอ (ห่อ createDocument CREDIT_NOTE + issueDocument เดิม) — เกินคงค้าง ⇒ EXCEEDS_REMAINING */
export async function createExternalCreditNote(input: DormExternalNoteInput): Promise<DormExternalNoteResult | DormFail> {
  return createDormNote("CREDIT_NOTE", input);
}
/** ใบเพิ่มหนี้ของใบแจ้งหนี้หอ (ห่อ createDocument DEBIT_NOTE + issueDocument เดิม) */
export async function createExternalDebitNote(input: DormExternalNoteInput): Promise<DormExternalNoteResult | DormFail> {
  return createDormNote("DEBIT_NOTE", input);
}

type DormMoneyCommon = { paidAt?: Date; channel?: DormChannel; financeAccountId?: string | null };
function dormMoneyProblem(i: DormMoneyCommon): string | null {
  if (i.channel !== undefined && !DORM_CHANNELS.includes(i.channel)) return "ช่องทางรับเงินต้องเป็น เงินสด · โอน · พร้อมเพย์";
  if (i.paidAt !== undefined && (!(i.paidAt instanceof Date) || Number.isNaN(i.paidAt.getTime()))) return "วันเวลารับเงินไม่ถูกต้อง";
  if (i.financeAccountId !== undefined && i.financeAccountId !== null && typeof i.financeAccountId !== "string") return "บัญชีเงินไม่ถูกต้อง";
  return null;
}
const dormAmountOk = (n: unknown): n is number => isSatang(n) && (n as number) > 0 && (n as number) <= MAX_SATANG;
const dormKeyOk = (k: unknown): k is string => nonEmpty(k) && k.length <= DORM_KEY_MAX;

/**
 * รับชำระใบแจ้งหนี้ของหอ (ห่อ recordPayment เดิม · R0.6 carry) — applied = min(ยอด, คงค้าง) · ส่วนเกิน = Cr 2110 รายการเดียว (ไม่ปฏิเสธเพราะจ่ายเกิน)
 *   idempotent ต่อ `idempotencyKey` ภายในร้าน (consumer สลิปส่ง `slip:<slipId>`) · พร้อมกันคีย์เดียว = เงินลงครั้งเดียว
 */
export async function recordExternalPayment(input: {
  tenantId: string; unitId: string; docId: string; amountSatang: number; idempotencyKey: string;
  paidAt?: Date; channel?: DormChannel; financeAccountId?: string | null; slipId?: string | null; note?: string | null; createdById?: string | null;
}): Promise<{ ok: true; duplicate: boolean; paymentId: string | null; appliedSatang: number; excessSatang: number; status: string; outstandingSatang: number } | DormFail> {
  try {
    if (!dormAmountOk(input.amountSatang)) return dormFail("INVALID_AMOUNT", "ยอดเงินต้องเป็นจำนวนเต็มสตางค์ที่มากกว่า 0");
    if (!dormKeyOk(input.idempotencyKey)) return dormFail("INVALID_INPUT", "ต้องมีคีย์กันซ้ำของการรับเงิน (ไม่เกิน 200 ตัวอักษร)");
    if (!nonEmpty(input.docId)) return dormFail("INVALID_INPUT", "ต้องระบุใบแจ้งหนี้ที่รับชำระ");
    const mp = dormMoneyProblem(input);
    if (mp) return dormFail("INVALID_INPUT", mp);
    const book = await dormBook(input.tenantId, input.unitId);
    if ("ok" in book) return book;
    const systemId = book.systemId;
    const note = input.note ?? (input.slipId ? `สลิปโอนเงิน ${input.slipId}` : null);
    return await dormRecordPayment({
      tenantId: input.tenantId, systemId, unitId: input.unitId, docId: input.docId, amountSatang: input.amountSatang, key: input.idempotencyKey.trim(),
      paidAt: input.paidAt ?? new Date(), channel: input.channel ?? "TRANSFER", financeAccountId: input.financeAccountId ?? null,
      note, createdById: input.createdById ?? null,
    });
  } catch (e) {
    return dormFail("ACCOUNT_REJECTED", safeReason(e, "บันทึกรับชำระของหอพักไม่สำเร็จ — ลองใหม่อีกครั้ง"));
  }
}

/** รับเงินประกันผู้เช่า = JV เดียว Dr เงิน / Cr บัญชีเงินประกัน (หนี้สิน · lazy) · หลายครั้งต่อสัญญาได้ · idempotent ต่อคีย์ */
export async function postSecurityDeposit(input: {
  tenantId: string; unitId: string; leaseId: string; amountSatang: number; idempotencyKey: string;
  paidAt?: Date; channel?: DormChannel; financeAccountId?: string | null; partyId?: string | null; note?: string | null; createdById?: string | null;
}): Promise<{ ok: true; duplicate: boolean; entryId: string; entryNo: string; heldSatang: number } | DormFail> {
  try {
    if (!dormAmountOk(input.amountSatang)) return dormFail("INVALID_AMOUNT", "ยอดเงินประกันต้องเป็นจำนวนเต็มสตางค์ที่มากกว่า 0");
    if (!dormKeyOk(input.idempotencyKey)) return dormFail("INVALID_INPUT", "ต้องมีคีย์กันซ้ำของการรับเงินประกัน (ไม่เกิน 200 ตัวอักษร)");
    if (!nonEmpty(input.leaseId)) return dormFail("INVALID_INPUT", "ต้องระบุสัญญาเช่า");
    // F3 ▸ เงินประกันผูกกับผู้เช่า (Party) — ใช้ตรวจตอนปิดว่าหักได้เฉพาะใบของผู้เช่าคนนี้
    if (!nonEmpty(input.partyId)) return dormFail("INVALID_INPUT", "ต้องระบุผู้เช่าของสัญญา (partyId) — เงินประกันต้องผูกกับผู้เช่า");
    const mp = dormMoneyProblem(input);
    if (mp) return dormFail("INVALID_INPUT", mp);
    const book = await dormBook(input.tenantId, input.unitId);
    if ("ok" in book) return book;
    const systemId = book.systemId;
    return await dormPostSecurityDeposit({
      tenantId: input.tenantId, systemId, unitId: input.unitId, leaseId: input.leaseId, amountSatang: input.amountSatang, key: input.idempotencyKey.trim(),
      paidAt: input.paidAt ?? new Date(), channel: input.channel ?? "TRANSFER", financeAccountId: input.financeAccountId ?? null,
      partyId: input.partyId.trim(), note: input.note ?? null,
    });
  } catch (e) {
    return dormFail("ACCOUNT_REJECTED", safeReason(e, "บันทึกรับเงินประกันไม่สำเร็จ — ลองใหม่อีกครั้ง"));
  }
}

/**
 * ยอดเงินประกันที่ถือของสัญญา — คิดจาก GL ของ **ทุกสมุดของร้าน** (F4: ย้าย/ตัดลิงก์แล้วยอดไม่หาย) ต่อ (หน่วย · สัญญา) · ข้ามหน่วย/ข้ามร้าน = 0
 *   F8: ฐานข้อมูลล้ม = โยน error (ไม่กลืนเป็น 0 — 0 ต้องแปลว่า "ไม่มีประกันจริง" เท่านั้น)
 */
export async function securityDepositHeld(input: { tenantId: string; unitId: string; leaseId: string }): Promise<number> {
  if (!nonEmpty(input?.tenantId) || !nonEmpty(input?.unitId) || !nonEmpty(input?.leaseId)) return 0;
  return dormSecurityDepositHeld(input.tenantId, input.unitId, input.leaseId);
}

/**
 * ปิดเงินประกัน = JV เดียว (หัก + คืน รายการเดียว · DH มติข้อ 8): Dr ประกัน = ยอดถือ / Cr 1100 = หัก / Cr เงิน = คืน
 *   ไล่ `applyToDocIds` ตามลำดับ · docId ใดไม่ใช่ของหน่วยนี้ ⇒ NOT_FOUND ทั้งคำขอ · ยอดถือ 0 ⇒ NO_DEPOSIT_HELD · facade ไม่ตรวจกฎหมาย (ใบย้ายออกทำก่อน)
 */
export async function settleSecurityDeposit(input: {
  tenantId: string; unitId: string; leaseId: string; idempotencyKey: string; date?: Date;
  applyToDocIds: string[]; refund?: { channel?: DormChannel; financeAccountId?: string | null }; note?: string | null; createdById?: string | null;
}): Promise<{ ok: true; duplicate: boolean; entryId: string; heldSatang: number; appliedSatang: number; refundSatang: number; tenantOwesSatang: number; applied: { docId: string; amountSatang: number }[] } | DormFail> {
  try {
    if (!dormKeyOk(input.idempotencyKey)) return dormFail("INVALID_INPUT", "ต้องมีคีย์กันซ้ำของการปิดเงินประกัน (ไม่เกิน 200 ตัวอักษร)");
    if (!nonEmpty(input.leaseId)) return dormFail("INVALID_INPUT", "ต้องระบุสัญญาเช่า");
    if (!Array.isArray(input.applyToDocIds) || input.applyToDocIds.some((id) => !nonEmpty(id)) || input.applyToDocIds.length > DORM_MAX_LINES)
      return dormFail("INVALID_INPUT", "รายการใบแจ้งหนี้ที่จะหักไม่ถูกต้อง");
    const mp = dormMoneyProblem({ paidAt: input.date, channel: input.refund?.channel, financeAccountId: input.refund?.financeAccountId });
    if (mp) return dormFail("INVALID_INPUT", mp);
    const book = await dormBook(input.tenantId, input.unitId);
    if ("ok" in book) return book;
    const systemId = book.systemId;
    return await dormSettleSecurityDeposit({
      tenantId: input.tenantId, systemId, unitId: input.unitId, leaseId: input.leaseId, key: input.idempotencyKey.trim(), date: input.date ?? new Date(),
      docIds: [...new Set(input.applyToDocIds)], channel: input.refund?.channel ?? "TRANSFER", financeAccountId: input.refund?.financeAccountId ?? null,
      note: input.note ?? null, createdById: input.createdById ?? null,
    });
  } catch (e) {
    return dormFail("ACCOUNT_REJECTED", safeReason(e, "ปิดเงินประกันไม่สำเร็จ — ลองใหม่อีกครั้ง"));
  }
}

/**
 * F2 ▸ ถอยการปิดเงินประกัน 1 ครั้ง (ระบุด้วย settlementEntryId หรือคีย์ที่ใช้ปิด) — ทางเดียวที่ถูกต้องในการแก้การปิดที่ผิด
 *   ธุรกรรมเดียว: ยกเลิกแถวหักประกัน (DEPOSIT_APPLY) ที่ชี้ JV ปิด (สถานะใบกลับ · ใบกำกับอัตโนมัติถูกยกเลิก) + กลับรายการ JV ปิด
 *   ⇒ ยอดถือกลับเท่าก่อนปิด แล้วปิดใหม่ด้วยคีย์ใหม่ได้ · ถอยซ้ำ ⇒ ผลเดิม duplicate:true · ไม่พบ ⇒ NOT_FOUND
 */
export async function reverseSecurityDepositSettlement(input: {
  tenantId: string; unitId: string; leaseId: string; settlementEntryId?: string | null; idempotencyKey?: string | null;
  reason: string; createdById?: string | null;
}): Promise<{ ok: true; duplicate: boolean; settlementEntryId: string; reversalEntryId: string; voidedPayments: number; heldSatang: number } | DormFail> {
  try {
    if (!nonEmpty(input.leaseId)) return dormFail("INVALID_INPUT", "ต้องระบุสัญญาเช่า");
    if (!nonEmpty(input.settlementEntryId) && !dormKeyOk(input.idempotencyKey))
      return dormFail("INVALID_INPUT", "ต้องระบุรายการปิดเงินประกันที่จะถอย (เลขใบสำคัญหรือคีย์ที่ใช้ปิด)");
    if (!nonEmpty(input.reason) || input.reason.trim().length < 3) return dormFail("INVALID_INPUT", "กรุณาระบุเหตุผลในการถอยการปิดเงินประกัน");
    const book = await dormBook(input.tenantId, input.unitId);
    if ("ok" in book) return book;
    return await dormReverseSettlement({
      tenantId: input.tenantId, systemId: book.systemId, unitId: input.unitId, leaseId: input.leaseId,
      entryId: nonEmpty(input.settlementEntryId) ? input.settlementEntryId : null,
      key: nonEmpty(input.settlementEntryId) ? null : (input.idempotencyKey ?? "").trim(), reason: input.reason,
    });
  } catch (e) {
    return dormFail("ACCOUNT_REJECTED", safeReason(e, "ถอยการปิดเงินประกันไม่สำเร็จ — ลองใหม่อีกครั้ง"));
  }
}
// ◂ SVC D.2

// ═══════════════════════════════════════════════════════════════
// SVC D.5 ▸ ใบรับเงินประกันของสัญญา (อ่านอย่างเดียว · additive · ใบสั่ง svc-brief-d.5 §3.9)
//   JV รับประกัน (refType DormSecurityDeposit · refId <unitId>:<leaseId> · คีย์ JV `…#RECEIVE:<คีย์>`) ที่ยังมีผล
//   (POSTED · ไม่ใช่ตัวกลับรายการ) · **ทุกสมุดของร้าน** (แบบเดียวกับยอดถือ F4) · เรียงเวลา · ข้ามหน่วย/ข้ามร้าน = []
//   ยอด = Σ เครดิตของ JV (JV รับ = Dr เงิน / Cr ประกัน ยอดเดียว) · tenantDb ต่อเล่ม (AccountJournalEntry = sys scope · ไม่แตะ prisma ดิบ · ไม่มี raw SQL)
// ═══════════════════════════════════════════════════════════════
import { bkkYmd as d5BkkYmd } from "@/lib/core/quiet-hours";

export async function securityDepositReceipts(input: { tenantId: string; unitId: string; leaseId: string }): Promise<
  { entryId: string; entryNo: string; amountSatang: number; date: string; kind: "RECEIVE" }[]
> {
  if (!nonEmpty(input?.tenantId) || !nonEmpty(input?.unitId) || !nonEmpty(input?.leaseId)) return [];
  const { tenantId, unitId, leaseId } = input;
  const refId = `${unitId}:${leaseId}`;
  const recvPrefix = `DormSecurityDeposit#${refId}#RECEIVE:`;
  const books = await crmTenantDb({ tenantId }).appSystem.findMany({ where: { tenantId, type: "ACCOUNT" }, select: { id: true }, orderBy: { createdAt: "asc" } });
  const rows: { entryId: string; entryNo: string; amountSatang: number; at: Date; createdAt: Date }[] = [];
  for (const b of books) {
    const es = await crmTenantDb({ tenantId, systemId: b.id }).accountJournalEntry.findMany({
      where: { tenantId, systemId: b.id, refType: "DormSecurityDeposit", refId, status: "POSTED", reversalOfId: null },
      select: { id: true, docNo: true, date: true, createdAt: true, idempotencyKey: true, lines: { select: { credit: true } } },
      orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    });
    // ชนิดรายการดูจากคีย์ JV ตรงตัว (รับ = `#RECEIVE:` · ปิด = `#SETTLE:` ไม่ใช่ใบรับ) — กรองในโค้ด (ไม่ส่งคำค้นแบบ prefix ลงฐาน)
    for (const e of es.filter((x) => (x.idempotencyKey ?? "").startsWith(recvPrefix))) rows.push({ entryId: e.id, entryNo: e.docNo, amountSatang: e.lines.reduce((s, l) => s + l.credit, 0), at: e.date, createdAt: e.createdAt });
  }
  rows.sort((a, b) => a.at.getTime() - b.at.getTime() || a.createdAt.getTime() - b.createdAt.getTime() || (a.entryId < b.entryId ? -1 : 1));
  return rows.map((r) => ({ entryId: r.entryId, entryNo: r.entryNo, amountSatang: r.amountSatang, date: d5BkkYmd(r.at), kind: "RECEIVE" as const }));
}

// ── SVC D.5 (ชุดแก้ K1) ▸ รุ่นในธุรกรรมของผู้เรียก — โมดูลหอในโพรเซสเท่านั้น (ไม่เปิดทาง REST) ──
//   runDormMoneyTx = เปิดธุรกรรมเงินหอ (connection เดียว · maxWait 20 วิ · timeout 30 วิ) · ใน fn ใช้ tx เดียวทั้งของผู้เรียกและของบัญชี
//   ลำดับล็อก: ผู้เรียกจับล็อกของตัวเอง (advisory ต่อสัญญา) ก่อน → postSecurityDepositInTx จับแถว Tenant → ลิงก์หน่วย → คีย์ → JV
//   ok:false ⇒ ผู้เรียกต้อง rollback ทั้ง tx (ไม่มีอะไรถูกเขียนก่อนปฏิเสธเชิงตรรกะ) · NEEDS_CONTACT ⇒ เรียก prepareSecurityDepositContact นอก tx แล้วลองใหม่
import {
  dormMoneyTx,
  dormEnsureTenantContact,
  dormPostSecurityDepositInTx,
  dormSecurityDepositHeldInTx,
} from "./service";

export async function runDormMoneyTx<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  return dormMoneyTx(fn);
}

export async function prepareSecurityDepositContact(input: { tenantId: string; unitId: string; partyId: string }): Promise<{ ok: true } | DormFail> {
  try {
    if (!nonEmpty(input?.tenantId) || !nonEmpty(input?.unitId)) return dormFail("NOT_LINKED", DORM_NOT_LINKED);
    if (!nonEmpty(input.partyId)) return dormFail("INVALID_INPUT", "ต้องระบุผู้เช่าของสัญญา (partyId) — เงินประกันต้องผูกกับผู้เช่า");
    const r = await dormEnsureTenantContact(input.tenantId, input.unitId, input.partyId.trim());
    return r.ok ? { ok: true } : r;
  } catch (e) {
    return dormFail("ACCOUNT_REJECTED", safeReason(e, "เตรียมผู้ติดต่อของผู้เช่าไม่สำเร็จ — ลองใหม่อีกครั้ง"));
  }
}

export async function postSecurityDepositInTx(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string; unitId: string; leaseId: string; amountSatang: number; idempotencyKey: string;
    paidAt?: Date; channel?: DormChannel; financeAccountId?: string | null; partyId?: string | null; note?: string | null; createdById?: string | null;
  },
): Promise<{ ok: true; duplicate: boolean; entryId: string; entryNo: string; heldSatang: number } | DormFail> {
  if (!nonEmpty(input?.tenantId) || !nonEmpty(input?.unitId)) return dormFail("NOT_LINKED", DORM_NOT_LINKED);
  if (!dormAmountOk(input.amountSatang)) return dormFail("INVALID_AMOUNT", "ยอดเงินประกันต้องเป็นจำนวนเต็มสตางค์ที่มากกว่า 0");
  if (!dormKeyOk(input.idempotencyKey)) return dormFail("INVALID_INPUT", "ต้องมีคีย์กันซ้ำของการรับเงินประกัน (ไม่เกิน 200 ตัวอักษร)");
  if (!nonEmpty(input.leaseId)) return dormFail("INVALID_INPUT", "ต้องระบุสัญญาเช่า");
  if (!nonEmpty(input.partyId)) return dormFail("INVALID_INPUT", "ต้องระบุผู้เช่าของสัญญา (partyId) — เงินประกันต้องผูกกับผู้เช่า");
  const mp = dormMoneyProblem(input);
  if (mp) return dormFail("INVALID_INPUT", mp);
  return dormPostSecurityDepositInTx(tx, {
    tenantId: input.tenantId, unitId: input.unitId, leaseId: input.leaseId, amountSatang: input.amountSatang, key: input.idempotencyKey.trim(),
    paidAt: input.paidAt ?? new Date(), channel: input.channel ?? "TRANSFER", financeAccountId: input.financeAccountId ?? null,
    partyId: input.partyId.trim(), note: input.note ?? null,
  });
}

export async function securityDepositHeldInTx(tx: Prisma.TransactionClient, input: { tenantId: string; unitId: string; leaseId: string }): Promise<number> {
  if (!nonEmpty(input?.tenantId) || !nonEmpty(input?.unitId) || !nonEmpty(input?.leaseId)) return 0;
  return dormSecurityDepositHeldInTx(tx, input.tenantId, input.unitId, input.leaseId);
}
// ◂ SVC D.5

// ── SVC D.12 ▸ (มติ R1 · เพิ่มอย่างเดียว) ปิดเงินประกันในธุรกรรมของผู้เรียก — ตรรกะเดียวกับ settleSecurityDeposit ทุกบรรทัด (ตัวในร่วม service.dormSettleBodyInTx) ──
//   ผู้เรียก = โมดูลหอ (dorm/moveout.ts) ใน runDormMoneyTx เท่านั้น · ลำดับล็อก: advisory ของหอ (สัญญาต้นสาย → ค่าปรับ) ก่อน → แถว Tenant → ลิงก์หน่วย → เอกสาร
//   ไม่เปิด connection ที่สอง (สมุด/ตั้งค่า/เอกสารอ่านผ่าน tx) · ok:false ⇒ ผู้เรียก rollback ทั้ง tx · ฐานล้ม ⇒ โยน
import { dormSettleSecurityDepositInTx as d12SettleInTx } from "./service";

export async function settleSecurityDepositInTx(
  tx: Prisma.TransactionClient,
  input: {
    tenantId: string; unitId: string; leaseId: string; idempotencyKey: string; date?: Date;
    applyToDocIds: string[]; refund?: { channel?: DormChannel; financeAccountId?: string | null }; note?: string | null; createdById?: string | null;
  },
): Promise<{ ok: true; duplicate: boolean; entryId: string; heldSatang: number; appliedSatang: number; refundSatang: number; tenantOwesSatang: number; applied: { docId: string; amountSatang: number }[] } | DormFail> {
  if (!nonEmpty(input?.tenantId) || !nonEmpty(input?.unitId)) return dormFail("NOT_LINKED", DORM_NOT_LINKED);
  if (!dormKeyOk(input.idempotencyKey)) return dormFail("INVALID_INPUT", "ต้องมีคีย์กันซ้ำของการปิดเงินประกัน (ไม่เกิน 200 ตัวอักษร)");
  if (!nonEmpty(input.leaseId)) return dormFail("INVALID_INPUT", "ต้องระบุสัญญาเช่า");
  if (!Array.isArray(input.applyToDocIds) || input.applyToDocIds.some((id) => !nonEmpty(id)) || input.applyToDocIds.length > DORM_MAX_LINES)
    return dormFail("INVALID_INPUT", "รายการใบแจ้งหนี้ที่จะหักไม่ถูกต้อง");
  const mp = dormMoneyProblem({ paidAt: input.date, channel: input.refund?.channel, financeAccountId: input.refund?.financeAccountId });
  if (mp) return dormFail("INVALID_INPUT", mp);
  return d12SettleInTx(tx, {
    tenantId: input.tenantId, unitId: input.unitId, leaseId: input.leaseId, key: input.idempotencyKey.trim(), date: input.date ?? new Date(),
    docIds: [...new Set(input.applyToDocIds)], channel: input.refund?.channel ?? "TRANSFER", financeAccountId: input.refund?.financeAccountId ?? null,
    note: input.note ?? null, createdById: input.createdById ?? null,
  });
}
// ◂ SVC D.12
// ── SVC D.4 ▸ กลับรายการรับเงินประกันของสัญญา (RULING-2 · additive · ใบสั่ง svc-brief-d.4 §3.8) — โมดูลหอในโพรเซสเท่านั้น ──
//   กลับรายการด้วยกลไก GL เดิม (ไม่ลบแถวใด) · JV รับ = REVERSED + JV กลับรายการ (reversalOfId) · ซ้ำ ⇒ duplicate:true ผลเดิม
//   ทางทั่วไป (สมุดรายวัน/REST) ยังปฏิเสธ JV หอเหมือนเดิม (F7) — ทางนี้ไม่ผ่าน reverseJournalEntry
import { dormReverseDepositReceipt, dormReverseDepositReceiptInTx } from "./service";

type ReverseReceiptInput = { tenantId: string; unitId: string; leaseId: string; receiptKey: string; reason: string; createdById?: string | null };
function reverseReceiptProblem(input: ReverseReceiptInput): DormFail | null {
  if (!nonEmpty(input?.tenantId) || !nonEmpty(input?.unitId) || !nonEmpty(input?.leaseId)) return dormFail("NOT_FOUND", "ไม่พบรายการรับเงินประกันนี้ของสัญญานี้");
  if (!dormKeyOk(input.receiptKey)) return dormFail("INVALID_INPUT", "ต้องระบุคีย์ที่ใช้รับเงินประกัน (ไม่เกิน 200 ตัวอักษร)");
  if (!nonEmpty(input.reason) || input.reason.trim().length < 3) return dormFail("INVALID_INPUT", "กรุณาระบุเหตุผลในการกลับรายการรับเงินประกัน");
  return null;
}

export async function reverseSecurityDepositReceiptInTx(
  tx: Prisma.TransactionClient,
  input: ReverseReceiptInput,
): Promise<{ ok: true; duplicate: boolean; receiptEntryId: string; reversalEntryId: string; heldSatang: number } | DormFail> {
  const bad = reverseReceiptProblem(input);
  if (bad) return bad;
  return dormReverseDepositReceiptInTx(tx, { tenantId: input.tenantId, unitId: input.unitId, leaseId: input.leaseId, receiptKey: input.receiptKey.trim(), reason: input.reason, createdById: input.createdById ?? null });
}

/** รุ่นเปิด tx เอง (runDormMoneyTx) — ห้ามเรียกใน tx อื่น */
export async function reverseSecurityDepositReceipt(
  input: ReverseReceiptInput,
): Promise<{ ok: true; duplicate: boolean; receiptEntryId: string; reversalEntryId: string; heldSatang: number } | DormFail> {
  const bad = reverseReceiptProblem(input);
  if (bad) return bad;
  try {
    return await dormReverseDepositReceipt({ tenantId: input.tenantId, unitId: input.unitId, leaseId: input.leaseId, receiptKey: input.receiptKey.trim(), reason: input.reason, createdById: input.createdById ?? null });
  } catch (e) {
    return dormFail("ACCOUNT_REJECTED", safeReason(e, "กลับรายการรับเงินประกันไม่สำเร็จ — ลองใหม่อีกครั้ง"));
  }
}
// ◂ SVC D.4

// SVC D.8 ▸ (ชุดแก้ F13) ลิงก์จ่ายของใบแจ้งหนี้หอ: ยกเลิกคำขอที่ยังรอชำระของเอกสารนี้ "ยกเว้นใบที่ระบุ" — กันผู้เช่าเห็นลิงก์ยอดเก่า
//   (หลังใบลดหนี้/เพิ่มหนี้ ยอดคงค้างเปลี่ยน ⇒ createPaymentRequestForDoc ออกใบยอดใหม่ ⇒ ใบยอดเก่าต้องหมดผล) · ใช้ของเดิม (list + cancel) ล้วน ◂
export async function cancelOtherPendingPaymentRequests(
  ctx: AccountCtx,
  documentId: string,
  keepRequestId: string | null,
  userId?: string | null,
): Promise<number> {
  if (!ctx?.tenantId || !ctx?.systemId || !documentId) return 0;
  // อ่านครบทุกใบที่ยังรอชำระ (ไม่จำกัด 20 ใบล่าสุดแบบ listPaymentRequests) · ผูก tenantId + systemId ⇒ ร้าน/สมุดอื่น = 0
  const rows = await crmTenantDb({ tenantId: ctx.tenantId, systemId: ctx.systemId }).accountPaymentRequest.findMany({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId, documentId, status: "PENDING", ...(keepRequestId ? { NOT: { id: keepRequestId } } : {}) },
    select: { id: true },
  });
  let n = 0;
  for (const r of rows) {
    const c = await cancelPaymentRequest(ctx, r.id, userId ?? null);
    if (c.ok) n++;
  }
  return n;
}
// ◂ SVC D.8
// ── SVC D.13 ▸ ยอดเงินประกันถือหลายสัญญา (อ่านอย่างเดียว · คำสั่งเดียว · หนี้ N+1 ของ D.5) — svc-brief-d.13 §7 ──
import { dormDepositHeldMany as d13DepositHeldMany } from "./gl";
/** = securityDepositHeld ต่อสัญญาทุกตัว (ทุกสมุดของร้าน) · ต่างหน่วย/ไม่รู้จัก ⇒ 0 · ≤ 2,000 สัญญาต่อครั้ง (เกิน ⇒ โยน) · ฐานล้ม = โยน (F8) */
export async function securityDepositHeldMany(input: { tenantId: string; unitId: string; leaseIds: string[] }): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  const ids = Array.isArray(input?.leaseIds) ? [...new Set(input.leaseIds.filter((x): x is string => nonEmpty(x)))] : [];
  if (ids.length > 2000) throw new Error("securityDepositHeldMany: เกิน 2,000 สัญญาต่อครั้ง");
  for (const id of ids) out[id] = 0;
  if (!nonEmpty(input?.tenantId) || !nonEmpty(input?.unitId) || !ids.length) return out;
  for (const [id, v] of await d13DepositHeldMany(input.tenantId, input.unitId, ids)) out[id] = v;
  return out;
}
// ◂ SVC D.13

// ═══════════════════════════════════════════════════════════════
// SVC D.3 ▸ ใบกำกับภาษีเต็มรูปของหอ (ใบสั่ง svc-brief-d.3 §3.1 · ชื่อ/ชนิดผูกกับข้อสอบ qc-svc-d.3)
//   · ใบกำกับเฉพาะบรรทัด VAT ของใบแจ้งหนี้หอ · ผู้ซื้อ freeze ใน contactSnapshot (จาก Party ที่หอส่งมา — ไม่ใช่ AccountContact)
//   · ปฏิเสธ = { ok:false, code, reason ไทย } เสมอ (ไม่ throw) · ตรรกะ/ล็อก/เลขที่อยู่ service.ts บล็อก "SVC D.3"
// ═══════════════════════════════════════════════════════════════
import {
  dormIssueTaxInvoice,
  dormReplaceTaxInvoice,
  dormTaxInvoicesOf,
  dormTaxSeller,
  dormBranchLabel,
  isValidThaiTaxId as d3IsValidThaiTaxId,
  type DormTaxBuyerRow,
} from "./service";
import { bkkYmd as d3BkkYmd } from "@/lib/core/quiet-hours";

export type DormTaxBuyer = { name: string; address: string; taxId?: string | null; branchCode?: string | null; kind?: "PERSON" | "COMPANY" };
export type DormTaxInvoiceResult = {
  ok: true; docId: string; docNo: string | null; created: boolean; issueDate: string;
  subTotalSatang: number; vatSatang: number; totalSatang: number;
};
export type DormTaxInvoiceRow = {
  docId: string; docNo: string | null; status: string; issueDate: string; subTotalSatang: number; vatSatang: number; totalSatang: number;
  buyer: { name: string; taxId: string | null; branchCode: string | null; address: string | null; legalType: string | null };
  /** (T3) ผู้ขายที่ตรึงไว้ตอนออก — null = ใบก่อนตรึง (ผู้เรียกใช้ตั้งค่าปัจจุบันแทน) */
  seller: { name: string; taxId: string | null; branchCode: string; address: string | null } | null;
  replacedById: string | null; note: string | null; voidReason: string | null;
  lines: { description: string; amountSatang: number; vatRateBp: number }[];
};
export type DormTaxSeller = { ok: true; vatRegistered: boolean; taxIdValid: boolean; name: string; taxId: string | null; branchCode: string; branchLabel: string; address: string | null };

/** checksum เลขประจำตัวผู้เสียภาษี 13 หลัก (ตัวเดียวกับบัญชี) — หอใช้ตรวจผู้ซื้อก่อนพักบิล/ออกใบ */
export function isValidThaiTaxId(taxId: string | null | undefined): boolean {
  return d3IsValidThaiTaxId(taxId);
}

const D3_KEY_MAX = 100;
const d3Digits = (v: unknown): string => (typeof v === "string" ? v.replace(/\D/g, "") : "");
const d3RealLen = (v: string): number => [...v.replace(/\s+/g, "")].length;

/** ตรวจ/จัดรูปผู้ซื้อ (ม.86/4(3)) — เลขผิด checksum ⇒ BUYER_TAX_ID_INVALID · มีเลข ⇒ สาขา 5 หลัก (ว่าง = 00000) · ไม่มีเลข ⇒ สาขา null */
function d3Buyer(b: unknown): DormTaxBuyerRow | DormFail {
  if (!b || typeof b !== "object") return dormFail("INVALID_INPUT", "ต้องระบุผู้ซื้อ (ชื่อ · ที่อยู่) สำหรับใบกำกับภาษี");
  const x = b as Partial<DormTaxBuyer>;
  const name = typeof x.name === "string" ? x.name.trim() : "";
  const address = typeof x.address === "string" ? x.address.trim() : "";
  if (!name || name.length > 300) return dormFail("INVALID_INPUT", "ต้องมีชื่อผู้ซื้อบนใบกำกับภาษี (ไม่เกิน 300 ตัวอักษร)");
  if (!address || address.length > 500) return dormFail("INVALID_INPUT", "ต้องมีที่อยู่ผู้ซื้อบนใบกำกับภาษี (ไม่เกิน 500 ตัวอักษร)");
  const rawTax = typeof x.taxId === "string" ? x.taxId.trim() : "";
  const taxId = d3Digits(rawTax);
  if (rawTax && !d3IsValidThaiTaxId(taxId))
    return dormFail("BUYER_TAX_ID_INVALID", "เลขประจำตัวผู้เสียภาษีของผู้ซื้อไม่ถูกต้อง (ต้องเป็นเลข 13 หลักที่ผ่านการตรวจ) — แก้ข้อมูลผู้เช่าก่อน");
  let branchCode: string | null = null;
  if (taxId) {
    const br = typeof x.branchCode === "string" ? x.branchCode.trim() : "";
    if (br && !/^\d{5}$/.test(br)) return dormFail("INVALID_INPUT", "รหัสสาขาของผู้ซื้อต้องเป็นตัวเลข 5 หลัก (สำนักงานใหญ่ = 00000)");
    branchCode = br || "00000";
  }
  return { name, address, taxId: taxId || null, branchCode, legalType: x.kind === "COMPANY" ? "COMPANY" : "PERSON" };
}

/**
 * (T1) ตัวตรวจผู้ซื้อชุดเดียวกับ facade (ล้วน · ไม่แตะฐาน) — หอใช้ตรวจก่อนออกใบใด ๆ / ก่อนพักบิล
 *   ok ⇒ ผู้ซื้อที่จัดรูปแล้ว (เลขล้วน · สาขา 5 หลัก) · ไม่ผ่าน ⇒ รหัสเดียวกับที่ createExternalTaxInvoice จะตอบ
 */
export function checkDormTaxBuyer(b: DormTaxBuyer): { ok: true; buyer: DormTaxBuyer } | DormFail {
  const r = d3Buyer(b);
  if ("ok" in r) return r;
  return { ok: true, buyer: { name: r.name, address: r.address, taxId: r.taxId, branchCode: r.branchCode, kind: r.legalType } };
}
export const DORM_TAX_BUYER_NAME_MAX = 300;
export const DORM_TAX_BUYER_ADDRESS_MAX = 500;

/** ออกใบกำกับภาษีเต็มรูปของใบแจ้งหนี้หอ (เฉพาะส่วน VAT · วันที่ = วันที่ใบแจ้งหนี้) — มีใบที่ยังมีผลแล้ว ⇒ ใบเดิม created:false */
export async function createExternalTaxInvoice(input: {
  tenantId: string; unitId: string; sourceDocId: string; buyer: DormTaxBuyer; createdById?: string | null;
}): Promise<DormTaxInvoiceResult | DormFail> {
  try {
    if (!nonEmpty(input?.tenantId) || !nonEmpty(input.unitId) || !nonEmpty(input.sourceDocId))
      return dormFail("INVALID_INPUT", "ข้อมูลอ้างอิงไม่ครบ (ร้าน · หอ · ใบแจ้งหนี้ต้นทาง)");
    const buyer = d3Buyer(input.buyer);
    if ("ok" in buyer) return buyer;
    const book = await dormBook(input.tenantId, input.unitId);
    if ("ok" in book) return book;
    const r = await dormIssueTaxInvoice({
      tenantId: input.tenantId, systemId: book.systemId, unitId: input.unitId, sourceDocId: input.sourceDocId, buyer, createdById: input.createdById ?? null,
    });
    if (!r.ok) return r;
    return { ok: true, docId: r.docId, docNo: r.docNo, created: r.created, issueDate: d3BkkYmd(r.issueDate), subTotalSatang: r.subTotal, vatSatang: r.vatAmount, totalSatang: r.grandTotal };
  } catch (e) {
    return dormFail("ACCOUNT_REJECTED", safeReason(e, "ออกใบกำกับภาษีของหอพักไม่สำเร็จ — ลองใหม่อีกครั้ง"));
  }
}

/** ยกเลิกใบกำกับหอแล้วออกฉบับใหม่แทน (ยอดเท่าเดิม · ธุรกรรมเดียว) — idempotent ต่อ idempotencyKey · issueDate ไม่ส่ง = วันที่ฉบับเดิม */
export async function replaceExternalTaxInvoice(input: {
  tenantId: string; unitId: string; taxInvoiceDocId: string; reason: string; idempotencyKey: string;
  buyer?: DormTaxBuyer | null; issueDate?: string; createdById?: string | null;
}): Promise<(DormTaxInvoiceResult & { replacedDocId: string; replacedDocNo: string | null }) | DormFail> {
  try {
    if (!nonEmpty(input?.tenantId) || !nonEmpty(input.unitId) || !nonEmpty(input.taxInvoiceDocId))
      return dormFail("INVALID_INPUT", "ข้อมูลอ้างอิงไม่ครบ (ร้าน · หอ · ใบกำกับภาษีที่จะออกแทน)");
    const reason = typeof input.reason === "string" ? input.reason.trim() : "";
    if (d3RealLen(reason) < 10) return dormFail("REASON_REQUIRED", "กรุณาระบุเหตุผลการยกเลิกและออกใบกำกับภาษีฉบับใหม่อย่างน้อย 10 ตัวอักษร (เก็บเป็นหลักฐาน)");
    if (reason.length > 500) return dormFail("INVALID_INPUT", "เหตุผลยาวเกินไป (ไม่เกิน 500 ตัวอักษร)");
    const key = typeof input.idempotencyKey === "string" ? input.idempotencyKey.trim() : "";
    if (!key || key.length > D3_KEY_MAX) return dormFail("INVALID_INPUT", "ต้องมีคีย์กันซ้ำของการออกใบแทน (1–100 ตัวอักษร)");
    let buyer: DormTaxBuyerRow | null = null;
    if (input.buyer !== undefined && input.buyer !== null) {
      const b = d3Buyer(input.buyer);
      if ("ok" in b) return b;
      buyer = b;
    }
    let issueDate: Date | null = null;
    if (input.issueDate !== undefined) {
      issueDate = typeof input.issueDate === "string" ? dormYmd(input.issueDate) : null;
      if (!issueDate) return dormFail("INVALID_INPUT", "วันที่ใบกำกับภาษีฉบับใหม่ต้องเป็นรูปแบบ ปปปป-ดด-วว");
    }
    const book = await dormBook(input.tenantId, input.unitId);
    if ("ok" in book) return book;
    const r = await dormReplaceTaxInvoice({
      tenantId: input.tenantId, systemId: book.systemId, unitId: input.unitId, taxInvoiceDocId: input.taxInvoiceDocId, reason, key,
      buyer, issueDate, createdById: input.createdById ?? null,
    });
    if (!r.ok) return r;
    return {
      ok: true, docId: r.docId, docNo: r.docNo, created: r.created, issueDate: d3BkkYmd(r.issueDate), subTotalSatang: r.subTotal, vatSatang: r.vatAmount, totalSatang: r.grandTotal,
      replacedDocId: r.replacedDocId ?? input.taxInvoiceDocId, replacedDocNo: r.replacedDocNo ?? null,
    };
  } catch (e) {
    return dormFail("ACCOUNT_REJECTED", safeReason(e, "ออกใบกำกับภาษีฉบับใหม่แทนไม่สำเร็จ — ลองใหม่อีกครั้ง"));
  }
}

/** ใบกำกับทุกใบของใบแจ้งหนี้หอ (เก่า→ใหม่) — ข้ามหน่วย/ข้ามร้าน/ไม่ผูกสมุด = [] */
export async function externalTaxInvoicesOf(input: { tenantId: string; unitId: string; sourceDocId: string }): Promise<DormTaxInvoiceRow[]> {
  if (!nonEmpty(input?.tenantId) || !nonEmpty(input.unitId) || !nonEmpty(input.sourceDocId)) return [];
  const book = await dormBook(input.tenantId, input.unitId);
  if ("ok" in book) return [];
  const rows = await dormTaxInvoicesOf(input.tenantId, book.systemId, input.unitId, input.sourceDocId);
  const str = (o: unknown, k: string): string | null => {
    if (!o || typeof o !== "object") return null;
    const v = (o as Record<string, unknown>)[k];
    return typeof v === "string" && v.trim() ? v : null;
  };
  return rows.map((r) => ({
    docId: r.id, docNo: r.docNo, status: String(r.status), issueDate: d3BkkYmd(r.issueDate),
    subTotalSatang: r.subTotal, vatSatang: r.vatAmount, totalSatang: r.grandTotal,
    buyer: { name: str(r.contactSnapshot, "name") ?? "", taxId: str(r.contactSnapshot, "taxId"), branchCode: str(r.contactSnapshot, "branchCode"), address: str(r.contactSnapshot, "address"), legalType: str(r.contactSnapshot, "legalType") },
    seller: (() => {
      const sv = r.contactSnapshot && typeof r.contactSnapshot === "object" && !Array.isArray(r.contactSnapshot) ? (r.contactSnapshot as Record<string, unknown>).seller : null;
      if (!sv || typeof sv !== "object") return null;
      return { name: str(sv, "name") ?? "", taxId: str(sv, "taxId"), branchCode: str(sv, "branchCode") ?? "00000", address: str(sv, "address") };
    })(),
    replacedById: r.replacedById, note: r.note, voidReason: r.voidReason,
    lines: r.lines.map((l) => ({ description: l.description, amountSatang: l.amount, vatRateBp: l.vatRateBp })),
  }));
}

/** ผู้ขายของใบกำกับ (สมุดที่ผูกหอ) — ใช้ตั้งด่านก่อนส่งบิล + หัวใบพิมพ์ */
export async function externalTaxSeller(input: { tenantId: string; unitId: string }): Promise<DormTaxSeller | DormFail> {
  try {
    const book = await dormBook(input?.tenantId, input?.unitId);
    if ("ok" in book) return book;
    const s = await dormTaxSeller(input.tenantId, book.systemId);
    return { ok: true, ...s, branchLabel: dormBranchLabel(s.branchCode) };
  } catch (e) {
    return dormFail("ACCOUNT_REJECTED", safeReason(e, "อ่านข้อมูลผู้ขายไม่สำเร็จ — ลองใหม่อีกครั้ง"));
  }
}
// ◂ SVC D.3

// ── SVC D.10 ▸ facade แคบของรับเงินหอ (R2 · เพิ่มอย่างเดียว) — ใบเสร็จ RECEIPT ต่อการรับ · ยกเลิกแบบกลับรายการ · อ่านเอกสารที่จ่ายได้ของบิล · สมุดของหน่วย ──
export { dormBillDocsMany, dormReceiptRows, DORM_RECEIPT_REF_TYPE, type DormBillDoc, type DormBillDocs, type DormReceiptRow } from "./service";
import { dormIssueReceipt, dormVoidReceipt } from "./service";
export { dormPaymentKeysUsed } from "./service";
export { dormDocsDead } from "./service"; // SVC D.10 SV-1 ▸ อ่านอย่างเดียว: ใบแจ้งหนี้ของบิลถูกยกเลิกแล้วหรือยัง ◂ // SVC D.10 Z15 ▸ อ่านอย่างเดียว: คีย์รับเงินของหอที่ลงเงินแล้ว ◂

/** สมุดบัญชีที่ผูกหน่วยหอนี้ — ไม่ผูก/ผูกหลายเล่ม ⇒ null */
export async function dormUnitBookId(tenantId: string, unitId: string): Promise<string | null> {
  const b = await dormBook(tenantId, unitId);
  return "ok" in b ? null : b.systemId;
}

/** ออกใบเสร็จของการรับเงิน 1 ครั้ง (GL เป็นกลาง · idempotent ต่อ refId) */
export async function issueDormReceipt(input: {
  tenantId: string; unitId: string; refId: string; invoiceDocId: string; amountSatang: number; paidAt: Date; channel: DormChannel; carriedSatang: number;
  allocations: { docId: string; amountSatang: number; labelTh: string }[]; creditLabelTh: string; note?: string | null; createdById?: string | null;
}): Promise<{ ok: true; created: boolean; docId: string; docNo: string } | DormFail> {
  try {
    if (!dormAmountOk(input.amountSatang)) return dormFail("INVALID_AMOUNT", "ยอดเงินต้องเป็นจำนวนเต็มสตางค์ที่มากกว่า 0");
    if (!nonEmpty(input.refId) || !nonEmpty(input.invoiceDocId)) return dormFail("INVALID_INPUT", "ข้อมูลอ้างอิงของใบเสร็จไม่ครบ");
    const book = await dormBook(input.tenantId, input.unitId);
    if ("ok" in book) return book;
    return await dormIssueReceipt({ ...input, systemId: book.systemId, note: input.note ?? null, createdById: input.createdById ?? null });
  } catch (e) {
    return dormFail("ACCOUNT_REJECTED", safeReason(e, "ออกใบเสร็จของหอพักไม่สำเร็จ — ลองใหม่อีกครั้ง"));
  }
}

/** ยกเลิกใบเสร็จ = กลับรายการรับชำระ + JV ส่วนเกิน 2110 (ไม่ลบแถวบัญชี) */
export async function voidDormReceiptDoc(input: { tenantId: string; unitId: string; receiptId: string; paymentKeys: string[]; reason: string }): Promise<{ ok: true } | DormFail> {
  try {
    if (!nonEmpty(input.reason)) return dormFail("INVALID_INPUT", "ต้องระบุเหตุผลการยกเลิก");
    const book = await dormBook(input.tenantId, input.unitId);
    if ("ok" in book) return book;
    return await dormVoidReceipt({ ...input, systemId: book.systemId });
  } catch (e) {
    return dormFail("ACCOUNT_REJECTED", safeReason(e, "ยกเลิกใบเสร็จของหอพักไม่สำเร็จ — ลองใหม่อีกครั้ง"));
  }
}
// ◂ SVC D.10

// ── SVC H.5 ▸ กันรายได้ซ้ำของบิลร้านที่ "ลงห้อง" (ROOM_CHARGE) แล้วรวมเข้าบิลเช็กเอาต์ของโรงแรม (ใบสั่ง h.5 §0 §1 · มติผู้คุม Q-H5-1) ──
//   บิลร้าน: Dr 1100 ลูกหนี้ / Cr รายได้ + ภาษีขาย (ลงตอนบิลร้าน) · บิลเช็กเอาต์รับเงินจริงรวมบรรทัดอาหารแล้ว (รายได้ + VAT ครั้งเดียวที่บิลโรงแรม)
//   ⇒ reverseRoomChargePosting = กลับรายการ JV ของบิลร้าน (ผ่าน reverseFor เดิม) · restoreRoomChargePosting = กลับ "ตัวกลับรายการ" (คืนสภาพลูกหนี้ เมื่อคืนเงินการเข้าพัก)
//   ทั้งสองตัว idempotent ตามสถานะสายรายการ (ต้นฉบับ → กลับ → คืน → กลับ …): สถานะเดิมแล้ว = ไม่เขียนเพิ่ม · ร้านไม่เชื่อมบัญชี/ไม่มี JV ของบิล = {posted:false} ไม่ throw
//   สต็อกของร้านไม่แตะ (ตัดครั้งเดียวที่บิลร้าน) · เอกสารรายงานของบิลร้านไม่แตะ (ชั้นรายงาน)
//   บิลผสม (ผู้ตรวจรอบ 1 C1 · มติ): ส่ง roomChargeSatang < grossSatang ⇒ ไม่กลับทั้งใบ (เงินสดที่ร้านรับจริงต้องคง) — โพสต์ JV ปรับเฉพาะส่วนลงห้อง
//     (Cr ลูกหนี้ของบิล = ยอดลงห้อง · Dr รายได้/ภาษีขายตามสัดส่วนขาเครดิตของ JV บิลร้าน) refType PosSale refId บิลร้าน · คืนสภาพ = กลับ JV ปรับนั้น
type RoomChargePostingInput = { tenantId: string; posSystemId: string; saleId: string; settleSaleId?: string | null; reason: string; roomChargeSatang?: number; grossSatang?: number };
type ChainEntry = { id: string; status: string; reversalOfId: string | null; depth: number };
async function roomChargeChain(ctx: GlCtx, saleId: string): Promise<ChainEntry[]> {
  const rows = await crmTenantDb({ tenantId: ctx.tenantId, systemId: ctx.systemId }).accountJournalEntry.findMany({
    where: { refType: "PosSale", refId: saleId },
    select: { id: true, status: true, reversalOfId: true, idempotencyKey: true },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const depthOf = (id: string, seen = 0): number => {
    const r = byId.get(id);
    if (!r || !r.reversalOfId || seen > 50) return r?.reversalOfId ? 1 : 0;
    return depthOf(r.reversalOfId, seen + 1) + 1;
  };
  // audit 1214 REL §5 (SVC h.5 GL-6) ▸ JV โอนแบบใหม่ (#RCXFER#) และตัวกลับรายการของมันไม่ใช่ห่วงโซ่แบบเก่า — เดิมตัวกลับของ JV โอน (ความลึก 1 · POSTED)
  //   ถูกนับเป็น "กลับแบบเก่ามีผล" ⇒ คืนสภาพซ้ำ = กลับตัวกลับ (โอนลูกหนี้ซ้ำ) และเช็กเอาต์ใหม่หลังคืนสภาพ = ไม่โอน (2160 ค้าง) · ตัดทั้งสายออกจากห่วงโซ่
  const rootOf = (id: string, seen = 0): string => { const r = byId.get(id); return r?.reversalOfId && byId.has(r.reversalOfId) && seen < 50 ? rootOf(r.reversalOfId, seen + 1) : id; };
  const isXfer = (id: string) => String(byId.get(rootOf(id))?.idempotencyKey ?? "").startsWith(`PosSale#${saleId}#RCXFER#`);
  return rows.filter((r) => !isXfer(r.id)).map((r) => ({ id: r.id, status: String(r.status), reversalOfId: r.reversalOfId, depth: depthOf(r.id) }));
}
const RC_ADJ = "#RCADJ#";
/** บิลผสม: JV ปรับเฉพาะส่วนลงห้อง (สถานะ = มี JV ปรับที่ยัง POSTED หรือไม่) */
async function shiftPartialRoomCharge(ctx: GlCtx, input: RoomChargePostingInput, want: "REVERSED" | "RESTORED", memo: string): Promise<{ posted: boolean; changed: number }> {
  const db = crmTenantDb({ tenantId: ctx.tenantId, systemId: ctx.systemId });
  const keyBase = `PosSale#${input.saleId}${RC_ADJ}`;
  const adjs = await db.accountJournalEntry.findMany({ where: { refType: "PosSale", refId: input.saleId, idempotencyKey: { startsWith: keyBase } }, select: { id: true, status: true } });
  const live = adjs.filter((a) => String(a.status) === "POSTED");
  const gl = await import("./gl");
  if (want === "RESTORED") {
    let changed = 0;
    for (const a of live) {
      const r = await gl.reverseEntry(ctx, a.id, memo);
      if (!("skipped" in r)) changed++;
    }
    return { posted: true, changed };
  }
  if (live.length) return { posted: true, changed: 0 };
  const orig = await db.accountJournalEntry.findFirst({
    where: { refType: "PosSale", refId: input.saleId, status: "POSTED", reversalOfId: null, NOT: { idempotencyKey: { startsWith: keyBase } } },
    include: { lines: { include: { account: { select: { code: true } } } } },
    orderBy: { createdAt: "asc" },
  });
  if (!orig) return { posted: false, changed: 0 };
  const rc = input.roomChargeSatang ?? 0;
  const ar = orig.lines.find((l) => l.debit > 0 && l.account.code === "1100" && l.debit >= rc) ?? orig.lines.find((l) => l.debit > 0 && l.account.code.startsWith("11") && l.debit >= rc);
  if (!ar) throw new Error("ไม่พบขาลูกหนี้ของบิลร้านที่ลงห้อง — ปรับบัญชีบิลผสมไม่ได้");
  const credits = orig.lines.filter((l) => l.credit > 0);
  const totalCr = credits.reduce((t, l) => t + l.credit, 0);
  if (!(totalCr > 0) || rc <= 0 || rc > totalCr) throw new Error("ยอดลงห้องของบิลผสมไม่ถูกต้อง");
  const parts = credits.map((l) => ({ accountId: l.accountId, contactId: l.contactId ?? undefined, amt: Math.floor((l.credit * rc) / totalCr) }));
  const rest = rc - parts.reduce((t, x) => t + x.amt, 0);
  const big = parts.reduce((m, x, i) => (x.amt > parts[m]!.amt ? i : m), 0);
  parts[big]!.amt += rest;
  await gl.postManualJV(ctx, {
    date: new Date(),
    memo: `ปรับส่วนลงห้องของบิลร้าน: ${memo}`,
    book: orig.book,
    lines: [
      { accountId: ar.accountId, debit: 0, credit: rc, ...(ar.contactId ? { contactId: ar.contactId } : {}) },
      ...parts.filter((x) => x.amt > 0).map((x) => ({ accountId: x.accountId, debit: x.amt, credit: 0, ...(x.contactId ? { contactId: x.contactId } : {}) })),
    ],
    // ผูก JV ปรับกับบิลร้าน (refType PosSale · คีย์ #RCADJ#<n>) ⇒ งบของบิลรวมทุกขา · ตัวกลับ/คืนสภาพหาได้จากบิล
    //   T5-A: ผูกตั้งแต่ตอนสร้าง — เดิมแก้ refType/refId/idempotencyKey หลังลงบัญชี = ด่านฐานข้อมูลโหมดเข้มปฏิเสธ (คีย์เดิมไม่เคยว่าง)
    ref: { refType: "PosSale", refId: input.saleId, event: `${RC_ADJ.slice(1)}${adjs.length + 1}` },
  });
  return { posted: true, changed: 1 };
}
// audit 1214 B2 (R4 S4-M5) ▸ แบบใหม่: บิลร้านที่ลงห้อง **คงใบกำกับอย่างย่อ + รายได้ + ภาษีขายไว้ที่บิลร้าน** (จุดความรับผิดเกิดเมื่อแขกรับสินค้า/ใช้บริการ
//   ที่ร้าน — CVI §4 ม.78/1(1)(ข) · §13 ม.78(1) · ม.86 "ออกใบกำกับในทันทีที่ความรับผิดเกิด") · บิลเช็กเอาต์ส่งบรรทัด POS_CHARGE เป็น ON_BEHALF
//   (ไม่อยู่ในใบกำกับ/ฐานภาษีของบิลโรงแรม · Cr COLLECTED_ON_BEHALF) ⇒ ที่นี่ = JV โอน Dr COLLECTED_ON_BEHALF / Cr ลูกหนี้ของบิลร้าน (ยอดลงห้อง)
//   ไม่ใช่การกลับรายได้/ภาษีขายด้วย JV อีกต่อไป (ลดภาษีขายต้องมีใบลดหนี้ — CVI §16 · และเหตุ "ออกบิลซ้ำที่อื่น" ไม่อยู่ในประกาศ ฉ.82 — §7)
//   ข้อมูลเดิม: บิลที่ถูกกลับแบบเก่าแล้ว (มีตัวกลับรายการ/ JV #RCADJ# ที่ยังมีผล) = ใช้ทางเดิมต่อทั้งการกลับซ้ำ (ไม่ทำอะไร) และการคืนสภาพ · (REL §5: ไม่ใส่เครื่องหมายปิดบล็อกในบล็อก SVC H.5 — ข้อสอบเลนอ่านบล็อกถึงเครื่องหมายปิดตัวแรก)
const RC_XFER = "#RCXFER#";
async function shiftRoomChargeTransfer(ctx: GlCtx, input: RoomChargePostingInput, want: "REVERSED" | "RESTORED", memo: string): Promise<{ posted: boolean; changed: number }> {
  const db = crmTenantDb({ tenantId: ctx.tenantId, systemId: ctx.systemId });
  const keyBase = `PosSale#${input.saleId}${RC_XFER}`;
  const xs = await db.accountJournalEntry.findMany({ where: { refType: "PosSale", refId: input.saleId, idempotencyKey: { startsWith: keyBase } }, select: { id: true, status: true } });
  const live = xs.filter((a) => String(a.status) === "POSTED");
  const gl = await import("./gl");
  if (want === "RESTORED") {
    let changed = 0;
    for (const a of live) {
      const r = await gl.reverseEntry(ctx, a.id, memo);
      if (!("skipped" in r)) changed++;
    }
    return { posted: true, changed };
  }
  if (live.length) return { posted: true, changed: 0 };
  const orig = await db.accountJournalEntry.findFirst({
    where: { refType: "PosSale", refId: input.saleId, status: "POSTED", reversalOfId: null, idempotencyKey: `PosSale#${input.saleId}#PAID` },
    include: { lines: { include: { account: { select: { code: true } } } } },
  });
  if (!orig) return { posted: false, changed: 0 };
  const arAll = orig.lines.filter((l) => l.debit > 0 && l.account.code === "1100");
  const rc = input.roomChargeSatang ?? arAll.reduce((t, l) => t + l.debit, 0);
  const ar = arAll.find((l) => l.debit >= rc);
  if (!ar || !(rc > 0)) throw new Error("ไม่พบขาลูกหนี้ของบิลร้านที่ลงห้อง — โอนยอดลงห้องไปบิลเช็กเอาต์ไม่ได้");
  await gl.postManualJV(ctx, {
    date: new Date(),
    memo: `โอนลูกหนี้บิลร้านที่ลงห้องไปบิลเช็กเอาต์ (ใบกำกับของบิลร้านคงเดิม): ${memo}`.slice(0, 250),
    book: orig.book,
    lines: [
      { accountId: await resolveMapping(ctx, "COLLECTED_ON_BEHALF"), debit: rc, credit: 0 },
      { accountId: ar.accountId, debit: 0, credit: rc, ...(ar.contactId ? { contactId: ar.contactId } : {}) },
    ],
    ref: { refType: "PosSale", refId: input.saleId, event: `${RC_XFER.slice(1)}${xs.length + 1}` },
  });
  return { posted: true, changed: 1 };
}
/** audit 1214 RV3 (S1) ▸ บิลเช็กเอาต์ (settleSaleId) ลงสมุดเล่มนี้ไหม (ไม่ส่ง settleSaleId = ถือว่าเล่มเดียว — ผู้เรียกเดิม) */
async function settleInSameBook(ctx: GlCtx, settleSaleId: string | undefined | null): Promise<boolean> {
  if (!settleSaleId) return true;
  const s = (await crmTenantDb({ tenantId: ctx.tenantId }).$queryRaw<{ systemId: string }[]>`SELECT "systemId" FROM "PosSale" WHERE "tenantId" = ${ctx.tenantId} AND "id" = ${settleSaleId}`)[0];
  if (!s) return false;
  return (await posAccountSystemId(ctx.tenantId, s.systemId)) === ctx.systemId;
}
async function shiftRoomChargePosting(input: RoomChargePostingInput, want: "REVERSED" | "RESTORED"): Promise<{ posted: boolean; changed: number }> {
  const link = await findAccountLinkForPos(input.tenantId, input.posSystemId);
  if (!link) return { posted: false, changed: 0 };
  const ctx: GlCtx = { tenantId: input.tenantId, systemId: link.systemId };
  const chain = await roomChargeChain(ctx, input.saleId);
  if (!chain.length) return { posted: false, changed: 0 };
  const memo = `${input.reason}${input.settleSaleId ? ` (บิลเช็กเอาต์ ${input.settleSaleId})` : ""}`.slice(0, 200);
  // audit 1214 B2 ▸ แบบเก่ามีผลอยู่ (กลับทั้งใบ = ใบความลึกคี่ยังมีผล · หรือ JV ปรับ #RCADJ# ยังมีผล) ⇒ ทางเดิม · ไม่งั้น = แบบโอน
  const legacyLive = chain.some((e) => e.status === "POSTED" && e.depth % 2 === 1) || (await crmTenantDb({ tenantId: ctx.tenantId, systemId: ctx.systemId }).accountJournalEntry.count({ where: { refType: "PosSale", refId: input.saleId, status: "POSTED", idempotencyKey: { startsWith: `PosSale#${input.saleId}${RC_ADJ}` } } })) > 0;
  if (want === "REVERSED" && legacyLive) return { posted: true, changed: 0 }; // กลับแบบเก่าไว้แล้ว — ไม่ซ้อนแบบใหม่
  if (want === "RESTORED" && !legacyLive) return shiftRoomChargeTransfer(ctx, input, want, memo);
  if (want === "REVERSED") {
    // บิลเช็กเอาต์ที่ออกก่อนการแก้ (บรรทัด POS_CHARGE เป็น STANDARD = รายได้+ภาษีขายซ้ำที่บิลโรงแรม) ⇒ ยังต้องกลับแบบเก่า (กันรายได้ซ้ำ)
    const settleOnBehalf = input.settleSaleId
      ? Number((await crmTenantDb({ tenantId: ctx.tenantId }).$queryRaw<{ n: bigint }[]>`SELECT count(*)::bigint AS n FROM "PosSaleLine" WHERE "tenantId" = ${ctx.tenantId} AND "saleId" = ${input.settleSaleId} AND "vatTreatment" = 'ON_BEHALF'`)[0]?.n ?? 0) > 0
      : true;
    // audit 1214 RV3 (S1) ▸ โอนได้เฉพาะเมื่อบิลเช็กเอาต์ลงสมุดเล่มเดียวกับบิลร้าน (ON_BEHALF เครดิต 2160 อยู่ในเล่มของบิลเช็กเอาต์) —
    //   ต่างเล่ม = ทางเดิม (กลับรายการบิลร้านในเล่มร้าน · บิลเช็กเอาต์ส่งบรรทัดนี้เป็น STANDARD — hotel/checkout roomChargesInBookOf)
    if (settleOnBehalf && (await settleInSameBook(ctx, input.settleSaleId))) return shiftRoomChargeTransfer(ctx, input, want, memo);
  }
  if (input.roomChargeSatang !== undefined && input.grossSatang !== undefined && input.roomChargeSatang < input.grossSatang) return shiftPartialRoomCharge(ctx, input, want, memo);
  // ใบที่ยังมีผล (POSTED) — ความลึกคู่ = ผลแบบต้นฉบับ · คี่ = ผลแบบกลับรายการ
  const live = chain.filter((e) => e.status === "POSTED");
  const target = live.filter((e) => (want === "REVERSED" ? e.depth % 2 === 0 : e.depth % 2 === 1));
  if (!target.length) return { posted: true, changed: 0 };
  let changed = 0;
  if (want === "REVERSED" && target.some((e) => e.depth === 0)) changed += (await reverseFor(ctx, "PosSale", input.saleId, memo)).length;
  const gl = await import("./gl");
  for (const e of target.filter((x) => x.depth > 0)) {
    const r = await gl.reverseEntry(ctx, e.id, memo);
    if (!("skipped" in r)) changed++;
  }
  return { posted: true, changed };
}
export async function reverseRoomChargePosting(input: RoomChargePostingInput): Promise<{ posted: boolean; changed: number }> {
  return shiftRoomChargePosting(input, "REVERSED");
}
export async function restoreRoomChargePosting(input: RoomChargePostingInput): Promise<{ posted: boolean; changed: number }> {
  return shiftRoomChargePosting(input, "RESTORED");
}
// ◂ SVC H.5
// audit 1214 B2 (R4 S4-M7) ▸ ภ.ง.ด.1 สองส่วน — จอแบบยื่นของ HR อ่านส่วน 40(1) ที่จ่ายผ่านเอกสารของสมุดที่เชื่อม (import แบบ lazy: wht ลาก service) ◂
export async function pnd1DocumentPartForHr(tenantId: string, hrSystemId: string, period: string) {
  return (await import("./wht")).pnd1DocumentPartForHr(tenantId, hrSystemId, period);
}
