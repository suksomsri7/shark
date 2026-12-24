// ACC T6.5 (เลน 2) — สกุลเงินต่างประเทศบนเอกสาร: แปลงร่าง · คัดลอกตอนแปลงเอกสาร · คำเตือนตอนออก · รับ/จ่ายชำระ · ยอดค้าง ณ สิ้นงวด
// design note ledger/wo-notes/T6.5.md · ตัวคิดล้วนอยู่ fx-shared.ts
//
// หลัก: ฟิลด์เงินเดิมของเอกสาร/บรรทัด/รายการชำระ = บาทเสมอ ⇒ ลงบัญชี รายงานภาษี ภ.พ.30 หัก ณ ที่จ่าย งบ ใช้ตัวอ่านเดิม
//   ร่างที่มีสกุลเงิน: ผู้เรียก (ฟอร์ม · REST) บันทึกราคาตามที่ผู้ใช้กรอก (สกุลเอกสาร) ผ่าน create/updateDocument ตามปกติ
//   แล้วเรียก `applyDocFx` ในทันที ⇒ ย้ายตัวเลขที่กรอกไปช่อง fc* และคิดบาทใหม่จากอัตรา (คิด VAT เป็นบาทด้วย computeTotals เดิม)
import { tenantDb } from "@/lib/core/db";
import type { Prisma } from "@prisma/client";
import { resolveBookSettings } from "@/lib/core/settings";
import { ACCOUNT_SETTING_KEYS } from "@/lib/core/settings/defs/account";
import { legalWarning, type LegalWarning } from "@/lib/core/settings/legal/warnings";
import { computeTotals, lineAmount } from "./totals";
import { bkkYmd, loadBookLegal, legalValueFrom } from "./legal-values";
import { getSettings, liveCreditTotalInTx, vatRegisteredForDoc } from "./service";
import {
  FX_RATE_SOURCES,
  FX_RATE_SOURCE_LABEL_TH,
  fcToSatang,
  fxSettlement,
  normCurrency,
  rateMicro,
  rateText,
  satangToFc,
  fcText,
  type FxRateSource,
} from "./fx-shared";
const dbOf = (c: { tenantId: string; systemId?: string }) => tenantDb(c) as unknown as Prisma.TransactionClient; // fitness F5.1 ▸ ไม่ใช้ prisma ดิบในโมดูล ◂

type Ctx = { tenantId: string; systemId: string };
type Db = Prisma.TransactionClient;

export type FxInput = {
  currency: string | null;
  rate?: string | number | null;
  /** YYYY-MM-DD */
  rateDate?: string | null;
  rateSource?: FxRateSource | null;
  rateBank?: string | null;
};

export type FxSettings = { rateSource: FxRateSource; bankName: string };

export async function loadFxSettings(ctx: Ctx): Promise<FxSettings> {
  const r = await resolveBookSettings({ tenantId: ctx.tenantId }, [ACCOUNT_SETTING_KEYS.fxRateSource, ACCOUNT_SETTING_KEYS.fxBankName], ctx.systemId);
  const src = String(r[ACCOUNT_SETTING_KEYS.fxRateSource]?.value ?? "BOT_REF");
  return {
    rateSource: (FX_RATE_SOURCES as readonly string[]).includes(src) ? (src as FxRateSource) : "BOT_REF",
    bankName: String(r[ACCOUNT_SETTING_KEYS.fxBankName]?.value ?? ""),
  };
}

/** ACC T6 Job 0 ข้อ 1 ▸ ร้าน "ใช้สกุลต่างประเทศ" = ตั้งแหล่งอัตราไว้เอง หรือมีเอกสารสกุลต่างประเทศแล้วอย่างน้อย 1 ใบ */
export async function fxConfigured(ctx: Ctx): Promise<boolean> {
  const r = await resolveBookSettings({ tenantId: ctx.tenantId }, [ACCOUNT_SETTING_KEYS.fxRateSource], ctx.systemId);
  const src = r[ACCOUNT_SETTING_KEYS.fxRateSource]?.source;
  if (src && src !== "FALLBACK" && src !== "TEMPLATE") return true;
  const one = await dbOf(ctx).accountDocument.findFirst({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, currency: { not: null } }, select: { id: true } });
  return !!one;
}

/**
 * อนาคต: ฟีดอัตราอัตโนมัติ (ธปท./ธนาคาร) — ตอนนี้ไม่มีตัวที่เปิดใช้ (ไม่ดึงจากอินเทอร์เน็ต) · อัตรากรอกมือเท่านั้น
 * ตัวที่ลงทะเบียนต้องคืนอัตรา "ของวันนั้น" ตามแหล่งที่ร้านเลือก (ป.132/2548 ข้อ 5)
 */
export interface FxRateProvider {
  readonly id: string;
  readonly source: FxRateSource;
  rateFor(currency: string, ymd: string): Promise<{ rate: string; rateDate: string } | null>;
}
const PROVIDERS: FxRateProvider[] = [];
export function registerFxRateProvider(p: FxRateProvider): void {
  PROVIDERS.push(p);
}
export async function suggestFxRate(currency: string, ymd: string, source: FxRateSource): Promise<{ rate: string; rateDate: string; provider: string } | null> {
  for (const p of PROVIDERS.filter((x) => x.source === source)) {
    const r = await p.rateFor(currency, ymd).catch(() => null);
    if (r) return { ...r, provider: p.id };
  }
  return null;
}

const ymdToDate = (ymd: string) => new Date(`${ymd}T00:00:00+07:00`);

/** ตรวจ/ปรับ FxInput → ค่าที่เก็บ (ไม่มีสกุล = null) */
export function parseFxInput(fx: FxInput | null | undefined, fallbackDate: Date, settings: FxSettings): { ok: true; value: null | { currency: string; micro: bigint; rateDate: Date; rateSource: FxRateSource; rateBank: string | null } } | { ok: false; reason: string } {
  if (!fx) return { ok: true, value: null };
  const currency = normCurrency(fx.currency);
  if (!currency) {
    if (fx.currency && String(fx.currency).trim().toUpperCase() !== "THB") return { ok: false, reason: "รหัสสกุลเงินต้องเป็นตัวอักษร 3 ตัว (ISO 4217) เช่น USD" };
    return { ok: true, value: null };
  }
  const micro = rateMicro(fx.rate);
  if (!micro) return { ok: false, reason: `กรุณาใส่อัตราแลกเปลี่ยน (บาทต่อ 1 ${currency}) มากกว่า 0 ทศนิยมไม่เกิน 6 ตำแหน่ง` };
  if (fx.rateDate && !/^\d{4}-\d{2}-\d{2}$/.test(fx.rateDate)) return { ok: false, reason: "วันที่ของอัตราต้องเป็น YYYY-MM-DD" };
  const rateSource = fx.rateSource && (FX_RATE_SOURCES as readonly string[]).includes(fx.rateSource) ? fx.rateSource : settings.rateSource;
  const rateBank = rateSource === "BANK_BUY" ? (fx.rateBank?.trim() || settings.bankName || null) : null;
  return { ok: true, value: { currency, micro, rateDate: fx.rateDate ? ymdToDate(fx.rateDate) : fallbackDate, rateSource, rateBank } };
}

/** อ่านค่า FX ของเอกสาร (null = บาท) */
export function docFxOf(d: { currency: string | null; fxRate: Prisma.Decimal | string | number | null }): { currency: string; micro: bigint } | null {
  const currency = normCurrency(d.currency);
  if (!currency || d.fxRate === null || d.fxRate === undefined) return null;
  const micro = rateMicro(String(d.fxRate));
  return micro ? { currency, micro } : null;
}

/**
 * แปลงร่างให้เป็นสกุลเงิน `fx` — บรรทัดที่เพิ่งบันทึกถือเป็นสกุลเอกสาร (ตามที่ผู้ใช้กรอก)
 * - fx = null → เอกสารบาท (ล้าง fc*) · "keep" → ใช้สกุล/อัตราเดิมของร่าง (ร่างบาท = ไม่ทำอะไร)
 * - DRAFT เท่านั้น
 */
export async function applyDocFx(ctx: Ctx, docId: string, fx: FxInput | null | "keep", db: Db = dbOf(ctx), opts: { freshDiscount?: boolean } = {}): Promise<{ ok: true; fx: null | { currency: string; rate: string } } | { ok: false; reason: string }> {
  const doc = await db.accountDocument.findFirst({
    where: { id: docId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { id: true, status: true, docType: true, issueDate: true, vatMode: true, vatRounding: true, discountAmount: true, fcDiscountAmount: true, depositDeducted: true, whtAmount: true, currency: true, fxRate: true, fxRateDate: true, fxRateSource: true, fxRateBank: true, lines: { orderBy: { sortOrder: "asc" }, select: { id: true, qty: true, unitPrice: true, discount: true, vatRateBp: true, fcUnitPrice: true, fcDiscount: true } } },
  });
  if (!doc) return { ok: false, reason: "ไม่พบเอกสาร" };
  if (doc.status !== "DRAFT") return { ok: false, reason: "เปลี่ยนสกุลเงิน/อัตราได้เฉพาะเอกสารร่าง" };
  const fxSettings = await loadFxSettings(ctx);
  let input: FxInput | null;
  if (fx === "keep") {
    if (!doc.currency) return { ok: true, fx: null };
    input = { currency: doc.currency, rate: doc.fxRate?.toString() ?? null, rateDate: doc.fxRateDate ? bkkYmd(doc.fxRateDate) : null, rateSource: (doc.fxRateSource as FxRateSource | null) ?? null, rateBank: doc.fxRateBank };
  } else input = fx;
  const parsed = parseFxInput(input, doc.issueDate, fxSettings);
  if (!parsed.ok) return parsed;
  const v = parsed.value;
  if (!v) {
    if (doc.currency) {
      // กลับเป็นบาท: บรรทัดที่แปลงแล้ว (มี fc) คงราคาบาทที่คิดไว้ · บรรทัดใหม่ = ตามที่กรอก (บาท)
      await db.accountDocument.update({ where: { id: doc.id }, data: { currency: null, fxRate: null, fxRateDate: null, fxRateSource: null, fxRateBank: null, fcSubTotal: null, fcDiscountAmount: null, fcVatAmount: null, fcGrandTotal: null } });
      await db.accountDocumentLine.updateMany({ where: { documentId: doc.id }, data: { fcUnitPrice: null, fcDiscount: null, fcAmount: null } });
    }
    return { ok: true, fx: null };
  }
  const settings = await getSettings(ctx.tenantId, ctx.systemId);
  const vatRegistered = vatRegisteredForDoc(settings.vatRegistered, doc.docType);
  // บรรทัดที่เพิ่งบันทึก (fc ว่าง) = ราคาที่กรอกเป็นสกุลเอกสาร · บรรทัดที่แปลงแล้ว = ใช้ราคาต่างประเทศเดิม (เปลี่ยนอัตรา = คิดบาทใหม่)
  const fresh = doc.lines.some((l) => l.fcUnitPrice === null);
  const fcLines = doc.lines.map((l) => ({ id: l.id, description: "", qty: Number(l.qty), unitPrice: fresh ? l.unitPrice : (l.fcUnitPrice ?? 0), discount: fresh ? l.discount : (l.fcDiscount ?? 0), vatRateBp: l.vatRateBp }));
  const bahtLines = fcLines.map((l) => ({ ...l, unitPrice: fcToSatang(l.unitPrice, v.micro), discount: fcToSatang(l.discount ?? 0, v.micro) }));
  // ส่วนลดท้ายบิล: ผู้เรียกบอกว่าเพิ่งกรอกใหม่ไหม (ไม่บอก = ตามบรรทัด) · ไม่ใหม่ = ใช้ยอดต่างประเทศเดิม
  const fcDisc = (opts.freshDiscount ?? fresh) || doc.fcDiscountAmount === null ? doc.discountAmount : doc.fcDiscountAmount;
  const bahtDisc = fcToSatang(fcDisc, v.micro);
  const common = { vatMode: doc.vatMode, vatRegistered, vatRateBp: settings.vatRateBp, vatRounding: doc.vatRounding }; // TAXOPT F2 ◂
  const baht = computeTotals({ ...common, lines: bahtLines, discountAmount: bahtDisc, depositDeducted: doc.depositDeducted });
  const fcT = computeTotals({ ...common, lines: fcLines, discountAmount: fcDisc, depositDeducted: satangToFc(doc.depositDeducted, v.micro) });
  for (let i = 0; i < fcLines.length; i++) {
    const f = fcLines[i]!;
    const b = bahtLines[i]!;
    await db.accountDocumentLine.update({ where: { id: f.id }, data: { fcUnitPrice: f.unitPrice, fcDiscount: f.discount ?? 0, fcAmount: lineAmount(f), unitPrice: b.unitPrice, discount: b.discount ?? 0, amount: lineAmount(b) } });
  }
  await db.accountDocument.update({
    where: { id: doc.id },
    data: {
      currency: v.currency,
      fxRate: rateText(v.micro),
      fxRateDate: v.rateDate,
      fxRateSource: v.rateSource,
      fxRateBank: v.rateBank,
      fcSubTotal: fcT.subTotal,
      fcDiscountAmount: fcDisc,
      fcVatAmount: fcT.vatAmount,
      fcGrandTotal: fcT.grandTotal,
      discountAmount: bahtDisc,
      subTotal: baht.subTotal,
      vatAmount: baht.vatAmount,
      grandTotal: baht.grandTotal,
      whtAmount: doc.whtAmount ? fcToSatang(doc.whtAmount, v.micro) : 0,
    },
  });
  return { ok: true, fx: { currency: v.currency, rate: rateText(v.micro) } };
}

/** แปลงเอกสาร (ใบเสนอราคา → ใบแจ้งหนี้ · PO → ซื้อ/GR …): คัดลอกสกุล/อัตรา/ยอดต่างประเทศไปใบใหม่ (บรรทัดจับตามลำดับ) */
export async function copyDocFx(db: Db, fromId: string, toId: string): Promise<void> {
  const src = await db.accountDocument.findFirst({ where: { id: fromId }, select: { currency: true, fxRate: true, fxRateDate: true, fxRateSource: true, fxRateBank: true, fcSubTotal: true, fcDiscountAmount: true, fcVatAmount: true, fcGrandTotal: true, lines: { orderBy: { sortOrder: "asc" }, select: { id: true, fcUnitPrice: true, fcDiscount: true, fcAmount: true } } } });
  if (!src?.currency) return;
  await db.accountDocument.update({ where: { id: toId }, data: { currency: src.currency, fxRate: src.fxRate, fxRateDate: src.fxRateDate, fxRateSource: src.fxRateSource, fxRateBank: src.fxRateBank, fcSubTotal: src.fcSubTotal, fcDiscountAmount: src.fcDiscountAmount, fcVatAmount: src.fcVatAmount, fcGrandTotal: src.fcGrandTotal } });
  const to = await db.accountDocumentLine.findMany({ where: { documentId: toId }, orderBy: { sortOrder: "asc" }, select: { id: true, sourceLineId: true } });
  const byId = new Map(src.lines.map((l) => [l.id, l]));
  for (let i = 0; i < to.length; i++) {
    const s = (to[i]!.sourceLineId ? byId.get(to[i]!.sourceLineId!) : null) ?? src.lines[i];
    if (s) await db.accountDocumentLine.update({ where: { id: to[i]!.id }, data: { fcUnitPrice: s.fcUnitPrice, fcDiscount: s.fcDiscount, fcAmount: s.fcAmount } });
  }
}

/** คำเตือนตอนออกเอกสารขายสกุลต่างประเทศ (แหล่งอัตรา · วันที่ของอัตรา) — ฝั่งซื้อ = อัตราของผู้ขาย ไม่ตรวจ */
export async function fxIssueWarnings(ctx: Ctx, doc: { direction: string; issueDate: Date; currency: string | null; fxRateDate: Date | null; fxRateSource: string | null }): Promise<LegalWarning[]> {
  if (!doc.currency || doc.direction !== "OUT") return [];
  const out: LegalWarning[] = [];
  const [settings, legal] = await Promise.all([loadFxSettings(ctx), loadBookLegal(ctx)]);
  const used = (doc.fxRateSource as FxRateSource | null) ?? settings.rateSource;
  if (used !== settings.rateSource) out.push(legalWarning("FX_RATE_SOURCE_INCONSISTENT", { used: FX_RATE_SOURCE_LABEL_TH[used], setting: FX_RATE_SOURCE_LABEL_TH[settings.rateSource] }));
  const flag = legalValueFrom(legal, "book.rule", doc.issueDate, { rule: used === "BANK_BUY" ? "FX_RATE_SOURCE_BANK_BUY" : "FX_RATE_SOURCE_BOT_REF" }).value;
  if (flag === 0) out.push(legalWarning("FX_RATE_SOURCE_NOT_ACCEPTED", { used: FX_RATE_SOURCE_LABEL_TH[used] }));
  if (doc.fxRateDate) {
    const tol = legalValueFrom(legal, "book.rule", doc.issueDate, { rule: "FX_RATE_DATE_TOLERANCE_DAYS" }).value ?? 0;
    const a = bkkYmd(doc.fxRateDate);
    const b = bkkYmd(doc.issueDate);
    const days = Math.round(Math.abs(Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
    if (days > tol) out.push(legalWarning("FX_RATE_DATE_MISMATCH", { rateDate: a, docDate: b, days }));
  }
  return out;
}

/**
 * รับ/จ่ายชำระเอกสารสกุลต่างประเทศ: คิดยอดหนี้ที่ตัด (บาท) + กำไร/ขาดทุนจากอัตราแลกเปลี่ยน
 * ผู้เรียก (payment.ts) ส่ง `amount` = ผลลัพธ์ carrying และเก็บ fcAmount/fxRate/fxRateDate/fxGainLoss ที่แถวรายการชำระ
 */
export async function fxPaymentPlan(
  ctx: Ctx,
  docId: string,
  p: { fcAmount: number; rate: string | number; whtAmountSatang?: number },
  db: Db = dbOf(ctx),
): Promise<{ ok: true; amount: number; gainLoss: number; settled: number; fxRate: string; closes: boolean } | { ok: false; reason: string }> {
  const doc = await db.accountDocument.findFirst({
    where: { id: docId, tenantId: ctx.tenantId, systemId: ctx.systemId },
    select: { direction: true, grandTotal: true, paidTotal: true, currency: true, fxRate: true, fcGrandTotal: true, payments: { where: { voidedAt: null }, select: { fcAmount: true, amount: true, whtAmountSatang: true } } },
  });
  if (!doc) return { ok: false, reason: "ไม่พบเอกสาร" };
  const fx = docFxOf(doc);
  if (!fx) return { ok: false, reason: "เอกสารนี้เป็นเงินบาท" };
  const payMicro = rateMicro(p.rate);
  if (!payMicro) return { ok: false, reason: "กรุณาใส่อัตราแลกเปลี่ยนของวันรับ/จ่ายเงิน" };
  if (!(p.fcAmount > 0)) return { ok: false, reason: `กรุณาใส่ยอด ${fx.currency} ที่ได้รับ/จ่าย` };
  const wht = Math.max(0, p.whtAmountSatang ?? 0);
  // audit 1214 R3 กลาง 6 ▸ ใบลดหนี้ที่ยังมีผลของครอบครัวลดหนี้ทั้งบาท (อัตราเอกสาร) และสกุลต่างประเทศ — เดิมไม่หัก ⇒ ยอดค้างเกินจริง ◂
  const cn = await liveCreditTotalInTx(db, ctx.systemId, docId);
  // ยอดต่างประเทศที่ชำระแล้ว = Σ fcAmount ของรายการก่อน + ส่วน WHT (แปลงด้วยอัตราเอกสาร) · รายการบาทล้วน (ไม่มี fcAmount) แปลงกลับด้วยอัตราเอกสาร
  const fcPaid = doc.payments.reduce((a, r) => a + (r.fcAmount ?? satangToFc(r.amount, fx.micro)) + satangToFc(r.whtAmountSatang, fx.micro), 0);
  const fcOutstanding = Math.max(0, (doc.fcGrandTotal ?? satangToFc(doc.grandTotal, fx.micro)) - fcPaid - satangToFc(wht, fx.micro) - satangToFc(cn, fx.micro));
  const bahtOutstanding = doc.grandTotal - doc.paidTotal - wht - cn;
  // audit 1214 R3 กลาง 6 ▸ รับ/จ่ายเกินยอดค้าง = ปฏิเสธ (เดิมส่วนเกินทั้งก้อนกลายเป็นกำไร/ขาดทุนจากอัตราแลกเปลี่ยน — ไม่ใช่ผลต่างอัตรา) ·
  //   เผื่อ 1 หน่วยย่อยจากการแปลงกลับไปมา ◂
  if (p.fcAmount > fcOutstanding + 1)
    return { ok: false, reason: `ยอด ${fcText(p.fcAmount, fx.currency)} เกินยอดคงเหลือ ${fcText(fcOutstanding, fx.currency)} — ส่วนเกินให้บันทึกเป็นรายการแยก (เงินรับล่วงหน้า/คืนเงิน)` };
  const r = fxSettlement({ fcAmount: p.fcAmount, docMicro: fx.micro, payMicro, bahtOutstanding, fcOutstanding, payable: doc.direction === "IN" });
  return { ok: true, amount: r.carrying, gainLoss: r.gainLoss, settled: r.settled, fxRate: rateText(payMicro), closes: r.closes };
}

export type FxOpenItem = { documentId: string; docType: string; docNo: string | null; contactName: string | null; currency: string; side: "AR" | "AP"; fcOutstanding: number; bookRate: string; bahtCarrying: number; closingRate: string | null; bahtAtClosing: number | null; diff: number | null };

/**
 * ยอดค้างสกุลต่างประเทศ ณ วันสิ้นงวด (NPAEs 21.8) — คิดผลต่างจากอัตราปิดที่ผู้ใช้กรอกต่อสกุล · ไม่ลงบัญชีเอง
 * diff บวก = กำไร (ลูกหนี้มีค่าเพิ่ม / เจ้าหนี้มีค่าลด)
 */
export async function fxOpenItems(ctx: Ctx, asOfYmd: string, closingRates: Record<string, string | number> = {}): Promise<{ asOf: string; items: FxOpenItem[]; totalDiff: number; warnings: LegalWarning[] }> {
  const asOf = new Date(`${asOfYmd}T23:59:59.999+07:00`);
  const docs = await dbOf(ctx).accountDocument.findMany({
    where: { tenantId: ctx.tenantId, systemId: ctx.systemId, currency: { not: null }, issueDate: { lte: asOf }, status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] }, docType: { in: ["INVOICE", "RECEIPT", "PURCHASE", "EXPENSE", "ASSET_PURCHASE"] } /* ใบกำกับภาษีไม่ตั้งลูกหนี้เอง (ลูกหนี้อยู่ที่ใบแจ้งหนี้) */ },
    select: { id: true, docType: true, docNo: true, direction: true, grandTotal: true, currency: true, fxRate: true, fcGrandTotal: true, contactSnapshot: true, contact: { select: { name: true } }, payments: { where: { voidedAt: null, paidAt: { lte: asOf } }, select: { amount: true, whtAmountSatang: true, fcAmount: true } } },
    orderBy: [{ issueDate: "asc" }, { docNo: "asc" }],
  });
  const items: FxOpenItem[] = [];
  for (const d of docs) {
    const fx = docFxOf(d);
    if (!fx) continue;
    const paidBaht = d.payments.reduce((a, p) => a + p.amount + p.whtAmountSatang, 0);
    const bahtCarrying = d.grandTotal - paidBaht;
    if (bahtCarrying <= 0) continue;
    const fcPaid = d.payments.reduce((a, p) => a + (p.fcAmount ?? satangToFc(p.amount, fx.micro)) + satangToFc(p.whtAmountSatang, fx.micro), 0);
    const fcOutstanding = Math.max(0, (d.fcGrandTotal ?? satangToFc(d.grandTotal, fx.micro)) - fcPaid);
    const cr = closingRates[fx.currency];
    const cm = cr !== undefined ? rateMicro(cr) : null;
    const bahtAtClosing = cm ? fcToSatang(fcOutstanding, cm) : null;
    const side = d.direction === "IN" ? "AP" : "AR";
    const diff = bahtAtClosing === null ? null : side === "AR" ? bahtAtClosing - bahtCarrying : bahtCarrying - bahtAtClosing;
    items.push({ documentId: d.id, docType: d.docType, docNo: d.docNo, contactName: d.contact?.name ?? null, currency: fx.currency, side, fcOutstanding, bookRate: rateText(fx.micro), bahtCarrying, closingRate: cm ? rateText(cm) : null, bahtAtClosing, diff });
  }
  const totalDiff = items.reduce((a, i) => a + (i.diff ?? 0), 0);
  const warnings = items.length ? [legalWarning("FX_UNREALISED_NOT_POSTED", { count: items.length, diff: (totalDiff / 100).toFixed(2) })] : [];
  return { asOf: asOfYmd, items, totalDiff, warnings };
}

/** จำนวนใบกำกับสกุลต่างประเทศของเดือนภาษี (คำเตือน ม.79/4(1) ในรายงานภาษีขาย/ภ.พ.30) */
export async function fxTaxMonthWarnings(ctx: Ctx, periodKey: string): Promise<LegalWarning[]> {
  const [y, m] = periodKey.split("-").map(Number) as [number, number];
  const from = new Date(Date.UTC(y, m - 1, 1) - 7 * 3600_000);
  const to = new Date(Date.UTC(y, m, 1) - 7 * 3600_000);
  const count = await dbOf(ctx).accountDocument.count({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, direction: "OUT", currency: { not: null }, issueDate: { gte: from, lt: to }, status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] }, vatAmount: { gt: 0 } } });
  return count ? [legalWarning("FX_TAX_BASE_MONTH_END", { count })] : [];
}

/**
 * audit 1214 กลาง 13 ▸ ผลต่างที่ลงไว้แล้วต่อเอกสาร (คีย์ `AR|<เลขที่>` / `AP|<เลขที่>` · ทิศเดียวกับ diff: บวก = กำไร = เดบิตลูกหนี้/เจ้าหนี้)
 *   จากใบ FxRevaluation ก่อนวันนี้ที่ยังมีผล (ไม่ถูกกลับ ไม่ใช่ใบกลับ) — บรรทัดลูกหนี้/เจ้าหนี้ของใบเหล่านี้มีบันทึก "ปรับมูลค่า <เลขที่> …" (รุ่นเดิมด้วย) ◂
 */
export async function fxPostedDiffByDocNo(ctx: Ctx, asOfYmd: string): Promise<Map<string, number>> {
  const { resolveMapping } = await import("./gl");
  const [ar, ap] = await Promise.all([resolveMapping(ctx, "AR"), resolveMapping(ctx, "AP")]);
  const db = dbOf(ctx);
  const entries = await db.accountJournalEntry.findMany({
    where: { systemId: ctx.systemId, refType: "FxRevaluation", reversalOfId: null, date: { lt: new Date(`${asOfYmd}T00:00:00+07:00`) } },
    select: { id: true, lines: { where: { accountId: { in: [ar, ap] } }, select: { accountId: true, debit: true, credit: true, note: true } } },
  });
  const reversed = new Set((await db.accountJournalEntry.findMany({ where: { systemId: ctx.systemId, reversalOfId: { in: entries.map((e) => e.id) } }, select: { reversalOfId: true } })).map((e) => e.reversalOfId));
  const out = new Map<string, number>();
  for (const e of entries) {
    if (reversed.has(e.id)) continue;
    for (const l of e.lines) {
      const m = /^ปรับมูลค่า (\S+) /.exec(l.note ?? "");
      if (!m) continue;
      const k = `${l.accountId === ar ? "AR" : "AP"}|${m[1]}`;
      out.set(k, (out.get(k) ?? 0) + l.debit - l.credit);
    }
  }
  return out;
}

/**
 * บันทึกรายการปรับปรุงผลต่างจากอัตราแลกเปลี่ยนที่ยังไม่เกิดขึ้น ณ วันสิ้นงวด (ผู้ใช้กดเอง · NPAEs 21.8 21.11)
 * 1 JV ต่อวันที่ (idempotent `FxRevaluation#<วันที่>#REVALUE`) · ลูกหนี้/เจ้าหนี้รายผู้ติดต่อ · ร้านกลับรายการต้นงวดถัดไปเองถ้าต้องการ
 */
export async function postFxRevaluation(ctx: Ctx, asOfYmd: string, closingRates: Record<string, string | number>, postedById?: string): Promise<{ ok: true; entryId: string; totalDiff: number; lines: number } | { ok: false; reason: string }> {
  const { postManualJV, resolveMapping } = await import("./gl");
  const open = await fxOpenItems(ctx, asOfYmd, closingRates);
  // audit 1214 R3/R2 กลาง 13 ▸ ผลต่างที่ "ลงไปแล้ว" ด้วยใบปรับมูลค่าวันก่อนหน้า (ยังไม่ถูกกลับรายการ) ของแต่ละเอกสาร — ลงเฉพาะส่วนเพิ่ม
  //   (เดิมคิดจากอัตราเอกสารทุกครั้ง ⇒ ไม่กลับรายการต้นงวด = ลงผลต่างเต็มซ้ำทุกเดือน) ◂
  const prior = await fxPostedDiffByDocNo(ctx, asOfYmd);
  const priced = open.items
    .map((i) => (i.diff === null ? i : { ...i, diff: i.diff - (prior.get(`${i.side}|${i.docNo ?? ""}`) ?? 0) }))
    .filter((i) => i.diff !== null && i.diff !== 0);
  if (!priced.length) return { ok: false, reason: "ไม่มีผลต่างให้บันทึก (ใส่อัตราปิดของทุกสกุลที่มียอดค้าง หรือผลต่างลงไว้ครบแล้ว)" };
  const docs = await dbOf(ctx).accountDocument.findMany({ where: { id: { in: priced.map((i) => i.documentId) } }, select: { id: true, contactId: true } });
  const contactOf = new Map(docs.map((d) => [d.id, d.contactId ?? undefined]));
  const [ar, ap, gain, loss] = await Promise.all([resolveMapping(ctx, "AR"), resolveMapping(ctx, "AP"), resolveMapping(ctx, "FX_GAIN"), resolveMapping(ctx, "FX_LOSS")]);
  const lines: { accountId: string; debit: number; credit: number; contactId?: string; note?: string }[] = [];
  let g = 0;
  for (const i of priced) {
    const d = i.diff!;
    const note = `ปรับมูลค่า ${i.docNo ?? ""} ${i.currency} @${i.closingRate}`;
    const contactId = contactOf.get(i.documentId);
    // AR: กำไร = Dr ลูกหนี้ · AP: กำไร = Dr เจ้าหนี้ (หนี้ลดลง) ⇒ ขาดทุนกลับด้าน
    const acct = i.side === "AR" ? ar : ap;
    if (i.side === "AR") lines.push(d > 0 ? { accountId: acct, debit: d, credit: 0, contactId, note } : { accountId: acct, debit: 0, credit: -d, contactId, note });
    else lines.push(d > 0 ? { accountId: acct, debit: d, credit: 0, contactId, note } : { accountId: acct, debit: 0, credit: -d, contactId, note });
    g += d;
  }
  const gainSum = priced.filter((i) => i.diff! > 0).reduce((a, i) => a + i.diff!, 0);
  const lossSum = priced.filter((i) => i.diff! < 0).reduce((a, i) => a - i.diff!, 0);
  if (gainSum > 0) lines.push({ accountId: gain, debit: 0, credit: gainSum, note: "กำไรจากอัตราแลกเปลี่ยนที่ยังไม่เกิดขึ้น" });
  if (lossSum > 0) lines.push({ accountId: loss, debit: lossSum, credit: 0, note: "ขาดทุนจากอัตราแลกเปลี่ยนที่ยังไม่เกิดขึ้น" });
  try {
    const r = await postManualJV(ctx, { date: new Date(`${asOfYmd}T12:00:00+07:00`), memo: `ปรับมูลค่ารายการสกุลต่างประเทศ ณ ${asOfYmd} (อัตราปิด)`, postedById, lines, ref: { refType: "FxRevaluation", refId: asOfYmd, event: "REVALUE" } });
    return { ok: true, entryId: r.entryId, totalDiff: g, lines: lines.length };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "บันทึกไม่สำเร็จ" };
  }
}
