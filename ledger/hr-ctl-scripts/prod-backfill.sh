#!/usr/bin/env bash
# prod-backfill.sh <units|pin> [script args…] — รันสคริปต์ backfill ของ HR กับฐาน production ตาม runbook (HR_BACKFILL_PROD=1 + ไฟล์ env ชั่วคราว)
# เจ้าของอนุญาต 9 ธ.ค. 2026 · ไม่พิมพ์ค่าลับ · ไฟล์ env ชั่วคราว (0600) ถูกลบเสมอ · ไม่ใส่ --apply = dry-run
set -uo pipefail
W="$1"; shift
case "$W" in units) S=scripts/hr-backfill-units.mts ;; pin) S=scripts/hr-backfill-pin-hash.mts ;; *) echo "units|pin"; exit 1 ;; esac
SRC=/root/projects/shark-in-th/.env; VE=/root/projects/shark-crm/.env; T=/root/projects/shark-hr
F=/root/.hr-backfill-prod.env; umask 077; : > "$F"; trap 'rm -f "$F"' EXIT
grep -m1 '^DATABASE_URL=' "$SRC" >> "$F"; grep -m1 '^DIRECT_URL=' "$SRC" >> "$F" || true
grep -q 'ep-royal-night' "$F" || { echo "🔴 env file is not production — stop"; exit 4; }
if [ "$W" = pin ]; then
  g() { grep -m1 "^$1=" "$VE" | cut -d= -f2- | sed -e 's/^"//' -e 's/"$//'; }
  TK=$(g SHARK_VERCEL_TOKEN); P=$(g SHARK_VERCEL_PROJECT); TEAM=$(g SHARK_VERCEL_TEAM || true); TQ=""; [ -n "${TEAM:-}" ] && TQ="teamId=$TEAM"
  ID=$(curl -sS -H "Authorization: Bearer $TK" "https://api.vercel.com/v9/projects/$P/env?$TQ" | python3 -c 'import sys,json; print(next((x["id"] for x in json.load(sys.stdin).get("envs",[]) if x.get("key")=="HR_PIN_PEPPER" and "production" in (x.get("target") or [])),""))')
  [ -n "$ID" ] || { echo "🔴 HR_PIN_PEPPER not found on Vercel production"; exit 5; }
  curl -sS -H "Authorization: Bearer $TK" "https://api.vercel.com/v1/projects/$P/env/$ID?$TQ" | python3 -c '
import sys,json; d=json.load(sys.stdin); v=d.get("value","")
if d.get("decrypted") is False or len(v)<32 or not all(c.isalnum() or c in "+/=" for c in v): sys.stderr.write("pepper not usable (decrypted=%s len=%d)\n"%(d.get("decrypted"),len(v))); sys.exit(6)
sys.stderr.write("pepper fetched: len=%d\n"%len(v)); print("HR_PIN_PEPPER=\"%s\""%v)' >> "$F" || { echo "🔴 could not fetch pepper"; exit 6; }
fi
echo "# $(date -u +%FT%TZ) $W $* · env keys: $(cut -d= -f1 "$F" | tr '\n' ' ')"
cd "$T" && bash scripts/iso.sh env -u DATABASE_URL -u DIRECT_URL -u HR_PIN_PEPPER HR_BACKFILL_PROD=1 HR_BACKFILL_ENV_FILE="$F" pnpm exec tsx "$S" "$@" 2>&1 | tee /tmp/hr-ctl/prod-1209/last-raw.log | grep -v -E '://|SECURITY WARNING|pg-connection-string|libpq|sslmode|trace-warnings|^$|To prepare'
RC=${PIPESTATUS[0]}; echo "rc=$RC"; grep -q "DB host = ep-royal-night" /tmp/hr-ctl/prod-1209/last-raw.log && echo "HOST=production" || echo "🔴 HOST is NOT production"
