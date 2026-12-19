# wo-notes · TRIPS A2.3 รอบ a — พอร์ทัลเอเจนซี่จอใหญ่ (บริการอ่าน · ระดับเต็ม)

ฐาน: `wip/trips-a2.3-brief` @15d225ec3 · ใบ `ledger/trips-briefs/A2.3-current.md` §2 + มติรอบ 1–3 + มติเพิ่มของผู้คุม (cursor มองไม่เห็น ⇒ VALIDATION · desk.todo = portalHome · PAY_NOW hold หมดเวลาไม่นับ/ไม่ได้ QR · counts = จำนวนแถวจริงต่อชิป · เงิน CSV "7181.50" · หัวไทย · คีย์ `items`)

## ไฟล์ต่อหัวข้อ
- ตัวห่อ 7 ตัว (SN-1): `src/lib/platform/agent-auth.ts` (ต่อท้ายบล็อก A2.2a · portalCall เดิม) · `src/lib/modules/agency/agent-side.ts` (ส่งออก)
- บริการ: `src/lib/modules/agency/agent-portal.ts` — แยกแกน `homeCoreOf` / `alertsCoreOf` (ไม่เรียกถัง · portalHome/portalAlerts = ถัง + แกน ผลเดิม) · `portalDeskOf` `portalTableOf` `portalExportOf` `portalStatementsOf` `portalStatementOf` `portalPayOf` `portalQuotaOf` · ถังส่งออก `PORTAL_EXPORT_LIMITS`
- VM บริสุทธิ์: `src/lib/modules/agency/portal-core.ts` — `portalRowMoneyOf` (§2.3) · `portalUsedBpOf` (MINOR 5) · `portalDaysBetween` · `portalDeskAlertOf` (D11) · `portalCsvText` (M5) · `portalBahtText` · `portalExportCsvOf` (BOM + CRLF · หัว th/en · ฝ่ายบัญชีไม่มีคอลัมน์ชื่อ · บรรทัดแจ้งตัดท้ายไฟล์)
- ใบแจ้งยอด: `src/lib/modules/agency/agent-money-statement.ts` — `myStatementsOf` `myStatementOf` `myOpenStatementsOf` (ctx SYSTEM · ผ่าน statementsPageOf/statementDetailOf เดิม · F18.4)
- ตัวอ่าน trips: `src/lib/modules/trips/agency-portal-read.ts` — `awaitingSatang` ในลูปเดิมของ agentSalesOf (M2) · `agentBookingsOf({money:true, holds, counts})` (money:false = SELECT เดิมทุกไบต์) · D11 `holdId`/`decision` ในแถวดิบของฟีด · `agentQuotaOf` (คิวรีเดียว) · `src/lib/modules/trips/index.ts` (ส่งออก)
- route: `src/app/agent/[shop]/bookings/export/route.ts` (`export const GET = agentRoute(…)` + `withAgentToken`) · `scripts/fitness.mts` F18.5 + `agentQuotaOf`

## ผลตรวจ
- `qc-trips-a2.3a` 75/77 สามรอบ (แดง X-8 X-10 = ข้อสอบ ดูล่าง) · `qc-trips-a2.2a` 89/89 · `qc-trips-a2.1a` 114/114 · `qc-trips-a2.2b-svc` 19/20 (PC-4 ดูล่าง) · `pnpm fitness` ไม่มี ❌ · typecheck ในเครื่อง 0 error
- ตัวเลขภาระ (ℹ️ ของข้อสอบ): desk 47−4 (งบ 44) · table 10−4 · statements 8−4 · statement 11−4 · pay 13−4 · quota 6−4 · ส่งออก 2,000 แถว 10 คิวรี (ฐาน 4) · desk KBIG = KQ = 38 คิวรี · KA 539–612 มิลลิวิ · 20,000 การจอง (R-6 จดตัวเลข · ไม่กักใบ): table 2.4 วิ · export 2.1 วิ · desk 2.3 วิ

## คำอ้างข้อสอบผิด (หลักฐาน · ไม่ได้แก้ไฟล์ข้อสอบ)
1. **X-10 เช็ก BOM ด้วย `res.text()` ไม่ได้ทุกการสร้าง** — Fetch spec "UTF-8 decode" ตัด BOM ทิ้งเสมอ: `node -e 'new Response("﻿abc").text().then(t=>console.log(t.charCodeAt(0)))'` ⇒ 97 (แม้ส่ง BOM สองตัวก็ได้ 97) · route ของผมส่ง BOM จริง (สตริงเดียวกับ `portalExport().csv` ที่ X-1 ผ่าน `csv.charCodeAt(0) === 0xFEFF`) · ข้อสอบได้ 3619 (= "ร" ตัวแรกของหัว) เพราะ BOM ถูกตัดตอนถอดรหัส · ข้อเสนอ: อ่าน `await res.arrayBuffer()` แล้วเทียบ 3 ไบต์แรก `EF BB BF`
2. **X-8 นับ AuditLog ทั้งร้านในช่วง `now − 1 วิ`** — ข้อ X-5/X-6 ส่งออกของบัญชี KX (ร้าน A เดียวกัน) เพิ่งจบไม่ถึง 1 วิก่อน ⇒ นับได้ 3 · พิสูจน์ว่า 1 แถวต่อการส่งออก: เครื่องมือ `/root/trips-runs/view-a23a/probe-audit.mts` (ฟิกซ์เจอร์ a2.1b) ส่งออกสองครั้ง ⇒ AuditLog 0 → 1 → 2 · ข้อเสนอ: กรองด้วย `actorId = memberId ของ KA own` หรือ `targetId = บัญชี KA`
3. **L-1 สแกนคีย์ต้องห้ามไม่ทำงาน** — บรรทัด 1025 ความเห็น `// todo = …` อยู่ก่อน `if (f.length) bad.push(…)` ในบรรทัดเดียวกัน ⇒ ทั้งคำสั่งเป็นความเห็น (ตรวจแค่ค่า id) · ผมตรวจเองจากโค้ด: ผลทุกตัวห่อใหม่ไม่มีคีย์ในรายการต้องห้าม (desk.todo เดิมมี departureId/requestId ตามที่ข้อสอบยกเว้นไว้) — ขอให้ผู้เขียนข้อสอบแก้บรรทัดนี้

4. **`qc-trips-a2.2b-svc` PC-4 (ตัวควบคุมของรอบ A2.2b) แดง 19/20** — ตรึงว่า agent-auth ไม่ส่งออกตัวห่อ `portal*` ใหม่นอกชุด A2.1/A2.2 · A2.3a เพิ่ม 7 ตัวตามใบ (portalDesk portalExport portalPay portalQuota portalStatement portalStatements portalTable) ⇒ ต้อง ORACLE-EDIT (ขยายชุดอนุญาต)
5. fitness F-AG1 อ่าน `from "…"` ในอาร์เรย์ข้อความเป็น import (route ใช้ `["status", "from", …]` ⇒ แดง) — แก้ฝั่งผมด้วยการเขียนคีย์เป็นอ็อบเจ็กต์ (ไม่ใช่ปัญหาข้อสอบ · จดไว้กันคนถัดไป)

## จุดเบี่ยงจากใบ
- **route อยู่ใต้ `src/app/**`** — §2.9 ห้ามแตะ `src/app/**` แต่ §2.4 + SN-2 กำหนดไฟล์ route นี้ชัด ⇒ แตะไฟล์ใหม่ไฟล์เดียว ไม่แตะไฟล์เดิมใต้ `src/app`
- **QR ใช้ `promptpayPayload` (lib/payment/promptpay) + `receiverFor` แทน `promptpayQrFor`** — นำเข้าอย่างเดียว ไม่แก้ `lib/payment` · เหตุ: promptpayQrFor เรียก receiverFor ซ้ำ + วาด SVG ที่ไม่ใช้ ⇒ เกินงบคิวรี pay (≤ 10) · ผลเท่ากัน (payload = promptpayPayload ของผู้รับเดียวกัน · TOO_LARGE ใช้เพดาน `PROMPTPAY_QR_MAX_SATANG` ตัวเดียวกัน)
- **รายการใบกรอง DRAFT/VOID-ไม่เคยออก หลัง statementsPageOf (ไม่ใช่ในคิวรี)** — ไฟล์ `trips/agent-statement*` ห้ามแตะ และ F18.4 ให้เรียกตัวอ่านเดิมเท่านั้น ⇒ อ่านหน้าละ 200 แล้วกรองในโค้ด (ไม่มีใบซ่อนหลุด · ไม่มีคิวรีต่อแถว) · ใบเดี่ยว/cursor ค้นด้วยรหัสในคิวรีที่กรองสถานะแล้ว
- **`head` ใช้คิวรีเดียวกับหน่วยอ้างอิง/ระดับ/ชื่อร้าน + identityPublicByIds** และ desk.tz มาจากตัวอ่านโควตา (หน่วยแรกของบัญชี · กติกาเดียวกับ agentPortalTzOf) — เพื่อให้ desk อยู่ในงบ 45 คิวรี
- `entriesMore` = แถวที่ผูกครบ 100 (statementDetailOf ตัดที่ 100 และไม่ส่งธง "มีอีก") — อาจเป็น true เมื่อมีพอดี 100 แถว

## หนี้
- ดัชนีวันเดินทางของการจองเอเจนซี่ (MINOR 10 · ต้อง migration) — 20,000 การจอง: ตาราง/ส่งออก ~2.1–2.4 วิ
- desk ใช้งบคิวรี 43/44 (หลังหักฐาน) — เพิ่มอะไรใน desk ต้องรวมคิวรีก่อน
- `myOpenStatementDue` (การ์ด portalHome เดิม) กับ `myOpenStatementsOf` (desk/QR) เป็นสองตัวอ่านของชุดเดียวกัน — ควรรวมเมื่อแตะ portalHome ได้

## รอบแก้ r1 (18 ธ.ค. · ผลตรวจ `reviews/A2.3a-code-review.md` · ผู้คุมสั่งแก้ BLOCKER-1 · MINOR 1 2 7 + ข้อมูลจอ b)
- **BLOCKER-1** `agentQuotaOf`: ย้ายเงื่อนไขรอบเข้า join ฝั่งขวาเป็นก้อนเดียว `acc LEFT JOIN ("AgentAllotment" a JOIN "TripDeparture" d … AND d.status <> 'CANCELLED' LEFT JOIN "TripProduct" pr …) ON …` · ลบ WHERE · ลบคอลัมน์ `hasAcc` ⇒ บัญชีมีจริงได้ ≥ 1 แถวเสมอ · `null` (NOT_FOUND ของ desk/quota) เหลือเฉพาะไม่มีบัญชีในร้าน · คิวรีเดียวเท่าเดิม
- **MINOR-1** (ทำแบบเล็ก): ช่วงใน SQL แคบลงเป็น UTC −1..+days+1 (วันท้องถิ่นทุกเขตเวลา ∈ UTC ±1 วัน ⇒ กรณีปกติผลเท่าเดิม) และกรองก่อน LIMIT 200 · ไม่ได้ใช้ tz ใน SQL เพราะ `normalizeTimezone` (Intl) กับ `AT TIME ZONE` ของ PG รับชื่อชุดต่างกัน (ชื่อที่ PG ไม่รู้ ⇒ คิวรีพัง) และ `pg_timezone_names` แพง · **หนี้ที่เหลือ:** โควตาเลยวันของวัน UTC −1 (เมื่อวันร้าน ≥ วัน UTC) > 150 แถวของบัญชีเดียวในวันเดียวยังดันแถวในช่วงได้ — ไม่สมจริง
- **MINOR-2** `portalExportOf`: `rangeOf` (รวมช่วงข้างเดียว) ก่อน `exportGate` ⇒ คำขอ VALIDATION ไม่หักถัง · ลบเช็กช่วงสองข้างที่ซ้ำกับ rangeOf · ลำดับคิวรีเปลี่ยน จำนวนเท่าเดิม
- **ข้อมูลจอ b:** `portalPay` คืน `tz` ทุกผล ok (รวม block) — `{code}` = `agentBookingOf().tz` (scopeOf) · `{}` = `myOpenStatementsOf().portalTz` (LATERAL ใหม่ในคิวรี `myScopeOf` เดิม · กติกาเดียวกับ desk: หน่วย TRIPS แรกของ unitIds / ของร้าน + normalize) · `portalQuota` คืน `tz` (มีอยู่แล้วในตัวอ่าน) · `portalStatement` คืน `agentName` = `identityPublicByIds(identityId).displayName ?? legalName` (ตัวช่วยเดียวกับ desk.head · legalName/identityId อ่านเพิ่มในคิวรี `myScopeOf` เดิม · ไม่ส่งออกสองช่องนี้) — **+1 คิวรี** (ตัวตนเป็นตารางกลาง ใช้ฟังก์ชันเดิมแบบ desk) ⇒ statement 8/10 · ภาพ QR ไม่ทำ (จอวาดจาก payload)
- **MINOR-7 แก้ถ้อยคำ:** เหตุที่ไม่ใช้ `promptpayQrFor` = มันเรียก `unitOfTenant` ซ้ำ (1 คิวรี) + วาด SVG ที่ไม่ใช้ — **ไม่ใช่** "เรียก receiverFor ซ้ำ" (promptpayQrFor เรียก receiverFor ครั้งเดียว) · ถ้อยคำในหัวข้อ "จุดเบี่ยงจากใบ" ข้างบนให้อ่านตามบรรทัดนี้
- **จดหนี้ (ไม่แก้ตามคำสั่ง):** MINOR-3 `portalTable` ช่วงข้างเดียว 9 คิวรี (rangeOf เรียก scopeOf ซ้ำ) · MINOR-4 `entriesMore` true ที่พอดี 100 (statementDetailOf ห้ามแตะ) · MINOR-5 ใบซ่อนต่อกัน > ~2,000 ใบทำหน้ารายการหลุด · MINOR-6 `desk.dueInDays` ใช้ "วันนี้" ของ tz desk แต่ dueDate ใช้ tz หน่วยอ้างอิงของใบ (ทางลด: ใช้ `myOpenStatementsOf().tz`)
- ข้อสอบเพิ่ม (ไฟล์ `scripts/qc-trips-a2.3a.mts` กลุ่ม Q/X/TZ): **Q-4** KQ โควตาเฉพาะรอบยกเลิก ⇒ desk ok + quota [] · portalQuota ok + items [] · **Q-5** รอบยกเลิก + รอบปกติ ⇒ เห็นเฉพาะรอบปกติ (quota + desk) · **Q-6** โควตาเก่า 201 แถว (วัน UTC −2 · รอบเปิด) + แถวในช่วง 1 ⇒ แถวในช่วงยังอยู่ · **X-12** ส่งออกช่วงผิด (ข้างเดียว) 22 ครั้ง ⇒ VALIDATION ทุกครั้ง + ส่งออกถูกครั้งถัดไป OK · **TZ-1** tz ของ pay ({} {code} · ร้านไทย/ร้านเขตเวลาไกล) และ quota = desk.tz · statement.agentName = desk.head.agentName = ชื่อตัวตน
- คิวรี/คำขอหลังแก้ (R-3 หักฐาน 4): desk 43 · table 6 · statements 4 · statement 8 (เดิม 7) · pay 9 · quota 2 · ส่งออก 2,000 แถว 10 (ฐาน 4) · desk KBIG = KQ = 38
- ผลชุด r1: `qc-trips-a2.3a` **82/82** (ฐานก่อนแก้ 77/77 + 5 ข้อใหม่) รอบสุดท้ายบน adf39fa6d · R-4 KA 528–556 มิลลิวิ · R-6 20,000 การจอง: table 1.7 วิ · export 1.6 วิ · desk 1.8 วิ · ร้านชั่วคราวค้าง 0 (รอบแรก 81/82: ฟิกซ์เจอร์ Q-6 ชน unique `(productId, optionId, startsAt)` ⇒ เลื่อน startsAt ของรอบโคลน แล้วผ่าน)
- พิสูจน์กัด: (1) คืนโค้ด 3 ไฟล์เป็น f74b00632 ทั้งชุด ⇒ แดง Q-4 (desk/quota NOT_FOUND) · Q-6 (แถวในช่วงหาย) · X-12 (ครั้งที่ 21–22 RATE_LIMITED + ครั้งถูก RATE_LIMITED) · TZ-1 (tz ของ pay/quota = null) — 78/82 · Q-5 ยังเขียวเพราะโค้ดเดิมกรองรอบยกเลิกถูกเมื่อมีรอบปกติ (ข้อนี้กันถดถอยของการกรอง) (2) กลายพันธุ์: ตัด `d.status <> 'CANCELLED'` ออกจาก join ใหม่ + `agentName: ""` ⇒ แดง Q-5 (เห็นรอบยกเลิก) · Q-4 · Q-1 · Q-2 · TZ-1 (agentName ว่าง) — 77/82 · คืนไฟล์ด้วย `git show HEAD:<file>` แล้วรอบสุดท้าย 82/82

## รอบ a-r2 (19 ธ.ค. · รอบบริการสั้น · เติมช่องให้จอ b2 ตามสเปกภาพ `05b-agent-desk.md` "ช่องว่างข้อมูล") — สำหรับผู้สร้างจอ b2
เพิ่มช่องอย่างเดียว (ช่องเดิมทุกตัวชื่อ/ค่าเดิม · ไม่มีสูตรเงินใหม่ · ไม่มีคิวรีเพิ่มในตัวห่อใด) · ไฟล์: `agency/agent-portal.ts` · `agency/agent-money-statement.ts` (myRowOf ส่ง issuedAt ต่อ) · ข้อสอบ `scripts/qc-trips-a2.3a.mts` กลุ่ม AR2
| ช่อง | ตัวห่อ | ชนิด | ความหมาย / ตัวอย่าง |
|---|---|---|---|
| **G-1** `tz` | `portalStatement` | `string` (IANA) | เขตเวลาร้านชุดเดียวกับที่คิด `dueDate` ของใบ (`myStatementOf.tz` → `normalizeTimezone` · ไม่ตั้ง ⇒ `Asia/Bangkok`) — ใช้แสดง `receipts[].receivedAt` · `entries[].at` · `issuedAt` · "พิมพ์เมื่อ" · ตัวอย่าง `"Asia/Bangkok"` · ข้อสอบตรึง = `portalDesk.tz` ทั้งร้านไทยและร้านเขตเวลาไกล |
| **G-4** `issuedAt` | `portalStatement` + ทุกแถว `portalStatements.items[]` | `string` ISO UTC \| `null` | วันออกใบ (คอลัมน์ `AgentStatement.issuedAt` ที่ตัวอ่านเดิมอ่านอยู่แล้ว) · ใบที่มองเห็นได้ทุกใบเคยออก ⇒ ในทางปฏิบัติไม่ null · ตัวอย่าง `"2026-10-16T03:00:00.000Z"` → แสดง 16 ต.ค. 2569 10:00 ตาม `tz` |
| **G-3** `statement.periodFrom` `statement.periodTo` `statement.status` | `portalDesk` (เมื่อ `statement` ไม่ null) | `"YYYY-MM-DD"` · `"YYYY-MM-DD"` · `"ISSUED"\|"PARTIAL"` | งวดและสถานะของใบที่การ์ดแสดง (= ใบ `code` · ครบกำหนดเร็วสุด) จาก `myOpenStatementsOf.first` เดิม · ตัวอย่าง `{ code: "ST-…-1", openCount: 2, periodFrom: "2026-10-01", periodTo: "2026-10-15", status: "ISSUED", … }` |
| **statementState** | `portalDesk` (ระดับเดียวกับ `statement`) | `"NONE"\|"OPEN"\|"UNAVAILABLE"\|null` | `OPEN` = `statement` ไม่ null · `NONE` = บัญชีเครดิตอ่านใบได้และไม่มีใบค้าง (ภาพ 05ก-6 "ยังไม่มีใบแจ้งยอดที่ค้างจ่าย") · `UNAVAILABLE` = อ่านใบ/เงินไม่ได้ (`statement` null แต่ **ห้าม** แสดง "ไม่มีใบค้าง" — แสดงฉากผิดพลาดของการ์ด) · `null` = SALES (ตามเดิม) **และบัญชีที่ไม่ใช่ CREDIT** (PAY_NOW/WALLET — desk ไม่อ่านใบ · จอใช้ `money.method` แยกฉาก 05ก-4/05ก-5 อยู่แล้ว) |
| **G-6** `openCount` | `portalPay` | `number \| null` | `{}` = จำนวนใบเปิดที่รวมใน `amountSatang` (= `myOpenStatementsOf.rows.length` = `myOpenStatementDue.openStatements`) ในทุกผล ok รวม block (NOTHING_DUE ⇒ 0 · INCOMPLETE ⇒ จำนวนที่อ่านได้ถึงเพดาน = ค่าต่ำสุด) · `{code}` ⇒ `null` · ตัวอย่าง `{ ok: true, pay: {…}, tz: "Asia/Bangkok", openCount: 2 }` |

**ไม่ได้ทำ**
- **G-2 `shopContact` ใน `portalPay` — เกินงบคิวรี (หยุดตามคำสั่ง):** ลองทำด้วย `shopPhoneOf` เดิม (resolveSettings = +2 คิวรี) ⇒ R-3 `portalPay {}` = 15 − ฐาน 4 = **11 > 9** (งบ §2.8 ≤ 10 · ก่อนแก้ 13 − 4 = 9 เต็มงบพอดี) · `{code}` ก่อน G-2 = 12 − 4 = 8 ⇒ +2 ก็เกินเช่นกัน · ถอดออกแล้ว ไม่มีโค้ดค้าง
  - ทางเลือกให้ผู้คุม: (ก) ขยายงบ pay เป็น ≤ 12 · (ข) จอเรียก `portalBooking`/หน้าอื่นที่มี `shopContact` อยู่แล้ว — สำหรับ `{}` ไม่มีตัวห่อที่มีเบอร์ร้าน · (ค) อ่านค่าตั้งเฉพาะผล block ที่ไม่เรียก `receiverFor` (NOTHING_DUE/INCOMPLETE/MULTI_RECEIVER/TOO_LARGE · ยังไม่ได้วัด) — NO_RECEIVER ยังเกิน · (ง) รวมการอ่าน `SettingValue` ของ `trips.public.shopContact` เข้าคิวรีเดิมแบบดิบ (ซ้ำตรรกะ resolveSettings · ไม่แนะนำ)
  - 🔴 ถ้าทำภายหลัง: **คีย์ `phone` อยู่ในรายการคีย์ต้องห้ามของ L-1** (FORBIDDEN_KEYS) — ใช้ชื่ออื่น (เช่น `shopContact: { name, tel }`) หรือผู้คุมสั่ง ORACLE-EDIT ยกเว้นใต้ `shopContact`
- **G-5 G-7 G-8 G-9 G-10 G-11** — ไม่ทำตามคำสั่ง (จดเป็นหนี้ · เหตุ/ทางสำรองในภาพตามตาราง G ของสเปก)

**ข้อสอบเพิ่ม (กลุ่ม AR2 · ไม่แก้ข้อเดิม)** — เพิ่มตัวฉีดคิวรีล้มบนพูลแอป `QFAULT` (บรรทัดใหม่ใต้ตัวนับคิวรี · ค่าเริ่ม null ⇒ ไม่มีผลกับข้อเดิม · รองรับทั้งแบบ promise และ callback)
- **AR2-1** tz ของใบ = desk.tz (A ไทย · F ไกล) · issuedAt = ฐาน (รายละเอียด + ทุกแถวรายการ) · การ์ดใบ periodFrom/periodTo/status = ฐาน + ช่องเดิม (openCount 2 · ยอดค้าง 2,154,450)
- **AR2-2** openCount ทุกผล: QR บัญชี · PAY_NOW · NOT_PAY_NOW · MULTI_RECEIVER · TOO_LARGE · NOTHING_DUE (KN/KS) · NO_RECEIVER (ร้าน F) = myOpenStatementDue.openStatements (คิดมือ KA 2 · KM 2 · KN 0 · KS 0) · {code} null · สแกนคีย์ต้องห้าม · SALES {} FORBIDDEN — INCOMPLETE ฟิกซ์เจอร์ทำไม่ได้ (ต้อง > 2,000 ใบ)
- **AR2-3** statementState OPEN (KA) · NONE (KN ไม่มีใบ · KS จ่ายครบ) · UNAVAILABLE (ฉีดคิวรี `"receiveUnitId" FROM "AgentStatement"` ล้ม ⇒ statement null · money เท่าเดิมทุกไบต์) · SALES/KP(PAY_NOW) null · ตัวควบคุม: ถอนตัวฉีดแล้วกลับ OPEN
- **AR2-4** [ชั่วคราว OC-5] งบคิวรี pay `{code}` = 8 · pay NOTHING_DUE (KN) = 3 (หักฐาน 4)
- คิวรี/คำขอ (R-3 หักฐาน 4) ก่อน → หลัง: desk 43 → 43 · statements 4 → 4 · statement 8 → 8 · pay 9 → 9 · table 6 · quota 2 (ไม่เปลี่ยน)
- ผล: `qc-trips-a2.3a` **86/86** (82 เดิม + 4) · `qc-trips-a2.2a` 89/89 · `qc-trips-a2.1a` 114/114 · พิสูจน์กัด: คืนสองไฟล์ src เป็น 6eece5e23 ⇒ AR2-1/2/3 แดง (83/86 · AR2-4 เป็นข้องบ เขียวทั้งสองฝั่ง) แล้วคืนไฟล์
