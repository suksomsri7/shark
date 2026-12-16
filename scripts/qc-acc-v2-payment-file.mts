// QC ACC T6.10 — ไฟล์รายการโอน (รูปแบบที่ร้านตั้งเอง) · design note ledger/wo-notes/T6.10.md
// ฟิกซ์เจอร์ของตัวเอง (ร้านทิ้งของ acc-v2-wht-fixture · ลบเองตอนจบ) · ไม่มีอะไรส่งไปธนาคาร
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-acc-v2-payment-file.mts
//
// เฉลยมือ (บาท · ร้านบริษัทจำกัด ไม่จด VAT · ผู้ขายบริษัทไทย):
//   b1 ผู้ขาย A ค่าบริการ 10,000 ติดธง ม.40(8) 3% ⇒ หัก 300 · โอน 9,700
//   b2 ผู้ขาย A สินค้า 5,000 ไม่ติดธง ⇒ หัก 0 · โอน 5,000
//   b3 ผู้ขาย B ค่าบริการ 2,000 ติดธง 3% · บัญชีผู้รับไม่ครบ ⇒ ไม่ใส่ในไฟล์ (หลังกรอกครบ: หัก 60 · โอน 1,940)
//   b4 ผู้ขาย C (ตัวแทนหักภาษี) ค่าบริการ 8,000 ติดธง 3% ⇒ หัก 0 · โอน 8,000
//   ไฟล์ 1 (ก่อนกรอก B) = b1 b2 b4 → 3 รายการ รวม 22,700 · หลังกรอก B = 4 รายการ รวม 24,640
//   b6 ผู้ขาย A 3,000 ไม่ติดธง → ไฟล์ 3 → จ่าย 3,000 + จับคู่ statement ⇒ "จ่ายแล้ว"
//   ใบรวมจ่าย ผู้ขาย A: b7 1,000 + b8 2,500 (ไม่ติดธง) ⇒ 2 รายการ รวม 3,500
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-acc-v2-payment-file");
import { readFileSync } from "node:fs";
import { join } from "node:path";
const F = await import("./acc-v2-wht-fixture.mts" as string);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const { chk, finish } = F.makeChecker();
const src = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const shops: Any[] = [];
const B = 100;
try {
  const PS = (await import("@/lib/modules/account/payment-file-shared" as string)) as Any;
  const PF = (await import("@/lib/modules/account/payment-file" as string)) as Any;
  const PM = (await import("@/lib/modules/account/payment" as string)) as Any;
  const GR = (await import("@/lib/modules/account/group" as string)) as Any;
  const W = (await import("@/lib/core/settings/legal/warnings" as string)) as Any;

  // ═══ P ส่วนคำนวณล้วน ═══
  console.log("\nP ตัวจัดรูปแบบ · ตรวจผู้รับ · ตัวสร้างไฟล์:");
  chk("P1.1", "จำนวนเงิน: 0.00 · 0.00_NODOT · #,##0.00 · ติดลบ · เศษสตางค์", PS.fmtAmount(150050, "0.00") === "1500.50" && PS.fmtAmount(150050, "0.00_NODOT") === "150050" && PS.fmtAmount(123456789, "#,##0.00") === "1,234,567.89" && PS.fmtAmount(-5, "0.00") === "-0.05" && PS.fmtAmount(100, null) === "1.00", "ถูก", [PS.fmtAmount(150050, "0.00"), PS.fmtAmount(123456789, "#,##0.00")]);
  chk("P1.2", "วันที่: DD/MM/YYYY · YYYYMMDD · DDMMYYYY · YYYY-MM-DD · DD/MM/BBBB · DDMMBBBB (พ.ศ.)", PS.fmtDate("2026-11-26", "DD/MM/YYYY") === "26/11/2026" && PS.fmtDate("2026-11-26", "YYYYMMDD") === "20261126" && PS.fmtDate("2026-11-26", "DDMMYYYY") === "26112026" && PS.fmtDate("2026-11-26", "YYYY-MM-DD") === "2026-11-26" && PS.fmtDate("2026-11-26", "DD/MM/BBBB") === "26/11/2569" && PS.fmtDate("2026-11-26", "DDMMBBBB") === "26112569", "ถูก", PS.fmtDate("2026-11-26", "DDMMBBBB"));
  const c0 = PS.checkPayee({});
  const c1 = PS.checkPayee({ payAccountName: "บจก. เอ", payAccountNo: "123-4", payBankName: "กสิกรไทย" });
  const c2 = PS.checkPayee({ payAccountName: "บจก. เอ", payAccountNo: "012-3-45678-9", payBankCode: "004" });
  chk("P1.3", "ตรวจผู้รับ: ว่าง = ขาด 3 · เลขบัญชี 5 หลัก = ไม่ผ่าน · รหัสธนาคารอย่างเดียวพอ", !c0.ok && c0.missing.length === 3 && !c1.ok && /6–20/.test(c1.missing.join()) && c2.ok, "ถูก", [c0, c1, c2]);
  const it = (seq: number, o: Record<string, unknown> = {}) => ({ seq, documentId: `d${seq}`, docNo: `EXP-${seq}`, contactId: "c", payeeName: "บจก. เอ", bankCode: "004", bankName: "กสิกรไทย", accountNo: "012-3-45678-9", taxId: null, email: null, grossSatang: 1000000, whtSatang: 30000, amountSatang: 970000, reference: `EXP-${seq}`, ...o });
  const meta = { batchNo: "PF202611-0001", payDate: "2026-11-26", debitAccount: "111-2-33333-4" };
  const g = PS.buildPayfile(PS.PAYFILE_DEFAULT_TEMPLATE, [it(1), it(2, { payeeName: "=SUM(A1)", amountSatang: 500000 })], meta);
  chk("P2.1", "แม่แบบตั้งต้น CSV: BOM · แถวหัวคอลัมน์ · CRLF · 2 รายการ · รวม 14,700 · ชื่อไฟล์ .csv", g.content.startsWith("﻿\"ลำดับ\",\"ชื่อบัญชีผู้รับ\"") && g.content.split("\r\n").length === 4 && g.count === 2 && g.totalSatang === 1470000 && g.fileName === "payment-PF202611-0001.csv" && g.errors.length === 0, "ถูก", g);
  chk("P2.2", "แถวรายการ: เลขบัญชีตัดขีด · 9700.00 · วันที่ 26/11/2026 · อ้างอิงเลขเอกสาร", g.lines[1] === '"1","บจก. เอ","กสิกรไทย","004","0123456789","9700.00","26/11/2026","EXP-1","EXP-1"', "แถว", g.lines[1]);
  chk("P2.3", "กันสูตรสเปรดชีต: ชื่อ =SUM(A1) → '=SUM(A1)", g.lines[2]!.includes(`"'=SUM(A1)"`), "'=SUM", g.lines[2]);
  const fx = {
    id: "fx1", name: "ความกว้างคงที่ทดสอบ", layout: "FIXED", delimiter: ",", quote: false, headerRow: false, lineEnding: "LF", encoding: "UTF8",
    columns: [
      { field: "fixed", header: "", width: 1, align: "LEFT", pad: " ", format: null, value: "D" },
      { field: "accountNo", header: "", width: 10, align: "LEFT", pad: " ", format: "DIGITS", value: null },
      { field: "amount", header: "", width: 12, align: "RIGHT", pad: "0", format: "0.00_NODOT", value: null },
      { field: "payeeName", header: "", width: 12, align: "LEFT", pad: " ", format: null, value: null },
    ],
    headerTemplate: "H{debitAccount:15}{date}", trailerTemplate: "T{count:5}{totalSatang:12}",
  };
  const f = PS.buildPayfile(fx, [it(1, { payeeName: "AAA" }), it(2, { payeeName: "BBB", amountSatang: 500000 })], { ...meta, debitAccount: "1112333334" });
  chk("P3.1", "ความกว้างคงที่: แถวหัว H + บัญชีต้นทางเติมช่องว่างถึง 15 + วันที่ 26/11/2026", f.lines[0] === "H1112333334     26/11/2026", "H1112333334     26/11/2026", f.lines[0]);
  chk("P3.2", "แถวรายการ: D + บัญชี 10 + ยอด 12 ชิดขวาเติม 0 (สตางค์ไม่มีจุด) + ชื่อ 12", f.lines[1] === "D0123456789000000970000AAA         " && f.lines[2] === "D0123456789000000500000BBB         ", "D0123456789000000970000AAA", [f.lines[1], f.lines[2]]);
  chk("P3.3", "แถวท้าย: จำนวน 5 หลัก · ยอดรวมสตางค์ 12 หลัก · LF · ไม่มี BOM · .txt", f.lines[3] === "T00002000001470000" && !f.content.startsWith("﻿") && f.content.endsWith("\n") && !f.content.includes("\r") && f.fileName.endsWith(".txt"), "T00002000001470000", f.lines[3]);
  const over = PS.buildPayfile(fx, [it(1, { payeeName: "ชื่อยาวเกินสิบสองตัวอักษรแน่นอน" })], meta);
  chk("P3.4", "ยาวเกินความกว้าง = ข้อผิดพลาด (ไม่ตัดเงียบ)", over.errors.some((e: Any) => e.seq === 1 && e.field === "payeeName" && /เกินความกว้าง 12/.test(e.reason)) && over.lines[1]!.includes("ชื่อยาวเกินสิบสองตัวอักษรแน่นอน"), "error", over.errors);
  const badVar = PS.buildPayfile({ ...fx, trailerTemplate: "T{nope}{count:2}" }, Array.from({ length: 100 }, (_, i) => it(i + 1)), meta);
  chk("P3.5", "ตัวแปรไม่รู้จัก = ข้อผิดพลาด · {count:2} กับ 100 รายการ = ยาวเกิน", badVar.errors.some((e: Any) => /ไม่รู้จักตัวแปร \{nope\}/.test(e.reason)) && badVar.errors.some((e: Any) => /\{count\} ยาว 3 เกินความกว้าง 2/.test(e.reason)), "2 errors", badVar.errors.filter((e: Any) => e.seq === null));
  // audit 1214 R4 ต่ำ 1 ▸ อักขระควบคุมในข้อมูล = ข้อผิดพลาดทั้งแบบความกว้างคงที่และแบบมีตัวคั่น
  const ctlF = PS.buildPayfile(fx, [it(1, { payeeName: "AA\nD999" })], meta);
  const ctlD = PS.buildPayfile(PS.PAYFILE_DEFAULT_TEMPLATE, [it(1, { payeeName: "A\tB" })], meta);
  chk("P3.4b", "ชื่อมีขึ้นบรรทัดใหม่ (แบบคงที่) / แท็บ (แบบมีตัวคั่น) = ข้อผิดพลาด 'อักขระควบคุม'", ctlF.errors.some((e: Any) => e.seq === 1 && /อักขระควบคุม/.test(e.reason)) && ctlD.errors.some((e: Any) => e.seq === 1 && /อักขระควบคุม/.test(e.reason)), "error", [ctlF.errors, ctlD.errors]);
  const zero = PS.buildPayfile(PS.PAYFILE_DEFAULT_TEMPLATE, [it(1, { amountSatang: 0 })], meta);
  chk("P3.6", "ยอดโอน 0 = ข้อผิดพลาด", zero.errors.some((e: Any) => e.field === "amount"), "error", zero.errors);

  // ═══ D ฐานข้อมูล ═══
  console.log("\nD ไฟล์จากบันทึกซื้อที่ค้างจ่าย:");
  const co = await F.makeShop("pf", { entityKind: "COMPANY", vat: false });
  shops.push(co);
  const ctx = co.ctx;
  const vA = await co.vendor("บจก. ผู้ขายเอ");
  const vB = await co.vendor("นาย บี", { legalType: "PERSON" });
  const vC = await co.vendor("บจก. ตัวแทนหักภาษี");
  await co.prisma.accountContact.update({ where: { id: vC.id }, data: { whtAgent: true } });
  const setA = await PF.setContactPayeeBank(ctx, vA.id, { payBankName: "กสิกรไทย", payBankCode: "004", payAccountNo: "012-3-45678-9", payAccountName: "บจก. ผู้ขายเอ" }, co.owner.id);
  const setC = await PF.setContactPayeeBank(ctx, vC.id, { payBankName: "ไทยพาณิชย์", payAccountNo: "4567890123", payAccountName: "บจก. ตัวแทนหักภาษี" }, co.owner.id);
  const setBad = await PF.setContactPayeeBank(ctx, vB.id, { payAccountNo: "12a45" }, co.owner.id);
  chk("D1.1", "บัญชีรับเงิน: A ครบ · C ครบ (ชื่อธนาคารอย่างเดียว) · เลขบัญชีมีตัวอักษร = ปฏิเสธ", setA.ok && setA.payee.complete && setC.ok && setC.payee.complete && setBad.ok === false, "ครบ/ครบ/ปฏิเสธ", [setA, setC, setBad]);
  const svc = (amount: number) => [{ description: "ค่าบริการ", amount: amount * B, lineKind: "SERVICE", whtIncomeType: "M40_8", whtRateBp: 300 }];
  const b1 = await F.makeExpense(co, vA.id, svc(10_000), { vatMode: "NONE" });
  const b2 = await F.makeExpense(co, vA.id, [{ description: "สินค้า", amount: 5_000 * B, lineKind: "GOODS" }], { vatMode: "NONE" });
  const b3 = await F.makeExpense(co, vB.id, svc(2_000), { vatMode: "NONE" });
  const b4 = await F.makeExpense(co, vC.id, svc(8_000), { vatMode: "NONE" });
  const docNo = async (id: string) => (await co.prisma.accountDocument.findUnique({ where: { id }, select: { docNo: true } }))?.docNo;
  const pv = await PF.previewPayfile(ctx, { docIds: [b1, b2, b3, b4, "no-such-doc"], payDate: "2026-11-26" });
  const P = pv.ok ? pv.preview : null;
  const cand = (id: string) => P?.candidates.find((c: Any) => c.documentId === id);
  chk("D2.1", "b1: ยอดค้าง 10,000 · ภาษีหักที่คาด 300 (3%) · โอน 9,700", cand(b1)?.grossSatang === 10_000 * B && cand(b1)?.whtSatang === 300 * B && cand(b1)?.amountSatang === 9_700 * B && cand(b1)?.whtRateBp === 300, 9_700 * B, cand(b1));
  chk("D2.2", "b2 สินค้าไม่ติดธง: หัก 0 · โอน 5,000", cand(b2)?.whtSatang === 0 && cand(b2)?.amountSatang === 5_000 * B && /ไม่มีรายการที่ติดธง/.test(cand(b2)?.whtNote), 5_000 * B, cand(b2));
  chk("D2.3", "b4 ผู้ขายเป็นตัวแทนหักภาษี: หัก 0 · โอน 8,000", cand(b4)?.whtSatang === 0 && cand(b4)?.amountSatang === 8_000 * B && /ตัวแทนหักภาษี/.test(cand(b4)?.whtNote), 8_000 * B, cand(b4));
  chk("D2.4", "b3 บัญชีผู้รับไม่ครบ ⇒ ไม่ใส่ + เหตุผล + คำเตือน PAYFILE_PAYEE_INCOMPLETE · เอกสารที่ไม่มี ⇒ ไม่ใส่", !!P && P.excluded.some((e: Any) => e.documentId === b3 && /บัญชีผู้รับไม่ครบ/.test(e.reason)) && P.excluded.some((e: Any) => e.documentId === "no-such-doc" && e.reason === "ไม่พบเอกสาร") && P.warnings.some((w: Any) => w.code === "PAYFILE_PAYEE_INCOMPLETE"), "excluded", P?.excluded);
  chk("D2.5", "ไฟล์: 3 รายการ (b1 b2 b4) · รวม 22,700 · คำเตือน PAYFILE_CUSTOM_FORMAT · ไม่มีข้อผิดพลาด", P?.count === 3 && P?.totalSatang === 22_700 * B && P?.included.map((i: Any) => i.documentId).join() === [b1, b2, b4].join() && P?.warnings[0]?.code === "PAYFILE_CUSTOM_FORMAT" && P?.errors.length === 0, 22_700 * B, P && { count: P.count, total: P.totalSatang, w: P.warnings.map((w: Any) => w.code) });
  const n1 = await docNo(b1);
  chk("D2.6", "เนื้อไฟล์แถว 1: ผู้รับ · กสิกรไทย 004 · 0123456789 · 9700.00 · 26/11/2026 · อ้างอิงเลขเอกสาร", P?.content.split("\r\n")[1] === `"1","บจก. ผู้ขายเอ","กสิกรไทย","004","0123456789","9700.00","26/11/2026","${n1}","${n1}"`, "แถว", P?.content.split("\r\n")[1]);
  const wCF = W.LEGAL_WARNINGS.PAYFILE_CUSTOM_FORMAT;
  chk("D2.7", "ถ้อยคำ: แม่แบบที่ร้านตั้งเอง · ตรวจกับธนาคารก่อนใช้ · ไม่ส่งไปธนาคาร · ไม่เรียก 'ไฟล์ของธนาคาร'", /ร้านตั้งเอง/.test(P?.warnings[0]?.messageTh) && /ตรวจกับธนาคารก่อนใช้/.test(P?.warnings[0]?.messageTh) && /ไม่ส่งไปธนาคาร/.test(P?.warnings[0]?.messageTh) && wCF.tag === "S" && PS.PAYFILE_TITLE_TH === "ไฟล์รายการโอน (รูปแบบที่ร้านตั้งเอง) — ตรวจกับธนาคารก่อนใช้" && !/ไฟล์ของธนาคาร/.test(src("src/app/app/sys/[id]/account/payment-files/page.tsx")), "ถ้อยคำ", P?.warnings[0]?.messageTh);

  console.log("\nD3 กรอกบัญชีผู้รับ · สร้างไฟล์ · กันซ้ำ · สถานะ:");
  const setB = await PF.setContactPayeeBank(ctx, vB.id, { payBankName: "กรุงไทย", payAccountNo: "9876543210", payAccountName: "นาย บี" }, co.owner.id);
  const pv2 = await PF.previewPayfile(ctx, { docIds: [b1, b2, b3, b4], payDate: "2026-11-26" });
  chk("D3.1", "หลังกรอก B: 4 รายการ · b3 หัก 60 โอน 1,940 · รวม 24,640", setB.ok && setB.payee.complete && pv2.ok && pv2.preview.count === 4 && pv2.preview.totalSatang === 24_640 * B && pv2.preview.candidates.find((c: Any) => c.documentId === b3)?.whtSatang === 60 * B, 24_640 * B, pv2.ok && { n: pv2.preview.count, t: pv2.preview.totalSatang });
  const f1 = await PF.preparePayfile(ctx, { docIds: [b1, b2, b3, b4], payDate: "2026-11-26" }, co.owner.id);
  const F1 = f1.ok ? f1.file : null;
  chk("D3.2", "สร้างไฟล์ 1: เลขชุด PF202611-0001 · สร้างไฟล์แล้ว · 4 รายการ · 24,640 · sha256 ตรงเนื้อไฟล์", !!F1 && F1.batchNo === "PF202611-0001" && F1.status === "PREPARED" && F1.itemCount === 4 && F1.totalSatang === 24_640 * B && F1.items.every((i: Any) => !i.paid), "PF202611-0001", f1);
  const fc = F1 ? await PF.payfileContent(ctx, F1.id) : null;
  const sha = fc ? (await import("node:crypto")).createHash("sha256").update(fc.content, "utf8").digest("hex") : "";
  chk("D3.3", "เนื้อไฟล์ที่เก็บ = ตัวอย่าง · sha256 ตรง", !!fc && fc.content === pv2.preview.content.replace("PREVIEW", "PF202611-0001") && sha === fc.sha256 && sha === F1.contentSha256, "ตรง", fc && { sha, stored: fc.sha256 });
  const dup = await PF.preparePayfile(ctx, { docIds: [b2], payDate: "2026-11-26" }, co.owner.id);
  chk("D3.4", "กันจ่ายซ้ำ: b2 อยู่ในไฟล์ 1 ⇒ ต้องยืนยัน PAYFILE_DUPLICATE (ไม่สร้าง)", dup.ok === false && dup.warnings?.[0]?.code === "PAYFILE_DUPLICATE" && /PF202611-0001/.test(dup.warnings?.[0]?.messageTh ?? ""), "ack", dup);
  const dupOk = await PF.preparePayfile(ctx, { docIds: [b2], payDate: "2026-11-26", acknowledge: ["PAYFILE_DUPLICATE"] }, co.owner.id);
  chk("D3.5", "ยืนยันแล้วสร้างได้: PF202611-0002", dupOk.ok === true && dupOk.file.batchNo === "PF202611-0002", "PF202611-0002", dupOk);
  const v2 = dupOk.ok ? await PF.voidPayfile(ctx, dupOk.file.id, "ทดสอบซ้ำ", co.owner.id) : { ok: false };
  const vShort = dupOk.ok ? await PF.voidPayfile(ctx, dupOk.file.id, "x", co.owner.id) : { ok: false };
  const pv3 = await PF.previewPayfile(ctx, { docIds: [b2] });
  chk("D3.6", "ยกเลิกไฟล์ 2 (ต้องมีเหตุผล · ซ้ำไม่ได้) · b2 นับเฉพาะไฟล์ที่ยังไม่ยกเลิก (ไฟล์ 1)", v2.ok === true && vShort.ok === false && pv3.ok && pv3.preview.candidates[0].inBatches.join() === "PF202611-0001", "PF202611-0001", pv3.ok && pv3.preview.candidates[0].inBatches);
  const s1 = F1 ? await PF.markPayfileSent(ctx, F1.id, "KBank batch 12345", co.owner.id) : { ok: false };
  const s2 = F1 ? await PF.markPayfileSent(ctx, F1.id, null, co.owner.id) : { ok: false };
  chk("D3.7", "ทำเครื่องหมายส่งแล้ว (หมายเหตุเก็บไว้) · ซ้ำไม่ได้", s1.ok === true && s1.file.status === "SENT" && s1.file.sentNote === "KBank batch 12345" && s2.ok === false, "SENT", [s1.ok && s1.file.status, s2]);
  const sameDoc = await PF.payfileCandidates(ctx, { docIds: [b1, b1] });
  chk("D3.8", "ใบเดียวกันซ้ำในคำขอ ⇒ นับครั้งเดียว", sameDoc.ok && sameDoc.candidates.length === 1, 1, sameDoc.ok && sameDoc.candidates.length);

  console.log("\nD4 จ่ายแล้ว (บันทึกจ่าย + กระทบยอดกับรายการเดินบัญชี):");
  const b6 = await F.makeExpense(co, vA.id, [{ description: "ค่าของ", amount: 3_000 * B, lineKind: "GOODS" }], { vatMode: "NONE" });
  const f3 = await PF.preparePayfile(ctx, { docIds: [b6], payDate: "2026-11-27" }, co.owner.id);
  chk("D4.1", "ไฟล์ 3: 1 รายการ 3,000 · ยังไม่บันทึกจ่าย", f3.ok && f3.file.totalSatang === 3_000 * B && f3.file.status === "PREPARED" && !f3.file.items[0].paid, "PREPARED", f3);
  const CLK = (await import("@/lib/modules/account/clock" as string)) as Any;
  const today = new Date(CLK.accountNow().getTime() + 7 * 3600_000).toISOString().slice(0, 10); // นาฬิกาบัญชี (QC ตรึงได้ — seed) · จ่ายลงวันอนาคตไม่ได้
  const pay = await PM.recordPayments(co.tid, co.S, b6, [{ paidAt: today, financeAccountId: co.bank.id, amountSatang: 3_000 * B, note: "", whtIncomeType: null, whtRateBp: null, whtAmountSatang: 0, feeSatang: 0, cheque: null }], { userId: co.owner.id, keyBase: `qc-t610-b6-${Date.now()}` });
  const g3a = f3.ok ? await PF.getPayfile(ctx, f3.file.id) : null;
  chk("D4.2", "บันทึกจ่ายครบแต่ยังไม่กระทบยอด ⇒ ยังไม่ใช่ 'จ่ายแล้ว'", pay.ok === true && g3a?.items[0].paid === true && g3a?.items[0].reconciled === false && g3a?.status === "PREPARED", "PREPARED", [pay, g3a?.status]);
  const p6 = await co.prisma.accountDocumentPayment.findFirst({ where: { documentId: b6, voidedAt: null }, select: { entryId: true } });
  await co.prisma.accountBankStatement.create({ data: { tenantId: co.tid, systemId: co.S, financeId: co.bank.id, periodKey: "2026-11", source: "GENERIC", fileName: "qc-t610.csv", closingBalanceSatang: -3_000 * B, rowCount: 1, lines: { create: [{ tenantId: co.tid, systemId: co.S, financeId: co.bank.id, seq: 1, txDate: new Date("2026-11-27T05:00:00Z"), description: "โอนให้ผู้ขายเอ", amountSatang: -3_000 * B, fingerprint: `qc-t610-${Date.now()}`, status: "MATCHED", matchedEntryId: p6?.entryId ?? null }] } } });
  const g3b = f3.ok ? await PF.getPayfile(ctx, f3.file.id) : null;
  chk("D4.3", "จับคู่กับรายการเดินบัญชีแล้ว ⇒ 'จ่ายแล้ว' (คำนวณตอนอ่าน · สถานะที่เก็บยังเป็น PREPARED)", !!p6?.entryId && g3b?.status === "PAID" && g3b?.storedStatus === "PREPARED" && g3b?.items[0].reconciled === true, "PAID", g3b);
  const g1 = F1 ? await PF.getPayfile(ctx, F1.id) : null;
  chk("D4.4", "ไฟล์ 1 ยังไม่มีการจ่าย ⇒ คงสถานะส่งแล้ว", g1?.status === "SENT", "SENT", g1?.status);
  const list = await PF.listPayfiles(ctx);
  chk("D4.5", "รายการไฟล์ 3 ชุด เรียงใหม่สุดก่อน · สถานะ PAID/VOIDED/SENT", list.map((x: Any) => `${x.batchNo}:${x.status}`).join() === "PF202611-0003:PAID,PF202611-0002:VOIDED,PF202611-0001:SENT", "3", list.map((x: Any) => `${x.batchNo}:${x.status}`));

  console.log("\nD5 ใบรวมจ่าย · แม่แบบของร้าน (ค่าตั้งมีผล):");
  const b7 = await F.makeExpense(co, vA.id, [{ description: "ก", amount: 1_000 * B, lineKind: "GOODS" }], { vatMode: "NONE" });
  const b8 = await F.makeExpense(co, vA.id, [{ description: "ข", amount: 2_500 * B, lineKind: "GOODS" }], { vatMode: "NONE" });
  const cp = await GR.createGroupDoc(co.tid, co.S, { docType: "COMBINED_PAYMENT", contactId: vA.id, issueDate: "2026-11-26", dueDate: null, note: null, childIds: [b7, b8], createdById: co.owner.id });
  const pg = cp.ok ? await PF.previewPayfile(ctx, { groupId: cp.id, payDate: "2026-11-28" }) : { ok: false };
  chk("D5.1", "จากใบรวมจ่าย: ใบลูก 2 ใบ · รวม 3,500 · อ้างเลขใบรวมจ่าย", cp.ok && pg.ok && pg.preview.count === 2 && pg.preview.totalSatang === 3_500 * B && pg.preview.groupDocNo === cp.docNo, 3_500 * B, pg.ok ? { n: pg.preview.count, t: pg.preview.totalSatang } : [cp, pg]);
  const notGroup = await PF.previewPayfile(ctx, { groupId: b1 });
  chk("D5.2", "groupId ที่ไม่ใช่ใบรวมจ่าย ⇒ ปฏิเสธ", notGroup.ok === false && /ไม่พบใบรวมจ่าย/.test(notGroup.reason), "ปฏิเสธ", notGroup);
  const actor = { role: "OWNER", unitAccess: ["*"], permissions: {}, userId: co.owner.id };
  const saveBad = await PF.savePayfileTemplates(actor, ctx, [{ ...fx, columns: [{ field: "amount", header: "", width: null, align: "LEFT", pad: " ", format: null, value: null }] }]);
  const saveOk = await PF.savePayfileTemplates(actor, ctx, [fx], "111-2-33333-4");
  const st = await PF.loadPayfileSettings(ctx);
  chk("D5.3", "แม่แบบ: ความกว้างคงที่ไม่มีความกว้าง = ปฏิเสธ · บันทึกได้ · มีแม่แบบตั้งต้น + ของร้าน · บัญชีต้นทาง", saveBad.ok === false && saveOk.ok === true && st.templates.map((t: Any) => t.id).join() === "generic-csv,fx1" && st.debitAccount === "111-2-33333-4", "generic-csv,fx1", [saveBad, st.templates.map((t: Any) => t.id), st.debitAccount]);
  const pfx = cp.ok ? await PF.previewPayfile(ctx, { groupId: cp.id, templateId: "fx1", payDate: "2026-11-28" }) : { ok: false };
  const L = pfx.ok ? pfx.preview.content.split("\n") : [];
  chk("D5.4", "ใช้แม่แบบของร้าน: แถวหัวมีบัญชีต้นทาง (ตัวแปร) · แถวรายการความกว้างคงที่ · แถวท้ายรวม 350000 สตางค์", L[0] === "H111-2-33333-4  28/11/2026" && L[1] === "D0123456789000000100000บจก. ผู้ขายเอ" && L[3] === "T00002000000350000", ["H111-2-33333-4  28/11/2026", "T00002000000350000"], L);
  chk("D5.5", "ชื่อผู้รับยาวเกินความกว้าง (13 > 12) ⇒ ข้อผิดพลาด · สร้างไฟล์ไม่ได้", pfx.ok && pfx.preview.errors.some((e: Any) => e.field === "payeeName") && (await PF.preparePayfile(ctx, { groupId: cp.id, templateId: "fx1" }, co.owner.id)).ok === false, "error", pfx.ok && pfx.preview.errors);
  chk("D5.6", "จอ/ทะเบียน: route ในทะเบียนสิทธิ์ · ปุ่มบนหน้าใบรวมจ่าย · เมนู · ค่าตั้ง 2 ตัวในทะเบียน", /"payment-files\/page\.tsx": "account\.payment\.record"/.test(src("src/lib/modules/account/guard.ts")) && /payment-files\?group=/.test(src("src/app/app/sys/[id]/account/combined-payment/[docId]/page.tsx")) && /payment-files`/.test(src("src/lib/modules/account/nav.ts")) && /"account\.payfile\.templates"/.test(src("src/lib/core/settings/defs/account.ts")) && /"account\.payfile\.debitAccount"/.test(src("src/lib/core/settings/defs/account.ts")), "ครบ", null);
} catch (e) {
  chk("CRASH", "จบ", false, "จบ", e instanceof Error ? `${e.message.slice(0, 400)}\n${e.stack?.split("\n").slice(1, 5).join("\n")}` : String(e));
} finally {
  const { prisma } = (await import("@/lib/core/db" as string)) as Any;
  // ลบข้อมูลของร้านทิ้งทุกตาราง (ตัวลบของฟิกซ์เจอร์ลบ tenant ตรง ๆ — ตารางที่ไม่ cascade ค้างไว้ได้)
  for (const sh of shops) {
    const rows: { table_name: string }[] = await prisma.$queryRaw`SELECT c.table_name FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = 'public' AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`;
    let pending = rows.map((r) => r.table_name).filter((t) => t !== "TenantDeletionLog");
    for (let pass = 0; pass < 12 && pending.length; pass++) {
      const still: string[] = [];
      for (const t of pending) { try { await prisma.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = $1`, sh.tid); } catch { still.push(t); } }
      if (still.length === pending.length) break;
      pending = still;
    }
  }
  for (const s of shops) await s.cleanup().catch(() => undefined);
  await prisma.$disconnect();
}
process.exit(finish() ? 0 : 1);
