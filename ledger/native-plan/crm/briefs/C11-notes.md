# C11 — `optOutsOfMember` ให้โมดูลสมาชิกถามตอนรวมสมาชิก

โค้ด `src/lib/modules/crm/member-opt-outs.ts` · ส่งออกจาก `@/lib/modules/crm` · ข้อสอบ `scripts/qc-crm-native-c11.mts` · อ่านล้วน ไม่มี migration ไม่ออก API/เครื่องมือ

## ลายเซ็น

```ts
optOutsOfMember(tenantId: string, members: readonly { id: string; partyId: string | null }[], tx?): Promise<{
  byCustomer: Record<customerId, MemberOptOut>;   // ครบทุกรหัสที่ส่งมา
  all: MemberOptOut;                              // รวมทั้งชุด
  incomplete: boolean;                            // ชนเพดาน = ถือว่าไม่รับทุกช่องทาง
}>
MemberOptOut = {
  channels: { channel: string; at: Date | null }[];
  contacts: { id: string; via: "linked" | "sameParty" | "mergedInto"; erased: boolean; channels: string[] }[];
}
```

**ทำไมรับ `partyId` จากผู้เรียก:** facade สมาชิกไม่มีฟังก์ชัน "รหัสสมาชิก → Party" ที่อ่านใน tx ได้ และใบนี้แก้โมดูลสมาชิกไม่ได้ · ห้องสมาชิกถือแถว `Customer` อยู่แล้วตอนรวม
บังคับเป็นช่องของแต่ละคน (ไม่ใช่อาร์กิวเมนต์เสริม) เพราะลืมส่ง = ทาง Party หายเงียบ ๆ และทำให้ตอบรายคนได้

## วิธีเรียกจากโมดูลสมาชิก

```ts
const { optOutsOfMember } = await import("@/lib/modules/crm"); // lazy — facade CRM ลากบัญชี/แชท และ session-facade ของสมาชิก เข้ากราฟ
const r = await optOutsOfMember(ctx.tenantId, chainRows /* {id, partyId} ทุกคนในสาย */, tx);
const refused = r.incomplete ? consentChannels().map((c) => c.key) : r.all.channels.map((c) => c.channel);
```

- **ต้องเพิ่มเส้น `"member→crm"` ใน `ALLOWED_EDGES` ของ `scripts/fitness.mts` (F2.1)** — วันนี้ยังไม่มี · ใบนี้ไม่ได้เพิ่มเพราะยังไม่มีผู้เรียก
- เรียก `import()` ก่อนเปิดธุรกรรม (ครั้งแรกโหลดทั้งโมดูล) แล้วส่ง `tx` ตอนถาม
- ส่ง `partyId` ค่าก่อนหรือหลัง `mergeParties` ก็ได้ ฟังก์ชันตามสายการรวม Party ทั้งขึ้นและลง

## ใครถูกนับ (`via`) — ยืนยันจากโค้ด

| ที่มา | เงื่อนไข | หลักฐาน |
|---|---|---|
| `linked` | `memberCustomerId` อยู่ในชุด ทุกระบบ CRM ของร้าน รวมที่เก็บถาวรและที่ถูกรวมไปแล้ว | `archiveContact` แตะแค่ `archivedAt` · `mergeContacts` เขียนแถวที่ถูกรวมแค่ `mergedIntoId`+`archivedAt` |
| `sameParty` | Party เดียวกัน (ตามการรวม Party ทั้งสาย) และ `memberCustomerId` ว่าง | `insertContactInTx` ผูก Party จากเบอร์/อีเมลแต่ไม่ผูกสมาชิก |
| `mergedInto` | ถูกรวมเข้าผู้ติดต่อสองแบบข้างบน ทุกทอด (≤ 20) | `mergeContacts` ไม่ย้ายแถว `CrmContactConsent` และไม่ใส่ `memberCustomerId` ให้แถวที่ถูกรวม |

ผูกกับสมาชิกคนอื่นที่ไม่อยู่ในชุด = ไม่นับ แม้ Party เดียวกัน

## อะไรถือว่า "ขอไม่รับ"

| แหล่ง | ช่องทาง | `at` |
|---|---|---|
| ธง `marketingOptOut` | ทุกช่องที่ `canConsent` วันนี้ LINE · WHATSAPP · EMAIL · SMS · PHONE · PUSH | แถวช่องทางเทียม `MARKETING` ล่าสุด |
| ธง `emailOptOut` | EMAIL | แถว EMAIL ล่าสุดที่ไม่รับ |
| แถว `CrmContactConsent` ล่าสุดของช่องทาง = ไม่รับ | ช่องนั้น | เวลาของแถว |

- แถวล่าสุดเป็น "รับ" แต่ธงยังเปิด = ยังไม่รับ (ตรงกับ `canContact`)
- `emailBouncedAt` และ `trackingOptOut` ไม่นับ
- คีย์ช่องทางมาจาก `core/channels.ts` ตัวเดียวกับ `MemberConsent.channel` — ชื่อตรงกันทุกตัว ไม่ต้องแปลง
- `at: null` = มีที่มาอย่างน้อยหนึ่งแห่งที่ธงเปิดแต่ไม่มีแถวบอกเวลา → ห้ามแปลว่า "เก่ากว่าการยินยอม"

## สิ่งที่ห้องสมาชิกต้องระวัง

1. **ฐานข้อมูลไม่บอกว่าลูกค้ากดเองหรือพนักงานบันทึกแทน** (ธงไม่มีที่มา) — ฟังก์ชันคืน "มีการขอไม่รับ" ทั้งสองแบบ
2. **ลบตาม PDPA:** `anonymizeContactInTx` เปิดธงทั้งสองให้เอง ลูกค้าไม่ได้กดขอไม่รับ → ยังนับ (ทิศปลอดภัย) แต่ติด `erased: true` · ถ้าจะไม่นับให้กรองจาก `contacts` เอง
3. **หลักฐานเก่ากว่าการยินยอมใหม่ได้:** ผู้ติดต่อที่ผูกสมาชิกแล้วมี `MemberConsent` เป็นที่เก็บเดียว แถว CRM ก่อนผูกค้างอยู่ตามเดิม · แถวที่ถูกรวมก็ไม่มีใครล้างธงได้อีก แม้คนที่เก็บไว้กลับมารับข่าวสาร → เทียบ `at` กับเวลาที่ให้ความยินยอม ถ้าจะให้การยินยอมทีหลังชนะ
4. ต้องส่งทั้งสาย: ผู้ติดต่อย้ายไปชี้ตัวที่เก็บไว้หลัง commit และเฉพาะ CRM ที่เปิดสะพาน (`repointMemberFromBridge`)
5. Party ชนิดบริษัทไม่ถูกกรองออก: ถ้าแถว `Customer` ถือ Party บริษัท ผู้ติดต่อทุกคนที่ถือ Party เดียวกันจะถูกนับ (ทิศปลอดภัย)

## ประสิทธิภาพ

- จำนวนคิวรี = Party (ทอดการรวม + 1) + ผู้ติดต่อ (ทอดการรวม + 2) + ความยินยอม 1 + ตรวจ PDPA ≤ 1 · ไม่ขึ้นกับจำนวนรหัส · ปกติ 3–5
- เพดาน 200 สมาชิก · 1,000 Party · 1,000 ผู้ติดต่อ · 20 ทอด — เกินข้อใด = `incomplete: true` (ไม่โยน เพื่อไม่ล้มการรวม)
- 🔴 `CrmContact.memberCustomerId` **ไม่มีดัชนี** → คิวรีผู้ติดต่อรอบแรกอ่านผ่านดัชนี `tenantId` ทั้งร้าน ขณะผู้เรียกถือล็อก · ร้านที่มีผู้ติดต่อหลายหมื่นควรมี `@@index([tenantId, memberCustomerId])` (ต้อง migration — นอกใบ) · `onMemberErased` และ `repointMemberFromBridge` อ่านแบบเดียวกันอยู่แล้ว · ยังไม่ได้วัดเวลาบนร้านใหญ่
- ตาราง `Party` อ่านตรง (แบบเดียวกับ `privacy.ts`) เพราะ facade party ตามสายได้ทีละตัวและขึ้นทางเดียว

## พฤติกรรมเดิม

ไม่เปลี่ยน · `crmRevocations` แค่ใช้ตัวแปลงธง → ช่องทาง (`flaggedChannels`) ตัวเดียวกับฟังก์ชันใหม่

## ผลด่าน (ฐาน QC)

typecheck ผ่าน · fitness 79/79 · `qc-crm-native-c11` 29/29 · `qc-crm-native-c2b` 65/65 · `qc-crm-native-c2a` 76/76 · `qc-crm-c1.4` 110/110
