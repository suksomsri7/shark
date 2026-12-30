# ตัวล็อกความยินยอม — วิธีเรียกจาก CRM

ใช้แทน `holdMemberConsents` ใน `src/lib/modules/crm/consents.ts` (ที่จองแถว `MemberConsent` เอง)

```ts
// facade: @/lib/modules/member
lockConsents(ctx: { tenantId; systemId; actorUserId }, customerId: string, tx): Promise<ConsentDto[]>
```

- ถือคิวของลูกค้าคนนี้จนจบ `tx` แล้วคืนสถานะ**ทุกช่องทางที่อ่านหลังได้คิว** (รูปเดียวกับ `getConsents`)
- `granted: null` = ไม่เคยมีแถว (ไม่เคยถาม) · `false` = ไม่ยินยอม · `true` = ยินยอม
- **ไม่สร้างแถวจอง** ใช้ `pg_advisory_xact_lock` ต่อ (ร้าน, ลูกค้า) จึงไม่มีรายชื่อ "ช่องทางที่เพิ่งจอง" และไม่มีอะไรค้างหลัง commit
- ไม่ตรวจสิทธิ์และไม่ต้องมีผู้กระทำ (สิทธิ์ตรวจใน `setConsent` เหมือนเดิม) · หาลูกค้าไม่เจอในระบบสมาชิกนี้ = `MemberNotFoundError`
- เรียกซ้ำ และเรียก `setConsent` / `getConsents` ต่อด้วย `tx` เดียวกันได้ ไม่ติดล็อกตัวเอง

## ลำดับล็อก

แถวผู้ติดต่อ CRM (`FOR UPDATE`) → `lockConsents` → แถว `MemberConsent` → แถว `Customer` (สองชั้นหลังอยู่ใน `setConsent`)

- ครั้งละหนึ่งลูกค้า · ถ้าวันหนึ่งต้องหลายคนในธุรกรรมเดียว ให้เรียกตามลำดับรหัสลูกค้า (ฝั่งรวมสมาชิกเรียงแบบนี้)
- ห้ามแตะแถว `Customer` (รวมการรวม Party ที่เขียน `Customer.partyId`) **ก่อน** `lockConsents` ในธุรกรรมเดียวกัน
- ธุรกรรมต้องเป็น READ COMMITTED (ค่าเริ่มต้น)

## ตัวอย่าง

```ts
await prisma.$transaction(async (tx) => {
  await lockContactRows(tx, ctx, [contact.id]);
  const cur = (await m.lockConsents(mctx, customerId, tx)).find((r) => r.channel === channel);
  const never = cur?.granted == null;                 // เดิมคือผลของ holdMemberConsents
  assertConsentAsSeen(/* cur */);                      // ไม่ตรง = 409 ยังไม่เขียนอะไร
  await m.setConsent(mctx, actor, customerId, { channel, granted, source }, tx);
});
```

## สิ่งที่ `setConsent` เปลี่ยน

- ถือคิวเดียวกันเองเสมอ แล้วนับธงรวมหลังได้คิว · ผู้เรียกที่ไม่เรียก `lockConsents` ก่อนก็ไม่เกิดธงค้าง
- ลูกค้าถูกรวม/ปิดไป**ระหว่างรอคิว** = `MemberConflictError` (409) ยังไม่เขียนอะไร
- ล็อกไขว้ (40P01/40001): ไม่ส่ง `tx` = ทำใหม่เองไม่เกิน 4 รอบ แล้ว 409 · ส่ง `tx` = โยนต่อ ผู้เรียกต้องเริ่มธุรกรรมใหม่เอง (CRM มี `EXPECTED_TRIES` อยู่แล้ว)

## ช่วงที่ CRM ยังใช้ `holdMemberConsents`

ขึ้นก่อนได้ ผลข้อมูลถูกต้อง แต่ล็อกไขว้กันได้ (เขาถือแถวแล้วรอคิว เราถือคิวแล้วรอแถว) ฐานยกเลิกฝั่งหนึ่ง: ฝั่งสมาชิกทำใหม่เอง ฝั่ง CRM ใช้วงลองใหม่เดิม · ย้ายมาใช้ `lockConsents` แล้วอาการนี้หาย
ข้อสอบ: `scripts/qc-member-consent-race.mts` หมวด 4 (ตัวล็อก) และหมวด 5 (ล็อกไขว้กับแบบเดิม)
