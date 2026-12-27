// จอ C5 ส่วน ก กับเซิร์ฟเวอร์จริงบนฐาน QC (Expo web จาก export-web.sh + chromium) — ต่อยอดจาก live-crm-c4.mjs
//   คำขอ /api/mobile/* ทุกตัวส่งต่อไปเซิร์ฟเวอร์จริง (LIVE_API) · แก้คำตอบจุดเดียว: เบอร์ปลอมของผู้ใช้ใน /me · `drop` = เซิร์ฟเวอร์ทำแล้วตัดคำตอบทิ้ง
//   ร้านชั่วคราวของตัวเอง: ctx = <LIVE_TMP>/ctx.json (ไม่พิมพ์ token) · ใช้: node live-crm-c5.mjs setup,search,lines,quote,timeline,ops,states · ผล → c5-shots/live-c5.json
import puppeteer from "/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { patchDist } from "./r3-flows.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)), OUT = resolve(process.env.QC_OUT ?? join(HERE, "../c5-shots"));
const TMP = process.env.LIVE_TMP ?? "/tmp/crm-c5/live", DIST = resolve(process.env.QC_DIST ?? "/tmp/crm-c5/dist"), API = process.env.LIVE_API ?? "http://127.0.0.1:3272", PORT = Number(process.env.QC_PORT ?? 4798);
const CTX = JSON.parse(readFileSync(join(TMP, "ctx.json"), "utf8")), IDSF = join(TMP, "ids.json"), LOG = join(OUT, "live-c5.json");
const IDS = existsSync(IDSF) ? JSON.parse(readFileSync(IDSF, "utf8")) : {}; const saveIds = () => writeFileSync(IDSF, JSON.stringify(IDS));
patchDist(DIST);
const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".ttf": "font/ttf", ".otf": "font/otf", ".woff2": "font/woff2" };
const server = await new Promise((ok) => { const s = createServer((req, res) => { const u = new URL(req.url, "http://x"); let f = join(DIST, decodeURIComponent(u.pathname)); if (!f.startsWith(DIST) || !existsSync(f) || statSync(f).isDirectory()) f = join(DIST, "index.html"); res.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream" }); res.end(readFileSync(f)); }); s.listen(PORT, "127.0.0.1", () => ok(s)); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), sel = (id) => `[data-testid="${id}"]`, eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const browser = await puppeteer.launch({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none", "--hide-scrollbars", `--user-data-dir=${TMP}/chr-${process.pid}`] });
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS" };
const direct = async (role, method, path, body) => { const r = await fetch(`${API}/api/mobile/v1/crm${path}`, { method, headers: { authorization: `Bearer ${CTX.tokens[role]}`, "x-tenant-id": CTX.tenantId, "x-shark-system": CTX.systemId, "content-type": "application/json", ...(method === "GET" ? {} : { "idempotency-key": `c5live-${Date.now()}-${Math.random().toString(36).slice(2)}` }) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => null) }; };
const must = async (...a) => { const r = await direct(...a); if (r.status >= 300) throw new Error(`${a[1]} ${a[2]} → ${r.status} ${r.body?.error?.code} ${r.body?.error?.message_th}`); return r.body.data; };
const deal = (id, role = "owner") => must(role, "GET", `/deals/${id}`);
const log = existsSync(LOG) ? JSON.parse(readFileSync(LOG, "utf8")) : {};
const hideId = (s) => s.replace(/c[a-z0-9]{24}/g, "<id>");

async function open(scene, role, path, ready, o = {}) {
  const page = await browser.newPage(), S = (log[scene] = { role, checks: [], reqs: [], errors: [] });
  await page.setViewport({ width: o.w ?? 390, height: o.h ?? 844, deviceScaleFactor: o.w > 700 ? 1.5 : 2 }); await page.emulateTimezone("Asia/Bangkok"); await page.setRequestInterception(true);
  const rules = [];
  page.on("request", async (req) => {
    const u = new URL(req.url()); if (u.host !== "shark.in.th") return void req.continue();
    if (req.method() === "OPTIONS") return void req.respond({ status: 204, headers: cors, body: "" });
    const m = req.method(), r = u.pathname.replace("/api/mobile/v1/crm", ""), rule = rules.find((z) => z.re.test(`${m} ${r}`) && z.n > 0); if (rule) rule.n--;
    const hs = Object.fromEntries(Object.entries(req.headers()).filter(([k]) => ["authorization", "content-type", "x-tenant-id", "x-shark-system", "idempotency-key", "accept-language"].includes(k)));
    try {
      const res = await fetch(`${API}${u.pathname}${u.search}`, { method: m, headers: hs, body: m === "GET" ? undefined : req.postData() }); let text = await res.text();
      let j = null; try { j = JSON.parse(text); } catch {}
      if (u.pathname === "/api/mobile/me" && j?.user && !j.user.phone) { j.user.phone = "0800000000"; text = JSON.stringify(j); }
      if (/\/v1\/crm/.test(u.pathname)) S.reqs.push({ r: hideId(`${m} ${r}${decodeURIComponent(u.search)}`), st: res.status, ...(j?.error ? { code: j.error.code } : {}), ...(m === "GET" ? {} : { body: JSON.parse(hideId(req.postData() ?? "null")), key: hs["idempotency-key"]?.slice(-6), ...(rule ? { ทิ้งคำตอบ: true } : {}) }) });
      if (rule) return void req.abort("connectionreset").catch(() => {});
      void req.respond({ status: res.status, headers: { ...cors, "content-type": res.headers.get("content-type") ?? "application/json" }, body: text }).catch(() => {});
    } catch (e) { S.errors.push(String(e.message).slice(0, 100)); void req.abort().catch(() => {}); }
  });
  await page.evaluateOnNewDocument((tok, t) => { localStorage.clear(); localStorage.setItem("shark_theme", "light"); localStorage.setItem("shark_token", tok); localStorage.setItem("shark_tenant", t); localStorage.setItem("shark_lang", "th"); window.open = () => null; }, CTX.tokens[role], CTX.tenantId);
  page.on("pageerror", (e) => S.errors.push(String(e.message).slice(0, 200)));
  console.log(`== ${scene}`);
  const h = {
    page, S, rules, ck: (what, pass, ev = null) => { S.checks.push({ what, pass: !!pass, ev: ev === null ? null : JSON.parse(hideId(JSON.stringify(ev))) }); console.log(`   ${pass ? "✓" : "✗"} ${what}${ev === null ? "" : " · " + hideId(JSON.stringify(ev)).slice(0, 420)}`); },
    has: async (id) => !!(await page.$(sel(id))), wait: (id, t = 30000) => page.waitForSelector(sel(id), { timeout: t }).catch(() => { throw new Error(`ไม่พบ ${hideId(id)}`); }), gone: (id, t = 30000) => page.waitForFunction((s) => !document.querySelector(s), { timeout: t }, sel(id)).then(() => true, () => false),
    text: (id) => page.evaluate((s) => document.querySelector(s)?.innerText?.replace(/\n+/g, " | ") ?? null, sel(id)), off: (id) => page.evaluate((s) => { const e = document.querySelector(s); return e && (e.getAttribute("aria-disabled") === "true" || e.disabled === true); }, sel(id)),
    tap: async (id, ms = 700) => { await h.wait(id); await page.$eval(sel(id), (e) => e.scrollIntoView({ block: "nearest" })); await page.click(sel(id)); await sleep(ms); },
    type: async (id, v) => { await h.wait(id); await page.click(sel(id)); await page.keyboard.down("Control"); await page.keyboard.press("KeyA"); await page.keyboard.up("Control"); await page.keyboard.press("Backspace"); await page.type(sel(id), v); await sleep(250); },
    fire: (id, n) => page.evaluate((s, k) => { const e = document.querySelector(s); for (let i = 0; i < k; i++) e.click(); }, sel(id), n),
    ids: (p) => page.evaluate((x) => [...new Set([...document.querySelectorAll(`[data-testid^="${x}"]`)].map((e) => e.getAttribute("data-testid")))], p),
    shot: async (n) => { await sleep(500); await page.screenshot({ path: join(OUT, `live-${n}.png`) }); }, writes: () => S.reqs.filter((x) => !x.r.startsWith("GET")), url: () => hideId(page.url().replace(/^http:\/\/[^/]+/, "")),
    settle: async (re, n = 1, ms = 25000) => { const t = Date.now(); while (Date.now() - t < ms && S.reqs.filter((x) => re.test(x.r)).length < n) await sleep(150); await sleep(1500); },
    go: async (p2, rd) => { await page.goto(`http://127.0.0.1:${PORT}${p2}${p2.includes("?") ? "&" : "?"}sys=${CTX.systemId}`, { waitUntil: "domcontentloaded" }); await sleep(600); await h.gone("launch-overlay"); await h.wait(rd, 40000); await sleep(1000); },
    menu: async (k) => { await h.tap("crm.deal.menu"); await h.tap(`crm.deal.menu.${k}`); await h.gone(`crm.deal.${k}.checking`); await sleep(400); },
  };
  await h.go(path, ready); return h;
}

const SC = {
  async setup() {
    const mk = async (role, first, phone, email) => (await must(role, "POST", "/contacts", { firstName: first, phone, email })).contactId;
    IDS.c1 = await mk("owner", "C5ทดสอบมานพ", "0811112222", "c5-manop@qc.invalid"); IDS.c2 = await mk("staff", "C5ทดสอบเจน", "0833334444", "c5-jane@qc.invalid");
    IDS.co = (await must("owner", "POST", "/companies", { name: "C5ทดสอบ อันดามัน ทัวร์" })).companyId;
    const [p1] = CTX.pipes, D = async (k, role, title, contactId, value) => { IDS[k] = (await must(role, "POST", "/deals", { pipelineId: p1.id, title: `C5ทดสอบ ${title}`, contactId, valueSatang: value })).dealId; };
    await D("dq", "owner", "ทริปออกใบ", IDS.c1, 100000); await D("de", "owner", "ทริปแก้ไข", IDS.c1, 5000000); await D("dt", "owner", "ทริปแถบเวลา", IDS.c1, 100000); await D("dx", "owner", "ทริปลบ", IDS.c1, 100000); await D("ds", "staff", "ทริปของพนักงาน", IDS.c2, 200000);
    for (let i = 0; i < 65; i++) await must("owner", "POST", "/activities", { type: "NOTE", title: `C5ทดสอบ โน้ต ${i}`, body: `C5ทดสอบ โน้ต ${i}`, dealId: IDS.dt });
    saveIds(); console.log("สร้างแล้ว ลูกค้า 2 · บริษัท 1 · ดีล 5 · โน้ต 65");
  },
  async search() {
    const h = await open("search", "owner", "/crm/n/search", "crm.search.start"); await h.type("crm.search.input", "C5ทดสอบ"); await h.wait("crm.search.scroll"); await sleep(800);
    const srv = await must("owner", "GET", `/search?q=${encodeURIComponent("C5ทดสอบ")}&take=10`); h.ck("จำนวนแถวต่อกลุ่ม = คำตอบเซิร์ฟเวอร์", (await h.ids("crm.search.contact.")).length === srv.contacts.length && (await h.ids("crm.search.deal.")).length === srv.deals.length && (await h.ids("crm.search.company.")).length === srv.companies.length, [srv.contacts.length, srv.deals.length, srv.companies.length]); h.ck("พิมพ์เร็ว 7 ตัว = คำขอไม่เกิน 2", h.S.reqs.filter((x) => /search/.test(x.r)).length <= 2, h.S.reqs.map((x) => x.r)); await h.shot("search");
    await h.type("crm.search.input", "0811112222"); await sleep(2500); h.ck("เจ้าของค้นด้วยเบอร์ได้ แต่จอไม่บอกว่าเจอเพราะเบอร์", (await h.has(`crm.search.contact.${IDS.c1}`)) && !/0811112222|เบอร์/.test(await h.text("crm.search.scroll")), await h.text("crm.search.scroll"));
    await h.tap(`crm.search.contact.${IDS.c1}`, 2500); h.ck("แตะ → จอลูกค้า", await h.has("crm.contact.name"), h.url()); await h.page.close();
  },
  /** ก่อนรัน: mask.mts on (ร้านตั้งเบอร์/อีเมลเป็นข้อมูลอ่อนไหว) */
  async "search-staff"() {
    const h = await open("search-staff", "staff", "/crm/n/search", "crm.search.start"); await h.type("crm.search.input", "C5ทดสอบ"); await h.wait("crm.search.scroll"); await sleep(800); const html = await h.page.evaluate(() => document.querySelector('[data-testid="crm.search"]').outerHTML);
    h.ck("พนักงานเห็นเฉพาะลูกค้า/ดีลของตัวเอง", !html.includes(IDS.c1) && !html.includes(IDS.dq) && html.includes(IDS.c2) && html.includes(IDS.ds), await h.text("crm.search.scroll")); h.ck("ไม่มีเบอร์/อีเมลในผล", !/0833334444|x{5,}\d|@qc/.test(html)); await h.shot("search-staff");
    await h.type("crm.search.input", "0833334444"); await sleep(2500); h.ck("ค้นด้วยเบอร์ของลูกค้าตัวเอง (ปิดเบอร์อยู่) = ไม่พบ ข้อความทั่วไป", await h.has("crm.search.empty"), await h.text("crm.search.empty"));
    await h.type("crm.search.input", "C5ทดสอบเจน"); await h.wait(`crm.search.call.${IDS.c2}`); await sleep(500); await h.tap(`crm.search.call.${IDS.c2}`, 2500); h.ck("กดโทร = ข้อความตามสิทธิ์ ไม่โชว์เบอร์", !!(await h.text("crm.search.error")) && !/444/.test(await h.text("crm.search")), await h.text("crm.search.error")); await h.shot("search-staff-call"); await h.page.close();
  },
  async lines() {
    const id = IDS.dq, h = await open("lines", "owner", `/crm/n/lines?dealId=${id}`, "crm.deal-lines.scroll"); const add = async (n, q, p, off) => { if (!(await h.has("crm.deal.item.name"))) await h.tap("crm.deal.items.add"); await h.type("crm.deal.item.name", n); await h.type("crm.deal.item.qty", q); await h.type("crm.deal.item.price", p); if (off) { await h.tap("crm.deal.item.more"); await h.type("crm.deal.item.off", off); } await h.tap("crm.deal.item.use"); };
    const start = async () => { await h.tap("crm.deal-lines.edit"); await h.gone("crm.deal.items.checking"); await sleep(500); }, puts = () => h.writes().filter((x) => /lines/.test(x.r));
    await start(); await add("C5ทดสอบ ทริป", "2", "1,250.50"); await add("C5ทดสอบ แถม", "1", "0"); await add("C5ทดสอบ เรือ", "1.5", "999.99", "10"); await h.type("crm.deal.items.end-off", "5"); await h.shot("lines-sheet"); await h.tap("crm.deal.items.save"); await h.settle(/^PUT .*lines/); await h.gone("crm.deal.lines-sheet");
    let d = await deal(id); h.ck("เพิ่ม 3 แถว: เซิร์ฟเวอร์รับ 200 เก็บสตางค์ถูก", puts().length === 1 && puts()[0].st === 200 && eq(d.lines.map((x) => [x.qty, x.unitPriceSatang, x.discountBp]), [[2, 125050, 0], [1, 0, 0], [1.5, 99999, 1000]]) && d.deal.discountBp === 500, puts()[0]);
    const m = (n) => "฿" + (n / 100).toLocaleString("en-US", n % 100 ? { minimumFractionDigits: 2 } : {}); const same = async () => { d = await deal(id); return { ตรง: (await h.text("crm.deal-lines.total")).includes(m(d.deal.valueSatang)) && (!d.discountSatang || ((await h.text("crm.deal-lines.discount")).includes(m(d.discountSatang)) && (await h.text("crm.deal-lines.subtotal")).includes(m(d.subtotalSatang)))) && (await h.ids("crm.deal-lines.item.")).length === d.lines.length, จอ: [await h.text("crm.deal-lines.subtotal"), await h.text("crm.deal-lines.discount"), await h.text("crm.deal-lines.total")], เซิร์ฟเวอร์: [d.subtotalSatang, d.discountSatang, d.deal.valueSatang] }; };
    let v = await same(); h.ck("ยอดบนจอ = คำตอบเซิร์ฟเวอร์", v.ตรง, v); await h.shot("lines");
    await start(); await h.tap("crm.deal.items.row.2"); await h.tap("crm.deal.item.remove"); await h.tap("crm.deal.items.row.0"); await h.type("crm.deal.item.price", "20000000"); await h.type("crm.deal.item.qty", "1"); await h.tap("crm.deal.item.use"); await h.type("crm.deal.items.end-off", ""); await h.tap("crm.deal.items.save"); await h.settle(/^PUT .*lines/, 2); v = await same(); h.ck("แก้ + ลบแถว + ราคา 20 ล้าน: จอตรงเซิร์ฟเวอร์", v.ตรง && d.lines.length === 2 && d.lines[0].unitPriceSatang === 2000000000, { ...v, ส่ง: puts().at(-1), ข้อความ: await h.text("crm.deal.items.error") });
    if (await h.has("crm.deal.lines-sheet")) { await h.shot("lines-big"); await h.page.evaluate(() => document.querySelector('[data-testid="crm.deal.lines-sheet-dim"]').click()); await sleep(600); }
    h.rules.push({ re: /^PUT .*lines/, n: 9 }); await h.gone("crm.deal-lines.toast", 9000); await start(); await h.tap("crm.deal.items.row.0"); await h.type("crm.deal.item.price", "1500"); await h.type("crm.deal.item.qty", "1"); await h.tap("crm.deal.item.use"); await add("C5ทดสอบ ไม่ซ้ำ", "1", "100"); await h.tap("crm.deal.items.save"); await sleep(7000); const n = puts().length, e = await h.text("crm.deal.items.error"); await h.shot("lines-unsure"); h.rules.length = 0; await h.tap("crm.deal.items.save", 4000); d = await deal(id);
    h.ck("คำตอบหาย → กดบันทึกอีก: ไม่มีแถวซ้ำ ไม่ส่ง PUT เพิ่ม แผ่นปิด", d.lines.filter((x) => x.name === "C5ทดสอบ ไม่ซ้ำ").length === 1 && d.lines.length === 3 && puts().length === n && !(await h.has("crm.deal.lines-sheet")), { ข้อความ: e, แถว: d.lines.length, PUT: puts().map((x) => [x.key, x.st]) }); v = await same(); h.ck("ยอดบนจอตรงเซิร์ฟเวอร์หลังจบ", v.ตรง, v); await h.page.close();
  },
  /** ออกใบเสนอราคาจริงหนึ่งใบ: กดรัว + คำตอบแรกหาย (แอปส่งซ้ำเอง) */
  async quote() {
    const id = IDS.dq; if ((await deal(id)).docs.length) throw new Error("ดีลนี้มีเอกสารแล้ว ไม่ออกซ้ำ"); const h = await open("quote", "owner", `/crm/n/lines?dealId=${id}`, "crm.deal-lines.scroll");
    await h.tap("crm.deal-lines.issue.quote"); await h.gone("crm.deal.quote.checking"); await sleep(400); await h.shot("quote-sheet"); h.rules.push({ re: /^POST .*quotation/, n: 1 }); await h.fire("crm.deal.quote.save", 5); await h.settle(/^POST .*quotation/, 2); await h.gone("crm.deal.quote-sheet"); const posts = h.writes().filter((x) => /quotation/.test(x.r)), d = await deal(id);
    h.ck("กดรัว 5 + คำตอบแรกหาย: ทุกคำขอรหัสเดียวกัน", posts.length === 2 && new Set(posts.map((x) => x.key)).size === 1, posts); h.ck("เซิร์ฟเวอร์มีใบเสนอราคาใบเดียว", d.docs.filter((x) => x.docType === "QUOTATION").length === 1 && d.docs.length === 1, d.docs.map((x) => ({ เลข: x.docNo, ชนิด: x.docType, สถานะ: x.status, ยอด: x.grandTotal }))); IDS.quote = d.docs[0]?.id; saveIds();
    h.ck("จอขึ้นเอกสาร + ปุ่มถัดไป = ใบแจ้งหนี้ (ไม่กด)", (await h.has("crm.deal-lines.doc.0")) && (await h.has("crm.deal-lines.issue.invoice")), { แถบ: await h.text("crm.deal-lines.toast"), เอกสาร: await h.text("crm.deal-lines.doc.0"), มูลค่าดีล: d.deal.valueSatang }); await h.shot("quote-done"); await h.go(`/crm/n/d/${id}`, "crm.deal.title"); await h.tap("crm.deal.menu"); h.ck("เมนูดีลหลังออกใบ: ไม่มีออกใบเสนอราคา/ลบ", !(await h.has("crm.deal.menu.quote")) && !(await h.has("crm.deal.menu.delete")), await h.ids("crm.deal.menu.")); await h.page.close();
  },
  async timeline() {
    const h = await open("timeline", "owner", `/crm/n/timeline?dealId=${IDS.dt}`, "crm.timeline.list"), ids = () => h.ids("crm.timeline.act."), order = []; const take = (l) => l.forEach((x) => { const k = x.replace("crm.timeline.act.", ""); if (!order.includes(k)) order.push(k); }); take(await ids()); await h.shot("timeline");
    for (let i = 0; i < 40; i++) { await h.page.evaluate(() => { document.querySelector('[data-testid="crm.timeline.list"]').scrollTop += 450; }); await sleep(420); take(await ids()); }
    const srv = []; for (let c = ""; c !== null; ) { const r = await must("owner", "GET", `/activities?dealId=${IDS.dt}&take=100${c ? `&cursor=${c}` : ""}`); srv.push(...r.items.map((x) => x.id)); c = r.nextCursor; }
    h.ck("เลื่อนจนสุด: ลำดับและจำนวนตรงเซิร์ฟเวอร์ ไม่ซ้ำ ไม่ข้าม", eq(order, srv), { จอ: order.length, เซิร์ฟเวอร์: srv.length, คำขอ: h.S.reqs.filter((x) => /activities\?dealId=.*take=30/.test(x.r)).length }); h.ck("มีแถวเปิดดีลท้ายสุด", (await h.ids("crm.timeline.move.")).length === 1, await h.text((await h.ids("crm.timeline.move."))[0] ?? "x"));
    await h.page.evaluate(() => { document.querySelector('[data-testid="crm.timeline.list"]').scrollTop = 0; }); await h.type("crm.deal.note", "C5ทดสอบ โน้ตจากจอ"); await h.tap("crm.deal.note-send", 500); await h.settle(/^POST \/activities/); h.ck("จดโน้ตจากแถบเวลา ขึ้นบนสุด", /โน้ตจากจอ/.test(await h.text("crm.timeline.list")), h.writes().map((x) => [x.r, x.st])); await h.page.close();
  },
  async ops() {
    const id = IDS.de, h = await open("ops", "owner", `/crm/n/d/${id}`, "crm.deal.title"), [p1, p2] = CTX.pipes; const last = () => h.writes().at(-1);
    await h.menu("edit"); await h.type("crm.deal.edit.value", "1,250.50"); await h.tap("crm.deal.edit.save"); await h.settle(/^PATCH/); let d = await deal(id); h.ck("แก้มูลค่า 1,250.50 → 125050 จอเปลี่ยน", d.deal.valueSatang === 125050 && /1,250\.5/.test(await h.text("crm.deal.value")), [last(), await h.text("crm.deal.value")]);
    await h.menu("forecast"); await h.shot("forecast"); await h.tap("crm.deal.forecast.COMMIT"); await h.settle(/^PATCH/, 2); d = await deal(id); h.ck("ความมั่นใจ = COMMIT", d.deal.forecastCategory === "COMMIT", last());
    await h.menu("pipeline"); await h.wait(`crm.deal.pipeline.${p2.id}`); h.ck("ไม่มีสายปัจจุบันในตัวเลือก", !(await h.has(`crm.deal.pipeline.${p1.id}`))); await h.tap(`crm.deal.pipeline.${p2.id}`); await h.shot("pipeline"); await h.tap("crm.deal.pipeline.save"); await h.settle(/^PUT .*pipeline/); d = await deal(id); h.ck("ย้ายสายงาน: อยู่ขั้นแรกของสายใหม่ จอตรง", d.pipeline.id === p2.id && d.deal.stageId === p2.stages[0].id && /นัดสำรวจ/.test(await h.text("crm.deal.stage.0")), last());
    await h.menu("owner"); await h.tap(`crm.deal.owner.${CTX.users.staff.id}`); await h.settle(/^PUT .*owner/); d = await deal(id); h.ck("เปลี่ยนผู้ดูแล → พนักงาน (เจ้าของร้านยังเห็น) จอเปลี่ยน", d.deal.ownerUserId === CTX.users.staff.id && /พนักงาน/.test(await h.text("crm.deal.owner")), last());
    await must("owner", "PUT", `/deals/${id}/stage`, { stageId: p2.stages.find((x) => x.kind === "WON").id }); await h.go(`/crm/n/d/${id}`, "crm.deal.reopen"); await h.shot("won"); h.rules.push({ re: /reopen/, n: 1 }); const n0 = h.writes().length; await h.tap("crm.deal.reopen"); await h.gone("crm.deal.reopen.checking"); await h.type("crm.deal.reopen.reason", "C5ทดสอบ เปิดต่อ"); await h.tap("crm.deal.reopen.next"); h.ck("หน้าแรก/ต่อไป ยังไม่ส่ง", h.writes().length === n0); await h.shot("reopen-confirm"); await h.fire("crm.deal.reopen.confirm", 3); await h.settle(/reopen/, 2); d = await deal(id); const rs = h.writes().slice(n0); h.ck("เปิดอีกครั้ง (คำตอบแรกหาย): รหัสเดียว · ดีลเปิด · จอเปลี่ยน", d.stages.find((x) => x.id === d.deal.stageId).kind === "OPEN" && new Set(rs.map((x) => x.key)).size === 1 && !(await h.has("crm.deal.closed")), rs);
    await h.page.close();
    const x = await open("ops-delete", "owner", "/crm/n/deals", `crm.deals.card.${IDS.dx}`); await x.tap(`crm.deals.card.${IDS.dx}`, 2500); await x.menu("delete"); await x.type("crm.deal.delete.reason", "C5ทดสอบ ลบ"); await x.tap("crm.deal.delete.next"); x.ck("ยังไม่ส่งก่อนยืนยัน", x.writes().length === 0); await x.shot("delete-confirm"); await x.fire("crm.deal.delete.confirm", 3); await x.settle(/^DELETE/); const g = await direct("owner", "GET", `/deals/${IDS.dx}`);
    x.ck("ลบแล้ว: เซิร์ฟเวอร์ 404 · กลับจอดีล การ์ดหาย แถบบอก", g.status === 404 && x.writes().length === 1 && !(await x.has(`crm.deals.card.${IDS.dx}`)), { ส่ง: x.writes(), แถบ: (await x.text("crm.deals.toast")) ?? (await x.text("crm.deals.error")), url: x.url() }); await x.shot("deleted"); await x.page.close();
  },
  /** พนักงานเปิดแถบเวลาของลูกค้าที่มองไม่เห็น · พนักงานโอนดีลของตัวเองให้คนอื่น */
  async more() {
    const a = await open("state-timeline-contact-staff", "staff", `/crm/n/timeline?contactId=${IDS.c1}`, "crm.timeline"); await sleep(1500); a.ck("ลูกค้าที่มองไม่เห็น: ไม่รั่ว และบอกว่าไม่พบ/ไม่มีสิทธิ์", !/C5ทดสอบ/.test(await a.text("crm.timeline")) && (await a.has("crm.timeline.load-error-back")), { จอ: await a.text("crm.timeline"), คำขอ: a.S.reqs }); await a.page.close();
    const h = await open("staff-give-away", "staff", "/crm/n/deals", `crm.deals.card.${IDS.ds}`); await h.tap(`crm.deals.card.${IDS.ds}`, 2500); await h.menu("owner"); await h.shot("staff-owner"); await h.tap(`crm.deal.owner.${CTX.users.owner.id}`, 5000); h.ck("พนักงานโอนดีลให้เจ้าของ: ผลชัด (403 ในแผ่น หรือออกจากจอเมื่อมองไม่เห็นแล้ว)", !!((await h.text("crm.deal.owner.error")) || !(await h.has("crm.deal.title"))), { ส่ง: h.writes(), ข้อความ: await h.text("crm.deal.owner.error"), แถบ: (await h.text("crm.deals.toast")) ?? (await h.text("crm.deals.error")), url: h.url() }); await h.page.close();
  },
  async states() {
    for (const [k, p, id] of [["lines", `/crm/n/lines?dealId=${IDS.dq}`, "crm.deal-lines"], ["timeline", `/crm/n/timeline?dealId=${IDS.dq}`, "crm.timeline"], ["deal", `/crm/n/d/${IDS.dq}`, "crm.deal"], ["contact", `/crm/n/c/${IDS.c1}`, "crm.contact"]]) for (const role of ["staff", "nocrm"]) {
      const s = `state-${k}-${role}`; let h; try { h = await open(s, role, p, k === "timeline" && role === "staff" ? "crm.timeline" : `${id}.load-error`); } catch (e) { (log[s].checks ??= []).push({ what: "เห็นจอผิดพลาด", pass: false, ev: String(e.message) }); console.log(`   ✗ ${e.message}`); continue; }
      const all = await h.text(k === "timeline" ? "crm.timeline" : id); h.ck(`${role === "staff" ? "พนักงานเปิดของเจ้าของ" : "คนไม่มีสิทธิ์ CRM"}: ไม่รั่วชื่อ/ยอด มีปุ่มกลับ`, !/C5ทดสอบ/.test(all ?? "") && (await h.has(`${id}.load-error-back`)), { จอ: all, สถานะ: [...new Set(h.S.reqs.map((x) => `${x.st} ${x.code ?? ""}`))] }); await h.shot(s); await h.page.close();
    }
    const h = await open("staff-menu", "staff", `/crm/n/d/${IDS.ds}`, "crm.deal.title"); await h.tap("crm.deal.menu"); h.ck("พนักงาน: ไม่มีเปิดอีกครั้ง/ย้ายสายงาน", !(await h.has("crm.deal.menu.pipeline")) && !(await h.has("crm.deal.menu.reopen")), (await h.ids("crm.deal.menu.")).join(" ")); await h.shot("staff-menu"); await h.tap("crm.deal.menu.delete"); await h.gone("crm.deal.delete.checking"); await h.type("crm.deal.delete.reason", "C5ทดสอบ ลอง"); await h.tap("crm.deal.delete.next"); await h.tap("crm.deal.delete.confirm"); await h.settle(/^DELETE/); h.ck("พนักงานลบ (ไม่มีสิทธิ์) = 403 ข้อความในแผ่น ดีลยังอยู่", (await direct("staff", "GET", `/deals/${IDS.ds}`)).status === 200 && !!(await h.text("crm.deal.delete.error")), [h.writes(), await h.text("crm.deal.delete.error")]); await h.shot("staff-delete-403"); await h.page.close();
  },
};
try { for (const k of (process.argv[2] ?? "").split(",").filter(Boolean)) { try { await SC[k](); } catch (e) { console.log(`   ✗ ฉาก ${k} ล้ม: ${hideId(String(e.message))}`); (log[k] ??= { checks: [] }).checks.push({ what: "ฉากจบโดยไม่ล้ม", pass: false, ev: hideId(String(e.message)) }); } } } finally { writeFileSync(LOG, JSON.stringify(log, null, 1)); await browser.close(); server.close(); }
const all = Object.entries(log).flatMap(([s, x]) => x.checks.map((c) => ({ s, ...c }))); console.log(`สด: ${all.length} ข้อ · ล้ม ${all.filter((c) => !c.pass).length}`);
