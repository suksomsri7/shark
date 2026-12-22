// QC จอจริงของ "ต้องเห็นทั้งใบก่อนอนุมัติ" (MOBILE-CARDS 22 ธ.ค. 2026) — web export ของแอป + เซิร์ฟเวอร์จริงบนฐาน QC (scripts/qc-mobile-cards-server.mts)
//   แอปยิง https://shark.in.th — ดักใน chromium แล้วส่งต่อไป 127.0.0.1:$QC_API (ไม่แตะ production)
// เตรียม (export หนัก → iso.sh จากรากรีโป):
//   bash scripts/iso.sh env QC_NODE_MODULES=<…/apps/mobile/node_modules> node apps/mobile/qc/shoot-cards.mjs prepare
// ถ่าย: SEED=<json ของเซิร์ฟเวอร์> node apps/mobile/qc/shoot-cards.mjs run [ชื่อฉาก,…]
// ตัวแปร: QC_COPY (/root/qc-shark-mobile-cards) · QC_DIST (<QC_COPY>/dist) · QC_OUT (/root/qc/mobile-cards-1222) · QC_API (4781) · QC_PORT (4761) · QC_PREFIX
import puppeteer from "/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { serveDist } from "./sec-harness.mjs";

const REPO_MOBILE = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const COPY = process.env.QC_COPY ?? "/root/qc-shark-mobile-cards";
const DIST = process.env.QC_DIST ?? join(COPY, "dist");
const OUT = resolve(process.env.QC_OUT ?? "/root/qc/mobile-cards-1222");
const API = `http://127.0.0.1:${process.env.QC_API ?? 4781}`;
const PORT = Number(process.env.QC_PORT ?? 4761);
const PREFIX = process.env.QC_PREFIX ?? "";
const [cmd = "run", only] = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });

if (cmd === "prepare") {
  const NM = process.env.QC_NODE_MODULES ?? "/root/projects/shark-in-th/apps/mobile/node_modules";
  const sh = (c, cwd) => execSync(c, { cwd, stdio: "inherit", env: { ...process.env, CI: "1", EXPO_PUBLIC_QC: "1" } });
  mkdirSync(COPY, { recursive: true });
  sh(`rsync -a --delete --exclude node_modules --exclude dist --exclude .expo --exclude 'credentials*' --exclude 'qc/shots*' "${REPO_MOBILE}/" "${COPY}/"`);
  if (!existsSync(join(COPY, "node_modules"))) symlinkSync(NM, join(COPY, "node_modules"), "dir");
  // web ไม่มี SecureStore → localStorage (แบบเดียวกับ shoot-b27.mjs)
  const kv = (n, k) => `export const get${n} = () => get("${k}");\nexport const set${n} = (v: string) => set("${k}", v);\n`;
  writeFileSync(
    join(COPY, "src/lib/session.ts"),
    `// QC ONLY PATCH\nconst get = async (k: string) => (typeof localStorage === "undefined" ? null : localStorage.getItem(k));\nconst set = async (k: string, v: string) => { if (typeof localStorage !== "undefined") localStorage.setItem(k, v); };\nconst del = async (k: string) => { if (typeof localStorage !== "undefined") localStorage.removeItem(k); };\n${kv("Token", "shark_token")}${kv("TenantId", "shark_tenant")}${kv("CachedBrand", "shark_brand")}export async function clearSession(): Promise<void> { await del("shark_token"); await del("shark_tenant"); await del("shark_brand"); }\n`,
  );
  const lp = join(COPY, "app/login.tsx");
  writeFileSync(lp, readFileSync(lp, "utf8").replace(/GoogleSignin\.configure\(\{[\s\S]*?\}\);/, (m) => `try {\n  ${m}\n} catch {\n  /* web */\n}`));
  sh("npx expo export --platform web --output-dir dist --clear", COPY);
  process.exit(0);
}

const SEED = JSON.parse(readFileSync(process.env.SEED ?? "/tmp/mc1222-seed.json", "utf8"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const db = async (id) => (await (await fetch(`${API}/__db`)).json()).find((x) => x.id === id)?.status;
const server = await serveDist(DIST, PORT);
const UDD = `/tmp/chr-cards-${process.pid}`;
const browser = await puppeteer.launch({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none", `--user-data-dir=${UDD}`] });
const checks = [];
const ok = (name, cond, detail = "") => {
  checks.push({ name, ok: !!cond, detail });
  console.log(`${cond ? "✅" : "❌"} ${name}${detail ? " · " + detail : ""}`);
};

async function open(route, { w = 390, h = 844, dark = false, lang = "th", ls = {} } = {}) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 2 });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }]);
  await page.setRequestInterception(true);
  const posts = [];
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 200)));
  page.on("request", async (req) => {
    const u = new URL(req.url());
    if (u.host !== "shark.in.th") return req.continue();
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (req.method() === "OPTIONS") return req.respond({ status: 204, headers: cors, body: "" });
    try {
      const h = req.headers();
      const r = await fetch(API + u.pathname + u.search, { method: req.method(), headers: { authorization: h.authorization ?? "", "x-tenant-id": h["x-tenant-id"] ?? "", "content-type": "application/json" }, body: req.method() === "GET" ? undefined : req.postData() });
      let body = await r.text();
      if (lang === "en" && u.pathname === "/api/mobile/secretary/me" && r.ok) body = JSON.stringify({ ...JSON.parse(body), languages: ["en"] }); // ภาษาของแอปตามภาษาของเลขา
      if (req.method() !== "GET") posts.push({ path: u.pathname, body: req.postData() ?? "", status: r.status, res: body.slice(0, 200) });
      await req.respond({ status: r.status, headers: cors, contentType: r.headers.get("content-type") ?? "application/json", body });
    } catch {
      await req.respond({ status: 502, headers: cors, body: "" }).catch(() => {});
    }
  });
  await page.evaluateOnNewDocument(
    (s, mode, lg, extra) => {
      localStorage.clear();
      localStorage.setItem("shark_theme", mode);
      localStorage.setItem("shark_token", s.token);
      localStorage.setItem("shark_tenant", s.tenantId);
      localStorage.setItem("shark_lang", lg);
      for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v));
    },
    SEED,
    dark ? "dark" : "light",
    lang,
    ls,
  );
  await page.goto(`http://127.0.0.1:${PORT}${route}`, { waitUntil: "networkidle0", timeout: 45000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => !document.querySelector('[data-testid="launch-overlay"]'), { timeout: 20000 }).catch(() => {});
  await sleep(1200);
  if (process.env.QC_DEBUG) {
    await page.screenshot({ path: join(OUT, "debug.png") });
    console.log("debug", page.url(), errors, (await page.evaluate(() => document.body.innerText)).slice(0, 400));
  }
  const $ = (id) => `[data-testid="${id}"]`;
  const api = {
    page,
    posts,
    errors,
    has: async (id) => !!(await page.$($(id))),
    wait: (id, ms = 15000) => page.waitForSelector($(id), { timeout: ms }),
    tap: async (id) => {
      await page.waitForSelector($(id), { timeout: 15000 });
      await page.click($(id));
      await sleep(700);
    },
    off: (id) => page.$eval($(id), (e) => e.getAttribute("aria-disabled") === "true" || e.hasAttribute("disabled")),
    text: (id) => page.$eval($(id), (e) => e.innerText),
    /** แตะปุ่ม btnId ในการ์ดที่มีข้อความ needle */
    tapIn: async (cardId, needle, btnId) => {
      const mark = await page.evaluate(
        (c, nd, b) => {
          document.querySelectorAll("[data-qcmark]").forEach((e) => e.removeAttribute("data-qcmark"));
          for (const el of document.querySelectorAll(`[data-testid="${c}"]`)) {
            if (!el.innerText.includes(nd)) continue;
            let n = el;
            while (n && !n.querySelector(`[data-testid="${b}"]`) && n.getAttribute("data-testid") !== b) n = n.parentElement;
            const t = n?.getAttribute("data-testid") === b ? n : n?.querySelector(`[data-testid="${b}"]`);
            if (!t) continue;
            t.setAttribute("data-qcmark", "1");
            t.scrollIntoView({ block: "center" });
            return { off: t.getAttribute("aria-disabled") === "true", label: t.innerText };
          }
          return null;
        },
        cardId,
        needle,
        btnId,
      );
      if (!mark) throw new Error(`no ${btnId} in ${cardId} with "${needle}"`);
      await sleep(200);
      await page.click("[data-qcmark]");
      await sleep(900);
      return mark;
    },
    scroll: async (id, frac) => {
      await page.$eval(
        $(id),
        (e, f) => {
          const sc = [e, ...e.querySelectorAll("*")].find((x) => x.scrollHeight > x.clientHeight + 1) ?? e;
          sc.scrollTop = f >= 1 ? sc.scrollHeight : (sc.scrollHeight - sc.clientHeight) * f;
        },
        frac,
      );
      await sleep(500);
    },
    shot: async (name) => {
      await page.screenshot({ path: join(OUT, `${PREFIX}${name}.png`) });
      const over = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
      if (over) ok(`${name}: ไม่ล้นแนวนอน`, false);
    },
    close: async () => {
      if (errors.length) ok("page errors", false, errors.join(" | "));
      await ctx.close();
    },
  };
  return api;
}
const CARD = "sec-inbox-item";
const D = "sec-inbox-detail";
const C2 = "sec-inbox-confirm2x";
const approvals = (p) => p.posts.filter((x) => /approve|confirm$/.test(x.path));

const SCENES = {
  // ฉากที่ไม่ลงมือก่อน (ภาพล้วน)
  async list() {
    const p = await open("/secretary/inbox");
    await p.wait(CARD);
    await p.shot("01-inbox-list-phone");
    await p.page.evaluate(() => [...document.querySelectorAll('[data-testid="sec-inbox-item"]')].at(-1).scrollIntoView({ block: "center" }));
    await sleep(400);
    await p.shot("02-inbox-list-phone-bottom");
    await p.close();
  },
  async sheet() {
    const p = await open("/secretary/inbox");
    await p.wait(CARD);
    const m = await p.tapIn(CARD, "อนุมัติงวดเงินเดือน", "sec-inbox-approve");
    ok("ปุ่มของแถวยาว = อ่านและอนุมัติ", /อ่านและอนุมัติ/.test(m.label), m.label);
    await p.wait(`${D}-text`);
    ok("ยังไม่ยิงอนุมัติ", approvals(p).length === 0);
    ok("ใบเต็มครบทุกบรรทัด", (await p.text(`${D}-text`)).split("\n").filter((l) => l.trim()).length === 24 || /บรรทัดสุดท้ายของการ์ด/.test(await p.text(`${D}-text`)));
    ok("บนสุด: ปุ่มอนุมัติปิด", await p.off(`${D}-approve`));
    await p.shot("03-sheet-top-disabled");
    await p.page.click(`[data-testid="${D}-approve"]`).catch(() => {});
    await sleep(300);
    ok("กดปุ่มที่ปิด = ไม่ยิง", approvals(p).length === 0);
    await p.scroll(`${D}-scroll`, 0.6);
    ok("กลางใบ: ปุ่มยังปิด", await p.off(`${D}-approve`));
    await p.scroll(`${D}-scroll`, 1);
    ok("ท้ายใบ: ปุ่มเปิด", !(await p.off(`${D}-approve`)));
    await p.shot("04-sheet-end-enabled");
    await p.tap(`${D}-close`);
    await p.tapIn(CARD, "อนุมัติงวดเงินเดือน", "sec-inbox-approve");
    await p.wait(`${D}-text`);
    ok("ปิดแล้วเปิดใหม่ = ต้องอ่านใหม่", await p.off(`${D}-approve`));
    await p.close();
  },
  async plan() {
    const p = await open("/secretary/inbox");
    await p.wait(CARD);
    await p.tapIn(CARD, "อนุมัติใบลา 5 ใบ", "sec-inbox-approve");
    await p.wait(`${D}-steps`);
    ok("แผน: บนสุดปุ่มปิด", await p.off(`${D}-approve`));
    await p.shot("08-plan-sheet-top");
    await p.scroll(`${D}-scroll`, 1);
    ok("แผน: ท้ายใบปุ่มเปิด", !(await p.off(`${D}-approve`)));
    await p.shot("09-plan-sheet-end");
    await p.close();
  },
  async dark() {
    const p = await open("/secretary/inbox", { dark: true });
    await p.wait(CARD);
    await p.shot("10-dark-inbox");
    await p.tapIn(CARD, "อนุมัติงวดเงินเดือน", "sec-inbox-approve");
    await p.wait(`${D}-text`);
    await p.shot("11-dark-sheet-top");
    await p.scroll(`${D}-scroll`, 1);
    await p.shot("12-dark-sheet-end");
    await p.close();
  },
  async en() {
    const p = await open("/secretary/inbox", { lang: "en" });
    await p.wait(CARD);
    await p.shot("13-en-inbox");
    await p.tapIn(CARD, "อนุมัติงวดเงินเดือน", "sec-inbox-approve");
    await p.wait(`${D}-text`);
    await p.shot("14-en-sheet-top");
    await p.close();
  },
  async tablet() {
    const p = await open("/secretary/inbox", { w: 1000, h: 750 });
    await p.wait(CARD);
    await p.shot("15-tablet-inbox");
    await p.tapIn(CARD, "อนุมัติงวดเงินเดือน", "sec-inbox-approve");
    await p.wait(`${D}-text`);
    ok("แท็บเล็ต: บนสุดปุ่มปิด", await p.off(`${D}-approve`));
    await p.shot("16-tablet-sheet-top");
    await p.close();
  },
  /** แท็บเล็ต: จอ 2 คอลัมน์ (แชทลูกค้า · ไม่มีจุดอนุมัติในนั้น — ปุ่มลอย Lekaa ปิดบนจอกว้าง) + ห้องงานกว้างเต็มจอ */
  async split() {
    const q = await open("/customers", { w: 1000, h: 750 });
    ok("แท็บเล็ต 2 คอลัมน์: ไม่มีปุ่มอนุมัติ", !(await q.page.evaluate(() => /อนุมัติ/.test(document.body.innerText))));
    await q.shot("17-tablet-split-base");
    await q.close();
    const p = await open(`/secretary/room/${SEED.roomId}`, { w: 1000, h: 750 });
    await p.wait("sec-room-approval");
    await p.shot("18-tablet-room");
    await p.tapIn("sec-room-approval", "จ่ายเงินเดือนงวดธันวาคม 2569", "sec-room-approve");
    await p.wait("sec-room-full-text");
    ok("แท็บเล็ต ห้องงาน: ใบเต็มเปิด ปุ่มปิดจนเลื่อนถึงท้าย", await p.off("sec-room-full-approve"));
    await p.scroll("sec-room-full-scroll", 1);
    ok("แท็บเล็ต ห้องงาน: ท้ายใบปุ่มเปิด", !(await p.off("sec-room-full-approve")));
    await p.shot("19-tablet-room-full-end");
    await p.close();
  },
  /** ธีมสีเอง (custom themes) */
  async theme() {
    const p = await open("/secretary/inbox", { ls: { lekaa_themes: { themes: [{ id: "x", name: "ทะเล", accent: "#0e7490", tone: "gray" }], mainId: "x" } } });
    await p.wait(CARD);
    await p.tapIn(CARD, "อนุมัติงวดเงินเดือน", "sec-inbox-approve");
    await p.wait(`${D}-text`);
    await p.scroll(`${D}-scroll`, 1);
    await p.shot("20-theme-sheet-end");
    await p.close();
  },
  async landscape() {
    const p = await open("/secretary/inbox", { w: 844, h: 390 });
    await p.wait(CARD);
    await p.tapIn(CARD, "อนุมัติงวดเงินเดือน", "sec-inbox-approve");
    await p.wait(`${D}-text`);
    await p.shot("21-landscape-sheet");
    ok("แนวนอน: ปุ่มปิดก่อนเลื่อน", await p.off(`${D}-approve`));
    await p.scroll(`${D}-scroll`, 1);
    ok("แนวนอน: เลื่อนถึงท้ายแล้วเปิด", !(await p.off(`${D}-approve`)));
    await p.close();
  },
  async home() {
    for (const [n, o] of [["22-home-phone", {}], ["23-home-en", { lang: "en" }], ["24-home-tablet", { w: 1000, h: 750 }]]) {
      const p = await open("/secretary", o);
      await p.wait("sec-home-pending").catch(() => {});
      ok(`${n}: การ์ดรออนุมัติ`, await p.has("sec-home-pending"));
      await p.shot(n);
      await p.close();
    }
  },
  async access() {
    for (const [n, o] of [["25-access-phone", {}], ["26-access-en-dark", { lang: "en", dark: true }]]) {
      const p = await open("/secretary/settings/access", o);
      await p.wait("sec-access-row").catch(() => {});
      ok(`${n}: มีแถวระบบ`, await p.has("sec-access-row"));
      await p.shot(n);
      await p.close();
    }
  },
  /** ห้องของผู้ช่วยภายนอก (คีย์ · แอปที่เชื่อม) = ดูอย่างเดียว: การ์ดแสดงทั้งใบ ไม่มีปุ่มอนุมัติ ชี้ไปกล่องรออนุมัติ */
  async keyroom() {
    for (const [n, c, name] of [["27-key-room-view", SEED.conversations.key, "Claude"], ["34-grant-room-view", SEED.conversations.grant, "Claude Code"]]) {
      const p = await open(`/chat/${encodeURIComponent(c)}`);
      await p.wait("chat-proposal-open-inbox");
      const body = await p.page.evaluate(() => document.body.innerText);
      ok(`${n}: ไม่มีปุ่มอนุมัติ/ช่องพิมพ์ · การ์ดเห็นทั้งใบ · หัวจอบอกที่มา`, !(await p.has("chat-approve")) && !(await p.has("chat-approval-open")) && !(await p.page.$("textarea,input")) && /บรรทัดสุดท้ายของการ์ด/.test(body) && body.includes(`จากผู้ช่วยภายนอก · ${name}`));
      await p.shot(n);
      await p.close();
    }
  },
  /** ข้อเสนอจากแอปที่เชื่อม OAuth: ป้ายที่มา · ใบเต็ม · เบอร์ที่แถวปิดไว้เห็นในใบเต็ม */
  async grant() {
    const p = await open("/secretary/inbox");
    await p.wait(CARD);
    const m = await p.tapIn(CARD, "ปรับเงินเดือนประจำปี", "sec-inbox-approve");
    ok("แอปที่เชื่อม: แถว = อ่านและอนุมัติ", /อ่านและอนุมัติ/.test(m.label), m.label);
    await p.wait(`${D}-text`);
    ok("แอปที่เชื่อม: ใบเต็มมีที่มา + ปุ่มปิด", /จากผู้ช่วยภายนอก · Claude Code/.test(await p.text(`${D}-origin`)) && (await p.off(`${D}-approve`)));
    await p.shot("35-grant-sheet-top");
    await p.scroll(`${D}-scroll`, 1);
    ok("แอปที่เชื่อม: ท้ายใบปุ่มเปิด", !(await p.off(`${D}-approve`)));
    await p.tap(`${D}-close`);
    const q = await p.tapIn(CARD, "เพิ่มเบอร์ร้าน", "sec-inbox-approve");
    await p.wait(`${D}-text`);
    ok("แอปที่เชื่อม: ข้อความสั้นที่แถวปิดเบอร์ = เปิดใบเต็มเห็นเบอร์จริง · สั้นพอดีจอ = ปุ่มเปิด", /อ่านและอนุมัติ/.test(q.label) && /081-234-5678/.test(await p.text(`${D}-text`)) && !(await p.off(`${D}-approve`)) && (await db(SEED.ids.grantPii)) === "PENDING");
    await p.shot("36-grant-short-masked");
    await p.close();
  },
  // ── ฉากที่ลงมือจริง ──
  async short() {
    const p = await open("/secretary/inbox");
    await p.wait(CARD);
    const m = await p.tapIn(CARD, "เวลาเปิดร้าน", "sec-inbox-approve");
    await sleep(900);
    ok("การ์ดสั้น: แตะเดียว อนุมัติทันที", /^อนุมัติ$/.test(m.label.trim()) && (await db(SEED.ids.short)) === "EXECUTED", `${m.label} ${await db(SEED.ids.short)}`);
    await p.shot("07-short-card-approved");
    await p.close();
  },
  async dead() {
    const p = await open("/secretary/inbox");
    await p.wait(CARD);
    const m = await p.tapIn(CARD, "วิธีล้างอุปกรณ์", "sec-inbox-approve");
    ok("คีย์ถูกยกเลิก: ปุ่มอนุมัติปิด", m.off && (await db(SEED.ids.dead)) === "PENDING");
    const g = await p.tapIn(CARD, "วิธีจองทริป", "sec-inbox-approve");
    ok("แอปที่ถูกตัดการเชื่อม: ปุ่มอนุมัติปิด + บอกเหตุ", g.off && (await db(SEED.ids.deadGrant)) === "PENDING" && /จากผู้ช่วยภายนอก · Cursor/.test(await p.page.evaluate(() => document.body.innerText)));
    await p.shot("40-dead-grant-row");
    await p.close();
  },
  async approve() {
    const p = await open("/secretary/inbox");
    await p.wait(CARD);
    await p.tapIn(CARD, "อนุมัติงวดเงินเดือน", "sec-inbox-approve");
    await p.wait(`${D}-text`);
    await p.scroll(`${D}-scroll`, 1);
    await p.tap(`${D}-approve`);
    await sleep(900);
    ok("อ่านครบแล้วอนุมัติ = ลงมือจริง", (await db(SEED.ids.long)) === "EXECUTED", approvals(p).map((x) => x.body + "→" + x.status).join(" "));
    await p.close();
  },
  async destructive() {
    const p = await open("/secretary/inbox");
    await p.wait(CARD);
    await p.tapIn(CARD, "BCD รุ่นเก่า 1", "sec-inbox-approve");
    await p.wait(`${D}-text`);
    await p.scroll(`${D}-scroll`, 1);
    await p.tap(`${D}-approve`);
    await p.wait(C2);
    await sleep(500);
    ok("ยืนยันครั้งที่ 2: ทั้งใบ + ปุ่มปิดจนเลื่อนถึงท้าย", /บรรทัดสุดท้ายของการ์ด/.test(await p.text(`${C2}-text`)) && (await p.off(`${C2}-ok`)) && (await db(SEED.ids.destructive)) === "PENDING");
    await p.shot("05-confirm2x-top");
    await p.scroll(`${C2}-scroll`, 1);
    ok("ยืนยันครั้งที่ 2: ท้ายใบปุ่มเปิด", !(await p.off(`${C2}-ok`)));
    await p.shot("06-confirm2x-end");
    await p.tap(`${C2}-ok`);
    await sleep(900);
    ok("ยืนยันครบ 2 ครั้ง = ลงมือจริง", (await db(SEED.ids.destructive)) === "EXECUTED", approvals(p).map((x) => x.body + "→" + x.status).join(" "));
    await p.close();
  },
  async planApprove() {
    const p = await open("/secretary/inbox");
    await p.wait(CARD);
    await p.tapIn(CARD, "อนุมัติใบลา 5 ใบ", "sec-inbox-approve");
    await p.wait(`${D}-steps`);
    await p.scroll(`${D}-scroll`, 1);
    await p.tap(`${D}-approve`);
    await sleep(1500);
    ok("แผน: อ่านครบแล้วอนุมัติ = ทำครบ", (await db(SEED.ids.plan)) === "DONE", approvals(p).map((x) => x.body + "→" + x.status + " " + x.res.slice(0, 80)).join(" "));
    await p.close();
  },
  async room() {
    const p = await open(`/secretary/room/${SEED.roomId}`);
    await p.wait("sec-room-approval");
    await p.shot("28-room-cards");
    await p.tapIn("sec-room-approval", "ปฏิทินวันจ่าย", "sec-room-approve");
    await sleep(700);
    ok("ห้องงาน: การ์ดสั้นแตะเดียว", (await db(SEED.ids.roomShort)) === "EXECUTED", String(await db(SEED.ids.roomShort)));
    await p.tapIn("sec-room-approval", "จ่ายเงินเดือนงวดธันวาคม 2569", "sec-room-approve");
    await p.wait("sec-room-full-text");
    ok("ห้องงาน: การ์ดยาวเปิดใบเต็ม ปุ่มปิด ยังไม่ลงมือ", (await p.off("sec-room-full-approve")) && (await db(SEED.ids.roomLong)) === "PENDING");
    await p.shot("29-room-full");
    await p.scroll("sec-room-full-scroll", 1);
    await p.tap("sec-room-full-approve");
    await sleep(900);
    ok("ห้องงาน: อ่านครบ = ลงมือ", (await db(SEED.ids.roomLong)) === "EXECUTED", approvals(p).map((x) => x.body + "→" + x.status).join(" "));
    await p.close();
  },
  /** แอปใหม่ × เซิร์ฟเวอร์เก่า: แผนในห้องคีย์ — เซิร์ฟเวอร์เก่าไม่มีทางให้อ่านทุกขั้น ⇒ ปุ่มไม่เปิด (ไม่พัง) */
  async oldServerPlan() {
    const p = await open("/secretary/inbox");
    await p.wait(CARD);
    await p.tapIn(CARD, "อนุมัติใบลา 5 ใบ", "sec-inbox-approve");
    await p.wait(`${D}-problem`);
    ok("เซิร์ฟเวอร์เก่า: แผนอ่านเต็มไม่ได้ = ปุ่มปิด + บอกเหตุ", await p.off(`${D}-approve`), await p.text(`${D}-problem`));
    await p.shot("41-old-server-plan");
    await p.close();
  },
  /** แอป production 22 ธ.ค. 07:13Z (= main fd130d54c) × เซิร์ฟเวอร์ใหม่ — QC_DIST = export ของ main */
  async oldApp() {
    const p = await open("/secretary/inbox");
    await p.wait(CARD);
    await p.tapIn(CARD, "เวลาเปิดร้าน", "sec-inbox-approve");
    await sleep(900);
    ok("แอป production: การ์ดสั้นแตะเดียว", (await db(SEED.ids.short)) === "EXECUTED");
    await p.tapIn(CARD, "อนุมัติงวดเงินเดือน", "sec-inbox-approve");
    await p.wait(`${D}-text`);
    ok("แอป production: การ์ดยาวเปิดใบเต็มแบบเดิม ยังไม่ลงมือ", (await db(SEED.ids.long)) === "PENDING");
    await p.shot("37-prod-app-sheet");
    await p.tap(`${D}-approve`);
    await sleep(1200);
    ok("แอป production: อนุมัติจากใบเต็มได้", (await db(SEED.ids.long)) === "EXECUTED", approvals(p).map((x) => x.body + "→" + x.res.slice(0, 60)).join(" "));
    const g = await p.tapIn(CARD, "วิธีจองทริป", "sec-inbox-approve");
    ok("แอป production: ที่มาตาย = ปุ่มปิด", g.off && (await db(SEED.ids.deadGrant)) === "PENDING");
    await p.close();
    const r = await open(`/secretary/room/${SEED.roomId}`);
    await r.wait("sec-room-approval");
    await r.tapIn("sec-room-approval", "จ่ายเงินเดือนงวดธันวาคม 2569", "sec-room-approve");
    await sleep(1200);
    ok("แอป production ห้องงาน: การ์ดเห็นทั้งใบ แตะเดียวเหมือนเดิม", (await db(SEED.ids.roomLong)) === "EXECUTED", approvals(r).map((x) => x.body).join(" "));
    await r.close();
    const c = await open(`/chat/${encodeURIComponent(SEED.conversations.chat)}`);
    await sleep(1500);
    await c.page.evaluate(() => {
      const t = [...document.querySelectorAll("*")].filter((e) => e.childElementCount === 0 && e.textContent.trim() === "ยืนยัน").find((e) => {
        for (let n = e, k = 0; n && k < 5; n = n.parentElement, k++) if (n.innerText.includes("BCD รุ่นเก่า 3") && !n.innerText.includes("BCD รุ่นเก่า 2")) return true;
        return false;
      });
      t?.setAttribute("data-qcmark", "1");
      t?.scrollIntoView({ block: "center" });
    });
    await c.page.click("[data-qcmark]").catch(() => {}); // แอปรุ่นนี้: งานลบถาวรแตะ 2 จังหวะ (arm → ยิง)
    await sleep(500);
    await c.page.click("[data-qcmark]").catch(() => {});
    await sleep(1500);
    ok("แอป production แชทเดิม: การ์ดยาวถูกปฏิเสธ + ข้อความชี้กล่องรออนุมัติ · ยังรออยู่", approvals(c).length === 1 && (await db(SEED.ids.chatLong)) === "PENDING" && /กล่องรออนุมัติ/.test(await c.page.evaluate(() => document.body.innerText)), approvals(c).map((x) => x.path + x.body).join());
    await c.page.evaluate(() => [...document.querySelectorAll("*")].find((e) => e.childElementCount === 0 && /อัปเดตแอปเลขา/.test(e.textContent))?.scrollIntoView({ block: "center" }));
    await c.shot("39-prod-app-chat-refused");
    await c.close();
  },
  async chat() {
    const p = await open(`/chat/${encodeURIComponent(SEED.conversations.chat)}`);
    await p.wait("chat-approve");
    await p.shot("30-chat-cards");
    await p.tapIn("chat-approval-open", "BCD รุ่นเก่า 3", "chat-approve");
    await p.wait("chat-full-text");
    ok("แชทเดิม: การ์ดยาวเปิดใบเต็ม ปุ่มปิด", await p.off("chat-full-approve"));
    await p.shot("31-chat-full");
    await p.scroll("chat-full-scroll", 1);
    await p.tap("chat-full-approve");
    await p.wait("chat-confirm2x");
    ok("แชทเดิม: ยืนยันครั้งที่ 2 ทั้งใบ", (await p.off("chat-confirm2x-ok")) && (await db(SEED.ids.chatLong)) === "PENDING");
    await p.scroll("chat-confirm2x-scroll", 1);
    await p.tap("chat-confirm2x-ok");
    await sleep(900);
    ok("แชทเดิม: ลงมือจริง", (await db(SEED.ids.chatLong)) === "EXECUTED", approvals(p).map((x) => x.body + "→" + x.status).join(" "));
    // การ์ดสั้นแบบลบถาวร: แตะ → ชีตยืนยันสั้น (พอดีจอ = ปุ่มเปิดเลย)
    await p.tap("chat-approve");
    await p.wait("chat-confirm2x");
    await sleep(300);
    ok("แชทเดิม: ลบถาวรสั้น = ชีตยืนยันเห็นครบ ปุ่มเปิดทันที", !(await p.off("chat-confirm2x-ok")) && (await db(SEED.ids.shortDestructive)) === "PENDING");
    await p.shot("32-confirm2x-short");
    await p.tap("chat-confirm2x-ok");
    await sleep(900);
    ok("แชทเดิม: ลบถาวรสั้นลงมือ", (await db(SEED.ids.shortDestructive)) === "EXECUTED");
    await p.shot("33-chat-done");
    await p.close();
  },
};
let failed = false;
try {
  for (const n of only ? only.split(",") : Object.keys(SCENES).filter((x) => !/^old/.test(x))) {
    console.log(`── ${n}`);
    await SCENES[n]().catch((e) => ok(`ฉาก ${n}`, false, String(e.message).slice(0, 200)));
  }
} finally {
  failed = checks.some((c) => !c.ok);
  console.log(`\nผ่าน ${checks.filter((c) => c.ok).length}/${checks.length}`);
  await browser.close();
  server.close();
  for (const d of [UDD, `/tmp/snap-private-tmp/snap.chromium/tmp/chr-cards-${process.pid}`]) rmSync(d, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
