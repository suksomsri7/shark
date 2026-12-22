// hr-diag-sso-flag.mts — HOTFIX-1223 · 🔒 อ่านอย่างเดียว: ร้านไหนอาจมีคนถูกหักประกันสังคมเพราะบั๊ก B1
//   บั๊ก B1 (ก่อน HOTFIX-1223): ทุกครั้งที่กดบันทึกเงินเดือนบนหน้าจอ ช่องประกันสังคมกลับเป็น "หัก" แม้เอาติ๊กออก
//   ⇒ คนที่ต้องไล่ดู = โปรไฟล์ที่ตอนนี้ "หัก" และเคยถูกบันทึกซ้ำหลังสร้าง (updatedAt ช้ากว่า createdAt เกิน SKEW)
//   ⚠️ เป็นเพียง "อาจ": ระบบไม่เก็บว่าเจ้าของตั้งใจปิดหรือไม่ คนส่วนใหญ่ในกลุ่มนี้หักถูกต้องอยู่แล้ว · คนที่บันทึกครั้งแรกครั้งเดียวโดยเอาติ๊กออก
//      ก็ถูกบันทึกเป็น "หัก" เหมือนกัน แต่แยกจากคนปกติไม่ได้ (นับรวมในช่อง profilesDeduct เท่านั้น)
//
// ผลที่พิมพ์: 1 บรรทัดต่อร้าน/ระบบ HR = รหัสร้าน + รหัสระบบ + ตัวเลขนับ (ไม่มีชื่อ · ไม่มีรหัสคน · ไม่มียอดเงิน) + บรรทัด JSON_SUMMARY
// ใช้: DATABASE_URL=<ฐานที่จะอ่าน> pnpm exec tsx scripts/hr-diag-sso-flag.mts
//   ไม่โหลดไฟล์ env เอง · ทุกคำสั่งอยู่ในธุรกรรม READ ONLY (ฐานข้อมูลปฏิเสธการเขียนเอง) แล้ว ROLLBACK
import { Client } from "pg";

const url = process.env.DATABASE_URL ?? "";
if (!url) {
  console.error("❌ hr-diag-sso-flag: ต้องส่ง DATABASE_URL");
  process.exit(1);
}

/** createdAt = นาฬิกาฐานข้อมูล · updatedAt = นาฬิกาแอป ⇒ เผื่อคลาดกันตอนสร้าง */
const SQL = `
WITH prof AS (
  SELECT "tenantId", "systemId", "employeeId", "ssoEligible",
         ("ssoEligible" AND "updatedAt" > "createdAt" + interval '5 seconds') AS "resaved"
  FROM "HrSalaryProfile"
), slip AS (
  SELECT i."tenantId", i."systemId", i."employeeId",
         count(*) FILTER (WHERE r."status"::text IN ('APPROVED', 'PAID')) AS "issued",
         count(*) FILTER (WHERE r."status"::text = 'DRAFT') AS "draft"
  FROM "HrPayrollItem" i JOIN "HrPayrollRun" r ON r."id" = i."runId"
  WHERE i."ssoEmployeeSatang" > 0
  GROUP BY 1, 2, 3
)
SELECT p."tenantId", p."systemId",
       count(*)::int AS "profiles",
       count(*) FILTER (WHERE p."ssoEligible")::int AS "profilesDeduct",
       count(*) FILTER (WHERE p."resaved")::int AS "deductAndResaved",
       count(*) FILTER (WHERE p."resaved" AND coalesce(s."issued", 0) > 0)::int AS "resavedWithSsoSlips",
       coalesce(sum(s."issued") FILTER (WHERE p."resaved"), 0)::int AS "ssoSlipsApprovedOrPaid",
       coalesce(sum(s."draft") FILTER (WHERE p."resaved"), 0)::int AS "ssoSlipsDraft"
FROM prof p LEFT JOIN slip s USING ("tenantId", "systemId", "employeeId")
GROUP BY 1, 2
ORDER BY 1, 2`;

const c = new Client({ connectionString: url });
try {
  await c.connect();
  await c.query("BEGIN TRANSACTION READ ONLY");
  const mode = (await c.query(`SELECT current_setting('transaction_read_only') AS "ro"`)).rows[0]?.ro;
  if (mode !== "on") throw new Error("ธุรกรรมไม่ใช่แบบอ่านอย่างเดียว — หยุด");
  const rows = (await c.query(SQL)).rows as Record<string, string | number>[];
  await c.query("ROLLBACK");
  const flagged = rows.filter((r) => Number(r.deductAndResaved) > 0);
  for (const r of flagged) console.log(JSON.stringify(r));
  const sum = (k: string) => rows.reduce((t, r) => t + Number(r[k]), 0);
  console.log(`JSON_SUMMARY ${JSON.stringify({ script: "hr-diag-sso-flag", readOnly: true, hrSystems: rows.length, hrSystemsFlagged: flagged.length, deductAndResaved: sum("deductAndResaved"), resavedWithSsoSlips: sum("resavedWithSsoSlips"), ssoSlipsApprovedOrPaid: sum("ssoSlipsApprovedOrPaid"), ssoSlipsDraft: sum("ssoSlipsDraft") })}`);
} catch (e) {
  // ไม่พิมพ์ข้อความดิบ (อาจมีโฮสต์/ผู้ใช้ของฐาน)
  console.error(`❌ hr-diag-sso-flag: อ่านไม่สำเร็จ (${(e as { code?: string })?.code ?? (e as Error)?.name ?? "error"})`);
  process.exitCode = 1;
} finally {
  await c.end().catch(() => undefined);
}
