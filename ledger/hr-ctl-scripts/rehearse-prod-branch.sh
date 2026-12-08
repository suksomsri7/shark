#!/usr/bin/env bash
# ซ้อม migration ของ session/hr บน "สำเนา prod" (Neon branch ชั่วคราวจากฐานหลัก) — เจ้าของอนุญาต 8 ธ.ค. 2026
#   สร้าง branch wo-hr-rehearse-1208 → ถามอ่านอย่างเดียว (ก่อน) → prisma migrate status/deploy → ถาม (หลัง) → ลบ branch ทิ้งเสมอ
#   ผลอยู่ที่ /tmp/hr-ctl/rehearse-1208.out (มีแต่จำนวน/ชื่อ ไม่มีข้อมูลบุคคล · ไม่มี connection string)
#   ไม่แตะฐานหลัก: neon-branch.mts ปฏิเสธ URI ที่ชี้ endpoint ของ default branch · สคริปต์นี้ตรวจซ้ำว่า host ไม่ใช่ ep-royal-night
# ใช้ (เจ้าของรันเอง): bash /root/projects/shark-hr-merge/ledger/hr-ctl-scripts/rehearse-prod-branch.sh
set -uo pipefail
N=wo-hr-rehearse-1208; ENVT=/root/projects/shark-in-th; T=/root/projects/shark-hr-c
O=/tmp/hr-ctl/rehearse-1208.out; F=/root/.hr-rehearse-1208.env; mkdir -p /tmp/hr-ctl; : > "$O"; umask 077
say() { echo "$*" | tee -a "$O"; }
cleanup() { (cd "$ENVT" && bash scripts/iso.sh pnpm exec tsx scripts/neon-branch.mts delete "$N") >> "$O" 2>&1; rm -f "$F" /root/projects/shark-hr-c/scratchpad/rehearse-q.mjs; say "branch deleted + env file removed: $(date -u +%H:%MZ)"; say REHEARSEDONE; }
trap cleanup EXIT
say "# rehearsal on a copy of production · chain = $(git -C "$T" rev-parse --short HEAD) ($(git -C "$T" branch --show-current)) · $(date -u +%FT%TZ)"
(cd "$ENVT" && bash scripts/iso.sh pnpm exec tsx scripts/neon-branch.mts create "$N") > "$F" 2>> "$O" || { say "create failed"; exit 1; }
D="$(grep -m1 '^DIRECT_URL=' "$F" | cut -d= -f2-)"; P="$(grep -m1 '^DATABASE_URL=' "$F" | cut -d= -f2-)"
[ -n "$D" ] && [ -n "$P" ] || { say "no URLs returned"; exit 1; }
case "$D$P" in *ep-royal-night*) say "🔴 URL points at production — stop"; exit 4 ;; esac
H="${D#*@}"; H="${H%%/*}"; say "branch host: ${H%%.*}"
cp "$T/ledger/hr-ctl-scripts/rehearse-q.mjs.txt" /root/projects/shark-hr-c/scratchpad/rehearse-q.mjs 2>/dev/null || cp /root/projects/shark-hr-merge/ledger/hr-ctl-scripts/rehearse-q.mjs.txt /root/projects/shark-hr-c/scratchpad/rehearse-q.mjs
cd "$T" || exit 9
R="bash scripts/iso.sh env DATABASE_URL=$P DIRECT_URL=$D"
say "===== BEFORE"; $R node /root/projects/shark-hr-c/scratchpad/rehearse-q.mjs >> "$O" 2>&1
say "===== migrate status (before)"; $R pnpm exec prisma migrate status 2>&1 | grep -v -iE '://' | tail -45 >> "$O"
say "===== migrate deploy"; $R pnpm exec prisma migrate deploy 2>&1 | grep -v -iE '://' | tail -80 >> "$O"; say "deploy exit=${PIPESTATUS[0]}"
say "===== migrate status (after)"; $R pnpm exec prisma migrate status 2>&1 | grep -v -iE '://' | tail -8 >> "$O"
say "===== AFTER"; $R node /root/projects/shark-hr-c/scratchpad/rehearse-q.mjs >> "$O" 2>&1
