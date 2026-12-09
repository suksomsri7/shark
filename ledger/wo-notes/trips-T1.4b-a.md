# T1.4b รอบ a — บันทึกงานผู้สร้าง (บริการแผนรถ · ไม่มีจอ)

> ทรี `shark-trips-l2` กิ่ง `wip/trips-briefs-ahead` · ฐาน `93662b2e6` · ใบ `ledger/trips-briefs/T1.4b.md` + มติผู้คุมรอบ 1–3 · ข้อสอบ `scripts/qc-trips-t1.4b.mts` (ไม่แก้)

## สิ่งที่ทำ
- **migration** `prisma/migrations/20270208000000_trips_t14b/` (เพิ่มอย่างเดียว + `down.sql`)
  - `TripVehicleRun` + `driverName` `endPlace` `endTime` (TEXT NULL) + CHECK 3 ตัว (1–60 / 1–120 ไม่มีอักขระควบคุม · `HH:MM`) + UNIQUE `(tenantId, departureId, resourceId)` · **ไม่มี `sortOrder`** (B-m1 · ไม่มีผู้อ่าน)
  - ตาราง «TripPickupPlan» (หนึ่งแถวต่อรอบ · `version` CHECK ≥ 0 · `selfStops` JSONB · `lastIdemKey/Hash` · `updatedById`) + UNIQUE `(tenantId, departureId)`
  - `TripBooking.pickupZoneId` TEXT NULL (มติรอบ 3 ข้อ 2)
  - schema `trips.prisma` + `scope.ts` (`TripPickupPlan: unit`)
- **`vehicle-plan-core.ts`** (pure): รหัส/reason/ค่าคงที่ (`DRIVER_NAME_MAX` 60 …) · zod ตัวเขียนเข้ม (path `runs[i].stops[j].time`) · `proposeStops` · `selfDefaultOf` · `factsOfRuns`/`changedFacts` (นับ `AFTER_REMINDER`)
- **`vehicle-plan.ts`**: `loadVehiclePlanVM` · `saveVehiclePlan` · `loadDriverSheetVM` · `scrubPickupStopsOfBookingInTx` (PDPA)
- **`vehicle-plan-actions.ts`**: `saveVehiclePlanAction` · `loadDriverSheetAction` (requireUnit + assertCan + จับ ForbiddenError) — ยังไม่มีจอเรียก
- **`manifest.ts`/`manifest-core.ts`**: `flags.canEditRuns` = ดูได้ ∧ `trips.departure.edit` · `run.driverName` จากคอลัมน์ · `run.end {place,time}|null` · กลุ่ม `SELF` (key `self`) ระหว่าง RUN กับ UNASSIGNED · `totals.pickup.selfPeople` · `reminder {windowFrom, started}` · `plan {version, savedAt}|null` · CSV กลุ่มผู้มาเอง = `manifest.group.self` · แถวผู้มาเองแสดงเวลา/จุดนัดที่ร้านกำหนด · `pickupFactsOf` **ไม่เปลี่ยน** (ไม่รวมผู้มาเอง — MJ-6)
- **เส้นจอง** (`booking.ts` · เขียนคอลัมน์เดียว ไม่แตะเงิน): `PreparedLine.pickupZoneId` ← `req.quote.lines[i].pickupZoneId` · `tripBooking.create` เขียน `pickupZoneId` · `changeTripBooking` UPDATE เขียน `pickupZoneId` ของบรรทัดใหม่ · ทุกทางจอง (ลูกค้า/ร้าน/เอเจนซี่/ยืนยันจาก hold) ผ่าน `prepareCore` → `finalizeCoreInTx` จึงครบในจุดเดียว · `moveCancelledBookingInTx` ไม่แตะ (โซนเดิมคงไว้)
- **PDPA (MJ-8)** `pdpa.ts`: `erasePassengerInTx` — หลังลบคนสุดท้ายของการจอง (ทุกคน stage ALL) ⇒ `scrubPickupStopsOfBookingInTx` ในธุรกรรมเดียวกัน · ล้างผู้จองของการจองหมดเวลาที่ไม่มีผู้เดินทาง ⇒ ล้างด้วย · place → `"—"` note → null (ไม่ลบ stop) · แผนที่ถูกแก้ `version + 1` (จอที่เปิดค้างบันทึกทับชื่อโรงแรมกลับไม่ได้)
- **i18n** th/en: `manifest.group.self` · `manifest.group.unassigned` = "ยังไม่จัดรถ" / "No vehicle yet" · `vehiclePlan.error.*` `vehiclePlan.reason.*` `vehiclePlan.warn.*` `vehiclePlan.reminder` `vehiclePlan.noteHelp` (ไม่มีชื่อโดเมน)
- **seed** (MJ-7): `TRIPS_SEED_RUNS` ใน `trips-fixture.mts` · รอบราชา **2026-12-05** ที่ seed สร้างเฉพาะใบนี้ (`createDeparture`) + การจองตรง 3 (ภัทรา ในโซน · Chen Yu/วิทยา มาเอง — โซนเก็บบนการจอง) + แผนผ่าน `saveVehiclePlan` (คีย์ `seed-t14b-plan-v1` · expectedVersion 0 ⇒ รันซ้ำ = replayed · มีคนแก้แล้ว = STALE ⇒ ไม่ทับ) · รถตู้ 1 ถูกมอบให้รอบนี้อัตโนมัติ (audit `trips.resource.assign` via RUNS)

## การตัดสินใจ
1. **สแนปช็อตของตัวโหลด (MJ-4)** = คำสั่ง SQL เดียวที่ดึงแถวแผน + รถทุกคัน (`json_build_object`/`json_agg`) — READ COMMITTED ให้สแนปช็อตเดียวต่อคำสั่ง จึงไม่ต้องเปิดธุรกรรม REPEATABLE READ · LD-1 แทรกได้ 12/12 ตำแหน่ง ผ่าน
2. **ลำดับในธุรกรรมบันทึก**: advisory `trips.runs` → แถวแผน (คีย์กันซ้ำ → CAS) → `lockDeparture` (ทุกครั้ง · CANCELLED/ปิดทริป ⇒ BAD_STATE จากแถวที่ล็อก) → รถเดิมของรอบ (UNKNOWN_RUN / RUN_RESOURCE_CHANGED / รถมีแถวแต่ไม่ส่ง id ⇒ DUPLICATE_RUN) → `TripResource` FOR SHARE เรียง id (NOT_FOUND / RESOURCE_KIND / RESOURCE_INACTIVE) → การจอง (อ่าน ไม่ล็อก · UNKNOWN_BOOKING · PICKUP_AFTER_DEPART · ทิ้งจุดค้าง) → มอบรถที่ยังไม่ถูกมอบ (`assignUseTx` + audit `trips.resource.assign {resourceId, useId, via:"RUNS"}` · ชน ⇒ `RESOURCE_CLASH` + `{resourceId, clash{localDate, productTitle, timeText}}`) → ลบ/แก้/เพิ่มรถ → แผน `version+1` → คำเตือน → audit `trips.runs.saved`
   - ผลพลาดในธุรกรรม = โยน `Abort` ⇒ ย้อนทั้ง tx (ไม่มีอะไรถูกเขียนแม้มอบรถไปแล้วบางคัน)
   - รถซ้ำในแผน / การจองซ้ำ ตรวจก่อนเปิดธุรกรรม (ไม่ต้องอ่านฐาน)
3. **คีย์กันซ้ำ**: แฮช = เนื้อแผนหลัง normalize + `expectedVersion` + `departureId` · replay คืน `{version: ปัจจุบัน, replayed: true, warnings ว่าง}` (B-m5) · คีย์เดิมเนื้อต่าง ⇒ `INVALID_INPUT reason IDEMPOTENCY_MISMATCH`
4. **`AFTER_REMINDER`** มีในผลเมื่อ `now ≥ windowFrom` เสมอ (แม้ `changed 0`) · "สิ่งที่ลูกค้าได้รับแจ้ง" = กติกาเดียวกับ `pickupFactsOf` (เฉพาะรถ · ผู้มาเองได้ "ร้านจะแจ้งเวลารับ" ⇒ ย้ายรถ↔มาเองนับ · มาเอง↔มาเองไม่นับ) · นับเฉพาะการจองใน M ของรอบ
5. **ตัวโหลด**: RUN ชนะ SELF (B-m3) · จุดค้าง (นอก M · ซ้ำ) อยู่ใน `stale` เท่านั้น ไม่อยู่ใน `runs[].stops`/`self` (MJ-2) · `defaults.stops` ครอบทุกการจองใน M · `zoneId` = `pickupZoneId` ?? ร่องรอย `pickup:<zoneId>`
6. **`proposeStops`**: ไม่มีโซน/โซนไม่รู้จัก/ปิด ⇒ `time null · source NONE · place = hint ?? ""` (มติรอบ 3 ข้อ 1 · ไม่ใช้ `FIRST_ZONE`) · รับวันก่อน ⇒ `time null · source ZONE` · SELF ⇒ MEET + `meetingPoint ?? ชื่อโซน`
7. **ใบคนขับ** (`loadDriverSheetVM`): สิทธิ์ = ดูรอบ ∧ ดูผู้เดินทาง · ก้อนมีเฉพาะ `{version, departure{localDate, departTime, titleTh}, run{vehicleName, driverName, endPlace, endTime}, stops[{time, place, note, bookerName, pax[{label, qty}]}]}` — ไม่มีเลขจอง/เบอร์/เอกสาร/สุขภาพ/เงิน · ผู้มาเองไม่อยู่ · การจองที่อยู่รถคันก่อนหน้าไม่นับซ้ำ
8. **PDPA**: ทำในรอบนี้ (ไม่ใช่หนี้) · ล็อก advisory `trips.runs` ของทุกรอบที่เกี่ยว (เรียง id) ก่อนแตะ — เส้น PDPA ถือแถวผู้เดินทาง/การจอง แต่ไม่ถือแถวรอบ และเส้นบันทึกแผนไม่ล็อกผู้เดินทาง/การจอง ⇒ ไม่มีวง

## ข้อสอบที่ยังไม่เขียว (ไม่แก้ไฟล์ข้อสอบ)
- **PS-6 · VM-3** ขัด **มติรอบ 3 ข้อ 2**: ข้อสอบรอบ 0 ตรึง "การจองโซนฟรี (m1 จองในเขต) ไม่มีร่องรอย ⇒ `zoneId null` / เวลาเสนอ null" แต่มติให้เส้นจองเก็บ `pickupZoneId` ทั้งโซนฟรี ⇒ m1 ได้ `zoneId` = โซนในเขต และเวลาเสนอ 06:45 (ตรงตัวอย่าง ก/ข ของใบ) · มติสั่งผู้เขียนข้อสอบแก้ PS-6 ในรอบตรวจซ้ำแล้ว — **VM-3 ต้องแก้คู่กัน** (`m1.zoneId ?? null` ⇒ โซนในเขต)
- **T5-6** ข้าม: ฐานยังไม่มีตาราง `TripDepartureClose` (T1.5) — บริการตรวจแล้วด้วย `to_regclass` (มีตาราง + มีแถวของรอบ ⇒ BAD_STATE)

## หนี้
- ลบตาม PDPA พร้อมกันสองคนของการจองเดียว (สอง tx คนละคน) อาจไม่มี tx ใดเห็นว่า "ครบทุกคน" ⇒ stop ไม่ถูกล้าง · ทางแก้ภายหลัง: งานรายวันล้าง place/note ของการจองที่ผู้เดินทางถูกลบครบ (หรือ ล็อกแถวผู้เดินทางทั้งการจองใน `erasePassengerInTx`)
- ไม่มีงานล้าง place/note ตามอายุเก็บของรอบที่จบแล้ว (MJ-8 ทางเลือกที่สอง) — ทำได้ในใบตามหลัง
- `recordManifestPrint` ยังไม่รับ `runId` (ใบคนขับพิมพ์ = รอบ b · ORACLE-EDIT PR-2/AU-1 ของ t1.4 ตามมติรอบ 3)
- seed เพิ่มการจอง 3 รายการในหน่วย TRIPS ของร้าน seed (รอบ 2026-12-05) ⇒ ข้อที่ตรึงจำนวนการจองทั้งหน่วยของร้าน seed เปลี่ยน (ดูรายงานชุดเพื่อนบ้าน)
- `ManifestTable.tsx` (จอเดิม) แสดงกลุ่ม SELF ด้วยป้าย "ยังไม่จัดรถ" จนกว่ารอบ b — ในฐานจริงยังสร้างแผนไม่ได้เพราะไม่มีจอ ⇒ ไม่มีผลก่อนรอบ b

## คิวรีตรวจก่อนลงกับฐานจริง (ผู้คุม)
```sql
-- 1) รถซ้ำในรอบ (UNIQUE ใหม่ลงไม่ได้ถ้ามี) — ต้องว่าง
SELECT "tenantId", "departureId", "resourceId", count(*) FROM "TripVehicleRun" GROUP BY 1, 2, 3 HAVING count(*) > 1;
-- 2) แถวรถเดิมที่จะผิด CHECK ใหม่ไม่มี (คอลัมน์ใหม่เป็น NULL ทั้งหมด) — ตรวจจำนวนแถวเดิม
SELECT count(*) FROM "TripVehicleRun";
-- 3) หลังลง: ตาราง/คอลัมน์ใหม่ว่าง
SELECT count(*) FROM "TripPickupPlan"; SELECT count(*) FROM "TripBooking" WHERE "pickupZoneId" IS NOT NULL;
```

## สิ่งที่รอบ b ต้องรู้
- facade: `loadVehiclePlanVM` `saveVehiclePlan` `loadDriverSheetVM` `proposeStops` `selfDefaultOf` + ค่าคงที่ · action: `saveVehiclePlanAction(unitSlug, {departureId, expectedVersion, idempotencyKey, runs, self})` · `loadDriverSheetAction(unitSlug, {departureId, runId})` — ตัวโหลดตัวแก้ยังไม่มี action (หน้า server component เรียก `loadVehiclePlanVM` ตรงแบบใบรายชื่อ)
- ผลพลาด: `{ok:false, code, message, reason?, path?, resourceId?, clash?}` · ข้อความ i18n `vehiclePlan.error.<code>` · `vehiclePlan.reason.<reason>` · `RESOURCE_CLASH_AT` ใช้ `{title}{date}{time}` จาก `clash`
- คำเตือน: `warnings.SEAT_OVER[] {runId, people, seats}` · `DROPPED_STALE n` · `AFTER_REMINDER {changed}` (มีเมื่อเลยเวลาเตือนแล้ว) — ข้อความ `vehiclePlan.warn.*`
- ส่งรถคันที่มีแถวอยู่แล้ว**ต้องใส่ id** (ไม่ใส่ ⇒ DUPLICATE_RUN) · เปลี่ยนรถ = เอาคันเดิมออก + เพิ่มคันใหม่ (id ใหม่)
- `vm.runs[].active=false` ⇒ ต้องเอาออกก่อนบันทึก (บริการคืน RESOURCE_INACTIVE) · `assigned=false` = เตือนอย่างเดียว (บันทึกจะมอบให้ใหม่ถ้าไม่ชน)
- ใบรายชื่อ: กลุ่ม `SELF` ต้องมีหัวกลุ่ม/ป้าย `manifest.group.self` ใน `ManifestTable.tsx` · `flags.canEditRuns` เปิดปุ่ม `trips-mf-runs-edit` · แถบ "มี n การจองยังไม่ได้จัดรถ" = `plan !== null ∧ totals.pickup.unassignedPeople > 0` · ข้อความ `pickup.note` 18:00 → ใช้ `reminder.windowFrom` (มติรอบ 2 ข้อ 3)
- seed ฉาก `manifest-runs` ชี้รอบราชา **2026-12-05** (ไม่ใช่ 14 พ.ย.)

## ผลชุดตรวจ (9 ธ.ค. · ฐาน qc-trips)
| ชุด | ผล | หมายเหตุ |
|---|---|---|
| qc-trips-t1.4b | 82/85 (×2) | แดง PS-6 VM-3 (ขัดมติรอบ 3 ข้อ 2 — ข้างบน) · ข้าม T5-6 (ไม่มีตาราง T1.5) · LD-1 แทรกได้ 12/12 |
| qc-trips-t1.4 | 92/92 | ORACLE-EDIT `T14B` เปิดแล้ว |
| qc-trips-t1.8 | 108/108 | ข้อความ T1.8 ไม่เปลี่ยน |
| qc-trips-w1.2 | 99/99 | ราคา/ยอดเงินของเส้นจองเท่าเดิม |
| qc-trips-a1.5a3 | 63/63 | เส้นจองเอเจนซี่ |
| qc-trips-t1.3 | 118/124 | แดง LV-1 LV-5 LV-6 LV-7 LV-8 LV-9 = นับการจองทั้งหน่วยของร้าน seed (seed T1.4b เพิ่ม 3 การจองบนรอบ 2026-12-05) ⇒ ต้อง ORACLE-EDIT (`scripts/qc-trips-t1.3.mts` :667 :688 :692 :697 :706 :711) — ไม่ใช่เงิน |
| qc-trips-t1.6 | 124/125 | แดง S-8 = คีย์ `channels.embed.*` ของ W3.2 (ไม่ใช่ของใบนี้ · ไม่มีคีย์ `vehiclePlan.*`/`manifest.group.*` ในรายการ) |
| qc-trips-t0.1 | 96/96 | |
| fitness | 59/59 | |
| typecheck | 0 ข้อผิดพลาด | |
| prisma migrate status | up to date (221) | |
| seed ×2 | ครั้งแรกสร้าง รอบ 1 · การจอง 3 · แผน 1 · ครั้งที่สอง "ไม่มีการเขียน" (replayed) | |

---

## รอบแก้ (9 ธ.ค. · มติผู้คุมรอบ 4 · รายงานผู้ตรวจ `scratchpad/t1.4b/review-code-a.md`) — รอบเดียว ไม่ขยายขอบเขต
> ข้อความในส่วน "สิ่งที่ทำ/การตัดสินใจ" ข้างบนที่ขัดกับส่วนนี้ = ส่วนนี้ชนะ (โดยเฉพาะ: แถวรอบ FOR SHARE · PDPA version+1 ทุกครั้ง · seed อยู่ร้านแยก · ไม่มอบรถคันเดิมกลับเอง)

### แก้แล้ว
- **MJ-A** `vehicle-plan.ts` `bookingsOfM(…, {cap}|{ids})`: ใบคนขับโหลดเฉพาะการจองที่รถคันนั้น (+ คันก่อนหน้า สำหรับกันนับซ้ำ) อ้าง ตาม id — ไม่ใช้เพดาน 200 · ตัวโหลดตัวแก้ = หน้าแรก (เพดาน 200) ∪ การจองทุกตัวที่แผนอ้าง (โหลดตาม id · ยังกรองร้าน/หน่วย/รอบ/สถานะ M) ⇒ จุดของการจองนอกหน้าไม่เป็นจุดค้าง · VM เพิ่ม `cuts: {bookings}` + `bookingsTotal` (จอรอบ b: `cuts.bookings` ⇒ เตือน "รอบนี้มีการจองเกิน 200 — รายการที่ยังไม่จัดแสดงไม่ครบ") · ขนาดคิวรีตาม id มีขอบเขต (รถ 50 × จุด 60 + มาเอง 200)
- **MJ-B** `scrubPickupStopsOfBookingInTx`: อ่าน `departureId` ปัจจุบันของการจอง → ขอ advisory `trips.runs` ของ (รอบปัจจุบัน ∪ รอบที่พบจุดค้าง) เรียง id **ก่อน**ค้น → ค้นซ้ำใต้ล็อก → ล้าง → **upsert** `TripPickupPlan` (ไม่มีแถว ⇒ version 1 · มี ⇒ +1 · ล้างคีย์กันซ้ำ) ของรอบปัจจุบัน**ทุกครั้ง** (+ รอบที่ถูกแก้) แม้ไม่พบจุด ⇒ จอที่โหลดไว้ก่อนลบ (ถือชื่อโรงแรมเป็นค่าเสนอ) บันทึกได้ STALE · ลำดับเหตุการณ์ ข (บันทึก ∥ ลบ) ปิดเพราะค้นหลังได้ advisory
  - ผลข้างเคียงที่ตั้งใจ: รอบที่ยังไม่มีแผนจะมีแถวแผน version 1 (ไม่มีรถ/มาเองว่าง · `updatedById ''` ⇒ `savedByName null`) หลังลบ PDPA ของการจองในรอบนั้น
- **m1** บันทึกแผนล็อกแถวรอบ **FOR SHARE** (`lockDeparture(tx, g, id, "SHARE")` — เพิ่มพารามิเตอร์โหมดใน `resources.ts` ค่าเริ่ม UPDATE · ผู้เรียกเดิมไม่เปลี่ยน · ข้อ T5-5 ยังอ่านชื่อ `lockDeparture(` ได้) + ตรวจ CANCELLED/ปิดทริปจากแถวที่ล็อกเหมือนเดิม
  - **ทำไมไม่ deadlock**: (1) ยกเลิกรอบ `cancel-departure.ts` = advisory depcancel → รอบ FOR UPDATE → การจอง: รอแถวรอบที่บันทึกถือ SHARE อยู่ · บันทึกไม่ขอ depcancel และไม่ล็อกการจอง ⇒ ไม่มีวง (บันทึกจบก่อน ยกเลิกจึงเดินต่อ · หรือยกเลิกได้ก่อน บันทึกเห็น CANCELLED ⇒ BAD_STATE) (2) เช็กอิน T1.5 = รอบ FOR SHARE → การจอง FOR UPDATE (→ ผู้เดินทาง): SHARE กับ SHARE เข้ากันได้ ⇒ บันทึกไม่รอเช็กอิน จึงตัดขาของวงสามทางเดิม (บันทึก→รอเช็กอิน→รอ PDPA→รอบันทึก) (3) ลบ PDPA = การจอง/ผู้เดินทาง → advisory erase → advisory `trips.runs`: บันทึกถือ advisory `trips.runs` แต่ไม่ขออะไรที่ PDPA ถือ (ไม่ล็อกการจอง/ผู้เดินทาง) ⇒ PDPA รอจนบันทึกจบ (4) บันทึกสองคนพร้อมกันเรียงด้วย advisory ก่อนแถวรอบ ⇒ ไม่มีการยกระดับ SHARE→UPDATE ชนกัน (5) ในธุรกรรมบันทึกไม่มีการแก้แถวรอบ · `TripResourceUse` อ้างรอบด้วย FK = FOR KEY SHARE เข้ากันกับ SHARE
- **m2** `pdpa.ts` `erasePassengerInTx`: อ่าน `bookingId` (ไม่ล็อก) → `pg_advisory_xact_lock(hashtext('trips.pdpa.erase'), hashtext(bookingId))` → ล็อกแถวผู้เดินทาง ⇒ ลบสองคนของการจองเดียวเข้าทีละคน คิวรีนับ "เหลือกี่คน" ของคนหลังเห็นคนแรกแล้ว ⇒ จุดรับถูกล้างแน่ · ลำดับทุกเส้น การจอง (retention) → advisory erase → ผู้เดินทาง → advisory runs (หนี้ข้อ 1 เดิมปิดแล้ว)
- **m3** `vehicle-plan-core.ts` `CTL_RE = [\u0000-\u001f\u007f-\u009f  ]` (ชุดเดียวกับ CHECK `[[:cntrl:]]`) ใช้กับ place/note/driverName/endPlace/id · `runTx` แปลง `23514` ⇒ `INVALID_INPUT` (ตาข่ายสุดท้าย ไม่มี path)
- **m4** `oneLine()` (core): อักขระควบคุม/ขึ้นบรรทัด → ช่องว่าง · ยุบช่องว่าง · ตัด ≤ 120 (ไม่ทิ้ง surrogate ครึ่งตัว) — ใช้กับ `hint` ตอนโหลด · ค่าเสนอทุกตัวของ `proposeStops`/`selfDefaultOf` (hint/จุดนัด/ชื่อโซน) ⇒ ผ่าน `runStopInSchema.shape.place` เสมอ (ว่าง ⇒ "" ตามเดิม)
- **m5** มอบรถอัตโนมัติเฉพาะคันที่**เพิ่มใหม่**ในคำขอ (ไม่มี `id`) · คันเดิม (มี id) ที่ไม่ได้ถูกมอบให้รอบแล้ว ⇒ ไม่มอบกลับ · คืน `warnings.RUN_VEHICLE_UNASSIGNED: [{runId, resourceId}]` (มีเมื่อพบเท่านั้น · เพิ่มใน `VEHICLE_PLAN_WARNINGS`) · ตัวโหลดแสดง `runs[].assigned=false` ตามเดิม
- **NIT-1** `PICKUP_AFTER_DEPART` ตรวจเฉพาะจุดที่จะถูกเขียน (จุดค้างถูกทิ้ง ไม่กักการบันทึก) · **NIT-3** ปิดไปกับ MJ-B (upsert) · **NIT-5** seed หาการจองด้วยผู้จอง (id ตายตัว) + รอบ ไม่พึ่งรูปคีย์ตะกร้า
- ใบคนขับ: การจองซ้ำในคันเดียวกัน ⇒ จุดแรก (กติกาเดียวกับตัวโหลดตัวแก้) · "คันก่อนหน้า" นับเฉพาะจุดที่ยังใช้ได้
- **seed** ย้ายไปร้านแยก `SHOP_RUNS` (`trips-fixture.mts`: ร้าน `tripsqc-tenant-runs` / `andaman-pickup` · หน่วย TRIPS `tripsqc-unit-runs-trips` · เจ้าของ 1 · ผู้จอง 3 (Party id ตายตัว) · สินค้าราชา (ร่วมกลุ่ม · ผู้ใหญ่ 3,500 · ไม่มีรายการเสริม) · โซน "ในโซน"/"มาเอง" · รถตู้ 1 (ที่นั่ง null) · `SHOP_RUNS.runs` = ค่าแผนเดิม · `TRIPS_SEED_RUNS` = ชื่อเดิมชี้ค่าเดียวกัน) · ไม่อยู่ใน `TRIPS_SHOPS/TRIPS_TENANT_IDS/TRIPS_EMAILS` · `trips-expected.json` เพิ่ม `runs {tenantId, unitId, departureId, productId, vanId, bookingIds, userIds}`
  - seed ×2: ครั้งแรกสร้าง (ร้าน 1 · หน่วย 1 · ผู้ใช้ 1 · Party 3 · สินค้า 1 · ราคา 1 · โซน 2 · รถ 1 · รอบ 1 · การจอง 3 · แผน 1) · ครั้งที่สอง "ไม่มีการเขียน" (replayed)
  - ลบของเดิมจากฐาน QC ของเลนนี้: `scripts/unseed-trips-t14b-andaman.mts` (ดูอย่างเดียวเป็นค่าเริ่ม · `--apply` ธุรกรรมเดียว · ระบุด้วยคีย์ตะกร้า `st:<เจ้าของ>:seed-t14b-<pattra|chen|wittaya>@<หน่วย>` → การจอง → รอบ · ด่าน: รอบต้องเป็น 2026-12-05 ไม่มีกฎซ้ำ ไม่มีการจอง/ถือที่/บรรทัดอื่น) — ลบแล้ว: TripVehicleRun 1 · TripPickupPlan 1 · TripPaymentDue 3 · TripBookingItem 8 · TripHold 3 · TripBooking 3 · SellBasket 3 · TripResourceUse 1 (รถตู้ 1 บนรอบนั้น) · TripDeparture 1 · OutboxEvent 10 · AuditLog 12 · รันซ้ำ = ไม่พบ · **ไม่ลบ** Party (มีมาก่อน) และตัวนับเลขจอง (เลข TR-6912-0001…3 ถูกใช้ไปแล้ว)

### ไม่ทำ (หนี้)
- **m6** ค้นจุดของ PDPA ยังสแกน `TripVehicleRun.stops @>` ทั้งหน่วย (ไม่มีดัชนี GIN) — ต้องเพิ่ม migration (ใบนี้ไม่ควรมี migration ใหม่) · ทางแก้: ดัชนี `("stops" jsonb_path_ops)` หรือจำกัดหน้าต่างเวลา · รอบปัจจุบันขอ advisory ก่อนแล้ว (MJ-B)
- **m7** ลำดับ merge: T1.5 (a1+a2 · `20270207…`) เข้าฐานก่อนใบนี้ (`20270208…`) — เรื่องผู้คุม · หลัง T1.5 รวม: เปลี่ยน `closedTripOf` เป็นคิวรีตรง (ลบ `to_regclass`) + เปิด T5-6
- **NIT-2** ไม่ตรวจลำดับเวลาภายในรถ/`endTime` ก่อนจุดสุดท้าย — ต้องเพิ่มรหัสคำเตือนใหม่ + ข้อความ i18n (ขยายสัญญา) · **NIT-4** `zoneLabel {th,en}` — เปลี่ยนรูป VM ที่ข้อสอบตรึง · **NIT-6** `cuts` ของใบรายชื่อสำหรับ `selfPeople` — แตะ `manifest.ts` (ชุด t1.4) นอกขอบเขตรอบแก้
- เอกสาร/จอรอบ b: แสดง `cuts.bookings` · `RUN_VEHICLE_UNASSIGNED` ("รถคันนี้ไม่ได้ถูกมอบให้รอบแล้ว — มอบที่แผงรอบ หรือเอาออกจากแผน")
- จดให้ T1.5 รอบ c (มติรอบ 4): กรองจุดค้างโดยไม่ใช้เพดาน (ใช้ `bookingsOfM({ids})`) · `place "—"` หลังลบ PDPA · รถถูกลบแล้วลิงก์ `vehicleRunId` ใช้ไม่ได้ · advisory `trips.runs` ก่อนแถวรอบ · มีชื่อคนขับแล้ว (แก้ T1.5.md :72)
- การยืนยันจากที่ถือของเอเจนซี่ไม่มีช่องโซน ⇒ `pickupZoneId` null (หนี้ A2.1/A2.2)

### ผลชุดตรวจหลังรอบแก้ (9 ธ.ค. · ฐาน qc-trips เลนนี้)
| ชุด | ผล | หมายเหตุ |
|---|---|---|
| qc-trips-t1.4b (ข้อสอบ `3550678c1`) | 112/113 | ข้าม T5-6 (ยังไม่มีตาราง T1.5) · R4 6/6 · SD-1 อ่าน SHOP_RUNS ผ่าน |
| qc-trips-t1.4 | 92/92 | |
| qc-trips-t1.3 | **124/124** | ร้าน seed ร่วมกลับเท่าเดิม (ไม่แก้ข้อสอบ) |
| qc-trips-t1.8 | 108/108 | |
| qc-trips-w1.2 | 99/99 | |
| qc-trips-a1.5a3 | 63/63 | |
| qc-trips-t0.1 | 96/96 | |
| qc-trips-t1.9 | 139/139 | SHOP_KATA ไม่กระทบ |
| qc-trips-p0.1 | 56/56 | ร้าน seed เพิ่มไม่กระทบ (C-13 นับจาก TRIPS_EMAILS) |
| qc-trips-t1.6 | 125/125 | |
| qc-trips-t0.8 (PDPA) | 160/160 | m2/MJ-B ไม่กระทบชุด PDPA เดิม |
| fitness | 59/59 | |
| typecheck | 1 ข้อผิดพลาด — **ในไฟล์ข้อสอบ** `scripts/qc-trips-t1.4b.mts:1486` (TS2352 `as RunIn` ของ R4-3 · readonly tuple) · โค้ดของใบ 0 | ต้อง ORACLE-EDIT (`as unknown as RunIn`) — ผู้สร้างไม่แก้ไฟล์ข้อสอบ |
| prisma migrate status | up to date (221) | ไม่มี migration ใหม่ |
| seed ×2 | ครั้งแรกสร้างร้าน SHOP_RUNS ครบ · ครั้งที่สอง "ไม่มีการเขียน" | |
