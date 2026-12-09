-- TRIPS T1.5 รอบ a1 (ledger/trips-briefs/T1.5.md §2 + มติผู้คุม รอบ 1 [M2 M5 · MINOR 1 2 8 9] + รอบ 2 [SN-1] + รอบ 3 [D2 TripCrewReport])
--   ตารางใหม่ 5 ตาราง (ต่อท้ายอย่างเดียวยกเว้น TripCrewLink ที่ตั้ง revokedAt/lastUsedAt) · คอลัมน์ใหม่ใน TripBooking 3 ตัว · AgentCommission 2 ตัว
--   ขยาย CHECK tender ของ TripMoneyEvent เพิ่มค่า NONE (OQ183 · ชุดใหม่ครอบชุดเดิม · ไม่ใช่ add-only แท้ — ผู้คุมอนุญาต)
--   ไม่มี FK (แบบตาราง Trip* อื่น) · ไม่มี backfill · ค่าเริ่มคงที่ ⇒ PG ไม่เขียนทั้งตาราง
-- ตรวจก่อนลง (ผู้คุมรัน: ฐาน QC ทุกเลน + ฐานหลัก + prod · คาดทุกตัว 0):
--   SELECT count(*) FROM "TripBooking" WHERE status IN ('TRAVELLED','NO_SHOW');
--   SELECT count(*) FROM "TripMoneyEvent" WHERE kind = 'REVENUE_RECOGNISED';
--   SELECT count(*) FROM "TripCheckin";
--   SELECT count(*) FROM "AgentCommission" WHERE status NOT IN ('PENDING','VOID');
--   SELECT count(*) FROM "AgentCommission" WHERE "earnedAt" IS NOT NULL;
--   SELECT count(*) FROM "TripMoneyEvent" WHERE tender NOT IN ('CASH','PROMPTPAY','TRANSFER','CARD','AGENCY');
-- ถอย: down.sql ข้างไฟล์นี้ (ไม่รันอัตโนมัติ · ห้ามแตะแถว _prisma_migrations — ถอยด้วย migration ตามหลังที่มีเนื้อหาเดียวกับ down.sql)

-- 1. แถวปิดทริป (ใช้ในรอบ a2 · รอบ a1 แค่สร้างตาราง) — unique ต่อรอบ = ตัวกันปิดซ้ำ · noShowFixUntil ตรึงตอนปิด (M2)
--    travelledCount / noShowCount = ค่า ณ ตอนปิด (แก้ไม่มาไม่ได้ปรับตัวเลขนี้ · MINOR 10)
CREATE TABLE "TripDepartureClose" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "departureId" TEXT NOT NULL,
    "closedAt" TIMESTAMP(3) NOT NULL,
    "closedByKind" TEXT NOT NULL,
    "closedById" TEXT,
    "planHash" TEXT NOT NULL,
    "travelledCount" INTEGER NOT NULL DEFAULT 0,
    "noShowCount" INTEGER NOT NULL DEFAULT 0,
    "notes" JSONB,
    "noShowFixUntil" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TripDepartureClose_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TripDepartureClose_tenantId_departureId_key" ON "TripDepartureClose"("tenantId", "departureId");
CREATE INDEX "TripDepartureClose_tenantId_noShowFixUntil_idx" ON "TripDepartureClose"("tenantId", "noShowFixUntil");

-- 2. เหตุการณ์เช็กอิน (ต่อท้ายอย่างเดียว · โค้ดไม่มีทางแก้/ลบ) — คีย์ซ้ำต่อ (ร้าน, รอบ, ผู้กระทำ) (MINOR 8 · มติรอบ 2 ข้อ 1)
--    bookingId ว่างได้: เหตุการณ์ที่ถูกปฏิเสธเพราะหาการจองของรอบนี้ไม่พบ (QR ปลอม/ร้านอื่น/หน่วยอื่น) ไม่จดเลขการจองนอกรอบ
--    receivedAt = นาฬิกาเซิร์ฟเวอร์ · deviceAt = แสดงอย่างเดียว
CREATE TABLE "TripCheckinEvent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "departureId" TEXT NOT NULL,
    "bookingId" TEXT,
    "kind" TEXT NOT NULL,
    "paxCount" INTEGER NOT NULL,
    "epoch" INTEGER NOT NULL DEFAULT 0,
    "deviceId" TEXT NOT NULL,
    "deviceAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "actorKind" TEXT NOT NULL,
    "actorRef" TEXT NOT NULL,
    "eventKey" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "reason" TEXT,

    CONSTRAINT "TripCheckinEvent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TripCheckinEvent_tenantId_departureId_actorRef_eventKey_key" ON "TripCheckinEvent"("tenantId", "departureId", "actorRef", "eventKey");
CREATE INDEX "TripCheckinEvent_bookingId_idx" ON "TripCheckinEvent"("bookingId");
CREATE INDEX "TripCheckinEvent_departureId_receivedAt_idx" ON "TripCheckinEvent"("departureId", "receivedAt");

-- 3. การจอง: จำนวนที่เช็กอินแล้ว (รวมแบบ max) · เวลาเช็กอินครั้งแรก · รุ่นของการยกเลิกเช็กอิน (MINOR 8)
ALTER TABLE "TripBooking" ADD COLUMN "checkedInPax" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "TripBooking" ADD COLUMN "checkinAt" TIMESTAMP(3);
ALTER TABLE "TripBooking" ADD COLUMN "checkinEpoch" INTEGER NOT NULL DEFAULT 0;
-- มติผู้คุม รอบ 4 ข้อ 6: เวลาที่การจองถูกปิดรายการทีหลัง (closeLateBooking ของรอบ a2 · หน้าต่างแก้ = closedOutAt + 48 ชม.) — รอบ a1 เพิ่มคอลัมน์อย่างเดียว
ALTER TABLE "TripBooking" ADD COLUMN "closedOutAt" TIMESTAMP(3);

-- 4. ลิงก์ทีมงาน (ไกด์/คนขับอิสระ) — เก็บ sha256 ของโทเค็นเท่านั้น (hex 64) · หมดอายุ · เพิกถอน
CREATE TABLE "TripCrewLink" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "departureId" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "vehicleRunId" TEXT,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "revokedById" TEXT,
    "createdById" TEXT NOT NULL,
    "lastUsedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TripCrewLink_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TripCrewLink_tokenHash_key" ON "TripCrewLink"("tokenHash");
CREATE INDEX "TripCrewLink_departureId_idx" ON "TripCrewLink"("departureId");

-- 5. สถานะจุดรับของคนขับ (รอบ c · รอบ a1 แค่สร้างตาราง · ต่อท้ายอย่างเดียว)
CREATE TABLE "TripPickupEvent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "stage" TEXT NOT NULL,
    "etaMin" INTEGER,
    "eventKey" TEXT NOT NULL,
    "actorKind" TEXT NOT NULL,
    "actorRef" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripPickupEvent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "TripPickupEvent_tenantId_runId_actorRef_eventKey_key" ON "TripPickupEvent"("tenantId", "runId", "actorRef", "eventKey");
CREATE INDEX "TripPickupEvent_runId_at_idx" ON "TripPickupEvent"("runId", "at");

-- 6. บันทึกของไกด์ส่งร้าน (มติรอบ 3 D2 · ต่อท้ายอย่างเดียว · ส่งซ้ำ = แถวใหม่ · ร้านอ่านแถวล่าสุด) — ตัวเลขมา/ไม่มาคิดที่เซิร์ฟเวอร์ ณ เวลาส่ง
CREATE TABLE "TripCrewReport" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "departureId" TEXT NOT NULL,
    "actorKind" TEXT NOT NULL,
    "actorRef" TEXT NOT NULL,
    "bookingsCheckedIn" INTEGER NOT NULL DEFAULT 0,
    "bookingsNotCheckedIn" INTEGER NOT NULL DEFAULT 0,
    "paxCheckedIn" INTEGER NOT NULL DEFAULT 0,
    "paxExpected" INTEGER NOT NULL DEFAULT 0,
    "incident" TEXT,
    "equipment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TripCrewReport_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "TripCrewReport_departureId_createdAt_idx" ON "TripCrewReport"("departureId", "createdAt");

-- 7. ค่าคอมฯ ที่ได้สิทธิ์ (ไม่รวม VAT ทุกโหมด · M5) — รอบ a1 เพิ่มคอลัมน์อย่างเดียว ไม่มีโค้ดเขียน
ALTER TABLE "AgentCommission" ADD COLUMN "earnedSatang" INTEGER;
ALTER TABLE "AgentCommission" ADD COLUMN "earnedVatSatang" INTEGER;

-- SQL มือ (CHECK · ชื่อ "<Table>_<col>_check")
ALTER TABLE "TripDepartureClose" ADD CONSTRAINT "TripDepartureClose_closedByKind_check" CHECK ("closedByKind" IN ('STAFF', 'SYSTEM'));
ALTER TABLE "TripDepartureClose" ADD CONSTRAINT "TripDepartureClose_counts_check" CHECK ("travelledCount" >= 0 AND "noShowCount" >= 0);

ALTER TABLE "TripCheckinEvent" ADD CONSTRAINT "TripCheckinEvent_kind_check" CHECK ("kind" IN ('CHECKIN', 'UNDO'));
ALTER TABLE "TripCheckinEvent" ADD CONSTRAINT "TripCheckinEvent_result_check" CHECK ("result" IN ('APPLIED', 'DUPLICATE', 'NO_EFFECT', 'LATE_AFTER_CLOSE', 'REJECTED'));
ALTER TABLE "TripCheckinEvent" ADD CONSTRAINT "TripCheckinEvent_actorKind_check" CHECK ("actorKind" IN ('STAFF', 'CREW_LINK'));
ALTER TABLE "TripCheckinEvent" ADD CONSTRAINT "TripCheckinEvent_paxCount_check" CHECK ("paxCount" >= 0 AND "paxCount" <= 999);
ALTER TABLE "TripCheckinEvent" ADD CONSTRAINT "TripCheckinEvent_epoch_check" CHECK ("epoch" >= 0);
ALTER TABLE "TripCheckinEvent" ADD CONSTRAINT "TripCheckinEvent_eventKey_check" CHECK ("eventKey" ~ '^[A-Za-z0-9:_-]{8,120}$');
ALTER TABLE "TripCheckinEvent" ADD CONSTRAINT "TripCheckinEvent_deviceId_check" CHECK (char_length("deviceId") BETWEEN 1 AND 64);
ALTER TABLE "TripCheckinEvent" ADD CONSTRAINT "TripCheckinEvent_reason_check" CHECK ("reason" IS NULL OR "reason" ~ '^[A-Z_]{2,40}$');
ALTER TABLE "TripCheckinEvent" ADD CONSTRAINT "TripCheckinEvent_applied_check" CHECK ("result" <> 'APPLIED' OR "bookingId" IS NOT NULL);

ALTER TABLE "TripBooking" ADD CONSTRAINT "TripBooking_checkedInPax_check" CHECK ("checkedInPax" >= 0);
ALTER TABLE "TripBooking" ADD CONSTRAINT "TripBooking_checkinEpoch_check" CHECK ("checkinEpoch" >= 0);

ALTER TABLE "TripCrewLink" ADD CONSTRAINT "TripCrewLink_role_check" CHECK ("role" IN ('GUIDE', 'DRIVER'));
ALTER TABLE "TripCrewLink" ADD CONSTRAINT "TripCrewLink_tokenHash_check" CHECK ("tokenHash" ~ '^[0-9a-f]{64}$');

ALTER TABLE "TripPickupEvent" ADD CONSTRAINT "TripPickupEvent_stage_check" CHECK ("stage" IN ('EN_ROUTE', 'ARRIVED', 'PICKED', 'NOT_FOUND', 'DELAYED'));
ALTER TABLE "TripPickupEvent" ADD CONSTRAINT "TripPickupEvent_actorKind_check" CHECK ("actorKind" IN ('STAFF', 'CREW_LINK'));
ALTER TABLE "TripPickupEvent" ADD CONSTRAINT "TripPickupEvent_etaMin_check" CHECK ("etaMin" IS NULL OR ("etaMin" >= 0 AND "etaMin" <= 240));

ALTER TABLE "TripCrewReport" ADD CONSTRAINT "TripCrewReport_actorKind_check" CHECK ("actorKind" IN ('STAFF', 'CREW_LINK'));
ALTER TABLE "TripCrewReport" ADD CONSTRAINT "TripCrewReport_counts_check" CHECK ("bookingsCheckedIn" >= 0 AND "bookingsNotCheckedIn" >= 0 AND "paxCheckedIn" >= 0 AND "paxExpected" >= 0);
ALTER TABLE "TripCrewReport" ADD CONSTRAINT "TripCrewReport_incident_check" CHECK ("incident" IS NULL OR char_length("incident") <= 500);
ALTER TABLE "TripCrewReport" ADD CONSTRAINT "TripCrewReport_equipment_check" CHECK ("equipment" IS NULL OR char_length("equipment") <= 500);

-- คอมฯ (M5 + MINOR 1): ได้สิทธิ์ไม่เกินคอมฯ (ไม่รวม VAT) · VAT ที่ได้สิทธิ์ไม่เกิน VAT ของคอมฯ · cast bigint แบบ clawbackSatang_check · EARNED ต้องมียอดและเวลา
ALTER TABLE "AgentCommission" ADD CONSTRAINT "AgentCommission_earnedSatang_check" CHECK ("earnedSatang" IS NULL OR ("earnedSatang" >= 0 AND "earnedSatang"::bigint <= "commissionSatang"::bigint));
ALTER TABLE "AgentCommission" ADD CONSTRAINT "AgentCommission_earnedVatSatang_check" CHECK ("earnedVatSatang" IS NULL OR ("earnedVatSatang" >= 0 AND "earnedVatSatang"::bigint <= "vatSatang"::bigint));
ALTER TABLE "AgentCommission" ADD CONSTRAINT "AgentCommission_earned_check" CHECK ("status" <> 'EARNED' OR ("earnedSatang" IS NOT NULL AND "earnedAt" IS NOT NULL));

-- tender: เพิ่ม NONE (แถวรับรู้รายได้ไม่มีวิธีจ่าย · OQ183) — ชื่อ constraint เดิม · NONE ไม่อยู่ใน TRIP_TENDERS ของโค้ด (MINOR 2)
ALTER TABLE "TripMoneyEvent" DROP CONSTRAINT IF EXISTS "TripMoneyEvent_tender_check";
ALTER TABLE "TripMoneyEvent" ADD CONSTRAINT "TripMoneyEvent_tender_check" CHECK ("tender" IN ('CASH', 'PROMPTPAY', 'TRANSFER', 'CARD', 'AGENCY', 'NONE'));
