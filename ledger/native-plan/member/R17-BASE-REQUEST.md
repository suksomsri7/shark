# คำขอถึงห้องฐาน — รอบ 17 (สาขา `wip/native-member-r17`)

## 1. เครื่องมือรุ่นแรก `reward_list_redemptions` ยังคืนรหัสรับของเต็มทุกใบ
`src/lib/ai/tools.ts:401-433` ช่อง `โค้ด: r.code` — รหัส 6 ตัวของใบที่ "รอรับของ" ใครถือก็รับของได้ · ทางคีย์ API ปิดอยู่แล้ว (`LEGACY_MEMBER_TOOLS`) เหลือทางผู้ช่วยในนามคน
ขอ: ตัดช่อง `โค้ด` ออก (หรือถอดเครื่องมือนี้เมื่อเปิด `rewards.redemptions.list` เป็นเครื่องมือแทน) และแก้คำอธิบายที่บอกว่า "คืน … โค้ดรับของ" · คำสั่งในทะเบียนของสมาชิกปิดแล้วที่ `member/api/agent-secrets.ts`

## 2. ชั้นของ `rewards.redemptions.list` ทบทวนได้
ตั้งชั้น 3 เพราะคืนรหัสรับของทั้งร้าน · รอบนี้ผู้เรียกที่เป็น AI (`isAgentActor`) ไม่ได้ `code`/`qrCode` แล้ว ⇒ เหลือเหตุผลแค่ "อ่านรวมทั้งร้าน" (คีย์ API ยังได้รหัสเต็ม) — ฐานตัดสินว่าจะลดเป็นชั้น 1 ไหม

## 3. ถอด 5 ชื่อจากรายชื่อยกเว้นของสมาชิก
ไฟล์ `src/lib/api/risk-legacy-reads.ts` (นอกเขตสมาชิก · ตรึงคู่กับ `scripts/risk-legacy-frozen.json` และ fitness F13.44) — ประกาศชั้น 1–2 แล้วใน `risk-tiers.ts` ของสาขารวม:
`giftcards.balance` · `rewards.list` · `rewards.redemptions.lookup` · `stamps.cards.list` · `wallet.get`
ถอดหลังรวม `risk-tiers.ts` เท่านั้น (บนสาขานี้ยังไม่ประกาศ ถอดก่อน = เครื่องมือกลายเป็นชั้น 4)

## 4. ข้อสอบ `NSW-4.3` / `NSW-4.4` — ไม่ต้องปรับตัวเลข
จุดเขียน `AppSystem.settings` รายไฟล์เท่าเดิม (notifications 1 · privacy 1 · reports 3 · reviews 2 · visibility 1 · point/service 1) · ตัวล็อกแถวอยู่ที่ `member/settings-lock.ts` (อ่าน `FOR UPDATE` อย่างเดียว ไม่เขียน)
ยังไม่ได้รันชุดนี้กับฐานจริง (ห้ามในรอบนี้) — ขอให้ฐานรัน `qc-native-switch` หลังรวม · ถ้าต้องการ ใช้วิธีของ NSW-4.4 กับอีก 4 จุดได้เลย (ทุกจุดรอล็อกแถวเดียวกันแล้ว)

## 5. ข้อสอบใหม่
`scripts/qc-member-r17-unit.mts` (ไม่ต่อฐาน) — ถ้าฐานมีรายชื่อชุดที่ต้องรันก่อนรวม ขอเพิ่มชุดนี้
