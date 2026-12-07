# HOME-SALES — builder notes (7 Dec 2026)

Tree `/root/projects/shark-hr-hf` · branch `hotfix/home-sales-by-permission` · on top of f5cac8290 · DB `hf_tenant` via `scripts/qc-hf.sh`.
Touched: `src/lib/dashboard/widgets.ts`, `src/lib/dashboard/actions.ts`, `src/app/app/page.tsx`. Not touched: `DashboardCustomizer.tsx` (props keep their shape), `scripts/qc-*`, `prisma/`, `evaluate`, `listPending`, `canDecideStep`, POS/member access functions. No new permission key. No production build, no pictures (reviewer first).

## 1. Per ruling

| Ruling | Where | Existing function reused | Checks |
|---|---|---|---|
| Key→rule table | `widgets.ts:75-84` `WIDGET_RULES`, `:87` `visibleWidgetKeys` (a key without a rule is hidden) | — | `HID`, `CUST2` |
| 1 sales cards iff `pos.report.view` | `widgets.ts:63-72` `salesScope` (null → three sales cards hidden) | `evaluate` (`core/rbac.ts:32`) with `REPORT_PERMISSION` (`pos/reports.ts:28`); result type `PosUnitScope` (`pos/access.ts`) | `SALES+`, `SALES-` |
| 2 sales over viewer's branches | `widgets.ts:45-49` `seesWholeShop`, `:63-72`, `:183-185`, where-clauses `:207,216,225` | per-branch `evaluate`; `isUnitScoped` + `toMemberActor` (`member/access.ts:80,86`) for "empty list of a manager = whole shop"; `posScopeUnitIds` (`pos/access.ts`) | `SALES@A`, `SALES+ manager[]`, ℹ️ staff[] |
| 3 shop orders + appointments per branch | `widgets.ts:55-57` `viewerBranchIds`; shop orders `:256-266`; appointments `page.tsx:78-89` | `filterAccessibleUnitIds` (`core/rbac.ts:69`); whole-shop meaning as ruling 2 | `SHOP+`, `SHOP@A`, `APPT+`, `APPT@A` |
| 4 `newCustomers7d` iff `member.report.view` | `widgets.ts:79` | `hasMemberPerm` (`member/access.ts:130`) | `MEMBER+`, `MEMBER-` |
| 5 approvals = what the viewer can decide | `widgets.ts:251-254`; rule `:82` (always shown; 0 when nothing to decide) | `listPending` (`approval/service.ts:410`) | `A0`, `APPROVAL=` |
| 6 checklist, "ระบบที่เปิดใช้", unit/system cards | not touched | — | `R6` |
| already clear: low stock / pending leaves | `widgets.ts:80-81` | `canReadInventory` (`core/rbac.ts:58`); `evaluate(hr.leave.read)` | `STOCK±`, `LEAVE±` |
| Hidden card never reaches the response | `page.tsx:63-64` (visible keys), `:90-93` (layout filtered before `runWidgets`), `:105-107` (metas of visible cards only); `runWidgets` filters again `widgets.ts:180-181` | `visibleWidgetKeys` | `HID`, `CUST2`, `L1-L3` |
| Save keeps cards the saver cannot see; cannot add a hidden key | `widgets.ts:136-169` `saveDashboardLayout(ctx, keys, viewer?)`; `actions.ts:31` passes the viewer | `visibleWidgetKeys` | `CUST3-CUST10` |
| Limited home (no `calendar.event.read`) | `page.tsx:28-41` — same gate, same markup; only the membership object got a name | `evaluate` | `L1-L3`, `qc-home-no-calendar` |

Behaviour details:
- `seesWholeShop`: OWNER, `["*"]`, or MANAGER with an empty list. STAFF with an empty list is not whole-shop (ruling after pass 2): sales cards hidden, shop orders 0, appointments 0.
- Sales for a branch-limited viewer: `unitId IN (branches of unitAccess where evaluate(pos.report.view, unitId) passes)`; whole-shop viewers: the query of today (no unit filter).
- Save as a restricted viewer: stored slots of cards the saver sees are refilled in the sent order, hidden cards stay in their slots, extra sent keys are appended, sent duplicates collapse. A sent key the saver cannot see is refused with the same message as an unknown key ("ไม่รู้จักการ์ด: …") and nothing is written. A saver who sees every stored card: the row is exactly what was sent. No stored row yet: the default four cards count as the stored layout for the merge.
- `runWidgets(ctx, keys)` and `saveDashboardLayout(ctx, keys)` without a viewer keep the old shop-wide behaviour (`qc-dashboard-builder` calls them that way). The page and the action always pass the viewer.

## 2. Suites

| Suite | Base | After |
|---|---|---|
| `qc-home-sales` | 109/205 (oracle notes) | 205/205 · 205/205 (two runs) |
| `qc-home-no-calendar` | 13/13 | 13/13 · 13/13 |
| `qc-dashboard` | 7/7 | 7/7 |
| `qc-dashboard-builder` | 6/6 | 6/6 |
| `qc-add-system-modal` | 10/10 | 10/10 |
| `scripts/fitness.mts` through `qc-hf.sh` | 53/53 | 53/53 |
| `scripts/fitness.mts` without env | 53/53 | 53/53 |
| `pnpm typecheck` | — | exit 0 |

Base figures of the three side suites and fitness were taken on this branch before any `src/` edit. Logs: `/tmp/hs-build/{base,after,run1,run2}`.

## 3. Query count on `/app` (counted from the code, not measured)

Only the part this ticket changes: the appointment count + the widget block. The rest (units, systems, links, layout row, announcements, checklist, calendar) is the same number of queries. N = number of SHOP units.

| Viewer · layout | Before | After |
|---|---|---|
| Owner · default 4 cards | 7 | 7 |
| Owner · all 8 cards | 13 + N | 15 (14 when no request is pending) |
| Staff with only `calendar.event.read`, `*` · default 4 cards | 7 | 1 |
| Staff with only `calendar.event.read`, `*` · all 8 cards | 13 + N | 5 |
| Staff with only `calendar.event.read`, empty branch list · all 8 cards | 13 + N | 3 |
| Staff `pos.report.view` only, `*` · all 8 cards | 13 + N | 9 |

- Approvals: 1 `count` → `listPending` = 1 `findMany` of all PENDING requests (full rows) + 1 `findMany` of steps. Heavier than a count on a shop with many pending requests; that is the function the ruling names.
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

- No production build, no pictures, no browser run of the customizer (edit mode clicked by hand).
- Query counts are read from the code, not measured.
- Named approver without `approval.request.decide`: the card counts their requests (`listPending` has no key check) — oracle open point 4, not checked.
- A save that sends a hidden key is refused; no suite check covers it (oracle open point 6).
- Appointments for a branch-limited viewer are filtered against non-archived units (the page's unit list); an appointment of an archived unit is counted only for whole-shop viewers.
- `widgets.ts` now imports `REPORT_PERMISSION` from `pos/reports.ts` (large module) into the `/app` server bundle; effect on build size / cold compile not measured.
- Dev server only (`next dev`), not the webpack production build.
