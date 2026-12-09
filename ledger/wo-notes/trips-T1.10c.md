# wo-notes · TRIPS T1.10c — ผู้สร้าง รอบ 1 (9 ธ.ค. 2569 · เลน l1 · `wip/trips-t1.10`)

ใบ "T1.10c — ใบสรุปปัจจุบัน" + มติผู้คุม รอบ 4 (V1–V5 + MINOR) + รอบ 5 (OF-1…OF-13) · สัญญา `scripts/qc-trips-t1.10c.mts` @1423ed514 · ผลรัน `/root/trips-runs/l1-t110c-b1/`

## สิ่งที่สร้าง
- `import-fields.ts`: ชนิด `BOOKINGS` 16 ช่อง (OF-1 · บังคับ adults bookerName date product time · "ราคา" เปล่าไม่เดา) + `TRIP_IMPORT_MONEY_WORDS`
- `import-core.ts` (pure): `importBookingKey` `imp_<batch>_<row>` · `importUndoKey` `impu_<batch>_<row>_<r|d|x|w>` · `totalMismatch` (> 100 สตางค์) · `isMoneyHeader` · `sameName`
- `import.ts`:
  - ตรวจแห้ง `planBookings` (นอกธุรกรรม · เรียกราคา `quoteTripLine` ทุกแถว)
    - ตัวกั้นเดียวกับบริการ: `saleBlockReason` ช่องทาง IMPORT + `cutoffsFor` จากค่าตั้ง `trips.sell.cutoff` ของรอบ · FULL ไม่ใช่เหตุ
    - ที่นั่ง `publicLeftOf` สะสมตามลำดับแถว
    - ลูกค้า: Party เก่าสุดของเบอร์ + `nameSimilarity` ≥ 0.9 · เบอร์ใหม่เดียวกันหลายชื่อในไฟล์ ⇒ MUST_FIX `PHONE_SHARED_NAMES`
    - ราคา: override ปกติ / ต่ำกว่าเพดาน ⇒ `submitForApproval` รายแถว (ไม่มีสายอนุมัติ ⇒ `PRICE_APPROVAL_NO_POLICY` · tuple ซ้ำ ⇒ `PRICE_APPROVAL_SHARED`) · ราคารวมใช้ตรวจเท่านั้น
    - `batchIssues`: `MONEY_COLUMN_UNMAPPED` (WARN) · `NO_PRIOR_PAYMENT_UNCONFIRMED` (MUST_FIX)
  - ยืนยัน `bookingRow`: `quoteTrips` → `markAttempt` จด `meta.req` + `meta.reqSeal` + `attemptAt` → `bookTripsNow` ช่องทาง IMPORT ในนามผู้เริ่มชุด · PAY_LATER · ไม่ส่ง attribution/linkId/ส่วนลด/ผู้เดินทาง
    - ทำต่อด้วยคำขอไบต์เดิม · PRICE_CHANGED ⇒ ขอราคาใหม่แล้วใช้คีย์เดิม · IDEMPOTENCY_CONFLICT ⇒ `NEEDS_REVIEW`
  - ย้อน `undoBookingRow` 3 ขั้น (V1 V2 · `meta.undo = {step, requestId, actor}`) · ย้อนชุดค้าง APPLYING กู้การจองที่ commit แล้ว (ตะกร้า CHECKED_OUT ของคีย์ผู้เริ่มชุด) · undo รับ `partial`
- `jobs.ts` (V3 · ฟังก์ชัน `runPaymentDue`):
  - คิวเลยกำหนด: IMPORT เข้าเฉพาะวันเดินทาง < วันนี้ (เวลาของหน่วย) และไม่ส่งตัวปล่อยที่ (ไม่มี AUTO_RELEASE)
  - คิวลองยื่นซ้ำ: ตัด IMPORT
  - `PayDueRow` เพิ่ม channel/travelDate · import `utcToLocal` (บรรทัดเดียว)
- ไม่มี migration · ไม่แตะไฟล์ต้องห้าม

## ต่างจากใบ/มติ (ตัดสินเอง)
1. **แฮชตรวจแห้งของ BOOKINGS ไม่รวมผล "ที่นั่งไม่พอ"**: ตอนยืนยันไม่ตรวจที่นั่ง (ตัวนับจริงตัดสิน ⇒ แพ้ขายแข่ง = FAILED ไม่ใช่ STALE_PREVIEW · BA-6)
   - แถวต้องแก้ที่จดตอนตรวจแห้งยังกันการยืนยัน (`summary.mustFix` ของชุด ⇒ HAS_MUST_FIX)
2. **`meta.reqSeal` (sha256 ของ meta.req)**: บริการไม่รวม `quoteExpiresAt` ในแฮชคำขอ ⇒ meta.req ที่ถูกแก้ replay ผ่านได้
   - ตัวนำเข้าตรวจตราประทับเอง ไม่ตรง ⇒ `NEEDS_REVIEW` (BA-8 คาดว่าบริการจะตอบ IDEMPOTENCY_CONFLICT ซึ่งไม่เกิดจริง)
3. ผลไม่ชัดจาก `bookTripsNow` (ล้มภายใน) ⇒ ลองซ้ำด้วยคำขอเดิม 1 ครั้งก่อนตัดสิน FAILED (กันการจองที่ commit แล้วกลายเป็นแถว FAILED)
4. ย้อนการจองที่ไม่ใช่ partial เจอตัวกั้น/ยอดไม่ใช่ 0 กลางทาง ⇒ "หยุดย้อน" ของรอบ a (ถอนคำขอก่อนถ้ายอด ≠ 0) · partial ⇒ KEPT

## ข้อสอบที่คิดว่าผิด (ฟิกซ์เจอร์)
- **BP-5**: `mkDep("bcut", "2026-12-09", "09:00")` สร้างด้วย now = NOW0 (10:00) ⇒ `createDeparture` ตอบ PAST_DEPARTURE ⇒ ข้อล้มก่อนถึงโค้ดนำเข้า (ต้องสร้างด้วย now ก่อน 09:00)
- **BP-8**: หน่วย `bph` ไม่มีรอบ 16/01/2570 ⇒ ทุกแถว `DEPARTURE_NOT_FOUND` MUST_FIX ⇒ แถว 2 ("ชื่อตรงคนเก่าสุด") ไม่มีทางผ่าน · ต้องเพิ่ม `mkDep("bph", "2027-01-16", "08:30", 40)`

## เพื่อนบ้านที่คาดว่าแดง (ORACLE-EDIT ของรอบ a)
- `qc-trips-t1.10a` CR-5: ตรึงว่าไฟล์นำเข้าห้ามเรียก bookTripsNow/cancelTripBooking
- `qc-trips-t1.10a` FU-3: ตรึงว่า BOOKINGS ⇒ INVALID_INPUT · รอบ c ทำให้สองข้อนี้ล้าสมัย

## รอบแก้ (มติผู้คุม รอบ 6 · X1–X8 · แก้ใน import.ts เท่านั้น) · ผลรัน `/root/trips-runs/l1-t110c-b2/`
- **X1**: `priorRefs` ของ BOOKINGS นับแถว KEPT และ FAILED ที่ผูกการจอง · เปิดชุดกลับคง externalRef ของแถวเหล่านั้น ⇒ ไฟล์เดิม/ไฟล์แก้ได้ SKIP_EXISTS
- **X2**: ทุกผลล้ม/รอคนดูของแถวที่มี `meta.req` ⇒ ค้นการจองของคีย์ผู้เริ่มชุด (`bookingOfAttempt`)
  - เจอ + รอคนดู ⇒ FAILED NEEDS_REVIEW ที่คง refId/externalRef
  - เจอ + ผลอื่น ⇒ DONE
  - ไม่เจอ + ผลไม่ชัด ⇒ แถวคง PLANNED และคำขอจบที่ APPLYING (เรียกทำต่อด้วยคีย์เดิม ⇒ replay คำขอเดิม)
  - เลิกลองซ้ำในคำขอเดียวกัน · แถว FAILED ที่ผูกการจองรวมอยู่ในการย้อนและตัวกั้น
- **X3**: ถอนคำขอไม่สำเร็จ ⇒ อ่านสด · ไม่ WITHDRAWN ⇒ หยุดย้อน `REFUND_STATE` (แม้ partial)
- **X4**: ยอดรวมของใบเสนอตอนจอง ≠ `expectedGross` (ยอดรวมของใบเสนอในพรีวิว) ⇒ FAILED `PRICE_CHANGED_SINCE_PREVIEW` ก่อนเรียกจอง
  - TOTAL_MISMATCH ยังเทียบกับผลรวมที่นั่ง
- **X5**: เทียบลายนิ้วมือจนกว่ามีคำขอของตัวนำเข้า (requestId หรือคีย์ตรง)
- **X6**: คำขอของการย้อนถูกถอน/ปฏิเสธโดยผู้อื่น ⇒ partial: KEPT `REFUND_WITHDRAWN_BY_OTHER` · ไม่ partial: หยุดย้อน
- **X7**: `createdRefs` ของ BOOKINGS = TripBooking
- **X8**: ตรวจแห้งไม่ยื่นคำขออนุมัติเอง — ใช้ `resolvePolicy` ตัดสินว่ามีสาย
  - ยื่นหลัง CAS ของชุดสำเร็จ แล้วจด `summary.approvalIds`
  - ร่างถูกลบตามกำหนด ⇒ `cancelRequests` คำขอที่ยังรอ
  - ไม่ยกเลิกเมื่อร่างถูกตรวจใหม่ เพราะคีย์ของคำขออนุมัติตายตัว ยกเลิกแล้วยื่นใหม่ไม่ได้
- ข้อสังเกตต่อข้อสอบ: PC-11 ตรึง "การจอง IMPORT ไม่มี TripMoneyEvent" แต่ RX-1 ของข้อสอบเองรับเงินจริง 500 บาทบนการจองนำเข้า ⇒ ค่าคงที่ขัดกับฟิกซ์เจอร์ (ไม่ใช่โค้ดนำเข้า)
