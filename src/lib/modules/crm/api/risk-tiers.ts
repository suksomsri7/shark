// risk-tiers.ts — ชั้นความเสี่ยงของคำสั่ง CRM (native B2a · วิธีเติม: ledger/native-plan/base/RISK-TIERS-HOWTO.md)
// 🔴 ตอนนี้มีเฉพาะคำสั่งที่เปิดในประตูแอป (57 + automation.rules.list) — ที่เหลือยังไม่ประกาศ = ชั้น 4 ตอนรัน (fitness F13.42 นับจำนวน ไม่แดง)

import type { RiskTable } from "@/lib/api/risk";

/** ชั้น 3 เพราะเหตุการณ์ (`crm.deal.* · crm.contact.* · crm.company.*` ผ่าน emitOutbox ในบริการ) เข้ากฎอัตโนมัติของร้านได้ ซึ่งส่งของออกนอกได้ */
const FIRES = "ยิงเหตุการณ์ที่ปลุกกฎอัตโนมัติของร้านได้ (กฎส่งอีเมล/ข้อความ/เว็บฮุค) ย้อนแล้วของที่ส่งไม่ถอย";

export const CRM_RISK: RiskTable = {
  immediateReady: null,
  rows: {
    "ping": { tier: 1, why: "อ่าน" },
    "contacts.list": { tier: 1, why: "อ่าน" },
    "contacts.get": { tier: 1, why: "อ่าน" },
    "contacts.create": { tier: 3, why: `${FIRES} · เก็บเข้าคลังได้`, undo: "contacts.archive" },
    "contacts.update": { tier: 3, why: FIRES, undo: "contacts.update" },
    "contacts.setTags": { tier: 3, why: FIRES, undo: "contacts.setTags" },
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
    "companies.setParent": { tier: 3, why: FIRES, undo: "companies.setParent" },
    // ── คำสั่งเดิมที่ C2a เปิดในประตูแอป (จากตารางเดียวกัน) ──
    "deals.list": { tier: 1, why: "อ่าน" },
    "deals.board": { tier: 1, why: "อ่าน" },
    "deals.get": { tier: 1, why: "อ่าน" },
    "deals.create": { tier: 3, why: "ย้อนได้ด้วยการลบถาวรเท่านั้น (ชั้น 4) · ปลุกกฎอัตโนมัติ" },
    "deals.update": { tier: 3, why: FIRES, undo: "deals.update" },
    "deals.move": { tier: 3, why: FIRES, undo: "deals.move" },
    "deals.reassign": { tier: 3, why: "เปลี่ยนว่าใครเห็นดีล · คนโอนอาจโอนกลับเองไม่ได้ · นับเพดานโอนต่อวัน" },
    "deals.nextStep.set": { tier: 3, why: FIRES, undo: "deals.nextStep.set" },
    "pipelines.list": { tier: 1, why: "อ่าน" },
    "activities.list": { tier: 1, why: "อ่าน" },
    "activities.due.list": { tier: 1, why: "อ่าน" },
    "activities.log": { tier: 3, why: "ลงไทม์ไลน์และประวัติสมาชิก · ลบแถวแล้วของที่ส่งต่อไม่ถอย · อาจแจ้งเตือนคนที่ถูกกล่าวถึง" },
    "activities.complete": { tier: 3, why: "ไม่มีคำสั่งย้อน และปลุกระบบอื่น" },
    "activities.reschedule": { tier: 2, why: "ส่งเวลาเดิมกลับ", undo: "activities.reschedule" },
    "contacts.search": { tier: 1, why: "อ่าน" },
    "deals.lines.set": { tier: 3, why: "เงิน — แทนรายการทั้งชุด" },
    "deals.quote": { tier: 3, why: "ออกใบเสนอราคาในสมุดบัญชี" },
    "deals.invoice": { tier: 3, why: "ออกใบแจ้งหนี้ในสมุดบัญชี (เอกสารภาษี)" },
    "deals.delete": { tier: 4, why: "ลบถาวร" },
    "deals.stale.list": { tier: 1, why: "อ่าน" },
    "activities.get": { tier: 1, why: "อ่าน" },
    "activities.update": { tier: 2, why: "ปักหมุด/เลิกปักหมุดสลับกลับได้", undo: "activities.update", byInput: ["title", "body", "outcome", "mentions"].map((field) => ({ field, sent: true, tier: 3, why: "ระบบไม่เก็บข้อความเดิม · กล่าวถึงคนใหม่ = แจ้งเตือน" }) as const) },
    "activities.delete": { tier: 4, why: "ลบถาวร" },
    "activities.taskCard.open": { tier: 3, why: "สร้างการ์ดในบอร์ดงานอีกระบบ ไม่มีคำสั่งย้อนใน CRM" },
    "search": { tier: 1, why: "อ่าน" },
    "contacts.brief": { tier: 1, why: "อ่าน" },
    "contacts.setLeadStatus": { tier: 3, why: FIRES, undo: "contacts.setLeadStatus" },
    "contacts.assign": { tier: 3, why: "เปลี่ยนว่าใครเห็นลูกค้าคนนี้ · คนโอนอาจมองไม่เห็นแล้วจึงโอนกลับเองไม่ได้ · แจ้งเตือนผู้รับ" },
    "contacts.setOptOut": { tier: 3, why: "ความยินยอม · ถอนฝั่งสมาชิกด้วยและไม่คืนให้เมื่อย้อน", byInput: [{ field: "optOut", in: [false], tier: 4, why: "กลับไปส่งข่าวสารหาคนที่เคยขอไม่รับ" }] },
    "contacts.setTrackingOptOut": { tier: 3, why: "ความยินยอมเรื่องการติดตาม", byInput: [{ field: "optOut", in: [false], tier: 4, why: "กลับไปติดตามคนที่เคยขอไม่ให้ติดตาม" }] },
    "contacts.convert": { tier: 4, why: "ย้อนไม่ได้ (แปลงแล้วแปลงซ้ำไม่ได้) · อาจสร้างสมาชิก บริษัท ดีล พร้อมกัน" },
    "companies.list": { tier: 1, why: "อ่าน" },
    "companies.get": { tier: 1, why: "อ่าน" },
    "companies.create": { tier: 3, why: `${FIRES} · เก็บถาวรได้`, undo: "companies.archive" },
    "companies.update": { tier: 3, why: FIRES, undo: "companies.update" },
    "companies.setOwner": { tier: 3, why: "เปลี่ยนว่าใครเห็นบริษัท · คนโอนอาจโอนกลับเองไม่ได้" },
    "companies.contacts.add": { tier: 3, why: "คนเดิมที่เคยออก: สิทธิ์พอร์ทัลรอบเก่าถูกถอน · มีผลกับบริษัทหลักของลูกค้า" },
    "companies.contacts.remove": { tier: 4, why: "ถอนสิทธิ์พอร์ทัลและปิดการเข้าสู่ระบบของคนนั้นทันที เพิ่มกลับแล้วไม่ฟื้น" },
    "companies.archive": { tier: 4, why: "เก็บบริษัท — ชั้นเดียวกับ contacts.archive (คำสั่งย้อน companies.restore เป็นชั้น 4)", undo: "companies.restore" },
    // danger 3 ตัว: มติฐาน 25 ธ.ค. = ชั้น 4 (ใบ CRM เสนอ 3) · ยังไม่เป็นเครื่องมือจน B2g
    "deals.reopen": { tier: 4, why: "ถอนคอมมิชชันของการชนะครั้งก่อน" },
    "contacts.restore": { tier: 4, why: "ข้อมูลส่วนบุคคลกลับมาใช้งาน" },
    "companies.restore": { tier: 4, why: "กลับเข้ารายการพร้อมเลขภาษีและผู้ติดต่อ" },
  },
};
