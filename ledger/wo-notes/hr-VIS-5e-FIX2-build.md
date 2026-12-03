# HR VIS-5e — fix round 2, step 2 (builder) · 3 Dec 2026

Tree `/root/projects/shark-hr` · branch `wip/hr-vis-5e-merge` · start 7901a3a10 (= 360810153 + the round-2 oracle) · lane DB ep-nameless-sea · port 3271. Scratch (untracked): `scratchpad/v5e-f2/` (scripts, logs; press scripts in `press/`).
No edit of `scripts/qc-*`, walker, matrix, seed, `prisma/`, `.env*` · no push.

| sha | what |
|---|---|
| 94f8813d4 | F2-1 + F2-3 (6 src files + 2 inventory rows) |
| 07cc57736 | type of the leave form's `action` (typecheck red on 94f8813d4: TS2322 at `ui.tsx:322`, the fallback `requestLeaveAction` now returns a value) |

CHECKPOINT 13:45 UTC: source head 07cc57736 · typecheck rc 0 on it (`log/tc.rc`) · ONE build from 07cc57736, BUILD_ID `7cDYh6TH3MYNWmt0AS0Tw` · server up on 3271 (unit `v5ef2-serve-*`, pid file `.qc-shots/acc-v2/server.pid`) · suites: `log/SUITES.txt` (first pass, on 94f8813d4 until leave-3, later ones on 07cc57736) + `log/SUITES2.txt` (re-run on 07cc57736 of everything that ran before the type fix) · next: reseed (`scratchpad/v5e-fb/reseed.sh`), pictures (walker `--only` + `press/pics.mts`), presses (`press/f2.mts`), lane-B flow re-run (`press/flowsB.mts`) + `press/nov.mts`, clean-up.

## Items
| item | files:lines | verified by | result |
|---|---|---|---|
| F2-1 holiday year field | `src/app/app/sys/[id]/hr/settings/page.tsx:8` (import) · `:480` (`HrYearField name="year" defaultValue={String(year)} testId="hr-settings-holiday-year"`) | F2-S2 F2-Y1 A-S16 A-N3 · pictures · presses (below) | see below |
| F2-3 action returns its refusals | `src/lib/modules/hr/actions.ts:417–472`: both key tests → `leaveRefusal("noPermission")` (same `evaluate(memberOf(auth), …)` query `assertHrCan` made; second one with the target's unit) · not linked → `leaveRefusalOf(LEAVE_NO_EMPLOYEE)` · `requestLeave` in try/catch: `HrLeaveRequestError` → `{ ok:false, code, reason: e.message }`, anything else rethrown · success `{ ok:true }` after `revalidate` · helpers `REQUEST_MSG`, `leaveRefusal`, `leaveRefusalOf` (private) | F2-S1 F2-L2 F2-L3 F2-L4 F2-L5 F2-L6 | see below |
| F2-3 flash | `src/app/app/sys/[id]/hr/leave/page.tsx:15–22` module-level server action `requestLeaveFromPage(systemId, fd)` (bound with the page's id; redirects to the leave page, `?lmsg=<code>` on refusal) · `:26–28` allowlist = keys of `hr.leave.requestMsg` · `src/lib/modules/hr/ui.tsx:318` `role="alert"` `data-testid="hr-leave-request-flash"` | F2-L7 · presses | see below |
| F2-3 form rule | `src/lib/modules/hr/ui.tsx:252–253` (`hadLeaveForm` = the old rule · `showLeaveForm = hadLeaveForm && evaluate(hrViewerOf(auth), { module: "hr", action: "hr.leave.request" })`) · `:319` the line `data-testid="hr-leave-request-none"` (text = `hr.leave.requestMsg.noPermission` = th/en of `hr.hub.noAccess`) | F2-L1 · pictures · presses | see below |
| messages | `src/messages/{th,en}/common.json` block `hr.leave.requestMsg` (22 keys) | F2-M1 | th = the existing sentences byte for byte (checked by F2-M1); en: short English ≤ 100 characters for every code (`failed` = en of `hr.leave.cancelMsg.failed`) |
| inventory | `scripts/hr-ui-inventory.json`: `hr-leave-request-flash`, `hr-leave-request-none` (`wo: "VIS-5e"`) | inventory checks of vis-5e | done |
