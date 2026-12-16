// marketplace.ts — ACC T6.9 (เลน 2 · T6b) ▸ ตลาดออนไลน์ (Shopee / Lazada / TikTok Shop): นำเข้าไฟล์รายงานยอดโอนของแพลตฟอร์ม → ร่างรายการบัญชี → ลงบัญชี
// design note: ledger/wo-notes/T6.9.md
//
// - ยังไม่มีไฟล์ตัวอย่างจริงของแพลตฟอร์มใดในคลัง/refs-owner ⇒ ไม่มีรูปแบบสำเร็จรูป · ร้านจับคอลัมน์เอง (บันทึกต่อแพลตฟอร์ม) + คำเตือน MKT_PRESET_NOT_VERIFIED
// - ฐานรายได้/ภาษีขาย = ยอดขายเต็มก่อนหักค่าธรรมเนียม (skill §4.1 หลัก [V] ปรับใช้ [U]) · ส่วนลดของร้านลดฐาน · ส่วนลดที่แพลตฟอร์มออกไม่ลดฐาน (§4.3 [U])
// - ภาษีซื้อของค่าธรรมเนียม/ค่าขนส่ง ลงเมื่อร้านยืนยันว่า "ได้รับใบกำกับภาษีของแพลตฟอร์มแล้ว" เท่านั้น (T1.4 · §4.2 [V]) · ไม่ลงจากเปอร์เซ็นต์อัตโนมัติ
// - หัก ณ ที่จ่ายค่าคอมมิชชัน: คำเตือน [U] เท่านั้น — ไม่ลงให้ (ร้านนิติบุคคล/ตัวแทนหักภาษี ฉ.457 ต้องให้นักบัญชีตัดสิน)
// - API ของแพลตฟอร์ม = อินเทอร์เฟซเท่านั้น (`MARKETPLACE_API_PROVIDERS` ว่าง)
// - กันซ้ำ: ไฟล์เดิม (hash) ซ้ำไม่ได้ · เลขคำสั่งซื้อเดิมของแพลตฟอร์มเดียวกันข้าม (นับเป็น "ซ้ำ")
import { createHash } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { tenantDb } from "@/lib/core/db";
import { writeAudit } from "@/lib/core/audit";
import { legalWarning, type LegalWarning } from "@/lib/core/settings/legal/warnings";
import { parseCsv } from "@/lib/core/csv";
import { parseAmountSatang, parseThaiDate } from "./bank-statement-csv";

const dbOf = (c: { tenantId: string; systemId?: string }) => tenantDb(c) as unknown as Prisma.TransactionClient; // fitness F5.1 ▸ ไม่ใช้ prisma ดิบในโมดูล ◂
type Ctx = { tenantId: string; systemId: string };

import { MKT_FIELDS, MKT_FIELD_LABEL, PLATFORMS, PLATFORM_LABEL, type MktField, type MktMapping, type Platform } from "./marketplace-shared";
export { MKT_FIELDS, MKT_FIELD_LABEL, PLATFORMS, PLATFORM_LABEL, type MktField, type MktMapping, type Platform };
/** รูปแบบไฟล์ที่ยืนยันแล้ว (มีไฟล์ตัวอย่างจริงในคลัง) — ยังไม่มีสักแพลตฟอร์ม */
export const VERIFIED_PRESETS: Partial<Record<Platform, Record<string, string>>> = {};

/** ต่อแพลตฟอร์มด้วย API (อินเทอร์เฟซเท่านั้น — ต้องมีกุญแจของร้านและสัญญากับแพลตฟอร์ม) */
export interface MarketplaceApiProvider {
  readonly platform: Platform;
  fetchSettlement(input: { from: Date; to: Date }): Promise<{ orderId: string; orderDate: Date; sale: number; fees: number; payout: number }[]>;
}
export const MARKETPLACE_API_PROVIDERS: readonly MarketplaceApiProvider[] = [];

export type MktRow = { seq: number; orderId: string; orderDate: Date | null; sale: number; platformFee: number; commission: number; shipping: number; voucherPlatform: number; voucherSeller: number; payout: number; payoutFromFile: boolean };
export type MktTotals = { sale: number; voucherSeller: number; voucherPlatform: number; saleNet: number; outputVat: number; platformFee: number; commission: number; shipping: number; fees: number; payout: number; difference: number; feeInputVat: number; shippingInputVat: number };

export function mappingProblem(m: MktMapping): string | null {
  if (!m.orderId?.trim()) return "ต้องเลือกคอลัมน์เลขคำสั่งซื้อ";
  if (!m.sale?.trim()) return "ต้องเลือกคอลัมน์ยอดขาย";
  return null;
}

const abs = (n: number | null) => Math.abs(n ?? 0);

/** pure — อ่านไฟล์ด้วยการจับคอลัมน์ · ยอดทุกช่องเป็นค่าบวก (ไฟล์ที่ใส่ค่าหักเป็นติดลบ อ่านเป็นบวก) · ไม่มีคอลัมน์ยอดโอน = คิดจากยอดขาย − ค่าธรรมเนียม − ส่วนลดของร้าน */
export function parseSettlementCsv(text: string, m: MktMapping): { headers: string[]; rows: MktRow[]; errors: { row: number; reason: string }[] } {
  const t = parseCsv(text);
  const idx = (k: MktField) => (m[k] ? t.headers.findIndex((h) => h.trim() === m[k]!.trim()) : -1);
  const I = Object.fromEntries(MKT_FIELDS.map((k) => [k, idx(k)])) as Record<MktField, number>;
  const errors: { row: number; reason: string }[] = [];
  if (I.orderId < 0 || I.sale < 0) return { headers: t.headers, rows: [], errors: [{ row: 1, reason: "ไม่พบคอลัมน์เลขคำสั่งซื้อหรือยอดขายตามที่จับไว้ — ตรวจชื่อหัวคอลัมน์" }] };
  const rows: MktRow[] = [];
  const seen = new Set<string>();
  // audit 1214 R2 กลาง 21 ▸ ไม่มีไฟล์ตัวอย่างจริงของแพลตฟอร์มในคลัง (VERIFIED_PRESETS ว่าง) ⇒ ไม่เดาเครื่องหมาย:
  //   ยอดขาย/ยอดโอนติดลบ = แถวคืนเงิน/ปรับยอด → ปฏิเสธแถว (เดิม abs() ทำให้คืนเงินกลายเป็นยอดขาย + ภาษีขายเกิน) ·
  //   ช่องหักเงิน (ค่าธรรมเนียม ฯลฯ) ใช้ abs ได้เฉพาะเมื่อทั้งคอลัมน์ในไฟล์มีเครื่องหมายเดียว — คอลัมน์ที่มีทั้งบวกและลบ = ปฏิเสธแถวที่สวนทาง ◂
  const DEDUCT: MktField[] = ["platformFee", "commission", "shipping", "voucherPlatform", "voucherSeller"];
  const colSign = new Map<MktField, number>();
  for (const k of DEDUCT) {
    if (I[k] < 0) continue;
    let pos = 0;
    let neg = 0;
    for (const r of t.rows) {
      const n = parseAmountSatang(String(r[I[k]] ?? "").trim());
      if (n && n > 0) pos++;
      else if (n && n < 0) neg++;
    }
    colSign.set(k, neg > pos ? -1 : 1);
  }
  t.rows.forEach((r, i) => {
    const line = i + 2;
    const cell = (k: MktField) => (I[k] >= 0 ? String(r[I[k]] ?? "").trim() : "");
    const orderId = cell("orderId");
    if (!orderId) return;
    if (seen.has(orderId)) {
      errors.push({ row: line, reason: `เลขคำสั่งซื้อ ${orderId} ซ้ำในไฟล์ — ใช้แถวแรก` });
      return;
    }
    const num = (k: MktField) => {
      const v = cell(k);
      if (!v) return 0;
      const n = parseAmountSatang(v);
      if (n === null) throw new Error(`${MKT_FIELD_LABEL[k]} อ่านไม่ออก: "${v}"`);
      if ((k === "sale" || k === "payout") && n < 0) throw new Error(`${MKT_FIELD_LABEL[k]} ติดลบ (${v}) — น่าจะเป็นการคืนเงิน/ปรับยอด ระบบไม่เดา: ลบแถวนี้ออกจากไฟล์แล้วบันทึกการคืนเงินแยก`);
      const sg = colSign.get(k);
      if (sg !== undefined && n !== 0 && Math.sign(n) !== sg) throw new Error(`${MKT_FIELD_LABEL[k]} เครื่องหมายสวนกับแถวอื่นในคอลัมน์เดียวกัน (${v}) — อาจเป็นการคืน/ปรับยอด ระบบไม่เดา: แยกแถวนี้ออก`);
      return abs(n);
    };
    try {
      const sale = num("sale");
      const platformFee = num("platformFee");
      const commission = num("commission");
      const shipping = num("shipping");
      const voucherPlatform = num("voucherPlatform");
      const voucherSeller = num("voucherSeller");
      const hasPayout = I.payout >= 0 && cell("payout") !== "";
      const payout = hasPayout ? num("payout") : sale - voucherSeller - platformFee - commission - shipping;
      const d = cell("orderDate");
      seen.add(orderId);
      rows.push({ seq: rows.length + 1, orderId: orderId.slice(0, 80), orderDate: d ? parseThaiDate(d) : null, sale, platformFee, commission, shipping, voucherPlatform, voucherSeller, payout, payoutFromFile: hasPayout });
    } catch (e) {
      errors.push({ row: line, reason: e instanceof Error ? e.message : String(e) });
    }
  });
  return { headers: t.headers, rows, errors };
}

/** pure — ยอดรวม + ภาษี (vatBp = อัตราของสมุด · 0 = ไม่จด VAT) · ภาษีซื้อเฉพาะเมื่อได้รับใบกำกับแล้ว */
export function totalsOf(rows: readonly MktRow[], vatBp: number, feeTaxInvoice: "RECEIVED" | "PENDING" | "NONE"): MktTotals {
  const sum = (k: keyof MktRow) => rows.reduce((s, r) => s + (r[k] as number), 0);
  const sale = sum("sale");
  const voucherSeller = sum("voucherSeller");
  const saleNet = sale - voucherSeller;
  const vatOf = (gross: number) => (vatBp > 0 ? Math.round((gross * vatBp) / (10_000 + vatBp)) : 0);
  const platformFee = sum("platformFee");
  const commission = sum("commission");
  const shipping = sum("shipping");
  const fees = platformFee + commission;
  const payout = sum("payout");
  const claim = feeTaxInvoice === "RECEIVED" && vatBp > 0;
  return { sale, voucherSeller, voucherPlatform: sum("voucherPlatform"), saleNet, outputVat: vatOf(saleNet), platformFee, commission, shipping, fees, payout, difference: saleNet - fees - shipping - payout, feeInputVat: claim ? vatOf(fees) : 0, shippingInputVat: claim ? vatOf(shipping) : 0 };
}

async function vatBpOf(ctx: Ctx): Promise<number> {
  const { getSettings } = await import("./service");
  const s = await getSettings(ctx.tenantId, ctx.systemId);
  return s.vatRegistered ? s.vatRateBp : 0;
}

export async function loadMapping(ctx: Ctx, platform: Platform) {
  const m = await dbOf(ctx).accountMarketplaceMapping.findFirst({ where: { systemId: ctx.systemId, platform } });
  return m ? { columns: (m.columns ?? {}) as MktMapping, bankFinanceId: m.bankFinanceId, feeTaxInvoice: m.feeTaxInvoice as "RECEIVED" | "PENDING" | "NONE" } : null;
}

export async function saveMapping(ctx: Ctx, platform: Platform, input: { columns: MktMapping; bankFinanceId?: string | null; feeTaxInvoice?: "RECEIVED" | "PENDING" | "NONE" }, actorId: string | null): Promise<{ ok: true } | { ok: false; reason: string }> {
  const p = mappingProblem(input.columns);
  if (p) return { ok: false, reason: p };
  const db = dbOf(ctx);
  if (input.bankFinanceId && !(await db.accountFinance.findFirst({ where: { id: input.bankFinanceId, systemId: ctx.systemId }, select: { id: true } }))) return { ok: false, reason: "ไม่พบบัญชีรับเงินนี้" };
  const columns = Object.fromEntries(Object.entries(input.columns).filter(([k, v]) => (MKT_FIELDS as readonly string[]).includes(k) && typeof v === "string" && v.trim()).map(([k, v]) => [k, String(v).trim().slice(0, 80)]));
  const data = { columns, bankFinanceId: input.bankFinanceId ?? null, feeTaxInvoice: input.feeTaxInvoice ?? "PENDING" };
  const cur = await db.accountMarketplaceMapping.findFirst({ where: { systemId: ctx.systemId, platform }, select: { id: true } });
  if (cur) await db.accountMarketplaceMapping.update({ where: { id: cur.id }, data });
  else await db.accountMarketplaceMapping.create({ data: { tenantId: ctx.tenantId, systemId: ctx.systemId, platform, ...data } });
  await writeAudit({ tenantId: ctx.tenantId, actorId, action: "account.marketplace.mapping.save", targetType: "AccountMarketplaceMapping", targetId: platform, after: data });
  return { ok: true };
}

export function marketplaceWarnings(platform: Platform, t: MktTotals, feeTaxInvoice: string): LegalWarning[] {
  const ws: LegalWarning[] = [legalWarning("MKT_GROSS_SALES_BASE")];
  if (!VERIFIED_PRESETS[platform]) ws.push(legalWarning("MKT_PRESET_NOT_VERIFIED", { platform: PLATFORM_LABEL[platform] }));
  if (t.fees + t.shipping > 0 && feeTaxInvoice !== "RECEIVED") ws.push(legalWarning("MKT_FEE_INPUT_VAT_NEEDS_INVOICE", { platform: PLATFORM_LABEL[platform] }));
  if (t.commission + t.platformFee > 0) ws.push(legalWarning("MKT_WHT_ON_PLATFORM_FEE", { amount: (t.fees / 100).toFixed(2) }));
  if (t.voucherSeller + t.voucherPlatform > 0) ws.push(legalWarning("MKT_VOUCHER_FUNDER"));
  if (t.difference !== 0) ws.push(legalWarning("MKT_PAYOUT_DIFFERENCE", { amount: (t.difference / 100).toFixed(2), platform: PLATFORM_LABEL[platform] }));
  return ws;
}

export type MktPreview = { platform: Platform; headers: string[]; rows: MktRow[]; newRows: number; duplicateRows: number; errors: { row: number; reason: string }[]; totals: MktTotals; warnings: LegalWarning[]; fileHash: string; alreadyImported: boolean };

export async function previewSettlement(ctx: Ctx, platform: Platform, text: string, mappingOverride?: MktMapping | null): Promise<MktPreview | { ok: false; reason: string }> {
  const saved = await loadMapping(ctx, platform);
  const mapping = mappingOverride ?? saved?.columns ?? null;
  if (!mapping) return { ok: false, reason: `ยังไม่ได้จับคอลัมน์ของ ${PLATFORM_LABEL[platform]} — เลือกคอลัมน์ก่อน` };
  const p = parseSettlementCsv(text, mapping);
  const fileHash = createHash("sha256").update(text).digest("hex");
  const db = dbOf(ctx);
  const [dups, done] = await Promise.all([
    p.rows.length ? db.accountMarketplaceRow.findMany({ where: { systemId: ctx.systemId, platform, orderId: { in: p.rows.map((r) => r.orderId) } }, select: { orderId: true } }) : [],
    db.accountMarketplaceImport.findFirst({ where: { systemId: ctx.systemId, platform, fileHash }, select: { id: true } }),
  ]);
  const dupSet = new Set(dups.map((d) => d.orderId));
  const fresh = p.rows.filter((r) => !dupSet.has(r.orderId));
  const fee = saved?.feeTaxInvoice ?? "PENDING";
  const totals = totalsOf(fresh, await vatBpOf(ctx), fee);
  return { platform, headers: p.headers, rows: p.rows.slice(0, 20), newRows: fresh.length, duplicateRows: p.rows.length - fresh.length, errors: p.errors, totals, warnings: marketplaceWarnings(platform, totals, fee), fileHash, alreadyImported: !!done };
}

/** นำเข้า = ร่าง (DRAFT) เท่านั้น ยังไม่ลงบัญชี */
export async function importSettlement(ctx: Ctx, platform: Platform, input: { fileName: string; text: string }, actorId: string | null): Promise<{ ok: true; importId: string; rows: number; duplicates: number } | { ok: false; reason: string }> {
  const pv = await previewSettlement(ctx, platform, input.text);
  if ("ok" in pv) return pv;
  if (pv.alreadyImported) return { ok: false, reason: "ไฟล์นี้นำเข้าไปแล้ว" };
  if (pv.newRows === 0) return { ok: false, reason: pv.duplicateRows ? "ทุกคำสั่งซื้อในไฟล์นำเข้าไปแล้ว" : "ไม่มีแถวที่อ่านได้" };
  const saved = (await loadMapping(ctx, platform))!;
  const p = parseSettlementCsv(input.text, saved.columns);
  const db = dbOf(ctx);
  const dupSet = new Set((await db.accountMarketplaceRow.findMany({ where: { systemId: ctx.systemId, platform, orderId: { in: p.rows.map((r) => r.orderId) } }, select: { orderId: true } })).map((d) => d.orderId));
  const fresh = p.rows.filter((r) => !dupSet.has(r.orderId));
  const imp = await db.accountMarketplaceImport.create({
    data: {
      tenantId: ctx.tenantId, systemId: ctx.systemId, platform, fileName: input.fileName.slice(0, 200), fileHash: pv.fileHash, rowCount: fresh.length, dupCount: p.rows.length - fresh.length, totals: pv.totals as unknown as Prisma.InputJsonValue, feeTaxInvoice: saved.feeTaxInvoice, importedById: actorId,
      rows: { create: fresh.map((r, i) => ({ tenantId: ctx.tenantId, systemId: ctx.systemId, platform, seq: i + 1, orderId: r.orderId, orderDate: r.orderDate, saleSatang: r.sale, platformFeeSatang: r.platformFee, commissionSatang: r.commission, shippingSatang: r.shipping, voucherPlatformSatang: r.voucherPlatform, voucherSellerSatang: r.voucherSeller, payoutSatang: r.payout })) },
    },
  });
  await writeAudit({ tenantId: ctx.tenantId, actorId, action: "account.marketplace.import", targetType: "AccountMarketplaceImport", targetId: imp.id, after: { platform, rows: fresh.length, duplicates: p.rows.length - fresh.length } });
  return { ok: true, importId: imp.id, rows: fresh.length, duplicates: p.rows.length - fresh.length };
}

async function rowsOf(ctx: Ctx, importId: string): Promise<MktRow[]> {
  const rs = await dbOf(ctx).accountMarketplaceRow.findMany({ where: { importId, systemId: ctx.systemId }, orderBy: { seq: "asc" } });
  return rs.map((r) => ({ seq: r.seq, orderId: r.orderId, orderDate: r.orderDate, sale: r.saleSatang, platformFee: r.platformFeeSatang, commission: r.commissionSatang, shipping: r.shippingSatang, voucherPlatform: r.voucherPlatformSatang, voucherSeller: r.voucherSellerSatang, payout: r.payoutSatang, payoutFromFile: true }));
}

export async function setImportFeeInvoice(ctx: Ctx, importId: string, status: "RECEIVED" | "PENDING" | "NONE", actorId: string | null): Promise<{ ok: true } | { ok: false; reason: string }> {
  const db = dbOf(ctx);
  const imp = await db.accountMarketplaceImport.findFirst({ where: { id: importId, systemId: ctx.systemId } });
  if (!imp) return { ok: false, reason: "ไม่พบการนำเข้า" };
  if (imp.status !== "DRAFT") return { ok: false, reason: "ลงบัญชีแล้ว — แก้สถานะใบกำกับไม่ได้ (ยกเลิกแล้วนำเข้าใหม่)" };
  const totals = totalsOf(await rowsOf(ctx, importId), await vatBpOf(ctx), status);
  await db.accountMarketplaceImport.update({ where: { id: importId }, data: { feeTaxInvoice: status, totals: totals as unknown as Prisma.InputJsonValue } });
  await writeAudit({ tenantId: ctx.tenantId, actorId, action: "account.marketplace.fee_invoice", targetType: "AccountMarketplaceImport", targetId: importId, after: { status } });
  return { ok: true };
}

export async function postImport(ctx: Ctx, importId: string, input: { date?: Date | null; acknowledge?: string[] }, actorId: string | null): Promise<{ ok: true; entryId: string } | { ok: false; reason: string; warnings?: LegalWarning[] }> {
  const db = dbOf(ctx);
  const imp = await db.accountMarketplaceImport.findFirst({ where: { id: importId, systemId: ctx.systemId } });
  if (!imp) return { ok: false, reason: "ไม่พบการนำเข้า" };
  if (imp.status !== "DRAFT") return { ok: false, reason: imp.status === "POSTED" ? "ลงบัญชีแล้ว" : "ยกเลิกแล้ว" };
  const platform = imp.platform as Platform;
  const rows = await rowsOf(ctx, importId);
  const t = totalsOf(rows, await vatBpOf(ctx), imp.feeTaxInvoice as "RECEIVED" | "PENDING" | "NONE");
  const ackNeeded = marketplaceWarnings(platform, t, imp.feeTaxInvoice).filter((w) => w.ack && !(input.acknowledge ?? []).includes(w.code));
  if (ackNeeded.length) return { ok: false, reason: "ต้องยืนยันคำเตือนก่อนลงบัญชี", warnings: ackNeeded };
  const map = await loadMapping(ctx, platform);
  const bank = map?.bankFinanceId ? await db.accountFinance.findFirst({ where: { id: map.bankFinanceId, systemId: ctx.systemId }, select: { ledgerAccountId: true } }) : null;
  const last = rows.map((r) => r.orderDate).filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0];
  const date = input.date ?? last ?? new Date();
  const { postMarketplaceSettlement } = await import("./gl");
  try {
    const r = await postMarketplaceSettlement(ctx, { importId, platform, date, saleGross: t.saleNet, outputVat: t.outputVat, feeGross: t.fees, shippingGross: t.shipping, feeInputVat: t.feeInputVat, shippingInputVat: t.shippingInputVat, payout: t.payout, bankLedgerId: bank?.ledgerAccountId ?? null, memo: `ขายผ่าน ${PLATFORM_LABEL[platform]} · ${imp.fileName} · ${rows.length} คำสั่งซื้อ`, postedById: actorId });
    const entryId = "entryId" in r ? r.entryId : (await db.accountJournalEntry.findFirst({ where: { systemId: ctx.systemId, idempotencyKey: `AccountMarketplaceImport#${importId}#POST` }, select: { id: true } }))!.id;
    await db.accountMarketplaceImport.update({ where: { id: importId }, data: { status: "POSTED", entryIds: [entryId], postDate: date, postedAt: new Date(), postedById: actorId } });
    await writeAudit({ tenantId: ctx.tenantId, actorId, action: "account.marketplace.post", targetType: "AccountMarketplaceImport", targetId: importId, after: { entryId, totals: t, ack: input.acknowledge ?? [] } });
    return { ok: true, entryId };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "ลงบัญชีไม่สำเร็จ" };
  }
}

/** ยกเลิก: ร่าง = ลบแถวทิ้ง (ยังไม่มีผลบัญชี) · ลงแล้ว = กลับรายการใบสำคัญ + ปล่อยเลขคำสั่งซื้อให้นำเข้าใหม่ได้ */
export async function voidImport(ctx: Ctx, importId: string, reason: string, actorId: string | null): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!reason.trim()) return { ok: false, reason: "กรุณาระบุเหตุผล" };
  // audit 1214 B2 (R2 ต่ำ) ▸ ทั้งก้อนในธุรกรรมเดียว + ล็อกแถวการนำเข้าแล้วอ่านใหม่ — เดิมกลับรายการแล้วจึงลบแถว/ตั้งสถานะนอกธุรกรรม
  //   (ล้มกลางทาง = ใบสำคัญถูกกลับแต่การนำเข้ายัง POSTED · กดพร้อมกันสองครั้ง = กลับรายการสองรอบ) ◂
  const { reverseFor } = await import("./gl");
  try {
    const out = await (tenantDb(ctx) as unknown as { $transaction: <R>(fn: (tx: Prisma.TransactionClient) => Promise<R>) => Promise<R> }).$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "AccountMarketplaceImport" WHERE "id" = ${importId} AND "systemId" = ${ctx.systemId} FOR UPDATE`;
      const imp = await tx.accountMarketplaceImport.findFirst({ where: { id: importId, systemId: ctx.systemId } });
      if (!imp) return { ok: false as const, reason: "ไม่พบการนำเข้า" };
      if (imp.status === "VOIDED") return { ok: false as const, reason: "ยกเลิกแล้ว" };
      if (imp.status === "POSTED") await reverseFor(ctx, "AccountMarketplaceImport", importId, reason.trim().slice(0, 300), tx);
      await tx.accountMarketplaceRow.deleteMany({ where: { importId, systemId: ctx.systemId } });
      await tx.accountMarketplaceImport.update({ where: { id: importId }, data: { status: "VOIDED", voidedAt: new Date(), fileHash: `${imp.fileHash}#void-${Date.now()}` } });
      return { ok: true as const, wasPosted: imp.status === "POSTED" };
    });
    if (!out.ok) return out;
    await writeAudit({ tenantId: ctx.tenantId, actorId, action: "account.marketplace.void", targetType: "AccountMarketplaceImport", targetId: importId, after: { reason, wasPosted: out.wasPosted } });
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "กลับรายการไม่สำเร็จ" };
  }
}

export async function listImports(ctx: Ctx, take = 50) {
  return dbOf(ctx).accountMarketplaceImport.findMany({ where: { systemId: ctx.systemId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: Math.min(Math.max(take, 1), 200), select: { id: true, platform: true, fileName: true, rowCount: true, dupCount: true, totals: true, feeTaxInvoice: true, status: true, postDate: true, createdAt: true, entryIds: true } });
}
