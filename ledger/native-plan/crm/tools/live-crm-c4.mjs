// (รอบสอง หลัง C4-R1: พอร์ต 3268 · ฉาก consent/company2/thana-company เพิ่ม · ตัวแทรกคำตอบล้ม/หน่วง (rules) · log เนื้อคำขอความยินยอม)
// ทดสอบจอ CRM native (C4) กับเซิร์ฟเวอร์จริงบนฐาน QC — Expo web (export โดย shoot-crm-c4.mjs) + chromium
// ไม่ดักคำขอ /api/mobile/v1/crm/* : ส่งต่อไปเซิร์ฟเวอร์จริง (LIVE_API ปริยาย http://127.0.0.1:3266) พร้อม session จริง
// ไม่เก็บชื่อ/เบอร์ลูกค้าลง log (เก็บ คำสั่ง · สถานะ · รหัสผิดพลาด)
// ใช้: node ledger/native-plan/crm/tools/live-crm-c4.mjs <ชื่อฉาก,...>   (ctx: /tmp/crm-c4-live/ctx.json จาก mint.mts · ไม่พิมพ์ token)
import puppeteer from "/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(process.env.QC_OUT ?? join(HERE, "../c4-shots"));
const DIST = process.env.QC_DIST ?? "/tmp/crm-c4-shoot/app/dist";
const TMP = process.env.LIVE_TMP ?? "/tmp/crm-c4-live"; // รอบ R3: LIVE_TMP=/tmp/crm-c4-r3 · LIVE_LOG=live-log-r3.json · ฉาก r3-* อยู่ใน r3-live.mjs
const API = process.env.LIVE_API ?? "http://127.0.0.1:3268";
const PORT = Number(process.env.QC_PORT ?? 4784);
const CTX = JSON.parse(readFileSync(join(TMP, "ctx.json"), "utf8"));
const CREATED = join(TMP, "created.json");
const LOGF = join(OUT, process.env.LIVE_LOG ?? "live-log.json");
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const created = existsSync(CREATED) ? JSON.parse(readFileSync(CREATED, "utf8")) : { contacts: [], companies: [], activities: [], deals: [], calls: [] };
const saveCreated = () => writeFileSync(CREATED, JSON.stringify(created));
const log = existsSync(LOGF) ? JSON.parse(readFileSync(LOGF, "utf8")) : { generatedAt: null, scenes: {} };
const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".otf": "font/otf", ".woff": "font/woff", ".woff2": "font/woff2", ".map": "application/json" };
const server = await new Promise((ok) => {
  const s = createServer((req, res) => {
    const u = new URL(req.url ?? "/", "http://x");
    let f = join(DIST, decodeURIComponent(u.pathname));
    if (!f.startsWith(DIST) || !existsSync(f) || statSync(f).isDirectory()) f = join(DIST, "index.html");
    res.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream" });
    res.end(readFileSync(f));
  });
  s.listen(PORT, "127.0.0.1", () => ok(s));
});
const BASE = `http://127.0.0.1:${PORT}`;
const browser = await puppeteer.launch({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none", "--hide-scrollbars", `--user-data-dir=${TMP}/chr-${process.pid}`, ...(process.env.LIVE_ARGS ? process.env.LIVE_ARGS.split(" ") : [])], protocolTimeout: 30000 });
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS" };


// ── ตัวเรียกตรง (ตั้งต้น/ตรวจข้อมูล) ใช้ token ของบทบาท ──
const H = (role) => ({ authorization: `Bearer ${CTX.tokens[role]}`, "x-tenant-id": CTX.tenantId, "x-shark-system": CTX.systemId, "content-type": "application/json" });
export async function direct(role, method, path, body) {
  const r = await fetch(`${API}/api/mobile/v1/crm${path}`, { method, headers: { ...H(role), ...(method !== "GET" ? { "idempotency-key": `c4live-${Date.now()}-${Math.random().toString(36).slice(2)}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => null);
  return { status: r.status, body: j };
}
const TRACK = [[/\/crm\/contacts$/, "POST", "contactId", "contacts"], [/\/crm\/companies$/, "POST", "companyId", "companies"], [/\/crm\/activities$/, "POST", "activityId", "activities"], [/\/crm\/activities\/calls$/, "POST", "activityId", "calls"], [/\/crm\/deals$/, "POST", "dealId", "deals"]];

const trackCreated = (m, path, status, buf) => { try { const d = JSON.parse(buf.toString("utf8"))?.data; for (const [re, mm, k, bag] of TRACK) if (m === mm && re.test(path) && status < 300 && d?.[k]) { (created[bag] ??= []).push(d[k]); saveCreated(); } } catch {} };
async function open(scene, role, { tab = false, lang = "th", dark = false, size = null } = {}) {
  const page = await browser.newPage();
  const S = (log.scenes[scene] ??= { reqs: [], console: [], pageErrors: [], steps: [] });
  S.reqs.length = 0; S.console.length = 0; S.pageErrors.length = 0; S.steps.length = 0;
  await page.setViewport(size ?? (tab ? { width: 1180, height: 820, deviceScaleFactor: 1.5 } : { width: 390, height: 844, deviceScaleFactor: 2 }));
  await page.emulateTimezone("Asia/Bangkok");
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }]);
  await page.setRequestInterception(true);
  const rules = [], held = [];
  page.on("request", async (req) => {
    const u = new URL(req.url());
    if (u.host !== "shark.in.th") return void req.continue();
    if (req.method() === "OPTIONS") return req.respond({ status: 204, headers: cors, body: "" });
    const rl = rules.find((z) => z.re.test(`${req.method()} ${u.pathname.replace("/api/mobile/v1/crm", "")}${u.search}`));
    if (rl && rl.wait) await new Promise((ok) => held.push(ok)); // R3: รอส่งต่อจนปล่อย (คำตอบจริง)
    else if (rl && !rl.drop) {
      const go = () => { S.reqs.push({ m: req.method(), p: u.pathname.replace("/api/mobile/", ""), status: rl.status, code: "INJECTED" }); try { req.respond({ status: rl.status, headers: cors, contentType: "application/json", body: JSON.stringify({ error: { code: "internal", message_th: "ขัดข้อง", message_en: "error" } }) }); } catch {} };
      if (rl.hold) held.push(go); else go();
      return;
    }
    const hs = {};
    for (const [k, v] of Object.entries(req.headers())) if (["authorization", "content-type", "x-tenant-id", "x-shark-system", "idempotency-key", "accept-language"].includes(k)) hs[k] = v;
    const t0 = Date.now();
    try {
      const r = await fetch(`${API}${u.pathname}${u.search}`, { method: req.method(), headers: hs, body: ["GET", "HEAD"].includes(req.method()) ? undefined : req.postData() });
      let buf = Buffer.from(await r.arrayBuffer());
      if (u.pathname === "/api/mobile/me" && r.status === 200) { try { const mj = JSON.parse(buf.toString("utf8")); if (mj.user && mj.user.phone === null) { mj.user.phone = "0800000000"; buf = Buffer.from(JSON.stringify(mj)); } } catch {} }
      if (lang === "en" && u.pathname === "/api/mobile/secretary/me" && r.status === 200) buf = Buffer.from(buf.toString("utf8").replace(/"languages":\[[^\]]*\]/, '"languages":["en"]')); // ภาษาแอปมาจากเลขาของร้าน (ร้าน QC = ไทย)
      if (rl?.drop) { let b = null; try { b = JSON.parse(req.postData() ?? "null"); } catch {} S.reqs.push({ t: new Date().toISOString().slice(11, 23), m: req.method(), p: u.pathname.replace("/api/mobile/", ""), status: r.status, code: "DROPPED", raw: b }); trackCreated(req.method(), u.pathname, r.status, buf); return void req.abort("connectionreset"); } // R3: เซิร์ฟเวอร์จริงทำแล้ว แต่คำตอบไม่ถึงแอป
      let j = null; try { j = JSON.parse(buf.toString("utf8")); } catch {}
      const ent = { t: new Date().toISOString().slice(11, 23), ms: Date.now() - t0, m: req.method(), p: u.pathname.replace("/api/mobile/", "") + (u.search ? u.search.replace(/(q=)[^&]*/, "$1…") : ""), status: r.status };
      if (/\/(opt-out|tracking-opt-out|consents)$/.test(u.pathname) && req.method() === "PUT") { try { const b = JSON.parse(req.postData() ?? "{}"); ent.body = { optOut: b.optOut, channel: b.channel, granted: b.granted, source: b.source }; } catch {} }
      if (S.keepBody && req.method() !== "GET") { try { ent.raw = JSON.parse(req.postData() ?? "null"); } catch {} }
      if (req.method() === "POST" && /\/crm\/companies$/.test(u.pathname) && j?.data) ent.resp = { created: j.data.created, duplicateOf: !!j.data.duplicateOf, candidates: (j.data.candidates ?? []).length };
      if (j?.error) { ent.code = j.error.code; if (j.error.hint) ent.hint = String(j.error.hint).slice(0, 80); }
      for (const [re, m, k, bag] of TRACK) if (req.method() === m && re.test(u.pathname) && r.status < 300) { const id = j?.data?.[k]; if (id) { ent.created = id; (created[bag] ??= []).push(id); saveCreated(); } }
      S.reqs.push(ent);
      req.respond({ status: r.status, headers: { ...cors, "content-type": r.headers.get("content-type") ?? "application/json" }, body: buf });
    } catch (e) {
      S.reqs.push({ m: req.method(), p: u.pathname, status: "fetch-fail", msg: String(e.message).slice(0, 80) });
      req.respond({ status: 502, headers: cors, contentType: "application/json", body: JSON.stringify({ error: { code: "proxy_failed" } }) });
    }
  });
  await page.evaluateOnNewDocument((tok, tenant, lng, mode) => {
    localStorage.clear();
    localStorage.setItem("shark_theme", mode); localStorage.setItem("shark_token", tok); localStorage.setItem("shark_tenant", tenant); localStorage.setItem("shark_lang", lng);
    let vis = "visible";
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => vis });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => vis === "hidden" });
    window.__vis = (v) => { vis = v; document.dispatchEvent(new Event("visibilitychange")); };
    window.__opened = [];
    window.open = (u) => { window.__opened.push(String(u).replace(/\d/g, "#")); return null; };
  }, CTX.tokens[role], CTX.tenantId, lang, dark ? "dark" : "light");
  page.on("dialog", (d) => { S.steps.push("dialog: " + d.type()); d.dismiss().catch(() => {}); });
  page.on("pageerror", (e) => S.pageErrors.push(String(e.message).slice(0, 300)));
  page.on("console", (m) => { if (m.type() === "error") S.console.push(m.text().slice(0, 240)); });
  S.mark = 0;
  return { page, S, rules, release: () => held.splice(0).forEach((f) => f()), held };
}
const jsClick = async (page, id) => { await page.waitForSelector(sel(id), { timeout: 20000 }); await page.evaluate((s) => document.querySelector(s).click(), sel(id)); await sleep(700); };
const sel = (id) => `[data-testid="${id}"]`;
const note = (S, s) => { S.steps.push(s); console.log("  ·", s); };
const rq = (r) => `${r.m} ${r.p.replace(/\/[a-z0-9]{20,}/g, "/<id>").replace(/\?.*/, "")} ${r.status}${r.code ? " " + r.code : ""}${r.body ? " " + JSON.stringify(r.body) : ""}${r.resp ? " " + JSON.stringify(r.resp) : ""}`;
/** บันทึก "ทำอะไร → คำขอใหม่ตั้งแต่ครั้งก่อน" */
const did = (S, label) => { const n = S.reqs.slice(S.mark ?? 0); S.mark = S.reqs.length; note(S, `${label} ⇒ คำขอ: ${n.length ? n.map(rq).join(" ; ") : "(ไม่มี)"}`); return n; };
async function snap(page, name) { await page.evaluate(() => document.fonts.ready).catch(() => {}); await sleep(500); await page.screenshot({ path: join(OUT, `live-${name}.png`) }); }
async function tap(page, id, t = 20000) { await page.waitForSelector(sel(id), { timeout: t }); await page.click(sel(id)); await sleep(700); }
async function wait(page, id, t = 25000) { await page.waitForSelector(sel(id), { timeout: t }); }
async function has(page, id) { return !!(await page.$(sel(id))); }
async function ids(page, prefix) { return page.evaluate((p) => [...document.querySelectorAll(`[data-testid^="${p}"]`)].map((e) => e.getAttribute("data-testid")), prefix); }
async function text(page, id) { return page.evaluate((s) => document.querySelector(s)?.innerText ?? null, sel(id)); }
async function body(page) { return String(await page.evaluate(() => document.body.innerText)).replace(/\n+/g, " | "); }
async function type(page, id, v, clear = false) { await wait(page, id); await page.click(sel(id)); if (clear) { await page.keyboard.down("Control"); await page.keyboard.press("KeyA"); await page.keyboard.up("Control"); await page.keyboard.press("Backspace"); } await page.type(sel(id), v); await sleep(400); }
const route = (p) => `${BASE}${p}${p.includes("?") ? "&" : "?"}sys=${CTX.systemId}`;
const to = async (page, p) => { await page.goto(route(p), { waitUntil: "networkidle0", timeout: 90000 }).catch(() => {}); await sleep(3500); };
const todayBkk = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const RUN = new Date(Date.now() + 7 * 3600e3).toISOString().slice(11, 19).replace(/:/g, "");
const NAME = (s) => `C4ทดสอบ ${s} ${RUN}`;
const items = async (role, path) => (await direct(role, "GET", path)).body?.data?.items ?? [];
const me = (role) => CTX.users[role].id;
const safe = async (S, label, f) => { try { return await f(); } catch (e) { note(S, `✗ ${label}: ${String(e.message).slice(0, 160)}`); return null; } };

/** สร้างงานทดสอบผ่านแผ่น "งานติดตามใหม่" ของจอวันนี้ (วันนี้ + ผูกลูกค้า term) */
async function newTaskViaSheet(page, S, title, term, { fromEmpty = false } = {}) {
  await tap(page, fromEmpty ? "crm.today.first" : "crm.today.add");
  await wait(page, "crm.task.sheet");
  await type(page, "crm.task.title", title, true);
  await tap(page, "crm.task.when-row");
  await wait(page, "crm.task.when");
  await tap(page, `crm.task.day-${todayBkk()}`).catch(() => note(S, "ไม่พบช่องวันนี้ในปฏิทิน " + todayBkk()));
  await type(page, "crm.task.time", "23:30", true);
  await tap(page, "crm.task.when-done");
  await tap(page, "crm.task.about");
  await wait(page, "crm.pick.search");
  await type(page, "crm.pick.search", term);
  await page.waitForSelector('[data-testid^="crm.pick.contact."]', { timeout: 20000 }).catch(() => note(S, "ค้นลูกค้าไม่พบ"));
  const pk = (await ids(page, "crm.pick.contact."))[0];
  if (pk) await tap(page, pk);
  await snap(page, "today-newtask-filled");
  await tap(page, "crm.task.save");
  await sleep(2500);
  did(S, `สร้างงาน "${title.slice(0, 12)}…" ผ่านแผ่น`);
}

const SCENES = {
  // ───── OWNER: วันนี้ ─────
  async "owner-today"() {
    const { page, S } = await open("owner-today", "owner");
    await to(page, "/crm/n");
    await sleep(2000);
    note(S, "URL: " + page.url().replace(/sys=[^&]+/, "sys=…") + " · มีจอวันนี้ = " + (await has(page, "crm.today")));
    did(S, "เปิด /crm/n");
    await snap(page, "today-open");
    const od = await items("owner", "/activities?scope=mine&status=overdue&take=100");
    const td = await items("owner", "/activities?scope=mine&status=today&take=100");
    const ld = await items("owner", `/contacts?owner=${me("owner")}&leadStatus=NEW&take=20`);
    const onScr = { overdue: (await ids(page, "crm.today.task.")).length, leads: (await ids(page, "crm.today.lead.")).length };
    const tabTxt = await text(page, "crm.tab.today");
    note(S, `คำตอบ: เลยกำหนด ${od.length} · วันนี้ ${td.length} · ลูกค้าใหม่ ${ld.length} ⇒ จอ: แถวงานรวม ${onScr.overdue} (คาด ${od.length + td.length}) · แถวลูกค้าใหม่ ${onScr.leads} (คาด ${ld.length}) · ป้ายเลขแท็บวันนี้ = "${tabTxt}" (คาด ${od.length + td.length})`);
    note(S, "ข้อความจอ: " + (await body(page)).replace(/\d{9,}/g, "#").slice(0, 400));
    // สร้างงานทดสอบ 2 งาน (วันนี้ 23:30) ผ่านแผ่น
    const empty = await has(page, "crm.today.empty");
    note(S, "จอว่างตั้งต้น = " + empty);
    await newTaskViaSheet(page, S, NAME("ย้อน"), "C4", { fromEmpty: empty });
    await newTaskViaSheet(page, S, NAME("ติ๊ก"), "C4");
    await snap(page, "today-after-create");
    const mine = (await items("owner", "/activities?scope=mine&status=today&take=100")).filter((a) => a.title?.startsWith("C4ทดสอบ"));
    note(S, `งานทดสอบบนเซิร์ฟเวอร์ (status=today) ${mine.length} งาน`);
    const tUndo = mine.find((a) => a.title.includes("ย้อน")), tTick = mine.find((a) => a.title.includes("ติ๊ก"));
    // ติ๊ก → ย้อนกลับ
    if (tUndo) {
      S.mark = S.reqs.length;
      await tap(page, `crm.today.tick.${tUndo.id}`);
      await wait(page, "crm.today.undo");
      await snap(page, "today-ticked-undo-bar");
      await tap(page, "crm.today.undo");
      await sleep(7500);
      const n = did(S, "ติ๊กงานย้อน แล้วกดย้อนกลับ รอ 7.5 วิ");
      const st = (await items("owner", "/activities?scope=mine&status=today&take=100")).find((a) => a.id === tUndo.id);
      note(S, `ย้อนกลับ: มีคำสั่ง complete ถูกส่ง = ${n.some((r) => /complete/.test(r.p))} (คาด false) · งานบนเซิร์ฟเวอร์ยังค้าง = ${!!st && !st.doneAt}`);
      await snap(page, "today-undone");
    }
    if (tTick) {
      S.mark = S.reqs.length;
      await tap(page, `crm.today.tick.${tTick.id}`);
      await sleep(1500);
      const early = S.reqs.slice(S.mark).some((r) => /complete/.test(r.p));
      note(S, `หลังติ๊ก 1.5 วิ: ส่ง complete แล้ว = ${early} (คาด false — หน่วง 5 วิ)`);
      await sleep(6500);
      const n = did(S, "รอแถบหมดเวลา");
      const left = (await items("owner", "/activities?scope=mine&status=today&take=100")).find((a) => a.id === tTick.id);
      note(S, `หลังรอ: complete ส่งแล้ว = ${n.some((r) => /complete/.test(r.p) && r.status === 200)} · งานบนเซิร์ฟเวอร์เสร็จ/หายจากรายการ = ${!left}`);
      await snap(page, "today-ticked-done");
      note(S, "ป้ายเลขแท็บหลังติ๊ก: " + (await text(page, "crm.tab.today")));
    }
    // R1 ก2: ขอเบอร์ตอนกดโทรเท่านั้น
    const gets = () => S.reqs.filter((r) => r.m === "GET" && /crm\/contacts\/[a-z0-9]{20,}$/.test(r.p.replace(/\?.*/, ""))).length;
    note(S, `คำขอ contacts/<id> ตั้งแต่เปิดหน้าจนถึงตอนนี้ = ${gets()} (คาด 0)`);
    const callId = (await ids(page, "crm.today.call."))[0];
    if (callId) {
      const g0 = gets();
      await jsClick(page, callId); await sleep(2500);
      note(S, `กดโทรในแถว 1 ครั้ง: คำขอ contacts/<id> เพิ่ม ${gets() - g0} (คาด 1) · tel ที่เปิด ${JSON.stringify(await page.evaluate(() => window.__opened))}`);
      did(S, "กดโทรในจอวันนี้");
      await snap(page, "today-call-pressed");
    } else note(S, "ไม่พบปุ่มโทรในแถวงาน (crm.today.call.*)");
    // แตะแถวงานที่ผูกลูกค้า → เปิดลูกค้า
    const t1 = (await ids(page, "crm.today.task.")).find((x) => !x.includes(tUndo?.id ?? "-") ) ?? null;
    if (tUndo) { await jsClick(page, `crm.today.task.${tUndo.id}`); await sleep(2500); note(S, "แตะแถวงานที่ผูกลูกค้า → URL " + page.url().replace(/sys=[^&]+/, "sys=…").replace(/\/c\/[a-z0-9]+/, "/c/<id>") + " · จอลูกค้า = " + (await has(page, "crm.contact.name"))); did(S, "แตะแถวงาน"); await snap(page, "today-task-open-contact"); }
    await page.close();
  },
  async "owner-today-tab"() {
    const { page, S } = await open("owner-today-tab", "owner", { tab: true });
    await to(page, "/crm/n");
    await sleep(2000);
    await snap(page, "today-tab");
    note(S, "ข้อความ: " + (await body(page)).slice(0, 300));
    const row = (await ids(page, "crm.today.task."))[0];
    if (row) {
      await tap(page, row); await sleep(2000);
      note(S, `แตะแถวงาน: แผง=${await has(page, "crm.panel")} · ปุ่ม + (crm.today.add)=${await has(page, "crm.today.add")} (คาด false) · URL ${page.url().replace(/sys=[^&]+/, "sys=…").replace(/\/[cdo]+\/[a-z0-9]{20,}/, "/…")}`);
      await snap(page, "today-tab-panel");
      await page.evaluate(() => document.querySelector('[data-testid="crm.panel.dim"]')?.click()); await sleep(1200);
      note(S, `แตะม่าน: แผง=${await has(page, "crm.panel")} (คาด false) · ปุ่ม +=${await has(page, "crm.today.add")}`);
    } else note(S, "ไม่มีแถวงานให้แตะ");
    await page.close();
  },
};

const PHONE = () => "08" + String(Math.floor(Math.random() * 1e8)).padStart(8, "0");
const scrollEnd = (page, id) => page.evaluate((s) => { const root = document.querySelector(`[data-testid="${s}"]`); if (!root) return "noroot"; const out = []; for (const e of [root, ...root.querySelectorAll("*")]) if (e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY)) { e.scrollTop = e.scrollHeight; out.push(`${e.clientHeight}/${e.scrollHeight}`); } return out.join(",") || "noscrollable"; }, id);
const lastContact = () => created.contacts.at(-1);
Object.assign(SCENES, {
  // ───── OWNER: ลูกค้า ─────
  async "owner-customers"() {
    const { page, S } = await open("owner-customers", "owner");
    await to(page, "/crm/n/customers");
    await sleep(2500);
    did(S, "เปิด /crm/n/customers");
    await snap(page, "customers-open");
    const mine = await items("owner", `/contacts?owner=${me("owner")}&take=30`);
    const screenPeople = (await ids(page, "crm.customers.person.")).length;
    note(S, `รายการ ของฉัน: คำตอบ ${mine.length} · จอ ${screenPeople} แถว · ข้อความหัว: ${(await body(page)).slice(0, 160).replace(/\d{6,}/g, "#")}`);
    note(S, "ปุ่มทั้งทีม (whose) ใช้ได้ = " + (await page.evaluate((s) => !document.querySelector(s)?.disabled && document.querySelector(s)?.getAttribute("aria-disabled") !== "true", sel("crm.customers.whose"))));
    // ทั้งทีม + เลื่อนหน้าถัดไป
    if (await has(page, "crm.customers.whose")) {
      await tap(page, "crm.customers.whose").catch(() => {});
      note(S, "ตัวเลือก: " + (await ids(page, "crm.whose.")).join(" "));
      if (await has(page, "crm.whose.team")) { await tap(page, "crm.whose.team"); await sleep(2500); }
      did(S, "สลับทั้งทีม");
    }
    const team = await items("owner", "/contacts?take=30");
    note(S, `ทั้งทีม: คำตอบหน้าแรก ${team.length} · จอ ${(await ids(page, "crm.customers.person.")).length} แถว`);
    S.mark = S.reqs.length;
    for (let i = 0; i < 3; i++) { const r = await scrollEnd(page, "crm.customers.list"); await sleep(2500); note(S, `เลื่อนท้ายรอบ ${i + 1}: ${r} · แถว ${(await ids(page, "crm.customers.person.")).length}`); }
    const more = did(S, "เลื่อนถึงท้าย");
    note(S, `หน้าถัดไปส่ง cursor = ${more.some((r) => /cursor=/.test(r.p))}`);
    await snap(page, "customers-team-scrolled");
    // ค้น
    const term = (mine[0]?.name ?? "ก").replace(/^คุณ/, "").slice(0, 2);
    S.mark = S.reqs.length;
    await type(page, "crm.customers.search", term);
    await sleep(2500);
    const sr = did(S, "พิมพ์คำค้น (ไม่เก็บคำ)");
    const exp = await items("owner", `/contacts?q=${encodeURIComponent(term)}&take=30`);
    note(S, `ค้น: คำขอ q ${sr.filter((r) => /q=/.test(r.p)).length} ครั้ง · คำตอบ ${exp.length} · จอ ${(await ids(page, "crm.customers.person.")).length} แถว`);
    await snap(page, "customers-search");
    await tap(page, "crm.customers.search-clear").catch(() => {});
    await type(page, "crm.customers.search", "ไม่มีชื่อนี้แน่นอน99");
    await sleep(2500);
    note(S, "ค้นไม่เจอ: จอว่าง = " + (await has(page, "crm.customers.empty")) + " · " + (await body(page)).slice(0, 200).replace(/\d{6,}/g, "#"));
    await snap(page, "customers-search-none");
    await tap(page, "crm.customers.search-clear").catch(() => {});
    await sleep(2000);
    // บริษัท
    S.mark = S.reqs.length;
    await tap(page, "crm.customers.kind.firms");
    await sleep(2500);
    did(S, "สลับบริษัท");
    const fx = await items("owner", `/companies?owner=${me("owner")}&take=30`);
    const fxAll = await items("owner", "/companies?take=30");
    note(S, `บริษัท: คำตอบของฉัน ${fx.length} · ทั้งทีม ${fxAll.length} · จอ ${(await ids(page, "crm.customers.firm.")).length} แถว`);
    await snap(page, "customers-firms");
    await tap(page, "crm.customers.kind.people");
    await sleep(1500);
    // เพิ่มลูกค้าใหม่
    const ph = PHONE();
    await tap(page, "crm.customers.add");
    await wait(page, "crm.lead.sheet");
    await type(page, "crm.lead.name", NAME("ลูกค้า"));
    await type(page, "crm.lead.contact", ph);
    await snap(page, "lead-filled");
    S.mark = S.reqs.length;
    await tap(page, "crm.lead.save");
    await sleep(3000);
    did(S, "บันทึกลูกค้าใหม่");
    note(S, "หลังบันทึก: แผ่นปิด = " + !(await has(page, "crm.lead.sheet")) + " · แผ่นซ้ำ = " + (await has(page, "crm.lead.dup")) + " · URL " + page.url().replace(/sys=[^&]+/, "sys=…").replace(/\/c\/[a-z0-9]+/, "/c/<id>"));
    await snap(page, "lead-saved");
    // กลับรายการ แล้วเพิ่มซ้ำด้วยเบอร์เดิม
    if (!page.url().includes("/customers")) { await to(page, "/crm/n/customers"); }
    await tap(page, "crm.customers.add");
    await wait(page, "crm.lead.sheet");
    await type(page, "crm.lead.name", NAME("ซ้ำ"));
    await type(page, "crm.lead.contact", ph);
    S.mark = S.reqs.length;
    await tap(page, "crm.lead.save");
    await sleep(3000);
    did(S, "เพิ่มซ้ำด้วยเบอร์เดิม");
    note(S, "เจอแผ่นซ้ำ = " + (await has(page, "crm.lead.dup")) + " · ข้อความ: " + (await body(page)).slice(0, 300).replace(/\d{6,}/g, "#"));
    await snap(page, "lead-dup");
    if (await has(page, "crm.lead.dup-open")) {
      await tap(page, "crm.lead.dup-open"); await sleep(2500);
      did(S, "เปิดดูคนนี้");
      note(S, "จอลูกค้า = " + (await has(page, "crm.contact.name")) + " · URL " + page.url().replace(/sys=[^&]+/, "sys=…").replace(/\/c\/[a-z0-9]+/, "/c/<id>"));
      await snap(page, "lead-dup-opened");
      await to(page, "/crm/n/customers");
      await tap(page, "crm.customers.add");
      await wait(page, "crm.lead.sheet");
      await type(page, "crm.lead.name", NAME("ซ้ำ"));
      await type(page, "crm.lead.contact", ph);
      await tap(page, "crm.lead.save");
      await wait(page, "crm.lead.dup");
      S.mark = S.reqs.length;
      await tap(page, "crm.lead.dup-new");
      await sleep(3000);
      did(S, "ไม่ใช่คนเดียวกัน (force)");
      note(S, "หลัง force: แผ่นปิด = " + !(await has(page, "crm.lead.sheet")) + " · ข้อความ " + (await body(page)).slice(0, 160).replace(/\d{6,}/g, "#"));
      await snap(page, "lead-dup-forced");
    }
    // เพิ่มบริษัท
    if (!page.url().includes("/customers")) await to(page, "/crm/n/customers");
    await tap(page, "crm.customers.kind.firms"); await sleep(1500);
    await tap(page, "crm.customers.add");
    await wait(page, "crm.company-new.sheet");
    await type(page, "crm.company-new.name", NAME("บริษัท"));
    S.mark = S.reqs.length;
    await tap(page, "crm.company-new.save");
    await sleep(3000);
    did(S, "เพิ่มบริษัท");
    note(S, "หลังบันทึกบริษัท URL " + page.url().replace(/sys=[^&]+/, "sys=…").replace(/\/co\/[a-z0-9]+/, "/co/<id>") + " · จอบริษัท = " + (await has(page, "crm.company.name")));
    await snap(page, "company-new-saved");
    note(S, "สร้างแล้ว: " + JSON.stringify({ contacts: created.contacts.length, companies: created.companies.length }));
    await page.close();
    // แท็บเล็ต
    const t = await open("owner-customers-tab", "owner", { tab: true });
    await to(t.page, "/crm/n/customers");
    await sleep(2000);
    await snap(t.page, "customers-tab");
    const first = (await ids(t.page, "crm.customers.person."))[0];
    if (first) { await tap(t.page, first); await wait(t.page, "crm.contact.name").catch(() => {}); await sleep(1500); await snap(t.page, "customers-tab-panel"); note(t.S, "แผงเปิด = " + (await has(t.page, "crm.panel")) + " · ปุ่ม + (crm.customers.add) = " + (await has(t.page, "crm.customers.add")) + " (คาด false)"); }
    await t.page.close();
  },
  // ───── OWNER: ลูกค้ารายคน (ลูกค้าทดสอบ) ─────
  async "owner-contact"() {
    const id = lastContact();
    if (!id) throw new Error("ไม่มีลูกค้าทดสอบ — รัน owner-customers ก่อน");
    const { page, S } = await open("owner-contact", "owner");
    await to(page, `/crm/n/c/${id}`);
    await wait(page, "crm.contact.name");
    did(S, "เปิดลูกค้าทดสอบ");
    const g = async () => (await direct("owner", "GET", `/contacts/${id}`)).body?.data;
    let d = await g();
    note(S, `ตรงคำตอบ: ชื่อ ${d.contact.name === (await text(page, "crm.contact.name")) ? "ตรง" : "ไม่ตรง"} · เบอร์บนจอมี = ${(await text(page, "crm.contact.phone"))?.includes("08")} · ผู้ดูแลบนจอ = "${await text(page, "crm.contact.owner")}" คำตอบ "${d.owner?.name}"`);
    await snap(page, "contact-open");
    const menu = async (item) => { await tap(page, "crm.contact.menu"); await wait(page, "crm.contact.menu-sheet"); await tap(page, item); };
    // แก้ไขข้อมูล
    S.mark = S.reqs.length;
    await menu("crm.contact.menu.edit"); await wait(page, "crm.contact.edit-sheet");
    await type(page, "crm.contact.edit.jobTitle", "ผู้ทดสอบ"); await snap(page, "contact-edit");
    await tap(page, "crm.contact.edit.save"); await sleep(2500);
    did(S, "แก้ข้อมูล (ตำแหน่ง)"); d = await g();
    note(S, `หลังแก้: เซิร์ฟเวอร์ jobTitle = ${d.contact.jobTitle === "ผู้ทดสอบ" ? "ตรง" : "ไม่ตรง"} · แผ่นปิด = ${!(await has(page, "crm.contact.edit-sheet"))}`);
    // สถานะ
    await menu("crm.contact.menu.status"); await wait(page, "crm.contact.status-sheet"); await snap(page, "contact-status");
    await tap(page, "crm.contact.status.CONTACTED"); await sleep(2500);
    did(S, "เปลี่ยนสถานะเป็น CONTACTED"); d = await g(); note(S, `เซิร์ฟเวอร์ leadStatus = ${d.contact.leadStatus}`);
    // ป้าย
    await menu("crm.contact.menu.tags"); await wait(page, "crm.contact.tags-sheet");
    await type(page, "crm.contact.tag-input", "c4ทดสอบ"); await tap(page, "crm.contact.tag-add"); await sleep(2000); await snap(page, "contact-tags");
    did(S, "ใส่ป้าย"); d = await g(); note(S, `เซิร์ฟเวอร์ tags มีป้ายทดสอบ = ${(d.contact.tags ?? []).includes("c4ทดสอบ")}`);
    await page.mouse.click(195, 60); await sleep(800);
    // เปลี่ยนผู้ดูแล → thana
    await menu("crm.contact.menu.owner"); await wait(page, "crm.contact.owner-sheet");
    const owners = await ids(page, "crm.contact.owner.");
    note(S, "ตัวเลือกผู้ดูแล " + owners.length + " คน"); await snap(page, "contact-owner-sheet");
    const th = `crm.contact.owner.${me("thana")}`;
    if (owners.includes(th)) { await tap(page, th); await sleep(2500); did(S, "โอนให้ thana"); d = await g(); note(S, `เซิร์ฟเวอร์ ผู้ดูแล = ${d.owner?.id === me("thana") ? "thana (ตรง)" : "ไม่ตรง"} · จอ: "${await text(page, "crm.contact.owner")}" · ยังเปิดจอได้ = ${await has(page, "crm.contact.name")}`); await snap(page, "contact-owner-changed"); }
    // จดโน้ต
    await tap(page, "crm.contact.note"); await wait(page, "crm.contact.note-sheet");
    await type(page, "crm.contact.note-input", "C4ทดสอบ โน้ต"); await snap(page, "contact-note"); await tap(page, "crm.contact.note-send"); await sleep(2500);
    did(S, "จดโน้ต"); note(S, `โน้ตบนเซิร์ฟเวอร์ = ${(await items("owner", `/activities?contactId=${id}&take=50`)).some((a) => a.type === "NOTE")}`);
    // เพิ่มงาน
    if (await has(page, "crm.contact.add-task")) {
      await tap(page, "crm.contact.add-task"); await wait(page, "crm.task.sheet"); await snap(page, "contact-newtask");
      await tap(page, "crm.task.save"); await sleep(2500); did(S, "เพิ่มงานจากจอลูกค้า (ค่าปริยาย)");
    }
    // เปิดดีลใหม่
    await menu("crm.contact.menu.new-deal"); await sleep(3000);
    note(S, "เปิดดีลใหม่ → URL " + page.url().replace(/sys=[^&]+/, "sys=…").replace(/cid=[^&]+/, "cid=<id>").replace(/cn=[^&]+/, "cn=…"));
    await snap(page, "contact-newdeal-form");
    if (await has(page, "crm.new-deal.title")) {
      await type(page, "crm.new-deal.title", NAME("ดีล")); await sleep(1500);
      S.mark = S.reqs.length; await tap(page, "crm.new-deal.save"); await sleep(3500); did(S, "บันทึกดีลใหม่"); note(S, "หลังบันทึก URL " + page.url().replace(/sys=[^&]+/, "sys=…").replace(/\/d\/[a-z0-9]+/, "/d/<id>")); await snap(page, "contact-newdeal-saved");
    }
    // เก็บเข้าคลัง → กู้คืน
    await to(page, `/crm/n/c/${id}`); await wait(page, "crm.contact.name");
    await menu("crm.contact.menu.archive"); await wait(page, "crm.contact.archive-sheet");
    await type(page, "crm.contact.archive.reason", "C4ทดสอบ เก็บเข้าคลัง"); await snap(page, "contact-archive");
    S.mark = S.reqs.length; await tap(page, "crm.contact.archive.save"); await sleep(3000);
    did(S, "เก็บเข้าคลัง"); d = await g(); note(S, `เซิร์ฟเวอร์ archivedAt = ${d?.contact?.archivedAt ? "มี" : "ไม่มี"} · จอมีป้ายเก็บแล้ว = ${await has(page, "crm.contact.archived")}`); await snap(page, "contact-archived");
    await menu("crm.contact.menu.restore"); await wait(page, "crm.contact.archive-sheet");
    await type(page, "crm.contact.archive.reason", "C4ทดสอบ กู้คืน"); S.mark = S.reqs.length; await tap(page, "crm.contact.archive.save"); await sleep(3000);
    did(S, "กู้คืน"); d = await g(); note(S, `เซิร์ฟเวอร์ archivedAt = ${d?.contact?.archivedAt ? "มี" : "ไม่มี (กู้คืนแล้ว)"}`); await snap(page, "contact-restored");
    await page.close();
  },
  // ───── OWNER: บริษัท ─────
  async "owner-company"() {
    const id = created.companies.at(-1);
    if (!id) throw new Error("ไม่มีบริษัททดสอบ");
    const { page, S } = await open("owner-company", "owner");
    await to(page, `/crm/n/co/${id}`); await wait(page, "crm.company.name"); did(S, "เปิดบริษัททดสอบ");
    await snap(page, "company-open");
    note(S, "ข้อความ: " + (await body(page)).slice(0, 300).replace(/\d{6,}/g, "#"));
    const g = async () => (await direct("owner", "GET", `/companies/${id}`)).body?.data;
    const menu = async (item) => { await tap(page, "crm.company.menu"); await wait(page, "crm.company.menu-sheet"); await tap(page, item); };
    await menu("crm.company.menu.edit"); await wait(page, "crm.company.edit-sheet");
    await type(page, "crm.company.edit.industry", "ทดสอบ").catch((e) => note(S, "ไม่มีช่อง industry: " + e.message.slice(0, 60)));
    await snap(page, "company-edit"); S.mark = S.reqs.length; await tap(page, "crm.company.edit.save"); await sleep(2500); did(S, "แก้บริษัท");
    let d = await g(); note(S, `เซิร์ฟเวอร์ industry = ${d.company.industry === "ทดสอบ" ? "ตรง" : String(d.company.industry)}`);
    await menu("crm.company.menu.owner"); await wait(page, "crm.company.owner-sheet"); await snap(page, "company-owner-sheet");
    note(S, "ตัวเลือกผู้ดูแล " + (await ids(page, "crm.company.owner.")).filter((x) => !/error|retry/.test(x)).length + " คน");
    await page.mouse.click(195, 60); await sleep(800);
    await tap(page, "crm.company.note").catch(() => {});
    if (await has(page, "crm.company.note-sheet")) { await type(page, "crm.company.note-input", "C4ทดสอบ โน้ตบริษัท"); await tap(page, "crm.company.note-send"); await sleep(2500); did(S, "จดโน้ตบริษัท"); }
    await menu("crm.company.menu.archive"); await wait(page, "crm.company.archive-sheet");
    await type(page, "crm.company.archive.reason", "C4ทดสอบ เก็บเข้าคลัง"); await snap(page, "company-archive");
    S.mark = S.reqs.length; await tap(page, "crm.company.archive.save"); await sleep(3000); did(S, "เก็บบริษัทเข้าคลัง");
    d = await g(); note(S, `เซิร์ฟเวอร์ archivedAt = ${d?.company?.archivedAt ? "มี" : "ไม่มี"} · จอ: ${await has(page, "crm.company.archived")}`); await snap(page, "company-archived");
    await page.close();
    const t = await open("owner-company-tab", "owner", { tab: true });
    await to(t.page, "/crm/n/customers"); await tap(t.page, "crm.customers.kind.firms"); await sleep(1500);
    const f = (await ids(t.page, "crm.customers.firm."))[0];
    if (f) { await tap(t.page, f); await wait(t.page, "crm.company.name").catch(() => {}); await sleep(1500); await snap(t.page, "company-tab-panel"); note(t.S, "แผงบริษัทเปิด = " + (await has(t.page, "crm.panel")) + " · ปุ่ม + หาย = " + !(await has(t.page, "crm.customers.add"))); }
    await t.page.close();
  },
  // ───── OWNER: จอดีล ─────
  async "owner-deals"() {
    const { page, S } = await open("owner-deals", "owner");
    await to(page, "/crm/n/deals");
    await sleep(3500); did(S, "เปิด /crm/n/deals");
    await snap(page, "deals-open");
    const mine = await direct("owner", "GET", `/deals/board?owner=${me("owner")}`);
    const cnt = (b) => (b.body?.data?.columns ?? []).reduce((a, c) => a + c.count, 0);
    note(S, `ดีลของ OWNER เอง = ${cnt(mine)} · ข้อความจอ: ${(await body(page)).slice(0, 220)}`);
    note(S, "ป้ายตัวกรองบนจอ: " + (await text(page, "crm.deals.whose")));
    const card = (await ids(page, "crm.deals.card."))[0];
    if (card) { await tap(page, card); await wait(page, "crm.deal.title").catch(() => {}); await sleep(1500); await snap(page, "deal-open"); did(S, "เปิดดีล");
      note(S, "แถวผู้ติดต่อ (crm.deal.contact) มี = " + (await has(page, "crm.deal.contact")));
      if (await has(page, "crm.deal.contact")) { await tap(page, "crm.deal.contact"); await sleep(2500); did(S, "แตะแถวผู้ติดต่อในดีล"); note(S, "เปิดลูกค้ารายคน = " + (await has(page, "crm.contact.name")) + " · URL " + page.url().replace(/sys=[^&]+/, "sys=…").replace(/\/c\/[a-z0-9]+/, "/c/<id>")); await snap(page, "deal-contact-opened"); }
    }
    await page.close();
  },
});

Object.assign(SCENES, {
  // ───── บันทึกสาย ─────
  async "call"() {
    const id = lastContact();
    if (!id) throw new Error("ไม่มีลูกค้าทดสอบ");
    const calls = async () => (await items("owner", `/activities?contactId=${id}&take=100`)).filter((a) => a.type === "CALL");
    const n0 = (await calls()).length;
    const { page, S } = await open("call", "owner");
    await to(page, `/crm/n/c/${id}`); await wait(page, "crm.contact.name");
    note(S, `CALL ที่มีอยู่ก่อน = ${n0} · ปุ่มโทรใช้ได้ = ${await page.evaluate((s) => !document.querySelector(s)?.disabled, sel("crm.contact.call"))}`);
    await tap(page, "crm.contact.call"); await sleep(1500);
    note(S, "tel: ที่ถูกเปิด (ตัวเลขแทน #): " + JSON.stringify(await page.evaluate(() => window.__opened)));
    await page.evaluate(() => window.__vis("visible")); await sleep(800);
    note(S, "สลับ visible โดยไม่เคย hidden → แผ่นเด้ง = " + (await has(page, "crm.call.sheet")) + " (คาด false)");
    await page.evaluate(() => window.__vis("hidden")); await sleep(1000);
    await page.evaluate(() => window.__vis("visible")); await sleep(1500);
    note(S, "ลงพื้นหลังแค่ 1 วิแล้วกลับ → แผ่นเด้ง = " + (await has(page, "crm.call.sheet")) + " (คาด false)");
    await jsClick(page, "crm.contact.call"); await sleep(1500);
    await page.evaluate(() => window.__vis("hidden")); await sleep(3600);
    await page.evaluate(() => window.__vis("visible"));
    await wait(page, "crm.call.sheet", 15000).catch(() => note(S, "แผ่นบันทึกสายไม่เด้ง"));
    await sleep(1500); S.mark = 0; did(S, "กลับเข้าแอป");
    await snap(page, "call-sheet");
    note(S, "ข้อความแผ่น: " + (await body(page)).slice(0, 300).replace(/\d{6,}/g, "#"));
    const oc = await ids(page, "crm.call.outcome.");
    const prompt = (await direct("owner", "GET", `/activities/calls/prompt?contactId=${id}`)).body?.data;
    note(S, `ผลสายบนจอ ${oc.length} ข้อ · เซิร์ฟเวอร์ ${prompt?.outcomes?.length} ข้อ (${(prompt?.outcomes ?? []).join(" / ")})`);
    note(S, "องค์ประกอบที่จุดกลางชิปแรก: " + JSON.stringify(await page.evaluate(() => { const e = document.querySelector('[data-testid="crm.call.outcome.0"]'); if (!e) return null; const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); const chain = []; for (let n = t; n && chain.length < 5; n = n.parentElement) chain.push((n.getAttribute("data-testid") ?? n.tagName) + "/" + getComputedStyle(n).pointerEvents); return { rect: [r.x, r.y, r.width, r.height].map(Math.round), top: chain, sameNode: e.contains(t) }; })));
    if (oc[0]) await jsClick(page, oc[0]);
    note(S, "หลังแตะผลสายข้อแรก: aria-selected = " + JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-testid^="crm.call.outcome."]')].map((e) => e.getAttribute("aria-selected")))));
    await type(page, "crm.call.note", "C4ทดสอบ สาย");
    note(S, "ปุ่มบันทึก disabled = " + (await page.evaluate((s) => document.querySelector(s)?.getAttribute("aria-disabled"), sel("crm.call.save"))) + " · ข้อความผิดพลาดในแผ่น = " + ((await text(page, "crm.call.error")) ?? "(ไม่มี)"));
    await snap(page, "call-filled");
    S.mark = S.reqs.length;
    await page.evaluate((s) => { const e = document.querySelector(s); e.click(); e.click(); }, sel("crm.call.save")); await sleep(3500);
    const n = did(S, "กดบันทึกสาย (คลิกสองครั้งติด ด้วย JS click เพราะ tel: ทำให้เมาส์ค้างใน headless)");
    const after = await calls();
    note(S, `CALL หลังบันทึก = ${after.length} (คาดเพิ่ม 1 จาก ${n0}) · POST calls ${n.filter((r) => r.m === "POST" && /calls$/.test(r.p)).length} ครั้ง · แผ่นปิด = ${!(await has(page, "crm.call.sheet"))}`);
    await snap(page, "call-saved");
    await page.close();
  },
  async "vis-dbg"() {
    const id = lastContact();
    for (const variant of ["after-call-evaluate", "after-call-keyboard"]) {
      const { page, S } = await open("vis-dbg-" + variant, "owner");
      await to(page, `/crm/n/c/${id}`); await wait(page, "crm.contact.name"); await sleep(1500);
      await tap(page, "crm.contact.call"); await sleep(1500);
      if (variant.endsWith("touch")) { const b = await (await page.$(sel("crm.contact.menu"))).boundingBox(); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); }
      else if (variant.endsWith("keyboard")) { await page.focus(sel("crm.contact.menu")); await page.keyboard.press("Enter"); }
      else await page.evaluate((s) => document.querySelector(s).click(), sel("crm.contact.menu"));
      await sleep(1000);
      note(S, `${variant}: แตะ ⋯ → เมนูเปิด = ${await has(page, "crm.contact.menu-sheet")}`);
      await page.close();
    }
  },
  async "call-dbg"() {
    const id = lastContact();
    const { page, S } = await open("call-dbg", "owner");
    await to(page, `/crm/n/c/${id}`); await wait(page, "crm.contact.name");
    await tap(page, "crm.contact.call"); await sleep(1500);
    await page.evaluate(() => window.__vis("hidden")); await sleep(1000); await page.evaluate(() => window.__vis("visible"));
    await wait(page, "crm.call.sheet", 15000); await sleep(1500);
    const cnt = async () => page.evaluate(() => ({ sheets: document.querySelectorAll('[data-testid="crm.call.sheet"]').length, chips: document.querySelectorAll('[data-testid="crm.call.outcome.0"]').length, saves: document.querySelectorAll('[data-testid="crm.call.save"]').length }));
    note(S, "จำนวนองค์ประกอบ: " + JSON.stringify(await cnt()));
    const probe = async (label) => note(S, label + ": " + JSON.stringify(await page.evaluate(() => { const e = document.querySelector('[data-testid="crm.call.outcome.0"]'); const cs = getComputedStyle(e); return { bg: cs.backgroundColor, sel: e.getAttribute("aria-selected"), cls: e.className.slice(0, 40), inner: [...e.querySelectorAll("*")].map((x) => getComputedStyle(x).color).slice(0, 2) }; })));
    await probe("ก่อนแตะ");
    await page.click(sel("crm.call.outcome.0")); await sleep(120); await probe("หลังแตะ 120ms");
    await sleep(1500); await probe("หลังแตะ 1.6s");
    note(S, "จำนวนองค์ประกอบหลังแตะ: " + JSON.stringify(await cnt()));
    const b = await (await page.$(sel("crm.call.outcome.1"))).boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await sleep(80); await page.mouse.up(); await sleep(500);
    note(S, "คลิกด้วยเมาส์ตรง ๆ ชิปที่ 2 → จอ: " + (await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="crm.call.outcome.1"]')).backgroundColor)));
    await page.click(sel("crm.call.when")); await sleep(800);
    note(S, "แตะ นัดงานถัดไป → มีปฏิทิน (crm.call.day) = " + (await has(page, "crm.call.day")));
    await page.close();
  },
  // ───── พนักงาน thana ─────
  async thana() {
    const { page, S } = await open("thana", "thana");
    await to(page, "/crm/n"); await sleep(2000); did(S, "thana เปิดวันนี้");
    await snap(page, "thana-today");
    const od = await items("thana", "/activities?scope=mine&status=overdue&take=100"), td = await items("thana", "/activities?scope=mine&status=today&take=100");
    const others = [...od, ...td].filter((a) => a.ownerUserId && a.ownerUserId !== me("thana"));
    note(S, `คำตอบของ thana: เลยกำหนด ${od.length} · วันนี้ ${td.length} · งานของคนอื่นปน ${others.length} · จอ แถวงาน ${(await ids(page, "crm.today.task.")).length} · ป้ายแท็บ "${await text(page, "crm.tab.today")}"`);
    await to(page, "/crm/n/customers"); await sleep(2500); did(S, "thana เปิดลูกค้า");
    await snap(page, "thana-customers");
    const mine = await items("thana", `/contacts?owner=${me("thana")}&take=30`);
    note(S, `ลูกค้าของ thana: คำตอบ ${mine.length} · จอ ${(await ids(page, "crm.customers.person.")).length} แถว · มีตัวเลือกทั้งทีม (ปุ่มกดได้) = ${await page.evaluate((s) => { const e = document.querySelector(s); return !!e && !e.disabled && e.getAttribute("aria-disabled") !== "true"; }, sel("crm.customers.whose"))}`);
    if (await has(page, "crm.customers.whose")) { await tap(page, "crm.customers.whose"); note(S, "ตัวเลือก: " + (await ids(page, "crm.whose.")).join(" ")); await snap(page, "thana-whose"); if (await has(page, "crm.whose.team")) { await tap(page, "crm.whose.team"); await sleep(2500); note(S, "ทั้งทีม: จอ " + (await ids(page, "crm.customers.person.")).length + " แถว · คำตอบ " + (await items("thana", "/contacts?take=30")).length); await snap(page, "thana-team"); } }
    // ลูกค้าที่ thana มองไม่เห็น
    const all = await items("owner", "/contacts?take=100");
    let hid = null;
    for (const c of all) { if (c.ownerUserId === me("thana")) continue; const r = await direct("thana", "GET", `/contacts/${c.id}`); if (r.status !== 200) { hid = { id: c.id, st: r.status, code: r.body?.error?.code }; break; } }
    note(S, "ลูกค้าที่ thana มองไม่เห็น: " + (hid ? `พบ (คำสั่งตรงตอบ ${hid.st} ${hid.code})` : "ไม่พบใน 100 รายแรก"));
    if (hid) {
      S.mark = S.reqs.length;
      await to(page, `/crm/n/c/${hid.id}`); await sleep(2500); did(S, "เปิดลูกค้าคนอื่นด้วยเส้นทางตรง");
      note(S, "จอ: " + (await body(page)).slice(0, 200).replace(/\d{6,}/g, "#") + " · มีชื่อ/ข้อมูลลูกค้า (crm.contact.name) = " + (await has(page, "crm.contact.name")));
      await snap(page, "thana-contact-other");
    }
    // ลูกค้าของ thana เอง — ลองเมนู
    const own = mine[0]?.id;
    if (own) {
      await to(page, `/crm/n/c/${own}`); await wait(page, "crm.contact.name").catch(() => {});
      await tap(page, "crm.contact.menu"); await wait(page, "crm.contact.menu-sheet"); await snap(page, "thana-contact-menu");
      note(S, "แถวในเมนู: " + (await ids(page, "crm.contact.menu.")).join(" "));
      for (const it of ["crm.contact.menu.owner", "crm.contact.menu.consent"]) {
        if (!(await has(page, it)) ) continue;
        await tap(page, it); await sleep(2000);
        note(S, `${it}: ข้อความ ${(await body(page)).slice(0, 220).replace(/\d{6,}/g, "#")}`); await snap(page, "thana-" + it.split(".").pop());
        await tap(page, "crm.contact.menu").catch(() => {}); await sleep(500);
      }
      did(S, "ลองเมนู thana");
    }
    await page.close();
  },
  async "thana-perm"() {
    const id = created.contacts[33]; // ลูกค้าของ thana (seed)
    const { page, S } = await open("thana-perm", "thana");
    await to(page, `/crm/n/c/${id}`); await wait(page, "crm.contact.name");
    const menu = async (item) => { await tap(page, "crm.contact.menu"); await wait(page, "crm.contact.menu-sheet"); await tap(page, item); };
    S.mark = S.reqs.length;
    await menu("crm.contact.menu.consent"); await wait(page, "crm.contact.consent-sheet");
    await tap(page, "crm.contact.optout"); await sleep(2000);
    did(S, "thana สลับรับข่าวสาร"); note(S, "ข้อความ error ในแผ่นความยินยอม: " + ((await text(page, "crm.contact.consent.error")) ?? "(ไม่มี)")); await snap(page, "thana-consent-try");
    await page.mouse.click(195, 60); await sleep(800);
    await menu("crm.contact.menu.owner"); await wait(page, "crm.contact.owner-sheet");
    const os = (await ids(page, "crm.contact.owner.")).filter((x) => !/error|retry/.test(x));
    note(S, "ตัวเลือกผู้ดูแลที่ thana เห็น " + os.length + " คน");
    const other = os.find((x) => !x.endsWith(me("thana")));
    if (other) { await tap(page, other); await sleep(2500); did(S, "thana โอนให้คนอื่น"); note(S, "error: " + ((await text(page, "crm.contact.owner.error")) ?? "(ไม่มี)") + " · อยู่ที่จอลูกค้าต่อ = " + (await has(page, "crm.contact.name")) + " · ข้อความ: " + (await body(page)).slice(0, 160).replace(/\d{6,}/g, "#")); await snap(page, "thana-owner-try"); }
    await page.close();
  },
  async "thana-noupdate"() {
    const id = created.contacts[34];
    const { page, S } = await open("thana-noupdate", "thana");
    await to(page, `/crm/n/c/${id}`); await wait(page, "crm.contact.name");
    await tap(page, "crm.contact.menu"); await wait(page, "crm.contact.menu-sheet");
    note(S, "แถวในเมนูเมื่อไม่มีสิทธิ์ crm.contact.update: " + (await ids(page, "crm.contact.menu.")).join(" "));
    await tap(page, "crm.contact.menu.edit"); await wait(page, "crm.contact.edit-sheet");
    await type(page, "crm.contact.edit.jobTitle", "ทดสอบสิทธิ์");
    S.mark = S.reqs.length; await tap(page, "crm.contact.edit.save"); await sleep(2500);
    did(S, "thana แก้ข้อมูล (ไม่มีสิทธิ์ update)");
    note(S, "ข้อความ error ในแผ่น: " + ((await text(page, "crm.contact.edit.error")) ?? "(ไม่มี)") + " · แผ่นยังเปิด = " + (await has(page, "crm.contact.edit-sheet")));
    await snap(page, "thana-edit-403");
    await page.close();
  },
  // ───── ล้าง ─────
  async cleanup() {
    const out = { contacts: [], companies: [], activities: [], deals: [] };
    for (const id of [...new Set(created.deals ?? [])]) { const r = await direct("owner", "POST", `/deals/${id}/archive`, { confirm: true, reason: "C4ทดสอบ ล้าง" }); out.deals.push([id, r.status, r.body?.error?.code ?? ""]); }
    console.log("deals", JSON.stringify(out.deals));
  },
});

// ───────── รอบสอง: ความยินยอมทุกตัว · บริษัท (ชื่อคล้าย · กู้คืน · ผู้ดูแล) ─────────
const mkContact = async (role, tag, extra = {}) => {
  const r = await direct(role, "POST", "/contacts", { firstName: `C4ทดสอบ`, lastName: `${tag}${RUN}`, phone: PHONE(), ...extra });
  const id = r.body?.data?.contactId;
  if (id) { created.contacts.push(id); saveCreated(); }
  return id;
};
const readConsentScreen = (page) => page.evaluate(() => {
  const g = (id) => document.querySelector(`[data-testid="${id}"]`);
  const bgOf = (e) => getComputedStyle(e).backgroundColor;
  const sw = (id) => { const e = g(id); if (!e) return null; const tr = e.lastElementChild, kn = tr?.firstElementChild; const t = tr.getBoundingClientRect(), k = kn.getBoundingClientRect(); const parts = e.innerText.split("\n"); return { label: parts[0], state: parts[1] ?? "", on: k.x + k.width / 2 > t.x + t.width / 2 }; };
  const out = { marketing: sw("crm.contact.optout"), tracking: sw("crm.contact.tracking"), channels: {}, error: g("crm.contact.consent.error")?.innerText ?? null };
  for (const r of document.querySelectorAll('[data-testid^="crm.contact.consent."]')) {
    const m = /^crm\.contact\.consent\.([A-Z_]+)$/.exec(r.getAttribute("data-testid")); if (!m) continue;
    const ch = m[1], y = g(`crm.contact.consent.${ch}.yes`), n = g(`crm.contact.consent.${ch}.no`); const on = (e) => e && bgOf(e) !== "rgba(0, 0, 0, 0)";
    out.channels[ch] = { label: r.innerText.split("\n")[0], state: r.innerText.split("\n")[1] ?? "", picked: on(y) ? "ยินยอม" : on(n) ? "ไม่ยินยอม" : "ไม่เลือก" };
  }
  return out;
});
/** ค่าที่เซิร์ฟเวอร์ตอบ (contacts.get) ในรูปเดียวกับจอ */
const serverConsent = async (role, id) => {
  const d = (await direct(role, "GET", `/contacts/${id}`)).body?.data;
  const c = d?.consent ?? {};
  return { optOut: c.optOut, trackingOptOut: c.trackingOptOut, memberLinked: c.memberLinked, flagOnContact: [d?.contact?.marketingOptOut, d?.contact?.trackingOptOut], channels: Object.fromEntries((c.channels ?? []).map((x) => [x.channel, x.granted])) };
};
/** จอเข้ากับเซิร์ฟเวอร์ไหม (ตามความหมาย: สวิตช์เปิด = ไม่ opt-out · ปุ่มที่เลือก = granted) */
const agrees = (scr, srv) => {
  const bad = [];
  if (scr.marketing && scr.marketing.on !== !srv.optOut) bad.push(`รับข่าวสาร: จอ ${scr.marketing.on ? "เปิด" : "ปิด"} แต่เซิร์ฟเวอร์ optOut=${srv.optOut}`);
  if (scr.tracking && scr.tracking.on !== !srv.trackingOptOut) bad.push(`ติดตาม: จอ ${scr.tracking.on ? "เปิด" : "ปิด"} แต่เซิร์ฟเวอร์ trackingOptOut=${srv.trackingOptOut}`);
  for (const [ch, v] of Object.entries(scr.channels)) { const g = srv.channels[ch]; const want = g === true ? "ยินยอม" : g === false ? "ไม่ยินยอม" : "ไม่เลือก"; if (v.picked !== want) bad.push(`${ch}: จอเลือก "${v.picked}" แต่เซิร์ฟเวอร์ granted=${g}`); }
  return bad;
};
const sumScr = (x) => `รับ[${x.marketing?.on ? "เปิด" : "ปิด"}|${x.marketing?.state?.slice(0, 16)}] ติดตาม[${x.tracking?.on ? "เปิด" : "ปิด"}|${x.tracking?.state?.slice(0, 14)}] ` + Object.entries(x.channels).map(([k, v]) => `${k}:${v.picked}(${v.state})`).join(" ") + (x.error ? ` ERR:${x.error.slice(0, 40)}` : "");
const sumSrv = (x) => `optOut=${x.optOut} trackingOptOut=${x.trackingOptOut} ช่อง:${JSON.stringify(x.channels)}`;
Object.assign(SCENES, {
  async consent() {
    const id = await mkContact("owner", "ยินยอม");
    if (!id) throw new Error("สร้างลูกค้าทดสอบไม่ได้");
    const { page, S, rules } = await open("consent", "owner");
    const ROWS = (S.table = []);
    await to(page, `/crm/n/c/${id}`); await wait(page, "crm.contact.name");
    await tap(page, "crm.contact.menu"); await wait(page, "crm.contact.menu-sheet"); await tap(page, "crm.contact.menu.consent"); await wait(page, "crm.contact.consent-sheet"); await sleep(1500);
    await snap(page, "consent-open");
    let scr = await readConsentScreen(page), srv = await serverConsent("owner", id);
    note(S, `ตั้งต้น — จอ: ${sumScr(scr)} · เซิร์ฟเวอร์: ${sumSrv(srv)} · ไม่เข้ากัน: ${JSON.stringify(agrees(scr, srv))}`);
    const chs = Object.keys(scr.channels);
    note(S, "ช่องทางที่ร้านนี้มีบนจอ: " + (chs.join(",") || "(ไม่มี)"));
    const stepList = [["รับข่าวสาร: แตะ ปิด", "crm.contact.optout"], ["รับข่าวสาร: แตะ เปิดกลับ", "crm.contact.optout"], ["ติดตาม: แตะ ปิด", "crm.contact.tracking"], ["ติดตาม: แตะ เปิดกลับ", "crm.contact.tracking"]];
    for (const ch of chs) { stepList.push([`${ch}: ไม่ยินยอม`, `crm.contact.consent.${ch}.no`], [`${ch}: ยินยอม`, `crm.contact.consent.${ch}.yes`], [`${ch}: ไม่ยินยอม (อีกครั้ง)`, `crm.contact.consent.${ch}.no`], [`${ch}: แตะตัวที่เลือกอยู่ซ้ำ (ต้องไม่ส่ง)`, `crm.contact.consent.${ch}.no`]); }
    stepList.push(["รับข่าวสาร: แตะ ปิด (ปิดท้าย)", "crm.contact.optout"]);
    let n = 0;
    for (const [what, tid] of stepList) {
      const before = await readConsentScreen(page); S.mark = S.reqs.length;
      if (!(await has(page, tid))) { note(S, `✗ ${what}: ไม่พบ ${tid}`); continue; }
      await page.click(sel(tid)).catch(() => {}); await sleep(2200);
      const sent = S.reqs.slice(S.mark).filter((r) => r.m !== "GET").map((r) => `${r.m} ${r.p.replace(/\/[a-z0-9]{20,}/, "/<id>")} ${r.status}${r.body ? " " + JSON.stringify(r.body) : ""}`);
      const gets = S.reqs.slice(S.mark).filter((r) => r.m === "GET").length;
      const after = await readConsentScreen(page), sv = await serverConsent("owner", id), bad = agrees(after, sv);
      ROWS.push({ what, before: sumScr(before), sent, extraGets: gets, after: sumScr(after), server: sumSrv(sv), mismatch: bad });
      note(S, `${what} ⇒ ส่ง: ${sent.join(" ; ") || "(ไม่มี)"} · GET เพิ่ม ${gets} · จอหลัง: ${sumScr(after)} · เซิร์ฟเวอร์: ${sumSrv(sv)}${bad.length ? " · ✗ ไม่เข้ากัน: " + bad.join(" / ") : " · ✓ เข้ากัน"}`);
      if (++n === 2) await snap(page, "consent-optedout-example");
    }
    await snap(page, "consent-final");
    // โหลดใหม่ทั้งหน้า: จอต้องตรงเซิร์ฟเวอร์ที่อ่านจากฐาน
    await to(page, `/crm/n/c/${id}`); await wait(page, "crm.contact.name");
    await tap(page, "crm.contact.menu"); await tap(page, "crm.contact.menu.consent"); await wait(page, "crm.contact.consent-sheet"); await sleep(1500);
    scr = await readConsentScreen(page); srv = await serverConsent("owner", id);
    note(S, `โหลดหน้าใหม่ — จอ: ${sumScr(scr)} · เซิร์ฟเวอร์: ${sumSrv(srv)} · ไม่เข้ากัน: ${JSON.stringify(agrees(scr, srv))}`);
    await snap(page, "consent-reloaded");
    // จำลองคำตอบล้ม (แทรกที่ตัวกลาง ไม่ถึงเซิร์ฟเวอร์): จอต้องคงค่าเดิม
    rules.push({ re: /^PUT \/contacts\/[^/]+\/(opt-out|tracking-opt-out|consents)/, status: 500 });
    for (const [what, tid] of [["(ล้ม) รับข่าวสาร", "crm.contact.optout"], ["(ล้ม) ติดตาม", "crm.contact.tracking"], ...chs.slice(0, 1).map((c) => [`(ล้ม) ${c}: ยินยอม`, `crm.contact.consent.${c}.yes`])]) {
      const before = await readConsentScreen(page); await page.click(sel(tid)).catch(() => {}); await sleep(1800);
      const after = await readConsentScreen(page); const same = JSON.stringify({ ...before, error: null }) === JSON.stringify({ ...after, error: null });
      note(S, `${what}: จอไม่เปลี่ยน = ${same} · ข้อความ: ${after.error ?? "(ไม่มี)"} · เซิร์ฟเวอร์ยังเหมือนเดิม = ${JSON.stringify(await serverConsent("owner", id)) === JSON.stringify(srv)}`);
    }
    await snap(page, "consent-fail");
    await page.close();
    writeFileSync(join(OUT, "consent-live.json"), JSON.stringify({ contact: "<ทดสอบ>", rows: ROWS }, null, 1));
  },
  async company2() {
    // บริษัทเดิมของเรา (สร้างตรง) แล้วเพิ่มชื่อคล้ายผ่านจอ → คำเตือนซ้ำ · เก็บ/กู้คืน · เปลี่ยนผู้ดูแล
    const base = NAME("บริษัทซ้ำ");
    const r0 = await direct("owner", "POST", "/companies", { name: base });
    const id0 = r0.body?.data?.companyId; if (id0) { created.companies.push(id0); saveCreated(); }
    note({ steps: [] }, `สร้างบริษัทเดิมตรง: ${r0.status} ${id0 ? "ok" : JSON.stringify(r0.body?.error?.code)}`);
    const { page, S } = await open("company2", "owner");
    await to(page, "/crm/n/customers"); await wait(page, "crm.customers.kind.firms"); await tap(page, "crm.customers.kind.firms"); await sleep(1500);
    await tap(page, "crm.customers.add"); await wait(page, "crm.company-new.sheet");
    await type(page, "crm.company-new.name", base.toUpperCase() === base ? base + " จำกัด" : base + " จำกัด");
    S.mark = S.reqs.length; await tap(page, "crm.company-new.save"); await sleep(3000);
    did(S, "เพิ่มบริษัทชื่อคล้าย (ต่อท้าย จำกัด)");
    const idsNew = await ids(page, "crm.company-new.");
    note(S, "องค์ประกอบ: " + idsNew.join(",") + " · ข้อความ: " + (await body(page)).slice(0, 260).replace(/\d{6,}/g, "#"));
    await snap(page, "company-similar-warning");
    if (await has(page, "crm.company-new.open-like.0")) { await tap(page, "crm.company-new.open-like.0"); await sleep(2500); note(S, "เปิดดูบริษัทที่คล้าย → จอบริษัท = " + (await has(page, "crm.company.name")) + " · URL " + page.url().replace(/sys=[^&]+/, "sys=…").replace(/\/co\/[a-z0-9]+/, "/co/<id>")); await snap(page, "company-similar-opened"); }
    else if (await has(page, "crm.company-new.keep")) { await tap(page, "crm.company-new.keep"); await sleep(1500); note(S, "กด 'เก็บไว้' แล้วแผ่นปิด = " + !(await has(page, "crm.company-new.sheet"))); }
    // เพิ่มชื่อเดียวกันเป๊ะ (ผ่านจอ)
    await to(page, "/crm/n/customers"); await tap(page, "crm.customers.kind.firms"); await sleep(1500);
    await tap(page, "crm.customers.add"); await wait(page, "crm.company-new.sheet"); await type(page, "crm.company-new.name", base);
    S.mark = S.reqs.length; await tap(page, "crm.company-new.save"); await sleep(3000); did(S, "เพิ่มบริษัทชื่อเดียวกันเป๊ะ");
    note(S, "องค์ประกอบ: " + (await ids(page, "crm.company-new.")).join(",") + " · ข้อความ: " + (await body(page)).slice(0, 220).replace(/\d{6,}/g, "#")); await snap(page, "company-same-name");
    // เก็บ → กู้คืนบริษัทเดิม
    const id = id0; await to(page, `/crm/n/co/${id}`); await wait(page, "crm.company.name");
    const g = async () => (await direct("owner", "GET", `/companies/${id}`)).body?.data;
    const menu = async (item) => { await tap(page, "crm.company.menu"); await wait(page, "crm.company.menu-sheet"); await tap(page, item); };
    await menu("crm.company.menu.archive"); await wait(page, "crm.company.archive-sheet"); await type(page, "crm.company.archive.reason", "C4ทดสอบ เก็บเข้าคลัง"); S.mark = S.reqs.length; await tap(page, "crm.company.archive.save"); await sleep(3000); did(S, "เก็บบริษัทเข้าคลัง");
    let d = await g(); note(S, `เซิร์ฟเวอร์ archivedAt = ${d?.company?.archivedAt ? "มี" : "ไม่มี"} · จอมีป้ายเก็บแล้ว = ${await has(page, "crm.company.archived")}`); await snap(page, "company2-archived");
    await menu("crm.company.menu.restore"); await wait(page, "crm.company.archive-sheet"); await snap(page, "company2-restore-sheet");
    await type(page, "crm.company.archive.reason", "C4ทดสอบ กู้คืน"); S.mark = S.reqs.length; await tap(page, "crm.company.archive.save"); await sleep(3000); did(S, "กู้คืนบริษัท");
    d = await g(); note(S, `เซิร์ฟเวอร์ archivedAt = ${d?.company?.archivedAt ? "มี" : "ไม่มี (กู้คืนแล้ว)"} · จอไม่มีป้ายเก็บแล้ว = ${!(await has(page, "crm.company.archived"))}`); await snap(page, "company2-restored");
    // เปลี่ยนผู้ดูแล → thana (OWNER ยังเห็น = visible:true)
    await menu("crm.company.menu.owner"); await wait(page, "crm.company.owner-sheet");
    const th = `crm.company.owner.${me("thana")}`; await wait(page, th);
    S.mark = S.reqs.length; await tap(page, th); await sleep(3000); did(S, "เปลี่ยนผู้ดูแลบริษัทเป็น thana (OWNER)");
    d = await g(); note(S, `เซิร์ฟเวอร์ ผู้ดูแล = ${d?.owner?.id === me("thana") ? "thana (ตรง)" : "ไม่ตรง"} · จอ: ผู้ดูแล "${await text(page, "crm.company.owner")}" · ยังเปิดจอบริษัท = ${await has(page, "crm.company.name")}`); await snap(page, "company2-owner-changed");
    await page.close();
  },
  async "thana-company"() {
    // thana สร้างบริษัทของตัวเอง → ในแอปโอนให้ OWNER → thana มองไม่เห็นอีก (visible:false)
    const r0 = await direct("thana", "POST", "/companies", { name: NAME("บริษัทธนา") });
    const id = r0.body?.data?.companyId;
    note({ steps: [] }, `thana สร้างบริษัท: ${r0.status} ${id ? "ok" : r0.body?.error?.code}`);
    if (!id) throw new Error("thana สร้างบริษัทไม่ได้ (สิทธิ์ crm.company.create)");
    created.companies.push(id); saveCreated();
    const seeBefore = (await direct("thana", "GET", `/companies/${id}`)).status;
    const { page, S } = await open("thana-company", "thana");
    await to(page, `/crm/n/co/${id}`); await wait(page, "crm.company.name"); await sleep(1000);
    note(S, `thana เห็นบริษัทก่อนโอน (คำสั่งตรง) = ${seeBefore}`);
    await snap(page, "thana-company-open");
    await tap(page, "crm.company.menu"); await wait(page, "crm.company.menu-sheet"); await tap(page, "crm.company.menu.owner"); await wait(page, "crm.company.owner-sheet");
    const target = `crm.company.owner.${me("owner")}`; await wait(page, target);
    S.mark = S.reqs.length; await tap(page, target); await sleep(3500);
    const n = did(S, "thana โอนบริษัทให้ OWNER");
    const after = (await direct("thana", "GET", `/companies/${id}`));
    note(S, `คำตอบ PUT owner: ${n.filter((r) => /owner/.test(r.p)).map((r) => r.status).join(",")} · thana อ่านต่อ = ${after.status} ${after.body?.error?.code ?? ""} (คาด 404) · จอ: ${page.url().replace(/sys=[^&]+/, "sys=…").replace(/\/co\/[a-z0-9]+/, "/co/<id>")} · จอบริษัทยังอยู่ = ${await has(page, "crm.company.name")} · ข้อความ: ${(await body(page)).slice(0, 220).replace(/\d{6,}/g, "#")}`);
    await snap(page, "thana-company-handed");
    // 404 ของบริษัทที่ไม่เห็น + ดีลที่ไม่มี
    await to(page, `/crm/n/co/${id}`); await sleep(2500);
    note(S, `เปิดบริษัทที่โอนไปแล้ว: ข้อความ ${(await body(page)).slice(0, 160)} · มีปุ่มกลับ=${await has(page, "crm.company.load-error-back")} · ปุ่มลองใหม่ในข้อความ=${(await body(page)).includes("ลองใหม่")}`);
    await snap(page, "thana-company-404");
    await to(page, "/crm/n/d/zzzzzzzzzzzzzzzzzzzzzzzzz"); await sleep(2500);
    note(S, `ดีลที่ไม่มี: ข้อความ ${(await body(page)).slice(0, 160)} · มีปุ่มกลับ=${await has(page, "crm.deal.load-error-back")} · ลองใหม่=${(await body(page)).includes("ลองใหม่")}`);
    await snap(page, "thana-deal-404");
    await page.close();
  },
});


Object.assign(SCENES, {
  async "consent-member"() {
    const m = JSON.parse(readFileSync(join(TMP, "member-created.json"), "utf8"));
    const id = m.contactId;
    const { page, S } = await open("consent-member", "owner");
    const ROWS = (S.table = []);
    await to(page, `/crm/n/c/${id}`); await wait(page, "crm.contact.name");
    await tap(page, "crm.contact.menu"); await wait(page, "crm.contact.menu-sheet"); await tap(page, "crm.contact.menu.consent"); await wait(page, "crm.contact.consent-sheet"); await sleep(1800);
    await snap(page, "consent-member-open");
    let scr = await readConsentScreen(page), srv = await serverConsent("owner", id);
    note(S, `ผูกสมาชิก ตั้งต้น — memberLinked(เซิร์ฟเวอร์)=${srv.memberLinked} · จอ: ${sumScr(scr)} · เซิร์ฟเวอร์: ${sumSrv(srv)} · ไม่เข้ากัน: ${JSON.stringify(agrees(scr, srv))}`);
    note(S, "หัวแผ่นมีข้อความเรื่องสมาชิก = " + (await body(page)).includes("เป็นสมาชิก"));
    for (const [what, tid] of [["(ผูกสมาชิก) รับข่าวสาร: แตะ ปิด", "crm.contact.optout"], ["(ผูกสมาชิก) รับข่าวสาร: แตะ เปิดกลับ", "crm.contact.optout"], ["(ผูกสมาชิก) EMAIL: ยินยอม", "crm.contact.consent.EMAIL.yes"], ["(ผูกสมาชิก) EMAIL: ไม่ยินยอม", "crm.contact.consent.EMAIL.no"], ["(ผูกสมาชิก) ติดตาม: แตะ ปิด", "crm.contact.tracking"]]) {
      if (!(await has(page, tid))) { note(S, `✗ ไม่พบ ${tid}`); continue; }
      const before = await readConsentScreen(page); S.mark = S.reqs.length;
      await page.click(sel(tid)).catch(() => {}); await sleep(2500);
      const sent = S.reqs.slice(S.mark).filter((r) => r.m !== "GET").map((r) => `${r.m} ${r.p.replace(/\/[a-z0-9]{20,}/, "/<id>")} ${r.status}${r.code ? " " + r.code : ""}${r.body ? " " + JSON.stringify(r.body) : ""}`);
      const gets = S.reqs.slice(S.mark).filter((r) => r.m === "GET").length;
      const after = await readConsentScreen(page), sv = await serverConsent("owner", id), bad = agrees(after, sv);
      ROWS.push({ what, before: sumScr(before), sent, after: sumScr(after), server: sumSrv(sv), mismatch: bad });
      note(S, `${what} ⇒ ส่ง: ${sent.join(" ; ") || "(ไม่มี)"} · GET เพิ่ม ${gets} · จอหลัง: ${sumScr(after)} · เซิร์ฟเวอร์: ${sumSrv(sv)}${bad.length ? " · ✗ ไม่เข้ากัน: " + bad.join(" / ") : " · ✓ เข้ากัน"}`);
    }
    await snap(page, "consent-member-final");
    await page.close();
    writeFileSync(join(OUT, "consent-member-live.json"), JSON.stringify({ rows: ROWS }, null, 1));
  },
});

if (/(^|,)r3-/.test(process.argv[2] ?? "")) Object.assign(SCENES, (await import("./r3-live.mjs")).default({ open, direct, created, saveCreated, CTX, OUT, TMP, log, route, me }));
const ctxApi = {};
const want = (process.argv[2] ?? "").split(",").filter(Boolean);
try {
  for (const name of want) {
    if (!SCENES[name]) { console.log("ไม่มีฉาก", name); continue; }
    console.log("== ฉาก", name);
    try { await SCENES[name](ctxApi); } catch (e) { console.log("  ✗ ฉากล้ม:", String(e.message).slice(0, 300)); (log.scenes[name] ??= { steps: [] }).fatal = String(e.message).slice(0, 300); }
  }
} finally {
  log.generatedAt = new Date().toISOString();
  writeFileSync(LOGF, JSON.stringify(log, null, 1));
  await browser.close();
  server.close();
}
