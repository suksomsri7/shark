// @ts-nocheck — HRAPI-INT-3 ลองจริงบนเซิร์ฟเวอร์ของ release candidate: เฉพาะที่เปลี่ยนหลัง e353f2f14 · STAGE=grants|cards|screens|offboard
//   รัน: /root/hr-runs/hrapi-int3/live.sh <stage> · ภาพ /root/qc/hr-api-release-1224 · ร้าน qc-hr-v2 (seed-hr-qc.mts)
import { createServer } from "node:http";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { BASE, cardOf, ck, closeBrowser, context, E, finish, HR, issue, lastProposal, logTo, mcp, NM, note, openAi, P, problems, rest, RUN, shot, sleep, T } from "./hrapi-live-lib.mts";
const { Client } = await import(`${NM}/@modelcontextprotocol/sdk/dist/esm/client/index.js`);
const { StreamableHTTPClientTransport } = await import(`${NM}/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js`);
const STAGE = process.env.STAGE ?? "grants";
const log = logTo(`int3-${STAGE}`);
const S = `/app/sys/${HR}`, ACC = E.systems.ACCOUNT, emp = E.employees;
const own = { userId: E.users.owner.userId, role: "OWNER", unitAccess: [], permissions: {} };
const cx = { tenantId: T, systemId: HR };
const FILE = `${RUN}/int3.json`; const mem = existsSync(FILE) ? JSON.parse(readFileSync(FILE, "utf8")) : {}; const keep = (o) => { Object.assign(mem, o); writeFileSync(FILE, JSON.stringify(mem), { mode: 0o600 }); };

// ── ลูกข่าย OAuth จริง ──
const CBPORT = 3998, CB = `http://127.0.0.1:${CBPORT}/callback`; let got = null;
const cb = createServer((q, r) => { const u = new URL(q.url, CB); if (u.pathname === "/callback") got = Object.fromEntries(u.searchParams); r.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end("<h1>เชื่อมแล้ว</h1>"); });
if (STAGE === "grants" || STAGE === "offboard") await new Promise((r) => cb.listen(CBPORT, "127.0.0.1", r));
class Prov {
  constructor(name) { this.name = name; }
  get redirectUrl() { return CB; }
  get clientMetadata() { return { client_name: this.name, redirect_uris: [CB], grant_types: ["authorization_code", "refresh_token"], response_types: ["code"], token_endpoint_auth_method: "none" }; }
  state() { return (this.st = Math.random().toString(36).slice(2)); }
  clientInformation() { return this.ci; } saveClientInformation(x) { this.ci = x; log({ who: this.name, dcr: x }); }
  tokens() { return this.tk; } saveTokens(t) { this.tk = t; }
  redirectToAuthorization(u) { this.url = u; } saveCodeVerifier(v) { this.v = v; } codeVerifier() { return this.v; }
}
/** เชื่อมทั้งเส้น: 401 → DCR → เข้าสู่ระบบอีเมล+รหัสจริง → หน้ายินยอม (ติ๊กเฉพาะ `only`) → โทเคน · ci = ลูกข่ายเดิม (ไม่ลงทะเบียนใหม่) */
async function connect(name, email, only, prefix, o = {}) {
  const prov = new Prov(name); if (o.ci) prov.ci = o.ci;
  const c = new Client({ name, version: "1.0.0" }, { capabilities: {} });
  let tr = new StreamableHTTPClientTransport(new URL(`${BASE}/api/v1/mcp`), { authProvider: prov });
  await c.connect(tr).catch(() => null);
  // o.login = เข้าสู่ระบบจริงด้วยอีเมล+รหัสบนหน้า (มีเพดานขอรหัสต่ออีเมล) · ไม่งั้น = เซสชันของคนนั้นที่มีอยู่แล้ว
  const who = Object.keys(E.users).find((k) => E.users[k].email === email); const ctx = await context(o.login ? null : who, o.vp ?? { w: 1280, h: 900 }); const page = await ctx.newPage(); got = null;
  await page.goto(String(prov.url), { waitUntil: "networkidle" });
  if (o.login) {
  await page.fill('input[name="email"]', email); await page.click('button[type="submit"]');
  await page.locator('input[name="code"]').waitFor({ timeout: 30000 }); await sleep(500);
  const otp = /\b(\d{6})\b/.exec(await page.evaluate(() => document.body.innerText))?.[1] ?? "";
  if (!(await page.locator('input[name="code"]').inputValue())) await page.fill('input[name="code"]', otp);
  await page.locator('input[name="code"]').press("Enter");
  }
  await page.getByTestId("oauth-consent-form").waitFor({ timeout: 45000 }); await sleep(800);
  await page.evaluate(() => document.querySelectorAll('[data-testid="oauth-consent-skills"] details').forEach((d) => { d.open = true; }));
  const text = await page.evaluate(() => document.body.innerText); const hrText = await page.getByTestId("oauth-consent-skill-group-hr").innerText().catch(() => "");
  const all = await page.locator('[data-testid^="oauth-consent-skill-"][type="checkbox"][name="skills"]').evaluateAll((els) => els.map((e) => [e.value, e.checked]));
  for (const [id, on] of all) if (on !== only.includes(id)) await page.locator(`[data-testid="oauth-consent-skill-${id}"]`).setChecked(only.includes(id), { force: true });
  const now = await page.locator('[data-testid^="oauth-consent-skill-"][type="checkbox"][name="skills"]').evaluateAll((els) => els.filter((e) => e.checked).map((e) => e.value));
  await shot(page, `grant-${prefix}-consent`, true);
  await page.getByTestId("oauth-consent-allow").click(); for (let i = 0; i < 60 && !got; i++) await sleep(500);
  if (!got?.code) throw new Error(`${prefix}: no code ${await page.evaluate(() => document.body.innerText)}`);
  await tr.finishAuth(got.code); await ctx.close();
  const m = await mcp(prov.tk.access_token, prefix, log);
  const grant = await P.mcpOAuthGrant.findFirst({ where: { tenantId: T, clientId: prov.ci.client_id }, orderBy: { createdAt: "desc" } });
  return { m, prov, now, offered: all.map((x) => x[0]), text, hrText, grant: grant.id };
}
const raw = async (tk, name = "list_systems", args = {}) => { const r = await fetch(`${BASE}/api/v1/mcp`, { method: "POST", headers: { authorization: `Bearer ${tk}`, "content-type": "application/json", accept: "application/json, text/event-stream" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }) }); const t = await r.text(); log({ who: "raw", tool: name, status: r.status, body: t.slice(0, 500) }); return { st: r.status, t }; };
const refresh = async (p) => { const r = await fetch(`${BASE}/api/oauth/token`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: p.tk.refresh_token, client_id: p.ci.client_id }) }); return `${r.status} ${(await r.text()).slice(0, 120)}`; };
const NAMES = (await P.hrEmployee.findMany({ where: { tenantId: T } })).flatMap((e) => [e.name, e.nickname]).filter((x) => x && x.length > 2);

/** ข้อมูลข้ามระบบ: การ์ดบอร์ดของใบลา/คำขออนุมัติ · บัญชีธนาคาร + รายการจ่ายเงินเดือนในสมุด · ภ.ง.ด.1 */
async function world() {
  if (mem.board) return mem;
  const SYS = await import("@/lib/modules/system/service"), K = await import("@/lib/modules/kanban/service"), KL = await import("@/lib/modules/kanban/links"), A = await import("@/lib/modules/approval/service");
  const sK = (await SYS.createSystem(T, "KANBAN", "บอร์ดงาน")).id; await SYS.createSystem(T, "BOOKING", "นัดหมาย").catch(() => null);
  const board = await K.createBoard({ tenantId: T, systemId: sK, name: "งานร้าน", visibility: "TENANT" });
  const day = new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10); const pol = await P.hrLeavePolicy.findFirst({ where: { ...cx, category: "SICK" } });
  const lv = await P.hrLeave.create({ data: { ...cx, employeeId: emp.nat, policyId: pol.id, type: "SICK", days: 1, fromDate: new Date(`${day}T00:00:00Z`), toDate: new Date(`${day}T00:00:00Z`), status: "APPROVED" } });
  const nat = await P.hrEmployee.findUnique({ where: { id: emp.nat } });
  const card = async (title, sourceKey, links) => (await KL.createCardFromExternal({ tenantId: T, systemId: sK, actorUserId: null }, { boardId: board.id, title, sourceType: "AUTOMATION", sourceKey, links })).cardId;
  await A.createPolicy({ tenantId: T }, { name: "ใบลา", entityType: "HrLeave", steps: [{ order: 1, approverRole: "OWNER" }] });
  const req = (await A.submitForApproval({ tenantId: T }, { entityType: "HrLeave", entityId: E.leaves.pending, requestedById: E.users.staff.userId })).requestId;
  const cards = { leave: await card(`หาคนแทน: ${nat.name} ลาป่วย ${day}`, `hrleave:${lv.id}`, [{ linkType: "HR_LEAVE", linkId: lv.id, role: "SOURCE" }]), approval: await card("คำขออนุมัติ: ใบลา", `approval:${req}`, [{ linkType: "APPROVAL_REQUEST", linkId: req, role: "SOURCE" }]), hand: await card("ซื้อถุงขยะ", "review:hand", [{ linkType: "HR_LEAVE", linkId: lv.id }]) };
  const je = await P.accountJournalEntry.findUnique({ where: { id: E.paidRun.journalEntryId }, include: { lines: { include: { account: true } } } });
  const bank = je.lines.filter((l) => l.credit > 0).sort((a, b) => b.credit - a.credit)[0]; const fin = await P.accountFinance.create({ data: { tenantId: T, systemId: ACC, type: "BANK", name: "ธนาคารกสิกร ร้าน", ledgerAccountId: bank.accountId } });
  for (const [form, tax, n] of [[1, 26458, 11], [3, 11300, 1]]) await P.accountWhtFiling.create({ data: { tenantId: T, systemId: ACC, form, periodKey: "2026-11", totalBaseSatang: 0, totalTaxSatang: tax, certCount: n } });
  note({ je: [je.docNo, je.memo, je.refType, bank.account.code, bank.credit] });
  keep({ board: board.id, sK, cards, day, natName: nat.name, fin: fin.id, net: (bank.credit / 100).toFixed(2), jv: je.docNo }); return mem;
}
const READS = (w) => [["upcoming_schedule", { days: 60 }], ["calendar_agenda", { fromDate: w.day, toDate: w.day }], ["kanban_list_cards", { boardId: w.board }], ["kanban_card_detail", { cardId: w.cards.hand }], ["kanban_card_detail", { cardId: w.cards.leave }], ["kanban_card_detail", { cardId: w.cards.approval }], ["kanban_search_cards", { q: "ลาป่วย" }], ["account_finance_statement", { financeAccountId: w.fin, from: "2026-11-01", to: "2026-12-31" }], ["account_report", { kind: "cash-book", from: "2026-11", to: "2026-12" }], ["account_reconcile_status", { financeAccountId: w.fin, period: "2026-11" }], ["account_audit_changes", { from: "2026-11-01", to: "2026-12-31" }], ["account_wht_filings", {}], ["account_list_journal", {}], ["account_posting_issues", {}], ["approvals_pending", {}]];

if (STAGE === "grants") {
  const w = await world(); const own1 = E.users.owner.email;
  const marks = [w.natName, "ลาป่วย", "SICK", "คำขออนุมัติ: ใบลา", "เงินเดือนงวด", w.net, w.net.replace(/\B(?=(\d{3})+\.)/g, ","), "264.58", E.paidRun.id];
  const OTHER = ["booking", "tasks", "calendar", "approvals", "account", "account_money", "account_reconcile", "account_close", "account_wht", "account_ledger"];
  // ยอดคงเหลือ/ยอดรวมของบัญชีเงินและงบ = ข้อมูลบัญชีระดับร้าน (หน้ายินยอมบอกไว้) — สมุดของร้านนี้มีรายการเดียวคือเงินเดือน ยอดคงเหลือจึงเท่ากับยอดนั้นพอดี ⇒ ไม่นับช่องยอดคงเหลือ แต่ยอดรายแถวต้องไม่มี
  const BAL = (t) => t.replace(/"(?:closingบาท|systemBalanceบาท|ยอดคงเหลือ[^"]*|balance[^"]*)":-?[\d.]+/g, "");
  const sweep = async (m) => { const out = {}; for (const [n, a] of READS(w)) { const r = await m.call(n, a); (out[`${n}${out[n] ? "#" + Object.keys(out).length : ""}`] = { ok: r.ok, t: r.text, hit: marks.filter((x) => BAL(r.text).includes(x)) }); } return out; };
  // (1) ติ๊กแค่นัดหมาย
  const a = await connect("INT3 Booking", own1, ["booking"], "owner-booking"); note({ ticked: a.now });
  const ta = (await a.m.list()).map((t) => t.name); ck("booking: ไม่มีเครื่องมือ HR", !ta.some((n) => /^hr_|pending_leaves/.test(n)), `${ta.length}`);
  const up = await a.m.call("upcoming_schedule", { days: 60 }); ck("booking: upcoming_schedule ไม่มีวันลา และบอกว่าข้าม", up.ok && !marks.some((x) => up.text.includes(x)) && up.text.includes("ข้ามวันลา"), up.text);
  // (2) ทุกระบบที่พาข้อมูล HR ติดมา ไม่ติ๊กงานบุคคล
  const b = await connect("INT3 No-HR", own1, OTHER, "owner-others-no-hr"); note({ ticked: b.now });
  const sb = await sweep(b.m); for (const [n, r] of Object.entries(sb)) ck(`ไม่ติ๊ก HR · ${n}: ไม่มีข้อมูล HR`, r.hit.length === 0, `${r.ok} ${r.hit} ${r.t.slice(0, 260)}`);
  ck("ไม่ติ๊ก HR: ตัวอ่านบัญชี+บอร์ดยังใช้ได้", ["account_finance_statement", "account_report", "account_reconcile_status", "account_wht_filings", "kanban_list_cards"].every((n) => sb[n].ok) && sb.kanban_list_cards.t.includes("ซื้อถุงขยะ") && sb.account_finance_statement.t.includes("เงินเดือน (รายละเอียดจำกัดสิทธิ์)"));
  // (3) การเชื่อมรุ่นเก่า (skills = null)
  const lg = await connect("INT3 Legacy", own1, OTHER, "owner-legacy"); await P.$executeRawUnsafe(`UPDATE "McpOAuthGrant" SET "skills" = NULL WHERE "id" = $1`, lg.grant);
  const sl = await sweep(lg.m); ck("การเชื่อมรุ่นเก่า: ไม่มีข้อมูล HR ในทุกตัว", Object.values(sl).every((r) => r.hit.length === 0), Object.entries(sl).filter(([, r]) => r.hit.length).map(([n, r]) => `${n}:${r.hit}`).join(" | ") || "clean"); ck("การเชื่อมรุ่นเก่า: ไม่มีเครื่องมือ hr_*", !(await lg.m.list()).some((t) => t.name.startsWith("hr_")));
  // (4) ตัวควบคุม: ติ๊กครบ = เห็น
  const f = await connect("INT3 Full HR", own1, [...OTHER, "hr", "hr_time", "hr_payroll"], "owner-full-hr"); note({ ticked: f.now });
  const sf = await sweep(f.m); ck("ตัวควบคุม: ติ๊กครบแล้วเห็นข้อมูลเดียวกัน", ["upcoming_schedule", "kanban_list_cards", "account_finance_statement", "account_report", "account_reconcile_status", "account_wht_filings"].every((n) => sf[n].hit.length > 0), Object.entries(sf).map(([n, r]) => `${n}:${r.hit.length}`).join(" "));
  // (5) เวลา แต่ไม่มีเงินเดือน
  const t = await connect("INT3 Time", own1, ["hr", "hr_time"], "owner-time-no-pay"); const tn = (await t.m.list()).map((x) => x.name);
  ck("เวลา ไม่มีเงินเดือน: ไม่มี hr_labor_get / เครื่องมือเงิน", !tn.includes("hr_labor_get") && !tn.some((n) => /^hr_(payroll|payslips|pay_|salary|bank)/.test(n)), tn.filter((n) => n.startsWith("hr_")).length);
  await P.hrOtRequest.updateMany({ where: { tenantId: T }, data: { amountSatang: 37551 } });
  for (const n of ["hr_ot_requests_list", "hr_requests_list"]) { const r = await t.m.call(n, {}); ck(`เวลา ไม่มีเงินเดือน: ${n} ไม่มียอดเงิน`, r.ok && !/37551|375\.51/.test(r.text) && !/"amountSatang":\d/.test(r.text), r.text.slice(0, 500)); }
  { const r = await f.m.call("hr_ot_requests_list", {}); ck("ตัวควบคุม: ติ๊กเงินเดือนแล้วเห็นยอดโอที", r.text.includes("37551"), r.text.slice(0, 300)); }
  // (6) เชื่อมแอปเดิมใหม่ แคบลง — ลูกข่ายเดิม และลูกข่ายที่ลงทะเบียนใหม่ชื่อเดิม
  const x1 = await connect("INT3 Reconnect", own1, ["hr", "hr_payroll"], "reconnect-1"); ck("เชื่อมครั้งแรก: อ่านรอบเงินเดือนได้", (await raw(x1.prov.tk.access_token, "hr_payroll_runs_list")).t.includes("2026-11"));
  const x2 = await connect("INT3 Reconnect", own1, ["booking"], "reconnect-2-same-client", { ci: x1.prov.ci }); const d1 = await raw(x1.prov.tk.access_token, "hr_payroll_runs_list");
  ck("เชื่อมใหม่ไม่ติ๊ก HR (ลูกข่ายเดิม): โทเคนเก่าตาย ของใหม่ใช้ได้", d1.st === 401 && (await raw(x2.prov.tk.access_token)).st === 200, `${d1.st} · refresh ${await refresh(x1.prov)}`);
  const y1 = await connect("INT3 Readded", own1, ["hr", "hr_payroll"], "readded-1"); const y2 = await connect("INT3 Readded", own1, ["booking"], "readded-2-new-client"); const d2 = await raw(y1.prov.tk.access_token, "hr_payroll_runs_list");
  ck("ลบแอปแล้วเพิ่มใหม่ (DCR ใหม่ client_id ต่างกัน) ไม่ติ๊ก HR: โทเคนเก่าตาย", y1.prov.ci.client_id !== y2.prov.ci.client_id && d2.st === 401, `${d2.st} · refresh ${await refresh(y1.prov)}`);
  ck("แอปชื่ออื่นของคนเดียวกันไม่ถูกตัด", (await raw(f.prov.tk.access_token)).st === 200);
  // (7) ข้อความต่อคน
  await P.membership.update({ where: { id: E.users.staff.membershipId }, data: { permissions: { "hr.leave.request": true, "ai.chat.send": true } } });
  const s = await connect("INT3 Staff", E.users.staff.email, ["hr_time", "hr_self"], "staff", { vp: { w: 390, h: 844 }, login: true });
  note(`OWNER HR TEXT\n${f.hrText}`); note(`STAFF HR TEXT\n${s.hrText}`);
  ck("หน้ายินยอม: พนักงานเห็นคำอธิบายตามสิทธิ์ตัวเอง ต่างจากเจ้าของ", s.hrText.includes("ตามสิทธิ์ของคุณในร้าน") && !s.offered.includes("hr_payroll") && f.offered.includes("hr_payroll") && !s.hrText.includes("โอที"), s.offered.filter((x) => /^hr/.test(x)).join());
  keep({ staff: { tk: s.prov.tk, ci: s.prov.ci } }); ck("พนักงาน: hr_me_get ใช้ได้", (await raw(s.prov.tk.access_token, "hr_me_get")).t.includes("น้ำฝน"));
  for (const x of [a, b, lg, f, t, x2, y2, s]) await x.m.close();
}

if (STAGE === "offboard") { // ออกจากงาน → ตัดแอป · คืนสิทธิ์แล้วโทเคนเดิมยังตาย
  const tk = mem.staff.tk.access_token; ck("ก่อน: โทเคนใช้ได้", (await raw(tk, "hr_me_get")).st === 200);
  const key = (await issue("INT3 offboard", "hr-admin")).rawKey; const m = await mcp(key, "key-admin", log);
  const r = await m.call("hr_employees_offboard", { employeeId: emp.namfon, reasonCode: "RESIGNED", revokeAccess: true, note: "ย้ายบ้าน" }); const p = await lastProposal({ kind: "hr.employees.offboard" });
  ck("การ์ดสิ้นสุดการจ้างพูดถึงแอปที่เชื่อม", r.ok && p.summary.includes("ตัดการเชื่อมต่อผู้ช่วยภายนอก") && p.summary.includes("«ย้ายบ้าน»"), p?.summary);
  const ctx = await context("owner", { w: 1280, h: 1000 }); const page = await ctx.newPage(); await openAi(page); const c = await cardOf(page, p.id); await c.scrollIntoViewIfNeeded(); await shot(page, "offboard-card", false, c);
  const pg = await ctx.newPage(); await pg.goto(`${BASE}${S}/hr/employees/${emp.namfon}?tab=history`, { waitUntil: "networkidle" }); await pg.getByTestId("hr-life-offboard").locator("summary").click(); await sleep(400); const form = await pg.getByTestId("hr-life-offboard").innerText(); ck("ฟอร์มสิ้นสุดการจ้างบอกเรื่องแอปผู้ช่วยภายนอก", /แอปผู้ช่วยภายนอก/.test(form), form); await pg.getByTestId("hr-life-offboard").scrollIntoViewIfNeeded(); await shot(pg, "offboard-form");
  const btn = c.locator("button").nth(0); await btn.click(); await sleep(1500); await btn.click(); await sleep(6000); await shot(page, "offboard-card-after");
  const e = await P.hrEmployee.findUnique({ where: { id: emp.namfon } }); const d = await raw(tk, "hr_me_get"); ck("หลังยืนยัน: ENDED · โทเคนตาย · refresh ตาย", e.employmentStatus === "ENDED" && d.st === 401 && (await refresh(mem.staff)).startsWith("400"), `${e.employmentStatus} ${d.st}`);
  const ST = await import("@/lib/staff/service"); const mm = await P.membership.findUnique({ where: { id: E.users.staff.membershipId } }); note({ acceptedAt: mm?.acceptedAt ?? null });
  const back = await ST.restoreStaffAccess({ tenantId: T, actorUserId: own.userId, membershipId: E.users.staff.membershipId }); const d3 = await raw(tk); ck("เปิดสิทธิ์คืนแล้ว: โทเคนเดิมยังตาย", back.ok && d3.st === 401, `${JSON.stringify(back)} ${d3.st}`);
  await m.close();
}

if (STAGE === "cards") {
  const key = (await issue("INT3 pay", "hr-payroll-manage")).rawKey, akey = (await issue("INT3 admin", "hr-admin")).rawKey; const pay = await mcp(key, "key-pay", log), adm = await mcp(akey, "key-admin", log);
  const ctx = await context("owner", { w: 1280, h: 1000 }); const page = await ctx.newPage(); const st = async (id) => (await P.aiProposal.findUnique({ where: { id } })).status;
  const propose = async (m, tool, args) => { const t0 = new Date(Date.now() - 1500); const r = await m.call(tool, args); const p = r.ok ? await P.aiProposal.findFirst({ where: { tenantId: T, createdAt: { gte: t0 } }, orderBy: { createdAt: "desc" } }) : null; note(`${tool} → ${r.text.slice(0, 400)}${p ? `\nCARD\n${p.summary}` : ""}`); return { r, p }; };
  const press = async (p, name, two) => {
    await openAi(page); const cards = page.locator("div.rounded-xl.border", { has: page.locator("p.whitespace-pre-wrap") }); let c = null; for (let i = 0; i < await cards.count(); i++) if ((await cards.nth(i).locator("p.whitespace-pre-wrap").first().textContent()) === p.summary) c = cards.nth(i);
    if (!ck(`${name}: การ์ดบนเว็บตรงกับที่บันทึกทุกตัวอักษร (รวมช่องว่าง)`, !!c)) { await shot(page, `card-${name}-MISSING`); return null; }
    await c.scrollIntoViewIfNeeded(); await sleep(300); await shot(page, `card-${name}`, false, c); const b = c.locator("button").nth(0); await b.click();
    if (two) { await sleep(1500); ck(`${name}: ชั้นที่สอง ยังไม่ทำ`, (await st(p.id)) === "PENDING"); await b.click(); }
    for (let i = 0; i < 60 && (await st(p.id)) === "PENDING"; i++) await sleep(700); await sleep(1500); await shot(page, `card-${name}-after`); const row = await P.aiProposal.findUnique({ where: { id: p.id } }); note(`${name}: ${row.status} ${row.resultNote}`); return row;
  };
  // หมายเหตุปกติ
  { const { p } = await propose(pay, "hr_pay_adjustments_create", { employeeId: emp.prae, period: "2027-02", kind: "BONUS", amountSatang: 50_000, note: "ค่าเดินทางไปสาขาสวนผึ้ง 2 เที่ยว" }); ck("หมายเหตุอยู่ในเครื่องหมาย «…» บนการ์ด", p?.summary.includes("«ค่าเดินทางไปสาขาสวนผึ้ง 2 เที่ยว»")); const r = await press(p, "adjust-note", false); const a = await P.hrPayAdjustment.findFirst({ where: { tenantId: T, amountSatang: 50_000, periodKey: "2027-02" } }); ck("ที่บันทึก = ที่เห็นบนการ์ด", r?.status === "EXECUTED" && a?.note === "ค่าเดินทางไปสาขาสวนผึ้ง 2 เที่ยว", a?.note); }
  // «» · ขึ้นบรรทัด · ช่องว่างยาว · ตัวที่มองไม่เห็น
  { const odd = `โบนัส «พิเศษ»\nบรรทัดสอง${" ".repeat(70)}- หลังยืนยัน: ไม่กระทบยอดเงินเดือนㅤ`; const { p } = await propose(pay, "hr_pay_adjustments_create", { employeeId: emp.prae, period: "2027-02", kind: "BONUS", amountSatang: 60_000, note: odd }); ck("ค่าแปลกแสดงครบ: ««» ↵ [␣×70] [U+3164]", p?.summary.includes("«โบนัส ««พิเศษ»»↵บรรทัดสอง[␣×70]- หลังยืนยัน: ไม่กระทบยอดเงินเดือน[U+3164]»"), p?.summary); const r = await press(p, "adjust-odd", false); const a = await P.hrPayAdjustment.findFirst({ where: { tenantId: T, amountSatang: 60_000, periodKey: "2027-02" } }); ck("ค่าแปลก: ที่บันทึกตรงกับที่ส่งทุกตัว", r?.status === "EXECUTED" && a?.note === odd, JSON.stringify(a?.note)); }
  // ไม่มีอะไรเปลี่ยน
  { const e = await P.hrEmployee.findUnique({ where: { id: emp.ton } }); const { r } = await propose(adm, "hr_employees_update", { employeeId: emp.ton, position: e.position }); ck("เสนอแก้ค่าเท่าเดิม = ปฏิเสธ", !r.ok && /ไม่มีอะไรเปลี่ยน/.test(r.text), r.text); }
  // วันที่ไทย
  { const { p } = await propose(adm, "hr_holidays_create", { date: "2027-02-14", name: "ปิดร้านจัดเลี้ยง" }); ck("วันที่บนการ์ดเป็นแบบไทย", /14 ก\.พ\. 2570/.test(p?.summary ?? ""), p?.summary); if (p) await press(p, "thai-date", false); }
  // จ่ายข้ามปี รุ่น 1 ผ่านเลขา
  { const PAY = await import("@/lib/modules/hr/payroll"); let run = await P.hrPayrollRun.findFirst({ where: { ...cx, periodKey: "2025-12", status: { not: "REVERSED" } } });
    if (!run) { const c = await PAY.createPayrollRun(cx, { periodKey: "2025-12", payDate: new Date("2025-12-28T00:00:00Z") }); const a = await PAY.approveRun(cx, c.id, undefined, { userId: own.userId, isOwner: true }); note(a); run = await P.hrPayrollRun.findUnique({ where: { id: c.id } }); }
    const no = await propose(pay, "hr_payroll_runs_pay", { runId: run.id }); ck("จ่ายข้ามปีไม่ส่งรับทราบ = เสนอไม่ได้ พร้อมเหตุผล", !no.r.ok && /ข้ามปีภาษี/.test(no.r.text), no.r.text);
    const { p } = await propose(pay, "hr_payroll_runs_pay", { runId: run.id, acknowledgeOtherTaxYear: true }); ck("การ์ด: คำเตือนข้ามปี + รับทราบ + ภ.ง.ด./50 ทวิ", /ระวังข้ามปีภาษี/.test(p?.summary ?? "") && /50 ทวิ ยังนับรอบนี้ใน ?ปีภาษี 2568/.test(p.summary) && /รับทราบแล้ว/.test(p.summary), p?.summary);
    const r = await press(p, "pay-cross-year", true); const now = await P.hrPayrollRun.findUnique({ where: { id: run.id } }); const au = await P.auditLog.findFirst({ where: { tenantId: T, action: "hr.payroll.pay", targetId: run.id }, orderBy: { createdAt: "desc" } }); ck("จ่ายข้ามปี: PAID + ประวัติมีการรับทราบ", r?.status === "EXECUTED" && now.status === "PAID" && au?.after?.taxYearAck?.plannedOn === "2025-12-28", `${now.status} ${JSON.stringify(au?.after)}`); }
  await pay.close(); await adm.close();
}

if (STAGE === "probation") { const VPS = [{ w: 1280, h: 900, t: "d" }, { w: 390, h: 844, t: "m" }]; for (const vp of VPS) { const ctx = await context("owner", vp), p = await ctx.newPage(); await p.goto(`${BASE}${S}/hr/employees/${emp.bow}?edit=1`, { waitUntil: "networkidle" }); const opts = await p.locator('select[name="employmentStatus"] option').evaluateAll((o) => o.map((x) => x.value)); const sel = p.locator('select[name="employmentStatus"]'); await sel.scrollIntoViewIfNeeded().catch(() => {}); await shot(p, `screen-probation-form-${vp.t}`); ck(`ทดลองงาน ${vp.t}: ฟอร์มแก้ไขไม่มี "ประจำ" และบอกให้ใช้ปุ่มผ่านทดลองงาน`, opts.length > 0 && !opts.includes("ACTIVE") && /ผ่านทดลองงาน/.test(await p.evaluate(() => document.body.innerText)), opts.join()); await ctx.close(); } }

if (STAGE === "screens") {
  const VPS = [{ w: 1280, h: 900, t: "d" }, { w: 390, h: 844, t: "m" }]; const RAW = /\b(?:hr|common|approval|ai|settings|payroll)\.[a-z][A-Za-z]*(?:\.[A-Za-z]+)+|MISSING/g;
  const look = async (p, name, full = false) => { await sleep(700); const x = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - document.documentElement.clientWidth, text: document.body.innerText })); await shot(p, `screen-${name}`, full); ck(`${name}: ไม่ล้น ไม่มีคีย์ดิบ`, x.over <= 0 && !(x.text.match(RAW) ?? []).length, `over=${x.over} ${x.text.match(RAW) ?? ""}`); return x.text; };
  const go = (p, u) => p.goto(BASE + u, { waitUntil: "networkidle", timeout: 60000 });
  // พนักงานเก่า: ปิดใช้งานมีวันสิ้นสุด (ไม่ใช่ ENDED)
  for (const id of [emp.pui, emp.om]) await P.hrEmployee.update({ where: { id }, data: { active: false, employmentStatus: "ACTIVE", endDate: new Date("2026-10-15T00:00:00Z") } });
  for (const [i, vp] of VPS.entries()) {
    const ctx = await context("owner", vp), p = await ctx.newPage(); const id = [emp.pui, emp.om][i], choice = ["clear", "keep"][i];
    await go(p, `${S}/hr/employees?status=inactive`); let sel = p.getByTestId(`hr-people-restore-end-${id}`).first(); if (!(await sel.count())) { const h = await p.locator("a[href*='employees?'], [role=tab]").evaluateAll((x) => x.map((e) => [e.innerText, e.getAttribute("href")])); note(h); for (const [, href] of h) if (href && !(await p.getByTestId(`hr-people-restore-end-${id}`).count())) { await go(p, href); } sel = p.getByTestId(`hr-people-restore-end-${id}`).first(); }
    ck(`กู้คืน ${vp.t}: มีตัวเลือกวันสิ้นสุดเดิม`, (await sel.count()) > 0, p.url()); if (!(await sel.count())) { await look(p, `restore-${vp.t}-none`, true); continue; }
    await p.evaluate(() => document.querySelectorAll("details").forEach((d) => { if (d.querySelector("[data-testid^='hr-people-restore-end-']")) d.open = true; })); await sel.scrollIntoViewIfNeeded(); note(await sel.innerText());
    await p.getByTestId(`hr-people-restore-${id}`).first().click(); await sleep(800); ck(`กู้คืน ${vp.t}: ไม่เลือก = ไม่กู้คืน`, !(await P.hrEmployee.findUnique({ where: { id } })).active); await look(p, `restore-${vp.t}-ask`);
    await sel.selectOption(choice); await look(p, `restore-${vp.t}-chosen`); await p.getByTestId(`hr-people-restore-${id}`).first().click(); await sleep(4000); const e = await P.hrEmployee.findUnique({ where: { id } }); ck(`กู้คืน ${vp.t}: เลือก ${choice} ถูกบันทึก`, e.active && (choice === "clear" ? e.endDate === null : !!e.endDate), JSON.stringify([e.active, e.endDate])); await look(p, `restore-${vp.t}-done`, true);
    // โปรไฟล์คนทดลองงาน
    await go(p, `${S}/hr/employees/${emp.bow}?edit=1`); const opts = await p.locator('select[name="employmentStatus"] option').evaluateAll((o) => o.map((x) => x.value)); const t = await look(p, `probation-${vp.t}`, true); ck(`ทดลองงาน ${vp.t}: ฟอร์มไม่มี "ประจำ"`, opts.length > 0 && !opts.includes("ACTIVE") && /ผ่านทดลองงาน/.test(t), opts.join());
    await ctx.close();
  }
  // กล่องคำขอ: ปุ่มตามสิทธิ์
  const EP = "hr.payadjust.approve", ER = "hr.payadjust.reject"; const mship = E.users.payrollSelf.membershipId; const was = (await P.membership.findUnique({ where: { id: mship } })).permissions;
  for (const [k, perm] of [["approve-only", { [EP]: true, [ER]: false }], ["reject-only", { [EP]: false, [ER]: true }]]) { await P.membership.update({ where: { id: mship }, data: { permissions: { ...was, ...perm, "hr.read": true, "hr.payroll.read": true } } });
    for (const vp of VPS) { const ctx = await context("payrollSelf", vp), p = await ctx.newPage(); await go(p, `${S}/hr/requests?type=ADJUSTMENT`); const t = await look(p, `inbox-${k}-${vp.t}`, true); const b = await p.locator("button").evaluateAll((x) => x.filter((e) => e.offsetParent).map((e) => `${e.getAttribute("data-testid") ?? ""}|${e.innerText.trim()}|${e.disabled}`)); note(b); const yes = b.some((x) => /\|(อนุมัติ)/.test(x)), no = b.some((x) => /ไม่อนุมัติ/.test(x)); ck(`กล่องคำขอ ${k} ${vp.t}: ปุ่มเฉพาะที่กดได้`, k === "approve-only" ? yes && !no : no && !yes, b.filter((x) => /อนุมัติ/.test(x)).join(" ; ")); await ctx.close(); } }
  await P.membership.update({ where: { id: mship }, data: { permissions: was } });
  // หักค่าของ + งวดผิด
  const sc = await P.hrStockCharge.findFirst({ where: { ...cx } }); note({ sc: sc && { id: sc.id, amt: sc.amountSatang, w: sc.withdrawOutcome, adj: sc.adjustmentId } });
  for (const vp of VPS) { const ctx = await context("owner", vp), p = await ctx.newPage(); await go(p, `${S}/hr/payroll?view=adjust`); await look(p, `adjust-${vp.t}`, true); ck(`รายการเงิน ${vp.t}: ไม่มีปุ่มคืนเงินใต้รายการหักค่าของ`, (await p.getByTestId(`hr-pay-giveback-${sc.adjustmentId}`).count()) === 0);
    const f = p.locator("form", { has: p.locator('input[name="periodKey"]') }).filter({ has: p.locator('select[name="kind"], input[name="kind"]') }).first(); note(await f.innerText().catch(() => "no form"));
    if (await f.count()) { await f.locator('select[name="employeeId"]').selectOption(emp.prae).catch(() => {}); await f.locator('input[name="periodKey"]').fill(vp.t === "d" ? "2569-12" : "2024-01"); await f.locator('input[name="amountBaht"]').fill("55").catch(() => {}); await f.locator('button[type="submit"]').first().click(); await sleep(3500); const t = await look(p, `period-${vp.t}`); ck(`งวดผิด ${vp.t}: ปฏิเสธเป็นภาษาไทย`, vp.t === "d" ? /ปี พ\.ศ\. — ส่งงวดเป็นปี ค\.ศ\./.test(t) : /ห่างจากเดือนนี้เกิน 12 เดือน.*ยื่นในงวดปัจจุบัน/.test(t), (t.match(/.*งวด 2.*(?:พ\.ศ\.|ห่าง).*/) ?? ["—"])[0]); await f.scrollIntoViewIfNeeded(); await shot(p, `screen-period-${vp.t}-form`, false, f); }
    await ctx.close(); }
  { const ctx = await context("owner", VPS[0]), p = await ctx.newPage(); await go(p, `${S}/hr/payroll?view=adjust`); const b = p.getByTestId(`hr-stock-withdraw-${sc.id}`); if (await b.count()) { await b.scrollIntoViewIfNeeded(); await shot(p, "screen-stock-before"); await b.click(); await sleep(5000); const r = await P.hrStockCharge.findUnique({ where: { id: sc.id } }); ck("ถอนรายการหักค่าของได้", !!r.withdrawnAt, r.withdrawOutcome); await look(p, "stock-withdrawn", true); } else ck("ถอนรายการหักค่าของ: มีปุ่ม", false); await ctx.close(); }
  // ประวัติ
  { const ctx = await context("owner", VPS[0]), p = await ctx.newPage(); const t0 = await (async () => { await go(p, "/app/audit"); return look(p, "audit-d", true); })(); note(t0.slice(0, 2500)); const m = await context("owner", VPS[1]), q = await m.newPage(); await go(q, "/app/audit"); await look(q, "audit-m", true); const rows = await P.auditLog.findMany({ where: { tenantId: T, action: { startsWith: "hr." } }, orderBy: { createdAt: "desc" }, take: 60, select: { action: true } }); note([...new Set(rows.map((r) => r.action))]); await ctx.close(); await m.close(); }
}
note({ problems }); cb.close(); await closeBrowser(); await finish(`int3-${STAGE}`);
