# HR VIS-5e — tool builder (walker · matrix · walk seed)

Branch `wip/hr-vis-5e-tools` from `session/hr` 747095210. Files: `scripts/walk-hr.mts` · `scripts/walk-hr-matrix.json` · `scripts/seed-hr-walk.mts` · new helper `scripts/walk-hr-lib.mts` (data + rule functions + self-test). No `src/`, `prisma/`, `scripts/qc-*`, `.env*`, inventory. No build, no server.

## 1. Rules (all in `walk-hr-lib.mts`, wired into `walk-hr.mts`)

| # | Rule | Change | Severity |
|---|---|---|---|
| a | PAGE-CRASH after the walker's own blocked POST | One classifier `crashFinding(crash, blockedDuring)` used by all four paths: on load (any request blocked since the page opened, incl. `state.click`), click sweep (blocked during that click), press probe | after a blocked request = WARN `BLOCKED-BY-WALKER` · no request = FAIL `PAGE-CRASH` |
| b | FIT-CLIP against the container | `fitBoxOf`: when `fit.box` is the `<table>` itself (e.g. `hr-people-table`), measure it against its frame (first ancestor with border/background/shadow/overflow ≠ visible, else parent). Before, the table was its own box ⇒ a table wider than its card always passed (shown: old function returns `[]` on the positive fixture). Wrapper boxes (`hr-run2-table`) keep the old checks. | FAIL |
| c | Table-wrapper h-scroll ≥ 1024 | At widths ≥ 1024 a scrolling wrapper whose direct child (or grandchild) is a `<table>` is FAIL unless it matches `matrix.hscrollDeclared[]` `{sel, states?, sizes?, why}` (list starts empty). State `allowScroll`, `data-scroll="x"` and the old structural "(table wrapper)" pass no longer excuse it ≥ 1024. < 1024 and non-table scrollers: unchanged. | FAIL / WARN if declared |
| d1 | ISO-LABEL | `YYYY-MM-DD` in visible text nodes; ignores input values, `<select>/<option>`, `<textarea>`, hrefs/attributes, hidden nodes, `[data-iso-ok]` | FAIL |
| d2 | NATIVE-PICKER | visible `input[type=date|time|month|week|datetime-local]` (≥ 4×4 px, opacity ≥ 0.05) — a transparent/1 px native input under a formatted box is not counted | FAIL |
| d3 | DISABLED-NO-REASON | testid element disabled without `title`/`aria-describedby`/`data-reason` = FAIL, except class "disabled until filled": `data-disabled-until="filled"`, or a button/submit whose form (or nearest testid box) still has a visible empty field | FAIL / WARN (until filled) |
| d4 | TAP-44 primary | at mobile sizes: visible `.btn-primary`, `button[type=submit]`, `input[type=submit]` < 44 px on either side. The old general TAP-44 list stays WARN. | FAIL |
| e | results.jsonl | compacted to one row per cell (latest wins, broken lines dropped) at start and in `finally` — keeps working with `walk_rewalk.sh` / `walk_walkonly.sh` (one `--only` per call into one folder). `--fresh` renames the old file to `results.<ISO>.jsonl` first. Every row carries `build` (tree HEAD + `.next/BUILD_ID`); `summary.builds` lists them (> 1 = mixed builds, VIS-5d r2 E1). | — |
| f | full-page captures from the top | `scrollTop()` before the state PNG (anchors `#hr-run2-drawer`, `state.click`, r2 checks scroll the page — VIS-5d r2 E2) | — |
| O18 | INV-LEAK / REFUSAL-LEAK | moved into `invLeaks` / `refusalLeakNames` (same logic; REFUSAL-LEAK now also covers walk employees + วิว), both under self-test | unchanged |

Also: `state.click` may be an array (pressed in order; stops at the first missing selector); `state.extraSizes`; `matrix.extraSizesFor` (`"<id>"` exact or `"<prefix>*"`); `--only a,b,c`; `--dry` now syntax-checks click selectors and `hscrollDeclared`, and validates `extraSizesFor` (an unmatched prefix such as `14v-*` before VIS-5d merges = warning).

### Controls — `pnpm exec tsx scripts/walk-hr.mts --selftest` (no env/DB/server; Chromium on fixed HTML)
`SELFTEST_SUMMARY {"checks":30,"positive":15,"negative":15,"failed":[]}` — exit 0.

| Rule | Positive (fires) | Negative (does not fire) |
|---|---|---|
| FIT-CLIP | 600 px table as box in a 400 px card → `table 600 > container div[card] 416` + cell outside; wrapper box with 700 px table (old path) | 100 % table in the card → [] |
| ISO-LABEL | «2030-01-15», «2030-01-31» in a `<p>` | input value, href, `<option>`, hidden span, «14 พ.ย. 2569», `EMP-2030-01`, `12030-01-150` → [] |
| NATIVE-PICKER | visible date + time | text input, transparent 1 px date, hidden, `display:none` → [] |
| DISABLED-NO-REASON | disabled primary with nothing to fill → FAIL class | form with empty field (until filled), `title`, `data-disabled-until` → WARN / skipped |
| TAP-44 primary | `.btn-primary` 52×32 at 390 | 48 px primary; 30 px ghost (not primary); same 32 px button at 1440 |
| HSCROLL-EL ≥ 1024 | 900-in-500 wrapper at 1440 undeclared | same wrapper declared → WARN; at 390 not applied; no overflow |
| scroll top | page scrolled to 2000 → 0 after `scrollTop` | (control = the 2000 before) |
| PAGE-CRASH | crash + blocked → WARN BLOCKED-BY-WALKER | crash, nothing blocked → FAIL PAGE-CRASH; no crash → null |
| results.jsonl | a,b,broken,a′ → b,a′ (2 dropped) | unique keys unchanged |
| sizes | `14v-*` prefix → 6 sizes; exact `15-law` + explicit `sizes` + `extraSizes` | `16-approvals`, `15-law-x` → 3 default sizes |
| INV-LEAK | hiddenFor staff seen by staff; wildcard row seen by manager | owner / not seen / no role → [] |
| REFUSAL-LEAK | «น้ำฝน» on a refusal page | «เจ» inside «เจ้าของร้าน» → [] |
| `--only refusal,cov-` | picks `r-law` (row refusal) and `cov-15-law` | not `15-law` |

## 2. Matrix
- Viewers: **MK** `key-all` (STAFF + `hr.employee.create`, all branches) · **MKB** `key-branch` (same, สาขาหัวหิน) · **MP** `manager-payroll` (MANAGER + `hr.payroll.read` + `hr.payroll.pay`, all) — definitions of `qc-hr-vis-5d.mts:361` (on `wip/hr-vis-5d`). `inventoryRole: null` (inventory not touched); MK/MKB pii masked/no money, MP money + pii "payroll".
- `extraSizesFor` 1280×800 · 1366×768 · 1536×864: `14-settings`, `14v-*` (VIS-5d tabs, applies when merged), `15-law`, `14k-settings-keys`, `15k-law-keys`, `02-employees`, `02-employees-panel`, `02-employees-panel-more`, `11y-payroll-run-fit`.
- New states (28, all `extra`): `14k-settings-keys` + `14k-settings-keys-{leave,holidays,rules,pay,connect,life}` (1440), `15k-law-keys`, `02k-employees-keys`, `03k-employee-keys` (MK·MKB·MP) · `14x-leave-presets-open` (O·M·MB) · `14x-bank-preset-open` «เพิ่มชุดคอลัมน์» (O·MP) and `15x-law-more-rows` «ช่วงมีผลอื่น» (O·MB) — both `todoInventoryPrefix: hr-set-bank-preset-open` ⇒ skipped until VIS-5d's inventory lands · `02-employees-pager` (O·M·P) · `02-employees-page2` · `02-employees-dept-open` (O·MB) · `02-employees-branch-open` (O·P) · `02-employees-panel-more` (M·LR·PB) · `02-employees-add-nonowner` (M·MB·MK·MKB·P·LR) · `02-employees-delete-confirm` (⋯ → remove trigger on ปาล์ม, `?q=EMP-W06`; O·M·MB) · `03-employee-fai` (ended) · `03-employee-jay` (part-time/borrowed) · `03-employee-contact` · `03-employee-daily-pay` · `03-employee-hourly-pay` · `11y-payroll-run-fit` (draft run table, FIT-CLIP; O·P·PB) · `11d-payroll-drawer-big` (1440 + 1280/1366/1536) · `11v-payroll-view-docs-paid` (ภ.ง.ด.1 of the PAID period).
- New states were inserted before `x1-…` and the viewers/top-level keys in lines VIS-5d does not touch (merge-friendly).
- `--dry`: 0 errors · 91 states · 1,473 shots (base `session/hr`: 963) · 1 warning (`14v-*` has no state yet) · 3 TODO skips (2 new + x6).

## 3. Walk seed additions (`seed-hr-walk.mts`, data in `walk-hr-lib.mts`)
- Users MK / MKB / MP (`hr-qc-key-all@ · key-branch@ · manager-payroll@shark.local`) → manifest `users` + `extraEmails`; `--down` deletes them; no-manifest `--down` reports every walk e-mail.
- Employees (service path createEmployee → saveEmployeeProfile → setSalaryProfile): **ใหญ่** EMP-W02 ฿1,250,000/month, starts 24 months back ⇒ in every walk run (Y17; gross 125,000,000 · WHT 35,990,804 สต. in the draft) + filing person + address ⇒ **ภ.ง.ด.1 2 lines, tax 32,899,375 สต.** (was 1 line, tax 0) · **ขวัญ** DAILY ฿420/day · **บีม** HOURLY ฿70/h · **แก้วตา** phone + e-mail + multi-part address + emergency contact · **ปาล์ม เฟิร์น ใบเตย ต่าย** fillers. The seven "thisMonth" people are created after the runs ⇒ run contents unchanged. Register = 22 people not ended (> PAGE_SIZE 20; step `register.count>20`).
- ALLOWANCE ฿500 for น้ำฝน in the draft period (payroll requests, owner approves) ⇒ OT + allowance on one row (`addSatang` 110,000; step `run.DRAFT.otPlusAllowance+big`).
- Y14 work days: after the draft run, the run builder's UNSCHEDULED day rows (walk-created, id not in the baseline) on Mon–Fri become WORKDAY/WORKED 480 min; ปุ้ย = WORKDAY/ABSENT 0 min (the "0 วัน"/"—" case); missing days inserted (direct write as in `qc-hr-priv-2`/`qc-hr-h4.2`). Result: 248 updated + 22 absent + 5 inserted, 12/12 people with work days. Note: the rows' `inputHash` no longer matches the run's snapshot — the draft may show a "hours changed" review hint; it is a picture seed, nothing approves it.
- Robustness: leave-today of ต้น failed today (19 Nov, Thursday = his day off in the one-week roster of seed-hr-qc: «ช่วงที่เลือกเป็นวันหยุดทั้งหมด») ⇒ if ต้น has no roster entry today, the seed adds one (copy of his latest entry; new row, removed by `--down`).
- Guard: no manifest in this tree but the DB already holds walk users or `qc-hr-walk:*` law rows ⇒ stop (exit 1) instead of adopting another tree's users and deleting them on `--down`. `--dry-run` prints `foreignWalk`.
- Base rows of seed-hr-qc are never updated (additions only).

### Residue proof (lane DB ep-nameless-sea, tenant cmwgvhc23000012kztwpvortr, 19 Nov)
1. `--dry-run`: no manifest, `foreignWalk {users:[], law:0}`.
2. up #1 (before fixes): 2 new-step failures (work days, PND1 tax) + pre-existing leave-today failure → `--down` residue `[]`.
3. up #2: PND1 tax still 0 (address missing) → `--down` residue `[]`.
4. up #3: **59 steps ✅, complete = true, exit 0**; re-run = idempotent («ไม่เขียนอะไร · ตารางที่เปลี่ยนหลังขึ้น: ไม่มี»).
5. `--down`: `residue [] · residueCount 0` (digest of all 36 tenant tables = baseline ⇒ base rows unchanged) · `scripts/hr-expected.json` sha256 unchanged · `--dry-run` afterwards: manifest null, foreignWalk empty. DB left in the state found (no walk seed up).
Added on up (#3): HrEmployee 14→23 · HrSalaryProfile 14→23 · HrPayAdjustment 7→9 · HrPayrollRun 1→5 · HrPayrollItem 11→65 · HrWorkDay 0→1615 · HrFilingFile 0→2 · HrFilingPerson 0→4 · HrRosterEntry 120→121 · Membership 8→13 · Party 14→23 (+ the existing walk additions).

Typecheck (narrow: the three scripts + lib via a temporary tsconfig extending the project one, through iso.sh + with-gate-lock): 0 errors, exit 0. Full `pnpm typecheck` not run (controller's run).

## 4. How to run
```
# self-test (no env/DB/server)
pnpm exec tsx scripts/walk-hr.mts --selftest
# matrix check (no env/DB/server)
pnpm exec tsx scripts/walk-hr.mts --dry
# seed (lane DB)
bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 pnpm exec tsx scripts/seed-hr-walk.mts [--dry-run|--down]
# O18 / controller C7: refusal sweep + coverage cells only (CONTROLLER-RUN server)
… pnpm exec tsx scripts/walk-hr.mts --base http://127.0.0.1:3226 --only refusal,cov- --clicks none --out /root/qc/hr-o18
#   (or two calls: --refusals-only  and  --only cov-) · read INV-LEAK / REFUSAL-LEAK / REFUSAL-BYTES in summary.json findingsByKind
# new folder for a full pass
… walk-hr.mts --base … --fresh --out /root/qc/hr-vis5e
```

## 5. Merge notes (with `wip/hr-vis-5d` a3fb007a0)
`git merge-tree` simulation of this branch × `wip/hr-vis-5d`: `walk-hr-matrix.json` and `seed-hr-walk.mts` merge cleanly; `walk-hr.mts` has 6 add/add hunks — 2 of them (State type `r2` vs VIS-5d keys · dry `r2` checks vs VIS-5d size checks) are session/hr (VIS-5c r2) vs VIS-5d and exist without this branch. All 6 resolve as "keep both"; the one with a choice is the `DISABLED-NO-REASON` line: keep VIS-5e's classifier (FAIL outside "disabled until filled" for every state) — VIS-5d's `v5dDisabled` fieldset scan block stays as is (it only adds FAILs under `st.disabledFail`). (Other conflicts in that simulation — inventory, qc-hr-* oracles — are session/hr vs VIS-5d, not this branch.)

## 6. Not done
- No live walk (no server by instruction): ISO-LABEL / NATIVE-PICKER / DISABLED / TAP-44 FAIL counts on real pages unknown — expect many FAILs until lanes A/B/C land (that is the acceptance target, §9).
- Inventory hygiene (O18 testid gaps 598, 23 unseen rows, `hr-holiday-preset` type) — inventory file outside this ticket's file list.
- INV-LEAK 84 / REFUSAL-LEAK 4 re-walk on current `session/hr` (C7) — needs a served build; command above.
