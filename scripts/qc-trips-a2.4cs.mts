// QC — TRIPS A2.4 c2 · จอ webhook ของเอเจนซี่ในหน้า "นักพัฒนา" + กล่องความลับครั้งเดียว (คีย์ API · รหัสลับ webhook) + หนี้ฝั่งจอจากรอบ b-จอ · ชุดของผู้สร้าง ≤ 30 ข้อ
// ใบ ledger/trips-briefs/A2.4.md §4.5 §10 · บริการ wo-notes/trips-A2.4c1.md §4 §7 · OQ287
// กลุ่ม: C ซอร์ส/ข้อความ · W ครบวง · G กล่องความลับ · T ผลทดสอบ · E แก้/ปิด/ลบ · P สิทธิ์ · S สวิตช์ · K ป้ายคีย์ · U ปลายทาง/เพดาน · V ภาพ/รั่ว
// ผล: ✅ · ❌ · ⏭️ SKIP (เมื่อไม่มี --base — ไม่นับ)
// ปลายทางทดสอบ = เซิร์ฟเวอร์ https ในโปรเซสนี้ (ใบรับรองออกเอง · ชื่อ *.a24cs-qc.test) — ปุ่มทดสอบวิ่งในโปรเซสของ Next ⇒ ชุดนี้เปิด Next ตัวที่สองจาก .next เดียวกัน (พอร์ต 3296)
//    พร้อม preload ที่ครอบ dns ของโดเมนทดสอบ + NODE_EXTRA_CA_CERTS + WEBHOOK_ALLOW_PRIVATE=1 · --base ไม่เปิดช่องนั้น ใช้ตรวจปลายทางต้องห้าม
// ฟิกซ์เจอร์ = buildPortalFixture ของ qc-trips-a2.1b + เอเจนซี่ Y ที่ร้าน A · ลบทั้งร้านเมื่อจบ
// OQ285 (React ใน Next 16.2.11): ฐานเปลี่ยนแล้วแต่จอไม่ขึ้นจนกว่าจะโต้ตอบ — ข้อความล้มขึ้นต้น "OQ285?" เมื่อโหลดหน้าใหม่แล้วจอถูก
// รัน: ISO_MEM=9000M bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a2.4cs.mts [--base http://127.0.0.1:3242] [--shots /root/trips-runs/a24cs-shots]
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createHmac, randomBytes } from "node:crypto";
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import { request as httpRequest, createServer, type Server } from "node:http";
import { createServer as createTls } from "node:https";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { buildPortalFixture, dropPortalFixture, type PortalFixture } from "./qc-trips-a2.1b.mjs";

const LABEL = "qc-trips-a2.4cs";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
const argv = process.argv.slice(2);
const argOf = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const BASE_URL = (argOf("--base") ?? process.env.QC_BASE_URL ?? "").replace(/\/+$/, "");
const SHOTS = argOf("--shots") ?? "/root/trips-runs/a24cs-shots";

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => Promise<unknown>;
type Res = "PASS" | "FAIL" | "SKIP";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class Skip extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 320); } catch { return String(v); } };
function ok(cond: unknown, why: string): asserts cond { if (!cond) throw new AssertFail(why); }
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
let beforeEach: () => Promise<void> = async () => undefined;
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  let res: Res = "PASS", why = "";
  if (process.env.QC_ONLY && !process.env.QC_ONLY.split(",").includes(id)) return; // เครื่องมือไล่ข้อแดง (ไม่ตั้ง = รันครบ · JSON_SUMMARY บอก total)
  try { await beforeEach(); await fn(); } catch (e) { res = e instanceof Skip ? "SKIP" : "FAIL"; why = e instanceof AssertFail || e instanceof Skip ? e.message : `throw: ${errMsg(e)}`; }
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${why ? ` — ${why}` : ""}`);
};
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const R = (v: unknown): Rec => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const hex = (n = 6) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `a21bqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const read = (f: string) => readFileSync(join(ROOT, f), "utf8");
const needBase = () => { if (!BASE_URL) throw new Skip("ต้องมี --base (เซิร์ฟเวอร์ QC)"); };
const SECRET_RE = /whsec_[A-Za-z0-9_-]{43}/;
const RAW_RE = /shark_ag_[A-Za-z0-9_-]{43}/;
const THAI = /[\u0E01-\u0E3A\u0E40-\u0E5B]/; // อักษรไทย (ไม่นับ ฿ U+0E3F = สัญลักษณ์สกุลเงินที่ใช้ทั้งสองภาษา)
const MSGKEY = /\b(?:agent\.)?portal\.[a-z][A-Za-z]+|\bdev\.(?:err|st|wh|one|guide|leave|revoke|ttl|new|keys)[A-Za-z.]*|\b(?:wh|ev|ds|err|e|g)\.[A-Za-z_]{2,}(?![\w.]*\()/;

let pool: pg.Pool | null = null;
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await (pool as pg.Pool).query<T>(sql, p)).rows;
type Col = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, Col[]>();
async function ins(table: string, vals: Rec): Promise<string> {
  let cs = colCache.get(table);
  if (!cs) { cs = await q<Col>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [table]); colCache.set(table, cs); }
  const v: Rec = { ...vals }; const names = new Set(cs.map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of cs) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    const t = c.data_type;
    v[c.column_name] = t === "text" ? `qc${hex(4)}` : ["integer", "bigint", "numeric", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  await (pool as pg.Pool).query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`,
    keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}

let fx: PortalFixture | null = null;
let exitCode = 1;
let browser = null as Rec | null; let proxy = null as Server | null;
let PROFILE = ""; let live: ChildProcess | null = null; let sink = null as ReturnType<typeof createTls> | null; let tmp = "";
const secrets: string[] = []; // ความลับทุกตัวที่ชุดนี้เห็น (สแกนว่าไม่รั่ว)

try {
  fx = await buildPortalFixture();
  pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 6 });
  const f = fx;
  const SA = f.SA, SB = f.SB, tA = f.tA, tB = f.tB;
  const accX = f.acc.A, accB = f.acc.B;
  const AU = R(await import("@/lib/platform/agent-auth" as string));
  const SET = R(await import("@/lib/core/settings" as string));
  const shopOwner = async (t: string) => String(R((await q(`SELECT "userId" FROM "Membership" WHERE "tenantId" = $1 AND role = 'OWNER' LIMIT 1`, [t]))[0]).userId ?? "");
  const owners: Record<string, string> = { [tA]: await shopOwner(tA), [tB]: await shopOwner(tB) };
  const setSwitch = async (t: string, acc: string, key: "api" | "webhook", value: boolean) => {
    const r = R(await (SET.setSettings as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: owners[t] }, { tenantId: t }, [{ key: `agency.${key}.enabled`, scope: "AGENT", scopeId: acc, value }], { ackLegalWarn: true }));
    if (r.ok !== true) throw new Error(`setSettings agency.${key}.enabled ${fmt(r)}`);
  };
  // ── เอเจนซี่ Y (ตัวตนอื่น) ที่ร้าน A + เจ้าของ Y ล็อกอิน ──
  const mails: { to: string; code: string }[] = [];
  const deps = { sendAgentMail: async (m: unknown) => { const r = R(m); mails.push({ to: String(r.to ?? ""), code: typeof r.code === "string" ? r.code : "" }); }, rateLimit: async () => ({ ok: true, count: 1 }) };
  const b1 = () => randomBytes(1)[0];
  const lmeta = () => ({ clientKey: `qc-${hex(6)}`, ip: `10.${b1()}.${b1()}.${b1()}`, userAgent: "qca24cs", deps });
  const idnY = await ins("AgentIdentity", { id: rid("idny"), displayName: `a21bqc เอเจนซี่วาย ${hex(2)}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => "23456789ABCDEFGHJKMNPQRSTVWXYZ"[b % 30]).join("")}`, status: "ACTIVE" });
  const accY = await ins("AgentAccount", { id: rid("accy"), tenantId: tA, identityId: idnY, kind: "AGENT", code: `QY${hex(2)}`.toUpperCase(), status: "ACTIVE", tierId: null, partyId: rid("party"), unitIds: [f.uA], legalName: "a21bqc บจก. วาย", payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false, approvedAt: new Date() });
  await ins("AgentBalance", { agentAccountId: accY, tenantId: tA });
  const userY = await ins("AgentUser", { id: rid("aguy"), identityId: idnY, displayName: "qc วาย", role: "OWNER", status: "ACTIVE" });
  const emailY = `trips-a21b-a24cs-y-${STAMP}@example.test`.toLowerCase();
  await ins("AgentLogin", { id: rid("lg"), agentUserId: userY, kind: "EMAIL", providerId: "email", subject: emailY, verifiedAt: new Date() });
  await ins("AgentAccountMember", { id: rid("mem"), tenantId: tA, agentAccountId: accY, agentUserId: userY, role: "OWNER", active: true, addedByAgentUserId: userY });
  {
    const r1 = R(await (AU.requestAgentLoginCode as AnyFn)({ email: emailY }, lmeta())); if (r1.ok !== true) throw new Error(`ขอรหัส Y ${fmt(r1)}`);
    const code = [...mails].reverse().find((m) => m.to === emailY)?.code;
    const r2 = R(await (AU.verifyAgentLoginCode as AnyFn)({ email: emailY, codeId: r1.codeId, code }, lmeta())); if (r2.ok !== true) throw new Error(`ยืนยันรหัส Y ${fmt(r2)}`);
    f.tok.y = String(r2.token);
  }
  const both = async (acc: string, api: boolean, webhook: boolean, t = tA) => { await setSwitch(t, acc, "api", api); await setSwitch(t, acc, "webhook", webhook); };
  await both(accX, true, true); await both(accY, true, true);
  beforeEach = async () => { await q(`DELETE FROM "ChatRateBucket" WHERE key LIKE 'agency:%' AND (key LIKE $1 OR key LIKE $2)`, [`%${tA}%`, `%${tB}%`]); };

  // ── ปลายทางทดสอบ (https ในโปรเซส) + Next ตัวที่สองที่ส่งถึงได้ ──
  const DOMAIN = "a24cs-qc.test", LIVE_PORT = 3296, LIVE = `http://127.0.0.1:${LIVE_PORT}`;
  type Hit = { path: string; headers: Record<string, string>; body: string };
  const HITS: Hit[] = []; let SINK = 0, CLOSED_PORT = 0;
  if (BASE_URL) {
    tmp = mkdtempSync(join(tmpdir(), "a24cs-"));
    execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-keyout", join(tmp, "k.pem"), "-out", join(tmp, "c.pem"), "-subj", `/CN=${DOMAIN}`, "-addext", `subjectAltName=DNS:*.${DOMAIN},DNS:${DOMAIN}`], { stdio: "ignore" });
    sink = createTls({ cert: readFileSync(join(tmp, "c.pem")), key: readFileSync(join(tmp, "k.pem")) }, (rq, rs) => {
      const cs: Buffer[] = []; rq.on("data", (c: Buffer) => cs.push(c)); rq.on("error", () => undefined);
      rq.on("end", () => {
        const path = String(rq.url); HITS.push({ path, headers: Object.fromEntries(Object.entries(rq.headers).map(([k, v]) => [k, String(v)])), body: Buffer.concat(cs).toString("utf8") });
        if (path.startsWith("/drop")) return void rq.socket.destroy();
        if (path.startsWith("/500")) return void rs.writeHead(500).end("x");
        if (path.startsWith("/302")) return void rs.writeHead(302, { location: "https://elsewhere.example/" }).end();
        if (path.startsWith("/big")) return void rs.writeHead(200).end("x".repeat(200_000));
        setTimeout(() => rs.writeHead(200).end("ok"), path.startsWith("/slow") ? 2500 : 0);
      });
    });
    sink.on("tlsClientError", () => undefined); sink.on("connection", (s) => s.on("error", () => undefined));
    await new Promise<void>((r) => sink!.listen(0, "127.0.0.1", r)); SINK = (sink.address() as { port: number }).port;
    const c = createServer(); await new Promise<void>((r) => c.listen(0, "127.0.0.1", r)); CLOSED_PORT = (c.address() as { port: number }).port; await new Promise<void>((r) => c.close(() => r()));
    writeFileSync(join(tmp, "dns.cjs"), `const dns=require("node:dns");const ours=(h)=>String(h).endsWith(".${DOMAIN}");const l=dns.lookup,pl=dns.promises.lookup;const a={address:"127.0.0.1",family:4};
dns.lookup=function(h,o,cb){if(!ours(h))return l.apply(dns,arguments);const f=typeof o==="function"?o:cb;process.nextTick(()=>o&&o.all?f(null,[a]):f(null,a.address,4));};
dns.promises.lookup=async function(h,o){return ours(h)?(o&&o.all?[a]:a):pl.apply(dns.promises,arguments);};
require("node:module").syncBuiltinESMExports();`);
    const env: NodeJS.ProcessEnv = { ...process.env, NODE_ENV: "production", WEBHOOK_ALLOW_PRIVATE: "1", NODE_EXTRA_CA_CERTS: join(tmp, "c.pem"), NODE_OPTIONS: `--max-old-space-size=2500 --require ${join(tmp, "dns.cjs")}` };
    let log = "";
    live = spawn(process.execPath, [join(ROOT, "node_modules/next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(LIVE_PORT)], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
    for (const s of [live.stdout!, live.stderr!]) s.on("data", (d: Buffer) => { log = (log + d.toString()).slice(-2000); });
    const t0 = Date.now();
    while (!/Ready in/.test(log)) { if (Date.now() - t0 > 90_000 || live.exitCode !== null) throw new Error(`Next ตัวที่สองไม่ขึ้น: ${log.slice(-300)}`); await new Promise((r) => setTimeout(r, 300)); }
  }
  const dest = (path: string, port = SINK) => `https://h${hex(3)}.${DOMAIN}:${port}${path}`;

  // ── HTTP ──
  const appUrl = argOf("--app-url");
  const appHost = () => (appUrl ? new URL(appUrl).host : f.appHost);
  const appOrigin = () => (appUrl ? new URL(appUrl).origin : f.appOrigin);
  const ip = () => `2001:db8:${hex(2)}::${(randomBytes(1)[0]! % 250) + 1}`;
  const http = async (method: string, path: string, headers: Record<string, string>, body?: string, base = BASE_URL): Promise<{ status: number; body: string }> => {
    needBase();
    const b = new URL(base);
    return await new Promise((resolve, reject) => {
      const rq = httpRequest({ host: b.hostname, port: b.port || 80, path, method, headers: { host: appHost(), "user-agent": "Mozilla/5.0 qc-a24bs", "x-real-ip": ip(), ...headers }, timeout: 120_000 }, (res) => { const cs: Buffer[] = []; res.on("data", (c: Buffer) => cs.push(c)); res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(cs).toString("utf8") })); });
      rq.on("error", reject); rq.on("timeout", () => rq.destroy(new Error("timeout"))); if (body !== undefined) rq.write(body); rq.end();
    });
  };
  const ck = (tag: string | null, loc = "th") => `${tag ? `${f.cookieName}=${f.tok[tag]}; ` : ""}LOCALE=${loc}`;
  const page = (path: string, tag: string | null, loc = "th") => http("GET", path, { cookie: ck(tag, loc) });
  const DEV = (s: string) => `/agent/${s}/developers`;
  // server action ยิงตรง
  let manifest: Rec | null = null;
  const actionId = (name: string): string => {
    if (!manifest) { const p = join(ROOT, ".next/server/server-reference-manifest.json"); ok(existsSync(p), "ไม่มี server-reference-manifest (ต้อง build ก่อน)"); manifest = R(R(JSON.parse(readFileSync(p, "utf8"))).node); }
    const hit = Object.entries(manifest).find(([, v]) => String(R(v).filename ?? "").endsWith("app/agent/actions.ts") && R(v).exportedName === name);
    ok(hit, `ไม่พบ action ${name} ใน manifest`); return hit[0];
  };
  const action = async (name: string, tag: string, input: Rec, o: { shop?: string; base?: string } = {}): Promise<Rec> => {
    const r = await http("POST", DEV(o.shop ?? SA), { cookie: ck(tag), origin: appOrigin(), "next-action": actionId(name), "content-type": "text/plain;charset=UTF-8", accept: "text/x-component" }, JSON.stringify([input]), o.base);
    const line = r.body.split("\n").map((l) => l.replace(/^[0-9a-f]+:/, "")).find((l) => /^\{.*"ok":(true|false)/.test(l));
    ok(line, `ผล action ${name} อ่านไม่ได้ (${r.status}): ${r.body.slice(0, 200)}`);
    const out = R(JSON.parse(line)); if (typeof out.secret === "string") secrets.push(out.secret); return out;
  };
  const fk = () => randomBytes(16).toString("base64url").replace(/[^A-Za-z0-9]/g, "x").slice(0, 22);
  const EVENTS = ["trips.booking.confirmed", "trips.booking.changed", "trips.booking.cancelled", "trips.booking.expired", "trips.booking.travelled", "trips.booking.cancel_choice_offered", "trips.hold.expired", "agency.request.decided", "agency.request.expired"];
  const msgs = (loc: string) => R(R(JSON.parse(read(`src/messages/${loc}/agent.json`))).portal);
  const devMsg = (loc: string, k: string) => { const v = k.split(".").reduce<unknown>((o, x) => R(o)[x], R(msgs(loc).dev)); ok(typeof v === "string" && v, `ไม่มีข้อความ dev.${k} (${loc})`); return v as string; };
  /** ฮุคจากบริการในโปรเซสนี้ (ช่องทดสอบเปิดเฉพาะตอนสร้าง) */
  const mk = async (tag: string, url: string, events = EVENTS, shop = SA): Promise<{ id: string; secret: string; url: string }> => {
    process.env.WEBHOOK_ALLOW_PRIVATE = "1";
    try { const r = R(await (AU.portalCreateWebhook as AnyFn)(f.tok[tag], { shopSlug: shop, url, events, formKey: fk() })); ok(r.ok === true && typeof r.secret === "string", `สร้างฮุค ${fmt({ ...r, secret: undefined })}`); secrets.push(String(r.secret)); return { id: String(r.id), secret: String(r.secret), url }; }
    finally { delete process.env.WEBHOOK_ALLOW_PRIVATE; }
  };
  const wipe = async () => { await q(`DELETE FROM "AgentWebhookDelivery" WHERE "tenantId" = ANY($1::text[])`, [[tA, tB]]); await q(`DELETE FROM "AgentWebhook" WHERE "tenantId" = ANY($1::text[])`, [[tA, tB]]); HITS.length = 0; };
  const row = async (id: string) => R((await q(`SELECT * FROM "AgentWebhook" WHERE id = $1`, [id]))[0]);
  const nHooks = async (acc: string) => Number(R((await q(`SELECT count(*)::int AS n FROM "AgentWebhook" WHERE "agentAccountId" = $1`, [acc]))[0]).n);

  // ── เบราว์เซอร์ ──
  const PROXY_PORT = 3297;
  type PPage = Rec & { goto: (u: string, o?: unknown) => Promise<unknown>; evaluate: (f: string) => Promise<unknown>; waitForSelector: (s: string, o?: unknown) => Promise<unknown>; screenshot: (o: unknown) => Promise<unknown>; close: () => Promise<void>; setViewport: (v: unknown) => Promise<void>; mouse: { click: (x: number, y: number) => Promise<void> }; url: () => string; setCookie: (...c: unknown[]) => Promise<void>; click: (s: string) => Promise<void>; type: (s: string, t: string) => Promise<void>; select: (s: string, v: string) => Promise<unknown>; on: (e: string, fn: (r: Rec) => void) => void };
  const errs: string[] = [];
  const bad: string[] = [];
  /** ตัวแทรกเครือข่ายของพร็อกซี: หน่วงคำขอ · ผล action เป็นรหัสล้มที่กำหนด (รหัสที่เซิร์ฟเวอร์ QC สร้างเองไม่ได้) */
  const NET = { before: async (_m: string, _h: Rec): Promise<void> => undefined, failCode: "" };
  const netReset = () => { NET.before = async () => undefined; NET.failCode = ""; };
  const isRsc = (m: string, h: Rec) => m === "GET" && String(h.rsc ?? "") === "1" && !h["next-router-prefetch"];
  const fillRead = async () => ok((await q(`UPDATE "ChatRateBucket" SET count = 100000, "windowStart" = now() WHERE key LIKE $1 RETURNING key`, [`agency:portal:read:${tA}:${accX}%`])).length >= 1, "ตั้งถังอ่านเต็ม");
  const wipeKeys = () => q(`DELETE FROM "AgentApiKey" WHERE "agentAccountId" = $1`, [accX]);
  const nKeys = async () => Number(R((await q(`SELECT count(*)::int AS n FROM "AgentApiKey" WHERE "agentAccountId" = $1`, [accX]))[0]).n);
  const at = async (p: PPage) => String(await p.evaluate("location.pathname"));
  const html = async (p: PPage) => String(await p.evaluate("document.documentElement.outerHTML"));
  const proxies: Server[] = [];
  const proxyTo = async (base: string, port: number) => {
    const b = new URL(base);
    const s = createServer(async (ri, ro) => {
      ri.pause(); await NET.before(String(ri.method), ri.headers as Rec);
      const h: Record<string, unknown> = { ...ri.headers, host: appHost(), "x-real-ip": ip() };
      delete h["accept-encoding"]; if (h.origin) h.origin = appOrigin();
      const o = httpRequest({ host: b.hostname, port: b.port || 80, path: ri.url, method: ri.method, headers: h as Record<string, string> }, (rs) => {
        if (!(NET.failCode && ri.headers["next-action"])) { ro.writeHead(rs.statusCode ?? 502, rs.headers); rs.pipe(ro); return; }
        const cs: Buffer[] = []; rs.on("data", (c: Buffer) => cs.push(c)); rs.on("end", () => { const hd = { ...rs.headers }; delete hd["content-length"]; ro.writeHead(rs.statusCode ?? 502, hd); ro.end(Buffer.concat(cs).toString("utf8").replace(/^([0-9a-f]+:)\{"ok":.*$/m, `$1{"ok":false,"code":"${NET.failCode}"}`)); });
      });
      o.on("error", () => { ro.writeHead(502); ro.end(); }); ri.pipe(o);
    });
    await new Promise<void>((r) => s.listen(port, "127.0.0.1", r)); proxies.push(s);
  };
  proxy = { close: () => proxies.forEach((s) => s.close()) } as unknown as Server;
  const origin = (lv: boolean) => `http://127.0.0.1:${PROXY_PORT + (lv ? 1 : 0)}`;
  const open = async (width: number, locale: string, tag: string, lv = false): Promise<PPage> => {
    needBase();
    if (!browser) {
      await proxyTo(BASE_URL, PROXY_PORT); await proxyTo(LIVE, PROXY_PORT + 1);
      PROFILE = `/root/snap/chromium/common/a24cs-prof-${process.pid}`; mkdirSync(PROFILE, { recursive: true });
      const pp = R(R(await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string)).default);
      browser = R(await (pp.launch as AnyFn)({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=${PROFILE}`] }));
    }
    const p = (await (browser.newPage as () => Promise<unknown>)()) as PPage;
    p.on("pageerror", (e) => { errs.push(`pageerror: ${errMsg(e)}`); });
    p.on("console", (c) => { const ty = String((c.type as () => string)()); const tx = String((c.text as () => string)()); if (ty === "error" && !/favicon|404 \(Not Found\)/i.test(tx)) errs.push(`console: ${tx.slice(0, 200)}`); });
    await p.setViewport({ width, height: 900 });
    await p.setCookie({ name: "LOCALE", value: locale, url: origin(lv) }, { name: f.cookieName, value: f.tok[tag]!, url: origin(lv) });
    return p;
  };
  const go = (p: PPage, path: string, lv = false) => p.goto(`${origin(lv)}${path}`, { waitUntil: "networkidle0", timeout: 120_000 });
  const nap = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const until = async (fn: () => Promise<boolean>, what: string, ms = 30_000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return; await nap(300); } throw new AssertFail(`รอ ${what} ไม่ทัน`); };
  /** รอจอหลัง router.refresh() — ไม่ขึ้นแต่โหลดหน้าใหม่แล้วขึ้น = เข้าข่าย OQ285 */
  const afterRefresh = async (p: PPage, fn: () => Promise<boolean>, what: string) => { try { await until(fn, what, 15_000); } catch (e) { await p.evaluate("location.reload()"); await nap(4000); throw new AssertFail(`${(await fn()) ? "OQ285? (โหลดใหม่แล้วจอถูก) " : ""}${errMsg(e)}`); } };
  const T = (id: string) => `[data-testid="${id}"]`;
  const has = async (p: PPage, sel: string) => Boolean(await p.evaluate(`!!document.querySelector('${sel}')`));
  const tx = async (p: PPage, sel: string) => String(await p.evaluate(`document.querySelector('${sel}')?.textContent ?? ""`)).trim();
  const press = async (p: PPage, sel: string) => { await p.waitForSelector(sel); await p.evaluate(`document.querySelector('${sel}').scrollIntoView({ block: "center" })`); await p.click(sel); };
  // ข้อมูลผู้ใช้ (ไม่ใช่ข้อความของจอ) ตัดออกก่อนตรวจไทยในโหมดอังกฤษ
  const DATA = async () => (await q<{ n: string }>(`SELECT name AS n FROM "Tenant" WHERE id = ANY($1::text[]) UNION SELECT name FROM "BusinessUnit" WHERE "tenantId" = ANY($1::text[])
      UNION SELECT "displayName" FROM "AgentIdentity" WHERE id IN (SELECT "identityId" FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))
      UNION SELECT name FROM "AgentApiKey" WHERE "tenantId" = ANY($1::text[])
      UNION SELECT u."displayName" FROM "AgentUser" u WHERE u."identityId" IN (SELECT "identityId" FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [[tA, tB]])).map((r) => r.n).sort((a, b) => b.length - a.length);
  /** ตรวจจอปัจจุบัน (ล้น · ไทยในอังกฤษ · คีย์ข้อความหลุด) แล้วถ่ายภาพ */
  const inspect = async (p: PPage, name: string, loc: string, fullPage = true) => {
    const over = Number(await p.evaluate("document.documentElement.scrollWidth - window.innerWidth")); if (over > 0) bad.push(`${name}: ล้นแนวนอน ${over}px`);
    const inner = String(await p.evaluate(`[...document.querySelectorAll('.dlg, .mcd, .note')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.dataset.testid || e.className).join(",")`)); if (inner) bad.push(`${name}: ล้นในกล่อง ${inner}`);
    const text = String(await p.evaluate("(document.querySelector('main') || document.body).innerText")).split("\n").filter((l) => !/^(trips|agency)\.[a-z_.]+$/.test(l.trim())).join("\n");
    if (MSGKEY.test(text)) bad.push(`${name}: คีย์ข้อความหลุด "${text.match(MSGKEY)?.[0]}"`);
    if (loc === "en") { const skip = new Set(JSON.parse(String(await p.evaluate(`JSON.stringify([...document.querySelectorAll('.lang button, .lg, .mk')].map((e) => e.textContent.trim()))`))) as string[]); /* ปุ่มภาษา "ไทย" + อักษรย่อชื่อร้าน */
      const clean = (await DATA()).reduce((acc, d) => acc.split(d).join(""), text.split("\n").filter((l) => !skip.has(l.trim())).join("\n")); if (THAI.test(clean)) bad.push(`${name}: ไทยในโหมดอังกฤษ "${clean.match(/.{0,30}[\u0E01-\u0E3A\u0E40-\u0E5B].{0,30}/)?.[0]}"`); }
    await p.screenshot({ path: join(SHOTS, `${name}.png`), fullPage });
  };
  const widths = async (p: PPage, name: string, loc: string, fullPage = true) => { for (const w of [390, 1024, 1440]) { await p.setViewport({ width: w, height: 900 }); await nap(250); await inspect(p, `${name}-${loc}-${w}`, loc, fullPage); } await p.setViewport({ width: 390, height: 900 }); await nap(150); };
  /** ถ่ายเฉพาะส่วน (ภาพคู่) */
  const clip = async (p: PPage, sel: string, name: string) => { await p.evaluate(`document.querySelectorAll(".tabs").forEach((e) => { e.style.visibility = "hidden"; })`); const el = R(await (p.$ as unknown as (s: string) => Promise<unknown>).call(p, sel)); await (el.screenshot as (o: unknown) => Promise<unknown>)({ path: join(SHOTS, `${name}.png`) }); await p.evaluate(`document.querySelectorAll(".tabs").forEach((e) => { e.style.visibility = ""; })`); };
  const LOCS = ["th", "en"];
  if (BASE_URL) mkdirSync(SHOTS, { recursive: true });
  const SEC = T("agent-wh-raw"), KEY = T("agent-dev-raw");
  const uiHook = async (p: PPage, url: string) => { await p.type("#agent-wh-url", url); await press(p, T("agent-wh-create")); await p.waitForSelector(SEC, { timeout: 30_000 }); const s = await tx(p, SEC); secrets.push(s); return s; };
  const uiKey = async (p: PPage, name: string) => { await p.type("#agent-dev-name", name); await press(p, T("agent-dev-create")); await p.waitForSelector(KEY, { timeout: 30_000 }); const s = await tx(p, KEY); secrets.push(s); return s; };

  // ═══════════════ C ═══════════════
  section("C", "ซอร์ส/ข้อความ");
  await st("C-1", "action ของ webhook 5 ตัว = agentAction · ข้อความ dev/common th/en คีย์ตรงกัน อังกฤษไม่มีไทย · ทุกเหตุ 9 ตัว + ทดสอบ · ทุกรหัสของชุดปิดมีข้อความ · หน้าสรุปไม่เรียก portalApiKeys", () => {
    const act = read("src/app/agent/actions.ts");
    for (const n of ["Create", "Update", "Delete", "Test", "Deliveries"]) ok(act.includes(`export const agentPortalWebhook${n}Action = agentAction(`), n);
    const keys = (o: unknown, p = ""): string[] => Object.entries(R(o)).flatMap(([k, v]) => (typeof v === "object" && v !== null ? keys(v, `${p}${k}.`) : [`${p}${k}`])).sort();
    const vals = (o: unknown): string[] => Object.values(R(o)).flatMap((v) => (typeof v === "object" && v !== null ? vals(v) : [String(v)]));
    eq(keys(msgs("th").dev), keys(msgs("en").dev), "dev"); eq(vals(msgs("en").dev).filter((v) => THAI.test(v)), [], "ไทยในอังกฤษ");
    for (const l of LOCS) { const wh = R(R(msgs(l).dev).wh); for (const e of [...EVENTS, "agency.webhook.test"]) ok(R(wh.ev)[e.replace(/\./g, "_")], `ev ${e} ${l}`); for (const e of ["HTTP", "REDIRECT", "TIMEOUT", "CONNECT", "CLOSED", "EVENT_GONE", "OTHER"]) ok(R(wh.e)[e], `e ${e} ${l}`); ok(/64 KB/.test(String(R(wh.e).CONNECT)), "CONNECT ต้องเอ่ย 64 KB"); ok((l === "th" ? /ร้านปิด/ : /shop turned/).test(String(R(wh.e).CLOSED)), "CLOSED ต้องเอ่ยร้านปิดการใช้"); ok(/500/.test(String(R(wh.err).URL)), "URL ต้องบอกเพดาน 500"); }
    ok(!/portalApiKeys/.test(read("src/app/agent/[shop]/page.tsx")), "หน้าสรุปยังเรียก portalApiKeys");
  });
  await st("C-2", "ไฟล์จอใหม่ไม่มีที่เก็บของเบราว์เซอร์/console/HTML ดิบ/คุกกี้ · หน้าไม่แตะ secret · รหัสดิบไม่ถูกส่งลงจอ (error/lastError ผ่าน errText เท่านั้น) · ไม่แตะ src/lib prisma portal-pay-client จากฐาน af4955326", () => {
    const ui = ["one-time-box.tsx", "dev-lock.tsx", "portal-webhooks.tsx", "portal-api-keys.tsx", "form-key.ts"].map((x) => read(`src/app/agent/_ui/${x}`)).join("\n"), pg0 = read("src/app/agent/[shop]/developers/page.tsx");
    ok(!/localStorage|sessionStorage|indexedDB|document\.cookie|console\.|dangerouslySetInnerHTML/.test(ui + pg0), "ที่เก็บ/console"); ok(!/\.secret|secretBox/.test(pg0), "หน้าถือ secret");
    ok(!/\{\s*(?:d|r)\.error\s*\}/.test(ui), "แสดงรหัสดิบ");
    let diff: string | null = null; try { diff = execFileSync("git", ["diff", "--name-only", "af4955326", "HEAD", "--", "src/lib", "prisma", "src/app/agent/_ui/portal-pay-client.tsx"], { cwd: ROOT, encoding: "utf8" }).trim(); } catch { /* คลังตื้น ไม่มี hash ฐาน */ }
    if (diff !== null) eq(diff, "", "ไฟล์ต้องห้าม");
  });

  // ═══════════════ W ═══════════════
  section("W", "ครบวง (เบราว์เซอร์ · ปลายทางจริง)");
  await st("W-1", "[browser] สร้าง → รหัสลับครั้งเดียว (รูปถูก · ฐานไม่มีค่าดิบ) → ปิดกล่อง → การ์ดขึ้น → ทดสอบ: กำลังส่ง + ปุ่มปิด + กดรัว 3 ครั้ง = 1 คำขอ → ส่งถึง 200 · ลายเซ็น v2 ตรงกับรหัสลับที่แสดง → แถวการส่ง 1 แถว · DOM/HTML/RSC หลังโหลดใหม่ไม่มีรหัสลับ", async () => {
    needBase(); await wipe();
    for (const loc of LOCS) await (async () => { const p = await open(390, loc, "own", true); try { await go(p, DEV(SA), true); ok(await has(p, T("agent-wh-empty")), "ว่าง"); await widths(p, "empty", loc); } finally { await p.close(); } })();
    const p = await open(390, "th", "own", true); let s = "";
    try {
      await go(p, DEV(SA), true); s = await uiHook(p, dest("/slow")); ok(/^whsec_[A-Za-z0-9_-]{43}$/.test(s), "รูปรหัสลับ");
      const id = String(R((await q(`SELECT id FROM "AgentWebhook" WHERE "agentAccountId" = $1`, [accX]))[0]).id); const rw = await row(id);
      eq([rw.active, (rw.events as string[]).length, JSON.stringify(rw).includes(s.slice(6))], [true, 9, false], "แถว");
      ok(!p.url().includes("whsec") && !String(await p.evaluate("JSON.stringify(history.state) + JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage })")).includes(s.slice(6)), "รหัสลับใน URL/history/ที่เก็บ");
      await press(p, T("agent-wh-fresh-close"));
      await afterRefresh(p, () => has(p, T("agent-wh-hook")), "การ์ดฮุค");
      ok(!String(await p.evaluate("document.documentElement.outerHTML")).includes(s.slice(6)), "DOM หลังปิดกล่อง");
      await p.waitForSelector(T("agent-wh-test"));
      await p.evaluate(`(() => { const b = document.querySelector('${T("agent-wh-test")}'); b.click(); b.click(); b.click(); })()`); await nap(700);
      eq([await tx(p, T("agent-wh-test")), await p.evaluate(`document.querySelector('${T("agent-wh-test")}').disabled`), String(await p.evaluate("document.body.innerText")).includes(devMsg("th", "wh.testWait"))], [devMsg("th", "wh.testing"), true, true], "กำลังส่ง");
      await clip(p, T("agent-wh-hook"), "testing-th-390");
      await until(() => has(p, T("agent-wh-log-row")), "ผลทดสอบ");
      eq([await tx(p, `${T("agent-wh-test-result")} .note > span:last-child`), HITS.length], [devMsg("th", "wh.testOk").replace("{code}", "200"), 1], "ผล/จำนวนคำขอ");
      const h = HITS[0]!; eq([h.headers["x-shark-event"], h.headers["x-shark-signature-v2"]], ["agency.webhook.test", createHmac("sha256", s).update(`${h.headers["x-shark-timestamp"]}.${h.body}`).digest("hex")], "ลายเซ็น");
      // R5: โค้ดตัวอย่างที่ปุ่มคัดลอกให้ (= ที่แสดง) ตรวจลายเซ็นจริงได้ และไม่รับของปลอม
      await p.evaluate(`Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (x) => { window.__c = x; return Promise.resolve(); } } })`); await p.evaluate(`document.querySelector('${T("agent-wh-guide")} button').click()`); await nap(200);
      const code = String(await p.evaluate("window.__c")); eq(code, String(await p.evaluate(`document.querySelector('${T("agent-wh-guide")} pre').textContent`)), "คัดลอก = แสดง"); const f0 = new Function("req", "crypto", "SECRET", "rawBody", `${code}\nreturn ok;`) as (...a: unknown[]) => boolean, cr = await import("node:crypto");
      const chk = (hd: Rec, body: unknown = h.body, sec = s) => { try { return f0({ headers: { ...h.headers, ...hd } }, cr, sec, body); } catch (e) { return `throw ${errMsg(e)}`; } };
      eq([chk({}), chk({}, Buffer.from(h.body)), chk({}, `${h.body} `), chk({}, h.body, s.slice(6)), chk({ "x-shark-signature-v2": undefined }), chk({ "x-shark-timestamp": "1" }), chk({ "x-shark-signature-v2": "é".repeat(32) })], [true, true, false, false, false, false, false], "โค้ดตัวอย่าง"); eq(R(JSON.parse(h.body)).data, {}, "ข้อความทดสอบ data ว่าง");
      const lg = await tx(p, T("agent-wh-log-row")); ok(lg.includes(devMsg("th", "wh.ev.agency_webhook_test")) && lg.includes(devMsg("th", "wh.ds.OK")) && lg.includes("200"), `แถว ${lg}`);
      await inspect(p, "test-ok-th-390", "th");
      await go(p, DEV(SA), true); ok(!String(await p.evaluate("document.documentElement.outerHTML")).includes(s.slice(6)), "โหลดใหม่");
      const rsc = String(await p.evaluate(`fetch("${DEV(SA)}", { headers: { RSC: "1" } }).then((r) => r.text())`)); ok(!rsc.startsWith("<!DOCTYPE") && rsc.includes(DOMAIN) && !SECRET_RE.test(rsc) && !rsc.includes(s.slice(6)), "RSC");
    } finally { await p.close(); }
    const h = await page(DEV(SA), "own"); ok(h.status === 200 && !SECRET_RE.test(h.body) && !h.body.includes(s.slice(6)), "HTML");
  });
  await st("W-2", "[browser] ถังอ่านพอร์ทัลเต็มหลังเปิดหน้า แล้วสร้าง ⇒ กล่องรหัสลับยังอยู่ครบหลัง 4 วิ (ไม่โหลดหน้าใหม่ระหว่างกล่องเปิด) · ปิดกล่องแล้วหน้าโหลดซ้ำล้มจริง (ตัวบวก)", async () => {
    needBase(); await wipe(); const p = await open(390, "th", "own", true);
    try {
      await go(p, DEV(SA), true);
      ok((await q(`UPDATE "ChatRateBucket" SET count = 100000, "windowStart" = now() WHERE key LIKE $1 RETURNING key`, [`agency:portal:read:${tA}:${accX}%`])).length >= 1, "ตั้งถังเต็ม");
      const s = await uiHook(p, dest("/ok")); await nap(4000); eq(await tx(p, SEC), s, "กล่องหาย");
      await press(p, T("agent-wh-fresh-close")); await until(async () => !(await has(p, T("agent-wh-form"))), "ตัวบวก: โหลดซ้ำล้ม");
    } finally { await p.close(); }
  });

  // ═══════════════ G ═══════════════
  section("G", "กล่องความลับแสดงครั้งเดียว (ใช้ร่วม)");
  const guard = async (p: PPage, raw: string, sel: string, closeSel: string, shot: string) => {
    const at = String(await p.evaluate("location.pathname")), still = async (what: string) => eq([await tx(p, sel), String(await p.evaluate("location.pathname"))], [raw, at], what);
    // แถบล่างถูกทับ + inert: กดตรงตำแหน่งแท็บด้วยเมาส์ไม่ออกจากหน้า
    const tab = JSON.parse(String(await p.evaluate(`JSON.stringify((() => { const a = document.querySelector('.tabs a'); const r = a.getBoundingClientRect(); const x = r.x + r.width / 2, y = r.y + r.height / 2; return { x, y, hit: a.contains(document.elementFromPoint(x, y)), inert: !!a.closest("[inert]") }; })())`))) as { x: number; y: number; hit: boolean; inert: boolean };
    eq([tab.hit, tab.inert], [false, true], "แถบล่างถูกทับ/inert"); await p.mouse.click(tab.x, tab.y); await nap(300); await still("หลังคลิกแถบล่าง");
    await p.evaluate(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`); await nap(200); await still("Escape");
    // ลิงก์ (ยิงคลิกตรง) ⇒ ถาม · อยู่ต่อ
    await p.evaluate(`document.querySelector('.tabs a').click()`); await p.waitForSelector(T("agent-dev-leave")); await still("ลิงก์");
    await inspect(p, shot, shot.includes("-en-") ? "en" : "th", false);
    await press(p, T("agent-dev-leave-stay")); await nap(200); ok(!(await has(p, T("agent-dev-leave"))), "กล่องถามยังอยู่");
    // ย้อนกลับ 2 ครั้ง ⇒ ถามทุกครั้ง
    for (let i = 0; i < 2; i++) { await p.evaluate("history.back()"); await p.waitForSelector(T("agent-dev-leave")); await still(`ย้อนกลับ ${i + 1}`); await press(p, T("agent-dev-leave-stay")); await nap(200); }
    // โหลดใหม่ ⇒ beforeunload
    let asked = ""; p.on("dialog", (d) => { asked = String((d.type as () => string)()); void (d.dismiss as () => Promise<void>)(); });
    await p.evaluate("location.reload()"); await nap(1200); eq(asked, "beforeunload", "โหลดใหม่"); await still("หลังโหลดใหม่ถูกยกเลิก");
    await press(p, closeSel); await until(async () => !(await has(p, sel)), "ปิดกล่อง"); eq(String(await p.evaluate("location.pathname")), at, "ปิดกล่องแล้วอยู่หน้าเดิม"); ok(!(await has(p, ".agp [inert]")), "inert ค้าง");
  };
  await st("G-1", "[browser] กล่องรหัสลับ webhook: แถบล่างกดไม่ได้ · ลิงก์/ย้อนกลับ (ซ้ำ) ⇒ ถาม · อยู่ต่อ = รหัสอยู่ครบ · โหลดใหม่ ⇒ beforeunload · ปิดปกติแล้วย้อนกลับครั้งเดียวถึงหน้าก่อนหน้า (ประวัติไม่ค้าง) · ภาพ 390/1024/1440 th+en", async () => {
    needBase();
    for (const loc of LOCS) {
      await wipe(); const p = await open(390, loc, "own", true);
      try {
        await go(p, `/agent/${SA}`, true); await p.evaluate(`document.querySelector('.mb-only [data-testid="agent-dev-entry"]').click()`); await p.waitForSelector(T("agent-wh-form")); await nap(500);
        const s = await uiHook(p, dest("/ok")); await widths(p, "secret", loc, false);
        await guard(p, s, SEC, T("agent-wh-fresh-close"), `leave-${loc}-390`);
        await p.evaluate("history.back()"); await until(async () => String(await p.evaluate("location.pathname")) === `/agent/${SA}`, "ย้อนกลับครั้งเดียวถึงหน้าสรุป");
      } finally { await p.close(); }
    }
  });
  await st("G-2", "[browser] กล่องคีย์ API: กติกาเดียวกันครบ (แถบล่าง · ลิงก์ · ย้อนกลับ · โหลดใหม่ · ปิดปกติ)", async () => {
    needBase(); const p = await open(390, "th", "own");
    try { await go(p, `/agent/${SA}`); await go(p, DEV(SA)); const k = await uiKey(p, "qc guard"); await inspect(p, "key-th-390", "th", false); await guard(p, k, KEY, T("agent-dev-fresh-close"), "leave-key-th-390"); } finally { await p.close(); }
  });
  await st("G-3", "[browser] ยืนยันออก: ลิงก์ ⇒ ไปหน้านั้น แล้ว history.back() · ย้อนกลับ ⇒ หน้าก่อนหน้า แล้ว history.forward() (ทั้งเข้าแบบในแอปและโหลดเต็ม) ⇒ กลับมาหน้านักพัฒนาโดยไม่มีคีย์/รหัสลับใน DOM และไม่มีกล่อง", async () => {
    needBase();
    for (const [kind, soft] of [["link", true], ["back", true], ["back", false]] as const) {
      await wipe(); await wipeKeys(); const p = await open(390, "th", "own", true);
      try {
        await go(p, `/agent/${SA}`, true);
        if (soft) { await p.evaluate(`document.querySelector('.mb-only [data-testid="agent-dev-entry"]').click()`); await p.waitForSelector(T("agent-dev-form")); await nap(500); } else await go(p, DEV(SA), true);
        const k = soft ? await uiKey(p, `qc ${kind}`) : await uiHook(p, dest("/ok")); const tail = k.slice(9), href = String(await p.evaluate(`document.querySelectorAll('.tabs a')[1].getAttribute("href")`));
        await p.evaluate(kind === "link" ? `document.querySelectorAll('.tabs a')[1].click()` : "history.back()"); await press(p, T("agent-dev-leave-go"));
        await until(async () => (await at(p)) === (kind === "link" ? href : `/agent/${SA}`), `ไปหน้า ${kind}`); await nap(1500); ok(!(await html(p)).includes(tail), `${kind}: DOM หน้าปลายทาง`); ok(!(await has(p, "[inert]")), "inert ค้าง");
        await p.evaluate(kind === "link" ? "history.back()" : "history.forward()"); await until(async () => (await at(p).catch(() => "")) === DEV(SA), "กลับหน้านักพัฒนา");
        for (let i = 0; i < 5; i++) { await nap(400); ok(!(await html(p)).includes(tail) && !(await has(p, `${KEY}, ${SEC}`)), `${kind} soft=${soft}: ความลับกลับมาใน DOM`); }
      } finally { await p.close(); }
    }
    await wipeKeys();
  });
  await st("G-4", "[browser] คัดลอกล้ม (ปฏิเสธ · ไม่มี API) ⇒ มีข้อความ: กล่องรหัสลับ · curl/โค้ดตัวอย่าง · /agent/me · /agent · links · media · ตัวบวก: คัดลอกได้ ⇒ ค่าตรง ไม่มีข้อความ · ไม่ล้นที่ 390 · ไทย+อังกฤษ", async () => {
    needBase(); await wipe();
    const fileId = await ins("FileAsset", { id: rid("fa"), tenantId: tA, kind: "ATTACHMENT", path: `t/${tA}/attachment/qc.pdf`, cdnUrl: "https://cdn.example.test/qc.pdf", contentType: "application/pdf", bytes: 1000 }), mediaId = await ins("AgentMediaAsset", { id: rid("med"), tenantId: tA, fileId, title: { th: "a21bqc สื่อ", en: "Brochure" }, active: true });
    const stub = (v: string) => `Object.defineProperty(navigator, "clipboard", { configurable: true, value: ${v} })`;
    const REJ = `{ writeText: () => Promise.reject(new Error("x")) }`;
    try {
      for (const loc of LOCS) {
        const p = await open(390, loc, "own", true); const common = String(R(R(JSON.parse(read(`src/messages/${loc}/agent.json`))).common).copyFail), copy = String(R(R(JSON.parse(read(`src/messages/${loc}/agent.json`))).common).copy);
        try {
          await go(p, DEV(SA), true); const s = await uiHook(p, dest("/ok")); const btn = `${SEC} ~ button`, fail = `${T("agent-wh-fresh")} ${T("copy-fail")}`;
          await p.evaluate(stub(REJ)); await press(p, btn); await nap(300); eq(await tx(p, fail), devMsg(loc, "wh.copyFail"), "ปฏิเสธ"); await inspect(p, `copyfail-${loc}-390`, loc, false);
          await p.evaluate(stub(`{ writeText: (x) => { window.__clip = x; return Promise.resolve(); } }`)); await press(p, btn); await nap(300); eq([(await p.evaluate("window.__clip")) === s, await tx(p, fail)], [true, ""], "ตัวบวก");
          await p.evaluate(stub("undefined")); await press(p, btn); await nap(300); eq(await tx(p, fail), devMsg(loc, "wh.copyFail"), "ไม่มี API");
          await press(p, T("agent-wh-fresh-close")); await until(async () => !(await has(p, SEC)), "ปิด");
          for (const [name, path, want] of [["dev", DEV(SA), common], ["me", "/agent/me", common], ["shops", "/agent", common], ["links", `/agent/${SA}/links`, common], ["media", `/agent/${SA}/media`, String(R(msgs(loc).media).copyFail)]] as const) {
            await go(p, path, true); await p.evaluate(stub(REJ)); const n = Number(await p.evaluate(`(() => { const b = [...document.querySelectorAll("button")].filter((x) => x.textContent.trim() === ${JSON.stringify(copy)}); b.forEach((x) => x.click()); return b.length; })()`)); await nap(400);
            const got = JSON.parse(String(await p.evaluate(`JSON.stringify([...document.querySelectorAll('${T("copy-fail")}')].map((e) => e.textContent.trim()))`))) as string[];
            ok(n >= 1, `${name} ไม่มีปุ่มคัดลอก`); eq(got, Array.from({ length: n }, () => want), `${name} ${loc}`); ok(await p.evaluate(`[...document.querySelectorAll('${T("copy-fail")}')].every((e) => e.getBoundingClientRect().top >= e.previousElementSibling.getBoundingClientRect().bottom - 1)`), `${name}: ข้อความไม่อยู่ใต้ปุ่ม (เบียดค่าที่ให้คัดลอก)`); await inspect(p, `copyfail-${name}-${loc}-390`, loc);
          }
        } finally { await p.close(); await wipe(); }
      }
    } finally { await q(`DELETE FROM "AgentMediaAsset" WHERE id = $1`, [mediaId]); await q(`DELETE FROM "FileAsset" WHERE id = $1`, [fileId]); }
  });

  // ── ข้อสอบรอบแก้ r1 (แดงบน build @a2ba9c010) ──
  /** ทุก 0.3 วิ: กล่องไหนอยู่บนจอ */
  const watch = async (p: PPage, sel: string, n: number) => { const out: boolean[] = []; for (let i = 0; i < n; i++) { await nap(300); out.push(await has(p, sel)); } return out; };
  await st("G-5", "[browser] R1 กล่องรหัสลับไม่หายเอง: (ก) ปิดฮุค → โหลดซ้ำหน่วง 3 วิ + ถังเต็ม → กดเพิ่มทันที ⇒ ไม่มีฮุคที่สร้างแล้วแต่ไม่เห็นรหัส (ข) กล่องเปิดอยู่แล้วหน้าโหลดซ้ำล้ม/ถูกถอดจริง ⇒ กล่อง+รหัสเดิมอยู่ครบ ปิดเองได้ ค่าถูกล้าง — ทั้งคีย์และรหัสลับ", async () => {
    needBase(); await wipe(); await wipeKeys(); await mk("own", dest("/ok")); const p = await open(390, "th", "own", true); const why: string[] = [];
    try {
      await go(p, DEV(SA), true); await p.type("#agent-wh-url", dest("/new")); await fillRead(); let n = 0; NET.before = async (m, h) => { if (isRsc(m, h)) { n++; await nap(3000); } };
      await press(p, T("agent-wh-off")); await until(async () => n > 0, "โหลดซ้ำเริ่ม"); await p.evaluate(`document.querySelector('${T("agent-wh-create")}').click()`);
      await watch(p, SEC, 20); const made = (await nHooks(accX)) - 1; if ((made > 0) !== (await has(p, SEC))) why.push(`(ก) สร้าง ${made} แต่กล่อง=${await has(p, SEC)}`);
    } finally { netReset(); await p.close(); }
    for (const [sel, make, form] of [[SEC, (x: PPage) => uiHook(x, dest("/b")), "agent-wh-form"], [KEY, (x: PPage) => uiKey(x, "qc b"), "agent-dev-form"]] as const) {
      await wipe(); await beforeEach(); const b = await open(390, "th", "own", true);
      try {
        await go(b, DEV(SA), true); const v = await make(b); await fillRead(); await b.evaluate("void window.next.router.refresh()"); await until(async () => !(await has(b, T(form))), "ตัวบวก: หน้าข้างหลังถูกถอดจริง"); await nap(1000);
        if ((await tx(b, sel)) !== v) { why.push(`(ข) ${form}: กล่องหายเมื่อหน้าถูกถอด`); continue; }
        await b.screenshot({ path: join(SHOTS, `r1-survive-${form}-390.png`) }); await beforeEach(); await press(b, `${sel} ~ [data-testid$="-close"]`); await until(async () => !(await has(b, sel)), "ปิด"); await until(() => has(b, T(form)), "ปิดแล้วหน้าโหลดกลับ"); ok(!(await html(b)).includes(v.slice(9)), "ค่าไม่ถูกล้าง"); eq(await at(b), DEV(SA), "หน้า");
      } finally { await b.close(); }
    }
    eq(why, [], "กล่อง"); await wipeKeys();
  });
  await st("G-6", "[browser] R2 ข้ามส่วน: ปิดฮุค (ผลช้า 1.2 วิ) แล้วกดสร้างคีย์ก่อนผลกลับ + ถังอ่านเต็ม ⇒ ทุกคีย์ที่ถูกสร้างต้องยังเห็นบนกล่อง · ระหว่างงานฮุคปุ่มสร้างคีย์ปิด · เสร็จแล้วปุ่มกลับมา (ตัวบวก ถังว่าง)", async () => {
    needBase();
    for (const full of [true, false]) {
      await wipe(); await wipeKeys(); await beforeEach(); await mk("own", dest("/ok")); const p = await open(390, "th", "own", true);
      try {
        await go(p, DEV(SA), true); await p.type("#agent-dev-name", "qc race"); if (full) await fillRead(); NET.before = async (m, h) => { if (m === "POST" && h["next-action"]) await nap(1200); };
        await press(p, T("agent-wh-off")); await nap(200); await p.evaluate(`document.querySelector('${T("agent-dev-create")}').click()`); await watch(p, KEY, 18);
        if (full) eq((await nKeys()) > 0, await has(p, KEY), "คีย์ถูกสร้าง = เห็นกล่อง"); else { eq(await nKeys(), 0, "ตัวล็อก: สร้างคีย์ระหว่างงานฮุคได้"); eq(await p.evaluate(`document.querySelector('${T("agent-dev-create")}').disabled`), false, "ปุ่มไม่กลับมา"); }
      } finally { netReset(); await p.close(); }
    }
    await wipeKeys();
  });
  await st("G-7", "[browser] R3 กดสร้างคีย์+เพิ่มฮุคติดกัน ⇒ ไม่มีสองกล่องซ้อน · ความลับที่ถูกสร้างเห็นครบ · คิวของ host: เปิดสองกล่องพร้อมกัน ⇒ ทีละกล่อง ปิดอันแรกแล้วอันที่สองขึ้นครบ ทางออกยังถูกกัน ปิดหมดแล้วไม่ค้าง", async () => {
    needBase(); await wipe(); await wipeKeys(); const p = await open(390, "th", "own", true);
    try {
      await go(p, DEV(SA), true); await p.type("#agent-dev-name", "qc two"); await p.type("#agent-wh-url", dest("/two")); NET.before = async (m, h) => { if (m === "POST" && h["next-action"]) await nap(1000); };
      await p.evaluate(`(() => { document.querySelector('${T("agent-dev-create")}').click(); document.querySelector('${T("agent-wh-create")}').click(); })()`); let max = 0, shown = 0;
      for (let i = 0; i < 25; i++) { await nap(300); max = Math.max(max, Number(await p.evaluate(`document.querySelectorAll('${KEY}, ${SEC}').length`))); } eq(max, 1, "กล่องพร้อมกัน"); netReset();
      while (await has(p, `${KEY}, ${SEC}`)) { shown++; ok(shown < 4, "กล่องไม่หมด"); await press(p, '[data-testid$="-fresh-close"]'); await nap(1500); } eq(shown, (await nKeys()) + (await nHooks(accX)), "กล่องที่เห็น = ความลับที่สร้าง");
      // คิวของ host โดยตรง (ตัวล็อกทั้งหน้ากันไม่ให้จอปกติถึงกรณีนี้) — เรียก open() ที่ host ส่งลงมาผ่าน React
      const q2 = await p.evaluate(`(() => { const el = document.querySelector('main'); let f = el[Object.keys(el).find((k) => k.startsWith('__reactFiber$'))]; while (f && typeof f.memoizedProps?.value !== 'function') f = f.return; if (!f) return "ไม่พบ host"; window.__closed = []; for (const [i, n] of ['wh', 'dev'].entries()) f.memoizedProps.value({ title: 'qc กล่อง ' + (i + 1), value: 'qc-queued-' + (i + 1), failText: 'x', warn: 'x', keep: 'x', closeLabel: 'ปิด', leaveTitle: 'ออก?', leaveBody: 'x', testId: 'agent-' + n + '-fresh', rawTestId: 'agent-' + n + '-raw', onClose: () => window.__closed.push(i + 1) }); return ""; })()`); eq(q2, "", "host"); await nap(500);
      eq([await tx(p, SEC), await has(p, KEY)], ["qc-queued-1", false], "กล่องแรก"); await p.screenshot({ path: join(SHOTS, "r1-queue-1-390.png") }); await press(p, T("agent-wh-fresh-close")); await until(async () => (await tx(p, KEY)) === "qc-queued-2", "กล่องที่สอง"); ok(!(await has(p, SEC)), "กล่องแรกค้าง"); await p.screenshot({ path: join(SHOTS, "r1-queue-2-390.png") });
      await p.evaluate("history.back()"); await p.waitForSelector(T("agent-dev-leave")); eq([await tx(p, KEY), await at(p)], ["qc-queued-2", DEV(SA)], "กันย้อนกลับของกล่องที่สอง"); await press(p, T("agent-dev-leave-stay")); await press(p, T("agent-dev-fresh-close")); await until(async () => !(await has(p, KEY)), "ปิดหมด"); eq([await p.evaluate("window.__closed.join()"), await has(p, "[inert]"), await at(p)], ["1,2", false, DEV(SA)], "จบ");
    } finally { netReset(); await p.close(); await wipeKeys(); }
  });
  await st("G-8", "[browser] S2/S8 ย้อนหลายขั้น: go(-2) · back×3 รัว · go(-2) ซ้ำหลังอยู่ต่อ ⇒ กล่อง+รหัสอยู่ครบ ที่อยู่ยังเป็นหน้านักพัฒนา มีคำถาม · แล้วปิดปกติ ⇒ อยู่หน้าเดิม · ยืนยันออก ⇒ หน้าก่อนหน้า", async () => {
    needBase();
    for (const end of ["close", "leave"]) {
      await wipe(); const p = await open(390, "th", "own", true);
      try {
        await go(p, `/agent/${SA}/links`, true); await p.evaluate(`document.querySelectorAll('.tabs a')[0].click()`); await until(async () => (await at(p)) === `/agent/${SA}`, "สรุป"); await nap(800); await p.evaluate(`document.querySelector('.mb-only [data-testid="agent-dev-entry"]').click()`); await p.waitForSelector(T("agent-dev-form")); await nap(800);
        const s = await uiHook(p, dest("/go2"));
        for (const js of end === "close" ? ["history.go(-2)", "history.go(-2)"] : ["history.go(-2)", "history.back(); history.back(); history.back()", "history.go(-2)"]) { await p.evaluate(js); await nap(1500); eq([await tx(p, SEC), await at(p), await has(p, T("agent-dev-leave")), await has(p, T("agent-wh-form"))], [s, DEV(SA), true, true], js); await press(p, T("agent-dev-leave-stay")); await nap(300); }
        if (end === "close") { await press(p, T("agent-wh-fresh-close")); await until(() => has(p, T("agent-wh-hook")), "ปิดแล้วการ์ดขึ้น"); eq(await at(p), DEV(SA), "หน้าเดิม"); await p.evaluate("history.back()"); await until(async () => (await at(p)) === `/agent/${SA}` && (await has(p, ".mb-only")), "ย้อนกลับครั้งเดียว"); }
        else { await nap(300); await p.evaluate("history.back()"); await press(p, T("agent-dev-leave-go")); /* กดย้อนรัวอาจเลยไปถึง links ก่อนระบบใส่หน้ากลับ (รายการสรุปถูกตัด) ⇒ ยอมทั้งสองหน้า แต่เนื้อหาต้องตรงที่อยู่ */ await until(async () => { const a = await at(p); return a === `/agent/${SA}` ? has(p, ".mb-only") : a === `/agent/${SA}/links` && (await p.evaluate(`!!document.querySelector('a[href$="links?r=next"]')`)) === true; }, "หน้าก่อนหน้า (ที่อยู่ตรงเนื้อหา)"); ok(!(await html(p)).includes(s.slice(6)), "DOM"); }
      } finally { await p.close(); }
    }
  });

  // ═══════════════ T ═══════════════
  section("T", "ผลของปุ่มทดสอบ");
  const testOn = async (p: PPage) => { await press(p, T("agent-wh-test")); await until(() => has(p, T("agent-wh-test-result")), "ผล"); await until(() => has(p, T("agent-wh-log-row")), "แถว"); return tx(p, `${T("agent-wh-test-result")} .note > span:last-child`); };
  await st("T-1", "[browser] ต่อไม่ได้: พอร์ตปิด · ปลายทางตัดการเชื่อมต่อ · คำตอบเกิน 64 KB · ชื่อที่ไม่มีจริง ⇒ ทั้งการ์ด (ผล+แถว) ข้อความเดียวกันทุกตัวอักษร = CONNECT · ไม่มีรหัสดิบ/IP/พอร์ต/เวลาที่ใช้ · ไทย+อังกฤษ", async () => {
    needBase();
    for (const loc of LOCS) {
      const seen: string[] = [];
      for (const url of [dest("/ok", CLOSED_PORT), dest("/drop"), dest("/big"), `https://nx-${hex(4)}.invalid/x`]) {
        await wipe(); await beforeEach(); const { id } = await mk("own", url); const p = await open(390, loc, "own", true);
        try {
          await go(p, DEV(SA), true); const t0 = Date.now(); await press(p, T("agent-wh-test")); await until(() => has(p, T("agent-wh-test-result")), "ผล"); ok(Date.now() - t0 >= 2000, `เร็วกว่าพื้น 2 วิ (${Date.now() - t0} ms) — แยกสาเหตุจากเวลาได้`); await until(() => has(p, T("agent-wh-log-row")), "แถว"); const m = await tx(p, `${T("agent-wh-test-result")} .note > span:last-child`); const lg = (await tx(p, `${T("agent-wh-log-row")}`)).replace(/\d{1,2}:\d{2}/, "HH:MM");
          eq(String(R((await q(`SELECT "lastError" FROM "AgentWebhookDelivery" WHERE "webhookId" = $1`, [id]))[0]).lastError), "CONNECT", `ฐาน ${url}`); seen.push(`${m}|${lg}`);
          const card = (await tx(p, T("agent-wh-hook"))).split(url).join(""); ok(!/CONNECT|ECONN|ENOTFOUND|127\.0|EPIPE|[Ss]ocket|\d+ ?ms|\d(?:\.\d+)? ?วิ/.test(card), `มีรายละเอียด: ${card.slice(0, 200)}`);
          if (url.includes("/drop")) { await clip(p, T("agent-wh-hook"), `testfail-card-${loc}-390`); await widths(p, "testfail", loc); }
        } finally { await p.close(); }
      }
      eq([new Set(seen).size, seen[0]!.split("|")[0]], [1, devMsg(loc, "wh.e.CONNECT")], `ข้อความต่างกัน ${fmt(seen)}`);
    }
  });
  await st("T-2", "[browser] ตอบ 500 ⇒ บอกรหัส 500 · 302 ⇒ ส่งถึงแต่ย้ายที่อยู่ · ครบ 10 ครั้ง/ชม. ⇒ ข้อความเพดาน ไม่มีคำขอเพิ่ม · ฮุคที่ปิดอยู่ทดสอบได้", async () => {
    needBase(); await wipe(); const a = await mk("own", dest("/500")); const p = await open(390, "th", "own", true);
    try {
      await go(p, DEV(SA), true); eq(await testOn(p), devMsg("th", "wh.e.HTTP").replace("{code}", "500"), "500"); ok((await tx(p, T("agent-wh-log-row"))).includes(devMsg("th", "wh.ds.DEAD")), "แถวทดสอบที่ล้ม = ไม่สำเร็จ (ไม่ใช่จะลองใหม่)");
      ok((await q(`UPDATE "ChatRateBucket" SET count = 10 WHERE key = $1 RETURNING key`, [`agency:webhook:test:${tA}:${accX}`])).length === 1, "ถังทดสอบ"); const n = HITS.length;
      await press(p, T("agent-wh-test")); const re = new RegExp(`^${devMsg("th", "wh.err.TEST_LIMIT").replace(/[.*+?^$()[\]\\|]/g, "\\$&").replace("{n}", "\\d+")}$`);
      await until(async () => re.test(await tx(p, `${T("agent-wh-test-result")} .note > span:last-child`)), "ข้อความเพดาน"); eq(HITS.length, n, "คำขอเพิ่ม"); await inspect(p, "test-limit-th-390", "th");
      await beforeEach(); await wipe(); await mk("own", dest("/302")); await q(`UPDATE "AgentWebhook" SET active = false WHERE "agentAccountId" = $1`, [accX]); await go(p, DEV(SA), true); eq([await testOn(p), await p.evaluate(`document.querySelector('${T("agent-wh-test-result")}').dataset.ok`)], [devMsg("th", "wh.e.REDIRECT"), "1"], "302 (ฮุคปิดอยู่)"); void a;
    } finally { await p.close(); }
  });
  await st("T-3", "[browser] ตารางการส่ง: PENDING/OK/FAILED/DEAD + ทุกรหัส ⇒ ข้อความตามตาราง · รหัสที่ไม่รู้จัก/ชนิดที่ไม่รู้จัก ⇒ ข้อความกลาง ไม่โชว์ดิบ · ไม่เกิน 20 แถว · ไทย+อังกฤษ 390/1024/1440", async () => {
    needBase(); await wipe(); const { id } = await mk("own", dest("/ok"));
    const rowsIn: [string, string, number, string | null, number | null][] = [["trips.booking.confirmed", "OK", 1, null, 200], ["trips.booking.changed", "PENDING", 0, null, null], ["trips.booking.cancelled", "FAILED", 2, "HTTP_503", 503], ["trips.booking.expired", "DEAD", 5, "TIMEOUT", null], ["agency.request.decided", "DEAD", 0, "CLOSED", null], ["agency.request.expired", "DEAD", 0, "EVENT_GONE", null], ["qc.unknown.type", "FAILED", 1, "connect ECONNREFUSED 10.0.0.5:5432", null], ...Array.from({ length: 18 }, (): [string, string, number, null, number] => ["trips.booking.travelled", "OK", 1, null, 200])];
    for (const [i, r] of rowsIn.entries()) await ins("AgentWebhookDelivery", { id: rid("dl"), tenantId: tA, webhookId: id, eventId: rid("ev"), eventType: r[0], status: r[1], attempts: r[2], lastError: r[3], responseCode: r[4], createdAt: new Date(Date.now() - i * 60_000), updatedAt: new Date(Date.now() - i * 60_000) });
    for (const loc of LOCS) {
      const p = await open(390, loc, "own", true);
      try {
        await go(p, DEV(SA), true); await press(p, T("agent-wh-log-open")); await until(() => has(p, T("agent-wh-log-row")), "แถว");
        const got = JSON.parse(String(await p.evaluate(`JSON.stringify([...document.querySelectorAll('${T("agent-wh-log-row")}')].map((e) => e.textContent))`))) as string[]; eq(got.length, 20, "จำนวนแถว");
        const m = (k: string) => devMsg(loc, `wh.${k}`);
        const want = [["ds.OK"], ["ds.PENDING"], ["ds.FAILED"], ["ds.DEAD", "e.TIMEOUT"], ["e.CLOSED"], ["e.EVENT_GONE"], ["ev.other", "e.OTHER"]];
        want.forEach((ks, i) => ks.forEach((k) => ok(got[i]!.includes(m(k)), `แถว ${i} ขาด ${k}: ${got[i]}`))); ok(got[2]!.includes(m("e.HTTP").replace("{code}", "503")), "503");
        ok(!/ECONN|10\.0\.0\.5|qc\.unknown|HTTP_|EVENT_GONE|TIMEOUT|CLOSED/.test(got.join(" ")), "รหัสดิบหลุด"); await widths(p, "log", loc);
      } finally { await p.close(); }
    }
  });

  await st("T-4", "[browser] ผลล้มระดับพอร์ทัล (UNAVAILABLE · WRONG_HOST) ทั้งส่วน webhook และคีย์ ⇒ จอบอกเหตุ ไม่เงียบ · ไทย+อังกฤษ (ภาพ)", async () => {
    needBase(); await wipe(); await mk("own", dest("/ok"));
    for (const loc of LOCS) for (const [code, title] of [["UNAVAILABLE", "unavailableTitle"], ["WRONG_HOST", "wrongHostTitle"]] as const) for (const sec of ["wh", "dev"]) {
      const p = await open(390, loc, "own", true);
      try {
        await go(p, DEV(SA), true); NET.failCode = code; /* Origin ต่างจริงถูก Next ตอบ 500 ก่อนถึงตัวห่อ ⇒ แทนผล action */ if (sec === "dev") await p.type("#agent-dev-name", "zz"); await press(p, T(sec === "wh" ? "agent-wh-test" : "agent-dev-create"));
        const want = String(R(R(JSON.parse(read(`src/messages/${loc}/agent.json`))).state)[title]); ok(want, title); await until(async () => String(await p.evaluate("document.querySelector('main').innerText")).includes(want), `${code} ${sec} ${loc}`, 8000);
        await p.evaluate(`[...document.querySelectorAll("main h1, main h2")].find((e) => e.textContent.trim() === ${JSON.stringify(want)})?.scrollIntoView({ block: "center" })`); await inspect(p, `r1-${code.toLowerCase()}-${sec}-${loc}-390`, loc, false);
      } finally { netReset(); await p.close(); }
    }
  });

  // ═══════════════ E ═══════════════
  section("E", "แก้ · เปิด/ปิด · ลบ");
  await st("E-1", "[browser] ฮุคที่ระบบปิด: ป้าย + เหตุ ≠ ปิดเอง · กดเปิด ⇒ ฐานล้าง failCount/disabledAt + ป้ายใช้งาน · ภาพ 390/1024/1440 th+en", async () => {
    needBase(); await wipe(); const { id } = await mk("own", dest("/ok")); const sys = () => q(`UPDATE "AgentWebhook" SET active = false, "failCount" = 3, "disabledAt" = now() WHERE id = $1`, [id]); await sys();
    for (const loc of LOCS) { const p = await open(390, loc, "own", true); try { await go(p, DEV(SA), true); const c = await tx(p, T("agent-wh-hook")); ok(c.includes(devMsg(loc, "wh.st.SYSTEM")) && c.includes(devMsg(loc, "wh.sysTitle")), "ป้าย"); if (loc === "th") await clip(p, T("agent-wh-hook"), "sysoff-card-th-390"); await widths(p, "sysoff", loc); } finally { await p.close(); } }
    const p = await open(390, "th", "own", true);
    try {
      await go(p, DEV(SA), true); await press(p, T("agent-wh-on")); await until(async () => (await row(id)).active === true, "ฐาน"); const r = await row(id); eq([r.failCount, r.disabledAt], [0, null], "ล้าง");
      const status = async () => String(await p.evaluate(`document.querySelector('${T("agent-wh-hook")}')?.dataset.status`));
      await afterRefresh(p, async () => (await status()) === "ACTIVE", "ป้ายใช้งาน");
      await press(p, T("agent-wh-off")); await until(async () => (await row(id)).active === false, "ปิดเอง"); await afterRefresh(p, async () => (await status()) === "OFF", "ป้ายปิดเอง"); ok(!(await tx(p, T("agent-wh-hook"))).includes(devMsg("th", "wh.sysTitle")), "ปิดเองไม่ใช่ระบบปิด"); await inspect(p, "off-th-390", "th");
      await q(`UPDATE "AgentWebhook" SET "failCount" = 2 WHERE id = $1`, [id]); const fails = devMsg("th", "wh.fails").replace("{n}", "2"); await go(p, DEV(SA), true); ok(!(await tx(p, T("agent-wh-hook"))).includes(fails), "ฮุคที่ปิดเองยังขึ้น 'ครบ 3 ระบบจะปิดให้'"); await q(`UPDATE "AgentWebhook" SET active = true WHERE id = $1`, [id]); await go(p, DEV(SA), true); ok((await tx(p, T("agent-wh-hook"))).includes(fails), "ตัวบวก: ฮุคใช้งาน");
    } finally { await p.close(); }
  });
  await st("E-2", "[browser] แก้เหตุการณ์: เอาออกหมด ⇒ บันทึกไม่ได้ · เหลือ 1 ⇒ ฐาน+การ์ดตรง · ลบ: ยกเลิกได้ · ยืนยัน ⇒ แถว+ประวัติหาย จอว่าง (ภาพ)", async () => {
    needBase(); await wipe(); const { id } = await mk("own", dest("/ok")); await ins("AgentWebhookDelivery", { id: rid("dl"), tenantId: tA, webhookId: id, eventId: rid("ev"), eventType: EVENTS[0], status: "OK", attempts: 1 });
    const p = await open(390, "th", "own", true);
    try {
      await go(p, DEV(SA), true); await press(p, T("agent-wh-edit")); await p.evaluate(`document.querySelector('${T("agent-wh-hook")} fieldset .btn').click()`); await nap(200); eq(await p.evaluate(`document.querySelector('${T("agent-wh-save")}').disabled`), true, "ว่างบันทึกได้");
      await p.evaluate(`document.querySelector('${T("agent-wh-hook")} input[value="trips.booking.cancelled"]').click()`); await nap(200); await inspect(p, "edit-th-390", "th"); await press(p, T("agent-wh-save"));
      await until(async () => isDeepStrictEqual((await row(id)).events, ["trips.booking.cancelled"]), "ฐานเหตุการณ์"); await afterRefresh(p, async () => (await tx(p, T("agent-wh-events"))) === devMsg("th", "wh.ev.trips_booking_cancelled"), "การ์ดเหตุการณ์");
      await press(p, T("agent-wh-delete")); await p.waitForSelector(T("agent-wh-delete-confirm")); await inspect(p, "delete-th-390", "th", false); await p.evaluate(`document.querySelector('.dlg .gh').click()`); await nap(300); eq(await nHooks(accX), 1, "ยกเลิก");
      await press(p, T("agent-wh-delete")); await press(p, T("agent-wh-delete-confirm")); await until(async () => (await nHooks(accX)) === 0, "ลบ"); eq((await q(`SELECT 1 FROM "AgentWebhookDelivery" WHERE "webhookId" = $1`, [id])).length, 0, "ประวัติ"); await afterRefresh(p, () => has(p, T("agent-wh-empty")), "จอว่าง");
    } finally { await p.close(); }
  });

  // ═══════════════ P ═══════════════
  section("P", "สิทธิ์ · แยกบัญชี/ร้าน (หน้า + ยิง action ตรง)");
  const ACTS = (shop: string, id: string): [string, Rec][] => [["Update", { shop, id, active: false }], ["Delete", { shop, id }], ["Test", { shop, id }], ["Deliveries", { shop, id }]];
  await st("P-1", "SALES/ACCOUNTING: หน้า 404 · ไม่มีทางเข้า · 5 action ⇒ FORBIDDEN ฐานไม่เปลี่ยน ไม่มีคำขอออก · ADMIN (ตัวบวก) เปิดหน้าได้ อ่านการส่งได้ · ไม่ล็อกอิน action ⇒ ไม่ ok", async () => {
    needBase(); await wipe(); const h = await mk("own", dest("/ok")); const before = await row(h.id);
    for (const tag of ["sal", "acct"]) {
      eq((await page(DEV(SA), tag)).status, 404, `${tag} หน้า`); ok(!(await page(`/agent/${SA}`, tag)).body.includes("/developers"), `${tag} ทางเข้า`);
      for (const [n, i] of [["Create", { shop: SA, url: dest("/ok"), events: EVENTS, formKey: fk() }] as [string, Rec], ...ACTS(SA, h.id)]) { const r = await action(`agentPortalWebhook${n}Action`, tag, i, { base: LIVE }); eq([r.ok, r.code, Object.keys(r).sort()], [false, "FORBIDDEN", ["code", "ok"]], `${tag} ${n}`); }
    }
    eq([await row(h.id), await nHooks(accX), HITS.length], [before, 1, 0], "ฐาน/คำขอ");
    const m = String(R((await q(`SELECT id FROM "AgentAccountMember" WHERE "agentAccountId" = $1 AND role = 'SALES'`, [accX]))[0]).id); await q(`UPDATE "AgentAccountMember" SET role = 'ADMIN' WHERE id = $1`, [m]);
    try { const r = await page(DEV(SA), "sal"); ok(r.status === 200 && r.body.includes(T("agent-wh-form").slice(1, -1)), "ADMIN หน้า"); eq((await action("agentPortalWebhookDeliveriesAction", "sal", { shop: SA, id: h.id })).ok, true, "ADMIN อ่าน"); } finally { await q(`UPDATE "AgentAccountMember" SET role = 'SALES' WHERE id = $1`, [m]); }
    const an = await http("POST", DEV(SA), { origin: appOrigin(), "next-action": actionId("agentPortalWebhookDeleteAction"), "content-type": "text/plain;charset=UTF-8", accept: "text/x-component" }, JSON.stringify([{ shop: SA, id: h.id }])); ok(!/"ok":true/.test(an.body) && (await nHooks(accX)) === 1, "ไม่ล็อกอิน");
  });
  await st("P-2", "เอเจนซี่ Y / X ที่ร้าน B ยิงด้วย id ฮุคของ X ร้าน A ⇒ NOT_FOUND ทุก action ฐานไม่เปลี่ยน · หน้า Y ไม่เห็น URL ของ X (ตัวบวก X เห็น) · ช่องเกิน (agentAccountId/tenantId/role/url ตอนแก้) ถูกทิ้ง · อินพุตผิดรูป ⇒ VALIDATION", async () => {
    needBase(); await wipe(); const h = await mk("own", dest("/ok")); await both(accB, true, true, tB);
    try {
      const before = await row(h.id);
      for (const [n, i] of ACTS(SA, h.id)) { const r = await action(`agentPortalWebhook${n}Action`, "y", i); eq([r.ok, r.code], [false, "NOT_FOUND"], `Y ${n}`); }
      for (const [n, i] of ACTS(SB, h.id)) { const r = await action(`agentPortalWebhook${n}Action`, "own", i, { shop: SB }); eq([r.ok, r.code], [false, "NOT_FOUND"], `ร้าน B ${n}`); }
      eq(await row(h.id), before, "ฐาน"); ok(!(await page(DEV(SA), "y")).body.includes(h.url) && !(await page(DEV(SB), "own")).body.includes(h.url), "เห็นของ X"); ok((await page(DEV(SA), "own")).body.includes(h.url), "ตัวบวก");
      const c = await action("agentPortalWebhookCreateAction", "own", { shop: SA, url: dest("/x"), events: [EVENTS[0]], formKey: fk(), agentAccountId: accY, tenantId: tB, role: "OWNER", active: false }, { base: LIVE }); eq([c.ok, Object.keys(c).sort(), await nHooks(accX), await nHooks(accY)], [true, ["ok", "secret"], 2, 0], "ช่องเกิน");
      eq((await action("agentPortalWebhookUpdateAction", "own", { shop: SA, id: h.id, events: [EVENTS[1]], url: "https://evil.example/", failCount: 9 })).ok, true, "แก้"); const r = await row(h.id); eq([r.url, r.failCount, r.events], [h.url, 0, [EVENTS[1]]], "แก้เฉพาะที่อนุญาต");
      for (const bad0 of [{ shop: SA, id: h.id }, { shop: SA, id: h.id, active: false, events: [] }, { shop: SA, id: h.id, events: ["agency.webhook.test"] }, { shop: "../x", id: h.id, active: false }]) { const v = await action("agentPortalWebhookUpdateAction", "own", bad0); eq([v.ok, v.code], [false, "VALIDATION"], `ผิดรูป ${fmt(bad0)}`); } eq((await row(h.id)).active, true, "ไม่ถูกปิดจากอินพุตผิด");
    } finally { await both(accB, false, false, tB); }
  });

  // ═══════════════ S ═══════════════
  section("S", "สวิตช์");
  await st("S-1", "[http+browser] API เปิด/webhook ปิด · กลับกัน · ปิดทั้งคู่ ⇒ หน้า/ทางเข้า/ส่วนในหน้าตรง · webhook ปิด: สร้าง/เปิด/ทดสอบ ⇒ WEBHOOK_DISABLED แต่ปิด/ลบได้ · API ปิด: สร้างคีย์ ⇒ API_DISABLED · ภาพ", async () => {
    needBase(); await wipe(); const h = await mk("y", dest("/ok"));
    try {
      const view = async () => { const d = await page(DEV(SA), "y"), hm = await page(`/agent/${SA}`, "y"); return [d.status, d.body.includes('data-testid="agent-dev-form"'), d.body.includes('data-testid="agent-dev-guide"'), d.body.includes('data-testid="agent-wh-form"'), d.body.includes('data-testid="agent-wh-guide"'), hm.body.includes(`href="${DEV(SA)}"`)]; };
      eq(await view(), [200, true, true, true, true, true], "เปิดทั้งคู่");
      await both(accY, true, false); eq(await view(), [200, true, true, false, false, true], "API อย่างเดียว"); ok(!(await page(DEV(SA), "y")).body.includes(h.url), "ฮุคเดิมยังโชว์");
      const c = await action("agentPortalWebhookCreateAction", "y", { shop: SA, url: dest("/x"), events: EVENTS, formKey: fk() }); eq([c.code, c.reason], ["FORBIDDEN", "WEBHOOK_DISABLED"], "สร้าง");
      const t = await action("agentPortalWebhookTestAction", "y", { shop: SA, id: h.id }, { base: LIVE }); eq([t.reason, HITS.length], ["WEBHOOK_DISABLED", 0], "ทดสอบ");
      eq((await action("agentPortalWebhookUpdateAction", "y", { shop: SA, id: h.id, active: false })).ok, true, "ปิด"); eq((await action("agentPortalWebhookUpdateAction", "y", { shop: SA, id: h.id, active: true })).reason, "WEBHOOK_DISABLED", "เปิดใหม่");
      const p0 = await open(390, "th", "y"); try { await go(p0, DEV(SA)); await inspect(p0, "apionly-th-390", "th"); } finally { await p0.close(); }
      await both(accY, false, true); eq(await view(), [200, false, false, true, true, true], "webhook อย่างเดียว"); eq((await action("agentPortalApiKeyCreateAction", "y", { shop: SA, name: "x", ttlDays: 90, formKey: fk() })).reason, "API_DISABLED", "คีย์");
      for (const loc of LOCS) { const p = await open(390, loc, "y"); try { await go(p, DEV(SA)); await widths(p, "whonly", loc); await go(p, `/agent/${SA}`); ok(await p.evaluate(`[...document.querySelectorAll('a[href$="/developers"]')].filter((e) => e.getClientRects().length > 0).length === 1`), "ทางเข้าที่มองเห็น"); await inspect(p, `home-${loc}-390`, loc); await p.setViewport({ width: 1440, height: 900 }); await nap(250); await inspect(p, `home-${loc}-1440`, loc); } finally { await p.close(); } }
      await both(accY, false, false); eq(await view(), [404, false, false, false, false, false], "ปิดทั้งคู่"); eq((await action("agentPortalWebhookDeleteAction", "y", { shop: SA, id: h.id })).ok, true, "ลบได้แม้ปิด");
    } finally { await both(accY, true, true); }
  });

  // ═══════════════ K ═══════════════
  section("K", "ป้ายสถานะจริงของคีย์ API");
  await st("K-1", "[browser] ผู้สร้าง (ADMIN) ถูกลดบทบาท ⇒ ป้ายใช้ไม่ได้ + เหตุ + ยังเพิกถอนได้ + นับในเพดาน · หมดอายุ · เพิกถอน · ใช้งานได้ (ตัวบวก) · ภาพ 390/1024/1440 th+en", async () => {
    needBase(); await wipe(); await q(`DELETE FROM "AgentApiKey" WHERE "agentAccountId" = $1`, [accX]);
    const mem = String(R((await q(`SELECT id FROM "AgentAccountMember" WHERE "agentAccountId" = $1 AND role = 'SALES'`, [accX]))[0]).id), role = (r: string) => q(`UPDATE "AgentAccountMember" SET role = $2 WHERE id = $1`, [mem, r]);
    const make = async (tag: string, name: string) => { const r = R(await (AU.portalCreateApiKey as AnyFn)(f.tok[tag], { shopSlug: SA, name, formKey: fk() })); ok(r.ok === true, `คีย์ ${name}`); secrets.push(String(r.rawKey)); return String(r.id); };
    await role("ADMIN"); try { await make("sal", "qc by admin"); } finally { await role("SALES"); }
    await make("own", "qc live"); const old = await make("own", "qc old"), rev = await make("own", "qc revoked"); await q(`UPDATE "AgentApiKey" SET "createdAt" = now() - interval '91 days', "expiresAt" = now() - interval '1 day' WHERE id = $1`, [old]); await q(`UPDATE "AgentApiKey" SET "revokedAt" = now() WHERE id = $1`, [rev]);
    for (const loc of LOCS) {
      const p = await open(390, loc, "own");
      try {
        await go(p, DEV(SA)); const got = JSON.parse(String(await p.evaluate(`JSON.stringify(Object.fromEntries([...document.querySelectorAll('${T("agent-dev-key")}')].map((e) => [e.getAttribute("aria-label"), [e.querySelector(".chip").textContent, e.querySelector('${T("agent-dev-why")}')?.textContent ?? "", !!e.querySelector('${T("agent-dev-revoke")}')]])))`))) as Rec;
        const s = (k: string) => devMsg(loc, `st.${k}`); eq(got, { "qc by admin": [s("CREATOR"), devMsg(loc, "whyCreator"), true], "qc live": [s("ACTIVE"), "", true], "qc old": [s("EXPIRED"), "", false], "qc revoked": [s("REVOKED"), "", false] }, "ป้าย"); ok((await tx(p, T("agent-dev-count"))).startsWith(devMsg(loc, "count").replace("{n}", "2").replace("{max}", "5")), "ตัวนับ"); if (loc === "th") await clip(p, `${T("agent-dev-key")}:has(${T("agent-dev-why")})`, "proto-key-th-390"); await widths(p, "keys", loc);
      } finally { await p.close(); }
    }
    await q(`DELETE FROM "AgentApiKey" WHERE "agentAccountId" = $1`, [accX]);
  });

  // ═══════════════ U ═══════════════
  section("U", "ปลายทางต้องห้าม · เพดาน");
  await st("U-1", "[browser · เซิร์ฟเวอร์ --base ไม่เปิดช่องภายใน] http · พอร์ต 8443 · 127.0.0.1 · 10.x · 169.254.169.254 · user:pass@ ⇒ ข้อความ URL (ไม่มีรหัสดิบ) ไม่มีแถว · ยิง action ตรง ⇒ VALIDATION URL · ไม่เลือกเหตุการณ์ ⇒ ข้อความ · ภาพ", async () => {
    needBase(); await wipe(); const urls = ["http://example.com/x", "https://example.com:8443/x", "https://127.0.0.1/x", "https://10.0.0.5/x", "https://169.254.169.254/latest", "https://u:p@example.com/x"];
    for (const loc of LOCS) {
      const p = await open(390, loc, "own");
      try {
        for (const u of loc === "th" ? urls : urls.slice(0, 2)) { await go(p, DEV(SA)); await p.type("#agent-wh-url", u); await press(p, T("agent-wh-create")); await p.waitForSelector(T("agent-wh-error"), { timeout: 30_000 }); eq(await tx(p, T("agent-wh-error")), devMsg(loc, "wh.err.URL"), u); }
        await inspect(p, `badurl-${loc}-390`, loc); await go(p, DEV(SA)); await p.type("#agent-wh-url", "https://example.com/x"); await p.evaluate(`document.querySelector('${T("agent-wh-form")} fieldset .btn').click()`); await press(p, T("agent-wh-create")); await p.waitForSelector(T("agent-wh-error")); eq(await tx(p, T("agent-wh-error")), devMsg(loc, "wh.err.EVENTS"), "เหตุการณ์");
      } finally { await p.close(); }
    }
    for (const u of urls) { const r = await action("agentPortalWebhookCreateAction", "own", { shop: SA, url: u, events: EVENTS, formKey: fk() }); eq([r.ok, r.code, r.reason], [false, "VALIDATION", "URL"], u); } eq(await nHooks(accX), 0, "แถว");
  });
  await st("U-3", "[browser] วาง URL 620 ตัว ⇒ ช่องไม่ตัดเงียบ · ข้อความ URL (บอกเพดาน 500) · 0 แถว · URL 500 ตัวพอดี ⇒ บันทึกครบทุกตัว (ตัวบวก) · ไม่ล้น · ไทย+อังกฤษ", async () => {
    needBase();
    for (const loc of LOCS) {
      await wipe(); const p = await open(390, loc, "own", true);
      const paste = async (u: string) => { await p.evaluate(`(() => { const e = document.querySelector('#agent-wh-url'); e.focus(); e.select(); })()`); const c = R(await (p.createCDPSession as unknown as () => Promise<unknown>).call(p)); await (c.send as AnyFn).call(c, "Input.insertText", { text: u }); return String(await p.evaluate(`document.querySelector('#agent-wh-url').value`)); };
      try {
        await go(p, DEV(SA), true); const base = dest("/"), long = base + "a".repeat(620 - base.length), max = base + "b".repeat(500 - base.length);
        eq((await paste(long)).length, 620, "ช่องตัดเงียบ"); await press(p, T("agent-wh-create")); await p.waitForSelector(T("agent-wh-error")); const m = await tx(p, T("agent-wh-error")); eq([m, /500/.test(m), await nHooks(accX)], [devMsg(loc, "wh.err.URL"), true, 0], "620"); await inspect(p, `r1-longurl-${loc}-390`, loc);
        eq(await paste(max), max, "500"); await press(p, T("agent-wh-create")); await p.waitForSelector(SEC); secrets.push(await tx(p, SEC)); eq(R((await q(`SELECT url FROM "AgentWebhook" WHERE "agentAccountId" = $1`, [accX]))[0]).url, max, "บันทึก 500"); await press(p, T("agent-wh-fresh-close")); await until(() => has(p, T("agent-wh-hook")), "การ์ด"); await inspect(p, `r1-longurl-card-${loc}-390`, loc);
      } finally { await p.close(); }
    }
  });
  await st("U-2", "[browser] 2 ฮุค (ภาพรายการ) → 3 ฮุค ⇒ ป้ายครบ + ฟอร์มปิด · หน้าเก่าที่ยังเปิดอยู่กดสร้าง ⇒ ข้อความครบ · action ⇒ HOOK_LIMIT ไม่มีแถว · formKey ซ้ำ ⇒ ไม่มีรหัสลับ", async () => {
    needBase(); await wipe(); const key = fk(), u = dest("/ok");
    const a = await action("agentPortalWebhookCreateAction", "own", { shop: SA, url: u, events: EVENTS, formKey: key }, { base: LIVE }), b = await action("agentPortalWebhookCreateAction", "own", { shop: SA, url: u, events: EVENTS, formKey: key }, { base: LIVE }); eq([typeof a.secret, b, await nHooks(accX)], ["string", { ok: true, replayed: true }, 1], "formKey ซ้ำ");
    await mk("own", dest("/api/shark/webhook-receiver/v2/bookings?source=portal"), EVENTS.slice(0, 3)); await q(`UPDATE "AgentWebhook" SET "lastDeliveredAt" = now(), "failCount" = 1 WHERE "agentAccountId" = $1 AND array_length(events, 1) = 3`, [accX]);
    for (const loc of LOCS) { const p = await open(390, loc, "own"); try { await go(p, DEV(SA)); eq(Number(await p.evaluate(`document.querySelectorAll('${T("agent-wh-hook")}').length`)), 2, "การ์ด"); await widths(p, "items", loc); if (loc === "th") { await clip(p, T("agent-wh-guide"), "guide-card-th-390"); await clip(p, T("agent-dev-guide"), "proto-guide-th-390"); } } finally { await p.close(); } }
    const p = await open(390, "th", "own", true);
    try {
      await go(p, DEV(SA), true); await mk("own", dest("/third")); await p.type("#agent-wh-url", dest("/fourth")); await press(p, T("agent-wh-create")); await p.waitForSelector(T("agent-wh-error")); eq(await tx(p, T("agent-wh-error")), devMsg("th", "wh.full").replace("{max}", "3"), "หน้าเก่า");
      await go(p, DEV(SA), true); eq([await p.evaluate(`document.querySelector('${T("agent-wh-create")}').disabled`), await tx(p, T("agent-wh-count"))], [true, devMsg("th", "wh.count").replace("{n}", "3").replace("{max}", "3")], "ครบ"); await inspect(p, "full-th-390", "th");
    } finally { await p.close(); }
    const o = await action("agentPortalWebhookCreateAction", "own", { shop: SA, url: dest("/x"), events: EVENTS, formKey: fk() }, { base: LIVE }); eq([o.code, o.reason, await nHooks(accX)], ["BAD_STATE", "HOOK_LIMIT", 3], "เกินเพดาน");
  });

  // ═══════════════ V ═══════════════
  section("V", "คู่มือ · ภาพ · รั่ว");
  await st("V-1", "[http] คู่มือครบทุกข้อ ไทย/อังกฤษ: ลายเซ็น 4 หัว · กันซ้ำ Event-Id · ค่า ณ เวลาส่ง · 2 วิ/72 ชม. · 5 ครั้ง 82 นาที · ปิดเมื่อล้ม 3 · 443 · Liveaboard/ลิงก์ขาย · ฮุคเป็นของบัญชี · คำเตือน agentRef", async () => {
    needBase();
    for (const loc of LOCS) {
      const g = R(R(R(msgs(loc).dev).wh).g), b = (await page(DEV(SA), "own", loc)).body.replace(/&#x27;/g, "'"); for (const [k, v] of Object.entries(g)) ok(b.includes(String(v)), `${loc} ขาด g.${k}`); ok(b.includes(devMsg(loc, "wh.owner")), "CQ1");
      for (const h of ["X-Shark-Signature-V2", "X-Shark-Timestamp", "X-Shark-Event", "X-Shark-Event-Id"]) ok(b.includes(`<li>${h}</li>`), h);
      for (const [k, re] of [["dup", /X-Shark-Event-Id/], ["fast", /2xx.*2 .*72/], ["retry", /5 .*82/], ["off", /3/], ["port", /443/], ["skip", /Liveaboard/], ["test", /data.*holdExpiresAt/], ["pii", /agentRef/], ["body", /requestStatus/]] as const) ok(re.test(String(g[k])), `${loc} g.${k}: ${g[k]}`);
    }
  });
  await st("V-2", "ทุกภาพ: ไม่ล้น · อังกฤษไม่มีไทย · ไม่มีคีย์ข้อความหลุด · ไม่มี console/page error · ภาพคู่ ต้นแบบ|RENDER", async () => {
    needBase();
    { const p = await open(390, "th", "own"); try { for (const w of [390, 1440]) { await p.setViewport({ width: w, height: 900 }); await go(p, `/agent/${SA}/links`); await inspect(p, `proto-links-th-${w}`, "th"); } } finally { await p.close(); } }
    const pair = (name: string, a: string, b: string) => execFileSync("python3", ["-c", "import sys\nfrom PIL import Image\na,b=Image.open(sys.argv[1]).convert('RGB'),Image.open(sys.argv[2]).convert('RGB')\nh=max(a.height,b.height)\nc=Image.new('RGB',(a.width+b.width+24,h),(200,200,200))\nc.paste(a,(0,0));c.paste(b,(a.width+24,0))\nc.save(sys.argv[3])", join(SHOTS, `${a}.png`), join(SHOTS, `${b}.png`), join(SHOTS, `${name}.png`)]);
    pair("pair-items-390", "proto-links-th-390", "items-th-390"); pair("pair-items-1440", "proto-links-th-1440", "items-th-1440"); pair("pair-secret-390", "key-th-390", "secret-th-390"); pair("pair-leave-390", "leave-key-th-390", "leave-th-390");
    pair("pair-testfail-390", "keys-th-390", "testfail-th-390"); pair("pair-testfail-card-390", "proto-key-th-390", "testfail-card-th-390"); pair("pair-sysoff-390", "proto-key-th-390", "sysoff-card-th-390"); pair("pair-guide-390", "proto-guide-th-390", "guide-card-th-390");
    eq([...bad, ...errs], [], "ปัญหาที่พบ");
  });
  await st("V-3", "ความลับทุกตัวที่ชุดนี้เห็น (คีย์ + รหัสลับ) ไม่อยู่ใน AuditLog/OpsEvent/OutboxEvent/AgentWebhook/AgentWebhookDelivery ของร้าน", async () => {
    needBase(); ok(secrets.length >= 10, `จำนวน ${secrets.length}`);
    for (const t of ["AuditLog", "OpsEvent", "OutboxEvent", "AgentWebhook", "AgentWebhookDelivery"]) eq(Number(R((await q(`SELECT count(*)::int AS n FROM "${t}" x WHERE x."tenantId" = ANY($1::text[]) AND EXISTS (SELECT 1 FROM unnest($2::text[]) s WHERE strpos(row_to_json(x)::text, s) > 0)`, [[tA, tB], secrets.map((s) => s.slice(9))]))[0]).n), 0, t);
  });

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : 0;
} catch (e) {
  cks.push({ id: "FATAL", res: "FAIL", why: errMsg(e) }); console.log(`  ❌ FATAL ${errMsg(e)}`); exitCode = 1;
} finally {
  try { await (browser?.close as (() => Promise<void>) | undefined)?.call(browser); } catch { /* */ }
  try { proxy?.close(); sink?.close(); live?.kill("SIGTERM"); } catch { /* */ }
  if (tmp) rmSync(tmp, { recursive: true, force: true });
  try { if (PROFILE) rmSync(PROFILE, { recursive: true, force: true }); } catch { /* */ }
  try { if (pool && fx) await pool.query(`UPDATE "AgentApiKey" SET "revokedAt" = now() WHERE "tenantId" = ANY($1::text[]) AND "revokedAt" IS NULL`, [[fx.tA, fx.tB]]); } catch { /* */ }
  try { if (pool && fx) for (const t of ["AgentWebhookDelivery", "AgentWebhook"]) await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [[fx.tA, fx.tB]]); } catch { /* */ }
  if (fx) await dropPortalFixture().catch(() => undefined);
  await pool?.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groups: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groups[g] ?? "0/0").split("/").map(Number); groups[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS A2.4 c2 · จอ webhook ของเอเจนซี่ =====\nผ่าน ${by("PASS").length}/${cks.length} · พัง ${by("FAIL").length} · ข้าม ${by("SKIP").length}${BASE_URL ? "" : " (ไม่มี --base — ส่วนจอไม่นับ)"}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, base: BASE_URL || null, total: cks.length, passed: by("PASS").length, failed: by("FAIL"), skipped: by("SKIP"), groups })}`);
process.exit(exitCode);
