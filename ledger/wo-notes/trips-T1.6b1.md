# wo-notes — T1.6b1 (ผู้เขียนข้อสอบอิสระ · รอบ 0 · 3 ธ.ค. 2569)

ใบ: `ledger/trips-briefs/T1.6b.md` รอบ 1 (มติผู้คุมรอบ 1 ชนะ) · ขอบเขต = [b1] เท่านั้น · ข้อสอบ: `scripts/qc-trips-t1.6b.mts` · ตัวช่วยเลน: `scripts/trips-lane-t16b.mts`
ทุกข้อด้านล่าง = ข้อกำกวม/ขัดโค้ด/ทดสอบตามถ้อยคำไม่ได้ → **ผู้คุมตัดสิน** · คอลัมน์ "ค่าที่ข้อสอบใช้" = ค่าชั่วคราว (ไม่ได้ตัดสินเงียบ)

## ก. ข้อกำกวม / ขัดกัน (ผู้คุมตัดสิน)

| # | เรื่อง | ใบ/โค้ดว่า | ค่าที่ข้อสอบใช้ชั่วคราว |
|---|---|---|---|
| A0 | ที่อยู่ของข้อสอบ | ใบบรรทัด 8: รวมเป็นกลุ่ม JB/WM/RC2/PG2/J ใน `qc-trips-t1.6.mts` | ตามคำสั่งผู้คุม: ไฟล์แยก `qc-trips-t1.6b.mts` · กลุ่ม PC S P JB RC2 WM PM AU · ไม่แตะ t1.6 รอบนี้ (b2 ใช้ไฟล์ของตัวเองหรือผู้คุมสั่งรวมภายหลัง) |
| A1 | ฐานของข้อขอบเขต b1 | §8.1 "เทียบ merge-base กับ session/trips" — แต่ a2 ยังไม่รวม ⇒ merge-base เห็นงาน a2 ปนกับ b1 ในไฟล์เดียวกัน (cancel-departure.ts · core · DepartureCancel.tsx · ข้อความ · index.ts · booking-screens.ts · jobs.ts) ⇒ งบ b1 ตรวจไม่ได้ | ก่อน a2 รวม: ฐาน = ปลาย a2 ที่รับ `4352d6c14` (จุดแตกกิ่ง) · หลังรวม: merge-base ตามใบ · หา A2_TIP ไม่ได้ ⇒ ทางสำรอง merge-base + ตัดไฟล์ a2 ล้วนด้วย `fromT16a2Lane` (S-1 รายงานว่าเป็นทางสำรอง) |
| A2 | งบข้อความ "−0/+20 ต่อไฟล์" | — | th/en แยกไฟล์ละ +20 · ลบ 0 |
| A3 | `booking-screens.ts` +4 "ส่ง can.request (ถ้ายังไม่ส่ง)" | โค้ดปัจจุบันส่ง `refund: g.can("trips.refund.request")` และส่ง `g` (มี `can`) ให้ `bookingCancelChoiceOf` แล้ว (`booking-screens.ts:677`) | คงงบ +4 · ไม่บังคับให้แตะ (S-2 ไม่นับไฟล์นี้) |
| A4 | ขอบช่วงพัก 24 ชม. พอดี | SQL §1.2 `updatedAt > now − 24h` ⇒ ที่ +24 ชม. พอดี **ยื่นได้** · ใบทดสอบแค่ +23 ชม. / +24 ชม. + 1 ms | ทดสอบตามใบเท่านั้น (23 ชม. / 24 ชม. + 1 ms) · ขอผู้คุมยืนยันว่า +24 ชม. พอดี = ยื่น |
| A5 | ลำดับเหตุของ `held` เมื่อแถวหนึ่งเข้าหลายเหตุ (เช่น COOLING + CAP · CURRENCY + OPEN_REFUND · ANOMALY + อื่น) | ใบให้รายการเหตุ ไม่ให้ลำดับ | ฟิกซ์เจอร์เลี่ยงไม่ให้ซ้อน · เสนอ: ANOMALY ก่อน แล้ว AGENCY_HELD CURRENCY OPEN_REFUND COOLING CAP (ผู้คุมตัดสิน) |
| A6 | รูปแถวของ `depCancelReconOf(rows)` | §8.2 ให้ชื่อ + ผล ไม่ให้รูปแถว | `{ choice, heldSatang (paid − refunded ตอนนี้), request: { status, amountSatang } \| null, movedSatang }` · held = ผลรวมส่วนประกอบ · ต้องโอน = APPROVED + EXECUTING + FAILED · รออนุมัติ = QUOTED (+REQUESTED นับใน "กำลังคืน") · ยังรอ = Σ heldSatang ของ PENDING + AGENCY_MONEY_HELD (P-2 P-3 · RC2 ตรวจผ่าน VM ซึ่งไม่ขึ้นกับรูปแถว) |
| A7 | `cooling` บนการ์ด | §6.2 "เลยกำหนดแต่อยู่ในช่วงพัก" · `notFiled` ไม่มี COOLING | cooling = จำนวนเดียวกับ `held.COOLING` ของงาน ณ เวลาเปิดจอ · notFiled 5 เหตุ |
| A8 | `decideBy` ใน offered | §7 [b1] เพิ่ม · ขัด t1.6 CD-7 (ตรึง N1 "ไม่มี decideBy") | RC2-4 ตรึงตามใบ b1 · ORACLE-EDIT CD-7 ดูข้อ ข.1 |
| A9 | งบคำสั่ง SQL ต่อการจอง (JB-12) | "≤ ที่ผู้เขียนข้อสอบตรึงจากผลวัด" — ก่อนสร้างวัดไม่ได้ | เพดานชั่วคราวจากเส้นฐานของทางร้าน (PC-4 วัดสด): `2 × (REFUND + 10) + 2 × (NO_MONEY + 10) + 40` บนร้าน 4 การจอง · ผู้เขียนข้อสอบตรึงตัวเลขจริงรอบถัดไปหลังวัด |
| A10 | ข้อแข่ง 5 คู่ (JB-10) | ใบให้ 5 คู่ | รันทั้ง 5 คู่ (+ สลิปสองแบบ) พร้อมกันใน Promise.all เดียวบนร้าน X (แรงกว่าแยกคู่) · รับผู้ชนะได้ทั้งสองฝ่าย ตรวจ "ผลเดียว + ค่าคงที่" |
| A11 | **e9 ใน §2.1 ขัดกับ WM-1** | ตาราง §2.1 + RC2-1: e9 ถอนแล้ว**ไม่ย้าย** ⇒ g1 · WM-1: "ร้านถอน e9 … บันทึก MOVE ⇒ MOVED" | §2.1 e9 ตามตาราง (JB-14 → g1 · RC2-1 นับ e9 ใน systemRefund 5) · WM-1/WM-2 ใช้การจอง w1/w2 ในร้าน W แยก |
| A12 | **JB-5 ใช้ e4 ขัดกับ RC2-1** | JB-5: "คน REJECT คำขอ QUOTED ของงาน (e4)" · RC2-1: e4 อยู่ในรออนุมัติ 173,000 ตอนท้าย | JB-5 ใช้ร้าน C5 (c5a รูปเดียวกับ e4: มัดจำ + สลิปหลังยกเลิก) · §2.1 คงตัวเลข |
| A13 | การจองเอเจนซี่ที่ PENDING แต่มีเงิน (ทำได้แค่แถวตรงวันนี้) | §1.3 ตรวจซ้ำใต้ล็อก "ไม่ใช่เอเจนซี่" ⇒ raced · แต่ SQL §1.2 ไม่ตัดเอเจนซี่ ⇒ แถวนี้ถูกเลือกทุก 15 นาทีและ raced ตลอด ไม่อยู่ใน held/การ์ด | ไม่ทดสอบ · เสนอ: ตัดใน SQL และนับเป็น ANOMALY (หรือ AGENCY_HELD) — ผู้คุมตัดสิน (เกิดจริงหลัง A1.4) |
| A14 | ANOMALY "หน่วยไม่ใช่ TRIPS" | งานเดินเฉพาะหน่วย TRIPS ACTIVE ⇒ หน่วยปิดใช้งานแล้วแถวผลของหน่วยนั้นไม่ถูกนับเลย? | ทดสอบเฉพาะ "การจองไม่ขายแล้ว" (E: 1 แถว) · หน่วยปิดใช้งาน = ไม่ทดสอบ |
| A15 | `held` ในผลงาน = นับทุกรอบ (ภาพ ณ เวลานั้น) หรือนับเฉพาะใหม่ | §1.4 "ต่อร้าน 1 คำสั่งหลังเดินชุด" | ภาพ ณ เวลานั้นทุกรอบ (JB-2 รอบ 2 ยัง AGENCY_HELD 1 · JB-4 สามรอบเท่ากัน) |
| A16 | deadline ผ่านแล้วตั้งแต่เริ่ม (JB-11) | §1.7 `stopped(opts)` ⇒ `more = true` | ไม่ทำอะไร · `more = true` · ไม่ throw |
| A17 | ช่อง `gen` `seq` ใน audit `cancel_choice` ของงาน | §1.3 `gen?` `seq` | REFUND: `gen` = n ของกุญแจ (จำนวนเต็ม) · ทุกทาง: `seq` จำนวนเต็ม · `idemKeyHash` ไม่ใช่กุญแจดิบ (AU-1) |
| A18 | วิธีฉีด "ฐานล้มรายการ" (JB-13) | ใบไม่ระบุ | trigger ชั่วคราวบน `TripDepartureCancelOutcome` (BEFORE UPDATE · เฉพาะ bookingId ของ f3) ในฐาน QC ของเลนนี้ · ลบใน finally + กวาดตอนเริ่ม + ตรวจหลังลบ · รับรหัส failed ใดก็ได้ที่ไม่ว่าง count 1 |
| A19 | งวด 2 OVERDUE ของ e2 | ใบไม่บอกที่มา | แถวตรง (UPDATE สถานะ) — เลี่ยง runPaymentDue (AUTO_RELEASE/ข้อความ) |
| A20 | e8 "เอเจนซี่ paid 100,000" 1 ผู้ใหญ่ | มัดจำงวดแรก 105,000 ⇒ จ่ายบางส่วน | ไม่ตรึงสถานะ e8 · ตรึง paid 100,000 + แถวผล AGENCY_MONEY_HELD |
| A21 | `canWithdrawForMove` ขึ้นกับผู้ใช้? | §4 เงื่อนไขรวมสิทธิ์ผู้ใช้ | ใช่ — VM เป็นของผู้ดู (wd: true/false ตามคำขอ) · rq/ใช้งาน/ดู ตรวจที่ "ไม่มีปุ่ม" |
| A22 | ข้อความต้องห้ามของ b1 (จอร้าน) | รายการคำต้องห้าม §5.5 เป็นของหน้าลูกค้า (b2) | b1 ตรวจเฉพาะ อัตโนมัติ/automatic + รหัสดิบ + อังกฤษไม่มีไทย (S-7) |
| A23 | testid ใหม่ของ b1 ใน `scripts/trips-ui-inventory.json` | ไฟล์อยู่ในตาราง b2 ("หนี้ a1/a2") ไม่อยู่ใน b1 | b1 ห้ามแตะ (S-1) · ข้อสอบเดิมที่อ่าน inventory ตรวจแถวของตัวเอง ไม่กระทบ |
| A24 | payTx ถอนคำขอของงานก่อนยื่นใหม่ ⇒ ได้คำขอ WITHDRAWN ป้าย DEPARTURE_CANCEL (updatedAt = นาฬิกาฐาน) ⇒ เข้าเงื่อนไขช่วงพัก 24 ชม. | §1.5: "แถวผลยัง REFUND ⇒ ไม่อยู่ในชุดอยู่แล้ว" | สอดคล้อง — ไม่มีผลจนกว่าคำขอยื่นใหม่ถูกถอน/ปฏิเสธ (ตอนนั้นพักอยู่แล้ว) · JB-5 c5c ตั้ง updatedAt ของทั้งสองใบ = เวลาปฏิเสธ |

## ข. ข้อสอบเดิมที่คาดว่าจะแดงเมื่อ b1 ลง (ORACLE-EDIT ที่วางแผน · ยังไม่ทำ)
1. `scripts/qc-trips-t1.6.mts:895` CD-7 `if ("decideBy" in x) bad.push("มี decideBy")` (ตรึง N1 ของใบ a) ⇒ เปลี่ยนเป็น `isoOf(x.decideBy) === DECIDE_BY` (ใบ b §7 [b1]) และแก้ชื่อข้อ
2. `scripts/qc-trips-t1.6.mts:680` `:685` S-3: jobs.ts (LIMITED −1/+8) และ booking-screens.ts (0/+30 สะสม) เกินงบ · minute-jobs.ts อยู่ใน `src/lib/platform` (ต้องห้ามของ a1) ⇒ เพิ่ม `|| fromT16bLane(ROOT, f)` ในทั้งสองที่ (คู่กับ fromT16a2Lane) + import
3. `scripts/qc-trips-t1.6.mts:1453–1455` MV-1 `t16a2ScopeProblems` เทียบ merge-base ⇒ บรรทัดของ b1 ใน cancel-departure.ts/core/DepartureCancel.tsx/ข้อความ/index.ts/booking-screens.ts/jobs.ts ทำให้กลุ่มของ a2 เกินงบ ⇒ แก้ `scripts/trips-lane-t16a2.mts` `t16a2ScopeProblems`/`groupDelta` ให้เทียบถึง `T16B_A2_TIP` (ไม่ใช่ HEAD) เมื่อหาเจอ (หรือหลัง a2 รวม ตัวช่วยนี้ไม่มีผลอยู่แล้ว)
4. ข้อขอบเขตของชุดอื่นที่ใช้ `fromT16a2Lane` (เมื่อ b1 เพิ่มบรรทัด กลุ่ม a2 เกินงบ ⇒ `fromT16a2Lane(cancel-departure.ts …)` กลายเป็น false และไฟล์ b1 ใหม่ (jobs.ts · minute-jobs.ts) ไม่มีใครรับ) ⇒ เพิ่ม `|| fromT16bLane(ROOT, f)` คู่กับทุกจุด:
   `qc-trips-t0.2.mts:315` · `t0.3:339` · `t0.4:475` · `t0.4c:435` · `t0.4d:580 585 587 594` · `t0.6:509` · `t0.7:472` · `t0.8:513` · `t1.1:371` · `t1.2:382` · `t1.3:460 465` · `t1.4:510 515` · `t1.7:462 467` · `t1.7a2:781 786 797` · `t1.8:396 406` · `w1.1:510 515` · `w1.2:832 837` · `w1.2b:892 1237 1240 1245 1285` · `w1.3:683 688` · `w1.4:495 499 507 536` · `w1.4b:549` · `w1.4b2:771 798 1281` · `a1.1:1151 1155 1163 1170` · `a1.2:501 510 518` · `a1.3:981 987 994 1007`
   (ชุดไหนแดงจริงขึ้นกับรายการไฟล์ต้องห้ามของชุดนั้น — ยืนยันในชุดถดถอยเลนเต็มของ b1 · ไม่ได้รันรอบนี้)
5. `scripts/qc-trips-t0.8.mts:518–520` S-9 "jobs.ts ลบ 0" — ไม่แดงถ้าผู้สร้างเคารพงบ jobs.ts −0 (ด่านเดียวกับ S-1 ของใบนี้)
6. ไม่คาดแดง: t1.6 S-6 (b1 ต้องไม่ใช้ now() ใน cancel-departure.ts — SQL ช่วงพักใช้ `${now} - interval` ได้) · S-8 (ข้อความใหม่ต้องไม่มี อัตโนมัติ) · NM-3/NM-7/PC-7 (ยื่นใหม่ในทางร้านยังจด STAFF จากแถวผล)

## ค. ข้อที่เขียวก่อนมีงาน (10 ข้อ · เหตุ)
- **PC-1..PC-8 (8)** ตัวควบคุม: คิดมือ §2.1 (ตัวเลขของข้อสอบเอง) · ฟิกซ์เจอร์ §2.1 จากแถวดิบ (สร้างผ่านบริการ a1/a2 จริง) · ของเดิมที่ OQ99 พึ่ง (ถอน APPROVED ต้อง canDecide · แถวผลกลับ PENDING · updatedAt = นาฬิกาฐาน) · เส้นฐาน SQL ของทางร้าน (REFUND 27 · NO_MONEY 19 คำสั่ง) · ตัวช่วยเลน + ฐานของ b1 (โหมด a2-tip `4352d6c14`) · ฟิกซ์เจอร์ข้ออื่นครบ (17 ร้าน · สำเนา 121/250 แถว) · ตัวควบคุม M5 ฝั่ง STAFF (c7b) · ตัวเรนเดอร์ลิ้นชัก/การ์ด — ต้องเขียวก่อนและหลัง b1 (ถ้าแดงหลัง b1 = b1 ทำของเดิมพัง)
- **S-1** ขอบเขต/งบ §8.1 — ด่านกันถอย: วันนี้ไม่มีบรรทัดของ b1 ⇒ ไม่มีไฟล์นอกตาราง/เกินงบ (มีตัวควบคุม PC-5 ว่าตัวช่วยจับไฟล์นอกตาราง/เกินงบได้จริง)
- **S-3** ทางเงินที่เดียว (ไม่ INSERT TripMoneyEvent/คำขอตรง · ไม่เขียนคอลัมน์เงิน · ไม่แตะ refund.ts money.ts) — ด่านกันถอย: วันนี้ไม่มีบรรทัดเพิ่ม · จะมีความหมายเมื่อ b1 ลง
- ข้ออื่นทั้งหมด (32) แดงแบบ notBuilt (ไม่มี runDepartureCancelDefault / defaultRefundKeyOf / depCancelReconOf / defaultEligibleSql / defaultResolveOne / ช่อง VM / ลงทะเบียน minute-jobs / ข้อความ) · broken 0

## ง. ผลรันรอบ 0 (โค้ดวันนี้ @4352d6c14 + ข้อสอบ · 3 ธ.ค. 2569 · ฐาน QC ของเลน l1)
- `qc-trips-t1.6b`: **42 ข้อ · ผ่าน 10 · notBuilt 32 · broken 0 · crash 0** · PC 8/8 · S 2/7 · P 0/3 · JB 0/14 · RC2 0/4 · WM 0/4 · PM 0/1 · AU 0/1
- ตรวจหลังลบ: 17 ร้านชั่วคราว · ทุกตารางที่มี tenantId = 0 แถว · Tenant/User ชั่วคราว 0 · trigger ชั่วคราว 0 ⇒ `ok`
- `pnpm fitness` 54/54
- ไม่ได้รัน: ชุดถดถอย · typecheck · build (ตามคำสั่ง) · ข้อที่ใช้งานจริงยังไม่เคยวิ่งถึงบรรทัด assert (ต้องรอผู้สร้าง) — โดยเฉพาะ JB-8 (ล็อกแถวรอบรอให้งานไปรอ) · JB-12 (EXPLAIN ด้วย params ที่จับจาก log ของ Prisma) · JB-13 (trigger) เป็นกลไกข้อสอบใหม่ที่ยังไม่พิสูจน์บนโค้ดจริง — ถ้าแดงด้วยเหตุของกลไก ผู้เขียนข้อสอบแก้รอบถัดไป

## จ. ผู้สร้าง รอบ 1 (3 ธ.ค. 2569 · ทรี l1 `wip/trips-t1.6b`)

### จ.1 รูปที่เลือกเอง (ใบเปิดไว้)
- `defaultEligibleSql(now, as = "where" | "held")` — ตัวเดียวทั้งชุดที่เลือกและเหตุที่ไม่ยื่น: "where" = เงื่อนไขชุด §1.2 · "held" = `CASE` คืนเหตุแรกตามลำดับ A5 (ANOMALY → AGENCY_HELD → CURRENCY → OPEN_REFUND → COOLING → CAP) ของแถว PENDING/AGENCY_MONEY_HELD ที่เลยเส้นตาย · NULL = อยู่ในชุด/ยังไม่เลย ⇒ งาน (§1.4) และการ์ด (§6.2) ใช้นิพจน์เดียวกัน
- A13: ตัดใน SQL เฉพาะ "เอเจนซี่ **ที่มีเงิน**" (`collectMode AGENT ∨ agentAccountId` ∧ paid − refunded > 0) + แถว AGENCY_MONEY_HELD ⇒ AGENCY_HELD · เอเจนซี่ไม่มีเงิน (e7) ยังปิดได้ตาม §2.1
- ช่วงพัก: `r."updatedAt" > now − 86,400,000 ms` (ครบ 24 ชม. พอดี = ยื่น · A4) · เพดาน: นับกุญแจในช่วง `prefix||'g'` … `prefix||'h'` ≥ 3 = CAP
- `defaultResolveOne` คืน `"REFUND" | "QUOTED" | "NO_MONEY" | "RACED" | { failed }` · raced = STATE_CONFLICT ใด ๆ ยกเว้น INTEGRITY + เหตุ HAS_MONEY_USE_REFUND / NO_MONEY_USE_CLOSE / AGENCY_NOT_ENABLED / CURRENCY_NOT_THB · failed code = INTEGRITY/OVER_REFUND (จาก details.reason) หรือรหัส · ข้อผิดพลาดฐาน (โยน) ⇒ งานจับแล้วนับ `capCodeOf(e)`
- ใต้ล็อกทาง REFUND: รุ่น n ≥ 3 ⇒ STATE_CONFLICT (raced) · ไม่ตรวจช่วงพักซ้ำใต้ล็อก (แถว PENDING ไม่มีคำขอเปิดให้ถอน/ปฏิเสธระหว่างอ่านกับล็อก)
- audit ของงาน: REFUND `{choice, by, job, departureId, refundRequestId, amountSatang, requestStatus, gen, seq, idemKeyHash = sha256(กุญแจ)}` · NO_MONEY = audit เดิมของ settleNoMoneyInTx + `{job, amountSatang: 0, seq}` (เฉพาะ by SYSTEM_DEFAULT · idemKeyHash = sha256(งาน:แถวผล:รุ่นการจอง))
- งาน: ร้าน = DISTINCT tenantId ที่มีแถว PENDING/AGENCY_MONEY_HELD เลยเส้นตาย (ดัชนีบางส่วน cancelDecideBy) · หมุน floor(now/15 นาที) % จำนวนร้าน · keyset (cancelDecideBy, bookingId) หน้า 200 · เพดานนับการจองที่ลงมือ (รวม raced/failed) · นับ held 1 คำสั่ง/ร้านหลังเดิน (ร้านที่ถูกตัดด้วย deadline ไม่นับ) · deadline ผ่านแล้วตั้งแต่เริ่ม ⇒ ไม่อ่านอะไร `more = true` (A16) · `reportFailures` ครั้งเดียว · ทั้งงานห่อ try ⇒ ไม่ throw
- `depCancelReconOf` ใช้รูปแถวชั่วคราว A6 ตรงตัว · REQUESTED นับใน "รออนุมัติ" (เพื่อ กำลังคืน = รออนุมัติ + ต้องโอน เสมอ · P-3) · ค่าไม่ใช่จำนวนเต็มบวก ⇒ 0
- การ์ด: `systemStatusOf` คิวรีเพิ่ม 2 (แถวผล+การจอง+คำขอ+เหตุ · ยอดย้ายจาก AuditLog) · `cooling` = จำนวนเหตุ COOLING (A7)
- ลิ้นชัก: `coolingUntil` คิดเฉพาะแถวผล PENDING (คำขอติดป้ายที่ WITHDRAWN/REJECTED ล่าสุดของการจอง + 24 ชม. > now) — แถวผล REFUND ที่ payTx ถอน+ยื่นใหม่ไม่ขึ้นบรรทัดพัก · `by` อ่านในคิวรีเดิม (บรรทัดเพิ่ม) · `canWithdrawForMove` = REFUND ∧ คำขอ QUOTED/APPROVED ∧ MOVE_DATE ∈ options ∧ ไม่ใช่เอเจนซี่ ∧ can.refund ∧ can.approve
- testid ใหม่ (ลง inventory ใน b2 ตาม A23): `trips-depcancel-system` `trips-depcancel-notfiled` `trips-depcancel-cooling` `trips-depcancel-recon` `trips-bk-depcancel-by` `trips-bk-depcancel-withdraw` `trips-bk-depcancel-cooling`

### จ.2 ทางเบี่ยงจากถ้อยคำใบ (ผลเท่ากัน · ผู้คุมตัดสิน) 🔴
- **งบลบ −6 ของ cancel-departure.ts ไม่พอแบบตามใบ** — แบบตามใบต้องแก้ 9 บรรทัดเดิม: ลายเซ็น fileFullRefundInTx (เพิ่ม `by?`/`approveUpTo?`) · autoApproveUpTo · ด่าน INTEGRITY · `"by" = 'STAFF'` · audit ของ settleNoMoneyInTx · resolve ของร้านส่ง `"STAFF"` · payload offered · madeEvt/audit ของยื่นใหม่ใน payTx (2) ⇒ ทำแบบนี้ (ลบ 6 พอดี):
  1. **ไม่เพิ่มพารามิเตอร์** `by`/`approveUpTo` — ตัดสินในตัว fileFullRefundInTx จากผู้กระทำ: ผู้กระทำ SYSTEM `trips.departureCancelDefault` ⇒ by SYSTEM_DEFAULT + `approveUpTo = payableOfSnapshot ?? 0` · `lateMoney` (ยื่นใหม่ payTx) ⇒ by คงค่าเดิม (`COALESCE(null, "by")`) · อื่น (ร้าน) ⇒ STAFF ⇒ บรรทัด resolve ของร้านไม่ต้องแก้ · `autoApproveUpTo: late ? 0 : approveUpTo` · INTEGRITY คาด QUOTED เมื่อ `late ∨ amount > approveUpTo ∨ lateReceiptOf` — ผลเงินเท่ากับใบ §2 ทุกทาง
  2. offered `decideBy`: เติมด้วยคำสั่งใหม่หลังลูปแถวผล (`for (const e of evts) if (offered) e.payload.decideBy = …`) แทนแก้บรรทัด payload
  - ถ้าผู้คุมต้องการลายเซ็นตามใบ ⇒ ต้องขยายงบลบเป็น −9 (หรือ −8 ถ้าคงข้อ 2)
- ยื่นใหม่ใน payTx: อ่าน `by` ของแถวผลหลังยื่น (คำสั่งเพิ่ม 1) แล้วใช้ใน madeEvt/audit
- `booking-screens.ts` ไม่แตะ (A3 · ส่ง gate/can ครบแล้ว)

### จ.3 ตัวเลข §2.1 ที่โค้ดได้ (qc-trips-t1.6b JB-1 JB-2 JB-7 JB-14 RC2-1..3 ผ่าน · ตรวจจากแถวจริง)
- งานรอบ 1 (NOW_J1): refunds 4 · refundsAwaitingApproval 1 · noMoney 2 · raced 0 · held {AGENCY_HELD 1} · failed [] · more false · รอบ 2 ทันที: ทุกตัว 0 + AGENCY_HELD 1
- e1 APPROVED g0 410,000 (pt 60,000) · e2 APPROVED 210,000 (pt 0 · งวดไม่แตะ) · e3 NO_MONEY · e4 QUOTED 173,000 (pt 25,317) · e7 NO_MONEY · e9 APPROVED g0 410,000 · e12 APPROVED 123,000 (pt 18,000) → สลิป ⇒ ยื่นใหม่ QUOTED 173,000 · แถวผลยัง SYSTEM_DEFAULT · VAT = Σ ใบรับ · e5 e6 e8 e10 e11 ไม่แตะ · ไม่มี TripMoneyEvent/อีเวนต์ trips.payment.*/ServiceMessageLog ใหม่
- ที่นั่ง dB 10 → 7 · e9: ถอนที่ NOW_W ⇒ +23 ชม. COOLING 1 · +24 ชม. + 1 ms ⇒ g1 APPROVED 410,000
- การ์ด dB หลังทุกขั้น: systemRefund 5 · systemClosed 2 · notFiled {AGENCY_HELD 1} · cooling 0 · recon held 2,296,000 = คืนแล้ว 410,000 + กำลังคืน 1,376,000 (รออนุมัติ 346,000 · ต้องโอน 1,030,000) + ย้าย 410,000 + ยังรอ 100,000 = ยอดอิสระจากแถวเงิน (RC2-3)
- JB-12: งานบนร้าน M 82 คำสั่ง (เพดานชั่วคราว 172) · EXPLAIN ไม่ seq scan

### จ.4 ผลรัน (โค้ด d265ec11c · ฐาน QC ของเลน l1)
- `qc-trips-t1.6b`: **42/42 ผ่าน** · notBuilt 0 · broken 0 · หลังลบ ok
- `qc-trips-t1.6`: 121/125 — แดง S-3 (jobs.ts เกินงบ a1 ⇒ ORACLE-EDIT ข.2) · CD-7 (มี decideBy ⇒ ข.1) · MV-1 (minute-jobs.ts/jobs.ts/ไฟล์ข้อสอบ b1 นอกตาราง a2 ⇒ ข.3) · **PG-8 (ไม่อยู่ในแผน ข.)**: `/Moved/i` บนการ์ด en ชนบรรทัดกระทบยอด §6.2 "…moved to another departure THB {moved}" (ฝั่ง th ผ่าน — "ย้ายไปรอบอื่น" ไม่ใช่ "ย้ายแล้ว") · ข้อนี้ตรึง H6 ของ a1 (a1 ไม่แสดงจำนวนย้าย) ซึ่งใบ b1 §6.2 เปลี่ยนแล้ว ⇒ เสนอ ORACLE-EDIT ข.5: PG-8 ตรวจ en เฉพาะนอก `trips-depcancel-recon` (ผู้สร้างไม่เลี่ยงถ้อยคำ)
- `qc-trips-t1.8`: 108/108 · `qc-trips-w1.4b`: 130/132 — S-1 S-3 แดงจากไฟล์ข้อสอบ `scripts/qc-trips-t1.6b.mts` `scripts/trips-lane-t16b.mts` เท่านั้น (commit ผู้เขียนข้อสอบ cd5cf2683 · ไม่ใช่โค้ด b1) ⇒ ข.4
- typecheck ครั้งเดียว: 0 error · exit 0 · `pnpm fitness` 54/54

## ฉ. ผู้สร้าง รอบ 2–3 (มติผู้คุมรอบ 3 M1–M7 · รอบ 4)
r2 = `a4ab59180` · r3 = commit ถัดจาก `727369845` (typecheck 0 exit 0 · fitness 54/54) · ฐานงบ = merge-base `4352d6c14`

### ฉ.1 สิ่งที่เปลี่ยน
- **M1** `fileFullRefundInTx`: ผู้กระทำที่ไม่ใช่ STAFF · ไม่ใช่งาน `trips.departureCancelDefault` · ไม่ใช่ทาง `lateMoney` ⇒ `abort("STATE_CONFLICT","INTEGRITY")` ก่อนยื่น (ปิดเมื่อไม่รู้จัก · ไม่ตกเป็น STAFF + เพดาน INT4)
- **M2** `defaultResolveOne` ทางมีเงิน · ลำดับใต้ล็อก: การจอง FOR UPDATE → ตรวจรุ่น/รอบ/สถานะ/เงิน/สกุล/เอเจนซี่ → แถวผล FOR UPDATE ยัง PENDING → `openRefundOf` → **ตรวจชุดซ้ำ** (`count(*)` ของแถวผลนี้ JOIN รอบ+การจอง `WHERE defaultEligibleSql(now)` ทั้งชุด รวมช่วงพัก 24 ชม.) ≠ 1 ⇒ `abort("STATE_CONFLICT")` ⇒ งานนับ `raced` (ไม่ยื่นทับการถอนเพื่อย้าย) → นับรุ่น n → ยื่น · คำสั่ง +1 ต่อแถวมีเงิน (JB-12 = 84 · เพดาน 172)
- **M3** `runDepartureCancelDefault`: เพดานต่อร้านนับเฉพาะผลสำเร็จ (REFUND/QUOTED/NO_MONEY) · raced/failed ไม่กินเพดาน ⇒ แถวล้มถาวรไม่บังแถวปกติ · `failed` ของผลงานยังนับทุกรอบ · รายงาน ops (`reportDepartureCancelFailures`) ลดซ้ำด้วยเครื่องหมาย `<outcomeId>@<floor(now ที่ฉีด / 1 วัน)>` ใน detail ของ OpsEvent (source `trips.jobs` · message ขึ้นต้นชื่องาน) — พบใน 200 รายงานล่าสุดของงาน ⇒ ไม่รายงานซ้ำ · ไม่อ่านนาฬิกาฐาน · ความล้มทั้งงาน (tenantId "") รายงานทุกครั้ง · **ขอบ:** detail เก็บเครื่องหมายได้ ≤ 60 แถวต่อรายงาน (DETAIL_MAX 4000) ⇒ แถวล้มใหม่เกิน 60 ในรอบเดียว ส่วนเกินรายงานในรอบถัดไป (ไม่หาย · มติรอบ 4 รับ)
- **M4** `defaultEligibleSql` เพิ่ม `sane` ใน `sold`: `paid − refunded > 0` ∨ (`paid − refunded = 0` ∧ `d.sold ≥ ที่นั่งของ snapshot`) · ที่นั่ง = Σ `lines[].qty` ของ `kind = 'SEAT'` ∧ `usesCapacity ≠ false` (สูตรเดียวกับ `seatsOfSnapshot` · ไม่ใช่ array/ไม่ใช่ตัวเลข ⇒ 0) ⇒ เงินติดลบ / ไม่มีเงินแต่ sold < ที่นั่ง ไม่อยู่ในชุด ⇒ held = ANOMALY (การ์ด notFiled.ANOMALY)
- **M5** (ระดับปุ่มเท่านั้น · มติรอบ 4) `canWithdrawForMove` = REFUND ∧ คำขอ QUOTED/APPROVED ∧ MOVE_DATE ∈ options ∧ ไม่ใช่เอเจนซี่ ∧ refund.request ∧ refund.approve ∧ `booking.edit` ∧ `movableNow` (snapshot มี X16 ∧ `moveTargetsOf` มีปลายทาง problem = null) · บริการถอนไม่แตะ (refund.ts)
- **M6** ถังเดียว `reconBucketOf(choice, status)` ใน core: DONE · AWAITING = REQUESTED/QUOTED · TRANSFER = APPROVED/EXECUTING/FAILED · ใช้ทั้ง `depCancelReconOf` (ยอด) และจำนวน `awaitingApproval`/`approved` (qa/c) ของการ์ด · ยอดบนบรรทัดสถานะอ่าน `s.recon.awaitingApprovalSatang`/`s.recon.toTransferSatang` · ลบฟิลด์ VM `toTransferSatang` `awaitingApprovalSatang` (ไม่มีผู้อ่าน)
- **M7** UPDATE แถวผลใน `fileFullRefundInTx` เก็บผลแล้วตรวจ 1 แถว · ไม่ใช่ ⇒ `abort("STATE_CONFLICT","INTEGRITY")`

### ฉ.2 งบ (r3 · เทียบ 4352d6c14)
cancel-departure.ts +179/−13 (งบ +225/−16) · cancel-departure-core.ts +39/−0 (+45) · jobs.ts +137/−0 (+175) · DepartureCancel.tsx +39/−2 (+90/−2) · ไฟล์อื่นไม่เปลี่ยนจาก r1

### ฉ.3 ผลรัน r3
- `qc-trips-t1.6b` 36/42 — WM-1..4 PM-1 (ฟิกซ์เจอร์ `wd` ไม่มี booking.edit ⇒ M5 · รอผู้เขียนข้อสอบ) · S-1 (ตัวตรวจงบยังเป็น +190/−6 ของใบเดิม · มติรอบ 3/4 ขยายเป็น +225/−16 ⇒ รอ ORACLE-EDIT) · JB 14/14 · RC2 4/4 · ตัวเลข §2.1 ไม่เปลี่ยน

## ช. ผู้เขียนข้อสอบ รอบ 1 (3 ธ.ค. 2569 · มติรอบ 2–4)
- รวม `session/trips` (มี a2 แล้ว 8aa92df29) เข้า `wip/trips-t1.6b` — ledger อย่างเดียว ไม่ชน · ฐานของ b1 = merge-base `8aa92df29` (โหมด merge-base) · src เทียบฐาน = ตัวเลขผู้สร้าง r3 ตรง (cancel-departure +179/−13 · core +39 · jobs +137 · minute-jobs +7 · index +5 · DepartureCancel +39/−2 · ข้อความ +15/+15)
- **งบ** `trips-lane-t16b.mts`: cancel-departure +225/−16 · jobs +175 · DepartureCancel +90/−2 · ข้อความ +24/ไฟล์ · อื่นตาม §8.1 · ตัวควบคุมขอบงบ (พอดี = ผ่าน · +1 / ลบ +1 = ไม่ผ่าน) ทุกไฟล์ · T16B_ORACLE เพิ่มไฟล์ข้อสอบที่แก้ในรอบนี้
- **ข.1** t1.6 CD-7: offered ต้องมี `decideBy` = DECIDE_BY (ขาด/ผิด ⇒ แดง) · **ข.2** t1.6 S-3 สองจุด + ตัวควบคุม t16b · **ข.3** `t16a2ScopeProblems`: หลังรวม a2 ⇒ ช่วงคงที่ `merge-base(a2tip, พ่อแรกของ commit ที่รวม)`…`4352d6c14` (= fce35c1f5…4352d6c14) ตัวตัดสินเดิมแยกเป็นบริสุทธิ์ `t16a2ProblemsOfRows` + ตัวควบคุมแถวสังเคราะห์ (MV-1 ต้องผ่าน) · `fromT16a2Lane`/`groupDelta` ไม่ต้องแก้ · **ข.4** เติม `fromT16bLane` เฉพาะ 12 จุดที่วิเคราะห์แล้วแดงจริง: a1.1:1151 1163 · a1.2:501 510 · a1.3:981 994 · t0.4d:587 · w1.2b:1237 · w1.4:495 · w1.4b:549 · w1.4b2:771 · t1.8:396 (เหตุ: ไฟล์ข้อสอบ b1 สองไฟล์ · cancel-departure.ts −13 เกินงบลบ a2 · jobs/minute-jobs ในตัวตรวจที่ไม่มี t18) · **ข.5** t1.6 PG-8 คำ ย้ายแล้ว/Moved ตรวจนอก `trips-depcancel-recon`
- ฟิกซ์เจอร์ `wd` + `trips.booking.edit` (M5) · WM-5: `wdne` (ไม่มี edit) / `wx` (สินค้าไม่มีรอบปลายทาง) ⇒ ไม่มีปุ่ม
- ข้อใหม่: MR-1 (M1 · ดักคอมไพล์ CJS ของ tsx ส่งออก fileFullRefundInTx/txOf/lockOutcomeTx โดยไม่แก้ไฟล์) · MR-2 (M2 แข่งกำหนดลำดับ ล็อก Y + pg_stat_activity) · MR-3 (M3 101 ล้ม + 1 ปกติ · รายงาน [60, 41, ไม่มี, วันถัดไป 60]) · MR-4 (M4) · MR-6 (M6) · MR-7 (M7 trigger RETURN NULL) · MR-13 (A13) · RV-1 เขตเวลา · RV-2 collation · RV-3 ระบาย outbox · JB-12 เพดาน 90 (วัด 84)
- ข้อเท็จจริง: TimeZone ฐานเลน = GMT (ค่าเริ่ม · ออฟเซ็ต 0) ⇒ updatedAt ของถอนห่างนาฬิกาจริง −66 ms · ช่วงพัก 24 ชม. จริง · collation = default ของฐาน C.UTF-8 ⇒ ช่วง 'g'…'h' ถูก (กุญแจล่อ …gz:g0 / …:G0 อยู่นอกช่วง) · `returnSoldInTx` เมื่อ sold < ที่นั่ง ⇒ STATE_CONFLICT (ไม่สำเร็จ · ทางร้าน NO_MONEY ก็ STATE_CONFLICT) · ระบายอีเวนต์ของงานด้วยตัวรับจริง ⇒ ไม่มี ServiceMessageLog/บัญชีใหม่
- **ผลรัน** (`/root/trips-runs/l1-t16b1-r1/summary.txt`): รันแรก t1.6b 52/53 (RV-1 แดงเพราะข้อสอบเองเทียบชื่อโซน "UTC" แต่ฐาน = "GMT" ออฟเซ็ต 0 — แก้ข้อให้ตัดสินจากออฟเซ็ต · พฤติกรรมผ่านทุกข้อ) · ถดถอยเลน: t1.6b 53/53 · t1.6 125/125 · w1.4b2 w1.4b t1.8 w1.4 t1.7a2 w1.2b w1.3 t1.7 t0.4d t0.4c t1.1 t0.5 t0.4 t0.3 t0.2 t0.1 เขียวหมด · fitness 54/54 · แดง: t1.9 S-1 S-4 (ไฟล์ b1 · ชุดไม่มีตัวช่วยเลน · ไม่มีมติ) + R-7 (แข่งพร้อมเพย์ของ T1.9a · รู้แล้ว) · w1.2 a1.3 t1.4 w1.1 a1.2 t1.3 t0.8 t0.7 a1.1 t1.2 t0.6 = ฐานเลื่อน (A1.4a1 รวมระหว่างรัน · ไฟล์ A1.4 ล้วน)
- **หลังรวม session/trips 073e74387** (merge c1d61f838 · ฐาน b1 = 08f18296c · ชุดข้อสอบรวมแบบ union fromT16bLane + fromA14Lane · src jobs.ts/index.ts/minute-jobs.ts = ส่วนเพิ่มคนละที่ ไม่ทับ): t1.6b 53/53 · t1.6 125/125 · t0.4 107/107 · ชุดที่แดง/แตะทั้งหมดเขียว · fitness 54/54 · แดงคงเหลือ: a1.4a1 S-1 S-3 + t1.9 S-1 S-4 (ไฟล์ b1 · ชุดไม่มี fromT16bLane · รอมติ) · t0.7 S-11 (capacity.ts ของ A1.4 · ไม่ใช่ b1)

## ซ. ผู้สร้าง รอบ 4 (มติผู้คุมรอบ 5 Q1–Q4 · 4 ธ.ค. 2569)
ฐานงบ = merge-base `1069a784a` (session/trips) · ไม่แตะงาน/ยอด/สถานะ/สิทธิ์ · ไม่แตะ refund.ts money.ts booking-screens.ts inventory

### ซ.1 สิ่งที่เปลี่ยน
- **Q1** `depCancelReconOf`: แถวรับธง `review` (การ์ด: `nf = 'ANOMALY'` จาก `defaultEligibleSql(now,"held")` ตัวเดิม) ⇒ ถังใหม่ `reviewSatang`/`reviewCount` · แยก `waitingSatang` = `pendingSatang` (PENDING) + `agencySatang` (AGENCY_MONEY_HELD) พร้อมจำนวน `pendingCount`/`agencyCount` · `held = คืนแล้ว + กำลังคืน + ย้าย + ยังรอ + ต้องตรวจ` · ฟิลด์เดิม 7 ตัวคงนิยาม (ไม่มี ANOMALY ⇒ ค่าเท่าเดิมทุกสตางค์)
  - **ถังศูนย์:** บรรทัด "ต้องตรวจ" ต่อท้ายสมการ**เมื่อ reviewCount > 0 เท่านั้น** (นับราย ไม่ใช่ยอด — ANOMALY เงินติดลบได้ยอด ฿0.00 แต่ยังเห็นราย) · §2.1 ไม่มี ⇒ สมการเหมือนใบทุกตัวอักษร + วงเล็บแยกกลุ่มของ "ยังรอ" (Q2)
  - ลิ้นชัก: `BookingCancelChoiceVM.anomaly` (คิวรีเดิม JOIN TripBooking + นิพจน์ held เดียวกับการ์ด) ⇒ คอมโพเนนต์คืนส่วนหัว + คำเตือน `trips-bk-depcancel-anomaly` เท่านั้น (ไม่มีฟอร์มย้าย · ไม่มี "ยังคืนเงินเต็มได้" · ไม่มีปุ่มทางออก)
- **Q2** en "filed a full refund request" · ICU plural ใน `system` `notFiledWhy.*` (+ th "ราย") · `reconWaitingSplit` แสดงเมื่อมีกลุ่มเอเจนซี่หรือต้องตรวจ: "(รอทางเลือก {a} ราย ฿p · เอเจนซี่ถือเงิน {m} ราย ฿q)" · ลิงก์ `trips-depcancel-list` แสดงเมื่อ `pending > 0`
- **Q3** `BookingCancelChoiceVM.quotedWhy` (เฉพาะ REFUND + QUOTED + by SYSTEM_DEFAULT): LATE_MONEY = `receivedAfterCancelOf` (ตัวเดียวกับด่านใน fileFullRefundInTx) · OVER_SALE = ยอดคำขอ > `payableOfSnapshot` · บรรทัด `trips-bk-depcancel-quoted-why` ต่อเหตุ · คิวรี +1 เฉพาะลิ้นชักของคำขอ QUOTED ที่ระบบยื่น · กรณีเหลือ (ใบรับ `rcv:late:` อย่างเดียว) ⇒ ไม่มีบรรทัด
- **Q4** ฟอร์มถอนอยู่ใน `<details data-testid="trips-bk-depcancel-withdraw-step">` (กรอบเส้นประสีเตือน · summary ข้อความสีเตือน ≠ ปุ่ม BTN "บันทึกว่าโอนคืนแล้ว") · เปิดแล้วเห็นผล (พัก {h} ชม. จาก `DEFAULT_COOLDOWN_MS`) + ปุ่ม "ยืนยันถอน…" · ฟอร์ม/testid `trips-bk-depcancel-withdraw`/hidden เดิมอยู่ใน HTML ตั้งแต่แรก (ไม่ต้องใช้ JS)
  - `{h}` แทนเลข 24 ตรง ๆ: ค่ามาจากค่าคงที่เดียวกับงาน — หมายเหตุ: ตัวตรวจ t1.6 S-8 (ห้ามสัญญาระยะเวลาคืนเงิน) จับ "คืน…24 ชั่วโมง" แบบตัวเลขตรง ๆ เป็นบวกปลอม (ข้อความนี้บอกว่าระบบ*จะไม่*ยื่น ไม่ใช่สัญญาระยะเวลาโอน) — ผู้คุมตัดสินว่ารับได้หรือให้ข้อสอบแยกกรณี

### ซ.2 ข้อความที่เพิ่ม/แก้ (ฉบับเต็ม)
| คีย์ `trips.depCancel.*` | th | en |
|---|---|---|
| bySystemRefund (แก้ en) | ระบบยื่นคืนเงินเต็มเมื่อเลยกำหนด — แจ้งลูกค้าเอง | The system filed a full refund request after the deadline — tell the customer yourself |
| system (แก้ en) | ระบบยื่นคืนให้ {a} ราย · ปิดให้ {b} ราย — แจ้งลูกค้าเอง | The system filed refund requests for {a, plural, one {# booking} other {# bookings}} and closed {b, plural, one {# booking} other {# bookings}} — tell these customers yourself |
| notFiledWhy.AGENCY_HELD | เอเจนซี่ถือเงิน {n} ราย | Agency holds the money: {n, plural, one {# booking} other {# bookings}} |
| notFiledWhy.CURRENCY | สกุลเงินอื่น {n} ราย | Other currency: {n, plural, …} |
| notFiledWhy.OPEN_REFUND | มีคำขอคืนเงินค้าง {n} ราย | Open refund request: {n, plural, …} |
| notFiledWhy.CAP | ถูกถอนหรือปฏิเสธครบจำนวนครั้งแล้ว {n} ราย | Withdrawn or rejected too many times: {n, plural, …} |
| notFiledWhy.ANOMALY | ข้อมูลเงินหรือที่นั่งของการจองผิดปกติ — ต้องตรวจ {n} ราย | Booking money or seat data is inconsistent — needs review: {n, plural, …} |
| reconWaitingSplit (ใหม่) | ␠(รอทางเลือก {a} ราย ฿{p} · เอเจนซี่ถือเงิน {m} ราย ฿{q}) | ␠(awaiting a choice: {a, plural, …} THB {p} · agency holds the money: {m, plural, …} THB {q}) |
| reconReview (ใหม่) | ␠+ ต้องตรวจ (ข้อมูลเงินหรือที่นั่งผิดปกติ) {n} ราย ฿{x} | ␠+ needs review (money or seat data inconsistent): {n, plural, …} THB {x} |
| anomaly (ใหม่) | ข้อมูลเงินหรือที่นั่งของการจองผิดปกติ — ต้องตรวจ | Booking money or seat data is inconsistent — needs review |
| quotedWhy.LATE_MONEY (ใหม่) | รอผู้มีสิทธิ์อนุมัติคืนเงิน เพราะมีเงินเข้าหลังร้านยกเลิกรอบ | A person with refund approval rights must approve: money arrived after the shop cancelled the departure |
| quotedWhy.OVER_SALE (ใหม่) | รอผู้มีสิทธิ์อนุมัติคืนเงิน เพราะยอดคืนเกินยอดขาย | A person with refund approval rights must approve: the refund exceeds the sale amount |
| withdraw (เดิม · ตอนนี้เป็นหัว details) | ถอนคำขอคืน ฿{x} เพื่อย้ายรอบ | Withdraw the THB {x} refund request to move the booking |
| withdrawEffect (ใหม่) | ก่อนถอน: คำขอคืน ฿{x} จะถูกถอน และระบบจะไม่ยื่นคืนเงินใหม่ {h} ชั่วโมง — บันทึกการย้ายภายในเวลานี้ | Before you withdraw: the THB {x} refund request will be withdrawn and the system will not file a new refund for {h} hours — record the move within that time |
| withdrawConfirm (ใหม่) | ยืนยันถอนคำขอคืน ฿{x} | Confirm: withdraw the THB {x} refund request |
("{n, plural, …}" = `{n, plural, one {# booking} other {# bookings}}` · ␠ = ขึ้นต้นด้วยช่องว่าง)

### ซ.3 ข้อความที่เรนเดอร์จริง (DepartureCancelStatus/BookingCancelChoice ผ่าน renderToStaticMarkup + NextIntlClientProvider · VM สังเคราะห์ที่ recon มาจาก `depCancelReconOf` จริง)
- §2.1 th: "…เลยกำหนดแต่ระบบไม่ยื่นให้ 1 ราย — ร้านต้องตัดสิน · เอเจนซี่ถือเงิน 1 ราย เงินที่รับไว้ ฿22,960.00 = คืนแล้ว ฿4,100.00 + กำลังคืน ฿13,760.00 (รออนุมัติ ฿3,460.00 · ต้องโอน ฿10,300.00) + ย้ายไปรอบอื่น ฿4,100.00 + ยังรอ ฿1,000.00 (รอทางเลือก 0 ราย ฿0.00 · เอเจนซี่ถือเงิน 1 ราย ฿1,000.00)" · ไม่มีลิงก์ (รอทางเลือก 0)
- §2.1 en: "…The system filed refund requests for 5 bookings and closed 2 bookings — tell these customers yourself Past the deadline but not filed by the system: 1 — the shop must decide · Agency holds the money: 1 booking Money received THB 22,960.00 = refunded THB 4,100.00 + being refunded THB 13,760.00 (awaiting approval THB 3,460.00 · to transfer THB 10,300.00) + moved to another departure THB 4,100.00 + still waiting THB 1,000.00 (awaiting a choice: 0 bookings THB 0.00 · agency holds the money: 1 booking THB 1,000.00)"
- §2.1 + ANOMALY 1 ราย (PENDING ฿2,500 เลยกำหนด) th: "…เงินที่รับไว้ ฿25,460.00 = … + ยังรอ ฿1,000.00 (รอทางเลือก 0 ราย ฿0.00 · เอเจนซี่ถือเงิน 1 ราย ฿1,000.00) + ต้องตรวจ (ข้อมูลเงินหรือที่นั่งผิดปกติ) 1 ราย ฿2,500.00 ดูการจองที่ยังรอทางเลือก"
- ข้อจำกัดที่รู้: บรรทัดสถานะเดิม "รอทางเลือก {a}" นับแถวผล PENDING รวมราย ANOMALY (a = 1 ในตัวอย่าง) — วงเล็บของกระทบยอดแยกเป็น 0 + ต้องตรวจ 1 · ไม่แก้นิยามจำนวนเดิมเพราะลิงก์/ตัวกรองรายการใช้นิยามเดียวกัน

### ซ.4 งบ (เทียบ 1069a784a)
cancel-departure.ts +191/−13 (≤ +255/−16) · cancel-departure-core.ts +45 (≤ +60) · DepartureCancel.tsx +68/−2 (≤ +130/−2) · th/en trips.json +24/+24 (≤ +34) · ไฟล์อื่นไม่เปลี่ยน

### ซ.5 ผลรัน r4 (ฐาน QC ของเลน l1)
- `qc-trips-t1.6b` **53/53** exit 0 (S งบ/ข้อความผ่าน · RC2/P ตัวเลข §2.1 ไม่เปลี่ยน · WM ถอนผ่านฟอร์มใน details ได้)
- `qc-trips-t1.6` 124/125 exit 1 — แดง **PG-2** เท่านั้น: ข้อตรึงลิงก์ `trips-depcancel-list` บนรอบ dAC (รอทางเลือก 0) ⇒ Q2 ตั้งใจซ่อนลิงก์เมื่อรอ 0 ⇒ ต้อง ORACLE-EDIT (ตรวจลิงก์เมื่อ pending > 0 · ไม่มีลิงก์เมื่อ 0)
  - รันแรกของ r4 แดง S-8 เพิ่ม (เลข "24 ชั่วโมง" หลังคำ "คืน" ใน withdrawEffect = บวกปลอมของตัวตรวจ "สัญญาระยะเวลาคืนเงิน") ⇒ เปลี่ยนเป็น `{h}` จาก DEFAULT_COOLDOWN_MS (ข้อความที่เรนเดอร์ยังเป็น 24) — ผู้คุมตัดสิน
- typecheck ครั้งเดียว: 0 error · exit 0 · `pnpm fitness` 54/54 exit 0
- ไม่ได้ตรวจ: เบราว์เซอร์จริง (หน้าตา details/summary · 390) · การ์ด ANOMALY จากฐานจริง (ตัวอย่างข้างบนเป็น VM สังเคราะห์) · ข้อสอบเฉพาะ Q1–Q4 = ผู้เขียนข้อสอบรอบ 3

## ฌ. ผู้เขียนข้อสอบ รอบ 3 (มติรอบ 5–6 · 4 ธ.ค. 2569)
- รวม `session/trips` 2001d4d08 (ledger อย่างเดียว) · งบ `trips-lane-t16b.mts` + t1.6b PC-5: cancel-departure +255/−16 · core +60 · DepartureCancel.tsx +130/−2 · ข้อความ +34/ไฟล์ (ตัวควบคุมพอดี/+1/ลบ +1) · src จริง +191/−13 · +45 · +68/−2 · +24/+24
- t1.6 PG-2 (ORACLE-EDIT อนุมัติ): dAC (PENDING 0) ไม่มีลิงก์ · รอบใหม่ dPG2 (PENDING 2) มีลิงก์ · t1.6 S-8: ตรวจซ้ำหลังแทนค่า `{ตัวแปร}` เฉพาะคีย์ที่ b1 เพิ่ม/แก้ (เทียบฐาน b1) · ยกเว้น `depCancel.withdrawEffect` เท่านั้น + ตัวควบคุม
- t1.6b ข้อใหม่ (แถวจริง → คอมโพเนนต์จริง): Q1-1 (dB = สมการใบทุกตัวอักษร) · Q1-2 (ร้าน QA = §2.1 ซ้ำ + ANOMALY 3 ราย: qan −1,000 จากใบเงินจริง · qas ที่นั่ง 99 > sold · qac จ่ายแต่ CANCELLED) · Q1-3 · Q1-4 · Q2-1 · Q2-2 · Q3-1 · Q4-1 · S8R-1
- **ข้อบกพร่องสินค้า (Q1-2 แดง):** `depCancelReconOf` ตัดยอดติดลบเป็น 0 (`pos()`) ⇒ QA.B เงินที่รับไว้ ฿27,060.00 (2,706,000) แต่ยอดอิสระจากใบเงิน ฿27,050.00 (2,705,000) · ต้องตรวจ ฿4,100.00 (410,000) แต่ใบเงินสุทธิของ 3 ราย 409,000 (qan −1,000 · qas 0 · qac 410,000) · Δ 1,000 สตางค์ = ยอดติดลบของ qan ที่หายจากสมการ (สมการบนจอยังลงตัวในตัวเอง)
- ข้อเท็จจริง: c9a (ใบรับ `rcv:late:` อย่างเดียว · QUOTED โดยระบบ) ⇒ quotedWhy [] ไม่มีบรรทัดเหตุ · ฟอร์มถอนใน `<details>` ไม่มี `action` (ส่งผ่าน onSubmit) ⇒ เปิดขั้นยืนยันได้โดยไม่ใช้ JS แต่กดยืนยันโดยไม่มี JS ไม่ถอน (แบบเดียวกับปุ่มบันทึกโอน/อนุมัติเดิม) · QA.B บรรทัดสถานะ "รอทางเลือก 3" + ลิงก์ ขณะที่วงเล็บกระทบยอด "รอทางเลือก 0 ราย" (หนี้มติรอบ 6)
