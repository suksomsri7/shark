// QC — TRIPS A2.5a2 · รายงานเอเจนซี่ฝั่งร้าน: แท็บโควตา (E9 · ขายจากที่กลาง) + แท็บกำไรต่อช่องทาง (E2 E3 · ปันต้นทุนตามที่นั่งที่ขายได้) + ส่งออก CSV ทั้ง 4 แท็บ
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนสร้าง) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// ใบสั่ง: ledger/trips-briefs/A2.5-current.md §a2 (นิยามที่ข้อสอบตรึง) + A2.5.md ร่าง 2 §4.4 §4.5 §5 §7
// กลุ่ม: PC ตัวควบคุมบนตัวอ่านเดิม (จริงก่อนสร้าง) · Q โควตา · P กำไร · L สิทธิ์ · X CSV · N งบคิวรี · S โครง
// ผล: ✅ ผ่าน · ⏭️/❌ "ยังไม่สร้าง (not built)" = notBuilt (ไม่ใช่พัง) · ❌ พัง
// สัญญา: loadAgencyReportVM(ctx, {…, tab: "quota"|"profit"}, opts) ⇒ vm.quota / vm.profit · exportAgencyReportCsv(ctx, {unitId, tab, from?, to?, basis?, productId?, agentId?, locale?}, opts) ⇒ { ok:true, value:{ filename csv rows total truncated withCost withLedger } }
//   หัวคอลัมน์ CSV = messages/<ภาษา>/trips.json agencyReport.csv.<คอลัมน์> · ข้อความในช่อง agencyReport.csvText.<…> · ชื่อช่องทาง/กลุ่ม = report.channel / report.chgroup เดิม
// ฟิกซ์เจอร์ = โครงเดียวกับ qc-trips-a2.5a1 (ตัวอย่างใบ §5 จากทางจริง) + โควตาทุกสถานะ มี.ค. 2570 จากบริการจริง (ถือ · ขาย · ยกเลิกก่อน/หลังวันคืน · ระบบคืน · ร้านกดคืน · รอบยกเลิก · โควตา 0)
//   + หน่วย uP (แถว SQL: ต้นทุน 1/2/1,000,003 สตางค์ · การจอง 0 ที่ · รอบไม่มีที่นั่ง · ผู้ให้บริการ) + หน่วย uC (คอมฯ ค้างจ่าย 2,005 แถว)
// 🔴 ร้านชั่วคราว slug `trips-a25a2-*` · ตัวตนเอเจนซี่ `a25a2qc*` · อีเมล `trips-a25a2-*` — ลบใน finally + กวาดค้างตอนเริ่ม
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a2.5a2.mts
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes, randomUUID } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { AGENCY_BALANCE_DRIFT_SQL } from "./trips-agency-invariants.mjs";
import { PRODUCT_RACHA, TRIPS_AS_OF } from "./trips-fixture.mjs";

const LABEL = "qc-trips-a2.5a2";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
const REAL_FETCH = globalThis.fetch;
const BLOCKED: string[] = [];
globalThis.fetch = (async (input: unknown, init?: unknown): Promise<Response> => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : String((input as { url?: unknown })?.url ?? "");
  let host = ""; try { host = new URL(url).hostname; } catch { /* */ }
  if (host === "127.0.0.1" || host === "localhost" || host.endsWith(".neon.tech")) return REAL_FETCH(input as RequestInfo, init as RequestInit);
  BLOCKED.push(host.slice(0, 80));
  return new Response(JSON.stringify({ message: "blocked by qc" }), { status: 503, headers: { "content-type": "application/json" } });
}) as typeof fetch;

// ═══════════════ harness (แบบ qc-trips-a1.8a + โหมด "ยังไม่สร้าง" ทั้งกลุ่ม) ═══════════════
type Res = "PASS" | "FAIL" | "SKIP";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
const NB = "ยังไม่สร้าง (not built)";
const INFO: string[] = [];
const UNHANDLED: string[] = [];
process.on("unhandledRejection", (e) => { UNHANDLED.push(`unhandledRejection: ${e instanceof Error ? e.message : String(e)}`.slice(0, 240)); });
process.on("uncaughtException", (e) => { UNHANDLED.push(`uncaughtException: ${e instanceof Error ? e.message : String(e)}`.slice(0, 240)); });
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 280);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x)) ?? String(v)).slice(0, 360); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const nb = (cond: unknown, what: string): void => { if (!cond) throw new AssertFail(`${NB}: ${what}`); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${res !== "PASS" && why ? ` — ${why}` : ""}`);
};
const tick = () => new Promise((r) => setImmediate(r));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let INV_TIDS: string[] = [];
let invGuard = null as ((tids: string[]) => Promise<string[]>) | null; // ORACLE-EDIT 1 (มติ r1): ชนิด + ต่อตัวเฝ้าจริงที่ invGuard = ledgerViol
let GATE: string | null = null; // ≠ null ⇒ กลุ่มนี้ยังไม่สร้าง: ทุก st แดง NB โดยไม่รัน
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  if (GATE !== null) { record(id, name, "FAIL", `${NB}: ${GATE}`); return; }
  let base: Set<string> | null = null;
  if (invGuard && INV_TIDS.length) { try { base = new Set(await invGuard(INV_TIDS)); } catch { base = null; } }
  if (base?.size) INFO.push(`${id}: ค่าคงที่ผิดค้างจากข้อก่อน ${base.size} รายการ (ไม่นับในข้อนี้) ${[...base].slice(0, 3).join(" · ")}`);
  const u0 = UNHANDLED.length;
  try {
    await fn();
    await tick(); await tick();
    if (UNHANDLED.length > u0) throw new AssertFail(`มี promise ล้มที่ไม่มีใครจับระหว่างข้อนี้: ${UNHANDLED.slice(u0, u0 + 2).join(" | ")}`);
    const b0 = base, g0 = invGuard;
    if (b0 && g0) { const left = (await g0(INV_TIDS)).filter((v) => !b0.has(v)); if (left.length) throw new AssertFail(`ข้อนี้ทิ้งค่าคงที่ผิดไว้: ${fmt(left.slice(0, 4))}`); }
    record(id, name, "PASS", "");
  } catch (e) { record(id, name, "FAIL", e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`); }
};
/** กลุ่ม: need() คืนข้อความ = ยังไม่สร้าง ⇒ ทุกข้อในกลุ่มแดง NB (ไม่รันตัวข้อ) */
const group = async (g: string, title: string, need: () => Promise<string | null> | string | null, body: () => Promise<void>) => {
  console.log(`\n── ${g}: ${title} ──`);
  let miss: string | null = null;
  try { miss = await need(); } catch (e) { miss = errMsg(e); }
  GATE = miss;
  try { await body(); } catch (e) { if (GATE === null) record(`${g}-X`, "กลุ่มล้มกลางทาง", "FAIL", errMsg(e)); }
  GATE = null;
};
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `a25a2qc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-a25a2-";
const EMAIL_PREFIX = "trips-a25a2-";
const IDN_MARK = "a25a2qc";
const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
const key = (p = "k") => `qcA25a2${p}${hex(6)}`;
const num = (v: unknown) => (typeof v === "bigint" ? Number(v) : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : v);
const N = (v: unknown) => Number(num(v));
const mulDivHalfUp = (a: number, b: number, c: number) => { const n = BigInt(a) * BigInt(b); const d = BigInt(c); const q0 = n / d, r0 = n % d; return Number(r0 * BigInt(2) >= d ? q0 + BigInt(1) : q0); };
const vatIn = (gross: number) => mulDivHalfUp(gross, 7, 107);

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 30 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => {
  for (let i = 0; ; i++) {
    try { return (await pool.query<T>(sql, params)).rows; } catch (e) { if (i < 2 && /ECONNRESET|terminat|Connection terminated/i.test(errMsg(e))) { await sleep(1500); continue; } throw e; }
  }
};
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string, fresh = false) => { if (fresh || !colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [t])); return colCache.get(t) ?? []; };
const hasCol = async (t: string, c: string, fresh = false) => (await cols(t, fresh)).some((x) => x.column_name === c);
const hasTable = async (t: string) => (await cols(t, true)).length > 0;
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
async function pgTx<T>(f: (c: pg.PoolClient) => Promise<T>, commit = false): Promise<T> {
  const c = await pool.connect();
  try { await c.query("BEGIN"); const r = await f(c); await c.query(commit ? "COMMIT" : "ROLLBACK"); return r; }
  catch (e) { try { await c.query("ROLLBACK"); } catch { /* */ } throw e; } finally { c.release(); }
}
/** คำสั่งทีละตัวใน tx เดียว (savepoint) → "<code>:<constraint>" ("" = ผ่าน) · ROLLBACK ทั้งหมด */
async function codesC(steps: (string | [string, unknown[]])[]): Promise<string[]> {
  return pgTx(async (c) => {
    const out: string[] = [];
    for (const s of steps) {
      await c.query("SAVEPOINT s");
      try { if (typeof s === "string") await c.query(s); else await c.query(s[0], s[1]); out.push(""); await c.query("RELEASE SAVEPOINT s"); }
      catch (e) { out.push(`${pgCode(e) || errMsg(e)}:${String(R(e).constraint ?? "")}`); await c.query("ROLLBACK TO SAVEPOINT s"); }
    }
    return out;
  });
}
let TENANT_TABLES: string[] = [];
async function loadTenantTables() {
  TENANT_TABLES = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE' ORDER BY c.table_name`)).map((r) => r.t);
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  await loadTenantTables();
  try { await pgTx(async (c) => { await c.query(`SET LOCAL shark.ledger_purge = 'on'`); await c.query(`DELETE FROM "AgentLedgerEntry" WHERE "tenantId" = ANY($1::text[]) OR "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); }, true); } catch (e) { console.log(`  ⚠️ ลบสมุดทดสอบ: ${errMsg(e)}`); }
  try { await pool.query(`DELETE FROM "AgentBalance" WHERE "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); } catch { /* */ }
  try { for (const t of tids) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`trips:%:${t}:%`]); } catch { /* ถัง */ }
  let pending = TENANT_TABLES.filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } } try { await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); } catch (e) { console.log(`  ⚠️ ลบผู้ใช้: ${errMsg(e)}`); } }
  try { await pool.query(`DELETE FROM "AgentUser" WHERE "identityId" IN (SELECT id FROM "AgentIdentity" WHERE "displayName" LIKE $1)`, [`${IDN_MARK}%`]); } catch { /* */ }
  try { await pool.query(`DELETE FROM "AgentIdentity" WHERE "displayName" LIKE $1`, [`${IDN_MARK}%`]); } catch (e) { console.log(`  ⚠️ ลบตัวตนเอเจนซี่: ${errMsg(e)}`); }
}
/** ORACLE-EDIT 1: ค่าคงที่สมุด (หัวสมุด = Σ แถว · แถวข้ามร้าน) แบบเดียวกับ qc-trips-a1.8a — ทุกข้อห้ามทิ้งค่าผิดใหม่ไว้ */
async function ledgerViol(tids: string[]): Promise<string[]> {
  const out = ((await pool.query(AGENCY_BALANCE_DRIFT_SQL, [tids])).rows as Rec[]).map((r) => `${String(r.rule)} ${String(r.agentAccountId)} b${String(r.balanceSatang)} Σ${String(r.ledgerSatang)}`);
  for (const r of await q<{ id: string }>(`SELECT e.id FROM "AgentLedgerEntry" e JOIN "AgentAccount" a ON a.id = e."agentAccountId" WHERE (a."tenantId" = ANY($1::text[]) OR e."tenantId" = ANY($1::text[])) AND a."tenantId" <> e."tenantId"`, [tids])) out.push(`L11a ${r.id}`);
  return out;
}
invGuard = ledgerViol;
const ADULT = PRODUCT_RACHA.adultSatang, PARK = PRODUCT_RACHA.parkAdultSatang;
const NOW = new Date(TRIPS_AS_OF);
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
/** ตัวดักคิวรีของพูลแอป (นับคิวรีจริงต่อการโหลด · N-1) */
const appPool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 12 });
appPool.on("error", () => undefined);
const QLOG: string[] = []; let QLOGGING = false;
/** แทรกงานก่อนคิวรีแรกที่ตรง (จำลองการแข่งกัน · Q-8) */
let HOLDQ: { re: RegExp; run: () => Promise<void> } | null = null;
/** ทำให้คิวรีที่ตรงล้ม (audit เขียนไม่ได้ · X-9) */
let FAILQ: RegExp | null = null;
appPool.on("connect", (client: pg.PoolClient) => {
  const cl = client as unknown as Rec; const orig = (cl.query as AnyFn).bind(client);
  cl.query = (...a: unknown[]) => { if (QLOGGING) { const x = a[0]; QLOG.push(typeof x === "string" ? x : String(R(x).text ?? "")); }
    const hq = HOLDQ; const x0 = a[0]; const tx = typeof x0 === "string" ? x0 : String(R(x0).text ?? "");
    if (FAILQ?.test(tx)) { const cb = a[a.length - 1]; const err = new Error("qc: forced query failure"); if (typeof cb === "function") { process.nextTick(() => (cb as AnyFn)(err)); return undefined; } return Promise.reject(err); }
    if (hq && hq.re.test(tx)) { HOLDQ = null; if (typeof a[a.length - 1] === "function") { void hq.run().then(() => orig(...a)); return undefined; } return hq.run().then(() => orig(...a)); }
    return orig(...a); };
});
{
  const g = globalThis as unknown as { prisma?: unknown };
  if (!g.prisma) {
    const PCm = (await import("@prisma/client")) as unknown as Rec, AD = (await import("@prisma/adapter-pg")) as unknown as Rec;
    g.prisma = new (PCm.PrismaClient as new (o: unknown) => unknown)({ adapter: new (AD.PrismaPg as new (p: unknown) => Rec)(appPool), transactionOptions: { timeout: 30_000, maxWait: 10_000 } });
  }
}

const tenantIds: string[] = [];
let exitCode = 1;
try {
  const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
  if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
  await cleanupUsers();

  const TRI = await tryImport("@/lib/modules/trips"), AGI = await tryImport("@/lib/modules/agency"), SETI = await tryImport("@/lib/core/settings"), DBI = await tryImport("@/lib/core/db");
  const PUBI = await tryImport("@/lib/platform/trips-public"), LKM = await tryImport("@/lib/modules/agency/links"), CLOSE = await tryImport("@/lib/modules/trips/close"), OPS = await tryImport("@/lib/modules/trips/ops"), JOBS = await tryImport("@/lib/modules/trips/jobs");
  const PRD_READ = await tryImport("@/lib/modules/trips/agency-portal-read"), QUO = await tryImport("@/lib/modules/trips/quota"), REP = await tryImport("@/lib/modules/trips/reports"), AMS = await tryImport("@/lib/modules/agency/agent-money-statement"), COST = await tryImport("@/lib/modules/trips/costs");
  const ALLM = [TRI, AGI, LKM, CLOSE, OPS, JOBS, PRD_READ, QUO, REP, AMS, COST];
  const T = (n: string): AnyFn => { for (const m of ALLM) { const f = m.mod?.[n]; if (typeof f === "function") return f as AnyFn; } throw new AssertFail(`ไม่มีบริการเดิม ${n} (${TRI.err.slice(0, 80)})`); };
  const S = (n: string): AnyFn => { const f = SETI.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`settings ไม่มี ${n}`); return f as AnyFn; };
  const SVCF = "src/lib/modules/trips/agency-report.ts";
  const SVC = existsSync(join(ROOT, SVCF)) ? await tryImport("@/lib/modules/trips/agency-report") : { mod: null, err: "ไม่มีไฟล์" };
  /** บริการของรอบนี้ — ไม่มี ⇒ ยังไม่สร้าง */
  const svc = (): AnyFn => { const f = SVC.mod?.loadAgencyReportVM; nb(typeof f === "function", `ไม่มี loadAgencyReportVM ใน ${SVCF} (${SVC.err.slice(0, 120)})`); return f as AnyFn; };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => {
    try { const r = await f(...a); return Array.isArray(r) ? { ok: true, value: r } : asRec(r) ?? { ok: "NONE", raw: r }; }
    catch (e) { const x = R(e); return /Abort$/.test(String(x.name ?? "")) ? { ok: false, code: x.code, details: x.details, thrown: true } : { ok: "THROW", e: errMsg(e), pg: pgCode(e) }; }
  };
  const inTx = async (tenantId: string, unitId: string, body: (tx: unknown) => Promise<unknown>): Promise<Rec> => {
    const db = R((DBI.mod?.tenantDb as AnyFn)({ tenantId, unitId })); const tr = db.$transaction as (f: (tx: unknown) => Promise<unknown>, o?: Rec) => Promise<unknown>;
    return call(async () => { const r = await tr.call(db, body, { timeout: 90_000, maxWait: 90_000 }); const rr = asRec(r); return rr && "ok" in rr ? rr : { ok: true, value: r }; });
  };
  const V = (r: Rec, what: string): Rec => { ok(r.ok === true, `${what}: ${fmt(r)}`); return R(r.value ?? r); };

  // ═══════════════ ฟิกซ์เจอร์ ═══════════════
  // uA หน่วยหลัก (จด VAT · 13 การจอง ธ.ค. + ชุดขอบ ม.ค. 2570) · uA2 หน่วยที่สองของบัญชีเดียวกัน · uN ไม่จด VAT (คอมฯ มี VAT) · uR ชุดใหญ่ SQL · uZ เขตเวลา Auckland · uB ร้านอื่น
  const tA = rid("ta"), tB = rid("tb");
  const uA = rid("ua"), uA2 = rid("ua2"), uN = rid("un"), uR = rid("ur"), uZ = rid("uz"), uB = rid("ub"), uP = rid("up"), uC = rid("uc");
  const UT: Record<string, string> = { [uA]: tA, [uA2]: tA, [uN]: tA, [uR]: tA, [uZ]: tA, [uP]: tA, [uC]: tA, [uB]: tB };
  const USR: Record<string, string> = {}, ACC: Record<string, string> = {}, CODE: Record<string, string> = {}, TIER: Record<string, string> = {};
  type Prod = { id: string; opt: string; unit: string; adult: string };
  const PRD: Record<string, Prod> = {};
  type D = { id: string; unit: string; prod: string; startsAt: Date; endsAt: Date };
  const B: Record<string, string> = {}; const DEP: Record<string, D> = {};
  let setupErr = "", phoneN = 0, ipN = 0, seq = 0;
  const mkUser = async (tenant: string, k: string, role: string, perms: Rec = {}, unitAccess: string[] = ["*"]) => {
    const u = rid(`u${k}`);
    await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${k}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${k}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    USR[k] = u;
  };
  const mkProd = async (k: string, unitId: string) => {
    const tenantId = UT[unitId]!, id = rid(`p${k}`), opt = rid(`o${k}`);
    await insertRow("TripProduct", { id, tenantId, unitId, slug: `a25a2qc-${k}-${STAMP}`.toLowerCase(), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทดสอบ ${k}`, en: `Test ${k}` }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z"), updatedAt: new Date() });
    await insertRow("TripOption", { id: opt, tenantId, unitId, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม", en: "Join-in" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    const adult = await insertRow("TripPaxType", { id: rid("pt"), tenantId, unitId, productId: id, code: "ADULT", label: JSON.stringify({ th: "ADULT", en: "ADULT" }), countsCapacity: true, active: true, sortOrder: 0, updatedAt: new Date() });
    await insertRow("TripExtra", { id: rid("xp"), tenantId, unitId, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: PARK, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), active: true, sortOrder: 0, updatedAt: new Date() });
    await insertRow("TripPrice", { id: rid("pr"), tenantId, unitId, productId: id, optionId: null, paxTypeId: adult, cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: ADULT, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PRD[k] = { id, opt, unit: unitId, adult };
  };
  const setV = async (tenant: string, changes: Rec[]) => { const r = R(await S("setSettings")({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: USR[tenant === tA ? "oa" : "ob"] }, { tenantId: tenant }, changes, { ackLegalWarn: true })); ok(r.ok === true, `setSettings: ${fmt(r)}`); };
  const uSet = (u: string, k: string, value: unknown): Rec => ({ key: k, scope: "UNIT", scopeId: u, value });
  const aSet = (k0: string, k: string, value: unknown): Rec => ({ key: k, scope: "AGENT", scopeId: ACC[k0], value });
  const mkAcc = async (k: string, tenant: string, unitIds: string[], o: { vat?: boolean; name?: string; bp?: number } = {}) => {
    const identityId = rid(`i${k}`); const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
    await insertRow("AgentIdentity", { id: identityId, displayName: `${IDN_MARK} ${k} ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE", updatedAt: new Date() });
    const id = rid(`acc${k}`); const code = `${k}${hex(2)}`.toUpperCase();
    await insertRow("AgentAccount", { id, tenantId: tenant, identityId, kind: "AGENT", code, status: "ACTIVE", tierId: TIER[tenant] ?? null, partyId: rid("party"), unitIds, legalName: o.name ?? `บริษัททดสอบ ${k}`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: o.vat ?? false, taxIdLast4: "9917", bankLast4: "8826", licenceNo: "LIC-ลับ-9917", contact: { phone: "0899990001", email: "secret-contact@qc.invalid" }, approvedAt: new Date(), updatedAt: new Date() });
    await insertRow("AgentBalance", { agentAccountId: id, tenantId: tenant, updatedAt: new Date() });
    if (o.bp) {
      const card = await insertRow("AgentRateCard", { id: rid("card"), tenantId: tenant, ownerKind: "AGENT", tierId: null, agentAccountId: id, name: `qc ${k}`, status: "ACTIVE", validFrom: "2026-01-01", validTo: null, version: 1, priority: 0, updatedAt: new Date() });
      for (const p of Object.values(PRD).filter((x) => unitIds.includes(x.unit))) await insertRow("AgentRate", { id: rid("rate"), tenantId: tenant, rateCardId: card, productKind: "TRIP", productId: p.id, optionId: null, paxTypeId: null, cabinTypeId: null, currency: "THB", priority: 0, active: true, mode: "COMMISSION_PCT", valueBp: o.bp, valueMinor: null, updatedAt: new Date() });
    }
    ACC[k] = id; CODE[k] = code;
  };
  const mkDep = async (tag: string, k: string, date: string, o: { startsAt?: Date } = {}): Promise<D> => {
    const p = PRD[k]!; const n = seq++; const startsAt = o.startsAt ?? new Date(BKK(date, "08:00").getTime() + n * MIN); const endsAt = new Date(startsAt.getTime() + 8 * HOUR); const id = rid("d");
    await insertRow("TripDeparture", { id, tenantId: UT[p.unit], unitId: p.unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate: date, startsAt, endsAt, status: "OPEN", capacity: 60, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    DEP[tag] = { id, unit: p.unit, prod: k, startsAt, endsAt }; return DEP[tag]!;
  };
  const bk = async (id: string) => (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};
  const comm = async (id: string) => (await q<Rec>(`SELECT * FROM "AgentCommission" WHERE "bookingId" = $1`, [id]))[0] ?? {};
  const payableOf = async (id: string) => N(R(R((await bk(id)).policySnapshot).totals).payableSatang ?? NaN);
  const staff = (unit: string, now = NOW): Rec => ({ tenantId: UT[unit], unitId: unit, channel: "COUNTER", actor: { kind: "STAFF", userId: USR[UT[unit] === tA ? "oa" : "ob"] }, now, locale: "th" });
  const pub = (ckey: string, unit: string, now = NOW): Rec => ({ tenantId: UT[unit], unitId: unit, channel: "WEB", actor: { kind: "PUBLIC", clientKey: ckey }, now, locale: "th" });
  const freshPhone = () => { phoneN++; return `06${String(Number.parseInt(hex(2), 16) % 10_000).padStart(4, "0")}${String(phoneN).padStart(4, "0")}`; };
  const ck = () => { ipN++; return String((PUBI.mod?.bookClientKey as AnyFn)(`100.73.${(ipN >> 8) & 255}.${ipN & 255}`)); };
  const lineOf = (d: D, pax: number): Rec => { const p = PRD[d.prod]!; return { productKind: "TRIP", unitId: p.unit, productId: p.id, slotId: d.id, optionId: p.opt, pax: [{ paxTypeId: p.adult, qty: pax }], extras: [] }; };
  const GUEST = "คุณลับมาก ห้ามรั่ว";
  const pay = async (id: string, amount: number) => { const b = await bk(id); V(await call(T("recordTripPayment"), staff(String(b.unitId), new Date(NOW.getTime() + MIN)), { bookingId: id, amountSatang: amount, tender: "PROMPTPAY", reference: `QCA25${hex(3)}`, idempotencyKey: key("pay") }), `รับเงิน ${amount}`); };
  /** ขายหน้าร้าน (จ่ายครบ) · channel ≠ COUNTER ตั้งด้วย SQL */
  const direct = async (tag: string, d: D, pax: number, channel = "COUNTER") => {
    const lines = [lineOf(d, pax)]; const qt = V(await call(T("quoteTrips"), staff(d.unit), { lines }), "quoteTrips");
    const r = await call(T("bookTripsNow"), staff(d.unit), { quote: { lines }, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("sb"), booker: { name: GUEST, phone: freshPhone() }, pay: { method: "PAY_LATER" } });
    ok(r.ok === true, `bookTripsNow: ${fmt(r)}`); const id = String(asArr(r.value)[0]?.bookingId ?? ""); await pay(id, await payableOf(id));
    if (channel !== "COUNTER") await q(`UPDATE "TripBooking" SET channel = $2 WHERE id = $1`, [id, channel]); B[tag] = id; return id;
  };
  /** เอเจนซี่เครดิตยืนยัน (prepareAgencyConfirm/confirmAgencyHoldInTx) · allot = จำนวนที่จากโควตา (แถวถือเป็น SQL แบบ a1.8a) */
  const agency = async (tag: string, k: string, d: D, pax: number, allot = 0) => {
    const acc = ACC[k]!, h = rid("h"), tenantId = UT[d.unit]!;
    const al = allot ? (await q<Rec>(`SELECT id FROM "AgentAllotment" WHERE "agentAccountId" = $1 AND "slotId" = $2`, [acc, d.id]))[0] : null; if (allot) ok(al, `ไม่มีโควตา ${tag}`);
    await insertRow("TripHold", { id: h, tenantId, unitId: d.unit, departureId: d.id, bookingId: null, channel: "AGENT_PORTAL", agentAccountId: acc, allotmentId: al ? al.id : null, qtyPublic: pax - allot, qtyAllot: allot, unitIds: [], purpose: "AGENT_HOLD", capKeyHash: hex(32), requestHash: hex(32), idempotencyKey: `ag:${acc}:qc${hex(6)}`, status: "ACTIVE", expiresAt: new Date(NOW.getTime() + 2 * HOUR), updatedAt: new Date() });
    await q(`UPDATE "TripDeparture" SET held = held + $2, reserved = reserved - $3 WHERE id = $1`, [d.id, pax, allot]); if (al) await q(`UPDATE "AgentAllotment" SET held = held + $2 WHERE id = $1`, [al.id, allot]);
    const ctx = { tenantId, unitId: d.unit, channel: "AGENT_PORTAL", actor: { kind: "AGENT", agentAccountId: acc, agentUserId: "agu_qc_a25" }, now: NOW, locale: "th" };
    const inp = (remit: number) => ({ holdId: h, pax: [{ paxTypeId: PRD[d.prod]!.adult, qty: pax }], booker: { name: GUEST, phone: "+66812345678" }, agentRef: `R-${tag}`, expectedRemitSatang: remit, idempotencyKey: key("cf") });
    const r0 = await call(T("prepareAgencyConfirm"), ctx, inp(0)); const remit = N(R(r0.details).remitSatang); ok(remit > 0, `ยอดส่ง ${tag}: ${fmt(r0)}`);
    const p = V(await call(T("prepareAgencyConfirm"), ctx, inp(remit)), "prepare");
    const v = V(await inTx(tenantId, d.unit, (tx) => T("confirmAgencyHoldInTx")(tx, p) as Promise<unknown>), `confirm ${tag}`); B[tag] = String(v.bookingId); return B[tag]!;
  };
  const LINK: Record<string, string> = {};
  /** ลิงก์ขาย (PUBLIC) · paid = "full" | จำนวน | 0 */
  const viaLink = async (tag: string, k: string, d: D, pax: number, paid: number | "full") => {
    const tenantId = UT[d.unit]!;
    if (!LINK[k]) { const l = V(await call(T("createAgentLink"), { tenantId, actorUserId: USR.oa }, { agentAccountId: ACC[k], showBrand: true, idempotencyKey: key("lk") }, { now: NOW }), "createAgentLink"); LINK[k] = String(R(l.link ?? l).id); }
    const ckey = ck(), lines = [lineOf(d, pax)], quote = { lines, attribution: { linkId: LINK[k] } }; const qt = V(await call(T("quoteTrips"), pub(ckey, d.unit), quote), "quote PUBLIC"); const basketToken = randomBytes(24).toString("base64url");
    const h = V(await call(T("holdTrips"), pub(ckey, d.unit), { quote, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("bh"), basketToken }), "hold PUBLIC");
    const c = await call(T("confirmTrips"), pub(ckey, d.unit, new Date(NOW.getTime() + 10_000)), { holdIds: h.holdIds, basketId: h.basketId, basketToken, quote: { lines }, quoteId: qt.quoteId, idempotencyKey: key("bc"), booker: { name: GUEST, phone: freshPhone() }, pay: { method: "PAY_NOW" } });
    ok(c.ok === true, `confirmTrips ${tag}: ${fmt(c)}`); const id = String(asArr(c.value)[0]?.bookingId ?? ""); B[tag] = id; if (paid === "full") await pay(id, await payableOf(id)); else if (paid > 0) await pay(id, paid); return id;
  };
  const allotSet = async (k: string, d: D, qty: number, releaseAt: Date) => V(await inTx(UT[d.unit]!, d.unit, (tx) => T("setAllotmentInTx")(tx, staff(d.unit), { departureId: d.id, agentAccountId: ACC[k], qty, expectedQty: null, releaseAt: releaseAt.toISOString() }) as Promise<unknown>), `โควตา ${k}`);
  const checkin = async (tag: string, d: D, pax: number) => {
    const id = B[tag]!; const epoch = N((await bk(id)).checkinEpoch) || 0; const now = new Date(d.startsAt.getTime() + 30 * MIN);
    V(await call(T("recordCheckinEvents"), staff(d.unit, now), { departureId: d.id, events: [{ bookingId: id, kind: "CHECKIN", paxCount: pax, deviceId: "qcdev1", epoch, eventKey: `ck:qcdev1:${randomUUID()}` }] }), `เช็กอิน ${tag}`); eq(N((await bk(id)).checkedInPax), pax, `เช็กอิน ${tag}`);
  };
  const close = async (d: D) => {
    const now = new Date(d.endsAt.getTime() + HOUR), c = { tenantId: UT[d.unit], actorUserId: USR.oa }; const pv = V(await call(T("previewTripClose"), c, { unitId: d.unit, departureId: d.id }, { now }), "ตัวอย่างปิด");
    V(await call(T("closeTrip"), c, { unitId: d.unit, departureId: d.id, planHash: pv.planHash, idempotencyKey: key("cl"), confirmNoShow: true }, { now }), "ปิดทริป"); return now;
  };
  const agencyCancel = async (tag: string, now: Date) => {
    const id = B[tag]!, b = await bk(id), ctx = staff(String(b.unitId), now), base = { bookingId: id, reasonKind: "CUSTOMER", reason: "ลูกค้ายกเลิก ทดสอบ" };
    const qq = V(await call(T("cancelAgencyBooking"), ctx, { ...base, mode: "QUOTE" }), "QUOTE"); eq(N(qq.refundBp), 5_000, `${tag} คืน 50%`);
    V(await call(T("cancelAgencyBooking"), ctx, { ...base, mode: "EXECUTE", expectedVersion: N(b.version), idempotencyKey: key("acx"), expectedCancellationSatang: N(qq.cancellationSatang) }), "EXECUTE");
  };
  /** ยกเลิกการจองเอเจนซี่โดยไม่ตรึงอัตราคืน */
  const cancelAny = async (tag: string, now: Date) => { const id = B[tag]!, b = await bk(id), ctx = staff(String(b.unitId), now), base = { bookingId: id, reasonKind: "CUSTOMER", reason: "ลูกค้ายกเลิก ทดสอบ" }; const qq = V(await call(T("cancelAgencyBooking"), ctx, { ...base, mode: "QUOTE" }), "QUOTE"); V(await call(T("cancelAgencyBooking"), ctx, { ...base, mode: "EXECUTE", expectedVersion: N(b.version), idempotencyKey: key("acx"), expectedCancellationSatang: N(qq.cancellationSatang) }), "EXECUTE"); };
  const refundReq = async (tag: string, now: Date) => { const b = await bk(B[tag]!); const v = V(await call(T("requestTripRefund"), staff(String(b.unitId), now), { bookingId: b.id, expectedVersion: N(b.version), reasonKind: "CUSTOMER", choice: "MONEY", reason: "ลูกค้าขอยกเลิก", idempotencyKey: key("rq") }), "ยื่นคืนเงิน"); return { id: String(v.requestId), unit: String(b.unitId) }; };
  const refundDone = async (r: { id: string; unit: string }, now: Date) => { V(await call(T("decideTripRefund"), staff(r.unit, now), { requestId: r.id, decision: "APPROVE", idempotencyKey: key("rd") }), "อนุมัติคืน"); V(await call(T("executeTripRefund"), staff(r.unit, now), { requestId: r.id, idempotencyKey: key("rx") }), "โอนคืน"); };
  const shopCancel = async (d: D, confirm: number) => V(await call(T("cancelDepartureWithBookings"), { tenantId: UT[d.unit], actorUserId: USR.oa }, { unitId: d.unit, departureId: d.id, expectedVersion: N((await q<Rec>(`SELECT version FROM "TripDeparture" WHERE id = $1`, [d.id]))[0]?.version), kind: "EXTERNAL", reason: "คลื่นลมแรง ทดสอบ", confirmBookings: confirm, idempotencyKey: key("cd") }, { now: NOW }), "ร้านยกเลิกรอบ");
  const costs = async (d: D, amounts: number[]) => { const c = { tenantId: UT[d.unit], actorUserId: USR.oa }; const vm = V(await call(T("loadDepartureCostsVM"), c, { unitId: d.unit, departureId: d.id }, { now: NOW }), "อ่านต้นทุน"); V(await call(T("saveDepartureCosts"), c, { unitId: d.unit, departureId: d.id, expectedToken: R(R(vm.vm).costs).token, rows: amounts.map((a, i) => ({ kind: ["BOAT", "GUIDE", "OTHER"][i % 3], amountSatang: a, note: null })) }, { now: NOW }), "บันทึกต้นทุน"); };
  /** แถวการจอง SQL (ชุดใหญ่/ขอบเขตเวลา) */
  type Raw = { status: string; channel: string; agent?: string | null; link?: string | null; pax: number; gross: number; pt: number; vat: number; C: number; paid?: number; createdAt: Date };
  const raws = async (unit: string, d: D, xs: Raw[]) => {
    const p = PRD[d.prod]!;
    for (const x of xs) {
      const id = rid("rb");
      await insertRow("TripBooking", { id, tenantId: UT[unit], unitId: unit, code: `TR-A25-${hex(5)}`.toUpperCase(), publicTokenHash: hex(32), status: x.status, productId: p.id, departureId: d.id, travelDate: d.startsAt, channel: x.channel, agentAccountId: x.agent ?? null, linkId: x.link ?? null, collectMode: x.agent ? "AGENT" : "SHOP", payMethod: x.agent ? "CREDIT" : "PAY_NOW", contactRoute: "DIRECT", currency: "THB",
        grossSatang: x.gross, discountSatang: 0, agentDiscountSatang: 0, passThroughSatang: x.pt, vatSatang: x.vat, commissionSatang: x.C, commissionVatSatang: 0, whtSatang: 0, netToShopSatang: x.gross - x.C, paidSatang: x.paid ?? 0, refundedSatang: 0, accountingState: "NONE",
        policySnapshot: { totals: { payableSatang: x.gross, passThroughSatang: x.pt }, tax: { vatRegistered: true, pricesIncludeVat: true }, commission: { commissionSatang: x.C } }, createdAt: x.createdAt, updatedAt: new Date() });
      if (x.pax > 0) await insertRow("TripBookingItem", { id: rid("ri"), tenantId: UT[unit], unitId: unit, bookingId: id, departureId: d.id, kind: "SEAT", paxTypeId: p.adult, qty: x.pax, active: true, description: "{}", currency: "THB", taxKind: "VAT7", updatedAt: new Date() });
    }
  };
  /** ชุดใหญ่กำหนดผลได้ (ตัวสุ่มเมล็ดคงที่) */
  const gen = (n: number, seed: number, at: (i: number) => Date): Raw[] => {
    let s = seed; const rnd = (m: number) => { s = (s * 1_103_515_245 + 12_345) % 2_147_483_648; return s % m; };
    const AGS = ["RX", "RY", "RI"]; const CH = ["WEB", "LIFF", "COUNTER", "POS", "OTA", "API"];
    return Array.from({ length: n }, (_, i) => {
      const kind = rnd(10), pax = 1 + rnd(7), nonPt = pax * (100_001 + rnd(299_999)), pt = pax * 60_000, st = ["CONFIRMED", "TRAVELLED", "PAID", "NO_SHOW", "CANCELLED"][rnd(5)]!; const createdAt = at(i);
      const base = { pax, gross: nonPt + pt, pt, vat: vatIn(nonPt), createdAt };
      if (kind < 5) return { ...base, status: st, channel: ["AGENT_PORTAL", "AGENT_API"][rnd(2)]!, agent: ACC[AGS[rnd(3)]!], C: mulDivHalfUp(nonPt, 1 + rnd(20), 100) };
      if (kind < 7) return { ...base, status: st, channel: "WEB", link: LINK.RL, C: mulDivHalfUp(nonPt, 10, 100), paid: nonPt + pt };
      return { ...base, status: st, channel: CH[rnd(6)]!, C: 0, paid: nonPt + pt };
    });
  };
  const RAW: Record<string, Raw[]> = {};

  try {
    await loadTenantTables();
    for (const [t, k] of [[tA, "a"], [tB, "b"]] as const) { await insertRow("Tenant", { id: t, name: `ทดสอบ A2.5a2 ${k}`, slug: `${SLUG}${STAMP}-${k}`, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(t); }
    for (const u of Object.keys(UT)) await insertRow("BusinessUnit", { id: u, tenantId: UT[u], type: "TRIPS", status: "ACTIVE", name: `หน่วย ${u.slice(-5)}`, slug: `${SLUG}${u.slice(-8)}-${STAMP}`, settings: JSON.stringify({ timezone: u === uZ ? "Pacific/Auckland" : "Asia/Bangkok" }), updatedAt: new Date() });
    await mkUser(tA, "oa", "OWNER"); await mkUser(tB, "ob", "OWNER"); await mkUser(tA, "mg", "MANAGER", {}, [uA]); const RPT = { "trips.departure.view": true, "trips.report.view": true, "agency.account.view": true };
    await mkUser(tA, "rep", "STAFF", RPT); await mkUser(tA, "repc", "STAFF", { ...RPT, "trips.cost.view": true }); await mkUser(tA, "repl", "STAFF", { ...RPT, "agency.ledger.view": true }, [uA]);
    await mkUser(tA, "noag", "STAFF", { "trips.departure.view": true, "trips.report.view": true, "trips.cost.view": true }); await mkUser(tA, "norep", "STAFF", { "trips.departure.view": true, "agency.*": true }); await mkUser(tA, "star", "STAFF", { "trips.*": true, "agency.account.view": true }); await mkUser(tA, "repq", "STAFF", { ...RPT, "agency.quota.view": true }); await mkUser(tA, "xp", "MANAGER", {}, [uA]); await mkUser(tA, "u2", "STAFF", { ...RPT, "agency.ledger.view": true }, [uA2]);
    for (const t of [tA, tB]) await insertRow("PaymentProfile", { id: rid("pp"), tenantId: t, promptpayId: "0812345678", displayName: `ร้าน A25 ${STAMP}`, updatedAt: new Date() });
    for (const u of Object.keys(UT)) {
      const park = R(R(await S("resolveSetting")({ tenantId: UT[u] }, "trips.parkFee.table", { unitId: u })).value);
      await setV(UT[u]!, [uSet(u, "trips.tax.vatRegistered", { registered: u !== uN, thresholdSatang: 180_000_000, warnAtPct: 90 }), uSet(u, "trips.parkFee.table", { ...park, shopRates: [{ label: "เกาะราชา", adultSatang: PARK, childSatang: 30_000, diverSatang: null, effectiveFrom: "2026-11-01" }] }), uSet(u, "trips.public.bookingEnabled", true), uSet(u, "trips.pay.depositPct", 100), uSet(u, "trips.ops.autoCloseHoursAfterEnd", null), uSet(u, "trips.ops.noShowFixHours", 48)]);
    }
    for (const [k, u] of [["A", uA], ["A9", uA], ["A2", uA2], ["N", uN], ["R", uR], ["Z", uZ], ["P", uP], ["PS", uP], ["C", uC], ["QP", uA], ["B", uB]] as const) await mkProd(k, u);
    for (const [t, own] of [[tA, "oa"], [tB, "ob"]] as const) { const r = V(await call(T("ensureAgentTiers"), { tenantId: t, actorUserId: USR[own] }), "ensureAgentTiers"); TIER[t] = String(asArr(r.tiers).find((x) => x.code === "B")?.id ?? ""); }
    await mkAcc("PTD", tA, [uA]); await mkAcc("BPT", tA, [uA, uA2], { bp: 1_000 }); await mkAcc("KTH", tA, [uA, uA2], { bp: 1_000 }); await mkAcc("LNC", tA, [uA], { bp: 1_000, vat: true }); await mkAcc("IDL", tA, [uA]); await mkAcc("PNW", tA, [uA2]); await mkAcc("AV", tA, [uN], { vat: true, bp: 1_000 });
    await mkAcc("RX", tA, [uR]); await mkAcc("RY", tA, [uR]); await mkAcc("RI", tA, [uR], { name: `=HYPERLINK("http://x.invalid","คลิก")` }); await mkAcc("RL", tA, [uR]); await mkAcc("ZB", tB, [uB]); await mkAcc("CA", tA, [uC]); await mkAcc("CB", tA, [uC], { name: `+CB, "ทัวร์"` });
    const credit = (k: string) => [aSet(k, "agency.money.paymentMethod", "CREDIT"), aSet(k, "agency.money.creditLimit", 2_000_000_000), aSet(k, "agency.money.overLimitAction", "BLOCK_NEW"), aSet(k, "agency.money.statementCycle", "SEMI_MONTHLY_1_16")];
    await setV(tA, [...["PTD", "BPT", "AV"].flatMap(credit), aSet("AV", "agency.comm.clawbackOnCancel", false), aSet("AV", "agency.comm.vatMode", "EXCLUSIVE"), aSet("LNC", "agency.comm.clawbackOnCancel", false), aSet("LNC", "agency.comm.vatMode", "EXCLUSIVE")]); await setV(tA, [aSet("PNW", "agency.money.paymentMethod", "PAY_NOW")]); await setV(tB, credit("ZB"));
    await call(T("installAgencyPricingPort"));

    // ── ตัวอย่างใบ §5 (หน่วย uA) ──
    const d1 = await mkDep("D1", "A", "2026-12-03"), d2 = await mkDep("D2", "A", "2026-12-10"), d3 = await mkDep("D3", "A", "2026-12-24"), d4 = await mkDep("D4", "A", "2026-12-20");
    await allotSet("PTD", d1, 6, BKK("2026-12-01", "08:00")); await allotSet("BPT", d1, 5, BKK("2026-12-01", "08:00")); await allotSet("PTD", d2, 12, BKK("2026-12-08", "08:00")); await allotSet("PTD", d3, 6, BKK("2026-12-22", "08:00"));
    await direct("B01", d1, 4, "WEB"); await direct("B02", d1, 2); await agency("B03", "PTD", d1, 6, 6); await agency("B04", "BPT", d1, 3, 3); await viaLink("B05", "KTH", d1, 1, 175_000);
    await viaLink("B06", "KTH", d2, 2, "full"); await agency("B07", "PTD", d2, 8, 8); await direct("B08", d2, 3, "LIFF"); await agency("B09", "PTD", d2, 2, 2); await agency("B10", "BPT", d2, 2);
    await agency("B11", "PTD", d3, 4, 4); await viaLink("B12", "KTH", d3, 2, "full"); await agency("B13", "BPT", d4, 2);
    await costs(d1, [2_000_000, 150_000]); await costs(d2, [1_800_050]); await costs(d4, [120_000]);
    await agencyCancel("B09", BKK("2026-11-24", "10:00")); await shopCancel(d4, 1);
    for (const [t, n] of [["B01", 4], ["B02", 2], ["B03", 6], ["B04", 3]] as const) await checkin(t, d1, n); await close(d1);
    for (const [t, n] of [["B06", 2], ["B07", 8], ["B08", 3]] as const) await checkin(t, d2, n); const c2 = await close(d2);
    const j = R(await T("runTripAutoClose")(new Date(c2.getTime() + 49 * HOUR), { tenantIds: [tA] })); ok(j.ok !== false, `สรุปไม่มา ${fmt(j)}`);
    // ── ชุดขอบ (uA · ม.ค. 2570) ──
    const x1 = await mkDep("X1", "A9", "2027-01-05"), x2 = await mkDep("X2", "A9", "2027-01-10"), x3 = await mkDep("X3", "A9", "2027-01-12"), x4 = await mkDep("X4", "A9", "2027-01-15");
    await viaLink("X1L", "KTH", x1, 1, "full"); await viaLink("X2R", "KTH", x2, 2, "full"); await viaLink("X2C", "LNC", x2, 2, "full"); await direct("X2D", x2, 2); await viaLink("X3L", "KTH", x3, 1, "full"); await viaLink("X4L", "LNC", x4, 1, "full"); await direct("X4D", x4, 1);
    await close(x1); // ไม่มา ยังไม่สรุป ⇒ คอมฯ รอปิด
    const rAt = BKK("2026-12-26", "10:00"); await refundReq("X2R", rAt); await refundDone(await refundReq("X2C", rAt), rAt); await refundDone(await refundReq("X2D", rAt), rAt); await shopCancel(x3, 1);
    // ── หน่วยอื่น ──
    const e1 = await mkDep("E1", "A2", "2026-12-05"); await agency("E1B", "BPT", e1, 2); await viaLink("E1K", "KTH", e1, 3, "full");
    const e2 = await mkDep("E2", "A2", "2026-12-10"); await agency("E2P", "PNW", e2, 2); { const b = await bk(B.E2P!); V(await call(T("recordAgencyRemittance"), staff(uA2, new Date(NOW.getTime() + 5 * MIN)), { bookingId: b.id, expectedVersion: N(b.version), amountSatang: N(b.netToShopSatang), tender: "TRANSFER", receivedAt: NOW, idempotencyKey: key("rem") }), "รับยอดส่ง"); } await agencyCancel("E2P", BKK("2026-11-24", "10:00"));
    const n1 = await mkDep("N1", "N", "2026-12-10"); await agency("N1L", "AV", n1, 2); await agency("N1C", "AV", n1, 2); await agencyCancel("N1C", BKK("2026-11-24", "10:00"));
    const b1 = await mkDep("BB", "B", "2026-12-05"); await agency("BBB", "ZB", b1, 2);
    // ── ใบแจ้งยอดของ PTD (งวดของเวลาลงสมุดจริง) ──
    { const now = new Date(); const y = new Date(now.getTime() + 7 * HOUR).toISOString().slice(0, 10); const pk = `S:${y.slice(0, 7)}:${Number(y.slice(8)) <= 15 ? 1 : 2}`; const at = new Date(now.getTime() + 25 * DAY); const c = { tenantId: tA, actorUserId: USR.oa };
      const g0 = V(await call(T("generateAgentStatement"), c, { agentAccountId: ACC.PTD, periodKey: pk }, { now: at }), "สร้างใบ"); ok(g0.statementId, `ไม่มีใบ ${fmt(g0)}`); const s0 = (await q<Rec>(`SELECT version FROM "AgentStatement" WHERE id = $1`, [g0.statementId]))[0]; V(await call(T("issueAgentStatement"), c, { statementId: g0.statementId, expectedVersion: N(s0?.version) }, { now: at }), "ออกใบ"); }
    await q(`UPDATE "TripBooking" SET "createdAt" = '2026-12-02T03:00:00Z' WHERE "tenantId" = $1`, [tA]); await q(`UPDATE "TripBooking" SET "createdAt" = '2026-11-20T03:00:00Z' WHERE id = ANY($1::text[])`, [[B.B01, B.B04, B.X2D]]);
    // ── ชุดใหญ่ (uR): ม.ค. 24 การจอง · ก.พ. 240 การจอง × 12 รอบ · ต้นทุนหารไม่ลงตัว ──
    { const l = V(await call(T("createAgentLink"), { tenantId: tA, actorUserId: USR.oa }, { agentAccountId: ACC.RL, showBrand: true, idempotencyKey: key("lk") }, { now: NOW }), "ลิงก์ RL"); LINK.RL = String(R(l.link ?? l).id); }
    for (const [m, n] of [["01", 24], ["02", 240]] as const) { const xs = gen(n, 7 + n, (i) => new Date(Date.UTC(2026, Number(m) - 1, 1 + (i % 27), 5))); RAW[m] = xs;
      for (let i = 0; i < 12; i++) { const d = await mkDep(`R${m}${i}`, "R", `2027-${m}-${String(2 + i * 2).padStart(2, "0")}`); await raws(uR, d, xs.filter((_, k) => k % 12 === i)); await insertRow("TripCost", { id: rid("tc"), tenantId: tA, unitId: uR, departureId: d.id, kind: "BOAT", amountSatang: 1_000_001 + i * 7, updatedAt: new Date() }); } }
    // ── เขตเวลา (Auckland = UTC+13 ในเดือน ธ.ค.) ──
    { const z = await mkDep("Z1", "Z", "2026-12-15"); const one = (iso: string): Raw => ({ status: "CONFIRMED", channel: "WEB", pax: 1, gross: 410_000, pt: 60_000, vat: 22_897, C: 0, createdAt: new Date(iso) }); await raws(uZ, z, ["2026-11-30T10:59:59Z", "2026-11-30T11:00:00Z", "2026-12-31T10:59:59Z", "2026-12-31T11:00:00Z"].map(one)); }
    // ── a2: เวลาจองไม่ซ้ำกัน (ลำดับปันเศษกำหนดได้) ──
    { let i = 0; for (const t of ["B02", "B03", "B05", "B06", "B07", "B08", "B09", "B10", "B11", "B12", "B13"]) await q(`UPDATE "TripBooking" SET "createdAt" = $2 WHERE id = $1`, [B[t], new Date(Date.UTC(2026, 11, 2, 3, 0, ++i))]); }
    // ── a2 โควตา (uA · สินค้า QP · มี.ค. 2570) จากบริการจริง ──
    const q1 = await mkDep("Q1", "QP", "2027-03-05"), q2 = await mkDep("Q2", "QP", "2027-03-12"), q3 = await mkDep("Q3", "QP", "2027-03-20"), q4 = await mkDep("Q4", "QP", "2027-03-25"), q5 = await mkDep("Q5", "QP", "2027-03-31"), q6 = await mkDep("Q6", "QP", "2027-04-01"), qz = await mkDep("QZ", "A9", "2027-03-28");
    await allotSet("PTD", q1, 10, BKK("2027-03-01", "08:00")); await allotSet("PTD", q2, 8, BKK("2027-03-08", "08:00")); await allotSet("PTD", q3, 6, BKK("2027-03-17", "08:00")); await allotSet("BPT", q3, 4, BKK("2027-03-17", "08:00")); await allotSet("KTH", q3, 3, BKK("2027-03-19", "08:00")); await allotSet("LNC", q3, 0, BKK("2027-03-19", "08:00")); await allotSet("PTD", q4, 9, BKK("2027-03-20", "08:00")); await allotSet("PTD", q5, 1, BKK("2027-03-28", "08:00")); await allotSet("PTD", q6, 2, BKK("2027-03-28", "08:00")); await allotSet("BPT", DEP.E1!, 7, BKK("2026-12-01", "08:00"));
    await agency("QB1", "PTD", q1, 3, 3); await agency("QB2", "PTD", q1, 2, 2); await agency("QB3", "PTD", q1, 2, 2); await agency("QB4", "PTD", q2, 2, 2); await agency("QB5", "PTD", q3, 1, 1); await agency("QB6", "BPT", q3, 2); await viaLink("QB7", "KTH", q3, 2, "full"); await agency("QB8", "BPT", qz, 2);
    { const al = (await q<Rec>(`SELECT id FROM "AgentAllotment" WHERE "agentAccountId" = $1 AND "slotId" = $2`, [ACC.PTD, q1.id]))[0]!; await insertRow("TripHold", { id: rid("h"), tenantId: tA, unitId: uA, departureId: q1.id, bookingId: null, channel: "AGENT_PORTAL", agentAccountId: ACC.PTD, allotmentId: al.id, qtyPublic: 0, qtyAllot: 1, unitIds: [], purpose: "AGENT_HOLD", capKeyHash: hex(32), requestHash: hex(32), idempotencyKey: `ag:qc${hex(6)}`, status: "ACTIVE", expiresAt: BKK("2027-03-04", "08:00"), updatedAt: new Date() }); await q(`UPDATE "TripDeparture" SET held = held + 1, reserved = reserved - 1 WHERE id = $1`, [q1.id]); await q(`UPDATE "AgentAllotment" SET held = held + 1 WHERE id = $1`, [al.id]); }
    await cancelAny("QB2", BKK("2026-12-20", "10:00")); // ก่อนวันคืน ⇒ กลับเข้าโควตา
    V(await inTx(tA, uA, (tx) => T("releaseAllotmentsInTx")(tx, staff(uA, BKK("2027-03-01", "08:05")), { departureId: q1.id, mode: "DUE" }) as Promise<unknown>), "ระบบคืน Q1");
    await cancelAny("QB3", BKK("2027-03-01", "10:00")); // หลังวันคืน ⇒ returnedToPublic
    { const al = (await q<Rec>(`SELECT id FROM "AgentAllotment" WHERE "agentAccountId" = $1 AND "slotId" = $2`, [ACC.PTD, q2.id]))[0]!; const r = await call(T("releaseAllotmentNow"), { tenantId: tA, actorUserId: USR.oa }, { allotmentId: al.id }, { now: BKK("2027-02-20", "10:00") }); ok(r.ok === true && r.releasedQty === 6, `ร้านกดคืน Q2 ${fmt(r)}`); }
    V(await call(T("cancelDepartureWithBookings"), { tenantId: tA, actorUserId: USR.oa }, { unitId: uA, departureId: q4.id, expectedVersion: N((await q<Rec>(`SELECT version FROM "TripDeparture" WHERE id = $1`, [q4.id]))[0]?.version), kind: "EXTERNAL", reason: "คลื่นลมแรง ทดสอบ", confirmBookings: 0, idempotencyKey: key("cd") }, { now: NOW }), "ยกเลิกรอบ Q4");
    // โควตาของชุดใหญ่ (นับคิวรี + เทียบอิสระ)
    for (const m of ["01", "02"]) for (let i = 0; i < 12; i++) { const d = DEP[`R${m}${i}`]!; await insertRow("AgentAllotment", { id: rid("aa"), tenantId: tA, agentAccountId: ACC.RX, productKind: "TRIP", slotId: d.id, unitId: uR, productId: PRD.R!.id, slotDate: `2027-${m}-${String(2 + i * 2).padStart(2, "0")}`, qty: 5, used: 0, held: 0, returnedToPublic: 0, releaseAt: BKK("2026-12-31", "08:00"), updatedAt: new Date() }); }
    // ── a2 ต้นทุน: รอบที่มีแต่รอคืนเงิน/ยกเลิก (JAN X2) + ชุดเศษ uP ──
    await costs(x2, [333]);
    const cost = (tag: string, a: number) => insertRow("TripCost", { id: rid("tc"), tenantId: tA, unitId: uP, departureId: DEP[tag]!.id, kind: "BOAT", amountSatang: a, updatedAt: new Date() });
    { const one = (n: number, channel: string, pax: number, status = "CONFIRMED", o: Partial<Raw> = {}): Raw => ({ status, channel, pax, gross: Math.max(1, pax) * 107_000, pt: 0, vat: Math.max(1, pax) * 7_000, C: 0, paid: Math.max(1, pax) * 107_000, createdAt: new Date(Date.UTC(2026, 11, 1, 1, 0, n)), ...o });
      const mk = async (tag: string, k: string, day: string, xs: Raw[], c = 0) => { const d = await mkDep(tag, k, day); await raws(uP, d, xs); if (c) await cost(tag, c); };
      await mk("S1", "P", "2027-04-01", [one(1, "WEB", 1), one(2, "AGENT_PORTAL", 1, "CONFIRMED", { agent: ACC.RX, C: 10_700 }), one(3, "OTA", 1)], 1);
      await mk("S2", "P", "2027-04-02", [one(1, "WEB", 1), one(2, "LIFF", 1), one(3, "API", 1)], 2);
      await mk("S3", "P", "2027-04-03", [one(1, "WEB", 3), one(2, "POS", 0), one(3, "COUNTER", 2), one(4, "AGENT_API", 2, "CANCELLED", { agent: ACC.RX })], 1_000_003);
      await mk("S4", "P", "2027-04-04", [one(1, "WEB", 0)], 500);
      await mk("S5", "P", "2027-04-05", [], 700);
      await mk("S6", "P", "2027-04-06", [one(1, "WEB", 2)]);
      await mk("S7", "PS", "2027-04-07", [one(1, "COUNTER", 2), one(2, "WEB", 1)]);
      const sup = await insertRow("TripSupplier", { id: rid("sp"), tenantId: tA, name: "ผู้ให้บริการทดสอบ", payeeType: "TH_JURISTIC", partyId: rid("party"), updatedAt: new Date() }); await q(`UPDATE "TripProduct" SET "sourceKind" = 'SUPPLIER', "supplierId" = $2 WHERE id = $1`, [PRD.PS!.id, sup]); }
    // ── a2 CSV: ชื่อสินค้าเป็นสูตร · ค้างจ่าย 2,005 แถว (uC) ──
    await q(`UPDATE "TripProduct" SET title = $2 WHERE id = $1`, [PRD.A9!.id, JSON.stringify({ th: `=1+1,"x"`, en: "@SUM(A1)" })]);
    { const dc = await mkDep("C1", "C", "2026-06-01"); await raws(uC, dc, [{ status: "TRAVELLED", channel: "WEB", pax: 1, gross: 410_000, pt: 60_000, vat: 22_897, C: 35_000, paid: 410_000, createdAt: new Date("2026-05-01T00:00:00Z") }]); const t0 = String((await q<Rec>(`SELECT id FROM "TripBooking" WHERE "unitId" = $1`, [uC]))[0]!.id); const pre = rid("cb");
      const cs = (await cols("TripBooking")).map((c) => c.column_name); const ov: Record<string, string> = { id: `$2 || g`, code: `'TRC-' || lpad(g::text, 5, '0')`, publicTokenHash: `$2 || 'h' || g`, travelDate: `date '2026-06-01' + ((2005 - g) / 10)` };
      await q(`INSERT INTO "TripBooking" (${cs.map((c) => `"${c}"`).join(", ")}) SELECT ${cs.map((c) => ov[c] ?? `t."${c}"`).join(", ")} FROM "TripBooking" t, generate_series(1, 2005) g WHERE t.id = $1`, [t0, pre]); await q(`DELETE FROM "TripBookingItem" WHERE "bookingId" = $1`, [t0]); await q(`DELETE FROM "TripBooking" WHERE id = $1`, [t0]);
      await q(`INSERT INTO "AgentCommission" (id, "tenantId", "agentAccountId", "bookingKind", "bookingId", "bookingUnitId", "baseSatang", "commissionSatang", "vatSatang", "whtSatang", status, "earnedAt", "earnedSatang", "earnedVatSatang", "settleMode", "updatedAt") SELECT $1 || 'c' || g, $2, CASE WHEN g % 2 = 0 THEN $3 ELSE $4 END, 'TRIP', $1 || g, $5, 350000, 35000, 0, 0, 'EARNED', now(), 30000 + g, 0, 'PAYOUT', now() FROM generate_series(1, 2005) g`, [pre, tA, ACC.CA, ACC.CB, uC]); }
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ฟิกซ์เจอร์ล้ม: ${setupErr}`); }
  INV_TIDS = [tA, tB];
  const needFx = () => ok(!setupErr, `ฟิกซ์เจอร์ล้ม: ${setupErr}`);

  // ═══════════════ ตัวเรียก ═══════════════
  const AT = { now: BKK("2026-12-28", "12:00") }; // หลัง D3 ก่อนปิด · เดือนนี้ = ธ.ค.
  const DEC = { from: "2026-12-01", to: "2026-12-31" }, JAN = { from: "2027-01-01", to: "2027-01-31" }, WIDE = { from: "2026-06-01", to: "2027-05-31" };
  const who = (u: string) => ({ tenantId: ["ob"].includes(u) ? tB : tA, actorUserId: USR[u] });
  const raw = (i: Rec, u = "oa", o: Rec = AT) => { const f = svc(); needFx(); return call(f, who(u), { unitId: uA, ...i }, o); };
  const vmOf = async (i: Rec = {}, u = "oa", o: Rec = AT): Promise<Rec> => { const r = await raw(i, u, o); ok(r.ok === true && asRec(r.vm), `loadAgencyReportVM ${fmt(i)} (${u}): ${fmt(r)}`); return R(r.vm); };
  const t17 = async (i: Rec = {}, u = "oa", o: Rec = AT): Promise<Rec> => { needFx(); const r = await call(T("loadTripReportVM"), who(u), { unitId: uA, ...DEC, ...i }, o); ok(r.ok === true, `T1.7: ${fmt(r)}`); return R(r.vm); };
  const row = (v: Rec, k: string) => asArr(R(v.agents).rows).find((r) => r.agentId === ACC[k]) ?? {};
  const pick = (r: Rec, ks: string[]) => ks.map((k) => r[k]);
  const MONEY = ["bookings", "seats", "salesSatang", "vatSatang", "revenueExVatSatang", "commissionCostSatang"];
  const ledger = async (ids: string[], kinds?: string[]) => N((await q<Rec>(`SELECT COALESCE(sum("amountSatang"),0)::text AS s FROM "AgentLedgerEntry" WHERE "bookingId" = ANY($1::text[]) AND ($2::text[] IS NULL OR kind = ANY($2::text[]))`, [ids, kinds ?? null]))[0]?.s);
  const FEE_KINDS = ["CHARGE", "CHARGE_PASS_THROUGH", "COMMISSION_NETTED", "COMMISSION_VAT", "WHT_GROSSUP", "CANCELLATION", "COMMISSION_CLAWBACK"];
  const uAids = async (where: string) => (await q<{ id: string }>(`SELECT id FROM "TripBooking" WHERE "unitId" = $1 AND ${where}`, [uA])).map((r) => r.id);
  const portal = async (k: string, now = AT.now): Promise<Rec> => R(await T("agentSalesOf")({ tenantId: tA, agentAccountId: ACC[k], agentUserId: null, now }));
  /** Σ ผลลิงก์ของบัญชีในหน่วยเดียว (รายแถว · กรองหน่วยด้วยชุดการจอง) */
  const linkSum = async (k: string, unit: string) => { const v = V(await call(T("linkResults"), who("oa"), { agentAccountId: ACC[k], from: "2020-01-01", to: "2030-12-31" }), "linkResults"); const mine = new Set((await q<{ id: string }>(`SELECT id FROM "TripBooking" WHERE "unitId" = $1`, [unit])).map((r) => r.id)); const s = (b: string) => asArr(v.rows).filter((r) => r.bucket === b && mine.has(String(r.bookingId))).reduce((t, r) => t + N(r.effectiveCommissionSatang), 0); return { due: s("DUE"), awaiting: s("AWAITING") }; };

  // ═══════════════ ตัวเรียกของ a2 ═══════════════
  const MAR = { from: "2027-03-01", to: "2027-03-31" }, APR = { from: "2027-04-01", to: "2027-04-30" }, FEB = { from: "2027-02-01", to: "2027-02-28" };
  const ATQ = { now: BKK("2027-03-18", "12:00") }; // Q1 Q2 ออกแล้ว · Q3 เลยวันคืน (17) แต่งานยังไม่คืน · KTH คืน 19 · Q5 คืน 28
  /** แท็บใหม่ยังไม่รับ ⇒ ยังไม่สร้าง */
  const needTab = (tab: string) => async () => { if (setupErr) return null; const r = await raw({ ...DEC, tab }); return r.ok === false && r.field === "tab" ? `loadAgencyReportVM ยังไม่รับแท็บ ${tab}` : null; };
  const expf = () => { const f = TRI.mod?.exportAgencyReportCsv; nb(typeof f === "function", "facade trips ไม่มี exportAgencyReportCsv"); return f as AnyFn; };
  const needCsv = () => (typeof TRI.mod?.exportAgencyReportCsv === "function" ? null : "facade trips ไม่มี exportAgencyReportCsv");
  const quota = async (i: Rec, u = "oa", o: Rec = ATQ) => { const v = await vmOf({ ...i, tab: "quota" }, u, o); ok(asRec(v.quota), `ไม่มีบล็อก quota ${fmt(v.flags)}`); return R(v.quota); };
  const profit = async (i: Rec, u = "oa", o: Rec = AT) => { const v = await vmOf({ ...i, tab: "profit" }, u, o); ok(asRec(v.profit), `ไม่มีบล็อก profit ${fmt(v.flags)}`); return R(v.profit); };
  const QC = ["qty", "used", "held", "returned", "released", "dueBack", "left"];
  const qrow = (b: Rec, k: string, p: string) => asArr(b.rows).find((r) => r.agentId === ACC[k] && r.productId === PRD[p]!.id) ?? {};
  const grp = (p: Rec, g: string) => asArr(p.groups).find((x) => x.group === g) ?? {};
  const chan = (p: Rec, g: string, c: string) => asArr(grp(p, g).channels).find((x) => x.channel === c) ?? {};
  const PSUM = ["seats", "salesSatang", "revenueExVatSatang", "commissionCostSatang", "costSatang", "grossProfitSatang"];
  const opsN = async (unit: string) => (await q(`SELECT 1 FROM "OpsEvent" WHERE "tenantId" = $1 AND source = 'trips.agency_report' AND (message || COALESCE(detail, '')) LIKE $2`, [tA, `%${unit}%`])).length;
  /** Σ ที่นั่งของการจองที่เอเจนซี่เก็บเงินและนับขาย (อ่านตรง · รอบไม่ยกเลิก) */
  const agentSeats = async (unit: string, F: { from: string; to: string }, k?: string) => N((await q<Rec>(`SELECT COALESCE(sum(i.qty), 0)::int AS n FROM "TripBooking" b JOIN "TripDeparture" d ON d.id = b."departureId" JOIN "TripBookingItem" i ON i."bookingId" = b.id AND i.active AND i.kind = 'SEAT' WHERE b."unitId" = $1 AND d."localDate" BETWEEN $2::date AND $3::date AND d.status <> 'CANCELLED' AND b."collectMode" = 'AGENT' AND b.status = ANY($4::text[]) AND ($5::text IS NULL OR b."agentAccountId" = $5)`, [unit, F.from, F.to, ["CONFIRMED", "PART_PAID", "PAID", "TRAVELLED", "NO_SHOW"], k ? ACC[k] : null]))[0]?.n);
  /** ปันอิสระ (ไม่ใช้โค้ดของระบบ): ทุกบรรทัด round½↑(C×w/Σw) ตามลำดับ createdAt,id · ไม่เกินที่เหลือ · บรรทัดสุดท้ายที่น้ำหนัก > 0 รับเศษ */
  const share = (C: number, w: number[]) => { const W = w.reduce((a, b) => a + b, 0); const out = w.map(() => 0); let left = C; const last = w.reduce((l, x, i) => (x > 0 ? i : l), -1); w.forEach((x, i) => { if (x <= 0) return; const v = i === last ? left : Math.min(left, mulDivHalfUp(C, x, W)); out[i] = v; left -= v; }); return out; };
  /** ผลปันอิสระต่อ (กลุ่ม · ช่องทาง) จากแถวจริงในฐาน */
  const indep = async (unit: string, F: { from: string; to: string }) => {
    const bs = await q<Rec>(`SELECT b.id, b.channel, b."linkId", b."departureId", b.status, d.status AS ds, COALESCE((SELECT sum(i.qty) FROM "TripBookingItem" i WHERE i."bookingId" = b.id AND i.active AND i.kind = 'SEAT'), 0)::int AS seats, EXISTS (SELECT 1 FROM "TripRefundRequest" r WHERE r."bookingId" = b.id AND r.status NOT IN ('REJECTED','WITHDRAWN','DONE')) AS rf FROM "TripBooking" b JOIN "TripDeparture" d ON d.id = b."departureId" WHERE b."unitId" = $1 AND d."localDate" BETWEEN $2::date AND $3::date ORDER BY b."createdAt", b.id`, [unit, F.from, F.to]);
    const cs = await q<Rec>(`SELECT c."departureId", sum(c."amountSatang")::text AS a FROM "TripCost" c JOIN "TripDeparture" d ON d.id = c."departureId" WHERE d."unitId" = $1 AND d."localDate" BETWEEN $2::date AND $3::date GROUP BY 1`, [unit, F.from, F.to]);
    const G: Record<string, string> = { WEB: "DIRECT", LIFF: "DIRECT", EMBED: "DIRECT", COUNTER: "DIRECT", POS: "DIRECT", CHAT_AI: "DIRECT", AGENT_PORTAL: "AGENT", AGENT_LINK: "AGENT", AGENT_API: "AGENT", OTA: "OTHER", API: "OTHER", IMPORT: "OTHER" };
    const by: Record<string, number> = {}; let un = 0, unN = 0, total = 0;
    for (const c of cs) { const C = N(c.a); total += C; const xs = bs.filter((b) => b.departureId === c.departureId && b.ds !== "CANCELLED" && b.rf !== true && ["CONFIRMED", "PART_PAID", "PAID", "TRAVELLED", "NO_SHOW"].includes(String(b.status))); const w = xs.map((b) => N(b.seats)); if (!w.some((x) => x > 0)) { un += C; unN++; continue; } share(C, w).forEach((v, i) => { const k = `${xs[i]!.linkId ? "LINK" : G[String(xs[i]!.channel)]}/${String(xs[i]!.channel)}`; by[k] = (by[k] ?? 0) + v; }); }
    return { by: Object.fromEntries(Object.entries(by).filter(([, v]) => v !== 0)), un, unN, total };
  };
  const costMap = (p: Rec) => Object.fromEntries(asArr(p.groups).flatMap((g) => asArr(g.channels).map((c) => [`${String(g.group)}/${String(c.channel)}`, N(c.costSatang)] as const)).filter(([, v]) => v !== 0));

  // ═══════════════ PC ═══════════════
  await group("PC", "ตัวควบคุมบนตัวอ่านเดิม (จริงก่อนสร้าง)", () => null, async () => {
    await st("PC-1", "[service] ฟิกซ์เจอร์ §5: T1.7 ธ.ค. = ต้นทุน 4,070,050 · กำไร 6,574,202 · ที่นั่งกลุ่ม 9/5/23", async () => { const v = await t17({ tab: "channel" }); eq(pick(R(v.totals), ["seats", "salesSatang", "costSatang", "grossProfitSatang"]), [37, 12_775_000, 4_070_050, 6_574_202], "T1.7"); eq(["DIRECT", "LINK", "AGENT"].map((k) => asArr(R(v.channelsTab).groups).find((g) => g.group === k)?.seats), [9, 5, 23], "กลุ่ม"); });
    await st("PC-2", "[db] โควตา มี.ค. จากบริการจริงได้ทุกสถานะ: Q1 10 = ใช้ 3 + ถือ 1 + คืน 2 + หมดเวลา 4 · Q2 ร้านกดคืน 6 · Q3 ยังไม่คืน · Q4 รอบยกเลิก · สมการ E9 ต่อแถว", async () => {
      needFx(); const r = async (t: string, k = "PTD") => { const a = (await q<Rec>(`SELECT * FROM "AgentAllotment" WHERE "slotId" = $1 AND "agentAccountId" = $2`, [DEP[t]!.id, ACC[k]]))[0] ?? {}; return [N(a.qty), N(a.used), N(a.held), N(a.returnedToPublic), a.releasedAt ? N(a.releasedQty) : null]; };
      eq([await r("Q1"), await r("Q2"), await r("Q3"), await r("Q3", "BPT"), await r("Q3", "KTH"), await r("Q5"), await r("Q3", "LNC")], [[10, 3, 1, 2, 4], [8, 2, 0, 0, 6], [6, 1, 0, 0, null], [4, 0, 0, 0, null], [3, 0, 0, 0, null], [1, 0, 0, 0, null], [0, 0, 0, 0, null]], "ตัวนับ"); eq((await q<Rec>(`SELECT status FROM "TripDeparture" WHERE id = $1`, [DEP.Q4!.id]))[0]?.status, "CANCELLED", "Q4");
      eq([await agentSeats(uA, MAR), await agentSeats(uA, MAR, "BPT")], [10, 4], "ที่นั่งที่เอเจนซี่เก็บเงิน");
    });
    await st("PC-3", "[pure] ตัวปันอิสระของข้อสอบ = allocateLastRemainder ของระบบ (1/3 · 2/3 · น้ำหนัก 0 กลางชุด · 1,800,050/15) และผลรวม = ต้นทุนเสมอ", async () => { const MM = await tryImport("@/lib/modules/trips/money-math"); const al = MM.mod?.allocateLastRemainder as AnyFn; for (const [c, w] of [[1, [1, 1, 1]], [2, [1, 1, 1]], [1_000_003, [3, 0, 2]], [1_800_050, [2, 8, 3, 2]], [5, [1, 1, 1, 1, 1, 1, 1, 1]], [1_000_071, [7, 3, 0, 5, 1]]] as [number, number[]][]) { eq(share(c, w), al(c, w), `${c}/${fmt(w)}`); eq(share(c, w).reduce((a, b) => a + b, 0), c, "Σ"); } });
    await st("PC-4", "[db] ฟิกซ์เจอร์ค้างจ่าย uC 2,005 แถว · ต้นทุน uP 1,001,206 · T1.7 ม.ค. มีต้นทุน 333 บนรอบที่ไม่มีใครเดินทาง", async () => { needFx(); eq([N((await q<Rec>(`SELECT count(*)::int AS n FROM "AgentCommission" WHERE "bookingUnitId" = $1`, [uC]))[0]?.n), R((await t17({ unitId: uP, ...APR })).totals).costSatang, R((await t17(JAN)).totals).costSatang], [2_005, 1_001_206, 333], "ฟิกซ์เจอร์"); });
    await st("PC-5", "[db] ตัวเฝ้าสมุดสะอาดหลังฟิกซ์เจอร์", async () => { needFx(); eq(await ledgerViol(INV_TIDS), [], "สมุด"); });
  });

  // ═══════════════ Q โควตา ═══════════════
  await group("Q", "แท็บโควตา", needTab("quota"), async () => {
    await st("Q-1", "[service] ทุกสถานะในตารางเดียว (มี.ค. · 18 มี.ค.): PTD 25 = 6+1+2+10+5+1 · BPT 4 = รอคืน 4 · KTH 3 = เหลือ 3 · อัตราใช้ 2400 bp · จำนวนรอบต่อแถว", async () => { const b = await quota(MAR); eq(pick(qrow(b, "PTD", "QP"), [...QC, "usedBp", "slots"]), [25, 6, 1, 2, 10, 5, 1, 2_400, 4], "PTD"); eq(pick(qrow(b, "BPT", "QP"), [...QC, "usedBp"]), [4, 0, 0, 0, 0, 4, 0, 0], "BPT"); eq(pick(qrow(b, "KTH", "QP"), QC), [3, 0, 0, 0, 0, 0, 3], "KTH"); });
    await st("Q-2", "[service] E9: ทุกแถวและยอดรวม กันไว้ = ใช้ + ถือ + คืน + หมดเวลา + รอระบบคืน + เหลือ · รวม = Σ แถวทุกช่อง · รอบไม่ซ้ำ 4 (มี.ค.) · ธ.ค. รวม 29 = 21 + 8", async () => {
      for (const F of [MAR, DEC, WIDE]) for (const o of [ATQ, AT]) { const b = await quota(F, "oa", o), t = R(b.totals); for (const r of [...asArr(b.rows), t]) eq(QC.slice(1).reduce((s, k) => s + N(r[k]), 0), N(r.qty), `E9 ${fmt(r)}`); for (const k of QC) eq(asArr(b.rows).reduce((s, r) => s + N(r[k]), 0), N(t[k]), `Σ ${k}`); }
      const m = await quota(MAR); eq([m.slots, R(m.totals).slots, R(m.totals).qty, R(m.totals).usedBp], [4, 4, 32, mulDivHalfUp(6, 10_000, 32)], "มี.ค."); const d = await quota(DEC, "oa", AT); eq([d.slots, ...pick(R(d.totals), QC)], [3, 29, 21, 0, 0, 0, 8, 0], "ธ.ค.");
    });
    await st("Q-3", "[service] เฉพาะรอบที่ออกแล้ว (endsAt ≤ ตอนนี้): 18 มี.ค. = 2 รอบ 18 กัน 5 ใช้ 2778 bp · ก่อนมีรอบออก = 0/0 และอัตรา null ไม่ใช่ 0", async () => { eq(R((await quota(MAR)).departed), { slots: 2, qty: 18, used: 5, usedBp: 2_778 }, "ออกแล้ว"); eq(R((await quota(MAR, "oa", { now: BKK("2027-03-01", "12:00") })).departed), { slots: 0, qty: 0, used: 0, usedBp: null }, "ยังไม่ออก"); });
    await st("Q-4", "[service] เหลือ → รอระบบคืน ที่เวลาคืนพอดี (releaseAt ≤ ตอนนี้) โดยไม่ต้องรองานคืน · เท่ากับ left ของหน้าเอเจนซี่ (agentQuotaOf) ต่อรอบ", async () => {
      const T0 = BKK("2027-03-17", "08:00"), at = async (ms: number) => pick(qrow(await quota({ from: "2027-03-20", to: "2027-03-20" }, "oa", { now: new Date(T0.getTime() + ms) }), "PTD", "QP"), ["dueBack", "left"]); eq([await at(-1), await at(0), await at(1)], [[0, 5], [5, 0], [5, 0]], "ขอบเวลาคืน");
      for (const now of [BKK("2027-03-16", "12:00"), BKK("2027-03-17", "09:00")]) { const p = R(await T("agentQuotaOf")({ tenantId: tA, agentAccountId: ACC.PTD, agentUserId: null, now, days: 14, limit: 50 })); const f = now.toISOString().slice(0, 10), to = new Date(now.getTime() + 14 * DAY).toISOString().slice(0, 10); const r = qrow(await quota({ from: f, to }, "oa", { now }), "PTD", "QP"); eq([asArr(p.rows).reduce((s, x) => s + N(x.left), 0), asArr(p.rows).reduce((s, x) => s + N(x.qty), 0)], [N(r.left), N(r.qty)], `พอร์ทัล ${f}`); ok(asArr(p.rows).length > 0, "พอร์ทัลว่าง"); }
    });
    await st("Q-5", "[service] ขายจากที่กลาง = ที่นั่งที่เอเจนซี่เก็บเงินและนับขาย − ใช้: PTD 0 · BPT 2 · ลิงก์ขายไม่นับ (KTH 0) · เอเจนซี่ที่ขายสินค้าที่ไม่มีโควตาเลยมีแถว กันไว้ 0 อัตรา null · Σ ใช้ + Σ ที่กลาง = ที่นั่งจริง 10 (E12)", async () => {
      const b = await quota(MAR); eq([qrow(b, "PTD", "QP").publicSeats, qrow(b, "BPT", "QP").publicSeats, qrow(b, "KTH", "QP").publicSeats], [0, 2, 0], "ที่กลาง"); eq(pick(qrow(b, "BPT", "A9"), [...QC, "usedBp", "publicSeats", "slots"]), [0, 0, 0, 0, 0, 0, 0, null, 2, 0], "ไม่มีโควตา"); for (const [u, F] of [[uA, MAR], [uA, DEC], [uA2, DEC], [uR, FEB]] as const) { const t = R((await quota({ unitId: u, ...F })).totals); eq(N(t.used) + N(t.publicSeats), await agentSeats(u, F), `E12 ${F.from}`); }
    });
    await st("Q-6", "[service] เลือกฐานวันจอง ⇒ แท็บนี้ยังนับตามวันเดินทาง: ผลเท่ากันทุกช่อง ไม่มีที่กลางติดลบ/ว่างปลอม ไม่มีเหตุ ops (ธ.ค.: BPT จองข้ามเดือน)", async () => { const a = await quota(DEC, "oa", AT); eq(await quota({ ...DEC, basis: "booked" }, "oa", AT), a, "booked"); eq([qrow(a, "BPT", "A").publicSeats, qrow(a, "PTD", "A").publicSeats, R(a.totals).publicSeats], [2, 0, 2], "ธ.ค."); eq(await opsN(uA), 0, "ops"); });
    await st("Q-7", "[service] รอบที่ร้านยกเลิกไม่นับทั้งสองฝั่ง (Q4 9 ที่ · D4 ของ BPT) · โควตา 0 ที่ไม่มีการขายไม่ขึ้นแถว (LNC) · หน่วยอื่นไม่ปน (BPT 7 ที่ uA2) · ขอบช่วงวันรวมปลาย (31 มี.ค. ใช่ · 1 เม.ย. ไม่)", async () => { const b = await quota(MAR); eq([asArr(b.rows).some((r) => r.agentId === ACC.LNC), asArr(b.rows).length], [false, 4], "แถว"); eq(N(R((await quota(APR)).totals).qty), 2, "เม.ย."); eq([N(qrow(await quota({ ...DEC, unitId: uA2 }, "oa", AT), "BPT", "A2").qty), N(qrow(await quota(DEC, "oa", AT), "BPT", "A").qty)], [7, 5], "หน่วย"); });
    await st("Q-8", "[race] ยืนยันการจองแทรกก่อนอ่านโควตา · ยกเลิกแทรกก่อนอ่านการจอง ⇒ ที่กลางไม่ติดลบปลอม (0 ไม่ใช่ null) และไม่มีเหตุ ERROR ปลอม", async () => {
      const F = { from: "2027-04-01", to: "2027-04-01" }; const n0 = await opsN(uA); let ran = 0; HOLDQ = { re: /FROM\s+"(?:public"\.")?AgentAllotment"/, run: async () => { ran++; await agency("QR1", "PTD", DEP.Q6!, 1, 1); } }; let b: Rec; try { b = await quota(F); } finally { HOLDQ = null; } eq([ran, qrow(b, "PTD", "QP").publicSeats, R(b.totals).publicSeats], [1, 0, 0], "ยืนยันแทรก"); eq(pick(qrow(await quota(F), "PTD", "QP"), ["used", "publicSeats"]), [1, 0], "โหลดซ้ำ");
      HOLDQ = { re: /payableSatang' AS "payableJson"/, run: async () => { ran++; await cancelAny("QR1", BKK("2026-12-21", "10:00")); } }; try { b = await quota(F); } finally { HOLDQ = null; } eq([ran, qrow(b, "PTD", "QP").publicSeats, R(b.totals).publicSeats], [2, 0, 0], "ยกเลิกแทรก"); eq(await opsN(uA), n0, "เหตุปลอม");
    });
    await st("Q-9", "[service] ตัวนับเพี้ยนจริง (ใช้ > ที่นั่งที่ขาย) ⇒ ที่กลางของแถวและยอดรวม = null (ไม่ใช่ติดลบ ไม่ใช่ 0) + เหตุ ERROR ครั้งเดียวต่อหน่วยต่อวัน มี unitId ไม่มีชื่อเอเจนซี่", async () => {
      const id = String((await q<Rec>(`SELECT id FROM "AgentAllotment" WHERE "slotId" = $1 AND "agentAccountId" = $2`, [DEP.Q3!.id, ACC.PTD]))[0]?.id); await q(`UPDATE "AgentAllotment" SET used = used + 4 WHERE id = $1`, [id]); try { for (let i = 0; i < 2; i++) { const b = await quota(MAR); eq([qrow(b, "PTD", "QP").publicSeats, R(b.totals).publicSeats, qrow(b, "BPT", "QP").publicSeats, qrow(b, "PTD", "QP").used], [null, null, 2, 10], "เพี้ยน"); } } finally { await q(`UPDATE "AgentAllotment" SET used = used - 4 WHERE id = $1`, [id]); }
      const ev = await q<Rec>(`SELECT level, message, detail FROM "OpsEvent" WHERE "tenantId" = $1 AND source = 'trips.agency_report' AND (message || COALESCE(detail, '')) LIKE $2`, [tA, `%${uA}%`]); eq(ev.map((e) => e.level), ["ERROR"], "ครั้งเดียว"); ok(!fmt(ev).includes("บริษัททดสอบ"), "ชื่อในเหตุ"); await q(`DELETE FROM "OpsEvent" WHERE "tenantId" = $1`, [tA]);
    });
    await st("Q-10", "[service] ตัวกรอง: เอเจนซี่ (เหลือแถวของรายนั้น · รวม = แถว) · สินค้า · เอเจนซี่ที่ร้านถอนหน่วยออกแล้วยังมีแถวและชื่อ · agentId ร้านอื่น ⇒ NOT_FOUND field agent", async () => {
      const a = await quota({ ...MAR, agentId: ACC.BPT }); eq([asArr(a.rows).map((r) => r.agentId), R(a.totals).qty, R(a.totals).publicSeats], [[ACC.BPT, ACC.BPT], 4, 4], "เอเจนซี่"); const p = await quota({ ...MAR, productId: PRD.A9!.id }); eq([asArr(p.rows).length, R(p.totals).publicSeats, R(p.totals).qty], [1, 2, 0], "สินค้า"); eq((await raw({ ...MAR, tab: "quota", agentId: ACC.ZB }, "oa", ATQ)).field, "agent", "ร้านอื่น");
      await q(`UPDATE "AgentAccount" SET "unitIds" = $2 WHERE id = $1`, [ACC.PTD, [uA2]]); try { eq(pick(qrow(await quota(MAR), "PTD", "QP"), ["code", "qty"]), [CODE.PTD, 25], "ถอนหน่วย"); } finally { await q(`UPDATE "AgentAccount" SET "unitIds" = $2 WHERE id = $1`, [ACC.PTD, [uA]]); }
    });
    await st("Q-11", "[service] เรียงกันไว้มาก→น้อย · ชื่อสินค้าสองภาษา · แบ่งหน้า (page/pageCount/total) · แท็บอื่นของ vm = null · แท็บเดิม a1 ยังได้ quota/profit = null", async () => { const v = await vmOf({ ...MAR, tab: "quota" }, "oa", ATQ), b = R(v.quota); eq(asArr(b.rows).slice(0, 3).map((r) => r.agentId), [ACC.PTD, ACC.BPT, ACC.KTH], "ลำดับ"); eq([qrow(b, "PTD", "QP").titleTh, qrow(b, "PTD", "QP").titleEn, b.page, b.pageCount, b.total], ["ทดสอบ QP", "Test QP", 1, 1, 4], "ชื่อ/หน้า"); eq([v.agents, v.commission, v.profit], [null, null, null], "บล็อกอื่น"); const o = await vmOf(DEC); eq([o.quota, o.profit], [null, null], "a1"); });
  });

  // ═══════════════ P กำไร ═══════════════
  const TH = ["bookings", "seats", "salesSatang", "revenueExVatSatang", "commissionCostSatang", "costSatang"];
  /** E2 + E3 ระดับสตางค์ + ปันอิสระต่อช่องทาง */
  const E23 = async (i: Rec & { from: string; to: string }, unit = uA, o: Rec = AT) => {
    const p = await profit({ unitId: unit, ...i }, "oa", o), t7 = await t17({ unitId: unit, ...i, tab: "channel" }, "oa", o), T7 = R(t7.totals), t = R(p.totals), un = R(p.unallocated); const add = (k: string) => asArr(p.groups).reduce((s, g) => s + N(g[k]), 0);
    eq(add("costSatang") + N(un.costSatang), N(T7.costSatang), `E3 ต้นทุน ${fmt(i)}`); eq(pick(t, ["salesSatang", "revenueExVatSatang", "commissionCostSatang", "costSatang", "grossProfitSatang", "marginBp", "costRows", "departuresWithoutCosts", "bookings"]), pick(T7, ["salesSatang", "revenueExVatSatang", "commissionCostSatang", "costSatang", "grossProfitSatang", "marginBp", "costRows", "departuresWithoutCosts", "bookings"]), `รวม = T1.7 ${fmt(i)}`);
    if (N(T7.costRows) > 0) eq(add("grossProfitSatang") - N(un.costSatang), N(T7.grossProfitSatang), "E3 กำไร"); eq(N(t.seats) + N(p.pendingRefundSeats), N(T7.seats), "ที่นั่ง + รอคืนเงิน");
    for (const k of TH) { eq(add(k) + (k === "costSatang" ? N(un.costSatang) : 0), N(t[k]), `Σ กลุ่ม ${k}`); for (const g of asArr(p.groups)) eq(asArr(g.channels).reduce((s, c) => s + N(c[k]), 0), N(g[k]), `Σ ช่องทาง ${String(g.group)} ${k}`); }
    for (const g of asArr(R(t7.channelsTab).groups)) eq(pick(grp(p, String(g.group)), ["bookings", "seats", "salesSatang", "commissionCostSatang"]), pick(g, ["bookings", "seats", "salesSatang", "commissionCostSatang"]), `E2 ${String(g.group)}`);
    const x = await indep(unit, i); if (i.productId === undefined) eq([costMap(p), un.costSatang, un.departures], [x.by, x.un, x.unN], "ปันอิสระ"); return p;
  };
  await group("P", "แท็บกำไรต่อช่องทาง", needTab("profit"), async () => {
    await st("P-1", "[service] เลขคิดมือ §5: ตรง 1,777,665 (ต้นทุน 1,166,260) · ลิงก์ 922,581 (374,382) · เอเจนซี่ 3,993,956 (2,409,408) · ปันไม่ได้ 120,000 (1 รอบ) · รวม 6,574,202", async () => {
      const p = await profit(DEC); eq(["DIRECT", "LINK", "AGENT", "OTHER"].map((g) => pick(grp(p, g), PSUM)), [[9, 3_150_000, 2_943_925, 0, 1_166_260, 1_777_665], [5, 1_575_000, 1_471_963, 175_000, 374_382, 922_581], [23, 8_050_000, 7_523_364, 1_120_000, 2_409_408, 3_993_956], [0, 0, 0, 0, 0, 0]], "กลุ่ม"); eq(p.unallocated, { departures: 1, costSatang: 120_000 }, "ปันไม่ได้"); eq(pick(R(p.totals), PSUM), [37, 12_775_000, 11_939_252, 1_295_000, 4_070_050, 6_574_202], "รวม"); eq(asArr(p.groups).map((g) => g.group), ["DIRECT", "LINK", "AGENT", "OTHER"], "ลำดับ");
      eq([chan(p, "DIRECT", "WEB").costSatang, chan(p, "DIRECT", "LIFF").costSatang, chan(p, "DIRECT", "COUNTER").costSatang, chan(p, "DIRECT", "LIFF").grossProfitSatang, grp(p, "AGENT").afterCommissionSatang, grp(p, "AGENT").marginBp], [537_500, 360_010, 268_750, 621_298, 6_403_364, 5_309], "ช่องทาง");
    });
    await st("P-2", "[service] E2 + E3 ทุกสตางค์ + ปันอิสระจากแถวจริง: ธ.ค. · ม.ค. (รอคืนเงิน/ยกเลิก) · ทั้งปี · กรองสินค้า", async () => { await E23(DEC); await E23(JAN); await E23(WIDE); await E23({ ...WIDE, productId: PRD.A!.id }); });
    await st("P-3", "[service] E2 + E3 ชุดใหญ่ 240 การจอง × 12 รอบ ต้นทุนหารไม่ลงตัวทุกรอบ (+ 24 การจอง) — ต่อช่องทางเท่าปันอิสระทุกสตางค์", async () => { const p = await E23(FEB, uR); await E23({ from: "2027-01-01", to: "2027-01-31" }, uR); ok(asArr(p.groups).every((g) => N(g.costSatang) > 0), `ทุกกลุ่มต้องมีต้นทุน ${fmt(p.groups)}`); });
    await st("P-4", "[service] เศษ: 1 สตางค์/3 คน ลงคนสุดท้าย (OTA) · 2 สตางค์ = 1+1+0 · 1,000,003/5 ที่ ข้ามการจอง 0 ที่ = 600,002 + 400,001 · การจอง 0 ที่ได้ต้นทุน 0 แต่ยอดขายยังนับ", async () => { const p = await E23(APR, uP); eq([costMap(p), p.unallocated], [{ "DIRECT/WEB": 600_003, "DIRECT/LIFF": 1, "DIRECT/COUNTER": 400_001, "OTHER/OTA": 1 }, { departures: 2, costSatang: 1_200 }], "เศษ"); eq(pick(chan(p, "DIRECT", "POS"), ["bookings", "seats", "salesSatang", "costSatang"]), [1, 0, 107_000, 0], "0 ที่"); eq(asArr(grp(p, "AGENT").channels).find((c) => c.channel === "AGENT_API")?.costSatang, 0, "ยกเลิกไม่รับต้นทุน"); });
    await st("P-5", "[service] รอบที่มีแต่รอคืนเงิน/ยกเลิก ⇒ ต้นทุน 333 เข้า 'ไม่มีที่นั่งให้ปัน' (ห้ามเทลงการจองสุดท้าย) · pendingRefundSeats = 3 · ที่นั่งแท็บกำไร = LIVE เท่านั้น", async () => { const p = await profit(JAN); eq([p.unallocated, p.pendingRefundSeats, R(p.totals).seats, asArr(p.groups).reduce((s, g) => s + N(g.costSatang), 0)], [{ departures: 1, costSatang: 333 }, 3, N(R((await t17(JAN)).totals).seats) - 3, 0], "ม.ค."); });
    await st("P-6", "[service] ทั้งช่วงไม่มีแถวต้นทุน ⇒ กำไร/อัตรากำไร null ทุกกลุ่ม ทุกช่องทาง และรวม (ไม่ใช่กำไรเต็ม) · costRows 0 · บางรอบไม่มี ⇒ กำไรตามจริง + จำนวนรอบที่ยังไม่ใส่ แยกเดินทางแล้ว/ยังไม่เดินทาง ทั้งรวมและรายกลุ่ม", async () => {
      const z = await profit({ unitId: uA2, ...DEC }); for (const r of [...asArr(z.groups), ...asArr(z.groups).flatMap((g) => asArr(g.channels)), R(z.totals)]) eq([r.grossProfitSatang, r.marginBp], [null, null], "ไม่มีต้นทุน"); eq([R(z.totals).costRows, N(R(z.totals).salesSatang) > 0], [0, true], "uA2");
      eq(R((await profit(DEC)).totals).departuresWithoutCosts, { ended: 1, upcoming: 0 }, "ธ.ค. D3 จบแล้ว ณ 28 ธ.ค."); const p = await profit({ unitId: uP, ...APR }, "oa", { now: BKK("2027-04-06", "23:00") }); eq([R(p.totals).departuresWithoutCosts, grp(p, "DIRECT").departuresWithoutCosts, grp(p, "OTHER").departuresWithoutCosts, chan(p, "DIRECT", "COUNTER").departuresWithoutCosts], [{ ended: 1, upcoming: 1 }, { ended: 1, upcoming: 1 }, { ended: 0, upcoming: 0 }, { ended: 0, upcoming: 1 }], "รายกลุ่ม");
    });
    await st("P-7", "[service] สินค้าผู้ให้บริการ: ยังไม่หักต้นทุนผู้ให้บริการ — supplierSeats รวม/กลุ่ม/ช่องทาง = 3/3/(COUNTER 2 · WEB 1) + คำเตือน SUPPLIER_COSTS_NOT_INCLUDED ชุดเดียวกับ T1.7 · หน่วยที่ไม่มีสินค้านี้ = 0", async () => { const v = await vmOf({ unitId: uP, ...APR, tab: "profit" }), p = R(v.profit); eq([R(p.totals).supplierSeats, grp(p, "DIRECT").supplierSeats, chan(p, "DIRECT", "COUNTER").supplierSeats, chan(p, "DIRECT", "WEB").supplierSeats, grp(p, "OTHER").supplierSeats], [3, 3, 2, 1, 0], "ที่นั่ง"); eq(v.warnings, (await t17({ unitId: uP, ...APR })).warnings, "คำเตือน"); ok(asArr(v.warnings).some((w) => w.code === "SUPPLIER_COSTS_NOT_INCLUDED"), "ไม่มีคำเตือน"); eq(R((await profit(DEC)).totals).supplierSeats, 0, "uA"); });
    await st("P-8", "[service] ฐานวันจอง ⇒ ok แต่ profit null (ไม่ใช่ 0 · exportAvailable false) · ตัวกรองเอเจนซี่ไม่ใช้กับแท็บนี้: ผลเท่าเดิม filter.agentId null แม้ id ไม่มีจริง", async () => { const v = await vmOf({ ...DEC, basis: "booked", tab: "profit" }); eq([v.profit, R(v.flags).exportAvailable, R(v.filter).basis], [null, false, "booked"], "วันจอง"); const a = await profit(DEC); for (const id of [ACC.PTD, "acc_none"]) { const w = await vmOf({ ...DEC, tab: "profit", agentId: id }); eq([w.profit, R(w.filter).agentId], [a, null], "agentId"); } });
    await st("P-9", "[service] ลำดับปันคงที่: โหลดซ้ำได้ผลเดิม และสลับสินค้า/ช่วงที่มีรอบเดียวกันได้ต้นทุนต่อช่องทางเท่าเดิม (D2 เดี่ยว)", async () => { const d = { from: "2026-12-10", to: "2026-12-10" }; const a = await profit(d); eq(costMap(a), { "DIRECT/LIFF": 360_010, "LINK/WEB": 240_007, "AGENT/AGENT_PORTAL": 1_200_033 }, "D2"); eq(costMap(await profit({ ...d, productId: PRD.A!.id })), costMap(a), "กรองสินค้า"); });
  });

  // ═══════════════ L สิทธิ์ ═══════════════
  const deny = async (r: Promise<Rec>, code: string, what: string) => { const x = await r; eq([x.ok, x.code, "value" in x], [false, code, false], what); ok(typeof x.message === "string" && x.message.length > 0 && !/\d{4,}/.test(x.message), `${what}: ข้อความ`); };
  await group("L", "สิทธิ์แท็บใหม่", async () => (await needTab("quota")()) ?? (await needTab("profit")()), async () => {
    await st("L-1", "[service] แท็บโควตา: ต้องมี agency.quota.view — rep repc repl star ⇒ ok แต่ quota null + exportAvailable false · repq mg oa เห็น · repq ไม่เห็นกำไร", async () => { for (const u of ["rep", "repc", "repl", "star"]) { const v = await vmOf({ ...DEC, tab: "quota" }, u); eq([v.quota, R(v.flags).quotaView, R(v.flags).exportAvailable], [null, false, false], u); } for (const u of ["repq", "mg", "oa"]) { const v = await vmOf({ ...DEC, tab: "quota" }, u); eq([N(R(R(v.quota).totals).qty), R(v.flags).exportAvailable], [29, true], u); } });
    await st("L-2", "[service] แท็บกำไร: สิทธิ์ต้นทุนแคบ — rep repl repq star (trips.*) ⇒ profit null และไม่พบเลขต้นทุน/กำไร/คอมฯ ที่ใดใน vm · repc mg เห็นเท่าเจ้าของ", async () => { const own = await profit(DEC); for (const u of ["rep", "repl", "repq", "star"]) { const v = await vmOf({ ...DEC, tab: "profit" }, u); eq([v.profit, R(v.flags).costView, R(v.flags).exportAvailable], [null, false, false], u); for (const x of [6_574_202, 4_070_050, 1_295_000, 1_777_665, 120_000]) ok(!new RegExp(`:${x}[,}]`).test(JSON.stringify(v)), `${u} รั่ว ${x}`); } for (const u of ["repc", "mg"]) eq(await profit(DEC, u), own, u); });
    await st("L-3", "[service] ผู้ไม่มีสิทธิ์: ไม่ยิงคิวรีแตะ TripCost / AgentAllotment เลย (ตัวควบคุมบวก: เจ้าของยิง)", async () => { const seen = async (u: string) => { QLOG.length = 0; QLOGGING = true; try { await vmOf({ ...DEC, tab: "quota" }, u); await vmOf({ ...DEC, tab: "profit" }, u); } finally { QLOGGING = false; } return [/"TripCost"/, /"AgentAllotment"/].map((r) => QLOG.some((s) => r.test(s))); }; eq([await seen("rep"), await seen("oa")], [[false, false], [true, true]], "คิวรี"); });
    await st("L-4", "[service] หน่วยอื่น/ร้านอื่น ⇒ NOT_FOUND · ไม่มีสิทธิ์ดูเอเจนซี่ ⇒ FORBIDDEN ทั้งสองแท็บ", async () => { for (const tab of ["quota", "profit"]) { await deny(raw({ ...DEC, tab }, "ob"), "NOT_FOUND", `${tab} ร้านอื่น`); await deny(raw({ ...DEC, tab }, "u2"), "NOT_FOUND", `${tab} หน่วยอื่น`); await deny(raw({ ...DEC, tab }, "noag"), "FORBIDDEN", tab); } });
  });

  // ═══════════════ X CSV ═══════════════
  type Csv = { v: Rec; head: string[]; rows: Record<string, string>[]; cells: string[][] };
  const MSGS: Record<string, Rec> = { th: R(JSON.parse(read("src/messages/th/trips.json"))), en: R(JSON.parse(read("src/messages/en/trips.json"))) };
  const headOf = (l: string) => { const m = R(R(MSGS[l]!.agencyReport).csv) as Record<string, string>; return m; };
  const XT = (l: string, k: string) => String(R(R(MSGS[l]!.agencyReport).csvText)[k]);
  /** ตัวอ่าน CSV อิสระ (เครื่องหมายคำพูด · CRLF · BOM ตัวแรกตัวเดียว) */
  const parse = (s: string): string[][] => { ok(s.charCodeAt(0) === 0xfeff && s.charCodeAt(1) !== 0xfeff, "BOM"); ok(s.endsWith("\r\n") && !/[^\r]\n/.test(s), "CRLF"); const out: string[][] = [[]]; let cur = "", inQ = false; for (let i = 1; i < s.length; i++) { const c = s[i]!; if (inQ) { if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++; } else inQ = false; } else cur += c; } else if (c === '"') inQ = true; else if (c === ",") { out[out.length - 1]!.push(cur); cur = ""; } else if (c === "\r") { out[out.length - 1]!.push(cur); cur = ""; i++; out.push([]); } else cur += c; } out.pop(); return out; };
  /** ล้างถัง 20 ครั้ง/ชม. ก่อนทุกไฟล์ (ข้อสอบส่งออกเกิน 20 ครั้ง) — ยกเว้นข้อที่ตรวจถังเอง (X-10) */
  let keepBucket = false;
  const csvRaw = async (i: Rec, u = "oa", o: Rec = AT) => { needFx(); const f = expf(); if (!keepBucket) await q(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`trips:report:export:${tA}:%`]); return call(f, who(u), { unitId: uA, ...i }, o); };
  const csv = async (i: Rec, u = "oa", o: Rec = AT): Promise<Csv> => { const r = await csvRaw(i, u, o); ok(r.ok === true, `export ${fmt(i)} (${u}): ${fmt(r)}`); const v = R(r.value), l = String(i.locale ?? "th"), cells = parse(String(v.csv)), m = headOf(l); const back = new Map(Object.entries(m).map(([k, t]) => [t, k])); eq(back.size, Object.keys(m).length, "หัวคอลัมน์ซ้ำกันในไฟล์ข้อความ"); const head = cells[0]!.map((h) => back.get(h) ?? `?${h}`); for (const r1 of cells) eq(r1.length, head.length, "จำนวนช่อง"); eq([v.rows, cells.length - 1], [cells.length - 1, cells.length - 1], "จำนวนแถว"); return { v, head, cells: cells.slice(1), rows: cells.slice(1).map((c) => Object.fromEntries(head.map((h, i2) => [h, c[i2]!]))) }; };
  const baht = (x: unknown) => { if (x === null || x === undefined) return ""; const n = N(x), a = Math.abs(n); return `${n < 0 ? "-" : ""}${Math.floor(a / 100)}.${String(a % 100).padStart(2, "0")}`; };
  const HEAD = { agents: ["agentCode", "agentName", "soldVia", "bookings", "seats", "noShow", "cancelled", "heldBookings", "pendingRefund", "cancelRatePct", "sales", "vat", "revenueExVat"], cost: ["commission", "afterCommission"], ledger: ["cancelFee", "balance"], commission: ["bookingCode", "travelDate", "agentCode", "agentName", "payStatus", "commissionDue", "commissionVat"], quota: ["agentCode", "agentName", "product", "slots", "qty", "used", "usedPct", "holding", "returned", "released", "dueBack", "left", "publicSeats"], profit: ["channelGroup", "channel", "bookings", "seats", "sales", "revenueExVat", "commission", "afterCommission", "cost", "grossProfit", "marginPct"] };
  const dynSafe = (s: string) => (/^[=+\-@]/.test(s) ? `'${s}` : s);
  await group("X", "ส่งออก CSV 4 แท็บ", needCsv, async () => {
    await st("X-1", "[service] agents: ทุกช่องทุกแถว = vm.agents.rows (ทุกหน้า) · หัวครบ 17 คอลัมน์สำหรับเจ้าของ · ชื่อไฟล์ trips-agents-agents-<from>-<to>.csv · ไม่มีบรรทัดรวม/ข้อความ", async () => {
      const c = await csv({ ...DEC, tab: "agents" }), rs = asArr(R((await vmOf(DEC)).agents).rows); eq(c.head, [...HEAD.agents, ...HEAD.cost, ...HEAD.ledger], "หัว"); eq([c.v.filename, c.v.total, c.v.truncated, c.v.withCost, c.v.withLedger], ["trips-agents-agents-2026-12-01-2026-12-31.csv", rs.length, false, true, true], "ไฟล์");
      rs.forEach((r, i) => { const via = R(r.via); eq(c.rows[i], { agentCode: r.code, agentName: dynSafe(String(r.name)), soldVia: [via.portal ? XT("th", "viaPortal") : "", via.link ? XT("th", "viaLink") : ""].filter(Boolean).join(" + "), bookings: String(r.bookings), seats: String(r.seats), noShow: String(r.noShow), cancelled: String(r.cancelled), heldBookings: String(r.held), pendingRefund: String(r.pendingRefund), cancelRatePct: baht(r.cancelRateBp), sales: baht(r.salesSatang), vat: baht(r.vatSatang), revenueExVat: baht(r.revenueExVatSatang), commission: baht(r.commissionCostSatang), afterCommission: baht(r.afterCommissionSatang), cancelFee: baht(r.feeSatang), balance: baht(r.balanceSatang) }, `แถว ${i}`); });
    });
    await st("X-2", "[service] commission = ใบจ่ายเงินต่อการจองที่ค้างจ่ายตอนนี้ (ปิดทริปแล้ว + รอสรุปผล · ไม่รวมรอเดินทาง): Σ คอมฯ/VAT = payable.totals.due ทุกสตางค์ · เก่าสุดก่อน · ไม่ขึ้นกับช่วงวัน · ชื่อไฟล์ลงวันที่วันนี้ ไม่ใช่ช่วงวัน", async () => {
      const c = await csv({ ...DEC, tab: "commission" }), p = R(R((await vmOf({ ...DEC, tab: "commission" })).commission).payable), sat = (k: string) => c.rows.reduce((s, r) => s + Math.round(Number(r[k]) * 100), 0); eq(c.head, HEAD.commission, "หัว"); eq([sat("commissionDue"), sat("commissionVat"), c.rows.length], [N(R(p.totals).dueSatang), N(R(p.totals).dueVatSatang), N(R(p.totals).bookings)], "Σ = ค้างจ่าย"); const code = async (k: string) => String((await bk(B[k]!)).code);
      eq(c.rows.find((r) => r.bookingCode === "" || !r.bookingCode) ?? null, null, "รหัสจอง"); const b5 = c.rows.find((r) => r.commissionDue === "149.39"); eq(b5 && { ...b5 }, { bookingCode: await code("B05"), travelDate: "2026-12-03", agentCode: CODE.KTH, agentName: "บริษัททดสอบ KTH", payStatus: XT("th", "payEarned"), commissionDue: "149.39", commissionVat: "0.00" }, "B05"); eq(c.rows.find((r) => r.travelDate === "2027-01-05")?.payStatus, XT("th", "payToClose"), "รอสรุป"); eq([...c.rows].map((r) => r.travelDate!).sort(), c.rows.map((r) => r.travelDate), "ลำดับ");
      ok(!c.rows.some((r) => r.travelDate === "2026-12-24"), "รวมรอเดินทาง"); eq([(await csv({ from: "2027-05-01", to: "2027-05-31", tab: "commission" })).cells, c.v.filename], [c.cells, "trips-agents-commission-2026-12-28.csv"], "ช่วงว่าง"); eq((await csv({ ...DEC, tab: "commission", agentId: ACC.LNC })).rows.map((r) => r.agentCode), [CODE.LNC], "กรอง");
    });
    await st("X-3", "[service] quota: ทุกช่อง = vm.quota.rows · ชื่อสินค้าตามภาษา · อัตรา null ว่าง · ฐานวันจองได้ไฟล์เดิม", async () => { const c = await csv({ ...MAR, tab: "quota" }, "oa", ATQ), rs = asArr((await quota(MAR)).rows); eq(c.head, HEAD.quota, "หัว"); eq(c.rows, rs.map((r) => ({ agentCode: String(r.code), agentName: dynSafe(String(r.name)), product: dynSafe(String(r.titleTh)), slots: String(r.slots), qty: String(r.qty), used: String(r.used), usedPct: baht(r.usedBp), holding: String(r.held), returned: String(r.returned), released: String(r.released), dueBack: String(r.dueBack), left: String(r.left), publicSeats: r.publicSeats === null ? "" : String(r.publicSeats) })), "แถว"); ok(c.rows.some((r) => r.usedPct === ""), "ไม่มีแถวอัตราว่าง"); eq((await csv({ ...MAR, basis: "booked", tab: "quota" }, "oa", ATQ)).cells, c.cells, "วันจอง"); });
    await st("X-4", "[service] profit: 1 แถวต่อ (กลุ่ม × ช่องทาง) + แถว 'ไม่มีที่นั่งให้ปัน' · Σ คอลัมน์ต้นทุน/กำไร/ยอดขาย = ยอดรวมของ vm (ไม่มีแถวกลุ่มซ้ำ) · ทั้งช่วงไม่มีต้นทุน ⇒ ต้นทุน/กำไรว่าง", async () => {
      const c = await csv({ ...DEC, tab: "profit" }), p = await profit(DEC), t = R(p.totals), sat = (k: string) => c.rows.reduce((s, r) => s + Math.round(Number(r[k] || 0) * 100), 0); eq(c.head, HEAD.profit, "หัว"); eq([sat("cost"), sat("grossProfit"), sat("sales"), sat("commission"), sat("revenueExVat")], pick(t, ["costSatang", "grossProfitSatang", "salesSatang", "commissionCostSatang", "revenueExVatSatang"]), "Σ"); const chs = asArr(p.groups).flatMap((g) => asArr(g.channels).map((x) => ({ g: String(g.group), x }))); eq(c.rows.length, chs.length + 1, "จำนวนแถว"); const G = R(R(MSGS.th!.report).chgroup), H = R(R(MSGS.th!.report).channel);
      chs.forEach(({ g, x }, i) => eq(c.rows[i], { channelGroup: G[g], channel: H[String(x.channel)], bookings: String(x.bookings), seats: String(x.seats), sales: baht(x.salesSatang), revenueExVat: baht(x.revenueExVatSatang), commission: baht(x.commissionCostSatang), afterCommission: baht(x.afterCommissionSatang), cost: baht(x.costSatang), grossProfit: baht(x.grossProfitSatang), marginPct: baht(x.marginBp) }, `แถว ${i}`)); eq(pick(c.rows[chs.length]! as Rec, ["channelGroup", "sales", "cost", "grossProfit"]), [XT("th", "unallocated"), "", "1200.00", "-1200.00"], "ปันไม่ได้"); const z = await csv({ unitId: uA2, ...DEC, tab: "profit" }); ok(z.rows.length > 0 && z.rows.every((r) => r.cost === "" && r.grossProfit === "" && r.marginPct === ""), "ไม่มีต้นทุน");
    });
    await st("X-5", "[service] สูตรถูกกัน: ชื่อเอเจนซี่ =HYPERLINK(…) · +CB, \"ทัวร์\" · ชื่อสินค้า =1+1,\"x\" / @SUM(A1) ⇒ นำหน้าด้วย ' ทุกแท็บ · ไม่มีช่องใดขึ้นต้น = + @ หรือ - ที่ไม่ใช่ตัวเลข", async () => {
      const fs = [await csv({ unitId: uR, ...FEB, tab: "agents" }), await csv({ unitId: uC, ...DEC, tab: "commission" }), await csv({ ...MAR, tab: "quota" }, "oa", ATQ), await csv({ ...MAR, tab: "quota", locale: "en" }, "oa", ATQ), await csv({ unitId: uP, ...APR, tab: "profit" })]; for (const f of fs) for (const r of f.cells) for (const x of r) ok(!/^[=+@\t\r]/.test(x) && (!x.startsWith("-") || /^-\d+\.\d\d$/.test(x)), `สูตรหลุด ${x}`); eq([fs[0]!.rows.some((r) => r.agentName === `'=HYPERLINK("http://x.invalid","คลิก")`), fs[1]!.rows.some((r) => r.agentName === `'+CB, "ทัวร์"`), fs[2]!.rows.some((r) => r.product === `'=1+1,"x"`), fs[3]!.rows.some((r) => r.product === "'@SUM(A1)")], [true, true, true, true], "ตัวควบคุมบวก");
    });
    await st("X-6", "[service] เกินเพดาน 2,000 แถว (ค้างจ่าย 2,005): ได้ 2,000 แถวเก่าสุด · total 2005 · truncated · ชื่อไฟล์ -partial · ที่ตกคือ 5 แถวใหม่สุด · 2,000 พอดี ⇒ ไม่ partial", async () => { const F = { unitId: uC, ...DEC, tab: "commission" }; const c = await csv(F); eq([c.v.rows, c.v.total, c.v.truncated, c.v.filename, c.rows[0]!.bookingCode, c.rows[1_999]!.bookingCode], [2_000, 2_005, true, "trips-agents-commission-2026-12-28-partial.csv", "TRC-01996", "TRC-00015"], "partial"); eq(c.rows.filter((r) => /^TRC-0000[1-5]$/.test(r.bookingCode!)).length, 0, "ใหม่สุดต้องเป็นที่ตก"); await q(`UPDATE "AgentCommission" SET status = 'VOID' WHERE "bookingUnitId" = $1 AND "earnedSatang" <= 30005`, [uC]); try { const d = await csv(F); eq([d.v.rows, d.v.total, d.v.truncated, d.v.filename], [2_000, 2_000, false, "trips-agents-commission-2026-12-28.csv"], "พอดี"); } finally { await q(`UPDATE "AgentCommission" SET status = 'EARNED' WHERE "bookingUnitId" = $1`, [uC]); } });
    await st("X-7", "[service] ค้างจ่ายเกินเพดานอ่าน (caps.commissions 2) ⇒ REPORT_TOO_LARGE ไม่ใช่ไฟล์ขาด · เพดานการจองของรายงาน (caps.bookings 1) ไม่กันไฟล์ค้างจ่าย แต่กันไฟล์ agents", async () => { await deny(csvRaw({ ...DEC, tab: "commission" }, "oa", { ...AT, caps: { commissions: 2 } }), "REPORT_TOO_LARGE", "ค้างจ่าย"); await deny(csvRaw({ ...DEC, tab: "agents" }, "oa", { ...AT, caps: { bookings: 1 } }), "REPORT_TOO_LARGE", "agents"); eq((await csvRaw({ ...DEC, tab: "commission" }, "oa", { ...AT, caps: { bookings: 1 } })).ok, true, "ค้างจ่ายไม่ขึ้นกับช่วง"); });
    await st("X-8", "[service] สิทธิ์ตรงกับจอ: ไม่มีสิทธิ์ต้นทุน (rep star) ⇒ commission/profit FORBIDDEN และ agents ไม่มีคอลัมน์คอมฯ · ไม่มีสิทธิ์สมุด ⇒ ไม่มีคอลัมน์สมุดและไม่มีแถวที่มีแต่ยอดค้าง · quota ต้อง agency.quota.view · บัญชีที่ขายหลายหน่วย ค้างร้านว่างสำหรับพนักงานบางสาขา · ร้านอื่น NOT_FOUND", async () => {
      for (const u of ["rep", "star", "repl", "repq"]) for (const tab of ["commission", "profit"]) await deny(csvRaw({ ...DEC, tab }, u), "FORBIDDEN", `${u} ${tab}`); for (const u of ["rep", "repc", "repl", "star"]) await deny(csvRaw({ ...DEC, tab: "quota" }, u), "FORBIDDEN", `${u} quota`); await deny(csvRaw({ ...DEC, tab: "agents" }, "noag"), "FORBIDDEN", "noag"); await deny(csvRaw({ ...DEC, tab: "agents" }, "norep"), "FORBIDDEN", "norep"); await deny(csvRaw({ ...DEC, tab: "agents" }, "ob"), "NOT_FOUND", "ob");
      const a = await csv({ ...DEC, tab: "agents" }, "rep"), b = await csv({ ...DEC, tab: "agents" }, "repc"), c = await csv({ ...DEC, tab: "agents" }, "repl"); eq([a.head, b.head, c.head], [HEAD.agents, [...HEAD.agents, ...HEAD.cost], [...HEAD.agents, ...HEAD.ledger]], "คอลัมน์"); eq([a.v.withCost, a.v.withLedger, String(a.v.csv).includes("9450.00")], [false, false, false], "รั่ว"); eq([c.rows.find((r) => r.agentCode === CODE.BPT)?.balance, Number(c.rows.find((r) => r.agentCode === CODE.PTD)?.balance) > 0], ["", true], "OQ113"); eq([(await csv({ from: "2027-05-01", to: "2027-05-31", tab: "agents" }, "rep")).rows.length, (await csv({ from: "2027-05-01", to: "2027-05-31", tab: "agents" })).rows.length > 0], [0, true], "คำใบ้ค้าง"); eq((await csv({ ...DEC, tab: "quota" }, "repq")).rows.length > 0, true, "repq");
    });
    await st("X-9", "[service] audit trips.agency_report.exported ก่อนคืนไฟล์: ผู้กระทำ USER + ตัวกรอง + จำนวนแถว + withCost/withLedger ไม่มียอดเงิน/ชื่อ · บันทึกไม่ได้ ⇒ ไม่ได้ไฟล์ (BUSY)", async () => {
      await q(`DELETE FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.agency_report.exported'`, [tA]); await csv({ ...DEC, tab: "commission", agentId: ACC.KTH }); const au = await q<Rec>(`SELECT * FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.agency_report.exported'`, [tA]); eq(au.length, 1, "จำนวน"); const x = R(au[0]!.after); eq([au[0]!.actorType, au[0]!.actorId, au[0]!.unitId, x.tab, x.from, x.to, x.agentId, x.rows, x.total, x.truncated, x.withCost, x.locale], ["USER", USR.oa, uA, "commission", DEC.from, DEC.to, ACC.KTH, 3, 3, false, true, "th"], "audit"); ok(!/บริษัท|satang/i.test(JSON.stringify(x)), "ชื่อ/เงินใน audit");
      FAILQ = /INSERT INTO "(?:public"\.")?AuditLog"/; try { await deny(csvRaw({ ...DEC, tab: "agents" }), "BUSY", "audit ล้ม"); } finally { FAILQ = null; }
    });
    await st("X-10", "[service] ถัง 20 ครั้ง/ชม. ร่วมกับไฟล์รายงานทัวร์ (คนเดียวกัน หน่วยเดียวกัน): อินพุตผิด/ไม่มีสิทธิ์ไม่กินโควตา · ครบ ⇒ RATE_LIMITED + minutes ทั้งสองไฟล์ · คนอื่นไม่กระทบ", async () => {
      keepBucket = true; try { const RL = await tryImport("@/lib/core/rate-limit-db"); const k = `trips:report:export:${tA}:${uA}:${USR.xp}`; const cnt = async () => N((await q<Rec>(`SELECT count FROM "ChatRateBucket" WHERE key = $1`, [k]))[0]?.count ?? 0); eq(await cnt(), 0, "เริ่ม"); for (const i of [{ ...DEC, tab: "x" }, { from: "2026-12-02", to: "2026-12-01", tab: "agents" }, { ...DEC, tab: "agents", productId: "nope" }, { ...DEC, basis: "booked", tab: "profit" }, { ...DEC, tab: "agents", agentId: "a'b" }]) eq((await csvRaw(i, "xp")).ok, false, fmt(i)); eq(await cnt(), 0, "อินพุตผิดกินโควตา");
      await csv({ ...DEC, tab: "agents" }, "xp"); eq(await cnt(), 1, "คีย์ถัง"); for (let i = 0; i < 19; i++) await (RL.mod?.checkRateLimitDb as AnyFn)(k, { limit: 20, windowMs: HOUR }, AT.now.getTime()); const r = await csvRaw({ ...DEC, tab: "quota" }, "xp"); eq([r.ok, r.code, N(r.minutes) >= 1], [false, "RATE_LIMITED", true], "เต็ม"); eq((await call(T("exportTripReportCsv"), who("xp"), { unitId: uA, ...DEC }, AT)).code, "RATE_LIMITED", "ร่วมถัง"); eq((await csvRaw({ ...DEC, tab: "agents" }, "mg")).ok, true, "คนอื่น"); } finally { keepBucket = false; }
    });
    await st("X-11", "[service] อังกฤษ: หัว/สถานะ/กลุ่ม/ช่องทางไม่มีอักษรไทย (ยกเว้นชื่อที่ร้านพิมพ์) ตัวเลขเท่าไฟล์ไทย · locale แปลก/ฟิลด์เกิน/ไม่มี tab ⇒ INVALID_INPUT ไม่ throw", async () => {
      for (const [i, own] of [[{ ...DEC, tab: "agents" }, ["agentName"]], [{ ...DEC, tab: "commission" }, ["agentName"]], [{ ...DEC, tab: "quota" }, ["agentName"]], [{ ...DEC, tab: "profit" }, []]] as [Rec, string[]][]) { const e = await csv({ ...i, locale: "en" }), t = await csv(i); eq(e.head, t.head, "คอลัมน์"); ok(!/[฀-๿]/.test(Object.entries(headOf("en")).map(([, v]) => v).join("")), "หัวไทยในไฟล์อังกฤษ"); for (const r of e.rows) for (const [k, v] of Object.entries(r)) ok(own.includes(k) || !/[฀-๿]/.test(v), `${String(i.tab)} ${k}: ${v}`); const nums = (x: Csv) => x.rows.map((r) => Object.entries(r).filter(([, v]) => /^-?\d+(\.\d+)?$/.test(v))); eq(nums(e), nums(t), "ตัวเลข"); }
      for (const i of [{ ...DEC, tab: "agents", locale: "fr" }, { ...DEC, tab: "agents", x: 1 }, { ...DEC }, { ...DEC, tab: "agents", page: 2 }]) eq((await csvRaw(i)).code, "INVALID_INPUT", fmt(i)); eq((await call(expf(), who("oa"), null, AT)).code, "INVALID_INPUT", "null");
    });
    await st("X-12", "[service] ไม่มีข้อมูลคน/ความลับในไฟล์ใด: ชื่อ/เบอร์ผู้จอง · อ้างอิงเอเจนซี่ · เลขภาษี/บัญชี/ผู้ติดต่อ · ลิงก์ที่หาบัญชีไม่พบ ⇒ ชื่อ = ข้อความ 'ไม่พบบัญชี' ไม่ใช่ช่องว่าง/รหัสภายใน", async () => {
      for (const [i, o] of [[{ ...WIDE, tab: "agents" }, AT], [{ ...WIDE, tab: "commission" }, AT], [{ ...WIDE, tab: "quota" }, ATQ], [{ ...WIDE, tab: "profit" }, AT]] as [Rec, Rec][]) { const s = String((await csv(i, "oa", o)).v.csv); for (const x of [GUEST, "ลับ", "812345678", "secret-contact", "R-B03", ACC.PTD!, uA]) ok(!s.includes(x), `${String(i.tab)}: พบ ${x}`); ok(!/(^|[,"\n])(9917|8826)([,"\r]|$)/.test(s), "เลขภาษี/บัญชี"); }
      const id = (await q<{ id: string }>(`SELECT id FROM "TripBooking" WHERE "unitId" = $1 AND "linkId" IS NOT NULL AND status = 'PAID' LIMIT 1`, [uR]))[0]!.id; await q(`UPDATE "TripBooking" SET "linkId" = 'lnk_missing' WHERE id = $1`, [id]); try { const c = await csv({ unitId: uR, from: "2027-01-01", to: "2027-02-28", tab: "agents" }); eq(c.rows.filter((r) => r.agentCode === "").map((r) => [r.agentName, r.bookings]), [[XT("th", "unknownAgent"), "1"]], "ไม่พบบัญชี"); } finally { await q(`UPDATE "TripBooking" SET "linkId" = $2 WHERE id = $1`, [id, LINK.RL]); }
    });
    await st("X-13", "[service] vm.flags.exportAvailable: agents/commission/quota/profit = true ตามสิทธิ์ · เอเจนซี่ที่กรองไม่พบ ⇒ NOT_FOUND field agent ไม่มีไฟล์/ไม่มี audit", async () => { for (const tab of ["agents", "commission", "quota", "profit"]) eq(R((await vmOf({ ...DEC, tab })).flags).exportAvailable, true, tab); eq([R((await vmOf(DEC, "rep")).flags).exportAvailable, R((await vmOf({ ...DEC, tab: "commission" }, "rep")).flags).exportAvailable], [true, false], "rep"); const n = async () => (await q(`SELECT 1 FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.agency_report.exported'`, [tA])).length; const a = await n(); const r = await csvRaw({ ...DEC, tab: "agents", agentId: ACC.ZB }); eq([r.code, r.field, await n()], ["NOT_FOUND", "agent", a], "ไม่พบ"); });
  });

  // ═══════════════ N · S ═══════════════
  const countQ = async (f: () => Promise<unknown>) => { await f(); QLOG.length = 0; QLOGGING = true; try { await f(); } finally { QLOGGING = false; } return QLOG.filter((s) => !/^\s*(BEGIN|COMMIT|ROLLBACK|SET|DEALLOCATE)/i.test(s)).length; };
  const F1 = { unitId: uR, from: "2027-01-01", to: "2027-01-31" }, F10 = { unitId: uR, ...FEB };
  await group("N", "งบคิวรีแท็บ", async () => (await needTab("quota")()) ?? (await needTab("profit")()), async () => {
    await st("N-1", "[service] โควตา/กำไร: จำนวนคิวรีเท่ากันที่ 24 กับ 240 การจอง · ไม่เกิน T1.7 + 5", async () => { const base = await countQ(() => t17(F1)); for (const tab of ["quota", "profit"]) { const a = await countQ(() => vmOf({ ...F1, tab })), b = await countQ(() => vmOf({ ...F10, tab })); INFO.push(`คิวรี ${tab}: ${a}/${b} (T1.7 ${base})`); eq(a, b, tab); ok(a <= base + 5, `${tab}: ${a} > ${base} + 5`); } });
  });
  await group("NX", "งบคิวรีไฟล์", needCsv, async () => {
    await st("NX-1", "[service] ส่งออก: จำนวนคิวรีเท่ากันที่ 24 กับ 240 การจองทุกแท็บ · ไม่เกิน T1.7 + 10 (ด่าน/ถัง/audit)", async () => { await q(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`trips:%:${tA}:%`]); const base = await countQ(() => t17(F1)); for (const tab of ["agents", "commission", "quota", "profit"]) { const a = await countQ(() => csv({ ...F1, tab })), b = await countQ(() => csv({ ...F10, tab })); INFO.push(`คิวรีไฟล์ ${tab}: ${a}/${b}`); eq(a, b, tab); ok(a <= base + 10, `${tab}: ${a} > ${base} + 10`); await q(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`trips:%:${tA}:%`]); } });
  });
  await group("S", "โครง", needCsv, async () => {
    const walk = (d: string): string[] => readdirSync(join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${d}/${e.name}`] : []));
    const files = () => walk("src/lib/modules/trips").filter((f) => /\/agency-report[\w-]*\.ts$/.test(f)); const src = () => files().map((f) => [f, stripComments(read(f))] as const);
    await st("S-1", "[code] agency-report*.ts: ตัวอ่าน/แกนไม่เขียนตาราง (เขียนได้เฉพาะ auditLog.create ในไฟล์ส่งออก) · ไม่ import modules/agency · ไม่มีนาฬิกาฐาน/await ในลูป · ปันผ่าน allocateLastRemainder (ไม่มีสูตรของตัวเอง) · CSV ผ่าน reportCsv/csvCell เดิม", async () => {
      ok(files().length >= 3, `ไฟล์ ${fmt(files())}`); for (const [f, s] of src()) { const w = [...s.matchAll(/(\w+)\.(create|createMany|update|updateMany|upsert|delete|deleteMany)\s*\(/g)].map((m) => `${m[1]}.${m[2]}`).filter((x) => !/^(map|by|set|seen|url|cookies)\./i.test(x)); eq(w.filter((x) => x !== "auditLog.create"), [], `${f} เขียน`); ok(!w.length || !/\/agency-report(-core)?\.ts$/.test(f), `${f} เขียน audit ในตัวอ่าน (ชนข้อ S-1 ของ a1)`); ok(!/\b(INSERT\s+INTO|UPDATE\s+"|DELETE\s+FROM)/.test(s), `${f} SQL เขียน`); ok(!/modules\/agency/.test(s), `${f} import agency`); ok(!/\bnow\(\)|CURRENT_(DATE|TIMESTAMP)/.test(s), `${f} นาฬิกาฐาน`); ok(!/for\s*\([^)]*\)\s*\{?[^;{}]*\bawait\b/.test(s), `${f} await ในลูป`); }
      const all = src().map(([, s]) => s).join("\n"); ok(/\ballocateLastRemainder\s*\(/.test(all), "ไม่ใช้ตัวปันกลาง"); ok(/\b(reportCsv|csvCell)\s*\(/.test(all), "ไม่ใช้ตัวกันสูตรเดิม"); eq(all.match(/FROM\s+"TripBooking"/g)?.length ?? 0, 1, "อ่านการจองเองเพิ่ม (มีได้เฉพาะตัวอ่านสมุดของ a1)");
    });
    await st("S-2", "[code] action: use server · ส่งออกเฉพาะ async function · requireUnit · ไม่ส่ง opts/caps/now · ภาษาจากคุกกี้ (ไม่รับ locale จากจอ) · unitId จาก requireUnit", async () => { const f = "src/lib/modules/trips/agency-report-actions.ts", s = stripComments(read(f)); nb(s.length > 0, `ไม่มี ${f}`); ok(/^\s*["']use server["']/.test(s), "use server"); eq([...s.matchAll(/^export\s+(.*)$/gm)].map((m) => m[1]!).filter((x) => !/^async function /.test(x) && !/^type /.test(x)), [], "export"); ok(/requireUnit\s*\(/.test(s) && /LOCALE_COOKIE/.test(s) && /unitId:\s*unit\.id/.test(s), "ด่าน"); ok(!/\b(caps|now)\b\s*:/.test(s) && !/(body|input|i)\.(locale|unitId|tenantId)/.test(s), "รับค่าเกิน"); });
    await st("S-3", "[service] อ่านอย่างเดียว: ลายนิ้วมือแถวของร้านไม่เปลี่ยนหลังโหลดแท็บโควตา/กำไร + ส่งออก (ยกเว้น AuditLog/OpsEvent/ถัง)", async () => { const fp = async () => { const o: Record<string, string> = {}; for (const t of ["TripBooking", "AgentCommission", "AgentLedgerEntry", "AgentAllotment", "TripCost", "OutboxEvent", "TripDeparture"]) o[t] = String((await q<Rec>(`SELECT count(*)::text || md5(COALESCE(string_agg(x::text, '|' ORDER BY x.id), '')) AS v FROM "${t}" x WHERE x."tenantId" = $1`, [tA]))[0]?.v); return o; }; const a = await fp(); await vmOf({ ...WIDE, tab: "quota" }); await vmOf({ ...WIDE, tab: "profit" }); await csv({ ...WIDE, tab: "profit" }); eq(await fp(), a, "ข้อมูลเปลี่ยน"); });
  });
  // ═══════════════ R รอบแก้ r1 (มติผู้คุม reviews-A2.5a2-code.md · ฟิกซ์เจอร์จากผู้ตรวจโค้ด) ═══════════════
  await group("R", "รอบแก้ r1", needCsv, async () => {
    await st("R-1", "[service] m1 ไฟล์คอมฯ ของเอเจนซี่ที่ถอนหน่วยแล้ว มีการจองในหน่วยนี้แต่ไม่มีค้างจ่าย ⇒ ไฟล์ 0 แถว (จอเลือกได้) · ลิงก์ก็นับ · ตัวควบคุม: ไม่เคยขายหน่วยนี้ / ร้านอื่น / ไม่มีจริง ⇒ NOT_FOUND agent ไม่มีไฟล์", async () => {
      const set = (k: string, u: string[]) => q(`UPDATE "AgentAccount" SET "unitIds" = $2 WHERE id = $1`, [ACC[k], u]);
      await set("PTD", [uA2]); try { eq(R((await vmOf({ ...DEC, tab: "commission", agentId: ACC.PTD })).flags).exportAvailable, true, "จอ"); for (const F of [DEC, { from: "2027-05-01", to: "2027-05-31" }]) { const c = await csv({ ...F, tab: "commission", agentId: ACC.PTD }); eq([c.head, c.rows.length, c.v.total, c.v.truncated], [HEAD.commission, 0, 0, false], "0 แถว"); } } finally { await set("PTD", [uA]); }
      await set("KTH", [uA2]); const er = (await q<{ id: string; status: string }>(`SELECT id, status FROM "AgentCommission" WHERE "agentAccountId" = $1 AND "bookingUnitId" = $2 AND status IN ('PENDING', 'EARNED')`, [ACC.KTH, uA])); ok(er.length > 0, "ไม่มีคอมฯ ให้ปิด"); await q(`UPDATE "AgentCommission" SET status = 'VOID' WHERE id = ANY($1::text[])`, [er.map((x) => x.id)]);
      try { eq((await csv({ ...DEC, tab: "commission", agentId: ACC.KTH })).rows.length, 0, "ผ่านลิงก์"); } finally { await set("KTH", [uA, uA2]); for (const s of ["PENDING", "EARNED"]) await q(`UPDATE "AgentCommission" SET status = $2 WHERE id = ANY($1::text[])`, [er.filter((x) => x.status === s).map((x) => x.id), s]); }
      for (const id of [ACC.PNW, ACC.ZB, "acc_none"]) { const r = await csvRaw({ ...DEC, tab: "commission", agentId: id }); eq([r.ok, r.code, r.field, "value" in r], [false, "NOT_FOUND", "agent", false], String(id)); }
    });
    await st("R-2", "[race] m2 ยกเลิกแทรกหลังอ่านการจองก่อนอ่านโควตา ⇒ (ใช้, ที่กลาง) เป็นคู่ก่อน [1,0] หรือคู่หลัง [0,0] ห้ามคู่ผสม [0,1] · ทั้งจอและไฟล์ · ไม่มีเหตุ ERROR", async () => {
      const F = { from: "2027-04-01", to: "2027-04-01" }, n0 = await opsN(uA); const pair = (r: unknown[]) => fmt(r.map(Number)); let ran = 0;
      for (const [tag, load] of [["RS1", async () => pick(qrow(await quota(F), "PTD", "QP"), ["used", "publicSeats"])], ["RS2", async () => { const c = await csv({ ...F, tab: "quota" }, "oa", ATQ); return pick((c.rows.find((r) => r.agentCode === CODE.PTD) ?? {}) as Rec, ["used", "publicSeats"]); }]] as [string, () => Promise<unknown[]>][]) {
        await agency(tag, "PTD", DEP.Q6!, 1, 1); eq(pair(await load()), "[1,0]", `${tag} ก่อน`); HOLDQ = { re: /FROM\s+"AgentAllotment"/, run: async () => { ran++; await cancelAny(tag, BKK("2026-12-21", "10:00")); } }; let mid: string; try { mid = pair(await load()); } finally { HOLDQ = null; } ok(mid === "[1,0]" || mid === "[0,0]", `${tag} คู่ผสม ${mid}`); eq(pair(await load()), "[0,0]", `${tag} หลัง`);
      }
      eq([ran, await opsN(uA)], [2, n0], "แทรก/เหตุ");
    });
    await st("R-3", "[service] ตัวนับโควตาเพี้ยนจริง ⇒ ไม่โหลดซ้ำ: จำนวนคิวรีเกินปกติได้เฉพาะการเช็กเหตุ (≤ 1 เมื่อเคยแจ้งแล้ว) · อ่านการจองครั้งเดียว", async () => {
      const id = String((await q<Rec>(`SELECT id FROM "AgentAllotment" WHERE "slotId" = $1 AND "agentAccountId" = $2`, [DEP.Q3!.id, ACC.PTD]))[0]?.id); const count = async () => { QLOG.length = 0; QLOGGING = true; try { await quota(MAR); } finally { QLOGGING = false; } return [QLOG.filter((s) => !/^\s*(BEGIN|COMMIT|ROLLBACK|SET|DEALLOCATE)/i.test(s)).length, QLOG.filter((s) => /AS "payableJson"/.test(s)).length]; };
      await quota(MAR); const a = await count(); await q(`UPDATE "AgentAllotment" SET used = used + 4 WHERE id = $1`, [id]); try { eq(R((await quota(MAR)).totals).publicSeats, null, "null"); const b = await count(); eq([N(b[0]) - N(a[0]), a[1], b[1]], [1, 1, 1], "คิวรี"); } finally { await q(`UPDATE "AgentAllotment" SET used = used - 4 WHERE id = $1`, [id]); await q(`DELETE FROM "OpsEvent" WHERE "tenantId" = $1`, [tA]); }
    });
    await st("R-4", "[code] m3 readAgencyReport / payableRowsOf / accountsOf (ไม่มีด่านสิทธิ์ในตัว) import ได้เฉพาะ trips/agency-report*.ts — รวม import * · export จาก · import()", () => {
      const walk = (d: string): string[] => readdirSync(join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${d}/${e.name}`] : []));
      const own = (f: string, spec: string) => /(^|\/)trips\/agency-report$/.test(spec) || (f.startsWith("src/lib/modules/trips/") && /^\.{1,2}\/agency-report$/.test(spec));
      const uses = (f: string, x: string) => [...x.matchAll(/\b(?:import|export)\s*(?:type\s*)?(\{[^}]*\}|\*[^;"']*?)\s*from\s*["']([^"']+)["']/g)].some((m) => own(f, m[2]!) && (m[1]!.startsWith("*") || /\b(readAgencyReport|payableRowsOf|accountsOf)\b/.test(m[1]!))) || [...x.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)].some((m) => own(f, m[1]!));
      const t = "src/lib/modules/trips/x.ts"; eq([uses(t, `import { accountsOf } from "./agency-report";`), uses(t, `export { payableRowsOf as p } from "./agency-report";`), uses("src/app/x.ts", `import * as r from "@/lib/modules/trips/agency-report"`), uses("src/app/x.ts", `await import("@/lib/modules/trips/agency-report")`), uses(t, `export { loadAgencyReportVM } from "./agency-report";`)], [true, true, true, true, false], "ตัวควบคุม");
      const hit = walk("src").filter((f) => uses(f, stripComments(read(f)))); ok(hit.length > 0, "ไม่พบผู้ใช้เลย"); eq(hit.filter((f) => !/^src\/lib\/modules\/trips\/agency-report[\w-]*\.ts$/.test(f)), [], "ไฟล์อื่น import");
    });
    await st("R-5", "[messages] m6 หัวคอลัมน์เงินทุกหัวบอกหน่วยเงิน (บาท)/(THB) สองภาษา รวม VAT", () => { for (const [l, u] of [["th", "(บาท)"], ["en", "(THB)"]] as const) for (const k of ["sales", "vat", "revenueExVat", "commission", "afterCommission", "cancelFee", "balance", "commissionDue", "commissionVat", "cost", "grossProfit"]) ok(String(headOf(l)[k]).endsWith(u), `${l} ${k}: ${headOf(l)[k]}`); });
    await st("R-6", "[service] แถวโควตาเพี้ยน (slotId ของรอบเรา แต่เป็นของหน่วยอื่น/ร้านอื่น) 2 แถว ⇒ แท็บโควตาไม่เปลี่ยนทุกช่อง", async () => {
      const base = await quota(MAR), bad: string[] = []; try { for (const [ten, un, acc] of [[tA, uA2, ACC.PNW], [tB, uB, ACC.ZB]] as const) bad.push(await insertRow("AgentAllotment", { id: rid("bad"), tenantId: ten, agentAccountId: acc, productKind: "TRIP", slotId: DEP.Q5!.id, unitId: un, productId: PRD.QP!.id, slotDate: "2027-03-31", qty: 50, used: 0, held: 0, returnedToPublic: 0, releaseAt: BKK("2027-03-28", "08:00"), updatedAt: new Date() })); eq(bad.length, 2, "แถวเพี้ยน"); eq(await quota(MAR), base, "โควตา"); } finally { await q(`DELETE FROM "AgentAllotment" WHERE id = ANY($1::text[])`, [bad]); }
    });
    await st("R-7", "[service] 2,005 เอเจนซี่: ไฟล์ = ทุกหน้าของจอต่อกันตามลำดับ (40 หน้าแรก) · ตัดที่ 2,000 + total + -partial · หน้า 41 มี 5 แถว · รอบไม่ซ้ำ 1", async () => {
      const d = await mkDep("YY", "C", "2027-08-05"), pre = rid("yy"), cs = (await cols("AgentAccount")).map((c) => c.column_name); await q(`INSERT INTO "AgentIdentity" (id, "displayName", "publicCode", status, "updatedAt") SELECT $1 || 'i' || g, $2 || ' y' || g, 'AG-' || translate(upper(lpad(to_hex(g), 6, '0')), '01', 'XY'), 'ACTIVE', now() FROM generate_series(1, 2005) g`, [pre, IDN_MARK]);
      const ov: Record<string, string> = { id: `$2 || 'a' || g`, identityId: `$2 || 'i' || g`, partyId: `$2 || 'p' || g`, code: `'Y' || lpad(g::text, 5, '0')`, unitIds: `ARRAY[$3]::text[]` }; await q(`INSERT INTO "AgentAccount" (${cs.map((c) => `"${c}"`).join(", ")}) SELECT ${cs.map((c) => ov[c] ?? `t."${c}"`).join(", ")} FROM "AgentAccount" t, generate_series(1, 2005) g WHERE t.id = $1`, [ACC.IDL, pre, uC]);
      await q(`INSERT INTO "AgentAllotment" (id, "tenantId", "agentAccountId", "productKind", "slotId", "unitId", "productId", "slotDate", qty, "releaseAt", "updatedAt") SELECT $1 || 'q' || g, $2, $1 || 'a' || g, 'TRIP', $3, $4, $5, '2027-08-05', 1 + g % 3, '2027-08-01', now() FROM generate_series(1, 2005) g`, [pre, tA, d.id, uC, PRD.C!.id]);
      const F = { unitId: uC, from: "2027-08-01", to: "2027-08-31" }; const c = await csv({ ...F, tab: "quota" }); eq([c.v.rows, c.v.total, c.v.truncated, c.v.filename], [2_000, 2_005, true, "trips-agents-quota-2027-08-01-2027-08-31-partial.csv"], "partial");
      for (const page of [1, 2, 40, 41]) { const b = await quota({ ...F, page }); eq([b.total, b.pageCount, b.page, asArr(b.rows).length, R(b.totals).slots], [2_005, 41, page, page === 41 ? 5 : 50, 1], `หน้า ${page}`); if (page <= 40) eq(asArr(b.rows).map((r) => [r.code, String(r.qty)]), c.rows.slice((page - 1) * 50, page * 50).map((r) => [r.agentCode, r.qty]), `แถวหน้า ${page}`); }
    });
    await st("R-8", "[service] ชื่อขึ้นต้น/มีแท็บ CR LF แล้วตามด้วยสูตร ⇒ กันสูตรแล้ว ไม่แตกแถว ไม่มีอักขระควบคุมในไฟล์", async () => {
      const n = (await csv({ ...DEC, tab: "agents" })).rows.length; try { for (const [name, want] of [["\t=1+1", "'=1+1"], ["\r\n=cmd|' /C calc'!A0", "'=cmd|' /C calc'!A0"], ["\r@SUM(A1)", "'@SUM(A1)"], ["\n-5+cmd", "'-5+cmd"], ['ก "ข", ค\r\nสอง', 'ก "ข", ค  สอง']] as const) { await q(`UPDATE "AgentAccount" SET "legalName" = $2 WHERE id = $1`, [ACC.BPT, name]); for (const [i, o] of [[{ ...DEC, tab: "agents" }, AT], [{ ...MAR, tab: "quota" }, ATQ]] as [Rec, Rec][]) { const c = await csv(i, "oa", o); eq(c.rows.find((r) => r.agentCode === CODE.BPT)?.agentName, want, fmt(name)); if (i.tab === "agents") eq(c.rows.length, n, "จำนวนแถว"); ok(!/[\u0000-\u0009\u000b\u000c\u000e-\u001f]/.test(String(c.v.csv)), "อักขระควบคุม"); } } } finally { await q(`UPDATE "AgentAccount" SET "legalName" = 'บริษัททดสอบ BPT' WHERE id = $1`, [ACC.BPT]); }
    });
    await st("R-9", "[action] กด exportAgencyReportCsvAction จริงในขอบเขตคำขอของ Next (เซสชันจริง): สิทธิ์ต่อแท็บ · หน่วยอื่น · ฟิลด์แถม (unitId tenantId locale caps now) ไม่มีผล · ภาษาจากคุกกี้ · อินพุตเสีย ⇒ INVALID_INPUT", async () => {
      const W = R((await tryImport("next/dist/server/app-render/work-async-storage.external.js")).mod).workAsyncStorage, U = R((await tryImport("next/dist/server/app-render/work-unit-async-storage.external.js")).mod).workUnitAsyncStorage, RC = R((await tryImport("next/dist/server/web/spec-extension/cookies.js")).mod).RequestCookies; ok(W && U && typeof RC === "function", "ตั้งขอบเขตคำขอของ Next ไม่ได้");
      const act = (await tryImport("@/lib/modules/trips/agency-report-actions")).mod?.exportAgencyReportCsvAction as AnyFn; ok(typeof act === "function", "ไม่มี action"); const sha = (await tryImport("@/lib/core/hash")).mod?.sha256 as AnyFn; const cname = (await tryImport("@/lib/env")).mod?.secureCookies === false ? "shark_session" : "__Host-shark_session"; const tok: Record<string, string> = {};
      const slugOf = async (u: string) => String((await q<Rec>(`SELECT slug FROM "BusinessUnit" WHERE id = $1`, [u]))[0]!.slug); const slug = await slugOf(uA);
      const as = async (u: string, input: unknown, lang?: string, s = slug): Promise<Rec> => {
        if (!tok[u]) { const t = `a25a2ac${randomBytes(24).toString("hex")}`; await insertRow("Session", { id: rid("ss"), userId: USR[u], tokenHash: String(sha(t)), idleExpiresAt: new Date(Date.now() + DAY), expiresAt: new Date(Date.now() + DAY), createdAt: new Date() }); tok[u] = t; }
        await q(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`trips:report:export:${tA}:%`]); const path = `/app/u/${s}/trips/agents/reports`; const h = new Headers({ cookie: `${cname}=${tok[u]}; shark_tenant=${u === "ob" ? tB : tA}${lang ? `; LOCALE=${lang}` : ""}` }); const jar = new (RC as new (x: Headers) => unknown)(h);
        const ws = { route: path, page: `${path}/page`, forceStatic: false, dynamicShouldError: false, isStaticGeneration: false, fallbackRouteParams: null, incrementalCache: {}, pendingRevalidatedTags: [] }, us = { type: "request", phase: "action", implicitTags: [], cookies: jar, mutableCookies: jar, userspaceMutableCookies: jar, headers: h, draftMode: undefined, rootParams: {}, url: { pathname: path, search: "" } };
        const run = (als: unknown, store: unknown, g: () => unknown) => (R(als).run ? (als as { run: (a: unknown, b: () => unknown) => unknown }).run(store, g) : g()); try { return R(await run(W, ws, () => run(U, us, () => act(s, input)))); } catch (e) { return { ok: "THROW", e: errMsg(e) }; }
      };
      const own = await as("oa", { ...DEC, tab: "agents" }); eq([own.ok, parse(String(R(own.value).csv))[0]!.length], [true, 17], `เจ้าของ ${fmt(own)}`); for (const tab of ["commission", "profit", "quota"]) { const r = await as("rep", { ...DEC, tab }); eq([r.ok, r.code, "value" in r], [false, "FORBIDDEN", false], `rep ${tab}`); eq((await as("oa", { ...DEC, tab })).ok, true, `oa ${tab}`); } for (const u of ["norep", "noag"]) eq((await as(u, { ...DEC, tab: "agents" })).code, "FORBIDDEN", u);
      const r = await as("rep", { ...DEC, tab: "agents", unitId: uB, tenantId: tB, locale: "en", caps: { bookings: 1 }, now: 1 }), h = parse(String(R(r.value).csv))[0]!; eq([r.ok, h.length, h[0], R(r.value).withCost], [true, HEAD.agents.length, headOf("th").agentCode, false], "ฟิลด์แถม"); eq(parse(String(R((await as("oa", { ...DEC, tab: "agents" }, "en")).value).csv))[0]![0], headOf("en").agentCode, "en"); eq((await as("oa", { ...DEC, tab: "agents" }, "zz")).ok, true, "คุกกี้มั่ว");
      for (const bad of [null, [], "x", {}, { tab: ["agents"] }, { tab: "agents", agentId: { $ne: 1 } }, { tab: "__proto__" }, { tab: "agents", from: 5 }]) { const x = await as("oa", bad); eq([x.ok, x.code], [false, "INVALID_INPUT"], fmt(bad)); } for (const x of [await as("oa", { ...DEC, tab: "agents" }, undefined, await slugOf(uB)), await as("mg", { ...DEC, tab: "agents" }, undefined, await slugOf(uA2))]) ok(x.ok !== true && !("value" in x), `หน่วยอื่น ${fmt(x)}`);
    });
    await st("R-10", "[service] แท็บโควตา (อ่านสินค้า/เขตเวลา/VAT เองก่อนเปิด snapshot) ได้ unit · สินค้า+ลำดับ · ช่วง · คำเตือน · ธงคอมฯ เท่าแท็บเอเจนซี่ทุกหน่วย", async () => { for (const [u, F] of [[uA, MAR], [uA, DEC], [uN, DEC], [uP, APR], [uZ, DEC]] as const) { const f = (v: Rec) => [v.unit, v.products, v.productsTotal, R(v.filter).from, R(v.filter).to, v.presets, v.warnings, R(v.flags).commissionWithVat]; eq(f(await vmOf({ unitId: u, ...F, tab: "quota" })), f(await vmOf({ unitId: u, ...F, tab: "agents" })), u); } });
    await st("R-11", "[race] เปิดแท็บโควตาพร้อมกัน 24 คำขอ (พูล 12 เส้น) ⇒ สำเร็จครบ ผลเท่ากัน (ห้ามรอการเชื่อมต่อที่สองขณะถือ transaction)", async () => { const a = await quota(MAR); for (const x of await Promise.all(Array.from({ length: 24 }, () => quota(MAR)))) eq(x, a, "ผล"); });
  });
  await group("Z", "ปิดท้าย", () => null, async () => { await st("Z-1", "[harness] ไม่มีคำขอเครือข่ายออกนอกเครื่อง", () => eq(BLOCKED, [], "ออกนอก")); });
  void uAids; void DAY; void portal; void FEE_KINDS; void ledger; void MONEY; void row; void linkSum;
  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
} finally {
  try { await pool.query(`DELETE FROM "OpsEvent" WHERE "tenantId" = ANY($1::text[])`, [tenantIds]); await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const left = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]); console.log(`  ฟิกซ์เจอร์ค้างหลังลบ: ${left[0]?.n ?? "?"} ร้าน`); } catch { /* */ }
  await appPool.end().catch(() => undefined); await pool.end().catch(() => undefined);
  globalThis.fetch = REAL_FETCH;
}
const failed = cks.filter((c) => c.res === "FAIL"); const passed = cks.length - failed.length;
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-(\d+|X)$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
const notBuilt = failed.filter((c) => c.why.includes(NB)).map((c) => c.id); const broken = failed.filter((c) => !notBuilt.includes(c.id)).map((c) => c.id);
console.log(`\n===== QC TRIPS A2.5a2 · รายงานเอเจนซี่ (โควตา + กำไรต่อช่องทาง + CSV) =====\nผ่าน ${passed}/${cks.length} · ยังไม่สร้าง ${notBuilt.length} · พัง ${broken.length}`);
for (const i of INFO) console.log(`ℹ️ ${i}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, notBuilt, failed: broken, groups: groupsOut })}`);
process.exit(exitCode);
