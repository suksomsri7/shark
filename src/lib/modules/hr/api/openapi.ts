// openapi.ts — เอกสาร OpenAPI 3.1 ของ API ระบบงานบุคคล (ใบ H4.8 · brief D4 · แบบ pos/api/openapi.ts)
//
// 🔴 ไม่มีรายชื่อ endpoint ของตัวเอง — อ่านจาก `HR_OPS` ล้วน ๆ (ทะเบียนเดียว หลายทางออก)
//    ที่นี่มีแค่ "คำนำของ HR": คีย์ผูกระบบ · ความเป็นส่วนตัว · วันที่ · หน้า · กันซ้ำ · เพดานอัตรา
import { buildOpenApi as coreBuildOpenApi, type ApiDocInfo, type OpenApiDocument } from "@/lib/api/openapi";
import type { HrApiOp } from "./access";
import { API_RATE_LIMITS } from "@/lib/api/require";

import { HR_NEW_BUNDLES_VISIBLE } from "../api-bundles";

export { jsonSchemaOf } from "@/lib/api/openapi";
export type { ApiDocInfo, JsonSchema, OpenApiDocument } from "@/lib/api/openapi";

const SERVER_URL = "/api/v1/hr";
/** เวอร์ชันของ "สัญญา" ไม่ใช่ของ build */
const API_VERSION = "1.3.0"; // HRAPI-INT-3: payDate ของสลิปที่ยังไม่จ่ายเป็น null (ดู HR_CHANGES) · 1.2.0 = HRAPI-INT: งานเขียนตรงหลายตัว + งานที่ต้องมีคนยืนยัน (เดิม 1.1.0 = เขียนได้แค่ยื่นใบลา)

const INFO_DESCRIPTION = [
  "REST API for the Lekha HR system (staff list, shifts, published roster, attendance, leave, requests, settings and - with a pay key - payslips, pay reports and payroll). One API key works inside one HR system (AppSystem of type HR). Everyday changes that do not touch pay can be written directly; everything that decides pay, ends or restores employment, or cannot be undone is only proposed, and a person in the shop confirms it in the app (see 12).",
  "",
  "Conventions that apply to every operation:",
  "1. Authentication is `Authorization: Bearer <api key>`. Only the shop owner can issue HR keys, from HR > Settings > API keys, and every key is bound to that one HR system. A key not bound to this HR system is refused on every operation, even if it carries hr.* scopes: a shop-wide (unbound) key answers 400 `system_required` without `X-Shark-System` and 403 `scope_missing` with it; a key bound to another system answers 403 `system_mismatch`. If the person who issued the key is no longer the shop owner, every operation answers 403 `forbidden`; ask the owner for a new key.",
  "2. Bundles: `hr-read` (default: staff list, shifts, roster, attendance, leave - no pay data), `hr-leave` (adds filing a leave request), `hr-operate` (adds the draft roster, requests on behalf of staff, and proposing decisions), `hr-admin` (adds employees and settings), `hr-payroll-read` (adds payslips and pay reports), `hr-payroll-manage` (adds payroll runs, adjustments and statutory lists to read, payroll proposals, and downloading files that were already made). The two payroll bundles need the owner's explicit consent that pay data will leave Lekha, and always expire. " + (HR_NEW_BUNDLES_VISIBLE ? "" : "`hr-operate`, `hr-admin` and `hr-payroll-manage` are not offered on the issuing screen yet. ") + "A bundle may carry scopes that no operation uses yet; the operations listed here are the whole API. Some operations need a second scope. An operation returns 403 `scope_missing` when the key lacks the scope listed as `x-shark-scope` (the missing scope is in `hint`).",
  "3. Privacy. The API never returns national id or social security numbers, addresses, bank details, phone numbers or e-mail, PINs, photos, GPS positions, devices, notes, leave reasons or who filed a leave - with one exception: the four file downloads of 12 (c) hold what the bank or the authority needs (names with bank accounts, national ids, pay) inside `contentBase64`. Reasons and notes of corrections, overtime, swaps and money requests, and HR notes (even how many there are), are left out too; clock sites say only whether a position is set. Report columns with statutory ids are always left out; money columns appear only for keys with `hr.payroll.read`. Payroll lists never carry tax ids, bank account numbers, file names or typed remarks. Every payslip, payslip history and payroll read, and every report answer that carries money columns (pay reports, and the OT report read with a pay key), and every overtime, labour cost or approval inbox answer that carries money or a salary-certificate request, is written to the shop's audit log. Never put names or other personal data in a URL: paths and query strings carry ids, dates and filters only.",
  "4. Not found and not allowed look the same: an id of another HR system or shop, an id the key may not see and an unknown id all answer 404 `not_found` with identical bodies. Ended (former) employees: `GET /employees` lists them only with `status=ENDED`, which needs the scope `hr.employee.write` on top of `hr.employee.read`; their profile, weekly schedule, clock rows, work entries, LINE status, attendance month, payslips and payslip history answer 404 like an unknown id; they are left out of the attendance day board, `GET /attendance/recompute-needed`, `GET /leaves` and `GET /leave-balances`; and no new leave can be filed for them (404). They still appear where history needs them: past published roster rows (`GET /roster`), the rows of every report, correction, overtime and swap lists, `GET /requests`, `GET /lifecycle/due` (open offboarding), `GET /leaves/{leaveId}/coverage` and `GET /employees/{employeeId}/lifecycle` (offboarding), with the same fields as other employees. Do not guess ids; read them from the list operations.",
  "5. Dates are `YYYY-MM-DD` and months `YYYY-MM` in the Asia/Bangkok calendar; a date that does not exist (2026-02-31) answers 422 `validation`. Clock in/out times are ISO-8601 strings in UTC. Times of day in shifts and roster entries are minutes after midnight (`startMin`, `endMin`). Leave days and balances are decimal strings (`\"1.0\"`, `\"0.5\"`).",
  "6. Money is an integer number of satang (1 baht = 100 satang) in every field ending in `Satang`. Report cells are display strings, the same as the report screen.",
  "7. Paging: `GET /employees` pages with `page` and `pageSize` (10, 20 or 50; default 20) ordered by name then id, and answers `page` next to `data`. Lists that reach the limit of the screen they come from answer `truncated: true` at the top level (`GET /leaves` 100 requests, `GET /employees` 500, `GET /corrections` 200, `GET /ot-requests` and `GET /swaps` 500, `GET /lifecycle/due` 200, clock rows 5,000, `GET /attendance/recompute-needed` 20,000 stored days); `GET /requests` and every list under `/payroll` page with `limit` and `cursor` (`truncated`, `nextCursor`; `capped: true` = older rows exist that the list cannot reach); other lists return the whole set.",
  "8. Every write requires `Content-Type: application/json` (415 `invalid_json` otherwise; send `{}` when there is nothing to say) and an `Idempotency-Key` header. Retrying with the same key and body replays the stored answer with header `Idempotent-Replayed: true`; the same key with another body fails with 409 `idempotency_conflict`. Bodies are strict: unknown fields fail with 422 `validation`, and `POST /leaves` has no reason field on purpose. A key acts as the shop owner who issued it. A refusal of the HR rules answers 409 `duplicate` or `state_conflict`, or 422 `unprocessable`, with the app's Thai message in `message_th` and often a stable `code=...` in `hint`. A filed leave or overtime request is PENDING and goes through the shop's normal approval. Leave of the shop owner cannot be filed through the API (403 `forbidden`).",
  "9. Success is `{ data, page?, truncated?, requestId }`. Failure is `{ error: { code, message_th, message_en, hint?, details? }, requestId }` - branch on `error.code`; `message_th` is already worded for a Thai shop owner.",
  `10. Rate limits are per key: ${API_RATE_LIMITS.read.limit} reads, ${API_RATE_LIMITS.write.limit} writes and ${API_RATE_LIMITS.report.limit} report-class reads (reports, payslips, payslip history, labour, payroll lists, GET /requests, GET /attendance/recompute-needed) per minute (namespace hr, separate from other Lekha modules). A 429 response carries \`Retry-After\`.`,
  "11. Not in the API at all: clocking in or out as an employee (kiosk, PIN, phone, GPS), setting or reading a PIN, creating API keys, LINE link codes, leave attachments, employee documents and the statutory register with national ids. Those stay in the HR app. Reports are available as CSV; bank, filing and certificate files that were already made can be downloaded, see 12 (c).",
  "12. Channels. Every operation belongs to one of three. (a) Direct: an operation listed under `paths` is called over REST with the key; the same operation is also an MCP tool (`x-shark-tool`). (b) Tool with human confirmation: operations that decide pay, end or restore employment, or cannot be undone have no REST endpoint. They are listed under `x-shark-tool-only-operations`; calling their path answers 403 `human_confirmation_required` with the tool name in `hint`. The tool creates a proposal, and nothing changes until a person who holds that right confirms it in the app within 24 hours (`twoStepConfirm`: they are asked twice). A key can propose, never confirm, and the tool's answer names only the kind of work and the proposal id; names, amounts and texts are on the card the person reads. (c) REST only (scope `hr.files.read`): bank transfer files, statutory filing files, 50 Tawi and salary certificate PDFs that were already made, as `contentBase64`. No tool returns them, making one is a proposal of (b), and every download is audited.",
  "13. The same 403 `human_confirmation_required` can come from a direct operation when this row or field decides pay: changing or deleting a roster entry that was already published, cancelling a leave that is approved or has started, `startDate`, `unitId`, `name` or a return to probation of an employee, HR warnings, reviews and notes the employee can see, paid days of a leave preset, loosening a clock-in point, and switching off the automatic access removal. Nothing is written; propose it with the tool in `hint`.",
  "14. MCP (endpoint `/api/v1/mcp`, same key, after the owner switches MCP on for it): a read tool answers at once, and every tool that writes only creates a proposal, also for operations that REST runs directly. Operations that belong to an individual employee (`/me/...`, tools `hr_me_...`, `personOnly`) answer 403 `person_required` to every key; only the employee can use them, signed in with their own account in the app, or through an outside app they connected themselves (OAuth) with the HR self-service topic ticked.",
  "15. Private conversations. When a person uses the assistant inside the app, pay figures and private matters (kinds and reasons of leave, notes, warnings, reviews, reasons for ending employment, the shop's position) are answered and proposed only in that person's own chat with the assistant, never in a room other people can read; a list that is still useful without them comes back without those fields and says so in `withheld`. A key has no room: it never receives these texts at all. An outside app a person connected (OAuth) reads what that person may read, only in the HR topics the person ticked on the consent page; connections made before that page asked about HR have no HR tools until they are made again. Money reaches such an app only with the payroll topic: without it, tools of the other topics leave amounts out and say so in `payWithheld`, and pay reports are refused. Connecting the same app again (the same client id, or the same app name calling back to the same host) with fewer HR topics, or read-only, cuts that person's earlier connections of this app in this shop that still hold more. An app that comes back under another name or host counts as another app: cut the old connection on the connected apps page.",
  "",
  "Changes of this contract:",
  "- 1.3.0 (breaking for readers of `payDate`): payslips (the yearly list and the single payslip) - `payDate` is now null until the run is recorded as paid; the date the shop plans is in the new field `plannedPayDate`, and the new field `unpaid` says which case it is. Before 1.3.0 `payDate` held the planned date of an unpaid run. The yearly answer also has `opening` (figures from before the shop used the system). `GET /requests` answers `only` when the caller may press just one of the two buttons.",
].join("\n");

/** ส่วนหัวเอกสารของ API ระบบงานบุคคล */
export const HR_DOC_INFO: ApiDocInfo = {
  title: "Lekha HR API",
  version: API_VERSION,
  serverUrl: SERVER_URL,
  serverDescription: "Production",
  description: INFO_DESCRIPTION,
  securityDescription: "API key issued by the shop owner in HR > Settings > API keys. Send it as `Authorization: Bearer <key>`.",
};

const HR_SYSTEM_HEADER_DESCRIPTION =
  "Id of the HR system (AppSystem of type HR). Optional: HR keys are always bound to one HR system, and a header that disagrees fails with 403 `system_mismatch`.";
const HR_RESPONSE_DESCRIPTIONS: Record<string, string> = {
  "403": "The key may not do this: missing scope, a key not bound to this HR system, the issuer is no longer the shop owner, an HR rule refused it, or a person must confirm it or do it (`scope_missing`, `system_mismatch`, `forbidden`, `human_confirmation_required`, `person_required`).",
  "404": "No such operation, or the record does not exist in this HR system or is not available to this key - the same answer for both (`not_found`).",
};

/** op ที่คีย์เรียก REST ตรงได้จริง — ที่เหลือ (เสนอให้คนยืนยัน · ของตัวพนักงานเอง) ไม่อยู่ใน `paths` */
export const hrRestOps = (ops: readonly HrApiOp[]): HrApiOp[] => ops.filter((o) => o.hr.channel !== "tool");
export type HrToolOnlyDoc = { operationId: string; tool: string; scope: string; summary: string; twoStepConfirm: boolean; personOnly: boolean };
export type HrOpenApiDocument = OpenApiDocument & { "x-shark-tool-only-operations": HrToolOnlyDoc[] };

/** ทะเบียน op ของ HR → เอกสาร OpenAPI 3.1 (บริสุทธิ์ · เรียกซ้ำได้ผลเท่ากันทุกไบต์) */
export function buildOpenApi(ops: readonly HrApiOp[]): HrOpenApiDocument {
  const doc = coreBuildOpenApi(hrRestOps(ops), HR_DOC_INFO);
  for (const item of Object.values(doc.paths)) {
    for (const operation of Object.values(item)) {
      for (const param of operation.parameters) if (param.in === "header" && param.name === "X-Shark-System") param.description = HR_SYSTEM_HEADER_DESCRIPTION;
      for (const [status, description] of Object.entries(HR_RESPONSE_DESCRIPTIONS)) {
        const res = operation.responses[status];
        if (res) res.description = description;
      }
    }
  }
  const toolOnly = ops.filter((o) => o.hr.channel === "tool").map((o) => ({ operationId: o.id, tool: o.tool!.name, scope: o.action, summary: o.summary, twoStepConfirm: o.kind === "danger" || o.tool!.risk === "DESTRUCTIVE", personOnly: o.hr.person }));
  return { ...doc, "x-shark-tool-only-operations": toolOnly };
}
