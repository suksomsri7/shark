# wo-notes — TRIPS K1.2 รอบ a3 (a3-1 OPEN_DATED + a3-2 เช็กอินอะตอม · เต็ม) · ผู้สร้าง · 18 ธ.ค. 2569

กิ่ง `wip/trips-k1.2a3` (ฐาน be1100576) · ทรี l3 · **ไม่มี migration** (คอลัมน์ `saleMode` `validDays` `maxEntries` `validFrom` `validTo` `entries` มาจาก `ticket_k12` ครบ) · ไม่แตะ POS / `markPaid` / ทางรับเงิน · ไม่แตะ `src/app/**` `src/components/**`

## ผลตรวจเอง (รันหลังแก้ครั้งสุดท้าย · log `/root/trips-runs/k11/builder-a3-final-*.log`)
- `qc-trips-k1.2a3` **47/49** · NOTBUILT 0 · SKIP 0 · แดง R-2 M-2 = คำอ้างข้อสอบ (หัวข้อถัดไป) · รอบแรกก่อนแก้ผลเท่ากัน (builder-a3-1.log)
- `qc-trips-k1.2a3-0` 46/48 · แดง G-3 G-10 (สัญญาเปลี่ยนตามใบ ⇒ ORACLE-EDIT)
- `qc-trips-k1.2a2` 56/57 · แดง S-6 (ORACLE-EDIT ที่ใบ §8.2.6 คาดไว้)
- `qc-trips-k1.1` 127/129 · แดง E-1 R2-13 (16 ⇒ 17 คีย์ · ORACLE-EDIT ที่ใบคาดไว้)
- typecheck ในเครื่อง (`NODE_OPTIONS=--max-old-space-size=12288 ISO_MEM=14000M … pnpm typecheck`) 0 error
- ไม่ได้รัน: a2v a1 t1.6 a1.1 ticket-cancel/money/public fitness (ผู้คุมรันที่ด่าน)

## ไฟล์ต่อหัวข้อ
- `src/lib/core/settings/defs/ticket.ts` (สองจุดตามใบ): (ก) แถว `ticket.sell.openDatedEnabled` bool · chain UNIT · ค่าเริ่ม false ทุกแม่แบบ · กลุ่ม sell ⇒ `ticket.settings.money` / MONEY · help มี OQ261 (ข) `RESERVED_PREFIXES` + `"TO"` และข้อความ refine
- `ticket/quota.ts`: `TypeRow`/`TYPE_COLS` + `validDays` `maxEntries` (คำสั่งเดิม · คอลัมน์เพิ่ม) · `eventSaleStateTx` คืน `saleMode` (คำสั่งเดิม) · ใหม่ `SALE_MODE_OPEN_DATED` `OPEN_DATED_KEY` `openDatedOf` (อ่านจากผล resolveSettings ที่ขอร่วมชุดเดิม) `openDatedEnabledOf` (อ่านเดี่ยว · ใช้เฉพาะเมื่อรู้แล้วว่าอีเวนต์เป็น OPEN_DATED) · **`effectiveCutoffOf(session, saleMode, k2)`** ตัวช่วยกลาง (SESSION = cutoffAt ?? startsAt−K2 · OPEN_DATED = cutoffAt ?? endsAt) · `windowLastDayOf` (ใช้ `validityOf` ที่เดียว)
- `ticket/numbering.ts`: `insertAdmissionsTx` รับฟิลด์เสริม `validFrom` `validTo` `maxEntries`
- `ticket/sellable-impl.ts`: `EventRow.saleMode` (คอลัมน์ในคำสั่งเดิม) · `policyOf` ขอคีย์สวิตช์ในชุดเดิม · `buildQuote` (ใช้โดย quote/hold/confirm/finalize) OPEN_DATED + สวิตช์ปิด ⇒ `FORBIDDEN {reason: OPEN_DATED_NOT_ENABLED}` · `cutoffOf`/`slotStatus`/`assertSellable`/`reserveInTx` ใช้ตัวช่วยกลาง + saleMode ที่อ่านซ้ำหลัง 1a · `confirm` OPEN_DATED: ตั๋วได้ `validityOf({now: ctx.now …})` + `maxEntries` ของประเภท · null ⇒ CUTOFF_PASSED · งวดเลข = เดือนไทยของ ctx.now · `reserveInTx` HOLD: saleMode มาใน JOIN ของคำสั่ง head เดิม · สวิตช์มากับ `policyOf` เดิม ⇒ ปิด ⇒ FORBIDDEN ก่อนขอล็อกชั้นแรก · `sessionsView` (availability/sellView) OPEN_DATED = ช่วงที่ [localDate, lastDay] ทับ [from, to]
- `ticket/service.ts`:
  - `eventSummary.checkedIn` = ไม่ VOID ∧ (CHECKED_IN ∨ entries ≥ 1) (D15)
  - `createEventInTx` รับ `saleMode` · `addTicketTypeInTx` รับ `validDays` `maxEntries`
  - `createOrderCore`: อีเวนต์ OPEN_DATED ⇒ สวิตช์ (ตัวห่อส่งค่าที่อ่านก่อนเปิดธุรกรรม · `createOrder` เดิมอ่านหลังอ่านอีเวนต์ก่อน 1a) ปิด ⇒ `FORBIDDEN` (createOrder เดิมเหลือ `{ok:false, reason:"ร้านยังไม่เปิดขายตั๋วไม่ระบุวัน"}`) · หลัง 1a `now ≥ cutoffAt ?? endsAt` ⇒ CUTOFF_PASSED ทุกเส้นรวม createOrder เดิม (M-5) · ตั๋วได้ validFrom/validTo/maxEntries · SESSION ไม่เปลี่ยน
  - `sellSettingsOf` (แทน `cutoffMinutesOf`): K2 + สวิตช์ในคำขอชุดเดียว (ไม่เพิ่ม SQL) · `coreFailForAs` (EVENT_NOT_FOUND ⇒ NOT_FOUND · สวิตช์ปิด ⇒ reason `OPEN_DATED_NOT_ENABLED`) ใช้ทั้ง createOrderAs และ sellAtCounterAs
  - `createEventAs` OPEN_DATED: สวิตช์ปิด ⇒ FORBIDDEN · endAt บังคับ (`END_REQUIRED`) · audit `after.saleMode`
  - `addTicketTypeAs` / `updateTicketTypeAs` / ประเภทใน `createEventAs`: `validDays` int 1–3650 | null · `maxEntries` int 1–30 · ค่าไม่ใช่ค่าเริ่มบน SESSION ⇒ `VALIDATION MODE_SESSION` (อ่าน saleMode ใต้ E เฉพาะเมื่อส่งฟิลด์มา)
  - **a3-2** `checkIn(ctx, code, opts {eventId?, userId?, now?})` → แกน `checkInCore`: ทางอ่านก่อนเดิม (ข้อความเดิมทุกไบต์) → UPDATE คำสั่งเดียวตาม §8.2.5 (`${iso}::timestamp` · PAID ใน EXISTS) → 0 แถว ⇒ อ่านซ้ำ VOID → UNPAID → NOT_YET → EXPIRED → ALREADY (maxEntries 1 = "ตั๋วนี้เพิ่งถูกเช็คอินไปแล้ว" · > 1 = "ใช้ครบ n ครั้งแล้ว") · `CheckInResult` union + NOT_YET EXPIRED · `checkInAs` ผลขยาย D10 (`CheckInAsResult`) · ไม่มี audit/outbox (OC-7)
- `ticket/sessions.ts`: `createSessions` บน OPEN_DATED (ใต้ E): สวิตช์ปิด ⇒ FORBIDDEN · RULE ⇒ MODE_OPEN_DATED · endsAt บังคับ (`END_REQUIRED`) · PAST_SLOT ตรวจ endsAt · `SESSION_OVERLAP {sessionId, startsAt, endsAt}` (ทับกันเองในชุด ⇒ sessionId null) · สวิตช์ขอร่วมชุดเดียวกับ K11 · `updateSession` OPEN_DATED: endsAt ห้าม null · PAST_SLOT = endsAt ≤ now เมื่อเปลี่ยนเวลา · `startsAt < cutoffAt ≤ endsAt` (`CUTOFF_OUTSIDE_WINDOW`) · ทับ ⇒ SESSION_OVERLAP · ไม่อ่านสวิตช์ (QA3-5)
- `ticket/screens.ts`: `effectiveCutoffOf` ซ้ำถูกลบ ⇒ ใช้ตัวช่วยกลาง (ส่ง saleMode) · `openDatedEnabled` = ค่าสวิตช์ของหน่วย (คีย์ในชุด resolveSettingsMany เดิม · งบคิวรีเท่าเดิม) · ช่วงวัน OPEN_DATED = ทับ · `sessions[].lastDay` · `types[].validityPreview`
- `ticket/index.ts`: export type `CheckInAsResult`

## ลำดับล็อก (ไม่มีชั้นใหม่ · ลำดับเดิม)
- สวิตช์อ่านก่อนขอล็อกชั้นแรกทุกเส้น: ตัวห่อ/คำสั่งรอบ = ก่อนเปิดธุรกรรม (ชุดเดียวกับ K2/K11) · sellable = `policyOf` เดิม (ก่อน 1a · reserveInTx: จุดเดียวกับ policyOf เดิมในธุรกรรมของตะกร้า) · `createOrder` เดิม = หลังอ่านอีเวนต์ (ไม่ล็อก) ก่อน 1a
- createSessions/updateSession OPEN_DATED: E → [1a] → อ่านช่วงไม่ยกเลิก (ไม่ล็อก) → ตรวจทับ → เขียน
- checkIn: แถว TicketAdmission แถวเดียว (ออเดอร์อ่านใน EXISTS ไม่ล็อก)

## ข้อที่ตัดสินเอง
1. **OC-10**: sellable `quote` บน OPEN_DATED + สวิตช์ปิด ⇒ FORBIDDEN — ทำได้โดยไม่เพิ่ม SQL (saleMode เป็นคอลัมน์เพิ่มใน readEvent · สวิตช์อยู่ในชุด policyOf) · ด่านอยู่ใน `buildQuote` จุดเดียว จึงครอบ hold/confirm/finalizeInTx ด้วย
2. `createSessions` เส้น SESSION: เดิมตรวจ PAST_SLOT/END_BEFORE_START ก่อนเปิดธุรกรรม · ตอนนี้ยังตรวจก่อนเปิดธุรกรรมเหมือนเดิม **ยกเว้น** คำขอที่มีช่อง "เริ่มแล้วแต่ยังไม่จบ" (startsAt ≤ now < endsAt · ต้องรู้โหมดก่อน) ⇒ ตรวจใต้ E ด้วยตรรกะ/ลำดับ/ข้อความเดิม · ผลเดิมทุกไบต์ แต่เส้นปฏิเสธนั้นเปิดธุรกรรม+ขอ E ก่อนย้อน (เพิ่ม SQL เฉพาะเส้นปฏิเสธนี้) · ทางเลือก = อ่าน saleMode ก่อนเปิดธุรกรรมทุกคำขอ (+1 SQL ทุกคำขอ SESSION) — เลือกแบบแรก
3. `createEventAs` OPEN_DATED ที่ endAt ≤ now ⇒ `VALIDATION PAST_SLOT` (ใบไม่ระบุ · ปลอดภัยกว่า)
4. ชื่อ reason ใหม่: `END_REQUIRED` (endAt/endsAt ไม่มีบนโหมด OPEN_DATED — ใบบอกเพียง VALIDATION) · `SESSION_OVERLAP` ทับกันเองในชุด ⇒ details.sessionId null + ช่วงของช่องที่ทับ
5. OC-8: ส่ง `validDays:null` / `maxEntries:1` (ค่าเริ่ม) บน SESSION = ยอม (ไม่เปลี่ยนความหมาย) · ค่าอื่น ⇒ MODE_SESSION · `createEventAs` รับ validDays/maxEntries ในประเภทด้วย (ADD_TYPE_IN สืบจาก AS_TYPE_IN เดิม)
6. `validityPreview` ช่วงอ้างอิง = ช่วงไม่ยกเลิกที่ยังไม่จบ เริ่มก่อนสุด (OC-9) · SESSION = null · `sessions[].lastDay` ของ SESSION = localDate
7. เช็กอินอ่านซ้ำแล้วไม่พบแถว (ถูกลบระหว่างทาง) ⇒ NOT_FOUND · ข้อความ NOT_YET "ตั๋วนี้ยังไม่ถึงวันใช้งาน" · EXPIRED "ตั๋วนี้หมดอายุแล้ว" (b1 แปลข้อความเอง)
8. `checkInAs` ล้มที่มีตั๋ว (รวม WRONG_EVENT/VOID/UNPAID/ALREADY) แนบ `admission` จากแถวล่าสุดที่อ่าน · วันเวลาเป็นสตริง ISO

## คำอ้างข้อสอบผิด (หลักฐาน)
- **R-2** (`qc-trips-k1.2a3.mts:403–407`) ต้องการข้อความปฏิเสธมี "TO" — แต่ `setSettings` ไม่ส่งข้อความของ zod refine ออกมา: `src/lib/core/settings/service.ts:729–730` คืน `messageTh` คงที่ "ค่าของ «…» อยู่นอกช่วงที่รับได้ …" ทุกกรณี · ไฟล์นั้นต้องห้าม (`core/**` ยกเว้น defs/ticket.ts สองจุด) · ผลจริง = **ถูกปฏิเสธ** (`INVALID_VALUE` · "TO" ผ่าน regex `[A-Z]{1,4}` จึงปฏิเสธเพราะ refine จุด (ข) เท่านั้น) และ TK ยังได้ · ข้อความ refine มี "TO" แล้ว · เสนอ ORACLE-EDIT: ตรวจ `ok !== true` + `issues[0].code === "INVALID_VALUE"` แทนการหา "TO"
- **M-2** (`:770–775`) แดงเฉพาะเมื่อรันต่อจาก O-10 · ผ่านเมื่อรันเดี่ยว (`K12_ONLY=M-2` exit 0 · `K12_ONLY=O-10,M-2` แดง · log `/root/trips-runs/k11/builder-a3-only-*.log`) · เหตุ: O-10 กรณี "ภาพ26" (`:529` ctx.now = 2026-12-11T05:00Z = อดีตของวันที่รัน) ทำ hold (`expiresAt` = ctx.now + K1 = อดีต) + confirm เป็นออเดอร์ PENDING ในร้าน A · M-2 เรียกตัวกวาด**ทั้งระบบ** `expireHolds(prisma, new Date())` (`:773`) แล้วเทียบ `snapT()` ทั้งร้าน (`:774`) ⇒ ตัวกวาดยกเลิกออเดอร์ของ O-10 ตามสัญญา K1.1 (ส่วนต่างเกิดที่ ty se qu od ad ho · ev ps ob au ไม่เปลี่ยน = รูปของการหมดเวลา hold) · โค้ดตั๋ว/ตัวกวาดไม่ได้แก้ · เสนอ ORACLE-EDIT: O-10 ใช้ ctx.now ในอนาคต หรือยกเลิก/ปล่อย hold ของ O-10 ท้ายข้อ หรือ M-2 เทียบเฉพาะอีเวนต์ของตัวเอง

## แดงตามคาดในชุดเพื่อนบ้าน (สัญญาเปลี่ยนตามใบ · ผู้สร้างไม่แก้ข้อสอบ)
- `qc-trips-k1.1` E-1 · R2-13 — ทะเบียน ticket 16 ⇒ 17 คีย์ (ใบ §8.2.6 คาดไว้)
- `qc-trips-k1.2a2` S-6 — createSessions บนอีเวนต์ OPEN_DATED ของฟิกซ์เจอร์ได้ `FORBIDDEN OPEN_DATED_NOT_ENABLED` (สวิตช์ค่าเริ่มปิด · ใบ §8.2.6 คาดไว้ · ส่วน updateSession cutoff `START−10` < startsAt จะได้ `CUTOFF_OUTSIDE_WINDOW`)
- **ใบไม่ได้ระบุ** `qc-trips-k1.2a3-0` G-3 (`:416`) — `createEventAs{saleMode:"OPEN_DATED"}` เดิมตรึง `VALIDATION MODE_OPEN_DATED` ("จน a3-1" · ใบ §8.2.1 :227) ⇒ ตอนนี้ `FORBIDDEN OPEN_DATED_NOT_ENABLED` บนหน่วยที่ไม่เปิดสวิตช์ (SN-2 ของ a3)
- **ใบไม่ได้ระบุ** `qc-trips-k1.2a3-0` G-10 — ตรึง `checkInAs` ล้ม (ALREADY) มีคีย์ `{ok, reason, code}` เท่านั้น ⇒ ตอนนี้มี `admission` เพิ่มตาม D10 (ใบ §8.2.5 :304 · a3 SN-9/C-6) · รูปผลของ `checkIn` เดิมไม่เปลี่ยน (S-4 golden เขียว)

## หนี้
- b1b: `loadPanel.editTimeReason` ยังตอบ "ตั๋วไม่ระบุวันยังแก้ช่วงเวลาไม่ได้" สำหรับ OPEN_DATED (sc ส่วนนี้ไม่อยู่ในรายการแตะได้) · `days[]` ของ OPEN_DATED จัดตามวันเริ่มของช่วง · ข้อความไทย/อังกฤษของ `OPEN_DATED_NOT_ENABLED` `CUTOFF_OUTSIDE_WINDOW` `SESSION_OVERLAP` `END_REQUIRED` `MODE_SESSION` `NOT_YET` `EXPIRED` `ALREADY "ใช้ครบ n ครั้งแล้ว"`
- K1.5: ตั๋วรอบเวลาไม่ตรวจวัน/รอบ (Q9) · วันละครั้ง · ออฟไลน์ · TicketScan · เช็กอินไม่มี audit ต่อครั้ง (OC-7)
- K6: จำนวนเงินคืน (OC-11) · ⚖️ OQ261 สวิตช์ค่าเริ่มปิด ห้ามเปิดขายจริงจนเจ้าของ/ที่ปรึกษายืนยัน
- `finalizeInTx` (ตะกร้า) เรียก `buildQuote` → `resolveSettings` ขณะตะกร้าถือล็อก (มีมาก่อน a3 · a3 ไม่เพิ่มคำสั่ง)

---

## รอบแก้ r1 (รอบเดียว · ผลตรวจโค้ด `reviews/K1.2a3-code-review.md` "รวมได้หลังแก้" MAJOR 1 · ฐาน dc7a4bbb9)
| ข้อ | ไฟล์ | สิ่งที่ทำ |
|---|---|---|
| MAJOR-1 (ก) | `screens.ts` `loadTicketEventVM` | คีย์สวิตช์ในชุด `resolveSettingsMany` เดิม (ไม่เพิ่มคิวรี) · ผลมี `openDatedEnabled` (ชื่อเดียวกับ `loadTicketListVM`) |
| MAJOR-1 (ข) | `screens.ts` `loadPanel` (ผู้คุมอนุญาตบรรทัดนี้) | ตัดเหตุ "ตั๋วไม่ระบุวันยังแก้ช่วงเวลาไม่ได้" (ลบค่า `REASON.openDated`) · OPEN_DATED ใช้กติกาเดียวกับรอบเวลา (ยอด > 0 ⇒ "รอบนี้มีคนซื้อหรือถือตั๋วไว้แล้ว") = ที่ `updateSession` ยอมจริง · พารามิเตอร์ `ev` เหลือ `_ev` (ไม่ใช้แล้ว · คงลายเซ็น) |
| MINOR-1 | `quota.ts` + `service.ts` | `lockEventModeTx` = คำสั่ง E เดิม + คอลัมน์ `saleMode` (`lockEventTx` เรียกตัวนี้) · `withEventLock` ส่ง `{saleMode}` ให้ fn · `updateEventTimeInTx(…, saleMode)`: OPEN_DATED (หลังด่าน SESSION_HAS_ORDERS เดิม) ⇒ endAt null ⇒ `END_REQUIRED` · ช่วงที่ซิงก์ (target) ปลาย ≤ ต้น ⇒ `END_BEFORE_START` · ปลาย ≤ now ⇒ `PAST_SLOT` · cutoffAt ของช่วงนอก `(startsAt, endsAt]` ⇒ `CUTOFF_OUTSIDE_WINDOW` · ทั้งหมดก่อน UPDATE (ย้อนทั้งธุรกรรม) · `updateEvent` เดิมได้ Error(reason) · เส้น SESSION ไม่เข้าเงื่อนไข (ผลเดิม · ไม่เพิ่มคำสั่ง · ลำดับล็อกเดิม) |
| MINOR-3 | `service.ts` `updateTicketTypeAs` | select ของคำสั่งอ่านเดิมเพิ่ม `validDays` `maxEntries` ⇒ audit `before` ถูก |
| MINOR-7 | `sellable-impl.ts` คอมเมนต์ | เติม "ต่อ OC-10" |

### ข้อสอบเพิ่ม (ข้อเดิมไม่แตะ) — กลุ่ม V ใน `scripts/qc-trips-k1.2a3.mts`
- V-1 (ก) `openDatedEnabled` ปิด/เปิด + จำนวนคำสั่งของตัวอ่าน (opts.db) เท่ากันทั้งสองค่าและเท่ากับอีเวนต์ SESSION ≤ 18
- V-2 (ข) แผง OPEN_DATED ยอด 0 ⇒ แก้ได้ + `updateSession` แก้ได้จริง · ขายแล้ว ⇒ เหตุเดียวกับรอบเวลา + `updateSession` SESSION_HAS_ORDERS
- V-3 (ค) `updateEventAs` OPEN_DATED endAt null / endAt ก่อน cutoff / startAt เลย endAt ⇒ ปฏิเสธ ไม่เขียน · ค่าถูกได้ · `updateEvent` เดิม throw · SESSION endAt null ผลเดิม
- V-4 (ง) audit before/after ของ validDays/maxEntries

### พิสูจน์กัด (ถอนการแก้ทีละข้อ → `K12_ONLY=V` → คืนไฟล์ · log `/root/trips-runs/k11/builder-a3r1-bite-M*.log`)
| ตัวกลายพันธุ์ | ข้อที่แดง | อื่น |
|---|---|---|
| M1 `openDatedEnabled` ใน event VM = false ตายตัว | V-1 (ได้ [false,false,false,7,7]) | V-2..V-4 เขียว |
| M2 คืนเหตุ "ตั๋วไม่ระบุวันยังแก้ช่วงเวลาไม่ได้" | V-2 | อื่นเขียว |
| M3 ปิดด่าน OPEN_DATED ใน `updateEventTimeInTx` | V-3 (ทั้งสามคำขอผ่าน · updateEvent ไม่ throw) | อื่นเขียว |
| M4 ถอด `validDays`/`maxEntries` จาก select | V-4 (before = null) | อื่นเขียว |
- คืนไฟล์ทุกครั้ง (`cmp` กับสำเนาก่อนกลายพันธุ์ = ตรง)

### ผลรันหลังแก้ครั้งสุดท้าย (log `/root/trips-runs/k11/builder-a3r1-final-*.log`)
- `qc-trips-k1.2a3` **55/55** (51 เดิม + V 4) · `k1.2a3-0` 48/48 · `k1.2a2` 57/57 · `k1.2a2v` 20/20 · `k1.1` 129/129 · SKIP 0 ทุกชุด
- typecheck ในเครื่อง 0 error
- ข้อเดิมที่ต้อง ORACLE-EDIT: ไม่มี

### จดหนี้ (ไม่แก้ตามมติ r1)
- MINOR-2 createSessions OPEN_DATED ยุบช่อง startsAt ซ้ำก่อนตรวจทับ (ต้องตรวจบน raw ก่อนยุบ)
- MINOR-4 createSessions SESSION เส้นเลื่อนด่าน: อีเวนต์ไม่พบ ⇒ NOT_FOUND แทน PAST_SLOT · E ถูกถือ > 5 วิ ⇒ BUSY (ควรจดในใบ)
- MINOR-5 confirm ใช้ validDays/maxEntries จากการอ่านไม่ล็อก (หน้าต่างมิลลิวินาที) — อ่านใต้ล็อกหรือรวมใน quoteId
- MINOR-6 AI `ai/tools.ts:1989` นับเช็กอินแบบเก่า (K1.5/AI)
- ข้อสงสัย EPQ: เช็กอินที่รอแถวตั๋วแล้วตรวจซ้ำ EXISTS ด้วย snapshot เดิม ⇒ ออเดอร์ที่ markPaid ย้อน PAID→PENDING ในจังหวะนั้นยังเข้าได้ (เทียบเท่า "เช็กอินก่อนย้อน" · มีมาก่อน a3) ⇒ OQ267/K6
- ใบ §8.4.3 (รอบจอ) ต้องมีคีย์ข้อความ `END_REQUIRED` `NOT_YET` `EXPIRED`
- (หนี้ b1b เดิมเรื่อง editTimeReason ปิดแล้วในรอบนี้)
