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
