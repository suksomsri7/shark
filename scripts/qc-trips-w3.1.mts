// QC — TRIPS W3.1 · embed.js: ปุ่ม · ฝังทั้งหน้า · ปฏิทินที่ว่าง · จำกัดโดเมน · ปรับสูงอัตโนมัติ (ชุดตรวจของผู้สร้าง r1 · 9 ธ.ค. 2569)
// ใบ ledger/trips-briefs/W3.1.md §7 + มติผู้คุมรอบ 1 (J1–J4 · N1–N8) + 10 ข้อสำคัญของผู้ตรวจความปลอดภัย (scratchpad/w3.1-security-review.md — ป้าย ★1…★10 ในชื่อข้อ)
//
// ป้ายระดับ: [pure] ฟังก์ชันบริสุทธิ์ · [code] อ่านซอร์ส · [proxy] เรียก proxy() ในโพรเซส (NextRequest · ไม่ต้องมีเซิร์ฟเวอร์) · [route] เรียก GET ของ route ตรง (ฐาน QC)
//            [http] ยิงเซิร์ฟเวอร์ QC (--base · ไม่มี ⇒ SKIP) · [browser] chromium (puppeteer-core) บนหน้าแม่ต่างต้นทางจริง (HTTPS ของตัวเอง + host-resolver-rules)
// กลุ่ม: E /embed.js · K บัตรฝัง (pure) · P proxy · M ทางเข้า /embed · L กิ่งฝังใน root layout · C /cal · V ตัวนับช่อง · B เบราว์เซอร์ · G ภาพหัวตอบก่อน/หลัง
// ผล: PASS · FAIL · SKIP (ต้องมี --base) — FAIL ⇒ exit 1 · ไม่มีข้องบบรรทัด (TRIPS-PROCESS-LEAN)
// ภาพหัวตอบ "ก่อน" (build ก่อนใบ · ledger/trips-probes/w3.1/before.json + before-inproc.json) เก็บด้วย scripts/probe-trips-w3.1-snap.mts — ชุดนี้เก็บ "หลัง" ด้วยตัวเดียวกันแล้วเทียบทุกตัวอักษร
//   กฎตัด (ที่เดียว · trips-w15-v8 V8_DROP_HDR + normV8): หัว date/etag/set-cookie/content-length/x-nextjs-*/keep-alive/connection/transfer-encoding · HTML: buildId · ชื่อไฟล์ static · nonce · ก้อน RSC เรียงแถว
// 🔴 ฐาน QC เท่านั้น (loadTripsQcEnv) · ร้าน seed andaman-dive: โดเมนฝังของหน่วยทัวร์ = shop-w31qc.com ชั่วคราว (ORACLE-EDIT W3.2: แถว TripEmbedDomain VERIFIED ของชุดนี้เอง · ลบใน finally · มีแถวเดิม ⇒ หยุด ไม่ทับ)
//    ตัวนับเปิดดูตรวจด้วยตัวดัก SQL (ไม่เขียน TripLinkStat ของร้าน seed) · เบราว์เซอร์ไม่ถือที่ (ไม่กดถือที่ในร้าน seed)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-w3.1.mts [--base http://127.0.0.1:3243] [--shots scratchpad/w3.1/shots]
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHmac, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createServer as createHttpsServer, type Server as HttpsServer } from "node:https";
import { request as httpRequest } from "node:http";
import { gzipSync } from "node:zlib";
import { AsyncLocalStorage } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import * as FX from "./trips-fixture.mjs";
import { SNAP_EXTRA_INPROC, SNAP_NEW_HTTP, SNAP_SHOP, SNAP_PRODUCT, buildIdOf, inprocSnap, inprocWith, mintPass, oldProxy, snap, snapNew, type InprocRow, type SnapRow } from "./probe-trips-w3.1-snap.mjs";

const LABEL = "qc-trips-w3.1";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
const argv = process.argv.slice(2);
const argOf = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const BASE_URL = (argOf("--base") ?? "").replace(/\/+$/, "");
const SHOTS = argOf("--shots") ? join(ROOT, argOf("--shots")!) : null;
if (BASE_URL && new URL(BASE_URL).port === "3215") { console.error("🔴 :3215 คือ server ของ CRM"); process.exit(2); }

// ═══════════════ harness (แบบ qc-trips-w1.5b) ═══════════════
type Res = "PASS" | "FAIL" | "SKIP";
type Rec = Record<string, unknown>;
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class Skip extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 300); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const needBase = () => { if (!BASE_URL) throw new Skip("ต้องมี --base (เซิร์ฟเวอร์ QC)"); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "SKIP" ? "SKIP: " : ""}${why}` : ""}`);
};
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  try { await fn(); record(id, name, "PASS", ""); } catch (e) {
    record(id, name, e instanceof Skip ? "SKIP" : "FAIL", e instanceof AssertFail || e instanceof Skip ? e.message : `throw: ${errMsg(e)}`);
  }
};
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.replace(/-\d+$/, "") === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length}`); };
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ═══════════════ ค่าคงที่ ═══════════════
const SHOP = SNAP_SHOP; // andaman-dive
const PRODUCT = SNAP_PRODUCT; // racha-yai-day-trip
const DIVE_TENANT = FX.SHOP_DIVE.tenant.id;
const UNIT = FX.SHOP_DIVE.units.trips.id;
// ORACLE-EDIT W3.2 (รอบตรวจซ้ำ W3.2a · มติรอบ 3 K6): bookFramePolicy กรองรูปโดเมน S5 ตอนอ่าน (TLD ภายในเช่น .example ไม่เข้า frame-ancestors) ⇒ โดเมนร้านของฟิกซ์เจอร์ = shop-w31qc.com
//   (ทุกจุดที่เคยเป็น shop.example · ไม่มีการยิงจริง: เบราว์เซอร์ใช้ host-resolver-rules · ตัวอื่นเป็น proxy/route ในโพรเซส)
const ALLOWED = "https://shop-w31qc.com";
const EMBED_KEY = "trips.public.embedDomains";
const SECRET = process.env.SESSION_SECRET ?? "";
const nowSec = () => Math.floor(Date.now() / 1000);
let ipN = Number.parseInt(randomBytes(2).toString("hex"), 16) % 200;
const nextIp = () => { ipN++; return `100.73.${(ipN >> 8) & 255}.${ipN & 255}`; };

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => (await pool.query<T>(sql, params)).rows;

// ═══════════════ โมดูลของใบ ═══════════════
type AnyFn = (...a: unknown[]) => unknown;
const PASS_MOD = (await import("@/lib/platform/trips-embed-pass")) as unknown as Record<string, unknown>;
const SCRIPT_MOD = (await import("@/lib/platform/trips-embed-script")) as unknown as Record<string, unknown>;
const pf = (n: string) => PASS_MOD[n] as AnyFn;
const EMBED_SCRIPT = String(SCRIPT_MOD.EMBED_SCRIPT);
const embedFrameScript = SCRIPT_MOD.embedFrameScript as (o: string) => string;
const cookieName = (slug: string) => `__Host-tep-${slug}`;

// proxy ในโพรเซส
type ProxyFn = (r: unknown) => Promise<Response> | Response;
const { NextRequest } = (await import("next/server")) as unknown as { NextRequest: new (u: string, i?: RequestInit) => unknown };
const proxyMod = (await import("@/proxy")) as unknown as { proxy: ProxyFn };
async function px(path: string, h: Record<string, string> = {}, host = "shark.in.th"): Promise<{ hdr: Record<string, string>; cookies: string[] }> {
  const r = await proxyMod.proxy(new NextRequest(`https://${host}${path}`, { headers: { host, ...h } }));
  const hdr: Record<string, string> = {};
  r.headers.forEach((v, k) => { if (k !== "set-cookie") hdr[k] = v; });
  const cookies = (r.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [];
  return { hdr, cookies };
}
const passCookie = (slug: string, v: string) => `${cookieName(slug)}=${v}`;
const IFR = { "sec-fetch-dest": "iframe" };
const isDeny = (x: { hdr: Record<string, string> }) => x.hdr["x-frame-options"] === "DENY" && !("content-security-policy" in x.hdr) && !("x-middleware-request-x-shark-book-embed" in x.hdr);
const isEmbed = (x: { hdr: Record<string, string> }, origin: string) => !("x-frame-options" in x.hdr) && x.hdr["content-security-policy"] === `frame-ancestors ${origin}` && x.hdr["x-middleware-request-x-shark-book-embed"] === origin;

// ═══════════════ fixture: โดเมนฝังของร้าน seed (แถวของชุดนี้เอง) ═══════════════
let fxRowId: string | null = null;
let fxErr = "";
// ORACLE-EDIT W3.2 (รอบตรวจซ้ำ W3.2a · มติ S9): แหล่งนโยบายฝังย้ายจากค่าตั้งไปตาราง TripEmbedDomain (เฉพาะ VERIFIED) ⇒ ฟิกซ์เจอร์ = แถว VERIFIED ของ shop-w31qc.com
//   (แถวของชุดนี้เอง id ขึ้นต้น w31qc_ · nextCheckAt ไกล ⇒ งานตรวจไม่หยิบ · ลบใน finally · มีแถว shop-w31qc.com ของหน่วย seed อยู่ก่อน ⇒ หยุด ไม่ทับ) — ข้อยืนยันของข้ออื่นคงเดิม
const EMBED_TABLE = "TripEmbedDomain";
async function fixtureOn(): Promise<void> {
  await q(`DELETE FROM "${EMBED_TABLE}" WHERE "unitId" = $1 AND id LIKE 'w31qc_%'`, [UNIT]); // ของชุดนี้ที่ค้างจากรอบที่ตาย
  const prev = await q<{ id: string }>(`SELECT id FROM "${EMBED_TABLE}" WHERE "unitId" = $1 AND host = 'shop-w31qc.com'`, [UNIT]);
  if (prev.length) { fxErr = `มีแถว ${EMBED_TABLE} shop-w31qc.com ของหน่วย seed อยู่แล้ว (${prev.map((x) => x.id).join(",")}) — ไม่ทับ`; return; }
  const id = `w31qc_${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
  await q(`INSERT INTO "${EMBED_TABLE}" (id, "tenantId", "unitId", host, token, status, method, "verifiedAt", "nextCheckAt", "failStreak", "createdById", "createdAt", "updatedAt")
    VALUES ($1, $2, $3, 'shop-w31qc.com', $4, 'VERIFIED', 'TXT', NOW(), '2099-01-01', 0, 'qc', NOW(), NOW())`, [id, DIVE_TENANT, UNIT, randomBytes(16).toString("base64url")]);
  fxRowId = id;
}
async function fixtureOff(): Promise<void> {
  if (fxRowId) await q(`DELETE FROM "${EMBED_TABLE}" WHERE id = $1`, [fxRowId]);
  fxRowId = null;
}
const needFx = () => ok(!fxErr && fxRowId, `fixture: ${fxErr || "ไม่ได้ตั้ง"}`);

// ═══════════════ route /embed ในโพรเซส ═══════════════
type RouteGet = (req: unknown, ctx: { params: Promise<{ shop: string }> }) => Promise<Response>;
const embedRoute = (await import("@/app/embed/[shop]/route")) as unknown as { GET: RouteGet };
const scriptRoute = (await import("@/app/embed.js/route")) as unknown as { GET: (...a: unknown[]) => Response | Promise<Response> };
type Got = { status: number; body: string; hdr: Record<string, string>; cookies: string[] };
async function embedGet(shop: string, qs: string, ip = nextIp()): Promise<Got> {
  const r = await embedRoute.GET(new NextRequest(`https://shark.in.th/embed/${shop}${qs}`, { headers: { "x-forwarded-for": ip, "user-agent": "Mozilla/5.0 qc", "sec-fetch-dest": "iframe" } }), { params: Promise.resolve({ shop }) });
  const hdr: Record<string, string> = {};
  r.headers.forEach((v, k) => { if (k !== "set-cookie") hdr[k] = v; });
  return { status: r.status, body: await r.text(), hdr, cookies: (r.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie?.() ?? [] };
}
const qsOf = (o: Record<string, string>) => `?${new URLSearchParams(o).toString()}`;

// ═══════════════ HTTP ═══════════════
type HGot = { status: number; body: string; headers: Headers };
async function hget(path: string, h: Record<string, string> = {}): Promise<HGot> {
  const r = await fetch(`${BASE_URL}${path}`, { headers: { "x-forwarded-for": nextIp(), ...h }, redirect: "manual", signal: AbortSignal.timeout(90_000) });
  return { status: r.status, body: await r.text(), headers: r.headers };
}

// ═══════════════ เบราว์เซอร์: HTTPS ของตัวเอง (หน้าแม่ shop-w31qc.com / evil.example + app.test → เซิร์ฟเวอร์ QC) ═══════════════
type Frame = { url(): string; evaluate<T>(f: string): Promise<T>; name(): string };
type Pg = {
  goto(u: string, o?: object): Promise<unknown>; evaluate<T>(f: string): Promise<T>; setViewport(v: object): Promise<void>; close(): Promise<void>; frames(): Frame[];
  screenshot(o: object): Promise<unknown>; keyboard: { press(k: string): Promise<void> }; click(sel: string): Promise<void>; on(ev: string, cb: (x: unknown) => void): void;
  waitForSelector(sel: string, o?: object): Promise<unknown>;
};
type Br = { newPage(): Promise<Pg>; close(): Promise<void>; createBrowserContext(): Promise<{ newPage(): Promise<Pg>; close(): Promise<void> }> };
let browser: Br | null = null;
let tls: HttpsServer | null = null;
let tlsPort = 0;
let tlsDir = "";
const profile = `/tmp/chr-qc-w31-${process.pid}`;
const pages = new Map<string, string>(); // path → html ของหน้าแม่
const APP = "https://app.test";
let browserIp = nextIp();
async function startTls(): Promise<void> {
  if (tls) return;
  tlsDir = mkdtempSync(join(tmpdir(), "w31-tls-"));
  execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", join(tlsDir, "k.pem"), "-out", join(tlsDir, "c.pem"), "-days", "2", "-subj", "/CN=qc-w31",
    "-addext", "subjectAltName=DNS:app.test,DNS:shop-w31qc.com,DNS:evil.example"], { stdio: "ignore" });
  const base = new URL(BASE_URL);
  tls = createHttpsServer({ key: readFileSync(join(tlsDir, "k.pem")), cert: readFileSync(join(tlsDir, "c.pem")) }, (req, res) => {
    const host = String(req.headers.host ?? "").split(":")[0];
    if (host === "app.test") {
      const headers = { ...req.headers, host: "app.test", "x-forwarded-for": browserIp };
      const up = httpRequest({ host: base.hostname, port: base.port, path: req.url, method: req.method, headers }, (u) => { res.writeHead(u.statusCode ?? 502, u.rawHeaders); u.pipe(res); });
      up.on("error", () => { res.writeHead(502); res.end(); });
      req.pipe(up);
      return;
    }
    if (String(req.url).startsWith("/favicon.ico")) { res.writeHead(204); res.end(); return; }
    const html = pages.get(`${host}${String(req.url).split("?")[0]}`);
    if (html === undefined) { res.writeHead(404, { "content-type": "text/plain" }); res.end("nf"); return; }
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    res.end(html);
  });
  await new Promise<void>((r) => tls!.listen(0, "127.0.0.1", () => r()));
  tlsPort = (tls.address() as { port: number }).port;
}
async function br(): Promise<Br> {
  if (browser) return browser;
  await startTls();
  const pptr = (await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string)) as unknown as { default: { launch(o: object): Promise<Br> } };
  browser = await pptr.default.launch({
    executablePath: "/usr/bin/chromium-browser",
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=${profile}`, "--ignore-certificate-errors",
      `--host-resolver-rules=MAP app.test 127.0.0.1:${tlsPort},MAP shop-w31qc.com 127.0.0.1:${tlsPort},MAP evil.example 127.0.0.1:${tlsPort}`],
  });
  return browser;
}
const parentHtml = (title: string, tags: string) => `<!doctype html><html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>` +
  `<body style="margin:0;font-family:system-ui,sans-serif;background:#f4f1ea"><header style="padding:16px 20px;background:#123;color:#fff">ร้านตัวอย่าง (หน้าเว็บของร้าน · ${title})</header><main style="padding:16px 20px;max-width:1100px;margin:0 auto">${tags}</main></body></html>`;
const tag = (attrs: Record<string, string>) => `<script src="${APP}/embed.js" ${Object.entries(attrs).map(([k, v]) => `data-${k}="${v.replace(/"/g, "&quot;")}"`).join(" ")}></script>`;
async function openParent(host: string, path: string, html: string, w: number, ctx?: { newPage(): Promise<Pg> }): Promise<{ p: Pg; errs: string[] }> {
  pages.set(`${host}${path}`, html);
  const p = ctx ? await ctx.newPage() : await (await br()).newPage();
  const errs: string[] = [];
  p.on("pageerror", (e) => errs.push(`pageerror ${errMsg(e)}`));
  p.on("console", (m) => { const x = m as { type(): string; text(): string }; if (x.type() === "error") errs.push(x.text().slice(0, 160)); });
  p.on("response", (r) => { const x = r as { url(): string; status(): number }; if (x.status() >= 400) errs.push(`HTTP ${x.status()} ${x.url().slice(0, 120)}`); });
  await p.setViewport({ width: w, height: 900, deviceScaleFactor: 1 });
  await p.goto(`https://${host}${path}`, { waitUntil: "networkidle0", timeout: 90_000 });
  return { p, errs };
}
const appFrame = (p: Pg) => p.frames().find((f) => f.url().startsWith(APP));
async function waitFor<T>(fn: () => Promise<T | null | undefined | false>, ms: number, what: string): Promise<T> {
  const t0 = Date.now();
  for (;;) { const v = await fn().catch(() => null); if (v) return v as T; if (Date.now() - t0 > ms) throw new AssertFail(`รอ ${what} เกิน ${ms} ms`); await sleep(150); }
}
async function shot(p: Pg, name: string): Promise<void> {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  await p.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: true });
}

// ═══════════════ เริ่ม ═══════════════
let exitCode = 1;
try {
  console.log(`\n===== ${LABEL} · ${new Date().toISOString()} · base=${BASE_URL || "(ไม่มี)"} =====`);
  try { await fixtureOn(); } catch (e) { fxErr = errMsg(e); }

  // ═══════════════ E. /embed.js ═══════════════
  console.log("\n── E: /embed.js ──");
  await st("E-1", "[route] 200 · text/javascript; charset=utf-8 · nosniff · Cache-Control ตามใบ · CORP cross-origin", async () => {
    const r = await scriptRoute.GET();
    eq([r.status, r.headers.get("content-type"), r.headers.get("x-content-type-options"), r.headers.get("cache-control"), r.headers.get("cross-origin-resource-policy")],
      [200, "text/javascript; charset=utf-8", "nosniff", "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400", "cross-origin"], "หัว");
    eq(await r.text(), EMBED_SCRIPT, "เนื้อ = EMBED_SCRIPT");
  });
  await st("E-2", "[code] route ไม่อ่านฐาน/พารามิเตอร์/หัวคำขอ (GET ไม่มีอาร์กิวเมนต์ · ไม่มี import ฐาน/trips-public)", () => {
    const src = stripComments(read("src/app/embed.js/route.ts"));
    ok(/export function GET\(\)/.test(src), "GET ต้องไม่รับอาร์กิวเมนต์");
    ok(!/prisma|@\/lib\/core|trips-public|searchParams|headers\(\)|cookies\(\)/.test(src), "มีการอ่านฐาน/คำขอ");
  });
  await st("E-3", "[http] ไบต์เดียวกันทุกคำขอ: ไม่มี/มี query · ?shop=ร้านมี/ไม่มี · หัวต่างกัน ⇒ sha เดียวกัน = EMBED_SCRIPT", async () => {
    needBase();
    const variants = ["/embed.js", "/embed.js?shop=andaman-dive", "/embed.js?shop=no-such-shop-w31", "/embed.js?v=2&x=%3Cscript%3E"];
    const bodies = new Set<string>();
    for (const v of variants) { const r = await hget(v, { referer: "https://evil.example/" }); eq(r.status, 200, v); bodies.add(r.body); ok(r.headers.get("content-type") === "text/javascript; charset=utf-8", `${v} content-type ${r.headers.get("content-type")}`); }
    eq(bodies.size, 1, "จำนวนแบบของเนื้อ");
    eq([...bodies][0], EMBED_SCRIPT, "เนื้อ");
  });
  await st("E-4", "[pure] ขนาด ≤ 6 KB ดิบ · ≤ 2.5 KB gzip", () => {
    const raw = Buffer.byteLength(EMBED_SCRIPT), gz = gzipSync(Buffer.from(EMBED_SCRIPT), { level: 9 }).length;
    ok(raw <= 6144 && gz <= 2560, `ดิบ ${raw} · gzip ${gz}`);
    console.log(`     ขนาด embed.js ดิบ ${raw} B · gzip ${gz} B`);
  });
  await st("E-5", "[pure] ไม่มี innerHTML/outerHTML/insertAdjacentHTML/eval/Function(/document.write/setTimeout(สตริง) · postMessage ไม่มีใน embed.js · ไม่มี \"*\" เป็น targetOrigin · ไม่ spread/Object.assign e.data", () => {
    const bad = [/innerHTML/, /outerHTML/, /insertAdjacentHTML/, /\beval\b/, /\bFunction\(/, /document\.write/, /setTimeout\(\s*["'`]/, /postMessage/, /Object\.assign/, /\.\.\.\s*[a-z]/].filter((re) => re.test(EMBED_SCRIPT)).map(String);
    eq(bad, [], "รูปที่ห้าม");
    ok(!/postMessage\([^)]*["']\*["']/.test(embedFrameScript(ALLOWED)), "สคริปต์ในเฟรมส่งด้วย \"*\"");
  });
  await st("E-6", "[pure] ES2017: แยกวิเคราะห์ได้ · ไม่มี ?. ?? class field/ES2018+ (โทเค็นนอกสตริง)", () => {
    new (globalThis as unknown as { Function: new (s: string) => unknown }).Function(EMBED_SCRIPT);
    const code = EMBED_SCRIPT.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/\/[^/\n*][^/\n]*\/[gimsuy]*/g, "/re/");
    const bad = [/\?\./, /\?\?/, /\.\.\.[A-Za-z]/, /\basync\b/, /\bawait\b/, /=>/, /\blet\b/, /\bconst\b/, /`/].filter((re) => re.test(code)).map(String);
    eq(bad, [], "ไวยากรณ์ที่ไม่ใช้");
  });
  await st("E-7", "[pure] ★9 ข้อความ data-label ใช้ textContent เท่านั้น · URL สร้างด้วย new URL(…, origin ของ script.src) · referrerPolicy strict-origin บน iframe", () => {
    ok(/b\.textContent=lb\|\|T\.b/.test(EMBED_SCRIPT), "ป้ายปุ่มไม่ได้ผ่าน textContent");
    ok(/O=new URL\(s\.src\)\.origin/.test(EMBED_SCRIPT) && /new URL\(p,O\)/.test(EMBED_SCRIPT), "URL ไม่ได้อิง origin ของ script.src");
    ok(/referrerPolicy="strict-origin"/.test(EMBED_SCRIPT), "ไม่มี referrerPolicy strict-origin");
    ok(/e\.origin!==O/.test(EMBED_SCRIPT) && /contentWindow===e\.source/.test(EMBED_SCRIPT), "ไม่ตรวจ origin/source");
  });
  groupLine("E");

  // ═══════════════ K. บัตรฝัง (pure) ═══════════════
  console.log("\n── K: บัตรฝัง (Web Crypto · N1 · J4) ──");
  const T0 = nowSec();
  await st("K-1", "[pure] N1 สูตรตายตัว: ลายเซ็น = HMAC-SHA256(\"trips.embed.pass.v1:\"+SESSION_SECRET, \"v1|slug|origin|iat|exp\") (คิดซ้ำด้วย node:crypto) · ตรวจผ่าน", async () => {
    ok(SECRET.length >= 32, "ฐาน QC ไม่มี SESSION_SECRET ≥ 32");
    const r = (await pf("issueEmbedPass")(SHOP, ALLOWED, SECRET, T0)) as { value: string; exp: number };
    const [v, ob, iat, exp, sig] = r.value.split(".");
    eq([v, Buffer.from(ob!, "base64url").toString(), Number(iat), Number(exp)], ["v1", ALLOWED, T0, T0 + 7200], "ส่วนของบัตร");
    eq(sig, createHmac("sha256", `trips.embed.pass.v1:${SECRET}`).update(`v1|${SHOP}|${ALLOWED}|${T0}|${T0 + 7200}`).digest("base64url"), "ลายเซ็น");
    eq(await pf("verifyEmbedPass")(SHOP, r.value, SECRET, T0 + 10), { slug: SHOP, origin: ALLOWED, iat: T0, exp: T0 + 7200 }, "ตรวจ");
    eq(r.value, mintPass(SHOP, ALLOWED, SECRET, T0, T0 + 7200), "ตัวทำบัตรอิสระของโพรบ (node:crypto) ได้ค่าเดียวกัน");
  });
  await st("K-2", "[pure] ★3 ไม่ผ่าน ⇒ null: ลายเซ็นผิด · แก้ origin/slug/iat/exp · กุญแจอื่น · กุญแจสั้น/ไม่มี · หมดอายุ · exp ไกลเกิน · เกินเพดาน 12 ชม. · iat ในอนาคต · ผิดรูป", async () => {
    const V = pf("verifyEmbedPass");
    const good = mintPass(SHOP, ALLOWED, SECRET, T0, T0 + 7200);
    const [v, ob, iat, exp, sig] = good.split(".");
    const flip = sig!.slice(0, -2) + (sig!.endsWith("AA") ? "BA" : "AA");
    const cases: [string, unknown, unknown, unknown, number][] = [
      ["sig", SHOP, [v, ob, iat, exp, flip].join("."), SECRET, T0],
      ["origin", SHOP, [v, Buffer.from("https://evil.example").toString("base64url"), iat, exp, sig].join("."), SECRET, T0],
      ["slug", "andaman-divf", good, SECRET, T0],
      ["iat", SHOP, [v, ob, String(T0 - 1), exp, sig].join("."), SECRET, T0],
      ["exp", SHOP, [v, ob, iat, String(T0 + 7199), sig].join("."), SECRET, T0],
      ["secret-other", SHOP, good, `${SECRET}x`, T0],
      ["secret-short", SHOP, mintPass(SHOP, ALLOWED, "s".repeat(31), T0, T0 + 7200), "s".repeat(31), T0],
      ["secret-none", SHOP, good, undefined, T0],
      ["expired", SHOP, mintPass(SHOP, ALLOWED, SECRET, T0 - 8000, T0 - 1), SECRET, T0],
      ["exp-far", SHOP, mintPass(SHOP, ALLOWED, SECRET, T0, T0 + 7200 + 61), SECRET, T0],
      ["over-12h", SHOP, mintPass(SHOP, ALLOWED, SECRET, T0 - 43_200 + 100, T0 + 200), SECRET, T0],
      ["iat-future", SHOP, mintPass(SHOP, ALLOWED, SECRET, T0 + 120, T0 + 3000), SECRET, T0],
      ["origin-http", SHOP, mintPass(SHOP, "http://shop-w31qc.com", SECRET, T0, T0 + 7200), SECRET, T0],
      ["origin-port", SHOP, mintPass(SHOP, "https://shop-w31qc.com:8443", SECRET, T0, T0 + 7200), SECRET, T0],
      ["origin-upper", SHOP, mintPass(SHOP, "https://Shop-w31qc.com", SECRET, T0, T0 + 7200), SECRET, T0],
      ["origin-inject", SHOP, mintPass(SHOP, "https://shop-w31qc.com; script-src *", SECRET, T0, T0 + 7200), SECRET, T0],
      ["v2", SHOP, good.replace(/^v1/, "v2"), SECRET, T0],
      ["parts", SHOP, `${good}.x`, SECRET, T0],
      ["empty", SHOP, "", SECRET, T0],
      ["long", SHOP, "v1." + "A".repeat(800), SECRET, T0],
      // MINOR-5 (รอบ 2): ไม่ canonical แต่ลายเซ็นเดิม ⇒ ไม่ผ่าน
      ["iat-leading-zero", SHOP, [v, ob, `0${iat}`, exp, sig].join("."), SECRET, T0],
      ["exp-leading-zero", SHOP, [v, ob, iat, `0${exp}`, sig].join("."), SECRET, T0],
      ["sig-tail-bits", SHOP, [v, ob, iat, exp, sig!.slice(0, -1) + String.fromCharCode(sig!.charCodeAt(sig!.length - 1) ^ 1)].join("."), SECRET, T0],
      ["origin-padded", SHOP, [v, `${ob}=`, iat, exp, sig].join("."), SECRET, T0],
    ];
    const bad: string[] = [];
    for (const [n, slug, val, sec, now] of cases) { const r = await V(slug, val, sec, now); if (r !== null) bad.push(n); }
    eq(bad, [], "กรณีที่ผ่านทั้งที่ต้องไม่ผ่าน");
    ok((await V(SHOP, good, SECRET, T0)) !== null, "ตัวควบคุม: บัตรดีต้องผ่าน");
  });
  await st("K-3", "[pure] รูป origin (N7): https host ตัวเล็กเท่านั้น — http/พอร์ต/ตัวใหญ่/path/'/' ท้าย/null/userinfo/จุดซ้ำ/อักขระควบคุม ⇒ ไม่ผ่าน", () => {
    const f = pf("embedOriginShape");
    const no = ["http://shop-w31qc.com", "https://shop-w31qc.com:443", "https://shop-w31qc.com:8443", "https://Shop-w31qc.com", "https://shop-w31qc.com/", "https://shop-w31qc.com/x", "null", "", "https://u@shop-w31qc.com", "https://a..b", "https://.shop-w31qc.com", "https://shop-w31qc.com\r\nX: y", "https://localhost", "javascript:alert(1)"];
    eq(no.filter((o) => f(o)), [], "ผ่านทั้งที่ต้องไม่ผ่าน");
    eq(["https://shop-w31qc.com", "https://www.shop-a.example.co.th"].map((o) => f(o)), [true, true], "ตัวควบคุม");
  });
  await st("K-4", "[pure] หัว Set-Cookie: __Host-tep-<slug> · Path=/ · Secure · HttpOnly · SameSite=None · Partitioned · ไม่มี Domain · Max-Age", () => {
    const c = String(pf("embedPassSetCookie")(SHOP, "v1.x.1.2.y", 7200));
    eq(c, `__Host-tep-${SHOP}=v1.x.1.2.y; Path=/; Max-Age=7200; Secure; HttpOnly; SameSite=None; Partitioned`, "หัว");
  });
  await st("K-5", "[pure] ★7 ปลายทาง 303 อยู่ใต้ /book/<slug> เสมอ · calendar ⇒ /t/<p>/cal · ไม่มีคีย์อื่นนอก lang a s d", () => {
    const f = pf("embedTargetOf");
    eq([f(SHOP, null, "button", { lang: null, a: null, s: null, d: null }), f(SHOP, PRODUCT, "page", { lang: "en", a: "PTD1", s: "S_1", d: "2027-01-02" }), f(SHOP, PRODUCT, "calendar", { lang: "th", a: null, s: null, d: null }), f(SHOP, null, "calendar", { lang: null, a: null, s: null, d: null })],
      [`/book/${SHOP}`, `/book/${SHOP}/t/${PRODUCT}?lang=en&a=PTD1&s=S_1&d=2027-01-02`, `/book/${SHOP}/t/${PRODUCT}/cal?lang=th`, `/book/${SHOP}`], "ปลายทาง");
  });
  groupLine("K");

  // ═══════════════ P. proxy ในโพรเซส ═══════════════
  console.log("\n── P: proxy (สาขาเดียว · ไม่แตะฐาน) ──");
  const good = (slug = SHOP, origin = ALLOWED, iat = nowSec() - 60, exp = nowSec() + 7000) => mintPass(slug, origin, SECRET, iat, exp);
  await st("P-1", "[proxy] ★1 J1 iframe + บัตรถูก ⇒ ไม่มี XFO + frame-ancestors <origin> ตรงตัว + หัวภายใน ทั้ง /book/x · /book/x/ · /book/x/t/y · /book/x/c/… · /book/x/my/… (ไม่มี do)", async () => {
    const ck = { ...IFR, cookie: passCookie(SHOP, good()) };
    for (const p of [`/book/${SHOP}`, `/book/${SHOP}/`, `/book/${SHOP}?lang=en`, `/book/${SHOP}/t/${PRODUCT}?lang=th`, `/book/${SHOP}/c/abc`, `/book/${SHOP}/my/tok123`, `/book/${SHOP}/t/${PRODUCT}/cal`]) {
      const r = await px(p, ck);
      ok(isEmbed(r, ALLOWED), `${p}: ${fmt(r.hdr)}`);
      eq([r.hdr["x-content-type-options"], r.hdr["referrer-policy"], r.hdr["strict-transport-security"], r.hdr["permissions-policy"]], ["nosniff", "strict-origin-when-cross-origin", "max-age=63072000; includeSubDomains", "camera=(self), microphone=(), geolocation=()"], `${p} หัวอื่นคงเดิม`);
    }
    ok(isEmbed(await px(`/book/${SHOP}`, { ...IFR, cookie: passCookie(SHOP, good()) }, "shop-w31.example.com"), ALLOWED), "custom host (บัตรผูก host เอง)");
    // มติรอบ 2: custom host ได้บัตรผ่าน route จริง (ไม่ mint เอง)
    needFx();
    const rr = await embedRoute.GET(new NextRequest(`https://shop-w31.example.com/embed/${SHOP}?o=${encodeURIComponent(ALLOWED)}`, { headers: { host: "shop-w31.example.com", "x-forwarded-for": nextIp(), "user-agent": "Mozilla/5.0 qc" } }), { params: Promise.resolve({ shop: SHOP }) });
    const sc = ((rr.headers as Headers & { getSetCookie(): string[] }).getSetCookie()[0] ?? "").split(";")[0]!;
    eq([rr.status, rr.headers.get("location")], [303, `/book/${SHOP}`], "route บน custom host");
    ok(isEmbed(await px(rr.headers.get("location")!, { ...IFR, cookie: sc }, "shop-w31.example.com"), ALLOWED), `บัตรจาก route ใช้บน custom host ได้ (${sc.slice(0, 30)}…)`);
  });
  await st("P-2", "[proxy] ★2 บัตรร้าน A ใช้กับ /book/B ไม่ได้ · ชื่อคุกกี้ของ A แต่ค่าเป็นบัตรของ B ⇒ DENY", async () => {
    eq(isDeny(await px("/book/other-shop/t/x", { ...IFR, cookie: passCookie(SHOP, good()) })), true, "บัตร A บน B");
    eq(isDeny(await px(`/book/${SHOP}`, { ...IFR, cookie: passCookie(SHOP, good("other-shop")) })), true, "ค่าของ B ใต้ชื่อ A");
    eq(isDeny(await px("/book/other-shop", { ...IFR, cookie: passCookie("other-shop", good(SHOP)) })), true, "ค่าของ A ใต้ชื่อ B");
  });
  await st("P-3", "[proxy] ★3 ลายเซ็นผิด/หมดอายุ/exp ไกลเกิน/เกิน 12 ชม./origin ผิดรูปในบัตร/ไม่มี SESSION_SECRET ⇒ DENY", async () => {
    const t = nowSec();
    const vals = [good().slice(0, -3) + "AAA", mintPass(SHOP, ALLOWED, SECRET, t - 9000, t - 5), mintPass(SHOP, ALLOWED, SECRET, t, t + 9000), mintPass(SHOP, ALLOWED, SECRET, t - 43_000, t + 1000), mintPass(SHOP, "http://shop-w31qc.com", SECRET, t, t + 7000), mintPass(SHOP, ALLOWED, "x".repeat(40), t, t + 7000)];
    const bad: number[] = [];
    for (const [i, v] of vals.entries()) if (!isDeny(await px(`/book/${SHOP}`, { ...IFR, cookie: passCookie(SHOP, v) }))) bad.push(i);
    eq(bad, [], "กรณีที่ไม่ DENY");
    const keep = process.env.SESSION_SECRET;
    try { delete process.env.SESSION_SECRET; eq(isDeny(await px(`/book/${SHOP}`, { ...IFR, cookie: passCookie(SHOP, good()) })), true, "ไม่มี SESSION_SECRET"); } finally { process.env.SESSION_SECRET = keep; }
  });
  await st("P-4", "[proxy] ★4 Sec-Fetch-Dest ไม่มี/document/empty/object/embed/frame/IFRAME ⇒ DENY (บัตรถูก)", async () => {
    const bad: string[] = [];
    for (const d of [null, "document", "empty", "object", "embed", "frame", "IFRAME"]) {
      const h: Record<string, string> = { cookie: passCookie(SHOP, good()) };
      if (d !== null) h["sec-fetch-dest"] = d;
      if (!isDeny(await px(`/book/${SHOP}/t/${PRODUCT}`, h))) bad.push(String(d));
    }
    eq(bad, [], "ค่าที่ไม่ DENY");
  });
  await st("P-5", "[proxy] N6 slug ตัวพิมพ์/เข้ารหัสไม่ตรง ⇒ DENY · N3 /book/x/my/<t>?do=… ⇒ DENY · backoffice host ⇒ DENY", async () => {
    const ck = { ...IFR, cookie: passCookie(SHOP, good()) };
    const bad: string[] = [];
    for (const p of [`/book/Andaman-dive`, `/book/%61ndaman-dive/`, `/book/${SHOP}%2F`, `/book/${SHOP}/my/tok?do=cancel`, `/book/${SHOP}/my/tok?do=cancel&g=abc`, `/book/${SHOP}/my/tok?x=1&do=`, `/book//${SHOP}`, `/bookx/${SHOP}`,
      // มติรอบ 2 ข้อ 6: N3 กับ path/query เข้ารหัส + จุด/ทับกลับ
      `/book/${SHOP}/%6dy/tok?do=cancel`, `/book/${SHOP}/%6Dy/tok?do=cancel`, `/book/${SHOP}/MY/tok?do=cancel`, `/book/${SHOP}/my/tok?d%6f=cancel`, `/book/${SHOP}/my/tok?%64%6f=cancel`,
      `/book/${SHOP}/%2e%2e/%2e%2e/app`, `/book/${SHOP}/..%2f..%2fapp`, `/book/${SHOP}/..%5capp`, `/book/${SHOP}/t/x%2f..%2f..%2fapp`]) if (!isDeny(await px(p, ck))) bad.push(p);
    if (!isDeny(await px(`/book/${SHOP}`, ck, "backoffice.shark.in.th"))) bad.push("backoffice");
    eq(bad, [], "เส้นที่ไม่ DENY");
  });
  await st("P-6", "[proxy] ★6 N7 หัว x-shark-book-embed ขาเข้าถูกลบทุกกิ่ง (/book · / · /app · /f · กิ่ง rewrite /use-app ของ production) · มีบัตร ⇒ ค่า = origin ของบัตร ไม่ใช่ค่าขาเข้า", async () => {
    const inb = { "x-shark-book-embed": "https://evil.example" };
    const leaks: string[] = [];
    const leak = (n: string, r: { hdr: Record<string, string> }) => {
      const ov = (r.hdr["x-middleware-override-headers"] ?? "").split(",");
      if (r.hdr["x-middleware-request-x-shark-book-embed"] !== undefined || ov.includes("x-shark-book-embed")) leaks.push(n);
    };
    for (const p of [`/book/${SHOP}`, "/", "/app", "/f/x", "/doc/x"]) { const r = await px(p, inb); leak(p, r); ok(r.hdr["x-middleware-override-headers"] !== undefined || !p.startsWith("/book"), `${p}: ไม่ได้แทนหัว`); }
    const keep = { v: process.env.VERCEL_ENV, o: process.env.WEB_APP_BROWSER_OPEN };
    try {
      process.env.VERCEL_ENV = "production"; delete process.env.WEB_APP_BROWSER_OPEN;
      const r = await px("/app/x", { ...inb, "user-agent": "Mozilla/5.0" });
      ok(String(r.hdr["x-middleware-rewrite"] ?? "").includes("/use-app"), `ตัวควบคุม: ไม่ได้ rewrite ${fmt(r.hdr)}`);
      leak("rewrite", r);
    } finally { if (keep.v === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = keep.v; if (keep.o !== undefined) process.env.WEB_APP_BROWSER_OPEN = keep.o; }
    eq(leaks, [], "กิ่งที่หัวขาเข้ารั่ว");
    const withPass = await px(`/book/${SHOP}`, { ...IFR, ...inb, cookie: passCookie(SHOP, good()) });
    eq(withPass.hdr["x-middleware-request-x-shark-book-embed"], ALLOWED, "ค่าที่ส่งต่อเมื่อมีบัตร");
  });
  await st("P-7", "[proxy] ★10 J4 เซ็นใหม่แบบเลื่อน: เหลือ < 30 นาที ⇒ Set-Cookie บัตรใหม่ (iat เดิม · exp = now+2 ชม. · Max-Age ตรง) · เหลือ ≥ 30 นาที ⇒ ไม่เซ็น · ชน 12 ชม. ⇒ exp = iat+12 ชม. · หลังเพดาน ⇒ DENY · กลางเส้น c→my ยังฝังได้", async () => {
    const t = nowSec();
    const iat = t - 3 * 3600;
    const near = mintPass(SHOP, ALLOWED, SECRET, iat, t + 600);
    const r1 = await px(`/book/${SHOP}/c/basket1`, { ...IFR, cookie: passCookie(SHOP, near) });
    ok(isEmbed(r1, ALLOWED), "กลางเส้น c (เหลือ 10 นาที) ต้องฝังได้");
    eq(r1.cookies.length, 1, "จำนวน Set-Cookie");
    const m = /^__Host-tep-andaman-dive=([^;]+); Path=\/; Max-Age=(\d+); Secure; HttpOnly; SameSite=None; Partitioned$/.exec(r1.cookies[0] ?? "");
    ok(m, `รูป Set-Cookie: ${r1.cookies[0]}`);
    const p = (await pf("verifyEmbedPass")(SHOP, m![1], SECRET, nowSec())) as { iat: number; exp: number } | null;
    ok(p && p.iat === iat && Math.abs(p.exp - (t + 7200)) <= 2 && Math.abs(Number(m![2]) - 7200) <= 2, `บัตรใหม่ ${fmt(p)} max-age ${m![2]}`);
    const r2 = await px(`/book/${SHOP}/my/tok`, { ...IFR, cookie: passCookie(SHOP, m![1]) });
    ok(isEmbed(r2, ALLOWED) && r2.cookies.length === 0, "บัตรที่เซ็นใหม่ใช้ต่อที่ /my ได้ และไม่เซ็นซ้ำ");
    const far = await px(`/book/${SHOP}`, { ...IFR, cookie: passCookie(SHOP, mintPass(SHOP, ALLOWED, SECRET, t - 60, t + 5000)) });
    eq(far.cookies.length, 0, "เหลือ ≥ 30 นาที ⇒ ไม่เซ็น");
    const capIat = t - 43_200 + 900;
    const capR = await px(`/book/${SHOP}`, { ...IFR, cookie: passCookie(SHOP, mintPass(SHOP, ALLOWED, SECRET, capIat, t + 600)) });
    const cm = /=([^;]+);/.exec(capR.cookies[0] ?? "");
    const cp = cm ? ((await pf("verifyEmbedPass")(SHOP, cm[1], SECRET, nowSec())) as { exp: number } | null) : null;
    ok(cp && cp.exp === capIat + 43_200, `ชนเพดาน: ${fmt(cp)}`);
    const atCap = await px(`/book/${SHOP}`, { ...IFR, cookie: passCookie(SHOP, mintPass(SHOP, ALLOWED, SECRET, t - 43_200 + 100, t + 100)) });
    ok(isEmbed(atCap, ALLOWED) && atCap.cookies.length === 0, "exp = เพดานแล้ว ⇒ ใช้ได้ถึง exp แต่ไม่เซ็นใหม่");
  });
  await st("P-8", "[code] N1 proxy ไม่ import ฐาน/@/lib/env · trips-embed-pass ไม่ import อะไรเลย (Web Crypto ล้วน) · ใช้ crypto.subtle.verify", () => {
    const pxs = stripComments(read("src/proxy.ts")), ps = stripComments(read("src/lib/platform/trips-embed-pass.ts"));
    ok(!/@\/lib\/env|@\/lib\/core|prisma|node:/.test(pxs), "proxy import ต้องห้าม");
    ok(!/^\s*import\s/m.test(ps), "trips-embed-pass มี import");
    ok(/crypto\.subtle\.verify\(/.test(ps) && !/===\s*sig|sig\s*===/.test(ps), "ไม่ได้ตรวจด้วย subtle.verify");
  });
  await st("P-9", "[proxy] MAJOR-1 (รอบ 2) เรียก proxy() แบบ sync ได้ NextResponse ทันที (ไม่ใช่ thenable) บนทุกทางเดิม: / · /app · /f/x · /doc/x · backoffice · custom host · กิ่ง rewrite · /book/<slug> ไม่มีคุกกี้ (รวม iframe) · บัตรบนเส้นอื่น · รูปเดียวกับ qc-crm-c2.6.mts:1259-1262", async () => {
    const call = (path: string, h: Record<string, string> = {}, host = "shark.in.th") => proxyMod.proxy(new NextRequest(`https://${host}${path}`, { headers: { host, ...h } })) as unknown;
    const thenable = (v: unknown) => !!v && typeof (v as { then?: unknown }).then === "function";
    const bad: string[] = [];
    const cases: [string, Record<string, string>, string][] = [["/", {}, "shark.in.th"], ["/app", {}, "shark.in.th"], ["/f/x", {}, "shark.in.th"], ["/doc/x", {}, "shark.in.th"], ["/", {}, "backoffice.shark.in.th"], ["/", {}, "shop-w31.example.com"],
      [`/book/${SHOP}`, {}, "shark.in.th"], [`/book/${SHOP}`, IFR, "shark.in.th"], [`/book/${SHOP}/t/${PRODUCT}`, { cookie: passCookie(SHOP, good()) }, "shark.in.th"], ["/app", { ...IFR, cookie: passCookie(SHOP, good()) }, "shark.in.th"],
      [`/book/${SHOP}`, { ...IFR, cookie: passCookie(SHOP, good()) }, "backoffice.shark.in.th"], [`/embed/${SHOP}?o=${encodeURIComponent(ALLOWED)}`, { ...IFR, cookie: passCookie(SHOP, good()) }, "shark.in.th"]];
    for (const [p, h, host] of cases) { const r = call(p, h, host); if (thenable(r) || typeof (r as Response).headers?.get !== "function") bad.push(`${host}${p}`); }
    const keep = { v: process.env.VERCEL_ENV, o: process.env.WEB_APP_BROWSER_OPEN };
    try { process.env.VERCEL_ENV = "production"; delete process.env.WEB_APP_BROWSER_OPEN; const r = call("/app/x", { "user-agent": "Mozilla/5.0" }); if (thenable(r)) bad.push("rewrite"); }
    finally { if (keep.v === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = keep.v; if (keep.o !== undefined) process.env.WEB_APP_BROWSER_OPEN = keep.o; }
    eq(bad, [], "ทางที่ไม่ sync");
    // รูปเดียวกับชุด CRM C2.6 (ไม่รันชุด CRM): PROXY.proxy(new NR(`${BASE}/f/<token>`)) แล้ว .headers.get แบบ sync
    const NR = NextRequest;
    const BASE = "http://localhost:3000";
    const pf = proxyMod.proxy(new NR(`${BASE}/f/qc-w31-token`)) as unknown as Response, pa = proxyMod.proxy(new NR(`${BASE}/app/x`)) as unknown as Response;
    eq([(pf.headers.get("x-frame-options") ?? "").toUpperCase() !== "DENY", (pa.headers.get("x-frame-options") ?? "").toUpperCase() === "DENY"], [true, true], "frameOk แบบ C2.6-S6.8");
    ok(thenable(call(`/book/${SHOP}`, { ...IFR, cookie: passCookie(SHOP, good()) })), "ตัวควบคุม: กิ่งฝัง (J1 + iframe + คุกกี้) คืน Promise");
  });
  await st("P-10", "[proxy] MINOR-1 (รอบ 2) /embed/<slug> ไม่อยู่ใต้ J1: บัตรใกล้หมด + iframe ⇒ ไม่มี Set-Cookie จาก proxy · XFO DENY · MINOR-7 เซ็นใหม่ล้ม ⇒ ใช้บัตรเดิม ไม่ throw", async () => {
    const t = nowSec();
    const near = mintPass(SHOP, ALLOWED, SECRET, t - 3600, t + 300);
    const r = await px(`/embed/${SHOP}?o=${encodeURIComponent(ALLOWED)}`, { ...IFR, cookie: passCookie(SHOP, near) });
    eq([r.cookies.length, r.hdr["x-frame-options"], "content-security-policy" in r.hdr], [0, "DENY", false], "/embed");
    const subtle = crypto.subtle as unknown as { sign: (...a: unknown[]) => unknown };
    const realSign = subtle.sign;
    try {
      subtle.sign = () => { throw new Error("qc: sign ล้ม"); };
      const r2 = await px(`/book/${SHOP}`, { ...IFR, cookie: passCookie(SHOP, near) });
      ok(isEmbed(r2, ALLOWED) && r2.cookies.length === 0, `เซ็นใหม่ล้ม: ${fmt(r2.hdr)} ${fmt(r2.cookies)}`);
    } finally { subtle.sign = realSign; }
    const subtleV = crypto.subtle as unknown as { verify: (...a: unknown[]) => unknown };
    const realVerify = subtleV.verify;
    try {
      subtleV.verify = () => { throw new Error("qc: verify ล้ม"); };
      ok(isDeny(await px(`/book/${SHOP}`, { ...IFR, cookie: passCookie(SHOP, good()) })), "ตรวจลายเซ็นล้ม ⇒ DENY (ไม่ใช่ 500)");
    } finally { subtleV.verify = realVerify; }
  });
  await st("P-11", "[proxy] MINOR-4 ตรึงพฤติกรรมที่รับไว้ (v1): บัตรผูกร้าน ไม่ผูกหน่วย/สินค้า — บัตรที่ออกจากหน้าร้านผ่านทุก /book/<slug>/t/<สินค้าใดก็ได้> และ /c /my ของร้านนั้น", async () => {
    const ck = { ...IFR, cookie: passCookie(SHOP, good()) };
    const bad: string[] = [];
    for (const p of [`/book/${SHOP}/t/other-unit-product`, `/book/${SHOP}/t/${PRODUCT}`, `/book/${SHOP}/c/x`, `/book/${SHOP}/my/x`]) if (!isEmbed(await px(p, ck), ALLOWED)) bad.push(p);
    eq(bad, [], "เส้นของร้านที่บัตรไม่ผ่าน");
  });
  await st("P-12", "[code] proxy ไม่ใช่ async function · await อยู่เฉพาะกิ่งฝัง (then ของ bookEmbedOf หลัง bookEmbedCandidate)", () => {
    const src = stripComments(read("src/proxy.ts"));
    ok(!/async\s+function\s+proxy|export\s+const\s+proxy\s*=\s*async/.test(src) && !/\bawait\b/.test(src), "proxy เป็น async/มี await");
    ok(/if \(cand\) return bookEmbedOf\(/.test(src), "กิ่งฝังไม่ได้ผูกกับ bookEmbedCandidate");
  });
  groupLine("P");

  // ═══════════════ M. ทางเข้า /embed/[shop] (มติรอบ 2 ย้ายออกจาก /book) ═══════════════
  console.log("\n── M: ทางเข้า /embed/[shop] (route ตรง · ฐาน QC) ──");
  let blockedBody = "";
  await st("M-1", "[route] ★7 origin อนุญาต ⇒ 303 · Location ใต้ /book/<slug> (หน้าร้าน · สินค้า · ปฏิทิน) · คุกกี้ครบแอตทริบิวต์ (F12) · private, no-store", async () => {
    needFx();
    const cases: [Record<string, string>, string][] = [
      [{ o: ALLOWED }, `/book/${SHOP}`],
      [{ o: ALLOWED, p: PRODUCT, mode: "page", lang: "en" }, `/book/${SHOP}/t/${PRODUCT}?lang=en`],
      [{ o: ALLOWED, p: PRODUCT, mode: "calendar" }, `/book/${SHOP}/t/${PRODUCT}/cal`],
    ];
    for (const [qs, loc] of cases) {
      const r = await embedGet(SHOP, qsOf(qs));
      eq([r.status, r.hdr.location, r.hdr["cache-control"]], [303, loc, "private, no-store, max-age=0"], fmt(qs));
      eq(r.cookies.length, 1, "Set-Cookie");
      const m = /^__Host-tep-andaman-dive=(v1\.[^;]+); Path=\/; Max-Age=7200; Secure; HttpOnly; SameSite=None; Partitioned$/.exec(r.cookies[0]!);
      ok(m, `คุกกี้ ${r.cookies[0]}`);
      eq(((await pf("verifyEmbedPass")(SHOP, m![1], SECRET, nowSec())) as Rec | null)?.origin, ALLOWED, "บัตรตรวจผ่าน");
    }
    const up = await embedGet("ANDAMAN-DIVE", qsOf({ o: ALLOWED }));
    eq([up.status, up.hdr.location], [303, `/book/${SHOP}`], "slug ตัวใหญ่ ⇒ ปลายทางใช้ slug ที่ resolve แล้ว");
  });
  await st("M-2", "[route] ★7 ไม่อนุญาต/ร้านไม่มี/สินค้าไม่มี/รายการว่าง/ไม่รู้ว่าใคร ⇒ หน้าแจ้งไบต์เดียวกัน · ไม่ตั้งคุกกี้ · no-store", async () => {
    needFx();
    const outs: Got[] = [
      await embedGet(SHOP, qsOf({ o: "https://evil.example" })),
      await embedGet("no-such-shop-w31", qsOf({ o: ALLOWED })),
      await embedGet(SHOP, qsOf({ o: ALLOWED, p: "no-such-product" })),
      await embedGet(SHOP, qsOf({})),
    ];
    const r0 = await embedRoute.GET(new NextRequest(`https://shark.in.th/embed/${SHOP}?o=${encodeURIComponent(ALLOWED)}`, { headers: {} }), { params: Promise.resolve({ shop: SHOP }) });
    outs.push({ status: r0.status, body: await r0.text(), hdr: { "cache-control": r0.headers.get("cache-control") ?? "" }, cookies: (r0.headers as Headers & { getSetCookie(): string[] }).getSetCookie() });
    await fixtureOff();
    try { outs.push(await embedGet(SHOP, qsOf({ o: ALLOWED }))); } finally { await fixtureOn(); }
    eq(new Set(outs.map((o) => `${o.status}|${o.body}`)).size, 1, `แบบของคำตอบ ${outs.map((o) => o.status).join(",")}`);
    eq(outs.map((o) => [o.cookies.length, o.hdr["cache-control"]]), outs.map(() => [0, "private, no-store, max-age=0"]), "คุกกี้/แคช");
    blockedBody = outs[0]!.body;
    ok(!/andaman|อันดามัน|racha/i.test(blockedBody), "หน้าแจ้งมีข้อมูลร้าน");
  });
  await st("M-3", "[route] ★7 o ไม่ใช่ origin ตรงตัว: http · พอร์ต · ตัวใหญ่ · มี path · / ท้าย · null · ซ้ำ 2 ค่า · โดเมนย่อย ⇒ หน้าแจ้ง ไม่ตั้งคุกกี้", async () => {
    needFx();
    const bad: string[] = [];
    for (const o of ["http://shop-w31qc.com", "https://shop-w31qc.com:443", "https://SHOP-w31qc.com", "https://shop-w31qc.com/x", "https://shop-w31qc.com/", "null", "https://www.shop-w31qc.com", "https://shop-w31qc.com.evil.io"]) {
      const r = await embedGet(SHOP, qsOf({ o }));
      if (r.status !== 403 || r.cookies.length || r.body !== blockedBody) bad.push(o);
    }
    const dup = await embedGet(SHOP, `?o=${encodeURIComponent(ALLOWED)}&o=${encodeURIComponent(ALLOWED)}`);
    if (dup.status !== 403 || dup.cookies.length) bad.push("dup");
    eq(bad, [], "origin ที่ไม่ถูกปฏิเสธ");
  });
  await st("M-4", "[route] ★7 a/s/d/lang/mode ผิดรูป ⇒ ถูกตัด (ไม่สะท้อน) · ค่าซ้ำ ⇒ ตัด · ปลายทางไม่มีคีย์อื่น", async () => {
    needFx();
    const r = await embedGet(SHOP, `?o=${encodeURIComponent(ALLOWED)}&p=${PRODUCT}&lang=xx&a=%3Cscript%3E&s=${"x".repeat(40)}&d=2027-02-30&mode=evil&next=https://evil.example&t=abc`);
    eq([r.status, r.hdr.location], [303, `/book/${SHOP}/t/${PRODUCT}`], "ผิดรูปทั้งหมด");
    const r2 = await embedGet(SHOP, `?o=${encodeURIComponent(ALLOWED)}&p=${PRODUCT}&lang=en&lang=th&a=PTD1&s=S-1&d=2027-01-05`);
    eq(r2.hdr.location, `/book/${SHOP}/t/${PRODUCT}?a=PTD1&s=S-1&d=2027-01-05`, "lang ซ้ำถูกตัด · ค่าดีพาไป");
  });
  await st("M-5", "[route] N8 ด่านอ่านก่อนอ่านนโยบายทุกทาง: ร้านไม่มี ⇒ ถังเดา trips:book:none:<เครื่อง> +1 · ร้านมี ⇒ ถังร้าน trips:book:<tenant>:<เครื่อง> +1 · ถังร้านเกินเพดาน ⇒ ไม่ผ่าน", async () => {
    needFx();
    const ckOf = (ip: string) => `pc_${createHmac("sha256", `trips.public.client.v1:${SECRET}`).update(ip).digest("hex").slice(0, 40)}`;
    const cnt = async (key: string) => (await q<{ count: number }>(`SELECT count FROM "ChatRateBucket" WHERE key = $1`, [key]))[0]?.count ?? 0;
    const ip1 = nextIp(), ip2 = nextIp();
    await embedGet("no-such-shop-w31", qsOf({ o: ALLOWED }), ip1);
    eq(await cnt(`trips:book:none:${ckOf(ip1)}`), 1, "ถังเดา");
    await embedGet(SHOP, qsOf({ o: "https://evil.example" }), ip2);
    await embedGet(SHOP, qsOf({ o: ALLOWED }), ip2);
    eq(await cnt(`trips:book:${DIVE_TENANT}:${ckOf(ip2)}`), 2, "ถังร้าน (ทั้งผ่านและไม่ผ่านนับ)");
    await q(`UPDATE "ChatRateBucket" SET count = 1000 WHERE key = $1`, [`trips:book:${DIVE_TENANT}:${ckOf(ip2)}`]);
    const lim = await embedGet(SHOP, qsOf({ o: ALLOWED }), ip2);
    eq([lim.status, lim.cookies.length], [403, 0], "ถังร้านเต็ม ⇒ ไม่ผ่าน");
    const missBefore = await cnt(`trips:book:none:${ckOf(ip2)}`);
    await embedGet(SHOP, qsOf({ o: ALLOWED, p: "no-such-product-w31" }), ip2);
    eq(await cnt(`trips:book:none:${ckOf(ip2)}`), missBefore, "MINOR-6: ถังร้านเต็ม ⇒ ไม่ไปอ่านสินค้า (ถังเดาไม่ขยับ)");
    const ip3 = nextIp();
    await embedGet(SHOP, qsOf({ o: ALLOWED, p: "no-such-product-w31" }), ip3);
    eq([await cnt(`trips:book:${DIVE_TENANT}:${ckOf(ip3)}`), await cnt(`trips:book:none:${ckOf(ip3)}`)], [1, 1], "สินค้าไม่พบ ⇒ ถังร้าน (ด่านก่อน) + ถังเดา");
    await q(`DELETE FROM "ChatRateBucket" WHERE key = ANY($1::text[])`, [[`trips:book:none:${ckOf(ip1)}`, `trips:book:${DIVE_TENANT}:${ckOf(ip2)}`, `trips:book:none:${ckOf(ip2)}`, `trips:book:${DIVE_TENANT}:${ckOf(ip3)}`, `trips:book:none:${ckOf(ip3)}`]]);
  });
  await st("M-6", "[code] MINOR-3 (รอบ 2) route /embed/[shop] บาง: เรียก issueBookEmbed ตัวเดียว · ไม่อ่าน process.env/นาฬิกา/ฐาน · trips-public ไม่ส่งต่อตัวออกบัตรเปล่า (issueEmbedPass · embedPassSetCookie · embedTargetOf) · ไม่มี route ใต้ src/app/book นอก live", () => {
    const src = stripComments(read("src/app/embed/[shop]/route.ts"));
    ok(/issueBookEmbed\(/.test(src) && !/process\.env|Date\.now|new Date|prisma|issueEmbedPass|embedPassSetCookie/.test(src), "route ไม่บาง");
    ok(!existsSync(join(ROOT, "src/app/book/[shop]/embed")), "ยังมีโฟลเดอร์ /book/[shop]/embed");
    const pub = stripComments(read("src/lib/platform/trips-public.ts"));
    const exp = /export\s*\{([^}]*)\}\s*from\s*"\.\/trips-embed-pass"/.exec(pub)?.[1] ?? "";
    ok(!/issueEmbedPass|embedPassSetCookie|embedTargetOf|embedNowSec/.test(exp), `trips-public ส่งต่อ: ${exp}`);
  });
  await st("M-7", "[route] DEBT-1 (รอบ 2) trips.public.embedDomains ซ่อนจากฟอร์มค่าตั้ง + เขียนผ่าน setSettings ไม่ได้ (NOT_YET_AVAILABLE · ไม่มีแถวใหม่) · ORACLE-EDIT W3.2 (S9): นโยบายอ่านจากตารางเฉพาะ VERIFIED · แถวค่าตั้งเดิมไม่มีผล", async () => {
    needFx();
    const SET = (await import("@/lib/core/settings")) as unknown as Record<string, AnyFn>;
    const actor = { role: "OWNER", unitAccess: ["*"], permissions: {}, userId: "tripsqc-user-dive-owner" };
    const rows0 = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "SettingValue" WHERE "tenantId" = $1 AND key = $2`, [DIVE_TENANT, EMBED_KEY]);
    const r = (await SET.setSettings!(actor, { tenantId: DIVE_TENANT }, [{ key: EMBED_KEY, scope: "UNIT", scopeId: UNIT, value: ["evil.example"] }], { ackLegalWarn: true })) as Rec;
    const issues = JSON.stringify(r);
    ok(r.ok === false && issues.includes("NOT_YET_AVAILABLE"), `setSettings: ${fmt(r)}`);
    const rows1 = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "SettingValue" WHERE "tenantId" = $1 AND key = $2`, [DIVE_TENANT, EMBED_KEY]);
    eq(rows1[0]!.n, rows0[0]!.n, "จำนวนแถว");
    const form = JSON.stringify(await SET.loadSettingsForm!(actor, { tenantId: DIVE_TENANT }, { domains: ["trips"], unitId: UNIT, unitType: "TRIPS", scope: "UNIT" }));
    ok(form.includes("trips.public.showLeftAtOrBelow"), "ตัวควบคุม: ฟอร์มมีค่าตั้งกลุ่ม public อื่น");
    ok(!form.includes(EMBED_KEY), "ฟอร์มยังมีช่องโดเมนฝัง");
    const pub = (await import("@/lib/platform/trips-public")) as unknown as Record<string, AnyFn>;
    // ORACLE-EDIT W3.2 (S9): แถว VERIFIED ⇒ อ่านได้ · แถวค่าตั้งเดิม (evil) ไม่มีผล · แถวไม่ VERIFIED ⇒ ไม่อยู่
    const pol = async () => ((await pub.bookFramePolicy!({ tenantId: DIVE_TENANT, unitId: UNIT })) as Rec).domains;
    eq(await pol(), ["shop-w31qc.com"], "แถว VERIFIED อ่านได้");
    const svId = `w31qc_sv_${Date.now().toString(36)}`;
    try {
      await q(`INSERT INTO "SettingValue" (id, "tenantId", key, scope, "scopeId", value, "updatedAt") VALUES ($1, $2, $3, 'UNIT', $4, $5::jsonb, NOW())`, [svId, DIVE_TENANT, EMBED_KEY, UNIT, JSON.stringify(["evil.example"])]);
      eq(await pol(), ["shop-w31qc.com"], "แถวค่าตั้งเดิมไม่มีผล");
      await q(`UPDATE "TripEmbedDomain" SET status = 'PENDING' WHERE id = $1`, [fxRowId]);
      eq(await pol(), [], "ไม่ VERIFIED ⇒ ไม่อยู่");
    } finally {
      await q(`DELETE FROM "SettingValue" WHERE id = $1`, [svId]);
      await q(`UPDATE "TripEmbedDomain" SET status = 'VERIFIED' WHERE id = $1`, [fxRowId]);
    }
  });
  groupLine("M");

  // ═══════════════ L. กิ่งฝังใน root layout ═══════════════
  console.log("\n── L: กิ่งฝัง (root layout) ──");
  await st("L-1", "[pure] ★8 สคริปต์ในเฟรม ≤ 1 KB · targetOrigin = origin ตรงตัว (JSON) · ไม่มี \"*\" · ไม่มี listener message · ส่ง ready + resize ≥ 2 px ≤ 8 ครั้ง/วิ · escape <", () => {
    const s = embedFrameScript(ALLOWED);
    ok(Buffer.byteLength(s) <= 1024, `ขนาด ${Buffer.byteLength(s)}`);
    ok(s.endsWith(`)("${ALLOWED}")`) && /P\.postMessage\(m,o\)/.test(s), "targetOrigin");
    ok(!/["']\*["']/.test(s) && !/addEventListener\(\s*["']message/.test(s) && !/onmessage/.test(s), "* หรือ listener message");
    ok(/S\("ready"\)/.test(s) && /Math\.abs\(n-h\)<2/.test(s) && /w-L<125/.test(s), "ready/เกณฑ์ 2px/125ms");
    ok(/v\.key=="Escape"&&S\("close"\)/.test(s) && /pointerdown","contextmenu","focus/.test(s) && /currententrychange",U\)/.test(s) && /"popstate",U\)/.test(s), "H5 close · H3 pointerdown/contextmenu/focus/history");
    ok(/d\.type==="close"&&k\.length===3\)\{if\(r\.close\)r\.close\(\)\}/.test(EMBED_SCRIPT), "embed.js รับชนิด close (เฉพาะเฟรมโมดัล)");
    ok(!embedFrameScript("https://a.b</script><script>x").includes("</script>"), "ไม่ escape <");
  });
  await st("L-2", "[http] ★8 หน้า /book ฝัง (iframe + บัตรถูก): มีแถบเปิดแท็บใหม่ (target=_blank rel=noopener) + สคริปต์ที่ origin ตรงตัว · ไม่มี script src เพิ่มจากหน้าไม่ฝัง", async () => {
    needBase();
    const path = `/book/${SHOP}/t/${PRODUCT}?lang=th`;
    const e = await hget(path, { ...IFR, cookie: passCookie(SHOP, good()) }), n = await hget(path);
    eq([e.status, e.headers.get("x-frame-options"), e.headers.get("content-security-policy")], [200, null, `frame-ancestors ${ALLOWED}`], "หัว");
    ok(/<a id="bkbar" data-book-embed-bar="true" href="#" target="_blank" rel="noopener"/.test(e.body), "แถบ");
    ok(e.body.includes(`P.postMessage(m,o)`) && e.body.includes(`)("${ALLOWED}")`), "สคริปต์");
    const srcs = (h: string) => [...h.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]!.replace(/(static\/chunks\/)[^"]+/, "$1<F>")).sort();
    eq(srcs(e.body), srcs(n.body), "ชุด script src");
    ok(!n.body.includes("data-book-embed-bar") && !n.body.includes("shark-trips"), "หน้าไม่ฝังมีของกิ่งฝัง");
  });
  await st("L-3", "[http] หัว x-shark-book-embed ขาเข้า (ไม่มีบัตร) ⇒ ไม่มีกิ่งฝัง · DENY", async () => {
    needBase();
    const r = await hget(`/book/${SHOP}?lang=th`, { "x-shark-book-embed": ALLOWED, ...IFR });
    ok(r.headers.get("x-frame-options") === "DENY" && !r.body.includes("data-book-embed-bar"), "หัวขาเข้าเปิดกิ่งฝัง");
  });
  groupLine("L");

  // ═══════════════ C. /cal ═══════════════
  console.log("\n── C: ปฏิทินฝัง /cal ──");
  const cells = (html: string, kind: "day" | "chip") => [...html.matchAll(new RegExp(`<(a|div)[^>]*data-testid="book-${kind}-(\\d{4}-\\d{2}-\\d{2})"[^>]*data-state="([A-Z_]+)"[^>]*>([\\s\\S]*?)</\\1>`, "g"))].map((m) => `${m[2]}|${m[3]}|${m[4]!.replace(/<[^>]+>/g, "").trim()}`);
  await st("C-1", "[http] ตัวเลขที่ว่างทุกวันของเดือน /cal = หน้าสินค้าเดือนเดียวกัน (th · en · เดือนนี้ + เดือนหน้า)", async () => {
    needBase();
    const month = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 7);
    const [y, mo] = month.split("-").map(Number);
    const next = `${mo === 12 ? y! + 1 : y}-${String(mo === 12 ? 1 : mo! + 1).padStart(2, "0")}`;
    for (const lang of ["th", "en"]) for (const m of [month, next]) {
      const a = await hget(`/book/${SHOP}/t/${PRODUCT}/cal?lang=${lang}&m=${m}`), b = await hget(`/book/${SHOP}/t/${PRODUCT}?lang=${lang}&m=${m}`);
      eq(a.status, 200, `cal ${lang} ${m}`);
      const ca = cells(a.body, "day"), cb = cells(b.body, "day");
      ok(ca.length >= 28, `cal ${lang} ${m}: ช่องวัน ${ca.length}`);
      eq(ca, cb, `${lang} ${m} ตาราง`);
      eq(cells(a.body, "chip"), cells(b.body, "chip"), `${lang} ${m} ชิป`);
    }
  });
  await st("C-2", "[http] /cal: ลิงก์วัน ⇒ หน้าสินค้า ?d= + target=_blank rel=noopener · ลิงก์เดือนอยู่ใน /cal · หน้าสินค้าเดิมไม่มี target · Cache-Control private no-store (N5)", async () => {
    needBase();
    const a = await hget(`/book/${SHOP}/t/${PRODUCT}/cal?lang=en`), b = await hget(`/book/${SHOP}/t/${PRODUCT}?lang=en`);
    const dayLinks = [...a.body.matchAll(/<a data-testid="book-day-[^"]+"[^>]*>/g)].map((m) => m[0]);
    ok(dayLinks.length > 0, "ไม่มีวันที่กดได้ในเดือน (ฟิกซ์เจอร์)");
    ok(dayLinks.every((l) => /href="\/book\/andaman-dive\/t\/racha-yai-day-trip\?lang=en&amp;m=\d{4}-\d{2}&amp;d=\d{4}-\d{2}-\d{2}"/.test(l) && /target="_blank"/.test(l) && /rel="noopener"/.test(l)), `ลิงก์วัน ${dayLinks[0]}`);
    const next = /data-testid="book-cal-next" href="([^"]+)"/.exec(a.body)?.[1] ?? "";
    ok(next.startsWith(`/book/${SHOP}/t/${PRODUCT}/cal?`), `ลิงก์เดือน ${next}`);
    ok(!/data-testid="book-(day|chip)-[^"]+"[^>]*target=/.test(b.body), "หน้าสินค้าเดิมมี target");
    const cc = a.headers.get("cache-control") ?? "";
    ok(/private/.test(cc) && /no-store/.test(cc), `cache-control ${cc}`);
  });
  groupLine("C");

  // ═══════════════ V. ตัวนับช่อง (M9) ═══════════════
  console.log("\n── V: ช่อง EMBED (ตัวดัก SQL · ไม่เขียนร้าน seed) ──");
  await st("V-1", "[route] M9 openBookProduct channel EMBED ⇒ แถวนับช่อง 'EMBED' · ไม่ส่ง/ค่าอื่น ⇒ 'WEB' · หน้า (product + cal) อ่านหัวภายในด้วย embedOriginShape", async () => {
    const pub = (await import("@/lib/platform/trips-public")) as unknown as Record<string, AnyFn>;
    const chans = async (channel: unknown): Promise<string[]> => {
      const seen: string[] = [];
      const query = async (sql: unknown) => { const s = sql as { strings?: string[]; values?: unknown[] }; if ((s.strings ?? []).join("?").includes('INSERT INTO "TripLinkStat"')) seen.push(String((s.values ?? []).find((v) => v === "EMBED" || v === "WEB"))); return [{ rc: 1, rw: new Date(), sn: 1 }]; };
      const ip = nextIp();
      const key = `pc_${createHmac("sha256", `trips.public.client.v1:${SECRET}`).update(ip).digest("hex").slice(0, 40)}`;
      const r = (await pub.openBookProduct!({ shop: SHOP, productSlug: PRODUCT, query: {}, acceptLanguage: "th", clientKey: key, countView: true, channel }, { deps: { query } })) as Rec;
      ok(r.ok === true, `เปิดหน้าไม่ได้ ${fmt(r)}`);
      return seen;
    };
    eq([await chans("EMBED"), await chans(undefined), await chans("LIFF"), await chans("embed")], [["EMBED"], ["WEB"], ["WEB"], ["WEB"]], "ช่องที่นับ");
    for (const f of ["src/app/book/[shop]/t/[productSlug]/page.tsx", "src/app/book/[shop]/t/[productSlug]/cal/page.tsx"]) ok(/embedOriginShape\(h\.get\(EMBED_HEADER\)\) \? "EMBED" : "WEB"/.test(read(f)), `${f} ไม่อ่านหัวภายใน`);
  });
  groupLine("V");

  // ═══════════════ G. ภาพหัวตอบก่อน/หลัง (ด่านบังคับของ proxy.ts) ═══════════════
  console.log("\n── G: ภาพหัวตอบก่อน/หลัง (ทุกตัวอักษร) ──");
  const BEFORE_HTTP = "ledger/trips-probes/w3.1/before.json", BEFORE_IN = "ledger/trips-probes/w3.1/before-inproc.json";
  await st("G-1", "[proxy] ★5 ในโพรเซส: หัวตอบทุกตัว (รวม x-middleware-* ที่ส่งต่อ) ของทุกกรณีในโพรบ (/ · /app · /f · /doc · backoffice · custom host · กิ่ง rewrite production · /book ไม่ฝัง · บัตรปลอม/บัตรจริงบนเส้นอื่น) = ก่อนใบ", async () => {
    ok(existsSync(join(ROOT, BEFORE_IN)), `ไม่มี ${BEFORE_IN}`);
    const before = (JSON.parse(read(BEFORE_IN)) as { rows: InprocRow[] }).rows;
    const after = await inprocSnap(SECRET);
    eq(after.map((r) => r.name), before.map((r) => r.name), "ชุดกรณี");
    const diff = after.filter((r, i) => !isDeepStrictEqual(r, before[i])).map((r) => r.name);
    if (diff.length) writeFileSync(join(ROOT, "scratchpad/w3.1/after-inproc.json"), JSON.stringify(after, null, 1));
    eq(diff, [], "กรณีที่ต่าง");
  });
  await st("G-2", "[http] ★5 ★8 เซิร์ฟเวอร์จริง: สถานะ + หัวตอบ (หลังกฎตัด) + HTML (normV8) + JS ที่โหลด ของทุกกรณีในโพรบ = ก่อนใบ (build ก่อนใบ)", async () => {
    needBase();
    ok(existsSync(join(ROOT, BEFORE_HTTP)), `ไม่มี ${BEFORE_HTTP}`);
    const before = (JSON.parse(read(BEFORE_HTTP)) as { rows: SnapRow[] }).rows;
    const after = await snap(BASE_URL, buildIdOf(), "/root/trips-runs/l3-w31-b1/after-raw", SECRET);
    eq(after.map((r) => r.name), before.map((r) => r.name), "ชุดกรณี");
    const diff: string[] = [];
    for (const [i, a] of after.entries()) {
      const b = before[i]!;
      for (const k of ["status", "headers"] as const) if (!isDeepStrictEqual(a[k], b[k])) diff.push(`${a.name}.${k}`);
    }
    // ORACLE-EDIT (ผู้คุม · 9 ธ.ค. · หลังรวม A1.8a): เนื้อ HTML/JS ของหน้าจอง (htmlSha · scripts · scriptBytes) เทียบ build ก่อนใบ W3.1 = ข้อมูล (ℹ️) ไม่ใช่ด่าน
    // — ใบหลัง ๆ แก้หน้าจองโดยชอบ (A1.8 ลิงก์เอเจนซี่) ภาพ "ก่อน" จึงเก่าเสมอ · สถานะ + หัวตอบ (frame-ancestors/CSP/คุกกี้) ยังเป็นด่านเท่าเดิม
    const bodyDiff: string[] = [];
    for (const [i, a] of after.entries()) for (const k of ["htmlSha", "scripts", "scriptBytes"] as const) if (!isDeepStrictEqual(a[k], before[i]![k])) bodyDiff.push(`${a.name}.${k}`);
    if (bodyDiff.length) console.log(`     ℹ️ G-2 เนื้อหน้า/JS ต่างจากภาพก่อนใบ W3.1 (ข้อมูล): ${JSON.stringify(bodyDiff)}`);
    if (diff.length || bodyDiff.length) writeFileSync(join(ROOT, "scratchpad/w3.1/after.json"), JSON.stringify(after, null, 1));
    eq(diff, [], "ที่ต่าง (สถานะ/หัวตอบ)");
    // มติรอบ 2: ชื่อคุกกี้ใน Set-Cookie (ภาพ "ก่อน" ไม่ได้เก็บ) — ไม่มีคุกกี้บัตรหลุดในทุกกรณีของภาพ
    const tep = after.filter((r) => (r.setCookieNames ?? []).some((n) => n.startsWith("__Host-tep-"))).map((r) => r.name);
    eq(tep, [], "กรณีที่มี Set-Cookie บัตร");
    console.log(`     Set-Cookie (ชื่อ) ที่พบ: ${fmt(after.filter((r) => r.setCookieNames?.length).map((r) => `${r.name}:${r.setCookieNames!.join("+")}`)) || "ไม่มี"}`);
  });
  await st("G-3", "[proxy] มติรอบ 2 กรณีเพิ่ม (ไม่มีภาพ HTTP ก่อนใบ): proxy() ก่อนใบ (git 6e6cc8871) เทียบปัจจุบันในโพรเซส ทุกหัวทุกตัวอักษร — /book · /book/ · /live (dest empty) · /b/<slug> · /api · /embed/<slug> · N3 เข้ารหัส · จุด/ทับกลับเข้ารหัส (ทุกกรณีมีบัตรจริง)", async () => {
    const before = await inprocWith(await oldProxy("6e6cc8871"), SNAP_EXTRA_INPROC, SECRET);
    const after = await inprocWith(proxyMod.proxy, SNAP_EXTRA_INPROC, SECRET);
    const diff = after.filter((r, i) => !isDeepStrictEqual(r, before[i])).map((r) => r.name);
    if (diff.length) writeFileSync(join(ROOT, "scratchpad/w3.1/g3-diff.json"), JSON.stringify({ before, after }, null, 1));
    eq(diff, [], "กรณีที่ต่าง");
    // ตัวควบคุม: proxy ก่อนใบจริง (ไม่ใช่ตัวปัจจุบัน) — กิ่งฝังของปัจจุบันต้องต่างจากก่อนใบ
    const ctl = [{ name: "ctl-embed", path: `/book/${SHOP}`, headers: { "sec-fetch-dest": "iframe", cookie: "<VALID>" } }];
    const b2 = await inprocWith(await oldProxy("6e6cc8871"), ctl, SECRET), a2 = await inprocWith(proxyMod.proxy, ctl, SECRET);
    ok(!isDeepStrictEqual(b2, a2) && a2[0]!.headers.some((h) => h.startsWith("content-security-policy: frame-ancestors")), "ตัวควบคุม: กิ่งฝังต้องต่างจากก่อนใบ");
  });
  await st("G-4", "[http] มติรอบ 2 กรณีใหม่ฝั่ง \"หลัง\" พร้อมค่าคาด: /embed/<slug> ไม่มี o/o ไม่อนุญาต ⇒ 403 · /book · /live (dest empty) · /b/<slug> · N3 เข้ารหัส · ทับกลับเข้ารหัส ⇒ สถานะตามคาด · XFO DENY · ไม่มี CSP · ไม่มี Set-Cookie", async () => {
    needBase();
    const got = await snapNew(BASE_URL, SECRET);
    const bad = got.filter((g, i) => { const e = SNAP_NEW_HTTP[i]!.expect; return g.status !== e.status || g.xfo !== e.xfo || g.csp !== null || !isDeepStrictEqual(g.setCookieNames, e.setCookieNames); });
    eq(bad, [], "กรณีที่ไม่ตรงค่าคาด");
  });
  groupLine("G");

  // ═══════════════ B. เบราว์เซอร์ (หน้าแม่ต่างต้นทางจริง) ═══════════════
  console.log("\n── B: เบราว์เซอร์ (https://shop-w31qc.com ฝัง https://app.test → เซิร์ฟเวอร์ QC) ──");
  const P1 = `?lang=th`;
  void P1;
  await st("B-1", "[browser] ปุ่ม (button): กด ⇒ โมดัลเต็มจอ + เฟรมโหลดหน้าร้าน (frame-ancestors ผ่าน · ได้ ready ไม่ขึ้นลิงก์ fallback) · Esc ปิด + คืนโฟกัสปุ่ม · th/en · 390/1024/1440", async () => {
    needBase(); needFx();
    for (const lang of ["th", "en"]) for (const w of [390, 1024, 1440]) {
      browserIp = nextIp();
      const ctx = await (await br()).createBrowserContext();
      try {
        const { p, errs } = await openParent("shop-w31qc.com", `/btn-${lang}-${w}.html`, parentHtml("ปุ่ม", `<p>ปุ่มจองของร้าน:</p>${tag({ shop: SHOP, product: PRODUCT, lang })}`), w, ctx);
        await p.click("main button");
        const f = await waitFor(async () => { const fr = appFrame(p); return fr && fr.url().includes(`/book/${SHOP}/t/${PRODUCT}`) ? fr : null; }, 30_000, "เฟรมหน้าสินค้า");
        await waitFor(() => f.evaluate<boolean>(`!!document.querySelector("[data-book-embed-bar]") && document.readyState === "complete"`), 30_000, "หน้าในเฟรมโหลดเสร็จ");
        await sleep(6500);
        const st1 = await p.evaluate<{ dialog: boolean; fallback: number; iframe: boolean }>(`({ dialog: !!document.querySelector('[role="dialog"][aria-modal="true"]'), fallback: [...document.querySelectorAll('[role="dialog"] a')].length, iframe: !!document.querySelector('[role="dialog"] iframe') })`);
        eq(st1, { dialog: true, fallback: 0, iframe: true }, `${lang} ${w} โมดัลหลัง 6.5 วิ`);
        await shot(p, `button-${lang}-${w}`);
        await p.keyboard.press("Escape");
        eq(await p.evaluate<[boolean, boolean]>(`[!!document.querySelector('[role="dialog"]'), document.activeElement === document.querySelector("main button")]`), [false, true], `${lang} ${w} Esc + โฟกัส`);
        eq(errs.filter((e) => !/favicon/.test(e)), [], `${lang} ${w} error ของหน้าแม่`);
      } finally { await ctx.close(); }
    }
  });
  await st("B-2", "[browser] ฝังทั้งหน้า (page): สูงตามเนื้อหา (ไม่มีแถบเลื่อนซ้อน ±2 px) · เปลี่ยนความกว้าง ⇒ สูงตาม · th/en · 390/1024/1440", async () => {
    needBase(); needFx();
    for (const lang of ["th", "en"]) for (const w of [390, 1024, 1440]) {
      browserIp = nextIp();
      const ctx = await (await br()).createBrowserContext();
      try {
        const { p } = await openParent("shop-w31qc.com", `/page-${lang}-${w}.html`, parentHtml("ฝังทั้งหน้า", `<h2>จองทัวร์</h2>${tag({ shop: SHOP, product: PRODUCT, mode: "page", lang })}<p>ท้ายหน้าเว็บร้าน</p>`), w, ctx);
        const f = await waitFor(async () => appFrame(p) ?? null, 30_000, "เฟรม");
        await waitFor(() => f.evaluate<boolean>(`document.readyState === "complete"`), 30_000, "โหลดเฟรม");
        // เสถียร = ผ่านสองครั้งติดห่าง 1 วิ (ระหว่างโหลด CSS/ฟอนต์ความสูงเปลี่ยนได้) · ไม่มีแถบเลื่อนซ้อน = scrollHeight ≤ innerHeight + 2
        let last = "";
        const measure = async () => {
          const ih = await p.evaluate<number>(`document.querySelector("main iframe") ? Math.round(document.querySelector("main iframe").getBoundingClientRect().height) : 0`);
          const m = await f.evaluate<{ dh: number; sh: number; inner: number }>(`({ dh: Math.ceil(document.documentElement.getBoundingClientRect().height), sh: document.documentElement.scrollHeight, inner: window.innerHeight })`);
          last = fmt({ ih, ...m });
          return ih > 700 && Math.abs(ih - m.dh) <= 2 && m.sh <= m.inner + 2;
        };
        await waitFor(async () => (await measure()) && (await sleep(1000), await measure()), 20_000, `ความสูงเฟรมเท่าเนื้อหาและไม่มีแถบเลื่อนซ้อน (${lang} ${w}) ล่าสุด ${last}`).catch((e) => { throw new AssertFail(`${errMsg(e)} · ${last}`); });
        await shot(p, `page-${lang}-${w}`);
      } finally { await ctx.close(); }
    }
  });
  await st("B-3", "[browser] ปฏิทิน (calendar): โหลด /cal ในเฟรม · ลิงก์วันเปิดแท็บใหม่ (target=_blank) · เลื่อนเดือนอยู่ในเฟรม · th/en · 390/1024/1440", async () => {
    needBase(); needFx();
    for (const lang of ["th", "en"]) for (const w of [390, 1024, 1440]) {
      browserIp = nextIp();
      const ctx = await (await br()).createBrowserContext();
      try {
        const { p } = await openParent("shop-w31qc.com", `/cal-${lang}-${w}.html`, parentHtml("ปฏิทิน", `<h2>วันว่าง</h2>${tag({ shop: SHOP, product: PRODUCT, mode: "calendar", lang })}`), w, ctx);
        const f = await waitFor(async () => { const fr = appFrame(p); return fr && fr.url().includes("/cal") ? fr : null; }, 30_000, "เฟรม /cal");
        await waitFor(() => f.evaluate<boolean>(`document.readyState === "complete" && !!document.querySelector('[data-testid="book-cal-embed"]')`), 30_000, "ปฏิทิน");
        const links = await f.evaluate<string[]>(`[...document.querySelectorAll('a[data-testid^="book-day-"],a[data-testid^="book-chip-"]')].map(a => a.target + "|" + a.rel)`);
        ok(links.length > 0 && links.every((l) => l === "_blank|noopener"), `${lang} ${w} ลิงก์วัน ${fmt(links.slice(0, 3))}`);
        await sleep(800);
        await shot(p, `calendar-${lang}-${w}`);
        if (w === 1024) {
          await f.evaluate(`document.querySelector('[data-testid="book-cal-next"]').click()`);
          const f2 = await waitFor(async () => { const fr = appFrame(p); return fr && /\/cal\?.*m=/.test(fr.url()) ? fr : null; }, 30_000, "เลื่อนเดือนในเฟรม");
          await waitFor(() => f2.evaluate<boolean>(`!!document.querySelector('[data-testid="book-cal-embed"]')`), 30_000, "เดือนถัดไปในเฟรม (บัตรผ่าน)");
        }
      } finally { await ctx.close(); }
    }
  });
  await st("B-4", "[browser] ★ origin ไม่อยู่ในรายการ (https://evil.example) ⇒ เฟรมไม่ขึ้น ⇒ 6 วิ แล้วแทนด้วยลิงก์เปิดแท็บใหม่ (href = หน้าจองสาธารณะ) · ปุ่ม: ลิงก์ในโมดัล · เปิด /book ใน iframe ตรงไม่ผ่าน /embed ⇒ ถูกบล็อก", async () => {
    needBase(); needFx();
    browserIp = nextIp();
    const ctx = await (await br()).createBrowserContext();
    try {
      const { p } = await openParent("evil.example", "/x.html", parentHtml("evil", `${tag({ shop: SHOP, product: PRODUCT, mode: "page", lang: "th" })}<div id="b2">${tag({ shop: SHOP, lang: "en" })}</div><iframe id="raw" src="${APP}/book/${SHOP}?lang=th" style="width:600px;height:300px"></iframe>`), 1024, ctx);
      await p.click("#b2 button");
      await sleep(7000);
      const r = await p.evaluate<{ links: string[]; frames: number; modal: string[] }>(`({ links: [...document.querySelectorAll("main > div:not(#b2) a")].map(a => a.href + "|" + a.target), frames: document.querySelectorAll("main > div iframe").length, modal: [...document.querySelectorAll('[role="dialog"] a')].map(a => a.href + "|" + a.target) })`);
      eq(r, { links: [`${APP}/book/${SHOP}/t/${PRODUCT}?lang=th|_blank`], frames: 0, modal: [`${APP}/book/${SHOP}?lang=en|_blank`] }, "fallback");
      const raw = p.frames().find((f) => f.name() === "" && f.url().startsWith(`${APP}/book/${SHOP}?`));
      const rawLoaded = raw ? await raw.evaluate<boolean>(`!!document.querySelector("[data-book-shell]")`).catch(() => false) : false;
      eq(rawLoaded, false, "iframe ตรงไม่ผ่าน /embed โหลดได้");
      await shot(p, "fallback-evil-1024");
    } finally { await ctx.close(); }
  });
  await st("B-5", "[browser] ★9 embed.js ทิ้งข้อความปลอม: origin อื่น · source อื่น (เฟรม origin เดียวกันที่ไม่ใช่ของเรา) · ns/v ผิด · h นอกช่วง/ไม่ใช่จำนวนเต็ม/สตริง · คีย์เกิน · ค่าถูกจากเฟรมจริง ⇒ ใช้", async () => {
    needBase(); needFx();
    browserIp = nextIp();
    const ctx = await (await br()).createBrowserContext();
    try {
      const { p } = await openParent("shop-w31qc.com", "/msg.html", parentHtml("msg", `${tag({ shop: SHOP, product: PRODUCT, mode: "page", lang: "th" })}<iframe id="other" src="${APP}/f/qc-w31-x" style="width:10px;height:10px"></iframe>`), 1024, ctx);
      const f = await waitFor(async () => { const fr = appFrame(p); return fr && fr.url().includes("/book/") ? fr : null; }, 30_000, "เฟรม");
      await waitFor(() => f.evaluate<boolean>(`document.readyState === "complete"`), 30_000, "โหลด");
      await sleep(1000);
      const H = () => p.evaluate<number>(`Math.round(document.querySelector("main > div iframe").getBoundingClientRect().height)`);
      const h0 = await H();
      const send = async (where: "frame" | "other" | "self", msg: string) => {
        if (where === "self") await p.evaluate(`window.postMessage(${msg}, "*")`);
        else { const fr = where === "frame" ? f : p.frames().find((x) => x.url() === `${APP}/f/qc-w31-x`)!; await fr.evaluate(`parent.postMessage(${msg}, "*")`); }
        await sleep(300);
        return H();
      };
      const fake = [
        ["self", `{ns:"shark-trips",v:1,type:"resize",h:333}`], ["other", `{ns:"shark-trips",v:1,type:"resize",h:334}`], ["frame", `{ns:"shark-tripz",v:1,type:"resize",h:335}`],
        ["frame", `{ns:"shark-trips",v:2,type:"resize",h:336}`], ["frame", `{ns:"shark-trips",v:"1",type:"resize",h:337}`], ["frame", `{ns:"shark-trips",v:1,type:"resize",h:119}`],
        ["frame", `{ns:"shark-trips",v:1,type:"resize",h:20001}`], ["frame", `{ns:"shark-trips",v:1,type:"resize",h:338.5}`], ["frame", `{ns:"shark-trips",v:1,type:"resize",h:"339"}`],
        ["frame", `{ns:"shark-trips",v:1,type:"resize",h:340,url:"x"}`], ["frame", `{ns:"shark-trips",v:1,type:"blocked"}`], ["frame", `[1,2]`], ["frame", `"x"`], ["frame", `null`],
        ["frame", `{ns:"shark-trips",v:1,type:"close"}`], ["frame", `{ns:"shark-trips",v:1,type:"close",h:400}`], ["other", `{ns:"shark-trips",v:1,type:"close"}`],
      ] as const;
      const moved: string[] = [];
      for (const [w2, m] of fake) if ((await send(w2, m)) !== h0) moved.push(`${w2} ${m}`);
      eq(moved, [], "ข้อความปลอมที่ถูกใช้");
      eq(await send("frame", `{ns:"shark-trips",v:1,type:"resize",h:345}`), 345, "ตัวควบคุม: ข้อความถูกจากเฟรมจริง");
    } finally { await ctx.close(); }
  });
  await st("B-6", "[browser] ★9 data-label มี <img onerror> ⇒ แสดงเป็นข้อความ (ไม่มี img) · ตัดที่ 40 ตัว · data-* ผิดรูป (shop ตัวใหญ่) ⇒ ไม่สร้างอะไร · หลายสคริปต์ต่อหน้า", async () => {
    needBase();
    browserIp = nextIp();
    const ctx = await (await br()).createBrowserContext();
    try {
      const label = `<img src=x onerror="window.__pwn=1">${"x".repeat(30)}`;
      const { p } = await openParent("shop-w31qc.com", "/xss.html", parentHtml("xss", `<div id="a">${tag({ shop: SHOP, label })}</div><div id="b">${tag({ shop: "Andaman-Dive" })}</div><div id="c">${tag({ shop: SHOP, mode: "page" })}${tag({ shop: SHOP })}</div>`), 1024, ctx);
      const r = await p.evaluate<{ text: string; imgs: number; pwn: boolean; b: number; c: number }>(`({ text: document.querySelector("#a button").textContent, imgs: document.querySelectorAll("main img").length, pwn: !!window.__pwn, b: document.querySelectorAll("#b button,#b iframe").length, c: document.querySelectorAll("#c button,#c iframe").length })`);
      eq(r, { text: label.slice(0, 40), imgs: 0, pwn: false, b: 0, c: 2 }, "ผล");
    } finally { await ctx.close(); }
  });
  await st("B-7", "[browser] ★10 J3 แถบ \"เปิดในแท็บใหม่\" ชี้ URL ปัจจุบันตอนกด (หลังเปลี่ยน URL ฝั่งไคลเอนต์) · N3 ลิงก์ที่มี do= ⇒ เปิดแท็บใหม่ · ไม่มี listener message ในเฟรม", async () => {
    needBase(); needFx();
    browserIp = nextIp();
    const ctx = await (await br()).createBrowserContext();
    try {
      const { p } = await openParent("shop-w31qc.com", "/bar.html", parentHtml("bar", tag({ shop: SHOP, product: PRODUCT, mode: "page", lang: "th" })), 1024, ctx);
      const f = await waitFor(async () => { const fr = appFrame(p); return fr && fr.url().includes("/book/") ? fr : null; }, 30_000, "เฟรม");
      await waitFor(() => f.evaluate<boolean>(`document.readyState === "complete"`), 30_000, "โหลด");
      const r = await f.evaluate<{ before: string; after: string; target: string; doTarget: string; plain: string }>(`(() => {
        const b = document.querySelector("[data-book-embed-bar]");
        const before = b.href;
        history.pushState({}, "", "/book/${SHOP}/my/qc-w31-token");
        let atClick = "";
        b.addEventListener("click", (e) => { e.preventDefault(); atClick = location.href; }, { once: true });
        b.click();
        const a = document.createElement("a"); a.href = "/book/${SHOP}/my/qc-w31-token?do=cancel"; document.body.appendChild(a);
        a.addEventListener("click", (e) => e.preventDefault(), { once: true }); a.click();
        const c = document.createElement("a"); c.href = "/book/${SHOP}"; document.body.appendChild(c);
        c.addEventListener("click", (e) => e.preventDefault(), { once: true }); c.click();
        return { before, after: b.href === atClick ? "=location" : b.href + " ≠ " + atClick, target: b.target, doTarget: a.target + "|" + a.rel, plain: c.target };
      })()`);
      ok(r.before.startsWith(`${APP}/book/${SHOP}/t/${PRODUCT}`), `href เริ่มต้น ${r.before}`);
      // รอบ 4: pushState ด้วยสถานะที่ไม่ใช่ของ Next ⇒ ตัวนำทางของ Next รับไปทำเอง (URL อาจยังไม่เปลี่ยนทันที) — เกณฑ์คือ href ของแถบ = URL จริง ณ ตอนกด (B-9 ตรวจการเปลี่ยน history โดยตรง)
      eq([r.after, r.target, r.doTarget, r.plain], ["=location", "_blank", "_blank|noopener", ""], "แถบ/ลิงก์");
    } finally { await ctx.close(); }
  });
  await st("B-8", "[browser] H5 (รอบ 4) Esc ขณะโฟกัสอยู่ในเฟรมของโมดัล ⇒ ปิดโมดัล + คืนโฟกัสปุ่ม · ข้อความ close ปลอมจากเฟรม origin เดียวกันที่ไม่ใช่ของโมดัล / จากหน้าแม่ ⇒ ไม่ปิด", async () => {
    needBase(); needFx();
    browserIp = nextIp();
    const ctx = await (await br()).createBrowserContext();
    try {
      const { p } = await openParent("shop-w31qc.com", "/esc.html", parentHtml("esc", `${tag({ shop: SHOP, product: PRODUCT, lang: "th" })}<iframe id="other" src="${APP}/f/qc-w31-x" style="width:10px;height:10px"></iframe>`), 1024, ctx);
      await p.click("main button");
      const f = await waitFor(async () => p.frames().find((fr) => fr.url().startsWith(`${APP}/book/`)) ?? null, 30_000, "เฟรมโมดัล");
      await waitFor(() => f.evaluate<boolean>(`document.readyState === "complete"`), 30_000, "โหลด");
      await sleep(500);
      const open = () => p.evaluate<boolean>(`!!document.querySelector('[role="dialog"]')`);
      await p.evaluate(`window.postMessage({ns:"shark-trips",v:1,type:"close"}, "*")`);
      await p.frames().find((x) => x.url() === `${APP}/f/qc-w31-x`)!.evaluate(`parent.postMessage({ns:"shark-trips",v:1,type:"close"}, "*")`);
      await sleep(400);
      eq(await open(), true, "ข้อความ close ปลอม (หน้าแม่ / เฟรมอื่น origin เดียวกัน) ต้องไม่ปิด");
      await f.evaluate(`(document.querySelector("#bkbar") || document.body).focus()`);
      eq(await f.evaluate<boolean>(`document.hasFocus()`), true, "ตัวควบคุม: โฟกัสอยู่ในเฟรม");
      await p.keyboard.press("Escape");
      await waitFor(async () => !(await open()), 5000, "โมดัลปิดด้วย Esc จากในเฟรม");
      eq(await p.evaluate<boolean>(`document.activeElement === document.querySelector("main button")`), true, "คืนโฟกัสปุ่ม");
    } finally { await ctx.close(); }
  });
  await st("B-9", "[browser] H3 (รอบ 4) href ของแถบ \"เปิดในแท็บใหม่\" ตาม URL ปัจจุบันเมื่อ history เปลี่ยน (pushState/replaceState/popstate) และตอน pointerdown / contextmenu / focus — ไม่ต้องรอ click", async () => {
    needBase(); needFx();
    browserIp = nextIp();
    const ctx = await (await br()).createBrowserContext();
    try {
      const { p } = await openParent("shop-w31qc.com", "/h3.html", parentHtml("h3", tag({ shop: SHOP, product: PRODUCT, mode: "page", lang: "th" })), 1024, ctx);
      const f = await waitFor(async () => { const fr = appFrame(p); return fr && fr.url().includes("/book/") ? fr : null; }, 30_000, "เฟรม");
      await waitFor(() => f.evaluate<boolean>(`document.readyState === "complete"`), 30_000, "โหลด");
      await sleep(1500); // ให้ Next hydrate ก่อน (เส้นจริงคือ redirect ฝั่งไคลเอนต์หลัง hydrate)
      const r: string[] = [];
      await f.evaluate(`history.pushState(history.state, "", "/book/${SHOP}/t/${PRODUCT}?lang=th&qc=a")`);
      await sleep(300);
      r.push(await f.evaluate<string>(`document.getElementById("bkbar").href`));
      await f.evaluate(`history.replaceState(history.state, "", "/book/${SHOP}/t/${PRODUCT}?lang=th&qc=b")`);
      await sleep(300);
      r.push(await f.evaluate<string>(`document.getElementById("bkbar").href`));
      for (const ev of ["pointerdown", "contextmenu", "focus"]) r.push(await f.evaluate<string>(`(() => { const b = document.getElementById("bkbar"), real = location.href; b.href = "${APP}/stale"; b.dispatchEvent(new Event("${ev}")); return (b.href === real ? "ok:" : "stale:") + "${ev}"; })()`));
      eq(r, [`${APP}/book/${SHOP}/t/${PRODUCT}?lang=th&qc=a`, `${APP}/book/${SHOP}/t/${PRODUCT}?lang=th&qc=b`, "ok:pointerdown", "ok:contextmenu", "ok:focus"], "href ของแถบ");
    } finally { await ctx.close(); }
  });
  await st("B-10", "[browser] H1 H6 (รอบ 4) ฝังทั้งหน้าที่ 390 (เฟรม 350): ไม่มีแถบล่าง fixed ท้ายเฟรม · ปุ่มหลัก (book-continue) อยู่ต่อจากก้อนจำนวนคนภายใน 1 จอ · ป้าย \"ผู้ใหญ่\" บรรทัดเดียว · โมดัล (เฟรมสูงคงที่) ยังมีแถบล่าง fixed เหมือนเดิม", async () => {
    needBase(); needFx();
    for (const lang of ["th", "en"]) {
      browserIp = nextIp();
      const ctx = await (await br()).createBrowserContext();
      try {
        const { p } = await openParent("shop-w31qc.com", `/h1-${lang}.html`, parentHtml("h1", tag({ shop: SHOP, product: PRODUCT, mode: "page", lang })), 390, ctx);
        let f = await waitFor(async () => { const fr = appFrame(p); return fr && fr.url().includes("/book/") ? fr : null; }, 30_000, "เฟรม");
        await waitFor(() => f.evaluate<boolean>(`document.readyState === "complete" && document.documentElement.hasAttribute("data-book-embed-fit")`), 30_000, "เฟรมโหมดสูงตามเนื้อหา");
        // เลือกผู้ใหญ่ 1 คน ด้วยฟอร์มจริงในเฟรม (ปุ่ม + ของแถวผู้ใหญ่ · GET ไม่ต้องมี JS)
        await f.evaluate(`document.querySelector('[data-testid="book-pax-ADULT"] form:last-of-type button').click()`);
        f = await waitFor(async () => { const fr = appFrame(p); return fr && /n\.ADULT=1/.test(fr.url()) ? fr : null; }, 30_000, "เลือกผู้ใหญ่ 1");
        await waitFor(() => f.evaluate<boolean>(`document.readyState === "complete" && !!document.querySelector('[data-testid="book-continue"]')`), 30_000, "ปุ่มหลัก");
        await sleep(800);
        const m = await f.evaluate<{ bar: string; selBottom: number; btnTop: number; frameH: number; label: { h: number; lh: number; text: string } }>(`(() => {
          const r = (s) => document.querySelector(s).getBoundingClientRect();
          const bar = getComputedStyle(document.querySelector("[data-book-bottombar]")).display;
          const lab = document.querySelector('[data-testid="book-pax-ADULT"] > div:first-child > div:first-child'), cs = getComputedStyle(lab);
          return { bar, selBottom: Math.round(r('[data-testid="book-select"]').bottom), btnTop: Math.round(r('[data-testid="book-continue"]').top), frameH: document.documentElement.offsetHeight,
            label: { h: Math.round(lab.getBoundingClientRect().height), lh: parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.5, text: lab.textContent } };
        })()`);
        console.log(`     H1 ${lang} 390: ก้อนจำนวนคนล่าง ${m.selBottom} · ปุ่มหลักบน ${m.btnTop} · สูงเฟรม ${m.frameH} · แถบล่าง display ${m.bar} · ป้าย ${m.label.text} สูง ${m.label.h}/${m.label.lh}`);
        ok(m.bar === "none", `${lang}: แถบล่างยังแสดง (${m.bar})`);
        ok(m.btnTop > m.selBottom && m.btnTop - m.selBottom <= 844 && m.btnTop < m.frameH - 844, `${lang}: ปุ่มหลักไม่อยู่ภายใน 1 จอหลังก้อนจำนวนคน หรืออยู่จอสุดท้ายของเฟรม ${fmt(m)}`);
        ok(m.label.h <= m.label.lh * 1.2, `${lang}: ป้ายผู้ใหญ่ขึ้นหลายบรรทัด ${fmt(m.label)}`);
        await shot(p, `h1-page-${lang}-390-adult1`);
      } finally { await ctx.close(); }
    }
    browserIp = nextIp();
    const ctx = await (await br()).createBrowserContext();
    try {
      const { p } = await openParent("shop-w31qc.com", "/h1-modal.html", parentHtml("h1m", tag({ shop: SHOP, product: PRODUCT, lang: "th" })), 390, ctx);
      await p.click("main button");
      const f = await waitFor(async () => { const fr = appFrame(p); return fr && fr.url().includes("/book/") ? fr : null; }, 30_000, "เฟรมโมดัล");
      await waitFor(() => f.evaluate<boolean>(`document.readyState === "complete"`), 30_000, "โหลด");
      eq(await f.evaluate<[string, boolean]>(`[getComputedStyle(document.querySelector("[data-book-bottombar]")).position, document.documentElement.hasAttribute("data-book-embed-fit")]`), ["fixed", false], "โมดัลคงแถบล่าง fixed");
    } finally { await ctx.close(); }
  });
  groupLine("B");

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : 0;
} catch (e) {
  record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { await fixtureOff(); } catch (e) { console.log(`  ⚠️ ลบแถวฟิกซ์เจอร์: ${errMsg(e)}`); }
  try { await (browser as Br | null)?.close(); } catch { /* */ } // TS แคบเป็น null ตรงนี้ (กำหนดในฟังก์ชัน)
  try { (tls as HttpsServer | null)?.close(); } catch { /* */ }
  try { rmSync(profile, { recursive: true, force: true }); if (tlsDir) rmSync(tlsDir, { recursive: true, force: true }); } catch { /* */ }
  try { const dbm = (await import("@/lib/core/db")) as unknown as { prisma?: { $disconnect?: () => Promise<void> } }; await dbm.prisma?.$disconnect?.(); } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS W3.1 · embed.js =====\nผ่าน ${by("PASS").length}/${cks.length} · ไม่ผ่าน ${by("FAIL").length} · ข้าม ${by("SKIP").length}${BASE_URL ? "" : " (ไม่มี --base)"}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, base: BASE_URL || null, total: cks.length, passed: by("PASS").length, failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
