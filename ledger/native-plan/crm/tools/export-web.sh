#!/usr/bin/env bash
# ส่งออกแอปเป็นเว็บเพื่อถ่ายภาพ — รันบน studio เท่านั้น (react-native-web ไม่อยู่ใน package.json ⇒ โหมด expo-export ปกติล้ม)
#   bash scripts/studio-run.sh --no-fallback --pull apps/mobile/dist exec -- bash ledger/native-plan/crm/tools/export-web.sh
# ทำในสำเนา .r3web ของทรีบน studio · ไม่แตะ apps/mobile และชุดไลบรารีของมัน
set -euo pipefail
case "$PWD" in /root/native-runs/trees/*) ;; *) echo "ต้องรันบน studio" >&2; exit 2 ;; esac
[ -d apps/mobile/node_modules ] || { echo "ยังไม่มีไลบรารีแอปในทรีนี้ (รัน expo-export หรือ typecheck-app ก่อน)" >&2; exit 2; }
rm -rf ./.r3web
mkdir -p .r3web
cp -al apps/mobile .r3web/app
cd .r3web/app
cp package.json package.json.own && mv -f package.json.own package.json
cp package-lock.json lock.own && mv -f lock.own package-lock.json
npm install --no-save --legacy-peer-deps --no-audit --no-fund react-native-web@0.21.4 react-dom@19.2.3
npx expo export --platform web --dev --max-workers 8 --output-dir dist --clear
cd ../..
mkdir -p apps/mobile/dist
cp -a .r3web/app/dist/. apps/mobile/dist/
rm -rf ./.r3web
