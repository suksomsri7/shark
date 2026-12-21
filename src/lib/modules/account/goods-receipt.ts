// ACC T6.11 (เลน 2) — ใบรับสินค้า (GR) ต่อใบสั่งซื้อและคลัง · design note ledger/wo-notes/T6.11.md
//
// skill common-vat-invoice §17 [V]: ภาษีซื้อมาจากใบกำกับภาษีของผู้ขาย (ม.82/3 · 82/5 · ฉ.4 ข้อ 2) ⇒ GR ไม่ใช่เอกสารภาษี ไม่ลงภาษีซื้อ
// §18 [V]: รายงานสินค้าและวัตถุดิบ — ปริมาณรับเข้าคลังมาจาก InvMovement ของ GR (รายงานสินค้า T5.9 อ่านเอง)
// การจับคู่ 3 ทาง / รับเกิน = กติกาภายในของร้าน (คำเตือน ไม่บล็อก)
//
// บัญชี: GR ที่ออก = Dr 1200 สินค้าคงเหลือ / Cr 2170 สินค้ารับแล้วรอใบแจ้งหนี้ (มูลค่าสุทธิก่อน VAT ตามราคาใบสั่งซื้อ)
//        ใบซื้อจาก GR = บรรทัดสินค้า Dr 2170 (แทนบัญชีซื้อ) + VAT ซื้อ / Cr เจ้าหนี้ ⇒ ไม่ลงสต็อก/ต้นทุนซ้ำ
import { tenantDb } from "@/lib/core/db";
import type { AccountDocType, Prisma } from "@prisma/client";
import { writeAudit } from "@/lib/core/audit";
import { resolveBookSettings } from "@/lib/core/settings";
import { ACCOUNT_SETTING_KEYS } from "@/lib/core/settings/defs/account";
import { isLegalAckRequiredError, legalWarning, unacknowledged, type LegalAck, type LegalWarning } from "@/lib/core/settings/legal/warnings";
import * as inventory from "@/lib/modules/inventory/service";
import { inventorySystemId } from "./inventory-link";
import { issueDocNo, openDocNumbering, finalizeDocNos } from "./doc-numbering";
import { legalGateInTx } from "./legal-gate";
import { lineAmount } from "./totals";
import { postStockDocument, resolveMapping, reverseFor, runAccountTx } from "./gl";
import { carryDocExtrasInTx } from "./doc-carry";
const dbOf = (c: { tenantId: string; systemId?: string }) => tenantDb(c) as unknown as Prisma.TransactionClient; // fitness F5.1 ▸ ไม่ใช้ prisma ดิบในโมดูล ◂

type Ctx = { tenantId: string; systemId: string };
const PO_TYPES = new Set(["PURCHASE_ORDER"]);
const qn = (v: unknown) => Number(v ?? 0);
const qtyText = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(4).replace(/0+$/, ""));

export async function grSettings(ctx: Ctx): Promise<{ overTolerancePct: number; priceTolerancePct: number }> {
  const r = await resolveBookSettings({ tenantId: ctx.tenantId }, [ACCOUNT_SETTING_KEYS.grOverTolerancePct, ACCOUNT_SETTING_KEYS.grPriceTolerancePct], ctx.systemId);
  const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, v) : 0);
  return { overTolerancePct: n(r[ACCOUNT_SETTING_KEYS.grOverTolerancePct]?.value), priceTolerancePct: n(r[ACCOUNT_SETTING_KEYS.grPriceTolerancePct]?.value) };
}

export type PoReceiptLine = { poLineId: string; description: string; productId: string | null; unitName: string | null; ordered: number; received: number; remaining: number; unitPrice: number; netUnit: number };
export type PoReceiptStatus = { poId: string; docNo: string | null; status: string; lines: PoReceiptLine[]; complete: boolean; receipts: { id: string; docNo: string | null; status: string; issueDate: Date }[] };

/** ราคาสุทธิต่อหน่วยก่อน VAT ของบรรทัด PO (โหมดราคารวม VAT ถอด VAT ออก) */
function netUnitOf(l: { qty: unknown; amount: number; vatRateBp: number }, vatMode: string): number {
  const q = qn(l.qty) || 1;
  const rate = vatMode === "INCLUDE" && l.vatRateBp > 0 ? l.vatRateBp / 10000 : 0;
  const net = rate ? Math.round(l.amount / (1 + rate)) : l.amount;
  return Math.round(net / q);
}

/** จำนวนที่รับแล้วต่อบรรทัด PO (GR ที่ออกแล้ว ไม่นับที่ยกเลิก/ร่าง) */
export async function poReceiptStatus(ctx: Ctx, poId: string, db: Prisma.TransactionClient = dbOf(ctx)): Promise<PoReceiptStatus | null> {
  const po = await db.accountDocument.findFirst({ where: { id: poId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { id: true, docNo: true, docType: true, status: true, vatMode: true, lines: { orderBy: { sortOrder: "asc" }, select: { id: true, description: true, productId: true, unitName: true, qty: true, unitPrice: true, amount: true, vatRateBp: true } } } });
  if (!po || !PO_TYPES.has(po.docType)) return null;
  const grs = await db.accountDocument.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, docType: "GOODS_RECEIPT" as AccountDocType, sourceDocId: po.id }, select: { id: true, docNo: true, status: true, issueDate: true, lines: { select: { sourceLineId: true, qty: true } } }, orderBy: { createdAt: "asc" } });
  const got = new Map<string, number>();
  for (const g of grs) if (g.status === "RECEIVED") for (const l of g.lines) if (l.sourceLineId) got.set(l.sourceLineId, (got.get(l.sourceLineId) ?? 0) + qn(l.qty));
  const lines = po.lines.map((l) => {
    const ordered = qn(l.qty);
    const received = got.get(l.id) ?? 0;
    return { poLineId: l.id, description: l.description, productId: l.productId, unitName: l.unitName, ordered, received, remaining: Math.max(0, ordered - received), unitPrice: l.unitPrice, netUnit: netUnitOf(l, po.vatMode) };
  });
  return { poId: po.id, docNo: po.docNo, status: po.status, lines, complete: lines.every((l) => l.remaining <= 1e-9), receipts: grs.map((g) => ({ id: g.id, docNo: g.docNo, status: g.status, issueDate: g.issueDate })) };
}

/** คำเตือนรับเกิน (ต่อบรรทัด · ตามค่าเผื่อของร้าน) — pure */
export function overReceiptWarnings(st: PoReceiptStatus, take: Map<string, number>, tolerancePct: number): LegalWarning[] {
  const out: LegalWarning[] = [];
  for (const l of st.lines) {
    const q = take.get(l.poLineId) ?? 0;
    if (q <= 0) continue;
    const total = l.received + q;
    const cap = l.ordered * (1 + tolerancePct / 100);
    if (total > cap + 1e-9) out.push(legalWarning("GR_OVER_RECEIPT", { item: l.description, ordered: qtyText(l.ordered), received: qtyText(total), over: qtyText(total - l.ordered), tolerance: tolerancePct }));
  }
  return out;
}

/** สร้างใบรับสินค้าร่างจาก PO ที่อนุมัติแล้ว · lines ไม่ส่ง = รับส่วนที่ค้างทั้งหมด */
export async function createGoodsReceiptFromPo(
  ctx: Ctx,
  poId: string,
  input: { lines?: { poLineId: string; qty: number }[]; issueDate?: Date; note?: string | null; createdById?: string | null } = {},
): Promise<{ ok: true; id: string; warnings: LegalWarning[] } | { ok: false; reason: string }> {
  const po = await dbOf(ctx).accountDocument.findFirst({ where: { id: poId, tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { id: true, docType: true, status: true, contactId: true, projectCode: true, costCentreCode: true, branchCode: true, lines: { orderBy: { sortOrder: "asc" }, select: { id: true, unitName: true, vatRateBp: true, productId: true, accountId: true } } } });
  if (!po || !PO_TYPES.has(po.docType)) return { ok: false, reason: "ไม่พบใบสั่งซื้อ" };
  if (po.status !== "APPROVED") return { ok: false, reason: "รับสินค้าได้เฉพาะใบสั่งซื้อที่อนุมัติแล้ว" };
  const st = (await poReceiptStatus(ctx, poId))!;
  const take = new Map<string, number>();
  if (input.lines?.length) {
    for (const l of input.lines) {
      if (!st.lines.some((x) => x.poLineId === l.poLineId)) return { ok: false, reason: "บรรทัดไม่อยู่ในใบสั่งซื้อนี้" };
      if (!(l.qty > 0)) continue;
      take.set(l.poLineId, (take.get(l.poLineId) ?? 0) + l.qty);
    }
  } else for (const l of st.lines) if (l.remaining > 0) take.set(l.poLineId, l.remaining);
  if (![...take.values()].some((q) => q > 0)) return { ok: false, reason: "ไม่มีจำนวนที่รับ (ใบสั่งซื้อรับครบแล้ว หรือจำนวนเป็น 0)" };
  const tol = (await grSettings(ctx)).overTolerancePct;
  const warnings = overReceiptWarnings(st, take, tol);
  const poLine = new Map(po.lines.map((l) => [l.id, l]));
  const rows = st.lines.filter((l) => (take.get(l.poLineId) ?? 0) > 0).map((l, i) => {
    const qty = take.get(l.poLineId)!;
    const pl = poLine.get(l.poLineId)!;
    const amount = lineAmount({ description: l.description, qty, unitPrice: l.netUnit });
    return { tenantId: ctx.tenantId, systemId: ctx.systemId, sortOrder: i, description: l.description, qty, unitName: l.unitName, unitPrice: l.netUnit, discount: 0, vatRateBp: 0, amount, productId: pl.productId, accountId: null, sourceLineId: l.poLineId }; // มูลค่าสุทธิก่อน VAT · GR ไม่มีภาษี
  });
  const total = rows.reduce((a, r) => a + r.amount, 0);
  const id = await runAccountTx(async (tx) => {
    const gr = await tx.accountDocument.create({
      data: { tenantId: ctx.tenantId, systemId: ctx.systemId, docType: "GOODS_RECEIPT" as AccountDocType, status: "DRAFT", direction: "IN", issueDate: input.issueDate ?? new Date(), contactId: po.contactId, vatMode: "NONE", subTotal: total, vatAmount: 0, grandTotal: total, sourceDocId: po.id, note: input.note ?? null, createdById: input.createdById ?? null, branchCode: po.branchCode, lines: { create: rows } },
    });
    await tx.accountDocumentRelation.create({ data: { tenantId: ctx.tenantId, systemId: ctx.systemId, fromId: po.id, toId: gr.id, type: "CONVERT", amount: total } });
    await carryDocExtrasInTx(tx, po.id, gr.id);
    return gr.id;
  });
  return { ok: true, id, warnings };
}

/** ออกใบรับสินค้า: เลขที่ · รับเข้าคลัง · ลงบัญชี Dr สินค้าคงเหลือ / Cr สินค้ารับแล้วรอใบแจ้งหนี้ · รับเกิน = ต้องยืนยัน */
export async function issueGoodsReceipt(ctx: Ctx, grId: string, opts: { ack?: LegalAck | null; actorId?: string | null } = {}): Promise<{ ok: true; docNo: string; stockValue: number; warnings: LegalWarning[] } | { ok: false; reason: string; warnings?: LegalWarning[] }> {
  const gr = await dbOf(ctx).accountDocument.findFirst({ where: { id: grId, tenantId: ctx.tenantId, systemId: ctx.systemId, docType: "GOODS_RECEIPT" as AccountDocType }, select: { id: true, status: true, sourceDocId: true, issueDate: true, branchCode: true, lines: { orderBy: { sortOrder: "asc" }, select: { id: true, qty: true, sourceLineId: true, productId: true, amount: true, unitPrice: true, description: true } } } });
  if (!gr) return { ok: false, reason: "ไม่พบใบรับสินค้า" };
  if (gr.status !== "DRAFT") return { ok: false, reason: "ใบรับสินค้านี้ออกแล้ว" };
  if (!gr.sourceDocId) return { ok: false, reason: "ใบรับสินค้าต้องอ้างใบสั่งซื้อ" };
  const st = await poReceiptStatus(ctx, gr.sourceDocId);
  if (!st) return { ok: false, reason: "ไม่พบใบสั่งซื้อต้นทาง" };
  const take = new Map<string, number>();
  for (const l of gr.lines) if (l.sourceLineId) take.set(l.sourceLineId, (take.get(l.sourceLineId) ?? 0) + qn(l.qty));
  const warnings = [...overReceiptWarnings(st, take, (await grSettings(ctx)).overTolerancePct), legalWarning("GR_INPUT_VAT_FROM_VENDOR_INVOICE")];
  const products = await dbOf(ctx).accountProduct.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, id: { in: gr.lines.map((l) => l.productId).filter((x): x is string => !!x) } }, select: { id: true, type: true, invItemId: true } });
  const pById = new Map(products.map((p) => [p.id, p]));
  const goodsLines = gr.lines.filter((l) => l.productId && pById.get(l.productId)?.type === "GOODS");
  const invSystemId = goodsLines.some((l) => pById.get(l.productId!)?.invItemId) ? await inventorySystemId(ctx.tenantId) : null;
  try {
    const res = await runAccountTx(async (tx) => {
      openDocNumbering(tx);
      const locked = await tx.accountDocument.updateMany({ where: { id: gr.id, status: "DRAFT" }, data: { status: "RECEIVED" } });
      if (locked.count !== 1) throw new Error("ใบรับสินค้านี้ออกแล้ว");
      await legalGateInTx(tx, ctx.tenantId, warnings, opts.ack, { op: "account.gr.issue", targetType: "AccountDocument", targetId: gr.id });
      const docNo = await issueDocNo(tx, { tenantId: ctx.tenantId, systemId: ctx.systemId, docType: "GOODS_RECEIPT" as AccountDocType, fallbackPrefix: "GR", date: gr.issueDate, branchCode: gr.branchCode });
      await tx.accountDocument.update({ where: { id: gr.id }, data: { docNo, approvedById: opts.actorId ?? null } });
      let stockValue = 0;
      for (const l of goodsLines) {
        const p = pById.get(l.productId!)!;
        const qty = qn(l.qty);
        if (p.invItemId && invSystemId) {
          await inventory.receiveInTx(tx, { tenantId: ctx.tenantId, systemId: invSystemId }, { itemId: p.invItemId, qty, costSatang: l.unitPrice, idempotencyKey: `acc-gr-${l.id}`, refType: "AccountDocument", refId: gr.id, sourceModule: "ACCOUNT", note: docNo });
          const it = await tx.invItem.findFirst({ where: { id: p.invItemId }, select: { onHand: true } });
          if (it) await tx.accountProduct.update({ where: { id: p.id }, data: { qtyOnHand: it.onHand } });
        } else {
          await tx.accountProduct.update({ where: { id: p.id }, data: { qtyOnHand: { increment: qty } } });
        }
        await tx.accountDocumentLine.update({ where: { id: l.id }, data: { unitCost: l.unitPrice } });
        stockValue += l.amount;
      }
      await postStockDocument(ctx, { docId: gr.id, event: "GR", date: gr.issueDate, amountSatang: stockValue, drKey: "INVENTORY", crKey: "GOODS_RECEIVED_NOT_INVOICED", memo: `รับสินค้า ${docNo}` }, tx);
      await finalizeDocNos(tx);
      return { docNo, stockValue };
    });
    await writeAudit({ tenantId: ctx.tenantId, actorId: opts.actorId ?? null, actorType: "USER", action: "account.gr.issue", targetType: "AccountDocument", targetId: gr.id, after: { docNo: res.docNo, stockValue: res.stockValue } });
    return { ok: true, ...res, warnings: warnings.filter((w) => !w.ack || (opts.ack?.codes ?? []).includes(w.code)) };
  } catch (e) {
    if (isLegalAckRequiredError(e)) return { ok: false, reason: "LEGAL_ACK_REQUIRED", warnings: unacknowledged(warnings.filter((w) => w.ack), opts.ack?.codes) };
    return { ok: false, reason: e instanceof Error ? e.message : "ออกใบรับสินค้าไม่สำเร็จ" };
  }
}

/** ยกเลิกใบรับสินค้าที่ยังไม่ทำใบซื้อ: ตัดของออกจากคลังด้วยรายการกลับ + กลับรายการบัญชี (ไม่ลบของเดิม) */
export async function voidGoodsReceipt(ctx: Ctx, grId: string, reason: string, actorId?: string | null): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!reason?.trim()) return { ok: false, reason: "กรุณาระบุเหตุผลการยกเลิก" };
  const gr = await dbOf(ctx).accountDocument.findFirst({ where: { id: grId, tenantId: ctx.tenantId, systemId: ctx.systemId, docType: "GOODS_RECEIPT" as AccountDocType }, select: { id: true, status: true, docNo: true, lines: { select: { id: true, qty: true, productId: true } } } });
  if (!gr) return { ok: false, reason: "ไม่พบใบรับสินค้า" };
  if (gr.status === "DRAFT") {
    await dbOf(ctx).accountDocument.update({ where: { id: gr.id }, data: { status: "CANCELLED", voidReason: reason.trim(), voidedAt: new Date() } });
    return { ok: true };
  }
  if (gr.status !== "RECEIVED") return { ok: false, reason: "ใบรับสินค้านี้ยกเลิกไปแล้ว" };
  const used = await dbOf(ctx).accountDocument.count({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, sourceDocId: gr.id, status: { notIn: ["VOIDED", "CANCELLED"] } } });
  if (used) return { ok: false, reason: "ใบรับสินค้านี้ถูกใช้ทำใบซื้อแล้ว — ยกเลิกใบซื้อก่อน" };
  const products = await dbOf(ctx).accountProduct.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, id: { in: gr.lines.map((l) => l.productId).filter((x): x is string => !!x) } }, select: { id: true, type: true, invItemId: true } });
  const pById = new Map(products.map((p) => [p.id, p]));
  const invSystemId = products.some((p) => p.invItemId) ? await inventorySystemId(ctx.tenantId) : null;
  try {
    await runAccountTx(async (tx) => {
      const r = await tx.accountDocument.updateMany({ where: { id: gr.id, status: "RECEIVED" }, data: { status: "VOIDED", voidReason: reason.trim(), voidedAt: new Date() } });
      if (r.count !== 1) throw new Error("ใบรับสินค้านี้ยกเลิกไปแล้ว");
      for (const l of gr.lines) {
        const p = l.productId ? pById.get(l.productId) : null;
        if (!p || p.type !== "GOODS") continue;
        const qty = qn(l.qty);
        if (p.invItemId && invSystemId) {
          const mv = await inventory.consumeInTx(tx, { tenantId: ctx.tenantId, systemId: invSystemId }, { itemId: p.invItemId, qty, idempotencyKey: `acc-gr-void-${l.id}`, refType: "AccountDocument", refId: gr.id, sourceModule: "ACCOUNT", note: `ยกเลิก ${gr.docNo ?? ""}` });
          await tx.accountProduct.update({ where: { id: p.id }, data: { qtyOnHand: mv.balanceAfter } });
        } else await tx.accountProduct.update({ where: { id: p.id }, data: { qtyOnHand: { decrement: qty } } });
      }
      await reverseFor(ctx, "AccountDocument", gr.id, `ยกเลิกใบรับสินค้า: ${reason.trim()}`, tx);
    });
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : "ยกเลิกไม่สำเร็จ" };
  }
  await writeAudit({ tenantId: ctx.tenantId, actorId: actorId ?? null, actorType: "USER", action: "account.gr.void", targetType: "AccountDocument", targetId: gr.id, after: { reason: reason.trim() } });
  return { ok: true };
}

/**
 * ทำใบซื้อ (ร่าง) จากใบรับสินค้า: บรรทัดตามจำนวนที่รับจริง ราคา/โหมด VAT ตามใบสั่งซื้อ · บรรทัดสินค้าลงบัญชี 2150 (ล้างสินค้ารับแล้วรอใบแจ้งหนี้)
 * ร้านแก้จำนวน/ราคาตามใบแจ้งหนี้ผู้ขายได้ในร่าง — ต่างจาก PO/GR = คำเตือนจับคู่ 3 ทางตอนออกใบซื้อ
 */
export async function convertGoodsReceipt(ctx: Ctx, grId: string, createdById?: string | null): Promise<{ ok: true; id: string; warnings: LegalWarning[] } | { ok: false; reason: string }> {
  const gr = await dbOf(ctx).accountDocument.findFirst({ where: { id: grId, tenantId: ctx.tenantId, systemId: ctx.systemId, docType: "GOODS_RECEIPT" as AccountDocType }, select: { id: true, status: true, sourceDocId: true, contactId: true, branchCode: true, lines: { orderBy: { sortOrder: "asc" }, select: { id: true, description: true, qty: true, unitName: true, productId: true, sourceLineId: true, unitCost: true } } } });
  if (!gr) return { ok: false, reason: "ไม่พบใบรับสินค้า" };
  if (gr.status !== "RECEIVED") return { ok: false, reason: "ทำใบซื้อได้จากใบรับสินค้าที่ออกแล้วเท่านั้น" };
  const exist = await dbOf(ctx).accountDocument.findFirst({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, sourceDocId: gr.id, status: { notIn: ["VOIDED", "CANCELLED"] } }, select: { id: true } });
  if (exist) return { ok: false, reason: "ใบรับสินค้านี้มีใบซื้อแล้ว" };
  const po = await dbOf(ctx).accountDocument.findFirst({ where: { id: gr.sourceDocId ?? "", tenantId: ctx.tenantId, systemId: ctx.systemId }, select: { id: true, vatMode: true, vatTiming: true, inputVatStatus: true, taxPointBasis: true, lines: { select: { id: true, unitPrice: true, vatRateBp: true, accountId: true, inputVatStatus: true, inputVatReason: true } } } });
  if (!po) return { ok: false, reason: "ไม่พบใบสั่งซื้อต้นทาง" };
  const pl = new Map(po.lines.map((l) => [l.id, l]));
  const grni = await resolveMapping(ctx, "GOODS_RECEIVED_NOT_INVOICED");
  const goods = new Set((await dbOf(ctx).accountProduct.findMany({ where: { tenantId: ctx.tenantId, systemId: ctx.systemId, type: "GOODS", id: { in: gr.lines.map((l) => l.productId).filter((x): x is string => !!x) } }, select: { id: true } })).map((p) => p.id));
  const { computeTotals } = await import("./totals");
  const { getSettings, vatRegisteredForDoc } = await import("./service");
  const settings = await getSettings(ctx.tenantId, ctx.systemId);
  const rows = gr.lines.map((l, i) => {
    const p = l.sourceLineId ? pl.get(l.sourceLineId) : undefined;
    const qty = qn(l.qty);
    const unitPrice = p?.unitPrice ?? l.unitCost ?? 0;
    return { tenantId: ctx.tenantId, systemId: ctx.systemId, sortOrder: i, description: l.description, qty, unitName: l.unitName, unitPrice, discount: 0, vatRateBp: p?.vatRateBp ?? settings.vatRateBp, amount: lineAmount({ description: l.description, qty, unitPrice }), productId: l.productId, accountId: l.productId && goods.has(l.productId) ? grni : (p?.accountId ?? null), inputVatStatus: p?.inputVatStatus ?? null, inputVatReason: p?.inputVatReason ?? null, sourceLineId: l.id };
  });
  const t = computeTotals({ lines: rows, vatMode: po.vatMode, vatRegistered: vatRegisteredForDoc(settings.vatRegistered, "PURCHASE"), vatRateBp: settings.vatRateBp, vatRounding: "LINE" }); // TAXOPT F2 ◂ · TAXOPT-REVIEW ข้อ 10 ▸ บันทึกซื้อ = ต่อบรรทัดเสมอ ◂
  const id = await runAccountTx(async (tx) => {
    const doc = await tx.accountDocument.create({ data: { tenantId: ctx.tenantId, systemId: ctx.systemId, docType: "PURCHASE", status: "DRAFT", direction: "IN", issueDate: new Date(), contactId: gr.contactId, vatMode: po.vatMode, vatRounding: "LINE", vatTiming: po.vatTiming, taxPointBasis: po.taxPointBasis, inputVatStatus: po.inputVatStatus, subTotal: t.subTotal, vatAmount: t.vatAmount, grandTotal: t.grandTotal, sourceDocId: gr.id, branchCode: gr.branchCode, createdById: createdById ?? null, lines: { create: rows } } });
    await tx.accountDocumentRelation.create({ data: { tenantId: ctx.tenantId, systemId: ctx.systemId, fromId: gr.id, toId: doc.id, type: "CONVERT", amount: t.grandTotal } });
    await carryDocExtrasInTx(tx, gr.id, doc.id);
    return doc.id;
  });
  const st = await poReceiptStatus(ctx, po.id);
  const warnings = st && !st.complete ? [legalWarning("GR_UNDER_RECEIPT", { po: st.docNo ?? "", lines: st.lines.filter((l) => l.remaining > 0).length })] : [];
  return { ok: true, id, warnings };
}

/**
 * จับคู่ 3 ทาง ตอนออกใบซื้อที่มาจากใบรับสินค้า (คำเตือน ไม่บล็อก) — ใบซื้อทั่วไปที่ไม่ได้มาจาก GR = ไม่มีคำเตือน
 *   จำนวนใบแจ้งหนี้ ≠ รับจริง · ราคาใบแจ้งหนี้ต่างจาก PO เกินค่าเผื่อ
 */
export async function threeWayWarnings(ctx: Ctx, doc: { docType: string; sourceDocId: string | null; lines: { description: string; qty: unknown; unitPrice: number; sourceLineId: string | null; productId?: string | null }[] }, db: Prisma.TransactionClient = dbOf(ctx)): Promise<LegalWarning[]> {
  if (doc.docType !== "PURCHASE" || !doc.sourceDocId) return [];
  const gr = await db.accountDocument.findFirst({ where: { id: doc.sourceDocId, tenantId: ctx.tenantId, systemId: ctx.systemId, docType: "GOODS_RECEIPT" as AccountDocType }, select: { lines: { orderBy: { sortOrder: "asc" }, select: { id: true, qty: true, sourceLineId: true, productId: true } } } });
  if (!gr) return [];
  const poLineIds = gr.lines.map((l) => l.sourceLineId).filter((x): x is string => !!x);
  const poLines = new Map((await db.accountDocumentLine.findMany({ where: { id: { in: poLineIds } }, select: { id: true, qty: true, unitPrice: true } })).map((l) => [l.id, l]));
  const grLine = new Map(gr.lines.map((l) => [l.id, l]));
  const tol = (await grSettings(ctx)).priceTolerancePct;
  const out: LegalWarning[] = [];
  // ฟอร์มบันทึกบรรทัดใหม่ทุกครั้ง (sourceLineId หาย) ⇒ จับคู่สำรองด้วยสินค้าเดียวกัน แล้วตามลำดับ
  const used = new Set<string>();
  const pickGr = (l: { sourceLineId: string | null; productId?: string | null }, i: number) => {
    const direct = l.sourceLineId ? grLine.get(l.sourceLineId) : undefined;
    if (direct) return direct;
    const byProduct = l.productId ? gr.lines.find((g) => g.productId === l.productId && !used.has(g.id)) : undefined;
    return byProduct ?? (gr.lines[i] && !used.has(gr.lines[i]!.id) ? gr.lines[i] : undefined);
  };
  for (const [i, l] of doc.lines.entries()) {
    const g = pickGr(l, i);
    if (!g) continue;
    used.add(g.id);
    const p = g.sourceLineId ? poLines.get(g.sourceLineId) : undefined;
    if (Math.abs(qn(l.qty) - qn(g.qty)) > 1e-9) out.push(legalWarning("THREE_WAY_QTY_MISMATCH", { item: l.description, invoiced: qtyText(qn(l.qty)), received: qtyText(qn(g.qty)), ordered: p ? qtyText(qn(p.qty)) : "-" }));
    if (p && p.unitPrice > 0) {
      const pct = (Math.abs(l.unitPrice - p.unitPrice) * 100) / p.unitPrice;
      if (pct > tol + 1e-9) out.push(legalWarning("THREE_WAY_PRICE_MISMATCH", { item: l.description, invoiced: (l.unitPrice / 100).toFixed(2), ordered: (p.unitPrice / 100).toFixed(2), pct: pct.toFixed(2), tolerance: tol }));
    }
  }
  return out;
}
