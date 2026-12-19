# wo-notes · TRIPS L1.5 รอบ a1a (ผู้สร้าง) — PUBLIC+WEB ขายเหมาเคบินทางตะกร้า · ด่านช่องทางสองขั้น · เพดาน X31 บนบรรทัดเตียง · ปิดลิงก์เอเจนซี่

ใบ `ledger/trips-briefs/L1.5-current.md` (ร่าง 2) · สัญญาข้อสอบ `ledger/wo-notes/trips-L1.5a1a-oracle.md` · ข้อสอบ `scripts/qc-trips-l1.5a1a.mts` (ไม่แก้) · กิ่ง `wip/trips-l1.5` ฐาน a2ce3c21e · ระดับเต็ม · ไม่มี migration · ไม่มีคีย์ค่าตั้งใหม่
มติผู้คุมที่ใช้: M5 = `BERTH_LINK_NOT_READY` · M4 = `BERTH_CHANNEL_CLOSED` (ทำได้โดยไม่บิดสคีมา) · Q8 ตะกร้าสองบรรทัดเหมาเคบินประเภทเดียวกันผ่าน · ลำดับล็อกยืนยัน ∥ ตัวกวาดไม่ย้าย

## ตัวตัดสินเดียว (`liveaboard/berths.ts`)
- `berthChannelOpen(actorKind, channel, mode)` 3 พารามิเตอร์ ไม่มีค่าเริ่ม: STAFF+COUNTER ⇒ true ทุก mode · PUBLIC+WEB ⇒ true เฉพาะ `WHOLE` · อื่น false
- ตัวช่วยที่เรียกตัวเดียวกันเท่านั้น: `berthChannelAny` (ขั้น 1 · ไม่มีคำสั่ง) · `berthLineModeOf` (M3: มี `wholeCabinIds` ⇒ WHOLE · ไม่มี ⇒ BERTH) · `berthLineChannelOpen` (ขั้น 2: mode ของผลตัวแก้เตียงเปิด + ช่องที่เปิดเฉพาะ WHOLE ⇒ `extraUnitIds` ว่าง และไม่มี `extraBerthPaxTypeId`/`berthSex`/`confirmShare`)

## ตารางด่าน 8 จุด (เลขบรรทัด ก่อน @a2ce3c21e → หลัง @2ee3a3486)
| # | ที่ | ก่อน | หลัง |
|---|---|---|---|
| 1 | `berths.ts:49` → `:54` | `berthChannelOpen(kind, ch)` = STAFF+COUNTER | 3 พารามิเตอร์ ตาราง SN-1 |
| 2 | `pricing.ts:172` → `:174` `:177` `:178` | STAFF+COUNTER ก่อนตัวแก้เตียง | ขั้น 1 `berthChannelAny` ก่อนตัวแก้เตียง (ผล/คำสั่งเท่าเดิมของผู้ที่ไม่ใช่สองคู่) → ตัวแก้เตียง → ขั้น 2 `berthLineChannelOpen(…, rb.value, L)` ⇒ `SLOT_CLOSED BERTH_CHANNEL_CLOSED` → M5 PUBLIC + `linkId` ⇒ `VALIDATION BERTH_LINK_NOT_READY` (ก่อน `agencyPort.load`) |
| 3 | `capacity-service.ts:618` (`capacityRowsOf`) | STAFF+COUNTER ⇒ ไม่งั้น `[]` | `berthChannelOpen(kind, ch, berthLineModeOf(line))` (M3 · ตำแหน่งเดิม ⇒ ผู้ไม่เปิดได้ `[]` ด้วยคำสั่งเท่าเดิม) |
| 4 | `booking.ts:1005` → `:1012` (`prepareTripConfirm`) | STAFF+COUNTER ⇒ แก้เตียงเทียบ hold | `berthChannelOpen(kind, ch, berthLineModeOf(line))` ⇒ PUBLIC เหมาเคบินเทียบเตียงกับ hold ด้วย (A1B-B1) |
| 5 | `capacity.ts:463` `assertBerthChannel(c)` → `:467` `(c, mode)` | STAFF+COUNTER | `berthChannelOpen(kind, ch, mode)` |
| 5a | `:1216` → `:1224` `placeBerthHoldTx` | assert | `assertBerthChannel(c, "BERTH")` ⇒ placeHold ตรงของ PUBLIC คงปิด (mode ไม่รู้ก่อนล็อก) |
| 5b | `:1261` → `:1270–:1273` `holdBerthsForBasketInTx` | assert | `assertBerthChannel(c, input.mode ?? "BERTH")` + `berthLineChannelOpen` ของฟิลด์แชร์/เพศ/ประเภทเตียงเสริม + **B1** `assertPublicShareInTx` ใต้ 1a ก่อน 1c (`:1281`) |
| 5c | `:1284` → `:1298` `lockBerthDeparturesInTx` | assert | พารามิเตอร์ `mode` ใหม่ (ผู้เรียก = ทุกบรรทัดเตียงของรอบ WHOLE ⇒ WHOLE · มี BERTH ⇒ BERTH) |
| 5d | `:1887` → `:1901` `reserveBerthRowsTx` | assert | `assertBerthChannel(c, "BERTH")` ⇒ ทาง Sellable/reserveInTx แถว 1c ของ PUBLIC คงปิด (a1b) |
| 6 | `capacity.ts:1123` → `:1131` `holdShapeError` | `unitIds` ⇒ STAFF+COUNTER | `berthChannelOpen(kind, ch, trustRefs ? "WHOLE" : "BERTH")` — `trustRefs` = `insertHoldInTx` ของตะกร้า (หลัง `holdBerthsForBasketInTx` ตัดสินเหมาแล้ว) · `placeHold` ตรง = BERTH ⇒ PUBLIC คงปิด |
| + | `capacity.ts:704` (`holdBerthsCoreTx` ใต้ 1c) | — | เข็มขัด M4: ช่องที่ไม่เปิด BERTH + มีเตียง EXTRA ในชุด ⇒ `BERTH_CHANNEL_CLOSED` (ใช้แถวผังที่อ่านอยู่แล้ว · ไม่มีคำสั่งเพิ่ม) |

## เพดาน X31 (B1)
- `reserveBasketInTx` (booking): ต่อบรรทัดเตียงเรียง (departureId, index) ส่ง `prior` = Σ `unitIds.length` ของบรรทัดเตียงก่อนหน้าบนรอบเดียวกัน → `holdBerthsForBasketInTx` เรียก `assertPublicShareInTx(t, g, c, d, |unitIds|, policy, prior)` หลัง `lockDepartureWithPlan` (1a) ก่อน `holdBerthsCoreTx` (1c) · เกิน ⇒ โยน `HOLD_LIMIT PUBLIC_UNPAID_SHARE` + `retryAfterSec` ⇒ ทั้งตะกร้า rollback
- STAFF: ไม่มีคำสั่งเพิ่ม (C-16 ตรึง 49 ผ่าน) · ทัวร์: `reserveHoldsInTx` เดิม (N-1/N-2 ตรึง 14/48 ผ่าน)

## ผลตรวจ (รันจริงหลัง commit โค้ด 2ee3a3486)
- `qc-trips-l1.5a1a` **59/59** · NOTBUILT 0 · SKIP 0 (PC 6 · C 17 · L 4 · K 7 · R 4 · X 6 · M 7 · T 2 · N 3 · E 3)
- typecheck เต็ม (`pnpm typecheck` ผ่าน iso + gate lock · 12000/14000M) = exit 0 · typecheck ไฟล์ที่แตะ (tsconfig ชั่วคราว) = 0
- `pnpm fitness` 73/73 · findings 0
- เพื่อนบ้าน: l1.4a3 66/66 · l1.4a2 65/65 · l1.4a1c 22/22 · l1.3b-svc 54/54 · t1.6 125/125 · a1.1 125/125 · w1.3 120/120 · w1.4b2 90/90 · **l1.4a1b 76/78 — S-8 C-1 แดง** (ดูข้างล่าง)

## ORACLE-EDIT ที่ต้องให้ผู้คุม (ตรงกับที่ใบคาดไว้)
- `qc-trips-l1.4a1b` **S-8** (ตัวควบคุมบรรทัด "ACTIVE เตียง": `quoteTrips` PUBLIC เหมา D1 บนสินค้า ACTIVE ⇒ คาด `BERTH_CHANNEL_CLOSED`) และ **C-1** (ลูป PUBLIC+WEB `quoteTrips`/`quoteTripLine` เหมา D1 ⇒ คาด `BERTH_CHANNEL_CLOSED`) — ตอนนี้ได้ `ok` ตาม SN-2 ของ a1a (PUBLIC+WEB WHOLE เปิด) · ส่วนอื่นของสองข้อ (DRAFT ⇒ NOT_FOUND · STAFF+WEB/POS/SYSTEM/AGENT ⇒ ปิด) ไม่ได้เปลี่ยน · ข้อเสนอ: S-8 ตัวควบคุมใช้ PUBLIC บรรทัด BERTH (หรือ PUBLIC+LIFF) แทน · C-1 ย้าย PUBLIC ออกจากลูปปิด (หรือเปลี่ยนเป็น PUBLIC+LIFF) — ผู้สร้างไม่แก้ข้อสอบ

## พิสูจน์ mutant (ใส่ → รัน a1a → คืนด้วย git checkout)
| mutant | การกลาย | แดง (a1a) |
|---|---|---|
| MU-7 ข้ามเพดาน | ลบ `assertPublicShareInTx` ใน `holdBerthsForBasketInTx` | K-1 K-2 K-4 K-7 |
| MU-1 PUBLIC ทุก mode | `berthChannelOpen` PUBLIC+WEB คืน true ทุก mode | C-1 C-6 C-7 C-8 C-13 |
| MU-4 ปล่อยเตียงเสริม | `berthLineChannelOpen` ไม่ตรวจ extraUnitIds/ฟิลด์แชร์ | C-8 (C-9/C-9b รับ VALIDATION ตามสัญญา) |
| MU-6 ปล่อย linkId | ลบด่าน M5 ใน `pricing.ts` | L-1 L-2 |
| MU-2 เปิด AGENT/LIFF | PUBLIC|AGENT + WHOLE ทุกช่อง | C-1 C-10 C-11 C-12 |
| MU-8 prior = 0 | `prior: 0` ใน `reserveBasketInTx` | K-4 |
คืนด้วย `git checkout` ทุกตัว · src สะอาด · รัน a1a ซ้ำหลังคืน = 59/59

## เบี่ยงจากใบ / ตัดสินเอง
1. ไฟล์บันทึกชื่อ `trips-L1.5a1a.md` (ตามคำสั่งผู้คุม · ใบเขียน `trips-L1.5a1.md`)
2. `capacity.ts` import `./liveaboard/berths` (ฟังก์ชันล้วน · berths.ts import `tenantDb` แต่ capacity ไม่เรียก — กฎ grep หัวไฟล์ไม่ถูกละเมิด) เพื่อให้ทุกด่านใช้ตัวตัดสินเดียว
3. ทางที่ไม่รู้ mode ก่อนล็อก (placeHold ตรง · reserveInTx แถว 1c) ส่ง `"BERTH"` = เปิดเฉพาะช่องที่เปิดทุก mode ⇒ STAFF+COUNTER เท่าเดิม · PUBLIC ปิด
4. `holdShapeError` แยกด้วย `trustRefs` (WHOLE สำหรับตะกร้า · BERTH สำหรับ placeHold ตรง) — `insertHoldInTx` ของ PUBLIC ที่มี unitIds มาจากตะกร้าเท่านั้น
5. M5 อยู่ใน `loadPricingInput` ต่อบรรทัด (หลังขั้น 2 · ก่อน `agencyPort.load`) ⇒ ทั้ง quote และ hold (hold คิดราคาก่อนอ่าน attribution) · ตะกร้าผสม [ทัวร์ + เตียง] + linkId: บรรทัดทัวร์ที่มาก่อนยังอ่านลิงก์ของตัวเองตามเดิม แล้วบรรทัดเตียงปฏิเสธ (ไม่ใช่การอ่านลิงก์เพื่อบรรทัดเตียง)
6. M4 จาก PUBLIC ได้ `BERTH_CHANNEL_CLOSED` ทั้ง `extraBerthPaxTypeId`/`berthSex`/`confirmShare`/เตียงเสริม (ขั้น 2 ก่อนด่าน VALIDATION เดิม)
7. ยืนยัน ∥ ตัวกวาด: ไม่ย้ายลำดับล็อก (`rekeyHoldsToContactInTx` ก่อน 1a คงเดิม) · X-5 ผ่าน (ไม่มีข้อผิดดิบ)

## หนี้
- ข้อความไทย `BERTH_CHANNEL_CLOSED` ยังว่า "เปิดจองได้เฉพาะพนักงานที่หน้าร้าน" — ไม่จริงแล้วสำหรับลูกค้าเว็บ (เหมาเคบินจองได้) · แก้คู่กับจอ/`mapService` ใน a1b
- `capacityRowsOf` คืนแถวให้ PUBLIC+WEB WHOLE แต่ `reserveInTx` แถว 1c ของ PUBLIC ยังปิด — ทาง Sellable ของ platform = a1b ต้องตัดสินว่าจะเปิดด้วย mode ใด
- ข้อความ `BERTH_LINK_NOT_READY` อยู่ใน `pricing.ts` BERTH_TH (ไม่ได้แตะ `src/messages/**`) · จอแปลรหัสเหตุใน a1b

---
## ORACLE-EDIT l1.4a1b (ผู้คุมอนุมัติ · 65ba1e526)
- S-8 ตัวควบคุม "ช่องปิด" ของ PUBLIC = บรรทัด BERTH (S1 เตียงเดียว) และ PUBLIC+LIFF เหมา D1 (ทั้งคู่ `BERTH_CHANNEL_CLOSED`) · C-1 ย้าย PUBLIC+WEB WHOLE ออกจากลูปปิด + ยืนยัน ok ทั้ง `quoteTrips`/`quoteTripLine` · ส่วนอื่นคงเดิม ⇒ l1.4a1b 78/78
- เพื่อนบ้านรอบสอง: w1.2 99/99 · w1.4 89/89 · l1.4a1a 86/86 · l1.3a1 77/77 · a1.5a1 101/101 · a1.8a 91/91 · **w1.2b 71/72 (SN-2 แดง)** — ข้อสอบนับที่เขียน `policySnapshot` ใน src ได้ 5 ที่ (booking.ts:1245 :2017 :2072 · pdpa.ts:513 :772) · diff ของ a1a ไม่มีบรรทัด `policySnapshot` เลย ⇒ แดงจากฐาน/ใบอื่น ไม่ใช่ a1a (อนุมาน: ไม่ได้รัน w1.2b บนฐาน a2ce3c21e)

## รอบแก้เดียว r1 (ผู้ตรวจโค้ดอิสระ · ae00483c7 โค้ด · 459537d44 ข้อสอบ Z + ใบ)
| ข้อ | ที่ | แก้ |
|---|---|---|
| 1 MAJOR สกุลเงิน | `pricing.ts` บล็อกเตียง | PUBLIC + `currency ≠ THB` ⇒ `CURRENCY_NOT_ALLOWED` (หลังขั้น 1 ก่อนตัวแก้เตียง · ไม่มีคำสั่ง) — quote/hold/confirm ผ่าน `loadPricingInput` เดียวกัน · STAFF ไม่แตะ |
| 2 BERTH ก่อนตัวแก้เตียง | `pricing.ts` ขั้น 1 | `berthChannelAny` → `berthChannelOpen(actor, ch, berthLineModeOf(L))` (แบบ `capacity-service.ts:618`) ⇒ PUBLIC รูป BERTH ปิดก่อนตรวจ id · Z-4 วัด SQL 3/3/3 · `berthChannelAny` ลบแล้ว (ไม่มีผู้เรียกทั้ง src/ scripts/) |
| 3 insertHoldInTx | `capacity.ts` ต้น `insertHoldInTx` | PUBLIC + `unitIds` ⇒ ต้องมี `pre` และเซตเท่ากัน ไม่งั้น `BERTH_CHANNEL_CLOSED` (ไม่มีคำสั่ง) |
| 4 เคบินปิดบางเตียง | `berths.ts` `LineBerths.allMainSellable` (แถวเดิม) · `pricing.ts` หลังขั้น 2 · `capacity.ts` WHOLE ใต้ 1c | ช่องที่เปิดเฉพาะ WHOLE + เคบินที่เตียงหลักบางเตียง `sellable=false` ⇒ `BERTH_TAKEN` **ไม่มี details** (รหัสที่มีอยู่ ไม่เผยเหตุ) · STAFF เหมาได้เดิม |
| 5 | `ledger/trips-briefs/L1.5.md` §2.5 | ส่งต่อ a1b: เพดานคน/คำขอ + ประเภทเคบินเดียว (Q8) ที่ platform · `impacts` ไม่ส่ง id ภายใน · `retryAfterSec` ปัดช่วง · ข้อความ `BERTH_CHANNEL_CLOSED` ลูกค้า |
| 6 | ไล่ผู้เรียก | ดูข้างล่าง |

### ข้อ 6 — ผู้เรียก `capacityRowsOf` ที่เห็นผลเปลี่ยน
- grep ทั้ง `src/`: ผู้เรียกจริงมีที่เดียว `src/lib/modules/trips/booking.ts:394` (`policiesOfLines` ของ `holdTrips`/`bookTripsNow` · ภายในโมดูล) — PUBLIC WHOLE ได้แถวแล้วไปต่อทางตะกร้า = สิ่งที่ a1a ตั้งใจ
- `src/lib/modules/trips/sellable-impl.ts:17` ส่งออกผ่านหน้าสัมผัส `Sellable` (`src/lib/core/sellable.ts:147`) แต่ **ไม่มีผู้เรียก** `capacityRowsOf`/`reserveInTx` ของ Sellable ใน `src/lib/core/**`, `src/lib/platform/**`, `src/app/**` (grep ว่าง) ⇒ ทาง "คืนแถวแล้ว reserveInTx แถว 1c ได้ SLOT_CLOSED" ไม่มีผู้ใช้จริงวันนี้ · ผลต่อผู้ใช้จริง = 0 (และสินค้าเรือยังเผยแพร่ไม่ได้จน a1c)

### ข้อสอบเพิ่ม (ORACLE-EDIT L1.5 a1a r1 · กลุ่ม Z 9 ข้อ)
Z-1 (ก) สกุลเงิน (เปิด USD ระดับสินค้าเพื่อให้ทางเดิมของแกนไม่ปิด — STAFF ได้ `FX_RATE_MISSING` ไม่ใช่ CURRENCY_NOT_ALLOWED) · Z-2 (ข) · Z-3 (ค) · Z-4 (ง) · Z-5 (จ) ลิงก์จริงผ่าน `createAgentLink` + ตัวควบคุมทัวร์อย่างเดียวได้ชั้นเอเจนซี่ · Z-6/Z-7 (ฉ) สองลำดับ · Z-8 (ช) · Z-9 (ซ)

### mutant r1 (ใส่ → รัน a1a → git checkout คืน · src สะอาดหลังจบ)
| mutant | แดง |
|---|---|
| (a) ลบเข็มขัดเตียงเสริมใต้ 1c `capacity.ts:704` | Z-2 |
| (b) ลบ `berthLineChannelOpen` ใน `holdBerthsForBasketInTx` (:1271) | Z-2 |
| (d) ย้าย X31 ไปหลัง 1c | Z-3 |
| ลบด่านสกุลเงิน PUBLIC | Z-1 |
| ลบด่านเคบินปิดบางเตียง (pricing) | Z-8 |
| ขั้น 1 กลับเป็น "mode ใดก็ได้" (ตัวแก้เตียงวิ่งก่อนปิด) | Z-4 |
| ปิดด่าน pre ของ `insertHoldInTx` | Z-9 |

### ผลตรวจหลัง r1 (รันจริงบน 459537d44 · src สะอาด)
typecheck เต็ม exit 0 · l1.5a1a **68/68** · l1.4a3 66/66 · l1.4a2 65/65 · l1.4a1b 78/78 · l1.4a1c 22/22 · l1.3b-svc 54/54 · t1.6 125/125 · w1.3 120/120 · w1.4b2 90/90 · fitness 73/73

## w1.2b SN-2 — ไม่ลง ORACLE-EDIT (ข้อพบส่งผู้คุม)
- เลขบรรทัดในข้อความข้อสอบเป็นของข้อความที่ตัดคอมเมนต์แล้ว · ตัวเขียนจริง 5 ที่: `booking.ts` :1326 (สร้าง) · :2087 (เลื่อน changeImpl) · **:2145 `moveCancelledBookingInTx`** · `pdpa.ts` :538 (ลบคีย์ booker · 73ee8792d W1.2b) · :797 (ตัวรับการลบ E1 · 2fb27bf08)
- ตัวเขียน pdpa ทั้งสองเป็นตัวที่ข้อสอบรับอยู่แล้ว · `995a18473` (L1.4 a2) ไม่แตะ `policySnapshot` ใน pdpa.ts
- ตัวที่ 5 = `moveCancelledBookingInTx` (T1.6a2 `4918c9951`): ย้ายการจองออกจากรอบที่ร้านยกเลิก แล้วเขียน snapshot ใหม่ทั้งก้อนจาก `rebaseSnapshotTravel` (วันเดินทาง + วันครบงวดใหม่ · ยอดเดิม) — **เปลี่ยนนโยบายใน snapshot (dueAt)** ไม่ใช่แค่ตัดคีย์ ⇒ ตามคำสั่งผู้คุม "ถ้าแก้ยอด/นโยบาย อย่าแก้" จึงไม่แก้ข้อสอบ
- ข้อสอบมี ORACLE-EDIT T1.6a2 รอบ 3 (มติ A1) ยกเว้นตัวนี้อยู่แล้ว แต่เปิดเฉพาะเมื่อ `fromT16a2Lane(ROOT, booking.ts)` จริง — บนเลนนี้ (หลัง a2 รวมเข้า session/trips) คืน false ⇒ แดงจากฐาน ไม่เกี่ยวกับ a1a · ข้อเสนอ: ผู้เขียนข้อสอบยกเว้น `moveCancelledBookingInTx` แบบไม่ผูกเลน (มติ A1 รับไว้แล้ว · ข้อแบบ SN-1 อยู่ที่ t1.6 MV-3/MV-16)

## รอบสุดท้าย (b0d93312d · ลบ `berthChannelAny`)
w1.2b 71/72 (SN-2 ข้างบน) · w1.2 99/99 · w1.4 89/89 · l1.4a1a 86/86 · l1.3a1 77/77 · a1.5a1 101/101 · a1.8a 91/91 · l1.5a1a 68/68 · typecheck ไฟล์ที่แตะ 0
