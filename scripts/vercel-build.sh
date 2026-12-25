#!/usr/bin/env bash
# vercel-build.sh — คำสั่ง build บน Vercel (ตั้งใน vercel.json → buildCommand)
#
# 🔴 ทำไมต้องมี (เหตุการณ์จริง 1 ก.ย. 2026): commit ที่เพิ่มคอลัมน์ `ChatConversation.pinnedAt`
#    ถูก push → Vercel build+deploy READY → แต่ **ไม่มีใครรัน `prisma migrate deploy`** บน prod
#    ⇒ Prisma client รู้จักคอลัมน์ที่ DB ไม่มี ⇒ `findFirst` ที่ไม่ระบุ select พังทั้งตาราง
#    ⇒ แชทลูกค้าดับ ~2.5 ชม. โดยไม่มีอะไรฟ้อง (CI เขียวตลอด เพราะ CI migrate บน Neon branch ของตัวเอง)
#
#    รากคือ "deploy โค้ด" กับ "apply DB" เป็นคนละขั้นที่พึ่งความจำคน
#    ไฟล์นี้ทำให้เป็น **ขั้นเดียวกัน**: migrate ไม่ผ่าน = build ไม่ผ่าน = โค้ดใหม่ไม่ขึ้น prod
#
# กติกา
#  · รัน migrate เฉพาะ VERCEL_ENV=production — preview ไม่มี DATABASE_URL (env ผูก production เท่านั้น)
#  · migration ต้องเป็น additive (ADD COLUMN แบบ NULL ได้ / ตารางใหม่ / ADD VALUE) เพราะระหว่าง build
#    โค้ดเก่ายังเสิร์ฟอยู่บน DB ที่ migrate แล้ว — DROP/RENAME/NOT NULL ทำโค้ดเก่าพังในช่วงนั้น
#    (กติกาเดียวกับที่ ledger/PLAN-CHAT-V2.md WO-CV2 ใช้อยู่แล้ว)
#  · ห้ามกลืน error: set -euo pipefail — ล้มตรงไหน build ต้องแดงตรงนั้น
set -euo pipefail

if [ "${VERCEL_ENV:-}" = "production" ]; then
  echo "▶ [vercel-build] production → prisma migrate deploy ก่อน build"
  pnpm exec prisma migrate deploy
  echo "▶ [vercel-build] migrate ผ่าน → ตรวจซ้ำว่าไม่มี migration ค้าง"
  pnpm exec prisma migrate status
else
  echo "▶ [vercel-build] VERCEL_ENV=${VERCEL_ENV:-<ว่าง>} → ข้าม migrate (ไม่ใช่ production)"
fi

# 🔴 28 ก.ย. 2569: build ของ c236a490 ค้างที่ "Running TypeScript" เกิน 40 นาที (รอบก่อน ๆ ทั้ง build 5 นาที) —
#    with-gate-lock.sh ตั้ง heap 3584 MB ถ้าไม่มีใครตั้งมาก่อน · tsc ของ next build ตรวจ scripts/*.mts ด้วย (oracle ใหญ่ขึ้นมากใน C3)
#    ⇒ heap ตึงจน GC วน · เครื่องเราใช้ 5120 มาตลอด · เครื่อง build ของ Vercel มี RAM 8 GB ⇒ ตั้ง 6144 (ผู้เรียกตั้งเองได้)
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=6144}"
# 28 ก.ย. (รอบ 2): heap อย่างเดียวไม่พอ — tsc (~5.1 GB) + process ของ next build บนเครื่อง 8 GB ⇒ แยกขั้น type check ออกมาก่อน
echo "▶ [vercel-build] tsc --noEmit (ขั้นแยก ก่อน next build · ล้ม = build ล้ม)"
pnpm exec tsc --noEmit -p tsconfig.json
echo "▶ [vercel-build] tsc ผ่าน → next build (ข้ามตัวตรวจ TypeScript ซ้ำในตัว next build · NODE_OPTIONS=$NODE_OPTIONS)"
# 🔴 8 พ.ย. 2026: Turbopack compile เกิน 42 นาที (Vercel ตัดที่ 45) — กราฟ import ฝั่ง server เป็นวงใหญ่ (865 ไฟล์) + dynamic import 527 จุด
#    ⇒ async chunk แตกต่อ route · .next/server 1.2 GB / 32k ไฟล์ · webpack commit เดียวกัน: compile 6.1 นาที · 0.11 GB · RSS 7.8 GB
#    ⇒ ใช้ --webpack จนกว่าจะตัดวง import (ตั๋วแยก) · Vercel ต้องเป็น Enhanced (tsc ขั้นแยก RSS 9.7 GB > standard 8 GB)
# 🔴 24 ธ.ค. 2026: next build ถูกเครื่อง build (16 GB) ฆ่าเพราะ RAM เต็ม 2 รอบติด (commit 2b31aa929 · af80c03ed)
#    ค่า heap ที่ตั้งใน Vercel (~15 GB) ชิดเพดานเครื่อง ⇒ V8 ไม่เก็บกวาดก่อนเครื่องฆ่า process
#    build commit เดียวกันในเครื่องผ่านด้วย heap 12288 MB ใต้เพดานรวม 15 GB ⇒ จำกัด heap ของขั้น next build ไว้ที่ค่านี้
#    ปรับได้ด้วย SHARK_NEXT_BUILD_HEAP_MB · ถ้ายังไม่พอ ต้องลดกราฟ import (ตั๋วแยก) ไม่ใช่เพิ่ม heap
#    รอบ 3 (6af82ab7b) จำกัด heap แล้วยังถูกฆ่า ⇒ ต้นเหตุคือ cache ของ webpack ที่ Vercel คืนมาให้ (7.5 GB · pack เดี่ยว ~1 GB)
#    ถูกโหลดเข้าหน่วยความจำพร้อมกับการ compile ใหม่ · build ในเครื่องที่ผ่านไม่มี cache นี้
#    ⇒ ถ้า cache โตเกิน 2 GB ให้ทิ้งก่อน build (compile ใหม่ทั้งก้อน ~11 นาที · cache รอบถัดไปเริ่มเล็กใหม่)
WEBPACK_CACHE=".next/cache/webpack"
if [ -d "$WEBPACK_CACHE" ]; then
  CACHE_MB="$(du -sm "$WEBPACK_CACHE" 2>/dev/null | cut -f1)"
  if [ "${CACHE_MB:-0}" -gt "${SHARK_WEBPACK_CACHE_MAX_MB:-2048}" ]; then
    echo "▶ [vercel-build] cache ของ webpack ${CACHE_MB} MB เกินเพดาน → ทิ้งก่อน build"
    rm -rf "$WEBPACK_CACHE"
  else
    echo "▶ [vercel-build] cache ของ webpack ${CACHE_MB} MB → ใช้ต่อ"
  fi
fi
NEXT_HEAP_MB="${SHARK_NEXT_BUILD_HEAP_MB:-12288}"
echo "▶ [vercel-build] next build ใช้ heap ${NEXT_HEAP_MB} MB"
NODE_OPTIONS="--max-old-space-size=${NEXT_HEAP_MB}" SHARK_TSC_PREBUILD_OK=1 pnpm build --webpack
