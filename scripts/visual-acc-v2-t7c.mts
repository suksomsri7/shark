// visual-acc-v2-t7c.mts — ดูจอจริงของรอบ T7c (เลน 1 · 19 พ.ย.): วงเงินของเลขา · การ์ดงานวันนี้ · บิลในกล่อง → ข้อเสนอ → ยืนยัน ·
//   ตามหนี้ (ข้อเสนอ — ไม่กดส่ง) · ตั้งค่า MCP (เปิด · คัดลอก · ข้อเสนอจากผู้ช่วยภายนอก → ยืนยัน) · ชุดข้อเสนอที่ใบหนึ่งล้มแล้วใบที่พึ่งกันถูกข้าม
// ภาพ .qc-shots/acc-v2/t7c/ (เดสก์ท็อป 1440 + มือถือ 390 · deviceScaleFactor 1) · เซิร์ฟเวอร์ QC ที่ QC_BASE (ปริยาย :3216) เปิด SHARK_AI_MOCK=1
// ร้านของตัวเอง (สร้างใน สคริปต์ · ลบทิ้งท้าย เว้น KEEP=1) · ไม่มีโมเดลจริง · ไม่ส่งอีเมล (ไม่กดยืนยันการเตือนชำระ)
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/visual-acc-v2-t7c.mts
process.env.SHARK_AI_MOCK = "1";
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("visual-acc-v2-t7c");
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
const OUT = join(ROOT, ".qc-shots/acc-v2/t7c");
mkdirSync(OUT, { recursive: true });
const BASE = process.env.QC_BASE ?? "http://127.0.0.1:3216";
const { prisma } = (await import("@/lib/core/db" as string)) as Any;
const owner2 = (await import("@/lib/ai/conversation-owner" as string)) as Any;
const toolsAcc = (await import("@/lib/ai/tools-account" as string)) as Any;
const ak = (await import("@/lib/api-keys/service" as string)) as Any;
const scopesMod = (await import("@/lib/api-keys/scopes" as string)) as Any;
const mcpRoute = (await import("@/app/api/v1/account/mcp/route" as string)) as Any;
const F = (await import("./qc-acc-v2-wht-fixture.mts" as string)) as Any;
const acc = (await import("@/lib/modules/account/service" as string)) as Any;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

const S = await F.setupWhtShop("QC T7c ภาพ", "qc-t7c-vis");
const T = S.tid as string;
const SYS = S.SYS as string;
const ownerM: Any = { role: "OWNER", unitAccess: ["*"], permissions: {} };
const SHOP_TAX = (await acc.getSettings(T, SYS)).taxId as string;
// บิลในกล่อง 2 ใบ (อ่านแล้ว)
for (const [file, no, total, buyer] of [["vis-air.jpg", "AS-77", 1_070_000, true], ["vis-ice.jpg", "N-8", 30_000, false]] as const) {
  await prisma.accountAttachment.create({ data: { tenantId: T, systemId: SYS, fileName: file, fileUrl: `https://qc.local/${file}`, mimeType: "image/jpeg", sizeBytes: 100, status: "UNLINKED", source: "CHAT", aiStatus: "DONE", aiExtract: { vendorName: buyer ? S.vJur.name : "ร้านน้ำแข็ง", vendorTaxId: buyer ? S.vJur.taxId : null, branchCode: "00000", invoiceNo: no, issueDate: "2026-11-10", currency: "THB", subtotalSatang: buyer ? 1_000_000 : 30_000, vatSatang: buyer ? 70_000 : 0, vatRateBp: buyer ? 700 : 0, totalSatang: total, whtSatang: null, lineItems: [], docKind: buyer ? "TAX_INVOICE" : "RECEIPT", confidence: 0.95, notes: null, ...(buyer ? { buyerName: "หักภาษี ทดสอบ จำกัด", buyerTaxId: SHOP_TAX } : {}) } } });
}
// ลูกหนี้เกินกำหนด (มีอีเมล)
await prisma.accountContact.update({ where: { id: S.cust.id }, data: { email: "ar@qc.local" } });
const inv = await acc.createDocument({ tenantId: T, systemId: SYS, docType: "INVOICE", contactId: S.cust.id, issueDate: new Date("2026-10-01T10:00:00+07:00"), dueDate: new Date("2026-10-15T10:00:00+07:00"), vatMode: "NONE", lines: [{ description: "ค่าบริการ", qty: 1, unitPrice: 450_000, vatRateBp: 0, lineKind: "SERVICE" }] });
const ir = await acc.issueDocument(T, SYS, inv.id, { ack: { codes: ["TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "BUYER_TAX_ID_MISSING", "RECEIPT_SELLER_TAX_ID_MISSING"], actorId: S.owner.id, actorType: "USER", via: "screen" } });
if (!ir.ok) throw new Error(`issue: ${ir.reason}`);

// ผู้ดูจอ (เจ้าของ)
const stamp = Date.now().toString(36);
const viewer = await prisma.user.create({ data: { email: `qc-vis-t7c-${stamp}@qc.local`, name: "ผู้ตรวจจอ T7c" } });
await prisma.membership.create({ data: { userId: viewer.id, tenantId: T, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
const token = `qcvist7c${stamp}${Math.random().toString(36).slice(2)}`;
const ttl = new Date(Date.now() + 3 * 3600_000);
await prisma.session.create({ data: { userId: viewer.id, tokenHash: createHash("sha256").update(token).digest("hex"), userAgent: "visual-acc-v2-t7c", idleExpiresAt: ttl, expiresAt: ttl } });
const vActor = { kind: "member" as const, tenantId: T, userId: viewer.id, membership: ownerM };

// คีย์ MCP + ข้อเสนอจากผู้ช่วยภายนอก 1 ใบ
const key = await ak.createApiKey({ tenantId: T }, "ผู้ช่วยบนคอมพิวเตอร์", { scopes: scopesMod.expandBundles(["accountant"]), systemId: SYS });
await ak.createApiKey({ tenantId: T }, "แอปขายหน้าร้าน", { scopes: scopesMod.expandBundles(["read-only"]), systemId: SYS });
await prisma.apiKey.update({ where: { id: key.id }, data: { mcpEnabledAt: new Date() } });
const mcpRes = await mcpRoute.POST(new Request("http://qc.local/api/v1/account/mcp", { method: "POST", headers: { authorization: `Bearer ${key.rawKey}`, "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "account_create_contact", arguments: { kind: "VENDOR", name: "ผู้ขายจากผู้ช่วยภายนอก" } } }) }));
const mcpJson = await mcpRes.json();
chk("S0", "ตั้งต้น: ผู้ช่วยภายนอกสร้างข้อเสนอผ่าน MCP ได้ 1 ใบ", mcpJson?.result?.structuredContent?.pendingConfirmation === true, mcpJson);

// ชุดข้อเสนอในบทสนทนาของผู้ดูจอ: ใบ 1 ล้ม (JV ไม่มีจริง) · ใบ 2 อิสระ · ใบ 3 ปิดงวด (พึ่งทุกใบก่อนหน้า)
const conv = await prisma.aiConversation.create({ data: { id: owner2.newConversationId({ tenantId: T, actor: vActor }), tenantId: T, title: "ปิดเดือน 2026-07" } });
const batch = await toolsAcc.proposeBatch({ tenantId: T, actor: vActor, conversationId: conv.id }, { batchTitle: "ปิดเดือน 2026-07 (ภาพ)", proposals: [
  { tool: "account_approve_journal", args: { journalId: "qc-vis-no-such-jv" }, title: "อนุมัติ JV (ไม่มีจริง — ล้ม)" },
  { tool: "account_create_contact", args: { kind: "VENDOR", name: "ผู้ขาย อิสระ (ภาพ)" }, title: "เพิ่มผู้ขายอิสระ" },
  { tool: "account_close_period", args: { periodKey: "2026-07" }, title: "ปิดงวด 2026-07" },
] }, { viewer: ownerM, askerUserId: viewer.id });

const pptr = await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string);
const browser = await pptr.default.launch({ executablePath: "/usr/bin/chromium-browser", args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=${ROOT}/.qc-shots/chr-t7c-${process.pid}`] });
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
const clickText = async (page: Any, label: string) => {
  const [b] = await page.$$(`xpath/.//button[contains(., '${label}')]`);
  if (b) await b.click();
  return !!b;
};
const base = `/app/sys/${SYS}/account`;

try {
  // ═══ S1 วงเงินของเลขา ═══
  console.log("\nS1 วงเงินของเลขา");
  for (const w of [1440, 390]) {
    const sfx = w > 500 ? "d" : "m";
    const { page, status, errs } = await open(`${base}/settings/permissions?s=assistant`, w);
    await shot(page, `s1-assistant-limits-${sfx}`);
    const rows = await page.$$eval("[data-testid=assistant-limit-row]", (xs: Element[]) => xs.map((x) => x.getAttribute("data-role")));
    chk(`S1.1${sfx}`, `(${sfx}) หัวข้อ "วงเงินของเลขา": แถวต่อบทบาท (เจ้าของ ผู้จัดการ …) · ค่าเริ่ม "ตามวงเงินอนุมัติของบทบาท" · ไม่มี error`, status === 200 && rows.includes("OWNER") && rows.includes("MANAGER") && /ตามวงเงินอนุมัติของบทบาท/.test(await text(page)) && errs.length === 0, { status, rows, errs });
    await page.close();
  }
  {
    const { page } = await open(`${base}/settings/permissions?s=assistant`);
    const row = await page.$("[data-role=MANAGER]");
    await (await row!.$("[data-testid=assistant-limit-amount]"))!.click();
    const inp = await row!.$("[data-testid=assistant-limit-amount-input]");
    await inp!.click({ clickCount: 3 });
    await inp!.type("2500");
    await (await row!.$("[data-testid=assistant-limit-save]"))!.click();
    await sleep(3000);
    await shot(page, "s1-assistant-limits-saved-d");
    const st = await prisma.accountSettings.findFirst({ where: { systemId: SYS }, select: { assistantLimits: true } });
    chk("S1.2", "ตั้งผู้จัดการ 2,500 บาท → บันทึกแล้ว (ค่าในสมุด 250000 สตางค์) · ข้อความบันทึกแล้ว", (st?.assistantLimits as Any)?.MANAGER === 250_000 && /บันทึกแล้ว/.test(await text(page)), st);
    await (await row!.$("[data-testid=assistant-limit-unlimited]"))!.click();
    await (await row!.$("[data-testid=assistant-limit-save]"))!.click();
    await sleep(2500);
    const st2 = await prisma.accountSettings.findFirst({ where: { systemId: SYS }, select: { assistantLimits: true } });
    await (await row!.$("[data-testid=assistant-limit-default]"))!.click();
    await (await row!.$("[data-testid=assistant-limit-save]"))!.click();
    await sleep(2500);
    const st3 = await prisma.accountSettings.findFirst({ where: { systemId: SYS }, select: { assistantLimits: true } });
    chk("S1.3", "ไม่จำกัด → null · กลับค่าเริ่ม → ล้างค่า", (st2?.assistantLimits as Any)?.MANAGER === null && !("MANAGER" in ((st3?.assistantLimits as Any) ?? {})), { st2, st3 });
    await page.close();
  }

  // ═══ S2 การ์ดงานวันนี้ + บิล → ข้อเสนอ → ยืนยัน ═══
  console.log("\nS2 งานวันนี้ของเลขา");
  for (const w of [1440, 390]) {
    const sfx = w > 500 ? "d" : "m";
    const { page, errs } = await open(base, w);
    await page.waitForSelector("[data-testid=digest-items]", { timeout: 60_000 }).catch(() => undefined);
    const card = await page.$("[data-testid=dash-daily-digest]");
    if (card) await card.screenshot({ path: join(OUT, `s2-digest-card-${sfx}.png`) });
    await shot(page, `s2-home-${sfx}`);
    const groups = await page.$$eval("[data-testid=digest-item]", (xs: Element[]) => xs.map((x) => x.getAttribute("data-group")));
    chk(`S2.1${sfx}`, `(${sfx}) การ์ดงานวันนี้: บิลในกล่อง · ลูกหนี้เกินกำหนด · ปุ่มให้เลขาทำ 2 ปุ่ม`, groups.includes("INBOX") && groups.includes("RECEIVABLE") && !!(await page.$("[data-testid=digest-inbox-drafts]")) && !!(await page.$("[data-testid=digest-collections]")) && errs.length === 0, { groups, errs });
    await page.close();
  }
  {
    const { page, errs } = await open(base);
    await page.waitForSelector("[data-testid=digest-inbox-drafts]", { timeout: 60_000 });
    const before = await prisma.accountDocument.count({ where: { systemId: SYS, source: "INBOX" } });
    await page.click("[data-testid=digest-inbox-drafts]");
    await sleep(8000);
    await shot(page, "s2-inbox-proposals-panel-d", false);
    const t = await text(page);
    chk("S2.2", "ให้เลขาร่างรายจ่ายจากบิล → แผงผู้ช่วยเปิด · ข้อเสนอ 2 ใบ (ชุด) · ยังไม่มีเอกสาร", /เตรียมข้อเสนอ 2 รายการ/.test(t) && /บันทึกค่าใช้จ่ายจากบิล/.test(t) && (await prisma.accountDocument.count({ where: { systemId: SYS, source: "INBOX" } })) === before && errs.length === 0, { t: t.slice(-600), errs });
    const all = await page.$("[data-testid=ai-batch-confirm-all]");
    if (all) await all.click();
    await sleep(8000);
    await shot(page, "s2-inbox-confirmed-d", false);
    const docs = await prisma.accountDocument.findMany({ where: { systemId: SYS, source: "INBOX" }, select: { grandTotal: true, inputVatStatus: true } });
    chk("S2.3", "กดยืนยันทั้งชุดบนแผง → รายจ่าย 2 ใบ (10,700 เคลม · 300 ไม่มี VAT)", docs.length === 2 && docs.some((d: Any) => d.grandTotal === 1_070_000 && d.inputVatStatus === "CLAIM") && docs.some((d: Any) => d.grandTotal === 30_000), docs);
    await page.close();
  }
  // ═══ S3 ตามหนี้ (ข้อเสนอ — ไม่กดส่ง) ═══
  console.log("\nS3 ตามหนี้");
  for (const w of [1440, 390]) {
    const sfx = w > 500 ? "d" : "m";
    const { page, errs } = await open(base, w);
    await page.waitForSelector("[data-testid=digest-collections]", { timeout: 60_000 });
    await page.click("[data-testid=digest-collections]");
    await sleep(7000);
    await shot(page, `s3-collections-panel-${sfx}`, false);
    const t = await text(page);
    chk(`S3.1${sfx}`, `(${sfx}) ให้เลขาตามหนี้ → แผงผู้ช่วยมีข้อเสนอส่งอีเมลเตือนชำระ (ยังไม่ส่ง)`, /ส่งอีเมลเตือนชำระ/.test(t) && (await prisma.auditLog.count({ where: { tenantId: T, action: "account.doc.remind" } })) === 0 && errs.length === 0, { t: t.slice(-500), errs });
    await page.close();
  }
  // ═══ S4 ตั้งค่า MCP ═══
  console.log("\nS4 ตั้งค่า MCP");
  for (const w of [1440, 390]) {
    const sfx = w > 500 ? "d" : "m";
    const { page, status, errs } = await open(`${base}/settings/connections?s=api`, w);
    const card = await page.$("[data-testid=mcp-card]");
    if (card) await card.screenshot({ path: join(OUT, `s4-mcp-card-${sfx}.png`) });
    await shot(page, `s4-connections-api-${sfx}`);
    const keys = await page.$$eval("[data-testid=mcp-key]", (xs: Element[]) => xs.map((x) => x.getAttribute("data-enabled")));
    const cfg = await page.$eval("[data-testid=mcp-config]", (x: Element) => (x as HTMLElement).innerText).catch(() => "");
    chk(`S4.1${sfx}`, `(${sfx}) การ์ด MCP: คีย์ 2 ใบ (เปิด 1) · ค่าเชื่อมต่อมี url /api/v1/account/mcp + X-Shark-System · ข้อเสนอรอยืนยัน 1`, status === 200 && keys.length === 2 && keys.filter((k: string) => k === "1").length === 1 && /\/api\/v1\/account\/mcp/.test(cfg) && cfg.includes(SYS) && (await page.$$("[data-testid=mcp-pending-item]")).length === 1 && errs.length === 0, { status, keys, cfg: cfg.slice(0, 200), errs });
    await page.close();
  }
  {
    const { page } = await open(`${base}/settings/connections?s=api`);
    const off = await page.$$("[data-testid=mcp-key][data-enabled='0'] [data-testid=mcp-key-toggle]");
    if (off[0]) await off[0].click();
    await sleep(3000);
    const enabled = await prisma.apiKey.count({ where: { tenantId: T, mcpEnabledAt: { not: null } } });
    await page.click("[data-testid=mcp-copy]").catch(() => undefined);
    await sleep(500);
    await shot(page, "s4-mcp-toggled-d");
    chk("S4.2", "กดเปิด MCP ของคีย์ที่สอง → เปิด 2 ใบ · ปุ่มคัดลอกตอบ (คัดลอกแล้ว/ข้อความให้คัดลอกเอง)", enabled === 2 && /คัดลอกแล้ว|คัดลอกไม่ได้/.test(await text(page)), { enabled });
    const before = await prisma.accountContact.count({ where: { systemId: SYS, name: "ผู้ขายจากผู้ช่วยภายนอก" } });
    await page.click("[data-testid=mcp-pending-confirm]");
    await sleep(5000);
    await shot(page, "s4-mcp-pending-confirmed-d");
    const after = await prisma.accountContact.count({ where: { systemId: SYS, name: "ผู้ขายจากผู้ช่วยภายนอก" } });
    const log = await prisma.auditLog.findFirst({ where: { tenantId: T, after: { path: ["externalKey"], equals: "ผู้ช่วยบนคอมพิวเตอร์" } } });
    chk("S4.3", "ยืนยันข้อเสนอจากผู้ช่วยภายนอกบนการ์ด → ผู้ติดต่อเกิด 1 · AuditLog ผ่านผู้ช่วยภายนอก <ชื่อคีย์>", before === 0 && after === 1 && !!log, { before, after, log: !!log });
    const off2 = await page.$$("[data-testid=mcp-key][data-enabled='1'] [data-testid=mcp-key-toggle]");
    if (off2[0]) await off2[0].click();
    await sleep(2500);
    chk("S4.4", "กดปิด MCP → เหลือเปิด 1 ใบ", (await prisma.apiKey.count({ where: { tenantId: T, mcpEnabledAt: { not: null } } })) === 1, "");
    await page.close();
  }
  // ═══ S5 ชุดข้อเสนอที่ใบหนึ่งล้ม ═══
  console.log("\nS5 ชุดที่ใบหนึ่งล้ม → ใบที่พึ่งถูกข้าม");
  for (const w of [1440, 390]) {
    const sfx = w > 500 ? "d" : "m";
    const { page, errs } = await open(`${base}/month-close?p=2026-07&batch=${encodeURIComponent(batch.batchId)}`, w);
    await page.waitForSelector("[data-testid=month-close-items]", { timeout: 60_000 }).catch(() => undefined);
    if (sfx === "d") {
      await page.click("[data-testid=month-close-confirm-all]");
      await sleep(800);
      await page.click("[data-testid=month-close-confirm-all]");
      await sleep(9000);
    }
    await shot(page, `s5-batch-skipped-${sfx}`);
    const t = await text(page);
    const sk = await page.$$("[data-testid=month-close-item-skipped]");
    chk(`S5.1${sfx}`, `(${sfx}) ยืนยันทั้งชุด → ใบ 1 ล้ม · ใบ 2 ทำ · ปิดงวดไม่ถูกรัน (ข้าม + เหตุผล "ขึ้นกับรายการที่ 1")`, sfx === "m" ? /ปิดงวด 2026-07/.test(t) : sk.length === 1 && /ขึ้นกับรายการที่ 1/.test(t) && /ไม่ได้ทำ 1/.test(t) && errs.length === 0, { t: t.slice(-700), sk: sk.length, errs });
    await page.close();
  }
  const per = await prisma.accountPeriod.findFirst({ where: { systemId: SYS, periodKey: "2026-07" }, select: { status: true } });
  chk("S5.2", "งวด 2026-07 ยังไม่ปิด", per?.status !== "CLOSED", per);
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
console.log(`\n===== visual T7c =====\nผ่าน ${cks.length - f.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - f.length, findings: f.map((c) => c.id) })}`);
process.exit(f.length ? 1 : 0);
