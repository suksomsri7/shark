# M5B-PREP — ข้อมูลเตรียมใบงานจอชุดที่สอง (ใช้สิทธิ์ · แลกรางวัล · บัตรของขวัญ)

ใบ M5b-เตรียม · 24 ธ.ค. 2026 · ตัวแทนสำรวจ (อ่านอย่างเดียว) ของ session สมาชิก · worktree `wip/native-member-screens` (`3dbb69bfc`)
**สิ่งที่ทำ:** อ่านโค้ด/เอกสาร เท่านั้น — ไม่ได้รันข้อสอบ ตรวจชนิด build หรือยิงคำสั่งใด · ข้อสรุปทุกข้อมาจากการอ่านโค้ดตามไฟล์:บรรทัดที่อ้าง ยังไม่มีผลรันยืนยัน (ข้อ 3 deadlock: ยืนยันจากกราฟการขอล็อกในโค้ด · ผล "รันแล้ว 25–30 รอบ" ในแถว W33 เป็นของผู้ตรวจ ผมไม่ได้รันซ้ำ)
**ที่ไม่ชัด/ไม่ได้ตรวจ** รวมไว้ท้ายไฟล์ (ข้อ 8)

อ้างอิงที่ใช้: ถ้าไม่ระบุสาขา = worktree นี้ · `[nm]` = `origin/session/native-member` (อ่านด้วย `git show`) เพราะระบบคูปองทางตรง `src/lib/modules/coupon/api/*` อยู่เฉพาะสาขานั้น (ไม่มีใน worktree นี้) · เลขบรรทัดเป็นของไฟล์ตอนนี้

---

## 0. ข้อสรุปสั้น (10 ข้อ)

1. **"ใช้สิทธิ์" ของ voucher / คูปอง / แต้ม / บัตรของขวัญ ในระบบวันนี้ = เกิดตอนสร้างบิลเท่านั้น** (หน้าขาย POS `createSale` ใช้ `member.applyOnSale` + `coupon.redeem` ในธุรกรรมเดียวกับบิล — `src/lib/modules/pos/service.ts:1184-1210`, `:1302`). ไม่มีทาง "ใช้ที่เคาน์เตอร์โดยไม่มีบิล" ที่ถูกต้องอยู่เลย · เว็บไม่มีปุ่มใช้ (ตรงกับแถวใน `M1-draft1.html:139`) · แบบจอ 4 "ใช้เลย" (ใช้แล้วหมดจากกระเป๋า) จึง **ขัดกับวิธีที่ระบบคิดเงิน** — ต้องให้เจ้าของ/ผู้คุมตัดสินก่อนเขียนจอ (ข้อ 2 + คำถาม Q1)
2. คูปองไม่มีแนวคิด "ใช้" นอกการคิดเงิน · มีเฉพาะ `validate` (อ่าน) กับ `redeem` ภายใน POS (`coupon/service.ts:268-360`) · **ไม่มี op `coupons.redeem`** · คูปองเฉพาะคน **ไม่ผูกเจ้าของ** (ไม่มีคอลัมน์) ใครรู้โค้ดก็ใช้ได้ (`coupon/service.ts:268-307` ไม่ตรวจเจ้าของ)
3. 🔴 **ข้อมูลรั่วที่พบเอง (ยังไม่อยู่ใน WEB-BUGS):** กระเป๋าสิทธิ์ `getWallet` คืน **โค้ดคูปองเฉพาะคนของทุกคน** ในร้านให้ทุกสมาชิก/พนักงานที่เปิดกระเป๋า (`member/wallet.ts:389-410` ดึง `coupon.listCoupons(..., activeOnly)` ซึ่ง **ไม่กรอง** `perMemberCode`/`saveToWallet` — `coupon/service.ts:66-71`) ทั้งที่คอมเมนต์ `coupon/service.ts:236-241` บอกว่า "ไม่โผล่ในกระเป๋า" · ไหลออกทาง `me.wallet` (เลนลูกค้า — `ops/me.ts:125`) และ `wallet.get` ของแอป (`walletForApp` ส่ง `code` — `app-loyalty.ts:~150`) · ต้องแจ้งเจ้าของตามกติกา WEB-BUGS "ข้อมูลรั่วที่กำลังเกิดจริง" (ถ้ามีคูปองเฉพาะคนในร้านจริง)
4. **deadlock "แลก: แต้ม→ตรา · ประทับ: ตรา→แต้ม" — ยืนยันจากโค้ด** (ข้อ 3.3): วงจรจริง ต้องเข้าเงื่อนไข ใบสะสมตราที่ครบแล้วให้ "แต้ม" + ของรางวัลที่จ่ายด้วยแต้มและตราจากใบเดียวกัน + คนเดียวกันพร้อมกัน · ลำดับล็อกเดียวที่เสนอ: **ล็อกตรา (advisory ต่อ บัตร+สมาชิก) → แถวยอดแต้ม** ทุกทาง (แก้ฝั่งแลก/คืน/หมดอายุ: ย้ายการใช้ตราก่อนตัดแต้ม)
5. `runAuto` มี `catch {}` สองที่ (`stamp/service.ts:1209`, `:1242`) · ที่ 2 กลืน **ทุก** ข้อผิดพลาดของใบนั้น รวมฐานข้อมูลตัดธุรกรรมทิ้ง (deadlock/timeout) ⇒ ตราจากบิลหายเงียบ และ outbox ถือว่างานเสร็จ (`outbox-consumers.ts:632-633` ไม่มีทางรู้) — เรียกจาก `autoStampFromSale` (`stamp/service.ts:1298`) และ `autoStampFromAppointment` (`:1384`)
6. `giftcards.use` **บังคับ `saleId` ของบิล POS** แต่บริการ **ไม่ตรวจว่าบิลมีจริง/ของบัตรใบนี้/ของสาขานี้** (`giftcard/service.ts:896-1002` ใช้ `saleId` เป็นแค่ `refId`) และถ้าร้านเปิด `accountingLink` จะลงบัญชีรับรู้รายได้ (`:979-993`) · เรียกด้วย `saleId` ลอย ๆ = ตัดเงินบัตร + ลงรายได้โดยไม่มีบิลขาย · ใบกำกับภาษีต้องให้ผู้เรียกออกเอง (`ops/giftcards.ts:131`) ⇒ **ไม่ควรเป็นปุ่มของแอป** จนกว่าจะตัดสินวิธี (Q2)
7. `giftcards.list` **ขัดคำอธิบายของตัวเอง**: summary บอก "เลขบัตรปิดบัง" (`ops/giftcards.ts:38`) แต่คำตอบมี `number` เต็มทุกแถว (`giftcard/service.ts:1684`) — หน้าเว็บวาดเฉพาะ `numberMasked` (`GiftCardsBoard.tsx:223`) · ต้องมี `filter` ตัดก่อนเปิดแอป · และสิทธิ์: op ใช้ `member.giftcard.manage` แต่เว็บ (`giftcard-actions.ts:239-251 listGiftCardsAction` + หน้า `promotions/giftcards/page.tsx:33-50`) เปิดให้ทุกคนที่อ่านโมดูลสมาชิกได้
8. ปุ่มเว็บที่ **ไม่มีจริง** (มี server action แต่ไม่มีปุ่มเรียก): เติมเงิน/ระงับ/โอนบัตร (`giftcard-actions.ts:123,202,220` ไม่มีผู้เรียกใน `src/**/*.tsx`) · ยกเลิก voucher (`voucher-actions.ts:158`) · แลกรางวัลแบบ v2 (`reward-actions.ts:100` — ปุ่มจริงเรียกตัวเก่า `lib/actions/systems.ts:207`) · ⇒ เกณฑ์ CONTRACT 8.1 "op ที่เว็บไม่มีปุ่ม" ใช้กับคำสั่งเหล่านี้ทั้งหมด
9. ที่ **ทำบนแอปได้ถูกต้องโดยไม่รอฐาน**: ดูกระเป๋าสิทธิ์ (เปิดแล้ว) · แลกรางวัลให้ลูกค้า (หลังแก้ deadlock + guard) · ขาย/เติม/ดูยอดบัตรของขวัญ (ทั้งขายและเติมสร้างบิล POS ของตัวเองในธุรกรรมเดียว — `giftcard/service.ts:775-847`, `:1022-1140`) · **ทำไม่ได้/ต้องไปหน้าขาย**: ใช้ voucher/คูปอง/แต้ม/ตัดบัตรเป็นส่วนลดหรือวิธีชำระ
10. ฐานปิดอยู่ 3 กอง (S2 `wallet.apply` · S3 `vouchers.redeem/release` · M3 `coupons.*`) + `vouchers.forMember` (R2-M1 รอ B1-R3 — ฐาน `9124e5cdc` ยังปิด) · ที่เหลือ (`rewards.*` `giftcards.*` `vouchers.issue/validate/cancel` `wallet.quote`) เป็น `undecided` = งานของ session สมาชิกเทียบปุ่มเว็บ

---

## 1. ต่อคำสั่ง

รูปแบบ: **เส้น · input · คำตอบ · สิทธิ์ที่ op ตรวจ · เว็บเทียบ · ตรวจสมาชิก/สาขา · กันซ้ำ/ล็อก · ข้อมูลอ่อนไหว · สถานะตาราง · ชั้น/tool**
`path` ทั้งหมดอยู่ใต้ `/api/mobile/v1/member` (แอป) = `/api/v1/member` (REST) · งานเขียนทุกตัวต้องมี `Idempotency-Key` (CONTRACT 8.1) — ตัวเก็บคำตอบกันซ้ำเป็นของแกนกลาง (`src/lib/api/idempotency.ts`) ผมไม่ได้อ่านละเอียด

### 1.A voucher

**`vouchers.forMember`** — `GET /members/{id}/vouchers` (`ops/vouchers.ts:176-193`)
- input: `status?` (ACTIVE|USED|EXPIRED|CANCELLED) · ปริยายไม่รวม CANCELLED (`voucher/service.ts:1214`)
- คำตอบ: `{ items[{ id, code(เต็ม), name, customerId, customerName, kind, value, config, origin, status, issuedAt, expiresAt, usedAt }], total }` (`voucher/service.ts:196-210`)
- สิทธิ์ op: `member.promo.read` (`:181`) · เว็บ: โปรไฟล์ → `getWallet` ที่ `members/[memberId]/page.tsx:63` (คีย์ `member.customer.read` ผ่าน `canReadMember`) — แท็บกระเป๋าไม่แสดงโค้ด (`walletForApp` ตัด `code`) แต่หน้า "โปรโมชัน › Voucher" (`promotions/vouchers/page.tsx`, `VouchersBoard` รับ `code`) แสดงโค้ดเต็ม ⇒ "ตามที่หน้าจอเดิมแสดงต่อบทบาทนั้น" (ถ้อยคำใน REQUESTS B1-R3) **ไม่ชัด** ว่าอิงหน้าไหน → ถามฐาน/ผู้คุม
- ตรวจสมาชิก/สาขา: **ไม่** (`listForCustomer` `voucher/service.ts:1202` ไม่โหลดตรวจการมองเห็น) ⇒ ต้อง `guard: visibleMember` (ตารางเดิมมีใส่ตอนเปิดแล้ว)
- กันซ้ำ: อ่านล้วน ไม่มี · ข้อมูลอ่อนไหว: `code` เต็ม
- ตาราง: **closed** `R2-M1` (`app-access.ts:63`) · ฐานจะเปิดแบบปิดบังโค้ดใน B1-R3 (REQUESTS "ฐานตอบ" ข้อ 1) ยังไม่ลง
- ชั้น 1 · tool `member_vouchers_of_member` (`ops/vouchers.ts:184`) มีแล้ว
- หมายเหตุ: `stats.vouchers` ในโปรไฟล์เป็น 0 ตายตัว (WEB-BUGS W13) → ใช้ `total` ของคำสั่งนี้ หรือนับจาก `wallet.get`

**`vouchers.validate`** — `POST /vouchers/validate` (`ops/vouchers.ts:233-272`) — **read แม้เป็น POST**
- input: `{ customerId, voucherId | code, cart{ lines[{ itemId?, serviceId?, categoryId?, qty, netSatang }], netSatang, unitId?, couponApplied? } }`
- คำตอบ: `{ ok, discountSatang, voucherId?, code?, reason? }` (`voucher/service.ts:922-976`) · ไม่ใช้ได้ = `ok:false` + เหตุผลไทย
- สิทธิ์ op: `member.promo.read` · เว็บ: ไม่มีปุ่ม — หน้าขายคิดผ่านกระเป๋า (`quoteApply` → `validate` `wallet.ts:473`)
- ตรวจสมาชิก/สาขา: ไม่ (ค้นด้วย tenant+system `:931-937`) · ช่องโหว่เล็ก: ข้อความแยก "ไม่พบ" (`:940`) กับ "เป็นของสมาชิกคนอื่น" (`:941`) = ใช้ไล่เดาโค้ด voucher ข้ามสมาชิกได้ · rate = ถังอ่านทั่วไป (ไม่ใช่ `report`)
- ข้อมูลอ่อนไหว: คืน `code` · ตาราง: **undecided** (`app-access.ts:93..`) · ชั้น 1 · tool: **ไม่มี** (`assistant-coverage.ts:~88` เหตุผล `checkout`)

**`vouchers.redeem`** — `POST /vouchers/{id}/redeem` (`ops/vouchers.ts:274-302`)
- input: `{ customerId, saleId?, appointmentId?, discountSatang? }` · คำตอบ `{ ok, voucherId }`
- สิทธิ์ op: `member.promo.issue` (`:279`) · เว็บ: **ไม่มีปุ่ม** · ตัวเรียกจริงมีตัวเดียว `wallet.ts:803` (ในธุรกรรมบิล) — ไม่มีโค้ดไหนส่ง `appointmentId` (ค้น `src/` ไม่พบ)
- ตรวจ: **ไม่ตรวจสมาชิก/สาขา/หมดอายุ/ขั้นต่ำ/สาขาที่ voucher จำกัด/`systemId`** — `where` มีแค่ `id · tenantId · customerId · status:ACTIVE` (`voucher/service.ts:983-998`) · `discountSatang` ผู้เรียกใส่เอง ไม่ตรวจ (ใช้ลงรายงาน) · ใบที่เลยวันหมดอายุแต่ cron รายวันยังไม่กวาด (`expireDue` `:1110`) ใช้ได้ผ่านคำสั่งนี้ (ทาง `wallet.apply` ผ่าน `validate` ก่อนจึงกัน)
- กันซ้ำ/ล็อก: `updateMany` + เงื่อนไข `status: ACTIVE` คำสั่งเดียว (`:983-984`) ⇒ 2 เครื่องพร้อมกันสำเร็จได้ 1 ✔ · ปล่อยเหตุการณ์ `voucher.used` (`:1007-1021`)
- ตาราง: **closed** S3 (`app-access.ts:64`) · ชั้น 3 (M3-RISK-TIERS) · tool: ไม่มี (`checkout`)

**`vouchers.release`** — `POST /vouchers/{id}/release` (`ops/vouchers.ts:304-323`)
- input `{ reason? }` · คำตอบ `{ ok, changed, expiresAt }` · สิทธิ์ op `member.promo.issue` (`:309`) · เว็บ: ไม่มีปุ่ม (ตัวเรียกจริง = `releaseForSale` ตอน void บิล `voucher/service.ts:1057-1079` ← `wallet.ts:884`)
- ตรวจ: ไม่ตรวจสมาชิก/สาขา/`systemId` (`findFirst` ด้วย `tenantId+id` `:1038`) · **ไม่ตรวจว่าบิลที่ใช้ voucher ถูก void แล้ว** ⇒ คืนใบที่ยังมีส่วนลดค้างอยู่บนบิลจริงได้ = ใช้ซ้ำ · ใบหมดอายุระหว่างถูกใช้ → ต่ออายุ 7 วัน (`:1043`)
- ตาราง: **closed** S3 (`app-access.ts:65`) · ชั้น M3 = 3 · **ข้อเสนอผม: ชั้น 4 หรือไม่เปิดในแอป** (ย้อนส่วนลดที่ให้ไปแล้ว) · tool: ไม่มี (`checkout`)

**`vouchers.issue`** — `POST /vouchers` (`ops/vouchers.ts:195-231`)
- input `{ customerIds[1..500], templateId | adhoc{kind,value,config,validDays}, origin, originRef?, reason?, notify? }` · `origin` เป็นรายการคงที่ 10 ค่า (`:20`) — แอปควรส่ง `MANUAL` เท่านั้น
- คำตอบ: `{ issued, skipped, vouchers[{ id, code, customerId, customerName, kind, value, expiresAt, status }], batchId? }` หรือ `{ pending:true, approvalRequestId, batchId }` (`voucher/service.ts:154-156`) · **เว็บตอบแค่จำนวน ไม่ส่งโค้ดกลับ** (`voucher-actions.ts:77-81`) ⇒ คำตอบของ op มี `code` เต็มเกินเว็บ → ต้อง `filter` (CONTRACT 8.1 ข้อ ค)
- สิทธิ์ op `member.promo.issue` ตรงปุ่มเว็บ (`voucher-actions.ts:64` · `canIssue` ที่ `vouchers/page.tsx`) · เพดาน: STAFF ใบละ ≤ ฿500 (`limits.ts:55`) · รวมเกิน ฿10,000 → ขออนุมัติ (`limits.ts:53`; `voucher/service.ts:338-358`)
- ตรวจสมาชิก/สาขา: **ใช่ ในบริการ** `briefFor(..., { ownBranches: true })` (`prepareIssue` `voucher/service.ts:615-627`) — ผู้รับนอกสาขา = ไม่พบ · ไม่ต้อง guard เพิ่ม
- กันซ้ำ: กุญแจกันซ้ำคิดจาก `originRef` (ไม่ใช่จาก `Idempotency-Key`) — เว็บจึงส่ง `originRef: null` ให้สุ่มกุญแจใหม่ทุกครั้ง (`voucher-actions.ts:70-73`) · แอปต้องไม่ส่ง `originRef` ค่าคงที่ ไม่งั้น "ออกแล้ว" เงียบ ๆ · ผล 2 รูป (ออกแล้ว / รออนุมัติ) ต้องแยกในจอ (เหมือน `points.earnPurchase`)
- ตาราง: **undecided** · ชั้น 3 · tool `member_vouchers_issue` (`ops/vouchers.ts:205`) มีแล้ว

**`vouchers.cancel`** — `POST /vouchers/{id}/cancel` (`ops/vouchers.ts:325-344`)
- input `{ reason (≥1) }` · คำตอบ `{ ok, changed }` · สิทธิ์ op `member.promo.manage` · เว็บ: server action `voucher-actions.ts:158 cancelVoucherAction` (`member.promo.manage`) **ไม่มีผู้เรียกใน UI**
- ตรวจสมาชิก/สาขา: ไม่ (`voucher/service.ts:1083-1107` `findFirst` ด้วย tenant+id) · ใบ USED ยกเลิกไม่ได้ (`:1092`) ✔ · ซ้ำ = `changed:false` (idempotent) ✔
- ตาราง: undecided · ชั้น 4 (M3) · tool `member_voucher_cancel`

### 1.B กระเป๋าสิทธิ์

**`wallet.get`** — `GET /members/{id}/wallet` (`ops/wallet.ts:54-68`) · **open แล้ว** (`app-access.ts:29` · `guard: visibleMember` + `filter: walletForApp`) · ชั้น 1 · tool `member_wallet`
- คำตอบแอป (`app-loyalty.ts` `walletForApp`): แต้ม+ล็อตใกล้หมดอายุ · `vouchers[{id,name,kind,value,expiresAt,status}]` **ไม่มีโค้ด** · `coupons[{id,code,name,type,percent,valueSatang,minSpendSatang,endAt}]` · `giftCards[{id,numberMasked,balanceSatang,expiresAt,status}]` · `rewardsPending[{redemptionId,rewardName,qrCode|null,expiresAt}]` (`qrCode` เฉพาะผู้มี `member.loyalty.fulfil`) · ตรา · สิทธิ์ระดับ
- 🔴 `coupons` รวม **คูปองเฉพาะคนของทุกคน** (ข้อ 0.3) ⇒ **ต้องแก้ก่อนใช้เป็นรายการ "สิทธิ์ที่ใช้ได้"** และยังเป็น "คูปองรวมของร้าน" ไม่ใช่คูปองของสมาชิกคนนี้ — แอปไม่มีวิธีบอกว่าสมาชิกคนนี้ "มีคูปอง" อะไร (ไม่มีคอลัมน์เจ้าของ)
- voucher ที่กรองตามตะกร้า (`applicable/discountSatang/reason`) มีเมื่อส่ง `cart` — แต่ op `wallet.get` ไม่รับ input ⇒ **แอปไม่ได้ผลนี้**; ใช้ `wallet.quote`

**`wallet.quote`** — `POST /members/{id}/wallet/quote` (`ops/wallet.ts:70-90`) — **read**
- input `{ cart{ unitId?, lines[{ name, qty, unitPriceSatang, discountSatang?, itemId?, serviceId?, categoryId? }], couponCode? }, choices?{ voucherIds[≤10], points?, giftCard?{ number, pin?, satang }, couponCode? } }` — **มีช่อง PIN บัตรของขวัญ** (`:44`) แต่ quote ไม่ใช้ PIN และตอบ conflict เสมอว่า "บัตรเป็นวิธีชำระ" (`wallet.ts:~583-587`) ⇒ **แอปห้ามส่ง `giftCard`** (ต้องใช้ `fields: { choices: ... }` หรือ guard ตัดช่อง — เพิ่ม/แก้ช่อง = ตัดสินใหม่ตาม CONTRACT 8.1)
- คำตอบ `QuoteResult`: `{ order, lines[{kind,ref,label,discountSatang,note?}], subtotalSatang, totalDiscountSatang, netSatang, pointsToEarn, stampsToAdd, conflicts[{kind,ref?,message}] }` (`wallet.ts:~104-120`) · `ref` ของ voucher = id (ไม่ใช่โค้ด) ✔
- สิทธิ์ op `member.customer.read` · ตรวจสมาชิก: **ใช่ ในบริการ** `assertVisible` (`wallet.ts:650`) · ล็อก: ไม่เขียนอะไร
- ตาราง: **undecided** · ชั้น 1 · tool `member_wallet_quote`
- ความหมายต่อจอ: เป็นตัวเดียวที่ตอบ "ส่วนลดจากสิทธิ์เหลือเท่าไรบนตะกร้านี้" โดยไม่แตะข้อมูล — แต่ **ตะกร้าต้องมาจากที่ใดที่หนึ่ง** (แอปไม่มีตะกร้า) ⇒ ใช้ได้เฉพาะถ้าจอมีช่อง "ยอดบิล" (เช่น `lines` 1 บรรทัดชื่อ "ยอดรวม") — ผลจะไม่ตรงตามประเภทสินค้า/ขั้นต่ำเฉพาะหมวด

**`wallet.apply`** — `POST /members/{id}/wallet/apply` (`ops/wallet.ts:92-122`) — **ห้ามเปิดในแอป**
- input `{ saleId, unitId?, cart, choices }` · สิทธิ์ `member.customer.update` (`:97`) · เว็บไม่มีปุ่ม · ตาราง: closed S2 (`app-access.ts:62`) · ชั้น 3/4 (M3 ชั้น 3 ← ผู้ตรวจ R-6 ให้ย้ายชั้น 4) · tool: ไม่มี (`checkout`)
- เหตุผลเพิ่ม (อ่านจาก `applyOnSale` `wallet.ts:761-860`): ตัด voucher/แต้มกับ **บิลที่มีอยู่แล้ว** แต่ **ไม่แก้ยอดของ `PosSale`** (ไม่มี `posSale.update` ในฟังก์ชัน) — ใช้กับ `saleId` ของ POS ของเรา = ลูกค้าเสียสิทธิ์โดยบิลไม่ลดราคา · ตัวกันมีเฉพาะกรณีบัตรของขวัญ (`wallet.ts:779`) · ออกแบบมาให้ "ระบบภายนอก" ที่มีบิลของตัวเอง

### 1.C คูปอง

เส้นทางสมาชิก `coupons.*` (`ops/coupons.ts`) **ปิดทั้ง 7 ตัว** เหตุผล M3 (`app-access.ts:11,66-72`): op ใช้คีย์ `member.promo.*` แต่ปุ่มเว็บใช้ `coupon.coupon.*` · ระบบคูปองทางตรง 6 op (`[nm] coupon/api/ops.ts`) ใช้คีย์ `coupon.*` ตรงเว็บ แต่ **ยังไม่มีทางเข้าแอปของโมดูล `coupon`** (ต้องฐานเพิ่ม `COUPON_OPS` — REQUESTS "ฐานตอบ" ข้อ 4)

| คำสั่ง | เส้น | สิทธิ์ op | ตรวจสมาชิก | สถานะ/ชั้น/tool |
|---|---|---|---|---|
| `coupons.list` | `GET /coupons` (`ops/coupons.ts:46-66`) | `member.promo.manage` | ไม่เกี่ยว | closed M3 · ชั้น 1 · tool รุ่นแรก `coupon_list` (เลขาในแอปเท่านั้น `assistant-coverage.ts:~101`) · 🔴 W18 `activeOnly=false` คืนเฉพาะที่เปิดอยู่ (`z.coerce.boolean`) |
| `coupons.validate` | `POST /coupons/validate` (`:174-204`) input `{ code, amountSatang, customerId?, unitId? }` → `{ ok, couponId, code, name, discountSatang }` หรือ `{ ok:false, reason, message_th }` | `member.promo.read` | ไม่ตรวจ `customerId` (ใช้นับขีดจำกัดต่อคนเท่านั้น `coupon/service.ts:295-305`) | closed M3 · ชั้น 1 · tool รุ่นแรก `coupon_validate` |
| `coupons.issuePerMember` | `POST /coupons/{id}/per-member` (`:206-241`) | `member.promo.issue` | **ไม่ตรวจ** `customerIds` ว่าเห็นได้ไหม/เป็นสมาชิกไหม (`issuePerMemberCodes` `coupon/service.ts:206-257` ใช้ id เป็นสตริง · ไม่มี `briefFor`) | closed M3 · ชั้น 3 · tool: ไม่เปิด (`dup_voucher_issue`) · โค้ดสุ่ม `Math.random` 6 ตัว (`:225` · W19) · **ไม่ผูกเจ้าของ** · คืนโค้ดเต็มทั้งชุด (`coupons[{customerId,couponId,code}]`) |
| `coupons.saveToWallet` | `POST /members/{id}/coupons` (`:243-273`) | `member.promo.issue` | ไม่ตรวจ (เหมือนข้างบน) | closed M3 · ชั้น 3 · tool: ไม่เปิด · ชื่อบอก "เก็บเข้ากระเป๋า" แต่โค้ดที่ออกตั้ง `saveToWallet:false` (`coupon/service.ts:281`) และ **ไม่ผูกสมาชิกใดเลย** |
| `coupons.create/update/toggle` | `ops/coupons.ts:81-172` | `member.promo.manage` | — | closed M3 · ชั้น 3 (toggle ถาม D6) · tool `coupon_create` (รุ่นแรก) `member_coupon_update` `member_coupon_toggle` — **นอกขอบเขตใบนี้** (จอคูปองเป็นอีกใบ) |

ระบบคูปองทางตรง `[nm] coupon/api/ops.ts` (ไม่มีใน worktree นี้): `list` (:81) `get` (:114) `create` (:129) `update` (:160) `toggle` (:194) `validate` (:212 · `rate:"report"` 30/นาที) · สิทธิ์อ่าน `member.promo.read` หรือ `coupon.*` ตัวใดก็ได้ (`coupon/api/actor.ts:12,17-21`) · เขียน `coupon.coupon.create/toggle` ตรงปุ่มเว็บ (`coupon/actions.ts:55,85`) · **โค้ดเฉพาะคน** ซ่อนจากคนไม่มี `member.promo.manage` (`ops.ts:26-31,99-110`) · ตาราง: ยังไม่มี (ไม่มีทางเข้าแอปของโมดูลนี้)

**คูปอง "ใช้" ที่ไหน:** `coupon.redeem` ถูกเรียกที่เดียวใน `src` = `pos/service.ts:1302` (ในธุรกรรมบิล · อัปเดต `usedCount` แบบมีเงื่อนไข `coupon/service.ts:325-354` ✔ กันแย่งสิทธิ์ · คืนตอน void `pos/service.ts:1720` · `pos/refund.ts:795`) · โรงแรมเรียกเฉพาะ `validate` (`platform/hotel-web.ts:562` — ไม่พบ redeem ฝั่งโรงแรมใน grep; ไม่ได้ไล่ว่าโรงแรมนับการใช้ที่ไหน → ข้อ 8)

### 1.D รางวัล

**`rewards.list`** — `GET /rewards` (`ops/rewards.ts:39-54`) · input ไม่มี · คำตอบ `{ items[{ id, name, description, kind, pointsCost, stampCardId, stampsCost, stock, active, tierDefIds, perMemberMonthly, startAt, endAt, unitIds, pickupDays, showToCustomer, imageFileId, sortOrder, stats{pending,fulfilled} }], total }` (`reward/v2.ts:~190-215`)
- สิทธิ์ op `member.loyalty.read` · เว็บ: `member/rewards/page.tsx` (`canReadMember` + `listRewardsV2`) — op เข้มกว่า (ตามเว็บเมื่อใส่ `can` ให้ตรง) · ไม่มีข้อมูลบุคคล · ไม่ต้องตรวจสมาชิก
- แคตตาล็อกคืน **ทั้งร้านรวมที่ปิดอยู่** (`active:false`, ซ่อนจากลูกค้า) — จอเลือกแลกควรกรอง `active && showToCustomer` ฝั่งจอ (เว็บ `RewardsCatalog` ทำอย่างไรไม่ได้อ่าน)
- ตาราง: **undecided** · ชั้น 1 · tool `member_rewards_list`

**`rewards.redeem`** — `POST /members/{id}/rewards/redeem` (`ops/rewards.ts:125-162`)
- input `{ rewardId, unitId? }` · คำตอบ `{ redemptionId, qrCode, code, expiresAt, pointsCost, stampsCost }` (`reward/v2.ts:~380`) — **`qrCode`+`code` = ใครถือก็รับของได้** (ตรงกับที่ M5a ซ่อนจากคนไม่มีสิทธิ์ส่งมอบ `app-loyalty.ts` `canSeeCode`)
- สิทธิ์ op `member.loyalty.read` (`:130`) ตรงเว็บ v2 (`reward-actions.ts:100`) แต่ **ปุ่มเว็บจริงใช้ระบบรางวัลรุ่นแรก** `lib/actions/systems.ts:207` (คีย์ `reward.redemption.create` · แต้มอย่างเดียว · คืนโค้ดให้ผู้แลก) — v2 (แต้ม+ตรา) **เว็บไม่มีปุ่ม** ⇒ ใช้เกณฑ์ "op ที่เว็บไม่มีปุ่ม": เสนอสิทธิ์ที่ **เข้มกว่า** `member.loyalty.read` (แค่ "อ่านแต้ม" ตัดแต้ม/ตราของลูกค้าได้ — M3-RISK-TIERS ข้อ 5 ก็ชี้) เช่น `can: ["member.loyalty.fulfil"]` หรือคีย์ใหม่ → **Q4**
- ตรวจสมาชิก/สาขา: **ไม่** (`loadCustomerLite` `reward/v2.ts:~236` กรองแค่ tenant+ระบบสมาชิก · ไม่ตรวจสถานะสมาชิก ระงับ/ปิด) ⇒ ต้อง `guard: visibleMember` + (ข้อเสนอ) ตรวจสถานะ
- กันซ้ำ/ล็อก: คีย์กันซ้ำ `tenantId+idempotencyKey` ที่แถว `RewardRedemption` (replay คืนผลเดิม รวม `qrCode` — `reward/v2.ts:~395`) · op ประกอบคีย์เป็น `api.rewards.redeem:<Idempotency-Key>` (`ops/rewards.ts:158`; ถ้าไม่มีหัว = ใส่ `Date.now()` ซึ่งไม่กันซ้ำ — ทางแอปบังคับมีหัวเสมอ) · **ตัดสต็อก** `updateMany stock>0` (`:433`) ✔ · **โควตาต่อเดือนตรวจนอกธุรกรรม** (`:411-424`) ⇒ 2 คำขอ (คนละกุญแจ) พร้อมกันอาจเกิน `perMemberMonthly` · ล็อกแต้ม/ตรา → ข้อ 3
- ตาราง: **undecided** · ชั้น 3 (M3 · "หักแต้ม/ตราทันที · คืนด้วย cancel") · tool `member_rewards_redeem` (`ops/rewards.ts:134`) มีแล้ว

(ส่วนที่เปิดแล้วใน M5a: `rewards.redemptions.list/lookup` ชั้น 1 · `rewards.fulfil` ชั้น 3 · `rewards.cancel` ชั้น 4 — ดู `M5A-COMMANDS.md` ข้อ 6)

### 1.E บัตรของขวัญ (`ops/giftcards.ts`)

สิทธิ์ภาพรวม (`giftcard/service.ts:326-343`): ขาย/ใช้/เติม = `member.giftcard.sell` · ตั้งค่า/ระงับ/โอนแทนลูกค้า = `member.giftcard.manage` (MANAGER **ไม่ได้โดยปริยาย** — `member/access.ts:~118-124` `MANAGER_EXCLUDED_KEYS`) · ทุกคำสั่งหาบัตรด้วย **เลขบัตรเต็มใน path** (`GC-` + 8 หลักสุ่ม crypto `:455-463`) ⇒ เลขบัตรเต็มไปอยู่ใน URL/บันทึกเซิร์ฟเวอร์/บันทึกตัวเรียกของแอป (ข้อ 4.4)

**`giftcards.list`** — `GET /giftcards` (`ops/giftcards.ts:30-57`) · input `{ status?, q?, take? }` · คำตอบ `{ rows[{ id, number(เต็ม!), numberMasked, buyerName, ownerName, initialSatang, balanceSatang, status, expiresAt, accountingDocId, createdAt, vatTiming, preReg|null }], kpi{ soldThisMonthSatang, soldThisMonthCount, outstandingSatang, usedThisMonthSatang, preRegUndecided, preRegPromptActive } }` (`giftcard/service.ts:1625-1700`)
- สิทธิ์ op `member.giftcard.manage` · เว็บ: หน้า `promotions/giftcards/page.tsx` ผ่าน `canReadMember` (`:33`) + `listGiftCardsAction` (`giftcard-actions.ts:239`) = **ทุกคนที่อ่านโมดูลสมาชิกได้** ⇒ op **เข้มกว่า**เว็บ (ใช้ `can` ให้ตรงเว็บได้ถ้าเจ้าของยอม หรือคงเข้ม)
- ตรวจสมาชิก/สาขา: **ไม่** — ชื่อผู้ซื้อ/เจ้าของของทุกสาขา (เหมือน W8 ของ voucher) · ไม่แยกสาขา
- ข้อมูลอ่อนไหว: `number` เต็ม (เกินที่เว็บ **แสดง** แต่เว็บส่งมาถึงเบราว์เซอร์ใน props — `giftcards/page.tsx:62` ส่ง `data.rows`) · ตัวเลข KPI = หนี้สินของร้าน (ข้อมูลธุรกิจ ไม่ใช่บุคคล)
- ตาราง: undecided · ชั้น 1 · tool: **ไม่มี** (`giftcard_lane` `assistant-coverage.ts:~64,111`)

**`giftcards.sell`** — `POST /giftcards` (`ops/giftcards.ts:59-106`)
- input `{ satang, buyerCustomerId?, recipient: {customerId} | {contact:{name?,phone?}} | {print:true}, message?, expiresAt?, payMethods[1..5]{type: CASH|TRANSFER|PROMPTPAY|DEPOSIT|ROOM_CHARGE, amountSatang}, unitId }` · **ช่อง `contact` ของ op = `{name, phone}` แต่บริการอ่าน `{name, line, email}`** (`giftcard/service.ts:733-737`) ⇒ `phone` ถูกทิ้งเงียบ, `line`/`email` ส่งผ่าน op ไม่ได้ (strict) — ตรวจแล้ว: `ops/giftcards.ts:80` vs `giftcard/service.ts:631-634` (ผมไม่ได้รันยืนยัน) · และ `payMethods` ของ op เปิด `DEPOSIT|ROOM_CHARGE` แต่บริการรับเฉพาะ `CASH|TRANSFER|PROMPTPAY|CARD` (`giftcard/service.ts:305-310`) ⇒ สองประเภทแรกได้ 4xx/422 ทุกครั้ง · เว็บส่งแค่ 1 วิธีชำระ (`giftcard-actions.ts:115`)
- คำตอบ `{ giftCardId, number(เต็ม), pin(6 หลัก ครั้งเดียว), saleId, expiresAt, accountingDocId }` (`giftcard/service.ts:647-656`) · `replaySecrets: ["pin"]` (`ops/giftcards.ts:65`) ตัด PIN ออกจากคำตอบที่เล่นซ้ำ ✔ (แกน: `idempotency.ts:81-90`)
- สิทธิ์ op `member.giftcard.sell` ตรงเว็บ (`giftcard-actions.ts:95`) ✔
- ตรวจสมาชิก/สาขา: `assertMember` แค่ว่า "เป็นสมาชิกของระบบนี้" (`:522-528`) ไม่ตรวจการมองเห็น/สาขา ⇒ ต้อง `guard` (ผู้ซื้อ/ผู้รับที่อยู่นอกสาขา) + `assertOwnUnit` กับ `unitId` (ใช้ตัวเดิมใน `app-loyalty.ts`)
- กันซ้ำ/ล็อก: คีย์ `giftcard-sell-<Idempotency-Key>` (`ops/giftcards.ts:102` + `service.ts:681`) · บิล POS + บัตร + รายการ ในธุรกรรมเดียว ลองใหม่ ≤3 รอบเมื่อ unique ชน (`:760-846`) ⇒ เล่นซ้ำ = บัตรใบเดิม `pin:null` · ผล: ออกบิล POS ขายสินค้า "Gift Card" + ลงบัญชีถ้า `accountingLink` + ธุรกรรม (ข้อ 4)
- ตาราง: undecided · ชั้น 3 · tool `member_giftcards_sell` (`ops/giftcards.ts:70`) มีแล้ว

**`giftcards.balance`** — `GET /giftcards/{number}/balance` (`ops/giftcards.ts:108-123`) · คำตอบ `{ balanceSatang, expiresAt, status, ownerCustomerId } | null` (`giftcard/service.ts:860-879`) · สิทธิ์ op `member.customer.read` · **ไม่ตรวจ PIN** (ตั้งใจ `:853-857`) · เว็บ: ไม่มีปุ่มค้นยอดตามเลข (มี `q` ใน list) · ไม่ตรวจสมาชิก/สาขา (เจ้าของ = id สมาชิกคนใดก็ได้ — เปิดเผย `ownerCustomerId` ให้ผู้ถือเลขบัตรอย่างเดียว ผู้ถือเลขต้องรู้เลข 8 หลักสุ่ม) · ไม่มีกันเดาเลข (ไม่มี rate พิเศษ: ถังอ่านทั่วไป) — เลข 8 หลักหาร 10⁸ แต่ไล่ได้ถ้าถังกว้าง → **เสนอ `rate:"report"`** · ตาราง: undecided · ชั้น 1 · tool `member_giftcard_balance`

**`giftcards.use`** — `POST /giftcards/{number}/use` (`ops/giftcards.ts:125-154`) — ข้อ 4.3
- input `{ pin, satang, saleId }` · คำตอบ `{ txnId, balanceAfter }` · สิทธิ์ op `member.giftcard.sell` · **เว็บไม่มีปุ่ม** (ตัดบัตรทำได้ในหน้าขายเป็นแถวชำระ `GIFT_CARD` — `pos/service.ts:350-461`)
- PIN: บังคับ · ตรวจแบบ "จองช่อง" 5 ครั้ง/ล็อก 15 นาที ในคำสั่ง SQL เดียว (`giftcard/service.ts:472-503`) ✔ กันเดา/กันขนาน · ตัวนับเขียนนอกธุรกรรมโดยตั้งใจ
- ล็อก/กันซ้ำ: `updateMany` เงื่อนไข `status ACTIVE และ balance ≥ satang` คำสั่งเดียว (`:~944`) ✔ · คีย์ `giftcard-use-<Idempotency-Key | number:saleId>` (`ops/giftcards.ts:150`) — **ไม่มีหัวกันซ้ำ = คีย์เดียวกันต่อ (บัตร, บิล) ⇒ ตัดครั้งที่สองบนบิลเดียวกันได้คืนผลเดิม ไม่ตัดเพิ่ม** (อาจเป็นประโยชน์ แต่ผู้ใช้ที่ตั้งใจตัด 2 รอบด้วยยอดต่างกันจะไม่ได้)
- **ไม่ตรวจ `saleId`** ว่ามีจริง/ของบัตรนี้/ของสาขานี้ · ตรวจ VAT ต่อชนิดบัตร (`MONEY_VALUE` ลงภาษีขายตอนใช้ · `SPECIFIED_SERVICE` ภาษีไปแล้วตอนขาย · ก่อนจด VAT ต้อง `preRegVat` ก่อน — `:~951-975`) → ถ้าตัดโดยไม่ผูกบิลภาษีที่ลงบัญชีจะไม่มีใบกำกับรองรับ
- ตาราง: undecided · ชั้น 3 (M3) · tool: **ไม่มี** (`giftcard_lane`)

**`giftcards.reload`** — `POST /giftcards/{number}/reload` (`ops/giftcards.ts:156-179`) · input `{ satang, payMethods, unitId }` · คำตอบ `{ txnId, saleId, balanceAfter }` · สิทธิ์ `member.giftcard.sell` ตรง server action เว็บ (`giftcard-actions.ts:133`) แต่ **ไม่มีปุ่ม** · เงื่อนไข: ร้านเปิด `reloadable` · บัตรชนิด `SPECIFIED_SERVICE` เติมไม่ได้ · ระงับ/หมดอายุเติมไม่ได้ (`:1034-1052`) · บิล POS ในธุรกรรมเดียว (`:1076-1124`) · เงื่อนไขสถานะอยู่ในคำสั่งเขียน (`:1088-1102`) ✔ · กันซ้ำ `giftcard-reload-<Idempotency-Key>` · ไม่ตรวจสาขาของ `unitId` ⇒ guard `assertOwnUnit` · ตาราง undecided · ชั้น 3 · tool: ไม่มี

**`giftcards.transfer`** — `POST /giftcards/{number}/transfer` (`ops/giftcards.ts:181-201`) · input `{ pin, toCustomerId }` · **op ประกาศคีย์ `member.giftcard.sell` แต่บริการบังคับ `member.giftcard.manage`** (`giftcard/service.ts:1159`) และเว็บ action ก็ `manage` (`giftcard-actions.ts:227`) ⇒ ตรงเว็บเมื่อใส่ `can:["member.giftcard.manage"]` · ไม่มีปุ่มเว็บ · ตรวจ `toCustomerId` แค่เป็นสมาชิกของระบบ (ไม่ตรวจสาขา) · กันซ้ำ: คีย์รายการใช้ `Date.now()` (`:1180`) = **ไม่กันซ้ำ** (กดซ้ำได้หลายแถวบันทึก ผลลัพธ์เดียวกัน) · ตาราง undecided · ชั้น 3 (M3) · tool: ไม่มี

**`giftcards.suspend`** — `POST /giftcards/{number}/suspend` `{ suspended?, reason? }` (`ops/giftcards.ts:203-226`) · สิทธิ์ `member.giftcard.manage` ตรงเว็บ action (`giftcard-actions.ts:210`) · ไม่มีปุ่ม · ไม่ตรวจสาขา · กันซ้ำ: ระงับซ้ำ = ผ่านเงียบ (`:1199`) · คีย์ audit ใช้ `Date.now()` · ชั้น 3 · tool: ไม่มี · undecided

**`giftcards.preRegVat`** — `POST /giftcards/pre-registration-vat` (`ops/giftcards.ts:284-318`) · input `{ number | allUndecided, decision: CHARGE|NO_VAT, reason ≥5 }` · สิทธิ์ `member.giftcard.manage` · เว็บ: **มีปุ่ม** (`GiftCardsBoard.tsx:322` → `decidePreRegUseVatAction`) · ชั้น 3 (เอกสารภาษี · ข้อความ summary เตือนว่ากฎยังไม่ยืนยันกับสรรพากร) · tool `member_giftcards_prereg_vat` มีแล้ว · undecided · **ไม่ใช่ปุ่มจอชุดนี้ (ภาษี)** — แนะนำเว้นไปจอตั้งค่า

**`giftcards.settings.get`** — `GET /giftcards/settings` (`ops/giftcards.ts:228-241`) · สิทธิ์ `member.giftcard.manage` · คำตอบตั้งค่า (เปิดขาย/อายุ/ชุดมูลค่า/ลงบัญชี/โอน/เติม/`vatTiming`) (`giftcard/service.ts:346-360`) · เว็บ: `getGiftCardSettingsAction` (ไม่มีปุ่มตรง — กระดาษตั้งค่าอ่านจาก props ของหน้า) · ไม่มีข้อมูลบุคคล · ชั้น 1 · tool: ไม่มี (มีแค่ `settings.set`)
(`giftcards.settings.set` ชั้น 3 tool `member_giftcards_settings_set` — นอกขอบเขตใบนี้)

---

## 2. "ใช้สิทธิ์" ทำงานจริงอย่างไรวันนี้

### 2.1 ใช้ที่ไหน
| สิทธิ์ | ถูก "ใช้" ที่ | ผูกบิล? | หลักฐาน |
|---|---|---|---|
| voucher | `member.applyOnSale` ใน `createSale` ของ POS ในธุรกรรมบิล → `voucher.redeem(...,saleId, discountSatang, tx)` · **บิลสร้างก่อน แล้วค่อย "แก้ยอด" ในธุรกรรมเดียว** | ผูก `saleId` เสมอ | `pos/service.ts:1160-1212`, `member/wallet.ts:803` |
| voucher (จอง/นัด) | ตัว `redeem` รับ `appointmentId` แต่ **ไม่มีใครเรียก** | — | ค้น `appointmentId` ใน `src/` ไม่พบตัวเรียก |
| คูปอง | `coupon.redeem` ใน `createSale` (คิดที่ POS ไม่ใช่กระเป๋า — `wallet` หักบรรทัด COUPON ออกกันซ้ำ) | ผูก `saleId/refId` | `pos/service.ts:1297-1313`, `:1198-1203` |
| แต้ม | `burnFifo` ใน `applyOnSale` (ใน tx บิล) | `refId = saleId` | `wallet.ts:807-827` |
| บัตรของขวัญ | **แถวชำระ `GIFT_CARD`** ของ POS (`giftCard{number,pin}`, ≤ 3 ใบ/บิล) ไม่ใช่ส่วนลด (กฎ "บัตร = วิธีชำระ" ตั้งแต่ audit 1214 · `wallet.ts:779` และคำเตือน `GIFT_CARD_NOT_DISCOUNT_MSG`) | ผูก | `pos/service.ts:339-461` |
| รางวัล | แลก → ได้ใบ PENDING ที่ **ไม่ผูกบิล** → ส่งมอบที่เคาน์เตอร์ (`rewards.fulfil`) | ไม่ผูก | `reward/v2.ts:383-470`, `:~480-520` |

หนึ่งบิลใช้ voucher ได้ **1 ใบ** (`MEMBER_LIMITS.vouchersPerSale = 1` — `member/limits.ts:61`) · voucher ห้ามซ้อนคูปองถ้าตั้ง `stackWithCoupon` ไม่เปิด (`voucher/service.ts:955-957`) · สิทธิ์ขายของพนักงาน = `pos.sale.create` ต่อสาขา (`lib/actions/pos.ts:97-103`)

### 2.2 voucher ทั้ง 4 ชนิดผูกกับ "ตะกร้า" ทั้งหมด
`FIXED`/`PERCENT` = ส่วนลดเงินบนรายการที่เข้าเงื่อนไข (`voucher/service.ts:968-975`) · `FREE_SERVICE`/`FREE_ITEM` = ลดเท่าราคา "1 หน่วย" ของบรรทัดที่ตรงรายการที่ใบระบุ — **ต้องมีบรรทัดนั้นในตะกร้า** (`:958-966`) ⇒ ไม่มีชนิดไหนที่ "แลกของ/บริการโดยไม่มีบิล" · (ถ้าพนักงานมอบของฟรีนอกบิล จะเป็นการ `redeem` ลอยที่ไม่ลดอะไรเลย)

### 2.3 มีทาง "ใช้ที่เคาน์เตอร์โดยไม่มีบิล" ที่ถูกต้องไหม
- **voucher:** ไม่มี · `vouchers.redeem` ทำได้ (`saleId` เป็นทางเลือก) แต่ผลคือ "ใบ USED" ที่ไม่ผูกบิลและไม่ลดเงิน + ไม่ตรวจหมดอายุ/ขั้นต่ำ/สาขา (ข้อ 1.A) ⇒ **ไม่ถูกต้อง** เป็นการ "ทิ้งใบ"
- **คูปอง:** ไม่มีแนวคิดใช้นอกคิดเงิน (ไม่มี op redeem)
- **บัตรของขวัญ:** `giftcards.use` ทำได้แต่ต้องมี `saleId` · ไม่ตรวจว่าบิลมีจริง (ข้อ 0.6) ⇒ **ไม่ถูกต้อง**
- **แต้ม:** ใช้แต้ม "เป็นส่วนลด" ผูกบิลเช่นกัน · แต้มแลก "รางวัล" = `rewards.redeem` ✔ (ไม่ผูกบิล และเป็นทางเดียวของแต้ม/ตราที่ใช้นอกบิลได้)

### 2.4 ข้อเสนอ: จอ "ใช้สิทธิ์" ควรรองรับอะไร
| สิ่งที่แตะในรายการ "สิทธิ์ที่ใช้ได้" | แอปควรทำ |
|---|---|
| voucher / คูปอง / ส่วนลดระดับ / แต้มแลกส่วนลด | **ดูอย่างเดียว** + ป้าย "ใช้ที่หน้าขายตอนคิดเงิน" · ข้อมูลที่ช่วยพนักงาน: ชื่อ มูลค่า ขั้นต่ำ หมดอายุ (ได้จาก `wallet.get`) · แผ่นล่างแทน "ใช้เลย" = "ใช้ที่หน้าขาย" (ปุ่มรอง/ไอคอนบอกขั้น) + (ทางเลือก) "คิดส่วนลดให้ดู" ด้วย `wallet.quote` เมื่อพนักงานพิมพ์ยอดบิล |
| ของรางวัลที่รอรับ (`rewardsPending`) | **ทำได้จริง** = ส่งมอบ (`rewards.fulfil` เปิดแล้ว ใช้แผ่นเดียวกัน) |
| ของรางวัลที่แลกได้ด้วยแต้ม/ตรา | **ทำได้จริง** = "แลกรางวัล" (`rewards.redeem`) หลังแก้ข้อ 3 |
| บัตรของขวัญ | ดูยอด/ขาย/เติม **ทำได้จริง** · "ตัดยอด" = ไปหน้าขาย (แถวชำระ) — ช่อง "ยอดที่จะตัด" ในแบบจอ 4 ต้องตัดออก หรือรอ Q2 |
> **ผลต่อแบบที่เจ้าของอนุมัติ:** จอ 2 หัว "สิทธิ์ที่ใช้ได้ · แตะเพื่อใช้" และจอ 4 ปุ่มหลัก "ใช้เลย" + บรรทัด "ใช้แล้วสิทธิ์นี้จะหมดไปจากกระเป๋าของลูกค้า" (`M1-draft1.html:178,208-212`) **ทำไม่ได้ตามแบบสำหรับ voucher/คูปอง/บัตร** · ต้องเปลี่ยนแบบ หรือเจ้าของยอมรับทางเลือก Q1/Q2 · งาน "ลูกค้าใช้คูปอง/voucher = 3 แตะ" ในตารางงาน 5 อันดับ (`:139`) จะไม่เป็นจริง

---

## 3. แลกรางวัล

### 3.1 `rewards.redeem` ทีละขั้น (`reward/v2.ts:383-470`)
1. ต้องมีรหัสกันซ้ำ (`:384`) · `assertRedeem` (พนักงาน = `member.loyalty.read`; CUSTOMER = ตัวเองเท่านั้น `:72-82`)
2. ถ้าคีย์เดิมเคยแลกแล้ว → คืนผลเดิม (รวม `qrCode`) (`:388-393`)
3. โหลดรางวัล · ตรวจ: เปิดอยู่ · ช่วงเวลา · สต็อก > 0 (`:395-400`) · สมาชิกอยู่ในระบบสมาชิกนี้ (ไม่ตรวจสถานะ) · ระดับที่กำหนด (`tierDefIds`) · สาขา (`unitIds` เทียบ `unitId` ที่ส่ง/สาขาหลักของสมาชิก) · โควตา/เดือน (วันไทย) (`:403-424`)
4. สร้างรหัส `code` 6 ตัว + `qrCode` 12+ ตัว (crypto) · หมดอายุ = วันนี้ + `pickupDays`
5. ธุรกรรมเดียว (timeout 30 วินาที): ตัดสต็อก (ถ้ามี) → สร้างใบ `PENDING` → `burnFifo` ตัดแต้มแบบ FIFO ตามล็อต (ถ้า `pointsCost>0`) → `useStamps` ตัดตา (ถ้ามี `stampsCost`) → ปล่อย `reward.redeemed` (`:431-474`) · ล้มข้อใด = ย้อนทั้งหมด
6. **ต้องส่งมอบต่อ** — แลก ≠ ส่งมอบ (`ops/rewards.ts:6-7`): ลูกค้าได้ QR มารับทีหลัง → `rewards.fulfil` (ชั้น 3) · ใบหมดอายุรับของ → cron `expireDue` ยกเลิกคืนแต้ม/ตรา/สต็อกเอง (`:633-655` — ใช้ `applyRefund` ตัวเดียวกับยกเลิก) · ยกเลิกใบที่ส่งมอบแล้วไม่ได้ในรุ่นนี้ (`DELIVERED_MSG` `:~503`)

### 3.2 ใครแลกให้ได้ วันนี้
เว็บ: ปุ่ม "แลกรางวัล" เป็นของระบบรางวัลรุ่นแรก (`reward/forms.tsx` → `lib/actions/systems.ts:207`, คีย์ `reward.redemption.create`, หน้า `reward/redeem`) · รายการสมาชิกในฟอร์มแสดงเบอร์เต็ม (`reward/ui.tsx:~47`) · v2 มี server action แต่ไม่มีปุ่ม (ข้อ 0.8)

### 3.3 deadlock — ยืนยันจากโค้ด
**ผล: ข้อค้นพบของผู้ตรวจ (WEB-BUGS W33 เดิมเลข W30) ถูกต้อง** — กราฟการขอล็อก:

| ทาง | ลำดับล็อกในธุรกรรมเดียว | ไฟล์:บรรทัด |
|---|---|---|
| **แลก** `redeemV2` | (1) แถวรางวัล (ตัดสต็อก) → (2) แถว `PointBalance` ของ (ระบบแต้ม, สมาชิก) ผ่าน `UPDATE … WHERE balance >= n` (ล็อกแถวถึงจบธุรกรรม) → (3) **advisory lock** `stamp:<cardId>:<customerId>` | `reward/v2.ts:433` → `:452` `burnFifo` → `point/lots.ts:248` (`pointBalance.updateMany`) → `reward/v2.ts:459` `useStamps` → `stamp/service.ts:1050` (`lockHolder`) · `lockHolder` นิยาม `:47-49` |
| **ประทับตรา** (มือ/บิลอัตโนมัติ) ที่ทำให้ใบครบและใบนั้นจ่าย **แต้ม** (`rewardKind: POINTS`) | (1) **advisory lock** `stamp:<cardId>:<customerId>` → (2) แถว `PointBalance` ผ่าน `writeLedger` (`upsert`) ใน `earnWithLot` | `stamp/service.ts:762` (`lockHolder`) → `:815` `completeCycle` → `:666` `earnWithLot` → `point/lots.ts` → `point/internal.ts:214` (`pointBalance.upsert`) |
| **ยกเลิก/หมดอายุการแลก** `applyRefund` | (1) ใบแลก → (2) `reverseWithLots` (advisory `point-reverse|…` `lots.ts:435-437` + แถวยอดแต้ม) → (3) `refundStamps` (advisory ตรา) → (4) แถวรางวัล (สต็อกคืน) | `reward/v2.ts:576` → `:584` → `:599` ; `stamp/service.ts:1110` |
| ให้แต้มจากยอดซื้อ (`earnFromPurchase`) | advisory `point-earn:<ระบบ>:<สมาชิก>` → แถวยอดแต้ม · ไม่แตะตรา | `point/purchase.ts:64` |
| ย้อนตรา (`voidEventInTx`) | advisory ตราเท่านั้น | `stamp/service.ts:932` |
| รวมสมาชิก `mergeProgress` / ตราหมดอายุ `expireDue` | **ไม่ขอ advisory ตรา** แต่เรียก `completeCycle` (→ แต้ม) ได้ (`:1492`) | W33 |

วงจรเกิดเมื่อ **ครบ 4 เงื่อนไขพร้อมกัน**: (ก) ใบสะสมตราใบ X มีรางวัลเมื่อครบเป็น "แต้ม" · (ข) ของรางวัล R กำหนดจ่ายทั้ง `pointsCost>0` และ `stampsCost` จากใบ X · (ค) สมาชิกคนเดียวกัน · (ง) ระบบแต้มของรางวัลกับของใบสะสมตราเป็นระบบเดียว (ปกติเป็นระบบเดียวตามสาขา · `reward/v2.ts` ใช้ `ctx.pointSystemId`, `stamp` ใช้ `resolvePointSystemId` `:~608`) — ธุรกรรม A (ประทับ) ถือ advisory รอแถวแต้ม; ธุรกรรม B (แลก) ถือแถวแต้มรอ advisory ⇒ PostgreSQL ตัดฝั่งหนึ่งด้วย 40P01 · ตรงกับอาการ W33 (ไม่มีของหาย/เกิน เพราะทั้งสองฝั่งอยู่ในธุรกรรม)
**ไม่เข้าเงื่อนไข = ไม่มีวงจร:** รางวัลจ่ายแต้มอย่างเดียว · หรือตราอย่างเดียว · หรือใบที่จ่ายเป็น voucher/ไม่มีรางวัล

**ลำดับล็อกเดียวที่เสนอ (ทุกทางต้องขอตามลำดับนี้):**
`① advisory ตรา (บัตร, สมาชิก)  →  ② advisory แต้ม (ถ้ามี: point-earn / point-reverse)  →  ③ แถว PointBalance + ล็อต  →  ④ แถวรางวัล/ใบแลก`
เหตุผล: ทางประทับไม่รู้ล่วงหน้าว่าจะต้องจ่ายแต้ม (ใบครบเมื่อไรขึ้นกับยอด) จึง **ขอ ① ก่อนเสมอ** — ทางแลก/คืนที่ต้องใช้ตราจึงต้อง **ขอ ① ก่อนตัดแต้ม** ไม่ใช่หลัง
- แก้ที่ `redeemV2`: ย้าย `useStamps` (`:459-466`) ไปก่อน `burnFifo` (`:452-458`) · แก้ที่ `applyRefund`: `refundStamps` (`:584`) ก่อน `reverseWithLots` (`:576`) · ล้มข้อไหน = ย้อนทั้งธุรกรรมอยู่แล้ว (ผลธุรกิจเท่าเดิม) · `expireDue` ใช้ `applyRefund` ตัวเดียวกันจึงหายพร้อมกัน
- เสริม (W33): `mergeProgress` + ตราหมดอายุ ขอ ① ก่อน `completeCycle` (`stamp/service.ts:1492`, `:1399-1445`)
- แก้เป็น "ลำดับของคำสั่งภายในธุรกรรม" ไม่เปลี่ยนผลของปุ่มเว็บ (ข้อ 4.3 CONTRACT) แต่เป็นโค้ดการเงิน/ตรา → **ข้อสอบกำหนดก่อน + ผู้ตรวจอิสระ**; ข้อสอบ: ยิงแลก (แต้ม+ตรา) กับประทับที่ทำให้ครบใบ พร้อมกัน N รอบ ต้องไม่มี 422/40P01 สักรอบ และยอดแต้ม/ตราสุดท้ายตรงสูตร

### 3.4 `runAuto` และ `catch {}`
- `runAuto` = `stamp/service.ts:1195-1246` · `catch {}` ที่ **`:1209`** ครอบ `loadCustomer` (คนไม่ใช่สมาชิกของระบบ → คืน `{events:[]}` ตั้งใจ — ถูกต้อง) · **`:1242`** ครอบ `assertEligible` + `prepareReward` + **ธุรกรรมประทับทั้งก้อน** → กลืนทุกข้อผิดพลาดของใบนั้น
- เรียกจาก `autoStampFromSale` (`:1298`, ← `member-bridges.ts:288` ← consumer `pos.sale.paid` `outbox-consumers.ts:632-633`) และ `autoStampFromAppointment` (`:1384`)
- ผล: ธุรกรรมที่แพ้ deadlock/timeout/ฐานหลุด ⇒ ไม่มีตรา, ไม่มี error, `runAuto` คืนเหมือนไม่มีใบเข้าเกณฑ์ ⇒ handler จบปกติ ⇒ **outbox ไม่ลองใหม่** · ถ้าลองใหม่ได้ปลอดภัยเพราะคีย์ `sale:<id>:<cardId>` + `replayOf` (`:1215-1218`)
- ข้อเสนอ: ใน `:1242` แยกชนิด — `StampStateError/StampInputError`/ไม่เข้าเกณฑ์ = ข้ามใบ (คงเดิม) · **ข้อผิดพลาดของฐาน/ธุรกรรม (Prisma `P2034`/40P01/timeout) = โยนต่อ** ให้ outbox ลองใหม่ (รวมเก็บใบที่ทำสำเร็จแล้ว: คีย์กันซ้ำทำให้รอบใหม่ข้ามเอง) · อย่าลบ catch ทั้งก้อน (ใบที่ผิดเงื่อนไขถาวรจะทำให้ outbox ลองไม่รู้จบ — เป็นความเสี่ยงของ "เอา catch ออก") · มีอีก catch ที่ตั้งใจ: `:1003` (ย้อนตราซ้ำ) `:1326` `:1354` (preview/ตรวจ) `:1439` (หมดอายุ) — ไม่ใช่เส้นเงินเงียบ ๆ แต่ `:1439` ไม่ควรกลืน deadlock เช่นกัน

---

## 4. บัตรของขวัญ

### 4.1 วงจรชีวิต
ขาย (`giftcards.sell`) → ระบบสร้างบิล POS "Gift Card GC-…" + บัตร `ACTIVE` + รายการ `SELL` + ปล่อย `giftcard.sold` ในธุรกรรมเดียว (`giftcard/service.ts:775-847`) → **PIN 6 หลัก แสดงครั้งเดียว** (คืนในคำตอบ; ในฐานเก็บแค่ `sha256(number:pin)` `:472-499`) → ใช้ (`use` / แถวชำระ POS) ตัดยอด · สถานะ `DEPLETED` เมื่อยอด 0 · เติม (`reload`) กลับเป็น `ACTIVE` · `SUSPENDED` ระงับ · `EXPIRED` โดย cron (`expireDue` `:1349`) · อายุ ≥ ค่าร้าน (ปริยาย 12 เดือน — `GIFTCARD_DEFAULT_EXPIRY_MONTHS` `:57`)

### 4.2 บัญชี/บิล/ภาษี
- **ขาย:** ออกบิล POS ผ่าน `pos.createSale` (ผู้รับเงิน CASH/TRANSFER/PROMPTPAY/CARD `:305`) · ถ้า `accountingLink` เปิด → `ensureGiftCardSalePosted` ลงเงินรับล่วงหน้า (หนี้สินร้าน — Dr เงิน / Cr 2110 ตามคอมเมนต์ `wallet.ts:776` `giftcard.use ลง Dr 2110 / Cr รายได้`) (`giftcard/service.ts:546-620`, `:849`)
- **`vatTiming`:** `MONEY_VALUE` (ปริยาย) = ภาษีขายตอน **ใช้** · `SPECIFIED_SERVICE` (บัตรแลกบริการที่ระบุ) = ภาษีขายและใบกำกับ ตอน **ขาย** ไม่มีตอนใช้ (`ops/giftcards.ts:131,267`) · ต้องเปิด `accountingLink` (`SPECIFIED_SERVICE_NEEDS_LINK_MSG` `:92`)
- **`preRegVat`** ("VAT ก่อนจด"): บัตรแลกบริการที่ **ขายตอนสมุดบัญชียังไม่จด VAT** แล้วไปใช้ตอนจดแล้ว → ใช้ไม่ได้จนเจ้าของเลือก `CHARGE` (คิด VAT ตอนใช้แบบบัตรมูลค่าเงิน) หรือ `NO_VAT` (ถือว่ารับเงินเต็มก่อนจด ไม่คิด VAT — ใช้ได้เฉพาะบัตรที่ยืนยันได้ว่าขายเข้าสมุดที่ยังไม่จด และใช้ได้เฉพาะจุดขายของสมุดนั้น) (`ops/giftcards.ts:291`; `giftcard/service.ts:117-139,1520-1600`) · ข้อความของ op บอกชัดว่า **ยังไม่ยืนยันกับกรมสรรพากร** → ไม่ใช่งานของจอหน้าร้านชุดนี้
- **เติม:** บิล POS + `postGiftCardSale` ถ้าผูกบัญชี (`:1127-1138`) · **ใช้:** `account.postGiftCardUse` (`:979-993`) รับรู้รายได้ตอนใช้ ถ้าร้านเปิด `accountingLink` และบัตรขายตอนเปิด (`card.accountingDocId`)

### 4.3 `giftcards.use`
- ต้องมี **PIN** (ผ่าน `verifyPin` นับผิด 5 ครั้ง ล็อก 15 นาที `:472-503`) และ **`saleId`** (ผูกบิล — แต่ไม่ตรวจว่าบิลจริง) · ตัดยอดแบบอะตอม (`:~944`) · ปล่อย `giftcard.used` + ลงบัญชี
- ไม่ควรเป็นปุ่มแอป: (ก) ไม่มีบิลให้ผูกหากแอปไม่ผ่าน POS · (ข) ถ้าผ่าน POS แล้ว บิลใหม่ของ POS ตัดบัตรเองในแถวชำระ (ตัดซ้ำ = รายได้/ภาษีซ้ำ — คอมเมนต์ `wallet.ts:776-778`) · (ค) ใช้ `saleId` ลอย = รับรู้รายได้โดยไม่มีบิล/ใบกำกับ
- ทางเลือกในอนาคต (ต้องออกแบบ+ตัดสิน): "ตัดยอดแลกบริการโดยไม่มีบิล" ต้องมีเอกสารรับรองรายได้/ภาษี — ปรึกษาสกิล `shark-thai-law` (§เอกสารภาษี) ก่อน → Q2

### 4.4 สิ่งที่ต้องไม่ถูกเก็บ/แสดงซ้ำ
- **PIN:** แสดงครั้งเดียวในแผ่นผลการขาย · ห้ามเก็บลง storage ของแอป/ล็อก/คำตอบที่ตัวเรียกกลาง (B5) จำไว้ใช้เล่นซ้ำ (เนื้อคำขอ/คำตอบที่ตัวเรียกจำไว้ "จนรู้ผลชัดเจน" — `REQUESTS` รอบ 3 ข้อ 2 — ต้องไม่รวมคำตอบของ `giftcards.sell`) · เล่นซ้ำจากแกนได้ `pin:null` (`idempotency.ts:81-90`) → จอต้องมีข้อความ "PIN แสดงไปแล้ว — ออกบัตรใหม่ถ้าหาย"
- **เลขบัตรเต็ม:** อยู่ใน path ของ `balance/use/reload/transfer/suspend` → ติดล็อกคำขอฝั่งเซิร์ฟเวอร์/ตัวเรียกของแอป · บัตรที่เป็นเงินจริง = ถือเลข+PIN ใช้ได้ · เสนอ: จอแสดงเลขแบบปิดบัง (`GC-****1234`) ทุกที่ยกเว้นตอนขายเสร็จ; และหาก list ต้องเปิด ให้ตัด `number` (ข้อ 0.7) แล้วเพิ่มคำสั่งอ้างด้วย `id` (ฐาน/สมาชิกเพิ่ม op = ตัดสินใหม่)
- `giftcards.use`/`transfer` รับ **PIN ใน body** (ไม่ใช่ path) ✔ — แอปต้องไม่ใส่ PIN ใน URL ไม่ล็อก body

### 4.5 `GiftCardsBoard.tsx` ตรวจสิทธิ์อะไร
หน้าเปิดได้ = `canReadMember` (`promotions/giftcards/page.tsx:33`) · `canSell = member.giftcard.sell` (`:~78`) โชว์ปุ่ม "ขาย" · `canManage = member.giftcard.manage` โชว์ตั้งค่า/ตัดสินใจ VAT (`GiftCardsBoard.tsx:160,240,712`) · server action ผ่านด่าน `gate()` (`giftcard-actions.ts:47-69`: `canReadMember` ก่อน, แล้ว `requireKey` ตามงาน) · **ปุ่มบนบอร์ดมี: ขาย · ตั้งค่า · เลือก VAT ก่อนจด** — **ไม่มี** ใช้/เติม/โอน/ระงับ

---

## 5. ช่องโหว่/เงื่อนไขที่ต้องแก้ก่อนเปิดแต่ละคำสั่ง
สัญลักษณ์: **[ฐาน]** = รอฐาน (`src/lib/api/**` · ทางเข้าแอป/ทะเบียน · ตัวเรียกกลาง · schema ร่วม) · **[สม]** = session สมาชิกทำเองได้ (`src/lib/modules/{member,voucher,reward,stamp,point,giftcard,coupon}/**` ตามที่ M5a เคยแตะ) · ทุกข้อที่แตะเงิน/สิทธิ์ต้อง ข้อสอบก่อน + ผู้ตรวจอิสระ

| คำสั่ง | ต้องแก้/ใส่ก่อนเปิด | ใคร |
|---|---|---|
| `wallet.get` (เปิดแล้ว) | 🔴 กรองคูปองเฉพาะคนออกจากกระเป๋า (`listWalletCoupons` `wallet.ts:389`: เติม `perMemberCode:false` / ใช้ `saveToWallet`) — เปลี่ยนที่บริการ กระทบแท็บเว็บ+`me.wallet` (เป็นการแก้ข้อมูลรั่ว ไม่ใช่เปลี่ยนฟีเจอร์ → แจ้งเจ้าของครั้งเดียวตามกติกา WEB-BUGS) | สม (+แจ้งเจ้าของ) |
| `vouchers.forMember` | ตัวกรองปิดบังโค้ด + คีย์ `member.promo.read` (B1-R3) · ตัดสินว่าอิง "หน้า voucher" หรือ "แท็บกระเป๋า" | ฐาน (B1-R3) + สม (ตัดสิน) |
| `vouchers.validate` | `guard: visibleMember` (customerId ใน body) · แยกข้อความ "ไม่พบ/ของคนอื่น" ให้เท่ากัน · ถังกันเดา | สม |
| `vouchers.redeem` | **ไม่เปิดในแอป** (ข้อ 2) · ถ้าเจ้าของสั่งเปิดตาม Q1-B: ต้องตรวจหมดอายุ/สาขา/ชนิดใบ/สิทธิ์ผู้ใช้ในบริการ + บังคับ `reason` + ชั้น 4 + ไม่รับ `discountSatang` จากผู้เรียก | สม |
| `vouchers.release` | ผูกกับ void บิล: ตรวจบิล `VOIDED` · ตรวจสาขา · ชั้น 4 | สม |
| `vouchers.issue` | ตัดโค้ดออกจากคำตอบ (`filter`) · บังคับ `origin: MANUAL` · ห้าม `originRef`/`notify` หรือใส่ตามกรณี · `precondition` เพดานแสดงชัด · แยก 2 รูปคำตอบ (รออนุมัติ) | สม |
| `vouchers.cancel` | `guard` เจ้าของใบ visible (service ไม่ตรวจ `voucher/service.ts:1088`) · ชั้น 4 + จอถามยืนยัน · ไม่มีปุ่มเว็บ → เกณฑ์ "ไม่มีปุ่มเว็บ" | สม |
| `wallet.quote` | `can` ตรงเว็บ · ตัดช่อง `choices.giftCard` (หรือ `fields: {…}` ปิด) · จอมีตะกร้าจากไหน (ข้อ 1.B) | สม (+ฐานถ้าต้องตัดช่อง nested) |
| `wallet.apply` | **ปิดถาวรในแอป** — ยังไม่ปรับยอด `PosSale` · ฐานตั้ง S2 อยู่แล้ว | — |
| `coupons.*` (สมาชิก 7) | แก้คีย์ M3 · บริการ `issuePerMember` ตรวจสมาชิกมีจริง+มองเห็น (ตอนนี้ไม่ตรวจ) · โค้ดสุ่มเปลี่ยนเป็น crypto (W19) · **ไม่ผูกเจ้าของ** (ต้อง migration → ฐาน/Q3) · `coupons.list activeOnly=false` (W18) | สม (ยกเว้น schema → ฐาน) |
| คูปองทางตรง (6) | ทางเข้าแอปของโมดูล `coupon` (`COUPON_OPS` ในตาราง) + ชั้น + tool (`coupon_*` ที่มี/ไม่มี) | ฐาน |
| `rewards.list` | `can` + (ตัดรางวัลปิด/ซ่อนจากลูกค้า ฝั่งจอ) | สม |
| `rewards.redeem` | **deadlock (ข้อ 3.3)** · `guard: visibleMember` · ตรวจสถานะสมาชิก · โควตา/เดือนย้ายเข้าธุรกรรม · สิทธิ์ที่เข้มกว่า `loyalty.read` (Q4) · `filter` คำตอบ (`qrCode`/`code` เฉพาะผู้มี `fulfil` หรือผู้แลกตาม Q4) · ชั้น 3 + tool มีแล้ว | สม |
| `rewards.fulfil/cancel` (เปิดแล้ว) | ห้ามเปลี่ยนแปลง — ข้อ 3 ไม่แตะ แต่แลก-ยกเลิกใช้ `applyRefund` ที่แก้ลำดับล็อก | สม |
| `giftcards.list` | `filter` ตัด `number`/`accountingDocId` · กรองสาขา (ชื่อผู้ซื้อ/เจ้าของ) หรือยอมรับระดับร้านตามเว็บ · `can` ตรงเว็บ (เข้มกว่า/เท่า) · ชั้น 1 + tool (ยังไม่มี) | สม |
| `giftcards.balance` | `rate: report` กันเดาเลข · ตัด `ownerCustomerId` ถ้าไม่ใช้ · เลขใน path (ข้อ 4.4) | สม (+ฐานถ้าเพิ่ม op `id`) |
| `giftcards.sell` | แก้ `recipient.contact` (`phone` ↔ `line/email`) · `payMethods` ตัด `DEPOSIT/ROOM_CHARGE` (บริการไม่รับ) · `guard` ผู้ซื้อ/ผู้รับ visible + `assertOwnUnit(unitId)` · ห้ามเก็บ PIN ในตัวเรียกกลาง (ฐาน B5) · จอแสดง PIN ครั้งเดียว · เล่นซ้ำ `pin:null` · ต้องผูกระบบ POS ก่อน (`ctx.posSystemId` `service.ts:700`) | สม + ฐาน (B5) |
| `giftcards.reload` | `guard` `assertOwnUnit` · แก้ `payMethods` เหมือน sell · ไม่ใช่ปุ่มเว็บ → เกณฑ์ "ไม่มีปุ่มเว็บ" | สม |
| `giftcards.use` | **ไม่เปิดในแอป** จน Q2 · ถ้าเปิด: ตรวจ `saleId` มีจริง+ของสาขา+ไม่ใช่ POS (ซ้ำรายได้) | สม |
| `giftcards.transfer` `suspend` | `can: [member.giftcard.manage]` · ตรวจสาขา · คีย์ audit ใช้ `Date.now()` (ไม่กันซ้ำ) · ไม่มีปุ่มเว็บ → "เมนู ⋯ ระบุไว้แต่ยังไม่ทำ" ตามที่ผู้คุมสั่ง | — (ชุดหลัง) |
| ทุกคำสั่งชั้น 3/4 ใหม่ | ใส่ชั้นเป็นคอมเมนต์ในตาราง (แบบ M5a) → ฐาน B2 ย้ายเป็นประกาศ · ชื่อเครื่องมือยื่นผ่าน `REQUESTS.md` (เดียวกับ M5a รอบ 2) | สม → ฐาน |

ช่องว่างของ tool MCP (CONTRACT ข้อ 1: ทุกปุ่ม = op + tool): **ไม่มีเครื่องมือ**: `vouchers.validate/redeem/release` (เหตุผล `checkout` — ต้องเปลี่ยนเหตุผลถ้าแอปมีปุ่มใช้) · `giftcards.list/use/reload/transfer/suspend/settings.get` (เหตุผล `giftcard_lane`) · `coupons.issuePerMember/saveToWallet` (`dup_voucher_issue`) · คูปองทางตรง 6 ตัว (ไม่มีไฟล์ coverage ของโมดูล `coupon` ใน worktree นี้) · **มี**: `member_vouchers_of_member` `member_vouchers_issue` `member_voucher_cancel` `member_wallet` `member_wallet_quote` `member_rewards_list` `member_rewards_redeem` `member_giftcards_sell` `member_giftcard_balance` `member_giftcards_settings_set` `member_giftcards_prereg_vat` · ชื่อใหม่ที่ต้องยื่นถ้าตัดสิน "ทำ": ไม่แนะนำให้ยื่นชื่อสำหรับ `use/redeem/release` (เป็นข้อเสนอชั้น 3/4 ที่ MCP ไม่ควรสั่ง ตราบที่ทางถูกต้องคือหน้าขาย)

---

## 6. ข้อเสนอขอบเขตจอชุดที่สอง (2 ระยะ)

### ระยะ ก — ทำได้ทันที (ไม่รอฐาน ไม่รอเจ้าของ ยกเว้นข้อ ก0)
- **ก0 (ก่อนอื่น):** แก้คูปองเฉพาะคนรั่วใน `getWallet` + แจ้งเจ้าของ (ข้อ 0.3) — จอ "สิทธิ์ที่ใช้ได้" ใช้ `wallet.get` ตัวเดียวกัน
- **ก1 จอ "สิทธิ์ที่ใช้ได้" (ดูอย่างเดียว):** ใช้ `wallet.get` (เปิดแล้ว) · แถวละ 3 ชิ้น (ชื่อ · เงื่อนไข/หมดอายุ · ป้ายสถานะ) · แผ่นรายละเอียด + ข้อความ "ใช้ที่หน้าขายตอนคิดเงิน" แทนปุ่ม "ใช้เลย" · ไม่มีคำสั่งใหม่ · ปุ่มหลักของแผ่น = ปิด/ไปหน้าขาย (ขึ้นกับ Q1) — **ต้องให้เจ้าของเห็นแบบที่เปลี่ยน** (จอแรกใหม่หนึ่งใบ)
- **ก2 "แลกรางวัล" (พนักงานแลกให้ลูกค้า):** `rewards.list` + `rewards.redeem` + (แผ่นผลมี QR/รหัส) · ต้องทำก่อน: แก้ลำดับล็อก (ข้อ 3.3) · guard · filter · ข้อสอบ + ผู้ตรวจอิสระ · มีปุ่มรอง "ส่งมอบเลย" ต่อท้ายถ้าลูกค้ายืนอยู่ (ใช้ `rewards.fulfil` ที่เปิดแล้ว — ต้องมีสิทธิ์ `fulfil` ตามที่คีย์เดียวกัน)
- **ก3 บัตรของขวัญ:** **ขาย** (`giftcards.sell`) · **เติม** (`giftcards.reload` เมื่อร้านเปิดเติมได้) · **ดูยอด** (`giftcards.balance` พิมพ์เลขบัตร) · จอผลขายแสดง PIN ครั้งเดียว · เตรียมกับตัวเรียกกลาง (B5) เรื่องห้ามเก็บคำตอบ
- **ก4 (ไม่ใช่จอ):** ชั้น/ชื่อเครื่องมือยื่น REQUESTS ตามแบบ M5a รอบ 2 · เติมแถวตาราง `open` + `guard`/`filter`/`can` + ข้อสอบ `qc-member-m5b`
- **ก5 แก้ `runAuto`** (`catch` แยกชนิด) พร้อมข้อสอบ — แยกใบ ไม่บล็อกจอ

ไม่ทำในระยะ ก (แม้เป็นตัวที่ผู้คุมระบุ): `vouchers.redeem/release` · `giftcards.use` · `wallet.apply` · `giftcards.transfer/suspend/settings` (ระบุในแบบแต่ไม่สร้างจอ) · `coupons.*`

### ระยะ ข — ต้องรอฐานหรือรอการตัดสิน
- **ข1** ใช้ voucher/คูปองที่เคาน์เตอร์ — ตาม Q1
- **ข2** ตัดยอดบัตรของขวัญ — ตาม Q2
- **ข3** voucher ของสมาชิกรายคน (รายการใบ + โค้ดปิดบัง) — รอ B1-R3 (`vouchers.forMember`) หรือใช้ `wallet.get` ที่ไม่มีโค้ดไปก่อน (ก1)
- **ข4** ออก/ยกเลิก voucher (`vouchers.issue/cancel`) — จอแยกในเมนู ⋯ ตามแบบจอ 8 · issue ไม่ต้องรอฐาน (ทำได้ในระยะ ก ถ้าเจ้าของอยากได้เร็ว: เสนอย้ายไประยะ ก เมื่อทำ `filter` ตัดโค้ดแล้ว) · cancel ต้องจอถามยืนยัน
- **ข5** คูปอง (list/validate/สร้าง/เฉพาะคน) — รอฐานเพิ่มโมดูล `coupon` ในทางเข้าแอป + แก้คีย์ M3 + (เฉพาะคน) ตัดสินเรื่องเจ้าของโค้ด (Q3)
- **ข6** ตั้งค่า/โอน/ระงับ/VAT ก่อนจด — ชุดหลังบ้าน (☰) ภายหลัง · ต้องการเกณฑ์ "ไม่มีปุ่มเว็บ" + ผู้ตรวจสิทธิ์

### คำถามให้เจ้าของ/ผู้คุมตัดสิน
**Q1 (เจ้าของ) — ปุ่ม "ใช้เลย" ของ voucher/คูปอง ในแอป**
- A ◀ ผมแนะนำ: ไม่ทำ "ใช้เลย" — แสดง "ใช้ที่หน้าขาย" + (ถ้าต้องการ) "คิดส่วนลดให้ดู" ด้วย `wallet.quote` จากยอดบิลที่พิมพ์ · **ผล:** ปลอดภัย ไม่ต้องแก้เงิน/สิทธิ์ · แบบจอ 2/4 ต้องแก้ · "ลูกค้าใช้คูปอง/voucher 3 แตะ" ไม่เป็นจริง
- B ทำ "ใช้ที่เคาน์เตอร์ ไม่มีบิล" เฉพาะ voucher แถม (`FREE_ITEM/FREE_SERVICE`) บังคับระบุเหตุผล ชั้น 4 · **ผล:** ตรงแบบ แต่ตัดเลยไม่เกิดบิล/ส่วนลดให้ตรวจ — ใบถูกใช้โดยไม่มีหลักฐานการให้ของ · ต้องเขียนใหม่ใน `voucher.redeem` (ตรวจหมดอายุ/สาขา/ชนิด) + ผู้ตรวจอิสระ · ไม่ครอบ FIXED/PERCENT/คูปอง
- C แอปเปิดบิล POS ให้ลูกค้าแล้วใช้สิทธิ์ในบิลนั้น · **ผล:** ถูกต้องที่สุด แต่ POS อยู่นอกขอบเขตโครงการ (CONTRACT ข้อ 2) และต้องรอทีม POS

**Q2 (เจ้าของ) — "ตัดยอดบัตรของขวัญ" ที่เคาน์เตอร์**
- A ◀ ไม่ทำในแอป (ตัดเป็นแถวชำระที่หน้าขายเท่านั้น) · **ผล:** เงิน/ภาษี/รายได้ไม่เพี้ยน · แบบจอ 4 ตัด "ช่องยอดที่จะตัด" ออก
- B ทำ `giftcards.use` แบบผูก `saleId` ของบิล POS ที่ปิดแล้ว/ยังไม่ชำระ · **ผล:** ซ้ำกับแถวชำระ → รายได้/ภาษีซ้ำ (ห้ามแล้วใน `wallet.ts:779` สำหรับบิลของ SHARK POS) ⇒ ไม่ใช้ได้กับบิลของ POS เรา
- C ทำแบบ "แลกบริการโดยไม่มีบิล" + เอกสารรับรองรายได้ใหม่ · **ผล:** ต้องออกแบบบัญชี/ภาษี (ปรึกษา `shark-thai-law`/นักบัญชี) ไม่ใช่งานชุดนี้

**Q3 (เจ้าของ/ฐาน) — คูปองเฉพาะคน "ของใคร"** — ตอนนี้โค้ดเป็น bearer ไม่มีเจ้าของ
- A ◀ ใส่คอลัมน์เจ้าของ (migration เพิ่มอย่างเดียว) + ตรวจเจ้าของตอน `validate/redeem` + โชว์ในกระเป๋าของเจ้าของเท่านั้น · **ผล:** ใช้ได้ตามชื่อ "เฉพาะคน" · งาน schema ของฐาน + แก้ POS ตอน redeem (กระทบ prod)
- B ยอมเป็นโค้ดลับที่ส่งให้ลูกค้า (แบบวันนี้) แต่ต้องไม่โผล่ในกระเป๋าทุกคน + สุ่มด้วย crypto · **ผล:** แก้ได้ในเขตสมาชิก ไม่มี migration · ใครได้โค้ดต่อก็ใช้ได้

**Q4 (ผู้คุม) — ใครแลกรางวัลให้ลูกค้าได้ และใครเห็นรหัสรับของ**
- A ◀ ต้องมี `member.loyalty.fulfil` (คนที่ยืนจ่ายของ) · ผู้แลกเห็น `code`/`qrCode` · **ผล:** ตรงงานหน้าร้าน · พนักงานที่แค่ "ดูรางวัล" แลกให้ไม่ได้ (เข้มกว่าเว็บ v2 ที่ใช้ `loyalty.read`)
- B คงตามเว็บ v2 `loyalty.read` · **ผล:** คนที่เห็นแต้มก็ตัดแต้ม/ตราของลูกค้าได้ — M3-RISK-TIERS ข้อ 5 ชี้เป็นช่องโหว่ · รหัสรับของตกถึงคนไม่มีสิทธิ์ส่งมอบ ขัดข้อ ก. ของ M5a
- C คีย์ใหม่ `member.loyalty.redeem` (ต้องไปทะเบียนสิทธิ์ของฐาน)

**Q5 (ผู้คุม) — รายการบัตรของขวัญและเลขเต็ม** · A ◀ `giftcards.list` ตัด `number` ปิดเป็น `numberMasked` + เพิ่มคำสั่งอ้างด้วย `id` (op ใหม่ ผ่านฐาน/ตาราง) ให้จอทำงานต่อด้วย id · B ไม่ทำรายการ จอบัตรมีแค่ "ค้นด้วยเลข" (ยอด/เติม) · **ผล:** A ใช้บัตรจากรายการได้ แต่เพิ่ม op · B เร็วแต่ต้องพิมพ์เลขทุกครั้ง

**Q6 (ผู้คุม) — ขอบเขตแก้ deadlock/`runAuto`** — ยืนยันให้แก้ในใบเดียวกับก2 (เขตสมาชิก: `reward/v2.ts` `stamp/service.ts`) และ `runAuto` ตามข้อ 3.4 (โยนต่อเฉพาะข้อผิดของฐาน) · **ผล:** ตราจากบิลที่แพ้จะถูกลองใหม่โดย outbox แทนที่จะหาย · ความเสี่ยง: ใบผิดเงื่อนไขถาวรที่ถูกจัดเป็นข้อผิดของฐานโดยพลาดจะทำให้ outbox วนไม่จบ ⇒ ต้องมีข้อสอบ "ใบไม่เข้าเกณฑ์ไม่ทำให้ outbox ค้าง"

**Q7 (ผู้คุม) — เกณฑ์ "op ที่เว็บไม่มีปุ่ม"** สำหรับ `rewards.redeem` `giftcards.reload/transfer/suspend/use` `vouchers.cancel/redeem/release` — จะใช้เกณฑ์ข้อ 8.1 (เสนอเกณฑ์สิทธิ์ในแบบที่ส่งเจ้าของ + ชั้นสูงกว่าเมื่อไม่แน่ใจ + ข้อสอบก่อน + ผู้ตรวจอิสระ) ทุกตัว หรือแตกเป็นชุดย่อย? · แนะนำ: ทำเฉพาะ `rewards.redeem` `giftcards.sell/reload/balance` ในระยะ ก ที่เหลือชุดหลัง

---

## 7. ลำดับงานย่อยที่แนะนำ (ถ้าผู้คุมออกใบ)
1. (สม) ก0 แก้กระเป๋ารั่ว + ข้อสอบ + แจ้งเจ้าของ
2. (สม · Opus) ก2 + deadlock + `runAuto` — ข้อสอบพร้อมกันก่อน → แก้ลำดับ → ผู้ตรวจอิสระ
3. (สม) ก3 บัตรของขวัญ (`sell` `reload` `balance`) + ฟิกซ์ `contact`/`payMethods`/guard + ข้อสอบ + ผู้ตรวจ
4. (สม) จอ ก1 + แผ่นแลกรางวัล + แผ่นบัตรของขวัญ ตามแบบที่เจ้าของเห็นรอบใหม่ (ภาพคู่แบบ|จอจริง)
5. (ฐาน) ตัวเรียกกลางไม่เก็บคำตอบ `giftcards.sell` · ทางเข้าแอปของโมดูล `coupon` · B1-R3

## 8. ที่ไม่ชัด / ไม่ได้ตรวจ (ห้ามถือเป็นข้อเท็จจริง)
- ไม่ได้รันอะไรเลย (ข้อสอบ/ชนิด/ฐานข้อมูล) · ข้อ 0.3 (กระเป๋ารั่วคูปองเฉพาะคน) และ `contact`/`payMethods` ของ `giftcards.sell` อ่านจากโค้ดเท่านั้น — ควรมีข้อสอบยืนยันเป็นข้อแรกของใบ
- deadlock: ยืนยันจากกราฟล็อกในโค้ด · ไม่ได้ตรวจว่า `resolvePointSystemId` ของ reward กับ stamp ชี้ระบบแต้มเดียวกันในร้านที่มีหลายสาขา (ปกติใช่ ตามโค้ด `reward/v2.ts` ใช้ `ctx.pointSystemId`)
- `voucher.issue` กุญแจกันซ้ำจาก `originRef`: อ่านจากคอมเมนต์ `voucher-actions.ts:70-73` ไม่ได้ไล่ `writeVouchers` ครบ
- โรงแรม/จอง: นับการใช้คูปอง/voucher ที่ไหน — ไม่ได้ไล่ (พบแค่ `hotel-web.ts:562` validate)
- `Idempotency-Key` ของแกน: ไม่ได้อ่าน `idempotency.ts` ทั้งไฟล์ (เห็นเฉพาะ `replaySecrets` และหัวไฟล์)
- เว็บ `RewardsCatalog`/หน้า `reward/redeem`: ไม่ได้เปิดดู (อ้างจากไฟล์ `ui.tsx` + `actions/systems.ts`)
- ไม่ได้เปิดสาขา `session/native-base` เต็มเพื่อตรวจว่า B1-R3 ลงหรือยัง — ดูเฉพาะตาราง member (`9124e5cdc` ยังปิด `vouchers.forMember`)
- ไม่ได้ตรวจ `points.*` `stamps.*` ที่ไม่เกี่ยวกับสามจอ · `rewards.fulfil/cancel` ที่เปิดแล้ว (อ้าง M5A)
