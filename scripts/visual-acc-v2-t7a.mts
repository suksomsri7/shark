// visual-acc-v2-t7a.mts — ดูจอจริงของรอบ T7a (เลน 1 · 19 พ.ย.): แท็บตัดหนี้สูญ · ช่องสาขาบนฟอร์ม · เลขาเสนอ/ยืนยันผ่านแผงผู้ช่วยจริง
// ข้อมูล: ร้านฟิกซ์เจอร์ "QC T7a ของเก็บตก" (รัน qc-acc-v2-t7a-leftovers ด้วย KEEP=1 ก่อน) + ร้าน seed (อ่านอย่างเดียว · ผู้ดูชั่วคราว)
// ภาพ .qc-shots/acc-v2/t7a/ (เดสก์ท็อป 1440 + มือถือ 390 · deviceScaleFactor 1) · ต้องมีเซิร์ฟเวอร์ QC ที่ QC_BASE (ปริยาย :3216) ที่เปิด SHARK_AI_MOCK=1
// เลขา: โมเดลจำลองตอบทวนข้อความ ไม่เรียกเครื่องมือเอง ⇒ ข้อเสนอสร้างผ่านชั้นเครื่องมือจริง (runTool) แล้ว "ดู + กดยืนยัน" บนแผงผู้ช่วยของจอจริง
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/visual-acc-v2-t7a.mts
process.env.SHARK_AI_MOCK = "1";
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("visual-acc-v2-t7a");
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, act?: unknown) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — ${JSON.stringify(act)?.slice(0, 400)}`}`);
};
const ROOT = process.cwd();
const OUT = join(ROOT, ".qc-shots/acc-v2/t7a");
mkdirSync(OUT, { recursive: true });
const BASE = process.env.QC_BASE ?? "http://127.0.0.1:3216";
const { prisma } = (await import("@/lib/core/db" as string)) as Any;
const tools = (await import("@/lib/ai/tools" as string)) as Any;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const E = JSON.parse(readFileSync(join(ROOT, "scripts/acc-v2-expected.json"), "utf8")) as Any;
const FX = await prisma.tenant.findFirst({ where: { name: "QC T7a ของเก็บตก" }, orderBy: { createdAt: "desc" }, select: { id: true } });
if (!FX) {
  console.error("ไม่พบร้านฟิกซ์เจอร์ — รัน KEEP=1 qc-acc-v2-t7a-leftovers ก่อน");
  process.exit(2);
}
const FS = (await prisma.appSystem.findFirst({ where: { tenantId: FX.id, type: "ACCOUNT" }, select: { id: true } })).id as string;
const draft = await prisma.accountDocument.findFirst({ where: { systemId: FS, status: "DRAFT", docType: "INVOICE" }, select: { id: true } });

const stamp = Date.now().toString(36);
const viewer = await prisma.user.create({ data: { email: `qc-vis-t7a-${stamp}@qc.local`, name: "ผู้ตรวจจอ T7a" } });
const mems = [];
for (const t of [FX.id, E.tenantId]) mems.push(await prisma.membership.create({ data: { userId: viewer.id, tenantId: t, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } }));
const token = `qcvist7a${stamp}${Math.random().toString(36).slice(2)}`;
const ttl = new Date(Date.now() + 3 * 3600_000);
await prisma.session.create({ data: { userId: viewer.id, tokenHash: createHash("sha256").update(token).digest("hex"), userAgent: "visual-acc-v2-t7a", idleExpiresAt: ttl, expiresAt: ttl } });

const pptr = await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string);
const browser = await pptr.default.launch({ executablePath: "/usr/bin/chromium-browser", args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=${ROOT}/.qc-shots/chr-t7a-${process.pid}`] });
const host = new URL(BASE).hostname;
const open = async (tenantId: string, path: string, w = 1440) => {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument("window.__name = window.__name || ((f) => f);");
  await page.setViewport({ width: w, height: w > 500 ? 900 : 844, deviceScaleFactor: 1 });
  await page.setCookie({ name: "shark_session", value: token, domain: host, path: "/" }, { name: "shark_tenant", value: tenantId, domain: host, path: "/" });
  const errs: string[] = [];
  page.on("pageerror", (e: Any) => errs.push(String(e).slice(0, 200)));
  const r = await page.goto(BASE + path, { waitUntil: "networkidle2", timeout: 120_000 });
  return { page, status: r?.status() ?? 0, errs };
};
const shot = async (page: Any, name: string, full = true) => {
  await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: full });
  writeFileSync(join(OUT, `${name}.txt`), await page.evaluate(() => document.body.innerText));
};
const text = (page: Any) => page.evaluate(() => document.body.innerText) as Promise<string>;

try {
  // ═══ T1 แท็บตัดหนี้สูญ ═══
  console.log("\nT1 แท็บใบแจ้งหนี้ (ร้านมีใบตัดหนี้สูญ)");
  for (const w of [1440, 390]) {
    const sfx = w > 500 ? "d" : "m";
    const { page, status, errs } = await open(FX.id, `/app/sys/${FS}/account/docs/INVOICE`, w);
    await shot(page, `t1-invoice-tabs-${sfx}`);
    const tabsSel = w > 500 ? "[data-testid$='-tabs-bad_debt']" : "[data-testid$='-tabs-bad_debt-m']";
    const bad = await page.$eval(w > 500 ? "[data-testid=tab-bad_debt-count]" : tabsSel, (e: Element) => (e as HTMLElement).innerText).catch(() => "");
    const paid = await page.$eval("[data-testid=tab-paid-count]", (e: Element) => (e as HTMLElement).innerText).catch(() => "");
    chk(`T1.1${sfx}`, `(${sfx}) แท็บ "ตัดหนี้สูญ" โผล่พร้อมจำนวน 2 · "ชำระแล้ว" 1`, status === 200 && /2/.test(bad) && paid.trim() === "1" && errs.length === 0, { status, bad, paid, errs });
    await page.close();
  }
  {
    const { page, status } = await open(FX.id, `/app/sys/${FS}/account/docs/INVOICE?tab=bad_debt`);
    await shot(page, "t1-invoice-bad-debt-tab-d");
    const t = await text(page);
    chk("T1.2", "เปิดแท็บตัดหนี้สูญ: เห็น 2 ใบ ป้าย 'ตัดหนี้สูญ' และ 'ตัดหนี้สูญบางส่วน'", status === 200 && /ตัดหนี้สูญบางส่วน/.test(t) && (t.match(/ตัดหนี้สูญ/g) ?? []).length >= 3, status);
    await page.close();
  }
  {
    const { page, status } = await open(E.tenantId, `/app/sys/${E.systemId}/account/docs/INVOICE`);
    await shot(page, "t1-seed-invoice-tabs-d");
    chk("T1.3", "ร้าน seed (ไม่มีใบตัดหนี้สูญ): ไม่มีแท็บตัดหนี้สูญ — ชุดแท็บตามแบบ f3", status === 200 && !(await page.$("[data-testid$='-tabs-bad_debt']")), status);
    await page.close();
  }
  {
    const cust = await prisma.accountDocument.findFirst({ where: { systemId: FS, docType: "INVOICE", status: "PAID" }, select: { contactId: true } });
    const { page, status } = await open(FX.id, `/app/sys/${FS}/account/contacts/${cust.contactId}`);
    await shot(page, "t1-contact-profile-d");
    chk("T1.4", "โปรไฟล์ผู้ติดต่อ: เอกสารล่าสุดมีป้ายตัดหนี้สูญ", status === 200 && /ตัดหนี้สูญ/.test(await text(page)), status);
    await page.close();
    const h = await open(FX.id, `/app/sys/${FS}/account`);
    await shot(h.page, "t1-home-d");
    chk("T1.5", "หน้าหลัก: เอกสารล่าสุดมีป้ายตัดหนี้สูญ", h.status === 200 && /ตัดหนี้สูญ/.test(await text(h.page)), h.status);
    await h.page.close();
  }

  // ═══ T2 ช่องสาขาบนฟอร์ม ═══
  console.log("\nT2 ช่องสาขาบนฟอร์มเอกสาร");
  for (const w of [1440, 390]) {
    const sfx = w > 500 ? "d" : "m";
    const { page, status, errs } = await open(FX.id, `/app/sys/${FS}/account/docs/INVOICE/${draft?.id}/edit`, w);
    await shot(page, `t2-editor-branch-${sfx}`);
    if (sfx === "m") {
      await page.$eval("[data-testid=header-more]", (e: Element) => (e as HTMLElement).click()).catch(() => undefined); // มือถือ: ช่องสาขาอยู่ในแผ่น "เพิ่มเติม"
      await sleep(800);
      await shot(page, "t2-editor-branch-more-sheet-m", false);
    }
    const sel = sfx === "d" ? "[data-testid=fld-branch]" : "[data-testid=fld-branch-m]";
    const opts = await page.$$eval(`select${sel} option`, (os: Element[]) => os.map((o) => (o as HTMLOptionElement).textContent)).catch(() => [] as string[]);
    chk(`T2.1${sfx}`, `(${sfx}) ร้านมีสาขา: ช่องเลือกสาขา = สำนักงานใหญ่ + สาขาที่ 00001`, status === 200 && opts.length === 2 && /สำนักงานใหญ่/.test(opts[0] ?? "") && /00001/.test(opts[1] ?? "") && errs.length === 0, { status, opts, errs });
    if (sfx === "d" && opts.length === 2) {
      await page.select("select[data-testid=fld-branch]", "00001");
      await sleep(4000); // บันทึกร่างอัตโนมัติ
      const btn = await page.$("[data-testid=btn-save-draft]");
      if (btn) { await btn.click(); await sleep(2500); }
      const row = await prisma.accountDocument.findFirst({ where: { id: draft?.id }, select: { branchCode: true } });
      await shot(page, "t2-editor-branch-picked-d");
      chk("T2.2", "เลือกสาขา 00001 แล้วบันทึกร่าง → เอกสารเก็บสาขา 00001", row?.branchCode === "00001", row);
    }
    await page.close();
  }
  {
    const { page, status } = await open(E.tenantId, `/app/sys/${E.systemId}/account/docs/INVOICE/new`);
    await shot(page, "t2-seed-editor-nobranch-d");
    chk("T2.3", "ร้านไม่มีสาขา: ไม่มีช่องเลือกสาขา (แสดงชื่อสาขาเดิม)", status === 200 && !(await page.$("select[data-testid=fld-branch]")) && !!(await page.$("[data-testid=fld-branch]")), status);
    await page.close();
  }

  // ═══ T3 เลขา: เครื่องมือใหม่บนแผงผู้ช่วยจริง ═══
  console.log("\nT3 เลขา — อ่านกระทบยอด + ข้อเสนอเพิ่มบัญชีธนาคาร");
  const actor = { kind: "member" as const, tenantId: FX.id, userId: viewer.id, membership: { role: "OWNER" as const, unitAccess: ["*"], permissions: {} } };
  const read = await tools.runTool({ tenantId: FX.id, actor }, "account_reconcile_channels", {});
  writeFileSync(join(OUT, "t3-read-reconcile-channels.json.txt"), read);
  chk("T3.1", "อ่าน account_reconcile_channels (ชั้นเครื่องมือจริง ไม่ผ่านโมเดล) → ผลไทย ไม่ error", !/"error"/.test(read) && /[ก-๙]/.test(read), read.slice(0, 200));
  const owner = (await import("@/lib/ai/conversation-owner" as string)) as Any;
  const conv = await prisma.aiConversation.create({ data: { id: owner.newConversationId({ tenantId: FX.id, actor }), tenantId: FX.id, title: "QC T7a เลขา" } });
  const prop = JSON.parse(await tools.runTool({ tenantId: FX.id, actor, conversationId: conv.id }, "account_create_finance_account", { type: "BANK", name: "กสิกร สาขาภูเก็ต (T7a)", bankName: "KBANK", accountNo: "111-2-33333-4" }));
  chk("T3.2", "account_create_finance_account → ข้อเสนอ (ยังไม่มีบัญชีเกิด)", typeof prop.proposalId === "string" && (await prisma.accountFinance.count({ where: { systemId: FS, name: "กสิกร สาขาภูเก็ต (T7a)" } })) === 0, prop);
  for (const w of [1440, 390]) {
    const sfx = w > 500 ? "d" : "m";
    const { page, errs } = await open(FX.id, `/app/sys/${FS}/account/finance`, w);
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("app:ai-open")));
    await sleep(3500);
    await shot(page, `t3-assistant-proposal-${sfx}`, false);
    const t = await text(page);
    const seen = /กสิกร สาขาภูเก็ต \(T7a\)/.test(t) || /ยืนยันทำเลย/.test(t);
    chk(`T3.3${sfx}`, `(${sfx}) แผงผู้ช่วยแสดงการ์ดข้อเสนอพร้อมปุ่มยืนยัน`, seen && errs.length === 0, { errs, t: t.slice(-300) });
    if (sfx === "d" && seen) {
      const [btn] = await page.$$("xpath/.//button[contains(., 'ยืนยันทำเลย')]");
      if (btn) await btn.click();
      await sleep(5000);
      await shot(page, "t3-assistant-confirmed-d", false);
      chk("T3.4", "กดยืนยันบนแผงผู้ช่วย → บัญชีธนาคารเกิดจริง", (await prisma.accountFinance.count({ where: { systemId: FS, name: "กสิกร สาขาภูเก็ต (T7a)" } })) === 1, "count");
    }
    await page.close();
  }
} catch (e) {
  chk("X", "ไม่มี exception", false, String((e as Error)?.stack ?? e));
} finally {
  await browser.close();
  await prisma.session.deleteMany({ where: { userId: viewer.id } });
  for (const m of mems) await prisma.membership.delete({ where: { id: m.id } }).catch(() => undefined);
  await prisma.user.delete({ where: { id: viewer.id } }).catch(() => undefined);
  if (process.env.KEEP !== "1") {
    const F = (await import("./qc-acc-v2-wht-fixture.mts" as string)) as Any;
    await F.purgeTenant(prisma, FX.id).catch(() => undefined); // ร้านฟิกซ์เจอร์ของ KEEP=1 — ลบตอนจบ
  }
  await prisma.$disconnect();
}
const fl = cks.filter((c) => !c.ok);
console.log(`\n===== ดูจอ T7a =====\nผ่าน ${cks.length - fl.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - fl.length, findings: fl.map((c) => c.id) })}`);
process.exit(fl.length ? 1 : 0);
