#!/usr/bin/env bash
# เซิร์ฟเวอร์ทดสอบที่ใช้ที่เก็บไฟล์จำลอง (K1.3 b2) — `next start` จาก .next ของทรีนี้ · ใช้: bash scripts/qc-trips-serve-slip.sh 3244 (รันเบื้องหลัง · ปิดเซิร์ฟเวอร์เก่าของเลนก่อน)
set -euo pipefail
cd "$(dirname "$0")/.."
if [ "${1:-}" = inner ]; then
  set -a; . ./.env.qc-trips; set +a
  exec bash scripts/qc-trips.sh pnpm exec next start -H 127.0.0.1 -p "$2"
fi
[[ "${1:-}" =~ ^32[0-9]{2}$ ]] || { echo "พอร์ต 32xx" >&2; exit 2; }
NODE_OPTIONS="--max-old-space-size=3000 --require $PWD/scripts/qc-fake-bunny.cjs" ISO_MEM=4000M exec bash scripts/iso.sh bash scripts/qc-trips-serve-slip.sh inner "$1"
