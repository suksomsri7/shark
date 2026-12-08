# WALK-FIX — builder notes (8 Dec 2026 · lane l4 · branch wip/hr-walk-fix from origin/session/hr a108cef05)

Lane DB ep-ancient-truth: `migrate status` = up to date (238 folders) — nothing deployed.

## Defect 1 — /app/calendar 500 (staff / payroll / leave-read viewers)
- Cause (older build): `src/app/app/calendar/page.tsx` → `getCalendarEventsAction` → `assertCan("calendar.event.read")` (`src/lib/modules/calendar/actions.ts:20`) throws ForbiddenError.
- Current head: does NOT reproduce. main hotfix 1269774f4 (in session/hr) already gates the page with `evaluate(...)` and renders the denial card (`data-testid="calendar-denied"`); `assertCan` in the action is unchanged. No code change.
- Proof: qc-hr-walk-fix H1 (none/payroll/leaveRead/keyAll ⇒ 200 + calendar-denied) and H2 (owner ⇒ 200 full calendar) — green on base and on fix.
- Menu: no sidebar/menu link to /app/calendar found (grep src/app, src/components). Only `src/lib/modules/kanban/calendar.ts:198` builds `/app/calendar?d=` item links (home widget) — not changed.

## Defect 2 — «+ ลงเวลาแทน» / Clock in → 500 for a viewer with only hr.employee.create
- Real cause: `clockAction` (`src/lib/modules/hr/actions.ts:136` on base) starts with `assertHrCan(auth, "hr.attendance.clock")` → ForbiddenError "ไม่มีสิทธิ์: hr.attendance.clock" → HTTP 500 on the form POST (dev server log, red run). The button gate `board.canClockFor = canManageHrSettings(viewer)` (`src/lib/modules/hr/judge.ts:507`) checks only hr.employee.create, so the key-all viewer saw the control the action refuses.
- Fix:
  - `judge.ts:30` import evaluate · `judge.ts:507` canClockFor = canManageHrSettings(viewer) && evaluate(hr.attendance.clock) — same two keys as the action.
  - `actions.ts:134-141` member built first; without hr.attendance.clock ⇒ `{ ok:false, reason: "ไม่มีสิทธิ์ลงเวลาแทนผู้อื่น ให้พนักงานลงเวลาด้วย PIN ของตนเอง" }` (the action's existing refusal text). `assertHrCan(auth, "hr.attendance.clock")` kept right after, unchanged.
- Who gains/loses: STAFF with hr.employee.create but no hr.attendance.clock loses the «+ ลงเวลาแทน» button (it never worked for them). Nobody gains access. Members without the clock key now get a Thai refusal instead of a 500.

## Proof
- `scripts/qc-hr-walk-fix.mts` (A: in-process actions + board; H: HTTP via `scripts/qc-hr-walk-fix-run.sh`, next dev :3275, stopped by PID, port checked closed).
- Red (base): hr-WALK-FIX-red.txt — 14/22, findings A1×4 (ForbiddenError), A4, H3, H5×2 (HTTP 500). Green (fix): hr-WALK-FIX-green.txt — 22/22, port closed, server log 0 ForbiddenError. A-only ×2: 12/12, RESIDUE none.

## Defect 3 (controller addition) — member not linked to an employee: /app/me/hr → «กลับหน้าแรก» → /app 500
- Walk build cd417974a (before main cdaa9b39f): PAGE-CRASH "error occurred in the Server Components render" on the client navigation to /app (results.jsonl x5-me-unlinked|N). Cause on that build = the home page calendar/shop queries threw ForbiddenError for a member without calendar.event.read — fixed by main 1269774f4 (`src/app/app/page.tsx`, limited home).
- Current head: does NOT reproduce. Viewer = STAFF, no keys, no HR link (walk "member"). `/app/me/hr` 200 + `hr-me-empty-home`; `/app` 200 + `home-limited`; RSC request for /app (header rsc:1, as the Link navigation) 200, no error digest. Server log: `GET /app 200`, 0 errors. No code change.
- Pinned: qc-hr-walk-fix H7, H8.

## Regression (grep-pinned suites, lane DB)
- green: qc-hr-h0.3 37/37 · qc-hr-h1.1 81/81 · qc-hr-h2.5 79/79 · qc-hr-h2.11 70/70 · qc-hr-h4.3 45/45 · qc-hr-h4.8 48/48
- red, scope judges only (static "files/hunks unchanged since merge X" — candidates for retirement per COMMON §H.1, not edited):
  - qc-hr-priv-2 46/47 S5 (changed src ⊄ PRIV-2 list: judge.ts; actions.ts hunk unmarked/"bare-removal" = the moved `assertHrCan` line)
  - qc-hr-main-merge 10/11 S3 (actions.ts differs from first parent 222b68013 beyond the 17 HF-TENANT port lines)
  - qc-hr-vis-5b 33/34 S3 (pinned body loadAttendanceBoard changed)
- not runnable here: qc-hr-hf-tenant exit 4 (refuses: needs qc-hf.sh hf_tenant DB, not this lane) — nothing written.
- picker: `# LEAN · changed: src/lib/modules/hr/actions.ts src/lib/modules/hr/judge.ts` → 31 HR oracles + 22 cross suites; not all run (controller asked for grep-pinned suites; machine load ~29).
- typecheck: exit 0 · 0 error TS (NODE_OPTIONS=--max-old-space-size=12288 ISO_MEM=14000M, iso + gate lock)

## Fix round (review = ACCEPT WITH FOLLOW-UPS) · 8 Dec
1. `actions.ts` clockAction: hunk now add-only — one line `if (!evaluate(memberOf(auth), { module: "hr", action: "hr.attendance.clock" })) return { ok:false, <existing refusal> }` marked `HR WALK-FIX`, immediately before the original `assertHrCan(auth, "hr.attendance.clock")`, which is back at its original position untouched (commit 3d6ba7598).
2. Merged origin/session/hr 1791c3e79 (HOME-V2) — no conflict (af0f306c7).
3. Scope judges seen red after step 1 (/tmp/qc-hr-walk-fix-r2): priv-2 S5 `outside=judge.ts hunks=hr/actions.ts:unmarked` (outside already retired; hunks part red) · main-merge S3 `actions.ts: differs from the first parent by more than marked port lines` · vis-5b S3 `changed=loadAttendanceBoard` (payroll-rules=true). Registered in `scripts/qc-hr-retired.mts` + one marked ORACLE-EDIT line per suite:
   - qc-hr-priv-2 `S5.hunks` (HR-PRIV-2, cb0fd6e58) — only the "every hunk marked HR PRIV-2" part.
   - qc-hr-main-merge `S3` (HR-MAIN-MERGE, 6d9c23612) — only the line-budget message is dropped; "port line gone", "first parent not reachable" and "17 port lines" keep judging (S1 guards, S2, S4 untouched).
   - qc-hr-vis-5b `S3` (HR-VIS-5b, 8df167086) — only the pinned bodies; payroll-rules sha keeps judging.

## Follow-ups (from the code review — not in this ticket)
- Silent refusal: `clockAction` is wired as a bare `<form action>` (`hr/ui.tsx` HrAttendanceSection), so its `{ok:false, reason}` is never shown — out-of-branch / ended-employee refusals show nothing. Wrap like the correction handlers of the attendance page (closure + redirect with an allowlisted `?msg=` code).
- `src/app/app/sys/[id]/hr/attendance/page.tsx:196` canDecide omits MANAGER on the corrections view — needs a ruling.
- Employee create / update / remove / restore actions start with a throwing `assertHrCan` — check whether any control reaching them is shown to a viewer without the key (same class as defect 2).
- Suite gaps in qc-hr-walk-fix: no MANAGER, no branch-limited STAFF, no `hr.*` wildcard fixtures.
- H8 "no error digest" has no positive control (old walk build not re-run).

## Fix-round results (head before this notes commit: af0f306c7 + retirement edits)
- qc-hr-walk-fix (server :3275) 24/24, RESIDUE none, port 3275 closed · qc-hr-priv-2 47/47 · qc-hr-main-merge 11/11 · qc-hr-vis-5b 34/34 · qc-hr-home-v2 (QC_FORCE=1) 23/23 · qc-hr-h2.5 79/79 · qc-hr-h4.3 45/45 — RESIDUE none in every suite; RETIRED lines printed for priv-2 S5.hunks, main-merge S3, vis-5b S3.
- typecheck exit 0 · 0 error TS (torn gitignored .next/dev/types/{validator.ts,routes.d.ts,cache-life.d.ts} removed first).

## Fix 2 (closing the 1208 final gate reds · branch wip/hr-walk-fix2 from origin/session/hr f9846e61b · lane DB ep-ancient-truth)
Gate 1208 final (head 165237848): qc-hr-h1.1 80/81 (S5.10) · qc-hr-vis-5e 141/143 (D-S2, F2-S1) — all from WALK-FIX's one clockAction line.
1. **h1.1 S5.10** (permission call-site check — stays live, oracle not edited): product fix by order only — the `HR WALK-FIX` early-refusal line now sits ABOVE the `// ทุกสาขา: …` marker, so the marker is again the line directly above the untouched `assertHrCan(auth, "hr.attendance.clock")`. Diff = the two lines swapped, no logic change (actions.ts:135-136). h1.1 81/81.
2. **vis-5e D-S2 / F2-S1** — still red after step 1 (r1: `actions.ts: hunk @131 without "HR VIS-5e · D … ◂"` · `fn:clockAction changed`). Both parts are file/byte freezes of actions.ts for merged ticket HR-VIS-5e (merge ab48e25f3, `merge(hr): VIS-5e lanes A/B/C/D + fix rounds 1-3b`). Registered in `scripts/qc-hr-retired.mts` as `D-S2.acts` and `F2-S1.acts` + one marked ORACLE-EDIT line (+ inline-marked condition) in `qc-hr-vis-5e-d-lib.mts` and `qc-hr-vis-5e-fix2-lib.mts`. Still judged:
   - D-S2: dFnsOk of payroll-actions.ts + payroll-opening-actions.ts · TENANT-V2 pin lines of all three files · guards of cancelLeaveAction (requireTenant · cancelLeave call with hideForeign) · reverseRunAction (assertHrCan hr.payroll.reverse · assertRunAllBranches · hrTargetOwned · reverseRun owner flag) · one (requireTenant · hrTargetOwned · keyGate · ID_RE · saveOpeningYtd viewer) · shared approvals page + opening-ui hunks.
   - F2-S1: TENANT-V2 pin lines · requestLeaveAction present · order requireTenant → hr.leave.request → form reads · both hr.leave.request tests · leaveOnBehalf · hrTarget · employeeOfUser · own system · revalidate · requestLeave call text · no db client · service.ts / privacy.ts / core/rbac.ts unchanged.
3. **Lane-only reds (not retired)**: in this lane BASE = merge-base HEAD session/hr = f9846e61b, so the committed reorder is an unmarked hunk vs BASE → vis-5e D-S1 + F2-N1 [live] and vis-5a S1 + S4 red (r2). On the gate BASE = HEAD (this commit merged) → re-run with QC_VIS5_BASE = QC_VIS5A_BASE = HEAD: vis-5e 143/143 · vis-5a 42/42 (r3).
4. qc-hr-h0.5 66/71 on the lane: S6.2–S6.7 backfill sub-run refuses `🔴 qc4: no .env.qc4` (environment; backfill script not touched; 71/71 on the QC4 gate).

Suites (grep: scripts/qc-*.mts reading hr/actions.ts · hr/judge.ts · clockAction · canClockFor, + suites importing a matching lib; logs /tmp/hr-walk-fix2/r2, r3): see the controller report. qc-hr-hf-tenant matches but needs the qc-hf.sh hf_tenant DB — not run. qc-hr-walk-fix with server :3275 24/24, port closed, server log 0 ForbiddenError. RESIDUE none in every suite.
- typecheck exit 0 · 0 error TS (torn .next/dev/types/{validator.ts,routes.d.ts,cache-life.d.ts} removed first · NODE_OPTIONS 12288 · ISO_MEM=14000M).
