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
    // ── คำสั่งหน้าร้านของแอป (M5a/M5b) ──
    "wallet.get": { tier: 1, why: "อ่าน" },
    "units.mine": { tier: 1, why: "อ่าน" },
    "settings.visibility.get": { tier: 1, why: "อ่านสวิตช์เปิด/ปิดค่าเดียว ไม่มีข้อมูลบุคคล (ตัวตั้งค่าเป็นชั้น 4)" },
    "stamps.cards.list": { tier: 1, why: "อ่าน — PIN พนักงานของใบไม่ออกในคำตอบ" },
    "stamps.add": { tier: 3, why: "ตรามีมูลค่า · ครบใบแล้วจ่ายรางวัล (แต้ม/voucher) ทันที และหลังจ่ายแล้วยกเลิกตราไม่ได้ — ย้อนได้เฉพาะใบที่ยังไม่ครบ", undo: "stamps.void" },
    "stamps.void": { tier: 3, why: "ตัดตราที่มีมูลค่าออกจากใบของลูกค้า · ไม่มีคำสั่งคืนรายการที่ยกเลิก (ต้องประทับใหม่ ซึ่งติดเพดานต่อวัน)" },
    "points.earnPurchase": { tier: 3, why: "ให้แต้ม (มูลค่า) จากยอดที่คนกรอกโดยไม่มีบิลยืนยัน · เกินเพดานเป็นคำขออนุมัติ · ไม่มีคำสั่งย้อนเฉพาะรายการ" },
    "rewards.list": { tier: 1, why: "อ่าน" },
    "rewards.redemptions.list": { tier: 3, why: "อ่านรวมทั้งร้านที่คืนรหัสรับของซึ่งแลกเป็นของได้ (ทางแอปปิดตามสิทธิ์ แต่ตัวคำสั่งไม่ปิด) — เข้มกว่าเอกสาร (1) จนกว่าจะปิดรหัสที่ตัวคำสั่ง" },
    "rewards.redemptions.lookup": { tier: 1, why: "อ่าน — ต้องมีรหัสของใบแลกอยู่แล้ว" },
    "rewards.redeem": { tier: 3, why: "ตัดแต้ม/ตรา/สต็อกทันที และยิงเหตุการณ์ที่กฎอัตโนมัติใช้ต่อได้ · ยกเลิกคืนได้เฉพาะก่อนส่งมอบ (คำสั่งยกเลิกเป็นชั้น 4)", undo: "rewards.cancel" },
    "rewards.fulfil": { tier: 4, why: "ของออกจากร้านแล้ว · ส่งมอบแล้วยกเลิกคืนแต้มไม่ได้และไม่มีคำสั่งย้อน — เข้มกว่า M3 (3)" },
    "rewards.cancel": { tier: 4, why: "คืนแต้ม/ตรา/สต็อกและปิดใบแลกถาวร — ไม่มีคำสั่งเปิดใบเดิมกลับ" },
    "giftcards.settings.get": { tier: 1, why: "อ่าน" },
    "giftcards.balance": { tier: 2, why: "อ่านที่เขียนตัวนับการค้นเลขบัตร (กันไล่เดาเลข) — ไม่แตะบัตรหรือยอดเงิน" },
    "giftcards.sell": { tier: 3, why: "รับเงินผ่าน POS เกิดบิลและบัตรที่ใช้แทนเงินได้ · คำตอบมี PIN ครั้งเดียว · ไม่มีคำสั่งย้อนในระบบสมาชิก" },
    "giftcards.reload": { tier: 3, why: "รับเงินผ่าน POS แล้วเพิ่มยอดในบัตร · ไม่มีคำสั่งย้อนในระบบสมาชิก" },
    "giftcards.pin.reissue": { tier: 4, why: "PIN = สิทธิ์ใช้เงินในบัตร · PIN เดิมใช้ไม่ได้ทันทีและเอากลับไม่ได้" },
    "giftcards.postings.pending": { tier: 1, why: "อ่าน — เลขบัตรปิดบัง ไม่มีชื่อเจ้าของ" },
    "giftcards.postings.post": { tier: 3, why: "ลงรายการในสมุดบัญชีจริง · แก้ได้ที่ระบบบัญชีเท่านั้น ไม่มีคำสั่งย้อนที่นี่" },
    "giftcards.postings.dismiss": { tier: 3, why: "หยุดการลงบัญชีของเงินที่รับแล้ว (รวมการเติม/การใช้ของบัตรใบนั้นเมื่อเป็นรายการขาย) และแจ้งเจ้าของร้าน · เอาเครื่องหมายออกได้", undo: "giftcards.postings.restore" },
    "giftcards.postings.restore": { tier: 3, why: "รายการกลับเข้าคิวลงบัญชี งานรายวันอาจลงสมุดจริงให้ — ลงแล้วทำเครื่องหมายซ้ำไม่ได้", undo: "giftcards.postings.dismiss" },
    // รอบ 16 — งานหลังร้านที่จำกัดตามสาขาและยังไม่เปิดในแอป: ชั้น 4 เท่ากับตอนที่ยังไม่ประกาศ ไม่ได้ลดชั้นใด
    "points.adjust": { tier: 4, why: "เพิ่ม/หักแต้มลูกค้าโดยตรง" },
    "vouchers.cancel": { tier: 4, why: "ลูกค้าเสียใบ — ยกเลิกแล้วเอากลับไม่ได้" },
    "tiers.setManual": { tier: 4, why: "เปลี่ยนระดับและสิทธิประโยชน์ของลูกค้าโดยไม่ดูเกณฑ์" },
    "members.merge": { tier: 4, why: "ย้ายแต้ม/ตรา/voucher/บัตรไปอีกคน — ย้อนไม่ได้" },
    "privacy.erase": { tier: 4, why: "ลบข้อมูลส่วนบุคคลถาวร" },
    "settings.visibility.set": { tier: 4, why: "ขยายว่าใครเห็นข้อมูลส่วนบุคคล" },
  },
};
