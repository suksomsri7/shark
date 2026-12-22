// QC — TRIPS OQ288 · `pinnedFetch` (ตัวส่งออกกลาง) ต้องจบทุกทาง: 101 · ปิดก่อนตอบ · 1xx แล้วเงียบ · body ค้าง — และกรณีปกติให้ผลเท่าก่อนแก้
// ไม่แตะฐาน (ตั้ง DATABASE_URL เป็นที่อยู่ที่ต่อไม่ได้) · ปลายทาง = เซิร์ฟเวอร์ดิบในโปรเซส ทั้ง http และ https (ใบรับรองออกเองด้วย openssl)
// กลุ่ม: PC ตัวควบคุม · H ต้องจบ (ค้างก่อนแก้) · N ผลเท่าโค้ดก่อนแก้ (ค่า BASE บันทึกจาก c752a523a ด้วย --record) · P ตรึง IP/ปิดทางภายใน · C จัดประเภทของผู้เรียก
// mutant ที่ตั้งใจจับ: ถอดผู้ฟัง upgrade → H-1 H-2 · ถอดผู้ฟัง close → H-3 · ผู้ฟัง close ที่ไม่เช็กว่าได้หัวคำตอบแล้ว → N body-cut · ไม่ทำลาย socket ของ 101 → H-1 · ผู้ฟัง upgrade ที่ไม่เช็กธงเดียวกัน → N 200-then-101 · ถอด signal → N silent/stall/…
// รัน: bash scripts/iso.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-oq288.mts   (--record = พิมพ์ผลกลุ่ม N ไว้เทียบ)
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire, syncBuiltinESMExports } from "node:module";
import { spawnSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import { tmpdir } from "node:os";
import { join } from "node:path";
import net from "node:net";
import tls from "node:tls";

const LABEL = "qc-trips-oq288";
const RECORD = process.argv.includes("--record");
process.env.DATABASE_URL = process.env.DIRECT_URL = "postgresql://none:none@127.0.0.1:1/none";
process.env.APP_ENV = "preview";
delete process.env.VERCEL_ENV;
process.env.WEBHOOK_ALLOW_PRIVATE = "1";

type Out = { status: number; body: string; headers: Record<string, string> } | { err: string; code: string; msg: string } | "HUNG";
type Sock = net.Socket;
const stray: string[] = [];
for (const ev of ["unhandledRejection", "uncaughtException"] as const) process.on(ev, (e: unknown) => { stray.push(`${ev}: ${e instanceof Error ? e.message : String(e)}`); });
const cks: { id: string; ok: boolean; why: string }[] = [];
const fmt = (v: unknown) => JSON.stringify(v);
const st = async (id: string, name: string, fn: () => Promise<string | null>) => {
  const why = await fn().catch((e: unknown) => `throw: ${e instanceof Error ? e.message : String(e)}`);
  cks.push({ id, ok: why === null, why: why ?? "" });
  console.log(`  ${why === null ? "✅" : "❌"} [${id}] ${name}${why === null ? "" : ` — ${why}`}`);
};
const same = (a: unknown, b: unknown, what = "ผล") => (isDeepStrictEqual(a, b) ? null : `${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(b)}`);

// ═══════════════ ใบรับรอง + ดัก dns/https เฉพาะโฮสต์ของชุดนี้ ═══════════════
const DOMAIN = "oq288-qc.test";
const dir = mkdtempSync(join(tmpdir(), "oq288-cert-"));
const ssl = spawnSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-keyout", join(dir, "k.pem"), "-out", join(dir, "c.pem"), "-subj", `/CN=${DOMAIN}`, "-addext", `subjectAltName=DNS:*.${DOMAIN},DNS:${DOMAIN}`], { encoding: "utf8" });
if (ssl.status !== 0) { console.error(`🔴 ${LABEL}: openssl ${ssl.stderr}`); process.exit(3); }
const cert = readFileSync(join(dir, "c.pem"), "utf8"), key = readFileSync(join(dir, "k.pem"), "utf8");
rmSync(dir, { recursive: true, force: true });
const req = createRequire(import.meta.url);
type LookCb = (e: unknown, a?: unknown) => void;
let dnsAnswer: string[] | "SILENT" | "NXDOMAIN" = ["127.0.0.1"];
let dnsCalls = 0;
const dnsM = req("node:dns") as { lookup: (...a: unknown[]) => unknown };
const realLookup = dnsM.lookup;
dnsM.lookup = (...args: unknown[]) => {
  const host = String(args[0]), cb = args[2] as LookCb;
  if (!host.endsWith(`.${DOMAIN}`)) return realLookup(...args);
  dnsCalls++;
  if (dnsAnswer === "SILENT") return;
  const a = dnsAnswer;
  process.nextTick(() => (a === "NXDOMAIN" ? cb(Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), { code: "ENOTFOUND" })) : cb(null, a.map((address) => ({ address, family: address.includes(":") ? 6 : 4 })))));
};
/** H-3: ตัดผู้ฟัง `upgrade` ของคำขอทิ้ง ⇒ Node จริงยิงแค่ `close` (ทางที่ทำให้ค้างเดิม) — พิสูจน์ว่าชั้น close กันได้ด้วยตัวเอง */
let muteUpgrade = false;
type ReqLike = { on: (ev: string, f: unknown) => unknown };
for (const name of ["node:http", "node:https"]) {
  const m = req(name) as { request: (...a: unknown[]) => ReqLike };
  const real = m.request;
  m.request = (u, o, cb) => {
    const r = real(u, { ...(o as object), ...(name === "node:https" ? { ca: cert } : {}) }, cb);
    if (muteUpgrade) { const on = r.on.bind(r); r.on = (ev, f) => (ev === "upgrade" ? r : on(ev, f)); }
    return r;
  };
}
syncBuiltinESMExports();
const { pinnedFetch, OutboundBlockedError } = await import("@/lib/webhooks/service");
const { fetchErrorCodeOf } = await import("@/lib/modules/trips/embed-domains-core");

// ═══════════════ ปลายทางดิบ ═══════════════
let act: (s: Sock) => void = () => undefined;
let tcp = 0;
const socks = new Set<Sock>();
const serve = (s: Sock) => { s.on("error", () => undefined); s.once("data", () => act(s)); };
const track = (s: Sock) => { tcp++; socks.add(s); s.on("error", () => undefined); s.on("close", () => { socks.delete(s); }); };
const plain = net.createServer((s) => { track(s); serve(s); });
const secure = tls.createServer({ cert, key }, serve); secure.on("connection", track); secure.on("tlsClientError", () => undefined);
const mute = net.createServer(track); // รับ TCP แล้วเงียบ (ไม่จับมือ TLS)
const listen = (s: net.Server) => new Promise<number>((r) => s.listen(0, "127.0.0.1", () => r((s.address() as net.AddressInfo).port)));
const PORT = { http: await listen(plain), https: await listen(secure), mute: await listen(mute) };

const TIMEOUT = 1_200, LIMIT = TIMEOUT + 1_000;
type Proto = "http" | "https";
let lastErr: unknown = null;
const fire = async (proto: Proto, o: { method?: "GET" | "POST"; maxBytes?: number; url?: string } = {}): Promise<Out> => {
  lastErr = null;
  const method = o.method ?? "POST";
  let tm: NodeJS.Timeout | undefined;
  const hung = new Promise<"HUNG">((r) => { tm = setTimeout(() => r("HUNG"), LIMIT); });
  const go = pinnedFetch(o.url ?? `${proto}://t.${DOMAIN}:${PORT[proto]}/x`, { method, ...(method === "POST" ? { body: "{}" } : {}), timeoutMs: TIMEOUT, maxBytes: o.maxBytes }).then(
    async (r): Promise<Out> => ({ status: r.status, body: (await r.text()).slice(0, 60), headers: Object.fromEntries(r.headers) }),
    (e: Error & { code?: unknown }): Out => { lastErr = e; return { err: e.name, code: String(e.code ?? ""), msg: e.message }; },
  );
  const out = await Promise.race([go, hung]);
  clearTimeout(tm);
  return out;
};
const wr = (x: string) => (s: Sock) => void s.write(x);
const end = (x: string) => (s: Sock) => void s.end(x);
const R101 = "HTTP/1.1 101 Switching Protocols\r\nUpgrade: x\r\nConnection: Upgrade\r\n\r\n";
const full = (code: string, body = "ok", h = "") => `HTTP/1.1 ${code}\r\n${h}Content-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`;

// ═══════════════ N: ค่าที่บันทึกจากโค้ดก่อนแก้ ═══════════════
const CASES: Record<string, { act: (s: Sock) => void; method?: "GET" | "POST"; maxBytes?: number }> = {
  "200": { act: wr(full("200 OK", "ok", "X-A: 1\r\nSet-Cookie: a=1\r\nSet-Cookie: b=2\r\n")) },
  "200-get": { act: wr(full("200 OK")), method: "GET" },
  "200-chunked": { act: wr("HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n2\r\nhe\r\n3\r\nllo\r\n0\r\n\r\n") },
  "200-close-delimited": { act: end("HTTP/1.1 200 OK\r\n\r\nhello") },
  "200-close-delimited-slow": { act: (s) => { s.write("HTTP/1.1 200 OK\r\n\r\nhel"); setTimeout(() => s.end("lo"), 200); } },
  "200-upgrade-header": { act: wr(full("200 OK", "ok", "Upgrade: h2c\r\nConnection: Upgrade\r\n")) },
  "204": { act: wr("HTTP/1.1 204 No Content\r\n\r\n") },
  "302": { act: wr(full("302 Found", "", "Location: https://elsewhere.test/\r\n")) },
  "304": { act: wr("HTTP/1.1 304 Not Modified\r\n\r\n") },
  "404": { act: wr(full("404 Not Found", "none")) },
  "500": { act: wr(full("500 Oops", "bad")) },
  "999": { act: wr(full("999 Odd")) },
  "101-no-upgrade-header": { act: wr("HTTP/1.1 101 Switching Protocols\r\n\r\n") },
  "100-then-200": { act: wr(`HTTP/1.1 100 Continue\r\n\r\n${full("200 OK")}`) },
  "102-then-200": { act: wr(`HTTP/1.1 102 Processing\r\n\r\n${full("200 OK")}`) },
  "103-then-200": { act: wr(`HTTP/1.1 103 Early Hints\r\nLink: </a>\r\n\r\n${full("200 OK")}`) },
  "200-then-101": { act: wr(`${full("200 OK")}${R101}`) },
  "max-exact": { act: wr(full("200 OK", "x".repeat(50))), maxBytes: 50 },
  // ข้อสังเกตเดิม (ไม่แก้ในใบนี้): เกินขนาดแต่คำตอบครบในก้อนเดียว ⇒ โค้ดเดิมคืน 200 + body ว่าง ไม่ใช่ error — ตรึงไว้เท่าเดิม
  "max-over": { act: wr(full("200 OK", "x".repeat(51))), maxBytes: 50 },
  "max-over-stream": { act: wr(`HTTP/1.1 200 OK\r\nContent-Length: 1000\r\n\r\n${"x".repeat(60)}`), maxBytes: 50 },
  "close-before-answer": { act: (s) => void s.end() },
  "100-then-silent": { act: wr("HTTP/1.1 100 Continue\r\n\r\n") },
  "100-then-close": { act: end("HTTP/1.1 100 Continue\r\n\r\n") },
  "103-flood": { act: (s) => { const t = setInterval(() => s.write("HTTP/1.1 103 Early Hints\r\nX-A: 1\r\n\r\n"), 100); s.on("close", () => clearInterval(t)); } },
  "silent": { act: () => undefined },
  "half-head": { act: wr("HTTP/1.1 200 OK\r\nX-A") },
  "body-stalled": { act: wr("HTTP/1.1 200 OK\r\nContent-Length: 100\r\n\r\nabc") },
  "body-drip": { act: (s) => { s.write("HTTP/1.1 200 OK\r\nContent-Length: 1000\r\n\r\n"); const t = setInterval(() => s.write("x"), 100); s.on("close", () => clearInterval(t)); } },
  "body-cut": { act: end("HTTP/1.1 200 OK\r\nContent-Length: 100\r\n\r\nabc") },
};
/** ผลของโค้ดก่อนแก้ (c752a523a) — http กับ https เท่ากันทุกกรณีจึงเก็บค่าเดียว */
const BASE: Record<string, Out> = {
  "200": {"status": 200, "body": "ok", "headers": {"content-length": "2", "set-cookie": "a=1, b=2", "x-a": "1"}},
  "204": {"status": 204, "body": "", "headers": {}},
  "302": {"status": 302, "body": "", "headers": {"content-length": "0", "location": "https://elsewhere.test/"}},
  "304": {"status": 304, "body": "", "headers": {}},
  "404": {"status": 404, "body": "none", "headers": {"content-length": "4"}},
  "500": {"status": 500, "body": "bad", "headers": {"content-length": "3"}},
  "999": {"status": 502, "body": "ok", "headers": {"content-length": "2"}},
  "200-get": {"status": 200, "body": "ok", "headers": {"content-length": "2"}},
  "200-chunked": {"status": 200, "body": "hello", "headers": {"transfer-encoding": "chunked"}},
  "200-close-delimited": {"status": 200, "body": "hello", "headers": {}},
  "200-close-delimited-slow": {"status": 200, "body": "hello", "headers": {}},
  "200-upgrade-header": {"status": 200, "body": "ok", "headers": {"connection": "Upgrade", "content-length": "2", "upgrade": "h2c"}},
  "101-no-upgrade-header": {"status": 502, "body": "", "headers": {}},
  "100-then-200": {"status": 200, "body": "ok", "headers": {"content-length": "2"}},
  "102-then-200": {"status": 200, "body": "ok", "headers": {"content-length": "2"}},
  "103-then-200": {"status": 200, "body": "ok", "headers": {"content-length": "2"}},
  "200-then-101": {"status": 200, "body": "ok", "headers": {"content-length": "2"}},
  "max-exact": {"status": 200, "body": "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", "headers": {"content-length": "50"}},
  "max-over": {"status": 200, "body": "", "headers": {"content-length": "51"}},
  "max-over-stream": {"err": "Error", "code": "", "msg": "คำตอบจากปลายทางใหญ่เกินกำหนด"},
  "close-before-answer": {"err": "Error", "code": "ECONNRESET", "msg": "socket hang up"},
  "100-then-silent": {"err": "AbortError", "code": "ABORT_ERR", "msg": "The operation was aborted"},
  "100-then-close": {"err": "Error", "code": "ECONNRESET", "msg": "socket hang up"},
  "103-flood": {"err": "AbortError", "code": "ABORT_ERR", "msg": "The operation was aborted"},
  "silent": {"err": "AbortError", "code": "ABORT_ERR", "msg": "The operation was aborted"},
  "half-head": {"err": "AbortError", "code": "ABORT_ERR", "msg": "The operation was aborted"},
  "body-stalled": {"err": "AbortError", "code": "ABORT_ERR", "msg": "The operation was aborted"},
  "body-drip": {"err": "AbortError", "code": "ABORT_ERR", "msg": "The operation was aborted"},
  "body-cut": {"err": "Error", "code": "ECONNRESET", "msg": "aborted"},
  "https.tls-silent": {"err": "AbortError", "code": "ABORT_ERR", "msg": "The operation was aborted"},
  "http.refused": {"err": "Error", "code": "ECONNREFUSED", "msg": "connect ECONNREFUSED 127.0.0.1:<port>"},
  "https.dns-silent": {"err": "AbortError", "code": "ABORT_ERR", "msg": "The operation was aborted"},
  "https.dns-nxdomain": {"err": "Error", "code": "ENOTFOUND", "msg": "getaddrinfo ENOTFOUND t.oq288-qc.test"},
};

for (const p of ["http", "https"] as const) {
  if (RECORD) break;
  console.log(`\n── H ${p}: ทางที่เคยค้าง ──`);
  act = wr(R101);
  await st(`H-1.${p}`, "ตอบ 101 ⇒ ปฏิเสธเป็นความล้มเหลวการเชื่อมต่อ (ECONNRESET) ก่อนหมดเวลา · socket ถูกปิด · ข้อความบอกว่าเป็น 101", async () => {
    await new Promise((d) => setTimeout(d, 100)); // ให้สายของข้อก่อนหน้าปิดครบก่อนนับ
    const n0 = tcp, open0 = socks.size, t = Date.now(), r = await fire(p), ms = Date.now() - t;
    if (r === "HUNG") return `ค้างเกิน ${LIMIT} ms`;
    await new Promise((d) => setTimeout(d, 100));
    if (!("err" in r) || r.code !== "ECONNRESET" || !/101/.test(r.msg)) return `ได้ ${fmt(r)}`;
    return same([ms < TIMEOUT, tcp - n0, open0, socks.size], [true, 1, 0, 0], `[เร็วกว่าหมดเวลา, ต่อ, ค้างก่อน, ค้างหลัง] ms=${ms}`);
  });
  await st(`H-2.${p}`, "100 แล้ว 101 (GET) · 101 พ่วงข้อมูลต่อท้าย ⇒ จบแบบเดียวกัน", async () => {
    const got: unknown[] = [];
    for (const [x, method] of [[`HTTP/1.1 100 Continue\r\n\r\n${R101}`, "GET"], [`${R101}garbage`, "POST"]] as const) { act = wr(x); const r = await fire(p, { method }); got.push(r === "HUNG" ? r : "err" in r ? [r.code, /101/.test(r.msg)] : r); }
    return same(got, [["ECONNRESET", true], ["ECONNRESET", true]]);
  });
  await st(`H-3.${p}`, "ชั้นกันที่สอง: คำขอปิดโดย Node ไม่ยิง response/error/upgrade (ตัดผู้ฟัง upgrade) ⇒ ยังจบเป็น ECONNRESET", async () => {
    act = wr(R101); muteUpgrade = true;
    try { return same(await fire(p), { err: "Error", code: "ECONNRESET", msg: "socket hang up" }); } finally { muteUpgrade = false; }
  });
}
console.log("\n── N: ผลเท่าโค้ดก่อนแก้ ──");
const rec: Record<string, Out> = {};
const n = async (id: string, go: () => Promise<Out>) => {
  if (RECORD) { rec[id] = await go(); return; }
  const base = BASE[id] ?? BASE[id.replace(/^https?\./, "")];
  await st(`N.${id}`, "ผลและ error ตรงค่าที่บันทึก · จบในเวลา", async () => (base ? same(await go(), base) : "ไม่มีค่าที่บันทึก"));
};
for (const p of ["http", "https"] as const) for (const [k, c] of Object.entries(CASES)) await n(`${p}.${k}`, () => { act = c.act; return fire(p, c); });
await n("https.tls-silent", () => fire("https", { url: `https://t.${DOMAIN}:${PORT.mute}/` }));
await n("http.refused", async () => { const s = net.createServer(); const port = await listen(s); await new Promise((r) => s.close(r)); const r = await fire("http", { url: `http://t.${DOMAIN}:${port}/` }); return typeof r === "object" && "err" in r ? { ...r, msg: r.msg.replace(String(port), "<port>") } : r; });
await n("https.dns-silent", async () => { dnsAnswer = "SILENT"; const r = await fire("https"); dnsAnswer = ["127.0.0.1"]; return r; });
await n("https.dns-nxdomain", async () => { dnsAnswer = "NXDOMAIN"; const r = await fire("https"); dnsAnswer = ["127.0.0.1"]; return r; });

if (!RECORD) {
  console.log("\n── P: ตรึง IP ──");
  act = wr(full("200 OK"));
  await st("P-1", "แปลงชื่อครั้งเดียว ต่อ IP แรกที่ตรวจแล้ว", async () => { dnsAnswer = ["127.0.0.1", "127.0.0.9"]; const d = dnsCalls, t = tcp; const r = await fire("https"); dnsAnswer = ["127.0.0.1"]; return same([typeof r === "object" && "status" in r ? r.status : r, dnsCalls - d, tcp - t], [200, 1, 1]); });
  await st("P-2", "ปิดช่องทดสอบ: ชื่อที่ได้ IP ภายใน (แม้ปนสาธารณะ) และ IP ภายในตรง ๆ ⇒ OutboundBlockedError · 0 การต่อ", async () => {
    delete process.env.WEBHOOK_ALLOW_PRIVATE; const t = tcp; const got: boolean[] = [];
    try { for (const [a, url] of [[["127.0.0.1"], undefined], [["93.184.216.34", "10.0.0.1"], undefined], [["127.0.0.1"], `https://127.0.0.1:${PORT.https}/`]] as const) { dnsAnswer = [...a]; await fire("https", { url }); got.push(lastErr instanceof OutboundBlockedError); } } finally { process.env.WEBHOOK_ALLOW_PRIVATE = "1"; dnsAnswer = ["127.0.0.1"]; }
    return same([got, tcp - t], [[true, true, true], 0]);
  });
  console.log("\n── C: ผู้เรียก ──");
  await st("C-1", "ตรวจโดเมนฝัง: 101 ⇒ OTHER ชั่วคราว (ลองใหม่) เท่ากับปลายทางตัดสาย · เกินขนาด ⇒ TOO_LARGE คงเดิม", async () => {
    const got: unknown[] = []; for (const [f, maxBytes] of [[wr(R101)], [(s: Sock) => void s.end()], [CASES["max-over-stream"]!.act, 50]] as [(s: Sock) => void, number?][]) { act = f; const r = await fire("https", { maxBytes }); got.push(r === "HUNG" ? r : fetchErrorCodeOf(lastErr)); }
    return same(got, [{ code: "OTHER", transient: true }, { code: "OTHER", transient: true }, { code: "TOO_LARGE", transient: false }]);
  });
}
if (!RECORD) await st("Z-1", "ทั้งชุดไม่มี unhandledRejection/uncaughtException", async () => { await new Promise((d) => setTimeout(d, 300)); return same(stray, []); });
if (RECORD) console.log(`RECORD ${JSON.stringify(rec)}`);
const failed = cks.filter((c) => !c.ok);
console.log(`\nJSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: cks.length - failed.length, failed: failed.map((c) => c.id) })}`);
for (const s of socks) s.destroy();
process.exit(failed.length ? 1 : 0);
