# คำขอถึงห้องฐาน — รอบ 16: ย้ายผู้เรียกทางเก่าที่แตะแต้ม/ของรางวัล ให้บอกว่าใครทำ

สาขา `wip/native-member-r16` · บริการเปลี่ยนเสร็จแล้ว · ผู้เรียกอยู่ในไฟล์กลางที่ห้องสมาชิกห้ามแตะ จึง **ยังไม่ได้บังคับสาขา** ในจุดที่ 1–6 จนกว่าฐานจะย้าย

## 1. migration (ต้องรันก่อนโค้ดขึ้น)
`prisma/migrations/20270128090000_reward_redemption_redeemed_unit/migration.sql` — เพิ่ม `RewardRedemption.redeemedUnitId TEXT` (ว่างได้) บรรทัดเดียว
บน production `scripts/vercel-build.sh` รัน `prisma migrate deploy` (แล้ว `migrate status`) **ก่อน** build อยู่แล้ว ⇒ ไม่ต้องรันมือ · migration ล้ม = build ล้ม โค้ดใหม่ไม่ขึ้น · ฐานอื่น (QC · preview) ต้องลงเอง
โค้ดใหม่อ่าน/เขียนคอลัมน์นี้ทุกครั้งที่แลก ส่งมอบ ยกเลิก และดูรายการแลก ⇒ โค้ดขึ้นก่อน migration = หน้าเหล่านั้นและหน้าขายล้ม

## 2. ผู้เรียกที่ต้องย้าย

รูปของคนทำ (พารามิเตอร์สุดท้าย บังคับ) = `MemberActor | { system: "<เหตุผล>" }` (ชนิด `PointDoer`)

| # | ไฟล์:บรรทัด | เดิม | ใหม่ | คนทำที่ต้องส่ง |
|---|---|---|---|---|
| 1 | `src/lib/actions/systems.ts:299` `adjustPointsAction` | `adjustPoints({...})` | `adjustPointsAs({...}, actor)` | A |
| 2 | `src/lib/actions/systems.ts:321` `fulfillRedemptionAction` | `fulfillRedemption(t, sys, id)` | `fulfillRedemptionAs(t, sys, id, actor)` | A |
| 3 | `src/lib/actions/systems.ts:333` `cancelRedemptionAction` | `cancelRedemption(t, sys, id)` | `cancelRedemptionAs(t, sys, id, actor)` | A |
| 4 | `src/lib/actions/systems.ts:228` `redeemRewardAction` | `redeem({...})` | `redeemAs({...}, actor)` | A |
| 5 | `src/lib/ai/proposals.ts:1566` ข้อเสนอ `reward_redeem` | `rewardSvc.redeem({...})` | `rewardSvc.redeemAs({...}, actor)` | B |
| 6 | `src/lib/ai/proposals.ts:1599` ข้อเสนอ `point_adjust` | `pointSvc.adjustPoints({...})` | `pointSvc.adjustPointsAs({...}, actor)` | B |
| 7 | `scripts/qc-ai-wave5b.mts:59` (ตั้งต้นข้อสอบ) | `point.adjustPoints({...})` | `point.adjustPointsAs({...}, { system: "ข้อสอบ" })` | — |

- **A (หน้าเว็บ):** `toMemberActor(auth.user.id, auth.active)` จาก `@/lib/modules/member/access` — ตัวอย่าง `src/lib/modules/reward/reward-actions.ts` ฟังก์ชัน `gate()`
- **B (คนกดยืนยันข้อเสนอ):** `toMemberActor(userId ?? "", m)` จาก `m` (MembershipCtx) และ `userId` ที่ `dispatch()` รับอยู่แล้ว · `m` ในลายเซ็นยังไม่บังคับ ⇒ **ไม่มี `m` = โยน error ไม่ทำ** ห้ามแทนด้วย `{ system }` · `userId` ว่างได้ (แผนงาน) เพราะด่านสาขาดูจาก `m`
- **จุดที่ 4 และ 5 (`redeemAs`) ให้ส่ง `unitId` = สาขาที่คนนั้นเลือก/ดูแล** (รอบ 16ข)
  - จำกัดสาขาเดียว: ไม่ส่งก็ได้ ระบบใส่ให้ · **ดูแลหลายสาขา: ต้องให้เลือกก่อน** (ตัวเลือก = สาขาที่ `coversUnit(actor, u.id)`) — ไม่ส่ง = ใบไม่รู้สาขา แล้วส่งมอบ/ยกเลิกต่อจะดูสาขาสังกัดของลูกค้าแทน คนที่เพิ่งแลกให้จึงกดต่อไม่ได้
  - ส่งสาขาที่ไม่ได้ดูแล = `{ ok: false, reason: "ไม่พบสาขานี้ในสาขาที่คุณดูแล …" }` ไม่มีอะไรถูกเขียน
- อย่าใช้ `{ system: … }` กับทางที่มีคนกด — มีไว้สำหรับงานอัตโนมัติเท่านั้น

ย้ายครบแล้ว **ลบ** `adjustPoints` (`point/service.ts`) · `redeem`, `fulfillRedemption`, `cancelRedemption` (`reward/service.ts`) — ติด `@deprecated` ไว้แล้ว

## 3. พฤติกรรมที่คาดหลังย้าย
- พนักงาน/ผู้จัดการที่จำกัดสาขา กับลูกค้า/ใบแลกของสาขาอื่น → "ไม่พบ" ข้อความเดียวกับรายการที่ไม่มีจริง ไม่มีอะไรขยับ · เจ้าของและคนที่ดูทุกสาขา = เดิม
- `adjustPointsAs` กับคนจริง ตรวจเพิ่มว่าลูกค้าเป็นสมาชิกของระบบที่ผูกกับระบบแต้มนั้น (เดิมรับรหัสลูกค้าใดก็ได้ที่ส่งมากับฟอร์ม)
- `redeemAs` เป็นงานเคาน์เตอร์ ตามสวิตช์ "เห็นสมาชิกข้ามสาขา" เดิม (ปิด = แลกให้ได้เฉพาะลูกค้าสาขาตน/เคยใช้บริการ) และบันทึกสาขาที่แลกให้เอง
- จุดที่ 2 และ 3: action เดิม **ทิ้งผลลัพธ์** (`{ ok: false, reason }`) ⇒ หลังย้าย คนกดกับใบของสาขาอื่นจะไม่เห็นอะไรเกิดขึ้น ขอให้แสดง `reason` ด้วยถ้าทำได้ในไฟล์นี้

## 4. ข้อสอบ
- `scripts/qc-member-branch-scope-unit.mts` หมวด L (ไม่ใช้ฐาน) และ `scripts/qc-member-branch-scope.mts` ข้อ L.1 พิสูจน์ฟังก์ชันใหม่แล้ว — ไม่พิสูจน์ว่าผู้เรียกย้ายแล้ว
- ตัวพิสูจน์ว่าย้ายครบ: ลบสี่ฟังก์ชันเก่าแล้ว typecheck ผ่าน · `qc-ai-wave5b`, `qc-point`, `qc-reward` เขียวเท่าเดิม

- `scripts/qc-pos-p1.12.mts:262` (รายชื่อฟังก์ชันที่ผู้กระทำแทนของหน้าขายห้ามเรียก): ขอเพิ่ม `"adjustPointsAs"` ข้าง `"adjustPoints"` — ชื่อใหม่ของงานเดียวกัน ไม่เพิ่ม = ตัวตรวจมองไม่เห็นเมื่อลบชื่อเก่าแล้ว

## 5. หน้าเว็บที่ควรแก้ตาม (อยู่ใน `src/app` — ห้องสมาชิกห้ามแตะ)
- `src/app/app/sys/[id]/member/rewards/fulfil/page.tsx`: ตัวเลือกสาขามีทุกสาขาของร้านและเลือกสาขาแรกไว้ ⇒ คนที่จำกัดสาขา (ที่ไม่ใช่สาขาแรก) กดส่งมอบทันทีจะได้ "ไม่พบสาขานี้ในสาขาที่คุณดูแล" ต้องเปลี่ยนสาขาก่อน · ทางแก้: กรองด้วย `actionUnits` หรือ `coversUnit(actor, u.id)`
- ตัวเลือกลูกค้าในหน้าปรับแต้ม · สมัครแพ็กเกจ · ออก voucher ยังมีลูกค้าที่คนจำกัดสาขาทำให้ไม่ได้ (กดแล้ว "ไม่พบ") — ถ้าแก้ กรองด้วย `coversUnit(actor, customer.homeUnitId)`
- `subscribeAction`/`cancelSubscriptionAction` เป็นฟอร์มที่โยน error ⇒ ทำไม่ได้ = หน้าข้อผิดพลาด (เหมือนกรณี "มีแพ็กเกจอยู่แล้ว" เดิม)

## 6. จดไว้ — ไม่ได้ทำในสาขานี้
- **แคมเปญตั้งเวลาออก voucher** (`marketing/campaigns.ts`): ผู้รับยังไม่ถูกจำกัดตามสาขาของคนตั้ง — อยู่ก้อนแคมเปญ (`wip/native-member-r15c`)
- **ปัดคู่ซ้ำทิ้ง** (`dismissDuplicate`) ไม่ตรวจสาขา · **ส่งออกข้อมูลส่วนบุคคล** (`privacy.requestExport`) ไม่ตรวจสาขา · **`members.resolve`** ผูกช่องทางให้ลูกค้าที่แค่เคยแวะได้ (ปิดในแอป · M5A-COMMANDS ข้อ 8.5)
