# HRAPI-8 — รายการเพิ่ม/หัก · หักค่าของ · ยอดยกมาต้นปี (22 ธ.ค. 2569 · `wip/hr-api-8` · ฐาน cc766c733)

ไฟล์ใหม่ (`src/lib/modules/hr/`): `api/ops/pay-adjust-write.ts` · `api/ops/stock-charge-write.ts` · `api/ops/opening-ytd-write.ts` · `api/adjust-card.ts` · `api/serialize-adjust.ts` · `adjustment-facts-gated.ts` · ข้อสอบ `scripts/qc-hr-api-8{,b,-lib}.mts`

## 1. op ที่สร้าง — 13 เขียน + 2 อ่าน
งานเขียนทุกตัว: tier 3 · channel `tool` (คีย์ยิง REST ตรง = 403 `human_confirmation_required`) · scope คีย์ `hr.payroll.write` · สกิล `hr_payroll` · มี target/card/basis/expect
| op · แถว inventory | METHOD path | เครื่องมือ | เสี่ยง | คีย์ของคน + ด่าน |
|---|---|---|---|---|
| payAdjustments.create · P19 | POST /payroll/adjustments | hr_pay_adjustments_create | NORMAL (แค่ยื่น รออนุมัติ) | `hr.payadjust.request` · `noPayGate` · สาขาประจำ/ยืมตัววันนี้ |
| payAdjustments.approve · P20 | POST …/{adjustmentId}/approve | hr_pay_adjustments_approve | DESTRUCTIVE | `hr.payadjust.approve` + เห็นเงินเดือน + ขอบเขตค่าจ้าง |
| payAdjustments.reject · P20 | POST …/{adjustmentId}/reject | hr_pay_adjustments_reject | NORMAL (ปิดคำขอ ยื่นใหม่ได้) | `hr.payadjust.reject` + เหมือนบน |
| payAdjustments.delete · P21 | DELETE …/{adjustmentId} | hr_pay_adjustments_delete | DESTRUCTIVE | `approve` + เหมือนบน |
| payAdjustments.move · P22 | POST …/{adjustmentId}/move | hr_pay_adjustments_move | DESTRUCTIVE | `approve` + เหมือนบน |
| payAdjustments.giveBack · P23 | POST …/{adjustmentId}/give-back | hr_pay_adjustments_give_back | NORMAL (แค่ยื่น) | `request` + เห็นเงินเดือน + ขอบเขตค่าจ้าง |
| stockCharges.create · P28 | POST /payroll/stock-charges | hr_stock_charges_create | DESTRUCTIVE (ตัดสต็อกแล้วไม่คืน) | `request` · `noPayGate` · ไม่ใช่ของตัวเอง · ตัดสต็อก = `inventory.movement.consume` |
| stockCharges.withdraw · P29 (ผู้อนุมัติ) | POST …/{chargeId}/withdraw | hr_stock_charges_withdraw | DESTRUCTIVE | `approve` + เห็นเงินเดือน + ขอบเขตค่าจ้าง |
| stockCharges.withdrawMine · P29 (ผู้ยื่น) | POST …/{chargeId}/withdraw-mine | hr_stock_charges_withdraw_mine | NORMAL (ปิดคำขอตัวเอง) | `request` · `noPayGate` · เป็นผู้ยื่นเอง + ยังรออนุมัติ |
| stockCharges.repaid · P30 | POST …/{chargeId}/repaid | hr_stock_charges_mark_repaid | DESTRUCTIVE | `approve` + เห็นเงินเดือน + ขอบเขตค่าจ้าง |
| openingYtd.put · P32 | PUT /payroll/opening-ytd/{employeeId} | hr_opening_ytd_update | DESTRUCTIVE | `hr.payroll.pay` + เห็นเงินเดือน + ทุกสาขา (หรือ OWNER) |
| openingYtd.none · P32 (ยอดศูนย์) | POST …/{employeeId}/none | hr_opening_ytd_none | DESTRUCTIVE | เหมือนบน |
| openingYtd.putBulk · P33 | PUT /payroll/opening-ytd | hr_opening_ytd_bulk_update | DESTRUCTIVE | เหมือนบน · ≤ 20 คน |
| payAdjustments.giveBackPeriod (อ่าน) | GET …/{adjustmentId}/give-back-period | hr_pay_adjustments_give_back_period | — | คีย์ `hr.payrun.read` · คน = ผู้ดูเงินเดือน · ลงประวัติอ่าน |
| stockCharges.mine (อ่าน) | GET /payroll/stock-charges/mine | hr_stock_charges_mine | — | คน `request` (ไม่ต้องเห็นเงินเดือน) · คีย์ = 403 `person_required` · ไม่มียอดเงิน |

## 2. แถวที่ไม่ได้สร้าง
- **P24 `setAdjustmentConsentAction` = ตาย**: ไม่มีหน้าจอ/ผู้เรียกอื่นเลย (มีแค่ action + export ใน `hr/index.ts`) ⇒ ไม่มีด่านหน้าจอให้เทียบ และเป็นการบันทึกความยินยอม — ไม่สร้าง · ผลที่ตามมาดูข้อ 5.1
- `saveOpeningYtdAction` / `zeroOpeningYtdAction` = ไม่มีผู้เรียก แต่**ความสามารถไม่ตาย**: ปุ่มรายคนเรียก `…OneAction` ซึ่งใช้ `one()` ตัวเดียวกัน ⇒ มี op แล้ว
- `clearOpeningYtd` (ล้างยอดยกมา) = ไม่มี action/ปุ่ม — ไม่สร้าง
- ความยินยอมที่พนักงานให้เอง = ใบ HRAPI-11 (ตอนนี้ในระบบยังไม่มีทางนั้น — พนักงานได้แค่เห็นรายการ/วันที่ลงนามและการแจ้งเตือน)

## 3. หนังสือยินยอมให้หักเงิน — ใครทำอะไรได้ (ตรวจในโค้ด)
| เรื่อง | หน้าจอ | op |
|---|---|---|
| หักค่าของ/ค่าเสียหาย | ผู้ยื่นติ๊ก "มีหนังสือที่พนักงานลงนามแล้ว" + เลขที่ + วันที่ (ไม่เกินวันนี้) · ขาด = ไม่สร้าง · เก็บผู้บันทึก = คนที่กด | ช่อง `signedConsentOnFile` `consentRef` `consentSignedOn` ส่งเข้าบริการตัวเดียวกัน ขาด/เท็จ/วันอนาคต = `CONSENT_REQUIRED` ตั้งแต่ตอนเสนอ · การ์ดบอกว่าผู้กดยืนยัน (2 ชั้น) เป็นผู้รับรอง · ผู้บันทึก = คนกดยืนยัน ไม่ใช่ผู้ช่วย ไม่ใช่พนักงาน |
| อนุมัติรายการหักค่าของ | เห็นเลขที่/วันที่ · ไม่มีบันทึก = ป้ายเตือน แต่**กดอนุมัติได้** | การ์ดบอกเลขที่/วันที่ · ไม่มีบันทึก = ไม่ให้เสนอ (`CONSENT_MISSING`) — **เข้มกว่าหน้าจอ** |
| รายการหักทั่วไป (DEDUCTION) | ยื่น/อนุมัติได้โดยไม่มีหนังสือ (ไม่มีช่อง) | เท่าหน้าจอ + การ์ดเขียนว่า "ระบบไม่มีบันทึก — ตรวจเอกสารก่อน" และข้อกฎหมาย ม.76/77 |
| ยินยอมของรายการหักทั่วไป (P24) | ไม่มีปุ่ม | ไม่มี op |
| พนักงานให้ความยินยอมเอง | ไม่มี | ใบ HRAPI-11 |

## 4. บริการที่แก้ (ไม่ส่ง = ทางเดิมทุกอย่าง · หน้าจอไม่ส่ง · ทำเครื่องหมาย `HRAPI-8`)
- `payroll.ts` (เฉพาะฟังก์ชันรายการเงิน): `requestAdjustment` `decideAdjustment` `cancelAdjustment` `moveStrandedAdjustment` `giveBackClaim` รับ `dryRun` (ตรวจครบแล้วหยุดก่อนเขียน — ใช้ทำการ์ด) และ `expect` (แถว/งวดที่จะไปเข้า/ยอดที่คืนได้ที่คนเห็น) · อนุมัติ ย้าย คืนเงิน เทียบในธุรกรรม · ไม่อนุมัติ/ลบ เทียบในเงื่อนไขของคำสั่งเขียน (ยอดของแถวไม่มีทางแก้ในที่เดิม) · + ชนิด `AdjustDry` `AdjustExpect` `AdjustOpts`
- `payroll-gated.ts`: ตัวห่อ 4 ตัวรับ `opts` ส่งต่อ · `export` หน้า `payCan` และ `adjustmentGate` · รหัสใหม่ `ADVANCE_OPEN` `REFUND_AFTER_LEAVING`
- `stock-charge.ts`: ยื่นรับ `dryRun`/`expect` (ยอด+งวด) · ถอนรับ `expect` (ยอด+ผลที่จะเกิด — ไม่ตรง = ย้อนทั้งธุรกรรม) · คืนแล้วรับ `expect` (ยอดค้าง) · ตัวอ่านใหม่ `stockChargeFacts` (ด่าน `chargeGate` เดิม)
- `payroll-opening.ts`: บันทึกรายคนรับ `dryRun` (ไม่ลงประวัติคำปฏิเสธ) · การเทียบใช้ `expectRev` เดิมซึ่งอยู่ใต้ล็อกอยู่แล้ว
- `scripts/qc-hf-hr-privacy.mts` `ORACLE-EDIT (HRAPI-8)`: รูปคำสั่งเรียกที่อนุญาตเติม `, opts` สองบรรทัด

⚠️ ตอนรวมกับ `wip/hr-api-7`: แตะ `payroll.ts`/`payroll-gated.ts` คนละฟังก์ชัน · จุดชนที่คาด = บรรทัด import ใน `payroll-gated.ts` รายชื่อเครื่องมือ/summary ใน `ai/skills.ts` `registry.ts` และเอกสารที่ gen · ตัวช่วยเล็กใน `adjust-card.ts` (must/refuse/targetOf/periodTh/info) ซ้ำกับ `payroll-card.ts` ของใบ 7 รวมทีหลังได้

## 5. ช่องโหว่/ความไม่ตรงของเดิมที่พบ (รายงาน ไม่ได้แก้)
1. 🟠 ร้านที่ใช้เครื่องคิดรุ่น 2 หักรายการทั่วไปได้ไม่เกิน 10%/20% เมื่อไม่มี `consentAt` แต่ไม่มีปุ่มบันทึกหนังสือยินยอมเลย ⇒ ธง `CAP_NEEDS_CONSENT` แก้ไม่ได้จากหน้าจอ (ต้องทำปุ่ม P24 หรือยื่นผ่าน "หักค่าของ")
2. 🟡 อนุมัติรายการหักค่าของที่ไม่มีบันทึกหนังสือยินยอมได้จากหน้าจอ (มีแค่ป้าย) — ปกติไม่เกิดเพราะแถวสร้างพร้อมหนังสือ
3. 🟡 หน้า/บริการยื่นหักค่าของด้วย `itemId` ไม่ตรวจสิทธิ์อ่านคลัง (ตรวจเฉพาะตอนตัดสต็อก) — POST แต่งเองระบุสินค้าได้ · op ปฏิเสธผู้ที่อ่านคลังไม่ได้ เพราะการ์ดจะบอกชื่อสินค้า
4. 🟡 `requestAdjustment` ตรวจ "งวดมีรอบแล้ว" นอกธุรกรรม ⇒ สร้างรอบพร้อมกันอาจได้คำขอค้างในงวดที่มีรอบ (ตอนอนุมัติย้ายงวดให้เอง)

## 6. การตัดสินใจ/ส่วนที่ต่าง
- อนุมัติ/ไม่อนุมัติ และ ถอน/ถอนของฉัน แยกเป็นสอง op: ปุ่มใช้คนละคีย์/คนละด่าน ส่วนคำประกาศของฐานมี `personKeys` ชุดเดียวต่อ op (รวมกัน = ผู้ถือคีย์เดียวกดอีกปุ่มได้ หรือผู้ยื่นที่ไม่เห็นเงินเดือนถูกกัน)
- `stockCharges.mine` ไม่ใช้ `person: true` เพราะแบบนั้นบังคับให้บัญชีผูกกับพนักงาน แต่หน้าจอเปิดให้ผู้ถือคีย์ยื่นที่ไม่มีแถวพนักงานด้วย — ให้คีย์ได้ `person_required` จาก handler แทน (REST ตอบ 403 เสมอ)
- ผู้ยื่นที่ไม่เห็นเงินเดือน: ยอด OT ที่คิดจากค่าจ้าง ต้นทุนสินค้า และยอดของรายการที่ถอน ไม่อยู่บนการ์ด คำตอบ หรือ payload
- ยื่นรายการ: ต้องส่งยอด **หรือ** ชั่วโมงอย่างใดอย่างหนึ่ง (หน้าจอรับทั้งคู่แล้วใช้ชั่วโมง) · ระบุสินค้าต้องบอก `takeStock` ชัด ๆ · ไม่รับ `note` ในคืนเงิน (ฟอร์มไม่มีช่อง)
- ยอดยกมาหลายคน: เพดาน 20 คน และการ์ดต้องไม่เกิน 1,500 ตัวอักษร ⇒ ถ้ามีค่าเดิมทุกคนจะได้จริงราว 10 คน เกินนั้นปฏิเสธพร้อมบอกให้แบ่ง · แถวผิดบอกครบทุกแถวก่อนเสนอ · เขียนทั้งหมดหรือไม่มีเลย
- "คืนแล้ว" ซ้ำ = ปฏิเสธ `ALREADY_REPAID` (หน้าจอตอบว่าสำเร็จจากผลเดิม)
- เจ้าของร้านอนุมัติรายการที่ตัวเองยื่นได้ (เท่าหน้าจอ) — การ์ดเขียนว่า "คุณเป็นผู้ยื่นเอง"

## 7. ผล (โค้ด ca0c25343 · ล็อกอยู่ที่ `/root/hr-runs/hrapi-8/`)
- `qc-hr-api-8` 19/19 (คู่แฝด: เครื่องมือ vs server action จริง เทียบทุกแถว+ประวัติ+สต็อก+outbox) · `qc-hr-api-8b` 19/19 (14 คน × 13 op · ยอดเก่า · สถานะ · ห้องร่วม · MCP) · fitness 63/63 · fitness:hr 9/9 · typecheck (studio) `head=ca0c25343` errors=0 (รอบสอง · รอบแรก 3 error ในไฟล์ข้อสอบ) · `gen-hr-api-docs --check` ผ่าน
- ชุดเดิม: api-0 27/27 · api-0b 25/25 · api-1 16/16 · api-1b 20/20 · api-5 21/21 · h4.8 48/48 · h4.3 43/43 · mcp-platform 76/76 · ai-skills 23/23 · tools-batch-b 98/98 · ai-proposals 16/16 · h3.4-ytd 44/44 · h4.6 69/69 · payadjust 27/27 · hf-hr-privacy 194/194 · h3.5 53/53 · h3.8 79/79 · h2.10 57/57 · h2.11 70/70 · h3.2 64/64
- แดงที่ไม่ใช่ของใบนี้: seed-hr-qc 33/34 (D1) · api-svc 395/396 (ลำดับ `leaveIds`) · h3.4 84/85 · money-2 56/57 · h0.2 57/58 (ทั้งสาม = Z1 เศษแถวบัญชี) · preprod-1 53/57 (ST2 ST5 Z1 เดิม · **ST6 แดงเพราะ `ops/settings-shared.ts` ของใบ 5** ชี้ไฟล์นั้นไฟล์เดียว)
- ลองทำโค้ดเสีย 18 จุด (รันเฉพาะส่วนที่เกี่ยวของ 8b) แดงทุกจุด: คีย์อนุมัติแทนคีย์ไม่อนุมัติ · การเห็นเงินเดือน (3 ชั้นพร้อมกัน) · ขอบเขตค่าจ้าง · ตัดสินของตัวเอง · ยอดยกมาของตัวเอง · ติ๊กยินยอมแทนผู้ใช้ · อนุมัติรายการไม่มีหนังสือยินยอม · channel tier 3 · เทียบแถวในบริการ · เทียบงวดที่จะเข้า · handler ไม่ส่งยอด · basis ของการ์ด · ผลของการถอน · กติกาห้องส่วนตัว · ต้นทุนหลุดถึงผู้ยื่น · ถอนคำขอของคนอื่น · ยอดคืนที่เหลือ · รุ่นของยอดยกมา
  - basis ของการ์ดรอบแรก**ไม่แดง** (ชั้นในบริการจับแทนครบทุกกรณี) จึงเพิ่มกรณีที่มีแต่ basis จับได้ (หนังสือยินยอมหายหลังเสนอ) แล้วแดง

## 8. ยังไม่ได้ตรวจ
- โมเดลจริง/ลูกข่าย MCP จริง · หน้าจอ (ไม่ได้เปิดเซิร์ฟเวอร์) · วงจรคืนเงินบนรอบรุ่น 2 ที่อนุมัติจริง (ใช้แถวรอบจำลอง) · ผลเพดานหักของเครื่องรุ่น 2 ตรวจแค่ข้อความบนการ์ด
- ถอนรายการที่ค้างสถานะ `CANCELLING` (ทำต่อ) และการล้มกลางทางหลังตัดสต็อก: เขียนทางไว้ ไม่มีข้อสอบ · ชุด `qc-sec-*` ไม่ได้รัน

## 9. คำถาม
1. P24: จะทำปุ่ม/ทางบันทึกหนังสือยินยอมของรายการหักทั่วไปไหม (ข้อ 5.1) — ถ้าทำ op ควรตามหลังหน้าจอ
2. การ์ดห้ามอนุมัติรายการหักค่าของที่ไม่มีหนังสือยินยอม เข้มกว่าหน้าจอ — คงไว้ หรือให้เป็นแค่คำเตือน?
