// QC — TRIPS L1.4 รอบ a1c · ตัวอ่านของจอ (เบา): loadBerthMapVM + berthAvailability + action (MJ-10 · m-4 · A1B-M2)
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนมีโค้ด) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// ที่มา: ledger/trips-briefs/L1.4-current.md §3.11 + §6.1 + มติผู้คุมรอบ 3 (เวลาหมด = ของ hold) รอบ 4 (heldBy · quoted) · reviews/L1.4-brief-review.md รอบ a1b (A1B-M2 · a1b-m7)
// กลุ่ม: PC ตัวควบคุม · A ตัวอ่าน (ครบฟิลด์ · สถานะตรงฐานทุกเตียง · hold/heldBy/quoted · สิทธิ์เลขจอง · ไม่มีข้อมูลบุคคล · เหตุขายไม่ได้ต่อเคบิน · งบคิวรี · แยกร้าน · ไม่เขียน · รูปสาธารณะ) · E ปิดท้าย
// ไม่มีผู้รอล็อกจริง (อ่านอย่างเดียว · ใบ §3.11) · ฟิกซ์เจอร์ขาย/ถือใช้ทาง a1a (placeHold · STAND-IN การจอง) — ข้อ quoted ต้องมี a1b ⇒ ตัดสินตามการมี resolveLineBerths (ไม่แดงย้อนหลัง)
// "ยังไม่สร้าง" (NOTBUILT): st2 แดงแบบยังไม่สร้างจนกว่ามี loadBerthMapVM ใน liveaboard/berths.ts หรือ berth-map.ts
// r1 (หลังโค้ด a1c 31bedd93e): +A-17 heldBy/quoted/expiresAt ผ่านตะกร้าจริงของ a1b
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.4a1c.mts
//
// ═══════════════ สัญญาที่ข้อสอบอ่าน (OC-n = ใบไม่ชัด ผู้เขียนข้อสอบเลือก) ═══════════════
// SN-1 loadBerthMapVM(ctx: SellCtx ของพนักงาน (แบบ staffCtx ของ capacity-actions: tenantId unitId channel COUNTER actor STAFF userId), input { unitId, departureId }, opts?: { canViewBookings?: boolean })
//      ⇒ { ok:true, value: VM } | { ok:false, code } (OC-1: VM ที่ระดับบนของผล ok ก็รับ) · สิทธิ์ดู (VIEW) ตรวจที่ action · เลขจองตาม opts.canViewBookings (action คิดจาก trips.booking.view)
// SN-2 VM: header (มี versionId + โซนเวลาหน่วย) · summary {sold, held, free, blocked, freeCabins} · decks[].cabins[] {cabinId code cabinTypeId bedType sellPerBerth layout nMain nExtra sale{canWhole, reason, blockedBy?}
//      berths[] {unitId (= TripUnit.id) code bedKind status hold?{holdId basketId bookingId purpose expiresAt extendable holdUnitIds heldBy{userId displayName} quoted?{pax payableSatang}} booking?{bookingId code status}}}
//      · paxTypes[{id code countsCapacity}] · holdDurations {holdMinutes shopConfirmHours}
// SN-3 berthAvailability(ctx, { departureId }) — รูปสาธารณะ (ยังไม่ต่อ route) · ไม่มี hold/การจอง/ผู้ถือ
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import dnsDefault from "node:dns";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-l1.4a1c";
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
const rid = (p: string) => `l14c${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-l14a1c-";
const EMAIL_PREFIX = "trips-l14a1c-";
const IDN_MARK = "QC-L14A1C";
const STAND_IN = "STAND-IN(L1.4a1b)";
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
const runCk = async (id: string, name: string, fn: () => unknown | Promise<unknown>, a: boolean) => {
  const u0 = UNHANDLED.length;
  try {
    await fn();
    await new Promise((r) => setImmediate(r));
    if (UNHANDLED.length > u0) throw new AssertFail(`เกิด ${UNHANDLED.slice(u0).join(" · ")}`);
    record(id, name, "PASS", "");
  } catch (e) {
    const why = e instanceof AssertFail || e instanceof NotBuilt ? e.message : `throw: ${errMsg(e)}`;
    record(id, name, e instanceof NotBuilt || (a && !BUILT) ? "NOTBUILT" : "FAIL", why);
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
const waitBlocked = async (pid: number, want = 1, ms = 15_000): Promise<number> => { let b = 0; const t0 = Date.now(); while (Date.now() - t0 < ms && b < want) { await sleep(50); b = await waitersOf(pid); } return b; };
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
  const BMI = existsSync(join(ROOT, "src/lib/modules/trips/liveaboard/berth-map.ts")) ? await tryImport("@/lib/modules/trips/liveaboard/berth-map") : { mod: null, err: "ไม่มี berth-map.ts" };
  const BERI = existsSync(join(ROOT, "src/lib/modules/trips/liveaboard/berths.ts")) ? await tryImport("@/lib/modules/trips/liveaboard/berths") : { mod: null, err: "ไม่มี berths.ts" };
  const BM = typeof BMI.mod?.loadBerthMapVM === "function" ? BMI.mod : BERI.mod;
  /** ข้อ quoted (A-6) ต้องมีตะกร้าเตียงของ a1b — ตัดสินจาก resolveLineBerths (ไม่แดงย้อนหลังก่อน a1b รวม) */
  const A1B = typeof BERI.mod?.resolveLineBerths === "function";
  BUILT = typeof BM?.loadBerthMapVM === "function";
  console.log(`  ℹ️ สถานะ a1c: loadBerthMapVM ${BUILT ? "มี" : "ไม่มี"} · berthAvailability ${typeof BM?.berthAvailability === "function" ? "มี" : "ไม่มี"} · a1b ${A1B ? "รวมแล้ว" : "ยังไม่รวม"} · ตาราง ${DBOK ? "มี" : "ไม่มี"}`);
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
  const tA = rid("tA"), tB = rid("tB"), uA = rid("uA"), uB = rid("uB"), uA2 = rid("uA2");
  let setupErr = "";
  const U: Record<string, string> = {};
  const mkUser = async (tag: string, t: string, role: string, unitAccess: string[], perms: Rec) => {
    const uid = rid(`u${tag}`);
    await insertRow(pool, "User", { id: uid, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ L1.4a1a ${tag}`, updatedAt: nowD() });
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
    unitSet(u, "trips.pay.balanceDueDaysBefore", 20), unitSet(u, "trips.pay.overdueAction", "AUTO_RELEASE"), unitSet(u, "trips.pay.overdueGraceHours", 0), unitSet(u, "trips.sell.holdMinutes", 15),
    unitSet(u, "trips.cancel.autoApproveUpTo", 100_000_000), unitSet(u, "trips.cancel.shopCancelRefund", { EXTERNAL: 50, MIN_NOT_MET: 100, SHOP_FAULT: 100 }), unitSet(u, "trips.cancel.moveFreeWithinDays", 60),
  ];
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow(pool, "Tenant", { id, name: `ทดสอบ L1.4a1a ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, updatedAt: nowD() }); tenantIds.push(id); }
    for (const [id, t, tag] of [[uA, tA, "a"], [uB, tB, "b"]] as const)
      await insertRow(pool, "BusinessUnit", { id, tenantId: t, type: "TRIPS", name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: nowD() });
    await mkUser("oa", tA, "OWNER", ["*"], {});
    await insertRow(pool, "BusinessUnit", { id: uA2, tenantId: tA, type: "TRIPS", name: "หน่วย a2", slug: `${SLUG}a2-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: nowD() });
    await mkUser("st2", tA, "STAFF", [uA], { "trips.seat.sell": true, "trips.departure.view": true });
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
  type Prod = { id: string; opt: string; t: string; u: string; adult: string; child: string; infant: string; park: string };
  /** สินค้า LIVEABOARD (DRAFT · ผูกเรือ) + ตัวเลือก 3 คืน · ประเภทคน ADULT CHILD (นับที่) INFANT (ไม่นับ) · ราคากลาง ADULT ฿1,000 (บรรทัดทัวร์)
   *  ราคาเคบิน (L1.3 · paxTypeId null): S ฿27,900 · D ฿32,900 · E ไม่มีแถว (PRICE_MISSING) · INFANT ฿0 ทุกเคบิน · ค่าอุทยาน PER_PAX ฿1,800 เก็บแทน */
  const CABIN_PRICE: Record<string, number> = { S: 2_790_000, D: 3_290_000 };
  const mkProd = async (v: Ves | null, o: { status?: string } = {}): Promise<Prod> => {
    const t = v?.t ?? tA, u = v?.u ?? uA, id = rid("prd"), opt = rid("opt"), adult = rid("pt"), child = rid("pt"), infant = rid("pt"), park = rid("xp");
    await insertRow(pool, "TripProduct", { id, tenantId: t, unitId: u, slug: `l14b-${hex(5)}`, productType: "LIVEABOARD", sourceKind: "OWN", status: o.status ?? "DRAFT", title: JSON.stringify({ th: "ทริปเรือทดสอบ L1.4b", en: "QC L1.4b" }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, vesselId: v?.vessel ?? null, updatedAt: nowD() });
    await insertRow(pool, "TripOption", { id: opt, tenantId: t, unitId: u, productId: id, name: JSON.stringify({ th: "ห้องรวม" }), durationMin: null, nights: 3, sortOrder: 1, active: true, updatedAt: nowD() });
    for (const [pid, code, cc, so] of [[adult, "ADULT", true, 0], [child, "CHILD", true, 1], [infant, "INFANT", false, 2]] as const)
      await insertRow(pool, "TripPaxType", { id: pid, tenantId: t, unitId: u, productId: id, code, label: JSON.stringify({ th: code, en: code }), countsCapacity: cc, active: true, sortOrder: so, updatedAt: nowD() });
    const price = (paxTypeId: string | null, cabinTypeId: string | null, amountMinor: number) => insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: t, unitId: u, productId: id, optionId: null, paxTypeId, cabinTypeId, seasonId: null, departureId: null, currency: "THB", amountMinor, weekdayMask: null, priority: 0, updatedAt: nowD() });
    await price(adult, null, 100_000); await price(child, null, 80_000); await price(infant, null, 0);
    if (v) for (const [k, amt] of Object.entries(CABIN_PRICE)) { await price(null, v.types[k] ?? "", amt); await price(infant, v.types[k] ?? "", 0); }
    await insertRow(pool, "TripExtra", { id: park, tenantId: t, unitId: u, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: 180_000, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), active: true, updatedAt: nowD() });
    return { id, opt, t, u, adult, child, infant, park };
  };
  const setProdStatus = async (p: Prod, s: string) => pool.query(`UPDATE "TripProduct" SET status = $2 WHERE id = $1`, [p.id, s]); // STAND-IN(L1.4a1b): สินค้าผูกเรือเผยแพร่ไม่ได้จน L1.5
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

  // ── การจองด้วยบริการจริง + STAND-IN(L1.4a1b) แปลงรอบเป็นรอบเตียง ──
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
  type Assign = { holdId: string; cabins: string[]; extra?: boolean; status: "HELD" | "SOLD"; bookingId?: string };
  /**
   * STAND-IN(L1.4a1b): แปลงรอบนับที่นั่ง dep เป็นรอบเตียงของผัง v (ทุกเตียงของผัง · เตียงขายไม่ได้ = BLOCKED) · เตียงของ assign = HELD/SOLD ผูก holdId ·
   * SOLD ของการจอง ⇒ bookingItemId ตามบรรทัด SEAT เรียง (paxTypeCode, id) ตาม qty (เกิน ⇒ บรรทัดสุดท้าย) · TripHold.unitIds/qtyPublic = เตียงจริง · ตัวนับนับจากแถว
   * ใช้แทนตะกร้าแบบเตียงของ a1b เท่านั้น — ทางที่ข้อสอบตรวจ (คืน/ปล่อย/กวาด/ยกเลิก/รับเงิน) วิ่งด้วยโค้ดจริงหลังจุดนี้
   */
  const standIn = async (dep: string, v: Ves, assigns: Assign[], version?: string): Promise<void> => {
    const ver = version ?? v.v1.versionId;
    const ufv = DCORE?.unitsForVersion; if (typeof ufv !== "function") throw new AssertFail("deckplan-core ไม่มี unitsForVersion");
    const us = asArr((ufv as AnyFn)(await rowsOf(ver)));
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await c.query(`UPDATE "TripDeparture" SET "vesselId" = $2, "deckPlanVersionId" = $3 WHERE id = $1`, [dep, v.vessel, ver]);
      await c.query(`INSERT INTO "TripUnit" (id, "tenantId", "unitId", "departureId", "berthId", "cabinId", "sortKey", status, version, "updatedAt") SELECT x.id, d."tenantId", d."unitId", d.id, x.b, x.c, x.s, x.st, 0, now() FROM unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[]) AS x(id, b, c, s, st) JOIN "TripDeparture" d ON d.id = $1`,
        [dep, us.map((x) => String(x.id)), us.map((x) => String(x.berthId)), us.map((x) => String(x.cabinId)), us.map((x) => String(x.sortKey)), us.map((x) => String(x.status))]);
      for (const a of assigns) {
        const rows = (await c.query(`SELECT u.id FROM "TripUnit" u JOIN "VesselCabin" vc ON vc.id = u."cabinId" JOIN "VesselBerth" b ON b.id = u."berthId" WHERE u."departureId" = $1 AND vc.code = ANY($2::text[]) AND ($3 OR b."bedKind" <> 'EXTRA') ORDER BY u."sortKey", u.id`, [dep, a.cabins, a.extra === true])).rows.map((r) => String(r.id));
        if (!rows.length) throw new AssertFail(`STAND-IN: ไม่พบเตียงของ ${a.cabins.join(",")}`);
        const itemOf: (string | null)[] = rows.map(() => null);
        if (a.status === "SOLD" && a.bookingId) {
          const its = (await c.query(`SELECT i.id, i.qty FROM "TripBookingItem" i LEFT JOIN "TripPaxType" p ON p.id = i."paxTypeId" WHERE i."bookingId" = $1 AND i.active AND i.kind = 'SEAT' AND COALESCE(p."countsCapacity", true) ORDER BY p.code NULLS LAST, i.id`, [a.bookingId])).rows;
          let k = 0; for (const it of its) for (let j = 0; j < Number(it.qty) && k < rows.length; j++) itemOf[k++] = String(it.id);
          for (; k < rows.length; k++) itemOf[k] = its.length ? String(its[its.length - 1].id) : null;
        }
        await c.query(`UPDATE "TripUnit" AS u SET status = $2, "holdId" = $3, "bookingItemId" = x.i FROM unnest($1::text[], $4::text[]) AS x(uid, i) WHERE u.id = x.uid`, [rows, a.status, a.holdId, itemOf]);
        await c.query(`UPDATE "TripHold" SET "unitIds" = $2::text[], "qtyPublic" = $3, "qtyAllot" = 0 WHERE id = $1`, [a.holdId, rows, rows.length]);
      }
      await c.query(`UPDATE "TripDeparture" d SET capacity = x.cap, sold = x.s, held = x.h FROM (SELECT count(*) FILTER (WHERE status <> 'BLOCKED')::int AS cap, count(*) FILTER (WHERE status = 'SOLD')::int AS s, count(*) FILTER (WHERE status = 'HELD')::int AS h FROM "TripUnit" WHERE "departureId" = $1) x WHERE d.id = $1`, [dep]);
      await c.query("COMMIT");
    } catch (e) { await c.query("ROLLBACK").catch(() => undefined); throw e; } finally { c.release(); }
  };
  /** STAND-IN(L1.4a1b) การจองบนรอบเตียง: จองบนรอบนับที่นั่งด้วยบริการจริง → (จ่ายถ้าสั่ง) → แปลงรอบ */
  const berthBooking = async (v: Ves, p: Prod, date: string, o: { cabins: string[]; extra?: boolean; pay?: "PAY_LATER" | "PAY_NOW"; paid?: boolean; a?: number }): Promise<Bk> => {
    const dep = await mkSeatDep(p, date);
    const b = await book(p, dep, { a: o.a ?? 2, pay: o.pay });
    if (o.paid) V(await tsoft("recordTripPayment", SC({ now: at(MIN) }), { bookingId: b.id, amountSatang: b.payable, tender: "PROMPTPAY", idempotencyKey: `p${hex(6)}`, reference: `QCREF${hex(4)}` }), "recordTripPayment");
    await standIn(dep, v, [{ holdId: b.holdId, cabins: o.cabins, extra: o.extra, status: o.pay === "PAY_NOW" ? "HELD" : "SOLD", bookingId: b.id }]);
    return b;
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

  // ═══════════════ ตัวช่วยของรอบ a1c ═══════════════
  let VES: Ves | null = null; let PRD: Prod | null = null;
  const fx = async () => { needSetup(); if (!VES) VES = await mkVes("FX"); if (!PRD) PRD = await mkProd(VES); return { v: VES, p: PRD }; };
  let dateN = 0;
  const nextDate = () => `2027-05-${pad(10 + (dateN++ % 18), 2)}`;
  const vmFn = (): AnyFn => { const f = BM?.loadBerthMapVM; if (typeof f !== "function") throw new NotBuilt("liveaboard/berths.ts|berth-map.ts → loadBerthMapVM"); return f as AnyFn; };
  /** SN-1: loadBerthMapVM(ctx SellCtx ของพนักงาน, { unitId, departureId }, { canViewBookings? }) ⇒ {ok:true, value: VM} | {ok:false, code} (รับ VM ที่ระดับบนของผล ok ด้วย · OC-1) */
  const vm = async (ctx: Rec, depId: string, opts: Rec = { canViewBookings: true }, unitId = uA): Promise<Rec> => {
    let r: Rec; try { r = R(await vmFn()(ctx, { unitId, departureId: depId }, opts)); } catch (e) { if (e instanceof NotBuilt) throw e; return { ok: "THROW", e: errMsg(e) }; }
    ALL.push(["loadBerthMapVM", r]); return r;
  };
  const vmOk = async (depId: string, opts: Rec = { canViewBookings: true }): Promise<Rec> => { const r = await vm(SC(), depId, opts); if (r.ok !== true) throw new AssertFail(`loadBerthMapVM: ${fmt(r)}`); return asRec(r.value) ?? r; };
  const cabinsOf = (v: Rec): Rec[] => asArr(v.decks).flatMap((d) => asArr(d.cabins));
  const berthsOf = (v: Rec): Rec[] => cabinsOf(v).flatMap((c) => asArr(c.berths));
  const cabinByCode = (v: Rec, code: string): Rec => cabinsOf(v).find((c) => c.code === code) ?? {};
  /** รอบฟิกซ์เจอร์มาตรฐาน: D2 ขายแล้ว (การจอง STAND-IN · ผู้จองมีชื่อ/เบอร์) · D1 ถือ PAYMENT โดย oa · S1 ถือ SHOP_CONFIRM โดยพนักงานคนที่สอง · S2/บน ปิด (BLOCKED · แบบตรึง) */
  type F = { v: Ves; p: Prod; dep: string; bk: Bk; hD1: string; hS1: string; bookerName: string };
  let F0: F | null = null;
  const std = async (): Promise<F> => {
    if (F0) return F0;
    const { v, p } = await fx();
    const bk = await berthBooking(v, p, nextDate(), { cabins: ["D2"] });
    const hD1 = await holdOk(SC(), bk.dep, await ids(bk.dep, ["D1"]));
    const hS1 = await holdOk(SC({ actor: { kind: "STAFF", userId: U.st2 ?? "x" } }), bk.dep, await ids(bk.dep, ["S1"]), { purpose: "SHOP_CONFIRM" });
    const s2u = (await unitsOf(bk.dep)).find((u) => u.cab === "S2" && u.bc === "บน")?.id ?? "";
    await pool.query(`UPDATE "TripUnit" SET status = 'BLOCKED' WHERE id = $1`, [s2u]); await pool.query(`UPDATE "TripDeparture" SET capacity = capacity - 1 WHERE id = $1`, [bk.dep]);
    const bookerName = String(R(R((await bkRow(bk.id)).policySnapshot).booker).name ?? "");
    F0 = { v, p, dep: bk.dep, bk, hD1, hS1, bookerName }; await binv(bk.dep, "ฟิกซ์เจอร์"); return F0;
  };

  // ═══════════════ PC ตัวควบคุม ═══════════════
  section("PC", "ตัวควบคุม: ฐาน · ฟิกซ์เจอร์ (ขาย/ถือ/ปิด) ผ่านข้อคงที่ · ตัวนับคำสั่ง SQL ทำงาน");
  await st("PC-1", "ฟิกซ์เจอร์มาตรฐาน: D2 SOLD · D1 HELD (PAYMENT) · S1 HELD (SHOP_CONFIRM โดยพนักงานคนที่สอง) · S2/บน BLOCKED · ข้อคงที่ผ่าน · ชื่อผู้จองมีจริงใน snapshot (ใช้ตรวจการรั่ว)", async () => {
    const f = await std(); const us = await unitsOf(f.dep); const st = (c: string) => us.filter((u) => u.cab === c).map((u) => u.status);
    eq([st("D2"), st("D1"), st("S1"), st("S2")], [["SOLD", "SOLD"], ["HELD", "HELD"], ["HELD", "HELD"], ["FREE", "BLOCKED"]], "สถานะ"); ok(f.bookerName.length > 0, "ไม่มีชื่อผู้จอง");
  });
  await st("PC-2", "ตัวนับคำสั่ง SQL (ตัวควบคุมของ A-12): นับคำสั่งของ quoteTrips บรรทัดทัวร์ได้ > 0 และคงที่สองครั้ง", async () => {
    const { p } = await fx(); const s = await mkSeatDep(p, nextDate()); const ln = [lineOf(p, s, 2)];
    await tsoft("quoteTrips", SC(), { lines: ln }, {});
    const m = async () => { sqlLog.length = 0; logging = true; try { await tsoft("quoteTrips", SC(), { lines: ln }, {}); } finally { logging = false; } return sqlLog.length; };
    const a = await m(), b = await m(); ok(a > 0 && a === b, `นับ ${a} ${b}`);
  });
  groupLine("PC");

  // ═══════════════ A ตัวอ่านของจอ ═══════════════
  section("A", "loadBerthMapVM + berthAvailability: ครบตาม MJ-10 · สถานะตรงฐาน · เวลาหมด = ของ hold · heldBy/quoted · สิทธิ์ · งบคิวรี · ไม่เขียน");
  await st2("A-1", "header + summary: เรือ/ผังเวอร์ชัน/วัน/โซนเวลาหน่วย · summary ขาย 2 · ถือ 4 · ปิด 1 · ว่าง = จำนวนเตียง FREE ในฐาน · freeCabins = เคบินที่เหมาได้ตอนนี้ (ไม่นับเคบินที่มีเตียงหลักปิด S2)", async () => {
    const f = await std(); const v = await vmOk(f.dep); const us = await unitsOf(f.dep); const h = R(v.header), sm = R(v.summary);
    ok(JSON.stringify(h).includes(f.v.v1.versionId) && JSON.stringify(h).includes("Asia/Bangkok"), `header ${fmt(h)}`);
    const n = (s: string) => us.filter((u) => u.status === s).length;
    const freeCabins = [...new Set(us.map((u) => u.cab))].filter((c) => us.filter((u) => u.cab === c && u.kind !== "EXTRA").every((u) => u.status === "FREE")).length;
    eq([num(sm.sold), num(sm.held), num(sm.blocked), num(sm.free), num(sm.freeCabins)], [n("SOLD"), n("HELD"), n("BLOCKED"), n("FREE"), freeCabins], `summary ${fmt(sm)}`);
  });
  await st2("A-2", "ทุกเตียง (21 แถว) มีใน VM ครั้งเดียว · unitId code bedKind status ตรงแถว TripUnit/VesselBerth ในฐาน · เคบิน 10 ตัวมี cabinId code cabinTypeId bedType sellPerBerth layout nMain nExtra ตรงผัง", async () => {
    const f = await std(); const v = await vmOk(f.dep); const bs = berthsOf(v); const us = await unitsOf(f.dep);
    eq(sorted(bs.map((b) => String(b.unitId))), sorted(us.map((u) => u.id)), "ชุดเตียง");
    for (const u of us) { const b = bs.find((x) => x.unitId === u.id) ?? {}; eq([b.code, b.bedKind, b.status], [u.bc, u.kind, u.status], `เตียง ${u.cab}/${u.bc}`); }
    const rows = await q<Rec>(`SELECT c.id, c.code, c."cabinTypeId", c."bedType", c."sellPerBerth", c.layout, count(*) FILTER (WHERE b."bedKind" <> 'EXTRA')::int AS m, count(*) FILTER (WHERE b."bedKind" = 'EXTRA')::int AS x FROM "VesselCabin" c JOIN "VesselBerth" b ON b."cabinId" = c.id WHERE c."versionId" = $1 GROUP BY c.id`, [f.v.v1.versionId]);
    eq(cabinsOf(v).length, rows.length, "จำนวนเคบิน");
    for (const r of rows) { const c = cabinByCode(v, String(r.code)); eq([c.cabinId, c.cabinTypeId, c.bedType, c.sellPerBerth, c.layout, num(c.nMain), num(c.nExtra)], [r.id, r.cabinTypeId, r.bedType, r.sellPerBerth, r.layout, num(r.m), num(r.x)], `เคบิน ${String(r.code)}`); }
  });
  await st2("A-3", "hold ต่อเตียง: holdId · basketId (null สำหรับ placeHold) · bookingId · purpose · expiresAt = TripHold.expiresAt · extendable (SHOP_CONFIRM true · PAYMENT false) · holdUnitIds = TripHold.unitIds · ทุกเตียงของ hold ได้ hold เดียวกัน", async () => {
    const f = await std(); const v = await vmOk(f.dep);
    for (const [hid, cabc, ext] of [[f.hD1, "D1", false], [f.hS1, "S1", true]] as const) {
      const hr = await holdRow(hid); const bs = asArr(cabinByCode(v, cabc).berths);
      for (const b of bs) { const h = R(b.hold); eq([h.holdId, h.basketId ?? null, h.bookingId ?? null, h.purpose, new Date(String(h.expiresAt)).getTime(), h.extendable, sorted(strs(h.holdUnitIds))], [hid, null, null, hr.purpose, new Date(String(hr.expiresAt)).getTime(), ext, sorted(strs(hr.unitIds))], `${cabc} hold`); }
    }
    ok(asArr(cabinByCode(v, "D3").berths).every((b) => b.hold == null), "เตียงว่างมี hold");
  });
  await st2("A-4", "expiresAt = ของ hold หลังต่ออายุ (มติรอบ 3) · ตะกร้า SHOP_CONFIRM (ถ้ามีทาง a1b) เวลาของตะกร้า ≠ ของ hold ⇒ VM ใช้ของ hold", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const h = await holdOk(SC(), d, await ids(d, ["S3"]), { purpose: "SHOP_CONFIRM" });
    const e2 = String(V(await tsoft("extendHold", SC({ now: at(5 * HOUR) }), { holdId: h }), "ต่ออายุ").expiresAt);
    const b = asArr(cabinByCode(await vmOk(d), "S3").berths)[0] ?? {}; eq(new Date(String(R(b.hold).expiresAt)).getTime(), new Date(e2).getTime(), "หลังต่ออายุ");
    const bid = rid("bas"); await insertRow(pool, "SellBasket", { id: bid, tenantId: tA, channel: "COUNTER", status: "OPEN", expiresAt: at(15 * MIN), idempotencyKey: `qcb${hex(6)}`, requestHash: hex(16), unitIds: [uA], updatedAt: nowD() });
    await pool.query(`UPDATE "TripHold" SET "basketId" = $2 WHERE id = $1`, [h, bid]); // STAND-IN(L1.4a1b): hold ของตะกร้าที่เวลาตะกร้าสั้นกว่าเวลาของ hold
    const b2 = asArr(cabinByCode(await vmOk(d), "S3").berths)[0] ?? {}; eq([R(b2.hold).basketId, new Date(String(R(b2.hold).expiresAt)).getTime()], [bid, new Date(e2).getTime()], "ใช้เวลาของ hold ไม่ใช่ตะกร้า");
  });
  await st2("A-5", "heldBy (A1B-M2) = {userId, displayName} ของพนักงานที่ถือ (จาก audit trips.hold.place) — S1 = พนักงานคนที่สอง · D1 = เจ้าของร้าน · ไม่ใช่ชื่อลูกค้า", async () => {
    const f = await std(); const v = await vmOk(f.dep);
    const hb = (c: string) => R(R((asArr(cabinByCode(v, c).berths)[0] ?? {}).hold).heldBy);
    const name = async (id: string) => (await q<{ n: string }>(`SELECT name AS n FROM "User" WHERE id = $1`, [id]))[0]?.n;
    eq([hb("S1").userId, hb("S1").displayName, hb("D1").userId, hb("D1").displayName], [U.st2, await name(U.st2 ?? ""), U.oa, await name(U.oa ?? "")], "heldBy");
  });
  await st2("A-6", "quoted {pax, payableSatang} (A1B-M2): hold ของตะกร้า a1b (audit มี pax/payable) ⇒ VM คืนค่าเดียวกับ audit · hold จาก placeHold (ไม่มี pax ใน audit) ⇒ ไม่มี quoted · ก่อน a1b รวม: ตรวจเฉพาะส่วนหลัง", async () => {
    const f = await std(); const v = await vmOk(f.dep); ok(asArr(cabinByCode(v, "D1").berths).every((b) => R(b.hold).quoted == null), "placeHold มี quoted");
    if (!A1B) return;
    const { p } = await fx(); const d = await mkBerthDep(f.v, p, nextDate()); const cid = (await q<{ id: string }>(`SELECT id FROM "VesselCabin" WHERE "versionId" = $1 AND code = 'D3'`, [f.v.v1.versionId]))[0]?.id;
    const lines = [{ productKind: "TRIP", unitId: uA, productId: p.id, slotId: d, optionId: p.opt, pax: [{ paxTypeId: p.adult, qty: 2 }], wholeCabinIds: [cid], extras: [] }];
    const qv = V(await tsoft("quoteTrips", SC(), { lines }, {}), "quote"); const hv = V(await tsoft("holdTrips", SC(), { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `h${hex(6)}` }, {}), "holdTrips");
    const a = R((await q<Rec>(`SELECT after FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.hold.place' AND "targetId" = $2`, [tA, strs(hv.holdIds)[0]]))[0]?.after);
    const qd = R(R((asArr(cabinByCode(await vmOk(d), "D3").berths)[0] ?? {}).hold).quoted); eq([qd.pax, num(qd.payableSatang)], [a.pax, num(a.payableSatang)], "quoted = audit");
  });
  await st2("A-7", "การจองต่อเตียง: canViewBookings ⇒ booking {bookingId, code, status} ของเตียง SOLD (D2) · ไม่มีสิทธิ์ ⇒ ไม่มี booking/เลขจองในผล (ทั้ง VM) · hold ไม่มี bookingId รั่ว", async () => {
    const f = await std(); const code = String((await q<{ c: string }>(`SELECT code AS c FROM "TripBooking" WHERE id = $1`, [f.bk.id]))[0]?.c ?? "");
    const v1 = await vmOk(f.dep, { canViewBookings: true }); const bk = R((asArr(cabinByCode(v1, "D2").berths)[0] ?? {}).booking);
    eq([bk.bookingId, bk.code, bk.status], [f.bk.id, code, (await bkRow(f.bk.id)).status], "มีสิทธิ์");
    const v0 = await vmOk(f.dep, { canViewBookings: false }); const s = JSON.stringify(v0);
    ok(!s.includes(code) && asArr(cabinByCode(v0, "D2").berths).every((b) => b.booking == null), `ไม่มีสิทธิ์ยังเห็นเลขจอง`);
  });
  await st2("A-8", "ไม่มีข้อมูลบุคคลของลูกค้า: ชื่อ/เบอร์ผู้จองไม่อยู่ใน VM (มีสิทธิ์ดูการจองก็ตาม) · ไม่มี phone/email/passport ในคีย์ใด", async () => {
    const f = await std(); const s = JSON.stringify(await vmOk(f.dep, { canViewBookings: true }));
    const snapB = R(R((await bkRow(f.bk.id)).policySnapshot).booker); const phone = String(snapB.phone ?? "");
    ok(!s.includes(f.bookerName) && (!phone || !s.includes(phone)) && !/"(phone|email|passport|nationality|dob)"/i.test(s), "รั่วข้อมูลบุคคล");
  });
  await st2("A-9", "เหตุขายไม่ได้ต่อเคบิน: D3 ว่าง ⇒ canWhole true reason null · D1/S1 ถือ ⇒ canWhole false reason TAKEN|PARTLY_HELD · D2 ขาย ⇒ TAKEN · S2 เตียงหลักปิด ⇒ MAIN_BERTH_BLOCKED blockedBy PLAN|PINNED · ตัวควบคุมบวก: เปิด S2/บน คืนตรงฐาน ⇒ canWhole true", async () => {
    const f = await std(); const v = await vmOk(f.dep); const sale = (c: string) => R(cabinByCode(v, c).sale);
    eq([sale("D3").canWhole, sale("D3").reason ?? null], [true, null], "D3");
    for (const c of ["D1", "S1", "D2"]) ok(sale(c).canWhole === false && ["TAKEN", "PARTLY_HELD"].includes(String(sale(c).reason)), `${c} ${fmt(sale(c))}`);
    eq(sale("D2").reason, "TAKEN", "D2");
    ok(sale("S2").canWhole === false && sale("S2").reason === "MAIN_BERTH_BLOCKED" && ["PLAN", "PINNED"].includes(String(sale("S2").blockedBy)), `S2 ${fmt(sale("S2"))}`);
    const s2u = (await unitsOf(f.dep)).find((u) => u.cab === "S2" && u.bc === "บน")?.id ?? "";
    await pool.query(`UPDATE "TripUnit" SET status = 'FREE' WHERE id = $1`, [s2u]); await pool.query(`UPDATE "TripDeparture" SET capacity = capacity + 1 WHERE id = $1`, [f.dep]);
    try { eq(R(cabinByCode(await vmOk(f.dep), "S2").sale).canWhole, true, "ตัวควบคุม S2 เปิดคืน"); }
    finally { await pool.query(`UPDATE "TripUnit" SET status = 'BLOCKED' WHERE id = $1`, [s2u]); await pool.query(`UPDATE "TripDeparture" SET capacity = capacity - 1 WHERE id = $1`, [f.dep]); }
  });
  await st2("A-10", "เตียงปิดจากการตรึงจริง (เผยแพร่ v2 เพิ่มเตียงใน F1 ระหว่างถือ F1 + ตรึงรอบ ⇒ F1/x BLOCKED) ⇒ เตียง F1/x status BLOCKED · เคบิน F1 canWhole false (ถืออยู่) · ไม่ใช่ MAIN_BERTH_BLOCKED (เตียงเสริม)", async () => {
    needSetup(); const v = await mkVes("A10", { muts: [{ op: "add", cabin: "F1", code: "y", kind: "EXTRA" }] }); const p = await mkProd(v); const d = await mkBerthDep(v, p, nextDate());
    await holdOk(SC(), d, await ids(d, ["F1"])); const pv = okR(await preview(v2of(v)), "preview"); okR(await publishV(v2of(v), { pin: [d], token: String(pv.impactToken) }), "เผยแพร่+ตรึง");
    const vv = await vmOk(d); const c = cabinByCode(vv, "F1");
    eq([asArr(c.berths).find((b) => b.bedKind === "EXTRA")?.status, R(c.sale).canWhole, R(c.sale).reason === "MAIN_BERTH_BLOCKED"], ["BLOCKED", false, false], `F1 ${fmt(c.sale)}`);
  });
  await st2("A-11", "paxTypes ของสินค้า [{id, code, countsCapacity}] ครบตามฐาน (เรียงตาม sortOrder) · holdDurations {holdMinutes 15 · shopConfirmHours ตามค่าตั้ง 48}", async () => {
    const f = await std(); await setS(tA, "oa", [unitSet(uA, "trips.sell.shopConfirmHours", 48)]); const v = await vmOk(f.dep);
    const pts = await q<Rec>(`SELECT id, code, "countsCapacity" FROM "TripPaxType" WHERE "productId" = $1 AND active ORDER BY "sortOrder", id`, [f.p.id]);
    eq(asArr(v.paxTypes).map((x) => [x.id, x.code, x.countsCapacity]), pts.map((x) => [x.id, x.code, x.countsCapacity]), "paxTypes");
    eq([num(R(v.holdDurations).holdMinutes), num(R(v.holdDurations).shopConfirmHours)], [15, 48], "holdDurations");
  });
  await st2("A-12", "งบคิวรี (a1b-m7): VM ของเรือ 30 เคบิน (60 เตียง · มีถือ/ขาย) ≤ 10 คำสั่ง และเท่ากับเรือ 10 เคบิน (ไม่วนต่อเคบิน/เตียง)", async () => {
    const f = await std(); const big = await mkVes("A12", { spec: Array.from({ length: 30 }, (_, i) => cS(`S${pad(i + 1, 2)}`)) }); const pb = await mkProd(big); const db2 = await mkBerthDep(big, pb, nextDate());
    await holdOk(SC(), db2, await ids(db2, ["S01"])); await holdOk(SC(), db2, await ids(db2, ["S02"]), { purpose: "SHOP_CONFIRM" });
    await vmOk(f.dep); await vmOk(db2); // อุ่นแคช
    const m = async (d: string) => { sqlLog.length = 0; logging = true; try { await vmOk(d); } finally { logging = false; } return sqlLog.length; };
    const a = await m(f.dep), b = await m(db2); INFO.push(`A-12: คำสั่ง VM เรือเล็ก ${a} · เรือ 30 เคบิน ${b}`);
    ok(a <= 10 && b <= 10 && a === b, `คำสั่ง ${a} / ${b}`);
  });
  await st2("A-13", "แยกร้าน/หน่วย: ร้าน B ขอ VM ของรอบร้าน A ⇒ ok:false (NOT_FOUND) · หน่วย uA2 ⇒ ok:false · รอบไม่มีจริง ⇒ ok:false · รอบนับที่นั่ง ⇒ ok:false · ไม่มี id ของร้าน A ในผล", async () => {
    const f = await std(); const s = await mkSeatDep(f.p, nextDate());
    const rB = await vm(SC({ tenant: tB, unit: uB }), f.dep, {}, uB), rU = await vm(SC({ unit: uA2 }), f.dep, {}, uA2), rX = await vm(SC(), rid("nodep")), rS = await vm(SC(), s);
    for (const [n, r] of [["ร้าน B", rB], ["หน่วย uA2", rU], ["ไม่มีจริง", rX], ["รอบนับที่นั่ง", rS]] as const) ok(r.ok === false, `${n}: ${fmt(r)}`);
    ok(!JSON.stringify(rB).includes(f.dep.slice(-8)) || R(rB).code !== undefined, "รั่ว");
  });
  await st2("A-14", "ตัวอ่านไม่เขียนฐาน: ลายนิ้วมือ TripUnit/TripHold/TripDeparture/SellBasket/AuditLog ของร้านเท่าเดิมหลังเรียก VM 3 ครั้ง + berthAvailability", async () => {
    const f = await std();
    const fp = async () => JSON.stringify(await Promise.all(["TripUnit", "TripHold", "TripDeparture", "SellBasket", "AuditLog"].map(async (t) => (await q<{ h: string | null }>(`SELECT md5(string_agg(row_to_json(x)::text, '|' ORDER BY x.id)) AS h FROM "${t}" x WHERE x."tenantId" = $1`, [tA]))[0]?.h ?? "-")));
    const a = await fp(); for (let i = 0; i < 3; i++) await vmOk(f.dep); if (typeof BM?.berthAvailability === "function") await (BM.berthAvailability as AnyFn)(SC(), { departureId: f.dep });
    eq(await fp(), a, "ฐานเปลี่ยน");
  });
  await st2("A-15", "berthAvailability (รูปสาธารณะ): ต่อเตียง ว่าง/ไม่ว่าง + ประเภท + sellPerBerth ครบทุกเตียง · ไม่มี hold/booking/heldBy/holdId/bookingId/userId · สถานะไม่ว่างตรงฐาน", async () => {
    const f = await std(); const fn = BM?.berthAvailability; if (typeof fn !== "function") throw new AssertFail("ไม่มี berthAvailability");
    const r = R(await (fn as AnyFn)(SC(), { departureId: f.dep })); const val = asRec(r.value) ?? r; const s = JSON.stringify(val);
    ok(!/holdId|bookingId|heldBy|userId|"hold"|"booking"|basketId/.test(s), `รูปสาธารณะรั่ว ${s.slice(0, 200)}`);
    const us = await unitsOf(f.dep); for (const u of us) ok(s.includes(u.id) || s.includes(u.bc), `ไม่มีเตียง ${u.cab}/${u.bc}`);
  });
  await st2("A-16", "can {hold, release, extend, confirm, viewBookings}: action berths-actions.ts เป็น \"use server\" · ใช้ requireUnit + สิทธิ์ดูชุด VIEW · เลขจองผูก trips.booking.view · ไม่รับ now จากผู้ใช้ (ตรวจระดับโค้ด — action เรียกได้เฉพาะในคำขอของ Next)", () => {
    const f = ["src/lib/modules/trips/liveaboard/berths-actions.ts"].map((x) => (existsSync(join(ROOT, x)) ? readFileSync(join(ROOT, x), "utf8") : ""))[0] ?? "";
    ok(/^["']use server["']/m.test(f) && /requireUnit/.test(f) && /trips\.booking\.view/.test(f) && /trips\.departure\.view/.test(f) && !/\bnow\s*:/.test(f.replace(/\/\/.*$/gm, "")), "action ไม่ครบสัญญา");
  });
  await st2("A-17", "r1 heldBy + quoted ผ่านทางจริงของ a1b: พนักงานคนที่สองถือ D4 ด้วย holdTrips (ตะกร้า · SHOP_CONFIRM) ⇒ heldBy = พนักงานคนนั้น · quoted = audit (pax/payable) · basketId = ตะกร้า · expiresAt = ของ hold (48 ชม.) ไม่ใช่ของตะกร้า", async () => {
    if (!A1B) throw new AssertFail("ต้องมี a1b (resolveLineBerths)");
    const { v, p } = await fx(); await setS(tA, "oa", [unitSet(uA, "trips.sell.shopConfirmHours", 48)]); const d = await mkBerthDep(v, p, nextDate());
    const cid = (await q<{ id: string }>(`SELECT id FROM "VesselCabin" WHERE "versionId" = $1 AND code = 'D4'`, [v.v1.versionId]))[0]?.id;
    const ctx = SC({ actor: { kind: "STAFF", userId: U.st2 ?? "x" } });
    const lines = [{ productKind: "TRIP", unitId: uA, productId: p.id, slotId: d, optionId: p.opt, pax: [{ paxTypeId: p.adult, qty: 2 }], wholeCabinIds: [cid], extras: [] }];
    const qv = V(await tsoft("quoteTrips", ctx, { lines }, {}), "quote"); const hv = V(await tsoft("holdTrips", ctx, { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `h${hex(6)}`, holdPurpose: "SHOP_CONFIRM" }, {}), "holdTrips");
    const hid = strs(hv.holdIds)[0] ?? ""; const hr = await holdRow(hid);
    const a = R((await q<Rec>(`SELECT after FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.hold.place' AND "targetId" = $2`, [tA, hid]))[0]?.after);
    const h = R((asArr(cabinByCode(await vmOk(d), "D4").berths)[0] ?? {}).hold); const nm = (await q<{ n: string }>(`SELECT name AS n FROM "User" WHERE id = $1`, [U.st2]))[0]?.n;
    eq([R(h.heldBy).userId, R(h.heldBy).displayName, h.basketId, new Date(String(h.expiresAt)).getTime(), R(h.quoted).pax, num(R(h.quoted).payableSatang)], [U.st2, nm, hv.basketId, new Date(String(hr.expiresAt)).getTime(), a.pax, num(a.payableSatang)], "ทางจริง");
  });
  groupLine("A");

  // ═══════════════ E ปิดท้าย ═══════════════
  section("E", "ปิดท้าย: ไม่มี 40P01 · เครือข่าย · ผลไม่รั่ว · ลบร้านชั่วคราว");
  await st("E-1", "[net] ไม่มีการยิงเครือข่ายออก · ไม่มี 40P01 ในกลุ่ม X", () => { eq([NET, DEAD], [[], []], "กับดัก/40P01"); });
  await st("E-2", "ผลของบริการที่ชุดนี้เรียกไม่มีข้อความดิบของฐาน/ชื่อ constraint/tenantId", () => {
    const pats = [new RegExp(`${tA}|${tB}`), /violates|duplicate key|SQLSTATE|relation "/i, /[A-Za-z]_(key|fkey|check|pkey)\b/];
    const bad: string[] = []; for (const [n, r] of ALL) { const s = JSON.stringify(r); for (const re of pats) if (re.test(s)) { bad.push(`${n}:${re.source.slice(0, 16)}`); break; } }
    eq([...new Set(bad)].slice(0, 6), [], "รั่ว");
  });
  await st("E-3", "[db] ลบร้านชั่วคราว (ทางหนี GUC) ⇒ ไม่เหลือร้าน/Vessel*/TripUnit/TripDeparture/ผู้ใช้ของชุด", async () => {
    const tids = [...tenantIds]; await cleanupTenants(tids); await cleanupGlobal();
    eq(await n1(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]), 0, "ร้านค้าง");
    if (DBOK) for (const t of ["Vessel", "VesselBerth", "TripUnit", "TripDeparture", "TripHold", "TripBooking"]) eq(await n1(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]), 0, `${t} ค้าง`);
    eq(await n1(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]), 0, "ผู้ใช้ค้าง");
    tenantIds.length = 0;
  });
  groupLine("E");

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : 0;
} catch (e) {
  record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { if (tenantIds.length) await cleanupTenants(tenantIds); await cleanupGlobal(); } catch (e) { console.log(`  ⚠️ ลบร้านชั่วคราว: ${errMsg(e)}`); }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await qcPrisma.$disconnect().catch(() => undefined);
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
if (INFO.length) console.log(`\nข้อมูล:\n${INFO.map((x) => `  · ${x}`).join("\n")}`);
console.log(`\n===== QC TRIPS L1.4 a1c · ตัวอ่านของจอ =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
