# wo-notes · TRIPS L1.5 รอบ b1 (ผู้สร้าง) — จอ 03ก หน้าจองเรือของลูกค้า + งานพ่วง w1.1 S-5 / XR-15 · 22 ธ.ค. 2569

ใบ `trips-briefs/L1.5.md` §2 §5 §7 · ภาพ + มติ 11 ข้อ `design-trips/03a-liveaboard-cabins.md` · กิ่ง `wip/trips-l1.5b1` ฐาน cf9c57c6c · ไม่มี migration · ไม่มีคีย์ค่าตั้งใหม่ · ไม่แตะ `src/lib/modules/**` ราคา ผัง ตัวนับ

## งานพ่วง
- **S-5**: `loadBookCheckout` ส่ง `brand` มากับ `PRICE_CHANGED` (`BookFail.brand?`) · หน้า `c/[basket]` ใช้ `r.brand` เลิกเรียก `resolveBookShop`/`bookBrandOf` เอง
- **XR-15**: `BookLineVM.discountSatang?` (ค่าบวก · เฉพาะ AGENT_DISCOUNT) จาก platform · จอใช้ `l.discountSatang ?? 0`

## VM เรือ (มติผู้คุมระหว่างรอบ 22 ธ.ค.)
- `BookLiveaboardVM` + `brand` `locale` `product {title summary itinerary includes meeting}` `tz` `cancelRows` · เนื้อหาอ่านด้วย ACTIVE + LIVEABOARD + ร้าน/หน่วยเดิม ช่องและตัวเลือกภาษา (`localize`) ชุดเดียวกับหน้าทัวร์ · `cancelRows` = `cancelRowsOf(cancelLadder)` ของใบเสนอที่ `laMapOf` คิดอยู่แล้ว · คิดใบเสนอไม่ได้/ยังไม่เลือกรอบ ⇒ `[]` จอซ่อน
- **ไม่ส่ง `product.slug`** ทั้งที่มติอนุญาต: หน้ามีจาก URL อยู่แล้ว และถ้าส่ง ข้อ S-3 ของ l1.5a2 (ปิด ≡ ถือ เทียบทั้ง VM ของสองสินค้า) จะแดงเพราะ slug ต่างกัน ⇒ ไม่ต้องเสนอ ORACLE-EDIT
- SQL ของ `loadBookLiveaboardVM` 48 → **49** (+1 = เนื้อหาสินค้า · ตราร้านไม่ผ่านตัวนับของชุดหรืออ่านจากแคช) ยังคงที่เมื่อเคบิน/ประเภท/รอบเพิ่ม (Q-1 Q-2 ของ l1.5a2 ไม่ได้ตรึงเลข)
