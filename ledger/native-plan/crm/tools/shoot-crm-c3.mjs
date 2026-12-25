// ถ่ายภาพจอ CRM native (C3) บน Expo web — คัดลอกแอป → session เป็น localStorage → expo export --platform web --dev → chromium ดักคำขอ shark.in.th ตอบด้วยข้อมูลจำลอง
// ใช้ (จากรากรีโป worktree):
//   ISO_MEM=8G bash scripts/iso.sh env QC_PREPARE=1 node ledger/native-plan/crm/tools/shoot-crm-c3.mjs
//   bash scripts/iso.sh env QC_PREPARE=1 QC_SKIP_EXPORT=1 SHOTS=Deals,Deal node ledger/native-plan/crm/tools/shoot-crm-c3.mjs
// ตัวแปร: QC_COPY (/tmp/crm-c3-shoot/app) · QC_OUT (<repo>/ledger/native-plan/crm/c3-shots) · QC_PORT (4781) · SHOTS (คั่น ,)
import puppeteer from "/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";
import { execSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, readlinkSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "../../../..");
const REPO_MOBILE = join(REPO, "apps/mobile");
const OUT = resolve(process.env.QC_OUT ?? join(HERE, "../c3-shots"));
const MOCK = join(HERE, "../mockups/png");
const COPY = process.env.QC_COPY ?? "/tmp/crm-c3-shoot/app";
const PORT = Number(process.env.QC_PORT ?? 4781);
const NOW = "2024-12-25T09:00:00+07:00"; // ปฏิทิน 2024 ตามแบบ: ศ. 27 / จ. 30 ธ.ค.
mkdirSync(OUT, { recursive: true });

// ───────── ข้อมูลจำลอง (ชุดเดียวกับ mockups/gen.py) ─────────
const SYS = "crm1";
const STAGES = [
  { id: "s1", name: "ลูกค้าใหม่", kind: "OPEN" },
  { id: "s2", name: "เสนอราคา", kind: "OPEN" },
  { id: "s3", name: "ต่อรอง", kind: "OPEN" },
  { id: "s4", name: "ชนะ", kind: "WON" },
  { id: "s5", name: "แพ้", kind: "LOST" },
];
const T = (s) => new Date(s).toISOString();
const dl = (id, title, company, contact, baht, owner, o = {}) => ({ id, title, companyName: company, contactName: contact, valueSatang: baht * 100, ownerName: owner, stalledAt: o.stalled ? T(o.stalled) : null, nextActivityAt: o.next ? T(o.next) : null, stale: !!o.stalled, kind: "OPEN" });
const COLS = () => [
  { stageId: "s1", name: "ลูกค้าใหม่", kind: "OPEN", probability: 10, count: 4, sumSatang: 22400000, cards: [
    dl("n1", "ทริปบริษัทประจำปี", "อันดามัน ทัวร์", null, 60000, "ธนา", { next: "2024-12-26T10:00:00+07:00" }),
    dl("n2", "คอร์ส Advanced 2 คน", null, "คุณเจน", 28000, "ธนา"),
    dl("n3", "ทริปครอบครัว 5 คน", null, "คุณอาทิตย์", 40000, "ธนา", { next: "2024-12-27T10:00:00+07:00" }),
    dl("n4", "ทริปรีสอร์ตสิมิลัน 6 คน", null, "คุณนิดา", 96000, "ธนา", { next: "2024-12-28T10:00:00+07:00" }) ] },
  { stageId: "s2", name: "เสนอราคา", kind: "OPEN", probability: 30, count: 3, sumSatang: 21800000, cards: [
    dl("d1", "ทริปดำน้ำกรุ๊ป 12 คน", "อันดามัน ทัวร์", "คุณมานพ", 96000, "ธนา", { next: "2024-12-25T14:00:00+07:00" }),
    dl("d2", "คอร์ส Open Water 4 คน", null, "คุณศิริพร", 62000, "ธนา", { stalled: "2024-12-16T09:00:00+07:00", next: "2024-12-26T10:00:00+07:00" }),
    dl("d3", "เช่าเรือเหมาลำ 2 วัน", "บลูโอเชียน จำกัด", "คุณเค็น", 60000, "ปุ๊ก", { next: "2024-12-27T10:00:00+07:00" }) ] },
  { stageId: "s3", name: "ต่อรอง", kind: "OPEN", probability: 60, count: 2, sumSatang: 17000000, cards: [
    dl("g1", "แพ็กเกจโรงเรียน 30 คน", "ภูเก็ต อินเตอร์ สคูล", null, 135000, "ธนา", { next: "2024-12-30T10:00:00+07:00" }),
    dl("g2", "ทริปถ่ายภาพใต้น้ำ", null, "คุณวิทยา", 35000, "ธนา", { next: "2024-12-24T10:00:00+07:00" }) ] },
  { stageId: "s4", name: "ชนะ", kind: "WON", probability: 100, count: 6, sumSatang: 31200000, cards: [
    ["w1", "คอร์ส Rescue 3 คน", "คุณเค็น", 45000], ["w2", "ทริปบริษัท ออโรร่า", null, 60000], ["w3", "คอร์ส Divemaster", "คุณปรีชา", 50000], ["w4", "ทริปสิมิลัน 4 วัน", "คุณอนุชา", 52000], ["w5", "เช่าเรือรับปริญญา", "คุณมะลิ", 55000], ["w6", "ทริปคู่รัก", "คุณพิมพ์", 50000],
  ].map(([id, t, c, b]) => ({ ...dl(id, t, null, c, b, "ธนา"), kind: "WON" })) },
  { stageId: "s5", name: "แพ้", kind: "LOST", probability: 0, count: 3, sumSatang: 9000000, cards: [
    ["x1", "ทริปกรุ๊ปโรงเรียนเก่า", "คุณสุเทพ", 40000], ["x2", "คอร์ส Open Water 2 คน", "คุณแพร", 30000], ["x3", "เช่าเรือวันเดียว", "คุณโอ๊ต", 20000],
  ].map(([id, t, c, b]) => ({ ...dl(id, t, null, c, b, "ธนา"), kind: "LOST" })) },
];
const EXTRA_LOST = { ...dl("x4", "ทริปของคนอื่น", null, "คุณหนึ่ง", 15000, "ปุ๊ก"), kind: "LOST" };
const LOST_REASONS = ["ราคาสูงไป", "เลือกเจ้าอื่น", "เลื่อนไม่มีกำหนด", "ติดต่อไม่ได้", "อื่น ๆ"].map((label, i) => ({ id: `r${i + 1}`, label }));
const FIELDS = [
  { key: "expectedCloseAt", label: "คาดว่าปิดได้", type: "DATE", choices: [], fillable: true },
  { key: "budget", label: "งบของลูกค้า", type: "MONEY", choices: [], fillable: true },
];
const FOUND = [{ id: "c1", name: "คุณมานพ ศรีสุข", companyName: "อันดามัน ทัวร์" }, { id: "c2", name: "คุณศิริพร ใจดี", companyName: null }, { id: "c3", name: "คุณเค็น ทานากะ", companyName: "บลูโอเชียน จำกัด" }];
const ME = { user: { id: "u1", email: "qc@example.com", name: "ธนา", phone: "0800000000" }, memberships: [{ tenantId: "t1", name: "SHARK DIVE", role: "OWNER", logoUrl: null, businessType: null, branding: null }] };
const sysList = (label) => ({ items: [{ key: "s-crm1", kind: "system", code: "CRM", href: `/app/sys/${SYS}`, label, badge: 0 }] });

// ───────── จอที่ถ่าย ─────────
// name = ชื่อไฟล์ผลลัพธ์ · mock = ชื่อภาพแบบ (ทำภาพคู่) · mode: dark · lang · tab · mockApi: {empty|hang|e500|move403|need|lostNoReason}
const P = { w: 390, h: 844, dsf: 2 }, TB = { w: 1180, h: 820, dsf: 1.5 };
const D = "/crm/n/d/d1?sys=crm1";
const SHOTS = [
  { name: "Deals", mock: "Deals", route: "/crm/n?sys=crm1&col=1", steps: [{ wait: "crm.deals.card.d1" }, { sleep: 800 }] },
  { name: "DealDrag", mock: "DealDrag", route: "/crm/n?sys=crm1&col=1&demoDrag=1&demoOver=2", steps: [{ wait: "crm.deals.lifted" }, { sleep: 1800 }] },
  { name: "Deal", mock: "Deal", route: D, steps: [{ wait: "crm.deal.title" }, { sleep: 700 }] },
  { name: "DealMoved", mock: "DealMoved", route: D, steps: [{ wait: "crm.deal.title" }, { tap: "crm.deal.stage.2" }, { wait: "crm.deal.undo" }, { sleep: 500 }] },
  { name: "LostSheet", mock: "LostSheet", route: D, steps: [{ wait: "crm.deal.title" }, { tap: "crm.deal.stage.4" }, { wait: "crm.move.reason.r1" }, { sleep: 700 }] },
  { name: "StageNeed", mock: "StageNeed", route: D, mockApi: "need", steps: [{ wait: "crm.deal.title" }, { tap: "crm.deal.stage.2" }, { wait: "crm.move.need.budget" }, { click: "crm.move.need.budget" }, { sleep: 700 }] },
  { name: "WonSheet", route: D, steps: [{ wait: "crm.deal.title" }, { tap: "crm.deal.stage.3" }, { wait: "crm.move.won-save" }, { sleep: 700 }] },
  { name: "NewDeal", mock: "NewDeal", route: "/crm/n/new-deal?sys=crm1", steps: [{ wait: "crm.new-deal.title" }, { tap: "crm.new-deal.customer" }, { wait: "crm.pick.search" }, { type: ["crm.pick.search", "มานพ"] }, { tap: "crm.pick.contact.c1" }, { sleep: 600 }, { type: ["crm.new-deal.title", "ทริปดำน้ำ 2 วัน"] }, { sleep: 500 }] },
  { name: "Empty", mock: "Empty", route: "/crm/n?sys=crm1", mockApi: "empty", sysLabel: "CRM (ลูกค้า/ดีล)", steps: [{ wait: "crm.deals.empty" }, { sleep: 600 }] },
  { name: "Loading", route: "/crm/n?sys=crm1", mockApi: "hang", steps: [{ wait: "crm.deals.loading" }, { sleep: 1500 }], noReady: true },
  { name: "LoadError", route: "/crm/n?sys=crm1", mockApi: "e500", steps: [{ wait: "crm.deals.load-error" }, { sleep: 600 }] },
  { name: "Denied403", route: D, mockApi: "move403", steps: [{ wait: "crm.deal.title" }, { tap: "crm.deal.stage.2" }, { wait: "crm.deal.error" }, { sleep: 600 }] },
  { name: "DealsDark", mock: "DealsDark", mode: "dark", route: "/crm/n?sys=crm1&col=1", steps: [{ wait: "crm.deals.card.d1" }, { sleep: 800 }] },
  { name: "DealDark", mock: "DealDark", mode: "dark", route: D, steps: [{ wait: "crm.deal.title" }, { sleep: 700 }] },
  { name: "Deals-en", lang: "en", route: "/crm/n?sys=crm1&col=1", steps: [{ wait: "crm.deals.card.d1" }, { sleep: 800 }] },
  { name: "Deal-en", lang: "en", route: D, steps: [{ wait: "crm.deal.title" }, { sleep: 700 }] },
  { name: "NewDeal-en", lang: "en", route: "/crm/n/new-deal?sys=crm1", steps: [{ wait: "crm.new-deal.title" }, { tap: "crm.new-deal.customer" }, { wait: "crm.pick.search" }, { type: ["crm.pick.search", "Manop"] }, { tap: "crm.pick.contact.c1" }, { sleep: 600 }, { type: ["crm.new-deal.title", "Two-day dive trip"] }, { sleep: 500 }] },
  { name: "TabDeals", mock: "TabDeals", tab: true, route: "/crm/n?sys=crm1&col=1", steps: [{ wait: "crm.deals.card.d1" }, { sleep: 1000 }] },
  { name: "TabDealOpen", mock: "TabDealOpen", tab: true, route: "/crm/n?sys=crm1&col=1", steps: [{ wait: "crm.deals.card.d1" }, { sleep: 800 }, { tap: "crm.deals.card.d1" }, { wait: "crm.deal.title" }, { sleep: 1200 }] },
  { name: "TabDeals-scrolled", tab: true, route: "/crm/n?sys=crm1&col=1", steps: [{ wait: "crm.deals.card.d1" }, { sleep: 1000 }, { scroll: "crm.deals.stage.3" }, { sleep: 800 }] },
  { name: "LateReject", route: "/crm/n?sys=crm1&col=1", mockApi: "lateReject", steps: [{ wait: "crm.deals.card.d1" }, { tap: "crm.deals.card.d1" }, { wait: "crm.deal.title" }, { tap: "crm.deal.stage.2" }, { wait: "crm.deal.undo" }, { tap: "crm.deal.back" }, { sleep: 4200 }] },
  { name: "TabLateReject", tab: true, route: "/crm/n?sys=crm1&col=1", mockApi: "lateReject", steps: [{ wait: "crm.deals.card.d1" }, { sleep: 800 }, { tap: "crm.deals.card.d1" }, { wait: "crm.deal.title" }, { sleep: 800 }, { tap: "crm.deal.stage.2" }, { wait: "crm.deal.undo" }, { tap: "crm.deal.back" }, { sleep: 800 }, { shotNow: "TabLateReject-closed" }, { sleep: 3600 }] },
  { name: "NewDealStuck", route: "/crm/n/new-deal?sys=crm1", mockApi: "pipe500once", steps: [{ wait: "crm.new-deal.stuck" }, { sleep: 600 }] },
  { name: "NewDealRetried", route: "/crm/n/new-deal?sys=crm1", mockApi: "pipe500once", steps: [{ wait: "crm.new-deal.stuck" }, { tap: "crm.new-deal.retry" }, { sleep: 1500 }, { tap: "crm.new-deal.customer" }, { wait: "crm.pick.search" }, { type: ["crm.pick.search", "มานพ"] }, { tap: "crm.pick.contact.c1" }, { sleep: 600 }, { type: ["crm.new-deal.title", "ทริปดำน้ำ 2 วัน"] }, { sleep: 500 }] },
  { name: "Need409Plain", route: D, mockApi: "need409plain", steps: [{ wait: "crm.deal.title" }, { tap: "crm.deal.stage.2" }, { sleep: 2500 }] },
  { name: "MineEmptyTeamHas", route: "/crm/n?sys=crm1&col=1", mockApi: "mineEmpty", steps: [{ sleep: 3500 }] },
  { name: "TabMineEmptyTeamHas", tab: true, route: "/crm/n?sys=crm1&col=1", mockApi: "mineEmpty", steps: [{ sleep: 3500 }] },
  { name: "TabDealsDark", mock: "TabDealsDark", tab: true, mode: "dark", route: "/crm/n?sys=crm1&col=1", steps: [{ wait: "crm.deals.card.d1" }, { sleep: 1000 }] },
];
const ONLY = process.env.SHOTS ? new Set(process.env.SHOTS.split(",").map((s) => s.trim())) : null;

const SESSION_WEB = `// QC ONLY PATCH: web export ไม่มี SecureStore → localStorage
const get = async (k: string) => (typeof localStorage === "undefined" ? null : localStorage.getItem(k));
const set = async (k: string, v: string) => { if (typeof localStorage !== "undefined") localStorage.setItem(k, v); };
const del = async (k: string) => { if (typeof localStorage !== "undefined") localStorage.removeItem(k); };
export const getToken = () => get("shark_token");
export const setToken = (t: string) => set("shark_token", t);
export const getTenantId = () => get("shark_tenant");
export const setTenantId = (id: string) => set("shark_tenant", id);
export const getCachedBrand = () => get("shark_brand");
export const setCachedBrand = (json: string) => set("shark_brand", json);
export async function clearSession(): Promise<void> { await del("shark_token"); await del("shark_tenant"); await del("shark_brand"); }
`;

function prepare() {
  const sh = (cmd, cwd) => execSync(cmd, { cwd, stdio: "inherit", env: { ...process.env, CI: "1", EXPO_PUBLIC_QC: "1" } });
  mkdirSync(COPY, { recursive: true });
  sh(`rsync -a --delete --exclude node_modules --exclude dist --exclude .expo --exclude 'credentials*' --exclude 'qc/shots*' "${REPO_MOBILE}/" "${COPY}/"`);
  if (!existsSync(join(COPY, "node_modules"))) symlinkSync(readlinkSync(join(REPO_MOBILE, "node_modules")), join(COPY, "node_modules"), "dir");
  writeFileSync(join(COPY, "src/lib/session.ts"), SESSION_WEB);
  const loginPath = join(COPY, "app/login.tsx");
  const login = readFileSync(loginPath, "utf8");
  if (!login.includes("QC ONLY PATCH")) writeFileSync(loginPath, login.replace(/GoogleSignin\.configure\(\{[\s\S]*?\}\);/, (m) => `// QC ONLY PATCH\ntry {\n  ${m}\n} catch {\n  /* web */\n}`));
  sh("npx expo export --platform web --dev --output-dir dist --clear", COPY);
}

const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".otf": "font/otf", ".woff": "font/woff", ".woff2": "font/woff2", ".map": "application/json" };
function serve(dir, port) {
  return new Promise((ok) => {
    const s = createServer((req, res) => {
      const u = new URL(req.url ?? "/", "http://x");
      let f = join(dir, decodeURIComponent(u.pathname));
      if (!f.startsWith(dir) || !existsSync(f) || statSync(f).isDirectory()) f = join(dir, "index.html");
      res.writeHead(200, { "content-type": MIME[extname(f)] ?? "application/octet-stream" });
      res.end(readFileSync(f));
    });
    s.listen(port, "127.0.0.1", () => ok(s));
  });
}

let server = null;
if (process.env.QC_PREPARE === "1") {
  if (process.env.QC_SKIP_EXPORT !== "1") prepare();
  server = await serve(join(COPY, "dist"), PORT);
}
const BASE = process.env.QC_BASE ?? `http://127.0.0.1:${PORT}`;
const UDD = `/tmp/crm-c3-shoot/chr-${process.pid}`;
mkdirSync("/tmp/crm-c3-shoot", { recursive: true });
const browser = await puppeteer.launch({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none", "--hide-scrollbars", `--user-data-dir=${UDD}`] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS" };

const results = [];
try {
  for (const spec of SHOTS) {
    if (ONLY && !ONLY.has(spec.name)) continue;
    const size = spec.tab ? TB : P;
    const dark = spec.mode === "dark";
    const page = await browser.newPage();
    await page.setViewport({ width: size.w, height: size.h, deviceScaleFactor: size.dsf });
    await page.emulateTimezone("Asia/Bangkok");
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }]);
    await page.setRequestInterception(true);
    const unmocked = [], consoleErr = [], reqs = [], errors = [];
    const cols = COLS();
    let pipeFailed = false;
    const mineCols = () => structuredClone(cols);
    const teamCols = () => { const c = structuredClone(cols); c[4].cards.push(EXTRA_LOST); c[4].count = 5; c[4].sumSatang = 10500000; return c; };
    const find = (id) => { for (const c of cols) { const k = c.cards.find((q) => q.id === id); if (k) return { c, k }; } return null; };
    page.on("request", (req) => {
      const u = new URL(req.url());
      if (u.host !== "shark.in.th") return void req.continue();
      const j = (status, body) => req.respond({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
      const m = req.method(), p = u.pathname;
      if (m === "OPTIONS") return req.respond({ status: 204, headers: cors, body: "" });
      reqs.push(`${m} ${p}${u.search}`);
      if (p === "/api/mobile/me") return j(200, ME);
      if (p === "/api/mobile/secretary/systems") return j(200, sysList(spec.sysLabel ?? "ขายทริปและคอร์ส"));
      const K = "/api/mobile/v1/crm";
      if (!p.startsWith(K)) { unmocked.push(`${m} ${p}`); return j(404, { error: { code: "not_found" } }); }
      const r = p.slice(K.length), ok = (data) => j(200, { data });
      let x;
      if (m === "GET" && r === "/deals/owners") return ok({ items: [{ id: "u1", name: "ธนา", me: true }, { id: "u3", name: "ปุ๊ก", me: false }] });
      if (m === "GET" && r === "/deals/board") {
        if (spec.mockApi === "hang") return;
        if (spec.mockApi === "e500") return j(500, { error: { code: "internal", message_th: "ขัดข้อง" } });
        const own = u.searchParams.get("owner");
        if (spec.mockApi === "mineEmpty" && own) { const z = mineCols(); for (const c of z) { c.cards = []; c.count = 0; c.sumSatang = 0; } return ok({ pipeline: { id: "p1", name: "ขาย", isDefault: true, archivedAt: null, stages: STAGES }, columns: z }); }
        const src = own ? mineCols() : teamCols();
        if (spec.mockApi === "empty") for (const c of src) { c.cards = []; c.count = 0; c.sumSatang = 0; }
        return ok({ pipeline: { id: "p1", name: "ขาย", isDefault: true, archivedAt: null, stages: STAGES }, columns: src.map((c) => ({ ...c })) });
      }
      if (m === "GET" && (x = /^\/deals\/([^/]+)$/.exec(r)) && !["lost-reasons", "stage-fields", "owners", "board"].includes(x[1])) {
        const f = find(x[1]);
        if (!f) return j(404, { error: { code: "not_found", message_th: "ไม่พบดีล" } });
        const k = f.k;
        return ok({ deal: { id: k.id, title: k.title, valueSatang: k.valueSatang, stageId: f.c.stageId, expectedCloseAt: "2024-12-30", nextStep: "ส่งราคาแพ็กเกจรวมที่พัก" }, stages: STAGES, lines: [1, 2, 3], timeline: [1, 2, 3, 4, 5, 6, 7, 8], company: k.companyName ? { name: k.companyName } : null, contact: { id: "c1", name: k.contactName === "คุณมานพ" ? "คุณมานพ ศรีสุข" : (k.contactName ?? "คุณมานพ ศรีสุข") }, owner: { name: k.ownerName }, lostReason: null });
      }
      if (m === "GET" && r === "/activities") return ok({ items: [{ id: "a1", type: "TASK", title: "โทรยืนยันจำนวนคน", dueAt: T("2024-12-25T14:00:00+07:00"), startAt: null, doneAt: null }], nextCursor: null });
      if (m === "GET" && r !== "/contacts/search" && /^\/contacts\/[^/]+$/.test(r)) return ok({ contact: { phone: "081 234 5678" } });
      if (m === "GET" && r === "/deals/lost-reasons") return ok({ items: LOST_REASONS });
      if (m === "GET" && r === "/deals/stage-fields") return ok({ items: FIELDS });
      if (m === "GET" && r === "/pipelines" && spec.mockApi === "pipe500once" && !pipeFailed) { pipeFailed = true; return j(500, { error: { code: "internal", message_th: "ขัดข้อง" } }); }
      if (m === "GET" && r === "/pipelines") return ok({ items: [{ id: "p1", name: "ขาย", isDefault: true, archivedAt: null, openDeals: 9, stages: STAGES.map((s, i) => ({ ...s, sortOrder: i })) }] });
      if (m === "GET" && r === "/contacts/search") return ok({ items: FOUND, nextCursor: null });
      if (m === "PUT" && (x = /^\/deals\/([^/]+)\/stage$/.exec(r))) {
        const body = JSON.parse(req.postData() ?? "{}");
        if (spec.mockApi === "move403") return j(403, { error: { code: "scope_missing", message_th: "ไม่มีสิทธิ์ทำรายการนี้", message_en: "No permission" } });
        if (spec.mockApi === "lateReject") return void setTimeout(() => j(422, { error: { code: "validation", message_th: "ย้ายดีลนี้ไปขั้นนั้นไม่ได้", message_en: "Cannot move" } }), 2200);
        if (spec.mockApi === "need409plain") return j(409, { error: { code: "stage_requirements", message_th: "ขั้นนี้ต้องกรอกข้อมูลที่ระบบอ่านชื่อช่องให้ไม่ได้ก่อน", message_en: "Required fields missing", hint: "see stage settings" } });
        if (spec.mockApi === "need" && !body.requireFieldsValues) return j(409, { error: { code: "stage_requirements", message_th: "ขั้นนี้ต้องมีข้อมูลก่อน", message_en: "Missing", hint: "missing: expectedCloseAt, budget" } });
        const f = find(x[1]), to = cols.find((c) => c.stageId === body.stageId);
        if (f && to && f.c !== to) { f.c.cards = f.c.cards.filter((q) => q !== f.k); f.c.count--; f.c.sumSatang -= f.k.valueSatang; to.cards.unshift({ ...f.k, kind: to.kind, stalledAt: null }); to.count++; to.sumSatang += f.k.valueSatang; }
        return ok({ dealId: x[1], deal: { id: x[1] } });
      }
      if (m === "POST" && r === "/deals") return ok({ dealId: "n9" });
      if (m === "POST" && /^\/activities/.test(r)) return ok({ ok: true });
      unmocked.push(`${m} ${r}`);
      return j(404, { error: { code: "not_found" } });
    });
    await page.evaluateOnNewDocument(
      (mode, lang, nowIso) => {
        localStorage.clear();
        localStorage.setItem("shark_theme", mode);
        localStorage.setItem("shark_token", "qc-mock");
        localStorage.setItem("shark_tenant", "t1");
        localStorage.setItem("shark_lang", lang);
        const RD = Date;
        const delta = RD.parse(nowIso) - RD.now();
        class FD extends RD {
          constructor(...a) { if (a.length === 0) super(RD.now() + delta); else super(...a); }
          static now() { return RD.now() + delta; }
        }
        globalThis.Date = FD;
      },
      dark ? "dark" : "light",
      spec.lang ?? "th",
      NOW,
    );
    page.on("pageerror", (e) => errors.push("pageerror: " + String(e.message).slice(0, 300)));
    page.on("console", (msg) => { if (msg.type() === "error") consoleErr.push(msg.text().slice(0, 300)); });
    await page.goto(BASE + spec.route, { waitUntil: spec.mockApi === "hang" ? "domcontentloaded" : "networkidle0", timeout: 90000 }).catch((e) => errors.push("goto " + String(e.message).slice(0, 100)));
    await sleep(spec.mockApi === "hang" ? 1500 : 4000);
    for (const st of spec.steps ?? []) {
      try {
        const sel = (id) => `[data-testid="${id}"]`;
        if (st.wait) await page.waitForSelector(sel(st.wait), { timeout: 25000 });
        if (st.tap) { await page.waitForSelector(sel(st.tap), { timeout: 20000 }); await page.click(sel(st.tap)); await sleep(700); }
        if (st.click) { await page.waitForSelector(sel(st.click), { timeout: 20000 }); await page.click(sel(st.click)); await sleep(300); }
        if (st.type) { await page.waitForSelector(sel(st.type[0]), { timeout: 20000 }); await page.click(sel(st.type[0])); await page.type(sel(st.type[0]), st.type[1]); await sleep(500); }
        if (st.scroll) { const r = await page.evaluate((id) => { const root = document.querySelector(`[data-testid="${id}"]`); if (!root) return "noroot"; const out = []; for (const e of [root, ...root.querySelectorAll("*")]) { if (e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY)) { e.scrollTop = e.scrollHeight; out.push(`${e.clientHeight}/${e.scrollHeight}`); } } return out.join(",") || "noscrollable"; }, st.scroll); errors.push("info scroll " + r); }
        if (st.clickAt) { await page.mouse.click(st.clickAt[0], st.clickAt[1]); await sleep(700); }
        if (st.shotNow) await page.screenshot({ path: join(OUT, `${st.shotNow}.png`) });
        if (st.sleep) await sleep(st.sleep);
      } catch (e) { errors.push("step " + JSON.stringify(st) + " " + String(e.message).slice(0, 100)); }
    }
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await sleep(600);
    await page.screenshot({ path: join(OUT, `${spec.name}.png`) });
    const texts = String(await page.evaluate(() => document.body.innerText).catch(() => "")).slice(0, 700).replace(/\n+/g, " | ");
    await page.close();
    results.push({ name: spec.name, errors, consoleErr: [...new Set(consoleErr)], unmocked: [...new Set(unmocked)], texts });
    console.log(`${errors.length ? "FAIL" : "ok  "} ${spec.name}${errors.length ? " · " + errors.join(" | ") : ""}${unmocked.length ? " · unmocked: " + [...new Set(unmocked)].join(",") : ""}`);
  }
} finally {
  await browser.close();
  if (server) server.close();
}
writeFileSync(join(OUT, "summary.json"), JSON.stringify({ generatedAt: new Date().toISOString(), now: NOW, results }, null, 1));

// ───────── ภาพคู่: ซ้าย = แบบ · ขวา = จอจริง ─────────
for (const s of SHOTS) {
  if (!s.mock || (ONLY && !ONLY.has(s.name))) continue;
  const a = join(MOCK, `${s.mock}.png`), b = join(OUT, `${s.name}.png`);
  if (!existsSync(a) || !existsSync(b)) continue;
  execSync(`convert "${a}" -background gray50 -gravity east -splice 8x0 "${b}" +append "${join(OUT, `pair-${s.name}.png`)}"`);
}
