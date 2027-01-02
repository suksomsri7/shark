# ใบงาน erase-followup รอบ 2 — แก้ตามผู้ตรวจอิสระรอบ 1 (2 ม.ค. 2570)

สาขา `wip/native-member-erase-followup` · worktree `/root/projects/shark-native-member-efu` · เริ่มจากหัว `85bad7398` (รวม main `33b8eb426` แล้ว)
ใบแม่: `ERASE-FOLLOWUP-TICKET.md` · รายงานผู้ตรวจ (อ่านทั้งฉบับก่อนลงมือ): `/root/native-runs/efu-review/REVIEW-round1.md` — คำตัดสิน "ผ่านมีเงื่อนไข"

มติเจ้าของที่ใช้ (พิมพ์ในห้องสมาชิก 2 ม.ค.): รหัสที่ลบข้อมูลแล้วเปิดกลับ/แก้ไม่ได้ · รหัสที่เคยถูกรวมแต่เปิดกลับ ไม่ล้างตาม + จดบันทึก · บิลผูกรหัสเก่าที่ถูกลบหลังรวม แต้มลงปลายสาย (คงไว้)

## ต้องทำ (ข้อสอบแดงบนหัว `85bad7398` ก่อน แล้วค่อยแก้ให้เขียว)
1. **M1** `src/lib/member-bridges.ts` `onChatMessageReceived`: ใส่ด่าน "ลบข้อมูลแล้ว" แบบเดียวกับ `onChatContactLinked` — ข้อความเข้าหลังลบต้องไม่เขียน `MemberActivity` ลงรหัสที่ลบ · ข้อสอบ: ห้องยังผูกรหัสที่ลบ → ข้อความเข้า → ไม่มีแถวใหม่/ไม่มี preview
   - **ไม่ทำรอบนี้:** ถอด `ChatContact.customerId/partyId` ตอนลบ (เปลี่ยนตัวนับผู้ถือ Party + แผงแชท · แตะตารางของโมดูลแชท) — ผู้คุมเปิดเป็นคำขอถึงฐาน
2. **M3** `member/privacy.ts` `eraseMember` (~:1437): ก่อนลบ `FileAsset` ของ `avatarFileId` ให้ตัดไฟล์ที่ยังมี `Customer` นอกชุดที่กำลังลบอ้างอยู่ (กรอง tenantId) · ข้อสอบ: X มีรูป → รวมเข้า K → ลบที่ X → รูปของ K ยังอยู่ (แถว FileAsset + `avatarFileId` ของ K) และทิศกลับ: ลบ K ที่มีรหัสเปิดกลับใช้ไฟล์ร่วม → ไฟล์ของรหัสที่ไม่ถูกล้างยังอยู่
3. **M4** ข้อสอบ 2.18 (`scripts/qc-member-erase-followup.mts`): ให้ `w3 === true` อยู่ในเงื่อนไขผ่าน + ยืนยันว่าธุรกรรมลบวิ่งรอบเดียว (ไม่ถูกฐานยกเลิกแล้วทำใหม่) + เพิ่มอย่างน้อย 1 ข้อที่ void/refund ผ่านสะพานจริง (`onPosSaleVoided` / `onPosSaleRefunded`) ชนกับการลบ แล้วยอดสะสมปลายสายถูกหักครบ · **ต้องแสดงหลักฐานว่าข้อสอบแดงเมื่อสลับลำดับล็อกใน `eraseMember` กลับเป็น "รหัสเก่า → คนที่เก็บไว้"** (แก้ชั่วคราวในทรี รัน แล้วคืน — ห้าม commit ฉบับสลับ)
4. **M5 (เฉพาะทางเขียนข้อความ)**
   - `member/reviews.ts`: ตอนลบให้ปิดโทเคนรีวิวที่ค้าง (`requestTokenHash`/สถานะ) ของทุกรหัสที่ถูกล้าง + `submitReview` ปฏิเสธรหัสที่ลบแล้ว
   - `member-bridges.ts` `onKanbanCardCompleted` และ `onCrmDealWon`: ไม่เขียนชื่อการ์ด/ชื่อดีลลงรหัสที่ลบแล้ว และ `onCrmDealWon` ไม่ผูก `CrmContact.memberCustomerId` กลับเข้ารหัสที่ลบ
   - 🔴 **ห้ามใส่ด่านเหมารวมใน `memberCtxOf`** — แถวแต้ม/บัตรกำนัล/บิลใช้ตัวเดียวกัน (มติเจ้าของ: แต้มลงปลายสายคงไว้)
   - ข้อสอบครบ 3 ทาง
5. **L1** `member/profile.ts` `mergeOnce`: เมื่อรหัสต้นทางเป็นรหัสที่ลบข้อมูลแล้ว ให้ถอด `partyId` ของมันตอนรวม (กัน Party ค้างเพราะ `party/holders.ts` นับ MERGED) + ข้อสอบ
6. **L4** ล้าง `sourceDetail` ใน `eraseMember` (ทั้งคนที่เก็บไว้และรหัสเก่าที่ล้าง) + ข้อสอบ
7. **L8** ข้อสอบ 2.9: เลิก `.catch(() => false)` ให้ผ่านเฉพาะ error ที่คาด
8. **L7** เอกสาร: หัว `member/consent-lock.ts` เขียนลำดับแถว Customer หลายแถว "คนที่เก็บไว้ → รหัสเก่า" · `docs/api/MEMBER-API.md` สร้างใหม่ด้วย `scripts/gen-member-api-docs.mts` (ห้ามรันด้วย `--help`) ให้บอก 409 ของการผูกช่องทางกับคนที่ลบแล้ว

9. **ข้อสอบ `scripts/qc-member-m1.7.mts` ข้อ S6.2 / S6.3 (แดงไม่นิ่ง — ผู้คุมรันเอง 2 ม.ค.)**
   - หลักฐาน (`/root/native-runs/mm0102-run/`): efu `85bad7398` แดง 2/2 รอบ · erace `c60b7d81d` (ไม่มี followup) แดง 1/2 (รอบแดงมี S6.3 "คำขอยัง PENDING" ด้วย) · เส้นฐาน main `33b8eb426` ดู `main33b-*.log` (ผู้คุมกำลังรัน)
   - อาการ 3 แบบ: (ก) ลูกค้าถูกลบแล้วแต่ Party ยังมีชื่อ/เบอร์ ขณะที่ `partyShared` ของข้อสอบ (นับแค่ accountContact/crmContact/chatContact) คาดว่าต้องถูกล้าง (ข) Party ถูกล้างแล้วแต่ข้อสอบคาดว่าไม่ล้าง (`/root/.claude-b/efu-logs/m-r4b.log`) (ค) อ่านลูกค้าได้ ACTIVE ชื่อเดิม ทั้งที่คำขอ DONE + ค่าฟิลด์ 0 + มีเหตุการณ์ erased
   - สมมติฐานของผู้คุม (**ต้องพิสูจน์ ห้ามถือเป็นข้อสรุป**): ตัวนับผู้ถือ Party ใหม่ของฐาน (`src/lib/modules/party/holders.ts` · main ≥ `86db5ab8a`) นับผู้ถือ ~28 ชนิด (เช่น `PosSale.customerPartyId`) แต่สูตร `partyShared` ของข้อสอบรู้จักแค่ 3 ชนิด · และมีโปรเซสของห้องอื่นระบายคิว outbox บนฐาน QC ร่วม ทำให้ข้อสอบอ่านค่าก่อนธุรกรรมลบ commit
   - ให้ทำ: (1) เพิ่มการพิมพ์วินิจฉัยใน act ของ S6.2: จำนวนผู้ถือแยกชนิด (วน `PARTY_HOLDERS` โดย exclude รหัส X) · ความยินยอม · ตัวตนช่องทาง · email/birthDate/tags แล้วรัน ≥3 รอบ เก็บ log (2) ถ้าสมมติฐานจริง: แก้ข้อสอบให้รอจนคำขอเป็น DONE/REJECTED (วนอ่านมีเพดานเวลา) ก่อนอ่านลูกค้า และคาด Party "ไม่ถูกล้าง" เมื่อมีผู้ถือชนิดใดก็ตามนอกจากรหัสที่ลบ — **แต่ต้องมีข้อยืนยันแยกอย่างน้อย 1 ข้อที่ Party ไม่มีผู้ถืออื่นแล้วถูกล้างจริง** (ห้ามทำให้ข้อสอบผ่านได้ทุกกรณี) (3) ถ้าสมมติฐานไม่จริง หรือพบว่าโค้ดลบผิด: หยุด รายงานผู้คุมพร้อม log ห้ามแก้ข้อสอบให้เขียว

## ไม่ทำรอบนี้ (ผู้คุมจดเป็นใบต่อ)
M2 (`chat/service.ts linkCustomer` — นอกเขต คำขอถึงฐาน) · L2 (คืน `reopenedNotErased` ให้ผู้เรียก) · L3 (ของเก่าบน production ไม่หายเอง) · L5 (เพดาน 500 / เวลา) · L6 (ไขว้กับการตั้งเกณฑ์ระดับ) · ทางแข่งจังหวะแคบ `notifications.ts` `referrals.ts`

## เขตและข้อห้าม
- แก้ได้เฉพาะ: `src/lib/modules/{member,giftcard,point,stamp,reward,voucher,coupon,marketing}/**` · `src/lib/member-api-ports.ts` · `src/lib/member-bridges.ts` · `scripts/qc-member-*.mts` · `docs/api/MEMBER-API.md` — ห้ามแตะ `src/lib/{api,mcp,ai,core,platform,actions,party}/**` · `prisma/**` · `chat/**` · `crm/**` · `pos/**` · หน้าเว็บ
- **ห้ามรัน tsx / tsc / pnpm / node ตรงในเครื่องนี้** (เครื่องเคยล่ม) — ทุกอย่างผ่าน studio ทีละงาน ห้ามซ้อน:
  ```
  cd /root/projects/shark-native-member-efu
  cp /root/projects/shark-native-batch1230/scripts/member-expected.json scripts/member-expected.json
  bash /root/projects/shark-native-kfix/scripts/studio-run.sh --no-fallback --shared --wait 1200 --db-wait 600 qc <ชุด>
  git checkout scripts/member-expected.json     # ห้าม commit ไฟล์นี้
  bash /root/projects/shark-native-kfix/scripts/studio-run.sh --no-fallback --wait 900 typecheck
  ```
  exit 75 = ไม่ได้ช่อง ลองใหม่หลัง 60 วิ · อย่า pipe ผ่าน tail · อย่าครอบ timeout สั้น (รอบหนึ่ง > 10 นาทีได้) · เก็บ log ลง `/root/native-runs/efu-r2/`
- commit: `bash scripts/iso.sh git commit …` (hook fitness หนัก) · `git add` ระบุไฟล์ · ห้าม `--no-verify` · ห้าม `git stash` · ห้ามใส่ชื่อรุ่นโมเดล/Co-Authored-By · ห้าม `rm` ด้วยตัวแปรหรือใน `bash -c` · ห้าม `pkill` · ห้ามหยุด unit แบบ wildcard · ห้ามอ่าน/พิมพ์เนื้อไฟล์ `.env*` · ห้าม `prisma generate` · ห้ามแตะ `node_modules`
- ห้าม merge/rebase · ห้าม push สาขาอื่น · push เฉพาะ `wip/native-member-erase-followup`

## ด่านก่อนส่งคืนผู้คุม
typecheck ผ่าน · `qc-member-erase-followup` เขียว 2 รอบติด (บอกจำนวนข้อ) + หลักฐานแดงของข้อใหม่บน `85bad7398` · `qc-member-erase-race` · `qc-member-alive` · `qc-member-consent-race` · `qc-member-m1.7` (ข้อ S6.2 — ถ้าแดง เก็บ log ห้ามสรุปเอง)
รายงานกลับ: หัว commit · ไฟล์ที่แก้ · ผลแต่ละชุด (ตัวเลข + พาธ log) · ข้อที่ไม่ได้ทำ/ไม่ได้รัน พูดตรง ๆ · สิ่งที่พบนอกใบ (จด ไม่แก้)
