// QC WO 1.5 — "หน้าเอกสาร V2" (DocDetailPage ใช้ร่วมฝั่งรายรับ+รายจ่าย · DESIGN-SPEC-V2 §5.3)
// รัน (บังคับ DB QC branch):  QC_ENV_FILE=.env.qc pnpm tsx scripts/qc-acc-v2-detail.mts
//
// ทำไมไม่ render React ตรง ๆ: หน้านี้เป็น server component (ต้อง request context ของ Next)
// ⇒ ที่นี่ตรวจ 2 ชั้น: (P0) สายไฟ/ป้ายของ DocDetailPage.tsx แบบ static (grep source) + (P1–P6) ชั้นข้อมูลจริง
// ของ doc-detail.ts (getDocDetailData/timelineStepsFor) บน DB QC ด้วย tenant ทิ้ง — ภาพจริง/ตัวเลขจริงบนจอ
// อยู่ที่ `visual-acc-v2.mts 1.5` (ต้อง build+serve+chromium ซึ่งสคริปต์นี้ไม่ต้องมี)
//
// ครอบคลุม (ดู ledger/wo-notes/1.5.md):
//   P0  สายไฟ/ป้ายของ DocDetailPage.tsx (static): testid ครบ · action ต่อสถานะครบตาม §3 · destructive ผ่าน ConfirmDialog
//   P1  config ครอบทุก docType ที่มี route จริง (17 — ดู wo-notes เรื่องตัวเลข 18 ที่ WO เขียนไว้)
//   P2  related-doc resolver: สาย QT→IV→RE→TX จริงบนทิ้ง tenant — ทุกจุดต้องชี้ถูกฉบับ
//   P3  ไทม์ไลน์: derive จาก LIST_TABS จริง (จากสาย P2) + หน่วยทดสอบ pure function หลายสถานะ
//   P4  payments/JV/attachments/audit loader ต้อง scope ตามระบบ/ร้าน — ข้าม system/tenant = ไม่เจอ
//   P5  ยกเลิกการชำระ (reuse payment.ts ของ 1.4) → ค้างชำระ (getDocDetailData().remain) กลับมาเต็ม
//   P6  ไม่มีป้ายภาษาอังกฤษปนในข้อความที่ผู้ใช้เห็น (static — ยกเว้นตัวย่อสากล เช่น PDF)

// CI ไม่มีทั้ง `.env` และ `.env.qc` — env มาจาก DATABASE_URL/DIRECT_URL ที่ workflow export ไว้
// (process.loadEnvFile โยน ENOENT ถ้าไม่มีไฟล์ · และค่าที่ export มาก่อน "ชนะ" ไฟล์เสมอ — WO 0.7)
try { process.loadEnvFile?.(process.env.QC_ENV_FILE ?? ".env"); } catch { /* CI: ไม่มีไฟล์ env */ }

import { readFileSync } from "node:fs";
import { join } from "node:path";

let passed = 0;
const findings: string[] = [];
function ok(name: string) {
  passed++;
  console.log("  ✅ " + name);
}
function bad(name: string, detail: string) {
  findings.push(name + " — " + detail);
  console.log("  ❌ " + name + " — " + detail);
}
function assert(name: string, cond: boolean, detail = "") {
  if (cond) ok(name);
  else bad(name, detail);
}
function eq(name: string, actual: unknown, expected: unknown) {
  assert(name, actual === expected, `ได้ ${JSON.stringify(actual)} · ควรได้ ${JSON.stringify(expected)}`);
}
const bt = (satang: number) => "฿" + (satang / 100).toLocaleString("th-TH", { minimumFractionDigits: 2 });
function eqAmt(name: string, actual: number, expected: number) {
  assert(name, actual === expected, `ได้ ${bt(actual)} · ควรได้ ${bt(expected)}`);
}

const ROOT = process.cwd();
const envFile = process.env.QC_ENV_FILE ?? ".env";
const dbHost = (process.env.DATABASE_URL ?? "").replace(/^.*@/, "").split("/")[0] || "(ไม่พบ DATABASE_URL)";
console.log("\n===== QC WO 1.5 · หน้าเอกสาร V2 (DocDetailPage) =====");
console.log(`[env] ไฟล์ ${envFile} · DB ${dbHost}\n`);

// ═══════════════════════════ P0 — สายไฟ/ป้าย DocDetailPage.tsx (static) ═══════════════════════════
console.log("P0 สายไฟ+ป้าย DocDetailPage.tsx (ตรงตาม §5.3/§3):");
{
  const src = readFileSync(join(ROOT, "src/components/account-v2/DocDetailPage.tsx"), "utf8");
  // hooks (data-testid) ที่ WO สั่งไว้ทุกตัว
  for (const tid of [
    'data-testid="doc-h1"',
    'data-testid="doc-status"',
    'testId="doc-grand"', // HeaderStat prop → render เป็น data-testid={testId} จริงบนจอ
    'testId="doc-outstanding"',
    'testId="doc-due"',
    'data-testid="btn-primary-action"',
    'testId="timeline"',
    "`related-${slot.kind}`",
    "`tab-${t.key}`",
    "`pay-row-${i + 1}`",
    "`${testPrefix}-${n}`",
  ]) {
    assert(`P0.1 มี hook ${tid}`, src.includes(tid));
  }
  // action ต่อสถานะตาม §3 (ป้ายจริงที่ผู้ใช้เห็น)
  for (const label of [
    "ออกเอกสาร",
    "ส่งอนุมัติ",
    "บันทึก/ตั้งเจ้าหนี้",
    "ลูกค้ายอมรับ",
    "ปฏิเสธ",
    "อนุมัติ",
    "ไม่อนุมัติ",
    "รับใบกำกับแล้ว",
    "รับใบเสร็จแล้ว",
    "คืนมัดจำ",
    "ออกใบกำกับ",
    "แก้ไข",
    "ยกเลิกร่าง",
    "ยกเลิกเอกสาร",
  ]) {
    assert(`P0.2 มีป้ายปุ่ม "${label}"`, src.includes(label));
  }
  assert("P0.3 รับชำระ/บันทึกจ่าย ผ่าน PaymentPanel (ตัวเดียวกับ WO 1.4)", src.includes("PaymentPanel"));
  // Fable QC WO 1.5 รอบ 1: "ยกเลิกร่าง/ยกเลิกเอกสาร" ห้ามอยู่ข้างปุ่มดำหลัก → ย้ายเข้าเมนู "⋯" (DocMoreMenu)
  // ทุก action ทำลายล้างที่เหลืออยู่หน้าเดิม (คืนมัดจำ/ไม่อนุมัติ PO) ยังต้องผ่าน ConfirmDialog
  const confirmDialogCount = (src.match(/<ConfirmDialog/g) ?? []).length;
  assert(`P0.4 ใช้ ConfirmDialog ≥2 จุดที่เหลือในหน้าหลัก (คืนมัดจำ/ไม่อนุมัติ PO) — เจอ ${confirmDialogCount}`, confirmDialogCount >= 2);
  assert("P0.5 void ไม่มีการเรียก .delete( ตรง ๆ (void = reversal ไม่ลบ)", !src.includes(".delete("));
  assert("P0.6 ไม่ import prisma ตรง ๆ (fitness F5 — ผ่าน service/gl แทน)", !/from\s+["']@\/lib\/core\/db["']/.test(src));
  assert("P0.11 หัวเอกสารใช้ DocMoreMenu (ปุ่มกลม ⋯) ไม่ใช่ RowActions (ทำรายการ ▾) — ตาม g4/f14", src.includes("<DocMoreMenu") && !src.includes("<RowActions"));
  assert("P0.12 ปุ่มยกเลิก (ร่าง/เอกสาร) ย้ายเข้าเมนู ⋯ ผ่าน dangerMenuItemFor → prop `danger` ของ DocMoreMenu", src.includes("dangerMenuItemFor") && /danger=\{dangerMenuItemFor/.test(src));

  const menuSrc = readFileSync(join(ROOT, "src/components/account-v2/DocMoreMenu.tsx"), "utf8");
  assert("P0.13 DocMoreMenu ปุ่มทริกเกอร์เป็นวงกลม ⋯ เสมอ (ไม่มี 'ทำรายการ ▾' แบบ RowActions)", menuSrc.includes("⋯") && !menuSrc.includes("ทำรายการ ▾"));
  assert("P0.14 DocMoreMenu มี ConfirmDialog สำหรับรายการทำลายล้าง (ยกเลิก)", menuSrc.includes("<ConfirmDialog"));
  assert("P0.15 DocMoreMenu ไม่ import prisma ตรง ๆ (fitness F5)", !/from\s+["']@\/lib\/core\/db["']/.test(menuSrc));

  // Fable QC WO 1.5 รอบ 1: ตารางการชำระเงิน คอลัมน์ WHT/ผู้บันทึก ต้องแยกคอลัมน์ชัดเจน + ผู้บันทึกเป็นชื่อจริง
  assert("P0.16 ตารางการชำระเงินมีความกว้างคอลัมน์ระบุชัด (colgroup)", src.includes("<colgroup>"));
  assert('P0.17 คอลัมน์ "ผู้บันทึก" ใช้ createdByName จริง (ไม่ใช่ตัวคงที่ "S")', src.includes("p.createdByName") && !/<td className="py-2">S<\/td>/.test(src));
  // แท็บ "รายละเอียด" ต้องมี 7 คอลัมน์ตาม §5.2 C (มิเรอร์ตัวแก้ไข)
  for (const col of ["สินค้า/บริการ", "หน่วย", "ส่วนลด", "ก่อนภาษี"]) {
    assert(`P0.18 แท็บรายละเอียดมีคอลัมน์ "${col}"`, src.includes(col));
  }

  // ── ACCOUNT-FIX A1: "แปลงเป็น…" ต้องเรียก convertDocumentAction (เดิมเป็นลิงก์ docs/<ชนิดปลายทาง>/<id ต้นทาง> → 404) ──
  assert("A1.1 ไม่มีลิงก์ editorDetailPath(base, <ปลายทาง>, data.id) เหลือ (รูปแบบที่ทำให้ 404)",
    !/editorDetailPath\(base, (t|targets\[0\]), data\.id\)/.test(src));
  assert("A1.2 ปุ่มหลักใบเสนอราคา (ACCEPTED) เป็นฟอร์ม convertDocumentAction + toDocType=targets[0]",
    /<form action=\{convertDocumentAction\} data-testid="btn-convert-qt">/.test(src) && src.includes('name="toDocType" value={targets[0]}'));
  assert("A1.3 เมนู ⋯ 'แปลงเป็น…' ส่งฟอร์ม convertDocumentAction พร้อม toDocType ต่อปลายทาง",
    /action: convertDocumentAction,\s*fields: \{ systemId, docType: dt, id: data\.id, toDocType: t \}/.test(src));
  for (const [name, path] of [["DocMoreMenu", "src/components/account-v2/DocMoreMenu.tsx"], ["RowActions", "src/components/account-v2/RowActions.tsx"]] as const) {
    const m = readFileSync(join(ROOT, path), "utf8");
    assert(`A1.4 ${name}: ปุ่มส่งฟอร์มในเมนูไม่ปิดเมนูก่อนฟอร์มถูกส่ง (closeAfterSubmit)`,
      m.includes("onClick={closeAfterSubmit}") && m.includes("setTimeout(() => setOpen(false), 0)"));
  }
  // ── ACCOUNT-FIX A3: คืนมัดจำกลับหน้าใบเดิมทั้งฝั่งรับ/ฝั่งจ่าย (ใช้ตัวสร้าง path กลาง) ──
  {
    const paySrc = readFileSync(join(ROOT, "src/lib/modules/account/payment-actions.ts"), "utf8");
    const i = paySrc.indexOf("export async function refundDepositFormAction(");
    const body = paySrc.slice(i, paySrc.indexOf("\nexport ", i + 10));
    assert("A3.1 refundDepositFormAction ใช้ editorDetailPath (ไม่ต่อสตริง docs/<docType>)",
      body.includes("editorDetailPath(") && !body.includes("/account/docs/"));
    const cfgA3 = await import("@/lib/modules/account/doc-editor-config");
    eq("A3.2 path คืนมัดจำฝั่งจ่าย = deposit-payment/<id>", cfgA3.editorDetailPath("/b", "DEPOSIT_PAYMENT", "d1"), "/b/deposit-payment/d1");
    eq("A3.3 path คืนมัดจำฝั่งรับ = docs/DEPOSIT_RECEIPT/<id>", cfgA3.editorDetailPath("/b", "DEPOSIT_RECEIPT", "d1"), "/b/docs/DEPOSIT_RECEIPT/d1");
  }

  const detailSrc = readFileSync(join(ROOT, "src/lib/modules/account/doc-detail.ts"), "utf8");
  assert("P0.7 doc-detail.ts export getDocDetailData", detailSrc.includes("export async function getDocDetailData"));
  assert("P0.8 doc-detail.ts export timelineStepsFor", detailSrc.includes("export function timelineStepsFor"));
  assert("P0.9 doc-detail.ts export relatedSlotsFor", detailSrc.includes("export async function relatedSlotsFor"));
  assert("P0.10 doc-detail.ts ไม่ import prisma ตรง ๆ (fitness F5 — ย้าย query เข้า service.ts/gl.ts)", !/from\s+["']@\/lib\/core\/db["']/.test(detailSrc));
}

// ═══════════════════════════ P1–P6 — ของจริงบน DB ═══════════════════════════
const { prisma } = await import("@/lib/core/db");
const sysMod = await import("@/lib/modules/system/service");
const acc = await import("@/lib/modules/account/service");
const gl = await import("@/lib/modules/account/gl");
const fin = await import("@/lib/modules/account/finance");
const pay = await import("@/lib/modules/account/payment");
const attachmentMod = await import("@/lib/modules/account/attachment");
const accessMod = await import("@/lib/modules/account/access");
const cfg = await import("@/lib/modules/account/doc-editor-config");
const dd = await import("@/lib/modules/account/doc-detail");

const tag = "QCACC15-" + Date.now();
let tenantId = "";
let tenantId2 = ""; // สำหรับ P4.6 ทดสอบข้าม tenant
const userIds: string[] = [];

try {
  const t = await prisma.tenant.create({ data: { name: tag, slug: tag.toLowerCase() } });
  tenantId = t.id;
  const t2 = await prisma.tenant.create({ data: { name: tag + "-B", slug: tag.toLowerCase() + "-b" } });
  tenantId2 = t2.id;
  const owner = await prisma.user.create({ data: { email: tag.toLowerCase() + "-owner@qc.local", name: "QC เจ้าของ" } });
  userIds.push(owner.id);
  await prisma.membership.create({ data: { userId: owner.id, tenantId, role: "OWNER", unitAccess: ["*"] } });

  const s1 = await sysMod.createSystem(tenantId, "ACCOUNT", "บัญชี " + tag);
  const s2 = await sysMod.createSystem(tenantId, "ACCOUNT", "บัญชีสาขา 2 " + tag);
  const systemId = s1.id;
  const otherSystemId = s2.id;
  console.log(`\n[seed] tenant ${tenantId} · system ${systemId} · ระบบที่สอง ${otherSystemId} · tenant อื่น ${tenantId2}\n`);

  await acc.saveSettings(tenantId, systemId, { orgName: "ร้านดำน้ำ QC 1.5", taxId: "0105561000000", vatRegistered: true, vatRateBp: 700, taxPointBasis: "ON_ISSUE" });
  await gl.ensureAccounting({ tenantId, systemId });

  const customer = await acc.createContact({ tenantId, systemId, kind: "CUSTOMER", legalType: "COMPANY", name: "บริษัท ทดสอบ QC 1.5", taxId: "0105561999999", branchCode: "00000" });
  const cash = await fin.createFinanceAccount({ tenantId, systemId, type: "CASH", name: "เงินสด" });
  if (!cash.ok) throw new Error("สร้างช่องทางการเงินไม่สำเร็จ");

  // ═════════ P1 — config ครอบทุก docType ที่มี route จริง ═════════
  console.log("P1 config ครอบทุก docType:");
  eq("P1.1 EDITOR_DOC_TYPES ครอบ 18 ชนิด (รายรับ 8 + รายจ่าย 10 — WO 1.7 เพิ่ม COMBINED_PAYMENT · ยังไม่มี route ของ WHT_CERT/GOODS_ISSUE*)", cfg.EDITOR_DOC_TYPES.length, 18);
  assert("P1.2 ทุกชนิดมี route จริง (ไม่ว่าง)", cfg.EDITOR_DOC_TYPES.every((d) => d.route.length > 0));
  assert("P1.3 ทุกชนิดมีป้ายภาษาไทย", cfg.EDITOR_DOC_TYPES.every((d) => /[ก-๙]/.test(d.label)));
  assert("P1.4 sideOf แยกฝั่งถูก (INVOICE=รายรับ · EXPENSE=รายจ่าย)", cfg.sideOf("INVOICE") === "revenue" && cfg.sideOf("EXPENSE") === "expense");

  // ═════════ P2 — related-doc resolver: สาย QT→IV→RE→TX จริง ═════════
  console.log("\nP2 related-doc resolver (สาย QT→IV→RE→TX):");
  const LINE = [{ description: "ทริปทดสอบ QC 1.5", qty: 1, unitName: "ทริป", unitPrice: 10_000_00, vatRateBp: 700 }];
  const qt = await acc.createDocument({ tenantId, systemId, docType: "QUOTATION", contactId: customer.id, issueDate: new Date(), vatMode: "EXCLUDE", vatTiming: "ON_ISSUE", lines: LINE, createdById: owner.id });
  const qtIssued = await acc.issueDocument(tenantId, systemId, qt.id);
  if (!qtIssued.ok) throw new Error("P2: ออกใบเสนอราคาไม่สำเร็จ — " + qtIssued.reason);
  const toIv = await acc.convertDocument(tenantId, systemId, qt.id, "INVOICE", owner.id);
  if (!toIv.ok) throw new Error("P2: แปลง QT→IV ไม่สำเร็จ — " + toIv.reason);
  // ORACLE-EDIT (ACC T1.2): ใบแจ้งหนี้สินค้าออกใบกำกับพร้อมกันเป็นค่าเริ่มต้น — ข้อสอบนี้ทดสอบสาย QT→IV→RE→TX
  //   จึงปิดสวิตช์ต่อใบ (autoTaxInvoice=false) ให้ใบกำกับมาจากใบเสร็จตามสายเดิม (P2.6 "IV ไม่มีใบกำกับตรง" ยังเป็นจริง)
  await prisma.accountDocument.update({ where: { id: toIv.newId }, data: { autoTaxInvoice: false } });
  const ivIssued = await acc.issueDocument(tenantId, systemId, toIv.newId);
  if (!ivIssued.ok) throw new Error("P2: ออกใบแจ้งหนี้ไม่สำเร็จ — " + ivIssued.reason);
  const toRe = await acc.convertDocument(tenantId, systemId, toIv.newId, "RECEIPT", owner.id);
  if (!toRe.ok) throw new Error("P2: แปลง IV→RE ไม่สำเร็จ — " + toRe.reason);
  // ORACLE-EDIT (audit 1214 G3): ใบเสร็จ = หลักฐานรับเงิน — เดิมข้อสอบออกใบเสร็จของใบแจ้งหนี้ที่ยังไม่ได้รับเงิน (ผิด) · ตอนนี้รับเงินที่ใบแจ้งหนี้ก่อน
  const ivForRe = await prisma.accountDocument.findFirstOrThrow({ where: { id: toIv.newId }, select: { grandTotal: true } });
  const paidForRe = await acc.recordPayment(tenantId, systemId, toIv.newId, { paidAt: new Date(), channel: "CASH", financeAccountId: (cash as { id: string }).id, amount: ivForRe.grandTotal, createdById: owner.id, skipAutoReceipt: true });
  if (!paidForRe.ok) throw new Error("P2: รับชำระใบแจ้งหนี้ไม่สำเร็จ — " + paidForRe.reason);
  const reIssued = await acc.issueDocument(tenantId, systemId, toRe.newId);
  if (!reIssued.ok) throw new Error("P2: ออกใบเสร็จไม่สำเร็จ — " + reIssued.reason);
  const toTx = await acc.convertDocument(tenantId, systemId, toRe.newId, "TAX_INVOICE", owner.id);
  if (!toTx.ok) throw new Error("P2: แปลง RE→TX ไม่สำเร็จ — " + toTx.reason);
  const txIssued = await acc.issueDocument(tenantId, systemId, toTx.newId);
  if (!txIssued.ok) throw new Error("P2: ออกใบกำกับไม่สำเร็จ — " + txIssued.reason);

  const qtId = qt.id, ivId = toIv.newId, reId = toRe.newId, txId = toTx.newId;

  const dataQt = await dd.getDocDetailData(tenantId, systemId, qtId);
  const dataIv = await dd.getDocDetailData(tenantId, systemId, ivId);
  const dataRe = await dd.getDocDetailData(tenantId, systemId, reId);
  const dataTx = await dd.getDocDetailData(tenantId, systemId, txId);
  assert("P2.1 โหลด QT/IV/RE/TX สำเร็จครบ", !!dataQt && !!dataIv && !!dataRe && !!dataTx);
  if (dataQt && dataIv && dataRe && dataTx) {
    const findSlot = (rel: typeof dataQt.related, kind: string) => rel.find((s) => s.kind === kind);
    eq("P2.2 QT: ไม่มีอ้างอิงต้นทาง (เป็นจุดเริ่มสาย)", findSlot(dataQt.related, "REFERENCE"), undefined);
    eq("P2.3 QT: ปลายทางแปลงเป็น IV ชี้ถูกฉบับ", findSlot(dataQt.related, "IV")?.doc?.id, ivId);
    eq("P2.4 IV: อ้างอิงต้นทางชี้ QT ถูกฉบับ", findSlot(dataIv.related, "REFERENCE")?.doc?.id, qtId);
    eq("P2.5 IV: ปลายทางแปลงเป็น RE ชี้ถูกฉบับ", findSlot(dataIv.related, "RE")?.doc?.id, reId);
    eq("P2.6 IV: ช่องใบกำกับยังว่าง (—) เพราะ IV ไม่ได้แปลงตรงเป็น TX", findSlot(dataIv.related, "TX")?.doc, null);
    eq("P2.7 RE: อ้างอิงต้นทางชี้ IV ถูกฉบับ", findSlot(dataRe.related, "REFERENCE")?.doc?.id, ivId);
    eq("P2.8 RE: ปลายทางแปลงเป็น TX ชี้ถูกฉบับ", findSlot(dataRe.related, "TX")?.doc?.id, txId);
    eq("P2.9 TX: อ้างอิงต้นทางชี้ RE ถูกฉบับ (relation TAX_FOR)", findSlot(dataTx.related, "REFERENCE")?.doc?.id, reId);
    eq("P2.10 ทุกฉบับในสายมี label ภาษาไทย", [dataQt, dataIv, dataRe, dataTx].every((d) => /[ก-๙]/.test(d!.label)), true);
  }

  // ═════════ P3 — ไทม์ไลน์ ═════════
  console.log("\nP3 ไทม์ไลน์เอกสาร:");
  if (dataQt) {
    eq("P3.1 QT (รอตอบรับ): 5 ก้าว (ร่าง·รออนุมัติ·รอตอบรับ·ยอมรับแล้ว·ปฏิเสธแล้ว)", dataQt.timeline.length, 5);
    const cur = dataQt.timeline.find((s) => s.state === "current");
    eq("P3.2 QT: ก้าวปัจจุบัน = รอตอบรับ", cur?.code, "awaiting");
    eq("P3.3 QT: ก้าว 'ร่าง' เสร็จแล้ว มีวันที่ (ไม่ใช่ null)", dataQt.timeline[0].state === "done" && dataQt.timeline[0].date !== null, true);
  }
  // pure-function: สร้าง TimelineDoc สังเคราะห์ตรง ๆ ไม่ต้องผ่าน DB — ครอบเคสที่ DB ไม่ได้ทำ (VOIDED · ชำระหลายครั้ง)
  const now = new Date("2026-09-18T00:00:00.000Z");
  const issue = new Date("2026-09-22T00:00:00.000Z");
  const pay1 = new Date("2026-09-28T00:00:00.000Z");
  const pay2 = new Date("2026-10-02T00:00:00.000Z");
  const tlPartial = dd.timelineStepsFor({
    docType: "INVOICE", status: "PARTIAL", createdAt: now, issueDate: issue,
    payments: [{ paidAt: pay1, voidedAt: null }, { paidAt: pay2, voidedAt: null }],
  });
  eq("P3.4 IV บางส่วน 2 ครั้ง: 4 ก้าว", tlPartial.length, 4);
  eq("P3.5 IV บางส่วน: ก้าว 3 (ชำระบางส่วน) เป็นปัจจุบัน", tlPartial[2].code === "partial" && tlPartial[2].state === "current", true);
  eq("P3.6 IV บางส่วน: โน้ตนับจำนวนครั้งที่รับชำระถูกต้อง (2 ครั้ง)", tlPartial[2].note, "รับชำระ 2");
  eq("P3.7 IV บางส่วน: ก้าว 'ชำระแล้ว' ยังไม่ถึง (date=null)", tlPartial[3].state === "next" && tlPartial[3].date === null, true);
  const tlVoided = dd.timelineStepsFor({ docType: "INVOICE", status: "VOIDED", createdAt: now, issueDate: issue, payments: [] });
  // ORACLE-EDIT (audit 1214 G6): เดิมก้าวสุดท้าย ("ชำระแล้ว") กลายเป็นปัจจุบัน = ติ๊กชำระบนใบที่ยกเลิก · ตอนนี้ก้าวท้าย = "ยกเลิกแล้ว" · ก้าวชำระไม่ถูกติ๊ก
  eq("P3.8 IV ที่ถูกยกเลิก: ก้าวท้าย = ยกเลิกแล้ว (ปัจจุบัน) · ไม่มีก้าว 'ชำระแล้ว' ที่ถูกติ๊ก", JSON.stringify([tlVoided.at(-1)?.code, tlVoided.at(-1)?.state, tlVoided.some((t) => t.code === "paid" && t.state !== "next")]), JSON.stringify(["voided", "current", false]));
  // U6 (audit 1214): ใบยกเลิก ไม่ขึ้นก้าวที่ไม่จริง (ใบเสนอราคา = "ปฏิเสธแล้ว" · ใบแจ้งหนี้ = ติ๊ก "ชำระแล้ว")
  const tlQtVoided = dd.timelineStepsFor({ docType: "QUOTATION", status: "VOIDED", createdAt: now, issueDate: issue, payments: [] });
  eq("P3.8b QT ที่ถูกยกเลิก: ก้าวปัจจุบันคือ 'ยกเลิกแล้ว' ไม่ใช่ 'ปฏิเสธแล้ว'", tlQtVoided.at(-1)?.label === "ยกเลิกแล้ว" && !tlQtVoided.some((t) => t.label === "ปฏิเสธแล้ว"), true);
  eq("P3.8c IV ที่ถูกยกเลิก: ไม่มีก้าว 'ชำระแล้ว' ที่ติ๊กเสร็จ", tlVoided.some((t) => t.code === "paid" && t.state !== "next"), false);
  const tlPayVoided = dd.timelineStepsFor({
    docType: "INVOICE", status: "PARTIAL", createdAt: now, issueDate: issue,
    payments: [{ paidAt: pay1, voidedAt: pay1 }], // ครั้งเดียว ถูกยกเลิกแล้ว → ไม่นับเป็น "รับชำระ"
  });
  eq("P3.9 การชำระที่ถูกยกเลิกแล้วไม่ถูกนับในโน้ตไทม์ไลน์", tlPayVoided[2].note, undefined);

  // ═════════ P4 — payments/JV/attachments/audit ต้อง scope ตามระบบ/ร้าน ═════════
  console.log("\nP4 ขอบเขต (cross-system/cross-tenant):");
  eq("P4.1 getDocDetailData ข้ามระบบ (systemId อื่นในร้านเดียวกัน) = ไม่พบ", await dd.getDocDetailData(tenantId, otherSystemId, ivId), null);
  eq("P4.2 getDocDetailData ข้ามร้าน (tenantId อื่น) = ไม่พบ", await dd.getDocDetailData(tenantId2, systemId, ivId), null);
  const attRow = await prisma.accountAttachment.create({
    data: { tenantId, systemId, documentId: ivId, fileName: "test.pdf", fileUrl: "https://example.com/test.pdf", mimeType: "application/pdf", sizeBytes: 100 },
  });
  eq("P4.3 listAttachments ข้ามระบบ = ไม่เจอไฟล์ของเอกสารนี้", (await attachmentMod.listAttachments(tenantId, otherSystemId, { documentId: ivId })).length, 0);
  eq("P4.4 listAttachments ระบบถูกต้อง = เจอไฟล์", (await attachmentMod.listAttachments(tenantId, systemId, { documentId: ivId })).length, 1);
  await accessMod.writeAudit({ tenantId, actorId: owner.id, action: "account.doc.issue", targetType: "AccountDocument", targetId: ivId });
  eq("P4.5 listDocAuditLogs ร้านถูกต้อง = เจอประวัติ", (await accessMod.listDocAuditLogs(tenantId, ivId)).length >= 1, true);
  eq("P4.6 listDocAuditLogs ข้ามร้าน (tenantId อื่น + targetId เดิม) = ไม่เจอ (กัน IDOR ข้าม tenant)", (await accessMod.listDocAuditLogs(tenantId2, ivId)).length, 0);
  eq("P4.7 listJournalEntriesForDocument ข้ามระบบ = ไม่เจอ JV ของเอกสารนี้", (await gl.listJournalEntriesForDocument(otherSystemId, ivId, [])).length, 0);
  const jvSameSystem = await gl.listJournalEntriesForDocument(systemId, ivId, []);
  assert("P4.8 listJournalEntriesForDocument ระบบถูกต้อง = เจอ JV ของการออกใบแจ้งหนี้", jvSameSystem.length >= 1);
  await prisma.accountAttachment.delete({ where: { id: attRow.id } });

  // ═════════ P5 — ยกเลิกการชำระ (reuse payment.ts ของ 1.4) → ค้างชำระกลับมาเต็ม ═════════
  console.log("\nP5 ยกเลิกการชำระ → ค้างชำระอัปเดต:");
  const iv2 = await acc.createDocument({ tenantId, systemId, docType: "INVOICE", contactId: customer.id, issueDate: new Date(), vatMode: "EXCLUDE", vatTiming: "ON_ISSUE", lines: LINE, createdById: owner.id });
  const iv2Issued = await acc.issueDocument(tenantId, systemId, iv2.id);
  if (!iv2Issued.ok) throw new Error("P5: ออกใบแจ้งหนี้ไม่สำเร็จ — " + iv2Issued.reason);
  const iv2Row = await prisma.accountDocument.findFirstOrThrow({ where: { id: iv2.id } });
  const before = await dd.getDocDetailData(tenantId, systemId, iv2.id);
  eqAmt("P5.1 ก่อนรับชำระ: ค้างชำระ = ยอดเต็ม", before!.remain, iv2Row.grandTotal);
  const recorded = await acc.recordPayment(tenantId, systemId, iv2.id, { paidAt: new Date(), channel: "CASH", financeAccountId: cash.id, amount: iv2Row.grandTotal, createdById: owner.id });
  if (!recorded.ok) throw new Error("P5: รับชำระไม่สำเร็จ — " + recorded.reason);
  const afterPay = await dd.getDocDetailData(tenantId, systemId, iv2.id);
  eqAmt("P5.2 หลังรับชำระเต็มจำนวน: ค้างชำระ = 0", afterPay!.remain, 0);
  eq("P5.3 หลังรับชำระ: มี 1 แถวในตารางการชำระเงิน (ยังไม่ถูก void)", afterPay!.payments.filter((p) => !p.voidedAt).length, 1);
  // Fable QC WO 1.5 รอบ 1: คอลัมน์ "ผู้บันทึก" ต้องเป็นชื่อจริง (resolve จาก membership+user) ไม่ใช่ตัวคงที่ "S"
  eq("P5.3b ผู้บันทึกในตารางการชำระเงินเป็นชื่อจริง (ไม่ใช่ตัวคงที่)", afterPay!.payments[0].createdByName, "QC เจ้าของ");
  const paymentId = afterPay!.payments[0].id;
  const voided = await pay.voidPaymentAny(tenantId, systemId, iv2.id, paymentId, "QC 1.5 ทดสอบยกเลิก");
  if (!voided.ok) throw new Error("P5: ยกเลิกการชำระไม่สำเร็จ — " + voided.reason);
  const afterVoid = await dd.getDocDetailData(tenantId, systemId, iv2.id);
  eqAmt("P5.4 หลังยกเลิกการชำระ: ค้างชำระกลับมาเต็มจำนวน", afterVoid!.remain, iv2Row.grandTotal);
  eq("P5.5 หลังยกเลิก: แถวการชำระยังอยู่แต่ voidedAt ถูกตั้ง (ไม่ลบทิ้ง — 'ยกเลิกได้ปลอดภัย')", afterVoid!.payments.find((p) => p.id === paymentId)?.voidedAt !== null, true);

  // ═════════ P7 — audit 1214 G2 · G3 · G6 ═════════
  console.log("\nP7 ยอดค้างหลังใบลดหนี้ · ใบเสร็จต้องมีเงินรับ · ใบที่ยกเลิก (audit 1214):");
  {
    const mkIv = async () => {
      const d = await acc.createDocument({ tenantId, systemId, docType: "INVOICE", contactId: customer.id, issueDate: new Date(), vatMode: "EXCLUDE", vatTiming: "ON_ISSUE", lines: LINE, createdById: owner.id });
      await prisma.accountDocument.update({ where: { id: d.id }, data: { autoTaxInvoice: false, autoReceipt: false } });
      const r = await acc.issueDocument(tenantId, systemId, d.id);
      if (!r.ok) throw new Error("P7: ออกใบแจ้งหนี้ไม่สำเร็จ — " + r.reason);
      return prisma.accountDocument.findFirstOrThrow({ where: { id: d.id }, select: { id: true, grandTotal: true } });
    };
    // G2 — ใบลดหนี้ที่ออกแล้วลดยอดค้างในหน้ารายละเอียดและรายการ
    const g2 = await mkIv();
    const cnD = await acc.createDocument({ tenantId, systemId, docType: "CREDIT_NOTE", contactId: customer.id, sourceDocId: g2.id, issueDate: new Date(), vatMode: "EXCLUDE", lines: [{ description: "ลดราคา", qty: 1, unitPrice: 2_000_00, vatRateBp: 700 }], adjustReason: "ลดราคาให้ลูกค้า", createdById: owner.id } as never);
    const cnI = await acc.issueDocument(tenantId, systemId, cnD.id);
    assert("P7.0 ออกใบลดหนี้อ้างใบแจ้งหนี้ได้ (positive control)", cnI.ok, cnI.ok ? "" : cnI.reason);
    const cnRow = await prisma.accountDocument.findFirstOrThrow({ where: { id: cnD.id }, select: { grandTotal: true } });
    const g2d = await dd.getDocDetailData(tenantId, systemId, g2.id);
    eqAmt("P7.1 G2: ค้างชำระในหน้ารายละเอียด = ยอดใบแจ้งหนี้ − ใบลดหนี้", g2d!.remain, g2.grandTotal - cnRow.grandTotal);
    const listed = await acc.listDocumentsPaged(tenantId, systemId, { docType: "INVOICE", status: "ALL", page: 1, pageSize: 100 } as never);
    const lrow = (listed.rows as { id: string; status: string; grandTotal: number; paidTotal: number; creditNoteTotal?: number }[]).find((r) => r.id === g2.id);
    eqAmt("P7.2 G2: ค้างชำระในรายการ (ตัวเดียวกับคอลัมน์) = ยอด − ใบลดหนี้", lrow && typeof (acc as Record<string, unknown>).docOutstandingOf === "function" ? acc.docOutstandingOf(lrow) : -1, g2.grandTotal - cnRow.grandTotal);
    // G3 — แปลงใบแจ้งหนี้ที่ยังไม่รับเงิน → ใบเสร็จ ออกเป็น "ชำระแล้ว" ไม่ได้
    const g3 = await mkIv();
    const re3 = await acc.convertDocument(tenantId, systemId, g3.id, "RECEIPT", owner.id);
    assert("P7.3 G3: แปลงเป็นร่างใบเสร็จได้ (ยังไม่มีผล)", re3.ok, re3.ok ? "" : re3.reason);
    const re3Id = re3.ok ? re3.newId : "";
    const iss3 = await acc.issueDocument(tenantId, systemId, re3Id);
    assert("P7.4 G3: 🔴 ออกใบเสร็จของใบแจ้งหนี้ที่ยังไม่ได้รับเงิน → ปฏิเสธ (บอกให้รับชำระก่อน)", !iss3.ok && /รับชำระ/.test(iss3.reason), JSON.stringify(iss3));
    eq("P7.5 G3: ใบเสร็จยังเป็นร่าง · ใบแจ้งหนี้ยังรอชำระ", JSON.stringify((await prisma.accountDocument.findMany({ where: { id: { in: [re3Id, g3.id] } }, select: { id: true, status: true } })).map((r) => (r.id === re3Id ? "RE:" : "IV:") + r.status).sort()), JSON.stringify(["IV:AWAITING_PAYMENT", "RE:DRAFT"]));
    const ap3 = await pay.approveReceiptWithPayments(tenantId, systemId, re3Id, [], { userId: owner.id, keyBase: null });
    assert("P7.6 G3: ปุ่มอนุมัติใบเสร็จแบบไม่ใส่รายการรับเงิน → ปฏิเสธเช่นกัน", !ap3.ok, JSON.stringify(ap3));
    const ap3b = await pay.approveReceiptWithPayments(tenantId, systemId, re3Id, [{ paidAt: new Date().toISOString().slice(0, 10), financeAccountId: (cash as { id: string }).id, amountSatang: g3.grandTotal, note: "", whtIncomeType: null, whtRateBp: null, whtAmountSatang: 0, feeSatang: 0, cheque: null }] as never, { userId: owner.id, keyBase: `qc-g3-${Date.now()}` });
    assert("P7.7 G3: อนุมัติใบเสร็จพร้อมรายการรับเงินครบยอด → ออกได้ (positive control)", ap3b.ok, JSON.stringify(ap3b));
    eq("P7.8 G3: หลังรับเงินผ่านใบเสร็จ — ใบแจ้งหนี้ชำระแล้ว · ใบเสร็จชำระแล้ว", JSON.stringify((await prisma.accountDocument.findMany({ where: { id: { in: [re3Id, g3.id] } }, select: { id: true, status: true } })).map((r) => (r.id === re3Id ? "RE:" : "IV:") + r.status).sort()), JSON.stringify(["IV:PAID", "RE:PAID"]));
    // G6 — ใบแจ้งหนี้ที่ยกเลิก: ค้าง 0 · ไม่ติ๊กชำระ · ใบเสร็จ/ใบกำกับที่แปลงจากใบนั้นไม่ค้างสถานะมีผล
    const g6 = await mkIv();
    const re6 = await acc.convertDocument(tenantId, systemId, g6.id, "RECEIPT", owner.id);
    const re6Id = re6.ok ? re6.newId : "";
    const ok6 = await pay.approveReceiptWithPayments(tenantId, systemId, re6Id, [{ paidAt: new Date().toISOString().slice(0, 10), financeAccountId: (cash as { id: string }).id, amountSatang: g6.grandTotal, note: "", whtIncomeType: null, whtRateBp: null, whtAmountSatang: 0, feeSatang: 0, cheque: null }] as never, { userId: owner.id, keyBase: `qc-g6-${Date.now()}` });
    if (!ok6.ok) throw new Error("P7: อนุมัติใบเสร็จ G6 ไม่สำเร็จ — " + ok6.reason);
    for (const p of await prisma.accountDocumentPayment.findMany({ where: { documentId: g6.id, voidedAt: null }, select: { id: true } })) {
      const v = await pay.voidPaymentAny(tenantId, systemId, g6.id, p.id, "ทดสอบ G6 ยกเลิกการรับเงิน");
      if (!v.ok) throw new Error("P7: ยกเลิกการชำระ G6 ไม่สำเร็จ — " + v.reason);
    }
    const vd6 = await acc.voidDocument(tenantId, systemId, g6.id, "ทดสอบ G6 ยกเลิกใบแจ้งหนี้");
    assert("P7.9 G6: ยกเลิกใบแจ้งหนี้หลังยกเลิกการรับเงินได้", vd6.ok, vd6.ok ? "" : vd6.reason);
    const g6d = await dd.getDocDetailData(tenantId, systemId, g6.id);
    eqAmt("P7.10 G6: ใบที่ยกเลิก — ค้างชำระ = 0", g6d!.remain, 0);
    eq("P7.11 G6: ไทม์ไลน์ไม่ติ๊ก 'ชำระแล้ว' · ก้าวท้าย = ยกเลิกแล้ว", JSON.stringify([g6d!.timeline.some((t) => t.code === "paid" && t.state !== "next"), g6d!.timeline.at(-1)?.code]), JSON.stringify([false, "voided"]));
    const re6Row = await prisma.accountDocument.findFirstOrThrow({ where: { id: re6Id }, select: { status: true } });
    eq("P7.12 G6: ใบเสร็จที่แปลงจากใบแจ้งหนี้ที่ยกเลิก ถูกยกเลิกตาม (ชิป ✓ หาย)", re6Row.status, "VOIDED");
    const reChip = g6d!.related.find((sl) => sl.kind === "RE");
    eq("P7.13 G6: ชิปใบเสร็จของใบที่ยกเลิกไม่ใช่สถานะมีผล", reChip?.doc?.status ?? null, "VOIDED");
  }

  // ═════════ P8 — audit 1214 R1 · R3 (รอบแก้หลังผู้ตรวจอิสระ) ═════════
  console.log("\nP8 ยกเลิกตามผ่านทางปกติ · ใบเสร็จหลังใบลดหนี้ · ยกเลิกการรับเงิน (audit 1214 R1/R3):");
  {
    const cashId = (cash as { id: string }).id;
    const ymd = new Date().toISOString().slice(0, 10);
    const payRow = (amountSatang: number) => [{ paidAt: ymd, financeAccountId: cashId, amountSatang, note: "", whtIncomeType: null, whtRateBp: null, whtAmountSatang: 0, feeSatang: 0, cheque: null }] as never;
    const mkIv = async () => {
      const d = await acc.createDocument({ tenantId, systemId, docType: "INVOICE", contactId: customer.id, issueDate: new Date(), vatMode: "EXCLUDE", vatTiming: "ON_ISSUE", lines: LINE, createdById: owner.id });
      await prisma.accountDocument.update({ where: { id: d.id }, data: { autoTaxInvoice: false, autoReceipt: false } });
      const r = await acc.issueDocument(tenantId, systemId, d.id);
      if (!r.ok) throw new Error("P8: ออกใบแจ้งหนี้ไม่สำเร็จ — " + r.reason);
      return prisma.accountDocument.findFirstOrThrow({ where: { id: d.id }, select: { id: true, grandTotal: true, docNo: true } });
    };
    const st = async (id: string) => (await prisma.accountDocument.findFirstOrThrow({ where: { id }, select: { status: true } })).status;
    const liveJv = async (id: string) => prisma.accountJournalEntry.count({ where: { refType: "AccountDocument", refId: id, status: "POSTED", reversalOfId: null } });
    /** ใบแจ้งหนี้ → รับเงินผ่านใบเสร็จที่แปลง → ใบกำกับที่แปลงจากใบเสร็จ (ออกแล้ว · มี JV ภาษีขาย) */
    const chain = async (tag8: string) => {
      const iv = await mkIv();
      const re = await acc.convertDocument(tenantId, systemId, iv.id, "RECEIPT", owner.id);
      if (!re.ok) throw new Error(`P8 ${tag8}: แปลง IV→RE ไม่สำเร็จ — ${re.reason}`);
      const ap = await pay.approveReceiptWithPayments(tenantId, systemId, re.newId, payRow(iv.grandTotal), { userId: owner.id, keyBase: `qc-r1-${tag8}-${Date.now()}` });
      if (!ap.ok) throw new Error(`P8 ${tag8}: อนุมัติใบเสร็จไม่สำเร็จ — ${ap.reason}`);
      const tx = await acc.convertDocument(tenantId, systemId, re.newId, "TAX_INVOICE", owner.id);
      if (!tx.ok) throw new Error(`P8 ${tag8}: แปลง RE→TX ไม่สำเร็จ — ${tx.reason}`);
      const ti = await acc.issueDocument(tenantId, systemId, tx.newId);
      if (!ti.ok) throw new Error(`P8 ${tag8}: ออกใบกำกับจากใบเสร็จไม่สำเร็จ — ${ti.reason}`);
      return { iv, reId: re.newId, tiId: tx.newId };
    };

    // R1 (ก) ยกเลิกใบเสร็จที่แปลงจากใบแจ้งหนี้ ⇒ ใบกำกับที่แปลงจากใบเสร็จนั้นถูกยกเลิก + JV ถูกกลับ (ทางยกเลิกปกติ)
    const a = await chain("a");
    // (ใบแจ้งหนี้ VAT ณ วันออก ⇒ ภาษีขายลงที่ใบแจ้งหนี้แล้ว ใบกำกับที่แปลงจากใบเสร็จไม่มี JV ของตัวเอง — ข้อ P8.2 ตรวจว่าไม่เหลือ JV ที่มีผลเผื่อกรณีมี)
    eq("P8.0 สายทดสอบ: ใบกำกับจากใบเสร็จออกแล้ว (positive control)", await st(a.tiId), "ISSUED");
    const va = await acc.voidDocument(tenantId, systemId, a.reId, "ทดสอบ R1 ยกเลิกใบเสร็จ");
    assert("P8.1 R1: ยกเลิกใบเสร็จได้", va.ok, va.ok ? "" : va.reason);
    eq("P8.2 R1: 🔴 ใบกำกับที่แปลงจากใบเสร็จถูกยกเลิกตาม · JV ภาษีขายของใบกำกับถูกกลับ", JSON.stringify([await st(a.tiId), await liveJv(a.tiId)]), JSON.stringify(["VOIDED", 0]));

    // R1+R3 (ข) ยกเลิกการรับเงินของใบแจ้งหนี้ ⇒ ใบเสร็จที่แปลง (ไม่มีเงินรองรับแล้ว) + ใบกำกับของใบเสร็จ ถูกยกเลิกผ่านทางปกติ
    const b = await chain("b");
    const bPays = await prisma.accountDocumentPayment.findMany({ where: { documentId: b.iv.id, voidedAt: null }, select: { id: true } });
    let bOk = bPays.length > 0;
    for (const p of bPays) bOk = (await pay.voidPaymentAny(tenantId, systemId, b.iv.id, p.id, "ทดสอบ R3 ยกเลิกการรับเงิน")).ok && bOk;
    assert("P8.3 R3: ยกเลิกการรับเงินของใบแจ้งหนี้ได้", bOk);
    eq("P8.4 R3: 🔴 ใบเสร็จที่แปลงไว้ไม่ค้าง 'ชำระแล้ว' — ยกเลิกตาม · ใบกำกับของใบเสร็จยกเลิก + JV กลับ · ใบแจ้งหนี้กลับเป็นรอชำระ",
      JSON.stringify([await st(b.reId), await st(b.tiId), await liveJv(b.tiId), await st(b.iv.id)]), JSON.stringify(["VOIDED", "VOIDED", 0, "AWAITING_PAYMENT"]));
    const vb = await acc.voidDocument(tenantId, systemId, b.iv.id, "ทดสอบ R1 ยกเลิกใบแจ้งหนี้หลังเงินถูกยกเลิก");
    assert("P8.5 R1: ยกเลิกใบแจ้งหนี้ต่อได้ (ไม่มีใบเสร็จค้าง)", vb.ok, vb.ok ? "" : vb.reason);

    // R1 (ค) ใบเสร็จหอพัก (source DORM · refType DormReceipt · ผูก sourceDocId = ใบแจ้งหนี้) — ยกเลิกใบแจ้งหนี้ต้องไม่ยกเลิกใบเสร็จหอทางลัด
    const c = await mkIv();
    const dormRc = await prisma.accountDocument.create({
      data: {
        tenantId, systemId, docType: "RECEIPT", status: "PAID", direction: "OUT", docNo: `QC-DRC-${Date.now()}`, issueDate: new Date(), contactId: customer.id,
        vatMode: "NONE", subTotal: 1_000_00, vatAmount: 0, grandTotal: 1_000_00, paidTotal: 1_000_00, sourceDocId: c.id, source: "DORM", tags: [],
        refType: "DormReceipt", refId: `slip:qc-${Date.now()}`, internalNote: "ใบเสร็จหอพัก ช่องทาง=TRANSFER ยกยอด=0",
      },
      select: { id: true },
    });
    const vc = await acc.voidDocument(tenantId, systemId, c.id, "ทดสอบ R1 ใบเสร็จหอ");
    assert("P8.6 R1: 🔴 ยกเลิกใบแจ้งหนี้ที่มีใบเสร็จหอพักผูกอยู่ → ปฏิเสธพร้อมบอกให้ยกเลิกที่ระบบหอพัก", !vc.ok && /หอพัก/.test(vc.reason), JSON.stringify(vc));
    eq("P8.7 R1: ใบเสร็จหอพักยังมีผล (ระบบหอยังยกเลิกเองได้) · ใบแจ้งหนี้ยังไม่ถูกยกเลิก", JSON.stringify([await st(dormRc.id), await st(c.id)]), JSON.stringify(["PAID", "AWAITING_PAYMENT"]));
    await prisma.accountDocument.update({ where: { id: dormRc.id }, data: { status: "VOIDED", voidedAt: new Date() } });

    // R3 (ง) ใบแจ้งหนี้ที่มีใบลดหนี้ — ใบเสร็จถือยอดหลังหักใบลดหนี้ · รับเงินส่วนที่เหลือแล้วออกใบเสร็จได้
    const d = await mkIv();
    const cnD = await acc.createDocument({ tenantId, systemId, docType: "CREDIT_NOTE", contactId: customer.id, sourceDocId: d.id, issueDate: new Date(), vatMode: "EXCLUDE", lines: [{ description: "ลดราคา", qty: 1, unitPrice: 2_000_00, vatRateBp: 700 }], adjustReason: "ลดราคาให้ลูกค้า", createdById: owner.id } as never);
    const cnI = await acc.issueDocument(tenantId, systemId, cnD.id);
    if (!cnI.ok) throw new Error("P8: ออกใบลดหนี้ไม่สำเร็จ — " + cnI.reason);
    const cnG = (await prisma.accountDocument.findFirstOrThrow({ where: { id: cnD.id }, select: { grandTotal: true } })).grandTotal;
    const net = d.grandTotal - cnG;
    const reD = await acc.convertDocument(tenantId, systemId, d.id, "RECEIPT", owner.id);
    const reDRow = reD.ok ? await prisma.accountDocument.findFirstOrThrow({ where: { id: reD.newId }, select: { grandTotal: true, subTotal: true, vatAmount: true } }) : null;
    eqAmt("P8.8 R3: 🔴 ร่างใบเสร็จของใบแจ้งหนี้ที่มีใบลดหนี้ = ยอดหลังหักใบลดหนี้", reDRow?.grandTotal ?? -1, net);
    assert("P8.9 R3: ยอดใบเสร็จแยกฐาน+VAT ครบ (subTotal + vat = ยอด)", !!reDRow && reDRow.subTotal + reDRow.vatAmount === reDRow.grandTotal, JSON.stringify(reDRow));
    const apD = reD.ok ? await pay.approveReceiptWithPayments(tenantId, systemId, reD.newId, payRow(net), { userId: owner.id, keyBase: `qc-r3-${Date.now()}` }) : { ok: false as const, reason: "แปลงไม่สำเร็จ" };
    assert("P8.10 R3: 🔴 รับเงินส่วนที่เหลือ (หลังลดหนี้) พร้อมอนุมัติใบเสร็จ → ออกได้", apD.ok, JSON.stringify(apD));
    eq("P8.11 R3: ใบแจ้งหนี้ชำระครบ (เงิน + ใบลดหนี้) · ใบเสร็จชำระแล้ว", JSON.stringify([await st(d.id), reD.ok ? await st(reD.newId) : null]), JSON.stringify(["PAID", "PAID"]));
    const relAmt = reD.ok ? (await prisma.accountDocumentRelation.findFirst({ where: { fromId: d.id, toId: reD.newId }, select: { amount: true } }))?.amount : null;
    eqAmt("P8.12 R3: relation ใบแจ้งหนี้→ใบเสร็จ ถือยอดที่ใบเสร็จถือจริง", relAmt ?? -1, net);
    for (const p of await prisma.accountDocumentPayment.findMany({ where: { documentId: d.id, voidedAt: null }, select: { id: true } })) await pay.voidPaymentAny(tenantId, systemId, d.id, p.id, "ทดสอบ R3 ยกเลิกเงินหลังลดหนี้");
    eq("P8.13 R3: ยกเลิกเงินภายหลัง → ใบเสร็จยกเลิกตาม (ไม่ค้าง 'ชำระแล้ว')", reD.ok ? await st(reD.newId) : null, "VOIDED");
  }

  // ═════════ P8b — audit 1214 R4 ยอดรวมค้างชำระ = ผลรวมค้างชำระต่อแถว (หักใบลดหนี้) ═════════
  console.log("\nP8b ยอดรวมค้างชำระทุกจุดตรงกับต่อแถว (audit 1214 R4):");
  {
    const dashMod = await import("@/lib/modules/account/dashboard");
    const repMod = await import("@/lib/modules/account/reports");
    const listed = await acc.listDocumentsPaged(tenantId, systemId, { docType: "INVOICE", status: "ALL", page: 1, pageSize: 500 } as never);
    const rows = listed.rows as { id: string; status: string; grandTotal: number; paidTotal: number; creditNoteTotal?: number; contactId?: string | null }[];
    const perRow = rows.reduce((t, r) => t + acc.docOutstandingOf(r), 0);
    const gross = rows.filter((r) => ["AWAITING_PAYMENT", "PARTIAL"].includes(r.status)).reduce((t, r) => t + Math.max(0, r.grandTotal - r.paidTotal), 0);
    assert("P8b.0 สายทดสอบมีใบลดหนี้ที่ยังมีผลบนใบที่ค้าง (ยอดหลังหัก < ก่อนหัก · positive control)", perRow < gross, `${perRow} vs ${gross}`);
    eqAmt("P8b.1 🔴 บรรทัดสรุป 'ค้างรับ' ของหน้ารายการ (sumOutstandingForFilter) = Σ ค้างชำระต่อแถว", await acc.sumOutstandingForFilter(tenantId, systemId, "INVOICE"), perRow);
    const arap = await dashMod.receivablePayableSummary({ tenantId, systemId });
    eqAmt("P8b.2 KPI ลูกหนี้หน้าหลัก (receivablePayableSummary) = Σ ค้างชำระต่อแถว", arap.receivable.amount, perRow);
    eqAmt("P8b.3 🔴 อายุหนี้บนหน้าหลัก (รวมทุกช่วง) = Σ ค้างชำระต่อแถว", arap.receivable.aging.totalSatang, perRow);
    const ag = await repMod.agingReport({ tenantId, systemId }, { direction: "OUT" });
    eqAmt("P8b.4 รายงานอายุหนี้ (agingReport) = Σ ค้างชำระต่อแถว", ag.grand.totalSatang, perRow);
    const tracked = await dashMod.topTrackedContacts({ tenantId, systemId }, "revenue", 5);
    eqAmt("P8b.5 🔴 ลูกหนี้ที่ติดตาม (ผู้ติดต่อ QC) = Σ ค้างชำระต่อแถวของผู้ติดต่อนั้น", tracked.find((t) => t.contactId === customer.id)?.outstanding ?? 0, perRow);
  }

  // ═════════ P9 — audit 1214 R7 ลำดับล็อก (แข่งกันจริง) ═════════
  console.log("\nP9 ลำดับล็อกต้นทาง→ปลายทาง: ออกใบ ∥ ยกเลิกต้นทาง ไม่ deadlock (audit 1214 R7):");
  {
    const FALLBACK = new Set(["ออกเอกสารไม่สำเร็จ", "ยกเลิกเอกสารไม่สำเร็จ"]); // safeReason ของ error ดิบ (40P01/P2034 …) = ไม่ใช่การปฏิเสธทางธุรกิจ
    const mkIv = async () => {
      const dd0 = await acc.createDocument({ tenantId, systemId, docType: "INVOICE", contactId: customer.id, issueDate: new Date(), vatMode: "EXCLUDE", vatTiming: "ON_ISSUE", lines: LINE, createdById: owner.id });
      await prisma.accountDocument.update({ where: { id: dd0.id }, data: { autoTaxInvoice: false, autoReceipt: false } });
      const r = await acc.issueDocument(tenantId, systemId, dd0.id);
      if (!r.ok) throw new Error("P9: ออกใบแจ้งหนี้ไม่สำเร็จ — " + r.reason);
      return dd0.id;
    };
    for (const [code, target] of [["P9.1", "TAX_INVOICE"], ["P9.2", "RECEIPT"]] as const) {
      const raw: string[] = [];
      let bad = 0;
      let consistent = true;
      for (let i = 0; i < 6; i++) {
        const ivId = await mkIv();
        const cv = await acc.convertDocument(tenantId, systemId, ivId, target, owner.id);
        if (!cv.ok) throw new Error(`${code}: แปลงไม่สำเร็จ — ${cv.reason}`);
        const [iss, vd] = await Promise.all([acc.issueDocument(tenantId, systemId, cv.newId), acc.voidDocument(tenantId, systemId, ivId, `ทดสอบ R7 แข่ง ${i}`)]);
        for (const r of [iss, vd]) if (!r.ok && FALLBACK.has(r.reason)) bad++;
        raw.push(`${iss.ok ? "I" : "i"}${vd.ok ? "V" : "v"}`);
        const ivS = (await prisma.accountDocument.findFirstOrThrow({ where: { id: ivId }, select: { status: true } })).status;
        const dS = (await prisma.accountDocument.findFirstOrThrow({ where: { id: cv.newId }, select: { status: true } })).status;
        // ใบแจ้งหนี้ถูกยกเลิก ⇒ ปลายทางต้องไม่มีผล · ใบแจ้งหนี้ยังมีผล ⇒ ยกเลิกล้มด้วยเหตุทางธุรกิจ
        if (ivS === "VOIDED" && !["VOIDED", "CANCELLED"].includes(dS)) consistent = false;
      }
      eq(`${code} ออก${target === "RECEIPT" ? "ใบเสร็จ" : "ใบกำกับ"} ∥ ยกเลิกใบแจ้งหนี้ 6 รอบ: ไม่มีรอบที่ล้มด้วย deadlock/ข้อผิดพลาดดิบ (${raw.join(" ")})`, bad, 0);
      assert(`${code}b ผลสุดท้ายสอดคล้อง (ใบแจ้งหนี้ยกเลิก ⇒ ปลายทางไม่มีผล)`, consistent);
    }
  }

  // ═════════ P6 — ไม่มีป้ายภาษาอังกฤษปนในข้อความที่ผู้ใช้เห็น ═════════
  console.log("\nP6 ภาษาไทยทุกที่ (static):");
  {
    // "WHT"/"VAT" = คำย่อสากลที่ใช้ในเอกสารบัญชีไทยจริง (g4-invoice-detail.png ใช้ "WHT" เป็นหัวคอลัมน์ตรง ๆ ·
    // "VAT" ใช้ทั่วทั้งโมดูลอยู่แล้วเช่น DocTotals.tsx `VAT ${vatRateBp}%`) — ไม่ใช่ป้ายอังกฤษที่หลุดมาโดยไม่ตั้งใจ
    const ALLOW_EN = new Set(["PDF", "WHT", "VAT"]);
    const files = [
      "src/components/account-v2/DocDetailPage.tsx",
      // ORACLE-EDIT (ACCOUNT-FIX B1): ShareLinkButton ถูกรวมเข้าเมนู "ส่ง ▾" (SendMenu) — ตรวจไฟล์ที่แทนที่ด้วยกติกาเดิม
      "src/components/account-v2/SendMenu.tsx",
      "src/components/account-v2/DocMoreMenu.tsx",
    ];
    for (const f of files) {
      const src = readFileSync(join(ROOT, f), "utf8");
      // ข้อความ jsx ระหว่าง `>...<` ที่มีตัวอักษรอังกฤษล้วน ≥3 ตัว (คำที่ผู้ใช้จะเห็นจริงบนจอ)
      const hits = [...src.matchAll(/>\s*([A-Za-z][A-Za-z ]{2,})\s*</g)]
        .map((m) => m[1].trim())
        .filter((w) => !ALLOW_EN.has(w));
      assert(`P6.1 [${f}] ไม่มีข้อความอังกฤษล้วนปนใน JSX (เจอ: ${hits.join(", ") || "ไม่มี"})`, hits.length === 0);
    }
  }

  // ═════════ ตรวจรวม: สมุดรายวันของ tenant ต้องสมดุล ═════════
  console.log("\nP7 ตรวจรวมทั้ง tenant:");
  const allEntries = (await prisma.accountJournalEntry.findMany({ where: { tenantId }, include: { lines: true } })) as {
    id: string;
    lines: { debit: number; credit: number }[];
  }[];
  const unbalanced = allEntries.filter((e) => e.lines.reduce((s, l) => s + l.debit, 0) !== e.lines.reduce((s, l) => s + l.credit, 0));
  eq("P7.1 ทุกชุดสมุดรายวันของ tenant นี้สมดุล", unbalanced.length, 0);
} finally {
  const del = async (fn: () => Promise<unknown>) => {
    try {
      await fn();
    } catch (e) {
      console.log(`  ⚠ cleanup: ${e instanceof Error ? e.message.split("\n")[0] : e}`);
    }
  };
  for (const tid of [tenantId, tenantId2]) {
    if (!tid) continue;
    await del(() => prisma.accountJournalLine.deleteMany({ where: { tenantId: tid } }));
    await del(() => prisma.accountJournalEntry.updateMany({ where: { tenantId: tid }, data: { reversalOfId: null } }));
    await del(() => prisma.accountJournalEntry.deleteMany({ where: { tenantId: tid } }));
    await del(() => prisma.accountDocumentPayment.updateMany({ where: { tenantId: tid }, data: { chequeId: null, whtCertDocId: null } }));
    await del(() => prisma.accountDocumentPayment.deleteMany({ where: { tenantId: tid } }));
    await del(() => prisma.accountDocumentRelation.deleteMany({ where: { tenantId: tid } }));
    await del(() => prisma.accountAttachment.deleteMany({ where: { tenantId: tid } }));
    await del(() => prisma.accountDocumentLine.deleteMany({ where: { tenantId: tid } }));
    await del(() => prisma.accountDocument.updateMany({ where: { tenantId: tid }, data: { sourceDocId: null, replacedById: null, sourcePaymentId: null } }));
    await del(() => prisma.accountDocument.deleteMany({ where: { tenantId: tid } }));
    await del(() => prisma.accountDocSequence.deleteMany({ where: { tenantId: tid } }));
    await del(() => prisma.accountMapping.deleteMany({ where: { tenantId: tid } }));
    await del(() => prisma.accountFinance.deleteMany({ where: { tenantId: tid } }));
    await del(() => prisma.accountLedger.updateMany({ where: { tenantId: tid }, data: { parentId: null } }));
    await del(() => prisma.accountLedger.deleteMany({ where: { tenantId: tid } }));
    await del(() => prisma.accountPeriod.deleteMany({ where: { tenantId: tid } }));
    await del(() => prisma.accountProduct.deleteMany({ where: { tenantId: tid } }));
    await del(() => prisma.accountContact.deleteMany({ where: { tenantId: tid } }));
    await del(() => prisma.accountSettings.deleteMany({ where: { tenantId: tid } }));
    await del(() => prisma.auditLog.deleteMany({ where: { tenantId: tid } }));
    await del(() => prisma.appSystemUnit.deleteMany({ where: { tenantId: tid } }));
    await del(() => prisma.appSystem.deleteMany({ where: { tenantId: tid } }));
    await del(() => prisma.membership.deleteMany({ where: { tenantId: tid } }));
    await del(() => prisma.tenant.delete({ where: { id: tid } }));
  }
  for (const uid of userIds) await del(() => prisma.user.delete({ where: { id: uid } }));
  console.log("\n[cleanup] ลบ test data เรียบร้อย");
}

console.log(`\n===== สรุป WO 1.5: ผ่าน ${passed} · ไม่ผ่าน ${findings.length} =====`);
if (findings.length > 0) console.log(findings.map((f) => "  • " + f).join("\n"));
console.log(findings.length === 0 ? "🎉 WO 1.5 ผ่านทั้งหมด\n" : "⚠️ มีข้อไม่ผ่าน\n");
process.exit(findings.length === 0 ? 0 : 1);
