// QC — TRIPS W3.2 รอบ a · ยืนยันโดเมนฝัง (ตาราง TripEmbedDomain + บริการ + งาน trips.embedDomainVerify) · bookFramePolicy อ่านเฉพาะ VERIFIED · ตัวอ่าน "เปิดดู" ตามช่องทาง
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนมีโค้ด) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// ใบ ledger/trips-briefs/W3.2.md §3–§6 + "มติผู้คุม รอบ 1" S1–S11 (ชนะตัวใบ) + scratchpad/w3.2/review-brief-security.md (10 ข้อตรวจที่ผู้ตรวจเสนอ — ป้าย ★n ในชื่อข้อ)
// กลุ่ม: PC ตัวควบคุม · MG migration · H รูปโดเมน S5 · S บริการ · V ตัวหาหลักฐาน S6/S1 · J งาน S2–S4/S7 · F bookFramePolicy S9 · W ตัวอ่านเปิดดู · Z ปิดท้าย
//   ข้อที่ของยังไม่มี ⇒ "ยังไม่สร้าง" (NOTBUILT) — เมื่อเริ่มสร้างแล้ว (มีไฟล์ embed-domains.ts / ตาราง / โฟลเดอร์ migration) ของที่ขาด = FAIL
// 🔴 ไม่ยิงเครือข่ายจริงเลย (HTTP/DNS): ตัวยิง/ตัวแปลงชื่อฉีดผ่าน deps ทุกข้อ + กับดักเครือข่ายทั้งโพรเซส (fetch · https/http.request · dns.lookup · Resolver ทุกเมธอด)
//    อนุญาตเฉพาะชื่อโฮสต์ของฐาน QC · ทางจริงตรวจด้วยข้อตรวจซอร์ส (outboundFetch transport:"pinned") + ข้อ V-10 ที่ให้กับดักรับการยิงไว้
// 🔴 ร้านชั่วคราว slug `trips-w32a-*` (ลบใน finally) · ร้าน seed andaman-dive: แถว SettingValue ["shop.example"] + แถว TripEmbedDomain ของชุดนี้เอง (ลบใน finally · มีของเดิม ⇒ ไม่ทับ)
//    นาฬิกาของงาน = ค่าที่ส่งเข้า (ไม่อิงวันจริง) · ข้อที่นับอัตรา (S8) ใช้เวลาจริงเพราะ AuditLog.createdAt = now() ของฐาน
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-w3.2a.mts
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import { syncBuiltinESMExports } from "node:module";
import dnsDefault from "node:dns";
import httpsDefault from "node:https";
import httpDefault from "node:http";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import * as FX from "./trips-fixture.mjs";

const LABEL = "qc-trips-w3.2a";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;

// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "SKIP" | "NOTBUILT";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
const INFO: string[] = [];
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x)) ?? String(v)).slice(0, 360); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const hex = (n = 6) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `w32aqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
// ORACLE-EDIT W3.2a รอบตรวจซ้ำ: unhandled rejection/exception ⇒ ข้อที่กำลังรันแดง (ไม่ให้โพรเซสตายก่อนลบฟิกซ์เจอร์)
const UNHANDLED: string[] = [];
process.on("unhandledRejection", (e) => { UNHANDLED.push(`unhandledRejection: ${errMsg(e)}`); });
process.on("uncaughtException", (e) => { UNHANDLED.push(`uncaughtException: ${errMsg(e)}`); });
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  const u0 = UNHANDLED.length;
  try {
    await fn();
    await new Promise((r) => setImmediate(r));
    if (UNHANDLED.length > u0) throw new AssertFail(`เกิด ${UNHANDLED.slice(u0).join(" · ")}`);
    record(id, name, "PASS", "");
  } catch (e) {
    record(id, name, e instanceof NotBuilt ? "NOTBUILT" : "FAIL", e instanceof AssertFail || e instanceof NotBuilt ? e.message : `throw: ${errMsg(e)}`);
  }
};
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.replace(/-\d+$/, "") === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length} · ยังไม่สร้าง ${m.filter((c) => c.res === "NOTBUILT").length}`); };

// ═══════════════ สเปก (ใบ + มติ · ค่าที่ผู้เขียนข้อสอบตรึง = OC-n) ═══════════════
const TM = "src/lib/modules/trips/";
const F_SVC = `${TM}embed-domains.ts`, F_CORE = `${TM}embed-domains-core.ts`, F_VM = `${TM}channels.ts`, F_ACT = `${TM}channel-actions.ts`;
const NEW_FILES = [F_SVC, F_CORE, F_VM, F_ACT];
const MIG_DIR = "prisma/migrations/20270205000000_trips_w32_embed_domains";
const TABLE = "TripEmbedDomain";
const JOB = "trips.embedDomainVerify";
/** OC-1 รูป token (S4 ให้ผู้เขียนข้อสอบตรึง): สุ่ม 128 บิต base64url 22 ตัว */
const TOKEN_RE = /^[A-Za-z0-9_-]{22}$/;
/** §3 + MINOR-1 (OTHER) + MAJOR-3 (ABORTED) */
const VERIFY_CODES = ["META_MISSING", "TOKEN_MISMATCH", "HTTP_STATUS", "REDIRECT", "NOT_HTML", "TOO_LARGE", "TIMEOUT", "BLOCKED_ADDRESS", "DNS_FAIL", "TLS", "ABORTED", "OTHER"];
const DB_CODES = [...VERIFY_CODES, "INVALID_HOST", "PLATFORM_HOST"];
/** S7: จอ/VM รวมเป็น UNREACHABLE */
const UNREACHABLE_SET = ["BLOCKED_ADDRESS", "DNS_FAIL", "TLS", "TIMEOUT"];
const INTERNAL_TLDS = ["internal", "local", "test", "localhost", "invalid", "example", "home", "lan", "corp", "intranet", "onion", "arpa"];
const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
const metaTagOf = (t: string) => `<meta name="shark-embed-verification" content="${t}">`;
const txtValueOf = (t: string) => `shark-embed-verification=${t}`;
const txtNameOf = (h: string) => `_shark-embed.${h}`;
const tok = () => randomBytes(16).toString("base64url");
const MARK = "w32q";
/** โดเมนฟิกซ์เจอร์ที่ "ผ่านรูป" — ใช้กับตัวปลอมเท่านั้น ไม่มีการยิงจริง (กับดักเครือข่ายบล็อกทุกชื่อนอกฐาน QC) */
const dom = (p: string) => `${p}-${MARK}${STAMP}.com`;
const near = (act: unknown, exp: number, what: string, tol = 3000) => ok(typeof act === "number" && Math.abs(act - exp) <= tol, `${what}: ได้ ${typeof act === "number" ? new Date(act).toISOString() : fmt(act)} ต้องเป็น ${new Date(exp).toISOString()}`);

// ═══════════════ กับดักเครือข่าย (ทั้งโพรเซส · ก่อน import โค้ดแอป) ═══════════════
type NetHit = { kind: string; target: string };
const NET: NetHit[] = [];
/** Q-8: ตัวแทน dns.lookup ระดับโมดูลต่อชื่อ (ตอบ IP ที่กำหนด แทนการบล็อก) + ชื่อที่ปล่อย https.request ผ่านถึงชั้น socket (ORACLE-EDIT W3.2a รอบตรวจซ้ำ) */
const LOOKUP_OVERRIDE = new Map<string, string>();
const HTTPS_PASS = new Set<string>();
const ALLOW = new Set<string>(["localhost", "127.0.0.1", "::1"]);
for (const k of ["DATABASE_URL", "DIRECT_URL"]) { try { const h = new URL(String(process.env[k] ?? "")).hostname.toLowerCase(); if (h) ALLOW.add(h); } catch { /* */ } }
const allowedHost = (h: unknown) => typeof h === "string" && ALLOW.has(h.toLowerCase().replace(/^\[|\]$/g, ""));
const trapErr = (code: string) => Object.assign(new Error(`qc-trap ${code}`), { code });
const hostOfReqArgs = (a: unknown[]): string => {
  const x = a[0];
  try { if (typeof x === "string") return new URL(x).hostname; if (x instanceof URL) return x.hostname; } catch { return String(x); }
  const o = R(x); return String(o.hostname ?? o.host ?? "");
};
function installNetTrap(): void {
  const D = dnsDefault as unknown as Rec & { promises: Rec; Resolver: { prototype: Rec } };
  const P = D.promises as Rec & { Resolver: { prototype: Rec } };
  const origLookup = D.lookup as AnyFn;
  D.lookup = function (this: unknown, host: unknown, ...rest: unknown[]) {
    if (allowedHost(host)) return origLookup.call(this, host, ...rest);
    const ov = LOOKUP_OVERRIDE.get(String(host));
    if (ov !== undefined) {
      NET.push({ kind: "dns.lookup(override)", target: String(host) });
      const cb = rest[rest.length - 1]; const o = R(rest[0]); const fam = ov.includes(":") ? 6 : 4;
      if (typeof cb === "function") process.nextTick(() => (o.all ? (cb as AnyFn)(null, [{ address: ov, family: fam }]) : (cb as AnyFn)(null, ov, fam)));
      return undefined;
    }
    NET.push({ kind: "dns.lookup", target: String(host) });
    const cb = rest[rest.length - 1];
    if (typeof cb === "function") process.nextTick(() => (cb as AnyFn)(trapErr("ENOTFOUND"), undefined));
    return undefined;
  };
  const origPL = P.lookup as AnyFn;
  P.lookup = function (this: unknown, host: unknown, ...rest: unknown[]) {
    if (allowedHost(host)) return origPL.call(this, host, ...rest);
    NET.push({ kind: "dns.promises.lookup", target: String(host) });
    return Promise.reject(trapErr("ENOTFOUND"));
  };
  for (const m of ["resolve", "resolve4", "resolve6", "resolveTxt", "resolveAny", "resolveCname", "resolveNs", "resolveMx", "resolveSrv", "reverse"]) {
    if (typeof P[m] === "function") P[m] = (name: unknown) => { NET.push({ kind: `dns.promises.${m}`, target: String(name) }); return Promise.reject(trapErr("ENOTFOUND")); };
    if (typeof D[m] === "function") D[m] = (name: unknown, ...rest: unknown[]) => { NET.push({ kind: `dns.${m}`, target: String(name) }); const cb = rest[rest.length - 1]; if (typeof cb === "function") process.nextTick(() => (cb as AnyFn)(trapErr("ENOTFOUND"))); };
    const PR = P.Resolver.prototype;
    if (typeof PR[m] === "function") PR[m] = function (name: unknown) { NET.push({ kind: `Resolver(promises).${m}`, target: String(name) }); return Promise.reject(trapErr("ENOTFOUND")); };
    const CR = D.Resolver.prototype;
    if (typeof CR[m] === "function") CR[m] = function (name: unknown, ...rest: unknown[]) { NET.push({ kind: `Resolver.${m}`, target: String(name) }); const cb = rest[rest.length - 1]; if (typeof cb === "function") process.nextTick(() => (cb as AnyFn)(trapErr("ENOTFOUND"))); };
  }
  for (const [nm, mod] of [["https", httpsDefault], ["http", httpDefault]] as const) {
    const M = mod as unknown as Record<string, AnyFn>;
    for (const fnName of ["request", "get"]) {
      const orig = M[fnName]!;
      M[fnName] = function (this: unknown, ...a: unknown[]) {
        const h = hostOfReqArgs(a);
        if (allowedHost(h)) return orig.apply(this, a);
        NET.push({ kind: `${nm}.${fnName}`, target: h });
        if (HTTPS_PASS.has(h)) return orig.apply(this, a);
        throw trapErr("ECONNREFUSED");
      };
    }
  }
  globalThis.fetch = (async (input: unknown) => {
    NET.push({ kind: "fetch", target: String(input instanceof Request ? input.url : input) });
    throw new TypeError("qc-trap: fetch blocked");
  }) as unknown as typeof fetch;
  syncBuiltinESMExports();
}
installNetTrap();
const netSince = (i: number) => NET.slice(i).map((h) => `${h.kind}:${h.target}`);

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
pool.on("connect", (c: pg.PoolClient) => { void c.query("SET TIME ZONE 'UTC'").catch(() => undefined); });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => {
  for (let i = 0; ; i++) {
    try { return (await pool.query<T>(sql, params)).rows; } catch (e) { if (i < 2 && /ECONNRESET|terminat/i.test(errMsg(e))) { await sleep(1500); continue; } throw e; }
  }
};
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string, fresh = false) => { if (fresh || !colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [t])); return colCache.get(t) ?? []; };
const pgCode = (e: unknown) => String((e as { code?: unknown }).code ?? "");
async function insertSql(table: string, vals: Rec, strict = false): Promise<{ sql: string; params: unknown[]; id: string }> {
  const c0 = await cols(table); if (!c0.length) throw new AssertFail(`ยังไม่มีตาราง ${table}`);
  const v: Rec = { ...vals }; const names = new Set(c0.map((c) => c.column_name));
  if (!strict) for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of c0) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    v[c.column_name] = t === "text" ? `qc${hex(4)}` : ["integer", "bigint", "numeric", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  return { sql: `INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, params: keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }), id: String(v.id ?? "") };
}
async function insertRow(table: string, vals: Rec, client: pg.Pool | pg.PoolClient = pool, strict = false): Promise<string> { const s = await insertSql(table, vals, strict); await client.query(s.sql, s.params); return s.id; }
async function pgTx<T>(f: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try { await c.query("BEGIN"); await c.query("SET LOCAL TIME ZONE 'UTC'"); const r = await f(c); await c.query("ROLLBACK"); return r; }
  catch (e) { try { await c.query("ROLLBACK"); } catch { /* */ } throw e; } finally { c.release(); }
}
/** ลำดับคำสั่งใน tx เดียว (savepoint ต่อคำสั่ง) → "<sqlstate>" ("" = ผ่าน) · ROLLBACK ทั้งหมด */
async function codesC(steps: [string, Rec][]): Promise<string[]> {
  return pgTx(async (c) => {
    const out: string[] = [];
    for (const [t, vals] of steps) {
      await c.query("SAVEPOINT s");
      try { await insertRow(t, vals, c, true); out.push(""); await c.query("RELEASE SAVEPOINT s"); }
      catch (e) { if (e instanceof AssertFail) throw e; out.push(pgCode(e) || errMsg(e)); await c.query("ROLLBACK TO SAVEPOINT s"); }
    }
    return out;
  });
}

// ═══ พูลของแอปที่ข้อสอบคุมได้ (แบบ qc-trips-a1.5a4 R-2): PrismaClient ของแอปบน pg.Pool ของข้อสอบ ⇒ ฉีด "คิวรีล้ม" เฉพาะตารางได้ (F-3) · ไม่แตะ src/ ไม่แตะ .env
let FAIL_SQL: RegExp | null = null;
let APP_POOL_ERR = "";
const appPool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
appPool.on("error", () => undefined);
appPool.on("connect", (client: pg.PoolClient) => {
  const cl = client as unknown as Rec; const orig = (cl.query as AnyFn).bind(client);
  cl.query = (...a: unknown[]) => {
    const x = a[0]; const sql = typeof x === "string" ? x : String(R(x).text ?? "");
    if (FAIL_SQL && FAIL_SQL.test(sql)) {
      // ORACLE-EDIT W3.2a รอบตรวจซ้ำ (ผู้สร้างรายงาน · จริง): pool.query ของ pg เรียก client.query(text, values, callback) แบบ callback ⇒ ต้องตอบทาง callback (เดิม Promise.reject = unhandled rejection โพรเซสตาย)
      const err = Object.assign(new Error("qc-injected failure"), { code: "XX000" });
      const cb = a.find((x) => typeof x === "function") as AnyFn | undefined;
      if (cb) { process.nextTick(() => cb(err)); return undefined; }
      return Promise.reject(err);
    }
    return orig(...a);
  };
});
async function presetAppPrisma(): Promise<void> {
  try {
    const g = globalThis as unknown as { prisma?: unknown };
    if (g.prisma) { APP_POOL_ERR = "มี prisma อยู่ก่อนแล้ว"; return; }
    const PCm = (await import("@prisma/client")) as unknown as Rec, AD = (await import("@prisma/adapter-pg")) as unknown as Rec;
    const adapter = new (AD.PrismaPg as new (p: unknown) => Rec)(appPool);
    g.prisma = new (PCm.PrismaClient as new (o: unknown) => unknown)({ adapter, transactionOptions: { timeout: 30_000, maxWait: 10_000 } });
  } catch (e) { APP_POOL_ERR = errMsg(e); }
}
await presetAppPrisma();

const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };

// ═══════════════ แถวของตาราง (เวลาอ่านเป็น ms) ═══════════════
const TCOLS = ["verifiedAt", "lastCheckedAt", "nextCheckAt", "createdAt", "updatedAt"];
type DRow = Rec & { id: string; host: string; token: string; status: string; method: string | null; failStreak: number; lastError: string | null; verifiedAt_ms: number | null; lastCheckedAt_ms: number | null; nextCheckAt_ms: number | null };
let tableOk = false;
const rowSel = () => `SELECT *, ${TCOLS.map((c) => `(extract(epoch from "${c}") * 1000)::float8 AS "${c}_ms"`).join(", ")} FROM "${TABLE}"`;
const rowById = async (id: string): Promise<DRow | null> => ((await q<DRow>(`${rowSel()} WHERE id = $1`, [id]))[0] ?? null);
const rowOf = async (unitId: string, host: string): Promise<DRow | null> => ((await q<DRow>(`${rowSel()} WHERE "unitId" = $1 AND host = $2`, [unitId, host]))[0] ?? null);
const rowsOfUnit = async (unitId: string): Promise<DRow[]> => q<DRow>(`${rowSel()} WHERE "unitId" = $1 ORDER BY host`, [unitId]);
const countUnit = async (unitId: string) => Number((await q<{ n: string }>(`SELECT count(*)::text AS n FROM "${TABLE}" WHERE "unitId" = $1`, [unitId]))[0]?.n ?? 0);
const setRow = async (id: string, vals: Rec) => {
  const keys = Object.keys(vals);
  await q(`UPDATE "${TABLE}" SET ${keys.map((k, i) => `"${k}" = $${i + 2}`).join(", ")} WHERE id = $1`, [id, ...keys.map((k) => vals[k])]);
};

// ═══════════════ เริ่ม ═══════════════
const SLUG = "trips-w32a-";
const EMAIL_PREFIX = "trips-w32a-";
const SEED_TENANT = FX.SHOP_DIVE.tenant.id;
const SEED_UNIT = FX.SHOP_DIVE.units.trips.id;
const SEED_SHOP = FX.SHOP_DIVE.tenant.slug;
const EMBED_KEY = "trips.public.embedDomains";
const tenantIds: string[] = [];
const seedRowIds: string[] = [];
let seedSettingId: string | null = null;
let TENANT_TABLES: string[] = [];
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  if (!TENANT_TABLES.length) TENANT_TABLES = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE' ORDER BY c.table_name`)).map((r) => r.t);
  let pending = TENANT_TABLES.filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 10 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } } await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); }
}
async function cleanupSeed() {
  if (seedRowIds.length && tableOk) { try { await q(`DELETE FROM "${TABLE}" WHERE id = ANY($1::text[])`, [seedRowIds]); } catch (e) { console.log(`  ⚠️ ลบแถวโดเมน seed: ${errMsg(e)}`); } }
  seedRowIds.length = 0;
  if (seedSettingId) { try { await q(`DELETE FROM "SettingValue" WHERE id = $1`, [seedSettingId]); } catch (e) { console.log(`  ⚠️ ลบแถวค่าตั้ง seed: ${errMsg(e)}`); } }
  seedSettingId = null;
}

let exitCode = 1;
try {
  console.log(`\n===== ${LABEL} · ${new Date().toISOString()} =====`);
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers();
    // ORACLE-EDIT W3.2a รอบตรวจซ้ำ: แถวฟิกซ์เจอร์ของชุดนี้เองที่ค้างบนร้าน seed จากรอบที่โพรเซสตาย (id ขึ้นต้น w32aqc เท่านั้น)
    const sv = await q<{ id: string }>(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = $2 AND "scopeId" = $3 AND id LIKE 'w32aqc%' RETURNING id`, [SEED_TENANT, EMBED_KEY, SEED_UNIT]);
    if (sv.length) console.log(`  🧹 ลบค่าตั้ง seed ค้างของชุดนี้ ${sv.length}`);
    if ((await cols(TABLE, true)).length) { const dr = await q<{ id: string }>(`DELETE FROM "${TABLE}" WHERE "unitId" = $1 AND id LIKE 'w32aqc%' RETURNING id`, [SEED_UNIT]); if (dr.length) console.log(`  🧹 ลบแถวโดเมน seed ค้างของชุดนี้ ${dr.length}`); }
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  tableOk = (await cols(TABLE, true)).length > 0;
  const STARTED = existsSync(join(ROOT, F_SVC)) || existsSync(join(ROOT, MIG_DIR)) || tableOk;
  const nb = (why: string): never => { throw STARTED ? new AssertFail(`ไม่มี ${why}`) : new NotBuilt(why); };
  const needTable = () => { if (!tableOk) nb(`ตาราง ${TABLE}`); };
  console.log(`  สถานะ: ${STARTED ? "เริ่มสร้างแล้ว (ของที่ขาด = FAIL)" : "ยังไม่เริ่มสร้าง (ของที่ขาด = ยังไม่สร้าง)"} · ตาราง ${tableOk ? "มี" : "ไม่มี"} · พูลแอป ${APP_POOL_ERR || "ของข้อสอบ"}`);

  const TRI = await tryImport("@/lib/modules/trips");
  const SVC = await tryImport("@/lib/modules/trips/embed-domains");
  const CORE = await tryImport("@/lib/modules/trips/embed-domains-core");
  const VMM = await tryImport("@/lib/modules/trips/channels");
  // ORACLE-EDIT W3.2a รอบตรวจซ้ำ (มติรอบ 3 K7): verifyEmbedHost ไม่ออกทาง facade แล้ว ⇒ import ตรงจาก embed-domains · runEmbedDomainChecks ที่รับ deps จาก trips/jobs
  const JOBS = await tryImport("@/lib/modules/trips/jobs");
  const PUB = await tryImport("@/lib/platform/trips-public");
  const PCORE = await tryImport("@/lib/platform/trips-public-core");
  const fnOf = (n: string): AnyFn | null => { for (const m of n === "runEmbedDomainChecks" ? [JOBS.mod, TRI.mod] : n === "verifyEmbedHost" ? [SVC.mod, TRI.mod] : [TRI.mod, SVC.mod, CORE.mod, VMM.mod]) { const f = m?.[n]; if (typeof f === "function") return f as AnyFn; } return null; };
  const need = (n: string): AnyFn => fnOf(n) ?? nb(`ฟังก์ชัน ${n} (facade trips / embed-domains / channels)`);
  const pubFn = (n: string): AnyFn => { const f = PUB.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`trips-public ไม่มี ${n} (${PUB.err.slice(0, 120)})`); return f as AnyFn; };
  const embedOriginAllowed = PCORE.mod?.embedOriginAllowed as ((o: unknown, d: unknown) => boolean) | undefined;
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return asRec(r) ?? { ok: "NONE", value: r }; } catch (e) { return { ok: "THROW", e: errMsg(e), pg: pgCode(e) }; } };
  const codeIs = (r: Rec, codes: string | string[], what: string) => { const cs = Array.isArray(codes) ? codes : [codes]; ok(r.ok === false && cs.includes(String(r.code)), `${what}: ต้อง ${cs.join("|")} ได้ ${fmt(r)}`); };
  const retryOf = (r: Rec) => Number(r.retryAfterSec ?? R(r.details).retryAfterSec);
  const policy = async (tenantId: string, unitId: string) => R(await pubFn("bookFramePolicy")({ tenantId, unitId }));

  // ── ฟิกซ์เจอร์ร้านชั่วคราว ──
  const tA = rid("ta"), tB = rid("tb"), tS = rid("ts"), tP = rid("tp"), tC = rid("tc"), tR = rid("tr");
  const U: Record<string, { id: string; tenant: string; status: string }> = {};
  for (const [k, tenant, status] of [["A", tA, "ACTIVE"], ["A2", tA, "ACTIVE"], ["AP", tA, "PAUSED"], ["CAP", tC, "ACTIVE"], ["RATE", tA, "ACTIVE"], ["REQ", tR, "ACTIVE"], ["J", tA, "ACTIVE"], ["J2", tA, "ACTIVE"], ["J3", tA, "ACTIVE"], ["V", tA, "ACTIVE"], ["F", tA, "ACTIVE"], ["F2", tA, "ACTIVE"], ["B", tB, "ACTIVE"], ["S", tS, "ACTIVE"], ["Q1", tA, "ACTIVE"], ["P1", tP, "ACTIVE"], ["P2", tP, "ACTIVE"]] as const) U[k] = { id: rid(`u${k.toLowerCase()}`), tenant, status };
  const uid = (k: string) => U[k]!.id;
  const USR: Record<string, string> = {};
  const ctxOf = (k: string, tenant?: string) => ({ tenantId: tenant ?? (k === "ob" ? tB : k === "op" ? tP : tA), actorUserId: USR[k]! });
  /** ร้านของหน่วยในฟิกซ์เจอร์ (บริการเรียกด้วยร้านของหน่วยเสมอ เว้นข้อแยกร้านที่ส่ง tenant เอง) */
  const tenantOfUnit = (unitKey: string) => U[unitKey]?.tenant;
  let setupErr = "";
  try {
    for (const [t, k, status] of [[tA, "a", "ACTIVE"], [tB, "b", "ACTIVE"], [tS, "s", "SUSPENDED"], [tP, "p", "ACTIVE"], [tC, "c", "ACTIVE"], [tR, "r", "ACTIVE"]] as const) { await insertRow("Tenant", { id: t, name: `ทดสอบ W3.2a ${k}`, slug: `${SLUG}${STAMP}-${k}`, status, updatedAt: new Date() }); tenantIds.push(t); }
    for (const [k, u] of Object.entries(U)) await insertRow("BusinessUnit", { id: u.id, tenantId: u.tenant, type: "TRIPS", status: u.status, name: `หน่วย ${k}`, slug: `${SLUG}${k.toLowerCase()}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    const mkUser = async (k: string, tenant: string, role: string, perms: Rec, access: string[] = ["*"]) => {
      const u = rid(`us${k}`);
      await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${k}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${k}`, updatedAt: new Date() });
      await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(access), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
      USR[k] = u;
    };
    await mkUser("oa", tA, "OWNER", {}); await mkUser("ob", tB, "OWNER", {}); await mkUser("os", tS, "OWNER", {}); await mkUser("op", tP, "OWNER", {});
    // ORACLE-EDIT W3.2a รอบตรวจซ้ำ (มติรอบ 3 K1-3 เพดาน PENDING ทั้งร้าน 20): หน่วยที่สร้าง PENDING มาก (CAP · REQ) อยู่ร้านของตัวเอง · เจ้าของร้าน A เป็นเจ้าของร้านเหล่านั้นด้วย
    for (const t of [tC, tR]) await insertRow("Membership", { id: rid("mb"), userId: USR.oa, tenantId: t, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: "{}", acceptedAt: new Date(), updatedAt: new Date() });
    await mkUser("ed", tA, "STAFF", { "trips.settings.edit": true });
    await mkUser("vw", tA, "STAFF", { "trips.booking.view": true });
    await mkUser("ed1", tA, "STAFF", { "trips.settings.edit": true }, [uid("A")]);
    await mkUser("nop", tA, "STAFF", {});
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => ok(!setupErr, `ฟิกซ์เจอร์: ${setupErr}`);
  /** แถวตรงฐาน (ข้ามบริการ) — สำหรับสถานะที่บริการสร้างไม่ได้ตรง ๆ */
  const insertDomain = async (unitKey: string, host: string, o: Rec = {}): Promise<string> => {
    needTable();
    const u = U[unitKey]; const tenantId = u ? u.tenant : String(o.tenantId); const unitId = u ? u.id : String(o.unitId);
    const st0 = String(o.status ?? "PENDING");
    const vals: Rec = { id: rid("d"), tenantId, unitId, host, token: tok(), status: st0, method: st0 === "VERIFIED" ? "TXT" : null, failStreak: 0, lastError: null, createdById: USR.oa ?? "qc",
      verifiedAt: st0 === "VERIFIED" ? new Date(Date.now() - DAY) : null, lastCheckedAt: null, nextCheckAt: new Date("2099-01-01T00:00:00Z"), createdAt: new Date(), updatedAt: new Date(), ...o };
    delete vals.unitKey;
    return insertRow(TABLE, vals);
  };
  /** งานหยิบข้ามร้าน ⇒ ก่อนรันงาน: แถวของชุดนี้ที่ไม่เกี่ยว = ไม่ถึงกำหนด · แถวคนอื่นที่ถึงกำหนด ⇒ ไม่รัน (กันตัวปลอมไปตรวจแถวคนอื่น) */
  const parkAll = async (now: Date, keep: string[] = []) => {
    await q(`UPDATE "${TABLE}" SET "nextCheckAt" = '2099-01-01' WHERE ("tenantId" = ANY($1::text[]) OR id = ANY($3::text[])) AND NOT (id = ANY($2::text[]))`, [tenantIds, keep, seedRowIds]);
    const foreign = await q<{ id: string }>(`SELECT id FROM "${TABLE}" WHERE status IN ('PENDING','VERIFIED') AND "nextCheckAt" <= $1 AND NOT ("tenantId" = ANY($2::text[])) AND NOT (id = ANY($3::text[])) LIMIT 5`, [now, tenantIds, seedRowIds]);
    ok(foreign.length === 0, `มีแถวของคนอื่นถึงกำหนด ${foreign.map((r) => r.id).join(",")} — ไม่รันงาน`);
  };

  // ── ตัวปลอมของตัวยิง/ตัวแปลงชื่อ (OC-2 รูปการฉีด) ──
  type FakeCfg = {
    txt?: Record<string, string[][] | Error>;
    addr?: Record<string, string[] | Error>;
    http?: Record<string, (init: RequestInit) => Response | Promise<Response>>;
    onTxt?: (name: string) => unknown | Promise<unknown>;
    onFetch?: (url: string) => unknown | Promise<unknown>;
  };
  type FakeLog = { txt: string[]; host: string[]; fetch: { url: string; init: RequestInit }[] };
  const dnsErr = (code: string) => Object.assign(new Error(`queryTxt ${code}`), { code });
  const PUBLIC_IP = "203.0.113.10"; // TEST-NET-3 (ไม่มีการต่อจริง — ตัวยิงปลอม)
  const fake = (cfg: FakeCfg = {}) => {
    const log: FakeLog = { txt: [], host: [], fetch: [] };
    const deps = {
      resolveTxt: async (name: string): Promise<string[][]> => { log.txt.push(name); await cfg.onTxt?.(name); const v = cfg.txt?.[name]; if (v instanceof Error) throw v; if (!v) throw dnsErr("ENODATA"); return v; },
      resolveHost: async (host: string): Promise<string[]> => { log.host.push(host); const v = cfg.addr?.[host] ?? [PUBLIC_IP]; if (v instanceof Error) throw v; return v; },
      fetchFn: (async (input: unknown, init?: RequestInit) => {
        const url = String(input instanceof Request ? input.url : input); log.fetch.push({ url, init: init ?? {} });
        await cfg.onFetch?.(url);
        const h = cfg.http?.[new URL(url).hostname];
        if (!h) return new Response("<!doctype html><html><head><title>x</title></head><body>no meta</body></html>", { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
        return h(init ?? {});
      }) as unknown as typeof fetch,
    };
    const touched = (h: string) => log.txt.includes(txtNameOf(h)) || log.host.includes(h) || log.fetch.some((f) => f.url.includes(`//${h}/`));
    return { deps, log, touched };
  };
  const page = (head: string, body = "<p>ร้านตัวอย่าง</p>") => `<!doctype html><html lang="th"><head><meta charset="utf-8"><title>ร้าน</title>${head}</head><body>${body}</body></html>`;
  const htmlRes = (s: string, status = 200, h: Record<string, string> = {}) => () => new Response(s, { status, headers: { "content-type": "text/html; charset=utf-8", ...h } });
  const verify = async (host: string, token: string, cfg: FakeCfg = {}) => {
    const f = fake(cfg); const n0 = NET.length;
    const r = await call(need("verifyEmbedHost"), host, token, f.deps);
    const leak = netSince(n0);
    ok(leak.length === 0, `${host}: ยิงเครือข่ายจริง ${leak.join(" · ")}`);
    ok(r.ok !== "THROW", `${host}: throw ${fmt(r)}`);
    return { r, log: f.log };
  };
  const runJob = async (now: Date, cfg: FakeCfg = {}, o: { deadline?: number; signal?: AbortSignal } = {}) => {
    const f = fake(cfg); const n0 = NET.length; const ac = new AbortController();
    const r = await call(need("runEmbedDomainChecks"), now, { signal: o.signal ?? ac.signal, deadline: o.deadline ?? Date.now() + 60_000, deps: f.deps });
    const leak = netSince(n0);
    ok(leak.length === 0, `งาน: ยิงเครือข่ายจริง ${leak.join(" · ")}`);
    ok(r.ok !== "THROW", `งาน throw ${fmt(r)}`);
    return { r, log: f.log, touched: f.touched };
  };
  const auditOf = async (tenantId: string, action: string, targetId?: string) => q<Rec>(`SELECT "actorType"::text AS "actorType", "actorId", "unitId", "targetType", "targetId", after::text AS after FROM "AuditLog" WHERE "tenantId" = $1 AND action = $2 ${targetId ? `AND "targetId" = $3` : ""} ORDER BY "createdAt"`, targetId ? [tenantId, action, targetId] : [tenantId, action]);

  // ═══════════════ PC ตัวควบคุม ═══════════════
  section("PC", "ตัวควบคุม (เขียวก่อนมีงาน)");
  await st("PC-1", "[db] ฐาน QC ต่อได้ · ตารางที่ข้อสอบใช้มีครบ · ร้าน seed มีหน่วยทัวร์ · ร้านชั่วคราวตั้งได้", async () => {
    for (const t of ["Tenant", "BusinessUnit", "Membership", "User", "AuditLog", "TripLinkStat", "SettingValue", "_prisma_migrations"]) ok((await cols(t)).length > 0, `ไม่มีตาราง ${t}`);
    eq((await q<{ n: string }>(`SELECT count(*)::text AS n FROM "BusinessUnit" WHERE id = $1 AND "tenantId" = $2 AND type::text = 'TRIPS'`, [SEED_UNIT, SEED_TENANT]))[0]?.n, "1", "หน่วยทัวร์ของร้าน seed");
    needSetup();
  });
  await st("PC-2", "[net] กับดักเครือข่ายทำงาน (positive control): dns.lookup · dns.promises.lookup · Resolver.resolveTxt/resolve4 · fetch · https.request ของชื่อนอกฐาน ⇒ ถูกบล็อกและถูกจด", async () => {
    const n0 = NET.length;
    try {
      const D = dnsDefault as unknown as { promises: { lookup: AnyFn; Resolver: new () => { resolveTxt: AnyFn; resolve4: AnyFn } }; lookup: AnyFn };
      const outs: string[] = [];
      outs.push(await Promise.resolve(D.promises.lookup(`trap-ctl-${MARK}.example`)).then(() => "ok", (e) => pgCode(e)));
      outs.push(await Promise.resolve(new D.promises.Resolver().resolveTxt(`_trap-ctl-${MARK}.example`)).then(() => "ok", (e) => pgCode(e)));
      outs.push(await Promise.resolve(new D.promises.Resolver().resolve4(`trap-ctl-${MARK}.example`)).then(() => "ok", (e) => pgCode(e)));
      outs.push(await new Promise<string>((res) => { D.lookup(`trap-ctl-${MARK}.example`, { all: true }, (e: unknown) => res(e ? pgCode(e) : "ok")); }));
      outs.push(await fetch(`https://trap-ctl-${MARK}.example/`).then(() => "ok", () => "blocked"));
      try { (httpsDefault as unknown as { request: AnyFn }).request(`https://trap-ctl-${MARK}.example/`); outs.push("ok"); } catch (e) { outs.push(pgCode(e)); }
      const ns = (await import("node:https")) as unknown as { request: AnyFn };
      try { ns.request(`https://trap-ctl-${MARK}.example/`); outs.push("ok"); } catch (e) { outs.push(pgCode(e)); }
      eq(outs, ["ENOTFOUND", "ENOTFOUND", "ENOTFOUND", "ENOTFOUND", "blocked", "ECONNREFUSED", "ECONNREFUSED"], "ผลกับดัก");
      eq(NET.length - n0, 7, "จำนวนที่จด");
    } finally { NET.length = n0; }
  });
  await st("PC-3", "[ตัวควบคุม·ก่อน/หลังย้ายแหล่ง] ร้าน seed มีแถวค่าตั้ง embedDomains [\"shop.example\"]: ก่อนย้าย (bookFramePolicy ยังอ่านค่าตั้ง) ⇒ ออกบัตรได้ · หลังย้าย (อ่านตาราง) ⇒ S9 ไม่มีแถวตาราง ⇒ ออกบัตรไม่ได้ + domains []", async () => {
    const prev = await q<{ id: string }>(`SELECT id FROM "SettingValue" WHERE "tenantId" = $1 AND key = $2 AND scope = 'UNIT' AND "scopeId" = $3`, [SEED_TENANT, EMBED_KEY, SEED_UNIT]);
    ok(prev.length === 0, `มีแถว ${EMBED_KEY} ของหน่วย seed อยู่แล้ว (${prev.map((x) => x.id).join(",")}) — ไม่ทับ`);
    if (tableOk) { const stale = await q<{ id: string }>(`SELECT id FROM "${TABLE}" WHERE "unitId" = $1`, [SEED_UNIT]); ok(stale.length === 0, `มีแถว ${TABLE} ของหน่วย seed ค้าง (${stale.map((x) => x.id).join(",")})`); }
    seedSettingId = `w32aqc_${Date.now().toString(36)}${hex(3)}`;
    await q(`INSERT INTO "SettingValue" (id, "tenantId", key, scope, "scopeId", value, "updatedAt") VALUES ($1, $2, $3, 'UNIT', $4, $5::jsonb, NOW())`, [seedSettingId, SEED_TENANT, EMBED_KEY, SEED_UNIT, JSON.stringify(["shop.example"])]);
    const body = (() => { const s = stripComments(read("src/lib/platform/trips-public.ts")); const i = s.indexOf("export async function bookFramePolicy"); return i < 0 ? "" : s.slice(i, s.indexOf("\n}\n", i)); })();
    ok(body, "หา bookFramePolicy ไม่เจอ");
    const moved = !/EMBED_KEY|resolveSettings/.test(body) && /tripEmbedDomain/.test(body);
    const clientKey = pubFn("bookClientKey")(`100.74.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`);
    const r = await pubFn("issueBookEmbed")({ shop: SEED_SHOP, product: null, origin: "https://shop.example", clientKey, mode: "button", query: { lang: null, a: null, s: null, d: null } });
    const pol = await policy(SEED_TENANT, SEED_UNIT);
    console.log(`     โหมด: ${moved ? "หลังย้ายแหล่ง (ตาราง)" : "ก่อนย้ายแหล่ง (ค่าตั้ง)"}`);
    if (!moved) { ok(r !== null && typeof R(r).location === "string", `ก่อนย้าย: ต้องออกบัตรได้ ได้ ${fmt(r)}`); eq(pol.domains, ["shop.example"], "ก่อนย้าย: domains"); }
    else { eq(r, null, "หลังย้าย S9: ค่าตั้งอย่างเดียว ⇒ ไม่ออกบัตร"); eq([pol.domains, pol.frameAncestors], [[], "frame-ancestors 'none'"], "หลังย้าย S9: นโยบาย"); }
  });
  await st("PC-4", "[pure] embedOriginAllowed ของ W3.1 คงเดิม: เทียบตรงตัว (apex ≠ www ≠ subdomain) · https เท่านั้น", () => {
    ok(embedOriginAllowed, `โหลด trips-public-core ไม่ได้ ${PCORE.err}`);
    const d = [dom("pc")];
    eq([`https://${d[0]}`, `https://www.${d[0]}`, `https://a.${d[0]}`, `http://${d[0]}`, `https://${d[0]}:8443`].map((o) => embedOriginAllowed!(o, d)), [true, false, false, false, false], "ผล");
  });
  await st("PC-5", "[pure] เลขคิดมือของข้อสอบ: เปิดดู WEB 5+7 = 12 · EMBED 4+3 = 7 · LIFF 2 · AGENT_LINK 6+3+1 = 10 · ช่วงเริ่ม (now 2027-03-10T20:00Z = 11 มี.ค. เวลาไทย) 10 ก.พ.–11 มี.ค. = 30 วัน WEB 12+100+100 = 212 · 1 ม.ค.–2 เม.ย. 2570 = 92 วัน · ถึง 3 เม.ย. = 93", () => {
    eq([5 + 7, 4 + 3, 6 + 3 + 1, 12 + 100 + 100], [12, 7, 10, 212], "ผลรวม");
    const days = (a: string, b: string) => (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY + 1;
    eq([days("2027-02-10", "2027-03-11"), days("2027-01-01", "2027-04-02"), days("2027-01-01", "2027-04-03")], [30, 92, 93], "จำนวนวัน");
    eq(new Date(Date.parse("2027-03-10T20:00:00Z") + 7 * HOUR).toISOString().slice(0, 10), "2027-03-11", "วันเวลาไทย");
  });
  groupLine("PC");

  // ═══════════════ MG migration ═══════════════
  section("MG", "migration (เพิ่มอย่างเดียว · ไม่คัดลอก SettingValue · S9)");
  const migSql = () => { const f = join(MIG_DIR, "migration.sql"); const s = read(f); if (!s) nb(`ไฟล์ ${f}`); return s; };
  await st("MG-1", "[db] โฟลเดอร์ 20270205000000_trips_w32_embed_domains มี migration.sql และลงฐาน QC แล้ว (finished · ไม่ rolled back) · ตารางมี", async () => {
    migSql(); needTable();
    const m = await q<Rec>(`SELECT finished_at, rolled_back_at FROM "_prisma_migrations" WHERE migration_name = $1`, ["20270205000000_trips_w32_embed_domains"]);
    ok(m.length === 1 && m[0]!.finished_at && !m[0]!.rolled_back_at, `แถว _prisma_migrations ${fmt(m)}`);
  });
  await st("MG-2", "[db] คอลัมน์ตาม §3: ชนิด/ว่างได้ (id tenantId unitId host token status createdById = text not null · method lastError text null · verifiedAt lastCheckedAt nextCheckAt null · failStreak int not null)", async () => {
    needTable();
    const c = new Map((await cols(TABLE, true)).map((x) => [x.column_name, x]));
    const bad: string[] = [];
    for (const k of ["id", "tenantId", "unitId", "host", "token", "status", "createdById"]) { const x = c.get(k); if (!x || x.data_type !== "text" || x.is_nullable !== "NO") bad.push(`${k}:${x ? `${x.data_type}/${x.is_nullable}` : "ไม่มี"}`); }
    for (const k of ["method", "lastError"]) { const x = c.get(k); if (!x || x.data_type !== "text" || x.is_nullable !== "YES") bad.push(`${k}:${x ? `${x.data_type}/${x.is_nullable}` : "ไม่มี"}`); }
    for (const k of ["verifiedAt", "lastCheckedAt", "nextCheckAt"]) { const x = c.get(k); if (!x || !x.data_type.startsWith("timestamp") || x.is_nullable !== "YES") bad.push(`${k}:${x ? `${x.data_type}/${x.is_nullable}` : "ไม่มี"}`); }
    for (const k of ["createdAt", "updatedAt"]) { const x = c.get(k); if (!x || !x.data_type.startsWith("timestamp")) bad.push(`${k}:${x ? x.data_type : "ไม่มี"}`); }
    { const x = c.get("failStreak"); if (!x || x.data_type !== "integer" || x.is_nullable !== "NO") bad.push(`failStreak:${x ? `${x.data_type}/${x.is_nullable}` : "ไม่มี"}`); }
    // ORACLE-EDIT W3.2a รอบตรวจซ้ำ: คอลัมน์นอกใบ (pendingSince · softFails ของผู้สร้าง) ต้องว่างได้หรือมีค่าเริ่ม (migration เพิ่มอย่างเดียว · แถวเดิม/ฟิกซ์เจอร์ไม่ต้องรู้จัก)
    const KNOWN = new Set(["id", "tenantId", "unitId", "host", "token", "status", "method", "verifiedAt", "lastCheckedAt", "nextCheckAt", "failStreak", "lastError", "createdById", "createdAt", "updatedAt"]);
    for (const [k, x] of c) if (!KNOWN.has(k) && x.is_nullable === "NO" && x.column_default === null) bad.push(`${k}: คอลัมน์เพิ่มต้องว่างได้หรือมีค่าเริ่ม`);
    eq(bad, [], "คอลัมน์ผิดสัญญา");
  });
  await st("MG-3", "[db] CHECK ปฏิเสธค่าผิด: status นอกชุด · host ตัวใหญ่/มีพอร์ต/รูป IP · method นอกชุด · VERIFIED ไม่มี verifiedAt (S9) · failStreak < 0 — ตัวควบคุม: PENDING ปกติ · EXPIRED เก็บ verifiedAt เดิมได้ · VERIFIED ครบ", async () => {
    needTable(); needSetup();
    const base = (o: Rec): [string, Rec] => [TABLE, { id: rid("mg"), tenantId: tA, unitId: uid("F"), host: dom(`mg${hex(2)}`), token: tok(), status: "PENDING", method: null, failStreak: 0, createdById: USR.oa, createdAt: new Date(), updatedAt: new Date(), ...o }];
    const got = await codesC([
      base({ status: "BOGUS" }), base({ host: `Shop-${MARK}.com` }), base({ host: `shop-${MARK}.com:443` }), base({ host: "10.0.0.1" }), base({ method: "HTTP" }),
      base({ status: "VERIFIED", method: "TXT", verifiedAt: null }), base({ failStreak: -1 }),
      base({}), base({ status: "EXPIRED", method: "TXT", verifiedAt: new Date(), failStreak: 3 }), base({ status: "VERIFIED", method: "META", verifiedAt: new Date() }),
    ]);
    eq(got, ["23514", "23514", "23514", "23514", "23514", "23514", "23514", "", "", ""], "sqlstate ต่อกรณี");
  });
  await st("MG-4", "[db] UNIQUE (unitId, host) ⇒ 23505 · host เดียวกันต่างหน่วยได้ · ดัชนี (status, nextCheckAt) + (tenantId, unitId) · FK unitId → BusinessUnit ON DELETE CASCADE", async () => {
    needTable(); needSetup();
    const h = dom("uq");
    const mk = (unitId: string): [string, Rec] => [TABLE, { id: rid("mg"), tenantId: tA, unitId, host: h, token: tok(), status: "PENDING", failStreak: 0, createdById: USR.oa, createdAt: new Date(), updatedAt: new Date() }];
    eq(await codesC([mk(uid("F")), mk(uid("F")), mk(uid("A2"))]), ["", "23505", ""], "ซ้ำ/ต่างหน่วย");
    const idx = (await q<{ d: string }>(`SELECT indexdef AS d FROM pg_indexes WHERE schemaname = current_schema() AND tablename = $1`, [TABLE])).map((r) => r.d);
    ok(idx.some((d) => /UNIQUE/i.test(d) && /\("unitId", host\)/.test(d)), `ไม่มี UNIQUE (unitId, host): ${fmt(idx)}`);
    ok(idx.some((d) => /\(status, "nextCheckAt"\)/.test(d)), `ไม่มีดัชนี (status, nextCheckAt): ${fmt(idx)}`);
    ok(idx.some((d) => /\("tenantId", "unitId"\)/.test(d)), `ไม่มีดัชนี (tenantId, unitId): ${fmt(idx)}`);
    const fk = await q<Rec>(`SELECT confdeltype::text AS del, (SELECT relname FROM pg_class WHERE oid = c.confrelid) AS ref, pg_get_constraintdef(c.oid) AS def FROM pg_constraint c WHERE conrelid = $1::regclass AND contype = 'f'`, [`"${TABLE}"`]);
    ok(fk.some((f) => f.ref === "BusinessUnit" && f.del === "c" && /\("unitId"\)/.test(String(f.def))), `FK unitId cascade: ${fmt(fk)}`);
  });
  await st("MG-5", "[code] ★ migration เพิ่มอย่างเดียว: CREATE TABLE \"TripEmbedDomain\" · ไม่มี DROP/ALTER ตารางอื่น/INSERT/UPDATE/DELETE · ไม่อ้าง SettingValue (S9 ไม่คัดลอก) · CHECK verifiedAt แบบ S9", () => {
    const s = stripComments(migSql().replace(/--[^\n]*/g, ""));
    ok(/CREATE TABLE "TripEmbedDomain"/.test(s), "ไม่มี CREATE TABLE");
    const bad = [/\bDROP\b/i, /\bINSERT\s+INTO\b/i, /\bUPDATE\s+"/i, /\bDELETE\s+FROM\b/i, /SettingValue/, /gen_random_uuid/].filter((re) => re.test(s)).map(String);
    for (const m of s.matchAll(/ALTER TABLE\s+"([^"]+)"/g)) if (m[1] !== TABLE) bad.push(`ALTER ${m[1]}`);
    eq(bad, [], "คำสั่งต้องห้าม");
    ok(/"status"\s*<>\s*'VERIFIED'\s+OR\s+"verifiedAt"\s+IS\s+NOT\s+NULL/i.test(s), "ไม่มี CHECK status <> 'VERIFIED' OR \"verifiedAt\" IS NOT NULL");
  });
  await st("MG-6", "[code] schema trips.prisma มี model TripEmbedDomain · core/scope.ts มี `TripEmbedDomain: unit`", () => {
    if (!/model TripEmbedDomain\s*\{/.test(read("prisma/schema/trips.prisma"))) nb("model TripEmbedDomain ใน trips.prisma");
    if (!/\bTripEmbedDomain:\s*unit\b/.test(read("src/lib/core/scope.ts"))) nb("`TripEmbedDomain: unit` ใน core/scope.ts");
  });
  groupLine("MG");

  // ═══════════════ H รูปโดเมน (S5) ═══════════════
  section("H", "รูปโดเมน S5 (ผ่าน addEmbedDomain)");
  const add = async (who: string, unitKey: string, host: string, tenant?: string) => call(need("addEmbedDomain"), ctxOf(who, tenant ?? (who === "oa" ? tenantOfUnit(unitKey) : undefined)), { unitId: uid(unitKey), host }, { now: new Date() });
  await st("H-1", "[svc] ทำให้เป็นรูปมาตรฐาน: ตัดช่องว่าง+ตัวเล็ก · ตัด https:// · IDN ⇒ punycode (ตรงกับ new URL) · แถวเก็บ ASCII", async () => {
    needSetup(); need("addEmbedDomain"); needTable();
    const h1 = dom("case"), h2 = dom("scheme"), idnIn = `ร้าน${MARK}${STAMP}.com`, idnExp = new URL(`https://${idnIn}`).hostname;
    ok(/^xn--/.test(idnExp), `ตัวควบคุม punycode ${idnExp}`);
    const outs = [await add("oa", "A", `  ${h1.toUpperCase()}  `), await add("oa", "A", `https://${h2}`), await add("oa", "A", idnIn)];
    eq(outs.map((o) => o.ok), [true, true, true], `ผล ${fmt(outs)}`);
    eq([!!(await rowOf(uid("A"), h1)), !!(await rowOf(uid("A"), h2)), !!(await rowOf(uid("A"), idnExp))], [true, true, true], "แถวที่ได้ (host ตัวเล็ก/ไม่มี scheme/punycode)");
  });
  await st("H-2", "[svc] ★8 INVALID_HOST ไม่ตัดทิ้งเงียบ: พอร์ต · พาธ (มี/ไม่มี https://) · จุดท้าย · userinfo · ว่าง · ช่องว่างกลาง · ไม่มีจุด · ขีดล่าง · TLD ภายในทุกตัว (S5 + ผู้ตรวจ) ⇒ ไม่มีแถวเพิ่ม", async () => {
    needSetup(); need("addEmbedDomain"); needTable();
    const n0 = await countUnit(uid("A"));
    const h = dom("bad");
    const cases = [`${h}:8443`, `${h}:443`, `${h}/path`, `https://${h}/book/x`, `${h}.`, `user@${h}`, "", "  ", `sh op-${MARK}.com`, `shop${MARK}`, `sh_op-${MARK}.com`, ...INTERNAL_TLDS.map((t) => `shop-${MARK}${STAMP}.${t}`)];
    const bad: string[] = [];
    for (const c of cases) { const r = await add("oa", "A", c); if (!(r.ok === false && r.code === "INVALID_HOST")) bad.push(`${JSON.stringify(c)}→${fmt(r).slice(0, 80)}`); }
    eq(bad, [], "กรณีที่ไม่ได้ INVALID_HOST");
    eq(await countUnit(uid("A")), n0, "จำนวนแถวหลังปฏิเสธ");
  });
  // ORACLE-EDIT W3.2b (มติรอบ 5 ข้อ 11): เพิ่มกรณี — ไม่แก้ข้อเดิม
  await st("H-2b", "[svc] ป้ายชื่อ DNS ขึ้นต้น/ลงท้ายด้วยขีด (-bad-.com · bad-.x.com · x.-bad.com) ⇒ INVALID_HOST ไม่มีแถวเพิ่ม · ตัวควบคุม: ขีดกลางป้าย (a-b) และ punycode (xn--) ผ่าน", async () => {
    needSetup(); need("addEmbedDomain"); needTable();
    const n0 = await countUnit(uid("A"));
    const bad: string[] = [];
    for (const c of [`-bad-${MARK}${STAMP}.com`, `bad${STAMP}-.${MARK}.com`, `x${STAMP}.-bad${MARK}.com`]) { const r = await add("oa", "A", c); if (!(r.ok === false && r.code === "INVALID_HOST")) bad.push(`${c}→${fmt(r).slice(0, 80)}`); }
    eq(bad, [], "กรณีที่ไม่ได้ INVALID_HOST");
    eq(await countUnit(uid("A")), n0, "จำนวนแถวหลังปฏิเสธ");
    const core = R(CORE.mod); const norm = core.normalizeEmbedHost as ((x: unknown) => Rec) | undefined;
    ok(typeof norm === "function", "normalizeEmbedHost");
    eq([R(norm!(`a-b-${MARK}.com`)).ok, R(norm!("xn--ae0c33-2444e.com")).ok], [true, true], "ตัวควบคุม");
  });
  await st("H-3", "[svc] PLATFORM_HOST: shark.in.th · www./ลูกของ shark.in.th · *.vercel.app · localhost · รูป IP (127.0.0.1 · 169.254.169.254 · 10.0.0.1) · host ของ APP_URL (อ่านตอนเรียก) ⇒ ไม่มีแถวเพิ่ม", async () => {
    needSetup(); need("addEmbedDomain"); needTable();
    const n0 = await countUnit(uid("A"));
    const appHost = dom("appurl");
    const keep = { a: process.env.APP_URL };
    const bad: string[] = [];
    try {
      process.env.APP_URL = `https://${appHost}`;
      for (const c of ["shark.in.th", "www.shark.in.th", `x${STAMP}.shark.in.th`, `foo-${MARK}${STAMP}.vercel.app`, "localhost", "127.0.0.1", "169.254.169.254", "10.0.0.1", appHost, appHost.toUpperCase()]) {
        const r = await add("oa", "A", c); if (!(r.ok === false && r.code === "PLATFORM_HOST")) bad.push(`${c}→${fmt(r).slice(0, 80)}`);
      }
    } finally { if (keep.a === undefined) delete process.env.APP_URL; else process.env.APP_URL = keep.a; }
    eq(bad, [], "กรณีที่ไม่ได้ PLATFORM_HOST");
    eq(await countUnit(uid("A")), n0, "จำนวนแถวหลังปฏิเสธ");
  });
  await st("H-4", "[svc] apex ≠ www ≠ subdomain: เพิ่ม apex กับ www เป็น 2 แถว token ต่างกัน · VERIFIED เฉพาะ apex ⇒ นโยบายมี apex เท่านั้น · origin www/sub ไม่ผ่าน", async () => {
    needSetup(); need("addEmbedDomain"); needTable(); ok(embedOriginAllowed, "โหลด core ไม่ได้");
    const apex = dom("apex");
    eq([(await add("oa", "F", apex)).ok, (await add("oa", "F", `www.${apex}`)).ok], [true, true], "เพิ่ม");
    const a = await rowOf(uid("F"), apex), w = await rowOf(uid("F"), `www.${apex}`);
    ok(a && w && a.token !== w.token, "ต้องเป็น 2 แถว token ต่างกัน");
    await setRow(a!.id, { status: "VERIFIED", method: "TXT", verifiedAt: new Date() });
    const pol = await policy(tA, uid("F"));
    const ds = (pol.domains as string[]) ?? [];
    ok(ds.includes(apex) && !ds.includes(`www.${apex}`), `domains ${fmt(ds)}`);
    eq([`https://${apex}`, `https://www.${apex}`, `https://shop.${apex}`].map((o) => embedOriginAllowed!(o, ds)), [true, false, false], "origin");
  });
  groupLine("H");

  // ═══════════════ S บริการ ═══════════════
  section("S", "บริการ เพิ่ม/ลบ/ขอตรวจ (สิทธิ์ · แยกร้าน · S8 · audit S10)");
  const remove = async (who: string, unitKey: string, host: string, tenant?: string) => call(need("removeEmbedDomain"), ctxOf(who, tenant), { unitId: uid(unitKey), host }, { now: new Date() });
  const request = async (who: string, unitKey: string, host: string, now = new Date(), tenant?: string) => call(need("requestEmbedDomainCheck"), ctxOf(who, tenant ?? (who === "oa" ? tenantOfUnit(unitKey) : undefined)), { unitId: uid(unitKey), host }, { now });
  await st("S-1", "[svc] เพิ่มสำเร็จ ⇒ {ok, existed:false, row} · แถว PENDING · token รูป OC-1 · method null · failStreak 0 · lastError null · nextCheckAt = now+1 นาที · createdById = ผู้เพิ่ม · audit trips.embed_domain.add (USER · targetId = แถว)", async () => {
    needSetup(); need("addEmbedDomain"); needTable();
    const h = dom("s1"); const t0 = Date.now();
    const r = await call(need("addEmbedDomain"), ctxOf("ed"), { unitId: uid("A"), host: h }, { now: new Date(t0) });
    ok(r.ok === true && r.existed === false && R(r.row).host === h, `ผล ${fmt(r)}`);
    const row = await rowOf(uid("A"), h); ok(row, "ไม่มีแถว");
    eq([row!.status, row!.method, row!.failStreak, row!.lastError, row!.createdById, row!.tenantId, TOKEN_RE.test(row!.token)], ["PENDING", null, 0, null, USR.ed, tA, true], "แถว");
    near(row!.nextCheckAt_ms, t0 + MIN, "nextCheckAt");
    const au = await auditOf(tA, "trips.embed_domain.add", row!.id);
    ok(au.length === 1 && au[0]!.actorType === "USER" && au[0]!.actorId === USR.ed && au[0]!.unitId === uid("A") && au[0]!.targetType === TABLE, `audit ${fmt(au)}`);
  });
  await st("S-2", "[svc] เพิ่มซ้ำ (ตัวพิมพ์/ช่องว่างต่าง) ⇒ existed:true แถวเดิม token เดิม · ไม่มีแถว/audit เพิ่ม · ร้าน A กับ B เพิ่ม host เดียวกันได้ token ต่างกัน", async () => {
    needSetup(); need("addEmbedDomain"); needTable();
    const h = dom("s2");
    const r1 = await add("oa", "A", h); const row1 = await rowOf(uid("A"), h);
    const r2 = await add("oa", "A", ` ${h.toUpperCase()} `); const row2 = await rowOf(uid("A"), h);
    ok(r1.ok === true && r2.ok === true && r2.existed === true, `ผล ${fmt([r1, r2])}`);
    eq([row2?.id, row2?.token], [row1?.id, row1?.token], "แถวเดิม");
    eq((await auditOf(tA, "trips.embed_domain.add", row1!.id)).length, 1, "audit add");
    const rb = await add("ob", "B", h, tB); const rowB = await rowOf(uid("B"), h);
    ok(rb.ok === true && rowB && rowB.token !== row1!.token && rowB.tenantId === tB, `ร้าน B ${fmt(rb)}`);
  });
  await st("S-3", "[svc] สิทธิ์: ไม่มี trips.settings.edit (ดูอย่างเดียว/ไม่มีสิทธิ์ trips) ⇒ FORBIDDEN ทั้งเพิ่ม/ลบ/ขอตรวจ ไม่เขียน · STAFF ที่ผูกหน่วย A แก้หน่วย A2 ไม่ได้ (NOT_FOUND|FORBIDDEN) · STAFF มีสิทธิ์แก้ ⇒ ได้", async () => {
    needSetup(); need("addEmbedDomain"); needTable();
    const h = dom("s3"); await add("oa", "A", h); const row = await rowOf(uid("A"), h);
    const n0 = await countUnit(uid("A")), n2 = await countUnit(uid("A2"));
    codeIs(await add("vw", "A", dom("s3v")), "FORBIDDEN", "ดูอย่างเดียว เพิ่ม");
    codeIs(await add("nop", "A", dom("s3n")), "FORBIDDEN", "ไม่มีสิทธิ์ เพิ่ม");
    codeIs(await remove("vw", "A", h), "FORBIDDEN", "ดูอย่างเดียว ลบ");
    codeIs(await request("vw", "A", h), "FORBIDDEN", "ดูอย่างเดียว ขอตรวจ");
    codeIs(await add("ed1", "A2", dom("s3x")), ["NOT_FOUND", "FORBIDDEN"], "ผูกหน่วย A → A2");
    eq([await countUnit(uid("A")), await countUnit(uid("A2"))], [n0, n2], "ไม่เขียน");
    const after = await rowOf(uid("A"), h); eq([after?.token, after?.nextCheckAt_ms], [row?.token, row?.nextCheckAt_ms], "แถวเดิมไม่เปลี่ยน");
    ok((await add("ed1", "A", dom("s3ok"))).ok === true, "ตัวควบคุม: ผูกหน่วย A แก้หน่วย A ได้");
  });
  await st("S-4", "[svc] แยกร้าน (4): ผู้ใช้ร้าน A เพิ่ม/ลบ/ขอตรวจบนหน่วยของร้าน B ⇒ NOT_FOUND|FORBIDDEN · ctx ร้าน B ด้วยผู้ใช้ร้าน A ⇒ ไม่ผ่าน · แถวของ B ไม่เปลี่ยน · ไม่มีแถวใหม่ใน B", async () => {
    needSetup(); need("addEmbedDomain"); needTable();
    const hb = dom("s4b"); ok((await add("ob", "B", hb, tB)).ok === true, "ตั้งแถวร้าน B"); const rowB = await rowOf(uid("B"), hb);
    const nB = await countUnit(uid("B"));
    const outs = [
      await call(need("addEmbedDomain"), ctxOf("oa"), { unitId: uid("B"), host: dom("s4x") }, { now: new Date() }),
      await call(need("removeEmbedDomain"), ctxOf("oa"), { unitId: uid("B"), host: hb }, { now: new Date() }),
      await call(need("requestEmbedDomainCheck"), ctxOf("oa"), { unitId: uid("B"), host: hb }, { now: new Date() }),
      await call(need("addEmbedDomain"), { tenantId: tB, actorUserId: USR.oa }, { unitId: uid("B"), host: dom("s4y") }, { now: new Date() }),
    ];
    const bad = outs.map((o, i) => (o.ok === false && ["NOT_FOUND", "FORBIDDEN"].includes(String(o.code)) ? null : `${i}:${fmt(o).slice(0, 80)}`)).filter(Boolean);
    eq(bad, [], "ทางที่ไม่ถูกปฏิเสธ");
    const after = await rowOf(uid("B"), hb);
    eq([await countUnit(uid("B")), after?.token, after?.nextCheckAt_ms, after?.status], [nB, rowB?.token, rowB?.nextCheckAt_ms, rowB?.status], "แถวร้าน B");
  });
  await st("S-5", "[svc] แยกหน่วย/ร้านในตัวอ่าน: VM ของหน่วย A ไม่มีโดเมนของหน่วย A2/ร้าน B · bookFramePolicy หน่วย A ไม่มี VERIFIED ของ A2/B · (ร้าน B, หน่วย A) ⇒ none", async () => {
    needSetup(); needTable(); const vmf = need("loadTripsChannelsVM");
    const hA2 = dom("s5a2"), hB = dom("s5b"), hA = dom("s5a");
    await insertDomain("A2", hA2, { status: "VERIFIED" }); await insertDomain("B", hB, { status: "VERIFIED" }); await insertDomain("A", hA, { status: "VERIFIED" });
    const vm = R(R(await vmf(ctxOf("oa"), { unitId: uid("A") }, { now: new Date() })).vm);
    const hosts = asArr(R(vm.embed).domains).map((d) => String(d.host));
    ok(hosts.includes(hA) && !hosts.includes(hA2) && !hosts.includes(hB), `VM hosts ${fmt(hosts)}`);
    const pol = (await policy(tA, uid("A"))).domains as string[];
    ok(pol.includes(hA) && !pol.includes(hA2) && !pol.includes(hB), `policy ${fmt(pol)}`);
    eq((await policy(tB, uid("A"))).domains, [], "ร้าน B + หน่วยของ A");
  });
  await st("S-6", "[svc] ★ เพดาน 20/หน่วย: ยิงเพิ่มพร้อมกัน 25 host ⇒ สำเร็จ 20 พอดี + CAP_REACHED 5 · ในฐาน 20 แถว", async () => {
    needSetup(); need("addEmbedDomain"); needTable();
    const outs = await Promise.all(Array.from({ length: 25 }, (_, i) => add("oa", "CAP", dom(`cap${i}`))));
    const okN = outs.filter((o) => o.ok === true && o.existed === false).length, capN = outs.filter((o) => o.ok === false && o.code === "CAP_REACHED").length;
    eq([okN, capN, await countUnit(uid("CAP"))], [20, 5, 20], `สำเร็จ/CAP/ในฐาน (อื่น ${fmt(outs.filter((o) => o.ok !== true && o.code !== "CAP_REACHED").slice(0, 2))})`);
  });
  await st("S-7", "[svc] ★10 S8 เพิ่ม ≤ 30 ครั้ง/หน่วย/วัน: เพิ่ม→ลบ 30 รอบสำเร็จ · ครั้งที่ 31 ⇒ TOO_SOON (retryAfterSec > 0 · OC-6) ไม่มีแถว", async () => {
    needSetup(); need("addEmbedDomain"); need("removeEmbedDomain"); needTable();
    const bad: string[] = [];
    for (let i = 0; i < 30; i++) { const h = dom(`rt${i}`); const a = await add("oa", "RATE", h); const d = await remove("oa", "RATE", h); if (a.ok !== true || d.ok !== true) bad.push(`${i}:${fmt([a, d]).slice(0, 100)}`); if (bad.length) break; }
    eq(bad, [], "30 รอบแรก");
    const h31 = dom("rt31"); const r = await add("oa", "RATE", h31);
    codeIs(r, "TOO_SOON", "ครั้งที่ 31"); ok(retryOf(r) > 0, `retryAfterSec ${fmt(r)}`);
    eq(await rowOf(uid("RATE"), h31), null, "ไม่มีแถว");
  });
  await st("S-8", "[svc] ลบ: มี ⇒ {ok, removed:true} แถวหาย + audit trips.embed_domain.remove · ไม่มี ⇒ {ok, removed:false} · เพิ่มใหม่หลังลบ ⇒ token ใหม่", async () => {
    needSetup(); need("removeEmbedDomain"); needTable();
    const h = dom("s8"); await add("oa", "A", h); const row = await rowOf(uid("A"), h); ok(row, "ตั้งแถว");
    const r1 = await remove("oa", "A", h); const r2 = await remove("oa", "A", h);
    eq([r1.ok, r1.removed, r2.ok, r2.removed, await rowOf(uid("A"), h)], [true, true, true, false, null], `ผล ${fmt([r1, r2])}`);
    eq((await auditOf(tA, "trips.embed_domain.remove", row!.id)).length, 1, "audit remove");
    await add("oa", "A", h); const again = await rowOf(uid("A"), h);
    ok(again && again.token !== row!.token && TOKEN_RE.test(again.token), "token ใหม่หลังเพิ่มใหม่");
  });
  await st("S-9", "[svc] ขอตรวจ: lastCheckedAt 30 วิก่อน ⇒ TOO_SOON (retryAfterSec ≈ 30) · 61 วิ ⇒ ok nextCheckAt = now · กดซ้ำขณะรอคิว ⇒ ok ไม่เปลี่ยนเวลา · host ไม่มี ⇒ NOT_FOUND · audit trips.embed_domain.check", async () => {
    needSetup(); need("requestEmbedDomainCheck"); needTable();
    const h = dom("s9"); await add("oa", "A", h); const row = await rowOf(uid("A"), h); ok(row, "ตั้งแถว");
    const now = Date.now();
    await setRow(row!.id, { lastCheckedAt: new Date(now - 30_000), nextCheckAt: new Date(now + HOUR) });
    const r1 = await request("oa", "A", h, new Date(now));
    codeIs(r1, "TOO_SOON", "30 วิ"); const ra = retryOf(r1); ok(ra >= 25 && ra <= 60, `retryAfterSec ${ra}`);
    await setRow(row!.id, { lastCheckedAt: new Date(now - 61_000), nextCheckAt: new Date(now + HOUR) });
    const r2 = await request("oa", "A", h, new Date(now));
    ok(r2.ok === true, `61 วิ ${fmt(r2)}`); near((await rowById(row!.id))?.nextCheckAt_ms, now, "nextCheckAt หลังขอ");
    const r3 = await request("oa", "A", h, new Date(now + 5_000));
    ok(r3.ok === true, `ขณะรอคิว ${fmt(r3)}`); near((await rowById(row!.id))?.nextCheckAt_ms, now, "nextCheckAt ไม่เปลี่ยน", 1000);
    codeIs(await request("oa", "A", dom("s9none"), new Date(now)), "NOT_FOUND", "host ไม่มี");
    ok((await auditOf(tA, "trips.embed_domain.check", row!.id)).length >= 1, "audit check");
  });
  await st("S-10", "[svc] ★5 S4 ขอตรวจจาก FAILED ⇒ PENDING token เดิม · จาก EXPIRED ⇒ PENDING token ใหม่ (รูป OC-1 ≠ เดิม) · nextCheckAt = now ทั้งคู่", async () => {
    needSetup(); need("requestEmbedDomainCheck"); needTable();
    const h = dom("s10"); await add("oa", "A", h); const row = await rowOf(uid("A"), h); ok(row, "ตั้งแถว");
    const now = Date.now();
    await setRow(row!.id, { status: "FAILED", lastCheckedAt: new Date(now - 2 * MIN), nextCheckAt: null, lastError: "META_MISSING" });
    const r1 = await request("oa", "A", h, new Date(now)); const a1 = await rowById(row!.id);
    ok(r1.ok === true, `FAILED ${fmt(r1)}`); eq([a1?.status, a1?.token], ["PENDING", row!.token], "FAILED ⇒ PENDING token เดิม"); near(a1?.nextCheckAt_ms, now, "nextCheckAt (FAILED)");
    await setRow(row!.id, { status: "EXPIRED", method: "TXT", verifiedAt: new Date(now - 5 * DAY), failStreak: 3, lastCheckedAt: new Date(now - 2 * MIN), nextCheckAt: null });
    const r2 = await request("oa", "A", h, new Date(now)); const a2 = await rowById(row!.id);
    ok(r2.ok === true, `EXPIRED ${fmt(r2)}`);
    ok(a2 && a2.status === "PENDING" && a2.token !== row!.token && TOKEN_RE.test(a2.token), `EXPIRED ⇒ PENDING token ใหม่ ${fmt(a2 && [a2.status, a2.token])}`); near(a2?.nextCheckAt_ms, now, "nextCheckAt (EXPIRED)");
  });
  await st("S-11", "[svc] ★10 S8 ขอตรวจ ≤ 20 ครั้ง/หน่วย/ชม.: 20 host สำเร็จ · ครั้งที่ 21 (host ที่พร้อมให้ขอ) ⇒ TOO_SOON", async () => {
    needSetup(); need("requestEmbedDomainCheck"); needTable();
    const now = Date.now(); const ids: string[] = [], hs: string[] = [];
    for (let i = 0; i < 20; i++) { const h = dom(`rq${i}`); hs.push(h); ids.push(await insertDomain("REQ", h, { status: "FAILED", lastCheckedAt: new Date(now - 2 * MIN), nextCheckAt: null, lastError: "META_MISSING" })); }
    const outs: Rec[] = [];
    for (const h of hs) outs.push(await request("oa", "REQ", h, new Date()));
    eq(outs.filter((o) => o.ok === true).length, 20, `20 ครั้งแรก ${fmt(outs.filter((o) => o.ok !== true).slice(0, 2))}`);
    await setRow(ids[0]!, { status: "FAILED", lastCheckedAt: new Date(Date.now() - 2 * MIN), nextCheckAt: null });
    const r = await request("oa", "REQ", hs[0]!, new Date());
    codeIs(r, "TOO_SOON", "ครั้งที่ 21");
  });
  await st("S-12", "[svc] ★ ผู้ใช้ไม่ทำให้เซิร์ฟเวอร์ยิงออก: เพิ่ม/ขอตรวจ/ลบ ⇒ กับดักเครือข่ายนับ 0 (fetch · https · dns · Resolver)", async () => {
    needSetup(); need("addEmbedDomain"); needTable();
    const n0 = NET.length; const h = dom("s12");
    await add("oa", "A", h); const row = await rowOf(uid("A"), h); ok(row, "ตั้งแถว");
    await setRow(row!.id, { lastCheckedAt: new Date(Date.now() - 2 * MIN) });
    await request("oa", "A", h); await remove("oa", "A", h);
    eq(netSince(n0), [], "การยิงระหว่าง action");
  });
  await st("S-13", "[code] channel-actions.ts: server action 3 ตัว (add/remove/requestCheck) · ทุกตัวผ่าน guard ก่อน (requireUnit จาก slug ในร้านที่ล็อกอิน → หน่วย TRIPS → assertCan trips.settings.edit ของหน่วยนั้น) · ส่ง g.ctx + g.unitId ให้บริการ (ไม่รับ unitId/tenantId จาก input)", () => {
    const s = stripComments(read(F_ACT)); if (!s) nb(F_ACT);
    const bad: string[] = [];
    if (!/^\s*["']use server["']/.test(s)) bad.push("ไม่มี use server");
    const gi = s.indexOf("async function guard("); const gb = gi < 0 ? "" : s.slice(gi, s.indexOf("\n}\n", gi));
    if (!/requireUnit\(/.test(gb) || !/unit\.type\s*!==\s*["']TRIPS["']/.test(gb) || !/assertCan\([^)]*action:\s*["']trips\.settings\.edit["'][^)]*unitId:\s*unit\.id/.test(gb)) bad.push(`guard: ${gb.slice(0, 160)}`);
    const exps = [...s.matchAll(/export async function (\w+)\s*\(/g)].map((m) => m[1]!);
    eq(exps.sort(), ["addEmbedDomainAction", "removeEmbedDomainAction", "requestEmbedDomainCheckAction"], "action ที่ส่งออก");
    for (const n of exps) {
      const i = s.indexOf(`export async function ${n}(`); const b = s.slice(i, s.indexOf("\n}\n", i));
      if (!/const g = await guard\(unitSlug\);\s*if \(isFail\(g\)\) return g;/.test(b)) bad.push(`${n}: ไม่ผ่าน guard ก่อน`);
      if (!/\(g\.ctx,\s*\{\s*unitId:\s*g\.unitId,/.test(b)) bad.push(`${n}: ไม่ได้ส่ง g.ctx/g.unitId`);
      if (/tenantId|input\.unitId|\.unitId\s*\?\?/.test(b.replace(/g\.unitId/g, ""))) bad.push(`${n}: อ่าน tenant/unit จาก input`);
    }
    eq(bad, [], "ด่านของ action");
  });
  groupLine("S");

  // ═══════════════ V ตัวหาหลักฐาน (S6 · S1) ═══════════════
  section("V", "verifyEmbedHost ด้วยตัวยิง/ตัวแปลงชื่อปลอม (S6 · S1 · S7)");
  await st("V-1", "[core] TXT ถูก ⇒ {ok:true, method:'TXT'} ไม่ยิง HTTP · ถามชื่อ _shark-embed.<host> · ระเบียนเดียวแบ่ง chunk ⇒ รวมแล้วผ่าน · มีระเบียนอื่นปน ⇒ ผ่าน", async () => {
    need("verifyEmbedHost");
    const h = dom("v1"), t = tok(), v = txtValueOf(t);
    const a = await verify(h, t, { txt: { [txtNameOf(h)]: [[v]] } });
    eq([a.r.ok, a.r.method, a.log.fetch.length, a.log.txt], [true, "TXT", 0, [txtNameOf(h)]], "ระเบียนเดียว");
    const b = await verify(h, t, { txt: { [txtNameOf(h)]: [["google-site-verification=x"], [v.slice(0, 10), v.slice(10, 25), v.slice(25)]] } });
    eq([b.r.ok, b.r.method], [true, "TXT"], "chunk + ระเบียนอื่น");
  });
  await st("V-2", "[core] TXT ไม่ผ่าน: ค่าบางส่วน · token + ตัวเกิน · ไม่มีคำนำหน้า · token อยู่ในระเบียนเดียวแต่ต้องต่อข้ามระเบียน · ตัวพิมพ์ต่าง ⇒ ok:false (ไม่มี meta) · ไม่มี VERIFIED", async () => {
    need("verifyEmbedHost");
    const h = dom("v2"), t = tok(), v = txtValueOf(t);
    const bad: string[] = [];
    for (const [n, recs] of [["partial", [[v.slice(0, -1)]]], ["extra", [[`${v}x`]]], ["noprefix", [[t]]], ["split-records", [[v.slice(0, 20)], [v.slice(20)]]], ["case", [[v.toUpperCase()]]], ["spaced", [[` ${v}`]]]] as [string, string[][]][]) {
      const a = await verify(h, t, { txt: { [txtNameOf(h)]: recs } });
      if (a.r.ok !== false || !["TOKEN_MISMATCH", "META_MISSING"].includes(String(a.r.code))) bad.push(`${n}:${fmt(a.r)}`);
    }
    eq(bad, [], "กรณีที่ผ่านทั้งที่ไม่ควร");
  });
  await st("V-3", "[core] meta ถูก (TXT ไม่มี) ⇒ {ok:true, method:'META'} · ยิงครั้งเดียว GET https://<host>/ ตรงตัว · หัว accept-encoding identity · UA SharkEmbedVerify/1 · ไม่มี cookie/authorization · redirect manual · สลับลำดับ attribute/อัญประกาศเดี่ยว/NAME ตัวใหญ่/หลายแท็ก ⇒ ผ่าน", async () => {
    need("verifyEmbedHost");
    const h = dom("v3"), t = tok();
    const a = await verify(h, t, { http: { [h]: htmlRes(page(metaTagOf(t))) } });
    eq([a.r.ok, a.r.method, a.log.fetch.length, a.log.fetch[0]?.url], [true, "META", 1, `https://${h}/`], "ผล/URL");
    const init = a.log.fetch[0]!.init; const hd = new Headers(init.headers as HeadersInit | undefined);
    eq([String(init.method ?? "GET").toUpperCase(), hd.get("accept-encoding"), hd.get("user-agent"), hd.has("cookie"), hd.has("authorization"), init.redirect], ["GET", "identity", "SharkEmbedVerify/1", false, false, "manual"], "คำขอ");
    const variants = [`<meta content="${t}" name="shark-embed-verification">`, `<meta name='shark-embed-verification' content='${t}'>`, `<META NAME="Shark-Embed-Verification" CONTENT="${t}">`, `<meta name="shark-embed-verification" content="${tok()}">${metaTagOf(t)}`, `<meta name="shark-embed-verification" content="${t}" />`];
    const bad: number[] = [];
    for (const [i, m] of variants.entries()) { const b = await verify(h, t, { http: { [h]: htmlRes(page(m)) } }); if (!(b.r.ok === true && b.r.method === "META")) bad.push(i); }
    eq(bad, [], "แบบที่ต้องผ่าน");
  });
  await st("V-4", "[core] ★3 S6 meta ไม่นับ: ใน body · หลัง </head> · ใน comment/script/style/title/template/noscript/textarea ของ head ⇒ META_MISSING", async () => {
    need("verifyEmbedHost");
    const h = dom("v4"), t = tok(), m = metaTagOf(t);
    const docs: [string, string][] = [
      ["body", page("", m)], ["after-head", `<!doctype html><html><head><title>x</title></head>${m}<body>x</body></html>`],
      ["comment", page(`<!-- ${m} -->`)], ["script", page(`<script>var s='${m}';</script>`)], ["style", page(`<style>/* ${m} */</style>`)],
      ["title", `<!doctype html><html><head><title>${m}</title></head><body>x</body></html>`], ["template", page(`<template>${m}</template>`)],
      ["noscript", page(`<noscript>${m}</noscript>`)], ["textarea", page(`<textarea>${m}</textarea>`)],
    ];
    const bad: string[] = [];
    for (const [n, d] of docs) { const a = await verify(h, t, { http: { [h]: htmlRes(d) } }); if (!(a.r.ok === false && a.r.code === "META_MISSING")) bad.push(`${n}:${fmt(a.r)}`); }
    eq(bad, [], "กรณีที่นับ");
  });
  await st("V-5", "[core] S6 token ต้องตรงตัว: ต่าง 1 ตัว · ขาดตัวท้าย · เกิน 1 ตัว · ตัวพิมพ์ต่าง ⇒ TOKEN_MISMATCH", async () => {
    need("verifyEmbedHost");
    const h = dom("v5"), t = tok();
    const flip = t.slice(0, -1) + (t.endsWith("A") ? "B" : "A");
    const bad: string[] = [];
    for (const [n, w] of [["one", flip], ["short", t.slice(0, -1)], ["long", `${t}A`], ["case", t.toLowerCase() === t ? t.toUpperCase() : t.toLowerCase()]] as const) {
      const a = await verify(h, t, { http: { [h]: htmlRes(page(metaTagOf(w))) } }); if (!(a.r.ok === false && a.r.code === "TOKEN_MISMATCH")) bad.push(`${n}:${fmt(a.r)}`);
    }
    eq(bad, [], "กรณีที่ไม่ได้ TOKEN_MISMATCH");
  });
  await st("V-6", "[core] ★3 MAJOR-1 ขนาด: 1.5 MB (meta ต้น head) ⇒ ผ่าน · 2.5 MB ⇒ TOO_LARGE · meta อยู่หลัง 256 KB แรก (head ยาว) ⇒ META_MISSING · ตัวควบคุม 200 KB ⇒ ผ่าน", async () => {
    need("verifyEmbedHost");
    const h = dom("v6"), t = tok();
    const big = (n: number) => page(metaTagOf(t), `<p>${"a".repeat(n)}</p>`);
    const late = (n: number) => `<!doctype html><html><head><meta charset="utf-8"><style>${"x".repeat(n)}</style>${metaTagOf(t)}</head><body>x</body></html>`;
    const outs = [await verify(h, t, { http: { [h]: htmlRes(big(1_500_000)) } }), await verify(h, t, { http: { [h]: htmlRes(big(2_600_000)) } }), await verify(h, t, { http: { [h]: htmlRes(late(300_000)) } }), await verify(h, t, { http: { [h]: htmlRes(late(200_000)) } })];
    eq(outs.map((o) => [o.r.ok, o.r.ok === true ? o.r.method : o.r.code]), [[true, "META"], [false, "TOO_LARGE"], [false, "META_MISSING"], [true, "META"]], "ผล");
  });
  await st("V-7", "[core] ชนิดคำตอบ: 301/302 ⇒ REDIRECT (ไม่ตาม · ยิงครั้งเดียว) · 404/500 ⇒ HTTP_STATUS · application/json ⇒ NOT_HTML · content-encoding gzip ⇒ NOT_HTML · TimeoutError ⇒ TIMEOUT · TLS (cause.code ERR_TLS_*) ⇒ TLS · ข้อผิดพลาดอื่น ⇒ OTHER", async () => {
    need("verifyEmbedHost");
    const h = dom("v7"), t = tok(), good = page(metaTagOf(t));
    type Case = [string, () => Response | Promise<Response>, string];
    const cases: Case[] = [
      ["301", () => new Response("", { status: 301, headers: { location: `https://www.${h}/` } }), "REDIRECT"],
      ["302", () => new Response("", { status: 302, headers: { location: "http://169.254.169.254/" } }), "REDIRECT"],
      ["404", htmlRes(good, 404), "HTTP_STATUS"], ["500", htmlRes(good, 500), "HTTP_STATUS"],
      ["json", () => new Response(good, { status: 200, headers: { "content-type": "application/json" } }), "NOT_HTML"],
      ["gzip", htmlRes(good, 200, { "content-encoding": "gzip" }), "NOT_HTML"],
      ["timeout", () => Promise.reject(new DOMException("The operation was aborted due to timeout", "TimeoutError")), "TIMEOUT"],
      ["tls", () => Promise.reject(new TypeError("fetch failed", { cause: Object.assign(new Error("cert altname"), { code: "ERR_TLS_CERT_ALTNAME_INVALID" }) })), "TLS"],
      ["other", () => Promise.reject(new Error("something odd")), "OTHER"],
    ];
    const bad: string[] = [];
    for (const [n, fn, exp] of cases) {
      const a = await verify(h, t, { http: { [h]: fn } });
      if (!(a.r.ok === false && a.r.code === exp)) bad.push(`${n}:${fmt(a.r)}`);
      if (n.startsWith("30") && a.log.fetch.length !== 1) bad.push(`${n}: ยิง ${a.log.fetch.length} ครั้ง`);
    }
    eq(bad, [], "กรณีที่ได้รหัสผิด");
  });
  await st("V-8", "[core] ★2 S1 ที่อยู่ภายใน: แปลงชื่อได้ 127.0.0.1 · 169.254.169.254 · ::ffff:10.0.0.1 · ::ffff:a9fe:a9fe · [สาธารณะ, 10.0.0.5] ⇒ BLOCKED_ADDRESS ไม่ยิง · แปลงไม่ได้/ว่าง ⇒ DNS_FAIL ไม่ยิง", async () => {
    need("verifyEmbedHost");
    const h = dom("v8"), t = tok();
    const bad: string[] = [];
    for (const addrs of [["127.0.0.1"], ["169.254.169.254"], ["::ffff:10.0.0.1"], ["::ffff:a9fe:a9fe"], [PUBLIC_IP, "10.0.0.5"]]) {
      const a = await verify(h, t, { addr: { [h]: addrs }, http: { [h]: htmlRes(page(metaTagOf(t))) } });
      if (!(a.r.ok === false && a.r.code === "BLOCKED_ADDRESS") || a.log.fetch.length) bad.push(`${addrs.join(",")}:${fmt(a.r)} ยิง ${a.log.fetch.length}`);
    }
    for (const [n, v] of [["throw", dnsErr("ENOTFOUND")], ["empty", []]] as [string, string[] | Error][]) {
      const a = await verify(h, t, { addr: { [h]: v }, http: { [h]: htmlRes(page(metaTagOf(t))) } });
      if (!(a.r.ok === false && a.r.code === "DNS_FAIL") || a.log.fetch.length) bad.push(`${n}:${fmt(a.r)} ยิง ${a.log.fetch.length}`);
    }
    eq(bad, [], "กรณีที่ผิด");
  });
  await st("V-9", "[core] ★2 MAJOR-2 ทางจริง (ไม่ฉีด fetchFn) บน APP_ENV=development: ยิงผ่านตัวส่งตรึง IP (https.request ถูกกับดักรับ) ไม่ใช่ global fetch · ไม่ฉีดอะไรเลย ⇒ ด่านก่อนยิงแปลงชื่อด้วย Resolver (c-ares) ⇒ DNS_FAIL (ORACLE-EDIT W3.2a รอบตรวจซ้ำ ถ้อยคำ: socket ยังแปลงชื่อด้วย getaddrinfo ของ pinnedFetch — พิสูจน์การปิด rebinding ที่ Q-8)", async () => {
    const f = need("verifyEmbedHost");
    const h = dom("v9"), t = tok();
    const keep = process.env.APP_ENV; const n0 = NET.length;
    try {
      process.env.APP_ENV = "development";
      const r1 = R(await f(h, t, { resolveHost: async () => [PUBLIC_IP], resolveTxt: async () => { throw dnsErr("ENODATA"); } }));
      const hits1 = netSince(n0);
      ok(r1.ok === false, `ผลทางจริง ${fmt(r1)}`);
      ok(hits1.some((x) => x === `https.request:${h}`), `ไม่เห็น https.request (ตัวส่งตรึง IP) ${fmt(hits1)}`);
      ok(!hits1.some((x) => x.startsWith("fetch:")), `ทางจริงใช้ global fetch ${fmt(hits1)}`);
      const n1 = NET.length;
      const r2 = R(await f(h, t));
      const hits2 = netSince(n1);
      eq([r2.ok, r2.code], [false, "DNS_FAIL"], "ไม่ฉีดอะไร");
      ok(hits2.some((x) => /^Resolver\(promises\)\.resolve(4|6)?:/.test(x) || /^Resolver\.resolve(4|6)?:/.test(x)), `ไม่ได้แปลงชื่อด้วย Resolver ${fmt(hits2)}`);
      ok(hits2.some((x) => /resolveTxt:_shark-embed\./.test(x)), `ไม่ได้ถาม TXT ด้วย Resolver ${fmt(hits2)}`);
      ok(!hits2.some((x) => /^(fetch|https\.|http\.|dns\.lookup|dns\.promises\.lookup|dns\.promises\.resolve|dns\.resolve)/.test(x)), `ใช้ทางต้องห้าม ${fmt(hits2)}`);
    } finally { if (keep === undefined) delete process.env.APP_ENV; else process.env.APP_ENV = keep; NET.length = n0; }
  });
  await st("V-10", "[code] ★1 S1/S2 ซอร์สไฟล์ใหม่: ไม่มี fetch( · http(s).request/get · net/tls.connect · createConnection · node:net/tls/http(s) · rejectUnauthorized · dns.lookup/.lookup( · resolveTxt ระดับโมดูล · outboundFetch(… transport:\"pinned\" …) ที่จุดเรียก · maxBytes 2 MB · accept-encoding identity · UA SharkEmbedVerify/1 · timeoutMs 5000 · new Resolver({timeout, tries:1}) · core ไม่ import ฐาน", () => {
    const files = NEW_FILES.filter((f) => existsSync(join(ROOT, f)));
    if (!files.includes(F_SVC)) nb(F_SVC);
    const bad: string[] = [];
    for (const f of files) {
      const s = stripComments(read(f));
      for (const re of [/(^|[^\w$.])fetch\s*\(/m, /\.fetch(Fn)?\s*\(/, /globalThis\.fetch/, /\bhttps?\.(request|get)\s*\(/, /\b(net|tls)\.connect\s*\(/, /createConnection/, /(from\s+|require\(\s*|import\(\s*)["'](node:)?(net|tls|https?)["']/, /rejectUnauthorized/, /\bdns\.lookup\b/, /\.lookup\s*\(/, /\b(dns|promises|dnsPromises)\.resolve(Txt|4|6|Any)?\s*\(/])
        if (re.test(s)) bad.push(`${f}:${re}`);
    }
    const all = files.map((f) => stripComments(read(f))).join("\n");
    const callArgs: string[] = [];
    for (let i = all.indexOf("outboundFetch("); i >= 0; i = all.indexOf("outboundFetch(", i + 1)) { let d = 0, j = i + "outboundFetch".length; for (; j < all.length; j++) { if (all[j] === "(") d++; else if (all[j] === ")") { d--; if (d === 0) break; } } callArgs.push(all.slice(i, j + 1)); }
    if (!callArgs.length) bad.push("ไม่มีการเรียก outboundFetch(");
    for (const c of callArgs) if (!/transport\s*:\s*["']pinned["']/.test(c)) bad.push(`จุดเรียกไม่มี transport:"pinned": ${c.slice(0, 100)}`);
    if (!/from\s+["']@\/lib\/webhooks(\/service)?["']/.test(all)) bad.push("ไม่ได้ import outboundFetch จาก @/lib/webhooks");
    if (!/maxBytes/.test(all) || !/2_097_152|2097152|2\s*\*\s*1024\s*\*\s*1024|2\s*\*\s*1_048_576/.test(all)) bad.push("maxBytes 2 MB");
    if (!/["']?accept-encoding["']?\s*:\s*["']identity["']/i.test(all)) bad.push("accept-encoding identity");
    if (!/SharkEmbedVerify\/1/.test(all)) bad.push("UA SharkEmbedVerify/1");
    if (!/timeoutMs\s*:\s*(5_?000|[A-Z_]+)/.test(all) || !/\b5_?000\b/.test(all)) bad.push("timeoutMs 5000");
    if (!/new\s+(?:\w+\.)*Resolver\s*\(\s*\{[^}]*timeout[^}]*\}/.test(all) || !/tries\s*:\s*1\b/.test(all)) bad.push("new Resolver({timeout, tries:1})");
    const core = stripComments(read(F_CORE));
    if (core && /@\/lib\/core\/db|@prisma\/client|tenantDb|\bprisma\b/.test(core)) bad.push("embed-domains-core import ฐาน");
    eq(bad, [], "ข้อตรวจซอร์ส");
  });
  await st("V-11", "[core] ORACLE-EDIT W3.2a รอบตรวจซ้ำ: TOO_LARGE ของตัวส่งตรึง IP ผูกกับข้อความของ pinnedFetch (ไม่มีรหัส · ไฟล์ห้ามแก้) — ข้อความจริงใน webhooks/service.ts ⇒ TOO_LARGE · ถ้าข้อความต้นทางเปลี่ยน ข้อนี้แดง", async () => {
    need("verifyEmbedHost");
    const svc = read("src/lib/webhooks/service.ts");
    const pi = svc.indexOf("export async function pinnedFetch"); const pb = pi < 0 ? "" : svc.slice(pi, svc.indexOf("\n}\n", pi));
    const m = /req\.destroy\(new Error\("([^"]+)"\)\)/.exec(pb);
    ok(m, "หาข้อความเกินขนาดใน pinnedFetch ไม่เจอ (ต้นทางเปลี่ยนรูป)");
    const h = dom("v11"), t = tok();
    const a = await verify(h, t, { http: { [h]: () => Promise.reject(new Error(m![1])) } });
    eq([a.r.ok, a.r.code], [false, "TOO_LARGE"], `ข้อความต้นทาง "${m![1]}"`);
    const b = await verify(h, t, { http: { [h]: () => Promise.reject(new Error("socket hang up")) } });
    ok(b.r.code !== "TOO_LARGE", "ตัวควบคุม: ข้อความอื่นต้องไม่เป็น TOO_LARGE");
  });
  groupLine("V");

  // ═══════════════ J งานเบื้องหลัง ═══════════════
  section("J", "งาน trips.embedDomainVerify (S2 S3 S4 S7 · lease/CAS · ตัวปลอม)");
  const addJ = async (h: string, now: Date, unitKey = "J", who = "oa") => {
    const r = await call(need("addEmbedDomain"), ctxOf(who, U[unitKey]!.tenant === tB ? tB : undefined), { unitId: uid(unitKey), host: h }, { now });
    ok(r.ok === true, `ตั้งแถว ${h}: ${fmt(r)}`); const row = await rowOf(uid(unitKey), h); ok(row, "ไม่มีแถว"); return row!;
  };
  const noMeta = () => htmlRes(page(""));
  await st("J-1", "[code] ★ S2 ลงทะเบียน: everyMinutes 1 · cadence minute · ownBudgetMs 12000 · vpsOnly true · ท้ายสุดของงานราง minute · run ส่ง signal+deadline ให้ runEmbedDomainChecks", async () => {
    const src = stripComments(read("src/lib/platform/minute-jobs.ts"));
    if (!src.includes(`"${JOB}"`)) nb(`การลงทะเบียน ${JOB}`);
    await import("@/lib/platform/minute-jobs");
    const reg = (globalThis as unknown as Record<symbol, Map<string, Rec> | undefined>)[Symbol.for("shark.platform.minute-jobs.registry")];
    ok(reg, "ไม่มีทะเบียนงาน");
    const j = R(reg!.get(JOB));
    eq([j.everyMinutes, j.cadence, j.ownBudgetMs, j.vpsOnly], [1, "minute", 12_000, true], "ค่าของงาน");
    const minute = [...reg!.values()].filter((x) => x.cadence === "minute").map((x) => String(x.name));
    eq(minute[minute.length - 1], JOB, `ลำดับ (ท้ายราง minute) ${fmt(minute.slice(-4))}`);
    const i = src.indexOf(`"${JOB}"`); const blk = src.slice(i, src.indexOf("});", i));
    ok(/runEmbedDomainChecks\s*\(\s*now\s*,\s*\{[^}]*signal\s*:\s*ctrl\.signal[^}]*deadline\s*:\s*ctrl\.deadline/.test(blk), `run ไม่ส่ง signal/deadline: ${blk.slice(0, 200)}`);
  });
  await st("J-2", "[job] PENDING → VERIFIED (TXT): status · method TXT · verifiedAt = now · failStreak 0 · lastError null · lastCheckedAt = now · nextCheckAt = now+24 ชม. · ผล {checked:1, verified:1, failed:0} · ไม่ยิง HTTP · audit trips.embed_domain.verified (SYSTEM)", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks");
    const T0 = new Date(); const h = dom("j2"); const row = await addJ(h, T0);
    const NOW = new Date(T0.getTime() + MIN);
    await parkAll(NOW, [row.id]);
    const j = await runJob(NOW, { txt: { [txtNameOf(h)]: [[txtValueOf(row.token)]] } });
    const a = await rowById(row.id);
    eq([a?.status, a?.method, a?.failStreak, a?.lastError], ["VERIFIED", "TXT", 0, null], "แถว");
    near(a?.verifiedAt_ms, NOW.getTime(), "verifiedAt"); near(a?.lastCheckedAt_ms, NOW.getTime(), "lastCheckedAt"); near(a?.nextCheckAt_ms, NOW.getTime() + DAY, "nextCheckAt");
    eq([R(j.r).checked, R(j.r).verified, R(j.r).failed, j.log.fetch.length], [1, 1, 0, 0], "ผลงาน/ยิง HTTP");
    const au = await auditOf(tA, "trips.embed_domain.verified", row.id);
    ok(au.length === 1 && au[0]!.actorType === "SYSTEM" && au[0]!.unitId === uid("J"), `audit ${fmt(au)}`);
  });
  await st("J-3", "[job] S4 PENDING ไม่พบหลักฐาน ⇒ ตรวจที่ +1 · +5 · +15 · +60 นาที แล้วทุกชั่วโมง (นับจากเริ่ม PENDING) · lastError META_MISSING · ยัง PENDING", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks");
    const T0 = new Date(); const h = dom("j3"); const row = await addJ(h, T0);
    const steps: [number, number][] = [[1, 5], [5, 15], [15, 60], [60, 120], [120, 180]];
    for (const [at, next] of steps) {
      const NOW = new Date(T0.getTime() + at * MIN);
      await parkAll(NOW, [row.id]); await setRow(row.id, { nextCheckAt: NOW });
      await runJob(NOW, { http: { [h]: noMeta() } });
      const a = await rowById(row.id);
      eq([a?.status, a?.lastError], ["PENDING", "META_MISSING"], `+${at} นาที`);
      near(a?.nextCheckAt_ms, T0.getTime() + next * MIN, `+${at} นาที ⇒ ถัดไป +${next}`);
    }
  });
  await st("J-4", "[job] S4 PENDING ครบ 48 ชม. ⇒ FAILED (47 ชม. ยัง PENDING · ถัดไป = เริ่ม+48 ชม.) · FAILED ไม่ถูกหยิบแม้ถึงกำหนด · ขอตรวจ ⇒ PENDING token เดิม และเริ่มนับ 48 ชม. ใหม่", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks"); need("requestEmbedDomainCheck");
    const T0 = new Date(); const h = dom("j4"); const row = await addJ(h, T0);
    const at = (hours: number) => new Date(T0.getTime() + hours * HOUR);
    await parkAll(at(47), [row.id]); await setRow(row.id, { nextCheckAt: at(47) });
    await runJob(at(47), { http: { [h]: noMeta() } });
    let a = await rowById(row.id); eq(a?.status, "PENDING", "47 ชม."); near(a?.nextCheckAt_ms, at(48).getTime(), "ถัดไปที่ 48 ชม.");
    await parkAll(at(48), [row.id]); await setRow(row.id, { nextCheckAt: at(48) });
    await runJob(at(48), { http: { [h]: noMeta() } });
    a = await rowById(row.id); eq(a?.status, "FAILED", "48 ชม.");
    await setRow(row.id, { nextCheckAt: at(49) }); await parkAll(at(49), [row.id]);
    const j = await runJob(at(49), { txt: { [txtNameOf(h)]: [[txtValueOf(row.token)]] } });
    eq([(await rowById(row.id))?.status, j.touched(h)], ["FAILED", false], "FAILED ไม่ถูกหยิบ");
    const rq = await call(need("requestEmbedDomainCheck"), ctxOf("oa"), { unitId: uid("J"), host: h }, { now: at(49) });
    ok(rq.ok === true, `ขอตรวจ ${fmt(rq)}`);
    a = await rowById(row.id); eq([a?.status, a?.token], ["PENDING", row.token], "หลังขอตรวจ");
    await parkAll(at(50), [row.id]); await setRow(row.id, { nextCheckAt: at(50) });
    await runJob(at(50), { http: { [h]: noMeta() } });
    eq((await rowById(row.id))?.status, "PENDING", "1 ชม. หลังขอตรวจ (นับใหม่ ไม่ใช่ 50 ชม. จากเดิม)");
  });
  await st("J-5", "[job] S4 VERIFIED ตรวจซ้ำ: ผ่าน ⇒ failStreak 0 ถัดไป +24 ชม. · พลาดจริง 1–2 ครั้ง ⇒ ยัง VERIFIED (ฝังได้) · ครั้งที่ 3 ⇒ EXPIRED ⇒ นโยบายไม่มี host · audit trips.embed_domain.expired", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks");
    const N0 = new Date(Date.now() + 2 * HOUR); const h = dom("j5");
    const id = await insertDomain("J", h, { status: "VERIFIED", method: "META", verifiedAt: new Date(N0.getTime() - DAY), lastCheckedAt: new Date(N0.getTime() - DAY), nextCheckAt: N0, failStreak: 1 });
    const token = (await rowById(id))!.token;
    await parkAll(N0, [id]);
    await runJob(N0, { txt: { [txtNameOf(h)]: [[txtValueOf(token)]] } });
    let a = await rowById(id); eq([a?.status, a?.failStreak], ["VERIFIED", 0], "ผ่าน"); near(a?.nextCheckAt_ms, N0.getTime() + DAY, "ถัดไป +24 ชม.");
    for (const [k, exp] of [[1, "VERIFIED"], [2, "VERIFIED"], [3, "EXPIRED"]] as const) {
      const N = new Date(N0.getTime() + k * DAY);
      await parkAll(N, [id]); await setRow(id, { nextCheckAt: N });
      await runJob(N, { http: { [h]: noMeta() } });
      a = await rowById(id);
      eq(a?.status, exp, `พลาดครั้งที่ ${k}`);
      if (k < 3) { eq(a?.failStreak, k, `failStreak ครั้งที่ ${k}`); near(a?.nextCheckAt_ms, N.getTime() + DAY, `ถัดไป ครั้งที่ ${k}`); ok(((await policy(tA, uid("J"))).domains as string[]).includes(h), `ครั้งที่ ${k}: ยังต้องฝังได้`); }
    }
    ok(!((await policy(tA, uid("J"))).domains as string[]).includes(h), "EXPIRED แล้วนโยบายต้องไม่มี host");
    eq((await auditOf(tA, "trips.embed_domain.expired", id)).length, 1, "audit expired");
  });
  await st("J-6", "[job] ★6 S4 ผลชั่วคราวบน VERIFIED (TIMEOUT · 5xx): ครั้งที่ 1–3 ⇒ failStreak คงเดิม ถัดไป +1 ชม. · ครั้งที่ 4 ติดกัน ⇒ นับพลาด 1 ครั้ง (failStreak+1 · ถัดไป +24 ชม.) (OC-5)", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks");
    const M0 = new Date(Date.now() + 3 * HOUR); const h = dom("j6"), h5 = dom("j6b");
    const id = await insertDomain("J", h, { status: "VERIFIED", nextCheckAt: M0 }); const id5 = await insertDomain("J", h5, { status: "VERIFIED", nextCheckAt: M0 });
    const timeout = () => Promise.reject(new DOMException("timeout", "TimeoutError"));
    await parkAll(M0, [id5]);
    await runJob(M0, { http: { [h5]: htmlRes(page(""), 503) } });
    const b = await rowById(id5); eq([b?.status, b?.failStreak], ["VERIFIED", 0], "503"); near(b?.nextCheckAt_ms, M0.getTime() + HOUR, "503 ⇒ +1 ชม.");
    for (let k = 0; k < 4; k++) {
      const N = new Date(M0.getTime() + k * HOUR);
      await parkAll(N, [id]); await setRow(id, { nextCheckAt: N });
      await runJob(N, { http: { [h]: timeout } });
      const a = await rowById(id);
      if (k < 3) { eq([a?.status, a?.failStreak, a?.lastError], ["VERIFIED", 0, "TIMEOUT"], `ชั่วคราวครั้งที่ ${k + 1}`); near(a?.nextCheckAt_ms, N.getTime() + HOUR, `ครั้งที่ ${k + 1} ⇒ +1 ชม.`); }
      else { eq([a?.status, a?.failStreak], ["VERIFIED", 1], "ครั้งที่ 4 ⇒ นับพลาด"); near(a?.nextCheckAt_ms, N.getTime() + DAY, "ครั้งที่ 4 ⇒ +24 ชม."); }
    }
  });
  await st("J-7", "[job] ★5 EXPIRED ไม่ฟื้นเอง: ถึงกำหนด + หลักฐานถูก ⇒ ไม่ถูกหยิบ คง EXPIRED · ขอตรวจ ⇒ token ใหม่ · หลักฐาน token เก่า ⇒ ไม่ผ่าน · token ใหม่ ⇒ VERIFIED", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks"); need("requestEmbedDomainCheck");
    const P0 = new Date(Date.now() + 4 * HOUR); const h = dom("j7");
    const id = await insertDomain("J", h, { status: "EXPIRED", method: "TXT", verifiedAt: new Date(P0.getTime() - 5 * DAY), failStreak: 3, lastCheckedAt: new Date(P0.getTime() - DAY), nextCheckAt: P0 });
    const old = (await rowById(id))!.token;
    await parkAll(P0, [id]);
    const j1 = await runJob(P0, { txt: { [txtNameOf(h)]: [[txtValueOf(old)]] }, http: { [h]: htmlRes(page(metaTagOf(old))) } });
    eq([(await rowById(id))?.status, j1.touched(h)], ["EXPIRED", false], "EXPIRED ไม่ถูกหยิบ");
    const rq = await call(need("requestEmbedDomainCheck"), ctxOf("oa"), { unitId: uid("J"), host: h }, { now: P0 });
    ok(rq.ok === true, `ขอตรวจ ${fmt(rq)}`);
    const fresh = (await rowById(id))!; ok(fresh.token !== old && TOKEN_RE.test(fresh.token) && fresh.status === "PENDING", "token ใหม่ + PENDING");
    await parkAll(P0, [id]); await setRow(id, { nextCheckAt: P0 });
    await runJob(P0, { txt: { [txtNameOf(h)]: [[txtValueOf(old)]] }, http: { [h]: htmlRes(page(metaTagOf(old))) } });
    ok((await rowById(id))?.status !== "VERIFIED", "หลักฐาน token เก่าต้องไม่ผ่าน");
    await parkAll(P0, [id]); await setRow(id, { nextCheckAt: P0 });
    await runJob(P0, { txt: { [txtNameOf(h)]: [[txtValueOf(fresh.token)]] } });
    eq((await rowById(id))?.status, "VERIFIED", "token ใหม่ ⇒ VERIFIED");
  });
  await st("J-8", "[job] S2/S3 ≤ 3 แถว/รอบ เรียง nextCheckAt น้อยก่อน: ถึงกำหนด 5 แถว ⇒ ตรวจ 3 แถวแรก (checked 3) · อีก 2 แถว nextCheckAt ไม่เปลี่ยน (ยังถึงกำหนดรอบหน้า)", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks");
    const Q0 = new Date(Date.now() + 5 * HOUR);
    const hs = Array.from({ length: 5 }, (_, i) => dom(`j8n${i}`));
    const ids: string[] = [];
    for (const [i, h] of hs.entries()) ids.push(await insertDomain("J2", h, { status: "VERIFIED", nextCheckAt: new Date(Q0.getTime() - (5 - i) * MIN) }));
    const toks = await Promise.all(ids.map(async (id) => (await rowById(id))!.token));
    await parkAll(Q0, ids);
    const j = await runJob(Q0, { txt: Object.fromEntries(hs.map((h, i) => [txtNameOf(h), [[txtValueOf(toks[i]!)]]])) });
    eq(R(j.r).checked, 3, "checked");
    eq(hs.map((h) => j.touched(h)), [true, true, true, false, false], "แถวที่ถูกตรวจ");
    const after = await Promise.all(ids.map((id) => rowById(id)));
    for (const i of [3, 4]) near(after[i]?.nextCheckAt_ms, Q0.getTime() - (5 - i) * MIN, `แถว ${i + 1} ยังถึงกำหนด`, 1000);
  });
  await st("J-9", "[job] S3 lease: ขณะยิง แถวถูกเลื่อน nextCheckAt = now+10 นาที · สองงานพร้อมกัน ⇒ แต่ละแถวถูกตรวจครั้งเดียว", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks");
    const L0 = new Date(Date.now() + 6 * HOUR);
    const hs = [dom("j9a"), dom("j9b"), dom("j9c")];
    const ids: string[] = []; for (const h of hs) ids.push(await insertDomain("J2", h, { status: "VERIFIED", nextCheckAt: new Date(L0.getTime() - MIN) }));
    const toks = await Promise.all(ids.map(async (id) => (await rowById(id))!.token));
    await parkAll(L0, ids);
    const leased: (number | null)[] = [];
    const cfg: FakeCfg = {
      txt: Object.fromEntries(hs.map((h, i) => [txtNameOf(h), [[txtValueOf(toks[i]!)]]])),
      onTxt: async (name) => { const i = hs.findIndex((h) => txtNameOf(h) === name); if (i >= 0) leased.push((await rowById(ids[i]!))?.nextCheckAt_ms ?? null); await sleep(300); },
    };
    const f1 = fake(cfg), f2 = fake(cfg); const n0 = NET.length; const ac = new AbortController();
    const run = (d: typeof f1.deps) => call(need("runEmbedDomainChecks"), L0, { signal: ac.signal, deadline: Date.now() + 60_000, deps: d });
    await Promise.all([run(f1.deps), run(f2.deps)]);
    eq(netSince(n0), [], "ยิงจริง");
    const names = [...f1.log.txt, ...f2.log.txt].filter((n) => hs.some((h) => txtNameOf(h) === n)).sort();
    eq(names, hs.map(txtNameOf).sort(), "แต่ละแถวถูกตรวจครั้งเดียว");
    for (const m of leased) near(m, L0.getTime() + 10 * MIN, "lease");
    for (const id of ids) eq((await rowById(id))?.status, "VERIFIED", "ผลสุดท้าย");
  });
  await st("J-10", "[job] ★5 S3 CAS: แถวถูกลบระหว่างยิง ⇒ ไม่ถูกสร้างคืน ไม่ throw · token ถูกหมุนระหว่างยิง ⇒ ทิ้งผล (คง PENDING + token ใหม่)", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks");
    const C0 = new Date(Date.now() + 7 * HOUR);
    const hd = dom("j10d"), hr = dom("j10r");
    const rd = await addJ(hd, new Date(), "J2"), rr = await addJ(hr, new Date(), "J2");
    const newTok = tok();
    await parkAll(C0, [rd.id, rr.id]); await setRow(rd.id, { nextCheckAt: C0 }); await setRow(rr.id, { nextCheckAt: C0 });
    const j = await runJob(C0, {
      txt: { [txtNameOf(hd)]: [[txtValueOf(rd.token)]], [txtNameOf(hr)]: [[txtValueOf(rr.token)]] },
      onTxt: async (name) => {
        if (name === txtNameOf(hd)) await q(`DELETE FROM "${TABLE}" WHERE id = $1`, [rd.id]);
        if (name === txtNameOf(hr)) await q(`UPDATE "${TABLE}" SET token = $2, "updatedAt" = NOW() WHERE id = $1`, [rr.id, newTok]);
      },
    });
    ok(j.r.ok !== "THROW", "งาน throw");
    eq(await rowById(rd.id), null, "แถวที่ลบต้องไม่กลับมา");
    eq((await q(`SELECT 1 FROM "${TABLE}" WHERE "unitId" = $1 AND host = $2`, [uid("J2"), hd])).length, 0, "ไม่มีแถวใหม่ของ host ที่ลบ");
    const a = await rowById(rr.id); eq([a?.status, a?.token, a?.verifiedAt_ms ?? null], ["PENDING", newTok, null], "token หมุนแล้ว ⇒ ทิ้งผล");
  });
  await st("J-11", "[job] ★10 ร้าน/หน่วยไม่ ACTIVE ไม่ถูกหยิบ: หน่วย PAUSED · ร้าน SUSPENDED ⇒ ไม่แตะตัวยิง nextCheckAt ไม่เปลี่ยน · ตัวควบคุม: แถวหน่วย ACTIVE ถูกตรวจ", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks");
    const R0 = new Date(Date.now() + 8 * HOUR);
    const hp = dom("j11p"), hs = dom("j11s"), hc = dom("j11c");
    const ip = await insertDomain("AP", hp, { status: "VERIFIED", nextCheckAt: new Date(R0.getTime() - 3 * MIN) });
    const is = await insertDomain("S", hs, { status: "VERIFIED", nextCheckAt: new Date(R0.getTime() - 2 * MIN) });
    const ic = await insertDomain("J3", hc, { status: "VERIFIED", nextCheckAt: new Date(R0.getTime() - MIN) });
    const tc = (await rowById(ic))!.token;
    await parkAll(R0, [ip, is, ic]);
    const j = await runJob(R0, { txt: { [txtNameOf(hc)]: [[txtValueOf(tc)]] } });
    eq([j.touched(hp), j.touched(hs), j.touched(hc)], [false, false, true], "แตะตัวยิง (PAUSED, SUSPENDED, ACTIVE)");
    near((await rowById(ip))?.nextCheckAt_ms, R0.getTime() - 3 * MIN, "PAUSED ไม่เปลี่ยน", 1000);
    near((await rowById(is))?.nextCheckAt_ms, R0.getTime() - 2 * MIN, "SUSPENDED ไม่เปลี่ยน", 1000);
  });
  await st("J-12", "[job] ★4 S2 งบเวลา: เหลือ < 11 วิ ⇒ ไม่เริ่มแถวใด (ไม่แตะ nextCheckAt) · ตัวยิงช้า (≥ 5 วิ) + deadline 12 วิ ⇒ ตรวจ ≤ 1 แถวแล้วหยุด แถวที่เหลือยังถึงกำหนด", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks");
    const B0 = new Date(Date.now() + 9 * HOUR);
    const hs = [dom("j12a"), dom("j12b"), dom("j12c")];
    const ids: string[] = []; for (const [i, h] of hs.entries()) ids.push(await insertDomain("J3", h, { status: "VERIFIED", nextCheckAt: new Date(B0.getTime() - (3 - i) * MIN) }));
    await parkAll(B0, ids);
    const j1 = await runJob(B0, {}, { deadline: Date.now() + 10_500 });
    eq([Number(R(j1.r).checked ?? 0), hs.some((h) => j1.touched(h))], [0, false], "เหลือ 10.5 วิ (< EMBED_JOB_MIN_LEFT_MS 11,000 · มติรอบ 3 K1-1)");
    for (const [i, id] of ids.entries()) near((await rowById(id))?.nextCheckAt_ms, B0.getTime() - (3 - i) * MIN, `เหลือ 10.5 วิ: แถว ${i + 1} ไม่ถูกเลื่อน`, 1000);
    const slow = (init: RequestInit) => new Promise<Response>((_res, rej) => { const s = init.signal; const t = setTimeout(() => rej(new DOMException("timeout", "TimeoutError")), 9_000); s?.addEventListener("abort", () => { clearTimeout(t); rej(s.reason ?? new DOMException("timeout", "TimeoutError")); }); });
    const t0 = Date.now();
    const j2 = await runJob(B0, { http: Object.fromEntries(hs.map((h) => [h, slow])) }, { deadline: Date.now() + 12_000 });
    const took = Date.now() - t0;
    const touched = hs.filter((h) => j2.touched(h)).length;
    ok(touched <= 1 && Number(R(j2.r).checked ?? 0) <= 1, `ตรวจ ${touched} แถว ผล ${fmt(j2.r)}`);
    ok(took < 13_500, `ใช้เวลา ${took} ms`);
    let due = 0; for (const id of ids) { const a = await rowById(id); if (a && (a.nextCheckAt_ms ?? Infinity) <= B0.getTime()) due++; }
    ok(due >= 2, `แถวที่ยังถึงกำหนด ${due}`);
  });
  await st("J-13", "[job] ★4 MAJOR-3 ABORTED (signal ของงานถูกตัดกลางการยิง): failStreak/สถานะไม่เปลี่ยน · nextCheckAt = now+5 นาที · ไม่ throw", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks");
    const A0 = new Date(Date.now() + 10 * HOUR); const h = dom("j13");
    const id = await insertDomain("J3", h, { status: "VERIFIED", failStreak: 1, nextCheckAt: A0 });
    await parkAll(A0, [id]);
    const hang = (init: RequestInit) => new Promise<Response>((_res, rej) => { const s = init.signal; s?.addEventListener("abort", () => rej(s.reason)); });
    const ac = new AbortController(); setTimeout(() => ac.abort(new DOMException("cut", "AbortError")), 300);
    const t0 = Date.now();
    const j = await runJob(A0, { http: { [h]: hang } }, { signal: ac.signal });
    ok(Date.now() - t0 < 7_000, `ใช้เวลา ${Date.now() - t0} ms`);
    ok(j.r.ok !== "THROW", "throw");
    const a = await rowById(id);
    eq([a?.status, a?.failStreak, a?.lastError], ["VERIFIED", 1, "ABORTED"], "ไม่นับพลาด · lastError ABORTED (มติรอบ 3 K1-2)"); near(a?.nextCheckAt_ms, A0.getTime() + 5 * MIN, "ถัดไป +5 นาที");
  });
  await st("J-14", "[job] ★8 S5 ตรวจรูปซ้ำตอนงาน (มติรอบ 2): แถวเก่าในฐานที่เป็น TLD ภายใน / shark.in.th / *.vercel.app ⇒ ไม่แตะตัวยิง · VERIFIED ⇒ EXPIRED · PENDING ⇒ FAILED · lastError INVALID_HOST · ไม่ค้างให้หยิบซ้ำ", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks");
    const S0 = new Date(Date.now() + 11 * HOUR);
    const hs = [`shop-${MARK}${STAMP}.internal`, `api${STAMP}.shark.in.th`, `x-${MARK}${STAMP}.vercel.app`, `shop-${MARK}${STAMP}.test`];
    const st0 = ["VERIFIED", "VERIFIED", "VERIFIED", "PENDING"];
    const ids: string[] = []; for (const [i, h] of hs.entries()) ids.push(await insertDomain("J3", h, { status: st0[i], nextCheckAt: new Date(S0.getTime() - (4 - i) * MIN), ...(st0[i] === "PENDING" ? { pendingSince: new Date(S0.getTime() - HOUR) } : {}) }));
    const toks = await Promise.all(ids.map(async (id) => (await rowById(id))!.token));
    await parkAll(S0, ids);
    const cfg: FakeCfg = { txt: Object.fromEntries(hs.map((h, i) => [txtNameOf(h), [[txtValueOf(toks[i]!)]]])), http: Object.fromEntries(hs.map((h, i) => [h, htmlRes(page(metaTagOf(toks[i]!)))])) };
    const j1 = await runJob(S0, cfg); const j2 = await runJob(S0, cfg);
    eq(hs.map((h) => j1.touched(h) || j2.touched(h)), [false, false, false, false], "แตะตัวยิง");
    const after = await Promise.all(ids.map((id) => rowById(id)));
    // ORACLE-EDIT W3.2a รอบตรวจซ้ำ: โฮสต์แพลตฟอร์ม (shark.in.th · *.vercel.app) ยอม PLATFORM_HOST ด้วย (รหัสเดียวกับตอนเพิ่ม · ไม่ยิง · ไม่ค้าง = เจตนาของมติรอบ 2) — TLD ภายในต้อง INVALID_HOST
    const codeOk = (i: number, c: unknown) => (i === 1 || i === 2 ? ["INVALID_HOST", "PLATFORM_HOST"] : ["INVALID_HOST"]).includes(String(c));
    eq(after.map((a) => a?.status), ["EXPIRED", "EXPIRED", "EXPIRED", "FAILED"], "สถานะ");
    eq(after.map((a, i) => codeOk(i, a?.lastError)), [true, true, true, true], `รหัส ${fmt(after.map((a) => a?.lastError))}`);
  });
  await st("J-15", "[job] ★ S7 เก็บรหัสเท่านั้น: ข้อผิดพลาดที่มี IP:พอร์ต/เนื้อหาหน้าเว็บ ⇒ lastError เป็นรหัสในชุด · ไม่มีข้อความดิบในแถว/AuditLog", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks");
    const E0 = new Date(Date.now() + 12 * HOUR); const marker = `SECRETBODY${STAMP}`;
    const h1 = dom("j15a"), h2 = dom("j15b");
    const i1 = await insertDomain("J3", h1, { status: "VERIFIED", nextCheckAt: new Date(E0.getTime() - 2 * MIN) });
    const i2 = await insertDomain("J3", h2, { status: "VERIFIED", nextCheckAt: new Date(E0.getTime() - MIN) });
    await parkAll(E0, [i1, i2]);
    await runJob(E0, { http: { [h1]: () => Promise.reject(Object.assign(new Error(`connect ECONNREFUSED 10.9.8.7:443 ${marker}`), { code: "ECONNREFUSED" })), [h2]: htmlRes(page(`<meta name="description" content="${marker}">`, `<p>${marker} 10.9.8.7</p>`)) } });
    const a1 = await rowById(i1), a2 = await rowById(i2);
    ok(a1?.lastError && DB_CODES.includes(a1.lastError) && a2?.lastError && DB_CODES.includes(a2.lastError), `lastError ${fmt([a1?.lastError, a2?.lastError])}`);
    const dump = (await q<{ j: string }>(`SELECT row_to_json(t)::text AS j FROM "${TABLE}" t WHERE "tenantId" = $1`, [tA])).map((r) => r.j).join("\n");
    const aud = (await q<{ j: string }>(`SELECT row_to_json(t)::text AS j FROM "AuditLog" t WHERE "tenantId" = $1`, [tA])).map((r) => r.j).join("\n");
    ok(!dump.includes(marker) && !dump.includes("10.9.8.7") && !aud.includes(marker) && !aud.includes("10.9.8.7"), "พบข้อความดิบในฐาน");
  });
  await st("J-16", "[job] ★ ร้าน A และ B ยืนยันโดเมนเดียวกัน: TXT มี token ของ A ⇒ A VERIFIED · B ไม่ · เพิ่มระเบียนของ B ⇒ B VERIFIED", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks");
    const G0 = new Date(Date.now() + 13 * HOUR); const h = dom("j16");
    const ra = await addJ(h, new Date(), "A"), rb = await addJ(h, new Date(), "B", "ob");
    ok(ra.token !== rb.token, "token ต้องต่างกัน");
    await parkAll(G0, [ra.id, rb.id]); await setRow(ra.id, { nextCheckAt: new Date(G0.getTime() - 2 * MIN) }); await setRow(rb.id, { nextCheckAt: new Date(G0.getTime() - MIN) });
    await runJob(G0, { txt: { [txtNameOf(h)]: [[txtValueOf(ra.token)]] } });
    eq([(await rowById(ra.id))?.status, (await rowById(rb.id))?.status], ["VERIFIED", "PENDING"], "TXT ของ A");
    await parkAll(G0, [rb.id]); await setRow(rb.id, { nextCheckAt: G0 });
    await runJob(G0, { txt: { [txtNameOf(h)]: [[txtValueOf(ra.token)], [txtValueOf(rb.token)]] } });
    eq((await rowById(rb.id))?.status, "VERIFIED", "ระเบียนของ B");
  });
  await st("J-17", "[code] ★ S2 ลำดับจริงตอนรัน (ORACLE-EDIT มติรอบ 3: ลำดับราง minute คงไว้): import ครบตามตัวรัน scripts/crm-cron.mts ⇒ trips.embedDomainVerify อยู่หลังงาน trips.* ทุกตัวของราง minute (trips.expireHolds ก่อนเสมอ) + ownBudgetMs 12000 (คืนเวลาให้งานถัดไป) · งานท้ายรางจริงจดเป็นข้อมูล", async () => {
    const cron = read("scripts/crm-cron.mts");
    const head = cron.slice(0, cron.indexOf("await runMinuteJobs(") > 0 ? cron.indexOf("await runMinuteJobs(") : cron.length);
    const specs = [...head.matchAll(/await import\("(@\/[^"]+)"\)/g)].map((m) => m[1]!).filter((x) => !/outbox-consumers/.test(x));
    ok(specs[0] === "@/lib/platform/minute-jobs" && specs.length >= 2, `อ่านรายการ import ของตัวรันไม่ได้ ${fmt(specs)}`);
    const n0 = NET.length; const errs: string[] = [];
    for (const sp of specs) { const r = await tryImport(sp); if (!r.mod) errs.push(`${sp}: ${r.err.slice(0, 80)}`); }
    eq(netSince(n0), [], "import ยิงเครือข่าย");
    eq(errs, [], "import ไม่สำเร็จ");
    const reg = (globalThis as unknown as Record<symbol, Map<string, Rec> | undefined>)[Symbol.for("shark.platform.minute-jobs.registry")];
    if (!reg?.has(JOB)) nb(`การลงทะเบียน ${JOB}`);
    const minute = [...reg!.values()].filter((x) => (x.cadence ?? "minute") === "minute").map((x) => String(x.name));
    const at = minute.indexOf(JOB); const tripsAfter = minute.slice(at + 1).filter((n) => n.startsWith("trips."));
    eq([tripsAfter, minute.indexOf("trips.expireHolds") >= 0 && minute.indexOf("trips.expireHolds") < at, R(reg!.get(JOB)).ownBudgetMs], [[], true, 12_000], "ลำดับ/งบ");
    INFO.push(`J-17: งานหลัง ${JOB} บนราง minute ตอนรันจริง = ${fmt(minute.slice(at + 1))}`);
  });
  groupLine("J");

  // ═══════════════ Q ข้อตรวจของผู้ตรวจโค้ด (มติรอบ 3 K1–K7 · ORACLE-EDIT W3.2a รอบตรวจซ้ำ) ═══════════════
  section("Q", "Q-1…Q-8 ของผู้ตรวจโค้ด + เพดาน PENDING ทั้งร้าน + WARN คิวค้าง (มติรอบ 3)");
  const delayRes = <T,>(ms: number, v: T) => new Promise<T>((r) => setTimeout(() => r(v), ms));
  await st("Q-1", "[job] K1-3 ความเป็นธรรมต่อร้าน: ร้าน X มี 6 แถวถึงกำหนดก่อน (ตัวแปลงชื่อหน่วง 5 วิ) + ร้าน Y 1 แถวถึงกำหนดทีหลัง ⇒ ภายใน 2 รอบ (งบ 12 วิ/รอบ) แถวของ Y ถูกตรวจ", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks");
    const N = new Date(Date.now() + 15 * HOUR);
    const xs = Array.from({ length: 6 }, (_, i) => dom(`q1x${i}`)), y = dom("q1y");
    const ids: string[] = []; for (const [i, h] of xs.entries()) ids.push(await insertDomain("Q1", h, { status: "VERIFIED", nextCheckAt: new Date(N.getTime() - (10 - i) * MIN) }));
    const yid = await insertDomain("B", y, { status: "VERIFIED", nextCheckAt: new Date(N.getTime() - MIN) });
    const ytok = (await rowById(yid))!.token;
    await parkAll(N, [...ids, yid]);
    const cfg: FakeCfg = { addr: Object.fromEntries(xs.map((h) => [h, [] as string[]])), txt: { [txtNameOf(y)]: [[txtValueOf(ytok)]] } };
    const f = fake(cfg); const slow = { ...f.deps, resolveHost: async (h: string) => (xs.includes(h) ? delayRes(5_000, [PUBLIC_IP]) : f.deps.resolveHost(h)) };
    const n0 = NET.length; const ac = new AbortController(); const run = () => call(need("runEmbedDomainChecks"), N, { signal: ac.signal, deadline: Date.now() + 12_000, deps: slow });
    const r1 = await run(); const r2 = await run();
    eq(netSince(n0), [], "ยิงจริง"); ok(r1.ok !== "THROW" && r2.ok !== "THROW", "งาน throw");
    ok(f.log.txt.includes(txtNameOf(y)), `แถวร้าน Y ไม่ได้ตรวจใน 2 รอบ (ตรวจ ${fmt(f.log.txt)})`);
    eq((await rowById(yid))?.failStreak, 0, "แถว Y ผ่าน");
  });
  await st("Q-2", "[job+core] K1-1/K1-2: ABORTED ครั้งแรก ⇒ lastError ABORTED +5 นาที ไม่นับ · ABORTED ซ้ำทันที ⇒ ถือเป็น TIMEOUT (ผลชั่วคราว +1 ชม.) · ตัวแปลงชื่อหน่วง 6 วิ ⇒ DNS_FAIL ภายใน ≈ 2–5 วิ (ตัวจับเวลาของเราเอง)", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks"); const vf = need("verifyEmbedHost");
    const A0 = new Date(Date.now() + 16 * HOUR); const h = dom("q2");
    const id = await insertDomain("Q1", h, { status: "VERIFIED", nextCheckAt: A0 });
    const hang = (init: RequestInit) => new Promise<Response>((_res, rej) => { const sg = init.signal; sg?.addEventListener("abort", () => rej(sg.reason)); });
    for (const k of [1, 2]) {
      const N = new Date(A0.getTime() + (k - 1) * 5 * MIN);
      await parkAll(N, [id]); await setRow(id, { nextCheckAt: N });
      const ac = new AbortController(); setTimeout(() => ac.abort(new DOMException("cut", "AbortError")), 300);
      await runJob(N, { http: { [h]: hang } }, { signal: ac.signal });
      const a = await rowById(id);
      if (k === 1) { eq([a?.status, a?.failStreak, a?.lastError], ["VERIFIED", 0, "ABORTED"], "ABORTED ครั้งแรก"); near(a?.nextCheckAt_ms, N.getTime() + 5 * MIN, "+5 นาที"); }
      else { eq([a?.status, a?.failStreak, a?.lastError], ["VERIFIED", 0, "TIMEOUT"], "ABORTED ซ้ำ ⇒ TIMEOUT"); near(a?.nextCheckAt_ms, N.getTime() + HOUR, "ผลชั่วคราว +1 ชม."); }
    }
    const h2 = dom("q2d"), t2 = tok(); const f = fake({}); const n0 = NET.length; const t0 = Date.now();
    const r = R(await vf(h2, t2, { ...f.deps, resolveHost: () => delayRes(6_000, [PUBLIC_IP]) }));
    const took = Date.now() - t0;
    eq([r.ok, r.code], [false, "DNS_FAIL"], "หน่วง 6 วิ"); ok(took < 5_500, `ใช้เวลา ${took} ms (ต้องตัดเองที่ 2 วิ)`); eq(f.log.fetch.length, 0, "ไม่ยิง"); eq(netSince(n0), [], "ยิงจริง");
    const t1 = Date.now();
    const r3 = R(await vf(h2, t2, { ...f.deps, resolveTxt: () => delayRes(6_000, [[txtValueOf(t2)]]) }));
    ok(Date.now() - t1 < 5_500 && r3.ok === false, `TXT หน่วง 6 วิ ⇒ ตัดที่ 3 วิ ได้ ${fmt(r3)} ใน ${Date.now() - t1} ms`);
  });
  await st("Q-3", "[svc] K2: เพิ่มโดเมนเดิมซ้ำบนแถว lastError BLOCKED_ADDRESS ⇒ row.lastError ที่คืนให้ผู้ใช้ = UNREACHABLE (ไม่คืนรหัสละเอียด)", async () => {
    needSetup(); need("addEmbedDomain"); needTable();
    const h = dom("q3"); await add("oa", "Q1", h); const row = await rowOf(uid("Q1"), h); ok(row, "ตั้งแถว");
    const bad: string[] = [];
    for (const code of ["BLOCKED_ADDRESS", "DNS_FAIL", "TLS", "TIMEOUT"]) {
      await setRow(row!.id, { status: "FAILED", lastError: code });
      const r = await add("oa", "Q1", h);
      if (!(r.ok === true && r.existed === true && R(r.row).lastError === "UNREACHABLE")) bad.push(`${code}→${fmt(R(r.row).lastError)}`);
    }
    eq(bad, [], "รหัสที่รั่ว");
  });
  await st("Q-4", "[job+core] K3: แถว VERIFIED(TXT) + resolveTxt ล้มชั่วคราว (ETIMEOUT) + meta ไม่มี ⇒ DNS_FAIL (ผลชั่วคราว: failStreak คงเดิม · ถัดไป +1 ชม.) ไม่ใช่ META_MISSING", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks");
    const N = new Date(Date.now() + 17 * HOUR); const h = dom("q4");
    const id = await insertDomain("Q1", h, { status: "VERIFIED", method: "TXT", nextCheckAt: N });
    await parkAll(N, [id]);
    const v = await verify(h, tok(), { txt: { [txtNameOf(h)]: dnsErr("ETIMEOUT") }, http: { [h]: htmlRes(page("")) } });
    eq([v.r.ok, v.r.code], [false, "DNS_FAIL"], "verifyEmbedHost");
    await runJob(N, { txt: { [txtNameOf(h)]: dnsErr("ETIMEOUT") }, http: { [h]: htmlRes(page("")) } });
    const a = await rowById(id);
    eq([a?.status, a?.failStreak, a?.lastError], ["VERIFIED", 0, "DNS_FAIL"], "แถว"); near(a?.nextCheckAt_ms, N.getTime() + HOUR, "+1 ชม.");
  });
  await st("Q-5", "[core] K4 ตัวหา meta: หน้าไม่มี <body> ที่มี token หลังเนื้อหา (<div>) · <! meta …> · <? meta ?> ⇒ META_MISSING · ตัวควบคุม: meta ใน head ปกติ ⇒ ผ่าน", async () => {
    need("verifyEmbedHost");
    const h = dom("q5"), t = tok(), m = metaTagOf(t);
    const docs: [string, string][] = [["no-body", `<html><head><meta charset=utf-8><div>${m}</div>`], ["no-body-text", `<html><head><title>x</title><p>hi</p>${m}</html>`], ["bang", `<html><head><! ${m} ></head><body>x</body></html>`], ["pi", `<html><head><? ${m} ?></head><body>x</body></html>`]];
    const bad: string[] = [];
    for (const [n, d] of docs) { const a = await verify(h, t, { http: { [h]: htmlRes(d) } }); if (!(a.r.ok === false && a.r.code === "META_MISSING")) bad.push(`${n}:${fmt(a.r)}`); }
    eq(bad, [], "กรณีที่นับ");
    const c = await verify(h, t, { http: { [h]: htmlRes(`<html><head><meta charset=utf-8>${m}<div>x</div>`) } });
    eq([c.r.ok, c.r.method], [true, "META"], "ตัวควบคุม: meta ก่อนเนื้อหา (ไม่มี body) ⇒ ผ่าน");
  });
  await st("Q-6", "[core] K5: WEBHOOK_ALLOW_PRIVATE=1 + APP_ENV=development + ไม่ฉีด fetchFn ⇒ BLOCKED_ADDRESS ไม่เกิด https.request", async () => {
    const vf = need("verifyEmbedHost");
    const h = dom("q6"), t = tok();
    const keep = { p: process.env.WEBHOOK_ALLOW_PRIVATE, a: process.env.APP_ENV }; const n0 = NET.length;
    try {
      process.env.WEBHOOK_ALLOW_PRIVATE = "1"; process.env.APP_ENV = "development";
      const r = R(await vf(h, t, { resolveHost: async () => [PUBLIC_IP], resolveTxt: async () => { throw dnsErr("ENODATA"); } }));
      const hits = netSince(n0);
      eq([r.ok, r.code], [false, "BLOCKED_ADDRESS"], "ผล");
      eq(hits.filter((x) => /^(https?\.|fetch:|dns\.lookup)/.test(x)), [], "การยิง/แปลงชื่อที่ socket");
    } finally {
      if (keep.p === undefined) delete process.env.WEBHOOK_ALLOW_PRIVATE; else process.env.WEBHOOK_ALLOW_PRIVATE = keep.p;
      if (keep.a === undefined) delete process.env.APP_ENV; else process.env.APP_ENV = keep.a;
      NET.length = n0;
    }
  });
  await st("Q-7", "[svc] K6: แถว VERIFIED ของ *.vercel.app / ลูกของ shark.in.th / TLD ภายใน / host ของ APP_URL ที่ใส่ตรงฐาน ⇒ ไม่อยู่ในนโยบายฝัง · ตัวควบคุม: โดเมนปกติอยู่", async () => {
    needSetup(); needTable();
    const ok1 = dom("q7ok"), appHost = dom("q7app");
    const hs = [`x-${MARK}${STAMP}.vercel.app`, `q7${STAMP}.shark.in.th`, `q7-${MARK}${STAMP}.internal`, appHost];
    const ids: string[] = []; for (const h of [ok1, ...hs]) ids.push(await insertDomain("F2", h, { status: "VERIFIED" }));
    const keep = process.env.APP_URL;
    try { process.env.APP_URL = `https://${appHost}`; eq((await policy(tA, uid("F2"))).domains, [ok1], "domains"); }
    finally { if (keep === undefined) delete process.env.APP_URL; else process.env.APP_URL = keep; await q(`DELETE FROM "${TABLE}" WHERE id = ANY($1::text[])`, [ids]); }
  });
  await st("Q-8", "[core] ทางจริงของ socket (แทนข้อยืนยันว่างของ V-9): resolveHost ฉีดตอบ IP สาธารณะ แต่ dns.lookup ระดับโมดูลตอบ 127.0.0.1 · https.request ปล่อยถึง socket ⇒ BLOCKED_ADDRESS (pinnedLookup ตรวจ IP ภายในก่อนต่อ ⇒ ไม่มีการเชื่อมต่อ TCP)", async () => {
    const vf = need("verifyEmbedHost");
    const h = dom("q8"), t = tok(); const n0 = NET.length;
    try {
      LOOKUP_OVERRIDE.set(h, "127.0.0.1"); HTTPS_PASS.add(h);
      const r = R(await vf(h, t, { resolveHost: async () => [PUBLIC_IP], resolveTxt: async () => { throw dnsErr("ENODATA"); } }));
      const hits = netSince(n0);
      eq([r.ok, r.code], [false, "BLOCKED_ADDRESS"], "ผล");
      ok(hits.includes(`https.request:${h}`) && hits.includes(`dns.lookup(override):${h}`), `ไม่ได้ไปถึง pinnedLookup ${fmt(hits)}`);
      ok(!hits.some((x) => x.startsWith("fetch:")), `ใช้ global fetch ${fmt(hits)}`);
    } finally { LOOKUP_OVERRIDE.delete(h); HTTPS_PASS.delete(h); NET.length = n0; }
  });
  await st("Q-9", "[svc] K1-3 เพดาน PENDING รวมทั้งร้าน ≤ 20 (ข้ามหน่วย): หน่วย P1 12 + P2 8 = 20 ⇒ เพิ่มตัวที่ 21 (หน่วยใดก็ได้) ⇒ CAP_REACHED ไม่มีแถว · ขอตรวจจาก FAILED ขณะครบ ⇒ ปฏิเสธ · ตัวควบคุม: VERIFIED ไม่นับ", async () => {
    needSetup(); need("addEmbedDomain"); needTable();
    const bad: string[] = [];
    for (let i = 0; i < 12; i++) { const r = await add("op", "P1", dom(`q9a${i}`), tP); if (r.ok !== true) bad.push(`P1#${i}:${fmt(r).slice(0, 80)}`); }
    for (let i = 0; i < 8; i++) { const r = await add("op", "P2", dom(`q9b${i}`), tP); if (r.ok !== true) bad.push(`P2#${i}:${fmt(r).slice(0, 80)}`); }
    eq(bad, [], "20 ตัวแรก");
    const h21 = dom("q9c"); codeIs(await add("op", "P2", h21, tP), "PENDING_CAP", "ตัวที่ 21"); eq(await rowOf(uid("P2"), h21), null, "ไม่มีแถว"); // ORACLE-EDIT W3.2b D1: เพดาน PENDING ทั้งร้าน = รหัส PENDING_CAP (แยกจาก CAP_REACHED ต่อหน่วย)
    const fid = await insertDomain("P2", dom("q9f"), { status: "FAILED", lastCheckedAt: new Date(Date.now() - 2 * MIN), nextCheckAt: null });
    const fr = await call(need("requestEmbedDomainCheck"), ctxOf("op", tP), { unitId: uid("P2"), host: (await rowById(fid))!.host }, { now: new Date() });
    ok(fr.ok === false, `ขอตรวจจาก FAILED ขณะครบต้องถูกปฏิเสธ ${fmt(fr)}`);
    eq((await rowById(fid))?.status, "FAILED", "แถว FAILED คงเดิม");
    const one = await rowOf(uid("P1"), dom("q9a0")); await setRow(one!.id, { status: "VERIFIED", method: "TXT", verifiedAt: new Date() });
    ok((await add("op", "P2", h21, tP)).ok === true, "ตัวควบคุม: เหลือ PENDING 19 ⇒ เพิ่มได้");
  });
  await st("Q-10", "[job] K1-4: แถวถึงกำหนดค้างเลย 30 นาที ⇒ OpsEvent WARN (ข้อความมี embedDomainVerify + ค้าง) · dedupe ≤ 1 ครั้ง/ชม. (มีอยู่แล้วในชั่วโมงนี้ ⇒ ไม่เพิ่ม · ไม่มี ⇒ เพิ่ม 1 · รันซ้ำ ⇒ ไม่เพิ่ม)", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks");
    const N = new Date(Date.now() + 18 * HOUR); const h = dom("q10");
    const id = await insertDomain("Q1", h, { status: "VERIFIED", nextCheckAt: new Date(N.getTime() - 40 * MIN) });
    const tok10 = (await rowById(id))!.token;
    await parkAll(N, [id]);
    const lagQ = `SELECT count(*)::int AS n FROM "OpsEvent" WHERE level::text = 'WARN' AND message ILIKE '%embedDomainVerify%' AND message LIKE '%ค้าง%' AND "createdAt" > $1`;
    const hourAgo = new Date(Date.now() - HOUR); const before = (await q<{ n: number }>(lagQ, [hourAgo]))[0]!.n; const t0 = new Date(Date.now() - 1000);
    await runJob(N, { txt: { [txtNameOf(h)]: [[txtValueOf(tok10)]] } });
    await parkAll(N, [id]); await setRow(id, { nextCheckAt: new Date(N.getTime() - 40 * MIN) });
    await runJob(N, { txt: { [txtNameOf(h)]: [[txtValueOf(tok10)]] } });
    const added = (await q<{ n: number }>(lagQ, [t0]))[0]!.n;
    eq(added, before > 0 ? 0 : 1, `WARN ใหม่ (มีอยู่ในชั่วโมงก่อนรัน ${before})`);
    ok((await q<{ n: number }>(lagQ, [hourAgo]))[0]!.n >= 1, "ไม่มี WARN คิวค้างในชั่วโมงนี้เลย");
  });
  groupLine("Q");

  // ═══════════════ F bookFramePolicy (S9) ═══════════════
  section("F", "bookFramePolicy อ่านเฉพาะ VERIFIED ของตาราง (S9)");
  await st("F-1", "[svc] ★7 เฉพาะ VERIFIED: PENDING/FAILED/EXPIRED ไม่อยู่ · เรียงตาม host · frame-ancestors ตรง · ลบแถว ⇒ หาย", async () => {
    needSetup(); needTable();
    const a = `a-${dom("f1")}`, z = `z-${dom("f1")}`;
    await insertDomain("F", a, { status: "VERIFIED" }); const zid = await insertDomain("F", z, { status: "VERIFIED" });
    for (const s0 of ["PENDING", "FAILED", "EXPIRED"]) await insertDomain("F", `${s0.toLowerCase()}-${dom("f1")}`, { status: s0, ...(s0 === "EXPIRED" ? { verifiedAt: new Date(), method: "TXT" } : {}) });
    const rows = (await rowsOfUnit(uid("F"))).filter((r) => r.status === "VERIFIED").map((r) => r.host).sort();
    const pol = await policy(tA, uid("F"));
    eq(pol.domains, rows, "domains = VERIFIED ของหน่วย เรียง host");
    eq(pol.frameAncestors, `frame-ancestors ${rows.map((d) => `https://${d}`).join(" ")}`, "frameAncestors");
    await q(`DELETE FROM "${TABLE}" WHERE id = $1`, [zid]);
    ok(!((await policy(tA, uid("F"))).domains as string[]).includes(z), "ลบแล้วต้องหาย");
  });
  await st("F-2", "[svc] ★7 S9 มีแถวค่าตั้งเดิม + ไม่มีแถวตาราง ⇒ none · ใส่แถว VERIFIED ⇒ มี (positive control)", async () => {
    needSetup(); needTable();
    const h = dom("f2");
    await q(`INSERT INTO "SettingValue" (id, "tenantId", key, scope, "scopeId", value, "updatedAt") VALUES ($1, $2, $3, 'UNIT', $4, $5::jsonb, NOW())`, [rid("sv"), tA, EMBED_KEY, uid("F2"), JSON.stringify([h])]);
    eq((await policy(tA, uid("F2"))).domains, [], "ค่าตั้งอย่างเดียว");
    const id = await insertDomain("F2", h, { status: "VERIFIED" });
    eq((await policy(tA, uid("F2"))).domains, [h], "มีแถว VERIFIED");
    await q(`DELETE FROM "${TABLE}" WHERE id = $1`, [id]);
  });
  await st("F-3", "[svc] ★7 คิวรีตารางล้ม ⇒ {frame-ancestors 'none', []} ไม่ throw · ตัวควบคุม: คิวรีปกติได้ domains", async () => {
    needSetup(); needTable(); ok(!APP_POOL_ERR, `พูลแอปของข้อสอบใช้ไม่ได้: ${APP_POOL_ERR}`);
    const h = dom("f3"); const id = await insertDomain("F2", h, { status: "VERIFIED" });
    eq((await policy(tA, uid("F2"))).domains, [h], "ตัวควบคุม");
    let r: Rec;
    try { FAIL_SQL = /TripEmbedDomain/; r = await policy(tA, uid("F2")); } finally { FAIL_SQL = null; }
    eq([r.frameAncestors, r.domains], ["frame-ancestors 'none'", []], "คิวรีล้ม");
    await q(`DELETE FROM "${TABLE}" WHERE id = $1`, [id]);
  });
  await st("F-4", "[svc] ไม่รั่ว: VERIFIED ของหน่วย A2/ร้าน B ไม่อยู่ในนโยบายหน่วย F · หน่วย PAUSED/ร้าน SUSPENDED ที่มี VERIFIED ⇒ none", async () => {
    needSetup(); needTable();
    const hx = dom("f4x"), hy = dom("f4y"), hp = dom("f4p"), hs = dom("f4s");
    await insertDomain("A2", hx, { status: "VERIFIED" }); await insertDomain("B", hy, { status: "VERIFIED" }); await insertDomain("AP", hp, { status: "VERIFIED" }); await insertDomain("S", hs, { status: "VERIFIED" });
    const d = (await policy(tA, uid("F"))).domains as string[];
    ok(!d.includes(hx) && !d.includes(hy), `รั่ว ${fmt(d)}`);
    eq([(await policy(tA, uid("AP"))).domains, (await policy(tS, uid("S"))).domains], [[], []], "PAUSED / SUSPENDED");
  });
  await st("F-5", "[route] ★7 ร้าน seed: แถว VERIFIED ในตาราง (ไม่มีค่าตั้ง) ⇒ ออกบัตรฝังได้ · ลบแถว ⇒ ออกไม่ได้", async () => {
    needTable();
    await cleanupSeed();
    const h = dom("seed"); const id = rid("seed"); seedRowIds.push(id);
    await insertDomain("", h, { id, tenantId: SEED_TENANT, unitId: SEED_UNIT, status: "VERIFIED", createdById: "qc" });
    const issue = async () => pubFn("issueBookEmbed")({ shop: SEED_SHOP, product: null, origin: `https://${h}`, clientKey: pubFn("bookClientKey")(`100.75.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`), mode: "button", query: { lang: null, a: null, s: null, d: null } });
    const r1 = R(await issue());
    ok(typeof r1.location === "string" && String(r1.location).startsWith(`/book/${SEED_SHOP}`), `VERIFIED ⇒ ออกบัตร ${fmt(r1)}`);
    await q(`DELETE FROM "${TABLE}" WHERE id = $1`, [id]);
    eq(await issue(), null, "ลบแล้ว ⇒ ไม่ออกบัตร");
  });
  await st("F-6", "[code] S9 แหล่งเดียว: สตริง trips.public.embedDomains ไม่อยู่ใน src/lib/platform/** · bookFramePolicy อ่าน tripEmbedDomain + VERIFIED + take 20 + orderBy host · ไม่เรียก resolveSettings", () => {
    const dir = join(ROOT, "src/lib/platform");
    const hits = readdirSync(dir).filter((f) => /\.tsx?$/.test(f) && stripComments(readFileSync(join(dir, f), "utf8")).includes(EMBED_KEY));
    const s = stripComments(read("src/lib/platform/trips-public.ts")); const i = s.indexOf("export async function bookFramePolicy"); const body = i < 0 ? "" : s.slice(i, s.indexOf("\n}\n", i));
    if (!/tripEmbedDomain/.test(body)) nb("bookFramePolicy อ่านตาราง");
    eq(hits, [], "ไฟล์ที่ยังอ้างคีย์ค่าตั้ง");
    ok(/["']VERIFIED["']/.test(body) && /take\s*:\s*(20|BOOK_EMBED_DOMAIN_CAP)/.test(body) && /orderBy\s*:\s*\{\s*host\s*:\s*["']asc["']/.test(body) && !/resolveSettings/.test(body), `ตัวฟังก์ชัน ${body.slice(0, 200)}`);
  });
  await st("F-7", "[svc] เพดาน 20: VERIFIED 22 แถว ⇒ domains 20 ตัวแรกตาม host", async () => {
    needSetup(); needTable();
    const hs = Array.from({ length: 22 }, (_, i) => `c${String(i).padStart(2, "0")}-${dom("f7")}`);
    const ids: string[] = []; for (const h of hs) ids.push(await insertDomain("F2", h, { status: "VERIFIED" }));
    try { eq((await policy(tA, uid("F2"))).domains, [...hs].sort().slice(0, 20), "domains"); }
    finally { await q(`DELETE FROM "${TABLE}" WHERE id = ANY($1::text[])`, [ids]); }
  });
  groupLine("F");

  // ═══════════════ W ตัวอ่าน "เปิดดู" + VM ═══════════════
  section("W", "loadTripsChannelsVM: เปิดดูตามช่องทาง (เลขคิดมือ) · proof เฉพาะผู้แก้ · UNREACHABLE");
  let wSeeded = false;
  const seedViews = async () => {
    if (wSeeded) return; wSeeded = true;
    const put = async (unitKey: string, day: string, channel: string, linkId: string | null, views: number) => insertRow("TripLinkStat", { id: rid("ls"), tenantId: U[unitKey]!.tenant, unitId: uid(unitKey), day, channel, linkId, agentAccountId: null, views, starts: 0, paid: 0, updatedAt: new Date() });
    await put("V", "2027-03-01", "WEB", null, 5); await put("V", "2027-03-10", "WEB", null, 7); await put("V", "2027-02-28", "WEB", null, 100); await put("V", "2027-03-11", "WEB", null, 100);
    await put("V", "2027-03-05", "EMBED", null, 4); await put("V", "2027-03-06", "EMBED", null, 3); await put("V", "2027-03-02", "LIFF", null, 2);
    await put("V", "2027-03-03", "WEB", "lnk1", 6); await put("V", "2027-03-04", "EMBED", "lnk2", 3); await put("V", "2027-03-04", "LIFF", "lnk3", 1);
    await put("V", "2027-03-05", "COUNTER", null, 50); await put("A", "2027-03-05", "WEB", null, 1000); await put("B", "2027-03-05", "WEB", null, 1000);
  };
  const vmOf = async (who: string, input: Rec, now = new Date("2027-03-10T20:00:00Z")) => call(need("loadTripsChannelsVM"), ctxOf(who), { unitId: uid("V"), ...input }, { now });
  const viewsOf = (r: Rec) => R(R(r.vm).views);
  await st("W-1", "[svc] เปิดดู 1–10 มี.ค. 2570: [WEB 12, EMBED 7, LIFF 2, AGENT_LINK 10] ตามลำดับนี้ (ช่องที่ไม่มีแถว = 0 · OC-8) · ไม่นับ COUNTER/หน่วยอื่น/ร้านอื่น · note productOnly · from/to สะท้อนค่า", async () => {
    needSetup(); need("loadTripsChannelsVM"); await seedViews();
    const r = await vmOf("oa", { from: "2027-03-01", to: "2027-03-10" }); ok(r.ok === true, `ผล ${fmt(r)}`);
    const v = viewsOf(r);
    eq([v.from, v.to, v.note, v.rows], ["2027-03-01", "2027-03-10", "productOnly", [{ key: "WEB", views: 12 }, { key: "EMBED", views: 7 }, { key: "LIFF", views: 2 }, { key: "AGENT_LINK", views: 10 }]], "views");
  });
  await st("W-2", "[svc] ช่วงเริ่ม 30 วันล่าสุดตามวันของร้าน (now 2027-03-10T20:00Z ⇒ 10 ก.พ.–11 มี.ค.) ⇒ WEB 212 · 92 วัน ok · 93 วัน ⇒ RANGE_TOO_LARGE · from > to / วันไม่มีจริง ⇒ INVALID_INPUT", async () => {
    needSetup(); need("loadTripsChannelsVM"); await seedViews();
    const d = await vmOf("oa", {}); const v = viewsOf(d);
    eq([v.from, v.to, asArr(v.rows)[0]], ["2027-02-10", "2027-03-11", { key: "WEB", views: 212 }], "ช่วงเริ่ม");
    ok((await vmOf("oa", { from: "2027-01-01", to: "2027-04-02" })).ok === true, "92 วัน");
    codeIs(await vmOf("oa", { from: "2027-01-01", to: "2027-04-03" }), "RANGE_TOO_LARGE", "93 วัน");
    codeIs(await vmOf("oa", { from: "2027-03-10", to: "2027-03-01" }), "INVALID_INPUT", "from > to");
    codeIs(await vmOf("oa", { from: "2027-02-30", to: "2027-03-01" }), "INVALID_INPUT", "วันไม่มีจริง");
  });
  await st("W-3", "[svc] ★9 ผู้แก้ได้ proof {metaTag, txtName _shark-embed.<host>, txtValue} ตรงตัว · ผู้ดูอย่างเดียว canEdit false ไม่มี token ทั้ง JSON · lastError BLOCKED_ADDRESS/DNS_FAIL/TLS/TIMEOUT ⇒ UNREACHABLE (META_MISSING คงเดิม) · ไม่มีสิทธิ์ trips ⇒ FORBIDDEN · cap 20 · scriptUrl …/embed.js", async () => {
    needSetup(); need("loadTripsChannelsVM"); needTable();
    const toks: Record<string, string> = {};
    for (const code of [...UNREACHABLE_SET, "META_MISSING"]) { const h = `${code.toLowerCase().replace(/_/g, "")}-${dom("w3")}`; const id = await insertDomain("V", h, { status: "FAILED", lastError: code, lastCheckedAt: new Date() }); toks[h] = (await rowById(id))!.token; }
    const ed = await vmOf("oa", {}, new Date()); ok(ed.ok === true, `ผู้แก้ ${fmt(ed)}`);
    const vm = R(ed.vm), emb = R(vm.embed);
    eq([vm.canEdit, emb.cap, String(emb.scriptUrl).endsWith("/embed.js")], [true, 20, true], "VM ผู้แก้");
    const bad: string[] = [];
    for (const d of asArr(emb.domains)) {
      const h = String(d.host), t = toks[h]; if (!t) continue;
      const p = R(d.proof);
      if (!isDeepStrictEqual([p.metaTag, p.txtName, p.txtValue], [metaTagOf(t), txtNameOf(h), txtValueOf(t)])) bad.push(`proof ${h}`);
      const want = h.startsWith("metamissing") ? "META_MISSING" : "UNREACHABLE"; if (d.lastError !== want) bad.push(`${h} lastError ${String(d.lastError)}`);
    }
    eq(asArr(emb.domains).filter((d) => toks[String(d.host)]).length, 5, "จำนวนแถวที่เห็น");
    eq(bad, [], "proof/lastError");
    const vw = await vmOf("vw", {}, new Date()); ok(vw.ok === true, `ผู้ดู ${fmt(vw)}`);
    const js = JSON.stringify(vw);
    eq([R(vw.vm).canEdit, Object.values(toks).filter((t) => js.includes(t)).length, asArr(R(R(vw.vm).embed).domains).some((d) => d.proof !== undefined && d.proof !== null)], [false, 0, false], "ผู้ดูอย่างเดียว");
    codeIs(await vmOf("nop", {}, new Date()), "FORBIDDEN", "ไม่มีสิทธิ์ trips");
  });
  await st("W-4", "[code] channels.ts ไม่ import report-core/reports (ไม่แตะรายงาน T1.7)", () => {
    const s = stripComments(read(F_VM)); if (!s) nb(F_VM);
    ok(!/report-core|["']\.\/reports["']|modules\/trips\/reports/.test(s), "channels.ts import รายงาน");
  });
  groupLine("W");

  // ═══════════════ Z ปิดท้าย ═══════════════
  section("Z", "ค่าคงที่ปิดท้าย + ลบร้านชั่วคราว");
  await st("Z-1", "[net] ทั้งชุดไม่มีการยิงเครือข่ายจริง (กับดักว่าง · นอกข้อ PC-2/V-9 ที่ตั้งใจให้กับดักรับ)", () => { eq(NET.map((h) => `${h.kind}:${h.target}`), [], "การยิงที่กับดักจด"); });
  await st("Z-2", "[db] ค่าคงที่ของแถวร้านชั่วคราว: VERIFIED ⇒ verifiedAt + method · lastError ∈ รหัส · token รูป OC-1 · ≤ 20 แถว/หน่วย", async () => {
    if (!tableOk) nb(`ตาราง ${TABLE}`);
    const rows = await q<DRow>(`${rowSel()} WHERE "tenantId" = ANY($1::text[])`, [tenantIds]);
    const bad: string[] = [];
    for (const r of rows) {
      if (r.status === "VERIFIED" && (r.verifiedAt_ms === null || !["META", "TXT"].includes(String(r.method)))) bad.push(`V ${r.host}`);
      if (r.lastError !== null && !DB_CODES.includes(r.lastError)) bad.push(`E ${r.host}:${r.lastError}`);
      if (!TOKEN_RE.test(r.token)) bad.push(`T ${r.host}`);
    }
    const per = new Map<string, number>(); for (const r of rows) per.set(String(r.unitId), (per.get(String(r.unitId)) ?? 0) + 1);
    for (const [u, n] of per) if (n > 20) bad.push(`หน่วย ${u} ${n} แถว`);
    eq(bad, [], "ผิดค่าคงที่");
  });
  await st("Z-3", "[db] ลบร้านชั่วคราว + แถวของร้าน seed ⇒ ไม่เหลือ", async () => {
    await cleanupSeed(); await cleanupTenants(tenantIds); await cleanupUsers();
    eq((await q(`SELECT 1 FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).length, 0, "ร้านค้าง");
    eq((await q(`SELECT 1 FROM "SettingValue" WHERE "tenantId" = $1 AND key = $2 AND "scopeId" = $3`, [SEED_TENANT, EMBED_KEY, SEED_UNIT])).length, 0, "ค่าตั้ง seed ค้าง");
    if (tableOk) eq((await q(`SELECT 1 FROM "${TABLE}" WHERE "unitId" = $1`, [SEED_UNIT])).length, 0, "แถวโดเมน seed ค้าง");
    tenantIds.length = 0;
  });
  groupLine("Z");

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : 0;
} catch (e) {
  record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { await cleanupSeed(); } catch (e) { console.log(`  ⚠️ ลบฟิกซ์เจอร์ seed: ${errMsg(e)}`); }
  try { if (tenantIds.length) await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ ลบร้านชั่วคราว: ${errMsg(e)}`); }
  try { const g = globalThis as unknown as { prisma?: { $disconnect?: () => Promise<void> } }; await g.prisma?.$disconnect?.(); } catch { /* */ }
  await appPool.end().catch(() => undefined);
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
if (INFO.length) console.log(`\nข้อมูล:\n${INFO.map((x) => `  · ${x}`).join("\n")}`);
console.log(`\n===== QC TRIPS W3.2a · ยืนยันโดเมนฝัง =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);

// ═══════════════ คำแนะนำของผู้เขียนข้อสอบ OC-1 … OC-12 (สัญญาที่มติผู้คุมรอบ 2 รับ · ORACLE-EDIT W3.2a รอบตรวจซ้ำ: เพิ่มบล็อกนี้ตามที่รายงานไว้ในรอบ 0) ═══════════════
// OC-1  token: สุ่ม 128 บิต base64url 22 ตัว `^[A-Za-z0-9_-]{22}$` · proof = { metaTag: '<meta name="shark-embed-verification" content="<t>">',
//       txtName: "_shark-embed.<host>", txtValue: "shark-embed-verification=<t>" } (เฉพาะผู้มีสิทธิ์แก้)
// OC-2  การฉีด: verifyEmbedHost(host, token, deps?) · deps = { resolveTxt(name) → string[][], resolveHost(host) → string[], fetchFn }
//       fetchFn ส่งต่อเข้า outboundFetch เท่านั้น พร้อม `lookup` จากผล resolveHost (ไม่ให้ targetProblem ไปถาม DNS จริง) · ค่าเริ่ม = Resolver c-ares + ตัวส่งตรึง IP
//       runEmbedDomainChecks(now, { signal, deadline: ms epoch, deps }) → { checked, verified, failed } · ทุกเวลาของงานใช้ `now` ที่ส่งเข้า (lease = now + 10 นาที)
// OC-3  บริการ: (ctx: { tenantId, actorUserId }, input, opts?: { now }) · ผิดพลาด { ok:false, code[, retryAfterSec | details.retryAfterSec] }
//       loadTripsChannelsVM ⇒ { ok:true, vm } · หน่วย/ร้านอื่น ⇒ NOT_FOUND หรือ FORBIDDEN · add ⇒ { ok, row, existed } · remove ⇒ { ok, removed }
// OC-4  เวลา: add ⇒ nextCheckAt = now + 1 นาที · PENDING ตรวจที่ +1/+5/+15/+60 นาที แล้วทุกชั่วโมง นับจากเริ่ม PENDING · ครบ 48 ชม. ⇒ FAILED
//       ขอตรวจจาก FAILED ⇒ PENDING token เดิม เริ่มนับ 48 ชม. ใหม่ · จาก EXPIRED ⇒ PENDING token ใหม่ · ขอตรวจ ⇒ nextCheckAt = now (รอคิวอยู่แล้ว ⇒ ok ไม่เปลี่ยน)
//       lastCheckedAt < 60 วิ ⇒ TOO_SOON · VERIFIED ผ่าน ⇒ failStreak 0 ถัดไป +24 ชม. · พลาดจริงครั้งที่ 3 ติด ⇒ EXPIRED (ไม่ฟื้นเอง) · ABORTED ⇒ ไม่นับ ถัดไป +5 นาที
// OC-5  ผลชั่วคราวบน VERIFIED (TIMEOUT · DNS_FAIL · HTTP 5xx): ครั้งที่ 1–3 ติดกัน ⇒ +1 ชม. failStreak คงเดิม · ครั้งที่ 4 ติดกัน ⇒ นับพลาด 1 ครั้ง ถัดไป +24 ชม.
//       TLS · BLOCKED_ADDRESS (และ 4xx · REDIRECT · NOT_HTML · TOO_LARGE · META_MISSING · TOKEN_MISMATCH) = พลาดจริงทันที
// OC-6  อัตรา (S8): เพิ่ม > 30 ครั้ง/หน่วย/วัน · ขอตรวจ > 20 ครั้ง/หน่วย/ชม. ⇒ TOO_SOON + retryAfterSec > 0 · การเพิ่มซ้ำ (existed) ไม่นับ
// OC-7  รูปโดเมน (S5): INVALID_HOST = พอร์ต (รวม :443) · พาธ · จุดท้าย · userinfo · ไม่มีจุด · ขีดล่าง · ช่องว่างกลาง · TLD ภายใน
//       (internal local test localhost invalid example home lan corp intranet onion arpa) · PLATFORM_HOST = shark.in.th และลูก · *.vercel.app · localhost · IPv4 ·
//       host ของ APP_URL (อ่านตอนเรียก · รายชื่อโดเมนแพลตฟอร์มอยู่ในค่าคงที่เดียว) · ตัด https:// และช่องว่างหัวท้ายได้ · ตัวเล็ก · IDN ⇒ punycode ตาม new URL
//       ตอนงานตรวจ: ไม่ผ่านรูป ⇒ ไม่แตะตัวยิง · PENDING ⇒ FAILED · VERIFIED ⇒ EXPIRED · lastError INVALID_HOST (มติรอบ 2 · โฮสต์แพลตฟอร์มยอม PLATFORM_HOST)
// OC-8  VM: views.rows ครบ 4 คีย์เรียง WEB, EMBED, LIFF, AGENT_LINK (ไม่มีแถว = 0) · linkId ไม่ว่าง ⇒ AGENT_LINK · from/to "YYYY-MM-DD" รวมปลาย ตามวันของร้าน
//       ค่าเริ่ม 30 วันล่าสุด · 92 วันได้ 93 วัน ⇒ RANGE_TOO_LARGE · from > to / วันไม่มีจริง ⇒ INVALID_INPUT · note "productOnly" · embed.cap 20 · scriptUrl …/embed.js
//       domains[].lastError: BLOCKED_ADDRESS/DNS_FAIL/TLS/TIMEOUT ⇒ "UNREACHABLE" (ฐานเก็บรหัสละเอียด) · ผู้ไม่มีสิทธิ์แก้: canEdit false ไม่มี token ใน VM
// OC-9  audit: trips.embed_domain.add / .remove / .check (actorType USER) · .verified / .expired (SYSTEM) · targetType "TripEmbedDomain" · targetId = id แถว
// OC-10 ตัวหาหลักฐาน: TXT ก่อน (ผ่าน ⇒ ไม่ยิง HTTP · รวม chunk ของระเบียนเดียว เทียบค่าเต็ม) → meta ใน <head> 256 KB แรก หลังตัด comment/script/style/title/
//       template/noscript/textarea (ลำดับ attribute/อัญประกาศ/ตัวพิมพ์ของชื่อไม่สำคัญ · token ตรงตัว) · meta ผิด ⇒ TOKEN_MISMATCH · ไม่มี ⇒ META_MISSING
//       3xx ⇒ REDIRECT (ไม่ตาม) · ไม่ใช่ 2xx ⇒ HTTP_STATUS · ไม่ใช่ text/html หรือ content-encoding ≠ identity ⇒ NOT_HTML · > 2 MB ⇒ TOO_LARGE
//       TimeoutError ⇒ TIMEOUT · e.code/e.cause.code ERR_TLS_* ⇒ TLS · ที่อยู่ภายใน ⇒ BLOCKED_ADDRESS · แปลงชื่อไม่ได้/ว่าง ⇒ DNS_FAIL · อื่น ⇒ OTHER · เก็บรหัสเท่านั้น
// OC-11 ซอร์ส: `transport: "pinned"` อยู่ในวงเล็บของการเรียก outboundFetch(...) ทุกจุด · maxBytes 2 MB · accept-encoding identity · UA SharkEmbedVerify/1 ·
//       timeoutMs 5000 · new Resolver({ timeout, tries: 1 }) · ไฟล์ใหม่ห้ามมี fetch( / .fetch( / .fetchFn( / http(s).request / net|tls.connect / dns.lookup / rejectUnauthorized
// OC-12 งาน: trips.embedDomainVerify ทุก 1 นาที · ราง minute · ownBudgetMs 12000 · vpsOnly true · ตัวสุดท้ายของราง minute (ตอนรันจริงตามตัวรัน — J-17)
//       lease ทีละแถว ≤ 3 แถว/รอบ เรียง nextCheckAt น้อยก่อน · เหลือ < 10 วิ ⇒ ไม่เริ่มแถว (แถวที่ไม่ได้เริ่มยังถึงกำหนดรอบหน้า) · ยิงนอกธุรกรรม
//       เขียนผลแบบ CAS (id, token, status) · ร้าน/หน่วยไม่ ACTIVE ไม่ถูกหยิบ · FAILED/EXPIRED ไม่ถูกหยิบ
// ── มติรอบ 3 (K1–K7) ที่ข้อสอบตรึงเพิ่ม (กลุ่ม Q): ตัวจับเวลาของเราเอง TXT 3 วิ · A/AAAA 2 วิ ⇒ DNS_FAIL · EMBED_JOB_MIN_LEFT_MS 11,000 · defer เขียน lastError ABORTED
//       ABORTED ติด 2 ครั้ง ⇒ TIMEOUT (ผลชั่วคราว) · lease ร้านที่ไม่มีแถวถูกตรวจใน 5 นาทีก่อน · PENDING ทั้งร้าน ≤ 20 ⇒ CAP_REACHED · WARN คิวค้าง > 30 นาที
//       (OpsEvent level WARN · ข้อความมี "embedDomainVerify" และ "ค้าง" · ≤ 1/ชม.) · K2 ผลถึงผู้ใช้ผ่าน embedErrorForScreen · K3 TXT ล้มชั่วคราว + meta ไม่ผ่าน ⇒ DNS_FAIL
//       K4 หยุดที่แท็กนอก head · <!…> <?…> ข้ามถึง > · K5 privateTargetsAllowed ⇒ BLOCKED_ADDRESS ไม่ยิง · K6 bookFramePolicy กรอง embedHostProblem ตอนอ่าน
//       K7 verifyEmbedHost/fetchFn: ข้อสอบหาได้จาก facade หรือ import ตรงจาก trips/embed-domains
