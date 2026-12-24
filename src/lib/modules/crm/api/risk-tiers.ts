// risk-tiers.ts — ชั้นความเสี่ยงของคำสั่ง CRM (native B2a · วิธีเติม: ledger/native-plan/base/RISK-TIERS-HOWTO.md)
// 🔴 ตอนนี้มีเฉพาะคำสั่งที่เปิดในประตูแอป — ที่เหลือยังไม่ประกาศ = ชั้น 4 ตอนรัน (fitness F13.42 นับจำนวน ไม่แดง)

import type { RiskTable } from "@/lib/api/risk";

export const CRM_RISK: RiskTable = {
  immediateReady: null,
  rows: {
    "ping": { tier: 1, why: "อ่าน" },
    "contacts.list": { tier: 1, why: "อ่าน" },
    "contacts.get": { tier: 1, why: "อ่าน" },
    "contacts.create": { tier: 2, why: "รายชื่อใหม่ เก็บเข้าคลังได้ · แจ้งเฉพาะพนักงานเจ้าของรายชื่อ", undo: "contacts.archive" },
    "contacts.update": {
      tier: 2,
      why: "ส่งค่าเดิมกลับได้",
      undo: "contacts.update",
      byInput: [{ field: "moveOpenDeals", in: [true], tier: 3, why: "ย้ายดีลที่เปิดอยู่ทั้งหมดไปบริษัทใหม่ ไม่มีคำสั่งเดียวที่ย้อนได้" }],
    },
    "contacts.setTags": { tier: 2, why: "สลับ add/remove กลับได้", undo: "contacts.setTags" },
    "automation.rules.list": { tier: 1, why: "อ่าน · ที่อยู่เว็บฮุคถูกปิดบังให้ผู้ช่วยแล้ว" },
    "contacts.archive": { tier: 4, why: "ไม่มีคำสั่งกู้คืนในทะเบียน" },
  },
};
