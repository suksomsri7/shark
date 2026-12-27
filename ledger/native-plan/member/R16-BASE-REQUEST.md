# คำขอถึงห้องฐาน — รอบ 16: ย้ายผู้เรียกทางเก่าที่แตะแต้ม/ของรางวัล ให้บอกว่าใครทำ

สาขา `wip/native-member-r16` · บริการเปลี่ยนเสร็จแล้ว · ผู้เรียกอยู่ในไฟล์กลางที่ห้องสมาชิกห้ามแตะ จึง **ยังไม่ได้บังคับสาขา** ในจุดที่ 1–6 (ข้อ 2) และทางผูกลูกค้าของแชท (ข้อ 7) จนกว่าฐานจะย้าย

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
- **ปัดคู่ซ้ำทิ้ง** (`dismissDuplicate`) ไม่ตรวจสาขา · **ส่งออกข้อมูลส่วนบุคคล** (`privacy.requestExport`) ไม่ตรวจสาขา · **`setCustomerPartyId`** (`member/service.ts`) และ **`consents.set`** ไม่ตรวจสังกัด
- **`members.resolve` — แก้แล้ว (รอบ 16ค):** คนจำกัดสาขาผูกได้เฉพาะลูกค้าที่สังกัดสาขาตน · ลูกค้าที่แค่เคยแวะ = ตอบ `customerId` แต่ไม่ผูก (ไม่มี `identityId`) · ห้องแชท (`contactId`) ที่เป็นของลูกค้าสาขาอื่นอยู่ = ไม่ย้าย · ยังปิดในแอปเหมือนเดิม เพราะข้อ 8.5 (ข) ของ M5A-COMMANDS (ถามไล่ id ได้ ต้องจำกัดอัตรา) ยังไม่ทำ
  - `summary` ของคำสั่งยังเขียนว่า "link the account to them" — ไม่ได้แก้เพราะคู่มือสกิลที่สร้างจากทะเบียนอยู่นอกเขต ถ้าแก้ให้เติม "(a person limited to branches links only members of those branches)" แล้วสร้างเอกสารใหม่
- **คนจำกัดสาขาที่ถือ `member.api.manage`** ออกคีย์ที่เห็นทั้งร้านได้ (คีย์ไม่มีสาขา) — บอกเจ้าของร้านไว้ใน R16-WEB-CHANGES แล้ว · จะปิดต้องให้คีย์มีขอบเขตสาขา หรือห้ามคนจำกัดสาขาออกคีย์
- **สมาชิกที่แปลงจาก CRM** (`crm/contacts.ts:2102` `createMember`) ไม่มีสังกัดเสมอ (ไม่ได้ส่ง `homeUnitId`) — คนจำกัดสาขาที่แปลงเองทำงานมูลค่าต่อไม่ได้ · ถ้าจะแก้: ส่ง `homeUnitId` = `soleUnit(actor)` (`member/access.ts`) แบบเดียวกับสมัครจากแชท
- **ฟอร์มสมัครหน้าเว็บ** (`src/components/member/…`: `useState(units[0]?.id)`) เลือกสาขาแรกของร้านเสมอ
- `subscribe` / `cancelSubscription` (ไม่ตรวจสาขา) **ไม่ได้อยู่ใน facade** `member/index.ts` อยู่แล้ว · ยัง export จาก `member/subscription.ts` เพราะ `scripts/qc-subscription.mts` · `scripts/qc-subscription-money.mts` · `scripts/qc-pos-p5.1.mts` เรียกตรง — ไม่มีผู้เรียกใน `src/` นอกจากคู่ `*As` · ย้ายสามชุดนี้ไป `subscribeAs(ctx, <เจ้าของ>, …)` แล้วเลิก export ได้

## 7. ระบบแชท: ทางผูกลูกค้าที่ยังไม่ตรวจสาขา (ขอแก้)
`linkCustomer` (`src/lib/modules/chat/service.ts:2431`) ไม่ตรวจว่าลูกค้าสังกัดสาขาของคนกด

🔴 **ขอให้ทำข้อ 7 นี้ก่อนข้ออื่น** — ผลที่ลูกค้าโดนจริงวันนี้คือ **ข้อความแจ้งเตือนไปผิดไลน์**: `linkCustomer` เขียน `ChatContact.partyId` = Party ของลูกค้า แล้วตัวส่งข้อความบริการ (`platform/notify-customer.ts` · `chat/line-flex.ts pushLineMessagesToContact`) เลือกผู้ติดต่อไลน์ที่เห็นล่าสุดของ Party นั้น ⇒ พนักงานผูกห้องไลน์ของตัวเองกับลูกค้าสาขาอื่นด้วยเบอร์ = ข้อความคิว/นัด/บิลหอ/ใบเสร็จของลูกค้าเข้าไลน์พนักงาน จนกว่าจะกดถอด (โพรบผู้ตรวจรอบสี่ `probe7`: `partyId` ของห้อง = ของลูกค้า)

**ปิดในเขตสมาชิกแล้ว (รอบ 16ง–16จ):** ลำดับ "ผูกด้วยเบอร์ลูกค้าสาขาอื่น → ถอด → ส่งข้อความ → `maybeAutoLinkMember` จับคู่จากเบอร์ที่ค้าง → ล็อกอินไลน์เป็นเขา"
- `member/chat-bridge.ts linkContact` ที่ไม่มีคนกด: **ผู้ติดต่อไลน์ = ไม่ใช้เบอร์จับคู่เลย** (ไลน์ไม่เคยส่งเบอร์มา: ผู้เขียน `ChatContact.phone` มีสองทาง คือ `applyContactIdentity` ซึ่งเข้าจาก `/api/v1/chat/*` แบบคีย์ร้านที่ผูกกับแชทหน้าเว็บเสมอ และ `linkCustomer` ที่พนักงานพิมพ์) · ช่องทางอื่น = ไม่ใช้เบอร์เมื่อห้องมีเหตุการณ์ `CUSTOMER_LINKED` · อีเมลและ id ช่องทางที่เคยผูกยังใช้
- กรณีที่ข้อหลังจับไม่ได้: ผู้ติดต่อ **ยังไม่มีห้อง** `linkCustomer` จึงไม่บันทึกเหตุการณ์ (`if (conv)`) — เกิดจริงจาก **postback ของไลน์** (ลูกค้ากดปุ่มเมนู/การ์ด) ซึ่ง `src/app/api/chat/webhook/[connectionId]/route.ts` `contactOn` สร้างผู้ติดต่อโดยไม่สร้างห้อง
- พิสูจน์บนฐานปลอมด้วยเส้นรับข้อความไลน์และ `chat/service.ts` ตัวจริง (Z6.1–Z6.5) · ชุดฐานจริงข้อ Y.chat.3–4
- ช่องที่เหลือของวิธีนี้: แชทหน้าเว็บที่เคยผูกมือจะไม่ถูกจับคู่จากเบอร์อีก แม้ภายหลังช่องทางส่งเบอร์จริงมา — ข้อ (4) ข้างล่างปิดได้

**ยังเปิดอยู่:** ผูก "ห้อง" กับลูกค้าสาขาอื่นได้ (ไม่ได้สิทธิ์ล็อกอิน แต่ห้อง/ประวัติแชทขึ้นเป็นของเขา) · ผู้เรียก 3 จุด
| ผู้เรียก | ส่งอะไร |
|---|---|
| `chat/actions.ts:442` `linkCustomerAction` | เบอร์ → เขียนลง `ChatContact.phone` |
| `src/lib/ai/proposals-batch-b.ts:356` ข้อเสนอ `chat_link_customer` | เบอร์ → เขียนลง `ChatContact.phone` |
| `POST /api/mobile/inbox/conversations/[id]/contact` | `customerId` อย่างเดียว ไม่เขียนเบอร์ แต่ผูกห้องกับลูกค้าสาขาอื่นได้ |

**ขอ:**
1. ผู้เรียกทั้งสามส่งคนกด (`toMemberActor(...)`) เข้า `linkCustomer`
2. ทางเบอร์ใช้ `member.findOrCreate` ซึ่ง **สร้างลูกค้าไร้สังกัดทันที** — ใส่ด่านต่อท้ายจะได้ลูกค้าใหม่ค้างแล้วตอบ "ไม่พบ" ⇒ เรียงเป็น: ค้นก่อน (`memberIdByContact`) → เจอ = ตรวจด่านสังกัด → ไม่เจอ = ค่อยสร้างพร้อม `homeUnitId` = สาขาเดียวที่คนกดดูแล (`soleUnit(actor)` · หลายสาขา/ไม่จำกัด = ว่าง) · `findOrCreate` ยังไม่รับ `homeUnitId` — แจ้งห้องสมาชิกเมื่อจะย้าย หรือใช้ `createMember` ซึ่งรับอยู่แล้ว · `memberIdByContact` (`member/profile.ts`) และ `soleUnit` (`member/access.ts`) ยังไม่อยู่ใน `member/index.ts` ห้องสมาชิกเพิ่มให้ได้
3. ด่านสังกัด = `mayHandleValue(ctx, actor, { customerId })` จาก `@/lib/modules/member` ทั้งลูกค้าปลายทางและลูกค้าที่ห้องผูกอยู่เดิม · ไม่ได้ = "ไม่พบสมาชิกนี้"
   - 🔴 `ctx.systemId` ต้องเป็น **ระบบสมาชิกที่ผูก** (`setting.memberSystemId`) ไม่ใช่ระบบแชท — ส่งระบบแชท = หาลูกค้าไม่เจอ คนจำกัดสาขาถูกปฏิเสธทุกคน
4. ล้างเบอร์ที่ค้าง: ไม่เขียนเบอร์ที่พนักงานพิมพ์ลง `ChatContact.phone` หรือกดถอดแล้วคืนเบอร์เดิมของช่องทาง
5. ผู้เรียก `linkCustomer` ในข้อสอบที่ต้องแก้ตามลายเซ็นใหม่: `scripts/qc-chat-security-scope.mts:154,169` · `scripts/qc-pos-p3.7.mts:1994`
6. `linkCustomerAction` **ต้องไม่รับผู้ติดต่อที่ไม่มีห้อง**: วันนี้รับ `contactId` ใดก็ได้ในระบบแชทนั้น และไม่ตรวจว่าตรงกับ `conversationId` ที่ส่งมา (ผู้ติดต่อไม่มีห้อง = ด่านสาขาของห้องและเหตุการณ์ `CUSTOMER_LINKED` ถูกข้ามทั้งคู่) ⇒ ไม่มีห้อง/ไม่ใช่ผู้ติดต่อของห้องนั้น = ไม่ทำ

## 8. รวมกับ `origin/wip/member-integrate2`: conflict ที่ `member/api/risk-tiers.ts`
- **ใช้ของฐานทั้งก้อน** แล้วเติมจากรอบ 16 เฉพาะ `points.adjust` · `vouchers.cancel` · `tiers.setManual` · `members.merge` · `privacy.erase` · `settings.visibility.set` (ทุกตัวชั้น 4)
- **ไม่ใส่ซ้ำ** `rewards.cancel` และ `giftcards.pin.reissue` — ฐานประกาศชั้น 4 แล้ว · สาขานี้เอาสองแถวนั้นออกแล้ว (ไม่มีแถว = ชั้น 4 ตอนรัน ยืนยันด้วย `tierOf` ครบ 223 คำสั่งเท่าเดิม)
- ลบคอมเมนต์รอบ 16 "ตัวที่จดเป็นชั้น 3 … ยังไม่ประกาศ" ถ้ายังเห็นอยู่ (สาขานี้ลบแล้ว · ไม่จริงหลังรวม เพราะฐานประกาศ `stamps.void` `rewards.fulfil` ฯลฯ แล้ว)

## 9. ช่องตั้งสาขาประจำของลูกค้า (ขอเพิ่มในหน้าเว็บ/แอป)
วันนี้ไม่มีหน้าจอไหนตั้งให้ลูกค้าเดิมได้ทีละคน: ปุ่มแก้ไขใน Member360 ปิดอยู่ · ฟอร์มแก้ข้อมูลแบบเดิมไม่มีช่องสาขา · แอปปิด `members.update` ⇒ ทางเดียวที่เจ้าของทำเองได้คือนำเข้าไฟล์แบบ "อัปเดตของเดิม" (รอบ 16จ แก้ให้รับชื่อสาขาและให้ช่อง "สาขาหลัก" มีผลกับลูกค้าเดิมแล้ว)
- บริการพร้อม: `updateMember(ctx, actor, id, { homeUnitId })` มีด่านย้ายสาขาในตัว
- สำคัญเพราะลูกค้าทุกรายบนระบบจริงยังไม่มีสาขาประจำ และคนจำกัดสาขาทำงานมูลค่ากับลูกค้ากลุ่มนี้ไม่ได้เลย
