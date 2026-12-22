// QC — TRIPS L1.5 รอบ a2 · ตัวอ่าน + VM ของหน้าจองเรือ Liveaboard ของลูกค้า (ระดับเบา + ผู้ตรวจโค้ด · ชุดของผู้สร้าง)
// ที่มา: ledger/trips-briefs/L1.5.md §2.6 (M8) §3 §5 · /root/trips-runs/briefs-1221/l1.md (m-1 m-3 · ความเป็นส่วนตัวของผัง · options.left) · OQ278 Q2 Q9 · OQ284 ข้อ 2
// ฐาน harness/ฟิกซ์เจอร์ = qc-trips-l1.5a1b.mts (คัดลอก · เปลี่ยนชื่อชุด/ร้าน) · ฟิกซ์เจอร์ภาพ 08/03: D ฿32,900 S ฿27,900 /คน · อุทยาน ฿1,800/คน เก็บแทน · มัดจำ 30% · ส่วนที่เหลือ 60 วัน
// กลุ่ม: PC ตัวควบคุม · M ผัง/ราคาของ VM = บริการ = ยอดถือ · T ref เคบิน · S ความเป็นส่วนตัวของผัง (Q2) · H m-1 ถังไม่ขยับเมื่อ CABIN_TAKEN · R m-3 · V ก้อนเรือของหน้าการจอง (Q9)
//        G รอบแก้ r1/r1b (8 ข้อ) · N ทางทัวร์เท่าเดิม · Q จำนวน SQL คงที่ · X ไม่พบ/ช่องผิด · D ไม่มี id ภายใน/คีย์ต้องห้าม · I ข้อคงที่ · Z ปิดท้าย
// 🔴 ไม่แตะ seed ร่วม · ร้าน/เรือชั่วคราว slug `trips-l15a2-*` ลบใน finally + กวาดค้างตอนเริ่ม · ไม่ยิงเครือข่ายออก
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.5a2.mts
//
// ═══════════════ harness · ฟิกซ์เจอร์ (จาก qc-trips-l1.5a1b.mts) ═══════════════
// ═══════════════ harness · ฟิกซ์เจอร์ (จาก qc-trips-l1.5a1a.mts · เปลี่ยนชื่อชุด/ร้าน · เปิดจองหน้าเว็บ · slug สินค้า) ═══════════════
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

const LABEL = "qc-trips-l1.5a2";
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
const rid = (p: string) => `l15c2${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-l15a2-";
const EMAIL_PREFIX = "trips-l15a2-";
const IDN_MARK = "QC-L15A2";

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
    if (a && !BUILT) { PREPASS.push(id); record(id, name, "NOTBUILT", "ผลบนฐานตรงกับที่คาดแล้ว — นับเมื่อมีโค้ด a1b (public-booking.findPublicLiveaboard)"); return; }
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
  // a1a "สร้างแล้ว" = berths.berthChannelOpen รับ 3 อาร์กิวเมนต์ (SN-1) — ก่อนนั้นข้อ st2 = ยังไม่สร้าง
  BUILT = true; // ชุดของผู้สร้าง (รอบเบา) — ไม่มีสถานะ "ยังไม่สร้าง"
  if (false) console.log(`  ℹ️ สถานะ a1b: findPublicLiveaboard ${BUILT ? "มี ⇒ สร้างแล้ว" : "ไม่มี ⇒ ยังไม่สร้าง"} · berthChannelOpen ${typeof BER?.berthChannelOpen === "function" ? (BER?.berthChannelOpen as AnyFn).length : "-"} อาร์กิวเมนต์ · ตาราง ${DBOK ? "มี" : "ไม่มี"}`);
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
    await insertRow(pool, "User", { id: uid, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ L1.5a2 ${tag}`, updatedAt: nowD() });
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
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow(pool, "Tenant", { id, name: `ทดสอบ L1.5a2 ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, status: "ACTIVE", updatedAt: nowD() }); tenantIds.push(id); }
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
    const slug = `l15c-${hex(5)}`;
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
  const holdsOfBasket = async (basketId: unknown) => q<Rec>(`SELECT id, status, purpose, "unitIds", "qtyPublic", "expiresAt", "bookingId", "departureId", "idempotencyKey" FROM "TripHold" WHERE "basketId" = $1 ORDER BY id`, [String(basketId)]); // ORACLE-EDIT L1.5a1b F-1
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
  const TSCI = await tryImport("@/lib/platform/trips-self-core"); // ORACLE-EDIT L1.5a1b r1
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
    const id = rid("prd"), opt = rid("opt"), adult = rid("pt"), slug = `l15ct-${tag}-${hex(4)}`;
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


  // ═══════════════ ตัวช่วยของรอบ L1.5 a2 ═══════════════
  const bookCabinRefF = (): AnyFn => pfn(TPUB, "bookCabinRef", TPI.err);
  type LvmO = { slug: string; query: Rec; now?: Date; shop?: string; ck?: string };
  const lvm = (o: LvmO) => bk("loadBookLiveaboardVM", true, { shop: o.shop ?? SA, productSlug: o.slug, query: o.query, acceptLanguage: "th", clientKey: o.ck ?? pck() }, o.now ?? NOW);
  const lvmDep = async (slug: string, dep: string, o: { tenant?: string; shop?: string; now?: Date } = {}) => lvm({ slug, query: { d: await depDate(dep), t: slotT(o.tenant ?? tA, dep) }, shop: o.shop, now: o.now });
  const vmOf = (r: Rec, what: string): Rec => R(okR(r, what).vm);
  const vmCabins = (vm: Rec) => asArr(vm.cabins);
  const byCode = (vm: Rec, code: string): Rec => vmCabins(vm).find((c) => c.code === code) ?? {};
  const cabIdOf = async (dep: string, code: string) => (await cabs(dep, [code]))[0] ?? "";
  /** ถังถือของร้าน A (trips:hold:<ร้าน>:* · trips:slot:<ร้าน>:*) — กุญแจ + count เรียง */
  const holdBuckets = async (tid = tA) => JSON.stringify(await q<Rec>(`SELECT key, count FROM "ChatRateBucket" WHERE key LIKE $1 OR key LIKE $2 ORDER BY key`, [`trips:hold:${tid}:%`, `trips:slot:${tid}:%`]));
  const cZ = (code: string, closed: boolean): CabinSpec => cD(code, [["1", "SINGLE"], ["2", "SINGLE", !closed]]);
  /** เรือ/สินค้า/รอบใหม่ของข้อ (ผังกำหนดเอง) */
  const laCustom = async (tag: string, spec: CabinSpec[], o: { t?: string; u?: string; date?: string } = {}) => fixt(`เรือ ${tag}`, async () => {
    const v = await mkVes(tag, { spec, ...(o.t ? { t: o.t, u: o.u } : {}) });
    const p = await mkProd(v, { status: "ACTIVE" });
    const d = await mkBerthDep(v, p, o.date ?? laDate()); LA_DEPS.push(d);
    return { v, p, d, slug: p.slug };
  });
  const staffHold = async (p: Prod, dep: string, codes: string[]) => fixt(`STAFF ถือ ${codes.join(",")}`, async () => { await holdBOk(SC(), [bl(p, dep, await cabs(dep, codes), { a: 2 * codes.length })]); });
  const staffBook = async (p: Prod, dep: string, codes: string[]) => fixt(`STAFF จอง ${codes.join(",")}`, async () => { okR(await bookNowB(SC(), [bl(p, dep, await cabs(dep, codes), { a: 2 * codes.length })]), "bookTripsNow"); });
  /** แถวราคาต่อคนของเคบิน (ประเภท + เตียงหลักของห้องนั้น) — r1 M-1 (ถอยไปรูปก่อน r1 `pax` ต่อประเภท เฉพาะเพื่อให้ข้อ G พิสูจน์ความแดงบนโค้ดก่อนแก้ที่ "ตัวเลข" ไม่ใช่ที่ชื่อฟิลด์) */
  const ratePax = (vm: Rec, code: string): Rec[] => { const c = byCode(vm, code); const t = asArr(vm.cabinTypes)[num(c.type)] ?? {}; const r = asArr(t.rates).find((x) => x.nMain === c.nMain); return asArr(r ? r.pax : t.pax); };
  const unitOf = (vm: Rec, code: string, pax = "ADULT") => num(ratePax(vm, code).find((x) => x.code === pax)?.unitSatang);
  /** ร้านภาษีเพิ่ม (มติ X12 · r1b): ราคาต่อคนที่แสดง = ราคาต่อหน่วยก่อน VAT + VAT 7% ของหนึ่งคน (ตัวคิด VAT ของแกน) */
  const grossOne = (net: number): number => { const f = PCORE?.vatOfExclusive; if (typeof f !== "function") throw new AssertFail("ไม่มี vatOfExclusive"); return net + Number((f as AnyFn)(net, 700)); };
  const SPEC_ORDER = ["D1", "D2", "D3", "D4", "F1", "S1", "S2", "S3", "S4", "S5"];
  const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const svcQuote = async (ctx: Rec, p: Prod, dep: string, codes: string[], pax: Pax) => V(await qt(ctx, [bl(p, dep, await cabs(dep, codes), pax)]), "quoteTrips PUBLIC");
  const payableOf = (qv: Rec) => num(R(R(qv.totals).payable).satang);
  const PRIV = ["closed", "busy", "sellable", "holdId", "holdIds", "expiresAt", "heldUntil", "holdUntil", "main", "cabinId", "cabinTypeId", "departureId", "productId", "tenantId", "unitIds", "bookingId", "status", "sex", "shareSex", "allowedSex", "publicLeft", "saleBlock"];
  const keysDeep = (v: unknown, out = new Set<string>()): Set<string> => { if (Array.isArray(v)) v.forEach((x) => keysDeep(x, out)); else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { out.add(k); keysDeep(x, out); } return out; };
  BUILT = typeof BKM?.loadBookLiveaboardVM === "function";
  console.log(`  ℹ️ สถานะ a2: loadBookLiveaboardVM ${BUILT ? "มี" : "ไม่มี"} · bookCabinRef ${typeof TPUB?.bookCabinRef === "function" ? "มี" : "ไม่มี"}`);
  // ร้าน B = ร้านภาษีเพิ่ม (ราคาที่กรอกไม่รวม VAT) — ใช้เฉพาะข้อ M-7 · T-3
  try { if (!setupErr) await setS(tB, "ob", [unitSet(uB, "trips.tax.priceIncludesVat", false)]); } catch (e) { setupErr = `ตั้งร้าน B ภาษีเพิ่ม: ${errMsg(e)}`; }

  // ═══════════════ PC ตัวควบคุม ═══════════════
  section("PC", "ตัวควบคุม: กุญแจ · ตัวช่วย ref เดียว · ราคาภาพ 03 จากบริการ");
  await st("PC-1", "SESSION_SECRET ≥ 32 · bookCabinRef(secret, ร้าน, รอบ, เคบิน) = bookPublicRef(…, \"cabin\", `${รอบ}:${เคบิน}`) (สูตรเดียวกับ a1b) · ผูกร้าน/รอบ", async () => {
    ok(SECRET.length >= 32, "ไม่มี SESSION_SECRET");
    const f = await la(); const c1 = await cabIdOf(f.d, "D1");
    const a = String(bookCabinRefF()(SECRET, tA, f.d, c1));
    eq(a, cabRef(tA, f.d, c1), "สูตร ref");
    ok(a !== String(bookCabinRefF()(SECRET, tB, f.d, c1)) && a !== String(bookCabinRefF()(SECRET, tA, `${f.d}x`, c1)), "ไม่ผูกร้าน/รอบ");
  });
  await st("PC-2", `บริการ PUBLIC: เหมา D1 ผู้ใหญ่ 2 = ${IMG03.payable} · S1 = 5,940,000 (ฐานของข้อเงิน)`, async () => {
    const f = await la();
    eq(await svcSeen(f.p, f.d, ["D1"], { a: 2 }), IMG03.payable, "D1"); eq(await svcSeen(f.p, f.d, ["S1"], { a: 2 }), 5_940_000, "S1");
  });
  groupLine("PC");

  // ═══════════════ M ผัง + ราคาของ VM ═══════════════
  section("M", "loadBookLiveaboardVM · options ของ quoteBookSelection: ผังตรงฐาน · ราคา VM = ใบเสนอ = ยอดถือ");
  await st("M-1", "รายการรอบของเดือน: เฉพาะรอบมีผังของสินค้าในเดือน m เรียงเวลา · token = bookSlotToken · date/endDate/timeText · state OPEN · ไม่มี d ⇒ slot null + ผังว่าง", async () => {
    const f = await lafx(); const p = await fixt("สินค้าเรือ M-1", () => mkProd(f.v, { status: "ACTIVE" }));
    const d1 = await fixt("รอบ 7/03", () => mkBerthDep(f.v, p, "2027-07-03")), d2 = await fixt("รอบ 7/20", () => mkBerthDep(f.v, p, "2027-07-20"));
    await fixt("รอบนับที่นั่ง 7/10", () => mkSeatDep(p, "2027-07-10")); const d4 = await fixt("รอบ 8/05", () => mkBerthDep(f.v, p, "2027-08-05")); LA_DEPS.push(d1, d2, d4);
    const vm = vmOf(await lvm({ slug: p.slug, query: { m: "2027-07" } }), "VM เดือน 7");
    const deps = asArr(vm.departures);
    eq(deps.map((x) => [x.token, x.date, x.state, x.freeCabins]), [[slotT(tA, d1), "2027-07-03", "OPEN", 10], [slotT(tA, d2), "2027-07-20", "OPEN", 10]], "รอบของเดือน (freeCabins = เคบิน)");
    eq(deps.map((x) => x.endDate), ["2027-07-06", "2027-07-23"], "endDate (+3 คืน)"); ok(deps.every((x) => /\d{2}:\d{2}/.test(String(x.timeText))), "timeText");
    eq([vm.month, vm.slot ?? null, vmCabins(vm).length, vm.left], ["2027-07", null, 0, 0], "ไม่มี d");
    eq(asArr(vmOf(await lvm({ slug: p.slug, query: { m: "2027-08" } }), "VM เดือน 8").departures).map((x) => x.token), [slotT(tA, d4)], "เดือน 8");
  });
  await st("M-2", "ผังของรอบ (d + t): 10 เคบินเรียงดาดฟ้า → ลำดับผัง · nMain = เตียงหลัก (F1 ไม่นับเตียงเสริม) · deck/typeName ตามภาษา · ref = bookCabinRef ของรอบ · ทุกห้อง FREE · left 10", async () => {
    const f = await la(); const vm = vmOf(await lvmDep(f.slug, f.d), "VM");
    eq(vmCabins(vm).map((c) => c.code), SPEC_ORDER, "ลำดับ");
    eq(vmCabins(vm).map((c) => c.nMain), SPEC_ORDER.map(() => 2), "nMain");
    eq(vmCabins(vm).map((c) => [R(c.deck).text, R(c.typeName).text, c.state]), SPEC_ORDER.map((x) => [x.startsWith("S") ? "ดาดฟ้า 2" : "ดาดฟ้า 1", x.startsWith("S") ? "S" : "D", "FREE"]), "deck/type/state");
    eq(vmCabins(vm).map((c) => c.ref), await Promise.all(SPEC_ORDER.map(async (x) => cabRef(tA, f.d, await cabIdOf(f.d, x)))), "ref");
    eq([vm.left, vm.maxSeats, R(vm.slot).date, R(vm.slot).token], [10, 10, await depDate(f.d), slotT(tA, f.d)], "left/slot");
  });
  await st("M-3", "ราคาต่อคนต่อประเภทเคบิน (cabinTypes) = ราคา SEAT ต่อคนของใบเสนอบริการ (เหมาเคบินจริง: ผู้ใหญ่+เด็ก+ทารก) · D ผู้ใหญ่ 3,290,000 · S 2,790,000 · type ชี้ลำดับประเภท · free ต่อประเภท", async () => {
    const f = await la(); const vm = vmOf(await lvmDep(f.slug, f.d), "VM"); const ts = asArr(vm.cabinTypes);
    eq(ts.map((t) => [R(t.name).text, t.free]), [["D", 5], ["S", 5]], "ประเภท");
    eq([byCode(vm, "D1").type, byCode(vm, "S1").type], [0, 1], "type");
    for (const [k, code] of [[0, "D1"], [1, "S1"]] as const) {
      // ใบเสนอของบริการ (quoteTripLine · ทางเต็มที่มีตัวแก้เตียง · บรรทัดเหมาเคบินจริง) — ราคาต่อคนของ SEAT ต่อประเภทคน
      const qv = V(await qtl(PUBC(), bl(f.p, f.d, await cabs(f.d, [code]), { a: 1, c: 1, i: 1 })), `quoteTripLine ${code}`);
      const nameOf = (id: unknown) => (id === f.p.adult ? "ADULT" : id === f.p.child ? "CHILD" : id === f.p.infant ? "INFANT" : `?${String(id)}`);
      const want = Object.fromEntries(asArr(qv.items).filter((i) => i.kind === "SEAT").map((i) => [nameOf(i.paxTypeId), num(i.unitMinor)]));
      eq(Object.keys(want).sort(), ["ADULT", "CHILD", "INFANT"], `${code} ประเภทคนในใบเสนอ`);
      eq(byCode(vm, code).type, k, `${code} type`); const got = Object.fromEntries(ratePax(vm, code).map((x) => [String(x.code), num(x.unitSatang)]));
      for (const c of Object.keys(want)) eq(got[c], want[c], `${code} ${c}`);
    }
    eq(ts.map((t) => asArr(t.rates).map((r) => [r.nMain, Object.keys(r).sort().join()])), [[[2, "nMain,pax"]], [[2, "nMain,pax"]]], "rates ต่อเตียงหลัก");
    eq(ratePax(vm, "D1").map((x) => [x.code, x.seat]), [["ADULT", true], ["CHILD", true], ["INFANT", false]], "แถวประเภทคน (ทารกไม่นับเตียง · มติ 03ก ข้อ 9)");
    eq([unitOf(vm, "D1"), unitOf(vm, "S1")], [3_290_000, 2_790_000], "D/S ADULT");
  });
  await st("M-4", "cabinSatang ทุกห้อง = ยอดจ่ายของใบเสนอบริการ (PUBLIC เหมาเคบินนั้น · ผู้ใหญ่ = nMain) · D1 = 6,940,000 · S1 = 5,940,000", async () => {
    const f = await la(); const vm = vmOf(await lvmDep(f.slug, f.d), "VM"); const bad: string[] = [];
    for (const c of vmCabins(vm)) { const want = await svcSeen(f.p, f.d, [String(c.code)], { a: num(c.nMain) }); if (num(c.cabinSatang) !== want) bad.push(`${String(c.code)} ${String(c.cabinSatang)}≠${want}`); }
    eq(bad, [], "cabinSatang"); eq([byCode(vm, "D1").cabinSatang, byCode(vm, "S1").cabinSatang], [IMG03.payable, 5_940_000], "ภาพ 03");
  });
  await st("M-5", "หลายเคบิน (D1+D2 ผู้ใหญ่ 4): ใบเสนอ summary.totalSatang = บริการ = Σ cabinSatang ของ VM (จริงเฉพาะเมื่อไม่มีค่าต่อการจอง/กฎกลุ่ม — ไม่ใช่สัญญาของ VM · ดู G-6) · ถือด้วยยอดนั้นได้ · หน้ายืนยันยอดเท่ากัน · summary.cabins D1 D2", async () => {
    const f = await la(); const vm = vmOf(await lvmDep(f.slug, f.d), "VM"); const refs = [String(byCode(vm, "D1").ref), String(byCode(vm, "D2").ref)];
    const svc = await svcSeen(f.p, f.d, ["D1", "D2"], { a: 4 });
    const qr = await laQuote({ slug: f.slug, dep: f.d, refs, pax: { a: 4 } }); okR(qr, "quote"); const s = R(qr.summary);
    eq([s.totalSatang, num(byCode(vm, "D1").cabinSatang) + num(byCode(vm, "D2").cabinSatang)], [svc, svc], "ยอด");
    eq(asArr(s.cabins).map((c) => [c.code, R(c.typeName).text, R(c.deck).text]), [["D1", "D", "ดาดฟ้า 1"], ["D2", "D", "ดาดฟ้า 1"]], "summary.cabins");
    const h = okHold(await laHold({ slug: f.slug, dep: f.d, refs, pax: { a: 4 }, seen: svc }), "ถือ");
    const ck = await pCheckout(h, at(MIN)); okR(ck, "checkout"); eq(R(R(ck.vm ?? ck).summary).totalSatang ?? R(ck.summary).totalSatang, svc, "ยอดหน้ายืนยัน");
    await binv(f.d, "M-5");
  });
  await st("M-6", "หลายประเภทคน (D1: ผู้ใหญ่ 1 เด็ก 1 ทารก 1): ใบเสนอ = บริการ · ถือด้วยยอดนั้นได้ · hold = เตียงหลัก D1", async () => {
    const f = await la(); const vm = vmOf(await lvmDep(f.slug, f.d), "VM"); const refs = [String(byCode(vm, "D1").ref)]; const pax = { a: 1, c: 1, i: 1 };
    const svc = await svcSeen(f.p, f.d, ["D1"], pax);
    const qr = await laQuote({ slug: f.slug, dep: f.d, refs, pax }); okR(qr, "quote"); eq(R(qr.summary).totalSatang, svc, "ยอด");
    const h = okHold(await laHold({ slug: f.slug, dep: f.d, refs, pax, seen: svc }), "ถือ");
    eq(sorted(strs((await holdsOfTok(h.basketToken))[0]?.unitIds)), sorted(await ids(f.d, ["D1"])), "hold"); await binv(f.d, "M-6");
  });
  await st("M-7", "ร้านภาษีเพิ่ม (ร้าน B · priceIncludesVat false): cabinSatang D1 = บริการ · ใบเสนอ vatNote ADDED ยอดเท่ากัน · ผู้ใหญ่ D = 3,520,300 รวม VAT (มติ X12) · ถือด้วยยอดนั้นได้", async () => {
    const x = await laCustom("VB", SPEC08, { t: tB, u: uB });
    const vm = vmOf(await lvmDep(x.slug, x.d, { tenant: tB, shop: SB }), "VM ร้าน B");
    const svc = IMG03.payable;
    const svcB = payableOf(await svcQuote(PUBC({ tenant: tB, unit: uB }), x.p, x.d, ["D1"], { a: 2 }));
    ok(svcB > IMG03.payable, `ยอดร้าน B ${svcB} ต้องมากกว่ายอดรวม VAT (${svc})`);
    eq(byCode(vm, "D1").cabinSatang, svcB, "cabinSatang");
    eq(unitOf(vm, "D1"), 3_520_300, "ADULT ภาษีเพิ่ม (รวม VAT)");
    const refs = [String(byCode(vm, "D1").ref)];
    const qr = await laQuote({ slug: x.slug, dep: x.d, refs, shop: SB, tenant: tB }); okR(qr, "quote B"); eq([R(qr.summary).totalSatang, R(qr.summary).vatNote], [svcB, "ADDED"], "ใบเสนอ B");
    okHold(await laHold({ slug: x.slug, dep: x.d, refs, shop: SB, tenant: tB, seen: svcB }), "ถือ B"); await binv(x.d, "M-7");
  });
  await st("M-8", `summary.schedule = งวดของใบเสนอบริการ: มัดจำ ${IMG03.deposit} (จ่ายตอนจอง · dueLocal null) + ส่วนที่เหลือ ${IMG03.balance} ครบวันเดินทาง − 60 (เวลาร้าน)`, async () => {
    const f = await la(); const qr = await laQuote({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D1"]) }); okR(qr, "quote");
    eq(R(qr.summary).schedule, [{ kind: "DEPOSIT", amountSatang: IMG03.deposit, dueLocal: null }, { kind: "BALANCE", amountSatang: IMG03.balance, dueLocal: addDays(await depDate(f.d), -60) }], "schedule");
  });
  await st("M-9", "options ของ quoteBookSelection ทางเรือ = ผังเดียวกับ VM (cabins · cabinTypes · left) · pax = ประเภทแรกที่มีห้องว่าง · c = S1 ⇒ pax ของประเภท S + summary", async () => {
    const f = await la(); const vm = vmOf(await lvmDep(f.slug, f.d), "VM");
    const a = await laQuote({ slug: f.slug, dep: f.d }); okR(a, "ไม่มี c"); const o = R(a.options);
    eq([o.cabins, o.cabinTypes, o.left], [vm.cabins, vm.cabinTypes, vm.left], "ผังเดียวกัน"); eq(o.pax, ratePax(vm, "D1"), "pax ประเภทแรก"); eq([R(o.slot).state, R(vm.slot).state], ["OPEN", "OPEN"], "slot.state");
    const b = await laQuote({ slug: f.slug, dep: f.d, refs: [String(byCode(vm, "S1").ref)] }); okR(b, "c S1");
    eq(R(b.options).pax, ratePax(vm, "S1"), "pax ประเภท S"); eq(R(b.summary).totalSatang, 5_940_000, "summary S1");
  });
  await st("M-10", "ประเภทเคบินที่ไม่มีราคา (E · ไม่มีแถวราคา): ยังอยู่ในผัง · cabinSatang null · cabinTypes ของ E pax ว่าง · ประเภทอื่นราคาเดิม", async () => {
    const x = await laCustom("VE", [...SPEC08, { code: "E1", deck: 2, type: "E", bedType: "BUNK", sell: false, berths: BUNK }]);
    const vm = vmOf(await lvmDep(x.slug, x.d), "VM"); const e = byCode(vm, "E1"); const te = asArr(vm.cabinTypes)[num(e.type)] ?? {};
    eq([e.state, e.cabinSatang, R(te.name).text, te.rates], ["FREE", null, "E", [{ nMain: 2, pax: [] }]], "E1");
    eq(byCode(vm, "D1").cabinSatang, IMG03.payable, "D1");
  });
  await st("M-11", "ผังหลังขาย: STAFF จอง D2 + ถือ S1 ⇒ VM D2 S1 UNAVAILABLE · left 8 · free ต่อประเภท 4/4 · options ของ quote ตรงกัน", async () => {
    const f = await la(); await staffBook(f.p, f.d, ["D2"]); await staffHold(f.p, f.d, ["S1"]);
    const vm = vmOf(await lvmDep(f.slug, f.d), "VM");
    eq(vmCabins(vm).filter((c) => c.state !== "FREE").map((c) => c.code), ["D2", "S1"], "ไม่ว่าง"); eq([vm.left, asArr(vm.cabinTypes).map((t) => t.free)], [8, [4, 4]], "left/free");
    const o = R(okR(await laQuote({ slug: f.slug, dep: f.d }), "quote").options); eq([o.cabins, o.left], [vm.cabins, vm.left], "options");
    eq(asArr(vm.departures).find((x) => x.token === slotT(tA, f.d))?.freeCabins, 8, "freeCabins ของรอบในรายการเดือน"); await binv(f.d, "M-11");
  });
  groupLine("M");

  // ═══════════════ G รอบแก้ r1 (ผลผู้ตรวจโค้ดอิสระ · มติผู้คุม 22 ธ.ค.) ═══════════════
  section("G", "r1: ราคาต่อคนเต็มเตียง (M-1) · รอบปิด (m-1) · ฟอร์มยิงซ้อน (m-2) · หลายรอบวันเดียว (m-3) · main 0 + ผู้ใหญ่ก่อน (m-4 m-5) · งวดจริง/ข้ามเที่ยงคืน");
  await st("G-1", "M-1: กฎ GROUP_TIER 2+ ลด 10% ทั้งหน่วย — unitSatang ของ VM: ร้านภาษีรวม = ราคาต่อหน่วยของบรรทัด SEAT ในใบเสนอเต็มเตียง · ร้านภาษีเพิ่ม = ราคานั้นรวม VAT ของหนึ่งคน (X12) ≥ ก่อน VAT · ห้อง 2 และ 3 เตียงประเภทเดียวกัน (3+ ลด 20%) · ผู้ใหญ่/เด็ก/ทารก · ห้อง 3 เตียงที่ฟรี 1 ใช้บรรทัดที่จ่ายจริง", async () => {
    for (const B of [false, true]) {
      const w = B ? { tenant: tB, shop: SB } : {}; const x = await laCustom(B ? "G1B" : "G1A", [...SPEC08, cD("Q1", [["1", "SINGLE"], ["2", "SINGLE"], ["3", "SINGLE"]])], B ? { t: tB, u: uB } : {});
      const rule = async (productId: string | null, params: Rec) => { const id = rid("rl"); await fixt(`กฎ ${String(params.kind)}`, () => insertRow(pool, "TripPriceRule", { id, tenantId: x.p.t, unitId: x.p.u, productId, kind: params.kind, params, priority: 0, active: true, updatedAt: nowD() })); return id; };
      const rules = [await rule(null, { kind: "GROUP_TIER", tiers: [{ minPax: 2, discountBp: 1000 }, { minPax: 3, discountBp: 2000 }] })];
      try {
        const cmp = async (what: string) => {
          const vm = vmOf(await lvmDep(x.slug, x.d, w), "VM"); const got: Record<string, number> = {};
          for (const [code, pax] of [["D1", { a: 2 }], ["D1", { c: 2 }], ["D1", { a: 2, i: 1 }], ["Q1", { a: 3 }]] as [string, Pax][]) {
            const s = R(okR(await laQuote({ slug: x.slug, dep: x.d, refs: [String(byCode(vm, code).ref)], pax, ...w }), `quote ${code}`).summary); if (B) eq(s.vatNote, "ADDED", "vatNote ใบเสนอ");
            const paid = asArr(s.lines).filter((l) => l.kind === "SEAT" && !(num(l.unitSatang) === 0 && asArr(s.lines).some((k) => k.kind === "SEAT" && R(k.label).text === R(l.label).text && num(k.unitSatang) > 0)));
            for (const l of paid) { const pc = String(R(l.label).text); const net = num(l.unitSatang); eq(num(l.amountSatang), net * num(l.qty), `${code} ${pc} บรรทัดใบเสนอ`); eq(unitOf(vm, code, pc), B ? grossOne(net) : net, `${what} ร้าน ${B ? "B" : "A"} ${code} ${pc} ต่อคน`); ok(unitOf(vm, code, pc) >= net, "ต่ำกว่าก่อน VAT"); got[`${code} ${pc}`] = unitOf(vm, code, pc); }
          }
          eq(asArr((asArr(vm.cabinTypes)[0] ?? {}).rates).map((r) => r.nMain), [2, 3], "rates แยกตามเตียงหลัก"); eq([byCode(vm, "D1").cabinSatang, byCode(vm, "Q1").cabinSatang], [payableOf(await svcQuote(B ? PUBC({ tenant: tB, unit: uB }) : PUBC(), x.p, x.d, ["D1"], { a: 2 })), payableOf(await svcQuote(B ? PUBC({ tenant: tB, unit: uB }) : PUBC(), x.p, x.d, ["Q1"], { a: 3 }))], "cabinSatang = ใบเสนอห้องเดียวรวม VAT"); return got;
        };
        eq(await cmp("GROUP_TIER"), B ? { "D1 ADULT": 3_168_270, "D1 CHILD": 3_168_270, "D1 INFANT": 0, "Q1 ADULT": 2_816_240 } : { "D1 ADULT": 2_961_000, "D1 CHILD": 2_961_000, "D1 INFANT": 0, "Q1 ADULT": 2_632_000 }, "ค่าที่คำนวณมือ");
        rules.push(await rule(x.p.id, { kind: "FREE_LEADER", everyPaid: 3, freeQty: 1, paxTypeCode: "ADULT" })); eq((await cmp("FREE_LEADER"))["Q1 ADULT"], B ? 2_816_240 : 2_632_000, "บรรทัดที่จ่ายจริง");
      } finally { await pool.query(`DELETE FROM "TripPriceRule" WHERE id = ANY($1::text[])`, [rules]); }
    }
  });
  await st("G-2", "m-1: รอบ CLOSED · CANCELLED · หยุดขายช่องทาง WEB · ผ่านแล้ว ⇒ ผังไม่มี FREE · left 0 · free 0 · quote มี c = รหัสเดียวกับฟอร์มถือ (ไม่มีสรุป/nonce) · ไม่มี c ⇒ left 0 nonce null · slot.state CLOSED แม้ m คนละเดือน · รอบเต็ม ⇒ FULL", async () => {
    for (const s of ["CLOSED", "CANCELLED", "STOP", "PAST"]) {
      const f = await la(); const d = await depDate(f.d);
      if (s === "CLOSED" || s === "CANCELLED") await pool.query(`UPDATE "TripDeparture" SET status = $2 WHERE id = $1`, [f.d, s]);
      if (s === "STOP") await pool.query(`UPDATE "TripDeparture" SET "stopSell" = $2::jsonb WHERE id = $1`, [f.d, JSON.stringify({ channels: ["WEB"], reason: "qc" })]);
      const now = s === "PAST" ? new Date(Date.parse(`${d}T00:00:00Z`) + 30 * HOUR) : NOW; const refs = await crefs(f.d, ["D1"]);
      const vm = vmOf(await lvm({ slug: f.slug, query: { d, t: slotT(tA, f.d), m: "2027-10" }, now }), `VM ${s}`);
      eq([vmCabins(vm).length, vmCabins(vm).filter((c) => c.state === "FREE").length, vm.left, asArr(vm.cabinTypes).map((t) => t.free)], [10, 0, 0, [0, 0]], `${s} ผัง`);
      const h = await laHold({ slug: f.slug, dep: f.d, refs, now }); const qr = await laQuote({ slug: f.slug, dep: f.d, refs, now });
      eq([qr.ok, qr.code, "nonce" in qr, "summary" in qr], [false, s === "PAST" ? "CUTOFF_PASSED" : "SLOT_CLOSED", false, false], `${s} quote`); eq(h.code, qr.code, `${s} ถือ ≡ quote`);
      const q0 = okR(await laQuote({ slug: f.slug, dep: f.d, now }), `${s} quote ไม่มี c`); eq([R(q0.options).left, q0.summary, q0.nonce, R(R(q0.options).slot).state], [0, null, null, "CLOSED"], `${s} ไม่มี c`);
      eq(R(vm.slot).state, "CLOSED", `${s} slot.state`);
    }
    const x = await laCustom("G2F", [cZ("Z1", false)]); await staffHold(x.p, x.d, ["Z1"]); eq(R(vmOf(await lvmDep(x.slug, x.d), "VM เต็ม").slot).state, "FULL", "FULL");
  });
  await st("G-3", "m-2: ฟอร์มเดียวกันยิงซ้อน จัดจังหวะด้วยล็อก (B อ่านตะกร้าก่อน A บันทึก แล้วอ่านเคบินหลัง A บันทึก) ⇒ B ได้ตะกร้าเดิม · hold เดียว · ถังถือขยับครั้งเดียว (ไม่ใช่ CABIN_TAKEN)", async () => {
    const f = await la(); const o = { slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D1"]), ck: pck() }; const form = await laFormOf(o);
    const c1 = await lockDep(f.d); let c2: pg.Client | null = null;
    try {
      const pa = laHoldF(o, form); await mustWait(c1, 1);
      c2 = await blocker(`LOCK TABLE "VesselDeck" IN ACCESS EXCLUSIVE MODE`, []); const pb = laHoldF(o, form); await mustWait(c2, 1);
      await release(c1); const a = okHold(await pa, "A"); const b0 = await holdBuckets(); await release(c2); const b = await pb;
      eq([b.ok, b.code ?? null, b.basketToken], [true, null, a.basketToken], "B ได้ตะกร้าเดิม"); eq((await holdsOfTok(a.basketToken)).length, 1, "hold"); eq(await holdBuckets(), b0, "ถังไม่ขยับจาก B");
    } finally { await release(c1); if (c2) await release(c2); }
    await binv(f.d, "G-3");
  });
  await st("G-4", "m-3: สองรอบวันเดียว ไม่ส่ง t — รอบแรกทุกห้องร้านปิดบางเตียง ≡ ถูกถือ ⇒ เลือกรอบสองที่มีเคบินว่างทั้งคู่ (VM และ quote) · left 1 · state OPEN", async () => {
    const res: unknown[] = [];
    for (const closed of [true, false]) {
      const date = laDate(); const x = await laCustom(closed ? "G4C" : "G4H", [cZ("Z1", closed)], { date }); if (!closed) await staffHold(x.p, x.d, ["Z1"]);
      const v2 = await fixt("เรือสอง", () => mkVes("G4X", { spec: [cZ("Z1", false)] })); const d2 = await fixt("รอบสอง", () => mkBerthDep(v2, x.p, date)); LA_DEPS.push(d2);
      await pool.query(`UPDATE "TripDeparture" SET "startsAt" = "startsAt" + interval '6 hours', "cutoffAt" = "cutoffAt" + interval '6 hours', "endsAt" = "endsAt" + interval '6 hours' WHERE id = $1`, [d2]);
      const which = (t: unknown) => (t === slotT(tA, x.d) ? "รอบแรก(เต็ม)" : t === slotT(tA, d2) ? "รอบสอง(ว่าง)" : "?");
      const vm = vmOf(await lvm({ slug: x.slug, query: { d: date } }), "VM"); const qo = R(okR(await laQuote({ slug: x.slug, dep: x.d, query: { d: date } }), "quote").options);
      res.push([which(R(vm.slot).token), which(R(qo.slot).token), vm.left, asArr(vm.departures).map((d) => [d.state, d.freeCabins])]);
    }
    eq(res, [0, 1].map(() => ["รอบสอง(ว่าง)", "รอบสอง(ว่าง)", 1, [["FULL", 0], ["OPEN", 1]]]), "ปิด ≡ ถือ");
  });
  await st("G-5", "m-4: เคบินไม่มีเตียงหลัก (X1 มีแต่เตียงเสริม) พ่วงกับ D1 ⇒ CABIN_TAKEN ทั้ง quote และถือ · ไม่มีการเขียน · ไม่มีแถวราคา nMain 0 · m-5: CHILD เรียงก่อน ADULT ⇒ cabinSatang = ยอดผู้ใหญ่ 2 คน", async () => {
    const x = await laCustom("G5", [cD("D1"), cD("X1", [["x", "EXTRA"]])]); const refs = await crefs(x.d, ["D1", "X1"]); const s0 = await snap([x.d]);
    const y = await laCustom("G5C", SPEC08); await pool.query(`UPDATE "TripPaxType" SET "sortOrder" = CASE code WHEN 'CHILD' THEN 0 WHEN 'ADULT' THEN 1 ELSE 2 END WHERE "productId" = $1`, [y.p.id]);
    await fixt("ราคาเด็กถูกกว่า", () => insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: tA, unitId: uA, productId: y.p.id, optionId: null, paxTypeId: y.p.child, cabinTypeId: y.v.types.D, seasonId: null, departureId: null, currency: "THB", amountMinor: 2_000_000, weekdayMask: null, priority: 0, updatedAt: nowD() }));
    const vy = vmOf(await lvmDep(y.slug, y.d), "VM เด็กก่อน"); const adult = await svcSeen(y.p, y.d, ["D1"], { a: 2 }), child = await svcSeen(y.p, y.d, ["D1"], { c: 2 }); ok(adult !== child, "ฟิกซ์เจอร์ราคาเด็ก = ผู้ใหญ่");
    const qr = await laQuote({ slug: x.slug, dep: x.d, refs }), h = await laHold({ slug: x.slug, dep: x.d, refs }); const same = (await snap([x.d])) === s0; const vx = vmOf(await lvmDep(x.slug, x.d), "VM X1");
    eq({ quote: qr.code ?? "ok", hold: h.code ?? "ok", same, cabin: byCode(vy, "D1").cabinSatang }, { quote: "CABIN_TAKEN", hold: "CABIN_TAKEN", same: true, cabin: adult }, "main 0 · ผู้ใหญ่ก่อน");
    eq([byCode(vx, "X1").state, byCode(vx, "X1").cabinSatang, asArr((asArr(vx.cabinTypes)[0] ?? {}).rates).map((r) => r.nMain)], ["UNAVAILABLE", null, [2]], "X1"); eq(ratePax(vy, "D1").map((p) => p.code), ["CHILD", "ADULT", "INFANT"], "ลำดับประเภทคนตามร้าน");
  });
  type G6 = { x: Awaited<ReturnType<typeof laCustom>>; w: { tenant?: string; shop?: string }; who: string };
  const G6FX = new Map<boolean, G6>();
  /** สินค้าราคาฤดูเศษสตางค์ (33,333.33) + ค่าบังคับต่อการจอง 123.45 — ใช้ร่วม G-6 G-7 */
  const g6fx = async (B: boolean): Promise<G6> => {
    const had = G6FX.get(B); if (had) return had;
    const x = await laCustom(B ? "G6B" : "G6A", SPEC08, B ? { t: tB, u: uB } : {}); const base = { tenantId: x.p.t, unitId: x.p.u, updatedAt: nowD() }; const d = await depDate(x.d); const se = rid("se");
    await fixt("ฤดู + ค่าต่อการจอง", async () => {
      await insertRow(pool, "TripSeason", { ...base, id: se, name: JSON.stringify({ th: "พีค" }), dateStart: d, dateEnd: d, priority: 1, status: "ACTIVE" });
      await insertRow(pool, "TripPrice", { ...base, id: rid("pr"), productId: x.p.id, optionId: null, paxTypeId: null, cabinTypeId: x.v.types.D, seasonId: se, departureId: null, currency: "THB", amountMinor: 3_333_333, weekdayMask: null, priority: 0 });
      await insertRow(pool, "TripExtra", { ...base, id: rid("xe"), productId: x.p.id, kind: "OTHER", basis: "PER_BOOKING", mandatory: true, priceMinor: 12_345, currency: "THB", commissionable: false, discountable: false, passThrough: false, taxKind: "VAT7", name: JSON.stringify({ th: "ค่าธรรมเนียม" }), active: true });
    });
    const out = { x, w: B ? { tenant: tB, shop: SB } : {}, who: `ร้าน ${B ? "B" : "A"}` }; G6FX.set(B, out); return out;
  };
  const addSat = (xs: Rec[]) => xs.reduce((n, z) => n + num(z.amountSatang), 0);
  await st("G-6", "ราคาฤดูเศษสตางค์ + ค่าบังคับต่อการจอง: ราคาต่อคน ร้านภาษีรวม 3,333,333 · ร้านภาษีเพิ่ม 3,566,666 (รวม VAT) · คูณ 2 คน ≠ ยอดรวม VAT (จอห้ามคูณ) · cabinSatang = ยอดใบเสนอห้องเดียว · Σ cabinSatang สองห้อง > ยอดจริง (ไม่ใช่สัญญา)", async () => {
    for (const B of [false, true]) {
      const { x, w, who } = await g6fx(B); const vm = vmOf(await lvmDep(x.slug, x.d, w), "VM"); const ref = (c: string) => String(byCode(vm, c).ref); eq(unitOf(vm, "D1"), B ? 3_566_666 : 3_333_333, `${who} ต่อคน`);
      if (B) { const two = grossOne(6_666_666); ok(unitOf(vm, "D1") * 2 !== two, `คูณแล้วเท่ายอด ${two} (ฟิกซ์เจอร์ไม่พิสูจน์การปัด)`); }
      const one = num(R(okR(await laQuote({ slug: x.slug, dep: x.d, refs: [ref("D1")], ...w }), "1 ห้อง").summary).totalSatang), two = num(R(okR(await laQuote({ slug: x.slug, dep: x.d, refs: [ref("D2"), ref("D3")], pax: { a: 4 }, ...w }), "2 ห้อง").summary).totalSatang);
      eq(byCode(vm, "D1").cabinSatang, one, `${who} ห้องเดียว`); ok(num(byCode(vm, "D2").cabinSatang) + num(byCode(vm, "D3").cabinSatang) > two, `${who} Σ cabinSatang > ${two}`);
    }
  });
  await st("G-7", "งวด: 1 ห้อง/2 ห้อง × ร้านภาษีรวม/เพิ่ม — summary = ถือ = Σ บรรทัด = Σ schedule · TripPaymentDue หลังยืนยัน = schedule (ชนิด/ยอด/วันครบเวลาร้าน)", async () => {
    await payProfile(); await fixt("PaymentProfile ร้าน B", () => insertRow(pool, "PaymentProfile", { id: rid("pp"), tenantId: tB, promptpayId: "0812345678", displayName: "ร้านทดสอบ B", updatedAt: nowD() }));
    for (const B of [false, true]) {
      const { x, w, who } = await g6fx(B);
      for (const codes of [["D1"], ["D2", "D3"]]) {
        const what = `${who} ${codes.join("+")}`; const refs = await crefs(x.d, codes, x.p.t); const pax = { a: 2 * codes.length };
        const s = R(okR(await laQuote({ slug: x.slug, dep: x.d, refs, pax, ...w }), `${what} quote`).summary); const total = num(s.totalSatang); const sch = asArr(s.schedule);
        eq([addSat(asArr(s.lines)), addSat(sch), sch.length], [total, total, 2], `${what} Σ บรรทัด/งวด`);
        const h = okHold(await laHold({ slug: x.slug, dep: x.d, refs, pax, seen: total, ...w }), `${what} ถือ`); const c = okR(await pConfirm(h, { seen: total, ...w }), `${what} ยืนยัน`);
        const due = await q<Rec>(`SELECT kind, "amountSatang", to_char("dueAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD') AS d FROM "TripPaymentDue" WHERE "bookingId" = $1 ORDER BY seq`, [await bkIdOf(c.token)]);
        eq(due.map((z) => [z.kind, num(z.amountSatang), z.d]), sch.map((z) => [z.kind, z.amountSatang, z.dueLocal ?? "2027-04-01"]), `${what} TripPaymentDue = schedule`);
      }
      await binv(x.d, `G-7 ${who}`);
    }
  });
  await st("G-8", "ข้ามเที่ยงคืนเข้าวันครบงวด (ถือ 23:55 → 00:01): หน้ายืนยันและยืนยัน ⇒ PRICE_CHANGED ที่ยอดเดิม = ยอดใหม่ · ไม่มีการจอง", async () => {
    const y = await laCustom("G8", SPEC08); const mid = Date.parse(`${addDays(await depDate(y.d), -60)}T00:00:00+07:00`); const n0 = await nBookings(); const h = okHold(await laHold({ slug: y.slug, dep: y.d, refs: await crefs(y.d, ["D1"]), now: new Date(mid - 5 * MIN) }), "ถือ 23:55");
    for (const r of [await pCheckout(h, new Date(mid + MIN)), await pConfirm(h, { now: new Date(mid + MIN) })]) { ERR(r, "PRICE_CHANGED", "00:01"); eq([r.heldTotalSatang, r.totalSatang], [IMG03.payable, IMG03.payable], "ยอดเดิม = ยอดใหม่"); }
    eq(await nBookings(), n0, "ไม่มีการจอง"); await binv(y.d, "G-8");
  });
  groupLine("G");

  // ═══════════════ T ref เคบิน ═══════════════
  section("T", "ref จาก VM ใช้ถือได้จริง · ข้ามรอบ/ข้ามร้านไม่ได้");
  await st("T-1", "ref ของ D3 จาก VM ⇒ startBookHold ok · hold = เตียงหลัก D3", async () => {
    const f = await la(); const vm = vmOf(await lvmDep(f.slug, f.d), "VM");
    const h = okHold(await laHold({ slug: f.slug, dep: f.d, refs: [String(byCode(vm, "D3").ref)] }), "ถือ");
    eq(sorted(strs((await holdsOfTok(h.basketToken))[0]?.unitIds)), sorted(await ids(f.d, ["D3"])), "hold D3"); await binv(f.d, "T-1");
  });
  await st("T-2", "ref จาก VM ของรอบ X ใช้กับรอบ Y (สินค้า/ผังเดียวกัน) ⇒ quote และถือ INVALID[c] · ไม่มีการเขียน · ref ของรอบ Y เองใช้ได้ (ตัวควบคุม)", async () => {
    const f = await la(); const g = await la();
    const rx = String(byCode(vmOf(await lvmDep(f.slug, f.d), "VM X"), "D1").ref), ry = String(byCode(vmOf(await lvmDep(g.slug, g.d), "VM Y"), "D1").ref);
    ok(rx !== ry, "ref สองรอบเท่ากัน"); const s0 = await snap([g.d]);
    invalid(await laQuote({ slug: g.slug, dep: g.d, refs: [rx] }), "c", "quote ข้ามรอบ"); invalid(await laHold({ slug: g.slug, dep: g.d, refs: [rx] }), "c", "ถือข้ามรอบ");
    await sameSnap(s0, [g.d], "T-2"); okR(await laQuote({ slug: g.slug, dep: g.d, refs: [ry] }), "ref ของรอบ Y");
  });
  await st("T-3", "ref จาก VM ของร้าน A ใช้กับรอบของร้าน B (ผัง/รหัสเคบินเดียวกัน) ⇒ INVALID[c] · ไม่มีการเขียน", async () => {
    const f = await la(); const x = await laCustom("VT", SPEC08, { t: tB, u: uB });
    const ra = String(byCode(vmOf(await lvmDep(f.slug, f.d), "VM A"), "D1").ref); const s0 = await snap([x.d]);
    invalid(await laQuote({ slug: x.slug, dep: x.d, refs: [ra], shop: SB, tenant: tB }), "c", "quote ข้ามร้าน");
    invalid(await laHold({ slug: x.slug, dep: x.d, refs: [ra], shop: SB, tenant: tB }), "c", "ถือข้ามร้าน"); await sameSnap(s0, [x.d], "T-3");
  });
  groupLine("T");

  // ═══════════════ S ความเป็นส่วนตัวของผัง (Q2) ═══════════════
  section("S", "ลูกค้าเห็นแค่ว่าง/ไม่ว่าง · ร้านปิดบางเตียง ≡ มีคนถือ ทุกไบต์ที่เกี่ยว · ไม่มีเวลา/ผู้ถือ");
  await st("S-1", "รอบเดียว: Z1 ร้านปิด 1 เตียงหลัก · Z2 STAFF ถือ ⇒ VM สองห้องเหมือนกันทุกฟิลด์ยกเว้น ref/code (UNAVAILABLE · nMain 2 · cabinSatang เท่ากัน)", async () => {
    const x = await laCustom("VS", [...SPEC08, cZ("Z1", true), cZ("Z2", false)]); await staffHold(x.p, x.d, ["Z2"]);
    const vm = vmOf(await lvmDep(x.slug, x.d), "VM"); const strip = (c: Rec) => { const { ref: _r, code: _c, ...rest } = c; return rest; };
    eq(strip(byCode(vm, "Z1")), strip(byCode(vm, "Z2")), "Z1 ≡ Z2"); eq([byCode(vm, "Z1").state, byCode(vm, "Z1").nMain], ["UNAVAILABLE", 2], "UNAVAILABLE");
    eq(vm.left, 10, "left = ห้อง FREE ที่นับได้จากผัง"); await binv(x.d, "S-1");
  });
  await st("S-2", "quoteBookSelection (GET) และ startBookHold ของ Z1 (ปิด) กับ Z2 (ถือ) ⇒ CABIN_TAKEN รูปเดียวกัน (ทั้งก้อนเมื่อตัด back) · ไม่มีการเขียน", async () => {
    const x = await laCustom("VS2", [...SPEC08, cZ("Z1", true), cZ("Z2", false)]); await staffHold(x.p, x.d, ["Z2"]);
    const [r1, r2] = await crefs(x.d, ["Z1", "Z2"]); const s0 = await snap([x.d]);
    const noBack = (r: Rec) => { const { back: _b, ...rest } = r; return rest; };
    const q1 = await laQuote({ slug: x.slug, dep: x.d, refs: [r1 ?? ""] }), q2 = await laQuote({ slug: x.slug, dep: x.d, refs: [r2 ?? ""] });
    ERR(q1, "CABIN_TAKEN", "GET ปิด"); eq(noBack(q1), noBack(q2), "GET ปิด ≡ ถือ");
    const h1 = await laHold({ slug: x.slug, dep: x.d, refs: [r1 ?? ""] }), h2 = await laHold({ slug: x.slug, dep: x.d, refs: [r2 ?? ""] });
    ERR(h1, "CABIN_TAKEN", "ถือ ปิด"); eq(noBack(h1), noBack(h2), "ถือ ปิด ≡ ถือ"); await sameSnap(s0, [x.d], "S-2");
  });
  await st("S-3", "รอบที่มีห้องเดียว: ร้านปิด 1 เตียง vs ห้องถูกถือ ⇒ รายการรอบ state FULL ทั้งคู่ (ไม่ใช่นับเตียง) · VM เหมือนกันทุกไบต์ยกเว้น ref/token/เวลา · left 0", async () => {
    const date = laDate();
    const a = await laCustom("V1C", [cZ("Z1", true)], { date }); const b = await laCustom("V1H", [cZ("Z1", false)], { date }); await staffHold(b.p, b.d, ["Z1"]);
    const norm = (vm: Rec) => JSON.parse(JSON.stringify(vm, (k, v) => (["ref", "token", "timeText"].includes(k) ? "*" : v)));
    const va = vmOf(await lvmDep(a.slug, a.d), "VM ปิด"), vb = vmOf(await lvmDep(b.slug, b.d), "VM ถือ");
    eq(asArr(va.departures).map((x) => x.state), ["FULL"], "state ปิด"); eq(norm(va), norm(vb), "ปิด ≡ ถือ"); eq(va.left, 0, "left");
    const oa = R(okR(await laQuote({ slug: a.slug, dep: a.d }), "quote ปิด").options), ob = R(okR(await laQuote({ slug: b.slug, dep: b.d }), "quote ถือ").options);
    eq(norm(oa), norm(ob), "options ปิด ≡ ถือ"); await binv(b.d, "S-3");
  });
  await st("S-4", "VM/options ไม่มีคีย์สถานะภายใน (closed busy sellable holdId expiresAt heldUntil main status publicLeft saleBlock id ภายใน …) และไม่มีคำ HELD/SOLD/BLOCKED", async () => {
    const x = await laCustom("VS4", [...SPEC08, cZ("Z1", true)]); await staffHold(x.p, x.d, ["D1"]); await staffBook(x.p, x.d, ["D2"]);
    const vm = vmOf(await lvmDep(x.slug, x.d), "VM"); const qo = okR(await laQuote({ slug: x.slug, dep: x.d, refs: await crefs(x.d, ["D3"]) }), "quote");
    const ks = new Set([...keysDeep(vm), ...keysDeep(qo)]); eq(PRIV.filter((k) => ks.has(k)), [], "คีย์ต้องห้าม");
    const s = JSON.stringify([vm, qo]); eq(["HELD", "SOLD", "BLOCKED", "ACTIVE"].filter((w) => s.includes(`"${w}"`)), [], "คำสถานะ");
  });
  await st("S-5", "M8 berthAvailability: เตียงมีฟิลด์ sellable (Z1/2 = false · อื่น true) · ฟิลด์เดิมเท่าเดิม (available ของเตียงปิด false)", async () => {
    const x = await laCustom("VS5", [cD("D1"), cZ("Z1", true)]);
    const r = R(await (TR?.berthAvailability as AnyFn)(SC(), { departureId: x.d })); okR(r, "berthAvailability");
    const bs = asArr(R(r.value).cabins).flatMap((c) => asArr(c.berths).map((b) => [String(c.code), b.code, b.available, b.sellable, Object.keys(b).sort().join(",")]));
    eq(bs, [["D1", "1", true, true, "available,bedKind,code,sellable,unitId"], ["D1", "2", true, true, "available,bedKind,code,sellable,unitId"], ["Z1", "1", true, true, "available,bedKind,code,sellable,unitId"], ["Z1", "2", false, false, "available,bedKind,code,sellable,unitId"]], "เตียง");
  });
  groupLine("S");

  // ═══════════════ H m-1: CABIN_TAKEN ก่อนถังถือ ═══════════════
  section("H", "m-1: เคบินถือ/ขาย/ปิด ⇒ CABIN_TAKEN โดยไม่กินถัง (นับแถวถังก่อน/หลัง) · ฟอร์มเดิมส่งซ้ำยังได้ผลเดิม");
  await st("H-1", "STAFF ถือ D1 ⇒ ลูกค้าถือ D1 = CABIN_TAKEN · ถังถือ trips:hold/trips:slot ของร้านไม่ขยับ · ไม่มีการเขียน", async () => {
    const f = await la(); await staffHold(f.p, f.d, ["D1"]); const b0 = await holdBuckets(); const s0 = await snap([f.d]);
    ERR(await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D1"]) }), "CABIN_TAKEN", "ถืออยู่");
    eq(await holdBuckets(), b0, "ถัง"); await sameSnap(s0, [f.d], "H-1");
  });
  await st("H-2", "ขายแล้ว (STAFF จอง D2) และร้านปิดบางเตียง (Z1) ⇒ CABIN_TAKEN · ถังไม่ขยับทั้งสองเหตุ", async () => {
    const x = await laCustom("VH2", [...SPEC08, cZ("Z1", true)]); await staffBook(x.p, x.d, ["D2"]); const b0 = await holdBuckets();
    ERR(await laHold({ slug: x.slug, dep: x.d, refs: await crefs(x.d, ["D2"]) }), "CABIN_TAKEN", "ขายแล้ว");
    ERR(await laHold({ slug: x.slug, dep: x.d, refs: await crefs(x.d, ["Z1"]) }), "CABIN_TAKEN", "ปิดบางเตียง");
    eq(await holdBuckets(), b0, "ถัง");
  });
  await st("H-3", "ตัวควบคุมบวก: ถือ D3 สำเร็จ ⇒ ถังขยับ (ตัวนับถังของชุดนี้วัดได้จริง)", async () => {
    const f = await la(); const b0 = await holdBuckets();
    okHold(await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D3"]) }), "ถือ"); ok(await holdBuckets() !== b0, "ถังไม่ขยับหลังถือสำเร็จ");
  });
  await st("H-4", "ฟอร์มเดิมส่งซ้ำ (nonce เดิม · เคบินถูกตะกร้าตัวเองถืออยู่) ⇒ ตะกร้าเดิม · hold เดียว (ไม่ใช่ CABIN_TAKEN)", async () => {
    const f = await la(); const o = { slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D1"]) }; const form = await laFormOf(o);
    const a = okHold(await laHoldF(o, form), "ครั้งแรก"); const b = okHold(await laHoldF(o, form), "ครั้งสอง");
    eq([b.basketToken, (await holdsOfTok(a.basketToken)).length], [a.basketToken, 1], "ผลเดิม"); await binv(f.d, "H-4");
  });
  await st("H-5", "ลูกค้าคนเดิม nonce ใหม่ บนเคบินที่ตะกร้าแรกของตัวเองถือ ⇒ CABIN_TAKEN (ยกเว้นเฉพาะตะกร้าของ nonce เดิม) · ถังไม่ขยับ", async () => {
    const f = await la(); const ck = pck(); const o = { slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D1"]), ck };
    okHold(await laHold(o), "ครั้งแรก"); const b0 = await holdBuckets();
    ERR(await laHold(o), "CABIN_TAKEN", "nonce ใหม่"); eq(await holdBuckets(), b0, "ถัง"); await binv(f.d, "H-5");
  });
  await st("H-6", "เหตุการณ์ผู้ตรวจ m-1: เครื่องเดียวกด D1 D2 D3 ที่คนอื่นถือ (CABIN_TAKEN ×3) แล้วกด D4 ว่าง ⇒ ถือได้ (ไม่ใช่ RATE_LIMITED)", async () => {
    const f = await la(); await staffHold(f.p, f.d, ["D1", "D2", "D3"]); const ck = pck();
    for (const c of ["D1", "D2", "D3"]) ERR(await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, [c]), ck }), "CABIN_TAKEN", c);
    okHold(await laHold({ slug: f.slug, dep: f.d, refs: await crefs(f.d, ["D4"]), ck }), "D4 หลัง CABIN_TAKEN 3 ครั้ง"); await binv(f.d, "H-6");
  });
  groupLine("H");

  // ═══════════════ R m-3 ═══════════════
  section("R", "m-3: ลิงก์ถือใหม่/ก้อนเคบินของหน้าการจองใช้ hold ล่าสุดของการจองอย่างเดียว");
  const expiredBooking = async () => { await payProfile(); const b = await laBooked(); sweepOk(await sweep(at(30 * MIN)), "กวาด"); return b; };
  const cParam = (href: string) => (new URL(href, "http://x").searchParams.get("c") ?? "").split(",").filter(Boolean).sort();
  await st("R-1", "การจองเรือที่หมดเวลา + hold ใหม่กว่าของการจองเดียวกัน (D2 · EXPIRED) ⇒ loadBookingCabinIds = [D2] · rehold.href c = ref D2 อย่างเดียว · vm.cabins = D2", async () => {
    const b = await expiredBooking(); const d2 = await ids(b.d, ["D2"]);
    await fixt("hold ที่สองของการจอง", () => insertRow(pool, "TripHold", { id: rid("hd"), tenantId: tA, unitId: uA, departureId: b.d, bookingId: b.id, channel: "WEB", qtyPublic: 2, qtyAllot: 0, unitIds: d2, purpose: "PAYMENT", capKeyHash: "qc", requestHash: "qc", idempotencyKey: `qc-${hex(8)}`, status: "EXPIRED", expiresAt: at(20 * MIN), createdAt: new Date(Date.now() + HOUR), updatedAt: nowD() }));
    eq(await (PUBB?.loadBookingCabinIds as AnyFn)({ tenantId: tA, unitId: uA }, b.id), [await cabIdOf(b.d, "D2")], "loadBookingCabinIds");
    const vm = vmOf(await pRes(b.token, at(31 * MIN)), "หน้าการจอง");
    eq(cParam(String(R(R(vm.expired).rehold).href ?? "")), await crefs(b.d, ["D2"]), "rehold c"); eq(asArr(vm.cabins).map((c) => c.code), ["D2"], "cabins");
    await binv(b.d, "R-1");
  });
  await st("R-2", "ตัวควบคุม: การจองที่มี hold เดียว (D1) ⇒ rehold c = ref D1 · vm.cabins = D1", async () => {
    const b = await expiredBooking(); const vm = vmOf(await pRes(b.token, at(31 * MIN)), "หน้าการจอง");
    eq(cParam(String(R(R(vm.expired).rehold).href ?? "")), await crefs(b.d, ["D1"]), "rehold c"); eq(asArr(vm.cabins).map((c) => c.code), ["D1"], "cabins");
  });
  await st("R-3", "มติ 03ก ข้อ 10: ลิงก์ถือใหม่ของการจองที่หมดเวลา แต่เคบินเดิมถูกคนอื่นถือแล้ว ⇒ GET (quoteBookSelection ตาม query ของลิงก์) และถือ = CABIN_TAKEN · ไม่มีการเขียน", async () => {
    const b = await expiredBooking(); const vm = vmOf(await pRes(b.token, at(31 * MIN)), "หน้าการจอง");
    const href = String(R(R(vm.expired).rehold).href ?? ""); ok(href.includes("/l/"), `href ${href}`);
    await staffHold(b.p, b.d, ["D1"]);
    const qy = Object.fromEntries(new URL(href, "http://x").searchParams.entries()); const s0 = await snap([b.d]);
    ERR(await laQuote({ slug: b.slug, dep: b.d, query: qy, now: at(32 * MIN) }), "CABIN_TAKEN", "GET ลิงก์ถือใหม่");
    const form = { ...qy, nonce: nonceOf(tA, "hold", at(32 * MIN)), seen: String(IMG03.payable) };
    ERR(await laHoldF({ slug: b.slug, dep: b.d, now: at(32 * MIN) }, form), "CABIN_TAKEN", "ถือจากลิงก์"); await sameSnap(s0, [b.d], "R-3"); await binv(b.d, "R-3");
  });
  groupLine("R");

  // ═══════════════ V ก้อนเรือของหน้าการจอง ═══════════════
  section("V", "openBookReservation เรือ: cabins · dues (TripPaymentDue) · reminderDays เฉพาะเมื่อส่งถึงจริง (Q9 ก) · ทัวร์ไม่มีคีย์");
  let VB: Awaited<ReturnType<typeof laBooked>> | null = null;
  await st("V-1", `การจองเรือ HOLD: cabins [D1] · dues = มัดจำ ${IMG03.deposit} (ครบวันจอง) + ส่วนที่เหลือ ${IMG03.balance} (วันเดินทาง − 60) ค้างทั้งคู่ · reminderDays [] (ยังไม่ผูกแชต)`, async () => {
    await payProfile(); const b = (VB = await laBooked()); const vm = vmOf(await pRes(b.token, at(MIN)), "หน้าการจอง");
    eq(asArr(vm.cabins).map((c) => [c.code, R(c.typeName).text, R(c.deck).text]), [["D1", "D", "ดาดฟ้า 1"]], "cabins");
    eq(vm.dues, [{ kind: "DEPOSIT", amountSatang: IMG03.deposit, paidSatang: 0, state: "OPEN", dueLocal: "2027-04-01" }, { kind: "BALANCE", amountSatang: IMG03.balance, paidSatang: 0, state: "OPEN", dueLocal: addDays(await depDate(b.d), -60) }], "dues");
    eq(vm.reminderDays, [], "reminderDays");
  });
  await st("V-2", "reminderDays: ผูกแชตแล้วแต่ชนิด paymentDue ปิด ⇒ [] · เปิด paymentDue + T16 [7, 1] ⇒ [7, 1] (เรียงมาก → น้อย)", async () => {
    const b = VB ?? (await laBooked());
    await fixt("ผูกแชต TRIP_BOOKING", () => insertRow(pool, "ChatLinkCode", { id: rid("lc"), tenantId: tA, purpose: "TRIP_BOOKING", refId: b.id, codeHash: hex(16), codeLast4: "1234", expiresAt: at(HOUR), usedAt: nowD(), usedByChatContactId: rid("cc") }));
    eq(vmOf(await pRes(b.token, at(2 * MIN)), "หน้าการจอง").reminderDays, [], "ผูกแชตแล้ว แต่ paymentDue ปิดอยู่");
    const cur = R(await (SETI.mod?.resolveSettings as AnyFn)({ tenantId: tA }, ["trips.msg.enabled"], { unitId: uA }, NOW));
    const en = { ...R(R(cur["trips.msg.enabled"]).value), paymentDue: true };
    await fixt("เปิด paymentDue + T16", async () => {
      await insertRow(pool, "SettingValue", { id: rid("sv"), tenantId: tA, key: "trips.msg.enabled", scope: "UNIT", scopeId: uA, value: en, updatedAt: nowD() });
      await setS(tA, "oa", [unitSet(uA, "trips.pay.reminderDaysBefore", [1, 7])]);
    });
    eq(vmOf(await pRes(b.token, at(3 * MIN)), "หน้าการจอง").reminderDays, [7, 1], "เปิดแล้ว");
  });
  await st("V-3", "การจองทัวร์: vm ไม่มีคีย์ cabins/dues/reminderDays · คำสั่ง SQL ไม่แตะ ChatLinkCode/VesselDeck/VesselCabin", async () => {
    await payProfile(); const b = await tourBooked();
    const { r, sql } = await sqlOf(() => pRes(b.token, at(MIN), false)); const vm = vmOf(r, "หน้าการจองทัวร์");
    eq(["cabins", "dues", "reminderDays"].filter((k) => k in vm), [], "คีย์เรือ"); eq(sql.filter((x) => /"ChatLinkCode"|"VesselDeck"|"VesselCabin"/.test(x)).length, 0, "SQL ของเรือ");
  });
  groupLine("V");

  // ═══════════════ N ทางทัวร์เท่าเดิม ═══════════════
  section("N", "ทางทัวร์: ไม่มีคีย์ใหม่ · จำนวน SQL เท่าค่าตรึงของ a1b");
  let tourWarm = false;
  const warmTour = async () => { if (tourWarm) return; tourWarm = true; await payProfile(); await tourBooked(); };
  await st("N-1", "quoteBookSelection ทัวร์: options ไม่มี cabins/cabinTypes · summary ไม่มี cabins/schedule · จำนวน SQL = 52 (ค่าตรึง a1b)", async () => {
    await warmTour(); const { t, d } = await tourDep(); await tourQuote(t, d);
    const { r, sql } = await sqlOf(() => tourQuote(t, d)); okR(r, "quote");
    eq([["cabins", "cabinTypes"].filter((k) => k in R(r.options)), ["cabins", "schedule"].filter((k) => k in R(r.summary))], [[], []], "คีย์เรือ"); tpinned("tourSelSql", sql.length);
  });
  await st("N-2", "startBookHold ทัวร์ ⇒ ok · จำนวน SQL = 86 (ค่าตรึง a1b · m-1 ไม่แตะทางทัวร์)", async () => {
    await warmTour(); const { t, d } = await tourDep(); const form = await tourFormOf(t, d);
    const { r, sql } = await sqlOf(() => tourHoldF(t, form)); okHold(r, "ถือทัวร์"); tpinned("tourHoldSql", sql.length);
  });
  groupLine("N");

  // ═══════════════ Q จำนวน SQL คงที่ ═══════════════
  section("Q", "ตัวอ่านไม่ขึ้นกับจำนวนเคบิน/รอบ");
  await st("Q-1", "loadBookLiveaboardVM (d) และ quoteBookSelection ทางเรือ: ผัง 10 เคบิน vs 22 เคบิน (3 ประเภท) ⇒ จำนวน SQL เท่ากัน", async () => {
    const small = await la(); const big = await laCustom("VQ", [...SPEC08, ...["G1", "G2", "G3", "G4", "G5", "G6"].map((c) => cD(c)), ...["T1", "T2", "T3", "T4", "T5"].map((c) => cS(c)), { code: "E1", deck: 2, type: "E", bedType: "BUNK", sell: false, berths: BUNK }]);
    await lvmDep(small.slug, small.d); await lvmDep(big.slug, big.d);
    const a = await sqlOf(() => lvmDep(small.slug, small.d)), b = await sqlOf(() => lvmDep(big.slug, big.d));
    okR(a.r, "VM เล็ก"); okR(b.r, "VM ใหญ่"); eq(vmCabins(R(b.r.vm)).length, 22, "22 เคบิน"); eq(b.sql.length, a.sql.length, "SQL VM");
    const c = await sqlOf(() => laQuote({ slug: small.slug, dep: small.d })), e = await sqlOf(() => laQuote({ slug: big.slug, dep: big.d }));
    okR(c.r, "quote เล็ก"); okR(e.r, "quote ใหญ่"); eq(e.sql.length, c.sql.length, "SQL quote"); INFO.push(`Q-1 SQL VM ${a.sql.length} · quote ${c.sql.length}`);
  });
  await st("Q-2", "รายการรอบของเดือน: 1 รอบ vs 4 รอบ ⇒ จำนวน SQL เท่ากัน", async () => {
    const f = await lafx(); const p1 = await fixt("สินค้า Q2a", () => mkProd(f.v, { status: "ACTIVE" })), p4 = await fixt("สินค้า Q2b", () => mkProd(f.v, { status: "ACTIVE" }));
    LA_DEPS.push(await fixt("รอบ", () => mkBerthDep(f.v, p1, "2027-09-02")));
    for (const d of ["2027-09-03", "2027-09-09", "2027-09-15", "2027-09-21"]) LA_DEPS.push(await fixt("รอบ", () => mkBerthDep(f.v, p4, d)));
    await lvm({ slug: p1.slug, query: { m: "2027-09" } });
    const a = await sqlOf(() => lvm({ slug: p1.slug, query: { m: "2027-09" } })), b = await sqlOf(() => lvm({ slug: p4.slug, query: { m: "2027-09" } }));
    eq([asArr(R(okR(a.r, "1 รอบ").vm).departures).length, asArr(R(okR(b.r, "4 รอบ").vm).departures).length], [1, 4], "จำนวนรอบ"); eq(b.sql.length, a.sql.length, "SQL");
  });
  groupLine("Q");

  // ═══════════════ X ไม่พบ · ช่องผิด ═══════════════
  section("X", "สินค้าไม่เผยแพร่/ทัวร์/ร้านอื่น ⇒ NOT_FOUND รูปเดียว · d ผิด");
  await st("X-1", "loadBookLiveaboardVM: สินค้าเรือ DRAFT · slug ทัวร์ · สินค้าเรือของร้าน B ที่ร้าน A · slug ไม่มีจริง ⇒ {ok:false, code:NOT_FOUND} ทุกตัว · ทัวร์บนทางทัวร์ยังเปิด (ตัวควบคุม)", async () => {
    const f = await lafx(); const dr = await fixt("สินค้าเรือ DRAFT", () => mkProd(f.v, { status: "DRAFT" })); LA_DEPS.push(await fixt("รอบ DRAFT", () => mkBerthDep(f.v, dr, laDate())));
    const { t, d } = await tourDep(); const xb = await laCustom("VX", SPEC08, { t: tB, u: uB });
    const out: unknown[] = []; for (const slug of [dr.slug, t.slug, xb.slug, `nope-${hex(4)}`]) out.push(await lvm({ slug, query: { m: "2027-07" } }));
    eq(out, out.map(() => ({ ok: false, code: "NOT_FOUND" })), "ไม่พบ"); okR(await tourQuote(t, d), "ทัวร์ทางทัวร์");
    okR(await lvm({ slug: xb.slug, shop: SB, query: { m: "2027-07" } }), "เรือร้าน B ที่ร้าน B (ตัวควบคุม)");
  });
  await st("X-2", "d ผิดรูป ⇒ INVALID[d] · d ไม่มีรอบ ⇒ INVALID[d] · m ผิดรูป ⇒ ใช้เดือนของ d", async () => {
    const f = await la(); const d = await depDate(f.d);
    invalid(await lvm({ slug: f.slug, query: { d: "2027-7-1" } }), "d", "ผิดรูป"); invalid(await lvm({ slug: f.slug, query: { d: "2027-12-30" } }), "d", "ไม่มีรอบ");
    eq(vmOf(await lvm({ slug: f.slug, query: { d, t: slotT(tA, f.d), m: "2027-13" } }), "m ผิด").month, d.slice(0, 7), "month");
  });
  groupLine("X");

  // ═══════════════ D ข้อมูล/id ภายใน ═══════════════
  section("D", "ผลทางเรือทุกครั้งของชุดนี้: ไม่มี id ภายใน · ไม่มี THROW");
  await st("D-1", "ผลทางเรือทั้งหมด (VM · quote · ถือ · หน้ายืนยัน · หน้าการจอง) ไม่มี id ภายในของร้านทดสอบ · ไม่มี THROW", async () => {
    const laRs = PLAT.filter((x) => x.la); ok(laRs.length >= 60, `เรียกทางเรือ ${laRs.length} ครั้ง (น้อยเกิน)`);
    const idsAll = new Set<string>([tA, tB, uA, uB]);
    for (const t of ["TripDeparture", "VesselCabin", "VesselBerth", "VesselDeck", "TripUnit", "TripProduct", "Vessel", "TripHold", "SellBasket", "TripBooking", "TripPaxType", "TripExtra", "TripOption", "VesselCabinType", "TripPaymentDue"]) for (const r of await q<{ id: string }>(`SELECT id FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [[tA, tB]])) idsAll.add(String(r.id));
    const bad: string[] = [];
    for (const x of laRs) { if (x.r.ok === "THROW") bad.push(`${x.name}:THROW`); const s = JSON.stringify(x.r); for (const id of idsAll) if (id.length >= 10 && s.includes(id)) { bad.push(`${x.name}:${id.slice(0, 12)}`); break; } }
    eq([...new Set(bad)].slice(0, 6), [], "id ภายใน");
  });
  await st("D-2", "ผล loadBookLiveaboardVM ทุกครั้ง: ไม่มีคีย์สถานะ/ภายใน (PRIV) ที่ใด", async () => {
    const rs = PLAT.filter((x) => x.name === "loadBookLiveaboardVM" && x.r.ok === true); ok(rs.length >= 20, `VM ${rs.length} ครั้ง`);
    const bad = new Set<string>(); for (const x of rs) { const ks = keysDeep(x.r); for (const k of PRIV) if (ks.has(k)) bad.add(k); }
    eq([...bad], [], "คีย์ต้องห้าม");
  });
  groupLine("D");

  // ═══════════════ I ข้อคงที่ ═══════════════
  section("I", "ข้อคงที่ I-1…I-6 ของทุกรอบเตียงที่ชุดนี้ใช้");
  await st("I-1", "binv ทุกรอบเตียงของชุด", async () => {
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
if (INFO.length) console.log(`\nข้อมูล:\n${INFO.map((x) => `  · ${x}`).join("\n")}`);
console.log(`\n===== QC TRIPS L1.5 a2 · ตัวอ่าน + VM ของหน้าจองเรือ =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
