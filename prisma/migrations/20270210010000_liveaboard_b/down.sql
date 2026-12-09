-- ถอย TRIPS L1.1 liveaboard_b (รันมือเท่านั้น · ไม่ใช่ส่วนของ prisma migrate) — มติผู้คุม รอบ 3
-- ลำดับถอยทั้งสาย: down.sql นี้ก่อน → แล้ว ../20270210000000_liveaboard/down.sql
-- คืนสภาพก่อน migration นี้: ฟังก์ชันตัวกัน 3 ตัวกลับเป็นตัวเดิม (คัดจาก 20270210000000_liveaboard/migration.sql ตรงตัว) · trigger ประเภทกลับเป็น BEFORE DELETE อย่างเดียว · ดัชนี 2 ตัวหาย
-- หลังถอย: DELETE FROM "_prisma_migrations" WHERE migration_name = '20270210010000_liveaboard_b' (ผู้คุมสั่งเท่านั้น)

-- กันถอย (มติรอบ 3 ข้อ 11): มีเรือแล้ว ⇒ หยุด (ตัวกันเดิมหลวมกว่า — ถอยขณะมีข้อมูลจริงเปิดช่อง XH-1/XH-7/XE-6) · ถามผู้คุมก่อน
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "Vessel") THEN
    RAISE EXCEPTION 'ถอย liveaboard_b ไม่ได้: ตาราง Vessel มีแถว — หยุดถามผู้คุม';
  END IF;
END $$;

DROP INDEX IF EXISTS "VesselCabin_vesselId_cabinKey_idx";
DROP INDEX IF EXISTS "VesselCabin_cabinTypeId_idx";

CREATE OR REPLACE TRIGGER "VesselCabinType_no_delete" BEFORE DELETE ON "VesselCabinType" FOR EACH ROW EXECUTE FUNCTION "vessel_cabin_type_guard"();

CREATE OR REPLACE FUNCTION "vessel_cabin_type_guard"() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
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

CREATE OR REPLACE FUNCTION "vessel_plan_version_guard"() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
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

CREATE OR REPLACE FUNCTION "vessel_plan_guard"() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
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
