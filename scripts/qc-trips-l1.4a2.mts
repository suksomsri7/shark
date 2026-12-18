// QC — TRIPS L1.4 รอบ a2 · ขายแยกเตียง + แชร์เคบิน + จับคู่เพศหลังสวิตช์ ⚖️ + migration TripUnit.shareSex/paxTypeId (เต็ม · ที่นั่ง · เงิน · ข้อมูลส่วนบุคคล)
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนมีโค้ด) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// ที่มา: ledger/trips-briefs/L1.4-current.md §4 (a2 ทั้งหมด) + มติผู้คุมรอบ 5–6 · reviews/L1.4-brief-review.md "รอบ a2" (A2-B1 B2 · M1–M4 · MINOR · ผู้รอล็อกจริง X9–X22)
// กลุ่ม: PC ตัวควบคุม (ตัวค้นเพศรั่ว · ตัวจับ log) · M migration · Z สวิตช์ · S กติกาแชร์ §4.4 · W รูปบรรทัดแยกเตียง · P ราคา/แฮช · E extraBerthPaxTypeId · D PDPA/รั่ว/CHECK · L ผังเรือ · H m-1 · X ผู้รอล็อกจริง · T แยกร้าน · N ทางทัวร์ · E ปิดท้าย
// ข้อคงที่ I-1…I-6 ด้วย binv() (I-6: เตียงที่ไม่ใช่ HELD/SOLD ไม่มี shareSex/paxTypeId · ตัวช่วยร่วมกับ a1a/a1b) · ค่าตั้งกติกาแชร์ตั้งระดับรอบต่อข้อ (ไม่รบกวนกัน)
// "ยังไม่สร้าง" (NOTBUILT): st2 แดงแบบยังไม่สร้างจนกว่ามีคอลัมน์ TripUnit.shareSex หรือ REASON_TH.SHARE_NOT_READY
// 🔴 D-7 สร้างตัวกระตุ้นชั่วคราวบน TripUnit (กรองเฉพาะร้านทดสอบ · ลบใน finally ของข้อ) เพื่อบังคับ CHECK 23514 ผ่านทางจริง · M-3 รัน down/up ในธุรกรรมเดียวแล้ว ROLLBACK
// OC-3 exportPassengerData ใช้ purpose PDPA_REQUEST (ชุดค่าเดิมของ passengers-core)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.4a2.mts
//
// ═══════════════ สัญญาที่ข้อสอบอ่าน (OC-n = ใบไม่ชัด ผู้เขียนข้อสอบเลือก) ═══════════════
// SN-1 บรรทัด BERTH (lineSchema/LINE) และ holdInput: unitIds เตียงหลัก + berthSex?: [{unitId (TripUnit.id), sex: "M"|"F"|"X"}] + confirmShare?: true + extraBerthPaxTypeId?: id
// SN-2 ค่าตั้ง: T31 trips.pax.cabinSharing (SAME_GENDER|ANY|SHOP_CONFIRM) + trips.pax.cabinShareBySex (bool · U_V_D) — ข้อสอบตั้งระดับ DEPARTURE
// SN-3 เหตุ: SLOT_CLOSED {SHARE_NOT_READY | SHARE_GENDER | SHARE_NEEDS_SHOP + details.why UNKNOWN_SEX|SHOP_CONFIRM|UNSPECIFIED} · VALIDATION {SEX_REQUIRED SEX_NOT_NEEDED SHARE_INFANT CABIN_WHOLE_ONLY EXTRA_PAX_INVALID}
// SN-4 audit trips.berth.share_confirmed after {departureId, cabinId, holdId, why} · ไม่มีค่าเพศ
// SN-5 loadBerthMapVM opts.canViewPassengers ⇒ berth.shareSex · cabin.share {mode, allowedSex, needsShop, why?, unknownSexOccupants, switchOn}
// OC-1 (มติผู้คุม 18 ธ.ค. 2569 · ORACLE-EDIT ผู้เขียนข้อสอบ): ผู้ขอเพศ X เป็นคนแรกของเคบินว่าง = ถือได้โดยไม่ต้อง confirmShare · คนถัดไป (M/F/X) ที่เข้าเคบินที่มีผู้อยู่ X ⇒ SHARE_NEEDS_SHOP why UNSPECIFIED จนส่ง confirmShare (S-14)
// OC-2 (มติผู้คุม 18 ธ.ค. 2569 · ORACLE-EDIT): เคบินมีคนแล้ว + ตะกร้าเหมา ⇒ BERTH_TAKEN เท่านั้น (ไม่รับ VALIDATION · S-10)
import { existsSync, readFileSync, readdirSync } from "node:fs";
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

const LABEL = "qc-trips-l1.4a2";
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
const rid = (p: string) => `l14c2${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-l14a2-";
const EMAIL_PREFIX = "trips-l14a2-";
const IDN_MARK = "QC-L14A2";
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
  const BERI = existsSync(join(ROOT, "src/lib/modules/trips/liveaboard/berths.ts")) ? await tryImport("@/lib/modules/trips/liveaboard/berths") : { mod: null, err: "ไม่มี liveaboard/berths.ts" };
  const PCI = await tryImport("@/lib/modules/trips/pricing-core"), PRI = await tryImport("@/lib/modules/trips/pricing"), BCI = await tryImport("@/lib/modules/trips/booking-core"), PUBI = await tryImport("@/lib/modules/trips/public-booking");
  const BER = BERI.mod, PCORE = PCI.mod, PRC = PRI.mod, PUBB = PUBI.mod;
  const holdReqShape = R(R(BCI.mod?.holdRequestSchema).shape);
  const VESI = await tryImport("@/lib/modules/trips/liveaboard/vessel"), BMI = existsSync(join(ROOT, "src/lib/modules/trips/liveaboard/berth-map.ts")) ? await tryImport("@/lib/modules/trips/liveaboard/berth-map") : { mod: null, err: "" };
  const VES2 = VESI.mod, BMAP = BMI.mod;
  const A2 = (await cols("TripUnit")).some((c) => c.column_name === "shareSex") || "SHARE_NOT_READY" in R(CAP?.REASON_TH);
  BUILT = A2;
  console.log(`  ℹ️ สถานะ a2: คอลัมน์ shareSex ${(await cols("TripUnit")).some((c) => c.column_name === "shareSex") ? "มี" : "ไม่มี"} · REASON_TH.SHARE_NOT_READY ${"SHARE_NOT_READY" in R(CAP?.REASON_TH) ? "มี" : "ไม่มี"} · ตาราง ${DBOK ? "มี" : "ไม่มี"}`);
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
  const holdsOfBasket = async (basketId: unknown) => q<Rec>(`SELECT id, status, purpose, "unitIds", "qtyPublic", "expiresAt", "bookingId", "departureId" FROM "TripHold" WHERE "basketId" = $1 ORDER BY id`, [String(basketId)]);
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

  // ═══════════════ ตัวช่วยของรอบ a2 ═══════════════
  const SEXRE = /berthSex|shareSex|"sex"\s*:/;
  type Sex = "M" | "F" | "X";
  const t31 = (dep: string, value: string) => setS(tA, "oa", [{ key: "trips.pax.cabinSharing", scope: "DEPARTURE", scopeId: dep, value }]);
  const sw = (dep: string, on: boolean) => setS(tA, "oa", [{ key: "trips.pax.cabinShareBySex", scope: "DEPARTURE", scopeId: dep, value: on }]);
  /** รอบเตียงพร้อมกติกาแชร์ (ตั้งค่าระดับรอบ ⇒ ข้อไม่รบกวนกัน) */
  const shareDep = async (mode: "SAME_GENDER" | "ANY" | "SHOP_CONFIRM", on = false, o: { v?: Ves; p?: Prod } = {}) => {
    const f = o.v && o.p ? { v: o.v, p: o.p } : await fx(); const d = await mkBerthDep(f.v, f.p, nextDate()); await t31(d, mode); await sw(d, on); return { ...f, d };
  };
  const berthOf = async (dep: string, cabin: string, bc: string) => (await unitsOf(dep)).find((u) => u.cab === cabin && u.bc === bc)?.id ?? "";
  const sexMap = (ids2: string[], s: Sex | Sex[]): Rec[] => ids2.map((unitId, i) => ({ unitId, sex: Array.isArray(s) ? s[i] : s }));
  /** placeHold แยกเตียง (SN-1 a2: holdInput.berthSex/confirmShare/extraBerthPaxTypeId) */
  const holdS = (dep: string, unitIds: string[], o: { sex?: Sex | Sex[]; confirm?: boolean; purpose?: string; ctx?: Rec; bookingId?: string } = {}) =>
    tsoft("placeHold", o.ctx ?? SC(), { departureId: dep, qty: unitIds.length, unitIds, idempotencyKey: key(), ...(o.sex ? { berthSex: sexMap(unitIds, o.sex) } : {}), ...(o.confirm ? { confirmShare: true } : {}), ...(o.purpose ? { purpose: o.purpose } : {}), ...(o.bookingId ? { bookingId: o.bookingId } : {}) });
  /** บรรทัด BERTH ของตะกร้า (unitIds เตียงหลัก · ไม่มี wholeCabinIds) */
  const sl = (p: Prod, dep: string, unitIds: string[], x: Pax = { a: 1 }, o: { sex?: Sex | Sex[]; confirm?: boolean } = {}): Rec => ({
    productKind: "TRIP", unitId: p.u, productId: p.id, slotId: dep, optionId: p.opt, pax: paxOf(p, x), unitIds, extras: [], ...(o.sex ? { berthSex: sexMap(unitIds, o.sex) } : {}), ...(o.confirm ? { confirmShare: true } : {}),
  });
  const sexOf = async (dep: string) => Object.fromEntries((await q<Rec>(`SELECT id, "shareSex" FROM "TripUnit" WHERE "departureId" = $1`, [dep])).map((r) => [String(r.id), r.shareSex ?? null]));
  const unitCols = async (id: string) => (await q<Rec>(`SELECT status, "shareSex", "paxTypeId" FROM "TripUnit" WHERE id = $1`, [id]))[0] ?? {};
  const shareAudits = async (dep: string) => q<Rec>(`SELECT after FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.berth.share_confirmed' AND after->>'departureId' = $2`, [tA, dep]);
  /** เพศรั่ว: ค้นทุกคอลัมน์ข้อความ/JSON ของตารางนอก TripUnit ในร้านทดสอบ (AuditLog OpsEvent OutboxEvent SellBasket TripHold TripBooking) */
  const LEAK_TABLES = ["AuditLog", "OutboxEvent", "SellBasket", "TripHold", "TripBooking", "TripBookingItem"];
  const leaks = async (): Promise<string[]> => {
    const out: string[] = [];
    for (const t of LEAK_TABLES) { if (!(await tableExists(t))) continue; const rows = await q<{ j: string }>(`SELECT row_to_json(x)::text AS j FROM "${t}" x WHERE x."tenantId" = $1`, [tA]); for (const r of rows) if (SEXRE.test(r.j)) { out.push(`${t}: ${r.j.slice(0, 120)}`); break; } }
    if (await tableExists("OpsEvent")) { const rows = await q<{ j: string }>(`SELECT row_to_json(x)::text AS j FROM "OpsEvent" x WHERE x."createdAt" > now() - interval '3 hours'`); for (const r of rows) if (SEXRE.test(r.j) || /Failing row contains \(/.test(r.j)) { out.push(`OpsEvent: ${r.j.slice(0, 120)}`); break; } }
    return out;
  };
  /** จับข้อความ console ระหว่างเรียก (ตรวจ log ของเซิร์ฟเวอร์ไม่มี "Failing row contains (…)" / ค่าเพศ) */
  const captureLogs = async <T,>(f: () => Promise<T>): Promise<{ r: T; logs: string }> => {
    const keep = { e: console.error, w: console.warn, l: console.log }; const buf: string[] = [];
    const grab = (...a: unknown[]) => { buf.push(a.map((x) => (x instanceof Error ? `${x.message} ${x.stack ?? ""}` : typeof x === "string" ? x : fmt(x))).join(" ")); };
    console.error = grab; console.warn = grab;
    try { return { r: await f(), logs: buf.join("\n") }; } finally { console.error = keep.e; console.warn = keep.w; console.log = keep.l; }
  };
  const tourSqlPins: Record<string, number> = { placeHold: 17, convertHold: 7, moveSold: 17, releaseHold: 15, returnSold: 11, extendHold: 11, holdTrips: 43, bookTripsNow: 84 }; // วัดบน 9efa13a4e (ก่อน a2 · หลัง a1b)

  // ═══════════════ PC ตัวควบคุม ═══════════════
  section("PC", "ตัวควบคุม: facade · สองการเชื่อมต่อ · ตัวค้นเพศรั่วเจอเมื่อฝังเอง · ตัวจับ log ทำงาน · ข้อคงที่ฟิกซ์เจอร์");
  await st("PC-1", "facade/โมดูลมีครบ (placeHold holdTrips confirmTrips bookTripsNow releaseHold runExpireHolds executeTripRefund cancelTripBooking cancelDeparture runPdpaPurge recordPdpaRequest resolvePdpaRequest acceptLatePayment · vessel.vtx · deckplan publish/retire/repoint)", () => {
    needSetup();
    const miss = ["placeHold", "holdTrips", "confirmTrips", "bookTripsNow", "releaseHold", "runExpireHolds", "executeTripRefund", "cancelTripBooking", "cancelDeparture", "runPdpaPurge", "recordPdpaRequest", "resolvePdpaRequest", "acceptLatePayment", "quoteTrips"].filter((n) => typeof TR?.[n] !== "function");
    if (typeof VES2?.vtx !== "function") miss.push("vessel.vtx");
    for (const n of ["publishVersion", "retireVersion", "repointDepartures", "previewImpact"]) if (typeof DPL?.[n] !== "function") miss.push(`deckplan.${n}`);
    eq(miss, [], "ขาด");
  });
  await st("PC-2", "ตัวค้นเพศรั่ว (ตัวควบคุมบวก): ฝัง {berthSex:[{sex:'F'}]} ใน AuditLog ของร้านทดสอบ ⇒ leaks() เจอ · ลบแล้วไม่เจอ", async () => {
    needSetup(); const id = rid("al");
    await insertRow(pool, "AuditLog", { id, tenantId: tA, unitId: uA, actorType: "SYSTEM", action: "qc.l14a2.probe", targetType: "X", targetId: id, after: { berthSex: [{ unitId: "u", sex: "F" }] }, createdAt: nowD() });
    const a = await leaks(); await pool.query(`DELETE FROM "AuditLog" WHERE id = $1`, [id]); const b = await leaks();
    ok(a.some((x) => x.startsWith("AuditLog")) && !b.some((x) => x.includes("qc.l14a2.probe")), `ตัวค้น ${fmt([a, b])}`);
  });
  await st("PC-3", "ตัวจับ log (ตัวควบคุมบวก): console.error ข้อความ 'Failing row contains (x)' ระหว่าง captureLogs ⇒ ถูกจับ", async () => {
    const { logs } = await captureLogs(async () => { console.error("probe Failing row contains (x, F)"); return 1; }); ok(/Failing row contains/.test(logs), "ไม่จับ");
  });
  await st("PC-4", "สองการเชื่อมต่อจริง (ผู้รอ 1 · wait_event_type Lock)", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const b = await lockDep(d); const o = await newClient();
    try { await o.query("BEGIN"); let done = false; const pr = o.query(`SELECT id FROM "TripDeparture" WHERE id = $1 FOR UPDATE`, [d]).then(() => { done = true; }); ok((await waitBlocked(await pidOf(b), 1)) === 1 && !done, "ไม่รอ"); await release(b); await pr; await o.query("ROLLBACK"); }
    finally { await release(b); await o.end().catch(() => undefined); }
  });
  groupLine("PC");

  // ═══════════════ M migration ═══════════════
  section("M", "migration: คอลัมน์ shareSex paxTypeId · CHECK สองตัว · ลง/ถอย/ลงซ้ำ (ในธุรกรรมที่ย้อน)");
  const MIG = (() => { try { const dir = join(ROOT, "prisma/migrations"); const f = readdirSync(dir).filter((x) => /_liveaboard_l14a2$/.test(x)).sort().pop(); return f ? readFileSync(join(dir, f, "migration.sql"), "utf8") : ""; } catch { return ""; } })();
  await st2("M-1", "คอลัมน์ TripUnit.shareSex · paxTypeId (text · NULL ได้) + CHECK TripUnit_shareSex_check (M F X) + TripUnit_share_state_check (มีค่าได้เฉพาะ HELD/SOLD) มีในฐาน · ไฟล์ migration *_liveaboard_l14a2 มี", async () => {
    needDb(); const cs = await q<Rec>(`SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'TripUnit' AND column_name IN ('shareSex', 'paxTypeId') ORDER BY column_name`);
    eq(cs.map((c) => [c.column_name, c.data_type, c.is_nullable]), [["paxTypeId", "text", "YES"], ["shareSex", "text", "YES"]], "คอลัมน์");
    const a = await conDef("TripUnit", "TripUnit_shareSex_check"), b = await conDef("TripUnit", "TripUnit_share_state_check");
    ok(a && /'M'/.test(a) && /'F'/.test(a) && /'X'/.test(a) && b && /HELD/.test(b) && /SOLD/.test(b), `CHECK ${fmt([a, b])}`); ok(MIG.length > 0, "ไม่มีไฟล์ migration");
  });
  await st2("M-2", "CHECK บังคับจริง: เตียง FREE ตั้ง shareSex ⇒ 23514 · ตั้ง paxTypeId ⇒ 23514 · เตียง HELD ตั้ง 'Q' ⇒ 23514 · HELD ตั้ง 'F' ⇒ ได้ (คืนค่าแล้ว) · BLOCKED ตั้ง paxTypeId ⇒ 23514", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const free = (await unitsOf(d))[0]?.id ?? "";
    const codeOf = async (sql: string, params: unknown[]) => { const c = await pool.connect(); try { await c.query("BEGIN"); await c.query(sql, params); return "OK"; } catch (e) { return pgCode(e); } finally { await c.query("ROLLBACK").catch(() => undefined); c.release(); } };
    eq([await codeOf(`UPDATE "TripUnit" SET "shareSex" = 'F' WHERE id = $1`, [free]), await codeOf(`UPDATE "TripUnit" SET "paxTypeId" = 'pt' WHERE id = $1`, [free]),
      await codeOf(`UPDATE "TripUnit" SET status = 'HELD', "holdId" = 'h', "shareSex" = 'Q' WHERE id = $1`, [free]), await codeOf(`UPDATE "TripUnit" SET status = 'HELD', "holdId" = 'h', "shareSex" = 'F' WHERE id = $1`, [free]),
      await codeOf(`UPDATE "TripUnit" SET status = 'BLOCKED', "paxTypeId" = 'pt' WHERE id = $1`, [free])], ["23514", "23514", "23514", "OK", "23514"], "CHECK");
  });
  await st2("M-3", "ลง/ถอย/ลงซ้ำ (ธุรกรรมเดียว · ROLLBACK ท้าย): down ตามใบ §4.1 ⇒ คอลัมน์/CHECK หาย · ใช้ไฟล์ migration ซ้ำ ⇒ คอลัมน์/CHECK กลับครบ · ไม่มีข้อผิด · ฐานหลังย้อนเหมือนเดิม", async () => {
    needDb(); if (!MIG) throw new AssertFail("ไม่มีไฟล์ migration");
    const c = await pool.connect(); let res: string[] = [];
    try {
      await c.query("BEGIN"); await c.query("SET LOCAL lock_timeout = '10s'");
      const has = async () => Number((await c.query(`SELECT count(*)::int AS n FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'TripUnit' AND column_name IN ('shareSex', 'paxTypeId')`)).rows[0]?.n);
      const chk = async () => Number((await c.query(`SELECT count(*)::int AS n FROM pg_constraint WHERE conname IN ('TripUnit_shareSex_check', 'TripUnit_share_state_check')`)).rows[0]?.n);
      res.push(`${await has()}/${await chk()}`);
      await c.query(`ALTER TABLE "TripUnit" DROP CONSTRAINT "TripUnit_share_state_check", DROP CONSTRAINT "TripUnit_shareSex_check", DROP COLUMN "paxTypeId", DROP COLUMN "shareSex"`);
      res.push(`${await has()}/${await chk()}`);
      await c.query(MIG); res.push(`${await has()}/${await chk()}`);
    } catch (e) { res.push(`ERR ${pgCode(e)} ${errMsg(e).slice(0, 80)}`); } finally { await c.query("ROLLBACK").catch(() => undefined); c.release(); }
    eq(res, ["2/2", "0/0", "2/2"], "ลง/ถอย/ลงซ้ำ");
  });
  await st2("M-4", "ค่าเริ่ม: แถวเตียงที่สร้างใหม่ (createDeparture ผ่านบริการ L1.3) shareSex/paxTypeId = NULL ทุกแถว · ถือเหมาเคบิน (WHOLE) ไม่เก็บเพศ", async () => {
    needSetup(); const v = await mkVes("M4"); const p = await mkProd(v); const res = rid("res");
    await insertRow(pool, "TripResource", { id: res, tenantId: tA, unitId: uA, kind: "BOAT", name: "QC BOAT", active: true, updatedAt: nowD() }); await pool.query(`UPDATE "Vessel" SET "resourceId" = $2 WHERE id = $1`, [v.vessel, res]);
    const r = await tsoft("createDeparture", OA(), { unitId: uA, productId: p.id, optionId: p.opt, localDate: nextDate(), departTimeMin: 480 + (hmSeq++ % 600) }, { now: NOW });
    const d = String(okR(r, "createDeparture").id);
    eq(await n1(`SELECT count(*)::int AS n FROM "TripUnit" WHERE "departureId" = $1 AND ("shareSex" IS NOT NULL OR "paxTypeId" IS NOT NULL)`, [d]), 0, "ค่าเริ่ม NULL");
    await holdOk(SC(), d, await ids(d, ["S1"])); eq(Object.values(await sexOf(d)).filter((x) => x !== null), [], "เหมาไม่เก็บเพศ"); await binv(d);
  });
  groupLine("M");

  // ═══════════════ Z สวิตช์ ═══════════════
  section("Z", "สวิตช์ trips.pax.cabinShareBySex: ค่าเริ่ม false ทุกแม่แบบ · ตั้งได้ระดับ หน่วย/เรือ/รอบ");
  await st2("Z-1", "ค่าเริ่มของคีย์ trips.pax.cabinShareBySex = false ทุกแม่แบบ (DIVE_SHOP DAY_TOUR LIVEABOARD ATTRACTION) · T31 ค่าเริ่ม SAME_GENDER · หน่วยใหม่อ่านได้ false", async () => {
    const gd = SETI.mod?.getDef, dfor = SETI.mod?.defaultFor; if (typeof gd !== "function" || typeof dfor !== "function") throw new AssertFail("ไม่มี getDef/defaultFor");
    const def = (gd as AnyFn)("trips.pax.cabinShareBySex"); if (!def) throw new AssertFail("ไม่มีคีย์");
    eq(["DIVE_SHOP", "DAY_TOUR", "LIVEABOARD", "ATTRACTION"].map((t) => (dfor as AnyFn)(def, t)), [false, false, false, false], "ค่าเริ่ม");
    const r = R(await (SETI.mod?.resolveSettings as AnyFn)({ tenantId: tA }, ["trips.pax.cabinShareBySex", "trips.pax.cabinSharing"], { unitId: uA }, NOW));
    eq([R(r["trips.pax.cabinShareBySex"]).value, R(r["trips.pax.cabinSharing"]).value], [false, "SAME_GENDER"], "หน่วย");
  });
  await st2("Z-2", "ชั้นค่าตั้ง U_V_D: ตั้งที่ UNIT/VESSEL/DEPARTURE ได้ · PRODUCT ⇒ SCOPE_NOT_ALLOWED", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    for (const [scope, scopeId] of [["UNIT", uA], ["VESSEL", v.vessel], ["DEPARTURE", d]] as const) await setS(tA, "oa", [{ key: "trips.pax.cabinShareBySex", scope, scopeId, value: false }]);
    let msg = ""; try { await setS(tA, "oa", [{ key: "trips.pax.cabinShareBySex", scope: "PRODUCT", scopeId: p.id, value: true }]); } catch (e) { msg = errMsg(e); }
    ok(/SCOPE_NOT_ALLOWED/.test(msg), `PRODUCT ${msg}`);
  });
  await st2("Z-3", "ชั้นค่าตั้งมีผลจริง: สวิตช์เปิดระดับเรือ (รอบไม่ตั้ง) + T31 SAME_GENDER ระดับรอบ ⇒ คนแรกไม่ส่งเพศ = SEX_REQUIRED (สวิตช์จากเรือ) · ปิดระดับรอบทับ ⇒ SHARE_NOT_READY", async () => {
    const { v } = await mkVes("Z3").then(async (w) => ({ v: w })); const p = await mkProd(v); const d = await mkBerthDep(v, p, nextDate()); await t31(d, "SAME_GENDER");
    await setS(tA, "oa", [{ key: "trips.pax.cabinShareBySex", scope: "VESSEL", scopeId: v.vessel, value: true }]);
    failR(await holdS(d, [await berthOf(d, "S1", "ล่าง")]), "VALIDATION", "จากเรือ", "SEX_REQUIRED");
    await sw(d, false); failR(await holdS(d, [await berthOf(d, "S1", "ล่าง")], { sex: "F" }), "SLOT_CLOSED", "รอบทับ", "SHARE_NOT_READY");
  });
  await st2("Z-4", "ค่าผิดชนิด (สตริง \"yes\") ⇒ setSettings ปฏิเสธ · ค่าตั้งเดิมคงอยู่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); let msg = "";
    await sw(d, true); // ตัวควบคุมบวก: ค่าชนิดถูกตั้งได้ (คีย์มีจริง)
    try { await setS(tA, "oa", [{ key: "trips.pax.cabinShareBySex", scope: "DEPARTURE", scopeId: d, value: "yes" }]); } catch (e) { msg = errMsg(e); } ok(msg.length > 0 && !/UNKNOWN_KEY|ไม่รู้จัก/.test(msg), `รับค่าผิดชนิด ${msg}`);
  });
  groupLine("Z");

  // ═══════════════ S กติกาแชร์ (ตาราง §4.4) ═══════════════
  section("S", "กติกาแชร์ใต้ 1c: T31 × สวิตช์ × (คนแรก · เพศเดียว · ต่างเพศ · X · ไม่ทราบ) × ทางเข้า (placeHold · ตะกร้า · REHOLD)");
  await st2("S-1", "SAME_GENDER + สวิตช์ปิด (ค่าเริ่ม) เคบินว่าง: placeHold ครึ่ง S1 ⇒ SLOT_CLOSED SHARE_NOT_READY · ตะกร้าบรรทัด BERTH ⇒ SHARE_NOT_READY · ไม่มีการเขียน · เหมาเคบิน S1 ยังได้ (ตัวควบคุม)", async () => {
    const { p, d } = await shareDep("SAME_GENDER", false); const s0 = await snap([d]); const lo = await berthOf(d, "S1", "ล่าง");
    failR(await holdS(d, [lo]), "SLOT_CLOSED", "placeHold", "SHARE_NOT_READY");
    failR((await holdB(SC(), [sl(p, d, [lo])], { q: { quoteId: "0".repeat(64), expiresAt: at(15 * MIN).toISOString() } })).r, "SLOT_CLOSED", "ตะกร้า", "SHARE_NOT_READY");
    await sameSnap(s0, [d], "ปิด"); await holdOk(SC(), d, await ids(d, ["S1"])); await binv(d);
  });
  await st2("S-2", "ANY: ครึ่ง S1 ⇒ ok ไม่เก็บเพศ · ส่ง berthSex ⇒ VALIDATION SEX_NOT_NEEDED · อีกครึ่ง (คนแปลกหน้า) ⇒ ok แชร์ · shareSex NULL ทุกแถว · ข้อคงที่", async () => {
    const { d } = await shareDep("ANY"); const lo = await berthOf(d, "S1", "ล่าง"), up = await berthOf(d, "S1", "บน");
    failR(await holdS(d, [lo], { sex: "F" }), "VALIDATION", "ส่งเพศ", "SEX_NOT_NEEDED");
    okR(await holdS(d, [lo]), "ครึ่งแรก"); okR(await holdS(d, [up]), "ครึ่งสอง (แชร์)");
    eq([(await unitCols(lo)).shareSex, (await unitCols(up)).shareSex], [null, null], "ไม่เก็บเพศ"); await binv(d);
  });
  await st2("S-3", "SHOP_CONFIRM: คนแรกไม่ต้องยืนยัน ⇒ ok · คนที่สองไม่ส่ง confirmShare ⇒ SHARE_NEEDS_SHOP why SHOP_CONFIRM · ส่ง ⇒ ok + audit trips.berth.share_confirmed why SHOP_CONFIRM (มี departureId cabinId holdId · ไม่มีค่าเพศ)", async () => {
    const { d } = await shareDep("SHOP_CONFIRM"); const lo = await berthOf(d, "S2", "ล่าง"), up = await berthOf(d, "S2", "บน");
    okR(await holdS(d, [lo]), "คนแรก");
    const r = failR(await holdS(d, [up]), "SLOT_CLOSED", "ไม่ยืนยัน", "SHARE_NEEDS_SHOP"); eq(R(r.details).why, "SHOP_CONFIRM", "why");
    const h = String(V(await holdS(d, [up], { confirm: true }), "ยืนยัน").holdId);
    const a = (await shareAudits(d)).map((x) => R(x.after)); ok(a.length === 1 && a[0]?.why === "SHOP_CONFIRM" && a[0]?.holdId === h && typeof a[0]?.cabinId === "string" && !SEXRE.test(JSON.stringify(a)), `audit ${fmt(a)}`); await binv(d);
  });
  await st2("S-4", "SAME_GENDER + สวิตช์เปิด: คนแรกไม่ส่งเพศ ⇒ VALIDATION SEX_REQUIRED · คนแรก F ⇒ ok shareSex F · คนที่สอง M ⇒ SHARE_GENDER · คนที่สอง F ⇒ ok shareSex F · ข้อคงที่", async () => {
    const { d } = await shareDep("SAME_GENDER", true); const lo = await berthOf(d, "S3", "ล่าง"), up = await berthOf(d, "S3", "บน");
    failR(await holdS(d, [lo]), "VALIDATION", "คนแรกไม่ส่งเพศ", "SEX_REQUIRED");
    okR(await holdS(d, [lo], { sex: "F" }), "คนแรก F"); failR(await holdS(d, [up], { sex: "M" }), "SLOT_CLOSED", "ต่างเพศ", "SHARE_GENDER");
    okR(await holdS(d, [up], { sex: "F" }), "เพศเดียว"); eq([(await unitCols(lo)).shareSex, (await unitCols(up)).shareSex], ["F", "F"], "shareSex"); await binv(d);
  });
  await st2("S-5", "X (ไม่ระบุ): ผู้อยู่ F + ผู้ขอ X ⇒ SHARE_NEEDS_SHOP why UNSPECIFIED · ยืนยัน ⇒ ok shareSex X · ห้องที่มีผู้อยู่ X + ผู้ขอ F ⇒ SHARE_NEEDS_SHOP UNSPECIFIED · audit why UNSPECIFIED ไม่มีค่าเพศ", async () => {
    const { d } = await shareDep("SAME_GENDER", true);
    okR(await holdS(d, [await berthOf(d, "S4", "ล่าง")], { sex: "F" }), "F");
    const r = failR(await holdS(d, [await berthOf(d, "S4", "บน")], { sex: "X" }), "SLOT_CLOSED", "X ไม่ยืนยัน", "SHARE_NEEDS_SHOP"); eq(R(r.details).why, "UNSPECIFIED", "why");
    okR(await holdS(d, [await berthOf(d, "S4", "บน")], { sex: "X", confirm: true }), "X ยืนยัน"); eq((await unitCols(await berthOf(d, "S4", "บน"))).shareSex, "X", "X");
    okR(await holdS(d, [await berthOf(d, "S5", "ล่าง")], { sex: "X", confirm: true }), "X คนแรก");
    eq(R(failR(await holdS(d, [await berthOf(d, "S5", "บน")], { sex: "F" }), "SLOT_CLOSED", "ห้องมี X", "SHARE_NEEDS_SHOP").details).why, "UNSPECIFIED", "why");
    ok((await shareAudits(d)).some((x) => R(x.after).why === "UNSPECIFIED") && !SEXRE.test(JSON.stringify(await shareAudits(d))), "audit"); await binv(d);
  });
  await st2("S-6", "เพศไม่ทราบ (MINOR มติรอบ 6): T31 ANY → ขายแยกครึ่ง S1 → เปลี่ยน T31 เป็น SAME_GENDER (สวิตช์ปิด) → อีกครึ่ง ⇒ SHARE_NEEDS_SHOP why UNKNOWN_SEX · confirmShare ⇒ ok · audit why UNKNOWN_SEX · ไม่เก็บเพศ", async () => {
    const { d } = await shareDep("ANY"); okR(await holdS(d, [await berthOf(d, "S1", "ล่าง")]), "ขายแยกตอน ANY"); await t31(d, "SAME_GENDER");
    eq(R(failR(await holdS(d, [await berthOf(d, "S1", "บน")]), "SLOT_CLOSED", "เพศไม่ทราบ", "SHARE_NEEDS_SHOP").details).why, "UNKNOWN_SEX", "why");
    okR(await holdS(d, [await berthOf(d, "S1", "บน")], { confirm: true }), "ยืนยัน");
    eq([(await shareAudits(d)).map((x) => R(x.after).why), (await unitCols(await berthOf(d, "S1", "บน"))).shareSex], [["UNKNOWN_SEX"], null], "audit/เพศ"); await binv(d);
  });
  await st2("S-7", "สวิตช์เปิด + ผู้อยู่เพศไม่ทราบ (ANY → เปิดสวิตช์ SAME_GENDER) + ผู้ขอส่ง F ⇒ SHARE_NEEDS_SHOP UNKNOWN_SEX · confirmShare ⇒ ok shareSex F", async () => {
    const { d } = await shareDep("ANY"); okR(await holdS(d, [await berthOf(d, "S2", "ล่าง")]), "ตอน ANY"); await t31(d, "SAME_GENDER"); await sw(d, true);
    eq(R(failR(await holdS(d, [await berthOf(d, "S2", "บน")], { sex: "F" }), "SLOT_CLOSED", "ไม่ทราบ", "SHARE_NEEDS_SHOP").details).why, "UNKNOWN_SEX", "why");
    okR(await holdS(d, [await berthOf(d, "S2", "บน")], { sex: "F", confirm: true }), "ยืนยัน"); eq((await unitCols(await berthOf(d, "S2", "บน"))).shareSex, "F", "เพศ"); await binv(d);
  });
  await st2("S-8", "ครอบครัวต่างเพศในบรรทัดแยกเตียงเดียว (S3 สองเตียง F+M · สวิตช์เปิด · ไม่ใช่เหมา) ⇒ SHARE_GENDER (OQ-A5) · เพศเดียวกันสองเตียง ⇒ ok · ข้อคงที่", async () => {
    const { p, d } = await shareDep("SAME_GENDER", true); const s3 = await ids(d, ["S3"]), s4 = await ids(d, ["S4"]);
    const rf = await holdB(SC(), [sl(p, d, s3, { a: 2 }, { sex: ["F", "M"] })]); failR(rf.r, "SLOT_CLOSED", "ครอบครัวต่างเพศ", "SHARE_GENDER");
    okR((await holdB(SC(), [sl(p, d, s4, { a: 2 }, { sex: ["M", "M"] })])).r, "เพศเดียว"); await binv(d);
  });
  await st2("S-9", "ทารกในบรรทัดแยกเตียง (ผู้ใหญ่ 1 + ทารก 1 · ANY) ⇒ VALIDATION SHARE_INFANT (quoteTrips + holdTrips) · เหมาเคบินกับทารก ⇒ ok (ตัวควบคุม)", async () => {
    const { p, d } = await shareDep("ANY"); const ln = sl(p, d, [await berthOf(d, "S5", "ล่าง")], { a: 1, i: 1 });
    failR(await qt(SC(), [ln]), "VALIDATION", "ใบเสนอ", "SHARE_INFANT"); failR((await holdB(SC(), [ln], { q: { quoteId: "0".repeat(64), expiresAt: at(15 * MIN).toISOString() } })).r, "VALIDATION", "ถือ", "SHARE_INFANT");
    okR(await qt(SC(), [bl(p, d, [await cab(d, "S5")], { a: 2, i: 1 })]), "เหมาเคบินกับทารก");
  });
  // ORACLE-EDIT 18 ธ.ค. 2569 (มติผู้คุม OC-2): ตะกร้าเหมาเคบินที่มีคนแล้ว ⇒ BERTH_TAKEN เท่านั้น (เดิมรับ BERTH_TAKEN|VALIDATION) · ไม่มีการเขียน
  await st2("S-10", "เคบินมีคนแล้วขายเหมาไม่ได้ (OC-2): ANY ถือครึ่ง S4 → ตะกร้าเหมา S4 ⇒ BERTH_TAKEN (เท่านั้น) · ไม่มีการเขียน · placeHold เหมา S4 ⇒ BERTH_TAKEN · ข้อคงที่", async () => {
    const { p, d } = await shareDep("ANY"); okR(await holdS(d, [await berthOf(d, "S4", "ล่าง")]), "ครึ่ง"); const s0 = await snap([d]);
    taken((await holdB(SC(), [bl(p, d, [await cab(d, "S4")])])).r, "ตะกร้าเหมา"); await sameSnap(s0, [d], "ตะกร้าเหมา");
    taken(await hold(SC(), d, await ids(d, ["S4"])), "placeHold เหมา"); await binv(d);
  });
  await st2("S-11", "ตะกร้าแยกเตียง (สวิตช์เปิด): holdTrips บรรทัด BERTH ไม่ส่งเพศ ⇒ SEX_REQUIRED · ส่ง F ⇒ ok shareSex F · ยืนยัน PAY_LATER ⇒ เตียง SOLD คง F · ข้อคงที่", async () => {
    const { p, d } = await shareDep("SAME_GENDER", true); const u = await berthOf(d, "S1", "ล่าง");
    failR((await holdB(SC(), [sl(p, d, [u])])).r, "VALIDATION", "ไม่ส่งเพศ", "SEX_REQUIRED");
    const h = await holdBOk(SC(), [sl(p, d, [u], { a: 1 }, { sex: "F" })]); eq((await unitCols(u)).shareSex, "F", "ถือ");
    okR(await confirmB(h), "ยืนยัน"); eq([(await unitCols(u)).status, (await unitCols(u)).shareSex], ["SOLD", "F"], "ขาย"); await binv(d);
  });
  await st2("S-12", "REHOLD (A2-M1): (ก) hold แยกเตียง F หมดเวลา+กวาด → REHOLD ด้วยคำขอยืนยันที่มีเพศ F ⇒ CONFIRMED shareSex F (ตั้งกลับจากคำขอยืนยัน) · (ข) หมดเวลา+กวาด → คนเพศ M ถือเตียงที่เหลือ → REHOLD F ⇒ SHARE_GENDER ไม่ถือเงียบ · ข้อคงที่", async () => {
    const { p, d } = await shareDep("SAME_GENDER", true);
    const ua = await berthOf(d, "S2", "ล่าง"); const ha = await holdBOk(SC(), [sl(p, d, [ua], { a: 1 }, { sex: "F" })]); sweepOk(await sweep(at(16 * MIN)), "กวาด");
    eq((await unitCols(ua)).shareSex, null, "กวาดล้างเพศ");
    okR(await confirmB(ha, { ctx: SC({ now: at(20 * MIN) }), onExpired: "REHOLD" }), "REHOLD (ก)"); eq((await unitCols(ua)).shareSex, "F", "ตั้งกลับ");
    const ub = await berthOf(d, "S3", "ล่าง"); const hb = await holdBOk(SC({ now: at(21 * MIN) }), [sl(p, d, [ub], { a: 1 }, { sex: "F" })]); sweepOk(await sweep(at(40 * MIN)), "กวาด 2");
    okR(await holdS(d, [await berthOf(d, "S3", "บน")], { sex: "M", ctx: SC({ now: at(41 * MIN) }) }), "M เข้าห้อง");
    failR(await confirmB(hb, { ctx: SC({ now: at(42 * MIN) }), onExpired: "REHOLD" }), "SLOT_CLOSED", "REHOLD หลังเพศอื่นเข้า", "SHARE_GENDER"); await binv(d);
  });
  await st2("S-13", "สวิตช์ปิดทุกทางเข้า: SAME_GENDER + ปิด ⇒ REHOLD ของ hold แยกเตียงที่ถือตอน ANY แล้วเปลี่ยนเป็น SAME_GENDER (หมดเวลา+กวาด · เคบินว่าง) ⇒ SHARE_NOT_READY · bookTripsNow บรรทัด BERTH ⇒ SHARE_NOT_READY", async () => {
    const { p, d } = await shareDep("ANY"); const u = await berthOf(d, "S4", "บน");
    const h = await holdBOk(SC(), [sl(p, d, [u])]); sweepOk(await sweep(at(16 * MIN)), "กวาด"); await t31(d, "SAME_GENDER");
    failR(await confirmB(h, { ctx: SC({ now: at(20 * MIN) }), onExpired: "REHOLD" }), "SLOT_CLOSED", "REHOLD", "SHARE_NOT_READY");
    failR(await bookNowB(SC(), [sl(p, d, [await berthOf(d, "S5", "บน")])], { q: { quoteId: "0".repeat(64), expiresAt: at(15 * MIN).toISOString() } }), "SLOT_CLOSED", "bookTripsNow", "SHARE_NOT_READY"); await binv(d);
  });
  await st2("S-14", "OC-1 (มติผู้คุม 18 ธ.ค. 2569): SAME_GENDER + สวิตช์เปิด · X เป็นคนแรกของเคบินว่าง ⇒ ถือได้โดยไม่ส่ง confirmShare (placeHold + ตะกร้า) shareSex X · คนถัดไป M/F/X ไม่ส่ง confirmShare ⇒ SHARE_NEEDS_SHOP why UNSPECIFIED ไม่มีการเขียน (placeHold + ตะกร้า) · ส่ง ⇒ ok · audit ยืนยันแชร์เฉพาะ hold ที่ต้องยืนยัน (why UNSPECIFIED · ไม่มีค่าเพศ) · ข้อคงที่", async () => {
    const { p, d } = await shareDep("SAME_GENDER", true);
    const lo = await berthOf(d, "S1", "ล่าง"), up = await berthOf(d, "S1", "บน"), lo2 = await berthOf(d, "S2", "ล่าง"), up2 = await berthOf(d, "S2", "บน");
    okR(await holdS(d, [lo], { sex: "X" }), "X คนแรก placeHold (ไม่ยืนยัน)"); okR(await holdB(SC(), [sl(p, d, [lo2], { a: 1 }, { sex: "X" })]).then((h) => h.r), "X คนแรก ตะกร้า (ไม่ยืนยัน)");
    eq([(await unitCols(lo)).shareSex, (await unitCols(lo2)).shareSex], ["X", "X"], "เก็บ X");
    const s0 = await snap([d]);
    for (const sx of ["M", "F", "X"] as const) {
      eq(R(failR(await holdS(d, [up], { sex: sx }), "SLOT_CLOSED", `placeHold คนถัดไป ${sx}`, "SHARE_NEEDS_SHOP").details).why, "UNSPECIFIED", `placeHold why ${sx}`);
      eq(R(failR((await holdB(SC(), [sl(p, d, [up2], { a: 1 }, { sex: sx })])).r, "SLOT_CLOSED", `ตะกร้าคนถัดไป ${sx}`, "SHARE_NEEDS_SHOP").details).why, "UNSPECIFIED", `ตะกร้า why ${sx}`);
    }
    await sameSnap(s0, [d], "คนถัดไปไม่ยืนยัน");
    const h2 = String(V(await holdS(d, [up], { sex: "M", confirm: true }), "M ยืนยัน").holdId);
    const a = (await shareAudits(d)).map((x) => R(x.after)); eq(a.map((x) => [x.holdId, x.why]), [[h2, "UNSPECIFIED"]], "audit"); ok(!SEXRE.test(JSON.stringify(a)), "audit มีค่าเพศ"); await binv(d);
  });
  groupLine("S");

  // ═══════════════ W รูปบรรทัดแยกเตียง ═══════════════
  section("W", "บรรทัด BERTH: unitIds เตียงหลักของเคบิน sellPerBerth=true · เหตุผิดรูป · ช่องทาง");
  await st2("W-1", "แยกเตียงบนเคบิน sellPerBerth=false (D1 เตียงเดียว · ANY) ⇒ CABIN_WHOLE_ONLY · เตียงเสริมเดี่ยว ⇒ EXTRA_WITHOUT_CABIN · S1 + D1 คนละประเภท ⇒ MIXED_CABIN_TYPES · คน ≠ เตียง ⇒ BERTH_PAX_MISMATCH", async () => {
    const { p, d } = await shareDep("ANY");
    failR(await qt(SC(), [sl(p, d, [await berthOf(d, "D1", "1")])]), "VALIDATION", "D1", "CABIN_WHOLE_ONLY");
    failR(await qt(SC(), [sl(p, d, [await extraUnit(d, "F1")])]), "VALIDATION", "เสริมเดี่ยว", "EXTRA_WITHOUT_CABIN");
    failR(await qt(SC(), [sl(p, d, [await berthOf(d, "S1", "ล่าง"), await berthOf(d, "D1", "1")], { a: 2 })]), "VALIDATION", "ผสม", "MIXED_CABIN_TYPES");
    failR(await qt(SC(), [sl(p, d, [await berthOf(d, "S1", "ล่าง")], { a: 2 })]), "VALIDATION", "คนเกิน", "BERTH_PAX_MISMATCH");
  });
  await st2("W-2", "ช่องทางยังพนักงาน + COUNTER: บรรทัด BERTH จาก STAFF+WEB / PUBLIC (สินค้า ACTIVE) ⇒ BERTH_CHANNEL_CLOSED · placeHold แยกเตียง PUBLIC ⇒ BERTH_CHANNEL_CLOSED", async () => {
    const { v } = await fx(); const p = await mkProd(v, { status: "ACTIVE" }); const { d } = await shareDep("ANY", false, { v, p }); const u = await berthOf(d, "S2", "ล่าง");
    failR(await qt(SC({ ch: "WEB" }), [sl(p, d, [u])]), "SLOT_CLOSED", "WEB", "BERTH_CHANNEL_CLOSED"); failR(await qt(PUB(), [sl(p, d, [u])]), "SLOT_CLOSED", "PUBLIC", "BERTH_CHANNEL_CLOSED");
    failR(await holdS(d, [u], { ctx: PUB() }), "SLOT_CLOSED", "placeHold PUBLIC", "BERTH_CHANNEL_CLOSED");
  });
  groupLine("W");

  // ═══════════════ P ราคา ═══════════════
  section("P", "ราคาแยกเตียงต่อคนเท่าเหมา = ผลแกนจริง · ลายนิ้วมือไม่มีเพศ");
  await st2("P-1", "แยกเตียง S1 1 คน = แกน(cabin S · 1 คน) ทุกบรรทัดยอด · ต่อคนเท่าเหมา S1 2 คน (SEAT unitMinor เท่ากัน) · ตัวควบคุม: cabin D ≠", async () => {
    const { v, p, d } = await shareDep("ANY"); const ln = sl(p, d, [await berthOf(d, "S1", "ล่าง")]);
    const got = R(V(await qtl(SC(), ln), "แยกเตียง")); eq(moneyView(got), moneyView(await coreOf(SC(), ln, v.types.S ?? "")), "= แกน");
    const whole = R(V(await qtl(SC(), bl(p, d, [await cab(d, "S1")])), "เหมา"));
    const unit = (pq: Rec) => asArr(pq.items).find((i) => i.kind === "SEAT")?.unitMinor;
    eq(unit(got), unit(whole), "ต่อคนเท่าเหมา"); ok(unit(got) !== unit(await coreOf(SC(), ln, v.types.D ?? "")), "ตัวควบคุม D");
  });
  await st2("P-2", "เพศไม่อยู่ในลายนิ้วมือ/แฮช (A2-M2): quoteId ของบรรทัด BERTH เพศ F = M · SellBasket.requestHash และ TripHold.requestHash ของตะกร้าเพศ F = M (คีย์ต่างกัน · เนื้อเดียวกัน) · confirmShare อยู่ในแฮช (ต่าง)", async () => {
    const { p, d } = await shareDep("SAME_GENDER", true); const u1 = await berthOf(d, "S4", "ล่าง"), u2 = await berthOf(d, "S5", "ล่าง");
    const qF = V(await qt(SC(), [sl(p, d, [u1], { a: 1 }, { sex: "F" })]), "F"), qM = V(await qt(SC(), [sl(p, d, [u1], { a: 1 }, { sex: "M" })]), "M"); eq(qF.quoteId, qM.quoteId, "quoteId");
    const lineF = sl(p, d, [u1], { a: 1 }, { sex: "F" }), lineM = { ...lineF, berthSex: sexMap([u1], "M") };
    const k = key(); const a = await holdB(SC(), [lineF], { key: k, q: qF }); const b = await holdB(SC(), [lineM], { key: k, q: qM });
    okR(a.r, "F"); eq([b.r.ok, R(b.r.value).basketId], [true, R(a.r.value).basketId], "คีย์เดิมเพศต่าง = ผลเดิม (เพศไม่อยู่ในแฮช)"); void u2;
    eq(SEXRE.test(String((await q<{ r: string }>(`SELECT "requestHash" AS r FROM "SellBasket" WHERE id = $1`, [R(a.r.value).basketId]))[0]?.r ?? "")), false, "แฮช");
    eq(await leaks(), [], "เพศรั่ว");
  });
  await st2("P-3", "เพศไม่อยู่ในแฮชของ bookTripsNow (A2-M2 · ORACLE-EDIT 18 ธ.ค. 2569): คีย์เดิม + เพศต่าง (F→M) ⇒ ผลเดิม (bookingId เดิม · ไม่ใช่ IDEMPOTENCY_CONFLICT) · เพศบนเตียงคง F · ตัวควบคุมบวก: bookTripsNow คีย์เดิม + confirmShare (อยู่ในแฮช) ⇒ IDEMPOTENCY_CONFLICT", async () => {
    const { p, d } = await shareDep("SAME_GENDER", true); const u1 = await berthOf(d, "S1", "ล่าง");
    const lF = sl(p, d, [u1], { a: 1 }, { sex: "F" }); const qv = V(await qt(SC(), [lF]), "q"); const bk = booker(); const k = `n${hex(6)}`;
    const body = (line: Rec) => ({ quote: { lines: [line] }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: k, booker: bk, pay: { method: "PAY_LATER" } });
    const a = refs(okR(await tsoft("bookTripsNow", SC(), body(lF), {}), "bookTripsNow F"))[0] ?? {};
    const b = await tsoft("bookTripsNow", SC(), body({ ...lF, berthSex: sexMap([u1], "M") }), {});
    eq([b.ok, (refs(b)[0] ?? {}).bookingId], [true, a.bookingId], `bookTripsNow คีย์เดิมเพศต่าง ${fmt(b).slice(0, 160)}`);
    failR(await tsoft("bookTripsNow", SC(), body({ ...lF, confirmShare: true }), {}), "IDEMPOTENCY_CONFLICT", "ตัวควบคุม: confirmShare อยู่ในแฮช");
    eq((await unitCols(u1)).shareSex, "F", "เพศบนเตียง"); await binv(d);
  });
  await st2("P-4", "เพศไม่อยู่ในแฮชของ confirmTrips (A2-M2 · ORACLE-EDIT 18 ธ.ค. 2569): ตะกร้าแยกเตียง F → confirmTrips คีย์ k → คีย์ k เดิม + เพศ M ⇒ ผลเดิม (bookingId เดิม · ไม่ใช่ IDEMPOTENCY_CONFLICT) · เพศบนเตียงคง F", async () => {
    const { p, d } = await shareDep("SAME_GENDER", true); const u2 = await berthOf(d, "S2", "ล่าง");
    const lc = sl(p, d, [u2], { a: 1 }, { sex: "F" }); const h = await holdBOk(SC(), [lc]); const qc = V(await qt(SC(), [lc]), "qc"); const kc = `c${hex(6)}`, bk2 = booker();
    const cbody = (line: Rec) => ({ basketId: h.v.basketId, holdIds: h.v.holdIds, idempotencyKey: kc, quoteId: qc.quoteId, quote: { lines: [line] }, booker: bk2, pay: { method: "PAY_LATER" } });
    const c1 = refs(okR(await tsoft("confirmTrips", SC(), cbody(lc), {}), "confirmTrips F"))[0] ?? {};
    const c2 = await tsoft("confirmTrips", SC(), cbody({ ...lc, berthSex: sexMap([u2], "M") }), {});
    eq([c2.ok, (refs(c2)[0] ?? {}).bookingId], [true, c1.bookingId], `confirmTrips คีย์เดิมเพศต่าง ${fmt(c2).slice(0, 160)}`);
    eq((await unitCols(u2)).shareSex, "F", "เพศบนเตียง"); await binv(d);
  });
  groupLine("P");

  // ═══════════════ E เตียงเสริม extraBerthPaxTypeId ═══════════════
  section("EB", "extraBerthPaxTypeId: ผูกบรรทัดของประเภทที่เลือก (แปลงทันที + ภายหลัง) · EXTRA_PAX_INVALID");
  await st2("EB-1", "เหมา F1 + เตียงเสริม (ผู้ใหญ่ 2 + เด็ก 1) extraBerthPaxTypeId = ADULT · bookTripsNow PAY_LATER (แปลงทันที) ⇒ แถวเตียงเสริม paxTypeId = ADULT · bookingItemId = บรรทัด ADULT (ไม่ใช่บรรทัดสุดท้าย CHILD) · ข้อคงที่", async () => {
    const { p, d } = await shareDep("ANY"); const x = await extraUnit(d, "F1");
    const r = await bookNowB(SC(), [{ ...bl(p, d, [await cab(d, "F1")], { a: 2, c: 1 }, { unitIds: [x] }), extraBerthPaxTypeId: p.adult }]); const ref = refs(okR(r, "bookTripsNow"))[0] ?? {};
    const it = await q<{ id: string; code: string }>(`SELECT i.id, pt.code FROM "TripBookingItem" i JOIN "TripPaxType" pt ON pt.id = i."paxTypeId" WHERE i."bookingId" = $1 AND i.active AND i.kind = 'SEAT'`, [ref.bookingId]);
    const xc = await q<Rec>(`SELECT "paxTypeId", "bookingItemId" FROM "TripUnit" WHERE id = $1`, [x]);
    eq([xc[0]?.paxTypeId, xc[0]?.bookingItemId], [p.adult, it.find((z) => z.code === "ADULT")?.id], "เสริม = ADULT"); await binv(d);
  });
  await st2("EB-2", "แปลงภายหลัง: PAY_NOW (HOLD) extraBerthPaxTypeId = CHILD → recordTripPayment เต็ม ⇒ เตียงเสริมผูกบรรทัด CHILD · ไม่ส่ง ⇒ บรรทัดสุดท้าย (เดิม) · ประเภทไม่อยู่ในบรรทัด (INFANT ไม่นับที่) ⇒ EXTRA_PAX_INVALID · ไม่มีเตียงเสริม ⇒ EXTRA_PAX_INVALID", async () => {
    const { p, d } = await shareDep("ANY"); const x = await extraUnit(d, "F1");
    const ref = refs(okR(await bookNowB(SC(), [{ ...bl(p, d, [await cab(d, "F1")], { a: 1, c: 2 }, { unitIds: [x] }), extraBerthPaxTypeId: p.child }], { pay: "PAY_NOW" }), "PAY_NOW"))[0] ?? {};
    const pay = num(R(R((await bkRow(String(ref.bookingId))).policySnapshot).totals).payableSatang);
    V(await tsoft("recordTripPayment", SC({ now: at(MIN) }), { bookingId: ref.bookingId, amountSatang: pay, tender: "PROMPTPAY", idempotencyKey: `p${hex(6)}`, reference: `QCREF${hex(4)}` }), "รับเงิน");
    const child = (await q<{ id: string }>(`SELECT i.id FROM "TripBookingItem" i JOIN "TripPaxType" pt ON pt.id = i."paxTypeId" WHERE i."bookingId" = $1 AND i.active AND i.kind = 'SEAT' AND pt.code = 'CHILD'`, [ref.bookingId]))[0]?.id;
    eq((await q<Rec>(`SELECT "bookingItemId" FROM "TripUnit" WHERE id = $1`, [x]))[0]?.bookingItemId, child, "ผูก CHILD");
    failR(await qt(SC(), [{ ...bl(p, d, [await cab(d, "D1")], { a: 2 }), extraBerthPaxTypeId: p.adult }]), "VALIDATION", "ไม่มีเตียงเสริม", "EXTRA_PAX_INVALID");
    const d2 = await mkBerthDep((await fx()).v, p, nextDate()); await t31(d2, "ANY");
    failR(await qt(SC(), [{ ...bl(p, d2, [await cab(d2, "F1")], { a: 3 }, { unitIds: [await extraUnit(d2, "F1")] }), extraBerthPaxTypeId: p.infant }]), "VALIDATION", "ประเภทไม่อยู่", "EXTRA_PAX_INVALID"); await binv(d);
  });
  await st2("EB-3", "placeHold เหมา F1 + เสริม พร้อม extraBerthPaxTypeId (STAFF) ⇒ แถวเสริม HELD paxTypeId ตั้ง · ปล่อย ⇒ paxTypeId NULL (I-6) · ข้อคงที่", async () => {
    const { p, d } = await shareDep("ANY"); const x = await extraUnit(d, "F1");
    const h = String(V(await tsoft("placeHold", SC(), { departureId: d, qty: 3, unitIds: await ids(d, ["F1"], { extra: true }), extraBerthPaxTypeId: p.adult, idempotencyKey: key() }), "ถือ").holdId);
    eq((await unitCols(x)).paxTypeId, p.adult, "ตั้ง"); V(await tsoft("releaseHold", SC(), { holdId: h, reason: "EB-3" }), "ปล่อย"); eq((await unitCols(x)).paxTypeId, null, "ล้าง"); await binv(d);
  });
  groupLine("EB");

  // ═══════════════ D PDPA ═══════════════
  section("D", "ล้างเพศ: ปล่อย/กวาด/คืน/ยกเลิกรอบ · คำขอลบผู้เดินทาง (ธุรกรรมแยก) · งานลบผู้จองที่ทิ้งไม่แตะเตียง · งานหลังทริป · เพศไม่รั่ว · CHECK ล้มไม่รั่ว · ตัวอ่าน");
  const femaleSold = async (o: { pay?: "PAY_LATER" | "PAY_NOW"; cabin?: string; passengers?: boolean } = {}) => {
    const { p, d } = await shareDep("SAME_GENDER", true); const us = await ids(d, [o.cabin ?? "S1"]);
    const lines = [sl(p, d, us, { a: 2 }, { sex: "F" })]; const qv = V(await qt(SC(), lines), "quote");
    const r = await tsoft("bookTripsNow", SC(), { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `n${hex(6)}`, booker: booker(), pay: { method: o.pay ?? "PAY_LATER" }, ...(o.passengers ? { passengers: [{ name: "ผู้เดินทางหญิง หนึ่ง", paxTypeId: p.adult }, { name: "ผู้เดินทางหญิง สอง", paxTypeId: p.adult }] } : {}) }, {});
    const ref = refs(okR(r, "bookTripsNow F"))[0] ?? {}; return { p, d, us, bookingId: String(ref.bookingId) };
  };
  await st2("D-1", "ล้างทันที: ปล่อย (releaseHold) · กวาด (หมดเวลา) · ยกเลิกการจอง HOLD · ร้านยกเลิกรอบ ⇒ shareSex/paxTypeId ของเตียงเหล่านั้น NULL · ไม่ชน CHECK · I-6 ทุกขั้น", async () => {
    const { d } = await shareDep("SAME_GENDER", true);
    const h1 = String(V(await holdS(d, [await berthOf(d, "S1", "ล่าง")], { sex: "F" }), "h1").holdId); V(await tsoft("releaseHold", SC(), { holdId: h1, reason: "ปล่อยทดสอบ" }), "ปล่อย");
    eq((await unitCols(await berthOf(d, "S1", "ล่าง"))).shareSex, null, "ปล่อย"); await binv(d, "ปล่อย");
    okR(await holdS(d, [await berthOf(d, "S2", "ล่าง")], { sex: "M" }), "h2"); sweepOk(await sweep(at(16 * MIN)), "กวาด"); eq((await unitCols(await berthOf(d, "S2", "ล่าง"))).shareSex, null, "กวาด"); await binv(d, "กวาด");
    const f = await femaleSold({ pay: "PAY_NOW", cabin: "S3" });
    okR(await tsoft("cancelTripBooking", SC({ now: at(5 * MIN) }), { bookingId: f.bookingId, mode: "EXECUTE", reason: "ยกเลิกทดสอบ", idempotencyKey: `cx${hex(6)}` }, {}), "ยกเลิก HOLD");
    eq(Object.values(await sexOf(f.d)).filter((x) => x !== null), [], "ยกเลิกการจอง"); await binv(f.d, "ยกเลิก");
    const g = await femaleSold({ pay: "PAY_NOW", cabin: "S4" }); okR(await cancelDep(g.d), "ร้านยกเลิกรอบ"); eq(Object.values(await sexOf(g.d)).filter((x) => x !== null), [], "ยกเลิกรอบ"); await binv(g.d, "ยกเลิกรอบ");
  });
  await st2("D-2", "คืนเตียง: การจองแยกเตียง F จ่ายแล้ว → บันทึกโอนคืน (executeTripRefund) ⇒ DONE · shareSex NULL · เตียง FREE · ข้อคงที่", async () => {
    const f = await femaleSold({ cabin: "S5" });
    const pay = num(R(R((await bkRow(f.bookingId)).policySnapshot).totals).payableSatang);
    V(await tsoft("recordTripPayment", SC({ now: at(MIN) }), { bookingId: f.bookingId, amountSatang: pay, tender: "PROMPTPAY", idempotencyKey: `p${hex(6)}`, reference: `QCREF${hex(4)}` }), "รับเงิน");
    eq(V(await refundFlow({ id: f.bookingId, holdId: "", dep: f.d, payable: pay } as Bk), "โอนคืน").status, "DONE", "DONE");
    eq(Object.values(await sexOf(f.d)).filter((x) => x !== null), [], "ล้าง"); await binv(f.d);
  });
  await st2("D-3", "คำขอลบข้อมูลผู้เดินทาง (A2-B1 · OQ-A4): ERASE ผู้เดินทางของการจองแยกเตียง F (2 เตียง SOLD) → resolve DONE ⇒ ทุกเตียงของการจองนั้น shareSex NULL (เตียงยัง SOLD) · การจองอื่นในเคบินอื่นไม่ถูกแตะ · ทำซ้ำได้ผลเดียว (ORACLE-EDIT 18 ธ.ค. 2569: ชื่อข้อเดิมอ้างว่าตรวจ «ผู้ขอเพศ F ถือเตียงที่เหลือ ⇒ UNKNOWN_SEX» แต่ S1 ขายครบสองเตียง ไม่มีเตียงเหลือ — ส่วนนั้นตรวจที่ X-3 · เพิ่มตรวจทำซ้ำจริง)", async () => {
    const f = await femaleSold({ cabin: "S1", passengers: true }); const other = await femaleSold({ cabin: "S2" });
    const pax = (await q<{ id: string }>(`SELECT id FROM "TripPassenger" WHERE "bookingId" = $1 ORDER BY id`, [f.bookingId]))[0]?.id; ok(pax, "ไม่มีผู้เดินทาง");
    const ctxP = SC(); const DEPS = { del: async () => undefined };
    const rq = V(await tsoft("recordPdpaRequest", ctxP, { kind: "ERASE", passengerId: pax, idempotencyKey: `pq${hex(5)}` }), "record");
    V(await tsoft("resolvePdpaRequest", ctxP, { requestId: rq.requestId, expectedStatus: "RECEIVED", decision: "IN_PROGRESS" }, DEPS), "IN_PROGRESS");
    V(await tsoft("resolvePdpaRequest", ctxP, { requestId: rq.requestId, expectedStatus: "IN_PROGRESS", decision: "DONE" }, DEPS), "DONE");
    const us = await q<Rec>(`SELECT id, status, "shareSex" FROM "TripUnit" WHERE id = ANY($1::text[])`, [f.us]);
    eq(us.map((u) => [u.status, u.shareSex]), [["SOLD", null], ["SOLD", null]], "ล้างทุกเตียงของการจอง");
    const fp = await fpUnits(f.d); const r2 = await tsoft("resolvePdpaRequest", ctxP, { requestId: rq.requestId, expectedStatus: "IN_PROGRESS", decision: "DONE" }, DEPS); ok(r2.ok !== "THROW", `ทำซ้ำ ${fmt(r2)}`); eq(await fpUnits(f.d), fp, "ทำซ้ำไม่แตะเตียง");
    eq(Object.entries(await sexOf(other.d)).filter(([id]) => other.us.includes(id)).map(([, s]) => s), ["F", "F"], "การจองอื่นไม่ถูกแตะ"); await binv(f.d);
  });
  await st2("D-4", "งานลบผู้จองที่ทิ้ง (runPdpaPurge · การจอง EXPIRED ไม่จ่าย) ไม่แตะเตียง: ลายนิ้วมือ TripUnit ของรอบเท่าเดิม · การจองหมดเวลาไม่มีเตียงเพศค้าง", async () => {
    const f = await femaleSold({ pay: "PAY_NOW", cabin: "S3" }); sweepOk(await sweep(at(30 * MIN)), "กวาด"); eq((await bkRow(f.bookingId)).status, "EXPIRED", "หมดเวลา");
    const fp = await fpUnits(f.d); const r = await tsoft("runPdpaPurge", at(40 * 86_400_000), { tenantIds: [tA] }); ok(r.ok !== "THROW", fmt(r));
    eq([await fpUnits(f.d), Object.values(await sexOf(f.d)).filter((x) => x !== null)], [fp, []], "ไม่แตะเตียง");
  });
  await st2("D-5", "งานหลังทริป (A2-B2): ร้านชั่วคราวที่ไม่มีงาน PDPA อื่น · เตียง SOLD เพศ F บนรอบที่ endsAt ผ่าน ⇒ runPdpaPurge เลือกหน่วยนี้และล้าง shareSex (เตียงยัง SOLD) · ก่อน endsAt ไม่ล้าง (ตัวควบคุม) · ข้อคงที่", async () => {
    const f = await femaleSold({ cabin: "S4" }); const ends = new Date(String((await q<Rec>(`SELECT "endsAt" FROM "TripDeparture" WHERE id = $1`, [f.d]))[0]?.endsAt)).getTime();
    await tsoft("runPdpaPurge", new Date(ends - HOUR), { tenantIds: [tA] }); eq(Object.values(await sexOf(f.d)).filter((x) => x !== null).length, 2, "ก่อนจบไม่ล้าง");
    const r = await tsoft("runPdpaPurge", new Date(ends + HOUR), { tenantIds: [tA] }); ok(r.ok !== "THROW", fmt(r));
    eq((await q<Rec>(`SELECT status, "shareSex" FROM "TripUnit" WHERE id = ANY($1::text[])`, [f.us])).map((u) => [u.status, u.shareSex]), [["SOLD", null], ["SOLD", null]], "หลังจบล้าง"); await binv(f.d);
  });
  await st2("D-6", "เพศไม่รั่ว (A2-M2 · §4.7): สร้างการจองแยกเตียง F อีกรายการ (ต้องมีเพศบนเตียงจริง) แล้วหลังสถานการณ์ทั้งกลุ่ม S D ⇒ ไม่มี berthSex/shareSex/\"sex\": ใน AuditLog · OutboxEvent · SellBasket · TripHold · TripBooking(+snapshot) · TripBookingItem · OpsEvent (ตัวค้นพิสูจน์ที่ PC-2)", async () => {
    const f = await femaleSold({ cabin: "S2" }); ok(Object.values(await sexOf(f.d)).filter((x) => x === "F").length === 2, "ไม่มีเพศบนเตียง (ฟิกซ์เจอร์)");
    eq(await leaks(), [], "เพศรั่ว");
  });
  await st2("D-7", "บังคับ CHECK ล้ม (A2-M4): ตัวกระตุ้นชั่วคราวเฉพาะร้านทดสอบคงเพศไว้ตอนเตียงกลับเป็น FREE ⇒ (ก) ยกเลิกการจอง HOLD ทางการจอง ⇒ ok:false ไม่ throw · ผลตอบ/log ไม่มี 'Failing row contains (' · (ข) vtx (ผังเรือ) ⇒ vesselFail BUSY ไม่โยนต่อ · ไม่มีข้อความดิบ · ไม่มีเพศรั่ว", async () => {
    const f = await femaleSold({ pay: "PAY_NOW", cabin: "S5" }); const fn = `qc_l14a2_keep_sex_${hex(3)}`;
    await pool.query(`CREATE FUNCTION "${fn}"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."tenantId" = '${tA}' AND NEW.status = 'FREE' AND OLD."shareSex" IS NOT NULL THEN NEW."shareSex" := OLD."shareSex"; END IF; RETURN NEW; END $$`);
    await pool.query(`CREATE TRIGGER "${fn}" BEFORE UPDATE ON "TripUnit" FOR EACH ROW EXECUTE FUNCTION "${fn}"()`);
    try {
      const a = await captureLogs(() => tsoft("cancelTripBooking", SC({ now: at(5 * MIN) }), { bookingId: f.bookingId, mode: "EXECUTE", reason: "บังคับ CHECK", idempotencyKey: `cx${hex(6)}` }, {}));
      ok(a.r.ok === false, `ทางการจอง ${fmt(a.r)}`); ok(!/Failing row contains \(/.test(`${JSON.stringify(a.r)}\n${a.logs}`), `ข้อความดิบรั่ว ${a.logs.slice(0, 200)}`);
      const vt = VES2?.vtx as AnyFn; const g = { tenantId: tA, unitId: uA, tz: "Asia/Bangkok" };
      const b = await captureLogs(async () => { try { return R(await vt(g, async (tx: unknown) => { await (tx as { $executeRawUnsafe: AnyFn }).$executeRawUnsafe(`UPDATE "TripUnit" SET status = 'FREE', "holdId" = NULL WHERE id = '${f.us[0]}'`); return { ok: true }; })); } catch (e) { return { ok: "THROW", e: errMsg(e) }; } });
      eq(b.r.code, "BUSY", `vtx ${fmt(b.r)}`); ok(!/Failing row contains \(/.test(`${JSON.stringify(b.r)}\n${b.logs}`), `vtx ข้อความดิบ ${b.logs.slice(0, 200)}`);
    } finally { await pool.query(`DROP TRIGGER IF EXISTS "${fn}" ON "TripUnit"`); await pool.query(`DROP FUNCTION IF EXISTS "${fn}"()`); }
    eq(await leaks(), [], "เพศรั่ว"); await binv(f.d);
  });
  await st2("D-8", "ตัวอ่าน a1c (OQ-A6): canViewPassengers ⇒ berth.shareSex = 'F' · ไม่มีสิทธิ์ ⇒ ไม่มี shareSex/ค่าเพศของเตียงในผล · cabin.share {mode, allowedSex 'F', switchOn true} เห็นได้ทั้งสองแบบ (พนักงาน) · berthAvailability ไม่มีทั้งสอง", async () => {
    const f = await femaleSold({ pay: "PAY_NOW", cabin: "S1" }); const BMF = BMAP?.loadBerthMapVM; if (typeof BMF !== "function") throw new AssertFail("ไม่มี loadBerthMapVM");
    const vm = async (opts: Rec) => { const r = R(await (BMF as AnyFn)(SC(), { unitId: uA, departureId: f.d }, opts)); return asRec(r.value) ?? r; };
    const cabS1 = (v: Rec) => asArr(v.decks).flatMap((x) => asArr(x.cabins)).find((c) => c.code === "S1") ?? {};
    const a = await vm({ canViewBookings: true, canViewPassengers: true }), b = await vm({ canViewBookings: true, canViewPassengers: false });
    eq(asArr(cabS1(a).berths).map((x) => x.shareSex), ["F", "F"], "มีสิทธิ์"); ok(asArr(cabS1(b).berths).length === 2 && asArr(cabS1(b).berths).every((x) => x.shareSex === undefined || x.shareSex === null), "ไม่มีสิทธิ์เห็นเพศ"); // ORACLE-EDIT 18 ธ.ค. 2569: กัน every บนชุดว่าง
    // ORACLE-EDIT 18 ธ.ค. 2569 (ผู้คุม · มติ r1 MINOR 2): allowedSex เห็นเฉพาะผู้มีสิทธิ์ดูผู้เดินทาง — ผู้ไม่มีสิทธิ์ได้ null (switchOn คงเดิม) · เดิมคาด "F" ทั้งสองแบบ
    eq([R(cabS1(a).share).allowedSex, R(cabS1(a).share).switchOn], ["F", true], "cabin.share มีสิทธิ์"); eq([R(cabS1(b).share).allowedSex ?? null, R(cabS1(b).share).switchOn], [null, true], "cabin.share ไม่มีสิทธิ์");
    if (typeof BMAP?.berthAvailability === "function") ok(!/shareSex|allowedSex/.test(JSON.stringify(await (BMAP.berthAvailability as AnyFn)(SC(), { departureId: f.d }))), "รูปสาธารณะ");
  });
  await st2("D-9", "exportPassengerData ของผู้เดินทางในการจองแยกเตียง F ไม่มีค่าเพศของเตียง (OQ-A4 · ไม่รวม shareSex/berthSex)", async () => {
    const f = await femaleSold({ cabin: "S3", passengers: true }); const pax = (await q<{ id: string }>(`SELECT id FROM "TripPassenger" WHERE "bookingId" = $1 LIMIT 1`, [f.bookingId]))[0]?.id;
    const r = await tsoft("exportPassengerData", SC(), { passengerId: pax, purpose: "PDPA_REQUEST" }); const s2 = JSON.stringify(r);
    ok(!/shareSex|berthSex/.test(s2), `export มีเพศของเตียง ${s2.slice(0, 160)}`); ok(r.ok === true, fmt(r).slice(0, 160)); ok(Object.values(await sexOf(f.d)).includes("F"), "ฟิกซ์เจอร์");
  });
  await st2("D-10", "ตัวอ่านหลังลบข้อมูลผู้เดินทาง: cabin.share.unknownSexOccupants นับเตียงเพศไม่ทราบ (2) · needsShop true why UNKNOWN_SEX · ไม่มีค่าเพศใน VM ของผู้ไม่มีสิทธิ์", async () => {
    const f = await femaleSold({ cabin: "S4", passengers: true }); const pax = (await q<{ id: string }>(`SELECT id FROM "TripPassenger" WHERE "bookingId" = $1 LIMIT 1`, [f.bookingId]))[0]?.id; const DEPS = { del: async () => undefined };
    const rq = V(await tsoft("recordPdpaRequest", SC(), { kind: "ERASE", passengerId: pax, idempotencyKey: `pq${hex(5)}` }), "record");
    V(await tsoft("resolvePdpaRequest", SC(), { requestId: rq.requestId, expectedStatus: "RECEIVED", decision: "IN_PROGRESS" }, DEPS), "IN_PROGRESS"); V(await tsoft("resolvePdpaRequest", SC(), { requestId: rq.requestId, expectedStatus: "IN_PROGRESS", decision: "DONE" }, DEPS), "DONE");
    const BMF = BMAP?.loadBerthMapVM; if (typeof BMF !== "function") throw new AssertFail("ไม่มี loadBerthMapVM");
    // ORACLE-EDIT 18 ธ.ค. 2569 (ผู้คุม · มติ r1 MINOR 2): unknownSexOccupants/why เห็นเฉพาะผู้มีสิทธิ์ดูผู้เดินทาง — ผู้ไม่มีสิทธิ์ได้ needsShop อย่างเดียว · เดิมอ่านด้วย canViewPassengers:false แล้วคาด 2 + UNKNOWN_SEX
    const shOf = async (canViewPassengers: boolean) => { const vv = R(await (BMF as AnyFn)(SC(), { unitId: uA, departureId: f.d }, { canViewBookings: true, canViewPassengers })); const v2 = asRec(vv.value) ?? vv; return R((asArr(v2.decks).flatMap((x) => asArr(x.cabins)).find((x) => x.code === "S4") ?? {}).share); };
    const sh = await shOf(true), shNo = await shOf(false);
    eq([num(sh.unknownSexOccupants), sh.needsShop, sh.why], [2, true, "UNKNOWN_SEX"], `share มีสิทธิ์ ${fmt(sh)}`);
    eq([shNo.unknownSexOccupants ?? null, shNo.needsShop, shNo.why ?? null, shNo.allowedSex ?? null], [null, true, null, null], `share ไม่มีสิทธิ์ ${fmt(shNo)}`);
  });
  groupLine("D");

  // ═══════════════ L ผังเรือกับเตียงที่มีเพศ ═══════════════
  section("L", "repoint/ตรึง/เลิกใช้/ลบเตียง กับเตียงที่มีเพศ: id เดิม ค่าเดิม · ไม่ชน CHECK");
  await st2("L-1", "repointDepartures (รอบชี้ v1 · v2 เพิ่มเคบิน S9 มีผลแล้ว) กับเตียง F ⇒ รอบชี้ v2 · เตียง id เดิม shareSex F เดิม · I-6 · ข้อคงที่", async () => {
    const v = await mkVes("L1", { muts: [{ op: "addCabin", code: "S9", berths: BUNK }], pub2: true }); const p = await mkProd(v); const d = await mkBerthDep(v, p, nextDate(), { version: v.v1.versionId }); await t31(d, "SAME_GENDER"); await sw(d, true);
    const u = await berthOf(d, "S1", "ล่าง"); okR(await holdS(d, [u], { sex: "F" }), "ถือ F");
    okR(await fsoft(DPL?.repointDepartures, "repointDepartures", OA(), { unitId: uA, vesselId: v.vessel, departureIds: [d] }), "repoint");
    eq([(await depRow(d)).v, (await unitCols(u)).shareSex], [v2of(v), "F"], "ค่าเดิม"); await binv(d);
  });
  await st2("L-2", "เผยแพร่ v2 ที่ลบเตียงว่างในเคบินอื่น (rm S5/บน) + ตรึงไม่ต้อง ⇒ ok · เผยแพร่ v2 ที่เพิ่มเตียงใน S1 (มีเพศ) พร้อมตรึง ⇒ เตียงเพศคงเดิม · เลิกใช้ v2 (เปิดคืน) ⇒ ok · ไม่มี 23514 · ข้อคงที่", async () => {
    const v = await mkVes("L2", { muts: [{ op: "rm", path: "S5/บน" }] }); const p = await mkProd(v); const d = await mkBerthDep(v, p, nextDate()); await t31(d, "SAME_GENDER"); await sw(d, true);
    okR(await holdS(d, [await berthOf(d, "S1", "ล่าง")], { sex: "F" }), "F"); okR(await publishV(v2of(v)), "ลบเตียงว่าง"); await binv(d, "ลบ");
    // ORACLE-EDIT 18 ธ.ค. 2569 (ผู้เขียนข้อสอบ · L-2): รหัสเรือ "L2b" ขัด Vessel_code_check ^[A-Z0-9-]{1,12}$ (20270210000000_liveaboard/migration.sql:223) ⇒ ล้มที่ฟิกซ์เจอร์ก่อนถึงโค้ด · แก้เป็นตัวพิมพ์ใหญ่
    const w = await mkVes("L2B", { muts: [{ op: "add", cabin: "S1", code: "x", kind: "EXTRA" }] }); const pw = await mkProd(w); const e = await mkBerthDep(w, pw, nextDate()); await t31(e, "SAME_GENDER"); await sw(e, true);
    const u = await berthOf(e, "S1", "ล่าง"); okR(await holdS(e, [u], { sex: "M" }), "M");
    const pv = okR(await preview(v2of(w)), "preview"); okR(await publishV(v2of(w), { pin: [e], token: String(pv.impactToken) }), "ตรึง"); eq((await unitCols(u)).shareSex, "M", "หลังตรึง");
    okR(await retireV(v2of(w)), "เลิกใช้"); eq((await unitCols(u)).shareSex, "M", "หลังเลิกใช้"); await binv(e);
  });
  groupLine("L");

  // ═══════════════ H m-1 holdValueOf ═══════════════
  section("H", "m-1: holdTrips ซ้ำคีย์ คืนเวลาของ hold ACTIVE เท่านั้น · ไม่มี ACTIVE ⇒ ค่าของตะกร้า");
  await st2("H-1", "ตะกร้าสองบรรทัด (ทัวร์ 2 สินค้า holdMinutes 15/60) ปล่อย hold 15 นาที แล้ว holdTrips ซ้ำคีย์ ⇒ expiresAt = ของ hold ที่ยัง ACTIVE (60 นาที) · ปล่อยครบ ⇒ ค่าของตะกร้า", async () => {
    const { v } = await fx(); const pA = await mkProd(v), pB = await mkProd(v); const s1 = await mkSeatDep(pA, nextDate()), s2 = await mkSeatDep(pB, nextDate());
    await setS(tA, "oa", [{ key: "trips.sell.holdMinutes", scope: "PRODUCT", scopeId: pA.id, value: 15 }, { key: "trips.sell.holdMinutes", scope: "PRODUCT", scopeId: pB.id, value: 60 }]);
    const lines = [tl(pA, s1), tl(pB, s2)]; const h = await holdBOk(SC(), lines); const hs = await holdsOfBasket(h.v.basketId);
    const h15 = hs.find((x) => new Date(String(x.expiresAt)).getTime() === at(15 * MIN).getTime()); V(await tsoft("releaseHold", SC(), { holdId: h15?.id, reason: "m-1" }), "ปล่อย");
    eq(new Date(String(R((await holdB(SC(), lines, { key: h.key, q: h.q })).r.value).expiresAt)).getTime(), at(60 * MIN).getTime(), "ACTIVE เท่านั้น");
    V(await tsoft("releaseHold", SC(), { holdId: hs.find((x) => x.id !== h15?.id)?.id, reason: "m-1" }), "ปล่อยครบ");
    const bexp = new Date(String((await q<Rec>(`SELECT "expiresAt" FROM "SellBasket" WHERE id = $1`, [h.v.basketId]))[0]?.expiresAt)).getTime();
    eq(new Date(String(R((await holdB(SC(), lines, { key: h.key, q: h.q })).r.value).expiresAt)).getTime(), bexp, "ไม่มี ACTIVE ⇒ ตะกร้า");
  });
  await st("H-2", "m-1 ตัวควบคุม (ทางเดิม): ตะกร้ารอบเดียวคืนเวลาของ hold (เท่าเดิม) ทั้งทางสร้างและทางซ้ำ", async () => {
    const { p } = await fx(); const s1 = await mkSeatDep(p, nextDate()); const lines = [tl(p, s1)]; const h = await holdBOk(SC(), lines); const e = new Date(String((await holdsOfBasket(h.v.basketId))[0]?.expiresAt)).getTime();
    eq([new Date(String(h.v.expiresAt)).getTime(), new Date(String(R((await holdB(SC(), lines, { key: h.key, q: h.q })).r.value).expiresAt)).getTime()], [e, e], "รอบเดียว");
  });
  groupLine("H");

  // ═══════════════ X ผู้รอล็อกจริง ═══════════════
  section("X", "ผู้รอล็อกจริง (wait_event_type Lock ก่อนปล่อย) · ไม่มี 40P01 · ข้อคงที่");
  const judgeShare = (rs: Rec[], codes: string[], what: string) => { for (const r of rs) noDead(r, what); const oks = rs.filter((r) => r.ok === true).length, bad = rs.filter((r) => r.ok !== true && !codes.includes(reasonOf(r)) && !codes.includes(String(r.code))); if (oks !== 1 || bad.length) throw new AssertFail(`${what}: สำเร็จ ${oks} · อื่น ${fmt(bad.slice(0, 2))}`); };
  await st2("X-1", "X9 ชาย ∥ หญิง ถือสองเตียงสุดท้ายของเคบินว่าง S1 พร้อมกัน (สวิตช์เปิด · สองลำดับ · ผู้รอ 2) ⇒ สำเร็จหนึ่ง อีกหนึ่ง SHARE_GENDER · เพศในห้องเหลือเพศเดียว · ข้อคงที่", async () => {
    for (const first of ["M", "F"] as const) {
      const { d } = await shareDep("SAME_GENDER", true); const lo = await berthOf(d, "S1", "ล่าง"), up = await berthOf(d, "S1", "บน"); const second = first === "M" ? "F" : "M";
      const b = await lockDep(d); let rs: Rec[] = [];
      try { const pa = holdS(d, [lo], { sex: first }); await mustWait(b, 1); const pb = holdS(d, [up], { sex: second }); await mustWait(b, 2); await release(b); rs = await withTimeout(Promise.all([pa, pb]), 60_000, "X9"); } finally { await release(b); }
      judgeShare(rs, ["SHARE_GENDER"], `X9 ${first}`); eq(rs[0]?.ok, true, `${first} ก่อนได้`); eq(new Set(Object.values(await sexOf(d)).filter((x) => x !== null)).size, 1, "เพศเดียว"); await binv(d);
    }
  });
  await st2("X-2", "X10 ปล่อย hold ของผู้อยู่ (F) ∥ เพศต่าง (M) ถือเตียงที่เหลือ (สองลำดับ · ผู้รอ 2): ปล่อยก่อน ⇒ M ได้ · ถือก่อน ⇒ M ได้ SHARE_GENDER แล้วปล่อย · ข้อคงที่", async () => {
    for (const order of ["releaseFirst", "holdFirst"] as const) {
      const { d } = await shareDep("SAME_GENDER", true); const h = String(V(await holdS(d, [await berthOf(d, "S2", "ล่าง")], { sex: "F" }), "F").holdId);
      const b = await lockDep(d); let rr: Rec = {}, rh: Rec = {};
      try {
        const up = await berthOf(d, "S2", "บน");
        const fa = order === "releaseFirst" ? tsoft("releaseHold", SC(), { holdId: h, reason: "X10" }) : holdS(d, [up], { sex: "M" }); await mustWait(b, 1);
        const fb = order === "releaseFirst" ? holdS(d, [up], { sex: "M" }) : tsoft("releaseHold", SC(), { holdId: h, reason: "X10" }); await mustWait(b, 2); await release(b);
        const ra = await withTimeout(fa, 60_000, "a"), rb = await withTimeout(fb, 60_000, "b"); [rr, rh] = order === "releaseFirst" ? [ra, rb] : [rb, ra];
      } finally { await release(b); }
      noDead(rr, "release"); noDead(rh, "hold"); okR(rr, "ปล่อย");
      if (order === "releaseFirst") okR(rh, "M หลังปล่อย"); else failR(rh, "SLOT_CLOSED", "M ก่อนปล่อย", "SHARE_GENDER");
      await binv(d, order);
    }
  });
  await st2("X-3", "X16 คำขอลบผู้เดินทาง (ธุรกรรมล้างเพศ) ∥ ถือเตียงแชร์ที่เหลือ (ผู้รอ 2 · ลบก่อน) ⇒ ถือได้ SHARE_NEEDS_SHOP UNKNOWN_SEX · เพศของการจองถูกล้าง · ไม่มี 40P01", async () => {
    const { p, d } = await shareDep("SAME_GENDER", true); const u = await berthOf(d, "S3", "ล่าง");
    const lines = [sl(p, d, [u], { a: 1 }, { sex: "F" })]; const qv = V(await qt(SC(), lines), "q");
    const ref = refs(okR(await tsoft("bookTripsNow", SC(), { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `n${hex(6)}`, booker: booker(), pay: { method: "PAY_LATER" }, passengers: [{ name: "ผู้เดินทาง X16", paxTypeId: p.adult }] }, {}), "จอง"))[0] ?? {};
    const pax = (await q<{ id: string }>(`SELECT id FROM "TripPassenger" WHERE "bookingId" = $1`, [ref.bookingId]))[0]?.id;
    const rq = V(await tsoft("recordPdpaRequest", SC(), { kind: "ERASE", passengerId: pax, idempotencyKey: `pq${hex(5)}` }), "record"); const DEPS = { del: async () => undefined };
    V(await tsoft("resolvePdpaRequest", SC(), { requestId: rq.requestId, expectedStatus: "RECEIVED", decision: "IN_PROGRESS" }, DEPS), "IN_PROGRESS");
    const b = await lockDep(d); let re: Rec = {}, rh: Rec = {};
    try { const pe = tsoft("resolvePdpaRequest", SC(), { requestId: rq.requestId, expectedStatus: "IN_PROGRESS", decision: "DONE" }, DEPS); await mustWait(b, 1); const ph = holdS(d, [await berthOf(d, "S3", "บน")], { sex: "F" }); await mustWait(b, 2); await release(b); re = await withTimeout(pe, 60_000, "erase"); rh = await withTimeout(ph, 60_000, "hold"); } finally { await release(b); }
    noDead(re, "erase"); noDead(rh, "hold"); okR(re, "ลบ"); eq(R(failR(rh, "SLOT_CLOSED", "ถือหลังล้าง", "SHARE_NEEDS_SHOP").details).why, "UNKNOWN_SEX", "why");
    eq((await unitCols(u)).shareSex, null, "ล้าง"); await binv(d);
  });
  await st2("X-4", "X17 เปลี่ยน T31 (ANY → SAME_GENDER ระดับรอบ) ∥ ถือแยกเตียง: ผลเป็นของค่าใดค่าหนึ่งชัดเจน (ok ไม่มีเพศ หรือ SHARE_NOT_READY) · ไม่มีเพศค้าง · ข้อคงที่", async () => {
    const { d } = await shareDep("ANY"); const u = await berthOf(d, "S4", "ล่าง");
    const [rs, rh] = await Promise.all([t31(d, "SAME_GENDER").then(() => ({ ok: true })).catch((e) => ({ ok: "THROW", e: errMsg(e) })), holdS(d, [u])]);
    noDead(rs as Rec, "t31"); noDead(rh, "hold"); ok(rh.ok === true || reasonOf(rh) === "SHARE_NOT_READY", `ถือ ${fmt(rh)}`); eq((await unitCols(u)).shareSex, null, "ไม่เก็บเพศ"); await binv(d);
  });
  await st2("X-5", "X18 เหมาเคบิน S5 ∥ แยกเตียง S5 (ANY · ผู้รอ 2) ⇒ สำเร็จหนึ่ง · อีกฝ่าย BERTH_TAKEN · ข้อคงที่", async () => {
    const { d } = await shareDep("ANY"); const b = await lockDep(d); let rs: Rec[] = [];
    try { const pa = hold(SC(), d, await ids(d, ["S5"])); await mustWait(b, 1); const pb = holdS(d, [await berthOf(d, "S5", "ล่าง")]); await mustWait(b, 2); await release(b); rs = await withTimeout(Promise.all([pa, pb]), 60_000, "X18"); } finally { await release(b); }
    judgeShare(rs, ["BERTH_TAKEN"], "X18"); await binv(d);
  });
  await st2("X-6", "X19 งานล้างหลังทริป ∥ บันทึกโอนคืนของการจองในรอบนั้น (ผู้รอ 2) ⇒ ไม่มี 40P01 · เพศล้าง · ข้อคงที่", async () => {
    const f = await femaleSold({ cabin: "S2" }); const pay = num(R(R((await bkRow(f.bookingId)).policySnapshot).totals).payableSatang);
    V(await tsoft("recordTripPayment", SC({ now: at(MIN) }), { bookingId: f.bookingId, amountSatang: pay, tender: "PROMPTPAY", idempotencyKey: `p${hex(6)}`, reference: `QCREF${hex(4)}` }), "รับเงิน");
    const ctx = SC({ now: at(2 * HOUR) }); const rq = V(await tsoft("requestTripRefund", ctx, { bookingId: f.bookingId, expectedVersion: num((await bkRow(f.bookingId)).version), reasonKind: "CUSTOMER", choice: "MONEY", reason: "ขอคืน", idempotencyKey: `r${hex(6)}` }), "request");
    if (rq.status === "QUOTED") V(await tsoft("decideTripRefund", ctx, { requestId: rq.requestId, decision: "APPROVE", idempotencyKey: `d${hex(6)}` }), "decide");
    const ends = new Date(String((await q<Rec>(`SELECT "endsAt" FROM "TripDeparture" WHERE id = $1`, [f.d]))[0]?.endsAt)).getTime();
    const b = await lockDep(f.d); let rx: Rec = {}, rp: Rec = {};
    try { const px = tsoft("executeTripRefund", ctx, { requestId: rq.requestId, idempotencyKey: `x${hex(6)}` }); await mustWait(b, 1); const pp = tsoft("runPdpaPurge", new Date(ends + HOUR), { tenantIds: [tA] }); await mustWait(b, 2); await release(b); rx = await withTimeout(px, 90_000, "x"); rp = await withTimeout(pp, 90_000, "purge"); } finally { await release(b); }
    noDead(rx, "refund"); noDead(rp, "purge"); eq(Object.values(await sexOf(f.d)).filter((x) => x !== null), [], "เพศล้าง"); await binv(f.d);
  });
  await st2("X-7", "X20 แยกเตียงสองตะกร้าไขว้รอบ [รอบ1 S1/ล่าง, รอบ2 S1/ล่าง] ∥ [รอบ2 S1/ล่าง, รอบ1 S1/ล่าง] (ANY · ผู้รอ 2) ⇒ สำเร็จหนึ่ง อีกฝ่าย BERTH_TAKEN · ไม่มี 40P01", async () => {
    const { v, p } = await fx(); const d1 = (await shareDep("ANY", false, { v, p })).d, d2 = (await shareDep("ANY", false, { v, p })).d;
    const x = sl(p, d1, [await berthOf(d1, "S1", "ล่าง")]), y = sl(p, d2, [await berthOf(d2, "S1", "ล่าง")]); const qa = V(await qt(SC(), [x, y]), "qa"), qb = V(await qt(SC(), [y, x]), "qb");
    const b = await blocker(`SELECT id FROM "TripDeparture" WHERE id = ANY($1::text[]) ORDER BY id FOR UPDATE`, [[d1, d2]]); let rs: Rec[] = [];
    try { const pa = holdB(SC(), [x, y], { q: qa }).then((h) => h.r); await mustWait(b, 1); const pb = holdB(SC(), [y, x], { q: qb }).then((h) => h.r); await mustWait(b, 2); await release(b); rs = await withTimeout(Promise.all([pa, pb]), 60_000, "X20"); } finally { await release(b); }
    judgeShare(rs, ["BERTH_TAKEN"], "X20"); await binv(d1); await binv(d2);
  });
  await st2("X-8", "X21 (A2-B1) งานลบผู้จองที่ทิ้ง (runPdpaPurge) ∥ รับเงินหลังหมดเวลา (acceptLatePayment) การจองเดียวกัน (ตัวขวางถือแถวการจอง · ผู้รอ 2) ⇒ ไม่มี 40P01 · ไม่ THROW · เพศไม่ค้าง", async () => {
    const { v } = await fx(); const p = await mkProd(v, { status: "ACTIVE" }); const { d } = await shareDep("SAME_GENDER", true, { v, p });
    const lines = [sl(p, d, [await berthOf(d, "S4", "ล่าง")], { a: 1 }, { sex: "F" })]; const qv = V(await qt(SC(), lines), "q");
    const ref = refs(okR(await tsoft("bookTripsNow", SC(), { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `n${hex(6)}`, booker: booker(), pay: { method: "PAY_NOW" } }, {}), "จอง"))[0] ?? {};
    const bid = String(ref.bookingId); sweepOk(await sweep(at(30 * MIN)), "กวาด"); const pay = num(R(R((await bkRow(bid)).policySnapshot).totals).payableSatang);
    const b = await blocker(`SELECT id FROM "TripBooking" WHERE id = $1 FOR UPDATE`, [bid]); let rl: Rec = {}, rp: Rec = {};
    try {
      const pl = fsoft(TR?.acceptLatePayment, "acceptLatePayment", OA(), { unitId: uA, bookingId: bid, expectedVersion: num((await bkRow(bid)).version), amountSatang: pay, tender: "TRANSFER", reference: `X21 ${hex(4)}`, idempotencyKey: `lt${hex(8)}` }, { now: at(HOUR) });
      await mustWait(b, 1); const pp = tsoft("runPdpaPurge", at(40 * 86_400_000), { tenantIds: [tA] }); await mustWait(b, 2); await release(b);
      rl = await withTimeout(pl, 90_000, "late"); rp = await withTimeout(pp, 90_000, "purge");
    } finally { await release(b); }
    noDead(rl, "late"); noDead(rp, "purge"); ok(rl.ok !== "THROW" && rp.ok !== "THROW", `ผล ${fmt([rl, rp])}`); eq(Object.values(await sexOf(d)).filter((x) => x !== null), [], "เพศไม่ค้าง"); await binv(d);
  });
  await st2("X-9", "X22 (A2-M1) REHOLD (hold F หมดเวลาแล้วกวาด) ∥ คนเพศ M ถือเตียงที่เหลือของเคบินเดียวกัน (ผู้รอ 2 · M เข้าคิวหลัง FAIL ของ REHOLD) ⇒ ได้ฝ่ายเดียวตามเพศ · ไม่มีห้องผสมเพศ · ไม่มี 40P01 · ข้อคงที่", async () => {
    const { p, d } = await shareDep("SAME_GENDER", true); const ua = await berthOf(d, "S5", "ล่าง"), ub = await berthOf(d, "S5", "บน");
    const h = await holdBOk(SC(), [sl(p, d, [ua], { a: 1 }, { sex: "F" })]); sweepOk(await sweep(at(16 * MIN)), "กวาด");
    const b = await lockDep(d); let rr: Rec = {}, rm: Rec = {};
    try { const pr = confirmB(h, { ctx: SC({ now: at(20 * MIN) }), onExpired: "REHOLD" }); await mustWait(b, 1); const pm = holdS(d, [ub], { sex: "M", ctx: SC({ now: at(20 * MIN) }) }); await mustWait(b, 2); await release(b); rr = await withTimeout(pr, 90_000, "rehold"); rm = await withTimeout(pm, 60_000, "M"); } finally { await release(b); }
    noDead(rr, "rehold"); noDead(rm, "M"); eq([rr.ok === true, rm.ok === true].filter(Boolean).length, 1, `ได้ฝ่ายเดียว ${fmt([rr, rm])}`);
    eq(new Set(Object.values(await sexOf(d)).filter((x) => x !== null)).size, 1, "ไม่ผสมเพศ"); await binv(d);
  });
  groupLine("X");

  // ═══════════════ T แยกร้าน · N ทางทัวร์ ═══════════════
  section("T", "แยกร้าน: บรรทัดแยกเตียงด้วยเตียงร้านอื่น");
  await st2("T-1", "ร้าน B ถือแยกเตียงด้วยเตียงของรอบร้าน A ⇒ NOT_FOUND · ไม่มีการเขียน", async () => {
    const { d } = await shareDep("ANY"); const s0 = await snap([d]);
    failR(await holdS(d, [await berthOf(d, "S1", "ล่าง")], { ctx: SCB() }), "NOT_FOUND", "ข้ามร้าน"); await sameSnap(s0, [d], "ข้ามร้าน");
  });
  groupLine("T");
  section("N", "ทางทัวร์: ผลและจำนวน SQL 8 ทางเท่าเดิม · I-6 ไม่แตะ");
  await st("N-1", "จำนวน SQL ทางสำเร็จบนรอบนับที่นั่ง (placeHold convertHold moveSold releaseHold returnSold extendHold holdTrips bookTripsNow) เท่าค่าหลัง a1b (วัดบนฐานก่อน a2) · ไม่มีคำสั่ง TripUnit", async () => {
    const { p } = await fx(); const d = await mkSeatDep(p, nextDate()), src = await mkSeatDep(p, nextDate(), { sold: 4 });
    await tsoft("placeHold", SC(), { departureId: d, qty: 1, idempotencyKey: key() }); await holdB(SC(), [tl(p, d, 1)]);
    const measure = async (f: () => Promise<Rec>) => { sqlLog.length = 0; logging = true; let r: Rec; try { r = await f(); } finally { logging = false; } return { n: sqlLog.length, tu: sqlLog.filter((x) => /"TripUnit"/.test(x)).length, r }; };
    const m: Record<string, { n: number; tu: number; r: Rec }> = {};
    m.placeHold = await measure(() => tsoft("placeHold", SC(), { departureId: d, qty: 1, idempotencyKey: key() }));
    m.convertHold = await measure(() => tsoft("convertHold", SC(), { holdId: String(R(m.placeHold?.r.value).holdId) }));
    m.moveSold = await measure(() => tsoft("moveSold", SC(), { fromDepartureId: src, toDepartureId: d, qty: 1 }));
    const h2 = String(V(await tsoft("placeHold", SC(), { departureId: d, qty: 1, idempotencyKey: key() }), "ถือ").holdId);
    m.releaseHold = await measure(() => tsoft("releaseHold", SC(), { holdId: h2, reason: "วัด SQL" }));
    m.returnSold = await measure(() => tsoft("returnSold", SC(), { departureId: src, qty: 1 }));
    const h3 = String(V(await tsoft("placeHold", SC(), { departureId: d, qty: 1, purpose: "SHOP_CONFIRM", idempotencyKey: key() }), "ถือ").holdId);
    m.extendHold = await measure(() => tsoft("extendHold", SC({ now: at(HOUR) }), { holdId: h3 }));
    const lq = [tl(p, d, 1)]; const qv = V(await qt(SC(), lq), "quote");
    m.holdTrips = await measure(async () => (await holdB(SC(), lq, { q: qv })).r); m.bookTripsNow = await measure(() => bookNowB(SC(), lq, { q: qv }));
    INFO.push(`N-1: SQL ${Object.entries(m).map(([k, x]) => `${k} ${x.n}`).join(" · ")}`);
    for (const [k, x] of Object.entries(m)) { eq([x.r.ok, x.tu], [true, 0], `${k}: ผล/TripUnit`); if ((tourSqlPins[k] ?? -1) >= 0) eq(x.n, tourSqlPins[k], `${k}: จำนวน SQL`); }
  });
  groupLine("N");

  // ═══════════════ R1 รอบแก้ r1 (ผู้สร้างเพิ่ม · มติผู้คุม 18 ธ.ค. 2569 · MINOR 1 · MINOR 2 ของ reviews/L1.4a2-code-review.md) ═══════════════
  section("R1", "รอบแก้ r1: ฟิลด์แชร์บนบรรทัดทัวร์ ⇒ VALIDATION (แฮชทัวร์เดิม) · cabin.share ตามสิทธิ์ดูผู้เดินทาง");
  await st2("R1-1", "(ก) MINOR 1: บรรทัดทัวร์ + confirmShare ⇒ quoteTrips/holdTrips VALIDATION fields confirmShare (ไม่มีการเขียน) · berthSex/extraBerthPaxTypeId บนบรรทัดทัวร์ ⇒ VALIDATION · ตะกร้าทัวร์ปกติ: SellBasket.requestHash = holdRequestHash สูตรเดิม (ไม่มีฟิลด์แชร์) ทุกไบต์", async () => {
    const { p } = await fx(); const d = await mkSeatDep(p, nextDate()); const s0 = await snap([d]);
    const tc = { ...tl(p, d, 1), confirmShare: true };
    const r1 = failR(await qt(SC(), [tc]), "VALIDATION", "quote ทัวร์ + confirmShare"); ok(strs(R(r1.details).fields).includes("confirmShare"), `fields ${fmt(r1)}`);
    const r2 = (await holdB(SC(), [tc], { q: { quoteId: "0".repeat(64), expiresAt: at(15 * MIN).toISOString() } })).r; failR(r2, "VALIDATION", "holdTrips ทัวร์ + confirmShare"); ok(strs(R(r2.details).fields).includes("confirmShare"), `fields ${fmt(r2)}`);
    failR(await qt(SC(), [{ ...tl(p, d, 1), berthSex: [{ unitId: "u1", sex: "F" }] }]), "VALIDATION", "quote ทัวร์ + berthSex");
    failR(await qt(SC(), [{ ...tl(p, d, 1), extraBerthPaxTypeId: p.adult }]), "VALIDATION", "quote ทัวร์ + extraBerthPaxTypeId");
    await sameSnap(s0, [d], "ปฏิเสธ");
    const lines = [tl(p, d, 1)]; const h = await holdBOk(SC(), lines);
    const hf = CAP?.holdRequestHash; if (typeof hf !== "function") throw new AssertFail("ไม่มี holdRequestHash");
    const want = (hf as AnyFn)({ op: "trips.hold.v1", quote: { lines }, quoteId: h.q.quoteId, priceOverrides: null, overrideApprovals: null });
    eq((await q<{ r: string }>(`SELECT "requestHash" AS r FROM "SellBasket" WHERE id = $1`, [h.v.basketId]))[0]?.r, want, "แฮชตะกร้าทัวร์");
  });
  await st2("R1-2", "(ค) MINOR 2: เคบิน S2 ผู้อยู่คนเดียวเพศ F (สวิตช์เปิด) · loadBerthMapVM ผู้ไม่มี canViewPassengers ⇒ cabin.share ไม่มี allowedSex/why/unknownSexOccupants (null/ไม่ใส่) แต่มี mode switchOn needsShop · ผู้มีสิทธิ์ได้ครบ (allowedSex F · unknownSexOccupants 0) · berth.shareSex ตามสิทธิ์", async () => {
    const { d } = await shareDep("SAME_GENDER", true); okR(await holdS(d, [await berthOf(d, "S2", "ล่าง")], { sex: "F" }), "F คนเดียว");
    const BMF = BMAP?.loadBerthMapVM; if (typeof BMF !== "function") throw new AssertFail("ไม่มี loadBerthMapVM");
    const vm = async (pax: boolean) => { const r = R(await (BMF as AnyFn)(SC(), { unitId: uA, departureId: d }, { canViewBookings: true, canViewPassengers: pax })); const v = asRec(r.value) ?? r; return asArr(v.decks).flatMap((x) => asArr(x.cabins)).find((c) => c.code === "S2") ?? {}; };
    const no = await vm(false), yes = await vm(true); const sn = R(no.share), sy = R(yes.share);
    eq([sn.allowedSex ?? null, sn.why ?? null, sn.unknownSexOccupants ?? null], [null, null, null], `ไม่มีสิทธิ์ ${fmt(sn)}`);
    eq([sn.mode, sn.switchOn, sn.needsShop], ["SAME_GENDER", true, false], "ไม่มีสิทธิ์: mode/switchOn/needsShop");
    eq([sy.allowedSex, sy.unknownSexOccupants, sy.needsShop, sy.switchOn], ["F", 0, false, true], `มีสิทธิ์ ${fmt(sy)}`);
    ok(asArr(no.berths).every((b) => b.shareSex === undefined) && asArr(yes.berths).some((b) => b.shareSex === "F"), "berth.shareSex ตามสิทธิ์");
  });
  groupLine("R1");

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
console.log(`\n===== QC TRIPS L1.4 a2 · แยกเตียง แชร์ จับคู่เพศ =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
