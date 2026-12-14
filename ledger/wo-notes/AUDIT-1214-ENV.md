# AUDIT 1214 — test environment (accounting V2 on top of today's main)

Branch `wip/acc-audit-1214` (merge of `origin/main` f81145106 into `session/account-fix` a7441128d) · tree `/root/projects/shark-acc` · not pushed.

## URL
- App: **http://127.0.0.1:3216** (bound to 127.0.0.1 only — reach it from this machine, or via an SSH tunnel `ssh -L 3216:127.0.0.1:3216 <host>`)
- Database: lane QC DB `ep-broad-cell-aob0keyx` (`.env.qc`), guard mode `qc`. Never production.
- The server runs with every outbound key stripped (no AI key, mail, LINE, Facebook, Bunny storage → local disk), `SHARK_AI_MOCK=1`. Nothing leaves the machine.
- Accounting clock is pinned by the seed to **2026-09-30** (`QC.asOfIso` in `scripts/acc-v2-env.mts`), so "today" in accounting pages is 30 Sep 2026; seeded documents sit in Aug–Sep 2026.

## Shop, system id, base path
- Shop: **SIAM DIVE QC**. Ids change on every reseed — read them from `scripts/acc-v2-expected.json` (`tenantId`, `systemId`).
- After the final 14 Dec reseed (12:47 UTC, after the suite run): tenantId `cmxn9o8070000xskzdkbyxprc` · accounting systemId **`cmxn9o81o0004xskzb86g0pwp`** → http://127.0.0.1:3216/app/sys/cmxn9o81o0004xskzb86g0pwp/account
- Accounting pages: **`/app/sys/<systemId>/account`** — sub-pages are the folder names under `src/app/app/sys/[id]/account/`:
  `documents` `contacts` `products` `finance` `journal` `ledger` `accounts` `reports` `tax` `wht` `etax-file` `aging` `assets` `cheque` `month-close` `periods` `payment-files` `goods-receipt` `po` `purchase` `expense` `recurring` `audit` `accountant` `import` `export` `settings` `help` …

## Logging in (no passwords — mint a session)
Seeded users have no password; log in by inserting a `Session` row and setting two cookies (this is what the visual walkers do).

```bash
cd /root/projects/shark-acc
bash /tmp/shark-acc-qc/audit1214/mint-session.sh qc-owner@shark.local 12   # email, hours (default 12)
# → {"token":"audit…","tenantId":"…","systemId":"…","email":"…","expiresAt":"…"}
```

Users created by the seed:
| email | role | accounting rights |
|---|---|---|
| `qc-owner@shark.local` | OWNER | everything (shop owner) |
| `manager@siamdive-qc.test` | MANAGER | manager defaults |
| `sales@siamdive-qc.test` | STAFF | **limited**: accounting role "พนักงานขาย" — revenue view+create, contacts view, products view only |
| `approver@siamdive-qc.test` | STAFF | accounting role "ผู้อนุมัติ" — approval cap ฿50,000 |
| `pos@siamdive-qc.test` | STAFF | POS sale only (`pos.sale.create`), no accounting role |

Playwright:
```ts
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

function mint(email: string) {
  const out = execFileSync("bash", ["/tmp/shark-acc-qc/audit1214/mint-session.sh", email, "12"], { cwd: "/root/projects/shark-acc", encoding: "utf8" });
  return JSON.parse(out.trim().split("\n").pop()!) as { token: string; tenantId: string; systemId: string };
}
const BASE = "http://127.0.0.1:3216";
const owner = mint("qc-owner@shark.local");        // or "sales@siamdive-qc.test" for the limited user
const browser = await chromium.launch();
const ctx = await browser.newContext({ locale: "th-TH" });
await ctx.addCookies([
  { name: "shark_session", value: owner.token, domain: "127.0.0.1", path: "/" },
  { name: "shark_tenant", value: owner.tenantId, domain: "127.0.0.1", path: "/" },
]);
const page = await ctx.newPage();
await page.goto(`${BASE}/app/sys/${owner.systemId}/account`);
```
(Over http the cookie is `shark_session`; over https it would be `__Host-shark_session`.) Without cookies the app answers 307 → `/login`.
Use a separate browser context per user. Checked 14 Dec: the sales user gets 200 on `/account` and **404** on `/account/documents`, `/journal`, `/settings`, `/reports` — pages outside a user's rights answer 404 by design (`loadAccountSystem(id, { can: … })`, e.g. `/documents` needs `account.document.manage`). A reseed deletes the users, so mint new sessions after every reseed.

## Server: status / restart
The server is a transient systemd unit (survives the session that started it):
```bash
systemctl status shark-acc-qc-3216 --no-pager
journalctl -u shark-acc-qc-3216 -n 100 --no-pager      # server log
# restart (same build):
systemctl stop shark-acc-qc-3216
cd /root/projects/shark-acc && systemd-run --unit=shark-acc-qc-3216 --collect -p MemoryMax=3G --working-directory=$PWD \
  --setenv=PATH="$PATH" --setenv=HOME=/root bash /tmp/shark-acc-qc/audit1214/start.sh
# rebuild after code changes (stop the server first; heavy → iso):
NODE_OPTIONS=--max-old-space-size=12288 ISO_MEM=14000M bash scripts/iso.sh bash /tmp/shark-acc-qc/audit1214/build.sh
```
`start.sh` = `next start -p 3216 -H 127.0.0.1` with the lane env from `qcenv.sh` (refuses to start unless the DB is the lane DB ep-broad-cell).

## Reseed (known dataset)
```bash
cd /root/projects/shark-acc
bash scripts/iso.sh bash scripts/with-gate-lock.sh bash /tmp/shark-acc-qc/audit1214/withenv.sh \
  bash /tmp/shark-acc-qc/audit1214/strip.sh pnpm exec tsx scripts/seed-acc-v2-qc.mts
```
Deletes the QC shop and rebuilds it (≈ 63 contacts, 12 products, 4 money accounts, documents Aug–Sep 2026; receivable ฿494,300 with 4 overdue ฿128,400 · payable ฿214,750 · cash total ฿1,329,730), rewrites `scripts/acc-v2-expected.json` (new ids), deletes the seeded users (sessions die). No server restart needed. QC suites also create/delete their own fixture shops in the same DB; after a suite run, reseed if testers need the pristine state.

## Known issue testers should not report as new
- **Payroll ↔ chart code collision (merge risk, not fixed):** main's HR payroll creates/maps ledgers 2120 (salary payable) and 2150 (SSO payable); the accounting chart on this branch uses 2120 = collected on behalf and 2150 = goods received not invoiced. Either order maps two different liabilities to one ledger (probe: `/tmp/shark-acc-qc/audit1214/probe-payroll-codes.log`). Awaiting a decision on codes.
- **PP30 page (`/account/reports/pp30`) throws while rendering (pre-existing on the accounting branch, not from the merge):** HTTP 200, but the RSC stream carries error chunks and the server log shows `Functions cannot be passed directly to Client Components` on every load. Cause: the inline `"use server"` actions in `reports/pp30/page.tsx` (`markFiledAction`, `additionalAction`, `carryAction`, `unmarkFiledAction`) close over the local arrow function `back` (line 315), which Next cannot serialize as a bound argument. Expect the filing/confirm area of that page to break in the browser.
- POS, hotel, restaurant, shop and ticket systems are "coming soon" on main (14 Dec owner order) — their menus are hidden, so accounting links/connections to them may show systems testers cannot open.
