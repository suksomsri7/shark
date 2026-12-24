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
const paymentOf = async ({ d, db }: Args) => (typeof d.paymentId === "string" ? db.accountDocumentPayment.findFirst({ where: { id: d.paymentId }, select: { amount: true, whtAmountSatang: true, whtBorneSatang: true } }) : null);

/**
 * รับ/จ่ายชำระ — ผลรวมทุกแถว (เงิน + หัก ณ ที่จ่าย = หนี้ที่ตัด)
 *   มี `fx`: ตัวลงมือ (`recordPayments`) ทิ้ง `amountSatang` แล้วคิดจาก `fxPaymentPlan` ⇒ ใช้ตัวคิดเดียวกันกับเอกสารปลายทางเดียวกัน ·
 *   ยอด = ค่าที่สูงกว่าระหว่างหนี้ที่ตัด (อัตราเอกสาร) กับเงินที่รับ/จ่ายจริง (อัตราวันชำระ) — กดอัตราให้ต่ำ/สูงเพื่อหลบวงเงินไม่ได้
 */
const recordPayment: Reader = async ({ d, ctx }) => {
  const rows = Array.isArray(d.rows) ? d.rows.map(rec) : [];
  if (rows.length === 0) return null;
  const fee = rows.reduce((s, r) => s + num(r.feeSatang), 0);
  if (!rows.some((r) => r.fx)) {
    const sum = rows.reduce((s, r) => s + num(r.amountSatang) + num(r.whtAmountSatang), 0);
    return sum > 0 ? { satang: Math.max(sum, fee) } : null;
  }
  if (rows.length > 1 || typeof d.documentId !== "string") return null; // ตัวลงมือรับได้ครั้งละ 1 รายการ
  const r0 = rows[0]!;
  const fx = rec(r0.fx);
  const { paymentTargetOf } = await import("@/lib/modules/account/service");
  const { fxPaymentPlan } = await import("@/lib/modules/account/fx");
  const found = await paymentTargetOf(ctx.tenantId, ctx.systemId, d.documentId);
  if (!found) return null;
  const wht = num(r0.whtAmountSatang);
  const plan = await fxPaymentPlan(ctx, found.target.id, { fcAmount: num(fx.fcAmount), rate: String(fx.rate ?? ""), whtAmountSatang: wht });
  if (!plan.ok) return null;
  const doc = await tenantDb(ctx).accountDocument.findFirst({ where: { id: found.target.id }, select: { currency: true } });
  const cur = doc?.currency ?? "";
  const rate = String(Number(plan.fxRate));
  return {
    satang: Math.max(plan.amount + wht, plan.settled + wht, fee),
    lines: [
      `เงินที่รับ/จ่าย: ${fcText(num(fx.fcAmount), cur)} อัตรา ${rate} บาทต่อ 1 ${cur} = ${baht(plan.settled)} บาท`,
      `หนี้ที่ตัด: ${baht(plan.amount + wht)} บาท${plan.gainLoss ? ` · ${plan.gainLoss > 0 ? "กำไร" : "ขาดทุน"}จากอัตราแลกเปลี่ยน ${baht(Math.abs(plan.gainLoss))} บาท` : ""}`,
    ],
  };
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

/** ใบเบิก/คืนสินค้า: จำนวน × ต้นทุนปัจจุบัน (คลัง หรือราคาซื้อของสินค้าที่ไม่ผูกคลัง) — ไม่ต่ำกว่ายอดบนใบ */
const stockDocument: Reader = async ({ params, ctx, db }) => {
  const doc = params.id ? await db.accountDocument.findFirst({ where: { id: params.id }, select: { grandTotal: true, lines: { select: { productId: true, qty: true } } } }) : null;
  if (!doc) return null;
  const ids = [...new Set(doc.lines.map((l) => l.productId).filter((x): x is string => !!x))];
  const products = await db.accountProduct.findMany({ where: { id: { in: ids } }, select: { id: true, buyPrice: true, invItemId: true } });
  const { prisma } = await import("@/lib/core/db");
  const items = new Map((await prisma.invItem.findMany({ where: { tenantId: ctx.tenantId, id: { in: products.map((p) => p.invItemId).filter((x): x is string => !!x) } }, select: { id: true, costSatang: true } })).map((i) => [i.id, i.costSatang]));
  const cost = new Map(products.map((p) => [p.id, (p.invItemId ? items.get(p.invItemId) : p.buyPrice) ?? 0]));
  return known(Math.max(doc.grandTotal, doc.lines.reduce((s, l) => s + Math.round(Math.abs(Number(l.qty)) * (l.productId ? (cost.get(l.productId) ?? 0) : 0)), 0)));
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
  "payments.record-group": ({ d }) => (isNum(d.tieOffSatang) ? known(Math.max(d.tieOffSatang, num(d.feeSatang))) : null),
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
  "reconcile.accept-proposal": statementAmount,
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
  "marketplace.post": async ({ params, db }) => {
    const imp = params.id ? await db.accountMarketplaceImport.findFirst({ where: { id: params.id }, select: { totals: true } }) : null;
    const t = rec(imp?.totals);
    return imp && isNum(t.saleNet) ? known(Math.max(Math.abs(t.saleNet), Math.abs(num(t.payout)), Math.abs(num(t.fees)))) : null;
  },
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
