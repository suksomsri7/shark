# wo-notes — TRIPS S1.2 a2a (ผูกคำขอผู้ให้บริการกับการจอง: PENDING + ที่ถือ + คำขอ + ก้อนทุน · ธงขาย · เวลา · X31)

ใบ `ledger/trips-briefs/S1.2-current.md` · ข้อสอบ `scripts/qc-trips-s1.2a2a.mts` (74/74 · ผู้คุมอนุมัติเพิ่ม C-5 หลังสร้าง) · **ยังไม่มีผู้ออกธงใน `src/` ⇒ ทุกช่องทางยังขายสินค้าผู้ให้บริการไม่ได้** · ไม่มี migration

## ทำอะไร
- ใหม่ `trips/supplier-sale.ts` — ธงขาย (`supplierSaleGrant` `supplierSaleAllows`) + ทุน/ก้อนคำขอของบรรทัด (`prepareSupplierSaleLine` · นอก tx · 3 คำสั่ง) + INSERT คำขอ (`insertSupplierRequestInTx`) · ไฟล์เดียวของ trips ที่ import โมดูล supplier
- `booking.ts` ธงตัดสินตอนถือและตอนยืนยัน → ผนึก `PreparedConfirm.supplierSale` · `lockProductsInTx` เทียบผู้ขายใต้ล็อก · ที่ถือ `PAYMENT → SUPPLIER_REQUEST` (CAS) · คำขอเขียนหลังโค้ดส่วนลด ก่อน outbox · `changeTripBooking` ปฏิเสธการจองที่มีก้อน `supplier`
- `capacity.ts` ด่านถือรับธงเฉพาะเส้นตะกร้า · X31 นับ `SUPPLIER_REQUEST` ไม่มีข้อยกเว้นตะกร้าแรก ไม่มี `retryAfterSec` · เวลาไม่พอ ⇒ ปฏิเสธใต้ 1a
- `capacity-core.ts` `supplierWindowOf` `supplierWindowFor` (รับ `durations` ของรอบ) `supplierPayUntilOf` · `capacity-service.ts` ค่าตั้ง X23 แยกตัว + `payHours`
- `public-booking.ts` ตัดก้อนทุนใน SQL · `platform/pdpa.ts` ไม่ส่งออก `responseTokenHash` · fitness เส้น `trips→supplier`

## API ที่รอบถัดไปเรียก
| ผู้ใช้ | ใช้อะไร |
|---|---|
| **a2b** (ตอบ/รอบใหม่) | `supplierPayUntilOf({now, startsAt, payHours})` — `payHours` จาก**แถวคำขอ** ไม่ใช่ค่าตั้งสด · รอบใหม่: `supplierWindowFor(policies.departures[id].durations, {public, now, startsAt})` แล้วต่ออายุ hold ถึง `holdUntil` ก่อน `reopenRequestInTx` · ป้ายว่าการจองมีคำขอ = `policySnapshot.supplier` (เขียนเสมอแม้ `MISSING`) · ที่ถือของการจองมี `purpose SUPPLIER_REQUEST` 1 แถวต่อการจอง |
| **a3** (อีเมล/งาน) | แถวคำขอเกิดเป็น `DRAFT` version 0 round 1 `channel` EMAIL/LINE/LINK · ยังไม่มี outbox `supplier.request.created` — เพิ่มหลังบล็อก "2g" ใน `finalizeCoreInTx` (มี `respondBy` และ `d.line.supplier` ครบ) |
| **a4 / b1** (จอ) | สิ่งที่ผู้ให้บริการเห็น = `requestSnapshot` เท่านั้น (ชื่อ/จำนวน · ไม่มีเงิน/ข้อมูลบุคคล) · ทุนอยู่ใน `policySnapshot.supplier` ต้องมี `trips.cost.view` |
| **b1** (เปิดหน้าร้าน) | server action หลังตรวจสิทธิ์: `opts.supplierSale = supplierSaleGrant("COUNTER")` ส่งทั้ง `holdTrips` และ `confirmTrips` (หรือ `bookTripsNow` ครั้งเดียว) |
| **b2b** (เปิดเว็บ) | แบบเดียวกันด้วย `supplierSaleGrant("WEB")` ใน `platform/trips-book.ts` (หน้าฝังใช้ ctx WEB อยู่แล้ว) · ห้ามผ่าน `tripSellable.*` (ไม่ส่ง opts ต่อ) · ข้อสอบ F-2 ตรึงรายชื่อไฟล์ที่เอ่ยถึงธง ⇒ ORACLE-EDIT ของใบที่เปิด |

ธงใช้ได้เฉพาะตัว object ที่ออกให้ในกระบวนการเดียวกัน — ห้ามเก็บ/ส่งข้าม request · รหัสใหม่ที่จอต้องแปล (ข้อความไทยอยู่ใน `REASON_TH`): `PRODUCT_SOURCE_CHANGED` `SUPPLIER_TOO_LATE` `SUPPLIER_ARCHIVED` `COST_OVERFLOW` `SUPPLIER_CHANGE_NOT_READY` · `SUPPLIER_REQUEST_FAILED` (ข้อความกลางของรหัส)

## ตัดสินเอง
- เวลาตอบ/ที่ถือคิด**ในธุรกรรมยืนยัน** (ctx.now ของธุรกรรม · สูตรเดียวกับที่ตรวจตอนเตรียม) ไม่ผนึกเวลาไว้ — กันก้อนที่เตรียมทิ้งไว้แล้วยืนยันช้าได้เวลาเก่า
- สินค้าผู้ให้บริการที่ไม่ใช่เดย์ทริปบาทแต่มีธง: ปฏิเสธตั้งแต่เตรียมด้วยรูปเดิม (อ่านชนิด/สกุลจากคำสั่ง `productRefsOf` เดิม) และด่านใต้ล็อกปฏิเสธซ้ำ — ไม่มีทางที่บรรทัดผู้ให้บริการผ่านล็อกโดยไม่มีข้อมูลคำขอ
- `lockProductsInTx` มีธงแต่ไม่รู้ผู้ขายตอนเตรียม ⇒ ปฏิเสธ (ไม่ใช่ปล่อยผ่าน)
- รายการเสริมต่อประเภทคนและที่นั่งฟรี (แยกหลายบรรทัดใน snapshot) รวมเป็นยอดเดียวต่อรายการ/ประเภทคนในคำขอ
- ที่ถือที่ไม่ใช่ `PAYMENT` เปลี่ยนเป็นรอผู้ให้บริการไม่ได้ (`HOLD_EXPIRED`)
- เหตุที่บอกลูกค้าเว็บ: `PRODUCT_SOURCE_CHANGED` `SUPPLIER_TOO_LATE` · ไม่บอก: ผู้ให้บริการถูกเก็บ (`NOT_FOUND`) · ทุนล้น/ข้อมูลไม่ครบ (`VALIDATION` เปล่า)
- เวลาไม่พอสำหรับพนักงาน (รอบเริ่มแล้ว) ใช้เหตุเดียวกัน แต่ปกติด่านเวลาปิดรับเดิมตอบก่อน

## หนี้ / ส่งต่อ
- **a2b**: ที่ถือหมด ⇒ การจอง EXPIRED ที่นั่งคืน แต่แถวคำขอยัง `DRAFT` (ข้อสอบ T-3 พิมพ์ไว้) · ยกเลิก/ปฏิเสธโดยร้าน (`cancelTripBooking` · `approveTripBooking` REJECT) ยังผ่านโดยไม่ปิดคำขอ · APPROVE วันนี้ถูกด่านสินค้าปิด (`SLOT_CLOSED`) ต้องเปลี่ยนเป็น `SUPPLIER_REQUEST_USE_RESPOND` · เลื่อนงวด · `updateDeparture` เปลี่ยนเวลาออกขณะมีคำขอเปิด (เวลาออกที่ใช้คิด = snapshot ของใบเสนอราคา)
- **b2b**: ข้อความไทยของ `PUBLIC_UNPAID_SHARE` ยังบอก "ลองใหม่ในอีกไม่กี่นาที" ซึ่งไม่จริงกับสินค้าผู้ให้บริการ (Q3) — ผู้เรียกแยกได้จากการไม่มี `retryAfterSec`
- ผู้ให้บริการถูกเก็บระหว่างเตรียมกับธุรกรรม ⇒ คำขอยังเกิด (ยอมรับ · S1.2-review MINOR 6)
- การเตรียมผู้ให้บริการยิง 3 คำสั่งต่อบรรทัด (ตะกร้าหลายบรรทัดคูณตาม)
- ด่าน `paxTypeId` ขาด: ข้อสอบ C-5 (ฐานปลอม) — กรณีที่จับการถอดด่านได้คือบรรทัดผสม (มี + ไม่มี) · ทุกบรรทัดไม่มีค่า ⇒ ก้อนคำขอไม่มีคนและถูกปฏิเสธอยู่แล้ว

## ผลตรวจ (รันจริงบนปลายกิ่ง · log `/root/trips-runs/s12a2a-build/`)
- เขียวครบ: `s1.2a2a` 73/73 · `s1.2a1` 75/75 · `s1.1a1` 81/81 (G 15/15) · `s1.1a2` 76/76 · `t0.4` 107/107 · `t0.4c` 51/51 · `t0.4d` 51/51 · `t0.5` 130/130 · `t0.6` 126/126 · `t0.7` 150/150 · `w1.2` 99/99 · `w1.3` 120/120 · `l1.4a1b` 78/78 · `l1.5a1a` 68/68 · `a1.5a3` 64/64 · `a1.8a` 91/91 · `t1.6` 125/125 · fitness 73/73 · typecheck เต็ม 0
- ORACLE-EDIT หลังมติผู้คุม 23 ธ.ค. (commit แยก) ⇒ `t0.1` 96/96 · `a1.1` 125/125 · `w1.4b` 132/132 · `s1.2a2a` 74/74 · fitness 73/73 · typecheck 0
  - `t0.1` S-8: `trips/supplier-sale.ts` import facade supplier ได้ไฟล์เดียว · ตัวควบคุมบวก: ไฟล์ trips อื่น / path ลึก `supplier/costs` / โมดูลอื่นในไฟล์นี้ ⇒ แดงทั้ง 3
  - `w1.4b` S-10: รู้จัก `lockDepartureWithPlan` · ตัวควบคุมบวกรันจริง: ถอดการล็อกรอบใน `late-payment.ts` ⇒ S-10 แดงข้อเดียว (131/132) แล้วคืนไฟล์ — 🔴 กลุ่ม RC (แข่งกัน) ยังเขียวครบ ⇒ ชุดนี้ไม่มีข้อเชิงพฤติกรรมที่จับการหายของล็อกนี้
- งบ SQL (2 ผู้ใหญ่ 1 เด็ก): ร้านเอง ถือ 48 · ยืนยัน 71 · จองทันที 86 · placeHold 17 (= ฐาน ทั้งส่งและไม่ส่งธง) · ผู้ให้บริการ ถือ 48 · ยืนยัน 76 · จองทันที 84
- ตัวกลายพันธุ์ 12 ตัว ถูกจับครบ (`mut.out`): ธงปลอม · ไม่เทียบผู้ขาย · X31 ข้อยกเว้น/ไม่นับ · 120 นาที (ตอนถือ/สูตร) · ก้อนทุนรั่ว · แก้การจองที่มีก้อนทุน · ทุน null · พนักงานข้ามผู้ให้บริการ · ยืนยันไม่ต้องมีธง · ลิงก์เอเจนซี่
