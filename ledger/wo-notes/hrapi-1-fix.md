# HRAPI-1-FIX — รอบแก้ของตัวอ่านหลัก + กติกา "ข้อความส่วนตัว" (22 ธ.ค. 2569 · `wip/hr-api-1fix` · ฐาน 5dcdc7344)

ที่มา: ผลตรวจอิสระ `/tmp/hr-api/hrapi-1-review.md` + มติผู้คุม · 53 op (เพิ่มตัวเดียว `labor.headcount`) · วิธีประกาศ `hr.private` อยู่ใน `hrapi-0.md` ข้อ 5b
ตรวจในโค้ดก่อนแก้ทุกข้อ: จริงทุกข้อ **ยกเว้นครึ่งหนึ่งของ F9** — ตัวอ่าน (`availability.ts viewOf`) กรองกะและผู้แทนตามสาขาของผู้ดูอยู่แล้ว จึงไม่ได้เพิ่มตัวกรองซ้ำ มีข้อสอบยืนยัน (T10)

## baseline ของหัวที่เพิ่งรวม (5dcdc7344 · ก่อนแก้)
seed 33/34 (D1 เดิม) · api-0 27/27 · api-0b 25/25 · api-1 16/16 · api-5 21/21 · api-svc 396/396 · h4.8 48/48 · h4.3 43/43 · ai-skills 23/23 · tools-batch-b 98/98 · fitness 63/63 · fitness:hr 9/9 · h1.2 72/73 (S6.4)
⇒ การรวมไม่ทำอะไรพัง ไม่มี commit "merge —"

## ข้อที่พบ → ที่แก้ → ข้อสอบ (`qc-hr-api-1b.mts` = API1B-*)
| ข้อ | ที่แก้ | ข้อสอบ |
|---|---|---|
| B1 | กติกา `hr.private` ใน `access.ts` `op.ts` `tools.ts`: `true`/ฟังก์ชัน = ปฏิเสธในห้องที่มีคนอื่น · `{strip}` = ตัดช่อง + `withheld` · `{none}` = บอกเหตุผล · ไม่ประกาศ = โหลดไม่ขึ้น บอกชื่อ op และช่อง · `lifecycle.get` ปฏิเสธ · corrections/swaps/OT/requests ตัดเหตุผล | D1 T1 S1 · api-1 H1 |
| B2 | CERT = เงิน · คนถามชนิดที่ไม่ใช่เงิน: ส่ง `types` ที่ตัดชนิดเงิน + `pay: false` ⇒ ตัวนับ total decidable partialTypes monthClosed ตรงกับที่แสดง | T2 |
| B3 | `status=ENDED` ของคีย์ต้องมี `hr.employee.write` (REST + MCP) · คนไม่กระทบ | T3 |
| F1 | กรองแถวตามสาขาของวันไทยของแถว (`read-scope.ts dayInScope`) | T4 |
| F2 | คีย์ไม่ได้คนพ้นสภาพ นับใหม่จากแถวที่ส่ง | T5 |
| F3 | `workEntries.days` → `hr.payrun.read` ออกจาก ratchet | T6 · api-1 S1 L1 |
| F4 | `totals` ทั้งเดือน ไม่ส่งนาทีที่เป็น 0 · ทุกผลที่ส่งไม่ครบมี `cut: { list, shown, of?, message }` (รวมเพดานของตัวอ่าน และ `capHrToolResult` ของเครื่องมือเดิม) | T6 D3 T9 T11 |
| F5 | `employeeLineStatus(…, { readOnly: true })` — ไม่ปิดการผูก ไม่ลง audit | T7 |
| F6 | ใช้ `visibleTypes` ของกล่องคำขอ (export) · ชนิดที่ไม่เห็น = ปฏิเสธ | T8 |
| F7 | ผลถูกตัด = ลบ `nextCursor` และ `page.hasMore` | D3 T9 |
| F8 | `rate: "report"` ของ `requests.list` `attendance.recomputeNeeded` | D3 (ค่าประกาศ) |
| F9 | `needs: ["hr.roster.read"]` · ผู้แทน ≤ 5 + `candidateCount` | T10 |
| N1 | `staffMessaging` → `lineNotify` (ชื่อจริงของค่าตั้ง) เปิดด้วย `exposes` · ชั้นที่สองตัดเพิ่ม `body` `…reasonCode` `lineNotify/lineName/…` | D2 |
| N2 | คีย์ไม่ได้ `noteCount` | N11 |
| N5 N9 | hint ของ OT · ข้อความเอกสารเรื่องคนพ้นสภาพ/เพดาน | เอกสาร |
| N6 | `employeeId` ไม่รู้จัก/ไม่เคยอยู่สาขาที่ดูแล = 404 · เคยยืมตัวเข้าสาขา = ได้รายการ | N6 |
| N7 | บริการคืน `capped` (เพดานเดิม) → `truncated` | T11 (ใส่แถวจริงถึงเพดานทั้ง 6 ตัว รวม 20,000 แถว) |
| N8 | `endedAmong(ids)` / `findFirst` แทนโหลดทั้งทะเบียน | T5 T6 |
| N10 | `labor.headcount` GET /labor/headcount · `hr_labor_headcount` · หน้าตารางกะแสดงส่วนนี้ให้ผู้จัดการจริง (ชิป จัด/ต้องการ + แผงความต้องการคน) | N10 |
| N11 | คำตอบที่มี CERT ลง audit (`certCount`) | N11 |
| T12 | OT ของคนยืมตัว: เห็นแถว ยอดเป็น null (โค้ดเดิมถูกแล้ว) | T12 |
| G1 | ข้อสอบพิมพ์รายชื่อ op ที่ถูกตัด (ตอนนี้ไม่มี) และบังคับให้บอก `cut` | api-1 G1 |

N3 N4 = ไม่มีมติให้แก้

## ORACLE-EDIT
- h1.2 S6.4: ยกเว้นเฉพาะค่าคงที่ `BLOCKED` / `NEVER` ใน `hr/api/output.ts`
- h4.8-lib `BAD_KEY`: ยกเว้นชื่อ `lineNotify` ตรงตัว
- api-0 / api-0b: op ปลอมประกาศ `hr.private` · api-0b C2 ไม่ตรวจเลข "100" ใน `proposalId` (สุ่มเจอแล้วแดงจริงหนึ่งครั้ง)

## แก้นอก `hr/api`
`hr/line-link.ts` (ตัวเลือก readOnly) · `hr/judge.ts` `hr/lifecycle.ts` (`capped` เพิ่มเมื่อชนเพดานเท่านั้น) · `hr/inbox.ts` (export) · `hr/ai-rules.ts` (ข้อความ + `cut`) · นอก HR: `ai/skills.ts` (+1 ชื่อเครื่องมือ)

## สิ่งที่ใบ 2 / 3 / 4 / 5 ต้องเพิ่มหลังรวม (ทะเบียนโยนบอกทีละ op)
1. op ที่มีเครื่องมือและมีช่องข้อความอิสระใน `exposes` หรือใน input ของงานเขียน (ชื่อลงท้าย reason/note/remark/comment/symptom/memo/title/body/message/content/detail/description/purpose · `reasonCode` · หรือ `.max()` เกิน 100) ต้องมี `hr.private`
   อ่านสาขาอื่นอย่างเดียว (22 ธ.ค. ~03:20): `wip/hr-api-24fix` (ใบ 2–4) อยู่บน ebb23d0e1 แล้วและประกาศครบตามนี้
   - **ใบ 2**: `corrections.create` `otRequests.create` (ช่อง `requestNote`) = `true`
   - **ใบ 3**: op ตัดสินที่รับเหตุผล — ตัดสินใบลา/กล่องคำขอ/เพิกถอน = `true` หรือฟังก์ชัน · ที่การ์ดใช้ `privateLine` และเรื่องไม่ลับ = `{ none }`
   - **ใบ 4**: `employees.offboard` (`reasonCode` + `note`) `notes.create` (`title` + `body`) `pin.clear` (danger + `reason`) = `true` · `apiKeys.revoke` = `{ none }`
   - **ใบ 5**: ทำให้แล้ว — ตัวเดียวคือ `lifecyclePolicy.put` (`{ none }`) · `wip/hr-api-5fix` ยังไม่มี commit นี้ ตอนรวมต้องคงบรรทัด `private` ไว้
   - `wip/hr-api-6` ก็ยังไม่มี commit นี้
   - ⚠️ ทะเบียนจับจากชื่อช่อง/ความยาวเท่านั้น: การ์ดที่บอกเรื่องส่วนตัวจาก **ข้อมูลเดิม** (เช่น ประเภทการลา "ลาป่วย") ผู้สร้างต้องใส่ `private` เอง
2. ใช้ `body` · `reasonCode` · `lineName` ฯลฯ ในคำตอบ ต้องใส่ชื่อใน `exposes` ไม่งั้นช่องหาย
3. op ปลอมในข้อสอบที่มี `reason`/`note` ต้องมี `private` ด้วย · สแกนที่เทียบผลเครื่องมือกับ REST ให้ตัด `cut` `withheld` ออก

## ข้อสังเกตถึงผู้คุม
- `labor.headcount` อยู่บน `hr.roster.read` ตามมติ ⇒ คีย์ `hr-read` ที่ออกไปแล้วได้จำนวนคนรวมกะร่าง และจำนวนที่ต้องการ (คิดจากยอดขายคาดการณ์ ไม่มียอดขาย) ทันที — ของใหม่สำหรับคีย์เหล่านั้น
- คนที่ถาม `type=CORRECTION` ไม่ได้ `monthClosed` แม้ในแชทส่วนตัว (ตามมติ B2) · ไม่ระบุ type ในแชทส่วนตัวยังได้
- เครื่องมือเขียนมือเดิมที่มีเพดานแถวของตัวเอง (50 แถว ฯลฯ) ยังบอกแค่ `truncated: true` ไม่มี `cut` — ไม่ได้แก้

## ผล
- ที่ 9f5d7f841 (โค้ดตัวสุดท้าย): api-1b 20/20 · api-1 16/16 · api-0 27/27 · api-0b 25/25 · fitness 63/63 · fitness:hr 9/9 · `gen-hr-api-docs --check` ผ่าน · typecheck (studio) `head=9f5d7f841` errors=0 (ใช้ 2 รอบ — รอบแรก ebb23d0e1 ก็ 0)
- ที่ ebb23d0e1 / 4a6aabf2c (ก่อนบรรทัด `reasonCode` ใน op.ts — ไม่ได้รันซ้ำ): api-5 21/21 · api-svc 396/396 · h4.8 48/48 · h4.3 43/43 · mcp-platform 76/76 · ai-proposals 16/16 · ai-skills 23/23 · tools-batch-b 98/98 · h2.11 70/70 · h1.2 73/73 · h2.5 79/79 · h4.4 86/86 · h4.5 90/90
- แดงของเดิม: seed-hr-qc 33/34 (D1) · h4.2 56/57 (S1.7 เทียบ diff ของ fitness.mts กับฐาน)
- ลองทำโค้ดเสีย 22 จุด (รันเฉพาะ api-1b ทุกจุดแดง): B1 ปฏิเสธ/ตัดช่อง/บังคับประกาศ · B2 cert/types/monthClosed · B3 · F1 · F2 · F3 · F4 นาที 0/`cut` · F5 · F6 · F7 · F9 needs/เพดาน · N2 · N6 · N7 · N10 · N11 — ไม่ได้ทำกับ F8 N1 N5 N8 N9

## ยังไม่ได้ตรวจ
- โมเดลจริง/ลูกข่าย MCP จริง · หน้าจอ · ยอดขาย POS จริงกับ `needed` ของ headcount (ร้านทดสอบไม่มี POS ผูกสาขา ⇒ `needed` = null ทุกชั่วโมง เทียบกับตัวอ่านของจอได้เฉพาะจำนวนที่จัด)
- F8 ไม่ได้ยิงจนชนเพดาน 30/นาที · โหลดตามจริงของตัวอ่านหนัก
