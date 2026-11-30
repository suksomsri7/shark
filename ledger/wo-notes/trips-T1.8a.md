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
