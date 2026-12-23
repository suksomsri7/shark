// gen-hr-api-docs.mts — สร้าง `docs/api/HR-API.md` + `skills/shark-hr-api/references/endpoints.md` จากทะเบียน op ของระบบงานบุคคล
//                       (ใบ H4.8 · brief D4 · แบบ gen-pos-api-docs.mts)
//
// รัน:  pnpm exec tsx scripts/gen-hr-api-docs.mts          → เขียนไฟล์
//       pnpm exec tsx scripts/gen-hr-api-docs.mts --check  → exit 0 ถ้าไฟล์ตรง · 1 ถ้าเก่า
//
// 🔴 คู่มือเล่มนี้ "ห้ามเขียนมือ": ทุกบรรทัดของ endpoint มาจาก `HR_OPS` ตัวเดียวกับที่ REST dispatch จริง (qc-hr-h4.8 P3 เฝ้า)
// ไม่แตะ DB · ไม่ต่อเน็ต · ผลลัพธ์เท่ากันทุกครั้ง · ภาษาอังกฤษล้วน (ผู้อ่านคือผู้เชื่อมต่อ/agent) · ท้ายเล่มมี glossary ไทย↔อังกฤษ
// SKILL.md + recipes.md ของสกิลเขียนมือ — สคริปต์สร้างเฉพาะ endpoints.md

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { API_SCOPE_BUNDLES } from "@/lib/api-keys/scopes";
import type { JsonSchema, OpenApiOperation } from "@/lib/api/openapi";
import type { ApiOpKind } from "@/lib/api/op";
import { API_RATE_LIMITS } from "@/lib/api/require";
import { API_ERROR_CODES, type ApiErrorCode } from "@/lib/api/respond";
import { buildOpenApi, hrRestOps } from "@/lib/modules/hr/api/openapi";
import { HR_OPS, type HrApiOp } from "@/lib/modules/hr/api/registry";

const ROOT = resolve(fileURLToPath(import.meta.url), "..", "..");
const DOC_PATH = resolve(ROOT, "docs/api/HR-API.md");
const SKILL_ENDPOINTS_PATH = resolve(ROOT, "skills/shark-hr-api/references/endpoints.md");
const BASE_URL = "$LEKHA_URL/api/v1/hr";
const HOST_LINE = "`LEKHA_URL` is the web address of the Lekha site you sign in to (scheme and host, no trailing slash). The `servers` entry of the contract above shows it in full.";
const HR_BUNDLES = API_SCOPE_BUNDLES.filter((b) => b.id.startsWith("hr-"));

// ── ตารางรหัสข้อผิดพลาด (Record<ApiErrorCode, …> โดยตั้งใจ: แกนเพิ่มรหัสแล้วลืมอธิบาย = typecheck แดง) ─────────────
type CodeDoc = { status: number; meaning: string; action: string };
const NOT_HR = "Another Lekha module only. The HR API never returns this code.";
const ERROR_CODE_DOCS: Record<ApiErrorCode, CodeDoc> = {
  unauthorized: { status: 401, meaning: "No `Authorization: Bearer` header, or the key is unknown or revoked.", action: "Check the header; ask the shop owner whether the key was revoked." },
  key_expired: { status: 401, meaning: "The key was valid but its expiry date has passed.", action: "Ask the shop owner for a new key." },
  system_required: { status: 400, meaning: "The key is a shop-wide key (not bound to any system) and no `X-Shark-System` header was sent. Shop-wide keys cannot use the HR API at all.", action: "Use a key issued from the HR settings page; those are always bound." },
  system_mismatch: { status: 403, meaning: "`X-Shark-System` points at another system than the key is bound to, or at a system that is not an HR system of this shop.", action: "Drop the header." },
  scope_missing: { status: 403, meaning: "The key does not hold the scope this operation needs (some need two) - or a shop-wide key sent `X-Shark-System` (keys not bound to this HR system can do nothing).", action: "Read `hint` for the scope, then ask the owner for a key with a bundle that carries it." },
  invalid_json: { status: 400, meaning: "The request body is not parseable JSON.", action: "Send valid JSON and `Content-Type: application/json`." },
  validation: { status: 422, meaning: "The query or body did not match the schema (unknown fields are rejected on purpose, `pageSize` other than 10/20/50, bad dates, an id with spaces). `details[]` lists the fields.", action: "Fix the fields in `details[]`." },
  idempotency_required: { status: 400, meaning: "A write was sent without the `Idempotency-Key` header.", action: "Generate one key per logical attempt (a UUID) and send it." },
  idempotency_conflict: { status: 409, meaning: "The same `Idempotency-Key` was reused with a different body.", action: "Use a fresh key for a different request; reuse a key only to retry the identical one." },
  idempotency_in_progress: { status: 409, meaning: "A request with this key is still running.", action: "Wait a moment and retry with the same key; you will get the original answer." },
  idempotency_outcome_unknown: { status: 409, meaning: "A temporary failure hit the request after it had started, so it is unknown whether it was written.", action: "Read the record or list the write belongs to. If the change is not there, send again with a NEW key." },
  confirm_required: { status: 409, meaning: NOT_HR, action: "Nothing to do here." },
  customer_session_required: { status: 401, meaning: NOT_HR, action: "Nothing to do here." },
  customer_scope: { status: 403, meaning: NOT_HR, action: "Nothing to do here." },
  not_found: { status: 404, meaning: "No such operation, or the record does not exist in this HR system or is not available to this key. An id of another HR system or shop answers exactly the same.", action: "Read ids from the list operations; never guess ids." },
  method_not_allowed: { status: 405, meaning: "The path exists but not with this HTTP method. The `Allow` header lists what works.", action: "Use one of the methods in `Allow`." },
  rate_limited: { status: 429, meaning: `Too many calls for this key: ${API_RATE_LIMITS.read.limit} reads, ${API_RATE_LIMITS.write.limit} writes or ${API_RATE_LIMITS.report.limit} report-class reads per minute.`, action: "Wait `Retry-After` seconds and retry." },
  period_locked: { status: 409, meaning: NOT_HR, action: "Nothing to do here." },
  state_conflict: { status: 409, meaning: "The record is not in a state that allows this: already decided or cancelled, changed meanwhile, the month's payroll is approved, or the payslip's pay run is not issued.", action: "Read the record again, show `message_th`, and use `code=` in `hint` when it is there. Do not repeat the same call." },
  duplicate: { status: 409, meaning: "The same thing already exists: a pending or approved leave on these days, a shift, leave type or holiday with the same name or date.", action: "Do not send it again; read the matching list to find the existing one." },
  forbidden: { status: 403, meaning: "An HR rule refused it: the key's issuer is no longer the shop owner, the record belongs to the shop owner or the key's issuer, or the app does not let that person do it.", action: "Stop and tell the user; do not retry. A new key from the owner fixes the first case." },
  unprocessable: { status: 422, meaning: "The HR rules refused the request (for example a closed leave type, a day outside employment or in the past, balance too low, range too long, report too big).", action: "Show `message_th` to the shop owner as is; it is the app's own wording." },
  upstream_unavailable: { status: 503, meaning: "Temporarily unavailable.", action: "Retry shortly (with the same `Idempotency-Key` for a write)." },
  human_confirmation_required: { status: 403, meaning: "The operation, or this row or field of it, decides pay, is statutory, needs an author or cannot be undone, so a person in the shop must confirm it. Nothing was written.", action: "Call the MCP tool named in `hint`; it creates a proposal that a person confirms in the app within 24 hours. Tell the user it is waiting, not done." },
  person_required: { status: 403, meaning: "The operation belongs to an individual employee. No key can do it, whatever its scopes.", action: "Tell the employee to do it in the app." },
  legal_ack_required: { status: 409, meaning: NOT_HR, action: "Nothing to do here." }, // merge: ACC T0.4 code (accounting/POS legal warnings)
};

const GLOSSARY: [string, string, string][] = [
  ["ระบบงานบุคคล", "HR system (AppSystem of type HR)", "`X-Shark-System`"],
  ["สาขา", "branch (business unit)", "`unitId` · `GET /units`"],
  ["พนักงาน", "employee", "`employeeId` · `GET /employees`"],
  ["ทดลองงาน / ทำงานอยู่", "on probation / active", "`employmentStatus` PROBATION / ACTIVE"],
  ["กะ", "shift", "`GET /shifts` · `startMin` / `endMin`"],
  ["ตารางกะ (ประกาศแล้ว)", "published roster", "`GET /roster`"],
  ["ลงเวลาเข้า-ออก", "clock in / out", "`inAt` · `outAt`"],
  ["สาย / ออกก่อน", "late / early out", "`lateMin` · `earlyOutMin`"],
  ["ประเภทการลา", "leave type (policy)", "`policyId` · `GET /leave-policies`"],
  ["ใบลา", "leave request", "`GET /leaves` · `POST /leaves`"],
  ["รออนุมัติ", "pending", "`status: PENDING`"],
  ["ลาครึ่งวัน (เช้า/บ่าย)", "half day (morning / afternoon)", "`halfDay` AM / PM"],
  ["วันลาคงเหลือ", "leave balance", "`GET /leave-balances`"],
  ["สลิปเงินเดือน", "payslip", "`GET /payslips/{runId}/{employeeId}`"],
  ["รอบจ่ายเงินเดือน", "pay run", "`runId`"],
  ["สตางค์", "satang (1/100 baht)", "`*Satang` fields"],
  ["ประกันสังคม", "social security (SSO)", "`ssoBaseSatang` · `employerSsoSatang`"],
  ["ภาษีหัก ณ ที่จ่าย", "withholding tax", "`taxSatang` (payslip history)"],
];

// ── helper ────────────────────────────────────────────────────────────────
function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function schemaTypeLabel(schema: JsonSchema): string {
  if (Array.isArray(schema.enum)) return `enum(${schema.enum.map((v) => JSON.stringify(v)).join(", ")})`;
  const t = schema.type;
  if (typeof t === "string") {
    if (t === "array" && isRecord(schema.items)) return `array of ${schemaTypeLabel(schema.items)}`;
    return t;
  }
  const union = Array.isArray(schema.anyOf) ? schema.anyOf : Array.isArray(schema.oneOf) ? schema.oneOf : null;
  if (union) {
    const parts = union.filter(isRecord);
    const rest = parts.filter((p) => p.type !== "null");
    if (parts.length !== rest.length && rest.length === 1) return `${schemaTypeLabel(rest[0]!)} or null`;
    return "one of several shapes";
  }
  return "any";
}
function schemaRules(schema: JsonSchema): string {
  const rules: string[] = [];
  if (typeof schema.description === "string") rules.push(schema.description);
  if (typeof schema.minimum === "number" && schema.minimum > Number.MIN_SAFE_INTEGER) rules.push(`min ${schema.minimum}`);
  if (typeof schema.maximum === "number" && schema.maximum < Number.MAX_SAFE_INTEGER) rules.push(`max ${schema.maximum}`);
  if (typeof schema.pattern === "string") rules.push(`pattern \`${schema.pattern}\``);
  return rules.join(" · ").replace(/\|/g, "/") || "-";
}
const SAMPLE: Record<string, unknown> = {
  employeeId: "emp_123",
  policyId: "pol_123",
  fromDate: "2026-12-01",
  toDate: "2026-12-01",
  from: "2026-12-01",
  to: "2026-12-07",
  day: "2026-12-01",
  month: "2026-12",
  period: "2026-11",
  taxYear: 2026,
  year: 2026,
  // HRAPI-5 ▸ ช่องของ op ค่าตั้ง (ตัวอย่างต้องส่งได้จริง)
  date: "2026-12-31",
  name: "Morning",
  startMin: 480,
  endMin: 1020,
  digestAt: "17:30",
  splhSatang: 65000,
  targetTenths: 280,
  monthlyCap: 200,
  unitId: "unit_123",
};
function sampleValue(name: string, schema: JsonSchema): unknown {
  if (SAMPLE[name] !== undefined) return SAMPLE[name];
  if (Array.isArray(schema.enum) && schema.enum.length > 0) return schema.enum[0];
  const t = typeof schema.type === "string" ? schema.type : "string";
  // HRAPI-5 ▸ ช่องที่เป็น object: ใส่ช่องย่อยที่บังคับ ◂
  if (t === "object" && isRecord(schema.properties)) return Object.fromEntries(Object.entries(schema.properties).map(([k, v]) => [k, sampleValue(k, isRecord(v) ? v : {})]));
  if (t === "integer" || t === "number") return 1;
  if (t === "boolean") return true;
  return `example-${name}`;
}
const bodySchemaOf = (operation: OpenApiOperation): JsonSchema | null => {
  const schema = operation.requestBody?.content["application/json"]?.schema;
  return schema && isRecord(schema) ? schema : null;
};
function fieldTable(schema: JsonSchema): string[] {
  if (!isRecord(schema.properties) || Object.keys(schema.properties).length === 0) return [];
  const required = new Set(Array.isArray(schema.required) ? schema.required.filter((r): r is string => typeof r === "string") : []);
  const lines = ["| Field | Type | Required | Rules |", "| --- | --- | --- | --- |"];
  for (const [name, raw] of Object.entries(schema.properties)) lines.push(`| \`${name}\` | ${schemaTypeLabel(isRecord(raw) ? raw : {})} | ${required.has(name) ? "yes" : "no"} | ${schemaRules(isRecord(raw) ? raw : {})} |`);
  return lines;
}
function queryTable(operation: OpenApiOperation): string[] {
  const query = operation.parameters.filter((p) => p.in === "query");
  if (query.length === 0) return [];
  const lines = ["| Query | Type | Required | Rules |", "| --- | --- | --- | --- |"];
  for (const p of query) lines.push(`| \`${p.name}\` | ${schemaTypeLabel(p.schema)} | ${p.required ? "yes" : "no"} | ${schemaRules(p.schema)} |`);
  return lines;
}
function curlExample(op: HrApiOp, operation: OpenApiOperation): string[] {
  const path = op.path.replace(/\{(\w+)\}/g, (_m, n: string) => (n === "report" ? "time" : `${n.replace(/Id$/, "")}_123`));
  const req = operation.parameters.filter((p) => p.in === "query" && p.required);
  const qs = req.length ? "?" + req.map((p) => `${p.name}=${encodeURIComponent(String(sampleValue(p.name, p.schema)))}`).join("&") : "";
  const lines = [`curl -sS -X ${op.method} "${BASE_URL}${path}${qs}" \\`, `  -H "Authorization: Bearer $SHARK_API_KEY"`];
  if (op.kind !== "read") {
    lines[lines.length - 1] += " \\";
    lines.push(`  -H "Idempotency-Key: $(uuidgen)" \\`, `  -H "Content-Type: application/json" \\`);
    const body = bodySchemaOf(operation);
    const required = new Set(Array.isArray(body?.required) ? (body!.required as unknown[]).filter((r): r is string => typeof r === "string") : []);
    const sample: Record<string, unknown> = {};
    for (const [name, raw] of Object.entries(isRecord(body?.properties) ? (body!.properties as Record<string, unknown>) : {})) if (required.has(name) || name === "policyId") sample[name] = sampleValue(name, isRecord(raw) ? raw : {});
    // HRAPI-5 ▸ PATCH ไม่มีช่องบังคับแต่ต้องส่งอย่างน้อย 1 ช่อง ⇒ ตัวอย่าง = ช่องแรก ◂
    const first = Object.entries(isRecord(body?.properties) ? (body!.properties as Record<string, unknown>) : {})[0];
    if (op.method === "PATCH" && !Object.keys(sample).length && first) sample[first[0]] = sampleValue(first[0], isRecord(first[1]) ? first[1] : {});
    lines.push(`  -d '${JSON.stringify(sample)}'`);
  }
  return lines;
}
const KIND_SECTIONS: { kind: ApiOpKind; title: string; blurb: string }[] = [
  { kind: "read", title: "Read operations", blurb: "Safe to call at any time. No `Idempotency-Key`, nothing is written. Every read that carries pay is audited." },
  { kind: "write", title: "Write operations", blurb: "`Idempotency-Key` is required and every success is written to the audit log with the key name. Some rows and fields still need a person: 403 `human_confirmation_required`." },
  // HRAPI-0 ▸ op อันตรายที่ยังเรียก REST ได้ (Tier 2 เช่นสิ้นสุดการจ้าง)
  { kind: "danger", title: "Danger operations", blurb: "Hard to undo: `Idempotency-Key`, `confirm: true` and a `reason` of at least 5 characters are required." },
];
const opsOf = (ops: HrApiOp[], kind: ApiOpKind) => ops.filter((o) => o.kind === kind);
/** HRAPI-0 ▸ ตาราง op ที่ไม่มี endpoint REST (เสนอให้คนยืนยัน / ของตัวพนักงานเอง) — ว่าง = ไม่มีหัวข้อ */
function toolOnlySection(ops: HrApiOp[], level: string): string[] {
  const list = ops.filter((o) => o.hr.channel === "tool");
  if (!list.length) return [];
  return [
    `${level} Tool-only operations (not callable over REST)`, "",
    "These exist only as MCP / assistant tools. A proposal does nothing until a person in the shop confirms it; calling the operation over REST answers 403 `human_confirmation_required` (or `person_required`).", "",
    "| Tool | Operation id | Scope | Confirmation | What it does |", "| --- | --- | --- | --- | --- |",
    ...list.map((o) => `| \`${o.tool!.name}\` | \`${o.id}\` | \`${o.action}\` | ${o.hr.person ? "employee's own account" : o.kind === "danger" || o.tool!.risk === "DESTRUCTIVE" ? "two steps" : "one step"} | ${o.summary} |`),
    "",
  ];
}

/** ช่องทางของทุก op ต่อหมวด (สร้างจากทะเบียน — ไม่มีทางเก่ากว่าโค้ด) */
const AREAS: [string, string][] = [["hr", "People, checklists, reports"], ["hr_time", "Roster, attendance, requests, leave"], ["hr_payroll", "Pay and payroll"], ["hr_settings", "Settings and API keys"], ["hr_self", "The employee's own matters"]];
function channelSection(all: HrApiOp[], level: string): string[] {
  const areaOf = (o: HrApiOp): string => o.tool?.skill ?? "hr";
  const ids = (xs: HrApiOp[]): string => (xs.length ? xs.map((o) => `\`${o.id}\``).join(", ") : "none");
  const direct = all.filter((o) => o.hr.channel === "rest+tool");
  const files = all.filter((o) => o.hr.channel === "rest");
  const tool = all.filter((o) => o.hr.channel === "tool");
  return [
    `${level} Which channel an operation is in`, "",
    `${all.length} operations: ${direct.filter((o) => o.kind === "read").length} reads and ${direct.filter((o) => o.kind !== "read").length} writes a key calls directly over REST (all of them are MCP tools too), ${tool.filter((o) => !o.hr.person).length} that a key can only propose with an MCP tool and a person confirms, ${tool.filter((o) => o.hr.person).length} that only an employee can do, ${files.length} REST-only files.`, "",
    "| Area | Read (REST and tool) | Write directly (REST; as a tool = proposal) | Propose only (a person confirms) |", "| --- | --- | --- | --- |",
    ...AREAS.filter(([a]) => all.some((o) => areaOf(o) === a)).map(([a, title]) => `| ${title} | ${ids(direct.filter((o) => areaOf(o) === a && o.kind === "read"))} | ${ids(direct.filter((o) => areaOf(o) === a && o.kind !== "read"))} | ${ids(tool.filter((o) => areaOf(o) === a))} |`),
    "",
  ];
}

// ── endpoints.md ของสกิล ─────────────────────────────────────────────────
export function renderEndpointsReference(all: HrApiOp[] = HR_OPS): string {
  const ops = hrRestOps(all);
  const out: string[] = [
    "# Lekha HR API - endpoint reference",
    "",
    "Generated from the operation registry by `scripts/gen-hr-api-docs.mts` (`--check` covers this file too). Do not edit by hand.",
    "",
    `Base URL: \`${BASE_URL}\`. ${ops.length} operations. Full prose, field tables and curl examples: \`docs/api/HR-API.md\` (also served at \`$LEKHA_URL/developers/hr.md\`). Machine readable contract: \`/api/v1/hr/openapi.json\`.`,
    HOST_LINE,
    "",
  ];
  out.push(...channelSection(all, "##"));
  for (const section of KIND_SECTIONS) {
    const group = opsOf(ops, section.kind);
    if (group.length === 0) continue;
    out.push(`## ${section.title}`, "", section.blurb, "", "| Operation id | Method + path | Scope | MCP tool | Notes |", "| --- | --- | --- | --- | --- |");
    for (const op of group) {
      const notes = [op.paged ? "paged" : "", op.rate === "report" ? "report rate, audited when it carries pay data" : "", op.id === "reports.get" ? "second scope per report" : "", op.hr.needs.length ? `also needs ${op.hr.needs.join(", ")}` : ""].filter(Boolean).join(" · ") || "-";
      out.push(`| \`${op.id}\` | \`${op.method} ${op.path}\` | \`${op.action}\` | ${op.tool ? `\`${op.tool.name}\`` : "-"} | ${notes} |`);
    }
    out.push("");
  }
  out.push(...toolOnlySection(all, "##"));
  return out.join("\n");
}

// ── คู่มือเต็ม ─────────────────────────────────────────────────────────────
export function renderDocs(all: HrApiOp[] = HR_OPS): string {
  const ops = hrRestOps(all);
  const spec = buildOpenApi(all);
  const out: string[] = [];
  const push = (...lines: string[]) => out.push(...lines);
  push(
    `# ${spec.info.title}`,
    "",
    `Machine readable contract: \`/api/v1/hr/openapi.json\` (OpenAPI ${spec.openapi}, no API key needed).`,
    `Base URL: \`${BASE_URL}\` - contract version ${spec.info.version} - ${ops.length} operations.`,
    HOST_LINE,
    "Generated from the operation registry by `scripts/gen-hr-api-docs.mts`. Do not edit by hand: run the script.",
    "",
    "## Who this is for",
    "",
    "- **AI agents** answering a shop owner's questions about staff, rosters, attendance and leave, keeping the draft roster, filing requests for employees, and proposing decisions a person confirms. Read Privacy and Channels first.",
    "- **Developers** wiring a roster screen, a time-and-attendance dashboard, a hiring tool or an accounting tool (with a pay key) into Lekha HR.",
    "",
    "## Authentication and scopes",
    "",
    "Send `Authorization: Bearer <api key>`. Only the shop owner issues HR keys, in HR > Settings > API keys; the raw key is shown once. Every key is bound to one HR system, and the HR API accepts no other key. If the person who issued a key stops being the shop owner, the key stops working (403 `forbidden`).",
    "",
    "| Bundle | What it can do | Scopes |",
    "| --- | --- | --- |",
  );
  for (const b of HR_BUNDLES) push(`| \`${b.id}\` | ${b.summary} | ${b.scopes.map((s) => `\`${s}\``).join(" ")} |`);
  push(
    "",
    "`hr.leave.decide` in `hr-leave` only mirrors the app's rule for filing leave on someone's behalf; it never allows approving leave - decisions need `hr.time.decide`. Keys with a payroll or files scope always expire (30, 90 or 365 days) and need the owner's explicit consent.",
    "",
    "## Conventions",
    "",
    "These are the rules of the module, copied verbatim from the contract description in `/api/v1/hr/openapi.json`:",
    "",
  );
  for (const line of spec.info.description.split("\n")) push(line);
  push("", "## Error codes", "", "Branch on `error.code`, never on the message text. The list is shared by every Lekha REST module; codes the HR API never returns are marked.", "", "| Code | HTTP | Meaning | What to do |", "| --- | --- | --- | --- |");
  for (const code of API_ERROR_CODES) {
    const d = ERROR_CODE_DOCS[code];
    push(`| \`${code}\` | ${d.status} | ${d.meaning} | ${d.action} |`);
  }
  push("", ...channelSection(all, "##"), "## Operations", "");
  for (const section of KIND_SECTIONS) {
    const group = opsOf(ops, section.kind);
    if (group.length === 0) continue;
    push(`### ${section.title}`, "", `${section.blurb} ${group.length} of the ${ops.length} operations.`, "");
    for (const op of group) {
      const operation = spec.paths[op.path]?.[op.method.toLowerCase()];
      if (!operation) continue;
      const notes = [op.paged ? "paged" : "", op.rate === "report" ? `report rate (${API_RATE_LIMITS.report.limit}/min)` : ""].filter(Boolean);
      push(`#### \`${op.id}\``, "", `**${op.method} ${op.path}** - ${op.summary} · scope: \`${op.action}\` · ${op.kind}${notes.length ? ` · ${notes.join(" · ")}` : ""}${op.tool ? ` · MCP tool: \`${op.tool.name}\`` : ""}`, "");
      const pathParams = operation.parameters.filter((p) => p.in === "path");
      if (pathParams.length > 0) push(`Path parameters: ${pathParams.map((p) => `\`${p.name}\``).join(", ")} (required).`, "");
      const table = op.method === "GET" ? queryTable(operation) : fieldTable(bodySchemaOf(operation) ?? {});
      push(...(table.length > 0 ? table : [op.method === "GET" ? "No query parameters." : "No body fields."]), "");
      push("```bash", ...curlExample(op, operation), "```", "");
    }
  }
  push(...toolOnlySection(all, "###"));
  push("## Glossary (Thai <-> English HR terms)", "", "| ไทย | English | In the API |", "| --- | --- | --- |");
  for (const [th, en, field] of GLOSSARY) push(`| ${th} | ${en} | ${field} |`);
  push("");
  return out.join("\n");
}

// ── CLI ───────────────────────────────────────────────────────────────────
const invokedDirectly = typeof process.argv[1] === "string" && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (invokedDirectly) {
  const markdown = renderDocs();
  const endpointsRef = renderEndpointsReference();
  if (process.argv.includes("--check")) {
    const current = existsSync(DOC_PATH) ? readFileSync(DOC_PATH, "utf8") : "";
    const currentRef = existsSync(SKILL_ENDPOINTS_PATH) ? readFileSync(SKILL_ENDPOINTS_PATH, "utf8") : "";
    if (current === markdown && currentRef === endpointsRef) {
      console.log(`✅ docs/api/HR-API.md + skill endpoints.md ตรงกับทะเบียน (${HR_OPS.length} op)`);
      process.exit(0);
    }
    if (current !== markdown) console.error("❌ docs/api/HR-API.md ไม่ตรงกับทะเบียน — แก้ด้วย: pnpm exec tsx scripts/gen-hr-api-docs.mts");
    if (currentRef !== endpointsRef) console.error("❌ skills/shark-hr-api/references/endpoints.md ไม่ตรงกับทะเบียน — แก้ด้วย: pnpm exec tsx scripts/gen-hr-api-docs.mts");
    process.exit(1);
  }
  mkdirSync(dirname(DOC_PATH), { recursive: true });
  writeFileSync(DOC_PATH, markdown, "utf8");
  mkdirSync(dirname(SKILL_ENDPOINTS_PATH), { recursive: true });
  writeFileSync(SKILL_ENDPOINTS_PATH, endpointsRef, "utf8");
  console.log(`✅ เขียน docs/api/HR-API.md + skill endpoints.md (${HR_OPS.length} op)`);
}
