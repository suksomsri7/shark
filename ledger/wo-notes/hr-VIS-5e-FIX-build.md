# HR VIS-5e — fix round, step 2 (builder) · 2 Dec 2026

Tree `/root/projects/shark-hr` · branch `wip/hr-vis-5e-merge` · start dd1e74526 · lane DB ep-nameless-sea · port 3271. Scratch (untracked): `scratchpad/v5e-fb/`.
No oracle, `scripts/`, `prisma/` or `.env*` edit · no push.

| sha | what |
|---|---|
| b8095087b | all rows |
| 401c1d53d | people header keeps its one-line summary at 1024 en · ended chip spacing at 390 · comment placement (vis-5b S10) |

## State (keep current — another agent can continue here)
- [x] source · qc-hr-vis-5e 123/123 (forced ×2, unforced) · older suites · fitness ×4 · typecheck rc 0 · build `FJcbMJ1E-dxgWXfofD702` = 401c1d53d, served on :3271 (`scratchpad/v5e-fb/serve.sh` restarts it)
- [ ] full walk running since 15:56Z: unit `v5efb-walk` → `/root/qc/hr-vis5e-fix/`, log `scratchpad/v5e-fb/log/walk.txt` (last line WALK-DONE)
- [ ] then presses on the same build: `scratchpad/v5e-fb/pressF.sh <tag> 1234567 50` (a first full pass ran green on build `Y12YUAjZHN3WeA45Dk-0V` = b8095087b, pictures `/root/qc/hr-vis5e-fix-preview/press/`)
- [ ] then `seed-hr-walk --down` → `seed-hr-qc` → `--down` (residue 0) → stop the server
- Seeding on a new day: the base seed must be renewed first (`seed-hr-walk --down`, `seed-hr-qc`, `seed-hr-walk`); with the November base the walk seed fails at the October pay run.
