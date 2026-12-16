# AUDIT 1214 — สายแก้ B2 (งานที่ S2-B ค้าง: รายการลงบัญชีที่ค้าง · ปิดงวดอัตโนมัติ · ลงห้อง · ภ.ง.ด.1 · ส่วนที่เหลือ · ข้อต่ำ · สคริปต์ตรวจข้อมูลเดิม)

ทรี `/root/projects/shark-acc-l2` · branch `wip/acc-audit-1214-b2` (จาก 03ac30184) · ฐาน QC ep-nameless-fire · พอร์ต 3217
ข้อสอบใหม่ `scripts/qc-acc-v2-audit1214-b2.mts` (ONLY=Q9,M5,P1,MK,S2,LO,Q10 · Q10 ปิดงวดจึงรันท้าย) · log `/tmp/shark-acc-qc/audit1214/b2/logs/` · ด่าน `/tmp/shark-acc-qc/audit1214/b2/gate/`
กฎภาษีอ้าง `/root/.claude/skills/shark-thai-law/references/` (CVI = common-vat-invoice · CWT = common-withholding-tax · DSC = domain-shark-accounting-cases)

## สถานะต่อข้อ
| ข้อ | สถานะ | แก้ที่ | ข้อสอบ | กฎ / ข้อมูลเดิม |
|---|---|---|---|---|
| 1 R3 กลาง 9 event ลงบัญชีที่ล้ม | ✅ | `core/outbox.ts` (แยก `processOne` · ใหม่ `dispatchOutboxEvents`) · `outbox-consumers.dispatchOutboxNow` · ใหม่ `account/posting-queue.ts` (รายการ/นับ/รีเซ็ต CAS) · `period-close.periodChecklist` ข้อบังคับ POSTINGS · `month-close` ขั้น POSTINGS (สมุดที่เชื่อมระบบอื่น/มีค้าง) · หน้าใหม่ `account/reports/postings` + `actions.ts` (สิทธิ์ดู report.view · ลองใหม่ journal.adjust) · ลิงก์จากหน้ารายงานและหน้า POS | b2 Q9.1–Q9.11 (Q9.5 ลองใหม่หลังลงสำเร็จบางส่วน = JV 1 ใบ · Q9.6 ลองใหม่พร้อมกัน 2 คำขอ = รีเซ็ตครั้งเดียว JV 1 ใบ) | ข้อมูลเดิม: event FAILED ที่ค้างอยู่ใน production จะขึ้นในหน้าใหม่ทันทีและ **กันปิดงวด** (รวมปิดมือ) จนลองใหม่สำเร็จ — เจ้าของควรเปิดหน้านี้หลัง deploy |
| 2 R3 กลาง 10 ปิดงวดอัตโนมัติ | ✅ | `period-sweep.sweepOne` ปิดผ่าน `closePeriodWithChecklist` (เช็กลิสต์ทุกข้อบังคับ รวม POSTINGS) · แจ้งเตือนซ้ำเมื่อเหตุผลเปลี่ยน · cron รายวันลองใหม่ · `sweepAutoCloseOne` (ข้อสอบ) · รายการที่มาช้าหลังปิดงวด: ล้มถาวรขึ้นหน้าใหม่พร้อมคำแนะนำเปิดงวด + ลิงก์ (`postingHint`) | b2 Q10.1–Q10.4 · ก่อนแก้ Q10.1/Q10.2 ล้ม (log `b2.before-sweep.log`) | งวดที่ปิดอัตโนมัติไปแล้ว: ไม่ย้อน |
| 3 R4 S4-M5 ลงห้อง | ✅ | `hotel/checkout.ts` บรรทัด POS_CHARGE ของบิลเช็กเอาต์ = ON_BEHALF · `account/index.ts` `shiftRoomChargeTransfer` (Dr COLLECTED_ON_BEHALF / Cr ลูกหนี้ของบิลร้าน · ไม่กลับรายได้/ภาษีขาย) · ทางเก่าคงไว้สำหรับข้อมูลเดิม | b2 M5.1–M5.5 | กฎ: จุดความรับผิด = ตอนแขกรับสินค้า/ใช้บริการที่ร้าน (CVI §4 ม.78/1(1)(ข) · §13 ม.78(1)) และต้องออกใบกำกับทันที (ม.86 · §4) ⇒ ใบกำกับอย่างย่อของร้านคือเอกสารภาษี · ลดภาษีขายต้องมีใบลดหนี้ และเหตุ "ออกบิลซ้ำ" ไม่อยู่ใน ฉ.82 (§7 §16) ⇒ เลิกกลับด้วย JV · ใบกำกับสองใบต่อการขายเดียว: คลังไม่มีกติกาตรง → เลือกไม่ออกใบที่สอง · ⚠️ ไม่ได้ทำตามข้อเสนอเดิม "ไม่ออกใบย่อที่ร้าน" เพราะทำให้ออกใบกำกับช้ากว่าจุดความรับผิด (เดือนข้าม = ภาษีขาดในเดือนแรก) · ข้อมูลเดิม: บิลที่กลับแบบเก่าแล้วใช้ทางเก่าต่อ (คืนสภาพได้) · บิลเช็กเอาต์ที่ออกก่อนแก้ (บรรทัด STANDARD) ยังกลับแบบเก่า (M5.5) |
| 4 R4 S4-M7 + R3 กลาง 4 ภ.ง.ด.1 | ✅ | HR `filings/service.ts` `pndRunsIn` (PAID เท่านั้น · วันจ่ายจริง = วันที่ใบสำคัญจ่าย `hr-payroll#…#pay` ไม่มีใบ = payDate) ใช้กับ PND1/PND1A · `payrollPnd1Part` (facade) · `filings/ui.tsx` กล่องยอดรวมสองส่วน + ลิงก์บัญชี · บัญชี `wht.pnd1PayrollPart` · `pnd1DocumentPartForHr` · `pndFilingTotals` · `markFiled` แบบ 1 บันทึกยอดรวม (+ payrollPart/documentPart ใน audit) · `wht-filing` เทียบยอดรวม · หน้า `account/tax` กล่องสองส่วน + ลิงก์ HR | b2 P1.1–P1.4 | CWT §8 §15 (หักทุกครั้งที่จ่าย · ยื่นตามเดือนที่จ่าย) · ข้อมูลเดิม: ภ.ง.ด.1 ที่ทำเครื่องหมายยื่นไปแล้วเก็บยอดเฉพาะส่วนเอกสาร ⇒ หน้าภาษีจะแสดง "ผลต่างหลังยื่น" เท่าส่วนเงินเดือน — ถ้ายื่นจริงรวมเงินเดือนแล้ว ให้ยกเลิกเครื่องหมายแล้วทำใหม่ · หนังสือรับรอง 50 ทวิ รายปีของ HR (`runsIn` เดิม) ไม่ได้เปลี่ยน |
| 5a R3 กลาง 1 ฝั่งซื้อ | ✅ | `purchase-tax-report` ใบ AccountMarketplaceImport = แถวรายงานมีฐาน (ขาค่าธรรมเนียม/ขนส่งที่มีภาษีซื้อคู่) | b2 MK.1–MK.2 | CVI §17 §18 §19 · ภ.พ.30 ที่ยื่นแล้ว: ฐานซื้อขาด (ภาษีไม่เปลี่ยน) |
| 5b R3 กลาง 2 | ✅ | `seller-snapshot` ตรึง vat{registered,rateBp} + contact{email,website} ตอนออก · `print-view` ใช้ค่าตรึง (PDF e-Tax ใช้ print-view เดียวกัน) · `contact-merge` ตรึงผู้ซื้อของใบที่ออกแล้วที่ยังไม่มี snapshot ก่อนย้าย | b2 S2.1–S2.2 (ก่อนแก้ล้มทั้งคู่ · `b2.s2.before.log`) | CVI §14 §18 · ใบที่ตรึงก่อนนี้ไม่มีช่อง vat ⇒ ยังใช้ค่าตั้งปัจจุบัน |
| 5c R3 กลาง 7 ใบลดหนี้ซื้อสินทรัพย์ | ❌ ไม่ได้ทำ | — | — | ต้องออกแบบ "ปรับราคาทุน/ฐานค่าเสื่อม" (ไม่พอในรอบนี้) |
| 5d R3 กลาง 11 ช่องทางรับเงิน | ✅ (typecheck · ไม่มีข้อสอบ) | `ticket/clinic/school actions.ts` อ่าน payType จากฟอร์ม · หน้าจอสามโมดูลมีตัวเลือก เงินสด/โอน/พร้อมเพย์/บัตร · AI `ticket_mark_paid` รับ payType ส่งถึง `markPaid` | — | ไม่เลือก = เงินสด (เดิม) |
| 5e REST giftcards.use | ✅ | `gl.postGiftCardUse` VAT ตอนใช้ (Dr 2110 / Cr 4030 สุทธิ / Cr ภาษีขาย) เมื่อสมุดจด VAT · `sales-tax-report` แถว GiftCardTxn ฐาน = ขารายได้ | m2.6 S4.2 (ORACLE-EDIT) | CVI §8 [U] — กติกาเดียวกับที่ S2-B ใช้กับแถว GIFT_CARD (VAT ตอนใช้ ฐานเต็ม · ไม่ทำให้ภาษีขาด) · ⚠️ ไม่มีใบกำกับคู่ (ระบบที่ขายต้องออก) · ข้อมูลเดิม: การใช้บัตรผ่าน REST ก่อนแก้ลง 4030 เต็มไม่มี VAT |
| 6 ข้อต่ำ | บางส่วน | ดูหัวข้อถัดไป | b2 LO.1–LO.2 | — |
| 7 สคริปต์ตรวจข้อมูลเดิม | ✅ | `scripts/audit1214/01-group-head-payments.sql` · `02-cheques-without-payment-posting.sql` · `03-pos-giftcard-as-discount.sql` (SELECT ล้วน · `:tenant_id`) | รันบนฐาน QC ในธุรกรรม READ ONLY = 0 แถวทั้งสาม (ไม่มี positive control) | ไม่ได้รันกับ production · ไม่มีสคริปต์แก้ |

## ข้อต่ำ (ข้อ 6)
ทำแล้ว: e-Tax ตรวจสถานะใหม่หลังล็อก (`etax-ts`) · voidImport ในธุรกรรมเดียว + ล็อกแถว (`marketplace`) · เช็คระบุบัญชีเงินของสมุดอื่น = ปฏิเสธ (`cheque.bankLedgerId`) · ลบแถวค่าเสื่อมย้อนทั้งธุรกรรมเมื่อข้ามการกลับรายการ (`journal-v2`) · ฐานซื้อไม่รวมบรรทัด 0%/ยกเว้น (`purchase-tax-report.baseOf` · LO.1) · พิมพ์/e-Tax ใช้ค่า VAT ที่ตรึง (5b) · unmatch ตรวจเจ้าของบรรทัด + CAS สถานะ (`reconcile`) · คีย์กลุ่มรับ/จ่ายไม่มี = ปฏิเสธ (`group-actions`) · บิลบัตรกำนัลไม่ค้าง "ยังไม่ลง" (`pos-link` · LO.2) · คืนมัดจำส่วนเกินโรงแรมล้ม = event `hotel.deposit.refund_due` ขึ้นหน้ารายการค้าง ตัวรับตรวจซ้ำจนคืนแล้ว · ยอด /r หักใบลดหนี้ (`familyCreditInTx`) · inbox สร้างรายจ่ายกดซ้ำ = ผูกแบบมีเงื่อนไข ลบร่างที่แพ้
ตรวจแล้วไม่ใช่บั๊ก: อัตราแลกแต้ม — `PointSettings.tenantId @unique` (ร้านหนึ่งมีอัตราเดียว)
ไม่ได้ทำ: print บน GET กินต้นฉบับ (+ ลิงก์พิมพ์ 50 ทวิ) · race deferral cancel/recognise · คีย์กันซ้ำใน body ของ deferrals.create/bad-debt.allowance · autoMatch นอก tx · CRM auto-invoice ซ้ำ · เงินปันผลแถว 4(ข) (ต้องเพิ่มชนิดเงินได้ = migration) · โรงแรม allowLegacyCash
คงเดิม แจ้งเจ้าของ: ปัด VAT ต่อบรรทัด vs ต่อเอกสาร (CVI §20 [U])

## ข้อสอบเดิมที่เปลี่ยน (ORACLE-EDIT)
- `qc-acc-v2-period-assets` T1.1/T1.2 — เช็กลิสต์มีข้อบังคับ POSTINGS (พฤติกรรมที่ตั้งใจเปลี่ยน ข้อ 1/2)
- `qc-member-m2.6` S4.2 — ใช้บัตรนอก POS: Cr 4030 สุทธิ + Cr 2200 (ข้อ 5e) — ดูผลในด่าน

## เปลี่ยนในโมดูลอื่น (แจ้งเลนเจ้าของ)
- **โรงแรม** `checkout.ts`: บรรทัด POS_CHARGE ของบิลเช็กเอาต์เป็น ON_BEHALF (ใบเสร็จพิมพ์ "(เก็บแทน)") · คืนมัดจำส่วนเกินล้ม → event `hotel.deposit.refund_due` (+ ป้ายกฎอัตโนมัติ) · `qc-svc-h.5` (ฐาน qc-svc — รันในทรีนี้ไม่ได้) ต้องปรับ: GL-1 (Cr 2200/รายได้ของบิล settle ไม่รวมอาหาร) · GL-2 (ไม่มี reversal ของบิลร้าน — มี JV #RCXFER# แทน · รายได้รวมยังครั้งเดียว · 1100 = 0) · GL-3 (บล็อก SVC H.5 ยังมี reverseFor สำหรับข้อมูลเดิม)
- **HR** `filings/service.ts`: ภ.ง.ด.1/1ก นับเฉพาะรอบ PAID ตามวันจ่ายจริง · `filings/ui.tsx` กล่องยอดรวม · `index.ts` ส่งออก `payrollPnd1Part` — ชุด `qc-hr-h3.6*` (QC4) ต้องรันในเลน HR (ข้อที่คาดว่ารอบ APPROVED/payDate นับในเดือน จะเปลี่ยน)
- **ตั๋ว/คลินิก/โรงเรียน** actions + หน้าจอ: ตัวเลือกช่องทางรับเงิน · **AI** `tools.ts`/`proposals.ts` ticket_mark_paid payType
- **บัตรกำนัล** (ผ่าน gl) REST use มี VAT · ชุด `qc-hf-tx` `qc-pos-p2.9` (QC4) ต้องรันในเลน POS
- **kernel** `core/outbox.ts` แยก processOne (พฤติกรรม drain เดิม) + `dispatchOutboxEvents`

## migration
ไม่มี

## พบเพิ่ม (ไม่ได้ไล่)
- 50 ทวิ รายปีของ HR ยังนับรอบ APPROVED ตาม payDate (`runsIn` ที่ `issueTaxCertificate`) — ควรใช้ `pndRunsIn` เดียวกัน (เลน HR ตัดสิน)
- ไฟล์ยื่น ภ.ง.ด.1 ของ HR มีเฉพาะรายการเงินเดือน — รายการ 40(1) ผ่านเอกสารต้องเพิ่มเอง (หน้าจอบอกแล้ว)

## ด่านสุดท้าย (HEAD bd305914d · `/tmp/shark-acc-qc/audit1214/b2/gates.txt` · `gate/SUMMARY.txt` · `gate/logs/` · `logs/tc-final.log` `logs/build-final.log`)
- typecheck ไม่ใช้แคช rc=0 (13:24Z) · `next build --webpack` rc=0 (13:39Z) · 3217 restart (/login 200) · reseed rc=0
- ชุดบัญชีเต็ม (qc-acc-v2-* · qc-account-* · qc-ai-* + visual) — ไม่เขียว: attachments · mobile J3 · schema (ฐานเดิม) · qc-acc-v2-guard (หน้าใหม่ไม่อยู่ในทะเบียนสิทธิ์ของ route → เพิ่มใน `guard.ts` แล้ว รันซ้ำ) · qc-account-api-docs F2.4 + qc-account-api-openapi OA-4.5 (`documents.public-link.revoke` ของ S2-A ไม่อยู่ใน endpoints.md ที่สร้างไว้ — มีมาก่อน B2 · เลน S2-A/A2) · visual t4b/t5b/t7a/t7b รอบแรก rc=2 → รอบ vis หลัง KEEP ผ่านหมด · qc-ai-actions/analyst/growth (ของ main)
- KEEP 9 ชุดเขียว · b2 30/30 · s2b 39/39 · period-assets 129 · month-close 20 · policy 150
- โมดูลอื่น: hotel-money 5/5 · hotel-refund 15/15 · hotel-public 15/15 · inventory-account 23/23 · ticket-money 6/6 · ticket-cancel 10/10 · clinic 8/8 · clinic-refund 13/13 · school 7/7 · school-refund 11/11 · สมาชิก m2.6 23/25 (S1.1 S7.2 ฐานเดิม · S4.2 ที่แก้ผ่าน) · m2.7 22/23 · m2.8 22/31 · m2.10 19/20 (ฐานเดิมทั้งหมด)
- ภาพหน้าจอ `/tmp/shark-acc-qc/audit1214/b2/shots/` (postings-m/d · month-close-m/d · ไม่มีเลื่อนแนวนอน · ไม่มี pageerror)
- ต้องรันในเลนอื่น (ฐาน QC4/qc-svc): `qc-svc-h.5` (คาดว่า GL-1/GL-2/GL-3 ต้องปรับตามหัวข้อโรงแรม) · `qc-hr-h3.6*` · `qc-pos-p2.9` · `qc-hf-tx` · `qc-pos-p1.12`
