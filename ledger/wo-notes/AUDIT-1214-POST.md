# AUDIT 1214 POST — follow-ups after the production release (18 Dec 2569)

Tree `/root/projects/shark-acc` · branch `wip/acc-audit-1214-post` from `wip/acc-audit-1214-rel` (a20388746 = main d5d44ae11 + REL ledger commit) · **not pushed · not deployed · production untouched · no `.env*` opened/printed**.
Evidence: `/tmp/shark-acc-qc/audit1214/post/` — `SUMMARY.txt` (one line per run) · `logs/<suite>.<tag>.log` · `typecheck*.log` · `build.log` · `qc4-guard.log` · runners `run-lane.sh` (HR on QC4 through `lanes/qc4-hr.sh`) and `final-acc.sh` (this tree's QC DB through `withenv.sh` + `strip.sh`).

## Job 1 — HR PND1 suites under B2 ("ภ.ง.ด.1/1ก = PAID runs, month = actual pay date")
Rule source: `shark-thai-law/references/common-withholding-tax.md` §8 (ยื่นภายใน 7 วันนับแต่วันสิ้นเดือน **ที่จ่าย**) and §15 ("รายงานจัดตาม **เดือนที่จ่าย** ไม่ใช่วันที่เอกสาร" · ท.ป.4/2528 ข้อ 13) [V]; `domain-labour-payroll.md` "วิธีหัก ม.50(1)" (withholding happens on each payment).

QC4 target confirmed before any write: lane guard `loadHrQcEnv` → host `ep-frosty-lab` (QC4) · prod mark absent (`post/qc4-guard.log`).

### What changed
| file | change |
|---|---|
| `src/lib/modules/hr/filings/service.ts` | **code fix (small regression of B2)** — B2 feeds only PAID runs to `buildPnd1`, so `rd.ts`'s `NOT_PAID` warning ("มีรอบที่อนุมัติแล้วแต่ยังไม่บันทึกว่าจ่าย …") could never fire again: an approved-but-unpaid run vanished from the form silently, and a month whose only run is unpaid answered the generic "ไม่มีรายการ…". Now `prepare()` (PND1/PND1A) checks APPROVED runs whose planned pay date is in the period (`runsIn`, status APPROVED) ⇒ warning `NOT_PAID`, and EMPTY for that reason ⇒ reason `notPaid`. Figures/bytes unchanged (no form content changes). Tested by S3.18 (augRows · novNotPaid · y31) — positive control: with the check disabled S3.18 fails exactly on those 3 keys (`logs/qc-hr-h3.6.pc-nowarn.log`). |
| `scripts/qc-hr-h3.6.mts` | fixtures: R2 (2031-02) and system-B run → **PAID** (were APPROVED); R6 + system D's June run → **PAID, not finalized** (were APPROVED, not finalized — kept as PND sources for the defensive NOT_FINAL guard; `markPaidRun` refuses this state, so it is a stored-data fixture only); S3.7 restores R2 to PAID; S3.3 warnings `[]` (was `["NOT_PAID"]`); S3.4 warnings `NOT_FINAL,V1_RUN` (was + `NOT_PAID`); S3.6 run statuses; **new S3.18**; cleanup deletes the S3.18 pay-entry headers (`shark.ledger_purge` per tenant) and Z1 counts `AccountJournalEntry`. |
| `scripts/fixtures/hr-h3.6-db4-pnd1.txt` | **new golden, written by hand** from the rule (not snapshotted), then matched byte-for-byte by the code. |
| `scripts/qc-hr-h3.4-ytd.mts` | S3.12: the four system-B runs (Sep–Dec) are marked paid with the real `markPaidRun` (no book ⇒ pay date = planned) before the snapshots; first proves that while APPROVED the 1ก = opening only and ภ.ง.ด.1 2031-09 = EMPTY + `notPaid`. S3.14: the v1 run is marked paid (`markPaidRun` ⇒ v1 `markPaid`) before the 50 ทวิ; first proves the APPROVED run is not in the 1ก. |

Existing goldens DB1 (`hr-h3.6-db1-pnd1.txt`), DB2 (`hr-h3.6-db2-pnd1a.txt`), DB3/DB3A (SSO) are **byte-unchanged**: the fixture was re-stated so that the same money is now PAID with no pay entry (⇒ actual pay date = planned), and the hand check below confirms the bytes are what B2 requires. Old goldens were therefore not "re-snapshotted"; the new rule's distinguishing behaviour is carried by DB4 + S3.18.

### Hand verification (figures re-derived from the fixture by the rule, compared with the golden / assertion)
| form | runs that count (PAID · month by actual pay date · v2 finalized) | per line (income / tax, ฿) | totals | date field | golden/assert = hand? |
|---|---|---|---|---|---|
| DB1 ภ.ง.ด.1 2031-02 (tenant A) | R2 PAID, no pay entry ⇒ 2031-02-27 | e1 35,000 / 750 · e2 20,000 / 0 · e4 12,000 / 0 · e6 0 ⇒ ZERO_INCOME (not a line) | 3 lines · 67,000.00 · 750.00 | 27022574 | ✅ |
| DB2 ภ.ง.ด.1ก 2031 (tenant A) | R1 v1 (01-30) · R2 (02-27) · R3 (03-31); R6 PAID but not finalized ⇒ out + NOT_FINAL 2031-06; R4 REVERSED / R5 DRAFT never | e2 21,000 (v1 base 20,000 + add 1,000) + 20,000 + 10,000 = 51,000 / 0 · e1 30,000+35,000+30,000 = 95,000 / 500+750+500 = 1,750 · e4 12,000 / 0 · e5 10,000 / 0 · e3 15,000 ⇒ INCOMPLETE (no national ID) | 4 lines · 168,000.00 · 1,750.00 · order: cert holder e2 (formSeq 1) then codes A01, A04, A05 | 31122574 | ✅ |
| DB4 ภ.ง.ด.1 2031-08 (system E, tenant with a book) | RA planned 2031-07-31, pay entry **2031-08-02** ⇒ August; RB 2031-08 **APPROVED unpaid** ⇒ out (x2 appears only there ⇒ no line) | x1 40,000 / 1,000 | 1 line · 40,000.00 · 1,000.00 · GTOT 1,000.00 · TRANS_AMT 0.00 (form flag 1) · + NOT_PAID | **02082574** (pay entry, not 31072574) | ✅ hand-built file = code bytes |
| S3.18 ภ.ง.ด.1 2031-07 | RA moved to August | — | EMPTY, generic text (RA is PAID ⇒ no notPaid) | — | ✅ |
| S3.18 ภ.ง.ด.1 2031-09 | RC planned 09-30, pay entry 09-25 | x1 42,000 / 1,200 | 1 line | 2031-09-25 | ✅ |
| S3.18 ภ.ง.ด.1 2031-11 | RN APPROVED only | — | EMPTY + `notPaid` | — | ✅ |
| S3.18 ภ.ง.ด.1 2031-12 / 2032-01 | RD planned 2031-12-30, pay entry **2032-01-05** | Dec: none · Jan 2032: x1 43,000 / 1,300 | Dec EMPTY · Jan 1 line | 2032-01-05 | ✅ |
| S3.18 ภ.ง.ด.1ก 2031 / 2032 | 2031: RA + RC · 2032: RD | 2031: x1 82,000 / 2,200 (+ NOT_PAID: RB, RN) · 2032: x1 43,000 / 1,300 | 1 line each | — | ✅ |
| h3.4-ytd S3.12 1ก 2031 (system B) | before pay: none; after `markPaidRun` ×4: Sep–Dec (planned 25th, no book) | eB before: opening 24,000,100 only · after: 12 × 30,000 + 100 = 360,001 ฿ / tax LIT.annual 205,000 | — | — | ✅ |
| h3.4-ytd S3.14 1ก + 50 ทวิ 2031 (v1 shop) | before pay: none ⇒ 1ก = opening 240,000; after pay: Sep v1 | 240,000 + 30,000 = 270,000 / 1,366.64 + 158.33 = 1,524.97 | — | — | ✅ |

### ORACLE-EDITs (each hunk marked `ORACLE-EDIT (audit 1214 POST · B2 …)` with its reason)
- `qc-hr-h3.6`: S3.0 (fixture text + statuses) · S3.3 (warnings) · S3.4 (warnings) · S3.6 (statuses) · S3.7 (restore PAID) · S3.16 (R6 PAID not finalized, text) · S3.17 (system D June run PAID not finalized) · import `rdConsistent` · new S3.18 · cleanup/Z1 for S3.18 entries.
- `qc-hr-h3.4-ytd`: S3.12 (pay before snapshots + `unpaid`/`paid` keys) · S3.14 (pay before cert + `unpaid`/`paid` keys) · `FT` texts import.
- `qc-pdpa`: PD-1.3 / PD-1.4 (Job 2).
- **Not edited:** h3.6 **S1.6** — it is not a hash/list to refresh: it is HR's freeze of `account/**` (and others) against the merge-base with `session/hr`; this release changes `account/**` by design (hundreds of files). It is green on HR's own base and stays red here until the HR lane re-bases on main (as REL §5.2 said).

### Distinguishes new rule from old — positive controls (temporary edits, reverted, never committed)
- `prepare()` back on `runsIn` (old rule) on QC4: h3.6 **S3.18 fails on all 9 keys** (July file holds RA, August holds RB + x2 at 29 Aug, Jan 2032 empty, 1ก 2031 = 225,000 / 6,000) · h3.4-ytd S3.12 + S3.14 fail on their `unpaid` keys (`logs/*.pc-oldrule.log`).
- `NOT_PAID` restore disabled: S3.18 fails on augRows · novNotPaid · y31 only (`logs/qc-hr-h3.6.pc-nowarn.log`).

### Annual 50 ทวิ (`yearFigures` → `runsIn`) — REPORTED, NOT CHANGED (as instructed)
**It should follow the pay date too.** Per the skill: 50 ทวิ under ม.50(1) certifies tax withheld, and withholding happens on payment (ม.50 "หักทุกครั้งที่จ่าย" · `domain-labour-payroll.md` วิธีหัก ม.50(1)); the certificate carries "ลำดับที่ในแบบ ภ.ง.ด.1ก" and "วันเดือนปีที่จ่าย / จำนวนเงิน / ภาษีที่หัก" (`common-withholding-tax.md` §7), so its year and amounts must equal the employee's 1ก line, which B2 now builds by actual pay date. Today they can disagree:
1. **An APPROVED run that is not paid yet is in the 50 ทวิ but not in the 1ก.** Seen by running: REL's h3.4-ytd S3.14 (before this round's fixture change) issued a 50 ทวิ of 270,000 / 1,524.97 while the 1ก of the same shop said 240,000 (`lanes/logs/qc-hr-h3.4-ytd.hr-fix.log`). A certificate whose only income is an unpaid run also gets a formSeq that points at a 1ก line that does not exist.
2. **A December run paid in January** goes into the old year's 50 ทวิ (planned payDate) but into the new year's 1ก (inferred from code; S3.18's RD is exactly this case for the 1ก side).
3. `listTaxCertificates.stale` and the cert candidates use the same `yearFigures`, so they inherit the old rule.
Minimal fix when the owner/HR lane decides: `yearFigures` uses `pndRunsIn` instead of `runsIn` (one line); expected oracle impact: certificates issued before pay would refuse/omit unpaid runs (h3.4-ytd S3.11/S4.2/S3.19 use APPROVED runs for certificates and would need pay steps like S3.12/S3.14 got here).

### Other observations (not changed)
- `openingFilingItem` (H3.4-YTD) carries `runStatus "APPROVED"`, so `rd.ts`'s own `NOT_PAID` rule fires on any 1ก that contains an opening balance — a pre-existing spurious warning (the service now de-duplicates it with its own `NOT_PAID`). Fix belongs to the HR lane (`openingFilingItem` → "PAID", or drop the rd.ts rule now that the service decides).
- `payrollPayDatesInTx` reads only POSTED pay entries; a run still PAID whose pay entry was reversed falls back to its planned date — not exercised here (reverse flows reverse the run too).

## Job 2 — PDPA export crash (main-owned)
- Cause: `exportTenantData` did `JSON.stringify` over raw rows; `Customer.spent12mSatang` (BigInt, main f3c0f49da) ⇒ "Do not know how to serialize a BigInt" ⇒ the whole export (web `exportMyDataAction` and mobile `consumeExportToken`, both call it) failed for every shop with a member system.
- Fix (`src/lib/platform/pdpa.ts`): exported `pdpaJsonReplacer` — every BigInt → **decimal string** (exact; same choice as CRM's PDPA export `crm/privacy.ts` `jsonClean`/`cell`). Generic: any future BigInt column cannot crash the export. Sibling paths in the module: `logTenantDeletion` stored `detail` as Json and swallows errors — a BigInt in a detail (e.g. books-export summary) would have lost the log row silently ⇒ detail now goes through the same replacer. `purgeTenantRows` / `sweepPendingDeletes` / request/cancel serialize nothing.
- Test (`qc-pdpa`, ORACLE-EDIT): PD-1.3 customer `spent12mSatang = 9007199254740993` (above 2^53) exports as `"9007199254740993"` and round-trips with `BigInt()` · PD-1.4 `logTenantDeletion` detail with a BigInt is stored (as string).

## Verification and results (all from `post/SUMMARY.txt`)
Code commits: aa4060a69 (pdpa) · 40169735c (hr NOT_PAID) · e4665f623 (hr suites + DB4 golden) · this ledger commit on top.
- **No-cache typecheck** (`tsc --noEmit --incremental false`, iso 14000M): rc 0 · 0 errors (`typecheck3.log`; `typecheck1/2.log` = the two fixed errors on the way: a line comment swallowing a fixture row, a BigInt literal below ES2020).
- **Build** `next build --webpack` (`SHARK_TSC_PREBUILD_OK=1`): rc 0 · BUILD_ID **`uiH-ee9v6F_mq205CST05`** · `.next/cache` removed · 3216 restarted on it with `start.sh` (this tree's QC DB ep-broad-cell) · /login 200.
- **This tree's QC DB** on that build (reseed first: seed-acc-v2-qc rc 0 · seed-member-qc rc 0): **qc-pdpa 10/10** (was CRASH 0/1) · audit1214 **r2 39/39 · s2a 65/65 · s2b 39/39 · a2 67/67 · b2 30/30 · rv2 62/62 · rv3 49/49 · fin 27/27** · **fitness 57/57 · fitness-hr 9/9 · qc-payroll 19/19 · qc-payroll-reverse 14/14**. Final clean reseed afterwards: rc 0 + rc 0 (14:54Z).
- **QC4 (lane wrapper `lanes/qc4-hr.sh`, final code)**: **qc-hr-h3.6 62/63** (only S1.6, see above; was 50/62) · **qc-hr-h3.4 85/85** · **qc-hr-h3.4-ytd 44/44** (was 42/44) · **qc-hr-h3.7 68/68**.
- Positive controls (temporary, reverted, files compared with `cmp` against the kept copy): old rule ⇒ h3.6 S3.18 red on 9/9 keys, h3.4-ytd S3.12/S3.14 red · NOT_PAID restore off ⇒ S3.18 red on 3 keys · pdpa replacer off ⇒ qc-pdpa CRASH.

## Verified by running vs inferred
- **Ran:** QC4 guard probe · every suite count above · the three positive controls · typecheck · build · 3216 restart + /login · reseeds.
- **Inferred (code reading, not run):** the December-paid-in-January mismatch of the 50 ทวิ (case 2) · that `markPaidRun` refuses a PAID-not-finalized state (read from `markPaidRun`: it requires APPROVED + finalized) · the spurious NOT_PAID from opening items · production behaviour of anything here.

## Not done
- h3.6 S1.6 left red (HR lane re-bases its freeze after merging main).
- 50 ทวิ still on `runsIn` (reported above; owner/HR lane decision).
- Nothing pushed, deployed or run against production.

## Final state
3216 active on **uiH-ee9v6F_mq205CST05** (this tree's QC DB) · clean reseed after all runs · no `.next/cache` · seed-rewritten oracle files (`scripts/acc-v2-expected.json`, `kbank-2026-08/09.expected.json`, `scripts/member-expected.json`) left uncommitted · QC4 fixtures cleaned by each suite (Z1 / residue checks green).

## POST2 — annual 50 ทวิ follows the actual pay date (owner's decision, 19 Dec 2569)
Tree/branch as above · code 09d7afdd9 · tests 84ffecfb1 · **not pushed · not deployed · production untouched · no `.env*` opened/printed**.
Evidence: `/tmp/shark-acc-qc/audit1214/post2/` — `SUMMARY.txt` · `logs/<suite>.<tag>.log` (tags `beforefix` = new tests on the old code · `fix`/`final`/`final2` = final code · `vis-base` = vis-5e on the old code) · `typecheck1.log` · `build.log` · `qc4-guard.log` · runners `run-lane.sh` / `final-acc.sh` (copies of `post/`'s, evidence dir post2).
QC4 confirmed before any write: lane guard `loadHrQcEnv` → host `ep-frosty-lab` · prod mark absent (`post2/qc4-guard.log`).

### Rule relied on (skill `shark-thai-law`, read for this job)
- `common-withholding-tax.md` §7 [V]: 50 ทวิ for ม.50(1) is issued by 15 Feb of the next year (or within a month after leaving) and carries "ลำดับที่ในแบบ … ภ.ง.ด.1ก", "วันเดือนปีที่จ่าย · จำนวนเงิน · ภาษีที่หัก" ⇒ it certifies what was withheld, and points at a line of the 1ก.
- §8 [V] (filed within 7 days of the end of the month **in which it was paid**) and §15 [V] ("รายงานจัดตาม **เดือนที่จ่าย** ไม่ใช่วันที่เอกสาร" · ท.ป.4/2528 ข้อ 13).
- `domain-labour-payroll.md` "วิธีหัก ม.50(1)" [V]: tax is computed and withheld on each payment (คราวที่จ่าย).
⇒ the certificate's year and amounts must be the 1ก line's (PAID runs, year by the actual pay date).

### What changed (`src/lib/modules/hr/filings/service.ts` + UI)
- `yearFigures` → `pndRunsIn` (was `runsIn`). It is the single source of the 50 ทวิ, so issue (single + bulk), `listTaxCertificates.stale` and `listCertCandidates` all follow it.
- NOT_PAID like the 1ก (not silent): `yearFigures` also returns `unpaid` = employees with items in APPROVED runs whose planned pay date is in the year (same test as `prepare()` for PND1/1ก). Single issue: no paid income + unpaid ⇒ refused `NOT_PAID` (text `notPaid`, instead of `certNone`); paid income + unpaid ⇒ issued with `warnings: ["NOT_PAID"]`. Bulk: unpaid-only people are listed in `skipped` with cause `NOT_PAID`; result carries `notPaid[]` (issued but with unpaid runs). Candidates: `notPaid` flag, unpaid-only people listed too. UI: flash `fmsg=issued|bulk` + `fnp` appends the `notPaid` text; candidate row shows `notPaid` (`hr-taxcert-notpaid-*`, inventory row added, wo H3.6 as h3.6 S1.8 requires).
- No migration, no data write. Bytes of PND1/1ก/SSO files unchanged.

### Consumers — decision per consumer
| consumer | figure | decision |
|---|---|---|
| `issueTaxCertificate` / `issueOne` (50 ทวิ ANNUAL + LEAVER) | withheld-and-paid | **changed** (via `yearFigures`) |
| `issueTaxCertificatesBulk` | withheld-and-paid | **changed** (+ NOT_PAID skip cause, `notPaid[]`) |
| `listTaxCertificates.stale` | compares the stored certificate with today's figures | **changed** (via `yearFigures`) — otherwise every correct certificate would show "stale" |
| `listCertCandidates` | who can get a 50 ทวิ | **changed** (+ `notPaid`) |
| PND1 / PND1A `prepare()`, `payrollPnd1Part` | filed forms | already `pndRunsIn` (B2) — unchanged |
| `prepare()` NOT_PAID probe (`runsIn` APPROVED) | warning only | kept |
| SSO 1-10 (`prepare` SSO110, `listFilingRuns`) | per-run social-security file | kept (per run, not a withholding figure) |
| certificate PDF / download (`certPdf`, `downloadTaxCertificate`, `downloadMyTaxCertificate`, routes) | renders the **stored frozen** `contentJson` (sha-checked) | unchanged — no recompute |
| employee self-service list (`listMyTaxCertificates`) | stored certificates only | unchanged |
| payslip yearly history `slipHistory` / `myPayslipYears` (`payslip.ts`) | slips issued on approval, year by the run's planned pay date | **kept** (payroll-period / issued-slip view; not a filed form). ⚠ H3.4-YTD ruling Q12 said "slip year = 50 ทวิ": that now holds only when every run of the year is paid within its planned year — the difference is exactly the APPROVED-unpaid slips (h3.8 S3.7 asserts that). Owner/HR lane may want the year card to say so or to follow the pay date; not changed here. |
| HR reports `tax-year` / `tax-month` (`reports.ts taxRows`) | APPROVED+PAID by planned pay date (+ openings) | **kept** (internal register, not filed). Same caveat as above — can differ from the 1ก/50 ทวิ by unpaid runs / Dec-paid-in-Jan. |
| payroll engine YTD (`ytdPriorV2`, `payroll.ts`) | withholding computation inputs | kept (computation, not a report) |
| REST API (`hr/api`) · AI tools | — | no filing/certificate endpoint (openapi §11: "tax and social security filings … stay in the HR app") — nothing to change |

### Effect on already-issued certificates
`HrTaxCertificate.contentJson` is a frozen snapshot (sha256-checked on every download) — nothing is recomputed or rewritten. After this release a live certificate issued under the old rule whose figures now differ (it counted an APPROVED-unpaid run, or a December run paid in January) shows **"stale"** in the list; the owner decides whether to void + reissue (void is owner-only, number not reused). A stale old certificate whose only income was an unpaid run now has no matching 1ก line. Not touched retroactively.

### Tests (ORACLE-EDITs, each hunk marked `ORACLE-EDIT (audit 1214 POST2 …)`)
- `qc-hr-h3.6` **new S3.19** (system E of S3.18): (a) x2 (only in APPROVED-unpaid RB) ⇒ issue refused NOT_PAID, no certificate; x1 2031 = its 1ก line + warnings [NOT_PAID]; bulk ⇒ x1 ALREADY · x2 NOT_PAID; candidates notPaid; not stale · (b) RD (planned 2031-12-30, paid 2032-01-05) not in x1's 2031 certificate, is the 2032 certificate = 1ก 2032 line · (c) formSeq = the x1 row's `seq` in 1ก 2031 / 2032 (x2 issued first so the old rule gives x1 formSeq 2 against a 1-line 1ก).
- `qc-hr-h3.4-ytd` S3.11: the four system-B runs are marked paid (`markPaidRun`) **before** the 50 ทวิ (moved up from S3.12) + keys `unpaidCand` (notPaid while APPROVED), `paidFirst`, `noWarn`, candidate `notPaid false`; S3.12 `unpaid` now expects `OPEN.incomeSatang` (snapshot taken before S3.11's +100 opening edit; was `+ 100`). S4.2 uses the same paid runs (no edit needed).
- `qc-hr-h3.8` S3.7: certificate = slip history minus the APPROVED-unpaid RA2 slip + `warn` NOT_PAID (was certificate = slip history).
- `scripts/hr-ui-inventory.json`: row `hr-taxcert-notpaid-*` (fitness-hr F16.8 was red without it).

### Hand verification (re-derived from the fixtures by the rule)
| case | runs that count (PAID · year by actual pay date · v2 finalized) | income / tax (฿) | asserted = hand? | old rule (seen in `beforefix` log) |
|---|---|---|---|---|
| h3.6 S3.19 x1 2031 | RA paid 2031-08-02 (40,000 / 1,000) + RC paid 2031-09-25 (42,000 / 1,200); RB/RN APPROVED out; RD paid 2032 out | 82,000 / 2,200 = 1ก 2031 x1 line (seq 1) | ✅ | 210,000 / 6,000 (RA+RB+RC+RN+RD) · formSeq 2 vs 1-line 1ก |
| h3.6 S3.19 x2 2031 | RB APPROVED only ⇒ none | refused NOT_PAID | ✅ | certificate 15,000 issued, formSeq 1 |
| h3.6 S3.19 x1 2032 | RD paid 2032-01-05 | 43,000 / 1,300 = 1ก 2032 line (seq 1) | ✅ | CERT_NONE |
| h3.8 S3.7 e1 2031 | r1 v1 30,000 / 500 / SSO 750 · r3 V4 20,000 / 0 / 750 · r7 V6 40,000 / 1,250 / 875; r2 APPROVED (V2 17,650 / 0 / 750) out · r6 not finalized out · r8 planned 2032 | 90,000 / 1,750 · SSO 2,375 (= slips 107,650 / 1,750 / 3,125 − V2) | ✅ | 107,650 / 1,750 / 3,125 |
| h3.4-ytd S3.11 eB 2031 | Sep–Dec paid (planned 25th, no book) + opening | 12 × 30,000 = 360,000 / 205,000 (re-issue 360,001) — unchanged figures | ✅ | same figures (runs paid first), new keys red |

### Results
- **Before fix** (new tests, old service/UI restored temporarily from HEAD, then put back; `logs/*.beforefix.log`): h3.6 **S3.19 red on all 9 keys** · h3.4-ytd S3.11 red (candidate/unpaidCand/noWarn) · h3.8 S3.7 red (total/sso/slipInc/slipSso/warn).
- **No-cache typecheck** rc 0 · 0 errors (`typecheck1.log`).
- **QC4 final code**: qc-hr-h3.6 **63/64** (only S1.6, known) · qc-hr-h3.4 **85/85** · qc-hr-h3.4-ytd **44/44** · qc-hr-h3.7 **68/68** · qc-hr-h3.8 **78/78** · qc-hr-vis-5e 135/143 — the **same 8 reds on the old code** (`vis-base`): C0-S1/C0-S6/B-S1/B-L1/B-I1 are VIS-5e's freeze/inventory of `filings/ui.tsx` (already red from B2's PND1 box; POST2 adds its 4 ui hunks to B-S1's list and `hr-taxcert-notpaid-*` to B-I1 — B-I1 wants wo VIS-5e while h3.6 S1.8 wants wo H3.6 for every `hr-taxcert-*` row, so both cannot be green) · F-N1/F-C5/F-R5 shared ConfirmDialog renders (unrelated).
- **Build** `next build --webpack` (`SHARK_TSC_PREBUILD_OK=1`): rc 0 · BUILD_ID **`ac32EGhVR1hInBRIc79b8`** · `.next/cache` removed · 3216 restarted on it with `start.sh` (this tree's QC DB) · /login 200.
- **This tree's QC DB** on that build (reseed first: seed-acc-v2-qc rc 0 · seed-member-qc rc 0): **fitness 57/57 · fitness-hr 9/9 · qc-payroll 19/19 · qc-payroll-reverse 14/14 · qc-pdpa 10/10 · qc-acc-v2-audit1214-b2 30/30**. Final clean reseed afterwards rc 0 + rc 0 (00:14Z 19 Dec).

### Verified by running vs inferred
- **Ran:** QC4 guard probe · before-fix run (new tests red on the old code) · every count above · vis-5e on old and new code · typecheck · build · 3216 restart + /login · reseeds.
- **Inferred (code reading):** that no REST/AI path exposes 50 ทวิ/PND figures · the "stale" flag on old live certificates in real data (no production data looked at) · the UI notice text (`fnp`, candidate `notPaid`) — rendered code typechecks and builds, not opened in a browser.

### Not done / open for owner or HR lane
- Payslip yearly history and the HR `tax-year` report stay on approval/planned pay date (see table) — can differ from the 50 ทวิ/1ก by unpaid runs and Dec-paid-in-Jan runs.
- h3.6 S1.6 and vis-5e's 8 lane-freeze/render reds left (pre-existing).
- Seed-rewritten oracle files left uncommitted. Nothing pushed, deployed or run against production.

### Final state
3216 active on **ac32EGhVR1hInBRIc79b8** (this tree's QC DB) · clean reseed after all runs · no `.next/cache` · QC4 fixtures cleaned by each suite (Z1/residue checks green).
