# OQ285 — แพตช์ React ใน next@16.2.11 (จอค้างข้อมูลเก่าหลัง `router.refresh()`) · 22 ธ.ค. 2569

กิ่ง `wip/trips-next-ping-patch` แตกจาก `wip/trips-s1.1b` @17b0a094d · **ยังไม่รวมเข้า session/trips และยังไม่ push** (รอผู้คุม/เจ้าของ)

## สรุป
ตรวจอิสระแล้ว **ยืนยันสาเหตุ** ตามที่ผู้สร้างเลน 3 วินิจฉัย: `pingSuspendedRoot` ของ react-dom ที่ Next ฝังมา (`19.3.0-canary-3f0b9e61-20260317`) ทิ้งสัญญาณปลุกที่มาถึงแบบทันทีระหว่าง render
เป็นบั๊กของ React เอง (ไฟล์ติดตั้งตรงกับแพ็กเกจบน npm ทุกไบต์) — upstream แก้ใน facebook/react PR 36134 (รวม 24 มี.ค. 2026 · issue 35821) หลังรุ่นที่ Next 16.2.x ฝังมา 7 วัน

## กลไก
1. `router.refresh()` → `startTransition` → state ของ router เป็น promise → หน้าใหม่อ่านข้อมูล RSC ที่ทยอยมาถึงด้วย `use` / lazy ⇒ render หยุดรอเป็นช่วง ๆ (exit status 4 = RootSuspendedWithDelay) แล้วฝาก ping ไว้กับ chunk ที่รอ
2. ปกติ chunk มาถึง → ping ถูกเรียกนอก render → จดใน `root.pingedLanes` → นัด render ใหม่
3. จังหวะแข่ง: chunk มาถึงแล้วแต่ยังไม่ถูกแกะ (สถานะ `resolved_model`) ตอน `attachPingListener` เรียก `.then` ⇒ chunk แกะตัวเองแล้วเรียก ping **ทันที ขณะ React ยัง render อยู่**
4. ในสถานะ 4 โค้ดเดิมเป็น `ไม่ได้ render ? prepareFreshStack : ไม่ทำอะไร` — ไม่จดใน `workInProgressRootPingedLanes` · จบ render `markRootSuspended` จึงล้าง `root.pingedLanes` ทิ้ง
5. ถ้าเป็น ping ตัวสุดท้าย จะไม่มีอะไรปลุกอีก: `pending = suspended = 49152 · pinged 0 · callback ไม่มี` จนมีอัปเดตอื่นบน root

## หลักฐาน (รันจริง · build production · พอร์ต 3243)
ตัววัด `/root/trips-runs/oq285/probe/` (`body.ts` + `hook.js` · ดักเฉพาะ `then` ของสิ่งที่ React รอ) · ผลดิบ `/root/trips-runs/oq285/<ชื่อรอบ>/`

| รอบ | build | แดง |
|---|---|---|
| smoke + before-1 + before-2 (มีตัวดัก) | ไม่แพตช์ | 5/103 |
| before-nohook (ไม่มีตัวดัก) | ไม่แพตช์ | 4/40 |
| after-1 + after-2 (มีตัวดัก) | แพตช์ | 0/90 |
| after-nohook | แพตช์ | 0/40 |
| after-c11 (C-11 ครึ่งแรก) | แพตช์ | 0/50 |
| control (build แพตช์ แต่คืนเงื่อนไขเดิมใน chunk เดียว) | เงื่อนไขเดิม | 7/60 |

- รอบแดงที่มีตัวดัก 12/12: ping ตัวสุดท้ายถูกเรียกทันทีใน `.then` บน chunk `resolved_model` โดยไม่มีเลนที่ถูกปลุกค้างอยู่ก่อน · รอบเขียวบนเงื่อนไขเดิมไม่มีลักษณะนี้เลย · หลังแพตช์เกิดลักษณะเดียวกัน 9 รอบ เขียวทั้ง 9
- พิสูจน์เหตุ: ตอนค้าง เรียก ping ตัวที่หายซ้ำหนึ่งครั้ง (ไม่คลิก ไม่ setState ไม่ยิงคำขอข้อมูล) ⇒ จอขึ้นข้อมูลใหม่ 9/9 ครั้ง ภายใน 22–98 มิลลิวินาที · คำขอเดียวที่ตามมาคือ favicon
- ตัดสมมติฐานอื่น: router cache / dedupe คำขอ (RSC ตอบ 200 มีกฎใหม่ และจอขึ้นได้โดยไม่ขอข้อมูลอีก) · effect ของหน้า (ส่ง ping อย่างเดียวก็หาย) · แท็บถูกหน่วง (rAF ราว 60 ครั้ง/วินาที ตัวจับเวลาตรง visible ระหว่างค้าง · แดงทั้งรอบ focus จำลองและรอบปิด)
- ข้อสังเกต: รอบที่ปิด focus จำลองและมีแท็บที่สองแดงบ่อยกว่ารอบปกติ — `hasFocus()` ยังเป็น true ทั้งคู่ จึง **ยังไม่ได้ทดสอบหน้าต่างที่ไม่มี focus จริง**

## ไฟล์ที่แพตช์
`patches/next@16.2.11.patch` + `patchedDependencies` ใน `pnpm-workspace.yaml` และ `pnpm-lock.yaml` แก้ 2 ไฟล์ใน `dist/compiled/react-dom/cjs/`: `react-dom-client.production.js` · `react-dom-client.development.js` (เงื่อนไขเดียว ตรงกับโค้ดใน 16.3.8 / 16.4.6 / 16.5.3)

ไม่ได้แก้ (มีเงื่อนไขเดิม แต่ build ของเราไม่ใช้)
- `react-dom-profiling.*` — ใช้เมื่อ `next build --profile`
- `react-dom-experimental/*` — ใช้เมื่อเปิด `taint` / `transitionIndicator` / `gestureTransition`
- `node_modules/react-dom` 19.2.4 → chunk `framework-*.js` ของ Pages Router · หน้า App Router ไม่โหลด

## ความเสี่ยงที่เหลือ
- วน render ไม่จบ: ping หนึ่งตัวถูกเรียกครั้งเดียวต่อสิ่งที่รอ และหลังแกะแล้ว chunk เป็น `fulfilled` จึงไม่รออีก ⇒ เพิ่ม render ได้หนึ่งรอบ · วนได้เฉพาะโค้ดที่สร้าง thenable ใหม่ที่ตอบทันทีทุกครั้งที่ render (promise ธรรมดาไม่ตอบทันที) — ข้อนี้มาจากการอ่านโค้ด ไม่ได้ทดสอบแยก
- ไฟล์ development แก้ตามแบบเดียวกัน แต่ไม่ได้วัดด้วย `next dev`
- ยังไม่ได้ลอง build บน Vercel (ลองแล้วเฉพาะ `pnpm install --frozen-lockfile` ในเครื่องและ LimitRACK)

## วิธีถอด
เมื่ออัป Next เป็นรุ่นที่ react-dom มีการแก้นี้แล้ว (16.3.8 ขึ้นไป · **16.2.12 ยังไม่มี**): ลบไฟล์ใน `patches/` + บรรทัดใน `pnpm-workspace.yaml` → `pnpm install` · แพตช์ผูกกับ 16.2.11 พอดี ถ้าเปลี่ยนรุ่นโดยไม่ลบ คาดว่า pnpm จะฟ้องแพตช์ที่ไม่ได้ใช้ (ไม่ได้ลอง)

## ถ้าระบบอื่น/main จะรับ
1. cherry-pick commit แพตช์ (3 ไฟล์) · ถ้า `pnpm-lock.yaml` ชน ให้รับของปลายทางแล้วรัน `pnpm install` ใหม่
2. ทุกทรีต้องรัน `pnpm install --frozen-lockfile` หลังรับ และปิดเซิร์ฟเวอร์ของทรีนั้นก่อน (โฟลเดอร์ next เปลี่ยน path)
3. ยืนยันจาก chunk ใน `.next/static/chunks` ไฟล์ที่มี `pingCache` และไม่ใช่ `framework-*`: ต้องเห็น `)&&0==(2&…)?…(e,0):…|=` ไม่ใช่ `?0==(2&…)&&…(e,0):`
4. รันชุดจอของระบบนั้นก่อนขึ้น prod

## ชุดกันถดถอยบน build ที่แพตช์

ผลดิบ `/root/trips-runs/oq285/reg/` · รันทีละชุด
- `qc-trips-l1.3b` 45/45 สองรอบ · `qc-trips-s1.1b` 36/36 สองรอบ
- `qc-trips-t1.5b` 25/25 · `qc-trips-a1.8b` 22/22 · `qc-trips-a1.2b` 70/72 (ข้าม G-1 G-2 เพราะรันด้วย `--no-regression`)
- `qc-trips-w1.5b` 68/71 แดง H-8 H-9 H-15 — **แดงเดิม**: รันบน build ไม่แพตช์ (`b37/next-r1`) แดงสามข้อเดียวกัน · H-15 หน้าสินค้า JS 150,338 → 150,591 ไบต์ เกินเพดาน 134,428 อยู่แล้วก่อนแพตช์ (หนี้ W15-V5-CHAIN)
- `qc-trips-a2.3b1` 19/20 แดง C-6 · `qc-trips-l1.4b2` 23/24 แดง N-1 — ข้อตรึงขอบเขตไฟล์จากฐาน (ไฟล์ที่ฟ้องเป็นงานใบอื่นที่รวมเข้ามา)
- fitness 73/73 · typecheck เต็ม rc=0
