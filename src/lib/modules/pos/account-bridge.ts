// account-bridge.ts — ตัวแปลง PosSale → บัญชี (อยู่ในโมดูล pos)
// เรียก account ผ่าน facade (account/index) เท่านั้น — ตาม chokepoint pos→account (F2.2)
// ⚠️ ห้าม import pos/service (กันวงวน import) — consumer อ่าน PosSale ผ่าน prisma ตรงแล้วส่งเข้ามา
// WO-0002: map ประเภทการชำระของ POS → ช่องทางเงินฝั่งบัญชี แล้วส่งให้ facade

import type { PosPayType, Prisma } from "@prisma/client";
import { applyExternalChannelCommission, applyExternalRefund, applyExternalSale, reverseExternalSale } from "@/lib/modules/account";
import { posCreditInvoiceState } from "@/lib/modules/account"; // POS P3.6 ▸ fix2 H3 ◂
import { applyExternalDepositReceipt, applyExternalDepositRefund, posSalePosted } from "@/lib/modules/account"; // POS P2.9b ▸ R3 R8 (ผ่าน facade เท่านั้น) · fix1 มติ 3 ◂
import { emitOutbox } from "@/lib/core/outbox";
import { logOps } from "@/lib/core/ops";
import { prisma } from "./db";
import { saleChannelName } from "./channel"; // POS P2.1 ◂
import { allocateBillDiscount } from "./refund-math";
import { splitBillVat, treatmentOf } from "@/lib/money/vat-lines"; // ACC T1.8 ◂
import { snapshotBuyer } from "./tax-invoice-shared";
import { parsePosPaymentSettings } from "./payment-settings"; // POS P2.9 ▸ R9 บัญชีพักทิป ◂

// PosPayType → ช่องทางเงินฝั่งบัญชี (passthrough — WO-0040a เลิกยุบ DEPOSIT/ROOM_CHARGE)
//   CASH → เงินสด (1000) · PROMPTPAY/TRANSFER → ธนาคาร (1010)
//   DEPOSIT → ลูกค้าใช้เงินมัดจำที่วางไว้ → Dr 2110 เงินมัดจำรับ (ลดหนี้สิน)
//   ROOM_CHARGE → ลงบิลห้องยังไม่จ่าย → Dr 1100 ลูกหนี้
//   POS P2.1: PLATFORM → แพลตฟอร์มเก็บเงินแทน → Dr ลูกหนี้แพลตฟอร์ม (ห้ามตกไป TRANSFER = ธนาคาร)
//   POS P2.9: GIFT_CARD/STORE_CREDIT → เงินรับล่วงหน้า (STORED_VALUE → Dr/Cr 2110 · มติ 1 · CD1b · มติ 9) — ห้ามตกไป TRANSFER
//   POS P3.6: ON_ACCOUNT → วางบิล (เครดิตเทอม) → Dr 1100 ผู้ติดต่อของบริษัท + ใบแจ้งหนี้ (ห้ามตกไป TRANSFER = ธนาคาร)
function channelOf(type: PosPayType): "CASH" | "TRANSFER" | "PROMPTPAY" | "DEPOSIT" | "ROOM_CHARGE" | "PLATFORM" | "STORED_VALUE" | "ON_ACCOUNT" {
  switch (type) {
    case "ON_ACCOUNT": // POS P3.6 ▸ R7 ◂
      return "ON_ACCOUNT";
    case "GIFT_CARD": // POS P2.9 ▸ ◂
    case "STORE_CREDIT":
      return "STORED_VALUE";
    case "PLATFORM":
      return "PLATFORM";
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

type SaleForBridge = {
  id: string;
  tenantId: string;
  systemId: string;
  grandTotalSatang: number;
  paidAt: Date | null;
  createdAt: Date;
  receiptNo?: string | null;
  /** POS P1.6: ค่าบริการ (อยู่ในยอดบิล = รายได้ในฐาน VAT) · ทิป (นอกยอดบิล · ไม่ใช่รายได้) — ไม่ส่ง = 0 */
  serviceChargeSatang?: number;
  tipSatang?: number;
  /** POS P1.13 ▸ สำเนาผู้ซื้อใบกำกับเต็มรูป (PosSale.taxInvoice) + สาขา (event) — ไม่มี = เส้น ABB เดิม ◂ */
  taxInvoice?: Prisma.JsonValue | null;
  unitId?: string;
  /** POS P2.1 ▸ สำเนาช่องทาง + ค่าคอมฯ ของบิล (แถว PosSale) — ไม่มี/0 = ไม่มี JV ค่าคอมฯ ◂ */
  channelId?: string | null;
  channelCode?: string | null;
  channelPayout?: "PLATFORM" | "DIRECT" | null;
  channelCommissionSatang?: number;
  channelCommissionVatSatang?: number;
  /** POS P2.9b ▸ ที่มาของบิล (POS_DEPOSIT = ใบรับเงินมัดจำ → ทางของมัดจำ) + VAT บนบิล — แถว PosSale ที่ consumer ส่งมามีอยู่แล้ว ◂ */
  sourceModule?: string | null;
  vatSatang?: number;
  /** POS P3.6 ▸ R5 R7: ลูกค้าองค์กรของบิล + เงื่อนไขวางบิล (แถว PosSale ที่ consumer ส่งมามีอยู่แล้ว) — ไม่มี = เดิมทุกไบต์ ◂ */
  customerPartyId?: string | null;
  creditTerms?: Prisma.JsonValue | null;
};

/** บรรทัดบิลที่ consumer อ่านมาจาก PosSaleLine (WO 4.2) */
export type SaleLineForBridge = {
  name: string;
  qty: number;
  unitPriceSatang: number;
  discountSatang: number;
  lineTotalSatang: number;
  itemId: string | null;
  /** ACC T1.8 ▸ ชนิด VAT ของบรรทัด (PosSaleLine.vatTreatment · null = บิลเก่า = มาตรฐาน) ◂ */
  vatTreatment?: string | null;
};

/** ลูกค้าของบิล (Customer ของระบบสมาชิก) — ไม่มี = ลูกค้าเดินเข้าร้าน */
export type SaleCustomerForBridge = {
  memberId?: string | null;
  partyId?: string | null;
  name?: string | null;
  phone?: string | null;
};

// เกลี่ย "ส่วนลดท้ายบิล/คูปอง" ลงบรรทัดตามสัดส่วนยอดบรรทัด (largest remainder — ผลรวมตรงเป๊ะ)
// 🔴 ทำไมต้องเกลี่ย: บัญชีรับบรรทัดได้ก็ต่อเมื่อ Σ บรรทัด = ยอดบิลเป๊ะ · PosSale เก็บส่วนลดท้ายบิลไว้ที่หัวบิล
//    ถ้าส่งดิบ ๆ บิลที่มีส่วนลด/คูปองจะถูกปฏิเสธทั้งใบ (เงินยังเข้า GL แต่ไม่มีเอกสาร = รายงานสินค้าโหว่)
// POS P1.8 ▸ ตัวเกลี่ยย้ายไป refund-math.ts (ตัวเดียวกับยอดคืนเงิน) — พฤติกรรมเดิมทุกไบต์ ◂

/**
 * POS P1.6 — ทิปอยู่ในเงินที่รับ (Σจ่าย = ยอดบิล + ทิป) แต่ไม่ใช่รายได้: หักทิปออกจากแถวจ่ายจากท้ายขึ้นมา ⇒ ขา Dr = ยอดบิลเป๊ะ
 * (การลงบัญชีพักทิปเป็นหนี้สินพนักงาน = งานต่อ · ดูโน้ต P1.6 คำถามเปิด) · ไม่มีทิป = แถวเดิมทุกตัว
 */
// POS P5.1 ▸ MA10 (F10): ทิปจ่ายได้จากแถวเงินจริงเท่านั้น (ชุดเดียวกับ TIP_FUNDING_TYPES ของ createSale · มติ 7) ⇒ ตัดทิปจากแถวเหล่านี้ก่อน (จากท้ายขึ้นมา) ·
//   แถวบัตรของขวัญ/เครดิตร้าน/มัดจำ/ลงห้อง/แพลตฟอร์ม/วางบิล = ยอดจริงของแถวนั้นเสมอ · ยังเหลือทิป (บิลเก่าก่อนกติกา) = ตัดจากแถวอื่นแบบเดิม (JV ลงตัวที่ยอดบิล) ◂
const TIP_CUT_TYPES: ReadonlySet<string> = new Set(["CASH", "PROMPTPAY", "TRANSFER", "CARD"]);
function withoutTip<T extends { amountSatang: number; type?: string }>(payments: T[], tip: number): T[] {
  if (tip <= 0) return payments;
  const out = payments.map((p) => ({ ...p }));
  let rest = tip;
  for (const cashOnly of [true, false]) {
    for (let i = out.length - 1; i >= 0 && rest > 0; i--) {
      if (cashOnly !== TIP_CUT_TYPES.has(String(out[i].type ?? ""))) continue;
      const cut = Math.min(rest, out[i].amountSatang);
      out[i].amountSatang -= cut;
      rest -= cut;
    }
  }
  return out.filter((p) => p.amountSatang > 0);
}

/** ขาย POS สำเร็จ → post บัญชี (ผ่าน facade) */
export async function bridgePosSalePaid(
  sale: SaleForBridge,
  payments: { type: PosPayType; amountSatang: number; refSaleId?: string | null }[], // POS P2.9b ▸ refSaleId ของแถว DEPOSIT (แถว PosPayment ที่ consumer ส่งมา) ◂
  /** ยอดรวมของบรรทัดที่เป็นบริการ — แยกลงบัญชีรายได้ค่าบริการ (4030) · 0/ไม่ส่ง = ขายสินค้าทั้งบิล */
  serviceGrossSatang = 0,
  /** WO 4.2 (MAP §F.13) — บรรทัด + ลูกค้าของบิล · ไม่ส่ง = พฤติกรรมเดิม (ยอดรวมอย่างเดียว) */
  detail?: { lines?: SaleLineForBridge[]; customer?: SaleCustomerForBridge | null },
): Promise<{ posted: boolean; reason?: string; docId?: string }> {
  // POS P2.9b ▸ R3: ใบรับเงินมัดจำ (sourceModule POS_DEPOSIT) = Dr เงิน / Cr 2110 + Cr 2200 (ไม่ใช่รายได้) — ทางแยกอยู่ที่นี่ ไม่อยู่ในไฟล์คิว ◂
  if (sale.sourceModule === "POS_DEPOSIT") return bridgePosDepositReceipt(sale, payments, detail);
  // POS P2.9b ▸ R5: บิลที่ใช้มัดจำ (แถว DEPOSIT อ้างใบรับ) — ยอด/VAT ของมัดจำจาก APPLY ของบิล · ไม่มีแถวอ้างใบ = ไม่มี query (JV เดิมทุกไบต์) ◂
  const depositUse = payments.some((p) => p.type === "DEPOSIT" && p.refSaleId) ? await depositApplied(sale) : null;
  // POS P2.9b ▸ fix1 มติ 3 (hunt D2): ก่อนหัก VAT มัดจำ ต้องมี JV ของใบรับมัดจำแล้ว — ใบรับที่ยังไม่ลง (รับตอนไม่ผูกสมุด/คิวพลาด) = ลงแทนก่อน (แบบ refund-consumer F8) ◂
  if (depositUse) await ensureDepositReceiptsPosted(sale, payments);
  const gross = sale.grandTotalSatang;
  // TAXOPT F1 ▸ แถวชำระบัตรแลกบริการที่ระบุ: ภาษีออกไปแล้วตอนขายบัตร — Σ ยอด/ส่วนภาษีจาก USE ของบิล (ผ่าน member facade · บิลไม่มีแถว GIFT_CARD = ไม่มี query) ◂
  const svTender = payments.some((p) => p.type === "GIFT_CARD") ? await (await import("@/lib/modules/member")).giftCardServiceTenderOfSale(sale.tenantId, sale.id) : null;
  // POS P1.6 ▸ ค่าบริการเป็นบรรทัดหนึ่งของเอกสาร (Σ บรรทัด = ยอดบิล) · ทิปไม่ใช่รายได้ ⇒ หักออกจากขา Dr ให้ JV ลงตัวที่ยอดบิล ◂
  const serviceCharge = Math.max(0, sale.serviceChargeSatang ?? 0);
  const src0 = detail?.lines ?? [];
  const src: SaleLineForBridge[] =
    serviceCharge > 0 && src0.length > 0
      ? [...src0, { name: "ค่าบริการ", qty: 1, unitPriceSatang: serviceCharge, discountSatang: 0, lineTotalSatang: serviceCharge, itemId: null }]
      : src0;
  // POS P2.9 ▸ R9 (มติ 7): ทิปลงบัญชีพักทิป — ขา Dr = เงินที่รับเต็ม · Cr บัญชีพักทิปของค่าตั้ง POS · ไม่มีบัญชีในค่าตั้ง = ทางเดิม (ตัดทิปออก) + เตือน ops ◂
  const tipSatang = Math.max(0, sale.tipSatang ?? 0);
  const tipLedgerId = tipSatang > 0 ? await tipLedgerOf(sale) : null;
  const pays = tipLedgerId ? payments : withoutTip(payments, tipSatang);
  const buyer = snapshotBuyer(sale.taxInvoice);
  // ส่วนลดท้ายบิล = Σ บรรทัด − ยอดสุทธิ (เก็บที่หัวบิลใน PosSale.discountSatang รวมคูปองแล้ว)
  const lineSum = src.reduce((n, l) => n + l.qty * l.unitPriceSatang - l.discountSatang, 0);
  const billDiscount = lineSum - gross;
  const alloc =
    billDiscount > 0 ? allocateBillDiscount(src.map((l) => Math.max(0, l.lineTotalSatang)), billDiscount) : src.map(() => 0);
  // ส่งบรรทัดเฉพาะบิลที่ "เกลี่ยแล้วลงตัว" — บิลแปลก (ยอดติดลบ/ส่วนลดเกิน) ถอยไปเส้นเดิมแทนที่จะถูกปฏิเสธ
  // ACC T1.8 ▸ บิลที่มีบรรทัดไม่ใช่มาตรฐาน: เกลี่ยส่วนลดระดับบิลด้วยตัวคิดเดียวกับ createSale (เก็บแทนลดไม่ได้ · ค่าบริการรับส่วนที่เกิน) + ส่งชนิดต่อบรรทัด ·
  //   บิลอื่น = เกลี่ยแบบเดิมทุกไบต์ ◂
  const t18 = src0.some((l) => treatmentOf(l.vatTreatment) !== "STANDARD");
  const t18Split = t18 ? splitBillVat({ lines: src0.map((l) => ({ lineTotalSatang: l.lineTotalSatang, treatment: l.vatTreatment })), serviceChargeSatang: serviceCharge, grandTotalSatang: gross, rateBp: 0 }) : null;
  const lines =
    t18Split && gross > 0 && billDiscount >= 0 && t18Split.unallocatedDiscount === 0
      ? src.map((l, i) => {
          const net = i < src0.length ? t18Split.nets[i]! : t18Split.serviceChargeNet;
          return {
            itemId: l.itemId,
            name: l.name,
            qty: l.qty,
            unitPriceSatang: l.unitPriceSatang,
            discountSatang: l.qty * l.unitPriceSatang - net,
            vatTreatment: i < src0.length ? treatmentOf(l.vatTreatment) : "STANDARD",
          };
        })
      : src.length > 0 && gross > 0 && billDiscount >= 0
      ? src.map((l, i) => ({
          itemId: l.itemId,
          name: l.name,
          qty: l.qty,
          unitPriceSatang: l.unitPriceSatang,
          discountSatang: l.discountSatang + alloc[i],
        }))
      : undefined;

  // POS P2.1 ▸ ชื่อช่องทาง = ผู้ติดต่อของลูกหนี้แพลตฟอร์ม + memo ค่าคอมฯ (อ่านเฉพาะบิลที่มี PLATFORM/ค่าคอมฯ — บิลอื่นไม่มี query เพิ่ม) ◂
  const commission = Math.max(0, sale.channelCommissionSatang ?? 0);
  const commissionVat = Math.max(0, sale.channelCommissionVatSatang ?? 0);
  const needsChannel = pays.some((p) => p.type === "PLATFORM") || (commission + commissionVat > 0 && !!sale.channelPayout);
  const channelName = needsChannel ? await saleChannelName(prisma, sale.tenantId, sale.channelId, sale.channelCode) : null;
  // POS P3.6 ▸ R5 R7: ผู้ติดต่อของบิล = บริษัท (customerPartyId) ก่อนสมาชิก · บิลวางบิล = onAccount {partyId, dueDate, termDays} จาก creditTerms ◂
  const p36Credit = sale.customerPartyId && pays.some((p) => p.type === "ON_ACCOUNT") ? creditTermsOf(sale.creditTerms) : null;
  const p36Customer = sale.customerPartyId ? { partyId: sale.customerPartyId, name: buyer?.name ?? null } : null;
  const res = await p36RetryOnceOnUnique(true, () => applyExternalSale({ // POS P5.1 ▸ MA11 (F11): ลองซ้ำ 1 ครั้งเมื่อชน unique ทุกบิล (เดิมเฉพาะบิลวางบิล) — ผู้ชนะ commit JV PosSale#<id>#PAID แล้ว ⇒ รอบสองเห็น "ลงแล้ว" ◂ // POS P3.6 ▸ บิลวางบิล: ชน unique (คิวสองตัวลง JV/ผู้ติดต่อพร้อมกัน) = ลองซ้ำ 1 ครั้ง (ทุกขั้น idempotent) · บิลอื่นเดิมทุกไบต์ ◂
    tenantId: sale.tenantId,
    sourceSystemId: sale.systemId,
    refId: sale.id,
    occurredAt: sale.paidAt ?? sale.createdAt,
    ...(channelName ? { channelName } : {}),
    grossSatang: gross,
    // clamp: ส่วนลดท้ายบิลอาจทำให้ยอดบริการ (ก่อนลด) มากกว่ายอดสุทธิ — กันไม่ให้เกินทั้งบิล
    serviceGrossSatang: Math.min(serviceGrossSatang, gross),
    payMethods: pays.map((p) => ({ channel: channelOf(p.type), amountSatang: p.amountSatang })),
    ...(tipLedgerId ? { tip: { satang: tipSatang, ledgerId: tipLedgerId } } : {}), // POS P2.9 ▸ R9 ◂
    lines,
    customer: p36Customer ?? detail?.customer ?? undefined, // POS P3.6 ▸ R5 ◂
    ...(p36Credit && sale.customerPartyId ? { onAccount: { partyId: sale.customerPartyId, dueDate: p36Credit.dueDate, termDays: p36Credit.termDays } } : {}), // POS P3.6 ▸ R7 ◂
    receiptNo: sale.receiptNo ?? null,
    // POS P1.13 ▸ R2: บิลที่มีผู้ซื้อขอใบกำกับเต็มรูป → เอกสาร TAX_INVOICE แทน ABB (GL เดิม) ◂
    ...(buyer ? { buyer: { kind: buyer.kind, name: buyer.name, taxId: buyer.taxId ?? "" /* ACC T2.11: ไม่มีเลข = "" ◂ */, branchCode: buyer.branchCode, address: buyer.address, email: buyer.email } } : {}),
    ...(depositUse ? { depositVatSatang: depositUse.vatSatang, depositGrossSatang: depositUse.satang } : {}), // POS P2.9b ▸ R5 มติ 1 15 ◂
    ...(svTender && svTender.grossSatang > 0 ? { storedValueVatSatang: svTender.vatSatang, storedValueGrossSatang: svTender.grossSatang, ...(svTender.noVatSatang > 0 ? { storedValueNoVatSatang: svTender.noVatSatang } : {}) } : {}), // TAXOPT F1 ◂ · TAXOPT2 ◂
  })); // POS P3.6 ◂
  if (buyer && res.fullTaxInvoice && res.docId) await recordPayTimeTaxInvoice(sale, res.docId);
  // follow-up 3: มีผู้ซื้อแต่สมุดออกใบเต็มรูปไม่ได้ตอนลงบัญชี (ไม่ผูก/ไม่จด VAT/ปิดใบอย่างย่อ/ไม่มีเลขภาษี) — เส้นเดิมทำงานแล้ว · เตือน ops (ไม่มีข้อมูลผู้ซื้อ)
  //   reviewer N5: แยกข้อความตาม res.reason — สมุดออกไม่ได้ (ไม่ผูก/ไม่มีเหตุผล) กับ บรรทัดถูกปฏิเสธ (เอกสารไม่เกิด)
  else if (buyer) {
    // POS P2.14 ▸ ACC-2 (P5): reason "other-book" = บิลอยู่ในสมุดเล่มอื่น (ผูก POS ใหม่หลังขาย) — ไม่ใช่บรรทัดถูกปฏิเสธ/สมุดออกไม่ได้ ⇒ ไม่ขึ้น WARN ข้อความผิด ◂
    // POS P3.6 ▸ F2: บิลวางบิลที่ได้ใบแจ้งหนี้ (= ใบกำกับของบิล · W23) ไม่ใช่ "สมุดออกไม่ได้" ⇒ ไม่เตือน ◂
    if (res.reason !== "other-book" && !(p36Credit && res.creditInvoice)) {
      const linesRejected = !!res.reason && res.reason !== "unlinked" && !res.docId;
      const msg = linesRejected
        ? `บิล POS ${sale.id}: มีคำขอใบกำกับเต็มรูปแต่บรรทัดถูกปฏิเสธตอนลงบัญชี — ไม่เกิดเอกสาร (เงินเข้า GL ตามปกติ)`
        : `บิล POS ${sale.id}: มีคำขอใบกำกับเต็มรูปแต่สมุดบัญชีออกไม่ได้ตอนลงบัญชี — ออกเอกสารตามเส้นเดิม`;
      await logOps("WARN", "pos.taxInvoice", msg, { tenantId: sale.tenantId }).catch(() => undefined);
    }
  }
  // บรรทัดถูกปฏิเสธ (ยอดไม่ตรง/ข้อมูลเพี้ยน) — เงินยังเข้า GL ตามปกติ · เตือนเป็นภาษาไทย **ห้ามมีข้อมูลลูกค้าใน log** · POS P2.14 ▸ ACC-2: other-book ไม่ใช่การปฏิเสธ ◂
  if (lines && res.reason && res.reason !== "unlinked" && res.reason !== "other-book" && !res.docId)
    console.warn(`[บัญชี] บิล POS ${sale.id}: ไม่บันทึกบรรทัดสินค้าเข้าบัญชี — ${res.reason}`);
  // POS P2.1 ▸ R7: ค่าคอมฯ ช่องทาง = JV แยก (คีย์ PosSale#<id>#COMMISSION) หลัง PAID ในขั้นเดียวกันของคิว ·
  //   ล้ม = โยน ⇒ คิวลองใหม่ (PAID ข้ามด้วยคีย์ของตัวเอง) · ไม่ผูกสมุด = จบเงียบ (snapshot อยู่บนบิล) ◂
  await postSaleCommission(sale, channelName);
  return res;
}

// ═══════ POS P2.9b ▸ มัดจำของ POS (R3 R5 R8) — ผ่าน facade บัญชีเท่านั้น · ไม่ผูกสมุด = จบเงียบ (มัดจำยังใช้ได้) ◂ ═══════
const depositChannel = (t: PosPayType): "CASH" | "TRANSFER" | "PROMPTPAY" => (t === "CASH" ? "CASH" : t === "PROMPTPAY" ? "PROMPTPAY" : "TRANSFER");
/** Σ ยอด/VAT ของ APPLY ของบิลนี้ (มัดจำที่ใช้ · VAT ออกไปแล้วตอนรับมัดจำ) */
async function depositApplied(sale: SaleForBridge): Promise<{ satang: number; vatSatang: number }> {
  const s = await prisma.posDepositTxn.aggregate({ where: { tenantId: sale.tenantId, saleId: sale.id, type: "APPLY" }, _sum: { satang: true, vatSatang: true } });
  return { satang: s._sum.satang ?? 0, vatSatang: s._sum.vatSatang ?? 0 };
}
/** fix1 มติ 3: ใบรับมัดจำที่บิลนี้อ้างแต่ยังไม่มี JV (posSalePosted = false) → ลง JV ใบรับก่อน (idempotent ต่อคีย์ PosSale#<ใบรับ>#PAID · ไม่ผูกสมุด = null ข้าม) */
async function ensureDepositReceiptsPosted(sale: SaleForBridge, payments: { type: PosPayType; refSaleId?: string | null }[]): Promise<void> {
  const refs = [...new Set(payments.filter((p) => p.type === "DEPOSIT" && p.refSaleId).map((p) => p.refSaleId!))];
  for (const id of refs) {
    if ((await posSalePosted({ tenantId: sale.tenantId, sourceSystemId: sale.systemId, refId: id })) !== false) continue;
    const r = await prisma.posSale.findFirst({ where: { id, tenantId: sale.tenantId, sourceModule: "POS_DEPOSIT", docType: "SALE" }, include: { payments: true, lines: { orderBy: { id: "asc" } } } });
    if (!r) continue;
    await bridgePosDepositReceipt(r, r.payments, { lines: r.lines.map((l) => ({ name: l.name, qty: l.qty, unitPriceSatang: l.unitPriceSatang, discountSatang: l.discountSatang, lineTotalSatang: l.lineTotalSatang, itemId: l.itemId })) });
  }
}
/** R3 — ใบรับเงินมัดจำ → applyExternalDepositReceipt (คีย์ PosSale#<ใบรับ>#PAID · เอกสาร DEPOSIT_RECEIPT) · VAT = VAT ของมัดจำ (= vatSatang ของใบรับ) */
async function bridgePosDepositReceipt(
  sale: SaleForBridge,
  payments: { type: PosPayType; amountSatang: number }[],
  detail?: { lines?: SaleLineForBridge[]; customer?: SaleCustomerForBridge | null },
): Promise<{ posted: boolean; reason?: string; docId?: string }> {
  const dep = await prisma.posDeposit.findFirst({ where: { tenantId: sale.tenantId, receiptSaleId: sale.id }, select: { vatSatang: true } });
  return applyExternalDepositReceipt({
    tenantId: sale.tenantId,
    sourceSystemId: sale.systemId,
    refId: sale.id,
    occurredAt: sale.paidAt ?? sale.createdAt,
    grossSatang: sale.grandTotalSatang,
    vatSatang: dep?.vatSatang ?? sale.vatSatang ?? 0,
    payMethods: payments.map((p) => ({ channel: depositChannel(p.type), amountSatang: p.amountSatang })),
    receiptNo: sale.receiptNo ?? null,
    lineName: detail?.lines?.[0]?.name,
    customer: detail?.customer ?? undefined,
  });
}
/** R8 — ใบคืนเงินมัดจำ (REFUND ของใบรับ) → applyExternalDepositRefund (Dr 2110 + Dr 2200 / Cr เงิน · ใบลดหนี้อ้าง DEPOSIT_RECEIPT) · VAT = REFUND txn */
export async function bridgePosDepositRefunded(
  refund: { id: string; tenantId: string; systemId: string; grandTotalSatang: number; paidAt: Date | null; createdAt: Date; receiptNo: string | null; note: string | null; vatSatang: number },
  receiptSaleId: string,
  payments: { type: PosPayType; amountSatang: number }[],
): Promise<{ posted: boolean; reason?: string; docId?: string }> {
  const t = await prisma.posDepositTxn.findFirst({ where: { tenantId: refund.tenantId, saleId: refund.id, type: "REFUND" }, select: { vatSatang: true } });
  return applyExternalDepositRefund({
    tenantId: refund.tenantId,
    sourceSystemId: refund.systemId,
    refId: refund.id,
    receiptRefId: receiptSaleId,
    occurredAt: refund.paidAt ?? refund.createdAt,
    grossSatang: refund.grandTotalSatang,
    vatSatang: t?.vatSatang ?? refund.vatSatang,
    payMethods: payments.map((p) => ({ channel: depositChannel(p.type), amountSatang: p.amountSatang })),
    docNo: refund.receiptNo,
    reason: refund.note,
  });
}
// ◂ POS P2.9b

/** POS P2.9 ▸ R9: บัญชีพักทิปของค่าตั้ง POS (ณ ตอนลงบัญชี) — ไม่มี = null (ทางเดิม: ตัดทิปออกจากขา Dr + เตือน ops) ◂ */
async function tipLedgerOf(sale: SaleForBridge): Promise<string | null> {
  const sys = await prisma.appSystem.findFirst({ where: { id: sale.systemId, tenantId: sale.tenantId }, select: { settings: true } });
  const ledgerId = parsePosPaymentSettings(sys?.settings).tip.ledgerAccountId;
  if (!ledgerId) await logOps("WARN", "pos.tip", `บิล POS ${sale.id}: มีทิปแต่จุดขายไม่มีบัญชีพักทิป — ลงบัญชีแบบตัดทิปออก (ทิปไม่เข้าหนี้สิน)`, { tenantId: sale.tenantId }).catch(() => undefined);
  return ledgerId;
}

// POS P2.1 ▸ fix round 1 (รีวิว F1 F4) — ขั้นค่าคอมฯ ของบิล (ตัวเดียว · ใช้ทั้งคิวปิดบิล ตัวซ่อมของบิลที่คืนแล้ว และตัวรับคืนเงิน) ◂
//   ไม่มีค่าคอมฯ/ไม่มี payout = ไม่มี query เลย (บิลอื่นทุกใบเหมือนเดิมทุกไบต์)
//   F4: อ่านสถานะบิลซ้ำ 1 ครั้งก่อนลง — VOIDED = ข้าม (ตัวกลับรายการของคิว void เป็นผู้เขียนคนเดียว)
//   F1: facade ลงเฉพาะเมื่อมี JV PAID ของบิลแล้ว · มี COMMISSION แล้ว = "already" (idempotent ต่อคีย์)
async function postSaleCommission(sale: SaleForBridge, channelName: string | null): Promise<void> {
  const commission = Math.max(0, sale.channelCommissionSatang ?? 0);
  const commissionVat = Math.max(0, sale.channelCommissionVatSatang ?? 0);
  if (commission + commissionVat <= 0 || !sale.channelPayout) return;
  const cur = await prisma.posSale.findFirst({ where: { id: sale.id, tenantId: sale.tenantId }, select: { status: true } });
  if (!cur || cur.status === "VOIDED") return;
  await applyExternalChannelCommission({
    tenantId: sale.tenantId,
    sourceSystemId: sale.systemId,
    refId: sale.id,
    occurredAt: sale.paidAt ?? sale.createdAt,
    commissionSatang: commission,
    commissionVatSatang: commissionVat,
    payout: sale.channelPayout,
    channelName: channelName ?? "",
    receiptNo: sale.receiptNo ?? null,
  });
}

/**
 * POS P2.1 ▸ fix round 1 (รีวิว F1) — ลง JV ค่าคอมฯ ที่ขาดของบิลที่มี JV ขาย (PAID) แล้ว ◂
 * ผู้เรียก: ตัวรับคืนเงิน (ก่อน COMMISSION_REFUNDED) + คิวปิดบิลของบิลที่สถานะ REFUNDED แล้ว (ทางลองใหม่ซ่อมตัวเอง)
 * idempotent ต่อ PosSale#<saleId>#COMMISSION · ไม่มี PAID = ไม่ลง · ล้ม = โยน (ผู้เรียกให้คิวลองใหม่)
 */
export async function bridgePosSaleCommission(sale: SaleForBridge): Promise<void> {
  const commission = Math.max(0, sale.channelCommissionSatang ?? 0);
  const commissionVat = Math.max(0, sale.channelCommissionVatSatang ?? 0);
  if (commission + commissionVat <= 0 || !sale.channelPayout) return;
  const channelName = await saleChannelName(prisma, sale.tenantId, sale.channelId, sale.channelCode);
  await postSaleCommission(sale, channelName);
}

/**
 * POS P1.13 (R2 · มติ 12) — ใบกำกับเต็มรูปตอนชำระเกิดแล้ว: ผูก PosSale.taxInvoiceDocId + event pos.sale.taxInvoiceIssued ในธุรกรรมเดียว
 * เขียนเฉพาะครั้งแรก (taxInvoiceDocId ยังว่าง) ⇒ consumer เล่นซ้ำกี่รอบก็ไม่มี event/ค่าใหม่ · คีย์ event ต่อบิลกันซ้ำอีกชั้น
 */
async function recordPayTimeTaxInvoice(sale: SaleForBridge, docId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const n = await tx.posSale.updateMany({ where: { id: sale.id, tenantId: sale.tenantId, taxInvoiceDocId: null }, data: { taxInvoiceDocId: docId } });
    if (n.count !== 1) return;
    await emitOutbox(tx, {
      tenantId: sale.tenantId,
      type: "pos.sale.taxInvoiceIssued",
      idempotencyKey: `pos.sale.taxInvoiceIssued:${sale.id}`,
      systemId: sale.systemId,
      unitId: sale.unitId ?? null,
      payload: { tenantId: sale.tenantId, saleId: sale.id, docId, unitId: sale.unitId ?? null, via: "PAY" },
    });
  });
}

/** void บิล POS → กลับรายการบัญชี (ผ่าน facade) */
export async function bridgePosSaleVoided(sale: {
  id: string;
  tenantId: string;
  systemId: string;
}): Promise<{ posted: boolean }> {
  const res = await reverseExternalSale({
    tenantId: sale.tenantId,
    sourceSystemId: sale.systemId,
    refId: sale.id,
  });
  // POS P3.6 ▸ fix2 H3: บิลวางบิลที่ใบแจ้งหนี้ยกเลิกไม่ได้ (มีรับชำระเข้ามาหลัง void commit) — JV กลับแล้วแต่ใบยังค้าง/จ่ายแล้ว ⇒ เตือน ops ให้นักบัญชีจัดการ ·
  //   ไม่โยนให้คิวลองใหม่ (ลองกี่ครั้งก็ยกเลิกไม่ได้) · บิลอื่นไม่มีใบนี้ ⇒ ไม่มีอะไรเกิด ◂
  if (!res.docVoided) {
    const inv = await posCreditInvoiceState({ tenantId: sale.tenantId, sourceSystemId: sale.systemId, refId: sale.id });
    if (inv && inv.status !== "VOIDED")
      await logOps("WARN", "pos.credit.void_unposted", `บิล POS ${sale.id} (วางบิล) ถูกยกเลิกแต่ใบแจ้งหนี้ยกเลิกไม่ได้ (มีรับชำระแล้ว) — ให้นักบัญชีออกใบลดหนี้/คืนเงินในระบบบัญชี`, { tenantId: sale.tenantId, detail: JSON.stringify({ saleId: sale.id, docId: inv.docId }) }).catch(() => undefined);
  }
  return res; // ◂ POS P3.6
}

// POS P1.8 ▸ ใบคืนเงิน (docType REFUND) → ใบลดหนี้ + กลับรายการตามสัดส่วน (ผ่าน facade · REVIEW #6) ◂
//   บรรทัดของใบคืนมียอด "หลังเกลี่ยส่วนลดแล้ว" อยู่แล้ว (unitPrice × qty − discount = lineTotal) + บรรทัดค่าบริการของใบคืน
//   ⇒ Σ บรรทัด = grandTotal ของใบคืนเป๊ะ · ยอดบริการ = บรรทัดที่บรรทัดเดิมเป็นบริการ (กลับ 4030 ตามสัดส่วน)
export async function bridgePosSaleRefunded(
  refund: { id: string; tenantId: string; systemId: string; grandTotalSatang: number; serviceChargeSatang: number; paidAt: Date | null; createdAt: Date; receiptNo: string | null; note: string | null; vatSatang?: number },
  saleId: string,
  lines: SaleLineForBridge[],
  payments: { type: PosPayType; amountSatang: number }[],
  serviceGrossSatang: number,
  /** POS P2.1 ▸ ชื่อช่องทาง — แถว PLATFORM ของใบคืนลดลูกหนี้ของผู้ติดต่อนี้ (ไม่ส่ง = เดิม) ◂ */
  channelName?: string | null,
  /** POS P2.9b ▸ fix4 มติ 2: บิลเดิมจ่ายด้วยมัดจำ (แถว DEPOSIT อ้างใบรับ) — VAT ของใบคืนใช้ตามที่ส่งแม้สมุดเลิกจด VAT (ไม่ส่ง = เดิม) ◂ */
  depositPaid?: boolean,
): Promise<{ posted: boolean; reason?: string; docId?: string }> {
  // TAXOPT F1 ▸ ส่วนที่คืนเข้าบัตรแลกบริการที่ระบุ (ภาษีของส่วนนั้นกลับไปค้างกับบัตร) — ใบคืนไม่มีแถว GIFT_CARD = ไม่มี query ◂
  const svBack = payments.some((p) => p.type === "GIFT_CARD") ? await (await import("@/lib/modules/member")).giftCardServiceRestoreOfRefund(refund.tenantId, refund.id) : null;
  const sc = Math.max(0, refund.serviceChargeSatang);
  const src: SaleLineForBridge[] = sc > 0 ? [...lines, { name: "ค่าบริการ", qty: 1, unitPriceSatang: sc, discountSatang: 0, lineTotalSatang: sc, itemId: null }] : lines;
  return applyExternalRefund({
    tenantId: refund.tenantId,
    sourceSystemId: refund.systemId,
    refId: refund.id,
    saleRefId: saleId,
    occurredAt: refund.paidAt ?? refund.createdAt,
    grossSatang: refund.grandTotalSatang,
    serviceGrossSatang: Math.min(Math.max(0, serviceGrossSatang), refund.grandTotalSatang),
    payMethods: payments.map((p) => ({ channel: channelOf(p.type), amountSatang: p.amountSatang })),
    // ACC T1.8 ▸ ชนิด VAT ต่อบรรทัด (บรรทัดค่าบริการ = มาตรฐาน) · ใบคืนของบิลเก่า = ไม่มีชนิด = ทางเดิม ◂
    lines: src.map((l) => ({ itemId: l.itemId, name: l.name, qty: l.qty, unitPriceSatang: l.unitPriceSatang, discountSatang: l.discountSatang, ...(l.vatTreatment ? { vatTreatment: l.vatTreatment } : {}) })),
    docNo: refund.receiptNo,
    reason: refund.note,
    ...(channelName ? { channelName } : {}), // POS P2.1 ◂
    // POS P1.16 ▸ R5b(a): VAT ของใบคืน (P1.8 F6 · Σ ใบคืน = VAT บิล) ไปที่ JV + ใบลดหนี้ ไม่ถอดใหม่จากยอด ◂
    ...(typeof refund.vatSatang === "number" ? { vatSatang: refund.vatSatang } : {}),
    ...(depositPaid ? { depositPaid: true } : {}), // POS P2.9b ▸ fix4 มติ 2 ◂
    ...(svBack && svBack.grossSatang > 0 ? { storedValueGrossSatang: svBack.grossSatang, storedValueVatSatang: svBack.vatSatang } : {}), // TAXOPT F1 ◂
  });
}

// POS P3.6 ▸ R7: creditTerms ของบิล (Json · เขียนครั้งเดียวที่ createSale) → {dueDate, termDays} · ผิดรูป = วันครบกำหนด = วันขาย (facade ใช้วันไทยของ occurredAt) ◂
function creditTermsOf(v: Prisma.JsonValue | null | undefined): { dueDate: string; termDays: number } {
  const o = v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  return {
    dueDate: typeof o.dueDate === "string" ? o.dueDate : "",
    termDays: typeof o.termDays === "number" && Number.isInteger(o.termDays) ? o.termDays : 0,
  };
}

// POS P3.6 ▸ บิลวางบิล (ON_ACCOUNT) ลงบัญชีหลายชั้น (ผู้ติดต่อ · JV · ใบแจ้งหนี้) — สองคิวที่ระบายพร้อมกันอาจชน unique (P2002) ที่ JV/ผู้ติดต่อ ·
//   ผู้ชนะ commit แล้ว ⇒ ลองซ้ำ 1 ครั้งเห็นของที่มีแล้ว (ทุกขั้น idempotent) · ชนอีก/ล้มแบบอื่น = โยน (คิวลองใหม่) · on=false = เรียกครั้งเดียวเหมือนเดิม ◂
async function p36RetryOnceOnUnique<T>(on: boolean, fn: () => Promise<T>): Promise<T> {
  if (!on) return fn();
  try {
    return await fn();
  } catch (e) {
    if ((e as { code?: unknown } | null)?.code !== "P2002") throw e;
    return fn();
  }
}
