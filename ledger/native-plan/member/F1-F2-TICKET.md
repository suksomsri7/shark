# ใบงาน F1 + F2 — ล้าง Party ให้ครบตอนลบสมาชิก · งานลบตามอายุไม่ข้ามบัญชีที่ปิด (2 ม.ค. 2570)

สาขาใหม่ `wip/native-member-f1` ตั้งจาก `wip/native-member-erase-followup` หัว `8ca905f6b` (ซึ่งต่อจาก erase-race `f11b0f20a` · ทั้งคู่ยังไม่อยู่ใน main — ส่งฐานเป็นก้อนที่สามต่อท้าย)
worktree: **ใช้ `/root/projects/shark-native-member-efu` เดิม** (`git switch -c wip/native-member-f1` — ห้ามสร้าง worktree ใหม่ เพราะห้ามเพิ่มชื่อทรีบน studio) · สาขา `wip/native-member-erase-followup` ต้องคงอยู่ที่ `8ca905f6b` ห้าม commit ลงสาขานั้น

ที่มา: ผู้ตรวจของฐาน/CRM/ห้องสมาชิกยืนยันซ้ำหลายรอบ (อ่านโค้ด) · Head เคาะแทนรอบ 8 ให้เป็นใบต่ออันดับแรก · มติเจ้าของ 2 ม.ค.: รหัสที่ลบข้อมูลแล้วเปิดกลับ/แก้ไม่ได้

## F1 — `eraseMember` ล้าง Party ไม่ครบ
- ตอนนี้ (`src/lib/modules/member/privacy.ts` ~:1492–1495): Party ที่ไม่มีผู้ถืออื่น (`goneParties`) ถูกตั้งแค่ `name` `phone` `email` — **ค้าง `phoneNorm` (เบอร์จริงรูปแบบค้นหา) `taxId` `address`**
- ฝั่ง CRM ล้างครบ 6 ช่องอยู่แล้ว (`src/lib/modules/crm/privacy.ts` ~:1118: `name, phone: null, phoneNorm: null, email: null, taxId: null, address: null`) — ให้ฝั่งสมาชิกล้างชุดเดียวกัน
- ผลของช่องที่ค้าง: เบอร์ของคนที่ขอลบยังอยู่ในฐาน และการจับคู่ด้วยเบอร์ (`findOrCreate` / ตัวจับคู่ Party) อาจพาคนใหม่ที่ใช้เบอร์เดียวกันมาผูก Party "ลูกค้าที่ถูกลบ" · แถวประวัติ `PDPA_ERASED` จด `partyId` ที่เคยถือ (รอบ 3 ของ followup) จึงเป็นทางเชื่อมกลับหาเบอร์จริงจนกว่าจะล้าง
- ต้องทำ
  1. ข้อสอบแดงก่อน (ชุดใหม่ `scripts/qc-member-erase-party.mts` หรือเพิ่มใน `qc-member-erase-followup.mts` — เลือกที่เหมาะ): สมาชิกที่ Party มี `phoneNorm` + `taxId` + `address` จริง ไม่มีผู้ถืออื่น → ลบ → ทั้ง 6 ช่องของ Party ว่าง/ป้ายลบ · กรณีมีผู้ถืออื่น (เช่น `AccountContact`) → Party **คงครบทุกช่อง** (ห้ามล้าง) · กรณีรหัสเก่าในสายรวมที่ถือ Party คนละตัว → ล้างตามกติกาเดียวกัน
  2. หลังลบ: สมัครสมาชิกใหม่/`findOrCreate` ด้วยเบอร์เดิม → **ต้องไม่ได้ Party ตัวที่ถูกล้าง** (ได้ Party ใหม่) — ถ้าโค้ดจับคู่ Party อยู่นอกเขต (`src/lib/modules/party/**`) ให้ทดสอบพฤติกรรมเท่านั้น ห้ามแก้ · ถ้าพบว่ายังจับคู่กลับได้แม้ล้าง `phoneNorm` แล้ว ให้หยุดและรายงาน
  3. แก้ `eraseMember` ให้ล้าง 6 ช่อง · ตรวจข้อจำกัด unique ของ `Party.phoneNorm`/`taxId` ใน `prisma/schema` (อ่านอย่างเดียว) ว่า null หลายแถวไม่ชน
  4. กลับด้านข้อสอบ `scripts/qc-member-erase-race.mts` ข้อ **2.4** ("[บั๊กที่รู้แล้ว] … phoneNorm ยังค้าง") ให้คาดว่า `phoneNorm` ว่าง และเอาป้าย "บั๊กที่รู้แล้ว" ออก
  5. ไล่ว่ามีจุดอื่นในเขตสมาชิกที่ตั้ง Party เป็นป้ายลบแบบไม่ครบอีกไหม (grep `ERASED_NAME` / `party.update`) — แก้ให้ใช้ชุดเดียวกัน (ทำเป็นค่าคงที่/ตัวช่วยตัวเดียวในเขตสมาชิก)

## F2 — งานลบอัตโนมัติตามอายุข้ามบัญชีที่ "ปิดเฉย ๆ"
- ตอนนี้ (`member/privacy.ts` `sweepAutoErase` ~:1709): คัดเฉพาะ `status notIn ["CLOSED","MERGED"]` ⇒ สมาชิกที่ปิดบัญชีแต่**ยังไม่ถูกลบข้อมูล** (CLOSED ชื่อจริงยังอยู่) ไม่ถูกขอลบตามอายุตลอดไป ทั้งที่ร้านตั้ง `autoEraseYears`
- ต้องทำ
  1. ข้อสอบแดงก่อน: สมาชิก CLOSED ชื่อจริง `lastActivityAt` เก่ากว่าเกณฑ์ → `sweepAutoErase` สร้างคำขอลบ · สมาชิกที่ลบข้อมูลแล้ว (CLOSED + ชื่อป้ายลบ) → **ไม่**สร้างคำขอ · MERGED → ไม่สร้างคำขอ (ถูกล้างตามสายของคนที่เก็บไว้) · คนที่มีคำขอ PENDING/APPROVED/DONE อยู่แล้ว → ไม่ซ้ำ (ของเดิม ต้องไม่ถอย)
  2. แก้ตัวคัดให้รวม CLOSED ที่ยังไม่ถูกลบ (ใช้นิยาม "ลบแล้ว" ตัวเดียวกับ `isErased`) · ตรวจว่า `requestErase` รับสมาชิก CLOSED ได้จริง (ถ้าไม่ได้ ให้รายงานก่อนแก้ — อย่าเปิดทางให้ปุ่มคนกดได้กว้างขึ้นโดยไม่ตั้งใจ)
  3. ห้ามเปลี่ยนค่าเริ่มต้นของ `autoEraseYears` (0 = ปิด) และห้ามเปลี่ยนสายอนุมัติ

## เขตและข้อห้าม
- แก้ได้เฉพาะ: `src/lib/modules/{member,giftcard,point,stamp,reward,voucher,coupon,marketing}/**` · `src/lib/member-api-ports.ts` · `src/lib/member-bridges.ts` · `scripts/qc-member-*.mts` · `docs/api/MEMBER-API.md` — ห้ามแตะ `src/lib/modules/{party,crm,chat,pos,account}/**` · `src/lib/{api,mcp,ai,core,platform,actions}/**` · `prisma/**` · หน้าเว็บ · `scripts/qc-member-m1.7.mts` (พบของนอกเขตให้จด ไม่แก้)
- ห้ามเพิ่มล็อกใหม่หรือเปลี่ยนลำดับล็อกใน `eraseMember` (ผู้ตรวจ 3 รอบเพิ่งรับลำดับนี้) — การล้างช่องเพิ่มอยู่ในคำสั่ง update เดิม
- **ห้ามรัน tsx / tsc / pnpm / node ตรงในเครื่องนี้** — ผ่าน studio ทีละงาน:
  ```
  cd /root/projects/shark-native-member-efu
  cp /root/projects/shark-native-batch1230/scripts/member-expected.json scripts/member-expected.json
  bash /root/projects/shark-native-kfix/scripts/studio-run.sh --no-fallback --shared --wait 1200 --db-wait 600 qc <ชุด> > /root/native-runs/f1/<ชื่อ>.log 2>&1
  git checkout scripts/member-expected.json     # ห้าม commit ไฟล์นี้
  bash /root/projects/shark-native-kfix/scripts/studio-run.sh --no-fallback --wait 900 typecheck > /root/native-runs/f1/typecheck.log 2>&1
  ```
  ก่อนยิงทุกครั้งเช็ก `ssh -o BatchMode=yes studio 'systemctl list-units --no-legend --plain "native-shark-native-member-*"'` ว่าง · exit 75 = รอ 60 วิแล้วลองใหม่ · ไม่ใช้ `--vps` (ชุดชนิดข้อมูลบน VPS เก่า) · อย่า pipe ผ่าน tail · อย่าครอบ timeout สั้น
- commit: `bash scripts/iso.sh git commit …` · `git add` ระบุไฟล์ · ห้าม `--no-verify` / `git stash` / merge / rebase · ห้ามใส่ชื่อรุ่นโมเดลหรือ Co-Authored-By · ห้าม `rm` ด้วยตัวแปรหรือใน `bash -c` · ห้าม `pkill` · ห้ามหยุด unit แบบ wildcard · ห้ามอ่าน/พิมพ์เนื้อไฟล์ `.env*` · ห้าม `prisma generate` · ห้ามแตะ `node_modules` · ห้ามเรียกตัวแทนย่อย · push เฉพาะ `wip/native-member-f1`

## ด่านก่อนส่งคืนผู้คุม
หลักฐานแดงของข้อสอบใหม่บน `8ca905f6b` (log) → typecheck ผ่าน → ชุดใหม่เขียว 2 รอบติด · `qc-member-erase-race` (2.4 กลับด้านแล้วเขียว) · `qc-member-erase-followup` · `qc-member-m1.7` (S7.2 ข้อภาพแดงเป็นปกติ · S6.2b ต้องยังเขียว — ถ้าข้อสอบนั้นควรตรวจ `phoneNorm` ด้วย ให้เสนอ ไม่แก้ไฟล์นั้น) · `qc-member-alive` · `qc-member-consent-race` · ชุดที่ครอบ `sweepAutoErase` เดิม (หาด้วย grep บอกชื่อชุด)
รายงานกลับ: หัว commit · ไฟล์ที่แก้ · ผลแต่ละชุด (ตัวเลข + พาธ log) · หลักฐานแดงก่อนแก้รายข้อ · ข้อที่ไม่ได้ทำ/ไม่ได้รัน · สิ่งที่พบนอกใบ · แยกว่าอะไรยืนยันจากการรัน อะไรอนุมาน
