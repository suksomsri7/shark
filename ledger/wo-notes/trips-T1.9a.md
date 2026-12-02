# wo-notes · TRIPS T1.9a — ตัวช่วยเปิดร้าน 4 ขั้น: บริการ + ตัวเรียงลำดับ (ไม่รวมจอ)

> ผู้สร้าง · 2 ธ.ค. 2569 · ทรี `shark-trips-l3` · กิ่ง `wip/trips-t1.9` (ฐาน c6bbf5b48) · ใบ `ledger/trips-briefs/T1.9.md` (+ มติรอบ 1/2)

## สิ่งที่ทำ
| ไฟล์ | +/− | งบ |
|---|---|---|
| `src/lib/modules/trips/onboarding-core.ts` (ใหม่ · บริสุทธิ์) | +250 | ≤ 260 |
| `src/lib/modules/trips/onboarding.ts` (ใหม่) | +517 | ≤ 520 |
| `src/lib/modules/trips/onboarding-actions.ts` (ใหม่ · `"use server"`) | +54 | ≤ 130 |
| `src/lib/modules/trips/index.ts` (บล็อก `// TRIPS T1.9 ▸ … ◂`) | +7/−0 | ≤ 12 |
| `src/components/trips/trips-shared.ts` (`bookShopUrl` `bookProductUrl`) | +10/−0 | ≤ 15 |
| `scripts/trips-fixture.mts` (บล็อก `// ── T1.9 setup ──`) | +22/−0 | ≤ 160 |
| `scripts/seed-trips-qc.mts` (บล็อก `// ── T1.9 setup ──`) | +19/−0 | ≤ 200 |

- core: zod 6 ตัว (`setupVMInput` `applySetupTypeInput` `createSetupProductInput` `saveSetupPromptpayInput` `openSetupBookingInput` `previewSetupBookingInput`) · รหัส/ข้อความ §3.3 · `setupSlugOf` · `templateChangesOf` (อ่านทะเบียน defs trips) · `differsOf` (เทียบ JSON ลึก) · `SETUP_DEFAULT_ROWS` · `setupStepsOf` `setupCurrentOf` `setupFirstProductOf` `productMissingOf` `setupTodoOf` · `cutoffTextOf` · ตัวแปลงเวลา · ชนิด `SetupVM`
- บริการ 7 ตัวตาม §3.1 ทุกตัว `tripsUnitGate` ก่อน · คืนผล ไม่ throw (ทุกการเรียกบริการเดิมห่อ try/`.catch` ⇒ `PART_FAILED cause "EXCEPTION"` — ไม่ส่งข้อความดิบออก)
- ด่านรวม: ขั้น 2 = `product.edit ∧ price.edit ∧ departure.edit` (ด่านเดียวของ `setPrice`) · ขั้น 3 = `canManagePaymentProfile(g.member)` จาก role สด (ด่านเดียวของ `savePaymentProfile`)
- **D-9 ยืนยันจากโค้ดก่อนใช้:** (ก) `createOption` คิด `sortOrder` ใต้ `lockProduct … FOR UPDATE` (`products.ts:958–962`) ✓ (ข) `TripDeparture_productId_optionId_startsAt_key … NULLS NOT DISTINCT` อยู่ใน migration จริง (`20270201000100_trips/migration.sql:1057` · agency migration ยืนยันห้าม DROP) และ `insertDepartureTx` (`departures.ts:297–327`) หาซ้ำก่อน + จับ 23505 ใต้ savepoint ✓ ⇒ ใช้ทางกันของผู้ตรวจ (ตัวเลือกที่ไม่ใช่ตัวแรกปิดตัวเองแล้วใช้ตัวแรก)
- ฟิกซ์เจอร์ §8.4: ร้าน "ร้านดำน้ำกะตะ" (`tripsqc-tenant-kata` · slug `kata-dive`) หน่วย TRIPS ว่าง `kata-dive-trips` + หน่วย `kata-dive-legacy` สินค้า DRAFT 1 ตัว ไม่มีโปรไฟล์ · ผู้ใช้ owner/manager/staff-noprice/staff-view/staff-none · ไม่มี PaymentProfile/ระบบแชท · seed รัน 2 ครั้ง: ครั้งแรกสร้าง (tenant 1 · หน่วย 2 · ผู้ใช้ 5 · สมาชิก 5 · สินค้า 1) ครั้งสองไม่เขียน
- LINE: `appSystem` (CHAT active · take 3) แล้ว `Promise.all` ต่อระบบ `chatChannelConnection` เลือก 5 ฟิลด์ (ไม่มี credentials) — ไม่มี `await` ในลูป

## จุดเบี่ยงจากใบ
1. **หาสินค้าจาก token อ่าน `TripProduct` ตรงด้วย `g.db`** (`status DRAFT ∧ slug endsWith -token6`) แทน `listProducts` — กรองที่ฐานตรงเงื่อนไข ถูกกว่า (listProducts อ่านทุกสินค้า + groupBy) · อ่านอย่างเดียว ไม่ใช่ทางลัดเขียน
2. **action มี `assertCan` ชั้นแรก** (สิทธิ์ trips อย่างน้อยหนึ่งตัว) — fitness F6.1 (pre-commit) ปฏิเสธไฟล์ action ที่ไม่มีการตรวจสิทธิ์ · ด่านต่อขั้นยังอยู่ที่บริการ
3. **"มีแล้วข้าม" ของราคา = มีแถวของประเภทคนนั้นแล้ว (ไม่เทียบยอด)** — ทำต่อด้วย token หลังแก้ราคาในฟอร์มจะไม่ทับราคาเดิม (ตาม §4 "เขียนเฉพาะชิ้นที่ขาด")
4. **รอบ: เรียก `materializeSchedule` เฉพาะเมื่อกฎถูกสร้างในคำขอนี้ หรือสินค้ายังไม่มีรอบอนาคต** — เรียกซ้ำบนสินค้าที่ครบจะทำให้ materialize เปิดช่วงที่ 3 (วัน 62–89) เพราะงบนับเฉพาะช่วงที่เปิดธุรกรรม ⇒ กดซ้ำจะสร้างรอบเพิ่ม (ขัด P-7 "ไม่มีแถวใหม่")
5. "รอบขายได้" = `status ∈ {OPEN, GUARANTEED}` ∧ `startsAt > now` (+ ลองเป็นลูกค้า: `cutoffAt` null หรือ > now) — ใบเขียนแค่ "ไม่ CANCELLED"; FULL/CLOSED ไม่นับว่าขายได้
6. `applySetupType`: ทั้งสองโดเมนเป็นแม่แบบที่เลือกแล้ว ⇒ `SKIPPED/SKIPPED` โดยไม่ขอยืนยัน แม้หน่วยมีสินค้า (ไม่มีอะไรเปลี่ยน) · `applyTemplate` ของ trips ล้มด้วยเหตุอื่น ⇒ `BUSY { cause }` (ใบไม่กำหนดรหัส)
7. `openSetupBooking` สินค้า ARCHIVED ⇒ `NOT_FOUND` · `previewSetupBooking` คิดราคาไม่ได้ ⇒ `NO_SELLABLE_DEPARTURE { reason: <รหัส quote> }`
8. `createSetupProduct`: T28 null ∧ ไม่กรอกราคาเด็ก ⇒ `INVALID_INPUT { field }` · วันเริ่ม/รูปช่องผิด ⇒ `INVALID_INPUT` (บาง field มี `details.field`)
9. VM `receiver`: แถว PaymentProfile ที่เลขไม่ว่างแต่ผิดรูป (m-1) แสดงเป็นผู้รับอ่านอย่างเดียว source `PROFILE` ทั้งที่ `receiverFor = null` (ขั้น 3 ยัง PENDING) · `source` = `UNIT_SETTING` เมื่อค่าตั้ง `payments.receiver` มีเลข/ชี้โปรไฟล์
10. ชนิด `SetupVM` อยู่ใน `onboarding-core.ts` (จอ T1.9b import ได้โดยไม่ลากบริการ) · `SetupPreviewVM` อยู่ใน `onboarding.ts`
11. ฟิกซ์เจอร์ร้านกะตะไม่อยู่ใน `TRIPS_SHOPS` / `TRIPS_TENANT_IDS` / `TRIPS_EMAILS` (ตัวนับของข้อสอบเดิมไม่ขยับ) · หน่วยไม่ตั้ง `timezone` (ค่าเริ่ม Asia/Bangkok) · `trips-expected.json` เพิ่มคีย์ `kata`

## รอบ r2 (มติผู้คุมรอบ 3 · E1–E6 · รายงานผู้ตรวจ `scratchpad/t1.9/review-code-a.md`)
- **E1** หลัง `createSchedule` อ่านกฎตัวแรกของสินค้า (`createdAt, id`) · ไม่ใช่ของตัวเอง ⇒ `pauseSchedule` (บริการเดิม) แล้วใช้ตัวแรก (`created:false`) ก่อน materialize — กฎที่ไม่พักเหลือ 1 แถว รอบมาจากกฎเดียว
- **E2** `savePaymentProfile` throw ⇒ อ่านโปรไฟล์ซ้ำ: มีเลข ⇒ `RECEIVER_EXISTS` · อื่น ⇒ `BUSY` (เลขผิดรูปถูกปฏิเสธก่อนถึงบริการแล้ว — catch ไม่ตอบ "เลขไม่ถูกต้อง" อีก)
- **E3** ทาง token: `status DRAFT ∧ productType TOUR ∧ slug ลงท้าย -token6` แล้วต้อง `slug === setupSlugOf(ชื่อไทยที่บันทึก, token)` ตรงตัว · `resumeProductId` ไม่ใช่ TOUR ⇒ `NOT_RESUMABLE` · สินค้าของ token ที่ครบแล้ว ⇒ ok ไม่เขียน (P-7 ตรึงพฤติกรรมนี้ไว้ — ไม่ใช้ `NOT_RESUMABLE` กับทาง token ที่ครบ)
- **E4** "มีราคาแล้ว" นับเฉพาะแถวฐาน (`optionId/seasonId/departureId/cabinTypeId/weekdayMask/bookFrom/travelFrom = null ∧ THB`) ทั้งตอนข้ามและใน facts (ขั้น 2 · missing) · ผล `createSetupProduct.priceKept = [{ code, amountSatang }]` · `openSetupBooking` ไม่มีราคาฐานผู้ใหญ่ ⇒ `NO_PRICE` (รหัสใหม่ใน §3.3 ของตัวช่วย) หลัง `NO_FUTURE_DEPARTURE` ก่อนเขียนใด ๆ
- **E5** VM `otherActiveProducts` (สินค้า ACTIVE อื่นนอก firstProduct · จาก facts เดิม ไม่เพิ่มคิวรี) · `CONFIRM_REQUIRED.details.changes` = trips + agency (`templateChangesOf(…, "agency")` · คีย์ UNIT ของ agency ตัดออก) · โปรไฟล์ agency ที่ต่างนับเป็นเงื่อนไขยืนยันด้วย
- **E6** บริการ 7 ตัวห่อด้วย `guarded` (throw ที่หลุด ⇒ `BUSY`) · ลองเป็นลูกค้าอ่านรอบขายได้ ≤ 31 แถวแล้วข้ามรอบที่ `stopSellBlocks(stopSell, "WEB")` · แถว masked ส่ง `differs:false`
- จุดเบี่ยงเพิ่ม: บริการส่งออกเป็น `export const X = guarded(XRun)` (ไม่ใช่ `export async function`) · core import `defs/agency` เพิ่ม (side-effect ลงทะเบียน)

## ผลรัน
- `qc-trips-t1.9` 114/114 (รอบ 1 ก่อน commit · รอบ 2 หลัง commit + seed ×2) · ใกล้เคียง t1.1 100/100 · t1.2 98/98 · t0.8 160/160 · tsc 0 · fitness 54/54
- r2: `qc-trips-t1.9` 113/114 — แดง S-1 เพราะข้อสอบ/ตัวช่วยเลน (`A_FILES` · `trips-lane-t19.mts` `T19_FILES`) ยังตรึงงบ `onboarding.ts` +520 ของมติเดิม (r2 = +568 ภายในงบใหม่ ≤ 600) · tsc 0 · fitness 54/54

## หนี้
- งบคิวรีวัดรอบแรก (ยังไม่ตรึง · M-5): `loadSetupVM` 20 · ร้านเต็ม 20 · 2 ระบบแชท 17 (LINE 3) · `previewSetupBooking` 22 · ร้านเต็ม 22 · `loadSetupGate` 2 — `receiverFor` + `getPaymentProfile` อ่านซ้ำส่วนที่ `resolveSettings` อ่านแล้ว (เรียกบริการเดิมตามใบ)
- ~~กฎรอบซ้ำ~~ ปิดใน r2 (E1) · พร้อมเพย์: ร้านไม่มีแถว ⇒ คนแรกชนะ คนหลัง `RECEIVER_EXISTS` (E2) · เหลือหนี้เฉพาะแถว PaymentProfile เลขว่างที่สองคนเขียนพร้อมกัน ⇒ คนหลังทับ (กันจริงต้อง conditional update ในบริการเดิม = ใบอื่น) · รอบเกิน 62 วันรองานรายวัน (ตามใบ §10)
- E1 ช่องที่เหลือ: "กฎตัวแรก" ตัดสินด้วย `createdAt, id` — ถ้าธุรกรรมของคำขอที่เริ่มก่อน (createdAt น้อยกว่า) commit หลังอีกคำขออ่านไปแล้ว ทั้งสองอาจเห็นตัวเองเป็นตัวแรก (หน้าต่างแคบมาก · ปิดจริงต้องล็อกต่อสินค้าในบริการเดิม)
- LINE ระบบแชทลำดับที่ 4+ ไม่ถูกอ่าน (เพดาน 3 ตามใบ · N-3)
- รอบ materialize ช่วงแรกสำเร็จ ช่วงสองล้ม ⇒ สินค้ามีรอบอนาคตแล้ว กดซ้ำจะไม่เติมช่วงที่ขาด (งานรายวันเติม)

## สิ่งที่ยังไม่ได้พิสูจน์
- server action ไม่ได้รันจริง (ไม่มีจอ · ข้อสอบตรวจเฉพาะรูปโค้ด SA-1) — `refresh()` / `requireUnit` / `assertCan` ชั้นแรกยังไม่ผ่านการเรียกจากหน้า
- ความพร้อมกันพิสูจน์ด้วยการรัน P-25 รอบเดียวต่อการรันข้อสอบ (ไม่ใช่การทดสอบความเครียด)
- ร้านที่มีสินค้าจำนวนมาก: `readProductFacts` อ่านทุกสินค้าในหน่วย + แถวราคาแบบ distinct (ไม่มีเพดาน)
