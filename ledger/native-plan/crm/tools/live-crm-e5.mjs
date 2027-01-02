// จอลบข้อมูลส่วนบุคคล (D-E5) กับเซิร์ฟเวอร์จริงของสาขาเดียวกันบนฐาน QC — ต่อยอดจาก live-crm-c5b.mjs · เรียกผ่าน live-crm-e5-run.mjs เท่านั้น
//   คำขอ /api/mobile/* ทุกตัวส่งต่อไปเซิร์ฟเวอร์จริง · แก้คำตอบจุดเดียว: เบอร์ปลอมของผู้ใช้ใน /me · `mutate` = แก้เนื้อคำขอก่อนส่ง (ทำ 422 จริงที่ปุ่มของจอไม่ยอมให้ส่ง) จดไว้ในผล
import puppeteer from "/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";
import { createServer } from "node:http";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { patchDist } from "./r3-flows.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)), WT = resolve(HERE, "../../../.."), OUT = resolve(HERE, "../d-erase-shots"), TMP = process.env.LIVE_TMP ?? "/tmp/crm-e5live", DIST = resolve(process.env.QC_DIST ?? join(TMP, "dist")), API = process.env.LIVE_API, PORT = 4797;
const CTX = JSON.parse(readFileSync(join(TMP, "ctx.json"), "utf8")), LOG = join(OUT, "live-e5.json"), log = {};
patchDist(DIST);
const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".ttf": "font/ttf", ".otf": "font/otf", ".woff2": "font/woff2" };
const server = await new Promise((ok) => { const s = createServer((req, res) => { const u = new URL(req.url, "http://x"); let f = join(DIST, decodeURIComponent(u.pathname)); if (!f.startsWith(DIST) || !existsSync(f) || statSync(f).isDirectory()) f = join(DIST, "index.html"); res.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream" }); res.end(readFileSync(f)); }); s.listen(PORT, "127.0.0.1", () => ok(s)); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), sel = (id) => `[data-testid="${id}"]`, eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const browser = await puppeteer.launch({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none", "--hide-scrollbars", `--user-data-dir=${TMP}/chr-${process.pid}`] });
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS" };
const hide = (s) => String(s).replace(/\bc[a-z0-9]{24}\b/g, "<id>"), clean = (x) => (x === undefined ? null : JSON.parse(hide(JSON.stringify(x))));
const direct = async (role, method, path, body) => { const r = await fetch(`${API}/api/mobile/v1/crm${path}`, { method, headers: { authorization: `Bearer ${CTX.tokens[role]}`, "x-tenant-id": CTX.tenantId, "x-shark-system": CTX.systemId, "content-type": "application/json", ...(method === "GET" ? {} : { "idempotency-key": `e5live-${Date.now()}-${Math.random().toString(36).slice(2)}` }) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => null) }; };
const must = async (...a) => { const r = await direct(...a); if (r.status >= 300) throw new Error(`${a[1]} ${a[2]} → ${r.status} ${r.body?.error?.code} ${r.body?.error?.message_th}`); return r.body.data; };
const sql = (...a) => JSON.parse(execFileSync(join(WT, "node_modules/.bin/tsx"), [join(HERE, "live-crm-e5-data.mjs"), "sql", ...a], { cwd: WT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { PATH: process.env.PATH, HOME: process.env.HOME, LIVE_TMP: TMP } }).trim().split("\n").at(-1));
const nameOf = {};
const person = async (k, first, o = {}) => { const id = (await must(o.by ?? "staff", "POST", "/contacts", { firstName: first, phone: `08999000${String(Object.keys(nameOf).length + 10)}`, ...(o.x ?? {}) })).contactId; nameOf[k] = first; if (o.member) sql("member", id); return id; };
const ER = (id) => `/contacts/${id}/privacy/erase-request`, EC = (id) => `/contacts/${id}/privacy/erase-cancel`, EL = "/contacts/privacy/erase-requests", get = (role, id) => must(role, "GET", `/contacts/${id}`);
const B = "crm.contact.erase", CAN = `${B}-cancel`, WHY = "ลูกค้าแจ้งขอลบข้อมูลทางอีเมล", NO = "ลูกค้าขอยกเลิกคำขอลบ";
const MON = ["ม.ค.", "ก.พ.", "มี.ค."], MEN = ["Jan", "Feb", "Mar"], dth = (d) => `${Number(d.slice(8))} ${MON[Number(d.slice(5, 7)) - 1]}`, den = (d) => `${Number(d.slice(8))} ${MEN[Number(d.slice(5, 7)) - 1]}`;
const bare = (x) => x?.replace(/[-]/g, "").replace(/^[\s|]+|[\s|]+$/g, "") ?? null;

async function open(scene, role, path, ready, o = {}) {
  const page = await browser.newPage(), S = (log[scene] = { role, จอ: `${o.w ?? 390}×${o.h ?? 844}${o.lang === "en" ? " อังกฤษ" : ""}`, checks: [], reqs: [], shots: [], errors: [] }), rules = [];
  await page.setViewport({ width: o.w ?? 390, height: o.h ?? 844, deviceScaleFactor: o.w > 700 ? 1.5 : 2 }); await page.emulateTimezone("Asia/Bangkok"); await page.setRequestInterception(true);
  page.on("request", async (req) => {
    const u = new URL(req.url()); if (u.host !== "shark.in.th") return void (["127.0.0.1"].includes(u.hostname) || u.protocol !== "https:" ? req.continue() : req.abort()).catch(() => {});
    if (req.method() === "OPTIONS") return void req.respond({ status: 204, headers: cors, body: "" });
    const m = req.method(), r = u.pathname.replace("/api/mobile/v1/crm", ""), rule = rules.find((z) => z.re.test(`${m} ${r}`) && z.n > 0); if (rule) rule.n--;
    const hs = Object.fromEntries(Object.entries(req.headers()).filter(([k]) => ["authorization", "content-type", "x-tenant-id", "x-shark-system", "idempotency-key", "accept-language"].includes(k)));
    try {
      const sent = m === "GET" ? undefined : rule?.mutate ? JSON.stringify(rule.mutate(JSON.parse(req.postData()))) : req.postData();
      const res = await fetch(`${API}${u.pathname}${u.search}`, { method: m, headers: hs, body: sent }); let text = await res.text(), j = null; try { j = JSON.parse(text); } catch {}
      if (u.pathname === "/api/mobile/me" && j?.user && !j.user.phone) { j.user.phone = "0800000000"; text = JSON.stringify(j); }
      if (o.lang === "en" && u.pathname === "/api/mobile/secretary/me" && res.ok) text = text.replace(/"languages":\[[^\]]*\]/, '"languages":["en"]');
      if (/\/v1\/crm/.test(u.pathname)) S.reqs.push({ r: hide(`${m} ${r}${decodeURIComponent(u.search)}`), st: res.status, ...(j?.error ? { code: j.error.code, th: j.error.message_th, en: j.error.message_en } : {}), ...(m === "GET" ? {} : { body: clean(JSON.parse(sent ?? "null")), key: hs["idempotency-key"]?.slice(-6), ...(rule ? { แก้เนื้อคำขอก่อนส่ง: true } : {}) }), ...(/erase/.test(r) ? { out: clean(j?.data) } : {}), raw: j?.data });
      void req.respond({ status: res.status, headers: { ...cors, "content-type": res.headers.get("content-type") ?? "application/json" }, body: text }).catch(() => {});
    } catch (e) { S.errors.push(String(e.message).slice(0, 100)); void req.abort().catch(() => {}); }
  });
  await page.evaluateOnNewDocument((tok, t, lang) => { localStorage.clear(); localStorage.setItem("shark_theme", "light"); localStorage.setItem("shark_token", tok); localStorage.setItem("shark_tenant", t); localStorage.setItem("shark_lang", lang); window.open = () => null; }, CTX.tokens[role], CTX.tenantId, o.lang ?? "th");
  page.on("pageerror", (e) => S.errors.push(String(e.message).slice(0, 200)));
  console.log(`== ${scene} (${role})`);
  const h = {
    page, S, rules, ck: (what, pass, ev = null) => { S.checks.push({ what, pass: !!pass, ev: ev === null ? null : clean(ev) }); console.log(`   ${pass ? "✓" : "✗"} ${what}${ev === null ? "" : " · " + hide(JSON.stringify(ev)).slice(0, pass ? 300 : 900)}`); },
    has: async (id) => !!(await page.$(sel(id))), wait: (id, t = 30000) => page.waitForSelector(sel(id), { timeout: t }).catch(() => { throw new Error(`ไม่พบ ${hide(id)}`); }), gone: (id, t = 30000) => page.waitForFunction((s) => !document.querySelector(s), { timeout: t }, sel(id)).then(() => true, () => false),
    text: async (id) => bare(await page.evaluate((s) => document.querySelector(s)?.innerText?.replace(/\n+/g, " | ") ?? null, sel(id))), val: (id) => page.$eval(sel(id), (e) => e.value), off: (id) => page.evaluate((s) => { const e = document.querySelector(s); return e && (e.getAttribute("aria-disabled") === "true" || e.disabled === true); }, sel(id)),
    tap: async (id, ms = 700) => { await h.wait(id); await page.$eval(sel(id), (e) => e.scrollIntoView({ block: "nearest" })); await page.click(sel(id)); await sleep(ms); },
    type: async (id, v) => { await h.wait(id); await page.click(sel(id)); await page.keyboard.down("Control"); await page.keyboard.press("KeyA"); await page.keyboard.up("Control"); await page.keyboard.press("Backspace"); await page.type(sel(id), v); await sleep(250); },
    ids: (p) => page.evaluate((x) => [...new Set([...document.querySelectorAll(`[data-testid^="${x}"]`)].filter((e) => e.getClientRects().length).map((e) => e.getAttribute("data-testid").slice(x.length)))], p),
    rows: (p) => page.evaluate((x) => [...document.querySelectorAll(`[data-testid^="${x}"]`)].filter((e) => e.getClientRects().length).map((e) => [e.getAttribute("data-testid").slice(x.length), e.innerText.replace(/\n+/g, " | ")]), p),
    shot: async (n) => { await sleep(500); S.shots.push(`live-${n}.png`); await page.screenshot({ path: join(OUT, `live-${n}.png`) }); }, url: () => page.url().replace(/^http:\/\/[^/]+/, ""),
    body: async () => String(await page.evaluate(() => document.body.innerText)).replace(/\n+/g, " | "),
    last: (re) => S.reqs.filter((x) => re.test(x.r)).at(-1), writes: () => S.reqs.filter((x) => !x.r.startsWith("GET")),
    until: async (re, n = 1, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms && S.reqs.filter((x) => re.test(x.r)).length < n) await sleep(150); await sleep(1500); },
    shut: async (id) => { await page.evaluate((s) => document.querySelector(s)?.click(), sel(`${id}-dim`)); await sleep(700); },
    toast: async () => (await h.text("crm.contact.toast")) ?? (await h.text("crm.contact.error")),
    bar: async () => ({ title: await h.text(`${B}.title`), sub: await h.text(`${B}.sub`), member: await h.text(`${B}.member`), reach: await h.text(`${B}.reach`), cancel: await h.has(`${B}.cancel`) }),
    menu: async () => { await h.tap("crm.contact.menu"); await h.wait("crm.contact.menu-sheet"); await sleep(300); return h.ids("crm.contact.menu."); },
    ask: async () => { await h.menu(); await h.tap("crm.contact.menu.erase"); await h.wait(`${B}-sheet`); await h.gone(`${B}.checking`); await sleep(500); },
    fill: async (why = WHY) => { await h.type(`${B}.reason`, why); await h.tap(`${B}.agree`, 300); await page.evaluate(() => document.activeElement?.blur()); await page.waitForFunction((s) => document.querySelector(s)?.getAttribute("aria-disabled") !== "true", { timeout: 20000 }, sel(`${B}.go`)).catch(() => {}); },
    go: async (id, re) => { const n = S.reqs.filter((x) => re.test(x.r)).length; await h.tap(id, 100); await h.until(re, n + 1); },
    cancelSheet: async (why = NO) => { await h.tap(`${B}.cancel`); await h.wait(`${CAN}-sheet`); await sleep(300); await h.type(`${CAN}.reason`, why); },
    load: async (p2, rd) => { await page.goto(`http://127.0.0.1:${PORT}${p2}${p2.includes("?") ? "&" : "?"}sys=${CTX.systemId}`, { waitUntil: "domcontentloaded" }); await sleep(600); await h.gone("launch-overlay"); await h.wait(rd, 45000); await sleep(1200); },
    end: async () => { h.ck("ไม่มีข้อผิดของหน้า · ไม่มีคำตอบ 5xx/429", S.errors.length === 0 && !S.reqs.some((x) => x.st >= 500 || x.st === 429), [...S.errors, ...S.reqs.filter((x) => x.st >= 500 || x.st === 429).map((x) => `${x.r} ${x.st}`)]); await page.close(); },
  };
  await h.load(path, ready); return h;
}
const C = (id) => `/crm/n/c/${id}`, CR = "crm.contact.name", CU = "/crm/n/customers", PR = (id) => `crm.customers.person.${id}`, RQ = /^POST .*erase-request/, RC = /^POST .*erase-cancel/, G1 = /^GET \/contacts\/<id>(\?|$)/;
/** ชนิดของช่องในคำตอบเทียบกับสัญญา (D-E3E4-notes) */
const KEYS = ["already", "canCancel", "cancelUntil", "contactId", "eraseAfter", "eraseOn", "memberEraseNeedsApproval", "memberLinked", "memberWillErase", "overdue", "requestId", "requestedAt", "requestedById", "requestedByName", "state"];
const okDto = (r, also) => !!r && eq(Object.keys(r).sort(), [...KEYS.filter((k) => also || k !== "already")].sort()) && /^\d{4}-\d\d-\d\d$/.test(r.cancelUntil) && /^\d{4}-\d\d-\d\d$/.test(r.eraseOn) && r.state === "WAITING" && ["canCancel", "memberLinked", "memberWillErase", "memberEraseNeedsApproval", "overdue"].every((k) => typeof r[k] === "boolean");
const TOO = /^ข้อมูลของสมาชิกที่ผูกไว้ตั้งแต่ตอนขอและยังผูกอยู่ จะถูกลบด้วย$/, ASKS = /แต่ต้องผ่านการอนุมัติของร้านก่อน$/, KEPT = /^ข้อมูลสมาชิกจะไม่ถูกลบตามคำขอนี้/, AGAIN = /ให้ยกเลิกคำขอเดิมแล้วขอใหม่$/;
const ID = {};
/** จอจริงกดขอ: แผ่นยืนยัน → ส่ง → แถบ · want = [ผูก, ลบสมาชิก, ต้องอนุมัติ] */
const askFlow = async (h, tag, want, note, bar) => {
  const p = h.last(G1)?.raw?.erasePreview; h.ck("erasePreview จริงตรงที่ตั้งไว้", !!p && eq([p.memberLinked, p.memberWillErase, p.memberEraseNeedsApproval], want) && eq(Object.keys(p).sort(), ["cancelUntil", "eraseOn", "memberEraseNeedsApproval", "memberLinked", "memberWillErase"]), p);
  await h.ask(); const q = h.last(G1).raw.erasePreview, form = await h.text(`${B}.dates`), n = await h.text(`${B}.member-note`);
  h.ck("แผ่น: วันลบและวันยกเลิกตรงกับเซิร์ฟเวอร์", form?.includes(`จะลบเช้ามืดวันที่ ${dth(q.eraseOn)}`) && form.includes(`ยกเลิกได้ถึงสิ้นวันที่ ${dth(q.cancelUntil)}`), [form, q.eraseOn, q.cancelUntil]);
  h.ck("แผ่น: ข้อความสมาชิกตามค่าจริง", note ? note.test(n ?? "") && /ระบบอื่นของร้าน/.test(n) === want[1] : n === null, n);
  h.ck("ยังไม่กรอก: ปุ่มกดไม่ได้", (await h.off(`${B}.go`)) === true); await h.fill(); await h.shot(`${tag}-sheet`); await h.go(`${B}.go`, RQ);
  const w = h.last(RQ), d = w?.raw, v = await h.bar(); await h.shot(`${tag}-bar`);
  h.ck("ขอลบ 200 · เนื้อ = confirm + reason · มีรหัสกันซ้ำ", w?.st === 200 && eq(w.body, { confirm: true, reason: WHY }) && !!w.key, [w?.st, w?.code, w?.th, w?.body]);
  h.ck("ช่องและชนิดในคำตอบตรงสัญญา · already=false · เรื่องสมาชิกตามจริง", okDto(d, true) && d.already === false && eq([d.memberLinked, d.memberWillErase, d.memberEraseNeedsApproval], want) && d.canCancel === true, w?.out);
  h.ck("แผ่นปิด · บอกว่าขอแล้ว", !(await h.has(`${B}-sheet`)) && (await h.toast()) === "ขอลบข้อมูลแล้ว", await h.toast());
  h.ck("แถบ: วันจากเซิร์ฟเวอร์ · เรื่องสมาชิก · ปุ่มยกเลิก", v.title === `จะถูกลบเช้ามืดวันที่ ${dth(d.eraseOn)}` && v.sub === `ยกเลิกได้ถึงสิ้นวันที่ ${dth(d.cancelUntil)}` && (bar ? bar.test(v.member ?? "") : v.member === null) && !!v.reach === want[1] && v.cancel, v);
  h.ck("มีคำขออยู่: เมนูไม่มีแถวลบ", !(await h.menu()).includes("erase")); await h.shut("crm.contact.menu-sheet");
};
const cancelFlow = async (h, tag) => { await h.cancelSheet(); await h.shot(`${tag}-cancel-sheet`); await h.go(`${CAN}.go`, RC); const w = h.last(RC); await h.shot(`${tag}-cancelled`); h.ck("ยกเลิก 200 · cancelled:true · เนื้อ = reason", w?.st === 200 && w.raw?.cancelled === true && eq(w.body, { reason: NO }), [w?.st, w?.th, w?.out]); h.ck("แผ่นปิด แถบหาย บอกผล", !(await h.has(`${CAN}-sheet`)) && !(await h.has(B)) && (await h.toast()) === "ยกเลิกการลบแล้ว", await h.toast()); await sleep(5000); h.ck("เมนูกลับมามีแถวลบ (erasePreview จริงกลับมา)", (await h.menu()).includes("erase"), h.last(G1)?.raw?.erasePreview); await h.shut("crm.contact.menu-sheet"); };

const SC = {
  async setup() {
    ID.plain = await person("plain", "E5 มานพ"); ID.own = await person("own", "E5 ปริม", { member: true }); ID.boss = await person("boss", "E5 วิทยา", { member: true }); ID.appr = await person("appr", "E5 จันทร์", { member: true });
    ID.a = await person("a", "E5 เอก"); ID.b = await person("b", "E5 บุญ"); ID.c = await person("c", "E5 ชัย"); ID.d = await person("d", "E5 ดาว"); ID.keep = await person("keep", "E5 คนที่เก็บไว้"); ID.mine = await person("mine", "E5 ของบี", { by: "del" }); ID.mine2 = await person("mine2", "E5 ของบีสอง", { by: "del" }); ID.tab = await person("tab", "E5 แท็บเล็ต"); ID.en = await person("en", "E5 English", { member: true });
  },
  async menu() {
    for (const [who, want] of [["owner", true], ["mgr", true], ["staff", false]]) {
      const h = await open(`1-menu-${who}`, who, C(ID.plain), CR), d = h.last(G1)?.raw, m = await h.menu(); await h.shot(`menu-${who}`);
      h.ck(`แถวลบ${want ? "ขึ้น" : "ไม่ขึ้น"} ตรงกับ erasePreview จริง`, m.includes("erase") === want && !!d?.erasePreview === want, { เมนู: m, erasePreview: d?.erasePreview, erasure: d?.erasure, erased: d?.erased, viewerCan: { eraseRequest: d?.viewerCan?.eraseRequest, eraseCancel: d?.viewerCan?.eraseCancel } });
      h.ck("ช่อง erased/erasedAt/erasure มาครบ และธง viewerCan ตรงกัน", d?.erased === false && d.erasedAt === null && d.erasure === null && d.viewerCan?.eraseRequest === want, [d?.erased, d?.erasedAt, d?.erasure]); await h.end();
    }
  },
  async ask() {
    let h = await open("2-ask-plain-mgr", "mgr", C(ID.plain), CR); await askFlow(h, "ask-plain", [false, false, false], null, null); await h.end();
    h = await open("2-ask-member-owner", "owner", C(ID.own), CR); await askFlow(h, "ask-member-owner", [true, true, false], /ข้อมูลสมาชิกจะถูกลบด้วย/, TOO); await h.end();
    h = await open("2-ask-member-mgr", "mgr", C(ID.boss), CR); await askFlow(h, "ask-member-mgr", [true, false, false], /^ข้อมูลสมาชิกจะไม่ถูกลบ ต้องให้เจ้าของร้าน/, KEPT); await h.end();
    sql("approvalOn"); try { h = await open("2-ask-member-approval", "owner", C(ID.appr), CR); await askFlow(h, "ask-member-approval", [true, true, true], /ต้องผ่านการอนุมัติของร้านก่อน/, ASKS); await h.end(); } finally { sql("approvalOff"); }
  },
  async list() {
    for (const who of ["owner", "staff"]) {
      const h = await open(`2-list-${who}`, who, CU, PR(ID.plain)), rows = h.last(/^GET \/contacts\?/)?.raw?.items ?? [], t = await h.text(PR(ID.plain)), u = await h.text(PR(ID.a)); await h.page.$eval(sel(PR(ID.plain)), (e) => e.scrollIntoView({ block: "center" })); await h.shot(`list-${who}`);
      h.ck("ป้ายรอลบตรงกับ awaitingErase จริงทุกแถว", rows.length > 4 && rows.every((x) => typeof x.awaitingErase === "boolean") && eq((await h.ids("crm.customers.erasing.")).sort(), rows.filter((x) => x.awaitingErase).map((x) => x.id).sort()) && /รอลบ/.test(t) && !/รอลบ/.test(u), [t, u, rows.length]);
      await h.tap("crm.customers.menu"); await h.wait("crm.deals.menu-sheet"); await h.until(/^GET .*erase-requests/, 1, 8000); const g = h.last(/^GET .*erase-requests/); await h.shot(`system-menu-${who}`);
      if (who === "staff") h.ck("พนักงาน: eraseList จริงตอบ 403 · ไม่มีแถวรอลบ", g?.st === 403 && !(await h.has("crm.menu.erase-wait")), [g?.st, g?.code, g?.th]);
      else {
        const items = g?.raw?.items ?? []; h.ck("เมนูมีแถวรอลบ จำนวนตรงกับเซิร์ฟเวอร์", g?.st === 200 && (await h.text("crm.menu.erase-wait"))?.includes(String(items.length)) && items.length === 4, [await h.text("crm.menu.erase-wait"), items.length]);
        h.ck("ช่องของแถวรายการตรงสัญญา (+contactName · ไม่มี already)", items.every((x) => { const { contactName, ...z } = x; return typeof contactName === "string" && okDto(z, false); }) && g.raw.nextCursor === null, g?.out?.items?.[0]);
        await h.tap("crm.menu.erase-wait"); await h.wait("crm.erase-wait.list"); await sleep(600); await h.shot("wait-list"); const v = await h.rows("crm.erase-wait.row."); h.ck("หน้ารายการ: ลำดับ ชื่อ วัน ตรงกับเซิร์ฟเวอร์", eq(v.map((x) => x[0]), items.map((x) => x.contactId)) && v.every((x, i) => x[1].includes(items[i].contactName) && x[1].includes(`ลบเช้ามืดวันที่ ${dth(items[i].eraseOn)}`)), v.map((x) => x[1]));
        await h.tap(`crm.erase-wait.row.${ID.plain}`, 500); await h.wait(B); h.ck("แตะแถว = จอลูกค้าพร้อมแถบ", h.url().startsWith(C(ID.plain)) && (await h.has(`${B}.cancel`)));
      } await h.end();
    }
  },
  async noright() {
    const h = await open("3-staff-waiting", "staff", C(ID.boss), CR); await h.wait(B); await h.shot("staff-waiting"); const e = h.last(G1)?.raw?.erasure, v = await h.bar();
    h.ck("คำตอบจริง: ผู้ขอและเรื่องสมาชิกเป็น null · canCancel=false · มีวัน", !!e && ["requestId", "requestedById", "requestedByName", "memberLinked", "memberWillErase", "memberEraseNeedsApproval"].every((k) => e[k] === null) && e.canCancel === false && !!e.eraseOn, e);
    h.ck("จอ: สถานะกับวัน ไม่มีปุ่มยกเลิก ไม่มีเรื่องสมาชิก", v.title === `จะถูกลบเช้ามืดวันที่ ${dth(e.eraseOn)}` && v.sub === `ผู้จัดการยกเลิกได้ถึงสิ้นวันที่ ${dth(e.cancelUntil)}` && !v.cancel && v.member === null && v.reach === null, v);
    h.ck("ทั้งจอไม่มีชื่อผู้ขอ · เมนูไม่มีแถวลบ", !(await h.body()).includes(CTX.users.mgr.name) && !(await h.menu()).includes("erase")); await h.end();
    const r = await direct("staff", "POST", EC(ID.boss), { reason: NO }); const k = (log["3-staff-direct"] = { role: "staff", checks: [], reqs: [] }); k.checks.push({ what: "ยิงตรง: พนักงานยกเลิก = 403", pass: r.status === 403, ev: [r.status, r.body?.error?.code, r.body?.error?.message_th] }); console.log("  ", r.status, r.body?.error?.code);
  },
  async already() {
    // จอเปิดแผ่นค้างไว้ก่อน แล้วอีกคนขอ
    let h = await open("4-already-same", "mgr", C(ID.a), CR); await h.ask(); await h.fill(); const first = await must("mgr", "POST", ER(ID.a), { confirm: true, reason: WHY }); await h.go(`${B}.go`, RQ); let w = h.last(RQ); await h.shot("already-same");
    h.ck("ขอซ้ำ: 200 already=true คำขอเดิม", w?.st === 200 && w.raw.already === true && w.raw.requestId === first.requestId && okDto(w.raw, true), w?.out); h.ck("จอ: แผ่นปิด บอกว่ามีอยู่แล้ว แถบขึ้น", !(await h.has(`${B}-sheet`)) && (await h.toast()) === "มีคำขอลบของลูกค้าคนนี้อยู่แล้ว" && (await h.has(B)), await h.toast()); await h.end();
    await must("mgr", "POST", EC(ID.boss), { reason: NO });
    h = await open("4-owner-after-mgr", "owner", C(ID.boss), CR); await h.ask(); await h.fill(); await must("mgr", "POST", ER(ID.boss), { confirm: true, reason: WHY }); await h.go(`${B}.go`, RQ); w = h.last(RQ); const v = await h.bar(); await h.shot("already-owner-after-mgr");
    h.ck("เจ้าของขอซ้ำหลังผู้จัดการ: already · ไม่ยกระดับ (memberWillErase=false)", w?.st === 200 && w.raw.already === true && w.raw.memberLinked && w.raw.memberWillErase === false, w?.out); h.ck("จอบอกทางแก้: ยกเลิกคำขอเดิมแล้วขอใหม่", AGAIN.test(v.member ?? "") && v.cancel, v);
    await cancelFlow(h, "owner-redo"); await askFlow(h, "owner-redo", [true, true, false], /ข้อมูลสมาชิกจะถูกลบด้วย/, TOO); await h.end();
    h = await open("4-owner-opens-mgr-request", "mgr", C(ID.boss), CR); const z = await h.bar(); h.ck("ผู้จัดการเปิดคำขอของเจ้าของ: เห็นว่าลบสมาชิกด้วย (ค่าของคำขอ ไม่ใช่ของคนดู) และยกเลิกได้", TOO.test(z.member ?? "") && z.cancel, [z, clean(h.last(G1)?.raw?.erasure)]); await h.end();
  },
  async cancel() {
    let h = await open("5-cancel", "owner", C(ID.plain), CR); await cancelFlow(h, "cancel"); await h.load(CU, PR(ID.plain)); const t = await h.text(PR(ID.plain)); h.ck("รายการลูกค้า: ป้ายหาย", !/รอลบ/.test(t) && h.last(/^GET \/contacts\?/).raw.items.find((x) => x.id === ID.plain)?.awaitingErase === false, t); await h.end();
    h = await open("5-cancel-twice", "owner", C(ID.a), CR); await h.cancelSheet(); await must("mgr", "POST", EC(ID.a), { reason: NO }); await h.go(`${CAN}.go`, RC); const w = h.last(RC); await h.shot("cancel-twice");
    h.ck("ยกเลิกซ้ำ: 409 state_conflict ข้อความจริง", w?.st === 409 && w.code === "state_conflict" && /ไม่มีคำขอลบที่รออยู่/.test(w.th), [w?.st, w?.code, w?.th, w?.en]); const s = [await h.has(`${CAN}-sheet`), await h.text(`${CAN}.error`), await h.toast(), await h.has(B)]; h.ck("จอบอกว่าไม่มีคำขอแล้ว (ในแผ่นหรือที่จอ) และแถบหาย", (/ไม่มีคำขอลบ/.test(s[1] ?? "") || /ไม่มีคำขอลบ/.test(s[2] ?? "")) && !s[3], { แผ่นยังเปิด: s[0], ในแผ่น: s[1], ที่จอ: s[2], แถบ: s[3] }); await h.end();
  },
  async errors() {
    let h = await open("6-422-short", "owner", C(ID.b), CR); await h.ask(); await h.type(`${B}.reason`, "สั้น"); h.ck("จอกันเองก่อน: ปุ่มกดไม่ได้และบอกเหตุ", (await h.off(`${B}.go`)) === true && /5 ตัวอักษร/.test(await h.text(`${B}.hint`)), await h.text(`${B}.hint`)); await h.fill(); h.rules.push({ re: /erase-request/, n: 9, mutate: (b) => ({ ...b, reason: "สั้น" }) }); await h.go(`${B}.go`, RQ); let w = h.last(RQ); await h.shot("422-short"); let t = await h.text(`${B}.error`);
    h.ck("422 จริงของเหตุผลสั้น: ข้อความเซิร์ฟเวอร์ขึ้นในแผ่น แผ่นยังเปิด สิ่งที่พิมพ์อยู่", w?.st === 422 && !!t && t === w.th && (await h.val(`${B}.reason`)) === WHY && (await h.off(`${B}.go`)) === false, { st: w?.st, code: w?.code, th: w?.th, en: w?.en, จอ: t });
    h.rules.length = 0; h.rules.push({ re: /erase-request/, n: 9, mutate: ({ reason }) => ({ reason }) }); await h.go(`${B}.go`, RQ); w = h.last(RQ); t = await h.text(`${B}.error`); h.ck("ไม่ส่ง confirm (จอส่งเสมอ): เซิร์ฟเวอร์ปฏิเสธ 409 confirm_required ไม่เกิดคำขอ จอไม่พัง", w?.st === 409 && w.code === "confirm_required" && !!t && (await get("owner", ID.b)).erasure === null, { st: w?.st, code: w?.code, th: w?.th, จอ: t }); await h.end();
    h = await open("6-422-merged", "owner", C(ID.b), CR); await h.ask(); await h.fill(); sql("merged", ID.b, ID.keep); await h.go(`${B}.go`, RQ); w = h.last(RQ); await h.shot("422-merged"); t = await h.text(`${B}.error`); h.ck("ถูกรวมไปแล้ว: 422 ข้อความจริง และจอแสดง", w?.st === 422 && /ถูกรวมเข้ากับอีกคน/.test(w.th) && (t === w.th), { st: w?.st, code: w?.code, th: w?.th, จอ: t, ที่จอ: await h.toast(), url: h.url() }); const mg = await get("owner", ID.b); h.ck("ลูกค้าที่ถูกรวมแล้ว: เซิร์ฟเวอร์ไม่ควรบอกว่าขอลบได้ (erasePreview = null)", mg.erasePreview === null, { erasePreview: mg.erasePreview, viewerCan: mg.viewerCan?.eraseRequest, mergedIntoId: mg.contact?.mergedIntoId ?? null }); await h.load(C(ID.b), CR); const mm = await h.menu(); await h.shot("merged-menu"); h.ck("ลูกค้าที่ถูกรวมแล้ว: เปิดจอใหม่ เมนูไม่มีแถวลบ", !mm.includes("erase"), { เมนู: mm, จอ: (await h.body()).slice(0, 200) }); await h.end(); sql("merged", ID.b, "none");
    h = await open("6-403-revoked", "del", C(ID.mine), CR); await h.ask(); await h.fill(); sql("perm", "del", "off"); await h.go(`${B}.go`, RQ); w = h.last(RQ); await h.shot("403-revoked"); t = await h.text(`${B}.error`); h.ck("สิทธิ์ถูกถอนกลางแผ่น: 403 จริง บอกในแผ่น (จอใช้คำของตัวเองแทนคำเซิร์ฟเวอร์) ไม่มีคำขอ", w?.st === 403 && /ยังไม่มีสิทธิ์ทำรายการนี้/.test(t ?? "") && (await h.has(`${B}-sheet`)), { st: w?.st, code: w?.code, th: w?.th, en: w?.en, จอ: t });
    await h.shut(`${B}-sheet`); await h.load(C(ID.mine), CR); h.ck("เปิดจอใหม่: แถวลบหายตามสิทธิ์", !(await h.menu()).includes("erase")); await h.end(); sql("perm", "del", "on");
    h = await open("6-404-hidden", "del", C(ID.mine2), CR); await h.ask(); await h.fill(); sql("owner", ID.mine2, "owner"); await h.go(`${B}.go`, RQ); w = h.last(RQ); await sleep(1500); await h.shot("404-hidden"); h.ck("มองไม่เห็นแล้ว: 404 จริง จอปิดและบอก", w?.st === 404 && !(await h.has(`${B}-sheet`)) && /“E5 ของบีสอง” .*คุณเปิดดูไม่ได้/.test(await h.body()), { st: w?.st, code: w?.code, th: w?.th, url: h.url(), จอ: /ลูกค้า “[^|]*/.exec(await h.body())?.[0] }); await h.end();
    h = await open("6-404-none", "owner", C("cmxxxxxxxxxxxxxxxxxxxxxxx"), "crm.contact"); await sleep(1500); await h.shot("404-none"); h.ck("ลูกค้าที่ไม่มี: 404 จริง จอบอกไม่พบ ไม่พัง", h.S.reqs.some((x) => x.st === 404) && /ไม่พบ/.test(await h.body()), [h.S.reqs.filter((x) => x.st === 404).map((x) => [x.r, x.code, x.th])[0], (await h.body()).slice(0, 200)]); await h.end();
  },
  async held() {
    await must("owner", "POST", ER(ID.d), { confirm: true, reason: WHY }); const h = await open("7-held", "owner", C(ID.d), CR); await h.wait(B);
    h.ck("จอไม่มีปุ่มส่งอีเมล/ลำดับติดตาม/แปลง/รวม/เชิญพอร์ทัลในจอและเมนู", !(await h.menu()).some((x) => /mail|seq|convert|merge|portal/.test(x)), await h.ids("crm.contact.menu.")); await h.shut("crm.contact.menu-sheet");
    await h.tap("crm.contact.note"); await h.type("crm.contact.note-input", "โน้ตระหว่างรอลบ"); await h.go("crm.contact.note-send", /^POST \/activities/); let w = h.writes().at(-1); h.ck("จดโน้ตระหว่างรอ: ทำได้", w?.st < 300 && !(await h.has("crm.contact.note-sheet")), [w?.r, w?.st, w?.th]);
    const mem = await must("owner", "GET", `/contacts/${ID.d}`); const cv = await direct("owner", "POST", `/contacts/${ID.d}/convert`, { member: { systemId: CTX.memberSystemId } }); h.ck("ยิงตรง (จอไม่มีปุ่ม): แปลงเป็นลูกค้า = ถูกกั้นพร้อมเหตุผลจริง", cv.status === 422 && /อยู่ระหว่างรอลบข้อมูลส่วนบุคคล/.test(cv.body?.error?.message_th), [cv.status, cv.body?.error?.code, cv.body?.error?.message_th]);
    for (const [n, m, p, b] of [["ลำดับติดตาม", "POST", "/sequences/x/enroll", { contactId: ID.d }], ["อีเมล", "POST", "/emails", { contactId: ID.d }]]) { const r = await direct("owner", m, p, b); h.S.checks.push({ what: `[จดไว้] ${n} ผ่านประตูแอป → ${r.status} ${r.body?.error?.code}`, pass: true, ev: r.body?.error?.message_th ?? null }); console.log("   ·", n, r.status, r.body?.error?.code); }
    h.ck("หลังทำทั้งหมด คำขอลบยังอยู่ครบ", !!(await get("owner", ID.d)).erasure && mem.erasure?.requestId === (await get("owner", ID.d)).erasure.requestId); await h.end();
  },
  async tablet() {
    const o = { w: 1180, h: 820 }, h = await open("8-tablet", "mgr", CU, PR(ID.tab), o); await h.tap(PR(ID.tab), 1500); await h.wait(CR); await askFlow(h, "tablet", [false, false, false], null, null); h.ck("แผงจากขวา หน้าเดิม", h.url().startsWith(CU) && (await h.has("crm.panel")), h.url()); h.ck("ป้ายรอลบขึ้นในรายการข้างหลังเอง", await h.page.waitForSelector(sel(`crm.customers.erasing.${ID.tab}`), { timeout: 10000 }).then(() => true, () => false)); await cancelFlow(h, "tablet"); h.ck("ยกเลิกแล้ว: ป้ายข้างหลังหายเอง", await h.gone(`crm.customers.erasing.${ID.tab}`, 10000)); await h.end();
  },
  async english() {
    const h = await open("8-english", "owner", C(ID.en), CR, { lang: "en" }); await h.ask(); const q = h.last(G1).raw.erasePreview, f = await h.text(`${B}.dates`); h.ck("แผ่นอังกฤษ: วันตรงกับเซิร์ฟเวอร์ · ลบสมาชิกด้วย", f?.includes(`Will be erased early on ${den(q.eraseOn)}`) && f.includes(`until the end of ${den(q.cancelUntil)}`) && /erased too/.test(await h.text(`${B}.member-note`)), f); await h.fill("Customer asked by email");
    h.rules.push({ re: /erase-request/, n: 1, mutate: (b) => ({ ...b, reason: "no" }) }); await h.go(`${B}.go`, RQ); let w = h.last(RQ); await h.shot("en-422"); h.ck("422 จริงในอังกฤษ: มีข้อความอังกฤษในแผ่น ไม่มีไทย", w?.st === 422 && !!(await h.text(`${B}.error`)) && !/[ก-๙]/.test(await h.text(`${B}.error`)), { th: w?.th, en: w?.en, จอ: await h.text(`${B}.error`) });
    await h.go(`${B}.go`, RQ); w = h.last(RQ); await h.shot("en-bar"); const v = await h.bar(); h.ck("ขอสำเร็จ แถบอังกฤษ", w?.st === 200 && v.title === `Will be erased early on ${den(w.raw.eraseOn)}` && v.cancel && !/[ก-๙]/.test(Object.values(v).join("")), v);
    await h.cancelSheet("Customer changed their mind"); await must("mgr", "POST", EC(ID.en), { reason: NO }); await h.go(`${CAN}.go`, RC); w = h.last(RC); await h.shot("en-409"); h.ck("409 จริงในอังกฤษ", w?.st === 409 && !/[ก-๙]/.test(`${await h.text(`${CAN}.error`)}${await h.toast()}`), { en: w?.en, ในแผ่น: await h.text(`${CAN}.error`), ที่จอ: await h.toast() }); await h.end();
  },
  async pages() {
    const ids = sql("fill", "55"); for (let i = 0; i < ids.length; i += 5) await Promise.all(ids.slice(i, i + 5).map((id) => must(i % 2 ? "owner" : "mgr", "POST", ER(id), { confirm: true, reason: WHY })));
    const all = []; for (let c = null; ; ) { const r = await must("owner", "GET", `${EL}?take=50${c ? `&cursor=${c}` : ""}`); all.push(...r.items); c = r.nextCursor; if (!c) break; }
    const h = await open("9-pages", "owner", CU, "crm.customers.list"); await h.tap("crm.customers.menu"); await h.until(/erase-requests/, 1); h.ck("มากกว่าหนึ่งหน้า: เมนูเขียน 50+", /50\+/.test(await h.text("crm.menu.erase-wait")), await h.text("crm.menu.erase-wait")); await h.tap("crm.menu.erase-wait"); await h.wait("crm.erase-wait.list"); await sleep(800); await h.shot("pages");
    const seen = [], srv = all.map((x) => x.contactId), off = []; for (let i = 0; i < 40; i++) { const now = (await h.rows("crm.erase-wait.row.")).map((x) => srv.indexOf(x[0])); if (!now.every((n, k) => n >= 0 && (k === 0 || n > now[k - 1]))) off.push(now); for (const n of now) if (!seen.includes(srv[n])) seen.push(srv[n]); await h.page.evaluate((s) => { const e = document.querySelector(s); e.scrollTop += 500; }, sel("crm.erase-wait.list")); await sleep(250); }
    const pg = h.S.reqs.filter((x) => /erase-requests.*cursor=/.test(x.r)); h.ck("เลื่อนถึงท้าย: ขอหน้าสองด้วย cursor จริง ครบทุกคน ลำดับเดียวกับเซิร์ฟเวอร์ ไม่ซ้ำ", pg.length >= 1 && pg[0].st === 200 && off.length === 0 && seen.length === srv.length, { ลำดับผิด: off.slice(0, 2), จอ: seen.length, เซิร์ฟเวอร์: all.length, คำขอหน้าต่อ: pg.map((x) => x.r) }); await h.end();
  },
};
const want = process.argv[2] === "all" ? Object.keys(SC) : ["setup", ...(process.argv[2] ?? "").split(",").filter((k) => k && k !== "setup")];
try { for (const k of want) { try { await SC[k](); } catch (e) { const last = Object.keys(log).at(-1); console.log(`   ✗ ชุด ${k} ล้มที่ ${last}: ${hide(e.message)}`); (log[last ?? k] ??= { checks: [], reqs: [] }).checks.push({ what: `ชุด ${k} จบโดยไม่ล้มกลางทาง`, pass: false, ev: hide(e.message) }); const ps = await browser.pages(); if (ps.length > 1) { await ps.at(-1).screenshot({ path: join(TMP, `fail-${k}.png`) }).catch(() => {}); for (const p of ps.slice(1)) await p.close().catch(() => {}); } } } }
finally { for (const s of Object.values(log)) { for (const r of s.reqs ?? []) delete r.raw; } writeFileSync(process.argv[2] === "all" ? LOG : join(TMP, "live-part.json"), JSON.stringify(log, null, 1)); await browser.close(); server.close(); }
const all = Object.entries(log).flatMap(([s, x]) => x.checks.map((c) => ({ s, ...c }))), bad = all.filter((c) => !c.pass); console.log(`สด: ${Object.keys(log).length} ฉาก · ${all.length} ข้อ · ล้ม ${bad.length}`); for (const c of bad) console.log(`  ✗ ${c.s}: ${c.what}`);
process.exit(bad.length ? 1 : 0);
