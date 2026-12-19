// QC ACC T6.13 · T6.10 — ดูจอจริง + คลิกทุกปุ่มใหม่ (puppeteer-core + Chrome · deviceScaleFactor 1) · ภาพ .qc-shots/acc-v2/t6c/
// ร้านทดสอบของตัวเอง ("QC T6c จอ" สร้าง/ลบเอง · KEEP=1 เก็บไว้) · ต้องมีเซิร์ฟเวอร์ที่ QC_BASE (ปริยาย http://127.0.0.1:3216)
// 🔴 ไม่มีอะไรออกจากเครื่อง: ไฟล์ที่ดาวน์โหลดลงโฟลเดอร์ชั่วคราวในเครื่อง · ไม่มีการส่งไป DBD/ธนาคาร
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-acc-v2-t6c-screens.mts
import { loadLegacyQcEnv } from "./qc-env-guard.mjs";
loadLegacyQcEnv("qc-acc-v2-t6c-screens");
for (const k of Object.keys(process.env)) if (/^(RESEND_|SHARK_BUNNY_|SHARK_AI_KEY)/.test(k)) delete process.env[k];
import { createHash } from "node:crypto";
import { mkdirSync, rmSync } from "node:fs";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean }[] = [];
const chk = (id: string, n: string, ok: boolean, exp: unknown, act: unknown) => {
  cks.push({ id, ok });
  console.log(`  ${ok ? "✅" : "❌"} [${id}] ${n}${ok ? "" : ` — exp ${JSON.stringify(exp)} | act ${JSON.stringify(act)?.slice(0, 500)}`}`);
};
const BASE = process.env.QC_BASE ?? "http://127.0.0.1:3216";
const OUT = ".qc-shots/acc-v2/t6c";
mkdirSync(OUT, { recursive: true });
const DL = `/tmp/t6c-dl-${process.pid}`;
mkdirSync(DL, { recursive: true });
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
const GR: Any = await import("@/lib/modules/account/group" as string);
const LV: Any = await import("@/lib/modules/account/legal-values" as string);
const sysSvc: Any = await import("@/lib/modules/system/service" as string);
const TENANT_NAME = "QC T6c จอ";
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
const browser = await pptr.default.launch({ executablePath: "/usr/bin/chromium-browser", args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=/tmp/chr-t6c-${process.pid}`] });
type Pg = Awaited<ReturnType<typeof browser.newPage>>;
const shots: string[] = [];
try {
  for (const old of await prisma.tenant.findMany({ where: { name: TENANT_NAME }, select: { id: true } })) await purgeTenant(old.id);
  const stamp = Date.now().toString(36);
  tid = (await prisma.tenant.create({ data: { name: TENANT_NAME, slug: `qc-t6c-scr-${stamp}`, status: "ACTIVE", enabledModules: ["ACCOUNT"] } })).id;
  const owner = await prisma.user.create({ data: { email: `qc-t6c-scr-${stamp}@qc.local`, name: "เจ้าของ จอ T6c" } });
  users.push(owner.id);
  await prisma.membership.create({ data: { userId: owner.id, tenantId: tid, role: "OWNER", unitAccess: ["*"], permissions: {}, acceptedAt: new Date() } });
  const actor = { role: "OWNER", userId: owner.id, unitAccess: ["*"], permissions: {} };
  const SYS = (await sysSvc.createSystem(tid, "ACCOUNT", "บัญชี จอ T6c")).id;
  const ctx = { tenantId: tid, systemId: SYS };
  await acc.saveSettings(tid, SYS, { orgName: "บริษัท ดำน้ำทดสอบ จำกัด", vatRegistered: false, taxId: "0105561000699", branchCode: "00000", address: "99 ถนนราไวย์ ภูเก็ต" });
  await gl.ensureAccounting(ctx);
  await LV.saveBookTax(actor, ctx, { entityKind: "COMPANY" }, "QC T6c");
  const ids: Record<string, string> = {};
  for (const c of ["1010", "1200", "1610", "1619", "2100", "3000", "4000", "4030", "5000", "6000", "6800", "9999"]) ids[c] = (await prisma.accountLedger.findFirst({ where: { systemId: SYS, code: c }, select: { id: true } }))?.id;
  const jv = (date: string, dr: string, cr: string, baht: number) => gl.postManualJV(ctx, { date: new Date(`${date}T12:00:00+07:00`), memo: `QC T6c ${dr}/${cr}`, lines: [{ accountId: ids[dr], debit: baht * 100, credit: 0 }, { accountId: ids[cr], debit: 0, credit: baht * 100 }] });
  const yr = Number(new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 4));
  for (const [d, dr, cr, b] of [[`${yr - 1}-01-15`, "1010", "3000", 1_000_000], [`${yr - 1}-05-01`, "1010", "4030", 420_000], [`${yr - 1}-06-01`, "6000", "1010", 180_000], [`${yr - 1}-07-01`, "1610", "1010", 150_000], [`${yr}-02-01`, "1010", "4030", 380_000], [`${yr}-03-01`, "1200", "2100", 90_000], [`${yr}-04-01`, "1010", "4000", 120_000], [`${yr}-04-01`, "5000", "1200", 60_000], [`${yr}-05-01`, "6000", "1010", 160_000], [`${yr}-06-01`, "6800", "1619", 30_000], [`${yr}-06-15`, "9999", "1010", 4_500]] as [string, string, string, number][]) await jv(d, dr, cr, b);
  const vA = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "VENDOR", legalType: "COMPANY", name: "บริษัท อุปกรณ์ดำน้ำ จำกัด", taxId: "0105561999611", branchCode: "00000", address: "5 ถนนเทพกระษัตรี" });
  const vB = await acc.createContact({ tenantId: tid, systemId: SYS, kind: "VENDOR", legalType: "PERSON", name: "นายสมชาย ช่างซ่อม", taxId: null, branchCode: "00000", address: "7 ซอยกะตะ" });
  await prisma.accountContact.update({ where: { id: vA.id }, data: { payBankName: "กสิกรไทย", payBankCode: "004", payAccountNo: "123-4-56789-0", payAccountName: "บริษัท อุปกรณ์ดำน้ำ จำกัด" } });
  const bill = async (contactId: string, desc: string, baht: number, wht: boolean) => {
    const r = await exp.createExpenseDoc({ tenantId: tid, systemId: SYS, docType: "EXPENSE", contactId, vatMode: "NONE", issueDate: new Date(), dueDate: new Date(Date.now() + 10 * 86_400_000), discountAmount: 0, lines: [{ description: desc, qty: 1, unitPrice: baht * 100, vatRateBp: 0 }], createdById: owner.id });
    if (wht) await prisma.accountDocumentLine.updateMany({ where: { documentId: r.id }, data: { lineKind: "SERVICE", whtIncomeType: "M40_8", whtRateBp: 300 } });
    else await prisma.accountDocumentLine.updateMany({ where: { documentId: r.id }, data: { lineKind: "GOODS" } });
    const i = await exp.issueExpenseDoc(tid, SYS, r.id, { ack: { codes: ["INPUT_VAT_VENDOR_NO_TAX_ID", "INPUT_VAT_CLAIM_WITHOUT_VENDOR_TAX_ID", "EXPENSE_PAYEE_MISSING"], actorId: owner.id, via: "qc" } });
    if (!i.ok) throw new Error(JSON.stringify(i));
    return r.id as string;
  };
  const b1 = await bill(vA.id, "ซ่อมคอมเพรสเซอร์", 12_000, true);
  const b2 = await bill(vA.id, "ถังอากาศ 4 ใบ", 28_000, false);
  const b3 = await bill(vB.id, "ค่าแรงซ่อมเรือ", 6_000, true);
  const b4 = await bill(vA.id, "ตะกั่ว", 3_200, false);
  const b5 = await bill(vA.id, "สายรัด", 1_800, false);
  const cp = await GR.createGroupDoc(tid, SYS, { docType: "COMBINED_PAYMENT", contactId: vA.id, issueDate: new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10), dueDate: null, note: null, childIds: [b4, b5], createdById: owner.id });
  const base = `/app/sys/${SYS}/account`;

  const mint = async (userId: string) => {
    const token = "t6cscr" + Math.random().toString(36).slice(2) + Date.now().toString(36);
    const ttl = new Date(Date.now() + 3600_000);
    await prisma.session.create({ data: { userId, tokenHash: sha256(token), userAgent: "qc-t6c-screens", idleExpiresAt: ttl, expiresAt: ttl } });
    return token;
  };
  const host = new URL(BASE).hostname;
  const pageAs = async (userId: string, vp: { width: number; height: number }) => {
    const bc = await ((browser as Any).createBrowserContext ?? (browser as Any).createIncognitoBrowserContext).call(browser);
    const p = await bc.newPage();
    await p.evaluateOnNewDocument("window.__name = window.__name || ((f) => f);");
    await p.setViewport({ ...vp, deviceScaleFactor: 1 });
    await p.setCookie({ name: "shark_session", value: await mint(userId), domain: host, path: "/" }, { name: "shark_tenant", value: tid, domain: host, path: "/" });
    // ดาวน์โหลดในเบราว์เซอร์ = Blob ฝั่งเครื่อง — ดักไว้อ่านเนื้อไฟล์ + ชื่อไฟล์ (ไม่มีอะไรออกจากเครื่อง)
    await p.evaluateOnNewDocument(`(() => {
      window.__dl = [];
      const orig = URL.createObjectURL.bind(URL);
      URL.createObjectURL = (b) => { const u = orig(b); window.__blobs = window.__blobs || {}; window.__blobs[u] = b; return u; };
      const click = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () { if (this.download && window.__blobs && window.__blobs[this.href]) { const n = this.download; window.__blobs[this.href].arrayBuffer().then((ab) => window.__dl.push({ name: n, text: new TextDecoder("utf-8", { ignoreBOM: true }).decode(new Uint8Array(ab)) })); return; } return click.call(this); };
    })();`);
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
  const text = (p: Pg, sel = "body") => p.evaluate((s: string) => (document.querySelector(s) as HTMLElement | null)?.innerText ?? "", sel);
  const click = (p: Pg, sel: string) => p.evaluate((s: string) => (document.querySelector(s) as HTMLElement)?.click(), sel);
  const submit = async (p: Pg, sel: string) => {
    await Promise.all([p.waitForNavigation({ waitUntil: "networkidle0", timeout: 60_000 }).catch(() => null), click(p, sel)]);
  };
  const setVal = (p: Pg, sel: string, v: string) => p.evaluate((s: string, val: string) => {
    const el = document.querySelector(s) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null;
    if (!el) return false;
    el.value = val;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }, sel, v);
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  let curPage: Pg | null = null;
  const dlList = async (): Promise<{ name: string; text: string }[]> => (curPage ? await curPage.evaluate(() => (window as Any).__dl ?? []) : []);
  const downloaded = async (re: RegExp) => {
    for (let i = 0; i < 20; i++) {
      const f = (await dlList()).find((x) => re.test(x.name));
      if (f) return f.text;
      await wait(250);
    }
    return null;
  };
  const noErr = async (p: Pg) => !/Application error|Internal Server Error|Unhandled Runtime Error/.test(await text(p));

  // ═══ S1 หน้ารวมรายงาน → ส่งออกงบตามผัง DBD ═══
  console.log("\nS1 ส่งออกงบตามผังสำหรับกรอก DBD e-Filing:");
  const D = await pageAs(owner.id, DESK);
  curPage = D;
  await go(D, `${base}/reports`);
  await shot(D, "d-reports-index");
  chk("S1.1", "หน้ารวมรายงาน: การ์ด DBD เป็นลิงก์จริง · ไม่มี 'เร็ว ๆ นี้'", (await has(D, '[data-testid="reports-dbd"]')) && !(await has(D, '[data-testid="reports-dbd-soon"]')) && !/เร็ว ๆ นี้/.test(await text(D)), "ลิงก์", null);
  await submit(D, '[data-testid="reports-dbd"]');
  await shot(D, "d-dbd");
  const t1 = await text(D);
  chk("S1.2", "หน้า DBD: ป้ายร่าง · ไม่ใช่ไฟล์ยื่น · แบบ 2 · มีบัญชีไม่จับคู่ 9999 · ตรวจไม่ผ่าน · ไม่มีข้อผิดพลาด", (await has(D, '[data-testid="statement-draft-label"]')) && /ไม่ใช่ไฟล์ยื่น/.test(t1) && /แบบ 2 — บริษัทจำกัด/.test(t1) && (await has(D, '[data-testid="dbd-unmapped-9999"]')) && (await has(D, '[data-testid="dbd-checks-bad"]')) && (await noErr(D)), "ครบ", t1.slice(0, 300));
  chk("S1.3", "ถ้อยคำ: ไม่มี 'ไฟล์ยื่น DBD' · ไม่มี path ภายใน/ป้าย [V]", !/ไฟล์ยื่น DBD|references\/|\.md\b|\[V\]|\[U\]|\[S\]/.test(t1), "ไม่มี", null);
  for (const s of ["bs", "pl", "equity", "unmapped", "checks"]) await click(D, `[data-testid="dbd-dl-${s}"]`);
  const dlBs = await downloaded(/-bs-.*\.csv$/);
  const dlChecks = await downloaded(/-checks-.*\.csv$/);
  chk("S1.4", "ปุ่ม CSV 5 แผ่นดาวน์โหลดได้ (ในเครื่อง) · บรรทัดแรก = ป้ายร่าง · มีบรรทัด 1.1", !!dlBs && /^﻿"?ร่างสำหรับผู้ทำบัญชี\/ผู้สอบบัญชี/.test(dlBs) && /"?1\.1"?,"?เงินสดและรายการเทียบเท่าเงินสด/.test(dlBs) && !!dlChecks && (await dlList()).filter((x) => x.name.endsWith(".csv")).length >= 5, "5 csv", (await dlList()).map((x) => x.name));
  await setVal(D, '[data-testid="dbd-map-from"]', "9999");
  await setVal(D, '[data-testid="dbd-map-line"]', "BS:1.9");
  await submit(D, '[data-testid="dbd-map-save"]');
  await shot(D, "d-dbd-after-map");
  chk("S1.5", "เพิ่มแถวจับคู่ 9999 → 1.9 ⇒ ข้อความสำเร็จ · ไม่มีบัญชีค้าง · ตรวจผ่านทุกข้อ · แถวของร้าน 1", (await has(D, '[data-testid="dbd-msg"]')) && !(await has(D, '[data-testid="dbd-unmapped"]')) && (await has(D, '[data-testid="dbd-checks-ok"]')) && (await has(D, '[data-testid="dbd-map-row-0"]')), "ผ่าน", (await text(D, '[data-testid="dbd-checks"]')).slice(0, 300));
  await click(D, '[data-testid="dbd-map-defaults"] summary');
  await wait(200);
  await shot(D, "d-dbd-defaults-open");
  chk("S1.6", "ค่าเริ่มต้นของระบบเปิดดูได้", (await D.evaluate(() => (document.querySelector('[data-testid="dbd-map-defaults"]') as HTMLDetailsElement)?.open)) === true, true, null);
  await setVal(D, '[data-testid="dbd-form"]', "1");
  await submit(D, '[data-testid="dbd-apply"]');
  await shot(D, "d-dbd-form1");
  const t2 = await text(D);
  chk("S1.7", "เลือกแบบ 1 ⇒ ห้างหุ้นส่วนจดทะเบียน · ส่วนของผู้เป็นหุ้นส่วน · คำเตือนแบบไม่ได้มาจากประเภท · แถวของบริษัทไม่มีผล (9999 ค้าง)", /แบบ 1 — ห้างหุ้นส่วนจดทะเบียน/.test(t2) && /ส่วนของผู้เป็นหุ้นส่วน/.test(t2) && (await has(D, '[data-testid="dbd-warning-DBD_EXPORT_ENTITY_UNCONFIRMED"]')) && (await has(D, '[data-testid="dbd-unmapped-9999"]')), "แบบ 1", t2.slice(0, 200));
  await go(D, `${base}/reports/dbd`);
  await submit(D, '[data-testid="dbd-map-del-0"]');
  chk("S1.8", "ลบแถวจับคู่ ⇒ 9999 กลับมาค้าง", (await has(D, '[data-testid="dbd-msg"]')) && (await has(D, '[data-testid="dbd-unmapped-9999"]')), "ค้าง", null);
  await click(D, '[data-testid="dbd-nocmp"]');
  await submit(D, '[data-testid="dbd-apply"]');
  chk("S1.9", "ติ๊ก 'ไม่แสดงงวดก่อน' ⇒ ไม่มีคอลัมน์งวดก่อน", !/งวดก่อน\t|งวดก่อน\n/.test(await text(D, '[data-testid="dbd-bs"]')) && /cmp=0/.test(D.url()), "ไม่มี", D.url());

  // ═══ S2 ไฟล์รายการโอน ═══
  console.log("\nS2 ไฟล์รายการโอน (รูปแบบที่ร้านตั้งเอง):");
  await go(D, `${base}/payment-files`);
  await shot(D, "d-payfile-pick");
  const n1 = (await prisma.accountDocument.findFirst({ where: { id: b1 }, select: { docNo: true } })).docNo;
  const n2 = (await prisma.accountDocument.findFirst({ where: { id: b2 }, select: { docNo: true } })).docNo;
  const n3 = (await prisma.accountDocument.findFirst({ where: { id: b3 }, select: { docNo: true } })).docNo;
  chk("S2.1", "หน้าเลือก: ชื่อ 'ไฟล์รายการโอน (รูปแบบที่ร้านตั้งเอง) — ตรวจกับธนาคารก่อนใช้' · รายการค้างจ่าย 5 ใบ · ไม่มีคำว่า 'ไฟล์ของธนาคาร'", /ไฟล์รายการโอน \(รูปแบบที่ร้านตั้งเอง\) — ตรวจกับธนาคารก่อนใช้/.test(await text(D)) && (await D.$$('[data-testid^="payfile-pick-"]')).length === 5 && !/ไฟล์ของธนาคาร/.test(await text(D)), "5", (await D.$$('[data-testid^="payfile-pick-"]')).length);
  for (const n of [n1, n2, n3]) await click(D, `[data-testid="payfile-pick-${n}"]`);
  await submit(D, '[data-testid="payfile-preview"]');
  await shot(D, "d-payfile-preview");
  const tp = await text(D);
  chk("S2.2", "ตัวอย่าง: 2 รายการ รวม 39,640.00 (11,640 + 28,000) · คำเตือนรูปแบบที่ร้านตั้งเอง · ผู้ขาย B ขาดบัญชี (ฟอร์มกรอก)", /2 รายการ · รวม 39,640\.00 บาท/.test(tp) && (await has(D, '[data-testid="payfile-warning-PAYFILE_CUSTOM_FORMAT"]')) && (await has(D, `[data-testid="payfile-payee-form-${n3}"]`)), "39,640.00", (await text(D, '[data-testid="payfile-preview-total"]')));
  await setVal(D, `[data-testid="payfile-payee-form-${n3}"] [data-testid="payee-bank-name"]`, "กรุงไทย");
  await setVal(D, `[data-testid="payfile-payee-form-${n3}"] [data-testid="payee-account-no"]`, "987-6-54321-0");
  await submit(D, `[data-testid="payfile-payee-form-${n3}"] [data-testid="payee-save"]`);
  await shot(D, "d-payfile-payee-saved");
  chk("S2.3", "กรอกบัญชีผู้รับ ⇒ 3 รายการ รวม 45,460.00 (+ 5,820)", /บันทึกบัญชีรับเงินแล้ว/.test(await text(D)) && /3 รายการ · รวม 45,460\.00 บาท/.test(await text(D)), "45,460.00", await text(D, '[data-testid="payfile-preview-total"]'));
  await submit(D, '[data-testid="payfile-prepare"]');
  await shot(D, "d-payfile-created");
  const td = await text(D);
  chk("S2.4", "สร้างไฟล์ ⇒ หน้ารายละเอียด: สร้างไฟล์แล้ว (ยังไม่ส่ง) · 3 รายการ · ยังไม่บันทึกจ่าย", (await has(D, '[data-testid="payfile-detail"]')) && /สร้างไฟล์แล้ว \(ยังไม่ส่ง\)/.test(td) && /3 รายการ · รวม 45,460\.00/.test(td) && (await D.$$('[data-testid^="payfile-item-"]')).length === 3, "detail", td.slice(0, 300));
  await click(D, '[data-testid="payfile-download"]');
  const dlFile = await downloaded(/^payment-PF\d{6}-0001\.csv$/);
  chk("S2.5", "ดาวน์โหลดไฟล์ (ในเครื่อง): BOM · แถวหัว · 3 แถว · ยอด 11640.00", !!dlFile && dlFile.startsWith("﻿") && dlFile.trim().split(/\r\n/).length === 4 && /"11640\.00"/.test(dlFile), "csv", dlFile?.slice(0, 300));
  await setVal(D, '[data-testid="payfile-sent-note"]', "อ้างอิงธนาคาร 778899");
  await submit(D, '[data-testid="payfile-mark-sent"]');
  await shot(D, "d-payfile-sent");
  chk("S2.6", "ทำเครื่องหมายส่งแล้ว ⇒ สถานะ + หมายเหตุ · ไม่มีปุ่มส่งซ้ำ", /ทำเครื่องหมายว่าส่งให้ธนาคารแล้ว/.test(await text(D, '[data-testid="payfile-detail-status"]')) && /อ้างอิงธนาคาร 778899/.test(await text(D)) && !(await has(D, '[data-testid="payfile-mark-sent"]')), "SENT", await text(D, '[data-testid="payfile-detail-status"]'));
  // ใบรวมจ่าย → ปุ่มไฟล์รายการโอน
  await go(D, `${base}/combined-payment/${cp.id}`);
  await shot(D, "d-cp-link");
  chk("S2.7", "หน้าใบรวมจ่ายมีปุ่ม 'ไฟล์รายการโอน (รูปแบบที่ร้านตั้งเอง)'", await has(D, '[data-testid="cp-payfile-link"] a'), "ปุ่ม", null);
  await submit(D, '[data-testid="cp-payfile-link"] a');
  await shot(D, "d-payfile-from-cp");
  chk("S2.8", "จากใบรวมจ่าย: 2 รายการ รวม 5,000.00 · อ้างเลขใบรวมจ่าย", /จากใบรวมจ่าย/.test(await text(D)) && /2 รายการ · รวม 5,000\.00 บาท/.test(await text(D)), "5,000.00", await text(D, '[data-testid="payfile-preview-total"]'));
  await submit(D, '[data-testid="payfile-prepare"]');
  await setVal(D, '[data-testid="payfile-void-reason"]', "ทดสอบยกเลิก");
  await submit(D, '[data-testid="payfile-void"]');
  await shot(D, "d-payfile-voided");
  chk("S2.9", "ยกเลิกไฟล์ (มีเหตุผล) ⇒ สถานะยกเลิก · ไม่มีปุ่มดาวน์โหลด", /ยกเลิก/.test(await text(D, '[data-testid="payfile-detail-status"]')) && !(await has(D, '[data-testid="payfile-download"]')), "VOIDED", await text(D, '[data-testid="payfile-detail-status"]'));
  // แม่แบบ
  await go(D, `${base}/payment-files`);
  chk("S2.9b", "หน้าเลือก: ใบที่อยู่ในไฟล์ที่ยังไม่ยกเลิกมีป้าย 'อยู่ในไฟล์ …' (ใบของไฟล์ที่ยกเลิกไม่มี)", (await has(D, `[data-testid="payfile-pick-inbatch-${n1}"]`)) && !(await D.$$('[data-testid^="payfile-pick-inbatch-"]').then((x: Any[]) => x.length !== 3)), 3, (await D.$$('[data-testid^="payfile-pick-inbatch-"]')).length);
  await click(D, '[data-testid="payfile-templates"] summary');
  await wait(200);
  await shot(D, "d-payfile-templates");
  await setVal(D, '[data-testid="payfile-templates-json"]', "[{bad json");
  await submit(D, '[data-testid="payfile-templates-save"]');
  chk("S2.10", "แม่แบบ JSON ผิด ⇒ ข้อความผิดพลาด (ไม่บันทึก)", (await has(D, '[data-testid="payfile-err"]')) && /JSON/.test(await text(D, '[data-testid="payfile-err"]')), "err", await text(D, '[data-testid="payfile-err"]'));
  await click(D, '[data-testid="payfile-templates"] summary');
  await setVal(D, '[data-testid="payfile-debit-account"]', "111-2-33333-4");
  await setVal(D, '[data-testid="payfile-templates-json"]', JSON.stringify([{ id: "kb-test", name: "ทดสอบความกว้างคงที่", layout: "FIXED", headerRow: false, lineEnding: "CRLF", encoding: "UTF8", columns: [{ field: "accountNo", width: 10, format: "DIGITS" }, { field: "amount", width: 12, align: "RIGHT", pad: "0", format: "0.00_NODOT" }], headerTemplate: "H{debitAccount:15}", trailerTemplate: "T{count:5}{totalSatang:15}" }]));
  await submit(D, '[data-testid="payfile-templates-save"]');
  chk("S2.11", "บันทึกแม่แบบของร้าน ⇒ มีให้เลือก 2 แม่แบบ", /บันทึกแม่แบบไฟล์แล้ว/.test(await text(D)) && (await D.$$('[data-testid="payfile-template"] option')).length === 2, 2, (await D.$$('[data-testid="payfile-template"] option')).length);
  await click(D, `[data-testid="payfile-pick-${n2}"]`);
  await setVal(D, '[data-testid="payfile-template"]', "kb-test");
  await submit(D, '[data-testid="payfile-preview"]');
  await shot(D, "d-payfile-fixed-preview");
  const pre = await text(D, '[data-testid="payfile-content-preview"] pre');
  chk("S2.12", "ตัวอย่างตามแม่แบบความกว้างคงที่: แถวหัว · รายการ · แถวท้าย · คำเตือนซ้ำ (อยู่ในไฟล์ 0001)", /^H111-2-33333-4  /.test(pre) && /1234567890000002800000/.test(pre) && /T00001000000002800000/.test(pre) && (await has(D, '[data-testid="payfile-warning-PAYFILE_DUPLICATE"]')) && (await has(D, '[data-testid="payfile-ack-dup"]')), "fixed", pre);

  // ═══ S3 มือถือ ═══
  console.log("\nS3 มือถือ:");
  const M = await pageAs(owner.id, MOB);
  await go(M, `${base}/reports/dbd`);
  await shot(M, "m-dbd");
  chk("S3.1", "มือถือ DBD: ไม่มีข้อผิดพลาด · ไม่ล้นแนวนอนทั้งหน้า", (await noErr(M)) && (await M.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)), "พอดีจอ", await M.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]));
  await go(M, `${base}/payment-files?doc=${b1}&doc=${b2}`);
  await shot(M, "m-payfile-preview");
  chk("S3.2", "มือถือ ตัวอย่างไฟล์: ไม่ล้นแนวนอนทั้งหน้า", (await noErr(M)) && (await M.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)), "พอดีจอ", await M.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]));
  const f1 = await prisma.accountPaymentFile.findFirst({ where: { tenantId: tid }, orderBy: { createdAt: "asc" }, select: { id: true } });
  await go(M, `${base}/payment-files?file=${f1.id}`);
  await shot(M, "m-payfile-detail");
  chk("S3.3", "มือถือ รายละเอียดไฟล์: ไม่ล้นแนวนอนทั้งหน้า", (await noErr(M)) && (await M.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)), "พอดีจอ", await M.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]));
  console.log(`\nภาพ ${shots.length} ภาพ:\n${shots.join("\n")}`);
} catch (e) {
  chk("CRASH", "จบ", false, "จบ", e instanceof Error ? `${e.message.slice(0, 400)}\n${e.stack?.split("\n").slice(1, 5).join("\n")}` : String(e));
} finally {
  await browser.close().catch(() => undefined);
  rmSync(DL, { recursive: true, force: true });
  if (tid && !KEEP) await purgeTenant(tid).catch(() => undefined);
  for (const u of KEEP ? [] : users) await prisma.user.delete({ where: { id: u } }).catch(() => undefined);
  await prisma.$disconnect();
}
const failed = cks.filter((c) => !c.ok);
console.log(`\nJSON_SUMMARY ${JSON.stringify({ total: cks.length, passed: cks.length - failed.length, findings: failed.map((f) => f.id) })}`);
process.exit(failed.length ? 1 : 0);
