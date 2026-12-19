# L1.5 a1a — สัญญาที่ข้อสอบรอบ 0 ตรึง (`scripts/qc-trips-l1.5a1a.mts`) · ผู้เขียนข้อสอบ · 19 ธ.ค. 2569

> ฐาน `wip/trips-l1.5` (ใบร่าง 2) · ผู้สร้างห้ามแก้ข้อสอบ (แย้ง = wo-notes ของผู้สร้าง · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
> รัน: `bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.5a1a.mts`

## ผลรอบ 0 (โค้ดปัจจุบัน · ยังไม่สร้าง)
`JSON_SUMMARY {"suite":"qc-trips-l1.5a1a","total":59,"passed":25,"notBuilt":[34 ข้อ],"failed":[],"skipped":[]}` · ต่อกลุ่ม PC 6/6 · C 11/17 · L 1/4 · K 0/7 · R 1/4 · X 0/6 · M 0/7 · T 0/2 · N 3/3 · E 3/3 · ล้างร้านชั่วคราวหมด (E-3)
- "สร้างแล้ว" = `berths.berthChannelOpen.length === 3` (SN-1) · ก่อนนั้นข้อ st2 = NOTBUILT (รวมข้อที่บังเอิญตรง = PREPASS)
- **ตรวจฟิกซ์เจอร์ของข้อ st2 ล่วงหน้า**: รันสำเนาชั่วคราวที่สลับผู้กระทำเป็น STAFF+COUNTER (ไม่ commit) ⇒ C-4 R-2 R-3 R-4 X-2…X-6 M-1…M-7 T-2 K-3 K-5 K-6 ผ่านบนฐาน · K-1 K-2 K-4 K-7 X-1 แดงตามคาด (พนักงานไม่มีเพดาน/เห็นสถานะ) ⇒ ข้อ st2 แดงหลังสร้างได้ด้วยเหตุของช่อง PUBLIC เท่านั้น ไม่ใช่ฟิกซ์เจอร์

## สัญญาที่ตรึง (SN · ย่อจากหัวไฟล์)
| SN | สัญญา | ข้อ |
|---|---|---|
| 1 | `berthChannelOpen(kind, channel, mode)` 3 พารามิเตอร์ · ตาราง: PUBLIC+WEB WHOLE true · อื่นของ PUBLIC false · STAFF+COUNTER true · STAFF+POS/AGENT/SYSTEM false | PC-6 C-1 |
| 2 | PUBLIC+WEB ทางตะกร้าเหมาเคบิน: quote ยอด/งวดเท่าพนักงาน (69,400 · 19,740 + 49,660) · hold PAYMENT คีย์ `pub:` เตียงหลักครบ HELD · confirm PAY_NOW ⇒ การจอง HOLD + hold ผูกการจอง ACTIVE · เตียง HELD จนรับเงิน ⇒ SOLD ผูก SEAT | C-2 C-3 C-4 C-14 |
| 3 | ปิด `SLOT_CLOSED BERTH_CHANNEL_CLOSED` ไม่มีการเขียน: BERTH (รวม unitIds ครบห้อง · M3) · เตียงเสริม · extraBerthPaxTypeId/berthSex/confirmShare (ยอม VALIDATION ของสคีมาด้วย) · LIFF · EMBED · POS · AGENT · placeHold ตรงของ PUBLIC · ขั้น 1 ไม่แตะ `TripUnit`/`VesselCabin`/`VesselBerth` | C-6…C-13 |
| 4 | PUBLIC + linkId + เตียง ⇒ `VALIDATION BERTH_LINK_NOT_READY` (quote · hold) · staffCode ผ่าน · ทัวร์ไม่ได้เหตุนี้ | L-1…L-4 |
| 5 | X31 50% ของ 21 = 11 · ตะกร้าแรกได้แม้เกิน · prior ในตะกร้า · STAFF ไม่นับ · hold หมดเวลาไม่นับ · `retryAfterSec` 1…900 · ไม่มีการเขียน · พร้อมกัน 10 เครื่อง held ≤ 11 | K-1…K-7 |
| 6 | PUBLIC REHOLD ⇒ `VALIDATION fields [onExpired]` · หมดเวลา ⇒ `HOLD_EXPIRED` ไม่มีการจอง เตียง FREE · ถือใหม่ได้ · ยืนยันซ้ำคำขอเดิม ⇒ ผลเดิม | R-1…R-4 |
| 7 | `BERTH_TAKEN` ของ PUBLIC ไม่มี `status`/`unitIds` | C-5 X-1 |
| ค่าตรึงจากฐาน | quote LIFF/EMBED/POS/AGENT = 3 คำสั่ง `[false, SLOT_CLOSED, BERTH_CHANNEL_CLOSED]` · ทัวร์ PUBLIC quote 14 · hold 48 · STAFF hold เหมาเคบิน 49 | C-10 C-11 C-12 C-16 N-1 N-2 |

## เงิน (ตรึงจากการไล่โค้ด + พิสูจน์ทาง STAFF บนฐาน)
- M-1 งวด + วันครบ 16:59Z ของ (localDate − 60 วัน) · M-2 ปัดครึ่งขึ้น 6,580,002 × 30% = 1,974,001 · M-3 ภายใน 60 วัน ⇒ BALANCE เดียว · M-4 snapshot ไม่เปลี่ยนเมื่อแก้ T13/ราคา
- M-5 รับเงินช้า D1+D2 · D2 ถูกถือ ⇒ REFUND SOLD_OUT · D1 FREE · RECEIVED 1 · QUOTED
- **M-6 AUTO_RELEASE**: `runPaymentDue` หลังวันครบ ⇒ งวด OVERDUE + คำขอคืน 1 แถว · **เตียงยัง SOLD** · บันทึกโอนคืน ⇒ FREE (ผ่านบนฐานทาง STAFF — "เคบินกลับ FREE ทันทีเมื่อเลยกำหนด" ไม่จริง)
- M-7 จ่ายเกิน OVERPAYMENT · อ้างอิงซ้ำ REFERENCE_ALREADY_USED · แถวเงินเดียว

## แข่งกัน (ตัวขวางถือ 1a · ยืนยันผู้รอด้วย `pg_stat_activity` ก่อนปล่อย)
X-1 PUBLIC 50 คำขอเคบินเดียว ⇒ 1 · X-2/X-3 PUBLIC ∥ STAFF สองลำดับ ⇒ 1 ได้ อีกฝ่าย BERTH_TAKEN · X-4 PUBLIC ∥ รับเงินช้า ⇒ ไม่มีทั้งคู่ได้ ไม่มี INTEGRITY · X-5 (M7) ยืนยัน ∥ ตัวกวาด ⇒ ยืนยันได้แล้วถูกกวาด (ยังไม่จ่าย) หรือ HOLD_EXPIRED · เตียง FREE ทั้งสองทาง · ไม่มี THROW/ข้อผิดดิบ · X-6 คนละเคบินได้ทั้งคู่ · K-7 10 เครื่องพร้อมกัน · I-1…I-6 ท้ายทุกข้อ

## ตัวกลายพันธุ์ที่ตั้งใจจับ (14 · รายละเอียดในหัวไฟล์ MU-1…MU-14)
PUBLIC ทุก mode · ทุกช่อง · mode จากคำขอ · ไม่ตรวจเตียงเสริม/เพศ · ขั้น 1 หลังตัวแก้เตียง · ไม่ปฏิเสธ linkId · ข้ามเพดาน · prior 0 · นับ STAFF · BERTH_TAKEN รั่ว · placeHold เปิด · REHOLD เปิด · นับ hold หมดเวลา · ข้ามร้าน

## ข้อที่ยังไม่แน่ใจในสัญญา (ผู้คุมตัดสินถ้าแย้ง)
1. รหัสของ M4 (extraBerthPaxTypeId/berthSex/confirmShare บน PUBLIC): ข้อสอบรับทั้ง `SLOT_CLOSED BERTH_CHANNEL_CLOSED` และ `VALIDATION` (สคีมาอาจตัดก่อน) — เตียงเสริม (unitIds) ตรึง `BERTH_CHANNEL_CLOSED` เคร่ง
2. รหัส M5 `BERTH_LINK_NOT_READY` เป็นชื่อที่ใบตั้ง (ผู้คุมไม่ได้ระบุ) · ถ้าต้องการชื่ออื่น = ORACLE-EDIT 2 จุด
3. AGENT quote ในข้อสอบใช้บัญชีเอเจนซี่ปลอม — วันนี้ได้ `BERTH_CHANNEL_CLOSED` ใน 3 คำสั่ง (ปิดก่อนอ่านบัญชี) · ถ้าผู้สร้างย้ายด่านแล้วได้ NOT_FOUND ก่อน = แดง C-12 (ตั้งใจ: "ผลเท่าเดิมทุกบิต")
4. ค่าตรึงจำนวน SQL (14/48/49) วัดบนฐาน QC เลนนี้หลังอุ่น — ถ้าฐานขยับ (รวมใบอื่น) ก่อนด่าน ผู้คุมวัดใหม่บนฐานใหม่ก่อนตัดสินว่าแดงเพราะ a1a
5. X-5: ไม่บังคับผู้ชนะ · ข้อสอบไม่บังคับให้เกิด 40P01 (ยอมรับถ้าลองใหม่สำเร็จ) — จับได้เฉพาะ "ผลสุดท้ายผิด/ข้อผิดดิบรั่ว"
6. K-4 พึ่งให้ตะกร้าสองบรรทัดเหมาเคบินประเภทเดียวกันบนรอบเดียวผ่าน quote ได้ (ผ่านบนฐานทาง STAFF) — ถ้า a1a ปิดรูปนี้สำหรับ PUBLIC ต้องแจ้ง (เปลี่ยนสัญญา Q8)
