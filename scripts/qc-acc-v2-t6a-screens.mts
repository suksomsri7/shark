// QC ACC T6.5 T6.6 T6.7 T6.11 (เลน 2) — ดูจอจริง + คลิกทุกปุ่มใหม่ (puppeteer-core + Chrome · deviceScaleFactor 1) · ภาพ .qc-shots/acc-v2/t6a/
// ร้านทดสอบของตัวเอง ("QC T6a จอ" สร้าง/ลบเอง · KEEP=1 เก็บไว้) · ต้องมีเซิร์ฟเวอร์ production build ที่ QC_BASE (ปริยาย http://127.0.0.1:3217) — ไม่มี = ข้าม
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-acc-v2-t6a-screens.mts
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-acc-v2-t6a-screens");
// ไม่ส่งไฟล์ออกนอกเครื่อง: ปิดที่เก็บไฟล์ (Bunny) ของรอบทดสอบ ⇒ รูปตรา/ลายเซ็นเก็บเป็น data URL
for (const k of Object.keys(process.env)) if (k.startsWith("SHARK_BUNNY_")) delete process.env[k];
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
const OUT = ".qc-shots/acc-v2/t6a"; // ACC merge ▸ เดิมชี้ทรีของเลน 2 (เขียนข้ามทรี) — ใช้ทรีที่รัน ◂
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
const DM: Any = await import("@/lib/modules/account/dimensions" as string);
const APC: Any = await import("@/lib/modules/account/approval-chain" as string);
const GR: Any = await import("@/lib/modules/account/goods-receipt" as string);
const PA: Any = await import("@/lib/modules/account/print-assets" as string);
const PS: Any = await import("@/lib/modules/account/permissions-service" as string);
const INV: Any = await import("@/lib/modules/inventory/service" as string);
const CFG: Any = await import("@/lib/modules/account/doc-editor-config" as string);
const sysSvc: Any = await import("@/lib/modules/system/service" as string);
const finance: Any = await import("@/lib/modules/account/finance" as string);
const TENANT_NAME = "QC T6a จอ";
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
const tokens: string[] = [];
const pptr = await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string);
const browser = await pptr.default.launch({ executablePath: "/usr/bin/chromium-browser", args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=/tmp/chr-t6a-${process.pid}`] });
type Pg = Awaited<ReturnType<typeof browser.newPage>>;
const shots: string[] = [];
try {
  for (const old of await prisma.tenant.findMany({ where: { name: TENANT_NAME }, select: { id: true } })) await purgeTenant(old.id);
  const stamp = Date.now().toString(36);
  tid = (await prisma.tenant.create({ data: { name: TENANT_NAME, slug: `qc-t6a-scr-${stamp}`, status: "ACTIVE", enabledModules: ["ACCOUNT", "INVENTORY"] } })).id;
  const owner = await prisma.user.create({ data: { email: `qc-t6a-scr-${stamp}@qc.local`, name: "เจ้าของ จอ T6a" } });
  const mgr = await prisma.user.create({ data: { email: `qc-t6a-scr-m-${stamp}@qc.local`, name: "ผู้จัดการ จอ" } });
  users.push(owner.id, mgr.id);
  await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  await prisma.membership.create({ data: { userId: mgr.id, tenantId: tid, role: "MANAGER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  const actor = { role: "OWNER", userId: owner.id, unitAccess: ["*"], permissions: {} };
  const SYS = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชี จอ T6a")).id;
  const INVS = (await sysSvc.createSystem(tid, "INVENTORY", "คลัง จอ T6a")).id;
  const ctx = { tenantId: tid, systemId: SYS };
  await acc.saveSettings(tid, SYS, { orgName: "ร้านดำน้ำทดสอบ", orgNameEn: "Test Dive Shop Co., Ltd.", vatRegistered: true, vatRateBp: 700, taxId: "0105561000699", branchCode: "00000", address: "99 ถนนราไวย์ ภูเก็ต 83130", phone: "076-000-000" });
  await gl.ensureAccounting(ctx);
  await finance.createFinanceAccount({ tenantId: tid, systemId: SYS, type: "BANK", name: "บัญชีธนาคาร", bankName: "ธนาคารทดสอบ", accountNo: "123-4-56789-0" });
  const cust = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "CUSTOMER", legalType: "COMPANY", name: "Ocean Travel GmbH", taxId: "0105561999699", branchCode: "00000", address: "Hauptstr. 1, Berlin" });
  const vend = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "VENDOR", legalType: "COMPANY", name: "บริษัท อุปกรณ์ดำน้ำ จำกัด", taxId: "0105561999698", branchCode: "00000", address: "5 ถนนเทพกระษัตรี" });
  const item = await INV.createItem({ tenantId: tid, systemId: INVS }, { sku: "T6A-BCD", name: "BCD รุ่น A" });
  const prod = await prisma.accountProduct.create({ data: { tenantId: tid, systemId: SYS, name: "BCD รุ่น A", type: "GOODS", buyPrice: 800_000, invItemId: item.id, qtyOnHand: 0 } });
  const prod2 = await prisma.accountProduct.create({ data: { tenantId: tid, systemId: SYS, name: "หน้ากากดำน้ำ", type: "GOODS", buyPrice: 50_000, qtyOnHand: 0 } });
  await DM.saveDimensions(actor, ctx, { projects: [{ code: "TRIP-SIMILAN", name: "ทริปสิมิลัน" }, { code: "TRIP-PHIPHI", name: "ทริปพีพี" }], costCentres: [{ code: "SALES", name: "ฝ่ายขาย" }, { code: "OPS", name: "ฝ่ายปฏิบัติการ" }] });
  await APC.saveApprovalConfig(actor, ctx, { enabled: true, rules: [{ id: "PO-BIG", docTypes: ["PURCHASE_ORDER"], minSatang: 1_000_000, steps: [{ roleKey: "MANAGER" }, { roleKey: "OWNER" }] }] });
  // รูปตรา/ลายเซ็นที่มองเห็นได้ (สร้างด้วย ImageMagick ในเครื่อง — ไม่ดึงจากภายนอก)
  execFileSync("convert", ["-size", "120x120", "xc:none", "-fill", "none", "-stroke", "#1d4ed8", "-strokewidth", "5", "-draw", "circle 60,60 60,8", "-stroke", "#1d4ed8", "-strokewidth", "2", "-font", "DejaVu-Sans", "-pointsize", "16", "-draw", "text 22,66 'TEST SEAL'", "/root/t6a-upload-stamp.png"]);
  execFileSync("convert", ["-size", "220x70", "xc:none", "-stroke", "#111", "-strokewidth", "3", "-fill", "none", "-draw", "bezier 10,50 60,5 90,65 130,20 170,60 210,15", "/tmp/t6a-sig.png"]);
  const PNG = new Uint8Array(readFileSync("/root/t6a-upload-stamp.png"));
  const SIG = new Uint8Array(readFileSync("/tmp/t6a-sig.png"));
  await PA.saveSignatureImage(ctx, "stamp", { data: SIG, contentType: "image/png", filename: "stamp0.png" }, owner.id); // ภาพเริ่ม ≠ ไฟล์ที่อัปโหลดจากจอ (S1.4 พิสูจน์ว่าเปลี่ยนจริง)
  await PA.saveSignatureImage(ctx, "signature", { data: SIG, contentType: "image/png", filename: "sig.png" }, owner.id);
  await PA.savePrintTemplates(ctx, { signerName: "สมชาย ใจดี", signerTitle: "กรรมการผู้จัดการ" });
  const base = `/app/sys/${SYS}/account`;
  const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

  // ── ข้อมูลจอ ──
  const fxDraft = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, vatMode: "EXCLUDE", lines: [{ description: "Similan liveaboard 4D3N", qty: 2, unitPrice: 85_000, vatRateBp: 700 }, { description: "Equipment rental", qty: 2, unitPrice: 12_000, vatRateBp: 700 }], createdById: owner.id });
  const fxOpen = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "TAX_INVOICE", contactId: cust.id, vatMode: "EXCLUDE", lines: [{ description: "Phi Phi day trip", qty: 4, unitPrice: 9_500, vatRateBp: 700 }], createdById: owner.id });
  await FX.applyDocFx(ctx, fxOpen.id, { currency: "EUR", rate: "38.452100", rateDate: today });
  await DM.setDocumentDimensions(ctx, fxOpen.id, { projectCode: "TRIP-PHIPHI", costCentreCode: "SALES" });
  await acc.issueDocument(tid, SYS, fxOpen.id);
  const inv2 = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, vatMode: "EXCLUDE", lines: [{ description: "Similan EUR invoice", qty: 1, unitPrice: 50_000, vatRateBp: 700 }], createdById: owner.id });
  await FX.applyDocFx(ctx, inv2.id, { currency: "EUR", rate: "38.4521", rateDate: today });
  await DM.setDocumentDimensions(ctx, inv2.id, { projectCode: "TRIP-PHIPHI", costCentreCode: "SALES" });
  await acc.issueDocument(tid, SYS, inv2.id);
  const inv3 = await acc.createDocument({ tenantId: tid, systemId: SYS, docType: "INVOICE", contactId: cust.id, vatMode: "EXCLUDE", lines: [{ description: "Koh Tao trip (open)", qty: 3, unitPrice: 21_000, vatRateBp: 700 }], createdById: owner.id });
  await FX.applyDocFx(ctx, inv3.id, { currency: "EUR", rate: "38.4521", rateDate: today });
  await acc.issueDocument(tid, SYS, inv3.id);
  const po = await exp.createPurchaseOrder({ tenantId: tid, systemId: SYS, docType: "PURCHASE_ORDER", contactId: vend.id, vatMode: "EXCLUDE", lines: [{ description: "BCD รุ่น A", qty: 10, unitPrice: 800_000, vatRateBp: 700, productId: prod.id }, { description: "หน้ากากดำน้ำ", qty: 20, unitPrice: 50_000, vatRateBp: 700, productId: prod2.id }], createdById: mgr.id });
  const poId = po.id ?? po.docId;
  await exp.submitForApproval(tid, SYS, poId);
  const poSmall = await exp.createPurchaseOrder({ tenantId: tid, systemId: SYS, docType: "PURCHASE_ORDER", contactId: vend.id, vatMode: "EXCLUDE", lines: [{ description: "BCD รุ่น A", qty: 3, unitPrice: 800_000, vatRateBp: 700, productId: prod.id }], createdById: owner.id });
  const poSmallId = poSmall.id ?? poSmall.docId;
  await APC.saveApprovalConfig(actor, ctx, { enabled: false });
  await exp.submitForApproval(tid, SYS, poSmallId);
  await exp.approvePurchaseOrder(tid, SYS, poSmallId, owner.id);
  await APC.saveApprovalConfig(actor, ctx, { enabled: true });

  // ── session ──
  const mint = async (userId: string) => {
    const token = "t6ascr" + Math.random().toString(36).slice(2) + Date.now().toString(36);
    const ttl = new Date(Date.now() + 3600_000);
    await prisma.session.create({ data: { userId, tokenHash: sha256(token), userAgent: "qc-t6a-screens", idleExpiresAt: ttl, expiresAt: ttl } });
    tokens.push(token);
    return token;
  };
  const host = new URL(BASE).hostname;
  const pageAs = async (userId: string, vp: { width: number; height: number }) => {
    // แยก cookie jar ต่อผู้ใช้ (หน้าเดียวกัน browser context เดียวกันจะแชร์ cookie แล้วสลับตัวตนกัน)
    const bc = await ((browser as Any).createBrowserContext ?? (browser as Any).createIncognitoBrowserContext).call(browser);
    const p = await bc.newPage();
    await p.evaluateOnNewDocument("window.__name = window.__name || ((f) => f);");
    await p.setViewport({ ...vp, deviceScaleFactor: 1 });
    const t = await mint(userId);
    await p.setCookie({ name: "shark_session", value: t, domain: host, path: "/" }, { name: "shark_tenant", value: tid, domain: host, path: "/" });
    return p;
  };
  const DESK = { width: 1280, height: 900 };
  const MOB = { width: 390, height: 844 };
  const go = async (p: Pg, path: string) => {
    await p.goto(`${BASE}${path}`, { waitUntil: "networkidle0", timeout: 60_000 });
  };
  const shot = async (p: Pg, name: string) => {
    const f = `${OUT}/${name}.png`;
    await p.screenshot({ path: f, fullPage: true });
    shots.push(f);
  };
  const has = (p: Pg, sel: string) => p.evaluate((s: string) => !!document.querySelector(s), sel);
  const bodyText = (p: Pg) => p.evaluate(() => document.body.innerText);
  const submit = async (p: Pg, btnSel: string) => {
    await Promise.all([p.waitForNavigation({ waitUntil: "networkidle0", timeout: 60_000 }).catch(() => null), p.evaluate((s: string) => (document.querySelector(s) as HTMLElement)?.click(), btnSel)]);
  };
  const setVal = (p: Pg, sel: string, v: string) => p.evaluate((s: string, val: string) => {
    const el = document.querySelector(s) as HTMLInputElement | HTMLSelectElement | null;
    if (!el) return false;
    el.value = val;
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }, sel, v);
  const det = (docType: string, id: string) => CFG.editorDetailPath(base, docType, id);
  const pdfShot = async (p: Pg, path: string, name: string) => {
    await go(p, path);
    const pdf = `${OUT}/${name}.pdf`;
    await p.pdf({ path: pdf, format: "A4", printBackground: true });
    execFileSync("pdftoppm", ["-png", "-r", "80", "-f", "1", "-l", "1", pdf, `${OUT}/${name}`]);
    shots.push(`${OUT}/${name}-1.png`);
  };

  const D = await pageAs(owner.id, DESK);
  const DS0 = async () => (await import("@/lib/modules/account/doc-settings" as string)).getDocSettings(ctx);
  if (process.env.SKIP_S1 !== "1") {
  // ═══ S1 ตั้งค่า (หน้าใหม่) ═══
  await go(D, `${base}/settings/advanced`);
  await shot(D, "d-settings-advanced");
  chk("S1.1", "หน้าตั้งค่าใหม่: 5 หัวข้อ + เมนูซ้าย", (await has(D, "[data-testid=adv-fx]")) && (await has(D, "[data-testid=adv-templates]")) && (await has(D, "[data-testid=adv-approval]")) && (await has(D, "[data-testid=adv-dimensions]")) && (await has(D, "[data-testid=adv-gr]")), "5", null);
  await setVal(D, "[data-testid=adv-fx-source]", "BANK_BUY");
  await setVal(D, "[data-testid=adv-fx-bank]", "ธนาคารกรุงเทพ");
  await submit(D, "[data-testid=adv-fx-save]");
  chk("S1.2", "ปุ่มบันทึกสกุลเงิน: ข้อความสำเร็จ + ค่าเปลี่ยนจริง", /บันทึกแหล่งอัตรา/.test(await bodyText(D)) && (await FX.loadFxSettings(ctx)).rateSource === "BANK_BUY", "BANK_BUY", await FX.loadFxSettings(ctx));
  await setVal(D, "[data-testid=adv-fx-source]", "BOT_REF");
  await submit(D, "[data-testid=adv-fx-save]");
  await setVal(D, "[data-testid=adv-tpl-TAX_INVOICE]", "CLASSIC");
  await setVal(D, "[data-testid=adv-lang-TAX_INVOICE]", "EN");
  await submit(D, "[data-testid=adv-tpl-save]");
  const dsx = await (await import("@/lib/modules/account/doc-settings" as string)).getDocSettings(ctx);
  chk("S1.3", "บันทึกแม่แบบต่อชนิด: ใบกำกับ = CLASSIC/EN", dsx.print.byType.TAX_INVOICE?.template === "CLASSIC" && dsx.print.byType.TAX_INVOICE?.language === "EN", "CLASSIC/EN", dsx.print.byType);
  // อัปโหลดรูป (input file)
  const fileInput = await D.$("[data-testid=adv-img-stamp-file]");
  await fileInput?.uploadFile("/root/t6a-upload-stamp.png");
  await submit(D, "[data-testid=adv-img-stamp-upload]");
  const cfgS = ((await prisma.accountSettings.findFirst({ where: { systemId: SYS }, select: { docConfig: true } }))?.docConfig ?? {}) as Any;
  const msgS = await bodyText(D);
  chk("S1.4", "อัปโหลดตราประทับจากจอ (ฟอร์ม → route อัปโหลด): รูปในค่าตั้ง = ไฟล์ที่เลือก + รูปปัจจุบันขึ้น", cfgS.stampUrl === `data:image/png;base64,${Buffer.from(PNG).toString("base64")}` && (await has(D, "[data-testid=adv-img-stamp-current]")) && /อัปโหลดตราประทับแล้ว/.test(msgS), "uploaded", [String(cfgS.stampUrl).slice(0, 40), msgS.slice(0, 200)]);
  await submit(D, "[data-testid=adv-img-signature-remove]");
  chk("S1.5", "ลบรูปลายเซ็นจากจอ", /ลบรูปแล้ว/.test(await bodyText(D)) && !(await has(D, "[data-testid=adv-img-signature-current]")), "removed", null);
  await PA.saveSignatureImage(ctx, "signature", { data: SIG, contentType: "image/png", filename: "sig.png" }, owner.id);
  await go(D, `${base}/settings/advanced?s=templates#templates`);
  const attr = () => D.evaluate(() => { const f = document.querySelector("[data-testid=t6-live-frame]"); return f ? `${f.getAttribute("data-template")}/${f.getAttribute("data-lang")}/${/Tax Invoice|Invoice|Quotation|Purchase Order|Goods Receipt/.test((f as HTMLElement).innerText) ? "EN" : "TH"}` : null; });
  const a0 = await attr();
  await D.select("[data-testid=t6-live-template]", "CLASSIC");
  await new Promise((r) => setTimeout(r, 3500));
  await D.select("[data-testid=t6-live-language]", "EN");
  await new Promise((r) => setTimeout(r, 3500));
  const a1 = await attr();
  await D.evaluate(() => document.querySelector("[data-testid=t6-live-preview]")?.scrollIntoView());
  await shot(D, "d-settings-live-preview");
  chk("S1.6", "ตัวอย่างสด: เลือก CLASSIC + อังกฤษ แล้วใบตัวอย่างเปลี่ยนทันที (ไม่บันทึก)", a0 !== a1 && a1 === "CLASSIC/EN/EN" && !(await DS0()).print.byType.INVOICE, "CLASSIC/EN/EN", [a0, a1]);
  await go(D, `${base}/settings/advanced?s=approval#approval`);
  await setVal(D, "[data-testid=adv-appr-id-1]", "EXP-1");
  await setVal(D, "[data-testid=adv-appr-types-1]", "EXPENSE");
  await setVal(D, "[data-testid=adv-appr-min-1]", "5000");
  await setVal(D, "[data-testid=adv-appr-steps-1]", "MANAGER");
  await submit(D, "[data-testid=adv-appr-save]");
  const cfgA = await APC.loadApprovalConfig(ctx);
  chk("S1.7", "เพิ่มกฎจากจอ (แถวว่าง): 2 กฎ · EXP-1 ยอด 500,000 สตางค์", cfgA.enabled && cfgA.rules.length === 2 && cfgA.rules[1]?.minSatang === 500_000, "2 rules", cfgA);
  await go(D, `${base}/settings/advanced?s=dimensions#dimensions`);
  await setVal(D, "[data-testid=adv-dims-p-code-2]", "TRIP-KOHTAO");
  await setVal(D, "[data-testid=adv-dims-p-name-2]", "ทริปเกาะเต่า");
  await submit(D, "[data-testid=adv-dims-save]");
  chk("S1.8", "เพิ่มโครงการจากจอ", (await DM.loadDimensions(ctx)).projects.some((p: Any) => p.code === "TRIP-KOHTAO"), "TRIP-KOHTAO", null);
  await go(D, `${base}/settings/advanced?s=gr#gr`);
  await setVal(D, "[data-testid=adv-gr-over]", "10");
  await submit(D, "[data-testid=adv-gr-save]");
  chk("S1.9", "ค่าเผื่อรับเกินจากจอ = 10", (await GR.grSettings(ctx)).overTolerancePct === 10, 10, await GR.grSettings(ctx));
  await GR.grSettings(ctx);
  await (await import("@/lib/core/settings" as string)).setSettings(actor, { tenantId: tid }, [{ key: "account.gr.overReceiptTolerancePct", scope: "ACCOUNT_BOOK", scopeId: SYS, value: 0 }]);

  }
  // ═══ S2 หน้าเอกสาร: สกุลเงิน · มิติ · แม่แบบ ═══
  await go(D, det("INVOICE", fxDraft.id));
  await shot(D, "d-doc-fx-draft-before");
  await setVal(D, "[data-testid=t6-fx-currency]", "USD");
  await setVal(D, "[data-testid=t6-fx-rate]", "36.123456");
  await submit(D, "[data-testid=t6-fx-save]");
  const fd = await prisma.accountDocument.findUnique({ where: { id: fxDraft.id } });
  await shot(D, "d-doc-fx-draft-after");
  chk("S2.1", "ตั้ง USD จากหน้าเอกสาร: ข้อความ + ยอดบาทคิดใหม่ (2×850.00 + 2×120.00 USD)", /ตั้งสกุล USD/.test(await bodyText(D)) && fd.currency === "USD" && fd.fcSubTotal === 194_000, "USD", [fd.currency, fd.fcSubTotal, fd.grandTotal]);
  await setVal(D, "[data-testid=t6-dims-project]", "TRIP-SIMILAN");
  await setVal(D, "[data-testid=t6-dims-cc]", "SALES");
  await submit(D, "[data-testid=t6-dims-save]");
  chk("S2.2", "ตั้งโครงการ/ศูนย์ต้นทุนจากหน้าเอกสาร", (await prisma.accountDocument.findUnique({ where: { id: fxDraft.id } })).projectCode === "TRIP-SIMILAN", "TRIP-SIMILAN", null);
  // ORACLE-EDIT (เลน 2 · T6 Job 0 ข้อ 1): แม่แบบของเอกสารนี้ย้ายจากบล็อกบนหน้าเข้าเมนู "พิมพ์ › รูปแบบใบพิมพ์…" — เปิดเมนูก่อนแล้วบันทึกแบบเดิม
  await D.evaluate(() => (document.querySelector("[data-testid=doc-print-menu]") as HTMLElement)?.click());
  await new Promise((r) => setTimeout(r, 300));
  await D.evaluate(() => (document.querySelector("[data-testid=doc-print-style]") as HTMLElement)?.click());
  await D.waitForSelector("[data-testid=t6-print-template]", { timeout: 10_000 });
  await D.select("[data-testid=t6-print-template]", "COMPACT");
  await D.select("[data-testid=t6-print-language]", "EN");
  await submit(D, "[data-testid=t6-print-save]");
  chk("S2.3", "ตั้งแม่แบบของเอกสารนี้จากหน้าเอกสาร", (await prisma.accountDocument.findUnique({ where: { id: fxDraft.id } })).printTemplate === "COMPACT", "COMPACT", null);
  await shot(D, "d-doc-fx-dims-print");
  const editPath = CFG.editorDetailPath(base, "INVOICE", fxDraft.id).replace(/\/?$/, "/edit");
  await go(D, editPath);
  await shot(D, "d-editor-fx-banner");
  chk("S2.4", "ฟอร์มแก้ร่าง: ป้ายบอกราคาเป็น USD + ราคาในฟอร์ม = 850.00 (สกุลเอกสาร)", (await has(D, "[data-testid=editor-fx-banner]")) && (await D.evaluate(() => [...document.querySelectorAll("input")].some((i) => (i as HTMLInputElement).value === "850.00"))) && (await has(D, "[data-testid=tot-fx-note]")), "banner", (await bodyText(D)).slice(0, 300));
  // รับชำระสกุลต่างประเทศ (ใบเปิดค้าง)
  await go(D, det("INVOICE", inv2.id));
  await setVal(D, "[data-testid=t6-fx-pay-amount]", "535.00");
  await setVal(D, "[data-testid=t6-fx-pay-rate]", "39.10");
  await shot(D, "d-doc-fx-payment-form");
  await submit(D, "[data-testid=t6-fx-pay-save]");
  const pp = await prisma.accountDocumentPayment.findFirst({ where: { documentId: inv2.id } });
  await shot(D, "d-doc-fx-payment-done");
  chk("S2.5", "ปุ่มรับชำระสกุลต่างประเทศ: บันทึก + กำไรจากอัตราแลกเปลี่ยน (535 EUR @39.10)", /สกุลต่างประเทศแล้ว/.test(await bodyText(D)) && pp?.fcAmount === 53_500 && pp?.fxGainLoss > 0, "gain", pp && [pp.amount, pp.fxGainLoss]);

  // ═══ S3 สายอนุมัติ PO ═══
  // ORACLE-EDIT (เลน 2 · T6 Job 0 ข้อ 2): ปุ่มอนุมัติชุดเดียวที่หัวเอกสาร (chain-approve · chain-reject · chain-resubmit) แทนแถวปุ่มในบล็อกสายอนุมัติ
  await go(D, det("PURCHASE_ORDER", poId));
  await shot(D, "d-po-approval-pending");
  await submit(D, "[data-testid=chain-approve]");
  const t1 = await bodyText(D);
  chk("S3.1", "เจ้าของกดอนุมัติขั้น 1 (เจ้าของอนุมัติได้ทุกขั้น) → รอขั้นที่ 2", /รอขั้นที่ 2/.test(t1), "step 2", t1.slice(0, 300));
  const M = await pageAs(mgr.id, DESK);
  await go(M, det("PURCHASE_ORDER", poId));
  const mtxt = await bodyText(M);
  await submit(M, "[data-testid=chain-approve]");
  chk("S3.2", "ผู้จัดการคนอื่นกดขั้น 2: ขั้น 2 เป็นของเจ้าของ ⇒ ปฏิเสธ (ข้อความระบบ)", /ต้องอนุมัติโดย|ไม่ได้/.test(await bodyText(M)), "refused", [mtxt.slice(0, 100), (await bodyText(M)).slice(0, 200)]);
  await M.close();
  // ORACLE-EDIT (เลน 2 · T6 Job 0 ข้อ 3): ขั้น 2 = บทบาท OWNER และผู้สร้าง (ผู้จัดการ) อนุมัติของตัวเองไม่ได้ ⇒ ร้านมีผู้อนุมัติคนละคนไม่พอ 2 ขั้น
  //   เดิมข้อนี้ยืนยันว่า "ติดตาย" (เจ้าของกดซ้ำไม่ได้) · เจ้าของสั่งแก้: เจ้าของอนุมัติขั้นที่เหลือแทนได้ (บันทึก "เจ้าของอนุมัติแทนขั้นที่ 2")
  await go(D, det("PURCHASE_ORDER", poId));
  await submit(D, "[data-testid=chain-approve]");
  const t2 = await bodyText(D);
  const ov = await prisma.accountDocApproval.findFirst({ where: { documentId: poId, step: 2, action: "APPROVE" } });
  chk("S3.3", "เจ้าของกดขั้น 2: ผู้อนุมัติไม่พอ ⇒ อนุมัติแทน (บันทึก) · PO อนุมัติ", /อนุมัติครบทุกขั้นแล้ว/.test(t2) && ov?.note === "เจ้าของอนุมัติแทนขั้นที่ 2" && (await prisma.accountDocument.findUnique({ where: { id: poId } })).status === "APPROVED", "override", [t2.slice(0, 200), ov?.note]);
  const po3 = await exp.createPurchaseOrder({ tenantId: tid, systemId: SYS, docType: "PURCHASE_ORDER", contactId: vend.id, vatMode: "EXCLUDE", lines: [{ description: "BCD รุ่น A", qty: 5, unitPrice: 800_000, vatRateBp: 700, productId: prod.id }], createdById: mgr.id });
  const po3Id = po3.id ?? po3.docId;
  await exp.submitForApproval(tid, SYS, po3Id);
  await APC.decideApproval(ctx, po3Id, { userId: owner.id }, "APPROVE");
  const rj = await APC.decideApproval(ctx, po3Id, { userId: owner.id }, "REJECT", "รอใบเสนอราคาที่สอง");
  chk("S3.3b", "เจ้าของตีกลับได้แม้อนุมัติขั้นก่อนแล้ว (ตีกลับไม่ต้องเป็นคนละคน)", rj.ok, "ok", rj);
  await go(D, det("PURCHASE_ORDER", po3Id));
  await shot(D, "d-po-approval-rejected");
  await submit(D, "[data-testid=chain-resubmit]");
  chk("S3.4", "ปุ่มส่งอนุมัติใหม่หลังตีกลับ (หัวเอกสาร)", /ส่งอนุมัติแล้ว/.test(await bodyText(D)), "submitted", (await bodyText(D)).slice(0, 200));
  await D.evaluate(() => (document.querySelector("[data-testid=chain-reject-trigger]") as HTMLElement)?.click());
  await D.waitForSelector("[data-testid=chain-reject-sheet] input[name=note]", { timeout: 10_000 });
  await D.type("[data-testid=chain-reject-sheet] input[name=note]", "ทดสอบตีกลับ");
  await submit(D, "[data-testid=chain-reject-sheet] button[type=submit]");
  chk("S3.5", "ปุ่มไม่อนุมัติขั้นนี้พร้อมเหตุผล (หัวเอกสาร)", /ตีกลับ/.test(await bodyText(D)), "rejected", (await bodyText(D)).slice(0, 200));

  // ═══ S4 ใบรับสินค้า ═══
  const poLines = await prisma.accountDocumentLine.findMany({ where: { documentId: poSmallId } });
  await go(D, det("PURCHASE_ORDER", poSmallId));
  await shot(D, "d-po-gr-form");
  await setVal(D, `[data-testid=t6-gr-qty-${poLines[0].id}]`, "2");
  await submit(D, "[data-testid=t6-gr-create]");
  const grUrl = D.url();
  await shot(D, "d-gr-draft");
  chk("S4.1", "สร้างใบรับสินค้าจากจอ → ไปหน้า GR ร่าง", /goods-receipt\//.test(grUrl) && /สร้างใบรับสินค้าร่างแล้ว/.test(await bodyText(D)), "gr page", grUrl);
  await submit(D, "[data-testid=t6-gr-issue]");
  const grId = grUrl.split("/").pop()!.split("?")[0]!;
  const grDoc = await prisma.accountDocument.findUnique({ where: { id: grId } });
  await shot(D, "d-gr-issued");
  chk("S4.2", "ออกใบรับสินค้าจากจอ: เลข GR · คลัง +2", /ออกใบรับสินค้า/.test(await bodyText(D)) && /^GR/.test(grDoc.docNo ?? "") && (await prisma.invItem.findUnique({ where: { id: item.id } })).onHand === 2, "GR", grDoc?.docNo);
  await submit(D, "[data-testid=t6-gr-to-purchase]");
  await shot(D, "d-purchase-from-gr");
  chk("S4.3", "ปุ่มทำใบซื้อจากใบรับสินค้า → หน้าใบซื้อร่าง", /purchase\//.test(D.url()) && /ใบซื้อร่างจากใบรับสินค้า/.test(await bodyText(D)), "purchase", D.url());
  // GR ที่สองสำหรับปุ่มยกเลิก
  const g2 = await GR.createGoodsReceiptFromPo(ctx, poSmallId, { lines: [{ poLineId: poLines[0].id, qty: 1 }] });
  await GR.issueGoodsReceipt(ctx, g2.id, { actorId: owner.id });
  await go(D, `${base}/goods-receipt/${g2.id}`);
  await setVal(D, "[data-testid=t6-gr-void-reason]", "นับผิด");
  await submit(D, "[data-testid=t6-gr-void]");
  chk("S4.4", "ปุ่มยกเลิกใบรับสินค้า: ยกเลิก + ตัดของออก (คลังกลับเป็น 2)", /ยกเลิกใบรับสินค้าแล้ว/.test(await bodyText(D)) && (await prisma.invItem.findUnique({ where: { id: item.id } })).onHand === 2, "voided", (await bodyText(D)).slice(0, 200));
  await go(D, `${base}/goods-receipt`);
  await shot(D, "d-gr-list");
  const lt = await bodyText(D);
  chk("S4.5", "หน้ารายการใบรับสินค้า: มีเอกสาร · ไม่มีปุ่มสร้างเปล่า · นำเข้าปิด (สร้างจากใบสั่งซื้อเท่านั้น)", /GR-/.test(lt) && !/สร้างใบรับสินค้า/.test(lt) && !(await has(D, 'a[href$="/goods-receipt/new"]')) && !(await has(D, 'a[href*="/import/documents"]')), "list", lt.slice(0, 300));

  // ═══ S5 รายงาน ═══
  await go(D, `${base}/reports/dimensions`);
  await shot(D, "d-report-dimensions");
  chk("S5.1", "รายงานกำไรขาดทุนแยกโครงการ: มีคอลัมน์ TRIP-PHIPHI", /TRIP-PHIPHI/.test(await bodyText(D)), "column", null);
  await setVal(D, "[data-testid=pl-dim-kind]", "costCentre");
  await submit(D, "[data-testid=pl-dim-apply]");
  chk("S5.2", "สลับเป็นศูนย์ต้นทุน → คอลัมน์ SALES", /SALES/.test(await bodyText(D)) && /dim=costCentre/.test(D.url()), "SALES", D.url());
  await go(D, `${base}/reports/fx?asOf=${today}`);
  await setVal(D, "[data-testid=fx-rate-EUR]", "37.90");
  await submit(D, "[data-testid=fx-apply]");
  await shot(D, "d-report-fx");
  chk("S5.3", "รายงานสกุลต่างประเทศ: คำนวณผลต่างที่อัตราปิด 37.90", /37\.900000/.test(await bodyText(D)), "diff", (await bodyText(D)).slice(0, 300));
  await submit(D, "[data-testid=fx-post]");
  const t54 = await bodyText(D);
  chk("S5.4", "ปุ่มบันทึกรายการปรับมูลค่า", /บันทึกรายการปรับมูลค่าแล้ว/.test(t54), "posted", t54.slice(t54.indexOf("ยอดค้าง"), t54.indexOf("ยอดค้าง") + 400));

  // ═══ S6 ใบพิมพ์ (PDF → PNG) ═══
  await pdfShot(D, `/app/sys/${SYS}/account/print/${fxOpen.id}?preview=1&tpl=CLASSIC&lang=EN`, "print-tax-invoice-classic-en");
  await pdfShot(D, `/app/sys/${SYS}/account/print/${fxOpen.id}?preview=1&tpl=STANDARD&lang=TH`, "print-tax-invoice-standard-th");
  await pdfShot(D, `/app/sys/${SYS}/account/print/${grId}?preview=1&lang=EN`, "print-gr-en");
  await pdfShot(D, `/app/sys/${SYS}/account/print/${grId}?preview=1&lang=TH`, "print-gr-th");
  await pdfShot(D, `/app/sys/${SYS}/account/print/${fxDraft.id}?preview=1`, "print-invoice-draft-compact-en");
  const ptxt = await (async () => { await go(D, `/app/sys/${SYS}/account/print/${fxOpen.id}?preview=1&tpl=CLASSIC&lang=EN`); return bodyText(D); })();
  chk("S6.1", "ใบกำกับอังกฤษ: Tax Invoice · Head Office · 1 EUR = 38.4521 THB · Amount in words · ฿ บาท", /Tax Invoice/.test(ptxt) && /Head Office/.test(ptxt) && !/สำนักงานใหญ่/.test(ptxt) && /1 EUR = 38\.4521 THB/.test(ptxt) && /Amount in words/.test(ptxt) && /Baht/.test(ptxt), "EN", ptxt.slice(0, 500));

  // ═══ S7 มือถือ ═══
  const Mo = await pageAs(owner.id, MOB);
  for (const [name, path] of [["m-settings-advanced", `${base}/settings/advanced`], ["m-doc-fx", det("TAX_INVOICE", fxOpen.id)], ["m-po-gr", det("PURCHASE_ORDER", poSmallId)], ["m-gr-detail", `${base}/goods-receipt/${grId}`], ["m-report-dimensions", `${base}/reports/dimensions`], ["m-report-fx", `${base}/reports/fx`]] as const) {
    await go(Mo, path);
    await shot(Mo, name);
  }
  const overflow = await Mo.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  chk("S7.1", "มือถือ: หน้าสุดท้ายไม่ล้นแนวนอนเกิน 8px", overflow <= 8, "≤8", overflow);
  writeFileSync(`${OUT}/shots.json`, JSON.stringify(shots, null, 2));
} catch (e) {
  console.error(e);
  chk("X", "ไม่มี exception", false, "no throw", String(e));
} finally {
  await browser.close().catch(() => null);
  try { (await import("node:fs")).unlinkSync("/root/t6a-upload-stamp.png"); } catch { /* ไม่มีไฟล์ */ }
  for (const t of tokens) await prisma.session.deleteMany({ where: { tokenHash: sha256(t) } }).catch(() => null);
  if (!KEEP && tid) await purgeTenant(tid).catch(() => null);
  if (!KEEP) for (const u of users) await prisma.user.deleteMany({ where: { id: u } }).catch(() => null);
  const failed = cks.filter((c) => !c.ok).map((c) => c.id);
  console.log(`shots: ${shots.length} → ${OUT}`);
  console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, findings: failed })}`);
  await prisma.$disconnect();
  process.exit(failed.length ? 1 : 0);
}
