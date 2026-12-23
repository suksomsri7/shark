// @ts-nocheck — HRAPI-LIVE D (มือถือ): แอปแบบ web export ของ HEAD นี้ (shoot-cards.mjs prepare) × เซิร์ฟเวอร์จริง 3247 — กล่องรออนุมัติกับการ์ด hr.*
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join } from "node:path";
import { BASE, ck, closeBrowser, E, finish, HR, launch, logTo, mcp, note, P, RUN, shot, sleep, T } from "./hrapi-live-lib.mts";
const DIST = "/root/qc-shark-mobile-hrlive/dist", PORT = 4763, log = logTo("mobile");
const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".ico": "image/x-icon" };
const srv = createServer((q, r) => { const u = new URL(q.url, "http://x"); let f = join(DIST, decodeURIComponent(u.pathname)); if (!f.startsWith(DIST) || !existsSync(f) || statSync(f).isDirectory()) f = join(DIST, "index.html"); r.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream" }).end(readFileSync(f)); });
await new Promise((r) => srv.listen(PORT, "127.0.0.1", r));
const AUTH = await import("@/lib/mobile/auth" as string);
const keys = JSON.parse(readFileSync(`${RUN}/keys.json`, "utf8"));
for (const [i, w] of ["owner", "staff"].entries()) if (!(await P.userPhone.findFirst({ where: { userId: E.users[w].userId } }))) await P.userPhone.create({ data: { userId: E.users[w].userId, phone: `+66800${String(Date.now()).slice(-5)}${i}`, verifiedAt: new Date() } }); // แอปบังคับผูกเบอร์
async function open(who, route = "/secretary/inbox", { w = 390, h = 844 } = {}) {
  const token = (await AUTH.issueMobileToken(E.users[who].userId, { userAgent: "qc-hrapi-live" })).token;
  const ctx = await (await launch()).newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, locale: "th-TH", timezoneId: "Asia/Bangkok" });
  const page = await ctx.newPage(); const errors = [];
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 200)));
  await page.route("https://shark.in.th/**", async (rt) => {
    const q = rt.request(), u = new URL(q.url()); const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (q.method() === "OPTIONS") return rt.fulfill({ status: 204, headers: cors });
    const hd = q.headers(); const r = await fetch(BASE + u.pathname + u.search, { method: q.method(), headers: { authorization: hd.authorization ?? "", "x-tenant-id": hd["x-tenant-id"] ?? "", "content-type": "application/json" }, body: q.method() === "GET" ? undefined : (q.postData() ?? undefined) }).catch(() => null);
    if (!r) return rt.fulfill({ status: 502, headers: cors });
    const body = await r.text(); if (q.method() !== "GET" || /proposals/.test(u.pathname)) log({ who, method: q.method(), path: u.pathname, body: q.postData(), status: r.status, res: body.slice(0, 1500) });
    if (r.status >= 500) errors.push(`${r.status} ${u.pathname}`);
    return rt.fulfill({ status: r.status, headers: cors, contentType: r.headers.get("content-type") ?? "application/json", body });
  });
  await page.addInitScript(([tk, t]) => { localStorage.setItem("shark_theme", "light"); localStorage.setItem("shark_token", tk); localStorage.setItem("shark_tenant", t); localStorage.setItem("shark_lang", "th"); }, [token, T]);
  await page.goto(`http://127.0.0.1:${PORT}${route}`, { waitUntil: "networkidle" }); await sleep(2500);
  return { page, ctx, errors, id: (x) => page.getByTestId(x) };
}
const st = async (id) => (await P.aiProposal.findUnique({ where: { id } })).status;
const scroll = async (a, id, f) => { await a.id(id).evaluate((e, f) => { const s = [e, ...e.querySelectorAll("*")].find((x) => x.scrollHeight > x.clientHeight + 1) ?? e; s.scrollTop = f >= 1 ? s.scrollHeight : (s.scrollHeight - s.clientHeight) * f; }, f); await sleep(600); };
const off = (a, id) => a.id(id).evaluate((e) => e.getAttribute("aria-disabled") === "true" || e.hasAttribute("disabled"));
/** ใบเดียวบนกล่อง: แถว → ใบเต็ม → เลื่อนท้าย → อนุมัติ (→ ยืนยันครั้งที่ 2) */
async function run(who, p, name, needle, two) {
  const a = await open(who); await a.id("sec-inbox-item").first().waitFor({ timeout: 30000 }).catch(() => {});
  const items = a.id("sec-inbox-item"); let row = null; for (let i = 0; i < await items.count(); i++) if ((await items.nth(i).innerText()).includes(needle)) { row = items.nth(i); break; }
  if (!ck(`มือถือ ${name}: เห็นแถว`, !!row, `${await items.count()} แถว`)) { await shot(a.page, `mobile-${name}-MISSING`); note(await a.page.evaluate(() => document.body.innerText)); await a.ctx.close(); return; }
  await row.scrollIntoViewIfNeeded(); note(`ROW[${name}] ${await row.innerText()}`); await shot(a.page, `mobile-${name}-1-row`);
  const btn = row.locator('xpath=ancestor-or-self::*[.//*[@data-testid="sec-inbox-approve"]][1]').getByTestId("sec-inbox-approve").first(); note(`BTN[${name}] ${await btn.innerText()}`);
  await btn.click(); await sleep(1800);
  const D = "sec-inbox-detail", C2 = "sec-inbox-confirm2x";
  if (await a.id(`${D}-text`).count()) {
    const full = await a.id(`${D}-text`).innerText(); const norm = (s) => s.replace(/\s+/g, " ").trim(); ck(`มือถือ ${name}: ใบเต็ม = การ์ดจริงทุกตัว`, norm(full) === norm(p.summary), full);
    await shot(a.page, `mobile-${name}-2-sheet-top`);
    const s = await a.id(`${D}-scroll`).evaluate((e) => { const x = [e, ...e.querySelectorAll("*")].find((x) => x.scrollHeight > x.clientHeight + 1); return x ? x.scrollHeight - x.clientHeight : 0; });
    if (s > 4) ck(`มือถือ ${name}: ยังไม่เลื่อนสุด ปุ่มปิด`, await off(a, `${D}-approve`), `เลื่อนได้ ${s}px`);
    await scroll(a, `${D}-scroll`, 1); ck(`มือถือ ${name}: เลื่อนสุดแล้วปุ่มเปิด`, !(await off(a, `${D}-approve`))); await shot(a.page, `mobile-${name}-3-sheet-end`);
    await a.id(`${D}-approve`).click(); await sleep(2500);
  } else note(`${name}: ไม่มีใบเต็ม (แตะเดียว)`);
  if (two) {
    ck(`มือถือ ${name}: มีชั้นที่สอง ยังไม่ลงมือ`, (await a.id(`${C2}-text`).count()) > 0 && (await st(p.id)) === "PENDING"); await shot(a.page, `mobile-${name}-4-confirm2`); { const s = await a.id(`${C2}-scroll`).evaluate((e) => { const x = [e, ...e.querySelectorAll("*")].find((x) => x.scrollHeight > x.clientHeight + 1); return x ? x.scrollHeight - x.clientHeight : 0; }); if (s > 4) ck(`มือถือ ${name}: ชั้นที่สอง ยังไม่เลื่อนสุด ปุ่มปิด`, await off(a, `${C2}-ok`), `เลื่อนได้ ${s}px`); }
    const txt = await a.page.evaluate(() => document.body.innerText); ck(`มือถือ ${name}: ถ้อยคำกลาง ไม่พูดว่าลบถาวร/ย้อนกลับไม่ได้`, !/ลบถาวร|ย้อนกลับไม่ได้|ย้อนไม่ได้/.test(txt) && /ยืนยันอีกครั้ง/.test(txt), (txt.match(/.*ยืนยันอีกครั้ง.*/g) ?? []).join(" / "));
    await scroll(a, `${C2}-scroll`, 1); await a.id(`${C2}-ok`).click(); await sleep(3500);
  }
  await sleep(1500); await shot(a.page, `mobile-${name}-5-after`); ck(`มือถือ ${name}: ทำแล้ว`, (await st(p.id)) === "EXECUTED", await st(p.id));
  if (a.errors.length) ck(`มือถือ ${name}: ไม่มี error`, false, a.errors.join(" | ")); await a.ctx.close();
}
const latest = (kind) => P.aiProposal.findFirst({ where: { tenantId: T, kind }, orderBy: { createdAt: "desc" } });
const k1 = await mcp(keys["hr-payroll-manage"].rawKey, "key-payroll", log), k2 = await mcp(keys["hr-admin"].rawKey, "key-admin", log);
let r;
const ONLY = process.env.ONLY ?? "";
if (ONLY === "tabs") { // HRAPI-INT-3: ป้ายระบบ + แท็บ เงิน / ลบ-ยกเลิก ตรงกับงานจริง
  await P.aiProposal.updateMany({ where: { tenantId: T, status: "PENDING" }, data: { status: "EXPIRED" } }).catch(() => P.aiProposal.updateMany({ where: { tenantId: T, status: "PENDING" }, data: { expiresAt: new Date(0) } }));
  const emp = E.employees; const made = [];
  const add = async (m, tool, args, cls) => { const t0 = new Date(Date.now() - 1500); const r = await m.call(tool, args); const p = r.ok ? await P.aiProposal.findFirst({ where: { tenantId: T, createdAt: { gte: t0 } }, orderBy: { createdAt: "desc" } }) : null; ck(`เสนอ ${tool}`, !!p, r.text.slice(0, 200)); if (p) made.push({ kind: p.kind, head: p.summary.split(" · ")[0], cls, id: p.id }); };
  await add(k1, "hr_salary_profiles_update", { employeeId: emp.prae, baseSalarySatang: 2_510_000 }, "money"); await add(k1, "hr_bank_files_create", { runId: E.paidRun.id, format: "CSV", presetId: "KTB_BUSINESS" }, "money"); await add(k1, "hr_filing_profile_update", { signerName: "สมศรี ใจงาม" }, "money"); await add(k1, "hr_pay_adjustments_create", { employeeId: emp.ton, period: "2027-03", kind: "BONUS", amountSatang: 70_000 }, "money");
  await add(k2, "hr_ot_policy_update", { maxAheadDays: 45 }, "two"); await add(k2, "hr_employees_update", { employeeId: emp.jay, nickname: "เจย์" }, "plain"); await add(k2, "hr_holidays_create", { date: "2027-02-15", name: "ปิดร้าน" }, "two");
  const a = await open("owner"); await a.id("sec-inbox-item").first().waitFor({ timeout: 30000 }); note((await a.page.evaluate(() => document.body.innerText)).slice(0, 1800)); await shot(a.page, "tabs-all", true);
  const rows = async () => { const out = []; const it = a.id("sec-inbox-item"); for (let i = 0; i < await it.count(); i++) out.push(await it.nth(i).innerText()); return out; };
  const all = await rows(); ck("ทุกงานขึ้นในกล่อง ป้ายงานบุคคล ไม่มีป้าย CRM", all.length >= made.length && all.every((x) => /งานบุคคล/.test(x) && !/CRM/.test(x)), all.map((x) => x.replace(/\n/g, " / ").slice(0, 90)).join(" || "));
  const tabText = await a.id("sec-inbox-tabs").innerText(); note(`TABS ${tabText}`);
  for (const [label, want] of [["เงิน", made.filter((m) => m.cls === "money")], ["ลบ", []]]) { const tab = a.id("sec-inbox-tabs").getByText(new RegExp(`^${label}`)).first(); if (!(await tab.count())) { ck(`แท็บ ${label}: ${want.length ? "มี" : "ไม่มีงานจึงไม่มีแท็บ"}`, want.length === 0, tabText); continue; } await tab.click(); await sleep(1200); const r = await rows(); await shot(a.page, `tabs-${label === "เงิน" ? "money" : "cancel"}`, true); ck(`แท็บ ${label}: ครบ ${want.length} งาน ไม่มีงานอื่น`, r.length === want.length && want.every((w) => r.some((x) => x.includes(w.head))), r.map((x) => x.replace(/\n/g, " / ").slice(0, 80)).join(" || ")); }
  if (a.errors.length) ck("ไม่มี error", false, a.errors.join()); await a.ctx.close();
  // เว็บ: ชุดเดียวกันจากเซิร์ฟเวอร์ตัวเดียว
  const w = await (await import("./hrapi-live-lib.mts")).context("owner", { w: 1280, h: 900 }); const wp = await w.newPage(); await (await import("./hrapi-live-lib.mts")).openAi(wp); await shot(wp, "tabs-web-panel"); note((await wp.getByTestId("ai-scroll").innerText()).slice(0, 1500)); await w.close();
  // อังกฤษ
  const e = await open("owner"); await e.page.evaluate(() => Object.keys(localStorage)).then((k) => note(k)); await e.ctx.close();
  await k1.close(); await k2.close(); srv.close(); await closeBrowser(); await finish("mobile-tabs"); process.exit(0);
}
if (ONLY === "long") { // การ์ดยาว: ต้องเลื่อนถึงท้ายก่อนปุ่มเปิด ทั้งใบอ่านและชั้นที่สอง
  r = await k1.call("hr_bank_files_create", { runId: E.paidRun.id, format: "CSV", presetId: "KTB_BUSINESS" }); ck("เสนอไฟล์โอน", r.ok, r.text); await run("owner", await latest("hr.bankFiles.create"), "bank-file-long", "สร้างไฟล์โอน", true);
  await k1.close(); await k2.close(); srv.close(); await closeBrowser(); await finish("mobile-long"); process.exit(0);
}
r = await k1.call("hr_filing_profile_update", { ssoAccountNo: "0812345678", signerName: "สมศรี ใจงาม" }); ck("เสนอ filing profile", r.ok, r.text); await run("owner", await latest("hr.filingProfile.update"), "filing-profile", "สมศรี", true);
r = await k2.call("hr_attendance_policy_update", { absentAfterMin: 90 }); if (!r.ok) { note(r.text); r = await k2.call("hr_ot_policy_update", { maxAheadDays: 45 }); } ck("เสนอค่าตั้ง", r.ok, r.text); const s1 = await P.aiProposal.findFirst({ where: { tenantId: T }, orderBy: { createdAt: "desc" } }); await run("owner", s1, "settings", s1.summary.split("\n")[1]?.slice(0, 12) ?? s1.summary.slice(0, 12), true);
r = await k2.call("hr_employees_update", { employeeId: E.employees.jay, nickname: "เจย์" }); ck("เสนอแก้พนักงาน", r.ok, r.text); await run("owner", await latest("hr.employees.update"), "employee", "เจย์", false);
// พนักงานกดรับทราบใบเตือน (เสนอผ่านแอปที่เชื่อม OAuth ของเขาเอง)
if (existsSync(`${RUN}/oauth-staff.json`)) {
  const tk = JSON.parse(readFileSync(`${RUN}/oauth-staff.json`, "utf8")).tk.access_token; const s = await mcp(tk, "staff-app", log);
  const ns = await s.call("hr_me_notes_list"); note(ns.text.slice(0, 900)); const w = await P.hrReviewNote.findFirst({ where: { tenantId: T, employeeId: E.employees.namfon, kind: "WRITTEN_WARNING" }, orderBy: { createdAt: "desc" } });
  if (w) { r = await s.call("hr_me_notes_ack", { noteId: w.id }); ck("พนักงานเสนอรับทราบใบเตือน", r.ok, r.text); if (r.ok) { await run("staff", await latest("hr.me.notes.ack"), "warning-ack", "มาสาย", true); const w2 = await P.hrReviewNote.findUnique({ where: { id: w.id } }); ck("ฐาน: บันทึกเวลารับทราบ", !!(w2.acknowledgedAt ?? w2.ackAt ?? w2.employeeAckAt), Object.keys(w2).filter((k) => /ack/i.test(k)).map((k) => `${k}=${w2[k]}`).join()); } }
}
await k1.close(); await k2.close(); srv.close(); await closeBrowser(); await P.session.deleteMany({ where: { userAgent: "qc-hrapi-live", userId: { in: Object.values(E.users).map((u) => u.userId) } } }); await finish("mobile");
