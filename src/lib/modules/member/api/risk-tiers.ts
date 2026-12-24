// risk-tiers.ts — ชั้นความเสี่ยงของคำสั่งระบบสมาชิก (native B2a · วิธีเติม: ledger/native-plan/base/RISK-TIERS-HOWTO.md)
//
// 🔴 ตอนนี้มีเฉพาะคำสั่งที่เปิดในประตูแอป (+ ที่ผู้ตรวจ B2-R1 ชี้) — ที่เหลือยังไม่ประกาศ = ชั้น 4 ตอนรัน (fitness F13.42 นับจำนวน ไม่แดง)
//    session สมาชิกเติมจาก `member/M3-RISK-TIERS.md` แล้วขอฐานใส่ `member` ใน `RISK_COMPLETE` (scripts/risk-modules.mts)

import type { RiskTable } from "@/lib/api/risk";

export const MEMBER_RISK: RiskTable = {
  immediateReady: null,
  rows: {
    "ping": { tier: 1, why: "อ่าน" },
    "members.list": { tier: 1, why: "อ่าน" },
    "members.search": { tier: 1, why: "อ่าน" },
    "members.brief": { tier: 1, why: "อ่าน" },
    "members.get": { tier: 1, why: "อ่าน" },
    "members.create": { tier: 3, why: "ส่งเหตุการณ์ member.created ซึ่งอาจไปถึงข้อความต้อนรับ/ของแจกของลูกค้า (M3 ข้อ D2)" },
    "members.setTags": { tier: 2, why: "สลับ add/remove กลับได้", undo: "members.setTags" },
    "fields.layout": { tier: 1, why: "อ่าน" },
    "vouchers.forMember": { tier: 1, why: "อ่าน" },
    "consents.get": { tier: 1, why: "อ่าน" },
    "tiers.evaluate": { tier: 2, why: "อ่านที่เขียนแคชยอดของสมาชิก — คำนวณซ้ำได้ (M3 ข้อ D15)" },
    "stamps.progress": { tier: 1, why: "อ่าน" },
    "points.settings.get": { tier: 2, why: "อ่านที่สร้างแถวค่าเริ่มต้นเมื่อยังไม่มี — ผลเหมือนเดิมทุกครั้ง" },
    "referrals.stats": { tier: 2, why: "อ่านที่สร้างแถวตั้งค่าแต้มเริ่มต้นเมื่อยังไม่มี (เหมือน points.settings.get — ข้อสอบนับแถวเจอ)" },
    "points.quoteEarn": { tier: 2, why: "อ่านที่สร้างแถวตั้งค่าแต้มเริ่มต้นเมื่อยังไม่มี (เหมือน points.settings.get)" },
    "points.quoteBurn": { tier: 2, why: "อ่านที่สร้างแถวตั้งค่าแต้มเริ่มต้นเมื่อยังไม่มี (เหมือน points.settings.get)" },
    "wallet.quote": { tier: 2, why: "อ่านที่สร้างแถวตั้งค่าแต้มเริ่มต้นเมื่อยังไม่มี (เหมือน points.settings.get)" },
    "campaigns.stats": { tier: 2, why: "อ่านที่เขียนแคชผลของแคมเปญทับของเดิม — คำนวณซ้ำได้" },
    "journeys.stats": { tier: 2, why: "อ่านที่เขียนแคชผลของ journey ทับของเดิม — คำนวณซ้ำได้ (qc-ai-reads-no-write เจอ)" },
    "journeys.runs": { tier: 2, why: "อ่านที่เขียนแคชผลของ journey ทับของเดิม (ตัวเดียวกับ journeys.stats)" },
    "segments.delete": { tier: 4, why: "ลบ (M3 ข้อ D14)" },
  },
};
