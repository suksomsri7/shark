# wo-notes TRIPS L1.2 รอบ b ส่วน b1 — จอเรือ · ประเภทเคบิน · กล่องเผยแพร่ · ประวัติเวอร์ชัน (ผู้สร้าง · 10 ธ.ค. 2569)

ทรี `/root/projects/shark-trips-l2` · กิ่ง `wip/trips-l1.2b` (ฐาน e688d4c40) · ใบ `ledger/trips-briefs/L1.2b-current.md` · ภาพ `ledger/design-trips/09b-{vessels,cabin-types,publish,states}.*` · ชุดตรวจ `scripts/qc-trips-l1.2b.mts`

## ไฟล์
- หน้า (ทั้งหมดใต้ `src/app/app/u/[unitSlug]/trips/products/vessels/`)
  - `_vm.ts` — ตัวประกอบข้อมูลหน้า: ด่าน `tripsPageGate("products")` · "วันนี้" ตามเขตเวลาหน่วย · สิทธิ์แสดงปุ่ม (กฎเดียวกับด่านบริการ) · `versionsVM` (ป้ายเวอร์ชัน) · `loadVesselCards` (listVessels + getVessel ต่อลำ) · `loadBoatOptions` (listResources BOAT) · `loadTypeUsage` (loadDeckPlanVM ต่อเวอร์ชัน) — เรียก facade เท่านั้น ไม่อ่านฐานเอง
  - `page.tsx` (รายการเรือ `?f=active|archived`) · `new/page.tsx` · `[vesselId]/page.tsx` (ข้อมูลเรือ) · `[vesselId]/plan/page.tsx` (ผังเรือ `?v=<versionId>`) · `cabin-types/page.tsx` (`?vessel=`) · `cabin-types/new/page.tsx` · `cabin-types/[typeId]/page.tsx`
- คอมโพเนนต์ `src/components/trips/`: `VesselParts.tsx` (ชิ้นร่วม) · `VesselList.tsx` (+ Toast) · `VesselForm.tsx` · `VesselCopyDialog.tsx` · `CabinTypeList.tsx` · `CabinTypeForm.tsx` · `DeckPlanParts.tsx` · `DeckPlanScreen.tsx` · `DeckPlanCabinList.tsx` · `DeckPlanPublish.tsx` · `DeckPlanHistory.tsx`
- action: `src/lib/modules/trips/liveaboard/vessel-actions.ts` (7) · `deckplan-actions.ts` (7 รวม `saveDraftAction` ให้ b2)
- `src/components/trips/ProductsScreen.tsx` — เพิ่มแถบย่อย `ProductsSubNav` (2 บรรทัด + fragment) · `TripsNav.tsx` ไม่แตะ (แท็บ "สินค้า" ติด active เองเพราะ path ขึ้นต้น `/trips/products`)
- `src/messages/{th,en}/trips.json` — คีย์ใหม่ `trips.vessels.*` (ต่อท้ายไฟล์ · ไม่จัดรูปไฟล์เดิม)

## การตัดสินใจ
1. **ที่อยู่หน้า**: ใต้ `/trips/products/vessels` (ใบ §3 ให้แตะได้เฉพาะ path นี้) — ประเภทเคบินจึงอยู่ `/trips/products/vessels/cabin-types` (แถบย่อยยังเป็น 3 ช่องตามภาพ)
2. **สิทธิ์แสดงปุ่ม**: หน้าผังใช้ `vm.canEdit/canPublish` ของ `loadDeckPlanVM` · หน้ารายการ/ฟอร์ม (ไม่มี VM ที่บอกสิทธิ์) คิดจากสมาชิกภาพของ session ด้วย `evaluate()` กติกาเดียวกับ `vesselGate` — บริการตรวจซ้ำทุกคำขอ (ข้อ S-4)
3. **บันทึกสั้นตอนเผยแพร่**: `publishVersion` ไม่รับ note ⇒ ถ้าบันทึก/วันเริ่มต่างจากร่าง ส่ง `saveDraft` ด้วยผังเดิมทุกแถว (`planPayloadOf(vm)`) + note + วันเริ่มก่อน แล้วเผยแพร่ด้วย revision ใหม่ (คีย์กันซ้ำคนละตัว)
4. **impactToken ส่งทุกครั้งที่มี** (แม้ไม่มีทริปกระทบ) ⇒ มีทริป/การจองใหม่ระหว่างเปิดกล่อง = IMPACT_CHANGED ⇒ จอดึงตัวอย่างใหม่ (ได้ token ใหม่) คงติ๊กที่ยังอยู่ในชุด + แถบ "โหลดใหม่แล้ว"
5. **ตรวจวันเริ่มใช้ก่อนส่ง** (ไม่ก่อนวันนี้ · หลังวันเริ่มเวอร์ชันล่าสุด) — บริการยังตรวจซ้ำ (EFFECTIVE_* แสดงใกล้ปุ่ม)
6. **390**: ซ่อนปุ่มแก้ทุกตัวด้วย `max-sm:hidden` + แถบ "บนมือถือดูได้อย่างเดียว" (`sm:hidden`) · ฟอร์มเรือ/ประเภทบนมือถือ = รายละเอียดอ่านอย่างเดียว · ผัง = รายการเคบินอ่านอย่างเดียว
7. **ข้อความผิด**: `ErrBox` = หัวข้อ (สิ่งที่เกิด) + ทางไปต่อ ตามรหัส (29 รหัส + UNKNOWN) วางใต้ปุ่ม/ในกล่องที่กด · รหัสที่เป็นของช่อง (DUPLICATE_CODE · OVER_MAX_GUESTS · RESOURCE_* · VESSEL_IN_USE · CABIN_TYPE_IN_USE) แสดงที่ช่อง/กล่องนั้น · จอไทยแสดงข้อความเจาะจงของบริการต่อท้ายเมื่อไม่ซ้ำหัวข้อ
8. ป้ายเวอร์ชันเพิ่ม **"ใช้ก่อนหน้า"** สำหรับ PUBLISHED ที่วันเริ่มก่อนผังที่ใช้วันนี้ (ไม่ใช่ RETIRED — ภาพไม่มีกรณีนี้)

## จุดที่ภาพขัด/เกินบริการ (ยึดบริการ)
- **"ทริปที่จะออก N ทริป" บนการ์ดเรือ** — ไม่มีบริการนับ ⇒ ตัดออก · แทนด้วย "ทริปที่ยังไม่ย้ายผัง" (staleDepartureCount) เมื่อ > 0
- **ตารางทริปในกล่อง "เก็บเรือไม่ได้"** (ชื่อสินค้า · วัน · จองแล้ว · สถานะ) + "สินค้า … ยังตั้งเรือนี้" — `VESSEL_IN_USE` ให้แค่ `departureIds` ⇒ แสดงจำนวน + ทางไปต่อ + ปุ่มเปิดรอบและที่ว่าง · คำเตือนสินค้าผูก (PRODUCT_LINKED) มาเฉพาะตอนเก็บสำเร็จ ⇒ แสดงใน toast
- **ตารางทริปที่ตรึงไว้ใน B7 (หลังโหลดหน้าใหม่)** — บริการไม่มีตัวอ่านรายการตรึง (อยู่ใน impactReport ที่ getVessel/loadDeckPlanVM ไม่ส่ง) ⇒ รายการตรึง + ปุ่ม "ย้ายไปเวอร์ชัน N" มีเฉพาะหลังเผยแพร่ในหน้านั้น (จากผลตัวอย่าง) · หลังโหลดใหม่เหลือ "ทริปที่ยังไม่ย้ายไปผังที่ควรใช้ · N" + ปุ่มย้ายแบบชุด (ไม่รวมทริปตรึง) ⇒ **ทริปตรึงย้ายจากจอไม่ได้อีกเมื่อออกจากหน้า — ต้องเพิ่มตัวอ่าน (เสนอ: getVessel คืน pinned[{departureId, localDate, fromVersionId}])**
- **ชื่อสินค้า/จองแล้ว x/16 ของทริปในกล่องผลกระทบ** — ImpactReport ไม่มี ⇒ แสดงวันที่ + "N เตียงที่มีคนกระทบ" · เตียงแสดงด้วยรหัสจากผังเวอร์ชันที่เผยแพร่ (berthKey → code) · ชื่อเอเจนซี่ของโควตาไม่มี ⇒ "โควตาเอเจนซี่"
- **"C3 เตียง 1–2 ที่ยังว่าง ถูกปิดขาย"** (เตียงที่จะปิดต่อทริป) — ตัวอย่างไม่ส่ง `pinBlockIds` ⇒ ใช้ถ้อยคำมติข้อ 3 "เตียงที่เปลี่ยนของทริปนี้จะถูกปิดขายจนกว่าจะย้ายทริป"
- **"เผยแพร่ … โดย สมชาย"** — VersionDTO ไม่มีผู้เผยแพร่ ⇒ แสดงวันเผยแพร่อย่างเดียว · "ย้ายมาแล้ว 9 · ตรึง 3" ต่อเวอร์ชันไม่มี ⇒ ไม่แสดง
- **คัดลอกเรือ**: บริการต้องการชื่อ {th,en} ⇒ เพิ่มช่องชื่ออังกฤษ · รายการเวอร์ชันแสดง "N เตียง" (VersionDTO ไม่มีจำนวนเคบิน/ดาดฟ้า)
- **คำบรรยายประเภท**: บริการรับ {th,en} ⇒ 2 ช่อง (ภาพ 1 ช่อง) · **รหัสเสนอ "STD-AE"** ของภาพยาว 6 ตัว แต่บริการรับ ≤ 4 ตัว ⇒ เสนอแบบ `STD2`
- **รูปเรือ/รูปประเภท**: ยังไม่มีตัวเลือกไฟล์จากคลังร้านในแอป ⇒ แสดงจำนวนรูป + เหตุผล (ไม่ส่ง photoFileIds = รูปเดิมคงอยู่) — ไม่มีช่องอัปโหลด
- **วันที่เก็บเรือ "(3 มี.ค. 2569)"** — ไม่มีฟิลด์ ⇒ ไม่แสดงวัน · "เลิกใช้ 2 ก.ย." ของประเภท = updatedAt
- **ปุ่มเผยแพร่บนแถบบนของแอป** (ภาพวางในแถว TripsNav) — แถบอยู่ใน layout ⇒ วางที่หัวหน้าผังด้านขวา
- **"ต้องติ๊กครบก่อนกด"** ใช้ร่วมกับเช็กลิสต์ — ไม่มีราคาเคบินใหม่ในตัวอย่าง (ภาพ "9 ทริปยังไม่มีราคาของ S5 S6") ⇒ ไม่แสดงแถวนี้ (ใบอื่น)

## บั๊ก/ข้อจำกัดของบริการที่เจอ (ไม่แก้)
1. **createCabinType ไม่กันรหัสซ้ำข้ามขอบเขต**: สร้างประเภทเฉพาะเรือรหัส `STD` ได้ทั้งที่มี `STD` ใช้ร่วมอยู่แล้ว (ตรวจซ้ำแค่ `vesselId IS NOT DISTINCT FROM`) — แต่ `updateCabinType` (mn-8) ปฏิเสธกรณีเดียวกันเป็น DUPLICATE_CODE ⇒ ไม่สอดคล้อง · ภาพ B2 #3 คาดว่าสร้างไม่ได้ · จอแสดง DUPLICATE_CODE ได้ถูกต้องเมื่อบริการตอบ (ข้อ B-9 ใช้กรณีซ้ำในขอบเขตเดียวกัน)
2. **ไม่มีตัวอ่านรายการทริปที่ตรึง** (impactReport ไม่ออกทาง getVessel/loadDeckPlanVM) ⇒ หลังออกจากหน้า ทริปตรึงย้ายรายทริปจากจอไม่ได้ (repointDepartures แบบไม่ระบุ id ข้ามทริปตรึง)
3. **VESSEL_IN_USE ให้แค่ departureIds** · listVessels ไม่มีจำนวนทริปที่จะออก · VersionDTO ไม่มีผู้เผยแพร่/จำนวนเคบิน · ไม่มีวันที่เก็บเรือ — จอตัดส่วนนั้น (ดูข้างบน)
4. `previewImpact` ไม่ส่งเตียงที่จะปิด (pinBlockIds) ⇒ บอกได้แค่ถ้อยคำทั่วไปตามมติข้อ 3

## สิ่งที่ b2 ต้องรู้
- **path**: `/app/u/<slug>/trips/products/vessels/<vesselId>/plan[?v=<versionId>]` — ไม่ระบุ v = ร่าง ถ้าไม่มี = ใช้อยู่วันนี้ · หน้าโหลด `DeckPlanPageVM` (ใน `DeckPlanParts.tsx`): `{ vm: DeckPlanVM (ไม่มี ok), versions: VerVM[] (label inUse|pending|draft|retired|past), vessel, berthCodes, today, canEdit, canPublish }`
- **แทนที่**: `DeckPlanScreen` เรนเดอร์ `<DeckPlanCabinList vm>` ตรงกลาง — b2 วางตัวสร้างผัง (วาดผัง/รายการเคบิน) แทนจุดนี้เมื่อ `isDraftView && canEdit && ≥641` และคง `DeckPlanCabinList` เป็นมุมมองมือถือ/อ่านอย่างเดียว · หัวหน้า (สลับเวอร์ชัน · คัดลอก · เผยแพร่ · เปิดร่าง) + แถบสถานะ + ประวัติ/กล่องเผยแพร่ใช้ต่อได้เลย
- **บันทึก**: `saveDraftAction(slug, {versionId, expectedRevision, idempotencyKey, plan, effectiveFrom?, note?})` · ผังจาก VM = `planPayloadOf(vm)` (แถวเดิมถือ id + cabinKey/berthKey/sortKey ตามที่ writePlan ต้องการ · แถวใหม่ใช้ tempId) · คีย์กันซ้ำใหม่ทุกคำขอ `newIdemKey(tag)` (VesselParts)
- **ชิ้นร่วม**: `VesselParts` (ปุ่ม BTN* · Tag · Note · ErrBox/useErrText ตามรหัส · VDialog · MobileNote · useAct · useName · useDate · V_EDIT/V_MOBILE) · `DeckPlanParts` (`planPayloadOf` · `useVerLabel` · `codeRange`) · ข้อความ `trips.vessels.{plan,bed,berth,issue,err}` มีแล้ว (b2 เพิ่มหมวดของตัวเองใต้ `trips.vessels.builder`)
- กล่องเผยแพร่อ่าน `vm.checklist` (planErrors/codesUnique/withinMaxGuests) + `vm.version.sellableBerthCount` — ถ้า b2 แก้ผังในหน้าแล้วยังไม่บันทึก ต้องบันทึกก่อนเปิดกล่อง (revision ที่ส่งมาจาก VM ล่าสุด)

## ฉาก + ภาพจริง (`/root/trips-runs/view-l12b/` · 390/1024/1440 · ไทย + อังกฤษ 2 ฉาก)
b1-01-empty · b1-02-list (+en) · b1-03-add (รหัสซ้ำใต้ช่อง) · b1-04-edit (แขกสูงสุดต่ำกว่าต่ำสุด) · b1-05-archive-inuse · b1-06-archive-confirm · b9-07-copy · b2-01-types · b2-02-type-edit (ล็อกย้ายเรือ) · b2-03-type-add-dup · b2-04-type-retire (เตือนร่าง) · b6-01-publish · b6-02-publish-impact (+en · ติ๊ก 2/3) · b6-03-publish-toomany · b7-04-history · b7-06-retire-blocked · b8-00-empty-plan · b8-02-readonly · b8-04-published (1440/1024 · 390 ไม่มีปุ่มเผยแพร่) · b8-05-viewing · b8-06-archived — 390 ของฉากกล่องโต้ตอบ = หน้าอ่านอย่างเดียว (ปุ่มที่เปิดกล่องซ่อนตามมติข้อ 4)

## ผลตรวจ (log `/root/trips-runs/l12b/`)
- `qc-trips-l1.2b` 18/18 (`--base` · final-base.log) · 8/18 + ข้าม B 10 ข้อ (ไม่มี --base · final-plain.log)
- `qc-trips-l1.2a2` 88/88 · `qc-trips-l1.2a1` 126/126 · fitness 61/61 · typecheck 0 · build ผ่าน (BUILD_DONE rc=0)
- action ทั้งสองไฟล์มีด่านชั้นแรก `assertCan` (fitness F6.1 บังคับ) — แก้ = trips.vessel.edit · เผยแพร่/ย้าย/เลิกใช้ = trips.vessel.publish · ตัวอย่างผลกระทบ = สิทธิ์ดู · บริการตรวจซ้ำ

## สิ่งที่ยังไม่ดีพอ
- ตารางประเภทเคบินที่ 1024 ล้นในกรอบ (เลื่อนแนวนอนในตาราง) — คอลัมน์ปุ่ม แก้/เลิกใช้ อยู่นอกจอจนเลื่อน
- ช่องวันเริ่มใช้เป็น date picker ของเบราว์เซอร์ (แสดงรูป 05/01/2027) + บรรทัดวันไทยใต้ช่อง — ภาพแสดงวันไทยในช่องเลย
- แถบผลเผยแพร่ + รายการทริปตรึงอยู่ในสถานะหน้า (หายเมื่อโหลดหน้าใหม่) เพราะบริการไม่มีตัวอ่าน
- ปุ่ม "เลิกใช้" ยังแสดงบนเรือที่เก็บแล้ว (บริการไม่ห้าม) · ไม่มีภาพ 390 ของฉากเผยแพร่สำเร็จ (มือถือเผยแพร่ไม่ได้ตามมติ)
