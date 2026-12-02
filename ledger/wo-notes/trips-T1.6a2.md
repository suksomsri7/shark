# T1.6a2 — ร้านบันทึก "ย้ายรอบ" ให้การจองบนรอบที่ร้านยกเลิก (ต้องมีความยินยอม) · บันทึกผู้สร้าง

- ใบ `ledger/trips-briefs/T1.6.md` §4.2 §5.2 §9 [a2] + มติ a2-1 (A1–A10) + a2-2 (C1–C7) · ข้อสอบ `scripts/qc-trips-t1.6.mts` กลุ่ม MV (25 ข้อ) · ทรี l1 กิ่ง `wip/trips-t1.6a2` ฐาน d16786da8
- ไม่มี migration · เงินไม่ขยับ (ไม่มี TripMoneyEvent) · ไม่มีข้อมูลบุคคลใน audit/payload (consent เต็มอยู่ในแถวผลเท่านั้น)

## ที่ทำ (ตามไฟล์)
- `snapshot.ts` `rebaseSnapshotTravel(snap, target, now, balanceDueAt, paidIdx?)` (บริสุทธิ์ · import `addDaysYmd`/`localToUtc` จาก departures-core · ไม่ใช้ pricing-core): ผังต่าง ⇒ `MOVE_TARGET_INVALID` · แก้ `travel.localDate/startsAt` (คง tz) · `refs.slotId` · `paymentSchedule[i].dueAt` ของงวดที่ไม่อยู่ใน paidIdx (งวด PAID คงเดิม · C2) · วันครบ = balanceDueAt ที่ร้านกรอก (ต้องอยู่ใน [now + max(X11, 24 ชม.), เวลาเริ่ม] ไม่งั้น `BALANCE_DUE_AT_INVALID`) หรือ `min(max(สูตร balanceDueDaysBefore 23:59 เวลาร้าน, now + max(X11, 24 ชม.)), เวลาเริ่ม)` (C7 ไม่ปัดสิ้นวัน) · คง at/quote/policy/lines/totals/booker/ladder/promo ทั้งหมด
- `booking.ts` `moveCancelledBookingInTx(tx, c, g, policies, input)`: advisory การจอง (คลาสเดียวกับ change) → `moveCoreTx` (สินค้า FOR SHARE → สองรอบเรียง id · ctx ช่องทาง COUNTER) → การจอง FOR UPDATE (รุ่น/สถานะขายแล้ว/รอบต้นทาง) → `rebaseSnapshotTravel` → UPDATE การจอง (version+1 · departureId · travelDate · policySnapshot) → `TripBookingItem.departureId` ของแถว active → `retimeTripDuesInTx` (ยอดเดิม · dueAt ใหม่ · OVERDUE ที่ยังไม่เลยกำหนดใหม่ + X11 ⇒ OPEN) · คืน version/สถานะ/วันครบ/sha256 snapshot เดิม (ตัด booker แบบ change)
- `cancel-departure-core.ts` `moveTargetProblemOf(src, target, now, x16)` · `consentNoteHasPii` · `instantOf` (ISO มีเขตเวลา หรือ datetime-local เวลาหน่วย)
- `cancel-departure.ts`:
  - `resolveCancelledBooking` MOVE: ตรวจรูป (ปลายทาง · consent `{channel, at ≤ now, note 3–300, evidenceRef?}` · `CONSENT_NOTE_PII` · AGENT เฉพาะการจองเอเจนซี่ · balanceDueAt) → คีย์ (bodyHash รวมปลายทาง + consent ที่ทำให้เป็นรูปเดียว + วันครบ · A3) → replay หาแถวผลจากรอบต้นทางที่จดใน audit → **รุ่นผิด ⇒ STATE_CONFLICT ก่อนรหัสอื่น (C3)** → ด่านร่วมเดิม (NOT_CANCELLED_BY_SHOP · AGENCY_NOT_ENABLED · CHOICE_ALREADY_MADE · REASON_REQUIRED) → `moveChosen`
  - `moveChosen`: MOVE_DATE ∈ cancelOptions (`MOVE_NOT_OFFERED`) → คำขอคืนเปิดทุกชนิด ⇒ `REFUND_IN_PROGRESS` (A4) → ปลายทาง (`moveTargetsOf` + `moveTargetProblemOf`) → ตรวจวันครบก่อน (rebase) → tx: `moveCancelledBookingInTx` → แถวผล FOR UPDATE ยัง PENDING + ไม่มีคำขอเปิด → แถวผล MOVED (by STAFF · consent เต็ม + `balanceDueAt` ที่ใช้จริง) → อีเวนต์ `cancel_choice_made` (choice MOVE · targetDepartureId) + `trips.booking.changed` → audit `trips.booking.cancel_choice` (after: MOVE · รอบเดิม/ใหม่ · version · ที่นั่ง · เงินที่ย้าย · consentChannel · balanceDueAt · snapshotSha256Before · idemKeyHash · bodyHash / before: รอบเดิม · version · สถานะ) · ตัวนับปิด/ยกเลิกระหว่างทาง (SLOT_CLOSED/CUTOFF_PASSED) ⇒ MOVE_TARGET_INVALID · SOLD_OUT ส่งต่อ
  - ตัวโหลดรอบปลายทาง `moveTargetsOf` (รอบเดียว/รายการ ≤ 12 · ปิดรับ COUNTER จาก `blockOf` + ค่าตั้งของรอบ) · `moveOptionsOf` (ลิ้นชัก: ปลายทางที่ใช้ได้ + ราคารอบปลายทางจาก `quoteTrips` ตามจำนวนคนเดิม ไม่รวมของเสริม · A9) · `bookingCancelChoiceOf` เพิ่ม `move` (pending ∧ MOVE_DATE ∧ booking.edit ∧ ไม่ใช่เอเจนซี่ที่มีเงิน)
- `cancel-departure-actions.ts`: ช่องใหม่ C5 (`targetDepartureId consentChannel consentAt consentNote consentEvidenceRef balanceDueAt`) ⇒ consent ของบริการ · action ไม่สร้างเวลา
- `money.ts` (C1): `movedByShopOf` · `markTripDueOverdue` การจองที่มีแถวผล MOVED ⇒ action NOTIFY_SHOP · `retryTripAutoRelease` ⇒ ไม่ยื่น · `emitDueReminders` กุญแจของการจองที่ย้ายแล้ว = `<dueId>:<d>:<dueAt ISO>` (การจองอื่นคงคีย์เดิม — t0.7 JB-2 ตรึงไว้)
- `pdpa.ts` (C1): `onBookerPartyErased` ล้าง `consent.note` + `consent.evidenceRef` ของแถวผลของการจองของผู้จองนั้น (รวม Party ที่ถูกรวม)
- จอ: `DepartureCancelMove.tsx` (ใหม่ · ฟอร์ม `trips-bk-resolve-move`) · `DepartureCancel.tsx` (การ์ด "ย้ายแล้ว {b}" เฉพาะ > 0 · ช่องเหตุผลเอเจนซี่แสดงเมื่อมีฟอร์มย้าย) · ข้อความ th/en `depCancel.statusMoved` + `depCancel.move.*`

## จุดเบี่ยงจากใบ
1. `rebaseSnapshotTravel` มีอาร์กิวเมนต์ที่ 5 `paidIdx` (ลำดับงวดที่จ่ายครบ) — snapshot ไม่รู้ว่างวดไหนจ่ายแล้ว (C2 ต้องไม่แตะงวด PAID) · ค่าเริ่ม = ว่าง
2. `jobs.ts` ไม่แตะ — ทั้ง A2 (ไม่ AUTO_RELEASE) และกุญแจเตือนทำใน money.ts (ที่เดียวที่ตัดสิน · ทางอื่นที่เรียก markTripDueOverdue ได้รั้วด้วย)
3. ปุ่มย้ายในลิ้นชักต้องรู้สิทธิ์ `booking.edit` แต่ `booking-screens.ts` ไม่อยู่ในงบ a2 ⇒ `bookingCancelChoiceOf` ใช้ `g.can` / `g.actorUserId` ของ gate ที่ booking-screens ส่งมาทั้งก้อนอยู่แล้ว (ขยายชนิดพารามิเตอร์ · ไม่แก้ booking-screens)
4. รหัส: ปลายทางใช้ไม่ได้ = `VALIDATION` + reason `MOVE_TARGET_INVALID` · ทางเลือกไม่อยู่ใน cancelOptions = `VALIDATION MOVE_NOT_OFFERED` · ที่ไม่พอ = code `SOLD_OUT` · วันครบผิดช่วง = `VALIDATION BALANCE_DUE_AT_INVALID`
5. ราคาเทียบในลิ้นชัก (A9) = `quoteTrips` ของรอบปลายทางด้วยจำนวนคนตามแถว SEAT เดิม ไม่รวมของเสริม (ข้อความบนจอบอกตรง ๆ) · การจองที่มีเตียง/เคบิน ⇒ ไม่แสดงราคา
6. `evidenceRef` ไม่ผ่านตัวตรวจเบอร์/อีเมล (เลขอ้างอิงธนาคาร/แชตยาวเกิน 9 หลักได้) — ตรวจเฉพาะ note ตาม A6
7. X16 ไม่ได้จดใน snapshot ⇒ ย้ายไม่ได้ (MOVE_TARGET_INVALID · ไม่ตกไปอ่านค่าตั้งสด)

## หนี้
- `purgeTripPersonalDataForUnit` (ล้างข้อมูล EXPIRED) ไม่ล้าง consent.note — การจองที่ย้ายแล้วไม่ใช่ EXPIRED (ปกติ) · ถ้าต้องการให้ครอบคลุมทุกทางลบ ต้องเพิ่มในใบถัดไป
- ราคาเทียบในลิ้นชักไม่รวมของเสริม/รถรับส่ง (ข้อ 5)
- testid ใหม่ (`trips-bk-resolve-move` · `trips-bk-resolve-move-none`) ยังไม่อยู่ใน `scripts/trips-ui-inventory.json` (a1 ก็ไม่ได้เพิ่ม)
- ยังไม่ได้ลองบนเบราว์เซอร์ (ภาพ 1440/390 th/en · กดจริง: ย้ายแล้วรัน runPaymentDue)

## งบ (เทียบ merge-base(HEAD, session/trips) = 3fd817c97)
cancel-departure.ts +153/−9 (+240/−12) · cancel-departure-core.ts +25/−0 (+50/−4) · cancel-departure-actions.ts +6/−2 (+10/−2) · DepartureCancel*.tsx +104/−1 (+120/−6 · DepartureCancelMove.tsx ใหม่ 100) · booking.ts +31/−0 (+35/−0) · snapshot.ts +22/−0 (+25/−0) · th +20/−1 · en +20/−1 (+30/−2) · money.ts +11/−1 (C1 +25 · ลบ 1 = บรรทัดกุญแจเตือน) · pdpa.ts +9/−0 (C1 +15) · jobs.ts 0 · refund.ts 0 · index.ts 0 · ไม่มี migration

## ผลรัน (ครั้งสุดท้าย · หลัง 9925eb559)
- `qc-trips-t1.6` **112/116** (a1 90/91 · a2 22/25) — PC 9/9 · S 10/11 · P 5/5 · CD 16/16 · GD 6/6 · RF 13/13 · NM 11/11 · MV 22/25 · RC 3/3 · AC 4/4 · PG 10/10 · PM 3/3
  - งบ (รอผู้เขียนข้อสอบเพิ่ม C1 ในตัวช่วยเลน): **S-3** (pdpa.ts "ต้องห้าม") · **MV-1** (money.ts · pdpa.ts "นอกตาราง a2")
  - **ข้อสอบน่าจะผิด MV-4** (ข้อย่อยสุดท้าย "กุญแจเตือน 1 วัน"): `tripsMsgKey` (notify-core.ts:28–34 · ของ T1.8) รับ id เฉพาะ `^[a-z0-9_-]{1,64}$` และ**แปลงตัวเลขเป็นตัวอักษร** (`keyId` 0–9 → A–J) ⇒ (ก) id รอบของฟิกซ์เจอร์ `rid("T")` = `t16qc_T_…` มีตัวพิมพ์ใหญ่ ⇒ คืน null ("กุญแจเตือน 1 วัน null") (ข) ต่อให้ id ถูกรูป กุญแจก็ไม่มีทางมี `D("T")` หรือ `"2027-04-21"` ดิบ ๆ อยู่ข้างใน · ส่วนของใบในข้อนี้ผ่านหมด (daysBefore 0→1 · cancelChoice null · quoteBookSelfCancel เปิด · TripBooking.departureId/travelDate = รอบใหม่ ซึ่งเป็นอินพุตของกุญแจ)
  - **ข้อสอบน่าจะผิด MV-12**: ข้อตรวจ `movedProblems(Wp1, …, p1)` รันหลังย้าย Wp2 ออกจากรอบ W เดียวกันแล้ว ⇒ sold ของ W 2→0 แต่ข้อสอบคาด 2−1 = 1 ("ที่นั่ง ต้นทาง 2→0 ปลายทาง 0→1 (qty 1)") · ส่วนตัดสินของ X16 (−102/+91 ปฏิเสธไม่เขียน · +90 · −87 ผ่าน) ผ่าน
- `qc-trips-w1.4b` 129/132 — S-1 S-3 (pdpa.ts นอกขอบเขต) · S-4 (money.ts ก้อนที่ไม่มีป้าย W1.4b — ของ a2) = งบ/ขอบเขต C1 ทั้งหมด
- `qc-trips-t1.8` 107/108 — S-1 (money.ts · pdpa.ts นอกขอบเขต §3 ของ T1.8) = งบ C1
- `qc-trips-t1.3` 124/124
- typecheck (ครั้งเดียว) สะอาด exit 0 · fitness 54/54 (CRITICAL 0 MAJOR 0 MINOR 0)
