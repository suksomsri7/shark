// probe-trips-w3.1-snap.mts — ภาพหัวตอบ + HTML หน้า /book ที่ไม่ฝัง + JS โหลดแรก (RUN TRIPS W3.1 · ด่านบังคับของมติผู้คุมรอบ 1: proxy.ts ก่อน/หลังต้องเท่ากันทุกตัวอักษร)
// ใช้: bash scripts/iso.sh bash scripts/qc-trips.sh pnpm exec tsx scripts/probe-trips-w3.1-snap.mts [--base http://127.0.0.1:3243] --out <ไฟล์.json> [--raw <โฟลเดอร์ HTML ดิบ>] [--inproc <ไฟล์.json>]
//   รันกับเซิร์ฟเวอร์ที่ build จากก่อนใบ ⇒ ledger/trips-probes/w3.1/before.json (HTTP) + before-inproc.json (เรียก proxy() ในโพรเซส — ครอบกิ่ง rewrite /use-app ของ production ที่เซิร์ฟเวอร์ QC ไปไม่ถึง)
//   ชุดตรวจ qc-trips-w3.1 (G-1 G-2) เรียก snap()/inprocSnap() ตัวเดียวกันหลังใบแล้วเทียบทุกตัวอักษร
// กฎตัด (ที่เดียว): HTTP หัว = V8_DROP_HDR ของ W1.5 (date/etag/set-cookie/content-length/x-nextjs-*/keep-alive/connection/transfer-encoding) + ชื่อไฟล์ static ในค่า
//   HTML = normV8 (buildId · ชื่อไฟล์ static · nonce · ก้อน RSC เรียงแถว) · ในโพรเซส = ไม่ตัดอะไร (หัวทุกตัวรวม x-middleware-* ที่ proxy ส่งต่อ)
// บัตรฝังจริง (ลายเซ็นถูก) ทำด้วย node:crypto ตามสูตร N1 (อิสระจากโค้ดของใบ) — ใช้กับกรณี "มีบัตรจริงแต่ไม่ใช่เส้น/ปลายทางที่ผ่อน" ซึ่งต้องเท่าก่อนใบ
// ไม่แตะฐาน · อ่าน env ผ่าน loadTripsQcEnv เท่านั้น (SESSION_SECRET ของฐาน QC — ไม่พิมพ์)
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHmac } from "node:crypto";
import { request } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { hdrList, normV8, sha } from "./trips-w15-v8.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/** ร้าน seed ของฐาน QC TRIPS (ฟิกซ์เจอร์ W1.5 P1–P3) */
export const SNAP_SHOP = "andaman-dive";
export const SNAP_PRODUCT = "racha-yai-day-trip";
const ORIGIN = "https://shop.example";
/** บัตรฝังตามสูตร N1: `v1.<b64url(origin)>.<iat>.<exp>.<b64url HMAC-SHA256("trips.embed.pass.v1:"+secret, "v1|slug|origin|iat|exp")>` */
export function mintPass(slug: string, origin: string, secret: string, iat: number, exp: number): string {
  const sig = createHmac("sha256", `trips.embed.pass.v1:${secret}`).update(`v1|${slug}|${origin}|${iat}|${exp}`).digest("base64url");
  return `v1.${Buffer.from(origin).toString("base64url")}.${iat}.${exp}.${sig}`;
}
/** คุกกี้บัตรปลอม (ลายเซ็นผิด) — ต้องไม่เปลี่ยนอะไร */
const FORGED = `__Host-tep-${SNAP_SHOP}=v1.aHR0cHM6Ly9zaG9wLmV4YW1wbGU.1765000000.1765007200.${"A".repeat(43)}`;
const VALID = "<VALID>"; // แทนด้วยบัตรจริงตอนรัน
const validCookie = (secret: string) => { const t = Math.floor(Date.now() / 1000); return `__Host-tep-${SNAP_SHOP}=${mintPass(SNAP_SHOP, ORIGIN, secret, t - 60, t + 7000)}`; };
export type SnapCase = { name: string; path: string; host?: string; headers?: Record<string, string>; html?: boolean; inproc?: boolean; prodEnv?: boolean };
const IF = { "sec-fetch-dest": "iframe" };
export const SNAP_CASES: SnapCase[] = [
  { name: "root", path: "/" },
  { name: "app", path: "/app" },
  { name: "f", path: "/f/qc-w31-x" },
  { name: "doc", path: "/doc/qc-w31-x" },
  { name: "backoffice", path: "/", host: "backoffice.shark.in.th" },
  { name: "custom-host", path: "/", host: "shop-w31.example.com" },
  { name: "custom-host-book", path: `/book/${SNAP_SHOP}?lang=th`, host: "shop-w31.example.com" },
  { name: "book-shop", path: `/book/${SNAP_SHOP}?lang=th`, html: true },
  { name: "book-shop-en", path: `/book/${SNAP_SHOP}?lang=en`, html: true },
  { name: "book-product", path: `/book/${SNAP_SHOP}/t/${SNAP_PRODUCT}?lang=th`, html: true },
  { name: "book-product-en", path: `/book/${SNAP_SHOP}/t/${SNAP_PRODUCT}?lang=en`, html: true },
  { name: "book-iframe-nocookie", path: `/book/${SNAP_SHOP}?lang=th`, headers: IF, html: true },
  { name: "book-iframe-forged", path: `/book/${SNAP_SHOP}/t/${SNAP_PRODUCT}?lang=th`, headers: { ...IF, cookie: FORGED }, html: true },
  { name: "book-inbound-embed-hdr", path: `/book/${SNAP_SHOP}?lang=th`, headers: { "x-shark-book-embed": "https://evil.example" }, html: true, inproc: false },
  { name: "app-forged-cookie", path: "/app", headers: { ...IF, cookie: FORGED } },
  { name: "root-forged-cookie", path: "/", headers: { ...IF, cookie: FORGED } },
  // รอบนี้เพิ่ม (ก่อนแตะ proxy.ts): บัตรจริงบนเส้น/ปลายทางที่ไม่ผ่อน · หัวขาเข้าบนเส้นไม่ใช่ /book · my?do= · backoffice /book · ตัวพิมพ์ slug
  { name: "book-valid-doc", path: `/book/${SNAP_SHOP}/t/${SNAP_PRODUCT}?lang=th`, headers: { "sec-fetch-dest": "document", cookie: VALID }, html: true },
  { name: "book-valid-nodest", path: `/book/${SNAP_SHOP}?lang=en`, headers: { cookie: VALID }, html: true },
  { name: "book-valid-object", path: `/book/${SNAP_SHOP}?lang=th`, headers: { "sec-fetch-dest": "object", cookie: VALID } },
  { name: "book-valid-other-shop", path: "/book/no-such-shop-w31?lang=th", headers: { ...IF, cookie: VALID } },
  { name: "book-valid-upper-slug", path: "/book/Andaman-dive?lang=th", headers: { ...IF, cookie: VALID } },
  { name: "book-valid-my-do", path: `/book/${SNAP_SHOP}/my/qc-w31-token?do=cancel`, headers: { ...IF, cookie: VALID } },
  { name: "book-valid-backoffice", path: `/book/${SNAP_SHOP}?lang=th`, host: "backoffice.shark.in.th", headers: { ...IF, cookie: VALID } },
  { name: "app-valid-cookie", path: "/app", headers: { ...IF, cookie: VALID } },
  { name: "root-valid-cookie", path: "/", headers: { ...IF, cookie: VALID } },
  { name: "f-valid-cookie", path: "/f/qc-w31-x", headers: { ...IF, cookie: VALID } },
  { name: "doc-valid-cookie", path: "/doc/qc-w31-x", headers: { ...IF, cookie: VALID } },
  { name: "app-inbound-embed-hdr", path: "/app", headers: { "x-shark-book-embed": "https://evil.example" }, inproc: false },
  { name: "root-inbound-embed-hdr", path: "/", headers: { "x-shark-book-embed": "https://evil.example", ...IF } , inproc: false },
  { name: "embed-js", path: "/embed.js?shop=andaman-dive", inproc: true },
  // ในโพรเซสเท่านั้น: กิ่ง rewrite /use-app (VERCEL_ENV=production + เบราว์เซอร์ทั่วไป) ทั้งไม่มี/มีบัตรจริง
  { name: "rewrite-app", path: "/app/settings", headers: { "user-agent": "Mozilla/5.0" }, prodEnv: true },
  { name: "rewrite-app-valid-cookie", path: "/app", headers: { "user-agent": "Mozilla/5.0", ...IF, cookie: VALID }, prodEnv: true },
  { name: "rewrite-book-prod", path: `/book/${SNAP_SHOP}?lang=th`, headers: { "user-agent": "Mozilla/5.0", "sec-fetch-dest": "document", cookie: VALID }, prodEnv: true },
];
let ipN = 0;
const ip = () => { ipN++; return `100.71.${(ipN >> 8) & 255}.${ipN & 255}`; };
const withValid = (h: Record<string, string> | undefined, secret: string): Record<string, string> => {
  const o: Record<string, string> = { ...(h ?? {}) };
  if (o.cookie === VALID) o.cookie = validCookie(secret);
  return o;
};

type Raw = { status: number; headers: string[]; body: string };
export function rawGet(base: string, c: { path: string; host?: string; headers?: Record<string, string> }): Promise<Raw> {
  const u = new URL(c.path, base);
  return new Promise((resolve, reject) => {
    const req = request({ host: u.hostname, port: u.port, path: u.pathname + u.search, method: "GET", headers: { host: c.host ?? u.host, "x-forwarded-for": ip(), "accept-language": "th", ...(c.headers ?? {}) } }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (d: Buffer) => chunks.push(d));
      res.on("end", () => {
        const h: string[] = [];
        for (let i = 0; i < res.rawHeaders.length; i += 2) h.push(`${res.rawHeaders[i]}: ${res.rawHeaders[i + 1]}`);
        resolve({ status: res.statusCode ?? 0, headers: h, body: Buffer.concat(chunks).toString("utf8") });
      });
    });
    req.setTimeout(90_000, () => req.destroy(new Error("timeout")));
    req.on("error", reject);
    req.end();
  });
}
const scriptsOf = (html: string) => [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]!);

export type SnapRow = { name: string; path: string; host: string | null; status: number; headers: string[]; setCookieNames?: string[]; htmlSha?: string; htmlBytes?: number; scripts?: string[]; scriptBytes?: number };
/** มติรอบ 2: ชื่อคุกกี้ใน Set-Cookie (ตัดแค่ค่า) — หัวอื่นยังผ่านกฎตัดเดิม */
const setCookieNamesOf = (raw: string[]) => raw.filter((h) => /^set-cookie:/i.test(h)).map((h) => h.slice(h.indexOf(":") + 1).trim().split("=")[0]!).sort();
/** HTTP: กรณีที่ไม่ใช่ prodEnv และไม่ใช่ embed-js (เส้นใหม่ของใบ) */
export async function snap(base: string, buildId: string | null, rawDir: string | undefined, secret: string): Promise<SnapRow[]> {
  const out: SnapRow[] = [];
  for (const c of SNAP_CASES) {
    if (c.prodEnv || c.name === "embed-js") continue;
    const r = await rawGet(base, { path: c.path, host: c.host, headers: withValid(c.headers, secret) });
    const row: SnapRow = { name: c.name, path: c.path, host: c.host ?? null, status: r.status, headers: hdrList(r.headers), setCookieNames: setCookieNamesOf(r.headers) };
    if (c.html) {
      const norm = normV8(r.body, buildId);
      row.htmlSha = sha(norm);
      row.htmlBytes = r.body.length;
      const srcs = scriptsOf(r.body);
      row.scripts = srcs.map((s) => s.replace(/(static\/(?:chunks|css|media)\/)[^"'\s\\)?]+/g, "$1<F>"));
      let n = 0;
      for (const s of srcs) n += (await rawGet(base, { path: s })).body.length;
      row.scriptBytes = n;
      if (rawDir) {
        mkdirSync(rawDir, { recursive: true });
        writeFileSync(join(rawDir, `${c.name}.html`), r.body);
        writeFileSync(join(rawDir, `${c.name}.norm.html`), norm);
      }
    }
    out.push(row);
  }
  return out;
}

export type InprocRow = { name: string; headers: string[] };
/** ในโพรเซส: proxy() ของ src/proxy.ts ปัจจุบัน · หัวทุกตัว (ไม่ตัด) เรียงชื่อ · ข้ามกรณี inproc:false (หัวขาเข้าที่ใบตั้งใจลบ — ตรวจที่ P-6 + HTTP) */
export async function inprocSnap(secret: string): Promise<InprocRow[]> {
  const { NextRequest } = (await import("next/server")) as unknown as { NextRequest: new (u: string, i?: RequestInit) => unknown };
  const { proxy } = (await import("@/proxy")) as unknown as { proxy: (r: unknown) => Response | Promise<Response> };
  const out: InprocRow[] = [];
  for (const c of SNAP_CASES) {
    if (c.inproc === false) continue;
    const host = c.host ?? "shark.in.th";
    const keep = { v: process.env.VERCEL_ENV, o: process.env.WEB_APP_BROWSER_OPEN };
    let res: Response;
    try {
      if (c.prodEnv) { process.env.VERCEL_ENV = "production"; delete process.env.WEB_APP_BROWSER_OPEN; } else delete process.env.VERCEL_ENV;
      res = await proxy(new NextRequest(`https://${host}${c.path}`, { headers: { host, "accept-language": "th", ...withValid(c.headers, secret) } }));
    } finally {
      if (keep.v === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = keep.v;
      if (keep.o === undefined) delete process.env.WEB_APP_BROWSER_OPEN; else process.env.WEB_APP_BROWSER_OPEN = keep.o;
    }
    const h: string[] = [];
    res.headers.forEach((v, k) => { h.push(`${k}: ${k === "x-middleware-request-cookie" ? v.replace(/=v1\.[^;]+/g, "=<VALID>") : v}`); });
    out.push({ name: c.name, headers: h.sort() });
  }
  return out;
}

// ═══════════════ มติรอบ 2: กรณีเพิ่ม ═══════════════
/** กรณีที่ไม่มีภาพ "ก่อน" ทาง HTTP — เทียบ proxy() ก่อนใบ (git 6e6cc8871) กับปัจจุบันในโพรเซส (G-3) */
export const SNAP_EXTRA_INPROC: SnapCase[] = [
  { name: "book-root", path: "/book", headers: { ...IF, cookie: VALID } },
  { name: "book-root-slash", path: "/book/", headers: { ...IF, cookie: VALID } },
  { name: "book-live-empty", path: `/book/${SNAP_SHOP}/t/${SNAP_PRODUCT}/live?m=2026-12`, headers: { "sec-fetch-dest": "empty", cookie: VALID } },
  { name: "b-slug", path: `/b/${SNAP_SHOP}`, headers: { ...IF, cookie: VALID } },
  { name: "api", path: "/api/health", headers: { ...IF, cookie: VALID } },
  { name: "embed-route", path: `/embed/${SNAP_SHOP}?o=${encodeURIComponent(ORIGIN)}`, headers: { ...IF, cookie: VALID } },
  { name: "n3-enc-my", path: `/book/${SNAP_SHOP}/%6dy/tok?do=cancel`, headers: { ...IF, cookie: VALID } },
  { name: "n3-enc-do", path: `/book/${SNAP_SHOP}/my/tok?d%6f=cancel`, headers: { ...IF, cookie: VALID } },
  { name: "dots-enc", path: `/book/${SNAP_SHOP}/%2e%2e/%2e%2e/app`, headers: { ...IF, cookie: VALID } },
  { name: "dots-slash-enc", path: `/book/${SNAP_SHOP}/..%2f..%2fapp`, headers: { ...IF, cookie: VALID } },
  { name: "dots-backslash-enc", path: `/book/${SNAP_SHOP}/..%5capp`, headers: { ...IF, cookie: VALID } },
];
/** proxy() ก่อนใบ: ซอร์สจาก git (import เปลี่ยนเป็น path เต็มของทรีนี้) วางในโฟลเดอร์ชั่วคราวนอกทรี */
export async function oldProxy(rev = "6e6cc8871"): Promise<(r: unknown) => Response | Promise<Response>> {
  const { execFileSync } = await import("node:child_process");
  const { mkdtempSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  let src = execFileSync("git", ["-C", ROOT, "show", `${rev}:src/proxy.ts`], { encoding: "utf8" });
  src = src.replace(/from "next\/server"/g, `from "${join(ROOT, "node_modules/next/server.js")}"`).replace(/from "@\/lib\/platform\/trips-public-core"/g, `from "${join(ROOT, "src/lib/platform/trips-public-core.ts")}"`);
  if (/from "@\//.test(src)) throw new Error("proxy ก่อนใบ import @/ ที่ไม่ได้แปลง");
  const dir = mkdtempSync(join(tmpdir(), "w31-oldproxy-"));
  const f = join(dir, "proxy-before.ts");
  writeFileSync(f, src);
  return ((await import(f)) as { proxy: (r: unknown) => Response }).proxy;
}
/** หัวตอบของ proxy ตัวที่ให้ บนกรณีที่ให้ (ไม่ตัด · ค่าบัตรใน x-middleware-request-cookie → <VALID>) */
export async function inprocWith(px: (r: unknown) => Response | Promise<Response>, cases: SnapCase[], secret: string): Promise<InprocRow[]> {
  const { NextRequest } = (await import("next/server")) as unknown as { NextRequest: new (u: string, i?: RequestInit) => unknown };
  const out: InprocRow[] = [];
  for (const c of cases) {
    const host = c.host ?? "shark.in.th";
    const res = await px(new NextRequest(`https://${host}${c.path}`, { headers: { host, "accept-language": "th", ...withValid(c.headers, secret) } }));
    const h: string[] = [];
    res.headers.forEach((v, k) => { h.push(`${k}: ${k === "x-middleware-request-cookie" ? v.replace(/=v1\.[^;]+/g, "=<VALID>") : v}`); });
    out.push({ name: c.name, headers: h.sort() });
  }
  return out;
}
/** กรณี HTTP ใหม่ฝั่ง "หลัง" พร้อมค่าคาด (ก่อนใบ /embed/<slug> = 404) — G-4 */
export const SNAP_NEW_HTTP: (SnapCase & { expect: { status: number; xfo: "DENY"; setCookieNames: string[] } })[] = [
  { name: "embed-route-noorigin", path: `/embed/${SNAP_SHOP}`, headers: IF, expect: { status: 403, xfo: "DENY", setCookieNames: [] } },
  { name: "embed-route-evil", path: `/embed/${SNAP_SHOP}?o=${encodeURIComponent("https://evil.example")}`, headers: { ...IF, cookie: VALID }, expect: { status: 403, xfo: "DENY", setCookieNames: [] } },
  { name: "book-root", path: "/book", headers: { ...IF, cookie: VALID }, expect: { status: 404, xfo: "DENY", setCookieNames: [] } },
  { name: "book-live-empty", path: `/book/${SNAP_SHOP}/t/${SNAP_PRODUCT}/live?m=2026-12`, headers: { "sec-fetch-dest": "empty", cookie: VALID }, expect: { status: 200, xfo: "DENY", setCookieNames: [] } },
  { name: "b-slug", path: `/b/${SNAP_SHOP}`, headers: { ...IF, cookie: VALID }, expect: { status: 404, xfo: "DENY", setCookieNames: [] } },
  { name: "n3-enc-my", path: `/book/${SNAP_SHOP}/%6dy/tok?do=cancel`, headers: { ...IF, cookie: VALID }, expect: { status: 404, xfo: "DENY", setCookieNames: [] } },
  { name: "n3-enc-do", path: `/book/${SNAP_SHOP}/my/tok?d%6f=cancel`, headers: { ...IF, cookie: VALID }, expect: { status: 404, xfo: "DENY", setCookieNames: [] } },
  { name: "dots-slash-enc", path: `/book/${SNAP_SHOP}/..%2f..%2fapp`, headers: { ...IF, cookie: VALID }, expect: { status: 404, xfo: "DENY", setCookieNames: [] } },
  { name: "dots-backslash-enc", path: `/book/${SNAP_SHOP}/..%5capp`, headers: { ...IF, cookie: VALID }, expect: { status: 404, xfo: "DENY", setCookieNames: [] } },
];
export async function snapNew(base: string, secret: string): Promise<{ name: string; status: number; xfo: string | null; csp: string | null; setCookieNames: string[] }[]> {
  const out = [];
  for (const c of SNAP_NEW_HTTP) {
    const r = await rawGet(base, { path: c.path, host: c.host, headers: withValid(c.headers, secret) });
    const get = (n: string) => r.headers.find((h) => h.toLowerCase().startsWith(`${n}:`))?.slice(n.length + 1).trim() ?? null;
    out.push({ name: c.name, status: r.status, xfo: get("x-frame-options"), csp: get("content-security-policy"), setCookieNames: setCookieNamesOf(r.headers) });
  }
  return out;
}

export const buildIdOf = (): string | null => {
  const p = join(ROOT, ".next/BUILD_ID");
  return existsSync(p) ? readFileSync(p, "utf8").trim() : null;
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const { loadTripsQcEnv } = await import("./trips-qc-env.mjs");
  loadTripsQcEnv("probe-trips-w3.1-snap");
  const secret = process.env.SESSION_SECRET ?? "";
  if (secret.length < 32) { console.error("ไม่มี SESSION_SECRET ≥ 32 ในฐาน QC"); process.exit(2); }
  const argv = process.argv.slice(2);
  const arg = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const base = (arg("--base") ?? "").replace(/\/+$/, "");
  const outFile = arg("--out");
  const inFile = arg("--inproc");
  if ((!base || !outFile) && !inFile) { console.error("ใช้: [--base http://127.0.0.1:<port> --out <ไฟล์.json> [--raw <dir>]] [--inproc <ไฟล์.json>]"); process.exit(2); }
  const git = (await import("node:child_process")).execFileSync("git", ["-C", ROOT, "rev-parse", "--short=9", "HEAD"], { encoding: "utf8" }).trim();
  if (base && outFile) {
    const bid = buildIdOf();
    const rows = await snap(base, bid, arg("--raw"), secret);
    mkdirSync(dirname(outFile), { recursive: true });
    writeFileSync(outFile, `${JSON.stringify({ note: "W3.1 header/HTML snapshot (probe-trips-w3.1-snap.mts)", git, buildId: bid, at: new Date().toISOString(), rows }, null, 1)}\n`);
    for (const r of rows) console.log(`${r.name.padEnd(26)} ${r.status} hdr=${sha(r.headers.join("\n")).slice(0, 12)}${r.htmlSha ? ` html=${r.htmlSha.slice(0, 12)} js=${r.scriptBytes}` : ""}`);
  }
  if (inFile) {
    const rows = await inprocSnap(secret);
    mkdirSync(dirname(inFile), { recursive: true });
    writeFileSync(inFile, `${JSON.stringify({ note: "W3.1 in-process proxy() header snapshot (probe-trips-w3.1-snap.mts --inproc)", git, at: new Date().toISOString(), rows }, null, 1)}\n`);
    for (const r of rows) console.log(`inproc ${r.name.padEnd(26)} hdr=${sha(r.headers.join("\n")).slice(0, 12)} (${r.headers.length})`);
  }
}
