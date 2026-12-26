// ทดสอบจอ CRM native (C3) กับเซิร์ฟเวอร์จริงบนฐาน QC — Expo web (ที่ export แล้วโดย shoot-crm-c3.mjs) + chromium
// ไม่ดักคำขอ /api/mobile/v1/crm/* : ส่งต่อไปเซิร์ฟเวอร์จริง (LIVE_API ปริยาย http://127.0.0.1:3264) พร้อม session จริง
// คำขอ shark.in.th อื่นก็ส่งต่อไปเซิร์ฟเวอร์เดียวกัน (ไม่มีอะไรออกเน็ต) · ถ้าเซิร์ฟเวอร์ตอบ 404 และไม่ใช่ crm = จดไว้ใน log
// ใช้: node ledger/native-plan/crm/tools/live-crm-c3.mjs <ชื่อฉาก>   (ctx: /tmp/crm-c3-live/ctx.json จาก mint.mts · ไม่พิมพ์ token)
// ฉาก: owner-board · owner-create · owner-move · owner-drag · thana · ... (ดู SCENES ด้านล่าง)
import puppeteer from "/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(process.env.QC_OUT ?? join(HERE, "../c3-shots"));
const DIST = process.env.QC_DIST ?? "/tmp/crm-c3-shoot/app/dist";
const TMP = "/tmp/crm-c3-live";
const API = process.env.LIVE_API ?? "http://127.0.0.1:3264";
const PORT = Number(process.env.QC_PORT ?? 4782);
const CTX = JSON.parse(readFileSync(join(TMP, "ctx.json"), "utf8"));
const CREATED = join(TMP, "created.json");
const LOGF = join(OUT, "live-log.json");
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const created = existsSync(CREATED) ? JSON.parse(readFileSync(CREATED, "utf8")) : { deals: [] };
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
const browser = await puppeteer.launch({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none", "--hide-scrollbars", `--user-data-dir=${TMP}/chr-${process.pid}`] });
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS" };

// ── ตัวเรียกตรง (ตั้งต้นข้อมูลทดสอบ) ใช้ token ของบทบาท ──
const H = (role) => ({ authorization: `Bearer ${CTX.tokens[role]}`, "x-tenant-id": CTX.tenantId, "x-shark-system": CTX.systemId, "content-type": "application/json" });
export async function direct(role, method, path, body) {
  const r = await fetch(`${API}/api/mobile/v1/crm${path}`, { method, headers: { ...H(role), ...(method !== "GET" ? { "idempotency-key": `c3live-${Date.now()}-${Math.random().toString(36).slice(2)}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => null);
  return { status: r.status, body: j };
}

// ── เปิดหน้า (บทบาท · ขนาดจอ) ──
async function open(scene, role, { tab = false, lang = "th", dark = false } = {}) {
  const page = await browser.newPage();
  const S = (log.scenes[scene] ??= { reqs: [], console: [], pageErrors: [], steps: [], boards: [] });
  S.reqs.length = 0; S.console.length = 0; S.pageErrors.length = 0; S.steps.length = 0; S.boards.length = 0;
  await page.setViewport(tab ? { width: 1180, height: 820, deviceScaleFactor: 1.5 } : { width: 390, height: 844, deviceScaleFactor: 2 });
  await page.emulateTimezone("Asia/Bangkok");
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }]);
  await page.setRequestInterception(true);
  page.on("request", async (req) => {
    const u = new URL(req.url());
    if (u.host !== "shark.in.th") return void req.continue();
    if (req.method() === "OPTIONS") return req.respond({ status: 204, headers: cors, body: "" });
    const hs = {};
    for (const [k, v] of Object.entries(req.headers())) if (["authorization", "content-type", "x-tenant-id", "x-shark-system", "idempotency-key", "accept-language"].includes(k)) hs[k] = v;
    const t0 = Date.now();
    try {
      const r = await fetch(`${API}${u.pathname}${u.search}`, { method: req.method(), headers: hs, body: ["GET", "HEAD"].includes(req.method()) ? undefined : req.postData() });
      let buf = Buffer.from(await r.arrayBuffer());
      // ผู้ใช้ QC ไม่มีเบอร์ ⇒ แอปพาไปหน้าผูกเบอร์ก่อน · แก้เฉพาะคำตอบของ /api/mobile/me (ไม่ใช่ CRM) ให้มีเบอร์ปลอม — ไม่แก้ข้อมูลผู้ใช้ในฐาน
      if (u.pathname === "/api/mobile/me" && r.status === 200) { try { const mj = JSON.parse(buf.toString("utf8")); if (mj.user && mj.user.phone === null) { mj.user.phone = "0800000000"; buf = Buffer.from(JSON.stringify(mj)); } } catch {} }
      let j = null; try { j = JSON.parse(buf.toString("utf8")); } catch {}
      const ent = { t: new Date().toISOString().slice(11, 23), ms: Date.now() - t0, m: req.method(), p: u.pathname.replace("/api/mobile/", "") + (u.search ? u.search.replace(/(q=)[^&]*/, "$1…") : ""), status: r.status };
      if (j?.error) { ent.code = j.error.code; if (j.error.hint) ent.hint = String(j.error.hint).slice(0, 120); if (j.error.message_th) ent.msg = String(j.error.message_th).slice(0, 100); }
      if (u.pathname.endsWith("/deals/board") && j?.data) S.boards.push({ owner: u.searchParams.get("owner") ? "mine" : "all", cols: (j.data.columns ?? []).map((c) => ({ name: c.name, kind: c.kind, count: c.count, sumSatang: c.sumSatang, cards: (c.cards ?? []).length })) });
      if (req.method() === "POST" && u.pathname.endsWith("/crm/deals") && j?.data?.dealId) { ent.created = j.data.dealId; created.deals.push(j.data.dealId); saveCreated(); }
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
  }, CTX.tokens[role], CTX.tenantId, lang, dark ? "dark" : "light");
  page.on("pageerror", (e) => S.pageErrors.push(String(e.message).slice(0, 300)));
  page.on("console", (m) => { if (m.type() === "error") S.console.push(m.text().slice(0, 240)); });
  return { page, S };
}
const sel = (id) => `[data-testid="${id}"]`;
const note = (S, s) => { S.steps.push(s); console.log("  ·", s); };
async function snap(page, name) { await page.evaluate(() => document.fonts.ready).catch(() => {}); await sleep(500); await page.screenshot({ path: join(OUT, `live-${name}.png`) }); }
async function tap(page, id, t = 20000) { await page.waitForSelector(sel(id), { timeout: t }); await page.click(sel(id)); await sleep(700); }
async function wait(page, id, t = 25000) { await page.waitForSelector(sel(id), { timeout: t }); }
async function has(page, id) { return !!(await page.$(sel(id))); }
async function ids(page, prefix) { return page.evaluate((p) => [...document.querySelectorAll(`[data-testid^="${p}"]`)].map((e) => e.getAttribute("data-testid")), prefix); }
async function text(page, id) { return page.evaluate((s) => document.querySelector(s)?.innerText ?? null, sel(id)); }
async function body(page) { return String(await page.evaluate(() => document.body.innerText)).replace(/\n+/g, " | "); }
async function type(page, id, v) { await wait(page, id); await page.click(sel(id)); await page.type(sel(id), v); await sleep(400); }
const route = (p) => `${BASE}${p}${p.includes("?") ? "&" : "?"}sys=${CTX.systemId}`;
const to = async (page, p) => { await page.goto(route(p), { waitUntil: "networkidle0", timeout: 90000 }).catch(() => {}); await sleep(3500); };

// ───────── ฉาก ─────────
const baht = (sat) => "฿" + Math.round(sat / 100).toLocaleString("en-US");
const PHONE_CARD = '[data-testid^="crm.deals.card."]';
const getBoard = async (role) => (await direct(role, "GET", "/deals/board")).body?.data;
const pipe = async (role) => { const r = (await direct(role, "GET", "/pipelines")).body?.data?.items ?? []; return r.find((x) => x.isDefault) ?? r[0]; };
const dealNow = async (role, id) => (await direct(role, "GET", `/deals/${id}`)).body?.data?.deal;
const checkBoard = (S, txt, b, who) => {
  // ยอดต่อขั้นบนจอ (ข้อความ) ต้องตรงคำตอบ board: ชื่อขั้น + จำนวน + ยอด
  const out = [];
  for (const c of b.columns) out.push(`${c.name}: คำตอบ ${c.count} ดีล ${baht(c.sumSatang)} · จอ ${txt.includes(baht(c.sumSatang)) ? "มียอดนี้" : "ไม่พบยอดนี้"}`);
  note(S, `[${who}] ` + out.join(" ; "));
};
const SCENES = {
  async "owner-board"(c) {
    const { page, S } = await open("owner-board", "owner");
    await to(page, "/crm/n");
    await sleep(2500);
    await page.waitForSelector(PHONE_CARD, { timeout: 8000 }).catch(() => note(S, "ไม่พบการ์ดดีลใน 8 วิ (ของฉัน)"));
    await snap(page, "owner-deals");
    note(S, "testids: " + (await ids(page, "crm.deals.")).slice(0, 40).join(" "));
    note(S, "ข้อความจอ: " + (await body(page)).slice(0, 500));
    await tap(page, "crm.deals.whose");
    await snap(page, "owner-whose-sheet");
    note(S, "ตัวเลือก whose: " + (await ids(page, "crm.whose.")).join(" "));
    await tap(page, "crm.whose.team");
    await sleep(2500);
    await snap(page, "owner-deals-team");
    note(S, "ทั้งทีม: " + (await body(page)).slice(0, 400));
    await page.close();
    // แท็บเล็ต: เห็นทุกขั้น ตรวจยอดต่อขั้น
    const t = await open("owner-board-tab", "owner", { tab: true });
    await to(t.page, "/crm/n");
    await t.page.waitForSelector(PHONE_CARD, { timeout: 30000 }).catch(() => {});
    await sleep(1500);
    await snap(t.page, "owner-deals-tab");
    const txt = await body(t.page);
    const mine = t.S.boards.find((b) => b.owner === "mine");
    note(t.S, "ของฉัน (คำตอบ): " + JSON.stringify(mine?.cols.map((x) => `${x.name} ${x.count}/${baht(x.sumSatang)}`)));
    for (const x of mine?.cols ?? []) note(t.S, `${x.name}: คำตอบ ${x.count} ดี ${baht(x.sumSatang)} → จอ ${txt.includes(baht(x.sumSatang)) ? "มียอด" : "ไม่พบยอด"} (การ์ดในคำตอบ ${x.cards})`);
    await tap(t.page, "crm.deals.whose");
    await tap(t.page, "crm.whose.team");
    await sleep(3000);
    await snap(t.page, "owner-deals-tab-team");
    const txt2 = await body(t.page);
    const all = t.S.boards.filter((b) => b.owner === "all").at(-1);
    for (const x of all?.cols ?? []) note(t.S, `[ทั้งทีม] ${x.name}: คำตอบ ${x.count} ดีล ${baht(x.sumSatang)} (การ์ดในคำตอบ ${x.cards}) → จอ: ยอด ${txt2.includes(baht(x.sumSatang)) ? "พบ" : "ไม่พบ"} · ชื่อขั้น+จำนวน ${new RegExp(x.name + "\\s*\\|?\\s*" + x.count).test(txt2) ? "พบ" : "ไม่พบ"}`);
    note(t.S, "ข้อความแท็บเล็ตทั้งทีม: " + txt2.slice(0, 700));
    await t.page.close();
  },
  async "owner-create"(c) {
    const b = await getBoard("owner");
    const cn = b.columns.flatMap((x) => x.cards).map((k) => k.contactName).find(Boolean) ?? "";
    const term = cn.replace(/^คุณ/, "").slice(0, 3) || "a";
    const { page, S } = await open("owner-create", "owner");
    await to(page, "/crm/n/new-deal");
    await wait(page, "crm.new-deal.title");
    await tap(page, "crm.new-deal.customer");
    await wait(page, "crm.pick.search");
    await type(page, "crm.pick.search", term);
    await page.waitForSelector('[data-testid^="crm.pick.contact."]', { timeout: 20000 }).catch(() => note(S, "ค้นลูกค้า '" + term + "' ไม่พบรายการ"));
    await snap(page, "owner-newdeal-pick");
    const picks = await ids(page, "crm.pick.contact.");
    note(S, `ผลค้นลูกค้า ${picks.length} รายการ`);
    if (picks[0]) await tap(page, picks[0]);
    const name = "C3ทดสอบ " + new Date().toISOString().slice(11, 19);
    await type(page, "crm.new-deal.title", name);
    await type(page, "crm.new-deal.value", "1234");
    await snap(page, "owner-newdeal-filled");
    await tap(page, "crm.new-deal.save");
    await sleep(3500);
    await snap(page, "owner-newdeal-saved");
    note(S, "หลังบันทึก URL: " + page.url().replace(/sys=[^&]+/, "sys=…") + " · ข้อความ: " + (await body(page)).slice(0, 300));
    note(S, "สร้างแล้ว: " + JSON.stringify(created.deals));
    await page.close();
  },
  async "owner-drag"(c) {
    const id = created.deals.at(-1);
    const p = await pipe("owner");
    const { page, S } = await open("owner-drag", "owner");
    await to(page, "/crm/n");
    await page.waitForSelector(sel(`crm.deals.card.${id}`), { timeout: 30000 });
    await snap(page, "owner-drag-0-before");
    const box = await (await page.$(sel(`crm.deals.card.${id}`))).boundingBox();
    const tabBox = await (await page.$(sel("crm.deals.tab.1"))).boundingBox();
    const MODE = process.env.DRAG_MODE ?? "mouse";
    const sx = box.x + box.width / 2, sy = box.y + box.height / 2, ex = tabBox.x + tabBox.width / 2, ey = tabBox.y + tabBox.height / 2;
    const ts = page.touchscreen, m = page.mouse;
    note(S, "โหมดลาก: " + MODE);
    if (MODE === "touch") await ts.touchStart(sx, sy); else { await m.move(sx, sy); await m.down(); }
    await sleep(700);
    const mv = (x, y) => (MODE === "touch" ? ts.touchMove(x, y) : m.move(x, y));
    await mv(sx, sy - 20); await sleep(300);
    note(S, "lifted: " + (await has(page, "crm.deals.lifted")));
    for (let i = 1; i <= 30; i++) { await mv(sx + ((ex - sx) * i) / 30, sy - 20 + ((ey - sy + 20) * i) / 30); await sleep(25); }
    await sleep(900);
    await snap(page, "owner-drag-1-over");
    if (MODE === "touch") await ts.touchEnd(); else await m.up();
    await sleep(2500);
    await snap(page, "owner-drag-2-after");
    const d = await dealNow("owner", id);
    note(S, `หลังลากจริง: ขั้นของดีลบนเซิร์ฟเวอร์ = ${d?.stageId} (ขั้นที่ 1 = ${p.stages[1]?.id}, ขั้นที่ 0 = ${p.stages[0]?.id}) → ${d?.stageId === p.stages[1]?.id ? "ย้ายสำเร็จ" : "ไม่ได้ย้าย"}`);
    note(S, "ข้อความ: " + (await body(page)).slice(0, 300));
    await page.close();
  },
  async "owner-move"(c) {
    const id = created.deals.at(-1);
    const p = await pipe("owner");
    const kinds = p.stages.map((s) => s.kind);
    const lost = kinds.lastIndexOf("LOST");
    const { page, S } = await open("owner-move", "owner");
    note(S, "ขั้นของ pipeline: " + p.stages.map((s, i) => `${i}:${s.name}(${s.kind})`).join(" "));
    await to(page, `/crm/n/d/${id}`);
    await wait(page, "crm.deal.title");
    await snap(page, "owner-deal");
    note(S, "ข้อความจอดีล: " + (await body(page)).slice(0, 400));
    const d0 = await dealNow("owner", id);
    let cur = p.stages.findIndex((s) => s.id === d0?.stageId);
    const next = cur === 0 ? 1 : 0;
    await tap(page, `crm.deal.stage.${next}`);
    await sleep(1800);
    await snap(page, "owner-deal-moved");
    let d = await dealNow("owner", id);
    note(S, `แตะขั้น ${next}: เซิร์ฟเวอร์ขั้น = ${p.stages.findIndex((s) => s.id === d.stageId)} (คาด ${next})`);
    await tap(page, "crm.deal.undo");
    await sleep(2500);
    await snap(page, "owner-deal-undone");
    d = await dealNow("owner", id);
    note(S, `กดย้อนกลับ: เซิร์ฟเวอร์ขั้น = ${p.stages.findIndex((s) => s.id === d.stageId)} (คาด ${cur})`);
    await tap(page, `crm.deal.stage.${next}`);
    await sleep(2500);
    d = await dealNow("owner", id);
    note(S, `ย้ายอีกครั้ง: เซิร์ฟเวอร์ขั้น = ${p.stages.findIndex((s) => s.id === d.stageId)}`);
    // โน้ต
    await type(page, "crm.deal.note", "C3ทดสอบ โน้ตจากจอ");
    await tap(page, "crm.deal.note-send");
    await sleep(2500);
    await snap(page, "owner-deal-note");
    const acts = (await direct("owner", "GET", `/activities?dealId=${id}&take=50`)).body?.data?.items ?? [];
    note(S, `โน้ต: กิจกรรมของดีลบนเซิร์ฟเวอร์ ${acts.length} รายการ · มีโน้ตที่ส่ง = ${acts.some((a) => a.type === "NOTE" && /โน้ตจากจอ/.test(a.title ?? a.body ?? ""))}`);
    // งาน: สร้างผ่าน API ตรง แล้วติ๊กจากจอ
    const tk = await direct("owner", "POST", "/activities", { type: "TASK", title: "C3ทดสอบ งาน", dealId: id, dueAt: new Date(Date.now() + 86400e3).toISOString() });
    note(S, `สร้างงานทดสอบผ่าน API ตรง: ${tk.status} ${tk.body?.error?.code ?? ""}`);
    const tid = tk.body?.data?.activityId ?? tk.body?.data?.id ?? tk.body?.data?.activity?.id;
    await to(page, `/crm/n/d/${id}`);
    await wait(page, "crm.deal.title");
    await snap(page, "owner-deal-task-before");
    note(S, "งานที่จอ: " + (await ids(page, "crm.deal.task.")).join(" "));
    const tt = (await ids(page, "crm.deal.task."))[0];
    if (tt) { await tap(page, tt); await sleep(500); await snap(page, "owner-deal-task-ticked"); await sleep(6000); }
    const tasks = (await direct("owner", "GET", `/activities?dealId=${id}&take=50`)).body?.data?.items ?? [];
    note(S, `หลังติ๊กงาน: งานในเซิร์ฟเวอร์ ${JSON.stringify(tasks.filter((a) => a.type === "TASK").map((a) => ({ done: !!a.doneAt })))}`);
    // แพ้
    await tap(page, `crm.deal.stage.${lost}`);
    await wait(page, "crm.move.sheet").catch(() => {});
    await sleep(1500);
    await snap(page, "owner-lost-sheet");
    const rs = await ids(page, "crm.move.reason.");
    const srv = (await direct("owner", "GET", "/deals/lost-reasons")).body?.data?.items ?? [];
    note(S, `แผ่นเหตุผล: จอ ${rs.length} ข้อ · เซิร์ฟเวอร์ ${srv.length} ข้อ (${srv.map((x) => x.label).join(" / ")})`);
    note(S, "ข้อความแผ่น: " + (await body(page)).slice(0, 400));
    if (rs[0]) { await tap(page, rs[0]); await snap(page, "owner-lost-picked"); await tap(page, "crm.move.lost-save"); await sleep(3000); }
    await snap(page, "owner-deal-lost");
    d = await dealNow("owner", id);
    note(S, `หลังปิดแพ้: เซิร์ฟเวอร์ kind=${d?.kind ?? "?"} ขั้น=${p.stages.findIndex((s) => s.id === d?.stageId)}`);
    note(S, "ข้อความ: " + (await body(page)).slice(0, 300));
    await page.close();
  },
  async "owner-tab-panel"(c) {
    const { page, S } = await open("owner-tab-panel", "owner", { tab: true });
    await to(page, "/crm/n");
    await tap(page, "crm.deals.whose"); await tap(page, "crm.whose.team"); await sleep(2500);
    const card = (await ids(page, "crm.deals.card."))[0];
    await tap(page, card);
    await wait(page, "crm.deal.title"); await sleep(1200);
    await snap(page, "owner-tab-panel-open");
    note(S, "แผงเปิด: " + (await has(page, "crm.panel")));
    await page.mouse.click(60, 400); await sleep(1200);
    note(S, "คลิกม่านซ้าย (60,400) แล้วแผงยังอยู่ = " + (await has(page, "crm.deal.title")));
    await snap(page, "owner-tab-panel-after-dim");
    if (await has(page, "crm.deal.title")) { await tap(page, "crm.deal.back"); await sleep(1000); note(S, "กดปุ่ม ✕ แล้วแผงยังอยู่ = " + (await has(page, "crm.deal.title"))); }
    await page.close();
  },
  async thana(c) {
    const p = await pipe("thana");
    const b = await getBoard("thana");
    const { page, S } = await open("thana", "thana");
    await to(page, "/crm/n");
    await page.waitForSelector(PHONE_CARD, { timeout: 30000 }).catch(() => note(S, "thana ไม่พบการ์ดดีล"));
    await snap(page, "thana-deals");
    note(S, "ข้อความ: " + (await body(page)).slice(0, 400));
    const hasWhose = await has(page, "crm.deals.whose");
    note(S, "มีตัวเลือกของฉัน/ทั้งทีม = " + hasWhose);
    if (hasWhose) { await tap(page, "crm.deals.whose"); note(S, "ตัวเลือก: " + (await ids(page, "crm.whose.")).join(" ")); await snap(page, "thana-whose-sheet"); const tm = await has(page, "crm.whose.team"); if (tm) { await tap(page, "crm.whose.team"); await sleep(2500); await snap(page, "thana-deals-team"); } }
    // ดีลของตัวเอง (สร้างด้วยคำสั่งตรงด้วย token ของ thana) แล้วย้ายจากจอ
    const cn = b.columns.flatMap((x) => x.cards).map((k) => k.contactName).find(Boolean) ?? "";
    const sr = await direct("thana", "GET", `/contacts/search?q=${encodeURIComponent(cn.replace(/^คุณ/, "").slice(0, 3) || "a")}&take=5`);
    const cid = sr.body?.data?.items?.[0]?.id;
    note(S, `ค้นผู้ติดต่อด้วย token thana: ${sr.status} ${sr.body?.data?.items?.length ?? 0} รายการ`);
    const cr = await direct("thana", "POST", "/deals", { pipelineId: p.id, title: "C3ทดสอบ ธนา", contactId: cid });
    note(S, `สร้างดีลของ thana ด้วยคำสั่งตรง: ${cr.status} ${cr.body?.error?.code ?? ""}`);
    const id = cr.body?.data?.dealId;
    if (id) { created.deals.push(id); saveCreated(); }
    if (id) {
      await to(page, `/crm/n/d/${id}`);
      await wait(page, "crm.deal.title");
      await snap(page, "thana-deal-own");
      await tap(page, "crm.deal.stage.1");
      await sleep(2500);
      await snap(page, "thana-deal-own-moved");
      const d = await dealNow("thana", id);
      note(S, `thana ย้ายดีลตัวเอง → เซิร์ฟเวอร์ขั้น ${p.stages.findIndex((s) => s.id === d?.stageId)} (คาด 1)`);
    }
    // ดีลที่ปิดแล้ว (ของ seed · อ่านอย่างเดียว ไม่แก้)
    const closed = b.columns.filter((x) => x.kind !== "OPEN").flatMap((x) => x.cards.map((k) => ({ id: k.id, kind: x.kind }))).find(Boolean);
    note(S, "ดีลปิดแล้วที่ thana เห็น: " + (closed ? closed.kind : "ไม่มี"));
    if (closed) {
      const before = await dealNow("thana", closed.id);
      await to(page, `/crm/n/d/${closed.id}`);
      await wait(page, "crm.deal.title");
      await snap(page, "thana-deal-closed");
      const reqs0 = S.reqs.length;
      await tap(page, "crm.deal.stage.0");
      await sleep(2500);
      await snap(page, "thana-deal-closed-tap");
      const after = await dealNow("thana", closed.id);
      note(S, `แตะขั้นแรกของดีลปิดแล้ว: คำขอใหม่ ${JSON.stringify(S.reqs.slice(reqs0).map((r) => `${r.m} ${r.p} ${r.status}${r.code ? " " + r.code : ""}`))} · ขั้นไม่เปลี่ยน = ${before?.stageId === after?.stageId} · ข้อความ ${(await body(page)).slice(0, 250)}`);
      // ขั้นอื่นที่ไม่ใช่ปิด
      await tap(page, "crm.deal.stage.1");
      await sleep(2500);
      const a2 = await dealNow("thana", closed.id);
      note(S, `แตะขั้นที่ 1: คำขอใหม่ ${JSON.stringify(S.reqs.slice(reqs0).map((r) => `${r.m} ${r.p.slice(0, 40)} ${r.status}${r.code ? " " + r.code : ""}`))} · ขั้นไม่เปลี่ยน = ${before?.stageId === a2?.stageId}`);
      await snap(page, "thana-deal-closed-tap2");
    }
    await page.close();
  },
};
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
