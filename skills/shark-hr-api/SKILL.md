---
name: shark-hr-api
description: Work with a Lekha shop's HR system through the REST API (/api/v1/hr) and its MCP tools - staff list, branches, shifts, roster, attendance, leave, corrections, overtime, HR settings and, with a pay key, payslips, payroll runs and pay reports. Reads and everyday changes (draft roster, filing leave or overtime, employee records) run directly; decisions, publishing, anything that changes pay and ending employment are proposed and a person in the shop confirms them. Use when the user asks who works at a branch, who is on shift, who was late or absent, who is on leave, how many leave days someone has left, to plan shifts, file or decide a request, add or edit an employee, pull a payslip, a payroll run or an HR report, or wire an external system or agent into Lekha HR.
---

# Lekha HR API

## When to use

Use this skill whenever a task needs a Lekha HR system (งานบุคคล): branches,
the staff list (no sensitive fields), shifts and the roster, attendance, leave,
requests waiting for a decision, checklists, HR settings, and - only with a pay
key - payslips, payroll runs, pay adjustments and pay reports.

Every operation is in one of three channels:

1. Direct REST: all reads, plus everyday writes that do not decide pay (draft
   roster, filing leave or overtime, cancelling own requests, employee records,
   checklists, names of shifts, alerts).
2. Propose only: decisions on requests, publishing the roster, clocking or
   correcting time for someone, weekly schedules, leave types, holidays and pay
   rules, ending or restoring employment, clearing a PIN, revoking a key, and all
   payroll work: salaries, runs (create, approve, pay, reverse), pay additions
   and deductions, stock charges, making bank and filing files, certificates. Use the MCP tool: it makes a card that a person with
   that right confirms in the app. A key proposes and never confirms.
3. REST-only files (scope `hr.files.read`): bank transfer files, tax and social
   security filing files, 50 Tawi and salary certificate PDFs that were already
   made. They come as `contentBase64`; no tool returns them.

Do not use this skill for the shop's accounting books, point of sale, CRM,
members or task boards - those are separate APIs with their own skills
(`shark-account-api`, `shark-pos-api`, `shark-crm-api`, `shark-member-api`,
`shark-kanban-api`). Clocking in, setting a PIN and issuing keys are not in the
API and never will be: tell the user to do them in the HR app. Recording a run as
paid does not move money: the shop transfers it at the bank. The `/me` operations
(`hr_me_...`) belong to the signed-in employee; no key can use them.

## Setup

- Base URL: `/api/v1/hr` on the web address of the Lekha site the shop signs in to
  (the references write that address as `$LEKHA_URL`)
- Every request needs `Authorization: Bearer <api key>`. Only the shop owner
  can issue an HR key, in HR > Settings > API keys; it is shown once. Bundles:
  `hr-read` (default - staff, roster, attendance, leave, no pay data),
  `hr-leave` (adds filing leave), `hr-operate` (day-to-day work), `hr-admin`
  (employees and settings), `hr-payroll-read` (adds payslips and pay reports),
  `hr-payroll-manage` (payroll runs and proposals). The payroll bundles need the
  owner's consent that pay data will leave Lekha. `references/endpoints.md`
  lists what exists today and the channel of each operation.
  `hr-operate`, `hr-admin` and `hr-payroll-manage` are not offered on the
  issuing screen yet.
- Every HR key is bound to one HR system, so you never need `X-Shark-System`.
  The HR API accepts no other key, whatever scopes it carries: a shop-wide key
  gets 400 `system_required` without `X-Shark-System` and 403 `scope_missing`
  with it; a key of another system gets 403 `system_mismatch`.
- Machine readable contract (no key needed):
  `GET /api/v1/hr/openapi.json`. Human readable contract with
  field tables and a curl example per operation:
  `GET /developers/hr.md`.
- The same key also works over MCP (`POST /api/v1/mcp` on the same host) after
  the owner switches MCP on for it. Read tools (`hr_...`) answer at once; every
  tool that writes only creates a proposal that a person in the shop confirms
  in the app within 24 hours. 403 `human_confirmation_required` on a REST call
  means nothing was written: use the MCP tool named in `hint`. It also comes
  from direct operations when the row decides pay (a published shift, a started
  leave, `startDate`, a warning). 403 `person_required`: no key can do this.
- Open `references/endpoints.md` for the exact `METHOD path` and scope of the
  operations, then `references/recipes.md` for worked examples.
- Waiting for a decision: `GET /requests` (all types, with counts), or
  `/corrections`, `/ot-requests`, `/swaps`, `/leaves`. Settings, holidays and
  law tables: `/settings`, `/holidays`, `/law`. Reports as a file: send
  `Accept: text/csv` to `GET /reports/{report}`.
- Start with `GET /units` (branches), then `GET /employees` (ids). Every other
  call takes ids from those answers.

## Conventions

- Dates are `YYYY-MM-DD` and months `YYYY-MM` in the Asia/Bangkok calendar.
  Clock in/out times are ISO-8601 in UTC. Shift and roster times are minutes
  after midnight (`startMin` 480 = 08:00).
- Money is an integer number of satang (1 baht = 100 satang) in every field
  ending in `Satang`. Report cells are display strings, like the report screen.
- Leave days and balances are decimal strings (`"1.0"`, `"0.5"`).
- Paging: `GET /employees` takes `page` and `pageSize` (10, 20 or 50, default
  20), ordered by name then id, and answers `page` next to `data`. A list that
  hit its limit answers `truncated: true`; say that the list is not complete.
- Success is `{ data, page?, truncated?, requestId }`. Failure is
  `{ error: { code, message_th, message_en, hint?, details? }, requestId }`.
  Branch on `error.code`; `message_th` is already worded for a Thai owner.
- Every write needs `Content-Type: application/json` (415 otherwise) and an
  `Idempotency-Key` header (one UUID per attempt). On a
  timeout retry with the SAME key: you get the first answer back with the
  header `Idempotent-Replayed: true` and nothing is written twice. A different
  body with a used key fails with 409 `idempotency_conflict`.
- Rate limits per key and minute: 300 reads, 60 writes, 30 report-class reads
  (reports, payslips, payroll lists). On 429 wait `Retry-After` seconds.

## Privacy and safety

- The API has no national id or social security number, no address, no bank
  account, no phone or e-mail, no PIN, no photo, no GPS position, no device,
  no notes and no leave reason - except inside the four downloadable files
  (bank, filing, 50 Tawi, salary certificate): store those safely, never paste
  their content into a chat. Never ask the user to type these into a chat
  or a request, and never try to find them another way.
- Never put a name or any personal data in a URL. Paths and query strings
  carry ids, dates and filters only; look ids up with the list operations.
- Pay data needs a key with `hr.payroll.read` (payslips, pay reports) or
  `hr.payrun.read` (payroll runs, adjustments, salaries), and every such read
  is written to the shop's audit log.
  Read only what the user asked for, and do not copy pay data into other
  systems, files or messages unless the user explicitly asks.
- A filed leave is a request, never an approval: say it is waiting (`status:
  PENDING`). A proposal is not done either: say that a person must confirm it in
  the app, and never that something was approved, published or changed before
  the answer says so. Payroll approval and payment, bank files, tax and social
  security filings and certificates always need a person in the shop, usually
  confirming twice: read them the amounts first, and never confirm for them.
- Inside the app the assistant answers pay and private matters (reasons, notes,
  warnings, kinds of leave) only in the person's own chat, never in a shared
  room. Do not repeat such data where other people can read it.
- Ended (former) employees are not in the staff list; their profile,
  attendance month and payslips answer 404 and no new leave can be filed for
  them (`GET /employees?status=ENDED` lists them). They still appear in past roster rows and in report rows (history).
- 404 `not_found` means "not found or not allowed" - the answer is identical
  for an id of another shop and for an unknown id. Never guess or enumerate ids.
- Stop and tell the user on 403 `forbidden`: the key's issuer is no longer the
  shop owner, or the leave belongs to the shop owner. Do not retry. On 403
  `scope_missing` tell the user which scope (`hint`) the key lacks; only the
  shop owner can issue a wider key.
