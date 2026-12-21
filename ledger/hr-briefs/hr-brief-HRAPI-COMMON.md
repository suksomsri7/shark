# HRAPI RUN — common rules (controller rulings, 21 Dec 2026)

Goal (owner): every HR function reachable through REST `/api/v1/hr/*` and through MCP/AI tools.
Inventory + recipe: `ledger/HR-API-INVENTORY.md` (read §0, §1, §3, §4, §5 and the rows of your ticket). It is research, not law: verify each row in code before you build on it.
Base: `origin/main` 93133f7fb. Integration branch: `wip/hr-api-full` (tree `/root/projects/shark-hr`). Never push `main`/`session/*`, never deploy, never touch production or `.env*` contents.

## R1 — one registry, three channels
Every op lives in `HR_OPS` (`src/lib/modules/hr/api/registry.ts`). Each op declares which channels may run it:
- `rest`  — an API key may call it directly over REST.
- `tool`  — exposed as an AI/MCP tool: reads run at once, writes become a proposal a human confirms in the app, `danger` needs the two-step confirmation.
- Owner decision (21 Dec): **Tier 3 = proposal only.** Payroll run create/calculate/approve/pay/reverse, pay adjustments, opening YTD, stock charges, bank-file generation, statutory filings, 50 ทวิ / salary-certificate issue+void, payroll settings, PIN clear, API-key revoke: `tool` yes with `risk: "DESTRUCTIVE"` where money moves or the action is irreversible; **direct REST by API key must answer 403 `human_confirmation_required`** (stable code, message tells the caller to use the MCP tool). Tier 1 and Tier 2 writes: both channels.
- Binary outputs (PDF, bank text file, filing file): never a tool result. REST GET of an **already generated** file as `{filename, contentType, contentBase64}`, behind the consented payroll-read scope, with a pay-read audit row. Generating/issuing is a Tier 3 proposal.

## R2 — actor and viewer (HRAPI-0 builds this; later tickets only use it)
One function resolves the service-level viewer from the op actor:
- API key over REST, and MCP key: the key issuer must still be OWNER of the shop (today's rule; for MCP keys load the issuer from the key row). Viewer = issuer's real membership; the op's `action` scope is checked against the **key's scopes** first. Service-level actor user id = issuer.
- In-app assistant / person actor: viewer = that person's real membership. A proposal executes with the rights of the person who **confirms** it, re-checked at confirm time.
- No synthetic STAFF viewer for writes, no `"apikey:…"` ids in user columns.
- Self-service (`/me/*`) ops need a person. Key actors get 403 `person_required`.

## R3 — never expose (not in the registry at all)
Setting a PIN, raw PIN, kiosk / GPS / POS clocking, issuing API keys, LINE link code, leave attachment (medical), the "full national id in register" switch, national id / SSO no. / bank account / address / phone / e-mail / photos / coordinates / device in any response (keep `serialize.ts` allow-list style: new fields are added by name, never by spreading a row).
Deferred, report to controller instead of building: reading employee documents' content, the employee register with national id, filing-person national id.
Free text that can hold medical/private content (leave reason, correction/OT reason, review notes, offboarding notes): accepted on input where the screen accepts it, never returned to key actors; to person actors only where the screen shows it to that person.

## R4 — gates
An op must enforce exactly what the screen's server action enforces: RBAC key, branch scope (home/loan), payroll visibility, all-branches rule, self-decision refusal, state machine. Where the gate lives only in the action, use the viewer-gated wrapper from ticket HRAPI-SVC (or the existing `…As` function). Never call an ungated writer straight from an op. Call services, not server actions.

## R5 — tools
Tool names `hr_<area>_<verb>`, stable forever. Existing 8 names stay. Skills split by area so no key gets all ~170 tools at once: `hr` (people + reads), `hr_time` (roster, attendance, leave, OT, swaps, requests), `hr_payroll`, `hr_settings`, `hr_self`. Summaries ASCII English; labels Thai. Tool results capped with the existing HR cap helper.

## R6 — tests (lean, one suite per ticket)
`scripts/qc-hr-api-<ticket>.mts` using `scripts/qc-hr-lib.mts`. For every op of the ticket, behavioural checks through the real dispatch on the lane DB: happy path equals what the screen's service returns/writes; missing scope → 403; wrong branch → refused; other tenant/system → 404; Tier 3 direct REST → 403 `human_confirmation_required`; tool path → proposal row, confirm executes as confirmer, second confirm for DESTRUCTIVE; forbidden fields absent (scan serialized JSON for the R3 keys); idempotency on writes. No static "file unchanged"/hunk-marker judges. Old pins in `qc-hr-h4.8*` / `qc-hr-h4.3*` that only say "exactly 14 ops / exactly 6 tools / no tool field" are reworked by HRAPI-0 into ratchets (existing ops unchanged; NEVER-list paths absent) — mark such edits `ORACLE-EDIT (HRAPI-0)`; do not weaken behavioural checks.
Baseline on main (lane DB, 21 Dec): `qc-hr-h4.8` 48/48 · `qc-mcp-platform` 76/76 · `qc-hr-h4.3` 43/45 (S1.6, S1.7 = stale diff-vs-base static judges, already red on main → retire).

## R7 — machine rules (break them and the session dies)
- Every heavy command (tsx, tsc, prisma, next, playwright) through `bash scripts/iso.sh …`. No bare `pnpm exec tsx`.
- DB suites: `bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 SHARK_AI_MOCK=1 pnpm exec tsx scripts/<x>.mts` (lane DB from `.env.qc-hr`; never unset DATABASE_URL; never QC4, never prod). Run `scripts/seed-hr-qc.mts` first when you need the HR QC shop.
- Typecheck (max twice per ticket, the machine is shared): `rm -rf .next/types tsconfig.tsbuildinfo; NODE_OPTIONS=--max-old-space-size=12288 ISO_MEM=14000M bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm typecheck` — do not wrap in `timeout`; the queue can take up to an hour.
- No `pgrep/pkill -f`, no `send_later`, no dev server unless the brief says so, never sweep `/tmp`.
- Stay in your worktree and branch. Commit there (trailer `Co-Authored-By: Claude Opus <noreply@anthropic.com>`); do not push.
- Read `node_modules/next/dist/docs/` before using a Next API you are unsure of (see AGENTS.md).

## R8 — hand-back
Write `ledger/wo-notes/hrapi-<ticket>.md`: ops built (id · method path · kind · channels · scope), decisions you made, what you did NOT do or could not verify, suite result lines, typecheck result, open questions. Report failures plainly. Do not rename or reword to dodge a test. Do not widen scope; holes in other modules are reported, not fixed.
