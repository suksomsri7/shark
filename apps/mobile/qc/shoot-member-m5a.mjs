// ถ่ายภาพจอสมาชิก native (M5a) บน Expo web — แบบเดียวกับ shoot-kanban-k4.mjs · mock คำขอ shark.in.th ทั้งหมดในเบราว์เซอร์ (ไม่มีข้อมูลจำลองในโค้ดจริง)
// ใช้ (จากรากรีโป):
//   bash scripts/iso.sh env QC_PREPARE=1 node apps/mobile/qc/shoot-member-m5a.mjs                      (export --dev + ถ่ายทุกภาพ)
//   bash scripts/iso.sh env QC_PREPARE=1 QC_SKIP_EXPORT=1 SHOTS=home-phone-light-th node apps/mobile/qc/shoot-member-m5a.mjs
// ตัวแปร: QC_COPY (ปริยาย /root/qc-shark-mobile-m5a) · QC_OUT (ปริยาย <repo>/ledger/native-plan/member/m5a-shots) · QC_PORT (4742) · SHOTS (คั่น ,)
import puppeteer from "/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js";
import { execSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_MOBILE = resolve(HERE, "..");
const OUT = resolve(process.env.QC_OUT ?? join(REPO_MOBILE, "../../ledger/native-plan/member/m5a-shots"));
const COPY = process.env.QC_COPY ?? "/root/qc-shark-mobile-m5a";
const BASE_MODULES = process.env.QC_NODE_MODULES ?? "/root/projects/shark-in-th/apps/mobile/node_modules";
const PORT = Number(process.env.QC_PORT ?? 4742);
const NOW = "2026-12-24T09:00:00+07:00";
mkdirSync(OUT, { recursive: true });

// ───────── ข้อมูล mock ─────────
const SYS = "ms1";
const TIER = (n) => ({ id: "t" + n, key: n, name: n, color: "AMBER" });
const M = {
  m1: { id: "m1", memberCode: "M-00124", name: "สมหญิง ใจดี", phoneMasked: "081-xxx-4412", tier: TIER("ทอง"), points: 1240, status: "ACTIVE" },
  m2: { id: "m2", memberCode: "M-00131", name: "ธนา วงศ์ทอง", phoneMasked: "089-xxx-0901", tier: TIER("ทั่วไป"), points: 80, status: "ACTIVE" },
  m3: { id: "m3", memberCode: "M-00140", name: "มาลี ศรีสุข", phoneMasked: "086-xxx-7731", tier: TIER("เงิน"), points: 410, status: "ACTIVE" },
};
const CARDS = [
  { id: "c1", name: "บัตรกาแฟ ครบ 10 ฟรี 1", slots: 10, pinRequired: false, rewardKind: "REWARD", rewardConfig: {}, active: true, ruleConfig: { allowStaffScan: true } },
  { id: "c2", name: "บัตรขนมปัง ครบ 8 รับ 50 แต้ม", slots: 8, pinRequired: true, rewardKind: "POINTS", rewardConfig: { points: 50 }, active: true, ruleConfig: { allowStaffScan: true } },
];
const PROG = [{ cardId: "c1", name: "บัตรกาแฟ ครบ 10 ฟรี 1", slots: 10, stamps: 7, cycle: 1 }, { cardId: "c2", name: "บัตรขนมปัง", slots: 8, stamps: 3, cycle: 1 }];
const REDS = () => [
  { id: "r1", code: "RC-1001", qrCode: "QR-1001", rewardName: "กาแฟฟรี 1 แก้ว", memberName: "สมหญิง ใจดี", status: "PENDING", createdAt: "2026-12-23T10:00:00+07:00", expiresAt: "2027-01-23T10:00:00+07:00" },
  { id: "r2", code: "RC-1002", qrCode: "QR-1002", rewardName: "แก้วน้ำร้าน", memberName: "ธนา วงศ์ทอง", status: "PENDING", createdAt: "2026-12-20T10:00:00+07:00", expiresAt: "2027-01-20T10:00:00+07:00" },
  { id: "r3", code: "RC-1003", qrCode: "QR-1003", rewardName: "เค้ก 1 ชิ้น", memberName: "มาลี ศรีสุข", status: "PENDING", createdAt: "2026-12-19T10:00:00+07:00", expiresAt: "2026-12-25T18:00:00+07:00" },
];
const WALLET = { points: { balance: 1240, expiringSoon: [] }, vouchers: [], coupons: [], giftCards: [{ id: "g1", numberMasked: "GC-xxxx", balanceSatang: 50000, expiresAt: null, status: "ACTIVE" }], rewardsPending: [{ redemptionId: "r1", rewardName: "กาแฟฟรี 1 แก้ว", qrCode: "QR-1001", expiresAt: null }, { redemptionId: "r4", rewardName: "ส่วนลดเครื่องดื่ม 20 บาท", qrCode: "QR-1004", expiresAt: "2026-12-31T18:00:00+07:00" }], stamps: [], tierBenefits: {}, paidPlan: null };
const LAYOUT = { sections: [
  { id: "s0", key: "system", label: "ข้อมูลส่วนตัว", sensitive: false, fields: [
    { id: "f1", key: "firstName", label: "ชื่อ", type: "TEXT", required: false, isSystem: true, systemKey: "firstName", sensitive: false, options: {} },
    { id: "f2", key: "email", label: "อีเมล", type: "TEXT", required: false, isSystem: true, systemKey: "email", sensitive: false, options: {} },
    { id: "f3", key: "birthDate", label: "วันเกิด", type: "DATE", required: false, isSystem: true, systemKey: "birthDate", sensitive: false, options: {} } ] },
  { id: "s1", key: "shop", label: "ข้อมูลร้าน", sensitive: false, fields: [
    { id: "f4", key: "size", label: "ไซซ์เสื้อ", type: "SELECT", required: false, isSystem: false, systemKey: null, sensitive: false, options: { choices: [{ value: "S", label: "S" }, { value: "M", label: "M" }, { value: "L", label: "L" }] } },
    { id: "f5", key: "note", label: "หมายเหตุพิเศษ", type: "LONG_TEXT", required: false, isSystem: false, systemKey: null, sensitive: false, options: {} },
    { id: "f6", key: "files", label: "ไฟล์แนบ", type: "FILE", required: false, isSystem: false, systemKey: null, sensitive: false, options: {} } ] } ] };
const ME = { user: { id: "u1", email: "qc@example.com", name: "ธนา", phone: "0800000000" }, memberships: [{ tenantId: "t1", name: "SHARK DIVE", role: "OWNER", logoUrl: null, businessType: null, branding: null }] };
const SYSTEMS = { items: [{ key: "s-ms1", kind: "system", code: "MEMBER", href: `/app/sys/${SYS}`, label: "สมาชิก", badge: 0 }] };

// ───────── จอที่ถ่าย ─────────
// steps: {wait} {tap} {type:[testID,text]} {sleep}
const P = { w: 390, h: 844 }, T = { w: 1180, h: 820 };
const mk = (screen, route, steps, o = {}) => ["light", "dark"].filter((m) => !o.only || o.only.includes(m)).flatMap((mode) => [["th"], ...(o.en ? [["en"]] : [])].map(([lang]) => ({ name: `${screen}-${o.tab ? "tablet" : "phone"}-${mode}-${lang}`, route, dark: mode === "dark", lang, tab: !!o.tab, flags: o.flags ?? {}, steps })));
const D = `?sys=${SYS}`;
const SHOTS = [
  ...mk("home", `/member${D}`, [{ wait: "member.home.scan" }, { wait: "member.home.recent.m1" }], { en: true }),
  ...mk("detail", `/member/m1${D}`, [{ wait: "member.detail.earn" }, { wait: "member.detail.stat.points" }, { sleep: 600 }], { en: true }),
  ...mk("earn", `/member/m1${D}`, [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "1200"] }, { wait: "member.earn.submit" }, { sleep: 1500 }]),
  ...mk("stamp", `/member/m1${D}`, [{ wait: "member.detail.stamp" }, { tap: "member.detail.stamp" }, { wait: "member.stamp.submit" }, { sleep: 700 }]),
  ...mk("fulfil", `/member/fulfil${D}`, [{ wait: "member.fulfil.item.r1" }, { tap: "member.fulfil.item.r1" }, { wait: "member.fulfil.detail" }, { sleep: 500 }]),
  ...mk("new", `/member/new${D}`, [{ wait: "member.new.name" }, { type: ["member.new.name", "มาลี ศรีสุข"] }, { type: ["member.new.phone", "0812345678"] }, { tap: "member.new.more" }, { wait: "member.new.field.size.M" }, { sleep: 600 }]),
  // สถานะ
  { name: "home-empty-phone-light-th", route: `/member${D}`, flags: { emptyHome: 1 }, steps: [{ wait: "member.home.empty" }] },
  { name: "home-error-phone-light-th", route: `/member${D}`, flags: { errHome: 1 }, steps: [{ wait: "member.home.load-error" }] },
  { name: "home-noresult-phone-light-th", route: `/member${D}`, steps: [{ wait: "member.home.search" }, { type: ["member.home.search", "ไม่มีคนนี้"] }, { wait: "member.home.no-result" }] },
  { name: "detail-denied-phone-light-th", route: `/member/m1${D}`, flags: { denied: 1 }, steps: [{ wait: "member.detail.load-error" }] },
  { name: "new-dup-phone-light-th", route: `/member/new${D}`, steps: [{ wait: "member.new.name" }, { type: ["member.new.name", "สมหญิง"] }, { type: ["member.new.phone", "0814444412"] }, { tap: "member.new.submit" }, { wait: "member.new.dup" }, { sleep: 400 }] },
  { name: "fulfil-cancel-phone-light-th", route: `/member/fulfil${D}`, steps: [{ wait: "member.fulfil.item.r1" }, { tap: "member.fulfil.item.r1" }, { tap: "member.fulfil.cancel" }, { wait: "member.fulfil.cancel-box" }, { sleep: 400 }] },
  { name: "stamp-done-phone-light-th", route: `/member/m1${D}`, steps: [{ wait: "member.detail.stamp" }, { tap: "member.detail.stamp" }, { wait: "member.stamp.submit" }, { tap: "member.stamp.submit" }, { wait: "member.detail.toast" }, { sleep: 600 }] },
  // แท็บเล็ต 1024+ (สว่าง)
  { name: "home-tablet-light-th", route: `/member${D}&pick=m1`, tab: true, flags: {}, steps: [{ wait: "member.detail.earn" }, { wait: "member.home.recent.m1" }, { sleep: 800 }] },
  { name: "earn-tablet-light-th", route: `/member${D}&pick=m1`, tab: true, flags: {}, steps: [{ wait: "member.detail.earn" }, { tap: "member.detail.earn" }, { wait: "member.earn.amount" }, { type: ["member.earn.amount", "1200"] }, { sleep: 1500 }] },
  { name: "fulfil-tablet-light-th", route: `/member/fulfil${D}`, tab: true, flags: {}, steps: [{ wait: "member.fulfil.item.r1" }, { tap: "member.fulfil.item.r1" }, { sleep: 600 }] },
  { name: "new-tablet-light-th", route: `/member/new${D}`, tab: true, flags: {}, steps: [{ wait: "member.new.name" }, { sleep: 500 }] },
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
  if (!existsSync(join(COPY, "node_modules"))) symlinkSync(BASE_MODULES, join(COPY, "node_modules"), "dir");
  writeFileSync(join(COPY, "src/lib/session.ts"), SESSION_WEB);
  const loginPath = join(COPY, "app/login.tsx");
  const login = readFileSync(loginPath, "utf8");
  if (!login.includes("QC ONLY PATCH")) writeFileSync(loginPath, login.replace(/GoogleSignin\.configure\(\{[\s\S]*?\}\);/, (m) => `// QC ONLY PATCH\ntry {\n  ${m}\n} catch {\n  /* web */\n}`));
  sh("npx expo export --platform web --dev --output-dir dist --clear", COPY);
}

const MIME = { ".html": "text/html; charset=utf-8", ".js": "application/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".ttf": "font/ttf" };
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
const UDD = `/tmp/chr-m5a-${process.pid}`;
const browser = await puppeteer.launch({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none", "--hide-scrollbars", `--user-data-dir=${UDD}`] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS" };

const results = [];
try {
  for (const spec of SHOTS) {
    if (ONLY && !ONLY.has(spec.name)) continue;
    const size = spec.tab ? T : P;
    const flags = spec.flags ?? {};
    const page = await browser.newPage();
    await page.setViewport({ width: size.w, height: size.h, deviceScaleFactor: 2 });
    await page.emulateTimezone("Asia/Bangkok");
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: spec.dark ? "dark" : "light" }]);
    await page.setRequestInterception(true);
    const unmocked = [], consoleErr = [], calls = [];
    let reds = REDS();
    page.on("request", (req) => {
      const u = new URL(req.url());
      if (u.host !== "shark.in.th") return void req.continue();
      const j = (status, body) => req.respond({ status, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
      const m = req.method(), p = u.pathname;
      if (m === "OPTIONS") return req.respond({ status: 204, headers: cors, body: "" });
      if (p === "/api/mobile/me") return j(200, ME);
      if (p === "/api/mobile/secretary/systems") return j(200, SYSTEMS);
      const K = "/api/mobile/v1/member";
      if (!p.startsWith(K)) { unmocked.push(`${m} ${p}`); return j(404, { error: "not_found" }); }
      const r = p.slice(K.length), q = u.searchParams;
      const body = m === "POST" ? JSON.parse(req.postData() ?? "{}") : null;
      calls.push(`${m} ${r}${body ? " " + JSON.stringify(body).slice(0, 80) : ""}`);
      const ok = (data) => j(200, { data, requestId: "q" });
      let x;
      if (flags.denied && /^\/members\/[^/]+$/.test(r)) return j(404, { error: { code: "not_found", message_th: "ไม่พบ" } });
      if (flags.errHome && (r === "/members/brief" || r === "/rewards/redemptions")) return j(500, { error: { code: "internal", message_th: "เซิร์ฟเวอร์ขัดข้อง ลองใหม่อีกครั้ง", message_en: "Server error" } });
      if (m === "GET" && r === "/members/brief") return ok({ items: (q.get("ids") ?? "").split(",").map((i) => M[i]).filter(Boolean), total: 0 });
      if (m === "GET" && r === "/members/search") {
        const s = q.get("q") ?? "";
        return ok({ items: Object.values(M).filter((v) => v.name.includes(s) || v.memberCode.includes(s)), total: 0 });
      }
      if (m === "GET" && (x = /^\/members\/([^/]+)$/.exec(r))) return M[x[1]] ? ok({ profile: M[x[1]], stats: { points: M[x[1]].points }, sections: [] }) : j(404, { error: { code: "not_found" } });
      if (m === "GET" && /\/wallet$/.test(r)) return ok(WALLET);
      if (m === "GET" && /\/stamps$/.test(r)) return ok({ items: PROG, total: 2 });
      if (m === "GET" && r === "/stamps/cards") return ok({ items: CARDS, total: 2 });
      if (m === "POST" && r === "/points/quote-earn") { const baht = (body.cart?.netSatang ?? 0) / 100; return ok({ points: Math.floor(baht / 10), breakdown: [{ kind: "BASE", points: Math.floor(baht / 10), note: "10 บาท = 1 แต้ม" }, { kind: "TIER", points: 0, note: "ระดับทองคูณ 1" }], base: { satang: 1000, points: 1 } }); }
      if (m === "POST" && /\/points\/credit$/.test(r)) return ok({ applied: true, ledgerId: "l1", balance: 1360 });
      if (m === "POST" && /\/stamps$/.test(r)) return ok({ progressId: "p1", stamps: 8, cycle: 1, completed: false, eventId: "ev1" });
      if (m === "GET" && r === "/rewards/redemptions") return ok({ items: flags.emptyHome ? [] : reds, total: reds.length });
      if (m === "GET" && r === "/rewards/redemptions/lookup") return ok(null);
      if (m === "POST" && (x = /^\/rewards\/redemptions\/([^/]+)\/(fulfil|cancel)$/.exec(r))) { reds = reds.filter((v) => v.id !== x[1]); return ok({ ok: true }); }
      if (m === "GET" && r === "/fields/layout") return ok(LAYOUT);
      if (m === "POST" && r === "/members") return body.phone === "0814444412" ? ok({ created: false, customerId: "m1", memberCode: "M-00124", duplicate: M.m1 }) : ok({ created: true, customerId: "m9", memberCode: "M-9" });
      unmocked.push(`${m} ${p}`);
      return j(404, { error: { code: "not_found" } });
    });
    await page.evaluateOnNewDocument(
      (mode, lang, nowIso, recents) => {
        localStorage.clear();
        localStorage.setItem("shark_theme", mode);
        localStorage.setItem("shark_token", "qc-mock");
        localStorage.setItem("shark_tenant", "t1");
        localStorage.setItem("shark_lang", lang);
        localStorage.setItem("lekha_member_recent_t1", JSON.stringify(recents));
        const RD = Date;
        const delta = RD.parse(nowIso) - RD.now();
        class FD extends RD {
          constructor(...a) { if (a.length === 0) super(RD.now() + delta); else super(...a); }
          static now() { return RD.now() + delta; }
        }
        globalThis.Date = FD;
      },
      spec.dark ? "dark" : "light",
      spec.lang ?? "th",
      NOW,
      flags.emptyHome ? [] : ["m1", "m2", "m3"],
    );
    const errors = [];
    page.on("pageerror", (e) => errors.push("pageerror: " + String(e.message).slice(0, 300)));
    page.on("console", (msg) => { if (msg.type() === "error") consoleErr.push(msg.text().slice(0, 300)); });
    await page.goto(BASE + spec.route, { waitUntil: "networkidle0", timeout: 90000 }).catch((e) => errors.push("goto " + String(e.message).slice(0, 100)));
    await sleep(4000);
    for (const st of spec.steps ?? []) {
      try {
        if (st.wait) await page.waitForSelector(`[data-testid="${st.wait}"]`, { timeout: 25000 });
        if (st.tap) { await page.waitForSelector(`[data-testid="${st.tap}"]`, { timeout: 20000 }); await page.click(`[data-testid="${st.tap}"]`); await sleep(700); }
        if (st.type) { const el = await page.waitForSelector(`[data-testid="${st.type[0]}"]`, { timeout: 20000 }); await el.click(); await page.keyboard.type(st.type[1], { delay: 30 }); await sleep(400); }
        if (st.sleep) await sleep(st.sleep);
      } catch (e) { errors.push("step " + JSON.stringify(st) + " " + String(e.message).slice(0, 100)); }
    }
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await sleep(800);
    await page.screenshot({ path: join(OUT, `${spec.name}.png`) });
    const texts = String(await page.evaluate(() => document.body.innerText).catch(() => "")).slice(0, 700).replace(/\n+/g, " | ");
    await page.close();
    results.push({ name: spec.name, errors, consoleErr: [...new Set(consoleErr)], unmocked: [...new Set(unmocked)], calls, texts });
    console.log(`${errors.length ? "FAIL" : "ok  "} ${spec.name}${errors.length ? " · " + errors.join(" | ") : ""}${unmocked.length ? " · unmocked: " + [...new Set(unmocked)].join(",") : ""}`);
  }
} finally {
  await browser.close();
  if (server) server.close();
  rmSync(UDD, { recursive: true, force: true });
}
writeFileSync(join(OUT, "summary.json"), JSON.stringify({ generatedAt: new Date().toISOString(), now: NOW, results }, null, 1));
