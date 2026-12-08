# HR HOME-V2 — oracle writer notes (8 Dec 2026)

Tree `/root/projects/shark-hr` · branch `wip/hr-home-v2-oracle` cut from `wip/hr-home-v2` 12392a2df · lane DB ep-nameless-sea-aokjm6d2 via `scripts/qc-hr.sh` · port 3271 · no product code touched. Logs `/tmp/hv2o/` (outside the tree).

## 1. New suite `scripts/qc-hr-home-v2.mts` (items 1 + 4) — base 12/20, RED-by-design 8, BASE-EXPECTATION 20/20 (`hr-HOME-V2-red.txt`)
Run: `bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 pnpm exec tsx scripts/qc-hr-home-v2.mts` (`--list` = registry). No server, no date dependence; drives the real functions: `runWidgets` (the home card), `countPending`, `listPending`, `pendingLeaves` + `leaveListScopeOf`. Every check pins an exact fixture number, not only "card = list".

Fixture: shop T (branches A, B, one HR system) + shop T2 (own branch, own HR system).
- Approvals: policy MM (step 1 MANAGER, step 2 MANAGER): g1 7 at step 2 decided at step 1 by M1 · g2 5 decided by M2 · g3 3 at step 1 · g4 4 bound to branch A at step 2 decided by MA (manager [A]) · g5 2 decided by OWNER. Policy XX (both steps name STAFF X): g7 6 at step 2 decided by X · g8 1 at step 1. T2: 8 at an OWNER step.
- Leaves (fixed Jan/Mar 2026 dates): eA (home A) 4 pending + 5 approved · eB (home B) 6 · eN (no branch) 2 · eX (home B, borrowed into A 1–31 Jan) 3 from 10 Jan + 1 from 10 Mar · T2: e2 9 + e2a 11 (e2a carries T's branch-A id).

| id | what it proves | base |
|---|---|---|
| A0 | listPending = fixture (O 28 · M1 14 · M2 16 · MA 17 · X 1 · M[] 17 · HR-key/payroll/plain/self 0 · T2 owner 8) — keeps W6 in the list | ✅ |
| A1 | M1 decided step 1: card = countPending = list = 14 | ❌ 14 · 21 · 21 |
| A2 | M2 same shape: 16 | ❌ 16 · 21 · 21 |
| A3 | branch manager, branch-bound requests: 17 | ❌ 17 · 21 · 21 |
| A4 | STAFF named approver who decided step 1: 1 | ❌ 1 · 7 · 7 |
| A5 | OWNER who decided step 1 still counts them: 28 (T2's 8 excluded) | ✅ |
| A6 | manager unitAccess []: 17 | ✅ |
| A7 | HR-key staff · payroll viewer · plain member · employee self: 0/0/0 | ✅ |
| A8 | T2 owner on T2: 8 | ✅ |
| A9 | static: countPending stays light — no listPending call, no approvalRequest.findMany/findFirst without `select` | ✅ |
| L0 | leave approvals list = fixture (O/“*”/[]/manager “*” 16 · [A] 7 · [B] 10 · manager [A] 7 · [A,B] 14 · T2 owner 20) | ✅ |
| L1 | STAFF hr.leave.read [A]: card = list = 7 | ❌ list 7 · card 16 |
| L2 | STAFF hr.leave.read [B]: 10 | ❌ 10 · 16 |
| L3 | MANAGER [A] (no payroll key): 7 | ❌ 7 · 16 |
| L4 | STAFF hr.leave.read [A,B]: 14 (unassigned not counted) | ❌ 14 · 16 |
| L5 | OWNER: 16 (approved and T2's leaves not counted) | ✅ |
| L6 | unrestricted: STAFF “*” · STAFF [] (HR D-1) · MANAGER “*”: 16 | ✅ |
| L7 | no hr.leave.read (plain · employee self): no card | ✅ |
| L8 | T2 owner on T2: 20 | ✅ |
| Z1 | residue none (both shops, approval tables, HrEmployeeUnit, sweepResidue) | ✅ |

Every red is the finding itself: A1–A4 = F1 (countPending has no W6 term); L1–L4 = F2 (`pendingLeaves` widget = `hrLeave.count({status:"PENDING"})` shop-wide).

## 2. What the builder touches
- **Item 1** `src/lib/modules/approval/service.ts` `countPending` (≈ line 481): subtract, for a non-OWNER viewer, requests where the viewer has a decision with `stepOrder < currentStepOrder` and that otherwise pass `canDecideStep` — e.g. one extra light query `approvalDecision.findMany({ where: { decidedById, request: { status: "PENDING" } }, select: { requestId, stepOrder, request: { select: { policyId, currentStepOrder, unitId } } } })`, de-duplicated per request. Keep groupBy; A9 refuses a `listPending` call or an unselected `approvalRequest.findMany/findFirst`.
- **Item 4** `src/lib/dashboard/widgets.ts` `pendingLeaves` compute (≈ line 247). **Helper to reuse:** `scopedLeaveWhere(ctx, hrScopeOf(viewer.membership))` from `@/lib/modules/hr/scope` (re-exported by `hr/service.ts`) — the same filter the leave approvals list uses (`pendingLeaves(ctx, 100, leaveListScopeOf(m, userId))`, `hr/ui.tsx:1076`, `hr/inbox.ts:103`; `leaveListScopeOf` = `{all}` + `hrScopeOf(m)` for every `hr.leave.read` holder). `null` ⇒ 0; then `hrLeave.count({ where: { status: "PENDING", ...w } })`. Use `hrScopeOf` (HR rule: STAFF `[]` = all branches, D-1), **not** the dashboard's `seesWholeShop`/`viewerBranchIds` (STAFF `[]` = no branch) — L6 pins the HR rule because the card must equal the list. No viewer (internal call) = shop-wide as today.

## 3. Item 2 — home suites on this lane (ORACLE-EDITs, every line marked `ORACLE-EDIT (HR HOME-V2 item 2 …) 8 Dec`)
- `qc-home-sales.mts`, `qc-home-no-calendar.mts`: host guard accepts `HR_QC_HOST_MARK` only when it is one of `HR_QC_LANES` (hr-qc-hosts.mjs) and the URL contains it, beside `HF_QC_HOST_MARK`. Nothing else in `qc-home-no-calendar`.
- `qc-home-sales.mts`: for the one label «ใบลารออนุมัติ» (`CARD_ONLY_LABELS`) `cardWord` judges the card itself — text node `>ใบลารออนุมัติ<` in HTML or the `"label":"ใบลารออนุมัติ"` prop (escaped or not) in the RSC stream — used at the three bare-word sites (HID, L3, CUST2). Other labels, all keys and all value checks unchanged. Plus one unscored ℹ️ line: owner's page — detector sees the real card (positive control): **yes**.
- `qc-home-sales-run.sh`: guard accepts `HR_QC_HOST_MARK` beside `HF_QC_HOST_MARK`; `PORT="${HOME_PORT:-3274}"` (default unchanged; lane ran on 3271).

Run: `ISO_MEM=10G bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 HOME_PORT=3271 bash scripts/qc-home-sales-run.sh <out>`
- with the edits on the V2 base: **qc-home-sales 205/205 · qc-home-no-calendar 13/13**, port closed after, Z1 green both.
- probe (uncommitted temp copy, label edit off = bare-word judging): qc-home-sales 188/205 — 17 reds (HID ×14 every viewer without hr.leave.read, L3 ×2, CUST2), each `พบ: ใบลารออนุมัติ` and nothing else: the message catalogue text, as MAIN-MERGE-2 §5 predicted. No value/key leak.

## 4. Pending ORACLE-EDIT request (for after the builder's item 4 — not made, outside the brief's limit)
`qc-home-sales` LEAVE+ manager@A (unitAccess [A, จอง A]) expects 1579 leaves, but its fixture employee has **no branch** (`hrEmployee.create` line ~190). Once the card follows `scopedLeaveWhere`, manager@A gets 0 → `LEAVE+ manager@A` turns red by design of item 4. Proposed hunk: give the fixture employee `unitId: unitA.id` (manager@A then still sees 1579; owner/staff+hr/manager/manager[] unchanged; no viewer limited to B holds hr.leave.read). Alternative: expect 0 for manager@A. Controller rules.

## 5. Typecheck
Final: `env NODE_OPTIONS=--max-old-space-size=12288 ISO_MEM=14000M bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm typecheck` → **exit 0, 0 errors**.
Before it: (1) heap 8192 → exit 2, 3 syntax errors in `.next/dev/types/validator.ts`, a generated (gitignored) file torn by my own `next dev` runs of item 2 — removed that one file; (2) heap 8192 again → V8 heap OOM (exit 134); (3) heap 12288 (the ctl.sh value) → green.

## 6. Not proven / follow-ups
- A9 is a text check on `countPending`'s body; light-query cost is not measured.
- The home suites ran on dev (`next dev`), not a production build; no pictures (brief: none needed).
- `qc-home-sales` has no viewer that decided an earlier step (F1) and no branch-limited `hr.leave.read` holder with branch-bound leaves (F2) — the new suite covers both; not added there.
- Follow-up: empty-state text when every card is hidden (brief item 3, unchanged).
- Follow-up: `next dev` in a shared tree rewrites `.next/dev/types/*`; a torn `validator.ts` breaks `pnpm typecheck` with errors outside `src/`.
