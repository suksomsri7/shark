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
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  try { await fn(); record(id, name, "PASS", ""); } catch (e) {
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
    if (FAIL_SQL && FAIL_SQL.test(sql)) return Promise.reject(Object.assign(new Error("qc-injected failure"), { code: "XX000" }));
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
  const PUB = await tryImport("@/lib/platform/trips-public");
  const PCORE = await tryImport("@/lib/platform/trips-public-core");
  const fnOf = (n: string): AnyFn | null => { for (const m of [TRI.mod, SVC.mod, CORE.mod, VMM.mod]) { const f = m?.[n]; if (typeof f === "function") return f as AnyFn; } return null; };
  const need = (n: string): AnyFn => fnOf(n) ?? nb(`ฟังก์ชัน ${n} (facade trips / embed-domains / channels)`);
  const pubFn = (n: string): AnyFn => { const f = PUB.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`trips-public ไม่มี ${n} (${PUB.err.slice(0, 120)})`); return f as AnyFn; };
  const embedOriginAllowed = PCORE.mod?.embedOriginAllowed as ((o: unknown, d: unknown) => boolean) | undefined;
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return asRec(r) ?? { ok: "NONE", value: r }; } catch (e) { return { ok: "THROW", e: errMsg(e), pg: pgCode(e) }; } };
  const codeIs = (r: Rec, codes: string | string[], what: string) => { const cs = Array.isArray(codes) ? codes : [codes]; ok(r.ok === false && cs.includes(String(r.code)), `${what}: ต้อง ${cs.join("|")} ได้ ${fmt(r)}`); };
  const retryOf = (r: Rec) => Number(r.retryAfterSec ?? R(r.details).retryAfterSec);
  const policy = async (tenantId: string, unitId: string) => R(await pubFn("bookFramePolicy")({ tenantId, unitId }));

  // ── ฟิกซ์เจอร์ร้านชั่วคราว ──
  const tA = rid("ta"), tB = rid("tb"), tS = rid("ts");
  const U: Record<string, { id: string; tenant: string; status: string }> = {};
  for (const [k, tenant, status] of [["A", tA, "ACTIVE"], ["A2", tA, "ACTIVE"], ["AP", tA, "PAUSED"], ["CAP", tA, "ACTIVE"], ["RATE", tA, "ACTIVE"], ["REQ", tA, "ACTIVE"], ["J", tA, "ACTIVE"], ["V", tA, "ACTIVE"], ["F", tA, "ACTIVE"], ["F2", tA, "ACTIVE"], ["B", tB, "ACTIVE"], ["S", tS, "ACTIVE"]] as const) U[k] = { id: rid(`u${k.toLowerCase()}`), tenant, status };
  const uid = (k: string) => U[k]!.id;
  const USR: Record<string, string> = {};
  const ctxOf = (k: string, tenant?: string) => ({ tenantId: tenant ?? (k === "ob" ? tB : tA), actorUserId: USR[k]! });
  let setupErr = "";
  try {
    for (const [t, k, status] of [[tA, "a", "ACTIVE"], [tB, "b", "ACTIVE"], [tS, "s", "SUSPENDED"]] as const) { await insertRow("Tenant", { id: t, name: `ทดสอบ W3.2a ${k}`, slug: `${SLUG}${STAMP}-${k}`, status, updatedAt: new Date() }); tenantIds.push(t); }
    for (const [k, u] of Object.entries(U)) await insertRow("BusinessUnit", { id: u.id, tenantId: u.tenant, type: "TRIPS", status: u.status, name: `หน่วย ${k}`, slug: `${SLUG}${k.toLowerCase()}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    const mkUser = async (k: string, tenant: string, role: string, perms: Rec, access: string[] = ["*"]) => {
      const u = rid(`us${k}`);
      await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${k}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${k}`, updatedAt: new Date() });
      await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(access), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
      USR[k] = u;
    };
    await mkUser("oa", tA, "OWNER", {}); await mkUser("ob", tB, "OWNER", {}); await mkUser("os", tS, "OWNER", {});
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
  const add = async (who: string, unitKey: string, host: string, tenant?: string) => call(need("addEmbedDomain"), ctxOf(who, tenant), { unitId: uid(unitKey), host }, { now: new Date() });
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
  const request = async (who: string, unitKey: string, host: string, now = new Date(), tenant?: string) => call(need("requestEmbedDomainCheck"), ctxOf(who, tenant), { unitId: uid(unitKey), host }, { now });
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
  await st("V-9", "[core] ★2 MAJOR-2 ทางจริง (ไม่ฉีด fetchFn) บน APP_ENV=development: ยิงผ่านตัวส่งตรึง IP (https.request ถูกกับดักรับ) ไม่ใช่ global fetch · ไม่ฉีดอะไรเลย ⇒ แปลงชื่อด้วย Resolver (c-ares) ไม่ใช่ dns.lookup ⇒ DNS_FAIL", async () => {
    const f = need("verifyEmbedHost");
    const h = dom("v9"), t = tok();
    const keep = process.env.APP_ENV; const n0 = NET.length;
    try {
      process.env.APP_ENV = "development";
      const r1 = R(await f(h, t, { resolveHost: async () => [PUBLIC_IP], resolveTxt: async () => { throw dnsErr("ENODATA"); } }));
      const hits1 = netSince(n0);
      ok(r1.ok === false, `ผลทางจริง ${fmt(r1)}`);
      ok(hits1.some((x) => x === `https.request:${h}`), `ไม่เห็น https.request (ตัวส่งตรึง IP) ${fmt(hits1)}`);
      ok(!hits1.some((x) => x.startsWith("fetch:") || x.startsWith("dns.lookup") || x.startsWith("dns.promises.lookup")), `ทางจริงใช้ fetch/dns.lookup ${fmt(hits1)}`);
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
    for (const [i, h] of hs.entries()) ids.push(await insertDomain("J", h, { status: "VERIFIED", nextCheckAt: new Date(Q0.getTime() - (5 - i) * MIN) }));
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
    const ids: string[] = []; for (const h of hs) ids.push(await insertDomain("J", h, { status: "VERIFIED", nextCheckAt: new Date(L0.getTime() - MIN) }));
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
    const rd = await addJ(hd, new Date()), rr = await addJ(hr, new Date());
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
    eq((await q(`SELECT 1 FROM "${TABLE}" WHERE "unitId" = $1 AND host = $2`, [uid("J"), hd])).length, 0, "ไม่มีแถวใหม่ของ host ที่ลบ");
    const a = await rowById(rr.id); eq([a?.status, a?.token, a?.verifiedAt_ms ?? null], ["PENDING", newTok, null], "token หมุนแล้ว ⇒ ทิ้งผล");
  });
  await st("J-11", "[job] ★10 ร้าน/หน่วยไม่ ACTIVE ไม่ถูกหยิบ: หน่วย PAUSED · ร้าน SUSPENDED ⇒ ไม่แตะตัวยิง nextCheckAt ไม่เปลี่ยน · ตัวควบคุม: แถวหน่วย ACTIVE ถูกตรวจ", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks");
    const R0 = new Date(Date.now() + 8 * HOUR);
    const hp = dom("j11p"), hs = dom("j11s"), hc = dom("j11c");
    const ip = await insertDomain("AP", hp, { status: "VERIFIED", nextCheckAt: new Date(R0.getTime() - 3 * MIN) });
    const is = await insertDomain("S", hs, { status: "VERIFIED", nextCheckAt: new Date(R0.getTime() - 2 * MIN) });
    const ic = await insertDomain("J", hc, { status: "VERIFIED", nextCheckAt: new Date(R0.getTime() - MIN) });
    const tc = (await rowById(ic))!.token;
    await parkAll(R0, [ip, is, ic]);
    const j = await runJob(R0, { txt: { [txtNameOf(hc)]: [[txtValueOf(tc)]] } });
    eq([j.touched(hp), j.touched(hs), j.touched(hc)], [false, false, true], "แตะตัวยิง (PAUSED, SUSPENDED, ACTIVE)");
    near((await rowById(ip))?.nextCheckAt_ms, R0.getTime() - 3 * MIN, "PAUSED ไม่เปลี่ยน", 1000);
    near((await rowById(is))?.nextCheckAt_ms, R0.getTime() - 2 * MIN, "SUSPENDED ไม่เปลี่ยน", 1000);
  });
  await st("J-12", "[job] ★4 S2 งบเวลา: เหลือ < 10 วิ ⇒ ไม่เริ่มแถวใด (ไม่แตะ nextCheckAt) · ตัวยิงช้า (≥ 5 วิ) + deadline 12 วิ ⇒ ตรวจ ≤ 1 แถวแล้วหยุด แถวที่เหลือยังถึงกำหนด", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks");
    const B0 = new Date(Date.now() + 9 * HOUR);
    const hs = [dom("j12a"), dom("j12b"), dom("j12c")];
    const ids: string[] = []; for (const [i, h] of hs.entries()) ids.push(await insertDomain("J", h, { status: "VERIFIED", nextCheckAt: new Date(B0.getTime() - (3 - i) * MIN) }));
    await parkAll(B0, ids);
    const j1 = await runJob(B0, {}, { deadline: Date.now() + 5_000 });
    eq([Number(R(j1.r).checked ?? 0), hs.some((h) => j1.touched(h))], [0, false], "เหลือ 5 วิ");
    for (const [i, id] of ids.entries()) near((await rowById(id))?.nextCheckAt_ms, B0.getTime() - (3 - i) * MIN, `เหลือ 5 วิ: แถว ${i + 1} ไม่ถูกเลื่อน`, 1000);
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
    const id = await insertDomain("J", h, { status: "VERIFIED", failStreak: 1, nextCheckAt: A0 });
    await parkAll(A0, [id]);
    const hang = (init: RequestInit) => new Promise<Response>((_res, rej) => { const s = init.signal; s?.addEventListener("abort", () => rej(s.reason)); });
    const ac = new AbortController(); setTimeout(() => ac.abort(new DOMException("cut", "AbortError")), 300);
    const t0 = Date.now();
    const j = await runJob(A0, { http: { [h]: hang } }, { signal: ac.signal });
    ok(Date.now() - t0 < 7_000, `ใช้เวลา ${Date.now() - t0} ms`);
    ok(j.r.ok !== "THROW", "throw");
    const a = await rowById(id);
    eq([a?.status, a?.failStreak], ["VERIFIED", 1], "ไม่นับพลาด"); near(a?.nextCheckAt_ms, A0.getTime() + 5 * MIN, "ถัดไป +5 นาที");
  });
  await st("J-14", "[job] ★8 S5 ตรวจรูปซ้ำตอนงาน: แถวเก่าในฐานที่เป็น TLD ภายใน / shark.in.th / *.vercel.app ⇒ ไม่แตะตัวยิงและไม่ได้ผลผ่าน", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks");
    const S0 = new Date(Date.now() + 11 * HOUR);
    const hs = [`shop-${MARK}${STAMP}.internal`, `api${STAMP}.shark.in.th`, `x-${MARK}${STAMP}.vercel.app`];
    const ids: string[] = []; for (const [i, h] of hs.entries()) ids.push(await insertDomain("J", h, { status: "VERIFIED", nextCheckAt: new Date(S0.getTime() - (3 - i) * MIN) }));
    const toks = await Promise.all(ids.map(async (id) => (await rowById(id))!.token));
    await parkAll(S0, ids);
    const j = await runJob(S0, { txt: Object.fromEntries(hs.map((h, i) => [txtNameOf(h), [[txtValueOf(toks[i]!)]]])), http: Object.fromEntries(hs.map((h, i) => [h, htmlRes(page(metaTagOf(toks[i]!)))])) });
    eq(hs.map((h) => j.touched(h)), [false, false, false], "แตะตัวยิง");
    const after = await Promise.all(ids.map((id) => rowById(id)));
    const passed = after.filter((a) => a && a.status === "VERIFIED" && a.failStreak === 0 && (a.lastCheckedAt_ms ?? 0) >= S0.getTime() - 1000);
    eq(passed.map((a) => a!.host), [], "แถวที่ได้ผลผ่าน");
  });
  await st("J-15", "[job] ★ S7 เก็บรหัสเท่านั้น: ข้อผิดพลาดที่มี IP:พอร์ต/เนื้อหาหน้าเว็บ ⇒ lastError เป็นรหัสในชุด · ไม่มีข้อความดิบในแถว/AuditLog", async () => {
    needSetup(); needTable(); need("runEmbedDomainChecks");
    const E0 = new Date(Date.now() + 12 * HOUR); const marker = `SECRETBODY${STAMP}`;
    const h1 = dom("j15a"), h2 = dom("j15b");
    const i1 = await insertDomain("J", h1, { status: "VERIFIED", nextCheckAt: new Date(E0.getTime() - 2 * MIN) });
    const i2 = await insertDomain("J", h2, { status: "VERIFIED", nextCheckAt: new Date(E0.getTime() - MIN) });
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
  groupLine("J");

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
