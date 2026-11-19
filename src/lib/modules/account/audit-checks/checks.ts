// audit-checks/checks.ts — ACC T7.3 ทะเบียนชุดตรวจสมุด (ledger/wo-notes/T7.3.md)
//
// 🔴 อ่านอย่างเดียว · ใช้ตัวอ่านเดิมของโมดูลเมื่อมี (ภาษีขายพัก · ภาษีซื้อรอ · POS ค้าง · เลขขาด · 50 ทวิ ค้างรับ · เกณฑ์ VAT · บวกกลับ · รายได้รับล่วงหน้า · ผลต่างหลังยื่น)
// 🔴 "แก้" = ข้อเสนอผ่านเครื่องมือเดิมของเลขา (`fix.tool`) — ไม่มีเช็กไหนลงมือเอง
// 🔴 แต่ละเช็กจำกัดจำนวนแถว (`opts.limit`) + ตัวรันจำกัดเวลา (index.ts)

import { tenantDb } from "@/lib/core/db";
import { accountNow } from "../clock";
import { taxInvoiceBuyerOf, taxInvoiceBuyerWarnings } from "../legal-gate";
import { parkedOutputVat } from "../tax-point";
import { pendingInputVat } from "../input-vat";
import { posUnpostedBills } from "../pos-link";
import { docNoGaps } from "../service";
import { whtCreditsOwed } from "../wht-cert";
import { vatThreshold } from "../vat-threshold";
import { taxAddBackReport } from "../tax-add-back";
import { listDeferrals } from "../deferral";
import { vatFiledDifferences } from "../filed-differences";
import { financeBalances } from "../finance";
import { productStockMap } from "../inventory-link";
import { bookRuleAt } from "../legal-values";
import { docTypeLabel } from "../dashboard";
import type { AuditCheck, AuditCtx, AuditFinding } from "./types";

type Row = Omit<AuditFinding, "checkId" | "severity" | "lawTh">;
const DAY = 86_400_000;
const LIVE = { notIn: ["DRAFT", "CANCELLED", "VOIDED"] as ("DRAFT" | "CANCELLED" | "VOIDED")[] };
const bkkYm = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(d).slice(0, 7);
const bkkYmd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(d);
const prevYm = (ym: string) => {
  const [y, m] = ym.split("-").map(Number) as [number, number];
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};
const baht = (s: number) => `${(s / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} บาท`;
const EXTRA_TYPE_TH: Record<string, string> = { GOODS_ISSUE: "ใบเบิกสินค้า", GOODS_RECEIPT: "ใบรับสินค้า", WHT_CERT: "หนังสือรับรอง 50 ทวิ" };
const typeTh = (t: string) => EXTRA_TYPE_TH[t] ?? docTypeLabel(t as Parameters<typeof docTypeLabel>[0]);
const docLabel = (d: { docType: string; docNo: string | null }) => `${typeTh(d.docType)} ${d.docNo ?? "(ร่าง)"}`;
const db = (ctx: AuditCtx) => tenantDb({ tenantId: ctx.tenantId, systemId: ctx.systemId });

const EXPENSE_TYPES = ["EXPENSE", "PURCHASE", "ASSET_PURCHASE"] as const;

export const AUDIT_CHECKS: AuditCheck[] = [
  // ── ภาษีมูลค่าเพิ่ม ──
  {
    id: "TAXINV_INCOMPLETE",
    titleTh: "ใบกำกับภาษีเต็มรูปขาดรายการของผู้ซื้อ",
    severity: "HIGH",
    looksAtTh: "ใบกำกับภาษี (ขาย) ที่ออกแล้ว: ชื่อ ที่อยู่ผู้ซื้อ และเลขผู้เสียภาษีเมื่อผู้ซื้อเป็นกิจการ",
    legalCode: "TAX_INVOICE_BUYER_ADDRESS_MISSING",
    async run(ctx, o) {
      const docs = await db(ctx).accountDocument.findMany({
        where: { docType: "TAX_INVOICE", status: LIVE },
        orderBy: { issueDate: "desc" },
        take: 2000,
        select: { id: true, docType: true, docNo: true, grandTotal: true, contactSnapshot: true, contact: { select: { name: true, address: true, taxId: true, legalType: true } } },
      });
      const out: Row[] = [];
      for (const d of docs) {
        const ws = taxInvoiceBuyerWarnings(taxInvoiceBuyerOf(d.contactSnapshot, d.contact)).filter((w) => w.code !== "BUYER_TAX_ID_MISSING" || w.ack);
        if (!ws.length) continue;
        out.push({ key: d.id, titleTh: `${docLabel(d)} ขาดรายการผู้ซื้อ`, detailTh: ws.map((w) => w.messageTh).join(" · "), ref: { kind: "document", id: d.id, docType: d.docType, label: docLabel(d) }, amountSatang: d.grandTotal, fix: null });
        if (out.length >= o.limit) break;
      }
      return out;
    },
  },
  {
    id: "VAT_PARKED_PAST_MONTH",
    titleTh: "ภาษีขายสินค้ายังค้างพักข้ามเดือน",
    severity: "HIGH",
    looksAtTh: "ใบแจ้งหนี้ขายสินค้าที่ภาษีขายยังพักอยู่ (ยังไม่ออกใบกำกับ) ทั้งที่เดือนผ่านไปแล้ว",
    legalCode: "OUTPUT_VAT_PARKED_PAST_MONTH",
    fixTool: "account_release_parked_vat",
    async run(ctx, o) {
      const r = await parkedOutputVat(ctx, { asOf: o.asOf, onlyPastMonth: true });
      return r.rows
        .filter((x) => x.goods > 0)
        .slice(0, o.limit)
        .map((x) => ({
          key: x.documentId,
          titleTh: `ใบแจ้งหนี้ ${x.docNo ?? "-"} ภาษีขาย ${baht(x.goods)} ค้างพักมา ${x.ageDays} วัน`,
          detailTh: x.warning?.messageTh ?? "ภาษีขายของสินค้ายังไม่ถูกนำเข้าเดือนภาษี",
          ref: { kind: "document", id: x.documentId, docType: "INVOICE", label: `ใบแจ้งหนี้ ${x.docNo ?? "-"}` },
          amountSatang: x.goods,
          fix: { tool: "account_release_parked_vat", args: { documentId: x.documentId, date: "TODAY", goods: true }, labelTh: "ออกใบกำกับปล่อยภาษีขายที่ค้าง (ลงวันนี้)" },
        }));
    },
  },
  {
    id: "FILED_MONTH_CHANGED",
    titleTh: "มีรายการใหม่ในเดือนที่ยื่น ภ.พ.30 แล้ว",
    severity: "HIGH",
    looksAtTh: "เดือนที่ทำเครื่องหมายยื่น ภ.พ.30 แล้ว (12 เดือนล่าสุด) ที่มีรายการแตะภาษีขาย/ซื้อลงหลังวันยื่น",
    legalCode: "FILED_PERIOD_VAT_CHANGE",
    async run(ctx, o) {
      const from = (() => { let m = bkkYm(o.asOf); for (let i = 0; i < 12; i++) m = prevYm(m); return m; })();
      const filings = await db(ctx).accountVatFiling.findMany({ where: { unmarkedAt: null, periodKey: { gte: from } }, select: { periodKey: true }, orderBy: { periodKey: "desc" }, take: 13 });
      const out: Row[] = [];
      for (const f of filings) {
        const d = await vatFiledDifferences(ctx, f.periodKey);
        if (d.pending.output === 0 && d.pending.input === 0) continue;
        out.push({
          key: f.periodKey,
          titleTh: `ภ.พ.30 เดือน ${f.periodKey}: ตัวเลขในสมุดต่างจากที่ยื่น`,
          detailTh: `ภาษีขายเปลี่ยน ${baht(d.pending.output)} · ภาษีซื้อเปลี่ยน ${baht(d.pending.input)} · ${d.rows.length} รายการ — นักบัญชีของร้านตัดสินว่าต้องยื่นแบบเพิ่มเติมหรือไม่`,
          ref: { kind: "period", id: f.periodKey, label: `ภ.พ.30 ${f.periodKey}` },
          amountSatang: d.pending.net,
          fix: null,
        });
        if (out.length >= o.limit) break;
      }
      return out;
    },
  },
  {
    id: "INPUT_VAT_PAST_WINDOW",
    titleTh: "ภาษีซื้อรอใบกำกับเลยเดือนที่ยังใช้ได้",
    severity: "HIGH",
    looksAtTh: "รายจ่าย/ซื้อที่ภาษีซื้อยังรอใบกำกับ และเลยเพดานเดือนที่ยังใช้ได้ตามตารางค่ากฎหมาย",
    legalCode: "INPUT_VAT_PENDING_PAST_WINDOW",
    fixTool: "account_input_vat_not_claimable",
    async run(ctx, o) {
      const r = await pendingInputVat(ctx, { asOf: o.asOf });
      return r.rows
        .filter((x) => x.pastWindow)
        .slice(0, o.limit)
        .map((x) => ({
          key: x.sourceId,
          titleTh: `${docLabel({ docType: x.sourceDocType, docNo: x.sourceDocNo })} ภาษีซื้อ ${baht(x.vat)} เลยเดือนที่ใช้ได้ (${x.lastClaimMonthTh ?? "-"})`,
          detailTh: x.warning?.messageTh ?? "ใบกำกับภาษีซื้อยังไม่มา และเลยเดือนที่ยังใช้ภาษีซื้อได้",
          ref: { kind: "document", id: x.sourceId, docType: x.sourceDocType, label: docLabel({ docType: x.sourceDocType, docNo: x.sourceDocNo }) },
          amountSatang: x.vat,
          fix: { tool: "account_input_vat_not_claimable", args: { documentId: x.sourceId }, labelTh: "บันทึกว่าภาษีซื้อนี้ขอคืนไม่ได้" },
        }));
    },
  },
  {
    id: "INPUT_VAT_WINDOW_CLOSING",
    titleTh: "ภาษีซื้อรอใบกำกับใกล้หมดเวลาใช้",
    severity: "MEDIUM",
    looksAtTh: "ภาษีซื้อที่รอใบกำกับ และเหลือเวลาใช้ไม่เกิน 1 เดือนภาษี",
    legalCode: "INPUT_VAT_PENDING_PAST_WINDOW",
    async run(ctx, o) {
      const r = await pendingInputVat(ctx, { asOf: o.asOf });
      return r.rows
        .filter((x) => !x.pastWindow && x.monthsLeft !== null && x.monthsLeft <= 1)
        .slice(0, o.limit)
        .map((x) => ({
          key: x.sourceId,
          titleTh: `${docLabel({ docType: x.sourceDocType, docNo: x.sourceDocNo })} ใช้ภาษีซื้อได้ถึงเดือน ${x.lastClaimMonthTh ?? "-"}`,
          detailTh: `ภาษีซื้อ ${baht(x.vat)} ยังรอใบกำกับจาก ${x.contactName ?? "ผู้ขาย"} — ตามใบกำกับก่อนหมดเวลา`,
          ref: { kind: "document", id: x.sourceId, docType: x.sourceDocType, label: docLabel({ docType: x.sourceDocType, docNo: x.sourceDocNo }) },
          amountSatang: x.vat,
          fix: null,
        }));
    },
  },
  {
    id: "VAT_THRESHOLD_EXCEEDED",
    titleTh: "ยอดขายเกินเกณฑ์จดทะเบียน VAT",
    severity: "HIGH",
    looksAtTh: "ร้านที่ไม่จด VAT: ยอดขายสะสมของปีเทียบเกณฑ์ในตารางค่ากฎหมาย",
    legalCode: "VAT_REG_THRESHOLD_EXCEEDED",
    async run(ctx, o) {
      const v = await vatThreshold(ctx, o.asOf);
      if (v.status !== "EXCEEDED") return [];
      return [{ key: v.yearLabel, titleTh: `ยอดขาย ${baht(v.sales)} เกินเกณฑ์ (${v.yearLabel})`, detailTh: v.warnings.map((w) => w.messageTh).join(" · ") || `เกินเกณฑ์ตั้งแต่ ${v.crossedOn ?? "-"} · ยื่นจดภายใน ${v.registerBy ?? "-"}`, ref: { kind: "book", id: ctx.systemId, label: "เกณฑ์จด VAT" }, amountSatang: v.sales, fix: null }];
    },
  },
  {
    id: "VAT_THRESHOLD_NEAR",
    titleTh: "ยอดขายใกล้เกณฑ์จดทะเบียน VAT",
    severity: "MEDIUM",
    looksAtTh: "ร้านที่ไม่จด VAT: ยอดขายสะสมถึงสัดส่วนเตือนของเกณฑ์",
    legalCode: "VAT_REG_THRESHOLD_NEAR",
    async run(ctx, o) {
      const v = await vatThreshold(ctx, o.asOf);
      if (v.status !== "NEAR") return [];
      return [{ key: v.yearLabel, titleTh: `ยอดขาย ${baht(v.sales)} ใกล้เกณฑ์ (${v.yearLabel})`, detailTh: v.warnings.map((w) => w.messageTh).join(" · ") || "ยอดขายสะสมใกล้เกณฑ์จด VAT", ref: { kind: "book", id: ctx.systemId, label: "เกณฑ์จด VAT" }, amountSatang: v.sales, fix: null }];
    },
  },
  // ── หัก ณ ที่จ่าย ──
  {
    id: "WHT_WITHOUT_CERT",
    titleTh: "จ่ายเงินที่หักภาษี ณ ที่จ่ายแล้วแต่ยังไม่ออก 50 ทวิ",
    severity: "HIGH",
    looksAtTh: "การจ่ายผู้ขายที่มียอดหัก ณ ที่จ่าย (ช่องทางปกติ) แต่ไม่มีหนังสือรับรอง 50 ทวิ",
    legalCode: "WHT_PAID_WITHOUT_CERT",
    fixTool: "account_issue_wht_cert",
    async run(ctx, o) {
      const ps = await db(ctx).accountDocumentPayment.findMany({
        where: { whtAmountSatang: { gt: 0 }, whtCertDocId: null, voidedAt: null, OR: [{ whtChannel: null }, { whtChannel: "NORMAL" }], document: { docType: { in: [...EXPENSE_TYPES, "PURCHASE_TAX_INVOICE", "DEPOSIT_PAYMENT", "COMBINED_PAYMENT"] } } },
        orderBy: { paidAt: "desc" },
        take: o.limit,
        select: { id: true, paidAt: true, amount: true, whtAmountSatang: true, whtRateBp: true, whtIncomeType: true, documentId: true, document: { select: { docType: true, docNo: true, contact: { select: { name: true } } } } },
      });
      return ps.map((p) => ({
        key: p.id,
        titleTh: `จ่าย ${p.document.contact?.name ?? "ผู้ขาย"} หัก ณ ที่จ่าย ${baht(p.whtAmountSatang)} ยังไม่มี 50 ทวิ`,
        detailTh: `${docLabel(p.document)} · วันที่จ่าย ${bkkYmd(p.paidAt)}`,
        ref: { kind: "payment", id: p.id, documentId: p.documentId, docType: p.document.docType, label: docLabel(p.document) },
        amountSatang: p.whtAmountSatang,
        fix: { tool: "account_issue_wht_cert", args: { paymentId: p.id, whtIncomeType: p.whtIncomeType ?? "M40_8", ...(p.whtRateBp ? { whtRateBp: p.whtRateBp } : {}) }, labelTh: "ออก 50 ทวิ ของการจ่ายนี้" },
      }));
    },
  },
  {
    id: "WHT_CREDIT_OWED",
    titleTh: "ลูกค้าหักภาษีเราไว้แต่ยังไม่ได้ 50 ทวิ",
    severity: "LOW",
    looksAtTh: "รับเงินที่ลูกค้าหัก ณ ที่จ่าย และยังไม่ได้รับหนังสือรับรองเกิน 30 วัน",
    legalCode: "WHT_CREDIT_CERT_OWED",
    async run(ctx, o) {
      const r = await whtCreditsOwed(ctx, { asOf: o.asOf });
      return r.rows
        .filter((x) => x.daysOwed >= 30)
        .slice(0, o.limit)
        .map((x) => ({ key: x.certId, titleTh: `${x.contactName} หักภาษีไว้ ${baht(x.whtAmount)} ยังไม่ส่ง 50 ทวิ (${x.daysOwed} วัน)`, detailTh: `เอกสาร ${x.sourceDocNo ?? "-"} · ตามหนังสือรับรองจากลูกค้าเพื่อใช้เครดิตภาษี`, ref: x.sourceDocId ? { kind: "document" as const, id: x.sourceDocId, docType: x.sourceDocType ?? "RECEIPT", label: x.sourceDocNo ?? "-" } : { kind: "book" as const, id: ctx.systemId, label: x.contactName }, amountSatang: x.whtAmount, fix: null }));
    },
  },
  // ── เอกสาร ──
  {
    id: "DOC_NUMBER_GAP",
    titleTh: "เลขที่เอกสารขาดช่วง",
    severity: "MEDIUM",
    looksAtTh: "ลำดับเลขที่ของเอกสารแต่ละชนิดในเดือนนี้และเดือนก่อน",
    async run(ctx, o) {
      const months = [bkkYm(o.asOf), prevYm(bkkYm(o.asOf))];
      const out: Row[] = [];
      for (const ym of months) {
        const at = new Date(`${ym}-15T12:00:00+07:00`);
        const start = new Date(`${ym}-01T00:00:00+07:00`);
        const types = await db(ctx).accountDocument.groupBy({ by: ["docType"], where: { docNo: { not: null }, issueDate: { gte: start, lt: new Date(start.getTime() + 32 * DAY) } }, _count: { _all: true } });
        for (const t of types) {
          const gaps = await docNoGaps(ctx.systemId, t.docType, at);
          if (!gaps.length) continue;
          out.push({ key: `${t.docType}:${ym}`, titleTh: `${typeTh(t.docType)} เดือน ${ym} เลขขาดช่วง ${gaps.length} เลข`, detailTh: `ลำดับที่หายไป: ${gaps.slice(0, 20).join(", ")}${gaps.length > 20 ? " …" : ""} — ตรวจว่ามีเอกสารที่ถูกลบหรือออกนอกระบบหรือไม่`, ref: { kind: "book", id: ctx.systemId, label: `${typeTh(t.docType)} ${ym}` }, amountSatang: null, fix: null });
        }
        if (out.length >= o.limit) break;
      }
      return out.slice(0, o.limit);
    },
  },
  {
    id: "EXPENSE_NO_ATTACHMENT",
    titleTh: "รายจ่ายไม่มีเอกสารแนบ",
    severity: "MEDIUM",
    looksAtTh: "รายจ่าย/ซื้อที่บันทึกแล้วใน 120 วันล่าสุด ที่ไม่มีไฟล์หลักฐาน (ใบเสร็จ/ใบกำกับ) แนบ",
    async run(ctx, o) {
      const since = new Date(o.asOf.getTime() - 120 * DAY);
      const docs = await db(ctx).accountDocument.findMany({
        where: { docType: { in: [...EXPENSE_TYPES] }, status: LIVE, issueDate: { gte: since }, attachments: { none: { archivedAt: null } } },
        orderBy: { issueDate: "desc" },
        take: o.limit,
        select: { id: true, docType: true, docNo: true, grandTotal: true, issueDate: true, contact: { select: { name: true } } },
      });
      return docs.map((d) => ({ key: d.id, titleTh: `${docLabel(d)} ไม่มีเอกสารแนบ`, detailTh: `${d.contact?.name ?? "ไม่ระบุผู้ขาย"} · ${bkkYmd(d.issueDate)} — แนบใบเสร็จ/ใบกำกับเพื่อใช้เป็นหลักฐานรายจ่าย`, ref: { kind: "document", id: d.id, docType: d.docType, label: docLabel(d) }, amountSatang: d.grandTotal, fix: null }));
    },
  },
  {
    id: "DEPOSIT_UNCLEARED",
    titleTh: "มัดจำรับค้างนานยังไม่หัก",
    severity: "LOW",
    looksAtTh: "ใบรับมัดจำที่ยังรอหักเกิน 60 วัน",
    async run(ctx, o) {
      const docs = await db(ctx).accountDocument.findMany({ where: { docType: "DEPOSIT_RECEIPT", status: "AWAITING_DEDUCT", issueDate: { lt: new Date(o.asOf.getTime() - 60 * DAY) } }, orderBy: { issueDate: "asc" }, take: o.limit, select: { id: true, docType: true, docNo: true, grandTotal: true, issueDate: true, contact: { select: { name: true } } } });
      return docs.map((d) => ({ key: d.id, titleTh: `${docLabel(d)} รอหักตั้งแต่ ${bkkYmd(d.issueDate)}`, detailTh: `${d.contact?.name ?? "-"} — หักกับใบแจ้งหนี้ คืน หรือริบตามข้อตกลง`, ref: { kind: "document", id: d.id, docType: d.docType, label: docLabel(d) }, amountSatang: d.grandTotal, fix: null }));
    },
  },
  {
    id: "BAD_DEBT_NO_EVIDENCE",
    titleTh: "ตัดหนี้สูญโดยไม่มีหลักฐานการทวงถาม",
    severity: "MEDIUM",
    looksAtTh: "รายการตัดหนี้สูญที่ไม่มีบันทึกหลักฐานและไม่มีไฟล์แนบที่ใบแจ้งหนี้",
    legalCode: "BAD_DEBT_TAX_CONDITIONS",
    async run(ctx, o) {
      const ps = await db(ctx).accountDocumentPayment.findMany({ where: { channel: "BAD_DEBT", voidedAt: null, OR: [{ note: null }, { note: "" }, { note: "ตัดหนี้สูญ" }], document: { attachments: { none: { archivedAt: null } } } }, take: o.limit, select: { id: true, amount: true, paidAt: true, documentId: true, document: { select: { docType: true, docNo: true, contact: { select: { name: true } } } } } });
      return ps.map((p) => ({ key: p.id, titleTh: `ตัดหนี้สูญ ${docLabel(p.document)} ${baht(p.amount)} ไม่มีหลักฐาน`, detailTh: `${p.document.contact?.name ?? "-"} · ${bkkYmd(p.paidAt)} — แนบหลักฐานการทวงถาม/การฟ้อง และบันทึกเหตุผล`, ref: { kind: "payment", id: p.id, documentId: p.documentId, docType: p.document.docType, label: docLabel(p.document) }, amountSatang: p.amount, fix: null }));
    },
  },
  {
    id: "ETAX_PROBLEM",
    titleTh: "ส่ง e-Tax ไม่สำเร็จ / ยังไม่ได้ไฟล์ประทับเวลา",
    severity: "MEDIUM",
    looksAtTh: "การส่ง e-Tax Invoice ล่าสุดของแต่ละใบ: ล้มเหลว หรือส่งแล้วเกิน 3 วันยังไม่มีไฟล์ประทับเวลา",
    async run(ctx, o) {
      const subs = await db(ctx).accountEtaxSubmission.findMany({ where: { mode: { not: "RESEND_STAMPED" } }, orderBy: [{ documentId: "asc" }, { attemptNo: "desc" }], take: 5000, select: { id: true, documentId: true, status: true, sentAt: true, createdAt: true, error: true, document: { select: { docType: true, docNo: true } } } });
      const seen = new Set<string>();
      const out: Row[] = [];
      for (const s of subs) {
        if (seen.has(s.documentId)) continue;
        seen.add(s.documentId);
        const stale = s.status === "SENT" && (s.sentAt ?? s.createdAt).getTime() < o.asOf.getTime() - 3 * DAY;
        if (s.status !== "FAILED" && !stale) continue;
        out.push({ key: s.documentId, titleTh: `${docLabel(s.document)} ${s.status === "FAILED" ? "ส่ง e-Tax ไม่สำเร็จ" : "ยังไม่ได้ไฟล์ประทับเวลา"}`, detailTh: s.status === "FAILED" ? `ข้อผิดพลาด: ${s.error ?? "-"} — ส่งใหม่จากหน้าเอกสาร` : "ตรวจกล่องอีเมลของร้านแล้วบันทึกไฟล์ที่ประทับเวลา", ref: { kind: "document", id: s.documentId, docType: s.document.docType, label: docLabel(s.document) }, amountSatang: null, fix: null });
        if (out.length >= o.limit) break;
      }
      return out;
    },
  },
  // ── สมุดรายวัน ──
  {
    id: "JV_UNAPPROVED",
    titleTh: "สมุดรายวันทั่วไป (ลงมือ) ยังไม่มีผู้อนุมัติ",
    severity: "MEDIUM",
    looksAtTh: "JV ที่ลงด้วยมือและยังไม่ถูกกลับรายการ แต่ยังไม่มีผู้อนุมัติ",
    legalCode: "JV_UNAPPROVED",
    fixTool: "account_approve_journal",
    async run(ctx, o) {
      const es = await db(ctx).accountJournalEntry.findMany({ where: { source: "MANUAL", OR: [{ refType: null }, { refType: "AccountManualJV" }], status: "POSTED", approvedAt: null, reversalOfId: null }, orderBy: { date: "desc" }, take: o.limit, select: { id: true, docNo: true, date: true, memo: true, lines: { select: { debit: true } } } });
      return es.map((e) => ({ key: e.id, titleTh: `${e.docNo} ยังไม่มีผู้อนุมัติ`, detailTh: `${bkkYmd(e.date)} · ${e.memo ?? "ไม่มีคำอธิบาย"}`, ref: { kind: "entry", id: e.id, label: e.docNo }, amountSatang: e.lines.reduce((s, l) => s + l.debit, 0), fix: { tool: "account_approve_journal", args: { journalId: e.id }, labelTh: "อนุมัติ JV นี้ (หลังตรวจแล้ว)" } }));
    },
  },
  {
    id: "JV_NEEDS_REVIEW",
    titleTh: "ใบสำคัญติดธงต้องตรวจ",
    severity: "MEDIUM",
    looksAtTh: "ใบสำคัญที่ติดธง ⚑ ต้องตรวจ (ปิดงวดไม่ได้จนกว่าจะปลด)",
    async run(ctx, o) {
      const es = await db(ctx).accountJournalEntry.findMany({ where: { needsReview: true, status: "POSTED" }, orderBy: { date: "desc" }, take: o.limit, select: { id: true, docNo: true, date: true, flagNote: true, lines: { select: { debit: true } } } });
      return es.map((e) => ({ key: e.id, titleTh: `${e.docNo} ติดธงต้องตรวจ`, detailTh: `${bkkYmd(e.date)} · ${e.flagNote ?? "ไม่ระบุเหตุผล"}`, ref: { kind: "entry", id: e.id, label: e.docNo }, amountSatang: e.lines.reduce((s, l) => s + l.debit, 0), fix: null }));
    },
  },
  {
    id: "LATE_MANUAL_ENTRY",
    titleTh: "ลง JV มือช้ากว่ากำหนด",
    severity: "LOW",
    looksAtTh: "JV ที่ลงด้วยมือห่างจากวันที่ของรายการเกินจำนวนวันในตารางค่ากฎหมาย",
    legalCode: "JV_LATE_ENTRY",
    async run(ctx, o) {
      const rule = await bookRuleAt(ctx, "JOURNAL_ENTRY_DAYS", o.asOf);
      const days = rule.value ?? 15;
      const es = await db(ctx).accountJournalEntry.findMany({ where: { source: "MANUAL", OR: [{ refType: null }, { refType: "AccountManualJV" }], status: "POSTED", reversalOfId: null }, orderBy: { date: "desc" }, take: 2000, select: { id: true, docNo: true, date: true, createdAt: true } });
      return es
        .filter((e) => Date.parse(bkkYmd(e.createdAt)) - Date.parse(bkkYmd(e.date)) > days * DAY)
        .slice(0, o.limit)
        .map((e) => ({ key: e.id, titleTh: `${e.docNo} ลงหลังวันที่รายการ ${Math.round((Date.parse(bkkYmd(e.createdAt)) - Date.parse(bkkYmd(e.date))) / DAY)} วัน`, detailTh: `วันที่รายการ ${bkkYmd(e.date)} · บันทึก ${bkkYmd(e.createdAt)} · เกณฑ์ ${days} วัน`, ref: { kind: "entry", id: e.id, label: e.docNo }, amountSatang: null, fix: null }));
    },
  },
  {
    id: "SUSPENSE_BALANCE",
    titleTh: "บัญชีพักรายการ (9999) ยังมียอด",
    severity: "HIGH",
    looksAtTh: "ยอดคงเหลือสะสมของบัญชีพัก 9999 ถึงวันนี้",
    async run(ctx, o) {
      const l = await db(ctx).accountLedger.findFirst({ where: { code: "9999" }, select: { id: true } });
      if (!l) return [];
      // ACC merge (ข้อ 7) ▸ "ถึงวันนี้" = ถึงสิ้นวันไทยของ asOf (วันที่รายการเก็บเป็นเวลาในวันไทย — เทียบกับ "ตอนนี้" ตรง ๆ ทำให้รายการวันนี้หายช่วงหลังเที่ยงคืน) ◂
      const endOfDay = new Date(`${bkkYmd(o.asOf)}T23:59:59.999+07:00`);
      const agg = await db(ctx).accountJournalLine.aggregate({ where: { accountId: l.id, entry: { status: "POSTED", date: { lte: endOfDay } } }, _sum: { debit: true, credit: true } });
      const net = (agg._sum.debit ?? 0) - (agg._sum.credit ?? 0);
      if (net === 0) return [];
      return [{ key: "9999", titleTh: `บัญชีพักคงเหลือ ${baht(Math.abs(net))} (ด้าน${net > 0 ? "เดบิต" : "เครดิต"})`, detailTh: "ย้ายยอดไปบัญชีที่ถูกต้องด้วย JV ก่อนปิดงวด", ref: { kind: "book", id: ctx.systemId, label: "บัญชี 9999" }, amountSatang: Math.abs(net), fix: null }];
    },
  },
  // ── เงิน ──
  {
    id: "BANK_UNRECONCILED",
    titleTh: "รายการเดินบัญชีธนาคารยังไม่กระทบยอดเกิน 30 วัน",
    severity: "MEDIUM",
    looksAtTh: "บรรทัดของ statement ที่นำเข้าแล้วแต่ยังไม่จับคู่ เกิน 30 วัน",
    fixTool: "account_auto_match_statement",
    async run(ctx, o) {
      const ls = await db(ctx).accountBankStatementLine.findMany({ where: { status: "UNMATCHED", txDate: { lt: new Date(o.asOf.getTime() - 30 * DAY) } }, orderBy: { txDate: "asc" }, take: o.limit, select: { id: true, statementId: true, financeId: true, txDate: true, description: true, amountSatang: true } });
      return ls.map((l) => ({ key: l.id, titleTh: `${bkkYmd(l.txDate)} ${l.description} ${baht(l.amountSatang)} ยังไม่กระทบยอด`, detailTh: "จับคู่กับรายการรับ/จ่ายในสมุด หรือบันทึกรายการใหม่จากบรรทัดนี้", ref: { kind: "statementLine", id: l.id, financeId: l.financeId, label: l.description }, amountSatang: l.amountSatang, fix: { tool: "account_auto_match_statement", args: { statementId: l.statementId }, labelTh: "ให้ระบบจับคู่ statement นี้อัตโนมัติ" } }));
    },
  },
  {
    id: "NEGATIVE_CASH",
    titleTh: "เงินสดติดลบ",
    severity: "HIGH",
    looksAtTh: "ยอดคงเหลือของช่องทางเงินสด/เงินสดย่อย ณ วันนี้",
    async run(ctx, o) {
      const bs = await financeBalances(ctx.tenantId, ctx.systemId, o.asOf);
      return bs
        .filter((b) => (b.type === "CASH" || b.type === "PETTY_CASH") && b.balance < 0)
        .slice(0, o.limit)
        .map((b) => ({ key: b.id, titleTh: `${b.name} ติดลบ ${baht(Math.abs(b.balance))}`, detailTh: "เงินสดติดลบไม่ได้จริง — ตรวจรายการรับที่ยังไม่บันทึกหรือจ่ายผิดช่องทาง", ref: { kind: "finance", id: b.id, label: b.name }, amountSatang: b.balance, fix: null }));
    },
  },
  {
    id: "POS_UNPOSTED",
    titleTh: "บิลขายหน้าร้าน (POS) ยังไม่ลงบัญชี",
    severity: "MEDIUM",
    looksAtTh: "บิล POS ที่เชื่อมกับสมุดนี้ใน 90 วันล่าสุด ที่ยังไม่มีรายการในสมุดรายวัน",
    legalCode: "POS_BILLS_NOT_POSTED",
    async run(ctx, o) {
      const r = await posUnpostedBills(ctx, { from: new Date(o.asOf.getTime() - 90 * DAY), to: o.asOf }, o.asOf);
      return r.bills.slice(0, o.limit).map((b) => ({ key: b.saleId, titleTh: `บิล ${b.receiptNo ?? "-"} (${b.posName}) ${baht(b.grossSatang)} ยังไม่ลงบัญชี`, detailTh: `${b.day} · ค้าง ${b.ageDays} วัน — ตรวจการเชื่อม POS ↔ บัญชี`, ref: { kind: "posSale", id: b.saleId, label: b.receiptNo ?? b.saleId }, amountSatang: b.grossSatang, fix: null }));
    },
  },
  // ── สินค้า ──
  {
    id: "NEGATIVE_STOCK",
    titleTh: "สินค้าคงเหลือติดลบ",
    severity: "MEDIUM",
    looksAtTh: "จำนวนคงเหลือของสินค้าที่ยังใช้งาน",
    async run(ctx, o) {
      const ps = await db(ctx).accountProduct.findMany({ where: { archivedAt: null, OR: [{ qtyOnHand: { lt: 0 } }, { invItemId: { not: null } }] }, take: 500, select: { id: true, name: true, qtyOnHand: true, invItemId: true } });
      const stock = await productStockMap(ctx, ps);
      return ps
        .filter((p) => (stock.get(p.id) ?? 0) < 0)
        .slice(0, o.limit)
        .map((p) => ({ key: p.id, titleTh: `${p.name} คงเหลือ ${stock.get(p.id)}`, detailTh: "ขาย/เบิกเกินของที่มี — ตรวจการรับเข้าที่ยังไม่บันทึก", ref: { kind: "product", id: p.id, label: p.name }, amountSatang: null, fix: null }));
    },
  },
  {
    id: "STOCK_ISSUE_NO_APPROVER",
    titleTh: "ใบเบิกสินค้าไม่มีผู้อนุมัติ",
    severity: "MEDIUM",
    looksAtTh: "ใบเบิกสินค้าที่ออกแล้วโดยไม่มีผู้อนุมัติ หรือร่างค้างเกิน 7 วัน",
    fixTool: "account_approve_stock_document",
    async run(ctx, o) {
      const ds = await db(ctx).accountDocument.findMany({ where: { docType: "GOODS_ISSUE", OR: [{ status: "ISSUED", approvedById: null }, { status: "DRAFT", createdAt: { lt: new Date(o.asOf.getTime() - 7 * DAY) } }] }, take: o.limit, select: { id: true, docType: true, docNo: true, status: true, grandTotal: true, issueDate: true } });
      return ds.map((d) => ({ key: d.id, titleTh: d.status === "DRAFT" ? `ใบเบิก (ร่าง) ${bkkYmd(d.issueDate)} รออนุมัติเกิน 7 วัน` : `${docLabel(d)} ออกโดยไม่มีผู้อนุมัติ`, detailTh: "การเบิกสินค้าควรมีผู้อนุมัติที่ไม่ใช่ผู้เบิก", ref: { kind: "document", id: d.id, docType: d.docType, label: docLabel(d) }, amountSatang: d.grandTotal, fix: d.status === "DRAFT" ? { tool: "account_approve_stock_document", args: { stockDocumentId: d.id }, labelTh: "อนุมัติใบเบิกนี้" } : null }));
    },
  },
  // ── รายได้/ภาษีเงินได้ ──
  {
    id: "DEFERRAL_NOT_RECOGNISED",
    titleTh: "รายได้รับล่วงหน้ายังไม่รับรู้ของเดือนที่ผ่านมา",
    severity: "MEDIUM",
    looksAtTh: "ตารางรับรู้รายได้รับล่วงหน้าที่มีงวดก่อนเดือนนี้ยังไม่ลงบัญชี",
    fixTool: "account_recognize_deferrals",
    async run(ctx, o) {
      const ym = bkkYm(o.asOf);
      const ds = await listDeferrals(ctx);
      return ds
        .filter((d) => d.status === "ACTIVE")
        .map((d) => ({ d, due: d.schedule.filter((s) => s.month < ym && !s.posted) }))
        .filter((x) => x.due.length > 0)
        .slice(0, o.limit)
        .map(({ d, due }) => ({ key: d.id, titleTh: `${d.description}: ${due.length} งวดยังไม่รับรู้ (${baht(due.reduce((s, x) => s + x.amountSatang, 0))})`, detailTh: `งวด ${due.map((x) => x.month).join(", ")}`, ref: { kind: "deferral" as const, id: d.id, label: d.description }, amountSatang: due.reduce((s, x) => s + x.amountSatang, 0), fix: { tool: "account_recognize_deferrals", args: { upTo: prevYm(ym), deferralId: d.id }, labelTh: `รับรู้รายได้ถึงเดือน ${prevYm(ym)}` } }));
    },
  },
  {
    id: "TAX_ADD_BACK",
    titleTh: "รายจ่ายที่อาจต้องบวกกลับทางภาษี",
    severity: "LOW",
    looksAtTh: "บัญชีค่าใช้จ่ายที่ติดธงบวกกลับ (ม.65 ตรี) ที่มียอดในปีนี้",
    async run(ctx, o) {
      const r = await taxAddBackReport(ctx, { asOf: bkkYmd(o.asOf) });
      return r.rows
        .filter((x) => x.amount > 0)
        .slice(0, o.limit)
        .map((x) => ({ key: x.ledgerId, titleTh: `${x.code} ${x.name} ${baht(x.amount)} — ${x.labelTh}`, detailTh: `${x.sectionTh} · ส่วนที่อาจต้องบวกกลับ: ${x.scope === "FULL" ? "ทั้งจำนวน" : "ส่วนที่เกินเพดาน"} — ให้ผู้ทำบัญชีพิจารณาตอนทำ ภ.ง.ด.50/90`, ref: { kind: "book" as const, id: ctx.systemId, label: `${x.code} ${x.name}` }, amountSatang: x.amount, fix: null }));
    },
  },
  // ── ACC T7c ▸ ความสอดคล้องของข้อมูลที่มีอยู่แล้วบนสาขานี้ (ledger/wo-notes/T7.3.md §T7c) ──
  {
    id: "TAXINV_REPLACED_ORIGINAL_LIVE",
    titleTh: "ใบกำกับภาษีถูกออกแทนแล้วแต่ใบเดิมยังไม่ถูกยกเลิก",
    severity: "HIGH",
    looksAtTh: "ใบกำกับภาษีที่มีใบออกแทน (ใบแทน) แล้ว แต่ใบเดิมยังมีผลอยู่ — ระบบไม่ควรเกิดกรณีนี้ (ออกแทนยกเลิกใบเดิมในธุรกรรมเดียวกัน) · เจอ = ข้อมูลไม่สอดคล้อง ภาษีขายอาจนับซ้ำ",
    async run(ctx, o) {
      const ds = await db(ctx).accountDocument.findMany({
        where: { docType: "TAX_INVOICE", replacedById: { not: null }, status: { notIn: ["VOIDED", "CANCELLED"] } },
        take: o.limit,
        select: { id: true, docType: true, docNo: true, grandTotal: true, replacedById: true },
      });
      const repl = ds.length ? await db(ctx).accountDocument.findMany({ where: { id: { in: ds.map((d) => d.replacedById!) } }, select: { id: true, docNo: true } }) : [];
      const noOf = new Map(repl.map((r) => [r.id, r.docNo]));
      return ds.map((d) => ({
        key: d.id,
        titleTh: `${docLabel(d)} ยังมีผลทั้งที่ออกใบแทน ${noOf.get(d.replacedById!) ?? ""}`.trim(),
        detailTh: "ใบเดิมกับใบแทนมีผลพร้อมกัน — ภาษีขายของรายการนี้อาจถูกนับสองครั้ง · ให้ผู้ทำบัญชีตรวจว่าใบไหนคือฉบับที่ใช้ แล้วยกเลิกอีกใบ (ระบบไม่แก้ให้เอง)",
        ref: { kind: "document" as const, id: d.id, docType: d.docType, label: docLabel(d) },
        amountSatang: d.grandTotal,
        fix: null,
      }));
    },
  },
  {
    id: "RECEIPT_NO_PAYMENT_ROW",
    titleTh: "ใบเสร็จไม่มีรายการรับเงิน (ข้อมูลเก่า)",
    severity: "LOW",
    looksAtTh: "ใบเสร็จรับเงินที่ออกแล้วแต่ไม่มีรายการรับเงินของตัวเอง และไม่ได้ผูกกับงวดรับเงินของใบแจ้งหนี้ — ใบที่ออกก่อนกติกา \"ใบเสร็จต้องคู่กับเงินที่รับจริง\"",
    async run(ctx, o) {
      const ds = await db(ctx).accountDocument.findMany({
        where: { docType: "RECEIPT", status: LIVE, sourcePaymentId: null, payments: { none: { voidedAt: null } } },
        orderBy: { issueDate: "desc" },
        take: Math.min(500, o.limit * 5),
        select: { id: true, docType: true, docNo: true, grandTotal: true, issueDate: true, sourceDocId: true },
      });
      const srcIds = [...new Set(ds.map((d) => d.sourceDocId).filter((x): x is string => !!x))];
      const paidSrc = srcIds.length
        ? new Set((await db(ctx).accountDocumentPayment.findMany({ where: { documentId: { in: srcIds }, voidedAt: null }, select: { documentId: true }, distinct: ["documentId"] })).map((p) => p.documentId))
        : new Set<string>();
      return ds
        .filter((d) => !d.sourceDocId || !paidSrc.has(d.sourceDocId))
        .slice(0, o.limit)
        .map((d) => ({
          key: d.id,
          titleTh: `${docLabel(d)} ลงวันที่ ${bkkYmd(d.issueDate)} ไม่มีรายการรับเงิน`,
          detailTh: "หน้าเอกสารแสดงรายการรับเงินแบบคำนวณจากใบ (ไม่ได้บันทึกจริง) — ตรวจว่าเงินเข้าบัญชีไหน แล้วบันทึกให้ตรง (ระบบไม่สร้างรายการรับย้อนหลังให้เอง)",
          ref: { kind: "document" as const, id: d.id, docType: d.docType, label: docLabel(d) },
          amountSatang: d.grandTotal,
          fix: null,
        }));
    },
  },
  {
    id: "DEPOSIT_TAXINV_MISSING",
    titleTh: "รับเงินมัดจำครบแล้วแต่ยังไม่มีใบกำกับภาษีของเงินมัดจำ",
    severity: "HIGH",
    looksAtTh: "ร้านจด VAT ที่ตั้ง \"ออกใบกำกับภาษีให้เองเมื่อรับเงินมัดจำครบ\" — ใบรับเงินมัดจำที่มี VAT และรับเงินครบแล้ว แต่ไม่มีใบกำกับภาษีของเงินมัดจำที่ยังมีผล",
    async run(ctx, o) {
      const { getSettings } = await import("../service");
      const st = await getSettings(ctx.tenantId, ctx.systemId);
      if (!st.vatRegistered || !st.doc.autoTaxInvoice.depositOnReceipt) return [];
      const ds = await db(ctx).accountDocument.findMany({
        where: { docType: "DEPOSIT_RECEIPT", status: { in: ["AWAITING_DEDUCT", "DEDUCTED"] }, vatAmount: { gt: 0 } },
        orderBy: { issueDate: "desc" },
        take: Math.min(500, o.limit * 5),
        select: { id: true, docType: true, docNo: true, grandTotal: true, vatAmount: true },
      });
      if (!ds.length) return [];
      const withTi = new Set(
        (await db(ctx).accountDocument.findMany({ where: { docType: "TAX_INVOICE", sourceDocId: { in: ds.map((d) => d.id) }, status: { notIn: ["DRAFT", "VOIDED", "CANCELLED"] } }, select: { sourceDocId: true } })).map((r) => r.sourceDocId),
      );
      return ds
        .filter((d) => !withTi.has(d.id))
        .slice(0, o.limit)
        .map((d) => ({
          key: d.id,
          titleTh: `${docLabel(d)} รับครบแล้ว ยังไม่มีใบกำกับภาษี (VAT ${baht(d.vatAmount)})`,
          detailTh: "ความรับผิดของ VAT เงินมัดจำเกิดเมื่อได้รับชำระ — ออกใบกำกับภาษีจากหน้าใบรับมัดจำ (เมนู ออกใบกำกับภาษี)",
          ref: { kind: "document" as const, id: d.id, docType: d.docType, label: docLabel(d) },
          amountSatang: d.grandTotal,
          fix: null,
        }));
    },
  },
  {
    id: "BRANCH_CODE_UNKNOWN",
    titleTh: "เอกสารใช้รหัสสาขาที่ไม่มีในรายชื่อสาขา",
    severity: "MEDIUM",
    looksAtTh: "เอกสารที่ระบุรหัสสาขาซึ่งไม่ใช่สาขาตั้งต้นของสมุดและไม่อยู่ในรายชื่อสาขาที่ร้านตั้ง — รายงานภาษีแยกสถานประกอบการจะจัดใบนี้ผิดที่",
    async run(ctx, o) {
      const { loadBranches } = await import("../branches");
      const b = await loadBranches(ctx);
      const known = b.all.map((x) => x.code);
      const ds = await db(ctx).accountDocument.findMany({
        where: { branchCode: { not: null, notIn: known }, status: { notIn: ["CANCELLED"] } },
        orderBy: { issueDate: "desc" },
        take: o.limit,
        select: { id: true, docType: true, docNo: true, grandTotal: true, branchCode: true },
      });
      return ds.map((d) => ({
        key: d.id,
        titleTh: `${docLabel(d)} ระบุสาขา ${d.branchCode}`,
        detailTh: `รหัสสาขานี้ไม่มีในตั้งค่ากิจการ › สาขา (มี ${known.join(", ")}) — เพิ่มสาขาให้ตรง หรือแก้รหัสบนเอกสาร`,
        ref: { kind: "document" as const, id: d.id, docType: d.docType, label: docLabel(d) },
        amountSatang: d.grandTotal,
        fix: null,
      }));
    },
  },
  // ── ACC merge เลน 1 × เลน 2 (19 พ.ย.) ▸ เช็กที่อ่านข้อมูลของเลน 2 (T6.5 FX · T6.11 ใบรับสินค้า · T6.7 สายอนุมัติ · T6.9 ตลาดออนไลน์) — ตัวอ่าน/ตารางเดิม ไม่มีตัวเขียนใหม่ ◂
  {
    id: "FX_DOC_RATE_MISSING",
    titleTh: "เอกสารสกุลเงินต่างประเทศไม่มีอัตราแลกเปลี่ยนหรือวันที่ของอัตรา",
    severity: "HIGH",
    looksAtTh: "เอกสารที่ออกแล้วซึ่งระบุสกุลเงินต่างประเทศ แต่ไม่มีอัตรา (บาทต่อหน่วย) หรือไม่มีวันที่ของอัตรา — ยอดบาทของใบนี้อ้างอิงไม่ได้",
    legalCode: "FX_RATE_DATE_MISMATCH",
    async run(ctx, o) {
      const ds = await db(ctx).accountDocument.findMany({
        where: { currency: { notIn: ["THB"] }, NOT: { currency: null }, status: LIVE, OR: [{ fxRate: null }, { fxRateDate: null }] },
        orderBy: { issueDate: "desc" },
        take: o.limit,
        select: { id: true, docType: true, docNo: true, grandTotal: true, currency: true, fxRate: true, fxRateDate: true },
      });
      return ds.map((d) => ({
        key: d.id,
        titleTh: `${docLabel(d)} (${d.currency}) ไม่มี${d.fxRate == null ? "อัตราแลกเปลี่ยน" : "วันที่ของอัตรา"}`,
        detailTh: "เอกสารสกุลต่างประเทศต้องบอกอัตราและวันที่ของอัตราที่ใช้แปลงเป็นบาท — ตรวจกับหลักฐานอัตรา (ธนาคาร/ธปท.) แล้วแก้ด้วยการยกเลิกและออกใหม่",
        ref: { kind: "document" as const, id: d.id, docType: d.docType, label: docLabel(d) },
        amountSatang: d.grandTotal,
        fix: null,
      }));
    },
  },
  {
    id: "GR_NO_VENDOR_INVOICE",
    titleTh: "รับสินค้าแล้วแต่ยังไม่มีใบซื้อ/ใบกำกับภาษีของผู้ขาย",
    severity: "MEDIUM",
    looksAtTh: `ใบรับสินค้าที่ออกแล้วเกิน ${30} วัน แต่ยังไม่ได้ทำใบซื้อจากใบนั้น — สินค้าค้างในบัญชี "รับแล้วรอใบแจ้งหนี้" และภาษีซื้อยังไม่ได้ใช้`,
    legalCode: "GR_INPUT_VAT_FROM_VENDOR_INVOICE",
    fixTool: "account_goods_receipt_to_purchase",
    async run(ctx, o) {
      const cutoff = new Date(o.asOf.getTime() - GR_INVOICE_WAIT_DAYS * DAY);
      const grs = await db(ctx).accountDocument.findMany({
        where: { docType: "GOODS_RECEIPT" as never, status: "RECEIVED" as never, issueDate: { lt: cutoff } },
        orderBy: { issueDate: "asc" },
        take: Math.min(500, o.limit * 5),
        select: { id: true, docType: true, docNo: true, issueDate: true, contact: { select: { name: true } } },
      });
      if (!grs.length) return [];
      const billed = new Set((await db(ctx).accountDocument.findMany({ where: { sourceDocId: { in: grs.map((g) => g.id) }, status: { notIn: ["VOIDED", "CANCELLED"] } }, select: { sourceDocId: true } })).map((r) => r.sourceDocId));
      return grs
        .filter((g) => !billed.has(g.id))
        .slice(0, o.limit)
        .map((g) => ({
          key: g.id,
          titleTh: `${docLabel(g)} รับเมื่อ ${bkkYmd(g.issueDate)} ยังไม่มีใบซื้อ (${Math.floor((o.asOf.getTime() - g.issueDate.getTime()) / DAY)} วัน)`,
          detailTh: `ผู้ขาย ${g.contact?.name ?? "-"} — ขอใบแจ้งหนี้/ใบกำกับภาษีจากผู้ขาย แล้วทำใบซื้อจากใบรับสินค้านี้ (เกณฑ์ ${GR_INVOICE_WAIT_DAYS} วัน)`,
          ref: { kind: "document" as const, id: g.id, docType: g.docType, label: docLabel(g) },
          amountSatang: null,
          fix: { tool: "account_goods_receipt_to_purchase", args: { goodsReceiptId: g.id }, labelTh: "ทำใบซื้อ (ร่าง) จากใบรับสินค้านี้" },
        }));
    },
  },
  {
    id: "APPROVAL_CHAIN_INCOMPLETE",
    titleTh: "เอกสารผ่านสายอนุมัติไปแล้วทั้งที่อนุมัติไม่ครบขั้น",
    severity: "HIGH",
    looksAtTh: "เอกสารที่เคยเข้าสายอนุมัติ (มีประวัติขอ/อนุมัติ) และออกเลข/อนุมัติแล้ว — ขั้นที่อนุมัติล่าสุดต้องครบจำนวนขั้นของกฎ (ระบบกันไว้ตอนออก · เช็กนี้ยืนยันว่าข้อมูลสอดคล้อง)",
    async run(ctx, o) {
      // ตัวตัดสินเดียวกับด่านตอนออก (approval-chain.chainState: กฎปัจจุบัน × ยอดของเอกสาร) — สายปิดอยู่/ไม่มีกฎ = ไม่ตรวจ
      const { loadApprovalConfig, chainState } = await import("../approval-chain");
      const cfg = await loadApprovalConfig(ctx);
      if (!cfg.enabled || cfg.rules.length === 0) return [];
      const ids = [...new Set((await db(ctx).accountDocApproval.findMany({ where: { document: { status: { notIn: ["DRAFT", "AWAITING_APPROVAL", "CANCELLED", "VOIDED"] } } }, select: { documentId: true }, distinct: ["documentId"], take: 1000 })).map((r) => r.documentId))];
      if (!ids.length) return [];
      const docs = await db(ctx).accountDocument.findMany({ where: { id: { in: ids } }, select: { id: true, docType: true, docNo: true, grandTotal: true } });
      const out: Row[] = [];
      for (const d of docs) {
        const st = await chainState(ctx, d, undefined, cfg);
        if (!st.required || st.complete) continue;
        const got = st.steps.filter((x) => x.approvedAt).length;
        out.push({ key: d.id, titleTh: `${docLabel(d)} อนุมัติ ${got}/${st.steps.length} ขั้น แต่ออกแล้ว`, detailTh: "ประวัติสายอนุมัติไม่ครบตามกฎของร้าน — ตรวจประวัติการแก้ไขว่าใครออกเอกสารนี้ · ระบบกันไว้ตอนออก จึงไม่ควรเกิด (แจ้งทีมงาน)", ref: { kind: "document", id: d.id, docType: d.docType, label: docLabel(d) }, amountSatang: d.grandTotal, fix: null });
        if (out.length >= o.limit) break;
      }
      return out;
    },
  },
  {
    id: "MARKETPLACE_FEE_INVOICE_PENDING",
    titleTh: "ลงบัญชีไฟล์ตลาดออนไลน์แล้ว แต่ใบกำกับภาษีค่าธรรมเนียมยังรอ",
    severity: "MEDIUM",
    looksAtTh: "การนำเข้าไฟล์ของแพลตฟอร์มที่ลงบัญชีแล้ว โดยสถานะใบกำกับภาษีค่าธรรมเนียมยังเป็น \"รอ\" — ภาษีซื้อของค่าธรรมเนียมยังไม่ได้ใช้",
    legalCode: "MKT_FEE_INPUT_VAT_NEEDS_INVOICE",
    async run(ctx, o) {
      const ims = await db(ctx).accountMarketplaceImport.findMany({ where: { status: "POSTED", feeTaxInvoice: "PENDING" }, orderBy: { postedAt: "asc" }, take: o.limit, select: { id: true, platform: true, fileName: true, postDate: true, totals: true } });
      return ims.map((m) => {
        const fee = Number((m.totals as Record<string, unknown> | null)?.fees ?? 0) || null;
        const label = `${m.platform} ${m.fileName}`;
        return { key: m.id, titleTh: `${label} ลงบัญชีแล้ว ใบกำกับค่าธรรมเนียมยังรอ`, detailTh: `ลงบัญชีเมื่อ ${m.postDate ? bkkYmd(m.postDate) : "-"} — ขอใบกำกับภาษีค่าธรรมเนียมจากแพลตฟอร์ม แล้วบันทึกเป็นใบกำกับภาษีซื้อ (หรือยกเลิกแล้วนำเข้าใหม่พร้อมสถานะ "ได้รับแล้ว")`, ref: { kind: "marketplaceImport" as const, id: m.id, label }, amountSatang: fee, fix: null };
      });
    },
  },
];

/** ACC merge ▸ เกณฑ์ "รับสินค้าแล้วยังไม่มีใบซื้อ" (วัน) — ค่าคงที่ของระบบ (ยังไม่เปิดเป็นค่าตั้งร้าน: ไม่มีจอ = ห้ามมีค่าตั้ง AB-inventory) ◂ */
export const GR_INVOICE_WAIT_DAYS = 30;

export function auditCheckById(id: string): AuditCheck | undefined {
  return AUDIT_CHECKS.find((c) => c.id === id);
}

/** วันนี้ของการตรวจ (นาฬิกาบัญชี) */
export function auditNow(): Date {
  return accountNow();
}
