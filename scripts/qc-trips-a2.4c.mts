// QC — TRIPS A2.4 c (c1) · webhook ขาออกของเอเจนซี่: บริการฮุค · ตัวรับเหตุ · งานส่ง · SSRF · ลายเซ็น · กันซ้ำ/ลองซ้ำ · payload + หนี้ฝั่งบริการจากรอบ b-จอ
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนสร้าง) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม)
// ใบ: ledger/trips-briefs/A2.4.md §4 (ร่างผู้ตรวจใบ c) §5 · ผลตรวจใบ + คำถาม CQ1–CQ8: ledger/trips-briefs/A2.4c-review.md · OQ280
// กลุ่ม: PC ตัวควบคุม · S ซอร์ส/ทะเบียน/ค่าตั้ง · H บริการฮุค · N SSRF · E ตัวรับเหตุ · P payload · D งานส่ง · X หนี้จาก b-จอ (ฝั่งบริการ)
// ผล: ✅ ผ่าน · 🚧 ยังไม่สร้าง (นับเป็นไม่ผ่าน) · ❌ พัง · ข้อ [ชั่วคราว CQn] = ขึ้นกับคำตอบของผู้คุม (เขียนตามค่าแนะนำ)
// 🔴 ฐาน QC ใช้ร่วม: ไม่เรียก drainOutbox / runMinuteJobs — แทรกแถว OutboxEvent เอง (status DONE) แล้วส่งเข้า consumers[type] · งานส่งเรียกพร้อม tenantIds ของร้านชั่วคราว
// 🔴 ปลายทาง = เซิร์ฟเวอร์ https ในโปรเซส (ใบรับรองออกเองด้วย openssl) · ชื่อ *.a24c-qc.test แปลงด้วย dns ที่ครอบไว้ · เปิดช่อง WEBHOOK_ALLOW_PRIVATE=1 เฉพาะตอนที่ต้องส่งถึง
//    ตัวชี้ขาด SSRF = จำนวนการต่อ TCP ที่เซิร์ฟเวอร์ (ก่อน TLS) — ตัวส่งแบบใดก็จับได้
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a2.4c.mts
//
// ═══════════════ mutant ที่ตั้งใจจับ ═══════════════
//  M1 ไม่ส่ง transport:"pinned" (fetch ธรรมดาเมื่อ APP_ENV=development) → N-4 S-1     M2 ส่ง HTTP ในตัวรับเหตุ → E-1
//  M3 เก็บ e.message ใน lastError → N-5 D-3                                       M4 ไม่กรอง Liveaboard → E-6     M5 หาบัญชีจากลิงก์แล้วส่ง → E-5
//  M6 เชื่อ agentAccountId จาก payload → E-3 E-4                                   M7 ไม่จอง CAS ก่อนส่ง → D-5     M8 สร้าง Event-Id ใหม่ตอนส่งซ้ำ → D-2
//  M9 ส่ง payload ดิบ / เพิ่ม unitId เงิน → P-1                                    M10 status จากแถว ณ เวลาส่ง → P-3
//  M11 failCount ไม่รีเซ็ตเมื่อ OK / นับแถวที่ปิด → D-4 D-6                        M12 นับเพดานนอกล็อก → H-5       M13 secret ใน audit/ops/รายการ → H-2
//  (r1) ไม่มีตัวจับเวลาของตัวเองรอบตัวส่ง → D-17 (เดิม D-14 — เปลี่ยนหลัง OQ288) · ฮุคช้าแต่สำเร็จไม่ถูกพัก → D-15 · ไม่มีอายุสูงสุดของแถว → D-16 · ไม่ตรวจบัญชีซ้ำก่อนส่ง → D-13 · ไม่มีเวลาขั้นต่ำของ CONNECT → N-7
//  M14 ไม่มีกุญแจแล้วเผาครั้ง → D-8                                               M15 ไม่เคารพ signal/deadline → D-9 D-10     M16 แทน agent-notify → E-8
//
// ═══════════════ สัญญาย่อ ═══════════════
// SN-1 agent-auth: portalWebhooks · portalCreateWebhook · portalUpdateWebhook · portalDeleteWebhook · portalTestWebhook · portalWebhookDeliveries (token, { shopSlug, … })
// SN-2 @/lib/modules/agency: onAgentWebhookEvent(evt) · runAgentWebhookDeliveries({ now, signal, deadline, tenantIds, limit }) → { scanned, sent, failed, dead, skipped, more }
// SN-3 secret `whsec_`+43 · X-Shark-Signature-V2 = hmac-sha256(secret ทั้งสตริง, `${ts}.${body}`) hex · X-Shark-Signature = hmac(secret, body) · X-Shark-Timestamp วินาที · X-Shark-Event · X-Shark-Event-Id
// SN-4 lastError ∈ HTTP_nnn REDIRECT_nnn TIMEOUT CONNECT CLOSED EVENT_GONE (null เมื่อ OK ปกติ)
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { createHmac, randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { spawnSync } from "node:child_process";
import { createRequire, syncBuiltinESMExports } from "node:module";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { buildPortalFixture, dropPortalFixture, type PortalFixture } from "./qc-trips-a2.1b.mjs";

const LABEL = "qc-trips-a2.4c";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
process.env.APP_ENV = "development"; // สภาพที่ outboundFetch เลือก fetch ธรรมดาเอง — ผู้สร้างต้องบังคับ pinned
delete process.env.WEBHOOK_ALLOW_PRIVATE;
pg.defaults.parseInputDatesAsUTC = true;
(globalThis as unknown as Record<string, unknown>).AsyncLocalStorage ??= (await import("node:async_hooks")).AsyncLocalStorage;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => Promise<unknown>;
// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "NOTBUILT";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
const PROVISIONAL: string[] = [];
const INFO: string[] = [];
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x)) ?? String(v)).slice(0, 320); } catch { return String(v); } };
function ok(cond: unknown, why: string): asserts cond { if (!cond) throw new AssertFail(why); }
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const nb = (what: string): never => { throw new NotBuilt(what); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "🚧"} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
let beforeEach: () => Promise<void> = async () => undefined;
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  if (process.env.QC_ONLY && !process.env.QC_ONLY.split(",").includes(id)) return; // เครื่องมือพิสูจน์กัด (ไม่ตั้ง = รันครบ · JSON_SUMMARY บอก total)
  if (/\[ชั่วคราว/.test(name)) PROVISIONAL.push(id);
  try { await beforeEach(); await fn(); record(id, name, "PASS", ""); } catch (e) {
    if (e instanceof NotBuilt) record(id, name, "NOTBUILT", e.message);
    else record(id, name, "FAIL", e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`);
  } finally { closePriv(); }
};
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const A = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const hex = (n = 6) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `a24cqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const formKey = () => randomBytes(24).toString("base64url").replace(/[^A-Za-z0-9]/g, "x").slice(0, 22);
const num = (v: unknown): number => (typeof v === "bigint" ? Number(v) : typeof v === "number" ? v : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : NaN);
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 6 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => (await pool.query<T>(sql, params)).rows;
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
async function ins(table: string, vals: Rec): Promise<string> {
  let cs = colCache.get(table);
  if (!cs) { cs = await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [table]); colCache.set(table, cs); }
  if (!cs.length) throw new AssertFail(`ไม่มีตาราง ${table}`);
  const v: Rec = { ...vals }; const names = new Set(cs.map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of cs) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    v[c.column_name] = t === "text" ? `qc${hex(4)}` : ["integer", "bigint", "numeric", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`,
    keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}
/** ลอกแถวจริงแล้วแทนบางช่อง (ค่าที่เหลือ/CHECK ตรงของจริง) */
async function cloneRow(table: string, id: string, over: Rec): Promise<string> {
  const cols = (await q<{ c: string }>(`SELECT column_name AS c FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [table])).map((r) => r.c);
  const keys = Object.keys(over);
  await pool.query(`INSERT INTO "${table}" (${cols.map((c) => `"${c}"`).join(", ")}) SELECT ${cols.map((c) => (keys.includes(c) ? `$${keys.indexOf(c) + 2}` : `"${c}"`)).join(", ")} FROM "${table}" WHERE id = $1`, [id, ...keys.map((k) => over[k])]);
  return String(over.id);
}

// ═══════════════ เครือข่ายทดสอบ: dns ครอบ + เซิร์ฟเวอร์ https ═══════════════
const req = createRequire(import.meta.url);
const DOMAIN = "a24c-qc.test";
const PUBLIC_IP = "93.184.216.34";
/** ชื่อ → ลำดับ IP ที่ตอบ (ตัวสุดท้ายค้าง) · ไม่อยู่ในตาราง = ENOTFOUND */
const HOSTS = new Map<string, string[]>();
const DNSLOG: string[] = [];
const ours = (h: string) => h === DOMAIN || h.endsWith(`.${DOMAIN}`);
const answer = (h: string): string | null => { DNSLOG.push(h); const l = HOSTS.get(h); if (!l?.length) return null; return l.length > 1 ? l.shift()! : l[0]; };
const dnsM = req("node:dns") as Record<string, unknown> & { promises: Record<string, unknown> };
const realLookup = dnsM.lookup as (...a: unknown[]) => unknown, realPLookup = dnsM.promises.lookup as (...a: unknown[]) => Promise<unknown>;
dnsM.lookup = (host: string, o: unknown, cb?: unknown) => {
  const done = (typeof o === "function" ? o : cb) as (e: unknown, a?: unknown, f?: number) => void;
  if (!ours(String(host))) return typeof o === "function" ? realLookup(host, o) : realLookup(host, o, cb);
  const ip = answer(host); const fam = ip?.includes(":") ? 6 : 4;
  process.nextTick(() => (ip ? (R(o).all ? done(null, [{ address: ip, family: fam }]) : done(null, ip, fam)) : done(Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), { code: "ENOTFOUND" }))));
};
dnsM.promises.lookup = async (host: string, o: unknown) => {
  if (!ours(String(host))) return realPLookup(host, o);
  const ip = answer(host); if (!ip) throw Object.assign(new Error(`getaddrinfo ENOTFOUND ${host}`), { code: "ENOTFOUND" });
  const a = { address: ip, family: ip.includes(":") ? 6 : 4 }; return R(o).all ? [a] : a;
};
const certDir = mkdtempSync(join(tmpdir(), "a24c-cert-"));
const ssl = spawnSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-keyout", join(certDir, "k.pem"), "-out", join(certDir, "c.pem"), "-subj", `/CN=${DOMAIN}`, "-addext", `subjectAltName=DNS:*.${DOMAIN},DNS:${DOMAIN},IP:127.0.0.1`], { encoding: "utf8" });
if (ssl.status !== 0) { console.error(`🔴 ${LABEL}: openssl ${ssl.stderr}`); process.exit(3); }
const CERT = readFileSync(join(certDir, "c.pem"), "utf8"), KEY = readFileSync(join(certDir, "k.pem"), "utf8");
rmSync(certDir, { recursive: true, force: true });
// เชื่อใบรับรองทดสอบเฉพาะโฮสต์ของชุดนี้ (ไม่ปิดการตรวจ TLS ทั้งโปรเซส — ฐานใช้ TLS อยู่)
/** D-17: ตัดผู้ฟัง upgrade/close ที่ตัวส่งกลางใส่ (OQ288) ⇒ ปลายทาง 101 ทำให้ promise ของตัวส่งไม่จบจริง — เหลือตัวจับเวลาชั้นนอกของเอเจนซี่ชั้นเดียว */
let hangSender = false, hangMuted = 0;
const httpsM = req("node:https") as Record<string, unknown>;
const realRequest = httpsM.request as (...a: unknown[]) => unknown;
httpsM.request = (u: unknown, o: unknown, cb: unknown) => {
  const host = u instanceof URL ? u.hostname : typeof u === "string" ? new URL(u).hostname : String(R(u).hostname ?? R(u).host ?? "");
  if (!ours(host) || !asRec(o)) return realRequest(u, o, cb);
  const rq = realRequest(u, { ...R(o), ca: CERT }, cb) as { on: (ev: string, f: unknown) => unknown };
  if (hangSender) { const on = rq.on.bind(rq); rq.on = (ev, f) => (ev === "upgrade" || ev === "close" ? (hangMuted++, rq) : on(ev, f)); }
  return rq;
};
syncBuiltinESMExports();
type Hit = { path: string; host: string; method: string; headers: Record<string, string>; body: string; at: number };
const HITS: Hit[] = [];
let TCP = 0;
/** พฤติกรรมต่อโฮสต์: รหัสตอบ · หน่วง (ms) · หัว location */
const BEHAVE = new Map<string, { status?: number; delay?: number; location?: string; reply?: string }>();
const https = await import("node:https");
const server = https.createServer({ cert: CERT, key: KEY }, (rq, rs) => {
  const chunks: Buffer[] = [];
  rq.on("data", (c: Buffer) => chunks.push(c));
  rq.on("end", () => {
    const host = String(rq.headers.host ?? "").split(":")[0];
    HITS.push({ path: String(rq.url), host, method: String(rq.method), headers: Object.fromEntries(Object.entries(rq.headers).map(([k, v]) => [k, String(v)])), body: Buffer.concat(chunks).toString("utf8"), at: Date.now() });
    const bh = BEHAVE.get(host) ?? {};
    setTimeout(() => { rs.writeHead(bh.status ?? 200, bh.location ? { location: bh.location } : {}); rs.end(bh.reply ?? "ok"); }, bh.delay ?? 0).unref();
  });
  rq.on("error", () => undefined);
});
server.on("connection", (s) => { TCP++; s.on("error", () => undefined); });
server.on("tlsClientError", () => undefined);
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
const PORT = (server.address() as { port: number }).port;
const openPriv = () => { process.env.WEBHOOK_ALLOW_PRIVATE = "1"; };
function closePriv() { delete process.env.WEBHOOK_ALLOW_PRIVATE; }
const hitsOf = (host: string) => HITS.filter((h) => h.host === host);
const hookUrl = (host: string) => `https://${host}:${PORT}/in/${host.split(".")[0]}?k=QUERYSECRET${STAMP}`;

// ═══════════════ สแกน/รูปแบบ ═══════════════
const FORBID_KEY = /^(tenantId|agentAccountId|agentUserId|memberId|identityId|unitId|unitIds|departureId|bookingId|holdId|requestId|slotId|policySnapshot|priceTrace|cost\w*|\w*Satang|\w*Minor|lead\w*|passengers?|shopContact|booker\w*|phone|email|name|fullName|channel|recipient|options|decisionNote|partyId|payload|secret\w*)$/i;
function forbiddenIn(v: unknown, path = "", out: string[] = []): string[] {
  if (Array.isArray(v)) v.forEach((x, i) => forbiddenIn(x, `${path}[${i}]`, out));
  else if (v !== null && typeof v === "object") for (const [k, x] of Object.entries(v as Rec)) { if (FORBID_KEY.test(k)) out.push(`${path}.${k}`); forbiddenIn(x, `${path}.${k}`, out); }
  return out;
}
const BODY_KEYS = ["data", "id", "occurredAt", "shop", "type", "v"];
const DATA_KEYS = new Set(["bookingCode", "agentRef", "status", "travelDate", "productId", "pax", "holdExpiresAt", "requestStatus"]);
const ERR_RE = /^(HTTP_\d{3}|REDIRECT_\d{3}|TIMEOUT|CONNECT|CLOSED|EVENT_GONE)$/;
const SECRET_RE = /^whsec_[A-Za-z0-9_-]{43}$/;
const hmac = (s: string, m: string) => createHmac("sha256", s).update(m).digest("hex");
const TYPES = ["trips.booking.confirmed", "trips.booking.changed", "trips.booking.cancelled", "trips.booking.expired", "trips.booking.travelled", "trips.booking.cancel_choice_offered", "trips.hold.expired", "agency.request.decided", "agency.request.expired"];
const SVC_FILE = "src/lib/modules/agency/agent-webhooks.ts";
const SWITCH = "agency.webhook.enabled";

let fx: PortalFixture | null = null;
let exitCode = 1;
let tenants: string[] = [];
try {
  fx = await buildPortalFixture();
  const f = fx; const SA = f.SA, SB = f.SB, tA = f.tA, tB = f.tB, uA = f.uA, accX = f.acc.A, accXB = f.acc.B;
  tenants = [tA, tB];
  const AU = R(await import("@/lib/platform/agent-auth" as string));
  const AG = R(await import("@/lib/modules/agency" as string));
  const SET = R(await import("@/lib/core/settings" as string));
  const OC = R(await import("@/lib/outbox-consumers" as string));
  const T0 = new Date();
  beforeEach = async () => { await q(`DELETE FROM "ChatRateBucket" WHERE key LIKE 'agency:%' AND (key LIKE $1 OR key LIKE $2)`, [`%${tA}%`, `%${tB}%`]); };

  const shopOwner = async (t: string) => String(R((await q(`SELECT "userId" FROM "Membership" WHERE "tenantId" = $1 AND role = 'OWNER' LIMIT 1`, [t]))[0]).userId ?? "");
  const owners: Record<string, string> = { [tA]: await shopOwner(tA), [tB]: await shopOwner(tB) };
  const setV = async (t: string, changes: Rec[]): Promise<Rec> => R(await (SET.setSettings as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: owners[t] }, { tenantId: t }, changes, { ackLegalWarn: true }));
  const DEF = (SET.getDef as (k: string) => unknown)(SWITCH);
  const needSwitch = () => { if (!DEF) nb(`ยังไม่มีค่าตั้ง ${SWITCH}`); };
  const setSwitch = async (t: string, scope: "AGENT" | "AGENT_TIER", scopeId: string, value: boolean) => { needSwitch(); const r = await setV(t, [{ key: SWITCH, scope, scopeId, value }]); ok(r.ok === true, `setSettings ${scope}: ${fmt(r)}`); };

  // ── ผู้ใช้ ADMIN ของ X (ผู้สร้างที่จะถูกลดบทบาท) + บัญชี Y (ตัวตนที่สอง · ร้าน A) ──
  const mails: { to: string; code: string }[] = [];
  const deps = { sendAgentMail: async (m: unknown) => { const r = R(m); mails.push({ to: String(r.to ?? ""), code: typeof r.code === "string" ? r.code : "" }); }, rateLimit: async () => ({ ok: true, count: 1 }) };
  const b1 = () => randomBytes(1)[0];
  const lmeta = () => ({ clientKey: `qc-${hex(6)}`, ip: `10.${b1()}.${b1()}.${b1()}`, userAgent: "qca24c", deps });
  const tok: Record<string, string> = { own: f.tok.own, sal: f.tok.sal, acct: f.tok.acct };
  const uid: Record<string, string> = {};
  const mkUser = async (t: string, acc: string, identityId: string, tag: string, role: string) => {
    const userId = rid("agu"), email = `trips-a21b-a24c-${tag}-${STAMP}@example.test`.toLowerCase();
    await ins("AgentUser", { id: userId, identityId, displayName: `qc ${tag}`, role, status: "ACTIVE" });
    await ins("AgentLogin", { id: rid("lg"), agentUserId: userId, kind: "EMAIL", providerId: "email", subject: email, verifiedAt: new Date() });
    await ins("AgentAccountMember", { id: rid("mem"), tenantId: t, agentAccountId: acc, agentUserId: userId, role, active: true, addedByAgentUserId: userId });
    const r1 = R(await (AU.requestAgentLoginCode as AnyFn)({ email }, lmeta())); if (r1.ok !== true) throw new Error(`ขอรหัส ${fmt(r1)}`);
    const r2 = R(await (AU.verifyAgentLoginCode as AnyFn)({ email, codeId: r1.codeId, code: [...mails].reverse().find((m) => m.to === email)?.code }, lmeta())); if (r2.ok !== true) throw new Error(`ยืนยันรหัส ${fmt(r2)}`);
    tok[tag] = String(r2.token); uid[tag] = userId;
  };
  const accRow = R((await q(`SELECT "identityId", "tierId" FROM "AgentAccount" WHERE id = $1`, [accX]))[0]);
  await mkUser(tA, accX, String(accRow.identityId), "adm", "ADMIN");
  const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
  const idnY = rid("idn"); await ins("AgentIdentity", { id: idnY, displayName: "a21bqc Y", publicCode: `AG-${Array.from(randomBytes(6)).map((x) => AL[x % AL.length]).join("")}`, status: "ACTIVE" });
  const accY = rid("accy"); await ins("AgentAccount", { id: accY, tenantId: tA, identityId: idnY, kind: "AGENT", code: `QY${hex(2)}`.toUpperCase(), status: "ACTIVE", tierId: accRow.tierId ?? null, partyId: rid("party"), unitIds: [uA], legalName: "a21bqc บจก. Y", payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false, approvedAt: new Date() });
  await ins("AgentBalance", { agentAccountId: accY, tenantId: tA });
  await mkUser(tA, accY, idnY, "yown", "OWNER");

  // ── การจอง: X0 (own) X1 (sal) จากพอร์ทัลจริง · Y/ตรง/Liveaboard ลอกแถว X0 · ลิงก์จากฟิกซ์เจอร์ ──
  type BK = { id: string; code: string; pax: number; travelDate: string; productId: string; departureId: string };
  const bk = async (id: string): Promise<BK> => { const r = R((await q(`SELECT id, code, "travelDate"::text AS "travelDate", "productId", "departureId" FROM "TripBooking" WHERE id = $1`, [id]))[0]); return { id: String(r.id), code: String(r.code), pax: 0, travelDate: String(r.travelDate).slice(0, 10), productId: String(r.productId), departureId: String(r.departureId) }; };
  const X0 = { ...(await bk(f.bookings[0])), pax: 6 }, X1 = { ...(await bk(f.bookings[1])), pax: 2 };
  const clone = async (tag: string, over: Rec) => { const id = rid(`bk${tag}`); await cloneRow("TripBooking", X0.id, { id, code: `QC-${tag}-${hex(3)}`.toUpperCase(), publicTokenHash: `qc${hex(16)}`, ...over }); return bk(id); };
  const Yb = await clone("Y", { agentAccountId: accY, agentRef: "YREF-1" });
  const DIR = await clone("D", { agentAccountId: null, agentUserId: null, agentRef: null, channel: "COUNTER", collectMode: "SHOP" }).catch(async () => { const id = rid("bkD"); await cloneRow("TripBooking", X0.id, { id, code: `QC-D-${hex(3)}`.toUpperCase(), publicTokenHash: `qc${hex(16)}`, agentAccountId: null, agentUserId: null, agentRef: null }); return bk(id); });
  const LINK = R((await q(`SELECT id, "linkId", "agentAccountId" FROM "TripBooking" WHERE "tenantId" = $1 AND "linkId" IS NOT NULL LIMIT 1`, [tA]))[0]);
  const pLvb = rid("plvb");
  await ins("TripProduct", { id: pLvb, tenantId: tA, unitId: uA, slug: `a24cqc-lvb-${hex(3)}`, productType: "LIVEABOARD", sourceKind: "OWN", status: "ACTIVE", title: { th: "เรือ", en: "Boat" }, body: {}, currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date() });
  const oLvb = rid("olvb"); await ins("TripOption", { id: oLvb, tenantId: tA, unitId: uA, productId: pLvb, name: { th: "ปกติ", en: "Std" }, durationMin: 480, sortOrder: 1, active: true });
  const dLvb = rid("dlvb"); { const s = new Date(`${f.dates.d6}T09:00:00+07:00`); await ins("TripDeparture", { id: dLvb, tenantId: tA, unitId: uA, productId: pLvb, optionId: oLvb, localDate: f.dates.d6, startsAt: s, endsAt: new Date(s.getTime() + 8 * HOUR), status: "OPEN", capacity: 20, sold: 0, held: 0, reserved: 0, cutoffAt: s, version: 0 }); }
  const LVB = await clone("L", { productId: pLvb, departureId: dLvb });
  const reqRow = R((await q(`SELECT id, "holdId" FROM "AgentRequest" WHERE "tenantId" = $1 AND "agentAccountId" = $2 AND kind = 'BOOKING' LIMIT 1`, [tA, accX]))[0]);
  await q(`UPDATE "TripHold" SET status = 'EXPIRED' WHERE id = $1`, [f.holdId]);
  const PII = { booker: "Jonas Weber", bookerPhone: "+49151000220" };

  // ── เหตุ ──
  const consumers = R(OC.consumers) as Record<string, AnyFn>;
  type Evt = { id: string; tenantId: string; type: string; payload: Rec; systemId: null; unitId: string };
  const mkEvt = async (type: string, payload: Rec, o: { tenantId?: string; createdAt?: Date; noRow?: boolean } = {}): Promise<Evt> => {
    const e: Evt = { id: rid("ev"), tenantId: o.tenantId ?? tA, type, payload, systemId: null, unitId: uA };
    if (!o.noRow) await ins("OutboxEvent", { id: e.id, tenantId: e.tenantId, unitId: uA, type, payload, idempotencyKey: `qc:${e.id}`, status: "DONE", attempts: 0, createdAt: o.createdAt ?? new Date(), processedAt: new Date() });
    return e;
  };
  /** payload แบบเดียวกับ bookingEventPayload (ไม่มี agentAccountId) */
  const bookingPayload = (b: { id: string; departureId?: string }, status: string): Rec => ({ bookingId: b.id, unitId: uA, departureId: b.departureId ?? X0.departureId, status, channel: "AGENT_PORTAL", amountSatang: 2_100_000 });
  const needConsumer = () => { if (typeof AG.onAgentWebhookEvent !== "function") nb("agency.onAgentWebhookEvent"); };
  const feed = async (e: Evt) => { needConsumer(); const h = consumers[e.type]; ok(typeof h === "function", `ไม่มี consumer ${e.type}`); await h(e); };
  const rowsOf = (eventId: string) => q(`SELECT * FROM "AgentWebhookDelivery" WHERE "eventId" = $1 ORDER BY "webhookId"`, [eventId]);
  const run = async (o: Rec = {}): Promise<Rec> => { if (typeof AG.runAgentWebhookDeliveries !== "function") nb("agency.runAgentWebhookDeliveries"); return R(await (AG.runAgentWebhookDeliveries as AnyFn)({ now: new Date(), tenantIds: tenants, deadline: Date.now() + 60_000, signal: new AbortController().signal, ...o })); };

  // ── บริการฮุค ──
  const svc = (n: string) => { const fn = AU[n]; if (typeof fn !== "function") nb(`agent-auth.${n}`); needSwitch(); return fn as AnyFn; };
  const call = async (n: string, tag: string, input: Rec = {}, shop = SA): Promise<Rec> => R(await svc(n)(tok[tag], { shopSlug: shop, ...input }));
  let hostSeq = 0;
  const newHost = (ips: string[] = ["127.0.0.1"]) => { const h = `h${++hostSeq}-${STAMP}.${DOMAIN}`; HOSTS.set(h, [...ips]); return h; };
  type Hook = { id: string; secret: string; host: string; url: string };
  const wipeHooks = async () => { await q(`DELETE FROM "AgentWebhookDelivery" WHERE "tenantId" = ANY($1::text[])`, [tenants]); await q(`DELETE FROM "AgentWebhook" WHERE "tenantId" = ANY($1::text[])`, [tenants]); };
  const hook = async (tag = "own", events: string[] = TYPES, shop = SA): Promise<Hook> => {
    const host = newHost(), url = hookUrl(host); openPriv();
    const r = await call("portalCreateWebhook", tag, { url, events, formKey: formKey() }, shop);
    ok(r.ok === true && typeof r.id === "string" && typeof r.secret === "string", `สร้างฮุค (${tag}): ${fmt(r)}`);
    return { id: String(r.id), secret: String(r.secret), host, url };
  };
  const hookRow = async (id: string) => R((await q(`SELECT * FROM "AgentWebhook" WHERE id = $1`, [id]))[0]);
  const hookCount = async (acc: string) => num(R((await q(`SELECT count(*)::int AS n FROM "AgentWebhook" WHERE "agentAccountId" = $1`, [acc]))[0]).n);
  const reset = async () => { await wipeHooks(); HITS.length = 0; TCP = 0; BEHAVE.clear(); if (DEF) for (const [t, a] of [[tA, accX], [tA, accY], [tB, accXB]] as const) await setSwitch(t, "AGENT", a, true); };
  /** ส่งเหตุ + รันงานหนึ่งรอบ */
  const fire = async (type: string, payload: Rec, o: Parameters<typeof mkEvt>[2] = {}) => { openPriv(); const e = await mkEvt(type, payload, o); await feed(e); const r = await run(); return { e, r }; };

  // ═══════════════ PC ═══════════════
  section("PC", "ตัวควบคุมของข้อสอบ");
  await st("PC-1", "[net] เซิร์ฟเวอร์ปลายทาง + dns ครอบ: pinnedFetch เดิมส่งถึงเมื่อเปิดช่องทดสอบ (1 hit · body ตรง) · ปิดช่อง ⇒ โยน ไม่มี TCP", async () => {
    const W = R(await import("@/lib/webhooks/service" as string)); const h = newHost(); TCP = 0;
    const go = () => (W.outboundFetch as AnyFn)(`https://${h}:${PORT}/pc`, { method: "POST", body: "pc", timeoutMs: 5000 }, { transport: "pinned" });
    openPriv(); const r = (await go()) as Response; eq([r.status, hitsOf(h).length, hitsOf(h)[0]?.body, TCP], [200, 1, "pc", 1], "ตัวบวก");
    closePriv(); let threw = false; try { await go(); } catch { threw = true; } eq([threw, TCP], [true, 1], "ปิดช่อง");
  });
  await st("PC-2", "[net] ตัวบวกของข้อ SSRF: DNS ตอบสาธารณะครั้งแรกแล้วเปลี่ยนเป็น 127.0.0.1 — fetch ธรรมดา (APP_ENV=development ไม่บังคับ pinned) ต่อถึงเซิร์ฟเวอร์จริง (TCP ≥ 1) · pinned ไม่ต่อ (TCP 0)", async () => {
    const W = R(await import("@/lib/webhooks/service" as string));
    const go = async (d: Rec | undefined) => { const h = newHost([PUBLIC_IP, "127.0.0.1"]); TCP = 0; try { await (W.outboundFetch as AnyFn)(`https://${h}:${PORT}/r`, { method: "POST", body: "x", timeoutMs: 4000 }, d); } catch { /* */ } return TCP; };
    const loose = await go(undefined), pinned = await go({ transport: "pinned" }); ok(loose >= 1, `fetch ธรรมดาไม่ต่อ (TCP ${loose}) — ตัวชี้ขาด N-4 ใช้ไม่ได้`); eq(pinned, 0, "pinned");
  });
  await st("PC-3", "[db] ตาราง/ฟิกซ์เจอร์: CHECK url https · unique (webhookId,eventId) · การจอง X0 มี agentRef PTD-2291 · มีการจองผ่านลิงก์ · มีคำขอ BOOKING ของ X · ตัวสแกนจับ unitId/amountSatang ซ้อนลึกและไม่จับ body สะอาด", async () => {
    let bad = false; try { await ins("AgentWebhook", { id: rid("bad"), tenantId: tA, agentAccountId: accX, url: "http://x.test/", secretBox: "x", events: [] }); } catch { bad = true; } ok(bad, "CHECK https ไม่กัน");
    const hid = rid("wh"), ev = rid("ev"); await ins("AgentWebhook", { id: hid, tenantId: tA, agentAccountId: accX, url: "https://x.test/", secretBox: "x", events: [], active: false });
    await ins("AgentWebhookDelivery", { tenantId: tA, webhookId: hid, eventId: ev, eventType: "t", status: "OK" }); let dup = false; try { await ins("AgentWebhookDelivery", { tenantId: tA, webhookId: hid, eventId: ev, eventType: "t", status: "OK" }); } catch { dup = true; } ok(dup, "unique ไม่กัน"); await wipeHooks();
    eq([R((await q(`SELECT "agentRef" FROM "TripBooking" WHERE id = $1`, [X0.id]))[0]).agentRef, !!LINK.linkId, !!reqRow.id, !!reqRow.holdId], ["PTD-2291", true, true, true], "ฟิกซ์เจอร์");
    eq([forbiddenIn({ data: { a: [{ unitId: 1 }], amountSatang: 1 } }), forbiddenIn({ v: 1, id: "e", type: "t", shop: "s", occurredAt: "z", data: { bookingCode: "c", productId: "p", pax: 1, status: "S" } })], [[".data.a[0].unitId", ".data.amountSatang"], []], "สแกน");
  });
  await st("PC-4", "[service] ตัวบวกของผู้รับเหตุเดิม: consumers[trips.booking.confirmed] รับเหตุ X0 โดยไม่โยน และไม่มีฮุค ⇒ ไม่มีแถว/ไม่ต่อเครือข่าย", async () => {
    const e = await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); TCP = 0; await consumers[e.type](e); eq([(await rowsOf(e.id)).length, TCP], [0, 0], "ไม่มีฮุค");
  });

  // ═══════════════ S ═══════════════
  section("S", "ซอร์ส · ทะเบียน · ค่าตั้ง");
  await st("S-1", "agent-webhooks.ts: outboundFetch ทุกจุดส่ง transport \"pinned\" · ไม่ใช้ dispatchWebhooks/testEndpoint/pinnedFetch/fetch( ตรง · ไม่มี console. · ไม่ import prisma ดิบ/agent-auth", () => {
    const s = strip(read(SVC_FILE)); if (!s) nb(SVC_FILE);
    ok(/outboundFetch\s*\(/.test(s) && /transport\s*:\s*["']pinned["']/.test(s), "ไม่บังคับ pinned");
    eq([/\b(dispatchWebhooks|testEndpoint|pinnedFetch)\b/, /(?<![\w.])fetch\s*\(/, /\bconsole\./, /platform\/agent-auth/, /import\s*\{[^}]*\bprisma\b[^}]*\}\s*from\s*["']@\/lib\/core\/db["']/].filter((x) => x.test(s)).map(String), [], "ของต้องห้าม");
  });
  await st("S-2", `ค่าตั้ง ${SWITCH}: bool · ค่าเริ่ม false ทุกแม่แบบ · chain TENANT → AGENT_TIER → AGENT`, () => {
    needSwitch(); const d = R(DEF); eq([d.type, Object.values(R(d.defaults)).every((v) => v === false), d.chain], ["bool", true, ["TENANT", "AGENT_TIER", "AGENT"]], "นิยาม");
  });
  await st("S-3", "outbox-consumers: 9 เหตุมี onAgentWebhookEvent ในบรรทัดของตัวเอง · onAgencyNotifyEvent ยังอยู่ 2 เหตุเดิม · onTripsNotifyEvent ของ confirmed ยังอยู่ · เหตุอื่นไม่ถูกเสียบ", () => {
    const src = strip(read("src/lib/outbox-consumers.ts")); if (!/onAgentWebhookEvent/.test(src)) nb("ยังไม่เสียบ consumer");
    const blocks = [...src.matchAll(/^ {2}"([a-z_.]+)":/gm)].map((m, i, a) => ({ t: m[1], s: src.slice(m.index!, a[i + 1]?.index ?? m.index! + 2000) }));
    eq(blocks.filter((x) => /onAgentWebhookEvent/.test(x.s)).map((x) => x.t).sort(), [...TYPES].sort(), "เหตุที่เสียบ");
    eq(blocks.filter((x) => /^(trips|agency)\./.test(x.t) && /onAgencyNotifyEvent/.test(x.s)).map((x) => x.t).sort(), ["trips.booking.cancel_choice_offered", "trips.booking.cancelled"], "อีเมลเดิม");
    ok(/onTripsNotifyEvent/.test(blocks.find((x) => x.t === "trips.booking.confirmed")?.s ?? ""), "ข้อความลูกค้าเดิม");
  });
  await st("S-4", "งาน agency.webhookDeliver ลงทะเบียน: ทุก 1 นาที · ราง minute · มีงบของตัวเอง 8–15 วิ · อยู่ก่อน trips.embedDomainVerify", async () => {
    await import("@/lib/platform/minute-jobs" as string);
    const reg = (globalThis as unknown as Record<symbol, Map<string, Rec> | undefined>)[Symbol.for("shark.platform.minute-jobs.registry")]; const j = reg?.get("agency.webhookDeliver"); if (!j) nb("งาน agency.webhookDeliver");
    const names = [...reg!.keys()], ob = Number(R(j).ownBudgetMs);
    eq([R(j).everyMinutes, R(j).cadence, ob >= 8_000 && ob <= 15_000, names.indexOf("agency.webhookDeliver") < names.indexOf("trips.embedDomainVerify")], [1, "minute", true, true], "ทะเบียน");
  });

  // ═══════════════ H ═══════════════
  section("H", "บริการฮุค (สร้าง/แก้/ลบ/ทดสอบ/สิทธิ์/สวิตช์)");
  await st("H-1", "สร้าง: secret whsec_+43 ครั้งเดียว · formKey ซ้ำ ⇒ แถวเดิม replayed ไม่มี secret · ฐานเป็นกล่อง (ไม่มี secret) · เปิดด้วย aad `ร้าน:agent-webhook:id` ได้ค่าตรง · aad อื่นเปิดไม่ได้", async () => {
    await reset(); openPriv(); const fk = formKey(), url = hookUrl(newHost()); const r = await call("portalCreateWebhook", "own", { url, events: TYPES, formKey: fk }), r2 = await call("portalCreateWebhook", "own", { url, events: TYPES, formKey: fk });
    ok(r.ok === true && SECRET_RE.test(String(r.secret)), fmt(r)); eq([r2.ok, r2.id, r2.replayed, JSON.stringify(r2).includes("whsec_"), await hookCount(accX)], [true, r.id, true, false, 1], "ส่งซ้ำ");
    const row = await hookRow(String(r.id)); const B = R(await import("@/lib/core/integrations/secret-box" as string)); const open = B.openIntegrationSecret as (x: unknown, a?: string) => unknown;
    ok(!JSON.stringify(row).includes(String(r.secret)) && !JSON.stringify(row).includes(String(r.secret).slice(6, 30)), "secret อยู่ในแถว");
    eq([Object.values(R(open(row.secretBox, `${tA}:agent-webhook:${r.id}`))).includes(r.secret), open(row.secretBox), open(row.secretBox, `${tB}:agent-webhook:${r.id}`)], [true, null, null], "กล่อง/AAD");
  });
  await st("H-2", "secret ไม่โผล่ที่อื่น: รายการ · การส่งล่าสุด · แก้ · ทดสอบ · AuditLog · OpsEvent · OutboxEvent · audit ไม่มี query string ของ URL · รายการมีคีย์ตามสัญญา max 3 events 9", async () => {
    await reset(); const h = await hook(); const outs = [await call("portalWebhooks", "own"), await call("portalUpdateWebhook", "own", { id: h.id, events: TYPES.slice(0, 2) }), await call("portalTestWebhook", "own", { id: h.id }), await call("portalWebhookDeliveries", "own", { id: h.id })];
    eq(outs.map((o) => o.ok), [true, true, true, true], fmt(outs)); const l = outs[0]; eq([l.enabled, l.max, [...(l.events as string[])].sort(), Object.keys(A(l.hooks)[0]).sort()], [true, 3, [...TYPES].sort(), ["active", "createdAt", "disabledAt", "events", "failCount", "id", "lastDeliveredAt", "url"]], "รูปรายการ");
    const au = await q(`SELECT * FROM "AuditLog" WHERE "tenantId" = $1 AND action LIKE 'agency.webhook.%' AND "createdAt" >= $2`, [tA, T0]), ops = await q(`SELECT * FROM "OpsEvent" WHERE "createdAt" >= $1`, [T0]), ob = await q(`SELECT payload FROM "OutboxEvent" WHERE "tenantId" = $1 AND "createdAt" >= $2`, [tA, T0]);
    ok(au.some((x) => x.action === "agency.webhook.created" && x.targetId === h.id), "ไม่มี audit สร้าง"); const all = JSON.stringify([outs, au, ops, ob]);
    eq([/whsec_/.test(all), all.includes(h.secret.slice(6)), JSON.stringify([au, ops]).includes("QUERYSECRET")], [false, false, false], "รั่ว");
  });
  await st("H-3", "บทบาท: SALES/ACCOUNTING ทุกตัวห่อ = FORBIDDEN (id จริง = id มั่ว) · ADMIN ทำได้ · โทเค็นมั่ว = NOT_FOUND", async () => {
    await reset(); const h = await hook("adm"); const bad: string[] = [];
    for (const t of ["sal", "acct"]) for (const [n, i] of [["portalWebhooks", {}], ["portalCreateWebhook", { url: h.url, events: TYPES, formKey: formKey() }], ["portalUpdateWebhook", { active: false }], ["portalDeleteWebhook", {}], ["portalTestWebhook", {}], ["portalWebhookDeliveries", {}]] as const) {
      const withId = n !== "portalWebhooks" && n !== "portalCreateWebhook"; const a = await call(n, t, { ...i, ...(withId ? { id: h.id } : {}) }), z = await call(n, t, { ...i, ...(withId ? { id: "nope" } : {}) }); if (a.code !== "FORBIDDEN" || !isDeepStrictEqual(a, z)) bad.push(`${t}.${n} ${a.code}/${z.code}`);
    }
    eq(bad, [], "บทบาท"); eq([(await hookRow(h.id)).active, await hookCount(accX), hitsOf(h.host).length, R(await svc("portalWebhooks")("x".repeat(43), { shopSlug: SA })).code], [true, 1, 0, "NOT_FOUND"], "ไม่มีผลข้างเคียง");
  });
  await st("H-4", "แยกบัญชี/ร้าน: Y และบัญชีร้าน B แก้/ลบ/ทดสอบ/ดูฮุคของ X = NOT_FOUND รูปเดียวกับ id มั่ว · รายการไม่ปน · แถวเดิม", async () => {
    await reset(); const h = await hook(); const bad: string[] = [];
    for (const [t, shop] of [["yown", SA], ["own", SB]] as const) { for (const [n, i] of [["portalUpdateWebhook", { active: false }], ["portalDeleteWebhook", {}], ["portalTestWebhook", {}], ["portalWebhookDeliveries", {}]] as const) { const a = await call(n, t, { ...i, id: h.id }, shop), z = await call(n, t, { ...i, id: "nope" }, shop); if (a.code !== "NOT_FOUND" || !isDeepStrictEqual(a, z)) bad.push(`${t}@${n} ${fmt(a)}`); } if (A((await call("portalWebhooks", t, {}, shop)).hooks).length) bad.push(`${t} เห็นฮุค`); }
    eq([bad, (await hookRow(h.id)).active, hitsOf(h.host).length], [[], true, 0], "แยก");
  });
  await st("H-5", "เพดาน 3 นับแถวที่ปิดด้วย: คำขอพร้อมกัน 8 ⇒ สำเร็จ 3 ที่เหลือ BAD_STATE/HOOK_LIMIT · ปิด 1 ตัวยังสร้างไม่ได้ · ลบ 1 ตัวสร้างได้", async () => {
    await reset(); svc("portalCreateWebhook"); openPriv(); const rs = await Promise.all(Array.from({ length: 8 }, () => call("portalCreateWebhook", "own", { url: hookUrl(newHost()), events: TYPES, formKey: formKey() })));
    eq([rs.filter((r) => r.ok === true).length, await hookCount(accX)], [3, 3], `แข่งสร้าง ${fmt(rs.map((r) => r.code ?? "ok"))}`); const id = String(rs.find((r) => r.ok)!.id);
    const one = () => call("portalCreateWebhook", "own", { url: hookUrl(newHost()), events: TYPES, formKey: formKey() });
    await call("portalUpdateWebhook", "own", { id, active: false }); const r4 = await one(); eq([r4.code, r4.reason], ["BAD_STATE", "HOOK_LIMIT"], "ปิดยังนับ"); await call("portalDeleteWebhook", "own", { id }); eq((await one()).ok, true, "หลังลบ");
  });
  await st("H-6", "สวิตช์ 3 ชั้น: ไม่ตั้ง = ปิด · ระดับเปิด = ใช้ได้ · บัญชีปิดทับระดับ · ปิดแล้ว: รายการ enabled:false · สร้าง/เปิดใหม่/ทดสอบ = FORBIDDEN/WEBHOOK_DISABLED ไม่ยิง · ปิดฮุค/ลบยังได้", async () => {
    await reset(); const h = await hook(); await call("portalUpdateWebhook", "own", { id: h.id, active: false }); const tier = String(accRow.tierId); const en = async () => (await call("portalWebhooks", "own")).enabled;
    try {
      await q(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = $2 AND scope IN ('AGENT', 'AGENT_TIER')`, [tA, SWITCH]); eq(await en(), false, "ค่าเริ่ม"); await setSwitch(tA, "AGENT_TIER", tier, true); eq(await en(), true, "ระดับเปิด"); await setSwitch(tA, "AGENT", accX, false); eq(await en(), false, "บัญชีปิดทับระดับ"); openPriv();
      const rs = [await call("portalCreateWebhook", "own", { url: hookUrl(newHost()), events: TYPES, formKey: formKey() }), await call("portalUpdateWebhook", "own", { id: h.id, active: true }), await call("portalTestWebhook", "own", { id: h.id })]; eq(rs.map((r) => `${r.code}/${r.reason}`), Array(3).fill("FORBIDDEN/WEBHOOK_DISABLED"), "ปิด");
      eq([(await call("portalUpdateWebhook", "own", { id: h.id, active: false })).ok, (await call("portalDeleteWebhook", "own", { id: h.id })).ok, hitsOf(h.host).length], [true, true, 0], "ปิด/ลบได้");
    } finally { await setSwitch(tA, "AGENT_TIER", tier, false); }
  });
  await st("H-7", "อินพุต: events ว่าง/นอกรายการ/agency.webhook.test/ไม่ใช่ array · formKey ผิด · ช่องเกิน (agentAccountId url ใน update) ⇒ VALIDATION ไม่มีแถว/ไม่เปลี่ยน", async () => {
    await reset(); svc("portalCreateWebhook"); openPriv(); const url = hookUrl(newHost()), bad: string[] = [];
    for (const i of [{ events: [] }, { events: ["trips.payment.received"] }, { events: ["agency.webhook.test"] }, { events: "x" }, { formKey: "short" }, { agentAccountId: accY }]) { const r = await call("portalCreateWebhook", "own", { url, events: TYPES, formKey: formKey(), ...i }); if (r.code !== "VALIDATION") bad.push(fmt([i, r.code])); } eq([bad, await hookCount(accX)], [[], 0], "สร้าง");
    const h = await hook(); eq([(await call("portalUpdateWebhook", "own", { id: h.id, url: "https://evil.example/" })).code, (await call("portalUpdateWebhook", "own", { id: h.id, events: [] })).code, (await hookRow(h.id)).url], ["VALIDATION", "VALIDATION", h.url], "แก้");
  });
  await st("H-8", "ไม่มีกุญแจกล่องลับ (INTEGRATIONS_CREDENTIALS_KEY ว่าง) ⇒ BAD_STATE/SECRET_KEY + ข้อความไทย · ไม่มีแถว · ไม่คืน secret", async () => {
    await reset(); svc("portalCreateWebhook"); openPriv(); const k = process.env.INTEGRATIONS_CREDENTIALS_KEY;
    try { process.env.INTEGRATIONS_CREDENTIALS_KEY = ""; const r = await call("portalCreateWebhook", "own", { url: hookUrl(newHost()), events: TYPES, formKey: formKey() }); eq([r.ok, r.code, r.reason, /[ก-๙]/.test(String(r.message)), "secret" in r, await hookCount(accX)], [false, "BAD_STATE", "SECRET_KEY", true, false, 0], "ปิดทาง"); } finally { process.env.INTEGRATIONS_CREDENTIALS_KEY = k; }
  });
  await st("H-9", "ทดสอบ: 1 คำขอ type agency.webhook.test ลายเซ็นถูก · ตอบ 500 ⇒ delivered:false HTTP_500 ไม่แตะ failCount ไม่เข้าคิวลองซ้ำ · ถัง 10/ชม. ต่อบัญชี: ครั้งที่ 11 (ฮุคใหม่) = RATE_LIMITED ไม่ยิง", async () => {
    await reset(); const h = await hook(); const r = await call("portalTestWebhook", "own", { id: h.id }); eq([r.ok, r.delivered, r.responseCode, r.error ?? null, hitsOf(h.host).length], [true, true, 200, null, 1], fmt(r));
    const x = hitsOf(h.host)[0], bd = R(JSON.parse(x.body)); eq([x.headers["x-shark-event"], bd.type, x.headers["x-shark-signature-v2"], x.headers["x-shark-event-id"]], ["agency.webhook.test", "agency.webhook.test", hmac(h.secret, `${x.headers["x-shark-timestamp"]}.${x.body}`), bd.id], "คำขอทดสอบ");
    BEHAVE.set(h.host, { status: 500 }); const r5 = await call("portalTestWebhook", "own", { id: h.id }); eq([r5.ok, r5.delivered, r5.responseCode, r5.error, num((await hookRow(h.id)).failCount)], [true, false, 500, "HTTP_500", 0], "ล้ม");
    await run({ now: new Date(Date.now() + DAY) }); eq(hitsOf(h.host).length, 2, "แถวทดสอบถูกลองซ้ำ"); for (let i = 0; i < 8; i++) await call("portalTestWebhook", "own", { id: h.id }); const h2 = await hook(); const r11 = await call("portalTestWebhook", "own", { id: h2.id }); eq([r11.code, hitsOf(h2.host).length], ["RATE_LIMITED", 0], "ครั้งที่ 11");
  });
  await st("H-10", "ลบฮุค: แถวฮุค + แถวการส่งหาย · แถวที่รอส่งไม่ถูกยิง · ฮุคอื่นของบัญชีไม่กระทบ", async () => {
    await reset(); const h = await hook(), h2 = await hook(); const e = await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); await feed(e); eq((await rowsOf(e.id)).length, 2, "ตัวบวก"); eq((await call("portalDeleteWebhook", "own", { id: h.id })).ok, true, "ลบ"); await run();
    eq([await hookCount(accX), (await rowsOf(e.id)).map((r) => r.webhookId), hitsOf(h.host).length, hitsOf(h2.host).length], [1, [h2.id], 0, 1], "หลังลบ");
  });

  // ═══════════════ N ═══════════════
  section("N", "SSRF (ช่อง WEBHOOK_ALLOW_PRIVATE ปิด)");
  await st("N-1", "บันทึก: ตารางที่อยู่ภายใน 27 แบบ (v4 · ทศนิยม/ฐานแปด/ฐานสิบหก/ย่อ · v6 mapped/NAT64/ULA/link-local · localhost/.local · ชื่อที่แปลงเป็นภายใน) = VALIDATION ข้อความไทย · 0 แถว · 0 TCP · ตัวบวก ชื่อสาธารณะผ่าน", async () => {
    await reset(); svc("portalCreateWebhook"); closePriv(); const inner = ["127.0.0.1", "10.1.2.3", "169.254.169.254", "::1", "fd00:ec2::254"].map((ip) => newHost([ip]));
    const hosts = ["127.0.0.1", "10.0.0.5", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.100.100.200", "0.0.0.0", "2130706433", "0177.0.0.1", "0x7f000001", "127.1", "[::1]", "[::]", "[::ffff:127.0.0.1]", "[::ffff:a9fe:a9fe]", "[64:ff9b::7f00:1]", "[fd00:ec2::254]", "[fe80::1]", "localhost", "localhost.", "a.localhost", "db.local", ...inner];
    const bad: string[] = []; TCP = 0; for (const h of hosts) { await beforeEach(); const r = await call("portalCreateWebhook", "own", { url: `https://${h}/x`, events: TYPES, formKey: formKey() }); if (r.code !== "VALIDATION" || !/[ก-๙]/.test(String(r.message))) bad.push(`${h} ${fmt(r).slice(0, 60)}`); }
    eq([bad, await hookCount(accX), TCP], [[], 0, 0], "ที่อยู่ต้องห้าม"); const r = await call("portalCreateWebhook", "own", { url: `https://${newHost([PUBLIC_IP])}/x`, events: TYPES, formKey: formKey() }); eq(r.ok, true, `ตัวบวก ${fmt(r)}`);
  });
  await st("N-2", "บันทึก: รูปแบบ URL — http:// ftp:// javascript: · ว่าง · ไม่ใช่ URL · ยาว > 500 · user:pass@ ⇒ VALIDATION", async () => {
    await reset(); svc("portalCreateWebhook"); const h = newHost([PUBLIC_IP]); const bad: string[] = [];
    for (const url of [`http://${h}/`, `ftp://${h}/`, "javascript:alert(1)", "", "nope", `https://${h}/${"a".repeat(520)}`, `https://user:pass@${h}/`]) { const r = await call("portalCreateWebhook", "own", { url, events: TYPES, formKey: formKey() }); if (r.code !== "VALIDATION") bad.push(`${url.slice(0, 40)} ${r.code ?? "ok"}`); } eq([bad, await hookCount(accX)], [[], 0], "รูปแบบ");
  });
  await st("N-3", "(CQ4) บันทึก: พอร์ตนอก 443 (22 5432 6379 8080) ⇒ VALIDATION · :443 ชัดเจนผ่าน", async () => {
    await reset(); svc("portalCreateWebhook"); const h = newHost([PUBLIC_IP]); const got: unknown[] = []; for (const p of [22, 5432, 6379, 8080]) got.push((await call("portalCreateWebhook", "own", { url: `https://${h}:${p}/`, events: TYPES, formKey: formKey() })).code); eq([got, (await call("portalCreateWebhook", "own", { url: `https://${h}:443/`, events: TYPES, formKey: formKey() })).ok], [Array(4).fill("VALIDATION"), true], "พอร์ต");
  });
  await st("N-4", "ส่ง: DNS เปลี่ยนเป็น 127.0.0.1 หลังบันทึก (ก) ก่อนส่ง (ข) ระหว่างตรวจกับต่อจริง (rebinding) · ทั้งงานส่งและปุ่มทดสอบ ⇒ 0 TCP · แถว FAILED/CONNECT ไม่มี responseCode", async () => {
    await reset(); const h = await hook(); closePriv(); const e = await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); await feed(e); TCP = 0;
    await run(); let r = R((await rowsOf(e.id))[0]); eq([TCP, r.status, r.lastError, r.responseCode], [0, "FAILED", "CONNECT", null], "(ก)");
    HOSTS.set(h.host, [PUBLIC_IP, "127.0.0.1"]); await run({ now: new Date(Date.now() + 3 * MIN) }); r = R((await rowsOf(e.id))[0]); eq([TCP, r.status, r.lastError, num(r.attempts)], [0, "FAILED", "CONNECT", 2], "(ข)");
    HOSTS.set(h.host, [PUBLIC_IP, "127.0.0.1"]); const t = await call("portalTestWebhook", "own", { id: h.id }); eq([TCP, t.delivered, t.error, t.responseCode ?? null], [0, false, "CONNECT", null], `ทดสอบ ${fmt(t)}`);
  });
  await st("N-5", "ปุ่มทดสอบไม่เป็นตัวสแกน: ปลายทางภายใน · ปฏิเสธการต่อ · DNS ไม่มีชื่อ ⇒ ผลเท่ากันทุกไบต์ (CONNECT) · ผล/แถว/รายการไม่มี IP พอร์ต ชื่อโฮสต์ภายใน หรือ ECONNREFUSED/ENOTFOUND", async () => {
    await reset(); const h = await hook(); const outs: Rec[] = []; closePriv(); outs.push(await call("portalTestWebhook", "own", { id: h.id })); openPriv(); await q(`UPDATE "AgentWebhook" SET url = $2 WHERE id = $1`, [h.id, `https://${h.host}:1/`]); outs.push(await call("portalTestWebhook", "own", { id: h.id })); HOSTS.delete(h.host); outs.push(await call("portalTestWebhook", "own", { id: h.id }));
    eq([outs[0].error, isDeepStrictEqual(outs[0], outs[1]), isDeepStrictEqual(outs[0], outs[2])], ["CONNECT", true, true], fmt(outs)); const all = JSON.stringify([outs, await call("portalWebhookDeliveries", "own", { id: h.id }), await q(`SELECT "lastError" FROM "AgentWebhookDelivery" WHERE "webhookId" = $1`, [h.id])]); eq(/127\.0\.0\.1|ECONN|ENOTFOUND|getaddrinfo|ภายใน/.test(all), false, `รั่ว ${all.slice(0, 200)}`);
  });
  await st("N-6", "3xx ไปที่อยู่ภายใน ⇒ OK + REDIRECT_302 · ไม่ตาม (1 คำขอ) · ไม่ลองซ้ำ", async () => {
    await reset(); const h = await hook(); const inner = newHost(); BEHAVE.set(h.host, { status: 302, location: `https://${inner}:${PORT}/admin` }); const { e } = await fire("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); await run({ now: new Date(Date.now() + DAY) }); const r = R((await rowsOf(e.id))[0]); eq([r.status, r.lastError, num(r.responseCode), hitsOf(h.host).length, hitsOf(inner).length], ["OK", "REDIRECT_302", 302, 1, 0], "redirect");
  });

  await st("N-7", "เวลาตอบของปุ่มทดสอบเมื่อ CONNECT ≥ 2 วิ ทุกสาเหตุ (ปลายทางภายใน · ปฏิเสธการต่อ · ไม่มีชื่อ) — วัดเครือข่ายจากเวลาไม่ได้ · ตัวบวก: ส่งถึงตอบเร็วกว่า 2 วิ", async () => {
    await reset(); const h = await hook(); const go = async () => { const t = Date.now(); const r = await call("portalTestWebhook", "own", { id: h.id }); return [r.error ?? null, Date.now() - t] as const; }; const okRun = await go(); const got: (readonly [unknown, number])[] = []; closePriv(); got.push(await go()); openPriv(); await q(`UPDATE "AgentWebhook" SET url = $2 WHERE id = $1`, [h.id, `https://${h.host}:1/`]); got.push(await go()); HOSTS.delete(h.host); got.push(await go());
    eq([okRun[0], okRun[1] < 2_000, got.map(([e, ms]) => [e, ms >= 2_000 && ms < 4_000])], [null, true, Array(3).fill(["CONNECT", true])], `เวลา ${fmt([okRun, got])}`);
  });

  // ═══════════════ E ═══════════════
  section("E", "ตัวรับเหตุ (ผ่าน consumers[type] จริง)");
  await st("E-1", "ตัวรับเหตุจองแถวอย่างเดียว: ฮุคช้า 3 วิ × 3 ⇒ consumer จบโดย 0 TCP · แถว PENDING attempts 0 nextAttemptAt ≤ now ต่อฮุค", async () => {
    await reset(); const hs = [await hook(), await hook(), await hook()]; for (const h of hs) BEHAVE.set(h.host, { delay: 3000 }); openPriv(); TCP = 0; const e = await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); await feed(e); const rs = await rowsOf(e.id); eq([TCP, rs.map((r) => [r.status, num(r.attempts), r.eventType, (r.nextAttemptAt as Date)?.getTime() <= Date.now()])], [0, Array(3).fill(["PENDING", 0, e.type, true])], "จองแถว");
  });
  await st("E-2", "กันซ้ำ: เหตุเดียวผ่าน consumer 3 รอบ + พร้อมกัน 4 ⇒ 1 แถวต่อฮุค · ปลายทางได้ 1 ฉบับ · ฮุคที่ไม่สมัครเหตุนี้/ปิดอยู่ = ไม่มีแถว", async () => {
    await reset(); const h = await hook(), no = await hook("own", ["trips.booking.expired"]), off = await hook(); await call("portalUpdateWebhook", "own", { id: off.id, active: false }); const e = await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); for (let i = 0; i < 3; i++) await feed(e); await Promise.all([1, 2, 3, 4].map(() => feed(e))); await run(); await run();
    eq([(await rowsOf(e.id)).map((r) => r.webhookId), hitsOf(h.host).length, hitsOf(no.host).length + hitsOf(off.host).length], [[h.id], 1, 0], "กันซ้ำ");
  });
  await st("E-3", "ยกเลิกการจอง (payload ไม่มี agentAccountId) ไปถูกฮุคของ X · payload ปลอม agentAccountId = Y บนการจองของ X ⇒ ยังไป X เท่านั้น", async () => {
    await reset(); const x = await hook(), y = await hook("yown"); await fire("trips.booking.cancelled", bookingPayload(X1, "CANCELLED")); await fire("trips.booking.travelled", { ...bookingPayload(X1, "TRAVELLED"), agentAccountId: accY }); eq([hitsOf(x.host).map((h) => R(R(JSON.parse(h.body)).data).bookingCode), hitsOf(y.host).length], [[X1.code, X1.code], 0], "ผู้รับ");
  });
  await st("E-4", "แยกบัญชี/ร้าน: การจองของ Y ไป Y เท่านั้น · เหตุ tenantId ร้าน B ที่อ้าง bookingId ของร้าน A ⇒ ไม่มีใครได้ · ฮุคร้าน B (เจ้าของคนเดียวกัน) ไม่ได้เหตุร้าน A", async () => {
    await reset(); const x = await hook(), y = await hook("yown"), b = await hook("own", TYPES, SB); await fire("trips.booking.confirmed", bookingPayload(Yb, "CONFIRMED")); eq([hitsOf(x.host).length, hitsOf(y.host).length, hitsOf(b.host).length], [0, 1, 0], "ของ Y"); const { e } = await fire("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED"), { tenantId: tB }); eq([(await rowsOf(e.id)).length, HITS.length], [0, 1], "ข้ามร้าน");
  });
  await st("E-5", "การจองผ่านลิงก์ขาย (X-12 · CHECK TripBooking_link_check กันแถวที่มีทั้งลิงก์และบัญชีอยู่แล้ว) และการจองตรง ⇒ ไม่มีแถว · ตัวบวก: การจองพอร์ทัลของบัญชีเดียวกันได้แถว", async () => {
    await reset(); await hook(); const n: number[] = []; for (const b of [{ id: String(LINK.id) }, DIR, X0]) { const { e } = await fire("trips.booking.confirmed", bookingPayload(b, "CONFIRMED")); n.push((await rowsOf(e.id)).length); } eq(n, [0, 0, 1], "ลิงก์/ตรง/พอร์ทัล");
  });
  await st("E-6", "การจอง Liveaboard และ hold บนรอบ Liveaboard ⇒ ไม่มีแถว (กติกาเดียวกับ API รอบ b · จนถึง L1.12)", async () => {
    await reset(); await hook(); const a = await fire("trips.booking.confirmed", bookingPayload(LVB, "CONFIRMED")); const hid = rid("hl"); await cloneRow("TripHold", f.holdId, { id: hid, departureId: dLvb, idempotencyKey: `qc-${hex(8)}`, status: "EXPIRED" }); const c = await fire("trips.hold.expired", { holdId: hid, departureId: dLvb, qty: 2, channel: "AGENT_PORTAL", agentAccountId: accX }); eq([(await rowsOf(a.e.id)).length, (await rowsOf(c.e.id)).length], [0, 0], "Liveaboard");
  });
  await st("E-7", "(CQ3) hold/คำขอ: hold เดี่ยวหมดเวลา ⇒ 1 ฉบับ (วัน/สินค้า/จำนวน) · hold ของการจอง และ hold ของคำขอ ⇒ ไม่ส่ง hold.expired · agency.request.decided และ .expired ⇒ ส่งพร้อม requestStatus", async () => {
    await reset(); const h = await hook(); const H = R((await q(`SELECT h.purpose, h."bookingId", d."localDate"::text AS d, d."productId" FROM "TripHold" h JOIN "TripDeparture" d ON d.id = h."departureId" WHERE h.id = $1`, [f.holdId]))[0]); eq([H.purpose, H.bookingId], ["AGENT_HOLD", null], "ฟิกซ์เจอร์ hold"); const bh = rid("hb"); await cloneRow("TripHold", f.holdId, { id: bh, bookingId: X0.id, purpose: "PAYMENT", idempotencyKey: `qc-${hex(8)}`, status: "EXPIRED" });
    const hp = (id: string) => ({ holdId: id, departureId: f.dep.P4, qty: 2, channel: "AGENT_PORTAL", agentAccountId: accX }); for (const id of [f.holdId, bh, String(reqRow.holdId)]) await fire("trips.hold.expired", hp(id)); await fire("agency.request.decided", { requestId: reqRow.id, status: "REJECTED" }); await fire("agency.request.expired", { requestId: reqRow.id });
    const bs = hitsOf(h.host).map((x) => R(JSON.parse(x.body))); eq(bs.map((x) => x.type), ["trips.hold.expired", "agency.request.decided", "agency.request.expired"], "ฉบับ"); const d0 = R(bs[0]?.data); eq([d0.travelDate, d0.productId, d0.pax, R(bs[1]?.data).requestStatus, R(bs[2]?.data).requestStatus, R(bs[1]?.data).pax], [String(H.d).slice(0, 10), H.productId, 2, "REJECTED", "EXPIRED", 3], "ข้อมูล"); await q(`DELETE FROM "TripHold" WHERE id = $1`, [bh]);
  });
  await st("E-8", "อีเมลเดิมไม่ถดถอย: เหตุ trips.booking.cancelled + ฐานฮุคเสีย (secretBox พัง · ปลายทางล่ม) ⇒ consumer ไม่โยน · ServiceMessageLog ของ agent-notify ยังเกิดต่อผู้รับ · cancel_choice_offered recipient CUSTOMER ⇒ ไม่มีแถวฮุค", async () => {
    await reset(); const h = await hook(); await q(`UPDATE "AgentWebhook" SET "secretBox" = 'broken' WHERE id = $1`, [h.id]); const c = await clone("N", { status: "CANCELLED", cancelledAt: new Date() }); const { e } = await fire("trips.booking.cancelled", bookingPayload(c, "CANCELLED")); const ml = num(R((await q(`SELECT count(*)::int AS n FROM "ServiceMessageLog" WHERE "tenantId" = $1 AND "dedupeKey" LIKE $2`, [tA, `agency:${c.id}:%`]))[0]).n); ok(ml >= 2, `แถวอีเมล ${ml}`); eq((await rowsOf(e.id)).length, 1, "แถวฮุค");
    const o = await fire("trips.booking.cancel_choice_offered", { bookingId: X0.id, departureId: X0.departureId, options: [], recipient: "CUSTOMER", agentAccountId: accX, paidSatang: 5 }); eq((await rowsOf(o.e.id)).length, 0, "CUSTOMER");
  });
  await st("E-9", "ไม่โยนกับเหตุเพี้ยน: payload null/ไม่มี id/id ไม่มีจริง/ชนิดอื่น · ไม่มีแถว · บัญชี SUSPENDED หรือสวิตช์ปิด ⇒ ไม่มีแถว", async () => {
    await reset(); await hook(); needConsumer(); const on = AG.onAgentWebhookEvent as AnyFn; const ids: string[] = [];
    for (const [t, p] of [["trips.booking.confirmed", null], ["trips.booking.confirmed", {}], ["trips.booking.confirmed", { bookingId: "nope" }], ["trips.hold.expired", { holdId: 5 }], ["agency.request.decided", { requestId: "x'; --" }], ["trips.payment.received", { bookingId: X0.id }]] as const) { const e = await mkEvt(t, R(p)); ids.push(e.id); await on({ ...e, payload: p }); }
    try { await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED' WHERE id = $1`, [accX]); const e = await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); ids.push(e.id); await on(e); } finally { await q(`UPDATE "AgentAccount" SET status = 'ACTIVE' WHERE id = $1`, [accX]); }
    await setSwitch(tA, "AGENT", accX, false); const e = await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); ids.push(e.id); await on(e); eq(num(R((await q(`SELECT count(*)::int AS n FROM "AgentWebhookDelivery" WHERE "eventId" = ANY($1::text[])`, [ids]))[0]).n), 0, "แถว");
  });

  await st("E-10", "ส่วน webhook โยนทั้งก้อน (อ่าน id ของเหตุแล้วโยน) ⇒ consumer ไม่โยน · อีเมลเอเจนซี่ยังเกิด · ไม่มีแถวฮุค", async () => {
    await reset(); await hook(); const c = await clone("T", { status: "CANCELLED", cancelledAt: new Date() }); const e = await mkEvt("trips.booking.cancelled", bookingPayload(c, "CANCELLED")); let boom = 0;
    const bad = new Proxy(e, { get: (t, k) => { if (k === "id") { boom++; throw new Error("boom"); } return Reflect.get(t, k) as unknown; } }); let threw: string | null = null; try { await consumers[e.type](bad); } catch (x) { threw = errMsg(x); }
    const ml = num(R((await q(`SELECT count(*)::int AS n FROM "ServiceMessageLog" WHERE "tenantId" = $1 AND "dedupeKey" LIKE $2`, [tA, `agency:${c.id}:%`]))[0]).n); eq([threw, boom > 0, ml >= 2, (await rowsOf(e.id)).length], [null, true, true, 0], `แถวอีเมล ${ml}`);
  });

  // ═══════════════ P ═══════════════
  section("P", "body ที่ออกนอกระบบ");
  await st("P-1", "ทุกเหตุ 9 ชนิด: ชุดคีย์ body เคร่ง · data ⊆ 8 ช่องอนุญาต · สแกนลึกไม่มีคีย์ต้องห้าม · ไม่มีค่า id ภายใน (ร้าน/หน่วย/บัญชี/การจอง/รอบ/hold/คำขอ) ชื่อ เบอร์ ยอดเงิน · รวมหัวคำขอ", async () => {
    await reset(); const h = await hook(); const PAY: Record<string, Rec> = Object.fromEntries(TYPES.map((t) => [t, bookingPayload(X0, "CONFIRMED")])); PAY["trips.booking.cancel_choice_offered"] = { bookingId: X0.id, departureId: X0.departureId, options: ["REFUND"], recipient: "AGENT", agentAccountId: accX, paidSatang: 777_123, agencyRemitSatang: 777_124 }; PAY["trips.hold.expired"] = { holdId: f.holdId, departureId: f.dep.P4, qty: 2, channel: "AGENT_PORTAL", agentAccountId: accX }; PAY["agency.request.decided"] = { requestId: reqRow.id, status: "APPROVED" }; PAY["agency.request.expired"] = { requestId: reqRow.id };
    for (const t of TYPES) await fire(t, PAY[t]); const hs = hitsOf(h.host); eq(hs.map((x) => x.headers["x-shark-event"]), TYPES, "ครบ 9"); const bad: string[] = [];
    for (const x of hs) { const b = R(JSON.parse(x.body)); if (!isDeepStrictEqual(Object.keys(b).sort(), BODY_KEYS)) bad.push(`${b.type} คีย์ ${Object.keys(b)}`); for (const k of Object.keys(R(b.data))) if (!DATA_KEYS.has(k)) bad.push(`${b.type}.data.${k}`); bad.push(...forbiddenIn(b)); const all = x.body + JSON.stringify(x.headers) + x.path; for (const v of [tA, uA, accX, X0.id, X0.departureId, f.holdId, f.dep.P4, String(reqRow.id), PII.booker, PII.bookerPhone, "777123", "2100000"]) if (all.includes(v)) bad.push(`${b.type} มีค่า ${v}`); } eq(bad, [], "ของต้องห้าม");
  });
  await st("P-2", "(CQ2) ค่าตรงแถว: v 1 · id = OutboxEvent.id · shop slug · occurredAt = เวลาของเหตุ · bookingCode agentRef travelDate productId pax status", async () => {
    await reset(); const h = await hook(); const at = new Date(Date.now() - 7 * MIN); const { e } = await fire("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED"), { createdAt: at }); const b = R(JSON.parse(hitsOf(h.host)[0]?.body ?? "{}")); const d = { ...R(b.data) }; for (const k of Object.keys(d)) if (d[k] === null) delete d[k];
    eq({ ...b, data: d }, { v: 1, id: e.id, type: e.type, shop: SA, occurredAt: at.toISOString(), data: { bookingCode: X0.code, agentRef: "PTD-2291", status: "CONFIRMED", travelDate: X0.travelDate, productId: X0.productId, pax: X0.pax } }, "body");
  });
  await st("P-3", "status = ของเหตุ: confirmed ที่ส่งหลังการจองถูกยกเลิกในฐาน ยังบอก CONFIRMED", async () => {
    await reset(); const h = await hook(); const c = await clone("S", {}); const e = await mkEvt("trips.booking.confirmed", bookingPayload(c, "CONFIRMED")); await feed(e); await q(`UPDATE "TripBooking" SET status = 'CANCELLED', "cancelledAt" = now() WHERE id = $1`, [c.id]); await run(); eq(R(R(JSON.parse(hitsOf(h.host)[0]?.body ?? "{}")).data).status, "CONFIRMED", "status");
  });

  // ═══════════════ D ═══════════════
  section("D", "งานส่ง (ลายเซ็น · ลองซ้ำ · DEAD/ปิดฮุค · พร้อมกัน · งบ/สัญญาณ)");
  await st("D-1", "ลายเซ็น: POST json · V2 = hmac(secret, ts.body) · V1 = hmac(secret, body) · ts ห่างจากเวลาจริง ≤ 60 วิ · secret/เลขบัญชีไม่อยู่ในคำขอ · แถว OK responseCode 200 lastError null · lastDeliveredAt ตั้ง", async () => {
    await reset(); const h = await hook(); const { e, r } = await fire("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); const x = hitsOf(h.host)[0]; ok(x, `ไม่ถึง ${fmt(r)}`); const ts = x.headers["x-shark-timestamp"]; eq([x.method, /^application\/json/.test(x.headers["content-type"]), x.headers["x-shark-signature-v2"], x.headers["x-shark-signature"], x.headers["x-shark-event-id"], Math.abs(Number(ts) - x.at / 1000) <= 60, (x.body + JSON.stringify(x.headers)).includes(h.secret)], ["POST", true, hmac(h.secret, `${ts}.${x.body}`), hmac(h.secret, x.body), e.id, true, false], "คำขอ");
    const d = R((await rowsOf(e.id))[0]); eq([d.status, num(d.responseCode), d.lastError, num(d.attempts), !!(await hookRow(h.id)).lastDeliveredAt, num(r.sent)], ["OK", 200, null, 1, true, 1], "แถว");
  });
  await st("D-2", "ส่งซ้ำ: ก่อนถึงเวลาไม่ยิง · ถึงเวลายิงด้วย Event-Id และ body.id เดิม body ชุดเดิม ลายเซ็นใหม่ถูกต้อง · สำเร็จแล้วไม่ยิงอีก", async () => {
    await reset(); const h = await hook(); BEHAVE.set(h.host, { status: 503 }); const n0 = Date.now(); const { e } = await fire("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); await run({ now: new Date(n0 + MIN) }); eq(hitsOf(h.host).length, 1, "ก่อนเวลา"); BEHAVE.delete(h.host); await run({ now: new Date(n0 + 3 * MIN) }); await run({ now: new Date(n0 + DAY) }); const [a, b, ...rest] = hitsOf(h.host); ok(b, "ไม่ส่งซ้ำ"); eq([rest.length, b.headers["x-shark-event-id"], a.headers["x-shark-event-id"], b.body === a.body, b.headers["x-shark-signature-v2"]], [0, e.id, e.id, true, hmac(h.secret, `${b.headers["x-shark-timestamp"]}.${b.body}`)], "ส่งซ้ำ");
  });
  await st("D-3", "(CQ5) backoff 2/5/15/60 นาที แล้ว DEAD ครั้งที่ 5 · lastError อยู่ในชุดปิด (HTTP_500 · TIMEOUT ที่ตอบช้าเกิน 5 วิ) · DEAD ไม่ถูกหยิบอีก", async () => {
    await reset(); const h = await hook(); BEHAVE.set(h.host, { status: 500 }); let now = Date.now(); openPriv(); const e = await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); await feed(e); const gaps: number[] = []; const seen: string[] = [];
    for (let i = 0; i < 5; i++) { if (i === 1) BEHAVE.set(h.host, { delay: 8000 }); else BEHAVE.set(h.host, { status: 500 }); now += i ? gaps[i - 1] * MIN + 5_000 : 5_000; await run({ now: new Date(now) }); const r = R((await rowsOf(e.id))[0]); seen.push(`${r.status}:${r.attempts}:${r.lastError}`); ok(ERR_RE.test(String(r.lastError)), `lastError ${r.lastError}`); if (r.status === "FAILED") gaps.push(Math.round(((r.nextAttemptAt as Date).getTime() - now) / MIN)); }
    eq([gaps, seen], [[2, 5, 15, 60], ["FAILED:1:HTTP_500", "FAILED:2:TIMEOUT", "FAILED:3:HTTP_500", "FAILED:4:HTTP_500", "DEAD:5:HTTP_500"]], "ลำดับ"); const n = hitsOf(h.host).length; await run({ now: new Date(now + 5 * DAY) }); eq([hitsOf(h.host).length, num((await hookRow(h.id)).failCount)], [n, 1], "หลัง DEAD");
  });
  /** ทำให้แถวของเหตุเหลือครั้งสุดท้าย */
  const lastTry = async (h: Hook, status: number) => { const e = await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); await feed(e); await q(`UPDATE "AgentWebhookDelivery" SET status = 'FAILED', attempts = 4, "nextAttemptAt" = now() - interval '1 minute' WHERE "eventId" = $1`, [e.id]); BEHAVE.set(h.host, { status }); await run(); return e; };
  await st("D-4", "ปิดอัตโนมัติ: DEAD 2 → OK ⇒ failCount 0 · DEAD ติดกัน 3 ⇒ active=false disabledAt ตั้ง · แถวค้างของฮุค = DEAD/CLOSED ไม่ยิง · เปิดใหม่ ⇒ failCount 0 disabledAt null ส่งได้", async () => {
    await reset(); const h = await hook(); openPriv(); await lastTry(h, 500); await lastTry(h, 500); eq(num((await hookRow(h.id)).failCount), 2, "2 DEAD"); await lastTry(h, 200); eq([num((await hookRow(h.id)).failCount), (await hookRow(h.id)).active], [0, true], "รีเซ็ต"); await lastTry(h, 500); await lastTry(h, 500);
    const wait = await mkEvt("trips.booking.changed", bookingPayload(X1, "CONFIRMED")); await feed(wait); await q(`UPDATE "AgentWebhookDelivery" SET "nextAttemptAt" = now() + interval '30 minutes' WHERE "eventId" = $1`, [wait.id]); await lastTry(h, 500); const row = await hookRow(h.id); eq([row.active, !!row.disabledAt], [false, true], "ปิด"); const n = hitsOf(h.host).length; await run({ now: new Date(Date.now() + DAY) }); const w = R((await rowsOf(wait.id))[0]); eq([w.status, w.lastError, hitsOf(h.host).length], ["DEAD", "CLOSED", n], "แถวค้าง");
    eq((await call("portalUpdateWebhook", "own", { id: h.id, active: true })).ok, true, "เปิดใหม่"); const r2 = await hookRow(h.id); eq([r2.active, r2.disabledAt, num(r2.failCount)], [true, null, 0], "ล้างค่า"); BEHAVE.delete(h.host); await fire("trips.booking.changed", bookingPayload(X0, "CONFIRMED")); eq(hitsOf(h.host).length, n + 1, "ส่งได้");
  });
  await st("D-5", "งานซ้อนกัน 4 ตัว (route + crontab) บน 6 แถว ⇒ แต่ละแถวส่งครั้งเดียว · attempts 1", async () => {
    await reset(); const hs = [await hook(), await hook()]; for (const h of hs) BEHAVE.set(h.host, { delay: 150 }); openPriv(); const ev: Evt[] = []; for (let i = 0; i < 3; i++) { const e = await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); ev.push(e); await feed(e); } await Promise.all([1, 2, 3, 4].map(() => run())); await run(); const ids = HITS.map((x) => `${x.host}|${x.headers["x-shark-event-id"]}`); const rows = (await Promise.all(ev.map((e) => rowsOf(e.id)))).flat(); eq([ids.length, new Set(ids).size, rows.map((r) => `${r.status}:${r.attempts}`)], [6, 6, Array(6).fill("OK:1")], "ซ้อน");
  });
  await st("D-6", "ระหว่างรอ: ปิดฮุค · ปิดสวิตช์ · ระงับบัญชี ⇒ DEAD/CLOSED 0 คำขอ ไม่นับ failCount · แถว outbox หาย ⇒ DEAD/EVENT_GONE", async () => {
    const one = async (act: () => Promise<unknown>, undo: () => Promise<unknown>, noRow = false) => { await reset(); const h = await hook(); openPriv(); const e = await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED"), { noRow }); await feed(e); eq((await rowsOf(e.id)).length, 1, "ตัวบวก"); try { await act(); await run(); } finally { await undo(); } const r = R((await rowsOf(e.id))[0]); return [r.status, r.lastError, hitsOf(h.host).length, num((await hookRow(h.id)).failCount)]; };
    const nop = async () => undefined; const got = [await one(() => q(`UPDATE "AgentWebhook" SET active = false WHERE "agentAccountId" = $1`, [accX]), nop), await one(() => setSwitch(tA, "AGENT", accX, false), nop), await one(() => q(`UPDATE "AgentAccount" SET status = 'SUSPENDED' WHERE id = $1`, [accX]), () => q(`UPDATE "AgentAccount" SET status = 'ACTIVE' WHERE id = $1`, [accX])), await one(nop, nop, true)];
    eq(got, [["DEAD", "CLOSED", 0, 0], ["DEAD", "CLOSED", 0, 0], ["DEAD", "CLOSED", 0, 0], ["DEAD", "EVENT_GONE", 0, 0]], "ระหว่างรอ");
  });
  await st("D-7", "(CQ1) ผู้สร้างฮุคถูกลดเป็น SALES / ออกจากทีม ⇒ ฮุคยังส่ง (เป็นของบัญชี) · ผู้สร้างเดิมจัดการไม่ได้ · OWNER ลบได้", async () => {
    await reset(); const h = await hook("adm"); try { await q(`UPDATE "AgentAccountMember" SET role = 'SALES' WHERE "agentUserId" = $1`, [uid.adm]); await fire("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); await q(`UPDATE "AgentAccountMember" SET active = false WHERE "agentUserId" = $1`, [uid.adm]); await fire("trips.booking.changed", bookingPayload(X0, "CONFIRMED")); eq([hitsOf(h.host).length, (await call("portalDeleteWebhook", "adm", { id: h.id })).ok, (await call("portalDeleteWebhook", "own", { id: h.id })).ok], [2, false, true], "ผู้สร้าง"); } finally { await q(`UPDATE "AgentAccountMember" SET role = 'ADMIN', active = true WHERE "agentUserId" = $1`, [uid.adm]); }
  });
  await st("D-8", "กุญแจกล่องลับหาย/คนละค่าตอนส่ง ⇒ 0 คำขอ · ไม่ DEAD · attempts ไม่เพิ่มถาวร · OpsEvent ERROR · คืนกุญแจ ⇒ ส่งได้", async () => {
    await reset(); const h = await hook(); openPriv(); const e = await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); await feed(e); const k = process.env.INTEGRATIONS_CREDENTIALS_KEY; const t = new Date(); try { process.env.INTEGRATIONS_CREDENTIALS_KEY = "z".repeat(40); for (let i = 0; i < 6; i++) await run({ now: new Date(Date.now() + i * 10 * MIN) }); } finally { process.env.INTEGRATIONS_CREDENTIALS_KEY = k; } const r = R((await rowsOf(e.id))[0]); ok(r.status === "PENDING" || r.status === "FAILED", `สถานะ ${r.status}`); const ops = num(R((await q(`SELECT count(*)::int AS n FROM "OpsEvent" WHERE level::text = 'ERROR' AND "createdAt" >= $1 AND "tenantId" = $2`, [t, tA]))[0]).n); eq([num(r.attempts), HITS.length, ops >= 1, num((await hookRow(h.id)).failCount)], [0, 0, true, 0], "ไม่เผาครั้ง"); await run({ now: new Date(Date.now() + 2 * HOUR) }); eq(hitsOf(h.host).length, 1, "คืนกุญแจ");
  });
  await st("D-9", "สัญญาณ/เส้นตาย: signal ถูก abort หรือ deadline เหลือ 1 วิ ⇒ 0 คำขอ แถวคง PENDING · อ่านเฉพาะ tenantIds ที่ให้", async () => {
    await reset(); const h = await hook(); openPriv(); const e = await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); await feed(e); const ac = new AbortController(); ac.abort(); await run({ signal: ac.signal }); await run({ deadline: Date.now() + 1000 }); await run({ tenantIds: [tB] }); const r = R((await rowsOf(e.id))[0]); eq([hitsOf(h.host).length, r.status, num(r.attempts)], [0, "PENDING", 0], "ไม่เริ่ม"); await run(); eq(hitsOf(h.host).length, 1, "ตัวบวก");
  });
  await st("D-10", "ฮุคช้าไม่ถ่วงฮุคอื่น: X มี 8 แถวปลายทางค้าง · Y มี 1 แถวเข้าคิวทีหลัง · รอบเดียวงบ 12 วิ ⇒ Y ได้ ภายใน 12 วิ + X ถูกยิงไม่เกิน 1–2 ครั้งในรอบ", async () => {
    await reset(); const x = await hook(), y = await hook("yown"); BEHAVE.set(x.host, { delay: 9000 }); openPriv(); for (let i = 0; i < 8; i++) await feed(await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED"))); await feed(await mkEvt("trips.booking.confirmed", bookingPayload(Yb, "CONFIRMED"))); const t = Date.now(); await run({ deadline: t + 12_000 }); const ms = Date.now() - t; ok(hitsOf(y.host).length === 1 && ms <= 13_000 && hitsOf(x.host).length <= 2, `Y ${hitsOf(y.host).length} · X ${hitsOf(x.host).length} · ${ms} ms`);
  });
  await st("D-11", "เพดานต่อรอบ: 130 แถวค้าง (3 ฮุค X + 3 ฮุค Y) ⇒ หยิบ ≤ 100 ต่อรอบ · ≤ 10 ต่อฮุค · more:true · รอบต่อไปส่งต่อจนหมดโดยไม่ซ้ำ", async () => {
    await reset(); const hs = [await hook(), await hook(), await hook(), await hook("yown"), await hook("yown"), await hook("yown")]; openPriv(); const e = Array.from({ length: 22 }, () => ({ x: rid("bulkx"), y: rid("bulky") })); // กลไก (A2.4 c1): แถวของฮุค Y ต้องเป็นเหตุของการจอง Y — เดิมใช้เหตุของ X0 กับฮุคของ Y ซึ่งตัวส่งที่ตรวจบัญชีซ้ำปฏิเสธถูกต้อง (CLOSED)
    for (const [id, b] of e.flatMap((z) => [[z.x, X0], [z.y, Yb]] as const)) await ins("OutboxEvent", { id, tenantId: tA, unitId: uA, type: "trips.booking.confirmed", payload: bookingPayload(b, "CONFIRMED"), idempotencyKey: `qc:${id}`, status: "DONE", createdAt: new Date() }); let n = 0; for (const z of e) for (const [k, h] of hs.entries()) if (n < 130) { n++; await ins("AgentWebhookDelivery", { tenantId: tA, webhookId: h.id, eventId: k < 3 ? z.x : z.y, eventType: "trips.booking.confirmed", status: "PENDING", attempts: 0, nextAttemptAt: new Date(Date.now() - MIN) }); }
    if (typeof AG.runAgentWebhookDeliveries !== "function") nb("agency.runAgentWebhookDeliveries"); const r = await run(); const per = hs.map((h) => hitsOf(h.host).length); ok(num(r.scanned) <= 100 && HITS.length > 0 && HITS.length <= 100 && per.every((c) => c <= 10) && r.more === true, `รอบแรก ${fmt(r)} ${per}`); for (let i = 0; i < 12 && HITS.length < 130; i++) await run(); eq([HITS.length, new Set(HITS.map((x) => `${x.host}|${x.headers["x-shark-event-id"]}`)).size], [130, 130], "ครบไม่ซ้ำ");
  });
  await st("D-12", "(CQ6) ประวัติ: แถว OK/DEAD เก่ากว่า 30 วันถูกลบโดยงานในนาทีแรกของชั่วโมง (นาทีอื่นไม่ลบ) · อายุ 29 วันและแถวที่ยังรอส่งไม่ถูกลบ · รายการล่าสุด ≤ 20 รูปตามสัญญา", async () => {
    await reset(); const h = await hook(); const mk = (status: string, days: number, extra: Rec = {}) => ins("AgentWebhookDelivery", { id: rid("dl"), tenantId: tA, webhookId: h.id, eventId: rid("old"), eventType: "trips.booking.confirmed", status, attempts: 1, createdAt: new Date(Date.now() - days * DAY), updatedAt: new Date(Date.now() - days * DAY), ...extra }); const o1 = await mk("OK", 31), o2 = await mk("DEAD", 40), k1 = await mk("OK", 29), k2 = await mk("PENDING", 31, { nextAttemptAt: new Date(Date.now() + HOUR) }); const h0 = Math.floor(Date.now() / HOUR) * HOUR; const left = async () => num(R((await q(`SELECT count(*)::int AS n FROM "AgentWebhookDelivery" WHERE id = ANY($1::text[])`, [[o1, o2, k1, k2]]))[0]).n); await run({ now: new Date(h0 - 30 * MIN) }); eq(await left(), 4, "นาทีอื่นไม่ล้าง (r1 m4)"); await run({ now: new Date(h0) }); eq((await q(`SELECT id FROM "AgentWebhookDelivery" WHERE id = ANY($1::text[]) ORDER BY id`, [[o1, o2, k1, k2]])).map((r) => r.id), [k1, k2].sort(), "ลบ"); for (let i = 0; i < 22; i++) await mk("OK", 1); const l = await call("portalWebhookDeliveries", "own", { id: h.id }); eq([A(l.items).length, Object.keys(A(l.items)[0]).sort()], [20, ["at", "attempts", "error", "eventId", "responseCode", "status", "type"]], "รายการ");
  });

  await st("D-13", "แถวของฮุค Y ที่อ้างเหตุของการจอง X (แถวผิดเจ้าของ) ⇒ DEAD/CLOSED · 0 คำขอ · failCount 0", async () => {
    await reset(); const y = await hook("yown"); openPriv(); const e = await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); await ins("AgentWebhookDelivery", { id: rid("dl"), tenantId: tA, webhookId: y.id, eventId: e.id, eventType: e.type, status: "PENDING", attempts: 0, nextAttemptAt: new Date(Date.now() - 1000) }); await run(); const d = R((await rowsOf(e.id))[0]); eq([d.status, d.lastError, HITS.length, num((await hookRow(y.id)).failCount)], ["DEAD", "CLOSED", 0, 0], "ข้ามบัญชี");
  });
  /** ปลายทาง TLS ดิบ: ตอบ 101 แล้วนิ่ง (Node ปิด socket โดยไม่ยิง response/error) */
  const tlsM = await import("node:tls"); const rawSocks = new Set<import("node:tls").TLSSocket>();
  const rawSrv = tlsM.createServer({ cert: CERT, key: KEY }, (s) => { rawSocks.add(s); s.on("error", () => undefined); s.once("data", () => s.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: x\r\nConnection: Upgrade\r\n\r\n")); });
  await new Promise<void>((r) => rawSrv.listen(0, "127.0.0.1", r)); const RAWPORT = (rawSrv.address() as { port: number }).port;
  /** รอผลไม่เกิน ms · ไม่จบ = null */
  const within = async <V,>(p: Promise<V>, ms: number): Promise<{ v: V | null; ms: number }> => { const t = Date.now(); let tm: NodeJS.Timeout | undefined; const v = await Promise.race([p, new Promise<null>((r) => { tm = setTimeout(() => r(null), ms); })]); clearTimeout(tm); return { v, ms: Date.now() - t }; };
  await st("D-14", "ปลายทางตอบ 101 Switching Protocols ⇒ งานส่ง · ส่งซ้ำครั้งสุดท้าย · ปุ่มทดสอบ จบ ≤ 8 วิ เป็น CONNECT (FAILED นับครั้ง → DEAD นับ failCount) · ฮุคอื่นได้ข่าวในรอบเดียวกัน", async () => {
    await reset(); const x = await hook(), y = await hook("yown"); await q(`UPDATE "AgentWebhook" SET url = $2 WHERE id = $1`, [x.id, `https://${x.host}:${RAWPORT}/`]); openPriv(); const e = await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); await feed(e); await feed(await mkEvt("trips.booking.confirmed", bookingPayload(Yb, "CONFIRMED")));
    const one = async (o: Rec = {}) => within(run({ deadline: Date.now() + 12_000, ...o }), 15_000); const a = await one(); ok(a.v !== null && a.ms <= 8_000, `งานส่งไม่จบใน ${a.ms} มิลลิวิ`); let d = R((await rowsOf(e.id))[0]); eq([d.status, num(d.attempts), d.lastError, d.responseCode, hitsOf(y.host).length], ["FAILED", 1, "CONNECT", null, 1], "ครั้งแรก");
    await q(`UPDATE "AgentWebhookDelivery" SET attempts = 4, "nextAttemptAt" = now() - interval '1 minute' WHERE "eventId" = $1`, [e.id]); const b = await one(); ok(b.v !== null && b.ms <= 8_000, `ส่งซ้ำไม่จบใน ${b.ms} มิลลิวิ`); d = R((await rowsOf(e.id))[0]); eq([d.status, num(d.attempts), d.lastError, num((await hookRow(x.id)).failCount)], ["DEAD", 5, "CONNECT", 1], "ครั้งสุดท้าย");
    const t = await within(call("portalTestWebhook", "own", { id: x.id }), 15_000); ok(t.v !== null && t.ms <= 8_000, `ปุ่มทดสอบไม่จบใน ${t.ms} มิลลิวิ`); eq([t.v!.delivered, t.v!.error, t.v!.responseCode], [false, "CONNECT", null], "ปุ่มทดสอบ");
  });
  await st("D-17", "ตัวส่งกลางไม่จบจริง (ตัดผู้ฟัง upgrade/close + ปลายทาง 101) ⇒ ตัวจับเวลาชั้นนอกของ sendOnce ตัดเอง: งานส่ง · ปุ่มทดสอบ จบ ≤ 8 วิ เป็น TIMEOUT · ตัวควบคุม: ตัวส่งเปล่ายังค้างเกิน 8 วิ", async () => {
    await reset(); const x = await hook(); const url = `https://${x.host}:${RAWPORT}/`; await q(`UPDATE "AgentWebhook" SET url = $2 WHERE id = $1`, [x.id, url]); openPriv(); const e = await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); await feed(e);
    const W = (await import("@/lib/webhooks/service")) as unknown as Rec; hangSender = true; hangMuted = 0;
    try {
      const raw = await within((W.outboundFetch as AnyFn)(url, { method: "POST", body: "x", timeoutMs: 5000 }, { transport: "pinned" }).then(() => "จบ", () => "จบ"), 8_000); eq([raw.v, hangMuted], [null, 2], "ตัวควบคุม: ตัวส่งต้องค้างจริง");
      const a = await within(run({ deadline: Date.now() + 12_000 }), 15_000); ok(a.v !== null && a.ms <= 8_000, `งานส่งไม่จบใน ${a.ms} มิลลิวิ`); const d = R((await rowsOf(e.id))[0]); eq([d.status, num(d.attempts), d.lastError, d.responseCode], ["FAILED", 1, "TIMEOUT", null], "งานส่ง");
      const t = await within(call("portalTestWebhook", "own", { id: x.id }), 15_000); ok(t.v !== null && t.ms <= 8_000, `ปุ่มทดสอบไม่จบใน ${t.ms} มิลลิวิ`); eq([t.v!.delivered, t.v!.error, t.v!.responseCode], [false, "TIMEOUT", null], "ปุ่มทดสอบ");
    } finally { hangSender = false; }
  });
  await st("D-15", "ฮุคช้าแต่สำเร็จ 5 ตัว/3 บัญชี (ตอบ 200 ใน 4.95 วิ · คิวละ 6 แถวเก่า) ⇒ บัญชีที่ 4 ได้ข่าวภายใน 2 รอบ · รอบต่อ ๆ ไปข่าวใหม่ของบัญชีที่ 4 ได้ก่อนแถวพักของฮุคช้า · ฮุคช้ายังได้ส่งต่อเนื่อง", async () => {
    await reset(); const mkAcc = async (tag: string) => { const idn = rid("idn"); await ins("AgentIdentity", { id: idn, displayName: `a21bqc ${tag}`, publicCode: `AG-${Array.from(randomBytes(6)).map((x) => AL[x % AL.length]).join("")}`, status: "ACTIVE" }); const acc = rid(`acc${tag}`); await cloneRow("AgentAccount", accY, { id: acc, identityId: idn, code: `Q${tag}${hex(2)}`.toUpperCase(), partyId: rid("party") }); await ins("AgentBalance", { agentAccountId: acc, tenantId: tA }); await mkUser(tA, acc, idn, `${tag}own`, "OWNER"); await setSwitch(tA, "AGENT", acc, true); return clone(tag.toUpperCase(), { agentAccountId: acc, agentRef: tag }); };
    const Zb = await mkAcc("z"), Wb = await mkAcc("w"); const z = await hook("zown"); const slow: [Hook, string][] = [[await hook(), X0.id], [await hook(), X0.id], [await hook("yown"), Yb.id], [await hook("yown"), Yb.id], [await hook("wown"), Wb.id]]; for (const [h] of slow) BEHAVE.set(h.host, { delay: 4_950 }); openPriv();
    const old = new Date(Date.now() - 30 * MIN); for (const [h, b] of slow) for (let i = 0; i < 6; i++) { const id = rid("sl"); await ins("OutboxEvent", { id, tenantId: tA, unitId: uA, type: "trips.booking.confirmed", payload: bookingPayload({ id: b }, "CONFIRMED"), idempotencyKey: `qc:${id}`, status: "DONE", createdAt: old }); await ins("AgentWebhookDelivery", { id: rid("dl"), tenantId: tA, webhookId: h.id, eventId: id, eventType: "trips.booking.confirmed", status: "PENDING", attempts: 0, nextAttemptAt: old, createdAt: old }); }
    await feed(await mkEvt("trips.booking.confirmed", bookingPayload(Zb, "CONFIRMED"))); const seen: unknown[] = []; const go = async (now: number) => { await run({ now: new Date(now), deadline: Date.now() + 12_000 }); seen.push([hitsOf(z.host).length, slow.map(([h]) => hitsOf(h.host).length)]); }; const t0 = Date.now();
    await go(Date.now()); await go(Date.now()); INFO.push(`D-15: [Z, ช้า×5] ต่อรอบ ${fmt(seen)}`); eq(hitsOf(z.host).length, 1, `Z ใน 2 รอบ ${fmt(seen)}`);
    for (const k of [3, 6]) { const e = await mkEvt("trips.booking.changed", bookingPayload(Zb, "CONFIRMED")); await feed(e); await q(`UPDATE "AgentWebhookDelivery" SET "nextAttemptAt" = $2, "createdAt" = $2 WHERE "eventId" = $1`, [e.id, new Date(t0 + k * MIN)]); await go(t0 + k * MIN); }
    INFO.push(`D-15: หลังรอบ +3/+6 นาที ${fmt(seen)}`); eq([hitsOf(z.host).length, slow.map(([h]) => hitsOf(h.host).length).every((n) => n >= 3)], [3, true], `ต่อเนื่อง ${fmt(seen)}`);
  });
  await st("D-16", "อายุสูงสุดของแถว 72 ชม. นับจากเวลาของเหตุ: 73 ชม. ⇒ DEAD/CLOSED 0 คำขอ failCount 0 · 71 ชม. ⇒ ส่ง · กล่องลับเปิดไม่ได้ + แถวเกิน 72 ชม. ⇒ DEAD/CLOSED (ไม่ค้างตลอด)", async () => {
    await reset(); const h = await hook(); openPriv(); const mk = async (hours: number) => { const at = new Date(Date.now() - hours * HOUR); const e = await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED"), { createdAt: at }); await ins("AgentWebhookDelivery", { id: rid("dl"), tenantId: tA, webhookId: h.id, eventId: e.id, eventType: e.type, status: "PENDING", attempts: 0, nextAttemptAt: at, createdAt: at }); return e; };
    const a = await mk(73), b = await mk(71); await run(); const st1 = async (e: Evt) => { const d = R((await rowsOf(e.id))[0]); return [d.status, d.lastError]; }; eq([await st1(a), await st1(b), hitsOf(h.host).map((x) => x.headers["x-shark-event-id"]), num((await hookRow(h.id)).failCount)], [["DEAD", "CLOSED"], ["OK", null], [b.id], 0], "72 ชม.");
    await q(`UPDATE "AgentWebhook" SET "secretBox" = 'broken' WHERE id = $1`, [h.id]); const c = await mk(73), d = await mk(1); await run(); eq([await st1(c), await st1(d)], [["DEAD", "CLOSED"], ["PENDING", null]], "กล่องเสีย");
  });
  for (const s of rawSocks) s.destroy(); rawSrv.close();

  // ═══════════════ X หนี้ ═══════════════
  section("X", "หนี้จากรอบ b-จอ (ฝั่งบริการ c1)");
  const mkKeyRow = (o: Rec) => ins("AgentApiKey", { id: rid("k"), tenantId: tA, agentAccountId: accX, name: "qc", keyHash: `qc${hex(30)}`, last4: hex(2), scopes: ["read"], createdByAgentUserId: uid.adm, expiresAt: new Date(Date.now() + DAY), ...o });
  await st("X-1", "portalApiKeys: คีย์ active เก่าไม่หลุดรายการเมื่อมีคีย์เพิกถอนใหม่กว่า 201 แถว · active อยู่ก่อนเพิกถอน", async () => {
    await q(`DELETE FROM "AgentApiKey" WHERE "tenantId" = $1`, [tA]); const old = await mkKeyRow({ createdAt: new Date(Date.now() - 9 * DAY) }); await q(`INSERT INTO "AgentApiKey" (id, "tenantId", "agentAccountId", name, "keyHash", last4, scopes, "createdByAgentUserId", "expiresAt", "revokedAt", "createdAt", "updatedAt") SELECT $1::text || g, $2::text, $3::text, 'r', $1::text || 'h' || g, 'abcd', ARRAY['read'], $4::text, now() + interval '1 day', now(), now(), now() FROM generate_series(1, 201) g`, [rid("rk"), tA, accX, uid.adm]);
    const r = R(await (AU.portalApiKeys as AnyFn)(tok.own, { shopSlug: SA })); if (A(r.keys)[0]?.id !== old) nb(`คีย์ active ไม่อยู่ต้นรายการ (พบในรายการ: ${A(r.keys).some((k) => k.id === old)})`);
  });
  await st("X-2", "portalApiKeys: ป้ายจริง usable/whyNot — ใช้ได้ = true/null · เพิกถอน REVOKED · หมดอายุ EXPIRED · ผู้สร้างลดเป็น SALES หรือถูกปิด CREATOR", async () => {
    await q(`DELETE FROM "AgentApiKey" WHERE "tenantId" = $1`, [tA]); const a = await mkKeyRow({}), rv = await mkKeyRow({ revokedAt: new Date() }), ex = await mkKeyRow({ expiresAt: new Date(Date.now() - 1000) }); const get = async () => { const r = R(await (AU.portalApiKeys as AnyFn)(tok.own, { shopSlug: SA })); return Object.fromEntries(A(r.keys).map((k) => [String(k.id), k])); }; const g0 = await get(); if (!("usable" in R(g0[a]))) nb("แถวคีย์ไม่มี usable/whyNot"); const p = (x: Record<string, Rec>, id: string) => [x[id]?.usable, x[id]?.whyNot]; eq([p(g0, a), p(g0, rv), p(g0, ex)], [[true, null], [false, "REVOKED"], [false, "EXPIRED"]], "ป้าย");
    try { await q(`UPDATE "AgentAccountMember" SET role = 'SALES' WHERE "agentUserId" = $1`, [uid.adm]); eq(p(await get(), a), [false, "CREATOR"], "ลดบทบาท"); await q(`UPDATE "AgentAccountMember" SET role = 'ADMIN', active = false WHERE "agentUserId" = $1`, [uid.adm]); eq(p(await get(), a), [false, "CREATOR"], "ถูกปิด"); } finally { await q(`UPDATE "AgentAccountMember" SET role = 'ADMIN', active = true WHERE "agentUserId" = $1`, [uid.adm]); }
  });
  await st("X-3", "portalDesk.dev: OWNER/ADMIN ได้ { api, webhook } ตามสวิตช์แต่ละตัว (webhook เปิดอย่างเดียว ⇒ api false webhook true) · SALES/ACCOUNTING = null", async () => {
    const desk = async (t: string) => R(await (AU.portalDesk as AnyFn)(tok[t], { shopSlug: SA })); const d0 = await desk("own"); ok(d0.ok === true, fmt(d0)); if (!("dev" in d0)) nb("portalDesk ไม่มี dev"); await reset(); const s = await setV(tA, [{ key: "agency.api.enabled", scope: "AGENT", scopeId: accX, value: false }]); ok(s.ok === true, fmt(s)); eq([(await desk("own")).dev, (await desk("adm")).dev, (await desk("sal")).dev ?? null, (await desk("acct")).dev ?? null], [{ api: false, webhook: true }, { api: false, webhook: true }, null, null], "dev"); await setSwitch(tA, "AGENT", accX, false); eq((await desk("own")).dev, { api: false, webhook: false }, "ปิดทั้งคู่");
  });
  await st("X-4", "portalDesk.money ของ OWNER (อ่านค่าตั้งรวมชุดกับสวิตช์) = ของ ACCOUNTING ทุกช่อง เมื่อเทอมเครดิตไม่ใช่ค่าเริ่ม (30 วัน · ค่าเริ่ม 15)", async () => {
    const s = await setV(tA, [{ key: "agency.money.creditTermDays", scope: "AGENT", scopeId: accX, value: "30" }]); ok(s.ok === true, fmt(s)); const d = async (t: string) => R(await (AU.portalDesk as AnyFn)(tok[t], { shopSlug: SA })); const a = await d("own"), b = await d("acct"); eq(a.money, b.money, "money"); eq(R(a.money).termDays, 30, "termDays");
  });

  for (const i of INFO) console.log(`  ℹ️ ${i}`);
  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", e instanceof Error ? `${errMsg(e)} ${String(e.stack).split("\n")[1] ?? ""}` : errMsg(e));
  exitCode = 1;
} finally {
  beforeEach = async () => undefined;
  try { await dropPortalFixture(); } catch (e) { console.log(`  ⚠️ dropPortalFixture: ${errMsg(e)}`); }
  try {
    const left = R((await q(`SELECT (SELECT count(*)::int FROM "Tenant" WHERE id = ANY($1::text[])) AS t, (SELECT count(*)::int FROM "AgentWebhook" WHERE "tenantId" = ANY($1::text[])) AS w, (SELECT count(*)::int FROM "AgentWebhookDelivery" WHERE "tenantId" = ANY($1::text[])) AS d, (SELECT count(*)::int FROM "OutboxEvent" WHERE "tenantId" = ANY($1::text[])) AS o, (SELECT count(*)::int FROM "AgentLogin" WHERE subject LIKE 'trips-a21b-a24c-%') AS l`, [tenants]))[0]);
    console.log(`  🧹 หลังลบ: ร้าน ${left.t} · ฮุค ${left.w} · การส่ง ${left.d} · outbox ${left.o} · ล็อกอิน ${left.l}`);
    if (Object.values(left).some((x) => num(x) !== 0)) { record("CLEAN", "ล้างฐานหลังชุดครบ", "FAIL", fmt(left)); exitCode = 1; }
  } catch (e) { console.log(`  ⚠️ ตรวจหลังลบ: ${errMsg(e)}`); }
  server.closeAllConnections?.(); server.close();
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const gk = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[gk] ?? "0/0").split("/").map(Number); groupsOut[gk] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS A2.4 c · webhook ขาออกของเอเจนซี่ =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · พัง ${by("FAIL").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([gk, v]) => `${gk} ${v}`).join(" · ")}${PROVISIONAL.length ? `\n[ชั่วคราว]: ${PROVISIONAL.join(", ")}` : ""}`);
if (by("FAIL").length) console.log(`พัง: ${by("FAIL").join(", ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: [...by("FAIL"), ...by("NOTBUILT")], broken: by("FAIL"), skipped: [], provisional: PROVISIONAL, groups: groupsOut })}`);
process.exit(exitCode);
