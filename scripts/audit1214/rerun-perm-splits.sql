-- audit 1214 RV2 (SF10) — รันซ้ำ "ส่วนแปลงสิทธิ์" ของ migration 20270117100000 (แยกฝั่งรายจ่าย) + 20270119100000 (ดู/จัดการ ผู้ติดต่อ/สินค้า)
--   แบบปลอดภัยต่อการรันซ้ำภายหลัง: แตะเฉพาะแถวที่ "เขียนครั้งล่าสุดก่อนสลับโค้ด" (Membership.updatedAt · StaffInvite/ApiKey.createdAt < switched_at)
--
-- ทำไมต้องมี: migration รันก่อนสลับโค้ด → ช่วงสั้น ๆ ที่โค้ดเก่ายังรันอยู่ อาจมีคนให้สิทธิ์/เชิญ/ออกคีย์ด้วยโค้ดเก่า (ซึ่งไม่รู้จักคีย์ใหม่)
--   ⇒ แถวเหล่านั้นไม่ได้คีย์ใหม่ (เสียสิทธิ์ฝั่งจ่าย/การอ่านผู้ติดต่อ — ปิด ไม่เปิด) จึงต้องรันซ้ำหลังสลับ
-- อันตรายของการรันซ้ำแบบเดิม (ผู้ตรวจ REVIEW2 SF10): หลังสลับโค้ด เจ้าของเอาติ๊ก expense.* / contact.view ออกจากใครบางคน
--   (ตารางสิทธิ์เขียนแค่คีย์ที่ติ๊ก ⇒ คีย์หายจากแถว) → รัน migration ซ้ำ = "เติมคืน" เงียบ ๆ
-- ทางนี้: แถวที่เจ้าของแก้ด้วยโค้ดใหม่มี updatedAt ≥ เวลาสลับ ⇒ ไม่ถูกแตะ (รันกี่ครั้งก็ได้ · รันช้าก็ได้)
--   คำเชิญ/คีย์ ไม่ถูกแก้หลังสร้าง (createdAt = เวลาเขียนครั้งเดียว) · บทบาท (AccountSettings) ไม่ต้องรันซ้ำ — ตัวอ่านในโค้ดอัปเกรดรุ่น 1/2 เองทุกครั้ง
--
-- วิธีใช้ (production · หลังสลับโค้ดเสร็จ · ใส่เวลาที่ deploy ใหม่เริ่มรับคำขอ ห้ามใส่เวลาหลังจากนั้น):
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v switched_at='2027-01-20T10:15:00+07:00' -v only_tenant='' -f scripts/audit1214/rerun-perm-splits.sql
--   only_tenant = ว่าง (ทุกร้าน) หรือ id ร้านเดียว (ข้อสอบใช้ร้านทิ้ง)
-- ด่าน: switched_at ต้องไม่อยู่ในอนาคต และต้องหลังเวลาที่ migration ทั้งสองรันเสร็จ (ไม่งั้นยกเลิกทั้งชุด)

BEGIN;

-- psql ไม่แทนค่าตัวแปรในบล็อก $…$ → ส่งค่าเข้าไปทาง set_config (เฉพาะ transaction นี้)
SELECT set_config('audit1214.switched_at', :'switched_at', true) IS NOT NULL AS switched_at_set;

DO $guard$
DECLARE fin timestamptz;
BEGIN
  IF current_setting('audit1214.switched_at')::timestamptz > now() THEN RAISE EXCEPTION 'switched_at อยู่ในอนาคต — ใส่เวลาที่โค้ดใหม่เริ่มรับคำขอจริง'; END IF;
  SELECT max(finished_at) INTO fin FROM "_prisma_migrations"
    WHERE migration_name IN ('20270117100000_acc_expense_side_perms', '20270119100000_acc_contact_product_view') AND rolled_back_at IS NULL;
  IF fin IS NULL OR (SELECT count(*) FROM "_prisma_migrations" WHERE migration_name IN ('20270117100000_acc_expense_side_perms', '20270119100000_acc_contact_product_view') AND finished_at IS NOT NULL AND rolled_back_at IS NULL) < 2
    THEN RAISE EXCEPTION 'migration 20270117100000 / 20270119100000 ยังไม่รันครบ — รัน migrate deploy ก่อน'; END IF;
  IF current_setting('audit1214.switched_at')::timestamptz < fin THEN RAISE EXCEPTION 'switched_at ก่อนเวลาที่ migration รันเสร็จ (%) — ไม่ใช่เวลาสลับโค้ด', fin; END IF;
END
$guard$;

-- 0117 (แยกฝั่งรายจ่าย) · Membership
UPDATE "Membership" m
SET permissions = m.permissions || (
  SELECT COALESCE(jsonb_object_agg(p.new_key, true), '{}'::jsonb)
  FROM (VALUES ('account.doc.view', 'account.expense.view'),
               ('account.doc.create', 'account.expense.create'),
               ('account.doc.issue', 'account.expense.issue'),
               ('account.doc.approve', 'account.expense.approve')) AS p(old_key, new_key)
  WHERE m.permissions -> p.old_key = 'true'::jsonb AND NOT (m.permissions ? p.new_key)
)
WHERE jsonb_typeof(m.permissions) = 'object'
  AND (m.permissions ?| ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve'])
  AND m."updatedAt" < :'switched_at'::timestamptz AND (:'only_tenant' = '' OR m."tenantId" = :'only_tenant');

-- 0117 (แยกฝั่งรายจ่าย) · StaffInvite
UPDATE "StaffInvite" m
SET permissions = m.permissions || (
  SELECT COALESCE(jsonb_object_agg(p.new_key, true), '{}'::jsonb)
  FROM (VALUES ('account.doc.view', 'account.expense.view'),
               ('account.doc.create', 'account.expense.create'),
               ('account.doc.issue', 'account.expense.issue'),
               ('account.doc.approve', 'account.expense.approve')) AS p(old_key, new_key)
  WHERE m.permissions -> p.old_key = 'true'::jsonb AND NOT (m.permissions ? p.new_key)
)
WHERE jsonb_typeof(m.permissions) = 'object'
  AND (m.permissions ?| ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve'])
  AND m."createdAt" < :'switched_at'::timestamptz AND (:'only_tenant' = '' OR m."tenantId" = :'only_tenant');

-- 0117 (แยกฝั่งรายจ่าย) · ApiKey
UPDATE "ApiKey" k
SET "scopesJson" = k."scopesJson" || (
  SELECT COALESCE(jsonb_agg(p.new_key), '[]'::jsonb)
  FROM (VALUES ('account.doc.view', 'account.expense.view'),
               ('account.doc.create', 'account.expense.create'),
               ('account.doc.issue', 'account.expense.issue'),
               ('account.doc.approve', 'account.expense.approve')) AS p(old_key, new_key)
  WHERE k."scopesJson" @> to_jsonb(ARRAY[p.old_key]) AND NOT (k."scopesJson" @> to_jsonb(ARRAY[p.new_key]))
)
WHERE jsonb_typeof(k."scopesJson") = 'array'
  AND k."scopesJson" ?| ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve']
  AND k."createdAt" < :'switched_at'::timestamptz AND (:'only_tenant' = '' OR k."tenantId" = :'only_tenant');

-- 0119 (ดู/จัดการ ผู้ติดต่อ+สินค้า) · Membership
UPDATE "Membership" m
SET permissions = m.permissions || (
  SELECT COALESCE(jsonb_object_agg(p.new_key, true), '{}'::jsonb)
  FROM (VALUES ('account.contact.view', ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve', 'account.contact.manage', 'account.contact.merge']),
               ('account.product.view', ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve', 'account.product.manage'])) AS p(new_key, olds)
  WHERE EXISTS (SELECT 1 FROM unnest(p.olds) o WHERE m.permissions -> o = 'true'::jsonb) AND NOT (m.permissions ? p.new_key)
)
WHERE jsonb_typeof(m.permissions) = 'object'
  AND (m.permissions ?| ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve', 'account.contact.manage', 'account.contact.merge', 'account.product.manage'])
  AND m."updatedAt" < :'switched_at'::timestamptz AND (:'only_tenant' = '' OR m."tenantId" = :'only_tenant');

-- 0119 (ดู/จัดการ ผู้ติดต่อ+สินค้า) · StaffInvite
UPDATE "StaffInvite" m
SET permissions = m.permissions || (
  SELECT COALESCE(jsonb_object_agg(p.new_key, true), '{}'::jsonb)
  FROM (VALUES ('account.contact.view', ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve', 'account.contact.manage', 'account.contact.merge']),
               ('account.product.view', ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve', 'account.product.manage'])) AS p(new_key, olds)
  WHERE EXISTS (SELECT 1 FROM unnest(p.olds) o WHERE m.permissions -> o = 'true'::jsonb) AND NOT (m.permissions ? p.new_key)
)
WHERE jsonb_typeof(m.permissions) = 'object'
  AND (m.permissions ?| ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve', 'account.contact.manage', 'account.contact.merge', 'account.product.manage'])
  AND m."createdAt" < :'switched_at'::timestamptz AND (:'only_tenant' = '' OR m."tenantId" = :'only_tenant');

-- 0119 (ดู/จัดการ ผู้ติดต่อ+สินค้า) · ApiKey
UPDATE "ApiKey" k
SET "scopesJson" = k."scopesJson" || (
  SELECT COALESCE(jsonb_agg(p.new_key), '[]'::jsonb)
  FROM (VALUES ('account.contact.view', ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve', 'account.contact.manage', 'account.contact.merge']),
               ('account.product.view', ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve', 'account.product.manage'])) AS p(new_key, olds)
  WHERE k."scopesJson" ?| p.olds AND NOT (k."scopesJson" @> to_jsonb(ARRAY[p.new_key]))
)
WHERE jsonb_typeof(k."scopesJson") = 'array'
  AND k."scopesJson" ?| ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve', 'account.contact.manage', 'account.contact.merge', 'account.product.manage']
  AND k."createdAt" < :'switched_at'::timestamptz AND (:'only_tenant' = '' OR k."tenantId" = :'only_tenant');

COMMIT;
