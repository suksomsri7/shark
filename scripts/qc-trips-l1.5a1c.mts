// QC — TRIPS L1.5 a1c · เปิดให้ร้านเผยแพร่สินค้าเรือ (ถอดด่านผูกเรือใน publishProduct + จอร้านที่ค้างปิด) — ข้อสอบรอบ 0 (เขียนก่อนมีโค้ด · 22 ธ.ค. 2569 · ฐาน session/trips @0070db528) — ผู้สร้างห้ามแก้ (แย้ง = ORACLE-EDIT เฉพาะผู้คุม)
// สัญญา = ledger/trips-briefs/L1.5-current.md ส่วน a1c · ไม่ต้องมี --base · harness/ฟิกซ์เจอร์คัดลอกจาก qc-trips-l1.5a1b.mts
// 🔴 "ยังไม่สร้าง" (NOTBUILT) = ข้อ st2 จนกว่า products.ts ไม่มีด่าน `if (row?.vesselId) return fail(` · ข้อ st2 ที่ผลบนฐานตรงแล้ว = NOTBUILT + PREPASS · ข้อ st = จริงตั้งแต่ฐาน
// 🔴 ฟิกซ์เจอร์ล้ม = FAIL เสมอ · ร้านชั่วคราว slug `trips-l15a1c-*` สร้างเองลบเองใน finally + กวาดค้างตอนเริ่ม · ไม่ยิงเครือข่ายออก
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.5a1c.mts
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import dnsDefault from "node:dns";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-l1.5a1c";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;

// ═══════════════ ตัวนับ SQL จริง (ก่อน import @/lib/core/db · แบบ qc-trips-l1.3a1) ═══════════════
let logging = false; const sqlLog: string[] = [];
const qcPrisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }), log: [{ emit: "event", level: "query" }] });
(qcPrisma as unknown as { $on: (e: string, cb: (ev: { query: string }) => void) => void }).$on("query", (ev) => { if (logging && !/^\s*(BEGIN|COMMIT|ROLLBACK|DEALLOCATE|SET|SAVEPOINT|RELEASE)\b/i.test(ev.query)) sqlLog.push(ev.query); });
(globalThis as unknown as { prisma?: unknown }).prisma = qcPrisma;

// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "SKIP" | "NOTBUILT";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
const INFO: string[] = [];
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x)) ?? String(v)).slice(0, 400); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const num = (v: unknown) => Number(v ?? NaN);
const hex = (n = 6) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `l15c1${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-l15a1c-";
const EMAIL_PREFIX = "trips-l15a1c-";
const IDN_MARK = "QC-L15A1C";

const pgCode = (e: unknown): string => (asRec(e) && "code" in (e as Rec) ? String((e as Rec).code) : "");
const sorted = (xs: string[]) => [...xs].sort();
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
const UNHANDLED: string[] = [];
process.on("unhandledRejection", (e) => { UNHANDLED.push(`unhandledRejection: ${errMsg(e)}`); });
process.on("uncaughtException", (e) => { UNHANDLED.push(`uncaughtException: ${errMsg(e)}`); });
let BUILT = false;
/** ฟิกซ์เจอร์ล้ม (ก่อนถึงสิ่งที่ข้อตรวจ) = FAIL เสมอ แม้ยังไม่สร้าง — รอบ 0 ต้องไม่มีข้อนี้ (ตัวพิสูจน์ว่า harness/ฟิกซ์เจอร์วิ่งจริงบนฐาน) */
class FixFail extends Error {}
const fixt = async <T,>(what: string, f: () => Promise<T>): Promise<T> => { try { return await f(); } catch (e) { if (e instanceof FixFail) throw e; throw new FixFail(`ฟิกซ์เจอร์ ${what}: ${errMsg(e)}`); } };
const PREPASS: string[] = [];
const runCk = async (id: string, name: string, fn: () => unknown | Promise<unknown>, a: boolean) => {
  const u0 = UNHANDLED.length;
  try {
    await fn();
    await new Promise((r) => setImmediate(r));
    if (UNHANDLED.length > u0) throw new AssertFail(`เกิด ${UNHANDLED.slice(u0).join(" · ")}`);
    // ข้อ st2 ที่ผลบนฐานตรงอยู่แล้ว (เช่น NOT_SELLABLE ของ a1a) ยังนับผ่านไม่ได้จนมีโค้ด a3 — กันข้อเขียวเพราะยังไม่มีอะไรเปลี่ยน
    if (a && !BUILT) { PREPASS.push(id); record(id, name, "NOTBUILT", "ผลบนฐานตรงกับที่คาดแล้ว — นับเมื่อถอดด่านผูกเรือใน publishProduct"); return; }
    record(id, name, "PASS", "");
  } catch (e) {
    const why = e instanceof AssertFail || e instanceof NotBuilt || e instanceof FixFail ? e.message : `throw: ${errMsg(e)}`;
    record(id, name, e instanceof FixFail ? "FAIL" : e instanceof NotBuilt || (a && !BUILT) ? "NOTBUILT" : "FAIL", why);
  }
};
const st = (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, false);
const st2 = (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, true);
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.replace(/-\d+$/, "") === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length} · ยังไม่สร้าง ${m.filter((c) => c.res === "NOTBUILT").length}`); };
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const withTimeout = async <T,>(p: Promise<T>, ms: number, what: string): Promise<T> => {
  let t: NodeJS.Timeout | undefined;
  try { return await Promise.race([p, new Promise<T>((_, rej) => { t = setTimeout(() => rej(new AssertFail(`${what}: เกิน ${ms / 1000} วิ (ค้าง?)`)), ms); })]); } finally { if (t) clearTimeout(t); }
};

// ═══════════════ กับดักเครือข่าย ═══════════════
const NET: string[] = [];
const ALLOW = new Set<string>(["localhost", "127.0.0.1", "::1"]);
for (const k of ["DATABASE_URL", "DIRECT_URL"]) { try { const h = new URL(String(process.env[k] ?? "")).hostname.toLowerCase(); if (h) ALLOW.add(h); } catch { /* */ } }
{
  const G = globalThis as unknown as Rec;
  G.fetch = async (input: unknown) => { NET.push(`fetch:${String(asRec(input)?.url ?? input).slice(0, 80)}`); throw new Error("qc-trap: fetch ถูกบล็อก"); };
  const D = dnsDefault as unknown as Rec;
  const origLookup = D.lookup as AnyFn;
  D.lookup = function (this: unknown, host: unknown, ...rest: unknown[]) {
    if (typeof host === "string" && ALLOW.has(host.toLowerCase())) return origLookup.call(this, host, ...rest);
    NET.push(`dns.lookup:${String(host)}`);
    const cb = rest[rest.length - 1];
    if (typeof cb === "function") process.nextTick(() => (cb as AnyFn)(Object.assign(new Error("qc-trap ENOTFOUND"), { code: "ENOTFOUND" })));
    return undefined;
  };
}

// ═══════════════ สเปก ═══════════════
const DEL_ORDER = ["VesselBerth", "VesselCabin", "VesselDeck", "VesselDeckPlanVersion", "VesselCabinProfile", "VesselCabinType", "Vessel"] as const;
const NOW = new Date("2027-04-01T03:00:00.000Z"); // 10:00 BKK · รอบทั้งหมดอยู่ พ.ค. 2027
const MIN = 60_000, HOUR = 3_600_000;
const at = (ms: number) => new Date(NOW.getTime() + ms);
const EFF2 = "2027-05-01";
const ADULT_PRICE = 100_000;
const pad = (n: number, w: number) => String(n).padStart(w, "0");
const sk = (d: number, c: number, b: number) => `${pad(d, 3)}|${pad(c, 4)}|${pad(b, 2)}`;
type BS = [string, string, boolean?];
type CabinSpec = { code: string; deck: number; type: string; bedType: string; sell: boolean; berths: BS[] };
const BUNK: BS[] = [["ล่าง", "BUNK_LOWER"], ["บน", "BUNK_UPPER"]];
const TWN: BS[] = [["1", "SINGLE"], ["2", "SINGLE"]];
const cD = (code: string, berths: BS[] = TWN): CabinSpec => ({ code, deck: 1, type: "D", bedType: "TWIN_OR_DOUBLE", sell: false, berths });
const cS = (code: string): CabinSpec => ({ code, deck: 2, type: "S", bedType: "BUNK", sell: true, berths: BUNK });
/** ผังภาพ 08: 10 เคบิน 20 เตียงหลัก (D1–D4 + F1 ขายเหมา · S1–S5 sellPerBerth=true) + เตียงเสริม F1/x (EXTRA ขายได้) = 21 แถว · capacity 21 */
const SPEC08: CabinSpec[] = [cD("D1"), cD("D2"), cD("D3"), cD("D4"), cS("S1"), cS("S2"), cS("S3"), cS("S4"), cS("S5"), cD("F1", [["1", "SINGLE"], ["2", "SINGLE"], ["x", "EXTRA"]])];
const ACTIVE_BK = ["HOLD", "PENDING", "CONFIRMED", "PART_PAID", "PAID"];

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
type Qy = pg.Pool | pg.ClientBase;
const q = async <X extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = []) => (await pool.query<X>(sql, params)).rows;
const n1 = async (sql: string, params: unknown[] = []): Promise<number> => Number((await q<{ n: number }>(sql, params))[0]?.n ?? -1);
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (table: string) => {
  if (!colCache.has(table) || (colCache.get(table) ?? []).length === 0) colCache.set(table, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [table]));
  return colCache.get(table) ?? [];
};
const tableExists = async (t: string) => (await q<{ r: string | null }>(`SELECT to_regclass($1)::text AS r`, [`"${t}"`]))[0]?.r != null;
const conDef = async (table: string, name: string): Promise<string | null> => (await q<{ def: string }>(
  `SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace WHERE n.nspname = current_schema() AND t.relname = $1 AND c.conname = $2`, [table, name]))[0]?.def ?? null;
const literalsOf = (def: string) => [...def.matchAll(/'((?:[^']|'')*)'::/g)].map((m) => m[1]);
async function insertRow(c: Qy, table: string, row: Rec): Promise<string> {
  const cs = await cols(table);
  if (cs.length === 0) throw new AssertFail(`ไม่มีตาราง ${table}`);
  const v: Rec = { ...row };
  for (const col of cs) {
    if (col.column_name in v || col.is_nullable === "YES" || col.column_default !== null) continue;
    const t = col.data_type;
    if (col.column_name === "id") { v.id = rid("id"); continue; }
    if (t === "text" || t.startsWith("character")) { const d = await conDef(table, `${table}_${col.column_name}_check`); v[col.column_name] = (d && literalsOf(d)[0]) || `qc${hex(3)}`; continue; }
    v[col.column_name] = ["integer", "bigint", "numeric", "double precision", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}"
      : t.startsWith("timestamp") ? new Date() : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const ty = new Map(cs.map((x) => [x.column_name, x.data_type] as [string, string]));
  const keys = Object.keys(v);
  await c.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`,
    keys.map((k) => { const x = v[k]; const t = ty.get(k); if ((t === "jsonb" || t === "json") && x !== null && typeof x !== "string") return JSON.stringify(x); return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}
const GUC_ON = "SET LOCAL shark.ledger_purge = 'on'";
const pubSql = (versionId: string, eff: string) => `UPDATE "VesselDeckPlanVersion" SET status = 'PUBLISHED', "publishedAt" = now(), "effectiveFrom" = '${eff}',
  "berthCount" = (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = '${versionId}'), "sellableBerthCount" = (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = '${versionId}' AND b.sellable) WHERE id = '${versionId}'`;
// ── สองการเชื่อมต่อจริง (แบบ l1.3a1/k1.1): ตัวขวางถือล็อก 1a · ยืนยันผู้รอจริงด้วย pg_stat_activity.wait_event_type='Lock' + pg_blocking_pids ก่อนปล่อย (ไม่พึ่งเวลา) ──
const newClient = async (): Promise<pg.Client> => { const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect(); await c.query("SET lock_timeout = '25s'"); await c.query("SET statement_timeout = '60s'"); return c; };
const pidOf = async (c: pg.ClientBase) => Number((await c.query("SELECT pg_backend_pid() AS p")).rows[0]?.p);
/** ผู้รอล็อกทั้งสาย (ปิดทรานซิทีฟ) ของตัวขวาง */
const waitersOf = async (pid: number) => n1(`WITH RECURSIVE w(p) AS (SELECT $1::int UNION SELECT a.pid FROM pg_stat_activity a JOIN w ON w.p = ANY(pg_blocking_pids(a.pid)) WHERE a.wait_event_type = 'Lock') SELECT (count(*) - 1)::int AS n FROM w`, [pid]);
const waitBlocked = async (pid: number, want = 1, ms = 30_000): Promise<number> => { let b = 0; const t0 = Date.now(); while (Date.now() - t0 < ms && b < want) { await sleep(50); b = await waitersOf(pid); } return b; };
const blocker = async (sql: string, params: unknown[]) => { const c = await newClient(); await c.query("BEGIN"); await c.query(sql, params); return c; };
const lockDep = (depId: string) => blocker(`SELECT id FROM "TripDeparture" WHERE id = $1 FOR UPDATE`, [depId]);
/** ตัวขวางต้องมีผู้รอจริง ≥ n — ไม่งั้นข้อ X เขียวเพราะคำสั่งวิ่งเรียงกันเฉย ๆ */
const mustWait = async (c: pg.Client, n: number) => { const w = await waitBlocked(await pidOf(c), n); if (w < n) throw new AssertFail(`ตัวขวางมีผู้รอ ${w} < ${n} (คำสั่งไม่ได้รอล็อกจริง)`); };
const release = async (c: pg.Client) => { await c.query("COMMIT").catch(() => undefined); await c.end().catch(() => undefined); };

// ═══════════════ ล้าง ═══════════════
const tenantIds: string[] = [];
async function cleanupPlans(tids: string[]): Promise<string> {
  if (!tids.length || !(await tableExists("Vessel"))) return "";
  const c = await pool.connect();
  try {
    await c.query("BEGIN"); await c.query("SET LOCAL lock_timeout = '20s'"); await c.query(GUC_ON);
    for (const t of DEL_ORDER) await c.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]);
    await c.query("COMMIT"); return "GUC";
  } catch (e) { await c.query("ROLLBACK").catch(() => undefined); return `FAILED ${errMsg(e).slice(0, 80)}`; } finally { c.release(); }
}
let tenantTables: string[] | null = null;
async function cleanupTenants(tids: string[]): Promise<void> {
  if (!tids.length) return;
  const how = await cleanupPlans(tids);
  if (how && how !== "GUC") console.log(`  ⚠️ ล้างผัง: ${how}`);
  if (!tenantTables) tenantTables = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
  let pending = [...tenantTables];
  for (let pass = 0; pass < 14 && pending.length; pass++) {
    const next: string[] = [];
    for (const t of pending) {
      const c = await pool.connect();
      try { await c.query("BEGIN"); await c.query(GUC_ON); await c.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); await c.query("COMMIT"); }
      catch { await c.query("ROLLBACK").catch(() => undefined); next.push(t); } finally { c.release(); }
    }
    pending = next;
  }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupGlobal(): Promise<void> {
  try {
    const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
    if (us.length) { for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } } await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); }
  } catch (e) { console.log(`  ⚠️ ลบ user: ${errMsg(e)}`); }
  try { await pool.query(`DELETE FROM "AgentIdentity" WHERE "displayName" LIKE $1`, [`${IDN_MARK}%`]); } catch (e) { console.log(`  ⚠️ ลบตัวตนเอเจนซี่: ${errMsg(e)}`); }
}

const BUCKET_IDS: string[] = [];
const USED_CKS: string[] = [];
/** ถัง ChatRateBucket ของร้าน/หน่วยชั่วคราว (คีย์มี id) + ถังเดาของกุญแจเครื่องที่ใช้ (trips:book:none:<ck> · trips:token:none:<ck>) */
async function cleanupBuckets(idsX: string[], cks: string[]): Promise<void> {
  try {
    for (const t of idsX) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`%${t}%`]);
    if (cks.length) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key = ANY($1::text[])`, [cks.flatMap((k) => [`trips:book:none:${k}`, `trips:token:none:${k}`])]);
  } catch (e) { console.log(`  ⚠️ ลบถัง: ${errMsg(e)}`); }
}

// ═══════════════ main ═══════════════
let exitCode = 1;
const appMods: Rec[] = [];
const DEAD: string[] = [];
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupGlobal();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const DBOK = (await tableExists("Vessel")) && (await tableExists("TripUnit"));
  const TRI = await tryImport("@/lib/modules/trips"), CAPI = await tryImport("@/lib/modules/trips/capacity");
  const DPLI = await tryImport("@/lib/modules/trips/liveaboard/deckplan"), DCOREI = await tryImport("@/lib/modules/trips/liveaboard/deckplan-core");
  const DBI = await tryImport("@/lib/core/db"), SETI = await tryImport("@/lib/core/settings");
  if (DBI.mod) appMods.push(DBI.mod);
  const TR = TRI.mod, CAP = CAPI.mod, DPL = DPLI.mod, DCORE = DCOREI.mod;
  const BERI = existsSync(join(ROOT, "src/lib/modules/trips/liveaboard/berths.ts")) ? await tryImport("@/lib/modules/trips/liveaboard/berths") : { mod: null, err: "ไม่มี liveaboard/berths.ts" };
  const PCI = await tryImport("@/lib/modules/trips/pricing-core"), PRI = await tryImport("@/lib/modules/trips/pricing"), BCI = await tryImport("@/lib/modules/trips/booking-core"), PUBI = await tryImport("@/lib/modules/trips/public-booking");
  const BER = BERI.mod, PCORE = PCI.mod, PRC = PRI.mod, PUBB = PUBI.mod;
  const holdReqShape = R(R(BCI.mod?.holdRequestSchema).shape);
  const VESI = await tryImport("@/lib/modules/trips/liveaboard/vessel"), BMI = existsSync(join(ROOT, "src/lib/modules/trips/liveaboard/berth-map.ts")) ? await tryImport("@/lib/modules/trips/liveaboard/berth-map") : { mod: null, err: "" };
  const VES2 = VESI.mod, BMAP = BMI.mod;
  BUILT = !/if \(row\?\.vesselId\) return fail\(/.test(readFileSync(join(ROOT, "src/lib/modules/trips/products.ts"), "utf8")); // a1c: ด่านผูกเรือถูกถอดแล้ว
  console.log(`  ℹ️ สถานะ a1c: ด่านผูกเรือใน publishProduct ${BUILT ? "ถอดแล้ว ⇒ สร้างแล้ว" : "ยังอยู่ ⇒ ยังไม่สร้าง"}`);
  const needDb = () => { if (!DBOK) throw new AssertFail("ไม่มีตาราง Vessel/TripUnit"); };

  type Ctx = { tenantId: string; actorUserId: string };
  const ALL: [string, Rec][] = [];
  const trf = (name: string): AnyFn => { const f = TR?.[name]; if (typeof f !== "function") throw new AssertFail(`facade trips ไม่มี ${name} (${TRI.err.slice(0, 80)})`); return f as AnyFn; };
  /** เรียกแบบทน throw (ทางขาย · ตัดสินเอง) */
  const tsoft = async (name: string, ...a: unknown[]): Promise<Rec> => { let r: Rec; try { r = asRec(await trf(name)(...a)) ?? { ok: "NONE" }; } catch (e) { r = { ok: "THROW", e: errMsg(e), code: pgCode(e) }; } ALL.push([name, r]); return r; };
  const fsoft = async (f: unknown, name: string, ...a: unknown[]): Promise<Rec> => { if (typeof f !== "function") throw new AssertFail(`ไม่มี ${name}`); let r: Rec; try { r = asRec(await (f as AnyFn)(...a)) ?? { ok: "NONE" }; } catch (e) { r = { ok: "THROW", e: errMsg(e), code: pgCode(e) }; } ALL.push([name, r]); return r; };
  const okR = (r: Rec, what: string): Rec => { if (r.ok !== true) throw new AssertFail(`${what}: ได้ ${fmt(r)}`); return r; };
  const V = (r: Rec, what: string): Rec => R(okR(r, what).value);
  const reasonOf = (r: Rec) => String(R(r.details).reason ?? r.reason ?? "");
  const failR = (r: Rec, code: string | readonly string[], what: string, reason?: string): Rec => {
    const cs: readonly string[] = typeof code === "string" ? [code] : code;
    if (r.ok !== false || !cs.includes(String(r.code)) || (reason !== undefined && reasonOf(r) !== reason)) throw new AssertFail(`${what}: ได้ ${fmt(r)} ต้อง ${cs.join("|")}${reason ? ` reason ${reason}` : ""}`);
    return r;
  };
  const berthClosed = (r: Rec, what: string) => failR(r, "SLOT_CLOSED", what, "BERTH_MODE");
  const noDead = (r: Rec, what: string) => { if (/40P01|deadlock/i.test(JSON.stringify(r))) { DEAD.push(what); throw new AssertFail(`${what}: 40P01 ${fmt(r)}`); } };
  const nowD = () => new Date();

  // ── ร้าน/ผู้ใช้ ──
  const tA = rid("tA"), tB = rid("tB"), uA = rid("uA"), uB = rid("uB");
  let setupErr = "";
  const U: Record<string, string> = {};
  const mkUser = async (tag: string, t: string, role: string, unitAccess: string[], perms: Rec) => {
    const uid = rid(`u${tag}`);
    await insertRow(pool, "User", { id: uid, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ L1.5a1c ${tag}`, updatedAt: nowD() });
    await insertRow(pool, "Membership", { id: rid("mb"), userId: uid, tenantId: t, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(perms), acceptedAt: nowD(), updatedAt: nowD() });
    U[tag] = uid;
  };
  const setS = async (t: string, who: string, changes: Rec[]) => {
    const f = SETI.mod?.setSettings; if (typeof f !== "function") throw new Error(`settings ไม่มี setSettings (${SETI.err.slice(0, 60)})`);
    const r = R(await (f as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U[who] }, { tenantId: t }, changes, { ackLegalWarn: true }));
    if (r.ok !== true) throw new Error(`setSettings: ${fmt(r)}`);
  };
  const unitSet = (u: string, key: string, value: unknown): Rec => ({ key, scope: "UNIT", scopeId: u, value });
  const VATREG = { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 };
  const baseSettings = (u: string): Rec[] => [
    unitSet(u, "trips.sell.departureHorizonDays", 365), unitSet(u, "trips.tax.vatRegistered", VATREG), unitSet(u, "trips.pay.depositPct", 30), unitSet(u, "trips.pay.depositBase", "TRIP_ONLY"),
    unitSet(u, "trips.pay.balanceDueDaysBefore", 60), unitSet(u, "trips.pay.overdueAction", "AUTO_RELEASE"), unitSet(u, "trips.pay.overdueGraceHours", 0), unitSet(u, "trips.sell.holdMinutes", 15),
    unitSet(u, "trips.cancel.autoApproveUpTo", 100_000_000), unitSet(u, "trips.cancel.shopCancelRefund", { EXTERNAL: 50, MIN_NOT_MET: 100, SHOP_FAULT: 100 }), unitSet(u, "trips.cancel.moveFreeWithinDays", 60),
    unitSet(u, "trips.public.bookingEnabled", true),
  ];
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow(pool, "Tenant", { id, name: `ทดสอบ L1.5a1c ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, status: "ACTIVE", updatedAt: nowD() }); tenantIds.push(id); }
    BUCKET_IDS.push(tA, tB, uA, uB);
    for (const [id, t, tag] of [[uA, tA, "a"], [uB, tB, "b"]] as const)
      await insertRow(pool, "BusinessUnit", { id, tenantId: t, type: "TRIPS", name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: nowD() });
    await mkUser("oa", tA, "OWNER", ["*"], {});
    await mkUser("ob", tB, "OWNER", ["*"], {});
    await setS(tA, "oa", baseSettings(uA));
    await setS(tB, "ob", baseSettings(uB));
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => { needDb(); if (setupErr) throw new AssertFail(`ตั้งร้านชั่วคราวไม่ได้: ${setupErr}`); };
  const cx = (tag: string): Ctx => ({ tenantId: tag === "ob" ? tB : tA, actorUserId: U[tag] ?? "" });
  const OA = () => cx("oa");

  // ═══════════════ ฟิกซ์เจอร์: เรือ · ผัง (แบบ l1.3a1) ═══════════════
  type P = { versionId: string };
  type Ves = { t: string; u: string; vessel: string; v1: P; v2: P | null; types: Record<string, string> };
  type Mut = { op: "add"; cabin: string; code: string; kind: string; sellable?: boolean } | { op: "addCabin"; code: string; berths: BS[] } | { op: "rm"; path: string } | { op: "type"; cabin: string; type: string };
  const rowsOf = async (versionId: string): Promise<Rec> => ({
    decks: await q(`SELECT id, name, "sortOrder", canvas, areas, "backgroundFileId" FROM "VesselDeck" WHERE "versionId" = $1 ORDER BY "sortOrder", id`, [versionId]),
    cabins: await q(`SELECT id, "deckId", "cabinKey", code, "cabinTypeId", "bedType", "sellPerBerth", "sortOrder", layout FROM "VesselCabin" WHERE "versionId" = $1 ORDER BY "deckId", "sortOrder", id`, [versionId]),
    berths: await q(`SELECT id, "cabinId", "berthKey", code, "sortOrder", "sortKey", "bedKind", sellable FROM "VesselBerth" WHERE "versionId" = $1 ORDER BY "sortKey", id`, [versionId]),
  });
  async function mkPlanRows(c: Qy, t: string, u: string, vesselId: string, versionId: string, specs: CabinSpec[], types: Record<string, string>): Promise<void> {
    const deckIds = new Map<number, string>();
    for (const d of [...new Set(specs.map((s) => s.deck))].sort((a, b) => a - b)) { const id = rid("dk"); await insertRow(c, "VesselDeck", { id, tenantId: t, unitId: u, versionId, name: { th: `ดาดฟ้า ${d}`, en: `Deck ${d}` }, sortOrder: d, canvas: { mode: "GRID", cols: 12, rows: 4 }, areas: [], updatedAt: nowD() }); deckIds.set(d, id); }
    const perDeck = new Map<number, number>();
    for (const s of specs) {
      const ck = rid("ck");
      await insertRow(c, "VesselCabinProfile", { id: rid("pf"), tenantId: t, unitId: u, vesselId, cabinKey: ck, photoFileIds: [], features: {}, ensuite: true, updatedAt: nowD() });
      const cs = perDeck.get(s.deck) ?? 0; perDeck.set(s.deck, cs + 1);
      const cid = rid("cb");
      await insertRow(c, "VesselCabin", { id: cid, tenantId: t, unitId: u, versionId, vesselId, deckId: deckIds.get(s.deck) ?? "", cabinKey: ck, code: s.code, cabinTypeId: types[s.type] ?? "", bedType: s.bedType, sellPerBerth: s.sell, layout: { x: cs * 2, y: s.deck, w: 2, h: 1 }, sortOrder: cs, updatedAt: nowD() });
      for (const [i, [bc, kind, sell]] of s.berths.entries()) await insertRow(c, "VesselBerth", { id: rid("bt"), tenantId: t, unitId: u, versionId, cabinId: cid, berthKey: rid("bk"), code: bc, sortOrder: i, sortKey: sk(s.deck, cs, i), bedKind: kind, sellable: sell !== false, updatedAt: nowD() });
    }
  }
  async function copyPlan(c: Qy, from: string, to: string, suf: string): Promise<void> {
    const remap: Record<string, Record<string, string>> = { VesselDeck: { id: `x.id || '${suf}'`, versionId: `'${to}'` }, VesselCabin: { id: `x.id || '${suf}'`, versionId: `'${to}'`, deckId: `x."deckId" || '${suf}'` }, VesselBerth: { id: `x.id || '${suf}'`, versionId: `'${to}'`, cabinId: `x."cabinId" || '${suf}'` } };
    for (const t of ["VesselDeck", "VesselCabin", "VesselBerth"]) { const cl = (await cols(t)).map((x) => x.column_name); const m = remap[t] ?? {}; await c.query(`INSERT INTO "${t}" (${cl.map((k) => `"${k}"`).join(", ")}) SELECT ${cl.map((k) => m[k] ?? `x."${k}"`).join(", ")} FROM "${t}" x WHERE x."versionId" = $1`, [from]); }
  }
  async function applyMut(c: Qy, v: { t: string; u: string; types?: Record<string, string> }, versionId: string, m: Mut): Promise<void> {
    const cab = async (code: string) => (await c.query(`SELECT c.id, c."sortOrder" so, d."sortOrder" dso FROM "VesselCabin" c JOIN "VesselDeck" d ON d.id = c."deckId" WHERE c."versionId" = $1 AND c.code = $2`, [versionId, code])).rows[0] as Rec | undefined;
    if (m.op === "type") { const cb = await cab(m.cabin); if (!cb) throw new AssertFail(`ไม่มีเคบิน ${m.cabin}`); await c.query(`UPDATE "VesselCabin" SET "cabinTypeId" = $2 WHERE id = $1`, [cb.id, v.types?.[m.type] ?? ""]); return; }
    if (m.op === "rm") { const [cc, bc] = m.path.split("/"); const cb = await cab(cc ?? ""); await c.query(`DELETE FROM "VesselBerth" WHERE "cabinId" = $1 AND code = $2`, [cb?.id, bc]); return; }
    if (m.op === "add") {
      const cb = await cab(m.cabin); if (!cb) throw new AssertFail(`ไม่มีเคบิน ${m.cabin}`);
      const n = Number((await c.query(`SELECT coalesce(max("sortOrder"), -1) + 1 AS n FROM "VesselBerth" WHERE "cabinId" = $1`, [cb.id])).rows[0]?.n ?? 0);
      await insertRow(c, "VesselBerth", { id: rid("bt"), tenantId: v.t, unitId: v.u, versionId, cabinId: cb.id, berthKey: rid("bk"), code: m.code, sortOrder: n, sortKey: sk(Number(cb.dso), Number(cb.so), n), bedKind: m.kind, sellable: m.sellable !== false, updatedAt: nowD() });
      return;
    }
    const any = (await c.query(`SELECT c."deckId", c."vesselId", c."cabinTypeId", d."sortOrder" dso FROM "VesselCabin" c JOIN "VesselDeck" d ON d.id = c."deckId" WHERE c."versionId" = $1 AND c."bedType" = 'BUNK' LIMIT 1`, [versionId])).rows[0] as Rec;
    const so = Number((await c.query(`SELECT coalesce(max("sortOrder"), -1) + 1 AS n FROM "VesselCabin" WHERE "deckId" = $1`, [any.deckId])).rows[0]?.n ?? 0);
    const ck = rid("ck"), cid = rid("cb");
    await insertRow(c, "VesselCabinProfile", { id: rid("pf"), tenantId: v.t, unitId: v.u, vesselId: any.vesselId, cabinKey: ck, photoFileIds: [], features: {}, ensuite: true, updatedAt: nowD() });
    await insertRow(c, "VesselCabin", { id: cid, tenantId: v.t, unitId: v.u, versionId, vesselId: any.vesselId, deckId: any.deckId, cabinKey: ck, code: m.code, cabinTypeId: any.cabinTypeId, bedType: "BUNK", sellPerBerth: true, layout: { x: so * 2, y: 2, w: 2, h: 1 }, sortOrder: so, updatedAt: nowD() });
    for (const [i, [bc, kind, sell]] of m.berths.entries()) await insertRow(c, "VesselBerth", { id: rid("bt"), tenantId: v.t, unitId: v.u, versionId, cabinId: cid, berthKey: rid("bk"), code: bc, sortOrder: i, sortKey: sk(Number(any.dso), so, i), bedKind: kind, sellable: sell !== false, updatedAt: nowD() });
  }
  /** เรือชั่วคราว · v1 PUBLISHED 1 ม.ค. · v2 = สำเนา v1 + muts (ร่าง หรือ PUBLISHED eff2 ถ้า pub2) */
  async function mkVes(code: string, o: { t?: string; u?: string; spec?: CabinSpec[]; muts?: Mut[]; pub2?: boolean } = {}): Promise<Ves> {
    const t = o.t ?? tA, u = o.u ?? uA;
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      const vessel = rid("ves");
      await insertRow(c, "Vessel", { id: vessel, tenantId: t, unitId: u, code: `${code}${hex(2).toUpperCase()}`.slice(0, 12), name: { th: `เรือทดสอบ ${code}`, en: `QC ${code}` }, status: "ACTIVE", maxGuests: 40, photoFileIds: [], resourceId: null, updatedAt: nowD() });
      const types: Record<string, string> = {};
      for (const k of ["S", "D", "E"]) { const id = rid("typ"); await insertRow(c, "VesselCabinType", { id, tenantId: t, unitId: u, vesselId: vessel, code: k, name: { th: k, en: k }, basePriceMinor: 100_000, currency: "THB", photoFileIds: [], sortOrder: 0, status: "ACTIVE", updatedAt: nowD() }); types[k] = id; }
      const v1 = rid("ver");
      await insertRow(c, "VesselDeckPlanVersion", { id: v1, tenantId: t, unitId: u, vesselId: vessel, version: 1, status: "DRAFT", updatedAt: nowD() });
      await mkPlanRows(c, t, u, vessel, v1, o.spec ?? SPEC08, types);
      await c.query(pubSql(v1, "2027-01-01"));
      let v2: string | null = null;
      if (o.muts) {
        v2 = rid("ver");
        await insertRow(c, "VesselDeckPlanVersion", { id: v2, tenantId: t, unitId: u, vesselId: vessel, version: 2, status: "DRAFT", basedOnVersionId: v1, effectiveFrom: EFF2, updatedAt: nowD() });
        await copyPlan(c, v1, v2, `v2${hex(2)}`);
        for (const m of o.muts) await applyMut(c, { t, u, types }, v2, m);
        if (o.pub2) await c.query(pubSql(v2, EFF2));
      }
      await c.query("COMMIT");
      return { t, u, vessel, v1: { versionId: v1 }, v2: v2 ? { versionId: v2 } : null, types };
    } catch (e) { await c.query("ROLLBACK").catch(() => undefined); throw e; } finally { c.release(); }
  }
  const v2of = (v: Ves): string => { if (!v.v2) throw new AssertFail("ฟิกซ์เจอร์ไม่มี v2"); return v.v2.versionId; };
  type Prod = { id: string; opt: string; t: string; u: string; adult: string; child: string; infant: string; park: string; slug: string };
  /** สินค้า LIVEABOARD (DRAFT · ผูกเรือ) + ตัวเลือก 3 คืน · ประเภทคน ADULT CHILD (นับที่) INFANT (ไม่นับ) · ราคากลาง ADULT ฿1,000 (บรรทัดทัวร์)
   *  ราคาเคบิน (L1.3 · paxTypeId null): S ฿27,900 · D ฿32,900 · E ไม่มีแถว (PRICE_MISSING) · INFANT ฿0 ทุกเคบิน · ค่าอุทยาน PER_PAX ฿1,800 เก็บแทน */
  const CABIN_PRICE: Record<string, number> = { S: 2_790_000, D: 3_290_000 };
  const mkProd = async (v: Ves | null, o: { status?: string; currency?: string; noVessel?: boolean } = {}): Promise<Prod> => {
    const slug = `l15b-${hex(5)}`;
    const t = v?.t ?? tA, u = v?.u ?? uA, id = rid("prd"), opt = rid("opt"), adult = rid("pt"), child = rid("pt"), infant = rid("pt"), park = rid("xp");
    await insertRow(pool, "TripProduct", { id, tenantId: t, unitId: u, slug, productType: "LIVEABOARD", sourceKind: "OWN", status: o.status ?? "DRAFT", title: JSON.stringify({ th: "ทริปเรือทดสอบ L1.5b", en: "QC L1.5b" }), body: "{}", currency: o.currency ?? "THB", deepDive: false, crossBorder: false, vesselId: o.noVessel ? null : (v?.vessel ?? null), updatedAt: nowD() });
    await insertRow(pool, "TripOption", { id: opt, tenantId: t, unitId: u, productId: id, name: JSON.stringify({ th: "ห้องรวม" }), durationMin: null, nights: 3, sortOrder: 1, active: true, updatedAt: nowD() });
    for (const [pid, code, cc, so] of [[adult, "ADULT", true, 0], [child, "CHILD", true, 1], [infant, "INFANT", false, 2]] as const)
      await insertRow(pool, "TripPaxType", { id: pid, tenantId: t, unitId: u, productId: id, code, label: JSON.stringify({ th: code, en: code }), countsCapacity: cc, active: true, sortOrder: so, updatedAt: nowD() });
    const price = (paxTypeId: string | null, cabinTypeId: string | null, amountMinor: number) => insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: t, unitId: u, productId: id, optionId: null, paxTypeId, cabinTypeId, seasonId: null, departureId: null, currency: "THB", amountMinor, weekdayMask: null, priority: 0, updatedAt: nowD() });
    await price(adult, null, 100_000); await price(child, null, 80_000); await price(infant, null, 0);
    if (v) for (const [k, amt] of Object.entries(CABIN_PRICE)) { await price(null, v.types[k] ?? "", amt); await price(infant, v.types[k] ?? "", 0); }
    await insertRow(pool, "TripExtra", { id: park, tenantId: t, unitId: u, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: 180_000, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), active: true, updatedAt: nowD() });
    return { id, opt, t, u, adult, child, infant, park, slug };
  };
  let hmSeq = 0;
  const nextStart = (date: string) => new Date(`${date}T01:00:00Z`).getTime() + (hmSeq++ % 300) * MIN;
  /** รอบเตียงจากฟิกซ์เจอร์ (แถวเตียงตรงฐานด้วย unitsForVersion แบบ l1.3a1 · v = ผังที่รอบชี้) */
  const mkBerthDep = async (v: Ves, p: Prod, date: string, o: { version?: string } = {}): Promise<string> => {
    const ver = o.version ?? v.v1.versionId;
    const rows = await rowsOf(ver); const ufv = DCORE?.unitsForVersion; if (typeof ufv !== "function") throw new AssertFail("deckplan-core ไม่มี unitsForVersion");
    const us = asArr((ufv as AnyFn)(rows));
    const id = rid("dep"), startsAt = new Date(nextStart(date));
    await insertRow(pool, "TripDeparture", { id, tenantId: p.t, unitId: p.u, productId: p.id, optionId: p.opt, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 3 * 86_400_000), status: "OPEN", capacity: us.filter((x) => x.status === "FREE").length, vesselId: v.vessel, deckPlanVersionId: ver, cutoffAt: startsAt, updatedAt: nowD() });
    await pool.query(`INSERT INTO "TripUnit" (id, "tenantId", "unitId", "departureId", "berthId", "cabinId", "sortKey", status, version, "updatedAt") SELECT x.id, $1, $2, $3, x.b, x.c, x.s, x.st, 0, now() FROM unnest($4::text[], $5::text[], $6::text[], $7::text[], $8::text[]) AS x(id, b, c, s, st)`,
      [p.t, p.u, id, us.map((x) => String(x.id)), us.map((x) => String(x.berthId)), us.map((x) => String(x.cabinId)), us.map((x) => String(x.sortKey)), us.map((x) => String(x.status))]);
    return id;
  };
  /** รอบนับที่นั่ง (deckPlanVersionId NULL) */
  const mkSeatDep = async (p: Prod, date: string, o: { capacity?: number; sold?: number; status?: string } = {}): Promise<string> => {
    const id = rid("dep"), startsAt = new Date(nextStart(date));
    await insertRow(pool, "TripDeparture", { id, tenantId: p.t, unitId: p.u, productId: p.id, optionId: p.opt, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 3 * 86_400_000), status: o.status ?? "OPEN", capacity: o.capacity ?? 21, sold: o.sold ?? 0, cutoffAt: startsAt, updatedAt: nowD() });
    return id;
  };
  const depRow = async (id: string) => (await q<Rec>(`SELECT id, status, capacity, sold, held, reserved, version, "vesselId" AS ves, "deckPlanVersionId" AS v, "tenantId", "unitId" FROM "TripDeparture" WHERE id = $1`, [id]))[0] ?? {};
  const counters = async (id: string) => { const d = await depRow(id); return [num(d.capacity), num(d.sold), num(d.held), num(d.reserved)]; };
  type URow = { id: string; cab: string; bc: string; kind: string; status: string; holdId: string | null; bookingItemId: string | null; sortKey: string };
  const unitsOf = async (dep: string): Promise<URow[]> => q<URow>(`SELECT u.id, c.code AS cab, b.code AS bc, b."bedKind" AS kind, u.status, u."holdId", u."bookingItemId", u."sortKey" FROM "TripUnit" u JOIN "VesselBerth" b ON b.id = u."berthId" JOIN "VesselCabin" c ON c.id = u."cabinId" WHERE u."departureId" = $1 ORDER BY u."sortKey", u.id`, [dep]);
  /** id ของเตียงในเคบิน (เตียงหลักทั้งหมด · extra ⇒ รวมเตียงเสริม) เรียง sortKey */
  const ids = async (dep: string, cabins: string[], o: { extra?: boolean } = {}) => (await unitsOf(dep)).filter((u) => cabins.includes(u.cab) && (o.extra || u.kind !== "EXTRA")).map((u) => u.id);
  const fpUnits = async (dep: string) => (await q<{ h: string }>(`SELECT md5(string_agg(concat_ws('|', id, status, "holdId", "bookingItemId", "berthId", version), ',' ORDER BY id)) AS h FROM "TripUnit" WHERE "departureId" = $1`, [dep]))[0]?.h ?? "";
  const holdRow = async (id: string) => (await q<Rec>(`SELECT id, status, purpose, "qtyPublic", "qtyAllot", "unitIds", "bookingId", "basketId", "expiresAt", "requestHash" FROM "TripHold" WHERE id = $1`, [id]))[0] ?? {};
  const bkRow = async (id: string) => (await q<Rec>(`SELECT id, status, version, "paidSatang", "refundedSatang", "departureId", "policySnapshot" FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};

  /**
   * ข้อคงที่ §1.1 I-1…I-5 ของรอบเตียง (ตัวช่วยเดียว · เรียกหลังทุกคำสั่ง) — คืนรายการที่ผิด (ว่าง = ผ่าน)
   * I-3 ใช้ departureIntegrity ของ L1.2 กับผังที่รอบชี้ ณ ตอนตรวจ
   */
  let I6COL: boolean | null = null;
  const invOf = async (depId: string): Promise<string[]> => {
    const d = await depRow(depId); const bad: string[] = [];
    if (!d.id) return [`ไม่พบรอบ ${depId}`];
    const us = await q<Rec>(`SELECT id, "berthId", "cabinId", "sortKey", status, "holdId", "bookingItemId", "allotmentId" FROM "TripUnit" WHERE "departureId" = $1`, [depId]);
    const cnt = (s: string) => us.filter((u) => u.status === s).length;
    if (cnt("SOLD") !== num(d.sold)) bad.push(`I-1 SOLD ${cnt("SOLD")} ≠ sold ${String(d.sold)}`);
    if (cnt("HELD") !== num(d.held)) bad.push(`I-1 HELD ${cnt("HELD")} ≠ held ${String(d.held)}`);
    if (cnt("ALLOTTED") !== num(d.reserved)) bad.push(`I-1 ALLOTTED ${cnt("ALLOTTED")} ≠ reserved ${String(d.reserved)}`);
    if (us.filter((u) => u.status !== "BLOCKED").length !== num(d.capacity)) bad.push(`I-1 ไม่ BLOCKED ${us.filter((u) => u.status !== "BLOCKED").length} ≠ capacity ${String(d.capacity)}`);
    const stale = us.filter((u) => (u.status === "FREE" || u.status === "BLOCKED") && (u.holdId !== null || u.bookingItemId !== null));
    if (stale.length) bad.push(`I-2 เตียง FREE/BLOCKED ยังผูก holdId/bookingItemId ${stale.length} แถว`);
    if (us.some((u) => u.status === "HELD" && u.bookingItemId !== null)) bad.push("I-2 เตียง HELD มี bookingItemId");
    // ORACLE-EDIT L1.4a2 (a2-m6 · §4.11): I-6 เตียงที่ไม่ใช่ HELD/SOLD ไม่มี shareSex/paxTypeId — ตรวจเมื่อคอลัมน์มี (ไม่แดงย้อนหลัง)
    if (I6COL === null) I6COL = (await cols("TripUnit")).some((c) => c.column_name === "shareSex");
    if (I6COL) { const n6 = await n1(`SELECT count(*)::int AS n FROM "TripUnit" WHERE "departureId" = $1 AND status NOT IN ('HELD', 'SOLD') AND ("shareSex" IS NOT NULL OR "paxTypeId" IS NOT NULL)`, [depId]); if (n6) bad.push(`I-6 เตียงที่ไม่ใช่ HELD/SOLD มีเพศ/ประเภทคน ${n6} แถว`); }
    const hids = [...new Set(us.filter((u) => u.holdId).map((u) => String(u.holdId)))];
    const holds = new Map((await q<Rec>(`SELECT h.id, h.status, h."unitIds", h."qtyPublic", h."qtyAllot", h."bookingId", b.status AS bst FROM "TripHold" h LEFT JOIN "TripBooking" b ON b.id = h."bookingId" WHERE h.id = ANY($1::text[])`, [hids])).map((h) => [String(h.id), h] as [string, Rec]));
    const items = new Map((await q<Rec>(`SELECT id, "bookingId", active FROM "TripBookingItem" WHERE id = ANY($1::text[])`, [us.filter((u) => u.bookingItemId).map((u) => String(u.bookingItemId))])).map((i) => [String(i.id), i] as [string, Rec]));
    for (const u of us) {
      if (u.status === "HELD") {
        const h = holds.get(String(u.holdId));
        if (!h || h.status !== "ACTIVE" || !strs(h.unitIds).includes(String(u.id))) { bad.push(`I-4 เตียง HELD ${String(u.id).slice(-6)} ไม่ชี้ hold ACTIVE ที่มี id ใน unitIds (${fmt(h ? [h.status, strs(h.unitIds).length] : null)})`); break; }
      }
      if (u.status === "SOLD") {
        const h = holds.get(String(u.holdId));
        if (!h || h.status !== "CONVERTED" || h.bookingId === null || !ACTIVE_BK.includes(String(h.bst))) { bad.push(`I-4 เตียง SOLD ${String(u.id).slice(-6)} ไม่ชี้ hold CONVERTED ของการจอง active (${fmt(h ? [h.status, h.bst] : null)})`); break; }
        if (u.bookingItemId !== null) { const it = items.get(String(u.bookingItemId)); if (!it || it.active !== true || it.bookingId !== h.bookingId) { bad.push(`I-4 เตียง SOLD ชี้บรรทัดที่ไม่ active/ไม่ใช่ของการจอง`); break; } }
      }
    }
    const act = await q<Rec>(`SELECT id, "unitIds", "qtyPublic", "qtyAllot" FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [depId]);
    const sumAct = act.reduce((s, h) => s + num(h.qtyPublic) + num(h.qtyAllot), 0);
    if (sumAct !== num(d.held)) bad.push(`I-5 held ${String(d.held)} ≠ Σ hold ACTIVE ${sumAct}`);
    for (const h of act) { const u = strs(h.unitIds); if (u.length && (u.length !== num(h.qtyPublic) || num(h.qtyAllot) !== 0 || us.filter((x) => x.holdId === h.id && x.status === "HELD").length !== u.length)) { bad.push(`I-5 hold ${String(h.id).slice(-6)} |unitIds| ${u.length} · qtyPublic ${String(h.qtyPublic)} · แถว HELD ไม่ตรง`); break; } }
    if (d.v) {
      const ver = (await q<Rec>(`SELECT status, "vesselId" FROM "VesselDeckPlanVersion" WHERE id = $1`, [d.v]))[0];
      const di = DCORE?.departureIntegrity;
      if (typeof di !== "function") bad.push("ไม่มี departureIntegrity");
      else { const ig = (di as AnyFn)(ver ? { rows: await rowsOf(String(d.v)), vesselOk: ver.vesselId === d.ves, status: ver.status } : null, us, { capacity: num(d.capacity), sold: num(d.sold), held: num(d.held), reserved: num(d.reserved) }); if (ig) bad.push(`I-3 departureIntegrity: ${fmt(ig)}`); }
    }
    return bad;
  };
  const binv = async (depId: string, what = ""): Promise<void> => { const b = await invOf(depId); if (b.length) throw new AssertFail(`${what} ข้อคงที่: ${b.slice(0, 4).join(" · ")}`); };
  // ── ctx ของทางขาย ──
  const SC = (o: { unit?: string; tenant?: string; ch?: string; actor?: Rec; now?: Date } = {}): Rec => ({ tenantId: o.tenant ?? tA, unitId: o.unit ?? uA, channel: o.ch ?? "COUNTER", actor: o.actor ?? { kind: "STAFF", userId: U[o.tenant === tB ? "ob" : "oa"] ?? "x" }, now: o.now ?? NOW, locale: "th" });
  const SCB = (now?: Date) => SC({ tenant: tB, unit: uB, now });
  const PUB = (now?: Date): Rec => SC({ ch: "WEB", actor: { kind: "PUBLIC", clientKey: `ck${hex()}` }, now });
  const key = () => `qck${hex(8)}`;
  const hold = (ctx: Rec, dep: string, unitIds: string[], o: { qty?: number; purpose?: string; bookingId?: string; idem?: string; capKey?: string } = {}) =>
    tsoft("placeHold", ctx, { departureId: dep, qty: o.qty ?? unitIds.length, unitIds, idempotencyKey: o.idem ?? key(), ...(o.purpose ? { purpose: o.purpose } : {}), ...(o.bookingId ? { bookingId: o.bookingId } : {}), ...(o.capKey ? { capKey: o.capKey } : {}) });
  const holdOk = async (ctx: Rec, dep: string, unitIds: string[], o: Parameters<typeof hold>[3] = {}): Promise<string> => String(V(await hold(ctx, dep, unitIds, o), "placeHold เตียง").holdId);
  const sweep = (now: Date, tid = tA) => tsoft("runExpireHolds", now, { tenantIds: [tid] });
  /** runExpireHolds คืน {expired, departures, offered, failed} (ไม่ใช่ {ok}) — สำเร็จ = ไม่ throw + failed ว่าง */
  const sweepOk = (r: Rec, what: string): Rec => { if (r.ok === "THROW" || r.ok === false || asArr(r.failed).length) throw new AssertFail(`${what}: ${fmt(r)}`); return r; };
  const inTx = async (body: (tx: unknown) => Promise<unknown>, tid = tA, uid = uA): Promise<Rec> => {
    const td = DBI.mod?.tenantDb; if (typeof td !== "function") throw new AssertFail(`โหลด tenantDb ไม่ได้ (${DBI.err.slice(0, 80)})`);
    const db = R((td as AnyFn)({ tenantId: tid, unitId: uid })); const tr = db.$transaction as ((f: (tx: unknown) => Promise<unknown>, o?: Rec) => Promise<unknown>) | undefined;
    if (typeof tr !== "function") throw new AssertFail("tenantDb ไม่มี $transaction");
    try { return R(await tr.call(db, body, { timeout: 60_000, maxWait: 60_000 })); }
    catch (e) { const c = (e as { code?: unknown; details?: unknown }).code; return typeof c === "string" ? { ok: false, code: c, details: (e as { details?: unknown }).details ?? null, thrown: true } : { ok: "THROW", e: errMsg(e) }; }
  };
  /** ยืนยัน hold เตียงผ่านการจอง (ทางเดียวที่ถูกตาม MJ-3(ก)) */
  const convertFor = (holdId: string, bookingId: string, now = NOW) => inTx((tx) => (CAP?.convertHoldForBookingInTx as AnyFn)(tx, SC({ now }), { holdId }, bookingId) as Promise<unknown>);
  const returnInTx = (dep: string, qty: number, bookingId?: string, now = NOW) => inTx((tx) => trf("returnSoldInTx")(tx, SC({ now }), { departureId: dep, qty, ...(bookingId ? { bookingId } : {}) }) as Promise<unknown>);

  // ── การจองด้วยบริการจริง (a3: ห้าม STAND-IN — ไม่มี standIn/berthBooking ในไฟล์นี้ · A3-M1) ──
  const lineOf = (p: Prod, dep: string, a: number): Rec => ({ productKind: "TRIP", unitId: p.u, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.adult, qty: a }], extras: [] });
  let bkN = 0;
  const booker = () => { bkN++; return { name: `ลูกค้าทดสอบ L14 ${bkN}`, phone: `08${String(10_000_000 + bkN * 7_919 + Number.parseInt(hex(2), 16)).slice(-8)}` }; };
  const quote = async (ctx: Rec, lines: Rec[]) => V(await tsoft("quoteTrips", ctx, { lines }, {}), "quoteTrips");
  type Bk = { id: string; holdId: string; dep: string; payable: number };
  /** STAFF bookTripsNow (PAY_LATER ⇒ CONFIRMED + hold CONVERTED · PAY_NOW ⇒ HOLD + hold PAYMENT ACTIVE) บนรอบนับที่นั่ง */
  const book = async (p: Prod, dep: string, o: { a?: number; pay?: "PAY_LATER" | "PAY_NOW"; now?: Date } = {}): Promise<Bk> => {
    const ctx = SC({ now: o.now ?? NOW }); const lines = [lineOf(p, dep, o.a ?? 2)];
    const qv = await quote(ctx, lines);
    const v = await tsoft("bookTripsNow", ctx, { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `n${hex(6)}`, booker: booker(), pay: { method: o.pay ?? "PAY_LATER" } }, {});
    const ref = asArr(okR(v, "bookTripsNow").value)[0] ?? {};
    const id = String(ref.bookingId);
    const h = (await q<{ id: string }>(`SELECT id FROM "TripHold" WHERE "bookingId" = $1 ORDER BY "createdAt" DESC LIMIT 1`, [id]))[0]?.id ?? "";
    const snap = R((await bkRow(id)).policySnapshot);
    return { id, holdId: h, dep, payable: num(R(snap.totals).payableSatang) };
  };
  const refundFlow = async (b: Bk, now = at(2 * HOUR)): Promise<Rec> => {
    const ctx = SC({ now });
    const r = V(await tsoft("requestTripRefund", ctx, { bookingId: b.id, expectedVersion: num((await bkRow(b.id)).version), reasonKind: "CUSTOMER", choice: "MONEY", reason: "ลูกค้าขอยกเลิก", idempotencyKey: `r${hex(6)}` }), "requestTripRefund");
    if (r.status === "QUOTED") V(await tsoft("decideTripRefund", ctx, { requestId: r.requestId, decision: "APPROVE", idempotencyKey: `d${hex(6)}` }), "decideTripRefund");
    return tsoft("executeTripRefund", ctx, { requestId: r.requestId, idempotencyKey: `x${hex(6)}` });
  };
  // ORACLE-EDIT L1.4a1a r1 (ผู้เขียนข้อสอบ · ตรวจกับโค้ดแล้ว): บริการยกเลิกรอบนับ confirmBookings เฉพาะการจองที่ขายแล้ว (cancel-departure.ts:53 SOLD · :231–232)
  //   เดิมนับ HOLD/PENDING ด้วย ⇒ C-3 ได้ BOOKINGS_CHANGED ก่อนถึงทางปล่อยเตียง (ข้อสอบผิด · ผู้สร้างรายงานถูก)
  const confirmBookingsOf = (dep: string) => n1(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "departureId" = $1 AND status = ANY($2::text[])`, [dep, ["CONFIRMED", "PART_PAID", "PAID"]]);
  const cancelDep = async (dep: string, now = at(HOUR)) => fsoft(TR?.cancelDepartureWithBookings, "cancelDepartureWithBookings", OA(), { unitId: uA, departureId: dep, expectedVersion: num((await depRow(dep)).version), kind: "EXTERNAL", reason: "พายุเข้า ทดสอบยกเลิกรอบ", confirmBookings: await confirmBookingsOf(dep), idempotencyKey: `cd${hex(6)}` }, { now });
  const revOf = async (vid: string) => Number((await q<{ r: number }>(`SELECT revision AS r FROM "VesselDeckPlanVersion" WHERE id = $1`, [vid]))[0]?.r ?? 0);
  const preview = (vid: string) => fsoft(DPL?.previewImpact, "previewImpact", OA(), { unitId: uA, versionId: vid, effectiveFrom: EFF2 });
  const publishV = async (vid: string, o: { pin?: string[]; token?: string } = {}) => fsoft(DPL?.publishVersion, "publishVersion", OA(), { unitId: uA, versionId: vid, expectedRevision: await revOf(vid), idempotencyKey: `qc-${hex(8)}`, effectiveFrom: EFF2, ...(o.token ? { impactToken: o.token } : {}), pin: (o.pin ?? []).map((departureId) => ({ departureId })) });
  const retireV = (vid: string) => fsoft(DPL?.retireVersion, "retireVersion", OA(), { unitId: uA, versionId: vid, idempotencyKey: `qc-${hex(8)}` });
  const depImpact = (r: Rec, dep: string) => asArr(R(r.report).departures).find((x) => x.departureId === dep) ?? {};
  /** ตรวจรูป {ok} ของการถือที่แพ้: BERTH_TAKEN เท่านั้น */
  const taken = (r: Rec, what: string) => failR(r, "BERTH_TAKEN", what);

  // ═══════════════ ตัวช่วยของรอบ a1b ═══════════════
  let VES: Ves | null = null; let PRD: Prod | null = null;
  const fx = async () => { needSetup(); if (!VES) VES = await mkVes("FX"); if (!PRD) PRD = await mkProd(VES); return { v: VES, p: PRD }; };
  let dateN = 0;
  const nextDate = () => `2027-05-${pad(10 + (dateN++ % 18), 2)}`;
  /** id VesselCabin ของผังที่รอบชี้ ตามรหัสเคบิน */
  const cab = async (dep: string, code: string): Promise<string> => (await q<{ id: string }>(`SELECT c.id FROM "VesselCabin" c JOIN "TripDeparture" d ON d."deckPlanVersionId" = c."versionId" WHERE d.id = $1 AND c.code = $2`, [dep, code]))[0]?.id ?? `nocab-${code}`;
  const cabs = async (dep: string, codes: string[]) => Promise.all(codes.map((c) => cab(dep, c)));
  type Pax = { a?: number; c?: number; i?: number };
  const paxOf = (p: Prod, x: Pax): Rec[] => [[p.adult, x.a ?? 0], [p.child, x.c ?? 0], [p.infant, x.i ?? 0]].filter(([, n]) => Number(n) > 0).map(([paxTypeId, qty]) => ({ paxTypeId, qty }));
  /** บรรทัดเตียง (SN-1): เหมาเคบิน (wholeCabinIds) + เตียงเสริม (unitIds) */
  const bl = (p: Prod, dep: string, wholeCabinIds: string[], x: Pax = { a: 2 }, o: { unitIds?: string[]; extras?: Rec[]; promo?: string } = {}): Rec => ({
    productKind: "TRIP", unitId: p.u, productId: p.id, slotId: dep, optionId: p.opt, pax: paxOf(p, x), ...(wholeCabinIds.length ? { wholeCabinIds } : {}), ...(o.unitIds ? { unitIds: o.unitIds } : {}), extras: o.extras ?? [], ...(o.promo ? { promoCode: o.promo } : {}),
  });
  const tl = (p: Prod, dep: string, a = 2): Rec => ({ productKind: "TRIP", unitId: p.u, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.adult, qty: a }], extras: [] });
  const qt = (ctx: Rec, lines: Rec[]) => tsoft("quoteTrips", ctx, { lines }, {});
  const qtl = (ctx: Rec, line: Rec) => fsoft(PRC?.quoteTripLine ?? TR?.quoteTripLine, "quoteTripLine", ctx, line, {});
  type HB = { r: Rec; v: Rec; q: Rec; lines: Rec[]; key: string; ctx: Rec };
  const holdB = async (ctx: Rec, lines: Rec[], o: { key?: string; purpose?: "SHOP_CONFIRM"; split?: boolean; q?: Rec; token?: string } = {}): Promise<HB> => {
    const qv = o.q ?? V(await qt(ctx, lines), "quoteTrips");
    const key = o.key ?? `h${hex(6)}`;
    const r = await tsoft("holdTrips", ctx, { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: key, ...(o.purpose ? { holdPurpose: o.purpose } : {}), ...(o.split ? { acceptSplit: true } : {}), ...(o.token ? { basketToken: o.token } : {}) }, {});
    return { r, v: R(r.value), q: qv, lines, key, ctx };
  };
  const holdBOk = async (ctx: Rec, lines: Rec[], o: Parameters<typeof holdB>[2] = {}): Promise<HB> => { const h = await holdB(ctx, lines, o); okR(h.r, "holdTrips"); return h; };
  const confirmB = async (h: HB, o: { ctx?: Rec; pay?: "PAY_LATER" | "PAY_NOW"; lines?: Rec[]; q?: Rec | null; onExpired?: "REHOLD"; split?: boolean; key?: string } = {}): Promise<Rec> => {
    const ctx = o.ctx ?? h.ctx; const lines = o.lines ?? h.lines;
    const qv = o.q === null ? h.q : (o.q ?? V(await qt(ctx, lines), "quoteTrips (ยืนยัน)"));
    return tsoft("confirmTrips", ctx, { basketId: h.v.basketId, holdIds: h.v.holdIds, idempotencyKey: o.key ?? `c${hex(6)}`, quoteId: qv.quoteId, quote: { lines }, booker: booker(), pay: { method: o.pay ?? "PAY_LATER" }, ...(o.onExpired ? { onExpired: o.onExpired } : {}), ...(o.split ? { acceptSplit: true } : {}) }, {});
  };
  const bookNowB = async (ctx: Rec, lines: Rec[], o: { split?: boolean; q?: Rec; pay?: "PAY_LATER" | "PAY_NOW" } = {}): Promise<Rec> => {
    const qv = o.q ?? V(await qt(ctx, lines), "quoteTrips");
    return tsoft("bookTripsNow", ctx, { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `n${hex(6)}`, booker: booker(), pay: { method: o.pay ?? "PAY_LATER" }, ...(o.split ? { acceptSplit: true } : {}) }, {});
  };
  const refs = (r: Rec) => asArr(r.value);
  const basketRows = async (basketId: unknown) => q<Rec>(`SELECT id, status FROM "TripBooking" WHERE "basketId" = $1 ORDER BY id`, [String(basketId)]);
  const holdsOfBasket = async (basketId: unknown) => q<Rec>(`SELECT id, status, purpose, "unitIds", "qtyPublic", "expiresAt", "bookingId", "departureId", "idempotencyKey" FROM "TripHold" WHERE "basketId" = $1 ORDER BY id`, [String(basketId)]); // ORACLE-EDIT L1.5a1c F-1
  const nBaskets = () => n1(`SELECT count(*)::int AS n FROM "SellBasket" WHERE "tenantId" = $1`, [tA]);
  const nHolds = () => n1(`SELECT count(*)::int AS n FROM "TripHold" WHERE "tenantId" = $1`, [tA]);
  const nBookings = () => n1(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "tenantId" = $1`, [tA]);
  /** ไม่มีการเขียน: ตะกร้า/hold/การจอง/เตียง/ตัวนับเท่าเดิม */
  const snap = async (deps: string[]) => JSON.stringify([await nBaskets(), await nHolds(), await nBookings(), ...(await Promise.all(deps.map(async (d) => [await fpUnits(d), await counters(d)])))]);
  const sameSnap = async (s0: string, deps: string[], what: string) => eq(await snap(deps), s0, `${what}: มีการเขียน`);
  /** ผลแกนจริง: loadPricingInput ของบรรทัดที่ไม่มีเตียง + cabinTypeId → resolveTripPrice (ฟังก์ชันบริสุทธิ์ของแกน) */
  const coreOf = async (ctx: Rec, line: Rec, cabinTypeId: string | null): Promise<Rec> => {
    const lpi = PRC?.loadPricingInput, rtp = PCORE?.resolveTripPrice; if (typeof lpi !== "function" || typeof rtp !== "function") throw new AssertFail("ไม่มี loadPricingInput/resolveTripPrice");
    const { wholeCabinIds: _w, unitIds: _u, ...plain } = line;
    const li = R(await (lpi as AnyFn)(ctx, plain, {})); if (li.ok !== true) throw new AssertFail(`loadPricingInput: ${fmt(li)}`);
    const input = { ...R(li.value), ...(cabinTypeId ? { cabinTypeId } : {}) };
    const r = R((rtp as AnyFn)(input)); if (r.ok !== true) return r;
    return R(r.value);
  };
  const moneyView = (pq: Rec) => ({ totals: pq.totals, items: asArr(pq.items).map((i) => [i.kind, i.itemRef ?? i.label, i.qty, i.unitMinor, i.amountSatang, i.vatSatang ?? null]) });
  const ctOf = async (dep: string, code: string) => (await q<{ t: string }>(`SELECT c."cabinTypeId" AS t FROM "VesselCabin" c JOIN "TripDeparture" d ON d."deckPlanVersionId" = c."versionId" WHERE d.id = $1 AND c.code = $2`, [dep, code]))[0]?.t ?? "";
  const extraUnit = async (dep: string, cabCode: string) => (await unitsOf(dep)).find((u) => u.cab === cabCode && u.kind === "EXTRA")?.id ?? "";
  /** PRICE_MISSING ของแกน = VALIDATION details.reason PRICE_MISSING (หรือรหัสตรง) */
  const priceMissing = (r: Rec, what: string) => { if (!(r.ok === false && (r.code === "PRICE_MISSING" || reasonOf(r) === "PRICE_MISSING"))) throw new AssertFail(`${what}: ได้ ${fmt(r)} ต้อง PRICE_MISSING`); };
  const quoteLinePayable = (qv: Rec, i: number) => asArr(asArr(qv.lines)[i]?.items).reduce((s, it) => s + num(R(it.amount).satang), 0);
  // ═══════════════ ตัวช่วยที่ยืมจาก l1.5a1a ═══════════════
  const sqlOf = async <T,>(f: () => Promise<T>): Promise<{ r: T; sql: string[] }> => { sqlLog.length = 0; logging = true; let r: T; try { r = await f(); } finally { logging = false; } return { r, sql: [...sqlLog] }; };
  const MAIN_D = 3_290_000, PARK = 180_000;
  const IMG03 = { payable: 6_940_000, deposit: 1_974_000, balance: 4_966_000 }; // ภาพ 03 · README :34
  let laN = 0;
  /** วันเดินทางกรกฎาคม 2027 (> 60 วันจาก NOW 1 เม.ย. ⇒ มีงวดมัดจำ + ส่วนที่เหลือ) */
  const laDate = () => `2027-07-${pad(1 + (laN++ % 28), 2)}`;
  const ckey = () => `ck_${hex(20)}`;
  const PUBC = (o: { now?: Date; ch?: string; ck?: string; tenant?: string; unit?: string } = {}): Rec => ({ tenantId: o.tenant ?? tA, unitId: o.unit ?? uA, channel: o.ch ?? "WEB", actor: { kind: "PUBLIC", clientKey: o.ck ?? ckey() }, now: o.now ?? NOW, locale: "th" });
  const AGC = (): Rec => ({ tenantId: tA, unitId: uA, channel: "AGENT_PORTAL", actor: { kind: "AGENT", agentAccountId: rid("acc"), agentUserId: rid("au") }, now: NOW, locale: "th" });
  let LAV: Ves | null = null; let LAP: Prod | null = null;
  const lafx = async () => { needSetup(); if (!LAV) LAV = await fixt("เรือ LA", () => mkVes("LA")); if (!LAP) LAP = await fixt("สินค้า LA ACTIVE", () => mkProd(LAV, { status: "ACTIVE" })); return { v: LAV as Ves, p: LAP as Prod }; };
  const laDep = async () => { const f = await lafx(); const d = await fixt("รอบเตียง", () => mkBerthDep(f.v, f.p, laDate())); return { ...f, d }; };
  const bt = () => randomBytes(32).toString("base64url");
  type PH = { r: Rec; v: Rec; q: Rec; lines: Rec[]; ctx: Rec; token: string; qr: Rec };
  /** ทางตะกร้าของ PUBLIC (รูป platform/trips-book.ts:810–:835): quoteTrips → holdTrips (basketToken) */
  const pubHold = async (ctx: Rec, lines: Rec[], o: { token?: string; key?: string } = {}): Promise<PH> => {
    const token = o.token ?? bt();
    const qr = await qt(ctx, lines);
    if (qr.ok !== true) return { r: qr, v: {}, q: {}, lines, ctx, token, qr };
    const qv = R(qr.value);
    const r = await tsoft("holdTrips", ctx, { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: o.key ?? `bh_${hex(8)}`, basketToken: token }, {});
    return { r, v: R(r.value), q: qv, lines, ctx, token, qr };
  };
  const pubHoldOk = async (ctx: Rec, lines: Rec[], what: string): Promise<PH> => { const h = await pubHold(ctx, lines); okR(h.qr, `${what}: quoteTrips`); okR(h.r, `${what}: holdTrips`); return h; };
  const pubConfirm = (h: PH, o: { now?: Date; key?: string; onExpired?: string; booker?: Rec } = {}) =>
    tsoft("confirmTrips", o.now ? { ...h.ctx, now: o.now } : h.ctx, { holdIds: h.v.holdIds, basketId: h.v.basketId, basketToken: h.token, quote: { lines: h.lines }, quoteId: h.q.quoteId, idempotencyKey: o.key ?? `bc_${hex(8)}`, booker: o.booker ?? booker(), pay: { method: "PAY_NOW" }, ...(o.onExpired ? { onExpired: o.onExpired } : {}) }, {});
  /** การจองสาธารณะเหมาเคบินที่ยืนยันแล้ว (สถานะ HOLD รอชำระ) */
  const pubBooking = async (cabins: string[], o: { d?: string; a?: number } = {}) => {
    const f = o.d ? { ...(await lafx()), d: o.d } : await laDep();
    const h = await pubHoldOk(PUBC(), [bl(f.p, f.d, await cabs(f.d, cabins), { a: o.a ?? 2 * cabins.length })], "จองสาธารณะ");
    const c = await pubConfirm(h); const ref = asArr(okR(c, "confirmTrips PUBLIC").value)[0] ?? {};
    return { ...f, h, id: String(ref.bookingId), ref };
  };
  const pubHoldsOf = (dep: string) => q<Rec>(`SELECT id, "qtyPublic", "unitIds", "idempotencyKey", status FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE' AND left("idempotencyKey", 4) = 'pub:'`, [dep]);
  const closedCh = (r: Rec, what: string) => failR(r, "SLOT_CLOSED", what, "BERTH_CHANNEL_CLOSED");
  const touchesBerth = (sql: string[]) => sql.filter((x) => /"TripUnit"|"VesselCabin"|"VesselBerth"/.test(x)).length;
  const tline = (p: Prod, dep: string, a = 2): Rec => ({ productKind: "TRIP", unitId: p.u, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.adult, qty: a }], extras: [] });
  const resOf = (r: Rec) => [r.ok, r.code ?? null, reasonOf(r) || null];

  // ═══════════════ ตัวช่วยของรอบ L1.5 a1b (platform) ═══════════════
  const BKI = existsSync(join(ROOT, "src/lib/platform/trips-book.ts")) ? await tryImport("@/lib/platform/trips-book") : { mod: null, err: "ไม่มี platform/trips-book.ts" };
  const TPI = await tryImport("@/lib/platform/trips-public"), TSI = await tryImport("@/lib/platform/trips-self");
  const AGSI = await tryImport("@/lib/modules/agency/agent-sell"), APTI = await tryImport("@/lib/modules/agency/agent-portal"), ALVI = await tryImport("@/lib/modules/agency/links-vm"), AGMI = await tryImport("@/lib/modules/agency");
  const BKM = BKI.mod, TPUB = TPI.mod, TSELF = TSI.mod;
  const TSCI = await tryImport("@/lib/platform/trips-self-core"); // ORACLE-EDIT L1.5a1c r1
  const SECRET = String(process.env.SESSION_SECRET ?? "");
  const sha256h = (s: string) => createHash("sha256").update(s).digest("hex");
  type PLog = { name: string; la: boolean; r: Rec };
  const PLAT: PLog[] = [];
  const CKS = USED_CKS;
  /** กุญแจเครื่องของหน้าสาธารณะ (รูป CLIENT_KEY_RE ของ trips-book.ts:137) — ใหม่ทุกครั้ง ⇒ ถังของแต่ละข้อไม่ปนกัน */
  const pck = () => { const k = `pc_${hex(20)}`; CKS.push(k); return k; };
  const pfn = (m: Rec | null, name: string, err: string): AnyFn => { const f = m?.[name]; if (typeof f !== "function") throw new AssertFail(`ไม่มี ${name} (${err.slice(0, 80)})`); return f as AnyFn; };
  const pcall = async (m: Rec | null, err: string, name: string, la: boolean, ...a: unknown[]): Promise<Rec> => {
    const f = pfn(m, name, err); let r: Rec;
    try { r = asRec(await f(...a)) ?? { ok: "NONE" }; } catch (e) { r = { ok: "THROW", e: errMsg(e) }; }
    PLAT.push({ name, la, r }); return r;
  };
  const bk = (name: string, la: boolean, input: Rec, now: Date = NOW) => pcall(BKM, BKI.err, name, la, input, { now });
  const SA = `${SLUG}${STAMP}-a`, SB = `${SLUG}${STAMP}-b`;
  /** SN-3 ref เคบิน = bookPublicRef(กุญแจ, ร้าน, "cabin", `${departureId}:${VesselCabin.id}`) — ผูกร้าน + รอบ */
  const cabRef = (tenant: string, dep: string, cabinId: string): string => String(pfn(TPUB, "bookPublicRef", TPI.err)(SECRET, tenant, "cabin", `${dep}:${cabinId}`));
  const crefs = async (dep: string, codes: string[], tenant = tA) => (await cabs(dep, codes)).map((id) => cabRef(tenant, dep, id));
  const slotT = (tenant: string, dep: string): string => String(pfn(TPUB, "bookSlotToken", TPI.err)(tenant, dep));
  const nonceOf = (tenant: string, purpose: "hold" | "confirm", now: Date, ageMs = 60_000): string => {
    const r = pfn(BKM, "issueBookFormNonce", BKI.err)({ now: new Date(now.getTime() - ageMs), scope: { tenantId: tenant, purpose } });
    if (typeof r !== "string") throw new FixFail(`issueBookFormNonce: ${fmt(r)}`); return r;
  };
  const depDate = async (dep: string) => String((await q<{ d: string }>(`SELECT "localDate"::text AS d FROM "TripDeparture" WHERE id = $1`, [dep]))[0]?.d ?? "");
  const nq = (x: Pax): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const [k, n] of [["ADULT", x.a], ["CHILD", x.c], ["INFANT", x.i]] as const) if ((n ?? 0) > 0) out[`n.${k}`] = String(n);
    return out;
  };
  type LaReq = { slug: string; dep: string; refs?: string[]; c?: unknown; pax?: Pax; seen?: number; ck?: string; now?: Date; tenant?: string; shop?: string; extra?: Rec; kind?: boolean; noT?: boolean };
  const laFormOf = async (o: LaReq): Promise<Rec> => {
    const now = o.now ?? NOW; const tenant = o.tenant ?? tA;
    return { d: await depDate(o.dep), ...(o.noT ? {} : { t: slotT(tenant, o.dep) }), c: "c" in o ? o.c : (o.refs ?? []).join(","), ...nq(o.pax ?? { a: 2 }), nonce: nonceOf(tenant, "hold", now), seen: String(o.seen ?? IMG03.payable), ...(o.extra ?? {}) };
  };
  /** SN-2: startBookHold ของหน้าเรือ = input.kind "liveaboard" (ไม่มี kind = ทางทัวร์เดิม) */
  const laHoldF = (o: LaReq, form: Rec): Promise<Rec> => bk("startBookHold", o.kind !== false, { shop: o.shop ?? SA, productSlug: o.slug, ...(o.kind === false ? {} : { kind: "liveaboard" }), form, acceptLanguage: "th", clientKey: o.ck ?? pck() }, o.now ?? NOW);
  const laHold = async (o: LaReq): Promise<Rec> => laHoldF(o, await laFormOf(o));
  const laQuote = async (o: LaReq & { query?: Rec }): Promise<Rec> => bk("quoteBookSelection", o.kind !== false, {
    shop: o.shop ?? SA, productSlug: o.slug, ...(o.kind === false ? {} : { kind: "liveaboard" }),
    query: o.query ?? { d: await depDate(o.dep), t: slotT(o.tenant ?? tA, o.dep), ...(o.refs ? { c: o.refs.join(",") } : {}), ...nq(o.pax ?? { a: 2 }) }, acceptLanguage: "th", clientKey: o.ck ?? pck(),
  }, o.now ?? NOW);
  const PHONE = new Map<string, string>();
  const pConfirm = async (h: Rec, o: { now?: Date; tenant?: string; shop?: string; seen?: number; extra?: Rec; la?: boolean } = {}): Promise<Rec> => {
    const now = o.now ?? at(10_000); const ph = String(booker().phone);
    const r = await bk("confirmBookHold", o.la !== false, { shop: o.shop ?? SA, basketToken: h.basketToken, sel: h.sel, form: { name: `ผู้จอง L15b ${STAMP}`, phone: ph, email: "", accept: "on", nonce: nonceOf(o.tenant ?? tA, "confirm", now), seen: String(o.seen ?? IMG03.payable), ...(o.extra ?? {}) }, clientKey: pck() }, now);
    if (r.ok === true) PHONE.set(String(r.token), ph);
    return r;
  };
  const pCheckout = (h: Rec, now: Date, la = true) => bk("loadBookCheckout", la, { shop: SA, basketToken: h.basketToken, sel: h.sel, lang: "th", acceptLanguage: "th", clientKey: pck() }, now);
  const pRes = (token: unknown, now: Date, la = true) => bk("openBookReservation", la, { shop: SA, token, lang: "th", acceptLanguage: "th", clientKey: pck() }, now);
  const bkIdOf = async (token: unknown) => String((await q<{ id: string }>(`SELECT id FROM "TripBooking" WHERE "publicTokenHash" = $1`, [sha256h(String(token))]))[0]?.id ?? "");
  const basketOf = async (token: unknown) => (await q<Rec>(`SELECT id, status, attribution FROM "SellBasket" WHERE "publicTokenHash" = $1`, [sha256h(String(token))]))[0] ?? null;
  const holdsOfTok = async (token: unknown) => { const b = await basketOf(token); return b ? holdsOfBasket(b.id) : []; };
  const selJson = (sel: unknown): string => { const m = /^v1\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]{22}$/.exec(String(sel)); return m ? Buffer.from(m[1] ?? "", "base64url").toString("utf8") : ""; };
  const fakeRef = () => Array.from(randomBytes(12)).map((b) => "abcdefghijklmnopqrstuvwxyz234567"[b % 32]).join("");
  const fieldsOf = (r: Rec) => (Array.isArray(r.fields) ? [...(r.fields as unknown[])].map(String).sort() : null);
  const invalid = (r: Rec, field: string, what: string) => { if (!(r.ok === false && r.code === "INVALID" && (fieldsOf(r) ?? []).includes(field))) throw new AssertFail(`${what}: ได้ ${fmt(r)} ต้อง INVALID[${field}]`); };
  const ERR = (r: Rec, code: string, what: string) => { if (!(r.ok === false && r.code === code)) throw new AssertFail(`${what}: ได้ ${fmt(r)} ต้อง ${code}`); };
  /** ผลรูป "ไม่พบ" ของสองฟังก์ชันหน้าสินค้า (เทียบกับ slug ที่ไม่มีจริง · ผลทั้งก้อน) */
  const nfShape = async (slug: string, o: { kind?: boolean; shop?: string } = {}): Promise<unknown[]> => {
    const sh = o.shop ?? SA; const kind = o.kind === false ? {} : { kind: "liveaboard" };
    const d = "2027-07-05";
    const a = await bk("quoteBookSelection", o.kind !== false, { shop: sh, productSlug: slug, ...kind, query: { d }, acceptLanguage: "th", clientKey: pck() });
    const b = await bk("startBookHold", o.kind !== false, { shop: sh, productSlug: slug, ...kind, form: { d, t: "aaaaaaaaaaaa", c: fakeRef(), "n.ADULT": "2", nonce: nonceOf(tA, "hold", NOW), seen: "1" }, acceptLanguage: "th", clientKey: pck() });
    return [a, b];
  };
  const NF = [{ ok: false, code: "NOT_FOUND" }, { ok: false, code: "NOT_FOUND" }];
  /** สินค้าเรือที่มองเห็นได้ + รอบเตียงใหม่ (LAP ของ h2 · ACTIVE · THB · ผูกเรือ) */
  const LA_DEPS: string[] = [];
  const la = async () => { const f = await laDep(); LA_DEPS.push(f.d); return { ...f, slug: f.p.slug }; };
  /** ยอดของบรรทัดเหมาเคบินจากบริการ (PUBLIC · ทางที่ a1a เปิด) = ค่า `seen` ที่หน้าแสดง */
  const svcSeen = async (p: Prod, dep: string, codes: string[], pax: Pax): Promise<number> => num(R(R(V(await qt(PUBC(), [bl(p, dep, await cabs(dep, codes), pax)]), "quoteTrips PUBLIC").totals).payable).satang);
  const okHold = (r: Rec, what: string): Rec => { if (r.ok !== true) throw new AssertFail(`${what}: ได้ ${fmt(r)}`); eq(Object.keys(r).sort(), ["basketToken", "expiresAt", "lang", "ok", "sel", "shopSlug"], `${what}: คีย์ผลถือ`); return r; };
  const FAIL_KEYS = ["ok", "code", "reason", "retryAfterSec", "fields", "totalSatang", "heldTotalSatang", "rehold", "token", "shopSlug", "back", "lang", "holdLimited", "pending"];
  const failKeysOk = (r: Rec, what: string, allowed: readonly string[] = FAIL_KEYS) => { const bad = Object.keys(r).filter((k) => !allowed.includes(k)); eq(bad, [], `${what}: คีย์นอกสัญญา`); };
  /** BookRehold ของหน้าเรือ (SN-6): kind "liveaboard" · slug · d/m/t · c = ref ชุดเดิม · n.* เดิม · ไม่มี a */
  const laRehold = (rh: unknown, slug: string, dep: { d: string; t: string }, refs: string[], pax: Record<string, string>, what: string) => {
    const r = R(rh); const qy = R(r.query);
    eq([r.kind, r.productSlug, qy.d, qy.m, qy.t, "a" in qy], ["liveaboard", slug, dep.d, dep.d.slice(0, 7), dep.t, false], `${what}: kind/slug/d/m/t/a`);
    eq(sorted(String(qy.c ?? "").split(",").filter(Boolean)), sorted(refs), `${what}: c`);
    eq(Object.fromEntries(Object.entries(qy).filter(([k]) => k.startsWith("n."))), pax, `${what}: n.*`);
  };
  // ── ทัวร์ (ทางเดิม · ตัวควบคุม/golden) ──
  const mkTour = async (tag: string): Promise<Prod> => fixt(`สินค้าทัวร์ ${tag}`, async () => {
    const id = rid("prd"), opt = rid("opt"), adult = rid("pt"), slug = `l15bt-${tag}-${hex(4)}`;
    await insertRow(pool, "TripProduct", { id, tenantId: tA, unitId: uA, slug, productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทัวร์ทดสอบ L1.5b ${tag}`, en: `QC tour ${tag}` }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, vesselId: null, publishedAt: nowD(), updatedAt: nowD() });
    await insertRow(pool, "TripOption", { id: opt, tenantId: tA, unitId: uA, productId: id, name: JSON.stringify({ th: "รอบเช้า" }), durationMin: 480, nights: 0, sortOrder: 1, active: true, updatedAt: nowD() });
    await insertRow(pool, "TripPaxType", { id: adult, tenantId: tA, unitId: uA, productId: id, code: "ADULT", label: JSON.stringify({ th: "ผู้ใหญ่", en: "Adult" }), countsCapacity: true, active: true, sortOrder: 0, updatedAt: nowD() });
    await insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: tA, unitId: uA, productId: id, optionId: null, paxTypeId: adult, cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: 150_000, weekdayMask: null, priority: 0, updatedAt: nowD() });
    return { id, opt, t: tA, u: uA, adult, child: adult, infant: adult, park: "", slug };
  });
  let TOUR1: Prod | null = null;
  const tour1 = async () => (TOUR1 ??= await mkTour("t1"));
  const tourDep = async (t?: Prod) => { const p = t ?? (await tour1()); return { t: p, d: await fixt("รอบทัวร์", () => mkSeatDep(p, laDate())) }; };
  const tourQuote = async (t: Prod, d: string, o: { a?: number; extra?: Rec; now?: Date } = {}) =>
    bk("quoteBookSelection", false, { shop: SA, productSlug: t.slug, query: { d: await depDate(d), t: slotT(tA, d), "n.ADULT": String(o.a ?? 2), ...(o.extra ?? {}) }, acceptLanguage: "th", clientKey: pck() }, o.now ?? NOW);
  const tourSeen = async (t: Prod, d: string, o: { a?: number; extra?: Rec } = {}): Promise<number> => fixt("ยอดทัวร์ (quoteBookSelection)", async () => { const r = await tourQuote(t, d, o); const s = R(r.summary); if (r.ok !== true || !isInt(s.totalSatang)) throw new Error(fmt(r)); return Number(s.totalSatang); });
  const isInt = (v: unknown): v is number => typeof v === "number" && Number.isSafeInteger(v);
  const tourFormOf = async (t: Prod, d: string, o: { a?: number; seen?: number; extra?: Rec; now?: Date } = {}): Promise<Rec> => ({ d: await depDate(d), t: slotT(tA, d), "n.ADULT": String(o.a ?? 2), nonce: nonceOf(tA, "hold", o.now ?? NOW), seen: String(o.seen ?? (await tourSeen(t, d, { a: o.a, extra: o.extra }))), ...(o.extra ?? {}) });
  const tourHoldF = (t: Prod, form: Rec, now: Date = NOW) => bk("startBookHold", false, { shop: SA, productSlug: t.slug, form, acceptLanguage: "th", clientKey: pck() }, now);
  // ── เอเจนซี่ ──
  type AgFx = { acc: string; agu: string; mem: string; code: string; linkId: string };
  let AG: AgFx | null = null;
  const agFx = async (): Promise<AgFx> => AG ?? (AG = await fixt("บัญชีเอเจนซี่ + ผู้ใช้ + ลิงก์ทั้งร้าน", async () => {
    const ag = AGMI.mod; if (!ag) throw new Error(`import agency: ${AGMI.err}`);
    await (ag.installAgencyPricingPort as AnyFn)();
    const tr = R(await (ag.ensureAgentTiers as AnyFn)({ tenantId: tA, actorUserId: U.oa })); if (tr.ok !== true) throw new Error(`ensureAgentTiers ${fmt(tr)}`);
    const tier = String(asArr(tr.tiers).find((x) => x.code === "B")?.id ?? asArr(tr.tiers)[0]?.id ?? "");
    const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ"; const idn = rid("idn"); const acc = rid("acc"); const agu = rid("agu"); const mem = rid("mem");
    await insertRow(pool, "AgentIdentity", { id: idn, displayName: `${IDN_MARK} G ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE", updatedAt: nowD() });
    await insertRow(pool, "AgentAccount", { id: acc, tenantId: tA, identityId: idn, kind: "AGENT", code: `QG${hex(2)}`.toUpperCase(), status: "ACTIVE", tierId: tier || null, partyId: rid("party"), unitIds: [uA], legalName: `${IDN_MARK} บจก. G`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false, approvedAt: nowD(), updatedAt: nowD() });
    await insertRow(pool, "AgentBalance", { agentAccountId: acc, tenantId: tA, updatedAt: nowD() });
    await insertRow(pool, "AgentUser", { id: agu, identityId: idn, displayName: `${IDN_MARK} G ผู้ใช้`, role: "OWNER", status: "ACTIVE", updatedAt: nowD() });
    await insertRow(pool, "AgentAccountMember", { id: mem, tenantId: tA, agentAccountId: acc, agentUserId: agu, role: "OWNER", active: true, addedByAgentUserId: agu, updatedAt: nowD() });
    const lr = R(await (ag.createAgentLink as AnyFn)({ tenantId: tA, actorUserId: U.oa }, { agentAccountId: acc, showBrand: true, idempotencyKey: key() }));
    const link = R(lr.link); if (lr.ok !== true || !link.id || !link.code) throw new Error(`createAgentLink ${fmt(lr)}`);
    return { acc, agu, mem, code: String(link.code), linkId: String(link.id) };
  }));
  const scopeOf = (g: AgFx): Rec => ({ agentUserId: g.agu, tenantId: tA, agentAccountId: g.acc, memberId: g.mem, role: "OWNER" });
  const agAvail = (g: AgFx, productId: string) => pcall(AGSI.mod, AGSI.err, "agentAvailability", false, { agentUserId: g.agu }, { productId, from: "2027-07-01", to: "2027-07-31" }, { now: NOW });
  /** ร้าน A มี PaymentProfile (QR) — ตั้งครั้งเดียว */
  let PP = false;
  const payProfile = async () => { if (PP) return; await fixt("PaymentProfile ร้าน A", () => insertRow(pool, "PaymentProfile", { id: rid("pp"), tenantId: tA, promptpayId: "0812345678", displayName: "ร้านทดสอบ L15b", updatedAt: nowD() })); PP = true; };
  /** การจองเรือผ่าน platform จริง (ถือ → ยืนยัน) — ใช้ในข้อที่ตัวถือ/ยืนยันไม่ใช่สิ่งที่ตรวจโดยตรง แต่ยังเป็นโค้ด a1b ⇒ ล้ม = AssertFail (NOTBUILT ก่อนสร้าง) */
  const laBooked = async (codes: string[] = ["D1"], pax: Pax = { a: 2 }) => {
    const f = await la(); const refs = await crefs(f.d, codes); const seen = codes.length === 1 && codes[0] === "D1" && pax.a === 2 && !pax.c && !pax.i ? IMG03.payable : await svcSeen(f.p, f.d, codes, pax);
    const h = okHold(await laHold({ slug: f.slug, dep: f.d, refs, pax, seen }), "ถือ (ฟิกซ์เจอร์ของข้อ)");
    const c = await pConfirm(h, { seen }); okR(c, "ยืนยัน (ฟิกซ์เจอร์ของข้อ)");
    return { ...f, refs, h, token: String(c.token), id: await bkIdOf(c.token), seen };
  };
  const tourBooked = async () => {
    const { t, d } = await tourDep(); const seen = await tourSeen(t, d);
    return fixt("การจองทัวร์ผ่าน platform", async () => {
      const h = await tourHoldF(t, await tourFormOf(t, d, { seen })); if (h.ok !== true) throw new Error(`startBookHold ทัวร์ ${fmt(h)}`);
      const c = await pConfirm(h, { seen, la: false }); if (c.ok !== true) throw new Error(`confirmBookHold ทัวร์ ${fmt(c)}`);
      return { t, d, h, token: String(c.token), id: await bkIdOf(c.token), seen };
    });
  };
  /** ค่าตรึงจากฐาน session/trips @aba65d763 (SN-12 · วัดรอบ 0 สองครั้งตรงกัน) */
  const TPINS: Record<string, number> = { tourSelSql: 52, tourHoldSql: 86, tourConfirmSql: 88, tourAgentAvailSql: 20 };
  const tpinned = (k: string, n: number) => { INFO.push(`PIN ${k}: sql ${n}`); const p = TPINS[k] ?? -1; if (p < 0) throw new AssertFail(`ยังไม่ตรึงค่า ${k} (วัดได้ ${n})`); eq(n, p, `${k} เท่าฐาน`); };

  // ═══════════════ ตัวช่วยของรอบ a1c ═══════════════
  const CHN = await tryImport("@/lib/modules/trips/channels"), KEYS = await tryImport("@/lib/modules/agency/api-keys"), MED = await tryImport("@/lib/modules/agency/media");
  await mkUser("st", tA, "STAFF", [uA], { "trips.product.view": true, "trips.product.edit": true });
  const src = (rel: string) => readFileSync(join(ROOT, rel), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
  const prodRow = async (id: string) => (await q<Rec>(`SELECT status, "publishedAt" FROM "TripProduct" WHERE id = $1`, [id]))[0] ?? {};
  const events = async (id: string, type = "trips.product.published") => n1(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1 AND type = $2 AND payload->>'productId' = $3`, [tA, type, id]);
  const audits = async (id: string) => n1(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.product.publish' AND "targetId" = $2`, [tA, id]);
  const publish = (p: Prod, who: Ctx = OA()) => tsoft("publishProduct", who, { unitId: p.u, productId: p.id });
  let PV: Ves | null = null;
  const ves = async () => (PV ??= await fixt("เรือ", () => mkVes("PB")));
  /** สินค้าเรือ DRAFT ครบเงื่อนไข + รอบมีผัง 1 รอบ */
  const ready = async (o: { currency?: string; noVessel?: boolean; noDep?: boolean } = {}) => { const v = await ves(), p = await fixt("สินค้า DRAFT", () => mkProd(v, { status: "DRAFT", currency: o.currency, noVessel: o.noVessel })), d = o.noDep ? "" : await fixt("รอบ", () => (o.noVessel ? mkSeatDep(p, laDate()) : mkBerthDep(v, p, laDate()))); if (d && !o.noVessel) LA_DEPS.push(d); return { v, p, d, slug: p.slug }; };
  /** เผยแพร่ผ่านบริการจริง (ก่อนถอดด่าน = BAD_STATE ⇒ ข้อ st2 เป็น "ยังไม่สร้าง") */
  const live = async () => { const f = await ready(); okR(await publish(f.p), "publishProduct สินค้าผูกเรือ"); return f; };
  const visible = async (slug: string) => asRec(await (PUBB?.findPublicLiveaboard as AnyFn)({ tenantId: tA, unitIds: [uA] }, slug)) !== null;
  const heldOn = async (f: { p: Prod; d: string; slug: string }) => okHold(await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D1"]) }), "ถือ");

  // ═══════════════ PC ═══════════════
  section("PC", "ตัวควบคุมบนฐาน");
  await st("PC-1", "สินค้าทัวร์ DRAFT เผยแพร่ได้ (ฟิกซ์เจอร์/สิทธิ์/บริการใช้ได้จริง) · event 1 · audit 1 · publishedAt มีค่า", async () => {
    const t = await mkTour("pc"); await pool.query(`UPDATE "TripProduct" SET status = 'DRAFT', "publishedAt" = NULL WHERE id = $1`, [t.id]); okR(await publish(t), "publish ทัวร์"); const r = await prodRow(t.id); eq([r.status, r.publishedAt !== null, await events(t.id), await audits(t.id)], ["ACTIVE", true, 1, 1], "ผล");
  });
  await st("PC-2", "สินค้าเรือที่ตั้ง ACTIVE ตรงฐาน เปิดหน้าลูกค้า ถือ ยืนยัน ได้ครบวง (สิ่งที่ a1c เปิดให้ร้านทำเองใช้งานได้แล้ว)", async () => { await payProfile(); const b = await laBooked(); eq(R(okR(await pRes(b.token, at(MIN)), "หน้าการจอง").vm).state, "PAY", "PAY"); });

  // ═══════════════ N ═══════════════
  section("N", "ลำดับเปิดขาย · จอร้านไม่ค้างปิด");
  await st("N-1", "ลำดับเปิดขาย: ถ้าด่านเผยแพร่ถูกถอดแล้ว หน้ายืนยันทางเรือ (b2) ต้องมีปุ่มเปลี่ยนเคบินที่ปล่อย hold — ห้ามถอดก่อน", () => { const b2 = src("src/components/book/BookCheckout.tsx").includes("book-change-cabin"); ok(!BUILT || b2, "ถอดด่านเผยแพร่ก่อนมีปุ่มเปลี่ยนเคบิน"); INFO.push(`N-1: b2 ${b2 ? "มีแล้ว" : "ยังไม่มี"} · ด่านเผยแพร่ ${BUILT ? "ถอดแล้ว" : "ยังอยู่"}`); });
  await st2("N-2", "จอร้านไม่ปิดปุ่มเผยแพร่เพราะผูกเรือ และไม่บอกว่ารอระบบจองเตียง: ไม่มีที่ใช้ lvb.notOnSale* · lvb.what.sale* · lvb.cal.legend ในจอ · ข้อความสองภาษาไม่มี \"รอระบบจองเตียง\"", () => {
    const files = ["ProductsScreenEditor.tsx", "LiveaboardTab.tsx", "DeparturePanel.tsx", "DeparturesCalendar.tsx", "LiveaboardParts.tsx"].map((f) => `src/components/trips/${f}`);
    eq(files.filter((f) => existsSync(join(ROOT, f)) && /lvb\.(notOnSale\w*|what\.sale\w*|cal\.legend)/.test(src(f))), [], "จอที่ยังบอกว่าขายไม่ได้"); ok(!/lvbLocked\s*=[^;]*\blinked\b/.test(src("src/components/trips/ProductsScreenEditor.tsx")), "ปุ่มเผยแพร่ยังปิดเพราะผูกเรือ");
    ok(!/รอระบบจองเตียง|ระบบขายเตียงจะพร้อม/.test(readFileSync(join(ROOT, "src/messages/th/trips.json"), "utf8")) && !/waiting for berth booking|until berth booking is ready/i.test(readFileSync(join(ROOT, "src/messages/en/trips.json"), "utf8")), "ข้อความเก่า");
  });
  await st("N-3", "ด่านสินค้าของผู้ให้บริการ (S1.1 · sourceKind SUPPLIER) ใน publishProduct ยังอยู่ — a1c ถอดเฉพาะด่านผูกเรือ", () => { ok(/sourceKind === "SUPPLIER"\) return fail\("BAD_STATE"/.test(src("src/lib/modules/trips/products.ts")), "ด่าน SUPPLIER หาย"); });

  // ═══════════════ P ═══════════════
  section("P", "publishProduct สินค้าผูกเรือ");
  await st2("P-1", "ครบเงื่อนไข ⇒ ACTIVE · publishedAt · event 1 · audit 1 · ตัวหาเรือเห็น (ก่อนเผยแพร่ไม่เห็น) · ลูกค้าถือ → ยืนยัน → หน้าการจองได้ครบวงผ่านสินค้าที่ร้านเผยแพร่เอง", async () => {
    await payProfile(); const f = await ready(); eq([await visible(f.slug), await laQuote({ slug: f.slug, dep: f.d })], [false, { ok: false, code: "NOT_FOUND" }], "ก่อนเผยแพร่");
    const r = okR(await publish(f.p), "publish"); const w = await prodRow(f.p.id); eq([r.status, w.status, w.publishedAt !== null, await events(f.p.id), await audits(f.p.id), await visible(f.slug)], ["ACTIVE", "ACTIVE", true, 1, 1, true], "ผล");
    const h = await heldOn(f), c = okR(await pConfirm(h), "ยืนยัน"); eq(R(okR(await pRes(c.token, at(MIN)), "หน้าการจอง").vm).state, "PAY", "ครบวง"); await binv(f.d, "P-1");
  });
  await st2("P-2", "ขาดเงื่อนไข ⇒ PUBLISH_INCOMPLETE บอกรายการ (ไม่มีชื่อไทย · ไม่มีตัวเลือก · ไม่มีคนที่นับที่) คง DRAFT ไม่มี event · ลูกค้าไม่เห็น", async () => {
    const f = await ready(); await pool.query(`UPDATE "TripProduct" SET title = '{"en":"x"}' WHERE id = $1`, [f.p.id]); await pool.query(`UPDATE "TripOption" SET active = false WHERE "productId" = $1`, [f.p.id]); await pool.query(`UPDATE "TripPaxType" SET active = false WHERE "productId" = $1 AND "countsCapacity"`, [f.p.id]);
    const r = await publish(f.p); eq([r.ok, r.code, strs(r.missing).sort()], [false, "PUBLISH_INCOMPLETE", ["OPTION", "SEAT_PAX_TYPE", "TITLE_TH"]], "รายการ"); eq([(await prodRow(f.p.id)).status, await events(f.p.id), await visible(f.slug)], ["DRAFT", 0, false], "ไม่เขียน");
  });
  await st("P-3", "ไม่ผูกเรือ / ไม่มีรอบมีผัง / สกุล USD ⇒ แม้สินค้า ACTIVE หน้าลูกค้าไม่เปิด (NOT_FOUND รูปเดียวกับ slug ไม่มีจริง) ทั้งดูและถือ", async () => {
    const none = await nfShape(`nope-${hex(4)}`); eq(none, NF, "slug ไม่มีจริง");
    for (const [what, o] of [["ไม่ผูกเรือ", { noVessel: true }], ["ไม่มีรอบ", { noDep: true }], ["USD", { currency: "USD" }]] as [string, Rec][]) { const f = await ready(o as { currency?: string }); await pool.query(`UPDATE "TripProduct" SET status = 'ACTIVE', "publishedAt" = now() WHERE id = $1`, [f.p.id]); eq([await visible(f.slug), await nfShape(f.slug)], [false, none], what); }
  });
  await st2("P-4", "ถอนเผยแพร่: หน้าลูกค้าใหม่ ⇒ NOT_FOUND · ตะกร้าที่ถืออยู่ยืนยันไม่ได้ ไม่เกิดการจอง · การจองที่ยืนยันแล้วยังเปิดดู/จ่ายได้ · เผยแพร่ซ้ำ ⇒ เปิดอีก publishedAt เดิม", async () => {
    await payProfile(); const f = await live(), at0 = String((await prodRow(f.p.id)).publishedAt), h = await heldOn(f), b = okHold(await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D2"]) }), "ถือ D2"), c = okR(await pConfirm(b), "ยืนยัน D2");
    okR(await tsoft("unpublishProduct", OA(), { unitId: uA, productId: f.p.id }), "ถอน"); eq([await visible(f.slug), (await laQuote({ slug: f.slug, dep: f.d })).code], [false, "NOT_FOUND"], "หน้าใหม่"); const r = await pConfirm(h); ok(r.ok === false && ["NOT_FOUND", "UNAVAILABLE"].includes(String(r.code)), `ตะกร้าเดิม ${fmt(r)}`); eq(await n1(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "departureId" = $1`, [f.d]), 1, "การจอง");
    eq(R(okR(await pRes(c.token, at(MIN)), "การจองเดิม").vm).state, "PAY", "การจองเดิม"); okR(await publish(f.p), "เผยแพร่ซ้ำ"); eq([await visible(f.slug), String((await prodRow(f.p.id)).publishedAt)], [true, at0], "กลับมา"); await binv(f.d, "P-4");
  });
  await st("P-5", "สิทธิ์: พนักงานไม่มีสิทธิ์เผยแพร่ ⇒ FORBIDDEN · เจ้าของร้านอื่น ⇒ NOT_FOUND · ไม่เขียน", async () => { const f = await ready(); failR(await publish(f.p, cx("st")), "FORBIDDEN", "พนักงาน"); failR(await tsoft("publishProduct", cx("ob"), { unitId: uB, productId: f.p.id }), "NOT_FOUND", "ร้านอื่น"); eq([(await prodRow(f.p.id)).status, await events(f.p.id)], ["DRAFT", 0], "ไม่เขียน"); });
  await st2("P-6", "กดเผยแพร่พร้อมกัน 5 ครั้ง ⇒ สำเร็จ 1 ที่เหลือ BAD_STATE · event 1 · audit 1", async () => { const f = await ready(), rs = await Promise.all(Array.from({ length: 5 }, () => publish(f.p))); eq([rs.filter((r) => r.ok === true).length, rs.filter((r) => r.code === "BAD_STATE").length, await events(f.p.id), await audits(f.p.id)], [1, 4, 1, 1], "ผล"); });
  await st2("P-7", "ผูก/ปลดเรือหลังเผยแพร่ไม่ได้ (ต้องเป็นร่าง) ⇒ ลูกค้าที่ถืออยู่ไม่เจอเรือเปลี่ยนใต้มือ", async () => { const f = await live(); const r = await tsoft("setProductVessel", OA(), { unitId: uA, productId: f.p.id, vesselId: null }); eq([r.ok, r.code], [false, "BAD_STATE"], "ปลดเรือ"); eq(await visible(f.slug), true, "ยังเปิด"); });

  // ═══════════════ G ═══════════════
  section("G", "สินค้าเรือที่ร้านเผยแพร่จริง ไม่โผล่ทางอื่น");
  await st2("G-1", "ทางทัวร์: หน้ารายการร้าน · หน้าสินค้า · ที่ว่างสด · ทริปอื่นวันเดียวกัน · ฝัง ไม่เห็นเรือ (ทัวร์เห็น = ตัวควบคุม)", async () => {
    const f = await live(), t = await tour1(), t2 = await mkTour("t9"), date = await depDate(f.d); await fixt("รอบทัวร์", () => mkSeatDep(t2, date));
    const s = JSON.stringify(okR(await pcall(TPUB, TPI.err, "loadBookShopVM", false, { shop: SA, lang: "th" }), "loadBookShopVM").vm); eq([s.includes(t.slug), s.includes(f.slug)], [true, false], "รายการ"); eq(await nfShape(f.slug, { kind: false }), NF, "ทางทัวร์");
    for (const [n, i] of [["loadBookProductVM", { shop: SA, productSlug: f.slug, lang: "th" }], ["openBookProduct", { shop: SA, productSlug: f.slug, query: {}, clientKey: pck(), countView: false }], ["loadBookLive", { shop: SA, productSlug: f.slug, query: { d: date }, clientKey: pck() }]] as [string, Rec][]) eq(R(await pcall(TPUB, TPI.err, n, false, i, { now: NOW })).code, "NOT_FOUND", n);
    const xs = asArr(await (PUBB?.loadSameDayProducts as AnyFn)({ tenantId: tA, unitId: uA }, { date, excludeProductId: t.id, need: 1, locale: "th", take: 20 })).map((x) => String(x.slug)); eq([xs.includes(t2.slug), xs.includes(f.slug)], [true, false], "วันเดียวกัน"); eq(R(await pcall(TPUB, TPI.err, "openBookEmbed", false, { shop: SA, product: f.slug, origin: "https://example.test", clientKey: pck() }, { now: NOW })).ok, false, "ฝัง");
  });
  await st2("G-2", "เอเจนซี่: พอร์ทัล · API /products · ที่ว่าง · หน้าลิงก์ · สร้างลิงก์ · สื่อการขาย ไม่เห็น/ไม่รับเรือ (ทัวร์เห็น = ตัวควบคุม)", async () => {
    const g = await agFx(), f = await live(), t = await tour1(), sc = scopeOf(g), J = JSON.stringify; const po = J(okR(await pcall(APTI.mod, APTI.err, "portalCatalogOf", false, sc, {}, { now: NOW }), "พอร์ทัล")), ap = J(okR(await pcall(KEYS.mod, KEYS.err, "apiProductsOf", false, sc, {}), "API")); eq([po.includes(t.id), po.includes(f.p.id), ap.includes(t.id), ap.includes(f.p.id)], [true, false, true, false], "แค็ตตาล็อก");
    eq(await agAvail(g, f.p.id), await agAvail(g, rid("nope")), "ที่ว่าง"); const a = R(await pcall(KEYS.mod, KEYS.err, "apiAvailabilityOf", false, sc, { productId: f.p.id, from: "2027-07-01", to: "2027-07-10" })); eq([a.ok, a.code], [false, "NOT_FOUND"], "API ที่ว่าง");
    const ids = asArr(R(okR(await pcall(ALVI.mod, ALVI.err, "loadAgentLinksVM", false, { tenantId: tA, actorUserId: U.oa }, { unitId: uA }, { now: NOW }), "ลิงก์").vm).products).map((x) => String(x.id)); eq([ids.includes(t.id), ids.includes(f.p.id)], [true, false], "หน้าลิงก์");
    const cl = R(await (AGMI.mod?.createAgentLink as AnyFn)({ tenantId: tA, actorUserId: U.oa }, { agentAccountId: g.acc, productId: f.p.id, showBrand: true, idempotencyKey: key() })); eq([cl.ok, await n1(`SELECT count(*)::int AS n FROM "AgentLink" WHERE "productId" = $1`, [f.p.id])], [false, 0], "สร้างลิงก์");
    const md = R(await (MED.mod?.agentMediaListOf as AnyFn)({ tenantId: tA, status: "ACTIVE", unitIds: [uA] }, f.p.id)); eq([asArr(md.items).length, J(md).includes(f.p.id)], [0, false], "สื่อ");
  });
  await st2("G-3", "ช่องทางอื่นยังปิด: LIFF · EMBED · เอเจนซี่ (พอร์ทัล) เหมาเคบินของสินค้าที่เผยแพร่จริง ⇒ SLOT_CLOSED BERTH_CHANNEL_CLOSED · จอช่องทางขายไม่ออกลิงก์ /t/ ของเรือ", async () => {
    const f = await live(), ln = [bl(f.p, f.d, await cabs(f.d, ["D1"]))]; for (const ch of ["LIFF", "EMBED"]) closedCh(await qt(PUBC({ ch }), ln), ch); const ag = await qt(AGC(), ln); eq(ag.ok, false, "เอเจนซี่");
    const vm = JSON.stringify(okR(await fsoft(CHN.mod?.loadTripsChannelsVM, "loadTripsChannelsVM", OA(), { unitId: uA }, { now: NOW }), "ช่องทาง").vm), t = await tour1(); eq([vm.includes(t.slug), vm.includes(f.slug)], [true, false], "ลิงก์ช่องทาง");
  });
  await st("G-4", "[golden] ทางทัวร์จำนวนคำสั่ง SQL เท่าฐาน: เลือก · ถือ · ยืนยัน · ที่ว่างเอเจนซี่", async () => {
    const { t, d } = await tourDep(); await tourQuote(t, d); const a = await sqlOf(() => tourQuote(t, d)); tpinned("tourSelSql", a.sql.length); const form = await tourFormOf(t, d), h = await sqlOf(() => tourHoldF(t, form)); okR(h.r, "ถือทัวร์"); tpinned("tourHoldSql", h.sql.length);
    const seen = num(form.seen), c = await sqlOf(() => pConfirm(h.r, { seen, la: false })); okR(c.r, "ยืนยันทัวร์"); tpinned("tourConfirmSql", c.sql.length); const g = await agFx(); await agAvail(g, t.id); const v = await sqlOf(() => agAvail(g, t.id)); tpinned("tourAgentAvailSql", v.sql.length);
  });

  // ═══════════════ F ลิงก์ให้ร้าน (F7 · มติ Q3) + ป้าย/ข้อความจอร้าน — เพิ่มโดยผู้สร้าง a1c ═══════════════
  section("F", "ลิงก์หน้าเรือให้ร้าน · ป้ายและข้อความจอร้าน");
  const TVI = await tryImport("@/lib/modules/trips/liveaboard/trip-views");
  const onlineRaw = async (p: Prod, who: Ctx = OA()) => R(okR(await fsoft(TVI.mod?.loadLiveaboardProductVM, "loadLiveaboardProductVM", who, { unitId: p.u, productId: p.id }, { now: NOW }), "loadLiveaboardProductVM")).online;
  const online = async (p: Prod, who: Ctx = OA()) => { const o = await onlineRaw(p, who); return o === null ? null : { url: R(o).url, reason: R(o).reason }; };
  const setUnit = (k: string, v: unknown) => setS(tA, "oa", [unitSet(uA, k, v)]);
  const laUrl = (slug: string) => { const o = new URL(String(process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL)).origin; return `${o}/book/${encodeURIComponent(SA)}/l/${encodeURIComponent(slug)}`; };
  await st("F-1", "ลิงก์ออกเฉพาะ ACTIVE + ผูกเรือ + THB: ร่าง ⇒ ไม่มีลิงก์ · เผยแพร่ ⇒ ลิงก์เต็มไม่มีพารามิเตอร์ (ไม่มี d/m) ชี้หน้าที่ลูกค้าเปิดได้จริง · ไม่ผูกเรือ ⇒ null · USD ⇒ ไม่มีลิงก์ · ถอน/เก็บ ⇒ ลิงก์หาย", async () => {
    const f = await ready(); eq(await online(f.p), { url: null, reason: "DRAFT" }, "ร่าง"); okR(await publish(f.p), "เผยแพร่");
    const o = R(await online(f.p)); eq(o, { url: laUrl(f.slug), reason: null }, "เผยแพร่"); const u = new URL(String(o.url)); eq([u.search, u.hash, u.pathname.split("/").length], ["", "", 5], "รูปลิงก์"); eq(await visible(decodeURIComponent(u.pathname.split("/")[4] ?? "")), true, "ลูกค้าเปิดได้");
    const nv = await ready({ noVessel: true }); okR(await publish(nv.p), "เผยแพร่ไม่ผูกเรือ"); eq(await online(nv.p), null, "ไม่ผูกเรือ"); const usd = await ready({ currency: "USD" }); okR(await publish(usd.p), "เผยแพร่ USD"); eq(await online(usd.p), { url: null, reason: "CURRENCY" }, "USD");
    okR(await tsoft("unpublishProduct", OA(), { unitId: uA, productId: f.p.id }), "ถอน"); eq(await online(f.p), { url: null, reason: "DRAFT" }, "ถอน"); await pool.query(`UPDATE "TripProduct" SET status = 'ARCHIVED' WHERE id = $1`, [f.p.id]); eq(await online(f.p), { url: null, reason: "ARCHIVED" }, "เก็บ");
  });
  await st("F-2", "ลิงก์มีแล้วแต่ลูกค้ายังจองเองไม่ได้ ⇒ บอกเหตุตรงกับหน้าลูกค้า: ไม่มีวันเดินทางข้างหน้า (ไม่มีเลย · ยกเลิกหมด · ผ่านไปแล้ว) · ร้านปิดรับจองออนไลน์ · ร้านยืนยันก่อน · ร้านอื่นอ่านไม่ได้", async () => {
    const n = await ready({ noDep: true }); okR(await publish(n.p), "เผยแพร่ไม่มีรอบ"); eq(await online(n.p), { url: laUrl(n.slug), reason: "NO_TRIP" }, "ไม่มีรอบ");
    const f = await live(); await pool.query(`UPDATE "TripDeparture" SET status = 'CANCELLED' WHERE id = $1`, [f.d]); eq(R(await online(f.p)).reason, "NO_TRIP", "ยกเลิกหมด"); await pool.query(`UPDATE "TripDeparture" SET status = 'OPEN' WHERE id = $1`, [f.d]); eq(R(await online(f.p)).reason, null, "กลับมา");
    const past = okR(await fsoft(TVI.mod?.loadLiveaboardProductVM, "loadLiveaboardProductVM", OA(), { unitId: uA, productId: f.p.id }, { now: new Date("2028-01-01T00:00:00Z") }), "อนาคต"); eq(R(past.online).reason, "NO_TRIP", "ผ่านไปแล้ว");
    for (const [key, val, back, why] of [["trips.public.bookingEnabled", false, true, "BOOKING_OFF"], ["trips.sell.confirmMode", "SHOP_CONFIRMS", "AUTO", "SHOP_CONFIRMS"]] as [string, unknown, unknown, string][]) {
      try { await setUnit(key, val); const lq = await laQuote({ slug: f.slug, dep: f.d }); eq([await online(f.p), lq.ok, lq.code, lq.reason], [{ url: laUrl(f.slug), reason: why }, false, "UNAVAILABLE", why], why); } finally { await setUnit(key, back); }
    }
    eq([R(await online(f.p)).reason, (await laQuote({ slug: f.slug, dep: f.d })).ok], [null, true], "ตัวควบคุม: คืนค่าแล้วจองได้"); failR(await fsoft(TVI.mod?.loadLiveaboardProductVM, "loadLiveaboardProductVM", cx("ob"), { unitId: uB, productId: f.p.id }), "NOT_FOUND", "ร้านอื่น");
  });
  await st("F-3", "แผงรอบเตียง: published จริงเฉพาะสินค้าเผยแพร่ + บาท (ร่าง/USD ⇒ ยังขายได้ที่หน้าร้านเท่านั้น)", async () => {
    const pubOf = async (d: string) => R(asArr(okR(await fsoft(TVI.mod?.loadDepartureBerthVM, "loadDepartureBerthVM", OA(), { unitId: uA, departureIds: [d] }), "รอบ").items)[0]).published;
    const f = await ready(); eq(await pubOf(f.d), false, "ร่าง"); okR(await publish(f.p), "เผยแพร่"); eq(await pubOf(f.d), true, "เผยแพร่"); const usd = await ready({ currency: "USD" }); okR(await publish(usd.p), "USD"); eq(await pubOf(usd.d), false, "USD");
  });
  await st("F-4", "จอร้าน: แท็บเรือวาดลิงก์+ปุ่มคัดลอก+คำเตือนถือค้างจากตัวอ่าน · ปุ่มเผยแพร่ปิดเฉพาะระหว่างทำงาน/ผู้ให้บริการ · ไม่มี next/link ไปหน้าเรือทั้งแอป · ข้อความครบสองภาษา", () => {
    const tab = src("src/components/trips/LiveaboardTab.tsx"), ed = src("src/components/trips/ProductsScreenEditor.tsx");
    for (const k of ["trips-lvb-online-url", "trips-lvb-online-copy", "trips-lvb-online-hold"]) ok(tab.includes(`"${k}"`), `แท็บไม่มี ${k}`); ok(/<a [^>]*href=\{o\.url\}/.test(tab), "เปิดหน้าเรือด้วย <a>"); ok(!/<Link[^>]*o\.url/.test(tab), "next/link ไปหน้าเรือ");
    const btn = /data-testid="trips-product-publish"[^>]*?disabled=\{([^}]*)\}/.exec(ed)?.[1]; eq(btn, "busy || supLocked", "เงื่อนไขปิดปุ่มเผยแพร่");
    const walk = (d: string): string[] => readdirSync(join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : /\.tsx$/.test(e.name) ? [`${d}/${e.name}`] : []));
    const files = [...walk("src/components/trips"), ...walk("src/components/book"), ...walk("src/app/book")]; ok(files.length > 50, "ตัวควบคุม: ไล่ไฟล์ได้"); eq(files.filter((x) => /<Link\b[^>]*\/l\/\$?/.test(src(x))), [], "next/link → /l/");
    const msg = (l: string) => R(R(R(JSON.parse(readFileSync(join(ROOT, `src/messages/${l}/trips.json`), "utf8"))).lvb).online), th = msg("th"), en = msg("en"), whys = ["ARCHIVED", "BOOKING_OFF", "CURRENCY", "DRAFT", "FULL", "HOLD_TOO_SHORT", "NO_PRICE", "NO_TRIP", "SHOP_CONFIRMS"];
    for (const [l, m] of [["th", th], ["en", en]] as [string, Rec][]) { eq([sorted(Object.keys(m)), sorted(Object.keys(R(m.why)))], [sorted(["title", "closed", "full", "send", "open", "holdNote", "note", "why"]), whys], l); eq(sorted(Object.keys(R(m.note))), ["DEPOSIT_ZERO", "NO_CONTACT", "NO_RECEIVER"], `${l} คำเตือน`); ok([...Object.values(m), ...Object.values(R(m.why)), ...Object.values(R(m.note))].every((x) => (typeof x === "string" ? x.trim() !== "" : x === m.why || x === m.note)), `${l} ว่าง`); }
    ok(!/[฀-๿]/.test(JSON.stringify(en)), "อังกฤษมีอักษรไทย"); ok(/ปิดขาย/.test(String(th.holdNote)) && /ปิดรับจองออนไลน์/.test(String(th.holdNote)) && /ยังไม่ว่างจนหมดเวลาถือ/.test(String(th.holdNote)), "คำเตือนถือค้าง");
  });
  await st("F-5", "ถอนเผยแพร่แล้วเคบินที่ลูกค้าถือยังไม่ว่าง (ข้อความบนจอพูดตามจริง) · หมดเวลาถือ ⇒ ว่าง", async () => {
    const f = await live(); await heldOn(f); const nHeld = () => n1(`SELECT count(*)::int AS n FROM "TripUnit" WHERE "departureId" = $1 AND status = 'HELD'`, [f.d]); const h0 = await nHeld(); ok(h0 > 0, "ต้องถืออยู่");
    okR(await tsoft("unpublishProduct", OA(), { unitId: uA, productId: f.p.id }), "ถอน"); eq(await nHeld(), h0, "ถอนแล้วยังถือ"); await sweep(at(3 * HOUR)); eq(await nHeld(), 0, "หมดเวลา"); await binv(f.d, "F-5");
  });

  await st("F-6", "สื่อการขายที่ผูกสินค้าเรือที่เผยแพร่จริง ไม่ถึงเอเจนซี่ (สื่อของทัวร์ที่ตั้งเหมือนกันถึง = ตัวควบคุม)", async () => {
    const f = await live(), t = await tour1(), mk = async (p: Prod) => { const file = await insertRow(pool, "FileAsset", { id: rid("fa"), tenantId: tA, kind: "ATTACHMENT", cdnUrl: `https://cdn.example.test/${hex(6)}.jpg`, contentType: "image/jpeg", bytes: 10 }); return insertRow(pool, "AgentMediaAsset", { id: rid("am"), tenantId: tA, productKind: "TRIP", productId: p.id, fileId: file, title: JSON.stringify({ th: "ภาพ", en: "Photo" }), active: true, updatedAt: nowD() }); };
    const ma = await mk(t), mb = await mk(f.p), J = JSON.stringify(await (MED.mod?.agentMediaListOf as AnyFn)({ tenantId: tA, status: "ACTIVE", unitIds: [uA] }, null)); eq([J.includes(ma), J.includes(mb), J.includes(f.p.id)], [true, false, false], "สื่อ");
  });

  await st("F-7", "สินค้าที่ปลดเรือแล้วแต่ยังมีรอบเก่าที่มีผัง: เผยแพร่ได้ แต่ลูกค้าไม่เห็นหน้าเรือ และร้านไม่ได้ลิงก์", async () => {
    const f = await ready(); await pool.query(`UPDATE "TripProduct" SET "vesselId" = NULL WHERE id = $1`, [f.p.id]); okR(await publish(f.p), "เผยแพร่"); eq([await visible(f.slug), await nfShape(f.slug), await online(f.p)], [false, NF, null], "ไม่ผูกเรือ");
  });

  // ═══════════════ r1 (ผู้ตรวจโค้ด + นักล่า 23 ธ.ค.) ═══════════════
  const onlineNow = async (p: Prod) => R(await onlineRaw(p));
  await st("F-8", "M-1 กล่องหน้าจองออนไลน์พูดตามจริง: reason ว่าง ⇔ มีรอบที่ลูกค้าถือได้จริง — ปกติ · ปิดรอบ · หยุดขาย WEB · ตัวเลือกปิด · ไม่มีราคาเคบิน · เวลาถือสั้น · เต็มทุกรอบ · รอบปิด + รอบเปิด", async () => {
    const bad: unknown[] = [];
    const chk = async (what: string, want: string | null, mut: (f: Awaited<ReturnType<typeof live>>) => Promise<unknown>, undo?: () => Promise<unknown>) => {
      const f = await live(); let more: string[] = [];
      try { const x = await mut(f); more = Array.isArray(x) ? (x as string[]) : []; const can: boolean[] = []; for (const d of [f.d, ...more]) can.push((await laQuote({ slug: f.slug, dep: d, refs: await crefs(d, ["D1"]) })).ok === true); const got = (await onlineNow(f.p)).reason; if (got !== want || (got === null) !== can.some(Boolean)) bad.push([what, { จอ: got, ต้องเป็น: want, ลูกค้าถือได้: can }]); } finally { await undo?.(); }
      return f;
    };
    await chk("ปกติ", null, async () => null); await chk("ปิดรอบ", "NO_TRIP", (f) => pool.query(`UPDATE "TripDeparture" SET status = 'CLOSED' WHERE id = $1`, [f.d]));
    const stop = (d: string) => pool.query(`UPDATE "TripDeparture" SET "stopSell" = $2::jsonb WHERE id = $1`, [d, JSON.stringify({ channels: ["WEB"], reason: "x", until: null })]);
    await chk("หยุดขาย WEB", "NO_TRIP", (f) => stop(f.d)); await chk("ตัวเลือกปิด", "NO_TRIP", (f) => pool.query(`UPDATE "TripOption" SET active = false WHERE "productId" = $1`, [f.p.id]));
    await chk("ไม่มีราคาเคบิน", "NO_PRICE", (f) => pool.query(`DELETE FROM "TripPrice" WHERE "productId" = $1 AND "cabinTypeId" IS NOT NULL`, [f.p.id])); await chk("ไม่มีราคาเลย", "NO_PRICE", (f) => pool.query(`DELETE FROM "TripPrice" WHERE "productId" = $1`, [f.p.id]));
    await chk("เวลาถือสั้น", "HOLD_TOO_SHORT", () => setUnit("trips.sell.holdMinutes", 5), () => setUnit("trips.sell.holdMinutes", 15));
    let full = ""; await chk("เต็มทุกรอบ", "FULL", (f) => { full = f.d; return pool.query(`UPDATE "TripUnit" SET status = 'BLOCKED' WHERE "departureId" = $1 AND status = 'FREE'`, [f.d]); }, () => pool.query(`UPDATE "TripUnit" SET status = 'FREE' WHERE "departureId" = $1 AND status = 'BLOCKED'`, [full]));
    await chk("รอบปิด + รอบเปิด", null, async (f) => { await stop(f.d); const d2 = await mkBerthDep(f.v, f.p, laDate()); LA_DEPS.push(d2); return [d2]; });
    eq(bad, [], "จอไม่ตรงความจริง");
  });
  await st("F-9", "m-4 เอเจนซี่ทำอะไรกับสินค้าเรือไม่ได้ทุกแบบ (ไม่ผูกลำ · มีผัง) ⇒ ผลเท่ารอบ/สินค้าที่ไม่มีจริงทุกไบต์: portalQuoteOf · portalHoldOf · portalBookOf · portalAvailabilityOf · placeAgentHold · ไม่มี hold/การจอง · รอบทัวร์ทำได้ครบ (ตัวควบคุม)", async () => {
    const g = await agFx(), nv = await ready({ noVessel: true }), f = await live(), t = await tourDep(); okR(await publish(nv.p), "เผยแพร่");
    const sc = scopeOf(g), fk = () => `h${randomBytes(12).toString("hex").slice(0, 21)}`, A = (n: string, i: Rec) => fsoft(APTI.mod?.[n], n, sc, i, { now: NOW }), NOP = rid("nope");
    const all = async (dep: string, p: string, pax: string): Promise<Rec> => ({
      ใบเสนอ: await A("portalQuoteOf", { departureId: dep, pax: [{ paxTypeId: pax, qty: 2 }] }), ที่ว่าง: await A("portalAvailabilityOf", { productId: p, from: "2027-07-01", to: "2027-07-10", date: "2027-07-02" }), ถือ: await A("portalHoldOf", { departureId: dep, qty: 2, formKey: fk() }),
      จอง: await A("portalBookOf", { departureId: dep, pax: [{ paxTypeId: pax, qty: 2 }], booker: { name: "ผู้จอง ทดสอบ", phone: "0812345678" }, expectedRemitSatang: 1, formKey: fk() }), ถือตรง: await fsoft(AGSI.mod?.placeAgentHold, "placeAgentHold", { agentUserId: g.agu }, { departureId: dep, qty: 2, idempotencyKey: key() }, { now: NOW }),
    });
    const none = await all(rid("nodep"), NOP, f.p.adult), codes = (r: Rec) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, R(v).ok === true ? "ok" : String(R(v).reason ?? R(v).code)])); eq([...new Set(Object.values(codes(none)))], ["NOT_FOUND"], `ไม่มีจริง ${fmt(codes(none))}`);
    const bad: unknown[] = []; for (const [w, x] of [["เรือไม่ผูกลำ", nv], ["เรือมีผัง", f]] as const) { const r = await all(x.d, x.p.id, x.p.adult); for (const k of Object.keys(none)) if (!isDeepStrictEqual(r[k], none[k])) bad.push([w, k, codes(r)[k]]); } eq(bad, [], "ต่างจากไม่มีจริง");
    const tc = codes(await all(t.d, t.t.id, t.t.adult)); eq([tc["ใบเสนอ"], tc["ที่ว่าง"], tc["ถือ"], tc["ถือตรง"], tc["จอง"] !== "NOT_FOUND"], ["ok", "ok", "ok", "ok", true], `ทัวร์ ${fmt(tc)}`);
    eq([await n1(`SELECT count(*)::int AS n FROM "TripHold" WHERE "departureId" = ANY($1::text[])`, [[nv.d, f.d]]), await n1(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "departureId" = ANY($1::text[])`, [[nv.d, f.d]])], [0, 0], "hold/การจอง");
  });
  await st("F-10", "hM-7/m-5 คำเตือนในกล่องลิงก์: ไม่มีบัญชีรับเงิน (= receiverFor ของหน้าลูกค้า) · ไม่มีช่องทางติดต่อ · มัดจำ 0% · ครบ ⇒ ไม่เตือน · ร่าง ⇒ ไม่เตือน · ไม่ส่งเลขพร้อมเพย์ออกจอ", async () => {
    await payProfile(); const f = await live(), RCV = await tryImport("@/lib/payment/receiver"), contact = (v: unknown) => setUnit("trips.public.shopContact", v), pp = (id: string | null) => pool.query(`UPDATE "PaymentProfile" SET "promptpayId" = $2 WHERE "tenantId" = $1`, [tA, id]), bad: unknown[] = [];
    const chk = async (what: string, want: string[]) => { const o = await onlineNow(f.p), rc = await (RCV.mod?.receiverFor as AnyFn)({ tenantId: tA }, uA); const got = Array.isArray(o.notes) ? o.notes : null; if (JSON.stringify(got) !== JSON.stringify(want) || (rc === null) !== want.includes("NO_RECEIVER")) bad.push([what, got, want, rc !== null]); ok(!JSON.stringify(o).includes("08123"), "เลขพร้อมเพย์หลุด"); };
    try {
      await contact({ phone: "081-234-5678", line: null, address: null }); await chk("ครบ", []); await contact({ phone: null, line: null, address: "ท่าเรือ" }); await chk("มีแต่ที่อยู่", ["NO_CONTACT"]); await contact({ phone: null, line: "@shop", address: null }); await chk("มีแต่ LINE", []);
      await pp(null); await chk("ไม่มีพร้อมเพย์", ["NO_RECEIVER"]); await pp("123"); await chk("พร้อมเพย์ผิดรูป", ["NO_RECEIVER"]); await setUnit("payments.receiver", { promptpayId: "0812345679", displayName: "สาขา" }); await chk("พร้อมเพย์ของสาขา", []); await setUnit("payments.receiver", null); await pp("0812345678");
      await setUnit("trips.pay.depositPct", 0); await chk("มัดจำ 0%", ["DEPOSIT_ZERO"]); await setUnit("trips.pay.depositPct", 30); const dr = await ready(); eq((await onlineNow(dr.p)).notes, [], "ร่าง");
    } finally { await setUnit("trips.pay.depositPct", 30); await setUnit("payments.receiver", null); await pp("0812345678"); await contact({ phone: null, line: null, address: null }); }
    eq(bad, [], "คำเตือน");
  });
  await st("F-11", "[golden] จำนวน SQL ของตัวอ่านจอร้านไม่เพิ่ม: loadLiveaboardProductVM 12 · loadDepartureBerthVM 4", async () => {
    const f = await live(); const m = async (n: string, i: Rec) => { await fsoft(TVI.mod?.[n], n, OA(), i, { now: NOW }); const r = await sqlOf(() => fsoft(TVI.mod?.[n], n, OA(), i, { now: NOW })); okR(r.r, n); return r.sql.length; };
    eq([await m("loadLiveaboardProductVM", { unitId: uA, productId: f.p.id }), await m("loadDepartureBerthVM", { unitId: uA, departureIds: [f.d] })], [12, 4], "SQL");
  });
  await st("F-12", "[ตรึง] เรือที่เผยแพร่จริง: รายการรอ (หน้าร้าน/เว็บ) · โควตาเอเจนซี่ · แม่แบบโควตา ⇒ ไม่เกิดแถว · สินค้าผู้ให้บริการเผยแพร่ผ่านบริการไม่ได้ (เรือไม่ผูกลำ · ทัวร์)", async () => {
    const g = await agFx(), f = await live(), party = await insertRow(pool, "Party", { id: rid("pty"), tenantId: tA, name: "ลูกค้ารอ", updatedAt: nowD() });
    for (const c of [SC(), PUBC()]) eq((await tsoft("joinWaitlist", c, { departureId: f.d, qty: 2, partyId: party, idempotencyKey: key() })).code, "SLOT_CLOSED", "รายการรอ");
    const al = R(await inTx((tx) => trf("setAllotmentInTx")(tx, SC(), { departureId: f.d, agentAccountId: g.acc, qty: 4, expectedQty: null, releaseAt: "2027-06-01T00:00:00.000Z" }) as Promise<unknown>)); eq(al.ok, false, `โควตา ${fmt(al)}`);
    const blk = await insertRow(pool, "AgentAllotmentBlock", { id: rid("abk"), tenantId: tA, agentAccountId: g.acc, productKind: "TRIP", productId: f.p.id, qtyPerSlot: 4, active: true, updatedAt: nowD() }), AL = await tryImport("@/lib/modules/agency/allotment"); await fsoft(AL.mod?.materializeBlockById, "materializeBlockById", tA, blk, NOW, { aheadDays: null, actor: { kind: "SYSTEM", job: "x" } });
    eq([await n1(`SELECT count(*)::int n FROM "AgentAllotment" WHERE "slotId" = $1`, [f.d]), await n1(`SELECT count(*)::int n FROM "TripWaitlist" WHERE "departureId" = $1`, [f.d])], [0, 0], "แถว");
    const sup = await insertRow(pool, "TripSupplier", { id: rid("sup"), tenantId: tA, name: "ผู้ให้บริการทดสอบ", status: "ACTIVE", updatedAt: nowD() });
    for (const p of [(await ready({ noVessel: true, noDep: true })).p, await mkTour("sp")]) { await pool.query(`UPDATE "TripProduct" SET status = 'DRAFT', "publishedAt" = NULL WHERE id = $1`, [p.id]); okR(await tsoft("setProductSupplier", OA(), { unitId: uA, productId: p.id, sourceKind: "SUPPLIER", supplierId: sup }), "ตั้งผู้ให้บริการ"); failR(await publish(p), "BAD_STATE", "ผู้ให้บริการ"); eq((await prodRow(p.id)).status, "DRAFT", "คงร่าง"); }
  });

  // ═══════════════ H จอ/HTTP จริง (--base http://127.0.0.1:<พอร์ต> · ไม่มี ⇒ ข้ามทั้งกลุ่ม) ═══════════════
  const BASE = (() => { const i = process.argv.indexOf("--base"); return i > 0 ? String(process.argv[i + 1] ?? "") : ""; })();
  if (BASE) {
    if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(BASE)) throw new Error("--base ต้องเป็น http://127.0.0.1:<port>");
    section("H", "จอ/HTTP จริง"); const { request: hreq } = await import("node:http"); let ipn = 0; const ipx = () => `100.87.${(Date.now() >> 7) & 255}.${(++ipn % 250) + 1}`;
    type HR = { s: number; b: string; h: Rec }; const http = (path: string, headers: Record<string, string> = {}, o: { method?: string; body?: string } = {}) => new Promise<HR>((res, rej) => { const r = hreq(`${BASE}${path}`, { method: o.method ?? "GET", headers: { "x-forwarded-for": ipx(), "accept-language": "th", ...headers } }, (x) => { const c: Buffer[] = []; x.on("data", (d) => c.push(d as Buffer)); x.on("end", () => res({ s: x.statusCode ?? 0, b: Buffer.concat(c).toString("utf8"), h: x.headers as Rec })); }); r.on("error", rej); if (o.body) r.write(o.body); r.end(); });
    const html = (b: string) => b.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<!-- -->/g, ""); const seg = (b: string, id: string) => html(b).split(`data-testid="${id}"`)[1] ?? "";
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    type Pw = any; let BRW: Pw = null; const { createRequire } = await import("node:module"); const uSlug = `${SLUG}a-${STAMP}`;
    const cookieOf = async (k: string, loc = "th") => { const tk = `l15c${randomBytes(24).toString("base64url")}`; await insertRow(pool, "Session", { id: rid("se"), userId: U[k], tokenHash: sha256h(tk), userAgent: "l15c", idleExpiresAt: new Date(Date.now() + 7_200_000), expiresAt: new Date(Date.now() + 7_200_000) }); return `shark_session=${tk}; shark_tenant=${tA}; LOCALE=${loc}`; };
    const page = async (ck: string): Promise<Pw> => { BRW ??= await (createRequire(import.meta.url)("/tmp/pef/node_modules/playwright-core") as Pw).chromium.launch({ executablePath: "/usr/bin/chromium-browser", args: ["--no-sandbox"] }); const c = await BRW.newContext({ viewport: { width: 1440, height: 1000 } }); await c.addCookies(ck.split("; ").map((kv) => { const [name, ...v] = kv.split("="); return { name, value: v.join("="), domain: "127.0.0.1", path: "/" }; })); const p = await c.newPage(); p.setDefaultTimeout(30_000); return p; };
    const tid = (k: string) => `[data-testid="${k}"]`, app = `/app/u/${uSlug}/trips`;
    try {
      const f0 = await live(), D0 = await depDate(f0.d), lUrl = async (f: { slug: string; d: string }, codes: string[], x = "") => `/book/${SA}/l/${f.slug}?d=${await depDate(f.d)}&t=${slotT(tA, f.d)}${codes.length ? `&c=${(await crefs(f.d, codes)).join(",")}&n.ADULT=${codes.length * 2}` : ""}${x}`;
      await st("H-1", "[ตรึง] 404 รูปเดียวผ่าน HTTP: ไม่มีจริง · ร่าง · เก็บแล้ว · USD · ไม่ผูกเรือ · ไม่มีรอบ · /t/ ของเรือ 404 · หน้ารวมไม่มีเรือ · /l/ เปิด (ตัวควบคุม)", async () => {
        const dr = await ready(), ar = await live(), us = await ready({ currency: "USD" }), nv = await ready({ noVessel: true }), nd = await ready({ noDep: true }); for (const x of [us, nv, nd]) okR(await publish(x.p), "เผยแพร่"); await pool.query(`UPDATE "TripProduct" SET status = 'ARCHIVED' WHERE id = $1`, [ar.p.id]);
        const N = `l15b-${hex(5)}`, norm = (b: string, s: string) => b.split(s).join("SLUG").replace(/nonce="[^"]*"/g, "").replace(/\d{10,}/g, "N").replace(/[a-f0-9]{16,}/g, "H"), base = await http(`/book/${SA}/l/${N}`); eq(base.s, 404, "ไม่มีจริง");
        for (const [w, x] of [["ร่าง", dr], ["เก็บแล้ว", ar], ["USD", us], ["ไม่ผูกเรือ", nv], ["ไม่มีรอบ", nd]] as [string, { slug: string }][]) { const r = await http(`/book/${SA}/l/${x.slug}`); eq([r.s, norm(r.b, x.slug) === norm(base.b, N)], [404, true], w); }
        const all = await http(`/book/${SA}`), lp = await http(`/book/${SA}/l/${f0.slug}`); eq([(await http(`/book/${SA}/t/${f0.slug}`)).s, all.s, all.b.includes(f0.slug), lp.s, lp.b.includes("book-cabins")], [404, 200, false, 200, true], "ทางอื่น");
      });
      await st("H-2", "[ตรึง] เฟรม: บัตรฝังของร้าน + หน้าเรือใน iframe ⇒ ไม่ส่งผังออก (มี/ไม่มีบัตร) · /embed?p=<เรือ> ไม่พาไปหน้าเรือ · ทัวร์ฝังได้ (ตัวควบคุม)", async () => {
        const O = "https://qc-embed.example.com", t = await tour1(); await insertRow(pool, "TripEmbedDomain", { id: rid("ed"), tenantId: tA, unitId: uA, host: "qc-embed.example.com", status: "VERIFIED", method: "META", token: randomBytes(16).toString("base64url").slice(0, 22), createdById: U.oa, verifiedAt: nowD(), updatedAt: nowD() });
        const e = (p: string) => http(`/embed/${SA}?o=${encodeURIComponent(O)}${p}`), e0 = await e(""), e1 = await e(`&p=${f0.slug}`), e2 = await e(`&p=${t.slug}`); eq([/\/book\//.test(String(e2.h.location ?? "")), String(e1.h.location ?? "").includes(f0.slug)], [true, false], "embed"); const ck = String((e0.h["set-cookie"] as string[] | undefined)?.[0] ?? "").split(";")[0] ?? ""; ok(ck !== "", "บัตรฝัง");
        const shop = await http(`/book/${SA}`, { cookie: ck, "sec-fetch-dest": "iframe" }); eq([shop.s, shop.b.includes(f0.slug), /\/l\//.test(html(shop.b))], [200, false, false], "หน้ารวมในเฟรม"); for (const h of [{ cookie: ck }, {}] as Record<string, string>[]) { const r = await http(`/book/${SA}/l/${f0.slug}`, { ...h, "sec-fetch-dest": "iframe" }); ok(!r.b.includes("book-cabins") || r.h["x-frame-options"] === "DENY", "ผังหลุดในเฟรม"); }
      });
      await st("H-3", "hm-6 แย่งเคบินแล้วแพ้ (e=SOLD_OUT · เคบินถูกคนอื่นถือ · ทั้งรอบยังว่างและเต็ม) ⇒ ถ้อยคำเดียวกับ e=CABIN_TAKEN \"ยังไม่ได้ถือ…\" · เปิดลิงก์เฉย ๆ ยังเป็นข้อความกลาง", async () => {
        const f = await live(); okHold(await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D1"]) }), "คนอื่นถือ"); const at3 = async () => { const o: string[][] = []; for (const x of ["&e=CABIN_TAKEN", "&e=SOLD_OUT", ""]) { const b = seg((await http(await lUrl(f, ["D1"], x))).b, "book-error"); o.push([/data-code="([A-Z_]+)"/.exec(b)?.[1] ?? "-", String(b.slice(0, 900).includes("ยังไม่ได้ถือเคบินหรือเก็บเงินใด")), String(b.slice(0, 900).includes("เพิ่งถือเคบินนี้ไว้"))]); } return o; };
        const want = [["CABIN_TAKEN", "true", "false"], ["CABIN_TAKEN", "true", "false"], ["CABIN_TAKEN", "false", "true"]]; eq(await at3(), want, "รอบยังว่าง"); try { await pool.query(`UPDATE "TripUnit" SET status = 'BLOCKED' WHERE "departureId" = $1 AND status = 'FREE'`, [f.d]); eq(await at3(), want, "รอบเต็ม"); } finally { await pool.query(`UPDATE "TripUnit" SET status = 'FREE' WHERE "departureId" = $1 AND status = 'BLOCKED'`, [f.d]); }
      });
      await st("H-4", "hm-5 กติกาห้องบอกเบอร์/LINE ร้าน (th/en) · ไม่มีช่องทาง ⇒ ข้อความเดิมไม่มีชื่อร้านลอย ๆ · hm-9 คำอธิบายรายการรอบไม่อ้างว่าแสดงเฉพาะรอบที่เลือกได้", async () => {
        const u = (l: string) => `/book/${SA}/l/${f0.slug}?m=${D0.slice(0, 7)}&lang=${l}`; try { await setUnit("trips.public.shopContact", { phone: "081-234-5678", line: "@qcboat", address: null });
          for (const [l, re] of [["th", /แชร์ห้อง[^<]*ติดต่อร้าน[^<]*081-234-5678[^<]*@qcboat/], ["en", /want to share[^<]*081-234-5678[^<]*@qcboat/]] as [string, RegExp][]) { const b = html((await http(u(l))).b); ok(re.test(b), `${l}: ไม่มีช่องทางติดต่อในกติกาห้อง`); ok(!/แสดงเฉพาะรอบที่เลือกเคบินออนไลน์ได้|Only departures you can book by cabin online are shown/.test(b), `${l}: roundsHint`); } } finally { await setUnit("trips.public.shopContact", { phone: null, line: null, address: null }); }
        const b = html((await http(u("th"))).b); ok(/แชร์ห้อง ติดต่อร้าน</.test(b), "ไม่มีช่องทาง");
      });
      await st("H-5", "จอร้าน: m-1 แผงรอบเรือที่เปิดขายแสดงเวลาปิดรับ (ร่าง ⇒ ไม่แสดง) · m-2 ป้ายหน้าผังไม่บอกว่าขายหน้าร้านเท่านั้น · คำเตือนกล่องลิงก์ · hM-6 จอช่องทาง/ตัวช่วยบอกว่าเรือใช้ลิงก์แยก + ลิงก์ไปสินค้า", async () => {
        const ck = await cookieOf("oa"), p = await page(ck), go = async (u: string, sel: string) => { await p.goto(`${BASE}${u}`, { waitUntil: "networkidle" }); await p.waitForSelector(sel); }, body = async (sel: string) => String(await p.locator(sel).first().innerText()).replace(/\s+/g, " ");
        const panel = async (f: { d: string }) => { await go(`${app}/departures?view=trips&dep=${f.d}`, tid("trips-dep-openmap")); await sleep(500); return body(tid("trips-dep-panel")); }, dr = await ready(); eq([(await panel(f0)).includes("ปิดรับตามช่องทาง"), (await panel(dr)).includes("ปิดรับตามช่องทาง")], [true, false], "เวลาปิดรับ");
        await go(`${app}/departures/${f0.d}/berths`, tid("berth-chip")); ok((await body(tid("berth-chip"))) !== "ขายได้ที่หน้าร้าน", "ป้ายผัง"); await pool.query(`UPDATE "PaymentProfile" SET "promptpayId" = NULL WHERE "tenantId" = $1`, [tA]); try { await go(`${app}/products?p=${f0.p.id}`, tid("trips-lvb-online-url")); eq(await p.locator(tid("trips-lvb-online-note")).evaluateAll((es: { getAttribute(a: string): string }[]) => es.map((e) => e.getAttribute("data-code"))), ["NO_RECEIVER", "NO_CONTACT"], "คำเตือน"); } finally { await pool.query(`UPDATE "PaymentProfile" SET "promptpayId" = '0812345678' WHERE "tenantId" = $1`, [tA]); }
        await go(`${app}/channels`, tid("trips-channels-copy")); const ch = p.locator(tid("trips-channels-lvb")); eq([await ch.count(), await ch.locator("a").first().getAttribute("href").catch(() => null)], [1, `${app}/products`], "จอช่องทาง"); ok(!/รวมทุกทริปที่เปิดขาย/.test(await body("main, body")), "รวมทุกทริปที่เปิดขาย");
      });
      await st("H-6", "[ตรึง] action เผยแพร่จริงจากเบราว์เซอร์ ยิงซ้ำด้วยสินค้าอื่น: ผู้ให้บริการ/พนักงานไม่มีสิทธิ์ ⇒ คงร่าง · เจ้าของ ⇒ เปิดขาย (ตัวควบคุม)", async () => {
        const ckO = await cookieOf("oa"), ckS = await cookieOf("st"), g = await ready(), p = await page(ckO), reqs: { h: Record<string, string>; b: string; u: string }[] = []; await p.goto(`${BASE}${app}/products?p=${g.p.id}`, { waitUntil: "networkidle" }); p.on("request", (r: Pw) => { if (r.method() === "POST" && r.headers()["next-action"]) reqs.push({ h: r.headers(), b: String(r.postData() ?? ""), u: r.url() }); }); await p.click(tid("trips-product-publish")); await p.waitForSelector(tid("trips-lvb-online-url")); const pr = reqs[0]; ok(pr?.b.includes(g.p.id), "จับคำขอไม่ได้"); if (!pr) return;
        const replay = async (ck: string, id: string) => { const h: Record<string, string> = {}; for (const k of ["next-action", "next-router-state-tree", "content-type", "accept"]) if (pr.h[k]) h[k] = pr.h[k] as string; const u = new URL(pr.u); await http(u.pathname + u.search, { ...h, cookie: ck, origin: BASE, host: BASE.slice(7) }, { method: "POST", body: pr.b.split(g.p.id).join(id) }); return (await prodRow(id)).status; };
        const a = await ready(), s = await ready({ noVessel: true, noDep: true }), c = await ready(), sup = await insertRow(pool, "TripSupplier", { id: rid("sup"), tenantId: tA, name: "ผู้ให้บริการ H", status: "ACTIVE", updatedAt: nowD() }); okR(await tsoft("setProductSupplier", OA(), { unitId: uA, productId: s.p.id, sourceKind: "SUPPLIER", supplierId: sup }), "ผู้ให้บริการ"); eq([await replay(ckS, a.p.id), await replay(ckO, s.p.id), await replay(ckO, c.p.id)], ["DRAFT", "DRAFT", "ACTIVE"], "ผล");
      });
    } finally { if (BRW) await BRW.close().catch(() => undefined); }
  }

  // ═══════════════ I ข้อคงที่ ═══════════════
  section("I", "ข้อคงที่ I-1…I-6 ของทุกรอบเตียงที่ชุดนี้ใช้ (หลังทุกกลุ่มที่เขียนฐาน)");
  await st("I-1", "binv ทุกรอบเตียงของชุด (ตัวช่วยเดียวกับ l1.4/l1.5a1a)", async () => {
    const bad: string[] = []; for (const d of [...new Set(LA_DEPS)]) { const b = await invOf(d); if (b.length) bad.push(`${d.slice(-6)}: ${b[0]}`); }
    eq(bad.slice(0, 4), [], "ข้อคงที่");
  });
  groupLine("I");

  // ═══════════════ Z ปิดท้าย ═══════════════
  section("Z", "ปิดท้าย: เครือข่าย · ลบร้านชั่วคราว");
  await st("Z-1", "[net] ไม่มีการยิงเครือข่ายออก · ไม่มี 40P01", () => { eq([NET, DEAD], [[], []], "กับดัก/40P01"); });
  await st("Z-2", "[db] ลบร้านชั่วคราว + ถัง ⇒ ไม่เหลือร้าน/Vessel*/TripUnit/TripDeparture/ผู้ใช้/ถังของชุด", async () => {
    const tids = [...tenantIds]; await cleanupTenants(tids); await cleanupGlobal(); await cleanupBuckets(BUCKET_IDS, CKS);
    eq(await n1(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]), 0, "ร้านค้าง");
    if (DBOK) for (const t of ["Vessel", "VesselBerth", "TripUnit", "TripDeparture", "TripHold", "TripBooking", "SellBasket"]) eq(await n1(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]), 0, `${t} ค้าง`);
    eq(await n1(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]), 0, "ผู้ใช้ค้าง");
    eq(await n1(`SELECT count(*)::int AS n FROM "ChatRateBucket" WHERE key LIKE ANY($1::text[])`, [tids.map((t) => `%${t}%`)]), 0, "ถังค้าง");
    tenantIds.length = 0;
  });
  groupLine("Z");

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : 0;
} catch (e) {
  record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { const tids = [...tenantIds]; if (tids.length) await cleanupTenants(tids); await cleanupGlobal(); await cleanupBuckets(BUCKET_IDS, USED_CKS); } catch (e) { console.log(`  ⚠️ ลบร้านชั่วคราว: ${errMsg(e)}`); }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await qcPrisma.$disconnect().catch(() => undefined);
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+b?$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
if (PREPASS.length) INFO.push(`PREPASS (st2 ที่ผลบนฐานตรงแล้ว · นับเป็น NOTBUILT จนถอดด่านผูกเรือ): ${PREPASS.join(" ")}`);
if (INFO.length) console.log(`\nข้อมูล:\n${INFO.map((x) => `  · ${x}`).join("\n")}`);
console.log(`\n===== QC TRIPS L1.5 a1c · เผยแพร่สินค้าเรือ =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
