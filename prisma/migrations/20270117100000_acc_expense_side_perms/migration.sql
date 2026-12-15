-- audit 1214 รอบ 2 (A) — แยกสิทธิ์ฝั่งรายจ่ายออกจากฝั่งรายรับ (ข้อมูลเท่านั้น · ไม่แตะโครงตาราง)
--   เดิม account.doc.view|create|issue|approve ครอบทั้งสองฝั่ง · โค้ดใหม่ถามฝั่งรายจ่ายด้วย account.expense.view|create|issue|approve
--   ⇒ ทุกที่ที่เก็บสิทธิ์ซึ่งถือคีย์เดิมอยู่ ได้คีย์คู่ฝั่งรายจ่ายเพิ่ม (สิทธิ์ที่ได้จริงเท่าเดิมทุกคน จนเจ้าของเอาติ๊กออกเอง)
--   คีย์ wildcard "account.*" และบทบาท OWNER/MANAGER ไม่ต้องแปลง (ครอบคีย์ใหม่อยู่แล้ว)
--   idempotent: รันซ้ำได้ (ใส่คีย์ที่ยังไม่มีเท่านั้น · บทบาทที่เป็นรุ่น 2 แล้วข้าม)

-- ① Membership.permissions (STAFF ที่ถูกติ๊กรายตัวหรือผ่านบทบาทบัญชี)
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
  AND (m.permissions ?| ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve']);

-- ② StaffInvite.permissions (คำเชิญที่ยังไม่ตอบรับ — จะกลายเป็น Membership.permissions)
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
  AND (m.permissions ?| ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve']);

-- ③ ApiKey.scopesJson (array ของ scope · คีย์ที่ถูกเพิกถอนก็แปลงด้วย — ไม่มีผลเสีย)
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
  AND k."scopesJson" ?| ARRAY['account.doc.view', 'account.doc.create', 'account.doc.issue', 'account.doc.approve'];

-- ④ AccountSettings.accountRoles — cells รุ่น 1 (ไม่มี "cellsV") → รุ่น 2 (permissions-matrix.ts upgradeLegacyCells ตัวเดียวกัน):
--    ถ้าแถวรายรับหรือรายจ่ายติ๊ก "ดู" ⇒ ทั้งสองแถวติ๊ก "ดู" และช่อง สร้าง/อนุมัติ ที่ติ๊กในแถวใดแถวหนึ่ง ⇒ ติ๊กทั้งสองแถว
UPDATE "AccountSettings" s
SET "accountRoles" = (
  SELECT jsonb_agg(
    CASE
      WHEN jsonb_typeof(r) <> 'object' OR r ? 'cellsV' THEN r
      WHEN COALESCE(r #> '{cells,revenue,view}', 'false'::jsonb) <> 'true'::jsonb
       AND COALESCE(r #> '{cells,expense,view}', 'false'::jsonb) <> 'true'::jsonb
        THEN r || jsonb_build_object('cellsV', 2)
      ELSE r || jsonb_build_object('cellsV', 2, 'cells',
        COALESCE(CASE WHEN jsonb_typeof(r -> 'cells') = 'object' THEN r -> 'cells' END, '{}'::jsonb)
        || jsonb_build_object(
          'revenue', COALESCE(CASE WHEN jsonb_typeof(r #> '{cells,revenue}') = 'object' THEN r #> '{cells,revenue}' END, '{}'::jsonb) || g.cols,
          'expense', COALESCE(CASE WHEN jsonb_typeof(r #> '{cells,expense}') = 'object' THEN r #> '{cells,expense}' END, '{}'::jsonb) || g.cols))
    END
    ORDER BY ord)
  FROM jsonb_array_elements(s."accountRoles") WITH ORDINALITY AS e(r, ord)
  CROSS JOIN LATERAL (
    SELECT jsonb_build_object('view', true)
      || CASE WHEN r #> '{cells,revenue,create}' = 'true'::jsonb OR r #> '{cells,expense,create}' = 'true'::jsonb
              THEN jsonb_build_object('create', true) ELSE '{}'::jsonb END
      || CASE WHEN r #> '{cells,revenue,approve}' = 'true'::jsonb OR r #> '{cells,expense,approve}' = 'true'::jsonb
              THEN jsonb_build_object('approve', true) ELSE '{}'::jsonb END AS cols
  ) g
)
WHERE jsonb_typeof(s."accountRoles") = 'array' AND jsonb_array_length(s."accountRoles") > 0;
