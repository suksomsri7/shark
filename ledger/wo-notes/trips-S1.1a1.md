# wo-notes · TRIPS S1.1 รอบ a1 (ผู้สร้าง) — ทะเบียนผู้ให้บริการ · สินค้าภายนอก · ด่านกันขาย · สิทธิ์ 2 ตัว · migration เพิ่มอย่างเดียว

ใบ `ledger/trips-briefs/S1.1-current.md` · `S1.1.md` §2.1 §2.2 §2.4 §4 §5 · สัญญาข้อสอบ `ledger/wo-notes/trips-S1.1a1-oracle.md` (ทำตามทั้ง 8 OC ตามคำตัดสินผู้คุม) · ข้อสอบ `scripts/qc-trips-s1.1a1.mts` (72 ข้อ · ไม่แก้) · กิ่ง `wip/trips-s1.1` ฐาน 011661fbc · ระดับเต็ม

## สิ่งที่ทำ (ไฟล์ต่อหัวข้อ)
| หัวข้อ | ไฟล์ |
|---|---|
| migration `20270214000000_trips_s11_supplier` + down.sql (มือ): TripSupplier `contact jsonb?` `note text?` `vatRegistered boolean?` `sellerRole text NOT NULL DEFAULT 'SHOP_PRINCIPAL'` + `TripSupplier_sellerRole_check` · `TripProduct_supplier_check` (NOT VALID → VALIDATE ในไฟล์เดียว ⇒ จบ VALID) · ดัชนี `TripProduct_tenantId_supplierId_idx` | `prisma/migrations/20270214000000_trips_s11_supplier/` · `prisma/schema/supplier.prisma` · `prisma/schema/trips.prisma` (บรรทัด @@index) |
| ทะเบียน: list/get (view∨edit) · create/update(expectedUpdatedAt)/archive/restore (edit) · ไม่มีลบ · Party ชื่อ+ชนิดในธุรกรรมเดียว · audit `trips.supplier.*` ไม่มีช่องติดต่อ/หมายเหตุ (บอกแค่ `contactChanged`/`noteChanged`/`hasContact`) · P2002 (รวมยิงพร้อมกัน) ⇒ CODE_TAKEN · 40P01/40001 ซ้ำ 1 ครั้ง ⇒ BUSY · ไม่ import trips (productCount อ่าน TripProduct ตรงด้วย SQL ใส่ tenantId) | `src/lib/modules/supplier/{index,suppliers,suppliers-core}.ts` |
| สินค้าภายนอก: `createProduct` รับ SUPPLIER+supplierId (ผู้ให้บริการ FOR SHARE · ARCHIVED ⇒ SUPPLIER_ARCHIVED · ร้านอื่น ⇒ NOT_FOUND · คู่ผิด ⇒ INVALID_INPUT) · `setProductSupplier` (ผู้ให้บริการ FOR SHARE → สินค้า FOR UPDATE · ค่าเดิม ⇒ ok ไม่เขียน · BAD_STATE/PRODUCT_HAS_BOOKINGS/SUPPLIER_HAS_COSTS) · DTO `supplierId` `supplierName` · รายการสินค้า `sourceKind` `supplierId` + ตัวกรอง `source` | `trips/products.ts` · `trips/products-core.ts` · `trips/index.ts` (ส่งออก `setProductSupplier`) |
| ด่านกันขาย: `assertProductSellableInTx(tx, ref, opts?: {forSale?: true})` อ่าน `"sourceKind"` · forSale ∧ SUPPLIER ⇒ `SUPPLIER_NOT_WIRED` · ส่ง forSale เฉพาะ booking.ts:461 · capacity.ts:1006 · late-payment.ts:176 · publishProduct SUPPLIER ⇒ BAD_STATE (`// S1.2 ถอด`) | `trips/products.ts` · `trips/{booking,capacity,late-payment}.ts` (บรรทัดเดียวต่อไฟล์) |
| สิทธิ์ `trips.supplier.view` / `.edit` ในกลุ่ม trips | `core/permissions.ts` |
| ข้อความรหัสใหม่ th/en (`errors`) | `src/messages/{th,en}/trips.json` |
| ORACLE-EDIT ที่อนุมัติล่วงหน้า | `scripts/fitness.mts` (+`supplier→party`) · `scripts/qc-trips-a1.1.mts` (TripSupplier +4 คอลัมน์) — คอมเมนต์ `ORACLE-EDIT S1.1 a1` |

## เบี่ยงจากใบ / ตัดสินเอง
1. ~~พารามิเตอร์ชนิดของ `TripProductNotSellableError`~~ — **ผู้คุมสั่งถอด (19 ธ.ค.)** กลับเป็นชนิดแคบเดิม และปลดข้อห้าม `departures.ts` เฉพาะจุด :275: `SUPPLIER_NOT_WIRED` ⇒ `failOf("BAD_STATE")` (มาได้เฉพาะเมื่อส่ง forSale ซึ่งที่นี่ไม่ส่ง · ไม่เปลี่ยนผลรันจริง)
2. `trips/index.ts` ไม่อยู่ในรายการไฟล์เจ้าของ แต่ต้องส่งออก `setProductSupplier` (ธง SPS ของข้อสอบ) — แก้ 2 บรรทัด
3. `SOURCE_NOT_SUPPORTED` คงในชุดรหัส/ข้อความ (t0.2 ตรึงว่ามีรหัส) แต่ `createProduct` ไม่คืนแล้ว
4. ผลของ list/get เพิ่ม `canEdit` (ให้จอ b1 ซ่อนปุ่ม) · ~~get คืน `contact` ให้ผู้มี view~~ — r1 ข้อ 1 เปลี่ยนเป็นเฉพาะผู้มี edit
5. `code` ต้องเป็นตัวพิมพ์ใหญ่ตามรูป (ไม่แปลงให้) · ชื่อไม่บังคับไม่ซ้ำ (OC-3)
6. ข้อความ BAD_STATE ของ setProductSupplier เมื่อมีเรือ: "สินค้าที่ผูกเรือขายแบบนับที่นั่งของร้านเอง — ปลดเรือก่อนผูกผู้ให้บริการ"
7. คอมมิต "บริการ" รวมตัวด่าน `assertProductSellableInTx` + publish ไว้ด้วย (อยู่ใน products.ts ไฟล์เดียวกัน) · คอมมิต "ด่าน" = บรรทัดผู้เรียก 3 จุด

## ชุดเพื่อนบ้านที่แดงโดยสัญญาใบนี้ (ต้อง ORACLE-EDIT ผู้คุม · ไม่ได้แก้เอง)
- **qc-trips-t0.2 I-11** (83/84): ตรึง `createProduct {sourceKind SUPPLIER}` ไม่มี supplierId ⇒ `SOURCE_NOT_SUPPORTED` · ใบนี้ (P-2) ตรึง ⇒ `INVALID_INPUT` — ขัดกันโดยตรง
- **qc-trips-t1.7** (51/111): (ก) ฟิกซ์เจอร์ `mkProd("PS", …, {source: "SUPPLIER"})` (`qc-trips-t1.7.mts:680` · :672) ใส่ SUPPLIER ไม่มี supplierId ⇒ ชน `TripProduct_supplier_check` (CHECK VALID ที่ใบ/M-3 บังคับ) ⇒ ตั้งร้านล้ม ข้อที่พึ่งฟิกซ์เจอร์แดงต่อกัน (54 บรรทัดอ้าง CHECK · AC-* แดงเพราะรอบ DEP.AC ไม่ถูกสร้าง — อนุมาน) · แก้: ฟิกซ์เจอร์ใส่แถว TripSupplier + supplierId · (ข) **R-20** `LEVEL_SNAP` ตรึงชุดคีย์ต่อระดับ — `src/lib/staff/levels.ts:128–130` ใส่ `trips.supplier.view` ใน VIEW และ `.edit` ใน USE เอง (คีย์ read/write ของโมดูล) ⇒ ผู้คุมตัดสิน: รับเข้า snapshot หรือให้เป็นคีย์อ่อนไหว (แบบ trips.cost.*)

## หนี้ / ส่งต่อ
- **MU-14**: X-2 แยก "archive มี FOR UPDATE" ไม่ออก (UPDATE ของ archive รอล็อก FOR SHARE ของตัวขวางเองอยู่แล้ว) — ข้อสอบรอบหน้าควรวัดแบบอื่น (เช่น ตัวขวางถือ FOR KEY SHARE / ตรวจว่าล็อกถูกขอก่อนอ่านสถานะ)
- `migrate diff` ฐาน→schema ยังเสนอ DROP NND ของเดิม 4 ตัวฝั่ง Trip (`TripSupplierCost_dims_key` · `TripPrice_dims_key` · `TripLinkStat_…_key` · `TripDeparture_productId_optionId_startsAt_key`) (ของเดิม A1.1 · ไม่รับ)
- S1.2: ถอด `SUPPLIER_NOT_WIRED` (products.ts ด่าน + publishProduct `// S1.2 ถอด`) · ใช้ `contact`/`defaultChannel`
- a2: `supplier/costs*.ts` · ต้นทุน (ใบนี้ไม่มีตัวเลขต้นทุนใน DTO/VM ใด)
- `updateSupplier` เปลี่ยน `name` ไม่อัปเดตชื่อ Party (Party ชื่อเดิม · S1.3 ผูกบัญชี)
- `listSuppliers` เพดาน 500 แถว (ไม่มีแบ่งหน้า)

## ผลตรวจ (รันจริง · หลังการแก้โค้ดครั้งสุดท้าย)
- `qc-trips-s1.1a1` **72/72** · NOTBUILT 0 · SKIP 0 · ร้านชั่วคราวเหลือ 0
- typecheck เต็ม (`pnpm typecheck` ผ่าน iso 14G) **0** · typecheck ไฟล์ที่แตะ (tsconfig ชั่วคราว) 0
- `qc-trips-a1.1` 125/125 (หลัง ORACLE-EDIT) · `qc-trips-t1.6` 125/125 · `qc-trips-l1.3b-svc` 54/54 · `qc-trips-a2.2a` 89/89 · `pnpm fitness` 73/73 (pre-commit ทุกคอมมิตเขียว)
- `qc-trips-t0.2` 83/84 (I-11) · `qc-trips-t1.7` 51/111 — ดูหัวข้อ "ชุดเพื่อนบ้านที่แดง" ด้านบน
- `migrate deploy` + `generate` บนฐาน QC เลน (ep-red-cake) · `migrate diff` ฐาน→schema: ~~ฝั่ง Trip* เหลือแค่ DROP `TripSupplierCost_dims_key`~~ (grep แคบไป) — ผลเต็มดูหัวข้อ r1 ท้ายไฟล์ (DROP NND ฝั่ง Trip 4 ตัว ของเดิมทั้งหมด) · ตรวจก่อน: แถว TripProduct เดิม 6 แถว OWN+NULL ทั้งหมด

## mutant (ใส่ → รันชุดเต็ม → คืนด้วย git checkout · ต้นไม้สะอาดหลังรัน)
| ตัว | แก้ | ชุดแดง |
|---|---|---|
| MU-1 | ถอด forSale ที่ booking.ts lockProductsInTx | G-4 G-8 F-4 (G-2/G-3/G-6 ยังเขียวเพราะทางถือของ holdTrips/bookTripsNow ผ่าน capacity productGateInTx ที่ยังส่ง forSale — ด่านสองชั้น) |
| MU-4 | ส่ง forSale ที่ departures.ts:272 | G-10 F-4 |
| MU-5 | ถอดด่าน SUPPLIER ใน publishProduct | G-12 |
| MU-6 | lockSupplierShared ไม่ตรวจ ARCHIVED | P-3 P-9 A-3 X-1 |
| MU-9 | คำสั่งเขียนทะเบียนตรวจสิทธิ์ view | S-2 A-3 |
| MU-14 | archive/restore ไม่ FOR UPDATE | **รอด (72/72)** — ข้อสังเกตต่อข้อสอบ: UPDATE ของ archive เองต้องรอล็อกแถวที่ตัวขวางถือ FOR SHARE อยู่แล้ว X-2 จึงแยกไม่ออก (ตัวกลายพันธุ์เทียบเท่าในผล เพราะ updateMany มี `status = เดิม`) · โค้ดจริงมี FOR UPDATE |

## รอบแก้ตามคำตัดสินผู้คุม (19 ธ.ค.)
- ORACLE-EDIT (ผู้คุมอนุมัติ · คอมเมนต์ `ORACLE-EDIT S1.1 a1`): `qc-trips-t0.2` I-11 ⇒ INVALID_INPUT · `qc-trips-t1.7` ฟิกซ์เจอร์ PS สร้างแถว TripSupplier แล้วใส่ supplierId (การจองของชุดเป็นแถวดิบ mkBk ไม่ผ่านทางขาย ⇒ ไม่ต้องพลิก OWN→SUPPLIER) · LEVEL_SNAP รับ `trips.supplier.view` (VIEW+USE) `trips.supplier.edit` (USE)
- ถอดพารามิเตอร์ชนิด + departures.ts:275 (ข้อ 1 ด้านบน)
- grep ชุดข้อสอบที่สร้าง/ขายสินค้า SUPPLIER: `qc-trips-l1.3b.mts:224` · `qc-trips-l1.3a1.mts:567` · `qc-trips-t1.7a2.mts:416` · `qc-trips-t0.1.mts:314` (CHECK literal) — รันแล้ว ผลอยู่ในรายงาน (ไม่แก้)

## รอบแก้เดียวจากผู้ตรวจโค้ดอิสระ (r1 · ผู้คุม 19 ธ.ค.)
| ข้อ | ทำ | ที่ |
|---|---|---|
| 1 MAJOR | `contact` `paymentTerms` `note` คืนเฉพาะ `canEdit` · view ได้ `hasContact` `vatRegistered` `sellerRole` `payeeType` `productCount` · แก้ oracle.md §2 + ใบ S1.1-current §2 + S1.1.md §3 | `supplier/suppliers.ts` `dto()` · `suppliers-core.ts` (คีย์ optional) |
| 2 | `joinWaitlistTx`: `INSERT … SELECT … WHERE NOT EXISTS (สินค้า SUPPLIER)` ในคำสั่งเดิม → ไม่มีแถว ⇒ สาธารณะ/เอเจนซี่ NOT_FOUND · พนักงาน SLOT_CLOSED (รุ่นแรกอ่าน sourceKind แยก 1 คำสั่ง ⇒ `qc-trips-l1.3a1` N-8 ตรึงจำนวน SQL ของ joinWaitlist 12 ได้ 13 จึงย้ายเข้า INSERT) · รอบที่ยังมีที่พอ ⇒ STATE_CONFLICT เดิมก่อนถึงด่าน · `offerNextInTx`: `NOT EXISTS` ในคำสั่งอ่านรายการรอเดิม | `trips/capacity.ts` |
| 3 | hold ACTIVE บนรอบของสินค้า ⇒ `PRODUCT_HAS_BOOKINGS` | `trips/products.ts` setProductSupplier |
| 4 | audit ไม่เก็บ `paymentTerms.note` — `termsForAudit` + ธง `termsNoteChanged` | `suppliers.ts` · `suppliers-core.ts` |
| 5 | ค่าเดิม (SUPPLIER S) ขณะ S ถูกเก็บ ⇒ ok ไม่เขียน (ตัดสิน ARCHIVED หลังเช็กค่าเดิม · createProduct ยังปฏิเสธ) | `products.ts` |
| 6 | `listSuppliers` คืน `truncated` (อ่าน 501 แถว ตัดเหลือ 500) | `suppliers.ts` |
| 7 | **ไม่แก้ไฟล์ migration** — `migration.sql` ลงฐานเลนแล้ว แก้คอมเมนต์ = checksum เปลี่ยน · จดแทน: คอมเมนต์ "NOT VALID ก่อน (ไม่ล็อกยาวตอนเพิ่ม)" **ไม่จริง** — Prisma รันทั้งไฟล์เป็นธุรกรรมเดียว ล็อก ACCESS EXCLUSIVE ของ ADD CONSTRAINT ถือจนจบ VALIDATE · ตาราง TripProduct เล็ก ยอมรับ · deploy prod ช่วงคนน้อย | — |
| 8 | `migrate diff` ฐานเลน→schema ทั้งก้อน (ด้านล่าง) | — |

ข้อตัดสินเอง r1: ด่านรายการรอใช้เงื่อนไข `sourceKind` ในคำสั่งเดิม แทน `productGateInTx` เพราะ (ก) ทั้งสองจุดอยู่หลังล็อกรอบ (1a) — `productGateInTx` ล็อกสินค้า FOR SHARE จะกลับลำดับล็อก (ทางขายล็อกสินค้าก่อนรอบ) (ข) `productGateInTx` ตรวจ ARCHIVED/ตัวเลือกปิดด้วย ⇒ เปลี่ยนผลของสินค้าร้านเอง (ผิดข้อ "ผลเดิมทุกบิต") · ทั้งสองจุดไม่เพิ่มคำสั่ง SQL (ชุดนับคำสั่ง SQL ทางทัวร์ไม่ขยับ)

### ORACLE-EDIT r1 (อนุมัติ · `// ORACLE-EDIT S1.1 a1 r1`) — `qc-trips-s1.1a1` 72 ⇒ 81 ข้อ
R-13 (ฉ view/edit) · R-14 (ซ productCount ข้ามร้าน + truncated) · P-13 (ช hold ACTIVE) · P-14 (ซ supplierName ข้ามร้าน + ข้อ 5) · G-13 (ก ฝากชื่อ) · G-14 (ก เสนอที่ · ตัวควบคุม OWN ในข้อ) · G-15 (จ moveSold) · X-5 (ข createProduct ∥ เก็บ) · X-6 (ค update ∥ update) · A-2 (ง paymentTerms.note)

### หนี้ (r1)
- เปลี่ยน `payeeType` ไม่แก้ `Party.kind` (S1.3)
- ทะเบียนระดับร้าน แต่ด่านระดับหน่วย: ผู้จัดการหน่วย B เก็บ/แก้ผู้ให้บริการที่หน่วย A ใช้ได้ (ตามใบ · รอเจ้าของรับทราบ)
- `runTx` แปลง 23505 ทุกตัวเป็น `CODE_TAKEN` (วันนี้ unique เดียวที่ชนได้คือ tenantId+code)
- mutant "ถอด `status: DRAFT` จาก updateMany ของ setProductSupplier" ยังไม่มีข้อสอบ
- `updateSupplier` เปลี่ยน `name` ไม่ตามไปที่ Party · `listSuppliers` เพดาน 500 (มี `truncated` แล้ว ยังไม่มีแบ่งหน้า)

### `prisma migrate diff --from-config-datasource --to-schema prisma/schema --script` (ฐานเลน ep-red-cake · 19 ธ.ค. หลัง migration นี้)
สรุป: **ผู้ตรวจสงสัยถูก — DROP NND ฝั่ง Trip มี 4 ตัว ไม่ใช่ 1** (ครั้งแรกผม grep แค่ TripSupplier/TripProduct): `TripSupplierCost_dims_key` · `TripPrice_dims_key` · `TripLinkStat_unitId_day_channel_linkId_key` · `TripDeparture_productId_optionId_startsAt_key` = รายการ NND ที่หัว `trips.prisma`/`supplier.prisma` บอกให้ไม่รับอยู่แล้ว · นอกนั้น `VesselCabinType_unitId_vesselId_code_key` · `TicketChannelQuota_sessionId_ticketTypeId_channel_key` (ของ liveaboard/ticket เดิม) และก้อน Hr* (ตาราง/enum/ดัชนีที่ฐานเลนมีจากกิ่งอื่น) — **ไม่มีบรรทัดใดมาจาก migration `trips_s11_supplier`** (ไม่มี TripSupplier คอลัมน์/CHECK/ดัชนี TripProduct ใน diff)

<details><summary>ผลเต็ม (233 บรรทัด)</summary>

```sql
-- AlterEnum
BEGIN;
CREATE TYPE "HrAttendanceJudgement_new" AS ENUM ('ON_TIME', 'LATE', 'DAY_OFF', 'NO_SCHEDULE');
ALTER TABLE "HrAttendance" ALTER COLUMN "judgement" TYPE "HrAttendanceJudgement_new" USING ("judgement"::text::"HrAttendanceJudgement_new");
ALTER TYPE "HrAttendanceJudgement" RENAME TO "HrAttendanceJudgement_old";
ALTER TYPE "HrAttendanceJudgement_new" RENAME TO "HrAttendanceJudgement";
DROP TYPE "public"."HrAttendanceJudgement_old";
COMMIT;

-- DropForeignKey
ALTER TABLE "HrAttendance" DROP CONSTRAINT "HrAttendance_rosterEntryId_fkey";

-- DropForeignKey
ALTER TABLE "HrEmployeeUnit" DROP CONSTRAINT "HrEmployeeUnit_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "HrLeave" DROP CONSTRAINT "HrLeave_policyId_fkey";

-- DropForeignKey
ALTER TABLE "HrLeaveBalanceTxn" DROP CONSTRAINT "HrLeaveBalanceTxn_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "HrLeaveBalanceTxn" DROP CONSTRAINT "HrLeaveBalanceTxn_leaveId_fkey";

-- DropForeignKey
ALTER TABLE "HrLeaveBalanceTxn" DROP CONSTRAINT "HrLeaveBalanceTxn_policyId_fkey";

-- DropForeignKey
ALTER TABLE "HrOnboardingTask" DROP CONSTRAINT "HrOnboardingTask_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "HrOtRequest" DROP CONSTRAINT "HrOtRequest_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "HrReviewNote" DROP CONSTRAINT "HrReviewNote_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "HrRosterEntry" DROP CONSTRAINT "HrRosterEntry_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "HrRosterEntry" DROP CONSTRAINT "HrRosterEntry_shiftId_fkey";

-- DropForeignKey
ALTER TABLE "HrShiftSwapRequest" DROP CONSTRAINT "HrShiftSwapRequest_fromEntryId_fkey";

-- DropForeignKey
ALTER TABLE "HrTimeCorrection" DROP CONSTRAINT "HrTimeCorrection_attendanceId_fkey";

-- DropForeignKey
ALTER TABLE "HrTimeCorrection" DROP CONSTRAINT "HrTimeCorrection_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "HrWorkEntry" DROP CONSTRAINT "HrWorkEntry_employeeId_fkey";

-- DropIndex
DROP INDEX "AgentRate_dims_key";

-- DropIndex
DROP INDEX "DormUtilityRate_unitId_buildingId_kind_periodKey_key";

-- DropIndex
DROP INDEX "HrAttendance_rosterEntryId_idx";

-- DropIndex
DROP INDEX "HrEmployee_systemId_employmentStatus_idx";

-- DropIndex
DROP INDEX "HrEmployee_systemId_unitId_idx";

-- DropIndex
DROP INDEX "HrPayAdjustment_systemId_sourceType_idx";

-- DropIndex
DROP INDEX "HrPayrollRun_systemId_periodKey_idx";

-- DropIndex
DROP INDEX "TicketChannelQuota_sessionId_ticketTypeId_channel_key";

-- DropIndex
DROP INDEX "TripDeparture_productId_optionId_startsAt_key";

-- DropIndex
DROP INDEX "TripLinkStat_unitId_day_channel_linkId_key";

-- DropIndex
DROP INDEX "TripPrice_dims_key";

-- DropIndex
DROP INDEX "TripSupplierCost_dims_key";

-- DropIndex
DROP INDEX "VesselCabinType_unitId_vesselId_code_key";

-- AlterTable
ALTER TABLE "HrAttendance" DROP COLUMN "accuracyM",
DROP COLUMN "deviceId",
DROP COLUMN "lat",
DROP COLUMN "lng",
DROP COLUMN "photoKey",
DROP COLUMN "rosterEntryId",
DROP COLUMN "source";

-- AlterTable
ALTER TABLE "HrEmployee" DROP COLUMN "contractEndAt",
DROP COLUMN "employmentStatus",
DROP COLUMN "linkApprovedById",
DROP COLUMN "pinHash",
DROP COLUMN "pinSetAt",
DROP COLUMN "probationEndAt",
DROP COLUMN "unitId";

-- AlterTable
ALTER TABLE "HrLeave" DROP COLUMN "attachmentKey",
DROP COLUMN "days",
DROP COLUMN "filedById",
DROP COLUMN "halfDay",
DROP COLUMN "hours",
DROP COLUMN "policyId";

-- AlterTable
ALTER TABLE "HrPayAdjustment" DROP COLUMN "sourceRef",
DROP COLUMN "sourceType";

-- AlterTable
ALTER TABLE "HrPayrollItem" DROP COLUMN "lawRowIds",
DROP COLUMN "ytdJson";

-- AlterTable
ALTER TABLE "HrPayrollRun" DROP COLUMN "accountSystemId",
DROP COLUMN "approvedAt",
DROP COLUMN "approvedById",
DROP COLUMN "bankFileKey",
DROP COLUMN "createdById",
DROP COLUMN "engineVersion",
DROP COLUMN "filingJson",
DROP COLUMN "reversedAt",
DROP COLUMN "reversedById";

-- AlterTable
ALTER TABLE "HrSalaryProfile" DROP COLUMN "dailyRateSatang",
DROP COLUMN "hourlyRateSatang",
DROP COLUMN "payType";

-- DropTable
DROP TABLE "HrEmployeeUnit";

-- DropTable
DROP TABLE "HrHoliday";

-- DropTable
DROP TABLE "HrLawTable";

-- DropTable
DROP TABLE "HrLeaveBalanceTxn";

-- DropTable
DROP TABLE "HrLeavePolicy";

-- DropTable
DROP TABLE "HrOnboardingTask";

-- DropTable
DROP TABLE "HrOtRequest";

-- DropTable
DROP TABLE "HrReviewNote";

-- DropTable
DROP TABLE "HrRosterEntry";

-- DropTable
DROP TABLE "HrShift";

-- DropTable
DROP TABLE "HrShiftSwapRequest";

-- DropTable
DROP TABLE "HrTimeCorrection";

-- DropTable
DROP TABLE "HrWorkEntry";

-- DropEnum
DROP TYPE "HrClockSource";

-- DropEnum
DROP TYPE "HrEmploymentStatus";

-- DropEnum
DROP TYPE "HrHalfDay";

-- DropEnum
DROP TYPE "HrHolidayKind";

-- DropEnum
DROP TYPE "HrLawKind";

-- DropEnum
DROP TYPE "HrLawStatus";

-- DropEnum
DROP TYPE "HrLeaveTxnKind";

-- DropEnum
DROP TYPE "HrOnboardingKind";

-- DropEnum
DROP TYPE "HrOtTiming";

-- DropEnum
DROP TYPE "HrPaySource";

-- DropEnum
DROP TYPE "HrPayType";

-- DropEnum
DROP TYPE "HrRequestStatus";

-- DropEnum
DROP TYPE "HrReviewNoteKind";

-- DropEnum
DROP TYPE "HrRosterSource";

-- DropEnum
DROP TYPE "HrSwapStatus";

-- DropEnum
DROP TYPE "HrWorkEntryKind";

-- CreateIndex
CREATE UNIQUE INDEX "HrPayrollRun_tenantId_systemId_periodKey_key" ON "HrPayrollRun"("tenantId", "systemId", "periodKey");
```
</details>

### ผลตรวจรอบ r1 (รันจริง)
- typecheck เต็ม 0 (หลังคอมมิตสุดท้าย 910392497) · fitness 73/73
- `qc-trips-s1.1a1` **81/81** · `qc-trips-t0.4` 107/107 (รายการรอ) · `qc-trips-t1.6` 125/125 · `qc-trips-l1.3a1` 76/77 (V-3 ด้านล่าง · N-8 เขียวหลังย้ายด่านเข้า INSERT) — รันหลังคอมมิตสุดท้าย
- รันบน 7c64e7416 (ก่อนย้ายด่าน join · ต่างกันเฉพาะ joinWaitlistTx): `qc-trips-t0.2` 84/84 · `qc-trips-t1.7` 111/111 · `qc-trips-a1.1` 125/125 · `qc-trips-l1.3b-svc` 54/54 · `qc-trips-a2.2a` 89/89 · `qc-trips-t0.1` 96/96
- mutant r1: MU-17 (join ไม่กัน) ⇒ G-13 · MU-18 (offer ไม่กรอง) ⇒ G-14 · MU-19 (ไม่นับ hold) ⇒ P-13 · MU-20 (view เห็น contact) ⇒ R-13 · MU-4 ซ้ำหลังแก้ departures ⇒ G-10 F-4

### ชุดจาก grep (ข้อ 5 ของผู้คุม · ไม่แก้ · รอคำตัดสิน)
| ชุด | ผล | เหตุ |
|---|---|---|
| `qc-trips-t1.7a2` | 🔴 50/133 | ฟิกซ์เจอร์ `:416` `mkProd("PS", …, {source: "SUPPLIER"})` แบบเดียวกับ t1.7 ⇒ ชน `TripProduct_supplier_check` (84 บรรทัด) — แก้แบบ t1.7 ได้ |
| `qc-trips-l1.3a1` V-3 | 🔴 | ฟิกซ์เจอร์ `:567` `{sourceKind: "SUPPLIER"}` ไม่มี supplierId ⇒ ชน CHECK · ข้อตรวจ "LIVEABOARD ไม่ใช่ OWN ⇒ BAD_STATE" ยังใช้ได้ถ้าฟิกซ์เจอร์ผูก TripSupplier |
| `qc-trips-l1.3b` | ⏭️ ไม่ได้รัน (ทุกข้อ SKIP "ไม่มี --base" — ชุดจอ ต้องมีเซิร์ฟเวอร์) | ฟิกซ์เจอร์ `:224` `{sourceKind: "SUPPLIER"}` ผ่าน `:210` จะชน CHECK แบบเดียวกัน (อนุมานจากโค้ด) |
| `qc-trips-t0.1` | ✅ 96/96 | `:314` ตรวจชุดค่า CHECK เท่านั้น |

### ORACLE-EDIT ฟิกซ์เจอร์ 3 ชุด (ผู้คุมอนุมัติ 19 ธ.ค. · 5be511d6d)
`qc-trips-t1.7a2` PS · `qc-trips-l1.3a1` V-3 · `qc-trips-l1.3b` PSUP — สร้างแถว TripSupplier แล้วใส่ supplierId (ไม่มีชุดไหนขาย/ถือที่สินค้า SUPPLIER ผ่านทางขาย: t1.7a2 การจองเป็นแถวดิบ · l1.3a1/l1.3b ใช้แค่ด่านผูกเรือ/จอ) · ผล: t1.7a2 133/133 · l1.3a1 77/77 · l1.3b-svc 54/54 · s1.1a1 81/81 · `l1.3b` (ชุดจอ) ผู้คุมรันเองบน build · typecheck ไฟล์ข้อสอบที่แก้ (tsconfig ชั่วคราว) 0
