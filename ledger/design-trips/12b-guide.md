# 12b · มือถือไกด์ + ปิดทริป — ภาพร่างของ T1.5 รอบ b

ภาพ: `12b-guide-mobile.html` (ก · PNG `-390`) · `12b-trip-close.html` (ข · PNG `-1440` `-390`) · `12b-states.html` (G1–G10 ไกด์ · E1–E12 ร้าน · PNG `-1440` `-390`)
ที่มา: ใบ `ledger/trips-briefs/T1.5.md` + มติผู้คุมรอบ 1 (ชนะตัวใบ) + `scratchpad/t1.5/review-brief-money.md` (B1 B2 M1–M8 MINOR 1–14) · เปลือกจอ/โทเคนสี = ชุด 06b (ไม่เพิ่มสี) · ฟอนต์ IBM Plex Sans Thai ในเครื่อง · ต้นฉบับ HTML/CSS + สคริปต์เรนเดอร์ `scratchpad/t1.5b-mock/`
ตัวอย่างในภาพ: ร้าน "อันดามันไดฟ์" slug `andaman-dive` · หน่วย "ทัวร์ภูเก็ต" · รอบ เกาะราชาใหญ่ ส. 14 พ.ย. 2569 08:00–17:00 · 6 การจอง 15 คน · ต้นทาง `app.example` · เงินใช้เลขคิดมือ §7 (TR-6911-0142 = แถว 1 · 0151 = แถว 2 · 0148 = แถว 3 · 0157 = แถว 4ก · 0160 = ไม่มาแบบ 4ข)

## 1. จอที่วาด
| # | จอ | ไฟล์ | เส้นทางที่เสนอ |
|---|---|---|---|
| ก1 | หน้าแรกของรอบ (ตัวนับ · สถานะสัญญาณ · สแกน · ดูรายชื่อ · จบงาน) | guide | ลิงก์: `/crew/[shop]` (หลังแลกโทเค็นจาก `#k=` เป็นคุกกี้ · MINOR 9) · พนักงาน: `/app/u/[unitSlug]/trips/departures/[id]/ops` |
| ก2 | รายชื่อ: ค้นหา · ตัวกรอง ทั้งหมด/ยังไม่มา/มาแล้ว · ป้าย เอกสารยังไม่ครบ / ค้างชำระ·ติดต่อร้าน (ไม่มียอด) / มาแล้ว x/y / รอส่ง | guide | ↑ |
| ก3 | กล้อง + ผลสแกน: ถูกต้อง→เลือกจำนวน · ซ้ำ · ไม่ใช่รอบนี้ · อ่านไม่ได้→แตะชื่อแทน · การจองเช็กอินไม่ได้ | guide | ↑ |
| ก4 | แตะชื่อ→เช็กอิน (ผลออฟไลน์ "บันทึกในเครื่องแล้ว") · ยกเลิกเช็กอิน (พนักงาน · ออนไลน์) · ลิงก์ไกด์ "เช็กอินผิด? แจ้งร้าน" | guide | ↑ |
| ก5 | จบงาน: สรุป มา/ไม่มา · บันทึกเหตุการณ์/อุปกรณ์ · ส่งสรุปให้ร้าน · หลังร้านปิด: อ่านอย่างเดียว + คิว "ส่งหลังปิด" | guide | ↑ |
| 6 | การ์ด "รอปิดทริป" ในหน้ารอบและที่ว่าง + "ปิดแล้ว · มีเรื่องต้องดู" | close | `/app/u/[unitSlug]/trips/departures` |
| 7 | ดูตัวอย่างก่อนปิด → ยืนยัน | close | `/app/u/[unitSlug]/trips/departures/[id]/close` |
| 8 | หลังปิด (หน้าเดียวกัน) | close | ↑ |
| 9 | ใบรายชื่อ → ส่งให้ไกด์ (กล่องสร้าง/คัดลอก/เพิกถอน/รายการลิงก์) | close | `.../manifest` (ปุ่ม `trips-mf-send` เดิม) |
| G1–G10 · E1–E12 | สถานะ/ข้อผิดพลาด | states | |

## 2. data-testid ที่เสนอ
### มือถือไกด์ (`trips-ops-*`)
| testid | อะไร | เงื่อนไข / ค่าแอตทริบิวต์ |
|---|---|---|
| `trips-ops` | รากของจอ | `data-actor="link\|staff"` |
| `trips-ops-head` | ทริป · วัน · เวลาออก | |
| `trips-ops-net` | แถบสัญญาณ | `data-state="online\|offline\|late"` · `data-queued=<n>` |
| `trips-ops-count` | ตัวนับ ขึ้นเรือแล้ว x/y คน · การจองมาแล้ว a/b | |
| `trips-ops-scan` / `trips-ops-list-open` / `trips-ops-finish` | ปุ่มหลัก 3 ตัว | scan ซ่อนเมื่อ X18 ปิดและออฟไลน์ (แสดงแบบ disabled) |
| `trips-ops-offline-hint` | "เปิดหน้านี้ไว้ก่อนออกจากฝั่ง" | X18 เปิด |
| `trips-ops-search` / `trips-ops-filter` | ค้นชื่อ/รหัส · ตัวกรอง | `data-filter="all\|waiting\|in"` |
| `trips-ops-list` / `trips-ops-row` | รายชื่อ · แถว | แถว: `data-booking=<code>` `data-checked=<n>` `data-seats=<n>` |
| `trips-ops-tag-docs` / `-tag-due` / `-tag-in` / `-tag-queued` / `-tag-late` | ป้าย เอกสารยังไม่ครบ · ค้างชำระ · มาแล้ว x/y · รอส่ง · ส่งหลังปิด | due: ไม่มีตัวเลขเงินใน DOM เลย |
| `trips-ops-camera` / `-torch` / `-camera-close` / `-tap-instead` | กล้อง | |
| `trips-ops-result` | แผ่นผลสแกน | `data-result="ok\|duplicate\|not-this-trip\|unreadable\|blocked"` |
| `trips-ops-booking` | แผ่นการจอง (แตะชื่อ) | |
| `trips-ops-pax` / `trips-ops-confirm` / `trips-ops-cancel` | เลือกจำนวน · ยืนยัน · ไม่ใช่การจองนี้ | ค่าเริ่ม = ที่นั่งทั้งหมด |
| `trips-ops-undo` | ยกเลิกเช็กอิน | **staff เท่านั้น + ออนไลน์** |
| `trips-ops-ask-shop` | "เช็กอินผิด? แจ้งร้านให้แก้" | link (ดูข้อตัดสิน D3) |
| `trips-ops-toast` | ผลหลังกด | `data-kind="applied\|queued\|merged\|error"` |
| `trips-ops-finish-screen` / `-summary` / `-note-incident` / `-note-equipment` / `-submit` | จบงาน | ช่องละ ≤ 500 ตัว |
| `trips-ops-closed` / `-late-queue` / `-send-late` | หลังร้านปิด | |
| `trips-ops-sync-result` / `-sync-error` / `-merged` / `-undo-stale` | ผลส่งรายรายการ / ส่งไม่สำเร็จ / ชนอีกเครื่อง / UNDO ชน | แถวผล `data-code=REJECTED\|STALE_EPOCH\|LATE_AFTER_CLOSE` |
| `trips-ops-denied` | ลิงก์ใช้ไม่ได้ | `data-code="EXPIRED\|REVOKED\|OTHER_DAY\|INVALID\|CANCELLED"` |
| `trips-ops-no-cache` / `-offline-off` / `-camera-denied` / `-no-storage` | G5 G6 G7 G8 | |

### จอร้าน (`trips-close-*` · `trips-closed-*` · `trips-crew-*`)
| testid | อะไร | เงื่อนไข |
|---|---|---|
| `trips-close-waiting` / `-waiting-row` | การ์ดรอปิดทริป · แถว | แถว `data-reason="partial\|refund\|auto\|overdue\|unscanned"` |
| `trips-close-open` | ดูตัวอย่างและปิด | สิทธิ์ `trips.trip.close` หรือดูอย่างเดียว |
| `trips-close-blocked-refund` / `-auto-at` / `-overdue` | ชิป | overdue = `endsAt + 72 ชม.` (M8) |
| `trips-close-attention` / `-late-checkin` / `-late-sale` | ปิดแล้ว · มีเรื่องต้องดู | M7 · M4 |
| `trips-close` | รากหน้าตัวอย่าง | `data-plan-hash` (ส่งกลับตอนยืนยัน) |
| `trips-close-preview-at` / `-refresh` | เวลาของตัวอย่าง · ดูตัวอย่างใหม่ | |
| `trips-close-kpis` + `-kpi-travelled` `-kpi-noshow` `-kpi-due` `-kpi-commission` | 4 ช่อง | due/commission = "—" เมื่อไม่มี `trips.booking.view` |
| `trips-close-plan` / `-plan-row` | ผลต่อการจอง | แถว `data-outcome="TRAVELLED\|NO_SHOW\|UNTOUCHED\|SKIPPED"` |
| `trips-close-unfinished` | HOLD/PENDING "ยังไม่จบ · ไม่ถูกแตะ" | M4(1) |
| `trips-close-due` / `-receive` | ค้างชำระหลังเดินทาง + รับเงิน | M6 |
| `trips-close-law-vat` | ⚖️ ตรวจกับนักบัญชีของร้าน | มีการจองค้างชำระ (และร้านจด VAT สำหรับข้อความ VAT) |
| `trips-close-commission` | ค่าคอมฯ ที่จะได้สิทธิ์ (ไม่รวม VAT · M5) | มีคอมฯ |
| `trips-close-passthrough` | เก็บแทนของคนไม่มา ⚖️ | มีไม่มา + PT > 0 |
| `trips-close-notes` / `-note-incident` / `-note-equipment` | บันทึก (เติมจากสรุปไกด์ · แก้ได้) | |
| `trips-close-all-travelled` | ตัวเลือก "ทุกคนเดินทาง" | รอบไม่มีเหตุการณ์เช็กอิน |
| `trips-close-confirm-noshow` / `-confirm-early` | ติ๊กยืนยันไม่มา / ปิดก่อน `endsAt` | ต้องติ๊กก่อนปุ่มทำงาน |
| `trips-close-submit` | ยืนยันปิดทริป | disabled เมื่อมีตัวกั้น |
| `trips-close-error` | ข้อผิดพลาด (role=alert) | `data-code="PLAN_CHANGED\|OPEN_REFUND\|BEFORE_START\|ALREADY_CLOSED\|CANCELLED"` |
| `trips-close-readonly` | ไม่มีสิทธิ์ปิด | |
| `trips-closed` / `-badge` / `-unposted` | หลังปิด · ป้าย "ระบบยังไม่ลงบัญชีและยังไม่จ่ายค่าคอมฯ" | |
| `trips-closed-late-checkin` | เช็กอินมาช้าหลังปิด (บนสุด) | NO_SHOW + LATE_AFTER_CLOSE ภายใน `noShowFixUntil` |
| `trips-closed-noshow` / `-fix` / `-fix-dialog` / `-fix-confirm` | แก้ไม่มา→เดินทางแล้ว | สิทธิ์ `trips.booking.fix` · ก่อน `noShowFixUntil` |
| `trips-closed-late-sale` / `-late-sale-travelled` / `-late-sale-noshow` | ขายหลังปิด + ปิดรายการ | `closeLateBooking` |
| `trips-closed-due` / `-summary` / `-passthrough` | ค้างชำระ · สรุป · เก็บแทนค้างคืน | |
| `trips-closed-error` | `data-code="FIX_WINDOW_PASSED"` | |
| `trips-mf-send` | (เดิม) เปิดใช้ | สิทธิ์ `trips.ops.share` · ไม่มีสิทธิ์ ⇒ ไม่แสดง |
| `trips-crew-dialog` / `-role` / `-expires` / `-create` | กล่องส่งให้ไกด์ | DRIVER disabled จนรอบ c |
| `trips-crew-created` / `-url` / `-copy` / `-qr` | ลิงก์ที่เพิ่งสร้าง (แสดงครั้งเดียว) | |
| `trips-crew-links` / `-link-row` / `-revoke` / `-revoke-dialog` | ลิงก์ที่ออกแล้ว | แถว `data-state="active\|revoked\|expired"` |
| `trips-crew-error` | สร้างไม่ได้ | |

## 3. คีย์ i18n ที่เสนอ (`src/messages/{th,en}/trips.json` · ส่วนใหม่ `ops.*` `close.*` `crew.*`)
| คีย์ | ไทย | English |
|---|---|---|
| ops.role.guide | ไกด์ · {shop} | Guide · {shop} |
| ops.when | {date} · ออกเรือ {time} | {date} · departs {time} |
| ops.net.online / offline / queued / late | ออนไลน์ · ส่งครบแล้ว / ไม่มีสัญญาณ / รอส่ง {n} รายการ / ส่งหลังปิด {n} รายการ | Online · all sent / No signal / {n} waiting to send / {n} to send after close |
| ops.count.title / people / bookings / waiting | ขึ้นเรือแล้ว / {a} / {b} คน / มาแล้ว {a} จาก {b} การจอง / ยังไม่มา {n} คน | On board / {a} / {b} people / {a} of {b} bookings arrived / {n} not here yet |
| ops.scan / listOpen / finish | สแกน QR วอเชอร์ / ดูรายชื่อ · แตะชื่อเพื่อเช็กอิน / จบงาน · ส่งสรุปให้ร้าน | Scan voucher QR / Open list · tap a name to check in / Finish · send summary to shop |
| ops.offlineHint.title / body | ไม่มีสัญญาณกลางทะเลก็ใช้ได้ / เปิดหน้านี้ไว้ก่อนออกจากฝั่ง เช็กอินจะเก็บในเครื่องแล้วส่งเองเมื่อมีสัญญาณ | Works without signal at sea / Open this page before leaving shore — check-ins are kept on the phone and sent when signal returns |
| ops.linkUntil | ลิงก์ใช้ได้ถึง {time} · ห้ามส่งต่อให้คนอื่น | Link works until {time} · don't forward it |
| ops.search / filter.all / waiting / in | ค้นชื่อหรือรหัสการจอง / ทั้งหมด {n} / ยังไม่มา {n} / มาแล้ว {n} | Search name or booking code / All {n} / Not here {n} / Arrived {n} |
| ops.tag.docs / due / in / queued / late | เอกสารยังไม่ครบ / ค้างชำระ · ติดต่อร้าน / มาแล้ว {a}/{b} / รอส่ง / ส่งหลังปิด | Documents incomplete / Unpaid · contact shop / Arrived {a}/{b} / Waiting to send / Sent after close |
| ops.checkin / add | เช็กอิน / เพิ่ม | Check in / Add |
| ops.cam.aim / light / torch / close / tapInstead | เล็ง QR บนวอเชอร์ของลูกค้า / ในที่สว่างจ้าให้ลูกค้าเพิ่มความสว่างจอ หรือเปิดไฟฉาย / ไฟฉาย / ปิดกล้อง / อ่านไม่ได้? แตะชื่อแทน | Point at the QR on the voucher / In bright sun ask the guest to turn up screen brightness, or use the torch / Torch / Close camera / Can't scan? Tap the name instead |
| ops.pax.title / booked / all / other | มากี่คน / จองไว้ {n} คน / ครบ / อื่น ๆ | How many came / {n} booked / All / Other |
| ops.confirm / notThis | เช็กอิน {n} คน / ไม่ใช่การจองนี้ · สแกนใหม่ | Check in {n} / Not this booking · scan again |
| ops.dueHint | ค้างชำระก็เช็กอินได้ · ไกด์ไม่ต้องเก็บเงิน ร้านจะติดต่อลูกค้าเอง | Unpaid bookings can still check in · don't collect money, the shop will follow up |
| ops.res.duplicate / notThisTrip / unreadable / blocked (+ .body) | เช็กอินไปแล้ว / วอเชอร์นี้ไม่ใช่ของรอบนี้ (อาจเป็นวันอื่นหรือทริปอื่น — ให้ลูกค้าติดต่อร้าน อย่าพาขึ้นเรือ) / อ่าน QR ไม่ได้ / การจองนี้เช็กอินไม่ได้ (ยกเลิกแล้วหรือรอคืนเงิน — ให้ลูกค้าติดต่อร้าน) | Already checked in / This voucher isn't for this trip (… don't board) / Can't read the QR / This booking can't check in (cancelled or refund pending …) |
| ops.next / retry | สแกนคนต่อไป / ลองอีกครั้ง | Scan next / Try again |
| ops.toast.applied / queued | เช็กอินแล้ว {n} คน / บันทึกในเครื่องแล้ว จะส่งเมื่อมีสัญญาณ | Checked in {n} / Saved on this phone — will send when there's signal |
| ops.toast.merged | อีกเครื่องเช็กอินไว้ {n} คนแล้ว · ใช้ตัวเลขที่มากกว่า | Another phone already checked in {n} · using the higher number |
| ops.undo / undoHint / undoStale | ยกเลิกเช็กอิน · เหลือ {n} คน / ยกเลิกได้เฉพาะตอนมีสัญญาณ … / ยกเลิกไม่สำเร็จ · ตัวเลขเพิ่งเปลี่ยน | Undo check-in · {n} left / Undo only works online … / Couldn't undo · the number just changed |
| ops.askShop / linkCannotLower | เช็กอินผิด? แจ้งร้านให้แก้ / ลิงก์ไกด์: เพิ่มจำนวนได้ ลดเองไม่ได้ | Wrong check-in? Ask the shop to fix it / Guide link can add, not reduce |
| ops.finish.title / came / noShow / incident / equipment / optional / noPersonal / submit / afterSubmit | จบงาน / มา / ไม่มา / เหตุการณ์ระหว่างทริป / อุปกรณ์เสียหาย/หาย / ไม่บังคับ / อย่าใส่ชื่อ เบอร์ หรืออาการป่วยของลูกค้า / ส่งสรุปให้ร้านปิดทริป / ส่งแล้วยังเช็กอินเพิ่มได้จนกว่าร้านจะปิดทริป | Finish / Came / No-show / What happened on the trip / Damaged or lost gear / Optional / Don't enter guest names, phone numbers or health details / Send summary for the shop to close the trip / You can still check people in until the shop closes the trip |
| ops.closed.title / at / pending / sendNow / wipeHint | ร้านปิดทริปแล้ว / ปิดเมื่อ {time} · หน้านี้ดูอย่างเดียว / ยังมีเช็กอินในเครื่องที่ร้านยังไม่ได้รับ … / ส่งให้ร้านตอนนี้ / ส่งครบแล้วข้อมูลรายชื่อในเครื่องจะถูกลบเอง | Shop has closed this trip / Closed at {time} · view only / Some check-ins on this phone haven't reached the shop … / Send to shop now / Once sent, the list is deleted from this phone |
| ops.denied.expired / revoked / otherDay / invalid / cancelled | ลิงก์นี้หมดอายุแล้ว / ร้านยกเลิกลิงก์นี้แล้ว / ลิงก์นี้เป็นของรอบ {date} / ลิงก์นี้ใช้ไม่ได้ / รอบนี้ถูกยกเลิก | This link has expired / The shop cancelled this link / This link is for the {date} trip / This link doesn't work / This trip was cancelled |
| ops.noCache / offlineOff / cameraDenied / noStorage | ยังไม่ได้โหลดรายชื่อ … / ร้านตั้งให้เช็กอินได้เฉพาะตอนมีสัญญาณ / เปิดกล้องไม่ได้ … / เครื่องนี้เก็บเช็กอินตอนไม่มีสัญญาณไม่ได้ … | List not downloaded yet … / This shop only allows check-in with signal / Camera unavailable … / This browser can't keep offline check-ins … |
| ops.sync.notCounted / rejected / staleEpoch / failed | ไม่ถูกนับ / การจองนี้ยกเลิกหรือรอคืนเงิน — ติดต่อร้าน / ร้านยกเลิกเช็กอินนี้หลังเครื่องนี้บันทึก — ถ้ามาจริงให้เช็กอินใหม่ / ส่งไม่สำเร็จ · ข้อมูลยังอยู่ในเครื่อง ระบบจะลองใหม่ทุก 30 วินาที | Not counted / Booking cancelled or refund pending — contact shop / The shop undid this check-in after this phone saved it — check in again if they're here / Couldn't send · still saved, retrying every 30 seconds |
| close.waiting.title / hint | รอปิดทริป · {n} รอบ / ปิดทริปแล้วระบบจะนับรายได้ เปลี่ยนค่าคอมฯ เป็น "ได้สิทธิ์" และส่งสัญญาณให้แต้มสมาชิก | Trips to close · {n} / Closing a trip counts revenue, marks agent commission as earned and signals member points |
| close.chip.partial / guideSent / refund / auto / overdue | สแกนไม่ครบ · ต้องยืนยัน "ไม่มา" {n} / ไกด์ส่งสรุปแล้ว / มีคำขอคืนเงินค้าง {n} · ปิดไม่ได้จนตัดสิน / ระบบจะปิดเอง {time} · ถือว่าทุกคนเดินทาง / ค้างเกิน 3 วัน · ค่าคอมฯ และรายได้ยังไม่ถูกนับ | Not all scanned · confirm {n} no-show / Guide sent summary / {n} open refund request · resolve first / Closes automatically {time} · everyone counted as travelled / Over 3 days · revenue and commission not counted yet |
| close.attention / lateCheckin / lateSale | ปิดแล้ว · มีเรื่องต้องดู / เช็กอินมาช้าหลังปิด {n} / ขายหลังปิดทริป {n} | Closed · needs attention / Late check-ins after close {n} / Sold after close {n} |
| close.title / previewAt / refresh | ปิดทริป · {product} / ตัวอย่าง ณ {time} / ดูตัวอย่างใหม่ | Close trip · {product} / Preview as of {time} / Refresh preview |
| close.kpi.travelled / noShow / due / commission | เดินทางแล้ว / ไม่มา / ค้างชำระหลังเดินทาง / ค่าคอมฯ ที่จะ "ได้สิทธิ์" | Travelled / No-show / Unpaid after travel / Commission to be earned |
| close.kpi.partialNote / fixUntil / dueNote / commissionNote | มาบางคน {n} การจอง (นับทั้งการจอง) / แก้ได้ถึง {time} ถ้าปิดตอนนี้ / ยังทวงได้ ไม่ถูกยกเลิก / ยังไม่จ่าย · ไม่รวม VAT | {n} partly arrived (whole booking counts) / Can be corrected until {time} if closed now / Still collectable / Not paid yet · excl. VAT |
| close.outcome.TRAVELLED / NO_SHOW / UNTOUCHED / SKIPPED | เดินทางแล้ว / ไม่มา / ยังไม่จบ · ไม่ถูกแตะ / ข้าม | Travelled / No-show / Not final · untouched / Skipped |
| close.due.title / receive / ptNote / vatNote | ค้างชำระหลังเดินทาง / รับเงิน / ยอดนี้รวมค่าอุทยานของคนที่ไม่มา {amount} / ร้านจด VAT: ยอดที่ยังไม่จ่ายตอนเดินทาง ควรออกใบกำกับเมื่อไร ให้ตรวจกับนักบัญชี ระบบยังไม่ลงบัญชีให้ | Unpaid after travel / Receive payment / Includes park fees for guests who didn't come: {amount} / VAT-registered: check with your accountant when to issue the tax invoice for amounts unpaid at travel — not posted to the books |
| close.law | ⚖️ ตรวจกับนักบัญชีของร้าน | ⚖️ Check with your accountant |
| close.commission.title / netted / payout / note | ค่าคอมฯ เอเจนซี่ / หักจากยอดที่เอเจนซี่ค้างร้าน / ร้านจ่ายเอเจนซี่ภายหลัง / ปิดแล้วเปลี่ยนเป็น "ได้สิทธิ์" · ยังไม่จ่าย ยังไม่หัก ณ ที่จ่าย · ตัวเลขไม่รวม VAT ค่าคอมฯ | Agent commission / Netted against what the agent owes / Shop pays the agent later / Becomes "earned" on close · not paid, no withholding yet · excl. commission VAT |
| close.pt.title / pending / noRefund | เงินเก็บแทนของคนไม่มา / ถ้ายังไม่มาเมื่อพ้นช่วงแก้ ({time}) จะเข้ารายการ "เก็บแทนค้างคืน" / ระบบยังไม่คืนเงินเก็บแทนให้ · ร้านคืนเองนอกระบบได้ระหว่างนี้ | Pass-through for no-shows / If still a no-show after {time} it moves to "pass-through to return" / The system doesn't refund pass-through yet · return it outside the system meanwhile |
| close.notes.title / hint | บันทึกจากไกด์ / แก้ได้ก่อนปิด · ห้ามใส่ชื่อ/เบอร์ | Guide notes / Editable before closing · no names or phone numbers |
| close.confirmNoShow / confirmEarly / allTravelled / notYet | ยืนยันว่า {n} การจองที่ไม่มีใครเช็กอิน "ไม่มา" / เข้าใจแล้ว ปิดก่อนจบทริป / ทุกคนเดินทาง / ยังไม่ปิด · จะเช็กอินย้อนหลังก่อน | Confirm {n} bookings with no check-in as no-show / I understand — close before the trip ends / Everyone travelled / Don't close yet · check in first |
| close.effects | ระบบยังไม่ลงบัญชีและยังไม่จ่ายค่าคอมฯ · ปิดแล้ว: นับรายได้ … · ปิดแล้วเปิดกลับทั้งรอบไม่ได้ | Not posted to the books, commission not paid · Closing will: … · A closed trip can't be reopened |
| close.submit / back | ยืนยันปิดทริป / กลับ | Close trip / Back |
| close.err.PLAN_CHANGED / OPEN_REFUND / BEFORE_START / BEFORE_END / ALREADY_CLOSED / SNAPSHOT_INVALID / CANCELLED / FIX_WINDOW_PASSED / readonly | ข้อมูลเปลี่ยนระหว่างที่ดู — ดูตัวอย่างใหม่ / ปิดทริปไม่ได้ · มีคำขอคืนเงินค้าง {n} รายการ / ปิดทริปได้หลังเวลาออก {time} / ทริปยังไม่จบ … / รอบนี้ปิดไปแล้วโดย {who} เมื่อ {time} / ข้อมูลราคาของการจองนี้อ่านไม่ได้ — ปิดทริปจะข้ามรายการนี้ / รอบนี้ถูกยกเลิก · ไม่ต้องปิดทริป / แก้ไม่ได้แล้ว · พ้น {time} / ดูตัวอย่างได้อย่างเดียว | Details changed while you were looking — refresh the preview / Can't close · {n} open refund request / You can close after departure {time} / Trip hasn't ended … / Already closed by {who} at {time} / This booking's price data can't be read — it will be skipped / Trip cancelled · nothing to close / Too late to correct · window ended {time} / View only |
| closed.title / by / badge / unposted | ปิดทริปแล้ว · {product} / ปิดเมื่อ {time} โดย {who} / ปิดทริปแล้ว / ระบบยังไม่ลงบัญชีและยังไม่จ่ายค่าคอมฯ | Trip closed · {product} / Closed {time} by {who} / Closed / Not posted to the books, commission not paid |
| closed.lateCheckin / fix / fixDialog / fixConfirm | เช็กอินมาช้าหลังปิด · {n} / แก้เป็น "เดินทางแล้ว" / แก้ "ไม่มา" เป็น "เดินทางแล้ว"? … แก้กลับเป็น "ไม่มา" อีกไม่ได้ / ยืนยัน เดินทางแล้ว | Late check-ins after close · {n} / Mark as travelled / Change no-show to travelled? … can't be changed back / Confirm travelled |
| closed.lateSale / lateSaleHint / asTravelled / asNoShow | ขายหลังปิดทริป · {n} / การจองที่ยืนยันหรือจ่ายเงินหลังรอบนี้ปิดแล้ว … / ปิดเป็น "เดินทางแล้ว" / ปิดเป็น "ไม่มา" | Sold after close · {n} / Bookings confirmed or paid after this trip closed … / Close as travelled / Close as no-show |
| closed.summary.revenue / commission / ptReturn | รายได้ที่นับ (รอลงบัญชี) / ค่าคอมฯ ได้สิทธิ์ (ยังไม่จ่าย) / เก็บแทนค้างคืน | Revenue counted (not posted) / Commission earned (unpaid) / Pass-through to return |
| crew.send / title / intro | ส่งให้ไกด์ / ส่งลิงก์ให้ไกด์ / ไกด์เปิดลิงก์บนมือถือได้เลย ไม่ต้องมีบัญชี … ไม่เห็นเงิน เบอร์ เลขเอกสาร ข้อมูลสุขภาพ … | Send to guide / Send a link to the guide / The guide opens it on their phone, no account needed … can't see money, phone numbers, ID numbers or health info … |
| crew.role.GUIDE / DRIVER / driverSoon | ไกด์ · เช็กอินขึ้นเรือ / คนขับ · ลำดับจุดรับ / ยังไม่เปิดใช้ (ต้องจัดรถก่อน) | Guide · boarding check-in / Driver · pickup order / Not available yet (assign vehicles first) |
| crew.expires / expiresHint | ใช้ได้ถึง / (จบรอบ + {h} ชม. · ตามค่าตั้ง) | Valid until / (trip end + {h} h · from settings) |
| crew.created / copy / shareHint | สร้างลิงก์แล้ว — คัดลอกตอนนี้ ปิดกล่องแล้วดูอีกไม่ได้ / คัดลอก / ส่งในแชทถึงไกด์คนเดียว · ลิงก์หลุด ⇒ กดเพิกถอนแล้วสร้างใหม่ | Link created — copy it now, it won't be shown again / Copy / Send it to one guide only · leaked? revoke and create a new one |
| crew.links / col.* / state.active / revoked / expired / never | ลิงก์ที่ออกแล้วของรอบนี้ / บทบาท · ออกโดย · เมื่อ · ใช้ล่าสุด · สถานะ / ใช้ได้ / เพิกถอนแล้ว / หมดอายุ / ยังไม่เปิด | Links issued for this trip / Role · Issued by · When · Last used · Status / Active / Revoked / Expired / Not opened |
| crew.revoke / revokeTitle / revokeBody / create / error | เพิกถอน / เพิกถอนลิงก์ไกด์? / เครื่องที่เปิดลิงก์นี้จะเช็กอินต่อไม่ได้ … เช็กอินที่เครื่องยังไม่ได้ส่งจะหายไป / สร้างลิงก์ใหม่ / สร้างลิงก์ไม่ได้ … | Revoke / Revoke guide link? / Phones using it can no longer check in … unsent check-ins will be lost / Create new link / Couldn't create link … |

## 4. จุดที่ต่างจากภาพ 12 เดิม และเหตุผล
| ภาพ 12 เดิม | 12b | เหตุผล |
|---|---|---|
| ค · "ขายเพิ่มบนเรือ ฿3,400" (POS) | ตัด | OQ189 · ไม่มีข้อมูล (L1.9) |
| ค · ปุ่มส่งข้อความขอบคุณ + ลิงก์รีวิว / ส่งลิงก์รูปถ่ายใต้น้ำ | ตัด | OQ189 · T1.8b · OQ92 |
| ค · "ปิดทริป" ปุ่มเดียวบนมือถือไกด์ | ไกด์ "ส่งสรุปให้ร้าน" · ร้านปิดบนจอร้านผ่านหน้าตัวอย่าง → ยืนยัน | ลิงก์ไกด์ปิดไม่ได้ (§5) · B2 ต้องมี planHash จากตัวอย่าง |
| ค · "ปิดทริปแล้วเกิดอะไร: รับรู้รายได้ · คอมมิชชันเข้ารอบจ่าย · แต้มสมาชิกเข้า · ต้นทุนสรุป" | "ระบบยังไม่ลงบัญชีและยังไม่จ่ายค่าคอมฯ" + "ได้สิทธิ์ · ยังไม่จ่าย" + "ส่งสัญญาณแต้ม" | ทุกแถวเงิน UNPOSTED (OQ21/141) · จ่ายคอมฯ = A1.7 · แต้มจริง = X.2 |
| ก · ป้าย "ดูแลพิเศษ" (เด็ก 6 ขวบว่ายน้ำไม่เป็น · แพ้กุ้ง · ฮาลาล) | ตัดจากจอไกด์ | สุขภาพ/อาหาร = ออนไลน์และพนักงานที่มี `trips.passenger.health` เท่านั้น · ลิงก์ไม่เห็น (OQ193 ⚖️) |
| ก · ชื่อเต็ม "สมชาย ใจดี" + "ขาดรายชื่อ · กรอกที่นี่ได้เลย" + ปุ่ม "รอ" | ชื่อย่อ "สมชาย ใ." · ป้าย "เอกสารยังไม่ครบ · แจ้งร้าน" (ไม่มีช่องกรอก) | OQ193 ข้อมูลเท่าที่จำเป็น · ใบไม่ให้ลิงก์แก้รายชื่อ |
| ก · ปุ่มล่าง "ไม่มา" / "โทรหาลูกค้า" | ตัด · ไม่มีเบอร์ | ไกด์ทำ NO_SHOW ไม่ได้ (STAFF เท่านั้น · `state.ts:52–54`) · ไม่มีเบอร์ในเครื่อง |
| ก · ช่องติ๊กต่อแถว (มา/ไม่มา) | ปุ่มเช็กอิน 64×56 ต่อแถว + แผ่นเลือกจำนวน (มาบางคน) | นับระดับการจอง + `paxCount` (§4) · มือเดียวกลางแดด |
| ก · "ออฟไลน์ · จะซิงก์เอง" ป้ายเล็ก | แถบสัญญาณเต็มกว้าง ดำ/ขาว + "รอส่ง N" + ป้าย "รอส่ง" ต่อแถว | ต้องเห็นชัดกลางแดด · M7 คิวต้องไม่หายเงียบ |
| ข · จอคนขับ / ชื่อคนขับ | ไม่วาด · บทบาทคนขับ disabled ในกล่องส่งลิงก์ | รอบ c (หลัง T1.4b) · ไม่มีข้อมูลคนขับ |
| ใบรายชื่อ · "ส่งให้ไกด์และคนขับ" ปุ่มเดียว | "ส่งให้ไกด์" + กล่องบทบาท | คนขับรอบ c |
| — | ใหม่: รอปิดทริป · เช็กอินมาช้าหลังปิด · ขายหลังปิด · ค้างชำระหลังเดินทาง + รับเงิน · ⚖️ เก็บแทนค้างคืน · E1–E12 | มติ M4 M6 M7 M8 B2 · OQ179 OQ182 |

## 5. ข้อมูลที่จอต้องการจากบริการ (ให้ผู้เขียนข้อสอบ / ผู้สร้าง a1 a2 รู้)
**a1 · รายชื่อของรอบสำหรับลิงก์ (`loadCrewRoster` หรือชื่ออื่น)**
- รอบ: `departureId` · `titleTh/En` · `localDate` · `timeText` · `startsAt` `endsAt` · สถานะรอบ (CANCELLED?) · `closedAt?` · ชื่อร้าน · `expiresAt` ของลิงก์ · ค่า X18 `offlineCheckin`
- ต่อการจอง (เฉพาะ CONFIRMED/PART_PAID/PAID + การจองที่ปฏิเสธเช็กอิน ไม่ต้องส่ง): `bookingId` · `code` · `voucherDigest` · **ชื่อผู้จองแบบย่อ (ทำที่เซิร์ฟเวอร์ — ชื่อ + อักษรแรกของนามสกุล)** · ที่นั่งรวม + ป้ายประเภทคน (เช่น 2 ผู้ใหญ่ 1 เด็ก) · `checkedInPax` · `checkinEpoch` (MINOR 8) · ธง `docsIncomplete` · ธง `owes` (boolean เท่านั้น ไม่มียอด) · **จุดรับ + เวลารับ** (ใบ §4 ยังไม่ระบุ — ภาพต้องการ · ดู D1)
- ห้ามมี: เบอร์ · อีเมล · เลขเอกสาร · สุขภาพ · ยอดเงิน · `bookerPartyId` · ช่องทาง/เอเจนซี่ (ไม่จำเป็นต่อไกด์)
- ผู้ใช้ staff (`/ops`): เพิ่ม `canUndo` (มี `trips.ops.checkin` + ออนไลน์)
**a1 · `recordCheckinEvents` ผลต่อเหตุการณ์**: `eventKey` → `result` (`APPLIED|DUPLICATE|NO_EFFECT|LATE_AFTER_CLOSE|REJECTED`) + `reason` (`NOT_THIS_TRIP|BOOKING_BLOCKED|STALE_EPOCH|…`) + `checkedInPax` ปัจจุบัน + `checkinEpoch` · จอใช้: ล้างคิวเฉพาะรายการที่ได้ผล (M7) · แสดง merged เมื่อ `checkedInPax` > ที่เครื่องส่ง · ตอบรวม `departureClosed: closedAt?`
- `undoCheckin` คืน `STALE` พร้อม `checkedInPax` ปัจจุบัน (G10)
- ลิงก์ใช้ไม่ได้: แยกรหัส `EXPIRED` `REVOKED` `CANCELLED` และ `OTHER_DAY` (= ลิงก์ถูกต้องแต่ `localDate` ≠ วันนี้ — จอบอกวันที่ของรอบของลิงก์เองเท่านั้น) · โทเค็นผิด/ร้านอื่น = `INVALID` ข้อความเดียว
**a1 · ลิงก์ทีมงาน**: `createCrewLink({departureId, role})` คืน `url` เต็มครั้งเดียว (`/crew/[shop]#k=<token>`) + `expiresAt` · `listCrewLinks(departureId)` = role · createdBy (ชื่อ) · createdAt · lastUsedAt · revokedAt · expiresAt (ไม่มี token) · `revokeCrewLink(id)`
**a2 · `previewTripClose`**: `planHash` · `previewAt` · ต่อการจอง: code · ชื่อผู้จอง (staff) · ช่องทาง · ที่นั่ง/มา · สถานะปัจจุบัน · `outcome` (`TRAVELLED|NO_SHOW|UNTOUCHED|SKIPPED` + เหตุ เช่น `SNAPSHOT_INVALID`) · ยอดค้างจากงวด (ต้องมี `trips.booking.view`) · ส่วนเก็บแทนของคนไม่มา (PT ต่อคนที่ไม่มา — ทั้งการจองที่ไม่มาและที่มาบางคน · MINOR 5) · คอมฯ: เอเจนซี่ · โหมด NETTED/PAYOUT · `earned` ไม่รวม VAT (M5) · ตัวกั้น: รายการคำขอคืนเงินเปิด (bookingId · code · สถานะ · ยื่นเมื่อ) · ธง `hasCheckinEvents` (ให้แสดงตัวเลือก "ทุกคนเดินทาง") · `beforeStart` `beforeEnd` · `noShowFixUntilIfClosedNow` · `vatRegistered` (ข้อความ ⚖️ VAT) · บันทึกไกด์ล่าสุด (ดู D2) · ถ้าปิดแล้ว: ผลการปิด + ผู้ปิด (STAFF ชื่อ / SYSTEM)
**a2 · `closeTrip`** ต้องรับ `{planHash, allTravelled?, confirmNoShow:true, confirmEarly?, notes, idempotencyKey}` · คืนรหัส `PLAN_CHANGED` `OPEN_REFUND` (+ รายการ) `BEFORE_START` `ALREADY_CLOSED` (+ ผลครั้งแรก · MINOR 7)
**a2 · หลังปิด/รายการรอปิด**: `listTripsAwaitingClose(unitId)` = รอบที่จบแล้วไม่มีแถวปิด (เหตุ: partial / unscanned + เวลาปิดเอง X17 / refund / overdue 72 ชม.) + รอบที่ปิดแล้วมี NO_SHOW+`LATE_AFTER_CLOSE` ภายใน `noShowFixUntil` หรือมี "ขายหลังปิด" · ต่อรอบที่ปิด: รายการไม่มา + `noShowFixUntil` · เช็กอินมาช้า (deviceAt · receivedAt · paxCount) · ขายหลังปิด · ค้างชำระหลังเดินทาง (TRAVELLED + งวด OPEN/PARTLY_PAID/OVERDUE) · เก็บแทนค้างคืน (หลังสรุปไม่มา) · ยอดรายได้ที่นับรวม · คอมฯ EARNED รวม
**จอการจอง (นอกภาพ)**: ปุ่มรับเงินเมื่อ TRAVELLED + งวดเปิด (M6(2)) — ปุ่ม "รับเงิน" ในภาพลิงก์ไปหน้าการจอง

## 6. จุดที่ต้องให้ผู้คุมตัดสิน
- **D1 จุดรับ/เวลารับในรายชื่อของไกด์**: ใบ §4 store `roster` ไม่มีจุดรับ แต่ภาพ (และงานเช็กอินจริง) ต้องใช้ · ค่าแนะนำ = ส่งชื่อสถานที่ + เวลา (ไม่ใช่ที่อยู่ห้อง/บ้านเลขที่ที่ลูกค้าพิมพ์ — ใช้ `place` ระดับโรงแรม/จุด) · ถ้าไม่ให้ ⇒ ตัดบรรทัดจุดรับออกจากแถว
- **D2 "ส่งสรุปให้ร้าน" ของไกด์เก็บที่ไหน**: แบบข้อมูล §2 มี `notes` เฉพาะในแถวปิด (สร้างตอนร้านปิด) · ไม่มีที่เก็บสรุปของไกด์ก่อนปิด · ทางเลือก: (ก) ตารางเล็ก/แถวเหตุการณ์ `TripCrewReport {departureId, crewLinkId|userId, notes Json ≤500/ช่อง, at}` ต่อท้ายอย่างเดียว ให้หน้าตัวอย่างเติมช่องบันทึก (ข) ตัดปุ่มส่งสรุปออก ไกด์บอกร้านทางแชท ร้านพิมพ์เองในหน้าตัวอย่าง · ค่าแนะนำ (ก) ถ้า a1 ยังไม่ปิด migration · ไม่งั้น (ข) ในรุ่นแรก
- **D3 ลิงก์ไกด์ลดจำนวน/ยกเลิกเช็กอิน**: ใบ §5 ไม่ให้ · ภาพทำปุ่ม "เช็กอินผิด? แจ้งร้านให้แก้" — ถ้าไม่มีช่องทางส่ง (D2) ให้ปุ่มนี้เป็นข้อความเฉย ๆ "ติดต่อร้านเพื่อแก้" · ไม่เพิ่มบริการ
- **D4 `OTHER_DAY`**: ภาพบอกวันที่ของรอบของลิงก์เอง (ไม่ใช่ของการจองอื่น · ไม่ขัด MINOR 9) และให้เปิดต่อได้ถ้าลิงก์ยังไม่หมดอายุ — หรือจะไม่แยกจาก "ใช้ได้" เลย (หัวจอบอกวันอยู่แล้ว) · ค่าแนะนำ: ไม่บล็อก แค่ขึ้นแถบเตือนเมื่อ `localDate` ≠ วันนี้
- **D5 ที่อยู่ของการ์ด "รอปิดทริป"**: ภาพวางในหน้ารอบและที่ว่าง · M8(2) เขียนว่า "หน้ารวมร้าน" — หน้ารวมของหน่วย trips ไม่มีจอแยก ⇒ ค่าแนะนำ = หน้ารอบและที่ว่าง (+ ตัวนับบนแท็บ ภายหลัง)
- **D6 ปุ่มรับเงินของค้างชำระหลังเดินทาง**: ภาพลิงก์ไปหน้าการจอง (ไม่รับเงินในหน้าปิดทริป) — ตรงกับ M6(2) ที่แก้ปุ่มบนจอการจอง
- **D7 ยอดในการ์ด "สรุปที่ปิด"**: รายได้ที่นับ = Σ amount ของแถว `REVENUE_RECOGNISED` ของรอบ (รวม VAT · ไม่รวมเก็บแทน) — ถ้าไม่อยากโชว์ตัวเลขเงินก่อนมีบัญชีจริง ตัดเหลือจำนวนการจอง
- **D8 ปิดเป็น "ไม่มา" สำหรับขายหลังปิด**: `closeLateBooking(outcome: NO_SHOW)` ทำให้ต้องมี `noShowFixUntil` ต่อการจอง (M4(3)) — จอแสดง "แก้ได้ถึง" จากค่านี้ · ผู้สร้าง a2 ต้องคืนค่านี้ต่อการจอง
- **D9 ข้อความเตือนเบราว์เซอร์ในแอปแชท (G8)**: ใช้ตรวจ IndexedDB ล้มเหลวตอนเปิด ไม่ตรวจ user-agent · ยืนยันว่ารับได้

## 7. สิ่งที่ตรวจเมื่อเปิดภาพดูเอง
- 390: ไม่มีล้น (ตัวตรวจ `getBoundingClientRect().right > innerWidth` = 0 ทุกไฟล์) · ปุ่มหลัก (`.g-btn.pri` `.btn.pri`) สูง ≥ 48px ทุกปุ่ม (ไกด์ 64px · ปุ่มรอง 48–56px)
- ไกด์: ตัวหนังสือเนื้อหา 15–17px · ชื่อในแถว 18px · ตัวนับ 44px · ดำบนขาว ป้ายแดงใช้ `--dg` บนขาว · ไม่มีตัวเลขเงินบนจอไกด์ทุกฉาก
- ร้าน 390: ตารางกลายเป็นการ์ดรายแถว · ปุ่มเต็มแถว · กล่องส่งลิงก์ไม่ล้น (URL ตัดบรรทัด)
