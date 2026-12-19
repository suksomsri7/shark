// QC ACC T6 Job 0 (เลน 2 · T6b) — แก้หน้าจอจากการตรวจของผู้คุม: บล็อกหน้าเอกสารแสดงเมื่อเกี่ยวข้อง+พับ · ปุ่มอนุมัติชุดเดียว · เจ้าของคนเดียวอนุมัติแทน ·
//   ใบพิมพ์อังกฤษ (เหตุผลใบลด/เพิ่มหนี้) · คอลัมน์รายการใบรับสินค้า · ราคาสกุลต่างประเทศอ้างอิงบนใบพิมพ์ (ค่าตั้งต่อแม่แบบ)
// ร้านของตัวเอง "QC T6 Job0" · รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-acc-v2-t6b-ux.mts
//
// เฉลยมือ:
//   ร้านเจ้าของคนเดียว · กฎ PO ≥ 0 บาท 2 ขั้น (บทบาท "ผู้อนุมัติ" ที่ไม่มีคน) ⇒ บันทึกได้ + คำเตือน "2 ขั้น แต่มีผู้อนุมัติได้ 1 คน"
//     PO ที่เจ้าของสร้าง: ขั้น 1 = "เจ้าของอนุมัติแทนขั้นที่ 1" · ขั้น 2 = "เจ้าของอนุมัติแทนขั้นที่ 2" ⇒ ครบ ⇒ PO อนุมัติ
//   ร้านที่มีผู้อนุมัติ 2 คน (เจ้าของ + พนักงานในบทบาท) ⇒ ไม่มีคำเตือน · เจ้าของอนุมัติขั้น 1 แล้วขั้น 2 ซ้ำไม่ได้
//   ใบลดหนี้ เหตุผล CN_SERVICE_DEFECT + "ล่าช้า" ⇒ ใบภาษาอังกฤษ "Defective service / service not as specified — ล่าช้า"
//   ใบแจ้งหนี้ USD: 2 × 100.00 USD @ 35 ⇒ ราคา/หน่วย 3,500.00 บาท · คอลัมน์อ้างอิง "100.00 USD" · ปิดค่าตั้งของแม่แบบ STANDARD ⇒ ไม่มีคอลัมน์
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-acc-v2-t6b-ux");
for (const k of Object.keys(process.env)) if (/^(RESEND_|SHARK_BUNNY_|SHARK_AI_KEY)/.test(k)) delete process.env[k];
import { readFileSync } from "node:fs";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, exp: unknown, act: unknown) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${JSON.stringify(exp)} | act ${JSON.stringify(act)?.slice(0, 700)}`}`);
};
const { prisma } = (await import("@/lib/core/db" as string)) as Any;
const acc: Any = await import("@/lib/modules/account/service" as string);
const exp: Any = await import("@/lib/modules/account/expense" as string);
const gl: Any = await import("@/lib/modules/account/gl" as string);
const AP: Any = await import("@/lib/modules/account/approval-chain" as string);
const PS: Any = await import("@/lib/modules/account/permissions-service" as string);
const PV: Any = await import("@/lib/modules/account/print-view" as string);
const FX: Any = await import("@/lib/modules/account/fx" as string);
const PA: Any = await import("@/lib/modules/account/print-assets" as string);
const SET: Any = await import("@/lib/core/settings" as string);
const sysSvc: Any = await import("@/lib/modules/system/service" as string);
const TENANT = "QC T6 Job0";
const src = (p: string) => readFileSync(p, "utf8");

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

const tids: string[] = [];
const users: string[] = [];
async function shop(suffix: string) {
  const stamp = `${Date.now().toString(36)}${suffix}`;
  const tid = (await prisma.tenant.create({ data: { name: TENANT, slug: `qc-t6j0-${stamp}`, status: "ACTIVE", enabledModules: ["ACCOUNT"] } })).id;
  tids.push(tid);
  const owner = await prisma.user.create({ data: { email: `qc-t6j0-${stamp}@qc.local`, name: "เจ้าของ Job0" } });
  users.push(owner.id);
  await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  const SYS = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชี Job0")).id;
  await acc.saveSettings(tid, SYS, { orgName: "ร้าน Job0", vatRegistered: true, vatRateBp: 700, taxId: "0105561000600", branchCode: "00000", address: "1 ถนนทดสอบ" });
  await gl.ensureAccounting({ tenantId: tid, systemId: SYS });
  return { tid, SYS, ctx: { tenantId: tid, systemId: SYS }, owner, actor: { role: "OWNER", userId: owner.id, unitAccess: ["*"], permissions: {} } };
}

try {
  for (const old of await prisma.tenant.findMany({ where: { name: TENANT }, select: { id: true } })) await purgeTenant(old.id);

  // ── J3 เจ้าของคนเดียว ──
  const s1 = await shop("a");
  const role = await PS.addRole(s1.ctx, "ผู้อนุมัติ", { expense: { view: true, approve: true } }, null);
  const rule = { id: "PO2", docTypes: ["PURCHASE_ORDER"], minSatang: 0, steps: [{ roleKey: role.key }, { roleKey: role.key }], allowSelf: false };
  const sv = await AP.saveApprovalConfig(s1.actor, s1.ctx, { enabled: true, rules: [rule] });
  chk("J3.1", "บันทึกกฎที่ผู้อนุมัติไม่พอ = บันทึกได้ + คำเตือน (2 ขั้น · มี 1 คน) · REST บอก unsatisfiable", sv.ok && /กฎ PO2 มี 2 ขั้น แต่ร้านมีผู้อนุมัติได้ 1 คน/.test(sv.warning ?? "") && sv.unsatisfiable[0]?.approvers === 1, "warn", sv);
  const vend = await acc.createContact({ tenantId: s1.tid, systemId: s1.SYS, kind: "VENDOR", legalType: "COMPANY", name: "ผู้ขาย", taxId: "0105561999600", branchCode: "00000", address: "x" });
  const po = await exp.createPurchaseOrder({ tenantId: s1.tid, systemId: s1.SYS, docType: "PURCHASE_ORDER", contactId: vend.id, vatMode: "EXCLUDE", lines: [{ description: "ของ", qty: 1, unitPrice: 10_000, vatRateBp: 700 }], createdById: s1.owner.id });
  await exp.submitForApproval(s1.tid, s1.SYS, po.id);
  const d1 = await AP.decideApproval(s1.ctx, po.id, { userId: s1.owner.id }, "APPROVE");
  const d2 = await AP.decideApproval(s1.ctx, po.id, { userId: s1.owner.id }, "APPROVE");
  const rows = await prisma.accountDocApproval.findMany({ where: { documentId: po.id, action: "APPROVE" }, orderBy: { createdAt: "asc" } });
  const poRow = await prisma.accountDocument.findFirst({ where: { id: po.id }, select: { status: true } });
  chk("J3.2", "เจ้าของ (ผู้สร้าง) อนุมัติแทนทั้ง 2 ขั้น · บันทึกว่าแทน · PO อนุมัติ", d1.ok && d2.ok && d2.state.complete && d2.poApproved === true && rows.map((r: Any) => r.note).join("|") === "เจ้าของอนุมัติแทนขั้นที่ 1|เจ้าของอนุมัติแทนขั้นที่ 2" && poRow.status === "APPROVED" && d2.state.steps.every((s: Any) => s.ownerOverride === true), "override", { d1, rows: rows.map((r: Any) => r.note), poRow });
  const aud = await prisma.auditLog.findMany({ where: { tenantId: s1.tid, action: "account.doc.approval.approve" } });
  chk("J3.3", "AuditLog ระบุ ownerOverride", aud.length === 2 && aud.every((a: Any) => a.after?.ownerOverride === true), 2, aud.map((a: Any) => a.after));

  // ── J3b ร้านมีผู้อนุมัติพอ ──
  const s2 = await shop("b");
  const role2 = await PS.addRole(s2.ctx, "ผู้อนุมัติ", { expense: { view: true, approve: true } }, null);
  const staff = await prisma.user.create({ data: { email: `qc-t6j0-staff-${Date.now().toString(36)}@qc.local`, name: "พนักงานอนุมัติ" } });
  users.push(staff.id);
  const sm = await prisma.membership.create({ data: { userId: staff.id, tenantId: s2.tid, role: "STAFF", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  await PS.assignRole(s2.ctx, s2.owner.id, sm.id, role2.key);
  // ผู้สร้าง PO = พนักงานคนที่สามที่ไม่อยู่ในบทบาท ⇒ ผู้อนุมัติได้ = เจ้าของ + พนักงานในบทบาท = 2 (พอสำหรับ 2 ขั้น)
  const clerk = await prisma.user.create({ data: { email: `qc-t6j0-clerk-${Date.now().toString(36)}@qc.local`, name: "พนักงานจัดซื้อ" } });
  users.push(clerk.id);
  await prisma.membership.create({ data: { userId: clerk.id, tenantId: s2.tid, role: "STAFF", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  const sv2 = await AP.saveApprovalConfig(s2.actor, s2.ctx, { enabled: true, rules: [{ ...rule, steps: [{ roleKey: role2.key }, { roleKey: role2.key }] }] });
  const vend2 = await acc.createContact({ tenantId: s2.tid, systemId: s2.SYS, kind: "VENDOR", legalType: "COMPANY", name: "ผู้ขาย", taxId: "0105561999601", branchCode: "00000", address: "x" });
  const po2 = await exp.createPurchaseOrder({ tenantId: s2.tid, systemId: s2.SYS, docType: "PURCHASE_ORDER", contactId: vend2.id, vatMode: "EXCLUDE", lines: [{ description: "ของ", qty: 1, unitPrice: 10_000, vatRateBp: 700 }], createdById: clerk.id });
  await exp.submitForApproval(s2.tid, s2.SYS, po2.id);
  const e1 = await AP.decideApproval(s2.ctx, po2.id, { userId: s2.owner.id }, "APPROVE");
  const e2 = await AP.decideApproval(s2.ctx, po2.id, { userId: s2.owner.id }, "APPROVE");
  chk("J3.4", "มีผู้อนุมัติ 2 คน = ไม่เตือน · เจ้าของอนุมัติขั้น 1 ได้ · ขั้น 2 ซ้ำคนเดิมไม่ได้ (ไม่ใช่กรณีแทน)", sv2.ok && sv2.warning === null && e1.ok && !e2.ok && /ขั้นถัดไปต้องเป็นผู้อนุมัติคนอื่น/.test(e2.reason), "no override", { w: sv2.warning, e2 });

  // ── J2 ปุ่มอนุมัติชุดเดียว (โครงสร้างจอ) ──
  const panel = src("src/components/account-v2/T6DocPanel.tsx");
  const detail = src("src/components/account-v2/DocDetailPage.tsx");
  chk("J2.1", "บล็อกสายอนุมัติไม่มีปุ่ม (แสดงขั้นอย่างเดียว) · หัวเอกสาร: อนุมัติขั้นที่ n จาก N · ไม่อนุมัติขั้นที่ n · ส่งอนุมัติใหม่", !/t6-approval-approve|t6-approval-reject|t6-approval-submit/.test(panel) && detail.includes('data-testid="chain-approve"') && detail.includes('testId="chain-reject"') && detail.includes('data-testid="chain-resubmit"'), "one set", "");
  chk("J2.2", "PO ที่มีสายอนุมัติ: ไม่แสดงปุ่ม 'ไม่อนุมัติ' เดิมซ้ำกับปุ่มของสาย", /isPO && data\.status === "AWAITING_APPROVAL" && !\(chainOpen && chain && !chain\.rejected\)/.test(detail), "guarded", "");

  // ── J1 บล็อกพับ + แสดงเมื่อเกี่ยวข้อง ──
  chk("J1.1", "บล็อกหน้าเอกสาร = <details> พับเป็นค่าเริ่ม + สรุปหนึ่งบรรทัด · ไม่มีบล็อก 'รูปแบบใบพิมพ์' บนหน้า (อยู่ในเมนูพิมพ์)", /function Fold\(/.test(panel) && /<details /.test(panel) && !panel.includes("รูปแบบใบพิมพ์ของเอกสารนี้") && src("src/components/account-v2/PrintMenu.tsx").includes("รูปแบบใบพิมพ์ของเอกสารนี้"), "fold", "");
  chk("J1.2", "สกุลเงิน: แสดงเมื่อเอกสารมีสกุล หรือร่างของร้านที่ใช้สกุลต่างประเทศ · มิติ: แสดงเมื่อร้านตั้งโครงการ/ศูนย์ต้นทุน", panel.includes("(doc.currency || (draft && fxOn))") && panel.includes("{hasDims && ("), "conditions", "");
  const fx0 = await FX.fxConfigured(s1.ctx);
  await SET.setSettings(s1.actor, { tenantId: s1.tid }, [{ key: "account.fx.rateSource", scope: "ACCOUNT_BOOK", scopeId: s1.SYS, value: "BANK_BUY" }, { key: "account.fx.bankName", scope: "ACCOUNT_BOOK", scopeId: s1.SYS, value: "ธนาคาร ก" }]);
  const fx1 = await FX.fxConfigured(s1.ctx);
  chk("J1.3", "ร้านใหม่ = ยังไม่ใช้สกุลต่างประเทศ · ตั้งแหล่งอัตรา = ใช้แล้ว", fx0 === false && fx1 === true, "false/true", { fx0, fx1 });

  // ── J4 ใบพิมพ์อังกฤษ: เหตุผลใบลดหนี้ ──
  const cust = await acc.createContact({ tenantId: s1.tid, systemId: s1.SYS, kind: "CUSTOMER", legalType: "COMPANY", name: "Buyer Co", taxId: "0105561999602", branchCode: "00000", address: "y" });
  const cn = await acc.createDocument({ tenantId: s1.tid, systemId: s1.SYS, docType: "CREDIT_NOTE", contactId: cust.id, vatMode: "EXCLUDE", adjustReasonCode: "CN_SERVICE_DEFECT", adjustReason: "บริการบกพร่อง / ไม่ตรงตามข้อกำหนด — ล่าช้า", lines: [{ description: "ลดหนี้", qty: 1, unitPrice: 1_000, vatRateBp: 700 }] });
  const pEn = await PV.loadPrintView(s1.tid, s1.SYS, cn.id, { language: "EN" });
  const pTh = await PV.loadPrintView(s1.tid, s1.SYS, cn.id, { language: "TH" });
  chk("J4.1", "ใบลดหนี้ภาษาอังกฤษ: ป้ายเหตุผลอังกฤษ + ข้อความที่ร้านพิมพ์คงเดิม · ไทยคงเดิม", pEn.view.adjust?.reasonText === "Defective service / service not as specified — ล่าช้า" && pTh.view.adjust?.reasonText === "บริการบกพร่อง / ไม่ตรงตามข้อกำหนด — ล่าช้า", "EN", { en: pEn.view.adjust?.reasonText, th: pTh.view.adjust?.reasonText });
  const expPage = src("src/lib/modules/account/expense-page.tsx");
  const grCase = expPage.slice(expPage.indexOf('case "GOODS_RECEIPT"'), expPage.indexOf('case "GOODS_RECEIPT"') + 300);
  chk("J4.2", "รายการใบรับสินค้า: วันที่รับ · มูลค่าตามใบสั่งซื้อ · ไม่มีกำหนดชำระ/มูลค่าที่ต้องชำระ", grCase.includes("วันที่รับ") && grCase.includes("มูลค่าตามใบสั่งซื้อ") && !grCase.includes("dueDateExpenseCol") && !grCase.includes("payableCol"), "cols", grCase);

  // ── J5 ราคาสกุลต่างประเทศอ้างอิง ──
  const iv = await acc.createDocument({ tenantId: s1.tid, systemId: s1.SYS, docType: "INVOICE", contactId: cust.id, vatMode: "EXCLUDE", lines: [{ description: "Service", qty: 2, unitPrice: 10_000, vatRateBp: 700 }] });
  const fxr = await FX.applyDocFx(s1.ctx, iv.id, { currency: "USD", rate: "35", rateDate: null, rateSource: "BOT_REF", rateBank: null });
  const p1 = await PV.loadPrintView(s1.tid, s1.SYS, iv.id, { template: "STANDARD", language: "TH" });
  chk("J5.1", "บรรทัดเป็นบาท 3,500.00 · คอลัมน์อ้างอิง 100.00 USD (ค่าเริ่มเปิด)", fxr.ok && p1.view.lines[0].unitPrice === "3,500.00" && p1.view.lines[0].fcUnitPrice === "100.00 USD", "ref col", p1.view.lines[0]);
  const off = await PA.savePrintTemplates(s1.ctx, { fxRefByTemplate: { STANDARD: false } });
  const p2 = await PV.loadPrintView(s1.tid, s1.SYS, iv.id, { template: "STANDARD", language: "TH" });
  const p3 = await PV.loadPrintView(s1.tid, s1.SYS, iv.id, { template: "COMPACT", language: "TH" });
  chk("J5.2", "ปิดเฉพาะแม่แบบ STANDARD = ไม่มีคอลัมน์ · COMPACT ยังมี · เอกสารบาทไม่มีคอลัมน์", off.ok && p2.view.lines[0].fcUnitPrice === null && p3.view.lines[0].fcUnitPrice === "100.00 USD", "per template", { p2: p2.view.lines[0].fcUnitPrice, p3: p3.view.lines[0].fcUnitPrice });
  const bad = await PA.savePrintTemplates(s1.ctx, { fxRefByTemplate: { FANCY: true } });
  chk("J5.3", "แม่แบบไม่รู้จัก = ปฏิเสธ", bad.ok === false, false, bad);
} catch (e) {
  chk("CRASH", "รันจบไม่ล้ม", false, "no crash", e instanceof Error ? `${e.message} ${e.stack}` : String(e));
} finally {
  for (const t of tids) await purgeTenant(t);
  if (users.length) await prisma.user.deleteMany({ where: { id: { in: users } } }).catch(() => undefined);
}
const failed = cks.filter((c) => !c.ok);
console.log(`\n===== QC T6 Job0: ผ่าน ${cks.length - failed.length}/${cks.length} =====`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, findings: failed.map((c) => c.id) })}`);
await prisma.$disconnect();
process.exit(failed.length ? 1 : 0);
