// risk-tiers.ts — ชั้นความเสี่ยงของคำสั่งบัญชี (native B2a · วิธีเติม: ledger/native-plan/base/RISK-TIERS-HOWTO.md)
// 🔴 ตอนนี้มีเฉพาะคำสั่งที่เปิดในประตูแอป — ที่เหลือยังไม่ประกาศ = ชั้น 4 ตอนรัน (fitness F13.42 นับจำนวน ไม่แดง)

import type { RiskTable } from "@/lib/api/risk";

export const ACCOUNT_RISK: RiskTable = {
  immediateReady: null,
  rows: {
    "ping": { tier: 1, why: "อ่าน" },
    "documents.list": { tier: 1, why: "อ่าน" },
    "documents.get": { tier: 1, why: "อ่าน" },
    "documents.legal-warnings": { tier: 1, why: "อ่าน · รั้วบัญชีเรียกภายในด้วยผู้ช่วย (ai/account-fence.ts) — ชั้นสูงกว่านี้ = คำเตือนกฎหมายหายเงียบ" },
    "documents.send-status": { tier: 1, why: "อ่าน · ลิงก์สาธารณะถูกตัดที่ชั้นเครื่องมือ (ai/account-ops.ts PUBLIC_LINK_OPS)" },
    "documents.send-preview": { tier: 1, why: "อ่าน · ลิงก์สาธารณะถูกตัดที่ชั้นเครื่องมือ (ai/account-ops.ts PUBLIC_LINK_OPS)" },
    "documents.create": { tier: 3, why: "เอกสารเงิน/ภาษี" },
    "documents.void": { tier: 4, why: "ยกเลิกเอกสาร ย้อนไม่ได้" },
    "payment-requests.list": { tier: 3, why: "คืนลิงก์จ่ายเงินที่ส่งออกนอกร้านได้และเปิดได้โดยไม่ล็อกอิน (คงลิงก์ไว้ตามคำตัดสินผู้คุม — ไม่ถูกตัดที่ชั้นเครื่องมือ)" },
    "contacts.list": { tier: 1, why: "อ่าน" },
    "contacts.get": { tier: 1, why: "อ่าน" },
    "contacts.create": { tier: 2, why: "ผู้ติดต่อใหม่ เก็บเข้าคลังได้", undo: "contacts.archive" },
    "contacts.update": { tier: 3, why: "ชื่อ/เลขภาษี/ที่อยู่ใช้ออกเอกสารภาษีและหัก ณ ที่จ่าย — ไม่แน่ใจ ใช้ชั้นสูงกว่า", undo: "contacts.update" },
    "contacts.archive": { tier: 2, why: "กู้คืนได้", undo: "contacts.restore" },
  },
};
