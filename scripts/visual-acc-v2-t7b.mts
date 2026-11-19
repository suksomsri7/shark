// visual-acc-v2-t7b.mts — ดูจอจริงของรอบ T7b (เลน 1 · 19 พ.ย.): ตรวจสมุด · ปิดเดือน · การ์ดข้อเสนอที่ต้องรับทราบคำเตือน (แผงผู้ช่วยจริง)
// ข้อมูล: ร้าน "QC T7.3 ตรวจสมุด" (รัน qc-acc-v2-audit-engine ด้วย KEEP=1 ก่อน) + ร้านปิดเดือนที่สคริปต์นี้สร้างเอง (เดือนก่อนของวันนี้)
// ภาพ .qc-shots/acc-v2/t7b/ (เดสก์ท็อป 1440 + มือถือ 390 · deviceScaleFactor 1) · เซิร์ฟเวอร์ QC ที่ QC_BASE (ปริยาย :3216) เปิด SHARK_AI_MOCK=1
// เลขา: โมเดลจำลองไม่เรียกเครื่องมือเอง ⇒ ข้อเสนอสร้างผ่านปุ่มบนจอ (server action → ชั้นเครื่องมือจริง) หรือ runTool แล้ว "ดู + กด" บนแผงผู้ช่วยของจอจริง
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/visual-acc-v2-t7b.mts
process.env.SHARK_AI_MOCK = "1";
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("visual-acc-v2-t7b");
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, act?: unknown) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — ${JSON.stringify(act)?.slice(0, 400)}`}`);
};
const ROOT = process.cwd();
const OUT = join(ROOT, ".qc-shots/acc-v2/t7b");
mkdirSync(OUT, { recursive: true });
const BASE = process.env.QC_BASE ?? "http://127.0.0.1:3216";
const { prisma } = (await import("@/lib/core/db" as string)) as Any;
const tools = (await import("@/lib/ai/tools" as string)) as Any;
const aops = (await import("@/lib/ai/account-ops" as string)) as Any;
const owner2 = (await import("@/lib/ai/conversation-owner" as string)) as Any;
const F = (await import("./qc-acc-v2-wht-fixture.mts" as string)) as Any;
const acc = (await import("@/lib/modules/account/service" as string)) as Any;
// ORACLE-EDIT (ACC merge เลน 1 × เลน 2 · 19 พ.ย.): จำนวนเช็กเดิมเขียนตาย 25 — T7c (+4 เลน 1) และ merge (+4 เช็กข้อมูลเลน 2) ⇒ อ่านจากทะเบียน (ตอนนี้ 33)
const N_CHECKS = ((await import("@/lib/modules/account/audit-checks" as string)) as Any).AUDIT_CHECKS.length as number;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const bkkYmd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(d);
const ym0 = bkkYmd(new Date()).slice(0, 7);
const prev = (ym: string) => { const [y, m] = ym.split("-").map(Number) as [number, number]; return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`; };
const P = prev(ym0);

const AU = await prisma.tenant.findFirst({ where: { name: "QC T7.3 ตรวจสมุด" }, orderBy: { createdAt: "desc" }, select: { id: true } });
if (!AU) {
  console.error("ไม่พบร้านฟิกซ์เจอร์ — รัน KEEP=1 qc-acc-v2-audit-engine ก่อน");
  process.exit(2);
}
const AS = (await prisma.appSystem.findFirst({ where: { tenantId: AU.id, type: "ACCOUNT" }, select: { id: true } })).id as string;

// ── ร้านปิดเดือน (สร้างเอง) ──
const MS = await F.setupWhtShop("QC T7b ปิดเดือน (ภาพ)", "qc-t7b-mc");
const MT = MS.tid as string;
const MSYS = MS.SYS as string;
const ownerM: Any = { role: "OWNER", unitAccess: ["*"], permissions: {} };
let n = 0;
const op = async (tid: string, uid: string, tool: string, args: Any, ackCodes: string[] = []) => {
  const o = await aops.runAccountTool(tid, tool, args, { viewer: ownerM, askerUserId: uid });
  if (o.mode !== "propose") throw new Error(`${tool}: ${JSON.stringify(o).slice(0, 300)}`);
  const out: Any = {};
  await aops.dispatchAccountKind(ownerM, tid, `vis-${++n}`, o.kind, o.payload, uid, out, { ackCodes });
  return out.entity?.id;
};
const ACK = ["TAX_INVOICE_BUYER_NAME_MISSING", "TAX_INVOICE_BUYER_ADDRESS_MISSING", "BUYER_TAX_ID_MISSING", "JV_DESCRIPTION_MISSING"];
const led = async (code: string) => (await prisma.accountLedger.findFirst({ where: { systemId: MSYS, code }, select: { id: true } })).id as string;
await MS.payVendor({ vendorId: MS.vJur.id, ym: P, d: 10, base: 1_000_000, wht: 30_000, rateBp: 300, incomeType: null, key: `t7b-vis-${MT}` });
await op(MT, MS.owner.id, "account_register_asset", { name: "คอมเพรสเซอร์", acquiredDate: `${P}-01`, startDepDate: `${P}-01`, costSatang: 610_000, salvageValueSatang: 10_000, usefulLifeMonths: 60, assetAccountId: await led("1610"), accumAccountId: await led("1619"), expenseAccountId: await led("6800") });
await op(MT, MS.owner.id, "account_create_deferral", { description: "คอร์สดำน้ำ 2 เดือน", amount: 200_000, startMonth: P, months: 2, incomeAccountCode: "4030" });
await op(MT, MS.owner.id, "account_post_journal", { date: `${P}-20`, memo: "ค่าธรรมเนียมธนาคาร", lines: [{ accountId: MS.expLedger.id, debitSatang: 5_000, creditSatang: 0 }, { accountId: MS.bank.ledgerAccountId, debitSatang: 0, creditSatang: 5_000 }] }, ACK);
// ใบแจ้งหนี้ร่างลงวันที่เดือนที่ยื่นแล้ว (การ์ดที่ต้องรับทราบคำเตือน)
await prisma.accountVatFiling.create({ data: { tenantId: MT, systemId: MSYS, periodKey: prev(P), filedById: MS.owner.id } });
const ackDoc = await op(MT, MS.owner.id, "account_create_document", { type: "INVOICE", contactId: MS.cust.id, issueDate: `${prev(P)}-20`, lines: [{ description: "ขายย้อนเดือนที่ยื่นแล้ว", qty: 1, unitPriceSatang: 100_000 }] });

// ── ผู้ดูจอ ──
const stamp = Date.now().toString(36);
const viewer = await prisma.user.create({ data: { email: `qc-vis-t7b-${stamp}@qc.local`, name: "ผู้ตรวจจอ T7b" } });
const mems = [];
for (const t of [AU.id, MT]) mems.push(await prisma.membership.create({ data: { userId: viewer.id, tenantId: t, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } }));
const token = `qcvist7b${stamp}${Math.random().toString(36).slice(2)}`;
const ttl = new Date(Date.now() + 3 * 3600_000);
await prisma.session.create({ data: { userId: viewer.id, tokenHash: createHash("sha256").update(token).digest("hex"), userAgent: "visual-acc-v2-t7b", idleExpiresAt: ttl, expiresAt: ttl } });

const pptr = await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string);
const browser = await pptr.default.launch({ executablePath: "/usr/bin/chromium-browser", args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=${ROOT}/.qc-shots/chr-t7b-${process.pid}`] });
const host = new URL(BASE).hostname;
const open = async (tenantId: string, path: string, w = 1440) => {
  const page = await browser.newPage();
  await page.evaluateOnNewDocument("window.__name = window.__name || ((f) => f);");
  await page.setViewport({ width: w, height: w > 500 ? 900 : 844, deviceScaleFactor: 1 });
  await page.setCookie({ name: "shark_session", value: token, domain: host, path: "/" }, { name: "shark_tenant", value: tenantId, domain: host, path: "/" });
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

try {
  // ═══ S1 ตรวจสมุด ═══
  console.log("\nS1 ตรวจสมุดบัญชี");
  for (const w of [1440, 390]) {
    const sfx = w > 500 ? "d" : "m";
    const { page, status, errs } = await open(AU.id, `/app/sys/${AS}/account/audit`, w);
    await shot(page, `s1-audit-${sfx}`);
    const nf = await page.$$eval("[data-testid=audit-finding]", (xs: Element[]) => xs.length);
    const nc = await page.$$eval("[data-testid=audit-check]", (xs: Element[]) => xs.length);
    chk(`S1.1${sfx}`, `(${sfx}) หน้าตรวจสมุด: ข้อค้นพบเรียงตามระดับ ≥ 20 รายการ · รายการตรวจ ${N_CHECKS} ข้อ · ไม่มี error`, status === 200 && nf >= 20 && nc === N_CHECKS && errs.length === 0, { status, nf, nc, errs });
    await page.close();
  }
  {
    const { page } = await open(AU.id, `/app/sys/${AS}/account/audit?sev=HIGH`);
    await shot(page, "s1-audit-high-only-d");
    const sevs = await page.$$eval("[data-testid=audit-finding]", (xs: Element[]) => xs.map((x) => x.getAttribute("data-severity")));
    chk("S1.2", "กรองสำคัญมากเท่านั้น → ทุกแถว HIGH", sevs.length > 0 && sevs.every((s: string) => s === "HIGH"), sevs);
    const link = await page.$("[data-check=TAXINV_INCOMPLETE] [data-testid=audit-open-ref]");
    if (link) {
      await Promise.all([page.waitForNavigation({ waitUntil: "networkidle2", timeout: 120_000 }).catch(() => undefined), link.click()]);
      await sleep(1500);
      await shot(page, "s1-audit-drill-doc-d");
      chk("S1.3", "กดเปิดเอกสารจากข้อค้นพบ → หน้าใบกำกับภาษีของจริง", /\/docs\/TAX_INVOICE\//.test(page.url()) && /ใบกำกับภาษี/.test(await text(page)), page.url());
    } else chk("S1.3", "มีลิงก์เปิดเอกสาร", false, "no link");
    await page.close();
  }
  {
    const { page } = await open(AU.id, `/app/sys/${AS}/account/audit`);
    const card = await page.$("[data-testid=audit-finding][data-check=EXPENSE_NO_ATTACHMENT]");
    const sum = card ? await card.$("[data-testid=audit-dismiss] summary") : null;
    if (sum) await sum.click();
    await sleep(500);
    await shot(page, "s1-audit-dismiss-form-d", false);
    const input = card ? await card.$("[data-testid=audit-dismiss-reason]") : null;
    if (input) await input.type("ค่าน้ำแข็งร้านค้าไม่มีใบเสร็จ — มีใบสำคัญจ่ายแทน");
    const submit = card ? await card.$("[data-testid=audit-dismiss-submit]") : null;
    if (submit) await Promise.all([page.waitForNavigation({ waitUntil: "networkidle2", timeout: 120_000 }).catch(() => undefined), submit.click()]);
    await sleep(1500);
    await shot(page, "s1-audit-dismissed-d");
    const row = await prisma.accountAuditDismissal.findFirst({ where: { systemId: AS, checkId: "EXPENSE_NO_ATTACHMENT", reopenedAt: null } });
    chk("S1.4", "ปิดพร้อมเหตุผลบนจอ → ข้อความยืนยัน · ข้อค้นพบหายจากรายการ · แถวในฐานมีเหตุผล", /ปิดข้อค้นพบแล้ว/.test(await text(page)) && !(await page.$("[data-testid=audit-finding][data-check=EXPENSE_NO_ATTACHMENT]")) && /ใบสำคัญจ่าย/.test(row?.reason ?? ""), row);
    const tog = await page.$("[data-testid=audit-toggle-dismissed]");
    if (tog) await Promise.all([page.waitForNavigation({ waitUntil: "networkidle2", timeout: 120_000 }).catch(() => undefined), tog.click()]);
    await sleep(1000);
    await shot(page, "s1-audit-dismissed-list-d");
    const re = await page.$("[data-testid=audit-reopen]");
    if (re) await Promise.all([page.waitForNavigation({ waitUntil: "networkidle2", timeout: 120_000 }).catch(() => undefined), re.click()]);
    await sleep(1500);
    await shot(page, "s1-audit-reopened-d");
    chk("S1.5", "ดูที่ปิดไว้ → เปิดคืน → กลับมาในรายการ", /เปิดข้อค้นพบคืนแล้ว/.test(await text(page)) && !!(await page.$("[data-testid=audit-finding][data-check=EXPENSE_NO_ATTACHMENT]")), "");
    const rr = await page.$("[data-testid=audit-rerun]");
    if (rr) await Promise.all([page.waitForNavigation({ waitUntil: "networkidle2", timeout: 120_000 }).catch(() => undefined), rr.click()]);
    chk("S1.6", "กดตรวจใหม่ → หน้าโหลดผลใหม่", new RegExp(`ตรวจ ${N_CHECKS} ข้อ`).test(await text(page)), "");
    await page.close();
  }
  {
    const { page, errs } = await open(AU.id, `/app/sys/${AS}/account/audit`);
    const btn = await page.$("[data-check=WHT_WITHOUT_CERT] [data-testid=audit-fix-btn]");
    if (btn) await btn.click();
    await sleep(6000);
    await shot(page, "s1-audit-fix-panel-d", false);
    const t = await text(page);
    chk("S1.7", "ให้เลขาแก้ (จ่ายหักไม่มี 50 ทวิ) → แผงผู้ช่วยเปิด + การ์ดข้อเสนอสองชั้น (ออกเลขที่ · ย้อนไม่ได้)", /ออก 50 ทวิ/.test(t) && /ออกเลขที่เอกสาร/.test(t) && errs.length === 0, { errs, t: t.slice(-500) });
    const pay = await prisma.accountDocumentPayment.findFirst({ where: { systemId: AS, whtAmountSatang: 30_000, whtCertDocId: null, voidedAt: null } });
    const ok1 = await clickText(page, "ยืนยันออกเลขที่เอกสาร");
    await sleep(800);
    await shot(page, "s1-audit-fix-armed-d", false);
    const ok2 = await clickText(page, "แน่ใจนะ? ย้อนกลับไม่ได้");
    await sleep(6000);
    await shot(page, "s1-audit-fix-confirmed-d", false);
    const after = pay ? await prisma.accountDocumentPayment.findUnique({ where: { id: pay.id }, select: { whtCertDocId: true } }) : null;
    chk("S1.8", "กดยืนยันสองจังหวะบนแผงผู้ช่วย → 50 ทวิ ออกจริง", ok1 && ok2 && !!after?.whtCertDocId, { ok1, ok2, after });
    await page.close();
  }

  // ═══ S2 ปิดเดือน ═══
  console.log("\nS2 ปิดเดือน");
  {
    const { page } = await open(MT, `/app/sys/${MSYS}/account/periods?p=${P}`);
    const l = await page.$("[data-testid=periods-to-month-close]");
    if (l) await Promise.all([page.waitForNavigation({ waitUntil: "networkidle2", timeout: 120_000 }).catch(() => undefined), l.click()]);
    await sleep(1000);
    await shot(page, "s2-month-close-steps-d");
    const steps = await page.$$eval("[data-testid=month-close-step]", (xs: Element[]) => xs.map((x) => `${x.getAttribute("data-step")}:${x.getAttribute("data-state")}`));
    chk("S2.1", "จากหน้างวดบัญชี → หน้าปิดเดือน 10 ขั้น · มีถ้อยคำร่างให้นักบัญชี", steps.length === 10 && /ไม่ได้ยื่นแบบ/.test(await text(page)), steps);
    await page.click("[data-testid=month-close-prepare]");
    await sleep(7000);
    await shot(page, "s2-month-close-pack-d");
    const items = await page.$$eval("[data-testid=month-close-item]", (xs: Element[]) => xs.map((x) => (x as HTMLElement).innerText.split("\n")[0]));
    chk("S2.2", "ให้เลขาเตรียมชุด → รายการในชุด 5 รายการ เรียงขั้น ปิดงวดท้ายสุด", items.length === 5 && /ปิดงวด/.test(items[4] ?? ""), items);
    const first = await page.$("[data-testid=month-close-item] [data-testid=month-close-item-confirm]");
    if (first) await first.click();
    await sleep(5000);
    await shot(page, "s2-month-close-item-confirmed-d");
    const st1 = await page.$$eval("[data-testid=month-close-item]", (xs: Element[]) => xs.map((x) => x.getAttribute("data-status")));
    chk("S2.3", "ยืนยันทีละใบ (ค่าเสื่อม) → ใบแรกทำแล้ว ที่เหลือรอ", st1[0] === "EXECUTED" && st1.slice(1).every((s: string) => s === "PENDING"), st1);
    await page.click("[data-testid=month-close-confirm-all]");
    await sleep(800);
    await shot(page, "s2-month-close-confirm-all-armed-d");
    const armed = /แน่ใจนะ\? มีรายการที่ย้อนไม่ได้/.test(await text(page));
    await page.click("[data-testid=month-close-confirm-all]");
    await sleep(9000);
    await shot(page, "s2-month-close-all-confirmed-d");
    const per = await prisma.accountPeriod.findFirst({ where: { systemId: MSYS, periodKey: P }, select: { status: true } });
    chk("S2.4", "ยืนยันทั้งชุด = สองจังหวะ (มีปิดงวด) → ทุกใบทำ · งวดปิดจริง", armed && per?.status === "CLOSED", { armed, per });
    await page.close();
    const m = await open(MT, `/app/sys/${MSYS}/account/month-close?p=${P}`, 390);
    await shot(m.page, "s2-month-close-after-m");
    chk("S2.5", "(มือถือ) หลังปิด: ขั้นปิดงวดเรียบร้อย · ไม่มีชุดให้ยืนยัน · ไม่มี error", /งวด .* ปิดแล้ว/.test(await text(m.page)) && m.errs.length === 0, m.errs);
    await m.page.close();
  }

  // ═══ S3 การ์ดที่ต้องรับทราบคำเตือน ═══
  console.log("\nS3 การ์ดข้อเสนอที่ต้องรับทราบคำเตือน");
  {
    const actor = { kind: "member" as const, tenantId: MT, userId: viewer.id, membership: ownerM };
    const conv = await prisma.aiConversation.create({ data: { id: owner2.newConversationId({ tenantId: MT, actor }), tenantId: MT, title: "QC T7b รับทราบคำเตือน" } });
    const pr = JSON.parse(await tools.runTool({ tenantId: MT, actor, conversationId: conv.id }, "account_issue_document", { documentId: ackDoc, acknowledge: ["FILED_PERIOD_VAT_CHANGE"] }));
    for (const w of [390, 1440]) {
      const sfx = w > 500 ? "d" : "m";
      const { page, errs } = await open(MT, `/app/sys/${MSYS}/account`, w);
      await page.evaluate(() => window.dispatchEvent(new CustomEvent("app:ai-open")));
      await sleep(4000);
      await shot(page, `s3-ack-card-initial-${sfx}`, false);
      const t0 = await text(page);
      chk(`S3.1${sfx}`, `(${sfx}) การ์ดออกเอกสาร: กล่องงานย้อนไม่ได้ + เดือนที่ยื่นแล้ว · ปุ่มยืนยันสองชั้น`, typeof pr.proposalId === "string" && /ออกเลขที่เอกสาร/.test(t0) && /ยื่นแบบแล้ว/.test(t0) && errs.length === 0, { pr, errs, t: t0.slice(-400) });
      if (sfx === "d") {
        await clickText(page, "ยืนยันออกเลขที่เอกสาร");
        await sleep(600);
        await clickText(page, "แน่ใจนะ? ย้อนกลับไม่ได้");
        await sleep(6000);
        await shot(page, "s3-ack-card-needs-ack-d", false);
        const t1 = await text(page);
        const box = await page.$("[data-testid=ai-ack-FILED_PERIOD_VAT_CHANGE]");
        const doc1 = await prisma.accountDocument.findUnique({ where: { id: ackDoc }, select: { docNo: true } });
        chk("S3.2", "กดยืนยันโดยยังไม่ติ๊ก → ไม่ออก · การ์ดแสดงคำเตือนเดือนที่ยื่นแล้ว + ช่องติ๊ก (เลขาติ๊กแทนไม่ได้)", !!box && /รับทราบ/.test(t1) && !doc1?.docNo, { box: !!box, doc1, t: t1.slice(-400) });
        if (box) await box.click();
        await sleep(300);
        await shot(page, "s3-ack-card-ticked-d", false);
        await clickText(page, "ยืนยันออกเลขที่เอกสาร");
        await sleep(600);
        await clickText(page, "แน่ใจนะ? ย้อนกลับไม่ได้");
        await sleep(6000);
        await shot(page, "s3-ack-card-done-d", false);
        const doc2 = await prisma.accountDocument.findUnique({ where: { id: ackDoc }, select: { docNo: true } });
        const ack = await prisma.auditLog.findFirst({ where: { tenantId: MT, action: "legal.warning.ack" }, orderBy: { createdAt: "desc" } });
        chk("S3.3", "ติ๊กรับทราบแล้วยืนยันสองชั้น → ออกเลขจริง · บันทึกการรับทราบเป็นของคนกด", !!doc2?.docNo && ack?.actorId === viewer.id, { doc2, a: ack?.actorId });
      }
      await page.close();
    }
  }
} catch (e) {
  chk("X", "ไม่มี exception", false, String((e as Error)?.stack ?? e));
} finally {
  await browser.close();
  await prisma.session.deleteMany({ where: { userId: viewer.id } });
  for (const m of mems) await prisma.membership.delete({ where: { id: m.id } }).catch(() => undefined);
  await prisma.aiConversation.deleteMany({ where: { tenantId: { in: [AU.id, MT] }, id: { startsWith: owner2.newConversationId({ tenantId: MT, actor: { kind: "member", tenantId: MT, userId: viewer.id, membership: ownerM } }).slice(0, -24) } } }).catch(() => undefined);
  await prisma.user.delete({ where: { id: viewer.id } }).catch(() => undefined);
  if (process.env.KEEP !== "1") {
    await F.purgeTenant(prisma, MT).catch(() => undefined);
    await F.purgeTenant(prisma, AU.id).catch(() => undefined);
  }
  await prisma.$disconnect();
}
const fl = cks.filter((c) => !c.ok);
console.log(`\n===== ดูจอ T7b =====\nผ่าน ${cks.length - fl.length}/${cks.length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - fl.length, findings: fl.map((c) => c.id) })}`);
process.exit(fl.length ? 1 : 0);
