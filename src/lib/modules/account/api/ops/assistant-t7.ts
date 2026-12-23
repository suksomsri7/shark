// assistant-t7.ts — op ของเฟส T7 (เลน 1): รั้วของเลขา (T7.6) · ความรู้กฎหมาย (T7.7) · ตรวจสมุด (T7.3) · ปิดเดือน (T7.4)
//   รูปแบบเดียวกับไฟล์ op อื่น: สคีมา zod · สิทธิ์ตาม action · `tool` = เครื่องมือเลขา (ลงทะเบียนใน src/lib/ai/skills.ts)
import { z } from "zod";
import { defineOp, type ApiOp } from "../op";
import { ApiError } from "../respond";
import { assistantLimitsView, saveAssistantLimits } from "../../assistant-limits";
import { LEGAL_TABLES, lookupLegal, searchLegalWarnings, type LegalTable } from "../../legal-lookup";
import { LEGAL_WARNING_CODES } from "@/lib/core/settings/legal/warnings";
import { AUDIT_CHECKS, AUDIT_SEVERITIES, dismissFinding, findAuditFinding, reopenFinding, runAudit, type AuditSeverity } from "../../audit-checks";
import { actorAuditId, actorAuditType, actorVia } from "../actor";
import { monthCloseStatus, monthClosePack } from "../../month-close";

// ═══════════════ T7.6 วงเงินของเลขาต่อบทบาทบัญชี ═══════════════

const assistantLimitsGet = defineOp({
  id: "settings.assistant-limits",
  method: "GET",
  path: "/settings/assistant-limits",
  kind: "read",
  action: "account.settings.manage",
  summary:
    "Per-role amount limit for postings the AI assistant proposes on behalf of someone in that accounting role (and that someone in that role may confirm for the assistant). A role without a shop value uses each member's own approval cap; no cap means no limit. An internal control of the shop, not a legal rule.",
  label: "วงเงินของเลขาต่อบทบาท",
  tool: { name: "account_assistant_limits", skill: "account_settings", hint: "Use when asked how much the assistant may post for a role, or why a proposal was refused for its amount." },
  input: z.object({}).strict(),
  test: "T7B-R1",
  async handler({ actor }) {
    return assistantLimitsView({ tenantId: actor.tenantId, systemId: actor.systemId });
  },
});

const assistantLimitsUpdate = defineOp({
  id: "settings.assistant-limits.update",
  method: "PUT",
  path: "/settings/assistant-limits",
  kind: "write",
  action: "account.settings.manage",
  summary:
    "Set or clear the assistant's per-role amount limit. `limits` maps an accounting role key (OWNER, MANAGER or a shop role key) to an amount in satang, null for no limit, or \"default\" to fall back to each member's approval cap.",
  label: "ตั้งวงเงินของเลขาต่อบทบาท",
  tool: { name: "account_set_assistant_limits", skill: "account_settings", hint: "Shop-level setting: proposed with a two-step confirmation." },
  input: z
    .object({
      limits: z
        .record(z.string().min(1).max(40), z.union([z.number().int().min(0).max(1e13), z.null(), z.literal("default")]))
        .refine((r) => Object.keys(r).length > 0 && Object.keys(r).length <= 30, "ต้องระบุอย่างน้อย 1 บทบาท (ไม่เกิน 30)")
        .describe("Role key → satang (integer ≥ 0), null = no limit, \"default\" = use each member's approval cap."),
      reason: z.string().max(200).optional().describe("Why the limit changes (kept in the audit log)."),
    })
    .strict(),
  test: "T7B-R2",
  async handler({ actor, input }) {
    const ctx = { tenantId: actor.tenantId, systemId: actor.systemId };
    const res = await saveAssistantLimits(ctx, input.limits as Record<string, number | null | "default">);
    if (!res.ok) throw new ApiError(422, "validation", res.reason, "Unknown accounting role or invalid amount.");
    return assistantLimitsView(ctx);
  },
});

// ═══════════════ T7.7 ความรู้กฎหมายของเลขา (แหล่งเดียว: ตารางค่ากฎหมาย + ทะเบียนคำเตือน) ═══════════════

const legalLookup = defineOp({
  id: "legal.lookup",
  method: "GET",
  path: "/legal/lookup",
  kind: "read",
  action: "account.tax.view",
  summary:
    "Thai tax and accounting legal values of this book at a date, from the system's legal value table and warning registry only: rows in effect (value, effective dates, the shop's own setting or the system default, public citation) and related registry warnings, each with `certainty` (VERIFIED, SYSTEM_DEFAULT, SHOP_SETTING) and a ready Thai `statementTh`. Pick `table` or pass the question in `q`; no match returns covered=false with the Thai 'not covered' sentence. Without both, lists the tables.",
  label: "ค้นค่ากฎหมายภาษี/บัญชี",
  tool: {
    name: "account_legal_lookup",
    hint: "Call this for EVERY legal number, rate, threshold, deadline or legal statement about Thai tax or accounting; never answer one from memory. Say statementTh as given: SYSTEM_DEFAULT rows are system defaults to check with the shop's accountant, SHOP_SETTING rows are the shop's own setting. covered=false: say the system has no reference for it. Never say something is legal or illegal; this is not legal advice.",
  },
  input: z
    .object({
      table: z.enum(LEGAL_TABLES).optional().describe("Which table: vat, wht, deadline, book, compliance, input_vat_late_claim, receipt_duty, wht_minimum, wht_form, etax_ts."),
      q: z.string().max(200).optional().describe("The user's question in Thai or English, used to pick tables when `table` is not given."),
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Thai calendar day the value must be in effect. Default today."),
      incomeType: z.string().max(20).optional().describe("WHT tables only: income type code, for example M40_8."),
    })
    .strict(),
  test: "T7B-R3",
  async handler({ actor, input }) {
    return lookupLegal({ tenantId: actor.tenantId, systemId: actor.systemId }, { table: input.table as LegalTable | undefined, q: input.q, date: input.date, incomeType: input.incomeType });
  },
});

const legalWarnings = defineOp({
  id: "legal.warnings",
  method: "GET",
  path: "/legal/warnings",
  kind: "read",
  action: "account.tax.view",
  summary:
    "The system's legal warning registry: every warning code with its Thai title, a ready Thai statement worded by certainty (VERIFIED with citation, SYSTEM_DEFAULT as a system default to check with the accountant), the public citation and whether acting on it needs a human acknowledgement. Filter by `code` or text `q`; paged.",
  label: "ทะเบียนคำเตือนกฎหมาย",
  tool: { name: "account_legal_warnings", hint: "Use to explain a warning code shown on a document or proposal card. Acknowledging a warning is only ever done by a person on the confirmation card." },
  input: z
    .object({
      code: z.enum(LEGAL_WARNING_CODES).optional().describe("One registry code."),
      q: z.string().max(100).optional().describe("Search text in code, title or statement."),
      page: z.coerce.number().int().min(1).optional().describe("Page, 40 per page. Default 1."),
    })
    .strict(),
  test: "T7B-R4",
  async handler({ input }) {
    return searchLegalWarnings({ code: input.code, q: input.q, page: input.page });
  },
});

// ═══════════════ T7.3 ตรวจสมุด ═══════════════

const CHECK_IDS = AUDIT_CHECKS.map((c) => c.id) as [string, ...string[]];
const auditFilter = {
  check: z.enum(CHECK_IDS).optional().describe(`Only this check. One of: ${CHECK_IDS.join(", ")}.`),
  severity: z.enum(AUDIT_SEVERITIES as [AuditSeverity, ...AuditSeverity[]]).optional().describe("Minimum severity: HIGH, MEDIUM or LOW (default LOW = everything)."),
};

const auditRun = defineOp({
  id: "audit.run",
  method: "GET",
  path: "/audit/run",
  kind: "read",
  action: "account.report.view",
  rate: "report",
  summary:
    "Audit the books now: every deterministic check of the accounting audit engine (tax invoice missing buyer items, output VAT parked across months, payments withheld without a 50 bis certificate, POS bills not posted, document number gaps, expenses without attachments, entries in filed months, unreconciled bank lines, unapproved or flagged manual journals, late manual entries, input VAT near or past its claim window, WHT certificates owed by customers, VAT registration threshold, old deposits, add-back expenses, deferred revenue not recognised, goods issues without approver, bad debts without evidence, failed e-Tax sends, negative stock or cash, suspense balance). Returns one row per check (status, count, severity, law) and the totals; findings closed by a person with a reason are left out.",
  label: "ตรวจสมุดบัญชี",
  tool: { name: "account_audit_run", skill: "account_close", hint: "Use when asked to check or audit the books, before closing a month or before a filing deadline. Read the findings with account_audit_findings." },
  input: z.object(auditFilter).strict(),
  test: "T7B-R5",
  async handler({ actor, input }) {
    const r = await runAudit({ tenantId: actor.tenantId, systemId: actor.systemId }, { checkIds: input.check ? [input.check] : undefined, minSeverity: input.severity as AuditSeverity | undefined });
    return { asOf: r.asOf, totals: r.totals, checks: r.checks };
  },
});

const auditFindings = defineOp({
  id: "audit.findings",
  method: "GET",
  path: "/audit/findings",
  kind: "read",
  action: "account.report.view",
  rate: "report",
  summary:
    "Findings of the audit engine, most severe first: check id, finding key, severity, Thai title and detail, the document/entry/payment it points at, the amount, the law (Thai) and the suggested fix as an assistant tool call (never applied automatically). Paged, 50 per page.",
  label: "ข้อค้นพบจากการตรวจสมุด",
  tool: { name: "account_audit_findings", skill: "account_close", hint: "Lists findings of the last audit run. An empty list may only mean no audit ran yet: call account_audit_run first, then read again. To fix one (also when the person says fix it, e.g. a journal entry still waiting for approval), call account_audit_propose_fix with its check and key; the person confirms." },
  input: z.object({ ...auditFilter, includeDismissed: z.coerce.boolean().optional().describe("Also list findings a person closed (with their reason)."), page: z.coerce.number().int().min(1).optional() }).strict(),
  test: "T7B-R6",
  async handler({ actor, input }) {
    const r = await runAudit({ tenantId: actor.tenantId, systemId: actor.systemId }, { checkIds: input.check ? [input.check] : undefined, minSeverity: input.severity as AuditSeverity | undefined, includeDismissed: input.includeDismissed === true });
    const page = input.page ?? 1;
    const size = 50;
    return { asOf: r.asOf, totals: r.totals, page, pageCount: Math.max(1, Math.ceil(r.findings.length / size)), findings: r.findings.slice((page - 1) * size, page * size) };
  },
});

const auditDismiss = defineOp({
  id: "audit.dismiss",
  method: "POST",
  path: "/audit/dismiss",
  kind: "write",
  action: "account.journal.adjust",
  summary: "Close one audit finding with a reason (kept and audited; the next run does not show it again until reopened).",
  label: "ปิดข้อค้นพบพร้อมเหตุผล",
  tool: { name: "account_audit_dismiss", skill: "account_close", hint: "Only when the person says a finding is fine and gives the reason. Proposed for confirmation." },
  input: z.object({ check: z.enum(CHECK_IDS), key: z.string().min(1).max(120).describe("Finding key from account_audit_findings."), reason: z.string().min(3).max(300).describe("Why it is not a problem.") }).strict(),
  test: "T7B-R7",
  async handler({ actor, input }) {
    const r = await dismissFinding({ tenantId: actor.tenantId, systemId: actor.systemId }, { checkId: input.check, key: input.key, reason: input.reason }, { actorType: actorAuditType(actor) === "API_KEY" ? "API_KEY" : "USER", actorId: actorAuditId(actor), via: actorVia(actor, { proposal: "assistant" }) });
    if (!r.ok) throw new ApiError(409, "state_conflict", r.reason, "The finding is not in the latest audit run or the reason is too short.");
    return { dismissed: true, check: input.check, key: input.key };
  },
});

const auditReopen = defineOp({
  id: "audit.reopen",
  method: "POST",
  path: "/audit/reopen",
  kind: "write",
  action: "account.journal.adjust",
  summary: "Reopen a closed audit finding so the next run shows it again (the closing row and its reason stay in the history).",
  label: "เปิดข้อค้นพบที่ปิดไว้",
  tool: { name: "account_audit_reopen", skill: "account_close", hint: "Proposed for confirmation." },
  input: z.object({ check: z.enum(CHECK_IDS), key: z.string().min(1).max(120) }).strict(),
  test: "T7B-R8",
  async handler({ actor, input }) {
    const r = await reopenFinding({ tenantId: actor.tenantId, systemId: actor.systemId }, { checkId: input.check, key: input.key }, { actorType: actorAuditType(actor) === "API_KEY" ? "API_KEY" : "USER", actorId: actorAuditId(actor) });
    if (!r.ok) throw new ApiError(409, "state_conflict", r.reason, "The finding is not closed.");
    return { reopened: true, check: input.check, key: input.key };
  },
});

const auditFix = defineOp({
  id: "audit.propose-fix",
  method: "GET",
  path: "/audit/fix",
  kind: "read",
  action: "account.report.view",
  summary:
    "The suggested fix of one audit finding as an assistant tool call (`proposals[0] = { tool, args, title }`), re-checked against the books now. Through the assistant this becomes a proposal the person confirms; over REST it is returned for your own system to call. A finding without a safe automatic fix returns an empty list and the Thai reason.",
  label: "ให้เลขาแก้ข้อค้นพบ",
  tool: { name: "account_audit_propose_fix", skill: "account_close", batch: true, hint: "Creates the fix as a proposal card for the person to confirm. Never claim it is fixed before the confirmation succeeds." },
  input: z.object({ check: z.enum(CHECK_IDS), key: z.string().min(1).max(120) }).strict(),
  test: "T7B-R9",
  async handler({ actor, input }) {
    const f = await findAuditFinding({ tenantId: actor.tenantId, systemId: actor.systemId }, input.check, input.key);
    if (!f) return { batchTitle: "แก้ข้อค้นพบ", proposals: [], noteTh: "ไม่พบข้อค้นพบนี้แล้ว (อาจแก้ไปแล้ว)" };
    if (!f.fix) return { batchTitle: `แก้: ${f.titleTh}`, proposals: [], noteTh: "ข้อนี้ไม่มีการแก้อัตโนมัติที่ปลอดภัย — เปิดเอกสารแล้วแก้บนหน้าจอ" };
    return { batchTitle: `แก้: ${f.titleTh}`, proposals: [{ tool: f.fix.tool, args: f.fix.args, title: f.fix.labelTh }], finding: { check: f.checkId, key: f.key, titleTh: f.titleTh } };
  },
});

// ═══════════════ T7.4 ปิดเดือน ═══════════════

const YM_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const periodParam = (params: Record<string, string>) => {
  const p = params.period ?? "";
  if (!YM_RE.test(p)) throw new ApiError(422, "validation", "งวดต้องเป็นรูปแบบ YYYY-MM", "period must be YYYY-MM.");
  return p;
};

const monthCloseGet = defineOp({
  id: "month-close.status",
  method: "GET",
  path: "/month-close/{period}",
  kind: "read",
  action: "account.period.close",
  rate: "report",
  summary:
    "Month-close checklist of one period, in order: bank reconciliation per account, high-severity audit findings, depreciation, deferred revenue recognition, recurring documents, unposted POS bills, adjusting entries (suspense, flagged, unapproved manual journals), PP30 draft numbers, PND/50 bis certificates, period lock. Each step has state (DONE, NEEDS_ACTION, BLOCKED, NOT_APPLICABLE) with the Thai reason, the numbers and the assistant tool calls that would do it. Nothing is filed with any authority; the PP30/PND numbers are a draft for the shop's accountant.",
  label: "สถานะปิดเดือน",
  tool: { name: "account_month_close_status", skill: "account_close", hint: "Use only when asked what is left to close a month. When asked to prepare or do the month close, call account_month_close_prepare instead (it makes the proposal cards). Do not ask first. Say that tax figures are a draft for the accountant and that the system files nothing." },
  input: z.object({}).strict(),
  test: "T7B-R10",
  async handler({ actor, params }) {
    return monthCloseStatus({ tenantId: actor.tenantId, systemId: actor.systemId }, periodParam(params));
  },
});

const monthClosePrepare = defineOp({
  id: "month-close.prepare",
  method: "GET",
  path: "/month-close/{period}/pack",
  kind: "read",
  action: "account.period.close",
  rate: "report",
  summary:
    "The month-close pack of one period: every step's tool call in checklist order with closing the period last (`proposals[] = { tool, args, title }`). Through the assistant this becomes one batch of proposals the owner or accountant confirms item by item or all at once (closing the period always needs the two-step confirmation). Over REST it is returned for review only. Calling it again for an unchanged book returns the same pack.",
  label: "เตรียมชุดปิดเดือน",
  tool: { name: "account_month_close_prepare", skill: "account_close", batch: true, hint: "Creates the whole month-close pack as one batch of proposals. Never say the month is closed or anything is filed; the person confirms." },
  input: z.object({}).strict(),
  test: "T7B-R11",
  async handler({ actor, params }) {
    const mc = await monthCloseStatus({ tenantId: actor.tenantId, systemId: actor.systemId }, periodParam(params));
    return { ...monthClosePack(mc), summary: mc.summary, steps: mc.steps.map((s) => ({ key: s.key, state: s.state, titleTh: s.titleTh, whyTh: s.whyTh })) };
  },
});

export const ASSISTANT_T7_OPS: ApiOp[] = [assistantLimitsGet, assistantLimitsUpdate, legalLookup, legalWarnings, auditRun, auditFindings, auditDismiss, auditReopen, auditFix, monthCloseGet, monthClosePrepare];
