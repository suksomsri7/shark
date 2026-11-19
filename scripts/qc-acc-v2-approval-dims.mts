// QC ACC T6.7 — สายอนุมัติหลายขั้น + วงเงิน (กติกาของร้าน · ค่าเริ่มปิด) · โครงการ/ศูนย์ต้นทุนบนเอกสาร → บรรทัดสมุดรายวัน → งบกำไรขาดทุนแยกมิติ
// design note ledger/wo-notes/T6.7.md · ฟิกซ์เจอร์ของตัวเอง (ร้าน "QC T6.7 อนุมัติ" สร้าง/ลบเอง · KEEP=1 = เก็บไว้)
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-acc-v2-approval-dims.mts
//
// เฉลยมือ:
//   กฎ: PO ≥ 0 = 1 ขั้น (หัวหน้าจัดซื้อ) · PO ≥ 50,000 บาท = 2 ขั้น (หัวหน้าจัดซื้อ > MANAGER) · ใบเสนอราคา ≥ 10,000 บาท = 1 ขั้น (MANAGER)
//   PO 60,000 บาท (ไม่มี VAT) ⇒ กฎ 2 ขั้น · PO 1,000 บาท ⇒ กฎ 1 ขั้น · ขอบ 49,999.99 → กฎเล็ก · 50,000.00 → กฎใหญ่
//   มิติ: ใบแจ้งหนี้ ศูนย์ CC1 · บรรทัด 1,000 (P1) + 500 (P2) · VAT 7% ⇒ ลูกหนี้ 1,605 (CC1) · รายได้ P1 1,000 · P2 500 · VAT 105 (CC1)
//         ค่าใช้จ่าย P1: 300 + 200 = 500 ⇒ กำไร P1 = 1,000 − 500 = 500 · P2 = 500 · รวมทุกคอลัมน์ = งบทั้งสมุด
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-acc-v2-approval-dims");

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, exp: unknown, act: unknown) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${JSON.stringify(exp)} | act ${JSON.stringify(act)?.slice(0, 700)}`}`);
};
const KEEP = process.env.KEEP === "1";
const { prisma } = (await import("@/lib/core/db" as string)) as Any;
const acc: Any = await import("@/lib/modules/account/service" as string);
const exp: Any = await import("@/lib/modules/account/expense" as string);
const gl: Any = await import("@/lib/modules/account/gl" as string);
const AP: Any = await import("@/lib/modules/account/approval-chain" as string);
const DM: Any = await import("@/lib/modules/account/dimensions" as string);
const RP: Any = await import("@/lib/modules/account/reports" as string);
const PS: Any = await import("@/lib/modules/account/permissions-service" as string);
const sysSvc: Any = await import("@/lib/modules/system/service" as string);
const TENANT_NAME = "QC T6.7 อนุมัติ";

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
  tid = (await prisma.tenant.create({ data: { name: TENANT_NAME, slug: `qc-t67-${stamp}`, status: "ACTIVE", enabledModules: ["ACCOUNT"] } })).id;
  const mkUser = async (tag: string, role: string) => {
    const u = await prisma.user.create({ data: { email: `qc-t67-${tag}-${stamp}@qc.local`, name: `ผู้ใช้ ${tag}` } });
    users.push(u.id);
    const m = await prisma.membership.create({ data: { userId: u.id, tenantId: tid, role, unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
    return { id: u.id, mid: m.id };
  };
  const owner = await mkUser("owner", "OWNER");
  const mgr = await mkUser("mgr", "MANAGER");
  const head = await mkUser("head", "STAFF");
  const clerk = await mkUser("clerk", "STAFF");
  const actor = { role: "OWNER", userId: owner.id, unitAccess: ["*"], permissions: {} };
  const SYS = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชี T6.7")).id;
  const ctx = { tenantId: tid, systemId: SYS };
  await acc.saveSettings(tid, SYS, { orgName: "ร้าน T6.7", vatRegistered: true, vatRateBp: 700, taxId: "0105561000670", branchCode: "00000" });
  await gl.ensureAccounting(ctx);
  const role = await PS.addRole(ctx, "หัวหน้าจัดซื้อ");
  await PS.assignRole(ctx, owner.id, head.mid, role.key);
  const vend = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "VENDOR", legalType: "COMPANY", name: "ผู้ขาย T6.7", taxId: "0105561999670", branchCode: "00000" });
  const cust = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "CUSTOMER", legalType: "COMPANY", name: "ลูกค้า T6.7", taxId: "0105561999671", branchCode: "00000" });
  const mkPo = async (baht: number, by: string) => {
    const d = await exp.createPurchaseOrder({ tenantId: tid, systemId: SYS, docType: "PURCHASE_ORDER", contactId: vend.id, vatMode: "NONE", lines: [{ description: "ของ", qty: 1, unitPrice: baht * 100, vatRateBp: 0 }], createdById: by });
    return d.id ?? d.docId;
  };

  // ═══ A0 ค่าเริ่มปิด ═══
  const cfg0 = await AP.loadApprovalConfig(ctx);
  const po0 = await mkPo(60_000, clerk.id);
  await exp.submitForApproval(tid, SYS, po0);
  const ap0 = await exp.approvePurchaseOrder(tid, SYS, po0, owner.id);
  chk("A0.1", "ค่าเริ่ม: ปิด · ไม่มีกฎ · PO อนุมัติทางเดิมได้", cfg0.enabled === false && cfg0.rules.length === 0 && ap0.ok, "off", [cfg0, ap0]);

  // ═══ A1 ตั้งกฎ ═══
  const rules = [
    { id: "PO-S", docTypes: ["PURCHASE_ORDER"], minSatang: 0, steps: [{ roleKey: role.key }] },
    { id: "PO-L", docTypes: ["PURCHASE_ORDER"], minSatang: 5_000_000, steps: [{ roleKey: role.key }, { roleKey: "MANAGER" }] },
    { id: "QT", docTypes: ["QUOTATION"], minSatang: 1_000_000, steps: [{ roleKey: "MANAGER" }] },
  ];
  const badRole = await AP.saveApprovalConfig(actor, ctx, { rules: [{ id: "X", docTypes: ["PO"], minSatang: 0, steps: [{ roleKey: "nope" }] }] });
  const dupId = await AP.saveApprovalConfig(actor, ctx, { rules: [rules[0], rules[0]] });
  const sv = await AP.saveApprovalConfig(actor, ctx, { enabled: true, rules });
  chk("A1.1", "บันทึกกฎ: บทบาทไม่มีจริง/รหัสซ้ำ = ไม่บันทึก · ถูกต้อง = เปิด + 3 กฎ", !badRole.ok && /ไม่พบบทบาท/.test(badRole.reason) && !dupId.ok && sv.ok && sv.config.enabled && sv.config.rules.length === 3, "ok", [badRole, dupId, sv.ok]);
  chk("A1.2", "เลือกกฎตามวงเงินสูงสุดที่เข้า: 4,999,999 → PO-S · 5,000,000 → PO-L · ชนิดอื่น → ไม่มี", AP.pickRule(rules, "PURCHASE_ORDER", 4_999_999).id === "PO-S" && AP.pickRule(rules, "PURCHASE_ORDER", 5_000_000).id === "PO-L" && AP.pickRule(rules, "EXPENSE", 9e9) === null, "PO-S/PO-L/null", null);

  // ═══ A2 PO ใหญ่ 2 ขั้น ═══
  const po1 = await mkPo(60_000, clerk.id);
  await exp.submitForApproval(tid, SYS, po1);
  const direct = await exp.approvePurchaseOrder(tid, SYS, po1, owner.id);
  chk("A2.1", "อนุมัติทางเดิมก่อนครบสาย = ไม่ได้ + บอกขั้นที่รอ (ข้อความระบบ ไม่ใช่กฎหมาย)", !direct.ok && /2 ขั้น/.test(direct.reason) && /รอขั้นที่ 1/.test(direct.reason), "fail", direct);
  const selfTry = await AP.decideApproval(ctx, po1, { userId: clerk.id }, "APPROVE");
  chk("A2.2", "ผู้สร้างอนุมัติของตัวเองไม่ได้", !selfTry.ok && /ผู้สร้าง/.test(selfTry.reason), "fail", selfTry);
  const wrong = await AP.decideApproval(ctx, po1, { userId: mgr.id }, "APPROVE");
  chk("A2.3", "ขั้นที่ 1 ต้องเป็นหัวหน้าจัดซื้อ — MANAGER กดก่อนไม่ได้", !wrong.ok && /ขั้นที่ 1/.test(wrong.reason), "fail", wrong);
  const s1 = await AP.decideApproval(ctx, po1, { userId: head.id }, "APPROVE");
  const poA = await prisma.accountDocument.findUnique({ where: { id: po1 } });
  chk("A2.4", "หัวหน้าจัดซื้ออนุมัติขั้น 1 → รอขั้น 2 · PO ยังรออนุมัติ", s1.ok && s1.state.nextStep === 2 && !s1.state.complete && poA.status === "AWAITING_APPROVAL", 2, [s1, poA.status]);
  const again = await AP.decideApproval(ctx, po1, { userId: head.id }, "APPROVE");
  chk("A2.5", "คนเดิมอนุมัติขั้นถัดไปไม่ได้", !again.ok, "fail", again);
  const s2 = await AP.decideApproval(ctx, po1, { userId: mgr.id }, "APPROVE");
  const poB = await prisma.accountDocument.findUnique({ where: { id: po1 } });
  const rows = await prisma.accountDocApproval.count({ where: { documentId: po1 } });
  const audits = await prisma.auditLog.count({ where: { tenantId: tid, targetId: po1, action: "account.doc.approval.approve" } });
  chk("A2.6", "MANAGER ขั้น 2 → ครบ · PO อนุมัติแล้ว (ผู้อนุมัติ = คนสุดท้าย) · แถวสาย 2 · AuditLog 2", s2.ok && s2.state.complete && s2.poApproved === true && poB.status === "APPROVED" && poB.approvedById === mgr.id && rows === 2 && audits === 2, "APPROVED", [s2, poB.status, rows, audits]);

  // ═══ A3 PO เล็ก 1 ขั้น · เจ้าของอนุมัติได้ทุกขั้น ═══
  const po2 = await mkPo(1_000, clerk.id);
  await exp.submitForApproval(tid, SYS, po2);
  const o1 = await AP.decideApproval(ctx, po2, { userId: owner.id }, "APPROVE");
  chk("A3.1", "PO 1,000 = กฎ 1 ขั้น · เจ้าของร้านอนุมัติแทนบทบาทได้ → ครบ + PO อนุมัติ", o1.ok && o1.state.rule.id === "PO-S" && o1.state.complete && (await prisma.accountDocument.findUnique({ where: { id: po2 } })).status === "APPROVED", "PO-S", o1);

  // ═══ A4 ใบเสนอราคา: ตีกลับ · ส่งใหม่ · ยอดเปลี่ยน = เริ่มใหม่ ═══
  const qt = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "QUOTATION", contactId: cust.id, vatMode: "NONE", lines: [{ description: "งาน", qty: 1, unitPrice: 2_000_000, vatRateBp: 0 }], createdById: clerk.id });
  const iq0 = await acc.issueDocument(tid, SYS, qt.id);
  chk("A4.1", "ออกใบเสนอราคา 20,000 ก่อนอนุมัติ = ไม่ได้ (ข้อความรอขั้นที่ 1)", !iq0.ok && /รอขั้นที่ 1/.test(iq0.reason), "fail", iq0);
  const rjNo = await AP.decideApproval(ctx, qt.id, { userId: mgr.id }, "REJECT");
  const rj = await AP.decideApproval(ctx, qt.id, { userId: mgr.id }, "REJECT", "ราคาสูงไป");
  const afterRj = await AP.decideApproval(ctx, qt.id, { userId: mgr.id }, "APPROVE");
  chk("A4.2", "ตีกลับต้องมีเหตุผล · ตีกลับแล้วอนุมัติต่อไม่ได้จนส่งใหม่", !rjNo.ok && rj.ok && rj.state.rejected?.note === "ราคาสูงไป" && !afterRj.ok && /ส่งอนุมัติใหม่/.test(afterRj.reason), "rejected", [rjNo, rj.state.rejected, afterRj]);
  const sub = await AP.submitApproval(ctx, qt.id, { userId: clerk.id });
  const okQ = await AP.decideApproval(ctx, qt.id, { userId: mgr.id }, "APPROVE");
  chk("A4.3", "ส่งใหม่ → MANAGER อนุมัติ → ครบ", sub.ok && !sub.state.rejected && okQ.ok && okQ.state.complete, "complete", [sub.ok, okQ.state]);
  await acc.updateDocument(tid, SYS, qt.id, { lines: [{ description: "งาน", qty: 1, unitPrice: 2_500_000, vatRateBp: 0 }] });
  const stQ = await AP.chainState(ctx, await prisma.accountDocument.findUnique({ where: { id: qt.id } }));
  const iq1 = await acc.issueDocument(tid, SYS, qt.id);
  chk("A4.4", "แก้ยอดเป็น 25,000 หลังอนุมัติ = สายเริ่มใหม่ (การอนุมัติผูกกับยอด) · ออกไม่ได้", !stQ.complete && stQ.nextStep === 1 && !iq1.ok, "reset", [stQ, iq1]);
  await AP.decideApproval(ctx, qt.id, { userId: mgr.id }, "APPROVE");
  const iq2 = await acc.issueDocument(tid, SYS, qt.id);
  chk("A4.5", "อนุมัติยอดใหม่แล้วออกได้", iq2.ok, "ok", iq2);
  const pend = await AP.pendingForUser(ctx, head.id);
  chk("A4.6", "รายการรอของฉัน: หัวหน้าจัดซื้อไม่มีงานค้าง (PO ทั้งหมดครบแล้ว)", Array.isArray(pend) && pend.length === 0, 0, pend);

  // ═══ A5 ปิดค่าตั้ง = ไม่มีผล ═══
  await AP.saveApprovalConfig(actor, ctx, { enabled: false });
  const po3 = await mkPo(70_000, clerk.id);
  await exp.submitForApproval(tid, SYS, po3);
  const ap3 = await exp.approvePurchaseOrder(tid, SYS, po3, owner.id);
  chk("A5.1", "ปิดสายอนุมัติ ⇒ กฎไม่มีผล (อนุมัติทางเดิมได้ทันที)", ap3.ok, "ok", ap3);

  // ═══ D1 รายชื่อมิติ ═══
  const badDim = await DM.saveDimensions(actor, ctx, { projects: [{ code: "P 1", name: "x" }] });
  const dupDim = await DM.saveDimensions(actor, ctx, { projects: [{ code: "P1", name: "a" }, { code: "P1", name: "b" }] });
  const sd = await DM.saveDimensions(actor, ctx, { projects: [{ code: "P1", name: "โครงการหนึ่ง" }, { code: "P2", name: "โครงการสอง" }, { code: "POLD", name: "เก่า", active: false }], costCentres: [{ code: "CC1", name: "ฝ่ายขาย" }] });
  chk("D1.1", "รหัสผิดรูป/ซ้ำ = ไม่บันทึก · บันทึก P1 P2 POLD(ปิด) + CC1", !badDim.ok && !dupDim.ok && sd.ok && sd.dimensions.projects.length === 3 && sd.dimensions.costCentres.length === 1, "ok", [badDim, dupDim, sd.ok]);

  // ═══ D2 ใบแจ้งหนี้มีมิติ ═══
  const iv = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, vatMode: "EXCLUDE", lines: [{ description: "งาน P1", qty: 1, unitPrice: 100_000, vatRateBp: 700 }, { description: "งาน P2", qty: 1, unitPrice: 50_000, vatRateBp: 700 }], createdById: owner.id });
  const ivLines = await prisma.accountDocumentLine.findMany({ where: { documentId: iv.id }, orderBy: { sortOrder: "asc" } });
  const unk = await DM.setDocumentDimensions(ctx, iv.id, { projectCode: "PX" });
  const off = await DM.setDocumentDimensions(ctx, iv.id, { projectCode: "POLD" });
  const setD = await DM.setDocumentDimensions(ctx, iv.id, { costCentreCode: "CC1", lines: [{ lineId: ivLines[0].id, projectCode: "P1" }, { lineId: ivLines[1].id, projectCode: "P2" }] }, owner.id);
  chk("D2.1", "รหัสไม่อยู่ในรายชื่อ/ปิดใช้ = ปฏิเสธ · ตั้ง CC1 + บรรทัด P1/P2 ได้", !unk.ok && /ไม่พบ/.test(unk.reason) && !off.ok && /ปิดใช้/.test(off.reason) && setD.ok, "ok", [unk, off, setD]);
  await acc.issueDocument(tid, SYS, iv.id);
  const e = await prisma.accountJournalEntry.findFirst({ where: { systemId: SYS, refType: "AccountDocument", refId: iv.id }, include: { lines: { include: { account: true } } } });
  const L = (code: string, p: string | null) => e.lines.filter((l: Any) => l.account.code === code && l.projectCode === p);
  const incP1 = L("4000", "P1").concat(L("4030", "P1")).reduce((a: number, l: Any) => a + l.credit, 0);
  const incP2 = L("4000", "P2").concat(L("4030", "P2")).reduce((a: number, l: Any) => a + l.credit, 0);
  const arLine = e.lines.find((l: Any) => l.account.code === "1100");
  chk("D2.2", "JV: รายได้ P1 100000 · P2 50000 (ทั้งคู่ CC1) · ลูกหนี้ 160500 มิติของเอกสาร (ไม่มีโครงการ · CC1)", incP1 === 100_000 && incP2 === 50_000 && arLine.debit === 160_500 && arLine.projectCode === null && arLine.costCentreCode === "CC1" && e.lines.filter((l: Any) => l.projectCode === "P1").every((l: Any) => l.costCentreCode === "CC1"), "split", e.lines.map((l: Any) => [l.account.code, l.debit, l.credit, l.projectCode, l.costCentreCode]));
  const lockD = await DM.setDocumentDimensions(ctx, iv.id, { projectCode: "P1" });
  chk("D2.3", "เอกสารที่ออกแล้ว/ลงบัญชีแล้วตั้งมิติไม่ได้ (ต้องกลับรายการแล้วออกใหม่)", !lockD.ok && /กลับรายการ/.test(lockD.reason), "fail", lockD);

  // ═══ D3 ค่าใช้จ่ายมีโครงการทั้งใบ ═══
  const ex = await exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "EXPENSE", contactId: vend.id, vatMode: "NONE", lines: [{ description: "ค่าแรง", qty: 1, unitPrice: 30_000, vatRateBp: 0, accountId: await gl.resolveMapping(ctx, "EXPENSE_DEFAULT") }, { description: "ค่าของ", qty: 1, unitPrice: 20_000, vatRateBp: 0, accountId: await gl.resolveMapping(ctx, "EXPENSE_DEFAULT") }], createdById: owner.id });
  const exId = ex.id ?? ex.docId;
  await DM.setDocumentDimensions(ctx, exId, { projectCode: "P1" });
  const iex = await exp.issueExpenseDoc(tid, SYS, exId);
  const ee = await prisma.accountJournalEntry.findFirst({ where: { systemId: SYS, refType: "AccountDocument", refId: exId }, include: { lines: true } });
  chk("D3.1", "ค่าใช้จ่าย: ทุกบรรทัด JV ได้ P1 จากเอกสาร (เดบิตรวม 50000)", iex.ok && ee.lines.every((l: Any) => l.projectCode === "P1") && ee.lines.reduce((a: number, l: Any) => a + l.debit, 0) === 50_000, "P1", ee?.lines.map((l: Any) => [l.debit, l.credit, l.projectCode]));

  // ═══ D4 งบแยกมิติ ═══
  const m = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 7);
  const by = await RP.profitLossByDimension(ctx, m, m, "project");
  const col = (c: string | null) => by.columns.find((x: Any) => x.code === c)?.core;
  const sumNet = by.columns.reduce((a: number, c: Any) => a + c.core.netProfit, 0);
  chk("D4.1", "กำไร P1 = 100000 − 50000 = 50000 · P2 = 50000 · รวมคอลัมน์ = งบทั้งสมุด", col("P1")?.netProfit === 50_000 && col("P2")?.netProfit === 50_000 && sumNet === by.total.netProfit, "50000/50000", by.columns.map((c: Any) => [c.code, c.core.netProfit, c.core.income.total, c.core.expense.total]));
  const flt = await RP.profitLoss(ctx, m, m, { dim: { projectCode: "P1" } });
  const fltCC = await RP.profitLoss(ctx, m, m, { dim: { costCentreCode: "CC1" } });
  chk("D4.2", "กรองงบ: โครงการ P1 กำไร 50000 · ศูนย์ CC1 รายได้ 150000", flt.netProfit === 50_000 && fltCC.income.total === 150_000, [50000, 150000], [flt.netProfit, fltCC.income.total]);

  // ═══ D5 ด่านฐานข้อมูล: มิติของบรรทัดที่ลงแล้วห้ามแก้ ═══
  let guard = "";
  try {
    await prisma.$transaction(async (tx: Any) => {
      await tx.$executeRawUnsafe("SET LOCAL shark.ledger_guard = 'strict'");
      await tx.$executeRawUnsafe(`UPDATE "AccountJournalLine" SET "projectCode" = 'P2' WHERE id = $1`, arLine.id);
    });
  } catch (err) {
    guard = String((err as Error).message);
  }
  chk("D5.1", "โหมดเข้ม: แก้ projectCode ของบรรทัดที่ลงแล้ว = LEDGER_GUARD", /LEDGER_GUARD/.test(guard), "LEDGER_GUARD", guard.slice(0, 200));

  // ═══ D6 กลับรายการได้มิติเดิม · JV มือมีมิติ · แปลงเอกสารพามิติไปด้วย ═══
  const iv2 = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, vatMode: "NONE", lines: [{ description: "x", qty: 1, unitPrice: 10_000, vatRateBp: 0 }], createdById: owner.id });
  await DM.setDocumentDimensions(ctx, iv2.id, { projectCode: "P2" });
  await acc.issueDocument(tid, SYS, iv2.id);
  await acc.voidDocument(tid, SYS, iv2.id, "ทดสอบมิติ");
  const es2 = await prisma.accountJournalEntry.findMany({ where: { systemId: SYS, refType: "AccountDocument", refId: iv2.id }, include: { lines: true } });
  const p2net = es2.flatMap((x: Any) => x.lines).filter((l: Any) => l.projectCode === "P2").reduce((a: number, l: Any) => a + l.debit - l.credit, 0);
  chk("D6.1", "ยกเลิกใบ P2: ใบกลับรายการได้ P2 ทุกบรรทัด · ผลสุทธิ P2 ของใบนี้ = 0", es2.length >= 2 && es2.flatMap((x: Any) => x.lines).every((l: Any) => l.projectCode === "P2") && p2net === 0, "net 0", es2.map((x: Any) => x.lines.map((l: Any) => [l.debit, l.credit, l.projectCode])));
  const cash = await gl.resolveMapping(ctx, "CASH");
  const inc = await gl.resolveMapping(ctx, "INCOME_DEFAULT");
  const mj = await gl.postManualJV(ctx, { date: new Date(), memo: "JV มิติ", lines: [{ accountId: cash, debit: 1_000, credit: 0 }, { accountId: inc, debit: 0, credit: 1_000, projectCode: "P1", costCentreCode: "CC1" }] });
  const mjl = await prisma.accountJournalLine.findMany({ where: { entryId: mj.entryId } });
  chk("D6.2", "JV มือ: บรรทัดที่ระบุมิติได้มิติ · บรรทัดอื่นว่าง", mjl.some((l: Any) => l.credit === 1_000 && l.projectCode === "P1" && l.costCentreCode === "CC1") && mjl.some((l: Any) => l.debit === 1_000 && l.projectCode === null), "P1", mjl.map((l: Any) => [l.debit, l.credit, l.projectCode]));
  const q2 = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "QUOTATION", contactId: cust.id, vatMode: "NONE", lines: [{ description: "y", qty: 1, unitPrice: 5_000, vatRateBp: 0 }] });
  await DM.setDocumentDimensions(ctx, q2.id, { projectCode: "P1", costCentreCode: "CC1" });
  await acc.issueDocument(tid, SYS, q2.id);
  const cvq = await acc.convertDocument(tid, SYS, q2.id, "INVOICE", owner.id);
  const dq = cvq.ok ? await prisma.accountDocument.findUnique({ where: { id: cvq.newId } }) : null;
  chk("D6.3", "ใบเสนอราคา → ใบแจ้งหนี้ พามิติ P1/CC1 ไปด้วย", dq?.projectCode === "P1" && dq?.costCentreCode === "CC1", "P1/CC1", [cvq, dq?.projectCode]);
} catch (e) {
  console.error(e);
  chk("X", "ไม่มี exception", false, "no throw", String(e));
} finally {
  if (!KEEP && tid) await purgeTenant(tid).catch(() => null);
  if (!KEEP) for (const u of users) await prisma.user.deleteMany({ where: { id: u } }).catch(() => null);
  const failed = cks.filter((c) => !c.ok).map((c) => c.id);
  console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, findings: failed })}`);
  await prisma.$disconnect();
  process.exit(failed.length ? 1 : 0);
}
