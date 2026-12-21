// ─────────────────────────────────────────────────────────────
// sales-tax-report.ts — รายงานภาษีขาย (ACC T1.1 · อ่านอย่างเดียว · ไม่โพสต์ GL)
//
// ยอดภาษีทุกแถว = ผลรวมบรรทัดบัญชี 2200 ของต้นทางนั้นในเดือนภาษี (กระทบ GL เป๊ะ) · ฐานแยกกลุ่มอัตราจากเอกสาร (rateGroupsOf)
// ต้นทาง: AccountDocument (เอกสารบัญชี) · PosSale (บิล/ใบคืน/ใบรับมัดจำของ POS → เอกสารบัญชีที่ refType=PosSale) · อื่น ๆ = แถวรายการบัญชี
// ใบกำกับภาษีอย่างย่อรวมรายวันตามค่าตั้ง account.report.salesTaxAbbMode · ใบที่ยกเลิกมีหมายเหตุ · หัวรายงานครบ · ข้อตรวจกระทบยอด
// design note: ledger/wo-notes/T1.1.md
// ─────────────────────────────────────────────────────────────
import { tenantDb } from "@/lib/core/db";
import { resolveBookSettings } from "@/lib/core/settings";
import { ACCOUNT_SETTING_KEYS } from "@/lib/core/settings/defs/account";
import { vatRateBpAt } from "./legal-values";
import { posBillMeta, type PosBillMeta } from "./pos-bill-meta";
import { vatLedgers } from "./pp30-return";
import { splitIncludedVat } from "@/lib/money/vat";
import {
  baseVatTolerance,
  groupByRate,
  headerWarningsTh,
  isSalesTaxAbbMode,
  partConsistent,
  rateGroupsOf,
  sellerBranchLabelTh,
  sortRows,
  sumParts,
  summarizeAbb,
  taxMonthLabelTh,
  type RateGroupView,
  type RatePart,
  type SalesTaxAbbMode,
  type SalesTaxCheck,
  type SalesTaxHeader,
  type SalesTaxRow,
} from "./sales-tax-shared";

type Ctx = { tenantId: string; systemId: string };

export type SalesTaxReport = {
  periodKey: string;
  header: SalesTaxHeader;
  abbMode: SalesTaxAbbMode;
  /** ค่าตั้งของสมุด (ก่อนสลับดูชั่วคราวด้วย ?abb=) */
  abbModeSetting: SalesTaxAbbMode;
  stdRateBp: number;
  /** แถวที่แสดง (ใบย่อรวมรายวันแล้วตามโหมด) เรียงวันที่ → เลขที่ */
  rows: SalesTaxRow[];
  groups: RateGroupView[];
  total: { base: number; vat: number };
  /** ยอดเคลื่อนไหวสุทธิฝั่งเครดิตของบัญชีภาษีขาย (ตาม mapping VAT_OUTPUT) ในเดือน (คิวรีแยก) */
  glVat: number;
  checks: SalesTaxCheck[];
  /** ACC T1.9 ▸ บัญชีภาษีขายที่รายงานอ่าน (ตาม mapping) — หัวตาราง/ข้อตรวจแสดงรหัส+ชื่อนี้ ◂ */
  outputLedger: { code: string; name: string } | null;
  /** ACC T1.9 ▸ รายการปรับปรุงมือ (JV ที่บันทึกเอง) ที่แตะบัญชีภาษีขายในเดือน ◂ */
  manualAdjustments: { count: number; vat: number };
};

const DOC_TYPE_TH: Record<string, string> = {
  TAX_INVOICE: "ใบกำกับภาษี",
  TAX_INVOICE_ABB: "ใบกำกับภาษีอย่างย่อ",
  RECEIPT: "ใบเสร็จรับเงิน/ใบกำกับภาษี",
  DEPOSIT_RECEIPT: "ใบรับเงินมัดจำ",
  CREDIT_NOTE: "ใบลดหนี้",
  DEBIT_NOTE: "ใบเพิ่มหนี้",
  INVOICE: "ใบแจ้งหนี้",
};

const bkkYmd = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
const fmtThDate = (d: Date) => {
  const [y, m, dd] = bkkYmd(d).split("-");
  return `${Number(dd)}/${Number(m)}/${Number(y) + 543}`;
};
const readStr = (cfg: unknown, key: string): string => {
  const v = cfg && typeof cfg === "object" ? (cfg as Record<string, unknown>)[key] : undefined;
  return typeof v === "string" ? v.trim() : "";
};

/** ACC T1.6 ▸ อัตรามาตรฐานของเดือนภาษี (ตารางค่ากฎหมาย ณ วันแรกของเดือน) — รายงานภาษีขาย/ซื้อใช้ร่วม ◂ */
export async function stdRateOfMonth(ctx: Ctx, periodKey: string): Promise<number> {
  const monthStart = new Date(`${periodKey}-01T00:00:00+07:00`);
  return vatRateBpAt(ctx, Number.isNaN(monthStart.getTime()) ? new Date() : monthStart);
}

/** ACC T1.6 ▸ หัวรายงานภาษี (ขาย/ซื้อ) จากค่าตั้งของสมุด — skill §18: เดือนภาษี ชื่อ เลขผู้เสียภาษี สำนักงานใหญ่/สาขา ◂ */
export function taxReportHeaderOf(
  settings: { orgName: string | null; taxId: string | null; branchCode: string | null; branchName: string | null; docConfig: unknown } | null,
  periodKey: string,
  report: string,
): SalesTaxHeader {
  const orgName = [readStr(settings?.docConfig, "orgPrefix"), (settings?.orgName ?? "").trim()].filter(Boolean).join(" ");
  const taxId = (settings?.taxId ?? "").trim();
  return {
    orgName,
    taxId,
    branchCode: (settings?.branchCode ?? "").trim() || "00000",
    branchLabel: sellerBranchLabelTh(settings?.branchCode, settings?.branchName),
    periodKey,
    monthLabel: taxMonthLabelTh(periodKey),
    warnings: headerWarningsTh({ orgName, taxId }, report),
  };
}

/** ACC T1.6 ▸ ค่าตั้งที่หัวรายงานภาษีอ่าน ◂ */
export const TAX_HEADER_SETTINGS_SELECT = { orgName: true, taxId: true, branchCode: true, branchName: true, docConfig: true } as const;

export async function salesTaxAbbModeOf(ctx: Ctx): Promise<SalesTaxAbbMode> {
  const r = await resolveBookSettings({ tenantId: ctx.tenantId }, [ACCOUNT_SETTING_KEYS.salesTaxAbbMode], ctx.systemId);
  const v = r[ACCOUNT_SETTING_KEYS.salesTaxAbbMode]?.value;
  return isSalesTaxAbbMode(v) ? v : "DAILY_DEVICE";
}

type SourceAgg = {
  key: string;
  refType: "AccountDocument" | "PosSale" | "JOURNAL";
  refId: string;
  /** ภาษีสุทธิทั้งหมดในเดือน (เครดิต − เดบิต) */
  vat: number;
  /** ภาษีของรายการกลับรายการ (reversal) ในเดือน */
  reversalVat: number;
  /** มีรายการต้นทาง (ไม่ใช่ reversal) ในเดือนนี้ */
  hasOriginal: boolean;
  firstDate: Date;
  reversalDate: Date | null;
  journalNo: string;
  memo: string | null;
  /** ACC T1.3: เอกสารขายที่มีแต่บรรทัด 0%/ยกเว้น (ไม่มียอดภาษี) */
  zeroOnly?: boolean;
  /** ACC T1.3 / T1.8: เอกสาร (หรือบิล POS — T1.8) 0%/ยกเว้น ที่มีรายการกลับรายการในเดือน */
  zeroReversed?: boolean;
  /** audit 1214 R3 กลาง 1: ใบสำคัญยอดขายตลาดออนไลน์ (refType AccountMarketplaceImport) — ฐาน = ขารายได้ของใบ (ยอดขาย − ภาษีขาย) */
  marketplaceEntryId?: string;
  /** audit 1214 B2 ▸ ใบสำคัญ "ใช้บัตรกำนัลนอก POS" (refType GiftCardTxn · gl.postGiftCardUse) — ฐาน = ขารายได้ค่าบริการของใบ */
  giftCardEntryId?: string;
  /** ACC T1.9: JV ที่บันทึกเอง (รายการปรับปรุงมือ) */
  manual?: boolean;
};

/** ชนิดเอกสารฝั่งขายที่ลงรายงานภาษีขายได้แม้ไม่มีภาษี (ยอดขาย 0% / ยกเว้น) */
const ZERO_RATED_SALES_DOC_TYPES = ["TAX_INVOICE", "RECEIPT", "CREDIT_NOTE", "DEBIT_NOTE"] as const;

export async function salesTaxReport(
  ctx: Ctx,
  periodKey: string,
  opts?: { abbMode?: SalesTaxAbbMode | null; /** ACC T1.3: บัญชีภาษีขายจาก mapping (ผู้เรียกที่หาไว้แล้วส่งมา) */ outputLedgerId?: string | null },
): Promise<SalesTaxReport> {
  const db = tenantDb({ tenantId: ctx.tenantId, systemId: ctx.systemId });
  const [settings, ledger, abbModeSetting] = await Promise.all([
    db.accountSettings.findFirst({
      where: {},
      select: { orgName: true, taxId: true, branchCode: true, branchName: true, docConfig: true },
    }),
    // ACC T1.3 ▸ บัญชีภาษีขายตาม mapping VAT_OUTPUT (ไม่ใช่รหัส 2200 ตายตัว) ◂
    opts?.outputLedgerId ? Promise.resolve({ id: opts.outputLedgerId }) : vatLedgers(ctx).then((l) => (l.VAT_OUTPUT ? { id: l.VAT_OUTPUT.id } : null)),
    salesTaxAbbModeOf(ctx),
  ]);
  const abbMode = opts?.abbMode && isSalesTaxAbbMode(opts.abbMode) ? opts.abbMode : abbModeSetting;
  const stdRateBp = await stdRateOfMonth(ctx, periodKey);
  const header = taxReportHeaderOf(settings, periodKey, "รายงานภาษีขาย");

  const outputLedger = ledger ? await db.accountLedger.findFirst({ where: { id: ledger.id }, select: { code: true, name: true } }) : null;
  const empty = (glVat = 0): SalesTaxReport => ({
    periodKey, header, abbMode, abbModeSetting, stdRateBp, rows: [], groups: [], total: { base: 0, vat: 0 }, glVat,
    checks: buildChecks([], 0, glVat, null, outputLedger), outputLedger, manualAdjustments: { count: 0, vat: 0 },
  });
  if (!ledger) return empty();

  // ── 1) บรรทัด 2200 ของเดือน → รวมตามต้นทาง ──
  const lines = await db.accountJournalLine.findMany({
    where: { accountId: ledger.id, entry: { periodKey } },
    select: {
      debit: true,
      credit: true,
      entry: { select: { id: true, refType: true, refId: true, date: true, docNo: true, reversalOfId: true, memo: true, source: true } },
    },
  });
  const glVat = lines.reduce((n, l) => n + l.credit - l.debit, 0);
  const sources = new Map<string, SourceAgg>();
  for (const l of lines) {
    const v = l.credit - l.debit;
    const e = l.entry;
    const refType = e.refType === "AccountDocument" || e.refType === "PosSale" ? e.refType : "JOURNAL";
    const refId = refType === "JOURNAL" ? e.id : (e.refId ?? e.id);
    const key = `${refType}:${refId}`;
    const s =
      sources.get(key) ??
      ({ key, refType, refId, vat: 0, reversalVat: 0, hasOriginal: false, firstDate: e.date, reversalDate: null, journalNo: e.docNo, memo: e.memo } as SourceAgg);
    if (refType === "JOURNAL" && e.source === "MANUAL") s.manual = true;
    if (refType === "JOURNAL" && e.refType === "AccountMarketplaceImport") s.marketplaceEntryId = e.id; // R3 กลาง 1 ◂
    if (refType === "JOURNAL" && e.refType === "GiftCardTxn") s.giftCardEntryId = e.id; // audit 1214 B2 ◂
    s.vat += v;
    if (e.reversalOfId) {
      s.reversalVat += v;
      s.reversalDate = s.reversalDate && s.reversalDate > e.date ? s.reversalDate : e.date;
    } else {
      s.hasOriginal = true;
      if (e.date < s.firstDate) s.firstDate = e.date;
    }
    sources.set(key, s);
  }

  // ── 1m) audit 1214 R3 กลาง 1 ▸ ยอดขายผ่านตลาดออนไลน์ลงด้วยใบสำคัญ (ไม่มีเอกสาร) — เดิมเป็นแถว "รายการบัญชี" ฐาน 0 ⇒ ยอดขายหายจากฐาน ภ.พ.30 ขณะภาษีขายอยู่
  //   ฐาน = ขารายได้ขายสินค้าของใบนั้น (gl.postMarketplaceSettlement: Cr INCOME_GOODS = ยอดขาย − ภาษีขาย · ใบกลับรายการ = ติดลบ) · ภ.พ.30 ฐาน VAT ม.79 / รายงาน ม.87 (common-vat-invoice §18 §19) ◂
  const mktIds = [...sources.values()].map((x) => x.marketplaceEntryId).filter((x): x is string => !!x);
  const mktBase = new Map<string, number>();
  if (mktIds.length) {
    const incomeId = (await db.accountMapping.findFirst({ where: { key: "INCOME_GOODS" }, select: { accountId: true } }))?.accountId;
    if (incomeId)
      for (const l of await db.accountJournalLine.findMany({ where: { entryId: { in: mktIds }, accountId: incomeId }, select: { entryId: true, debit: true, credit: true } }))
        mktBase.set(l.entryId, (mktBase.get(l.entryId) ?? 0) + l.credit - l.debit);
  }

  // ── 1g) audit 1214 B2 ▸ ใช้บัตรกำนัลนอก POS (REST giftcards.use) ลง VAT ตอนใช้ — ฐาน = ขารายได้ค่าบริการ (INCOME_SERVICE) ของใบ · ใบกลับรายการ = ติดลบ ◂
  const gcIds = [...sources.values()].map((x) => x.giftCardEntryId).filter((x): x is string => !!x);
  if (gcIds.length) {
    const svcId = (await db.accountMapping.findFirst({ where: { key: "INCOME_SERVICE" }, select: { accountId: true } }))?.accountId;
    if (svcId)
      for (const l of await db.accountJournalLine.findMany({ where: { entryId: { in: gcIds }, accountId: svcId }, select: { entryId: true, debit: true, credit: true } }))
        mktBase.set(l.entryId, (mktBase.get(l.entryId) ?? 0) + l.credit - l.debit);
  }

  // ── 1a) ทิปที่ลงเป็นรายได้ (account.pos.tipTreatment = REVENUE_VAT · ค่าเริ่ม) ▸ ภาษีของทิปอยู่ในบรรทัด 2200 ของบิล แต่ยอด/ภาษีบนบิล POS ไม่รวมทิป
  //   ⇒ บิลที่ JV มีขารายได้ทิป (mapping TIP_REVENUE) เติมทิปเข้ายอดบิลและภาษีของบิลต้นทาง — ฐาน ภ.พ.30 ไม่ขาด · ข้อตรวจฐาน×อัตรา / ภาษีบิล POS ไม่แดง ◂
  const tipLedgerId =
    (await db.accountMapping.findFirst({ where: { key: "TIP_REVENUE" }, select: { accountId: true } }))?.accountId ??
    (await db.accountLedger.findFirst({ where: { code: "4040" }, select: { id: true } }))?.id;
  const tipRevBySale = new Map<string, number>(); // PosSale id → Cr − Dr ของรายได้ทิปในเดือน (กลับรายการ = ติดลบ)
  if (tipLedgerId)
    for (const l of await db.accountJournalLine.findMany({ where: { accountId: tipLedgerId, entry: { periodKey, refType: "PosSale" } }, select: { debit: true, credit: true, entry: { select: { refId: true } } } }))
      if (l.entry.refId) tipRevBySale.set(l.entry.refId, (tipRevBySale.get(l.entry.refId) ?? 0) + l.credit - l.debit);

  // ── 1b) ACC T1.8 ▸ บิล POS ที่ไม่มีบรรทัด 2200 เลย (ขายยกเว้น/0% ล้วน · ใบคืนของรายการนั้น) — แถว VAT 0 ในกลุ่มของมัน (เดิมไม่ขึ้นรายงาน) ·
  //   เฉพาะ refType PosSale เล่ม SALES (JV ขาย/คืน · ไม่รวมค่าคอมฯ) · ต้นทางที่มีบรรทัด 2200 แล้วไม่แตะ ◂
  const posZeroEntries = await db.accountJournalEntry.findMany({
    where: { periodKey, refType: "PosSale", book: "SALES", lines: { none: { accountId: ledger.id } } },
    select: { id: true, refId: true, date: true, docNo: true, reversalOfId: true, memo: true },
  });
  for (const e of posZeroEntries) {
    const key = `PosSale:${e.refId ?? e.id}`;
    const ex = sources.get(key);
    if (ex && !ex.zeroOnly) continue;
    const z = ex ?? ({ key, refType: "PosSale", refId: e.refId ?? e.id, vat: 0, reversalVat: 0, hasOriginal: false, firstDate: e.date, reversalDate: null, journalNo: e.docNo, memo: e.memo, zeroOnly: true } as SourceAgg);
    if (e.reversalOfId) {
      z.zeroReversed = true;
      z.reversalDate = z.reversalDate && z.reversalDate > e.date ? z.reversalDate : e.date;
    } else {
      z.hasOriginal = true;
      if (e.date < z.firstDate) z.firstDate = e.date;
    }
    sources.set(key, z);
  }

  // ── 1b) ACC T1.3 ▸ เอกสารขายที่มีแต่บรรทัด 0% / ยกเว้น (ไม่มีบรรทัด 2200 จึงไม่อยู่ในข้อ 1) ──
  //   ยอดขาย 0% / ยกเว้น ของ ภ.พ.30 ต้องนับด้วย (skill §19) · เอาเฉพาะใบชนิดภาษีขายที่ลงบัญชีในเดือน และไม่มีบรรทัดอัตราบวกเลย
  //   (ใบที่มีบรรทัด 7% แต่ไม่มีภาษีขายในเดือน = ภาษีพัก/ยังไม่ถึงจุดรับผิด — ไม่ใช่ยอดขาย 0%) ◂
  const zeroEntries = await db.accountJournalEntry.findMany({
    where: { periodKey, refType: "AccountDocument" },
    select: { refId: true, date: true, docNo: true, memo: true, reversalOfId: true },
  });
  const zeroCand = zeroEntries.filter((e) => e.refId && !sources.has(`AccountDocument:${e.refId}`));
  if (zeroCand.length) {
    const zDocs = await db.accountDocument.findMany({
      where: {
        id: { in: [...new Set(zeroCand.map((e) => e.refId!))] },
        docType: { in: [...ZERO_RATED_SALES_DOC_TYPES] },
        status: { not: "DRAFT" },
        lines: { some: { vatRateBp: { lte: 0 } }, none: { vatRateBp: { gt: 0 } } },
      },
      select: { id: true },
    });
    const ok = new Set(zDocs.map((d) => d.id));
    for (const e of zeroCand) {
      if (!ok.has(e.refId!)) continue;
      const key = `AccountDocument:${e.refId}`;
      const z =
        sources.get(key) ??
        ({ key, refType: "AccountDocument", refId: e.refId!, vat: 0, reversalVat: 0, hasOriginal: false, firstDate: e.date, reversalDate: null, journalNo: e.docNo, memo: e.memo, zeroOnly: true } as SourceAgg);
      if (e.reversalOfId) {
        z.zeroReversed = true;
        z.reversalDate = z.reversalDate && z.reversalDate > e.date ? z.reversalDate : e.date;
      } else {
        z.hasOriginal = true;
        if (e.date < z.firstDate) z.firstDate = e.date;
      }
      sources.set(key, z);
    }
  }

  // ── 2) เอกสารบัญชี + บิล POS ──
  const docIds = [...sources.values()].filter((s) => s.refType === "AccountDocument").map((s) => s.refId);
  const saleIds = [...sources.values()].filter((s) => s.refType === "PosSale").map((s) => s.refId);
  const docSelect = {
    id: true,
    docType: true,
    docNo: true,
    status: true,
    issueDate: true,
    vatMode: true,
    vatRounding: true, // TAXOPT F2 ◂
    discountAmount: true,
    grandTotal: true,
    voidedAt: true,
    voidReason: true,
    supersededByDocId: true,
    replacedById: true,
    note: true,
    sourceDocId: true,
    refType: true,
    refId: true,
    adjustReason: true,
    contactSnapshot: true,
    contact: { select: { name: true, taxId: true, branchCode: true } },
    lines: { select: { amount: true, vatRateBp: true, accountId: true }, orderBy: { sortOrder: "asc" as const } },
  };
  const [docs, posDocs, posLinks] = await Promise.all([
    docIds.length ? db.accountDocument.findMany({ where: { id: { in: docIds } }, select: docSelect }) : [],
    saleIds.length ? db.accountDocument.findMany({ where: { refType: "PosSale", refId: { in: saleIds } }, select: { ...docSelect, refSystemId: true } }) : [],
    saleIds.length ? db.accountSystemLink.findMany({ where: { linkedKind: "POS" }, select: { linkedId: true } }) : [],
  ]);
  const posMeta = await posBillMeta(ctx.tenantId, [...posDocs.map((d) => d.refSystemId ?? ""), ...posLinks.map((l) => l.linkedId)], saleIds);
  type Doc = (typeof docs)[number];
  // ACC T1.8b ▸ ใบแจ้งหนี้ของบิลวางบิลที่มีบรรทัดเก็บแทน (ผูกบัญชี COLLECTED_ON_BEHALF) — ไม่ใช่มูลค่าขาย ⇒ ตัดออกก่อนแยกกลุ่มอัตรา ◂
  const onBehalfAcct = (await db.accountMapping.findFirst({ where: { key: "COLLECTED_ON_BEHALF" }, select: { accountId: true } }))?.accountId ?? null;
  const salesPartOf = (d: Doc) => {
    if (!onBehalfAcct || !d.lines.some((l) => l.accountId === onBehalfAcct)) return d;
    const kept = d.lines.filter((l) => l.accountId !== onBehalfAcct);
    const cut = d.lines.reduce((n, l) => n + (l.accountId === onBehalfAcct ? l.amount : 0), 0);
    return { ...d, lines: kept, grandTotal: d.grandTotal - cut };
  };
  const docMap = new Map<string, Doc>(docs.map((d) => [d.id, d]));
  const posDocsBySale = new Map<string, Doc[]>();
  for (const d0 of posDocs) {
    const d = salesPartOf(d0);
    const arr = posDocsBySale.get(d.refId!) ?? [];
    arr.push(d);
    posDocsBySale.set(d.refId!, arr);
  }
  // เลขที่ของเอกสารต้นทาง (ใบลดหนี้อ้างใบเดิม · ใบเต็มรูปแทนใบย่อ)
  const refDocIds = [...docs, ...posDocs].map((d) => d.sourceDocId).filter((x): x is string => !!x);
  const abbOfTx = new Map<string, Doc>(); // TX id → ABB ที่ถูกแทน
  for (const d of posDocs) if (d.docType === "TAX_INVOICE_ABB" && d.supersededByDocId) abbOfTx.set(d.supersededByDocId, d);
  const refDocs = refDocIds.length
    ? await db.accountDocument.findMany({ where: { id: { in: refDocIds } }, select: { id: true, docNo: true, docType: true, issueDate: true } })
    : [];
  const refDocMap = new Map(refDocs.map((d) => [d.id, d]));
  // ACC T2.6 ▸ ใบรับมัดจำที่มีใบกำกับของเงินมัดจำ (ออกตอนรับเงิน · ไม่มี JV ของตัวเอง — ภาษีอยู่ใน JV ของใบรับมัดจำ)
  //   ⇒ แถวรายงานแสดงเลข/วันที่ของ "ใบกำกับภาษี" (เอกสารที่ลงรายงานภาษีขาย) + หมายเหตุอ้างใบรับมัดจำ · ใช้ใบที่ยังมีผลก่อน ◂
  // ACC T2.2 ▸ ยกเลิกและออกแทน: ใบเดิม → เลขใบใหม่ (หมายเหตุทั้งสองใบ — ป.86/2542 ข้อ 25) ◂
  const replIds = docs.map((d) => d.replacedById).filter((x): x is string => !!x);
  const replDocs = replIds.length ? await db.accountDocument.findMany({ where: { id: { in: replIds } }, select: { id: true, docNo: true } }) : [];
  const replNoOf = new Map(replDocs.map((d) => [d.id, d.docNo]));
  const depIds = docs.filter((d) => d.docType === "DEPOSIT_RECEIPT").map((d) => d.id);
  const depTis = depIds.length
    ? await db.accountDocument.findMany({
        where: { docType: "TAX_INVOICE", sourceDocId: { in: depIds }, docNo: { not: null } },
        select: { id: true, sourceDocId: true, docNo: true, issueDate: true, status: true },
        orderBy: { createdAt: "asc" },
      })
    : [];
  // ACC T2c A7 ▸ ใบกำกับที่เกิดจากใบเสร็จขายสด/ใบรับมัดจำ (ไม่มี JV ของตัวเอง — แถวรายงานเป็นของใบต้นทาง) ที่ถูก "ยกเลิกและออกแทน" (T2.2):
  //   หมายเหตุการยกเลิก + "ออกแทนฉบับเดิม" ต้องขึ้นในแถวของใบต้นทาง (ป.86/2542 ข้อ 25 · skill §14 [V]) — ไม่เปลี่ยนยอด ◂
  const tiSrcIds = docs.filter((d) => d.docType === "DEPOSIT_RECEIPT" || (d.docType === "RECEIPT" && !d.sourceDocId)).map((d) => d.id);
  const srcTis = tiSrcIds.length
    ? await db.accountDocument.findMany({
        where: { docType: "TAX_INVOICE", sourceDocId: { in: tiSrcIds }, docNo: { not: null } },
        select: { id: true, sourceDocId: true, docNo: true, replacedById: true, voidReason: true, note: true, status: true, issueDate: true },
        orderBy: { createdAt: "asc" },
      })
    : [];
  const srcTiNoOf = new Map(srcTis.map((t) => [t.id, t.docNo]));
  const missingRepl = srcTis.map((t) => t.replacedById).filter((x): x is string => !!x && !srcTiNoOf.has(x));
  if (missingRepl.length)
    for (const r of await db.accountDocument.findMany({ where: { id: { in: missingRepl } }, select: { id: true, docNo: true } })) srcTiNoOf.set(r.id, r.docNo);
  const replNotesOfSrc = new Map<string, string[]>();
  const receiptSrc = new Set(docs.filter((d) => d.docType === "RECEIPT").map((d) => d.id));
  for (const t of srcTis) {
    const arr = replNotesOfSrc.get(t.sourceDocId!) ?? [];
    // ACC T2.5 ▸ ใบเต็มรูปที่ออกจากใบเสร็จ (ขอผ่านลิงก์/ออกเอง) — ภาษีอยู่ในแถวของใบเสร็จนี้แล้ว ⇒ บอกเลขใบกำกับ ไม่นับซ้ำ (skill CASE §1.5) ◂
    if (receiptSrc.has(t.sourceDocId!) && t.status !== "VOIDED" && t.status !== "CANCELLED" && t.status !== "DRAFT")
      arr.push(`ออกใบกำกับภาษีเต็มรูปเลขที่ ${t.docNo} ลงวันที่ ${fmtThDate(t.issueDate)} ตามใบเสร็จนี้ (ภาษีอยู่ในแถวนี้ ไม่นับซ้ำ)`);
    if (t.replacedById) arr.push(`ใบกำกับภาษีเลขที่ ${t.docNo} ยกเลิก — ออกใบกำกับภาษีฉบับใหม่แทนแล้ว เลขที่ ${srcTiNoOf.get(t.replacedById) ?? "-"}${t.voidReason ? ` (${t.voidReason})` : ""}`);
    if (t.note?.startsWith("ออกแทนใบกำกับภาษีฉบับเดิมเลขที่")) arr.push(`ใบกำกับภาษีเลขที่ ${t.docNo}: ${t.note}`);
    replNotesOfSrc.set(t.sourceDocId!, arr);
  }
  const depTiOf = new Map<string, (typeof depTis)[number]>();
  for (const t of depTis) {
    const cur = depTiOf.get(t.sourceDocId!);
    const live = t.status !== "VOIDED" && t.status !== "CANCELLED";
    if (!cur || live) depTiOf.set(t.sourceDocId!, t);
  }

  const buyerOf = (d: Doc | undefined) => {
    const snap = (d?.contactSnapshot ?? null) as { name?: string; taxId?: string; branchCode?: string } | null;
    // audit 1214 R3 กลาง 2 ▸ มี snapshot = ที่สุด (ช่องว่างไม่ตกไปผู้ติดต่อปัจจุบัน) · §18 รายงาน ม.87 ตามใบกำกับที่ออก ◂
    const pick = (k: "name" | "taxId" | "branchCode") => (snap ? (snap[k] ?? "") : (d?.contact?.[k] ?? "")) || "";
    const taxId = pick("taxId").trim();
    return {
      buyerName: pick("name").trim(),
      buyerTaxId: taxId,
      // สาขาผู้ซื้อมีความหมายเมื่อผู้ซื้อมีเลขผู้เสียภาษี (ผู้ประกอบการจดทะเบียน) เท่านั้น
      buyerBranchCode: taxId ? pick("branchCode").trim() || "00000" : "",
    };
  };

  // ── 3) แถวรายใบ ──
  const docRows: SalesTaxRow[] = [];
  const abbBills: SalesTaxRow[] = [];
  for (const s of sources.values()) {
    if (s.vat === 0 && !s.hasOriginal && !s.zeroReversed) continue; // ไม่มีอะไรในเดือนนี้
    const reversed = s.reversalVat !== 0 || !!s.zeroReversed;
    const sameMonthCancel = s.hasOriginal && reversed && s.vat === 0;
    const laterMonthCancel = !s.hasOriginal && reversed;
    if (s.vat === 0 && !sameMonthCancel && !s.zeroOnly) continue; // คู่บวกลบอื่น (ไม่ใช่การยกเลิก) — ไม่มียอดให้รายงาน

    let doc: Doc | undefined;
    let meta: PosBillMeta | undefined;
    if (s.refType === "AccountDocument") doc = docMap.get(s.refId);
    if (s.refType === "PosSale") {
      meta = posMeta.get(s.refId);
      const cands = posDocsBySale.get(s.refId) ?? [];
      const live = (d: Doc) => d.status !== "CANCELLED" && d.status !== "VOIDED";
      const abb = cands.find((d) => d.docType === "TAX_INVOICE_ABB");
      const full = abb?.supersededByDocId ? cands.find((d) => d.id === abb.supersededByDocId) : undefined;
      doc =
        full ??
        cands.find((d) => d.docType !== "TAX_INVOICE_ABB" && live(d)) ??
        abb ??
        cands.find((d) => d.docType !== "TAX_INVOICE_ABB") ??
        undefined;
    }

    const tipRev = s.refType === "PosSale" ? (tipRevBySale.get(s.refId) ?? 0) : 0;
    const tipGross = tipRev !== 0 && meta ? Math.sign(tipRev) * meta.tipSatang : 0;
    const tipVat = tipGross !== 0 ? Math.sign(tipGross) * splitIncludedVat(Math.abs(tipGross), stdRateBp).vatSatang : 0;
    if (s.zeroOnly && s.refType === "PosSale" && !doc) continue; // ACC T1.8 ▸ ไม่มีเอกสาร = ไม่มีมูลค่าขายให้แยกกลุ่ม (เช่น ใบคืนรายการเก็บแทน) ◂
    const notes: string[] = [];
    const isAbb = s.refType === "PosSale" && (doc?.docType === "TAX_INVOICE_ABB" || (!doc && meta?.docType === "SALE" && meta.sourceModule !== "POS_DEPOSIT"));
    const depTi = doc?.docType === "DEPOSIT_RECEIPT" ? depTiOf.get(doc.id) : undefined;
    const docNo = depTi?.docNo ?? doc?.docNo ?? meta?.receiptNo ?? s.journalNo;
    const date = laterMonthCancel ? (s.reversalDate ?? s.firstDate) : depTi?.issueDate ?? doc?.issueDate ?? meta?.paidAt ?? s.firstDate;
    const sign: 1 | -1 = (doc?.docType === "CREDIT_NOTE" || meta?.docType === "REFUND" ? -1 : 1) as 1 | -1; // ACC T1.8 ▸ ยกเลิกข้ามเดือนของบิล VAT 0 = ติดลบ — กลับทิศฐานในข้อ T1.3 ด้านล่าง (zeroOnly) ◂

    let parts: RatePart[];
    if (sameMonthCancel) {
      const p = rateGroupsOf(doc ? { vatMode: doc.vatMode, discountAmount: doc.discountAmount, grandTotal: doc.grandTotal + tipGross, lines: doc.lines, vatRounding: doc.vatRounding } : null, 0, stdRateBp, { sign, grossFallback: meta ? meta.grandTotalSatang + tipGross : undefined });
      parts = (p.length ? p : [{ rateBp: stdRateBp, base: 0, vat: 0 }]).map((x) => ({ rateBp: x.rateBp, base: 0, vat: 0 }));
    } else {
      parts = rateGroupsOf(
        doc ? { vatMode: doc.vatMode, discountAmount: doc.discountAmount, grandTotal: doc.grandTotal + tipGross, lines: doc.lines, vatRounding: doc.vatRounding } : null,
        s.vat,
        stdRateBp,
        { sign, grossFallback: meta ? meta.grandTotalSatang + tipGross : undefined },
      );
      // ACC T1.3 (+ บิล POS T1.8) ▸ ใบ 0%/ยกเว้น ที่ถูกยกเลิกข้ามเดือน: ไม่มียอดภาษีให้กลับทิศ ⇒ กลับทิศฐานเอง ◂
      if (s.zeroOnly && laterMonthCancel) parts = parts.map((x) => ({ ...x, base: -x.base }));
    }
    // ACC T1.9 ▸ รายการบัญชีที่ไม่มีเอกสาร (JV มือ ฯลฯ) = ปรับยอดภาษีอย่างเดียว ไม่มีมูลค่าขาย ⇒ ฐาน 0
    //   (เดิมเดาฐานจากยอดภาษี → ยอดขายใน ภ.พ.30 เพี้ยน + ข้อตรวจฐาน×อัตราแดง — ภาพจอ T1.7: JV −50 ได้ฐาน 50) ◂
    if (s.refType === "JOURNAL") parts = [{ rateBp: stdRateBp, base: s.marketplaceEntryId ? (mktBase.get(s.marketplaceEntryId) ?? 0) : s.giftCardEntryId ? (mktBase.get(s.giftCardEntryId) ?? 0) : 0, vat: s.vat }];

    // หมายเหตุ
    const cancelReason = doc?.voidReason ? ` (${doc.voidReason})` : "";
    if (doc?.replacedById) notes.push(`ออกใบกำกับภาษีฉบับใหม่แทนแล้ว เลขที่ ${replNoOf.get(doc.replacedById) ?? "-"}${cancelReason}`);
    if (doc?.docType === "TAX_INVOICE" && doc.note?.startsWith("ออกแทนใบกำกับภาษีฉบับเดิมเลขที่")) notes.push(doc.note);
    if (sameMonthCancel) notes.push(`ยกเลิกภายในเดือนนี้ — ไม่มียอดภาษี${cancelReason}`);
    if (laterMonthCancel) {
      const origDate = doc?.issueDate ?? meta?.paidAt ?? null;
      notes.push(`ยกเลิก${DOC_TYPE_TH[depTi ? "TAX_INVOICE" : (doc?.docType ?? "")] ?? "เอกสาร"}เลขที่ ${docNo}${origDate ? ` ลงวันที่ ${fmtThDate(origDate)}` : ""} (ลงไว้ในเดือนก่อน)${cancelReason}`);
    }
    if (doc && (doc.docType === "CREDIT_NOTE" || doc.docType === "DEBIT_NOTE") && doc.sourceDocId) {
      const src = refDocMap.get(doc.sourceDocId);
      notes.push(`${DOC_TYPE_TH[doc.docType]} อ้างอิง${DOC_TYPE_TH[src?.docType ?? ""] ?? "เอกสาร"}เลขที่ ${src?.docNo ?? "-"}${src ? ` ลงวันที่ ${fmtThDate(src.issueDate)}` : ""}${doc.adjustReason ? ` · ${doc.adjustReason}` : ""}`);
    }
    if (doc) for (const n of replNotesOfSrc.get(doc.id) ?? []) notes.push(n); // ACC T2c A7 ◂
    const replacedAbb = doc ? abbOfTx.get(doc.id) : undefined;
    if (replacedAbb) notes.push(`ออกใบกำกับภาษีเต็มรูปแทนใบกำกับภาษีอย่างย่อเลขที่ ${replacedAbb.docNo ?? "-"} (ใบย่อไม่นับซ้ำ)`);
    if (doc?.docType === "DEPOSIT_RECEIPT")
      notes.push(depTi ? `ใบกำกับภาษีของเงินมัดจำ ตามใบรับเงินมัดจำเลขที่ ${doc.docNo ?? "-"} (ภาษีเกิดเมื่อรับชำระ)` : "รับเงินมัดจำ (ภาษีเกิดเมื่อรับชำระ)");
    if (s.refType === "PosSale" && !doc) notes.push("บิล POS ไม่มีเอกสารบัญชี — ฐานจากยอดบิล");
    if (tipGross !== 0) notes.push(`รวมทิปที่ลงเป็นรายได้ ${(tipGross / 100).toFixed(2)} บาท (ภาษี ${(tipVat / 100).toFixed(2)})`);
    if (s.refType === "JOURNAL")
      notes.push(s.giftCardEntryId ? `ใช้บัตรกำนัลนอกหน้าขาย ${s.journalNo} (ภาษีขายตอนใช้บัตร · ฐานจากรายได้ในใบสำคัญ — ใบกำกับภาษีต้องออกจากระบบที่ขาย)` : s.marketplaceEntryId ? `ยอดขายผ่านตลาดออนไลน์ ${s.journalNo}${s.memo ? ` · ${s.memo}` : ""} (ฐานจากรายได้ในใบสำคัญ)` : s.manual ? `รายการปรับปรุงมือ ${s.journalNo}${s.memo ? ` · ${s.memo}` : ""} (JV ที่บันทึกเอง — ไม่มีใบกำกับ)` : `รายการบัญชี ${s.journalNo}${s.memo ? ` · ${s.memo}` : ""} (ไม่มีเอกสาร)`);

    const sum = sumParts(parts);
    const row: SalesTaxRow = {
      key: s.key,
      kind: s.refType === "JOURNAL" ? "JOURNAL" : isAbb && !laterMonthCancel ? "ABB" : "DOC",
      date: bkkYmd(date),
      docNo,
      docType: doc?.docType ?? (meta ? (meta.docType === "REFUND" ? "POS_REFUND" : "POS_SALE") : undefined),
      ...(isAbb ? { buyerName: buyerOf(doc).buyerName, buyerTaxId: "", buyerBranchCode: "" } : buyerOf(doc)),
      parts,
      base: sum.base,
      vat: sum.vat,
      notes,
      cancelled: sameMonthCancel || laterMonthCancel,
      docId: doc?.id,
      unitId: meta?.unitId ?? null,
      unitName: meta?.unitName ?? null,
      deviceCode: meta?.deviceCode ?? null,
      deviceName: meta?.deviceName ?? null,
      posRegNo: meta?.posRegNo ?? null,
      posVat: meta ? (meta.docType === "REFUND" ? -meta.vatSatang : meta.vatSatang) + tipVat : null,
      posHasDeposit: meta?.hasDeposit ?? false,
      ...(s.manual ? { manual: true, buyerName: "รายการปรับปรุงมือ" } : {}),
    };
    const bad = row.kind === "JOURNAL" ? undefined : parts.find((p) => !partConsistent(p, baseVatTolerance(row)));
    if (bad) row.flag = `ฐาน ${(bad.base / 100).toFixed(2)} × อัตรา ไม่ตรงกับภาษี ${(bad.vat / 100).toFixed(2)}`;
    if (row.kind === "ABB") abbBills.push(row);
    else docRows.push(row);
  }

  // ── 4) ACC T2c A1 ▸ ใบแทน (ม.86/12 + ประกาศ VAT ฉ.36 · skill §14 [V]): "บันทึกในรายงานภาษีขายเดือนที่ออก" ⇒ แถวหมายเหตุในเดือนของวันที่ออกใบแทน
  //   ไม่มีฐาน/ภาษี (ยอดอยู่ในเดือนของใบกำกับเดิม) ⇒ ยอดรวม · กลุ่มอัตรา · ข้อตรวจ ไม่เปลี่ยน ◂
  docRows.push(...(await substituteNoteRows(db, periodKey, buyerOf as (d: unknown) => ReturnType<typeof buyerOf>)));

  const rows = sortRows([...docRows, ...summarizeAbb(abbBills, abbMode)]);
  for (const r of rows) {
    if (r.kind !== "ABB_SUMMARY" || r.flag) continue;
    const bad = r.parts.find((p) => !partConsistent(p, baseVatTolerance(r)));
    if (bad) r.flag = `ฐาน × อัตรา ไม่ตรงกับภาษี`;
  }
  const { groups } = groupByRate(rows, stdRateBp);
  const total = sumParts(rows.flatMap((r) => r.parts));
  const manualRows = rows.filter((r) => r.manual);
  return {
    periodKey, header, abbMode, abbModeSetting, stdRateBp, rows, groups, total, glVat,
    checks: buildChecks(rows, total.vat, glVat, null, outputLedger),
    outputLedger,
    manualAdjustments: { count: manualRows.length, vat: manualRows.reduce((n, r) => n + r.vat, 0) },
  };
}

/** ACC T2c A1 ▸ แถวหมายเหตุของใบแทนที่ออกในเดือน (อ่านจากประวัติการพิมพ์ T2.7 · kind SUBSTITUTE) */
async function substituteNoteRows(
  db: ReturnType<typeof tenantDb>,
  periodKey: string,
  buyerOf: (d: unknown) => { buyerName: string; buyerTaxId: string; buyerBranchCode: string },
): Promise<SalesTaxRow[]> {
  const from = new Date(`${periodKey}-01T00:00:00+07:00`);
  if (Number.isNaN(from.getTime())) return [];
  const to = new Date(from);
  to.setUTCMonth(to.getUTCMonth() + 1);
  const subs = await db.accountDocumentPrint.findMany({
    where: { kind: "SUBSTITUTE", substituteDate: { gte: from, lt: to } },
    select: {
      id: true,
      substituteSeq: true,
      substituteReason: true,
      substituteDate: true,
      document: { select: { id: true, docNo: true, docType: true, issueDate: true, contactSnapshot: true, contact: { select: { name: true, taxId: true, branchCode: true } } } },
    },
    orderBy: [{ substituteDate: "asc" }, { createdAt: "asc" }],
  });
  return subs
    .filter((p) => p.document.docType === "TAX_INVOICE")
    .map((p) => ({
      key: `SUBSTITUTE:${p.id}`,
      kind: "DOC" as const,
      date: bkkYmd(p.substituteDate!),
      docNo: p.document.docNo ?? "-",
      docType: "TAX_INVOICE",
      ...buyerOf(p.document),
      parts: [],
      base: 0,
      vat: 0,
      notes: [
        `ใบแทน ครั้งที่ ${p.substituteSeq ?? 1} ของใบกำกับภาษีเลขที่ ${p.document.docNo ?? "-"} ลงวันที่ ${fmtThDate(p.document.issueDate)}${p.substituteReason ? ` · สาเหตุ: ${p.substituteReason}` : ""} (ม.86/12 — ยอดภาษีอยู่ในเดือนของใบเดิม ไม่นับซ้ำ)`,
      ],
      noteOnly: true,
      docId: p.document.id,
    }));
}

/**
 * ข้อตรวจกระทบยอด (ไม่บล็อก): ① รายงาน = GL 2200 ② รายงาน = ภาษีขายของ ภ.พ.30 ③ ฐานสอดคล้องภาษีทุกแถว ④ ภาษีบิล POS = ภาษีบนบิลต้นทาง
 * pp30Vat = null ⇒ ใช้ glVat (ผู้เรียก pp30 ส่งยอดของตัวเองมาเทียบ)
 */
export function buildChecks(
  rows: SalesTaxRow[],
  reportVat: number,
  glVat: number,
  pp30Vat: number | null,
  /** ACC T1.9 ▸ บัญชีภาษีขายตาม mapping (ป้ายข้อตรวจ) — ไม่ส่ง = ป้ายกลาง ◂ */
  ledger?: { code: string; name: string } | null,
): SalesTaxCheck[] {
  const flat = rows.flatMap((r) => (r.kind === "ABB_SUMMARY" ? (r.bills ?? []) : [r]));
  const flagged = rows.filter((r) => r.flag);
  const posRows = flat.filter((r) => r.posVat !== null && r.posVat !== undefined && !r.cancelled && !r.posHasDeposit);
  const posMismatch = posRows.filter((r) => r.vat !== r.posVat);
  const posVatSum = posRows.reduce((n, r) => n + (r.posVat ?? 0), 0);
  const posRepSum = posRows.reduce((n, r) => n + r.vat, 0);
  return [
    { key: "GL_2200", label: `ภาษีขายในรายงาน = ยอดเคลื่อนไหวบัญชี${ledger ? ` ${ledger.code} ${ledger.name}` : "ภาษีขาย"} ของเดือน`, ok: reportVat === glVat, expected: glVat, actual: reportVat },
    { key: "PP30", label: "ภาษีขายในรายงาน = ภาษีขายของ ภ.พ.30", ok: reportVat === (pp30Vat ?? glVat), expected: pp30Vat ?? glVat, actual: reportVat },
    {
      key: "BASE_VAT",
      label: "ฐานภาษีสอดคล้องกับภาษีทุกแถว (ฐาน × อัตรา ≈ ภาษี)",
      ok: flagged.length === 0,
      expected: 0,
      actual: flagged.length,
      ...(flagged.length ? { detail: flagged.map((r) => r.docNo).join(", ") } : {}),
    },
    {
      key: "POS_BILLS",
      label: "ภาษีของบิล POS ในรายงาน = ภาษีบนบิลต้นทาง (ไม่รวมบิลที่ยกเลิก/จ่ายด้วยมัดจำ)",
      ok: posMismatch.length === 0,
      expected: posVatSum,
      actual: posRepSum,
      ...(posMismatch.length ? { detail: posMismatch.map((r) => r.docNo).join(", ") } : {}),
    },
  ];
}
