# wo-notes TRIPS L1.2 รอบ a2 — ตัวตรวจผลกระทบ · ย้ายรอบไปผังใหม่ · ตรึง (B-1) · เลิกใช้เวอร์ชัน · MJ-6 · OQ14 (ผู้สร้าง · 10 ธ.ค. 2569)

ทรี `/root/projects/shark-trips-l2` · กิ่ง `wip/trips-l1.2a2` (ฐาน 0d57174da + ข้อสอบ r1 ae10a4408) · ใบ `ledger/trips-briefs/L1.2a2-current.md` (+ §9 มติรอบ 4 ชนะข้อ 3.7) · ข้อสอบ `scripts/qc-trips-l1.2a2.mts` r1 (ไม่แก้) · ไม่มี migration

## ไฟล์
- `src/lib/modules/trips/liveaboard/deckplan-core.ts` (บริสุทธิ์) — รหัสใหม่ 5 ตัว + ข้อความไทย · zod อินพุต a2 · `REPOINT_MAX = 300` · `unitsForVersion` (MJ-8) · `departureIntegrity` · `departureImpact` · `repointPlan` · `impactTokenCanon` · `effectiveVersionOf` · `pinnedEntriesOf`
- `src/lib/modules/trips/liveaboard/deckplan.ts` — `previewImpact` · `publishVersion` (มีรอบให้ย้าย) · `repointDepartures` · `repointDeparturesSystem` · `retireVersion` · `loadDeckPlanVM.checklist.repointReady`
- `src/lib/modules/trips/liveaboard/vessel.ts` — `staleDepartureFromSql` (ตัวช่วยร่วม) · `getVessel.staleDepartureCount`
- `src/lib/modules/trips/index.ts` บล็อก L1.2 (ส่งออก 4 ฟังก์ชัน + `REPOINT_MAX` `unitsForVersion`)
- `src/lib/modules/trips/cancel-departure.ts` — `moveSourceOf` (SELECT เดิมเพิ่ม EXISTS · ไม่เพิ่มคำสั่ง) + กันชั้นสองก่อน `const to` ใน `moveChosen`
- `src/lib/modules/trips/resources.ts` — `setResourceActive` เท่านั้น (OQ14)

## การตัดสินใจนอกใบ / ตีความ
1. **ลำดับล็อก**: publish/retire = `lockVersionChain(UPDATE)` เดิม (Vessel FOR UPDATE → แถวเวอร์ชัน) · repoint = Vessel FOR UPDATE · แล้ว 1a `SELECT … ORDER BY id FOR UPDATE` → อ่านซ้ำชุด (มีรอบใหม่ ⇒ ล็อกเพิ่ม · ≤ 3 รอบ แล้ว `BUSY`) → 1c `ORDER BY departureId, sortKey, id FOR UPDATE` → อ่านผัง (Vessel* อ่านเฉย ๆ ไม่ล็อก) → เขียน → audit/outbox
2. **คำสั่งชุด**: ปิด/เปิดคืน/UPDATE แถวย้าย (`UPDATE … FROM unnest`)/DELETE/INSERT/UPDATE รอบ อย่างละ 1 คำสั่งทั้งชุด · audit ต่อรอบ = `auditLog.createMany` 1 คำสั่ง · status_changed = `emitOutboxMany` 1 คำสั่ง · วัดจริง 300×24: 774 ms · 35 คำสั่ง
3. **ความจุ/สถานะ**: UPDATE รอบเดียวทั้งชุดรูปคำสั่ง (8) `WHERE sold+held+reserved <= ความจุใหม่` + `departureStatusAfterCountersSql/GuaranteedAt…(setFull:true)` (used = sold+held · MN-4) · จำนวนแถวไม่ตรงทุกคำสั่ง ⇒ `BUSY` + ย้อนทั้งธุรกรรม (ถือ 1a+1c อยู่ — ไม่ควรเกิด)
4. **ข้อคงที่เสีย (MJ-5)** ที่ตรวจ: ผังที่รอบชี้ไม่พบ/เป็นร่าง (INTEGRITY) · เป็นของเรือลำอื่น (OTHER_VESSEL — ใน preview/publish แสดงเป็น reason INTEGRITY) · ชุด berthId = ชุดเตียงของผังตรงตัว (ไม่ขาด/เกิน/ซ้ำ) · cabinId/sortKey ตรงเตียง · count SOLD/HELD/ALLOTTED = sold/held/reserved · **capacity = แถวไม่ BLOCKED** · แถวว่าง (FREE/BLOCKED) ต้องไม่มี hold/bookingItem/allotment
5. **เคบินกระทบ (MJ-1/B-1)** = เคบินที่มีแถว diff ≠ UNCHANGED (ใช้ cabinKey ทั้งฝั่งเดิมและใหม่) · `affected` = แถวไม่ว่างของเตียง REMOVED/STRUCT หรือในเคบินกระทบ (changed + `cabinBerths`) · ตรึง ⇒ ปิดแถว **FREE** ของชุดเดียวกัน (ไม่ปิด BLOCKED เดิม) · `CABIN_CODE_CHANGED` เฉพาะเคบินที่มีแถวไม่ว่างในรอบนั้น
6. **MN-5/§4.3 BLOCKED → ผังใหม่ขายได้**: FREE เมื่อ (ก) แถวอยู่ใน `blockedUnitIds` ของรายการตรึงใน impactReport ของเวอร์ชัน PUBLISHED ใด ๆ หรือ (ข) เตียงเดิม `sellable=false` · อื่นคง BLOCKED + คำเตือน `BLOCKED_KEPT` (ลงใน impactReport ตอน publish)
7. **impactToken** = sha256(`impact|` + JSON เรียงคีย์ของ {toVersionId, effectiveFrom, รอบเรียง id: [id, deckPlanVersionId, เหตุ integrity, แถวกระทบ (id สถานะ kind changed holdId bookingItemId allotmentId)]}) — ไม่ขึ้นกับสิทธิ์ผู้ดู · ตรวจ token ก่อน `IMPACT_UNRESOLVED` (ข้อสอบ X-1 ต้องการ `IMPACT_CHANGED`) · `pin` ไม่ว่างแต่ไม่มี token ⇒ INVALID_INPUT (ก่อนล็อกรอบ) · pin นอกชุด ⇒ INVALID_INPUT (หลังล็อก+อ่านซ้ำ)
8. **รายงาน**: แถวรายรอบเพิ่ม `fromVersionId` (นอกสัญญา SN-A4 · ใช้ตัดสิน "ยังชี้ผังเดิม") · impactReport ที่เก็บ **ไม่มี bookingId/bookingNo** (ตัดเสมอ · ผู้ดูภายหลังไม่ผ่านด่านสิทธิ์) · preview/details ใส่เลขจองเฉพาะ `trips.booking.view` · warnings: แผน WARN (a1) + `DEPARTURE_INTEGRITY` (ระบุ departureId · มติ 4 ข้อ 4) + `CABIN_CODE_CHANGED` + `BLOCKED_KEPT`
9. **preview > 300 รอบ**: ok + `report.warnings[REPOINT_TOO_MANY {total,max}]` · departures [] (เผยแพร่จะถูกปฏิเสธ) · VM `repointReady=false`
10. **repointDepartures**: รอบที่ระบุแต่ไม่ค้าง (ชี้ถูกแล้ว/เริ่มแล้ว/ยกเลิก/ปิดทริป/เรือลำอื่น) ⇒ ข้ามเงียบ (ไม่อยู่ใน repointed/skipped) · `skipped` เขียน audit `trips.deckplan.repoint_skipped` (targetId = รอบ) · ไม่ระบุ id = ไม่รวมรอบที่อยู่ในรายการตรึงของ E(localDate) · ระบุ > 300 ⇒ `REPOINT_TOO_MANY {total,max}` ข้อความ "แบ่งเป็นหลายครั้ง" · ทาง SYSTEM: gate = `systemGate` + `can()=false` (ไม่ใส่เลขจอง)
11. **retireVersion**: RETIRED ⇒ replayed (ไม่เขียน) · ร่าง ⇒ `INVALID_INPUT` · ชุดล็อก = รอบอนาคต (ไม่ CANCELLED · ไม่ปิดทริป) ที่ชี้ V + รอบในรายการตรึงของ V ที่ไม่ได้ชี้ V · รอบที่ชี้ V ไม่มี E' ⇒ `RETIRE_BLOCKED {departureIds}` · กระทบ ⇒ `RETIRE_BLOCKED {departureIds, report}` · audit `trips.deckplan.retire` + `trips.deckplan.repoint`/`trips.deckplan.reopen` ต่อรอบ · ไม่มี outbox ใหม่ (ไม่มีชนิดอีเวนต์เลิกใช้ในทะเบียน)
12. **MJ-6**: `moveSourceOf` อ่านพร้อม EXISTS บรรทัด active ที่ `tripUnitId` ไม่ว่าง หรือ kind BERTH/CABIN (แบบ :878) ⇒ `x16 = null` (ไม่เสนอปลายทาง · ทุกปลายทาง = MOVE_TARGET_INVALID ผ่าน `moveTargetProblemOf` เดิม) + กันชั้นสองใน `moveChosen` ก่อน `const to` · ทัวร์ธรรมดาไม่เปลี่ยน (ไม่เพิ่มคำสั่ง SQL) · hunk แรกเริ่มที่บรรทัด 473 (= บรรทัดลายเซ็นของฟังก์ชันเดียวกับช่วง :474–:486 ของใบ — ต้องเพิ่ม `berth` ในชนิดผล)
13. **OQ14**: `setResourceActive(false)` อ่าน `Vessel` (ไม่ล็อก) ที่ `resourceId` ตรง + `ACTIVE` ⇒ `RESOURCE_IN_USE` ข้อความไทย (ไม่มี details เพราะ `DepartureFail` ไม่มีช่อง vesselIds และ departures-core.ts ต้องห้าม)
14. TripUnit id ใหม่ = `tu` + 30 hex (randomUUID) · status_changed payload = รูปเดียวกับ `departures.ts emitDeparture` (`departureId` ไม่ใช่ `id`) · idempotencyKey `trips.departure.status_changed:<id>:<version ใหม่>`

## ข้อสอบที่ผู้สร้างเห็นว่าผิด (ไม่แก้ · รายงานผู้คุม)
- **a2 R-7**: ตรวจ `payload->>'id'` ของ `trips.departure.status_changed` — รูปจริงของ departures.ts:252–259 คือ `departureId` (ส่วนสถานะ FULL↔OPEN/capacity ผ่าน · ข้อพังที่บรรทัด outbox) ⇒ ORACLE-EDIT เป็น `payload->>'departureId'`
- **a2 X-2**: ด่าน "ถือไม่เข้าคิว" `waitBlocked(ตัวขวาง, 3) >= 3` เป็นไปไม่ได้ใน Postgres: ผู้รอล็อกแถวรายที่ 2–3 ถูกขวางโดย "ผู้รอคนแรก" (ถือ tuple lock) ไม่ใช่ตัวขวาง — พิสูจน์ด้วยโพรบ 4 การเชื่อมต่อ (`pg_blocking_pids`: B←A · C←B · D←B,C) ⇒ ต้องนับแบบปิดทรานซิทีฟ หรือนับ `wait_event_type='Lock'` บนรอบนั้น
- **l1.2a1 P-8 · PB-3**: คาด `REPOINT_NOT_READY` ซึ่ง a2 ยกเลิกตามสัญญา (SN-A5 "ไม่ส่ง REPOINT_NOT_READY อีก") — แดงโดยเลี่ยงไม่ได้ ⇒ ORACLE-EDIT (ฟิกซ์เจอร์รอบของ a1 ไม่มีแถว TripUnit ⇒ a2 ตอบ IMPACT_UNRESOLVED เหตุ INTEGRITY — ถูกตามมติ MJ-5)

## หนี้ / สิ่งที่ L1.3 · รอบ b ต้องรู้
- **L1.3**: สร้างรอบ Liveaboard = ล็อก `Vessel` FOR SHARE → E(localDate) → INSERT รอบ + แถวจาก `unitsForVersion(readPlanRows(E))` (capacity = จำนวน FREE) → commit → เรียก `repointDeparturesSystem({tenantId, unitId}, {vesselId, departureIds:[รอบใหม่]})` ในธุรกรรมใหม่ (MN-3) · ทางที่นั่ง T0.4/T1.6 ต้องปฏิเสธรอบที่ `deckPlanVersionId IS NOT NULL` (หนี้ MJ-5) · แก้ความจุด้วยมือบนรอบ Liveaboard (B-1 ค) ทำให้ข้อคงที่ capacity เสีย ⇒ รอบนั้นจะเป็น INTEGRITY
- **L1.4**: ทางถือ/ขายเตียงจริงต้องผ่านข้อสอบ X (STAND-IN) โดยไม่แก้บริการนี้ · แถว BLOCKED ที่ร้านปิดเอง ไม่มีคอลัมน์เหตุผล — ถ้าร้านปิดแถวที่อยู่ใน `blockedUnitIds` เดิม การ repoint/retire จะเปิดคืน (ข้อ 6 · ความเสี่ยงต่ำ จน L1.4 มีเหตุผลการปิด)
- **L1.7/L1.11**: ย้ายแขกแล้วเรียก `repointDepartures({departureIds})` ในธุรกรรมใหม่ · MJ-6 ปลดเมื่อ L1.11 ย้ายด้วย berthKey
- **รอบ b (จอ)**: `previewImpact` (สิทธิ์ดู · ไม่ล็อก) → ผู้ใช้เลือก pin → `publishVersion({impactToken, pin})` · IMPACT_CHANGED/UNRESOLVED มี `details.report` ให้แสดงใหม่ · `getVessel.staleDepartureCount` + ปุ่ม `repointDepartures()` (ผลมี `remaining`) · `opts.now` ห้ามรับจากผู้ใช้ในไฟล์ actions (mn-9)
- `staleDepartureCount` นับรวมรอบตรึง (ตามสัญญา) — จอควรแยก "ตรึงไว้" ออกจาก "ค้างต้องย้าย" เอง (อ่านรายการตรึงจาก impactReport)
- impactReport ที่เก็บใช้ `fromVersionId` ของแถวรายรอบ — ถ้าจอ/รายงานอื่นอ่าน ต้องรู้ว่าเป็นฟิลด์เพิ่มนอก SN-A4

## ผลตรวจเอง (10 ธ.ค. · log `/root/trips-runs/l12a2/builder-*.log`)
a2 76/78 (แดง R-7 X-2 = ข้อสอบ · ดูข้างบน · SKIP 0 · V-1 774 ms · 35 คำสั่ง) · l1.2a1 124/126 (P-8 PB-3 = ข้อสอบคาด REPOINT_NOT_READY) · l1.1 104/104 · t0.4 107/107 · t1.6 125/125 · t1.6b 91/91 · t0.3 116/116 · a1.1 125/125 · fitness 61/61 · typecheck 0

## รอบแก้เดียว (มติผู้คุม หลังผู้ตรวจโค้ดอิสระ = MERGE WITH DEBTS · ข้อสอบ r2 5f93a99ad)
1. **MINOR-1 ล็อกชุดรอบ**: `lockDepartureSet` ล็อก 1a ครั้งเดียว (เรียง id) → อ่านซ้ำ · มีรอบใหม่ที่ไม่ได้ล็อก ⇒ ไม่ล็อกต่อท้าย คืนผลพลาด `BUSY` ที่ติดธง `lockRetry` ⇒ `vtx` ย้อนทั้งธุรกรรม → `vtxLockRetry` เริ่มธุรกรรมใหม่ทั้งชุด (Vessel → เวอร์ชัน → 1a เรียง id ใหม่หมด) สูงสุด 3 ครั้ง แล้ว `BUSY` (ไม่มีธง) · ใช้กับ publish · retire · repoint (+ SYSTEM)
2. **MINOR-2 เปิดคืนตามรายการตรึง**: `pinnedEntriesOf` คืน `fromVersionId` · `reopenIdsFor` ใช้ `blockedUnitIds` เฉพาะรายการที่ `fromVersionId` = `deckPlanVersionId` ปัจจุบันของรอบ (publish · repoint · retire ทั้งย้ายและเปิดคืน) · รายการที่ไม่มี `fromVersionId` ⇒ ไม่ใช้
3. **MINOR-3 retire คงปิดแถวที่เวอร์ชันรออยู่ยังต้องการ**: ต่อรอบตรึง E'(localDate) = `effectiveVersionOf(pubs, localDate, ไม่นับ V)` · ถ้า E' มีและ ≠ ผังที่รอบชี้ ⇒ ตัดแถวใน `impactedUnitIds(ผังของรอบ, ผัง E', แถว)` (core ใหม่ · เกณฑ์เดียวกับ B-1: เตียง REMOVED/STRUCT หรือในเคบินที่มีแถว diff ≠ UNCHANGED · ทุกสถานะ) ออกจากชุดเปิดคืน · E' = ผังของรอบเอง/ไม่มี ⇒ ไม่ตัด
4. **MINOR-6**: `previewCore(…, withRefs=false)` ในเส้น `loadDeckPlanVM.repointReady` (ไม่ดึงเลขจอง)

### หนี้ที่ผู้คุมจด (ไม่แก้ในใบนี้)
- เพดานรอบของ `retireVersion` (ยังไม่มี REPOINT_MAX)
- `repointDepartures().remaining` ไม่ลดเมื่อ 300 รอบแรกถูกข้ามทั้งหมด (skipped วนกลับมาทุกครั้ง)
- เหตุผล `noWindow` ในลิ้นชักย้ายวันของการจองที่ถือเตียง (MJ-6 ใช้ x16 = null ⇒ ลิ้นชักบอกว่าไม่มีช่วงย้าย ไม่ใช่ "ถือเตียง")
- `booking.ts moveSoldInTx` (ทางย้ายตัวนับเดิมยังไม่รู้จัก TripUnit)
- `impactToken` ไม่รวม `revision` ของร่าง

### ผลตรวจรอบแก้ (log `/root/trips-runs/l12a2/builder-fix-*.log`)
a2 83/83 (SKIP 0 · V-1 1034 ms · 35 คำสั่ง) · l1.2a1 126/126 · t1.6 125/125 · t1.6b 91/91 · a1.1 125/125 · fitness 61/61 · typecheck 0

## งานเสริมหลังจอ b1 (กิ่ง wip/trips-l1.2b · ฐาน 661848af8)
1. `getVessel.pinnedDepartures: PinnedDepartureDTO[]` = `{departureId, localDate, startsAt(ISO Z), status, versionId (เวอร์ชันที่บันทึกการตรึง), fromVersionId, reason IMPACT|INTEGRITY|SHOP, blockedUnitCount, stillImpacted}` — รายการตรึงใน impactReport ของเวอร์ชัน PUBLISHED ที่ทริปยังชี้ `fromVersionId` · อนาคต · ไม่ CANCELLED · ไม่ปิดทริป · เรียง (localDate, id) ≤ 300 · ทริปเดียวถูกตรึงหลายครั้ง ⇒ ใช้รายการของ E(localDate) ก่อน แล้ววันเริ่มใช้ล่าสุด · `stillImpacted` = `departureImpact` (core เดิม · อ่านไม่ล็อก) จากผังที่ทริปชี้ไป E(localDate) มี integrity/affected · ทริปชี้ E(localDate) อยู่แล้ว ⇒ false · `staleDepartureCount` ไม่เปลี่ยน (ยังรวมทริปตรึง) · `blockedUnitCount` = จำนวน id ที่บันทึกตอนตรึง (ไม่ใช่ที่ยังปิดอยู่)
2. `previewImpact` + `details.report` ของ IMPACT_UNRESOLVED/IMPACT_CHANGED: ทุกแถวรายรอบมี `willBlock: [{tripUnitId, cabinCode, berthCode}]` จาก `pinBlockOf()` ตัวเดียวกับที่ publish ใช้ปิดจริง (INTEGRITY ⇒ []) · impactReport ที่เก็บไม่มี willBlock · RETIRE_BLOCKED ไม่ใส่ willBlock (เลิกใช้ไม่มีการตรึง)
3. `createCabinType`: รหัสซ้ำข้ามขอบเขต (เฉพาะเรือ ↔ ใช้ร่วม ทั้งสองทาง) ⇒ `DUPLICATE_CODE` (`updateCabinType` ยังกันแค่ทางเฉพาะเรือ→ใช้ร่วม ตาม mn-8 เดิม — ไม่แก้ในงานนี้)
- ข้อสอบที่แดงเพราะข้อสอบ: **l1.2a1 C-1** ตรึงพฤติกรรมเดิม "เฉพาะเรือ RV รหัส QS ได้ (คนละขอบเขต)" ⇒ ORACLE-EDIT · **l1.2b P-3** ตรวจว่าจอไม่แตะ vessel.ts/deckplan.ts เทียบ e688d4c40 — งานบริการนี้อยู่บนกิ่งเดียวกันตามคำสั่ง ⇒ ORACLE-EDIT/แยก commit · **a1.1 G-1 (t0.1 S-8)** แดงจากไฟล์ของจอ b1 (`vessel-actions.ts` `deckplan-actions.ts` import `"@/lib/modules/trips"` ไม่มี `/` ⇒ regex ของ S-8 นับเป็น import โมดูลอื่น) — มีตั้งแต่ 661848af8 ไม่เกี่ยวกับงานนี้
- ผล: a2 88/88 · l1.2a1 125/126 (C-1) · l1.1 104/104 · a1.1 124/125 (G-1) · t1.6 125/125 · l1.2b 7/18 (ข้าม 10 ไม่มี --base · แดง P-3) · fitness 61/61 · typecheck 0
