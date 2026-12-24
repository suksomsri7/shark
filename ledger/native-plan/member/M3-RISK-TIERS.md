# M3-RISK-TIERS — ชั้นความเสี่ยงที่เสนอของทุกคำสั่งในระบบสมาชิกและคูปอง

วันที่: 24 ธ.ค. 2026 · เขียนโดยตัวแทนไล่รายการ (ใบ M3-เตรียม) ของ session สมาชิก · **เสนอเท่านั้น — ผู้คุมตรวจก่อนใช้เปิดเครื่องมือ MCP** · ยังไม่มีผู้ตรวจอิสระ

## 1. ตัวเลขและวิธีนับ

- **รวม 242 คำสั่ง** = ระบบสมาชิก 236 (ทุก `defineMemberOp({` ใน `src/lib/modules/member/api/ops/*.ts` 26 ไฟล์ — นับด้วยสคริปต์อ่านข้อความ ได้ 236) + ระบบคูปองทางตรง 6 (`src/lib/modules/coupon/api/ops.ts`: list get create update toggle validate)
- **ตามระดับในทะเบียน:** read 109 · write 121 · danger 12  (สมาชิก 236 = read 106 · write 118 · danger 12 ; คูปองทางตรง 6 = read 3 · write 3 · danger 0)
- **ตามชั้นที่เสนอ:** ชั้น 1 = 88 · ชั้น 2 = 37 · ชั้น 3 = 53 · ชั้น 4 = 46 · ไม่ใช่ของพนักงาน (เลนลูกค้า `me.*` 14 + เลนสาธารณะ `join.*` 4) = 18  → รวม 242
- **ข้ามตารางชั้น × ระดับทะเบียน:** ชั้น 1 = read 88 · ชั้น 2 = write 35 + read 2 (อ่านที่เขียนข้อมูล) · ชั้น 3 = write 52 + read 1 · ชั้น 4 = danger 12 + write 25 + read 9
- **ติด "?" (ไม่แน่ใจ ใช้ชั้นสูงกว่า): 47 ตัว** → ข้อ 3
- **สถานะประตูแอปตามตารางล่าสุดของฐาน** (`git show origin/session/native-base:src/lib/modules/member/api/app-access.ts`, commit 4c7e8d8fd): open 13 · closed 39 · undecided 161 · ไม่มีในตาราง 23 (op ใหม่ของ M2a/M2b ที่ฐานยังไม่รู้จัก) · ไม่มีตาราง 6 (คูปองทางตรง — โมดูล coupon ยังไม่มี app-access.ts)
- **วิธีนับ:** สคริปต์ node อ่านข้อความไฟล์ op (ไม่รันโค้ด) ตัดที่ `async handler` แล้วดึง id/method/path/kind/action/tool · ชั้นเขียนมือจาก summary + อ่าน handler/บริการของตัวที่ไม่ชัด · **สถานะดิสก์ ณ ตอนนี้** (ตัวแทนอื่นกำลังแก้ `coupon/api/ops.ts` `plans.ts` `subscription.ts` ใน worktree — ถ้าไฟล์เหล่านั้นเปลี่ยน ตัวเลข/แถวคูปองทางตรง/plans อาจเปลี่ยน)
- **กติกาที่ใช้:** CONTRACT ข้อ 3 ฉบับของฐาน (ตรวจแล้ว: ฉบับฐานมีข้อ 2ก และข้อ 8.1 เพิ่มจากฉบับใน worktree · ชั้น 1–4 ไม่เปลี่ยนเนื้อ · ข้อ 8.6 "การประกาศชั้นและทำทันทีผ่าน MCP" ยัง _ยังไม่สร้าง_) · ข้อ 2ก: ไม่มีคำสั่งใดปิดจาก AI อีกต่อไป (ของที่เคยปิด = ชั้น 4) และห้ามสร้างเครื่องมือที่ "คิดแทน"
- **คอลัมน์ "tool วันนี้"** = ชื่อเครื่องมือของเลขา/MCP ที่ประกาศบน op (ชุดเดียวกัน) · "(รุ่นแรก)" = เครื่องมือรุ่นแรกที่เขียนมือใน `ai/tools.ts` ใช้ได้เฉพาะเลขาในแอป คีย์ API/MCP ไม่เห็น · "ไม่มี (เหตุผล)" ตาม `assistant-coverage.ts`
- **วิธีอ่านชั้น:** ชั้นที่เขียนตัวเลขล้วน = ตรงตามกติกา · `3 ?` = เสนอชั้น 3 แต่ไม่แน่ใจ (ดูรหัส D# ในข้อ 3) · ★ = คำสั่งชุดแรกของจอแอปหน้าร้าน (ข้อ 6)

## 2. ตารางหลัก

คอลัมน์: op · ระดับทะเบียน (r=read w=write d=danger) · tool วันนี้ · **ชั้นที่เสนอ** · คำสั่งย้อนกลับ (ชั้น 2) · ประตูแอป · หมายเหตุ

### members (สมาชิก · ความยินยอม · ช่องทาง) — 33 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| `ping` | r | ไม่มี (ping ผู้พัฒนา) | 1 |  | open | อ่านล้วน |
| `channels.list` | r | `member_channels` | 1 |  | undecided |  |
| `members.summary` | r | `member_summary` | 1 |  | undecided |  |
| `members.recommendOffer` | r | `member_recommend_offer` | 1 |  | undecided |  |
| `members.history` | r | `member_history` | 1 |  | undecided |  |
| `members.list` | r | `member_list` | 1 |  | open |  |
| ★ `members.search` | r | `member_search` | 1 |  | open |  |
| ★ `members.brief` | r | ไม่มี (ซ้ำ member_summary) | 1 |  | open |  |
| ★ `members.get` | r | `member_get` | 1 |  | open |  |
| `members.activity` | r | `member_activity` | 1 |  | undecided |  |
| `members.identities.list` | r | `member_identities` | 1 |  | undecided |  |
| `members.duplicates.list` | r | `member_duplicates` | 2 | ไม่ต้องมี — เขียนแถวผู้สมัครซ้ำ (PartyMergeCandidate) ที่คำนวณใหม่ได้ | undecided | เป็น read ในทะเบียนแต่เขียนแถว (ผู้คุมตั้งชั้น 2 แล้วในใบ M2) |
| `members.duplicates.compare` | r | `member_duplicate_compare` | 1 |  | undecided |  |
| ★ `members.create` | w | `member_register` | 3 ? |  | open | ส่งเหตุการณ์ member.created ออก outbox (ต้นทางของแจ้งเตือนต้อนรับ/ของแจกตอนขึ้นระดับ — ไม่ได้ไล่สายส่งว่าส่งถึงลูกค้าจริงตอนนี้ไหม) · ถ้าเลิกกังวลสายส่งได้ = ชั้น 2 คู่ย้อน members.setStatus (CLOSED) · ข้อตัดสิน D2 |
| `members.update` | w | `member_update` | 2 | ตัวเอง (ส่งค่าเดิม) | closed | แก้เบอร์/อีเมลเปลี่ยนตัวตนที่ใช้จับคู่คน — เว็บไม่มีปุ่ม (ปิดที่ฐานรอออกแบบสิทธิ์รายช่อง) |
| `members.setStatus` | w | `member_set_status` | 2 | ตัวเอง (สถานะ ACTIVE) | closed | ระงับ/ปิดแล้วเซสชันลูกค้าถูกถอนทั้งหมด (กลับมา ACTIVE แล้วต้องล็อกอินใหม่) |
| `members.setTags` | w | `member_set_tags` | 2 | ตัวเอง (สลับ add/remove) | open |  |
| `members.bulkSetTags` | w | ไม่มี (รอขึ้นทะเบียนชื่อในสกิล) | 2 | ตัวเอง (สลับ add/remove) | ไม่มีในตาราง | สูงสุด 200 คน · ข้ามคนที่ไม่เห็น |
| `members.views.list` | r | ไม่มี (รอขึ้นทะเบียนชื่อในสกิล) | 1 |  | ไม่มีในตาราง |  |
| `members.views.create` | w | ไม่มี (รอขึ้นทะเบียนชื่อในสกิล) | 2 | members.views.delete | ไม่มีในตาราง | ค่าตั้งจอของคนสั่งเอง ไม่ใช่ข้อมูลลูกค้า · ตรวจคีย์แค่ member.customer.read ทั้งที่เป็นการเขียน |
| `members.views.delete` | w | ไม่มี (รอขึ้นทะเบียนชื่อในสกิล) | 2 | members.views.create (ได้ id ใหม่) | ไม่มีในตาราง |  |
| `members.joinLink` | r | ไม่มี (รอขึ้นทะเบียนชื่อในสกิล) | 1 |  | ไม่มีในตาราง |  |
| `members.setOwner` | w | `member_set_owner` | 2 | ตัวเอง (ส่งค่าเดิม) | closed |  |
| `members.duplicates.dismiss` | w | `member_duplicate_dismiss` | 2 ? | ยังไม่มี — ต้องสร้าง (เลิกปฏิเสธคู่) | undecided | ทำเครื่องหมาย "คนละคน" แล้วคู่นั้นไม่ขึ้นอีก → D16 |
| `members.identities.link` | w | `member_link_identity` | 4 |  | closed | ผูกบัญชีแชทเข้าสมาชิก = ยกประวัติแชทให้คนนั้น (ฐานปิด M1) · เกี่ยวข้องข้อมูลส่วนบุคคล |
| `members.identities.unlink` | w | `member_unlink_identity` | 4 |  | undecided | ถอดแล้วประวัติแชทไปอยู่กับคนอื่นได้ (ทะเบียนเขียนว่าต้องใช้คีย์ชุดแอดมิน) |
| `members.resolve` | w | `member_resolve` | 4 |  | closed | "ถามว่าใคร" แต่ผูกบัญชีให้เองเมื่อเจอ + คืนรายชื่อผู้เข้าข่าย (ฐานปิด M1) |
| `members.import.start` | w | `member_import_preview` | 4 ? |  | undecided | นำเข้าจริงทีละหลายคนย้อนไม่ได้ · `dryRun:true` เป็นอ่านล้วน (ชั้นขึ้นกับค่า input) → D3 |
| `members.import.status` | r | `member_import_status` | 1 |  | undecided |  |
| `members.export` | w | ไม่มี (ส่งออกรายชื่อ) | 4 |  | undecided | ส่งออกข้อมูลส่วนบุคคลจำนวนมาก (CSV ในคำตอบ) |
| `members.merge` | d | `member_merge` | 4 |  | undecided | ย้ายแต้ม/ประวัติ/ตัวตน/ความยินยอม แล้วอีกคนเป็น MERGED · ย้อนไม่ได้ (ตามคำอธิบาย op) |
| `consents.get` | r | `member_consents` | 1 |  | open |  |
| `consents.set` | w | `member_consent_set` | 4 |  | closed | ความยินยอมการตลาด (PDPA) · ฐานปิด S3 (ไม่ตรวจสาขา) · ย้อนได้ทางเทคนิคแต่ผู้ถอน/ให้ความยินยอมแทนคนต้องมีหลักฐานที่มา |

### fields (ฟิลด์/หมวดโปรไฟล์) — 13 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| ★ `fields.layout` | r | `member_field_layout` | 1 |  | open |  |
| `fields.sections.create` | w | `member_field_section_create` | 2 | fields.sections.delete | undecided | ใส่ `sensitive:true` ได้ = ซ่อนข้อมูลเพิ่ม (เข้มขึ้น ไม่เปิดข้อมูล) จึงยังเป็นชั้น 2 |
| `fields.sections.update` | w | `member_field_section_update` | 4 ? |  | undecided | ปิด `sensitive` = เปิดข้อมูลอ่อนไหวให้คนเห็นมากขึ้น (ฟิลด์อ่อนไหวอยู่ในหมวดชั้น 4) · ชั้นขึ้นกับค่า input (ถ้าไม่แตะธงนี้ = ชั้น 2) → D4 |
| `fields.sections.reorder` | w | ไม่มี (งานจัดหน้าจอ) | 2 | ตัวเอง (ส่งลำดับเดิม) | undecided |  |
| `fields.sections.delete` | w | ไม่มี (งานจัดหน้าจอ) | 2 ? | fields.sections.create (id ใหม่) | undecided | ลบได้เฉพาะหมวดที่ว่าง · กติกาข้อ 3 นับ "ลบ" เป็นชั้น 4 → D5 |
| `fields.create` | w | `member_field_create` | 2 | fields.archive | undecided | ช่อง `sensitive` ตอนสร้างเป็นตัวเลือก (ตั้งจริง = ซ่อนเพิ่ม) |
| `fields.update` | w | `member_field_update` | 4 ? |  | undecided | แก้ธงอ่อนไหว/ความเป็นส่วนตัวของช่องได้ (ช่องระบบเช่นเบอร์/ชื่อด้วย) · ชั้นขึ้นกับค่า input (ถ้าไม่แตะธงนี้ = ชั้น 2) → D4 |
| `fields.reorder` | w | ไม่มี (งานจัดหน้าจอ) | 2 | ตัวเอง (ส่งลำดับเดิม) | undecided |  |
| `fields.archive` | w | `member_field_archive` | 2 | fields.restore | undecided | ค่าที่เก็บไว้ไม่หาย |
| `fields.restore` | w | ไม่มี (รอขึ้นทะเบียนชื่อในสกิล) | 2 | fields.archive | ไม่มีในตาราง |  |
| `fields.choices.replace` | w | ไม่มี (งานจัดหน้าจอ) | 4 ? |  | undecided | ย้ายสมาชิกทุกคนที่เลือกตัวเลือกหนึ่งไปอีกตัวเลือก — แก้ข้อมูลสมาชิกทีละมาก ไม่เก็บว่าใครเคยอยู่ตัวไหน (ไล่ย้อนจาก audit เท่านั้น) · D3-กลุ่ม |
| `fields.templates.preview` | r | ไม่มี (รอขึ้นทะเบียนชื่อในสกิล) | 1 |  | ไม่มีในตาราง |  |
| `fields.templates.apply` | w | `member_field_template_apply` | 3 ? |  | undecided | เพิ่มหมวด/ฟิลด์/ระดับ/บัตรสะสมตรา/journey · ไม่ได้ไล่ว่า journey/บัตรที่เพิ่มเปิดทำงานทันทีไหม → D7 |

### privacy (PDPA) — 13 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| `privacy.policies.list` | r | ไม่มี (ข้อความนโยบาย) | 4 ? |  | undecided | อ่านนโยบาย PDPA — กติกาข้อ 3 ระบุ "นโยบาย PDPA" ในชั้น 4 · ตัวเลือก: ชั้น 1 → D12 |
| `privacy.policies.create` | w | ไม่มี (ข้อความนโยบาย) | 4 |  | undecided | ร่างนโยบายความเป็นส่วนตัว |
| `privacy.policies.publish` | w | ไม่มี (ข้อความนโยบาย) | 4 |  | undecided | ประกาศใช้นโยบาย (กฎหมาย) · ไม่มีคำสั่งถอน |
| `privacy.sensitive.list` | r | ไม่มี (สิทธิ์ข้อมูลอ่อนไหว) | 4 ? |  | undecided | อ่านว่าใครเปิดข้อมูลอ่อนไหวได้ → D12 |
| `privacy.sensitive.set` | w | ไม่มี (สิทธิ์ข้อมูลอ่อนไหว) | 4 |  | undecided | เปลี่ยนว่าใครเห็นข้อมูลอ่อนไหว (ทะเบียนเขียนชั้น 4) |
| `privacy.sensitive.reset` | d | ไม่มี (รอ M3 (ชั้น 4)) | 4 |  | ไม่มีในตาราง | ทะเบียนเขียนชั้น 4 |
| `privacy.hrPositions` | r | ไม่มี (สิทธิ์ข้อมูลอ่อนไหว) | 4 ? |  | undecided | อ่านรายชื่อตำแหน่ง/พนักงานที่ไม่มีบัญชี → D12 |
| `privacy.accessLog` | r | ไม่มี (PDPA) | 4 ? |  | undecided | บันทึกการเข้าถึงข้อมูลอ่อนไหว (ชื่อคนที่เปิด) — กติการะบุ → D12 |
| `privacy.requests.list` | r | ไม่มี (PDPA) | 4 ? |  | undecided | รายการคำขอ PDPA → D12 |
| `privacy.export` | w | ไม่มี (PDPA) | 4 |  | undecided | ส่งออกข้อมูลทั้งหมดของสมาชิกหนึ่งคน + เขียนแถวคำขอ PDPA |
| `privacy.erase` | d | ไม่มี (PDPA) | 4 |  | closed | ลบ/ทำให้นิรนามถาวร (ผ่านสายอนุมัติของร้านก่อน) · ฐานปิด S1 (op ตรวจ member.customer.delete แต่เว็บบังคับ member.privacy.manage) |
| `privacy.autoErase.get` | r | ไม่มี (รอ M3 (ชั้น 4)) | 4 ? |  | ไม่มีในตาราง | อ่านค่าปีก่อนลบอัตโนมัติ → D12 |
| `privacy.autoErase.set` | d | ไม่มี (รอ M3 (ชั้น 4)) | 4 |  | ไม่มีในตาราง | ทะเบียนเขียนชั้น 4 · งานรายวันจะเปิดคำขอลบเอง |

### sources (ที่มา/ลิงก์สมัคร) — 6 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| `sources.links.list` | r | `member_source_links` | 1 |  | undecided |  |
| `sources.links.create` | w | `member_source_link_create` | 2 | sources.links.toggle (ปิด — ไม่มีลบ) | undecided |  |
| `sources.links.update` | w | `member_source_link_update` | 2 | ตัวเอง (ส่งค่าเดิม) | undecided | รหัสในลิงก์ไม่เปลี่ยน |
| `sources.links.toggle` | w | `member_source_link_toggle` | 2 | ตัวเอง | undecided |  |
| `sources.report` | r | `member_source_report` | 1 |  | undecided |  |
| `sources.touch` | w | ไม่มี (ตัวนับลิงก์) | 2 ? | ยังไม่มี — ต้องสร้าง (touch แรกเขียนครั้งเดียวไม่ทับ) | closed | บันทึกการแตะช่องทาง · ฐานปิด S3 (ไม่ตรวจสาขา) → D16 |

### tiers (ระดับ) — 13 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| `tiers.list` | r | `member_tier_list` | 1 |  | undecided |  |
| `tiers.create` | w | `member_tier_create` | 2 | tiers.archive (ต้องระบุระดับปลายทางของสมาชิก — ถ้ายังไม่มีสมาชิก ปลอดภัย) | undecided | เกิดระดับไม่มีกฎ ไม่มีใครขยับ |
| `tiers.update` | w | `member_tier_update` | 2 | ตัวเอง (ส่งค่าเดิม) | undecided | ย้ายค่าปริยายของสมาชิกใหม่ได้ |
| `tiers.reorder` | w | ไม่มี (งานจัดหน้าจอ) | 2 | ตัวเอง (ส่งลำดับเดิม) | undecided |  |
| `tiers.archive` | w | `member_tier_archive` | 4 |  | undecided | ย้ายสมาชิกทั้งระดับไปอีกระดับ แล้วไม่เก็บว่าใครเคยอยู่ที่ไหน |
| `tiers.benefits.set` | w | `member_tier_benefits_set` | 3 ? |  | undecided | สิทธิประโยชน์ของระดับ = มูลค่า → กลุ่ม R (D10) |
| `tiers.rules.get` | r | `member_tier_rules` | 1 |  | undecided |  |
| `tiers.rules.set` | w | `member_tier_rules_set` | 3 ? |  | undecided | กฎขึ้น/รักษาระดับ (ยังไม่ขยับจนกว่ารีวิวถัดไป) → กลุ่ม R (D10) |
| `tiers.rules.dryRun` | r | `member_tier_simulate` | 1 |  | undecided |  |
| `tiers.evaluate` | r | `member_tier_status` | 2 ? | ไม่ต้องมี — เขียนแคช spent12m/visits12m ที่คำนวณซ้ำได้ (tiers.ts:1010) | open | เป็น GET แต่เขียนแถวสมาชิก · ตัวเลือก: ชั้น 1 (ถ้าถือว่าแคชไม่ใช่ผลข้างเคียง) → D15 |
| `tiers.setManual` | d | `member_tier_set_manual` | 4 |  | undecided | ตั้งระดับด้วยมือ (กติการะบุชั้น 4) · อาจเป็นข้อเสนออนุมัติ |
| `tiers.history` | r | `member_tier_history` | 1 |  | undecided |  |
| `tiers.reviewNow` | w | `member_tier_review_now` | 4 |  | undecided | ขยับสมาชิกทั้งร้านขึ้น/ลง/เตือน ตอนนี้ — เหมือนงานกลางคืน |

### points (แต้ม) — 16 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| `points.balance` | r | `member_points_balance` | 1 |  | closed |  |
| `points.ledger` | r | `member_points_ledger` | 1 |  | closed |  |
| `points.ledger.shop` | r | ไม่มี (รอขึ้นทะเบียนชื่อในสกิล) | 1 |  | ไม่มีในตาราง |  |
| ★ `points.quoteEarn` | r | `member_points_quote_earn` | 1 |  | undecided |  |
| `points.quoteBurn` | r | `member_points_quote_burn` | 1 |  | undecided |  |
| ★ `points.credit` | w | `member_points_credit` | 3 |  | undecided | แจกแต้มมือ · เกินเพดานเป็นข้อเสนออนุมัติ (`pending`) · ทะเบียนผูกกับเพดานของร้าน |
| ★ `points.adjust` | d | `point_adjust` (รุ่นแรก) | 4 ? |  | undecided | หัก/ปรับสองทาง · "ย้อนไม่ได้จากภายนอก" ตามคำอธิบาย op · D11 |
| `points.transfer` | w | ไม่มี (เฉพาะลูกค้า) | 3 |  | undecided | โอนแต้ม — op ปฏิเสธคีย์ร้านโดยเจตนา ใช้ได้เฉพาะเซสชันลูกค้า+รหัสครั้งเดียว · ไม่ควรเปิดเป็นเครื่องมือร้าน |
| `points.reverse` | w | ไม่มี (ระบบต้นทางเรียกเอง) | 3 |  | undecided | กลับรายการแต้มตามเอกสารต้นทางที่ถูกยกเลิก (ระบบต้นทางเรียกเอง) |
| ★ `points.expiring` | r | `member_points_expiring` | 1 |  | undecided |  |
| `points.rules.list` | r | `member_point_rules` | 1 |  | undecided |  |
| `points.rules.upsert` | w | `member_point_rule_save` | 3 ? |  | undecided | กฎได้แต้ม = มูลค่าที่จะแจกในอนาคต → กลุ่ม R (D10) |
| `points.rules.toggle` | w | `member_point_rule_toggle` | 2 | ตัวเอง | undecided |  |
| `points.rules.delete` | d | ไม่มี (รอ M3 (ชั้น 4)) | 4 |  | ไม่มีในตาราง | ลบกฎถาวร (ทะเบียนเขียนชั้น 4) · หยุดชั่วคราวใช้ toggle |
| `points.settings.get` | r | `member_point_settings` | 1 |  | undecided |  |
| `points.settings.set` | w | `member_point_settings_set` | 3 ? |  | undecided | อัตราได้/ใช้แต้ม เพดานปรับมือ → กลุ่ม R (D10) |

### stamps (ตราสะสม) — 8 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| ★ `stamps.cards.list` | r | `member_stamp_cards` | 1 |  | undecided |  |
| `stamps.cards.create` | w | `member_stamp_card_create` | 3 ? |  | undecided | กติกาตรา/รางวัลเมื่อครบ/PIN = มูลค่า → กลุ่ม R (D10) |
| `stamps.cards.update` | w | `member_stamp_card_update` | 3 ? |  | undecided | → กลุ่ม R (D10) |
| `stamps.cards.toggle` | w | `member_stamp_card_toggle` | 2 | ตัวเอง | undecided | ตราที่ได้แล้วไม่หาย |
| ★ `stamps.progress` | r | `member_stamp_progress` | 1 |  | open |  |
| ★ `stamps.add` | w | `member_stamps_add` | 3 |  | undecided | ประทับตรา · ครบใบจ่ายรางวัลทันที |
| ★ `stamps.void` | w | `member_stamp_void` | 3 |  | undecided | ยกเลิกการประทับ · รางวัลที่จ่ายไปแล้วในรอบนั้นไม่ถูกเรียกคืน |
| `stamps.stats` | r | `member_stamp_stats` | 1 |  | undecided |  |

### rewards (ของรางวัล) — 9 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| ★ `rewards.list` | r | `member_rewards_list` | 1 |  | undecided |  |
| `rewards.create` | w | `member_reward_create` | 3 ? |  | undecided | ต้นทุนแต้ม/ตราของรางวัล = มูลค่า → กลุ่ม R (D10) |
| `rewards.update` | w | `member_reward_update` | 3 ? |  | undecided | → กลุ่ม R (D10) |
| `rewards.toggle` | w | `member_reward_toggle` | 2 | ตัวเอง | undecided | ซ่อน=หยุดแลกใหม่ · ใบที่รออยู่ยังรับได้ |
| ★ `rewards.redeem` | w | `member_rewards_redeem` | 3 |  | undecided | หักแต้ม/ตราทันที · คืนด้วย cancel |
| ★ `rewards.redemptions.list` | r | `reward_list_redemptions` (รุ่นแรก) | 1 |  | undecided |  |
| ★ `rewards.redemptions.lookup` | r | `member_reward_lookup` | 1 |  | undecided |  |
| ★ `rewards.fulfil` | w | `member_reward_fulfil` | 3 |  | undecided | ส่งมอบของจริง ตัดสต็อก |
| ★ `rewards.cancel` | w | `member_reward_cancel` | 3 |  | undecided | คืนแต้ม ตรา และสต็อกให้สมาชิก |

### wallet (กระเป๋าสิทธิ์) — 3 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| ★ `wallet.get` | r | `member_wallet` | 1 |  | undecided |  |
| `wallet.quote` | r | `member_wallet_quote` | 1 |  | undecided |  |
| `wallet.apply` | w | ไม่มี (ขั้นตอนคิดเงิน) | 3 |  | closed | ตัดแต้ม/voucher/บัตรกำนัลจริงในธุรกรรมของบิล · ฐานปิด S2 |

### vouchers — 11 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| `vouchers.templates.list` | r | `member_voucher_templates` | 1 |  | undecided |  |
| `vouchers.templates.create` | w | `member_voucher_template_create` | 3 ? |  | undecided | แบบ voucher มีมูลค่า → กลุ่ม R (D10) |
| `vouchers.templates.update` | w | `member_voucher_template_update` | 3 ? |  | undecided | → กลุ่ม R (D10) |
| `vouchers.templates.toggle` | w | `member_voucher_template_toggle` | 2 | ตัวเอง | undecided | ที่ออกไปแล้วไม่กระทบ |
| `vouchers.list` | r | `member_vouchers_list` | 1 |  | undecided |  |
| ★ `vouchers.forMember` | r | `member_vouchers_of_member` | 1 |  | open |  |
| `vouchers.issue` | w | `member_vouchers_issue` | 3 |  | undecided | ออก voucher (เกินเพดานเป็นข้อเสนออนุมัติ) |
| `vouchers.validate` | r | ไม่มี (ขั้นตอนคิดเงิน) | 1 |  | undecided |  |
| `vouchers.redeem` | w | ไม่มี (ขั้นตอนคิดเงิน) | 3 |  | closed | ฐานปิด S3 |
| `vouchers.release` | w | ไม่มี (ขั้นตอนคิดเงิน) | 3 |  | closed | ฐานปิด S3 |
| `vouchers.cancel` | w | `member_voucher_cancel` | 4 |  | undecided | ยกเลิก voucher ที่ไม่ควรออก — สมาชิกเสียสิทธิ์ ไม่มีคำสั่งกู้คืน |

### coupons (ผ่านระบบสมาชิก `coupons.*`) — 7 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| `coupons.list` | r | `coupon_list` (รุ่นแรก) | 1 |  | closed |  |
| `coupons.create` | w | `coupon_create` (รุ่นแรก) | 3 |  | closed | สร้างโค้ดส่วนลด = มูลค่า |
| `coupons.update` | w | `member_coupon_update` | 3 |  | closed | แก้วงเงิน/ช่วงเวลาของโค้ดที่ลูกค้าถืออยู่ |
| `coupons.toggle` | w | `member_coupon_toggle` | 3 ? |  | closed | กติกาข้อ 3 ระบุ "คูปอง" เป็นชั้น 3 · แต่สลับเปิด/ปิดย้อนได้ด้วยตัวเอง → ข้อตัดสิน D6 |
| `coupons.validate` | r | `coupon_validate` (รุ่นแรก) | 1 |  | closed |  |
| `coupons.issuePerMember` | w | ไม่มี (ซ้ำ member_vouchers_issue) | 3 |  | closed | ออกโค้ดเฉพาะคน = มูลค่า · คืนโค้ดว่าใครถือ (โค้ดสุ่มด้วย Math.random 6 ตัว — WEB-BUGS W6) |
| `coupons.saveToWallet` | w | ไม่มี (ซ้ำ member_vouchers_issue) | 3 |  | closed | ออกโค้ดเฉพาะคนให้สมาชิกหนึ่งคน |

### giftcards (บัตรกำนัล) — 10 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| `giftcards.list` | r | ไม่มี (บัตรกำนัล) | 1 |  | undecided | ตัวเลขหนี้สินของร้าน (ไม่มีข้อมูลบุคคล) · เลขบัตรปิดบัง |
| `giftcards.sell` | w | `member_giftcards_sell` | 3 |  | undecided | รับเงินผ่าน POS · PIN คืนครั้งเดียว |
| `giftcards.balance` | r | `member_giftcard_balance` | 1 |  | undecided |  |
| `giftcards.use` | w | ไม่มี (บัตรกำนัล) | 3 |  | undecided | ตัดยอดบัตร (เงิน) |
| `giftcards.reload` | w | ไม่มี (บัตรกำนัล) | 3 |  | undecided | เติมเงิน (ผ่าน POS) |
| `giftcards.transfer` | w | ไม่มี (บัตรกำนัล) | 3 |  | undecided | โอนมูลค่าไปสมาชิกอื่น |
| `giftcards.suspend` | w | ไม่มี (บัตรกำนัล) | 3 |  | undecided | อายัดยอดบัตร (มูลค่า) · ย้อนได้ด้วยตัวเอง |
| `giftcards.settings.get` | r | ไม่มี (บัตรกำนัล) | 1 |  | undecided |  |
| `giftcards.settings.set` | w | `member_giftcards_settings_set` | 3 |  | undecided | มีค่าที่ผูกกับการลงบัญชี/ภาษีขาย |
| `giftcards.preRegVat` | w | `member_giftcards_prereg_vat` | 3 |  | undecided | เลือกวิธีภาษีของบัตร = เอกสารภาษี |

### segments (กลุ่มลูกค้า) — 8 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| `segments.fields` | r | `segment_fields` | 1 |  | undecided |  |
| `segments.list` | r | `segment_list` | 1 |  | undecided |  |
| `segments.get` | r | `segment_get` | 1 |  | undecided |  |
| `segments.create` | w | `segment_save` | 2 | segments.delete | undecided | บันทึกกลุ่มลูกค้า |
| `segments.update` | w | `segment_update` | 2 | ตัวเอง (ส่งค่าเดิม) | undecided |  |
| `segments.delete` | d | `segment_delete` | 4 ? |  | open | ทะเบียนตั้ง danger · แต่ฐานเปิดไว้แล้วด้วยสิทธิ์เว็บ (segments-actions.ts:99) · ผลน้อย (แคมเปญเก่าเก็บกลุ่มที่แช่แข็งไว้) → D14 |
| `segments.count` | r | `segment_count` | 1 |  | undecided |  |
| `segments.members` | r | `segment_members` | 1 |  | undecided |  |

### campaigns (แคมเปญ) — 9 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| `campaigns.list` | r | `campaign_list` | 1 |  | undecided |  |
| `campaigns.get` | r | `campaign_get` | 1 |  | undecided |  |
| `campaigns.create` | w | `campaign_draft_message` | 2 ? | campaigns.cancel (ไม่มีลบร่าง — เหลือแถวสถานะ CANCELLED) | undecided | ร่างเฉย ๆ ไม่ส่ง — แต่ถ้าส่ง `scheduledAt` จะส่งจริงตามเวลา = ต้องนับเป็นชั้น 4 (ดูข้อตัดสิน D1) |
| `campaigns.update` | w | `campaign_update` | 2 ? | ตัวเอง (ส่งค่าเดิม) | undecided | แก้ร่างหรือรอบที่ตั้งเวลาไว้แล้ว (เนื้อหา/เวลาส่ง/กลุ่มเป้าหมาย) — ดูข้อตัดสิน D1 |
| `campaigns.preview` | r | `campaign_preview` | 1 |  | undecided |  |
| `campaigns.testSend` | w | `campaign_test_send` | 3 |  | undecided | ส่งอีเมลไปหาเจ้าของคีย์ (ไม่ถึงสมาชิก) · กติกาข้อ 3 ระบุ "ทดสอบส่ง" เป็นชั้น 3 |
| `campaigns.send` | d | ไม่มี (ส่งแคมเปญจริง) | 4 |  | undecided | ส่งแคมเปญจริง ย้อนข้อความที่ส่งแล้วไม่ได้ |
| `campaigns.cancel` | w | `campaign_cancel` | 4 |  | undecided | ยกเลิกแล้วเปิดกลับไม่ได้ (ไม่มี op เปิดใหม่) · ข้อความที่คิวไว้ถูกทิ้ง |
| `campaigns.stats` | r | `campaign_stats` | 1 |  | undecided |  |

### journeys — 10 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| `journeys.list` | r | `journey_list` | 1 |  | undecided |  |
| `journeys.presets` | r | `journey_presets` | 1 |  | undecided |  |
| `journeys.get` | r | `journey_get` | 1 |  | undecided |  |
| `journeys.create` | w | `journey_create` | 4 ? |  | undecided | โค้ดตั้งค่าปริยาย `enabled:true` (journeys.ts:406) = เริ่มส่งข้อความหาลูกค้าอัตโนมัติทันที → D8 |
| `journeys.update` | w | `journey_update` | 4 ? |  | undecided | แก้ journey ที่เปิดอยู่ = เปลี่ยนข้อความที่จะส่ง · ปิด = ขั้นที่รออยู่ถูกยกเลิก → D8 |
| `journeys.toggle` | w | `journey_toggle` | 4 ? |  | undecided | เปิด = เริ่มส่งหาลูกค้า · ปิด = ยกเลิกขั้นที่รออยู่ย้อนไม่ได้ → D8 |
| `journeys.duplicate` | w | ไม่มี (รอขึ้นทะเบียนชื่อในสกิล) | 2 | ยังไม่มี — ต้องสร้าง (journeys.delete) | ไม่มีในตาราง | สำเนาปิดไว้เสมอ ไม่ส่งอะไร |
| `journeys.dryRun` | r | ไม่มี (รอขึ้นทะเบียนชื่อในสกิล) | 1 |  | ไม่มีในตาราง | อ่านล้วน (ผู้ตรวจ M2a ยืนยัน) |
| `journeys.stats` | r | `journey_stats` | 1 |  | undecided |  |
| `journeys.runs` | r | `journey_runs` | 1 |  | undecided |  |

### reviews (รีวิว) — 13 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| ★ `reviews.list` | r | `review_list` | 1 |  | undecided |  |
| `reviews.summary` | r | `review_summary` | 3 ? |  | undecided | เป็น GET แต่เขียนแคชสรุปรายวัน และเมื่อแคชหมดจะเรียกโมเดลของเรา + หักเครดิต AI (reviews.ts:1121-1190) · ทะเบียนตั้งเป็น read · ขัดข้อ 2ก (AI ของเราซ่อน) → D13 |
| `reviews.summary.refresh` | w | ไม่มี (รอขึ้นทะเบียนชื่อในสกิล) | 3 ? |  | ไม่มีในตาราง | เขียนแคช + หักเครดิต AI ทุกครั้ง (ผู้สร้าง M2a เขียนว่าชั้น 2) · ย้อนเงินเครดิตไม่ได้ → D13 |
| `reviews.stats` | r | `review_stats` | 1 |  | undecided |  |
| `reviews.settings.get` | r | `review_settings` | 1 |  | undecided |  |
| `reviews.settings.set` | w | `review_settings_set` | 3 ? |  | undecided | มีค่าแต้มที่ให้เมื่อรีวิว + ชั่วโมงขอรีวิวอัตโนมัติ → กลุ่ม R (D10) |
| `reviews.get` | r | `review_get` | 1 |  | undecided |  |
| `reviews.request` | w | `review_request` | 3 |  | closed | ส่งลิงก์ขอรีวิวถึงลูกค้าทาง LINE · ฐานปิด S3 |
| `reviews.reply` | w | `review_reply` | 3 |  | undecided | ส่งคำตอบถึงลูกค้าทาง LINE |
| `reviews.hide` | w | `review_hide` | 2 | reviews.unhide | undecided | ซ่อนไม่ลบ ไม่นับในค่าเฉลี่ย |
| `reviews.unhide` | w | ไม่มี (รอขึ้นทะเบียนชื่อในสกิล) | 2 | reviews.hide | ไม่มีในตาราง |  |
| `reviews.draftReply` | w | ไม่มี (รอขึ้นทะเบียนชื่อในสกิล) | 3 ? |  | ไม่มีในตาราง | เรียกโมเดลของเรา + หักเครดิต AI ทุกครั้ง · ไม่บันทึก/ไม่ส่ง (ใบ M2 ตั้งชั้น 1 — ใช้ไม่ได้เพราะหักเครดิต) · ขัดข้อ 2ก → D13 |
| `reviews.escalate` | w | `review_escalate` | 2 | ไม่มีในระบบสมาชิก — ลบการ์ดผ่านบอร์ดงาน | undecided | เปิดการ์ดงานให้ผู้จัดการ + แจ้งพนักงาน (ไม่ถึงลูกค้า) · เรียกซ้ำได้การ์ดเดิม |

### referrals (แนะนำเพื่อน) — 6 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| `referrals.program.get` | r | `referral_program` | 1 |  | undecided |  |
| `referrals.program.set` | w | `referral_program_set` | 3 ? |  | undecided | รางวัลผู้แนะนำ/เพื่อน = มูลค่า → กลุ่ม R (D10) |
| `referrals.list` | r | `referral_list` | 1 |  | undecided |  |
| `referrals.leaderboard` | r | `referral_leaderboard` | 1 |  | undecided |  |
| `referrals.stats` | r | `referral_stats` | 1 |  | undecided |  |
| `referrals.reject` | w | `referral_reject` | 4 |  | undecided | ปฏิเสธแล้วไม่จ่ายรางวัล ไม่มีคำสั่งเปิดกลับ |

### notifications (แจ้งเตือนสมาชิก) — 5 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| `notifications.templates.list` | r | `notification_templates` | 1 |  | undecided |  |
| `notifications.templates.set` | w | `notification_template_set` | 3 ? |  | undecided | แก้สวิตช์/เวลา/ข้อความของแจ้งเตือนที่ระบบส่งหาลูกค้าอัตโนมัติ → D9 |
| `notifications.settings.set` | w | `notification_settings_set` | 3 ? |  | undecided | ชั่วโมงเงียบ/ยอมรับความยินยอมต่อช่องทาง → D9 |
| `notifications.stats` | r | `notification_stats` | 1 |  | undecided |  |
| `notifications.testSend` | w | `notification_test_send` | 3 |  | undecided | ส่งข้อความทดสอบหาเจ้าของคีย์ (ไม่ถึงสมาชิก) · กติกาข้อ 3 นับ "ทดสอบส่ง" = ชั้น 3 |

### reports (รายงาน) — 8 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| `reports.overview` | r | `report_overview` | 1 |  | undecided |  |
| `reports.rfm` | r | `report_rfm` | 1 |  | undecided |  |
| `reports.tiers` | r | `report_tiers` | 1 |  | undecided |  |
| `reports.points` | r | `report_points` | 1 |  | undecided |  |
| `reports.promotions` | r | `report_promotions` | 1 |  | undecided |  |
| `reports.sources` | r | ไม่มี (ซ้ำ member_source_report) | 1 |  | undecided |  |
| `reports.cohort` | r | `report_cohort` | 1 |  | undecided |  |
| `reports.export` | r | ไม่มี (ซ้ำ report_*) | 1 |  | undecided |  |

### settings / apikeys / webhooks — 11 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| `settings.get` | r | `member_settings` | 1 |  | undecided |  |
| `settings.set` | w | ไม่มี (ตั้งค่าก้อนรวม) | 3 ? |  | undecided | ก้อนเดียวหลายหมวด (รีวิว/แนะนำเพื่อน/แจ้งเตือน/บัตรกำนัล/รายงานตามเวลา) — ชั้นตามหมวดที่สูงสุด → D9/D10 |
| `apikeys.list` | r | ไม่มี (คีย์ API) | 4 ? |  | undecided | อ่านข้อมูลคีย์ (ไม่มีคีย์ดิบ) · กติกา: "คีย์ API" ชั้น 4 → D12 |
| `apikeys.create` | w | ไม่มี (คีย์ API) | 4 |  | undecided | คีย์ดิบคืนครั้งเดียวในคำตอบ |
| `apikeys.revoke` | d | ไม่มี (คีย์ API) | 4 |  | undecided | คีย์ที่ใช้อยู่หยุดทันที |
| `webhooks.list` | r | ไม่มี (webhook) | 4 ? |  | undecided | อ่านรายการ webhook → D12 |
| `webhooks.create` | w | ไม่มี (webhook) | 4 |  | undecided | ความลับเซ็นคืนครั้งเดียว |
| `webhooks.update` | w | ไม่มี (webhook) | 4 |  | undecided |  |
| `webhooks.delete` | d | ไม่มี (webhook) | 4 |  | undecided | ลบพร้อมบันทึกการส่ง |
| `webhooks.deliveries` | r | ไม่มี (webhook) | 4 ? |  | undecided | อ่านผลการส่ง (ไม่มี payload ในคำตอบ) → D12 |
| `webhooks.test` | w | ไม่มี (webhook) | 4 |  | undecided | ยิงข้อมูลทดสอบไปปลายทางภายนอก |

### plans / subscriptions (แพ็กเกจสมาชิก) — 6 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| `plans.list` | r | ไม่มี (รอขึ้นทะเบียนชื่อในสกิล) | 1 |  | ไม่มีในตาราง |  |
| `plans.create` | w | ไม่มี (รอขึ้นทะเบียนชื่อในสกิล) | 3 ? |  | ไม่มีในตาราง | แพ็กเกจขึ้นขายทันที (ราคา = มูลค่า) → กลุ่ม R (D10) |
| `plans.toggle` | w | ไม่มี (รอขึ้นทะเบียนชื่อในสกิล) | 2 | ตัวเอง | ไม่มีในตาราง | คนที่ถือแพ็กเกจแล้วถือต่อจนครบรอบ |
| `subscriptions.list` | r | ไม่มี (รอขึ้นทะเบียนชื่อในสกิล) | 1 |  | ไม่มีในตาราง |  |
| `subscriptions.create` | w | ไม่มี (รอ M3 (ชั้น 3)) | 3 |  | ไม่มีในตาราง | รับเงิน ออกบิล ลงบัญชี (ทะเบียนเขียนชั้น 3) |
| `subscriptions.cancel` | d | ไม่มี (รอ M3 (ชั้น 4)) | 4 |  | ไม่มีในตาราง | ทะเบียนเขียนชั้น 4 · สิทธิ์ลูกค้าสิ้นสุดทันที ไม่คืนเงิน |

### me.* (เลนลูกค้า) และ join.* (เลนสาธารณะ) — 18 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| `join.form` | r | ไม่มี (เลนสาธารณะ) | — |  | closed | ไม่ใช่ของพนักงาน — ไม่เปิดเป็นเครื่องมือ MCP ของร้าน (เลนสาธารณะ) |
| `join.start` | w | ไม่มี (เลนสาธารณะ) | — |  | closed | ไม่ใช่ของพนักงาน — ไม่เปิดเป็นเครื่องมือ MCP ของร้าน (เลนสาธารณะ) |
| `join.verify` | w | ไม่มี (เลนสาธารณะ) | — |  | closed | ไม่ใช่ของพนักงาน — ไม่เปิดเป็นเครื่องมือ MCP ของร้าน (เลนสาธารณะ) |
| `join.complete` | w | ไม่มี (เลนสาธารณะ) | — |  | closed | ไม่ใช่ของพนักงาน — ไม่เปิดเป็นเครื่องมือ MCP ของร้าน (เลนสาธารณะ) |
| `me.get` | r | ไม่มี (เลนลูกค้า) | — |  | closed | ไม่ใช่ของพนักงาน — ไม่เปิดเป็นเครื่องมือ MCP ของร้าน (เลนลูกค้า) |
| `me.update` | w | ไม่มี (เลนลูกค้า) | — |  | closed | ไม่ใช่ของพนักงาน — ไม่เปิดเป็นเครื่องมือ MCP ของร้าน (เลนลูกค้า) |
| `me.card` | r | ไม่มี (เลนลูกค้า) | — |  | closed | ไม่ใช่ของพนักงาน — ไม่เปิดเป็นเครื่องมือ MCP ของร้าน (เลนลูกค้า) |
| `me.wallet` | r | ไม่มี (เลนลูกค้า) | — |  | closed | ไม่ใช่ของพนักงาน — ไม่เปิดเป็นเครื่องมือ MCP ของร้าน (เลนลูกค้า) |
| `me.vouchers` | r | ไม่มี (เลนลูกค้า) | — |  | closed | ไม่ใช่ของพนักงาน — ไม่เปิดเป็นเครื่องมือ MCP ของร้าน (เลนลูกค้า) |
| `me.stamps` | r | ไม่มี (เลนลูกค้า) | — |  | closed | ไม่ใช่ของพนักงาน — ไม่เปิดเป็นเครื่องมือ MCP ของร้าน (เลนลูกค้า) |
| `me.giftcards` | r | ไม่มี (เลนลูกค้า) | — |  | closed | ไม่ใช่ของพนักงาน — ไม่เปิดเป็นเครื่องมือ MCP ของร้าน (เลนลูกค้า) |
| `me.redeem` | w | ไม่มี (เลนลูกค้า) | — |  | closed | ไม่ใช่ของพนักงาน — ไม่เปิดเป็นเครื่องมือ MCP ของร้าน (เลนลูกค้า) |
| `me.transfer` | w | ไม่มี (เลนลูกค้า) | — |  | closed | ไม่ใช่ของพนักงาน — ไม่เปิดเป็นเครื่องมือ MCP ของร้าน (เลนลูกค้า) |
| `me.reviews.submit` | w | ไม่มี (เลนลูกค้า) | — |  | closed | ไม่ใช่ของพนักงาน — ไม่เปิดเป็นเครื่องมือ MCP ของร้าน (เลนลูกค้า) |
| `me.referral` | r | ไม่มี (เลนลูกค้า) | — |  | closed | ไม่ใช่ของพนักงาน — ไม่เปิดเป็นเครื่องมือ MCP ของร้าน (เลนลูกค้า) |
| `me.history` | r | ไม่มี (เลนลูกค้า) | — |  | closed | ไม่ใช่ของพนักงาน — ไม่เปิดเป็นเครื่องมือ MCP ของร้าน (เลนลูกค้า) |
| `me.pushDevices.register` | w | ไม่มี (เลนลูกค้า) | — |  | closed | ไม่ใช่ของพนักงาน — ไม่เปิดเป็นเครื่องมือ MCP ของร้าน (เลนลูกค้า) |
| `me.pushDevices.remove` | w | ไม่มี (เลนลูกค้า) | — |  | closed | ไม่ใช่ของพนักงาน — ไม่เปิดเป็นเครื่องมือ MCP ของร้าน (เลนลูกค้า) |

### คูปองทางตรง (`/api/v1/coupon/*` — ระบบ COUPON ที่ไม่ต้องมีระบบสมาชิก) — 6 ตัว

| op | ทะเบียน | tool วันนี้ | ชั้น | ย้อนกลับ (ชั้น 2) | ประตูแอป | หมายเหตุ |
|---|---|---|---|---|---|---|
| `coupon:list` | r | `coupon_list` | 1 |  | ไม่มีตาราง |  |
| `coupon:get` | r | `coupon_get` | 1 |  | ไม่มีตาราง |  |
| `coupon:create` | w | `coupon_create` | 3 |  | ไม่มีตาราง | ส่วนลดเป็นเงิน |
| `coupon:update` | w | ไม่มี | 3 |  | ไม่มีตาราง | แก้ส่วนลด/วงเงิน/ช่วงเวลา |
| `coupon:toggle` | w | `coupon_set_active` | 3 ? |  | ไม่มีตาราง | เหมือน coupons.toggle — ข้อตัดสิน D6 |
| `coupon:validate` | r | `coupon_validate` | 1 |  | ไม่มีตาราง |  |

## 3. ต้องให้ผู้คุมตัดสิน (op ที่ติด "?")

รวม 47 ตัว จัดเป็นกลุ่ม · แต่ละข้อ: ตัวเลือก A/B พร้อมเหตุผลบรรทัดเดียว · **ข้อที่ผมแนะนำ** ทำเครื่องหมาย ◀

- **D1** `campaigns.create` `campaigns.update` — ร่าง/แก้แคมเปญ
  - A ◀ ชั้น 2 + เครื่องมือ MCP ไม่รับช่อง `scheduledAt` (ร่างอย่างเดียว ส่งจริง = `campaigns.send` ชั้น 4) — เหตุผล: ร่างข้อความเป็นงานหลักที่ AI ภายนอกทำแทนคน · B ชั้น 4 ทั้งคู่ — เหตุผล: op ตัวเดียวรับ `scheduledAt` แล้วระบบส่งจริงตามเวลาเอง (ทะเบียนบอกว่าสร้างแบบตั้งเวลาได้) · หมายเหตุ: ต้องมีกลไก "ชั้นตามค่า input" หรือตัดช่อง ไม่งั้นเป็น B โดยปริยาย
- **D2** `members.create` — สมัครสมาชิกที่เคาน์เตอร์ (★ ชุดแรก)
  - A ◀ ชั้น 3 — เหตุผล: ส่งเหตุการณ์ `member.created` ออก outbox (profile.ts:896) ซึ่งเป็นต้นทางของแจ้งเตือนต้อนรับ/ของแจกตอนขึ้นระดับ · ผมไม่ได้ไล่สายส่งจนสุดว่าถึงลูกค้าจริงหรือไม่ · B ชั้น 2 คู่ย้อน `members.setStatus` (CLOSED) — เหตุผล: ไม่มีเงิน และคนในแอปกดสมัครได้เองอยู่แล้ว (ชั้นมีผลเฉพาะ MCP) · ถ้าผู้คุมไล่สายส่งแล้วไม่มีข้อความถึงลูกค้า เลือก B ได้
- **D3** `members.import.start` `fields.choices.replace` — แก้ข้อมูลสมาชิกทีละมาก ไม่มีคำสั่งย้อน
  - A ◀ ชั้น 4 ทั้งคู่ — เหตุผล: ไม่เก็บค่าเดิมต่อคน ย้อนได้จาก audit เท่านั้น · B ชั้น 3 — เหตุผล: ไม่ใช่การลบ · หมายเหตุ: `members.import.start` ที่ `dryRun:true` เป็นอ่านล้วน — ชั้นขึ้นกับค่า input เหมือน D1
- **D4** `fields.sections.update` `fields.update` — ธงอ่อนไหว/ความเป็นส่วนตัวของฟิลด์
  - A ◀ ชั้น 4 ทั้ง op — เหตุผล: ปิดธง `sensitive` = เปิดข้อมูลส่วนบุคคลให้เห็นมากขึ้น (กติกาข้อ 3 ระบุ "ฟิลด์อ่อนไหว") · B ชั้น 2 เมื่อไม่แตะธง/ชั้น 4 เมื่อแตะ (ชั้นตามค่า input) — เหตุผล: งานแก้ชื่อ/ลำดับจะได้ไม่ต้องรอคนยืนยัน
- **D5** `fields.sections.delete` — ลบหมวดที่ว่าง
  - A ◀ ชั้น 4 — เหตุผล: กติกานับ "ลบ" เป็นชั้น 4 · B ชั้น 2 คู่ย้อน `fields.sections.create` — เหตุผล: ลบได้เฉพาะหมวดที่ไม่มีฟิลด์ ไม่มีข้อมูลหาย (id ใหม่ตอนสร้างกลับ)
- **D6** `coupons.toggle` `coupon:toggle` — เปิด/ปิดโค้ดส่วนลด
  - A ◀ ชั้น 3 — เหตุผล: กติกาข้อ 3 ระบุ "คูปอง" เป็นชั้น 3 · B ชั้น 2 คู่ย้อนตัวเอง — เหตุผล: สลับกลับได้ทันที ไม่มีเงินเคลื่อน (เทียบ `rewards.toggle` `stamps.cards.toggle` `vouchers.templates.toggle` ที่ผมเสนอชั้น 2)
- **D7** `fields.templates.apply` — ใช้เทมเพลตกิจการ
  - A ◀ ชั้น 3 — เหตุผล: เพิ่มระดับ/บัตรสะสมตรา/journey ด้วย (fields.ts:1921) และผมไม่ได้ตรวจว่าของที่เพิ่มเปิดทำงานทันทีไหม · B ชั้น 2 — เหตุผล: "ไม่ทับของที่ร้านแก้" และรันซ้ำไม่มีผล แต่ไม่มีคำสั่งถอดเทมเพลต (ย้อนไม่ครบ)
- **D8** `journeys.create` `journeys.update` `journeys.toggle`
  - A ◀ ชั้น 4 ทั้งสาม — เหตุผล: journeys.ts:406 สร้างแล้วเปิดทันที (`enabled: input?.enabled !== false`) = เริ่มส่งข้อความอัตโนมัติหาลูกค้า · ปิดแล้วขั้นที่รออยู่ถูกยกเลิกย้อนไม่ได้ · B ชั้น 3 — เหตุผล: ไม่ใช่การส่งทันทีแบบ `campaigns.send` · หมายเหตุ: ถ้า MCP สร้างได้เฉพาะแบบ `enabled:false` (ตัดช่อง) `create` เป็นชั้น 2 ได้
- **D9** `notifications.templates.set` `notifications.settings.set` `settings.set`(ส่วนแจ้งเตือน)
  - A ◀ ชั้น 3 — เหตุผล: เปลี่ยนสิ่งที่ระบบส่งหาลูกค้าอัตโนมัติ (ข้อความ เวลา สวิตช์ ชั่วโมงเงียบ) · B ชั้น 2 คู่ย้อนตัวเอง — เหตุผล: ตั้งค่า ไม่ใช่การส่ง
- **D10** กลุ่ม R — ตั้งค่า/กติกาที่กำหนดมูลค่าที่จะแจกหรือคิดเงินในอนาคต: `plans.create` `points.rules.upsert` `points.settings.set` `referrals.program.set` `reviews.settings.set` `rewards.create` `rewards.update` `stamps.cards.create` `stamps.cards.update` `tiers.benefits.set` `tiers.rules.set` `vouchers.templates.create` `vouchers.templates.update` `settings.set`
  - A ◀ ชั้น 3 — เหตุผล: กติกาข้อ 3 ให้ "เงิน/มูลค่า" เป็นชั้น 3 และตั้งค่าเหล่านี้เปลี่ยนมูลค่าที่ลูกค้าจะได้โดยตรง · B ชั้น 2 คู่ย้อนตัวเอง (ส่งค่าเดิม) — เหตุผล: ยังไม่มีเงินเคลื่อน ผลมีเฉพาะอนาคต และ UI แอปเรียกแบบทำทันทีได้อยู่แล้ว · หมายเหตุ: ชุดนี้ไม่อยู่ในกลุ่มคำสั่งชุดแรกของจอหน้าร้าน
- **D11** `points.adjust` — ปรับแต้มสองทาง (danger)
  - A ◀ ชั้น 4 — เหตุผล: ทะเบียนตั้ง danger "หักแล้วย้อนจากภายนอกไม่ได้" และล็อตที่หมดอายุไม่กลับ · B ชั้น 3 (เหมือน `points.credit`) — เหตุผล: คืนได้ด้วย `points.credit` แล้วยังผ่านเพดาน+สายอนุมัติเดียวกัน · ★ ชุดแรก
- **D12** กลุ่ม P — คำสั่ง "อ่าน" ในหมวดสิทธิ์/PDPA/คีย์/webhook: `privacy.policies.list` `privacy.sensitive.list` `privacy.hrPositions` `privacy.accessLog` `privacy.requests.list` `privacy.autoErase.get` `apikeys.list` `webhooks.list` `webhooks.deliveries`
  - A ◀ ชั้น 4 — เหตุผล: กติกาข้อ 3 ระบุ "นโยบาย PDPA บันทึกการเข้าถึง ฟิลด์อ่อนไหว คีย์ API/webhook" ทั้งหมวด และข้อ 2ก ให้ของที่เคยปิดจาก AI เป็นชั้น 4 · B ชั้น 1 เฉพาะ op ที่ไม่คืนข้อมูลบุคคล/ความลับ (`privacy.policies.list` `webhooks.list` `apikeys.list` `webhooks.deliveries`) — เหตุผล: เป็นอ่านล้วน ไม่มีคีย์ดิบ/ไม่มี payload
- **D13** `reviews.summary` `reviews.summary.refresh` `reviews.draftReply` — ใช้เครดิต AI ของร้าน
  - A ◀ ไม่เปิดเป็นเครื่องมือ MCP เลย (ตัดตามข้อ 2ก: AI เป็นหน้าที่ของ AI ภายนอก ห้ามเครื่องมือที่ "คิดแทน") — ชั้นที่เสนอไว้เผื่อไว้ = 3 เพราะหักเครดิตทุกครั้ง · B ชั้น 2/1 ตามที่ใบ M2/ผู้สร้างตั้ง — ใช้ไม่ได้เพราะอ่านที่หักเครดิตไม่ใช่ชั้น 1 และหักเงินย้อนไม่ได้ · หมายเหตุ: `reviews.summary` เป็น GET ที่เขียนแคช+เรียกโมเดลตอนแคชหมด (reviews.ts:1121-1190) — เว็บแสดงแล้ว ผลอาจต้องแยก "อ่านแคช" ออกจาก "สร้างใหม่"
- **D14** `segments.delete` — ลบกลุ่มลูกค้า
  - A ◀ ชั้น 4 — เหตุผล: ทะเบียน danger · กติกานับ "ลบ" ชั้น 4 · B ชั้น 2 คู่ย้อน `segments.create` (id ใหม่) — เหตุผล: แคมเปญเก่าเก็บกลุ่มที่แช่แข็งไว้ ไม่เสียหาย · หมายเหตุ: ฐานเปิด `segments.delete` ให้ประตูแอปแล้วด้วย `can: member.customer.read` (ปุ่มเว็บ segments-actions.ts:99 ผ่านด่านอ่าน แล้วบริการ segments.ts:1029-1033 ตรวจต่อ: เจ้าของกลุ่มลบของตัวเองได้ · คนอื่นต้อง `member.promo.manage`) — เมื่อใช้ทาง MCP ที่ทำในนามคีย์ ไม่มี "เจ้าของกลุ่ม" ต้องเป็นคีย์ที่มี `member.promo.manage`
- **D15** `tiers.evaluate` — GET ที่เขียนแคชแถวสมาชิก
  - A ◀ ชั้น 2 (ไม่ต้องมีคำสั่งย้อน — คำนวณซ้ำได้) — เหตุผล: กติกา "อ่านที่เขียนข้อมูลไม่ใช่ชั้น 1" · B ชั้น 1 — เหตุผล: เขียนแค่ `spent12mSatang`/`visits12m` ที่ได้จากข้อมูลจริง ไม่มีใครเห็นต่าง · หมายเหตุ: ฐานเปิดเป็น open แล้ว · เทียบ `members.duplicates.list` ที่ใบ M2 ตั้งชั้น 2 ด้วยเหตุผลเดียวกัน
- **D16** `members.duplicates.dismiss` `sources.touch` — เขียนที่ไม่มีคำสั่งย้อน
  - A ◀ ชั้น 2 + สร้างคำสั่งย้อน (`members.duplicates.undismiss` · `sources.touch` เป็นแถว "แตะแรก" ครั้งเดียวย้อนไม่ได้) — เหตุผล: ผลเล็ก ไม่มีเงิน · B ชั้น 3 (ไม่มีชั้น 2 ถ้าย้อนไม่ได้) — เหตุผล: กติกาชั้น 2 ต้องมีคำสั่งคู่ ไม่มี = สูงกว่า · หมายเหตุ: `sources.touch` ฐานปิดอยู่ (S3) ให้เมื่อแก้ก่อน

### 3.1 ตัวที่ต้องสนใจที่สุด (ผมเรียงตามผลกระทบ)

1. **D13** ผู้คุมต้องตัดสินว่าเครื่องมือที่เรียกโมเดลของเรา (`reviews.summary` ที่เป็น GET `reviews.draftReply` `reviews.summary.refresh`) จะอยู่ใน MCP ไหม — ชนข้อ 2ก โดยตรงและ `reviews.summary` มี tool `review_summary` ให้เลขา/คีย์ใช้อยู่วันนี้
2. **D8** `journeys.create` สร้างแล้วเปิดส่งทันที — ถ้าปล่อยเป็นชั้น 2 AI ภายนอกเริ่มส่งข้อความอัตโนมัติหาลูกค้าได้โดยไม่มีคนกด
3. **D1** `campaigns.create` รับ `scheduledAt` — ส่งจริงตามเวลาโดยไม่ผ่าน `campaigns.send` (ชั้น 4)
4. **D11** `points.adjust` ชั้น 3 หรือ 4 (★ ชุดแรก) และ **D2** `members.create` ชั้น 2 หรือ 3 (★ ชุดแรก)
5. **D4** ธงอ่อนไหวของฟิลด์ผ่าน `fields.update` / `fields.sections.update`

## 4. ชั้น 2 ที่ยังไม่มีคำสั่งย้อนกลับ (และกรณีที่ย้อนด้วยคำสั่งชั้นสูงกว่า)

ชั้น 2 ทั้งหมด 37 ตัว · มีคำสั่งย้อนพร้อมใช้ 31 · **ไม่มี — ต้องสร้าง: 3 ตัว**

| op | ทำไมไม่มีคู่ | ต้องสร้าง |
|---|---|---|
| `journeys.duplicate` | สำเนาปิดไว้เสมอ ไม่ส่งอะไร | (journeys.delete) |
| `members.duplicates.dismiss` | ทำเครื่องหมาย "คนละคน" แล้วคู่นั้นไม่ขึ้นอีก → D16 | (เลิกปฏิเสธคู่) |
| `sources.touch` | บันทึกการแตะช่องทาง · ฐานปิด S3 (ไม่ตรวจสาขา) → D16 | (touch แรกเขียนครั้งเดียวไม่ทับ) |

**ไม่ต้องมีคู่เพราะเขียนแค่แคชที่คำนวณใหม่ได้** (2 ตัว — รอผู้คุมยืนยัน): `members.duplicates.list` `tiers.evaluate`

**ย้อนผ่านระบบอื่น** (1): `reviews.escalate` (ลบการ์ดผ่านบอร์ดงาน)

**ย้อนได้ด้วยคำสั่งที่เป็นชั้นสูงกว่า 2** (3 ตัว — เมื่อเอเจนต์สร้างผิด เอเจนต์เองแก้ไม่ได้ต้องรอคนยืนยัน): `campaigns.create`→campaigns.cancel · `segments.create`→segments.delete · `tiers.create`→tiers.archive

## 5. คำสั่งที่ฐานปิดไว้เพราะช่องโหว่ และคำสั่งที่ไม่ตรวจสาขา — ต้องแก้ก่อนเปิดเป็นเครื่องมือ

แหล่ง: `app-access.ts` ของฐาน (ส่วน closed) + `REQUESTS.md` ของฐาน (รายการ 23 ธ.ค. "ช่องที่มีผลบนทาง AI/MCP ที่ใช้งานอยู่วันนี้") + ที่ผมตรวจเองในโค้ด (ระบุไว้ต่อแถว)

| รหัส | op | เหตุผล | แหล่ง |
|---|---|---|---|
| S1 | `privacy.erase` | คีย์ที่ op ตรวจ (`member.customer.delete`) ไม่ตรงกับเว็บ (`member.privacy.manage` — ผู้จัดการลบถาวรได้) + S3 | ฐาน app-access |
| S2 | `wallet.apply` | ตัดแต้ม/voucher จริงด้วยเลขบิลที่ผู้เรียกส่งเอง ไม่ตรวจสาขา/สิทธิ์ขาย · เว็บไม่มีปุ่ม | ฐาน app-access |
| S3 | `consents.set` · `sources.touch` · `points.balance` · `points.ledger` · `vouchers.redeem` · `vouchers.release` · `reviews.request` | เส้นของสมาชิกรายคนไม่ตรวจสาขา (สองตัวหลัง: `points.balance` คืนล็อตทั้งหมดเกินเว็บ · `points.ledger` เว็บไม่มีจอ) | ฐาน app-access |
| M1 | `members.identities.link` · `members.resolve` | ผูกบัญชีแชทกับสมาชิกคนอื่นได้ด้วยสิทธิ์แก้สมาชิก · `resolve` ผูกจากเบอร์/อีเมลที่รู้ได้ | ฐาน app-access |
| M3 | `coupons.list` · create · update · toggle · validate · issuePerMember · saveToWallet | op ใช้ `member.promo.*` แต่เว็บของคูปองใช้ `coupon.coupon.*` · M2b เพิ่มระบบคูปองทางตรงแล้ว (6 op) — ทางฝั่งสมาชิก (`coupons.*` 7 ตัว) ยังปิด | ฐาน app-access |
| R-1 | `points.balance` · `points.ledger` · `consents.get` · `vouchers.forMember` · `stamps.progress` · `tiers.evaluate` | **เป็นเครื่องมืออ่านที่ใช้งานวันนี้** แต่ไม่ตรวจสาขา (พนักงานสาขา A อ่านของสมาชิกสาขา B ได้) — ฐานใส่ `guard: visibleMember` ให้เฉพาะทางประตูแอป (consents.get · tiers.evaluate · stamps.progress · vouchers.forMember) ไม่ครอบ REST/MCP | ฐาน REQUESTS |
| R-2 | `consents.set` · `reviews.request` · `members.resolve` · `members.identities.link` · `coupons.update` · `coupons.toggle` | หลังกดยืนยัน (ข้อเสนอ) ก็ไม่ตรวจสาขา | ฐาน REQUESTS |
| R-3 | `members.get` | คืน `phone/email/birthDate/gender` ดิบแม้ร้านตั้งเป็นฟิลด์อ่อนไหว และ `externalId` (LINE id) เต็ม (profile.ts:1312-1316,1348) · ผลกับ REST และ `member_get` · **ขัดกับตารางประตู** (ตารางเปิด `members.get` แล้ว แต่ CONTRACT 8.1 ห้ามใช้จนรอบแก้ B1-R2) | ฐาน REQUESTS + CONTRACT 8.1 |
| R-4 | `vouchers.forMember` | คืน `code` เต็ม · **ขัดกับตารางประตู** (ตารางเปิดแล้ว · CONTRACT 8.1 ห้ามใช้จน B1-R2) | ฐาน REQUESTS + CONTRACT 8.1 |
| R-5 | members.list (`f.<ฟิลด์อ่อนไหว>=`) | กรองตามฟิลด์อ่อนไหวทำให้เดาค่าได้ · เกี่ยวกับ `members.search`/`list` ที่ก็เปิดไว้ | ฐาน REQUESTS |
| R-6 | ทุก op ชั้น 4 | ฐานระบุ: ต้องแก้ที่ตัว op (ตรวจการมองเห็นก่อนทำงาน) **ก่อนเปิดคำสั่งชั้น 4 ใดเป็นเครื่องมือ** — ไม่งั้น `privacy.erase` / `wallet.apply` เปิดทาง MCP | ฐาน REQUESTS |
| N-1 | `points.expiring` | `points.expiring` ไม่ตรวจสาขา (WEB-BUGS W1 · ใบแก้ HOTFIX ถูกพัก) — เว็บก็เหมือนกัน · `points.ledger.shop` ตรวจสาขาแล้ว (M2a) | ผมตรวจ: point/service.ts:721 + WEB-BUGS W1 |
| N-2 | `stamps.add` · `stamps.void` · `points.quoteEarn` · `points.credit` · `points.adjust` · `rewards.redeem` · `rewards.fulfil` · `rewards.cancel` · `rewards.redemptions.lookup` · `rewards.redemptions.list` | ไม่ตรวจการมองเห็นสมาชิกตามสาขาเลย (บริการโหลดลูกค้าด้วย tenant+ระบบเท่านั้น) — รายละเอียดข้อ 6 | ผมตรวจในโค้ด (ข้อ 6) |
| N-3 | `stamps.add` | op ไม่ส่ง `requireStaffPin` ให้ `addStamp` ⇒ ใบสะสมตราที่ตั้ง PIN พนักงานไว้ **ข้าม PIN ได้** (จอ native เดิม `staff-app.ts:241` บังคับ PIN + จำกัดครั้งเดา) — ไม่เคยอยู่ในรายงานฐาน | ผมตรวจ: stamp/service.ts:517-521 |

หมายเหตุขอบเขตการตรวจ: ผมตรวจ "ตรวจสาขาเอง" ละเอียดเฉพาะ 22 ตัวชุดแรก (ข้อ 6) · op อื่นที่รับ `{id}` สมาชิก (เช่น `giftcards.*` `points.balance` `members.history` `members.summary` ฯลฯ) **ไม่ได้ตรวจ** — ไม่ควรถือว่าปลอดภัย

## 6. คำสั่งชุดแรกที่จอแอปหน้าร้านจะใช้ (★ 22 ตัว)

นิยาม: **คีย์ op** = `action` ที่ประกาศบน op (REST ของคีย์/ประตูแอปตรวจตัวนี้เมื่อตารางไม่ใส่ `can`) · **บริการตรวจ** = คีย์ที่ service ตรวจซ้ำในโค้ด · **ปุ่มเว็บ** = ที่อยู่ของปุ่ม/หน้า (ไฟล์:บรรทัด) และสิทธิ์ที่มันตรวจ · **สาขา** = op/บริการตรวจการมองเห็นสมาชิกตามสาขาเองไหม · อ่านโค้ดแล้วทุกแถว (ไม่ได้รันข้อสอบ/ไม่ได้ลองจอจริง)

| ★ op | ชั้น | ประตูแอปวันนี้ | คีย์ op / บริการตรวจ | ปุ่มเว็บ + สิทธิ์ที่เว็บตรวจ | ตรวจสาขาเอง? / guard | สิทธิ์ไม่ตรงเว็บ / ข้อควรระวัง |
|---|---|---|---|---|---|---|
| ★ `members.search` | 1 | open (ไม่มี `can`) | `member.customer.read` · บริการ `listMembers` ตรวจ `canReadMember` (คีย์ `member.*` ตัวใดก็ได้) list.ts:98 | หน้า `members` page.tsx:81 `listMembers` · เว็บตรวจ `canReadMember` เท่านั้น | **ใช่** (list.ts:155,195 `isUnitScoped`/`coversUnit`) | op เข้มกว่าเว็บ: พนักงานที่มีแค่ `member.loyalty.stamp` ค้นที่เว็บได้ (access.ts:98-105 ตั้งใจ) แต่ประตูแอปไม่ผ่านเพราะต้องมี `member.customer.read` → ถ้าต้องการให้พนักงานประทับตราค้นสมาชิกได้ ต้องใส่ `can` (ไม่รั่ว แต่ใช้งานไม่ได้) · `?f.<ฟิลด์อ่อนไหว>=` เดาค่าได้ (R-5) |
| ★ `members.brief` | 1 | open (ไม่มี `can`) | `member.customer.read` · บริการ `briefFor` ตรวจ `canReadMember` profile.ts:1405 | `briefForAction` members-actions.ts:76 (gate :21-33 ตรวจ `canReadMember`) | **ใช่** (profile.ts:1410 `assertVisible` ต่อคน · ไม่เห็น = ตัดทิ้งเงียบ) | เหมือน members.search: op เข้มกว่าเว็บ · ทะเบียนว่า "ไม่เปิดเป็น tool" (`dup_summary`) |
| ★ `members.get` | 1 | open (ฐานเปิด แต่ CONTRACT 8.1 ห้ามใช้จน B1-R2) | `member.customer.read` · บริการ `getMember360` ไม่ตรวจคีย์เอง (คนเรียกต้องผ่าน gate) | หน้าโปรไฟล์ `members/[memberId]/page.tsx:46` (`canReadMember`) :50 `getMember360` | **ใช่** (profile.ts:1178-1180 `assertVisible`) | **คืนข้อมูลเกินเว็บ** (R-3: เบอร์/อีเมล/วันเกิด/เพศดิบ + LINE id เต็ม แม้ตั้งอ่อนไหว) · เขียนแถวบันทึกการเข้าถึงเมื่อเปิดฟิลด์อ่อนไหว (profile.ts:1252) · op เข้มกว่าเว็บเรื่องคีย์ |
| ★ `members.create` | 3 ? | open | `member.customer.create` · บริการ `createMember` ตรวจคีย์เดียวกัน profile.ts:686 | หน้า `members/new` page.tsx:25-26 (`canReadMember` + `member.customer.create`) · `createMemberAction` members-actions.ts:40 | ไม่เกี่ยว (สร้างใหม่) — สาขาหลักตรวจ `assertUnitAllowed` (profile.ts:713) · ถ้าเบอร์/อีเมลซ้ำคืน `briefOf(คนเดิม)` **ไม่ตรวจการมองเห็น** (เหมือนเว็บ) | ตรงเว็บ · ไม่ต้อง guard (ไม่มี id) |
| ★ `fields.layout` | 1 | open (`includeArchived` ต้อง `member.settings.manage`) | `member.customer.read` · บริการ `listLayout` ไม่ตรวจคีย์ | หน้า `members/new` page.tsx:30 `listLayout` | ไม่เกี่ยว (ไม่มีข้อมูลสมาชิก) | ตรงเว็บ (op เข้มกว่าเล็กน้อย: ต้องคีย์อ่านสมาชิก) |
| ★ `stamps.progress` | 1 | open (`can member.customer.read` + `guard visibleMember`) | `member.loyalty.read` (ฐานแทนด้วย `member.customer.read` ตามเว็บ) · บริการ `progressFor` ไม่ตรวจคีย์/สาขา stamp/service.ts:1048 | ในหน้าโปรไฟล์ `members/[memberId]/page.tsx:63` `getWallet` (wallet.ts:316 → `assertVisible` :323) | **ไม่** (progressFor โหลดลูกค้าด้วยระบบเท่านั้น) → **ต้อง `guard: visibleMember`** (ฐานใส่แล้ว) | ตรงเว็บเมื่อมี guard · REST/MCP ปัจจุบันไม่มี guard (R-1) |
| ★ `stamps.cards.list` | 1 | undecided | `member.loyalty.read` · บริการ `listCards` ไม่ตรวจคีย์ | หน้า `stamps` page.tsx:28 (`canReadMember`) :31 `listCards` | ไม่เกี่ยว (บัตรเป็นของร้าน ไม่ใช่รายคน) | ตรงเว็บ (op เข้มกว่า) · ไม่ได้ไล่ว่า `toDto` ซ่อน PIN ได้ทุกกรณี (stamp/service.ts:387-390 บอกซ่อนเมื่อไม่ส่ง actor ที่มี `manage`) |
| ★ `stamps.add` | 3 | undecided | `member.loyalty.stamp` · บริการ `assertCanStamp` stamp/service.ts:522 (`member.loyalty.stamp` + `allowStaffScan` ของใบ) | **เว็บไม่มีปุ่ม** (`addStampAction` stamp-actions.ts:109 มีแต่ไม่มีใครเรียกจากจอ) · จอ native เดิม member/staff-app.ts:241 (บังคับ PIN ของใบ + จำกัดครั้งเดา :221-232) | **ไม่** → **ต้อง `guard: visibleMember`** (`{id}` = สมาชิก ใช้ guard ที่มีอยู่ได้) | **PIN ถูกข้าม** (N-3: op ไม่ส่ง `requireStaffPin`) · `unitId` ผู้เรียกส่งเอง ไม่ผูกกับสาขาของ actor · ไม่มีเว็บเทียบ ⇒ ต้องใช้ทางเกณฑ์ "op ที่เว็บไม่มีปุ่ม" (CONTRACT 8.1) |
| ★ `stamps.void` | 3 | undecided | `member.loyalty.manage` · บริการ `assertManage` stamp/service.ts:231 | **เว็บไม่มีปุ่ม** (`voidStampEventAction` stamp-actions.ts:135 ไม่มีผู้เรียก) · จอ native เดิมไม่มี | **ไม่** · `{id}` = รหัสเหตุการณ์ตรา **ไม่ใช่สมาชิก** → `visibleMember` ใช้ไม่ได้ ต้องเขียน guard ใหม่ที่หาสมาชิกจากเหตุการณ์ | คีย์ manage แคบกว่า stamp (ตั้งใจ) · รางวัลที่จ่ายแล้วไม่ถูกเรียกคืนอัตโนมัติ |
| ★ `points.quoteEarn` | 1 | undecided | `member.point.read` · บริการ `computeEarn` ไม่ตรวจคีย์ · โหลดลูกค้าด้วย tenant เท่านั้น point/rules.ts:262 | **เว็บไม่มีปุ่ม** (ใช้ตอนขายใน POS) | **ไม่** · `customerId` อยู่ใน **body** ไม่ใช่ path → `visibleMember` (อ่าน `params.id`) ใช้ไม่ได้ ต้อง guard ที่อ่าน `input.customerId` | ไม่แตะข้อมูล (อ่านล้วน) แต่ถามได้ว่าคนนอกสาขา "จะได้กี่แต้ม" · ไม่เช็กว่าลูกค้าอยู่ในระบบสมาชิกนี้ |
| ★ `points.credit` | 3 | undecided | `member.point.adjust` · บริการ `adjustWithApproval` ตรวจ `canReadMember` + เพดาน adjust.ts:195,165-168 | ปุ่มบนหน้า `points/adjust` (PointAdjustForm.tsx:50 → `adjustPointsAction` points-actions.ts:145) · เว็บตรวจ **แค่ `canReadMember` + เพดาน** (page.tsx:24) | **ไม่** → **ต้อง `guard: visibleMember`** (`{id}` = สมาชิก) | op เข้มกว่าเว็บ: พนักงานที่เว็บปรับได้ภายในเพดาน (ไม่ต้องมีคีย์ปรับแต้ม) จะถูกประตูแอปปฏิเสธถ้าไม่มี `member.point.adjust` · เพดาน: OWNER ไม่จำกัด · MANAGER เกิน = ขออนุมัติ · STAFF เกิน = ปฏิเสธ |
| ★ `points.adjust` | 4 ? | undecided | `member.point.adjust` · บริการเดียวกับ credit (หัก/เพิ่ม · `confirm:true` + เหตุผล) | เหมือน points.credit (ปุ่มเดียวกันทั้งแจก/หัก — A027/A028) | **ไม่** → **ต้อง `guard: visibleMember`** | เหมือน points.credit · มี tool รุ่นแรก `point_adjust` ใช้ได้เฉพาะเลขาในแอป |
| ★ `rewards.list` | 1 | undecided | `member.loyalty.read` · บริการ `listRewardsV2` ไม่ตรวจคีย์ | หน้า `rewards` page.tsx:27 (`canReadMember`) :33 `listRewardsV2` | ไม่เกี่ยว (แคตตาล็อกของร้าน) | ตรงเว็บ (op เข้มกว่า) |
| ★ `rewards.redeem` | 3 | undecided | `member.loyalty.read` (!) · บริการ `assertRedeem` ตรวจ `member.loyalty.read` v2.ts:72-81 · คีย์ READONLY ถูกปฏิเสธเพิ่ม | `redeemRewardAction` reward-actions.ts:100 ตรวจ `member.loyalty.read` ตรงกัน · **แต่ไม่มีปุ่มในจอ** (forms.tsx ใช้ action ตัวเก่า `actions/systems`) | **ไม่** → **ต้อง `guard: visibleMember`** | สิทธิ์ "อ่าน" ใช้จ่ายแต้ม/ตราแทนสมาชิกได้ — ตรงเว็บ (ถ้ามีปุ่ม) แต่เป็นช่องที่ควรเสนอคีย์ใหม่ (`member.loyalty.redeem`?) ก่อนเปิด · `unitId` ผู้เรียกส่งเอง |
| ★ `rewards.redemptions.list` | 1 | undecided | `member.loyalty.read` · บริการ `listRedemptionsV2` ไม่ตรวจคีย์ | หน้า `rewards/redemptions` page.tsx:22 (`canReadMember`) | **ไม่** — คืนชื่อสมาชิก/รหัสของทุกสาขา (v2.ts:685-720 กรองได้แค่ `fulfilledUnitId`) — **เว็บก็เหมือนกัน** (ไม่ตรงกับการตรวจสาขาของหน้าสมาชิก) | ข้อมูลบุคคลข้ามสาขา: เข้าข่าย W1 แต่ไม่มีใน WEB-BUGS · ต้อง `guard` แบบกรองแถว (ไม่ใช่แบบ `{id}`) |
| ★ `rewards.redemptions.lookup` | 1 | undecided | `member.loyalty.fulfil` · บริการ `lookupRedemption` ไม่ตรวจคีย์ซ้ำ v2.ts:627 | หน้า `rewards/fulfil` page.tsx:22 (`canReadMember` + `member.loyalty.fulfil`) · `lookupRedemptionAction` reward-actions.ts:123 (`member.loyalty.fulfil`) · RewardFulfilPanel.tsx:39 | **ไม่** (ต้องมีโค้ด/QR ของใบแลก ไม่ใช่การไล่ดู — คืนชื่อ/รหัส/ระดับของสมาชิกสาขาใดก็ได้) | คีย์ตรงเว็บ · ค่าที่คืนไม่ตรวจสาขาเหมือนเว็บ · ไม่รั่วว่ามีโค้ดไหม (คืน `null`) |
| ★ `rewards.fulfil` | 3 | undecided | `member.loyalty.fulfil` · บริการ `assertFulfil` v2.ts:84 | `fulfilRewardAction` reward-actions.ts:134 (`member.loyalty.fulfil`) · RewardFulfilPanel.tsx:55 | **ไม่** · `{id}` = รหัสใบแลก (ไม่ใช่สมาชิก) → ต้อง guard ที่หาสมาชิกจากใบแลก · ตรวจสาขาเฉพาะ "ของรางวัลนี้รับได้เฉพาะสาขา" (`reward.unitIds` v2.ts:497-499) กับ `unitId` ที่ผู้เรียกส่งเอง | คีย์ตรงเว็บ · ไม่ได้ผูก `unitId` กับสาขาของ actor |
| ★ `rewards.cancel` | 3 | undecided | `member.loyalty.fulfil` · บริการ `assertFulfil` v2.ts:565 | `cancelRewardAction` reward-actions.ts:147 (`member.loyalty.fulfil`) · RewardFulfilPanel.tsx | **ไม่** · เหมือน fulfil · ไม่มีตรวจสาขาเลย | คีย์ตรงเว็บ · คืนแต้ม/ตรา/สต็อก (ย้อนไม่ได้ด้วยคำสั่งเดียว) |
| ★ `wallet.get` | 1 | undecided | `member.customer.read` · บริการ `getWallet` ตรวจการมองเห็น wallet.ts:323 | หน้าโปรไฟล์ `members/[memberId]/page.tsx:63` `getWallet` (ตัวเดียวกัน) | **ใช่** (wallet.ts:323 `assertVisible`) | ตรงเว็บ (op เข้มกว่าเรื่องคีย์) · พร้อมเปิดมากที่สุดในกลุ่มที่ฐานยังไม่ตัดสิน (ต้องดูว่าคืน voucher `code` เต็มไหมเทียบหน้าเว็บ — ไม่ได้ตรวจ) |
| ★ `vouchers.forMember` | 1 | open (`can member.customer.read` + `guard visibleMember` + `fields.status:[]`) แต่ CONTRACT 8.1 ห้ามใช้ | `member.promo.read` · บริการ `listForCustomer` ไม่ตรวจคีย์/สาขา voucher/service.ts:1195 | ในหน้าโปรไฟล์ page.tsx:63 `getWallet` | **ไม่** → ฐานใส่ `guard: visibleMember` ให้ประตูแอปแล้ว (REST/MCP ไม่มี) | **คืน `code` เต็มเกินหน้าเว็บ** (R-4) — ขัดตารางกับ CONTRACT 8.1 |
| ★ `points.expiring` | 1 | undecided | `member.point.read` · บริการ `expiringForMemberSystem` ไม่รับ actor point/service.ts:721 | หน้า `points/expiring` page.tsx:30 (`canReadMember`) | **ไม่** — พนักงานจำกัดสาขาเห็นชื่อ/แต้มของคนนอกสาขา (WEB-BUGS W1 · ใบแก้พัก) — **เว็บก็รั่วเหมือนกัน** · แถวสูงสุด 300 ล็อต | ไม่มี `{id}` → `visibleMember` ใช้ไม่ได้ ต้องแก้ที่บริการ (ประตูห้ามแก้ op) · ควรรอ HOTFIX ก่อนเปิด |
| ★ `reviews.list` | 1 | undecided | `member.review.read` · บริการ `listReviews` ตรวจ `canReadMember` reviews.ts:927 (`requireRead`) | หน้า `reviews` page.tsx:34 (`canReadMember`) · ปุ่มตอบใช้ `member.review.reply` (:87) | **ใช่** (reviews.ts:929 `unitScopeWhere` + คอลัมน์สาขา) | ตรงเว็บ (op เข้มกว่าเรื่องคีย์ — ต้องมี `member.review.read`) |

### 6.1 สรุปจาก 22 ตัว

- **ไม่ตรวจสาขาเอง (13 ตัว):** `stamps.progress` (ฐานใส่แล้ว) · `vouchers.forMember` (ฐานใส่แล้ว) · `stamps.add` · `points.credit` · `points.adjust` · `rewards.redeem` — ใช้ `visibleMember` ที่มีอยู่ได้ (path `{id}` = สมาชิก) · **ต้องเขียน guard แบบอื่น:** `stamps.void` (id = เหตุการณ์ตรา) · `rewards.fulfil` `rewards.cancel` (id = ใบแลก) · `rewards.redemptions.lookup` (ค้นด้วยโค้ด) · `points.quoteEarn` (`customerId` ใน body) · **กรองแถวที่บริการ ไม่ใช่ guard:** `rewards.redemptions.list` `points.expiring`
- **ตรวจสาขาเอง (ไม่ต้อง guard):** `members.search` `members.brief` `members.get` `wallet.get` `reviews.list` · ไม่เกี่ยวกับสมาชิกรายคน: `fields.layout` `stamps.cards.list` `rewards.list` `members.create`(ตรวจสาขาหลักตอนตั้ง)
- **สิทธิ์ไม่ตรงเว็บ:** (ก) เว็บใช้ "คีย์ `member.*` ตัวใดก็ได้" (`canReadMember`) สำหรับอ่านทุกจอ แต่ op ใช้คีย์เฉพาะ — op **เข้มกว่า** จึงไม่รั่ว แต่พนักงานที่มีสิทธิ์เฉพาะทาง (เช่น แค่ประทับตรา) จะใช้ `members.search` ผ่านประตูแอปไม่ได้ · (ข) `points.credit`/`points.adjust`: เว็บปรับแต้มได้ด้วย `canReadMember` + เพดาน — op ต้องมี `member.point.adjust` · (ค) `rewards.redeem`: ใช้คีย์ **อ่าน** ใช้จ่ายแต้ม (ตรงเว็บแต่ควรทบทวน) · (ง) `stamps.add` ข้าม PIN · (จ) `members.get` `vouchers.forMember` คืนเกินเว็บ
- **ไม่มีหน้าเว็บเทียบ (ต้องใช้เกณฑ์ "op ที่เว็บไม่มีปุ่ม" ของ CONTRACT 8.1 + ข้อสอบก่อน + ผู้ตรวจอิสระ):** `stamps.add` `stamps.void` `points.quoteEarn` `rewards.redeem` (เว็บมี action แต่ไม่มีปุ่ม)
- **ชั้น 3 ในชุดแรก (คนแตะยืนยันในแอปเมื่อทำผ่าน MCP):** `members.create` (?) `stamps.add` `stamps.void` `points.credit` `rewards.redeem` `rewards.fulfil` `rewards.cancel` · **ชั้น 4:** `points.adjust` (?) — จอแอปที่คนกดเองไม่ได้รับผลกระทบจากชั้น (ชั้นกำกับเฉพาะ MCP)

## 7. มติผู้คุม (24 ธ.ค.) — ตัดสิน D1–D16
ยึด CONTRACT ข้อ 3 "ไม่แน่ใจ ⇒ ชั้นที่สูงกว่า": **รับตัวเลือก A ทุกข้อ (D1–D16)** · ลดชั้นภายหลังได้เมื่อมีหลักฐานและเจ้าของเห็นชอบ ไม่ลดเอง
- D1 เครื่องมือ MCP ของ `campaigns.create/update` ไม่รับ `scheduledAt` · ถ้ากลไกของฐานตัดช่องไม่ได้ ⇒ ชั้น 4 ทั้งคู่
- D8 เครื่องมือ MCP ของ `journeys.create` ต้องสร้างแบบปิด (`enabled:false`) เสมอ ถึงอย่างนั้นยังชั้น 4
- D13 ไม่เปิดเป็นเครื่องมือ MCP (CONTRACT 2ก) · tool `review_summary` ที่มีอยู่ = งานซ่อน AI ของฐาน ไม่แตะเอง
- D15 `tiers.evaluate` และ `members.duplicates.list` = ชั้น 2 ไม่ต้องมีคำสั่งย้อน (แคชคำนวณซ้ำได้)
- D16 สร้าง `members.duplicates.undismiss` และคู่ย้อนของ `journeys.duplicate` (= `journeys.delete` ถ้ายังไม่มี) เมื่อถึงจอของเรื่องนั้น · `sources.touch` = ชั้น 3

ก่อนเปิดเป็นเครื่องมือหรือเปิดประตูแอป (เงื่อนไขรายตัวของชุดแรก ★):
- ใส่ `guard: visibleMember` (หรือ guard เฉพาะ) ให้ครบ 13 ตัวที่ไม่ตรวจสาขา (ข้อ 6.1) · `rewards.redemptions.list` `points.expiring` ต้องกรองแถวที่บริการด้วยพารามิเตอร์เสริม (ไม่เปลี่ยนผลหน้าเว็บ)
- `stamps.add` ต้องบังคับ PIN ของบัตรเท่ากับจอแอปเดิม (`requireStaffPin`)
- `members.search` `members.brief`: ใช้ `can` ในตารางประตูให้เท่าปุ่มเว็บ (คีย์ `member.*` ตัวใดก็ได้) — พนักงานที่มีแค่สิทธิ์ประทับตราต้องค้นสมาชิกได้
- `members.get` `vouchers.forMember`: รอ B1-R2 ของฐาน (ตาราง open แต่ CONTRACT 8.1 ห้ามใช้ — ถามฐานแล้วใน REQUESTS)
