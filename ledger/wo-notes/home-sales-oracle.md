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

## 5. Checks — `scripts/qc-home-sales.mts`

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
