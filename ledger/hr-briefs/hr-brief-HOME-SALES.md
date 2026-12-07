# HOME-SALES — home page figures follow the rules their own pages already use (controller, 7 Dec 2026 · owner: "ตามแนะนำ")
Tree `/root/projects/shark-hr-hf` · branch `hotfix/home-sales-by-permission` (oracle head 9ab521a90, base = main 1269774f4) · DB `hf_tenant` through `scripts/qc-hf.sh` only · main code base (not the HR V2 line). Survey + contract: `ledger/wo-notes/home-sales-oracle.md` on the branch. Lean rules: `hr-brief-COMMON.md` §H.
## Owner rulings (7 Dec)
1. Sales cards (`salesToday`, `sales7d`, `billsToday`): shown iff the viewer holds `pos.report.view`. A cashier with only `pos.sale.create` does not get them on the home page (the POS page's own today-card is unchanged).
2. Sales scope: sum over the branches the viewer can access; a viewer whose branch list means "all branches" (owner, `*`, empty list for a manager — the product's existing meaning) gets the shop total. A branch-limited viewer gets their branches only.
3. `shopOrdersPending` and today's appointments: counted over the viewer's branches (same "all branches" meaning).
4. `newCustomers7d`: shown iff `member.report.view`.
5. `pendingApprovals`: counts only requests the viewer can decide (the approvals page's own rule).
6. Onboarding checklist and unit/system name cards: unchanged.
Already clear: `lowStockCount` iff `canReadInventory`; `pendingLeaves` iff `hr.leave.read`.
No new permission key. A hidden card must not reach the response at all (HTML, RSC payload, customizer props); saving a layout must not drop cards the viewer cannot see. The limited home page of the earlier fix (no calendar key) stays as it is. Owner and unrestricted manager see exactly what they see today.
## Order
Oracle writer first: turn rulings 1–5 into checks in `qc-home-sales.mts` (the pass/fail sides it left open: single POS key, branch-limited sums, approvals a staff member can decide, branch counts), red first. Then one builder (never edits `scripts/qc-*`): suites `qc-home-sales` + `qc-home-no-calendar` (13/13) + `qc-dashboard*`/`qc-add-system` if present, fitness, typecheck 0; code reviewer reads the diff BEFORE the build; then one production build (webpack flag through the V2 copy of `acc-v2-serve.sh`, server + suites in one iso unit — see `/tmp/hr-ctl/hf-test.sh` for the pattern), pictures of `/app` for owner, branch manager, cashier, staff with only the calendar key at 1440 and 390. No push without the owner.
