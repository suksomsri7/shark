# TRIPS scope cleanup — ข้อตรวจขอบเขต → ข้อมูล (8 ธ.ค. 2569 · เลน l2 · wip/trips-scope-cleanup)

ที่มา: ledger/TRIPS-PROCESS-LEAN.md §2 (เจ้าของเห็นชอบ 7 ธ.ค.) — ข้อขอบเขต/งบบรรทัดไม่ใช่ด่านอีกต่อไป
กลไกเดียว: `scripts/trips-scope-info.mts` → `scopeInfo(id, body)` รันตัวข้อเดิมแล้วพิมพ์ `ℹ️ scope: [id] …` · ข้อนับผ่านเสมอ
หา: `grep -n "scopeInfo(" scripts/qc-trips-*.mts` · ในผลรัน `grep "ℹ️ scope:" <log>`
ชนิด: info = ทั้งข้อเป็นข้อมูล · present-state = เขียนใหม่ให้ตรวจสภาพโค้ดปัจจุบัน (ไม่มี git) · split = กฎจริงยังเป็นด่าน (ผูกรายชื่อไฟล์ของใบ) + ส่วนเทียบ diff เป็นข้อมูลใน st เดียวกัน
ตารางงบใน scripts/trips-lane-*.mts คงไว้ (ชุดอื่น import) แต่ไม่ตัดสินผ่าน/แดงอีก

## F1 — w1.5a · w1.5b · t1.9 · t1.9b (+ trips-w15-v8.mts)

### qc-trips-w1.5a
- PC-1 · info · merge-base มีจริง + ตารางตัวช่วยเลน W15 = SCOPE + w15ControlOk + fromMainMerge → ทั้งหมดเป็นเครื่องมือขอบเขต
- PC-5 · rewrite (synthetic) · ตัวควบคุม V8 รุ่น 2 อ่าน HTML ดิบรอบ 0 + sha ค่าตั้งต้น (เก่าเมื่อใบอื่นเพิ่มข้อความ) → ทดสอบ normV8 บน 3 หน้าสังเคราะห์ (v8SyntheticPage): สลับแถว/ตัดก้อน ⇒ เท่า · ลบ/แก้/ตัดแถว provider ⇒ ต่าง
- PC-6 · rewrite (synthetic) · ตัวควบคุม "วันนี้" รุ่น 3+4 อ่าน app.html ดิบ + ค่าตั้งต้น → v8TodayControls บนหน้า /app สังเคราะห์ (t0 2026-12-02 · +30/+60 ข้ามเดือน/ปี) · คงตัวควบคุมรูปแบบป้ายวัน
- S-1 · info · ขอบเขต/งบบรรทัดเทียบ merge-base (ตอนนี้แดงได้เพราะ ok(BASE) และตัวควบคุมของตัวตัดสินขอบเขต)
- S-2 · info · ไฟล์ต้องห้ามเทียบ merge-base + layout.tsx ฟอนต์/metadata/viewport เท่า BASE (diff-relative ทั้งคู่ · แดงบนเลนเมื่อใบอื่นแตะ)
- header · บรรทัดคำสั่งบันทึกค่าตั้งต้น V8 ใหม่ (--base … --record-v8) · H-9 ไม่แตะ

### qc-trips-w1.5b
- PC-1 · info · A_ACCEPTED บรรพบุรุษ + ตาราง W15B_FILES + w15ControlOk + fromW15Lane
- PC-3 · rewrite (synthetic) · v8TodayControls บน /app สังเคราะห์ + หน้าไม่มีวันนี้ 3 หน้า (buildId อื่น ⇒ เท่า · แก้เนื้อหา ⇒ ต่าง) แทนการเทียบ sha ค่าตั้งต้นของหน้าดิบ
- S-1 · split · ขอบเขต/งบ → info · คงด่านสภาพปัจจุบัน "มี BookLive.tsx หรือ live/route.ts" (built)
- S-2 · info · ไฟล์ห้ามแตะเทียบฐานของ b
- S-3 · split · next/link·router.push/replace · loading/error · route อื่น = กฎคงที่ (คงเป็นด่าน) · "fetch/new Date/Date.now ใหม่เทียบฐาน b" → info
- S-5 · split · "BookFull.tsx ไม่ถูกแตะเทียบฐาน" → info · คงด่าน: BookFull.tsx มีอยู่ + ลำดับคอมโพเนนต์ใน BookProduct.tsx
- header · บรรทัดคำสั่งบันทึกค่าตั้งต้น V8 ใหม่ · H-9 ไม่แตะ

### qc-trips-t1.9
- S-1 · info · ไฟล์ ⊆ ตาราง + งบ + ป้ายบล็อกฟิกซ์เจอร์ในบรรทัดที่เพิ่ม (diff) + ตัวควบคุมตัวช่วยเลน
- S-2 · info · ตารางตัวช่วยเลน trips-lane-t19 = A_FILES (ตารางขอบเขตล้วน)
- S-3 · info · ไม่มี migration/ไม่แตะ prisma core … เทียบ merge-base
- S-4 · info · บริการ trips เดิม/layout ไม่ถูกแตะเทียบ merge-base + t16bControlOk

### qc-trips-t1.9b
- S-1 · info · ขอบเขต/งบ/ไฟล์ข้อสอบถูกแตะโดย commit อื่น/เพดานบรรทัดตั้งแต่ ad4464abd (ทั้งหมดอิง git)
- S-2 · present-state + info · ด่านใหม่: ProductsScreen.tsx มีปุ่ม trips-product-setup อยู่ในกล่องว่าง (list.items.length === 0 ? … ) : () และมี prop canSetup · "เพิ่มอย่างเดียว ≤ 6 บรรทัดเทียบ merge-base" → info
- S-3 · info · ตาราง T19B_FILES = B_FILES + t19ControlOk + t19bBudgetOk
- S-4 · info · ไฟล์ห้ามแตะเทียบ merge-base (+ ข้อยกเว้นงบ)
- IV-4 · info · แถวทะเบียน UI เดิมไม่ถูกแก้/ลบ + แถวใหม่เป็นของใบเท่านั้น เทียบ merge-base (ใบอื่นเพิ่มแถวได้ถูกต้อง)

### trips-w15-v8.mts
- เพิ่ม v8Esc + v8SyntheticPage (HTML สังเคราะห์สำหรับตัวควบคุมไม่ต้องมีเซิร์ฟเวอร์) · ไม่เปลี่ยนตัวตัดเดิม

### ไม่แตะ / ไม่แน่ใจ
- w1.5a S-5: มี git diff เทียบ merge-base แต่ใช้พิมพ์ ℹ️ อย่างเดียว (ไม่ตัดสินผ่าน/แดงอยู่แล้ว) — ไม่ได้ย้ายเข้า scopeInfo
- w1.5a PX-3: เทียบหัวตอบของ proxy ปัจจุบันกับ proxy ที่ merge-base (สำเนาไฟล์จาก git) — เป็นพฤติกรรมเทียบฐานที่ขยับตาม (บนฐานเทียบกับตัวเอง) ⇒ คงไว้
- t1.9 P-39: ตัวควบคุมบวกอ่านซอร์สจาก commit ตรึง adea05ee4 (git show) — กฎจริงตรวจไฟล์ปัจจุบัน ไม่ขึ้นกับ diff ⇒ คงไว้ (แดงได้เฉพาะ clone ตื้นที่ไม่มี commit นั้น)
- w1.5a/b H-9 (--base): คงเดิม
- ข้อสังเกตตัวตัด V8 รุ่น 2: <script nonce="…">self.__next_f… จะไม่ถูกจัดเรียงแถว เพราะ nonce ถูกแทนเป็น "<N>" ก่อน และ [^>]* หยุดที่ ">" — หน้าจริงไม่ใส่ nonce ในก้อน RSC จึงไม่กระทบ (หน้าสังเคราะห์ทำแบบเดียวกัน)

## F2 — t1.6 · t1.6b · t1.8 · a1.5a1 · a1.5a2

### qc-trips-t1.6
- PC-8 · info · ตัวควบคุมของตัวช่วยขอบเขต (BASE 5953d5061 มีจริง + fromMainMerge บวก/ลบ) — ใช้แค่ตัดสินขอบเขต
- S-1 · split · คงด่าน: ไฟล์ cancel-departure*.ts + DepartureCancel*.tsx มีอยู่ · facade ส่งออกครบ · โฟลเดอร์ `*_trips_t16a_departure_cancel/migration.sql` มีอยู่ (สภาพปัจจุบัน) — ข้อมูล: "migration ใหม่เทียบ BASE = 1 พอดี" (แดงบนฐานเพราะ agency_a15)
- S-3 · info · ไฟล์ต้องห้าม/งบบรรทัดเทียบ BASE + ตัวช่วยเลนทุกตัว + จำนวน migration ใหม่ ≤ 1
- MV-1 · info · ขอบเขต a2 (t16a2ScopeProblems · merge-base · prisma ไม่เปลี่ยนเทียบ merge-base · ตัวควบคุมตัวช่วยเลน a2)

### qc-trips-t1.6b
- PC-5 · info · ตัวควบคุมตัวช่วยเลน t16b/t16a2 + ตาราง T16B_FILES + snapshot.ts ไม่ต่างจากฐาน b1
- S-1 · info · ขอบเขต b1 (t16bScopeProblems) + ไม่มีไฟล์ใหม่ใน src ในช่วง b1
- S-2 · split · คงด่าน: facade/cancel-departure ส่งออกครบ — ข้อมูล: "ไฟล์ b1 ทุกตัวมีบรรทัดเพิ่ม" (diff ช่วง b1)
- S-3 · split · คงด่าน: กฎทางเงินบนบรรทัดที่ b1 เพิ่ม (ช่วงตรึง T16B_B1_PRE..T16B_B1_MERGE ไม่ขยับ: ไม่มี INSERT TripMoneyEvent/TripRefundRequest · ไม่ SET คอลัมน์เงิน · ไม่ import account/pos/notify · ไม่มี AT TIME ZONE/now()) — ข้อมูล: "b1 แตะ / ต้นไม้แตะ refund·money·money-core·booking·outbox-consumers·money-actions เทียบช่วง b1 / merge-base" (+ ข้อยกเว้น V1 money.ts)
- S-5 · split · คงด่าน: ตัวตัดสิน defaultEligibleSql ทุกข้อ + jobs.ts ใช้ + F5 บนไฟล์ใหม่ของใบตามรายชื่อ `T16B_OWN_NEW_SRC = []` (b1 23f8a61b7 และ b2 de6660b57 ไม่เพิ่มไฟล์ใน src — ตรวจจาก git) + ตัวควบคุมตัวจับ import prisma — ข้อมูล: "ไฟล์ใหม่ใดก็ได้ใน src ตั้งแต่ฐาน b1 import prisma" (จับ src/lib/branding/tokens.ts ที่ใบอื่นย้าย)
- S2-1 · info · ขอบเขต b2 (t16b2ScopeProblems + v1MoneyCheck เทียบ merge-base)
- S2-2 · info · ตัวควบคุมตัวช่วยเลน b2 (T16B2_GROUPS · t16b2ControlOk · fromT16bLane)
- S2-3 · present-state (+ส่วนข้อมูล) · "ไฟล์ที่ต้องแตะมีบรรทัดเพิ่มเทียบ merge-base" → ของ b2 ต้องอยู่ในไฟล์ตอนนี้: book.json th/en `res.depCancel.{title,money,noMoney,nextMove,nextRefund,deadline}` · DepartureDialogs มี `blockedKey` + `depCancel.useNewButton/needApprover` · BookingDialogs มี `trips-pay-depcancel` + `depCancel.payRefUsed` (ส่วน public-booking/trips-book-core/trips-book/page/BookReservation ตรวจสภาพปัจจุบันอยู่แล้ว) — ข้อมูล: BookResState/reservationStateOf ไม่ต่างจากฐาน b2 (git show merge-base)
- J-2 · present-state (เฉพาะส่วนโค้ด) · เดิมอ่าน "บรรทัดที่ b2 เพิ่ม" ใน DepartureCancel/DeparturePanel (ว่างหลังรวม) → อ่านไฟล์ตอนนี้: `LOST = [... "FORBIDDEN_TRANSITION" ... "STATE_CONFLICT"]` + `depCancel.lost.` + `.refresh()` · ข้อพฤติกรรม (ยกเลิกซ้ำ/resolve kA nNone/ถอนซ้ำ/ไม่มีอะไรเขียน/ข้อความเฉพาะ th/en) ไม่แตะ

### qc-trips-t1.8
- S-1 · info · ไฟล์ที่แตะ ⊆ ใบ §3 + งบต่อไฟล์ เทียบ merge-base + ตัวช่วยเลน W1.4b2
- S-2 · info · ไม่มี migration/prisma/core นอก defs · permissions.ts ตรงกับ session/trips
- S-3 · info · labels.ts ตรงกับ session/trips · บรรทัดที่เพิ่มใน outbox-consumers เทียบ merge-base
- S-6 · split · คงด่าน (แข็งขึ้น): notify-core.ts + notify.ts (ไฟล์ใหม่ของใบ 29d1d36a0) ตรวจทั้งไฟล์ตอนนี้ ไม่มี AT TIME ZONE / dedupeKey LIKE·startsWith (เดิมว่างบนฐานเพราะ merge-base = HEAD) — ข้อมูล: บรรทัดที่เพิ่มเทียบ merge-base ใน jobs/booking-screens/manifest (ไฟล์ที่มีก่อนใบ)
- S-7 · info · บรรทัดที่เปลี่ยนใน notify-customer.ts เทียบ merge-base อยู่ในรั้ว TRIPS T1.8
- S-8 · info · บรรทัดที่เพิ่มเทียบ merge-base ไม่มีชนิด abandonedBooking/reviewRequest ของใบอื่น (ใบถัดไปเพิ่มชนิดพวกนี้ได้โดยชอบ ⇒ ไม่ทำเป็นสภาพปัจจุบัน)

### qc-trips-a1.5a1
- PC-6 · info · ตัวควบคุมตัวช่วยเลน a15ControlOk
- S-1 · info · ไฟล์ที่แตะ ⊆ ตาราง a1 เทียบ merge-base (+งบพิมพ์เป็นข้อมูลอยู่แล้ว)
- S-2 · info · ไฟล์ห้ามแตะ §5.2 + ไฟล์รอบ a2–a4 ไม่เปลี่ยนเทียบ merge-base
- S-9 · split · คงด่าน: เนื้อ migration ของใบ (คำสั่ง §2.1 ครบ · ไม่มี DROP/UPDATE/…) — ข้อมูล: "ไม่มี migration อื่นใหม่เทียบ merge-base"

### qc-trips-a1.5a2
- S-1 · info · ไฟล์ต้องห้ามของ a2 ไม่เปลี่ยนเทียบ merge-base/e3f0eea5a

### สงสัย/คงไว้ (ไม่แตะ)
- t1.6 S-8 · ข้อความ th/en ที่เพิ่มเทียบ BASE 5953d5061 (+ช่วงตรึงของ b1): กฎเนื้อข้อความ (อัตโนมัติ/สัญญาเวลาคืน/รหัสดิบ/อักษรไทย/คีย์คู่) = กฎจริง · ชุดคีย์ยึด BASE ตรึง ⇒ แดงได้เฉพาะเมื่อมีคีย์ใหม่ที่ผิดกฎ (ไม่ใช่เพราะฐานขยับ) · ต้องอ่าน git show BASE ได้
- t1.6b S-7 · ข้อความ b1 เทียบช่วงตรึง b1 (ไม่ขยับ) — กฎเนื้อข้อความ · คงไว้
- t1.6b S2-4 · กฎทางเงิน/นาฬิกา/ข้อความบน "บรรทัดที่เพิ่มเทียบ merge-base" ในไฟล์ตาราง b2: บนฐานว่าง (ผ่านแบบไม่มีอะไรให้ตรวจ) · บนเลนจะตรวจบรรทัดของใบอื่น — เป็นกฎจริงจึงไม่แปลง แต่ผูกกับ diff
- t1.6b PG2-6 · ส่วน "BookReservation/trips-book-core ที่เพิ่ม (merge-base) ไม่มีองค์ประกอบโต้ตอบ/I/O" ลักษณะเดียวกับ S2-4 · ส่วนหน้าจริงเป็นพฤติกรรม — คงไว้ทั้งข้อ

## F3 — qc-trips-t1.7 · t1.7a2 · w1.1 · w1.2 · w1.2b · w1.3

### qc-trips-t1.7
- PC-5 · info · ตัวควบคุมของตัวช่วยขอบเขต trips-main-merge (git ls-tree/diff เทียบ main/BASE) — ใช้แค่ข้อขอบเขต
- S-13 · info · ขอบเขตไฟล์ต้องห้าม + งบ numstat เทียบ BASE dff33c626 + ตัวช่วยเลน
- S-18 · info · "prisma ตรงกับ BASE" (แดงบนฐานเพราะ migration a1.5)
- S-20 · split · คง TRIPS_NAV_KEYS 6 ค่า (สภาพปัจจุบัน) เป็นด่าน · ส่วน TripsNav.tsx diff=ว่าง / DeparturesScreen numstat เทียบ BASE ⇒ scopeInfo

### qc-trips-t1.7a2
- PC-4 · info · ตัวควบคุมของ trips-main-merge + BASE มีจริง
- S-13 · info · ขอบเขต/งบเทียบ BASE + ตัวช่วยเลน
- S-14 · split · คง "บล็อก trips ของ permissions.ts มีคีย์ cost/report = {cost.edit, cost.view, report.view}" (ผ่านบนฐาน) · "prisma/core ตรง BASE" + t18ControlOk ⇒ scopeInfo
- S-15 · split→present-state · "ไม่มี any/ts-ignore ในบรรทัดที่เพิ่มใน report-core/costs (diff -U0 เทียบ BASE)" ⇒ ตรวจทั้งไฟล์ report-core.ts + costs.ts ปัจจุบัน (เข้มกว่าเดิม · ผ่านบนฐาน) · ส่วน ownFiles เดิมไม่แตะ
- S-16 · split · คง TRIPS_NAV_KEYS · "TripsNav.tsx/trips-shared.ts ไม่เปลี่ยนจาก BASE" ⇒ scopeInfo

### qc-trips-w1.1
- S-12 · info · ขอบเขต/งบ/migration เทียบ BASE 7cae2e5c3 (แดงบนฐาน)
- (PC-4 ไม่แตะ: ไม่มี git · เป็นกฎสภาพปัจจุบันของ getPublicBranding ที่ W1.5c เขียนใหม่แล้ว)

### qc-trips-w1.2
- S-10 · info · ขอบเขต/งบ/migration เทียบ BASE 234d84eb9 (แดงบนฐาน)
- YR-6 · present-state (บรรทัดเดียว) · ค่า BOOK_TERMS_VERSION รอบก่อนอ่านด้วย `git show 020fa639a:…` ⇒ ตรึงเป็นค่าคงที่ "2026-11-14.2" (ค่าเดียวกัน) · ข้อพฤติกรรมอื่นใน YR-6 ไม่แตะ

### qc-trips-w1.2b
- S-1 · info · ขอบเขต + งบรายไฟล์/รวมเทียบ merge-base (แดงบนฐาน S-7 คู่กัน)
- S-3 · info · trips-self.ts/trips-self-core.ts "ตรงกับ session/trips" (บนฐานผ่านเสมอ · บนเลนแดงถ้าใบอื่นแก้)
- S-5 · info · บรรทัดที่เพิ่มใน src/ เทียบ merge-base ห้าม console/audit/outbox — ขึ้นกับ diff ทั้งหมด (ไฟล์ของใบมี audit จริงอยู่แล้ว ตรวจทั้งไฟล์ไม่ได้)
- S-6 · info · modules/party ตรงกับ session/trips
- S-7 · info · prisma/ + settings/defs ตรง BASE (แดงบนฐาน: migration a1.5)

### qc-trips-w1.3
- S-5 · split · คงรั้ว publicSelf/tokenHash/TRIPS W1.3 · selfReplayOf · ไม่มี rotateBookingPublicToken · ไม่อ่าน FormData/headers · "changeImpl ตรงกับ BASE 499a4be5e (git show)" ⇒ scopeInfo
- S-10 · info · ขอบเขต/งบ/migration เทียบ BASE (แดงบนฐาน)
- L10-1 · split · คง Referrer-Policy ใน proxy + force-dynamic ของ my/[token] · ตัวควบคุม w15BudgetOk/fromW15Lane + "ไม่แตะ next.config/proxy เทียบ session/trips" ⇒ scopeInfo

### ไม่แตะแต่น่าสงสัย
- w1.2b SN-2 · ตัวเขียน policySnapshot "4 ที่" (กฎ single-writer จริง) ใช้ fromT16a2Lane(BOOKING) ตัดตัวเขียนที่ 5 (moveCancelledBookingInTx) — บนฐานผ่านเพราะ T1.6a2 รวมแล้วตัวช่วยใช้ช่วงคงที่ merge-base(T16A2_TIP…)..T16A2_TIP (ไม่ขึ้นกับ HEAD) ⇒ เสถียร · ควรเขียนใหม่เป็น "5 ที่" โดยไม่พึ่งตัวช่วยเลน เมื่อมีโอกาส (ไม่ได้ทำ เพราะเป็นกฎจริงห้ามแตะ)
- w1.2b E5-1 / SN-2 ใช้ `git ls-files` แค่ไล่ไฟล์ปัจจุบัน (ไม่ใช่ diff) — ไม่แตะ

## F4 — w1.4 · w1.4b · w1.4b2 · a1.1 · a1.2 · a1.3 · a1.4a1 · a1.4a2

### qc-trips-w1.4
- S-1 · info · ไฟล์ที่แตะ ⊆ §3 + งบ numstat เทียบ BASE e296a5a1a / merge-base + ตัวช่วยเลน
- S-2 · info · prisma/ core/settings ต่างจาก BASE (แดงบนฐานเพราะ migration agency_a15)
- S-3 · split · กฎจริงคงเป็นด่าน: ไฟล์ของใบ (trips-public-core/trips-public/trips-book-core/public-booking/BookFull/BookProduct/BookReservation) ไม่มี 'use server' · ส่วน actions.ts ตรง session/trips + ไฟล์ untracked = info
- S-7 · split · กฎจริง: ไฟล์อ่านอย่างเดียวของ W1.4a ตามรายการตายตัว (trips-public-core · trips-book-core · public-booking · BookFull · BookProduct · BookReservation) ไม่มีคำสั่งเขียนทั้งไฟล์ (ตัดคอมเมนต์ · ตัวจับ isWrite + ตัวควบคุม W1.5a/W1.5b เดิม) · บรรทัดที่เพิ่มใน src เทียบ merge-base = info (ต้นเหตุแดงบนเลน: tokensCache.delete / บรรทัด export) · trips-public.ts (TripLinkStat ของใบหลัง) และ trips-book.ts (ทางถือที่) ไม่อยู่ในรายการเพราะเป็นทางเขียนโดยชอบ

### qc-trips-w1.4b
- PC-5 · info · ตัวควบคุมตัวช่วยขอบเขต (merge-base มีจริง · session/trips มีไฟล์ · fromMainMerge negative)
- S-1 · info · ขอบเขต §1 + งบ −/+ เทียบ merge-base
- S-2 · info · prisma/** core/** ต่างจาก merge-base
- S-3 · info · ไฟล์ห้ามแตะเทียบ merge-base (+ ตัวควบคุมของตัวยกเว้น oracleEditOnly ที่อิง diff)
- S-4 · split · รั้ว `TRIPS W1.4b ▸ … ◂` ของก้อนที่เพิ่มเทียบ BASE = info · กฎ late-payment-core.ts import ได้แค่ ./money-core + ไม่มี I/O คงเป็นด่าน

### qc-trips-w1.4b2
- PC-2 · info · ตัวควบคุมตัวช่วยขอบเขต
- S-1 · info · ขอบเขต §2 + งบ + ตารางตัวช่วยเลน W14B2_FILES/w14b2ControlOk
- S-2 · info · prisma/core/staff/payment/api/proxy ต่างจาก merge-base
- S-3 · info · ไฟล์ b1/ตระกูลตรง BASE ทุกไบต์ + รั้ว W1.4b2 ใน refund.ts เทียบ diff
- S-4 · split · "use server": ไฟล์ใหม่ของใบ (LatePaymentDialog · LateMoneyBox) ตามรายการตายตัว = ด่าน · ไฟล์ที่ต่างจาก BASE = info · ข้อที่เหลือ (กล่องเรียก action · RefundForm · ไม่มี REJECT) คงเดิม
- S-5 · present-state · เดิม "บรรทัดที่เพิ่มเทียบ BASE" ⇒ ตรวจทั้งไฟล์ (ตัดคอมเมนต์): booking-view-core.ts / trips-book-core.ts ไม่มี I/O/นาฬิกา · BookReservation.tsx ไม่มีองค์ประกอบโต้ตอบ (ผ่านบนฐานปัจจุบัน ตรวจด้วยการอ่านแล้ว) · lateStateOf ครั้งเดียวคงเดิม
- LR-1 · split · parseAmountSatang ตรง BASE ทุกไบต์ = info (ยังต้องมีฟังก์ชัน) · lateAmountOf (พฤติกรรม) + กล่อง คงเดิม
- R6-1 · split · ProductsScreenParts.tsx ต่างจาก BASE = info · Dialog ยังถามเมื่อ dirty (สถานะปัจจุบัน) + ที่เหลือ (พฤติกรรม/เรนเดอร์) คงเดิม

### qc-trips-a1.1
- M-1 · split · โฟลเดอร์ `<ts>_agency` หาจากชื่อในสถานะปัจจุบัน (ต้องมีโฟลเดอร์เดียว · ts > BASE_LAST_MIG · SET/RESET lock_timeout) = ด่าน · "newMigs เทียบ BASE = [migDir]" = info · migDir ที่ M-2…M-5/M-8 ใช้ ไม่ขึ้นกับ diff อีกต่อไป
- M-6 · split · ชุดไฟล์ schema ที่เปลี่ยน + บรรทัดที่ลบเทียบ BASE = info · กฎ @@unique ไม่ซ้ำ SQL มือ / โมเดลย้ายออก คงเป็นด่าน
- S-6 · split · ไม่มี any: ด่านใช้รายการไฟล์ของใบตรงตัวเสมอ (เดิมเป็นทางสำรอง) · ไฟล์ที่ต่างจาก BASE บนเลน = info
- S-8 · split · service.ts ลบ ≤ 2 บรรทัดเทียบ BASE = info · index import / SUPPORTED_SCOPES / locate คงเดิม
- S-9 · info · ขอบเขตเทียบ BASE 4db90ad9e
- S-10 · info · ไฟล์ต้องห้ามเทียบ BASE
- S-11 · split · capacity.ts/state.ts คง AGENCY_NOT_ENABLED = ด่าน · ไฟล์ trips ที่เปลี่ยนเทียบ BASE + t18ControlOk = info
- S-13 · split · บล็อก F17.1 ใน fitness.mts = ด่าน · บรรทัดที่ลบเทียบ BASE = info
- X1-4 · split · เหมือน S-6: ด่านใช้รายการไฟล์ของใบตรงตัว · ไฟล์จาก diff = info

### qc-trips-a1.2
- S-6 · info · ขอบเขตเทียบ BASE b11dbd849 (needBuilt คงนอก info)
- S-7 · info · ไฟล์ต้องห้ามเทียบ BASE (needBuilt คงนอก info)
- S-8 · split · state.ts คงด่าน AGENT = ด่าน · ไฟล์ trips ที่เปลี่ยน + t18ControlOk = info

### qc-trips-a1.3
- S-6 · info · ขอบเขตเทียบ BASE 8a8c1a070 + pin ผู้คุม c25f03185 (needBuilt คงนอก info)
- S-7 · info · ไฟล์ต้องห้ามเทียบ BASE
- S-9 · split · ไฟล์ trips ที่ต่างจาก BASE + t18ControlOk = info · จุดกั้น AGENCY_NOT_ENABLED + holdTrips หลังติดตั้ง port (บริการ) คงเดิม
- S-10 · split · numstat sellables.ts (+1…6 −≤1) = info · การติดตั้ง lazy import (สถานะปัจจุบัน) + ติดตั้งซ้ำ + sellableFor คงเดิม

### qc-trips-a1.4a1
- PC-5 · info · ตัวควบคุมตัวช่วยเลน a14ControlOk
- S-1 · info · ไฟล์ที่แตะ ⊆ ตาราง A14 + งบ เทียบ merge-base
- S-2 · info · เนื้อหาตารางตัวช่วยเลน A14_FILES/A14_ORACLE
- S-3 · info · ไฟล์ห้ามแตะเทียบ merge-base
- S-4 · split · "ไม่มี migration อื่นเทียบ merge-base" = info · เนื้อ migration agency_a14 (6 คำสั่ง · ไม่มี DROP ฯลฯ) คงเป็นด่าน

### qc-trips-a1.4a2
- PC-5 · info · ตัวควบคุมตัวช่วยเลน a14/a14a2 + a14a2FileOk
- S-1 · info · ไฟล์ที่แตะ ⊆ ตาราง a2 + งบ เทียบ merge-base
- S-2 · info · เนื้อหาตาราง A14A2_FILES (งบตามมติ)
- S-3 · info · ไฟล์ห้ามแตะรอบ a2 เทียบ merge-base
- K-4 · split · จุดกั้น AGENCY_NOT_ENABLED ใน state/money/pricing-core = ด่าน · "ไฟล์ไม่ถูกแตะเทียบ merge-base" = info

### คงไว้แต่ไม่แน่ใจ (ไม่แตะ)
- a1.1 M-7 "migration เก่าไม่ถูกแก้" — เทียบ BASE ที่ตรึง แต่การแก้ migration เก่าเป็นข้อบกพร่องจริงเสมอ ไม่ใช่ "ใบหลังแตะโดยชอบ" → คงเป็นด่าน
- w1.4b2 TX-1 (ชุดคีย์ใหม่ th = en เทียบ merge-base) และ TX-3 (คำต้องห้ามในคีย์ใหม่เทียบ merge-base · มีตัวยกเว้น fromT16a2Lane/fromT19Lane) — ตามคำสั่ง "parity th/en · คำต้องห้าม" ไม่แตะ แม้ชุดคีย์อิง diff
- w1.4b2 TX-4 อ่าน late-payment.ts/money.ts จาก `session/trips:` (ไม่ใช่ diff · ต้องมี ref session/trips)
- w1.4b S-5/S-7 · a1.2 ใช้ `git ls-files` ไว้ไล่รายการไฟล์ (ไม่ใช่ diff) → ไม่แตะ

## F5 — qc-trips t0.1 … t1.4 (ข้อขอบเขต → ข้อมูล)

### qc-trips-t0.1
- M-1 · split · โฟลเดอร์ migration "อื่น" เทียบ BASE (รายการ agency|ticket_v2|liveaboard) = ขอบเขต ⇒ scopeInfo · การมี `_trips_enum`+`_trips` + ลำดับ (> BASE_LAST_MIG, enum ก่อน) ยังเป็นด่าน
- M-6 · split · ชุดไฟล์ schema ที่เปลี่ยนเทียบ BASE = ขอบเขต ⇒ scopeInfo · กฎไม่ประกาศ @@unique ซ้ำ SQL มือ + คอมเมนต์ "SQL มือ" ยังเป็นด่าน (+ ตรวจว่ามี trips.prisma/sellable.prisma)
- S-7 · split · กฎ "ไม่มี any" ยึดรายชื่อไฟล์ src 15 ไฟล์ที่ T0.1 เพิ่ม/แก้ (merge 836080029) ตายตัว (ผ่านบนฐานปัจจุบัน) · ชุดไฟล์จาก diff เทียบ BASE ⇒ scopeInfo
- S-12 · info · ไม่แตะ POS/โรงแรม/หอ/จองคิว เทียบ BASE = ขอบเขตล้วน

### qc-trips-t0.2
- S-10 · info · ไฟล์ต้องห้ามเทียบ merge-base session/trips + ตัวช่วยเลน

### qc-trips-t0.3
- S-13 · info · ไฟล์ต้องห้ามเทียบ merge-base + ตัวช่วยเลน

### qc-trips-t0.4
- S-14 · info · ไฟล์ต้องห้ามเทียบ merge-base + ตัวช่วยเลน

### qc-trips-t0.4c
- S-1 · info · ไฟล์ src ที่แตะ ⊆ ไฟล์เจ้าของ (merge-base)
- S-2 · info · prisma/sellable.ts ไม่เปลี่ยนเทียบ merge-base

### qc-trips-t0.4d
- S-1 · info · prisma/sellable.ts ไม่เปลี่ยนเทียบ merge-base
- S-2 · info · core/settings + TRIPS-DEFAULTS.md ไม่เปลี่ยนเทียบ merge-base
- S-3 · info · ไฟล์ src/ข้อสอบที่แตะ ⊆ ขอบเขต (merge-base + ตัวช่วยเลน)
- S-4 · info · งบบรรทัดรวม/รายไฟล์ (numstat)

### qc-trips-t0.6
- S-14 · info · ไฟล์ต้องห้ามเทียบ BASE_SHA + ตัวช่วยเลน
- S-15 · info · snapshot.ts/pricing.ts ลบ 0 บรรทัด (numstat เทียบ BASE_SHA)

### qc-trips-t0.7
- S-11 · split · payload trips.booking.expired ไม่ใช้ grossSatang (ตัวยิงใน capacity.ts) ยังเป็นด่าน · งบบรรทัด capacity.ts เทียบ BASE ⇒ scopeInfo
- S-15 · info · ไฟล์ต้องห้ามเทียบ BASE + ตัวช่วยเลน (แดงบนเลน)

### qc-trips-t0.8
- S-8 · info · ขอบเขตเทียบ BASE + งบลบบรรทัด route/private-links
- S-9 · split · "jobs.ts ลบ 0 บรรทัดเทียบ BASE" ⇒ scopeInfo · บล็อก `// ── T0.8 pdpa ──` + runPdpaPurge + ลงทะเบียน trips.pdpaPurge รายชั่วโมง ยังเป็นด่าน

### qc-trips-t1.1
- S-14 · info · ไฟล์ T0.x ห้ามลบบรรทัด / settings กลางไม่แตะ (numstat เทียบ BASE_COMMIT)

### qc-trips-t1.2
- S-13 · info · ไฟล์ T0.x ไม่เปลี่ยน / additive-only / frozen (numstat เทียบ BASE_COMMIT)

### qc-trips-t1.3
- S-13 · split · needOwn() (ไฟล์ของใบมีอยู่ ณ ปัจจุบัน) ยังเป็นด่าน · ไฟล์ต้องห้าม/งบ LIMITED/screens.ts diff เทียบ BASE ⇒ scopeInfo

### qc-trips-t1.4
- S-13 · split · needOwn() ยังเป็นด่าน · ไฟล์ต้องห้าม/งบ/ไฟล์ untracked ใหม่เทียบ BASE ⇒ scopeInfo (แดงบนเลน)

### ค้าง/สงสัย (ไม่แตะ)
- t0.1 M-7 "migration เก่าไม่ถูกแก้" — diff เทียบ BASE_SHA แต่กันข้อบกพร่องจริง (แก้ migration ที่ลงฐานแล้ว) · แดงได้เฉพาะเมื่อมีคนแก้ migration เก่า ⇒ คงเป็นด่าน
- ไม่มีข้อ PC ในชุด F5 ที่เป็นแค่ตัวควบคุมของตัวช่วยขอบเขต (t0.4d PC-7 = ลำดับโค้ดใน booking.ts ไม่ขึ้นกับ diff · คงไว้)


## ผลรัน (QC DB เลน l2 · หลัง migrate deploy agency_a15) — /root/trips-runs/l2-scope-cleanup/summary.txt
- 19 ชุด (t1.6 w1.4 t1.7a2 w1.2b w1.3 t1.7 w1.2 w1.1 t1.9b t1.6b w1.5a w1.5b a1.1 a1.4a2 t0.7 t1.4 t1.8 a1.5a1 a1.5a2): failed [] ทุกชุด · w1.5a/b ข้าม H-* (ไม่มีเซิร์ฟเวอร์ · เหมือนก่อนแก้) · fitness 56/56
- พิสูจน์ข้อพฤติกรรมไม่ถูกทำให้อ่อน: proof.py เทียบ id + สถานะของข้อที่ไม่ได้ห่อ scopeInfo ก่อน/หลัง (t1.6b w1.4 a1.1 t1.9b) ตรงกันทุกตัว · สำเนาจงใจพังของ w1.1 (นอก git: แก้ค่าคาด P-2 + SD-1) ⇒ แดงตรง P-2 SD-1
