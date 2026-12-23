// @ts-nocheck — HRAPI-LIVE C2: OAuth จริง (discovery → DCR → หน้าเข้าสู่ระบบ/ความยินยอมในเบราว์เซอร์ → แลกโทเคน → MCP) ด้วยลูกข่าย SDK จริง
//   ฉาก: owner-notick · staff-tick · (offboard แยก: STAGE=offboard ใช้โทเคนที่เก็บไว้)
import { createServer } from "node:http";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { BASE, cardOf, ck, closeBrowser, context, E, finish, HR, lastProposal, launch, logTo, mcp, note, openAi, P, problems, rest, RUN, shot, sleep, T } from "./hrapi-live-lib.mts";
const NM = "/root/hr-runs/hrapi-live/client/node_modules/@modelcontextprotocol/sdk/dist/esm/client";
const { Client } = await import(`${NM}/index.js`);
const { StreamableHTTPClientTransport } = await import(`${NM}/streamableHttp.js`);
const STAGE = process.env.STAGE ?? "connect";
const log = logTo(`oauth-${STAGE}`);
const CBPORT = 3997, CB = `http://127.0.0.1:${CBPORT}/callback`;
let got = null;
const cb = createServer((q, r) => { const u = new URL(q.url, CB); if (u.pathname === "/callback") got = Object.fromEntries(u.searchParams); r.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end("<h1>เชื่อมแล้ว ปิดหน้านี้ได้</h1>"); });
await new Promise((r) => cb.listen(CBPORT, "127.0.0.1", r));
class Prov {
  constructor(name) { this.name = name; }
  get redirectUrl() { return CB; }
  get clientMetadata() { return { client_name: this.name, redirect_uris: [CB], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }; }
  state() { return (this.st ??= Math.random().toString(36).slice(2)); }
  clientInformation() { return this.ci; } saveClientInformation(x) { this.ci = x; log({ who: this.name, dcr: x }); }
  tokens() { return this.tk; } saveTokens(t) { this.tk = t; log({ who: this.name, tokens: { ...t, access_token: "<redacted>", refresh_token: "<redacted>" } }); }
  redirectToAuthorization(u) { this.url = u; } saveCodeVerifier(v) { this.v = v; } codeVerifier() { return this.v; }
}
const wrap = (c, who) => ({
  c, list: async () => { const out = []; let cursor; do { const r = await c.listTools(cursor ? { cursor } : {}); out.push(...r.tools); cursor = r.nextCursor; } while (cursor); log({ who, method: "tools/list", names: out.map((t) => t.name) }); return out; },
  call: async (name, args = {}) => { let r; try { r = await c.callTool({ name, arguments: args }); } catch (e) { r = { isError: true, thrown: `${e.name}: ${e.message}`, code: e.code }; } log({ who, tool: name, args, result: r }); return { ok: !r.isError, s: r.structuredContent, text: (r.content ?? []).map((x) => x.text).join("\n") || r.thrown || "" }; },
});
/** เชื่อมทั้งเส้น · login = เข้าสู่ระบบจริงด้วยอีเมล+OTP บนหน้า (ไม่ใช้คุกกี้ที่สร้างเอง) */
async function connect(name, email, tick, prefix, vp) {
  const prov = new Prov(name);
  const c = new Client({ name, version: "1.0.0" }, { capabilities: {} });
  let tr = new StreamableHTTPClientTransport(new URL(`${BASE}/api/v1/mcp`), { authProvider: prov });
  const err = await c.connect(tr).then(() => null, (e) => e);
  ck(`${prefix}: 401 → ลูกข่ายค้นหา metadata + DCR เอง`, err?.constructor?.name === "UnauthorizedError" && prov.url && prov.ci?.client_id, String(err?.message ?? err));
  const ctx = await context(null, vp); const page = await ctx.newPage(); got = null;
  await page.goto(String(prov.url), { waitUntil: "networkidle" });
  ck(`${prefix}: ยังไม่ล็อกอิน → หน้าเข้าสู่ระบบบอกว่ากำลังเชื่อมแอป`, await page.getByTestId("login-oauth-context").count() === 1, page.url().replace(BASE, ""));
  await shot(page, `oauth-${prefix}-0-login`);
  await page.fill('input[name="email"]', email); await page.click('button[type="submit"]');
  await page.locator('input[name="code"]').waitFor({ timeout: 30000 }); await sleep(500);
  const otp = /\b(\d{6})\b/.exec(await page.evaluate(() => document.body.innerText))?.[1] ?? "";
  if (!(await page.locator('input[name="code"]').inputValue())) await page.fill('input[name="code"]', otp);
  await page.locator('input[name="code"]').press("Enter");
  await page.getByTestId("oauth-consent-form").waitFor({ timeout: 45000 }); await sleep(800);
  const hrBoxes = page.locator('[data-testid="oauth-consent-skill-group-hr"] input[type="checkbox"]');
  const ids = await hrBoxes.evaluateAll((els) => els.map((e) => [e.value, e.checked]));
  ck(`${prefix}: กล่อง "งานบุคคล" แยก ไม่ติ๊กไว้ให้`, ids.length > 0 && ids.every((x) => !x[1]), ids);
  note(await page.getByTestId("oauth-consent-skill-group-hr").innerText());
  await shot(page, `oauth-${prefix}-1-consent`, true);
  await shot(page, `oauth-${prefix}-1b-hrbox`, false, page.getByTestId("oauth-consent-skill-group-hr"));
  const total0 = await page.getByTestId("oauth-consent-total-tools").innerText();
  for (const id of tick === "all" ? ids.map((x) => x[0]) : tick) await page.getByTestId(`oauth-consent-skill-${id}`).check();
  await shot(page, `oauth-${prefix}-2-ticked`, true);
  const total1 = await page.getByTestId("oauth-consent-total-tools").innerText();
  note({ prefix, totalBefore: total0, totalAfter: total1 });
  await page.getByTestId("oauth-consent-allow").click();
  for (let i = 0; i < 60 && !got; i++) await sleep(500);
  ck(`${prefix}: กดอนุญาต → รหัสกลับถึงแอป`, !!got?.code && got.state === prov.st, Object.keys(got ?? {}).join(","));
  await tr.finishAuth(got.code);
  tr = new StreamableHTTPClientTransport(new URL(`${BASE}/api/v1/mcp`), { authProvider: prov });
  const c2 = new Client({ name, version: "1.0.0" }, { capabilities: {} }); await c2.connect(tr);
  await ctx.close();
  return { m: wrap(c2, prefix), prov, shown: Number(total1) };
}
if (STAGE === "connect") {
  await P.membership.update({ where: { id: E.users.staff.membershipId }, data: { permissions: { "hr.leave.request": true, "ai.chat.send": true } } });
  // (a) เจ้าของร้าน ไม่ติ๊กงานบุคคล
  const a = await connect("LIVE No-HR app", E.users.owner.email, [], "owner-notick", { w: 1280, h: 900 });
  const ta = await a.m.list();
  ck("owner-notick: ไม่มีเครื่องมือ HR เลย", !ta.some((t) => /^hr_|pending_leaves/.test(t.name)), `${ta.length} tools`);
  ck("owner-notick: จำนวนบนหน้า = tools/list จริง", ta.length === a.shown, `${a.shown} vs ${ta.length}`);
  const no = await a.m.call("hr_employees_list"); ck("owner-notick: เรียก hr_employees_list ตรง ๆ = ปฏิเสธ", !no.ok, no.text);
  const waiting = await P.approvalRequest.count({ where: { tenantId: T, status: "PENDING", entityType: { startsWith: "Hr" } } });
  const ap = await a.m.call("approvals_pending");
  ck("owner-notick: approvals_pending ไม่เปิดเผยคำขอ HR (ในฐานมีรออยู่)", waiting > 0 && ap.ok && !/hr|ลา|กะ/i.test(JSON.stringify(ap.s?.rows ?? ap.s?.requests ?? [])), `db waiting=${waiting} · ${ap.text.slice(0, 500)}`);
  // (b) พนักงาน ติ๊กทุกข้อที่เห็น
  const b = await connect("LIVE Staff app", E.users.staff.email, "all", "staff-tick", { w: 390, h: 844 });
  const tb = (await b.m.list()).map((t) => t.name);
  ck("staff: มี hr_me_* · ไม่มีเครื่องมือของคนอื่น", tb.some((n) => n.startsWith("hr_me_")) && !tb.some((n) => /^hr_(payroll|payslips|salary|employees|settings|api|pay_)/.test(n)), tb.filter((n) => /^hr_|leaves/.test(n)).join(","));
  const meg = await b.m.call("hr_me_get"); ck("staff: hr_me_get ของตัวเอง", meg.ok && /น้ำฝน/.test(meg.text), meg.text.slice(0, 400));
  const ps = await b.m.call("hr_me_payslips_list"); ck("staff: hr_me_payslips_list", ps.ok, ps.text.slice(0, 500));
  const slip = await b.m.call("hr_me_payslips_get", { runId: E.paidRun.id });
  const item = await P.hrPayrollItem.findFirst({ where: { runId: E.paidRun.id, employeeId: E.employees.namfon } });
  ck("staff: สลิปของตัวเอง สุทธิตรงฐาน", slip.ok && slip.text.includes(String(item.netSatang)), slip.text.slice(0, 500));
  for (const [n, x] of [["hr_payslips_get", { runId: E.paidRun.id, employeeId: E.employees.prae }], ["hr_payroll_runs_list", {}], ["hr_employees_get", { employeeId: E.employees.prae }]]) { const r = await b.m.call(n, x); ck(`staff: ${n} ของคนอื่น = ปฏิเสธ`, !r.ok, r.text); }
  const bal = await b.m.call("hr_me_leave_balances_list"); ck("staff: วันลาคงเหลือ", bal.ok, bal.text.slice(0, 700));
  const pol = (await P.hrLeavePolicy.findMany({ where: { tenantId: T, systemId: HR, active: true } })).find((x) => /ลากิจ|กิจ/.test(x.name)) ?? (await P.hrLeavePolicy.findFirst({ where: { tenantId: T, systemId: HR } }));
  const d = new Date(Date.now() + 21 * 864e5); while ([0, 6].includes(d.getUTCDay())) d.setUTCDate(d.getUTCDate() + 1); const day = d.toISOString().slice(0, 10);
  const n0 = await P.hrLeave.count({ where: { tenantId: T } });
  const lv = await b.m.call("hr_me_leaves_create", { policyId: pol.id, fromDate: day, toDate: day, reason: "พาแม่ไปโรงพยาบาล" });
  const p = await lastProposal({ kind: "hr.me.leaves.create" });
  ck("staff: เสนอใบลา → ได้ข้อเสนอ ยังไม่เขียนใบลา", lv.ok && p && (await P.hrLeave.count({ where: { tenantId: T } })) === n0, lv.text);
  ck("staff: คำตอบถึงแอปมีแต่ชื่องาน (ไม่มีชื่อ/เหตุผล/วัน)", !/น้ำฝน|โรงพยาบาล/.test(lv.text) && !lv.text.includes(day), lv.text);
  note("CARD " + p.summary);
  const own = await context("owner", { w: 1280, h: 900 }); const op = await own.newPage(); await openAi(op);
  ck("เจ้าของร้านเปิดแผงเลขา: ไม่เห็นการ์ดของพนักงาน", !(await cardOf(op, p.id)) && !(await op.evaluate(() => document.body.innerText)).includes("โรงพยาบาล")); await shot(op, "oauth-owner-does-not-see-staff-card");
  const AUTH = await import("@/lib/mobile/auth" as string); const ot = (await AUTH.issueMobileToken(E.users.owner.userId, { userAgent: "qc-hrapi-live" })).token;
  const force = await fetch(`${BASE}/api/mobile/secretary/proposals/${p.id}/approve`, { method: "POST", headers: { authorization: `Bearer ${ot}`, "x-tenant-id": T, "content-type": "application/json" }, body: JSON.stringify({ seenFull: true }) }); const ft = await force.text(); log({ who: "owner-mobile", approve: p.id, status: force.status, body: ft });
  ck("เจ้าของร้านยิงอนุมัติตรงผ่าน API มือถือ = ไม่ได้", (await P.aiProposal.findUnique({ where: { id: p.id } })).status === "PENDING" && (await P.hrLeave.count({ where: { tenantId: T } })) === n0, `${force.status} ${ft.slice(0, 300)}`);
  const sc = await context("staff", { w: 390, h: 844 }); const sp = await sc.newPage(); await openAi(sp, "/app/me/hr");
  const card = await cardOf(sp, p.id); ck("พนักงานเห็นการ์ดของตัวเองครบ", !!card, card ? await card.innerText() : "none");
  if (card) { await card.scrollIntoViewIfNeeded(); await shot(sp, "oauth-staff-own-leave-card"); await card.getByRole("button", { name: /ยืนยันทำเลย/ }).click(); await sleep(6000); await shot(sp, "oauth-staff-own-leave-done"); }
  const nl = await P.hrLeave.findFirst({ where: { tenantId: T, employeeId: E.employees.namfon, fromDate: new Date(`${day}T00:00:00Z`) } });
  ck("ใบลาเกิดหลังเจ้าตัวกด (รออนุมัติ)", nl?.status === "PENDING" && (await P.hrLeave.count({ where: { tenantId: T } })) === n0 + 1, nl && { st: nl.status, id: nl.id });
  writeFileSync(`${RUN}/oauth-staff.json`, JSON.stringify({ tk: b.prov.tk, ci: b.prov.ci }), { mode: 0o600 });
  for (const [w, pg, name] of [[op, "/oauth/connections", "oauth-connections-owner"], [op, "/app/settings/api", "settings-api-owner"], [sp, "/oauth/connections", "oauth-connections-staff"]]) { await w.goto(BASE + pg, { waitUntil: "networkidle" }); await sleep(500); await shot(w, name, true); note(`${name}: ${(await w.evaluate(() => document.body.innerText)).slice(0, 1500)}`); }
} else if (STAGE === "approvals") {
  // คำขอ HR ในสายอนุมัติ: แอปไม่ติ๊กงานบุคคล = ไม่เห็น · ติ๊ก = เห็น (ตัวควบคุม) · แอปพนักงาน: เครื่องมืออ่านรวมไม่รั่วของคนอื่น
  const A = await import("@/lib/modules/approval/service" as string);
  if (!(await P.approvalPolicy.findFirst({ where: { tenantId: T, entityType: "HrLeave" } }))) await A.createPolicy({ tenantId: T }, { name: "ใบลา LIVE", entityType: "HrLeave", steps: [{ order: 1, approverRole: "OWNER" }] });
  const keys = JSON.parse(readFileSync(`${RUN}/keys.json`, "utf8")); const pol = await P.hrLeavePolicy.findFirst({ where: { tenantId: T, name: "ลากิจ" } });
  const day = process.env.DAY ?? "2027-02-10"; const lv = await rest(log, keys["hr-operate"].rawKey, "POST", "/leaves", { employeeId: E.employees.nat, policyId: pol.id, fromDate: day, toDate: day }); note(lv.text.slice(0, 300));
  const waiting = await P.approvalRequest.findMany({ where: { tenantId: T, status: "PENDING", entityType: "HrLeave" }, select: { id: true } }); ck("มีคำขอ HrLeave รอในสายอนุมัติ", waiting.length > 0, `${waiting.length}`);
  const a = await connect("LIVE No-HR 2", E.users.owner.email, [], "owner-notick2", { w: 1280, h: 900 }); const r1 = await a.m.call("approvals_pending");
  ck("ไม่ติ๊กงานบุคคล: approvals_pending ไม่บอกว่ามีคำขอ HR", r1.ok && !/ลา|HrLeave/.test(r1.text) && /ทั้งหมด":0/.test(r1.text.replace(/\s/g, "")), r1.text);
  const d1 = await a.m.call("approval_decide", { requestId: waiting[0]?.id, decision: "APPROVED" }), d2 = await a.m.call("approval_decide", { requestId: "cmxzzzzzzzzzzzzzzzzzzzzzz", decision: "APPROVED" }); note([d1.text, d2.text]);
  const b = await connect("LIVE HR app", E.users.owner.email, ["hr", "hr_time"], "owner-tick", { w: 1280, h: 900 }); const r2 = await b.m.call("approvals_pending"); ck("ตัวควบคุม: ติ๊กแล้วเห็นคำขอ HR", r2.ok && !/ทั้งหมด":0/.test(r2.text.replace(/\s/g, "")), r2.text);
  const nb = (await b.m.list()).map((t) => t.name); ck("ติ๊ก 2 ข้อ: ไม่มีเครื่องมือเงินเดือน/ตั้งค่า/ของฉัน", nb.includes("hr_employees_list") && !nb.some((n) => /^hr_(payroll|payslips|me_|settings_get|bank)/.test(n)), `${nb.length} เครื่องมือ · หน้าแสดง ${b.shown}`);
  const f = JSON.parse(readFileSync(`${RUN}/oauth-staff.json`, "utf8")); const s = await mcp(f.tk.access_token, "staff", log);
  for (const [n, x] of [["hr_who_is_on_today", {}], ["hr_late_report", {}], ["hr_labor_percent", {}], ["pending_leaves", {}], ["hr_leave_balance", {}], ["hr_leave_balance", { employeeId: E.employees.prae }], ["approvals_pending", {}], ["hr_me_salary_certs_request", {}], ["hr_me_payslips_get", { runId: "cmxzzzzzzzzzzzzzzzzzzzzzz" }]]) { const r = await s.call(n, x); note(`staff ${n} ${JSON.stringify(x)} → ok=${r.ok} ${r.text.slice(0, 500)}`); }
} else {
  // (c) เจ้าของร้านสิ้นสุดการจ้างน้ำฝนบนหน้าจอจริง → โทเคนใช้ไม่ได้ทันที
  const f = JSON.parse(readFileSync(`${RUN}/oauth-staff.json`, "utf8")); const prov = new Prov("LIVE Staff app"); prov.tk = f.tk; prov.ci = f.ci;
  const raw = async (tk) => { const r = await fetch(`${BASE}/api/v1/mcp`, { method: "POST", headers: { authorization: `Bearer ${tk}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "hr_me_get", arguments: {} } }) }); const t = await r.text(); log({ who: "staff-raw", status: r.status, body: t.slice(0, 800) }); return { st: r.status, t }; };
  const before = await raw(f.tk.access_token); ck("ก่อนสิ้นสุดการจ้าง: โทเคนใช้ได้", before.st === 200 && /น้ำฝน/.test(before.t), before.t.slice(0, 200));
  const ctx = await context("owner", { w: 1280, h: 900 }); const page = await ctx.newPage();
  page.on("dialog", (d) => { note("dialog " + d.message()); d.accept(); });
  await page.goto(`${BASE}/app/sys/${HR}/hr/employees/${E.employees.namfon}?tab=history`, { waitUntil: "networkidle" });
  await page.getByTestId("hr-life-offboard").locator("summary").click(); await sleep(400);
  const sel = page.getByTestId("hr-life-offboard-reason"); note(await sel.innerText()); await sel.selectOption({ index: 1 });
  await page.getByTestId("hr-life-offboard").scrollIntoViewIfNeeded(); await shot(page, "offboard-1-form"); note(await page.getByTestId("hr-life-offboard").innerText());
  await page.getByTestId("hr-life-offboard-confirm").click(); await sleep(6000); await page.waitForLoadState("networkidle").catch(() => {}); await shot(page, "offboard-2-done", true);
  const emp = await P.hrEmployee.findUnique({ where: { id: E.employees.namfon } }); ck("สถานะพนักงาน = ENDED", emp.employmentStatus === "ENDED", emp.employmentStatus);
  const after = await raw(f.tk.access_token); ck("หลังสิ้นสุดการจ้าง: โทเคนเดิม = ถูกปฏิเสธทันที", after.st === 401, `${after.st} ${after.t.slice(0, 300)}`);
  const rf = await fetch(`${BASE}/api/oauth/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: f.tk.refresh_token, client_id: f.ci.client_id }) }); const rt = await rf.text(); log({ who: "refresh", status: rf.status, body: rt }); ck("refresh token ก็ใช้ไม่ได้", rf.status >= 400, `${rf.status} ${rt.slice(0, 200)}`);
  const g = await P.mcpOAuthGrant.findMany({ where: { tenantId: T, userId: E.users.staff.userId }, select: { revokedAt: true, revokeReason: true } }); note(g);
}
note({ problems }); cb.close(); await closeBrowser(); await finish(`oauth-${STAGE}`);
