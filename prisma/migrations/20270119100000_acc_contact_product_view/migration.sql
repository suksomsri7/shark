-- audit 1214 A2 (H-09b) — แยก "ดู" ออกจาก "จัดการ" ของผู้ติดต่อ/สินค้า (ข้อมูลเท่านั้น · ไม่แตะโครงตาราง)
--   คีย์ใหม่ account.contact.view / account.product.view · โค้ดถือว่า contact.manage|contact.merge ⇒ contact.view และ product.manage ⇒ product.view (implies.ts)
--   เดิม REST/เครื่องมือ AI อ่านผู้ติดต่อ/สินค้าด้วย account.doc.view (+ doc.create/issue/approve ผ่าน IMPLIES) · ตอนนี้อ่านด้วยคีย์ view ใหม่
--   ⇒ ① ทุกที่เก็บสิทธิ์ที่ถือ doc.view|create|issue|approve ได้ทั้ง contact.view + product.view (ไม่เสียการอ่านเดิม · ผู้ออกคีย์ก็ได้ด้วย ⇒ คีย์ไม่ตาย
--        ตามด่าน "คีย์กว้างกว่าผู้ออก") · ② ผู้ถือ manage/merge ได้ view ตรงตัว (ตารางสิทธิ์อ่านกลับได้ตรง · IMPLIES ยังกันไว้อีกชั้น)
--   คีย์ wildcard "account.*" และบทบาท OWNER/MANAGER ไม่ต้องแปลง
--   idempotent: ใส่เฉพาะคีย์ที่ยังไม่มี (คีย์ที่มีอยู่แล้วแม้เป็น false = เจ้าของตั้งเองแล้ว ไม่แตะ) · บทบาทรุ่น 3 แล้วข้าม

-- ① Membership.permissions
UPDATE "Membership" m
SET permissions = m.permissions || (
  SELECT COALESCE(jsonb_object_agg(p.new_key, true), '{}'::jsonb)
  FROM (VALUES ('account.contact.view', ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve', 'account.contact.manage', 'account.contact.merge']),
               ('account.product.view', ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve', 'account.product.manage'])) AS p(new_key, olds)
  WHERE EXISTS (SELECT 1 FROM unnest(p.olds) o WHERE m.permissions -> o = 'true'::jsonb) AND NOT (m.permissions ? p.new_key)
)
WHERE jsonb_typeof(m.permissions) = 'object'
  AND (m.permissions ?| ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve', 'account.contact.manage', 'account.contact.merge', 'account.product.manage']);

-- ② StaffInvite.permissions (คำเชิญที่ยังไม่ตอบรับ)
UPDATE "StaffInvite" m
SET permissions = m.permissions || (
  SELECT COALESCE(jsonb_object_agg(p.new_key, true), '{}'::jsonb)
  FROM (VALUES ('account.contact.view', ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve', 'account.contact.manage', 'account.contact.merge']),
               ('account.product.view', ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve', 'account.product.manage'])) AS p(new_key, olds)
  WHERE EXISTS (SELECT 1 FROM unnest(p.olds) o WHERE m.permissions -> o = 'true'::jsonb) AND NOT (m.permissions ? p.new_key)
)
WHERE jsonb_typeof(m.permissions) = 'object'
  AND (m.permissions ?| ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve', 'account.contact.manage', 'account.contact.merge', 'account.product.manage']);

-- ③ ApiKey.scopesJson (array)
UPDATE "ApiKey" k
SET "scopesJson" = k."scopesJson" || (
  SELECT COALESCE(jsonb_agg(p.new_key), '[]'::jsonb)
  FROM (VALUES ('account.contact.view', ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve', 'account.contact.manage', 'account.contact.merge']),
               ('account.product.view', ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve', 'account.product.manage'])) AS p(new_key, olds)
  WHERE k."scopesJson" ?| p.olds AND NOT (k."scopesJson" @> to_jsonb(ARRAY[p.new_key]))
)
WHERE jsonb_typeof(k."scopesJson") = 'array'
  AND k."scopesJson" ?| ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve', 'account.contact.manage', 'account.contact.merge', 'account.product.manage'];

-- ④ AccountSettings.accountRoles — cells รุ่น 2 → รุ่น 3 (permissions-matrix.ts upgradeV2Cells ตัวเดียวกัน):
--    ผู้ติดต่อ ดู ⇒ ดู+สร้าง (+อนุมัติ ถ้าเดิมติ๊กสร้าง) · ไม่มีดู ⇒ ล้างแถว · สินค้า ดู ⇒ ดู+สร้าง · รายรับ ดู ⇒ ผู้ติดต่อ+สินค้า ดู
--    รุ่น 1 (ไม่มี cellsV) ไม่แตะ — ตัวอ่านในโค้ดอัปเกรด 1→2→3 เอง (หลัง migration 20270117100000 ไม่ควรเหลือ · กันแถวที่โค้ดเก่าเขียนช่วง deploy)
UPDATE "AccountSettings" s
SET "accountRoles" = (
  SELECT jsonb_agg(
    CASE
      WHEN jsonb_typeof(r) <> 'object' OR COALESCE(r -> 'cellsV', 'null'::jsonb) <> '2'::jsonb THEN r
      ELSE r || jsonb_build_object('cellsV', 3, 'cells',
        (COALESCE(CASE WHEN jsonb_typeof(r -> 'cells') = 'object' THEN r -> 'cells' END, '{}'::jsonb) - 'contact' - 'product')
        || CASE WHEN g.contact = '{}'::jsonb THEN '{}'::jsonb ELSE jsonb_build_object('contact', g.contact) END
        || CASE WHEN g.product = '{}'::jsonb THEN '{}'::jsonb ELSE jsonb_build_object('product', g.product) END)
    END
    ORDER BY ord)
  FROM jsonb_array_elements(s."accountRoles") WITH ORDINALITY AS e(r, ord)
  CROSS JOIN LATERAL (
    SELECT
      (CASE WHEN r #> '{cells,contact,view}' = 'true'::jsonb OR r #> '{cells,revenue,view}' = 'true'::jsonb THEN jsonb_build_object('view', true) ELSE '{}'::jsonb END)
      || (CASE WHEN r #> '{cells,contact,view}' = 'true'::jsonb THEN jsonb_build_object('create', true) ELSE '{}'::jsonb END)
      || (CASE WHEN r #> '{cells,contact,view}' = 'true'::jsonb AND r #> '{cells,contact,create}' = 'true'::jsonb THEN jsonb_build_object('approve', true) ELSE '{}'::jsonb END) AS contact,
      (CASE WHEN r #> '{cells,product,view}' = 'true'::jsonb OR r #> '{cells,revenue,view}' = 'true'::jsonb THEN jsonb_build_object('view', true) ELSE '{}'::jsonb END)
      || (CASE WHEN r #> '{cells,product,view}' = 'true'::jsonb THEN jsonb_build_object('create', true) ELSE '{}'::jsonb END) AS product
  ) g
)
WHERE jsonb_typeof(s."accountRoles") = 'array' AND jsonb_array_length(s."accountRoles") > 0;
