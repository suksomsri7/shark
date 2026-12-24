// account-amounts.ts — "งานลงเงินนี้จะลงเงินเท่าไร" ต่อ op ของบัญชี (H2-R2 S1–S2) · แหล่งเดียวของยอดเด่นบนการ์ดและยอดที่รั้ววงเงินใช้ (ตอนเสนอ + ตอนยืนยัน)
//
//   กติกา: ยอด = สิ่งที่ตัวลงมือของ op นั้นจะใช้จริง (ค่าใน payload ที่ตัวลงมือไม่ใช้ = ไม่นับ) · ยอดอยู่ในแถวของฐาน = อ่านจากฐาน ·
//   `null` = อ่านยอดไม่ได้ (แถวไม่มี · ค่าไม่ครบ · ตัวลงมือจะปฏิเสธ) — ผู้เรียกปิดไว้ก่อนเมื่อคนนั้นมีวงเงิน · 0 = รู้แน่ว่าไม่มียอด
//   🔴 op ใหม่ใน POSTING_OPS ต้องมีแถวในตารางนี้ (ข้อสอบ HIDEWEB-13.1) · ห้าม import account-fence/account-ops (วงโหลด)
import { tenantDb } from "@/lib/core/db";
import { DEFERRAL_REF, deferralSchedule } from "@/lib/modules/account/deferral";
import { fcText } from "@/lib/modules/account/fx-shared";

export type PostingAmount = {
  satang: number;
  /** ค่าธรรมเนียมของการรับ/จ่าย (คำสรุปใช้แยกยอด) */
  feeSatang?: number;
  /** บรรทัดของเซิร์ฟเวอร์ที่ขยายความยอด (สกุลต่างประเทศ · ค่าธรรมเนียม) */
  lines?: string[];
} | null;

type Ctx = { tenantId: string; systemId: string };
type Args = { d: Record<string, unknown>; params: Record<string, string>; ctx: Ctx; db: ReturnType<typeof tenantDb> };
type Reader = (a: Args) => Promise<PostingAmount> | PostingAmount;

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const num = (v: unknown): number => (isNum(v) ? v : 0);
const known = (v: unknown): PostingAmount => (isNum(v) ? { satang: Math.abs(Math.round(v)) } : null);
const baht = (satang: number): string => (Math.round(satang) / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = (): string => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

const field = (key: string): Reader => ({ d }) => known(d[key]);
const docTotal: Reader = async ({ params, db }) => (params.id ? known((await db.accountDocument.findFirst({ where: { id: params.id }, select: { grandTotal: true } }))?.grandTotal) : null);
const chequeAmount: Reader = async ({ params, db }) => (params.id ? known((await db.accountCheque.findFirst({ where: { id: params.id }, select: { amount: true } }))?.amount) : null);
const statementAmount: Reader = async ({ params, db }) => (params.id ? known((await db.accountBankStatementLine.findFirst({ where: { id: params.id }, select: { amountSatang: true } }))?.amountSatang) : null);
/** จำนวน × ต้นทุนปัจจุบัน (คลัง หรือราคาซื้อของสินค้าที่ไม่ผูกคลัง) ของบรรทัดสินค้า — ใบเบิก/คืน (`applyGoodsDocInTx`) และใบปรับต้นทุน */
type ProductStock = { id: string; type: string; costSatang: number; qty: number; linked: boolean };
const productStock = async (ctx: Ctx, db: Args["db"], ids: string[]): Promise<Map<string, ProductStock>> => {
  const products = await db.accountProduct.findMany({ where: { id: { in: ids } }, select: { id: true, type: true, buyPrice: true, qtyOnHand: true, invItemId: true } });
  const { prisma } = await import("@/lib/core/db");
  const items = new Map((await prisma.invItem.findMany({ where: { tenantId: ctx.tenantId, id: { in: products.map((p) => p.invItemId).filter((x): x is string => !!x) } }, select: { id: true, costSatang: true, onHand: true } })).map((i) => [i.id, i]));
  return new Map(products.map((p) => {
    const it = p.invItemId ? items.get(p.invItemId) : null;
    return [p.id, { id: p.id, type: p.type, linked: !!p.invItemId, costSatang: (p.invItemId ? it?.costSatang : p.buyPrice) ?? 0, qty: p.invItemId ? (it?.onHand ?? 0) : Number(p.qtyOnHand) }];
  }));
};
const paymentOf = async ({ d, db }: Args) => (typeof d.paymentId === "string" ? db.accountDocumentPayment.findFirst({ where: { id: d.paymentId }, select: { amount: true, whtAmountSatang: true, whtBorneSatang: true } }) : null);

/**
 * รับ/จ่ายชำระ — ผลรวมทุกแถว (เงิน + หัก ณ ที่จ่าย = หนี้ที่ตัด)
 *   มี `fx`: ตัวลงมือ (`recordPayments`) ทิ้ง `amountSatang` แล้วคิดจาก `fxPaymentPlan` ⇒ ใช้ตัวคิดเดียวกันกับเอกสารปลายทางเดียวกัน ·
 *   ยอด = ค่าที่สูงกว่าระหว่างหนี้ที่ตัด (อัตราเอกสาร) กับเงินที่รับ/จ่ายจริง (อัตราวันชำระ) — กดอัตราให้ต่ำ/สูงเพื่อหลบวงเงินไม่ได้
 *   ค่าธรรมเนียม (H2-R3 ก3): ฝั่งจ่าย = เงินออกเพิ่มจากยอด (gl.postPayment: Cr เงิน = amount + fee) ⇒ บวก · ฝั่งรับ = หักจากเงินที่รับ ⇒ ไม่บวก ·
 *   ไม่พบเอกสาร (ตัวลงมือจะปฏิเสธ) = คิดแบบฝั่งจ่ายไว้ก่อน
 */
const recordPayment: Reader = async ({ d, ctx }) => {
  const rows = Array.isArray(d.rows) ? d.rows.map(rec) : [];
  if (rows.length === 0) return null;
  const fee = rows.reduce((s, r) => s + Math.max(0, num(r.feeSatang)), 0);
  const { paymentTargetOf } = await import("@/lib/modules/account/service");
  const found = typeof d.documentId === "string" ? await paymentTargetOf(ctx.tenantId, ctx.systemId, d.documentId) : null;
  const pays = found ? found.target.direction === "IN" : true;
  const withFee = (sum: number) => (pays ? sum + fee : Math.max(sum, fee));
  if (!rows.some((r) => r.fx)) {
    const sum = rows.reduce((s, r) => s + num(r.amountSatang) + num(r.whtAmountSatang), 0);
    return sum > 0 ? { satang: withFee(sum), ...(fee > 0 ? { feeSatang: fee, lines: [feeLine(fee, pays)] } : {}) } : null;
  }
  if (rows.length > 1 || !found) return null; // ตัวลงมือรับได้ครั้งละ 1 รายการ
  const r0 = rows[0]!;
  const fx = rec(r0.fx);
  const { fxPaymentPlan } = await import("@/lib/modules/account/fx");
  const wht = num(r0.whtAmountSatang);
  const plan = await fxPaymentPlan(ctx, found.target.id, { fcAmount: num(fx.fcAmount), rate: String(fx.rate ?? ""), whtAmountSatang: wht });
  if (!plan.ok) return null;
  const doc = await tenantDb(ctx).accountDocument.findFirst({ where: { id: found.target.id }, select: { currency: true } });
  const cur = doc?.currency ?? "";
  const rate = String(Number(plan.fxRate));
  return {
    satang: withFee(Math.max(plan.amount + wht, plan.settled + wht)),
    ...(fee > 0 ? { feeSatang: fee } : {}),
    lines: [
      `เงินที่รับ/จ่าย: ${fcText(num(fx.fcAmount), cur)} อัตรา ${rate} บาทต่อ 1 ${cur} = ${baht(plan.settled)} บาท`,
      `หนี้ที่ตัด: ${baht(plan.amount + wht)} บาท${plan.gainLoss ? ` · ${plan.gainLoss > 0 ? "กำไร" : "ขาดทุน"}จากอัตราแลกเปลี่ยน ${baht(Math.abs(plan.gainLoss))} บาท` : ""}`,
      ...(fee > 0 ? [feeLine(fee, pays)] : []),
    ],
  };
};
const feeLine = (fee: number, pays: boolean): string => (pays ? `ค่าธรรมเนียม ${baht(fee)} บาท (จ่ายเพิ่มจากยอดชำระ · รวมในยอดแล้ว)` : `ค่าธรรมเนียม ${baht(fee)} บาท (หักจากเงินที่รับ)`);

/** รับ/จ่ายแบบกลุ่ม: `tieOffSatang` = หนี้ที่ตัด (เงิน + หัก ณ ที่จ่าย) · ใบรวมจ่าย (ฝั่งจ่าย) บวกค่าธรรมเนียม */
const recordGroup: Reader = async ({ d, db }) => {
  if (!isNum(d.tieOffSatang)) return null;
  const fee = Math.max(0, num(d.feeSatang));
  const head = typeof d.groupId === "string" ? await db.accountDocument.findFirst({ where: { id: d.groupId }, select: { docType: true } }) : null;
  const pays = head?.docType !== "BILLING_NOTE";
  return { satang: pays ? Math.abs(d.tieOffSatang) + fee : Math.max(Math.abs(d.tieOffSatang), fee), ...(fee > 0 ? { feeSatang: fee, lines: [feeLine(fee, pays)] } : {}) };
};

/** คำขอชำระ (QR): ตัวลงมือลง min(ยอดที่ขอ, ยอดค้างของเอกสาร) */
const paymentRequest: Reader = async ({ params, ctx, db }) => {
  const r = params.id ? await db.accountPaymentRequest.findFirst({ where: { id: params.id }, select: { amountSatang: true, documentId: true } }) : null;
  if (!r) return null;
  const { paymentTargetOf, paymentOutstandingOf } = await import("@/lib/modules/account/service");
  const found = await paymentTargetOf(ctx.tenantId, ctx.systemId, r.documentId);
  const left = found ? paymentOutstandingOf(found.target) : 0;
  return known(left > 0 ? Math.min(r.amountSatang, left) : r.amountSatang);
};

const journal: Reader = ({ d }) => {
  const lines = Array.isArray(d.lines) ? d.lines.map(rec) : [];
  if (lines.length === 0) return null;
  const sum = (k: string) => lines.reduce((s, l) => s + num(l[k]), 0);
  return known(Math.max(sum("debitSatang"), sum("creditSatang")));
};

/** บิลในกล่องเข้า: ค่าที่ส่งมา · ไม่ส่ง = ค่าที่อ่านจากรูปไว้แล้ว (ลำดับเดียวกับ `createExpenseFromAttachment`) */
const inboxExpense: Reader = async ({ d, params, db }) => {
  if (isNum(d.totalSatang)) return d.totalSatang > 0 ? known(d.totalSatang) : null;
  const f = params.fileId ? await db.accountAttachment.findFirst({ where: { id: params.fileId }, select: { aiStatus: true, aiExtract: true } }) : null;
  const total = f?.aiStatus === "DONE" ? num(rec(f.aiExtract).totalSatang) : 0;
  return total > 0 ? known(total) : null;
};

/** ใบเบิก/คืนสินค้าที่เป็นร่าง → อนุมัติ: จำนวน × ต้นทุนปัจจุบัน — ไม่ต่ำกว่ายอดบนใบ */
const stockDocument: Reader = async ({ params, ctx, db }) => {
  const doc = params.id ? await db.accountDocument.findFirst({ where: { id: params.id }, select: { grandTotal: true, lines: { select: { productId: true, qty: true } } } }) : null;
  if (!doc) return null;
  const stock = await productStock(ctx, db, [...new Set(doc.lines.map((l) => l.productId).filter((x): x is string => !!x))]);
  return known(Math.max(doc.grandTotal, doc.lines.reduce((s, l) => s + Math.round(Math.abs(Number(l.qty)) * ((l.productId ? stock.get(l.productId)?.costSatang : 0) ?? 0)), 0)));
};

// ── H2-R3 (ส1) ▸ งานที่ลงบัญชีแต่เคยไม่อยู่ในตาราง ──

/** สร้างเอกสารสต็อก (`createGoodsMovement` · `createCostAdjustment`): `asDraft` = ยังไม่ลงบัญชี · ไม่ส่ง = ลงทันที */
const stockCreate: Reader = async ({ d, ctx, db }) => {
  if (d.asDraft === true) return known(0);
  if (d.type === "COST_ADJUSTMENT") {
    const p = typeof d.productId === "string" ? (await productStock(ctx, db, [d.productId])).get(d.productId) : null;
    return p && isNum(d.newCostSatang) ? known((d.newCostSatang - p.costSatang) * p.qty) : null;
  }
  const lines = Array.isArray(d.lines) ? d.lines.map(rec) : [];
  const stock = await productStock(ctx, db, [...new Set(lines.map((l) => l.productId).filter((x): x is string => typeof x === "string"))]);
  if (lines.length === 0 || lines.some((l) => !stock.has(String(l.productId)))) return null;
  return known(lines.reduce((s, l) => s + Math.round(Math.abs(num(l.qty)) * stock.get(String(l.productId))!.costSatang), 0));
};

/** จำหน่ายสินทรัพย์ (`disposeAsset`): ราคาทุนคงเหลือ หรือเงินที่ได้รับ (เฉพาะ SELL) — ใช้ค่าที่สูงกว่า */
const assetDispose: Reader = async ({ d, params, db }) => {
  const a = params.id ? await db.accountFixedAsset.findFirst({ where: { id: params.id }, select: { cost: true } }) : null;
  if (!a) return null;
  const accum = (await db.accountDepreciation.aggregate({ where: { assetId: params.id }, _sum: { amount: true } }))._sum.amount ?? 0;
  return known(Math.max(a.cost - accum, d.mode === "SELL" ? num(d.proceedsSatang) : 0));
};

/** ยอดของเอกสารหนึ่งใบที่กฎเอกสารประจำสร้าง — ตัวคิดเดียวกับ `generateOneRecurringDocument` */
const recurringTotal = async (ctx: Ctx, templateRaw: unknown, docType: string, at: Date): Promise<PostingAmount> => {
  const [{ parseRecurringTemplate }, { computeDocTotals, vatRoundingAppliesTo }, L, { getSettings }] = await Promise.all([import("@/lib/modules/account/recurring-shared"), import("@/lib/modules/account/totals"), import("@/lib/modules/account/legal-values"), import("@/lib/modules/account/service")]);
  const t = parseRecurringTemplate(templateRaw, L.vatRuleFrom(await L.loadBookLegal(ctx), at));
  if (t.lines.length === 0) return null;
  const st = await getSettings(ctx.tenantId, ctx.systemId);
  return known(computeDocTotals({ lines: t.lines.map((l) => ({ qty: l.qty, unitPriceSatang: l.unitPriceSatang, discount: { mode: "amount" as const, satang: l.discountSatang, percentBp: 0 }, vatRateBp: l.vatRateBp })), priceMode: t.priceMode, vatRegistered: st.vatRegistered, vatRateBp: st.vatRateBp, vatRounding: vatRoundingAppliesTo(docType) ? st.vatRounding : "LINE" }).grandTotal);
};
/** เอกสารประจำ: กฎที่ออกให้อัตโนมัติ (`autoApprove`) = ลงบัญชีเองโดยไม่มีข้อเสนออีก ⇒ ยอดต่อใบ · สร้างเป็นร่าง/ปิดกฎ = 0 */
const recurring = (patch: boolean): Reader => async ({ d, params, ctx, db }) => {
  const cur = params.id ? await db.accountRecurringRule.findFirst({ where: { id: params.id }, select: { docType: true, templateJson: true, autoApprove: true, active: true, nextRunAt: true } }) : null;
  if (params.id && !cur) return null;
  const auto = patch && typeof d.autoApprove === "boolean" ? d.autoApprove : cur?.autoApprove;
  const active = patch && typeof d.active === "boolean" ? d.active : (cur?.active ?? true);
  if (!auto || !active) return known(0);
  return recurringTotal(ctx, (patch && d.template) || cur?.templateJson, String((patch && d.docType) || cur?.docType), cur?.nextRunAt ?? new Date());
};

/** แก้ราคาซื้อของสินค้าที่ไม่ผูกคลัง = เปลี่ยนต้นทุนของคงเหลือทั้งหมด (สต็อกมูลค่า) · ช่องอื่น/ผูกคลัง (ต้นทุนอยู่ที่คลัง) = 0 */
const productUpdate: Reader = async ({ d, params, ctx, db }) => {
  if (d.buyPriceSatang === undefined) return known(0);
  const p = params.id ? (await productStock(ctx, db, [params.id])).get(params.id) : null;
  if (!p) return null;
  return known(p.linked || p.type !== "GOODS" ? 0 : (num(d.buyPriceSatang) - p.costSatang) * p.qty);
};

/** ยกเลิกการชำระ: สิ่งที่กลับรายการ = เงิน + หัก ณ ที่จ่าย (+ ภาษีที่ออกแทน + ค่าธรรมเนียม ฝั่งจ่าย) */
type PaidRow = { amount: number; whtAmountSatang: number; whtBorneSatang: number; feeAmount: number; document: { direction: string } };
const PAID = { amount: true, whtAmountSatang: true, whtBorneSatang: true, feeAmount: true, document: { select: { direction: true } } } as const;
const paidSatang = (p: PaidRow): number => p.amount + p.whtAmountSatang + (p.document.direction === "IN" ? p.whtBorneSatang + p.feeAmount : 0);
const voidPayment: Reader = async ({ params, db }) => {
  const p = params.paymentId ? await db.accountDocumentPayment.findFirst({ where: { id: params.paymentId }, select: PAID }) : null;
  return p ? known(paidSatang(p)) : null;
};
const voidGroup: Reader = async ({ params, db }) => {
  if (!params.batchKey) return null;
  const { GROUP_KEY_SEP } = await import("@/lib/modules/account/group-batch");
  const rows = await db.accountDocumentPayment.findMany({ where: { idempotencyKey: { startsWith: `${params.batchKey}${GROUP_KEY_SEP}` }, voidedAt: null }, select: PAID });
  return rows.length ? known(rows.reduce((s, p) => s + paidSatang(p), 0)) : null;
};

const journalReverse: Reader = async ({ params, db }) => {
  const e = params.id ? await db.accountJournalEntry.findFirst({ where: { id: params.id }, select: { lines: { select: { debit: true, credit: true } } } }) : null;
  return e ? known(Math.max(e.lines.reduce((s, l) => s + l.debit, 0), e.lines.reduce((s, l) => s + l.credit, 0))) : null;
};

/** ภาษีซื้อเคลมไม่ได้: ย้ายภาษีซื้อที่รอใบกำกับทั้งก้อน (`loadPendingPtx`) */
const inputVat: Reader = async ({ params, ctx, db }) => {
  const doc = params.id ? await db.accountDocument.findFirst({ where: { id: params.id }, select: { vatAmount: true, sourceDocId: true } }) : null;
  if (!doc) return null;
  if (!doc.sourceDocId) return known(doc.vatAmount);
  const { pendingInputVatOf } = await import("@/lib/modules/account/gl");
  return known(Math.max(0, (await pendingInputVatOf(ctx, [doc.sourceDocId])).get(doc.sourceDocId) ?? 0));
};

/**
 * จับคู่ statement อัตโนมัติ: บันทึกรับเงินของคำขอ QR นิ่งที่แถวผูกกันชัด (กติกาเดียวกับ `settleStaticRequestsFromStatement`) · ไม่มีคู่ = 0 ·
 *   `paid` = คำขอที่ถูกปิดไปแล้วก่อนตัวจับคู่ทำงาน (รับข้อเสนอของเอกสารนั้น) — ตัดออกก่อนนับว่าคู่ไหน "ชัด"
 */
const settledByMatch = async (db: Args["db"], statementId: string, paid?: { documentId: string; amountSatang: number }): Promise<number | null> => {
  const st = await db.accountBankStatement.findFirst({ where: { id: statementId }, select: { financeId: true, lines: { where: { matchedLineId: null, amountSatang: { gt: 0 }, status: { in: ["UNMATCHED", "SUGGESTED"] } }, select: { amountSatang: true, txDate: true, description: true, refNo: true } } } });
  if (!st) return null;
  const all = await db.accountPaymentRequest.findMany({ where: { financeId: st.financeId, status: "PENDING", method: "PROMPTPAY_STATIC" }, select: { id: true, token: true, documentId: true, amountSatang: true, createdAt: true, expiresAt: true, document: { select: { docNo: true } } } });
  const closed = paid ? all.filter((r) => r.documentId === paid.documentId && r.amountSatang === paid.amountSatang) : [];
  const reqs = closed.length === 1 ? all.filter((r) => r.id !== closed[0]!.id) : all;
  const { statementLineTiesToRequest, MATCH_DAY_WINDOW } = await import("@/lib/modules/account/payment-request");
  const gap = MATCH_DAY_WINDOW * 86_400_000;
  const fits = (r: (typeof reqs)[number], l: (typeof st.lines)[number]) => r.amountSatang === l.amountSatang && l.txDate.getTime() >= r.createdAt.getTime() - gap && l.txDate.getTime() <= r.expiresAt.getTime() + gap;
  return st.lines.reduce((s, l) => {
    const c = reqs.filter((r) => fits(r, l));
    return c.length === 1 && st.lines.filter((x) => fits(c[0]!, x)).length === 1 && statementLineTiesToRequest(l, c[0]!, c[0]!.document.docNo) ? s + l.amountSatang : s;
  }, 0);
};
const autoMatch: Reader = async ({ params, db }) => known(params.id ? await settledByMatch(db, params.id) : null);

/** รับข้อเสนอของแถว (`acceptProposal`): ยอดแถว + (เอกสาร/โอน) เงินของแถวอื่นที่ตัวจับคู่อัตโนมัติจะลงต่อในคำสั่งเดียวกัน (H2-R3b) */
const acceptProposal: Reader = async ({ params, db }) => {
  const l = params.id ? await db.accountBankStatementLine.findFirst({ where: { id: params.id }, select: { amountSatang: true, statementId: true, status: true, suggestedKind: true, suggestedDocumentId: true } }) : null;
  if (!l) return null;
  const own = Math.abs(l.amountSatang);
  if (l.status !== "UNMATCHED" || (l.suggestedKind !== "DOCUMENT" && l.suggestedKind !== "TRANSFER")) return known(own);
  const more = await settledByMatch(db, l.statementId, l.suggestedKind === "DOCUMENT" && l.suggestedDocumentId ? { documentId: l.suggestedDocumentId, amountSatang: own } : undefined);
  if (more === null) return null;
  return { satang: own + more, ...(more > 0 ? { lines: [`แถวนี้ ${baht(own)} บาท + เงินเข้าแถวอื่นของรายการเดินบัญชีเดียวกันที่ระบบจะบันทึกรับให้ต่อ ${baht(more)} บาท`] } : {}) };
};

const marketplaceTotals = async (a: Args) => {
  const imp = a.params.id ? await a.db.accountMarketplaceImport.findFirst({ where: { id: a.params.id }, select: { totals: true, status: true } }) : null;
  const t = rec(imp?.totals);
  return { imp, amount: imp && isNum(t.saleNet) ? known(Math.max(Math.abs(t.saleNet), Math.abs(num(t.payout)), Math.abs(num(t.fees)))) : null };
};

const recognizeDeferrals: Reader = async ({ d, db }) => {
  const upTo = typeof d.upTo === "string" ? d.upTo : today().slice(0, 7);
  const rows = await db.accountDeferral.findMany({ where: { status: "ACTIVE", ...(typeof d.deferralId === "string" ? { id: d.deferralId } : {}) }, select: { id: true, totalSatang: true, startMonth: true, months: true } });
  if (rows.length === 0 && typeof d.deferralId === "string") return null;
  const due = rows.flatMap((r) => deferralSchedule(r.totalSatang, r.startMonth, r.months).filter((s) => s.month <= upTo).map((s) => ({ key: `${DEFERRAL_REF}#${r.id}#M:${s.month}`, amount: s.amountSatang })));
  const posted = new Set((await db.accountJournalEntry.findMany({ where: { idempotencyKey: { in: due.map((x) => x.key) } }, select: { idempotencyKey: true } })).map((e) => e.idempotencyKey));
  return known(due.filter((x) => !posted.has(x.key)).reduce((s, x) => s + x.amount, 0));
};

/** นำเข้า CSV: เอกสาร = ผลรวมทุกบรรทัด (จำนวน × ราคา − ส่วนลด + VAT) · ผู้ติดต่อ/สินค้า/ผังบัญชี ไม่มียอดลงบัญชี */
const importCsv: Reader = async ({ d, db, ctx }) => {
  if (typeof d.kind !== "string" || typeof d.text !== "string") return null;
  if (d.kind !== "documents_revenue" && d.kind !== "documents_expense") return known(0);
  const X = await import("@/lib/modules/account/import-shared");
  const st = await db.accountSettings.findFirst({ where: { systemId: ctx.systemId }, select: { vatRateBp: true } });
  const table = X.parseImportCsv(d.text);
  if (table.rows.length === 0) return null;
  const rows = X.applyMapping(table, d.kind, rec(d.mapping) as Record<string, number>);
  return known(rows.reduce((s, r) => {
    const gross = X.toQty(r.qty ?? "", 1) * X.bahtToSatang(r.unitPrice ?? "") - X.bahtToSatang(r.discount ?? "", 0);
    return s + Math.max(0, gross) * (1 + Math.max(0, X.toVatRateBp(r.vatRate ?? "", st?.vatRateBp ?? 700)) / 10_000);
  }, 0));
};

const fxRevaluation: Reader = async ({ d, ctx }) => {
  if (typeof d.asOf !== "string") return null;
  const { fxOpenItems, fxPostedDiffByDocNo } = await import("@/lib/modules/account/fx");
  const [open, prior] = await Promise.all([fxOpenItems(ctx, d.asOf, rec(d.closingRates) as Record<string, string>), fxPostedDiffByDocNo(ctx, d.asOf)]);
  return known(open.items.reduce((s, i) => s + (i.diff === null ? 0 : Math.abs(i.diff - (prior.get(`${i.side}|${i.docNo ?? ""}`) ?? 0))), 0));
};

const shiftVariances: Reader = async ({ d, ctx }) => {
  const { posShiftVariances } = await import("@/lib/modules/account/pos-link");
  // ช่วงวันเดียวกับ op (`rangeOf` ของ compliance.ts): ถึง = สิ้นวันที่ส่ง/วันนี้ · ตั้งแต่ = ต้นวันที่ส่ง/ย้อน 31 วัน
  const to = new Date(`${typeof d.to === "string" ? d.to : today()}T23:59:59.999+07:00`);
  const from = typeof d.from === "string" ? new Date(`${d.from}T00:00:00+07:00`) : new Date(to.getTime() - 31 * 86_400_000);
  const only = Array.isArray(d.refIds) ? new Set(d.refIds as unknown[]) : null;
  return known((await posShiftVariances(ctx, { from, to })).filter((v) => !v.posted && (!only || only.has(v.refId))).reduce((s, v) => s + Math.abs(v.varianceSatang), 0));
};

/** op ที่ลงเงิน → ตัวอ่านยอด */
export const POSTING_AMOUNT: Readonly<Record<string, Reader>> = {
  "documents.issue": docTotal,
  "documents.approve": docTotal,
  "documents.convert": docTotal,
  "documents.release-vat": docTotal,
  "documents.receive": docTotal,
  "documents.refund-deposit": docTotal,
  "documents.forfeit-deposit": docTotal,
  "documents.set-deposits": ({ d }) => (Array.isArray(d.picks) ? known(d.picks.reduce((s: number, p) => s + num(rec(p).amountSatang), 0)) : null),
  "goods-receipts.issue": docTotal,
  "payments.record": recordPayment,
  "payments.record-group": recordGroup,
  "payment-requests.confirm": paymentRequest,
  "finance.transfer": field("amountSatang"),
  "petty-cash.top-up": field("amountSatang"),
  "petty-cash.reimburse": async (a) => known((await paymentOf(a))?.amount),
  "finance-accounts.add-opening": field("amountSatang"),
  "cheques.create": field("amountSatang"),
  "cheques.deposit": chequeAmount,
  "cheques.clear": chequeAmount,
  "wht.issue-cert": async (a) => {
    const p = await paymentOf(a);
    return p ? known(p.whtAmountSatang > 0 ? p.whtAmountSatang : p.whtBorneSatang) : null;
  },
  "journal.create": journal,
  "reconcile.create-entry": statementAmount,
  "reconcile.accept-proposal": acceptProposal,
  "assets.register": field("costSatang"),
  "assets.depreciation-run": async ({ d, ctx }) => {
    const { previewDepreciation } = await import("@/lib/modules/account/asset-v2");
    return known((await previewDepreciation(ctx, typeof d.period === "string" ? d.period : undefined)).totalAmount);
  },
  "products.add-opening-lot": ({ d }) => (isNum(d.qty) && isNum(d.unitCostSatang) ? known(d.qty * d.unitCostSatang) : null),
  "stock-documents.approve": stockDocument,
  "deferrals.create": field("amount"),
  "deferrals.recognize": recognizeDeferrals,
  "inbox.create-expense": inboxExpense,
  "import.run": importCsv,
  "bad-debt.write-off": async ({ d, params, db }) => {
    const doc = params.id ? await db.accountDocument.findFirst({ where: { id: params.id }, select: { grandTotal: true, paidTotal: true } }) : null;
    return doc ? known(isNum(d.amountSatang) ? d.amountSatang : doc.grandTotal - doc.paidTotal) : null;
  },
  "bad-debt.allowance": async ({ d, ctx }) => {
    if (!isNum(d.targetSatang)) return null;
    const { doubtfulAllowanceBalance } = await import("@/lib/modules/account/gl");
    return known(d.targetSatang - (await doubtfulAllowanceBalance(ctx, typeof d.date === "string" ? new Date(`${d.date}T00:00:00+07:00`) : new Date())));
  },
  "bad-debt.recover": async ({ d, params, ctx }) => {
    if (isNum(d.amountSatang)) return known(d.amountSatang);
    const { recoveryContext } = await import("@/lib/modules/account/bad-debt");
    const c = await recoveryContext(ctx, params.id ?? "");
    return "reason" in c ? null : known(c.recoverable);
  },
  "pos.shift-variances.post": shiftVariances,
  "fx.revaluation": fxRevaluation,
  "marketplace.post": async (a) => (await marketplaceTotals(a)).amount,
  // H2-R3 (ส1) ▸ พบจากการเปิดตัวลงมือของงานเขียนทุกตัว: ลงใบสำคัญ/กลับรายการ/ออกเอกสารที่ลงบัญชี/เปลี่ยนมูลค่าสต็อก ◂
  "stock-documents.create": stockCreate,
  "finance-accounts.create": ({ d }) => known(num(d.openingSatang)),
  "assets.dispose": assetDispose,
  // ทุกขั้นของสายนับเท่ายอดเอกสาร (ขั้นที่เหลืออาจเปลี่ยนระหว่างรอยืนยัน) · ตีกลับ = ไม่มีผลเงิน
  "documents.approval.decide": (a) => (a.d.decision === "REJECT" ? known(0) : docTotal(a)),
  "documents.void": docTotal,
  "documents.replace-tax-invoice": docTotal,
  "documents.input-vat-not-claimable": inputVat,
  "payments.void": voidPayment,
  "payments.void-group": voidGroup,
  "cheques.bounce": chequeAmount,
  "cheques.void": chequeAmount,
  "journal.reverse": journalReverse,
  "deferrals.cancel": async ({ params, db }) => (params.id ? known((await db.accountDeferral.findFirst({ where: { id: params.id }, select: { totalSatang: true } }))?.totalSatang) : null),
  "goods-receipts.void": docTotal,
  "marketplace.void": async (a) => {
    const { imp, amount } = await marketplaceTotals(a);
    return imp?.status === "DRAFT" ? known(0) : amount;
  },
  "bad-debt.recovery-void": async ({ params, db }) => (params.id ? known((await db.accountBadDebtRecovery.findFirst({ where: { id: params.id }, select: { amount: true } }))?.amount) : null),
  "reconcile.auto-match": autoMatch,
  "reconcile.smart-match": autoMatch,
  "recurring.run": recurring(false),
  "recurring.create": recurring(true),
  "recurring.update": recurring(true),
  "recurring.set-active": async (a) => (a.d.active === false ? known(0) : a.params.id ? recurring(true)({ ...a, d: { active: true } }) : null),
  "products.update": productUpdate,
  "postings.retry": () => null, // รายการค้างจากระบบอื่น: ยอดอยู่ในเหตุการณ์หลายชนิด อ่านล่วงหน้าไม่ได้ ⇒ คนที่มีวงเงินทำไม่ได้
};

/** ยอดที่ op ลงเงินตัวนี้จะลง · null = อ่านไม่ได้ (รวมกรณีฐานล้ม/op ไม่มีแถวในตาราง) */
export async function postingAmountOf(opId: string, input: unknown, params: Record<string, string>, tenantId: string, systemId: string): Promise<PostingAmount> {
  const read = Object.prototype.hasOwnProperty.call(POSTING_AMOUNT, opId) ? POSTING_AMOUNT[opId]! : null;
  if (!read) return null;
  try {
    const ctx = { tenantId, systemId };
    return await read({ d: rec(input), params, ctx, db: tenantDb(ctx) });
  } catch {
    return null;
  }
}
