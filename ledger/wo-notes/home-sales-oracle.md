# HOME-SALES — oracle notes (survey + red checks)

Tree `/root/projects/shark-hr-hf` · branch `hotfix/home-sales-by-permission` · base `1269774f4` · test DB `hf_tenant` via `scripts/qc-hf.sh`.
Oracle did not touch `src/` or `prisma/`. New file: `scripts/qc-home-sales.mts`.

## 1. What the home page renders (`src/app/app/page.tsx`)

Single gate today: `evaluate(m, {module:"calendar", action:"calendar.event.read"})` with no `unitId` (page.tsx:28-42).
Fail → card `home-limited`, no shop query. Pass → everything below, with no further permission check.

| # | Figure | Source | Scope | Home check today | Existing rule elsewhere |
|---|---|---|---|---|---|
| 1 | `salesToday` ยอดขายวันนี้ | `runWidgets` `src/lib/dashboard/widgets.ts:110` — `posSale.aggregate`, first POS system only | whole shop, all branches | none | (a) `pos.report.view` per branch: `/pos/reports` page.tsx:46, `reports.ts:28` `REPORT_PERMISSION`, secretary digest `canReadSystem("pos")` `src/lib/ai/secretary/digest.ts:282` + `viewerScope` :76 (per-branch sum). (b) `pos.sale.create` per branch: POS system page today-card `reports.ts:30` `CARD_PERMISSION`, `posSalesScope` `src/lib/modules/pos/access.ts:28`, used at `src/app/app/sys/[id]/page.tsx:72` (HF-POS-PAGES) |
| 2 | `sales7d` ยอดขาย 7 วัน | widgets.ts:120 | whole shop | none | (a) as above — every multi-day range is a report (`pos.report.view`). (b) POS system page also shows the all-time total to `pos.sale.create` holders, branch-scoped (`sys/[id]/page.tsx:148,177`) |
| 3 | `billsToday` บิลวันนี้ | widgets.ts:129 | whole shop | none | same as 1; bill list = `pos.sale.read` or `pos.sale.create` per branch (`posSalesReadScope` access.ts:39) |
| 4 | `newCustomers7d` สมาชิกใหม่ 7 วัน | widgets.ts:136 — `customer.count`, first MEMBER system | whole shop | none | `member.report.view` (`hasMemberPerm`) — member reports page `src/app/app/sys/[id]/member/reports/page.tsx:40` (new members per month is a KPI there). Laxer: module read `canReadMember` `src/lib/modules/member/access.ts:107` (OWNER/MANAGER or any `member.*` key) |
| 5 | `lowStockCount` สต็อกใกล้หมด | widgets.ts:143 — `invItem.findMany` + `needsReorder` | whole shop | none | `canReadInventory` `src/lib/core/rbac.ts:60` (HF-INV-0) — `requireInventoryPage` `src/lib/modules/inventory/guard.ts:73`, digest.ts:288 |
| 6 | `pendingLeaves` ใบลารออนุมัติ | widgets.ts:152 — `hrLeave.count` PENDING | whole shop | none | `hr.leave.read` — digest.ts:297; calendar leave events `src/lib/modules/calendar/service.ts:130`. Note: the HR hub itself (`HrHub` `src/lib/modules/hr/ui.tsx:505-509`) lists pending leaves after `requireTenant()` only |
| 7 | `pendingApprovals` คำขอรออนุมัติ | widgets.ts:157 — `approvalRequest.count` PENDING | whole shop | none | `approval.request.decide` — digest.ts:295 ("shop-wide number — deciders only"). `/app/approvals` shows only requests the viewer can decide (`listPending` → `canDecideStep` `src/lib/modules/approval/service.ts:238,410`) + own requests |
| 8 | `shopOrdersPending` ออเดอร์ร้านค้ารอชำระ | widgets.ts:160 — `shopOrder.count` over every SHOP unit | whole shop | none | branch access only: `requireUnit` (`src/lib/core/context.ts:71`) on `/app/u/[unitSlug]/shop/orders/page.tsx:36`; digest counts only the viewer's branches (digest.ts:74-78, 234). No permission key |
| 9 | นัดหมายวันนี้ (stat) | page.tsx:74 — `appointment.count` tenant-wide (shown only if a BOOKING unit exists) | whole shop | none | branch access: calendar service filters appointments with `filterAccessibleUnitIds` (`calendar/service.ts:70`); `requireUnit` on `/app/u/[unitSlug]/booking/page.tsx:57`; digest `bookingUnitIds` |
| 10 | ระบบที่เปิดใช้ (stat) + system/unit cards | page.tsx:68-73 — names and link counts of every unit and system | whole shop | none | no figure; names only. The `/app` layout drawer reads the same lists (`src/app/app/layout.tsx:53-57`) |
| 11 | รายการตามวัน (calendar events) | `getCalendarEventsAction` → `calendar/service.ts` | viewer's branches; leave events need `hr.leave.read` | `calendar.event.read` (assertCan) | same code as `/app/calendar` — already consistent |
| 12 | Onboarding checklist | `onboardingChecklist` `src/lib/platform/onboarding-drip.ts:26` — six done/not-done booleans | whole shop | none | no figure beyond "n/6"; no existing rule |
| 13 | Platform announcement | `activeAnnouncements` `src/lib/announce/service.ts` | platform-wide text | none | not shop data |

Default layout (shop never customised) = cards 1-4. Saving the layout already needs `dashboard.layout.update` (`src/lib/dashboard/actions.ts:28`).
`DashboardCustomizer` receives `values` (raw satang/counts) for the layout keys and the labels of all 8 widgets.
`src/lib/dashboard/service.ts` (`dashboardSummary`) has no caller under `src/` (only QC scripts import it).

## 2. Viewer matrix today (base 1269774f4)

Fetched from a dev server on :3274 (`qc-home-sales.mts`, layout set to all 8 cards) unless marked "code".

| Viewer | Home | Figures received |
|---|---|---|
| OWNER | full | all 8 cards, shop-wide |
| MANAGER, all branches | full | all 8, shop-wide |
| MANAGER, branch A only | full | all 8, shop-wide (total includes branch B; branch-B shop orders) |
| MANAGER, `unitAccess []` | full | all 8, shop-wide |
| STAFF, only `calendar.event.read` | full | all 8, shop-wide |
| STAFF, calendar + unrelated keys (crm/kanban/hr.leave.request) | full | all 8, shop-wide |
| STAFF, calendar + pos / member / inventory / hr keys | full | all 8, shop-wide (each also gets the other systems' figures) |
| STAFF, calendar + pos keys, branch A only | full | shop-wide total incl. branch B; branch-B shop orders |
| STAFF, no keys | limited (`home-limited`) | none |
| STAFF, pos keys but no `calendar.event.read` | limited | none |
| OWNER of another shop, `shark_tenant` cookie pointing here | — | none of this shop's figures |
| นัดหมายวันนี้ for any full-home viewer | — | tenant-wide count (code only, not fetched) |

## 3. Branch scope

No card respects the member's branch list. Widgets 1-8 and the appointment count are tenant-wide; only the calendar list is branch-filtered.

## 4. Proposed rule per card

Shown iff:
- 4 `newCustomers7d`: `member.report.view` (`hasMemberPerm`).
- 5 `lowStockCount`: `canReadInventory(m)`.
- 6 `pendingLeaves`: `evaluate(m, hr.leave.read)`.
- 7 `pendingApprovals`: `evaluate(m, approval.request.decide)`.
- 1-3 sales cards: a POS key — which one needs a ruling (below).

Needs an owner/controller ruling:
1. Sales cards: `pos.report.view` (reports page, secretary digest, AI sales tools) or `pos.sale.create` (POS page today-card, HF-POS-PAGES)? A cashier holds the second, not the first. `sales7d` has no `pos.sale.create` precedent other than the all-time total on the POS page.
2. Branch scope of the sales cards. Both POS rules are per branch. A per-branch sum makes MANAGER with `unitAccess []` see 0, which contradicts `qc-home-no-calendar` H1 (manager created with `unitAccess []` must see the shop total).
3. `shopOrdersPending` and นัดหมายวันนี้: the only existing rule is branch access (no key). Count only the viewer's branches, or hide?
4. `newCustomers7d`: `member.report.view` (proposed) or the laxer `canReadMember`?
5. `pendingApprovals` for STAFF holding `approval.request.decide`: shop-wide count (digest) or only requests they can decide (approvals page)?
6. Checklist and unit/system name cards: leave as is?

Smallest change: a key→rule table next to `WIDGETS` in `src/lib/dashboard/widgets.ts`; in `page.tsx` build the membership once, call `runWidgets` with only the allowed layout keys (no query for hidden cards) and give `DashboardCustomizer` the allowed keys to display while keeping the full layout for edit mode (so a save does not drop hidden cards). `digest.ts` `canReadSystem` already encodes rules 4-7 but lives under `src/lib/ai/secretary`.

## 5. Checks — `scripts/qc-home-sales.mts` (pass 1 · superseded by § 6 "pass 2")

Fixture: 1 shop, branches A and B, POS/MEMBER/INVENTORY/HR systems, 1,913 paid bills (A ฿99,864.43 · B ฿13,157.11 · total ฿113,021.54), 1,357 customers, 1,468 low-stock items, 1,579 pending leaves, 1,246 pending approvals, 1,135 pending shop orders, layout = all 8 cards. Each number is searched in the page HTML and in a separate `RSC: 1` response, in displayed and raw form.

Viewers (all branches, all hold `calendar.event.read`): owner · manager · staff+calendar · staff+unrelated · staff+pos (`pos.report.view`+`pos.sale.create`+`pos.sale.read`) · staff+member (`member.customer.read`+`member.report.view`) · staff+inventory (`inventory.item.read`) · staff+hr (`hr.leave.read`+`hr.leave.decide`). Pass-viewers hold every candidate key, fail-viewers hold none, so the checks hold under either answer to rulings 1 and 4.

| Id | Meaning | Count | Base |
|---|---|---|---|
| `P1 <viewer>` | /app 200, full home | 8 | 8 green |
| `<GROUP>+ <viewer>` | passes the rule → still sees the figure | 14 | 14 green |
| `<GROUP>- <viewer>` | fails the rule → figure absent from HTML and RSC | 26 | 26 red |
| `L1`/`L2` | no `calendar.event.read` (with and without pos keys) → limited card, no figure | 4 | 4 green |
| `X1` | owner of another shop gets none of this shop's figures | 1 | green |
| `Z1` | no residue (deletes + recount) | 1 | green |

GROUP = SALES, MEMBER, STOCK, LEAVE, APPROVAL. APPROVAL+ is checked for owner and manager only.
Base run: 54 checks, 28 green, 26 red — every red is "status 200 · figure present". `qc-home-no-calendar` in the same server run: 13/13.
ℹ️ lines (not scored): shop-orders visibility per viewer, and what branch-limited viewers receive.
No check: shop orders, appointments, branch scope, checklist (rulings 2, 3, 6).

Run (one iso unit, server inside it):
`ISO_MEM=10G bash scripts/iso.sh bash scripts/qc-hf.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 bash <runner>` where the runner sets a random `SESSION_SECRET`, starts `pnpm exec next dev -p 3274`, waits for `/login`, runs `HOME_BASE=http://127.0.0.1:3274 pnpm exec tsx scripts/qc-home-sales.mts` then `qc-home-no-calendar.mts`, kills the server by PID and checks the port.

## 6. Pass 2 — owner rulings of 7 Dec turned into checks

Oracle did not touch `src/` or `prisma/`. Changed: `scripts/qc-home-sales.mts` (rewritten, 205 checks). New: `scripts/qc-home-sales-run.sh` (runner, no secret). `scripts/qc-home-no-calendar.mts` untouched.

### 6.1 Source rule per ruling (expected values)

| Ruling | Expected value comes from |
|---|---|
| 1 sales cards iff `pos.report.view` | `REPORT_PERMISSION` `src/lib/modules/pos/reports.ts:28`; reports page `src/app/app/sys/[id]/pos/reports/page.tsx:46`; `canReadSystem("pos")` `src/lib/ai/secretary/digest.ts:281-282`. Not `CARD_PERMISSION` (reports.ts:30) |
| 2 branch scope of sales | per-branch `evaluate(m,{module:"pos",action:"pos.report.view",unitId})` — `src/lib/core/rbac.ts:22,32`; `scopeOf` reports.ts:405,412-419; `viewerScope` digest.ts:70-76. "All branches" for OWNER / `*`: reports.ts:412, rbac.ts:71. Empty list of a MANAGER = whole shop: `coversUnit` / `isUnitScoped` `src/lib/modules/member/access.ts:62-66,80-83` (same meaning `src/lib/modules/reports/actions.ts:62-65`, `crm/visibility.ts:252`). The POS rules themselves give an empty list nothing — the owner's ruling picks the member meaning for managers |
| 3 shop orders + today's appointments per branch | `filterAccessibleUnitIds` rbac.ts:69-73 as used by `calendar/service.ts:70`; digest.ts:74,77-78 (`bookingUnitIds`/`shopUnitIds`), :234 (shop orders), :207-210 (appointments). No permission key. Manager with empty list = whole shop per ruling 2/3 (member/access.ts:62-66) |
| 4 `newCustomers7d` iff `member.report.view` | `hasMemberPerm(actor,"member.report.view")` member/access.ts:130; `src/app/app/sys/[id]/member/reports/page.tsx:40`. Not `canReadMember` (access.ts:107) |
| 5 `pendingApprovals` = requests this viewer can decide | `listPending(ctx, m)` `src/lib/modules/approval/service.ts:410` (filter `canDecideStep` :238), called by `/app/approvals` `src/app/app/approvals/page.tsx:33`. The suite calls `listPending` itself for every viewer and compares the page with `.length` (check `A0` pins the function to the fixture numbers) |
| 6 checklist + "ระบบที่เปิดใช้" | no rule — compared with the owner's own page |
| already clear | `lowStockCount`: `canReadInventory` rbac.ts:58 · `pendingLeaves`: `evaluate(hr.leave.read)` digest.ts:297 |

### 6.2 Fixture

1 shop; SHOP units A, B; BOOKING units A, B ("branch A" of a limited viewer = SHOP A + BOOKING A); POS linked to SHOP A and B.
Sales: A ฿99,887.43 / 1,123 bills · B ฿13,157.11 / 813 bills · shop ฿113,044.54 / 1,936 bills (all today, so `salesToday` = `sales7d`).
Shop orders pending: A 1,691 · B 1,135 · shop 2,826. Appointments today (Bangkok): A 1203 · B 1402 · shop 2605.
Customers 1,357 · low stock 1,468 · pending leaves 1,579.
Approval requests (all PENDING, requested by the owner), 4 piles: OWNER step 1,411 · MANAGER step 1,523 · step naming staff X (`approverUserId`) 1,307 · MANAGER step bound to SHOP B 1,205 · total 5,446.
`listPending`: owner 5,446 · manager `*` 2,728 · manager@A 1,523 · manager `[]` 1,523 · staff X 1,307 · any other staff 0.
Layout = all 8 cards. Every number is unique in the fixture; searched in the HTML and a separate `RSC: 1` response, displayed and raw.

Viewers (all hold `calendar.event.read`; `*` unless marked): owner · manager · staff+calendar · staff+unrelated · staff+pos (3 pos keys) · staff+member (2 keys) · staff+inventory · staff+hr · cashier (`pos.sale.create`+`pos.sale.read`) · staff+report (`pos.report.view` only) · staff+member-read (`member.customer.read` only) · staff+member-report (`member.report.view` only) · staff+report@A · manager@A · staff+calendar@A · manager[] · staff+report@A+B (all four units listed) · staff+decide-X (`approval.request.decide` + named approver) · staff+decide-none (`approval.request.decide`, nothing waits for them).

### 6.3 Check ids

| Id | Meaning | Count | Base |
|---|---|---|---|
| `A0` | `listPending` returns the fixture numbers (source of ruling 5) | 1 | green |
| `P1 <v>` | /app 200, full home | 19 | green |
| `SALES+ <v>` | R1/R2: holds `pos.report.view`, all branches → shop total + bill count | 6 | green |
| `SALES@A <v>` | R2: branch A → A's sum + A's bill count shown; shop total, B's sum, shop bill count absent | 2 | red |
| `SALES- <v>` | R1: no `pos.report.view` → no sum, no bill count | 11 | red |
| `MEMBER+`/`MEMBER-` | R4: `member.report.view` | 6 / 13 | green / red |
| `STOCK+`/`STOCK-` | `canReadInventory` | 5 / 14 | green / red |
| `LEAVE+`/`LEAVE-` | `hr.leave.read` | 5 / 14 | green / red |
| `APPROVAL= <v>` | R5: own decidable count shown (if > 0), no other approval figure of the shop | 19 | owner green, 18 red |
| `SHOP+`/`SHOP@A` | R3: shop orders pending, shop total / branch A only | 16 / 3 | green / red |
| `APPT+`/`APPT@A` | R3: "นัดหมายวันนี้" stat, shop total / branch A only | 16 / 3 | green / red |
| `HID <v>` | cards the viewer may not see: label and key absent from HTML/RSC (customizer props) | 15 | red |
| `R6 <v>` | checklist text and "ระบบที่เปิดใช้" equal to the owner's | 19 | green |
| `L1`/`L2`/`L3` | no `calendar.event.read` → limited card, no figure, no card label/key | 6 | green |
| `X1` | owner of another shop gets nothing | 1 | green |
| `CUST1` | customizer viewer (`dashboard.layout.update` + `member.report.view`) sees own cards | 1 | green |
| `CUST2` | that viewer: hidden cards' value + label + key absent | 1 | red |
| `CUST3` | save action answers ok | 1 | green |
| `CUST4`, `CUST7` | after that viewer saves (reorder / remove one), the 5 cards hidden from them are still in the stored row | 2 | red |
| `CUST5`, `CUST6` | their reorder and their removal take effect; no duplicate/unknown key | 2 | green |
| `CUST8`, `CUST9` | owner save stores exactly what was sent (reorder of 8; cut to 3) | 2 | green |
| `CUST10` | no `dashboard.layout.update` → not saved, row unchanged | 1 | green |
| `Z1` | no residue | 1 | green |

Base (9ab521a90 code = main 1269774f4): **205 checks · 109 green · 96 red**. `qc-home-no-calendar` in the same server run: 13/13.
Reds by ruling: R1 `SALES-` 11 · R2 `SALES@A` 2 · R3 `SHOP@A` 3 + `APPT@A` 3 · R4 `MEMBER-` 13 (the single-key case is `MEMBER- staff+member-read`) · R5 `APPROVAL=` 18 · already-clear rules `STOCK-` 14 + `LEAVE-` 14 · hidden card reaches the page `HID` 15 + `CUST2` · save drops hidden cards `CUST4`, `CUST7`.
ℹ️ (not scored): STAFF with `unitAccess []` (with and without `pos.report.view`) — today gets shop totals.

### 6.4 Open points (not decided by the rulings — nothing scored)

1. **Manager and ruling 5.** By the approvals page's rule a MANAGER decides only MANAGER-role steps in branches they can open (`canDecideStep` service.ts:238-248). So `APPROVAL= manager` expects 2,728, not the 5,446 shown today; manager@A and manager[] expect 1,523. "Owner and unrestricted manager see exactly what they see today" holds for this card only when no pending request waits on an OWNER step. Keeping the manager at the shop-wide count would need a rule that does not exist.
2. **`qc-home-no-calendar` H1 `staff+calendar`** asserts that a STAFF member with only `calendar.event.read` still receives the sales figure. Ruling 1 removes it. The suite is 13/13 on the base and that one check goes red once ruling 1 is built (12/13). The builder cannot edit `scripts/qc-*`; the controller has to decide (smallest amendment: for `staff+calendar` drop `h.html.includes(SALE)` from H1, keep the rest).
3. **STAFF with an empty branch list.** Ruling 2/3 names the empty list of a manager. For STAFF the existing rules disagree (POS/calendar/digest: no branch; member/CRM: whole shop). Info line only.
4. **Named approver without `approval.request.decide`.** `listPending` lists the request (no key check); the decide action also asserts the key (`src/lib/modules/approval/actions.ts:169`). Fixture viewers hold both; the case is not checked.
5. **`pendingApprovals` for a viewer who can decide nothing**: shown with 0 or hidden — not asserted either way (only: no other approval figure). The customizer checks run on a layout without this card for that reason.
6. Hidden keys sent by the client in a save (a viewer posting `salesToday` they cannot see) — not asserted.
7. Branch scope of `newCustomers7d`, `lowStockCount`, `pendingLeaves` for branch-limited viewers — no ruling, not asserted (manager@A is expected to see the shop numbers as today).

### 6.5 Contract for the builder

Will need to touch: `src/lib/dashboard/widgets.ts` (rule per card; `runWidgets` given the viewer — membership, userId — and computing sales / shop orders over the viewer's branches, approvals through `listPending`), `src/app/app/page.tsx` (membership built once; appointment count over the viewer's branches; only the viewer's cards — keys, labels, values — passed to `DashboardCustomizer`), `src/app/app/DashboardCustomizer.tsx` only if its props change, `src/lib/dashboard/actions.ts` / `saveDashboardLayout` (merge: keep stored keys the saving viewer cannot see).

Must not change:
- `saveDashboardLayoutAction(keys: string[])` — exported name, file `src/lib/dashboard/actions.ts`, one array argument, `{status:"ok"}` on success, `dashboard.layout.update` still required. The suite finds the action id by `exportedName` in `.next/dev/server/server-reference-manifest.json` (or `.next/server/…`; other dist dir → `HOME_ACTION_MANIFEST=<path>`), posts `[keys]` with `Next-Action`.
- A viewer who sees every card (owner): the stored row is exactly what was sent.
- Stat markup: label `<div>` immediately followed by the value `<div>` for "นัดหมายวันนี้" and "ระบบที่เปิดใช้" (the suite reads the value from the HTML); appointment value printed without thousands separator.
- Card labels of `WIDGETS`; "รายการตามวัน"; `data-testid="home-limited"`; the checklist card and its text; "ภาพรวมวันนี้" may stay or go for a viewer without cards (not asserted).
- The limited home (no `calendar.event.read`) and `/app/calendar`.
- `HID` uses the labels "ยอดขายวันนี้", "ยอดขาย 7 วัน", "สมาชิกใหม่ 7 วัน", "สต็อกใกล้หมด", "ใบลารออนุมัติ" and the 6 keys; "บิลวันนี้" is not used as a label (the app menu already contains it — `L3` is the control).
- No new permission key; no change to `evaluate`, `listPending`, `canDecideStep`, POS/member access functions.

### 6.6 Run

`ISO_MEM=10G bash scripts/iso.sh bash scripts/qc-hf.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 bash scripts/qc-home-sales-run.sh [OUT_DIR] [suite …]`
Default suites `qc-home-sales qc-home-no-calendar`; dev server on :3274 inside the unit, random `SESSION_SECRET`, stopped by PID, port checked. About 3 minutes. Exit code ≠ 0 while any check is red.
