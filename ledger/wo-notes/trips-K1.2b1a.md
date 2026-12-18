# wo-notes — TRIPS K1.2 รอบ b1a (จอหลังร้านตั๋ว V2 แบบรอบเวลา · เบา) · ผู้สร้าง · 18 ธ.ค. 2569

กิ่ง `wip/trips-k1.2b1a` (ฐาน 1975603d7 · รวม a3 แล้ว) · ทรี l3 · ไม่แตะ `src/lib/modules/ticket/**` นอก `actions.ts` · ไม่มี migration · ไม่ build/ไม่เปิด dev (ผู้คุม build)

## ผลตรวจเอง (ขั้น 1 · ก่อน build)
- `qc-trips-k1.2b1a` ส่วนไม่ใช้เบราว์เซอร์ **N-1…N-8 เขียว 8/8** · F/B/E ข้าม (ไม่มี `--base`) — รอเซิร์ฟเวอร์ทดสอบของผู้คุม
- typecheck ในเครื่อง (`NODE_OPTIONS=--max-old-space-size=12288 ISO_MEM=14000M … pnpm typecheck` · ลบ `.next/types` ก่อน) **0 error**
- `qc-ticket-public` **24/24**

## ไฟล์ต่อฉาก
| ฉาก | ไฟล์ | ตัวอ่าน | ตัวเขียน (ผ่าน action) |
|---|---|---|---|
| B1 รายการ + สร้าง | `src/app/app/u/[unitSlug]/ticket/page.tsx` (แทนเนื้อเดิม) · `components/ticket/EventList.tsx` · `CreateEventDialog.tsx` | `loadTicketListVM` | `createEventAs` (อีเวนต์ + รอบแรก + ประเภทในคำขอเดียว) |
| B2 หัว + รอบ + ชุด | `src/app/app/u/[unitSlug]/ticket/event/[id]/page.tsx` (แทน) · `EventScreen.tsx` · `EventHeader.tsx` · `SessionsTable.tsx` · `BatchCreateDialog.tsx` | `loadTicketEventVM` | `setEventStatusAs` · `archiveEventAs` · `updateEventAs` · `createSessions` (RULE) |
| B3 แผงรอบ | `SessionPanel.tsx` (`?session=`) | `vm.panel` + `vm.sessions[]` | `updateSession` · `setSessionCapacity` · `setTypeQuota` · `setChannelQuotaAs` · `setSessionStatus` |
| B4 ประเภท | `TypesTab.tsx` (`?tab=types`) | `vm.types` · `previewTypeDefaultQuota` | `addTicketTypeAs` · `updateTicketTypeAs` (ไม่ส่ง quota · ปิดขาย = `active:false`) · `setTypeDefaultQuota` |
| B5 ขายหน้าร้าน | `SellPanel.tsx` + `SessionOrders.tsx` (`?tab=sell&day=&session=&opage=`) · ลบ `SellForm.tsx` | `vm.sessions[].leftByGroup.COUNTER` · `pendingOrders` · `vm.panel.leftForCounter` · `listSessionOrders` | **`sellAtCounterAs`** · `markPaidAs` · `cancelOrderAs` |
| B7 ข้อความตามรหัส | `ErrorNotice.tsx` (`useErrorText` + กล่อง) | — | — |
| ร่วม | `fmt.ts` (วัน/เวลาไทย · จัดรูปเงินจากสตางค์ · แปลงช่องกรอกบาท→สตางค์) · `ui.tsx` (Modal Chip Note Field ReadonlyBar Bar ไอคอน) | | |
| ข้อความ | `src/messages/{th,en}/ticket.json` · `src/i18n/request.ts` +2 บรรทัด (import + `ticket` ใน return) | | |
| actions | `src/lib/modules/ticket/actions.ts` เขียนใหม่: `enter()` = `requireUnit` → ctx `{tenantId: auth.active.tenantId, actorUserId: auth.user.id}` · ลบ `actorUserId`/`tenantId` จาก input · `unitId` จาก slug → ตัวห่อ → `revalidatePath(…/ticket, "layout")` · ไม่ตรวจสิทธิ์ซ้ำ | | |
| ชุดตรวจ | `scripts/qc-trips-k1.2b1a.mts` (25 ข้อ · puppeteer-core จาก /root/dive3d) | | |

- **ชื่อ action เดิม**: grep แล้ว ผู้อ้างนอกจอเดิมมีแค่ `checkInAction` (จอเช็กอินเดิม) — คงชื่อ/ลายเซ็น `(unitSlug, _prev, formData)` · ส่งต่อ `checkInAs` · คืนรูป `CheckInResult` เดิม (ข้อความของแกนคงเดิม · ล้มที่ด่าน/สิทธิ์ ⇒ ข้อความจาก `ticket.json`) ⇒ หน้าเช็กอินเดิมยังทำงาน (b1b ทำจอใหม่)
- `createEventAction` `setEventStatusAction` `archiveEventAction` `addTypeAction` `removeTypeAction` `markPaidAction` `cancelOrderAction` คงชื่อแต่เปลี่ยนเป็นรับ `input` วัตถุ (ผู้เรียกเดียวคือจอเดิมที่ถูกแทน) · **ลบ `createOrderAction`** (ผู้เรียกเดียวคือ `SellForm` ที่ถูกแทน · ทาง PAID ไม่ลงบิลปิดตาม MINOR-6/มติรอบ 6)
- action ใหม่: `updateEventAction` `createSessionsAction` `updateSessionAction` `setSessionStatusAction` `setSessionCapacityAction` `setTypeQuotaAction` `setChannelQuotaAction` `updateTypeAction` `setTypeDefaultQuotaAction` `previewTypeDefaultQuotaAction` (อ่าน) `sellAtCounterAction` `listSessionOrdersAction` (อ่าน · ยังไม่ใช้บนจอ — ออเดอร์โหลดฝั่งเซิร์ฟเวอร์ตาม `opage`)

## ขายหน้าร้าน (§8.2.2 ฝั่งจอ)
- `requestId` uuid v4 สร้างครั้งเดียวต่อฟอร์ม (หลัง hydrate กัน hydration mismatch) · ส่งซ้ำ/กดซ้ำได้ค่าเดิม · ตัวกัน `inflight` + ปุ่มทั้งสอง `disabled={pending}`
- ผลที่ "ออเดอร์ถูกสร้างแล้ว" (สำเร็จ · `PAYMENT_FAILED` · `PAYMENT_UNCERTAIN` · `STATE_CONFLICT` · `REQUEST_MISMATCH`) ⇒ ฟอร์มถัดไปได้ requestId ใหม่ · ล้มก่อนสร้าง (SOLD_OUT · INSUFFICIENT · BUSY …) ⇒ คงค่าเดิม (ส่งซ้ำ = คำขอเดิม)
- กะ POS ปิด (`PAYMENT_FAILED.reason ∈ SHIFT_*` และ `orderCancelled:true`) ⇒ ปุ่ม "บันทึกเป็นค้างจ่าย" = ส่งใหม่ด้วย requestId ใหม่ + `paid:true` + `keepOnPayFail:true` · `PAYMENT_UNCERTAIN` ไม่มีปุ่มรับซ้ำ (ข้อความ "ตรวจบิล {orderNo} ที่ POS ก่อนทำต่อ")
- ป้าย "รับเป็นเงินสด" ใต้ปุ่ม "ขาย + รับเงินแล้ว" · ปุ่มนี้แสดงเมื่อ `vm.canMarkPaid` (สิทธิ์ ∧ อีเวนต์ไม่ยกเลิก · Q12) · ไม่มีสิทธิ์รับเงิน ⇒ จองได้อย่างเดียว + บรรทัดอธิบาย
- Q12: อีเวนต์ CANCELLED ⇒ กล่อง "งานยกเลิกแล้ว ติดต่อลูกค้าเรื่องคืนเงิน" · ปุ่มรับเงินในรายการออเดอร์ใช้ `row.canMarkPaid` ของ `listSessionOrders` (มีเงื่อนไขอีเวนต์ไม่ยกเลิกแล้ว)
- MINOR-9: การ์ด "รายได้ (จ่ายแล้ว)" + คอลัมน์ยอดออเดอร์ + ยอดในข้อความสำเร็จ แสดงเมื่อ `perms.canMarkPaid || perms.canSettingsMoney || OWNER/MANAGER`

## คีย์ข้อความที่ร่างเอง (ผู้คุมดูในภาพคู่)
- รหัสที่ §4 ภาพยังไม่มี: `err.EVENT_NOT_FOUND` · `err.STATE_CONFLICT` (ใช้ถ้อยคำ §8.4.3) · `err.VALIDATION.MODE_SESSION` · `err.VALIDATION.USE_SELL_AT_COUNTER` · `err.VALIDATION.USE_SET_TYPE_DEFAULT_QUOTA` · `err.VALIDATION.RANGE` · `err.VALIDATION.PAST_SLOT` · `err.VALIDATION.END_BEFORE_START` · `err.VALIDATION.CUTOFF_AFTER_START` · `err.SLOT_CLOSED.EVENT_NOT_PUBLISHED` · `err.PAYMENT_FAILED` (`title` ยกเลิกชดเชย / `titleKept` ค้างจ่าย · ถ้อยคำ §8.4.3) · `err.PAYMENT_FAILED.SHIFT_CLOSED` · `err.SESSION_REQUIRED` · `err.TYPE_NOT_FOUND` · `err.TYPE_INACTIVE` · `list.hasMore`
- รหัสที่บริการส่งจริงแต่ใบไม่ได้ระบุ: `err.REQUEST_MISMATCH` (sellAtCounterAs requestId เดิม payload ต่าง) · `err.VALIDATION.END_REQUIRED` (OPEN_DATED · ใส่ไว้ก่อน)
- `SESSION_HAS_ORDERS` มีสองแบบ: แก้เวลา (`title` มี `{sold}` เมื่อมี details) · ยกเลิกรอบ (`cancelTitle` "ยกเลิกไม่ได้" ตามภาพ states #7)
- `INSUFFICIENT_ALLOTMENT` สองแบบ: `group` = กลุ่ม ⇒ "ที่นั่งหน้าร้าน…" · `group` null (ชั้นความจุ) ⇒ `titleCapacity` "ที่นั่งรอบนี้ไม่พอ"
- รหัสไม่รู้จัก ⇒ `err.generic` + รหัสดิบตัวเล็ก · ไม่มีข้อความของ OPEN_DATED/เช็กอิน (b1b) — `FORBIDDEN{reason:OPEN_DATED_NOT_ENABLED}` ตกเป็น `err.FORBIDDEN` ทั่วไปจนกว่า b1b เพิ่ม

## จุดเบี่ยงจากภาพ/ใบ (ขอผู้คุมตัดสินตอนดูภาพคู่)
1. **B5 "รวม ฿900.00" ก่อนกด ⇒ แสดง "รวม {n} ใบ"** — คำสั่ง "จอห้ามคิดเลขเงินเอง" · ยอดเงินแสดงหลังได้ผลบริการ (`totalSatang`) ในข้อความสำเร็จ · ถ้าต้องการยอดก่อนกดตามภาพ ต้องมีช่องจากบริการ (เช่น quote) = รอบ a ใหม่
2. **แท็บ "ค่าตั้งตั๋ว" ในหัวรายการไม่ใส่** — เส้นทางหน้า B6 ยังไม่มี (b2) · b2 ห้ามแตะไฟล์ b1 ⇒ ผู้คุมเลือก: b2 เพิ่มบรรทัดแท็บใน `EventList.tsx` (ไฟล์ b1a) หรือผมเพิ่มลิงก์รอเส้นทาง
3. **หัวหน้าอีเวนต์ "· 10 รอบต่อวัน"** ไม่ใส่ (VM ไม่มีช่อง) · ช่วงวันใช้ `event.startAt/endAt` (อีเวนต์ที่ไม่ได้แก้เวลาตามรอบชุดจะเห็นแค่วันรอบแรก)
4. สิทธิ์ที่ VM ไม่มีช่อง (`ticket.event.setStatus` · `ticket.event.archive` · `ticket.type.delete` · `ticket.order.cancel`) หน้าอ่านด้วย `evaluate` ของ `core/rbac` (อ่านอย่างเดียว · ใช้ซ่อน/แสดงปุ่ม) — บริการตรวจซ้ำทุกคำสั่ง · ถ้าต้องการให้อยู่ใน `perms` ของ VM = รอบ a
5. แผงรอบ: ปุ่ม "บันทึก" ส่งตามลำดับ updateSession → setSessionCapacity → setTypeQuota (ต่อประเภทที่แก้) → setChannelQuotaAs (ต่อช่องทางที่แก้) · หยุดที่ตัวแรกที่ล้ม ⇒ ส่วนก่อนหน้าบันทึกไปแล้ว (ไม่มีคำสั่งรวมแบบทั้งหมดหรือไม่ทำ · ข้อความผิดแสดงที่ช่องที่ล้ม)
6. ช่องปิดขาย (`cutoffAt`): เว้นว่าง = ค่าตั้งร้าน · แสดง "ตามค่าตั้งร้าน · ปิดเมื่อ {effectiveCutoff}" เป็นบรรทัดใต้ช่อง (ช่อง datetime-local ไม่มี placeholder) · ล้างค่าที่ตั้งไว้แล้ว = ลบค่าในช่อง ⇒ `cutoffAt:null`
7. ตารางรอบ: แถวที่ไม่ OPEN แสดง "ไม่ขายแล้ว" ในคอลัมน์เหลือ (MINOR-9) · ยกเลิก = "—" · แถบขายใช้ `capacity ?? sold+held+left`
8. สร้างรอบเป็นชุด: ค่าเริ่ม = พรุ่งนี้ + 6 วัน · เวลาเริ่ม = เวลาที่มีในช่วงที่ดูอยู่ · ความยาว/ความจุจากรอบแรกในช่วง · ตัวนับก่อนกดและบรรทัด "เพดานจากค่าตั้งร้าน {pct}% = n ที่" คิดบนจอ (`floor(pct × ฐาน / 100)` ฐาน = ความจุ ไม่งั้น Σ โควตาประเภท active · นับที่นั่ง ไม่ใช่เงิน · บริการคิดจริงตอนสร้าง)
9. วันแรกเข้าระบบช่วงวัน: ค่าเริ่ม 14 วันของ VM · "เลือกเอง" = ฟอร์ม GET (from/to) · เกิน 62 วัน ⇒ VM `VALIDATION RANGE` ⇒ โหลดค่าเริ่ม + ข้อความ `range.tooLong`
10. กล่องยืนยันใช้ Modal ของ `components/ticket/ui.tsx` (ConfirmDialog กลางมีข้อความไทยฝังในโค้ด ⇒ ใช้กับจออังกฤษไม่ได้)
12. **actions.ts มีด่านหยาบระดับโมดูล** (`enter()`: ต้องมีสิทธิ์ตั๋วอย่างน้อยหนึ่งข้อในหน่วย ไม่งั้น `assertCan` throw) — fitness F6.1 (pre-commit) บังคับให้ไฟล์ action ทุกไฟล์มี `assertCan` · ไม่ใช่การตรวจสิทธิ์รายคำสั่ง (บริการยังตัดสิน FORBIDDEN เอง) · แบบเดียวกับ `trips/departure-screen-actions.ts` `guard()`
11. B1 #2 คำอธิบายอายุในประเภทตั้งต้น (`อายุ 4–11 ปี`) แสดงในกล่องเท่านั้น ไม่บันทึกเป็น `description`

## ช่องที่ขาดจากบริการ (ไม่แก้ · แจ้งผู้คุม)
- ไม่มีช่องที่ขาดจนทำฉาก b1a ไม่ได้ · ข้อ 1 (ยอดก่อนกด) · ข้อ 3 (รอบต่อวัน) · ข้อ 4 (สิทธิ์ 4 ตัวใน `perms`) เป็นของเสริมที่ถ้าต้องการต้องเปิดรอบ a
- `updateSession` ไม่ส่ง `details` ของ `SESSION_DUPLICATE` (ใบ §8.1.2 ระบุ `{sessionId, startsAt, status}`) ⇒ จอใช้เวลาที่ผู้ใช้กรอกแทน (`titleNoTime` เมื่อไม่มี)
- `panel.editTimeReason`/`cancelReason` เป็นข้อความไทยจากบริการ ⇒ จอไม่ใช้ (สร้างข้อความเองจาก `perms` + สถานะ + ยอด เพื่อให้ภาษาอังกฤษถูก)

## เส้นทาง/ฉากที่ต้องเปิดหลัง build (ฟิกซ์เจอร์ = `qc-trips-k1.2b1a --base` สร้างเองทั้งหมด · ร้าน `trips-k12b1a-*` ลบท้ายชุด)
- B1: `/app/u/<slugA>/ticket` (OWNER · STAFF ขายอย่างเดียว = ดูอย่างเดียว)
- B2: `/app/u/<slugA>/ticket/event/<E1>` (ค่าเริ่ม 14 วัน) · ปุ่ม "สร้างรอบเป็นชุด"
- B3: `…/event/<E1>?tab=sessions&from=<พรุ่งนี้>&to=<พรุ่งนี้>&session=<T14 มีคนซื้อ | T17/T18 ว่าง | T16 ยกเลิก | T15 ร้านปิด>`
- B4: `…/event/<E1>?tab=types`
- B5: `…/event/<E1>?tab=sell&day=<พรุ่งนี้>&session=<T11 ขาย | T12 เพดานหน้าร้าน 2 | T14 ออเดอร์>` · หน่วยกะ POS `/app/u/<slugS>/ticket/event/<ES>?tab=sell…` · หน่วยผูก POS `<slugP>`
- B7: อีเวนต์ยกเลิก `…/event/<E3>?tab=sell&day=<+13>&session=<e3>`
- ฟิกซ์เจอร์ (สร้างในชุด): E1 1,210 รอบ (วันนี้−10 ถึง +110 · 09:00–18:00 · ความจุ 120 · ผู้ใหญ่ 350/80 เด็ก 200/30 ผู้สูงอายุ 250/10 · K11 หน้าร้าน 25% เอเจนซี่ 10% + แถว (null,COUNTER)=30 (null,AGENT_PORTAL)=12 ทุกรอบ) · ยกเลิก 3 (พรุ่งนี้ 16:00 · +107 09:00/10:00) · ร้านปิด 1 (พรุ่งนี้ 15:00) · พรุ่งนี้ 14:00 ออเดอร์จริง 4 (PAID 2 · ค้างจ่าย 2) + ถือ LIFF 1 · E2 60 รอบ · E3 ยกเลิกงาน + ค้างจ่าย 1 · E4 OPEN_DATED ร่าง (สวิตช์ปิด) · หน่วย S (POS บังคับกะ ไม่มีกะ) · หน่วย P (POS · ตัวกระตุ้นฝั่งข้อสอบ)

## สิ่งที่ยังไม่แน่ใจ
- ยังไม่เห็นจอจริง (ไม่มี build) — ระยะ/ช่องไฟเทียบภาพ 26 ตรวจรอบ build แรก · ตารางรอบ/ออเดอร์/ประเภทใช้ container query (`@2xl`/`@3xl`) แทน breakpoint จอ เพราะแผงรอบกินที่ด้านขวา
- `crypto.randomUUID` ต้องเป็น secure context (127.0.0.1/HTTPS ผ่าน) · มีทางสำรอง `getRandomValues`
- ตัวเลขในข้อความไทยใช้ `{x, number}` (จัดหลักแบบ th-TH) · อังกฤษใช้ plural
- ชุดตรวจ B-13 ใช้ตัวกระตุ้นบน `PosSale`/`TicketOrder` (แบบ qc-trips-k1.2a3-0 OC-2/OC-3) จำกัดหน่วยฟิกซ์เจอร์ · ลบใน finally
