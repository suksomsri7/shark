# 12c · จัดรถรับส่ง + ใบคนขับต่อคัน — ภาพร่างจอ T1.4b รอบ b

> 9 ธ.ค. 2569 · ผู้วาดภาพร่าง · ทรี `shark-trips-l2` กิ่ง `wip/trips-briefs-ahead` · ยึด `ledger/trips-briefs/T1.4b.md` + **มติผู้คุมรอบ 1** (ชนะตัวใบ) + `reviews/T1.4b-brief-review.md` (MJ-1 · MJ-2 · MJ-4 · MJ-5 · MJ-8 · B-m4 · B-m7 · B-m8)
> ไฟล์: `12c-runs-editor.html` (ฉาก A–E) · `12c-runs-editor-states.html` (F–O) · `12c-driver-sheet.html` (P–Q) · PNG `…-1440.png` `…-390.png` ทุกไฟล์ · HTML เปิดได้เอง (CSS ฝัง · โทเคนสีชุดเดียวกับภาพ 07 = `src/app/globals.css`) · โฮสต์ตัวอย่าง `app.example`
> ตัวประกอบภาพ: `scratchpad/t1.4b-mock/` (`*.body.html` + `base.css` `extra.css` + `build.mjs` = ประกอบ HTML + ถ่าย PNG ด้วย chromium ในเครื่อง)
> ⚠ เป็นภาพร่าง ไม่ใช่โค้ด · ที่ใดภาพขัดกับบริการ ให้ยึดบริการและแจ้งผู้คุม

## 1. ตัวเลขตัวอย่าง (ตรงกันทุกฉาก)
- ร้าน อันดามันไดฟ์ · รอบ **ส. 19 ธ.ค. 2569 เวลาออก 08:00** เกาะราชาใหญ่ เดย์ทริป · ดู ณ **ศ. 18 ธ.ค. 16:20** (ข้อความเตือนออก 17:00 วันนี้ — `reminderWindow` `notify-core.ts:57`) · ฉาก J ดู ณ 19:40
- โซน 3 แบบ (ตัวอย่าง ข ของใบ): ในเขต 75/50 ⇒ 06:45–07:35 · นอกเขต 105 ⇒ 06:15 · มาเอง MEET 0 ⇒ 08:00
- **รถตู้ 1** พี่ชัย 10 ที่: ป่าตอง เมอร์ลิน 06:45 สมชาย 4 → กะรน ซี แซนด์ 07:10 Jonas 2 → กะตะ บีช รีสอร์ต 07:25 ภัทรา 2+1 = **9/10** · ปลายทาง ท่าเรืออ่าวฉลอง 07:50
- **รถตู้ 2** พี่หนุ่ม 10 ที่: กมลา บีช โฮเทล 06:15 Anna 2 → ฉลอง วิลล่า 07:35 Sarah 2+1 = **5/10** · ปลายทางเดียวกัน
- รวมในรถ 14 คน · **มาเอง** Chen Yu 2 + วิทยา 1 = 3 (ท่าเรืออ่าวฉลอง 08:00) · **ยังไม่จัด** Mika Tanaka 2 (จอง 16:12 หลังแผนครั้งที่ 3 บันทึก 16:05) ⇒ รวม 19 คน 8 การจอง
- ร้านมีรถ 3 คัน (รถตู้ 1–2 ผูกกับรอบแล้ว · รถตู้ 3 12 ที่ยังไม่ผูก)
- ฉาก B แก้ Jonas 07:10 → 07:05 · ฉาก E ย้าย Mika เข้ารถตู้ 2 (06:45 ค่าเสนอ) ⇒ 7/10 · บันทึกเป็นครั้งที่ 4 · ฉาก F (ทางเลือก) ย้าย Anna เข้ารถตู้ 1 ⇒ 11/10 = ตัวอย่าง ข `SEAT_OVER {people 11, seats 10}` · ใบคนขับ (P) = รถตู้ 1 หลังครั้งที่ 4

## 2. ฉากที่วาด
| ฉาก | ไฟล์ | เนื้อหา | บริการ |
|---|---|---|---|
| A | editor | ใบรายชื่อมุม "ตามรถรับส่ง" (อ่าน): ปุ่ม **จัดรถ** เปิดแล้ว · KPI รับส่ง "รถ 2 คัน · มาเอง 3 · ยังไม่จัด 2" · บรรทัดเวลาเตือน "ระบบจะส่งเวลารับ… วันนี้ 17:00" · แถบ "มีการจองใหม่ 1 รายการ (2 คน) ยังไม่ได้จัดรถ" · หัวกลุ่มรถ: ชื่อรถ · คนขับ · คน · เส้นทาง → **ปลายทาง+เวลาถึง** · แถบที่นั่ง · ปุ่ม 🖨︎ ใบคนขับ · กลุ่ม **มาเอง** (ใหม่ — kind SELF) · กลุ่ม **ยังไม่จัดรถ** (แยกจากมาเองแล้ว) | `loadManifest` + `run.driverName` `run.end` + SELF + `reminder` |
| B | editor | ตัวแก้ในหน้าเดิม (`?edit=runs`): ซ้าย = รถทีละคัน (# · เวลารับ · จุดรับ · หมายเหตุจุดรับ · ผู้จอง·คน · ↑ ↓ ย้ายไป…) · ปลายทางใต้คัน · ขวา = ยังไม่จัด (ปุ่ม "ใส่รถ / มาเอง…") → มาเอง (เวลา+จุดนัดต่อการจอง) → เพิ่มรถ · ปุ่ม "เติมเวลาและจุดรับตามโซน" · ช่องที่แก้แล้วกรอบส้ม + "เดิม 07:10" · คำแนะนำหมายเหตุ "ห้ามใส่เบอร์โทร เลขห้อง เลขเอกสาร" (MJ-8 ข้อ 2) · แถบบันทึกติดล่าง "แก้ n จุด ยังไม่บันทึก" · **390: ยังไม่จัดขึ้นบนสุด** แล้วรถ → มาเอง → เพิ่มรถ · ปุ่มทุกตัวสูง 44 | `loadVehiclePlanVM` |
| C | editor | กล่อง/แผ่นล่าง "ย้าย … ไปที่…": รถแต่ละคัน (ที่นั่ง ก่อน → หลัง · เกิน = แดง แต่เลือกได้) · มาเอง · ยังไม่จัด (ที่อยู่ตอนนี้) · กล่องฟ้า "ระบบจะเติมให้" เวลา/จุด/ตำแหน่งแทรก | `proposeStops` (pure · ฝั่งจอ) |
| D | editor | "เพิ่มรถเข้าแผน" (รถของร้าน · ที่อยู่ในแผนแล้วกดไม่ได้ · ยังไม่ผูก ⇒ ผูกให้ตอนบันทึก · ชื่อคนขับ ≤ 60 · ปลายทาง · เวลาถึง) · "ตั้งค่ารถ" (รถล็อก — เปลี่ยนคัน = เอาออก+เพิ่มใหม่ · MJ-1 · เอารถออก ⇒ ผู้โดยสารกลับ "ยังไม่จัด" · ไม่ปลดรถจากรอบ B8) | `vans` ของ VM |
| E | editor | หลังย้าย Mika + เติมตามโซน: แถวใหม่กรอบฟ้า "ใหม่" + ช่อง "ค่าเสนอ" (B-m8) · ที่นั่งสด 7/10 · ยังไม่จัด = "จัดครบแล้ว" · หลังบันทึก: แจ้ง "บันทึกแผนรถแล้ว (ครั้งที่ 4)" | `saveVehiclePlan` |
| F | states | เกินที่นั่ง: หัวคันแดง + "เกิน 1 คน — บันทึกได้…" · หลังบันทึกแจ้งเกิน · ใบรายชื่อหัวกลุ่มแดง (`overSeats` มีแล้ว) | `warnings.SEAT_OVER` |
| G | states | รถติดรอบอื่น: แถบแดง "รถตู้ 3 ติดรอบ ส. 19 ธ.ค. · เกาะพีพี สปีดโบ๊ท · 07:30" (รูปข้อความเดียวกับ `departures.resourceDialog.clash`) · คันนั้นป้าย "ติดรอบอื่น" · ไม่มีอะไรถูกบันทึก | `RESOURCE_CLASH` + รายละเอียด (ดู §5 ข้อ 6) |
| H | states | แผนถูกคนอื่นแก้: กล่อง "มีคนอื่นแก้แผนรถนี้ก่อนคุณ" + รายการที่ผู้ใช้แก้ (จากร่างฝั่งจอ) · ปุ่มโหลดแผนล่าสุด / ปิด (ดูร่างต่อ) | `STALE` |
| I | states | จุดค้าง: ตอนเปิดตัวแก้ (แถบ "รถตู้ 1 มี 1 จุดรับของการจองที่ถูกยกเลิกหรือย้ายรอบ" + "ล้างตอนนี้" — B-m4) · หลังบันทึก "นำออกจากแผน 1 การจอง… รถตู้ 1 เหลือ 7 คน" (ตัวอย่าง ค) | `stale` · `warnings.DROPPED_STALE` |
| J | states | หลังข้อความเตือนออก: แถบส้ม "ส่งเวลารับให้ลูกค้าแล้ว เมื่อ ศ. 18 ธ.ค. 17:00 — ถ้าแก้…ต้องแจ้งเอง" ตั้งแต่เปิดตัวแก้ · หลังบันทึก กล่อง "ต้องแจ้งลูกค้า 2 รายเอง" ตาราง ผู้จอง / ลูกค้าได้รับ / เวลาใหม่ · คัดลอกรายการ · ไปใบรายชื่อ (ช่องทางติดต่อ) · ระบบไม่ส่งข้อความใหม่ | `reminder.started` · `warnings.AFTER_REMINDER` |
| K | states | รอบยกเลิก: ป้าย "ยกเลิกแล้ว" · ปุ่มจัดรถปิด · "แผนรถดูได้อย่างเดียว" · ยกเลิกระหว่างแก้ ⇒ "บันทึกไม่ได้ — รอบนี้เพิ่งถูกยกเลิก" | `departure.status` · `BAD_STATE` |
| L | states | ร้านไม่มีรถ (ยังตั้งมาเองได้ + ลิงก์ไปเพิ่มรถ) · รถในแผนไม่ได้ผูกกับรอบแล้ว (B8) · รถถูกปิดใช้ (ต้องเอาออกก่อนบันทึก) | `vans` ว่าง · `runs[].assigned/active` |
| M | states | ไม่มีสิทธิ์แก้: ปุ่มจัดรถปิด + "ต้องมีสิทธิ์ 'แก้รอบเดินทาง'" · ยังเห็นแผนและพิมพ์ใบคนขับได้ | `flags.canEditRuns=false` |
| N | states | ยังไม่เคยจัด: ใบรายชื่อ "ยังไม่ได้จัดรถสำหรับรอบนี้" + เริ่มจัดรถ (ไม่ขึ้นแถบ "การจองใหม่") · ตัวแก้ version 0: ยังไม่มีรถ + ยังไม่จัด 8 การจอง | version 0 |
| O | states | ช่องผิด (เวลาหลังออก 08:00 · เวลาของคืนก่อน (B-m7) · จุดรับว่าง) ⇒ ปุ่มบันทึกปิด "แก้ 3 ช่อง…" · กำลังบันทึก · "ออกโดยไม่บันทึก?" | ตรวจฝั่งจอ + `INVALID_INPUT` |
| P | driver | หน้าพิมพ์ใบคนขับรถตู้ 1 (A4): ร้าน · รถ · คนขับ · วันที่ · จุดแรก/ส่งท่าเรือ · สรุป (คน ผู้ใหญ่/เด็ก · จุด · ปลายทาง · ถึงไม่เกิน) · ตาราง # เวลา จุดรับ+หมายเหตุ ผู้จอง คนตามประเภท ☐ รับแล้ว · แถว 🏁︎ ปลายทาง · ท้าย: พิมพ์เมื่อ/โดย/ครั้งที่ของแผน + "มีชื่อและที่พักของลูกค้า — อย่าวางทิ้งไว้" · 390 = การ์ดตัวใหญ่ · **ไม่มี** เบอร์ เลขจอง เลขเอกสาร เงิน ลงนาม/สุขภาพ | `recordManifestPrint({…, runId})` |
| Q | driver | ใบคนขับข้อมูลไม่ครบ: ไม่มีชื่อคนขับ ⇒ เส้นให้เขียนมือ · ไม่มีปลายทาง ⇒ ไม่มีแถว 🏁︎ / สรุป | — |

## 3. `data-testid` ที่เสนอ
| testid | ที่ | หมายเหตุ |
|---|---|---|
| `trips-mf-runs-edit` | ปุ่ม "จัดรถ" (มีแล้ว — เปลี่ยนจาก `MfNotYet` เป็นปุ่ม/ลิงก์จริง) | `aria-disabled` + เหตุผลเมื่อไม่มีสิทธิ์/รอบยกเลิก |
| `trips-mf-reminder` | บรรทัดเวลาเตือนในใบรายชื่อ | `data-started` true/false |
| `trips-mf-unassigned-note` | แถบ "มีการจองใหม่ n รายการยังไม่ได้จัดรถ" | เฉพาะเมื่อมีแผนแล้ว ∧ unassigned > 0 |
| `trips-mf-group-self` · `trips-mf-group-unassigned` | หัวกลุ่ม (ใช้รูปเดิม `trips-mf-group-<key>`) | key `self` ใหม่ · `unassigned` เดิมแยกจากมาเองแล้ว |
| `trips-mf-run-print-<runId>` | ปุ่มใบคนขับในหัวกลุ่มรถ (ตามใบ §4) | ไม่มีจุดรับ ⇒ ปิด |
| `trips-mf-runs-locked` · `trips-mf-runs-noperm` · `trips-mf-runs-empty` | แถบอ่านอย่างเดียว / ไม่มีสิทธิ์ / ยังไม่เคยจัด | |
| `trips-runs-editor` | รากตัวแก้ | `data-version` = version ที่โหลด |
| `trips-runs-reminder` | บรรทัดเวลาเตือนในตัวแก้ | `data-started` |
| `trips-runs-propose` · `trips-runs-proposed-note` | ปุ่มเติมตามโซน · แถบผลเติม | |
| `trips-runs-run-<runId>` | การ์ดรถ (รถใหม่ยังไม่บันทึก: `new-<resourceId>`) | `data-over` · `data-resource-id` |
| `trips-runs-seats-<runId>` | ตัวนับที่นั่ง | `data-people` `data-seats` |
| `trips-runs-run-settings-<runId>` · `trips-runs-run-remove-<runId>` | ปุ่มตั้งค่ารถ / เอารถออก | |
| `trips-runs-stop-<bookingId>` | แถวจุดรับ (ในรถ/มาเอง) | `data-proposed` `data-changed` |
| `trips-runs-stop-time-<bookingId>` · `-place-` · `-note-` · `-up-` · `-down-` | ช่อง/ปุ่มในแถว | |
| `trips-runs-move-<bookingId>` · `trips-runs-place-<bookingId>` | ย้ายไป… / ใส่รถ / มาเอง… | ปุ่มเดียวกัน ข้อความต่างตามที่อยู่ |
| `trips-runs-move-dialog` · `trips-runs-dest-<runId|self|none>` · `trips-runs-move-confirm` | กล่องย้าย | ตัวเลือกมี `data-after-people` |
| `trips-runs-unassigned` · `trips-runs-un-<bookingId>` · `trips-runs-self` | กลุ่มขวา | |
| `trips-runs-add` · `trips-runs-add-btn` · `trips-runs-add-dialog` · `trips-runs-settings-dialog` | เพิ่มรถ / ตั้งค่ารถ | |
| `trips-runs-no-vans` · `trips-runs-add-vehicle-link` | ร้านไม่มีรถ | ดู §6 ข้อ 4 |
| `trips-runs-stale-note` · `trips-runs-stale-clear` | จุดค้างตอนโหลด | |
| `trips-runs-savebar` · `trips-runs-save` · `trips-runs-cancel` | แถบบันทึก | `aria-busy` ระหว่างบันทึก |
| `trips-runs-saved` | แจ้งผลบันทึก | `data-version` · `data-dropped` · `data-over` |
| `trips-runs-error` | แถบข้อผิดพลาด | `data-code` = RESOURCE_CLASH/BAD_STATE/INVALID_INPUT/FORBIDDEN |
| `trips-runs-stale` · `trips-runs-reload` · `trips-runs-stale-close` | กล่อง STALE | |
| `trips-runs-after-reminder` · `trips-runs-after-copy` | กล่องหลังข้อความเตือน | แถวละการจอง |
| `trips-run-sheet` · `trips-run-sheet-print` | หน้าพิมพ์ใบคนขับ | `data-run-id` |

## 4. คีย์ i18n (เสนอใต้ `manifest.runs.*` ใน `src/messages/{th,en}/trips.json`)
| คีย์ | ไทย | English |
|---|---|---|
| `manifest.group.self` | มาเอง · {n} คน | Own way · {n} people |
| `manifest.group.selfMeet` | นัดที่{place} {time} | Meet at {place} {time} |
| `manifest.group.unassigned` (แก้ความหมาย) | ยังไม่จัดรถ · {n} คน | Not assigned · {n} people |
| `manifest.group.unassignedHint` | ยังไม่มีเวลารับ — ลูกค้าจะได้ข้อความ "ร้านจะแจ้งเวลารับ" | No pickup time yet — the customer gets "the shop will tell you the pickup time" |
| `manifest.group.driver` | คนขับ: {name} | Driver: {name} |
| `manifest.group.end` | {place} {time} | {place} {time} |
| `manifest.group.printRun` | ใบคนขับ | Driver sheet |
| `manifest.kpi.self` | มาเอง {n} | Own way {n} |
| `manifest.kpi.unassigned` (แก้) | ยังไม่จัด {n} | Not assigned {n} |
| `manifest.note.newAfterPlan` | มีการจองใหม่ {n} รายการ ({people} คน) ยังไม่ได้จัดรถ | {n} new bookings ({people} people) have no vehicle yet |
| `manifest.runs.reminderAt` | ระบบจะส่งเวลารับและจุดรับให้ลูกค้า {when} — จัดรถให้เสร็จก่อนเวลานี้ | Pickup times go to customers {when} — finish the vehicle plan before then |
| `manifest.runs.reminderSent` | ส่งเวลารับให้ลูกค้าแล้ว เมื่อ {when} — ถ้าแก้เวลาหรือจุดรับตอนนี้ ลูกค้าจะไม่ได้ข้อความใหม่ ต้องแจ้งลูกค้าเอง | Pickup times were sent {when} — if you change them now, customers will not be told; contact them yourself |
| `manifest.runs.locked.cancelled` | รอบนี้ถูกยกเลิกแล้ว — แผนรถดูได้อย่างเดียว | This departure is cancelled — the vehicle plan is read-only |
| `manifest.runs.locked.noPerm` | ดูได้อย่างเดียว — การจัดรถต้องมีสิทธิ์ "แก้รอบเดินทาง" | Read-only — planning vehicles needs the "edit departures" permission |
| `manifest.runs.empty` / `emptyHint` / `start` | ยังไม่ได้จัดรถสำหรับรอบนี้ / {people} คน {bookings} การจอง ยังไม่มีเวลารับ / เริ่มจัดรถ | No vehicles planned yet / {people} people in {bookings} bookings have no pickup time / Plan vehicles |
| `manifest.runs.title` | จัดรถ · {date} {product} | Vehicles · {date} {product} |
| `manifest.runs.back` | กลับใบรายชื่อ | Back to manifest |
| `manifest.runs.lastSaved` | แก้ล่าสุด {time} โดย {name} | Last saved {time} by {name} |
| `manifest.runs.propose` | เติมเวลาและจุดรับตามโซน | Fill times and places from zones |
| `manifest.runs.proposedNote` | เติมให้ {n} จุด — ยังไม่บันทึก · ช่องที่มีกรอบ "ค่าเสนอ" มาจากโซนรับส่ง ตรวจก่อนบันทึก | Filled {n} stops — not saved · boxes marked "suggested" come from pickup zones; check before saving |
| `manifest.runs.col.{no,time,place,note,booking,order}` | # / เวลารับ / จุดรับ / หมายเหตุจุดรับ / ผู้จอง · คน / ลำดับ / ย้าย | # / Pickup / Place / Place note / Booking · people / Order / move |
| `manifest.runs.notePlaceholder` · `noteHelp` | เช่น ล็อบบี้ / ใส่ได้แค่ที่นัด เช่น "ล็อบบี้" — ห้ามใส่เบอร์โทร เลขห้อง หรือเลขเอกสาร (คนขับเห็นช่องนี้) | e.g. lobby / Meeting spot only — no phone, room or ID numbers (the driver sees this) |
| `manifest.runs.up` · `down` | เลื่อนขึ้น · เลื่อนลง (aria) | Move up · Move down |
| `manifest.runs.move` · `place` | ย้ายไป… · ใส่รถ / มาเอง… | Move to… · Vehicle / own way… |
| `manifest.runs.moveTitle` | ย้าย {name} · {n} คน ไปที่… | Move {name} · {n} people to… |
| `manifest.runs.dest.self` · `dest.none` · `dest.current` | มาเอง · ยังไม่จัด · ที่อยู่ตอนนี้ | Own way · Not assigned · Current |
| `manifest.runs.seatsAfter` · `seatsOver` | {from} → {to}/{seats} · เกินที่นั่ง | {from} → {to}/{seats} · Over capacity |
| `manifest.runs.willFill` | ระบบจะเติมให้ (แก้ได้): เวลารับ {time} · จุดรับ "{place}" · แทรกเป็นจุดที่ {pos} | Will fill in (editable): pickup {time} · place "{place}" · inserted as stop {pos} |
| `manifest.runs.willFillNoTime` | ไม่มีโซนของการจองนี้ — ใส่เวลารับเอง | No zone for this booking — enter the pickup time |
| `manifest.runs.seats` | {used}/{seats} ที่นั่ง | {used}/{seats} seats |
| `manifest.runs.overLine` | เกินที่นั่ง {n} คน — บันทึกได้ แต่ต้องหาที่นั่งเพิ่ม หรือย้ายบางการจองไปคันอื่น | {n} over capacity — you can save, but add seats or move a booking |
| `manifest.runs.end` | ปลายทาง {place} · ถึง {time} | Drop-off {place} · by {time} |
| `manifest.runs.chip.{changed,new,proposed,moved}` | แก้แล้ว · ใหม่ · ค่าเสนอ · ย้ายมา | Edited · New · Suggested · Moved |
| `manifest.runs.was` | เดิม {value} | Was {value} |
| `manifest.runs.unassignedTitle` · `unassignedAfter` · `allPlaced` | ยังไม่จัดรถ · {b} การจอง {n} คน / จองเข้ามาหลังจัดรถครั้งล่าสุด / จัดครบทุกการจองแล้ว | Not assigned · {b} bookings {n} people / Booked after the last save / Everyone is placed |
| `manifest.runs.selfTitle` · `selfHint` | มาเอง · {b} การจอง {n} คน / ไม่อยู่ในรถ · ไม่อยู่ในใบคนขับ | Own way · {b} bookings {n} people / Not in a vehicle or on a driver sheet |
| `manifest.runs.add` · `addHint` · `addTitle` · `addBtn` | + เพิ่มรถ / เลือกจากรถของร้าน {n} คัน / เพิ่มรถเข้าแผน / เพิ่ม{name} | + Add vehicle / Choose from {n} shop vehicles / Add a vehicle / Add {name} |
| `manifest.runs.inPlan` · `notLinked` | อยู่ในแผนแล้ว · ยังไม่ได้ผูกกับรอบนี้ — ระบบผูกให้ตอนบันทึก | Already in plan · Not on this departure yet — linked when you save |
| `manifest.runs.settingsTitle` · `vehicleLocked` | ตั้งค่า{name} / จะเปลี่ยนเป็นคันอื่น ให้กด "เอารถออก" แล้วเพิ่มคันใหม่ | {name} settings / To use another vehicle, remove this one and add the new one |
| `manifest.runs.field.{driver,driverHelp,endPlace,endTime}` | ชื่อคนขับ / ไม่เกิน 60 ตัวอักษร · ไม่ต้องใส่เบอร์ / ปลายทาง / เวลาถึง | Driver name / Up to 60 characters · no phone number / Drop-off / Arrive by |
| `manifest.runs.remove` · `removeHint` | เอารถออก / ผู้โดยสาร {n} คนในคันนี้จะกลับไป "ยังไม่จัด" · รถยังผูกกับรอบอยู่ (ปลดได้ที่หน้ารอบ) | Remove vehicle / Its {n} passengers go back to "not assigned" · the vehicle stays on the departure |
| `manifest.runs.dirty` · `dirtyUnassigned` | แก้ {n} จุด ยังไม่บันทึก / ยังไม่จัด {n} การจอง — บันทึกได้ แต่ยังไม่มีเวลารับ | {n} unsaved changes / {n} bookings not assigned — you can save, they just have no pickup time |
| `manifest.runs.save` · `saving` · `cancel` | บันทึกแผนรถ / กำลังบันทึก… / ยกเลิกที่แก้ | Save plan / Saving… / Discard changes |
| `manifest.runs.saved` · `savedReminder` · `savedOver` · `savedDropped` | บันทึกแผนรถแล้ว (ครั้งที่ {v}) / ลูกค้าจะได้เวลารับใหม่ในข้อความ {when} / {name} เกินที่นั่ง {used}/{seats} — ตรวจอีกครั้งก่อนออกรถ / นำออกจากแผน {n} การจอง เพราะถูกยกเลิกหรือย้ายรอบระหว่างที่คุณแก้ | Plan saved (version {v}) / Customers get the new time in the {when} message / {name} is over capacity {used}/{seats} / Removed {n} bookings cancelled or moved while you edited |
| `manifest.runs.staleStops` · `staleClear` | {name} มี {n} จุดรับของการจองที่ถูกยกเลิกหรือย้ายรอบไปแล้ว — จะถูกล้างเมื่อบันทึก / ล้างตอนนี้ | {name} has {n} stops for cancelled or moved bookings — they are cleared on save / Clear now |
| `manifest.runs.err.clash` | บันทึกไม่ได้ — {name} ติดรอบ {date} · {title} · {time} — เลือกคันอื่น หรือเอาออกจากรอบนั้นก่อน | Not saved — {name} is booked on {date} · {title} · {time} |
| `manifest.runs.err.stale` · `staleBody` · `reload` · `staleYours` | มีคนอื่นแก้แผนรถนี้ก่อนคุณ / ที่คุณแก้ยังไม่ได้บันทึก — โหลดแผนล่าสุดแล้วแก้ซ้ำ / โหลดแผนล่าสุด / ที่คุณแก้ ({n} จุด) | Someone else saved this plan first / Your changes are not saved — reload and redo them / Reload latest plan / Your changes ({n}) |
| `manifest.runs.err.badState` | บันทึกไม่ได้ — รอบนี้เพิ่งถูกยกเลิก | Not saved — this departure was just cancelled |
| `manifest.runs.err.inactive` · `notLinkedWarn` | {name} ถูกปิดใช้งาน — ย้ายผู้โดยสารแล้วเอารถออกก่อนบันทึก / {name} ไม่ได้ผูกกับรอบนี้แล้ว — บันทึกแล้วระบบจะผูกให้ใหม่ หรือเอารถออก | {name} is inactive — move its passengers and remove it / {name} is no longer on this departure — saving links it again |
| `manifest.runs.err.{timeAfterDepart,timePrevDay,placeRequired,fixFirst}` | ต้องก่อนเวลาออก {time} / ใส่เวลาเช้าวันเดินทาง (ไม่รับเวลาของคืนก่อน) / ใส่จุดรับ / แก้ {n} ช่องที่ขึ้นสีแดงก่อนบันทึก | Must be before departure {time} / Use a time on the travel morning / Enter a pickup place / Fix {n} fields in red first |
| `manifest.runs.after.title` · `body` · `got` · `new` · `noTimeYet` · `copy` · `toManifest` | บันทึกแล้ว — ต้องแจ้งลูกค้า {n} รายเอง / ลูกค้าได้เวลารับเดิมไปแล้วตอน {time} · ระบบไม่ส่งข้อความใหม่ให้ / ลูกค้าได้รับ / เวลาใหม่ / "ร้านจะแจ้งเวลารับ" / คัดลอกรายการ / ไปใบรายชื่อ | Saved — tell {n} customers yourself / … / Customer got / New time / "Shop will confirm" / Copy list / Open manifest |
| `manifest.runs.leave.*` | ออกโดยไม่บันทึก? / ที่แก้ {n} จุดจะหายไป / อยู่ต่อ / ออกโดยไม่บันทึก | Leave without saving? / … |
| `manifest.runs.noVans` · `noVansHint` · `addVehicleLink` | ร้านยังไม่มีรถในระบบ / เพิ่มรถตู้ของร้านก่อน — ระหว่างนี้ตั้ง "มาเอง" ได้ / ไปเพิ่มรถของร้าน | No vehicles yet / Add shop vehicles first — you can still set "own way" / Add vehicles |
| `manifest.sheet.title` · `firstPickup` · `dropAt` · `pax` · `stops` · `end` · `arriveBy` · `picked` · `total` · `printed` · `privacy` · `driverBlank` | ใบคนขับ / ออกรับจุดแรก / ส่งที่ท่าเรือ (= ปลายทาง) / ผู้โดยสาร / จุดรับ / ปลายทาง / ถึงไม่เกิน / รับแล้ว / รวม {n} คน / พิมพ์ {when} · {name} · แผนรถครั้งที่ {v} / มีชื่อและที่พักของลูกค้า — อย่าวางทิ้งไว้ ทิ้งหลังจบทริป / ____ | Driver sheet / First pickup / Drop-off / Passengers / Stops / Drop-off / Arrive by / Picked up / Total {n} / Printed … plan v{v} / Contains customer names and hotels — don't leave it lying around |

## 5. ข้อมูลที่จอต้องการจากบริการ (เทียบ `loadVehiclePlanVM` / `proposeStops` / `saveVehiclePlan` ของใบ §2.1)
| # | จอต้องการ | ใบมีไหม | ขาด / ข้อเสนอ |
|---|---|---|---|
| 1 | เวลาเตือนลูกค้า + ส่งแล้วหรือยัง | ไม่มีในรายการ VM — มติ B5/MJ-5 สั่งเพิ่ม | `reminder: { windowFrom: ISO, started: boolean }` ทั้งใน `loadVehiclePlanVM` **และ** `loadManifest` (ฉาก A ใช้) |
| 2 | ข้อมูลแสดงของการจองที่อยู่ในรถ/มาเอง (ชื่อผู้จอง · คนตามประเภท · ที่นั่ง) | `runs[].stops` = RunStop (bookingId/place/note/time) เท่านั้น · `unassigned` มี bookerName/seats | เพิ่ม `bookings: Record<bookingId, {code, bookerName, seats, pax:{label,qty}[], zoneId, zoneLabel, hint}>` ครอบทุกการจองใน M · ตัวนับที่นั่งสดคิดจาก `seats` นี้ฝั่งจอ |
| 3 | "การจองใหม่หลังจัดรถ" (แถบ + "จองเมื่อ 16:12") | ไม่มีเวลาแผน/เวลาการจอง | `plan: { version, savedAt, savedByName? }` + `unassigned[].createdAt` (หรือ `afterPlan:boolean`) · ไม่มีแผน (v0) ⇒ ไม่ขึ้นแถบ |
| 4 | ป้ายโซน "ในเขต/นอกเขต" ใต้ชื่อในยังไม่จัด | มี `zoneId` | `zoneLabel` (ชื่อโซน) ในข้อ 2 · ไม่มีโซน ⇒ ไม่แสดง |
| 5 | รถในแผนที่ไม่ได้ผูกกับรอบแล้ว / ถูกปิดใช้ (ฉาก L) | `vans[].assigned` มี · `runs[]` ไม่มี | `runs[].assigned: boolean` + `runs[].active: boolean` (หรือให้จอ join กับ `vans` — แต่ `vans` กรองเฉพาะ active ⇒ รถที่ถูกปิดจะหาไม่เจอ) |
| 6 | รายละเอียดรอบที่ชน (ฉาก G) | `RESOURCE_CLASH` ไม่มีรายละเอียด | คืน `{resourceId, clash:{localDate, productTitle, timeText}}` เหมือน `assignResource` (ที่ `DepartureDialogs.tsx:323` ใช้) |
| 7 | รายการลูกค้าที่ต้องแจ้งเอง (ฉาก J) | `AFTER_REMINDER {changed:n}` | จอทำรายชื่อเองจากการเทียบร่างกับแผนที่โหลด (ไม่ต้องให้บริการคืนชื่อ — audit ไม่มีชื่อตามใบ) · **ข้อจำกัด:** "ลูกค้าได้รับ" = แผนตอนเปิดจอ ไม่ใช่ค่าที่ส่งจริงตอน 17:00 (ถ้ามีคนแก้ระหว่าง 17:00 กับตอนเปิดจอ จะคลาด) ⇒ §6 ข้อ 6 |
| 8 | ค่าเสนอต่อการจอง (เวลาว่างได้) | `proposeStops` pure | คืน `{bookingId, time: string|null, place, source:"ZONE"|"FIRST_ZONE"|"SELF"|"NONE"}` · `time:null` เมื่อ `dayBefore`/ไม่มีโซน (B-m7 · B-m8) · จอเติมเฉพาะช่องว่าง/ยังไม่แตะ |
| 9 | ตรวจเวลาฝั่งจอ | `departure.departTime` มี | ใช้ `departTime` ตรวจ "ก่อนเวลาออก" · บริการคืน `INVALID_INPUT reason` + `path` (เช่น `runs[0].stops[1].time`) ให้จอชี้ช่อง |
| 10 | ปุ่มจัดรถ/อ่านอย่างเดียว | `flags.canEditRuns` + `departure.status` | พอ |
| 11 | จุดค้างต่อคัน (ฉาก I "รถตู้ 1 มี 1 จุด") | `stale: {runId|null, bookingId}[]` | พอ (นับต่อคัน) · ชื่อของการจองที่ยกเลิกไม่ต้องมี |
| 12 | ผลบันทึก | `{version, replayed, warnings:{SEAT_OVER, DROPPED_STALE}}` + AFTER_REMINDER | พอ · replay คืน warnings ว่าง (B-m5) ⇒ จอไม่โชว์ซ้ำ |
| 13 | ใบคนขับ | ใบ §4 | ต้องการ VM ต่อคัน: departure (title, localDate) · run (vehicleName, driverName, endPlace, endTime) · stops + bookerName + pax ตามประเภท · `version` (ท้ายใบ) · ผู้พิมพ์/เวลาจาก `recordManifestPrint` · **ไม่ส่ง** code/phone/เงิน/สุขภาพ ลงจอนี้เลย (ไม่ใช่แค่ซ่อน) |
| 14 | ใบรายชื่อ (ฉาก A) | ใบ §2.1 bullet `manifest.ts` + B-m2 | `run.driverName` · `run.end {place,time}` · กลุ่ม SELF พร้อม `selfMeet {place,time}` (ถ้าทุกคนนัดที่เดียวกัน) · `totals.pickup.selfPeople` · ตัวแยก unassigned ออกจากมาเอง (ข้อความกลุ่มเดิม "ยังไม่จัดรถ / มาเอง" ต้องเปลี่ยน) |

## 6. จุดที่ผู้คุมต้องตัดสิน
1. **"จัดให้อัตโนมัติตามโซน"** (คำสั่งงาน) ขัดกับใบ §0 ข้อ 3 + `proposeStops` "ไม่เลือกคันให้" ⇒ ภาพวาดเป็น **"เติมเวลาและจุดรับตามโซน"** (เติมเฉพาะช่องว่าง + เรียงตามเวลา · ไม่ย้ายใครเข้ารถ) + ตอนใส่การจองเข้ารถด้วยมือระบบเติมค่าเสนอให้ ⇒ ถ้าต้องการให้ระบบเลือกคันตามโซนด้วย = งานเพิ่มนอกใบ
2. **ทรงตัวแก้:** วาดเป็นโหมดแก้ในหน้าใบรายชื่อ (`?edit=runs` · รถเป็นการ์ดเรียงในหน้า) + กล่องย่อยเฉพาะ "ย้ายไป…/เพิ่มรถ/ตั้งค่ารถ" — แทน "Dialog ต่อคัน" ของ B6 เดิม เพราะบนมือถือการย้ายข้ามคันใน Dialog ซ้อน Dialog ทำไม่ได้ด้วยนิ้วเดียว · ยืนยันทรงนี้ หรือกลับไป Dialog ต่อคัน
3. **เวลาข้อความเตือนไม่ตรงกัน:** `trips.json` `pickup.note` เขียน "แจ้งเวลารับจริงให้ลูกค้า **18:00** วันก่อนเดินทาง" แต่โค้ด `notify-core.ts:57` = **17:00** ⇒ ภาพใช้ 17:00 ตามโค้ด · ควรแก้ข้อความ `pickup.note` (และให้จออ่านเวลาจาก `reminder.windowFrom` ไม่ฝังตัวเลข)
4. **ลิงก์ "ไปเพิ่มรถของร้าน" ไม่มีปลายทาง:** มีบริการ `createResource` (`resources.ts:356`) แต่ไม่พบหน้าจัดการเรือ/รถ/ไกด์ของทัวร์ (กล่อง `DepartureDialogs` เลือกได้อย่างเดียว) ⇒ เลือก: (ก) ซ่อนลิงก์ บอกให้ติดต่อเจ้าของร้าน (ข) เพิ่มรถในกล่อง "เพิ่มรถ" ของตัวแก้ (ชื่อ + ที่นั่ง) — ขยายขอบเขต (ค) ชี้ไปหน้าตั้งค่าเมื่อมี
5. **รายละเอียดรอบที่ชน** (§5 ข้อ 6) — ให้ `saveVehiclePlan` คืนเหมือน `assignResource` หรือแค่ "ติดรอบอื่น"
6. **"ลูกค้าได้รับ" ในฉาก J** คิดจากแผนตอนเปิดจอ (ไม่มีบันทึกว่าข้อความ 17:00 ส่งค่าอะไร) — ยอมรับข้อจำกัด หรืออ่านจากบันทึกการส่งของ T1.8 (ถ้ามี) · และยังค้าง OQ เจ้าของ (MJ-5 ข้อ 4): ส่งข้อความแก้เวลารับอัตโนมัติไหม — ภาพใช้ค่า "ไม่ส่ง"
7. **"แก้ล่าสุด 16:05 โดย มะลิ"** ในหัวตัวแก้ — ต้องเพิ่ม `savedAt/savedByName` (§5 ข้อ 3) หรือตัดบรรทัดนี้ (ช่วยให้เข้าใจ STALE แต่ไม่จำเป็น)
8. **ปุ่มจัดรถของผู้ไม่มีสิทธิ์:** วาดเป็น "ปิด + เหตุผล" (ตามรูป `MfNotYet` เดิม) — หรือซ่อนทั้งปุ่ม
9. **ยังไม่จัด vs มาเอง ในใบรายชื่อ:** แยกเป็น 2 กลุ่ม (ภาพ 12 เดิมไม่มีกลุ่มยังไม่จัด) · คีย์ `manifest.group.unassigned` เดิม "ยังไม่จัดรถ / มาเอง" ต้องเปลี่ยนความหมาย ⇒ ORACLE-EDIT ชุด t1.4 ถ้าตรวจข้อความนี้
10. **ใบคนขับ:** วาดตามใบ §4 (ไม่มีเลขจอง) · หัวใบมี "ออกรับจุดแรก" (= เวลาจุดแรก) — ยืนยันว่าอยากได้ · เด็กแสดงเป็นจำนวนตามประเภทเท่านั้น (ไม่มีอายุ/เบาะเด็ก — ใบ §3)
11. **ตัวนับที่นั่งเมื่อรถไม่ได้ตั้งที่นั่ง** (seed `seats:null` — B7): ภาพไม่มีกรณีนี้ในฉากหลัก · เสนอ: แสดง "{n} คน" ไม่มีแถบ ไม่เตือน
12. **มือถือ ใบรายชื่ออ่าน (ฉาก A 390)** ใช้การ์ดของตารางเดิม (ยาว) — ไม่ได้ออกแบบใหม่ในใบนี้

## 7. สิ่งที่ตรวจเมื่อเปิดภาพดูเอง
- ทั้ง 6 PNG: ไม่มีล้นแนวนอน (สคริปต์วัด `scrollWidth` = ความกว้างจอ · ไม่มีองค์ประกอบเกินขอบขวา) · ที่ 390 ปุ่ม/ช่องกรอก/ตัวเลือกทุกตัวสูง ≥ 44 px (วัดอัตโนมัติ + ดูภาพ)
- 390: แถวจุดรับเป็นการ์ด (ชื่อ+คน → เวลา|จุดรับ → หมายเหตุ → [↑][↓][ย้ายไป… กว้าง]) · "ยังไม่จัด" ขึ้นก่อนรถ · กล่องย้าย/เพิ่มรถเป็นแผ่นล่างเต็มกว้าง · แถบบันทึกปุ่มคู่เต็มกว้าง · ใบคนขับเป็นการ์ดตัวใหญ่ ช่อง ☐ ขวา
- ข้อมูลไล่ตรงกัน: 9/10 · 5/10 · 7/10 หลังใส่ Mika · 11/10 เมื่อย้าย Anna · รวม 14 ในรถ + 3 มาเอง + 2 ยังไม่จัด = 19 · ใบคนขับรถตู้ 1 = 9 คน (8 ผู้ใหญ่ 1 เด็ก) Jonas 07:05 ตรงกับการแก้ในฉาก B
- ข้อจำกัดของภาพ: ภาพนิ่ง ไม่มีโฟกัสคีย์บอร์ด/สถานะกด · ไอคอนเป็นอักขระ (🚐︎ 🖨︎ 🏁︎) แทนชุดไอคอนจริงของแอป
