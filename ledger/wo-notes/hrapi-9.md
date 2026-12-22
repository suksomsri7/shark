# HRAPI-9 — ไฟล์โอน · แบบยื่น · 50 ทวิ · หนังสือรับรองเงินเดือน (22 ธ.ค. 2569 · `wip/hr-api-9` · ฐาน cc766c733)

ไฟล์ใหม่: `hr/api/ops/{bank-files,filings-write,certs-write,files-download}.ts` · `hr/api/statutory-card.ts` · `hr/api/serialize-statutory.ts` · `scripts/qc-hr-api-9.mts` `-9b.mts` `-9-lib.mts`
แตะของเดิม: `registry.ts` · `ai/skills.ts` (hr_payroll) · `hr/api/dispatch.ts` (no-store) · `ai/secretary/actions.ts` (1 บรรทัด) · บริการ 3 ไฟล์ (ข้อ "แก้บริการ") · คู่มือที่ generate — `hr-api-ratchet.mts` ไม่ต้องแก้

## op 18 ตัว (เขียน 12 · อ่าน 2 · ดาวน์โหลด 4)
ด่าน STAT = เจ้าของร้าน หรือผู้ถือ `hr.payroll.read` + `hr.payroll.pay` ที่ให้ชัด และดูแลทุกสาขา (`bankGateOf` ตัวเดียวกับหน้าจอ) · OWNER = เจ้าของร้านเท่านั้น
งานเขียนทุกตัว tier 3 · channel `tool` · REST ด้วยคีย์ = 403 `human_confirmation_required` · personKeys `hr.payroll.pay`
| แถว | op | REST | เครื่องมือ | scope | ความเสี่ยง | ด่าน |
|---|---|---|---|---|---|---|
| (ใหม่) | bankSettings.get | GET /payroll/bank-settings | hr_bank_settings_get | hr.payrun.read | อ่าน | STAT |
| B2 | bankProfile.update | (PATCH /payroll/bank-settings/payer-account) | hr_bank_profile_update | hr.payroll.pay | DESTRUCTIVE | OWNER |
| B3 | bankPresets.create | (POST /payroll/bank-settings/presets) | hr_bank_presets_create | hr.payroll.pay | NORMAL | STAT |
| B4 | bankPresets.delete | (DELETE /payroll/bank-settings/presets/{presetId}) | hr_bank_presets_delete | hr.payroll.pay | NORMAL | STAT |
| B5 | bankFiles.create | (POST /payroll/runs/{runId}/bank-files) | hr_bank_files_create | hr.payroll.pay | DESTRUCTIVE | STAT |
| B6 | bankFiles.download | GET /payroll/bank-files/{fileId}/content | ไม่มี (rest) | hr.files.read | อ่าน | คีย์ |
| F2 | filingProfile.update | (PATCH /payroll/filing-profile) | hr_filing_profile_update | hr.payroll.write | DESTRUCTIVE | OWNER |
| F4 | filings.create | (POST /payroll/filings) | hr_filings_create | hr.payroll.write | DESTRUCTIVE | STAT |
| (ใหม่) | taxCerts.list | GET /payroll/tax-certs?taxYear | hr_tax_certs_list | hr.payrun.read | อ่าน | STAT |
| F5 | taxCerts.create | (POST /payroll/tax-certs) | hr_tax_certs_create | hr.payroll.write | DESTRUCTIVE | STAT |
| F6 | taxCerts.createBulk | (POST /payroll/tax-certs/bulk) | hr_tax_certs_create_bulk | hr.payroll.write | DESTRUCTIVE | STAT |
| F7 | taxCerts.void | (POST /payroll/tax-certs/{certId}/void) | hr_tax_certs_void | hr.payroll.write | DESTRUCTIVE | OWNER |
| F8 | filings.download | GET /payroll/filings/{fileId}/content | ไม่มี (rest) | hr.files.read | อ่าน | คีย์ |
| F9 | taxCerts.download | GET /payroll/tax-certs/{certId}/pdf | ไม่มี (rest) | hr.files.read | อ่าน | คีย์ |
| C2 | salaryCerts.create | (POST /payroll/salary-certs) | hr_salary_certs_create | hr.payroll.write | DESTRUCTIVE | STAT · ไม่ใช่ของตัวเอง (เว้น OWNER) |
| C3 | salaryCerts.reject | (POST /payroll/salary-certs/{certId}/reject) | hr_salary_certs_reject | hr.payroll.write | NORMAL | STAT · ไม่ใช่ของตัวเอง |
| C4 | salaryCerts.void | (POST /payroll/salary-certs/{certId}/void) | hr_salary_certs_void | hr.payroll.write | DESTRUCTIVE | OWNER |
| C5 | salaryCerts.download | GET /payroll/salary-certs/{certId}/pdf | ไม่มี (rest) | hr.files.read | อ่าน | คีย์ |

ตัวอ่าน 2 ตัวที่เพิ่ม: `taxCerts.list` ตามมติ (ไม่มียอด ชื่อ หรือเลขที่ใบ) · `bankSettings.get` เพราะไม่มีใครคืน `presetId` ที่ B4/B5 ต้องใช้ (hrapi-6 ฝากไว้ให้ใบนี้) — ไม่มีเลขบัญชีแม้แบบปิดบัง

## การ์ดแสดงอะไร
- ไฟล์โอน: งวด · รูปแบบ/ชุดคอลัมน์ · สถานะรอบ · จำนวนคนและยอดในไฟล์ เทียบยอดสุทธิของรอบ · วันที่โอน · ตัวเลือก · ใครไม่อยู่ในไฟล์ แยกเหตุพร้อมจำนวน · คำเตือน · จำนวนไฟล์ที่รอบนี้มีแล้ว · คำเตือน "ยังไม่ทดสอบกับธนาคารจริง" (รูปแบบธนาคาร) · คำเตือนกฎหมายของหน้าจอ · มีเลขบัญชี/ไม่ได้โอนเงิน/ไม่ได้เปลี่ยนรอบเป็นจ่ายแล้ว
- แบบยื่น: แบบ+งวด · จำนวน/ยอด/ภาษี (สปส.: ค่าจ้าง/เงินสมทบ) · ใครไม่อยู่ในไฟล์และขาดช่องไหน · คำเตือนชุดเดียวกับหน้าจอ · ไฟล์ของงวดที่มีแล้ว · กำหนดยื่น + ยังไม่ทดสอบกับระบบจริง · มีเลขบัตร/ไม่ได้ยื่นให้
- 50 ทวิ รายคน: ชื่อ ปีภาษี แบบ เงินได้ ภาษี ประกันสังคม รอบที่ยังไม่จ่าย · ทั้งชุด: จำนวนใบ ปี ยอดรวม ใครถูกข้ามเพราะอะไร และ "ออกทีละคน"
- หนังสือรับรองเงินเดือน: ชื่อ วัตถุประสงค์ เงินเดือนที่จะรับรอง+งวดต้นทาง · มาจากคำขอ/ออกตรง/จะปิดคำขอที่รอ/ใช้ใบเดิม · ไม่อนุมัติ: วัตถุประสงค์+วันที่ขอ
- ยกเลิกใบ: เลขที่ ชื่อ ปี วันที่ออก · เหตุผลบอกแค่ความยาว+รหัส (`privateLine`)
- บัญชีต้นทาง/ข้อมูลผู้จ่ายเงิน: ทุกช่องที่ส่ง "เดิม → ใหม่" (เลขบัญชีเต็ม เฉพาะการ์ดของเจ้าของร้าน)
- รายชื่อยาว: ลดจำนวนชื่อก่อน (6→3→1→0) จำนวนคนต่อเหตุยังอยู่ — ร้านที่ขาดข้อมูลหลายสิบคนยังเสนอได้

## พฤติกรรมตามสถานะ (เท่าหน้าจอ)
- สร้างไฟล์โอน/แบบยื่นซ้ำ = ได้ไฟล์ใหม่อีกใบ (หน้าจอไม่ปฏิเสธ — ไม่มีรุ่น) · การ์ดบอกจำนวนไฟล์ที่มีแล้ว · รอบร่าง/กลับรายการ = STATUS
- 50 ทวิ: มีใบที่ใช้ได้ของปีนั้น = CERT_EXISTS · ยกเลิกแล้วออกใหม่ = เลขถัดไป · ยกเลิกซ้ำ = VOIDED · สิ้นปีก่อนหมดปี = CERT_TOO_EARLY · ทั้งชุดไม่ใช่ all-or-nothing: คนละธุรกรรม หยุดกลางทางได้ ผลขึ้นต้น "ทำได้บางส่วน" · ไม่มีใครให้ออก/ไม่ได้ออกสักใบ = ปฏิเสธ/FAILED
- หนังสือรับรองเงินเดือน: ออกซ้ำรอบเดิมวัตถุประสงค์เดิม = คืนใบเดิม ไม่กินเลข · คำขอที่ตัดสินแล้ว = NOT_DECIDABLE
- ดาวน์โหลด: หมดอายุ 7 วัน EXPIRED · ข้อมูลเปลี่ยน CHANGED · รอบกลับรายการ STATUS · ปิดรูปแบบ FORMAT_OFF · ใบถูกยกเลิก VOIDED · เนื้อใบถูกแก้ CERT_CHANGED — ทั้งหมด 409 + `hint: code=…` ไม่นับดาวน์โหลด
- ยืนยันซ้ำ/กดพร้อมกัน = เกิดครั้งเดียว

## แก้บริการ (หน้าจอไม่ส่งพารามิเตอร์ใหม่ = พฤติกรรมเดิม)
1. `bank-files/service.ts`: `quoteBankFile` (ตัวอย่าง + งวด + ลายนิ้วมือ) · `generateBankFile(…, { expectDigest })` เทียบในธุรกรรม → STALE · เนื้อ `previewBankFile` แยกเป็น `previewOf`
2. `filings/service.ts`: `quoteFiling` · `quoteTaxCertificate` · `quoteTaxCertificatesBulk` · `expectDigest` ใน `generateFiling` `issueTaxCertificate` `issueTaxCertificatesBulk` · ย้ายท่อนตรวจก่อนออกเลขเป็น `certReadyInTx` / `bulkPre` (ลำดับ/ข้อความเดิม) เพื่อให้การ์ดกับการออกจริงใช้กติกาเดียว
3. `payslip.ts`: `quoteSalaryCertificate` · `expectDigest` ใน `issueSalaryCertificate` · ย้ายท่อนตรวจเป็น `certAsk` / `certReadyInTx`
เหตุผล: คีย์ `hr.payroll.pay` บังคับ `hr.expect` (hrapi-0 ข้อ 4) และบริการเดิมไม่มีตัวเทียบ/ไม่มีตัวอ่านยอดก่อนออกใบ
4. นอก HR: `ai/secretary/actions.ts recordFromDispatch` — ข้อเสนอ `hr.*` เก็บบรรทัดแรกของการ์ดใน `AiActionLog.summary` (เดิมเก็บ 200 ตัวแรก ⇒ เลขบัญชีต้นทาง/เลขผู้เสียภาษี/ยอดเงินค้างในบันทึกที่เจ้าของร้านและทีมแพลตฟอร์มเปิดได้) — มีผลกับข้อเสนอ HR ทุกใบ
5. `hr/api/dispatch.ts`: คำตอบของ op ที่ใช้ `hr.files.read` ใส่ `Cache-Control: no-store` + `nosniff`

## ต่างจากใบงาน/การตัดสินใจ
- ยกเลิกใบใช้ `kind: "write"` + DESTRUCTIVE (ยืนยันสองชั้นเหมือนกัน) ไม่ใช่ `danger`: danger คัด `reason` ลง audit และการ์ด แต่บริการเดิมกำหนดว่าเหตุผลการยกเลิกไม่ลงประวัติ · ช่องชื่อ `voidReason` 1–200 ตัว
- ช่องติ๊ก "ยังไม่ทดสอบกับธนาคารจริง" = `acknowledgeUntested` บังคับ `true` เฉพาะ KBANK_PCT/KTB_IPAY (เท่า action) ตรวจทั้งตอนเสนอและใน handler
- ตัวเลือกที่ไม่เกี่ยวกับรูปแบบ (เช่น ktbMode กับ CSV) = ปฏิเสธ (หน้าจอทิ้งเงียบ)
- บัญชีต้นทาง/ข้อมูลผู้จ่ายเงิน = แก้เฉพาะช่องที่ส่ง (ฟอร์มส่งทั้งใบเสมอ)
- ตัวเลือกแบบยื่นที่ action อ่านได้แต่หน้าจอไม่มีช่อง (formType seqNo paidDate rateBp lineEnd) ไม่เปิด · `batchRef` ของ KBank ก็เช่นกัน
- ไฟล์ > 3 MB = 422 `code=FILE_TOO_LARGE` (ไฟล์โอน/แบบยื่นรู้ขนาดก่อน จึงไม่นับ · PDF รู้หลังสร้าง จึงนับไปแล้ว)
- ดาวน์โหลดหนึ่งครั้งมีประวัติ 2 แถว: ของบริการ (ผู้ออกคีย์) + `hr.api.file.download` (คีย์ · ชนิด · id · ขนาด)

## ไม่ได้สร้าง
- **F3** ข้อมูลยื่นรายพนักงาน (มติผู้คุม) · B1 F1 C1 = ใบ HRAPI-6 · แก้ชุดคอลัมน์เดิม: หน้าจอไม่มี (มีแต่บันทึกใหม่/ลบ)
- F3 กันอะไรไว้ — ต่อพนักงานหนึ่งคน:
  - ภ.ง.ด.1/1ก: เลขบัตร (ทะเบียนพนักงาน) · ชื่อ สกุล (ฟอร์ม F3) · อำเภอ จังหวัด รหัสไปรษณีย์ (ทะเบียน) — คำนำหน้าและที่อยู่แยกช่องใน F3 ไม่บังคับ
  - สปส.1-10: เลขบัตร · ชื่อ · สกุล · รหัสคำนำหน้าประกันสังคม (หรือคำนำหน้าที่ระบบแปลงได้)
  - 50 ทวิ: เลขบัตร · ชื่อ · สกุล · อำเภอ จังหวัด รหัสไปรษณีย์
  - คนที่ขาด = ถูกตัดออกจากไฟล์/ข้ามการออกใบ และการ์ดบอกชื่อ+ช่องที่ขาด ⇒ ร้านที่เริ่มจาก API/MCP ล้วน ยื่นแบบไม่ได้จนมีคนกรอกที่หน้าจอ · หนังสือรับรองเงินเดือนและไฟล์โอนไม่ต้องใช้ F3

## ช่องโหว่/ข้อสังเกตในของเดิม (ไม่ได้แก้)
1. ออก 50 ทวิ ทั้งร้านทำทีละคนในคำขอเดียว ไม่มีเพดาน — ร้านหลายร้อยคนอาจเกินเวลาของเซิร์ฟเวอร์ (หน้าจอเป็นเหมือนกัน) · ใบที่ออกแล้วอยู่ครบ เสนอซ้ำต่อได้ แต่ข้อเสนอเดิมอาจค้างโดยไม่มีข้อความผล
2. `getBankProfile` คืนเลขบัญชีเต็มให้ OWNER และ `BANK_CODES` มี 4 ธนาคาร — ธนาคารอื่นในไฟล์ของธนาคาร = ถูกตัดออก
3. ชื่อไฟล์แบบยื่นมีเลขผู้เสียภาษี/เลขนายจ้างเต็ม (อยู่ใน `filename` ของคำตอบดาวน์โหลด เหมือนหัวดาวน์โหลดของหน้าจอ)
4. `runTool` ปิดเลขที่เอกสารบางส่วนในข้อความ error เพราะคล้ายเบอร์โทร ("HR••••••••02") — ข้อความที่คนเห็นตอนกดยืนยันไม่โดน
5. ภ.ง.ด.1: หน้าจอแสดงส่วน 40(1) จากเอกสารรายจ่ายเป็นตัวเลข การ์ดบอกเป็นข้อความว่าต้องเพิ่มเอง
6. REST ใด ๆ ของ `/api/v1/hr` นอก 4 เส้นนี้ไม่มีหัว `Cache-Control` (รวมสลิป)

## ผล (ฐาน QC4)
- โค้ดตัวสุดท้าย 7d0d5307f (commit หลังจากนั้นแก้แต่ข้อสอบ/บันทึก): api-9 21/21 · api-9b 10/10 · h4.8 48/48 · mcp-platform 75/76 (L2 — ตัวที่ผู้คุมแจ้งว่าแกว่ง แดงทั้งสองรอบที่รัน)
- รันที่ e40b49e0d–9b879f835 (ก่อนแก้คำอธิบาย/ตัวปิดบังชื่อช่อง ไม่ได้รันซ้ำ): seed 34/34 · api-0 27/27 · 0b 25/25 · 1 16/16 · 1b 20/20 · 5 21/21 · h4.3 43/43 · ai-skills 23/23 · tools-batch-b 98/98 · ai-proposals 16/16 · h3.5 53/53 · h3.8 79/79 · h2.11 70/70 · h3.4-ytd 44/44 · acc audit1214-b2 30/30 · taxopt-f3 28/28 · h1.2 73/73
- แดงที่ไม่ใช่พฤติกรรม: h3.6 63/64 (S1.6 เทียบ diff กับฐาน — แดงอยู่แล้วจาก payroll.ts/payroll-actions.ts · ใบนี้ทำให้ส่วน bank-files แดงเพิ่ม) · h3.9 59/60 (S1.10 scope.ts ไม่ใช่ของใบนี้) · api-svc 394/396 (offboard เรียงลำดับ — ตัวแกว่งเดิม)
- fitness 63/63 · fitness:hr 9/9 · `gen-hr-api-docs --check` ผ่าน
- **typecheck ยังไม่เขียว**: รอบ 1 เสียเปล่า (ยังไม่ commit + regex เสีย) · รอบ 2 `head=e40b49e0d` errors=2 ทั้งคู่ `payslip.ts` ชนิด `employmentStatus: string` ควรเป็น `string | null` — แก้คำเดียวแล้วใน 9b879f835 แต่ครบโควตา 2 รอบ จึง**ไม่ได้รันซ้ำ** (โค้ดที่เพิ่มหลังรอบ 2: บรรทัดนั้น · 1 บรรทัดใน secretary/actions.ts · ข้อความ · mask.ts · ข้อสอบ)
- ORACLE-EDIT: `qc-mcp-platform` B2a เพิ่ม `employerName` ในชุดชื่อที่ต้องปิดบัง (`deptName` = ไม่ใช่คน ใน `mcp/mask.ts`)

### โค้ดเสียที่ลอง 14 จุด — แดงครบ
scope ดาวน์โหลด→hr.payrun.read (9b D2) · เปิดดาวน์โหลดเป็นเครื่องมือ (D4 D9) · ยกเลิกใบไม่ต้องเป็นเจ้าของ (S2 G1) · ตัดกติกาทุกสาขา (S2 G1) · ตัดช่องรับทราบ (A1) · คีย์ยิง tier 3 ตรงได้ (R1) · ตัดตัวเทียบ basis (B1) · ตัดตัวเทียบในธุรกรรม (B2) · ตัดกติกาแชทส่วนตัว (P1) · ออกใบให้ตัวเองได้ก่อนจอง (G3) · ตัด no-store (D8) · ตัดประวัติดาวน์โหลด (D7) · บันทึกการกระทำเก็บทั้งการ์ด (D1) · การ์ดไม่บอกคนที่ถูกตัดออก (C2)

## ยังไม่ได้ตรวจ
- ไฟล์จริงกับธนาคาร/e-Filing/e-Service · โมเดลจริง/ลูกข่าย MCP จริง · ร้านหลายร้อยคน (เวลาออกทั้งชุด · เพดาน 3 MB กับไฟล์จริง — ทดสอบด้วยการแก้ค่าขนาดในแถว)
- รอบเงินเดือนรุ่น 2 (ร้านทดสอบใช้รุ่น 1 ผ่านบริการจริง · รุ่น 2 มีใน h3.6/h3.8) · ทั้งชุดที่หยุดกลางทางทดสอบแค่ข้อความผล
- PDF เทียบกับหน้าจอทุกวัตถุในไฟล์ ไม่ใช่ทั้งไฟล์ตรงไบต์: ตัวสร้าง PDF ใส่เวลา/รหัส/ลำดับใหม่ทุกครั้ง ⇒ `sha256` ของใบเดียวกันต่างกันทุกการดาวน์โหลด
- `git merge-tree` กับ `wip/hr-api-full`: ชน 4 ไฟล์ (registry.ts · skills.ts · คู่มือ 2) เป็นรายการต่อท้าย

## คำถามถึงผู้คุม/เจ้าของ
1. F3: จะเปิดแบบไม่มีเลขบัตร (ชื่อ/สกุล/ที่อยู่แยกช่อง) เป็น tier 3 ในแชทส่วนตัวไหม? เลขบัตรอยู่ทะเบียนพนักงาน ซึ่งห้ามเปิดอยู่แล้ว
2. เหตุผลยกเลิกใบ: การ์ดไม่แสดงเนื้อความ (กติกาเดิมของบริการ) — ให้เจ้าของร้านเห็นเต็มก่อนกดไหม?
3. ออก 50 ทวิ ทั้งชุดควรมีเพดานคนต่อครั้งไหม (ตอนนี้เท่าหน้าจอ = ไม่จำกัด)?

