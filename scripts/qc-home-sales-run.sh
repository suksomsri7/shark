#!/usr/bin/env bash
# qc-home-sales-run.sh — HOME-SALES: dev server on :3274 -> suites -> stop the server by PID (7 Dec 2026)
# Must run INSIDE one iso unit, through qc-hf.sh (the server dies with the unit):
#   ISO_MEM=10G bash scripts/iso.sh bash scripts/qc-hf.sh bash scripts/with-gate-lock.sh env QC_FORCE=1 bash scripts/qc-home-sales-run.sh [OUT_DIR] [suite ...]
# OUT_DIR   = where the logs go (default: a new mktemp -d directory; printed on the first line)
# suite ... = script names without .mts (default: qc-home-sales qc-home-no-calendar)
# No secret in this file: SESSION_SECRET is random per run. Exit code = last failing suite's (0 = all green).
set -uo pipefail
cd "$(dirname "$0")/.."
[ -n "${HF_QC_HOST_MARK:-}" ] || [ -n "${HR_QC_HOST_MARK:-}" ] || { echo "🔴 run through scripts/qc-hf.sh or scripts/qc-hr.sh" >&2; exit 2; } # ORACLE-EDIT (HR HOME-V2 item 2 · controller) 8 Dec: + HR lane wrapper ◂
PORT="${HOME_PORT:-3274}" # ORACLE-EDIT (HR HOME-V2 item 2) 8 Dec: lane port override (HR lane = 3271) · default unchanged ◂
if ss -ltn | grep -qE ":${PORT}\b"; then echo "🔴 port ${PORT} already open — stop" >&2; exit 3; fi
OUT="${1:-}"; [ $# -gt 0 ] && shift
[ -n "$OUT" ] || OUT="$(mktemp -d /tmp/qc-home-sales.XXXXXX)"
mkdir -p "$OUT"
echo "logs: $OUT"
[ $# -gt 0 ] || set -- qc-home-sales qc-home-no-calendar
export SESSION_SECRET="$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')"
pnpm exec next dev -p "$PORT" >"$OUT/server.log" 2>&1 &
SP=$!
echo "server pid $SP"
UP=0
for _ in $(seq 1 90); do
  curl -s -o /dev/null --max-time 5 "http://127.0.0.1:${PORT}/login" && { UP=1; break; }
  kill -0 "$SP" 2>/dev/null || break
  sleep 2
done
RC=0
: >"$OUT/exit.txt"
if [ "$UP" = 1 ]; then
  for s in "$@"; do
    echo "===== $s"
    HOME_BASE="http://127.0.0.1:${PORT}" pnpm exec tsx "scripts/$s.mts" >"$OUT/$s.log" 2>&1; r=$?
    echo "exit $r"; echo "$s $r" >>"$OUT/exit.txt"
    grep -E "^(✅|❌|ℹ️|JSON_SUMMARY)" "$OUT/$s.log"
    [ $r -ne 0 ] && RC=$r
  done
else
  echo "server did not come up"; tail -30 "$OUT/server.log"; RC=90
fi
# stop: the server process and its own children only (by PID)
KIDS="$(pgrep -P "$SP" | tr '\n' ' ')"
for k in $KIDS; do GK="$(pgrep -P "$k" | tr '\n' ' ')"; [ -n "$GK" ] && kill $GK 2>/dev/null; done
[ -n "$KIDS" ] && kill $KIDS 2>/dev/null
kill "$SP" 2>/dev/null; wait "$SP" 2>/dev/null
sleep 2
if ss -ltn | grep -qE ":${PORT}\b"; then echo "PORT ${PORT} STILL OPEN"; RC=91; else echo "port ${PORT} closed"; fi
exit $RC
