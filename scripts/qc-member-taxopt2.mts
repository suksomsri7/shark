// QC TAXOPT2 (ฝั่งสมาชิก) — ทางเข้าของข้อสอบ op `giftcards.preRegVat` (เลือกการคิด VAT ของบัตรแลกบริการที่ขายก่อนจด VAT)
//
// TAXOPT2 REVIEW-FIX N10: op นี้เคยยืม test id "M2.10-S1.1" (ข้อสอบทะเบียนของ M2.10 ที่ไม่เกี่ยวกัน) เพราะ fitness F13.7 ต้องการให้ test id ของ op สมาชิก
//   ปรากฏในไฟล์ scripts/qc-member-*.mts · ตอนนี้ op มี test id ของตัวเอง "M2.6-S20.1" (รูป M<x>.<y>-S… ที่ M1.11-S1.1 / M2.10-S1.1 บังคับ) และไฟล์นี้คือทางเข้าฝั่งสมาชิกของมัน:
//   ข้อสอบจริง (REST ไป-กลับ · 403 · เหตุผลสั้น · AuditLog · ข้อเสนอของผู้ช่วย · MCP · จำนวนจากเซิร์ฟเวอร์ · ข้อมูลตอนขายบนการ์ด) = ข้อ M2.6-S20.1 (เดิม TAXOPT2-M3) + TAXOPT2-M4 M5 M7 M8 M9 M10
//   อยู่ใน scripts/qc-account-api-taxopt2.mts (ฟิกซ์เจอร์เดียวกับข้อ A ของฝั่งบัญชี — ไม่แยกร้านทิ้งสองชุด) ⇒ ไฟล์นี้รันชุดนั้นทั้งชุด (ผล/รหัสออกเป็นของชุดนั้น)
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh <env QC ของเลน> pnpm exec tsx scripts/qc-member-taxopt2.mts
export const MEMBER_OP_TEST_IDS = ["M2.6-S20.1"] as const;
await import("./qc-account-api-taxopt2.mts" as string);
