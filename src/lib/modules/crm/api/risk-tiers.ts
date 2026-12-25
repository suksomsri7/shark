// risk-tiers.ts — ชั้นความเสี่ยงของคำสั่ง CRM (native B2a · วิธีเติม: ledger/native-plan/base/RISK-TIERS-HOWTO.md)
// 🔴 ตอนนี้มีเฉพาะบางคำสั่งที่เปิดในประตูแอป + คำสั่งใหม่ของ C2a — ที่เหลือยังไม่ประกาศ = ชั้น 4 ตอนรัน (fitness F13.42 นับจำนวน ไม่แดง)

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
    "contacts.archive": { tier: 4, why: "เก็บรายชื่อลูกค้า — คงชั้นเดิมไว้แม้มี contacts.restore แล้ว (คำสั่งย้อนเป็นชั้น 4)" },
    // ── คำสั่งใหม่ของ C2a (ตาราง: ledger/native-plan/crm/RISK-TIERS.md) ──
    "deals.lostReasons.list": { tier: 1, why: "อ่าน" },
    "deals.stageFields.list": { tier: 1, why: "อ่าน" },
    "deals.owners.list": { tier: 1, why: "อ่าน · ชื่อพนักงานเท่านั้น ไม่มีเบอร์/อีเมล" },
    "activities.calls.prompt": { tier: 1, why: "อ่าน · ชื่อลูกค้า/ดีลที่คนเรียกเห็น ไม่มีเบอร์" },
    "activities.calls.log": { tier: 3, why: "ปลุกคะแนนและกฎอัตโนมัติซึ่งไม่ถอยตามเมื่อลบ" },
    "deals.pipeline.set": { tier: 3, why: "ไปขั้นแรกของสายงานใหม่ — ย้ายกลับแล้วไม่ได้ขั้นเดิม" },
    "contacts.consents.set": { tier: 4, why: "ความยินยอม PDPA เป็นหลักฐานที่เพิ่มแถวอย่างเดียว · ใช้ตัดสินว่าส่งหาลูกค้าได้ไหม" },
    "companies.setParent": { tier: 2, why: "ตั้งค่าเดิมกลับได้", undo: "companies.setParent" },
    // danger 3 ตัว: มติฐาน 25 ธ.ค. = ชั้น 4 (ใบ CRM เสนอ 3) · ยังไม่เป็นเครื่องมือจน B2g
    "deals.reopen": { tier: 4, why: "ถอนคอมมิชชันของการชนะครั้งก่อน" },
    "contacts.restore": { tier: 4, why: "ข้อมูลส่วนบุคคลกลับมาใช้งาน" },
    "companies.restore": { tier: 4, why: "กลับเข้ารายการพร้อมเลขภาษีและผู้ติดต่อ" },
  },
};
