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
