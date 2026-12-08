// probe-trips-w3.1-snap.mts — ภาพหัวตอบ + HTML หน้า /book ที่ไม่ฝัง + JS โหลดแรก (RUN TRIPS W3.1 · ด่านบังคับของมติผู้คุมรอบ 1: proxy.ts ก่อน/หลังต้องเท่ากันทุกตัวอักษร)
// ใช้: pnpm exec tsx scripts/probe-trips-w3.1-snap.mts --base http://127.0.0.1:3243 --out <ไฟล์.json> [--raw <โฟลเดอร์ HTML ดิบ>]
//   รันกับเซิร์ฟเวอร์ที่ build จาก 8c4255f51 (ก่อนใบ) ⇒ ledger/trips-probes/w3.1/before.json · ชุดตรวจ qc-trips-w3.1 เรียก snap() ตัวเดียวกันกับเซิร์ฟเวอร์หลังใบแล้วเทียบ
// ไม่แตะฐาน · ไม่อ่าน env · หัวที่ตัดก่อนเทียบ = date/etag/set-cookie/content-length/x-nextjs-*/keep-alive/connection/transfer-encoding (V8_DROP_HDR ของ W1.5)
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { request } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { hdrList, normV8, sha } from "./trips-w15-v8.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/** ร้าน seed ของฐาน QC TRIPS (ฟิกซ์เจอร์ W1.5 P1–P3) */
export const SNAP_SHOP = "andaman-dive";
export const SNAP_PRODUCT = "racha-yai-day-trip";
/** คุกกี้บัตรปลอม (ลายเซ็นผิด) — ต้องไม่เปลี่ยนอะไร */
const FORGED = `__Host-tep-${SNAP_SHOP}=v1.aHR0cHM6Ly9zaG9wLmV4YW1wbGU.1765000000.1765007200.${"A".repeat(43)}`;
export type SnapCase = { name: string; path: string; host?: string; headers?: Record<string, string>; html?: boolean };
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
  { name: "book-iframe-nocookie", path: `/book/${SNAP_SHOP}?lang=th`, headers: { "sec-fetch-dest": "iframe" }, html: true },
  { name: "book-iframe-forged", path: `/book/${SNAP_SHOP}/t/${SNAP_PRODUCT}?lang=th`, headers: { "sec-fetch-dest": "iframe", cookie: FORGED }, html: true },
  { name: "book-inbound-embed-hdr", path: `/book/${SNAP_SHOP}?lang=th`, headers: { "x-shark-book-embed": "https://evil.example" }, html: true },
  { name: "app-forged-cookie", path: "/app", headers: { "sec-fetch-dest": "iframe", cookie: FORGED } },
  { name: "root-forged-cookie", path: "/", headers: { "sec-fetch-dest": "iframe", cookie: FORGED } },
];
let ipN = 0;
const ip = () => { ipN++; return `100.71.${(ipN >> 8) & 255}.${ipN & 255}`; };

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

export type SnapRow = { name: string; path: string; host: string | null; status: number; headers: string[]; htmlSha?: string; htmlBytes?: number; scripts?: string[]; scriptBytes?: number };
export async function snap(base: string, buildId: string | null, rawDir?: string): Promise<SnapRow[]> {
  const out: SnapRow[] = [];
  for (const c of SNAP_CASES) {
    const r = await rawGet(base, c);
    const row: SnapRow = { name: c.name, path: c.path, host: c.host ?? null, status: r.status, headers: hdrList(r.headers) };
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
export const buildIdOf = (): string | null => {
  const p = join(ROOT, ".next/BUILD_ID");
  return existsSync(p) ? readFileSync(p, "utf8").trim() : null;
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const arg = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const base = (arg("--base") ?? "").replace(/\/+$/, "");
  const outFile = arg("--out");
  if (!base || !outFile) { console.error("ใช้: --base http://127.0.0.1:<port> --out <ไฟล์.json> [--raw <dir>]"); process.exit(2); }
  const bid = buildIdOf();
  const rows = await snap(base, bid, arg("--raw"));
  const git = (await import("node:child_process")).execFileSync("git", ["-C", ROOT, "rev-parse", "--short=9", "HEAD"], { encoding: "utf8" }).trim();
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, `${JSON.stringify({ note: "W3.1 header/HTML snapshot (probe-trips-w3.1-snap.mts)", git, buildId: bid, at: new Date().toISOString(), rows }, null, 1)}\n`);
  for (const r of rows) console.log(`${r.name.padEnd(24)} ${r.status} hdr=${sha(r.headers.join("\n")).slice(0, 12)}${r.htmlSha ? ` html=${r.htmlSha.slice(0, 12)} js=${r.scriptBytes}` : ""}`);
}
