// assistant-coverage.ts — สถานะของ "เลขา"/MCP ต่อ op ของระบบคูปอง (กติกาเดียวกับ member/api/assistant-coverage.ts)
// เครื่องมือของสกิล `coupons` ทำงานกับระบบคูปองโดยตรงอยู่แล้ว (ไม่ต้องมีระบบสมาชิก) ⇒ ไม่เปิดชื่อที่สอง
import type { CoverageConfig } from "@/lib/api/assistant-coverage";

export const COUPON_COVERAGE: CoverageConfig = {
  reasons: {
    await_skill: "รอขึ้นทะเบียนชื่อเครื่องมือในสกิลของเลขา (src/lib/ai/skills.ts เป็นของกลาง — คำขออยู่ที่ ledger/native-plan/REQUESTS.md) · REST ใช้ได้แล้ว",
  },
  notExposed: { update: "await_skill" },
  via: { list: "coupon_list", get: "coupon_get", validate: "coupon_validate", toggle: "coupon_set_active", create: "coupon_create" },
};
