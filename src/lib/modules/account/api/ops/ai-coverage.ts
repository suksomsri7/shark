// ai-coverage.ts — op ของงาน AI-COVERAGE (20 ธ.ค.): ช่องว่างที่เดิมทำได้แค่บนจอ (GAP-AUDIT ข้อ 2 และ 3)
//   (1) คิวลงบัญชีจากระบบอื่นที่ค้าง/ล้ม — ดูรายการ · ลองใหม่ · รับทราบ (หน้า รายงาน › รายการลงบัญชีที่ค้าง · `reports/postings/actions.ts`)
//       สิทธิ์ = ปุ่มบนจอทุกตัว: ดู account.report.view · ลองใหม่ account.journal.adjust · รับทราบ account.period.close (+ เหตุผล ≥ 5 ตัวอักษร)
//       บริการ = ตัวเดียวกับจอ (`posting-queue.ts` + `dispatchOutboxNow`) · audit `account.posting.retry` / `account.posting.ack` เหมือนจอ
//       🔴 "ลงบัญชีเงินเดือนที่ค้าง" (postPayrollRunAction) **ไม่เปิด** — เป็นการลงบัญชีเงินเดือนย้อนหลัง (ข้อมูลเงินเดือน · ลงสมุดทันที) คนกดเองบนจอ ·
//          รายการรอบที่ค้างอยู่ในผลของ postings.list (ยอดแสดงเฉพาะผู้ดูเงินเดือนได้ — เท่าหน้าจอ)
//   (2) PDF ของเอกสาร — REST คืนไฟล์ (base64 แบบ op ไฟล์อื่นของบัญชี) + เครื่องมือเลขาคืน "ลิงก์หน้าพิมพ์" (ไม่คืนไบต์)
//       🔴 ต้นฉบับ/สำเนา (REVIEW-FIX S4): GET = สำเนาเสมอ · ต้นฉบับ/พิมพ์ซ้ำ = POST /documents/{id}/pdf (documents.pdf.original · Idempotency-Key · ไฟล์สร้างก่อน commit แถวพิมพ์)
//          (สิทธิ์เดียวกับปุ่มพิมพ์ account.doc.view · ฝั่งรายจ่ายตามด่าน side-guard) · ทุกครั้งบันทึก `AccountDocumentPrint` + AuditLog
//          `account.doc.print.<kind>` (print-log.ts ตัวเดียวกับปุ่มพิมพ์) · เครื่องมือของเลขาไม่มีช่องขอต้นฉบับ
import { z } from "zod";
import { defineOp, type ApiOp } from "../op";
import { ApiError, legalAckApiError } from "../respond";
import { actorAuditType, actorRefId, actorVia } from "../actor";
import { actorCanSeePayroll, payHiddenFrom } from "../../payroll-mask";
import { writeAudit } from "../../access";
import { acknowledgePostingEvents, listPostingIssues, POSTING_ACK_REASON_MIN, resetPostingEventsForRetry } from "../../posting-queue";
import { recordDocPrint } from "../../print-log";
import { printStateOf, type PrintKind } from "../../print-shared";
import { loadPrintView } from "../../print-view";
import { pdfkitEtaxGenerator } from "../../etax-pdf";
import { accountNow } from "../../clock";
import { LEGAL_WARNING_CODES } from "@/lib/core/settings/legal/warnings";

const ctxOf = (a: { tenantId: string; systemId: string }) => ({ tenantId: a.tenantId, systemId: a.systemId });
const failed = (reason: string) => new ApiError(422, "validation", reason, reason);
const notFound = () => new ApiError(404, "not_found", "ไม่พบเอกสาร", "Document not found.");
const ids = z.array(z.string().trim().min(1).max(40)).min(1).max(200).describe("Ids of the queue events (the `id` of rows from postings.list).");
/** คนจริงเบื้องหลังผู้เรียก (คนกดยืนยันข้อเสนอ · ผู้ออกคีย์) — ไม่รู้ = id อ้างอิงของคีย์/ผู้ช่วย */
const whoOf = (a: { kind: string; userId?: string | null; createdById?: string | null; asker?: { userId: string; role: string } | null }) =>
  a.userId ?? a.createdById ?? (a.asker && a.asker.role !== "CUSTOMER" ? a.asker.userId : null) ?? null;

// ═══════════════ (1) คิวลงบัญชีจากระบบอื่น ═══════════════

const postingsList = defineOp({
  id: "postings.list",
  method: "GET",
  path: "/postings",
  kind: "read",
  action: "account.report.view",
  summary:
    "Postings from other systems (POS sales, refunds and voids, gift card sales, deposit slips, online orders, CRM) that failed or are stuck before reaching this book, newest first: state (FAILED, RETRYING, STUCK or ACKED), attempts, the last error with a Thai hint, whether the row blocks closing its month, and a reference. Also lists approved payroll runs that were never posted to this book (net amount only for callers who may see payroll).",
  label: "รายการลงบัญชีจากระบบอื่นที่ค้าง",
  tool: { name: "account_posting_issues", skill: "account_close", hint: "Use for 'why can't I close the month', 'are POS sales reaching the books' or before proposing a retry or an acknowledgement." },
  input: z.object({ limit: z.coerce.number().int().min(1).max(500).optional().describe("Most recent rows to return (default 200).") }).strict(),
  test: "AIC-P1",
  async handler({ actor, input }) {
    const now = new Date();
    const { issues, total, blocking } = await listPostingIssues(ctxOf(actor), { now, limit: input.limit });
    const hr = await import("@/lib/modules/hr");
    const runs = payHiddenFrom(actor) ? [] : await hr.unpostedPayrollRunsForBook(actor.tenantId, actor.systemId).catch(() => []); // HRAPI-FINAL-FIX (B1) ◂
    const seePay = actorCanSeePayroll(actor);
    return {
      total,
      blocking,
      items: issues.map((i) => ({
        id: i.id,
        type: i.type,
        labelTh: i.labelTh,
        state: i.state,
        stateTh: i.stateTh,
        blocksPeriodClose: i.blocks,
        postsToBook: i.postsToBook,
        periodKey: i.periodKey,
        periodClosed: i.periodClosed,
        attempts: i.attempts,
        lastError: i.lastError,
        hintTh: i.hintTh,
        closedPeriodKey: i.closedPeriodKey,
        reference: i.refTh,
        createdAt: i.createdAt.toISOString(),
        nextTryAt: i.nextTryAt ? i.nextTryAt.toISOString() : null,
        // เท่าปุ่ม "ลองใหม่" บนจอ: มีตัวรับ และไม่ได้รอรอบถัดไปอยู่
        retryable: !/ไม่มี consumer/.test(i.lastError ?? "") && !(i.nextTryAt && i.nextTryAt > now),
        acknowledgeable: i.state === "FAILED",
        acknowledged: i.ack ? { at: i.ack.at.toISOString(), reason: i.ack.reason } : null,
      })),
      unpostedPayrollRuns: runs.map((r) => ({
        hrSystemId: r.hrSystemId,
        hrSystemName: r.hrSystemName,
        runId: r.runId,
        periodKey: r.periodKey,
        status: r.status,
        postable: r.postable,
        whyTh: r.why,
        totalNetSatang: seePay ? r.totalNetSatang : null,
      })),
      ...(payHiddenFrom(actor) ? { payrollRunsHidden: "This connection has no permission for pay data, so payroll runs are not listed." } : {}),
      payrollPostingNote: "Posting a payroll run late is done by a person on the postings screen (not through the API or the assistant).",
    };
  },
});

const postingsRetry = defineOp({
  id: "postings.retry",
  method: "POST",
  path: "/postings/retry",
  kind: "write",
  action: "account.journal.adjust",
  summary:
    "Retry failed or stuck postings now, after the cause is fixed (for example a closed month reopened). Same path as the screen's retry button: rows already posted, being processed or waiting for their next automatic try are skipped, and a retry never posts twice. Answers which rows were reset and the result per row.",
  label: "ลองลงบัญชีรายการค้างใหม่",
  tool: { name: "account_retry_postings", skill: "account_close", hint: "Use after the cause in hintTh is fixed. Ids come from account_posting_issues (retryable rows). Needs a human to confirm." },
  input: z.object({ eventIds: ids }).strict(),
  test: "AIC-P2",
  async handler({ actor, input }) {
    const { reset, skipped } = await resetPostingEventsForRetry(ctxOf(actor), input.eventIds);
    const { dispatchOutboxNow } = await import("@/lib/outbox-consumers");
    const result: Record<string, string> = reset.length ? ((await dispatchOutboxNow(reset)) as Record<string, string>) : {};
    const done = Object.values(result).filter((r) => r === "DONE").length;
    await writeAudit({ tenantId: actor.tenantId, actorId: whoOf(actor), actorType: actorAuditType(actor), action: "account.posting.retry", targetType: "AppSystem", targetId: actor.systemId, after: { systemId: actor.systemId, requested: input.eventIds.length, reset, skipped, result, via: actor.kind, ref: actorRefId(actor) } });
    return { reset, skipped, result, done, stillFailing: reset.length - done };
  },
});

const postingsAck = defineOp({
  id: "postings.acknowledge",
  method: "POST",
  path: "/postings/acknowledge",
  kind: "write",
  action: "account.period.close",
  summary:
    "Acknowledge postings that failed for good and will never be posted, so they stop blocking the month close (they stay in the list, marked acknowledged). Only rows in state FAILED can be acknowledged. A reason of at least 5 characters is required and is kept with who acknowledged it.",
  label: "รับทราบรายการลงบัญชีที่ลงไม่ได้",
  tool: { name: "account_acknowledge_postings", skill: "account_close", hint: "Only for rows that truly cannot be posted (state FAILED); the books will stay without them. Needs a two-step confirmation and a reason." },
  input: z.object({ eventIds: ids, reason: z.string().trim().min(POSTING_ACK_REASON_MIN).max(300).describe("Why these postings will never be posted (kept in the history).") }).strict(),
  test: "AIC-P3",
  async handler({ actor, input }) {
    const userId = whoOf(actor) ?? actorRefId(actor);
    const r = await acknowledgePostingEvents(ctxOf(actor), input.eventIds, { userId, reason: input.reason });
    if (r.reasonTooShort) throw failed(`กรอกเหตุผลที่รับทราบ (อย่างน้อย ${POSTING_ACK_REASON_MIN} ตัวอักษร)`);
    await writeAudit({ tenantId: actor.tenantId, actorId: whoOf(actor), actorType: actorAuditType(actor), action: "account.posting.ack", targetType: "AppSystem", targetId: actor.systemId, after: { systemId: actor.systemId, requested: input.eventIds, acked: r.acked, skipped: r.skipped, reason: input.reason.slice(0, 300), via: actor.kind, ref: actorRefId(actor) } });
    return { acknowledged: r.acked, skipped: r.skipped };
  },
});

// ═══════════════ (2) PDF ของเอกสาร ═══════════════

const MARK_TAX: Record<PrintKind, string> = {
  ORIGINAL: "ต้นฉบับ",
  SET: "ต้นฉบับ",
  COPY: "สำเนาใบกำกับภาษี · เอกสารออกเป็นชุด",
  SUBSTITUTE: "ใบแทน",
  ORIGINAL_REPRINT: "ต้นฉบับ (พิมพ์ซ้ำ)",
};

/**
 * ข้อความป้ายใต้ชื่อเอกสาร — เท่าหน้าพิมพ์บนจอ (REVIEW-FIX S5):
 *   เอกสารที่ไม่ใช่ใบกำกับภาษี = ไม่มีป้าย (หน้าจอใช้ PLAIN — ห้ามลงว่า "สำเนา" บนใบเสนอราคา/ใบแจ้งหนี้ธรรมดา)
 *   ต้นฉบับพิมพ์ซ้ำ = บอกครั้งที่ ("พิมพ์ต้นฉบับซ้ำครั้งที่ n" เหมือนหน้าจอ)
 */
export function markFor(state: string, taxInvoice: boolean, print: { kind: PrintKind; reprintNo: number | null } | null): string | null {
  if (state === "DRAFT") return "ร่าง — ยังไม่ใช่เอกสารที่ออกแล้ว";
  if (state === "VOID") return "ยกเลิกแล้ว";
  if (!print || !taxInvoice) return null;
  if (print.kind === "ORIGINAL_REPRINT") return `ต้นฉบับ (พิมพ์ซ้ำครั้งที่ ${print.reprintNo ?? 1})`;
  return MARK_TAX[print.kind];
}

type PdfResult = {
  filename: string;
  contentType: string;
  printId: string | null;
  printKind: PrintKind | null;
  bytes: number;
  sha256: string;
  pdfBase64: string;
};

/**
 * ทำ PDF ของเอกสาร + บันทึกการพิมพ์ (ช่องทาง PDF) — ร่าง/ยกเลิก = ไม่บันทึก (เหมือนหน้าพิมพ์)
 * 🔴 REVIEW-FIX S4: ไฟล์ถูกสร้าง "ก่อน commit" แถวการพิมพ์ (ในธุรกรรมเดียวกัน) ⇒ สร้างไฟล์ไม่สำเร็จ = แถวถอยกลับ ต้นฉบับไม่ถูกใช้ไปเปล่า
 */
async function renderPdf(actor: Parameters<typeof actorRefId>[0], docId: string, request: "COPY" | "PRINT" | "REPRINT_ORIGINAL", ack: string[] | undefined): Promise<PdfResult> {
  const loaded = await loadPrintView(actor.tenantId, actor.systemId, docId);
  if (!loaded) throw notFound();
  const state = printStateOf(loaded.doc.status);
  const v = loaded.view;
  const make = async (print: { printId: string; kind: PrintKind; reprintNo: number | null } | null): Promise<PdfResult> => {
    const mark = markFor(state, !!v.docTypeTaxInvoice, print);
    const pdf = await pdfkitEtaxGenerator.generate({ view: v, title: `${v.docTitle} ${v.docNo ?? ""}`.trim(), createdAt: accountNow(), mark });
    const base = (v.docNo ?? loaded.doc.id).replace(/[\\/:*?"<>|\s]+/g, "-");
    return {
      filename: `${base}${print?.kind === "COPY" ? "-copy" : ""}.pdf`,
      contentType: "application/pdf",
      printId: print?.printId ?? null,
      printKind: print?.kind ?? null,
      bytes: pdf.bytes.length,
      sha256: pdf.sha256,
      pdfBase64: Buffer.from(pdf.bytes).toString("base64"),
    };
  };
  if (state === "DRAFT" || state === "VOID") return make(null);
  let out: PdfResult | null = null;
  const rec = await recordDocPrint(ctxOf(actor), docId, {
    request,
    channel: "PDF",
    actorId: whoOf(actor),
    actorType: actor.kind === "apikey" ? "API_KEY" : "USER",
    ack: { codes: (ack ?? []).filter((c) => typeof c === "string" && c.length <= 64), actorId: whoOf(actor), actorType: actorAuditType(actor), via: actorVia(actor, { key: "api", proposal: "assistant" }) },
    beforeCommit: async (r) => {
      out = await make(r);
    },
  });
  if (!rec.ok) {
    if (rec.legal) throw legalAckApiError(rec.legal.warnings);
    if (rec.code === "NOT_FOUND") throw notFound();
    throw failed(rec.reason);
  }
  if (!out) throw failed("สร้างไฟล์ PDF ไม่สำเร็จ");
  return out;
}

const documentPdf = defineOp({
  id: "documents.pdf",
  method: "GET",
  path: "/documents/{id}/pdf",
  kind: "read",
  action: "account.doc.view",
  summary:
    "The document as a PDF file (base64), laid out like the printed document. A plain GET always returns a COPY and is recorded in the document's print history (channel PDF); it never uses up the original of a tax invoice. Only tax invoices carry a copy mark. To take or reprint the original use POST /documents/{id}/pdf (with an Idempotency-Key). Drafts and voided documents come back watermarked and are not recorded.",
  label: "PDF ของเอกสาร (สำเนา)",
  input: z
    .object({
      request: z.string().max(20).optional().describe("Only COPY (default) is accepted here. Originals are taken with POST /documents/{id}/pdf."),
    })
    .strict(),
  test: "AIC-D1",
  async handler({ actor, params, input }) {
    if (input.request !== undefined && input.request !== "COPY") {
      throw failed("ขอต้นฉบับผ่าน GET ไม่ได้ — ใช้ POST /documents/{id}/pdf พร้อมส่วนหัว Idempotency-Key (GET ให้ได้เฉพาะสำเนา)");
    }
    return renderPdf(actor, params.id ?? "", "COPY", undefined);
  },
});

const documentPdfOriginal = defineOp({
  id: "documents.pdf.original",
  method: "POST",
  path: "/documents/{id}/pdf",
  kind: "write",
  action: "account.doc.view", // เท่าปุ่มพิมพ์บนหน้าจอ (หน้าพิมพ์เปิดได้เมื่อดูเอกสารได้) · ฝั่งรายจ่ายตามด่าน side-guard
  summary:
    "Take or reprint the ORIGINAL of a document as a PDF file (base64). request=PRINT takes the original when none was printed yet (otherwise you get a copy); request=REPRINT_ORIGINAL reprints the original and needs the legal warning acknowledged (409 legal_ack_required lists the codes to send back in ack). Needs an Idempotency-Key: a retry with the same key returns the same printId and file, so a lost response never uses up the original twice. The file is built before the print is recorded, so a failure leaves no print behind.",
  label: "PDF ต้นฉบับของเอกสาร",
  input: z
    .object({
      request: z.enum(["PRINT", "REPRINT_ORIGINAL"]).describe("PRINT = the original if none was printed yet; REPRINT_ORIGINAL = reprint the original (acknowledge the warning)."),
      ack: z.array(z.enum(LEGAL_WARNING_CODES)).max(20).optional().describe("Warning codes the user has read and accepted (after a 409 legal_ack_required)."),
    })
    .strict(),
  test: "AIC-D1",
  async handler({ actor, params, input }) {
    return renderPdf(actor, params.id ?? "", input.request, input.ack);
  },
});

const documentPrintLink = defineOp({
  id: "documents.print-link",
  method: "GET",
  path: "/documents/{id}/print-link",
  kind: "read",
  action: "account.doc.view",
  summary:
    "A link to the printable page of the document (open it, then print or save as PDF). The link always opens as a COPY (copy=1), so following it never uses up the original of a tax invoice, even if the document was a draft when the link was made. Asking for the link writes nothing; the print is recorded when somebody opens the page. The link opens for signed-in staff who may see the document.",
  label: "ลิงก์หน้าพิมพ์เอกสาร (สำเนา)",
  tool: { name: "account_document_print_link", skill: "account_documents", hint: "Use when somebody asks for the PDF or a printout of a document: give them the link. It always opens as a copy; the original is printed by a person from the document screen." },
  input: z.object({}).strict(),
  test: "AIC-D2",
  async handler({ actor, params }) {
    // REVIEW-FIX N1/S6: อ่านล้วน — ไม่เขียนแถวการพิมพ์/audit ตอนถูกขอลิงก์ (บันทึกเกิดตอนมีคนเปิดหน้าพิมพ์จริง) · ลิงก์ติด ?copy=1 เสมอ
    //   ⇒ เปิดทีหลังแม้เอกสารเพิ่งออกก็ได้ "สำเนา" ไม่ใช่ต้นฉบับ
    const loaded = await loadPrintView(actor.tenantId, actor.systemId, params.id ?? "");
    if (!loaded) throw notFound();
    const state = printStateOf(loaded.doc.status);
    const path = `/app/sys/${actor.systemId}/account/print/${loaded.doc.id}?copy=1`;
    return { docNo: loaded.view.docNo ?? null, state, printKind: null, printId: null, path };
  },
});

export const AI_COVERAGE_OPS: ApiOp[] = [postingsList, postingsRetry, postingsAck, documentPdf, documentPdfOriginal, documentPrintLink];
