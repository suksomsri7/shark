// QC ACC T6.3 (เลน 2 · T6b) — statement: รูปแบบธนาคารเป็นข้อมูล · จับคอลัมน์เอง · กันแถวซ้ำ · ความมั่นใจ · ชื่อผู้โอนที่เรียนรู้ · ข้อเสนอแถวไม่มีคู่ · รับ 1 คลิก / ย้อน
// design note ledger/wo-notes/T6.3.md · ร้านของตัวเอง "QC T6.3 จับคู่ statement"
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-acc-v2-bank-match.mts
//
// เฉลยมือ (สตางค์):
//   ระบบ (ธนาคาร ก): รับชำระ IV1 (สมชาย) 107,000 วันที่ 09-05 · IV2 (สมหญิง) 53,500 วันที่ 09-06 · IV3 (สมชาย) 53,500 วันที่ 09-06 · IV4 (สมหญิง) 21,400 ค้าง
//   statement (หัวคอลัมน์เอง "Booked,Memo,Code,Minus,Plus,Remain"):
//     L1 09-05 +107,000 "รับโอน บจก สมชาย"           ⇒ จับคู่ทันที (วันตรง ตัวเดียว)
//     L2 09-06  +53,500 "TRANSFER FROM SOMYING"      ⇒ ข้อเสนอ IV2 · ความมั่นใจ 80 (วันเดียวกัน · เหลือตัวเลือกเดียว)
//     L3 09-06  +53,500 "PP สมชาย จำกัด"             ⇒ ข้อเสนอ IV3 · ความมั่นใจ 95 (วันเดียวกัน + ชื่อ "สมชาย" ที่ร้านยืนยัน · แจกก่อน L2)
//     L4 09-07  +21,400 "โอนจาก สมหญิง <เลข IV4>"     ⇒ DOCUMENT IV4 · 80 (40 + ใบเดียว 15 + เลขเอกสาร 25)
//     L5 09-08   −2,500 "ค่าธรรมเนียมโอน"             ⇒ FEE · 80
//     L6 09-09 −100,000 "โอนไปบัญชี x2229"            ⇒ TRANSFER ไป ธนาคาร ข (เลขท้าย 2229) · 60
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-acc-v2-bank-match");
for (const k of Object.keys(process.env)) if (/^(RESEND_|SHARK_BUNNY_|SHARK_AI_KEY)/.test(k)) delete process.env[k];
import { existsSync } from "node:fs";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, exp: unknown, act: unknown) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${JSON.stringify(exp)} | act ${JSON.stringify(act)?.slice(0, 700)}`}`);
};
const { prisma } = (await import("@/lib/core/db" as string)) as Any;
const acc: Any = await import("@/lib/modules/account/service" as string);
const gl: Any = await import("@/lib/modules/account/gl" as string);
const fin: Any = await import("@/lib/modules/account/finance" as string);
const RC: Any = await import("@/lib/modules/account/reconcile" as string);
const BM: Any = await import("@/lib/modules/account/bank-match" as string);
const CSV: Any = await import("@/lib/modules/account/bank-statement-csv" as string);
const sysSvc: Any = await import("@/lib/modules/system/service" as string);
const TENANT_NAME = "QC T6.3 จับคู่ statement";
const bkk = (s: string) => new Date(`${s}+07:00`);

async function purgeTenant(tenantId: string) {
  const rows: { table_name: string }[] = await prisma.$queryRaw`
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = 'public' AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`;
  let pending = rows.map((r) => r.table_name).filter((t) => t !== "TenantDeletionLog");
  for (let pass = 0; pass < 12 && pending.length > 0; pass++) {
    const still: string[] = [];
    for (const t of pending) {
      try {
        await prisma.$executeRawUnsafe(`DELETE FROM "${t}" WHERE "tenantId" = $1`, tenantId);
      } catch {
        still.push(t);
      }
    }
    if (still.length === pending.length) break;
    pending = still;
  }
  await prisma.tenant.deleteMany({ where: { id: tenantId } });
}

let tid = "";
const users: string[] = [];
try {
  for (const old of await prisma.tenant.findMany({ where: { name: TENANT_NAME }, select: { id: true } })) await purgeTenant(old.id);
  const stamp = Date.now().toString(36);
  tid = (await prisma.tenant.create({ data: { name: TENANT_NAME, slug: `qc-t63-${stamp}`, status: "ACTIVE", enabledModules: ["ACCOUNT"] } })).id;
  const owner = await prisma.user.create({ data: { email: `qc-t63-${stamp}@qc.local`, name: "เจ้าของ T6.3" } });
  users.push(owner.id);
  await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  const SYS = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชี T6.3")).id;
  const ctx = { tenantId: tid, systemId: SYS };
  await acc.saveSettings(tid, SYS, { orgName: "ร้านจับคู่", vatRegistered: false, taxId: "0105561000063", branchCode: "00000", address: "1 ถนนทดสอบ" });
  await gl.ensureAccounting(ctx);
  const A = await fin.createFinanceAccount({ tenantId: tid, systemId: SYS, type: "BANK", name: "ธนาคาร ก", bankName: "ก", accountNo: "111-1-11111-1" });
  const Bk = await fin.createFinanceAccount({ tenantId: tid, systemId: SYS, type: "BANK", name: "ธนาคาร ข", bankName: "ข", accountNo: "222-2-22222-9" });
  const c1 = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "CUSTOMER", legalType: "COMPANY", name: "บริษัท สมชาย จำกัด" });
  const c2 = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "CUSTOMER", legalType: "COMPANY", name: "บริษัท สมหญิง จำกัด" });
  const mk = async (contactId: string, amt: number) => {
    const d = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId, issueDate: bkk("2026-09-01T12:00:00"), dueDate: bkk("2026-09-30T00:00:00"), vatMode: "NONE", lines: [{ description: "บริการ", qty: 1, unitPrice: amt, vatRateBp: 0 }] });
    await acc.issueDocument(tid, SYS, d.id);
    return d.id as string;
  };
  const iv1 = await mk(c1.id, 107_000);
  const iv2 = await mk(c2.id, 53_500);
  const iv3 = await mk(c1.id, 53_500);
  const iv4 = await mk(c2.id, 21_400);
  const pay = async (id: string, amt: number, day: string) => {
    const r = await acc.recordPayment(tid, SYS, id, { amount: amt, paidAt: bkk(`${day}T12:00:00`), channel: "TRANSFER", financeAccountId: A.id });
    if (!r.ok) throw new Error(`pay ${r.reason}`);
  };
  await pay(iv1, 107_000, "2026-09-05");
  await pay(iv2, 53_500, "2026-09-06");
  await pay(iv3, 53_500, "2026-09-06");
  const iv4No = (await prisma.accountDocument.findFirst({ where: { id: iv4 }, select: { docNo: true } })).docNo;

  // ── B1 รูปแบบธนาคารเป็นข้อมูล ──
  const info = CSV.BANK_PRESET_INFO;
  chk("B1.1", "KBANK/SCB = ยืนยันแล้ว (มีไฟล์ตัวอย่างในคลังจริง) · KTB/BBL = ยังไม่ยืนยัน", info.KBANK.verified && info.SCB.verified && !info.KTB.verified && !info.BBL.verified && existsSync(info.KBANK.fixture) && existsSync(info.SCB.fixture), "verified", info);
  chk("B1.2", "ธนาคารเชื่อมตรง/API = อินเทอร์เฟซเท่านั้น", BM.BANK_FEED_PROVIDERS.length === 0, 0, BM.BANK_FEED_PROVIDERS.length);

  // ── B2 จับคอลัมน์เอง ──
  const CSVTEXT = ["Booked,Memo,Code,Minus,Plus,Remain", '05/09/2026,รับโอน บจก สมชาย,,,"1,070.00",', "06/09/2026,TRANSFER FROM SOMYING,,,535.00,", "06/09/2026,PP สมชาย จำกัด,,,535.00,", `07/09/2026,โอนจาก สมหญิง ${iv4No},,,214.00,`, "08/09/2026,ค่าธรรมเนียมโอน,,25.00,,", "09/09/2026,โอนไปบัญชี x2229,,1000.00,,"].join("\n");
  const auto = CSV.parseBankStatementCsv(CSVTEXT, "GENERIC");
  const MAP = { date: "Booked", description: "Memo", ref: "Code", debit: "Minus", credit: "Plus", balance: "Remain" };
  const mapped = CSV.parseBankStatementCsv(CSVTEXT, "GENERIC", MAP);
  chk("B2.1", "หัวคอลัมน์ไม่รู้จัก: เดาแล้วไม่พบคอลัมน์ · จับคอลัมน์เอง = 6 แถว ยอด +107000 +53500 +53500 +21400 −2500 −100000", auto.rows.length === 0 && JSON.stringify(mapped.rows.map((r: Any) => r.amountSatang)) === JSON.stringify([107_000, 53_500, 53_500, 21_400, -2_500, -100_000]), "6", { autoErr: auto.errors[0], m: mapped.rows.map((r: Any) => r.amountSatang) });
  const badMap = await RC.saveMapping(ctx, A.id, { date: "Booked" }, owner.id);
  const goodMap = await RC.saveMapping(ctx, A.id, MAP, owner.id);
  chk("B2.2", "บันทึกการจับ: ขาดคอลัมน์เงิน = ปฏิเสธ · ครบ = บันทึก + อ่านกลับได้", badMap.ok === false && goodMap.ok === true && (await RC.savedMappingOf(ctx, A.id))?.credit === "Plus", "saved", { badMap, goodMap });
  const imp = await RC.importStatement(ctx, { financeId: A.id, periodKey: "2026-09", source: "GENERIC", fileName: "a.csv", text: CSVTEXT, userId: owner.id, useMapping: true });
  const impAgain = await RC.importStatement(ctx, { financeId: A.id, periodKey: "2026-09", source: "GENERIC", fileName: "a.csv", text: CSVTEXT, userId: owner.id, useMapping: true });
  chk("B2.3", "นำเข้าด้วยการจับที่บันทึก 6 แถว · ไฟล์เดิมซ้ำ = 0 ใหม่ / 6 ซ้ำ", imp.imported === 6 && impAgain.imported === 0 && impAgain.duplicates === 6, "6/0", { imp, impAgain });
  const stId = imp.statementId;

  // ── B3 จับคู่ + ความมั่นใจ ──
  await BM.learnAlias(ctx, c1.id, "สมชาย", "MANUAL");
  const sm = await BM.smartMatch(ctx, stId, owner.id);
  const L = async () => (await prisma.accountBankStatementLine.findMany({ where: { statementId: stId }, orderBy: { seq: "asc" } })) as Any[];
  const l1 = await L();
  const payLineOf = async (docId: string) => {
    const p = await prisma.accountDocumentPayment.findFirst({ where: { documentId: docId, voidedAt: null } });
    const e = await prisma.accountJournalEntry.findFirst({ where: { systemId: SYS, OR: [{ refType: "AccountDocumentPayment", refId: p.id }, { refType: "AccountDocument", refId: docId }] }, include: { lines: true }, orderBy: { createdAt: "desc" } });
    return e;
  };
  const e2 = await payLineOf(iv2);
  const e3 = await payLineOf(iv3);
  chk("B3.1", "L1 จับคู่ทันที · L2/L3 ข้อเสนอ · L4–L6 ข้อเสนอสร้างรายการ", sm.ok && l1[0].status === "MATCHED" && l1[1].status === "SUGGESTED" && l1[2].status === "SUGGESTED" && l1[3].suggestedKind === "DOCUMENT" && l1[4].suggestedKind === "FEE" && l1[5].suggestedKind === "TRANSFER", "statuses", l1.map((x: Any) => [x.status, x.suggestedKind]));
  chk("B3.2", "L3 (ชื่อ สมชาย) = IV3 ความมั่นใจ 95 · L2 = IV2 ความมั่นใจ 80", l1[2].suggestedEntryId === e3?.id && l1[2].suggestedConfidence === 95 && l1[1].suggestedEntryId === e2?.id && l1[1].suggestedConfidence === 80 && /ชื่อผู้โอน/.test(l1[2].suggestedHint), "95/80", l1.slice(1, 3).map((x: Any) => [x.suggestedEntryId === e3?.id ? "IV3" : x.suggestedEntryId === e2?.id ? "IV2" : "?", x.suggestedConfidence, x.suggestedHint]));
  chk("B3.3", "L4 DOCUMENT = IV4 · 80 (เลขเอกสารในรายละเอียด) · L5 FEE 80 · L6 TRANSFER ไป ธนาคาร ข 60", l1[3].suggestedDocumentId === iv4 && l1[3].suggestedConfidence === 80 && l1[4].suggestedConfidence === 80 && l1[5].suggestedFinanceId === Bk.id && l1[5].suggestedConfidence === 60, "80/80/60", l1.slice(3).map((x: Any) => [x.suggestedKind, x.suggestedConfidence, x.suggestedHint]));
  chk("B3.4", "confidenceOf: ยอดตรงวันเดียวกัน 80 · ±1 70 · ±3 + ชื่อ 75 · หลายตัวเลือกไม่มีตัวแยก ลด 20", BM.confidenceOf({ days: 0, refHit: false, nameHit: false, ambiguous: false }) === 80 && BM.confidenceOf({ days: 1, refHit: false, nameHit: false, ambiguous: false }) === 70 && BM.confidenceOf({ days: 3, refHit: false, nameHit: true, ambiguous: false }) === 75 && BM.confidenceOf({ days: 0, refHit: false, nameHit: false, ambiguous: true }) === 60, "pure", "");

  // ── B4 รับ 1 คลิก ──
  const jlBefore = await prisma.accountJournalLine.findMany({ where: { systemId: SYS }, select: { id: true, debit: true, credit: true, accountId: true } });
  const a3 = await BM.acceptProposal(ctx, l1[2].id, owner.id);
  const a2 = await BM.acceptProposal(ctx, l1[1].id, owner.id);
  const a4 = await BM.acceptProposal(ctx, l1[3].id, owner.id);
  const a5 = await BM.acceptProposal(ctx, l1[4].id, owner.id);
  const a6 = await BM.acceptProposal(ctx, l1[5].id, owner.id);
  const l2 = await L();
  chk("B4.1", "รับทั้ง 5 ข้อ: MATCH ×2 · PAYMENT · FEE · TRANSFER", [a3, a2, a4, a5, a6].every((x: Any) => x.ok) && JSON.stringify([a3.action, a2.action, a4.action, a5.action, a6.action]) === JSON.stringify(["MATCH", "MATCH", "PAYMENT", "FEE", "TRANSFER"]), "5", [a3, a2, a4, a5, a6]);
  chk("B4.2", "หลังรับ: ทุกแถวกระทบยอดแล้ว (MATCHED/CREATED)", l2.every((x: Any) => x.status === "MATCHED" || x.status === "CREATED"), "all", l2.map((x: Any) => x.status));
  const iv4d = await prisma.accountDocument.findFirst({ where: { id: iv4 }, select: { status: true, paidTotal: true } });
  chk("B4.3", "IV4 ชำระครบ 21,400 (รับชำระจากแถว statement)", iv4d.status === "PAID" && iv4d.paidTotal === 21_400, "PAID", iv4d);
  const tr = await prisma.accountFinanceTransfer.findFirst({ where: { id: `stmt-${l1[5].id}` } });
  chk("B4.4", "โอน ธนาคาร ก → ข 100,000 วันที่ 09-09", tr?.amountSatang === 100_000 && tr.fromId === A.id && tr.toId === Bk.id, "transfer", tr);
  const al = await BM.listAliases(ctx);
  chk("B4.5", "เรียนรู้ชื่อผู้โอน: สมชาย (คนเพิ่ม + จากการรับ = 2 ครั้ง) · somying → สมหญิง", al.some((x: Any) => x.alias === "สมชาย" && x.contactId === c1.id && x.hits === 2) && al.some((x: Any) => x.alias === "somying" && x.contactId === c2.id), "aliases", al);
  const jlAfter = await prisma.accountJournalLine.findMany({ where: { id: { in: jlBefore.map((x: Any) => x.id) } }, select: { id: true, debit: true, credit: true, accountId: true } });
  chk("B4.6", "บรรทัดสมุดรายวันเดิมไม่ถูกแก้ยอด/บัญชี (จับคู่เขียนเฉพาะ reconciled*)", JSON.stringify(jlAfter.sort((a: Any, b: Any) => a.id.localeCompare(b.id))) === JSON.stringify(jlBefore.sort((a: Any, b: Any) => a.id.localeCompare(b.id))), "same", "");

  // ── B5 ย้อน 1 คลิก ──
  const u = await BM.undoMatch(ctx, l1[1].id, owner.id);
  const l3 = await L();
  const jl = l3[1].matchedLineId;
  chk("B5.1", "ย้อนการจับคู่ L2 = UNMATCHED · บรรทัดระบบกลับเป็นยังไม่กระทบยอด", u.ok && l3[1].status === "UNMATCHED" && jl === null && (await prisma.accountJournalLine.findFirst({ where: { id: l2[1].matchedLineId } })).reconciledAt === null, "undo", { u, s: l3[1].status });
  const again = await BM.smartMatch(ctx, stId, owner.id);
  const l4 = await L();
  chk("B5.2", "จับคู่อีกรอบ: L2 กลับมา (ตัวเลือกเดียว + ชื่อ somying ที่เรียนรู้) วันตรง = จับคู่ทันที", again.ok && l4[1].status === "MATCHED", "MATCHED", l4[1].status);
  const aud = await prisma.auditLog.count({ where: { tenantId: tid, action: "account.reconcile.accept_proposal" } });
  chk("B5.3", "AuditLog รับข้อเสนอ 5 แถว", aud === 5, 5, aud);
} catch (e) {
  chk("CRASH", "รันจบไม่ล้ม", false, "no crash", e instanceof Error ? `${e.message} ${e.stack}` : String(e));
} finally {
  if (tid) await purgeTenant(tid);
  if (users.length) await prisma.user.deleteMany({ where: { id: { in: users } } }).catch(() => undefined);
}
const failed = cks.filter((c) => !c.ok);
console.log(`\n===== QC T6.3 จับคู่ statement: ผ่าน ${cks.length - failed.length}/${cks.length} =====`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, findings: failed.map((c) => c.id) })}`);
await prisma.$disconnect();
process.exit(failed.length ? 1 : 0);
