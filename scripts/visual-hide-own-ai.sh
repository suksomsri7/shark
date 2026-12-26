#!/usr/bin/env bash
# ภาพ + DOM ของใบงาน H2 ทั้งสองค่าของสวิตช์ — เซิร์ฟเวอร์ถูกเปิด/ปิดในสคริปต์นี้ (อยู่ใน cgroup เดียวกับตัวถ่าย)
#   build : ISO_MEM=16000M bash scripts/iso.sh bash scripts/visual-hide-own-ai.sh build
#   ถ่าย  : ISO_MEM=9000M bash scripts/iso.sh bash scripts/with-gate-lock.sh bash scripts/visual-hide-own-ai.sh shoot [off|on|both] [ชื่อหน้า…]
set -uo pipefail
cd "$(dirname "$0")/.."
export ACC_V2_PORT="${ACC_V2_PORT:-3291}" QC_BASE="http://127.0.0.1:${ACC_V2_PORT:-3291}"
unset LEKHA_OWN_AI
trap 'bash scripts/acc-v2-serve.sh stop || true' EXIT
if [ "${1:-}" = build ]; then
  NODE_OPTIONS=--max-old-space-size=12288 ACC_V2_BUILD_FLAGS=--webpack bash scripts/acc-v2-serve.sh build; exit $?
fi
shift; which="${1:-both}"; shift || true
rc=0
for m in off on; do
  [ "$which" = both ] || [ "$which" = "$m" ] || continue
  bash scripts/acc-v2-serve.sh stop
  if [ "$m" = on ]; then env LEKHA_OWN_AI=1 SHARK_AI_MOCK=1 bash scripts/acc-v2-serve.sh start; else bash scripts/acc-v2-serve.sh start; fi || exit 1
  pnpm exec tsx scripts/visual-hide-own-ai.mts "$m" "$@" || rc=1
done
exit $rc
