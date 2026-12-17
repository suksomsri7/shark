// asset.ts — ทะเบียนสินทรัพย์ถาวร + ค่าเสื่อมราคา (เส้นตรง) + ขาย/ตัดจำหน่าย (P3)
// อ้างสเปค docs/modules/12-account.md §3.6 (สินทรัพย์) · §7.10 (ค่าเสื่อม Dr6800/Cr16x9) · F8 (cron รายเดือน)
// เจ้าของไฟล์ = Asset-P3 agent · ห้ามแตะ prisma/gl/coa/service/actions/ui
// เงิน Int สตางค์ล้วน · ค่าเสื่อม = $transaction คู่กับ gl.postDepreciation · idempotent ต่อ (assetId, periodKey)
// double-entry ยืนยันฝั่ง gl (Σdebit == Σcredit)

import { bkkParts, defaultPattern, formatDocNo } from "./doc-numbering"; // audit 1214 รอบ 2 (B) ◂
import { accountNow } from "./clock";
import { likeStartsWith } from "@/lib/core/ci-equals";
import { prisma } from "@/lib/core/db";
import { safeReason } from "./errors";
import type { Prisma, AccountAssetStatus } from "@prisma/client";
import { postDepreciation, postManualJV, resolveMapping, type GlCtx } from "./gl";
import { emitAssetDepreciated, emitAssetDisposed } from "./events";
import { assetTaxClassOf, assetTaxWarnings, depreciationAmountFor, isAssetTaxClass, isFullyDepreciated, type AssetTaxClass, type AssetTaxRules } from "./asset-tax";
import { bookRuleFrom, loadBookLegal } from "./legal-values";
import type { LegalWarning } from "@/lib/core/settings/legal/warnings";

type Tx = Prisma.TransactionClient;
type Db = Tx | typeof prisma;

export type AssetCtx = GlCtx; // { tenantId, systemId }

// ─────────────────── ตัวช่วยเวลา/งวด (TZ ไทย) ───────────────────

/** periodKey ของเดือนปัจจุบันตามเวลาไทย เช่น "2026-07" */
export function currentPeriodKey(now: Date = new Date()): string {
  const s = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return s.slice(0, 7);
}

/** วันสุดท้ายของงวด (ใช้เป็นวันที่ลงบัญชีค่าเสื่อม) — เที่ยงวัน UTC กันเหลื่อม TZ */
function periodEndDate(periodKey: string): Date {
  const [y, m] = periodKey.split("-").map(Number);
  // วันที่ 0 ของเดือนถัดไป = วันสุดท้ายของเดือนนี้
  return new Date(Date.UTC(y, m, 0, 12, 0, 0));
}

/**
 * audit 1214 R2 กลาง 14 ▸ งวดค่าเสื่อมรูปเดียว "YYYY-MM" — รับ "2026-1" / " 2026-01 " แล้วคืน "2026-01" · เดือนนอก 1–12 / รูปอื่น = null
 *   (เดิมเก็บตามที่กรอก ⇒ "2026-1" กับ "2026-01" เป็นคนละงวด = คิดค่าเสื่อมเดือนเดียวสองครั้ง · เทียบสตริง "2026-1" > "2026-09") ◂
 */
export function normalizePeriodKey(raw: string): string | null {
  const m = /^\s*(\d{4})-(\d{1,2})\s*$/.exec(raw ?? "");
  if (!m) return null;
  const mo = Number(m[2]);
  if (mo < 1 || mo > 12) return null;
  return `${m[1]}-${String(mo).padStart(2, "0")}`;
}

/** periodKey ต้องมาก่อนหรือเท่ากับ periodKey ของ startDepDate หรือไม่ (เริ่มคิดค่าเสื่อมได้) */
function periodStarted(startDepDate: Date, periodKey: string): boolean {
  const start = currentPeriodKey(startDepDate);
  return periodKey >= start;
}

// ─────────────────── ลิสต์บัญชีสำหรับฟอร์ม ───────────────────

export type LedgerOption = { id: string; code: string; name: string };

async function ledgersWhere(
  ctx: AssetCtx,
  filter: (code: string) => boolean,
  type: "ASSET" | "EXPENSE",
  db: Db = prisma,
): Promise<LedgerOption[]> {
  const rows = await db.accountLedger.findMany({
    where: { systemId: ctx.systemId, type, archivedAt: null },
    select: { id: true, code: true, name: true },
    orderBy: { code: "asc" },
  });
  return rows.filter((r) => filter(r.code));
}

/** บัญชีสินทรัพย์ 16xx (ไม่ลงท้าย 9 = ตัวสินทรัพย์ ไม่ใช่ค่าเสื่อมสะสม) */
export function listAssetAccounts(ctx: AssetCtx, db?: Db) {
  return ledgersWhere(ctx, (c) => c.startsWith("16") && !c.endsWith("9"), "ASSET", db);
}

/** บัญชีค่าเสื่อมสะสม 16x9 */
export function listAccumAccounts(ctx: AssetCtx, db?: Db) {
  return ledgersWhere(ctx, (c) => c.startsWith("16") && c.endsWith("9"), "ASSET", db);
}

/** บัญชีค่าใช้จ่ายค่าเสื่อม 68xx (default 6800) */
export function listExpenseAccounts(ctx: AssetCtx, db?: Db) {
  return ledgersWhere(ctx, (c) => c.startsWith("68") || c.startsWith("6"), "EXPENSE", db);
}

/** บัญชีเงิน (สำหรับเงินรับจากการขายสินทรัพย์) */
export async function listFinanceAccounts(ctx: AssetCtx): Promise<
  { id: string; name: string; ledgerAccountId: string | null; type: string }[]
> {
  return prisma.accountFinance.findMany({
    where: { systemId: ctx.systemId, archivedAt: null },
    select: { id: true, name: true, ledgerAccountId: true, type: true },
    orderBy: { createdAt: "asc" },
  });
}

/** เอกสารซื้อสินทรัพย์ (ASSET_PURCHASE) ที่ยังไม่ได้ขึ้นทะเบียน — ใช้เป็น sourceDocumentId */
/** audit 1214 H-04b — เอกสารซื้อสินทรัพย์ใบนี้ขึ้นทะเบียนแล้วหรือยัง (ปุ่มชวนขึ้นทะเบียนบนหน้าเอกสาร) */
export async function isAssetDocRegistered(ctx: AssetCtx, documentId: string): Promise<boolean> {
  return (await prisma.accountFixedAsset.count({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, sourceDocumentId: documentId } })) > 0;
}

export async function listAssetSourceDocs(ctx: AssetCtx): Promise<
  {
    id: string;
    docNo: string | null;
    issueDate: Date;
    base: number;
    contactName: string | null;
    /** audit 1214 H-04b — ค่าเริ่มของฟอร์มขึ้นทะเบียน: ชื่อรายการแรก + บัญชีสินทรัพย์ที่เอกสารลงจริง (บรรทัดแรกที่ระบุ) */
    firstLineName: string | null;
    lineAccountId: string | null;
    issued: boolean;
  }[]
> {
  const registered = await prisma.accountFixedAsset.findMany({
    where: { systemId: ctx.systemId, sourceDocumentId: { not: null } },
    select: { sourceDocumentId: true },
  });
  const used = new Set(registered.map((r) => r.sourceDocumentId!));
  const docs = await prisma.accountDocument.findMany({
    where: { systemId: ctx.systemId, docType: "ASSET_PURCHASE", voidedAt: null },
    select: {
      id: true,
      docNo: true,
      issueDate: true,
      subTotal: true,
      discountAmount: true,
      contact: { select: { name: true } },
      status: true,
      lines: { select: { description: true, accountId: true }, orderBy: { sortOrder: "asc" } },
    },
    orderBy: { issueDate: "desc" },
  });
  // audit 1214 FIN (B2 5c) ▸ ใบลดหนี้ที่รับซึ่งออกแล้วก่อนขึ้นทะเบียน ลด 16xx ไปแล้ว ⇒ ค่าเริ่มของราคาทุน = ฐานสุทธิหลังหักใบลดหนี้ ◂
  const cns = docs.length
    ? await prisma.accountDocument.findMany({
        where: { systemId: ctx.systemId, docType: "CREDIT_NOTE_RECEIVED", sourceDocId: { in: docs.map((d) => d.id) }, status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] } },
        select: { sourceDocId: true, subTotal: true, discountAmount: true },
      })
    : [];
  const credited = new Map<string, number>();
  for (const c of cns) credited.set(c.sourceDocId!, (credited.get(c.sourceDocId!) ?? 0) + c.subTotal - c.discountAmount);
  return docs
    .filter((d) => !used.has(d.id))
    .map((d) => ({
      id: d.id,
      docNo: d.docNo,
      issueDate: d.issueDate,
      base: d.subTotal - d.discountAmount - (credited.get(d.id) ?? 0), // ยอดที่ลง 16xx (ไม่รวม VAT ซื้อ) หลังหักใบลดหนี้ที่รับ
      contactName: d.contact?.name ?? null,
      // ชื่อในบรรทัดเก็บแบบ "ชื่อ\nคำอธิบาย" (packDescription) — ใช้บรรทัดแรกเป็นชื่อสินทรัพย์
      firstLineName: d.lines[0]?.description.split("\n")[0]?.trim() || null,
      lineAccountId: d.lines.find((l) => l.accountId)?.accountId ?? null,
      issued: d.status !== "DRAFT",
    }));
}

// ─────────────────── ทะเบียน + net book value ───────────────────

export type AssetRow = {
  id: string;
  code: string;
  name: string;
  category: string | null;
  acquiredDate: Date;
  startDepDate: Date;
  cost: number;
  salvageValue: number;
  usefulLifeMonths: number;
  status: AccountAssetStatus;
  monthsDepreciated: number;
  accumDepreciation: number; // ค่าเสื่อมสะสม (สตางค์)
  netBookValue: number; // cost − accum
  disposalAmount: number | null;
  disposedAt: Date | null;
  /** ACC T4.3 ▸ ประเภททางภาษี (LAND = ไม่คิดค่าเสื่อม) ◂ */
  taxClass: AssetTaxClass;
  /** audit 1214 FIN (B2 5c) ▸ ราคาทุนก่อนปรับด้วยใบลดหนี้ (null = ไม่เคยปรับ) ◂ */
  originalCost: number | null;
  /** WO B4 additive — บัญชีที่ผูก (สินทรัพย์ · ค่าเสื่อมสะสม · ค่าใช้จ่าย) ชุดเดียวกับ `assetDetail` */
  accounts: { asset: LedgerOption | null; accum: LedgerOption | null; expense: LedgerOption | null };
};

export async function listAssets(ctx: AssetCtx): Promise<AssetRow[]> {
  const assets = await prisma.accountFixedAsset.findMany({
    where: { systemId: ctx.systemId },
    orderBy: { code: "asc" },
  });
  const sums = await prisma.accountDepreciation.groupBy({
    by: ["assetId"],
    where: { systemId: ctx.systemId },
    _sum: { amount: true },
    _count: { _all: true },
  });
  // บัญชีที่ผูก — ดึงเป็นชุดเดียว (id ซ้ำกันเยอะ ⇒ 1 query ไม่ใช่ 3 ต่อสินทรัพย์)
  const ledgerIds = [
    ...new Set(assets.flatMap((a) => [a.assetAccountId, a.accumAccountId, a.expenseAccountId])),
  ];
  const ledgers = ledgerIds.length
    ? await prisma.accountLedger.findMany({
        where: { systemId: ctx.systemId, id: { in: ledgerIds } },
        select: { id: true, code: true, name: true },
      })
    : [];
  const ledgerById = new Map(ledgers.map((l) => [l.id, l]));
  const byAsset = new Map(sums.map((s) => [s.assetId, s]));
  return assets.map((a) => {
    const s = byAsset.get(a.id);
    const accum = s?._sum.amount ?? 0;
    return {
      id: a.id,
      code: a.code,
      name: a.name,
      category: a.category,
      acquiredDate: a.acquiredDate,
      startDepDate: a.startDepDate,
      cost: a.cost,
      salvageValue: a.salvageValue,
      usefulLifeMonths: a.usefulLifeMonths,
      status: a.status,
      monthsDepreciated: s?._count._all ?? 0,
      accumDepreciation: accum,
      netBookValue: a.cost - accum,
      disposalAmount: a.disposalAmount,
      disposedAt: a.disposedAt,
      taxClass: assetTaxClassOf(a.taxClass),
      originalCost: a.originalCost,
      accounts: {
        asset: ledgerById.get(a.assetAccountId) ?? null,
        accum: ledgerById.get(a.accumAccountId) ?? null,
        expense: ledgerById.get(a.expenseAccountId) ?? null,
      },
    };
  });
}

export async function getAsset(ctx: AssetCtx, assetId: string) {
  return prisma.accountFixedAsset.findFirst({
    where: { id: assetId, systemId: ctx.systemId },
    include: { depreciations: { orderBy: { periodKey: "asc" } } },
  });
}

// ─────────────────── ขึ้นทะเบียนสินทรัพย์ ───────────────────

export type RegisterInput = {
  name: string;
  category?: string | null;
  acquiredDate: Date;
  startDepDate: Date;
  cost: number; // สตางค์
  salvageValue: number; // สตางค์ (≥ 100)
  usefulLifeMonths: number;
  assetAccountId: string; // 16xx
  accumAccountId: string; // 16x9
  expenseAccountId: string; // 6800
  sourceDocumentId?: string | null;
  note?: string | null;
  /** ACC T4.3 ▸ ประเภททางภาษี (ไม่ส่ง = ทรัพย์สินอื่น) ◂ */
  taxClass?: AssetTaxClass | null;
};

export type RegisterResult = { ok: true; id: string; code: string; /** ACC T4.3 ▸ คำเตือนทางภาษี (ไม่บล็อก) ◂ */ warnings: LegalWarning[] } | { ok: false; reason: string };

/** ACC T4.3 ▸ เพดานค่าเสื่อมทางภาษีของสมุด ณ วันที่ (ตาราง "สมุดบัญชี" · ร้านทับได้) — 1 คิวรีค่าตั้ง ◂ */
export async function assetTaxRulesOf(ctx: AssetCtx, date: Date): Promise<AssetTaxRules> {
  const legal = await loadBookLegal(ctx);
  const r = (rule: Parameters<typeof bookRuleFrom>[1]) => bookRuleFrom(legal, rule, date);
  const b = r("DEP_MAX_RATE_BUILDING"), t = r("DEP_MAX_RATE_TEMP_BUILDING"), i = r("DEP_MAX_RATE_INTANGIBLE"), o = r("DEP_MAX_RATE_OTHER"), c = r("DEP_COMPUTER_MIN_PERIODS"), car = r("DEP_PASSENGER_CAR_COST_CAP");
  return {
    buildingBp: b.value,
    tempBuildingBp: t.value,
    intangibleBp: i.value,
    otherBp: o.value,
    computerPeriods: c.value,
    carCapSatang: car.value,
    sources: { building: b.row?.source, tempBuilding: t.row?.source, intangible: i.row?.source, other: o.row?.source, computer: c.row?.source, carCap: car.row?.source },
  };
}

/** ACC T4.3 ▸ เปลี่ยนประเภททางภาษีของสินทรัพย์ (เช่น ทำเครื่องหมายว่าเป็นที่ดิน) — คืนคำเตือนของประเภทใหม่ ◂ */
export async function setAssetTaxClass(
  ctx: AssetCtx,
  assetId: string,
  taxClass: string,
): Promise<{ ok: true; taxClass: AssetTaxClass; warnings: LegalWarning[]; depreciatedBefore: number } | { ok: false; reason: string }> {
  if (!isAssetTaxClass(taxClass)) return { ok: false, reason: "ประเภททางภาษีไม่ถูกต้อง" };
  const a = await prisma.accountFixedAsset.findFirst({ where: { id: assetId, systemId: ctx.systemId }, select: { id: true, name: true, cost: true, usefulLifeMonths: true, status: true } });
  if (!a) return { ok: false, reason: "ไม่พบสินทรัพย์" };
  if (a.status === "DISPOSED" || a.status === "WRITTEN_OFF") return { ok: false, reason: "สินทรัพย์นี้จำหน่าย/ตัดบัญชีไปแล้ว — เปลี่ยนประเภทไม่ได้" };
  const dep = await prisma.accountDepreciation.aggregate({ where: { assetId: a.id }, _sum: { amount: true } });
  await prisma.accountFixedAsset.update({ where: { id: a.id }, data: { taxClass } });
  const rules = await assetTaxRulesOf(ctx, new Date());
  return { ok: true, taxClass, warnings: assetTaxWarnings({ name: a.name, taxClass, cost: a.cost, usefulLifeMonths: a.usefulLifeMonths }, rules), depreciatedBefore: dep._sum.amount ?? 0 };
}

export async function registerAsset(ctx: AssetCtx, input: RegisterInput): Promise<RegisterResult> {
  const name = input.name.trim();
  if (!name) return { ok: false, reason: "กรุณากรอกชื่อสินทรัพย์" };
  if (!Number.isFinite(input.cost) || input.cost <= 0) return { ok: false, reason: "มูลค่าต้นทุนต้องมากกว่า 0" };
  if (!Number.isFinite(input.salvageValue) || input.salvageValue < 100)
    return { ok: false, reason: "มูลค่าซากต้องไม่น้อยกว่า 100 สตางค์ (1 บาท)" };
  if (input.salvageValue >= input.cost) return { ok: false, reason: "มูลค่าซากต้องน้อยกว่าต้นทุน" };
  if (!Number.isInteger(input.usefulLifeMonths) || input.usefulLifeMonths < 1)
    return { ok: false, reason: "อายุการใช้งานต้องเป็นจำนวนเดือน ≥ 1" };
  if (!input.assetAccountId || !input.accumAccountId || !input.expenseAccountId)
    return { ok: false, reason: "กรุณาเลือกบัญชีสินทรัพย์ / ค่าเสื่อมสะสม / ค่าใช้จ่าย" };
  if (isNaN(input.acquiredDate.getTime()) || isNaN(input.startDepDate.getTime()))
    return { ok: false, reason: "วันที่ไม่ถูกต้อง" };

  try {
    const res = await prisma.$transaction(async (tx) => {
      // ตรวจว่า 3 บัญชีเป็นของ system นี้จริง
      const ledgers = await tx.accountLedger.findMany({
        where: {
          systemId: ctx.systemId,
          id: { in: [input.assetAccountId, input.accumAccountId, input.expenseAccountId] },
        },
        select: { id: true },
      });
      if (new Set(ledgers.map((l) => l.id)).size < 3)
        throw new Error("บัญชีที่เลือกไม่อยู่ในผังบัญชีของระบบนี้");

      // ตรวจ source doc (ถ้ามี) เป็น ASSET_PURCHASE ของ system + ยังไม่ถูกใช้
      if (input.sourceDocumentId) {
        // audit 1214 R3 กลาง 7 ▸ ล็อกเอกสารต้นทาง (ลำดับเดียวกับยกเลิกเอกสาร) + ต้องเป็นเอกสารที่มีผล — ร่าง/ยกเลิกแล้วขึ้นทะเบียนไม่ได้ ◂
        await tx.$queryRaw`SELECT "id" FROM "AccountDocument" WHERE "id" = ${input.sourceDocumentId} AND "systemId" = ${ctx.systemId} FOR UPDATE`;
        const doc = await tx.accountDocument.findFirst({
          where: { id: input.sourceDocumentId, systemId: ctx.systemId, docType: "ASSET_PURCHASE" },
          select: { id: true, status: true },
        });
        if (!doc) throw new Error("ไม่พบเอกสารซื้อสินทรัพย์ต้นทาง");
        if (doc.status === "DRAFT" || doc.status === "VOIDED" || doc.status === "CANCELLED") throw new Error("เอกสารซื้อสินทรัพย์ยังไม่มีผล (ร่าง/ยกเลิกแล้ว) — ออกเอกสารก่อนจึงขึ้นทะเบียนได้");
        const dup = await tx.accountFixedAsset.findFirst({
          where: { systemId: ctx.systemId, sourceDocumentId: input.sourceDocumentId },
          select: { id: true },
        });
        if (dup) throw new Error("เอกสารนี้ขึ้นทะเบียนสินทรัพย์ไปแล้ว");
      }

      const code = await nextAssetCode(ctx, tx);
      const asset = await tx.accountFixedAsset.create({
        data: {
          tenantId: ctx.tenantId,
          systemId: ctx.systemId,
          code,
          name,
          category: input.category?.trim() || null,
          acquiredDate: input.acquiredDate,
          startDepDate: input.startDepDate,
          cost: Math.round(input.cost),
          salvageValue: Math.round(input.salvageValue),
          usefulLifeMonths: input.usefulLifeMonths,
          assetAccountId: input.assetAccountId,
          accumAccountId: input.accumAccountId,
          expenseAccountId: input.expenseAccountId,
          sourceDocumentId: input.sourceDocumentId || null,
          note: input.note?.trim() || null,
          taxClass: input.taxClass && isAssetTaxClass(input.taxClass) && input.taxClass !== "OTHER" ? input.taxClass : null,
        },
        select: { id: true, code: true },
      });

      // ผูกกลับบรรทัดเอกสารต้นทาง (assetId) เพื่อ audit trail
      if (input.sourceDocumentId) {
        await tx.accountDocumentLine.updateMany({
          where: { documentId: input.sourceDocumentId, systemId: ctx.systemId, assetId: null },
          data: { assetId: asset.id },
        });
      }
      return asset;
    });
    const rules = await assetTaxRulesOf(ctx, input.acquiredDate);
    const warnings = assetTaxWarnings({ name, taxClass: input.taxClass ?? null, cost: Math.round(input.cost), usefulLifeMonths: input.usefulLifeMonths }, rules);
    return { ok: true, id: res.id, code: res.code, warnings };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "ขึ้นทะเบียนไม่สำเร็จ") };
  }
}

/**
 * รหัสทะเบียนสินทรัพย์ใหม่ — audit 1214 รอบ 2 (B): รูปแบบเริ่มต้นเดียวของระบบ `FA-{ปี}-{เดือน}-{0000}` (เดือนที่ขึ้นทะเบียน · เวลาไทย)
 *   เดิม `FA-<จำนวนทั้งเล่ม+1>` (FA-0001) — สินทรัพย์เดิมคงรหัสเดิม (ไม่แตะ) · รหัสใหม่คนละรูปแบบจึงไม่ชนรหัสเก่า (unique systemId+code)
 *   ลำดับ = เลขสูงสุดของเดือนนั้น + 1 (ไม่ใช่ count — ลบ/ย้ายแล้วไม่ชน)
 */
async function nextAssetCode(ctx: AssetCtx, db: Db, at: Date = accountNow()): Promise<string> {
  const { year, month } = bkkParts(at);
  const head = `FA-${year}-${month}-`;
  const rows = await db.accountFixedAsset.findMany({ where: { systemId: ctx.systemId, code: likeStartsWith(head) }, select: { code: true } });
  const max = rows.reduce((m, r) => Math.max(m, Number(/-(\d+)\s*$/.exec(r.code)?.[1] ?? 0)), 0);
  return formatDocNo(defaultPattern("FA", "MONTH"), { prefix: "FA", date: at, seq: max + 1 });
}

// ─────────────────── ค่าเสื่อมรายเดือน (เส้นตรง) ───────────────────

/** จำนวนค่าเสื่อมของงวดถัดไปสำหรับสินทรัพย์ 1 ตัว (0 = ไม่ต้องคิด/ครบแล้ว)
 *  amount = round((cost − salvage)/usefulLifeMonths) · เดือนสุดท้ายเก็บเศษให้ net book = salvage
 *  ACC T4.3 ▸ สูตรย้ายไป `asset-tax.depreciationAmountFor` (ตัวเดียวทั้งระบบ): เดือนแรกตามส่วนของวันเมื่อส่ง startDepDate ·
 *  ที่ดิน (taxClass LAND) = 0 · ไม่ส่ง startDepDate = เต็มเดือนแบบเดิม ◂ */
export function nextDepreciationAmount(a: {
  cost: number;
  salvageValue: number;
  usefulLifeMonths: number;
  monthsDepreciated: number;
  accumDepreciation: number;
  startDepDate?: Date | string | null;
  taxClass?: string | null;
  originalCost?: number | null; // audit 1214 FIN (B2 5c) ◂
}): number {
  return depreciationAmountFor(a);
}

export type DepreciationRunResult = {
  periodKey: string;
  posted: { assetId: string; code: string; amount: number; entryId: string }[];
  skipped: { assetId: string; code: string; reason: string }[];
  fullyDepreciated: string[]; // asset codes ที่ครบอายุในรอบนี้
  /** audit 1214 กลาง 14 ▸ งวดใช้ไม่ได้ (รูปผิด / งวดอนาคต) — ไม่คิดอะไรเลย ◂ */
  error?: string;
};

/** รันค่าเสื่อมของงวดหนึ่ง (เรียกจาก cron สิ้นเดือน หรือกดปุ่มเอง)
 *  - ต่อสินทรัพย์ ACTIVE ที่เริ่มคิดค่าเสื่อมแล้ว + ยังไม่มีแถวงวดนี้
 *  - $transaction: สร้าง AccountDepreciation (idempotent unique assetId+periodKey) → gl.postDepreciation → เก็บ entryId
 *  - ครบอายุ/net book ถึง salvage → status FULLY_DEPRECIATED */
export async function runDepreciation(
  ctx: AssetCtx,
  periodKeyRaw: string = currentPeriodKey(accountNow()),
): Promise<DepreciationRunResult> {
  // audit 1214 กลาง 14 ▸ งวดรูปเดียว + ห้ามงวดอนาคต (ตามนาฬิกาบัญชี) — ค่าเสื่อมเกิดเมื่อเวลาผ่านไปแล้วเท่านั้น ◂
  const periodKey = normalizePeriodKey(periodKeyRaw);
  if (!periodKey) return { periodKey: periodKeyRaw, posted: [], skipped: [], fullyDepreciated: [], error: "งวดไม่ถูกต้อง — ใช้รูปแบบ ปี-เดือน เช่น 2026-09" };
  if (periodKey > currentPeriodKey(accountNow())) return { periodKey, posted: [], skipped: [], fullyDepreciated: [], error: `งวด ${periodKey} ยังไม่ถึง — คิดค่าเสื่อมได้ถึงงวดปัจจุบันเท่านั้น` };
  const out: DepreciationRunResult = { periodKey, posted: [], skipped: [], fullyDepreciated: [] };
  const date = periodEndDate(periodKey);

  const assets = await prisma.accountFixedAsset.findMany({
    where: { systemId: ctx.systemId, status: "ACTIVE" },
    orderBy: { code: "asc" },
  });

  for (const a of assets) {
    // ACC T4.3 ▸ ที่ดินไม่คิดค่าเสื่อม (NPAEs 10.25 · พ.ร.ฎ.145 ม.4) ◂
    if (assetTaxClassOf(a.taxClass) === "LAND") {
      out.skipped.push({ assetId: a.id, code: a.code, reason: "ที่ดินไม่คิดค่าเสื่อม" });
      continue;
    }
    // เริ่มคิดค่าเสื่อมเมื่อถึงงวด startDepDate
    if (!periodStarted(a.startDepDate, periodKey)) {
      out.skipped.push({ assetId: a.id, code: a.code, reason: "ยังไม่ถึงงวดเริ่มคิดค่าเสื่อม" });
      continue;
    }

    try {
      const r = await prisma.$transaction(async (tx) => {
        // idempotent: มีแถวงวดนี้แล้ว → ข้าม
        const existing = await tx.accountDepreciation.findUnique({
          where: { assetId_periodKey: { assetId: a.id, periodKey } },
          select: { id: true },
        });
        if (existing) return { status: "dup" as const };

        // นับงวดที่คิดไปแล้ว + สะสม ณ ปัจจุบัน (ใน tx)
        const agg = await tx.accountDepreciation.aggregate({
          where: { assetId: a.id },
          _sum: { amount: true },
          _count: { _all: true },
        });
        const monthsDepreciated = agg._count._all;
        const accumDepreciation = agg._sum.amount ?? 0;
        const amount = nextDepreciationAmount({
          cost: a.cost,
          salvageValue: a.salvageValue,
          usefulLifeMonths: a.usefulLifeMonths,
          monthsDepreciated,
          accumDepreciation,
          startDepDate: a.startDepDate,
          taxClass: a.taxClass,
          originalCost: a.originalCost, // audit 1214 FIN (B2 5c) ◂
        });
        if (amount <= 0) {
          // ไม่มีค่าเสื่อมเหลือ → mark FULLY_DEPRECIATED
          await tx.accountFixedAsset.update({
            where: { id: a.id },
            data: { status: "FULLY_DEPRECIATED" },
          });
          return { status: "full" as const };
        }

        // 1) สร้างแถวค่าเสื่อม (idempotent ต่อ assetId+periodKey)
        const dep = await tx.accountDepreciation.create({
          data: {
            tenantId: ctx.tenantId,
            systemId: ctx.systemId,
            assetId: a.id,
            periodKey,
            amount,
          },
          select: { id: true },
        });

        // 2) โพสต์ journal Dr 6800 / Cr 16x9 (double-entry ยืนยันฝั่ง gl)
        const { entryId } = await postDepreciation(
          ctx,
          {
            assetId: a.id,
            periodKey,
            amount,
            expenseAccountId: a.expenseAccountId,
            accumAccountId: a.accumAccountId,
          },
          tx,
        );

        // 3) เก็บ entryId กลับแถวค่าเสื่อม
        await tx.accountDepreciation.update({ where: { id: dep.id }, data: { entryId } });

        // 4) ครบอายุ → FULLY_DEPRECIATED
        // ACC T4.3 ▸ ครบ = ฐานถูกคิดหมด (เดือนแรกเฉลี่ยตามวัน ⇒ งวดทั้งหมด = อายุ + 1 — นับเดือนอย่างเดียวจะค้างเศษ) ◂
        const nowAccum = accumDepreciation + amount;
        const fully = isFullyDepreciated({ cost: a.cost, salvageValue: a.salvageValue, accumDepreciation: nowAccum, taxClass: a.taxClass });
        if (fully) {
          await tx.accountFixedAsset.update({
            where: { id: a.id },
            data: { status: "FULLY_DEPRECIATED" },
          });
        }
        // WO D4: account.asset.depreciated ในธุรกรรมเดียวกับการโพสต์ค่าเสื่อม
        await emitAssetDepreciated(tx, ctx, { assetId: a.id, code: a.code, periodKey, amountSatang: amount });
        return { status: "posted" as const, amount, entryId, fully };
      });

      if (r.status === "dup") {
        out.skipped.push({ assetId: a.id, code: a.code, reason: "คิดค่าเสื่อมงวดนี้แล้ว" });
      } else if (r.status === "full") {
        out.skipped.push({ assetId: a.id, code: a.code, reason: "ค่าเสื่อมครบแล้ว" });
        out.fullyDepreciated.push(a.code);
      } else {
        out.posted.push({ assetId: a.id, code: a.code, amount: r.amount, entryId: r.entryId });
        if (r.fully) out.fullyDepreciated.push(a.code);
      }
    } catch (e) {
      out.skipped.push({
        assetId: a.id,
        code: a.code,
        reason: safeReason(e, "โพสต์ค่าเสื่อมไม่สำเร็จ"),
      });
    }
  }
  return out;
}

// ─────────────────── ขาย / ตัดจำหน่าย ───────────────────

/** audit 1214 รอบ 2 (C1) — refType ของใบสำคัญขาย/ตัดจำหน่ายสินทรัพย์ (refId = id สินทรัพย์) */
export const ASSET_DISPOSAL_REF = "AccountFixedAssetDisposal";

export type DisposeInput = {
  assetId: string;
  mode: "SELL" | "WRITE_OFF";
  date: Date;
  proceeds?: number; // สตางค์ (SELL: เงินที่ได้รับ; WRITE_OFF = 0)
  financeAccountId?: string | null; // บัญชีเงินที่รับเงินขาย (SELL)
  note?: string | null;
};

export type DisposeResult =
  | { ok: true; entryId: string; gainLoss: number }
  | { ok: false; reason: string };

/** ขาย/ตัดจำหน่ายสินทรัพย์ → JV มือ (gl.postManualJV)
 *  Dr เงิน(ขาย) · Dr 16x9 ค่าเสื่อมสะสม · Cr 16xx สินทรัพย์(ต้นทุน) · กำไร/ขาดทุน 4900
 *  gainLoss = proceeds − netBookValue (>0 กำไร Cr 4900 · <0 ขาดทุน Dr 4900) */
export async function disposeAsset(ctx: AssetCtx, input: DisposeInput): Promise<DisposeResult> {
  const asset = await prisma.accountFixedAsset.findFirst({
    where: { id: input.assetId, systemId: ctx.systemId },
  });
  if (!asset) return { ok: false, reason: "ไม่พบสินทรัพย์" };
  if (asset.status === "DISPOSED" || asset.status === "WRITTEN_OFF")
    return { ok: false, reason: "สินทรัพย์นี้จำหน่าย/ตัดบัญชีไปแล้ว" };
  if (isNaN(input.date.getTime())) return { ok: false, reason: "วันที่ไม่ถูกต้อง" };

  const proceeds = input.mode === "SELL" ? Math.round(input.proceeds ?? 0) : 0;
  // audit 1214 H-03 — "ขาย (มีเงินรับ)" ต้องมีเงินที่ได้รับ > 0 · ช่องว่างจากฟอร์ม = NaN เดิมไหลไปถึง postManualJV
  //   (ไม่มีบรรทัดกำไร/ขาดทุน) ⇒ "JV ไม่สมดุล" ตัวเลขสตางค์ดิบ — ไม่มีเงินรับให้ใช้โหมดตัดจำหน่าย (ขาดทุนเท่ามูลค่าสุทธิ)
  if (input.mode === "SELL" && (!Number.isFinite(proceeds) || proceeds <= 0))
    return {
      ok: false,
      reason: "กรอกเงินที่ได้รับจากการขาย (มากกว่า 0 บาท) — ถ้าไม่ได้รับเงิน ให้เลือกวิธี «ตัดจำหน่าย (ไม่มีเงินรับ)» ระบบจะบันทึกขาดทุนเท่ามูลค่าสุทธิ",
    };
  if (input.mode === "SELL" && proceeds > 0 && !input.financeAccountId)
    return { ok: false, reason: "กรุณาเลือกบัญชีเงินที่รับเงินขาย" };

  try {
    const result = await prisma.$transaction(async (tx) => {
      // audit 1214 R2 ต่ำ ▸ ล็อกแถวสินทรัพย์แล้วอ่านสถานะใหม่ (สองคำขอพร้อมกัน = จำหน่ายสองครั้ง) ◂
      await tx.$queryRaw`SELECT "id" FROM "AccountFixedAsset" WHERE "id" = ${asset.id} AND "systemId" = ${ctx.systemId} FOR UPDATE`;
      const fresh = await tx.accountFixedAsset.findFirst({ where: { id: asset.id, systemId: ctx.systemId }, select: { status: true } });
      if (!fresh || fresh.status === "DISPOSED" || fresh.status === "WRITTEN_OFF") throw new Error("สินทรัพย์นี้จำหน่าย/ตัดบัญชีไปแล้ว");
      // audit 1214 กลาง 14 ▸ ค่าเสื่อมงวดหลังวันจำหน่ายห้ามนำมาหักมูลค่าสุทธิ (เดิมรวมทุกงวด ⇒ กำไร/ขาดทุนผิด + ค่าเสื่อมเกินช่วงที่ถือ) ⇒ ให้กลับรายการงวดนั้นก่อน ◂
      const disposalPeriod = currentPeriodKey(input.date);
      const later = await tx.accountDepreciation.findFirst({ where: { assetId: asset.id, periodKey: { gt: disposalPeriod } }, orderBy: { periodKey: "desc" }, select: { periodKey: true } });
      if (later) throw new Error(`มีค่าเสื่อมงวด ${later.periodKey} ซึ่งหลังวันจำหน่าย — กลับรายการใบค่าเสื่อมงวดนั้นที่สมุดรายวันก่อน แล้วจึงจำหน่าย`);
      const agg = await tx.accountDepreciation.aggregate({
        where: { assetId: asset.id },
        _sum: { amount: true },
      });
      const accum = agg._sum.amount ?? 0;
      const netBook = asset.cost - accum;
      const gainLoss = proceeds - netBook; // >0 กำไร · <0 ขาดทุน

      // บัญชีเงินรับ (SELL) → ledger ของ finance account หรือ fallback CASH/BANK
      let cashLedgerId: string | null = null;
      if (proceeds > 0) {
        if (input.financeAccountId) {
          const fa = await tx.accountFinance.findFirst({
            where: { id: input.financeAccountId, systemId: ctx.systemId },
            select: { ledgerAccountId: true, type: true },
          });
          // audit 1214 R2 ต่ำ ▸ id ของสมุดอื่น/ไม่มีจริง = ปฏิเสธ (เดิมตกไปบัญชีธนาคารค่าเริ่มเงียบ ๆ) ◂
          if (!fa) throw new Error("ไม่พบบัญชีเงินที่เลือกในสมุดนี้");
          cashLedgerId =
            fa.ledgerAccountId ??
            (await resolveMapping(ctx, fa.type === "CASH" ? "CASH" : "BANK", undefined, tx));
        } else {
          cashLedgerId = await resolveMapping(ctx, "CASH", undefined, tx);
        }
      }

      const gainLedgerId = await resolveMapping(ctx, "ASSET_DISPOSAL_GAIN", undefined, tx);

      const lines: { accountId: string; debit: number; credit: number; note?: string }[] = [];
      // Dr เงินที่ได้รับ
      if (proceeds > 0 && cashLedgerId) lines.push({ accountId: cashLedgerId, debit: proceeds, credit: 0, note: "เงินรับจากการขายสินทรัพย์" });
      // Dr ค่าเสื่อมสะสม (ล้างออก)
      if (accum > 0) lines.push({ accountId: asset.accumAccountId, debit: accum, credit: 0, note: "ล้างค่าเสื่อมสะสม" });
      // Cr สินทรัพย์ (ต้นทุน)
      lines.push({ accountId: asset.assetAccountId, debit: 0, credit: asset.cost, note: "ตัดต้นทุนสินทรัพย์" });
      // กำไร/ขาดทุนจากการจำหน่าย (4900)
      if (gainLoss > 0) lines.push({ accountId: gainLedgerId, debit: 0, credit: gainLoss, note: "กำไรจากการจำหน่ายสินทรัพย์" });
      else if (gainLoss < 0) lines.push({ accountId: gainLedgerId, debit: -gainLoss, credit: 0, note: "ขาดทุนจากการจำหน่ายสินทรัพย์" });

      const memo =
        (input.mode === "SELL" ? "ขายสินทรัพย์ " : "ตัดจำหน่ายสินทรัพย์ ") +
        `${asset.code} ${asset.name}`;
      // audit 1214 รอบ 2 (C1) ▸ ผูกใบสำคัญกับสินทรัพย์ (refType AccountFixedAssetDisposal · refId = สินทรัพย์) — กลับรายการที่สมุด = ถอยการจำหน่ายในทะเบียน
      //   ในธุรกรรมเดียว (journal-v2 reverseAssetDisposalInTx) · event R<n> = จำหน่ายครั้งที่ n (จำหน่ายใหม่หลังถอยไม่ชนคีย์เดิม) ◂
      const priorDisposals = await tx.accountJournalEntry.count({ where: { systemId: ctx.systemId, refType: ASSET_DISPOSAL_REF, refId: asset.id, reversalOfId: null } }); // ขากลับไม่นับ
      const { entryId } = await postManualJV(ctx, { date: input.date, memo, lines, ref: { refType: ASSET_DISPOSAL_REF, refId: asset.id, event: `DISPOSE:R${priorDisposals + 1}` } }, tx);

      await tx.accountFixedAsset.update({
        where: { id: asset.id },
        data: {
          status: input.mode === "SELL" ? "DISPOSED" : "WRITTEN_OFF",
          disposedAt: input.date,
          // WO 6.2 (§11.5): เก็บ "วิธีจำหน่าย" แยกจาก status — หน้าทะเบียนแสดง "ขาย"/"ตัดบัญชี" ได้ตรง
          disposalMethod: input.mode,
          disposalAmount: proceeds,
          note: input.note?.trim() ? input.note.trim() : asset.note,
        },
      });

      // WO D4: account.asset.disposed ในธุรกรรมเดียวกับการโพสต์ JV จำหน่ายสินทรัพย์
      await emitAssetDisposed(tx, ctx, {
        assetId: asset.id,
        code: asset.code,
        mode: input.mode,
        proceedsSatang: proceeds,
        gainLossSatang: gainLoss,
        disposedAt: input.date,
      });

      return { entryId, gainLoss };
    });
    return { ok: true, entryId: result.entryId, gainLoss: result.gainLoss };
  } catch (e) {
    return { ok: false, reason: safeReason(e, "จำหน่ายสินทรัพย์ไม่สำเร็จ") };
  }
}
