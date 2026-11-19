# HR VIS-5e — oracle notes (lane C0 · 19 Nov 2026)

Oracle `scripts/qc-hr-vis-5e.mts` (≈32 KB) · branch `wip/hr-vis-5e-c0` from `session/hr` 747095210 · base = merge-base(HEAD, local session/hr).
Run: `bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 pnpm exec tsx scripts/qc-hr-vis-5e.mts` (`--list` prints the registry).
Unforced on base = SKIPPED ("no HR VIS-5e marker in date-fields.tsx / date-fields-rules.ts"). Forced on base = RED 19/21 · BASE-EXPECTATION 21/21 · output `hr-VIS-5e-red.txt`.
C0 opens no DB connection; Z1 = no file under src/ prisma/ scripts/ created/changed during the run + no outbound fetch.
Rulings used: brief defaults C1–C7 except C3 (`/app/approvals` gets one marked hunk: HR pending count + link — OQ10); owner answers 20 Nov (OQ2 B.E. + 24 h every form, tax year typed in B.E.; OQ3(1) en = Gregorian).

## 1. Contract for the builder (the oracle tests exactly this)

### 1a. `src/lib/modules/hr/date-fields-rules.ts` (pure — new file, "HR VIS-5e" in lines 1–3)
Not "use client" · only type imports · no `Date`, `Intl`, `toLocale*`, `fetch`, `await`, prisma, JSON import · no Thai literal (month names come in as an argument).
```ts
export type DateFieldKind = "date" | "time" | "month" | "datetime-local";
export type DateFieldLang = "th" | "en";
export function dateFieldLang(locale: string | null | undefined): DateFieldLang;            // startsWith("en") → "en" · anything else (th, null, "xx") → "th"
export function isDateFieldValue(kind: DateFieldKind, value: unknown): value is string;      // strict, see below
export function formatDateFieldValue(kind: DateFieldKind, value: unknown, lang: DateFieldLang, months: readonly string[]): string; // "" when empty/invalid
export function toBuddhistYear(ce: number): number;   // +543
export function toCommonYear(be: number): number;     // −543
export function yearFieldText(ce: unknown, lang: DateFieldLang): string;   // "2025"|2025 → th "2568" · en "2025" · not 4 digits → ""
export function yearFieldValue(text: unknown, lang: DateFieldLang): string; // th "2568" → "2025" · en "2025" → "2025" · trims · not /^\d{4}$/ (incl. full-width digits) → ""
```
- `months` = 12 names, index 0 = January = the existing `hr.self.m.m1…m12` (same names `period-label.ts` uses).
- Valid values: date `YYYY-MM-DD` real calendar day (leap years: 2024-02-29 ✓ · 2000-02-29 ✓ · 2100-02-29 ✗ · 2026-04-31 ✗) · time `HH:mm` or `HH:mm:ss` (00–23 · 00–59) · month `YYYY-MM` (01–12) · datetime-local `YYYY-MM-DDTHH:mm` (date + time rules). No zero-less forms (`2026-1-5`, `9:00`), no trailing parts, non-strings → invalid.
- Output: date `"<day without leading zero> <month> <year>"` (th year = B.E.) · month `"<month> <year>"` · time `"HH:mm"` (both languages, never AM/PM) · datetime-local `"<date text> HH:mm"`.
  Examples: `14 พ.ย. 2569` / `14 Nov 2026` · `พ.ย. 2569` / `Nov 2026` · `09:00` · `14 พ.ย. 2569 17:00`.
- Must equal `dayLabel` / `periodLabel` of `period-label.ts` for valid input (C0-P6).

### 1b. `src/lib/modules/hr/date-fields.tsx` ("use client" first line · "HR VIS-5e" in lines 1–3)
Imports `./date-fields-rules`; no Thai literal, no `toLocale*`, no `new Date(`; month names via next-intl (`hr.self.m`), texts via `hr.datefield`, locale via `useLocale()`.
```ts
export type HrDateFieldProps = {
  name?: string; defaultValue?: string; value?: string; onChange?: (v: string) => void; // uncontrolled (name+defaultValue) or controlled (value+onChange)
  min?: string; max?: string; step?: number; required?: boolean; disabled?: boolean; form?: string; id?: string;
  label?: string;    // aria-label of the native input
  testId?: string;   // data-testid ON THE NATIVE INPUT (existing ids move here unchanged)
  className?: string; // added to the wrapper
};
export function HrDateField(p: HrDateFieldProps): JSX.Element;      // native type="date"
export function HrTimeField(p: HrDateFieldProps): JSX.Element;      // native type="time"
export function HrMonthField(p: HrDateFieldProps): JSX.Element;     // native type="month"
export function HrDateTimeField(p: HrDateFieldProps): JSX.Element;  // native type="datetime-local" (correction-ui.tsx:100)
export function HrYearField(p: { name?: string; defaultValue?: string /* C.E. "2025" */; label?: string; testId?: string; required?: boolean; disabled?: boolean; form?: string; className?: string }): JSX.Element;
```
Rendered shape (checked on renderToStaticMarkup output):
- wrapper element with `data-hr-datefield="<date|time|month|datetime-local|year>"` and a 44 px class (`min-h-11` | `min-h-[44px]` | `h-11`);
- visible text in an element carrying `data-hr-datefield-text` = `formatDateFieldValue(...)`, or `hr.datefield.empty` when empty/invalid (ISO never shown);
- exactly ONE `<input>` carrying `name` — the native one, `type` as above, `value` = the given ISO string unchanged, `data-testid`=testId, `aria-label`=label, min/max/required passed; classes `absolute inset-0 … opacity-0` (covers the wrapper → a tap anywhere opens the device picker). Controlled mode without `name` renders no name attribute.
- `HrYearField`: visible `<input type="text">` (no `name`, `data-testid`=testId, value = `yearFieldText(defaultValue, lang)` → th "2568" / en "2025") + text `hr.datefield.era` + `<input type="hidden" name={name} value={C.E.}>` updated through `yearFieldValue` — the submitted `ty` stays C.E., so no action/page parser changes.
- Literal `type=` values in the file only date|time|month|datetime-local|text|hidden (`type={kind}` with the union type is fine).

### 1c. Messages / inventory
- `hr.datefield` in th and en, same keys, non-empty strings, en without Thai; required keys `empty` (text when no value) and `era` (th «พ.ศ.» · en e.g. «AD»). No other key changes in C0.
- The component hard-codes no test id; any literal `data-testid` added in these files needs an inventory row `wo: "VIS-5e"`. All base rows must survive.

## 2. Checks (21) · base status (forced) · how each fails on base
| id | base | fails on base because |
|---|---|---|
| C0-S1 scope (control) | GREEN | — (only the oracle + notes differ from base) |
| C0-S2 new files + marker | RED | both files absent |
| C0-S3 rules purity + exports | RED | file absent → every key false, all 7 exports missing |
| C0-S4 component statics | RED | file absent |
| C0-S5 hr.datefield messages | RED | block absent in th/en |
| C0-S6 test ids / inventory | RED | file absent (no testId pass-through) |
| C0-P1 date vectors (B.E./C.E., 12 months, boundary, leap, lang) | RED | rules import absent |
| C0-P2 time 24 h + datetime-local | RED | same |
| C0-P3 month vectors | RED | same |
| C0-P4 empty/invalid → "" / false | RED | same |
| C0-P5 B.E.↔C.E. year + round-trip 1900–2100 | RED | same |
| C0-P6 = period-label dayLabel/periodLabel | RED | same |
| C0-R1…R8 render | RED | component import absent ("component absent") |
| C0-Z1 residue (control) | GREEN | — |

**Positive control (done, then thrown away):** a 60-line reference implementation of §1 in a throwaway `git worktree` under /tmp (removed) → 21/21 green. Mutation controls on it: th year left C.E. → P1 P2 P3 P5 P6 R1 R2 R3 R6 R7 red · `toLocaleDateString("th-TH")` in the component → S4 · `name` on the visible year input → R6 · `min-h-9` → S4 R5 · Feb always 29 days → P4. So every RED on base is "absent", not a broken check.

Census printed by the oracle (information, not a check): **32** native inputs left in HR tsx on this base (brief said 34 on 7d532038e): EmployeeProfileForm 64 105 108 120 123 · PayAdjustForm 53 · RunRowActions 115 119 · bank-files/ui 167 · lifecycle-ui 389 · line-ui 159 · ot-ui 51 55 59 · payroll-opening-ui 106 · payroll-run-ui 168 · reports-ui 84 88 · roster-ui 957 961 · self-ui 513 689 693 866 · stock-charge-ui 142 · ui 377 381 946 948 · hr/settings/page 292 296 468. **Plus correction-ui.tsx:100 `datetime-local`** (missed by the brief's list as a kind) → added `HrDateTimeField` to the contract. Tax-year `ty` (filings/ui.tsx:309, text input, C.E.) → `HrYearField`.

## 3. Sections left for later lanes (in the oracle, marked TODO, no ids registered)
Ids: lane A `A-*`, lane B `B-*`, lane C `C-*`, lane D `D-*`, controller `X-*` (registry entries go under the matching comment in `CHECKS`; code under the matching TODO block). TODO lists = §9 items per lane (language/th-value/th-TH, D11 swap per lane file, `wrap` on every HR page, approvals hunk OQ10, workedDays vectors, paid/reversed, banner_DRAFT 0, OQ9 split, B2/B11 refusal codes, census = 0, testid ↔ inventory, VIS5E_ALLOW negative control). A lane that adds DB work must use `qc4Env` + cleanup in `finally` and extend C0-Z1 with its residue.

## 4. VIS5E_ALLOW negative control — design (brief §7.8 · nothing edited yet)
Suites/checks that freeze files VIS-5e lanes will touch (each needs a `VIS5E_ALLOW` acceptance, added by the controller as ORACLE-EDIT):
| suite · check | freezes | lanes that will hit it |
|---|---|---|
| qc-hr-priv-2 S4 (frozen + oracle edits) / S5 (allowed files · marked hunks) · S2 (PAY_SCOPE_EXCLUDED_TEXT in 2 files — C5) | `VIS5_SRC`/`VIS5A_SRC` lists, payroll-ui, filings/**, bank-files/** | A (ui.tsx, overview, InboxBatch, hub, module-tabs, sys/[id]/page) · B (payroll-ui, payroll-run-ui, reports-ui, bank-files/ui, filings/ui) |
| qc-hr-h4.3-lib S1.6 (frozen unchanged) | hr reports/judge/leave/lifecycle/inbox/privacy/self/payroll/payslip, labor-* | A (lifecycle-ui, labor-ui) · B (payslip-ui, reports-ui) · C (self-ui) · D (actions.ts) |
| qc-hr-vis-5a S1/S2 + vis-5-lib diffStatics (5b/5c) | payroll/attendance pages, payroll(-run)-ui, reports-ui, ui.tsx ranges, module-tabs, overview/InboxBatch/hub, employees pages, EmployeeProfileForm | A · B · C |
| qc-hr-vis-5d (when merged) | settings pages + settings cards | A (if `wrap` reaches settings pages) · B/C (settings cards stay VIS-5d) |
| qc-hr-leave-3 ST2/ST3 | frozen list + marked hunks | A (BulkLeaveApprovals, leave page) · D (actions.ts) |
| qc-hr-preprod-1 PP1-ST2 | frozen unchanged | whichever lane touches its list (check at allowlist time) |
| messages checks (S5 of 5b/5c, vis-5a v5Keys) | changed keys outside own blocks | every lane (new blocks hr.nav, hr.legacy, hr.payadj, hr.datefield …) |

Shape (one shared predicate, so every suite accepts the same thing): `scripts/qc-hr-vis-5e-lib.mts` exports
`VIS5E_ALLOW: Record<"C0"|"A"|"B"|"C"|"D", { files: string[]; fresh: string[]; blocks: string[] }>` (= brief §8 table) and
`vis5eOk(file, hunks, { isNew, head3, changedKeys }) → true | reason` — true only when the file is in some lane's list AND every hunk has an ADDED line containing both `HR VIS-5e` and `◂` (new file: absent at base + marker in lines 1–3; messages: every changed leaf key under that lane's blocks). Old suites call it in their existing allow chain (like `vis5aOk`/`v5Ok`), nothing else.
Negative control = a pure section in qc-hr-vis-5e (`X-N1…`), run on synthetic hunks, every one must be REFUSED:
1. one marked hunk + one unmarked hunk in the same file; 2. marker only on a removed line; 3. `HR VIS-5e` without `◂`; 4. marker inside a string literal of an otherwise unmarked hunk in another file not in any list (`src/lib/modules/hr/payroll-rules.ts`, `prisma/schema.prisma`); 5. new file with the marker on line 4; 6. message key changed outside the lane blocks (e.g. `hr.run2.done` th value) and a th value of a moved key that differs from base; 7. a file of lane B accepted under lane A's list only (cross-lane) when the hunk claims lane A; plus a positive case (all hunks marked, file listed) that must be ACCEPTED (so the control is not vacuous).
Live control (controller, once per suite after adding the allowlist): on a scratch branch add one unmarked line to an allowed file → that suite's check must go RED; revert.

## 5. Open questions for the controller
- Q1 `datetime-local` (correction-ui.tsx:100, `hr-corr-time`) is not in the brief's D11 kinds; I added `HrDateTimeField` to the C0 contract (B.E. + 24 h). Confirm, or rule it out of scope.
- Q2 `type="month"` has no native picker in desktop Safari/Firefox (falls back to a text box under the overlay → tap shows nothing useful). Accept as-is for this RUN, or lane builders keep a visible fallback? Walker NATIVE-PICKER can only check the attribute.
- Q3 Native time pickers on 12-hour devices still show AM/PM inside the OS picker; the overlay text is 24 h. Owner answer says "24 ชม." — assumed to mean the displayed value. Confirm.
- Q4 `hr.datefield.empty` wording (e.g. th «เลือกวันที่» vs «—»): oracle only requires the key and parity; th is a NEW string (not a moved one, so §7.4 "th = old text" does not apply). self-ui's current DateField shows «—»; lane C's swap will change that text unless `empty` = «—». Rule which.
- Q5 HrYearField: the hidden C.E. value of a GET filter form (`ty`) — fine for `<form method=get>`; lane B must also keep `issueTaxCertificate*Action` reading `ty` in C.E. (no change). Confirm no lane may switch actions to B.E.
- Q6 `hrTabs`/nav, approvals hunk, census = 0: registered as lane/controller TODOs only — no check ids yet; lanes add them via the oracle writer (one file, COMMON §G).

## 6. VIS5E_ALLOW + base pins 20 Nov (controller-approved ORACLE-EDIT · oracle writer)
Commit `28a2e658e` on `wip/hr-vis-5e-c0` (oracle files only) · every edit in an older oracle is a hunk with `ORACLE-EDIT (HR VIS-5e · controller) 20 Nov … ◂`. Logs `/tmp/vis5e-allow/*.log`.

### 6.1 The shared predicate — `scripts/qc-hr-vis-5e-lib.mts` (new · "HR VIS-5e" in line 2)
- `VIS5E_ALLOW` = brief §8 table: **C0** fresh `date-fields.tsx` · `date-fields-rules.ts` · `scripts/qc-hr-vis-5e.mts` · `scripts/qc-hr-vis-5e-lib.mts` · block `hr.datefield` — **A** `ui.tsx`, `sys/[id]/page.tsx`, `module-tabs.tsx`, hub-ui, overview-ui, InboxBatch, BulkLeaveApprovals, PinField, lifecycle-ui, labor-ui, law-ui + every `sys/[id]/hr/**/page.tsx` except `settings/page.tsx` and `settings/law/page.tsx` · blocks nav hub inbox legacy life labor — **B** the 14 payroll/document/report tsx · blocks run2 payview payadj stock we attpay bank filing ytd report — **C** attendance/correction/roster/ot/self-ui, KioskClock, MobileClock, EmployeeProfileForm, people-ui, people-rules, line-ui + `src/app/app/me/hr/**.tsx` · blocks attendance correction roster ot self kiosk people — **D** `hr/actions.ts`, `hr/payroll-actions.ts`, `app/approvals/page.tsx` · block leave — **T** (controller tools) walk-hr.mts, seed-hr-walk.mts (edited), walk-hr-lib.mts (fresh), walk-hr-matrix.json (data, by name).
  `hr/payroll/page.tsx` sits in lane A; if B3 needs it (brief §8 last paragraph) move it to B by editing that one list — every suite follows.
- `vis5eJudge` (pure) accepts a file only when: fresh (absent at base) + in the lane's `fresh` list + "HR VIS-5e" in lines 1–3 · edited: ≥1 hunk and EVERY hunk adds a line with "HR VIS-5e" and "◂", and no hunk names another lane (`HR VIS-5e · B` in a lane-A file → refused; the two own oracle files are exempt from the lane-name rule) · older oracles in `VIS5E_ORACLE_EDITS` (priv-2 · h4.3-lib · vis-5a · vis-5-lib · vis-5c · leave-3): every hunk "ORACLE-EDIT (HR VIS-5e … ◂" · messages th/en: every changed leaf key under `hr.datefield.` (C0), or a NEW key (absent at base) under one lane block — re-valued existing keys are refused · inventory: every added/changed row `wo: "VIS-5e"`, no base row gone. `vis5eOk(base, f)` builds the inputs from git; `vis5eKeyOk` for key-by-key suites.
- `VIS5E_TICKET_BASE = 747095210` + `pinnedBase(pin, fallback, env)` (pin when `git merge-base --is-ancestor pin HEAD`, else fallback = merge-base; env override).

### 6.2 Where it is called (hunks)
| file | hunks | checks |
|---|---|---|
| qc-hr-priv-2.mts | 4 | import · S4 frozen list (chLeft) + S4 oracle filter (`return false`) · S5 `v5e` in `out` and in the PRIV-2 unmarked-hunk filter |
| qc-hr-h4.3-lib.mts | 2 | import · S1.6 `v5e` in `hrLeft` and `oraclesLeft` |
| qc-hr-vis-5a.mts | 4 | import · S2 outside · S3 (VIS-5a unmarked hunks skip a VIS-5e lane-B file) · S5 "new client" skips the C0 fresh component (*Satang rule still applies) |
| qc-hr-vis-5-lib.mts (5b + 5c) | 8 | import · `TICKET_BASE`/`ticketBase` · diffStatics S1 (`vis5eOk`) · ui.tsx range loop S2 (lane-A hunk) · msgStatics S5 (`vis5eKeyOk`) · `invRows(atBase, base)` · `baseIdsGone(page, base)` (2 hunks) |
| qc-hr-vis-5c.mts | 3 | import `ticketBase` · S6 condMoved vs ticket base · S7 base ids vs ticket base (detail prints `ticketBase=`) |
| qc-hr-leave-3.mts | 4 | import · ST2 allowed · ST2 frozen · ST3 marked |
| qc-hr-vis-5e.mts | 7 | import · registry X-N1…X-N9 + X-B1 · `TB`/`C0_IN_BASE` · C0-S1 (controller oracle edits always; other lanes only once C0 is in base) · C0-S2 "new" vs TB · C0-S5 other lanes' new keys once C0 is in base · X-N/X-B code |
qc-hr-preprod-1 PP1-ST2: green before and after (its frozen list touches no C0 file) — **not edited**; it will need `vis5eOk` when a lane touches one of its frozen files (check at that lane's allowlist time). qc-hr-vis-5b.mts: no edit (uses vis-5-lib).

### 6.3 Negative controls
Pure (qc-hr-vis-5e, every run): X-N1 mixed marked/unmarked hunks · bare removal · no hunks — X-N2 marker only on a removed line — X-N3 "HR VIS-5e" without ◂ — X-N4 fully marked hunks in payroll-rules.ts · prisma/schema.prisma · hr/settings/page.tsx (VIS-5d) · marker inside a string in payroll.ts — X-N5 fresh file marker on line 4 · new file not in a fresh list · new file in an edited list — X-N6 hr.run2.done re-valued · new key hr.foo.bar · existing hr.hub.title re-valued · no keys · inventory row wo VIS-5d · base row gone — X-N7 lane-B file claiming A · ui.tsx claiming C — X-N8 older oracle without "ORACLE-EDIT (HR VIS-5e" · oracle not in the list: all REFUSED. X-N9 (accept control): lane-B file all marked (one hunk claims B) · ui.tsx lane A · C0 fresh marker line 1 · new hr.nav key + hr.datefield key · VIS-5e inventory row · controller oracle edit · me/hr page (lane C) + `vis5eKeyOk` new/old hr.legacy key: all ACCEPTED. X-B1: pin 747095210 kept · bogus pin → merge-base · vis-5c ticketBase = 7d532038e.

Live (scratch edit on top of 28a2e658e, reverted with `git checkout`, tree clean after each — `/tmp/vis5e-allow/{n1,n2,p1,tb}-*`):
| state | priv-2 | h4.3 | vis-5a | vis-5b | vis-5c | leave-3 | vis-5e |
|---|---|---|---|---|---|---|---|
| N1 unmarked comment line appended to `hr/payroll-ui.tsx` (lane B, in scope) | RED 46/47 S5 `hunks=hr/payroll-ui.tsx:unmarked` | RED 44/45 S1.6 `hr=changed: …payroll-ui.tsx` | RED 41/42 S3 `payroll-ui.tsx:1/1 hunks unmarked` | RED 33/34 S1 `outside=…payroll-ui.tsx` | RED 42/43 S1 same | RED 51/53 ST2 `outside=+frozen=payroll-ui.tsx` · ST3 `payroll-ui.tsx#1` | RED 30/31 C0-S1 |
| N2 `// HR VIS-5e ◂` line appended to `hr/payroll.ts` (no lane) | RED 46/47 S5 `payroll.ts:unmarked` | RED 44/45 S1.6 `hr=changed: …payroll.ts` | RED 40/42 S1 `untouched changed: payroll.ts` · S2 `outside=payroll.ts` | RED 33/34 S1 `outside=…payroll.ts` | RED 42/43 S1 same | RED 51/53 ST2 · ST3 `payroll.ts#1` | RED 30/31 C0-S1 |
| P1 (positive) `// HR VIS-5e ◂` line appended to `hr/payroll-ui.tsx` | GREEN 47/47 | GREEN 45/45 | GREEN 42/42 | GREEN 34/34 | GREEN 43/43 | GREEN 53/53 | RED 30/31 C0-S1 (by design: on the C0 lane C0-S1 is C0-only; other lanes pass only once C0 is in base) |
| TB vis-5c: inventory row `hr-profile-unit` conditional reverted to its 7d532038e text + `data-testid="hr-register-create-unit"` (a 7d532038e base id, ui.tsx:577) renamed | — | — | — | — | RED 40/43 S6 `conditional=hr-profile-unit` · S7 `hr-register-create-unit ticketBase=7d532038e` (+ S2 for the unmarked ui.tsx hunk, incidental) | — | — |

### 6.4 Post-merge base (task B)
- **How 5a/5b do it:** no pin, no post-merge mode, no env in the controller scripts (`hr-ctl-scripts/pm-*.sh` set only `QC_H06_BASE`; `QC_VIS5A_BASE` / `QC_VIS5_BASE` appear only in the oracle notes as manual overrides). Base is always `merge-base(HEAD, session/hr)`. After their merge the diff-based checks simply see an empty (or the next lane's) diff: "only my files / every hunk marked / unchanged vs base" become vacuously green, content checks keep biting. That works for 5a/5b because none of their checks asserts "this ticket CHANGED something vs base".
- **Why 5c broke:** two checks do assert that. S6 `condMoved` requires the two profile rows' `conditional` to DIFFER from base — on any branch whose merge-base already contains 471f6fc69 base = updated → "unchanged" → RED. S7 `baseIdsGone` reads the base inventory; once the base inventory holds VIS-5c's own rows with a mid-id wildcard (`hr-people-remove-*-trigger`, `…-sheet`) `idRe` only strips a TRAILING `*`, so the literal `…-*-trigger` is never found in source → RED (latent helper limitation, harmless as long as base = pre-5c). Reproduced: `QC_VIS5_BASE=HEAD QC_VIS5_TICKET_BASE=HEAD` (= what session/hr's current copy of vis-5c does on session/hr) → **41/43, S6 `conditional=hr-profile-unit | hr-profile-employment-status`, S7 `hr-people-remove-*-trigger | hr-people-remove-*-sheet`**. So vis-5c as it is on `session/hr` today is RED on session/hr itself; this commit fixes it once merged.
- **Fix (house way):** `vis-5-lib` `TICKET_BASE["5c"] = 7d532038e` (lane wip/hr-vis-5bc merge-base with `471f6fc69^1` = 2590d79cb; the 5c header's 8df167086 is its ancestor = the earlier rebase point) · `ticketBase(tk)` = pin if ancestor of HEAD else `BASE` · env `QC_VIS5_TICKET_BASE`. Only S6 and S7 use it; S1/S2/S5 (scope) stay on merge-base on purpose — pinning scope would count every later ticket's files as "outside". Result: same meaning on the lane (merge-base there was 7d532038e), on session/hr and on later branches; green for the right reason (TB control above turns both RED).
- **Gate simulation** (`QC_VIS5_BASE=HEAD QC_VIS5A_BASE=HEAD` on 28a2e658e = merge-base == HEAD): vis-5a 42/42 · vis-5b 34/34 · vis-5c 43/43 · vis-5e 31/31.
  Not simulated: a real checkout of `session/hr` (its tree lacks C0 and these oracle edits; HEAD here has them — content checks ran on C0-present content) and priv-2/h4.3/leave-3 with their own base envs (`QC_PRIV2_BASE` / `QC_H43_BASE` / `QC_LEAVE3_BASE`) = HEAD — they were run only on merge-base.
- **vis-5e (designed now):** `TB = pinnedBase(747095210, BASE, "QC_VIS5E_TICKET_BASE")`. C0-S2 ("both files new") uses TB — on merge-base it would turn RED after the C0 merge (files present at base). C0-S1/C0-S5 stay on merge-base; once C0 is in base (`C0_IN_BASE`) other lanes' files/keys pass under VIS5E_ALLOW, on the C0 lane they stay C0-only (P1 row above). C0-S6 (base rows kept · new rows wo VIS-5e) is safe on merge-base. Later lane sections that assert "changed vs base" must use TB (or their lane's own pin), never BASE.
- **What qc-hr-vis-5d needs (branch wip/hr-vis-5d a3fb007a0, not edited here):** its K1 pre-check (`INVBASE` from `base(F.inv)`, ~line 261–268) asserts `hr-settings-stub-note` / `hr-settings-law-link` `conditional` CHANGED vs base — identical failure mode to 5c S6 after its merge. It needs a ticket pin: `const TB = pinnedBase("<5d lane merge-base at merge time — today c4f5b2b99 (merge-base wip/hr-vis-5d ∩ session/hr)>", BASE, "QC_VIS5D_TICKET_BASE")` (import from qc-hr-vis-5e-lib, or a `TICKET_BASE["5d"]`-style entry if 5d moves into vis-5-lib) and `INVBASE` + the `gone` loop (line 268) read at TB. Its other base reads are safe post-merge: S1/S2/S4 iterate `CH` (empty/vacuous), line 185 `lostIds` and X1 `wrappersOf(base(F.page))` compare against base = HEAD (equal ⇒ green; X1 "base names drift" checks base names = WRAP, which holds once 5d is in base). Also its S1/S2/S5-style checks need `vis5eOk` (VIS5E_ALLOW) when VIS-5e lanes run on top of it (settings pages are not in any VIS-5e lane — correct, they stay frozen). Verify with `QC_VIS5_BASE=HEAD` before/after merging 5d.

### 6.5 Counts (forced · this tree)
| suite | before (head ac0b5ebd2) | after (28a2e658e) |
|---|---|---|
| vis-5e | 21/21 | 31/31 (21 + X-N1…X-N9 + X-B1) |
| vis-5a | 40/42 (S2 S5) | 42/42 |
| vis-5b | 32/34 (S1 S5) | 34/34 |
| vis-5c | 39/43 (S1 S5 S6 S7; the run read 38/43 because Z1 caught a fixture tenant of a vis-5c run I had killed — tenant removed with the suite's own cleanupFx, Z1 green on every later run) | 43/43 |
| priv-2 | 45/47 (S4 S5) | 47/47 |
| h4.3 | 44/45 (S1.6) | 45/45 |
| leave-3 | 51/53 (ST2 ST3) | 53/53 |
| preprod-1 | 57/57 | 57/57 |
Residue: every suite's Z1/residue green; `git status` src/scripts/prisma clean after each control.

### 6.6 Open / for the controller
- Lanes A–D and T are live in VIS5E_ALLOW now (marker-gated). Tools lane wip/hr-vis-5e-tools has unmarked hunks (seed-hr-walk 2/16 without "HR VIS-5e … ◂", walk-hr 6/37) → those will be refused by every suite until marked.
- Lane rules are file-level; the brief's "outside the settings card" splits (payroll-run-ui `PayrollEngineCard`, lifecycle/labor/line/work-entries/attendance-pay/bank-files/filings settings cards = VIS-5d) are NOT enforced by VIS5E_ALLOW — the lane's own vis-5e section (or vis-5d's range check) must pin them.
- Messages: lanes A–D may only ADD keys under their blocks; re-valuing an existing key needs an ORACLE-EDIT (by design, §7.4).
- vis-5a S4 (pinned privacy bodies + `actions.ts:file` sha) and S1 UNTOUCHED are intentionally NOT on VIS5E_ALLOW — lane D (`actions.ts`, `payroll-actions.ts`) will turn S4 red and needs a ruling.
- preprod-1 PP1-ST2: add `vis5eOk` when a lane touches its frozen list.
