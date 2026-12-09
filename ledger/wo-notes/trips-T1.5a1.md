# บันทึกงาน T1.5 รอบ a1 — migration + สิทธิ์ + เช็กอิน/ยกเลิกเช็กอิน + ลิงก์ทีมงาน + บันทึกไกด์

> 9 ธ.ค. 2569 · ผู้สร้าง a1 · กิ่ง `wip/trips-t1.5` · ใบ `ledger/trips-briefs/T1.5.md` (+ มติผู้คุม รอบ 1–3) · ข้อสอบ `scripts/qc-trips-t1.5a1.mts` (ไม่แก้)
> ไม่มีแถวเงิน · ไม่เปลี่ยนสถานะการจอง · ไม่มีปิดทริป · ไม่มีจอ/route หน้าเว็บ · ไม่แตะ `src/proxy.ts`

## สิ่งที่ทำ
- **migration** `prisma/migrations/20270207000000_trips_t15/` (`migration.sql` + `down.sql` ไม่รันอัตโนมัติ)
  - ตารางใหม่ 5: `TripDepartureClose` (unique (tenantId, departureId) · `noShowFixUntil` NOT NULL · ดัชนี (tenantId, noShowFixUntil)) · `TripCheckinEvent` (unique (tenantId, departureId, actorRef, eventKey) · ดัชนี bookingId · (departureId, receivedAt)) · `TripCrewLink` (tokenHash unique hex 64) · `TripPickupEvent` · `TripCrewReport` (มติรอบ 3 D2)
  - `TripBooking` + `checkedInPax` `checkinEpoch` (int NOT NULL DEFAULT 0 · CHECK ≥ 0) + `checkinAt` + `closedOutAt` (nullable · มติรอบ 4 ข้อ 6 · ไม่มีโค้ดเขียนในรอบ a1) · `AgentCommission` + `earnedSatang` `earnedVatSatang` (CHECK cast bigint · EARNED ⇒ earnedSatang ∧ earnedAt)
  - CHECK `TripMoneyEvent_tender_check` ขยายเพิ่ม `NONE` (OQ183) — `TRIP_TENDERS` ไม่แตะ (NB-2/NB-3 เขียว)
- schema: `trips.prisma` (5 model + 3 คอลัมน์) · `agency.prisma` (2 คอลัมน์) · `core/scope.ts` 5 ตาราง = unit
- สิทธิ์ใหม่ 4 (`core/permissions.ts` บล็อก T1.5) · ค่าตั้ง `trips.ops.crewLinkHours` (int · U·P · 1–720 · ค่าเริ่ม 24 ทุกแม่แบบ)
- `trips/ops-core.ts` (บริสุทธิ์: zod · ตัดสินผลเหตุการณ์ · ป้ายค้างชำระ · ชื่อย่อ · อายุลิงก์) · `trips/ops.ts` (เช็กอิน/ยกเลิก/รายชื่อ/บันทึกไกด์) · `trips/crew.ts` (ลิงก์ทีมงาน) · `platform/trips-crew.ts` (คุกกี้ · จำกัดอัตรา · QR · digest) · facade `trips/index.ts` บล็อก T1.5a1
- ข้อความรหัสปฏิเสธ ไทย/อังกฤษ: `src/messages/{th,en}/trips.json` คีย์ `ops.errors` `ops.reasons` (ไม่มีชื่อโดเมน)

## การตัดสินใจที่ใบไม่ได้กำหนด
1. **ลำดับล็อกเช็กอิน**: 1a `TripDeparture FOR SHARE` → 2b การจองเรียง id `FOR UPDATE` → INSERT เหตุการณ์ (`ON CONFLICT DO NOTHING`) → UPDATE การจอง — FOR SHARE ทำให้ปิดทริปของ a2 (ถือรอบ FOR UPDATE) รอเช็กอินที่ค้างอยู่และเห็นค่าล่าสุด (ปิดช่อง B2 ฝั่งเช็กอิน) · ไม่ขยับ `TripBooking.version` (เช็กอินไม่ใช่การเปลี่ยนสถานะ — ไม่ทำให้ CAS ของเส้นเงินพลาด)
2. **bookingId ของแถวเหตุการณ์ว่างได้**: เหตุการณ์ที่ปฏิเสธเพราะไม่ใช่การจองของรอบนี้ (ไม่พบ/ร้านอื่น/หน่วยอื่น/รอบอื่น/QR ปลอม) จดแถว (ตาม SN-4 "ทุกเหตุการณ์ถูกจด") แต่ไม่จดเลขการจองนอกรอบ · CHECK `TripCheckinEvent_applied_check`: APPLIED ⇒ bookingId ไม่ว่าง
3. **คอลัมน์ `TripCheckinEvent.epoch`** (นอกใบ): เก็บ epoch ที่เครื่องส่ง ให้ตรวจย้อนหลังว่าแถว STALE_EPOCH มาจากรุ่นไหน
4. **epoch มากกว่าของเซิร์ฟเวอร์** ⇒ `REJECTED BAD_EPOCH` · คีย์ UNDO เดิมของการจองเดิม ⇒ ok `replayed:true` (ไม่เพิ่ม epoch) · คีย์เดิมแต่เป็นเหตุการณ์อื่น ⇒ VALIDATION `KEY_USED`
5. **ยกเลิกเช็กอินที่ไม่สำเร็จไม่จดแถว** (STALE/NOT_LOWER/ปิดแล้ว) — แถว UNDO มีเฉพาะ APPLIED
6. **ป้ายค้างชำระ** `unpaid` = สถานะ CONFIRMED/PART_PAID ∧ (gross − ส่วนลด − ส่วนลดเอเจนซี่ − paid) > 0 ∧ ร้านเก็บเงิน (collectMode ≠ AGENT · มติรอบ 2 ข้อ 8)
7. **รายชื่อ (ลิงก์ + พนักงาน)**: การจอง CONFIRMED/PART_PAID/PAID ที่ไม่มีคำขอคืนเงินเปิด · ชื่อย่อ = คำแรก + อักษรแรกของคำที่สอง + "." (ข้อมูลผู้จองถูกลบ ⇒ null) · ที่นั่ง + ป้ายประเภทคน · `checkedInPax` `checkinEpoch` · `docsIncomplete` = ผู้เดินทางที่มีชื่อ < ที่นั่ง หรือมีแบบฟอร์ม PENDING/NEEDS_FIX · `unpaid` · **จุดรับ = ชื่อสถานที่ + เวลา** (มติรอบ 3 D1 · จาก `pickupFactsOf` ของ T1.8a · ไม่มีหมายเหตุ/เลขห้อง) · หัว VM: ชื่อสินค้า · วันที่ · เวลา · รอบยกเลิก? · `closedAt` · ชื่อร้าน · X18 `offlineCheckin` · `otherDay` (D4) · ลิงก์คนขับ = เฉพาะการจองบนรถของตัวเอง
8. **ลิงก์ใช้ไม่ได้**: รหัส `LINK_GONE` (details.reason `EXPIRED|REVOKED|CANCELLED`) · `UNAUTHORIZED` (reason `INVALID`) — ตามรหัสของข้อสอบ + เหตุแยกให้จอรอบ b (12b-guide §5) · `OTHER_DAY` ไม่ใช่ผลพลาด (ธง `otherDay` ใน VM · D4 ไม่บล็อก)
9. **คุกกี้ (session)** = `cs1.<crewLinkId>.<HMAC-SHA256(SESSION_SECRET, ร้าน+ลิงก์) base64url>` · ชื่อ `trips_crew` · httpOnly · Secure · SameSite=Lax · path `/crew/<shop>` · expires = expiresAt ของลิงก์ · ทุกคำขออ่านแถวลิงก์สด (เพิกถอนมีผลทันที) · ไม่มีกุญแจ ⇒ ปิด (UNAUTHORIZED)
10. **จำกัดอัตรา**: `CREW_RATE_PER_MIN = 60` ต่อ clientKey ต่อนาที (ถัง `trips:crew:<clientKey>` · นับทุกคำขอฝั่งลิงก์ แลก/รายชื่อ/ส่ง/บันทึก) — ข้อสอบเจอ RATE_LIMITED ที่ครั้งที่ 61
11. **ลิงก์ DRIVER** ต้องมี `vehicleRunId` ของรอบนี้ (GUIDE ห้ามมี) · รอบยกเลิกแล้วออกลิงก์ไม่ได้ · ลิงก์ที่จะหมดอายุทันที ⇒ STATE_CONFLICT `LINK_WOULD_EXPIRE`
12. **บันทึกไกด์ (D2)**: `TripCrewReport` ตัวเลข มา/ไม่มา/คนที่มา/คนที่คาด คิดที่เซิร์ฟเวอร์ ณ เวลาส่ง · ข้อความ ≤ 500 ตัวอักษร (ลบอักขระควบคุม) · มีเบอร์/อีเมล ⇒ VALIDATION `NOTE_HAS_CONTACT` (ตัวตรวจ `consentNoteHasPii` เดิม) · ไม่เข้า audit/log · ทางลิงก์ = `platform/trips-crew.submitCrewReport` (ถังอัตราเดียวกัน) · ทางพนักงาน = facade `submitCrewReport` (สิทธิ์ trips.ops.checkin) · ร้านอ่าน `latestCrewReport` (สิทธิ์ departure.view|ops.checkin|trip.close)
13. **ลิงก์ฝั่งร้าน audit**: `trips.crew_link.issue` / `trips.crew_link.revoke` actorType USER targetId = crewLinkId (ไม่มีโทเค็น) · ฝั่งลิงก์ไม่มี audit (แถวเหตุการณ์คือหลักฐาน · actorRef = crewLinkId)

## ข้อสอบที่เห็นว่าผิด
- **MG-7** แดงเพราะฟิกซ์เจอร์ ไม่ใช่ CHECK ใหม่: `cm()` ไม่ใส่ `whtSatang` ⇒ ชน CHECK เดิม `AgentCommission_wht_check` (`whtSatang IS NOT NULL OR whtMode = 'M50_1'` · A1.x) ทุกแถว (ได้ 23514 ทั้ง 10) · ทดลองแถวเดียวกัน + `whtSatang: 0` ใน savepoint ได้ `["","",23514×6,"",""]` ตรงค่าคาดทุกตัว (ชื่อ constraint ถูกตัว) ⇒ เสนอ ORACLE-EDIT: เติม `whtSatang: 0` ใน `cm()` ของ MG-7

## ชุดเพื่อนบ้านที่ต้อง ORACLE-EDIT (ของใหม่โดยชอบ)
- **qc-trips-t0.1** 93/96: **C-3** (ชุดค่า CHECK `TripMoneyEvent.tender` ตรึงชุดเดิม — ได้เพิ่ม NONE ตาม OQ183) · **R-2** (มีคีย์ trips เกิน: `trips.ops.crewLinkHours`) · **F-2** (ฟอร์มชั้น PRODUCT มีคีย์ที่รายการฝังไม่รู้จักว่ามีชั้นสินค้า: `trips.ops.crewLinkHours` — ใบกำหนด U·P) — ต้องเพิ่มคีย์ในรายการฝัง + TRIPS-DEFAULTS และเพิ่ม NONE ในชุดคาดของ C-3

## หมายเหตุ migration บนฐานเลน l3
- ฐาน QC เลน l3 ลง `20270207000000_trips_t15` ไปก่อนมติรอบ 4 · คอลัมน์ `closedOutAt` ที่เพิ่มในไฟล์เดียวกันภายหลังลงฐานเลนด้วยคำสั่งเดียวกับในไฟล์ (`ADD COLUMN IF NOT EXISTS`) — ไม่แตะแถว `_prisma_migrations` (checksum ของแถวเดิมเป็นของไฟล์ก่อนเพิ่มคอลัมน์ · `migrate status` = up to date) · ฐานอื่น/หลัก/prod ลงทั้งไฟล์ตามปกติ

## หนี้
- `listCrewLinks` คืน `createdById` ไม่ใช่ชื่อผู้ออก (12b-guide §5 อยากได้ชื่อ) — รอบ b เติมจาก membership ได้
- `docsIncomplete` เป็นเกณฑ์อย่างง่าย (ไม่ใช้ `manifestDocState` ทั้งชุด) — ถ้าจอรอบ b ต้องตรงกับใบรายชื่อทุกกรณี ให้เปลี่ยนไปใช้ตัวช่วยเดียวกัน
- X18 `offlineCheckin` คุมได้เฉพาะจอ (มติรอบ 2 ข้อ ข) — VM ส่งค่าให้จอแล้ว
- QR วอเชอร์เป็น bearer คงที่ (MINOR 14 ยอมรับ) · เช็กอินไม่ใช่หลักฐานตัวตน
- t0.1: คีย์ค่าตั้งใหม่ `trips.ops.crewLinkHours` ยังไม่อยู่ใน `ledger/TRIPS-DEFAULTS.md` (ไม่แก้เอกสารเอง — ผู้คุมตัดสินพร้อม ORACLE-EDIT ของ t0.1)
- รายชื่อเพดาน 500 การจอง/รอบ (`ROSTER_CAP`)

## คิวรีตรวจก่อนลงฐานจริง (ผู้คุมรัน: ฐาน QC ทุกเลน + ฐานหลัก + prod · คาดทุกตัว 0)
```sql
SELECT count(*) FROM "TripBooking" WHERE status IN ('TRAVELLED','NO_SHOW');
SELECT count(*) FROM "TripMoneyEvent" WHERE kind = 'REVENUE_RECOGNISED';
SELECT count(*) FROM "TripCheckin";
SELECT count(*) FROM "AgentCommission" WHERE status NOT IN ('PENDING','VOID');   -- CHECK earned_check ลงไม่ได้ถ้ามีแถว EARNED
SELECT count(*) FROM "AgentCommission" WHERE "earnedAt" IS NOT NULL;
SELECT count(*) FROM "TripMoneyEvent" WHERE tender NOT IN ('CASH','PROMPTPAY','TRANSFER','CARD','AGENCY');
```
- ฐาน QC เลน l3 (ep-red-cake): MG-13 ได้ `{"tn":0,"rr":0,"ea":0}` · migrate deploy ผ่าน
