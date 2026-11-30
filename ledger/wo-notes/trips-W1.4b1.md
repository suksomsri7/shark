# wo-notes — TRIPS W1.4b1 (ผู้สร้าง รอบ 1 · 30 พ.ย. 2569)

ใบสั่ง `ledger/trips-briefs/W1.4b.md` §1–§14 + มติ P1–P12 Q-R1 · ทรี `shark-trips-l2` กิ่ง `wip/trips-w1.4b` (ฐาน 9e4072c62 = session/trips หลังรวม T1.6a1)

## ต่างจากใบ §11 (เทียบโค้ด T1.6a1 ที่รวมแล้วจริง)
| ตัวช่วย | ใบสมมุติ | โค้ดจริง | ทำอย่างไร |
|---|---|---|---|
| `fileFullRefundInTx` (cancel-departure.ts :368–:390) | ส่ง `autoApproveUpTo = INT4` คาด APPROVED | T1.6a1 F1/H7 เพิ่ม `lateMoney` + `receivedAfterCancelOf` ⇒ ส่ง `late ? 0 : INT4` และคาด `late ? QUOTED : APPROVED` (ใบ §11 เขียนถึงรูปนี้แล้ว) | เจตนาชัด: ตัวคาดเป็น "QUOTED ได้เสมอ · APPROVED เฉพาะไม่ late" (−1/+1) — ไม่มีใบรับ `rcv:late:` ⇒ ผลเดิมทุกแถว (PC-4 เขียว) |
| `requoteApproved` อนุมัติซ้ำ (refund.ts) | อนุมัติซ้ำทุกครั้งที่ป้าย DEPARTURE_CANCEL | มีเงื่อนไข F1 `!receivedAfterCancelOf(...)` แล้ว | เติม `&& autoApproveAllowedInTx(…, "DEPARTURE_CANCEL")` ในบรรทัดเดียวกัน · LATE: `fullRefundOf` (ป้าย DEPARTURE_CANCEL เท่านั้น) เท็จ ⇒ กลับ QUOTED เสมอ |
| `receivedAfterCancelOf` (money.ts :152) | ไม่อยู่ในใบ | ใหม่จาก F1/H7 · อ่าน audit `trips.payment.record` `after.departureCancelled` ที่ payTx เขียน | ฟิลด์ audit นี้ยังเขียนครบ: payTx ส่งเข้า `receiveInTx` ทางพารามิเตอร์ `audit` (ไม่ย้าย hook) · W1.4b ไม่เรียกตัวนี้เอง |
| hook `shopCancelled` ใน payTx | hook เดียว | มี 3 จุด: ด่านสลิป/เลขอ้างอิง + `withdrawForPaymentInTx` ก่อน 2d · `refile()` หลัง CAS · audit `departureCancelled` | สองจุดแรกคงใน payTx · `refile` ส่งเป็น `afterCas` (ต้องรันหลัง CAS ในเนื้อ receiveInTx) · คำ `shopCancelled`/`withdrawForPaymentInTx` ไม่อยู่ใน receiveInTx (S-6 เขียว) |
| `tripRefundQuote(…, fullRefund = false)` | บูลีน → path | ตามใบ | ชนิด `boolean \| FullRefundPath \| null` (true = DEPARTURE_CANCEL) — ผู้เรียก T1.6 (`fileFullRefundInTx` ส่ง `fullRefund: true`) ไม่ต้องแก้ เพราะงบ cancel-departure −2 ใช้หมดกับ 2 จุดของใบ |
| `FileArgs.fullRefund` | แทนด้วย `fullPath` | ตามใบ | คง `fullRefund` + เพิ่ม `fullPath?` `late?` (ไม่ส่ง fullPath + fullRefund ⇒ DEPARTURE_CANCEL) — เหตุเดียวกับข้างบน |
| `fullRefundOf` (refund.ts :85) | รับทั้งสองป้าย | ตามใบ | คงเดิม (DEPARTURE_CANCEL) + `fullPathOf`/`latePathOf` ใหม่ · รั้ว B2 ของ LATE เป็นบรรทัดแยกใน decide (งบ −10) |
| `withdrawRefundInTx` · `gateAll` · `fullRefundQuoteFromReceipts` · `departureCancelKindOf` | — | ตามใบ (gateAll คืน `Gate \| CancelFail`) | ผู้ถอนเป็นพารามิเตอร์ (ค่าเริ่มเดิม) · ส่งออก gateAll · path ค่าเริ่ม DEPARTURE_CANCEL · ไม่แตะ |

ไม่มีจุดใดกระทบความหมายของเงิน (ใครได้คืนเท่าไร/อนุมัติเอง/ใบรับ/เงินเก็บแทน) ⇒ ไม่หยุด

## ไฟล์ +/− เทียบงบ §1
| ไฟล์ | จริง | งบ |
|---|---|---|
| late-payment-core.ts (ใหม่) | 80 | ≤ 130 |
| late-payment.ts (ใหม่) | 421 | ≤ 430 |
| late-payment-actions.ts (ใหม่) | 48 | ≤ 50 |
| money.ts | −5/+48 | −12/+64 |
| money-core.ts | −2/+32 | −2/+34 |
| refund.ts | −10/+84 | −10/+84 |
| cancel-departure.ts | −2/+2 | −2/+6 |
| booking.ts | −0/+3 | −2/+8 |
| state.ts | −0/+1 | −0/+1 |
| costs.ts | −1/+2 | −1/+4 |
| report-core.ts | −2/+2 | −2/+4 |
| index.ts | −0/+8 | −0/+8 |
| platform/trips-book.ts | −1/+3 | −1/+6 |
| outbox-consumers.ts · automation/labels.ts | +1 · +1 | +2 · +1 |
ไม่มีไฟล์นอกงบ · ไม่มี migration/คีย์สิทธิ์/คีย์ค่าตั้งใหม่ · ไม่แตะ POS/บัญชี/capacity*/pdpa/promo/pricing*/snapshot/products

## การตัดสินใจ
- **โอนคืนทาง LATE เป็นฟังก์ชันแยก** `executeLateRefund` (refund.ts): `executeTripRefund` เลือกทางจากป้ายของคำขอ (`latePathOf`) ก่อน tx แล้วฟังก์ชันใหม่ยืนยันป้าย + `status = EXPIRED` ใต้ล็อกการจอง (P9) · แผนคืนบนส่วนคงเหลือของใบรับ (`remainingReceiptsOf` · RETAINED ⇒ INTEGRITY) · ไม่คืนที่นั่ง · ไม่แตะงวด · CAS คง EXPIRED · ไม่มี booking.cancelled — เหตุ: ทางเดิม "ทุกบรรทัดเดิม" และงบ −10 (แก้ในตัวเดิมได้ −28)
- ทางเดิม: การจอง EXPIRED + คำขอไม่มีป้าย ⇒ INTEGRITY ตรวจจากแถวที่อ่านก่อนคืนที่นั่ง (EXPIRED ไม่เกิดจากสถานะที่คืนได้ จึงไม่ต้องรอล็อก)
- กฎกลาง P6 ใน `fileRefundRequestInTx`: เรียก `autoApproveAllowedInTx` แล้วตั้ง `autoApproveUpTo = 0` ก่อนจุดเขียน APPROVED ในฟังก์ชันเดียวกัน (S-7 เขียว) · จุดที่สอง = อนุมัติซ้ำใน requote (Q-R1-1)
- D5: นอกจาก `blockOf(…, "COUNTER", …, false)` เพิ่ม "คอลัมน์ cutoffAt เลยแล้ว ⇒ CUTOFF" เพราะ `holdSeatsSql` ของตัวถือตรวจคอลัมน์นี้ด้วย (ไม่งั้นมีทาง "ตัดสินว่าฟื้นได้แล้วถือล้ม" · P8) · STATUS + รอบ FULL ⇒ SOLD_OUT ตรง (ตรงกับ blockAbort · DP-5)
- ตัดสินแล้วถือล้ม ⇒ `CapacityAbort STATE_CONFLICT INTEGRITY` incident `LATE_REVIVE_HOLD_FAILED` (runTx บันทึก ops)
- ชั้น 0 เพิ่ม advisory `trips.lateref:<tenant>:<เลขอ้างอิง lower trim>` ก่อน `pay:<booking>` — กันสองการจองต่างกันใช้เลขเดียวกันพร้อมกัน (G9 ไม่มีดัชนี) · ล็อกนี้ขอก่อนทุกล็อกเสมอ ⇒ ไม่มีวงรอ
- สลิป (G10): `slipGate` เดิม + สลิปที่มีใน TripMoneyEvent ของร้านแล้ว ⇒ `IDEMPOTENCY_CONFLICT SLIP_ALREADY_USED` (คีย์ทางนี้ไม่ใช่ `rcv:slip:`)
- คีย์: idemKeyHash = sha256(`late:<unit>:<booking>:<key>`) · sha40 = 40 ตัวแรก · ใบรับ `rcv:late:<sha40>:<i>` · คำขอ `late:<booking>:<sha40>` · อีเวนต์ `<booking>:<sha40>` · hold `late_<sha40>` (IDEM_KEY ของ hold ห้าม `:` · ถูก namespace ตามผู้กระทำโดย storedIdemKey)
- คำขอ LATE: by SYSTEM `trips.latePayment` · reasonKind EXTERNAL · computed.path LATE_PAYMENT · fullRefund true · computed.late.reason (คงข้าม requote)
- **กุญแจติดต่อของโค้ด (ไล่ตามที่ผู้คุมสั่ง):** `contactKeyOf(req.booker)` (booking.ts :656) ใช้ เบอร์ → lineUserId → อีเมล ของคำขอ · snapshot เก็บผู้จองที่พิมพ์ `{v:1,name,phone,email}` เฉพาะเมื่อไม่ได้เลือก Party (booking.ts :1027 :1066) · **ไม่เก็บ lineUserId** · ร้านเลือก partyId ⇒ ไม่มี booker ใน snapshot ⇒ **ต่างจากใบ ("จากผู้จองที่ snapshot/Party")**: ไม่ใช้ Party (เบอร์ของ Party อาจไม่ใช่เบอร์ที่พิมพ์ตอนจอง) · สร้างกุญแจจาก snapshot แล้ว**ต้องแฮชตรงกับ contactKeyHash ของ redemption เดิม** (สูตร `promo.ts` contactHash คัดลอกมา = หนี้) · ไม่ได้/ไม่ตรง ⇒ D8 PROMO_UNAVAILABLE (ฝั่งปลอดภัย = คืนเต็ม · OQ86)
- D8 อ่านเฉพาะเมื่อ D1–D7 ผ่าน · `redeemPromoInTx` ล้มทั้งที่ D8 ผ่าน ⇒ abort `BUSY PROMO_CHANGED`
- `onTripBookingExpired`: ล็อกแถวการจองแล้วตรวจ EXPIRED ใต้ล็อกก่อนคืนโค้ด
- หน้าลูกค้า (b1): `open = false` เมื่อ paid > 0 หรือเคยมีคำขอ LATE (อ่านไม่ได้ ⇒ ถือว่ามี) ⇒ ไม่มีลิงก์ถือใหม่/ก้อนรอบเต็ม/บรรทัด "ตอนนี้ยังว่าง"
- `quoteLatePayment` ใช้สิทธิ์ชุดเดียวกับการรับ · ขั้น G ไม่ผ่าน ⇒ ผลพลาดรหัสเดียวกัน
- ชื่อช่องของตัวช่วยบริสุทธิ์ตามที่ข้อสอบตรึง: `lateDecisionOf({clean, amountSatang, payableSatang, sellable, cancelKind, block, depStatus, publicLeft, seats, dueNowSatang, promoOk})` ⇒ `{ok, outcome, reason}` · `remainingReceiptsOf(received{id|eventId,…}, refunded)` ⇒ `{ok:true, value}` / `{ok:false, reason:"INTEGRITY"}`

## ต้นทุน (§14 ข้อ 6)
- คำสั่ง SQL ของ acceptLatePayment (PF-1 ข้อสอบ · แคชอุ่น): ทางฟื้น 57 · ทางคืน 43
- `referenceUsedOf`: สแกน TripMoneyEvent ของ tenant (kind RECEIVED · reference ไม่ว่าง) ไม่มีดัชนี — PF-2 (10,000 แถว) **ยังไม่ได้วัด** · หนี้ดัชนี (tenantId, lower(trim(reference))) migration ถัดไป (Q-R1-4)

## ผลรัน (log ใน scratchpad/w1.4b/)
- typecheck 1 รอบ: src 0 error · 59 error ทั้งหมดอยู่ใน `scratchpad/w1.4b-oracle/*.base.ts` ของผู้เขียนข้อสอบ (ไม่ใช่ของผู้สร้าง)
- fitness: 54/54
- qc-trips-t1.6: 90/91 (แดง S-3 = ตรวจขอบเขตของ T1.6a1 เห็นไฟล์ W1.4b costs/report-core/state/trips-book)
- qc-trips-t0.7: 149/150 (แดง S-15 = ขอบเขต T0.7 เห็น state.ts)
- qc-trips-w1.4: 87/89 (แดง S-1 ขอบเขต · S-7 "W1.4a อ่านอย่างเดียว" เห็นบรรทัดเขียนของ money.ts W1.4b) — ทั้งสามชุดไม่มีแดงจากพฤติกรรม
- qc-trips-w1.4b (ข้อสอบ 1 รอบ): **115/118** · แดง S-4 (ก้อนนอกรั้ว refund.ts 2 · costs.ts 1) · EX-6 (EXPIRED + ไม่มีป้าย ได้ STATE_CONFLICT ไม่มี INTEGRITY เพราะคืนที่นั่งล้มก่อน) · RP-6 (เงื่อนไขอยู่ในค่าคงที่ ไม่อยู่ใน SQL ของ readMoneyBookings) → **แก้ทั้งสามหลังรันแล้ว ยังไม่ได้รันซ้ำ** (ตามกติการัน 1 รอบ)

## สิ่งที่ยังไม่ได้ตรวจ
- typecheck หลังการแก้ชุดสุดท้าย (ปรับชื่อช่องตามข้อสอบ · แก้ S-4 EX-6 RP-6) — ตรวจด้วยตาแล้ว · ข้อสอบรันผ่านโค้ดก่อนแก้ชุดสุดท้ายได้ (tsx)
- ข้อสอบ w1.4b รอบสอง · fitness 2 โหมด (รันโหมดเดียว) · ถดถอย t1.7 w1.2 w1.3 t0.4 t0.4d t0.6 t0.8 · ภาพ/เบราว์เซอร์ (b2)
- การแข่ง "late ใช้สลิปแล้ว recordTripPayment ใช้สลิปเดิม" (ทางกลับ) ไม่ได้กัน — หนี้
