# HOME-SALES — code review (independent reviewer, 7 Dec 2026)

Tree `/root/projects/shark-hr-hf` · branch `hotfix/home-sales-by-permission` · `git diff 1269774f4 1ff7c184a -- src`
(3 files, +152 −40: `src/lib/dashboard/widgets.ts`, `src/lib/dashboard/actions.ts`, `src/app/app/page.tsx`).
Read-only review. Nothing was run (no tsx/tsc/build/server/DB). All findings are **verified by reading** unless marked *inferred*.

## Verdict: ACCEPT WITH FOLLOW-UPS

No BLOCKER. No figure, label or key of a card reaches a viewer who fails its rule on any path I could find; no rightful viewer loses a figure the rulings give them; arithmetic for owner / unrestricted viewers is the same query as before; the layout merge cannot drop, reorder or insert hidden cards.

## Findings

### SHOULD-FIX

**S1 — `listPending` on every home render is unbounded** · `widgets.ts:251-254` → `approval/service.ts:410-423`
- Loads every PENDING `ApprovalRequest` of the shop (full rows — 14 scalar columns, no JSON, no relations), no `take`, ordered by `createdAt`, then one `approvalStep.findMany` for the distinct policies, then filters in memory with `steps.find` per request (O(requests × steps)). Before: one `count`.
- Shop with thousands of pending requests: thousands of rows fetched and sorted per `/app` render for every viewer whose layout has `pendingApprovals` (the rule is `() => true`, so that is everyone incl. staff who can decide nothing). Rows are small, so this is slow rather than dangerous; index `[tenantId, status]` covers the filter, not the sort.
- Mitigation already present: `pendingApprovals` is not in the default layout (`DEFAULT_LAYOUT` = first 4), so it runs only where a shop added that card. The approvals page and the AI tools already pay the same cost.
- Smallest fix (follow-up, additive — does not alter `listPending`/`canDecideStep`): a sibling `countPending(ctx, m)` in `approval/service.ts` that selects only `policyId, currentStepOrder, unitId`, drops the `orderBy`, and reuses `canDecideStep`; home calls that.

### NOTE

**N1 — archived branches: limited viewers only** · `page.tsx:65-68,78-88`, `widgets.ts:257-265`
- Owner / `*` / manager-with-empty-list: appointment count has no `unitId` filter (identical query to before, archived units included); shop orders use all SHOP units without a status filter (as before). **No number changes for the owner.** `PosSale.unitId`, `ShopOrder.unitId`, `Appointment.unitId` are all non-nullable, so there is no null-unit row to gain or lose.
- Branch-limited viewer: appointments are counted over non-archived units only (the `units` list has `status ≠ ARCHIVED`), while the calendar list (`calendar/service.ts:38-46,69-70`) and the `shopOrdersPending` card use units of any status. A limited viewer with an archived unit in their list that still has appointments today gets a lower stat than the calendar list shows. Edge case; smallest fix = filter with an id list that does not exclude archived units.

**N2 — shop orders are no longer N+1** · `widgets.ts:265`. One `prisma.shopOrder.count` with explicit `tenantId` + `unitId in (…)` replaces one `tenantDb` count per SHOP unit. Same number (unit ids come from a tenant-scoped query). The file header comment `widgets.ts:8` ("every query goes through tenantDb") no longer matches.

**N3 — save path is slightly stricter than before, only for garbage input** · `widgets.ts:144-147`
- Before, `k in WIDGETS` accepted inherited names (`"constructor"`, `"toString"`, `"__proto__"`) and one-element arrays (`["salesToday"] in WIDGETS` is true). With a viewer (the action always passes one) `visible.has(k)` rejects all of these. Real keys behave exactly as before for a saver who sees every stored card: `next = keys`, stored verbatim (duplicates included, as before; no length cap, as before — bounded by the server-action body limit).
- `saveDashboardLayout` / `runWidgets` without a viewer keep the old behaviour; no caller in `src/` uses that form.

**N4 — read-modify-write without a transaction** · `widgets.ts:149-168`. Two concurrent saves: the later write wins and may be computed from the earlier stored row. Previously a blind overwrite, so not worse; a restricted saver racing an owner could re-instate the hidden cards the owner just removed. Negligible.

**N5 — restricted saver cannot save "none of my cards"** · `widgets.ts:141`. Empty `keys` is refused even when hidden cards would remain in the layout. Same message as before; harmless.

**N6 — empty-state text for viewers with no visible card in the layout** · `DashboardCustomizer.tsx:180-183` (unchanged file). A staff member with only `calendar.event.read` on a shop with the default layout now sees "ยังไม่ได้เลือกการ์ด — กด ปรับแต่ง" and the "ปรับแต่ง" button; saving is refused for them unless they hold `dashboard.layout.update` (the button was shown to everyone before too). Cosmetic.

**N7 — `unitsQuery` is consumed twice** · `page.tsx:65,74,78`. *Inferred*: Prisma promises memoise their execution, so one query; if not, the worst case is one duplicate identical query. No correctness effect; a rejection is handled by `Promise.all` on both branches.

**N8 — pre-existing, unchanged, not introduced here**: "today" on the home cards is Bangkok midnight, the POS reports page uses the system's day cutoff; sales cards use the first POS system only (a limited viewer whose branches sit on a second POS system reads 0, as the owner's total already ignores that system); `lowStockCount` loads all items; `WIDGET_RULES` is exported but used only inside the file.

## Check by check

### 1. Leaks
- `page.tsx:63-64,90-93,105-107,227`: the three props of the client component are all filtered — `layout` (stored ∩ visible), `values` (from `runWidgets(…, viewer)`, which filters again at `widgets.ts:180-181`), `widgets` (metas of visible keys only). `WIDGETS` itself is used only on the server; `DashboardCustomizer.tsx` imports nothing from `widgets.ts`. Per `node_modules/next/dist/docs/01-app/01-getting-started/05-server-and-client-components.md:109-113` the RSC payload holds rendered server output and client-component props — nothing else from the page.
- Hidden card ⇒ no query: `need` is built from the filtered keys (`widgets.ts:190-199`), `compute` runs only for filtered keys (`:271-276`).
- `saveDashboardLayoutAction` is the only export of `actions.ts`; it returns `{status:"ok"}` or `{status:"error", message}`. Messages: "กรุณาเลือกการ์ดอย่างน้อย 1 รายการ" or "ไม่รู้จักการ์ด: <the caller's own input>". A hidden key and an unknown key produce the same message, both thrown before any DB read (`widgets.ts:144-147`) — no oracle for which hidden keys exist or are stored. The action's `revalidatePath("/app")` re-render is produced under the saver's own session, so it is filtered like any render.
- Forged `shark_tenant` cookie: `context.ts:27-29` picks the active membership only among the user's own accepted memberships; a foreign tenant id falls back to the user's first membership.
- Callers: see the table at the end.

### 2. Scope arithmetic
- `salesScope` (`widgets.ts:63-70`): no `pos.report.view` → `null` → three sales cards hidden. Whole shop → no `unitId` filter → the queries at `:206-226` are character-for-character the old ones (statuses `PAID`+`REFUNDED`, `docType SALE`, `grand − refunded`, `todayStart/todayEnd`, `since7d`, first POS system). Limited → `unitId in (viewer's list filtered by per-branch evaluate)`, AND-ed with tenant + system by `tenantDb` (`db.ts:57-60,99-101`).
- Whole shop = OWNER, list containing `*`, MANAGER with `[]` (`seesWholeShop` `:45-49` → `isUnitScoped` `member/access.ts:80-83`). STAFF with `[]` → `false` → `unitIds = []` → scope `null` → no sales card; orders/appointments → `filterAccessibleUnitIds` gives `[]` → 0 (no query). Matches "Rulings after oracle pass 2".
- Stale or foreign unit ids in `unitAccess` cannot widen anything: every query carries `tenantId` (+ `systemId` for sales).
- Orders / appointments: `viewerBranchIds` (`:55-57`) → `filterAccessibleUnitIds`. Archived units: N1.

### 3. Rules are the product's own functions
| Card | Home | Page it mirrors | Difference |
|---|---|---|---|
| sales ×3 | `evaluate(m, pos / REPORT_PERMISSION, unitId)` per branch; scope type + `posScopeUnitIds` from `pos/access.ts` | `pos/reports.ts:405-419` `scopeOf` | Same key, same per-branch `evaluate`. MANAGER with `[]`: page refuses (no allowed unit), home shows the shop total — this is owner ruling 2, not a defect. The scope function is a third copy of the `posSalesScope` shape (`pos/access.ts:28-33`) with another key and the manager-empty rule; acceptable since no existing function has that combination |
| `newCustomers7d` | `hasMemberPerm(toMemberActor(…), "member.report.view")` | `member/reports/page.tsx:39-40` — identical call | none |
| `lowStockCount` | `canReadInventory(m)` | `inventory/guard.ts:22,79` (`inventoryCanRead` is an alias of it) | none |
| `pendingLeaves` | `evaluate(m, hr / hr.leave.read)` | digest `canReadSystem("hr")`, calendar leave events | none found |
| `pendingApprovals` | `listPending(ctx, {…membership, userId}).length` | `approvals/page.tsx:27-33` — same call, same argument shape | none; named approver without the decide key is counted, as on the page |
| `shopOrdersPending`, appointments | `filterAccessibleUnitIds` | calendar service / `requireUnit` | manager `[]` = whole shop by ruling 3; archived units N1 |

Roles walked: owner (all cards, whole shop); manager `*` (all, whole shop; approvals per `listPending`); manager limited (all cards, sales/orders/appointments on own branches, members/stock/leaves shop-wide — out of scope per the brief); manager `[]` (whole shop); staff with exactly one of `pos.report.view` / `pos.*` / `member.report.view` / `member.*` / any `inventory.x` / `hr.leave.read` / `hr.*` (only that card plus approvals + shop orders); cashier with `pos.sale.create` only (no sales card); staff with `[]` branches (no sales card, 0 orders, 0 appointments); plain member without the calendar key (limited card, no query); member of another shop with a forged cookie (own shop only).

### 4. Layout save (`widgets.ts:136-170`, `actions.ts:26-37`)
- Permission unchanged: `requireTenant` + `assertCan(dashboard.layout.update)` before the `try`, exactly as before.
- (a) Hidden cards keep their relative order and their position among the visible slots; visible slots are refilled from the saver's de-duplicated list, extras appended, unused visible slots dropped. Traced: stored `[H1,V1,V2,H2]` + `[V2]` → `[H1,V2,H2]`; + `[V2,V1,V3]` → `[H1,V2,V1,H2,V3]`; no row + default layout hidden to the saver + `[pendingApprovals]` → the four defaults stay, the new card is appended.
- (b) A hidden key is refused; nothing is written.
- (c) Same message and same code path as an unknown key; success result carries nothing.
- (d) Merge path cannot create duplicates or unknown keys (queue is de-duplicated, every element passed `visible.has`). Verbatim path: as before (N3).
- Saver who sees every stored card → `next = keys` → stored exactly as sent.

### 5. Cost
- S1 (approvals). No query inside a loop was added; the old per-unit loop for shop orders is gone (N2). Cards are still computed one after another (`:271-276`, as before). No query for a hidden card. `visibleWidgetKeys` / `salesScope` are pure and run twice per render (page + `runWidgets`) — negligible.

### 6. Everything else
- Limited home (`page.tsx:33-40`): same `evaluate` call with the same membership object, JSX untouched — byte-for-byte the same output. Only the comment above it changed.
- Outside the card block the diff touches nothing: the units query is the same expression hoisted into a variable; checklist, announcement, system cards, stats markup, calendar unchanged.
- `actions.ts`: one call gains the third argument; nothing else.
- No dead code. Stale comment: `widgets.ts:8` (N2).

## `runWidgets` / dashboard-data callers in `src/`
| Caller | Viewer passed | Safe |
|---|---|---|
| `src/app/app/page.tsx:92` `runWidgets({tenantId}, l, viewer)` | yes | yes |
| `src/app/app/page.tsx:90` `getDashboardLayout` | n/a — result filtered by `visibleKeys` before use | yes |
| `src/lib/dashboard/actions.ts:31` `saveDashboardLayout(…, viewer)` | yes | yes |
| `src/app/app/DashboardCustomizer.tsx:65` → the action | via action | yes |
| `src/lib/dashboard/service.ts` `dashboardSummary` | — | no caller under `src/` (scripts only) |
| `scripts/qc-dashboard-builder.mts`, `scripts/qc-home-sales.mts` | none (system level) | not user-facing |

No API route, AI tool or mobile endpoint imports `@/lib/dashboard/*`.

## Not reviewed
- Other code that computes similar shop figures by its own queries and was not in the diff: `src/lib/ai/tools.ts`, `src/lib/ai/proactive.ts`, `src/lib/ai/analyst.ts`, `src/lib/ai/secretary/digest.ts`, `src/app/app/sys/[id]/page.tsx`, `src/lib/modules/member/reports.ts`.
- `scripts/qc-*` suites, the builder's notes, fitness rules (e.g. whether a direct `prisma.shopOrder` call in `src/lib/dashboard` is allowed by the fitness script).
- Nothing executed: no typecheck, no suite, no build, no rendered page or RSC response inspected.
- Prisma promise memoisation (N7) and the server-action body limit (N3) are from knowledge of the libraries, not read in `node_modules`.
