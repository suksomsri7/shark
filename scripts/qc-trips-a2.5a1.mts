// QC — TRIPS A2.5a1 · รายงานเอเจนซี่ฝั่งร้าน: แท็บเอเจนซี่ (ยอดขาย · อัตรายกเลิก · กระทบยอดสมุด) + แท็บคอมมิชชัน (ค้างจ่าย · ของช่วง) + งานพ่วงพอร์ทัลคอมฯ สุทธิ
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนสร้าง) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// ใบสั่ง: ledger/trips-briefs/A2.5.md (ร่าง 2) + A2.5-current.md · ผลตรวจใบ A2.5-review.md
// กลุ่ม: PC ตัวควบคุม + สมการบนตัวอ่านเดิม (จริงตั้งแต่ก่อนสร้าง) · E เอเจนซี่/สมการ · C คอมมิชชัน · B งานพ่วงพอร์ทัล · L สิทธิ์/รั่ว/แยกร้าน · R ช่วงวัน/เพดาน/เขตเวลา/สกุล · N คิวรี · S โครง · Z ปิดท้าย
// ผล: ✅ ผ่าน · 🚧 ยังไม่สร้าง (notBuilt) · ❌ พัง · โควตา/กำไร/CSV = รอบ a2 (ข้อสอบแยก qc-trips-a2.5a2) — ในชุดนี้พิสูจน์แค่นิยาม E3 E9 ที่ PC
// ฟิกซ์เจอร์หลัก = ตัวอย่างใบ §5 (13 การจอง · ธ.ค. 2569) สร้างจากทางจริง: ขายหน้าร้าน · เอเจนซี่ยืนยัน (ที่กลาง/โควตา) · ลิงก์ขาย · รับเงิน · เช็กอิน · ปิดทริป · สรุปไม่มา · ยกเลิก · ร้านยกเลิกรอบ · ใบแจ้งยอด
//   (ช่องทาง WEB/LIFF ของการจองตรงตั้งด้วย SQL หลังขาย · createdAt ตั้งด้วย SQL เพื่อฐานวันจอง) · ชุดใหญ่ (หน่วย uR) = แถว SQL 24/240 การจอง
// สัญญา (trips/agency-report.ts): loadAgencyReportVM(ctx{tenantId,actorUserId}, {unitId, from?, to?, basis?, productId?, agentId?, tab?, page?}, opts?{now, caps{departures,bookings,commissions}}) ⇒ {ok:true, vm} | {ok:false, code, message, field?}
// 🔴 ร้านชั่วคราว slug `trips-a25a1-*` · ตัวตนเอเจนซี่ `a25a1qc*` · อีเมล `trips-a25a1-*` — ลบใน finally + กวาดค้างตอนเริ่ม
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a2.5a1.mts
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

const LABEL = "qc-trips-a2.5a1";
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
const rid = (p: string) => `a25a1qc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-a25a1-";
const EMAIL_PREFIX = "trips-a25a1-";
const IDN_MARK = "a25a1qc";
const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
const key = (p = "k") => `qcA25a1${p}${hex(6)}`;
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
/** แทรกงานก่อนคิวรีสมุดของรายงาน (จำลองการแข่งกัน · X-5) */
let HOLDQ: (() => Promise<void>) | null = null;
appPool.on("connect", (client: pg.PoolClient) => {
  const cl = client as unknown as Rec; const orig = (cl.query as AnyFn).bind(client);
  cl.query = (...a: unknown[]) => { if (QLOGGING) { const x = a[0]; QLOG.push(typeof x === "string" ? x : String(R(x).text ?? "")); }
    const hq = HOLDQ; const x0 = a[0]; const tx = typeof x0 === "string" ? x0 : String(R(x0).text ?? "");
    if (hq && tx.includes('AS "sold"')) { HOLDQ = null; if (typeof a[a.length - 1] === "function") { void hq().then(() => orig(...a)); return undefined; } return hq().then(() => orig(...a)); }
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
  const uA = rid("ua"), uA2 = rid("ua2"), uN = rid("un"), uR = rid("ur"), uZ = rid("uz"), uB = rid("ub");
  const UT: Record<string, string> = { [uA]: tA, [uA2]: tA, [uN]: tA, [uR]: tA, [uZ]: tA, [uB]: tB };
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
    await insertRow("TripProduct", { id, tenantId, unitId, slug: `a25a1qc-${k}-${STAMP}`.toLowerCase(), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทดสอบ ${k}`, en: `Test ${k}` }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z"), updatedAt: new Date() });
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
      await insertRow("TripBookingItem", { id: rid("ri"), tenantId: UT[unit], unitId: unit, bookingId: id, departureId: d.id, kind: "SEAT", paxTypeId: p.adult, qty: x.pax, active: true, description: "{}", currency: "THB", taxKind: "VAT7", updatedAt: new Date() });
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
    for (const [t, k] of [[tA, "a"], [tB, "b"]] as const) { await insertRow("Tenant", { id: t, name: `ทดสอบ A2.5a1 ${k}`, slug: `${SLUG}${STAMP}-${k}`, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(t); }
    for (const u of Object.keys(UT)) await insertRow("BusinessUnit", { id: u, tenantId: UT[u], type: "TRIPS", status: "ACTIVE", name: `หน่วย ${u.slice(-5)}`, slug: `${SLUG}${u.slice(-8)}-${STAMP}`, settings: JSON.stringify({ timezone: u === uZ ? "Pacific/Auckland" : "Asia/Bangkok" }), updatedAt: new Date() });
    await mkUser(tA, "oa", "OWNER"); await mkUser(tB, "ob", "OWNER"); await mkUser(tA, "mg", "MANAGER", {}, [uA]); const RPT = { "trips.departure.view": true, "trips.report.view": true, "agency.account.view": true };
    await mkUser(tA, "rep", "STAFF", RPT); await mkUser(tA, "repc", "STAFF", { ...RPT, "trips.cost.view": true }); await mkUser(tA, "repl", "STAFF", { ...RPT, "agency.ledger.view": true }, [uA]);
    await mkUser(tA, "noag", "STAFF", { "trips.departure.view": true, "trips.report.view": true, "trips.cost.view": true }); await mkUser(tA, "norep", "STAFF", { "trips.departure.view": true, "agency.*": true }); await mkUser(tA, "star", "STAFF", { "trips.*": true, "agency.account.view": true }); await mkUser(tA, "u2", "STAFF", { ...RPT, "agency.ledger.view": true }, [uA2]);
    for (const t of [tA, tB]) await insertRow("PaymentProfile", { id: rid("pp"), tenantId: t, promptpayId: "0812345678", displayName: `ร้าน A25 ${STAMP}`, updatedAt: new Date() });
    for (const u of Object.keys(UT)) {
      const park = R(R(await S("resolveSetting")({ tenantId: UT[u] }, "trips.parkFee.table", { unitId: u })).value);
      await setV(UT[u]!, [uSet(u, "trips.tax.vatRegistered", { registered: u !== uN, thresholdSatang: 180_000_000, warnAtPct: 90 }), uSet(u, "trips.parkFee.table", { ...park, shopRates: [{ label: "เกาะราชา", adultSatang: PARK, childSatang: 30_000, diverSatang: null, effectiveFrom: "2026-11-01" }] }), uSet(u, "trips.public.bookingEnabled", true), uSet(u, "trips.pay.depositPct", 100), uSet(u, "trips.ops.autoCloseHoursAfterEnd", null), uSet(u, "trips.ops.noShowFixHours", 48)]);
    }
    for (const [k, u] of [["A", uA], ["A9", uA], ["A2", uA2], ["N", uN], ["R", uR], ["Z", uZ], ["B", uB]] as const) await mkProd(k, u);
    for (const [t, own] of [[tA, "oa"], [tB, "ob"]] as const) { const r = V(await call(T("ensureAgentTiers"), { tenantId: t, actorUserId: USR[own] }), "ensureAgentTiers"); TIER[t] = String(asArr(r.tiers).find((x) => x.code === "B")?.id ?? ""); }
    await mkAcc("PTD", tA, [uA]); await mkAcc("BPT", tA, [uA, uA2], { bp: 1_000 }); await mkAcc("KTH", tA, [uA, uA2], { bp: 1_000 }); await mkAcc("LNC", tA, [uA], { bp: 1_000, vat: true }); await mkAcc("IDL", tA, [uA]); await mkAcc("PNW", tA, [uA2]); await mkAcc("AV", tA, [uN], { vat: true, bp: 1_000 });
    await mkAcc("RX", tA, [uR]); await mkAcc("RY", tA, [uR]); await mkAcc("RI", tA, [uR], { name: `=HYPERLINK("http://x.invalid","คลิก")` }); await mkAcc("RL", tA, [uR]); await mkAcc("ZB", tB, [uB]);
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

  // ═══════════════ PC ═══════════════
  await group("PC", "ตัวควบคุม + สมการของใบบนตัวอ่านเดิม (จริงก่อนสร้าง)", () => null, async () => {
    await st("PC-1", "[service] ฟิกซ์เจอร์ §5 จากทางจริงให้เลขคิดมือที่หน้ารายงานทัวร์ T1.7: ที่นั่ง 37 · ยอดขาย 12,775,000 · ก่อน VAT 11,939,252 · คอมฯ 1,295,000 · ต้นทุน 4,070,050 · กำไร 6,574,202", async () => {
      const t = R((await t17()).totals); eq(pick(t, ["seats", "salesSatang", "revenueExVatSatang", "commissionCostSatang", "costSatang", "grossProfitSatang", "bookings", "cancelledBookings", "pendingRefundBookings"]), [37, 12_775_000, 11_939_252, 1_295_000, 4_070_050, 6_574_202, 11, 1, 0], "T1.7");
      eq(await Promise.all(["B05", "B06", "B09", "B10", "B11", "B12", "B13"].map(async (k) => (await bk(B[k]!)).status)), ["NO_SHOW", "TRAVELLED", "CANCELLED", "NO_SHOW", "CONFIRMED", "PAID", "CONFIRMED"], "สถานะ");
    });
    await st("PC-2", "[service] E2: กลุ่มช่องทางของ T1.7 = ตรง 3,150,000 (9 ที่) · ลิงก์ 1,575,000 (5) · เอเจนซี่ 8,050,000 (23)", async () => {
      const g = asArr(R((await t17({ tab: "channel" })).channelsTab).groups); const f = (k: string) => pick(g.find((x) => x.group === k) ?? {}, ["seats", "salesSatang", "commissionCostSatang"]);
      eq([f("DIRECT"), f("LINK"), f("AGENT")], [[9, 3_150_000, 0], [5, 1_575_000, 175_000], [23, 8_050_000, 1_120_000]], "กลุ่ม");
    });
    await st("PC-3", "[db] E4 ต่อการจองที่เอเจนซี่เก็บเงิน LIVE: payable − เก็บแทน = CHARGE · เก็บแทน = CHARGE_PASS_THROUGH · คอมฯ = −COMMISSION_NETTED · VAT คอมฯ = −COMMISSION_VAT (รวมหน่วยไม่จด VAT)", async () => {
      needFx(); for (const k of ["B03", "B04", "B07", "B10", "B11", "N1L", "E1B"]) { const b = await bk(B[k]!); const p = await payableOf(B[k]!); eq([await ledger([B[k]!], ["CHARGE"]), await ledger([B[k]!], ["CHARGE_PASS_THROUGH"]), -(await ledger([B[k]!], ["COMMISSION_NETTED"])), -(await ledger([B[k]!], ["COMMISSION_VAT"])) + 0], [p - N(b.passThroughSatang), N(b.passThroughSatang), N(b.commissionSatang), N(b.commissionVatSatang)], k); }
      ok(N((await bk(B.N1L!)).commissionVatSatang) > 0, "ฟิกซ์เจอร์ AV ต้องมี VAT คอมฯ");
    });
    await st("PC-4", "[db] E5: CHARGE ในสมุดของชุดการจอง ธ.ค. = 8,050,000 + ยกเลิก 700,000 + รอบร้านยกเลิก 700,000 = 9,450,000 · ค่ายกเลิก B09 = 350,000 (หลังหักคอมฯ/ภาษีครบวง)", async () => {
      needFx(); eq([await ledger(["B03", "B04", "B07", "B10", "B11"].map((k) => B[k]!), ["CHARGE"]), await ledger([B.B09!], ["CHARGE"]), await ledger([B.B13!], ["CHARGE"]), await ledger([B.B09!], FEE_KINDS)], [8_050_000, 700_000, 700_000, 350_000], "สมุด");
    });
    await st("PC-5", "[service] E6: ใบแจ้งยอด PTD (ทุกการจองอยู่ในหน่วยเดียว ผูกใบครบ): Σ sales = CHARGE 7,000,000 · เก็บแทน/คอมฯ/WHT = Σ แถวชนิดนั้น · cancelled ของใบ + ชุด CHARGE ของ B09 = ค่ายกเลิก", async () => {
      needFx(); const s = (await q<Rec>(`SELECT * FROM "AgentStatement" WHERE "agentAccountId" = $1 AND status NOT IN ('DRAFT','VOID')`, [ACC.PTD])); eq(s.length, 1, "ใบ"); const x = s[0]!; const ids = ["B03", "B07", "B09", "B11"].map((k) => B[k]!);
      eq([N(x.salesSatang), N(x.passThroughSatang), N(x.commissionSatang), N(x.commissionVatSatang), N(x.whtSatang)], [7_000_000, await ledger(ids, ["CHARGE_PASS_THROUGH"]), -(await ledger(ids, ["COMMISSION_NETTED"])), 0, await ledger(ids, ["WHT_GROSSUP"])], "บรรทัดใบ");
      eq(N(x.cancelledSatang) + await ledger([B.B09!], ["CHARGE", "CHARGE_PASS_THROUGH", "COMMISSION_NETTED", "COMMISSION_VAT", "WHT_GROSSUP"]), 350_000, "ค่ายกเลิก");
    });
    await st("PC-6", "[service] E7: AgentBalance = agencyAging.balanceSatang = Σ สมุดทั้งบัญชี (PTD · BPT ขายสองหน่วย)", async () => {
      needFx(); const a = await call(T("agencyAging"), who("oa"), {}, { now: new Date(Date.now() + 25 * DAY) }); ok(a.ok === true, fmt(a));
      for (const k of ["PTD", "BPT"]) { const h = N((await q<Rec>(`SELECT "balanceSatang"::text AS b FROM "AgentBalance" WHERE "agentAccountId" = $1`, [ACC[k]]))[0]?.b); const l = N((await q<Rec>(`SELECT sum("amountSatang")::text AS s FROM "AgentLedgerEntry" WHERE "agentAccountId" = $1`, [ACC[k]]))[0]?.s); eq([h, N(asArr(a.rows).find((r) => r.agentAccountId === ACC[k])?.balanceSatang)], [l, l], k); ok(l > 0, k); }
    });
    await st("PC-7", "[db] E8: แถว EARNED ของลิงก์ earnedSatang = คอมฯ ที่มีผลตอนอ่าน (B05 ไม่มาจ่ายบางส่วน · B06) — B05 = 14,939 (รับ 175,000 ระบบแบ่งเป็นเก็บแทน 25,610 ตามสัดส่วน ⇒ ฐานคอมฯ 149,390 ไม่ใช่ 175,000)", async () => {
      needFx(); const v = V(await call(T("linkResults"), who("oa"), { agentAccountId: ACC.KTH, from: "2020-01-01", to: "2030-12-31" }), "linkResults"); for (const [k, e] of [["B05", 14_939], ["B06", 70_000]] as const) { const c = await comm(B[k]!); eq([c.status, N(c.earnedSatang), N(asArr(v.rows).find((r) => r.bookingId === B[k])?.effectiveCommissionSatang)], ["EARNED", e, e], k); }
    });
    await st("PC-8", "[db] E9: ทุกแถวโควตาของหน่วย qty = used + held + returned + (คืนแล้ว ? releasedQty : เหลือ/รอคืน) ทั้งก่อนและหลังระบบคืน (ปล่อยจริง D3) · used = ที่นั่งจากโควตาที่ยังไม่ยกเลิก · ยกเลิก B09 คืนเข้าโควตา", async () => {
      needFx(); const rows = async () => q<Rec>(`SELECT * FROM "AgentAllotment" WHERE "unitId" = $1`, [uA]); const chk = async () => { for (const a of await rows()) { const rest = a.releasedAt ? N(a.releasedQty) : N(a.qty) - N(a.used) - N(a.held) - N(a.returnedToPublic); eq(N(a.used) + N(a.held) + N(a.returnedToPublic) + rest, N(a.qty), String(a.id)); ok(rest >= 0 && a.releaseAt !== null, "ค่าลบ/ไม่มี releaseAt"); } };
      await chk(); const u = async (d: string, k: string) => N((await q<Rec>(`SELECT used FROM "AgentAllotment" WHERE "slotId" = $1 AND "agentAccountId" = $2`, [DEP[d]!.id, ACC[k]]))[0]?.used); eq([await u("D1", "PTD"), await u("D1", "BPT"), await u("D2", "PTD"), await u("D3", "PTD")], [6, 3, 8, 4], "used");
      V(await inTx(tA, uA, (tx) => T("releaseAllotmentsInTx")(tx, staff(uA, BKK("2026-12-23", "08:00")), { departureId: DEP.D3!.id, mode: "DUE" }) as Promise<unknown>), "คืน D3"); await chk(); eq((await rows()).filter((a) => a.releasedAt).map((a) => N(a.releasedQty)), [2], "หมดเวลา");
    });
    await st("PC-9", "[pure] E3: ปันต้นทุน D1/D2 ตามที่นั่ง LIVE (allocateLastRemainder · เรียง createdAt,id) ผลรวม = ต้นทุนรอบทุกสตางค์ ในทุกลำดับ · ต้นทุน 1 สตางค์/3 คน ลงรายเดียว", async () => {
      const MM = await tryImport("@/lib/modules/trips/money-math"); const al = MM.mod?.allocateLastRemainder as AnyFn; const sum = (x: unknown) => (x as number[]).reduce((a, b) => a + b, 0);
      eq(al(2_150_000, [4, 2, 6, 3, 1]), [537_500, 268_750, 806_250, 403_125, 134_375], "D1"); eq(al(1_800_050, [2, 8, 3, 2]), [240_007, 960_027, 360_010, 240_006], "D2"); for (const c of [1, 2, 7, 1_000_001]) for (const w of [[1, 1, 1], [3, 0, 2], [7, 5, 3, 1, 1, 1, 1]]) { const r = al(c, w) as number[]; eq(sum(r), c, `${c}/${fmt(w)}`); ok(r.every((x, i) => x >= 0 && (w[i]! > 0 || x === 0)), "ลบ/น้ำหนัก 0"); }
      eq(al(500, [0, 0]), [0, 500], "Σน้ำหนัก 0 เทลงบรรทัดสุดท้าย ⇒ ผู้เรียกห้ามเรียก (แถวปันไม่ได้)");
    });
    await st("PC-10", "[service] ชุดขอบ ม.ค.: คำขอคืนเงินเปิด ⇒ T1.7 รอคืนเงิน (สถานะการจองยัง PAID) · ลิงก์ในรอบที่ร้านยกเลิก (จ่ายแล้ว) ⇒ รอคืนเงิน · ตรงยกเลิกเก็บ 50% ⇒ ยอดขายส่วนที่เก็บ · ที่นั่งรวมของ T1.7 นับ 'รอคืนเงิน' ด้วย แต่แท็บช่องทางไม่นับ", async () => {
      const a = await t17(JAN), c = asArr(R((await t17({ ...JAN, tab: "channel" })).channelsTab).groups).reduce((s, g) => s + N(g.seats), 0); const t = R(a.totals); eq([(await bk(B.X2R!)).status, (await bk(B.X2C!)).status, (await bk(B.X2D!)).status], ["PAID", "CANCELLED", "CANCELLED"], "สถานะ"); eq(pick(t, ["pendingRefundBookings", "cancelledBookings"]), [2, 2], "จำนวน"); eq(N(t.seats) - c, 3, "ที่นั่งรอคืนเงิน");
    });
  });

  await group("PCG", "ORACLE-EDIT 1: ตัวเฝ้าสมุดทำงานจริง", () => null, async () => {
    await st("PCG-1", "[db] ฟิกซ์เจอร์ไม่มีค่าคงที่สมุดผิด · หัวสมุดเพี้ยน 1 สตางค์ ⇒ ตัวเฝ้าเห็น (ตัวควบคุมบวก) · คืนค่าแล้วสะอาด", async () => { needFx(); eq(await ledgerViol(INV_TIDS), [], "ฟิกซ์เจอร์"); const bump = (n: number) => q(`UPDATE "AgentBalance" SET "balanceSatang" = "balanceSatang" + $2 WHERE "agentAccountId" = $1`, [ACC.PTD, n]); await bump(1); try { ok((await ledgerViol(INV_TIDS)).some((v) => v.includes(ACC.PTD!)), "ตัวเฝ้าไม่เห็น"); } finally { await bump(-1); } eq(await ledgerViol(INV_TIDS), [], "คืนค่า"); });
  });
  // ═══════════════ E ═══════════════
  await group("E", "แท็บเอเจนซี่ + สมการ", () => null, async () => {
    await st("E-1", "[service] เลขคิดมือ §5 ต่อเอเจนซี่ (PTD BPT KTH) · รวม · ไม่ผ่านเอเจนซี่ · ค่าเริ่ม = เดือนนี้ตามวันเดินทาง แท็บเอเจนซี่", async () => {
      const v = await vmOf(); eq(pick(R(v.filter), ["from", "to", "basis", "tab", "agentId", "productId"]), [DEC.from, DEC.to, "travel", "agents", null, null], "ค่าเริ่ม"); const a = R(v.agents);
      eq(pick(row(v, "PTD"), MONEY), [3, 18, 6_300_000, 412_150, 5_887_850, 945_000], "PTD"); eq(pick(row(v, "BPT"), MONEY), [2, 5, 1_750_000, 114_486, 1_635_514, 175_000], "BPT"); eq(pick(row(v, "KTH"), MONEY), [3, 5, 1_575_000, 103_037, 1_471_963, 175_000], "KTH");
      eq(pick(R(a.totals), MONEY), [8, 28, 9_625_000, 629_673, 8_995_327, 1_295_000], "รวม"); eq(pick(R(a.direct), ["bookings", "seats", "salesSatang"]), [3, 9, 3_150_000], "ตรง"); eq([a.grandSalesSatang, a.shareBp], [12_775_000, mulDivHalfUp(9_625_000, 10_000, 12_775_000)], "ทั้งหมด"); eq(N(R(a.totals).afterCommissionSatang), 7_700_327, "หลังหักคอมฯ");
    });
    await st("E-2", "[service] ยกเลิก/ไม่มา/รอปิดยอด: PTD ยกเลิก 1 (2500 bp) · BPT ไม่มา 1 · held 1 (0 bp) · KTH ไม่มา 1 · รวม 1/10 = 1000 bp · via", async () => {
      const v = await vmOf(DEC); const ks = ["cancelled", "held", "pendingRefund", "noShow", "cancelRateBp"]; eq([pick(row(v, "PTD"), ks), pick(row(v, "BPT"), ks), pick(row(v, "KTH"), ks), pick(R(R(v.agents).totals), ks)], [[1, 0, 0, 0, 2_500], [0, 1, 0, 1, 0], [0, 0, 0, 1, 0], [1, 1, 0, 2, 1_000]], "นับ"); eq([row(v, "PTD").via, row(v, "KTH").via], [{ portal: true, link: false }, { portal: false, link: true }], "via");
    });
    await st("E-3", "[service] ค่ายกเลิกในสมุดแยกช่อง: PTD 350,000 · อื่น 0 · ไม่อยู่ในยอดขาย · แบบจ่ายทันที (มีแถว PAYMENT ของการจอง) ค่ายกเลิกยัง 350,000 ไม่หักเงินที่จ่ายมา", async () => { const v = await vmOf(DEC); eq(row(await vmOf({ ...DEC, unitId: uA2 }), "PNW").feeSatang, 350_000, "จ่ายทันที"); ok((await ledger([B.E2P!], ["PAYMENT"])) < 0, "ฟิกซ์เจอร์ไม่มี PAYMENT"); eq([row(v, "PTD").feeSatang, row(v, "BPT").feeSatang, row(v, "KTH").feeSatang, R(R(v.agents).totals).feeSatang], [350_000, 0, 0, 350_000], "ค่ายกเลิก"); });
    await st("E-4", "[service] เรียงยอดขายมาก→น้อย · เอเจนซี่ไม่มีการจองและไม่มียอดค้าง = ไม่มีแถว นับใน idleActiveAgents (IDL LNC = 2)", async () => { const v = await vmOf(DEC); eq(asArr(R(v.agents).rows).map((r) => r.agentId), [ACC.PTD, ACC.BPT, ACC.KTH], "ลำดับ"); eq(R(v.agents).idleActiveAgents, 2, "ไม่มีการจอง"); });
    const E1 = async (i: Rec, unit = uA) => { const v = await vmOf({ unitId: unit, ...i }), t = R((await t17({ unitId: unit, ...i })).totals), a = R(v.agents), d = R(a.direct), tt = R(a.totals); const add = (k: string) => asArr(a.rows).reduce((s, r) => s + N(r[k]), 0);
      for (const k of [...MONEY, "cancelled", "pendingRefund"]) { eq(add(k), N(tt[k]), `Σ แถว = totals ${k}`); eq(add(k) + N(d[k]), N(t[({ cancelled: "cancelledBookings", pendingRefund: "pendingRefundBookings" } as Record<string, string>)[k] ?? k]), `E1 ${k} ${fmt(i)}`); } };
    await st("E-5", "[service] E1 ฐานวันเดินทาง: Σ เอเจนซี่ + ไม่ผ่านเอเจนซี่ = totals ของ T1.7 ทุกช่อง — ธ.ค. · ม.ค. (รอคืนเงิน/ยกเลิกเก็บบางส่วน) · ทั้งปี · กรองสินค้า", async () => { await E1(DEC); await E1(JAN); await E1(WIDE); await E1({ ...WIDE, productId: PRD.A9!.id }); });
    await st("E-6", "[service] E1 ฐานวันจอง (พ.ย. · ธ.ค.)", async () => { await E1({ ...DEC, basis: "booked" }); await E1({ from: "2026-11-01", to: "2026-11-30", basis: "booked" }); });
    await st("E-7", "[service] E1 ชุดใหญ่ 240 การจอง 12 รอบ + ต่อบัญชีตรงตัวคิดอิสระจากแถวที่สร้าง (ยอดขาย · คอมฯ · ที่นั่ง · ยกเลิก)", async () => {
      const F = { from: "2027-02-01", to: "2027-02-28" }; await E1(F, uR); const v = await vmOf({ unitId: uR, ...F }); for (const k of ["RX", "RY", "RI"]) { const xs = RAW["02"]!.filter((x) => x.agent === ACC[k]); const l = xs.filter((x) => x.status !== "CANCELLED"); const s = (f: (x: Raw) => number) => l.reduce((t, x) => t + f(x), 0); eq(pick(row(v, k), [...MONEY, "cancelled"]), [l.length, s((x) => x.pax), s((x) => x.gross - x.pt), s((x) => x.vat), s((x) => x.gross - x.pt - x.vat), s((x) => x.C), xs.length - l.length], k); }
    });
    await st("E-8", "[service] ตัวกรองเอเจนซี่: เหลือแถวเดียว · totals = แถวนั้น · direct null · ยอดขายทั้งหมดยังเป็นของทั้งช่วง (ส่วนแบ่งไม่เปลี่ยน)", async () => { const v = await vmOf({ ...DEC, agentId: ACC.PTD }), a = R(v.agents); eq([asArr(a.rows).map((r) => r.agentId), pick(R(a.totals), MONEY), a.direct, a.grandSalesSatang, a.shareBp], [[ACC.PTD], [3, 18, 6_300_000, 412_150, 5_887_850, 945_000], null, 12_775_000, mulDivHalfUp(6_300_000, 10_000, 12_775_000)], "กรอง"); });
    await st("E-9", "[service] E5/E6 กระทบยอด: 8,050,000 + 700,000 + 700,000 = 9,450,000 = ออกใบแล้ว 7,000,000 (PTD) + ยังไม่ออก 2,450,000 · ส่วนต่าง 0 · ไม่มีเหตุ ops", async () => { const v = await vmOf(DEC); eq(R(v.agents).reconcile, { liveSalesSatang: 8_050_000, cancelledChargeSatang: 700_000, heldChargeSatang: 700_000, ledgerChargeSatang: 9_450_000, billedSatang: 7_000_000, unbilledSatang: 2_450_000, diffSatang: 0 }, "กระทบยอด"); eq((await q(`SELECT 1 FROM "OpsEvent" WHERE "tenantId" = $1 AND source = 'trips.agency_report' AND (message || COALESCE(detail, '')) LIKE $2`, [tA, `%${uA}%`])).length, 0, "ops"); });
    await st("E-10", "[service] ตัวกลายพันธุ์ข้อมูล: เก็บแทนของการจอง LIVE/ยกเลิก/held ทีละใบเพี้ยน 1 สตางค์ ⇒ diffSatang = +1 ทุกกรณี (ส่วนยกเลิก/held ต้องคิดจากการจอง ไม่ใช่จากสมุด) · โหลดซ้ำ ⇒ เหตุ ERROR (source trips.agency_report · มี unitId) ครั้งเดียวต่อหน่วยต่อวัน · คืนค่าแล้ว 0", async () => {
      svc(); needFx(); for (const k of ["B03", "B09", "B13"]) { await q(`UPDATE "TripBooking" SET "passThroughSatang" = "passThroughSatang" - 1 WHERE id = $1`, [B[k]]); try { eq([N(R(R((await vmOf(DEC)).agents).reconcile).diffSatang), N(R(R((await vmOf(DEC)).agents).reconcile).diffSatang)], [1, 1], k); } finally { await q(`UPDATE "TripBooking" SET "passThroughSatang" = "passThroughSatang" + 1 WHERE id = $1`, [B[k]]); } }
      const ev = await q<Rec>(`SELECT level, message, detail FROM "OpsEvent" WHERE "tenantId" = $1 AND source = 'trips.agency_report' AND (message || COALESCE(detail, '')) LIKE $2`, [tA, `%${uA}%`]); eq(ev.map((e) => e.level), ["ERROR"], "ครั้งเดียว"); ok(!/\d{3},\d{3}|HYPERLINK/.test(fmt(ev)), "มีเลขเงินในเหตุ"); eq(N(R(R((await vmOf(DEC)).agents).reconcile).diffSatang), 0, "คืนค่า");
    });
    await st("E-11", "[service] E7 ค้างร้านตอนนี้ = หัวสมุดทั้งบัญชีทุกหน่วย (BPT รวมหน่วยสอง) · KPI = Σ ยอดบวกของทุกบัญชีที่รับหน่วยนี้ ไม่ขึ้นกับช่วงวัน (ช่วงว่างยังเท่าเดิม และแถวยังอยู่) · KTH 0", async () => {
      const b = async (k: string) => N((await q<Rec>(`SELECT "balanceSatang"::text AS b FROM "AgentBalance" WHERE "agentAccountId" = $1`, [ACC[k]]))[0]?.b); const v = await vmOf(DEC), w = await vmOf({ from: "2027-05-01", to: "2027-05-31" }); const all = (await b("PTD")) + (await b("BPT"));
      eq([row(v, "PTD").balanceSatang, row(v, "BPT").balanceSatang, row(v, "KTH").balanceSatang, R(R(v.agents).totals).balanceSatang, R(R(w.agents).totals).balanceSatang, R(v.flags).balanceComplete], [await b("PTD"), await b("BPT"), 0, all, all, true], "ยอด"); eq([asArr(R(w.agents).rows).length, R(w.agents).idleActiveAgents, R(R(w.agents).totals).cancelRateBp], [2, 5, null], "ช่วงว่าง");
    });
    await st("E-12", "[service] ลิงก์ที่หาบัญชีไม่พบ ⇒ แถว agentId null (ไม่ตกหาย ไม่ไปอยู่ 'ไม่ผ่านเอเจนซี่') · ผลรวมยังเท่า T1.7", async () => {
      svc(); needFx(); const id = (await q<{ id: string }>(`SELECT id FROM "TripBooking" WHERE "unitId" = $1 AND "linkId" IS NOT NULL AND status = 'PAID' LIMIT 1`, [uR]))[0]!.id; await q(`UPDATE "TripBooking" SET "linkId" = 'lnk_missing' WHERE id = $1`, [id]);
      try { const F = { unitId: uR, from: "2027-01-01", to: "2027-02-28" }; await E1(F, uR); const r = asArr(R((await vmOf(F)).agents).rows).find((x) => x.agentId === null); eq([r?.bookings, r?.balanceSatang], [1, null], "UNKNOWN"); } finally { await q(`UPDATE "TripBooking" SET "linkId" = $2 WHERE id = $1`, [id, LINK.RL]); }
    });
  });

  // ═══════════════ C ═══════════════
  const PAY = ["earnedSatang", "toCloseSatang", "dueSatang", "awaitingSatang"];
  const prow = (v: Rec, k: string) => asArr(R(R(v.commission).payable).rows).find((r) => r.agentId === ACC[k]) ?? {};
  await group("C", "แท็บคอมมิชชัน", () => null, async () => {
    await st("C-1", "[service] ค้างจ่าย ณ ตอนนี้ (หน่วยนี้ · ทุกช่วงเวลา): KTH ปิดแล้ว 14,939 + 70,000 · รอสรุป 35,000 (ไม่มา จ่ายครบ ยังไม่พ้นช่วงแก้) · รวม 119,939 · รอเดินทาง B12 + คำขอคืนเงินเปิด + รอบร้านยกเลิก = 70,000 + 70,000 + 35,000 · เก่าสุด 2026-12-03 · จ่ายแล้ว null", async () => {
      const v = await vmOf({ ...DEC, tab: "commission" }); eq(pick(prow(v, "KTH"), [...PAY, "oldestTravelDate"]), [84_939, 35_000, 119_939, 175_000, "2026-12-03"], "KTH"); const p = R(R(v.commission).payable); eq([p.complete, p.paidSatang], [true, null], "จ่ายแล้ว");
    });
    await st("C-2", "[service] ยกเลิกแล้วคอมฯ ยังมีผล (LNC ปิดดึงคืน · คืน 50%): ค้างจ่าย = คอมฯ ส่วนที่ร้านเก็บได้ + VAT แยกช่อง round½↑(VAT × ผล / C)", async () => {
      const v = await vmOf({ ...DEC, tab: "commission" }); const r = prow(v, "LNC"); const c = await comm(B.X2C!); const C = N(c.commissionSatang); const e = mulDivHalfUp(C, 1, 2); ok(N(c.vatSatang) > 0, "ฟิกซ์เจอร์ไม่มี VAT"); const w = await comm(B.X4L!); eq(pick(r, [...PAY, "toCloseVatSatang", "awaitingVatSatang"]), [0, e, e, N(w.commissionSatang), mulDivHalfUp(N(c.vatSatang), e, C), N(w.vatSatang)], "LNC");
    });
    await st("C-3", "[service] E8: ค้างจ่าย/รอเดินทาง = Σ ผลลิงก์ (linkResults) ของบัญชีในหน่วยเดียวกัน — uA และ uA2 แยกกัน", async () => { for (const [k, u] of [["KTH", uA], ["LNC", uA], ["KTH", uA2]] as const) { const r = prow(await vmOf({ unitId: u, ...DEC, tab: "commission" }), k), s = await linkSum(k, u); eq([N(r.dueSatang), N(r.awaitingSatang)], [s.due, s.awaiting], `${k}`); ok(s.due + s.awaiting > 0, "ว่าง"); } });
    await st("C-4", "[service] ไม่ขึ้นกับช่วงวัน/สินค้า/ฐาน · ขึ้นกับตัวกรองเอเจนซี่ · NETTED ไม่อยู่ในค้างจ่าย · รวม = Σ แถว", async () => {
      const a = R((await vmOf({ ...DEC, tab: "commission" })).commission).payable; for (const i of [{ from: "2027-05-01", to: "2027-05-31" }, { ...DEC, productId: PRD.A9!.id }, { ...DEC, basis: "booked" }]) eq(R((await vmOf({ ...i, tab: "commission" })).commission).payable, a, fmt(i));
      const rs = asArr(R(a).rows); eq(rs.map((r) => r.agentId).sort(), [ACC.KTH, ACC.LNC].sort(), "บัญชี"); for (const k of PAY) eq(rs.reduce((s, r) => s + N(r[k]), 0), N(R(R(a).totals)[k]), k); eq(asArr(R(R((await vmOf({ ...DEC, tab: "commission", agentId: ACC.LNC })).commission).payable).rows).map((r) => r.agentId), [ACC.LNC], "กรอง");
    });
    await st("C-5", "[service] คอมฯ ของช่วง = T1.7: หักจากยอดส่ง 1,120,000 · ผ่านลิงก์ 175,000 · รวม 1,295,000 · ส่วนต่างไม่มา 35,000 − 14,939 = 20,061", async () => { const r = R(R((await vmOf({ ...DEC, tab: "commission" })).commission).range); eq([R(r.totals), r.linkNoShowDeltaSatang], [{ nettedSatang: 1_120_000, linkSatang: 175_000, totalSatang: 1_295_000 }, 20_061], "ช่วง"); });
    await st("C-6", "[service] หน่วยไม่จด VAT: คอมฯ ของช่วง = C + VAT คอมฯ (T1.7) · flags.commissionWithVat = true", async () => { const v = await vmOf({ unitId: uN, ...DEC, tab: "commission" }); const b = await bk(B.N1L!); eq([R(R(R(v.commission).range).totals).nettedSatang, R(v.flags).commissionWithVat, R((await t17({ unitId: uN })).totals).commissionCostSatang], [N(b.commissionSatang) + N(b.commissionVatSatang), true, N(b.commissionSatang) + N(b.commissionVatSatang)], "uN"); });
    await st("C-7", "[service] เกินเพดานแถวค้างจ่าย (caps.commissions 2) ⇒ complete false · แถวว่าง · ยอดรวม null (ไม่ใช่ยอดขาด) · ส่วนต่างไม่มา null · แท็บอื่นไม่กระทบ", async () => { const c = R((await vmOf({ ...DEC, tab: "commission" }, "oa", { ...AT, caps: { commissions: 2 } })).commission); eq([R(c.payable).complete, asArr(R(c.payable).rows).length, R(c.payable).totals, R(c.range).linkNoShowDeltaSatang, R(R(c.range).totals).totalSatang], [false, 0, null, null, 1_295_000], "เพดาน"); });
    await st("C-8", "[service] VOID ไม่อยู่ในค้างจ่าย · SETTLED (อนาคต) ออกจากค้างจ่าย [SQL แถวเดียวแล้วคืน]", async () => { svc(); needFx(); const id = String((await comm(B.B06!)).id); for (const s of ["VOID", "SETTLED"]) { const r0 = await q<Rec>(`SELECT status FROM "AgentCommission" WHERE id = $1`, [id]); try { await q(`UPDATE "AgentCommission" SET status = $2 WHERE id = $1`, [id, s]); eq(prow(await vmOf({ ...DEC, tab: "commission" }), "KTH").earnedSatang, 14_939, s); } finally { await q(`UPDATE "AgentCommission" SET status = $2 WHERE id = $1`, [id, r0[0]?.status]); } } });
  });

  // ═══════════════ B งานพ่วงพอร์ทัล ═══════════════
  await group("B", "งานพ่วง: คอมฯ สุทธิของพอร์ทัลเอเจนซี่ (agentSalesOf) เมื่อคอมฯ มี VAT และปิดดึงคอมฯ คืน", () => null, async () => {
    const need = () => { needFx(); const s = read("src/lib/modules/trips/agency-portal-read.ts"); nb(!/"commissionSatang"\s*-\s*c?\."?clawbackSatang/.test(s), "agency-portal-read.ts ยังลบ clawbackSatang (รวม VAT) ออกจากคอมฯ ไม่รวม VAT"); };
    await st("B-1", "[service] AV (คอมฯ 10% + VAT 7% · ยกเลิกคืน 50%): พอร์ทัลคอมฯ หักแล้ว = C(LIVE) + (C − ส่วนที่คืน ไม่รวม VAT) = 70,000 + 35,000", async () => { need(); eq([N((await bk(B.N1L!)).commissionSatang), N((await portal("AV")).nettedSatang)], [70_000, 105_000], "คอมฯ สุทธิ"); });
    await st("B-2", "[service] ยกเลิกคืนเต็ม 100% (จำลองแถว clawback = C + VAT) ⇒ ส่วนนั้น 0 ไม่ติดลบ · แถว EARNED ใช้ earnedSatang", async () => { need(); const c = await comm(B.N1C!); const full = N(c.commissionSatang) + N(c.vatSatang); try { await q(`UPDATE "AgentCommission" SET "clawbackSatang" = $2 WHERE id = $1`, [c.id, full]); eq(N((await portal("AV")).nettedSatang), 70_000, "คืนเต็ม"); } finally { await q(`UPDATE "AgentCommission" SET "clawbackSatang" = $2 WHERE id = $1`, [c.id, c.clawbackSatang]); } });
    await st("B-3", "[service] บัญชีไม่มี VAT / ไม่มียกเลิก ผลเท่าเดิม: PTD 945,000 (B09 VOID) · BPT = คอมฯ ของทุกการจองรวม held · travelled/awaiting แยกตามเดิม", async () => { need(); const p = await portal("PTD"); eq([p.nettedSatang, p.travelledSatang, p.awaitingSatang], [945_000, 735_000, 210_000], "PTD"); });
    await st("B-4", "[service] E10 (แก้นิยามแล้ว): ยอดขายพอร์ทัลเดือนเดียวกัน = Σ (ยอดขาย + เก็บแทน) ของการจองที่ T1.7 นับ LIVE + ส่วนขาดของลิงก์ที่ไม่มา + payable ของการจองที่สถานะยังขายแต่ T1.7 ไม่นับ LIVE (รอบร้านยกเลิก · คำขอคืนเงินเปิด)", async () => {
      need(); const v = await vmOf({ ...DEC, basis: "booked" }); const sum = async (ks: string[], f: (k: string) => Promise<number>) => { let s = 0; for (const k of ks) s += await f(k); return s; };
      eq(N((await portal("PTD")).saleSatang), N(row(v, "PTD").salesSatang) + await sum(["B03", "B07", "B11"], async (k) => N((await bk(B[k]!)).passThroughSatang)), "PTD");
      const kth = ["B05", "B06", "B12", "X1L"], out = ["X2R", "X3L"]; const e1 = await payableOf(B.E1K!); // พอร์ทัลรวมทุกหน่วยของบัญชี
      eq(N((await portal("KTH")).saleSatang) - e1, N(row(v, "KTH").salesSatang) + (await sum(kth, async (k) => N((await bk(B[k]!)).passThroughSatang))) + (350_000 - 175_000) /* B05 ไม่มา รับแค่ 175,000 */ + await sum(out, (k) => payableOf(B[k]!)), "KTH");
    });
  });

  // ═══════════════ L ═══════════════
  await group("L", "สิทธิ์ · รั่ว · แยกร้าน/หน่วย", () => null, async () => {
    const deny = async (r: Promise<Rec>, code: string, what: string) => { const x = await r; eq([x.ok, x.code], [false, code], what); ok(typeof x.message === "string" && !/\d{4,}/.test(String(x.message)), `${what}: ข้อความมีตัวเลข`); };
    await st("L-1", "[service] ด่านเปิดหน้า: ขาดดูรายงาน / ขาดดูเอเจนซี่ ⇒ FORBIDDEN · คนนอกหน่วย/ร้านอื่น ⇒ NOT_FOUND", async () => { await deny(raw(DEC, "noag"), "FORBIDDEN", "ไม่มี agency.account.view"); await deny(raw(DEC, "norep"), "FORBIDDEN", "ไม่มี trips.report.view"); await deny(raw(DEC, "u2"), "NOT_FOUND", "หน่วยอื่น"); await deny(raw(DEC, "ob"), "NOT_FOUND", "ร้านอื่น"); await deny(raw({ ...DEC, unitId: uB }), "NOT_FOUND", "หน่วยของร้านอื่น"); });
    await st("L-2", "[service] ไม่มีสิทธิ์ต้นทุน (rep · trips.* ก็ไม่ให้): คอมฯ/หลังหักคอมฯ null ทุกแถว+รวม+ตรง · แท็บคอมมิชชัน ok แต่บล็อก null · ยอดขายเท่าเจ้าของ · ไม่พบเลขคอมฯ ที่ใดใน vm", async () => {
      const own = await vmOf(DEC); for (const u of ["rep", "star"]) { const v = await vmOf(DEC, u), a = R(v.agents); eq([R(v.flags).costView, R(v.flags).commissionWithVat], [false, null], u); for (const r of [...asArr(a.rows), R(a.totals)]) eq([r.commissionCostSatang, r.afterCommissionSatang], [null, null], `${u} แถว`); eq(R(a.direct).commissionCostSatang ?? null, null, "ตรง"); eq(R(a.totals).salesSatang, R(R(own.agents).totals).salesSatang, "ยอดขาย"); const s = JSON.stringify(v); for (const x of [945_000, 1_295_000, 7_700_327, 1_120_000]) ok(!new RegExp(`:${x}[,}]`).test(s), `${u}: รั่ว ${x}`); const c = await vmOf({ ...DEC, tab: "commission" }, u); eq([c.commission, c.agents], [null, null], "แท็บคอมฯ"); ok(!/:(119939|84939|1120000)[,}]/.test(JSON.stringify(c)), "รั่วค้างจ่าย"); }
    });
    await st("L-3", "[service] ไม่มี agency.ledger.view (rep repc): ค่ายกเลิก · ค้างร้าน · กระทบยอด = null ไม่ใช่ 0 · แถวไม่บอกใบ้ว่าใครค้าง (ช่วงว่าง ⇒ ไม่มีแถว)", async () => { for (const u of ["rep", "repc"]) { const a = R((await vmOf(DEC, u)).agents); eq([a.reconcile, R(a.totals).feeSatang, R(a.totals).balanceSatang, asArr(a.rows).every((r) => r.feeSatang === null && r.balanceSatang === null)], [null, null, null, true], u); eq(asArr(R((await vmOf({ from: "2027-05-01", to: "2027-05-31" }, u)).agents).rows).length, 0, "ช่วงว่าง"); } });
    await st("L-4", "[service] พนักงานบางสาขา (repl [uA]): PTD (ขายหน่วยเดียว) เห็นค้างร้าน · BPT/KTH (ขายสองหน่วย) null · KPI null + balanceComplete false · ค่ายกเลิก/กระทบยอดของหน่วยนี้เห็นครบ", async () => { const v = await vmOf(DEC, "repl"), a = R(v.agents); ok(N(row(v, "PTD").balanceSatang) > 0, "PTD"); eq([row(v, "BPT").balanceSatang, row(v, "KTH").balanceSatang, R(a.totals).balanceSatang, R(v.flags).balanceComplete, R(a.totals).feeSatang, N(R(a.reconcile).diffSatang), N(R(a.reconcile).ledgerChargeSatang)], [null, null, null, false, 350_000, 0, 9_450_000], "OQ113"); });
    await st("L-5", "[service] ผู้จัดการ [uA]: เห็นต้นทุน/คอมฯ ของหน่วยตัวเอง · หน่วย uA2 ⇒ NOT_FOUND", async () => { const v = await vmOf(DEC, "mg"); eq(R(R(v.agents).totals).commissionCostSatang, 1_295_000, "คอมฯ"); await deny(raw({ ...DEC, unitId: uA2 }, "mg"), "NOT_FOUND", "uA2"); });
    await st("L-6", "[service] แยกหน่วย: BPT/KTH ที่ uA2 เห็นเฉพาะการจองของ uA2 (700,000 · 1,050,000) · ค้างจ่าย KTH ที่ uA2 ไม่ปนของ uA", async () => { const v = await vmOf({ ...DEC, unitId: uA2 }); eq([row(v, "BPT").salesSatang, row(v, "KTH").salesSatang, row(v, "PTD").agentId ?? null], [700_000, 1_050_000, null], "uA2"); eq(prow(await vmOf({ ...DEC, unitId: uA2, tab: "commission" }), "KTH").awaitingSatang, 105_000, "คอมฯ"); });
    await st("L-7", "[service] agentId ของร้านอื่น / ไม่มีจริง / ของร้านนี้แต่ไม่รับหน่วยนี้และไม่มีการจอง ⇒ NOT_FOUND ข้อความเดียว field agent · รูปผิด ⇒ INVALID_INPUT", async () => { const ms = []; for (const id of [ACC.ZB, "acc_none", ACC.RX]) { const r = await raw({ ...DEC, agentId: id }); eq([r.ok, r.code, r.field], [false, "NOT_FOUND", "agent"], String(id)); ms.push(r.message); } eq(new Set(ms).size, 1, "ข้อความ"); eq((await raw({ ...DEC, agentId: "a'b" })).code, "INVALID_INPUT", "รูปผิด"); });
    await st("L-8", "[service] ไม่มีข้อมูลคน/ความลับในผลทุกแท็บ: ชื่อ/เบอร์ผู้จอง · เลขภาษี/บัญชี/ผู้ติดต่อของเอเจนซี่ · อ้างอิงของเอเจนซี่ · ไม่มีชื่อเอเจนซี่ร้านอื่น", async () => { for (const tab of ["agents", "commission"]) { const s = JSON.stringify(await vmOf({ ...WIDE, tab })); for (const x of [GUEST, "ลับ", "812345678", "\"9917\"", "\"8826\"", "secret-contact", "0899990001", "R-B03", "บริษัททดสอบ ZB"]) ok(!s.includes(x), `${tab}: พบ ${x}`); ok(!/"(taxId|bank|contact|licence|booker|phone|email|agentRef)\w*":/i.test(s), `${tab}: มีช่องต้องห้าม`); } });
    await st("L-9", "[service] ช่องกรอง/ฟิลด์แปลก ⇒ INVALID_INPUT (strict) ไม่ throw: tab แปลก (field tab) · ฟิลด์เกิน · unitId ว่าง · input null", async () => { const f = svc(); needFx(); eq([(await raw({ tab: "x" })).field, (await raw({ channel: "WEB" })).code, (await call(f, who("oa"), { unitId: "" }, AT)).ok, (await call(f, who("oa"), null, AT)).code], ["tab", "INVALID_INPUT", false, "INVALID_INPUT"], "อินพุต"); });
  });

  // ═══════════════ R ═══════════════
  await group("R", "ช่วงวัน · เพดาน · เขตเวลา · สกุล", () => null, async () => {
    await st("R-1", "[service] 366 วันได้ · 367 ⇒ RANGE_TOO_LARGE field range · กลับด้าน ⇒ INVALID_INPUT", async () => { const a = await raw({ from: "2026-06-01", to: "2027-06-01" }), b = await raw({ from: "2026-06-01", to: "2027-06-02" }), c = await raw({ from: "2026-12-02", to: "2026-12-01" }); eq([a.ok, b.code, b.field, c.code], [true, "RANGE_TOO_LARGE", "range", "INVALID_INPUT"], "ช่วง"); });
    await st("R-2", "[service] เกินเพดานรอบ/การจอง ⇒ REPORT_TOO_LARGE + today (ไม่ตัดเงียบ) — caps เท่าพอดีผ่าน", async () => { const F = { unitId: uR, from: "2027-01-01", to: "2027-01-31" }; const g = async (caps: Rec) => raw(F, "oa", { ...AT, caps }); eq([(await g({ bookings: 23 })).code, (await g({ bookings: 23 })).today, (await g({ bookings: 24 })).ok, (await g({ departures: 11 })).code], ["REPORT_TOO_LARGE", "2026-12-28", true, "REPORT_TOO_LARGE"], "เพดาน"); });
    await st("R-3", "[service] ฐานวันจองตัดเดือนตามเวลาร้าน (Auckland UTC+13): ธ.ค. = 2 จาก 4 การจองที่คร่อมขอบ (ถ้าใช้เวลาไทยหรือ UTC จะได้คนละชุด)", async () => { const v = await vmOf({ unitId: uZ, ...DEC, basis: "booked" }); eq([N(R(R(v.agents).direct).bookings), R(v.unit).tz], [2, "Pacific/Auckland"], "ขอบเดือน"); const n = await vmOf({ unitId: uZ, from: "2026-11-30", to: "2026-11-30", basis: "booked" }); eq(N(R(R(n.agents).direct).bookings), 1, "30 พ.ย."); });
    await st("R-4", "[service] สกุลผสม: การจองสกุลอื่นรวมเป็นบาทตามยอดที่บันทึก + คำเตือน FX_BOOKINGS n=1 ชุดเดียวกับ T1.7", async () => { svc(); needFx(); await q(`UPDATE "TripBooking" SET currency = 'USD' WHERE id = $1`, [B.B11]); try { const v = await vmOf(DEC); eq([asArr(v.warnings).find((w) => w.code === "FX_BOOKINGS"), row(v, "PTD").salesSatang, v.warnings], [{ code: "FX_BOOKINGS", n: 1 }, 6_300_000, (await t17()).warnings], "FX"); } finally { await q(`UPDATE "TripBooking" SET currency = 'THB' WHERE id = $1`, [B.B11]); } });
  });

  // ═══════════════ N · S ═══════════════
  const countQ = async (f: () => Promise<unknown>) => { await f(); QLOG.length = 0; QLOGGING = true; try { await f(); } finally { QLOGGING = false; } return QLOG.filter((s) => !/^\s*(BEGIN|COMMIT|ROLLBACK|SET|DEALLOCATE)/i.test(s)).length; };
  await group("N", "งบคิวรี", () => null, async () => {
    const F1 = { from: "2027-01-01", to: "2027-01-31" }, F10 = { from: "2027-02-01", to: "2027-02-28" };
    await st("N-0", "[service] ตัวควบคุม: T1.7 เองคงที่ที่ 24 และ 240 การจอง (ตัวนับทำงาน > 3)", async () => { const a = await countQ(() => t17({ unitId: uR, ...F1 })), b = await countQ(() => t17({ unitId: uR, ...F10 })); INFO.push(`คิวรี T1.7: ${a}/${b}`); eq(a, b, "T1.7"); ok(a > 3, `ตัวนับ ${a}`); });
    await st("N-1", "[service] จำนวนคิวรีเท่ากันที่ 24 กับ 240 การจอง ทั้งสองแท็บ · ไม่เกิน T1.7 + 5", async () => { svc(); const base = await countQ(() => t17({ unitId: uR, ...F1 })); for (const tab of ["agents", "commission"]) { const a = await countQ(() => vmOf({ unitId: uR, ...F1, tab })), b = await countQ(() => vmOf({ unitId: uR, ...F10, tab })); INFO.push(`คิวรี ${tab}: ${a}/${b} (T1.7 ${base})`); eq(a, b, tab); ok(a <= base + 5, `${tab}: ${a} > ${base} + 5`); } });
    await st("N-2", "[service] ผู้ไม่มีสิทธิ์ต้นทุน/สมุด: ไม่มีคิวรีแตะ TripCost · AgentCommission · AgentLedgerEntry · AgentBalance (ตัวควบคุมบวก: เจ้าของมี)", async () => { const RE = /"(?:public"\.")?(TripCost|AgentCommission|AgentLedgerEntry|AgentBalance)"/; const seen = async (u: string) => { await countQ(async () => { await vmOf(DEC, u); await vmOf({ ...DEC, tab: "commission" }, u); }); return new Set(QLOG.flatMap((s) => { const m = RE.exec(s); return m ? [m[1]] : []; })); }; eq([...(await seen("rep"))], [], "rep"); const o = await seen("oa"); ok(o.has("AgentCommission") && o.has("AgentLedgerEntry") && o.has("AgentBalance"), `เจ้าของ ${fmt([...o])}`); });
  });
  await group("S", "โครง", () => null, async () => {
    await st("S-1", "[code] ไฟล์ใหม่ไม่เขียนตารางใด (มีได้แค่ logOps) · ไม่ import โมดูล agency · ไม่ใช้ now() ฐาน · ไม่แตะ policySnapshot นอกตัวอ่านคอมฯ ค้างจ่าย · ส่งออกทาง facade trips", async () => {
      svc(); const s = stripComments(read(SVCF) + read("src/lib/modules/trips/agency-report-core.ts")); ok(!/\b(INSERT\s+INTO|UPDATE\s+"|DELETE\s+FROM)|\.(create|createMany|update|updateMany|upsert|delete|deleteMany)\s*\(\{/.test(s), "มีการเขียน"); ok(!/modules\/agency/.test(s), "import agency"); ok(!/\bnow\(\)|CURRENT_(DATE|TIMESTAMP)/.test(s), "นาฬิกาฐาน"); ok(!/for\s*\([^)]*\)\s*\{?[^;{}]*\bawait\b/.test(s), "await ในลูป"); eq(typeof TRI.mod?.loadAgencyReportVM, "function", "facade");
    });
    await st("S-2", "[service] อ่านอย่างเดียว: ลายนิ้วมือแถวของร้านไม่เปลี่ยนหลังโหลดทุกแท็บ (ยกเว้น OpsEvent)", async () => { svc(); const fp = async () => { const o: Record<string, string> = {}; for (const t of ["TripBooking", "AgentCommission", "AgentLedgerEntry", "AgentStatement", "AgentAllotment", "AuditLog", "TripCost", "OutboxEvent"]) o[t] = String((await q<Rec>(`SELECT count(*)::text || md5(COALESCE(string_agg(x::text, '|' ORDER BY x.id), '')) AS v FROM "${t}" x WHERE x."tenantId" = $1`, [tA]))[0]?.v); return o; }; const a = await fp(); await vmOf(WIDE); await vmOf({ ...WIDE, tab: "commission" }); eq(await fp(), a, "ข้อมูลเปลี่ยน"); });
  });
  await group("X", "ORACLE-EDIT 3 + รอบแก้ r1", () => null, async () => {
    await st("X-1", "จ่ายทันทียังไม่รับยอดส่ง + ร้านยกเลิกรอบ ⇒ CANCELLED ไม่เคยลงสมุด ⇒ ส่วนต่าง 0 ไม่มีเหตุ", async () => {
      const e3 = await mkDep("E3", "A2", "2026-12-12"); await agency("E3P", "PNW", e3, 2); eq((await bk(B.E3P!)).status, "HOLD", "สถานะ"); await shopCancel(e3, 0); eq([(await bk(B.E3P!)).status, await ledger([B.E3P!])], ["CANCELLED", 0], "ยกเลิก");
      const r = R(R((await vmOf({ ...DEC, unitId: uA2 })).agents).reconcile); INFO.push(`X-1 ${fmt(r)}`); eq([r.diffSatang, r.cancelledChargeSatang], [0, 700_000], "กระทบยอด (E2P เท่านั้น)");
      eq((await q(`SELECT 1 FROM "OpsEvent" WHERE "tenantId" = $1 AND source = 'trips.agency_report' AND message LIKE $2`, [tA, `%${uA2}%`])).length, 0, "เหตุ");
    });
    await st("X-2", "บัญชีของร้านอื่นที่ unitIds ว่าง (รับทุกหน่วย) ไม่ปรากฏในตัวเลือก/แถว/จำนวน", async () => {
      const b0 = R((await vmOf(DEC)).agents).idleActiveAgents; await mkAcc("ZALL", tB, []); await q(`UPDATE "AgentBalance" SET "balanceSatang" = 777 WHERE "agentAccountId" = $1`, [ACC.ZALL]); try {
      for (const tab of ["agents", "commission"]) { const v = await vmOf({ ...DEC, tab }); ok(!JSON.stringify(v).includes(ACC.ZALL!), tab); } eq(R((await vmOf(DEC)).agents).idleActiveAgents, b0, "จำนวน"); eq((await raw({ ...DEC, agentId: ACC.ZALL })).code, "NOT_FOUND", "กรอง"); } finally { await q(`UPDATE "AgentBalance" SET "balanceSatang" = 0 WHERE "agentAccountId" = $1`, [ACC.ZALL]); }
    });
    await st("X-3", "หน้าเกินจำนวนหน้า ⇒ หน้าสุดท้าย · page ผิดรูป ⇒ field page · ตัวกรองเอเจนซี่บนแท็บคอมฯ แถวของช่วง = Σ", async () => {
      eq([R((await vmOf({ ...DEC, page: 9 })).filter).page, (await raw({ ...DEC, page: 0 })).field, (await raw({ ...DEC, basis: "x" })).field, (await raw({ ...DEC, productId: "nope" })).field], [1, "page", "basis", "product"], "ช่อง");
      const r = R(R((await vmOf({ ...DEC, tab: "commission", agentId: ACC.KTH })).commission).range); eq([asArr(r.rows).length, R(r.totals).totalSatang, r.linkNoShowDeltaSatang], [1, 175_000, 20_061], "KTH"); INFO.push(`VM ${fmt((await vmOf(DEC)).flags)}`);
    });
  });
  const EMPTY = { from: "2027-05-01", to: "2027-05-31" };
  /** ตั้งหน่วยของบัญชีชั่วคราว (ร้านถอนหน่วยออกจากบัญชี) */
  const withUnits = async (k: string, units: string[], f: () => Promise<void>) => { const o = (await q<{ u: string[] }>(`SELECT "unitIds" AS u FROM "AgentAccount" WHERE id = $1`, [ACC[k]]))[0]!.u; const set = (u: string[]) => q(`UPDATE "AgentAccount" SET "unitIds" = $2 WHERE id = $1`, [ACC[k], u]); await set(units); try { await f(); } finally { await set(o); } };
  const kpi = (v: Rec) => R(R(v.agents).totals).balanceSatang; const optIds = (v: Rec) => asArr(v.agentOptions).map((x) => x.id);
  await group("M", "รอบแก้ r1 (ผลผู้ตรวจโค้ด)", () => null, async () => {
    await st("M-1", "[service] M1 ถอนหน่วยออกจากบัญชีที่ค้างร้าน ⇒ ค้างร้านรวมไม่เปลี่ยนทั้งช่วงมีการจองและช่วงว่าง · แถวยังอยู่ · กรองได้ · รวม = Σ แถวที่เป็นบวก · ผู้ไม่มีสิทธิ์สมุดไม่ได้คำใบ้ · พนักงานที่ไม่เห็นทุกหน่วยของบัญชี ⇒ null", async () => {
      const k0 = kpi(await vmOf(DEC)); ok(N(k0) > 0, "ฟิกซ์เจอร์ไม่มียอดค้าง");
      await withUnits("PTD", [uA2], async () => {
        for (const F of [DEC, EMPTY]) { const v = await vmOf(F); eq(kpi(v), k0, `ค้างร้านรวม ${F.from}`); ok(N(row(v, "PTD").balanceSatang) > 0, `แถวหาย ${F.from}`); ok(optIds(v).includes(ACC.PTD), "ตัวเลือก"); eq(asArr(R(v.agents).rows).reduce((s, r) => s + Math.max(0, N(r.balanceSatang)), 0), k0, "Σ แถวบวก"); eq(R(v.flags).balanceComplete, true, "ครบ"); const o = await vmOf({ ...F, agentId: ACC.PTD }); eq([asArr(R(o.agents).rows).map((r) => r.agentId), kpi(o)], [[ACC.PTD], row(v, "PTD").balanceSatang], "กรอง"); }
        for (const u of ["rep", "repc"]) { const v = await vmOf(EMPTY, u); ok(!optIds(v).includes(ACC.PTD), `${u}: ตัวเลือกบอกใบ้`); eq((await raw({ ...EMPTY, agentId: ACC.PTD }, u)).code, "NOT_FOUND", `${u}: กรองบอกใบ้`); }
        const v = await vmOf(EMPTY, "repl"); eq([kpi(v), R(v.flags).balanceComplete, row(v, "PTD").agentId ?? null], [null, false, null], "repl");
      });
    });
    await st("M-2", "[service] M1 ไม่ใช่ทุกบัญชีที่ปรากฏ: บัญชีที่ไม่รับหน่วยนี้และหนี้เกิดที่หน่วยอื่น มีการจองผ่านลิงก์ในช่วง ⇒ มีแถว แต่ไม่เข้าค้างร้านรวม", async () => {
      const k0 = kpi(await vmOf(DEC)); await q(`UPDATE "AgentLink" SET "agentAccountId" = $2 WHERE id = $1`, [LINK.KTH, ACC.AV]);
      try { const v = await vmOf(DEC); ok(N(row(v, "AV").balanceSatang) !== 0 && N(row(v, "AV").bookings) > 0, `แถว AV ${fmt(row(v, "AV"))}`); eq(kpi(v), k0, "ค้างร้านรวม"); } finally { await q(`UPDATE "AgentLink" SET "agentAccountId" = $2 WHERE id = $1`, [LINK.KTH, ACC.KTH]); }
    });
    await st("M-3", "[service] m1 รับยอดส่งแทรกระหว่างอ่านการจองกับอ่านสมุด ⇒ ส่วนต่าง 0 ไม่มีเหตุปลอม · โหลดซ้ำนับครบ", async () => {
      svc(); needFx(); const d = await mkDep("RACE", "A2", "2027-03-03"); await agency("RC1", "PNW", d, 1); eq((await bk(B.RC1!)).status, "HOLD", "ก่อน"); const F = { unitId: uA2, from: "2027-03-01", to: "2027-03-31" }; let hit = 0;
      HOLDQ = async () => { hit++; const b = await bk(B.RC1!); V(await call(T("recordAgencyRemittance"), staff(uA2, new Date(NOW.getTime() + 5 * MIN)), { bookingId: b.id, expectedVersion: N(b.version), amountSatang: N(b.netToShopSatang), tender: "TRANSFER", receivedAt: NOW, idempotencyKey: key("rem") }), "รับยอดส่ง"); };
      try { const r = R(R((await vmOf(F)).agents).reconcile); eq([hit, r.ledgerChargeSatang, r.diffSatang], [1, 0, 0], "แข่งกัน"); } finally { HOLDQ = null; }
      eq((await q(`SELECT 1 FROM "OpsEvent" WHERE "tenantId" = $1 AND source = 'trips.agency_report' AND message LIKE $2`, [tA, `%${uA2}%`])).length, 0, "เหตุ"); const r2 = R(R((await vmOf(F)).agents).reconcile); eq([r2.liveSalesSatang, r2.ledgerChargeSatang, r2.diffSatang], [350_000, 350_000, 0], "โหลดซ้ำ");
    });
    await st("M-4", "[service] m2 บัญชีที่เลิกรับหน่วยแต่ยังมีคอมฯ ค้างจ่ายของหน่วยนี้ ⇒ อยู่ในตัวเลือกและกรองได้บนแท็บคอมฯ (รวมตอนกรองรายอื่นอยู่) · ผู้ไม่มีสิทธิ์ต้นทุนไม่เห็น", async () => {
      await withUnits("KTH", [uA2], async () => { const F = { ...EMPTY, tab: "commission" }; ok(optIds(await vmOf(F)).includes(ACC.KTH), "ตัวเลือก"); ok(optIds(await vmOf({ ...F, agentId: ACC.LNC })).includes(ACC.KTH), "ตัวเลือกตอนกรอง"); eq(asArr(R(R((await vmOf({ ...F, agentId: ACC.KTH })).commission).payable).rows).map((r) => r.agentId), [ACC.KTH], "กรอง"); eq((await raw({ ...F, agentId: ACC.KTH }, "rep")).code, "NOT_FOUND", "rep"); });
    });
    await st("M-5", "[service] m3 เชิญแล้ว/รออนุมัติที่ไม่มีการจอง ไม่อยู่ในตัวเลือก · มีการจองยังอยู่ · ปิดบัญชีแล้วยังอยู่", async () => {
      svc(); needFx(); const stt = async (k: string, s: string, f: () => Promise<void>) => { await q(`UPDATE "AgentAccount" SET status = $2 WHERE id = $1`, [ACC[k], s]); try { await f(); } finally { await q(`UPDATE "AgentAccount" SET status = 'ACTIVE' WHERE id = $1`, [ACC[k]]); } };
      for (const s of ["INVITED", "PENDING"]) { await stt("IDL", s, async () => ok(!optIds(await vmOf(DEC)).includes(ACC.IDL), s)); await stt("KTH", s, async () => ok(optIds(await vmOf(DEC)).includes(ACC.KTH), `${s} มีการจอง`)); } await stt("IDL", "CLOSED", async () => ok(optIds(await vmOf(DEC)).includes(ACC.IDL), "CLOSED"));
    });
    await st("M-6", "[service] m4 awaitingBookings: KTH 3 (B12 · คำขอคืนเงินเปิด · รอบร้านยกเลิก) · LNC 1 · รวม 4 · bookings ยังนับเฉพาะที่ค้างจ่าย", async () => { const p = R(R((await vmOf({ ...DEC, tab: "commission" })).commission).payable), f = (k: string) => pick(asArr(p.rows).find((r) => r.agentId === ACC[k]) ?? {}, ["bookings", "awaitingBookings"]); eq([f("KTH"), f("LNC"), pick(R(p.totals), ["bookings", "awaitingBookings"])], [[3, 3], [1, 1], [4, 4]], "จำนวน"); });
    await st("M-7", "[code] build ของรายงาน T1.7 (ไม่มีด่านสิทธิ์ในตัว) import ได้เฉพาะ trips/agency-report*.ts", () => {
      const walk = (d: string): string[] => readdirSync(join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${d}/${e.name}`] : []));
      const own = (f: string, spec: string) => /(^|\/)trips\/reports$/.test(spec) || (f.startsWith("src/lib/modules/trips/") && /^\.{1,2}\/reports$/.test(spec));
      /** import/export แบบระบุชื่อ build · แบบ * · แบบ import() จาก reports.ts ของ trips */
      const uses = (f: string, x: string) => [...x.matchAll(/\b(?:import|export)\s*(?:type\s*)?(\{[^}]*\}|\*[^;"']*?)\s*from\s*["']([^"']+)["']/g)].some((m) => own(f, m[2]!) && (m[1]!.startsWith("*") || /\bbuild\b/.test(m[1]!))) || [...x.matchAll(/\bimport\(\s*["']([^"']+)["']\s*\)/g)].some((m) => own(f, m[1]!));
      const t = "src/lib/modules/trips/x.ts"; eq([uses(t, `import { build, enter } from "./reports";`), uses("src/app/x.ts", `import * as r from "@/lib/modules/trips/reports"`), uses("src/app/x.ts", `await import("@/lib/modules/trips/reports")`), uses(t, `export { loadTripReportVM } from "./reports";`), uses("src/lib/modules/crm/x.ts", `export * from "./reports";`)], [true, true, true, false, false], "ตัวควบคุม");
      const hit = walk("src").filter((f) => uses(f, stripComments(read(f)))); ok(hit.length > 0, "ไม่พบผู้ใช้เลย"); eq(hit.filter((f) => !/^src\/lib\/modules\/trips\/agency-report[\w-]*\.ts$/.test(f)), [], "ไฟล์อื่น import build");
    });
  });
  await group("Z", "ปิดท้าย", () => null, async () => { await st("Z-1", "[harness] ไม่มีคำขอเครือข่ายออกนอกเครื่อง", () => eq(BLOCKED, [], "ออกนอก")); });
  void uAids; void DAY;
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
console.log(`\n===== QC TRIPS A2.5a1 · รายงานเอเจนซี่ (ยอดขาย + คอมมิชชัน) =====\nผ่าน ${passed}/${cks.length} · ยังไม่สร้าง ${notBuilt.length} · พัง ${broken.length}`);
for (const i of INFO) console.log(`ℹ️ ${i}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, notBuilt, failed: broken, groups: groupsOut })}`);
process.exit(exitCode);
