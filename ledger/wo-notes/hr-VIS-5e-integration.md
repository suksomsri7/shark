# HR VIS-5e — integration of C0 + tools on session/hr (VIS-5c + VIS-5d) · 20 Nov

Tree `/root/projects/shark-hr-b` · branch `wip/hr-vis-5e-c0` (was 05c8f07dc). `session/hr` (d8c4f4c82) and `wip/hr-vis-5e-tools` (56eed6316) were not touched. Lane DB ep-orange-dust (QC4 wrapper `qc-hr.sh`). Logs `scratchpad/v5e-int/log/` (not committed).

| sha | what |
|---|---|
| 1e135fcab | merge `session/hr` d8c4f4c82 (VIS-5c + VIS-5d) |
| ec330cc78 | ORACLE-EDIT: VIS5E_ALLOW on qc-hr-vis-5d + vis-5d in `VIS5E_ORACLE_EDITS` |
| 18cb0477c | merge `wip/hr-vis-5e-tools` 56eed6316 |
| 8ee84dcd7 | lane T: marker comments on the 8 unmarked tool hunks |
| 360a7422e | ORACLE-EDIT: vis-5e C0-S1 accepts lane T |
| this commit | these notes |

## 1. Merge 1: session/hr
Conflicts: 5 oracle files, no src file. Each one was resolved as a union. Every merged line keeps the VIS-5d predicate and the VIS-5e predicate, and carries `ORACLE-EDIT (HR VIS-5e · controller) 20 Nov re-merge: VIS-5d + VIS-5e both kept ◂`.
| file | resolution |
|---|---|
| qc-hr-h4.3-lib S1.6 `hrLeft`/`oraclesLeft` | session/hr line (`!vis5dOk` first) + `&& !v5e(f)`; the `v5e` const is kept |
| qc-hr-leave-3 ST2 `bad` / `fz` · ST3 | session/hr line (+`v5dOk`) + `vis5eOk(BASE, f)` |
| qc-hr-priv-2 S4 `chLeft` · S5 `out`/`bad` | session/hr line (+`vis5dOk`) + VIS5E_ALLOW / `v5e` in both `out` and `bad` |
| qc-hr-vis-5a S2 `out` · S3 `bad` · S5 new client | session/hr line (+`v5dOk`) + `vis5eOk` |
| qc-hr-vis-5-lib msgStatics `moved` | session/hr line (`run2\|payview\|setview` + LIFE_MOCKUP) + `vis5eKeyOk` |

Auto-merged cleanly:
- vis-5-lib: the `TICKET_BASE["5c"]` / `ticketBase` lines sit next to the VIS-5d V5_TOOLS `"HR VIS-5d"` edit. They are different lines.
- vis-5c.
- messages th/en: the result is hr.setview ∪ hr.datefield; the diff vs session/hr is only the 15 hr.datefield lines per file.
- Inventory (696 rows) and matrix: valid JSON.

The src diff vs session/hr is the C0 files and the messages only.

The vis-5d K1 pin (`VIS5D_TICKET_BASE` c4f5b2b99) is **left as is**. I did not fold it into the shared `ticketBase("5d")`. The meaning is the same, and the fold would need its own simulated post-merge run and negative control.

## 2. Oracle edits (each narrow · marked `ORACLE-EDIT (HR VIS-5e · controller) 20 Nov … ◂`)
**qc-hr-vis-5d** (new import `vis5eOk`, `vis5eKeyOk`; `v5e(f) = vis5eOk(BASE, f) === true`):
- S1: `outside` also skips `v5e(f)`. This covers VIS-5e lane files and the VIS-5e older-oracle edits.
- S2: a file that is not NEW_SRC/TRE and is accepted by `v5e` is judged by VIS5E_ALLOW, not by the VIS-5d marker and range. This applies to law-ui (lane A) and the card files of lanes A/B/C.
- S3: the UNTOUCHED `changed:` list drops the files `v5e` accepts. The lane-D `payroll-actions.ts` matches `payroll[\w-]*.ts`.
- S4: "new client" skips files `v5e` accepts (the C0 component). The colour, emoji and satang rules still apply.
- I1: `moved` also skips `vis5eKeyOk` keys.
- I4: in a `v5e` file, a JSDoc continuation line (`^\s*\*`) counts as a comment, not as a Thai literal.
  - Why: the first run was 27/28, with I4 red `noThaiLiteral:date-fields-rules.ts:2`. `stripComments` works line by line, so it read the Thai lines 90–91 inside a `/** … */` block in C0's rules file as code. After the edit: 28/28.

**qc-hr-vis-5e-lib**: `VIS5E_ORACLE_EDITS` now includes `vis-5d`. X-N8's "not listed" example is h3.6, which is unaffected.

**qc-hr-vis-5e C0-S1**: the "outside" skip now also covers `laneOf(f) === "T"` under `vis5eOk`. Lane T arrives in the same branch as C0, so `C0_IN_BASE` is false here.
- Plain run before this edit: 30/31, C0-S1 `outside=seed-hr-walk | walk-hr-lib | walk-hr-matrix | walk-hr`.
- After: 31/31.

h4.4 / any V5D allowlist: h4.4 86/86 needed no edit. Nothing else carried a VIS-5d allowlist that VIS-5e files hit, apart from the suites listed above.

### Live controls (scratch edits, reverted with `git checkout`, tree clean after each)
| state | result |
|---|---|
| vis-5d N1: unmarked line in `hr/payroll-ui.tsx` (lane B) | 27/28 RED S1 `outside=…payroll-ui.tsx` |
| vis-5d N1b: unmarked line in `hr/law-ui.tsx` (lane A + VIS-5d WHOLE) | 27/28 RED S2 `hr/law-ui.tsx:1 unmarked` |
| vis-5d N2: `// HR VIS-5e ◂` line in `hr/payroll.ts` (no lane) | 26/28 RED S1 `outside=…payroll.ts` + S3 `changed: …payroll.ts` |
| vis-5d N3: th `hr.run2.title` re-valued (existing key) | 27/28 RED I1 `thOnly:hr.run2.title` |
| vis-5d P1 (positive): `// HR VIS-5e ◂` line in `hr/law-ui.tsx` | 28/28 GREEN |
| vis-5e N1: unmarked line in `scripts/walk-hr.mts` | 30/31 RED C0-S1 |
| vis-5e P1: `// HR VIS-5e ◂` line in `scripts/walk-hr.mts` | 31/31 GREEN |

## 3. Merge 2: tools
Conflict: `walk-hr.mts`, 3 hunks. The other 3 of the 6 hunks predicted in the tools notes were already resolved inside session/hr. Both sides were kept:
1. Header comments: VIS-5d + VIS-5e.
2. The VIS-5d `SEED_DIRTY` block, plus the VIS-5e `BUILD` stamp.
3. DISABLED-NO-REASON:
   - Kept: the VIS-5e classifier `if (v5) … untilFilled ? WARN : FAIL`.
   - The fallback `else` branch keeps VIS-5d's severity `!isRef && !st.coverage && st.disabledFail ? "FAIL" : "WARN"`; VIS-5e's version had plain WARN there.
   - VIS-5d's `v5dDisabled` fieldset scan (line 882) is unchanged.

`walk-hr-matrix.json` and `seed-hr-walk.mts` auto-merged.

**Marker additions** (comment-only, appended to an existing added line, so the hunk count is unchanged). Lane T now has every hunk with "HR VIS-5e … ◂": walk-hr 37/37, seed-hr-walk 16/16.
- walk-hr L18 header (` ◂`) · L27 fs import · L29 `execFileSync` import · L72 State type · L312 Result type · L428 selftest banner.
- seed-hr-walk L17 header · L559 leave-today reason.
- `vis5eOk(session/hr, f)` returns ACCEPT for all 17 changed non-ledger files: the 7 oracle edits, the 2 own oracles, the 4 T files, the 2 C0 src files and the 2 messages files.

Walker:
- `--selftest`: `SELFTEST_SUMMARY checks 30 · positive 15 · negative 15 · failed []`, exit 0.
- `--dry`: exit 0, **errors 0**, warnings none.
  - 97 states · 13 refusals · 305 state cells · **1,709 shots** (brief 570 · extra 1,049 · refusal 37 · coverage 53) · 81 mockup pairs.
  - The only TODO skip is `x6-todo-h4.3-ai`.
  - `14v-*`, `14x-bank-preset-open` and `15x-law-more-rows` now resolve. The tools-branch dry had 91 states / 1,473 shots / 1 warning / 3 skips.

## 4. Walk seed (lane DB · tenant cmwno5rkj0000iukz4lz1zns9 · day 2026-11-20)
- `--dry-run`: manifest null · foreignWalk `{users:[], law:0}`.
- up: 59 ✅ · complete true · exit 0.
- `--down`: residue `[]` · residueCount 0 · exit 0.
- No "base rows changed" was reported, so seed-hr-qc was not re-run.

## 5. Suites (forced, `iso.sh qc-hr.sh with-gate-lock.sh env QC_FORCE=1`)
| suite | plain | exit | simulated gate `QC_VIS5_BASE=HEAD QC_VIS5A_BASE=HEAD` |
|---|---|---|---|
| vis-5e | 31/31 (after 360a7422e; 30/31 C0-S1 before it) | 0 | 31/31 (0) · base=HEAD ticketBase=747095210 c0InBase=true |
| vis-5d | 28/28 | 0 | 28/28 (0) |
| vis-5c | 43/43 | 0 | 43/43 (0) |
| vis-5b | 34/34 | 0 | 34/34 (0) |
| vis-5a | 42/42 | 0 | 42/42 (0) |
| priv-2 | 47/47 | 0 | — |
| priv-3 | 27/28, S4 only | 1 | — |
| priv-3b | 20/20 | 0 | — |
| h4.3 | 45/45 | 0 | — |
| h4.4 | 86/86 | 0 | — |
| h1.1 | 81/81 | 0 | — |
| h1.2 | 73/73 | 0 | — |
| leave-3 | 53/53 | 0 | — |
| preprod-1 | 57/57 | 0 | — |
| hf-hr-privacy | 194/194 | 0 | — |
| fitness env / no env | 54/54 · 54/54 | 0 · 0 | — |
| fitness-hr env / no env | 9/9 · 9/9 | 0 · 0 | — |

- priv-3 S4 is the known lane static. `outside=` lists the ledger/wo-notes VIS-5e files and `qc-hr-vis-5e-lib.mts`. `bad=` lists the older oracles as "oracle-edit unmarked", because priv-3 knows only its own marker. This is the same class as on VIS-5d.
- The plain runs other than vis-5e were done on 8ee84dcd7. The later commit touches only `qc-hr-vis-5e.mts`, an own-oracle file that is marked in every hunk.
- Gate simulation is on HEAD 360a7422e. Not simulated: a real checkout of session/hr after the merge, and priv-2/h4.3/leave-3 with their own base envs.

Typecheck (MemAvailable ≥ 15 GB · heap 12288 · ISO_MEM=14000M): **exit 0 · 0 errors**. It covers walk-hr-lib and date-fields.
- The first attempt failed: exit 2, 1 error TS5097, in my own scratch file `scratchpad/v5e-int/judge.mts`, which tsconfig picks up.
- I removed my scratch .mts files and re-ran it once.

## 6. Open points for lanes A/B/C (VIS5E_ALLOW, `scripts/qc-hr-vis-5e-lib.mts`)
- **A** files:
  - `src/lib/modules/hr/{ui,hub-ui,overview-ui,InboxBatch,BulkLeaveApprovals,PinField,lifecycle-ui,labor-ui,law-ui}.tsx`
  - `src/app/app/sys/[id]/page.tsx`
  - `src/components/module-tabs.tsx`
  - every `src/app/app/sys/[id]/hr/**/page.tsx` except `settings/page.tsx` and `settings/law/page.tsx` (`hr/payroll/page.tsx` is in A)
  - blocks `hr.nav/hub/inbox/legacy/life/labor`
- **B** files:
  - `src/lib/modules/hr/{payroll-ui,payroll-run-ui,RunRowActions,PayAdjustForm,PayAdjustRowActions,ClaimGiveBack,stock-charge-ui,work-entries-ui,attendance-pay-ui,bank-files/ui,filings/ui,payroll-opening-ui,reports-ui,payslip-ui}.tsx`
  - blocks `run2 payview payadj stock we attpay bank filing ytd report`
- **C** files:
  - `src/lib/modules/hr/{attendance-ui,correction-ui,roster-ui,ot-ui,self-ui,KioskClock,MobileClock,EmployeeProfileForm,people-ui,line-ui}.tsx`
  - `people-rules.ts`
  - `src/app/app/me/hr/**.tsx`
  - blocks `attendance correction roster ot self kiosk people`
- (D: `hr/actions.ts`, `hr/payroll-actions.ts`, `app/approvals/page.tsx` · block `leave`.)

What a builder must put in a hunk to be accepted:
- **Every** diff hunk (`git diff -U0`) in a lane file adds at least one line that contains both `HR VIS-5e` and `◂` on the **same line**. A removal-only hunk is refused.
- A line naming a lane must name its own lane (`HR VIS-5e · B` in a lane-A file = refused).
- No new src files; the lanes' `fresh` lists are empty.
- Messages: only NEW keys under the lane's own blocks. Re-valuing an existing key, or any key outside those blocks, is refused and needs an ORACLE-EDIT.
- Inventory: added or changed rows have `wo: "VIS-5e"`, and no base row may disappear.

Known reds and points to rule:
- priv-3 S4 on lanes (as above).
- vis-5a S4: lane D's `actions.ts` sha and the pinned privacy bodies are not on VIS5E_ALLOW by design (oracle notes §6.6). Lane D will turn it red and needs a ruling.
- preprod-1 PP1-ST2: add `vis5eOk` when a lane touches its frozen list.
- VIS5E_ALLOW is file-level, so VIS-5d settings-card ranges are not enforced for VIS-5e hunks. vis-5d S2 now hands lane files to VIS5E_ALLOW.
  - **`line-ui.tsx:186` (native time input) lies inside VIS-5d's `LineSettingsCard` (103–219).** Lane C's D11 swap there touches a VIS-5d card.
  - The other census inputs in card files are outside the card functions: lifecycle-ui 391, payroll-run-ui 168, bank-files/ui 167.
  - Rule whether lane C may swap it. If it may not, add a card-range guard to vis-5d S2 for VIS-5e hunks.
- vis-5d K1 pin is not folded into `ticketBase("5d")` (optional).
- Not run: a live walk (no server), qc-nav-functions, the unforced runs.
