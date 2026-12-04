# MAIN-MERGE — merge `origin/main` into `session/hr` (controller, 4 Dec 2026)

Runbook = `ledger/wo-notes/hr-MAIN-MERGE-rehearsal.md` §6 (rehearsed 19 Nov on session/hr 747095210; since then VIS-5c/5d/5e and TENANT-V2 landed). This file wins where they differ.
Tree `/root/projects/shark-hr-l4` (own node_modules) · branch `wip/hr-main-merge` cut from local `session/hr` (backup tag `backup-1204/session-hr-pre-main`) · `origin/main` = 58c828d82 (re-check with `git fetch origin main` before merging; if it moved, stop and report what moved). No push, no production, no `.env*`, kill by PID only.

## Rulings (answers to rehearsal §7)
- **Q1:** the guard port is accepted: the ten `actions.ts` guards and the five `typeof` lines of the hotfix are carried into V2 (`hr-MAIN-MERGE-hf-resolution.patch`). "V2 always" does not apply to `actions.ts`.
- **Q2:** `requestLeaveAction` refuses a foreign form system on the self path too.
- **Refusal shapes changed since the rehearsal:** `requestLeaveAction` and `cancelLeaveAction` now return `{ ok:false, code, reason }` (VIS-5e fix rounds). The ported guard in `requestLeaveAction` returns the result the action gives TODAY for a system id that is unknown to the caller's shop (find it by reading and by a live call; if today's answer is a throw, use the no-permission result — and say so), never a bare `return;`. `cancelLeaveAction` already has its TENANT-V2 guard — the hotfix's must not be added twice.
- **Q3:** done as ticket TENANT-V2 (already on session/hr). Its oracle check M1 must go green with this merge: `qc-hr-tenant-v2` 24/24.
- **Q4/Q6/Q7:** DB questions are answered by the rehearsals R2–R4 below, not by reasoning.
- **Q5, Q8:** not part of this merge (owner list / later cleanup).
- A home-page hotfix (`hotfix/app-home-calendar` 1269774f4: `src/app/app/page.tsx`, `src/app/app/calendar/page.tsx`) is NOT on main yet; do not merge it here.

## Step A — merge builder (no DB)
Runbook §6 steps 3–8: merge `--no-ff --no-commit`; resolve the six known conflict files as rehearsed (re-derive each resolution against today's files — do not blindly check out be5c14518's versions if session/hr changed the file since 747095210; list per file what you did); adapt and apply the two patches (`hf-resolution`, `item4-migrations`) — where a hunk no longer applies, port it by hand with the same marker and report the hunk; every ported line marked `// HR HF-TENANT ▸ merge port … ◂`. Then `prisma validate`, `prisma generate`, fitness + fitness-hr both modes, typecheck 0. Commit `--no-verify`. Report: conflict table, patch-hunk table (applied / hand-ported / dropped + why), every file where the merged result is not simply one side, the list of exported HR actions with guard / typeof parity against main (scripted), and anything that needs a ruling. Do NOT edit `scripts/qc-*`.

## Step B — oracle writer
priv-3 S6 pin + `newMigs()` exclusion (rehearsal §5); the file/hunk judges accept the "main-merge port" set (marked lines only, same style as the TENANT-V2 set) and main's own files; M1 green; a static T7-style check on the merged `actions.ts` (guard is the first await after the session in all 22 hotfix actions) and a live two-shop check of the ten ported guards (refusal bytes SA = U = SN, nothing written), red-first where possible.

## Step C — DB rehearsals and regression
R2 `hf_tenant`, R3 empty branch, R4 one lane DB (rehearsal §6.9–10) → full regression on the lane → reviewer + hunter on the guard port → merge into session/hr → gate pm-full on QC4.
