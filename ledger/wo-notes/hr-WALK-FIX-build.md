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
