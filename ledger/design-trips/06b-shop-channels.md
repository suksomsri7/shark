# 06b · หน้าจองและช่องทาง — ภาพร่างของ W3.2 รอบ b

ภาพ: `06b-shop-channels.html` (ฉากหลัก) · `06b-shop-channels-states.html` (ฉาก 1–6) · PNG `06b-shop-channels-1440.png` `-390.png` `-states-1440.png` `-states-390.png`
ที่มา: ใบ `ledger/trips-briefs/W3.2.md` + มติรอบ 1 (S1–S11) รอบ 2 รอบ 3 (K1–K7) · โค้ดจริง `channels.ts` `embed-domains{,-core}.ts` `channel-actions.ts` `trips-embed-script.ts` · เปลือกจอเลียนภาพจริงของแอป (`scratchpad/hunter-t1.9b/shots/A-th1440-10-*.png`) · CSS ของภาพฝังในไฟล์ (โทเคนสีชุดเดิม · ฟอนต์ IBM Plex Sans Thai ในเครื่อง)
ตัวอย่างในภาพ: ร้าน "อันดามันไดฟ์" slug `andaman-dive` · หน่วย "ทัวร์ภูเก็ต" · ต้นทางแพลตฟอร์ม = `app.example` (แทน `appOrigin()` — ห้ามเขียนชื่อโดเมนจริงลงโค้ด) · token ตัวอย่าง `q3Vx9Lm2TfR8aKp0wYzB4c` (22 ตัว base64url)

## 1. โครงจอ
1440: แถว 1 = การ์ดลิงก์+QR (ซ้าย) | การ์ดเปิดดู (ขวา) · แถว 2 = การ์ดฝังเต็มกว้าง (ตัวเลือก+โค้ด | ตัวอย่าง) · แถว 3 = การ์ดเว็บที่ฝังได้เต็มกว้าง (ตาราง + แผงวิธียืนยันใต้แถวที่เปิด + กล่อง "ควรรู้")
390: ทุกการ์ดเรียงลงตามลำดับเดียวกัน · ตารางโดเมนกลายเป็นการ์ดรายแถว (ปุ่มเต็มแถว) · แผงวิธียืนยันค่าอยู่บรรทัดเต็ม ปุ่มคัดลอกใต้ค่า · QR ลงใต้ลิงก์ · URL ตัดบรรทัดที่ `/` เท่านั้น (ไม่ตัดกลางคำ)
แถบเมนูหน่วย: "หน้าจองและช่องทาง" ไม่มีป้าย "เร็ว ๆ นี้" แล้ว (`trips-shared.ts:16` available:true) · เอเจนซี่ยังมีป้าย

## 2. องค์ประกอบ + data-testid ที่เสนอ
| testid | อะไร | เงื่อนไข |
|---|---|---|
| `trips-channels` | รากของจอ | แทน TripsNotYet |
| `trips-channels-link` | การ์ดลิงก์+QR | เสมอ |
| `trips-channels-link-target` | ตัวเลือก "ลิงก์ของ" (ทั้งร้าน / ทริปจาก `vm.products`) | มีสินค้า ≥ 1 |
| `trips-channels-link-host` | ตัวสลับ "ที่อยู่ของระบบ / โดเมนของร้าน" | `customDomainUrl` ไม่ว่าง |
| `trips-channels-custom-setup` | "อยากใช้ที่อยู่เว็บของร้านเองในลิงก์? ตั้งค่าร้าน › โดเมน ›" → `/app/settings/domain` | `customDomainUrl` ว่าง |
| `trips-channels-url` / `-copy` | ลิงก์ (ตัด `https://` เวลาแสดง · คัดลอกเต็ม) + ปุ่มคัดลอก (ทางสำรองแบบ SetupStepLink) | มีต้นทาง |
| `trips-channels-qr` / `-qr-download` | QR (lib `qrcode` · URL เต็มเท่านั้น) + ดาวน์โหลด PNG | มีต้นทาง · ไม่มี ⇒ กล่อง "ไม่มี QR" |
| `trips-channels-products` / `trips-channels-product-<slug>` | ลิงก์ต่อทริป + คัดลอก | มีสินค้า |
| `trips-channels-no-origin` | ข้อความ "ยังทำลิงก์และ QR ไม่ได้" | `shopUrl` ว่าง |
| `trips-channels-embed` | การ์ดฝัง | เสมอ |
| `trips-channels-embed-mode` | แท็บ ปุ่ม/ทั้งหน้า/ปฏิทิน → `data-mode` button/page/calendar | |
| `trips-channels-embed-product` | ทริป (ทั้งร้าน หรือทริป · ปฏิทิน = บังคับเลือก) → `data-product` | |
| `trips-channels-embed-lang` | อัตโนมัติ/ไทย/English → ไม่ใส่ `data-lang` / `th` / `en` | |
| `trips-channels-embed-label` | ข้อความบนปุ่ม ≤ 40 ตัว → `data-label` (ว่าง = ไม่ใส่) | เฉพาะโหมดปุ่ม |
| `trips-channels-embed-code` / `-copy` | โค้ดจาก `embedSnippetOf` + คัดลอก | มีต้นทาง และ (ไม่ใช่ปฏิทิน หรือเลือกทริปแล้ว) |
| `trips-channels-embed-preview` | ตัวอย่าง = ปุ่มจำลอง / กรอบจำลอง (ไม่ใช่ iframe) | |
| `trips-channels-embed-unverified` | "ยังไม่มีเว็บที่ยืนยันแล้ว …" | ไม่มีแถว VERIFIED |
| `trips-channels-domains` | การ์ดเว็บที่ฝังได้ | เสมอ |
| `trips-channels-domains-cap` | "ในหน่วยนี้ n/20 · รอยืนยันทั้งร้าน m/20" | m ต้องเพิ่มใน VM |
| `trips-channels-domain-add` / `-input` / `-add-btn` | ช่องเพิ่ม | canEdit |
| `trips-channels-domain-error` | ข้อความผิดพลาด (role=alert) ใต้ช่องเพิ่ม/ใต้แถว | |
| `trips-channels-domain-table` / `trips-channels-domain-row` (+`data-host` `data-status`) | ตาราง (1440) / การ์ดรายแถว (390) | มีแถว |
| `trips-channels-domain-check` / `-remove` / `-proof-toggle` | ปุ่มตรวจอีกครั้ง(หรือ "ยืนยันใหม่" เมื่อ EXPIRED) / ลบ / วิธียืนยัน ▾ | canEdit |
| `trips-channels-domain-proof` / `trips-channels-proof-txt` / `trips-channels-proof-meta` | แผงวิธียืนยัน (TXT ก่อน = แนะนำ) | canEdit และมี `proof` · เปิดเองเมื่อเพิ่งเพิ่ม/existed/ยืนยันใหม่ |
| `trips-channels-domain-remove-dialog` / `-reverify-dialog` | กล่องยืนยันก่อนลบ / ก่อนยืนยันใหม่ (EXPIRED) | |
| `trips-channels-domains-empty` | สถานะว่าง | ไม่มีแถว |
| `trips-channels-readonly` | ป้าย "ดูอย่างเดียว" + ข้อความขอสิทธิ์ | !canEdit |
| `trips-channels-domain-facts` + `trips-channels-fact-shop` `-www` `-12h` `-cleanup` | กล่อง "ควรรู้" (ข้อตรวจรอบ b ใช้ 4 ตัวนี้) | เสมอ |
| `trips-channels-views` / `-views-range` / `-views-<KEY>` / `-views-report` / `-views-empty` | การ์ดเปิดดู 4 ช่อง + ช่วง 7/30/90 วัน + ลิงก์รายงาน | เสมอ |

## 3. ข้อความ (คีย์ i18n ที่เสนอ ใต้ `trips.channels.*` ใน `src/messages/{th,en}/trips.json`)
| คีย์ | ไทย | English |
|---|---|---|
| title | หน้าจองและช่องทาง | Booking page & channels |
| intro | ส่งลิงก์หรือ QR ให้ลูกค้า · ฝังหน้าจองบนเว็บของร้าน · ดูว่ามีคนเปิดดูจากช่องทางไหน | Share a link or QR · put the booking page on your website · see where people open it |
| link.title | ลิงก์หน้าจองและ QR | Booking link & QR |
| link.hint | ส่งในแชท ใส่ไบโอ หรือพิมพ์ QR ติดหน้าร้าน — ลูกค้าเปิดแล้วจองได้เลย | Send it in chat, put it in your bio or print the QR — customers can book right away |
| link.target / link.wholeShop | ลิงก์ของ / ทั้งร้าน (ทุกทริป) | Link for / Whole shop (all trips) |
| link.hostPlatform / link.hostCustom | ที่อยู่ของระบบ / โดเมนของร้าน | System address / Your domain |
| link.customHint | โดเมนของร้าน: {url} — กด "โดเมนของร้าน" เพื่อใช้แทน | Your domain: {url} — choose "Your domain" to use it |
| link.customSetup | อยากใช้ที่อยู่เว็บของร้านเองในลิงก์? ตั้งค่าร้าน › โดเมน › | Want your own web address in the link? Shop settings › Domain › |
| link.copy / copied / manual / open | (ใช้ `setup.link.*` เดิม) | (reuse `setup.link.*`) |
| link.qrDownload | ดาวน์โหลด QR | Download QR |
| link.allTrips | ลิงก์ทั้งร้านรวมทุกทริปที่เปิดขาย · เลือก "ลิงก์ของ" เพื่อได้ลิงก์และ QR ของทริปเดียว | The shop link shows every trip on sale · pick "Link for" to get one trip's link and QR |
| link.perTrip | ลิงก์ต่อทริป | Link per trip |
| link.customQr | QR นี้พาไปที่โดเมนของร้าน | This QR opens your own domain |
| link.noOriginTitle / noOrigin | ยังทำลิงก์และ QR ไม่ได้ / ระบบยังไม่ได้ตั้งที่อยู่เว็บ — แจ้งผู้ดูแลระบบ หน้านี้จะแสดงลิงก์ให้เองเมื่อตั้งแล้ว | Link and QR not available yet / The system web address is not set — tell the administrator; the link will show here once it is set |
| embed.title | ฝังหน้าจองบนเว็บของร้าน | Put the booking page on your website |
| embed.hint | คัดลอกโค้ดไปวางบนเว็บของร้าน (WordPress · Wix · เว็บทั่วไป) — ใช้ได้เฉพาะเว็บที่ยืนยันแล้วในหัวข้อ "เว็บที่ฝังหน้าจองได้" ด้านล่าง | Copy the code into your website (WordPress · Wix · any site) — it only works on websites confirmed under "Websites that can show the booking page" below |
| embed.mode.button / page / calendar | ปุ่ม "จองเลย" / ฝังทั้งหน้า / ปฏิทินที่ว่าง | "Book now" button / Full page / Availability calendar |
| embed.product / embed.lang / embed.label | ทริป / ภาษา / ข้อความบนปุ่ม | Trip / Language / Button text |
| embed.lang.auto / th / en | อัตโนมัติ / ไทย / English | Automatic / ไทย / English |
| embed.optionsHint | ทริป: เลือก "ทั้งร้าน" ได้ (ยกเว้นปฏิทินที่ว่าง ต้องเลือกทริป) · ภาษา: อัตโนมัติ (ตามเว็บ/เครื่องลูกค้า) · ข้อความบนปุ่ม ไม่เกิน 40 ตัวอักษร เว้นว่าง = "จองเลย" | Trip: "Whole shop" is allowed (except the calendar, which needs a trip) · Language: automatic follows the website/visitor · Button text up to 40 characters, empty = "Book now" |
| embed.calendarNeedsTrip | ปฏิทินที่ว่างต้องเลือกทริปก่อน | Pick a trip for the availability calendar |
| embed.copy | คัดลอกโค้ด | Copy code |
| embed.preview / previewNote | ตัวอย่างบนเว็บของร้าน / ภาพจำลองเท่านั้น — กดปุ่มบนเว็บจริงแล้วหน้าจองเปิดซ้อนบนเว็บ ไม่ออกจากหน้าเดิม · ถ้าเว็บยังไม่ได้ยืนยัน ลูกค้าจะเห็นลิงก์ "เปิดหน้าจองในแท็บใหม่" แทน | Preview on your website / Illustration only — on your real site the booking page opens on top of the page · if the website is not confirmed yet, visitors see an "Open the booking page in a new tab" link instead |
| embed.unverifiedTitle / unverified | ยังไม่มีเว็บที่ยืนยันแล้ว / วางโค้ดได้เลย แต่จนกว่าจะยืนยันเว็บ ลูกค้าจะเห็นลิงก์ "เปิดหน้าจองในแท็บใหม่" แทนหน้าจองบนเว็บ · ไปเพิ่มเว็บ › | No confirmed website yet / You can paste the code now, but until a website is confirmed visitors get an "Open in a new tab" link instead · Add a website › |
| embed.noOriginTitle / noOrigin | ยังสร้างโค้ดฝังไม่ได้ / ระบบยังไม่ได้ตั้งที่อยู่เว็บ — ยังเพิ่มและยืนยันเว็บของร้านไว้ก่อนได้ | Embed code not available yet / The system web address is not set — you can still add and confirm your websites |
| domains.title | เว็บที่ฝังหน้าจองได้ | Websites that can show the booking page |
| domains.hint | เพิ่มที่อยู่เว็บของร้าน แล้วยืนยันว่าเป็นเจ้าของ — หน้าจองจะฝังได้หลังขึ้น "ยืนยันแล้ว" เท่านั้น | Add your website and prove you own it — the booking page works there only once it shows "Confirmed" |
| domains.cap / capShop | ในหน่วยนี้ {n}/{cap} / รอยืนยันทั้งร้าน {n}/{cap} | This unit {n}/{cap} / Waiting, whole shop {n}/{cap} |
| domains.placeholder / add | เช่น andamandive.com หรือ www.andamandive.com / เพิ่มเว็บ | e.g. yourshop.com or www.yourshop.com / Add website |
| domains.col.host / status / check / addedBy / actions | เว็บ / สถานะ / การตรวจ / เพิ่มโดย / จัดการ | Website / Status / Checks / Added by / Actions |
| domains.status.PENDING / VERIFIED / FAILED / EXPIRED | รอยืนยัน / ยืนยันแล้ว / ไม่ผ่าน / หมดสถานะ | Waiting / Confirmed / Not confirmed / Lapsed |
| domains.method.TXT / META | ยืนยันด้วยระเบียน TXT · {date} / ยืนยันด้วยแท็กในหน้าเว็บ · {date} | Confirmed by TXT record · {date} / Confirmed by page tag · {date} |
| domains.methodPast | เคยยืนยันด้วย{method} · {date} | Was confirmed by {method} · {date} |
| domains.lastChecked / nextVerified / nextPending | ตรวจล่าสุด {at} / ตรวจซ้ำอัตโนมัติ {at} / ตรวจอัตโนมัติครั้งถัดไป {at} · ตรวจถึง {until} | Last checked {at} / Next automatic check {at} / Next automatic check {at} · checking until {until} |
| domains.softFail | ตรวจซ้ำไม่ผ่าน {n} ครั้ง · ยังฝังได้ | Re-check failed {n} time(s) · still working |
| domains.softFailNote | ไม่ผ่านครบ 3 ครั้งติดกัน จะหยุดฝัง | After 3 failed checks in a row it stops working |
| domains.failedNote | หยุดตรวจเองแล้ว (ครบ 48 ชม.) · แก้แล้วกด "ตรวจอีกครั้ง" | Automatic checks stopped (48 hours) · fix it, then press "Check again" |
| domains.expiredShort / expiredNote | หยุดฝังแล้ว / ตรวจไม่ผ่าน 3 วันติดกัน · ยืนยันใหม่จะได้รหัสใหม่ ต้องวางแทนของเดิม | Stopped working / Failed 3 days in a row · confirming again gives a new code to replace the old one |
| domains.check / reverify / proof / remove | ตรวจอีกครั้ง / ยืนยันใหม่ / วิธียืนยัน / ลบ | Check again / Confirm again / How to confirm / Remove |
| domains.checkQueued | ส่งตรวจแล้ว — ผลจะขึ้นภายในไม่กี่นาที (รีเฟรชหน้านี้ได้) | Sent for checking — the result appears within a few minutes (refresh this page) |
| domains.addedByGone | — (ไม่พบชื่อ) | — |
| domains.empty / emptyHint | ยังไม่มีเว็บที่ฝังหน้าจองได้ / พิมพ์ที่อยู่เว็บของร้านด้านบน แล้วทำตามวิธียืนยันที่ขึ้นมา (ใช้เวลาไม่กี่นาที) | No websites yet / Type your website above and follow the steps shown (takes a few minutes) |
| domains.readonly / readonlyHint | ดูอย่างเดียว / การเพิ่ม ยืนยัน หรือลบเว็บ ต้องมีสิทธิ์ "แก้ค่าตั้งทัวร์" — ติดต่อเจ้าของร้านหรือผู้จัดการ | View only / Adding, confirming or removing websites needs the "Edit tour settings" permission — ask the shop owner or a manager |
| proof.txtTitle / recommended | ทางที่ 1 · เพิ่มระเบียน TXT / แนะนำ | Option 1 · Add a TXT record / Recommended |
| proof.txtHint | เข้าหน้าจัดการ DNS ที่ร้านซื้อโดเมน แล้วเพิ่มระเบียนชนิด TXT ตามนี้ ไม่ต้องแก้หน้าเว็บ | In the DNS settings where you bought the domain, add a TXT record like this — no website change needed |
| proof.type / name / value | ชนิด / ชื่อ / ค่า | Type / Name / Value |
| proof.txtShortName | บางที่ให้ใส่ชื่อแค่ {short} แล้วต่อท้ายโดเมนให้เอง · การเปลี่ยน DNS อาจใช้เวลาเป็นชั่วโมง | Some providers want only {short} and add the domain themselves · DNS changes can take hours |
| proof.metaTitle / metaHint | ทางที่ 2 · วางแท็กบนหน้าแรกของเว็บ / วางในส่วน `<head>` ของ https://{host}/ (WordPress/Wix: ช่อง "โค้ดส่วนหัว") | Option 2 · Put a tag on your home page / Paste it inside `<head>` of https://{host}/ (WordPress/Wix: "header code") |
| proof.metaNote | หน้าแรกต้องเปิดได้ด้วย https และไม่ส่งต่อไปที่อื่น | The home page must open over https and not redirect |
| proof.copyTag | คัดลอกแท็ก | Copy tag |
| proof.footer | ทำทางใดทางหนึ่งก็พอ · ระบบตรวจให้อัตโนมัติ (ภายในไม่กี่นาทีแรก แล้วทุกชั่วโมงจนครบ 48 ชม.) หรือกด "ตรวจอีกครั้ง" · รหัสนี้ใช้กับเว็บนี้ของร้านเท่านั้น | Either option is enough · we check automatically (within minutes, then hourly for 48 hours) or press "Check again" · this code is only for this website |
| facts.title | ควรรู้ | Good to know |
| facts.shop | เว็บที่ยืนยันในหน่วยนี้ ฝังหน้ารวมของร้านและทริปของหน่วยนี้ได้ — ทริปของหน่วยอื่นต้องยืนยันเว็บในหน่วยนั้นด้วย (แก้ W3.2b รอบ 5 ข้อ 10: ตรงกับ `openBookEmbed` — ระบุทริป ⇒ ตรวจเฉพาะหน่วยของทริป · ไม่ระบุ ⇒ หน่วยทัวร์ใดของร้านก็ได้) | A website confirmed in this unit can show your shop page and this unit's trips — trips of other units need the website confirmed in that unit too |
| embed.scopeShop / scopeTrip (ใต้โค้ดฝัง · W3.2b รอบ 5) | โค้ดแบบทั้งร้านใช้ได้บนเว็บที่ยืนยันแล้วในหน่วยใดก็ได้ของร้าน / โค้ดของทริปนี้ใช้ได้เฉพาะบนเว็บที่ยืนยันแล้วในหน่วยนี้ | Whole-shop code works on websites confirmed in any unit of your shop / This trip's code works only on websites confirmed in this unit |
| embed.unverifiedTitleUnit (W3.2b รอบ 5) | ยังไม่มีเว็บที่ยืนยันแล้วในหน่วยนี้ (ป้ายเตือน: ทั้งร้าน ⇒ ดู VERIFIED ทุกหน่วยทัวร์ · ระบุทริป/ปฏิทิน ⇒ ดูหน่วยนี้) | No confirmed website in this unit yet |
| facts.www | {www} กับ {apex} นับเป็นคนละเว็บ — ใช้ทั้งสองแบบให้เพิ่มทั้งสอง | {www} and {apex} are different websites — add both if you use both |
| facts.removed12h | ลบเว็บออกแล้ว หน้าจองที่ฝังไว้อาจยังเปิดได้อีกไม่เกิน 12 ชั่วโมง | After removing a website, booking pages already on it may keep working for up to 12 hours |
| facts.cleanup | เลิกใช้เว็บไหนแล้วให้ลบออกเสมอ — ถ้าโดเมนตกไปเป็นของคนอื่น เขาอาจนำหน้าจองของร้านไปฝังได้ | Always remove websites you no longer use — if the domain passes to someone else, they could show your booking page |
| facts.recheck | ระบบตรวจเว็บที่ยืนยันแล้วซ้ำทุกวัน — ไม่ผ่าน 3 วันติดกันจะหมดสถานะ ต้องยืนยันใหม่ด้วยรหัสใหม่ | Confirmed websites are re-checked daily — 3 failed days in a row and it lapses; confirm again with a new code |
| facts.caps | เพิ่มได้ไม่เกิน 20 เว็บต่อหน่วย · รอยืนยันพร้อมกันได้ไม่เกิน 20 เว็บทั้งร้าน | Up to 20 websites per unit · up to 20 waiting at once for the whole shop |
| dlg.removeTitle / removeBody / removeOk | ลบ {host}? / หน้าจองที่ฝังบนเว็บนี้จะหยุดทำงาน — หน้าที่ลูกค้าเปิดค้างไว้อาจยังใช้ได้อีกไม่เกิน 12 ชั่วโมง · ถ้าเพิ่มกลับภายหลังต้องยืนยันใหม่ด้วยรหัสใหม่ / ลบเว็บนี้ | Remove {host}? / The booking page on this website will stop working — pages already open may work for up to 12 more hours · adding it back later needs a new code / Remove website |
| dlg.reverifyTitle / reverifyBody / reverifyOk | ยืนยัน {host} ใหม่? / ระบบจะออกรหัสยืนยันใหม่ — รหัสเดิมบนเว็บใช้ไม่ได้แล้ว ต้องวางรหัสใหม่แทนของเดิม จนกว่าจะยืนยันผ่าน เว็บนี้ยังฝังหน้าจองไม่ได้ / ขอรหัสใหม่และตรวจ | Confirm {host} again? / You will get a new code — the old one no longer works; replace it on your site. Until confirmed the booking page will not show there / Get new code and check |
| views.title | มีคนเปิดดูจากช่องทางไหน | Where people open your trips |
| views.range.7 / 30 / 90 | 7 วัน / 30 วัน / 90 วัน | 7 days / 30 days / 90 days |
| views.WEB / EMBED / LIFF / AGENT_LINK | เว็บ (ลิงก์และ QR) / ฝังบนเว็บร้าน / LINE / ลิงก์เอเจนซี่ | Web (link & QR) / On your website / LINE / Agent links |
| views.WEB.sub / EMBED.sub / LIFF.sub / AGENT_LINK.sub | รวมการเปิดจาก QR / นับเมื่อหน้าจองโหลดบนเว็บร้าน / เปิดผ่านแอป LINE / ลิงก์ขายที่เอเจนซี่ส่งต่อ | Includes QR scans / Counted when the page loads on your site / Opened in the LINE app / Sales links shared by agents |
| views.note | นับเฉพาะการเปิดหน้าทริป (หน้ารวมของร้านไม่นับ) · คนที่จองจากเว็บที่ฝังไว้ จะนับยอดขายรวมใน "เว็บ" | Only trip pages are counted (the shop page is not) · bookings made on your website count under "Web" in sales |
| views.report | ดูยอดขายตามช่องทาง ที่ รายงาน › ช่องทาง › (→ `/app/u/<unit>/trips/reports?tab=channel`) | Sales by channel: Reports › Channels › |
| views.empty | ยังไม่มีคนเปิดดูหน้าทริปในช่วงนี้ — ลองส่งลิงก์หรือ QR ให้ลูกค้า | No trip page views in this period yet — try sharing your link or QR |

**เหตุล่าสุดบนจอ** (`domains.why.<code>` · รับรหัสจาก `embedErrorForScreen` เท่านั้น — ไม่แสดงรหัสดิบ)
| รหัส | ไทย | English |
|---|---|---|
| META_MISSING | ยังไม่พบรหัสยืนยัน (ทั้งระเบียน TXT และแท็กในหน้าเว็บ) | Code not found yet (neither TXT record nor page tag) |
| TOKEN_MISMATCH | พบรหัสแต่ไม่ตรง — คัดลอกรหัสล่าสุดจากหน้านี้ไปวางใหม่ | A code was found but it does not match — copy the current code from this page again |
| HTTP_STATUS | หน้าแรกของเว็บเปิดไม่สำเร็จ | The home page did not open |
| REDIRECT | โดเมนนี้ส่งต่อไปที่อื่น — ใส่โดเมนที่แสดงหน้าเว็บจริง | This domain redirects elsewhere — add the domain that shows your site |
| NOT_HTML | หน้าแรกไม่ใช่หน้าเว็บปกติ | The home page is not a normal web page |
| TOO_LARGE | หน้าแรกใหญ่เกินกว่าจะตรวจได้ — ใช้วิธี TXT แทน | The home page is too large to check — use the TXT option |
| UNREACHABLE (BLOCKED_ADDRESS·DNS_FAIL·TLS·TIMEOUT) | เชื่อมต่อเว็บนี้ไม่ได้ — ตรวจว่าเว็บเปิดได้ด้วย https | Could not reach this website — check it opens over https |
| ABORTED · OTHER | ตรวจไม่ทัน ระบบจะลองใหม่อัตโนมัติ | Check did not finish — we will retry automatically |
| INVALID_HOST · PLATFORM_HOST (เก็บจากงานตรวจ) | ที่อยู่นี้ใช้ฝังไม่ได้ — ลบแล้วเพิ่มที่อยู่เว็บของร้าน | This address cannot be used — remove it and add your shop's website |

**ข้อผิดพลาดของ action** (`domains.err.<code>`)
| รหัส | ไทย | English |
|---|---|---|
| INVALID_HOST | ใส่เฉพาะชื่อเว็บ เช่น andamandive.com — ไม่ต้องมี / ตามด้วยหน้าย่อย พอร์ต หรือจุดท้าย | Enter just the website name, e.g. yourshop.com — no /page, port or trailing dot |
| PLATFORM_HOST | ใช้ที่อยู่ของระบบหรือที่อยู่ภายในไม่ได้ — ใส่เว็บของร้านเอง | System or internal addresses cannot be used — enter your own website |
| CAP_REACHED (หน่วย) | หน่วยนี้มีเว็บครบ 20 รายการแล้ว — ลบเว็บที่เลิกใช้ก่อน | This unit already has 20 websites — remove one you no longer use |
| CAP_REACHED (ทั้งร้าน · เสนอ PENDING_CAP) | ทั้งร้านมีเว็บรอยืนยันพร้อมกันครบ 20 รายการแล้ว — ยืนยันหรือลบรายการที่ค้างก่อน | The shop already has 20 websites waiting — confirm or remove some first |
| TOO_SOON (เพิ่ม) | วันนี้เพิ่มเว็บบ่อยเกินไป — ลองอีกครั้งในอีก {wait} | Too many additions today — try again in {wait} |
| TOO_SOON (ตรวจ) | เพิ่งตรวจไป — ลองอีกครั้งในอีก {wait} | Just checked — try again in {wait} |
| existed (ok) | มีเว็บนี้อยู่แล้ว — เลื่อนไปที่แถวนั้นและเปิดวิธียืนยันให้ (รหัสเดิม) | This website is already listed — showing how to confirm it (same code) |
| NOT_FOUND | ไม่พบเว็บนี้แล้ว — รีเฟรชหน้า | This website is no longer listed — refresh the page |
| FORBIDDEN | (ข้อความเดิมของบริการ) บัญชีนี้ยังไม่ได้รับสิทธิ์ทำรายการนี้ — ติดต่อเจ้าของร้านหรือผู้จัดการเพื่อขอสิทธิ์ | You do not have permission for this — ask the shop owner or a manager |
| BUSY · อื่น ๆ | ทำรายการไม่สำเร็จ — ลองอีกครั้ง (`common.failed`) | That did not work. Please try again. |
`{wait}` จัดจาก `retryAfterSec`: < 60 วิ ⇒ "N วินาที" · < 60 นาที ⇒ "N นาที" · อื่น ⇒ "N ชั่วโมง M นาที"

## 4. ต่างจากภาพ 06 เดิม และเหตุผล
| ภาพ 06 | 06b | เหตุ |
|---|---|---|
| `shark.in.th/b/<slug>` | `<appOrigin>/book/<slug>` (ภาพใช้ app.example) | `/b/` เป็นพอร์ทัล CRM (ใบ §9) · S11 ห้ามฝังชื่อโดเมนแพลตฟอร์ม · แพลตฟอร์มมีแผนย้ายโดเมน |
| ภาษา ไทย · English · 中文 | ไทย/English เท่านั้น | `trips-public-core.ts:10` · 中文 = ใบแยก (Q9) |
| ตารางผลตามช่องทาง เปิดดู→เริ่มจอง→จ่ายสำเร็จ→อัตรา→ยอดขาย · "ทุกลิงก์นับผลแยกกัน" | "เปิดดู" 4 ช่อง + ลิงก์ไปรายงานช่องทาง T1.7 | starts/paid ไม่มีใครเพิ่ม (§0) · Q5 · W3.3 |
| ปุ่ม "ป้ายตั้งโต๊ะ A5" | ตัดออก | S11 (หนี้ W3.3) |
| การ์ด 2 LINE · การ์ด "หน้าตา" · ตัวสลับหน้าลูกค้า/หน้าเอเจนซี่ · "ใช้กับ" | ตัดออก | ใบ §1 ไม่ทำ (W2.x · A2.x) |
| ลิงก์ต่อรอบ `?d=` · `?a=` · `?s=` · `data-agent` | ไม่แสดง | `s` ไม่ตามลิงก์ (Q9) · agent = A2.x · `data-agent/-staff/-date` มีใน embed.js แต่ไม่อยู่ในจอใบนี้ |
| "เว็บที่อนุญาตให้ฝัง: andamandive.com" บรรทัดเดียว | การ์ดเต็ม: เพิ่ม · 4 สถานะ · เหตุ · เวลา · ผู้เพิ่ม · วิธียืนยัน TXT/meta · คำเตือน | หัวใจ W3.2 (ยืนยันเจ้าของโดเมน) |
| ตัวอย่างบนเว็บร้าน (ปุ่ม) | ปุ่มจำลอง/กรอบจำลอง + บอกพฤติกรรมเมื่อยังไม่ยืนยัน | Q8 ไม่ใช่ iframe จริง |
| `data-lang="auto"` | ไม่ใส่ `data-lang` เมื่ออัตโนมัติ | embed.js รับแค่ th/en (ค่าอื่น = อัตโนมัติอยู่แล้ว) |
| "ใช้โดเมนของร้านเอง book.andamandive.com" | ตัวสลับรองเมื่อ ACTIVE · ไม่ ACTIVE ⇒ ลิงก์ไปตั้งค่าร้าน › โดเมน | Q7 · S11 |
| เปลือกแบบ 06 (แถบบนอย่างเดียว) | เปลือกแอปจริง (แถบข้าง · เมนูหน่วย) | MOCKUP\|RENDER ต้องเทียบกับเปลือกจริง |

## 5. สิ่งที่ VM / โค้ดปัจจุบันยังไม่มีแต่จอต้องใช้ (ให้ผู้สร้างรอบ b เพิ่ม)
1. **`nextCheckAt` ต่อแถว** — มีใน `EmbedDomainRowView` แต่ `TripsChannelsDomainVM` (`channels.ts`) ไม่ส่ง ⇒ "ตรวจถัดไป" ทำไม่ได้
2. **`pendingSince` (หรือ `checkUntil` = pendingSince + 48 ชม.)** ต่อแถว PENDING ⇒ "ตรวจถึง …"
3. **`embed.scriptUrl` = null เมื่อ `appOrigin()` ว่าง** — ตอนนี้ได้ `"/embed.js"` (สัมพัทธ์) ⇒ จอจะสร้างโค้ดที่ใช้ไม่ได้
4. **slug ร้านสำหรับ `data-shop`** — VM มีแต่ `shopUrl` (null เมื่อไม่มีต้นทาง) ⇒ เพิ่ม `shopSlug`
5. **ตัวสร้างโค้ด `embedSnippetOf({scriptUrl, shop, product?, mode, lang, label?})`** — ใบ §3.1 กำหนดไว้แต่ยังไม่มีใน src · ต้องผ่านรูปเดียวกับ embed.js (`SL` slug · label ตัดช่องว่าง ≤ 40 ตัว · escape `"` `<` `&` ในค่า attribute) · `calendar` ไม่มี product ⇒ ไม่คืนโค้ด · ไม่ใส่ `data-lang` เมื่อ auto
6. **ยอด PENDING ทั้งร้าน** (`embed.pendingShop` + `pendingShopCap: 20`) สำหรับแถบเพดาน
7. **แยกรหัสเพดาน**: `pendingGate` คืน `CAP_REACHED` เหมือนเพดานหน่วย แต่ `EMBED_MSG.CAP_REACHED` พูดถึง "ต่อหน่วย" ⇒ ผิดเมื่อชนเพดานทั้งร้าน (รวมทาง "ยืนยันใหม่"/"ตรวจอีกครั้ง" ของแถว FAILED/EXPIRED) — เสนอรหัส `PENDING_CAP` หรือช่อง `scope:"unit"|"shop"`
8. **ชนิดสินค้า**: `products` กรอง `productType: "TOUR"` เท่านั้น — ตั๋ว/Liveaboard ที่เผยแพร่จะไม่มีลิงก์ต่อทริป/ตัวเลือกฝัง (ใบเขียน "สินค้าเผยแพร่ของหน่วย") — ตรวจว่าจงใจหรือไม่
9. **สถานะโดเมนร้านเองเมื่อไม่ ACTIVE** (ไม่บังคับ): ตอนนี้ null อย่างเดียว ⇒ จอบอกได้แค่ "ไปตั้งค่า" — ถ้าอยากบอก "กำลังตรวจโดเมนร้าน" ต้องส่ง `customDomain:{host,status}`
10. ลิงก์รายงาน: `/app/u/<unit>/trips/reports?tab=channel` (หน้าเดิมรับ `tab`) — ไม่ต้องแตะ report-core/reports
11. `addedBy` null (สมาชิกออกจากร้าน) ⇒ แสดง "—"
12. ข้อความ `EMBED_MSG.INVALID_HOST/PLATFORM_HOST` ของบริการยังมีศัพท์ "พอร์ต พาธ" — จอใช้คีย์ i18n ข้างบนแทน (ไม่แสดง `message` ของบริการตรง ๆ ยกเว้น FORBIDDEN)

## 6. จุดที่ผู้คุมต้องตัดสิน
- D1 แยกรหัส `PENDING_CAP` (แตะ `embed-domains.ts` ของรอบ a ที่รับแล้ว) หรือให้จอแยกเองไม่ได้ ⇒ ใช้ข้อความกลาง "ครบเพดานแล้ว — ลบหรือยืนยันรายการที่ค้างก่อน"
- D2 ข้อความ "บัตรฝังใช้ได้ทั้งร้าน" ใช้ถ้อยคำคนทั่วไป ~~"เว็บที่ยืนยันในหน่วยนี้ ฝังหน้าจองได้ทั้งร้าน ไม่เฉพาะหน่วยนี้"~~ ⇒ (W3.2b รอบ 5) "เว็บที่ยืนยันในหน่วยนี้ ฝังหน้ารวมของร้านและทริปของหน่วยนี้ได้ — ทริปของหน่วยอื่นต้องยืนยันเว็บในหน่วยนั้นด้วย" (ไม่มีคำว่า "บัตร") — ข้อตรวจรอบ b ควรจับที่ testid `trips-channels-fact-shop` ไม่ใช่ถ้อยคำ
- D3 ปุ่ม "ดาวน์โหลด QR" (PNG จาก dataURL ในเครื่อง) — ของเพิ่มเล็ก ๆ แทนป้าย A5 ที่ตัดไป · ไม่เอาก็ตัดได้
- D4 สินค้า TOUR อย่างเดียว (ข้อ 5.8)
- D5 ช่วงเปิดดู 7/30/90 วัน (≤ 92) ไม่มีตัวเลือกวันเอง — พอสำหรับใบนี้หรือไม่

## 7. วิธีเรนเดอร์
สคริปต์ใน `scratchpad/w3.2b-mock/` (ไม่ commit): `style.css` + `main.body.html` + `states.body.html` → `node build.mjs` (ฝัง CSS ลงไฟล์เดียว) → `node render.cjs` (playwright-core ในเครื่อง · chromium.launch() · 1440 dpr 2 · 390 มือถือ dpr 2)
