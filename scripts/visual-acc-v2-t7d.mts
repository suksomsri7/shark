// visual-acc-v2-t7d.mts — ดูจอจริงของรอบ T7d (เลน 1 · 19 พ.ย. · ACC T7.9 Job C): พักการตามหนี้ (เมนู ⋯ → ฟอร์ม → แถบ → เลิกพัก) ·
//   อายุหนี้แสดงชิปใบพัก (ยอดไม่ถูกตัด) · การ์ดงานวันนี้โหลดใหม่เองหลังยืนยันในแผงผู้ช่วย (ไม่รีโหลดหน้า) · การ์ด MCP ชิปสถานะต่อคีย์
// ภาพ .qc-shots/acc-v2/t7d/ (เดสก์ท็อป 1440 + มือถือ 390 · deviceScaleFactor 1) · เซิร์ฟเวอร์ QC ที่ QC_BASE (ปริยาย :3216) เปิด SHARK_AI_MOCK=1
// ร้านของตัวเอง (สร้างในสคริปต์ · ลบทิ้งท้าย เว้น KEEP=1) · ไม่มีโมเดลจริง · ไม่ส่งอีเมล
// Job B (T6.2) ไม่มีจอใหม่ — ไม่ได้สร้างไฟล์ยื่น (ledger/wo-notes/T6.2.md)
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/visual-acc-v2-t7d.mts
process.env.SHARK_AI_MOCK = "1";
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("visual-acc-v2-t7d");
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, act?: unknown) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — ${JSON.stringify(act)?.slice(0, 500)}`}`);
};
const ROOT = process.cwd();
const OUT = join(ROOT, ".qc-shots/acc-v2/t7d");
mkdirSync(OUT, { recursive: true });
const BASE = process.env.QC_BASE ?? "http://127.0.0.1:3216";
const { prisma } = (await import("@/lib/core/db" as string)) as Any;
const ak = (await import("@/lib/api-keys/service" as string)) as Any;
const scopesMod = (await import("@/lib/api-keys/scopes" as string)) as Any;
const F = (await import("./qc-acc-v2-wht-fixture.mts" as string)) as Any;
const acc = (await import("@/lib/modules/account/service" as string)) as Any;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const S = await F.setupWhtShop("QC T7d ภาพ", "qc-t7d-vis");
const T = S.tid as string;
const SYS = S.SYS as string;
const ownerM: Any = { role: "OWNER", unitAccess: ["*"], permissions: {} };
const SHOP_TAX = (await acc.getSettings(T, SYS)).taxId as string;
// บิลในกล่อง 1 ใบ (อ่านแล้ว) — ใช้ดูการ์ดงานวันนี้โหลดใหม่หลังยืนยัน
await prisma.accountAttachment.create({ data: { tenantId: T, systemId: SYS, fileName: "vis-air.jpg", fileUrl: "https://qc.local/vis-air.jpg", mimeType: "image/jpeg", sizeBytes: 100, status: "UNLINKED", source: "CHAT", aiStatus: "DONE", aiExtract: { vendorName: S.vJur.name, vendorTaxId: S.vJur.taxId, branchCode: "00000", invoiceNo: "AS-91", issueDate: "2026-11-10", currency: "THB", subtotalSatang: 1_000_000, vatSatang: 70_000, vatRateBp: 700, totalSatang: 1_070_000, whtSatang: null, lineItems: [], docKind: "TAX_INVOICE", confidence: 0.95, notes: null, buyerName: "หักภาษี ทดสอบ จำกัด", buyerTaxId: SHOP_TAX } } });
// ลูกหนี้เกินกำหนด
await prisma.accountContact.update({ where: { id: S.cust.id }, data: { email: "ar@qc.local" } });
const inv = await acc.createDocument({ tenantId: T, systemId: SYS, docType: "INVOICE", contactId: S.cust.id, issueDate: new Date("2026-10-01T10:00:00+07:00"), dueDate: new Date("2026-10-15T10:00:00+07:00"), vatMode: "NONE", lines: [{ description: "ค่าบริการ", qty: 1, unitPrice: 450_000, vatRateBp: 0, lineKind: "SERVICE" }] });
const ir = await acc.issueDocument(T, SYS, inv.id, { ack: { codes: ["TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "BUYER_TAX_ID_MISSING", "RECEIPT_SELLER_TAX_ID_MISSING"], actorId: S.owner.id, actorType: "USER", via: "screen" } });
if (!ir.ok) throw new Error(`issue: ${ir.reason}`);

// ผู้ดูจอ (เจ้าของ)
const stamp = Date.now().toString(36);
const viewer = await prisma.user.create({ data: { email: `qc-vis-t7d-${stamp}@qc.local`, name: "ผู้ตรวจจอ T7d" } });
await prisma.membership.create({ data: { userId: viewer.id, tenantId: T, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
const token = `qcvist7d${stamp}${Math.random().toString(36).slice(2)}`;
const ttl = new Date(Date.now() + 3 * 3600_000);
await prisma.session.create({ data: { userId: viewer.id, tokenHash: createHash("sha256").update(token).digest("hex"), userAgent: "visual-acc-v2-t7d", idleExpiresAt: ttl, expiresAt: ttl } });

// คีย์ 3 ใบ: เปิด MCP · ปิด MCP · เพิกถอนแล้ว
const kOn = await ak.createApiKey({ tenantId: T }, "ผู้ช่วยบนคอมพิวเตอร์", { scopes: scopesMod.expandBundles(["accountant"]), systemId: SYS });
await prisma.apiKey.update({ where: { id: kOn.id }, data: { mcpEnabledAt: new Date() } });
await ak.createApiKey({ tenantId: T }, "แอปขายหน้าร้าน", { scopes: scopesMod.expandBundles(["read-only"]), systemId: SYS });
const kRev = await ak.createApiKey({ tenantId: T }, "คีย์เก่า", { scopes: scopesMod.expandBundles(["read-only"]), systemId: SYS });
await prisma.apiKey.update({ where: { id: kRev.id }, data: { revokedAt: new Date() } });

const pptr = await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string);
const browser = await pptr.default.launch({ executablePath: "/usr/bin/chromium-browser", args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=${ROOT}/.qc-shots/chr-t7d-${process.pid}`] });
const host = new URL(BASE).hostname;
const open = async (path: string, w = 1440) => {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument("window.__name = window.__name || ((f) => f);");
  await page.setViewport({ width: w, height: w > 500 ? 900 : 844, deviceScaleFactor: 1 });
  await page.setCookie({ name: "shark_session", value: token, domain: host, path: "/" }, { name: "shark_tenant", value: T, domain: host, path: "/" });
  const errs: string[] = [];
  page.on("pageerror", (e: Any) => errs.push(String(e).slice(0, 200)));
  const r = await page.goto(BASE + path, { waitUntil: "networkidle2", timeout: 180_000 });
  return { page, status: r?.status() ?? 0, errs };
};
const shot = async (page: Any, name: string, full = true) => {
  await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: full });
  writeFileSync(join(OUT, `${name}.txt`), await page.evaluate(() => document.body.innerText));
};
const text = (page: Any) => page.evaluate(() => document.body.innerText) as Promise<string>;
const clickMenuItem = async (page: Any, label: string) => {
  await page.click("[data-testid=doc-more-actions] button");
  await sleep(600);
  const [a] = await page.$$(`xpath/.//a[contains(., '${label}')] | .//button[contains(., '${label}')]`);
  if (a) await a.click();
  return !!a;
};
const base = `/app/sys/${SYS}/account`;
const DEC = (await import("@/lib/modules/account/doc-editor-config" as string)) as Any;
const docPath = DEC.editorDetailPath(base, "INVOICE", inv.id) as string;

try {
  // ═══ S1 พักการตามหนี้ ═══
  console.log("\nS1 พักการตามหนี้ (หน้าเอกสาร)");
  const detailPath = docPath;
  for (const w of [390, 1440]) { // มือถือก่อน (เปิดฟอร์มดูเฉย ๆ) · เดสก์ท็อปกดพักจริง
    const sfx = w > 500 ? "d" : "m";
    const { page, status, errs } = await open(detailPath, w);
    const found = await clickMenuItem(page, "พักการตามหนี้…");
    await page.waitForSelector("[data-testid=collection-hold-form]", { timeout: 15_000 }).catch(() => undefined);
    await shot(page, `s1-hold-form-${sfx}`, sfx === "m");
    chk(`S1.1${sfx}`, `(${sfx}) ⋯ มี "พักการตามหนี้…" → ฟอร์มเหตุผลเปิด`, status === 200 && found && !!(await page.$("[data-testid=collection-hold-form]")) && errs.length === 0, { status, found, errs });
    if (sfx === "d" && !(await page.$("[data-testid=collection-hold-reason]"))) {
      // ฟอร์มไม่เปิด = S1.1 แดงแล้ว · ตั้งธงผ่านบริการเพื่อเดินส่วนที่เหลือต่อ (S1.2 จะแดงด้วยเพราะไม่ได้ผ่านจอ)
      const CH = (await import("@/lib/modules/account/collection-hold" as string)) as Any;
      console.log("hold via service:", JSON.stringify(await CH.setCollectionHold({ tenantId: T, systemId: SYS }, inv.id, { hold: true, reason: "ลูกค้าแจ้งว่ายอดไม่ตรง รอตรวจสอบ", actorId: viewer.id })));
      chk("S1.2", "กดพักผ่านจอ", false, "ฟอร์มไม่เปิด — ตั้งผ่านบริการแทนเพื่อเดินต่อ");
    } else if (sfx === "d") {
      await page.type("[data-testid=collection-hold-reason]", "ลูกค้าแจ้งว่ายอดไม่ตรง รอตรวจสอบ");
      await Promise.all([page.waitForNavigation({ waitUntil: "networkidle2", timeout: 60_000 }).catch(() => undefined), page.click("[data-testid=collection-hold-submit]")]);
      await sleep(1500);
      await shot(page, "s1-hold-active-d");
      const row = await prisma.accountDocument.findUnique({ where: { id: inv.id }, select: { collectionHoldAt: true, collectionHoldReason: true, collectionHoldById: true } });
      const t = await text(page);
      chk("S1.2", "กดพัก → ธงในสมุด (เหตุผล · ผู้ตั้ง = ผู้ดูจอ) · แถบเหลือง 'พักการตามหนี้อยู่' + ชื่อผู้ตั้ง · ข้อความสำเร็จ", !!row?.collectionHoldAt && row?.collectionHoldReason === "ลูกค้าแจ้งว่ายอดไม่ตรง รอตรวจสอบ" && row?.collectionHoldById === viewer.id && /พักการตามหนี้อยู่/.test(t) && /ผู้ตรวจจอ T7d/.test(t) && !!(await page.$("[data-testid=collection-hold-active]")), { row, t: t.slice(0, 400) });
    }
    await page.close();
  }
  {
    const { page, errs } = await open(detailPath, 390);
    await shot(page, "s1-hold-active-m");
    await page.click("[data-testid=doc-more-actions] button");
    await sleep(600);
    const menuT = await text(page);
    await shot(page, "s1-hold-menu-m", false);
    chk("S1.3m", "(m) แถบพักการตามหนี้แสดงบนมือถือ · ⋯ มี 'เลิกพักการตามหนี้' (ไม่มี 'พักการตามหนี้…' ซ้ำ)", !!(await page.$("[data-testid=collection-hold-active]")) && /เลิกพักการตามหนี้/.test(menuT) && !/พักการตามหนี้…/.test(menuT) && errs.length === 0, { errs });
    await page.close();
  }
  // ═══ S2 อายุหนี้ ═══
  console.log("\nS2 อายุหนี้แสดงใบพัก");
  for (const w of [1440, 390]) {
    const sfx = w > 500 ? "d" : "m";
    const { page, status, errs } = await open(`${base}/aging`, w);
    await shot(page, `s2-aging-held-${sfx}`);
    const chip = await page.$(`[data-testid=aging-held-${S.cust.id}]`);
    const t = await text(page);
    chk(`S2.1${sfx}`, `(${sfx}) อายุหนี้: แถวลูกค้ายังมียอด 4,500.00 · ชิป "พักการตามหนี้ 1 ใบ"`, status === 200 && !!chip && /พักการตามหนี้ 1 ใบ/.test(t) && /4,500\.00/.test(t) && errs.length === 0, { status, errs, t: t.slice(0, 300) });
    await page.close();
  }
  // ═══ S3 เลิกพัก ═══
  {
    const { page } = await open(detailPath);
    await Promise.all([page.waitForNavigation({ waitUntil: "networkidle2", timeout: 60_000 }).catch(() => undefined), page.click("[data-testid=collection-hold-clear]")]);
    await sleep(1500);
    await shot(page, "s3-hold-cleared-d");
    const row = await prisma.accountDocument.findUnique({ where: { id: inv.id }, select: { collectionHoldAt: true } });
    const log = await prisma.auditLog.count({ where: { tenantId: T, targetId: inv.id, action: { in: ["account.document.collection_hold", "account.document.collection_hold_clear"] } } });
    chk("S3.1", "กดเลิกพัก → ธงหาย · แถบหาย · AuditLog 2 แถว (ตั้ง + เลิก)", !row?.collectionHoldAt && !(await page.$("[data-testid=collection-hold-active]")) && log === 2 && /เลิกพักการตามหนี้แล้ว/.test(await text(page)), { row, log });
    await page.close();
  }
  // ═══ S4 การ์ดงานวันนี้โหลดใหม่หลังยืนยันในแผง ═══
  console.log("\nS4 การ์ดงานวันนี้โหลดใหม่เอง");
  {
    const { page, errs } = await open(base);
    await page.waitForSelector("[data-testid=digest-inbox-drafts]", { timeout: 60_000 });
    const card = await page.$("[data-testid=dash-daily-digest]");
    if (card) await card.screenshot({ path: join(OUT, "s4-digest-before-d.png") });
    const navMark = await page.evaluate(() => { (window as Any).__noReload = 1; return 1; });
    const groups0 = await page.$$eval("[data-testid=digest-item]", (xs: Element[]) => xs.map((x) => x.getAttribute("data-group")));
    await page.click("[data-testid=digest-inbox-drafts]");
    await sleep(8000);
    const one = await page.$("[data-testid=ai-batch-confirm-all]");
    if (one) await one.click();
    else {
      const [b] = await page.$$("xpath/.//button[contains(., 'ยืนยัน')]");
      if (b) await b.click();
    }
    await sleep(9000);
    const rev = await page.$eval("[data-testid=dash-daily-digest]", (x: Element) => x.getAttribute("data-rev")).catch(() => null);
    const groups1 = await page.$$eval("[data-testid=digest-item]", (xs: Element[]) => xs.map((x) => x.getAttribute("data-group")));
    const still = await page.evaluate(() => (window as Any).__noReload === 1);
    const card2 = await page.$("[data-testid=dash-daily-digest]");
    if (card2) await card2.screenshot({ path: join(OUT, "s4-digest-after-d.png") });
    await shot(page, "s4-home-after-confirm-d", false);
    const docs = await prisma.accountDocument.count({ where: { systemId: SYS, source: "INBOX" } });
    chk("S4.1", "ยืนยันข้อเสนอบิลในแผง → รายจ่ายเกิด · การ์ดโหลดใหม่ (data-rev ≥ 1) · กลุ่ม 'บิลในกล่อง' หายไป · หน้าไม่รีโหลด", navMark === 1 && docs === 1 && Number(rev) >= 1 && groups0.includes("INBOX") && !groups1.includes("INBOX") && still && errs.length === 0, { rev, groups0, groups1, still, docs, errs });
    await page.close();
  }
  {
    const { page } = await open(base, 390);
    await page.waitForSelector("[data-testid=dash-daily-digest]", { timeout: 60_000 }).catch(() => undefined);
    await sleep(3000);
    const card = await page.$("[data-testid=dash-daily-digest]");
    if (card) await card.screenshot({ path: join(OUT, "s4-digest-after-m.png") });
    chk("S4.2m", "(m) การ์ดงานวันนี้หลังยืนยัน (ไม่มีบิลในกล่องค้าง)", !!card, "");
    await page.close();
  }
  // ═══ S5 ชิปสถานะ MCP ต่อคีย์ ═══
  console.log("\nS5 การ์ด MCP ชิปสถานะ");
  for (const w of [1440, 390]) {
    const sfx = w > 500 ? "d" : "m";
    const { page, status, errs } = await open(`${base}/settings/connections?s=api`, w);
    const card = await page.$("[data-testid=mcp-card]");
    if (card) await card.screenshot({ path: join(OUT, `s5-mcp-chips-${sfx}.png`) });
    await shot(page, `s5-connections-api-${sfx}`);
    const chips = await page.$$eval("[data-testid=mcp-key-status]", (xs: Element[]) => xs.map((x) => `${x.getAttribute("data-status")}:${(x as HTMLElement).innerText}`));
    chk(`S5.1${sfx}`, `(${sfx}) ชิปต่อคีย์: ใช้ MCP ได้ · ปิด MCP อยู่ · เพิกถอนแล้ว`, status === 200 && chips.some((c: string) => c.startsWith("on:ใช้ MCP ได้")) && chips.some((c: string) => c.startsWith("off:ปิด MCP อยู่")) && chips.some((c: string) => c.startsWith("revoked:เพิกถอนแล้ว")) && errs.length === 0, { status, chips, errs });
    await page.close();
  }
  {
    const { page } = await open(`${base}/settings/connections?s=api`);
    const off = await page.$$("[data-testid=mcp-key][data-enabled='0'] [data-testid=mcp-key-toggle]:not([disabled])");
    if (off[0]) await off[0].click();
    await sleep(3000);
    const chips = await page.$$eval("[data-testid=mcp-key-status]", (xs: Element[]) => xs.map((x) => x.getAttribute("data-status")));
    await shot(page, "s5-mcp-toggled-d");
    chk("S5.2", "กดเปิด MCP คีย์ที่ปิด → ชิปเปลี่ยนเป็น 'ใช้ MCP ได้' (2 ใบ) · คีย์เพิกถอนกดไม่ได้", chips.filter((c: string) => c === "on").length === 2 && (await page.$$("[data-testid=mcp-key-toggle][disabled]")).length === 1, chips);
    await page.close();
  }
} catch (e) {
  chk("CRASH", "จบ", false, e instanceof Error ? (e.stack ?? e.message).slice(0, 800) : String(e));
} finally {
  await browser.close().catch(() => undefined);
  if (process.env.KEEP !== "1") {
    try { await prisma.session.deleteMany({ where: { userId: viewer.id } }); } catch {}
    try { await prisma.membership.deleteMany({ where: { userId: viewer.id } }); } catch {}
    try { await prisma.apiKey.deleteMany({ where: { tenantId: T } }); } catch {}
    try { await F.purgeTenant(prisma, T); } catch {}
    try { await prisma.user.delete({ where: { id: viewer.id } }); } catch {}
  }
  await prisma.$disconnect();
}
const f = cks.filter((c) => !c.ok);
console.log(`\n===== visual T7d =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length ? 1 : 0);
