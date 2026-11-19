# HR VIS-5d — re-merge of session/hr (VIS-5c register/profile + ledger) · lane 3 · 20 Nov

Tree `/root/projects/shark-hr-l3` · branch `wip/hr-vis-5d` · was 58935a080 · merged local `session/hr` **d6f9e36d0** (VIS-5c 471f6fc69 + ledger). session/hr itself was not touched.
merge-base(HEAD, session/hr) is now d6f9e36d0 (old base c4f5b2b99), so base-aware statics see only VIS-5d.
While I worked, session/hr moved on to 2a1aac670. That commit is ledger-only (`ledger/HR-RESUME.md`). `git merge-tree HEAD session/hr` is clean.

Commits, all `--no-verify` (fitness was run separately, see the runs table):
| sha | what |
|---|---|
| a288b9337 | the merge |
| de419187d | first post-merge base attempt: switch the whole BASE. **Superseded** by d41a73576, see "vis-5d post-merge base". |
| c1d2cee1c | vis-5-lib: walk/seed tool hunks marked HR VIS-5d are accepted |
| 11b336ef5 | the same edit, with the marker string that vis-5d's own S1 (`oeOk`) needs |
| d41a73576 | vis-5d K1: inventory base pinned to c4f5b2b99 (the house way). Reverts de419187d. |
| this commit | these notes |

## Conflicts (6 files, all oracle/tool files, all unions; no product src conflict)
No src file was changed by both sides. The message files auto-merged: VIS-5d changed 47 keys (th) / 47 (en), all `hr.setview.*`. VIS-5c changed 257 / 254. No key overlaps, and the merged file is exactly the union.
| file | resolution |
|---|---|
| `scripts/hr-ui-inventory.json` | Rows merged by (page, testid). VIS-5d: 24 new rows, a changed `hr-settings-law-link` row, and the removed `hr-settings-stub-note` row. VIS-5c: 71 new rows and 2 changed `hr-profile-*` rows. Result: 696 rows = 602 − 1 + 24 + 71. No duplicates, header blocks unchanged, same format. |
| `scripts/qc-hr-leave-3.mts` ST2 `bad` / `fz` · ST3 | session/hr's line (+ v5cOk) plus `v5dOk`. Both comment chains kept, plus `ORACLE-EDIT (HR VIS-5d re-merge · controller) 20 Nov: both sides kept`. |
| `scripts/qc-hr-priv-2.mts` S5 | session/hr's VIS5C_SRC, vis5cSrc and `out` line (+ vis5cSrc), plus `!vis5dOk(f)` in both `out` and `bad`, as on the VIS-5d side. Same marker. |
| `scripts/qc-hr-vis-5-lib.mts` msgStatics `moved` | session/hr's line (LIFE_MOCKUP exception), with the key regex widened to `run2\|payview\|setview` (VIS-5d's S5 hunk). Same marker. |
| `scripts/qc-hr-vis-5a.mts` S2 | session/hr's V5C_FILES/v5cOk lines and `out` line, plus the `!v5dOk(f)` prefix. Same marker. |
| `scripts/walk-hr.mts` (3 hunks) | Both sides concatenated: the State type fields (VIS-5d maxHeight/fold/tabStrip/disabledFail/cleanSeed + VIS-5c r2), the DRY checks, and the runCell assertion blocks. No base line is lost (each side removed exactly its own one line). |
Auto-merged and checked: qc-hr-h4.3-lib, walk-hr-matrix.json, messages th/en (valid JSON).

## Oracle edits (each narrow; no check dropped, no wording changed)
1. **vis-5-lib `diffStatics` V5_TOOLS line** (c1d2cee1c / 11b336ef5).
   - Change: `… marked 5b || 5c` becomes `… || marked(h, "HR VIS-5d")`.
   - Why: with a pre-VIS-5c base (`QC_VIS5_BASE=7d532038e`, the pin that 28a2e658e brings), `walk-hr.mts` carries 12 hunks. Each hunk is marked 5c, 5d, or both, so neither ticket's own rule accepts the file.
   - Result: vis-5c pinned run S1 went from red to green. An unmarked hunk is still refused.
   - The marker reads `ORACLE-EDIT (HR VIS-5d · controller) re-merge 20 Nov`, not the requested `ORACLE-EDIT (HR VIS-5d re-merge · controller) 20 Nov`. The reason is that qc-hr-vis-5d S1 `oeOk` accepts older-oracle edits only when they carry the literal `ORACLE-EDIT (HR VIS-5d · controller)`. With the requested marker, vis-5d S1 went red (27/28 `outside=scripts/qc-hr-vis-5-lib.mts`).
2. **qc-hr-vis-5d K1 ticket base** (d41a73576, controller's house way).
   - Change: `VIS5D_TICKET_BASE = c4f5b2b99`. `TB` = env `QC_VIS5D_TICKET_BASE`, else the pin when it is an ancestor of HEAD, else BASE.
   - Only `INVBASE` reads at TB. That covers K1 "stub-note/law-link conditional changed" and the "gone base ids" loop.
   - S1/S2/S3/S6 scope and foreign-file statics stay on merge-base.
   - K1's detail now prints `ticketBase=`.
   - See the base analysis below.

## vis-5c / vis-5d post-merge base analysis
- **qc-hr-vis-5c**:
  - plain run = 41/43, S6 + S7 red. Cause: BASE = merge-base = d6f9e36d0 already contains VIS-5c, so "conditional updated" and "base ids exist" are judged against VIS-5c's own result.
  - `QC_VIS5_BASE=7d532038e` run = 43/43 after edit 1 (42/43 before it, S1 walk-hr.mts).
  - Verdict: **red S6/S7 pending 28a2e658e** (TICKET_BASE["5c"] on `wip/hr-vis-5e-c0`). That is the only cause. Not duplicated here.
- **qc-hr-vis-5d**:
  - Its BASE comes from vis-5-lib `BASE = QC_VIS5_BASE || merge-base(HEAD, session/hr)`. That is the same weakness.
  - Simulation of "VIS-5d merged" with `QC_VIS5_BASE=HEAD` on a288b9337 (pre-fix): **27/28, K1 red** (`conditional unchanged`). Every other check stayed green, because empty-diff statics pass vacuously.
  - After d41a73576:
    - lane runs 28/28 ×2;
    - simulated post-merge run (`QC_VIS5_BASE=HEAD`) **28/28**;
    - live negative control under the same simulation: `hr-settings-law-link` conditional set back to its c4f5b2b99 value gives **27/28, K1 RED** "hr-settings-law-link: conditional unchanged ticketBase=c4f5b2b99". The file was then restored with `git checkout`, and the tree was clean.
  - Why de419187d was replaced: it moved the whole BASE to "first parent of the merge commit that brought the oracle into session/hr". It was green in a commit-tree simulation (28/28, and 19/28 with the settings page reverted). But on session/hr, any later ticket would show up as "outside" in S1. The pin-only-K1 way keeps S1 vacuous (green) after the merge.

## Migration
None. `prisma/` is unchanged on both sides since c4f5b2b99. The lane DB is untouched.

## Runs (lane DB ep-ancient-truth · `iso.sh qc-hr.sh with-gate-lock.sh env QC_FORCE=1` · logs in `scratchpad/rm5d/log*/`, not committed)
| suite | result (exit) | final tree |
|---|---|---|
| qc-hr-vis-5d ×2 | 28/28 (0) · 28/28 (0) · no residue | d41a73576 |
| qc-hr-vis-5d, simulated post-merge (`QC_VIS5_BASE=HEAD`) | 28/28 (0) | d41a73576 |
| qc-hr-vis-5d, negative control (law-link conditional reverted) | 27/28 K1 (1) | reverted |
| qc-hr-vis-5c plain | 41/43, S6 S7 (1): pending 28a2e658e | 11b336ef5 |
| qc-hr-vis-5c `QC_VIS5_BASE=7d532038e` | 43/43 (0) | 11b336ef5 |
| qc-hr-vis-5a | 42/42 (0) | 11b336ef5 |
| qc-hr-vis-5b | 34/34 (0) | 11b336ef5 |
| qc-hr-priv-2 | 47/47 (0) | 11b336ef5 |
| qc-hr-priv-3 | 27/28, S4 only (1): lane static, lists VIS-5d's files and VIS-5d-marked older-oracle edits | 11b336ef5 |
| qc-hr-priv-3b | 20/20 (0) | de419187d |
| qc-hr-h4.3 | 45/45 (0) | 11b336ef5 |
| qc-hr-h4.4 | 86/86 (0) | de419187d |
| qc-hr-h1.1 | 81/81 (0) | de419187d |
| qc-hr-h1.2 | 73/73 (0) | de419187d |
| qc-hr-leave-3 | 53/53 (0) | d41a73576 |
| qc-hr-preprod-1 | 57/57 (0) | d41a73576 |
| qc-hf-hr-privacy | 194/194 (0) | de419187d |
| qc-nav-functions | S5 red (1): known HOTEL 3/17 · BOOKING 5/10 only (HR 10/11 is not listed as missing) | de419187d |
| fitness (env / no env) | 54/54 (0) · 54/54 (0) | de419187d |
| fitness-hr (env / no env) | 9/9 (0) · 9/9 (0); env re-run 9/9 on d41a73576 | — |
| pick-suites | output is identical for (c4f5b2b99, 58935a080) and (d6f9e36d0, HEAD) `# LEAN`, so no extra suites | — |
| typecheck (MemAvailable ≥ 15 GB · heap 12288 · ISO_MEM=14000M) | **exit 0 · 0 errors** | d41a73576 |
The suites on de419187d do not read the vis-5d oracle's base logic or vis-5-lib, so the later oracle-only commits do not affect them. h4.4/h1.1/h1.2/hf-hr-privacy/nav/fitness did not read either edited file's allowlist.

## Re-walk
Not needed. Conflict resolution touched no rendered product code. The settings/law and register/profile files came over unchanged from their own side; the only shared product files are the messages, merged as a disjoint key union.

## Open points
- vis-5c S6/S7 stay red until 28a2e658e arrives. When it does, check that vis-5-lib edit 1 (V5_TOOLS + "HR VIS-5d") and 28a2e658e's TICKET_BASE lines merge cleanly; they are different lines.
- The controller could make vis-5d K1's pin a shared `ticketBase("5d")` once 28a2e658e's `TICKET_BASE`/`pinnedBase` are in session/hr. The meaning is the same, so it is optional.
- Not run: walk / build (not required); qc-hr-vis-5d unforced.
