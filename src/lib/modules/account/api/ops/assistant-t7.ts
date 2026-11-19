// assistant-t7.ts — op ของเฟส T7 (เลน 1): รั้วของเลขา (T7.6) · ความรู้กฎหมาย (T7.7) · ตรวจสมุด (T7.3) · ปิดเดือน (T7.4)
//   รูปแบบเดียวกับไฟล์ op อื่น: สคีมา zod · สิทธิ์ตาม action · `tool` = เครื่องมือเลขา (ลงทะเบียนใน src/lib/ai/skills.ts)
import { z } from "zod";
import { defineOp, type ApiOp } from "../op";
import { ApiError } from "../respond";
import { assistantLimitsView, saveAssistantLimits } from "../../assistant-limits";
import { LEGAL_TABLES, lookupLegal, searchLegalWarnings, type LegalTable } from "../../legal-lookup";
import { LEGAL_WARNING_CODES } from "@/lib/core/settings/legal/warnings";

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

export const ASSISTANT_T7_OPS: ApiOp[] = [assistantLimitsGet, assistantLimitsUpdate, legalLookup, legalWarnings];
