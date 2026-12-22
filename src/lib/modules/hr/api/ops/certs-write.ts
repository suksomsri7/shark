// ops/certs-write.ts — หนังสือรับรอง 50 ทวิ (F5 F6 F7) + หนังสือรับรองเงินเดือน (C2 C3 C4) (ใบ HRAPI-9) — เสนอให้คนยืนยันเท่านั้น (tier 3) + ตัวอ่าน 50 ทวิ รายใบ
//   บริการ (filings/service.ts · payslip.ts) อ่าน Membership จริงและตัดสินสถานะเอง · การ์ดใช้ quote… ของบริการ = กติกาเดียวกับตอนออกจริง ไม่กินเลขที่
//   ยกเลิกใบ = เจ้าของร้านเท่านั้น (เท่าหน้าจอ) · เหตุผลการยกเลิกเก็บในแถว ไม่ลงประวัติ (กติกาเดิมของบริการ) ⇒ ใช้ kind write + ยืนยัน 2 ชั้น ไม่ใช่ danger (danger คัดเหตุผลลงประวัติ)
import { z } from "zod";
import { withExtra } from "@/lib/api/respond";
import { tenantDb } from "@/lib/core/db";
import { auditPayRead, hrOpViewer } from "../actor";
import { bahtTh, defineHrOp, line, typed, type HrApiOp, type HrCardLine, type HrTargetCtx } from "../op";
import { ctxOf } from "../read-scope";
import { serializeBulk, serializeTaxCertRow } from "../serialize-statutory";
import { assertDone, assertSeen, dayTh, employeeName, fingerprint, groupedTh, note, OWNER_WRITER, periodTh, refuse, seenDigest, seesNames, STATUTORY_TEST, STATUTORY_WRITER, TH, yearTh } from "../statutory-card";
import { FILING_TEXT, fieldLabelOf } from "../../filings/texts";
import { SLIP_PURPOSES, SLIP_TEXT } from "../../payslip-rules";
import type { BulkQuote, CertQuote } from "../../filings/service";

// โหลดตอนเรียก: filings/service · payslip ลาก self.ts → `@/lib/env` (fitness F10)
const tax = () => import("../../filings/service");
const slip = () => import("../../payslip");
const WRITE = "hr.payroll.write";
const ID = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const TAX_YEAR = z.number().int().min(2000).max(2400).describe("Tax year (Gregorian), e.g. 2026.");
/** เหตุผลการยกเลิก: 1–200 ตัว ไม่มีอักขระควบคุม (เท่าบริการ) */
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/;
const VOID_REASON = z.string().trim().min(1).max(200).refine((v) => !CONTROL.test(v), { message: "มีอักขระที่ใช้ไม่ได้" }).describe("Why the certificate is voided, 1-200 characters. Kept with the certificate.");
const KIND_TH = { ANNUAL: TH.filing.certKind_ANNUAL, LEAVER: TH.filing.certKind_LEAVER } as const;
/** FIX-7: เหตุผลยกเลิกขึ้นการ์ดเต็ม — เจ้าของร้านเป็นผู้กด ชื่อเขาอยู่คู่เหตุผลนี้ถาวร จึงต้องได้อ่านก่อน (แชทส่วนตัวเท่านั้น · ≤ 200 ตัว · ไม่ลงประวัติเหมือนเดิม) */
const VOID_CARD = { private: true, cardShows: ["voidReason"] } as const;
/** ออกทั้งชุดผ่าน API: จำนวนใบสูงสุดต่อการยืนยันหนึ่งครั้ง (คนละธุรกรรมในคำขอเดียว — ร้านใหญ่ต้องไม่เกินเวลาของเซิร์ฟเวอร์) · หน้าจอไม่จำกัด */
export const BULK_MAX = 200;
const NUMBER_KEPT = "เลขที่ของใบที่ยกเลิกไม่ถูกนำกลับมาใช้";

// ═════════════ 50 ทวิ ═════════════
type OneIn = { employeeId: string; taxYear: number; kind: "ANNUAL" | "LEAVER" };
async function quoteOne(c: HrTargetCtx): Promise<CertQuote> {
  const q = await (await tax()).quoteTaxCertificate(c.ctx, await hrOpViewer(c.actor), c.input as OneIn);
  assertDone(q);
  return q;
}
const issueTax = defineHrOp({
  id: "taxCerts.create",
  method: "POST",
  path: "/payroll/tax-certs",
  kind: "write",
  action: WRITE,
  summary: "Issue one withholding tax certificate (50 Tawi) for an employee and tax year from paid runs. kind ANNUAL works after the tax year has ended; LEAVER works for an employee whose employment ended in that year. One valid certificate per employee and year: void the old one first. It uses a document number that is never reused.",
  label: "ออกหนังสือรับรองการหักภาษี (50 ทวิ)",
  tool: { name: "hr_tax_certs_create", skill: "hr_payroll", risk: "DESTRUCTIVE" },
  test: STATUTORY_TEST,
  input: z.object({ employeeId: ID, taxYear: TAX_YEAR, kind: z.enum(["ANNUAL", "LEAVER"]) }).strict(),
  hr: {
    channel: "tool",
    tier: 3,
    ...STATUTORY_WRITER,
    expect: ["incomeSatang", "taxSatang", "ssoSatang", "digest"],
    target: async (c) => {
      const name = await employeeName(c, String(c.input.employeeId));
      return name === null ? { ok: false } : { ok: true, label: name, covers: ["employeeId"] };
    },
    basis: async (c) => {
      const q = await quoteOne(c);
      return { incomeSatang: q.incomeSatang, taxSatang: q.taxSatang, ssoSatang: q.ssoSatang, digest: q.digest };
    },
    card: async (raw, c) => {
      const i = raw as OneIn;
      const q = await quoteOne(c);
      return [
        line("taxYear", "ปีภาษี", yearTh(i.taxYear)),
        line("kind", "แบบ", KIND_TH[i.kind]),
        note(`เงินได้ทั้งปี ${bahtTh(q.incomeSatang)}`),
        note(`ภาษีที่หักไว้ ${bahtTh(q.taxSatang)} · ประกันสังคม ${bahtTh(q.ssoSatang)}`),
        ...(q.notPaid ? [note(`คำเตือน: ${FILING_TEXT.notPaid} — รอบนั้นไม่อยู่ในใบนี้`)] : []),
        note("ใบมีเลขประจำตัวประชาชนและที่อยู่ของพนักงาน · ออกแล้วกินเลขที่ แก้ไม่ได้ ยกเลิกได้เฉพาะเจ้าของร้าน"),
        note(FILING_TEXT.pdfNote),
      ];
    },
    doneTh: (d) => `ออกหนังสือรับรองแล้ว เลขที่ ${(d as { docNo: string }).docNo}${(d as { notPaid: boolean }).notPaid ? " · พนักงานคนนี้ยังมีรอบที่ไม่จ่าย ซึ่งไม่อยู่ในใบ" : ""}`,
  },
  async handler({ actor, input }) {
    const r = await (await tax()).issueTaxCertificate(ctxOf(actor), await hrOpViewer(actor), input, { expectDigest: seenDigest(actor) });
    assertDone(r);
    return { certId: r.certId, docNo: r.docNo, notPaid: r.warnings.includes("NOT_PAID") };
  },
});

const SKIP_TH: Record<string, string> = { ALREADY: "มีใบที่ใช้ได้อยู่แล้ว", NO_INCOME: "ไม่มีเงินได้ในปีนี้", NOT_PAID: "มีแต่รอบที่ยังไม่จ่าย", GONE: "ไม่พบพนักงานแล้ว", INCOMPLETE: "ข้อมูลไม่ครบ" };
async function quoteAll(c: HrTargetCtx): Promise<BulkQuote> {
  const q = await (await tax()).quoteTaxCertificatesBulk(c.ctx, await hrOpViewer(c.actor), { taxYear: Number(c.input.taxYear) }, { max: BULK_MAX });
  assertDone(q);
  if (!q.issue.length) refuse("NOTHING_TO_ISSUE", `ไม่มีพนักงานที่ออกใบให้ได้ในปีนี้${q.skip.length ? ` — ${skipTh(q.skip, 420, seesNames(c.actor))}` : ""}`);
  return q;
}
const skipTh = (rows: BulkQuote["skip"], max = 420, names = true): string => {
  const already = rows.filter((x) => x.cause === "ALREADY").length;
  const rest = rows.filter((x) => x.cause !== "ALREADY").map((x) => ({ name: x.name, cause: `${SKIP_TH[x.cause]}${x.fields.length ? ` (${x.fields.map((f) => fieldLabelOf(f)).join(", ")})` : ""}` }));
  return [...(already ? [`${SKIP_TH.ALREADY} ${already} คน`] : []), ...(rest.length ? [groupedTh(rest, max, { names })] : [])].join(" · ");
};
const issueTaxBulk = defineHrOp({
  id: "taxCerts.createBulk",
  method: "POST",
  path: "/payroll/tax-certs/bulk",
  kind: "write",
  action: WRITE,
  summary: "Issue the year-end 50 Tawi certificate for every employee with income in a finished tax year. People who already have a valid certificate, lack data or have only unpaid runs are skipped. Certificates are issued one person at a time, not all or nothing: if it stops midway the ones already issued stay, and proposing it again continues with the rest. At most 200 certificates per confirmation; propose again for the rest.",
  label: "ออกหนังสือรับรองสิ้นปี (50 ทวิ) ให้ทุกคน",
  tool: { name: "hr_tax_certs_create_bulk", skill: "hr_payroll", risk: "DESTRUCTIVE", hint: "Tell the user how many were issued and who was skipped; read hr_tax_certs_list afterwards." },
  test: STATUTORY_TEST,
  input: z.object({ taxYear: TAX_YEAR }).strict(),
  hr: {
    channel: "tool",
    tier: 3,
    ...STATUTORY_WRITER,
    expect: ["count", "incomeSatang", "taxSatang", "digest"],
    target: async (c) => ({ ok: true, label: `ปีภาษี ${yearTh(Number(c.input.taxYear))}`, covers: ["taxYear"] }),
    basis: async (c) => {
      const q = await quoteAll(c);
      const sum = (f: (x: BulkQuote["issue"][number]) => number) => q.issue.reduce((a, x) => a + f(x), 0);
      return { count: q.issue.length, later: q.later, incomeSatang: sum((x) => x.incomeSatang), taxSatang: sum((x) => x.taxSatang), skipped: q.skip.length, digest: q.digest };
    },
    card: async (_raw, c) => {
      const q = await quoteAll(c);
      const sum = (f: (x: BulkQuote["issue"][number]) => number) => q.issue.reduce((a, x) => a + f(x), 0);
      const unpaid = q.issue.filter((x) => x.notPaid);
      return [
        note(`จะออก ${q.issue.length} ใบ${q.later ? ` จากทั้งหมด ${q.issue.length + q.later} คน (ครั้งละไม่เกิน ${BULK_MAX} ใบ — ต้องเสนออีกครั้งเพื่อออกอีก ${q.later} คน)` : ""}: ${groupedTh(q.issue.map((x) => ({ name: x.name, cause: "พนักงาน" })), 300)}`),
        note(`เงินได้รวม ${bahtTh(sum((x) => x.incomeSatang))} · ภาษีที่หักรวม ${bahtTh(sum((x) => x.taxSatang))}`),
        note(`ข้าม ${q.skip.length} คน${q.skip.length ? `: ${skipTh(q.skip)}` : ""}`),
        ...(unpaid.length ? [note(`คำเตือน: ${unpaid.length} คนยังมีรอบที่อนุมัติแล้วแต่ไม่จ่าย รอบนั้นไม่อยู่ในใบ`)] : []),
        note("ออกทีละคน ไม่ใช่ทั้งหมดหรือไม่มีเลย: ถ้าหยุดกลางทาง ใบที่ออกไปแล้วยังใช้ได้ และเสนอซ้ำเพื่อออกคนที่เหลือได้"),
        note("ทุกใบมีเลขประจำตัวประชาชนและที่อยู่ของพนักงาน · ออกแล้วกินเลขที่ ยกเลิกได้ทีละใบเฉพาะเจ้าของร้าน"),
      ];
    },
    doneTh: (d) => {
      const r = d as ReturnType<typeof serializeBulk>;
      const by = new Map<string, number>();
      for (const s of r.skipped) by.set(s.cause, (by.get(s.cause) ?? 0) + 1);
      const skipped = r.skipped.length ? ` · ข้าม ${r.skipped.length} คน (${[...by].map(([k, n]) => `${SKIP_TH[k] ?? k} ${n}`).join(", ")})` : "";
      const left = r.notIssued.length;
      if (r.stopped) return `ทำได้บางส่วน — ออกไปแล้ว ${r.issued.length} ใบ${skipped} แล้วหยุดกลางทาง: ${r.stopped.message}${left ? ` · ยังไม่ได้ออก ${left} คน` : ""} · เสนอใหม่เพื่อออกคนที่เหลือ`;
      return `ออกหนังสือรับรองแล้ว ${r.issued.length} ใบ${skipped}${left ? ` · ยังเหลืออีก ${left} คน (ครั้งละไม่เกิน ${BULK_MAX} ใบ) — เสนอรายการเดิมอีกครั้งเพื่อออกต่อ` : ""}`;
    },
  },
  async handler({ actor, input }) {
    const r = await (await tax()).issueTaxCertificatesBulk(ctxOf(actor), await hrOpViewer(actor), input, { expectDigest: seenDigest(actor), max: BULK_MAX });
    assertDone(r);
    // ไม่ได้ออกสักใบ = ไม่สำเร็จ (ข้อเสนอเป็น FAILED) — ไม่ขึ้นว่าเรียบร้อย
    if (!r.issued.length) refuse(r.stopped?.code ?? "NOTHING_TO_ISSUE", r.stopped?.reason ?? "ไม่มีพนักงานที่ออกใบให้ได้ในปีนี้");
    return serializeBulk(r);
  },
});

type TaxRow = { id: string; employeeId: string; docNo: string; taxYear: number; kind: string; issuedAt: Date; voidedAt: Date | null };
const taxRow = (c: HrTargetCtx): Promise<TaxRow | null> => tenantDb(c.ctx).hrTaxCertificate.findFirst({ where: { id: c.params.certId ?? "" }, select: { id: true, employeeId: true, docNo: true, taxYear: true, kind: true, issuedAt: true, voidedAt: true } });
const voidTax = defineHrOp({
  id: "taxCerts.void",
  method: "POST",
  path: "/payroll/tax-certs/{certId}/void",
  kind: "write",
  action: WRITE,
  summary: "Void one 50 Tawi certificate (owner only). It cannot be undone, the number is not reused, and the PDF can no longer be downloaded. A new certificate can be issued afterwards.",
  label: "ยกเลิกหนังสือรับรองการหักภาษี (50 ทวิ)",
  tool: { name: "hr_tax_certs_void", skill: "hr_payroll", risk: "DESTRUCTIVE", hint: "Get certId from hr_tax_certs_list. Ask the user for the reason." },
  test: STATUTORY_TEST,
  input: z.object({ voidReason: VOID_REASON }).strict(),
  hr: {
    channel: "tool",
    tier: 3,
    ...VOID_CARD,
    ...OWNER_WRITER,
    params: { certId: { description: "certId from hr_tax_certs_list." } },
    expect: ["digest"],
    target: async (c) => {
      const r = await taxRow(c);
      return r ? { ok: true, label: `เลขที่ ${r.docNo} ${(await employeeName(c, r.employeeId)) ?? ""}` } : { ok: false };
    },
    basis: async (c) => {
      const r = await taxRow(c);
      if (r?.voidedAt) refuse("VOIDED", FILING_TEXT.voided);
      return { digest: fingerprint(r) };
    },
    card: async (raw, c) => {
      const r = await taxRow(c);
      return [
        ...(r ? [note(`ปีภาษี ${yearTh(r.taxYear)} · แบบ${KIND_TH[r.kind as "ANNUAL"] ?? r.kind} · ออกเมื่อ ${dayTh(r.issuedAt)}`)] : []),
        line("voidReason", TH.filing.voidReason, typed(raw.voidReason)),
        note(`ยกเลิกแล้วกู้คืนไม่ได้ · ${NUMBER_KEPT} · ถ้าส่งใบให้พนักงานไปแล้วต้องแจ้งเขาเอง`),
      ];
    },
  },
  async handler({ actor, params, input }) {
    assertSeen(actor, fingerprint(await taxRow({ actor, ctx: ctxOf(actor), params, input })));
    const r = await (await tax()).voidTaxCertificate(ctxOf(actor), await hrOpViewer(actor), { certId: params.certId ?? "", reason: input.voidReason });
    assertDone(r);
    return { ok: true };
  },
});

/** ตัวอ่านรายใบ (มติผู้คุม): รหัสใบที่ต้องใช้ตอนยกเลิก/ดาวน์โหลด — ไม่มียอด ชื่อ เลขที่ใบ หรือเลขประจำตัว */
const LIST_CAP = 500;
const listTax = defineHrOp({
  id: "taxCerts.list",
  method: "GET",
  path: "/payroll/tax-certs",
  kind: "read",
  rate: "report",
  action: "hr.payrun.read",
  summary: "50 Tawi certificates of one tax year, one row each: certId, employeeId, kind (ANNUAL, LEAVER), status (VALID, VOIDED), outdated = the pay figures changed after it was issued, issued and voided dates. No amounts, names or id numbers. truncated: true means there are more rows than returned; send employeeId or status. Audited.",
  label: "หนังสือรับรองการหักภาษี (50 ทวิ) รายใบ",
  tool: { name: "hr_tax_certs_list", skill: "hr_payroll" },
  test: STATUTORY_TEST,
  input: z
    .object({
      taxYear: z.coerce.number().int().min(2000).max(2400).describe("Tax year (Gregorian), e.g. 2026."),
      employeeId: ID.optional().describe("Only this employee."),
      status: z.enum(["VALID", "VOIDED"]).optional().describe("Only this status. Default all."),
      limit: z.coerce.number().int().min(1).max(LIST_CAP).optional().describe("Default 100, max 500."),
    })
    .strict(),
  hr: STATUTORY_WRITER,
  async handler({ actor, input }) {
    const ctx = ctxOf(actor);
    const r = await (await tax()).listTaxCertificates(ctx, await hrOpViewer(actor), { taxYear: input.taxYear });
    assertDone(r);
    const all = r.items.filter((x) => (!input.employeeId || x.employeeId === input.employeeId) && (!input.status || x.voided === (input.status === "VOIDED")));
    const page = all.slice(0, input.limit ?? 100);
    const at = new Map((await tenantDb(ctx).hrTaxCertificate.findMany({ where: { id: { in: page.filter((x) => x.voided).map((x) => x.id) } }, select: { id: true, voidedAt: true } })).map((x) => [x.id, x.voidedAt]));
    await auditPayRead(actor, "hr.api.tax_certs.read", "HrTaxCertificate", input.employeeId ?? "list", { taxYear: input.taxYear, count: page.length });
    const more = all.length > page.length || r.items.length >= LIST_CAP;
    return withExtra(page.map((x) => serializeTaxCertRow(x, at.get(x.id) ?? null)), { total: all.length, ...(more ? { truncated: true } : {}) });
  },
});

// ═════════════ หนังสือรับรองเงินเดือน ═════════════
const PURPOSE_TH: Record<string, string> = { GENERAL: TH.cert.pGENERAL, BANK: TH.cert.pBANK, VISA: TH.cert.pVISA, RENTAL: TH.cert.pRENTAL, OTHER: TH.cert.pOTHER };
type SalaryRow = { id: string; employeeId: string; status: string; purpose: string; docNo: string | null; requestedAt: Date | null; issuedAt: Date | null; voidedAt: Date | null };
const salaryRow = (c: HrTargetCtx, id: string): Promise<SalaryRow | null> => tenantDb(c.ctx).hrSalaryCertificate.findFirst({ where: { id }, select: { id: true, employeeId: true, status: true, purpose: true, docNo: true, requestedAt: true, issuedAt: true, voidedAt: true } });
/** ผู้ผ่านด่านที่ไม่ใช่เจ้าของร้าน ตัดสินคำขอ/ออกใบของตัวเองไม่ได้ (กติกาในบริการ — ปฏิเสธก่อนจองข้อเสนอด้วย) */
async function assertNotOwn(c: HrTargetCtx, employeeId: string): Promise<void> {
  const v = await hrOpViewer(c.actor);
  if (v.role === "OWNER") return;
  const e = await tenantDb(c.ctx).hrEmployee.findFirst({ where: { id: employeeId }, select: { linkedUserId: true } });
  if (e?.linkedUserId && e.linkedUserId === v.userId) refuse("OWN", SLIP_TEXT.own);
}
type SalaryIn = { requestId?: string; employeeId?: string; purpose?: (typeof SLIP_PURPOSES)[number] };
async function quoteSalary(c: HrTargetCtx) {
  const q = await (await slip()).quoteSalaryCertificate(c.ctx, await hrOpViewer(c.actor), c.input as SalaryIn);
  assertDone(q);
  return q;
}
const issueSalary = defineHrOp({
  id: "salaryCerts.create",
  method: "POST",
  path: "/payroll/salary-certs",
  kind: "write",
  action: WRITE,
  summary: "Issue a salary certificate that states an employee's monthly salary, from the latest issued payslip. Send requestId to approve the employee's request, or employeeId with purpose to issue one directly (a waiting request with the same purpose is closed by it). If a valid certificate for the same purpose and payroll run exists, that one is returned and no new number is used.",
  label: "ออกหนังสือรับรองเงินเดือน",
  tool: { name: "hr_salary_certs_create", skill: "hr_payroll", risk: "DESTRUCTIVE", hint: "Get requestId from hr_salary_certs_list with status REQUESTED." },
  test: STATUTORY_TEST,
  input: z
    .object({
      requestId: ID.optional().describe("Id of a waiting request. Send alone."),
      employeeId: ID.optional().describe("To issue without a request. Send with purpose."),
      purpose: z.enum(SLIP_PURPOSES).optional().describe("Printed on the certificate."),
    })
    .strict()
    .refine((v) => (v.requestId ? !v.employeeId && !v.purpose : !!v.employeeId && !!v.purpose), { message: "ส่ง requestId อย่างเดียว หรือ employeeId คู่กับ purpose" }),
  hr: {
    channel: "tool",
    tier: 3,
    ...STATUTORY_WRITER,
    expect: ["amountSatang", "digest"],
    target: async (c) => {
      const i = c.input as SalaryIn;
      const employeeId = i.requestId ? (await salaryRow(c, i.requestId))?.employeeId : i.employeeId;
      const name = employeeId ? await employeeName(c, employeeId) : null;
      if (!employeeId || name === null) return { ok: false };
      await assertNotOwn(c, employeeId);
      return { ok: true, label: name, covers: ["employeeId"] };
    },
    basis: async (c) => {
      const q = await quoteSalary(c);
      return { amountSatang: q.amountSatang, periodKey: q.periodKey, digest: q.digest };
    },
    card: async (raw, c) => {
      const q = await quoteSalary(c);
      const out: HrCardLine[] = [
        line(raw.requestId ? ["requestId", "purpose"] : "purpose", TH.cert.purpose, PURPOSE_TH[q.purpose]),
        note(`เงินเดือนที่จะรับรอง ${bahtTh(q.amountSatang)} ต่อเดือน จากสลิปงวด ${periodTh(q.periodKey)}`),
        note(raw.requestId ? `อนุมัติคำขอของพนักงาน (รหัส ${String(raw.requestId).slice(-6)})` : q.closesRequest ? "ออกใหม่โดยตรง และปิดคำขอวัตถุประสงค์เดียวกันที่พนักงานยื่นรอไว้" : "ออกใหม่โดยตรง ไม่มีคำขอ"),
        ...(q.existingDocNo ? [note(`มีใบเดิมที่ใช้ได้อยู่แล้ว เลขที่ ${q.existingDocNo} — ระบบจะใช้ใบนั้น ไม่ออกเลขใหม่`)] : []),
        note("เอกสารเปิดเผยเงินเดือนของพนักงานให้ผู้ที่ได้รับเอกสาร · พนักงานดาวน์โหลดใบของตัวเองได้ทันที"),
        note(SLIP_TEXT.certNote),
      ];
      return out;
    },
    doneTh: (d) => `หนังสือรับรองเงินเดือนพร้อมแล้ว เลขที่ ${(d as { docNo: string }).docNo}`,
  },
  async handler({ actor, input }) {
    const r = await (await slip()).issueSalaryCertificate(ctxOf(actor), await hrOpViewer(actor), input, { expectDigest: seenDigest(actor) });
    assertDone(r);
    return { certId: r.certId, docNo: r.docNo };
  },
});

const rejectSalary = defineHrOp({
  id: "salaryCerts.reject",
  method: "POST",
  path: "/payroll/salary-certs/{certId}/reject",
  kind: "write",
  action: WRITE,
  summary: "Reject an employee's waiting request for a salary certificate. The screen records no reason, so none is accepted here. The employee can ask again.",
  label: "ไม่อนุมัติคำขอหนังสือรับรองเงินเดือน",
  tool: { name: "hr_salary_certs_reject", skill: "hr_payroll" },
  test: STATUTORY_TEST,
  input: z.object({}).strict(),
  hr: {
    channel: "tool",
    tier: 3,
    risk: { level: "NORMAL", reason: "ไม่ออกเอกสาร ไม่แตะเงิน และพนักงานยื่นคำขอใหม่ได้ทันที" },
    ...STATUTORY_WRITER,
    params: { certId: { description: "Id of a REQUESTED row from hr_salary_certs_list." } },
    expect: ["digest"],
    target: async (c) => {
      const r = await salaryRow(c, c.params.certId ?? "");
      const name = r ? await employeeName(c, r.employeeId) : null;
      if (!r || name === null) return { ok: false };
      await assertNotOwn(c, r.employeeId);
      return { ok: true, label: name };
    },
    basis: async (c) => {
      const r = await salaryRow(c, c.params.certId ?? "");
      if (r && r.status !== "REQUESTED") refuse("NOT_DECIDABLE", SLIP_TEXT.notDecidable);
      return { digest: fingerprint(r) };
    },
    card: async (_raw, c) => {
      const r = await salaryRow(c, c.params.certId ?? "");
      return r ? [note(`${TH.cert.purpose}: ${PURPOSE_TH[r.purpose] ?? r.purpose}`), note(`ขอเมื่อ ${r.requestedAt ? dayTh(r.requestedAt) : "ไม่ทราบ"}`)] : [];
    },
    doneTh: TH.cert.ok_rejected,
  },
  async handler({ actor, params, input }) {
    assertSeen(actor, fingerprint(await salaryRow({ actor, ctx: ctxOf(actor), params, input }, params.certId ?? "")));
    const r = await (await slip()).rejectSalaryCertRequest(ctxOf(actor), await hrOpViewer(actor), { requestId: params.certId ?? "" });
    assertDone(r);
    return { ok: true };
  },
});

const voidSalary = defineHrOp({
  id: "salaryCerts.void",
  method: "POST",
  path: "/payroll/salary-certs/{certId}/void",
  kind: "write",
  action: WRITE,
  summary: "Void an issued salary certificate (owner only). It cannot be undone, the number is not reused, and neither the shop nor the employee can download it any more.",
  label: "ยกเลิกหนังสือรับรองเงินเดือน",
  tool: { name: "hr_salary_certs_void", skill: "hr_payroll", risk: "DESTRUCTIVE", hint: "Get certId from hr_salary_certs_list with status ISSUED. Ask the user for the reason." },
  test: STATUTORY_TEST,
  input: z.object({ voidReason: VOID_REASON }).strict(),
  hr: {
    channel: "tool",
    tier: 3,
    ...VOID_CARD,
    ...OWNER_WRITER,
    params: { certId: { description: "Id of an ISSUED row from hr_salary_certs_list." } },
    expect: ["digest"],
    target: async (c) => {
      const r = await salaryRow(c, c.params.certId ?? "");
      return r && r.status === "ISSUED" ? { ok: true, label: `เลขที่ ${r.docNo ?? ""} ${(await employeeName(c, r.employeeId)) ?? ""}` } : { ok: false };
    },
    basis: async (c) => {
      const r = await salaryRow(c, c.params.certId ?? "");
      if (r?.voidedAt) refuse("VOIDED", SLIP_TEXT.voided);
      return { digest: fingerprint(r) };
    },
    card: async (raw, c) => {
      const r = await salaryRow(c, c.params.certId ?? "");
      return [
        ...(r ? [note(`${TH.cert.purpose}: ${PURPOSE_TH[r.purpose] ?? r.purpose} · ออกเมื่อ ${r.issuedAt ? dayTh(r.issuedAt) : "ไม่ทราบ"}`)] : []),
        line("voidReason", TH.cert.voidReason, typed(raw.voidReason)),
        note(`ยกเลิกแล้วกู้คืนไม่ได้ · ${NUMBER_KEPT} · ผู้ที่ได้รับเอกสารไปแล้วยังถือสำเนาอยู่`),
      ];
    },
  },
  async handler({ actor, params, input }) {
    assertSeen(actor, fingerprint(await salaryRow({ actor, ctx: ctxOf(actor), params, input }, params.certId ?? "")));
    const r = await (await slip()).voidSalaryCertificate(ctxOf(actor), await hrOpViewer(actor), { certId: params.certId ?? "", reason: input.voidReason });
    assertDone(r);
    return { ok: true };
  },
});

export const CERT_WRITE_OPS: HrApiOp[] = [listTax, issueTax, issueTaxBulk, voidTax, issueSalary, rejectSalary, voidSalary];
