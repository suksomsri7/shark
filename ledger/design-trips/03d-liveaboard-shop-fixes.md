# 03ง · จอร้านเมื่อขายเรือ Liveaboard ออนไลน์ — L1.5 รอบ d · 23 ธ.ค. 2569

> ใบ `trips-briefs/L1.5-current.md` · ไฟล์: `03d-liveaboard-shop-fixes.html` (ไทย) `…-en.html` (อังกฤษ) · PNG `…-390.png` `…-1440.png` ทั้งสองภาษา · ไม่มี JS
> ภาพประกอบจาก HTML/CSS ของจอจริงของระบบ (องค์ประกอบและคลาสเดิมทั้งหมด เติมเฉพาะส่วนใหม่) จึงใช้เทียบ MOCKUP|RENDER ได้ตรง · ตัวเลขมาจากข้อมูลทดสอบ จอจริงรับจากบริการทุกตัว
> ถ่ายจอจริงมาเทียบ: รันข้อสอบด้วย `--shots <โฟลเดอร์>` ชื่อภาพ n1–n4 d1–d3 f1 h1–h3 c1–c2 ตรงกับฉากด้านล่าง

## 1. ฉาก
| # | ภาพถ่ายคู่ | ฉาก | ของใหม่ |
|---|---|---|---|
| ก.1 | n1-row | ตารางตัวเลือกของเรือที่ไม่มีคืน | บรรทัดเตือน + ปุ่ม "แก้จำนวนคืน" (ไม่ตัดบรรทัดบนมือถือ) |
| ก.2 | (แท็บเรือ) | คำเตือนในการ์ดเรือที่ผูก | รหัสใหม่ในรายการคำเตือนเดิม |
| ก.3 | n3-new | เพิ่มตัวเลือกของเรือ | ช่องจำนวนคืน (บังคับ) · นาทีไม่บังคับ |
| ก.4 | n2-dialog | แก้จำนวนคืน | กล่องเดียวกัน ไม่มีช่องชื่อ |
| ก.5 | n4-publish | เปิดขายไม่ผ่าน | ข้อความเหตุ (ที่แสดงข้อผิดเดิม) |
| ข.1 | d1-due | รับเงิน · มีงวด | บรรทัดงวด · ยอดตั้งต้น · ปุ่มรับทั้งหมด |
| ข.2 | d2-promptpay | พร้อมเพย์ก่อนกด QR | ยอดล็อก = ยอดงวด |
| ข.3 | d3-tour | ทัวร์ไม่มีงวด | **ไม่มีอะไรเปลี่ยน** |
| ค.1 | h1-online | ผังเตียงที่มี hold ลูกค้าเว็บ | ป้ายบนการ์ด/แผง · ผู้ถือ · คำอธิบาย · ไม่มีปุ่มไปยืนยัน/ต่ออายุ |
| ค.2 | h2-release | ก่อนปล่อยห้อง | กล่องเตือนแดง |
| ค.3 | h3-lost | กดถือชนลูกค้าเว็บ | ข้อผิดระดับหน้าคงอยู่ · มือถือเลื่อนให้เห็นเอง |
| ง.1 | f1-infant | ราคาเคบิน | คำเตือนทารก + ปุ่มตั้งฟรี |
| จ.1 | c1-cancel | ยกเลิกรอบ | กล่องนับที่ยังไม่จ่าย/กำลังถือ |
| จ.2 | c2-customer | หน้าลูกค้าหลังร้านยกเลิก (ยังไม่จ่าย) | แทนกล่อง "การจองนี้ถูกยกเลิกแล้ว" · ไม่มีก้อนจัดการ/ตารางยกเลิก |

## 2. ข้อความใหม่ (คีย์เดิมห้ามแก้ · ไม่มีชื่อแบรนด์)
| คีย์ | ไทย | อังกฤษ | ใช้ที่ |
|---|---|---|---|
| `trips:errors.NIGHTS_REQUIRED` | ยังเปิดขายไม่ได้ — ใส่จำนวนคืนที่ตัวเลือกก่อน เพราะทริปนี้มีรายการที่คิดต่อวันหรือต่อคืน | Not ready to sell — set the number of nights on the option first, because this trip has items charged per day or per night | ก.5 |
| `trips:options.nightsLabel` | จำนวนคืน | Nights on board | ก.1 ก.3 ก.4 |
| `trips:options.nightsHint` | ใช้คิดรายการที่คิดต่อวัน/ต่อคืน เช่น 4 คืน = 5 วัน | Used for items charged per day or per night, e.g. 4 nights = 5 days | ก.1 ก.3 ก.4 |
| `trips:options.nightsMissing` | ยังไม่ได้ใส่จำนวนคืน | Number of nights not set | ก.1 ก.3 ก.4 |
| `trips:options.editNights` | แก้จำนวนคืน | Edit nights | ก.1 ก.3 ก.4 |
| `trips:options.editTitle` | แก้จำนวนคืน · {name} | Edit nights · {name} | ก.1 ก.3 ก.4 |
| `trips:options.durationLvb` | ระยะเวลาทั้งทริป (นาที · ไม่บังคับ) | Whole trip length (minutes, optional) | ก.1 ก.3 ก.4 |
| `trips:options.durationLvbHint` | เว้นว่าง = จำนวนคืน × 24 ชม. นับจากเวลาออกเรือ | Leave blank = nights × 24 hours from departure | ก.1 ก.3 ก.4 |
| `trips:options.nightsClash` | จำนวนคืนกับระยะเวลาไม่ตรงกัน — แก้ให้ตรง หรือเว้นระยะเวลาว่างไว้ | The nights and the trip length do not match — correct one, or leave the length blank | ก.1 ก.3 ก.4 |
| `trips:lvb.warn.NIGHTS_MISSING` | {n} ตัวเลือกยังไม่ได้ใส่จำนวนคืน — รายการที่คิดต่อวัน/ต่อคืน (เช่น ค่าอุทยานต่อวัน) จะถูกคิดแค่วันเดียว ใส่ที่ตาราง "ตัวเลือก" ก่อนเปิดขาย | {n, plural, one {# option has} other {# options have}} no number of nights — items charged per day or night (e.g. daily park fee) are charged for one day only. Set it in the Options table before selling | ก.2 |
| `trips:lvb.price.infantFull` | {pax} จ่ายเต็มราคาเคบินเท่าผู้ใหญ่ | {pax}: charged the full cabin price, same as an adult | ง.1 |
| `trips:lvb.price.infantFullLong` | ช่อง "ทุกคน" ใช้กับประเภทที่ไม่กินเตียงด้วย: {list} · ถ้าไม่คิดเงิน กดปุ่มนี้ หรือใส่ราคาในคอลัมน์ของประเภทนั้น | The "Everyone" price also applies to travellers who do not use a berth: {list}. If they travel free, press the button, or enter a price in their own column | ง.1 |
| `trips:lvb.price.infantFree` | ตั้งเป็นฟรีทุกเคบิน | Make free in every cabin | ง.1 |
| `trips:bookings.pay.dueDeposit` | มัดจำที่ลูกค้าถูกแจ้งให้โอน | Deposit the customer was asked to transfer | ข |
| `trips:bookings.pay.dueDepositShop` | มัดจำที่ต้องรับตอนนี้ | Deposit due now | ข |
| `trips:bookings.pay.dueDepositLeft` | มัดจำที่ยังค้าง | Deposit still outstanding | ข |
| `trips:bookings.pay.dueNext` | งวดที่ต้องรับถัดไป | Next instalment due | ข |
| `trips:bookings.pay.all` | รับทั้งหมด ฿{due} | Take the full THB {due} | ข |
| `trips:lvb.berth.hold.online` | ลูกค้าจองผ่านเว็บ | Customer booking online | ค |
| `trips:lvb.berth.hold.onlineShort` | ลูกค้าเว็บ | Online customer | ค |
| `trips:lvb.berth.hold.onlineBy` | ลูกค้า (หน้าจองออนไลน์) | Customer (online booking page) | ค |
| `trips:lvb.berth.hold.onlineNote` | ลูกค้ากำลังกรอกข้อมูลจองเอง — รอลูกค้ายืนยัน หรือรอหมดเวลา · ยืนยันแทนจากผังนี้ไม่ได้ | The customer is filling in the booking — wait for them to confirm or for the hold to end. You cannot confirm it from this plan | ค |
| `trips:lvb.berth.hold.onlineBooked` | ลูกค้ายืนยันแล้ว รอชำระเงิน — รับเงินหรือยกเลิกที่หน้าการจอง | The customer has confirmed and is due to pay — take payment or cancel from Bookings | ค |
| `trips:lvb.berth.hold.onlineRelease` | ลูกค้ากำลังจองห้องนี้อยู่บนเว็บ ถ้าปล่อย ลูกค้าจะจองต่อไม่ได้และต้องเลือกเคบินใหม่ | A customer is booking this cabin online right now. If you release it, they cannot continue and must choose a cabin again | ค |
| `trips:depCancel.unpaid` | มีการจองที่ยังไม่จ่าย {n} รายการ — จะถูกยกเลิกทันที | {n, plural, one {# unpaid booking} other {# unpaid bookings}} will be cancelled immediately | จ.1 |
| `trips:depCancel.unpaidWhy` | ลูกค้าอาจเพิ่งโอนเงินมา ตรวจบัญชีและติดต่อลูกค้าก่อนยกเลิก | The customer may have just transferred money. Check your account and contact them before cancelling | จ.1 |
| `trips:depCancel.holding` | ลูกค้ากำลังถือที่ไว้อีก {n} รายการ (ยังไม่มีการจอง) — จะถูกปล่อย | {n, plural, one {# more hold} other {# more holds}} with no booking yet will be released | จ.1 |
| `book:res.shopCancel.noMoney` | ระบบยังไม่ได้รับเงินสำหรับการจองนี้ · ไม่ต้องโอนเงินแล้ว | No payment has been recorded for this booking. Please do not transfer any money now. | จ.2 |
| `book:res.shopCancel.paid` | ถ้าเพิ่งโอนเงินไป ติดต่อร้าน {contact} พร้อมรหัสการจอง {code} และหลักฐานการโอน | If you have just transferred money, contact the shop ({contact}) with booking code {code} and your transfer receipt | จ.2 |
| `book:res.shopCancel.paidNoContact` | ถ้าเพิ่งโอนเงินไป ติดต่อร้านพร้อมรหัสการจอง {code} และหลักฐานการโอน | If you have just transferred money, contact the shop with booking code {code} and your transfer receipt | จ.2 |

คีย์เดิมที่ใช้ซ้ำใน จ.2: `res.depCancel.title` `res.depCancel.kind.*` (book)

## 3. ข้อที่ตัดสินเอง (ผู้คุมแย้งได้)
1. ปุ่ม "รับทั้งหมด" อยู่ใต้ช่องยอด ไม่ใช่แถบล่าง — กันกดพลาดเป็นปุ่มยืนยัน
2. ป้าย hold ออนไลน์ใช้สีเน้นของร้าน (ไม่ใช่แดง) เพราะเป็นข้อมูล ไม่ใช่ปัญหา · คำเตือนตอนปล่อยจึงใช้แดง
3. จ.2 บอก "ไม่ต้องโอนเงินแล้ว" ก่อน แล้วจึงบอกทางของคนที่เพิ่งโอน · ไม่สัญญาว่าจะได้คืนเมื่อไร
