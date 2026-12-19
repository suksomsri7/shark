# wo-notes — TRIPS K1.2 รอบ b1b (ฉากไม่ระบุวัน + B8 เช็กอิน + หนี้ b1a · เบา) · ผู้สร้าง · 19 ธ.ค. 2569

กิ่ง `wip/trips-k1.2b1b` (ฐาน `session/trips` 751ecdaa3 · รวม a3 b1a b2 แล้ว) · ทรี l4 · ไม่แตะ `src/lib/modules/ticket/**` นอก `actions.ts` · ไม่มี migration · ไม่ build/ไม่เปิดเซิร์ฟเวอร์ (ผู้คุม build)

## ไฟล์ต่อฉาก
| ฉาก | ไฟล์ | ตัวอ่าน | ตัวเขียน (ผ่าน action) |
|---|---|---|---|
| B1 #3 สร้างแบบไม่ระบุวัน · การ์ด OD | `CreateEventDialog.tsx` (prop `odEnabled`) · `EventList.tsx` | `loadTicketListVM.openDatedEnabled` | `createEventAs{saleMode:"OPEN_DATED", startAt = วันแรก 00:00 ไทย, endAt = วันถัดจากวันสุดท้าย 00:00 ไทย}` |
| B2 #4 แท็บช่วงใช้ได้ | ใหม่ `PeriodsTab.tsx` · `EventScreen.tsx` · `EventHeader.tsx` (ป้ายแท็บ "ช่วงใช้ได้" · คำอธิบาย · ลิงก์ค่าตั้งรายอีเวนต์) | `loadTicketEventVM` (`sessions[].lastDay` ของ a3-1) | `createSessions{mode:"SLOTS", slots:[{startsAt, endsAt}], capacity}` |
| B3 แผงช่วง | `SessionPanel.tsx` โหมด OD (วันแรก/วันสุดท้ายนับรวม · ปิดขายว่าง = ถึงวันสุดท้าย) | `vm.panel` | `updateSession` (+ ตัวอื่นเดิม) |
| B4 #3 ประเภท OD | `TypesTab.tsx` (คอลัมน์ ใช้ได้·เข้าได้ · ช่อง validDays/maxEntries · ตัวอย่างวัน 3 กรณี · ⚖️) | `vm.types` · `validityOf` (ticket/validity.ts) | `addTicketTypeAs`/`updateTicketTypeAs` + `validDays` `maxEntries` |
| B5 #4–#5 ขาย OD | `SellPanel.tsx` (เลือกช่วง · "ใช้ได้ … · เข้าได้ n ครั้ง" ต่อประเภท · สวิตช์ปิด ⇒ ฟอร์มซ่อน + เหตุ + ลิงก์) | `vm.sessions` · `validityOf` | `sellAtCounterAs` (เดิม) |
| B8 เช็กอิน #1–#6 | `ticket/checkin/page.tsx` (แทน) · ใหม่ `components/ticket/CheckinForm.tsx` · ลบ `ticket/checkin/CheckinForm.tsx` เดิม | `ticketUnitGate` (ด่านหน่วย + สิทธิ์สแกน) · `loadTicketEventVM` (?event= สรุปเช็กอิน) | `checkInAs` (ผลรูปขยาย a3-2) |
| แท็บ 3 หน้า | ใหม่ `TicketTabs.tsx` ใช้ใน รายการ · เช็กอิน · ค่าตั้ง (`settings/page.tsx` แทนแท็บไทยฝัง 3 บรรทัด) | | |
| หนี้ b1a | `SessionPanel.tsx` (followMove) · `SessionsTable.tsx`/`PeriodsTab.tsx` (แถบ moved/outside) | | |
| ร่วม | `fmt.ts` (+`lastDayOf` `thMidnightIso`) · `ui.tsx` (+`LawNote` `Icon.Gear`) · `ErrorNotice.tsx` (+`SESSION_OVERLAP` วันของช่วงที่ทับ) | | |
| ข้อความ | `src/messages/{th,en}/ticket.json` +134 คีย์ (checkin.* · period.* · law.* · sell.od*/valid* · types.valid* · err.{NOT_YET EXPIRED ALREADY VOID UNPAID WRONG_EVENT SESSION_OVERLAP} · FORBIDDEN.OPEN_DATED_NOT_ENABLED · VALIDATION.CUTOFF_OUTSIDE_WINDOW · tabs.settings · tabs.event.periods) | | |
| actions | `checkInAction(unitSlug, input)` = `enter()` → `checkInAs` (เปลี่ยนลายเซ็นจาก useActionState เดิม · ผู้เรียกเดียวคือฟอร์มเดิมที่ถูกแทน) · **ไม่ revalidatePath** (สแกนติดกันต้องได้ผลทันที · จอ `router.refresh()` เองแบบไม่บล็อกหลังผ่าน) | | |
| ชุดตรวจ | ใหม่ `scripts/qc-trips-k1.2b1b.mts` (24 ข้อ) · ORACLE-EDIT `scripts/qc-trips-k1.2b1a.mts` N-8 (ด้านล่าง) | | |

## เช็กอิน (ฝั่งจอ)
- ฟอร์มไม่ปิดช่อง/ปุ่มระหว่างรอ (เครื่องสแกนพิมพ์ใบถัดไปได้ทันที) · ส่ง ⇒ ล้างช่อง + โฟกัสทันที · ทุกผล ⇒ โฟกัสกลับ · ผลของการสแกน **ล่าสุด** ชนะ (seq) · "สแกนล่าสุด" 6 รายการเห็นผลทุกครั้ง (ดับเบิลสแกน = ผ่าน 1 + ซ้ำ 1)
- ALREADY ⇒ "✕ ซ้ำ — ตั๋วนี้เช็กอินไปแล้ว" + เข้าครั้งแรก {วันเวลา} (`firstCheckedInAt`) · หลายครั้ง ⇒ "ซ้ำ — ใช้ครบ n ครั้งแล้ว" · กรอบแดงตามภาพ (ไม่ใช่กล่อง ErrorNotice)
- ผ่าน: ครั้งเดียว "✓ ผ่าน" · หลายครั้ง "เข้าครั้งที่ n/max" + จุด + "ใช้ได้ถึง {วันสุดท้าย} · เหลืออีก k ครั้ง" · ครั้งสุดท้าย "ใช้ครบแล้วหลังครั้งนี้" · NOT_YET "ใช้ได้ตั้งแต่" + ช่วงเต็ม · EXPIRED "ใช้ได้ถึง" + เข้าไปแล้ว n/max · VOID · UNPAID · WRONG_EVENT · NOT_FOUND · ผลอื่น (FORBIDDEN/BUSY/VALIDATION) ⇒ ErrorNotice
- คำตอบหาย (callSafe) ⇒ "ไม่ทราบผล — สแกนใหม่ได้ (ระบบกันนับซ้ำ)" + บรรทัดอธิบายบัตรหลายครั้ง (ดู "ยังไม่แน่ใจ")
- ไม่มีสิทธิ์ `ticket.checkin.scan` ⇒ ไม่มีฟอร์ม (แถบดูอย่างเดียว) · เรียกตรง ⇒ บริการตอบ FORBIDDEN · ไม่มีสิทธิ์ตั๋วเลย ⇒ `enter()` ปฏิเสธ

## หนี้ b1a
1. **ปุ่มค้างหลัง "บันทึกได้บางส่วน"**: อ่านโค้ดแล้ว `pending` ของ transition ค้างจน `router.refresh()` จบเท่านั้น (ไม่ค้างถาวร) — พิสูจน์ด้วยเบราว์เซอร์ใน B-13 (รอ ≤ 5 วิ ปุ่มไม่ disabled + ข้อความ "บันทึก" + กดซ้ำได้) **รอผลบน build**
2. **แผงหายเมื่อแก้เวลาออกนอกช่วง**: หลัง `updateSession` สำเร็จ ถ้าวันใหม่ไม่ทับช่วงที่ดู ⇒ `router.replace` ไปช่วงวันของรอบใหม่ (ความยาวเท่าเดิม) + `session` + `moved=<id>` ⇒ แผงเดิมเปิดอยู่ + แถบ "ย้ายรอบไป {วัน} แล้ว" · รอบที่เลือกอยู่นอกช่วง (ย้ายจากที่อื่น/ลิงก์เก่า) ⇒ แถบ `ticket-panel-outside` + ลิงก์ปิดแผง (ไม่หายเงียบ · ตัวอ่านไม่ให้วันของรอบนอกช่วง)

## ORACLE-EDIT ชุด b1a
- **N-8** ฐานเทียบ `1975603d7` ⇒ `751ecdaa3` (session/trips ที่แตกกิ่ง b1b) + อนุญาต `scripts/qc-trips-k1.2b1b.mts` · เหตุ: แดงก่อน b1b แตะ (ไฟล์ของ a2.3/l1.4/b2 ที่รวมเข้าฐานหลัง b1a = "แดงขอบเขต" LEAN §2) และชุดของรอบนี้เป็น qc-*.mts ใหม่ · รายการไฟล์ต้องห้ามทุกข้อคงเดิม (ไม่ผ่อน)

## จุดเบี่ยงจากภาพ/ใบ
1. ป้าย "ช่วงใช้ได้ถัดไป" ในการ์ด B1 แสดงเฉพาะวันเริ่ม (VM `nextSession` ไม่มี endsAt) · ภาพ "1 ม.ค. – 31 มี.ค. 2570"
2. หัวเช็กอิน "เข้าแล้ววันนี้ 14 ครั้ง" ⇒ "{งาน} · เช็กอินแล้ว x/y ใบ" (D15/Q11 ตัด "วันนี้") · ไม่มี event ⇒ "เช็กอินได้ทุกงานของหน่วยนี้"
3. ผลซ้ำของบัตรหลายครั้ง: ภาพ "เข้าครั้งล่าสุด …" ⇒ "เข้าครั้งแรก …" (QA3-3 ตัด · บริการให้ครั้งแรกเท่านั้น)
4. หน้าอีเวนต์มีปุ่ม "ค่าตั้งตั๋ว" (ไปชั้นรายอีเวนต์ `?scope=PRODUCT&id=`) ข้างปุ่มเช็กอิน — ภาพไม่มี แต่คำสั่งรอบนี้ให้มีลิงก์จากหน้าอีเวนต์ · แสดงเมื่อ `perms.canSettings || canSettingsMoney`
5. แท็บโมดูลแสดง 3 ตัวเสมอทุกหน้า (หน้าปลายทางตัดสินสิทธิ์เอง)
6. B5 OD: ภาพ "รวม ฿2,030.00" ⇒ คง "รวม n ใบ" (มติ b1a ข้อ 2 · จอไม่คิดเงิน) · ประเภทที่ validDays ต่างกันแสดงทีละบรรทัด "{ชื่อ}: ใช้ได้ …"
7. ช่วงวันของหน้าอีเวนต์ OD (แท็บช่วง/ประเภท/ขาย) = 62 วันจากวันนี้ (เพดานตัวอ่าน) · ช่วงที่เริ่มเกินนั้นเห็นด้วยปุ่ม "ถัดไป" ในแท็บช่วงใช้ได้ (ดูช่องว่างบริการ)
8. เพิ่มช่วงใช้ได้ = กล่องวันแรก/วันสุดท้าย/ความจุ (ภาพมีแค่ปุ่ม) · ช่วงใหม่เปิดแผงทันที

## ช่องว่างของบริการ (ไม่แก้ · แจ้งผู้คุม)
- `checkInAs` ไม่ส่ง **ผู้สแกนครั้งแรก** (`checkedInBy`) ในผล ⇒ จอแสดงเวลาเข้าครั้งแรกได้ ผู้สแกนไม่ได้
- `loadTicketEventVM` ไม่มีรายการ "ช่วงใช้ได้ทั้งหมด" ของอีเวนต์ OD (กรองด้วยช่วงวัน ≤ 62) · `loadTicketListVM.nextSession` ไม่มี `endsAt`
- `panel` ไม่มีเวลาของรอบ ⇒ รอบที่ถูกย้ายจากที่อื่นจนนอกช่วง จอบอกได้แค่ "อยู่นอกช่วงวันที่ดู" ไม่รู้วันใหม่ (ย้ายจากแผงเองรู้วัน)

## ผลตรวจเอง (ขั้น 1 · ก่อน build)
- `qc-trips-k1.2b1b` ส่วน N **7/7** (F/B/E ข้าม — รอ `--base`) · `qc-trips-k1.2b1a` ส่วน N **8/8** (หลัง ORACLE-EDIT N-8 · ก่อนแก้ N-8 แดงบนฐานอยู่แล้ว) · typecheck (`NODE_OPTIONS=--max-old-space-size=12000 ISO_MEM=14000M` ผ่าน iso + gate-lock) **0 error** (รอบแรกจับ TS18047 `startsAt` อาจ null 10 จุด ⇒ แก้แล้ว)
- ฉากที่จะถ่ายหลัง build (ชุดสร้างฟิกซ์เจอร์เอง ร้าน `trips-k12b1b-*`): B1 `/app/u/<slug>/ticket` (สวิตช์เปิด/ปิด · กล่องสร้าง OD) · B2#4 `…/event/<OD>` · B3 `…/event/<OD>?tab=sessions&session=<W2|W3>` + `…/event/<S1>?tab=sessions&from=<พรุ่งนี้>&to=<พรุ่งนี้>&session=<T10|T17>` · B4#3 `…/event/<OD>?tab=types` · B5#4–5 `…/event/<OD>?tab=sell&session=<W1>` · B8 `/app/u/<slug>/ticket/checkin[?event=<S1>]` ผล 9 แบบ

## ยังไม่แน่ใจ
- ข้อความ "ไม่ทราบผล — สแกนใหม่ได้ (ระบบกันนับซ้ำ)" จริงสำหรับตั๋วเข้าครั้งเดียว · บัตรหลายครั้งถ้าคำตอบแรกหายหลังบันทึกแล้ว สแกนใหม่จะนับครั้งถัดไป (บริการไม่มีคีย์กันซ้ำต่อการสแกน) ⇒ ใส่บรรทัดอธิบาย "ถ้าเลขข้ามไปหนึ่ง แปลว่าครั้งก่อนบันทึกแล้ว"
- server action + revalidatePath ของ updateSession ทำให้แผงหลุดชั่วครู่ก่อน router.replace มาถึง (ถ้าล้มที่ขั้นถัดไปหลังย้ายเวลา แถบ "บันทึกได้บางส่วน" อาจไม่แสดงในแผงใหม่) — ดูบน build
