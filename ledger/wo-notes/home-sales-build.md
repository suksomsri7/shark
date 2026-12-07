# HOME-SALES — builder notes (7 Dec 2026)

Tree `/root/projects/shark-hr-hf` · branch `hotfix/home-sales-by-permission` · on top of f5cac8290 · DB `hf_tenant` via `scripts/qc-hf.sh`.
Touched: `src/lib/dashboard/widgets.ts`, `src/lib/dashboard/actions.ts`, `src/app/app/page.tsx`. Not touched: `DashboardCustomizer.tsx` (props keep their shape), `scripts/qc-*`, `prisma/`, `evaluate`, `listPending`, `canDecideStep`, POS/member access functions. No new permission key. No production build, no pictures (reviewer first).

## 1. Per ruling

| Ruling | Where | Existing function reused | Checks |
|---|---|---|---|
| Key→rule table | `widgets.ts:77-86` `WIDGET_RULES`, `:89` `visibleWidgetKeys` (a key without a rule is hidden) | — | `HID`, `CUST2` |
| 1 sales cards iff `pos.report.view` | `widgets.ts:65-74` `salesScope` (null → three sales cards hidden) | `evaluate` (`core/rbac.ts:32`) with `REPORT_PERMISSION` (`pos/reports.ts:28`); result type `PosUnitScope` (`pos/access.ts`) | `SALES+`, `SALES-` |
| 2 sales over viewer's branches | `widgets.ts:47-51` `seesWholeShop`, `:65-74`, `:185-187`, where-clauses `:209,218,227` | per-branch `evaluate`; `isUnitScoped` + `toMemberActor` (`member/access.ts:80,86`) for "empty list of a manager = whole shop"; `posScopeUnitIds` (`pos/access.ts`) | `SALES@A`, `SALES+ manager[]`, ℹ️ staff[] |
| 3 shop orders + appointments per branch | `widgets.ts:57-59` `viewerBranchIds`; shop orders `:258-268`; appointments `page.tsx:78-89` | `filterAccessibleUnitIds` (`core/rbac.ts:69`); whole-shop meaning as ruling 2 | `SHOP+`, `SHOP@A`, `APPT+`, `APPT@A` |
| 4 `newCustomers7d` iff `member.report.view` | `widgets.ts:81` | `hasMemberPerm` (`member/access.ts:130`) | `MEMBER+`, `MEMBER-` |
| 5 approvals = what the viewer can decide | `widgets.ts:253-256`; rule `:84` (always shown; 0 when nothing to decide); `approval/service.ts:430-448` `countPending` (round 2, § 7) | `canDecideStep` (`approval/service.ts:238`) — the function `listPending` (`:410`) filters with | `A0`, `APPROVAL=` |
| 6 checklist, "ระบบที่เปิดใช้", unit/system cards | not touched | — | `R6` |
| already clear: low stock / pending leaves | `widgets.ts:82-83` | `canReadInventory` (`core/rbac.ts:58`); `evaluate(hr.leave.read)` | `STOCK±`, `LEAVE±` |
| Hidden card never reaches the response | `page.tsx:63-64` (visible keys), `:90-93` (layout filtered before `runWidgets`), `:105-107` (metas of visible cards only); `runWidgets` filters again `widgets.ts:182-183` | `visibleWidgetKeys` | `HID`, `CUST2`, `L1-L3` |
| Save keeps cards the saver cannot see; cannot add a hidden key | `widgets.ts:138-172` `saveDashboardLayout(ctx, keys, viewer?)`; `actions.ts:31` passes the viewer | `visibleWidgetKeys` | `CUST3-CUST10` |
| Limited home (no `calendar.event.read`) | `page.tsx:28-41` — same gate, same markup; only the membership object got a name | `evaluate` | `L1-L3`, `qc-home-no-calendar` |

Behaviour details:
- `seesWholeShop`: OWNER, `["*"]`, or MANAGER with an empty list. STAFF with an empty list is not whole-shop (ruling after pass 2): sales cards hidden, shop orders 0, appointments 0.
- Sales for a branch-limited viewer: `unitId IN (branches of unitAccess where evaluate(pos.report.view, unitId) passes)`; whole-shop viewers: the query of today (no unit filter).
- Save as a restricted viewer: stored slots of cards the saver sees are refilled in the sent order, hidden cards stay in their slots, extra sent keys are appended, sent duplicates collapse. A sent key the saver cannot see is refused with the same message as an unknown key ("ไม่รู้จักการ์ด: …") and nothing is written. A saver who sees every stored card: the row is exactly what was sent. No stored row yet: the default four cards count as the stored layout for the merge.
- `runWidgets(ctx, keys)` and `saveDashboardLayout(ctx, keys)` without a viewer keep the old shop-wide behaviour (`qc-dashboard-builder` calls them that way). The page and the action always pass the viewer.

## 2. Suites

| Suite | Base | After |
|---|---|---|
| `qc-home-sales` | 109/205 (oracle notes) | 205/205 · 205/205 (two runs) · round 2: 205/205 dev, 205/205 production build |
| `qc-home-no-calendar` | 13/13 | 13/13 · 13/13 · round 2: 13/13 dev, 13/13 production build |
| `qc-dashboard` | 7/7 | 7/7 · round 2: 7/7 |
| `qc-dashboard-builder` | 6/6 | 6/6 · round 2: 6/6 |
| `qc-add-system-modal` | 10/10 | 10/10 · round 2: 10/10 |
| `qc-approval` / `qc-approval-edit` / `qc-approval-wiring` | not run | round 2: 16/16 · 12/12 · 7/7 |
| `scripts/fitness.mts` through `qc-hf.sh` | 53/53 | 53/53 · round 2: 53/53 |
| `scripts/fitness.mts` without env | 53/53 | 53/53 · round 2: 53/53 |
| `pnpm typecheck` | — | exit 0 · round 2: exit 0 |

Base figures of the three side suites and fitness were taken on this branch before any `src/` edit. Logs: `/tmp/hs-build/{base,after,run1,run2}`.

## 3. Query count on `/app` (counted from the code, not measured)

Only the part this ticket changes: the appointment count + the widget block. The rest (units, systems, links, layout row, announcements, checklist, calendar) is the same number of queries. N = number of SHOP units.

| Viewer · layout | Before | After |
|---|---|---|
| Owner · default 4 cards | 7 | 7 |
| Owner · all 8 cards | 13 + N | 15 (14 when no request is pending) — same count after round 2, lighter queries |
| Staff with only `calendar.event.read`, `*` · default 4 cards | 7 | 1 |
| Staff with only `calendar.event.read`, `*` · all 8 cards | 13 + N | 5 |
| Staff with only `calendar.event.read`, empty branch list · all 8 cards | 13 + N | 3 |
| Staff `pos.report.view` only, `*` · all 8 cards | 13 + N | 9 |

- Approvals: 1 `count` → (round 1) `listPending` = 1 `findMany` of all PENDING requests (full rows) + 1 `findMany` of steps → (round 2, review S1) `countPending` = 1 `groupBy` (one row per distinct policy / step order / unit, with a count) + 1 `findMany` of the steps of those policies (4 columns). No request row is loaded.
- Shop orders: 1 + N counts → 1 unit query + 1 count with `unitId IN (…)`.
- Appointments: still 1 count, now chained after the units query (same round, not parallel with it); skipped when the viewer has no branch.
- No system lookup and no figure query runs for a hidden card.

## 4. Who loses what

- OWNER: nothing. (Approvals card = `listPending`, which gives an owner every pending request.)
- MANAGER, all branches or empty list: approvals card drops to the requests a manager can decide (requests waiting on an OWNER step or on a named other person are not counted). Everything else as today.
- MANAGER limited to branches: sales sum / bill count, shop orders and appointments only of their branches; approvals as above and only for their branches. New customers, low stock, pending leaves stay shop-wide (not part of this ticket).
- STAFF with `calendar.event.read` and no other key: loses all sales cards, new customers, low stock, pending leaves; approvals shows 0 (or the requests naming them); shop orders and appointments for their branches. With the default layout the block shows the empty-state text "ยังไม่ได้เลือกการ์ด — กด "ปรับแต่ง"".
- Cashier (`pos.sale.create` / `pos.sale.read`, no `pos.report.view`): loses the three sales cards on the home page (POS page's own card unchanged).
- STAFF with `pos.report.view`: keeps sales (own branches); loses member / stock / leave cards unless they hold those keys.
- STAFF with `member.customer.read` but not `member.report.view`: loses new customers.
- STAFF with an empty branch list: no sales cards even with `pos.report.view`; shop orders 0; appointments 0.
- STAFF with `dashboard.layout.update`: the customizer lists only the cards they can see; saving no longer rewrites the whole stored layout.
- Viewers without `calendar.event.read`: unchanged (limited card).

## 5. ORACLE-EDIT requests

None.

## 6. Not verified

- (round 1) No production build, no pictures, no browser run of the customizer — done in round 2, § 8-9.
- Query counts are read from the code, not measured.
- Named approver without `approval.request.decide`: the card counts their requests (`listPending` has no key check) — oracle open point 4, not checked.
- A save that sends a hidden key is refused; no suite check covers it (oracle open point 6).
- Appointments for a branch-limited viewer are filtered against non-archived units (the page's unit list); an appointment of an archived unit is counted only for whole-shop viewers.
- `widgets.ts` now imports `REPORT_PERMISSION` from `pos/reports.ts` (large module) into the `/app` server bundle; effect on build size / cold compile not measured.
- (round 1) Dev server only — round 2 ran the home suites on the webpack production build.

## 7. Round 2 — review fixes (review: `shark-hr-merge/ledger/wo-notes/home-sales-review.md`, ACCEPT WITH FOLLOW-UPS) · commit 9880637ab

**S1 — `countPending`** `src/lib/modules/approval/service.ts:430-448` (additive; `listPending` and `canDecideStep` untouched). Used at `src/lib/dashboard/widgets.ts:255`.
- One `approvalRequest.groupBy` on `policyId, currentStepOrder, unitId` with `where: { status: "PENDING" }` and `_count` (no sort, no request rows), one `approvalStep.findMany` selecting `policyId, order, approverRole, approverUserId`, then `canDecideStep(m, step, { unitId })` per group and the group counts added up. (The review suggested a `findMany` with a 3-column select; the `groupBy` reads the same three columns and returns one row per combination instead of one per request.)
- Why it equals `listPending(ctx, m).length`:
  1. Same row set: both go through `tenantDb(ctx)` with `where: { status: "PENDING" }`.
  2. Same step: `listPending` takes `steps.find(policyId === r.policyId && order === r.currentStepOrder)`; the pair is unique in the database (`ApprovalStep @@unique([policyId, order])`), so "the first match" is the only match in both functions.
  3. Same decision function, same inputs: `canDecideStep` reads `m`, the step's `approverRole` / `approverUserId` and the request's `unitId` only. Requests in one group share `policyId`, `currentStepOrder`, `unitId`, so they all get the same answer; the group's `_count` is the number of requests `listPending` would keep or drop together.
  4. A request without a matching step is dropped by both.
  - If `canDecideStep` ever reads another request column, its third parameter type changes and `countPending` stops compiling until the column is added to `by`.
- Proof on data: `qc-home-sales` computes the expected card value by calling `listPending` for each of the 19 viewers (`A0` pins those to the fixture) and compares the page with it (`APPROVAL=`) — 205/205 on dev and on the production build.

**N2 — header comment + fitness.** `widgets.ts:8-10` now says: queries go through `tenantDb`, except the one multi-branch `ShopOrder` count (unit-scoped model; `tenantDb` takes one unit at a time), which uses `prisma` with an explicit `tenantId` and `unitId IN (ids from a tenantDb query of this shop)` — the same form as `digest.ts` `pendingPart`. Fitness: F5 ("no raw prisma in modules", baseline ratchet 52) walks `src/lib/modules/**` only (`scripts/fitness.mts:240-241`); F2 is about imports between modules. No fitness rule covers `src/lib/dashboard`, so the direct call is neither allowed nor forbidden by a rule; fitness stays 53/53 in both modes.

Not done this round (as instructed): N1, N3–N8.

## 8. Round 2 — production build

- Built from **9880637ab** (tree clean), webpack (`ACC_V2_BUILD_FLAGS=--webpack`, `NODE_OPTIONS=--max-old-space-size=12288`, `ISO_MEM=16000M`, `SHARK_TSC_PREBUILD_OK=1`, port 3274, random `SESSION_SECRET`, through `qc-hf.sh`) with a temporary untracked copy of `shark-hr/scripts/acc-v2-serve.sh` (removed). One build, about 20 minutes. Then `start` + suites in one iso unit.
- `qc-home-sales` 205/205 · `qc-home-no-calendar` 13/13 against the production server.
- Action id on a production dist: the suite needs nothing extra. It reads `.next/server/server-reference-manifest.json` (present in the webpack build) and finds `saveDashboardLayoutAction` there; `HOME_ACTION_MANIFEST` was not needed. Because the tree also still has `.next/dev/server/server-reference-manifest.json` from the dev runs, the suite first tries the dev id, gets 404, then the production id: the production `server.log` shows 5 lines `Failed to find Server Action "…"` (one per save) from that, plus the expected `ForbiddenError: dashboard.layout.update` of `CUST10`. No other error line. The picture run (browser only): 0 error lines.
- Server stopped by the serve script, port 3274 closed, temporary script removed, `git status` = untracked `scratchpad/` only.

## 9. Round 2 — pictures (production build) · `/root/qc/home-sales/` · script `scratchpad/home-sales-shots.mts` (untracked)

Fixture = the suite's shop (copied builders, same numbers) except 3 + 4 appointments today instead of 1,203 + 1,402 (the day list under the cards made a full-page picture about 200,000 px tall). Full-page pictures. Residue after the run: 0. All opened.

| File (`-1440` = 1440×900, `-390` = 390×844) | Shows |
|---|---|
| `01-owner-*` | all 8 cards, shop totals: ฿113,044.54 ×2, 1,936 bills, 1,357, 1,468, 1,579, approvals 5,446, shop orders 2,826; appointments 7 |
| `02-manager-all-*` | same as owner except approvals 2,728 |
| `03-manager-branchA-*` | sales ฿99,887.43, 1,123 bills, approvals 1,523, shop orders 1,691, appointments 3; members / stock / leaves shop-wide |
| `04-cashier-*` (`pos.sale.create` only) | no sales card; approvals 0, shop orders 2,826; appointments 7 |
| `05-staff-calendar-default4-*` | default four-card layout: the block shows only "ยังไม่ได้เลือกการ์ด — กด "ปรับแต่ง"" and the "ปรับแต่ง" link (review N6) |
| `06-staff-calendar-8cards-*` | approvals 0, shop orders 2,826 only |
| `07-staff-report-branchA-*` (`pos.report.view`, branch A) | sales ฿99,887.43 ×2, 1,123 bills, approvals 0, shop orders 1,691; appointments 3 |
| `08-edit-owner-*` | edit mode: all 8 cards listed with ↑ ↓ ✕ |
| `09-edit-staff-restricted-*` (`dashboard.layout.update` + `member.report.view`) | edit mode: 3 cards listed (new customers, approvals, shop orders); no hidden card name |
| `10-staff-restricted-before-save-1440` | that staff member's page: new customers, approvals, shop orders |
| `11-staff-restricted-after-save-1440` | after moving the first card down and saving: approvals, new customers, shop orders. Stored row before → after: `[salesToday, sales7d, billsToday, newCustomers7d, lowStockCount, pendingLeaves, pendingApprovals, shopOrdersPending]` → `[salesToday, sales7d, billsToday, pendingApprovals, lowStockCount, pendingLeaves, newCustomers7d, shopOrdersPending]` |
| `12-owner-after-staff-save-*` | owner still has all 8 cards; the two the staff member swapped changed places, the five hidden from them are where they were |

Seen in the pictures, none introduced by this ticket except the first:
- `05`: the empty-state text invites a viewer to press "ปรับแต่ง" who cannot save and whose every layout card is hidden (N6 — goes to the owner).
- The "ปรับแต่ง" link is shown to every viewer, including those without `dashboard.layout.update` (as before).
- The onboarding checklist with its "ทำต่อ" links (payment settings, AI) is shown to cashier and staff (ruling 6: unchanged).
- The side menu lists branch B's units for the manager and the staff member limited to branch A (menu, not part of this ticket).
- After "บันทึก" the cards keep the old order for a moment until the page refresh arrives (the first take of picture 11 caught that; retaken after waiting for the refreshed order). Same for the owner, existing behaviour of the customizer.

## 10. Round 2 — not verified

- `countPending` against `listPending` on a shop with multi-step policies in mid-flow (fixture policies have one step); equality there rests on the argument in § 7.
- Query plan / timing of the `groupBy` on a large shop — not measured.
- Pictures were taken on the suite's fixture only; no real shop data. 390 px pictures are of the page, not of the opened side drawer.
- The `Failed to find Server Action` lines were not re-checked on a tree without a leftover dev manifest.
- N1, N3–N8 of the review are untouched.
