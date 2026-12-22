# 03ข (ฉบับแก้) · หน้ายืนยันทางเรือ + การจองของฉัน (เคบิน/งวด) — L1.5 รอบ b2 · 22 ธ.ค. 2569

> แทนส่วน ข และส่วนเคบิน/งวดของ ง ในภาพ `03-liveaboard-customer` (ไฟล์เดิมไม่แตะ) · ยึดใบ `trips-briefs/L1.5.md` §2.3 §2.6 · OQ278 (Q3–Q6 Q9) · OQ282 · ข้อผิดที่จดใน `03a-liveaboard-cabins.md` §5 · รอบปัจจุบัน = `trips-briefs/L1.5-current.md`
> ไฟล์: `03b-liveaboard-confirm.html` (ไทย) `03b-liveaboard-confirm-en.html` (อังกฤษ) ครบ 13 สถานะเท่ากัน · PNG `…-390.png` `…-1440.png` ทั้งสองภาษา · CSS ฝัง ไม่มี JS · ตรวจแล้วไม่ล้นที่ 360/390/1440 · อังกฤษไม่มีอักษรไทยนอกปุ่มภาษา
> ตัวประกอบ: `/root/trips-runs/l15b2/design/build.py` (ถ้อยคำเดิมดึงจาก `book.json` จริง · ถ้อยคำใหม่อยู่ที่ก้อน `NEW` ที่เดียว) · `shot.mjs`
> โครง = หน้าทัวร์จริง (`BookCheckout` ≥1280 สองคอลัมน์ + 400 · `BookReservation` คอลัมน์เดียว 640) · ภาพร่าง ไม่ใช่โค้ด · ตัวเลขในภาพคิดมือเพื่อวาด จอจริงรับจากบริการทุกตัว

## 1. สถานะ
| # | สถานะ | ผลของ platform | สร้างใหม่? |
|---|---|---|---|
| ข.1 | ปกติ มัดจำ + ส่วนที่เหลือ | `loadBookCheckout.vm.summary` | ใหม่ (วันนี้ถ้อยคำทัวร์ ไม่มีเคบิน/งวด/ปุ่มเปลี่ยน) |
| ข.2 | หลายเคบิน | `summary.cabins[]` | ใหม่ |
| ข.3 | จ่ายเต็ม | `schedule` 1 งวด `dueLocal null` | ใหม่ |
| ข.4 | มัดจำ 0% | `schedule[DEPOSIT] = 0` · ยืนยันแล้ว `CONFIRMED` ทันที ไม่มี QR (ข้อสอบ P-7 รันจริง) | ใหม่ |
| ข.5 | หมดเวลาถือ → เลือกเคบินอีกครั้ง | `HOLD_EXPIRED` + `rehold` | มีแล้ว (b1) |
| ข.6 | กำหนดจ่ายเปลี่ยน ยอดเท่าเดิม | `PRICE_CHANGED` + `reason "DUE"` + `schedule` | ต้องเพิ่มที่ platform (F1) |
| ข.7ก/ข | ราคาเปลี่ยน / เงื่อนไขอื่นเปลี่ยน | `PRICE_CHANGED` | ถ้อยคำทางเรือใหม่ |
| ข.8 | เคบินที่ถือจองต่อไม่ได้ | `UNAVAILABLE` หรือ `CABIN_TAKEN` ที่มี `rehold` | ใหม่ |
| ข.9 | กรอกผิด/ไม่ยอมรับ | `?e=…&f=…` เดิม | ปุ่มเปลี่ยนต้องยังอยู่ |
| ง.1 | รอจ่ายมัดจำ + QR | `state PAY` · `cabins` `dues` | ใหม่ (ส่วนเคบิน/งวด) |
| ง.2 | จ่ายมัดจำแล้ว มีงวดค้าง | `state VOUCHER` · `dues` | ใหม่ |
| ง.3 | จ่ายบางส่วน · เลยกำหนด · จ่ายครบ | `dues[].state` | ใหม่ |
| ง.4 | หมดเวลา ไม่ได้จ่าย | `state EXPIRED` · `expired` | ถ้อยคำทางเรือ + F4 |

"เคบินถูกแย่งตอนยืนยัน": ระหว่างที่ถือยังมีผล คนอื่นแย่งไม่ได้ (เตียง HELD) — เกิดได้สองทางเท่านั้น คือหมดเวลาแล้วมีคนอื่นถือ (ข.5 → 03ก ก.5) และร้านย้ายรอบไปผังเรือเวอร์ชันใหม่ (ข.8)

## 2. ที่มาของตัวเลข/ข้อมูลทุกตัวในภาพ
| ในภาพ | ฟิลด์ | มีแล้ว? |
|---|---|---|
| เคบิน D1 · ดีลักซ์ | `summary.cabins[] {code, typeName}` · `BookReservationVM.cabins[]` | มี |
| อา. 14 – พฤ. 18 ก.พ. 2570 · 4 คืน | `date` + **`endDate`** → `bookRangeText` `bookNights` | **ไม่มี `endDate`** (F2) |
| ออกเรือ 08:00 | ส่วนก่อน "–" ของ `timeText` (แบบ 03ก) | มี |
| 21:58 กรอกและยืนยันภายใน | `confirmByLocal` | มี |
| บรรทัดราคา · รวม 69,400 | `summary.lines[]` `summary.totalSatang` · การจอง `lines` `totalSatang` | มี |
| ป้ายเงินเก็บแทน | `BookLines la` + `la.passThrough` (m-2) | มี |
| มัดจำ 19,740 · ส่วนที่เหลือ 49,660 · 16 ธ.ค. 2569 | `summary.schedule[] {kind, amountSatang, dueLocal}` ผ่าน `BookSchedule` (ตัดงวด 0 แล้ว · m-3) | มี |
| จ่ายวันนี้ (มัดจำ) · รวม … เหนือปุ่ม | `BookPayNow` ของ 03ก | มี |
| 30 / 15 วัน 100% / 50% | `cancelRows` ผ่าน `BookLaCancel` (snapshot/ใบเสนอ) | มี |
| ยอดเดิม/ยอดใหม่ | `heldTotalSatang` `totalSatang` | มี |
| งวดใหม่ใน ข.6 | **`BookFail.schedule`** | **ไม่มี** (F1) |
| ยอด QR · ผู้รับเงิน · โอนภายใน · ถือถึง | `pay` `payByDate` `payByLocal` `holdUntilLocal` | มี |
| งวด/สภาพ/จ่ายแล้วในหน้าการจอง | `dues[] {kind, amountSatang, paidSatang, state, dueLocal}` | มี |
| จ่ายแล้ว … ยอดค้าง … | `paidSatang` `outstandingSatang` | มี |
| ยกเลิกภายในวันที่ … | `cancelUntil[]` | มี |
| ตอนนี้รอบเดิมยังว่าง 5 เคบิน | `expired.now.left` | **ผิดหน่วย — วันนี้เป็นจำนวนเตียง** (F4) |

## 3. ข้อความใหม่ (คีย์เสนอ · คีย์เดิมห้ามแก้)
| คีย์ | ไทย | อังกฤษ | ใช้ที่ |
|---|---|---|---|
| `la.stepSelect` | เลือกเคบิน | Cabin | BookSteps ขั้น 1 (ทางเรือ · ทุกหน้า c/ my/) |
| `la.heldTitle` | เคบินที่ถือไว้ให้คุณ | Your cabin on hold | การ์ดเคบินที่ถือ |
| `la.change` | เปลี่ยนเคบิน/จำนวนคน | Change cabin or travellers | ปุ่ม `book-change-cabin` → `reholdBookAction` |
| `la.changeNote` | เคบินนี้จะถูกปล่อยก่อน แล้วพากลับไปหน้าเลือกเคบินพร้อมที่เลือกไว้เดิม | This releases the cabin first, then takes you back to the cabin plan with your selection | ใต้ปุ่ม |
| `la.confirmOnly` | ยืนยันการจอง | Confirm booking | ปุ่มยืนยันเมื่อไม่มีงวดวันนี้ (มัดจำ 0%) |
| `la.priceTitle` | ราคาเปลี่ยนตั้งแต่ถือเคบิน | The price changed after your cabin was held | ข.7ก |
| `la.priceOld` | ยอดตอนถือเคบิน {amount} | Total when held {amount} | ข.7ก · `heldTotalSatang` |
| `la.termsTitle` | เงื่อนไขการจองเปลี่ยนตั้งแต่ถือเคบิน | The booking terms changed after your cabin was held | ข.7ข |
| `la.termsBody` | ยอดรวมและกำหนดจ่ายเท่าเดิม แต่เงื่อนไขของการจองนี้เปลี่ยน เช่น ตารางการยกเลิก เลือกเคบินอีกครั้งเพื่อดูเงื่อนไขล่าสุดก่อนจอง | The total and payment schedule are the same, but the terms of this booking have changed, such as the cancellation table. Choose your cabin again to see the latest terms before booking. | ข.7ข |
| `la.dueTitle` | กำหนดจ่ายเปลี่ยนตั้งแต่ถือเคบิน | The payment schedule changed after your cabin was held | ข.6 · `reason: "DUE"` |
| `la.dueBody` | ยอดรวมเท่าเดิม แต่วันหรือยอดที่ต้องจ่ายเปลี่ยน ดูกำหนดจ่ายล่าสุดด้านล่างก่อนจองต่อ | The total is the same, but when or how much you pay has changed. Check the latest schedule below before you continue. | ข.6 |
| `la.stopNote` | ยังไม่ได้เก็บเงินใด ๆ · กดปุ่มแล้วเคบินที่ถืออยู่จะถูกปล่อย และต้องถือใหม่อีกครั้ง | Nothing has been charged. The button releases the cabin you are holding and you will need to hold it again. | ข.6 ข.7 |
| `la.lostTitle` | เคบินที่ถือไว้จองต่อไม่ได้แล้ว | The cabin you were holding can no longer be booked | ข.8 |
| `la.lostBody` | ยังไม่ได้เก็บเงินใด ๆ · เลือกเคบินที่ว่างจากผังล่าสุดได้เลย | Nothing has been charged. Choose a free cabin from the latest plan. | ข.8 |
| `la.dueDeposit` | มัดจำ | Deposit | ง · `dues[].kind = DEPOSIT` |
| `la.dueFull` | จ่ายเต็มจำนวน | Full payment | ง · `BALANCE` และทั้งการจองไม่มีแถว `DEPOSIT` |
| `la.duePaid` | จ่ายแล้ว | Paid | `state = PAID` |
| `la.dueOpen` | รอชำระ | Not paid yet | `state = OPEN` |
| `la.duePart` | จ่ายแล้ว {paid} | {paid} paid so far | `PARTLY_PAID` · `paidSatang` |
| `la.dueOverdue` | เลยกำหนดแล้ว — ติดต่อร้าน | Past the due date — contact the shop | `OVERDUE` |
| `la.dueWaived` | ร้านยกเว้นงวดนี้ | Waived by the shop | `WAIVED` (ไม่ได้วาด) |
| `la.balanceHow` | จ่ายส่วนที่เหลือกับร้านโดยตรง ติดต่อ {contact} พร้อมรหัสการจอง {code} | Pay the balance directly to the shop. Contact {contact} and quote booking code {code} | ง.2 ง.3 · `bookReachText` |
| `la.balanceHowBare` | จ่ายส่วนที่เหลือกับร้านโดยตรง ติดต่อร้านพร้อมรหัสการจอง {code} | Pay the balance directly to the shop. Contact the shop and quote booking code {code} | ร้านไม่มีเบอร์/LINE (ไม่ได้วาด) |
| `la.holdUntil` | ถือเคบินไว้ถึง {time} | Cabin held until {time} | `holdUntilLocal` |
| `la.payTooLate` | ใกล้หมดเวลาถือเคบิน — อย่าโอนตอนนี้ ติดต่อร้านหรือจองใหม่ | Your cabin hold is about to expire — do not transfer now. Contact the shop or book again. | `pay.unavailable = TOO_LATE` ทางเรือ (ไม่ได้วาด) |
| `la.cancelUntil` | ยกเลิกภายในวันที่ {date} — คืน {pct}% ของยอดที่จ่ายแล้ว | Cancel by {date} — {pct}% of what you have paid back | `cancelUntil[]` |
| `la.resExpiredWhen` | เคบินถูกถือไว้ถึง {time} น. วันที่ {date} | The cabin was held until {time} on {date} | `expired.heldUntil*` |
| `la.resExpiredMoney` | ระบบยังไม่ได้รับเงินสำหรับการจองนี้ เคบินถูกปล่อยคืนแล้ว | No payment has been recorded for this booking, and the cabin has been released. | `paidSatang = 0` |
| `la.resNowOpen` | ตอนนี้รอบเดิมยังว่าง {n} เคบิน | The same departure has {n, plural, =1 {1 cabin} other {{n} cabins}} free now | `expired.now.left` (ต้องเป็นเคบิน · F4) |
| `la.resAgainNote` | จะได้รหัสการจองใหม่ และต้องกรอกชื่อและเบอร์อีกครั้ง ราคาคิดตามปัจจุบัน เคบินเดิมอาจมีผู้อื่นจองไปแล้ว | You'll get a new booking code and need to enter your details again. Prices are current prices, and the same cabin may already be taken. | ใต้ปุ่ม ง.4 |

คีย์เดิมที่ใช้ซ้ำ (66): `cancel.noRefund` · `cancel.title` · `checkout.accept` · `checkout.email` · `checkout.holdUntil` · `checkout.legal` · `checkout.license` · `checkout.name` · `checkout.noAccount` · `checkout.pay` · `checkout.phone` · `checkout.privacy` · `checkout.receiptNote` · `checkout.termsVersion` · `checkout.title` · `err.INVALID` · `field.phone` · `la.again` · `la.balance` · `la.barDeposit` · `la.barFull` · `la.cabinLine` · `la.cancelRow` · `la.departs` · `la.depositToday` · `la.dueBy` · `la.expiredBody` · `la.expiredTitle` · `la.fullToday` · `la.nights` · `la.passThrough` · `la.schedule` · `price.vat.INCLUDED` · `priceChanged.new` · `res.code` · `res.expiredPaid` · `res.expiredPaidHow` · `res.expiredPaidTitle` · `res.lines` · `res.pay.amountNow` · `res.pay.note` · `res.pay.outstanding` · `res.pay.paid` · `res.pay.payBy` · `res.pay.receiver` · `res.pay.title` · `res.total` · `res.voucher.qrNote` · `res.voucher.title` · `self.block.CONTACT_SHOP` · `self.manage.contact` · `self.manage.title` · `shell.langEn` · `shell.langTh` · `shop.line` · `shop.phone` · `shop.title` · `steps.details` · `steps.done` · `steps.pay` · `summary.lineQty` · `summary.total` · `todo.PASSENGERS` · `todo.PAY` · `todo.later` · `todo.title`

## 4. ตัดจากภาพเดิมเพราะระบบทำไม่ได้ หรือขัดมติ
| ภาพเดิม | ทำอะไร | เหตุ |
|---|---|---|
| "ไนตร็อกซ์ทั้งทริป · เพิ่มทีหลังได้" | ตัด | ไม่มีรายการเสริมเลือกเองบนเรือ (§7) |
| งวด "บนเรือ · ตามใช้จริง" | ตัด | บิลบนเรือ = L1.9 |
| "คืนมัดจำ 50% · คืน 30% ของยอดรวม" | ใช้ตารางจาก snapshot "ของยอดที่จ่ายแล้ว" | Q5 · T20 |
| "เปลี่ยนชื่อผู้เดินทางได้ฟรี" | ตัด | มีค่าตั้ง `trips.cancel.nameChangeFree` แต่ไม่มีทางทำบนหน้าลูกค้า |
| "เตือนล่วงหน้า 7 และ 1 วัน" | ตัด (ไม่เพิ่มคีย์) | Q9 — `reminderDays` ของลูกค้าเว็บว่างเสมอวันนี้ (P-9) จนมีทางผูกแชต |
| "มัดจำ 30%" · "คิดจากค่าเคบิน ไม่รวมค่าอุทยาน" · "60 วันก่อนออกเรือ" | ตัด | VM ไม่ส่งอัตรา/ฐาน/จำนวนวัน จอห้ามคิดเอง |
| "อ่านและยอมรับเงื่อนไขการจองแล้ว" | ใช้ `checkout.accept` เดิม + ความเป็นส่วนตัว + ผู้ขาย | §5 ของ 03a |
| ตัวนับถอยหลัง 29:10 | "กรอกและยืนยันภายใน 21:58" | หน้าไม่มีนาฬิกา JS (มติ Y1) |
| ง: "อีก 95 วันออกเรือ" "อีก 35 วัน" | ตัด | จอไม่อ่านนาฬิกา |
| ง: เลขใบเสร็จ · วันที่จ่ายมัดจำ | ตัด | VM ไม่มี |
| ง: "จ่ายส่วนที่เหลือตอนนี้" | แทนด้วย "จ่ายกับร้านโดยตรง ติดต่อ…" | ปุ่มจ่ายงวดถัดไป = L1.6 |
| ง: เพิ่มไนตร็อกซ์/เช่าอุปกรณ์ · แบบฟอร์มแพทย์ · เที่ยวบิน | ตัด | L1.6 |

## 5. ข้อที่ตัดสินเอง (ผู้คุมแย้งได้)
1. การ์ด "เคบินที่ถือไว้ให้คุณ" อยู่บนสุดของคอลัมน์ฟอร์ม — มือถือเห็นก่อนกรอก จึงเปลี่ยนใจได้โดยไม่เสียข้อมูลที่พิมพ์
2. เพิ่ม `BookPayNow` เหนือปุ่มยืนยัน — บนมือถือสรุปอยู่ใต้ฟอร์ม ลูกค้าจะได้เห็นยอดวันนี้ก่อนกด
3. ข.5–ข.8 ใช้ปุ่มเดียวกัน "เลือกเคบินอีกครั้ง" (ไม่ใช่ "ถือใหม่…") เพราะปุ่มพากลับ 03ก ไม่ได้ถือให้
4. เลยกำหนด: "เลยกำหนดแล้ว — ติดต่อร้าน" ไม่บอกผลต่อเคบิน (OQ282)

## มติผู้คุม 22 ธ.ค. 2569 (ตัดสินแทนเจ้าของ — เจ้าของมอบระหว่างพัก)
- ภาพ 03ข ฉบับแก้: **รับ** (ผู้คุมดู 390 ไทย: ข.1 หน้ายืนยัน · ข.7–ข.9 หน้าหยุด/กรอกผิด · ง.1 การจองของฉัน + QR)
- Q1 = ก: เก็บลายนิ้วมืองวดใน `sel` ที่เซ็นแล้ว · คืน `reason:"DUE"` + `schedule` (แก้ F1)
- Q2 = ก: แก้ F2 (`endDate`) F3 F4 (ที่ว่างเป็นเคบิน) F5 (`firstMonth`) ใน b2 — เพิ่มฟิลด์อ่านอย่างเดียว commit แยก
- Q3 = ก: ลิงก์หน้าเรือแสดงในแท็บเรือและเคบินของร้าน ทำใน a1c (+ ข้อสอบ)
- Q4 = ก: มัดจำ 0% คงพฤติกรรมเดียวกับทัวร์ (ยืนยันแล้ว CONFIRMED ไม่มี QR) + จดในรายการตั้งค่าร้าน/รายการก่อนเปิดขาย ⚖️ เจ้าของทบทวนได้
- Q5 = ก: a1c ขยายรวมจอร้าน · **ORACLE-EDIT อนุมัติ 6 จุด** (`qc-trips-l1.3a1.mts:611` `:617` · `qc-trips-l1.3b.mts:367` `:598` `:708` `:788`) — ลงในรอบ a1c เท่านั้น commit แยก ต้องเห็นแดงจริงก่อนแก้
- ข้อตัดสินเองของผู้ออกแบบ 5 ข้อ: รับ
