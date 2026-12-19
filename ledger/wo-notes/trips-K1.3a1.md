# wo-notes — TRIPS K1.3 a1 (ผู้สร้าง · ระดับเต็ม) · 19 ธ.ค. 2569

- ทรี `/root/projects/shark-trips-l4` · สาขา `wip/trips-k1.3` จาก @c09895604 · ใบ `ledger/trips-briefs/K1.3-current.md` (ร่าง 2) · ข้อสอบ `scripts/qc-trips-k1.3a1.mts` (ไม่แก้)
- ไม่มี migration · ไม่แตะ `src/app/**` `src/components/**` `prisma/**` โมดูล pos/trips/agency/liveaboard · `src/lib/payment/**` (import `promptpayQrFor` อย่างเดียว)

## ไฟล์ที่แตะ
| ไฟล์ | อะไร |
|---|---|
| `src/lib/core/settings/defs/ticket.ts` | +2 แถวท้าย: `ticket.sell.onlineEnabled` (bool · U_P · false · กลุ่ม sell ⇒ MONEY) · `ticket.sell.slipEnabled` (bool · U · false) |
| `src/lib/modules/ticket/sellable-impl.ts` (si) | `sellerGate` (hold/confirm) + `onlineGate` (สวิตช์ UNIT+PRODUCT ก่อนธุรกรรม) · PUBLIC ไม่สน `ctx.now` · `storedKey` `pu:`+sha(clientKey)+`:`+key · `capKeyHash` sha(`ticket-holdcap:pu:`+clientKey) · `HoldRowLite.capKeyHash` · `publicHoldTx` (เพดาน 1 hold/เครื่อง/รอบ ⇒ ปล่อยเดิม `public.rehold`) · MAX_QTY 20 · confirm: capKey+กลุ่มก่อน `replayConfirm` · ชื่อแทน "ผู้ซื้อออนไลน์" · เบอร์ 9–15 หลัก (เก็บตัวเลขล้วน) · partyId/lineUserId ⇒ VALIDATION · ไม่ผูก Party ตอน confirm · cancel/reserveInTx/finalizeInTx ยัง `staffOnly` |
| `src/lib/modules/ticket/service.ts` (svc) | `markPaid(ctx, id, out?, opts?)` tender PROMPTPAY + `shiftId:null` · `convertPaidHoldTx` · `publicOriginOf` · `markPaidAs` ส่ง PROMPTPAY เมื่อต้นทาง PUBLIC · `payViaMarkPaid(c,id,opts?)` · `cancelOrderCore` + `holdReason` · `cancelPendingOrderByBuyer` (+ `PUBLIC_CANCEL_REASON`) |
| «`src/lib/modules/ticket/public-buy.ts`» | `publicEventsOf` · `publicOrderOf` · `ticketPaymentIntent` · `releasePublicHold` · `cancelPublicOrder` (ไม่ throw · tenantDb เท่านั้น) |
| `src/lib/modules/ticket/index.ts` | export 5 ฟังก์ชัน + ชนิด + `MarkPaidOpts` |
| q (quota.ts) | ไม่แตะ — ตัวช่วยที่ใช้ export อยู่แล้วทั้งหมด |

## ลำดับล็อก (ตรงกับตัวกวาด q:642–690 + K1.2 a4)
- hold PUBLIC (`publicHoldTx`): อ่าน hold ACTIVE ของเครื่องในรอบนี้ (ไม่ล็อก ก่อนธุรกรรม) → **1a** รอบ → `ensureStarRowsTx(ยูเนียนประเภท)` → **1b** `lockQuotaRowsTx(ยูเนียนประเภท, ยูเนียนกลุ่มเดิม+ใหม่)` คำสั่งเดียวเรียง id → **1b′** `lockTypesTx` (FOR SHARE) → อ่านซ้ำใต้ 1a (ผูกออเดอร์ ⇒ HOLD_LIMIT · นอกยูเนียน ⇒ BUSY) → ตรวจขายได้ → 2a CAS ปล่อยเดิม + RELEASE held → HOLD ของใหม่ → INSERT · ไม่แตะแถวออเดอร์
- `convertPaidHoldTx`: 1a → ensureStar → 1b (กลุ่มของ hold) → 1b′ FOR SHARE → `UPDATE TicketHold … CONVERTED WHERE status='ACTIVE' AND EXISTS(order PAID)` → `applyHoldLinesTx CONVERT` · ไม่ล็อกแถวออเดอร์ (EXISTS อ่านเฉย ๆ)
- `releasePublicHold`: 1a → ensureStar → 1b → 1b′ → CAS (ACTIVE ∧ orderId NULL ∧ capKey) → RELEASE
- `cancelPublicOrder` = `cancelOrderInTx` เดิม (onlyPending · lock_timeout 5s)

## จุดที่เบี่ยง/ตัดสินเอง (ใบไม่ระบุ หรือทำต่างเล็กน้อย)
1. **MAX_QTY ตรวจก่อนธุรกรรม** (ใบเขียน "เพดาน ใต้ 1a · ตรวจหลัง 1a") — จำนวนตั๋วเป็นข้อมูลคำขอล้วน ไม่ขึ้นกับสถานะ ⇒ ปฏิเสธก่อนขอล็อก (ไม่ถือ 1a ให้คำขอเสีย) · เพดาน hold/เครื่อง ตรวจใต้ 1a ตามใบ
2. สวิตช์ของ hold อ่านจาก `quote.lines[0].productId` ก่อนผลซ้ำ (idempotent replay) — สวิตช์ปิดแล้ว ⇒ ผลซ้ำก็ FORBIDDEN · บรรทัดเดียวบังคับด้วย ONE_LINE_ONLY อยู่แล้ว
3. confirm PUBLIC: ลำดับ = รูปคำขอ/เบอร์ → hold → capKey+กลุ่ม (HOLD_NOT_FOUND) → สวิตช์ (FORBIDDEN) → `replayConfirm` · เบอร์เก็บเป็นตัวเลขล้วน (STAFF เก็บดิบเหมือนเดิม) · อีเมลรับในรูปแต่ไม่เก็บ (ไม่มีคอลัมน์)
4. `releasePublicHold`: hold ไม่ ACTIVE (และไม่มีออเดอร์) ⇒ `STATE_CONFLICT {status}` (ใบไม่ระบุ) · ไม่ต้องเปิดสวิตช์ (ปล่อยที่ได้เสมอ)
5. `cancelPublicOrder`: ยกเลิกไปแล้ว ⇒ `STATE_CONFLICT {status:"CANCELLED"}` (ใบระบุเฉพาะ PAID) · lock timeout ⇒ `BUSY`
6. `cancelReason` SELF ต้องมีเครื่องหมาย ⇒ `cancelOrderCore` รับ `holdReason` (ค่าเริ่ม "CANCELLED" เดิม) · ทางลูกค้าใช้ `public.cancel` ลง `TicketHold.releasedReason` · ลำดับเหตุ: อีเวนต์/รอบ CANCELLED → SELF → hold EXPIRED → SHOP
7. `source`: ช่องทาง hold ∈ WEB/LIFF/EMBED **และ** คีย์ `pu:` ⇒ ช่องทางนั้น · อื่น (รวม STAFF ถือช่องทาง WEB และออเดอร์หน้าเดิมไม่มี hold) ⇒ STAFF (ใบ: "จาก hold.channel" — เพิ่มเงื่อนไข pu: ให้ตรงกับนิยามต้นทาง PUBLIC ของ markPaidAs)
8. `publicEventsOf` ไม่กรองตามสวิตช์ `onlineEnabled` ชั้น PRODUCT (ใบไม่สั่ง · a2 ตรวจสวิตช์หน่วยที่ด่าน) ⇒ อีเวนต์ที่ปิดเฉพาะตัวยังแสดง แล้วถือได้ FORBIDDEN — หนี้ให้ a2/b1 ตัดสิน · ซ่อนอีเวนต์ที่ไม่มีประเภท active · K2 อ่านต่ออีเวนต์ (UNIT+PRODUCT)
9. `ticketPaymentIntent`: ออเดอร์ไม่มี hold (หน้าเดิม) ⇒ `TOO_LATE` · รหัสปฏิเสธอื่นของ `promptpayQrFor` ⇒ `VALIDATION {reason}`
10. ผูก Party ของออเดอร์ PUBLIC: ทำใน `afterPaid` ของ markPaid (ทางไม่ผูก POS · POS สำเร็จ · POS โยนแต่มีบิล) — ไม่ทำเมื่อถอยเป็น PENDING
11. `convertPaidHoldTx` ใช้ `E_TX_OPTS` + `lock_timeout 5s` · ล้มทุกชนิด ⇒ `logOps ERROR` (ไม่ throw)

## OC-3 "POS โยนแต่มีบิลแล้ว" — เส้นทางโค้ดให้ผู้ตรวจไล่ (svc `markPaid`)
1. claim PENDING→PAID + outbox ในธุรกรรมเดียว (เดิม) ⇒ `out.claimed = true`
2. `afterPaid` = `convertPaidHoldTx` แล้ว (ต้นทาง PUBLIC) ผูก Party — **นิยามไว้ แต่ยังไม่เรียก**
3. หน่วยผูก POS ∧ ยอด > 0 ⇒ `pos.createSale(...)` ใน `try`
4. `catch (e)`: `pos.saleStatusByKey(tenant, "ticket-sale-<id>")`
   - `=== null` (ไม่มีบิล) ⇒ ถอย PAID→PENDING (เดิม) · `out.claimed=false` เมื่อถอยจริง · **ไม่เรียก afterPaid** ⇒ hold ยัง ACTIVE (G-8 · M-5)
   - **มีบิลแล้ว (สถานะใดก็ตาม)** ⇒ `await afterPaid()` ⇒ `convertPaidHoldTx` ตัดสินด้วย CAS `status='ACTIVE' AND EXISTS(order PAID)` — ออเดอร์ยัง PAID (ไม่มีใครถอย เพราะถอยเฉพาะเมื่อไม่มีบิล) ⇒ CONVERTED · ถ้ามียกเลิกแทรก (ปล่อย hold ไปแล้ว/ออเดอร์ CANCELLED) ⇒ 0 แถว no-op · `convertPaidHoldTx` ไม่ throw (logOps) ⇒ จากนั้น `throw e` เดิม (ผู้เรียก/markPaidAs ตัดสินด้วย `resolvePaymentOutcome` เหมือนเดิม → UNCERTAIN/PAID)
5. ไม่ล้ม ⇒ ตรวจยกเลิกแทรก/void บิล (เดิม) ⇒ `await afterPaid()` ท้ายฟังก์ชัน (ทางไม่ผูก POS ก็มาถึงบรรทัดนี้ตรง ๆ)
- ข้อสังเกต: กรณี void บิลล้มแล้ว rethrow (บรรทัด `if (saleStatusByKey !== "VOIDED") throw e`) ไม่เรียก afterPaid — ออเดอร์ไม่ PAID แล้ว (ยกเลิกแทรก) ⇒ CAS จะ no-op อยู่ดี · hold อยู่ในมือของการยกเลิก
- ไม่มีข้อสอบ (ฉีด POS ล้มหลังบิลโดยไม่แตะ POS ยาก — OC-3 ของผู้เขียนข้อสอบ)

## ผู้เรียก markPaid (grep `markPaid(`) — ยืนยัน CASH เดิม
- `src/lib/ai/proposals.ts:1377` `ticketSvc.markPaid(ctx, id)` ไม่มี opts ⇒ CASH ไม่ส่ง shiftId (G-4)
- svc `payViaMarkPaid` ← `payAndSettle` (sellAtCounterAs) ไม่มี opts ⇒ เรียกรูปเดิม `markPaid(c, id, out)` (G-1) · ← `markPaidAs`: opts เฉพาะเมื่อ `publicOriginOf` (hold WEB/LIFF/EMBED ∧ `pu:%`) (M-3 · G-3)
- `src/app/**` เรียก `markPaidAction` → `markPaidAs` (ไม่แตะ)

## ผลตรวจ (รันจริงบนฐาน QC trips · โค้ด @7ce0f0bc8)
- typecheck ไฟล์ที่แตะ (tsconfig ชั่วคราว · มีตัวควบคุมบวก: ไฟล์ผิดจงใจ ⇒ TS2322 rc=2) ⇒ 0 error · ลบ tsconfig ชั่วคราวแล้ว
- typecheck เต็ม `NODE_OPTIONS=--max-old-space-size=12000 ISO_MEM=14000M bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm typecheck` ⇒ rc=0 · 0 error
- `qc-trips-k1.3a1` เต็มชุด: `{"total":63,"passed":61,"notBuilt":[],"failed":["S-1","S-2"],"skipped":[]}` — **2 ข้อล้มเพราะลำดับข้อในข้อสอบ (ต้อง ORACLE-EDIT)**:
  - S-1 ตรวจค่าเริ่มของ `onlineEnabled` บนหน่วย `uA` แต่ G-10 (รันก่อน) เรียก `onlineOn(uA)` เมื่อสร้างแล้ว ⇒ ได้ `[true,false]` เสมอหลังสร้าง
  - S-2 ตรวจ "ไม่มี hold บนหน่วย uPos ทั้งหน่วย" แต่ G-3 (12 hold STAFF) + G-4 (1) สร้าง hold บน uPos ก่อน ⇒ ได้ 13 เสมอ (ส่วนรหัส FORBIDDEN PUBLIC_NOT_ENABLED ผ่าน)
  - หลักฐานว่าโค้ดผ่านเมื่อไม่มีผลข้างเคียงของ G: `env K13_ONLY=S` ⇒ `{"total":63,"passed":10,"failed":[]}` (PC 5 + S-1..S-5 เขียว)
  - ข้อเสนอ ORACLE-EDIT (ผู้คุม/ผู้เขียนข้อสอบ): S-1 ใช้หน่วยที่ไม่มีใครเปิด (เช่น `uSh` หรือ `uB`) · S-2 นับ hold เฉพาะอีเวนต์ S2 (`sessionId = ev.s`) แทนทั้งหน่วย
- เพื่อนบ้าน:
  - `qc-trips-k1.2h` 10/11 (H-6 SKIP เดิม "รอผู้คุม") · `qc-trips-k1.2a4` 19/19 · `qc-trips-k1.2a3-0` 48/48 · `qc-trips-k1.2a2` 57/57 · `qc-ticket-money` 6/6 · `qc-ticket-public` 24/24 · `qc-ticket-cancel` 10/10 · `qc-trips-t1.6` 125/125 · `qc-trips-a1.1` 125/125 · `pnpm fitness` 73/73
  - **`qc-trips-k1.2a3` 54/55 — R-1** ตรึง `listDefs("ticket").length === 17` · ใบสั่งเพิ่ม 2 คีย์ ⇒ 19 (ต้อง ORACLE-EDIT 17→19)
  - **`qc-trips-k1.1` 126/129** — E-1 (รายชื่อคีย์ 17) · R2-13 (ทุกคีย์ต้องมีค่าทดสอบต่อชั้น — สองคีย์ใหม่ไม่มีในตารางข้อสอบ) ⇒ ORACLE-EDIT เพิ่มคีย์ · **BL-3** ตรึง "หลัง markPaid hold ยัง ACTIVE (ตัวกวาดแปลงทีหลัง)" — ขัดกับใบ K1.3 §3.4 B1 ที่สั่งแปลงทันทีหลังจบบล็อก POS (ข้อสอบใหม่ M-4 ตรึงกลับด้าน) ⇒ ORACLE-EDIT: หลัง markPaid ต้อง `["PAID","CONVERTED",…sold+2 held 0]` และตัวกวาด `converted` = 0 (ไม่ใช่ ≥ 1)
- ตัวกลายพันธุ์ (ใส่ → รันข้อที่ระบุด้วย `K13_ONLY` → `git checkout` คืน · ทรีสะอาดหลังจบ):
  | ตัว | ใส่อะไร | ผล |
  |---|---|---|
  | MU-1 | `convertPaidHoldTx` ทันทีหลัง claim (ก่อน POS) | 🔴 G-8 M-5 |
  | MU-2 | tender PROMPTPAY เมื่อ `order.channel === "ONLINE"` | 🔴 G-2 G-3 G-4 |
  | MU-4 | confirm ไม่ตรวจ capKey/กลุ่ม | 🔴 P-10 |
  | ข้ามเพดาน (qty) | ตัดการตรวจ MAX_QTY | 🔴 P-4 |
  | MU-6 | ถือใหม่ไม่ปล่อยของเดิม | 🔴 P-5 |
  | MU-13 | สวิตช์ไม่ส่ง productId | 🔴 S-3 |
  | ไม่ตรวจสวิตช์ | `onlineGate` คืน null เสมอ | 🔴 S-2 S-3 S-5 |
  | MU-15 | ต้นทาง PUBLIC ไม่ดูคีย์ `pu:` | 🔴 M-3 |
  | MU-14 | ตัด `EXISTS(order PAID)` | 🟢 **รอด** (M-8 M-9 เขียว) — markPaid เรียก convert หลัง claim เสมอ ⇒ ต้องมียกเลิกแทรกระหว่าง claim กับ CAS พอดี · การจับต้องใช้ตัวกระตุ้นหน่วงหรือเรียก convert ตรง (เป็นฟังก์ชันภายใน) — หนี้ข้อสอบ
- 8/9 ตัวถูกจับ (ครบ 5 ตัวที่บังคับ)

## หนี้
- ORACLE-EDIT 5 ข้อ: k1.3a1 S-1 S-2 (ลำดับข้อ) · k1.2a3 R-1 · k1.1 E-1 R2-13 (จำนวนคีย์) · k1.1 BL-3 (พฤติกรรมแปลงทันทีตามใบ)
- MU-14 ไม่มีข้อจับ (ดูตาราง)
- `publicEventsOf` ไม่กรองสวิตช์ชั้น PRODUCT (ข้อ 8)
- `slip` คืน null (รอบ c) · email ไม่เก็บ · K14 ลบข้อมูลผู้ซื้อยังไม่มีงาน (OQ255)
- ทางเดิม `getPublicOrder`/`promptpayForOrder`/`publicEventIds` ยังอยู่ (ปลดรอบ b1 ตามใบ §3.5) · `qc-ticket-public` ยังเขียว (ไม่ตรึงสิ่งที่ a1 เปลี่ยน)

## ORACLE-EDIT 5 ข้อ (ผู้คุมอนุมัติ · commit 51ecbf525)
- k1.3a1 S-1 ตรวจค่าเริ่มบน `uSh` · S-2 นับ hold เฉพาะ `sessionId = ev.s` · k1.2a3 R-1 17→19 · k1.1 E-1 R2-13 +`onlineEnabled` (UNIT true · PRODUCT false) +`slipEnabled` (UNIT true) · k1.1 BL-3 หลัง markPaid = PAID/CONVERTED + ตัวกวาด `converted = 0` · ทุกจุดมีคอมเมนต์ `// ORACLE-EDIT K1.3 a1`
- ผลหลังแก้: k1.3a1 63/63 · k1.2a3 55/55 · k1.1 129/129

## รอบแก้ r1 (ผู้ตรวจโค้ดอิสระ · ผ่านมีเงื่อนไข)
| ข้อ | ทำอะไร | ที่ |
|---|---|---|
| M-1 | ผูก Party ของออเดอร์ต้นทาง PUBLIC **ทันทีหลัง claim ก่อน `createSale`** (`linkPublicPartyAfterClaim` · updateMany เงื่อนไข `status='PAID' ∧ partyId NULL`) แยกจากตัวแปลง hold | svc |
| m-2 | ทางที่ง่ายกว่า: จำ partyId ที่คำเรียกนี้ผูกเอง (`linkedParty`) แล้ว `unlinkPartyIfNotPaid` ล้างเมื่อออเดอร์ไม่ใช่ PAID (เงื่อนไข `partyId = ที่ผูกเอง ∧ status ≠ PAID`) ที่ 3 จุด: ถอยเป็น PENDING · ท้าย `afterPaid` (ยกเลิกแทรกระหว่าง claim–POS) · ก่อน rethrow ของ void ล้ม · **แถว Party ที่ `safeFindOrCreate` สร้างใหม่ยังอยู่** (ไม่ลบ Party กลาง — ใช้ร่วมระบบอื่น · ไม่ผูกกับออเดอร์ใดแล้ว) | svc |
| m-3 | ก้อนผูก Party ทั้งหมด (`publicOriginOf` + safeFindOrCreate + update) อยู่ใน try/catch ⇒ `logOps WARN` (id ล้วน) · ไม่ทับ error POS · ไม่ throw | svc |
| m-4 | `revertClaimIfHoldActive`: ธุรกรรม = `SELECT … FOR UPDATE OF h` (ล็อก hold 2a ก่อนออเดอร์ 2b แบบตัวกวาด) → `UPDATE … PENDING WHERE status='PAID' AND (holdId IS NULL OR EXISTS hold ACTIVE)` · 0 แถว ∧ ยัง PAID ⇒ `logOps ERROR` (orderId + คีย์บิล) และคง PAID ⇒ markPaidAs ได้ `PAYMENT_UNCERTAIN` (resolvePaymentOutcome: PAID + ผูก POS + ไม่มีบิล) · ออเดอร์ไม่มี hold ถอยได้เหมือนเดิม (H-7 · G-9 เขียว) | svc |
| m-5 | `holdExpiresAt` เฉพาะ `status='PENDING' ∧ hold ACTIVE` | public-buy |
| m-8 | ยอด ≤ 0 ⇒ `NO_PAYMENT_NEEDED` (หลังตรวจ PENDING ก่อนตรวจเวลา) | public-buy |
| m-10 | `cancelPublicOrder`: `sourceOf(o) === "STAFF"` ⇒ `NOT_FOUND` (รูปเดียวกับไม่พบ) | public-buy |
| D-1 | `PUBLIC_PAY_WINDOW_MIN = 30` (si · ไม่ใช่ค่าตั้ง) · CAS ของ confirm: `"expiresAt" = GREATEST("expiresAt", confirm+30)` เฉพาะ PUBLIC (ไม่ย่นเมื่อ holdMinutes ยาวกว่า) · `dues.dueAt` ตามเวลาใหม่ · STAFF ส่ง null ⇒ เดิม · ไม่ชนเพดาน (นับ ACTIVE ต่อเครื่อง/รอบ — เวลาไม่เกี่ยว) · ตัวกวาดใช้ expiresAt ตามปกติ · ~8 บรรทัด | si |
| ข้อ 9 | เพิ่ม 3 บรรทัดใน `K1.3.md` §3.6 (ห้าม IP เป็น clientKey · คอมเมนต์ `core/sellable.ts:30` ล้าสมัย · `publicEventsOf` คิวรีเดียว+กรองชั้น PRODUCT · D-1) — ไม่แตะ `core/sellable.ts` (ไฟล์ต้องห้ามรอบนี้) | ledger |
| ข้อ 10 | ไล่แล้ว: `buildQuote` หา `slotId` ในรอบของ `event.id` เท่านั้น ⇒ slotId ของอีเวนต์อื่น = NOT_FOUND (ไม่รั่ว) · **แต่พบทางเลี่ยงจริงอีกทาง**: สวิตช์ hold อ่านจาก `productId` ดิบ ส่วน `buildQuote` ใช้ค่าหลัง zod `trim()` ⇒ `" <eventId> "` อ่านสวิตช์ชั้น PRODUCT ไม่เจอ (ตกไปชั้นหน่วย) แต่ถือได้บนอีเวนต์จริง · แก้: หลัง buildQuote ถ้าอีเวนต์จริง ≠ ที่อ่านสวิตช์ ⇒ อ่านซ้ำด้วยอีเวนต์จริง · confirm อ่านอีเวนต์จากรอบของ hold (ไม่รั่ว) · ข้อสอบ S-6 | si |

### ข้อสอบเพิ่ม (ORACLE-EDIT K1.3 a1 r1 · คอมเมนต์ทุกข้อ)
- S-6 (ข้อ 10) · O-13 (ง · m-5) · O-14 (ฉ · m-10) · O-15 (ช · m-8) · M-12 (ก · M-1) · M-13 (ข · m-2) · M-14 (ค · m-4) · M-15 (จ · D-1)
- **ข้อ (ก) ทำแบบเทียบเท่า ไม่ใช่ `CrmActivity` ตรง**: ตั้งระบบ CRM + เปิดสะพาน + ผู้ติดต่อผูก Party เกิน ~40 บรรทัด · ตัวรับ CRM (`crm-bridges/business.ts:51`) อ่าน `partyId` จากแถว TicketOrder ตอนระบายคิวหลัง commit ของ createSale ⇒ M-12 ใช้ตัวกระตุ้น BEFORE INSERT บน `PosSale` ของออเดอร์นั้น RAISE ถ้า partyId ยังว่าง — พิสูจน์ลำดับ "ผูกก่อนบิล" ตรงกว่า (โค้ดเดิม ⇒ บิลล้ม ⇒ PAYMENT_FAILED)
- M-14 ใช้ `LOCK TABLE "PosShift" IN EXCLUSIVE MODE` จากอีกการเชื่อมต่อให้ createSale ค้างที่ `bindSaleShift` แล้วให้ตัวกวาดแปลงระหว่างนั้น (ปลดล็อกใน finally) · M-15 เรียกตัวกวาดด้วย now+15/+31 นาที (กวาดทั้งฐาน QC — วางเป็นข้อท้ายของ M)
- พิสูจน์ว่าข้อใหม่กัด: รัน 8 ข้อใหม่บนโค้ด @51ecbf525 (ก่อนรอบแก้) ⇒ แดงทั้ง 8 ด้วยเหตุที่ถูก (S-6 ถือได้ · O-13 คืนเวลา · O-14 ยกเลิกออเดอร์ STAFF ได้ · O-15 VALIDATION · M-12 PAYMENT_FAILED · M-13 partyId ค้าง · M-14 **PENDING+CONVERTED** · M-15 ไม่ยืด) · โค้ดใหม่ 71/71

### หนี้เพิ่ม (r1)
- m-6 ทาง AI (`ai/proposals.ts:1377`) / รับเงินสดของออเดอร์ PUBLIC ⇒ ได้ CASH + กะตามเดิม (tender/กะไม่ตรงต้นทางออนไลน์) — ใบสั่งให้ค่าเริ่ม CASH ทุกผู้เรียก
- m-7 · m-9 (ตามรายการผู้ตรวจ — ไม่อยู่ในขอบเขตรอบแก้)
- MU-14 เป็นตัวกลายพันธุ์เทียบเท่าในเส้นปัจจุบัน (convert เรียกหลัง claim เสมอ · EXISTS = กันอนาคต/ผู้เรียกใหม่)
- OC-3 ทาง "POS โยนแต่มีบิล" ยังไม่มีข้อสอบ (ผู้ตรวจไล่ด้วยตาแล้วถูก)
- ถือใหม่หลัง confirm ติด `HOLD_LIMIT` จนออเดอร์จ่าย/ยกเลิก หรือตัวกวาดวิ่ง (D-1 ทำให้นานขึ้นเป็น 30 นาที — ลูกค้าใช้ `cancelPublicOrder` ก่อนแล้วถือใหม่ได้)
- ออเดอร์ยอด 0: ยังไม่มีทางออกตั๋วฟรีอัตโนมัติ (m-8)
- Party ที่สร้างใหม่แล้วถูกล้างลิงก์ (m-2) ค้างเป็นแถวไม่มีออเดอร์

### ผลตรวจ r1 (รันจริง · ฐาน QC trips)
- typecheck ไฟล์ที่แตะ (tsconfig ชั่วคราว) 0 error · typecheck เต็ม rc=0 errors=0 (รอบแรกนับ 73 error จากสำเนาสำรองที่ผมวางไว้ใน `scratchpad/r1bak/*.ts` ระหว่างพิสูจน์ข้อสอบ — ไม่ใช่โค้ดสินค้า · ลบแล้วรันใหม่ 0)
- k1.3a1 `{"total":71,"passed":71,"failed":[],"notBuilt":[]}` · k1.2h 10/11 (H-6 SKIP เดิม) · k1.2a4 19/19 · k1.2a3 55/55 · k1.2a3-0 48/48 · k1.2a2 57/57 · k1.1 129/129 · ticket-money 6/6 · ticket-public 24/24 · ticket-cancel 10/10 · fitness 73/73
