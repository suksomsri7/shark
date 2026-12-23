// QC — TRIPS A2.5c1 · การเชื่อมต่อของเอเจนซี่ฝั่งร้าน: ดูคีย์ API/webhook · เพิกถอนคีย์ · ปิด webhook · สวิตช์ API/webhook รายเอเจนซี่
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนสร้าง) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// ใบสั่ง: ledger/trips-briefs/A2.5-current.md §c1 + A2.5.md ร่าง 2 §8 · มติ Q8 Q14 · ผลตรวจใบ MAJOR 7
// กลุ่ม: PC ตัวควบคุม (คีย์ 200 · ฮุคส่งถึง ก่อนร้านทำอะไร) · C รายการ · K เพิกถอนคีย์ · W สวิตช์ · H ปิดฮุค · S โครง
// ผล: ✅ ผ่าน · 🚧 ยังไม่สร้าง (notBuilt ไม่ใช่พัง) · ❌ พัง
// สัญญา (facade @/lib/modules/agency · ไฟล์ agency/shop-connections.ts) ctx = { tenantId, actorUserId }:
//   listAgentConnections(ctx, {agentAccountId}) ⇒ {ok, switches:{api,webhook}, can:{revoke,switch}, keys:[{id name last4 createdAt expiresAt lastUsedAt revoked whyNot}], hooks:[{id host events active disabledAt lastDeliveredAt failCount createdAt}]}
//   revokeAgentApiKeyByShop(ctx, {agentAccountId, id}) · disableAgentWebhookByShop(ctx, {agentAccountId, id}) ⇒ {ok, replayed} · setAgentConnectionSwitch(ctx, {agentAccountId, key, on}) ⇒ {ok, on}
//   ผิด ⇒ AgencyFail {ok:false, code: VALIDATION|NOT_FOUND|FORBIDDEN|BUSY, message} ไม่ throw
// 🔴 ฟิกซ์เจอร์ = buildPortalFixture (ร้านชั่วคราว trips-a21b-*) · ปลายทาง webhook = เซิร์ฟเวอร์ https ในโปรเซส (โครงเดียวกับ qc-trips-a2.4c) · ไม่เรียก drainOutbox/runMinuteJobs · งานส่งเรียกพร้อม tenantIds
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a2.5c1.mts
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

const LABEL = "qc-trips-a2.5c1";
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
const rid = (p: string) => `a25cqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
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

// ── พูลของแอปที่นับคิวรีได้ (C-5) ──
let QN = 0, QON = false;
const appPool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 12 });
appPool.on("error", () => undefined);
appPool.on("connect", (client: pg.PoolClient) => { const cl = client as unknown as Rec; const orig = (cl.query as (...a: unknown[]) => unknown).bind(client); cl.query = (...a: unknown[]) => { const x = a[0]; const t = typeof x === "string" ? x : String(R(x).text ?? ""); if (QON && !/^\s*(BEGIN|COMMIT|ROLLBACK|SET|DEALLOCATE)/i.test(t)) QN++; return orig(...a); }; });
{ const g = globalThis as unknown as { prisma?: unknown }; if (!g.prisma) { const PCm = (await import("@prisma/client")) as unknown as Rec, AD = (await import("@prisma/adapter-pg")) as unknown as Rec; g.prisma = new (PCm.PrismaClient as new (o: unknown) => unknown)({ adapter: new (AD.PrismaPg as new (p: unknown) => Rec)(appPool), transactionOptions: { timeout: 60_000, maxWait: 10_000 } }); } }

// ═══════════════ เครือข่ายทดสอบ: dns ครอบ + เซิร์ฟเวอร์ https ═══════════════
const req = createRequire(import.meta.url);
const DOMAIN = "a25c-qc.test";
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
const certDir = mkdtempSync(join(tmpdir(), "a25c-cert-"));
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
  const lmeta = () => ({ clientKey: `qc-${hex(6)}`, ip: `10.${b1()}.${b1()}.${b1()}`, userAgent: "qca25c", deps });
  const tok: Record<string, string> = { own: f.tok.own, sal: f.tok.sal, acct: f.tok.acct };
  const uid: Record<string, string> = {};
  const mkUser = async (t: string, acc: string, identityId: string, tag: string, role: string) => {
    const userId = rid("agu"), email = `trips-a21b-a25c-${tag}-${STAMP}@example.test`.toLowerCase();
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
  await ins("TripProduct", { id: pLvb, tenantId: tA, unitId: uA, slug: `a25cqc-lvb-${hex(3)}`, productType: "LIVEABOARD", sourceKind: "OWN", status: "ACTIVE", title: { th: "เรือ", en: "Boat" }, body: {}, currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date() });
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

  // ═══════════════ ผู้ใช้ฝั่งร้าน + บริการของรอบนี้ ═══════════════
  const USR: Record<string, string> = { own: owners[tA]!, ownB: owners[tB]! };
  const uA2 = rid("ua2"); await ins("BusinessUnit", { id: uA2, tenantId: tA, type: "TRIPS", status: "ACTIVE", name: "ทริป 2", slug: `trips-a21b-c1u2-${STAMP}`, settings: { timezone: "Asia/Bangkok" } });
  const shopUser = async (k: string, role: string, permissions: Rec, unitAccess: string[] = ["*"]) => { const u = rid(`su${k}`); await ins("User", { id: u, email: `trips-a21b-a25c-${k}-${STAMP}@example.test`.toLowerCase(), name: k }); await ins("Membership", { id: rid("mb"), userId: u, tenantId: tA, role, unitAccess: JSON.stringify(unitAccess), permissions, acceptedAt: new Date() }); USR[k] = u; };
  await shopUser("susp", "STAFF", { "agency.account.view": true, "agency.account.suspend": true }); await shopUser("suspOnly", "STAFF", { "agency.account.suspend": true }); await shopUser("sett", "STAFF", { "agency.account.view": true, "agency.settings.edit": true }); await shopUser("view", "STAFF", { "agency.account.view": true });
  await shopUser("none", "STAFF", { "trips.*": true, "agency.quota.view": true }); await shopUser("mgAll", "MANAGER", {}); await shopUser("mgU", "MANAGER", {}, [uA]); await shopUser("mgU2", "MANAGER", {}, [uA2]);
  await q(`UPDATE "AgentAccount" SET "unitIds" = $2 WHERE id = $1`, [accX, [uA]]);
  const ctxOf = (u: string) => ({ tenantId: u === "ownB" ? tB : tA, actorUserId: USR[u] });
  const SVC = "src/lib/modules/agency/shop-connections.ts", NAMES = ["listAgentConnections", "revokeAgentApiKeyByShop", "disableAgentWebhookByShop", "setAgentConnectionSwitch"];
  const shop = async (n: string, u: string, input: unknown): Promise<Rec> => { const fn = AG[n]; if (typeof fn !== "function") nb(`facade agency ไม่มี ${n}`); try { return R(await (fn as AnyFn)(ctxOf(u), input)); } catch (e) { throw new AssertFail(`${n} โยน error: ${errMsg(e)}`); } };
  const list = (u = "own", acc = accX) => shop("listAgentConnections", u, { agentAccountId: acc });
  const revoke = (id: string, u = "own", acc = accX) => shop("revokeAgentApiKeyByShop", u, { agentAccountId: acc, id });
  const hookOff = (id: string, u = "own", acc = accX) => shop("disableAgentWebhookByShop", u, { agentAccountId: acc, id });
  const flip = (key: string, on: unknown, u = "own", acc = accX) => shop("setAgentConnectionSwitch", u, { agentAccountId: acc, key, on });
  const good = (r: Rec, what: string) => ok(r.ok === true, `${what}: ${fmt(r)}`);
  const deny = (r: Rec, code: string, what: string) => { eq([r.ok, r.code], [false, code], what); ok(typeof r.message === "string" && r.message.length > 0, `${what}: ไม่มีข้อความ`); };
  const API = "agency.api.enabled", HOOK = SWITCH;
  const setKey = async (t: string, scope: "AGENT" | "AGENT_TIER", scopeId: string, key: string, value: boolean) => { const r = await setV(t, [{ key, scope, scopeId, value }]); ok(r.ok === true, `setSettings ${key}: ${fmt(r)}`); };
  // ── คีย์จริง + ประตู API จริง (route ในโปรเซส) ──
  const ROUTE = R(await import("@/app/api/v1/agent/[shop]/[...path]/route" as string));
  const get = async (key: string, sl = SA) => { const res = await (ROUTE.GET as (r: Request, c: unknown) => Promise<Response>)(new Request(`http://127.0.0.1/api/v1/agent/${sl}/products`, { headers: { authorization: `Bearer ${key}` } }), { params: Promise.resolve({ shop: sl, path: ["products"] }) }); const body = R(JSON.parse(await res.text())); delete body.requestId; return { status: res.status, body }; };
  const st401 = async (key: string, what: string) => { const r = await get(key), z = await get(`shark_ag_${randomBytes(32).toString("base64url")}`); eq([r.status, r.body], [401, z.body], what); };
  type Key = { id: string; raw: string; last4: string };
  const mkKey = async (tag = "own", name = "คีย์ทดสอบ คุณลับ", sl = SA): Promise<Key> => { const r = R(await (AU.portalCreateApiKey as AnyFn)(tok[tag], { shopSlug: sl, name, formKey: formKey() })); ok(r.ok === true && typeof r.rawKey === "string", `ออกคีย์ ${fmt({ ...r, rawKey: undefined })}`); return { id: String(r.id), raw: String(r.rawKey), last4: String(r.last4) }; };
  const pkeys = async (tag = "own") => R(await (AU.portalApiKeys as AnyFn)(tok[tag], { shopSlug: SA }));
  const wipeKeys = () => q(`DELETE FROM "AgentApiKey" WHERE "tenantId" = ANY($1::text[])`, [tenants]);
  /** เริ่มใหม่ต่อข้อ: ไม่มีคีย์/ฮุค · สวิตช์สองตัวเปิดที่ชั้นบัญชี */
  const fresh = async () => { await reset(); await wipeKeys(); await q(`DELETE FROM "ChatRateBucket" WHERE key LIKE 'agency:%'  AND (key LIKE $1 OR key LIKE $2)`, [`%${tA}%`, `%${tB}%`]); for (const [t, a] of [[tA, accX], [tA, accY], [tB, accXB]] as const) await setKey(t, "AGENT", a, API, true); };
  const audits = (action: string, id: string) => q(`SELECT * FROM "AuditLog" WHERE "tenantId" = $1 AND action = $2 AND "targetId" = $3 ORDER BY "createdAt", id`, [tA, action, id]);
  const keyRow = async (id: string) => R((await q(`SELECT * FROM "AgentApiKey" WHERE id = $1`, [id]))[0]);
  const agentVal = async (key: string, acc = accX) => (await q(`SELECT value FROM "SettingValue" WHERE "tenantId" = $1 AND key = $2 AND scope = 'AGENT' AND "scopeId" = $3`, [tA, key, acc])).map((r) => r.value);
  const needAll = () => { for (const n of NAMES) if (typeof AG[n] !== "function") nb(`facade agency ไม่มี ${n}`); };

  // ═══════════════ PC ═══════════════
  section("PC", "ตัวควบคุมของข้อสอบ (จริงก่อนสร้าง)");
  await st("PC-1", "[http] คีย์ของ X และ Y ตอบ 200 · คีย์มั่ว 401 · เพิกถอนโดยเอเจนซี่เอง ⇒ 401 รูปเดียวกับคีย์มั่ว (ประตูตรวจทุกคำขอ ไม่แคช)", async () => { await fresh(); const k = await mkKey(), y = await mkKey("yown"); eq([(await get(k.raw)).status, (await get(y.raw)).status], [200, 200], "ใช้ได้"); const r = R(await (AU.portalRevokeApiKey as AnyFn)(tok.own, { shopSlug: SA, id: k.id })); good(r, "เอเจนซี่เพิกถอน"); await st401(k.raw, "หลังเพิกถอน"); eq((await get(y.raw)).status, 200, "Y"); });
  await st("PC-2", "[net] ฮุคของ X รับข่าวจริงหนึ่งครั้ง (ตัวบวกของกลุ่ม H/W)", async () => { await fresh(); const h = await hook(); const { r } = await fire("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); eq([hitsOf(h.host).length, r.sent], [1, 1], "ส่งถึง"); });
  await st("PC-3", "[service] ฝั่งเอเจนซี่บอกสถานะสวิตช์: portalApiKeys/portalWebhooks.enabled · portalDesk.dev ตาม setSettings ของร้าน", async () => { await fresh(); eq([(await pkeys()).enabled, (await call("portalWebhooks", "own")).enabled], [true, true], "เปิด"); await setKey(tA, "AGENT", accX, API, false); eq([(await pkeys()).enabled, R(R(await (AU.portalDesk as AnyFn)(tok.own, { shopSlug: SA })).dev).api], [false, false], "ปิด"); });

  // ═══════════════ C รายการ ═══════════════
  section("C", "รายการการเชื่อมต่อ");
  const KEYK = ["createdAt", "expiresAt", "id", "last4", "lastUsedAt", "name", "revoked", "whyNot"], HOOKK = ["active", "createdAt", "disabledAt", "events", "failCount", "host", "id", "lastDeliveredAt"];
  await st("C-1", "[service] รูปผล: สวิตช์ · can · คีย์ (ชื่อ last4 วันที่ เหตุที่ใช้ไม่ได้ REVOKED/EXPIRED/CREATOR/null) · ฮุคเห็นแค่ host — ชุดช่องตรงตัว ไม่มีช่องเกิน", async () => {
    needAll(); await fresh(); const k1 = await mkKey(), k2 = await mkKey(), k3 = await mkKey(), k4 = await mkKey("adm"); const h = await hook(); await get(k1.raw); good(await revoke(k2.id), "เพิกถอน"); await q(`UPDATE "AgentApiKey" SET "expiresAt" = now() - interval '1 second' WHERE id = $1`, [k3.id]); await q(`UPDATE "AgentAccountMember" SET role = 'SALES' WHERE "agentUserId" = $1`, [uid.adm]);
    try { const r = await list(); good(r, "รายการ"); eq(Object.keys(r).sort(), ["can", "hooks", "keys", "ok", "switches"], "ช่องบนสุด"); eq([r.switches, r.can], [{ api: true, webhook: true }, { revoke: true, switch: true }], "สวิตช์/can"); const ks = A(r.keys); for (const k of ks) eq(Object.keys(k).sort(), KEYK, "ช่องคีย์"); const by = Object.fromEntries(ks.map((k) => [String(k.id), k])); eq([k1, k2, k3, k4].map((k) => [by[k.id]?.last4, by[k.id]?.revoked, by[k.id]?.whyNot]), [[k1.last4, false, null], [k2.last4, true, "REVOKED"], [k3.last4, false, "EXPIRED"], [k4.last4, false, "CREATOR"]], "คีย์"); eq([by[k1.id]?.name, typeof by[k1.id]?.lastUsedAt, by[k4.id]?.lastUsedAt], ["คีย์ทดสอบ คุณลับ", "string", null], "ชื่อ/ใช้ล่าสุด"); eq(ks[ks.length - 1]?.id, k2.id, "เพิกถอนอยู่ท้าย");
      const hs = A(r.hooks); eq(hs.length, 1, "ฮุค"); eq(Object.keys(hs[0]!).sort(), HOOKK, "ช่องฮุค"); eq([hs[0]!.id, hs[0]!.host, hs[0]!.active, hs[0]!.disabledAt, hs[0]!.failCount, A(hs[0]!.events).length], [h.id, h.host, true, null, 0, TYPES.length], "ฮุค"); } finally { await q(`UPDATE "AgentAccountMember" SET role = 'ADMIN' WHERE "agentUserId" = $1`, [uid.adm]); }
  });
  await st("C-2", "[service] ไม่รั่ว: คีย์ดิบ · แฮช · กล่องลับ · path/query ของ URL · id/ชื่อผู้ใช้ของเอเจนซี่ · ร้าน/ตัวตน ไม่อยู่ในผลรายการและผลของทุกคำสั่ง", async () => {
    needAll(); await fresh(); const k = await mkKey(), h = await hook(); const row = await keyRow(k.id), hr = await hookRow(h.id); const outs = [await list(), await revoke(k.id), await hookOff(h.id), await flip(API, true), await flip(HOOK, true), await list()]; outs.forEach((r) => good(r, "ผล")); const s = JSON.stringify(outs); for (const [n, x] of [["คีย์ดิบ", k.raw], ["แฮช", row.keyHash], ["กล่องลับ", hr.secretBox], ["secret", h.secret], ["query", "QUERYSECRET"], ["path", "/in/"], ["https", "https://"], ["ผู้สร้าง", row.createdByAgentUserId], ["ร้าน", tA], ["ตัวตน", accRow.identityId]] as const) ok(!s.includes(String(x)), `รั่ว ${n}`); ok(!/keyHash|secret|url"|createdBy|identityId|tenantId/i.test(s), `ช่องต้องห้าม`);
  });
  await st("C-3", "[service] can ต่อผู้ใช้: เจ้าของ/ผู้จัดการทุกสาขา/ผู้ตั้งค่าเอเจนซี่ = เพิกถอนได้ + สวิตช์ได้ · ผู้ระงับบัญชี = เพิกถอนได้ สวิตช์ไม่ได้ · ผู้ดู/ผู้จัดการบางสาขา = ไม่ได้ทั้งคู่แต่เห็นรายการ · ไม่มีสิทธิ์เอเจนซี่ ⇒ FORBIDDEN", async () => { needAll(); await fresh(); await mkKey(); for (const [u, rv, sw] of [["own", true, true], ["mgAll", true, true], ["sett", true, true], ["susp", true, false], ["suspOnly", true, false], ["view", false, false], ["mgU", false, false]] as const) { const r = await list(u); good(r, u); eq([r.can, A(r.keys).length], [{ revoke: rv, switch: sw }, 1], u); } deny(await list("none"), "FORBIDDEN", "none"); });
  await st("C-4", "[service] มองไม่เห็นบัญชี: ร้านอื่น · id มั่ว · ผู้จัดการของหน่วยที่บัญชีไม่ได้ขาย ⇒ NOT_FOUND รูปเดียวกันทุกไบต์ · อินพุตผิด/ฟิลด์เกิน ⇒ VALIDATION · ctx เสีย ⇒ ไม่ throw", async () => { needAll(); await fresh(); const a = await list("own", accXB), b = await list("own", "acc_none"), c = await list("mgU2", accX); for (const x of [a, b, c]) deny(x, "NOT_FOUND", "มองไม่เห็น"); eq([JSON.stringify(b), JSON.stringify(c)], [JSON.stringify(a), JSON.stringify(a)], "ไบต์เดียวกัน"); deny(await list("ownB", accX), "NOT_FOUND", "ร้าน B"); for (const i of [null, {}, { agentAccountId: 5 }, { agentAccountId: accX, x: 1 }]) deny(await shop("listAgentConnections", "own", i), "VALIDATION", fmt(i)); for (const n of NAMES) for (const cx of [null, {}, { tenantId: tA }, { tenantId: "a'b", actorUserId: "x" }]) { const r = R(await (AG[n] as AnyFn)(cx, { agentAccountId: accX })); eq(r.ok, false, `${n} ${fmt(cx)}`); } });
  await st("C-5", "[db] งบคิวรีคงที่ (1 คีย์ = 200 คีย์ + 3 ฮุค) ≤ 10 · คีย์ที่ยังใช้ได้ไม่หลุดรายการแม้มีคีย์เพิกถอนใหม่กว่า 201 แถว", async () => {
    needAll(); await fresh(); const k = await mkKey(); await q(`UPDATE "AgentApiKey" SET "createdAt" = now() - interval '9 days' WHERE id = $1`, [k.id]); const cnt = async () => { await list(); QN = 0; QON = true; try { good(await list(), "รายการ"); } finally { QON = false; } return QN; }; const a = await cnt(); await q(`INSERT INTO "AgentApiKey" (id, "tenantId", "agentAccountId", name, "keyHash", last4, scopes, "createdByAgentUserId", "expiresAt", "revokedAt", "createdAt", "updatedAt") SELECT $1::text || g, $2::text, $3::text, 'r', $1::text || 'h' || g, 'abcd', ARRAY['read'], $4::text, now() + interval '1 day', now(), now(), now() FROM generate_series(1, 201) g`, [rid("rk"), tA, accX, uid.adm]); for (let i = 0; i < 3; i++) await hook(); const b = await cnt(); INFO.push(`คิวรีรายการ ${a}/${b}`); eq(a, b, "คงที่"); ok(a > 2 && a <= 10, `งบ ${a}`); eq(A((await list()).keys)[0]?.id, k.id, "คีย์ที่ใช้ได้อยู่หัว");
  });

  // ═══════════════ K เพิกถอนคีย์ ═══════════════
  section("K", "เพิกถอนคีย์โดยร้าน");
  await st("K-1", "[http] ร้านเพิกถอน ⇒ คำขอถัดไป 401 รูปเดียวกับคีย์มั่ว · คีย์อื่นของบัญชีเดียวกัน/บัญชีอื่นยัง 200 · หน้าเอเจนซี่ขึ้น REVOKED · เอเจนซี่ออกดอกใหม่ได้และใช้ได้ทันที (สวิตช์เปิดอยู่)", async () => { needAll(); await fresh(); const k = await mkKey(), k2 = await mkKey(), y = await mkKey("yown"); eq((await get(k.raw)).status, 200, "ก่อน"); const r = await revoke(k.id); eq(r, { ok: true, replayed: false }, "ผล"); await st401(k.raw, "หลัง"); eq([(await get(k2.raw)).status, (await get(y.raw)).status], [200, 200], "คีย์อื่น"); const p = A((await pkeys()).keys).find((x) => x.id === k.id); eq([p?.revoked, p?.whyNot], [true, "REVOKED"], "หน้าเอเจนซี่"); eq((await get((await mkKey()).raw)).status, 200, "ดอกใหม่"); });
  await st("K-2", "[service] กดซ้ำ ⇒ replayed: เวลาเพิกถอนเดิม · audit แถวเดียว · คีย์ที่เอเจนซี่เพิกถอนเองแล้ว = replayed ไม่มี audit ของร้าน", async () => { needAll(); await fresh(); const k = await mkKey(), k2 = await mkKey(); good(await revoke(k.id), "แรก"); const t = (await keyRow(k.id)).revokedAt; eq([await revoke(k.id), await revoke(k.id, "susp")], [{ ok: true, replayed: true }, { ok: true, replayed: true }], "ซ้ำ"); eq([(await keyRow(k.id)).revokedAt, (await audits("agency.apikey.revoked", k.id)).length], [t, 1], "เดิม"); await (AU.portalRevokeApiKey as AnyFn)(tok.own, { shopSlug: SA, id: k2.id }); eq([await revoke(k2.id), (await audits("agency.apikey.revoked", k2.id)).map((a) => a.actorType)], [{ ok: true, replayed: true }, ["SYSTEM"]], "เอเจนซี่ทำแล้ว"); });
  await st("K-3", "[service] สิทธิ์: ผู้ระงับบัญชี (susp/suspOnly) และผู้ตั้งค่าเอเจนซี่ (sett) เพิกถอนได้ · ผู้ดู · ผู้จัดการบางสาขา (คีย์เห็นข้อมูลทุกสาขาของบัญชี) · ไม่มีสิทธิ์ · ร้านอื่น ⇒ ปฏิเสธ และคีย์ยังใช้ได้ · FORBIDDEN มาก่อน id (id จริง/มั่วผลเท่ากัน)", async () => { needAll(); await fresh(); const k = await mkKey(); for (const u of ["view", "mgU", "none"]) { const a = await revoke(k.id, u), b = await revoke("agk_none", u); deny(a, "FORBIDDEN", u); eq(JSON.stringify(a), JSON.stringify(b), `${u} id`); } deny(await revoke(k.id, "ownB"), "NOT_FOUND", "ร้าน B"); eq([(await get(k.raw)).status, (await keyRow(k.id)).revokedAt], [200, null], "ยังใช้ได้"); for (const u of ["susp", "suspOnly", "sett", "mgAll"]) { const x = await mkKey(); eq(await revoke(x.id, u), { ok: true, replayed: false }, u); await st401(x.raw, u); } });
  await st("K-4", "[service] ข้ามบัญชี/ร้าน: id คีย์ของ Y ใต้ X · คีย์ของร้าน B · id มั่ว/รูปผิด ⇒ NOT_FOUND หรือ VALIDATION โดยไม่บอกว่ามีจริง · ไม่มีคีย์ใดถูกแตะ", async () => { needAll(); await fresh(); const y = await mkKey("yown"), b = await mkKey("own", "B", SB); const rs = [await revoke(y.id), await revoke(b.id), await revoke("agk_none"), await revoke(b.id, "own", accXB)]; for (const r of rs) deny(r, "NOT_FOUND", "ข้าม"); eq(new Set(rs.map((r) => JSON.stringify(r))).size, 1, "รูปเดียว"); for (const i of [null, { agentAccountId: accX }, { agentAccountId: accX, id: y.id, x: 1 }]) deny(await shop("revokeAgentApiKeyByShop", "own", i), "VALIDATION", fmt(i)); eq([(await get(y.raw)).status, (await get(b.raw, SB)).status], [200, 200], "ยังใช้ได้"); });
  await st("K-5", "[service] audit agency.apikey.revoked: ผู้กระทำ USER = คนกด · targetId = คีย์ · มี last4 + บัญชี · ไม่มีชื่อคีย์ (เอเจนซี่พิมพ์เอง) · แฮช · คีย์ดิบ", async () => { needAll(); await fresh(); const k = await mkKey(); good(await revoke(k.id, "susp"), "เพิกถอน"); const a = (await audits("agency.apikey.revoked", k.id))[0] ?? {}, x = R(a.after); eq([a.actorType, a.actorId, a.targetType, x.last4, x.agentAccountId], ["USER", USR.susp, "AgentApiKey", k.last4, accX], "audit"); const s = JSON.stringify(a); for (const z of ["คุณลับ", String((await keyRow(k.id)).keyHash), k.raw]) ok(!s.includes(z), `audit มี ${z.slice(0, 8)}`); });
  await st("K-6", "[service] เพิกถอนได้แม้สวิตช์ API ปิด และแม้บัญชีถูกระงับ (หยุดของเสียต้องทำได้เสมอ) · เปิดสวิตช์/คืนบัญชีแล้วคีย์ที่เพิกถอนยัง 401", async () => { needAll(); await fresh(); const k = await mkKey(), k2 = await mkKey(); await setKey(tA, "AGENT", accX, API, false); good(await revoke(k.id), "สวิตช์ปิด"); await setKey(tA, "AGENT", accX, API, true); await st401(k.raw, "เปิดกลับ"); await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED' WHERE id = $1`, [accX]); try { good(await list(), "รายการของบัญชีที่ระงับ"); good(await revoke(k2.id), "ระงับ"); } finally { await q(`UPDATE "AgentAccount" SET status = 'ACTIVE' WHERE id = $1`, [accX]); } await st401(k2.raw, "คืนบัญชี"); });
  await st("K-7", "[race] ร้านเพิกถอน ‖ เอเจนซี่ออกคีย์ใหม่ (บัญชีเต็ม 5 ดอก) × 4: ไม่ throw/ไม่ BUSY ค้าง · ดอกที่เพิกถอน 401 เสมอ · ออกใหม่ = สำเร็จหรือ KEY_LIMIT · คีย์ใช้ได้ไม่เกิน 5 · ร้าน ‖ เอเจนซี่เพิกถอนดอกเดียวกัน ⇒ audit แถวเดียว", async () => {
    needAll(); await fresh(); const ks: Key[] = []; for (let i = 0; i < 5; i++) ks.push(await mkKey()); for (let i = 0; i < 4; i++) { const v = ks.shift()!; const [r, c] = await Promise.all([revoke(v.id), (AU.portalCreateApiKey as AnyFn)(tok.own, { shopSlug: SA, name: `r${i}`, formKey: formKey() }) as Promise<unknown>]); good(r, "ร้าน"); const cr = R(c); ok(cr.ok === true || cr.reason === "KEY_LIMIT", `เอเจนซี่ ${fmt({ ...cr, rawKey: undefined })}`); await st401(v.raw, `รอบ ${i}`); const n = num(R((await q(`SELECT count(*)::int AS n FROM "AgentApiKey" WHERE "agentAccountId" = $1 AND "revokedAt" IS NULL`, [accX]))[0]).n); ok(n <= 5, `คีย์ ${n}`); if (cr.ok === true) { eq((await get(String(cr.rawKey))).status, 200, "ดอกใหม่"); ks.push({ id: String(cr.id), raw: String(cr.rawKey), last4: "" }); } else ks.push(await mkKey()); }
    const w = ks[0]!; await Promise.all([revoke(w.id), revoke(w.id, "susp"), (AU.portalRevokeApiKey as AnyFn)(tok.own, { shopSlug: SA, id: w.id })]); eq((await audits("agency.apikey.revoked", w.id)).length, 1, "audit เดียว"); await st401(w.raw, "พร้อมกัน");
  });

  // ═══════════════ W สวิตช์ ═══════════════
  section("W", "สวิตช์ API / webhook รายเอเจนซี่");
  await st("W-1", "[http] ปิดสวิตช์ API ⇒ ทุกดอกของบัญชี 401 คำขอถัดไป · บัญชีอื่นยัง 200 · หน้านักพัฒนาของเอเจนซี่: enabled false ยังเห็นรายการ ออกคีย์ใหม่ไม่ได้ (API_DISABLED) · dev.api false แต่ webhook ไม่กระทบ · เปิดกลับ ⇒ ดอกเดิมใช้ได้ (สวิตช์ไม่ใช่การเพิกถอน) ดอกที่เพิกถอนยัง 401", async () => {
    needAll(); await fresh(); const k = await mkKey(), k2 = await mkKey("adm"), dead = await mkKey(), y = await mkKey("yown"); good(await revoke(dead.id), "เพิกถอน"); eq(await flip(API, false), { ok: true, on: false }, "ปิด"); await st401(k.raw, "k"); await st401(k2.raw, "k2"); eq((await get(y.raw)).status, 200, "Y"); const p = await pkeys(); eq([p.enabled, A(p.keys).length], [false, 3], "หน้าเอเจนซี่"); const c = R(await (AU.portalCreateApiKey as AnyFn)(tok.own, { shopSlug: SA, name: "x", formKey: formKey() })); eq([c.ok, c.reason], [false, "API_DISABLED"], "ออกใหม่"); eq(R(await (AU.portalDesk as AnyFn)(tok.own, { shopSlug: SA })).dev, { api: false, webhook: true }, "dev"); eq((await list()).switches, { api: false, webhook: true }, "ร้านเห็น"); eq(await flip(API, true), { ok: true, on: true }, "เปิด"); eq([(await get(k.raw)).status, (await get(k2.raw)).status], [200, 200], "ดอกเดิม"); await st401(dead.raw, "ที่เพิกถอน");
  });
  await st("W-2", "[net] ปิดสวิตช์ webhook ⇒ ข่าวค้างถูกทิ้ง (DEAD CLOSED) ไม่มีการต่อเครือข่าย · ข่าวใหม่ไม่จองแถว · ฮุคไม่ถูกแก้ (active เดิม disabledAt null) · เอเจนซี่เห็น enabled false · เปิดกลับ ⇒ ข่าวใหม่ส่งถึง ข่าวที่ทิ้งแล้วไม่ย้อน", async () => {
    needAll(); await fresh(); openPriv(); const h = await hook(); const e = await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); await feed(e); eq((await rowsOf(e.id)).map((r) => r.status), ["PENDING"], "ค้าง"); eq(await flip(HOOK, false), { ok: true, on: false }, "ปิด"); TCP = 0; openPriv(); await run(); eq([(await rowsOf(e.id)).map((r) => [r.status, r.lastError]), TCP], [[["DEAD", "CLOSED"]], 0], "ทิ้ง"); const e2 = await mkEvt("trips.booking.cancelled", bookingPayload(X0, "CANCELLED")); await feed(e2); eq((await rowsOf(e2.id)).length, 0, "ข่าวใหม่"); const hr = await hookRow(h.id); eq([hr.active, hr.disabledAt, (await call("portalWebhooks", "own")).enabled, (await pkeys()).enabled], [true, null, false, true], "สถานะ"); good(await flip(HOOK, true), "เปิด"); await fire("trips.booking.changed", bookingPayload(X0, "CONFIRMED")); eq(hitsOf(h.host).length, 1, "ส่งเฉพาะข่าวใหม่");
  });
  await st("W-3", "[service] สิทธิ์สวิตช์ = agency.settings.edit + ไม่จำกัดหน่วย: sett mgAll own ได้ · ผู้ระงับบัญชี/ผู้ดู/ผู้จัดการบางสาขา/ไม่มีสิทธิ์ ⇒ FORBIDDEN และค่าไม่เปลี่ยน · ร้านอื่น/บัญชีมั่ว ⇒ NOT_FOUND", async () => { needAll(); await fresh(); const k = await mkKey(); for (const u of ["susp", "suspOnly", "view", "mgU", "none"]) deny(await flip(API, false, u), "FORBIDDEN", u); eq([await agentVal(API), (await get(k.raw)).status], [[true], 200], "ไม่เปลี่ยน"); deny(await flip(API, false, "ownB"), "NOT_FOUND", "ร้าน B"); deny(await flip(API, false, "own", accXB), "NOT_FOUND", "บัญชีร้าน B"); deny(await flip(API, false, "own", "acc_none"), "NOT_FOUND", "มั่ว"); for (const u of ["sett", "mgAll"]) { good(await flip(API, false, u), u); await st401(k.raw, u); good(await flip(API, true, u), u); } });
  await st("W-4", "[service] รับเฉพาะสองคีย์นี้และ boolean: คีย์ค่าตั้งอื่น (วงเงิน · ค่าอุทยาน) · on เป็นข้อความ · scope/ฟิลด์เกิน ⇒ VALIDATION ไม่มีแถวค่าตั้งใหม่", async () => { needAll(); await fresh(); const n = async () => num(R((await q(`SELECT count(*)::int AS n FROM "SettingValue" WHERE "tenantId" = $1`, [tA]))[0]).n); const a = await n(); for (const i of [{ agentAccountId: accX, key: "agency.money.creditLimit", on: true }, { agentAccountId: accX, key: "trips.parkFee.table", on: true }, { agentAccountId: accX, key: API, on: "false" }, { agentAccountId: accX, key: API, on: 1 }, { agentAccountId: accX, key: API, on: true, scope: "TENANT" }, { agentAccountId: accX, key: API }, null]) deny(await shop("setAgentConnectionSwitch", "own", i), "VALIDATION", fmt(i)); eq(await n(), a, "แถวค่าตั้ง"); });
  await st("W-5", "[db] ลงที่ชั้น AGENT ของบัญชีนี้เท่านั้น: ระดับ (tier) เปิดอยู่ + ปิดรายบัญชี ⇒ X ปิด Y เปิด · มีประวัติค่าตั้ง + audit ผู้กระทำ USER คนกด · กดค่าเดิมซ้ำ = ok ไม่มีประวัติเพิ่ม", async () => {
    needAll(); await fresh(); const tier = String(accRow.tierId); const x = await mkKey(), y = await mkKey("yown"); await setKey(tA, "AGENT_TIER", tier, API, true); await q(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = $2 AND scope = 'AGENT'`, [tA, API]); try { eq([(await get(x.raw)).status, (await get(y.raw)).status], [200, 200], "สืบจากระดับ"); const hist = async () => q(`SELECT * FROM "SettingChange" WHERE "tenantId" = $1 AND key = $2 AND scope = 'AGENT' AND "scopeId" = $3 ORDER BY id`, [tA, API, accX]); const n0 = (await hist()).length; good(await flip(API, false, "sett"), "ปิด"); await st401(x.raw, "X"); eq([(await get(y.raw)).status, await agentVal(API), await agentVal(API, accY)], [200, [false], []], "เฉพาะ X"); eq((await hist()).length, n0 + 1, "ประวัติ"); good(await flip(API, false, "sett"), "ซ้ำ"); eq((await hist()).length, n0 + 1, "ซ้ำไม่เพิ่ม"); const au = await q(`SELECT "actorType", "actorId" FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'settings.set' ORDER BY "createdAt" DESC, id DESC LIMIT 1`, [tA]); eq(au[0], { actorType: "USER", actorId: USR.sett }, "audit"); } finally { await setKey(tA, "AGENT_TIER", tier, API, false); }
  });
  await st("W-6", "[race] ร้านปิดสวิตช์ API ‖ เอเจนซี่ออกคีย์ × 4: หลังปิดเสร็จ คีย์ทุกดอกรวมดอกที่ออกทันพอดี ⇒ 401 · ไม่มีดอกใดใช้ได้ระหว่างสวิตช์ปิด", async () => { needAll(); await fresh(); for (let i = 0; i < 4; i++) { await setKey(tA, "AGENT", accX, API, true); await wipeKeys(); const base = await mkKey(); const [f, ...cs] = await Promise.all([flip(API, false), ...[0, 1].map(() => (AU.portalCreateApiKey as AnyFn)(tok.own, { shopSlug: SA, name: "race", formKey: formKey() }) as Promise<unknown>)]); good(f, "ปิด"); for (const c of cs) { const r = R(c); ok(r.ok === true || r.reason === "API_DISABLED", `ออกคีย์ ${fmt({ ...r, rawKey: undefined })}`); if (r.ok === true) await st401(String(r.rawKey), `ดอกที่ออกทัน ${i}`); } await st401(base.raw, `ฐาน ${i}`); } });

  // ═══════════════ H ปิดฮุค ═══════════════
  section("H", "ปิด webhook โดยร้าน");
  await st("H-1", "[net] ร้านปิด ⇒ active false · disabledAt คง null (ไม่ใช่ระบบปิด) · failCount เดิม · ข่าวค้างถูกทิ้ง ไม่มี TCP · ข่าวใหม่ไม่จองแถว · ฮุคอื่นของบัญชีเดียวกันยังส่งถึง · หน้าเอเจนซี่เห็น active false disabledAt null", async () => {
    needAll(); await fresh(); openPriv(); const h = await hook(), h2 = await hook(); await q(`UPDATE "AgentWebhook" SET "failCount" = 1 WHERE id = $1`, [h.id]); const e = await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); await feed(e); eq(await hookOff(h.id), { ok: true, replayed: false }, "ปิด"); openPriv(); await run(); eq([hitsOf(h.host).length, hitsOf(h2.host).length], [0, 1], "ส่ง"); eq((await rowsOf(e.id)).map((r) => [r.webhookId === h.id, r.status, r.lastError]).sort(), [[false, "OK", null], [true, "DEAD", "CLOSED"]], "แถว"); const r = await hookRow(h.id); eq([r.active, r.disabledAt, r.failCount], [false, null, 1], "แถวฮุค"); const e2 = await mkEvt("trips.booking.cancelled", bookingPayload(X0, "CANCELLED")); await feed(e2); eq((await rowsOf(e2.id)).map((x) => x.webhookId), [h2.id], "ข่าวใหม่"); const p = A((await call("portalWebhooks", "own")).hooks).find((x) => x.id === h.id); eq([p?.active, p?.disabledAt], [false, null], "หน้าเอเจนซี่"); eq(A((await list()).hooks).find((x) => x.id === h.id)?.active, false, "ร้านเห็น");
  });
  await st("H-2", "[service] กดซ้ำ/ฮุคที่ระบบปิดไปแล้ว ⇒ replayed · disabledAt ของระบบคงเดิม · audit ไม่เพิ่ม", async () => { needAll(); await fresh(); const h = await hook(), z = await hook(); good(await hookOff(h.id), "ปิด"); eq([await hookOff(h.id), (await audits("agency.webhook.updated", h.id)).length], [{ ok: true, replayed: true }, 1], "ซ้ำ"); await q(`UPDATE "AgentWebhook" SET active = false, "disabledAt" = '2026-12-01T00:00:00Z', "failCount" = 3 WHERE id = $1`, [z.id]); eq(await hookOff(z.id), { ok: true, replayed: true }, "ระบบปิดแล้ว"); const r = await hookRow(z.id); eq([(r.disabledAt as Date).toISOString(), r.failCount, (await audits("agency.webhook.updated", z.id)).length], ["2026-12-01T00:00:00.000Z", 3, 0], "คงเดิม"); });
  await st("H-3", "[net] เอเจนซี่เปิดฮุคกลับเองได้เมื่อสวิตช์เปิด (ส่งถึงอีก) แต่ไม่ได้เมื่อร้านปิดสวิตช์ (WEBHOOK_DISABLED) ⇒ หยุดถาวร = สวิตช์", async () => { needAll(); await fresh(); const h = await hook(); good(await hookOff(h.id), "ปิด"); good(await call("portalUpdateWebhook", "own", { id: h.id, active: true }), "เปิดกลับ"); await fire("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); eq(hitsOf(h.host).length, 1, "ส่ง"); good(await hookOff(h.id), "ปิดอีก"); good(await flip(HOOK, false), "สวิตช์"); const r = await call("portalUpdateWebhook", "own", { id: h.id, active: true }); eq([r.ok, r.reason, (await hookRow(h.id)).active], [false, "WEBHOOK_DISABLED", false], "เปิดไม่ได้"); });
  await st("H-4", "[service] สิทธิ์ + ข้ามบัญชี/ร้านเหมือนคีย์: susp/suspOnly/sett ได้ · view/mgU/none FORBIDDEN · ฮุคของ Y ใต้ X / ร้าน B / id มั่ว ⇒ NOT_FOUND รูปเดียว · audit agency.webhook.updated USER มีแค่โฮสต์ (ไม่มี path/query/secret)", async () => {
    needAll(); await fresh(); const h = await hook(), y = await hook("yown"), b = await hook("own", TYPES, SB); for (const u of ["view", "mgU", "none"]) deny(await hookOff(h.id, u), "FORBIDDEN", u); const rs = [await hookOff(y.id), await hookOff(b.id), await hookOff("awh_none"), await hookOff(h.id, "ownB")]; for (const r of rs) deny(r, "NOT_FOUND", "ข้าม"); eq(new Set(rs.map((r) => JSON.stringify(r))).size, 1, "รูปเดียว"); eq([(await hookRow(h.id)).active, (await hookRow(y.id)).active, (await hookRow(b.id)).active], [true, true, true], "ไม่ถูกแตะ"); good(await hookOff(h.id, "suspOnly"), "suspOnly"); const a = (await audits("agency.webhook.updated", h.id))[0] ?? {}; eq([a.actorType, a.actorId, R(a.after).host, R(a.after).active], ["USER", USR.suspOnly, h.host, false], "audit"); ok(!/QUERYSECRET|\/in\/|whsec_|https:/.test(JSON.stringify(a)), "audit รั่ว"); good(await hookOff(y.id, "sett", accY), "sett");
  });
  await st("H-5", "[race] ร้านปิดขณะครั้งสุดท้ายกำลังส่งแล้วล้ม (ครั้งที่ 5 · failCount 2 ก่อนถึงเกณฑ์ปิดเอง) ⇒ disabledAt ยัง null (ป้ายไม่กลายเป็น 'ระบบปิดเพราะส่งไม่สำเร็จ')", async () => { needAll(); await fresh(); openPriv(); const h = await hook(); BEHAVE.set(h.host, { status: 500, delay: 1_500 }); const e = await mkEvt("trips.booking.confirmed", bookingPayload(X0, "CONFIRMED")); await feed(e); await q(`UPDATE "AgentWebhook" SET "failCount" = 2 WHERE id = $1`, [h.id]); await q(`UPDATE "AgentWebhookDelivery" SET status = 'FAILED', attempts = 4, "nextAttemptAt" = now() - interval '1 second' WHERE "eventId" = $1`, [e.id]); openPriv(); const p = run(); for (let i = 0; i < 100 && !hitsOf(h.host).length; i++) await new Promise((r) => setTimeout(r, 30)); eq(hitsOf(h.host).length, 1, "กำลังส่ง"); good(await hookOff(h.id), "ปิด"); await p; const r = await hookRow(h.id); eq([r.active, r.disabledAt], [false, null], "หลังส่งล้ม"); });
  await st("H-6", "[db] ไม่แจ้งเอเจนซี่ (มติ Q14): เพิกถอน + ปิดฮุค + สลับสวิตช์ ไม่สร้างแถวอีเมล/ข่าว webhook/OutboxEvent อื่นนอกจากเหตุค่าตั้งเปลี่ยน", async () => { needAll(); await fresh(); const k = await mkKey(), h = await hook(); const T1 = new Date(); good(await revoke(k.id), "k"); good(await hookOff(h.id), "h"); good(await flip(API, false), "s"); eq((await q(`SELECT type FROM "OutboxEvent" WHERE "tenantId" = $1 AND "createdAt" >= $2`, [tA, T1])).filter((x) => !/^settings\./.test(String(x.type))), [], "outbox"); eq([(await q(`SELECT 1 FROM "ServiceMessageLog" WHERE "tenantId" = $1 AND at >= $2`, [tA, T1])).length, (await q(`SELECT 1 FROM "AgentWebhookDelivery" WHERE "tenantId" = $1`, [tA])).length], [0, 0], "ข่าว"); });

  // ═══════════════ S ═══════════════
  section("S", "โครง");
  await st("S-1", "[code] shop-connections.ts: ไม่ import agent-side/api-keys/agent-webhooks/platform (F-AG4) · ไม่ใช้ prisma ดิบ · ไม่ select keyHash/secretBox · สวิตช์ผ่าน setSettings (ไม่เขียน SettingValue เอง) · ไม่เขียน disabledAt", () => { const s = strip(read(SVC)); if (!s) nb(SVC); eq([/agent-side|\/api-keys|agent-webhooks|platform\//, /import\s*\{[^}]*\bprisma\b[^}]*\}\s*from\s*["']@\/lib\/core\/db["']/, /\bkeyHash\b|\bsecretBox\b/, /settingValue\s*\.|"SettingValue"/, /data\s*:\s*\{[^}]*disabledAt/].filter((x) => x.test(s)).map(String), [], "ของต้องห้าม"); ok(/\bsetSettings\s*\(/.test(s) && /FOR UPDATE/.test(s), "setSettings/ล็อกแถว"); });
  await st("S-2", "[code] connection-actions.ts: use server · ส่งออกเฉพาะ async function 3 ตัว · requireUnit · tenantId/actor จาก session ไม่รับจากอินพุต · เรียกบริการสองอาร์กิวเมนต์", () => { const s = strip(read("src/lib/modules/agency/connection-actions.ts")); if (!s) nb("src/lib/modules/agency/connection-actions.ts"); ok(/^\s*["']use server["']/.test(s), "use server"); const ex = [...s.matchAll(/^export\s+(.*)$/gm)].map((m) => m[1]!); eq(ex.filter((x) => !/^async function /.test(x) && !/^type /.test(x)), [], "export"); eq(ex.filter((x) => /^async function /.test(x)).length, 3, "จำนวน"); ok(/requireUnit\s*\(/.test(s), "requireUnit"); ok(!/(body|input|i|raw|data)\.(tenantId|actorUserId|userId)/.test(s), "รับตัวตนจากอินพุต"); });

  for (const i of INFO) console.log(`  ℹ️ ${i}`);
  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", e instanceof Error ? `${errMsg(e)} ${String(e.stack).split("\n")[1] ?? ""}` : errMsg(e));
  exitCode = 1;
} finally {
  beforeEach = async () => undefined;
  try { await dropPortalFixture(); } catch (e) { console.log(`  ⚠️ dropPortalFixture: ${errMsg(e)}`); }
  try {
    const left = R((await q(`SELECT (SELECT count(*)::int FROM "Tenant" WHERE id = ANY($1::text[])) AS t, (SELECT count(*)::int FROM "AgentWebhook" WHERE "tenantId" = ANY($1::text[])) AS w, (SELECT count(*)::int FROM "AgentWebhookDelivery" WHERE "tenantId" = ANY($1::text[])) AS d, (SELECT count(*)::int FROM "OutboxEvent" WHERE "tenantId" = ANY($1::text[])) AS o, (SELECT count(*)::int FROM "AgentLogin" WHERE subject LIKE 'trips-a21b-a25c-%') AS l`, [tenants]))[0]);
    console.log(`  🧹 หลังลบ: ร้าน ${left.t} · ฮุค ${left.w} · การส่ง ${left.d} · outbox ${left.o} · ล็อกอิน ${left.l}`);
    if (Object.values(left).some((x) => num(x) !== 0)) { record("CLEAN", "ล้างฐานหลังชุดครบ", "FAIL", fmt(left)); exitCode = 1; }
  } catch (e) { console.log(`  ⚠️ ตรวจหลังลบ: ${errMsg(e)}`); }
  server.closeAllConnections?.(); server.close();
  await appPool.end().catch(() => undefined); await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const gk = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[gk] ?? "0/0").split("/").map(Number); groupsOut[gk] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS A2.5c1 · การเชื่อมต่อของเอเจนซี่ฝั่งร้าน =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · พัง ${by("FAIL").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([gk, v]) => `${gk} ${v}`).join(" · ")}${PROVISIONAL.length ? `\n[ชั่วคราว]: ${PROVISIONAL.join(", ")}` : ""}`);
if (by("FAIL").length) console.log(`พัง: ${by("FAIL").join(", ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), groups: groupsOut })}`);
process.exit(exitCode);
