# wo-notes · TRIPS L1.4 รอบ a2 (ผู้สร้าง) — ขายแยกเตียง + แชร์เคบิน + จับคู่เพศหลังสวิตช์ ⚖️ + migration TripUnit.shareSex/paxTypeId

ใบ `ledger/trips-briefs/L1.4-current.md` §1 · §1.1 · §4 ทั้งหมด · §8 · มติผู้คุมรอบ 5–6 · `reviews/L1.4-brief-review.md` "รอบ a2" (A2-B1 B2 · M1–M4 · a2-m1…m8) · มติผู้คุม 18 ธ.ค. (OC-1 OC-2 OC-3) · ข้อสอบ `scripts/qc-trips-l1.4a2.mts` (60 ข้อ · ไม่แก้) · กิ่ง `wip/trips-l1.4a2` ฐาน b97bc0655 · ระดับเต็ม

## ไฟล์ต่อหัวข้อ
| หัวข้อ | ไฟล์ · ที่ |
|---|---|
| migration §4.1 (2 คอลัมน์ · CHECK 2 ตัว · ไม่มี DROP/FK/ดัชนี) + down.sql (มือ) | `prisma/migrations/20270213000000_liveaboard_l14a2/{migration,down}.sql` · `prisma/schema/trips.prisma` (`TripUnit` เท่านั้น) |
| สวิตช์ ⚖️ `trips.pax.cabinShareBySex` (bool · U_V_D · ค่าเริ่ม false ทุกแม่แบบ) | `core/settings/defs/trips.ts` **1 แถว** หลัง T31 |
| `DeparturePolicy.cabinSharing` + `shareBySex` · `K`/`DEP_KEYS` (+T31 +สวิตช์ · คำสั่งเดียวต่อชุดเดิม) · ref ชั้น VESSEL (`vesselId` ของรอบใน `depRefs`/`readDep` คำสั่งเดิม) | `capacity-service.ts` · `capacity.ts` |
| ตาราง §4.4 = ฟังก์ชันบริสุทธิ์ `berthShareVerdict` (ใช้ใต้ 1c + ด่านก่อน tx) · `holdBerthsCoreTx` แยกรูป WHOLE/BERTH · ตัดสินจากแถว 1c (`lockBerthsTx` + `"shareSex"`) · audit `trips.berth.share_confirmed {departureId, cabinId, holdId, why}` | `capacity.ts` |
| `holdBerthsSql` ตั้ง `shareSex`/`paxTypeId` ด้วย `unnest` ในคำสั่งเดิม · `releaseBerthsSql`/`returnBerthsSql` ล้างทั้งสองในคำสั่งเดิม (ตัวกวาด/ยกเลิก/คืน ได้ผลเอง) · `convertBerthsSql` ไม่แตะ | `capacity.ts` |
| `holdInput` + `berthSex` `confirmShare` `extraBerthPaxTypeId` (ทางเตียงเท่านั้น) · `planHold` แฮช: `confirmShare`/`extraBerthPaxTypeId` เฉพาะเมื่อส่ง · `berthSex` ไม่เข้า | `capacity.ts` |
| `holdBerthsForBasketInTx` input `{policy (บังคับ ⇒ POLICIES_REQUIRED), mode, berthSex?, confirmShare?, extraPaxTypeId?}` · ผู้เรียกตะกร้า + REHOLD (เพศ/ยืนยันจาก `req.quote.lines` ของคำขอยืนยัน · A2-M1) | `capacity.ts` · `booking.ts` (`reserveBasketInTx` · `confirmTx`) |
| `linkBerthItemsTx`: แถวที่มี `paxTypeId` ⇒ บรรทัด SEAT ของประเภทนั้นก่อน (กินจำนวนของบรรทัด) · ไม่มี ⇒ ลำดับเดิม/บรรทัดสุดท้าย (ครอบแปลงทันที + `money.ts` + อนุมัติ + late โดยไม่แตะไฟล์เหล่านั้น) | `capacity.ts` |
| ตัวแก้เตียง: unitIds เตียงหลักล้วน ⇒ `mode BERTH` (sellPerBerth=false ⇒ `CABIN_WHOLE_ONLY` · หลายประเภท ⇒ `MIXED_CABIN_TYPES`) · `LineBerths.mode` `extraUnitIds` · `stripBerthSex` (ที่เดียว) · `BERTH_LINE_TH.CABIN_WHOLE_ONLY` | `liveaboard/berths.ts` |
| `LINE` + 3 ฟิลด์ (ไม่เข้า `TripPricingInput` ⇒ quoteId เพศ F = M) · `SEX_NOT_NEEDED` (บรรทัดไม่ใช่ BERTH) · `berthSex` นอกเตียงของบรรทัด ⇒ VALIDATION fields · `EXTRA_PAX_INVALID` · `SHARE_INFANT` (ก่อน `BERTH_PAX_MISMATCH`) | `pricing.ts` |
| `lineSchema` + 3 ฟิลด์ | `booking-core.ts` |
| แฮชสามจุด `stripBerthSex(req.quote)` (holdTrips · confirmTrips · bookTripsNow) · `redactQuoted` ตัด `Failing row contains (` ถึงท้ายบรรทัด · m-1 `holdValueOf` นับเวลาเฉพาะ hold ACTIVE (ไม่มี ⇒ ค่าตะกร้า) | `booking.ts` |
| คำขอลบผู้เดินทาง (A2-B1): ธุรกรรมแยกก่อน r1 = อ่านไม่ล็อก (bookingId, departureId) → advisory `trips.pdpa.erase` ของการจอง → `clearBookingShareSexInTx` (1a → 1c hold ของการจอง → UPDATE) · `erasePassengerInTx` ไม่แตะ | `pdpa.ts` · `capacity.ts` |
| งานหลังทริป (A2-B2): ขั้น (6) ใน `purgeTripPersonalDataForUnit` ชุด ≤ 200 รอบ · ธุรกรรมของตัวเอง: 1a FOR UPDATE เรียง id → UPDATE `shareSex = NULL` · `jobs.ts` **แถว UNION เดียว** เลือกหน่วย | `pdpa.ts` · `jobs.ts` |
| `vtx` 23514 ⇒ `vesselFail("BUSY")` (hunk เดียว) | `liveaboard/vessel.ts` |
| ตัวอ่าน: `berth.shareSex` เฉพาะ `canViewPassengers` · `cabin.share {mode, allowedSex, needsShop, why?, unknownSexOccupants, switchOn}` (T31/สวิตช์โหลดในคำสั่งค่าตั้งเดิม + ref เรือ) · `berthAvailability` ไม่มีทั้งสอง | `liveaboard/berth-map.ts` · `berths-actions.ts` (`trips.passenger.view`) |
| `REASON_TH` เหตุใหม่ + `SHARE_NEEDS_SHOP_UNKNOWN_SEX` (คำเตือน A2-M3 · `sellFail` เลือกข้อความตาม `details.why`) | `capacity.ts` |

## ผลตรวจ (รันหลังการแก้ครั้งสุดท้าย)
- `qc-trips-l1.4a2`: **59/60** · SKIP 0 · ยังไม่สร้าง 0 · แดง 1 = **L-2 ข้อสอบผิด** (ด้านล่าง) · สำเนาที่แก้เฉพาะรหัสเรือ `L2b`→`L2B` (ไฟล์ชั่วคราว ลบแล้ว) ⇒ **60/60** (L-2 ส่วนที่เหลือ — ตรึง/เลิกใช้กับเตียงเพศ M — เขียว)
- N-1 SQL ทัวร์ 8 ทาง เท่าค่าตรึงทุกตัว: placeHold 17 · convertHold 7 · moveSold 17 · releaseHold 15 · returnSold 11 · extendHold 11 · holdTrips 43 · bookTripsNow 84
- `qc-trips-t0.5` 130/130 · `qc-trips-l1.4a1a` 86/86 · `qc-trips-l1.4a1b` 76/77 (H-5 แดงตามคาด — ด้านล่าง)
- typecheck 0 · migrate deploy + generate บนฐาน QC ของเลนแล้ว

## คำอ้างข้อสอบผิด (พร้อมหลักฐาน)
1. **L-2** (`qc-trips-l1.4a2.mts:1007` `mkVes("L2b", …)`): `mkVes` ใช้ `code: \`${code}${hex(2).toUpperCase()}\`` (`:358`) ⇒ "L2b…" มีตัวพิมพ์เล็ก ขัด `Vessel_code_check` `^[A-Z0-9-]{1,12}$` (`prisma/migrations/20270210000000_liveaboard/migration.sql:223`) ⇒ throw ในฟิกซ์เจอร์ก่อนถึงโค้ดที่ตรวจ · แก้: `"L2B"` (สำเนาที่แก้คำเดียวผ่าน 60/60)
2. **a1b H-5** (`qc-trips-l1.4a1b.mts:917`): เรียก `holdBerthsForBasketInTx` ตรงโดยไม่ส่ง `policy` ⇒ `VALIDATION POLICIES_REQUIRED` ตามใบ §4.4 (A2-M1 "policy บังคับ (ไม่มี ⇒ VALIDATION POLICIES_REQUIRED)") · ไม่อยู่ในรายการ §4.11 · ORACLE-EDIT: ส่ง `policy` (จาก `loadCapacityPolicies`) ในคำเรียกนั้น · C-3 (`:762`) ยังเขียวเพราะด่านช่องทางมาก่อนด่าน policy

## ตัดสินเอง / เบี่ยงจากใบ (ผู้คุมโปรดยืนยัน)
1. **ด่านแชร์ก่อนเปิดธุรกรรมของตะกร้า (`berthShareGate` ใน booking.ts → `berthSharePrecheck` ใน capacity.ts)** — ไม่อยู่ในใบ: อ่านไม่ล็อก 1 คำสั่ง (+ โหลดค่าตั้งของรอบ BERTH ใน holdTrips) เฉพาะบรรทัด BERTH · ไม่มีการเขียน · ตัดสินซ้ำใต้ 1c เสมอ · เหตุ: ข้อสอบ S-1 (`:764` holdTrips) และ S-13 (`:840` bookTripsNow) ส่ง quoteId ปลอมแล้วคาด `SHARE_NOT_READY` ขณะที่ S-12/S-13 ทาง REHOLD ต้องได้ใบเสนอสำเร็จบนบรรทัดเดียวกัน (`confirmB` เรียก `V(qt(…))` `:596`) ⇒ ตัดสินใน pricing ไม่ได้ ⇒ ต้องมีด่านก่อนเทียบ quoteId (holdTrips: ก่อนด่าน QUOTE_EXPIRED/quoteId · bookTripsNow: หลังโหลดค่าตั้ง ก่อน prepareCore) · ไม่เปลี่ยนตัวนับ/เงิน/ลำดับล็อก · ทางทัวร์ไม่มีคำสั่งเพิ่ม (N-1 เท่าเดิม) · ทางเลือก: ORACLE-EDIT S-1/S-13 ให้ใช้ใบเสนอจริง แล้วถอดด่านนี้
2. **ชั้น VESSEL ของ T31/สวิตช์**: `resolveSettingsMany` ไม่หาเรือจากรอบเอง ⇒ ส่ง `vesselId` ใน ref (อ่านคอลัมน์ `"vesselId"` ในคำสั่งเดิมของ `depRefs`/`readDep` · `policiesFor` รับ `vesselId?`) — นอกช่วง `K DEP_KEYS departurePolicyFrom` ของ §4.9 แต่จำเป็นต่อ chain U_V_D (Z-3) · จำนวนคำสั่งเท่าเดิม · แคชจาก `capacityRowsOf` ยังไม่มีชั้นเรือ (ทางเตียงทุกทางส่ง policy ตรง ไม่ใช้แคช)
3. **placeHold ไม่มีฟิลด์รูปบรรทัด** ⇒ mode อนุมานใต้ 1c: ขอครบเตียงหลักทุกเคบินที่แตะ = WHOLE · ไม่งั้น BERTH (ตะกร้าใช้ `LineBerths.mode` จากรูปบรรทัด) ⇒ placeHold ส่ง berthSex กับการขอทั้งห้อง ⇒ `SEX_NOT_NEEDED`
4. **ด่านช่องทางของ placeHold ทางเตียงย้ายมาที่ `holdShapeError`** (ก่อนด่าน capKey/purpose) — W-2 (`:856`) PUBLIC ไม่มี capKey เคยได้ `VALIDATION capKey` · ผลของ PUBLIC/WEB ทางเตียงเหมือนเดิมทุกกรณีอื่น (`BERTH_CHANNEL_CLOSED`) · ไม่มีคำสั่ง
5. ลำดับเหตุของตาราง §4.4 ที่ใบไม่ระบุ: (ก) SAME_GENDER ปิด: `SHARE_NOT_READY` (เคบินว่าง) ก่อน `SEX_NOT_NEEDED` (Z-3) · (ข) สวิตช์เปิด: `SEX_REQUIRED` → ต่างเพศในบรรทัด `SHARE_GENDER` → ผู้อื่นรู้เพศ M/F ต่างจากผู้ขอ (ผู้ขอไม่ใช่ X) `SHARE_GENDER` (ปฏิเสธแม้ส่ง confirmShare — ปลอดภัยกว่า) → ผู้อื่นไม่ทราบเพศ `UNKNOWN_SEX` → X `UNSPECIFIED` (ทั้งคู่ต้อง confirmShare) · (ค) OC-1 ตามมติ · (ง) บรรทัดหลายเคบิน: เคบินว่างเคบินใดเคบินหนึ่ง + SAME_GENDER ปิด ⇒ `SHARE_NOT_READY` · audit หนึ่งแถวต่อเคบินที่ต้องยืนยัน · confirmShare ที่ไม่จำเป็น = ไม่ลง audit
6. `berthSex` ที่ unitId ไม่อยู่ในเตียงของบรรทัด/ซ้ำ ⇒ `VALIDATION {fields:["berthSex"]}` (pricing + ใต้ 1c) · ฟิลด์แชร์บน placeHold ที่ไม่มี unitIds ⇒ `VALIDATION fields` · `confirmShare` บนบรรทัด WHOLE = ไม่มีผล
7. `extraBerthPaxTypeId` บน placeHold (ไม่มี pax) ⇒ ตรวจใต้ 1c ว่าเป็นประเภทนับที่ active ของสินค้าของรอบ (1 คำสั่ง เฉพาะเมื่อส่ง) · บรรทัด BERTH ⇒ `EXTRA_PAX_INVALID`
8. `redactQuoted` ตัด `Failing row contains (` **ถึงท้ายบรรทัด** (ใบเขียน `\(.*?\)` — ค่าในแถวอาจมี ")" เอง ⇒ แบบใบตัดไม่หมด)
9. m-1 `holdValueOf`: กรอง ACTIVE เฉพาะการคิด `expiresAt` · `holdIds` คงทุก hold ของตะกร้า (รูปผลซ้ำเดิม)
10. งานหลังทริป: UPDATE ล้างเพศไม่เพิ่ม `version` ของแถว (สถานะ/ตัวนับไม่เปลี่ยน) · `clearBookingShareSexInTx` เช่นกัน
11. ตัวอ่าน `cabin.share` คิดทุกเคบิน (รวม sellPerBerth=false) · ไม่เพิ่มป้าย `sale.reason` ใหม่ (a2-m2 `SHARE_CLOSED`) — ไม่อยู่ใน §4.9 ชัด และกระทบข้อตรวจรูปของ a1c · เลื่อนไปรอบ b

## ORACLE-EDIT ที่ต้องทำ (ผู้คุม)
- §4.11 ตามใบ (a1a: W-5 W-11 + I-6 — **a1a รันแล้ว 86/86** แปลว่าข้อสอบในทรีนี้รองรับแล้ว/ไม่แดง) · a1b: หมวด E + I-6 + **H-5 (เพิ่ม: ส่ง policy)** · a1c รูป VM (+`cabin.share` · `berth.shareSex?`) — a1c ไม่ได้รันในรอบนี้
- l1.4a2 L-2 รหัสเรือ `L2B`
- `TRIPS-DEFAULTS.md` คีย์สวิตช์ — ชุดที่อ่าน TRIPS-DEFAULTS (t0.1 t0.4c t0.4d t0.8 w1.2 w1.3 k1.1 …) อาจแดงจนกว่าจะเพิ่มแถว (ไม่ได้รัน)
- CC/OQ ตาม §4.11 · §8

## หนี้ / ยังไม่แน่ใจ
- ไม่ได้รันเพื่อนบ้านอื่น (t1.6 a1.1 a1c t0.8 w1.4 l1.2a2 …) — ผู้คุมรันที่ด่าน · จุดเสี่ยง: ชุดที่ตรึงรูป `DeparturePolicy`/รายการคีย์ DEP_KEYS · ชุดที่นับ SQL ของ `loadBerthMapVM` (ไม่มีคำสั่งเพิ่ม) · ชุดงานลบ (`runPdpaPurge` มีขั้น (6) + UNION ใหม่)
- ค่าตั้ง T31 ที่เสียบนร้านตอนนี้ทำให้ทุกเส้นที่โหลดค่าตั้งของรอบได้ `SETTINGS_INVALID` (รวมทัวร์) — ตามใบ §4.2
- ปิดทริป (`close.ts`) ไม่ล้างเพศ — พึ่งงานรายชั่วโมง (มติรอบ 6) · ไม่มี liveaboard ขายแยกเตียงจาก PUBLIC/เอเจนซี่ (L1.5)
- คิวรีก่อนขึ้นฐานจริง §4.1 = ผู้คุม

---
## รอบแก้ r1 (18 ธ.ค. 2569 · ตามผลตรวจโค้ด `reviews/L1.4a2-code-review.md` · มติผู้คุม: จุดเบี่ยง 6 ข้อรับทั้งหมด · แก้ MINOR 1–3)
### ทำ
- **MINOR 1** `pricing.ts`: บรรทัดที่ไม่มีเตียง (ทัวร์) ส่ง `berthSex`/`confirmShare`/`extraBerthPaxTypeId` ⇒ `VALIDATION {fields}` (แบบ `holdShapeError`) · `confirmShare` บนบรรทัดที่ไม่ใช่ BERTH (รวมเหมาเคบิน) ⇒ `VALIDATION {fields:["confirmShare"]}` · ไม่มีคำสั่งเพิ่ม · บรรทัดทัวร์ปกติไม่มีฟิลด์ ⇒ แฮชเดิม (R1-1 ตรวจกับสูตร `holdRequestHash`) · N-1 เท่าเดิม
- **MINOR 2** `berth-map.ts`: ไม่มี `canViewPassengers` ⇒ `cabin.share = {mode, allowedSex: null, needsShop, unknownSexOccupants: null, switchOn}` (ไม่มี `why`) · มีสิทธิ์ = ครบเหมือนเดิม · `berth.shareSex` เดิม · `berths-actions.ts` ไม่ต้องแก้ (ส่ง `trips.passenger.view` อยู่แล้ว)
- ข้อสอบเพิ่ม (ไม่แก้ข้อเดิม): `R1-1` (ก) · `R1-2` (ค) ใน `scripts/qc-trips-l1.4a2.mts` ก่อนกลุ่ม E

### หยุด — MINOR 3 ไม่ได้ทำ (ตามเงื่อนไขของผู้คุม: ข้อเดิมเปลี่ยนคำตอบเกิน 2 ข้อ)
- ถ้าตะกร้าที่ `unitIds` ครบทุกเตียงหลักตีเป็น WHOLE ⇒ ส่ง `berthSex` ได้ `SEX_NOT_NEEDED` และไม่มีเพศบนเตียง · ข้อเดิมที่ใช้บรรทัดแยกเตียงครบทั้งเคบิน + เพศ:
  - S-8 (`qc:808–:809` S3 F+M ⇒ SHARE_GENDER · S4 M+M ⇒ ok)
  - ตัวช่วย `femaleSold` (`qc:944` `ids(d,[cabin])` ทั้งเคบิน + เพศ F) ⇒ D-1 D-2 D-3 D-4 D-5 D-6 D-7 D-8 D-9 D-10 · X-6 (X19) — ฟิกซ์เจอร์ต้องการ "เตียงที่มีเพศ" จะไม่ได้เพศ/ล้มที่ quote
  - ราคา/ตัวนับ/ลำดับล็อกไม่เปลี่ยน (ประเภทเคบินเดียวกัน · เตียงชุดเดียวกัน) — ติดเฉพาะเงื่อนไขจำนวนข้อ
- ทางเลือกให้ผู้คุม: (ก) รับ MINOR 3 + ORACLE-EDIT `femaleSold` ให้ถือเตียงเดียว/สองครึ่งเคบินคนละบรรทัด และ S-8 ให้ใช้เตียงที่ไม่ครบเคบิน (ต้องมีเคบิน 3 เตียงหลักในฟิกซ์เจอร์) · (ข) คงรูปบรรทัดเป็นตัวตัดสิน (ตะกร้า = รูปบรรทัด · placeHold = อนุมาน) แล้วจดเป็นความต่างที่ตั้งใจ — จอใช้ `wholeCabinIds` อยู่แล้ว
- ข้อสอบ (ข) ไม่ได้เพิ่ม (ขึ้นกับ MINOR 3)

### ผล (หลังการแก้ครั้งสุดท้าย)
- `l1.4a2` 63/65 · แดง **D-8 D-10 = คำตอบเปลี่ยนตามมติ MINOR 2 (ต้อง ORACLE-EDIT)**:
  - D-8 `qc:1012` คาด `allowedSex "F"` กับผู้ไม่มีสิทธิ์ (`canViewPassengers:false`) ⇒ ตามมติต้องเป็น null · คง `switchOn true`
  - D-10 `qc:1025–:1027` อ่าน VM ด้วย `canViewPassengers:false` แล้วคาด `unknownSexOccupants 2` `why UNKNOWN_SEX` ⇒ ตามมติต้องอ่านด้วยผู้มีสิทธิ์ (หรือคาด null/ไม่มี why · `needsShop true` คงเดิม)
- `l1.4a1a` 86/86 · `l1.4a1b` 78/78 · `l1.4a1c` 22/22 · `t0.5` 130/130 · typecheck 0
- พิสูจน์กัด (ถอน pricing.ts + berth-map.ts กลับเป็น HEAD ชั่วคราว → รัน → คืนไฟล์): R1-1 แดง (quote ทัวร์ + confirmShare ได้ ok) · R1-2 แดง (ผู้ไม่มีสิทธิ์ได้ `allowedSex "F"`, `unknownSexOccupants 0`) · ผลรันนั้น 63/65

### MINOR 4–9 + หนี้ (จดเท่านั้น ไม่แก้)
4. `vtx` แปลง 23514 ทุกตัวเป็น BUSY ไม่บันทึกชื่อ constraint — หนี้: log ชื่อ constraint หรือจำกัด `TripUnit_share*`
5. แคชค่าตั้งของ `capacityRowsOf` ไม่มีชั้น VESSEL (ทางเตียงทุกทางส่ง policy ตรงวันนี้) — กับดักของ a3/L1.5
6. งานหลังทริปสแกน `shareSex IS NOT NULL` ไม่มีดัชนี + ขั้น (6) อยู่หลังขั้น 5 อาจถูกเบียดงบเวลา — ต้องมติ (ดัชนีบางส่วน/ย้ายลำดับ/งบของตัวเอง)
7. คำขอลบผู้เดินทาง: r0 ล้างเพศก่อน CAS ของคำขอใน r1 — ล้างเกินได้ (ฝั่งปลอดภัย · ทำซ้ำผลเดียว)
8. จอ: T31 เสียตกเป็น SAME_GENDER/false เงียบ ๆ ขณะทางถือได้ SETTINGS_INVALID
9. `berthAvailability` อ่าน `shareSex` เข้าหน่วยความจำ (ไม่ออกผล)
- หนี้จากผู้ตรวจ: repoint ย้ายแถวมีเพศข้ามเคบินไม่ตัดสินแชร์ใหม่ (L1.7) · ปิดสวิตช์/เปลี่ยน T31 แล้วเพศเดิมค้าง (OQ262) · ยืนยัน FAIL mode เมิน `berthSex` ของคำขอยืนยัน (จอรอบ b · REHOLD ต้องส่งซ้ำ) · `confirmShare` ไม่มีสิทธิ์แยก (OQ) · `why UNKNOWN_SEX` ตอนสวิตช์ปิดแม้มีเพศที่เก็บไว้ · ภาพ 08b B4/Q7 ขัด OC-1 · `trips.change.v1` bodyHash ต้อง `stripBerthSex` เมื่อ L1.7 เปิดแก้การจองเตียง
