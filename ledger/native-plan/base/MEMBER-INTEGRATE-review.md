# ผลผู้ตรวจอิสระของฐาน — รวมงานสมาชิก (26 ธ.ค. · อ่านโค้ดอย่างเดียว)

สาขา `wip/member-integrate` `9e0727cc2` = main `c8ddb1bff` + `origin/wip/native-member-screens` `7b2bf07d8` (ต้นไม้ไฟล์เท่ากับ `7b2bf07d8` ทุกไบต์) · ผู้ตรวจ: ตัวแทนอิสระของฐาน ไม่ได้รันชุดทดสอบ

**คำตัดสิน:** รวมเข้าสาขารวมได้ · ขึ้น production ได้เมื่อครบเงื่อนไข 1–5 · ไม่พบวิกฤต · ช่วง `6764d1543..2d1bde4de` อ่านครบทุกบรรทัด: ถูกต้อง (ไม่มีเงินค้างครึ่งทาง · คำปฏิเสธ 409 ไม่ถูกจำ)

เงื่อนไขก่อนขึ้น
1. H1 ตั้งจุดตัด `GIFTCARD_POST_AUTO_SINCE` (`YYYY-MM-DD HH:MM:SS` UTC · รูปผิด = ถอยไปใช้ค่าในโค้ด 5 ม.ค. 2027 เงียบ ๆ) แล้วยืนยันว่ามีผล — ไม่ตั้ง: ตาข่ายลงบัญชีบัตร + ด่านกัน VAT ซ้ำปิดจนถึง 5 ม.ค. และ `giftcards.postings.post` ยังไม่มีปุ่ม (`giftcard/pending.ts:23,64-70` · `service.ts:109-115`)
2. M2 ห้ามเปิดสวิตช์ "เห็นสมาชิกทุกสาขา" จนแก้ `customer_search` (`src/lib/ai/tools.ts` คืน `c.phone` ดิบ — ผู้คุมฐานเปิดดูยืนยัน) และ `customer_points` · `settings.visibility.set` คีย์ชุด member-admin เรียกได้ทันทีที่ขึ้น
3. แจ้งผู้ใช้คีย์ API: `rewards.redeem` ต้อง `member.loyalty.fulfil` · `giftcards.balance/use/reload` + `wallet.apply` เพดาน 30/นาที 500/วันต่อคีย์ 3,000/วันต่อร้าน · บัตรนอกระบบสมาชิกของคีย์ = 404 · `balance` ไม่คืน `ownerCustomerId` · `sell/reload` ตรวจสาขา · `members.duplicates.list/compare` ไม่สแกนเอง (ต้อง `scan`)
4. ร้านบัตรแลกบริการ + VAT: M1 (หน้าขาย POS ข้อความวน "ค้นบัตรใหม่" `pos/register.ts:3192,3236` แทน `SALE_POSTING_MSG`) · M4 (ภาษีของการใช้หายเมื่อใช้ขณะร้านปิดลงบัญชี — ของเดิม รอผู้ทำบัญชี)
5. รันบนผลรวม: `qc-hf-tx` `qc-acc-v2-taxopt` `qc-pos-p1.12` `qc-pos-p2.9` `qc-ai-reads-no-write` `qc-app-gateway` `qc-member-m5a/m5b/dup-readonly/taxopt2/ai-coverage` fitness build

อื่น ๆ
- M3 (ของเดิม): ใช้บัตรมูลค่าเงินทาง API ตัดยอดแล้วลงบัญชีล้ม → `idempotency_outcome_unknown` ชวนส่งรหัสใหม่ = ตัดซ้ำ (`giftcard/service.ts:1298-1310`)
- M5 (ใหม่): `members.create` รับ `marketingConsent` แต่การ์ดยืนยันของ `member_register` ไม่แสดง (PDPA) — เขตสมาชิก
- L1 คำสั่งใหม่ยังไม่มีแถวใน `risk-tiers.ts` (ตอนรัน = ชั้น 4) · L2 ตัวนับค้นเลขบัตรของ MCP ถังเดียวต่อร้าน · L3 `members.duplicates.scan` ยังไม่เป็นเครื่องมือ MCP · L4 WARN เขียนก่อนรู้ผลธุรกรรม · L5 P2002 ถูกจัดเป็น "บัญชีไม่รับ" · L6 เปิดสวิตช์แล้วคนจำกัดสาขาที่มี `giftcard.manage` ออก PIN บัตรสาขาอื่นได้
- นอกเขตสมาชิก: ไม่มี migration/ไฟล์กลาง/POS/account · ข้อสอบเดิมที่ถูกแก้ 4 ไฟล์ (`qc-acc-v2-taxopt` G7.5 · `qc-hf-tx` · `qc-member-ai-coverage` S6.1 · `qc-member-m3.11` S4.2 — ข้อหลังไม่อยู่ในคำแจ้งของสมาชิก)
- จอสมาชิกเดิมในแอปถูกแทนในไฟล์เดียวกัน ⇒ OTA ต้องส่งหลังเซิร์ฟเวอร์ขึ้น · จอยังไม่ลงทะเบียนใน `native-systems.ts`
- ไม่ได้อ่าน: จอแอปส่วนใหญ่ (`sheets/redeem/giftcards/Home/Detail/new/fulfil.tsx`) · m5a/m5b ทั้งไฟล์ · ข้อมูลจริงของร้าน
