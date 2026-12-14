# HR VIS-5e — fix round 3b (G7 only), builder · 4 Dec 2026

Tree `/root/projects/shark-hr` · branch `wip/hr-vis-5e-merge` · start f364da644 (round-3 code + 3b oracle) · lane DB ep-nameless-sea · port 3271. Scratch (untracked): `scratchpad/v5e-g/`.
No edit of `scripts/`, `prisma/`, `.env*` · no push.

Source head = build head: **22b34a1cb** · BUILD_ID **`bOJfR5HATjJCJRJNNnGZ6`** (one build, `--webpack`) · typecheck inner exit code **0** on 22b34a1cb (`scratchpad/v5e-g/log/tc.rc`; a first attempt never started — it gave up after 60 min waiting for a heavy slot held by other sessions).

## What changed
| what | files:lines | verified by |
|---|---|---|
| G7 rebuilt from the three conditions, no inbox read | `src/lib/modules/hr/ui.tsx:33` (import `leaveBranchRefusal`) · `:279` key (`evaluate(viewer, … "hr.leave.decide")`, one line) · `:280–281` own rows compared in code (`linkedUserId` non-null and = the viewer; one read of the listed ids) · `:282–286` loop over the listed rows in display order, `leaveBranchRefusal(ctx, viewer, id) === null`, stops at the first | F3-G7a F3-G7b F3-G7c · presses 1, 3, 4, 5 |
| read-only row = normal row | `src/lib/modules/hr/ui.tsx:324` (`whitespace-normal break-words`) · `:325` shift-impact line | F3-G7c · press 1 (classes read from the page) |
| G1 catch lines marked | `src/lib/modules/hr/actions.ts:436–438` | F3-G7c |
Nothing else touched (2 files). The `listInbox` import of `ui.tsx` stays for the approvals count.
With the key, the cost is one read of the listed rows' owners + two small reads per row until the first row qualifies (an owner or an all-branch manager stops at the first row that is not their own). Without the key or without pending rows: no read.

## Suites (lane DB, forced unless said) — all on 22b34a1cb
Picker: `# LEAN · changed: src/lib/modules/hr/actions.ts src/lib/modules/hr/ui.tsx · oracles picked: qc-hr-h0.3 qc-hr-h0.5 qc-hr-h0.7 qc-hr-h1.1 qc-hr-h2.2 qc-hr-h2.3 qc-hr-h2.4 qc-hr-h2.5 qc-hr-h2.6 qc-hr-h2.7 qc-hr-h2.9 qc-hr-h2.10 qc-hr-h2.11 qc-hr-h3.1 qc-hr-h3.2 qc-hr-h3.3 qc-hr-h3.4 qc-hr-h3.4-ytd-lib qc-hr-h3.5 qc-hr-h3.6 qc-hr-h3.7 qc-hr-h3.8 qc-hr-h3.9 qc-hr-h4.1 qc-hr-h4.2-lib qc-hr-h4.3-lib qc-hr-h4.4 qc-hr-h4.5-lib qc-hr-h4.6 qc-hr-h4.8 qc-hr-hf-sso` (the `-lib` names run as their suites).
- **qc-hr-vis-5e 143/143** forced ×2 + unforced (first forced run on the same files just before the commit).
- Green: vis-5a 42 · vis-5b 34 · vis-5c 43 · vis-5d 28 · priv-2 47 · priv-3b 20 · leave-3 53 · preprod-1 57 · hf-hr-privacy 194 · h4.3 45 · leave-booking 14 · approval 16 · h1.2 73 · h0.3 37 · h0.7 74 · h1.1 81 · h2.2 60 · h2.3 79 · h2.4 68 · h2.5 79 · h2.6 56 · h2.7 94 · h2.9 58 · h2.10 57 · h2.11 70 · h3.1 58 · h3.2 64 · h3.3 51 · h3.4 85 · h3.4-ytd 44 · h3.5 53 · h3.6 62 · h3.7 68 · h3.8 78 · h3.9 60 · h4.1 47 · h4.4 86 · h4.5 90 · h4.6 69 · h4.8 48 · hf-sso 41 · attendance 31 · hr 9 · bulk-ops 13 · payroll 19 · payadjust 27 · payroll-reverse 14 · roster 24 · booking-hours-hr 13 · calendar 9 · approval-wiring 7 · approval-edit 12 · crm-c3.3 90 · crm-c0.3 88 · ai-proposals 16 · ai-tools 18 · chat-staff-perms 49 · account-cpa 107.
- Known reds, unchanged: **priv-3 27/28 (S4 only)** · qc-nav-functions 10/11 (S5) · h4.2 56/57 (S1.7) · h0.5 67/71 (S6.2 S6.4 S6.5 S6.7).
- fitness 54/54 + fitness-hr 9/9, with and without DB env: rc 0 ×4 before the commit.

## Pictures and presses — `/root/qc/hr-vis5e-fix3b/press/g/` (33 png + press.jsonl) · script `scratchpad/v5e-g/press/g.mts`
One run, **28 steps, 0 failed**. Server log: 0 error lines; no 5xx, page error or error page.
Fixtures: 13 pending leaves through the service (15 pending in the shop) · one loan row: นัท (home สาขาหัวหิน) on loan to สาขาสวนผึ้ง 7–20 Mar 2027, leaves on 10 and 17 Mar · employee ปอ linked to the branch manager's account with an own leave on 24 Mar (link and loan removed by the script at the end).
| press / picture | who · lang · width | result | pictures |
|---|---|---|---|
| owner page | owner th + en · 1440 + 390 | 15 rows, each with a checkbox, both buttons | `1-owner-<lang>-<w>.png` |
| staff with an own pending row | staff th + en · 1440 + 390 | row listed read-only, 0 checkboxes, no bulk buttons; meta line carries `whitespace-normal break-words` | `1-staff-<lang>-<w>.png` |
| press-to-result, 15 pending rows listed (overlap refusal) | manager th 1440 · manager en 390 · owner th 1440 | **1916 ms · 1824 ms · 1848 ms** (round 3: 2100–2500 ms with 11 rows); message at y 208–254 / 208–274, scrollY 0; nothing written | `2-timing-<who>-<lang>-<w>.png` + `…--viewport.png` |
| manager bulk approve + reject | manager th 1440 · manager en 390 | one row APPROVED and one REJECTED at each width, rows leave the list | `3-bulk-<APPROVED|REJECTED>-<lang>-<w>-<confirm|after>.png` |
| manager rejects the other 8 rows in one press (clears the list for the loan case) | manager th 1440 | 8 rejected, 3 pending left | `3-bulk-clear-th-1440.png` |
| **loan case** — approver limited to สาขาหัวหิน; listed: the loan employee's leave(s) + the approver's own | manager-branch th 1440 · en 390 | controls shown (checkboxes + both buttons); the loan employee's leave ticked and approved: **APPROVED, decidedById = the branch manager** (10 Mar at 1440, 17 Mar at 390) | `4-loan-<lang>-<w>-<before|confirm|after>.png` |
| branch manager whose only listed leave is their own | manager-branch th + en · 1440 + 390 | row listed read-only, 0 checkboxes, no bulk buttons, form still shown | `5-mb-own-<lang>-<w>.png` |
At 1440 the loan case had two not-own rows listed (10 and 17 Mar, both inside the loan) plus the own row; at 390 exactly one not-own row plus the own row — the case of the brief.
Bulk press timings (press confirm → stored status + page settled, includes an 0.8 s settle wait of the script): 3.2–4.9 s; no round-3 figure to compare.

**Pictures opened by me: 33 of 33.**

## Not verified
- The shift-impact line inside a read-only row in a browser: neither read-only row of the presses has roster entries on its leave day (F3-G7c static only).
- A shop with an approval chain (not consulted by the rule, as ruled; no fixture).
- More than 100 pending rows (the owners read takes 100, the page lists up to 100).
- Real Firefox/WebKit · the full matrix walk (not repeated; no walker run this round).
- Timing: three presses on a local build against the lane DB; the 0.3–0.6 s gain is within what different row counts and fixtures could move.

## Needs a ruling
None.

## Clean-up
`seed-hr-walk --down` after the presses reported 1 changed base row (the seed's own check after press data) → `seed-hr-qc` 34/34 → `--down` residue 0. Fixture loan and link removed by the script. Server stopped, port 3271 closed, no `v5eg*` unit left.
