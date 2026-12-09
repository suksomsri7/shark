-- TRIPS L1.1 — migration liveaboard_b: มติผู้คุม รอบ 3 (ใบ ledger/trips-briefs/L1.1.md ท้ายไฟล์) — ต่อท้าย 20270210000000_liveaboard (ไฟล์เดิมไม่แตะ)
--   ข้อ 8 (mn-5): ดัชนี VesselCabin(cabinTypeId) · VesselCabin(vesselId, cabinKey) — ส่วน Prisma (@@index ใน liveaboard.prisma)
--   ข้อ 4 (MJ-1): G6 อ่านประเภทด้วย FOR KEY SHARE (ชนกับ UPDATE vesselId ของประเภท — vesselId อยู่ใน unique ⇒ UPDATE ถือ FOR UPDATE)
--   ข้อ 5 (mn-1): สาขาเผยแพร่ปฏิเสธเมื่อ transaction_isolation ไม่ใช่ read committed
--   ข้อ 1–3 (XH-1 · XH-7 · XE-6): vessel_cabin_type_guard ผูก BEFORE DELETE + BEFORE UPDATE OF "id","tenantId","unitId","vesselId"
--     ใช้ชื่อ trigger เดิม "VesselCabinType_no_delete" (CREATE OR REPLACE TRIGGER) — down.sql ของ migration เดิมยังถอยได้ (DROP TRIGGER ตามชื่อก่อน DROP FUNCTION)
-- ฟังก์ชัน = CREATE OR REPLACE (trigger เดิมผูกต่อ · search_path ตรึงเหมือนเดิม) · ถอย: down.sql (รันมือ)

-- CreateIndex
CREATE INDEX "VesselCabin_cabinTypeId_idx" ON "VesselCabin"("cabinTypeId");

-- CreateIndex
CREATE INDEX "VesselCabin_vesselId_cabinKey_idx" ON "VesselCabin"("vesselId", "cabinKey");

-- ═════════════════════════ SQL มือ (มติรอบ 3) ═════════════════════════
-- vessel_plan_guard — เหมือนเดิมทุกบรรทัด ยกเว้น G6: อ่านประเภทด้วย FOR KEY SHARE (ข้อ 4)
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
    -- G6 (มติรอบ 3 ข้อ 4): FOR KEY SHARE ⇒ รอ/ชนกับธุรกรรมที่กำลังย้าย vesselId ของประเภทนี้ (ตัวกันประเภทเห็นเคบินนี้หลังเราจบ)
    SELECT ty."vesselId", true INTO t_vessel, t_found FROM public."VesselCabinType" ty WHERE ty."id" = NEW."cabinTypeId" FOR KEY SHARE;
    IF t_found AND t_vessel IS NOT NULL AND t_vessel IS DISTINCT FROM NEW."vesselId" THEN
      RAISE EXCEPTION 'VESSEL_CABIN_TYPE_OTHER_VESSEL: ประเภทเคบินนี้เป็นของเรือลำอื่น' USING ERRCODE = '23001';
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- vessel_plan_version_guard — เหมือนเดิมทุกบรรทัด ยกเว้นสาขาเผยแพร่: ต้องเป็น read committed (ข้อ 5 · นับเตียงจริงจาก snapshot ของคำสั่งนี้)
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
    -- มติรอบ 3 ข้อ 5 (mn-1): ระดับ snapshot ทั้งธุรกรรม (repeatable read/serializable) มองไม่เห็นเตียงที่ธุรกรรมอื่น commit หลังเริ่ม ⇒ นับผิดได้
    IF current_setting('transaction_isolation') <> 'read committed' THEN
      RAISE EXCEPTION 'VESSEL_PLAN_PUBLISH_ISOLATION: เผยแพร่ผังต้องทำในธุรกรรมระดับ read committed (ได้ %)', current_setting('transaction_isolation') USING ERRCODE = '23001';
    END IF;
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

-- vessel_cabin_type_guard — BEFORE DELETE + BEFORE UPDATE OF "id","tenantId","unitId","vesselId" บน VesselCabinType (มติรอบ 3 ข้อ 1–3)
--   DELETE: ห้ามเสมอ (ราคา/อัตราเอเจนซี่อ้าง id หลวม) เว้นทางหนี GUC / ร้าน PENDING_DELETE · เลิกใช้ = ARCHIVED
--   UPDATE: id tenantId unitId ห้ามเปลี่ยนทุกกรณี (XE-6 · FK MATCH SIMPLE ข้ามเมื่อ vesselId null ⇒ ฐานไม่มีอะไรกันอื่น)
--           vesselId ห้ามเปลี่ยนทุกทิศ (รวมปลดเป็นใช้ร่วม) เมื่อมีเคบินอ้าง (ทุกสถานะผัง · XH-1 XH-7) · ไม่มีเคบินอ้าง ⇒ เปลี่ยนได้
--           ชนกับ G6: UPDATE vesselId ถือล็อก FOR UPDATE ของแถว (vesselId อยู่ใน unique) ⇔ เคบินใหม่ถือ FOR KEY SHARE
CREATE OR REPLACE FUNCTION "vessel_cabin_type_guard"() RETURNS trigger LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF current_setting('shark.ledger_purge', true) = 'on' THEN RETURN OLD; END IF;
    IF EXISTS (SELECT 1 FROM public."Tenant" t WHERE t."id" = OLD."tenantId" AND t."status" = 'PENDING_DELETE') THEN RETURN OLD; END IF;
    RAISE EXCEPTION 'VESSEL_CABIN_TYPE_NO_DELETE: ประเภทเคบินลบไม่ได้ — ตั้งเป็นเลิกใช้ (ARCHIVED) แทน' USING ERRCODE = '23001';
  END IF;
  IF NEW."id" IS DISTINCT FROM OLD."id" OR NEW."tenantId" IS DISTINCT FROM OLD."tenantId" OR NEW."unitId" IS DISTINCT FROM OLD."unitId" THEN
    RAISE EXCEPTION 'VESSEL_CABIN_TYPE_LOCKED: id/tenantId/unitId ของประเภทเคบินแก้ไม่ได้' USING ERRCODE = '23001';
  END IF;
  IF NEW."vesselId" IS DISTINCT FROM OLD."vesselId"
     AND EXISTS (SELECT 1 FROM public."VesselCabin" cb WHERE cb."cabinTypeId" = OLD."id") THEN
    RAISE EXCEPTION 'VESSEL_CABIN_TYPE_IN_USE: มีเคบินใช้ประเภทนี้อยู่ — เปลี่ยนเรือของประเภทไม่ได้ (สร้างประเภทใหม่แทน)' USING ERRCODE = '23001';
  END IF;
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER "VesselCabinType_no_delete" BEFORE DELETE OR UPDATE OF "id", "tenantId", "unitId", "vesselId" ON "VesselCabinType"
  FOR EACH ROW EXECUTE FUNCTION "vessel_cabin_type_guard"();
