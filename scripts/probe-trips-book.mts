// probe-trips-book.mts — โพรบหน้าจองสาธารณะ /book/[shop] ของ RUN TRIPS ใบ W1.5 (§1.1 ความเร็ว V1–V7 · §1.2 B* ผ่าน probe-trips-book-a11y.mts)
// ผู้เขียนข้อสอบ W1.5a รอบ 0 (2 ธ.ค. 2569 · ก่อนผู้สร้าง) — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม)
// ใช้ (ต้องมี QC server = production build บน .env.qc-trips · ผู้คุมเปิด · ไม่มี base ปริยาย · :3215 ⇒ exit 2):
//   bash scripts/iso.sh bash scripts/qc-trips.sh pnpm exec tsx scripts/probe-trips-book.mts --base http://127.0.0.1:3242 --perf --out <ไฟล์.json>
//   … --a11y --out <ไฟล์.json> [--brands none,seed,yellow]  # B1–B8 B10 B11 + axe ไขว้ (ตั้ง/คืนสีแบรนด์ร้าน seed ใน finally · รอแคชตราสินค้า 60 วิของเซิร์ฟเวอร์)
//   ตัวเลือก: --runs 7 · --profiles slow,fast,none · --only P1,P3 · --langs th,en · --book-date 2026-12-31 (ปริยาย = รอบราคาพิเศษของ seed)
// นิยาม (ใบ §1.1): 4G ช้า = latency 150 ms · ลง 1.6 Mbps · ขึ้น 750 Kbps · CPU×4 (หลัก) · 4G เร็ว = 40 ms · 9 Mbps · 1.5 Mbps · CPU×4 (บันทึก) · none = ไม่จำลอง (ใช้วัด TTFB เท่านั้น)
//   จอ 390×844 DPR 2 isMobile · ปิดแคช · อุ่น 1 รอบ (ทิ้ง) แล้ววัด N รอบ · p50/p90/IQR · IQR > 15% ของ p50 ⇒ วัดชุดนั้นใหม่ 1 ครั้ง (ยังเกิน ⇒ unstable: true)
//   LCP/CLS = PerformanceObserver(buffered) ฉีดก่อนเอกสาร · อ่านหลัง load + 1 วิ · TTFB = responseStart − requestStart (โปรไฟล์ none)
//   ไบต์ = Network.loadingFinished.encodedDataLength แยก document/script/stylesheet/font/other · HTML ดิบ (fetch ตรง) ⇒ ข้อความแอป pos/trips (V4) + <html lang> + ขนาดดิบ/gzip
// P5 (หน้ายืนยัน) ต้องถือที่: กด "ดำเนินการต่อ" บน P4 ด้วยเบราว์เซอร์ (ร้าน seed · รอบ --book-date) แล้วปล่อยที่ถือด้วย releaseBookHold ใน finally — วัดเฉพาะขนาด/JS (ใบ §1.1)
// 🔴 แต่ละโหลดใช้ x-forwarded-for ต่างกัน (198.51.100.x · ถังอ่าน 120/นาทีต่อเครื่อง) · ไม่ล็อกอิน · ไม่เขียนฐานนอกจากการถือ P5 (ปล่อยใน finally) และถังอัตรา
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import { gzipSync } from "node:zlib";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { RACHA_DEPARTURE_PRICE_1231, SHOP_DIVE } from "./trips-fixture.mjs";

loadTripsQcEnv("probe-trips-book");
const argv = process.argv.slice(2);
const argOf = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const BASE = (argOf("--base") ?? "").replace(/\/+$/, "");
const OUT = argOf("--out") ?? "";
const RUNS = Number(argOf("--runs") ?? 7);
const MODES = { perf: argv.includes("--perf"), a11y: argv.includes("--a11y") };
const PROFILES = (argOf("--profiles") ?? "slow,fast,none").split(",");
const LANGS = (argOf("--langs") ?? "th,en").split(",") as ("th" | "en")[];
const ONLY = argOf("--only")?.split(",") ?? null;
const BOOK_DATE = argOf("--book-date") ?? RACHA_DEPARTURE_PRICE_1231.date;
// ═══════════════ W1.5b ▸ --live (ผู้สร้าง W1.5b · ใบ §2.3 §4.2 ข้อ 3) — แท็บเดียวเปิด JS บนหน้าสินค้า P3 ของร้าน seed: คำขอ /live ต่อนาที (แท็บมองเห็น) ◂
//   · สถานะตัวเกาะ/ข้อความสดหลังโหลด (ต้องว่าง) · CLS รวมช่วงที่ตัวเกาะทำงาน (V2) · ไบต์ JS ที่โอน (V5) · endpoint ตรง 20 ครั้ง: สถานะ/คีย์/หัว + เวลาตอบ p50
//   ไม่ถือที่ · ไม่เขียนฐานนอกจากถังอ่านของ IP ทดสอบ · ใช้: … --base http://127.0.0.1:<port> --live --out <ไฟล์.json> [--live-sec 130] [--langs th,en]
if (argv.includes("--live")) {
  if (!BASE || !OUT || !/^\d{4}-\d{2}-\d{2}$/.test(BOOK_DATE) || new URL(BASE).port === "3215") {
    console.error("❌ ใช้: --base http://127.0.0.1:<port> --live --out <ไฟล์.json> [--live-sec 130] [--langs th,en] (ห้าม :3215)");
    process.exit(2);
  }
  const liveSec = Math.max(10, Number(argOf("--live-sec") ?? 130));
  const page0 = `/book/${SHOP_DIVE.tenant.slug}/t/racha-yai-day-trip`;
  const profile = `/tmp/chr-probe-live-${process.pid}`;
  let ipN = 0;
  const ipOf = () => `198.51.100.${(++ipN % 200) + 30}`; // ตัวช่วยของไฟล์ (nextIp · stat) ประกาศถัดลงไป ⇒ ใช้ตัวในบล็อกนี้
  const pct = (xs: number[], p: number) => [...xs].sort((x, y) => x - y)[Math.min(xs.length - 1, Math.floor((xs.length - 1) * p))] ?? NaN;
  const pptr = (await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string)) as { default: { launch(o: object): Promise<any> } };
  const browser = await pptr.default.launch({ executablePath: "/usr/bin/chromium-browser", args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=${profile}`] });
  const out: Record<string, unknown> = { probe: "probe-trips-book --live", base: BASE, at: new Date().toISOString(), liveSec, pages: [] as unknown[], endpoint: null };
  try {
    for (const lang of LANGS) {
      const page = await browser.newPage();
      const cdp = await page.createCDPSession();
      const type = new Map<string, string>();
      const live: { status: number; ms: number }[] = [];
      let jsBytes = 0;
      const t0 = Date.now();
      await cdp.send("Network.enable");
      cdp.on("Network.responseReceived", (e: any) => { type.set(e.requestId, String(e.type).toLowerCase()); if (/\/live(\?|$)/.test(new URL(e.response.url).pathname + "?")) live.push({ status: e.response.status, ms: Date.now() - t0 }); });
      cdp.on("Network.loadingFinished", (e: any) => { if (type.get(e.requestId) === "script") jsBytes += Number(e.encodedDataLength || 0); });
      await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true });
      await page.setExtraHTTPHeaders({ "x-forwarded-for": ipOf() });
      await page.evaluateOnNewDocument(`(() => { window.__cls = 0; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true }); } catch {} })()`);
      const res = await page.goto(`${BASE}${page0}?lang=${lang}&m=${BOOK_DATE.slice(0, 7)}&d=${BOOK_DATE}`, { waitUntil: "networkidle0", timeout: 90_000 });
      const read = () => page.evaluate(`(() => { const l = document.querySelector('[data-testid="book-live"]'), n = document.querySelector('[data-testid="book-live-note"]');
        return { state: l ? l.getAttribute("data-state") : null, note: n ? n.textContent.trim() : null, cls: +Number(window.__cls || 0).toFixed(4), anim: document.getAnimations().length }; })()`);
      const first = await read();
      await new Promise((r) => setTimeout(r, liveSec * 1000));
      const last = await read();
      (out.pages as unknown[]).push({ lang, status: res ? res.status() : 0, first, last, jsBytes, liveRequests: live, perMinute: +((live.length * 60) / liveSec).toFixed(2) });
      console.log(`  ${lang}: HTTP ${res ? res.status() : 0} · ตัวเกาะ ${first.state}→${last.state} · ข้อความแรก "${first.note}" · คำขอ live ${live.length} ใน ${liveSec} วิ · CLS ${last.cls} · JS ${jsBytes} B`);
      await page.close();
    }
    const times: number[] = [];
    let shape = "";
    for (let k = 0; k < 20; k++) {
      const a = Date.now();
      const r = await fetch(`${BASE}${page0}/live?m=${BOOK_DATE.slice(0, 7)}&d=${BOOK_DATE}`, { headers: { "x-forwarded-for": ipOf() }, signal: AbortSignal.timeout(30_000) });
      const body = await r.text();
      times.push(Date.now() - a);
      shape = `${r.status} ${Object.keys(JSON.parse(body) as object).sort().join(",")} · ${r.headers.get("cache-control")} · ${r.headers.get("content-type")}`;
    }
    out.endpoint = { shape, p50: pct(times, 0.5), p90: pct(times, 0.9) };
    console.log(`  endpoint: ${shape} · p50 ${pct(times, 0.5)} ms · p90 ${pct(times, 0.9)} ms`);
  } finally {
    await browser.close().catch(() => undefined);
    for (const d of [profile, `/tmp/snap-private-tmp/snap.chromium${profile}`]) rmSync(d, { recursive: true, force: true });
  }
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log(`JSON_SUMMARY ${JSON.stringify({ probe: "probe-trips-book --live", out: OUT, pages: (out.pages as unknown[]).length })}`);
  process.exit(0);
}
if (!BASE || !OUT || (!MODES.perf && !MODES.a11y) || !/^\d{4}-\d{2}-\d{2}$/.test(BOOK_DATE) || !(RUNS >= 1)) {
  console.error("❌ ใช้: --base http://127.0.0.1:<port> --out <ไฟล์.json> (--perf | --a11y) [--runs 7] [--profiles slow,fast,none] [--only P1,…] [--langs th,en]");
  process.exit(2);
}
if (new URL(BASE).port === "3215") { console.error("❌ :3215 คือ server ของ CRM"); process.exit(2); }
{
  const ping = await fetch(`${BASE}/`, { redirect: "manual", signal: AbortSignal.timeout(8_000) }).catch((e: unknown) => e as Error);
  if (ping instanceof Error) { console.error(`❌ ต่อ ${BASE} ไม่ได้ (${ping.message.slice(0, 80)})`); process.exit(2); }
}

// ═══════════════ หน้า (ใบ §1.1) ═══════════════
export const SHOP = SHOP_DIVE.tenant.slug;
export const RACHA = "racha-yai-day-trip";
const M = BOOK_DATE.slice(0, 7);
export type PageId = "P1" | "P2" | "P3" | "P4" | "P5" | "P6";
export const PAGE_IDS: PageId[] = ["P1", "P2", "P3", "P4", "P5", "P6"];
export const pathOf = (id: PageId, lang: string, p5 = ""): string => { const t = `/book/${SHOP}/t/${RACHA}?lang=${lang}`;
  return id === "P1" ? `/book/${SHOP}?lang=${lang}` : id === "P2" ? t : id === "P3" ? `${t}&m=${M}&d=${BOOK_DATE}` : id === "P4" ? `${t}&m=${M}&d=${BOOK_DATE}&n.ADULT=2&n.CHILD=1`
    : id === "P5" ? `${p5}&lang=${lang}` : `/book/${SHOP}/t/similan-4-nights?lang=${lang}`; };
export const EXPECT_STATUS: Record<PageId, number> = { P1: 200, P2: 200, P3: 200, P4: 200, P5: 200, P6: 404 };
const NET = { slow: { latency: 150, downloadThroughput: 1_600_000 / 8, uploadThroughput: 750_000 / 8, cpu: 4 }, fast: { latency: 40, downloadThroughput: 9_000_000 / 8, uploadThroughput: 1_500_000 / 8, cpu: 4 }, none: null } as const;

// ═══════════════ ข้อความแอป (V4) — คีย์ตัวแทนที่ไม่มีใน book.json ═══════════════
/** "pos":{"register":{ · "trips":{"bk":{ (ทั้งแบบดิบและแบบหนีอักขระใน RSC payload) — ผลบวก = HTML มีข้อความ pos/trips ของแอป */
export const APP_MSG_MARKERS: { name: string; re: RegExp }[] = [{ name: "pos.register", re: /\\*"pos\\*":\s*\{\s*\\*"register\\*":/ }, { name: "trips.bk", re: /\\*"trips\\*":\s*\{\s*\\*"bk\\*":/ }];
export const appMessagesIn = (html: string): string[] => APP_MSG_MARKERS.filter((m) => m.re.test(html)).map((m) => m.name);
export const htmlLangOf = (html: string): string | null => /<html\b[^>]*\slang="([^"]*)"/i.exec(html)?.[1] ?? null;

// ═══════════════ สถิติ ═══════════════
const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); if (!s.length) return NaN; const i = (s.length - 1) * p, lo = Math.floor(i), hi = Math.ceil(i); return s[lo]! + (s[hi]! - s[lo]!) * (i - lo); };
export const stat = (xs: number[]) => { const p50 = q(xs, 0.5); const iqr = q(xs, 0.75) - q(xs, 0.25); return { n: xs.length, p50: +p50.toFixed(3), p90: +q(xs, 0.9).toFixed(3), iqr: +iqr.toFixed(3), iqrPct: p50 > 0 ? +((100 * iqr) / p50).toFixed(1) : 0, min: Math.min(...xs), max: Math.max(...xs) }; };

// ═══════════════ เบราว์เซอร์ ═══════════════
type Cdp = { send(m: string, p?: object): Promise<any>; on(ev: string, f: (e: any) => void): void; detach(): Promise<void> };
export type PPage = {
  setViewport(v: object): Promise<void>; setExtraHTTPHeaders(h: Record<string, string>): Promise<void>; evaluateOnNewDocument(f: string | (() => void)): Promise<unknown>;
  goto(u: string, o: object): Promise<{ status(): number } | null>; evaluate<R>(f: string | ((...a: any[]) => R), ...a: unknown[]): Promise<R>; createCDPSession(): Promise<Cdp>;
  click(sel: string): Promise<void>; waitForNavigation(o: object): Promise<unknown>; waitForSelector(s: string, o?: object): Promise<unknown>; url(): string; close(): Promise<void>;
  emulateMediaFeatures(f: { name: string; value: string }[]): Promise<void>; addScriptTag(o: { path: string }): Promise<unknown>; keyboard: { press(k: string): Promise<void> }; setJavaScriptEnabled(b: boolean): Promise<void>;
};
export type PBrowser = { createBrowserContext(): Promise<{ newPage(): Promise<PPage>; close(): Promise<void> }>; close(): Promise<void> };
let ipSeq = 0;
export const nextIp = () => `198.51.100.${(++ipSeq % 240) + 10}`;
const OBS = `(() => { window.__lcp = 0; window.__cls = 0;
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lcp = Math.max(window.__lcp, e.renderTime || e.loadTime || e.startTime); }).observe({ type: "largest-contentful-paint", buffered: true }); } catch {}
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true }); } catch {} })()`;

export async function openBrowser(): Promise<{ browser: PBrowser; profile: string }> {
  const pptr = (await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string)) as { default: { launch(o: object): Promise<PBrowser> } };
  const profile = `/tmp/chr-probe-book-${process.pid}`;
  const browser = await pptr.default.launch({ executablePath: "/usr/bin/chromium-browser", args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=${profile}`] });
  return { browser, profile };
}
export const closeBrowser = async (b: { browser: PBrowser; profile: string } | null) => {
  try { await b?.browser.close(); } catch { /* */ }
  for (const d of b ? [b.profile, `/tmp/snap-private-tmp/snap.chromium${b.profile}`] : []) { try { rmSync(d, { recursive: true, force: true }); } catch { /* */ } }
};

type Load = { status: number; lcp: number; cls: number; ttfb: number; bytes: Record<string, number>; requests: number };
async function loadOnce(browser: PBrowser, url: string, prof: keyof typeof NET): Promise<Load> {
  const ctx = await browser.createBrowserContext();
  try {
    const page = await ctx.newPage();
    await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.setExtraHTTPHeaders({ "x-forwarded-for": nextIp() });
    await page.evaluateOnNewDocument(OBS);
    const cdp = await page.createCDPSession();
    await cdp.send("Network.enable"); await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    const n = NET[prof];
    if (n) { await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: n.latency, downloadThroughput: n.downloadThroughput, uploadThroughput: n.uploadThroughput }); await cdp.send("Emulation.setCPUThrottlingRate", { rate: n.cpu }); }
    const type = new Map<string, string>(); const bytes: Record<string, number> = { document: 0, script: 0, stylesheet: 0, font: 0, other: 0 }; let requests = 0;
    cdp.on("Network.responseReceived", (e) => type.set(e.requestId, String(e.type).toLowerCase()));
    cdp.on("Network.loadingFinished", (e) => { requests++; const t = type.get(e.requestId) ?? "other"; const k = t in bytes ? t : "other"; bytes[k] = (bytes[k] ?? 0) + Number(e.encodedDataLength || 0); });
    const resp = await page.goto(url, { waitUntil: "load", timeout: 120_000 });
    await new Promise((r) => setTimeout(r, 1_000));
    const m = await page.evaluate(() => { const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined; const w = window as unknown as { __lcp: number; __cls: number }; return { lcp: w.__lcp, cls: w.__cls, ttfb: nav ? nav.responseStart - nav.requestStart : -1 }; });
    await cdp.detach().catch(() => undefined);
    return { status: resp?.status() ?? 0, lcp: Math.round(m.lcp), cls: +m.cls.toFixed(4), ttfb: +m.ttfb.toFixed(1), bytes, requests };
  } finally { await ctx.close().catch(() => undefined); }
}

async function measureSet(browser: PBrowser, url: string, prof: keyof typeof NET, retry = true): Promise<Record<string, unknown>> {
  await loadOnce(browser, url, prof); // อุ่น (ทิ้ง)
  const runs: Load[] = [];
  for (let i = 0; i < RUNS; i++) runs.push(await loadOnce(browser, url, prof));
  const key = prof === "none" ? "ttfb" : "lcp";
  const s = stat(runs.map((r) => r[key]));
  if (retry && s.iqrPct > 15) { console.log(`    ↻ IQR ${s.iqrPct}% > 15% ⇒ วัดชุดนี้ใหม่`); const again = await measureSet(browser, url, prof, false); return { ...again, remeasured: true, firstIqrPct: s.iqrPct }; }
  const bytes = Object.fromEntries(Object.keys(runs[0]!.bytes).map((k) => [k, stat(runs.map((r) => r.bytes[k] ?? 0)).p50]));
  return {
    status: [...new Set(runs.map((r) => r.status))], lcp: stat(runs.map((r) => r.lcp)), cls: stat(runs.map((r) => r.cls)), ttfb: stat(runs.map((r) => r.ttfb)),
    bytesP50: bytes, requestsP50: stat(runs.map((r) => r.requests)).p50, unstable: s.iqrPct > 15, raw: runs.map((r) => ({ lcp: r.lcp, cls: r.cls, ttfb: r.ttfb, doc: r.bytes.document, js: r.bytes.script })),
  };
}

/** HTML ดิบ (V4 · A1): ขนาดดิบ/gzip · ข้อความแอป · <html lang> */
export async function htmlFacts(url: string): Promise<Record<string, unknown>> {
  const r = await fetch(url, { headers: { "x-forwarded-for": nextIp(), "accept-language": "th" }, redirect: "manual" });
  const html = await r.text();
  return { status: r.status, htmlLang: htmlLangOf(html), appMessages: appMessagesIn(html), rawBytes: Buffer.byteLength(html), gzipBytes: gzipSync(html).length, scriptTags: (html.match(/<script\b/g) ?? []).length };
}

// ═══════════════ P5: ถือที่ผ่านหน้าจริง (กด "ดำเนินการต่อ") → URL หน้ายืนยัน · ปล่อยใน finally ═══════════════
export const held: { basket: string; sel: string; ip: string }[] = [];
export async function makeCheckout(browser: PBrowser): Promise<string> {
  const ctx = await browser.createBrowserContext();
  try {
    const page = await ctx.newPage(); const ip = `203.0.113.${1 + Math.floor(Math.random() * 254)}`; // ถังถือต่อเครื่อง/รอบ (3/ชม.) ⇒ IP สุ่มต่อรอบรัน
    await page.setExtraHTTPHeaders({ "x-forwarded-for": ip });
    await page.goto(`${BASE}${pathOf("P4", "th")}`, { waitUntil: "networkidle2", timeout: 90_000 });
    await page.waitForSelector('[data-testid="book-continue"]', { timeout: 30_000 });
    await new Promise((r) => setTimeout(r, 2_500)); // ฟอร์มถือที่ต้องรอ hydrate (แบบ visual-trips w1.2-flow)
    await Promise.all([page.waitForNavigation({ waitUntil: "networkidle2", timeout: 90_000 }), page.click('[data-testid="book-continue"]')]);
    const u = new URL(page.url()); const m = /\/c\/([^/?#]+)/.exec(u.pathname);
    if (!m) throw new Error(`ถือที่ไม่สำเร็จ — ไปที่ ${u.pathname}${u.search.slice(0, 80)}`);
    held.push({ basket: decodeURIComponent(m[1]!), sel: u.searchParams.get("sel") ?? "", ip });
    return `${u.pathname}?sel=${encodeURIComponent(u.searchParams.get("sel") ?? "")}`;
  } finally { await ctx.close().catch(() => undefined); }
}
export async function releaseHeld(): Promise<number> {
  if (!held.length) return 0;
  const bk = (await import("@/lib/platform/trips-book")) as { releaseBookHold: (i: object) => Promise<{ ok: boolean; code?: string }> };
  const pub = (await import("@/lib/platform/trips-public")) as { bookClientKey: (ip: string) => string | null };
  let n = 0;
  for (const h of held.splice(0)) { const r = await bk.releaseBookHold({ shop: SHOP, basketToken: h.basket, sel: h.sel, clientKey: pub.bookClientKey(h.ip) }).catch((e: unknown) => ({ ok: false, code: String(e) })); if (r.ok) n++; else console.log(`  ⚠️ ปล่อยที่ถือไม่สำเร็จ: ${r.code}`); }
  return n;
}

// ═══════════════ main ═══════════════
const result: Record<string, unknown> = { probe: "probe-trips-book", base: BASE, at: new Date().toISOString(), runs: RUNS, bookDate: BOOK_DATE, git: null as unknown };
try { const { execFileSync } = await import("node:child_process"); result.git = execFileSync("git", ["rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim(); } catch { /* */ }
let br: { browser: PBrowser; profile: string } | null = null;
let fatal = "";
try {
  br = await openBrowser();
  const ids = PAGE_IDS.filter((p) => !ONLY || ONLY.includes(p));
  const p5 = ids.includes("P5") ? await makeCheckout(br.browser).catch((e: unknown) => { console.log(`  ⚠️ P5: ${String(e).slice(0, 160)}`); return ""; }) : "";
  if (MODES.perf) {
    const perf: Record<string, unknown> = {};
    for (const id of ids) for (const lang of LANGS) {
      if (id === "P5" && !p5) { perf[`${id}.${lang}`] = { skipped: "ถือที่ไม่สำเร็จ" }; continue; }
      const url = `${BASE}${pathOf(id, lang, p5)}`; const row: Record<string, unknown> = { path: pathOf(id, lang, p5).replace(/sel=[^&]+/, "sel=…"), html: await htmlFacts(url) };
      for (const prof of PROFILES as (keyof typeof NET)[]) {
        if (id === "P5" && prof === "slow") continue; // P5 วัดเฉพาะขนาด/JS (ใบ §1.1) — 4G เร็ว + none พอ
        console.log(`  ⏱ ${id} ${lang} ${prof}`);
        row[prof] = await measureSet(br.browser, url, prof);
      }
      perf[`${id}.${lang}`] = row;
      const s = row.slow as { lcp?: { p50: number; p90: number; iqrPct: number } } | undefined, nn = row.none as { ttfb?: { p50: number } } | undefined;
      console.log(`  ✓ ${id} ${lang} · LCP(4G ช้า) p50 ${s?.lcp?.p50 ?? "—"} p90 ${s?.lcp?.p90 ?? "—"} IQR ${s?.lcp?.iqrPct ?? "—"}% · TTFB p50 ${nn?.ttfb?.p50 ?? "—"} · html ${JSON.stringify(row.html)}`);
    }
    result.perf = perf;
  }
  if (MODES.a11y) {
    const a = (await import("./probe-trips-book-a11y.mjs")) as { runA11y: (c: object) => Promise<Record<string, unknown>> };
    result.a11y = await a.runA11y({ brands: argOf("--brands")?.split(",") ?? null, browser: br.browser, base: BASE, p5, langs: LANGS, ids, pathOf, nextIp, shop: SHOP, expect: EXPECT_STATUS });
  }
} catch (e) {
  fatal = e instanceof Error ? (e.stack ?? e.message).slice(0, 600) : String(e);
} finally {
  result.released = await releaseHeld().catch((e: unknown) => `ปล่อยไม่สำเร็จ: ${String(e).slice(0, 120)}`);
  await closeBrowser(br);
  if (fatal) result.fatal = fatal;
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(result, null, 1));
  try { const { prisma } = (await import("@/lib/core/db")) as { prisma: { $disconnect(): Promise<void> } }; await prisma.$disconnect(); } catch { /* */ }
}
console.log(fatal ? `❌ ${fatal}` : `✅ เขียนผล → ${OUT}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ probe: "probe-trips-book", out: OUT, modes: MODES, fatal: fatal || null, released: result.released })}`);
process.exit(fatal ? 2 : 0);
