# บันทึกงาน T1.5 รอบ b — จอเช็กอินไกด์/พนักงาน (ออฟไลน์) · ลิงก์ทีมงานสาธารณะ · จอปิดทริป/หลังปิด · การ์ดรอปิดทริป · ส่งให้ไกด์

> 9 ธ.ค. 2569 · ผู้สร้างรอบ b · กิ่ง `wip/trips-t1.5` (ฐาน cb4c0f1b4) · ใบ `ledger/trips-briefs/T1.5.md` + มติผู้คุม รอบ 1–6 · ภาพ `ledger/design-trips/12b-*`
> ระดับเบา (จอ) · ไม่แก้ตรรกะใน `close.ts` `close-core.ts` `jobs.ts` `ops*.ts` `crew.ts` `platform/trips-crew.ts` · ไม่มี migration · ไม่แตะ `src/proxy.ts` / POS

## จอ / route / action ↔ สิทธิ์ที่ตรวจ
| ของ | ที่ | สิทธิ์ (ตรวจที่เซิร์ฟเวอร์) |
|---|---|---|
| หน้า ปิดทริป (ฉาก 7 ตัวอย่าง→ยืนยัน · ฉาก 8 หลังปิด · E1–E11) | `app/app/u/[unitSlug]/trips/departures/[departureId]/close/page.tsx` → `components/trips/close/CloseScreen.tsx` · `ClosedView.tsx` | requireUnit + `tripsPageGate(departures)` + ตัวโหลด `loadCloseScreenVM` (`trips.departure.view` หรือ `trips.trip.close` · membership สด · หน่วย/ร้านจากแถว) · ตัวอย่างเฉพาะ `trips.trip.close` (ไม่มี ⇒ ดูอย่างเดียว E9) · ยอดเงินเฉพาะ `trips.booking.view` |
| หน้า เช็กอินพนักงาน (ภาพ ก) | `.../[departureId]/ops/page.tsx` → `components/trips/ops/OpsStaff.tsx` → `OpsScreen.tsx` | requireUnit + `tripsPageGate` + `loadStaffCheckinRoster` (`trips.ops.checkin` หรือ `trips.departure.view`) · ไม่มี `trips.ops.checkin` ⇒ ปุ่มเช็กอินกดไม่ได้ (จอ) + action ปฏิเสธ |
| การ์ด รอปิดทริป (ฉาก 6 · D5) | หน้า `/departures` → `components/trips/close/AwaitingCard.tsx` | `loadAwaitingCardVM` (= `listTripsAwaitingClose` ของ a2 + ชื่อรอบ/ตัวนับ) |
| กล่อง ส่งให้ไกด์ (ฉาก 9) | ปุ่ม `trips-mf-send` ในใบรายชื่อ → `components/trips/close/CrewLinkDialog.tsx` | ปุ่มแสดงเมื่อมี `trips.ops.share` · ปุ่ม "ปิดทริป" (`trips-mf-close`) เมื่อมี `trips.trip.close` |
| หน้าลิงก์ทีมงานสาธารณะ | `app/crew/[shop]/page.tsx` (ไม่อ่านฐาน/คุกกี้) → `components/trips/ops/CrewApp.tsx` → `OpsScreen.tsx` | ทุกอย่างผ่าน route ด้านล่าง |
| route ลิงก์ทีมงาน | `app/crew/[shop]/api/route.ts` POST `op = redeem·roster·checkin·report` | โทเค็นใน body (มาจาก `#k=`) · คุกกี้ httpOnly ต่อลิงก์ (`CREW_COOKIE_PREFIX` · `?c=` เลือกตัว) · clientKey จาก `bookRequestFromHeaders` · จำกัดอัตราในบริการ a1 (ต่อเครื่อง 60/นาที + ต่อลิงก์ 120/นาที · ล่ม ⇒ ปิด) · 401/410 ⇒ ลบคุกกี้ · หัว `no-store` + `X-Robots-Tag: noindex` + `Referrer-Policy: no-referrer` · ลิงก์คนขับ ⇒ 403 (รอบ c) |
| action ปิดทริป | `trips/close-actions.ts`: `previewCloseAction` `closeTripAction` `closeLateBookingAction` → `trips.trip.close` · `confirmNoShowFixAction` → `trips.booking.fix` | requireUnit + assertCan + บริการ a2 ตรวจซ้ำ (ล็อก/planHash/ช่วงเวลา) |
| action เช็กอิน/ลิงก์ | `trips/ops-actions.ts`: `loadOpsRosterAction` (checkin∨view) · `submitOpsCheckinsAction` `undoOpsCheckinAction` `submitOpsReportAction` → `trips.ops.checkin` · `listCrewLinksAction` `issueCrewLinkAction` (บทบาทไกด์เท่านั้น) `revokeCrewLinkAction` → `trips.ops.share` | requireUnit + assertCan + บริการ a1 ตรวจซ้ำ |
| ตัวอ่าน/DTO ใหม่ | `trips/close-screens.ts`: `loadCloseScreenVM` `loadAwaitingCardVM` `loadCrewLinksVM` | อ่านอย่างเดียว · เรียก `previewTripClose` `listTripsAwaitingClose` `listCrewLinks` เดิม |

## การตัดสินใจเอง (ใบ/ภาพไม่ได้กำหนด)
1. **ทางของลิงก์**: route เดียว `/crew/<ร้าน>/api` (POST JSON) แทนหลาย route — path ของคุกกี้ `/crew/<ร้าน>` ครอบ · หน้าแลกโทเค็นแล้ว `history.replaceState` ลบ `#k=` ทันที (ก่อนส่งคำขอ) และใส่ `?c=<ป้ายคุกกี้ 12 ตัว>` (ป้าย = sha256(linkId) ไม่ใช่โทเค็น) เพื่อเลือกคุกกี้ของรอบที่เปิด (MN-7)
2. **ที่เก็บในเครื่อง**: IndexedDB `shark-trips-ops:<s-ร้าน | u-หน่วย>:<รอบ>` store roster/queue/meta · X18 ปิด ⇒ ไม่เก็บรายชื่อ · ปิดทริปแล้ว + คิวว่าง ⇒ ลบฐาน · ลิงก์หมดอายุ/เพิกถอน/ใช้ไม่ได้ ⇒ ลบฐาน · ลิงก์หาฐานตอนออฟไลน์ผ่าน localStorage `sel→รอบ` (ไม่มีข้อมูลส่วนตัว) · คิวล้างเฉพาะรายการที่ได้ผลจากเซิร์ฟเวอร์ (M7)
3. **สแกน QR ไม่ตรงรายชื่อในเครื่อง** (ออนไลน์): ส่งเหตุการณ์ `qr` + `paxCount 0` ให้เซิร์ฟเวอร์ตัดสิน (ไม่ใช่รอบนี้ / ยกเลิก-รอคืน / อ่านไม่ได้) — ไม่มีผลต่อการนับ (APPLIED เท่านั้นที่นับ · MJ-2) · ออฟไลน์ ⇒ รูปวอเชอร์ = "ไม่ใช่รอบนี้" ไม่งั้น "อ่านไม่ได้"
4. **E5 "ทุกคนเดินทาง"**: แสดงเมื่อรอบไม่มีเช็กอิน APPLIED และมีการจองที่จะเป็นไม่มา · เลือกแล้วขอตัวอย่างใหม่ด้วย `allTravelled` (planHash ใหม่) · "ยังไม่ปิด" ⇒ ปุ่มยืนยันกดไม่ได้
5. **E9 ดูอย่างเดียว**: บริการ `previewTripClose` ต้องการ `trips.trip.close` ⇒ ผู้ไม่มีสิทธิ์เห็นป้ายดูอย่างเดียว + รายการการจอง (ชื่อ/ช่องทาง/มา-จอง) — ไม่มีตัวเลขตัวอย่าง (ไม่เขียนตัวคำนวณซ้ำในชั้นจอ)
6. **ปุ่มรับเงิน** (D6) = ลิงก์ไปหน้าการจอง `?when=all&b=<id>` · **D7** สรุปหลังปิดไม่มียอดรายได้ (แสดงจำนวนการจอง/คน + คอมฯ ได้สิทธิ์ + เก็บแทนค้างคืน)
7. **ทางซ่อม MN-1** บนหน้าหลังปิด: การจอง TRAVELLED ที่ยังไม่ RECOGNISED ⇒ การ์ด "ต้องตรวจ" + ปุ่ม `closeLateBooking(TRAVELLED)`
8. **ลิงก์ไกด์บนการจองที่ครบแล้ว** ⇒ แผ่น "ลิงก์ไกด์: เพิ่มได้ ลดไม่ได้" + "เช็กอินผิด? แจ้งร้านให้แก้" เป็นข้อความแนะนำ (D3)
9. **เวลา**: จอร้านใช้เวลาร้านที่ตัวอ่านคิดให้ (เขตเวลาหน่วย) · จอไกด์แสดงเวลาหมดอายุลิงก์ตามเครื่อง (ไกด์อยู่พื้นที่เดียวกับร้าน)

10. **ค่าเริ่มของแผ่นยกเลิกเช็กอิน = 0 (ไม่มา)** ตามภาพ ก4b · ปุ่มยืนยันกดไม่ได้เมื่อค่าเท่าเดิม
11. **ปุ่มของใบรายชื่อ** คิดสิทธิ์ในตัวอ่าน `loadManifestOpsCaps` (ไม่ใส่คีย์สิทธิ์ในไฟล์หน้า — ข้อ S-9 ของ t1.1 จับรูป `trips.x.y`)

## ข้อสอบ `scripts/qc-trips-t1.5b.mts` (17 ข้อ)
C-1…C-4 ซอร์ส (action/ด่าน/คีย์อ่อนไหว · i18n คู่ · ลิงก์ไม่มี token ใน path + หัว + zxing dynamic + ไฟล์ crew ไม่เรียกปิดทริป · จอไม่คิดเงิน/ไม่มี migration) ·
V-1…V-3 ตัวอ่าน (ตัวอย่าง/ดูอย่างเดียว/ไม่มีสิทธิ์เงิน/ข้ามหน่วย-ร้าน · การ์ดรอปิด · ลิงก์+ชื่อผู้ออก) ·
B-1…B-10 เซิร์ฟเวอร์จริง (หน้า+สิทธิ์ · ยิง action ตรง 4 คีย์ + ร้านอื่น + ตัวควบคุมเจ้าของ · กล่องส่งให้ไกด์ สร้าง/เพิกถอน · หน้าลิงก์ แลก#/หัว/ข้อมูลไม่เกิน/เช็กอิน · ออฟไลน์จริง setOfflineMode · ผิดรอบ/ร้านอื่น 401/เพิกถอน 410+ลบคุกกี้/หมดอายุ/429 · เช็กอิน+ยกเลิกพนักงาน · ปิดทริป PLAN_CHANGED→ดูใหม่→ปิด · เช็กอินช้า+แก้ไม่มา · ล้น/คีย์ดิบ/ไทยในจออังกฤษ 390+1440)
`--shots` ⇒ ภาพคู่ `scratchpad/t1.5b/pairs/*.png` (ก1 ก2 ก3 ก4 ก4b ก5 ก5b · ฉาก 6/7/8/9 × 390/1440 · E9 · G2 · ไทย/อังกฤษ)

## ต่างจากภาพ/ใบ (ตัดสินเอง)
- ไม่มียอดรายได้ในสรุปหลังปิด (มติ D7) — ภาพมี ฿41,100
- เงินแสดงทศนิยม 2 ตำแหน่ง (`formatBaht` ตัวกลางของแอป เหมือนจอการจอง/ใบรายชื่อ) — ภาพไม่มีทศนิยม
- E9 ดูอย่างเดียวไม่มีตัวเลขตัวอย่าง (บริการตัวอย่างต้องการ trips.trip.close · ไม่คำนวณซ้ำในจอ)
- จอไกด์ไม่มีแถบเวลา/สัญญาณของโทรศัพท์ (ของภาพจำลองเครื่อง) · หน้าพนักงานอยู่ในเปลือกแอป (แถบบน/เมนู)
- Referrer-Policy ของคำตอบ `/crew/*` ถูก proxy ทับเป็น strict-origin-when-cross-origin (ไม่แตะ proxy) — หน้าใช้ `<meta name=referrer content=no-referrer>` · โทเค็นอยู่หลัง # ซึ่งเบราว์เซอร์ไม่ส่งใน Referer อยู่แล้ว
- ป้าย "เอกสารยังไม่ครบ" ในรายชื่อไกด์ใช้เกณฑ์ของ a1 (`docsIncomplete`) — ฟิกซ์เจอร์ที่ไม่มีชื่อผู้เดินทางขึ้นทุกแถว (ตรงพฤติกรรมบริการ)

## หนี้ / ไม่ทำ
- ก5b (ไกด์เปิดหลังร้านปิด): กล่อง "สรุปที่ร้านปิด" แสดง 0/0 — รายชื่อของบริการ a1 (`buildCheckinRoster`) มีเฉพาะการจอง CONFIRMED/PART_PAID/PAID ⇒ หลังปิดการจองเป็น TRAVELLED/NO_SHOW จึงไม่อยู่ในรายชื่อ · แก้ต้องเพิ่มตัวนับหลังปิดในบริการ a1 (ไม่แตะในรอบนี้) · คิว "ส่งหลังปิด" ทำงานปกติ (B-9/LATE_AFTER_CLOSE)
- ผลสแกน (ถูก/ซ้ำ/ไม่ใช่รอบนี้/อ่านไม่ได้) ยังไม่มีข้อสอบผ่านกล้องจริง (เบราว์เซอร์ทดสอบไม่มี QR ในวิดีโอ) — ตรรกะตัดสินอยู่ที่เซิร์ฟเวอร์ (a1 · ทดสอบใน t1.5a1 QR-*) · ภาพคู่ G3 ผลสแกนไม่ได้ถ่าย
- ไกด์ถือหลายลิงก์ร้านเดียวกันแต่เปิด `/crew/<ร้าน>` โดยไม่มี `?c=` ⇒ "ลิงก์ใช้ไม่ได้" (ต้องเปิดจากลิงก์เต็มอีกครั้ง)
- เวลาหมดอายุลิงก์บนจอไกด์ใช้เขตเวลาเครื่อง
- บทบาทคนขับ/จอคนขับ = รอบ c · route ตอบ 403 ให้ลิงก์คนขับ
- ภาษาอังกฤษของเปลือกแอป (เมนูซ้าย/แถบบน) เป็นไทยบางส่วน — ของเดิม ไม่ใช่ของใบนี้

## ผลรัน (โค้ด commit 05951730b · ฐาน QC เลน l3 · build ใหม่ · 127.0.0.1:3243)
| ชุด | ผล |
|---|---|
| qc-trips-t1.5b `--base` (+ `--shots` 32 ภาพ) | 17/17 |
| qc-trips-t1.5a1 | 128/128 |
| qc-trips-t1.5a2 | 121/121 |
| qc-trips-t1.1 | 100/100 (S-9 แดงรอบแรกเพราะคีย์สิทธิ์ในไฟล์หน้า ⇒ ย้ายไปตัวอ่าน `loadManifestOpsCaps`) |
| qc-trips-t1.9 | 139/139 |
| qc-trips-t1.7 | 111/111 |
| qc-trips-w1.2 | 99/99 |
| fitness | 59/59 |
| typecheck | 0 |
| next build | ผ่าน |
