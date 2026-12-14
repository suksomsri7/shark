# HR VIS-5e — lane C0 builder notes (19 Nov 2026)

Tree `/root/projects/shark-hr-b` · branch `wip/hr-vis-5e-c0` · oracle head 3fc3fda31 · base (merge-base session/hr) 747095210.
Contract = `ledger/wo-notes/hr-VIS-5e-oracle.md` §1 · controller rulings 1–6 (19 Nov). No page/input swapped (lanes A/B/C).

## 1. Files : lines
| file | what |
|---|---|
| `src/lib/modules/hr/date-fields-rules.ts` (new, pure, marker l.1) | `DateFieldKind`/`DateFieldLang` :5-6 · `dateFieldLang` :9 · `daysInMonth` :22 · `DateFieldParts` :28 · `dateFieldParts` :52 · `isDateFieldValue` :64 · `dateFieldValueOf` :72 (ISO from parts — fallback) · `toBuddhistYear`/`toCommonYear` :80/:84 · `formatDateFieldValue` :93 · `yearFieldText` :108 · `yearFieldValue` :115 |
| `src/lib/modules/hr/date-fields.tsx` (new, "use client" l.1, marker l.2) | props types :10/:30 · support probe `browserSupports` :49 + `useUnsupported` (useSyncExternalStore, server snapshot = false) :60 · `DateLikeField` :69 (overlay text + ONE native named input, `title` = `hr.datefield.pick.*`) · `FallbackField` :112 · `HrDateField/HrTimeField/HrMonthField/HrDateTimeField` :201-215 · `HrYearField` :218 |
| `src/messages/{th,en}/common.json` :2459-2474 | one hunk each: new block `hr.datefield` = `empty` («—» both, ruling 4) · `era` (พ.ศ. / AD) · `pick.{date,time,month,datetime}` (tooltip on the native input) · `day month year hour minute` (fallback control labels). Keys identical th/en; no other key touched. |
| `scripts/hr-ui-inventory.json` | untouched — the component has no literal test id (testId prop only). |

## 2. Design
- Server/static markup (what the oracle renders): `<span data-hr-datefield=kind class="relative flex min-h-11 …">` + `<span data-hr-datefield-text>` (formatted text or `hr.datefield.empty`) + `<input type=kind name value=ISO … class="absolute inset-0 h-full w-full cursor-pointer opacity-0">`. Uncontrolled (name+defaultValue) keeps an internal state so the overlay text follows the picker; controlled = value+onChange.
- Year field: visible `type=text` (no name, numeric, `pattern [0-9]{4}`, testId) showing B.E. on th / C.E. on en + era text + `type=hidden name=… value=C.E.` (via `yearFieldValue`; invalid text → ""). Ruling 5: submitted `ty` stays C.E.
- **Fallback (ruling 2)**: after hydration `useSyncExternalStore` probes `document.createElement("input").setAttribute("type", kind)` → `.type === kind` (cached per kind). Server snapshot is always "supported", so SSR/static markup is exactly the contract and hydration does not mismatch; an unsupported browser re-renders once on the client into:
  - month: `<select>` month names (hr.self.m) + year text input in the page era (th B.E.) + era label;
  - date: day select (1…days of chosen month) + month select + year; datetime-local: date parts + hour (00–23) / minute selects (24 h); time: hour/minute selects (minute step = `step`/60 when step ≥ 60);
  - all visible parts have no `name`; ONE `<input type=hidden name=… value=ISO data-testid=testId>` carries the value (`dateFieldValueOf`, "" until all parts are valid; day clamped to month length).
  - Not handled in the fallback: `min`/`max` (not enforced by the selects — server validation as today); a controlled parent changing `value` after mount does not re-sync the fallback parts (no caller does that today).
- Wrapper reacts to `disabled` (opacity-50); `id` on the native input (fallback: on the first select).
- `pick.*` tooltip: also makes the th empty render contain Thai (C0-R8 th control needs Thai on an empty field once `empty` = «—»). It is a real hover/assistive hint, but it was added in this lane — controller may prefer an ORACLE-EDIT of R8's empty-th control instead (decision below).

## 3. Results (all through `bash scripts/iso.sh bash scripts/qc-hr.sh bash scripts/with-gate-lock.sh …`)
- `qc-hr-vis-5e` forced #1 0 (21/21) · forced #2 0 (21/21) · unforced 0 (21/21) · C0-Z1 residue none. (Re-run after the typing-only edit: see §5.)
- `fitness.mts` no env 0 (54/54) · env 0 (54/54) · `fitness-hr.mts` no env 0 (9/9) · env 0 (9/9).
- Picker: `# LEAN · changed: src/lib/modules/hr/date-fields-rules.ts src/lib/modules/hr/date-fields.tsx src/messages/en/common.json src/messages/th/common.json · oracles picked: qc-hr-h0.5 qc-hr-h2.2 … qc-hr-hf-sso` (+ shared list). Logs `/tmp/vis5e-c0-scratch/logs/`.
  - seed-hr-qc 0 (34/34) · h2.2 60/60 · h2.3 79/79 · h2.4 68/68 · h2.5 79/79 · h2.6 56/56 · h2.7 94/94 · h2.9 58/58 · h2.10 57/57 · h2.11 70/70 · h3.1 58/58 · h3.2 64/64 · h3.3 51/51 · h3.4 85/85 · h3.5 53/53 · h3.6 62/62 · h3.7 68/68 · h3.8 78/78 · h3.9 60/60 · h4.4 86/86 · h4.6 69/69 · h4.8 48/48 · hf-sso 41/41 — all exit 0.
  - `*-lib` entries (h3.4-ytd-lib, h4.2-lib, h4.3-lib, h4.5-lib) exit 0 with no output (libraries).
  - exit 0: qc-hr-attendance · qc-hr · qc-bulk-ops · qc-hf-hr-privacy · qc-hr-leave-booking · qc-payroll · qc-hr-payadjust · qc-payroll-reverse · qc-hr-roster · qc-booking-hours-hr · qc-calendar · qc-approval · qc-approval-wiring · qc-approval-edit · qc-crm-c3.3 · qc-crm-c0.3 · qc-ai-proposals · qc-ai-tools · qc-chat-staff-perms · qc-account-cpa.
  - **qc-hr-h0.5 exit 1 (67/71)** — S6.2 S6.4 S6.5 S6.7: the backfill child is spawned through `scripts/qc4.sh` (`qc-hr-h0.5.mts:595`) while this run's parent DB is ep-orange-dust (qc-hr.sh) → child sees no fixture rows (`plain 0 …`). Wrapper mismatch, not C0 (no PIN/DB code touched). Controller run on QC4 should be green.
  - **qc-nav-functions exit 1** — S5 HOTEL (3/17) + BOOKING (5/10) sub-routes missing from the accordion; HR 10/11 unchanged. Not C0 (no route/page/nav file touched).
- Extra frozen-file suites (not picked, run because the brief lists them): see §4. `qc-hr-preprod-1` 0 (57/57).
- After a typing-only edit (`DateFieldParts` annotation, commit 2): vis-5e forced 0 (21/21) · unforced 0 (21/21) · fitness-hr 0 (9/9).
- typecheck (`env NODE_OPTIONS=--max-old-space-size=12288 ISO_MEM=14000M … pnpm typecheck`, MemAvailable 21 GB at start, queued behind other lanes): **exit 2, 17 errors — all in tracked controller scratch scripts `ledger/hr-ctl-scripts/{priv3-build_measure3b,priv3-hunt_pA-pages,priv3-hunt_pB-actions,priv3-hunt_pC-xtenant,vis5bc-oracle_pc}.mts` (TS5097 `.mts` import ext · TS2307 `./fx.mts` · TS2339), untouched by C0; 0 errors under src/ or scripts/.**

## 4. Frozen-file reds (expected — for the VIS5E_ALLOW allowlist; NOT fixed here)
| suite · check | message |
|---|---|
| qc-hr-priv-2 · S4 | `frozen · oracle edits marked (R9)` — actual `oracles unchanged scripts/qc-hr-vis-5e.mts` (oracle file itself, already on 3fc3fda31) |
| qc-hr-priv-2 · S5 | `allowed files · marked hunks` — actual `outside=src/lib/modules/hr/date-fields-rules.ts,src/lib/modules/hr/date-fields.tsx hunks=ok` |
| qc-hr-h4.3 · H43-S1.6 | `frozen unchanged vs base` — actual `oracles=scripts/qc-hr-vis-5e.mts` (oracle file only) |
| qc-hr-vis-5a · S2 | `changed files ⊆ allow list` — actual `outside=scripts/qc-hr-vis-5e.mts \| date-fields-rules.ts \| date-fields.tsx` |
| qc-hr-vis-5a · S5 | `no new *Satang arithmetic in tsx · no new "use client" file` — actual `new client src/lib/modules/hr/date-fields.tsx` |
| qc-hr-vis-5b · S1 | `diff vs merge-base: only VIS-5b files` — actual `outside=scripts/qc-hr-vis-5e.mts \| date-fields-rules.ts \| date-fields.tsx` |
| qc-hr-vis-5b · S5 | `hr.hub block … no other message key changed` — actual `thOnly/enOnly: hr.datefield.empty,hr.datefield.era,hr.datefield.pick.date…` |
| qc-hr-vis-5c · S1 | same as 5b S1 |
| qc-hr-vis-5c · S5 | `hr.people block … no other message key changed` — actual `hr.datefield.*` |
| qc-hr-vis-5c · S6 | `inventory rows (wo VIS-5c)` — actual `conditional=hr-profile-unit \| hr-profile-employment-status` — **not caused by C0** (inventory + people files unchanged vs base) |
| qc-hr-vis-5c · S7 | `every test id of both pages in the base inventory still exists` — actual `hr-people-remove-*-trigger \| hr-people-remove-*-sheet` — **not caused by C0** (same) |
| qc-hr-leave-3 · ST2 | `changed ⊆ allowed` — actual `outside=scripts/qc-hr-vis-5e.mts, date-fields-rules.ts, date-fields.tsx, src/messages/en/common.json, src/messages/th/common.json` |
| qc-hr-leave-3 · ST3 | `src hunks marked HR LEAVE-3` — actual `date-fields-rules.ts#1 date-fields.tsx#1 common.json#1 common.json#1` |
| qc-hr-preprod-1 · PP1-ST2 | green (57/57) — no red |

## 5b. §F self-check
1. no new page/route ✓ · 2. no tx ✓ · 3. no scope code ✓ · 4. no dev text to users (all strings from hr.datefield / hr.self.m) ✓ · 5. no tx options ✓ · 6. no migration ✓ · 7. no privileged path ✓ · 8. no rate limit ✓ · 9. no outbox event ✓ · 10. changed files = the 2 new files + 2 message blocks + this note ✓ (C0-S1 green).

## 6. Not verified
- No real-browser test (no build/server in this lane): native picker opening, overlay tap, Firefox/Safari month fallback, hydration of the fallback — press-test by the lanes/controller. Fallback was checked only by reading + pure vectors of `dateFieldValueOf`.
