# C7-K2 — คำขอถึงห้องสมาชิก: ทาง "ถอนอย่างเดียว" สำหรับ CRM (2 ม.ค. 2570 15:35 ไทย)

**มติเจ้าของ (พิมพ์ในห้อง CRM 2 ม.ค.): "ข้อ 1 ทาง ก"** — การบันทึก "ลูกค้าขอไม่รับข่าวสาร" ต้องทำได้เสมอ แม้ผู้กดไม่มีสิทธิ์แก้สมาชิก (`member.customer.update`)
วันนี้ (ของเดิมบน production): ผู้ไม่มีสิทธิ์ + ช่องทางที่ยินยอม/ไม่เคยถาม ⇒ `setConsent` ตอบ Forbidden ⇒ CRM ตอบ 409 "ลองใหม่" วนไม่จบ ธงไม่ตั้ง แคมเปญสมาชิกและ CRM ยังส่งต่อ

## ทำในเขต CRM ไม่ได้ (ผู้สร้างอ่านที่ `wip/native-crm-c7` `5c1f10192` · ผู้คุมเปิดโค้ดยืนยันเอง)
- ทางถอนเดียวของ facade = `setConsent` (`member/privacy.ts:703`) · ผู้กระทำต้องเป็นลูกค้าเจ้าของบัญชี หรือผ่าน `member.customer.update` — ไม่แยก "ให้" กับ "ถอน"
- `lockConsents` อ่านอย่างเดียว · เขียน `MemberConsent` ตรงจาก CRM ผิดสัญญา C7
- ทางเดียวที่เหลือคือสร้าง actor เจ้าของสมมติ (แบบ `SYSTEM_ACTOR` ใน `crm/emails.ts:373` ที่หน้ายกเลิกรับใช้) = ข้ามด่านสิทธิ์ของสมาชิก — **ห้องนี้ไม่ทำ**

## ขอให้เปิดใน facade `@/lib/modules/member`
```ts
withdrawConsentFor(
  ctx: { tenantId; systemId; actorUserId: string | null },
  actor: MemberActor,                 // ผู้กดจริง ไม่ยกระดับ
  customerId: string,
  input: { channel: string; source: string; via: "crm" },   // ไม่มีช่อง granted — ถอนได้อย่างเดียวตั้งแต่ชนิดข้อมูล
  tx?: Prisma.TransactionClient,
): Promise<ConsentDto>
```
- ไม่ตรวจ `member.customer.update` (ผู้เรียกรับรองว่าตรวจการมองเห็น + คีย์แก้ผู้ติดต่อฝั่ง CRM แล้ว) · ยังปฏิเสธ `role: "CUSTOMER"` ที่ไม่ใช่เจ้าของบัญชี · ถ้าทำได้ จำกัดผู้เรียกไว้ที่ `crm/consents.ts` ด้วยด่านสถาปัตยกรรม
- พฤติกรรมอื่นเท่า `setConsent({ granted: false })` ทุกข้อ: คิวเดียวกัน · ถอนทั้งสายที่ถูกรวม · ไม่ทับหลักฐานถอนเดิม · ซิงก์ธงการตลาด · เหตุการณ์ · `lastRefusedAt` · รับ `tx`
- ผู้ทำ = `ctx.actorUserId ?? actor.userId` · ลง `via: "crm"` ในสมุดตรวจ
- ไม่เสนอธง `skipPerm` บน `setConsent` เพราะพลาดคู่กับ `granted: true` ครั้งเดียว = ให้ความยินยอมแทนลูกค้า

## ฝั่ง CRM จะทำเมื่อของเข้า main (ใบ C7-K2 · ยังไม่เริ่มโค้ด)
1. `revokeOnMember` (`crm/consents.ts:441`) เรียกตัวใหม่ — ครอบ `setOptOut` · แปลง · รวม · เลิกกอง `skipped`
2. `consents.set` ใช้ตัวใหม่เฉพาะตอนถอน · การให้ยังใช้ `setConsent` (สิทธิ์เดิม)
3. ข้อสอบ `qc-crm-native-c6`: C7K-1.4 · C7R-3.1…3.5 ตรึงพฤติกรรมเก่า ต้องแก้
4. ใบแยก: ธงแยก `withdrawConsents` ให้จอแอปเปิดเมนูถอนรายช่องกับผู้ไม่มีสิทธิ์ · เลิก actor เจ้าของสมมติในขั้นถอนของ `emails.ts`

## ผู้คุมตัดสินเอง (ย้อนได้ · แจ้งเจ้าของแล้วในรายงาน)
- คีย์ API ที่มี `crm.contact.update`: ให้ `setOptOut` ถอนได้ด้วย (เป็นการหยุดส่ง ผิดไปทางไม่ส่ง) · `consents.set` รายช่องคง `crmOnly` เดิม
- C7 (`wip/native-crm-c7`) **ไม่รอ K2** — ขอรวมตามเดิมเมื่อข้อสอบคู่ของห้องสมาชิกพร้อม · K2 เป็นก้อนตามหลัง
