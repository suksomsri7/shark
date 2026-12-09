# 04b · ลิงก์ขายของเอเจนซี่ — ภาพร่างของ A1.8 รอบ b

ภาพ: `04b-agent-links.html` (จอร้าน ฉากหลัก) · `04b-agent-links-states.html` (ฉาก 1–10) · `04b-book-via-link.html` (หน้าจองสาธารณะ ก.1–ก.4 + ชิ้นส่วน ค) · PNG `…-1440.png` `…-390.png` ของแต่ละไฟล์ (scale 2)
ที่มา: ใบ `ledger/trips-briefs/A1.8.md` + มติผู้คุม รอบ 1 (L1–L6 + MINOR) · รอบ 2 · รอบ 3 (G1–G5) · โค้ดรอบ a: `agency/links.ts` `agency/links-core.ts` `trips/agency-link.ts` `trips/agency-link-core.ts` `platform/trips-book.ts` `platform/trips-public.ts` · คอมโพเนนต์จริง `components/book/Book{Shell,Product,Select,FlowParts,Checkout,Reservation}.tsx` · `components/trips/Bookings{Screen,Table}.tsx` · เปลือกจอร้าน/CSS = ภาพ `06b-shop-channels.html` (origin/wip/trips-w3.2) · ข้อความหน้าจองจริงจาก `src/messages/{th,en}/book.json`
ตัวอย่าง: ร้าน "อันดามันไดฟ์" (`andaman-dive`) · หน่วย "ทัวร์ภูเก็ต" · เอเจนซี่ ภูเก็ตทราเวลเดสก์ (PTD คอมฯ 15%) · Blue Planet Tours (คอมฯ 10%) · กะตะ ฮอลิเดย์ (ราคาเน็ต) · Sea Star Travel (ระงับ) · ต้นทาง `app.example` · รหัสลิงก์สุ่ม 22 ตัว `[A-Za-z0-9]` (เช่น `Xk7Qm2Rt9LpVa3Nw8Hc4Zd`) · ร้านเปิด A24 เพดาน 5% · ร้านตั้ง A23 "ยกเลิกแล้วไม่ดึงค่าคอมฯ คืน" (ปิด)

## 1. ตัวเลข (ใบ §5 ข · ตรวจแล้ว)
| ชิ้น | ค่า |
|---|---|
| ราคาปกติ 2 ผู้ใหญ่ราชา | 7,000.00 + ค่าอุทยาน 1,200.00 (เก็บแทน) = 8,200.00 |
| ส่วนลดลิงก์ 5% | d = min(7,000 × 5%, เพดาน 5% × 7,000, คอมฯ 1,050) = **350.00** ⇒ ลูกค้าจ่าย **7,850.00** |
| VAT ในยอด (ร้านจด VAT · รวมในราคา) | round(6,650 × 7/107) = **435.05** (ใบ 43,505 สตางค์) |
| ค่าคอมฯ ของการจองนี้ | 1,050 − 350 = **700.00** (ร้านไม่แสดงอัตราบนหน้าลูกค้า) |
| ราคาเปลี่ยน (ก.3) | ยอดตอนถือ 7,850.00 → ยอดใหม่ 8,200.00 — ดูข้อตัดสิน D1 |
| ผลของลิงก์ PTD วันเดินทาง 1–31 ธ.ค. 2569 | ลิงก์ราชา 5%: 0204 เดินทางแล้ว 700 · 0211 ไม่มาตามนัด จ่ายครบ 700 · 0219 ยกเลิก จ่ายครบ คืน 50% ⇒ 350 · 0226 ยกเลิก คืนเต็ม ⇒ 0 · 0233 จ่ายครบ 700 · 0240 มัดจำ 700 — ลิงก์ทั้งร้าน: 0236 ยืนยันรอจ่าย 1,050 |
| รวม | เปิดดู 214 + 57 = 271 · การจอง 5 (10 คน · ยกเลิกไม่นับ) · ส่วนลดที่ให้ 4 × 350 = 1,400.00 · **ถึงกำหนด 700 + 700 + 350 = 1,750.00** · **รอเดินทาง 700 + 700 + 1,050 = 2,450.00** |
| ฉาก 10 ยกเลิก 3 แบบ (G1) | ยังไม่จ่าย ⇒ 0 · ร้านเก็บมัดจำ 1,995 (30% ของ 6,650) ⇒ 700 × 1,995 / 6,650 = 210.00 · จ่ายครบคืน 50% ⇒ 350.00 · A23 เปิด ⇒ ทุกแบบ 0 |
| ใบแจ้งยอดเครดิต PTD (การ์ดแยก) | ST-6911-PTD-1 ฿86,121.15 (ตัวเลขชุด README ภาพ 13ง) |

## 2. โครงจอ
**จอร้าน `/app/u/<หน่วย>/trips/agents/links`** — แท็บ "เอเจนซี่" ของแถบหน่วย (วันนี้ `agents/page.tsx` = TripsNotYet A1.2) · แถบย่อย "ลิงก์ขาย" | "บัญชีและสัญญา (เร็ว ๆ นี้)" · หัวหน้า + ปุ่ม "+ สร้างลิงก์" · การ์ด 1 รายการลิงก์ (ตัวกรองเอเจนซี่ + ใช้ได้/ทั้งหมด · ตาราง 7 คอลัมน์ 1440 / การ์ดรายลิงก์ 390 · กล่อง "ควรรู้") · การ์ด 2 ผลของลิงก์ (เอเจนซี่ · ลิงก์ · ช่วงวันเดินทาง เดือนก่อน/เดือนนี้/เดือนหน้า · CSV · ป้ายดำ "ระบบยังไม่บันทึกการจ่ายค่าคอมฯ" · 5 ไทล์ · ตารางต่อลิงก์ | การ์ดใบแจ้งยอดเครดิตแยก "ไม่หักกลบ" · ตารางต่อการจอง ไม่มีชื่อลูกค้า)
**ฟอร์มสร้าง** = แผงขวา (1440) / เต็มจอ (390) — ฉาก 2
**หน้าจองสาธารณะ** — แถบเอเจนซี่อยู่ระหว่างหัวร้าน (BookShell header) กับ `<main>` · บรรทัดส่วนลดอยู่ใน `BookLines` ต่อจากบรรทัดสินค้า/เก็บแทน ก่อนยอดรวม (พื้นเทาอ่อน ยอดติดลบ) · ก.3 ใช้ `BookCheckoutStop` เดิม เพิ่มย่อหน้าเหตุ 1 ย่อหน้า · การจองของฉันเพิ่มบรรทัด "จองผ่าน …" ในหัวการจอง + ข้อความ "เลื่อนวัน/เปลี่ยนจำนวนเองไม่ได้"
**รายการจอง (ค)** — ตัวเลือกใหม่ในช่อง "ช่องทาง" + ป้าย "ลิงก์" + ชื่อเอเจนซี่ใต้ชื่อลูกค้า (ตาราง md+ และการ์ดมือถือ)

## 3. data-testid ที่เสนอ
| testid | อะไร | เงื่อนไข |
|---|---|---|
| `trips-agent-links` | รากของจอ | ผ่าน tripsPageGate + อ่านได้ (`agency.account.view` หรือ `agency.link.manage`) |
| `trips-agent-links-subnav` | แถบย่อย ลิงก์ขาย / บัญชีและสัญญา | |
| `trips-agent-links-create` | ปุ่มสร้าง | `canManage` |
| `trips-agent-links-list` / `-table` / `-cards` | การ์ดรายการ / ตาราง 1440 / การ์ด 390 | มีลิงก์ |
| `trips-agent-links-filter-agent` / `-filter-status` | ตัวกรองเอเจนซี่ / ใช้ได้-ทั้งหมด | |
| `trips-agent-link-row` (+`data-status` = ACTIVE · EXPIRED · REVOKED · SUSPENDED · `data-net`) | แถวลิงก์ | |
| `trips-agent-link-url` / `-copy` / `-results` / `-revoke` | URL เต็ม / คัดลอก / ดูผล / เพิกถอน | คัดลอกเฉพาะ ACTIVE/NET · เพิกถอนเมื่อ `canManage` และยังไม่เพิกถอน (รวม EXPIRED? ดู D7) |
| `trips-agent-link-net` | "ขายราคาปลีก ไม่มีค่าคอมฯ" | บัญชีโหมด NET/MARKUP |
| `trips-agent-links-empty` / `-no-agents` | สถานะว่าง / ไม่มีบัญชีเอเจนซี่ | |
| `trips-agent-link-form` (+ `-agent` `-scope` `-product` `-discount` `-sales` `-brand` `-expiry` `-submit`) | ฟอร์มสร้าง | `canManage` |
| `trips-agent-link-form-error` | ข้อผิดพลาด (role=alert) | |
| `trips-agent-link-form-net-warning` | คำเตือนราคาเน็ต | บัญชีที่เลือกเป็น NET/MARKUP |
| `trips-agent-link-form-discount-off` | ช่องส่วนลดปิด | A24 ปิด หรือ NET |
| `trips-agent-link-form-unit-required` | "ทั้งร้าน" ปิดสำหรับผู้ถูกจำกัดหน่วย | ไม่ unrestricted |
| `trips-agent-link-created` | ผลหลังสร้าง | |
| `trips-agent-link-revoke-dialog` / `-revoke-confirm` | กล่องยืนยันเพิกถอน | |
| `trips-agent-links-readonly-badge` / `-scope-note` | ป้ายดูอย่างเดียว / "แสดงเฉพาะเอเจนซี่ในหน่วยที่คุณดูแล" | ไม่มี `agency.link.manage` / ถูกจำกัดหน่วย |
| `trips-agent-links-results` (+ `-agent` `-link` `-range` `-csv`) | การ์ดผล + ตัวเลือก | |
| `trips-agent-links-results-unpaid-note` | ป้าย "ระบบยังไม่บันทึกการจ่ายค่าคอมฯ …" | เสมอ (จนกว่า A1.7) |
| `trips-agent-links-results-views` `-bookings` `-discount` `-due` `-awaiting` | 5 ไทล์ | |
| `trips-agent-links-results-perlink` / `-rows` / `-table` / `trips-agent-links-result-row` (+`data-bucket` DUE · AWAITING · NONE) | ตารางต่อลิงก์ / ต่อการจอง | |
| `trips-agent-links-results-statement` | การ์ดใบแจ้งยอดเครดิตแยก "ไม่หักกลบ" | เอเจนซี่มีใบแจ้งยอด A1.6 (ยอด ≠ 0 หรือมีใบ) |
| `trips-agent-links-results-cancelled` | (ฉากภาพเท่านั้น) | |
| `book-agent-bar` / `book-agent-name` | แถบ "จองผ่าน …" | ลิงก์ใช้ได้ ∧ `showBrand` (หน้าร้าน/หน้าทริปจากตัวแก้ · หน้ายืนยันจากตะกร้า) |
| `book-agent-discount` (`data-kind="AGENT_DISCOUNT"`) | บรรทัดส่วนลดใน BookLines | `agentDiscountSatang > 0` |
| `book-vat-amount` | "(ภาษีมูลค่าเพิ่มในยอดนี้ ฿…)" | ดู D4 |
| `book-price-changed` (เดิม) + `book-price-changed-link` | ย่อหน้าเหตุ "ส่วนลดจากลิงก์ … ใช้ไม่ได้แล้ว" | PRICE_CHANGED ที่มาจาก LINK_INVALID |
| `book-rehold` (เดิม) | ปุ่มถือใหม่ | |
| `book-res-agent` | "จองผ่าน …" ในหัวการจองของฉัน | การจองมี `linkId` ∧ ลิงก์ตั้ง `showBrand` |
| `book-res-link-nochange` | "เลื่อนวัน/เปลี่ยนจำนวนเองไม่ได้ — ติดต่อร้าน" | การจองมี `linkId` |
| `trips-bk-filter-channel` (เดิม · ค่าใหม่ `link`) / `trips-bk-link-badge` | ตัวเลือก + ป้าย "ลิงก์" บนแถว/การ์ด | การจองมี `linkId` |

## 4. คีย์ i18n (ไทย / อังกฤษ)
**ร้าน — `src/messages/{th,en}/trips.json` ใต้ `agentLinks`**
| คีย์ | ไทย | English |
|---|---|---|
| `nav.links` / `nav.accounts` | ลิงก์ขาย / บัญชีและสัญญา | Sales links / Accounts & contracts |
| `title` / `subtitle` | ลิงก์ขายของเอเจนซี่ / ทำลิงก์ให้เอเจนซี่ส่งต่อลูกค้า — ลูกค้าจองและจ่ายเงินให้ร้านโดยตรง แล้วร้านจ่ายค่าคอมฯ ให้เอเจนซี่ภายหลัง | Agent sales links / Make links for agents to share — customers book and pay the shop directly, and the shop pays the agent's commission later |
| `create` / `createFirst` | + สร้างลิงก์ / + สร้างลิงก์แรก | + New link / + Create the first link |
| `list.title` / `list.count` | ลิงก์ทั้งหมด / {n} ลิงก์ · ใช้ได้ {active} | All links / {n} links · {active} active |
| `filter.allAgents` / `filter.active` / `filter.all` | ทุกเอเจนซี่ / ใช้ได้ / ทั้งหมด | All agents / Active / All |
| `col.agent` `col.scope` `col.discount` `col.expires` `col.status` `col.link` `col.actions` | เอเจนซี่ · ใช้กับ · ส่วนลด · หมดอายุ · สถานะ · ลิงก์ · จัดการ | Agent · Applies to · Discount · Expires · Status · Link · Actions |
| `agentLine` | {code} · คอมฯ {pct}% / {code} · ราคาเน็ต | {code} · {pct}% commission / {code} · net rates |
| `brandOn` / `brandOff` | แสดงชื่อบนหน้าจอง / ไม่แสดงชื่อ | Name shown on booking page / Name hidden |
| `scope.shop` `scope.unit` `scope.product` | ทั้งร้าน (ทุกทริป) / หน่วย {unit} / ทริป {product} | Whole shop (all trips) / Unit {unit} / Trip {product} |
| `created` / `revokedBy` | สร้าง {date} · {name} / {date} · {name} | Created {date} · {name} / {date} · {name} |
| `status.ACTIVE` `EXPIRED` `REVOKED` `SUSPENDED` | ใช้ได้ · หมดอายุ · เพิกถอนแล้ว · เอเจนซี่ระงับ | Active · Expired · Revoked · Agent suspended |
| `status.expiredHelp` / `status.suspendedHelp` / `netHelp` | ลูกค้าที่เปิดลิงก์นี้จองได้ราคาปกติ / ใช้ไม่ได้จนกว่าบัญชีเอเจนซี่จะกลับมาใช้งาน / ขายราคาปลีก ไม่มีค่าคอมฯ | Customers opening this link book at the normal price / Not usable until the agent account is active again / Sells at retail price, no commission |
| `copy` / `copied` / `results` / `revoke` | คัดลอก / คัดลอกแล้ว / ดูผล / เพิกถอน | Copy / Copied / Results / Revoke |
| `note.inactive` | ลิงก์ที่หมดอายุ เพิกถอน หรือเอเจนซี่ถูกระงับ — ลูกค้าที่เปิดยังจองได้ตามปกติในราคาปกติ ไม่มีส่วนลด และไม่นับให้เอเจนซี่ · การจองที่ทำไปแล้วไม่เปลี่ยน | Expired, revoked or suspended-agent links still let customers book at the normal price, with no discount and no credit to the agent · Existing bookings don't change |
| `empty.title` / `empty.body` | ยังไม่มีลิงก์ขาย / สร้างลิงก์ให้เอเจนซี่ส่งต่อลูกค้า ลูกค้าจองและจ่ายเงินให้ร้านโดยตรง ร้านเห็นยอดเปิดดู ยอดจอง และค่าคอมฯ ของแต่ละลิงก์ที่นี่ | No sales links yet / Make a link for an agent to share. Customers book and pay the shop directly, and you'll see views, bookings and commission per link here |
| `empty.noAgents` / `empty.noAgentsBody` | ยังไม่มีเอเจนซี่ที่ทำลิงก์ได้ / ต้องมีบัญชีเอเจนซี่ที่ใช้งานอยู่ก่อน — เพิ่มเอเจนซี่ได้ที่ เอเจนซี่ › บัญชีและสัญญา | No agents to make links for / You need an active agent account first — add one under Agents › Accounts & contracts |
| `form.title` / `form.agent` / `form.scope` | สร้างลิงก์ขาย / เอเจนซี่ / ใช้กับ | New sales link / Agent / Applies to |
| `form.scopeShopHelp` `form.scopeUnitHelp` `form.scopeProductHelp` | ลิงก์หน้าแรกของร้าน ลูกค้าเลือกทริปเอง / ทุกทริปของหน่วยนี้ / ลิงก์ตรงไปหน้าทริปที่เลือก | Links to the shop page; customers pick the trip / All trips in this unit / Goes straight to the chosen trip |
| `form.discount` / `form.discountUnit` / `form.discountHelp` | ส่วนลดให้ลูกค้า (หักจากค่าคอมฯ ของเอเจนซี่) / % ของราคาขาย / ไม่เกิน {cap}% ของราคาขาย และไม่เกินค่าคอมฯ · เว้นว่าง = ไม่มีส่วนลด · ลูกค้าเลือกหรือแก้ไม่ได้ | Customer discount (taken from the agent's commission) / % of the selling price / Up to {cap}% of the selling price and never more than the commission · Leave empty for no discount · Customers can't choose or change it |
| `form.discountOff` | ร้านยังไม่เปิดให้เอเจนซี่ลดราคาลูกค้าจากค่าคอมฯ — เปิดได้ที่ ตั้งค่า › เอเจนซี่ › | Agent discounts from commission are turned off for this shop — turn them on in Settings › Agents › |
| `form.sales` / `form.salesHelp` | พนักงานขายของเอเจนซี่ (ไม่บังคับ) / ใช้แยกยอดว่าใครในเอเจนซี่ขายได้ | Agent salesperson (optional) / Tracks who at the agency made the sale |
| `form.brand` / `form.brandHelp` | แสดงชื่อเอเจนซี่บนหน้าจอง / ลูกค้าเห็นแถบ "จองผ่าน {agent}" และบรรทัด "ส่วนลดจาก {agent}" · ไม่แสดงอัตราค่าคอมฯ | Show the agent's name on the booking page / Customers see "Booking via {agent}" and "Discount from {agent}" · The commission rate is never shown |
| `form.expiry` / `form.expiryDays` / `form.expiryHelp` / `form.noExpiry` | หมดอายุ / ({days} วันตามค่าตั้งร้าน) / เปลี่ยนจำนวนวันได้ที่ ตั้งค่า › เอเจนซี่ › อายุลิงก์ขาย · เพิกถอนก่อนหมดอายุได้ทุกเมื่อ / ไม่หมดอายุ | Expires / ({days} days, shop setting) / Change the number of days in Settings › Agents › Sales link lifetime · You can revoke any time before then / Never expires |
| `form.payNote` | ลูกค้าที่มาทางลิงก์นี้จ่ายเงินให้ร้านโดยตรง ไม่ใช้วงเงินของเอเจนซี่ · ร้านจ่ายค่าคอมฯ ให้เอเจนซี่หลังลูกค้าเดินทาง | Customers from this link pay the shop directly, not using the agent's credit · The shop pays the agent's commission after the trip |
| `form.netWarning` / `form.netWarningBody` | ลิงก์นี้จะขายราคาปลีกปกติ ไม่มีค่าคอมฯ และไม่มีส่วนลด / เอเจนซี่นี้ซื้อในราคาเน็ต ลูกค้าที่มาทางลิงก์จึงจองแบบลูกค้าตรง · ร้านยังเห็นยอดเปิดดูของลิงก์ | This link will sell at the normal retail price, with no commission and no discount / This agent buys at net rates, so customers from the link book as direct customers · You'll still see the link's views |
| `form.shopScopeLocked` | คุณดูแลเฉพาะบางหน่วย จึงทำลิงก์ทั้งร้านไม่ได้ | You manage only some units, so you can't make a whole-shop link |
| `form.cancel` / `form.submit` | ยกเลิก / สร้างลิงก์ | Cancel / Create link |
| `err.LINK_DISCOUNT_OVER_CAP` | ส่วนลดเกินเพดานของร้าน — ตั้งได้ไม่เกิน {cap}% ของราคาขาย | The discount is above the shop's limit — set {cap}% of the selling price or less |
| `err.capHelp` | ร้านเปลี่ยนเพดานได้ที่ ตั้งค่า › เอเจนซี่ › ส่วนลดจากคอมฯ · ถ้าร้านลดเพดานภายหลัง ลิงก์เดิมยังใช้ได้แต่ส่วนลดจะถูกตัดเหลือเท่าเพดานใหม่ | Change the limit in Settings › Agents › Discount from commission · If you lower it later, existing links keep working with the discount cut down to the new limit |
| `err.UNIT_REQUIRED` | เลือกหน่วยหรือทริปที่จะใช้ลิงก์นี้ | Choose the unit or trip for this link |
| `err.ACCOUNT_NOT_IN_UNIT` | เอเจนซี่นี้ไม่ได้รับขายทริปของหน่วยนี้ — เลือกหน่วยอื่นหรือแก้สัญญาเอเจนซี่ | This agent doesn't sell this unit's trips — choose another unit or update the agent's contract |
| `err.ACCOUNT_NOT_ACTIVE` | บัญชีเอเจนซี่นี้ยังใช้งานไม่ได้ — ทำลิงก์ได้เมื่อบัญชีใช้งานอยู่ | This agent account isn't active — you can make links once it is |
| `err.STATE_CONFLICT` | มีคนแก้ลิงก์นี้ไปแล้ว — โหลดหน้าใหม่แล้วลองอีกครั้ง | Someone else changed this link — reload and try again |
| `err.BUSY` / `err.FORBIDDEN` / `err.NOT_FOUND` / `err.IDEMPOTENCY_CONFLICT` | ระบบไม่ว่างชั่วคราว — ลองอีกครั้ง / คุณไม่มีสิทธิ์จัดการลิงก์ขาย / ไม่พบเอเจนซี่ หน่วย หรือทริปนี้ / ฟอร์มนี้ถูกส่งไปแล้วด้วยข้อมูลอื่น — โหลดหน้าใหม่ | The system is busy — try again / You don't have permission to manage sales links / That agent, unit or trip wasn't found / This form was already sent with different details — reload |
| `created.title` / `created.help` / `created.another` / `created.done` | สร้างลิงก์แล้ว / ส่งลิงก์นี้ให้เอเจนซี่ — เอเจนซี่ส่งต่อลูกค้าในแชท ใส่ในเว็บ หรือทำ QR เองได้ · ลิงก์นี้ใช้ได้กับ{scope}เท่านั้น / สร้างอีกลิงก์ / เสร็จ | Link created / Send this link to the agent — they can share it in chat, on a website or as a QR code · It only works for {scope} / Make another / Done |
| `revoke.title` / `revoke.keep` / `revoke.new` / `revoke.inflight` / `revoke.final` | เพิกถอนลิงก์นี้? / **การจองที่ทำไปแล้วไม่เปลี่ยน** — ส่วนลดและค่าคอมฯ ของการจองเหล่านั้นยังมีผลตามเดิม / ลูกค้าที่เปิดลิงก์หลังจากนี้จองได้ราคาปกติ ไม่มีส่วนลด และไม่นับให้เอเจนซี่ / ลูกค้าที่กำลังกรอกข้อมูลอยู่จะเห็นราคาใหม่ก่อนยืนยัน / เพิกถอนแล้วเปิดกลับไม่ได้ ต้องสร้างลิงก์ใหม่ | Revoke this link? / **Bookings already made don't change** — their discount and commission stay as they are / Anyone opening the link from now books at the normal price, with no discount and no credit to the agent / Customers filling in their details will see the new price before confirming / A revoked link can't be turned back on — make a new one |
| `revoke.cancel` / `revoke.confirm` | ไม่เพิกถอน / เพิกถอนลิงก์ | Keep link / Revoke link |
| `readonly` / `scopeNote` | ดูอย่างเดียว / แสดงเฉพาะเอเจนซี่ที่ขายในหน่วยที่คุณดูแล ({units}) | View only / Showing only agents that sell in the units you manage ({units}) |
| `res.title` / `res.allLinks` / `res.range.prev` `this` `next` / `res.rangeText` / `res.csv` | ผลของลิงก์ / ทุกลิงก์ของเอเจนซี่นี้ ({n}) / เดือนก่อน · เดือนนี้ · เดือนหน้า / วันเดินทาง {from}–{to} / ส่งออก CSV | Link results / All this agent's links ({n}) / Last month · This month · Next month / Travel dates {from}–{to} / Export CSV |
| `res.unpaid` / `res.unpaidBody` | ระบบยังไม่บันทึกการจ่ายค่าคอมฯ — จ่ายเองนอกระบบแล้วจดไว้ / จ่ายเฉพาะยอด "ถึงกำหนดจ่าย" (เดินทางแล้ว) · ใช้ไฟล์ CSV เป็นรายการอ้างอิง · ยอดค่าคอมฯ เป็นยอดก่อนหักภาษี ณ ที่จ่าย | Commission payments aren't recorded in the system yet — pay outside the system and keep your own record / Pay only the "due" amount (trips already taken) · Use the CSV as your list · Amounts are before withholding tax |
| `res.views` `res.viewsUnit` `res.bookings` `res.pax` `res.discount` `res.discountHelp` `res.due` `res.dueHelp` `res.awaiting` `res.awaitingHelp` | เปิดดูหน้าจอง · ครั้ง · การจอง · {n} คน · ส่วนลดที่ให้ลูกค้า · หักจากค่าคอมฯ ของเอเจนซี่ · ค่าคอมฯ ถึงกำหนดจ่าย · จาก {n} การจอง · ค่าคอมฯ รอเดินทาง · ยังไม่ต้องจ่าย | Booking page views · times · Bookings · {n} people · Discount given · Taken from the agent's commission · Commission due · From {n} bookings · Commission awaiting travel · Not payable yet |
| `res.perLink` / `res.rows` / `col.*` | แยกตามลิงก์ / การจองผ่านลิงก์ (ไม่แสดงชื่อลูกค้า) / เลขการจอง · ลิงก์ · วันเดินทาง · ยอดขาย · ส่วนลด · ค่าคอมฯ · สถานะการจอง · เปิดดู · จอง (คน) · ถึงกำหนด · รอเดินทาง | By link / Bookings via links (no customer names) / Booking · Link · Travel date · Sale · Discount · Commission · Booking status · Views · Bookings (people) · Due · Awaiting |
| `res.bucket.DUE` `AWAITING` `NONE` | ถึงกำหนด · รอเดินทาง · ไม่มีค่าคอมฯ | Due · Awaiting travel · No commission |
| `res.status.*` (ป้ายสถานะการจอง — ใช้ `bookings.status.*` เดิม) + `res.cancelKept` `res.cancelRefundFull` `res.cancelUnpaid` `res.noShowPaid` | ยกเลิกแล้ว · ร้านเก็บค่ายกเลิก {pct}% · ค่าคอมฯ ยังมีผลตามส่วน / คืนเงินเต็มจำนวน / ลูกค้ายังไม่ได้จ่าย / จ่ายครบแล้ว | Cancelled · shop kept {pct}% · commission applies pro rata / Refunded in full / Customer hadn't paid / Paid in full |
| `res.footnote` | ยอดขาย = ยอดที่ลูกค้าจ่ายร้าน (รวมค่าอุทยานที่เก็บแทน) · ค่าคอมฯ = ค่าคอมฯ ที่มีผลตามสถานะการจองตอนนี้ · การจองที่ยกเลิกแล้วแต่ร้านเก็บเงินไว้บางส่วน ค่าคอมฯ ยังมีผลตามส่วนและนับเป็น "ถึงกำหนด" · นับจองเฉพาะการจองที่ยังมีผล | Sale = what the customer pays the shop (including fees collected for others) · Commission = what currently applies given the booking status · Cancelled bookings where the shop kept some money still carry pro-rata commission, counted as "due" · Bookings counted only while active |
| `res.statement` `res.statementSub` `res.statementOwed` `res.noNetting` `res.noNettingBody` `res.statementLink` | ใบแจ้งยอดเครดิตของเอเจนซี่นี้ · การจองที่เอเจนซี่จองให้และเก็บเงินลูกค้าเอง · เอเจนซี่ค้างส่งร้าน · ใบ {no} · ไม่หักกลบกับค่าคอมฯ ของลิงก์ · ค่าคอมฯ จากลิงก์ ร้านจ่ายให้เอเจนซี่แยกต่างหาก · ยอดนี้เอเจนซี่ส่งร้านตามใบแจ้งยอดตามปกติ · ดูใบแจ้งยอด › | This agent's credit statement · Bookings the agent made and collected payment for · Owed to the shop · Statement {no} · Not offset against link commission · Link commission is paid to the agent separately · The agent pays this statement as usual · View statement › |
| `bookings.filter.link` (ใหม่) / `bookings.filter.agent` (เสนอเปลี่ยนข้อความ) / `bookings.row.linkBadge` | ผ่านลิงก์เอเจนซี่ / เอเจนซี่จองให้ / ลิงก์ | Via agent link / Booked by agent / Link |

**หน้าจอง — `src/messages/{th,en}/book.json`**
| คีย์ | ไทย | English |
|---|---|---|
| `agent.bar` | จองผ่าน {agent} | Booking via {agent} |
| `agent.seller` | ร้าน{shop}เป็นผู้ขายและรับเงิน | {shop} is the seller and receives your payment |
| `summary.agentDiscount` | ส่วนลดจาก {agent} | Discount from {agent} |
| `summary.agentDiscountAnon` | ส่วนลดพิเศษ | Special discount |
| `summary.vatAmount` (D4) | (ภาษีมูลค่าเพิ่มในยอดนี้ {amount}) | (includes VAT of {amount}) |
| `priceChanged.linkBody` | ส่วนลดจากลิงก์ที่คุณเปิดมาใช้ไม่ได้แล้ว ราคาด้านล่างเป็นราคาปกติของร้าน ตรวจยอดใหม่ แล้วกดปุ่มด้านล่างถ้าต้องการจองต่อ | The discount from the link you opened is no longer available, so the price below is the shop's normal price. Check the new total and continue below if you'd like to book |
| `priceChanged.noCharge` | ยังไม่มีการเก็บเงิน · ไม่ต้องการจองต่อ ปิดหน้านี้ได้เลย | You haven't been charged · If you don't want to continue, just close this page |
| `res.agent` | จองผ่าน {agent} | Booked via {agent} |
| `self.manage.linkNoChange` | การจองนี้เลื่อนวันหรือเปลี่ยนจำนวนคนเองไม่ได้ — ติดต่อร้าน | This booking can't be moved or resized online — please contact the shop |
คีย์เดิมที่ใช้ตามเดิม: `priceChanged.title/old/new/rehold` · `summary.total/passThrough` · `price.vat.*` · `price.passThrough` · `checkout.*` · `shop.*`

## 5. ต่างจากภาพ 04 (ส่วน ง) เพราะอะไร
| ภาพ 04ง | 04b | เหตุ |
|---|---|---|
| มุมพอร์ทัลเอเจนซี่ ("ลิงก์ขายของฉัน") | มุมร้าน `trips/agents/links` ร้านสร้างแทนเอเจนซี่ | OQ151 · พอร์ทัล = A2.1 |
| `shark.in.th/b/…/raya-daytrip?a=PTD` | `app.example/book/andaman-dive/t/raya-daytrip?a=<22 ตัวสุ่ม>` | OQ150 · CC L-1 · ห้ามโดเมนจริงในภาพ |
| สลับ "ทริปนี้/ทั้งร้าน" | สามขอบเขต ทั้งร้าน/หน่วย/ทริป | ใบ §3.1 `unitId?` `productId?` |
| ส่วนลด "สูงสุด 5%" ติ๊กเปิด | ตั้ง % ต่อ ลิงก์ ไม่เกินเพดาน A24 (% ของราคาขาย และไม่เกินคอมฯ) · ปิดเมื่อ A24 ปิด/ราคาเน็ต | L6 · OE-4 · L1 |
| "ส่งเข้า LINE" | ไม่มี (คัดลอกอย่างเดียว) | QR/แชร์ = W3.2 · ไม่อยู่ในใบ |
| ผล 30 วัน "คอมมิชชัน ฿21,525.00" | แยก **ถึงกำหนดจ่าย** / **รอเดินทาง** ตามวันเดินทาง + ป้าย "ยังไม่บันทึกการจ่าย" + CSV | L5 · ข้อขัด (7) |
| "ฉันรับคอมมิชชันตอนสิ้นงวด" | การ์ดใบแจ้งยอดแยก + "ไม่หักกลบ" | มติรอบ 1 (PAYOUT ไม่ลงสมุด) |
| ไม่มีหน้าลูกค้า | แถบ "จองผ่าน" + บรรทัดส่วนลด + ราคาเปลี่ยน | ใบ §2 รอบ b |

## 6. ที่บริการ/VM รอบ a ยังไม่มี แต่จอต้องใช้ (ผู้สร้างรอบ b เพิ่ม)
1. **VM ของจอลิงก์** (`loadAgentLinksVM` หรือขยาย `listAgentLinks`): ชื่อ/รหัส/สถานะ/โหมดราคา (COMMISSION_% / NET) ของบัญชี · ชื่อหน่วย · ชื่อทริป + slug · URL เต็ม (`appOrigin()` + `bookHref(shop, productSlug)` + `?a=`) · สถานะที่คำนวณแล้ว (ACTIVE/EXPIRED/REVOKED/SUSPENDED — ลำดับ: REVOKED > SUSPENDED > EXPIRED) · ชื่อผู้สร้าง/ผู้เพิกถอน · `canManage` · `unrestricted` + ชื่อหน่วยที่เห็น · อัตราคอมฯ ต่อบัญชี (บรรทัด "คอมฯ 15%") — `AgentLinkDTO` วันนี้มีแค่ id
2. **ข้อมูลฟอร์มสร้าง**: รายการบัญชีที่ทำลิงก์ได้ (ACTIVE/PENDING/SUSPENDED ตาม `ACCOUNT_LINKABLE`) + `hasNetRates` ต่อบัญชี **ก่อนสร้าง** (วันนี้ได้คำเตือนหลังสร้างเท่านั้น `warnings: ["LINK_NET_RATE_NOT_USED"]`) · ค่า A24 (`enabled` `capPct`) และ A38 (วัน) ที่ resolve ตามบัญชี/หน่วย · รายชื่อผู้ใช้ของเอเจนซี่ (`AgentUser`) สำหรับ `salesUserId` · ทริป/หน่วยที่ผู้ใช้เข้าได้
3. **หน่วยจากฟอร์ม % → bp**: ช่องกรอก % (ทศนิยม 2 ตำแหน่ง) × 100 = `discountBp` · เพดานแสดง = `capPct`
4. **`linkResults`**: ไม่มี `views` ต่อช่วงที่ตรงความหมาย (views นับตาม `TripLinkStat.day` = วันเปิด แต่การจองนับตาม `travelDate`) — ดู D3 · ไม่มีชื่อทริป/ลิงก์ในแถว (มีแค่ `linkId`) · ไม่มีเหตุของการยกเลิก (เก็บไว้กี่ % / ยังไม่จ่าย) สำหรับคำอธิบายใต้สถานะ — ต้องเพิ่ม `keptPct` หรือ `receivedNonPt/refundedNonPt` ในแถว · ไม่มีจำนวนการจองต่อช่อง (ไทล์ "จาก 3 การจอง")
5. **ใบแจ้งยอดเครดิตในการ์ดผล**: ต้องอ่านยอดค้าง/ใบล่าสุดของบัญชีจาก A1.6 (`agent-statement*` — ไฟล์ต้องห้ามของ A1.8 · อ่านผ่าน facade ได้)
6. **หน้าจองสาธารณะ**: `BookLinkResolver` คืน `showBrand` แต่ **ไม่คืนชื่อเอเจนซี่** · `BookProductVM`/`BookShopVM`/`BookCheckoutVM`/`BookReservationVM` ไม่มีช่อง `agent: {name, showBrand} | null` · `lineVMs()` (`trips-book.ts:476`) **ไม่สร้างบรรทัดส่วนลด** — ถ้าบรรทัดใน snapshot เป็นยอดก่อนลด เมื่อ `agentDiscountSatang > 0` ผลรวมบรรทัด > payable ⇒ คืน null (สรุปราคาหาย · ผู้สร้างตรวจกับฟิกซ์เจอร์ §5 ข) ต้องเพิ่ม `BookLineVM.kind = "AGENT_DISCOUNT"` ยอดติดลบ · หน้ายืนยัน/การจองต้องอ่าน `showBrand`+ชื่อจากตะกร้า/`linkId` ของการจอง (ไม่ใช่ URL — L2)
7. **ราคาเปลี่ยนเพราะลิงก์**: `confirmBookHold` คืน `PRICE_CHANGED` โดยไม่บอกว่าเป็นเพราะลิงก์ ⇒ เพิ่ม `details.reason = "LINK"` (หรือธงใน state ของหน้า) เพื่อแสดง `priceChanged.linkBody` · ไม่มีธง ⇒ ข้อความเดิม
8. **การจองของฉัน**: ธง `linkBooking` + ชื่อเอเจนซี่ (ถ้า showBrand) · ธงห้ามเปลี่ยน (`LINK_BOOKING_CHANGE`) สำหรับข้อความ
9. **รายการจอง (m-6)**: ค่า `ch=link` ในตัวโหลด + `linkId`/ชื่อเอเจนซี่ (ผ่าน `attributedAgentOf`) ในแถว · `ch=direct` ต้องเพิ่ม `AND "linkId" IS NULL` — **อยู่ใน `booking-screens.ts` และ `report-core.ts` ซึ่งเป็นไฟล์ต้องห้ามของใบ §6** ⇒ D6
10. **อีเมลยืนยัน**: บรรทัดส่วนลดเดียวกัน (ข้อตรวจรอบ b) — `notify*.ts` ต้องห้ามเช่นกัน ⇒ D6
11. **CSV**: หัวคอลัมน์อังกฤษ/สตางค์ (`linkResultsCsv`) — จอไม่แปลง · ชื่อไฟล์ `agent-link-results_<from>_<to>.csv` ตามเดิม

## 7. จุดที่ต้องให้ผู้คุมตัดสิน
- **D1 ยอดในฉากราคาเปลี่ยน**: คำสั่งให้ใช้ 7,500 → 8,200 แต่ 7,500 = ส่วนลด 700 (10%) เกินเพดาน 5% ของตัวอย่างเดียวกัน (§5 ข) ⇒ ภาพใช้ **7,850 → 8,200** ให้ต่อเนื่องกับหน้าก่อนหน้า · ถ้าต้องการ 7,500 ต้องเปลี่ยนตัวอย่างเป็นเพดาน 10%
- **D2 ป้ายส่วนลดเมื่อไม่แสดงชื่อ**: "ส่วนลดพิเศษ" (ภาพ) หรือ "ส่วนลดจากตัวแทน" (ถ้อยคำใบ §2 — บอกเป็นนัยว่ามีตัวแทน)
- **D3 ช่วงของผล**: การจอง/ค่าคอมฯ ตามวันเดินทาง (L5) แต่ "เปิดดู" ตามวันที่เปิด — ภาพแสดงคู่กันภายใต้ป้าย "วันเดินทาง …" ⇒ (ก) ไทล์เปิดดูมีป้ายย่อย "เปิดใน 30 วันล่าสุด" แยก หรือ (ข) ใช้ช่วงเดียวกันกับ `day` (ตามโค้ดวันนี้ · ความหมายต่างกัน)
- **D4 บรรทัด VAT บนหน้าลูกค้า**: จอจริงแสดงแค่ "รวมภาษีมูลค่าเพิ่มแล้ว" ไม่บอกยอด · ภาพเสนอ "(ภาษีมูลค่าเพิ่มในยอดนี้ ฿435.05)" เพราะส่วนลดเปลี่ยนฐาน VAT (⚖️1) — รับหรือตัดออก (ใบกำกับมีบรรทัดอยู่แล้ว)
- **D5 วันหมดอายุ**: บริการไม่มีช่องกำหนดเอง (ใช้ A38) ⇒ ภาพแสดงแบบอ่านอย่างเดียว · ถ้าต้องให้เลือกวันได้ต้องเพิ่ม `expiresAt?` ใน `createAgentLink`
- **D6 ไฟล์ต้องห้ามที่ m-6/อีเมลต้องแตะ**: `booking-screens.ts` (ตัวกรอง) · `report-core.ts` (รายงานช่องทาง) · `notify*.ts` (อีเมล) อยู่ในรายการห้ามแตะของ §6 — อนุญาต hunk เฉพาะ หรือย้ายไปใบอื่น
- **D7 เพิกถอนลิงก์ที่หมดอายุ/เอเจนซี่ระงับ**: ภาพ = เพิกถอนได้เมื่อระงับ (กันกลับมาใช้ได้เองเมื่อบัญชี ACTIVE) · หมดอายุไม่มีปุ่ม (ไม่มีผลต่าง) — ยืนยัน
- **D8 ขอบเขตรายการบนจอของหน่วย**: `listAgentLinks` คืนทุกลิงก์ของร้านที่ผู้ใช้เห็น — จอในหน่วยแสดงทั้งหมด (ภาพ) หรือเฉพาะลิงก์ทั้งร้าน + ของหน่วยนี้
- **D9 ป้ายตัวกรองรายการจอง**: เปลี่ยน "ผ่านเอเจนซี่" (เดิม) → "เอเจนซี่จองให้" เพื่อไม่ปนกับ "ผ่านลิงก์เอเจนซี่" (ข้อความเดิมผูกข้อสอบ T1.3 อาจต้อง ORACLE-EDIT)
- **D10 แถบเอเจนซี่บนการจองของฉัน**: ภาพใส่ในหัวการจองเป็นบรรทัด ไม่ใส่แถบเต็ม (หน้าหลังจ่ายเป็นของร้าน) — ยืนยัน
- **D11 โลโก้เอเจนซี่**: ยังไม่มีที่เก็บ (ใบ §8) ⇒ วงกลมตัวอักษรแรกของชื่อ หรือไม่มีวงกลมเลย

## 8. เรนเดอร์
แหล่ง: `scratchpad/a1.8b-mock/` (`base.css` = CSS ของ 06b · `extra.css` · `*.body.html` · `build.cjs` ประกอบ + ใส่ WORD JOINER กันตัดกลางคำ · `render.cjs` = playwright-core `/tmp/pef/node_modules` + chromium ในแคช · 1440 และ 390 ที่ deviceScaleFactor 2 · ตรวจล้นแนวนอนอัตโนมัติ = 0) — ไม่ commit
