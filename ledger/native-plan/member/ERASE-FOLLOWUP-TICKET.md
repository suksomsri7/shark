# ใบต่อ: ช่องที่เหลือหลังการลบข้อมูลสมาชิก (PDPA) — ต่อจาก ERASE-RACE

สถานะ: เปิด 2 ม.ค. 2570 · สาขา `wip/native-member-erase-followup` ตั้งจาก `origin/wip/native-member-erase-race` (`639065324`) · worktree `/root/projects/shark-native-member-efu`
ที่มา: ผู้ตรวจอิสระของใบ ERASE-RACE (อ่านโค้ด · ยังไม่มีใครทำซ้ำ) — ทุกข้อ**ยืนยันด้วยข้อสอบแดงก่อนแก้** ข้อไหนไม่จริงให้รายงาน ไม่ต้องแก้

## ข้อที่ทำ

1. **ผูกบัญชีแชทกับรหัสที่ลบข้อมูลแล้ว** — `member/chat-bridge.ts linkManual` (~:108 กันแค่ MERGED ⇒ ผูก LINE/ชื่อแชทกับรหัสที่ลบแล้วได้ตรง ๆ ไม่ต้องแข่งจังหวะ) และ `member/profile.ts linkIdentity` (ช่องแข่งจังหวะกับ erase) ⇒ รหัสที่ลบข้อมูลแล้ว = ปฏิเสธ (409 ข้อความไทย) · รหัสที่ถูกรวม = ตามกติกาเดิมของไฟล์ (อย่าเปลี่ยน) · ใช้ `isErased`/`lockCustomer` ของ `member/consent-lock.ts` · **ระวังลำดับล็อกกับ ChatContact** (ดูว่าทางแชทล็อกอะไรก่อน — ห้ามสร้างวงไขว้กับ erase/รวม/บิล) · ทางอัตโนมัติ (เช่น `onChatContactLinked` ใน `src/lib/member-bridges.ts`) ต้องไม่ผูกกลับเช่นกัน — สำรวจแล้วแก้เฉพาะในโซนสมาชิก
2. **ลบคนที่เก็บไว้ แต่รหัสเก่าที่ถูกรวมเข้ามายังมีชื่อ (และอาจเบอร์/อีเมล)** — `member/privacy.ts eraseMember` แตะแถวเดียว ⇒ ให้ล้างข้อมูลส่วนบุคคลของทุกรหัสที่ `mergedIntoId` ชี้มาหาคนนี้ (ทุกทอด · กันวน · เพดาน) ในธุรกรรมเดียวกันใต้คิว · สิ่งที่ล้างต่อรหัสเก่า = ชุดเดียวกับที่ erase ล้างบนแถวหลัก (ชื่อเป็น `ERASED_NAME` · เบอร์ · อีเมล · ค่าฟิลด์ · ที่อยู่ · รูป ฯลฯ — ไล่ให้ครบจากโค้ด erase เดิม) · **คงสถานะ MERGED และ `mergedIntoId` ไว้** (สายรวมยังต้องเดินได้สำหรับบิลเก่า/การถอนความยินยอม — ดู `member/alive.ts` บนสาขา `wip/native-member-alive` และ `holdConsentChain`) · ตัดสินให้ชัดว่า `isErased` ควรรู้จักรหัสเก่าที่ถูกล้างแล้วอย่างไร (ตอนนี้นิยาม = ชื่อ ERASED_NAME + CLOSED) และผลต่อ `countPartyHolders` (ฐานกำลังแก้ใน `wip/base-party-holders`: นับ MERGED เป็นผู้ถือ — ถ้ารหัสเก่าถูกล้างแล้วแต่ยังถูกนับ Party จะไม่ถูกล้าง ⇒ **รายงานข้อนี้ อย่าแก้ `party/`**)
   - ทิศกลับกัน (ลบรหัสเก่าที่ถูกรวมแล้ว): ต้องไม่ลบข้อมูลของคนที่เก็บไว้ — ยืนยันพฤติกรรมปัจจุบันด้วยข้อสอบ
3. **`member/service.ts findOrCreate`** เติม Party ให้สมาชิกเก่าที่ไม่มี partyId — ถ้ารหัสนั้นถูกลบไประหว่างทาง จะผูก Party ที่มีชื่อ/เบอร์เข้ารหัสที่ลบแล้ว · ทางร้อน (ทุกการขาย?) ⇒ แก้ด้วยเงื่อนไขใน UPDATE (เช่น `where` ไม่ใช่รหัสที่ลบแล้ว) **ไม่เพิ่มล็อก**
4. **แท็กกลับบนรหัสที่ลบแล้ว** — `member/list.ts bulkSetTags` (~:586) · `member/journeys.ts` ADD_TAG/REMOVE_TAG (~:934) ⇒ เงื่อนไขใน UPDATE ก็พอ ไม่เพิ่มล็อก

## ไม่ทำในใบนี้

- ล้าง `Party.phoneNorm/taxId/address` (F1) และงานลบอัตโนมัติตามอายุ (F2) — รอ `wip/base-party-holders` ขึ้น main
- `referrals.ts refereeContact` (จดไว้) · แถวที่เปื้อนไปแล้วบน production (ต้องขอเจ้าของนับ READ ONLY)
- ไม่แตะ `party/**` `crm/**` `pos/**` `src/lib/{api,mcp,ai,core,platform,actions}/**` schema migration `package.json` `scripts/fitness.mts` หน้าเว็บ

## ข้อสอบ

`scripts/qc-member-erase-followup.mts` (QC) — แดงบนฐาน `639065324` เขียวหลังแก้ · จังหวะแข่งใช้การถือล็อกเองแบบ `qc-member-erase-race.mts` · ครอบทุกข้อข้างบน + ตัวเทียบ (สมาชิกปกติผูกแชทได้ · erase คนที่ไม่มีรหัสเก่า = เหมือนเดิม)

## เสร็จเมื่อ

ข้อสอบแดง→เขียว · typecheck · erase-race 37/37 · consent-race 120/120 · branch-scope 118/118 · ชุดแชทของสมาชิกที่มีอยู่ (หาชื่อชุดที่ครอบ `linkManual`/`linkIdentity` แล้วรัน) · ผู้คุมรันเอง · ผู้ตรวจอิสระ "ผ่าน" · ส่งฐานต่อท้าย erase-race
