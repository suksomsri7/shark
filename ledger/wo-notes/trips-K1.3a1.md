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
