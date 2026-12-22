# wo-notes — TRIPS S1.2 a1 (คำขอจองไปผู้ให้บริการ: migration · แกนคำขอ · ทุนของการจอง)

ใบ `ledger/trips-briefs/S1.2-current.md` · ข้อสอบ `scripts/qc-trips-s1.2a1.mts` (75/75 หลัง r1) · **ยังไม่มีผู้เรียก** · ด่านกันขายทุกจุดปิดเหมือนเดิม

## ทำอะไร
- migration `20270215000000_trips_s12_supplier_request` (14 คอลัมน์ + 7 CHECK + 1 ดัชนี · เพิ่มอย่างเดียว · มี `down.sql`) — ลงฐาน QC เลน l3 แล้ว **ยังไม่ลงฐานอื่น** · r1 เพิ่ม `20270215010000_trips_s12_supplier_request_guards`
- `supplier/requests-core.ts` (บริสุทธิ์) · `supplier/requests.ts` (SQL · CAS) · `supplierBookingCostsOf` ใน `costs-core.ts` · `supplierCostRowsForSale` ใน `costs.ts` · `attachSupplierCosts` ใน `trips/snapshot.ts` · ค่าตั้ง `trips.supplier.payHours` (X23)
- สัญญา CC G.2 H.7 J.2 J.3.2 ปรับตามผลผู้ตรวจใบ

## API ที่ a2a / a2b เรียก (facade `@/lib/modules/supplier`)
อาร์กิวเมนต์: `(tx | client, {tenantId, unitId}, input)` · ปฏิเสธด้วย throw `SupplierRequestError {code, details}` (ไม่มีข้อความ — ผู้เรียกแปลเป็น th/en) · `now` ผู้เรียกส่งเสมอ · **ไม่มีด่านสิทธิ์**
| ฟังก์ชัน | input → ผล | หมายเหตุ |
|---|---|---|
| `insertRequestInTx` | `{bookingId, supplierId, channel EMAIL/LINE/LINK, respondBy, payHours, requestSnapshot, now}` → `{requestId, status, version, round, tokenSeq}` | ซ้ำ ⇒ `DUPLICATE` tx ยังใช้ต่อได้ · วางหลังโค้ดส่วนลด ก่อน outbox (2g → 2h) |
| `casRequestInTx` | `{requestId, actor, to, expectedVersion, now, response?}` → `{requestId, bookingId, from, status, version, round}` | ผู้เรียกล็อก 1a → 2a → 2b → 2d **ก่อน** · ต้องเทียบ `bookingId` ที่คืนกับการจองที่ล็อกไว้ |
| `closeRequestsInTx` | `{bookingIds, cause, now}` → แถวที่เปลี่ยน `[{requestId, bookingId, from, to}]` | `from === "CONFIRMED"` = ต้องส่งข่าวผู้ให้บริการ (a3) · ชุดว่าง = 0 SQL |
| `reopenRequestInTx` | `{requestId, expectedVersion, respondBy, payHours, channel?, now}` | ต่ออายุ hold ใน tx เดียวกันก่อน |
| `markRequestViewed` · `recordRequestSendResult` | → `{changed}` · `{applied}` | ไม่ขยับ version · เรียกนอก tx ใหญ่ (2g อย่างเดียว) · ผลส่งต้องแนบ `{round, tokenSeq}` ของฉบับที่ส่งจริง (r1 m1) — ไม่ตรงแถวปัจจุบัน ⇒ `applied:false` |
| `rotateRequestToken` · `requestTokenOf` | → `{tokenSeq, version}` · token หรือ null | token ดิบมีทางเดียวคือ `requestTokenOf` |
| `supplierCostRowsForSale` → `supplierBookingCostsOf` → `attachSupplierCosts` | แถวทุน → `{supplier, costByItemRef}` → snapshot ใหม่ | ดูข้อควรระวังข้างล่าง |

### ข้อควรระวังของ a2a
1. `supplierBookingCostsOf` ต้องได้ `lines` จาก **`PricedItem` (มี `paxTypeId`)** — บรรทัดใน snapshot เหลือแค่ `paxTypeCode` ใช้แทนไม่ได้ (จะตกเป็นแถวทุนทั้งสินค้าหรือไม่รู้ทุนเงียบ ๆ)
2. `supplierCostRowsForSale` คืน null บนสินค้าที่รู้แล้วว่าเป็น SUPPLIER = ข้อมูลผิด ⇒ ต้องปฏิเสธการขาย ห้ามข้ามก้อนทุน · `status !== "ACTIVE"` ⇒ ปฏิเสธคำขอใหม่
3. ก้อน `supplier` ต้องเขียนทุกครั้งแม้ `MISSING` (เป็นป้ายว่าการจองมีคำขอ · M11)
4. กดซ้ำคำตอบเดิม: แกนตอบ `ALREADY_ANSWERED {current}` เสมอ — การคืนผลเดิม `replayed:true` (S1.2.md §2) เป็นงานของ a2b (เทียบ `current` กับคำตอบที่กด)
5. `trips→supplier` ใน fitness ยังไม่เปิด (a2a)

## ตัดสินเอง
- `casRequestInTx` ตรวจ "ผู้กระทำนี้ไปปลายทางนี้ได้ไหม" ก่อนอ่านแถว ⇒ `TRANSITION_NOT_ALLOWED` แม้คำขอไม่มีจริง (ไม่บอกใบ้ว่ามีแถว)
- ยืนยันที่แนบเหตุปฏิเสธมาด้วย = ขัดกันเอง ⇒ `INVALID` · ปฏิเสธที่แนบเลขอ้างอิง ⇒ ไม่เก็บเลข
- ช่อง `PEER` ปฏิเสธในบริการ (S1.5) แม้ฐานรับ
- `sendError` รับเฉพาะรหัส `[A-Z0-9_]{1,60}` อย่างอื่นเก็บเป็น `SEND_FAILED` (กันอีเมลปลายทางหลุดลงฐาน)
- ผลส่งล้มไม่ล้าง `sentAt/lastSentAt` เดิม · รอบใหม่คง `sentAt/lastSentAt` เป็นประวัติ (ใบให้ล้างแค่ `viewedAt expiredAt sendError attempts`) ⇒ จอ b1 ห้ามใช้ `sentAt` ตัดสินว่ารอบนี้ส่งแล้ว ให้ดู `status`
- ร้านตัดสินแทนหลัง EXPIRED ⇒ `expiredAt` คงไว้เป็นประวัติ
- `closeRequestsInTx` ไม่กรองสถานะใน WHERE (อ่านหลังได้ล็อก) เพื่อไม่พลาดแถวที่เพิ่งเปลี่ยนสถานะ
- ทุนแบบ NET บนบรรทัดที่ไม่มีฐานปลีก = รู้ทุน ⇒ `baseRetailUnitMinor` เป็น `number | null`
- สกุลไม่ใช่บาท: ไม่ใส่ `costByItemRef` (ช่อง `costSatang` เป็นสตางค์) ทุนอยู่ใน `supplier.costs` พร้อมสกุล
- ไม่มีบรรทัดที่นั่งเลย ⇒ `MISSING` (ไม่บอกว่าครบ)

## หนี้ / ส่งต่อ
- ข้อความ th/en ของรหัสปฏิเสธ = a2b/a4 · `responseNote/respondedName` ล้างตอน purge PII = a3 (`t/pdpa.ts` ยังไม่รู้จักตารางนี้)
- ค่าตั้ง `payHours` โผล่ในจอค่าตั้งแล้วแต่ยังไม่มีผลจน a2b (เหมือน X23 เดิม)
- ผู้อ่าน `policySnapshot` ต้องพิสูจน์ไม่รั่ว `supplier`/`costSatang` ก่อน a2a เริ่มเขียนก้อน (S1.2.md §4.2 "รั่ว")
- `prisma migrate diff` ของฐานเลน l3 ยังเสนอ DROP INDEX ของดัชนี NND เดิม 6 ตัว (รู้จัก) และ DROP ของ HR (ฐานมีของ HR ที่กิ่งนี้ยังไม่มี schema) — ไม่เกี่ยวกับรอบนี้ ห้ามรับ

## รอบแก้ r1 (มติผู้คุม 23 ธ.ค. · ผู้ตรวจโค้ดอิสระ "รวมได้" MINOR 7)
- m1 `recordRequestSendResult` บังคับ `tokenSeq` เทียบใน WHERE · m2 `rotateRequestToken` แพ้การแข่ง ⇒ อ่านซ้ำ คืน `REQUEST_CLOSED` หรือ `STATE_CONFLICT {current, version}` · m4 ยืนยันที่ส่งเหตุว่าง = ไม่ส่ง · m5 CC F.2 มีก้อน `supplier`
- m3 migration guards: unique `(tenantId, bookingId)` + CHECK 4 ข้อ — **ลงครบ ไม่ต้องตัดข้อใด** (DECLINED/CANCELLED เป็นสถานะจบ · `cancelNotice` ตั้งพร้อมเปลี่ยนเป็น CANCELLED ในคำสั่งเดียว · รอบใหม่มาจาก EXPIRED ซึ่งไม่มีเหตุปฏิเสธ)
- ผลตามมาของ m3: `insertRequestInTx` ใช้ `ON CONFLICT DO NOTHING` ไม่ระบุคีย์ (ระบุคีย์เดียว อีก unique ปล่อย 23505 ทำ tx ผู้เรียกเสีย)
- ข้อสอบ +14 (N-1…N-14) · ปรับฟิกซ์เจอร์ `raw()` และ M-3 ให้เป็นแถวที่ CHECK ใหม่รับ · a1.1 / s1.1a1 / t0.1 ไม่ต้องแก้ตัวเลข (ไม่แดง)

## เงื่อนไขก่อนเปิด a2a (จากไฟล์มติผู้คุม — ลงใบ a2a)
- ตัด `supplier` / `costSatang` / `costsKey` ตั้งแต่ SQL ใน `trips/public-booking.ts:210 :232` + ข้อสอบสแกนลึกผลของตัวอ่านทุกตัวที่ถือ `policySnapshot` เต็ม (`platform/trips-book.ts:1397–1406` · `trips-self.ts:285` · `agency-link.ts:235` · `close-screens.ts:159` · `booking.ts:1563 :1638` · `cancel-departure.ts:911` · `agency-cancel.ts:77` · `agency-booking.ts:332`) ด้วยการจองที่มีก้อนทุนจริง · ส่งออก PDPA (`platform/pdpa.ts:43` OWNER เท่านั้น) รับได้ แต่ต้องไม่มีแฮช token
- `expectedVersion` ของลิงก์มาจากการอ่านครั้งเดียวกับที่ตรวจ token · ก้อนทุนต่อหลัง `buildTripBookingSnapshot` · `changeImpl` ทำก้อน `supplier` หาย ⇒ ด่าน `SUPPLIER_CHANGE_NOT_READY` ก่อนเปิดขาย · `lines` ต้องมี `paxTypeId`
- m6 m7: `requestSnapshot`/`insertRequestInTx` รับเฉพาะข้อมูลที่เซิร์ฟเวอร์สร้าง + `supplierId` จาก `supplierCostRowsForSale`
- ⚖️ ทุนแถว "ทั้งสินค้า" คิดกับทารกและที่นั่งฟรีของหัวหน้ากลุ่มด้วย — ร้านต้องตั้งแถวทารกเป็น 0 เอง (OQ290 · ผู้คุมจด)

## ก่อนลง production
`count(*)` ของตารางควรเป็น 0 · ลง migration ทั้งสองก่อนโค้ด · ติด `lock_timeout` ⇒ `migrate resolve` แล้วลองใหม่ ห้าม `db push` / ห้ามรับ DROP จาก diff · `SESSION_SECRET` ≥ 32 ตัว · ยังไม่ได้รัน `down.sql` จริง
