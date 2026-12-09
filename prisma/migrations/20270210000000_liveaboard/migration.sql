-- TRIPS L1.1 — migration liveaboard: เรือ · ประเภทเคบิน · เวอร์ชันผัง · ดาดฟ้า · โปรไฟล์เคบิน · เคบิน · เตียง (ใบ ledger/trips-briefs/L1.1.md · มติผู้คุม รอบ 1–2)
-- เพิ่มอย่างเดียว: 7 ตารางใหม่ + FK ผสมในต้นไม้ 9 ตัว (Prisma relation · RESTRICT) + SQL มือ (CHECK · unique บางส่วน/NND · ตัวกัน 3 ฟังก์ชัน)
--   ตารางเดิมแตะ 2 จุดท้ายไฟล์: ดัชนี TripUnit(departureId, cabinId, sortKey) · CHECK TripDeparture_deckplan_needs_vessel_check (แถวเดิมผ่าน · คิวรีตรวจก่อนลง ใบ §6)
-- ส่วน Prisma = ผล `prisma migrate diff` (ฐานเลน → schema) เฉพาะตาราง Vessel* · photoFileIds เติม NOT NULL มือ (Prisma ออก TEXT[] แบบ nullable เสมอ · แบบ crm.prisma:1166)
-- ถอย: down.sql (รันมือ)

-- CreateTable
CREATE TABLE "Vessel" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "status" TEXT NOT NULL,
    "maxGuests" INTEGER NOT NULL,
    "licenceCapacity" INTEGER,
    "grossTonnage" INTEGER,
    "lengthM" DECIMAL(5,2),
    "homePort" TEXT,
    "photoFileIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "resourceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Vessel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VesselCabinType" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "vesselId" TEXT,
    "code" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "description" JSONB,
    "basePriceMinor" INTEGER,
    "currency" TEXT,
    "photoFileIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "sortOrder" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VesselCabinType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VesselDeckPlanVersion" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "vesselId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "effectiveFrom" DATE,
    "basedOnVersionId" TEXT,
    "publishedAt" TIMESTAMP(3),
    "publishedById" TEXT,
    "retiredAt" TIMESTAMP(3),
    "berthCount" INTEGER,
    "sellableBerthCount" INTEGER,
    "impactReport" JSONB,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VesselDeckPlanVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VesselDeck" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "name" JSONB NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "canvas" JSONB NOT NULL,
    "backgroundFileId" TEXT,
    "areas" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VesselDeck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VesselCabinProfile" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "vesselId" TEXT NOT NULL,
    "cabinKey" TEXT NOT NULL,
    "photoFileIds" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "features" JSONB,
    "ensuite" BOOLEAN NOT NULL,
    "internalNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VesselCabinProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VesselCabin" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "vesselId" TEXT NOT NULL,
    "deckId" TEXT NOT NULL,
    "cabinKey" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "cabinTypeId" TEXT NOT NULL,
    "bedType" TEXT NOT NULL,
    "sellPerBerth" BOOLEAN NOT NULL,
    "layout" JSONB NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VesselCabin_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VesselBerth" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "versionId" TEXT NOT NULL,
    "cabinId" TEXT NOT NULL,
    "berthKey" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "sortKey" TEXT NOT NULL,
    "bedKind" TEXT NOT NULL,
    "sellable" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VesselBerth_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Vessel_unitId_code_key" ON "Vessel"("unitId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Vessel_id_tenantId_unitId_key" ON "Vessel"("id", "tenantId", "unitId");

-- CreateIndex
CREATE INDEX "VesselCabinType_tenantId_unitId_idx" ON "VesselCabinType"("tenantId", "unitId");

-- CreateIndex
CREATE UNIQUE INDEX "VesselCabinType_id_tenantId_unitId_key" ON "VesselCabinType"("id", "tenantId", "unitId");

-- CreateIndex
CREATE UNIQUE INDEX "VesselDeckPlanVersion_vesselId_version_key" ON "VesselDeckPlanVersion"("vesselId", "version");

-- CreateIndex
CREATE UNIQUE INDEX "VesselDeckPlanVersion_id_tenantId_unitId_key" ON "VesselDeckPlanVersion"("id", "tenantId", "unitId");

-- CreateIndex
CREATE UNIQUE INDEX "VesselDeckPlanVersion_id_vesselId_tenantId_unitId_key" ON "VesselDeckPlanVersion"("id", "vesselId", "tenantId", "unitId");

-- CreateIndex
CREATE INDEX "VesselDeck_versionId_sortOrder_idx" ON "VesselDeck"("versionId", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "VesselDeck_id_versionId_key" ON "VesselDeck"("id", "versionId");

-- CreateIndex
CREATE UNIQUE INDEX "VesselCabinProfile_vesselId_cabinKey_key" ON "VesselCabinProfile"("vesselId", "cabinKey");

-- CreateIndex
CREATE UNIQUE INDEX "VesselCabin_versionId_code_key" ON "VesselCabin"("versionId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "VesselCabin_versionId_cabinKey_key" ON "VesselCabin"("versionId", "cabinKey");

-- CreateIndex
CREATE UNIQUE INDEX "VesselCabin_id_versionId_tenantId_unitId_key" ON "VesselCabin"("id", "versionId", "tenantId", "unitId");

-- CreateIndex
CREATE INDEX "VesselBerth_versionId_sortKey_idx" ON "VesselBerth"("versionId", "sortKey");

-- CreateIndex
CREATE UNIQUE INDEX "VesselBerth_cabinId_code_key" ON "VesselBerth"("cabinId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "VesselBerth_versionId_berthKey_key" ON "VesselBerth"("versionId", "berthKey");

-- AddForeignKey
ALTER TABLE "VesselCabinType" ADD CONSTRAINT "VesselCabinType_vesselId_tenantId_unitId_fkey" FOREIGN KEY ("vesselId", "tenantId", "unitId") REFERENCES "Vessel"("id", "tenantId", "unitId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "VesselDeckPlanVersion" ADD CONSTRAINT "VesselDeckPlanVersion_vesselId_tenantId_unitId_fkey" FOREIGN KEY ("vesselId", "tenantId", "unitId") REFERENCES "Vessel"("id", "tenantId", "unitId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "VesselDeck" ADD CONSTRAINT "VesselDeck_versionId_tenantId_unitId_fkey" FOREIGN KEY ("versionId", "tenantId", "unitId") REFERENCES "VesselDeckPlanVersion"("id", "tenantId", "unitId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "VesselCabinProfile" ADD CONSTRAINT "VesselCabinProfile_vesselId_tenantId_unitId_fkey" FOREIGN KEY ("vesselId", "tenantId", "unitId") REFERENCES "Vessel"("id", "tenantId", "unitId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "VesselCabin" ADD CONSTRAINT "VesselCabin_deckId_versionId_fkey" FOREIGN KEY ("deckId", "versionId") REFERENCES "VesselDeck"("id", "versionId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "VesselCabin" ADD CONSTRAINT "VesselCabin_versionId_vesselId_tenantId_unitId_fkey" FOREIGN KEY ("versionId", "vesselId", "tenantId", "unitId") REFERENCES "VesselDeckPlanVersion"("id", "vesselId", "tenantId", "unitId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "VesselCabin" ADD CONSTRAINT "VesselCabin_vesselId_cabinKey_fkey" FOREIGN KEY ("vesselId", "cabinKey") REFERENCES "VesselCabinProfile"("vesselId", "cabinKey") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "VesselCabin" ADD CONSTRAINT "VesselCabin_cabinTypeId_tenantId_unitId_fkey" FOREIGN KEY ("cabinTypeId", "tenantId", "unitId") REFERENCES "VesselCabinType"("id", "tenantId", "unitId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "VesselBerth" ADD CONSTRAINT "VesselBerth_cabinId_versionId_tenantId_unitId_fkey" FOREIGN KEY ("cabinId", "versionId", "tenantId", "unitId") REFERENCES "VesselCabin"("id", "versionId", "tenantId", "unitId") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- ═════════════════════════ SQL มือ (ใบ L1.1 §2 §3 §6 · มติผู้คุม รอบ 1–2) — Prisma มองไม่เห็น ═════════════════════════
-- CHECK ชุดค่า/ช่วง/รูปรหัส (ชื่อ "<Table>_<col>_check" · ไม่มี Prisma enum)
ALTER TABLE "Vessel" ADD CONSTRAINT "Vessel_status_check" CHECK ("status" IN ('ACTIVE', 'ARCHIVED'));
ALTER TABLE "Vessel" ADD CONSTRAINT "Vessel_code_check" CHECK ("code" ~ '^[A-Z0-9-]{1,12}$');
ALTER TABLE "Vessel" ADD CONSTRAINT "Vessel_maxGuests_check" CHECK ("maxGuests" BETWEEN 1 AND 200);
ALTER TABLE "Vessel" ADD CONSTRAINT "Vessel_licenceCapacity_check" CHECK ("licenceCapacity" IS NULL OR "licenceCapacity" >= 1);
ALTER TABLE "Vessel" ADD CONSTRAINT "Vessel_grossTonnage_check" CHECK ("grossTonnage" IS NULL OR "grossTonnage" >= 1);

ALTER TABLE "VesselCabinType" ADD CONSTRAINT "VesselCabinType_status_check" CHECK ("status" IN ('ACTIVE', 'ARCHIVED'));
ALTER TABLE "VesselCabinType" ADD CONSTRAINT "VesselCabinType_code_check" CHECK ("code" ~ '^[A-Z0-9-]{1,4}$');
ALTER TABLE "VesselCabinType" ADD CONSTRAINT "VesselCabinType_price_currency_check" CHECK (("basePriceMinor" IS NULL) = ("currency" IS NULL));
ALTER TABLE "VesselCabinType" ADD CONSTRAINT "VesselCabinType_basePriceMinor_check" CHECK ("basePriceMinor" IS NULL OR "basePriceMinor" >= 0);
ALTER TABLE "VesselCabinType" ADD CONSTRAINT "VesselCabinType_currency_check" CHECK ("currency" IS NULL OR "currency" ~ '^[A-Z]{3}$');

ALTER TABLE "VesselDeckPlanVersion" ADD CONSTRAINT "VesselDeckPlanVersion_status_check" CHECK ("status" IN ('DRAFT', 'PUBLISHED', 'RETIRED'));
ALTER TABLE "VesselDeckPlanVersion" ADD CONSTRAINT "VesselDeckPlanVersion_version_check" CHECK ("version" >= 1);
ALTER TABLE "VesselDeckPlanVersion" ADD CONSTRAINT "VesselDeckPlanVersion_published_fields_check"
  CHECK ("status" = 'DRAFT' OR ("publishedAt" IS NOT NULL AND "effectiveFrom" IS NOT NULL AND "berthCount" IS NOT NULL AND "sellableBerthCount" IS NOT NULL));
ALTER TABLE "VesselDeckPlanVersion" ADD CONSTRAINT "VesselDeckPlanVersion_retiredAt_check" CHECK ("status" <> 'RETIRED' OR "retiredAt" IS NOT NULL);
ALTER TABLE "VesselDeckPlanVersion" ADD CONSTRAINT "VesselDeckPlanVersion_berthCount_check" CHECK ("berthCount" IS NULL OR "berthCount" >= 0);
ALTER TABLE "VesselDeckPlanVersion" ADD CONSTRAINT "VesselDeckPlanVersion_sellableBerthCount_check"
  CHECK ("sellableBerthCount" IS NULL OR ("sellableBerthCount" >= 0 AND "sellableBerthCount" <= "berthCount"));

ALTER TABLE "VesselDeck" ADD CONSTRAINT "VesselDeck_sortOrder_check" CHECK ("sortOrder" BETWEEN 0 AND 999);

ALTER TABLE "VesselCabin" ADD CONSTRAINT "VesselCabin_bedType_check" CHECK ("bedType" IN ('DOUBLE', 'TWIN', 'TWIN_OR_DOUBLE', 'BUNK', 'MIXED'));
ALTER TABLE "VesselCabin" ADD CONSTRAINT "VesselCabin_sortOrder_check" CHECK ("sortOrder" BETWEEN 0 AND 9999);

ALTER TABLE "VesselBerth" ADD CONSTRAINT "VesselBerth_bedKind_check" CHECK ("bedKind" IN ('SINGLE', 'DOUBLE_HALF', 'BUNK_UPPER', 'BUNK_LOWER', 'EXTRA'));
ALTER TABLE "VesselBerth" ADD CONSTRAINT "VesselBerth_sortOrder_check" CHECK ("sortOrder" BETWEEN 0 AND 99);
ALTER TABLE "VesselBerth" ADD CONSTRAINT "VesselBerth_sortKey_check" CHECK ("sortKey" ~ '^\d{3}\|\d{4}\|\d{2}$');

-- unique บางส่วน / NULLS NOT DISTINCT (จดชื่อในหัว liveaboard.prisma · NND ⇒ migrate diff เสนอ DROP เสมอ: ห้ามรับ)
CREATE UNIQUE INDEX "Vessel_resourceId_key" ON "Vessel"("resourceId") WHERE "resourceId" IS NOT NULL;
CREATE UNIQUE INDEX "VesselCabinType_unitId_vesselId_code_key" ON "VesselCabinType"("unitId", "vesselId", "code") NULLS NOT DISTINCT;
CREATE UNIQUE INDEX "VesselDeckPlanVersion_vesselId_draft_key" ON "VesselDeckPlanVersion"("vesselId") WHERE "status" = 'DRAFT';
CREATE UNIQUE INDEX "VesselDeckPlanVersion_vesselId_effectiveFrom_published_key" ON "VesselDeckPlanVersion"("vesselId", "effectiveFrom") WHERE "status" = 'PUBLISHED';

-- ตัวกันในฐาน (ใบ §3 · แบบ agent_ledger_entry_guard: search_path ตรึง · อ้าง public."…" · ERRCODE 23001) — ป้องกันบั๊ก ไม่ใช่ผู้ประสงค์ร้าย
--   ไม่ guard TRUNCATE · Prisma ไม่เห็น trigger ⇒ ไม่เกิด drift · service (L1.2) ตรวจซ้ำเพื่อข้อความที่อ่านรู้เรื่อง
--   ทางหนี (G5 · DELETE เท่านั้น · มติรอบ 2 ข้อ 1): GUC shark.ledger_purge = 'on' (QC/ฟิกซ์เจอร์ SET LOCAL) หรือร้านของแถวเป็น PENDING_DELETE (platform/pdpa.ts purgeTenantRows)
--   ⚠️ หนี้แพลตฟอร์ม (มติรอบ 2 XH-4): ร้าน PENDING_DELETE ที่ถูกลบบางส่วนแล้วยกเลิกการลบ (cancelTenantDeletion) ⇒ ผังอาจไม่ครบ — ทางหนีเดียวกับ agency

-- vessel_plan_guard — BEFORE INSERT/UPDATE/DELETE บน VesselDeck VesselCabin VesselBerth
--   G1 อ่านสถานะแม่ OLD.versionId และ NEW.versionId ด้วย FOR SHARE (ชนกับ UPDATE ของการเผยแพร่)
--   G2 ห้ามเปลี่ยนเสมอ: id tenantId unitId versionId · เคบิน vesselId cabinKey · เตียง cabinId berthKey sortKey
--   G3 แม่ไม่ใช่ร่าง: INSERT ห้าม · DELETE ห้ามเว้นทางหนี · UPDATE ได้เฉพาะ allow-list หน้าตา (เทียบทั้งแถว ⇒ คอลัมน์ใหม่ = โครงโดยปริยาย)
--   G4 แม่เป็นร่าง: แก้ได้ทุกคอลัมน์ยกเว้น G2 · G6 เคบิน: ประเภทต้องใช้ร่วม (vesselId null) หรือของเรือเดียวกัน
CREATE FUNCTION "vessel_plan_guard"() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  s_old text;
  s_new text;
  t_vessel text;
  t_found boolean;
  d public."VesselDeck";
  c public."VesselCabin";
  b public."VesselBerth";
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW."id" IS DISTINCT FROM OLD."id" OR NEW."tenantId" IS DISTINCT FROM OLD."tenantId" OR NEW."unitId" IS DISTINCT FROM OLD."unitId"
       OR NEW."versionId" IS DISTINCT FROM OLD."versionId" THEN
      RAISE EXCEPTION 'VESSEL_PLAN_LOCKED: % id/tenantId/unitId/versionId แก้ไม่ได้', TG_TABLE_NAME USING ERRCODE = '23001';
    END IF;
    IF TG_TABLE_NAME = 'VesselCabin' THEN
      IF NEW."vesselId" IS DISTINCT FROM OLD."vesselId" OR NEW."cabinKey" IS DISTINCT FROM OLD."cabinKey" THEN
        RAISE EXCEPTION 'VESSEL_PLAN_LOCKED: VesselCabin vesselId/cabinKey แก้ไม่ได้' USING ERRCODE = '23001';
      END IF;
    ELSIF TG_TABLE_NAME = 'VesselBerth' THEN
      IF NEW."cabinId" IS DISTINCT FROM OLD."cabinId" OR NEW."berthKey" IS DISTINCT FROM OLD."berthKey" OR NEW."sortKey" IS DISTINCT FROM OLD."sortKey" THEN
        RAISE EXCEPTION 'VESSEL_PLAN_LOCKED: VesselBerth cabinId/berthKey/sortKey แก้ไม่ได้' USING ERRCODE = '23001';
      END IF;
    END IF;
  END IF;

  IF TG_OP <> 'INSERT' THEN
    SELECT v."status" INTO s_old FROM public."VesselDeckPlanVersion" v WHERE v."id" = OLD."versionId" FOR SHARE;
  END IF;
  IF TG_OP <> 'DELETE' THEN
    SELECT v."status" INTO s_new FROM public."VesselDeckPlanVersion" v WHERE v."id" = NEW."versionId" FOR SHARE;
  END IF;

  -- เวอร์ชันแม่ไม่มีจริง ⇒ ปล่อยให้ FK ผสมปฏิเสธ
  IF COALESCE(s_old, 'DRAFT') <> 'DRAFT' OR COALESCE(s_new, 'DRAFT') <> 'DRAFT' THEN
    IF TG_OP = 'INSERT' THEN
      RAISE EXCEPTION 'VESSEL_PLAN_LOCKED: เพิ่ม % ในผังที่ไม่ใช่ร่างไม่ได้ (เปิดร่างใหม่แล้วเผยแพร่)', TG_TABLE_NAME USING ERRCODE = '23001';
    ELSIF TG_OP = 'DELETE' THEN
      IF current_setting('shark.ledger_purge', true) = 'on' THEN RETURN OLD; END IF;
      IF EXISTS (SELECT 1 FROM public."Tenant" t WHERE t."id" = OLD."tenantId" AND t."status" = 'PENDING_DELETE') THEN RETURN OLD; END IF;
      RAISE EXCEPTION 'VESSEL_PLAN_LOCKED: ลบ % จากผังที่ไม่ใช่ร่างไม่ได้', TG_TABLE_NAME USING ERRCODE = '23001';
    END IF;
    IF TG_TABLE_NAME = 'VesselDeck' THEN
      d := NEW;
      d."name" := OLD."name";
      d."sortOrder" := OLD."sortOrder";
      d."canvas" := OLD."canvas";
      d."areas" := OLD."areas";
      d."backgroundFileId" := OLD."backgroundFileId";
      d."updatedAt" := OLD."updatedAt";
      IF d IS DISTINCT FROM OLD THEN
        RAISE EXCEPTION 'VESSEL_PLAN_LOCKED: ดาดฟ้าของผังที่ไม่ใช่ร่างแก้ได้เฉพาะ name sortOrder canvas areas backgroundFileId' USING ERRCODE = '23001';
      END IF;
    ELSIF TG_TABLE_NAME = 'VesselCabin' THEN
      c := NEW;
      c."code" := OLD."code";
      c."layout" := OLD."layout";
      c."sortOrder" := OLD."sortOrder";
      c."updatedAt" := OLD."updatedAt";
      IF c IS DISTINCT FROM OLD THEN
        RAISE EXCEPTION 'VESSEL_PLAN_LOCKED: เคบินของผังที่ไม่ใช่ร่างแก้ได้เฉพาะ code layout sortOrder' USING ERRCODE = '23001';
      END IF;
    ELSE
      b := NEW;
      b."code" := OLD."code";
      b."sortOrder" := OLD."sortOrder";
      b."updatedAt" := OLD."updatedAt";
      IF b IS DISTINCT FROM OLD THEN
        RAISE EXCEPTION 'VESSEL_PLAN_LOCKED: เตียงของผังที่ไม่ใช่ร่างแก้ได้เฉพาะ code sortOrder' USING ERRCODE = '23001';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF TG_TABLE_NAME = 'VesselCabin' THEN
    SELECT ty."vesselId", true INTO t_vessel, t_found FROM public."VesselCabinType" ty WHERE ty."id" = NEW."cabinTypeId";
    IF t_found AND t_vessel IS NOT NULL AND t_vessel IS DISTINCT FROM NEW."vesselId" THEN
      RAISE EXCEPTION 'VESSEL_CABIN_TYPE_OTHER_VESSEL: ประเภทเคบินนี้เป็นของเรือลำอื่น' USING ERRCODE = '23001';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "VesselDeck_plan_guard" BEFORE INSERT OR UPDATE OR DELETE ON "VesselDeck" FOR EACH ROW EXECUTE FUNCTION "vessel_plan_guard"();
CREATE TRIGGER "VesselCabin_plan_guard" BEFORE INSERT OR UPDATE OR DELETE ON "VesselCabin" FOR EACH ROW EXECUTE FUNCTION "vessel_plan_guard"();
CREATE TRIGGER "VesselBerth_plan_guard" BEFORE INSERT OR UPDATE OR DELETE ON "VesselBerth" FOR EACH ROW EXECUTE FUNCTION "vessel_plan_guard"();

-- vessel_plan_version_guard — BEFORE INSERT/UPDATE/DELETE บน VesselDeckPlanVersion
--   V1 INSERT ต้องเป็นร่าง · id tenantId unitId vesselId version ห้ามเปลี่ยน · V2 สถานะทางเดียว DRAFT→PUBLISHED→RETIRED
--   V3 เผยแพร่: นับเตียงจริงในคำสั่งเดียวกัน (berthCount · sellableBerthCount) · V4 ไม่ใช่ร่าง: แก้ได้เฉพาะ status (V2) retiredAt note updatedAt
--   V5 ลบได้เฉพาะร่าง (เว้นทางหนี) · มติรอบ 2: XH-2 basedOnVersionId = เวอร์ชันของเรือเดียวกัน · XH-3 เผยแพร่ได้เมื่อ effectiveFrom ไม่ก่อน
--   วันเริ่มใช้ของ PUBLISHED ล่าสุด (วันเดียวกันชน unique ⇒ หลังกว่าเท่านั้น) · XH-5 retiredAt ตั้งได้เฉพาะตอนเปลี่ยนเป็น RETIRED
CREATE FUNCTION "vessel_plan_version_guard"() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE
  n public."VesselDeckPlanVersion";
  cnt integer;
  cnt_sell integer;
  last_eff date;
  base_vessel text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."status" = 'DRAFT' THEN RETURN OLD; END IF;
    IF current_setting('shark.ledger_purge', true) = 'on' THEN RETURN OLD; END IF;
    IF EXISTS (SELECT 1 FROM public."Tenant" t WHERE t."id" = OLD."tenantId" AND t."status" = 'PENDING_DELETE') THEN RETURN OLD; END IF;
    RAISE EXCEPTION 'VESSEL_PLAN_LOCKED: ลบเวอร์ชันผังที่ไม่ใช่ร่างไม่ได้' USING ERRCODE = '23001';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW."status" IS DISTINCT FROM 'DRAFT' THEN
      RAISE EXCEPTION 'VESSEL_PLAN_LOCKED: เวอร์ชันผังใหม่ต้องเริ่มเป็นร่าง' USING ERRCODE = '23001';
    END IF;
    IF NEW."retiredAt" IS NOT NULL THEN
      RAISE EXCEPTION 'VESSEL_PLAN_LOCKED: retiredAt ตั้งได้เฉพาะตอนเลิกใช้เวอร์ชัน' USING ERRCODE = '23001';
    END IF;
  ELSE
    IF NEW."id" IS DISTINCT FROM OLD."id" OR NEW."tenantId" IS DISTINCT FROM OLD."tenantId" OR NEW."unitId" IS DISTINCT FROM OLD."unitId"
       OR NEW."vesselId" IS DISTINCT FROM OLD."vesselId" OR NEW."version" IS DISTINCT FROM OLD."version" THEN
      RAISE EXCEPTION 'VESSEL_PLAN_LOCKED: id/tenantId/unitId/vesselId/version ของเวอร์ชันแก้ไม่ได้' USING ERRCODE = '23001';
    END IF;
    IF NEW."status" IS DISTINCT FROM OLD."status"
       AND NOT ((OLD."status" = 'DRAFT' AND NEW."status" = 'PUBLISHED') OR (OLD."status" = 'PUBLISHED' AND NEW."status" = 'RETIRED')) THEN
      RAISE EXCEPTION 'VESSEL_PLAN_LOCKED: สถานะเวอร์ชันเปลี่ยนจาก % เป็น % ไม่ได้ (ร่าง → เผยแพร่ → เลิกใช้ เท่านั้น)', OLD."status", NEW."status" USING ERRCODE = '23001';
    END IF;
    IF OLD."status" <> 'DRAFT' THEN
      n := NEW;
      n."note" := OLD."note";
      n."updatedAt" := OLD."updatedAt";
      IF OLD."status" = 'PUBLISHED' AND NEW."status" = 'RETIRED' THEN
        n."status" := OLD."status";
        n."retiredAt" := OLD."retiredAt";
      END IF;
      IF n IS DISTINCT FROM OLD THEN
        RAISE EXCEPTION 'VESSEL_PLAN_LOCKED: เวอร์ชันที่ไม่ใช่ร่างแก้ได้เฉพาะสถานะ (เลิกใช้) retiredAt note' USING ERRCODE = '23001';
      END IF;
      RETURN NEW;
    END IF;
    IF NEW."retiredAt" IS NOT NULL THEN
      RAISE EXCEPTION 'VESSEL_PLAN_LOCKED: retiredAt ตั้งได้เฉพาะตอนเลิกใช้เวอร์ชัน' USING ERRCODE = '23001';
    END IF;
  END IF;

  -- ร่าง (INSERT หรือ UPDATE ของร่าง)
  IF NEW."basedOnVersionId" IS NOT NULL AND (TG_OP = 'INSERT' OR NEW."basedOnVersionId" IS DISTINCT FROM OLD."basedOnVersionId") THEN
    SELECT v."vesselId" INTO base_vessel FROM public."VesselDeckPlanVersion" v WHERE v."id" = NEW."basedOnVersionId";
    IF base_vessel IS NULL OR base_vessel IS DISTINCT FROM NEW."vesselId" THEN
      RAISE EXCEPTION 'VESSEL_PLAN_BASE_OTHER_VESSEL: เวอร์ชันฐานต้องเป็นของเรือลำเดียวกัน' USING ERRCODE = '23001';
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW."status" = 'PUBLISHED' THEN
    SELECT count(*)::int, (count(*) FILTER (WHERE b."sellable"))::int INTO cnt, cnt_sell FROM public."VesselBerth" b WHERE b."versionId" = NEW."id";
    IF NEW."berthCount" IS DISTINCT FROM cnt OR NEW."sellableBerthCount" IS DISTINCT FROM cnt_sell THEN
      RAISE EXCEPTION 'VESSEL_PLAN_COUNT_MISMATCH: จำนวนเตียงไม่ตรงกับผังจริง (ทั้งหมด %, ขายได้ %)', cnt, cnt_sell USING ERRCODE = '23001';
    END IF;
    SELECT max(v."effectiveFrom") INTO last_eff FROM public."VesselDeckPlanVersion" v
     WHERE v."vesselId" = NEW."vesselId" AND v."status" = 'PUBLISHED' AND v."id" <> NEW."id";
    IF NEW."effectiveFrom" < last_eff THEN
      RAISE EXCEPTION 'VESSEL_PLAN_EFFECTIVE_NOT_AFTER: วันเริ่มใช้ต้องหลังวันเริ่มใช้ของเวอร์ชันที่เผยแพร่ล่าสุด (%)', last_eff USING ERRCODE = '23001';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "VesselDeckPlanVersion_guard" BEFORE INSERT OR UPDATE OR DELETE ON "VesselDeckPlanVersion" FOR EACH ROW EXECUTE FUNCTION "vessel_plan_version_guard"();

-- vessel_cabin_type_guard — BEFORE DELETE บน VesselCabinType (§3.4 · m7): ห้ามลบเสมอ (ราคา/อัตราเอเจนซี่อ้าง id หลวม) เว้นทางหนี · เลิกใช้ = ARCHIVED
--   สาขา UPDATE (มติรอบ 2 XH-1: ห้ามย้าย vesselId จนเคบินที่อ้างอยู่ผิดเรือ) เขียนไว้ในฟังก์ชันแล้ว แต่ยังไม่ผูก trigger UPDATE —
--   ใบ §3.4 + มติรอบ 2 ข้อ 3 + ข้อสอบ MG-8 ตรึง trigger นี้เป็น BEFORE DELETE เท่านั้น (รอมติผู้คุม · wo-notes trips-L1.1.md)
CREATE FUNCTION "vessel_cabin_type_guard"() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF current_setting('shark.ledger_purge', true) = 'on' THEN RETURN OLD; END IF;
    IF EXISTS (SELECT 1 FROM public."Tenant" t WHERE t."id" = OLD."tenantId" AND t."status" = 'PENDING_DELETE') THEN RETURN OLD; END IF;
    RAISE EXCEPTION 'VESSEL_CABIN_TYPE_NO_DELETE: ประเภทเคบินลบไม่ได้ — ตั้งเป็นเลิกใช้ (ARCHIVED) แทน' USING ERRCODE = '23001';
  END IF;
  IF NEW."vesselId" IS NOT NULL AND NEW."vesselId" IS DISTINCT FROM OLD."vesselId"
     AND EXISTS (SELECT 1 FROM public."VesselCabin" cb WHERE cb."cabinTypeId" = OLD."id" AND cb."vesselId" <> NEW."vesselId") THEN
    RAISE EXCEPTION 'VESSEL_CABIN_TYPE_OTHER_VESSEL: มีเคบินของเรือลำอื่นใช้ประเภทนี้อยู่' USING ERRCODE = '23001';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "VesselCabinType_no_delete" BEFORE DELETE ON "VesselCabinType" FOR EACH ROW EXECUTE FUNCTION "vessel_cabin_type_guard"();

-- ═════════════════════════ ตารางเดิม (เพิ่มอย่างเดียว · ท้ายไฟล์ · prod ว่างตอนลง) ═════════════════════════
-- ทริปที่ชี้เวอร์ชันผังต้องระบุเรือ (แถวเดิมผ่านหมด — คิวรีตรวจก่อนลง ใบ §6)
ALTER TABLE "TripDeparture" ADD CONSTRAINT "TripDeparture_deckplan_needs_vessel_check" CHECK ("deckPlanVersionId" IS NULL OR "vesselId" IS NOT NULL);

-- ดัชนีเดิมไม่พอสำหรับล็อกทั้งเคบินเรียง sortKey (CC :450 :500) — prod ว่างตอนลง (ไม่ต้อง CONCURRENTLY)
CREATE INDEX "TripUnit_departureId_cabinId_sortKey_idx" ON "TripUnit"("departureId", "cabinId", "sortKey");
