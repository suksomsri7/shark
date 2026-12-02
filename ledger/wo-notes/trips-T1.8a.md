# wo-notes — TRIPS T1.8a (ข้อความถึงลูกค้าทริป · ยืนยัน · เตือนวันก่อนเดินทาง · งวดจ่าย)

ทรี `shark-trips-l1` · กิ่ง `wip/trips-t1.8` (r1 ฐาน 682f2d94f · r2 ฐาน 76dd7460e) · ไม่ push/build · ฐาน QC ของเลนผ่าน `scripts/qc-trips.sh` เท่านั้น

## ไฟล์ (+/− เทียบงบ §3 · ตัวเลขของ r1 · ของ r2 ดูหัวข้อ "รอบ 2")
| ไฟล์ | +/− | งบ |
|---|---|---|
| `src/lib/platform/notify-customer.ts` | +18/−3 (ทุกบรรทัดในรั้ว `// TRIPS T1.8 ▸ … ◂`) | +30/−4 |
| `src/lib/core/settings/defs/trips.ts` | +5/−4 | +8/−4 |
| `src/lib/modules/trips/notify-core.ts` (ใหม่) | +202 | +220 |
| `src/lib/modules/trips/notify.ts` (ใหม่) | +305 | +340 |
| `src/lib/modules/trips/jobs.ts` | +69/−1 | +140/−2 |
| `src/lib/modules/trips/manifest.ts` | +12 | +30/−2 |
| `src/lib/modules/trips/trips-settings.ts` | +9/−1 | +25/−2 |
| `src/lib/modules/trips/booking-screens.ts` | +6/−1 | +40/−2 |
| `src/lib/modules/trips/index.ts` | +4 | +8 |
| `src/lib/outbox-consumers.ts` | +2/−2 | +4/−2 |
| `src/lib/platform/minute-jobs.ts` | +7 | +8 |
| `src/components/trips/BookingDrawer.tsx` | +24 | +45/−2 |
| `src/components/trips/TripsMsgPreview.tsx` (ใหม่) | +70 | +90 |
| `src/components/trips/TripsSettings.tsx` | +3 | +15/−2 |
| `src/messages/{th,en}/trips.json` | +28 ต่อไฟล์ | +30 |

## การตัดสินใจ
- **ประตู (R8)**: 4 จุดในรั้ว — ชนิด input (`domain` + `scope` + `localized` + `standardText`) · ด่าน domain รับ "trips" · refs ใช้ `...(input.scope?.productId ? { productId } : {})` · หลังค่าตั้ง: `standardText` ⇒ แทนค่าแม่แบบด้วย `_fallback` (domain trips เท่านั้น) · ใน `deliver` หลังตัดสิน locale: ผู้รับ en + แม่แบบ en ไม่ว่าง ⇒ ทับ `a.vars` ด้วย `localized.en.vars` (missingVarsOf/renderTemplate ใช้ชุดเดียวกัน · R6). ผู้เรียกเดิมไม่ส่งช่องใหม่ ⇒ refs/SQL/พฤติกรรมเดิม
- (r1 · ชั้นหน่วยอย่างเดียว ⇒ แก้ใน r2 ตามมติ T2) งานเคยตัดหน่วยด้วยสวิตช์ชั้นหน่วย
- **ข้อเท็จจริงคิวรีเดียว** (`factsOf`): การจอง + สินค้า + รอบ + หน่วย TRIPS + ร้าน (ชื่อ/slug) + EXISTS คำขอคืนเงินเปิด (REQUESTED QUOTED APPROVED EXECUTING FAILED แบบ jobs.ts) + งวดสด (LEFT JOIN ด้วย dueId) — precheck หลัง claim ใช้ตัวเดียวกัน
- **ผู้ถูกลบ** = `bookerPartyId` null ∨ `piiPurgedAt` ∨ `policySnapshot.booker.erased` ⇒ BAD_STATE ก่อน claim / `SKIPPED_PRECHECK_ERASED` หลัง claim
- **ผู้รับ (R1 · D-2)**: ทาง ก = `ChatLinkCode` (TRIP_BOOKING · refId การจอง · usedAt ไม่ว่าง) JOIN `ChatContact` ด้วย SQL ดิบที่ใส่ tenantId เอง (ChatContact เป็น system-scoped — tenantDb ต้องมี systemId) · ผู้ติดต่อมี Party ≠ ผู้จอง (หลัง resolveCanonical ทั้งคู่) ⇒ ข้าม · ทาง ข เฉพาะ COUNTER/POS = `party.resolveCanonical(bookerPartyId)` ⇒ ส่ง `partyId` อย่างเดียว · ช่องทางอื่นทั้งหมด (WEB LIFF EMBED AGENT_* API CHAT_AI **และ IMPORT สำหรับเตือน**) = ทาง ก เท่านั้น
- **กุญแจ (R2)**: `keyId` แทน 0–9 ด้วย A–J · id นอก `[a-z0-9_-]{1,64}` ⇒ null ⇒ BAD_STATE · วันที่ผ่าน keyId เช่นกัน
- **ด่านแม่แบบตอนส่ง (R9)**: แม่แบบที่มีผล (ชั้นหน่วย·สินค้า) ไม่ผ่าน ⇒ ส่ง `standardText: true` + `logOps WARN` (ไม่มีข้อความแม่แบบใน log) · ลิ้นชักตัดสิน fallback ด้วยด่านเดียวกันกับแม่แบบที่มีผล ณ ตอนเปิด
- **จุดรับ** (`pickupFactsOf`) อ่านเฉพาะเตือนวันก่อนเดินทาง หรือเมื่อแม่แบบที่มีผลใช้ `{เวลารับ}`/`{จุดนัด}` (ประหยัดคิวรีของยืนยัน)
- **งาน** `trips.customerMessages` (jobs.ts): prisma ดิบอ่านหน่วย TRIPS ข้ามร้านอย่างเดียว · ค่าตั้งต่อร้านคิวรีเดียว (resolveSettingsMany) · หน่วยในเวลาเงียบ ⇒ ข้าม · เตือน: ขั้นใน notify.ts (`tripsReminderScan` หน้าละ 200 keyset · log IN คิวรีเดียวต่อหน้า) · ลองซ้ำ (`tripsRetryScan`): OutboxEvent ของร้าน 2 ชนิด createdAt ∈ [now−48ชม., now] ⇒ กุญแจตรงตัว ⇒ log IN ⇒ เรียกซ้ำเฉพาะ SKIPPED_QUIET / FAILED ที่ at ≤ now−60 นาที · ไม่มีแถว ⇒ ไม่เริ่มครั้งแรก
- consumer: `compose(no-op เดิม, onTripsNotifyEvent)` (lazy import · ไม่ throw)
- ค่าตั้ง: `msgEnabled()` ปิดทุกชนิดทุกแม่แบบ (R5 · `all(...)`) · `writeVia: "หน้า ตั้งค่าทัวร์ › ข้อความแจ้งเตือน"` ทั้ง `trips.msg.enabled` และ 10 แถว `trips.msg.<kind>` · ด่านบันทึก `saveTripsSettings` = `checkTripsMsgTemplate` กับ 3 ชนิด a (ชนิดอื่นไม่มีด่าน `{ลิงก์}` เพราะไม่ได้ส่งใน a)
- ผลของ `notifyTripBooking` เมื่อ precheck ปัดตก: `status = "SKIPPED_PRECHECK_<เหตุ>"` (ประตูคืน FAILED + precheckFailed) · QUOTA ⇒ `"QUOTA"`

## เบี่ยงจากใบ (และเหตุ)
1. **ช่องเพิ่มในประตู `standardText?: boolean`** (รับแล้ว มติ T1) (นอก 3 ช่องของ §4.10) — §4.7 ให้ "ตอนส่งใช้ค่าเริ่มของทะเบียน" แต่ประตูอ่านแม่แบบเอง ผู้เรียกจึงไม่มีทางสั่งให้ใช้ค่าเริ่มด้วย 3 ช่องเดิม · เพิ่มแบบเพิ่มล้วนในรั้ว · มีผลเฉพาะ `domain === "trips"` · ทางเลือกที่เล็กกว่าไม่มี (precheck ยับยั้งได้อย่างเดียว)
2. (รับเป็นหนี้ มติ T3 · r2 เพิ่มข้อความกำกับแล้ว) ตัวอย่างข้อความ `{ร้าน}` ใช้ `vm.unitName` (TripsSettingsVM ไม่มีชื่อร้าน และ screens.ts อยู่นอกขอบเขต) · ข้อความจริงใช้ `Tenant.name`
3. (รับ มติ T4) ตัวอย่างข้อความแก้ข้อความทดลองในกล่องของตัวเอง (ค่าเริ่ม = ค่าที่มีผลของฟอร์ม) — ฟอร์มกลาง `SettingsForm` ไม่ส่งค่าที่ยังไม่บันทึกออกมา และอยู่นอกขอบเขต
5. (รับ มติ T4) `notify-core.ts` import `getDef` จาก `core/settings/registry` (pure) เพื่อข้อความมาตรฐานของ `renderTripsPreview` · จอฝั่งเบราว์เซอร์ใช้ `tripsPreviewWith(…, field.templateValue)` (ทะเบียนฝั่งเบราว์เซอร์ว่าง)

## ข้อสอบ (r1)
- ข้อขัดของข้อสอบ/ฟิกซ์เจอร์ที่ r1 รายงาน (P-2 S-6 M-5 M-6 J-1/J-2 D-1/D-2) ผู้เขียนข้อสอบแก้แล้วใน 55c0da90a (ข้อสอบรอบ 2) · P-2 ตามมติ T5

## ORACLE-EDIT ที่คาด (ผู้คุม)
- `qc-trips-t0.1.mts:203` (+ R-11) ค่าเริ่ม T69 ปิด (D-3)

## ยังไม่ได้ตรวจ (r1)
- ภาพฉาก (ลิ้นชัก 1440/390 · ตัวอย่างข้อความ th/en) — ห้าม build/เปิดเซิร์ฟเวอร์
- เส้นเอเจนซี่ A32 (ค่าสดชั้น AGENT เมื่อ snapshot ไม่มี) — ข้อสอบไม่มีฟิกซ์เจอร์เอเจนซี่
- ขนาด bundle ฝั่งเบราว์เซอร์ของ TripsMsgPreview (ดึง core/settings/registry + legal ที่เป็น pure)
- lint (ไม่อยู่ในรายการที่สั่งรัน)

## สถานะ r1 (พัก 26 พ.ย. · ประวัติ)
- r1 เขียนครบ 5 ขั้น · tsc 0 · ข้อสอบรอบ 1 = 58/73 (แดงเป็นข้อขัดของข้อสอบ ซึ่งแก้แล้วใน 55c0da90a)
- ชุดถดถอย SVC ของ r1: r0.7 89/89 · b.9 57/62 (แดงเป็นข้อตรวจขอบเขตไฟล์ของใบ SVC) · ที่เหลือดู `scratchpad/t1.8a/svc-*.log` — r2 ไม่ได้รันซ้ำ

## รอบ 2 (30 พ.ย. · ผู้สร้าง r2 · มติรอบ 4 T2 T3)
### ไฟล์ (+/− ของ r2 เทียบ 76dd7460e · ยอดสะสมเทียบ merge-base `session/trips` · งบ)
| ไฟล์ | r2 | สะสม | งบ |
|---|---|---|---|
| `src/lib/modules/trips/jobs.ts` | +25/−8 | +86/−1 | +140/−2 (+40 มติ T2) = +180 |
| `src/lib/modules/trips/notify.ts` | +20/−11 | +314 | 340 (+30 มติ T2) = 370 |
| `src/components/trips/TripsMsgPreview.tsx` | +2 | +72 | +90 |
| `src/messages/{th,en}/trips.json` | +2/−1 ต่อไฟล์ | +29 ต่อไฟล์ | +30 |
ไม่แตะ `notify-customer.ts` · ไม่มี migration/คีย์ค่าตั้ง/คีย์สิทธิ์ใหม่ · ไม่แก้ข้อสอบ

### การตัดสินใจ
- **T2 อ่านค่าตั้งรวมต่อร้านต่อรอบงาน**: `prisma.tripProduct.findMany` (tenantId + หน่วย TRIPS ของร้าน · อ่านอย่างเดียว) 1 คิวรี ⇒ `resolveSettingsMany` **ครั้งเดียว** ด้วย refs = หน่วยทุกตัว + (หน่วย, สินค้า) ทุกตัว (เครื่องยนต์ = แถวค่าตั้ง 1 คิวรี + โปรไฟล์ 1 คิวรี) · รวมสินค้าทุกสถานะ (การจองของสินค้า ARCHIVED ยังต้องเตือน)
- ชนิดที่มีผล `kindsOf(unitId, productId?)` ใน jobs.ts: หน่วยในเวลาเงียบ (ของหน่วย · เดิม) ⇒ ไม่มี · ระบุสินค้า ⇒ ค่าชั้นสินค้า (ชนะ) · สินค้าที่ไม่รู้จัก (สร้างหลังอ่าน/การจองหาไม่เจอ) ⇒ ค่าชั้นหน่วย · ไม่ระบุสินค้า ⇒ ชนิดที่เปิดที่ใดที่หนึ่งในหน่วย (หน่วย ∪ สินค้า) ใช้ตัดก่อนสแกน
- **เตือน**: สแกนหน่วยเมื่อหน่วยหรือสินค้าอย่างน้อยหนึ่งตัวเปิด reminder1Day · `tripsReminderScan` รับ `productOn(productId)` และกรองแถว (select `productId` เพิ่มในคิวรีหน้าเดิม · ไม่มีคิวรีเพิ่ม) ⇒ การจองของสินค้าที่ปิดไม่ถูกเรียกประตูทั้งครั้งแรกและลองซ้ำ (แถว SKIPPED_QUIET/FAILED)
- **ลองซ้ำ confirmation/paymentDue**: ตัดก่อนด้วยชนิดของหน่วย (∪ สินค้า) ⇒ log IN (เดิม) ⇒ เฉพาะกุญแจที่ถึงเวลาลองซ้ำ อ่าน `productId` ของการจองเหล่านั้น **1 คิวรีต่อหน่วยที่มีงานลองซ้ำ** (`tenantDb(ctx).tripBooking.findMany id IN`) ⇒ ตัดสินด้วยค่าของสินค้าของการจอง · หน่วยไม่มีกุญแจถึงรอบ ⇒ ไม่มีคิวรีเพิ่ม
- หน่วยเปิดแต่สินค้าปิด ⇒ งานไม่เรียกประตู และ `notifyTripBooking` ยังตรวจชั้นสินค้าเอง (DISABLED) เหมือนเดิม
- คิวรีเพิ่มต่อร้านต่อรอบ: +1 (สินค้า) · resolveSettingsMany ยังครั้งเดียว · +1 ต่อหน่วยที่มีงานลองซ้ำ · PF-3 (≤ 4 คิวรีต่อหน่วยไม่มีงาน) ยังผ่าน
- **T3**: ใต้ตัวอย่างมี `settings.msgPreview.shopNote` "ตัวอย่าง — ข้อความจริงใช้ชื่อร้าน" / "Sample — the real message uses the shop name" (`data-testid="trips-msg-preview-shop-note"`)

### ผลรัน r2
- `qc-trips-t1.8` = **74/74** (`scratchpad/t1.8a/r2-t18.log`)
- typecheck = 0 error (`scratchpad/t1.8a/r2-tsc.log`)
- fitness = 54/54 · findings 0 (`scratchpad/t1.8a/r2-fitness.log`)

### ยังไม่ได้ตรวจ (r2)
- ข้อสอบไม่มีกรณี "หน่วยปิด · สินค้าเปิด" ของงาน (เตือน/ลองซ้ำ) และ "หน่วยเปิด · สินค้าปิด" ของงาน ⇒ พฤติกรรม T2 ตรวจด้วยการอ่านโค้ดเท่านั้น (เสนอผู้เขียนข้อสอบเพิ่ม)
- ร้านที่มีสินค้ามาก: refs ของ resolveSettingsMany = หน่วย + สินค้าทุกตัว ⇒ `OR` คู่ชั้นยาวตามจำนวนสินค้า (คิวรีเดียวแต่ใหญ่ขึ้น) · ไม่ได้วัด EXPLAIN
- ชุดถดถอย SVC/TRIPS อื่น · ภาพฉาก (ลิ้นชัก 1440/390 · ตัวอย่าง th/en + ข้อความกำกับ) · lint — ไม่อยู่ในรายการที่สั่งรัน
- เส้นเอเจนซี่ A32 (ค่าสดชั้น AGENT) — ข้อสอบไม่มีฟิกซ์เจอร์เอเจนซี่
- ขนาด bundle ฝั่งเบราว์เซอร์ของ TripsMsgPreview

## รอบ 3 (30 พ.ย. · ผู้สร้าง r3 · มติรอบ 5 V1–V10 · ฐาน ed361b680)
### ไฟล์ (+/− ของ r3 เทียบ ed361b680 · สะสมเทียบ merge-base effcf8120 · งบมติรอบ 5)
| ไฟล์ | r3 | สะสม | งบ |
|---|---|---|---|
| `src/lib/modules/trips/notify.ts` | +118/−46 | +386 | 420 |
| `src/lib/modules/trips/jobs.ts` | +8/−2 | +92/−1 | +210 |
| `src/lib/modules/trips/notify-core.ts` | +11/−2 | +211 | 240 |
| `src/lib/modules/trips/booking-screens.ts` | +3 | +9/−1 | +46 |
| `src/lib/platform/notify-customer.ts` | +2/−2 (ในรั้ว `TRIPS T1.8 ▸` บรรทัดเดียว) | +18/−3 | +31/−4 |
| `src/components/trips/BookingDrawer.tsx` | +2/−2 | +24 | +48 |
ไม่มี migration/คีย์ใหม่ · ไม่แก้ข้อสอบ · ไม่บีบหลายคำสั่งในบรรทัดเดียว (ฟังก์ชันยาวแยกพารามิเตอร์ต่อบรรทัด)

### การตัดสินใจต่อมติ
- **V1** `tripsRetryScan` แบ่งหน้า event ละ 1,000 แบบ keyset (createdAt, id) จนหมดช่วง 48 ชม. · ต่อหน้า: จัดกลุ่มต่อหน่วย ⇒ `retryUnit` (log IN · สินค้าของการจองที่ถึงรอบ 1 คิวรี · เรียกประตู) · `seen` ข้ามหน้า กันกุญแจซ้ำ · งบหมด ⇒ `more`
- **V2** หมุนร้านด้วย `floor(now / 15 นาที) % จำนวนร้าน` (`CUSTOMER_MESSAGES_EVERY_MIN = 15` = ความถี่ที่ลงทะเบียนใน minute-jobs)
- **V3** `shouldCall`: แถว `SENDING` ที่ `at` เก่ากว่า 2 นาที (= STALE_CLAIM_MS ของประตู) ⇒ เรียกประตู (ประตูยึดคืนเอง) — ใช้ทั้งงานเตือนและลองซ้ำ
- **V4** ประตูคืน `QUOTA` ⇒ `tripsReminderScan` คืน `quota: true` ทันที · jobs จดหน่วยใน `quotaUnits` ⇒ ลองซ้ำข้ามหน่วยนั้น · ใน `retryUnit` เจอ QUOTA ⇒ หยุดหน่วยทันทีและจดหน่วย
- **V5** `tripBookingMessages` ครอบ try/catch ⇒ ล้ม = `[]` (ลิ้นชักเปิดได้) · event งวดหาจาก `TripPaymentDue` ของการจอง (1 คิวรี) ⇒ `OutboxEvent.idempotencyKey startsWith "trips.payment.due_soon:<dueId>:"` (รูปคีย์ของ money.ts emitDueReminders) แทนการกรอง JSON payload ทั้งร้าน · การจองไม่มีงวด ⇒ ไม่อ่าน outbox
- **V6** รั้ว `TRIPS T1.8` ใน `deliver` เพิ่มเงื่อนไข `input.domain === "trips"` (บรรทัดเดียว · ไม่แตะบรรทัดอื่น)
- **V7** `isAgencyBooking` ใน notify-core (นิพจน์เดียวกับ `cancel-departure.ts:126 isAgency` — ไฟล์นั้นอยู่นอกงบจึงไม่ส่งออกจากที่นั่น) ใช้ใน `msgEligibility` · `agencyWhoOf` อ่าน snapshot ก่อน · collectMode AGENT ที่ไม่มีบัญชีเอเจนซี่และไม่มี snapshot ⇒ AGENCY_RULE (ไม่ส่ง)
- **V8** `checkTripsMsgTemplate` เพิ่ม `UNKNOWN_VAR` (ตัวแปรนอก 9 ตัวของ T70) ⇒ ใช้กับตัวอย่าง ตอนบันทึก และตอนส่ง (ตอนส่งไม่ผ่าน ⇒ ข้อความมาตรฐาน) · ข้อความไทยใน `tripsTplIssueTh` · VM เพิ่ม `erased` (piiPurgedAt ∨ bookerPartyId null ∨ ป้าย booker.erased = ตัวตัดสินเดียวกับ notify.ts) ⇒ ลิ้นชักใช้ `vm.erased` (ไม่ใส่ใน `customer` เพราะ qc-trips-t1.3 เทียบวัตถุ customer ตรงตัว)
- **V9** `notify.ts` ไม่ import `notify-customer` ที่หัวไฟล์ · `await import()` ที่จุดเรียกใน `notifyTripBooking`
- **V10 = หนี้ (ทำบางส่วน)** ทำ: consumer ได้ผล `FAILED` ที่ไม่มีกุญแจ/ล้มก่อน claim ⇒ `logOps WARN` (ไม่หายเงียบจากมุม ops) · **ไม่โยนต่อ** เพราะ (1) consumer ลงใต้ `compose(no-op, …)` ซึ่งตามสัญญาของ compose กลืนความล้มของของแถม (ห้ามแก้ outbox-consumers นอก 2 บรรทัดตามข้อสอบ S-3 :403) (2) ถ้าเปลี่ยนเป็น handler หลักที่โยน ⇒ outbox retry ทั้ง event ⇒ `runForEvent`/journey ของ `trips.booking.confirmed` วิ่งซ้ำ ซึ่งไม่รับประกัน idempotent = กระทบ consumer เดิม (3) สัญญา §4.10 "onTripsNotifyEvent ไม่ throw" · ทางที่ถูก: งานลองซ้ำเห็นกุญแจที่ไม่มีแถว (ต้องมีมติให้ "เริ่มครั้งแรก" จาก event ใน 48 ชม. ได้ ซึ่งขัด §4.5 เรื่องเปิดใช้ครั้งแรก)

### ผลรัน r3
- `qc-trips-t1.8` = **80/81** — แดง **S-1** อย่างเดียว: `notify.ts +386 (จำกัด +340)` ⇒ ข้อสอบยังใช้งบเดิม 340 (ยังไม่รวม +30 ของ T2 และ 420 ของมติรอบ 5) — เป็นผลจากมติ V ไม่ใช่โค้ดเกินงบใหม่ (`scratchpad/t1.8a/r3-t18.log`) · กลุ่ม U 7/7
- `qc-trips-t1.6` = 91/91 · `qc-trips-t1.3` = 124/124 (`r3-t1.6.log` · `r3-t1.3.log`)
- typecheck = 0 error (`r3-tsc.log`) · fitness = 54/54 findings 0 (`r3-fitness.log`)
- หลังรันทั้งหมด แก้ 2 บรรทัดใน `agencyWhoOf` (สลับลำดับ: อ่าน snapshot ก่อนตรวจ agentAccountId · V7) — ไม่ได้รันข้อสอบ/tsc ซ้ำ (fitness ของ pre-commit รันตอน commit)

### ยังไม่ได้ตรวจ (r3)
- ข้อสอบยังไม่มีข้อของ V1–V8 (ผู้เขียนข้อสอบเพิ่มหลัง commit) ⇒ V1 (>1,000 event) · V3 (SENDING ค้าง) · V4 (QUOTA หยุดหน่วย) · V5 (ลิ้นชักเมื่อรายการล้ม · คีย์นำหน้า) · V6 · V7 (collectMode AGENT ไม่มีบัญชี) · V8 (UNKNOWN_VAR · vm.erased) ตรวจด้วยการอ่านโค้ดเท่านั้น
- V5: `startsWith` บน idempotencyKey ใช้ดัชนี unique ได้หรือไม่ขึ้นกับ collation — ไม่ได้ EXPLAIN
- V9: ตรวจแค่ว่า trips ไม่มี import แบบ static ของ notify-customer · ไม่ได้ไล่กราฟโหลดทั้งหมดของ facade (party/booking/manifest) ว่าไม่ดึง chat/`next/server` ทางอื่น
- หนี้มติรอบ 5: m4 · m5 · m9 · **m6 (ก่อนขึ้น main ตรวจ SettingValue `trips.msg.enabled` บน prod)** — ไม่ได้ทำในใบนี้
- ภาพฉาก · lint · ชุดถดถอยเต็ม — ไม่อยู่ในรายการที่สั่งรัน

## รอบ 4 (1 ธ.ค. · ผู้สร้าง r4 · มติรอบ 6 W1–W6 · ฐาน a5c8995ab)
### ไฟล์ (+/− ของ r4 เทียบ a5c8995ab · สะสมเทียบ merge-base effcf8120 · งบมติรอบ 6)
| ไฟล์ | r4 | สะสม | งบ |
|---|---|---|---|
| `src/lib/modules/trips/notify.ts` | +53/−20 | +419 | 450 |
| `src/lib/modules/trips/notify-core.ts` | +22/−18 | +215 | 270 |
| `src/lib/modules/trips/jobs.ts` | +8/−2 | +98/−1 | +220 |
| `src/lib/modules/trips/booking-screens.ts` | +7/−4 | +12/−1 | +56 |
| `src/components/trips/BookingDrawer.tsx` | +24/−4 | +44 | +60 |
| `src/components/trips/TripsSettings.tsx` | +13 | +16 | +30 |
| `src/components/trips/TripsMsgPreview.tsx` | +4/−3 | +73 | +90 |
| `src/lib/core/settings/defs/trips.ts` | +3 (ป้ายเท่านั้น) | +8/−4 | +8/−4 |
| `src/messages/{th,en}/trips.json` | +10/−2 ต่อไฟล์ | +37 ต่อไฟล์ | +30 เดิม +20 |
ไม่แตะ notify-customer.ts · trips-settings.ts · ไม่มี migration/คีย์ใหม่ · ไม่แก้ข้อสอบ

### การตัดสินใจต่อมติ
- **W1** ลิ้นชักไม่ใช้ `Pill` กลาง (nowrap · ProductsScreenParts อยู่นอกงบ) สำหรับป้ายข้อความ — ใช้ span ของลิ้นชักเอง `whitespace-normal break-words max-w-full` รูปเดียวกับ Pill (solid/dashed/muted) · testid `trips-bk-msg-status`
- **W2** `tripBookingMessages` คืน `{ messages, reach }` · คิวรีงวดเดิมถูกแทนด้วยคิวรีดิบเดียว (งวดของการจอง + ช่องทาง/ผู้จอง/collectMode/agentAccountId/snapshot agencyWho + EXISTS รหัสผูก TRIP_BOOKING ที่ใช้แล้ว) · ค่าตั้งอ่านทุกครั้ง (สวิตช์ + แม่แบบ 3 ชนิดคิวรีเดียว · เดิมอ่านเฉพาะเมื่อมีแถว) ⇒ คิวรีเพิ่มสูงสุด 2 (แถวค่าตั้ง + โปรไฟล์ เมื่อการจองไม่มีแถว log) · ตัดสิน: สวิตช์ของสินค้าปิดทุกชนิด ⇒ `OFF` · การจองเอเจนซี่ (V7) ที่ snapshot ไม่ใช่ SHOP_FULL/SHOP_OPS_ONLY ⇒ `AGENCY` · ไม่มีรหัสผูก และไม่ใช่ (COUNTER/POS + มีผู้จอง) ⇒ `NO_RECIPIENT` · อื่น ⇒ null · ล้ม ⇒ `{ messages: [], reach: null }` (V5) · VM `messagesReach` · ลิ้นชักแสดงเมื่อไม่ถูกลบ: testid `trips-bk-msg-reach` + `data-reach`
- **W3** ไม่แตะ screens.ts (นอกงบ) — ใช้ `vm.productOverrides` ที่มีอยู่ (คีย์ `trips.msg.*` · ชั้นหน่วย) ⇒ จำนวนสินค้าไม่ซ้ำ + ชื่อ ≤ 5 + "และอีก N" · testid `trips-settings-msg-own-products` + `data-count`
- **W4** `checkTripsMsgTemplate` เทียบบน `normalizeLegalText` (ส่งออกจาก `core/settings/legal/th-rental-2568` ไฟล์เดียวกับ `findForbiddenTerms` ที่ notify-core import อยู่แล้ว ⇒ ไม่มีเส้นโมดูลใหม่ · fitness ผ่าน) · คำเดี่ยว: ทันที อัตโนมัติ การันตี รับประกัน คืนเงินภายใน immediately instantly right away automatic guarantee refund within (automatic ครอบ automatically · guarantee ครอบ guaranteed) · ลบเงื่อนไขวลี "ทันที" เดิม · แม่แบบมาตรฐาน 10 ชนิดไม่มีคำเหล่านี้ (P-4 ส่วน "ค่าเริ่ม 3 ชนิดผ่าน" ยังเขียว)
- **W5** (ก) `tripsTplIssueText(issue, locale)` th/en · ตัวอย่างใช้ `useLocale()` · ตอนบันทึก (`trips-settings.ts` → `messageTh` ของเครื่องยนต์) ยังไทย — ฝั่งเซิร์ฟเวอร์ไม่รู้ภาษาของหน้าและช่องของแกนชื่อ messageTh (หนี้) · (ข) ลิงก์ไทยมี `?lang=th` เสมอ · (ค) VM `messages[].atLocal` = `localStamp(unit.tz, at)` · ลิ้นชัก testid `trips-bk-msg-at` · (ง) งานคืน `rows: Record<สถานะ, จำนวน>` นับทุกผลที่เขียนแถว (มีกุญแจ · ไม่ซ้ำ · ไม่ใช่ผลก่อนประตู) ทั้งเตือนและลองซ้ำ
- **W6** `defs/trips.ts` เติม " (ยังไม่เปิดใช้)" ที่ labelTh/shortTh ของ 11 ชนิดในตาราง `trips.msg.enabled` (หลังสร้าง TABLE_TH · ไม่แก้บรรทัดเดิม เพื่อคง −4) · หน้าตั้งค่ามีบรรทัดอธิบาย `settings.msgPreview.notYet` (th/en) testid `trips-settings-msg-notyet` · ป้ายแถวของเครื่องยนต์เป็นไทยอย่างเดียว (ฟอร์มกลางไม่มี en) ⇒ หน้า en เห็น "(ยังไม่เปิดใช้)" ที่แถว + คำอธิบายอังกฤษ "(not available yet)" (หนี้แกน)

### ข้อความใหม่ (th / en)
- `bk.msg.reach.OFF` ร้านยังไม่เปิดข้อความแจ้งเตือน / The shop has not turned on customer messages
- `bk.msg.reach.AGENCY` เอเจนซี่เป็นผู้แจ้งลูกค้า / The agency informs the customer
- `bk.msg.reach.NO_RECIPIENT` ไม่มีช่องทาง LINE ของลูกค้า — ร้านต้องติดต่อเอง / No customer LINE channel — the shop must contact the customer
- `settings.msgPreview.ownProducts` สินค้า {n} รายการตั้งค่าข้อความของตัวเอง — การเปลี่ยนที่นี่ไม่มีผลกับสินค้านั้น / {n} products have their own message settings — changes here do not apply to them
- `settings.msgPreview.ownMore` และอีก {n} / and {n} more
- `settings.msgPreview.notYet` ชนิดที่มีป้าย (ยังไม่เปิดใช้) ยังไม่ส่งข้อความแม้เปิดสวิตช์ / Message types marked (not available yet) send nothing even when switched on

### ผลรัน r4b
- `qc-trips-t1.8` = **94/97** (`scratchpad/t1.8a/r4b-t18.log`) — แดง: **P-4** (บรรทัด 505 "'ทันที' นอกวลีคืนเงิน/ยืนยันต้องผ่าน" ขัดมติ W4) · **S-1** (`TripsSettings.tsx +16` จำกัด +15 ในข้อสอบ · มติให้ +30 · ไฟล์ข้อความ +37 จะแดงต่อ (ข้อสอบ +30 · มติ +50)) · **S-3** (`automation/labels.ts` ต่างจาก session/trips — session/trips เดินหน้า (W1.4b1 · 422bea918) หลังรวมเข้ากิ่งนี้ · ไม่ใช่ไฟล์ของใบ)
- `qc-trips-t1.3` = 123/124 — แดง **S-13** แตะ `src/lib/platform/trips-book.ts` = ต่างจาก session/trips ปลายทางเดียวกัน (W1.4b1) ไม่ใช่งานของใบ
- `qc-trips-t0.1` = 96/96 · typecheck 0 error · fitness 54/54 findings 0

### ยังไม่ได้ตรวจ (r4)
- ภาพจริงของลิ้นชัก 360–414 (W1) และหน้าตั้งค่า (W3 · W6) — ห้าม build/เปิดเซิร์ฟเวอร์
- W2 ใช้ "มีรหัสผูกที่ใช้แล้ว" แทนการตรวจ Party ของผู้ติดต่อเทียบผู้จองแบบ recipientOf (อาจบอกว่ามีช่องทางทั้งที่ตอนส่งจะข้ามผู้ติดต่อนั้น) · เอเจนซี่ที่ไม่มี snapshot ⇒ AGENCY (ตอนส่งอ่านค่าสดชั้น AGENT)
- ข้อสอบยังไม่มีข้อของ W1–W6
- กิ่งตามหลัง session/trips (W1.4b1) ⇒ ควรรวม session/trips ก่อนรับ

## รอบ 5 (2 ธ.ค. · ผู้สร้าง r5 · มติรอบ 7 X1 · ฐาน 10160e789)
### ไฟล์
| ไฟล์ | r5 | สะสม (merge-base) | งบ |
|---|---|---|---|
| `src/lib/modules/trips/notify.ts` | +30/−11 | +438 | 470 |
ไม่แตะไฟล์อื่น · ไม่แตะ notify-customer.ts · ไม่มี migration/คีย์ใหม่ · ไม่แก้ข้อสอบ

### การตัดสินใจ
- แยก `recipientOf` เป็น 2 ส่วน: อ่านผู้ติดต่อที่ผูกแล้ว (`recipientOf` · 1 คิวรี · ตอนส่ง) + ตัวตัดสิน `pickRecipient(ctx, f, linked, opts)` (ตรรกะเดียว: ผู้ติดต่อไม่มี Party / Party ตรง / ตรงหลัง resolveCanonical ทั้งคู่ ⇒ ทาง ก · COUNTER/POS + ผู้จอง ⇒ ทาง ข) · SQL ของผู้ติดต่อที่ผูกแล้วใช้ส่วนร่วม `LINKED_FROM` + `LINKED_ORDER` ทั้งสองที่
- ลิ้นชัก: คิวรีข้อเท็จจริงเดิมได้คอลัมน์ `linked` (json_agg ของผู้ติดต่อ 5 ตัวล่าสุด · ส่วน SQL เดียวกัน) แทน EXISTS เดิม ⇒ `reach = NO_RECIPIENT` เมื่อ `pickRecipient(..., { canonBooker: false })` = null · `canonBooker: false` = ทาง ข ไม่ไล่ Party ตัวหลัก (ลิ้นชักต้องการแค่ "มีผู้รับไหม")
- **คิวรีที่เพิ่ม: 0** ในกรณีทั่วไป (ไม่มีรหัสผูก · ผู้ติดต่อไม่มี Party · Party ตรงผู้จอง · ทาง COUNTER/POS) — W-3 วัดได้ ไม่มีแถว 5 (ฐาน 3) · มีแถว 5 (ฐาน 5) · กรณี X1 (Party ของผู้ติดต่อ ≠ ผู้จอง) มี `resolveCanonical` ของ party (ผู้ติดต่อ + ผู้จอง · ไล่ตามสายรวม) เหมือนตอนส่ง
- ล้ม ⇒ อยู่ใต้ try/catch เดิมของ `tripBookingMessages` (ลิ้นชักเปิด · `{ messages: [], reach: null }`) · ไม่เขียนแถว

### ผลรัน r5b
- `qc-trips-t1.8` = **108/108** (`scratchpad/t1.8a/r5b-t18.log`) · W-5 ผลจริง: ตอนส่ง NO_RECIPIENT · ลิ้นชัก NO_RECIPIENT (ตรงกัน) — รันข้อสอบ 2 รอบ: รอบแรก (ทางเลือกที่เรียก recipientOf แยก = +1 คิวรี) ได้ 107/108 แดง W-3 (งบ ≤ ฐาน+2 ได้ 6) ⇒ เปลี่ยนเป็นรวมผู้ติดต่อเข้าคิวรีเดิม แล้วรันซ้ำ 1 รอบ (log ถูกเขียนทับ)
- typecheck 0 error (`r5b-tsc.log`) · fitness 54/54 findings 0 (`r5b-fitness.log`)

### ยังไม่ได้ตรวจ (r5)
- ภาพลิ้นชักกรณี X1 (รอนักล่ารอบสั้นตามลำดับในมติรอบ 7)
- ลำดับใน json_agg อาศัย ORDER BY ของคิวรีย่อย (Postgres คงลำดับในทางปฏิบัติ) — ผลของตัวตัดสินไม่ขึ้นกับลำดับยกเว้นเลือก chatContactId ตัวไหน ซึ่งลิ้นชักไม่ใช้
