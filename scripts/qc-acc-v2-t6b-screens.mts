// QC ACC T6b (เลน 2) — ดูจอจริง + คลิกทุกปุ่มใหม่ของ T6.1 T6.3 T6.4 T6.8 T6.9 + Job 0 (puppeteer-core + Chrome · deviceScaleFactor 1) · ภาพ .qc-shots/acc-v2/t6b/
// ร้านทดสอบของตัวเอง ("QC T6b จอ" สร้าง/ลบเอง · KEEP=1 เก็บไว้) · ต้องมีเซิร์ฟเวอร์ที่ QC_BASE (ปริยาย http://127.0.0.1:3217) — ไม่มี = ข้าม
// 🔴 ไม่มีอะไรออกจากเครื่อง: เซิร์ฟเวอร์ QC ไม่มีกุญแจส่งอีเมล/ที่เก็บไฟล์ · ช่องทางส่ง = ตัวจับ (นอก production) · คำเชิญนักบัญชี = ไม่ส่ง SMS
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-acc-v2-t6b-screens.mts
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-acc-v2-t6b-screens");
for (const k of Object.keys(process.env)) if (/^(RESEND_|SHARK_BUNNY_|SHARK_AI_KEY)/.test(k)) delete process.env[k];
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, exp: unknown, act: unknown) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${JSON.stringify(exp)} | act ${JSON.stringify(act)?.slice(0, 500)}`}`);
};
const BASE = process.env.QC_BASE ?? "http://127.0.0.1:3217";
const OUT = ".qc-shots/acc-v2/t6b"; // ACC merge ▸ เดิมชี้ทรีของเลน 2 (เขียนข้ามทรี) — ใช้ทรีที่รัน ◂
mkdirSync(OUT, { recursive: true });
const KEEP = process.env.KEEP === "1";
const { prisma } = (await import("@/lib/core/db" as string)) as Any;
const alive = await fetch(`${BASE}/login`).then((r) => r.ok).catch(() => false);
if (!alive) {
  console.log(`⏭️  ไม่มีเซิร์ฟเวอร์ที่ ${BASE} — ข้าม`);
  console.log(`JSON_SUMMARY ${JSON.stringify({ total: 0, passed: 0, findings: [], skipped: true })}`);
  await prisma.$disconnect();
  process.exit(0);
}
const acc: Any = await import("@/lib/modules/account/service" as string);
const exp: Any = await import("@/lib/modules/account/expense" as string);
const gl: Any = await import("@/lib/modules/account/gl" as string);
const FX: Any = await import("@/lib/modules/account/fx" as string);
const APC: Any = await import("@/lib/modules/account/approval-chain" as string);
const PS: Any = await import("@/lib/modules/account/permissions-service" as string);
const CFG: Any = await import("@/lib/modules/account/doc-editor-config" as string);
const RC: Any = await import("@/lib/modules/account/reconcile" as string);
const MK: Any = await import("@/lib/modules/account/marketplace" as string);
const sysSvc: Any = await import("@/lib/modules/system/service" as string);
const finance: Any = await import("@/lib/modules/account/finance" as string);
const TENANT_NAME = "QC T6b จอ";
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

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
const pptr = await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string);
const browser = await pptr.default.launch({ executablePath: "/usr/bin/chromium-browser", args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=/tmp/chr-t6b-${process.pid}`] });
type Pg = Awaited<ReturnType<typeof browser.newPage>>;
const shots: string[] = [];
try {
  for (const old of await prisma.tenant.findMany({ where: { name: TENANT_NAME }, select: { id: true } })) await purgeTenant(old.id);
  const stamp = Date.now().toString(36);
  tid = (await prisma.tenant.create({ data: { name: TENANT_NAME, slug: `qc-t6b-scr-${stamp}`, status: "ACTIVE", enabledModules: ["ACCOUNT"] } })).id;
  const owner = await prisma.user.create({ data: { email: `qc-t6b-scr-${stamp}@qc.local`, name: "เจ้าของ จอ T6b" } });
  users.push(owner.id);
  await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  const actor = { role: "OWNER", userId: owner.id, unitAccess: ["*"], permissions: {} };
  const SYS = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชี จอ T6b")).id;
  const ctx = { tenantId: tid, systemId: SYS };
  await acc.saveSettings(tid, SYS, { orgName: "ร้านดำน้ำทดสอบ T6b", orgNameEn: "Test Dive T6b Co., Ltd.", vatRegistered: true, vatRateBp: 700, taxId: "0105561000688", branchCode: "00000", address: "99 ถนนราไวย์ ภูเก็ต 83130" });
  await gl.ensureAccounting(ctx);
  const bankA = await finance.createFinanceAccount({ tenantId: tid, systemId: SYS, type: "BANK", name: "กสิกร ออมทรัพย์", bankName: "กสิกรไทย", accountNo: "111-1-11111-1" });
  const cust = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "CUSTOMER", legalType: "COMPANY", name: "Ocean Travel Co., Ltd.", email: "ocean-t6b@qc.local", taxId: "0105561999688", branchCode: "00000", address: "1 Beach Rd" });
  const vend = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "VENDOR", legalType: "COMPANY", name: "บริษัท อุปกรณ์ จำกัด", taxId: "0105561999687", branchCode: "00000", address: "5 ถนนเทพกระษัตรี" });
  const base = `/app/sys/${SYS}/account`;
  const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const pk = today.slice(0, 7);
  const dueSoon = new Date(Date.now() + 3 * 86_400_000);
  const ivOpen = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, dueDate: dueSoon, vatMode: "EXCLUDE", lines: [{ description: "Similan liveaboard 4D3N", qty: 2, unitPrice: 85_000, vatRateBp: 700 }], createdById: owner.id });
  await acc.issueDocument(tid, SYS, ivOpen.id);
  const ivDraft = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, vatMode: "EXCLUDE", lines: [{ description: "Draft trip", qty: 1, unitPrice: 30_000, vatRateBp: 700 }], createdById: owner.id });
  const ivFx = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "TAX_INVOICE", contactId: cust.id, vatMode: "EXCLUDE", lines: [{ description: "Phi Phi day trip", qty: 4, unitPrice: 9_500, vatRateBp: 700 }], createdById: owner.id });
  await FX.applyDocFx(ctx, ivFx.id, { currency: "USD", rate: "35", rateDate: today });
  await acc.issueDocument(tid, SYS, ivFx.id);
  const cn = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "CREDIT_NOTE", contactId: cust.id, vatMode: "EXCLUDE", adjustReasonCode: "CN_SERVICE_DEFECT", adjustReason: "บริการบกพร่อง / ไม่ตรงตามข้อกำหนด", lines: [{ description: "Refund dive", qty: 1, unitPrice: 5_000, vatRateBp: 700 }], createdById: owner.id });
  await prisma.accountDocument.update({ where: { id: cn.id }, data: { printLanguage: "EN" } });
  // ร้านเจ้าของคนเดียว + กฎ 2 ขั้น ⇒ เจ้าของอนุมัติแทน
  const role = await PS.addRole(ctx, "ผู้อนุมัติ", { expense: { view: true, approve: true } }, null);
  await APC.saveApprovalConfig(actor, ctx, { enabled: true, rules: [{ id: "PO-2", docTypes: ["PURCHASE_ORDER"], minSatang: 0, steps: [{ roleKey: role.key }, { roleKey: role.key }] }] });
  const po = await exp.createPurchaseOrder({ tenantId: tid, systemId: SYS, docType: "PURCHASE_ORDER", contactId: vend.id, vatMode: "EXCLUDE", lines: [{ description: "BCD รุ่น A", qty: 2, unitPrice: 800_000, vatRateBp: 700 }], createdById: owner.id });
  await exp.submitForApproval(tid, SYS, po.id);
  // statement + ข้อเสนอ
  await acc.recordPayment(tid, SYS, ivOpen.id, { amount: 50_000, paidAt: new Date(), channel: "TRANSFER", financeAccountId: bankA.id });
  const dmy = today.split("-").reverse().join("/");
  const ivNo = (await prisma.accountDocument.findFirst({ where: { id: ivOpen.id }, select: { docNo: true } })).docNo;
  const STMT = ["Txn Date,Details,Withdraw,Deposit", `${dmy},TRANSFER FROM OCEAN TRAVEL,,500.00`, `${dmy},ค่าธรรมเนียมโอน,25.00,`, `${dmy},โอนจาก Ocean ${ivNo},,1319.00`].join("\n");
  await RC.saveMapping(ctx, bankA.id, { date: "Txn Date", description: "Details", debit: "Withdraw", credit: "Deposit" }, owner.id);
  const imp = await RC.importStatement(ctx, { financeId: bankA.id, periodKey: pk, source: "GENERIC", fileName: "kbank.csv", text: STMT, userId: owner.id, useMapping: true });
  writeFileSync("/tmp/t6b-stmt.csv", STMT);
  writeFileSync("/tmp/t6b-shopee.csv", ["Order ID,Order Date,Item Price,Commission Fee,Payout", `S1,${dmy},"1,070.00",53.50,1016.50`, `S2,${dmy},535.00,26.75,508.25`].join("\n"));
  // ── session ──
  const mint = async (userId: string) => {
    const token = "t6bscr" + Math.random().toString(36).slice(2) + Date.now().toString(36);
    const ttl = new Date(Date.now() + 3600_000);
    await prisma.session.create({ data: { userId, tokenHash: sha256(token), userAgent: "qc-t6b-screens", idleExpiresAt: ttl, expiresAt: ttl } });
    return token;
  };
  const host = new URL(BASE).hostname;
  const pageAs = async (userId: string, vp: { width: number; height: number }) => {
    const bc = await ((browser as Any).createBrowserContext ?? (browser as Any).createIncognitoBrowserContext).call(browser);
    const p = await bc.newPage();
    await p.evaluateOnNewDocument("window.__name = window.__name || ((f) => f);");
    await p.setViewport({ ...vp, deviceScaleFactor: 1 });
    await p.setCookie({ name: "shark_session", value: await mint(userId), domain: host, path: "/" }, { name: "shark_tenant", value: tid, domain: host, path: "/" });
    return p;
  };
  const DESK = { width: 1280, height: 900 };
  const MOB = { width: 390, height: 844 };
  const go = async (p: Pg, path: string) => p.goto(`${BASE}${path}`, { waitUntil: "networkidle0", timeout: 60_000 });
  const shot = async (p: Pg, name: string) => {
    const f = `${OUT}/${name}.png`;
    await p.screenshot({ path: f, fullPage: true });
    shots.push(f);
  };
  const has = (p: Pg, sel: string) => p.evaluate((s: string) => !!document.querySelector(s), sel);
  const bodyText = (p: Pg) => p.evaluate(() => document.body.innerText);
  const click = (p: Pg, sel: string) => p.evaluate((s: string) => (document.querySelector(s) as HTMLElement)?.click(), sel);
  const submit = async (p: Pg, sel: string) => {
    await Promise.all([p.waitForNavigation({ waitUntil: "networkidle0", timeout: 60_000 }).catch(() => null), click(p, sel)]);
  };
  const setVal = (p: Pg, sel: string, v: string) => p.evaluate((s: string, val: string) => {
    const el = document.querySelector(s) as HTMLInputElement | HTMLSelectElement | null;
    if (!el) return false;
    el.value = val;
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }, sel, v);
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const det = (docType: string, id: string) => CFG.editorDetailPath(base, docType, id);
  const pdfShot = async (p: Pg, path: string, name: string) => {
    await go(p, path);
    const pdf = `${OUT}/${name}.pdf`;
    await p.pdf({ path: pdf, format: "A4", printBackground: true });
    execFileSync("pdftoppm", ["-png", "-r", "80", "-f", "1", "-l", "1", pdf, `${OUT}/${name}`]);
    shots.push(`${OUT}/${name}-1.png`);
  };
  // เลือกไฟล์ให้ช่อง <input type=file> ของคอมโพเนนต์ React: ใส่ไฟล์ผ่าน DataTransfer แล้วยิง change (onChange ของ React อ่านไฟล์เอง)
  const pickFile = (p: Pg, sel: string, name: string, text: string) => p.evaluate((s: string, n: string, t: string) => {
    const el = document.querySelector(s) as HTMLInputElement | null;
    if (!el) return -1;
    const dt = new DataTransfer();
    dt.items.add(new File([t], n, { type: "text/csv" }));
    el.files = dt.files;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return el.files.length;
  }, sel, name, text);
  const D = await pageAs(owner.id, DESK);

  // ═══ J0 หน้าเอกสาร (บล็อกพับ) ═══
  await go(D, det("INVOICE", ivDraft.id));
  await shot(D, "d-doc-draft-baht");
  const fxFold = await D.evaluate(() => (document.querySelector("[data-testid=t6-fx]") as HTMLDetailsElement | null)?.open ?? null);
  chk("J0.1", "ร่างเงินบาท (ร้านนี้ใช้สกุลต่างประเทศแล้ว): บล็อกสกุลเงินพับไว้ · ไม่มีบล็อกมิติ (ร้านไม่มีโครงการ) · ไม่มีบล็อกแม่แบบพิมพ์บนหน้า", fxFold === false && !(await has(D, "[data-testid=t6-dims]")) && !(await bodyText(D)).includes("รูปแบบใบพิมพ์ของเอกสารนี้"), "folded/hidden", fxFold);
  await go(D, det("TAX_INVOICE", ivFx.id));
  await shot(D, "d-doc-fx-issued");
  const fxOpen = await D.evaluate(() => (document.querySelector("[data-testid=t6-fx]") as HTMLDetailsElement | null)?.open ?? null);
  chk("J0.2", "เอกสาร USD: บล็อกสกุลเงินพับไว้ + สรุปหนึ่งบรรทัด (USD @ 35)", fxOpen === false && /USD @ 35/.test(await D.evaluate(() => (document.querySelector("[data-testid=t6-fx-summary]") as HTMLElement)?.innerText ?? "")), "folded", fxOpen);
  // เมนูพิมพ์ › รูปแบบใบพิมพ์
  await click(D, "[data-testid=doc-print-menu]");
  await wait(300);
  await click(D, "[data-testid=doc-print-style]");
  await D.waitForSelector("[data-testid=t6-print-template]", { timeout: 10_000 });
  await shot(D, "d-doc-print-style-modal");
  await D.select("[data-testid=t6-print-language]", "EN");
  await submit(D, "[data-testid=t6-print-save]");
  chk("J0.3", "เมนูพิมพ์ › รูปแบบใบพิมพ์… บันทึกภาษาอังกฤษได้", (await prisma.accountDocument.findFirst({ where: { id: ivFx.id } })).printLanguage === "EN", "EN", null);
  await pdfShot(D, `${base}/print/${ivFx.id}`, "p-fx-tax-invoice-en");
  await pdfShot(D, `${base}/print/${cn.id}`, "p-credit-note-en");
  await go(D, `${base}/print/${ivFx.id}`);
  chk("J0.4", "ใบกำกับ USD: คอลัมน์ราคา/หน่วย USD (อ้างอิง) · ราคาบาท", await has(D, "[data-testid=print-col-fc-unit]"), "col", null);
  await go(D, `${base}/print/${cn.id}`);
  chk("J0.5", "ใบลดหนี้อังกฤษ: เหตุผลเป็นอังกฤษ", /Defective service \/ service not as specified/.test(await bodyText(D)), "EN reason", (await bodyText(D)).slice(0, 300));

  // ═══ J0 PO: ปุ่มอนุมัติชุดเดียว + เจ้าของอนุมัติแทน ═══
  await go(D, det("PURCHASE_ORDER", po.id));
  await shot(D, "d-po-chain-header");
  const nApprove = await D.evaluate(() => [...document.querySelectorAll("button")].filter((b) => /อนุมัติ/.test(b.textContent ?? "") && !/ไม่อนุมัติ|ส่งอนุมัติ/.test(b.textContent ?? "")).length);
  chk("J0.6", "PO มีสาย: ปุ่มอนุมัติ 1 ปุ่ม 'อนุมัติขั้นที่ 1 จาก 2' (ไม่มีแถวปุ่มที่สอง)", nApprove === 1 && /อนุมัติขั้นที่ 1 จาก 2/.test(await bodyText(D)), 1, nApprove);
  await submit(D, "[data-testid=chain-approve]");
  await submit(D, "[data-testid=chain-approve]");
  await shot(D, "d-po-owner-override-done");
  const poAfter = await prisma.accountDocument.findFirst({ where: { id: po.id }, select: { status: true } });
  chk("J0.7", "เจ้าของคนเดียวกดอนุมัติ 2 ขั้น = อนุมัติแทน → PO อนุมัติ", poAfter.status === "APPROVED", "APPROVED", poAfter);
  await go(D, `${base}/goods-receipt`);
  await shot(D, "d-gr-list");
  chk("J0.8", "รายการใบรับสินค้า: ไม่มีคอลัมน์กำหนดชำระ/มูลค่าที่ต้องชำระ", !/กำหนดชำระ|มูลค่าที่ต้องชำระ/.test(await D.evaluate(() => [...document.querySelectorAll("th")].map((t) => t.textContent).join("|"))), "no due", null);

  // ═══ T6.1 ส่งถึงลูกค้า ═══
  await go(D, det("INVOICE", ivOpen.id));
  await click(D, "[data-testid=doc-send-menu-btn]");
  await wait(300);
  await shot(D, "d-send-menu");
  await click(D, "[data-testid=btn-send-doc]");
  await D.waitForSelector("[data-testid=send-doc-modal]", { timeout: 10_000 });
  await D.waitForFunction(() => ((document.querySelector("[data-testid=send-body]") as HTMLTextAreaElement)?.value ?? "").length > 10, { timeout: 15_000 });
  await shot(D, "d-send-dialog-email");
  await D.select("[data-testid=send-purpose]", "REMINDER");
  await wait(1500);
  await click(D, "[data-testid=send-ch-LINE]");
  await wait(800);
  const lineReason = await D.evaluate(() => (document.querySelector("[data-testid=send-ch-reason]") as HTMLElement)?.innerText ?? "");
  await shot(D, "d-send-dialog-line-unavailable");
  chk("T61.1", "LINE ใช้ไม่ได้ = บอกเหตุผล (ร้านไม่มี LINE OA) + ปุ่มส่งกดไม่ได้", /LINE OA/.test(lineReason) && (await D.evaluate(() => (document.querySelector("[data-testid=send-doc-submit]") as HTMLButtonElement)?.disabled)), "disabled", lineReason);
  await click(D, "[data-testid=send-ch-EMAIL]");
  await wait(800);
  await click(D, "[data-testid=send-doc-submit]");
  await D.waitForSelector("[data-testid=send-doc-done]", { timeout: 20_000 });
  await shot(D, "d-send-done");
  const sendRow = await prisma.accountDocSend.findFirst({ where: { documentId: ivOpen.id } });
  chk("T61.2", "ส่งเตือนชำระทางอีเมลจากจอ: แถว SENT (ตัวจับ — ไม่ออกจากเครื่อง)", sendRow?.status === "SENT" && sendRow.transport === "CAPTURE" && sendRow.purpose === "REMINDER", "SENT", sendRow);
  await click(D, "[data-testid=send-doc-close]");
  await go(D, det("INVOICE", ivOpen.id));
  await D.evaluate(() => { const d = document.querySelector("[data-testid=t6-send]") as HTMLDetailsElement | null; if (d) d.open = true; });
  await shot(D, "d-send-log");
  chk("T61.3", "บล็อกการส่ง: บันทึก 1 แถว (ทดสอบ)", /ส่งแล้ว 1 ครั้ง/.test(await bodyText(D)) && (await has(D, "[data-testid=t6-send-log]")), "log", null);
  // ORACLE-EDIT (ACC merge เลน 1 × เลน 2 · 19 พ.ย.): ปุ่ม "ลูกค้าโต้แย้งยอด" ในบล็อกการส่งถูกถอด — ใช้ "พักการตามหนี้…" ของ T7.9 (ฟอร์ม #collection-hold · แถบเหลือง) ⇒ บล็อกการส่งบอก "หยุด: พักการตามหนี้"
  await go(D, `${det("INVOICE", ivOpen.id)}#collection-hold`);
  await D.waitForSelector("[data-testid=collection-hold-reason]", { timeout: 15_000 });
  await setVal(D, "[data-testid=collection-hold-reason]", "ลูกค้าบอกจำนวนคนผิด");
  await submit(D, "[data-testid=collection-hold-submit]");
  await D.waitForSelector("[data-testid=collection-hold-active]", { timeout: 15_000 });
  await D.evaluate(() => { const d = document.querySelector("[data-testid=t6-send]") as HTMLDetailsElement | null; if (d) d.open = true; });
  chk("T61.4", "พักการตามหนี้: บันทึก + แถบเหลือง + บล็อกการส่งบอกหยุดเตือน · ไม่มีปุ่มโต้แย้งซ้ำ", !!(await prisma.accountDocument.findFirst({ where: { id: ivOpen.id } })).collectionHoldAt && /หยุด: พักการตามหนี้/.test(await bodyText(D)) && !(await has(D, "[data-testid=t6-dispute-form]")), "held", null);
  await submit(D, "[data-testid=t6-optout-save]");
  chk("T61.5", "ปุ่มผู้ติดต่อไม่รับเตือน", (await prisma.accountContact.findFirst({ where: { id: cust.id } })).reminderOptOut === true, true, null);
  await go(D, `${base}/settings/advanced?s=send#send`);
  await shot(D, "d-settings-send");
  await D.evaluate(() => { const c = document.querySelector("[data-testid=adv-send-enabled]") as HTMLInputElement; c.checked = true; const d = document.querySelector("[data-testid=adv-send-templates]") as HTMLDetailsElement; d.open = true; });
  await setVal(D, "[data-testid=adv-send-offsets]", "-2, 3");
  await setVal(D, "[data-testid=adv-send-tpl-DOCUMENT-TH-subject]", "เอกสาร {docNo} จากร้านเรา");
  await shot(D, "d-settings-send-templates");
  await submit(D, "[data-testid=adv-send-save]");
  const DSm: Any = await import("@/lib/modules/account/doc-send" as string);
  const rs = await DSm.loadReminderSettings(ctx);
  const tpls = await DSm.loadTemplates(ctx);
  chk("T61.6", "บันทึกเตือนอัตโนมัติจากจอ: เปิด · [-2,3] · แม่แบบไทยของร้าน", rs.enabled && JSON.stringify(rs.offsets) === "[-2,3]" && tpls.find((t: Any) => t.purpose === "DOCUMENT" && t.language === "TH").subject === "เอกสาร {docNo} จากร้านเรา", "saved", rs);
  // ค่าตั้งราคาสกุลต่างประเทศต่อแม่แบบ
  await go(D, `${base}/settings/advanced?s=templates#templates`);
  await D.evaluate(() => { (document.querySelector("[data-testid=adv-tpl-fxref-COMPACT]") as HTMLInputElement).checked = false; });
  await submit(D, "[data-testid=adv-tpl-save]");
  const ds: Any = await (await import("@/lib/modules/account/doc-settings" as string)).getDocSettings(ctx);
  chk("J0.9", "ช่องติ๊กราคาสกุลต่างประเทศต่อแม่แบบ: COMPACT ปิด · STANDARD เปิด", ds.print.fxRefByTemplate.COMPACT === false && ds.print.fxRefByTemplate.STANDARD === true, "COMPACT off", ds.print.fxRefByTemplate);

  // ═══ T6.3 กระทบยอด ═══
  await go(D, `${base}/finance/reconcile?channel=${bankA.id}&month=${pk}`);
  await click(D, "[data-testid=reconcile-smart-match]");
  await wait(3000);
  await go(D, `${base}/finance/reconcile?channel=${bankA.id}&month=${pk}`);
  await shot(D, "d-reconcile-proposals");
  const propText = await D.evaluate(() => (document.querySelector("[data-testid=reconcile-proposals]") as HTMLElement)?.innerText ?? "");
  chk("T63.1", "ข้อเสนอจับคู่พร้อมความมั่นใจ % + ข้อความธนาคารเชื่อมตรงยังไม่เปิด", /มั่นใจ \d+%/.test(propText) && /ยังไม่เปิดให้ใช้/.test(propText), "proposals", propText.slice(0, 400));
  const before = await prisma.accountBankStatementLine.count({ where: { statementId: imp.statementId, status: { in: ["MATCHED", "CREATED"] } } });
  const firstAccept = await D.evaluate(() => (document.querySelector("[data-testid^=reconcile-accept-]") as HTMLElement)?.getAttribute("data-testid"));
  await click(D, `[data-testid=${firstAccept}]`);
  await wait(4000);
  const after = await prisma.accountBankStatementLine.count({ where: { statementId: imp.statementId, status: { in: ["MATCHED", "CREATED"] } } });
  chk("T63.2", "ปุ่มรับข้อเสนอ: แถวกระทบยอดเพิ่ม 1", after === before + 1, before + 1, after);
  await go(D, `${base}/finance/reconcile?channel=${bankA.id}&month=${pk}`);
  await shot(D, "d-reconcile-after-accept");
  // ตัวนำเข้า: จับคอลัมน์เอง
  await go(D, `${base}/finance/reconcile?channel=${bankA.id}&month=${pk}&import=1`);
  const openImport = await has(D, "[data-testid=reconcile-import-modal]");
  if (openImport && (await has(D, "[data-testid=reconcile-import-source]"))) {
    await D.select("[data-testid=reconcile-import-source]", "GENERIC");
    await pickFile(D, "[data-testid=reconcile-import-file]", "t6b-stmt.csv", STMT);
    await wait(1500);
    await click(D, "[data-testid=reconcile-import-use-mapping]");
    await wait(300);
    await click(D, "[data-testid=reconcile-import-check]");
    await wait(3000);
    await shot(D, "d-reconcile-import-mapper");
    chk("T63.3", "ตัวนำเข้า: ใช้การจับคอลัมน์ที่บันทึก · ตรวจไฟล์ = ซ้ำทั้งหมด (กันแถวซ้ำ)", (await has(D, "[data-testid=reconcile-import-mapper]")) && /ซ้ำ \(ข้าม\)\s*3/.test(await bodyText(D)), "dups 3", (await bodyText(D)).slice(0, 400));
  } else chk("T63.3", "ตัวนำเข้าเปิดได้", false, "modal", openImport);
  const M = await pageAs(owner.id, MOB);
  await go(M, `${base}/finance/reconcile?channel=${bankA.id}&month=${pk}`);
  await shot(M, "m-reconcile-proposals");

  // ═══ T6.4 พื้นที่นักบัญชี ═══
  await go(D, `${base}/month-close?p=${pk}`);
  chk("T64.0", "หน้าปิดเดือนมีลิงก์ไปพื้นที่นักบัญชี", await has(D, "[data-testid=month-close-accountant-link]"), "link", null);
  await go(D, `${base}/accountant?p=${pk}`);
  await shot(D, "d-accountant");
  await setVal(D, "[data-testid=acct-invite-name]", "คุณนักบัญชี");
  await setVal(D, "[data-testid=acct-invite-phone]", "0812223333");
  await setVal(D, "[data-testid=acct-invite-firm]", "สำนักงานบัญชี ก");
  await submit(D, "[data-testid=acct-invite]");
  await shot(D, "d-accountant-invited");
  chk("T64.1", "ปุ่มเชิญ: ลิงก์คำเชิญบนจอ (ไม่ส่ง SMS) + แถวรอรับ", /ส่งลิงก์นี้ให้นักบัญชีเอง/.test(await bodyText(D)) && /รอรับคำเชิญ/.test(await bodyText(D)), "invited", (await bodyText(D)).slice(0, 300));
  await setVal(D, "[data-testid=acct-add-note]", "ขอสำเนาสัญญาเช่าเรือ");
  await submit(D, "[data-testid=acct-add-note-save]");
  const note = await prisma.accountReviewItem.findFirst({ where: { systemId: SYS } });
  chk("T64.2", "ปุ่มเพิ่มความเห็นงวด → อยู่ในคิว", !!note && /ขอสำเนาสัญญาเช่าเรือ/.test(await bodyText(D)), "note", null);
  await submit(D, `[data-testid=acct-resolve-${note.id}]`);
  chk("T64.3", "ปุ่มปิดความเห็น", !!(await prisma.accountReviewItem.findFirst({ where: { id: note.id } })).resolvedAt, "resolved", null);
  await submit(D, "[data-testid=acct-signoff]");
  await submit(D, "[data-testid=acct-owner-ack]");
  await shot(D, "d-accountant-signed");
  const so = await prisma.accountPeriodSignoff.count({ where: { systemId: SYS, revokedAt: null } });
  chk("T64.4", "ปุ่มนักบัญชีอนุมัติ + เจ้าของรับทราบ (2 แถว)", so === 2, 2, so);
  await setVal(D, "[data-testid=acct-revoke-reason]", "ทดสอบถอน");
  await submit(D, "[data-testid=acct-revoke-signoff]");
  chk("T64.5", "ปุ่มถอนการลงนาม", (await prisma.accountPeriodSignoff.count({ where: { systemId: SYS, revokedAt: null } })) === 0, 0, null);
  const zip = await D.evaluate(async (u: string) => { const r = await fetch(u); const b = new Uint8Array(await r.arrayBuffer()); return { s: r.status, ct: r.headers.get("content-type"), pk: String.fromCharCode(b[0]!, b[1]!) }; }, `${base}/accountant/closing-pack?p=${pk}`);
  chk("T64.6", "ปุ่มดาวน์โหลดชุดปิดบัญชี: ZIP", zip.s === 200 && zip.ct === "application/zip" && zip.pk === "PK", "zip", zip);
  const revokeSel = await D.evaluate(() => (document.querySelector("[data-testid^=acct-revoke-c]") as HTMLElement | null)?.getAttribute("data-testid") ?? [...document.querySelectorAll("[data-testid^=acct-revoke-]")].map((e) => e.getAttribute("data-testid")).find((t) => t && !/signoff|reason/.test(t)) ?? null);
  if (revokeSel) await submit(D, `[data-testid=${revokeSel}]`);
  chk("T64.7", "ปุ่มถอนสิทธิ์นักบัญชี (คำเชิญที่ยังไม่รับ = ยกเลิก)", /ถอนสิทธิ์นักบัญชีแล้ว/.test(await bodyText(D)), "revoked", revokeSel);
  await go(M, `${base}/accountant?p=${pk}`);
  await shot(M, "m-accountant");
  // ความเห็นบนหน้าเอกสาร
  await go(D, det("INVOICE", ivOpen.id));
  await D.evaluate(() => { const d = document.querySelector("[data-testid=t6-review]") as HTMLDetailsElement | null; if (d) d.open = true; });
  await setVal(D, "[data-testid=t6-review-body]", "ตรวจชื่อลูกค้า");
  await submit(D, "[data-testid=t6-review-save]");
  chk("T64.8", "ทำเครื่องหมายรอตรวจจากหน้าเอกสาร", (await prisma.accountReviewItem.count({ where: { systemId: SYS, targetType: "DOCUMENT", resolvedAt: null } })) === 1, 1, null);
  await D.evaluate(() => { const d = document.querySelector("[data-testid=t6-review]") as HTMLDetailsElement | null; if (d) d.open = true; });
  await shot(D, "d-doc-review-note");

  // ═══ T6.8 ภาพรวมการเชื่อม ═══
  await go(D, `${base}/settings/connections`);
  chk("T68.0", "หน้าการเชื่อมต่อมีลิงก์ภาพรวม + ตลาดออนไลน์", (await has(D, "[data-testid=conn-overview-link]")) && (await has(D, "[data-testid=conn-marketplace-link]")), "links", null);
  await go(D, `${base}/settings/connections/overview`);
  await shot(D, "d-integrations");
  chk("T68.1", "ภาพรวม 5 ระบบ · ไม่มีสวิตช์", (await D.evaluate(() => document.querySelectorAll("[data-testid^=integrations-]").length)) >= 6 && !(await has(D, "[data-testid=integrations-page] input[type=checkbox]")), "5 rows", null);
  await go(M, `${base}/settings/connections/overview`);
  await shot(M, "m-integrations");

  // ═══ T6.9 ตลาดออนไลน์ ═══
  await go(D, `${base}/finance/marketplace`);
  await shot(D, "d-marketplace-empty");
  await pickFile(D, "[data-testid=mkt-file]", "t6b-shopee.csv", readFileSync("/tmp/t6b-shopee.csv", "utf8"));
  await D.waitForSelector("[data-testid=mkt-mapper]", { timeout: 10_000 });
  await D.select("[data-testid=mkt-map-orderId]", "Order ID");
  await D.select("[data-testid=mkt-map-orderDate]", "Order Date");
  await D.select("[data-testid=mkt-map-sale]", "Item Price");
  await D.select("[data-testid=mkt-map-commission]", "Commission Fee");
  await D.select("[data-testid=mkt-map-payout]", "Payout");
  await D.select("[data-testid=mkt-bank]", bankA.id);
  await click(D, "[data-testid=mkt-check]");
  await D.waitForSelector("[data-testid=mkt-preview]", { timeout: 20_000 });
  await shot(D, "d-marketplace-preview");
  chk("T69.1", "ตรวจไฟล์: ยอดขาย 1,605.00 · คำเตือนไม่มี path ภายใน", /1,605\.00/.test(await bodyText(D)) && !/references\/|\.md\b|\[(?:V|U|S)\]/.test(await bodyText(D)), "preview", (await D.evaluate(() => (document.querySelector("[data-testid=mkt-preview]") as HTMLElement).innerText)).slice(0, 400));
  await click(D, "[data-testid=mkt-import-submit]");
  await D.waitForSelector("[data-testid=mkt-msg]", { timeout: 20_000 });
  await go(D, `${base}/finance/marketplace`);
  const im = await prisma.accountMarketplaceImport.findFirst({ where: { systemId: SYS } });
  await shot(D, "d-marketplace-draft");
  await submit(D, `[data-testid=mkt-post-${im.id}]`);
  await shot(D, "d-marketplace-posted");
  chk("T69.2", "ปุ่มนำเข้า → ร่าง → ลงบัญชี", (await prisma.accountMarketplaceImport.findFirst({ where: { id: im.id } })).status === "POSTED", "POSTED", null);
  await setVal(D, `[data-testid=mkt-void-reason-${im.id}]`, "ทดสอบยกเลิก");
  await submit(D, `[data-testid=mkt-void-${im.id}]`);
  chk("T69.3", "ปุ่มยกเลิก (กลับรายการ)", (await prisma.accountMarketplaceImport.findFirst({ where: { id: im.id } })).status === "VOIDED", "VOIDED", null);
  await go(M, `${base}/finance/marketplace`);
  await shot(M, "m-marketplace");
  await go(M, det("INVOICE", ivOpen.id));
  await shot(M, "m-doc-folds");
  await go(M, det("PURCHASE_ORDER", po.id));
  await shot(M, "m-po-approved");
  await M.close();
  chk("NET", "ไม่มีแถวการส่งที่ออกนอกเครื่อง (ทุกแถว CAPTURE)", (await prisma.accountDocSend.count({ where: { tenantId: tid, transport: { not: "CAPTURE" } } })) === 0, 0, null);
} catch (e) {
  chk("CRASH", "รันจบไม่ล้ม", false, "no crash", e instanceof Error ? `${e.message} ${e.stack}` : String(e));
} finally {
  await browser.close().catch(() => undefined);
  if (tid && !KEEP) await purgeTenant(tid);
  if (users.length && !KEEP) await prisma.user.deleteMany({ where: { id: { in: users } } }).catch(() => undefined);
}
writeFileSync(`${OUT}/shots.txt`, shots.join("\n"));
const failed = cks.filter((c) => !c.ok);
console.log(`\n===== QC T6b จอ: ผ่าน ${cks.length - failed.length}/${cks.length} · ภาพ ${shots.length} =====`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, findings: failed.map((c) => c.id), shots: shots.length })}`);
await prisma.$disconnect();
process.exit(failed.length ? 1 : 0);
