// QC ACC merge เลน 1 × เลน 2 (19 พ.ย. 2569) — กาวระหว่างสองเลน (ไม่มีฟีเจอร์ใหม่)
//   ① เช็กตรวจสมุดที่อ่านข้อมูลเลน 2: ฝังข้อผิด 1 จุด + ตัวควบคุมที่ "เกือบผิด" ต่อเช็ก (precision + recall)
//      FX_DOC_RATE_MISSING · GR_NO_VENDOR_INVOICE · APPROVAL_CHAIN_INCOMPLETE · MARKETPLACE_FEE_INVOICE_PENDING
//   ② ปิดเดือน: ขั้น "ปรับมูลค่าสกุลต่างประเทศ" (มีใบค้างสกุลต่างประเทศ) · ขั้น "ลงนามงวด" (มีการลงนาม/นักบัญชี) — ไม่มีข้อมูล = ไม่มีขั้น
//   ③ สรุปประจำวัน: รายการ "เตือนชำระอัตโนมัติรอบนี้" มาจาก collectionCandidates ของ T6.1 (ข้ามใบพักการตามหนี้)
// ร้านของตัวเอง "QC merge กาวสองเลน" (สร้าง/ลบเอง · KEEP=1 = เก็บไว้) · ไม่มีโมเดลจริง · ไม่มีอะไรออกจากเครื่อง
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-acc-v2-merge-glue.mts
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-acc-v2-merge-glue");
process.env.SHARK_AI_MOCK = "1";
process.env.LEKHA_OWN_AI ??= "1"; // H1 ▸ ชุดนี้ใช้โมเดลจำลองของ AI ของเราเอง ◂
for (const k of Object.keys(process.env)) if (/^(RESEND_|SHARK_BUNNY_|SHARK_AI_KEY)/.test(k)) delete process.env[k];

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
const GR: Any = await import("@/lib/modules/account/goods-receipt" as string);
const AP: Any = await import("@/lib/modules/account/approval-chain" as string);
const AC: Any = await import("@/lib/modules/account/audit-checks" as string);
const MC: Any = await import("@/lib/modules/account/month-close" as string);
const DAILY: Any = await import("@/lib/modules/account/assistant-daily" as string);
const HOLD: Any = await import("@/lib/modules/account/collection-hold" as string);
const SET: Any = await import("@/lib/core/settings" as string);
const sysSvc: Any = await import("@/lib/modules/system/service" as string);
const TENANT_NAME = "QC merge กาวสองเลน";
const DAY = 86_400_000;
const bkkYmd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(d);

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
  tid = (await prisma.tenant.create({ data: { name: TENANT_NAME, slug: `qc-mglue-${stamp}`, status: "ACTIVE", enabledModules: ["ACCOUNT"] } })).id;
  const owner = await prisma.user.create({ data: { email: `qc-mglue-${stamp}@qc.local`, name: "เจ้าของ merge" } });
  users.push(owner.id);
  await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  const actor = { role: "OWNER", userId: owner.id, unitAccess: ["*"], permissions: {} };
  const SYS = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชี merge")).id;
  const ctx = { tenantId: tid, systemId: SYS };
  await acc.saveSettings(tid, SYS, { orgName: "ร้านกาวสองเลน", vatRegistered: true, vatRateBp: 700, taxId: "0105561000777", branchCode: "00000", address: "1 ถนนทดสอบ" });
  await gl.ensureAccounting(ctx);
  const cust = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "CUSTOMER", legalType: "COMPANY", name: "ลูกค้า merge", email: "buyer-mglue@qc.local", taxId: "0105561999777", branchCode: "00000", address: "2 ถนนทดสอบ" });
  const vend = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "VENDOR", legalType: "COMPANY", name: "ผู้ขาย merge", taxId: "0105561999778", branchCode: "00000", address: "3 ถนนทดสอบ" });
  const prod = await prisma.accountProduct.create({ data: { tenantId: tid, systemId: SYS, name: "สินค้า merge", type: "GOODS", buyPrice: 10_000, qtyOnHand: 0 } });
  const now = new Date();
  const inv = async (label: string, opts: { due?: Date; issue?: Date } = {}) => {
    const d = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, ...(opts.issue ? { issueDate: opts.issue } : {}), dueDate: opts.due ?? new Date(now.getTime() + 10 * DAY), vatMode: "EXCLUDE", lines: [{ description: label, qty: 1, unitPrice: 100_000, vatRateBp: 700 }], createdById: owner.id });
    const r = await acc.issueDocument(tid, SYS, d.id);
    if (r && r.ok === false) throw new Error(`issue ${label}: ${r.reason}`);
    return d.id as string;
  };
  const expected: Record<string, string[]> = {};

  // ═══ ① FX_DOC_RATE_MISSING ═══ (ฝัง: USD ไม่มีอัตรา · ควบคุม: USD มีอัตรา+วันที่ · บาท)
  const fxBad = await inv("บริการ USD ไม่มีอัตรา");
  await prisma.accountDocument.update({ where: { id: fxBad }, data: { currency: "USD", fxRate: null, fxRateDate: null } });
  const fxOk = await inv("บริการ USD มีอัตรา");
  await prisma.accountDocument.update({ where: { id: fxOk }, data: { currency: "USD", fxRate: "35.500000", fxRateDate: now, fxRateSource: "BOT_REF", fcGrandTotal: 301_408 } });
  await inv("บริการบาท");
  expected.FX_DOC_RATE_MISSING = [fxBad];

  // ═══ ② GR_NO_VENDOR_INVOICE ═══ (ฝัง: รับ 40 วันก่อน ไม่มีใบซื้อ · ควบคุม: 40 วันก่อน มีใบซื้อ · รับวันนี้)
  const po = await exp.createPurchaseOrder({ tenantId: tid, systemId: SYS, docType: "PURCHASE_ORDER", contactId: vend.id, vatMode: "EXCLUDE", lines: [{ description: "สินค้า merge", qty: 30, unitPrice: 10_000, vatRateBp: 700, productId: prod.id }], createdById: owner.id });
  const poId = po.id ?? po.docId ?? po.doc?.id;
  await exp.submitForApproval(tid, SYS, poId);
  await exp.approvePurchaseOrder(tid, SYS, poId, owner.id);
  const poLine = (await prisma.accountDocumentLine.findFirst({ where: { documentId: poId } })).id;
  const mkGr = async (qty: number) => {
    const g = await GR.createGoodsReceiptFromPo(ctx, poId, { lines: [{ poLineId: poLine, qty }], createdById: owner.id });
    if (!g.ok) throw new Error(`GR: ${g.reason}`);
    const i = await GR.issueGoodsReceipt(ctx, g.id, { actorId: owner.id });
    if (!i.ok) throw new Error(`GR issue: ${i.reason} ${JSON.stringify(i.warnings ?? [])}`);
    return g.id as string;
  };
  const grOld = await mkGr(5);
  const grOldBilled = await mkGr(5);
  const grNew = await mkGr(5);
  const old = new Date(now.getTime() - 40 * DAY);
  await prisma.accountDocument.updateMany({ where: { id: { in: [grOld, grOldBilled] } }, data: { issueDate: old } });
  const conv = await GR.convertGoodsReceipt(ctx, grOldBilled, owner.id);
  if (!conv.ok) throw new Error(`convert: ${conv.reason}`);
  expected.GR_NO_VENDOR_INVOICE = [grOld];
  void grNew;

  // ═══ ③ APPROVAL_CHAIN_INCOMPLETE ═══ (เปิดสาย 2 ขั้นสำหรับใบแจ้งหนี้ · ฝัง: ออกแล้วแต่อนุมัติ 1/2 · ควบคุม: อนุมัติ 2/2 · ใบที่ไม่มีประวัติสาย)
  const ivHalf = await inv("ใบสายไม่ครบ");
  const ivFull = await inv("ใบสายครบ");
  const sv = await AP.saveApprovalConfig(actor, ctx, { enabled: true, rules: [{ id: "IV2", docTypes: ["INVOICE"], minSatang: 0, steps: [{ roleKey: "MANAGER" }, { roleKey: "MANAGER" }] }] });
  if (!sv.ok) throw new Error(`approval config: ${sv.reason}`);
  const gt = async (id: string) => (await prisma.accountDocument.findUnique({ where: { id }, select: { grandTotal: true } })).grandTotal as number;
  const row = async (documentId: string, step: number, action: string) => prisma.accountDocApproval.create({ data: { tenantId: tid, systemId: SYS, documentId, ruleId: "IV2", step, totalSteps: 2, action, amountSatang: await gt(documentId), actorId: owner.id } });
  await row(ivHalf, 0, "SUBMIT");
  await row(ivHalf, 1, "APPROVE");
  await row(ivFull, 0, "SUBMIT");
  await row(ivFull, 1, "APPROVE");
  await row(ivFull, 2, "APPROVE");
  expected.APPROVAL_CHAIN_INCOMPLETE = [ivHalf];

  // ═══ ④ MARKETPLACE_FEE_INVOICE_PENDING ═══ (ฝัง: ลงบัญชีแล้ว ใบกำกับรอ · ควบคุม: ลงบัญชีแล้ว ได้รับแล้ว · ร่าง ใบกำกับรอ)
  const mk = (fileName: string, status: string, fee: string) => prisma.accountMarketplaceImport.create({ data: { tenantId: tid, systemId: SYS, platform: "SHOPEE", fileName, fileHash: `${fileName}-${stamp}`, rowCount: 1, totals: { fees: 12_000 }, feeTaxInvoice: fee, status, ...(status === "POSTED" ? { postedAt: now, postDate: now } : {}) } });
  const mBad = await mk("shopee-pending.csv", "POSTED", "PENDING");
  await mk("shopee-received.csv", "POSTED", "RECEIVED");
  await mk("shopee-draft.csv", "DRAFT", "PENDING");
  expected.MARKETPLACE_FEE_INVOICE_PENDING = [mBad.id];

  const run = await AC.runAudit(ctx, { checkIds: Object.keys(expected) });
  for (const [id, keys] of Object.entries(expected)) {
    const got = (run.findings as Any[]).filter((f) => f.checkId === id).map((f) => f.key).sort();
    chk(`G1.${id}`, `${id}: เจอเฉพาะแถวที่ฝัง (ตัวควบคุมไม่ขึ้น)`, JSON.stringify(got) === JSON.stringify([...keys].sort()), keys, got);
  }
  const bad = (run.checks as Any[]).filter((c) => c.status === "TIMEOUT" || c.status === "ERROR");
  chk("G1.0", "4 เช็กรันจบ · ข้อความไทย · ลิงก์ (ตลาดออนไลน์ = ref ชนิด marketplaceImport)", bad.length === 0 && (run.findings as Any[]).every((f) => /[ก-๙]/.test(f.titleTh) && f.ref?.id) && (run.findings as Any[]).some((f) => f.ref.kind === "marketplaceImport"), "ok", bad);
  const grF = (run.findings as Any[]).find((f) => f.checkId === "GR_NO_VENDOR_INVOICE");
  chk("G1.1", "ใบรับสินค้าค้าง: ข้อเสนอแก้ = account_goods_receipt_to_purchase (goodsReceiptId) · อ้างกฎหมาย (ภาษีซื้อจากใบกำกับของผู้ขาย)", grF?.fix?.tool === "account_goods_receipt_to_purchase" && grF.fix.args.goodsReceiptId === grOld && /82\/3/.test(grF.lawTh ?? ""), "fix", grF);
  // สายปิด = เช็กสายอนุมัติไม่ตรวจ (ไม่มีกฎของร้าน = ไม่มี "ข้าม")
  await AP.saveApprovalConfig(actor, ctx, { enabled: false });
  const runOff = await AC.runAudit(ctx, { checkIds: ["APPROVAL_CHAIN_INCOMPLETE"] });
  chk("G1.2", "ปิดสายอนุมัติ → เช็กสายอนุมัติไม่เจออะไร", runOff.findings.length === 0, 0, runOff.findings.length);

  // ═══ ② ปิดเดือน ═══
  const pk = bkkYmd(now).slice(0, 7);
  const st = (m: Any, k: string) => (m.steps as Any[]).find((s) => s.key === k);
  const m1 = await MC.monthCloseStatus(ctx, pk, { base: "/x" });
  chk("M1", "ใบค้างสกุลต่างประเทศ → ขั้น FX_REVALUE ต้องทำ (ไม่มีข้อเสนออัตโนมัติ — อัตราปิดมาจากคน) · ยังไม่มีการลงนาม/นักบัญชี = ไม่มีขั้น SIGNOFF · ปิดงวดยังท้ายสุด", st(m1, "FX_REVALUE")?.state === "NEEDS_ACTION" && st(m1, "FX_REVALUE").proposals.length === 0 && !st(m1, "SIGNOFF") && (m1.steps as Any[])[m1.steps.length - 1].key === "PERIOD_LOCK" && MC.monthClosePack(m1).proposals.slice(-1)[0]?.tool === "account_close_period", "FX ต้องทำ", (m1.steps as Any[]).map((s) => [s.key, s.order, s.state]));
  await prisma.accountPeriodSignoff.create({ data: { tenantId: tid, systemId: SYS, periodKey: pk, role: "ACCOUNTANT", userId: owner.id } });
  const m2 = await MC.monthCloseStatus(ctx, pk);
  await prisma.accountPeriodSignoff.create({ data: { tenantId: tid, systemId: SYS, periodKey: pk, role: "OWNER", userId: owner.id } });
  const m3 = await MC.monthCloseStatus(ctx, pk);
  const order = (m: Any) => (m.steps as Any[]).map((s) => s.order);
  chk("M2", "นักบัญชีลงนามแล้ว → SIGNOFF ต้องทำ (รอเจ้าของ) · ครบสองฝ่าย → เรียบร้อย · ลำดับขั้นเรียงขึ้น", st(m2, "SIGNOFF")?.state === "NEEDS_ACTION" && /รอเจ้าของ/.test(st(m2, "SIGNOFF").whyTh) && st(m3, "SIGNOFF")?.state === "DONE" && order(m3).every((o: number, i: number, a: number[]) => i === 0 || a[i - 1]! < o), "DONE", [st(m2, "SIGNOFF"), order(m3)]);
  const prevPk = bkkYmd(new Date(now.getTime() - 400 * DAY)).slice(0, 7);
  const m4 = await MC.monthCloseStatus(ctx, prevPk);
  chk("M3", "งวดที่ไม่มีใบสกุลต่างประเทศ/การลงนาม (ไม่มีนักบัญชี) → ไม่มีสองขั้นนี้", !st(m4, "FX_REVALUE") && !st(m4, "SIGNOFF"), "none", (m4.steps as Any[]).map((s) => s.key));

  // ═══ ③ สรุปประจำวัน ← collectionCandidates ═══
  const dueSoon = await inv("ใบเตือนอัตโนมัติ", { due: new Date(now.getTime() + 3 * DAY) });
  const dueHeld = await inv("ใบพักการตามหนี้", { due: new Date(now.getTime() + 3 * DAY) });
  const h = await HOLD.setCollectionHold(ctx, dueHeld, { hold: true, reason: "ลูกค้าโต้แย้งยอด", actorId: owner.id });
  const dg0 = await DAILY.dailyDigest(ctx, { asOf: now });
  await SET.setSettings(actor, { tenantId: tid }, [
    { key: "account.reminders.enabled", scope: "ACCOUNT_BOOK", scopeId: SYS, value: true },
    { key: "account.reminders.offsets", scope: "ACCOUNT_BOOK", scopeId: SYS, value: [-3, 1, 7] },
  ]);
  const dg1 = await DAILY.dailyDigest(ctx, { asOf: now });
  const it0 = (dg0.items as Any[]).find((i) => i.key === "auto-reminders");
  const it1 = (dg1.items as Any[]).find((i) => i.key === "auto-reminders");
  const noOf = async (id: string) => (await prisma.accountDocument.findUnique({ where: { id }, select: { docNo: true } })).docNo as string;
  const [noSoon, noHeld] = [await noOf(dueSoon), await noOf(dueHeld)];
  chk("D1", "เตือนอัตโนมัติปิด = ไม่มีรายการ · เปิด = \"เตือนชำระอัตโนมัติรอบนี้ 1 ใบ\" (ใบ D-3) · ใบพักการตามหนี้ไม่นับ", h.ok && !it0 && it1?.count === 1 && it1.detailTh.includes(noSoon) && it1.detailTh.includes("D-3") && !it1.detailTh.includes(noHeld), `1 ใบ ${noSoon}`, it1 ?? null);
} catch (e) {
  chk("CRASH", "จบ", false, "จบ", e instanceof Error ? (e.stack ?? e.message).slice(0, 900) : String(e));
} finally {
  if (!KEEP && tid) {
    try {
      await purgeTenant(tid);
      await prisma.user.deleteMany({ where: { id: { in: users } } });
    } catch {}
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== QC ACC merge กาวสองเลน =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length > 0 ? 1 : 0);
