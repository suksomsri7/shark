// webhook-mask.ts — ปิดบังที่อยู่ในคำตอบของกฎอัตโนมัติ (B2-R1-2) · ตัวจริงอยู่ที่ `lib/core/mask-url.ts` (ใช้ร่วมกับ CRM)
//
// ผู้ที่ไม่ใช่ผู้ดูแลกฎ และผู้ช่วย AI ทุกกรณี เห็นแค่ปลายทางเป็นโดเมนไหน — เหตุผลเดียวกับที่บันทึกการทำงานของกฎเปิดเฉพาะผู้ดูแล
export { isMaskedWebhookUrl, maskRuleUrls, maskWebhookUrl } from "@/lib/core/mask-url";
