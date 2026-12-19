// QC — TRIPS L1.4 รอบ a1b · ขายเหมาเคบินที่หน้าร้านผ่านตะกร้า (STAFF + COUNTER) + ราคาเคบินจากเตียง + ถือเคบินหลายวัน + หลายประเภทเคบิน (acceptSplit)
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนมีโค้ด) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// ที่มา: ledger/trips-briefs/L1.4-current.md §3.0–§3.10 + มติผู้คุมรอบ 3–4 (รอบ 4 ชนะ) · reviews/L1.4-brief-review.md "รอบ a1b" (A1B-B1 · M1–M4 · a1b-m1…m8 · ผู้รอล็อกจริง)
// กลุ่ม: PC ตัวควบคุม (เขียวก่อนสร้าง: ฐาน · สองการเชื่อมต่อ · ตัวกลายพันธุ์ของตัวตรวจ · ทางทัวร์เดิม) · S รูปบรรทัด/ด่าน §3.2 ทุกเหตุ × ทางเข้า · C ช่องทาง (BERTH_CHANNEL_CLOSED)
//        P ราคาเคบินจากเตียง = ผลแกนจริง (loadPricingInput ไม่มีเตียง + cabinTypeId → resolveTripPrice) · H A1B-B1 (เตียงของบรรทัด = TripHold.unitIds · CABIN_CHANGED) · B ตะกร้าทางจริง
//        M A1B-M1 (acceptSplit · impacts) · K ถือหลายวัน (SHOP_CONFIRM · audit pax/payable · PRICE_CHANGED previous · เวลาจ่ายเริ่มใหม่) · R capacityRowsOf/reserveInTx/LOCK_ORDER
//        D สินค้า DRAFT + หน้าการจองด้วย token · G ตัวกวาด m-7 · X ผู้รอล็อกจริง · T แยกร้าน · N ทางทัวร์เดิม (ผล + จำนวน SQL) · EX เตียงเสริม · E ปิดท้าย
// ข้อคงที่ §1.1 I-1…I-5 ตรวจด้วย binv() (ตัวเดียวกับ l1.4a1a r2 · I-4 เคร่ง: SOLD ⇒ hold CONVERTED ของการจอง active) หลังทุกคำสั่งที่แตะรอบเตียง · ตัวกลายพันธุ์ของตัวตรวจ PC-4
// ข้อเงิน: เทียบผลแกนจริง (pricing-core.resolveTripPrice บนอินพุตของ loadPricingInput + cabinTypeId) ไม่คิดสูตรซ้ำ · ตัวควบคุมบวก P-1 (D ≠ S) · ตัวกลายพันธุ์ของตัวเทียบ PC-6
// "ยังไม่สร้าง" (NOTBUILT): st2 แดงแบบยังไม่สร้างจนกว่ามี liveaboard/berths.ts (resolveLineBerths) หรือ holdRequestSchema.acceptSplit — หลังนั้นของที่ขาด/ผิด = FAIL
// 🔴 ตะกร้าทางจริงแทน STAND-IN ของ l1.4a1a (ฟิกซ์เจอร์ STAND-IN ยังมีให้ใช้เป็นตัวควบคุมเท่านั้น) · ร้าน/เรือชั่วคราว slug `trips-l14a1b-*` ลบใน finally (GUC) · ไม่ยิงเครือข่าย · ไม่อ่าน .env
// r1 (ตรวจซ้ำหลังโค้ด a1b ef0752f2a · a1c 31bedd93e): +B-9 ตะกร้าผสมเงิน/ตัวนับ · +M-5 ไม่มีผลกระทบ ⇒ ผ่าน · +M-6 ผลกระทบทีละชนิด (มติ 1) · +X-8 X-9 สลับลำดับบรรทัด (มติ 2)
//        · +X-10 ลำดับล็อก 1a ก่อน 1c ของตะกร้า
// r2 (มติผู้คุมหลังผู้ตรวจโค้ด 0b289078c): N-3 ตรึงพฤติกรรมใหม่ (รอบเดียวเท่าเดิม · หลายรอบ = หมดก่อน) · +M-7 M-8 กฎกลุ่มที่หายตาม MJ-1 (ตัวควบคุมขั้นเดียว)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.4a1b.mts
//
// ═══════════════ สัญญาที่ข้อสอบอ่าน (OC-n = ใบไม่ชัด ผู้เขียนข้อสอบเลือกค่าที่ปลอดภัยที่สุด) ═══════════════
// SN-1 บรรทัดเตียง = lineSchema เดิม + wholeCabinIds (id VesselCabin ของผังที่รอบชี้) + unitIds (เตียงเสริม · id TripUnit) · คำขอ holdTrips/bookTripsNow/confirmTrips รับ acceptSplit: true · holdTrips รับ holdPurpose: "SHOP_CONFIRM"
// SN-2 MULTI_CABIN_SPLIT_REQUIRED: details.impacts = { bookings, repeatedFees[{extraId, name, basis, perBookingMinor, extraBookings, repeatedMinor}], groupRulesLost[{ruleId, kind, estimatedLostMinor, estimated:true}], promoSingleBooking }
//      ใบเสนอ (quoteTrips value) มี splitImpacts รูปเดียวกัน + warnings มี MULTI_CABIN_SEPARATE_BOOKINGS
// SN-3 PRICE_CHANGED ของตะกร้าที่ถือเตียง: details.previous = [{holdId, payableSatang}] + ใบเสนอใหม่ (details.quote · ชื่อช่องของใบเสนอใหม่ไม่ตรึง · OC-1)
// SN-4 audit trips.hold.place ของ hold เตียงในตะกร้า: after.pax = [[paxTypeId, qty]] · after.payableSatang = ยอดของบรรทัดในใบเสนอ
// SN-5 holdTrips value.expiresAt = min(expiresAt ของ hold ในตะกร้า) ทั้งทางสร้างและทางซ้ำ
// OC-2 ถือ S1 แล้วยืนยันด้วยบรรทัด D1: ใบ §3.5 ตรวจ HOLD_MISMATCH (field berths) ก่อน CABIN_CHANGED · คำสั่งผู้คุมเขียน CABIN_CHANGED ⇒ รับทั้งสอง (ไม่มีการเขียนตรึงเคร่ง)
// OC-3 D1 เหมา + unitIds เตียงเสริมของเคบินอื่น: ใบมีสองเหตุที่ตรง (BERTH_LINE_SHAPE · EXTRA_WITHOUT_CABIN) ⇒ รับทั้งสอง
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

const LABEL = "qc-trips-l1.4a1b";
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
const rid = (p: string) => `l14b${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-l14a1b-";
const EMAIL_PREFIX = "trips-l14a1b-";
const IDN_MARK = "QC-L14A1B";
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
  BUILT = typeof BER?.resolveLineBerths === "function" || "acceptSplit" in holdReqShape;
  console.log(`  ℹ️ สถานะ a1b: berths.resolveLineBerths ${typeof BER?.resolveLineBerths === "function" ? "มี" : "ไม่มี"} · holdRequestSchema.acceptSplit ${"acceptSplit" in holdReqShape ? "มี" : "ไม่มี"} · ตาราง ${DBOK ? "มี" : "ไม่มี"}`);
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

  // ═══════════════ PC ตัวควบคุม ═══════════════
  section("PC", "ตัวควบคุม: facade · สองการเชื่อมต่อ · ฟิกซ์เจอร์ราคา (ทัวร์/เคบินผ่านแกน) · ตัวกลายพันธุ์ของตัวตรวจข้อคงที่/ตัวเทียบเงิน · ลายนิ้วมือทัวร์");
  await st("PC-1", "facade/โมดูลที่ข้อสอบเรียกมีครบ (quoteTrips quoteTripLine loadPricingInput holdTrips confirmTrips bookTripsNow placeHold extendHold releaseHold runExpireHolds capacityRowsOf reserveInTx · pricing-core.resolveTripPrice priceFingerprint · capacity.holdBerthsForBasketInTx sweepDeparturesTx · deckplan publish/preview · public-booking findBookReservation loadBookDeparture)", () => {
    needSetup();
    const miss = ["quoteTrips", "quoteTripLine", "loadPricingInput", "holdTrips", "confirmTrips", "bookTripsNow", "placeHold", "extendHold", "releaseHold", "runExpireHolds", "capacityRowsOf", "reserveInTx", "loadCapacityPolicies"].filter((n) => typeof TR?.[n] !== "function");
    for (const n of ["resolveTripPrice", "priceFingerprint"]) if (typeof PCORE?.[n] !== "function") miss.push(`pricing-core.${n}`);
    for (const n of ["holdBerthsForBasketInTx", "sweepDeparturesTx", "convertHoldForBookingInTx"]) if (typeof CAP?.[n] !== "function") miss.push(`capacity.${n}`);
    for (const n of ["previewImpact", "publishVersion"]) if (typeof DPL?.[n] !== "function") miss.push(`deckplan.${n}`);
    for (const n of ["findBookReservation", "loadBookDeparture"]) if (typeof PUBB?.[n] !== "function") miss.push(`public-booking.${n}`);
    eq(miss, [], "ขาด");
  });
  await st("PC-2", "สองการเชื่อมต่อจริง: ตัวขวางถือแถวรอบ ⇒ อีกการเชื่อมต่อรอ (wait_event_type Lock · ผู้รอ 1)", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    const b = await lockDep(d); const o = await newClient();
    try { await o.query("BEGIN"); let done = false; const pr = o.query(`SELECT id FROM "TripDeparture" WHERE id = $1 FOR UPDATE`, [d]).then(() => { done = true; }); ok((await waitBlocked(await pidOf(b), 1)) === 1 && !done, "ไม่รอ"); await release(b); await pr; await o.query("ROLLBACK"); }
    finally { await release(b); await o.end().catch(() => undefined); }
  });
  await st("PC-3", "ฟิกซ์เจอร์ราคา: บรรทัดทัวร์ (รอบนับที่นั่ง) quoteTrips = ผลแกน (ADULT ฿1,000 ×2 + อุทยาน) · ผลแกนเคบิน D ≠ S (ราคาเคบินต่างจริง) · ผลแกนเคบิน E ⇒ PRICE_MISSING", async () => {
    const { v, p } = await fx(); const s = await mkSeatDep(p, nextDate()); const d = await mkBerthDep(v, p, nextDate());
    const q1 = V(await qt(SC(), [tl(p, s)]), "quoteTrips ทัวร์"); const core = await coreOf(SC(), tl(p, s), null);
    eq(num(R(R(q1.totals).payable).satang), num(R(core.totals).payableSatang), "ทัวร์ = แกน");
    const cD = await coreOf(SC(), tl(p, d), v.types.D ?? ""), cS = await coreOf(SC(), tl(p, d), v.types.S ?? ""), cE = await coreOf(SC(), tl(p, d), v.types.E ?? "");
    ok(num(R(cD.totals).payableSatang) > num(R(cS.totals).payableSatang), `D ${fmt(R(cD.totals).payableSatang)} S ${fmt(R(cS.totals).payableSatang)}`);
    priceMissing(cE, "E");
  });
  await st("PC-4", "ตัวกลายพันธุ์ของตัวตรวจข้อคงที่ (I-1 I-2 I-4): เตียง FREE มี holdId · HELD ไม่บวก held · SOLD ไม่มี hold ⇒ ถูกจับทุกตัว · คืนค่าแล้วผ่าน", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const u = (await unitsOf(d))[0]?.id ?? "";
    const mut = async (apply: string, revert: string, want: RegExp) => { await pool.query(apply, [u]); const b = await invOf(d); await pool.query(revert, [u]); ok(b.some((x) => want.test(x)), `ไม่จับ ${fmt(b)}`); };
    await mut(`UPDATE "TripUnit" SET "holdId" = 'qcfake' WHERE id = $1`, `UPDATE "TripUnit" SET "holdId" = NULL WHERE id = $1`, /^I-2/);
    await mut(`UPDATE "TripUnit" SET status = 'HELD', "holdId" = 'qcfake' WHERE id = $1`, `UPDATE "TripUnit" SET status = 'FREE', "holdId" = NULL WHERE id = $1`, /^I-1 HELD/);
    await mut(`WITH a AS (UPDATE "TripUnit" SET status = 'SOLD' WHERE id = $1 RETURNING "departureId") UPDATE "TripDeparture" SET sold = sold + 1 WHERE id IN (SELECT "departureId" FROM a)`, `WITH a AS (UPDATE "TripUnit" SET status = 'FREE' WHERE id = $1 RETURNING "departureId") UPDATE "TripDeparture" SET sold = sold - 1 WHERE id IN (SELECT "departureId" FROM a)`, /^I-4/);
    await binv(d, "หลังคืนค่า");
  });
  await st("PC-5", "ตัวกลายพันธุ์ของตัวเทียบเงิน: moneyView ต่างเมื่อยอดต่างแม้ 1 สตางค์ (เคบิน D เทียบ D+1) · เท่ากันเมื่อเหมือน", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const a = await coreOf(SC(), tl(p, d), v.types.D ?? "");
    const b = JSON.parse(JSON.stringify(a)) as Rec; R(b.totals).payableSatang = num(R(b.totals).payableSatang) + 1;
    eq([isDeepStrictEqual(moneyView(a), moneyView(b)), isDeepStrictEqual(moneyView(a), moneyView(JSON.parse(JSON.stringify(a)) as Rec))], [false, true], "ตัวเทียบ");
  });
  await st("PC-6", "ลายนิ้วมือทัวร์ทุกไบต์ (M2): quoteId ของบรรทัดทัวร์ = sha256(priceFingerprint(อินพุตแกน, ผลแกน)) — ไม่มีคีย์ cabin", async () => {
    const { p } = await fx(); const s = await mkSeatDep(p, nextDate()); const ln = tl(p, s);
    const q1 = V(await qt(SC(), [ln]), "quoteTrips");
    const li = R(await (PRC?.loadPricingInput as AnyFn)(SC(), ln, {})); const inp = R(li.value); const pr = R(R((PCORE?.resolveTripPrice as AnyFn)(inp)).value);
    const fp = String((PCORE?.priceFingerprint as AnyFn)(inp, pr));
    const { createHash } = await import("node:crypto");
    eq([q1.quoteId, "cabinTypeId" in inp], [createHash("sha256").update(fp).digest("hex"), false], "quoteId ทัวร์");
  });
  groupLine("PC");

  // ═══════════════ S รูปบรรทัด/ด่าน §3.2 ═══════════════
  section("S", "รูปบรรทัดเตียง · BERTH_REQUIRED · ตัวแก้เตียงทุกเหตุ × ทางเข้า · ลำดับเหตุ · แผงราคารอบ");
  await st2("S-1", "บรรทัดเหมาเคบิน D1 (2 ผู้ใหญ่) บนรอบเตียง: quoteTrips ok · quoteTripLine ok · ไม่มีการเขียน", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const s0 = await snap([d]);
    const ln = bl(p, d, [await cab(d, "D1")]);
    const qv = V(await qt(SC(), [ln]), "quoteTrips"); okR(await qtl(SC(), ln), "quoteTripLine"); await sameSnap(s0, [d], "ใบเสนอ");
    eq(num(R(R(qv.totals).payable).satang), num(R((await coreOf(SC(), ln, v.types.D ?? "")).totals).payableSatang), "ราคาเคบิน D (ไม่ใช่ราคาตั้งต่อคน)");
  });
  await st2("S-2", "BERTH_REQUIRED: บรรทัดไม่มีเตียงบนรอบเตียง ⇒ VALIDATION BERTH_REQUIRED ทุกทาง (quoteTrips · quoteTripLine · holdTrips · bookTripsNow) · ไม่มีการเขียน", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const s0 = await snap([d]); const ln = tl(p, d);
    failR(await qt(SC(), [ln]), "VALIDATION", "quoteTrips", "BERTH_REQUIRED"); failR(await qtl(SC(), ln), "VALIDATION", "quoteTripLine", "BERTH_REQUIRED");
    const fake = { quoteId: "0".repeat(64), expiresAt: at(15 * MIN).toISOString() };
    failR((await holdB(SC(), [ln], { q: fake })).r, "VALIDATION", "holdTrips", "BERTH_REQUIRED");
    failR(await bookNowB(SC(), [ln], { q: fake }), "VALIDATION", "bookTripsNow", "BERTH_REQUIRED"); await sameSnap(s0, [d], "BERTH_REQUIRED");
  });
  await st2("S-3", "บรรทัดเตียงบนรอบนับที่นั่ง ⇒ VALIDATION NOT_BERTH_MODE (quoteTrips · quoteTripLine)", async () => {
    const { v, p } = await fx(); const s = await mkSeatDep(p, nextDate()); const d = await mkBerthDep(v, p, nextDate());
    const ln = bl(p, s, [await cab(d, "D1")]);
    failR(await qt(SC(), [ln]), "VALIDATION", "quoteTrips", "NOT_BERTH_MODE"); failR(await qtl(SC(), ln), "VALIDATION", "quoteTripLine", "NOT_BERTH_MODE");
  });
  await st2("S-4", "รูปบรรทัด: D1 เหมา + unitIds เตียงหลักของ D2 ⇒ BERTH_LINE_SHAPE · D1 + เตียงเสริมของ F1 (เคบินที่ไม่เหมา) ⇒ BERTH_LINE_SHAPE|EXTRA_WITHOUT_CABIN (OC-3) · unitIds เตียงเสริม F1/x อย่างเดียว ⇒ EXTRA_WITHOUT_CABIN", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    const d2 = await ids(d, ["D2"]), x = await extraUnit(d, "F1");
    failR(await qt(SC(), [bl(p, d, [await cab(d, "D1")], { a: 4 }, { unitIds: d2 })]), "VALIDATION", "หลักของเคบินอื่น", "BERTH_LINE_SHAPE");
    const r = await qt(SC(), [bl(p, d, [await cab(d, "D1")], { a: 3 }, { unitIds: [x] })]); ok(r.ok === false && ["BERTH_LINE_SHAPE", "EXTRA_WITHOUT_CABIN"].includes(reasonOf(r)), `เสริมนอกเคบิน ${fmt(r)}`);
    failR(await qt(SC(), [bl(p, d, [], { a: 1 }, { unitIds: [x] })]), "VALIDATION", "เสริมอย่างเดียว", "EXTRA_WITHOUT_CABIN");
  });
  await st2("S-5", "เคบินไม่ใช่ของรอบ/ร้าน ⇒ NOT_FOUND: id เคบินของเรืออีกลำ · id ไม่มีจริง · id เคบินผังร่าง v2", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    const w = await mkVes("S5W"); const pw = await mkProd(w); const dw = await mkBerthDep(w, pw, nextDate());
    failR(await qt(SC(), [bl(p, d, [await cab(dw, "D1")])]), "NOT_FOUND", "เรืออีกลำ");
    failR(await qt(SC(), [bl(p, d, [rid("nocab")])]), "NOT_FOUND", "ไม่มีจริง");
  });
  await st2("S-6", "ประเภทเคบิน > 1 ในบรรทัด (D1 + S1) ⇒ VALIDATION MIXED_CABIN_TYPES · D1 + D2 (ประเภทเดียว · 4 คน) ⇒ ok", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    failR(await qt(SC(), [bl(p, d, await cabs(d, ["D1", "S1"]), { a: 4 })]), "VALIDATION", "D1+S1", "MIXED_CABIN_TYPES");
    okR(await qt(SC(), [bl(p, d, await cabs(d, ["D1", "D2"]), { a: 4 })]), "D1+D2");
  });
  await st2("S-7", "จำนวนคน: D1 + 3 ผู้ใหญ่ ⇒ BERTH_PAX_MISMATCH {nBeds 2, nPax 3} · 1 ผู้ใหญ่ ⇒ BERTH_PAX_MISMATCH (ไม่มีพักเดี่ยว) · 2 ผู้ใหญ่ + ทารก 1 ⇒ ok (ทารกไม่กินเตียง) · ผู้ใหญ่ 1 + เด็ก 1 ⇒ ok", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const c1 = await cab(d, "D1");
    const r = failR(await qt(SC(), [bl(p, d, [c1], { a: 3 })]), "VALIDATION", "3 คน", "BERTH_PAX_MISMATCH"); eq([R(r.details).nBeds, R(r.details).nPax], [2, 3], "details");
    failR(await qt(SC(), [bl(p, d, [c1], { a: 1 })]), "VALIDATION", "1 คน", "BERTH_PAX_MISMATCH");
    okR(await qt(SC(), [bl(p, d, [c1], { a: 2, i: 1 })]), "ทารก"); okR(await qt(SC(), [bl(p, d, [c1], { a: 1, c: 1 })]), "ผู้ใหญ่+เด็ก");
  });
  await st2("S-8", "ลำดับเหตุ (a1b-m1): สินค้า DRAFT + ผู้กระทำ PUBLIC + บรรทัดเตียง ⇒ NOT_FOUND (ไม่บอกว่ารอบเป็นเตียง) · บรรทัดไม่มีเตียง PUBLIC ⇒ NOT_FOUND เช่นกัน · ผู้เรียกส่ง cabinTypeId เองในบรรทัด ⇒ VALIDATION (LINE strict)", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    failR(await qt(PUB(), [bl(p, d, [await cab(d, "D1")])]), "NOT_FOUND", "DRAFT เตียง"); failR(await qt(PUB(), [tl(p, d)]), "NOT_FOUND", "DRAFT ไม่มีเตียง");
    // ตัวควบคุมที่ทำให้ข้อนี้กัด: สินค้าเดียวกันเมื่อ ACTIVE ⇒ เหตุเตียงจริงโผล่ (BERTH_CHANNEL_CLOSED) — NOT_FOUND ข้างบนมาจากด่านสินค้าที่มาก่อน
    // ORACLE-EDIT L1.5 a1a (ผู้คุมอนุมัติ 19 ธ.ค. 2569 · SN-2): PUBLIC+WEB เหมาเคบินเปิดแล้ว ⇒ ตัวควบคุม "ช่องปิด" = PUBLIC บรรทัด BERTH (S1 เตียงเดียว) และ PUBLIC+LIFF เหมา D1 — ทั้งคู่ยัง BERTH_CHANNEL_CLOSED
    await setProdStatus(p, "ACTIVE"); try {
      failR(await qt(PUB(), [bl(p, d, [], { a: 1 }, { unitIds: (await ids(d, ["S1"])).slice(0, 1) })]), "SLOT_CLOSED", "ACTIVE เตียง PUBLIC BERTH", "BERTH_CHANNEL_CLOSED");
      failR(await qt(SC({ ch: "LIFF", actor: { kind: "PUBLIC", clientKey: `ck${hex()}` } }), [bl(p, d, [await cab(d, "D1")])]), "SLOT_CLOSED", "ACTIVE เตียง PUBLIC+LIFF", "BERTH_CHANNEL_CLOSED");
    } finally { await setProdStatus(p, "DRAFT"); }
    const r = await qt(SC(), [{ ...bl(p, d, [await cab(d, "D1")]), cabinTypeId: v.types.S }]); ok(r.ok === false && r.code === "VALIDATION", `cabinTypeId จากผู้เรียก ${fmt(r)}`);
  });
  await st2("S-9", "แผงราคารอบ: loadPricingInput บนรอบเตียงโดยไม่มีเตียง ⇒ ok ไม่มีคีย์ cabinTypeId (ไม่ใช่ BERTH_REQUIRED · departure-screens) · placeHold ไม่มี unitIds บนรอบเตียง ⇒ SLOT_CLOSED BERTH_MODE เดิม", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    const li = R(await (PRC?.loadPricingInput as AnyFn)(SC(), tl(p, d), {})); eq([li.ok, "cabinTypeId" in R(li.value)], [true, false], `loadPricingInput ${fmt(li).slice(0, 120)}`);
    berthClosed(await tsoft("placeHold", SC(), { departureId: d, qty: 2, idempotencyKey: key() }), "placeHold ไม่มีเตียง");
    // ตัวควบคุมที่ทำให้ข้อนี้กัดตอนสร้าง: บรรทัดเดียวกันใน quoteTrips ต้องเป็น BERTH_REQUIRED (ไม่ใช่ราคาตั้ง)
    failR(await qt(SC(), [tl(p, d)]), "VALIDATION", "quoteTrips บรรทัดเดียวกัน", "BERTH_REQUIRED");
  });
  groupLine("S");

  // ═══════════════ C ช่องทาง ═══════════════
  section("C", "บรรทัดเตียงเปิดเฉพาะ STAFF + COUNTER · อื่น ⇒ SLOT_CLOSED BERTH_CHANNEL_CLOSED ทุกทางเข้า · ไม่มีการเขียน");
  const AG = (): Rec => SC({ ch: "AGENT_PORTAL", actor: { kind: "AGENT", agentAccountId: rid("acc"), agentUserId: "agu_qc" } });
  const SYS = (): Rec => SC({ actor: { kind: "SYSTEM", job: "qc.l14b" } });
  await st2("C-1", "quoteTrips + quoteTripLine บนสินค้า ACTIVE (STAND-IN ให้ผ่านด่านสินค้า): STAFF+WEB · STAFF+POS · PUBLIC+WEB · SYSTEM · AGENT ⇒ BERTH_CHANNEL_CLOSED · ตัวควบคุม STAFF+COUNTER ⇒ ok", async () => {
    const { v } = await fx(); const p = await mkProd(v, { status: "ACTIVE" }); const d = await mkBerthDep(v, p, nextDate()); const ln = bl(p, d, [await cab(d, "D1")]);
    // ORACLE-EDIT L1.5 a1a (ผู้คุมอนุมัติ 19 ธ.ค. 2569 · SN-2): PUBLIC+WEB เหมาเคบินย้ายออกจากลูปปิด ⇒ ยืนยัน ok แยก (ด้านล่าง) · ช่องอื่นในลูปคงเดิม
    for (const [n, c] of [["STAFF+WEB", SC({ ch: "WEB" })], ["STAFF+POS", SC({ ch: "POS" })], ["SYSTEM", SYS()], ["AGENT", AG()]] as const) {
      failR(await qt(c, [ln]), "SLOT_CLOSED", `quoteTrips ${n}`, "BERTH_CHANNEL_CLOSED"); failR(await qtl(c, ln), "SLOT_CLOSED", `quoteTripLine ${n}`, "BERTH_CHANNEL_CLOSED");
    }
    okR(await qt(SC(), [ln]), "STAFF+COUNTER");
    okR(await qt(PUB(), [ln]), "PUBLIC+WEB WHOLE quoteTrips (SN-2)"); okR(await qtl(PUB(), ln), "PUBLIC+WEB WHOLE quoteTripLine (SN-2)");
  });
  await st2("C-2", "holdTrips/bookTripsNow ของ STAFF ช่อง WEB ⇒ BERTH_CHANNEL_CLOSED · ไม่มีตะกร้า/hold/การจอง", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const ln = bl(p, d, [await cab(d, "D2")]); const s0 = await snap([d]);
    const fake = { quoteId: "0".repeat(64), expiresAt: at(15 * MIN).toISOString() };
    failR((await holdB(SC({ ch: "WEB" }), [ln], { q: fake })).r, "SLOT_CLOSED", "holdTrips WEB", "BERTH_CHANNEL_CLOSED");
    failR(await bookNowB(SC({ ch: "WEB" }), [ln], { q: fake }), "SLOT_CLOSED", "bookTripsNow WEB", "BERTH_CHANNEL_CLOSED"); await sameSnap(s0, [d], "ช่องทาง");
  });
  await st2("C-3", "เข็มขัด a1b-m2: placeHold เตียง PUBLIC (สินค้า ACTIVE) ⇒ BERTH_CHANNEL_CLOSED · STAFF+WEB ⇒ BERTH_CHANNEL_CLOSED · holdBerthsForBasketInTx ctx PUBLIC/WEB ⇒ BERTH_CHANNEL_CLOSED · ไม่มีการเขียน · ตัวควบคุม STAFF+COUNTER placeHold ok", async () => {
    const { v } = await fx(); const p = await mkProd(v, { status: "ACTIVE" }); const d = await mkBerthDep(v, p, nextDate()); const s3 = await ids(d, ["S3"]); const s0 = await snap([d]);
    failR(await hold(PUB(), d, s3, { capKey: `basket:${hex(16)}` }), "SLOT_CLOSED", "placeHold PUBLIC", "BERTH_CHANNEL_CLOSED");
    failR(await hold(SC({ ch: "WEB" }), d, s3), "SLOT_CLOSED", "placeHold STAFF+WEB", "BERTH_CHANNEL_CLOSED");
    for (const [n, c] of [["PUBLIC", PUB()], ["STAFF+WEB", SC({ ch: "WEB" })]] as const) {
      const r = await inTx((tx) => (CAP?.holdBerthsForBasketInTx as AnyFn)(tx, c, { departureId: d, unitIds: s3, holdId: rid("th"), expectCabinTypeId: v.types.S }) as Promise<unknown>);
      failR(r, "SLOT_CLOSED", `holdBerthsForBasketInTx ${n}`, "BERTH_CHANNEL_CLOSED");
    }
    await sameSnap(s0, [d], "เข็มขัด"); await holdOk(SC(), d, s3); await binv(d);
  });
  await st2("C-4", "capacityRowsOf ของบรรทัดเตียงสำหรับผู้ที่ไม่ใช่ STAFF+COUNTER ⇒ [] · reserveInTx (STAFF+WEB) ด้วย intent unitIds ⇒ BERTH_CHANNEL_CLOSED", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const ln = bl(p, d, [await cab(d, "S4")]);
    const rows = async (c: Rec) => { const r = await (trf("capacityRowsOf") as AnyFn)(c, ln); return Array.isArray(r) ? r : asArr(R(r).value); };
    eq([(await rows(SC({ ch: "WEB" }))).length, (await rows(PUB())).length], [0, 0], "ไม่ใช่ COUNTER ⇒ []");
    const good = await rows(SC());
    const r = await inTx((tx) => trf("reserveInTx")(tx, SC({ ch: "WEB" }), good, { op: "HOLD", qtyPublic: 2, qtyAllot: 0, unitIds: good.filter((x) => R(x).table === "TripUnit").map((x) => R(x).id) }) as Promise<unknown>);
    failR(r, "SLOT_CLOSED", "reserveInTx WEB", "BERTH_CHANNEL_CLOSED");
  });
  groupLine("C");

  // ═══════════════ P ราคาเคบินจากเตียง ═══════════════
  section("P", "ราคาเคบินจากเตียง = ผลแกนจริง (cabinTypeId จากเตียง) · เตียงเสริม = หนึ่งคน · M3 ทุกระดับ · PRICE_MISSING");
  await st2("P-1", "D1 (2 ผู้ใหญ่) = แกน(cabin D) ทุกบรรทัดยอด/VAT/อุทยาน · S1 = แกน(cabin S) · D ≠ S (ตัวควบคุมบวก) · บรรทัดใบเสนอ = items ของแกน", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    for (const [code, t] of [["D1", "D"], ["S1", "S"]] as const) {
      const ln = bl(p, d, [await cab(d, code)]);
      const got = R(V(await qtl(SC(), ln), `quoteTripLine ${code}`)); const want = await coreOf(SC(), ln, v.types[t] ?? "");
      eq(moneyView(got), moneyView(want), `${code} = แกน cabin ${t}`);
      const q1 = V(await qt(SC(), [ln]), "quoteTrips"); eq(num(R(R(q1.totals).payable).satang), num(R(want.totals).payableSatang), `${code} quoteTrips payable`);
    }
    const a = R(V(await qtl(SC(), bl(p, d, [await cab(d, "D1")])), "D1")), b = R(V(await qtl(SC(), bl(p, d, [await cab(d, "S1")])), "S1"));
    ok(num(R(a.totals).payableSatang) !== num(R(b.totals).payableSatang), "D = S (ราคาเคบินไม่ถูกใช้)");
  });
  await st2("P-2", "เตียงเสริม = หนึ่งคน (มติรอบ 3 OQ-B3): F1 เหมา + F1/x (3 ผู้ใหญ่) = แกน(cabin D · 3 คน) — ค่าอุทยาน qty 3 · VAT · ปัดเศษ ตามแกน · F1 ไม่มีเสริม (2 คน) = แกน(D · 2 คน)", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const f1 = await cab(d, "F1"), x = await extraUnit(d, "F1");
    const ln3 = bl(p, d, [f1], { a: 3 }, { unitIds: [x] }), ln2 = bl(p, d, [f1], { a: 2 });
    eq(moneyView(R(V(await qtl(SC(), ln3), "F1+x"))), moneyView(await coreOf(SC(), ln3, v.types.D ?? "")), "F1+x = แกน 3 คน");
    eq(moneyView(R(V(await qtl(SC(), ln2), "F1"))), moneyView(await coreOf(SC(), ln2, v.types.D ?? "")), "F1 = แกน 2 คน");
    const park = asArr(R(V(await qtl(SC(), ln3), "F1+x")).items).find((i) => i.kind === "EXTRA" && String(i.itemRef ?? "").includes(p.park)); eq(num(park?.qty), 3, "ค่าอุทยาน 3 คน");
  });
  await st2("P-3", "M3 ทุกระดับ: แถวราคาเคบิน D เฉพาะรอบนี้ (departureId) ⇒ ใบเสนอใช้แถวนั้น = แกน · รอบอื่นยังราคาฐาน · เคบินประเภท E (ไม่มีแถว) ⇒ PRICE_MISSING (ไม่ตกไปใช้แถวทั่วไป)", async () => {
    const v = await mkVes("P3", { spec: SPEC08.map((c) => (c.code === "D4" ? { ...c, type: "E" } : c)) }); const p = await mkProd(v);
    const d = await mkBerthDep(v, p, nextDate()), e = await mkBerthDep(v, p, nextDate());
    await insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: tA, unitId: uA, productId: p.id, optionId: null, paxTypeId: null, cabinTypeId: v.types.D, seasonId: null, departureId: d, currency: "THB", amountMinor: 3_590_000, weekdayMask: null, priority: 0, updatedAt: nowD() });
    for (const dep of [d, e]) { const ln = bl(p, dep, [await cab(dep, "D1")]); eq(moneyView(R(V(await qtl(SC(), ln), "D1"))), moneyView(await coreOf(SC(), ln, v.types.D ?? "")), `รอบ ${dep === d ? "มีแถวรายรอบ" : "ฐาน"}`); }
    const a = R(V(await qtl(SC(), bl(p, d, [await cab(d, "D1")])), "d")), b = R(V(await qtl(SC(), bl(p, e, [await cab(e, "D1")])), "e")); ok(num(R(a.totals).payableSatang) > num(R(b.totals).payableSatang), "แถวรายรอบไม่ถูกใช้");
    priceMissing(await qtl(SC(), bl(p, d, [await cab(d, "D4")])), "ประเภท E");
  });
  await st2("P-4", "ใบเสนอเตียงเท่ากันทุกทาง: quoteTrips(2 บรรทัด D1 + S2 คนละรอบ) totals = Σ แกนรายบรรทัด · ลายนิ้วมือมีเคบิน (quoteId ≠ บรรทัดเดียวกันที่ไม่มีเตียง)", async () => {
    const { v, p } = await fx(); const d1 = await mkBerthDep(v, p, nextDate()), d2 = await mkBerthDep(v, p, nextDate());
    const l1 = bl(p, d1, [await cab(d1, "D1")]), l2 = bl(p, d2, [await cab(d2, "S2")]);
    const qv = V(await qt(SC(), [l1, l2]), "quoteTrips");
    const sum = num(R((await coreOf(SC(), l1, v.types.D ?? "")).totals).payableSatang) + num(R((await coreOf(SC(), l2, v.types.S ?? "")).totals).payableSatang);
    eq(num(R(R(qv.totals).payable).satang), sum, "Σ แกน");
  });
  groupLine("P");

  // ═══════════════ B ตะกร้าทางจริง ═══════════════
  section("B", "holdTrips/confirmTrips/bookTripsNow ทางจริง (แทน STAND-IN) · I-1…I-5 หลังทุกคำสั่ง");
  await st2("B-1", "holdTrips STAFF เหมา D1 ⇒ ตะกร้า + hold PAYMENT · TripHold.unitIds = เตียงหลัก D1 (A1B-B1) · qtyPublic 2 · เตียง HELD · held +2 · value.expiresAt = expiresAt ของ hold (SN-5) · ข้อคงที่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const want = await ids(d, ["D1"]);
    const h = await holdBOk(SC(), [bl(p, d, [await cab(d, "D1")])]); const hs = await holdsOfBasket(h.v.basketId);
    eq([hs.length, hs[0]?.purpose, sorted(strs(hs[0]?.unitIds)), num(hs[0]?.qtyPublic), (await counters(d))[2]], [1, "PAYMENT", sorted(want), 2, 2], "hold");
    eq(new Date(String(h.v.expiresAt)).getTime(), new Date(String(hs[0]?.expiresAt)).getTime(), "expiresAt = ของ hold");
    eq((await unitsOf(d)).filter((u) => want.includes(u.id)).map((u) => [u.status, u.holdId]), want.map(() => ["HELD", hs[0]?.id]), "เตียง"); await binv(d);
  });
  await st2("B-2", "holdTrips → confirmTrips (PAY_LATER · ใบเสนอใหม่เคบินเดิม) ⇒ CONFIRMED · เตียง SOLD ผูก hold + bookingItemId ของการจอง · sold +2 held −2 · ข้อคงที่ (คู่ทางจริงของ PC-5/R-1 l1.4a1a)", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const want = await ids(d, ["D2"]);
    const h = await holdBOk(SC(), [bl(p, d, [await cab(d, "D2")])]); const r = await confirmB(h);
    const ref = refs(okR(r, "confirmTrips"))[0] ?? {}; eq(ref.status, "CONFIRMED", "สถานะ");
    const items = (await q<{ id: string }>(`SELECT id FROM "TripBookingItem" WHERE "bookingId" = $1 AND active AND kind = 'SEAT'`, [ref.bookingId])).map((x) => x.id);
    ok((await unitsOf(d)).filter((u) => want.includes(u.id)).every((u) => u.status === "SOLD" && items.includes(String(u.bookingItemId))), "เตียงผูกบรรทัด");
    eq((await counters(d)).slice(1, 3), [2, 0], "ตัวนับ"); await binv(d);
  });
  await st2("B-3", "bookTripsNow เหมา S3 (PAY_LATER) ⇒ CONFIRMED · เตียง SOLD ผูกบรรทัด · ข้อคงที่ · PAY_NOW ⇒ HOLD เตียง HELD ไม่มี bookingItemId", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    const r = await bookNowB(SC(), [bl(p, d, [await cab(d, "S3")])]); eq(refs(okR(r, "bookTripsNow")).map((x) => x.status), ["CONFIRMED"], "PAY_LATER");
    ok((await unitsOf(d)).filter((u) => u.cab === "S3").every((u) => u.status === "SOLD" && u.bookingItemId !== null), "S3 SOLD"); await binv(d, "PAY_LATER");
    const r2 = await bookNowB(SC(), [bl(p, d, [await cab(d, "S4")])], { pay: "PAY_NOW" }); eq(refs(okR(r2, "PAY_NOW")).map((x) => x.status), ["HOLD"], "PAY_NOW");
    ok((await unitsOf(d)).filter((u) => u.cab === "S4").every((u) => u.status === "HELD" && u.bookingItemId === null), "S4 HELD"); await binv(d, "PAY_NOW");
  });
  await st2("B-4", "ตะกร้าผสม: [รอบ1 D1 · รอบ2 S1 · รอบนับที่นั่ง 2 คน] ⇒ hold 3 ตัว · ทัวร์ held +2 ตามเดิม · ยืนยัน ⇒ 3 การจอง basketId ร่วม · ข้อคงที่ทั้งสองรอบเตียง · ทัวร์ sold 2", async () => {
    const { v, p } = await fx(); const d1 = await mkBerthDep(v, p, nextDate()), d2 = await mkBerthDep(v, p, nextDate()), s = await mkSeatDep(p, nextDate());
    const h = await holdBOk(SC(), [bl(p, d1, [await cab(d1, "D1")]), bl(p, d2, [await cab(d2, "S1")]), tl(p, s)]);
    eq([(await holdsOfBasket(h.v.basketId)).length, (await counters(s))[2]], [3, 2], "hold/ทัวร์"); await binv(d1); await binv(d2);
    const r = await confirmB(h); eq(refs(okR(r, "confirm")).length, 3, "3 การจอง"); eq((await basketRows(h.v.basketId)).length, 3, "basketId ร่วม");
    eq((await counters(s))[1], 2, "ทัวร์ sold"); await binv(d1, "หลังยืนยัน"); await binv(d2, "หลังยืนยัน");
  });
  await st2("B-5", "สองบรรทัดเคบินเดียวกันในตะกร้า (D3 ซ้ำ) ⇒ ปฏิเสธ (ok:false) · ไม่มีตะกร้า/hold/เตียงค้าง", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const ln = bl(p, d, [await cab(d, "D3")]); const s0 = await snap([d]);
    const h = await holdB(SC(), [ln, ln]); ok(h.r.ok === false && !(h.r.code === "SLOT_CLOSED" && reasonOf(h.r) === "BERTH_MODE"), `เคบินซ้ำ ${fmt(h.r)}`); await sameSnap(s0, [d], "เคบินซ้ำ"); await binv(d);
  });
  await st2("B-6", "ก้อนกลางล้ม ⇒ ย้อนทั้งตะกร้า: [D1 · S1 (ถูกถือแล้ว) · S2] ⇒ BERTH_TAKEN · D1 และ S2 ยัง FREE · ไม่มีตะกร้า/hold ใหม่ · held เท่าเดิม", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); await holdOk(SC(), d, await ids(d, ["S1"])); const s0 = await snap([d]);
    const h = await holdB(SC(), [bl(p, d, [await cab(d, "D1")]), bl(p, d, [await cab(d, "S1")]), bl(p, d, [await cab(d, "S2")])]);
    taken(h.r, "ก้อนกลาง"); await sameSnap(s0, [d], "ย้อนทั้งหมด"); await binv(d);
  });
  await st2("B-7", "แถว 1c > 50 ต่อตะกร้า (เพดาน 50 แถว/การเรียก ⇒ แบ่งก้อน): เรือ 30 เคบิน S · สองบรรทัด × 13 เคบิน (52 เตียง) ⇒ ok · held 52 · ข้อคงที่", async () => {
    needSetup(); const v = await mkVes("B7", { spec: Array.from({ length: 30 }, (_, i) => cS(`S${pad(i + 1, 2)}`)) }); const p = await mkProd(v); const d = await mkBerthDep(v, p, nextDate());
    const codes = Array.from({ length: 26 }, (_, i) => `S${pad(i + 1, 2)}`);
    const h = await holdBOk(SC(), [bl(p, d, await cabs(d, codes.slice(0, 13)), { a: 26 }), bl(p, d, await cabs(d, codes.slice(13)), { a: 26 })]);
    eq([(await holdsOfBasket(h.v.basketId)).length, (await counters(d))[2]], [2, 52], "ถือ 52"); await binv(d);
  });
  await st2("B-8", "REHOLD ทางจริง (คู่ของ R-1 l1.4a1a): hold ตะกร้าหมดเวลา (ยังไม่กวาด) → confirmTrips REHOLD ⇒ CONFIRMED · hold ใหม่ unitIds = ชุดเดิม · ข้อคงที่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const want = await ids(d, ["D4"]);
    const h = await holdBOk(SC(), [bl(p, d, [await cab(d, "D4")])]);
    const r = await confirmB(h, { ctx: SC({ now: at(20 * MIN) }), onExpired: "REHOLD" }); const ref = refs(okR(r, "REHOLD"))[0] ?? {};
    const nh = (await q<Rec>(`SELECT "unitIds" FROM "TripHold" WHERE "bookingId" = $1 AND status = 'CONVERTED'`, [ref.bookingId]))[0];
    eq(sorted(strs(nh?.unitIds)), sorted(want), "ชุดเดิม"); await binv(d);
  });
  await st2("B-9", "r1 ตะกร้าผสม [รอบเตียง D3 · รอบนับที่นั่ง 2 คน] ยืนยัน PAY_LATER ⇒ 2 การจอง · ยอดแต่ละการจอง = ยอดบรรทัดในใบเสนอ (snapshot payable) · Σ = ใบเสนอ · ฝั่งเตียง sold +2 เตียง SOLD ผูกบรรทัด · ฝั่งทัวร์ sold +2 held 0 · ข้อคงที่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()), s = await mkSeatDep(p, nextDate());
    const h = await holdBOk(SC(), [bl(p, d, [await cab(d, "D3")]), tl(p, s)]); const qv = V(await qt(SC(), h.lines), "ใบเสนอ");
    const rs = refs(okR(await confirmB(h, { q: qv }), "ยืนยัน")); eq(rs.length, 2, "2 การจอง");
    const per = await q<Rec>(`SELECT "departureId", ("policySnapshot"->'totals'->>'payableSatang')::int AS pay FROM "TripBooking" WHERE "basketId" = $1`, [h.v.basketId]);
    eq([num(per.find((x) => x.departureId === d)?.pay), num(per.find((x) => x.departureId === s)?.pay)], [quoteLinePayable(qv, 0), quoteLinePayable(qv, 1)], "ยอดต่อการจอง = บรรทัดใบเสนอ");
    eq(per.reduce((a, x) => a + num(x.pay), 0), num(R(R(qv.totals).payable).satang), "Σ = ใบเสนอ");
    eq([(await counters(d)).slice(1, 3), (await counters(s)).slice(1, 3)], [[2, 0], [2, 0]], "ตัวนับสองฝั่ง");
    ok((await unitsOf(d)).filter((u) => u.cab === "D3").every((u) => u.status === "SOLD" && u.bookingItemId !== null), "เตียง SOLD ผูกบรรทัด"); await binv(d);
  });
  groupLine("B");

  // ═══════════════ H A1B-B1 ═══════════════
  section("H", "A1B-B1: เตียงของบรรทัด = TripHold.unitIds (ตอนเตรียม + ใต้ล็อก) · cabinTypeId ตอนถือ/ยืนยัน = ที่คิดราคา");
  await st2("H-1", "ถือ S1 แล้วยืนยันด้วยใบเสนอของ D1 (จำนวนคนเท่ากัน) ⇒ ปฏิเสธ HOLD_MISMATCH(berths)|PRICE_CHANGED CABIN_CHANGED (OC-2) · ไม่มีการจอง · hold ACTIVE · S1 ยัง HELD · D1 ยัง FREE", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    const h = await holdBOk(SC(), [bl(p, d, [await cab(d, "S1")])]); const s0 = await snap([d]);
    const r = await confirmB(h, { lines: [bl(p, d, [await cab(d, "D1")])] });
    ok(r.ok === false && ((r.code === "VALIDATION" && reasonOf(r) === "HOLD_MISMATCH") || (r.code === "PRICE_CHANGED" && reasonOf(r) === "CABIN_CHANGED")), `ผล ${fmt(r)}`);
    await sameSnap(s0, [d], "ยืนยันผิดเคบิน"); eq((await holdsOfBasket(h.v.basketId))[0]?.status, "ACTIVE", "hold"); await binv(d);
  });
  await st2("H-2", "HOLD_MISMATCH field berths ตอนเตรียม: ถือ D1+D2 (บรรทัดเดียว) แล้วยืนยันด้วยบรรทัด D1+D3 (ประเภทเดียวกัน · คนเท่ากัน) ⇒ VALIDATION HOLD_MISMATCH details.field berths · ไม่มีการเขียน", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    const h = await holdBOk(SC(), [bl(p, d, await cabs(d, ["D1", "D2"]), { a: 4 })]); const s0 = await snap([d]);
    const r = failR(await confirmB(h, { lines: [bl(p, d, await cabs(d, ["D1", "D3"]), { a: 4 })] }), "VALIDATION", "เคบินต่างประเภทเดียว", "HOLD_MISMATCH");
    eq(R(r.details).field, "berths", "field"); await sameSnap(s0, [d], "HOLD_MISMATCH");
  });
  await st2("H-3", "ใต้ล็อก (ตัวควบคุม · ผู้รอล็อกจริง): confirmTrips ผ่านการเตรียมแล้วรอ 1a (ตัวขวาง) → แก้ TripHold.unitIds ตรงฐานเป็นเตียง D4 → ปล่อย ⇒ VALIDATION HOLD_MISMATCH · ไม่มีการจอง · คืนค่าแล้วยืนยันได้", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    const h = await holdBOk(SC(), [bl(p, d, [await cab(d, "D3")])]); const hid = strs(h.v.holdIds)[0] ?? ""; const orig = strs((await holdRow(hid)).unitIds); const d4 = await ids(d, ["D4"]);
    const bl2 = await lockDep(d); let r: Rec = {};
    try {
      const pr = confirmB(h); await mustWait(bl2, 1);
      await pool.query(`UPDATE "TripHold" SET "unitIds" = $2::text[] WHERE id = $1`, [hid, d4]);
      await release(bl2); r = await withTimeout(pr, 60_000, "confirm");
    } finally { await release(bl2); await pool.query(`UPDATE "TripHold" SET "unitIds" = $2::text[] WHERE id = $1`, [hid, orig]); }
    failR(r, "VALIDATION", "ใต้ล็อก", "HOLD_MISMATCH"); eq((await basketRows(h.v.basketId)).length, 0, "ไม่มีการจอง");
    okR(await confirmB(h), "คืนค่าแล้วยืนยัน"); await binv(d);
  });
  await st2("H-4", "A1B-B1 ผู้รอล็อกจริง: เผยแพร่ v2 ที่เปลี่ยนประเภทเคบินว่าง D2 (D→S) ∥ bookTripsNow D2 ที่คิดราคาไว้แล้ว (ตัวขวางถือ 1a · เผยแพร่รอ 1a ก่อน · bookNow รอถัดไป · ผู้รอ 2) ⇒ เผยแพร่ ok · bookNow PRICE_CHANGED CABIN_CHANGED · ไม่มีการจอง · ข้อคงที่บน v2", async () => {
    needSetup(); const v = await mkVes("H4", { muts: [{ op: "type", cabin: "D2", type: "S" }] }); const p = await mkProd(v); const d = await mkBerthDep(v, p, nextDate());
    const ln = bl(p, d, [await cab(d, "D2")]); const qv = V(await qt(SC(), [ln]), "ราคา D"); const nb = await nBookings();
    const b = await lockDep(d); let rp: Rec = {}, rb: Rec = {};
    try { const pp = publishV(v2of(v)); await mustWait(b, 1); const pb = bookNowB(SC(), [ln], { q: qv }); await mustWait(b, 2); await release(b); rp = await withTimeout(pp, 60_000, "publish"); rb = await withTimeout(pb, 60_000, "bookNow"); }
    finally { await release(b); }
    noDead(rp, "publish"); noDead(rb, "bookNow"); okR(rp, "เผยแพร่");
    failR(rb, "PRICE_CHANGED", "bookNow หลังเปลี่ยนประเภท", "CABIN_CHANGED"); eq(await nBookings(), nb, "ไม่มีการจอง"); await binv(d);
  });
  await st2("H-5", "holdBerthsForBasketInTx expectCabinTypeId ไม่ตรงประเภทของเตียง ⇒ PRICE_CHANGED CABIN_CHANGED · เตียงไม่เปลี่ยน · ตรง ⇒ ok", async () => {
    // ORACLE-EDIT 18 ธ.ค. 2569 (ผู้เขียนข้อสอบ · L1.4a2 A2-M1 ใบ §4.4): holdBerthsForBasketInTx บังคับ policy ของรอบ (ไม่มี ⇒ VALIDATION POLICIES_REQUIRED · ตรึงที่ H-6)
    //   เดิมไม่ส่ง policy ⇒ ล้มด้วย POLICIES_REQUIRED ก่อนถึงด่านประเภทเคบิน · ส่ง policy จาก loadCapacityPolicies ให้ข้อนี้ยังตรวจ CABIN_CHANGED + ทางตรง ok ตามชื่อข้อ
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const s5 = await ids(d, ["S5"]); const fp = await fpUnits(d);
    const pol = R(R(R(await trf("loadCapacityPolicies")(SC(), { departureIds: [d] })).value).departures)[d]; ok(asRec(pol), "โหลด policy ของรอบไม่ได้");
    const r = await inTx((tx) => (CAP?.holdBerthsForBasketInTx as AnyFn)(tx, SC(), { departureId: d, unitIds: s5, holdId: rid("th"), expectCabinTypeId: v.types.D, policy: pol }) as Promise<unknown>);
    failR(r, "PRICE_CHANGED", "ประเภทไม่ตรง", "CABIN_CHANGED"); eq(await fpUnits(d), fp, "ไม่เปลี่ยน");
    const r2 = await inTx(async (tx) => { const x = R(await (CAP?.holdBerthsForBasketInTx as AnyFn)(tx, SC(), { departureId: d, unitIds: s5, holdId: rid("th"), expectCabinTypeId: v.types.S, policy: pol })); throw Object.assign(new Error("qc-rollback"), { code: "QC_ROLLBACK", details: x }); });
    eq([r2.code, R(r2.details).ok, R(R(r2.details).value).cabinTypeId], ["QC_ROLLBACK", true, v.types.S], "ตรง ⇒ ok (ย้อนธุรกรรมแล้ว)"); eq(await fpUnits(d), fp, "ย้อนแล้วไม่เปลี่ยน");
  });
  await st2("H-6", "A2-M1 (ORACLE-EDIT 18 ธ.ค. 2569): holdBerthsForBasketInTx ไม่ส่ง policy ⇒ VALIDATION POLICIES_REQUIRED · เตียงไม่เปลี่ยน", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const s5 = await ids(d, ["S5"]); const fp = await fpUnits(d);
    failR(await inTx((tx) => (CAP?.holdBerthsForBasketInTx as AnyFn)(tx, SC(), { departureId: d, unitIds: s5, holdId: rid("th"), expectCabinTypeId: v.types.S }) as Promise<unknown>), "VALIDATION", "ไม่ส่ง policy", "POLICIES_REQUIRED");
    eq(await fpUnits(d), fp, "ไม่เปลี่ยน");
  });
  groupLine("H");

  // ═══════════════ M A1B-M1 ═══════════════
  section("M", "หลายประเภทเคบินในรอบเดียว: acceptSplit · impacts (เสริมบังคับที่ซ้ำ ชื่อ+ยอด · กฎกลุ่มที่หาย ป้ายประมาณ · โค้ดส่วนลด)");
  let MF: { v: Ves; p: Prod; d: string; ext: Record<string, string>; gt: string; fl: string; promo: string } | null = null;
  const mfx = async () => {
    needSetup(); if (MF) return MF;
    const v = await mkVes("MF"); const p = await mkProd(v); const d = await mkBerthDep(v, p, nextDate());
    const ext: Record<string, string> = {};
    for (const [k, kind, basis, price, th] of [["PB", "OTHER", "PER_BOOKING", 50_000, "ค่าเรือเล็กรับส่ง"], ["PD", "EQUIPMENT", "PER_DAY", 10_000, "ค่าอุปกรณ์รายวัน"], ["PN", "PORT_FEE", "PER_BOAT_NIGHT", 20_000, "ค่าจอดเรือรายคืน"]] as const) {
      ext[k] = rid("x"); await insertRow(pool, "TripExtra", { id: ext[k], tenantId: tA, unitId: uA, productId: p.id, kind, basis, mandatory: true, priceMinor: price, currency: "THB", commissionable: false, discountable: false, passThrough: false, taxKind: "VAT7", name: JSON.stringify({ th: th, en: k }), active: true, updatedAt: nowD() });
    }
    const gt = rid("ru"), fl = rid("ru"), promo = `L14B${hex(2)}`.toUpperCase();
    await insertRow(pool, "TripPriceRule", { id: gt, tenantId: tA, unitId: uA, productId: p.id, kind: "GROUP_TIER", code: null, params: JSON.stringify({ kind: "GROUP_TIER", tiers: [{ minPax: 6, discountBp: 1_000 }] }), priority: 0, active: true, usedCount: 0, updatedAt: nowD() });
    await insertRow(pool, "TripPriceRule", { id: fl, tenantId: tA, unitId: uA, productId: p.id, kind: "FREE_LEADER", code: null, params: JSON.stringify({ kind: "FREE_LEADER", everyPaid: 6, freeQty: 1, paxTypeCode: "ADULT" }), priority: 0, active: true, usedCount: 0, updatedAt: nowD() });
    await insertRow(pool, "TripPriceRule", { id: rid("ru"), tenantId: tA, unitId: uA, productId: null, kind: "PROMO_CODE", code: promo, params: JSON.stringify({ kind: "PROMO_CODE", code: promo, discountBp: 500 }), priority: 0, active: true, usedCount: 0, updatedAt: nowD() });
    MF = { v, p, d, ext, gt, fl, promo }; return MF;
  };
  const mLines = async (o: { promo?: boolean } = {}) => { const m = await mfx(); return [bl(m.p, m.d, await cabs(m.d, ["D1", "D2"]), { a: 4 }, o.promo ? { promo: m.promo } : {}), bl(m.p, m.d, await cabs(m.d, ["S1", "S2"]), { a: 4 })]; };
  /** ตรวจรูป impacts ตาม SN-2 เทียบใบเสนอ (ยอดต่อการจอง = บรรทัด EXTRA ของบรรทัดแรกในใบเสนอ) */
  const checkImpacts = (imp: Rec, qv: Rec, m: NonNullable<typeof MF>, promo: boolean) => {
    eq(num(imp.bookings), 2, "bookings");
    const items0 = asArr(asArr(qv.lines)[0]?.items);
    const rf = asArr(imp.repeatedFees);
    for (const [k, basis] of [["PB", "PER_BOOKING"], ["PD", "PER_DAY"], ["PN", "PER_BOAT_NIGHT"]] as const) {
      const e = rf.find((x) => x.extraId === m.ext[k]); ok(e, `ไม่มี ${k} ใน repeatedFees ${fmt(rf)}`);
      const it = items0.find((i) => i.kind === "EXTRA" && String(i.label ?? "").length > 0 && String(e?.name ?? "").length > 0 && String(i.label).includes(String(e?.name)));
      ok(it, `${k}: ชื่อ ${fmt(e?.name)} ไม่ตรงบรรทัดใบเสนอ`);
      eq([e?.basis, num(e?.perBookingMinor), num(e?.extraBookings), num(e?.repeatedMinor)], [basis, num(R(it?.amount).satang), 1, num(R(it?.amount).satang)], `${k} ยอด`);
    }
    ok(!rf.some((x) => x.extraId === m.p.park), "ค่าอุทยานต่อหัวไม่ใช่ค่าซ้ำ");
    const gl = asArr(imp.groupRulesLost);
    for (const [id, kind] of [[m.gt, "GROUP_TIER"], [m.fl, "FREE_LEADER"]] as const) { const g = gl.find((x) => x.ruleId === id); ok(g && g.kind === kind && g.estimated === true && Number.isInteger(num(g.estimatedLostMinor)) && num(g.estimatedLostMinor) > 0, `${kind} ${fmt(g)}`); }
    eq(imp.promoSingleBooking === true, promo, "promoSingleBooking");
  };
  await st2("M-1", "quoteTrips สองประเภท (D1+D2 4 คน · S1+S2 4 คน · Σ 8): ok · คำเตือน MULTI_CABIN_SEPARATE_BOOKINGS · splitImpacts ครบ (PER_BOOKING/PER_DAY/PER_BOAT_NIGHT ชื่อ+ยอด · GROUP_TIER/FREE_LEADER estimated · promoSingleBooking false)", async () => {
    const m = await mfx(); const qv = V(await qt(SC(), await mLines()), "quoteTrips");
    ok(asArr(qv.warnings).some((w) => w.code === "MULTI_CABIN_SEPARATE_BOOKINGS"), `warnings ${fmt(qv.warnings)}`); checkImpacts(R(qv.splitImpacts), qv, m, false);
  });
  await st2("M-2", "ไม่ส่ง acceptSplit ⇒ VALIDATION MULTI_CABIN_SPLIT_REQUIRED details.impacts = splitImpacts ของใบเสนอ ทุกทาง (holdTrips · bookTripsNow) · ไม่มีการเขียน · มีโค้ดส่วนลด ⇒ promoSingleBooking true", async () => {
    const m = await mfx(); const lines = await mLines({ promo: true }); const qv = V(await qt(SC(), lines), "quoteTrips"); const s0 = await snap([m.d]);
    const a = failR((await holdB(SC(), lines, { q: qv })).r, "VALIDATION", "holdTrips", "MULTI_CABIN_SPLIT_REQUIRED");
    const b = failR(await bookNowB(SC(), lines, { q: qv }), "VALIDATION", "bookTripsNow", "MULTI_CABIN_SPLIT_REQUIRED");
    checkImpacts(R(R(a.details).impacts), qv, m, true); eq(R(R(b.details).impacts), R(qv.splitImpacts), "impacts = splitImpacts"); await sameSnap(s0, [m.d], "ไม่รับทราบ");
  });
  await st2("M-3", "ส่ง acceptSplit ⇒ holdTrips ok (2 hold) · confirmTrips ไม่ส่ง acceptSplit ⇒ MULTI_CABIN_SPLIT_REQUIRED · ส่งแล้ว ⇒ 2 การจอง basketId ร่วม ประเภทเคบินต่างกัน · Σ ยอดการจอง = ใบเสนอ · ข้อคงที่", async () => {
    const m = await mfx(); const lines = await mLines();
    const h = await holdBOk(SC(), lines, { split: true }); eq((await holdsOfBasket(h.v.basketId)).length, 2, "2 hold");
    failR(await confirmB(h), "VALIDATION", "ยืนยันไม่รับทราบ", "MULTI_CABIN_SPLIT_REQUIRED");
    const qv = V(await qt(SC(), lines), "ใบเสนอใหม่"); const r = await confirmB(h, { q: qv, split: true }); eq(refs(okR(r, "ยืนยันรับทราบ")).length, 2, "2 การจอง");
    const bs = await q<Rec>(`SELECT id, "basketId", ("policySnapshot"->'totals'->>'payableSatang')::int AS pay FROM "TripBooking" WHERE "basketId" = $1`, [h.v.basketId]);
    eq([bs.length, bs.reduce((s, x) => s + num(x.pay), 0)], [2, num(R(R(qv.totals).payable).satang)], "Σ ยอด"); await binv(m.d);
  });
  await st2("M-4", "ประเภทเดียวหลายบรรทัด (D3 · D4 คนละบรรทัด) ⇒ ไม่ต้อง acceptSplit (ด่านเฉพาะประเภทเคบิน > 1) · ตัวควบคุมของ M-2", async () => {
    const m = await mfx(); const h = await holdB(SC(), [bl(m.p, m.d, [await cab(m.d, "D3")]), bl(m.p, m.d, [await cab(m.d, "D4")])]); okR(h.r, "ประเภทเดียว");
    V(await tsoft("releaseHold", SC(), { holdId: strs(h.v.holdIds)[0], reason: "M-4" }), "ปล่อย"); V(await tsoft("releaseHold", SC(), { holdId: strs(h.v.holdIds)[1], reason: "M-4" }), "ปล่อย"); await binv(m.d);
  });
  const splitProd = async (o: { perBooking?: boolean; group?: boolean }) => {
    const { v } = await fx(); const p = await mkProd(v); const d = await mkBerthDep(v, p, nextDate());
    if (o.perBooking) await insertRow(pool, "TripExtra", { id: rid("x"), tenantId: tA, unitId: uA, productId: p.id, kind: "OTHER", basis: "PER_BOOKING", mandatory: true, priceMinor: 50_000, currency: "THB", commissionable: false, discountable: false, passThrough: false, taxKind: "VAT7", name: JSON.stringify({ th: "ค่าเรือเล็กรับส่ง", en: "PB" }), active: true, updatedAt: nowD() });
    if (o.group) await insertRow(pool, "TripPriceRule", { id: rid("ru"), tenantId: tA, unitId: uA, productId: p.id, kind: "GROUP_TIER", code: null, params: JSON.stringify({ kind: "GROUP_TIER", tiers: [{ minPax: 6, discountBp: 1_000 }] }), priority: 0, active: true, usedCount: 0, updatedAt: nowD() });
    return { v, p, d };
  };
  const twoTypes = async (p: Prod, d: string, promo?: string) => [bl(p, d, await cabs(d, ["D1", "D2"]), { a: 4 }, promo ? { promo } : {}), bl(p, d, await cabs(d, ["S1", "S2"]), { a: 4 })];
  await st2("M-5", "r1 มติผู้คุม (1): หลายประเภทเคบินที่ไม่มีผลกระทบ (ไม่มีเสริมต่อการจอง/กฎกลุ่ม/โค้ด) ⇒ holdTrips ผ่านโดยไม่ต้อง acceptSplit · ใบเสนอ splitImpacts รายการว่าง (repeatedFees [] · groupRulesLost [] · promoSingleBooking false · bookings 2) · ข้อคงที่", async () => {
    const { p, d } = await splitProd({}); const lines = await twoTypes(p, d); const qv = V(await qt(SC(), lines), "ใบเสนอ"); const imp = R(qv.splitImpacts);
    eq([num(imp.bookings), asArr(imp.repeatedFees).length, asArr(imp.groupRulesLost).length, imp.promoSingleBooking === true], [2, 0, 0, false], `splitImpacts ${fmt(imp)}`);
    okR((await holdB(SC(), lines, { q: qv })).r, "ไม่มีผลกระทบ ⇒ ไม่ต้องรับทราบ"); await binv(d);
  });
  await st2("M-6", "r1 มติผู้คุม (1): ผลกระทบทีละชนิด ⇒ ปฏิเสธ MULTI_CABIN_SPLIT_REQUIRED พร้อมชนิดนั้นเท่านั้น — (ก) เสริม PER_BOOKING อย่างเดียว ⇒ repeatedFees 1 ตัว · (ข) GROUP_TIER อย่างเดียว ⇒ groupRulesLost 1 ตัว · (ค) โค้ดส่วนลดอย่างเดียว ⇒ promoSingleBooking true · ไม่มีการเขียน", async () => {
    const shape = (imp: Rec) => [asArr(imp.repeatedFees).length, asArr(imp.groupRulesLost).length, imp.promoSingleBooking === true];
    const a = await splitProd({ perBooking: true }); const ra = failR((await holdB(SC(), await twoTypes(a.p, a.d))).r, "VALIDATION", "PER_BOOKING", "MULTI_CABIN_SPLIT_REQUIRED"); eq(shape(R(R(ra.details).impacts)), [1, 0, false], "ก");
    const b = await splitProd({ group: true }); const rb = failR((await holdB(SC(), await twoTypes(b.p, b.d))).r, "VALIDATION", "GROUP_TIER", "MULTI_CABIN_SPLIT_REQUIRED"); eq(shape(R(R(rb.details).impacts)), [0, 1, false], "ข");
    const c = await splitProd({}); const promo = `L14P${hex(2)}`.toUpperCase();
    await insertRow(pool, "TripPriceRule", { id: rid("ru"), tenantId: tA, unitId: uA, productId: c.p.id, kind: "PROMO_CODE", code: promo, params: JSON.stringify({ kind: "PROMO_CODE", code: promo, discountBp: 500 }), priority: 0, active: true, usedCount: 0, updatedAt: nowD() });
    const s0 = await snap([c.d]); const rc = failR((await holdB(SC(), await twoTypes(c.p, c.d, promo))).r, "VALIDATION", "โค้ด", "MULTI_CABIN_SPLIT_REQUIRED"); eq(shape(R(R(rc.details).impacts)), [0, 0, true], "ค"); await sameSnap(s0, [c.d], "ปฏิเสธ");
  });
  const tierProd = async (tiers: Rec[]) => { const f = await splitProd({}); await insertRow(pool, "TripPriceRule", { id: rid("ru"), tenantId: tA, unitId: uA, productId: f.p.id, kind: "GROUP_TIER", code: null, params: JSON.stringify({ kind: "GROUP_TIER", tiers }), priority: 0, active: true, usedCount: 0, updatedAt: nowD() }); return f; };
  const lostOf = (imp: Rec) => asArr(imp.groupRulesLost);
  await st2("M-7", "r2 MJ-1 (ก): กฎลด ≥ 8 คน · ห้อง D 8 คน (D1–D4) + ห้อง S 4 คน (S1 S2) ⇒ บรรทัด D ได้ส่วนลดเอง แต่ S เสีย ⇒ groupRulesLost รายงาน > 0 estimated · ด่าน acceptSplit ขึ้นแม้ไม่มีค่าเสริม/โค้ด · ไม่มีการเขียน", async () => {
    const { p, d } = await tierProd([{ minPax: 8, discountBp: 1_000 }]);
    const lines = [bl(p, d, await cabs(d, ["D1", "D2", "D3", "D4"]), { a: 8 }), bl(p, d, await cabs(d, ["S1", "S2"]), { a: 4 })];
    const qv = V(await qt(SC(), lines), "ใบเสนอ"); const g = lostOf(R(qv.splitImpacts));
    ok(g.length === 1 && g[0]?.kind === "GROUP_TIER" && g[0]?.estimated === true && num(g[0]?.estimatedLostMinor) > 0, `groupRulesLost ${fmt(g)}`);
    const s0 = await snap([d]); failR((await holdB(SC(), lines, { q: qv })).r, "VALIDATION", "ไม่รับทราบ", "MULTI_CABIN_SPLIT_REQUIRED"); await sameSnap(s0, [d], "ปฏิเสธ");
  });
  await st2("M-8", "r2 MJ-1 (ข): กฎหลายขั้น (≥4 ลด 5% · ≥8 ลด 10%) · D 4 + S 4 แต่ละบรรทัดได้ขั้นต่ำ รวมกันได้ขั้นสูง ⇒ รายงานส่วนต่าง > 0 + ต้อง acceptSplit · ตัวควบคุม: กฎขั้นเดียว (≥4 ลด 5%) ทุกบรรทัดได้เท่าตอนรวม ⇒ groupRulesLost [] และผ่านโดยไม่ต้อง acceptSplit", async () => {
    const a = await tierProd([{ minPax: 4, discountBp: 500 }, { minPax: 8, discountBp: 1_000 }]);
    const la = [bl(a.p, a.d, await cabs(a.d, ["D1", "D2"]), { a: 4 }), bl(a.p, a.d, await cabs(a.d, ["S1", "S2"]), { a: 4 })];
    const qa = V(await qt(SC(), la), "หลายขั้น"); const ga = lostOf(R(qa.splitImpacts));
    ok(ga.length >= 1 && ga.every((x) => x.estimated === true) && ga.reduce((n, x) => n + num(x.estimatedLostMinor), 0) > 0, `หลายขั้น ${fmt(ga)}`);
    failR((await holdB(SC(), la, { q: qa })).r, "VALIDATION", "หลายขั้น", "MULTI_CABIN_SPLIT_REQUIRED");
    const b = await tierProd([{ minPax: 4, discountBp: 500 }]);
    const lb = [bl(b.p, b.d, await cabs(b.d, ["D1", "D2"]), { a: 4 }), bl(b.p, b.d, await cabs(b.d, ["S1", "S2"]), { a: 4 })];
    const qb = V(await qt(SC(), lb), "ขั้นเดียว"); eq(lostOf(R(qb.splitImpacts)), [], "ตัวควบคุมไม่รายงาน");
    okR((await holdB(SC(), lb, { q: qb })).r, "ตัวควบคุมไม่ต้องรับทราบ"); await binv(b.d);
  });
  groupLine("M");

  // ═══════════════ K ถือหลายวัน ═══════════════
  section("K", "SHOP_CONFIRM ของตะกร้า · audit pax/payableSatang · PRICE_CHANGED previous · ยืนยันยังไม่จ่าย ⇒ เวลาจ่ายเริ่มใหม่ · requestHash");
  let kSet = false;
  const kfx = async () => { const f = await fx(); if (!kSet) { await setS(tA, "oa", [unitSet(uA, "trips.sell.shopConfirmHours", 48)]); kSet = true; } return f; };
  await st2("K-1", "holdTrips holdPurpose SHOP_CONFIRM (STAFF) ⇒ hold SHOP_CONFIRM expiresAt = now + 48 ชม. · value.expiresAt = ของ hold · audit trips.hold.place มี pax [[ADULT, 2]] + payableSatang = ยอดบรรทัดใบเสนอ · ไม่มีชื่อ/เบอร์", async () => {
    const { v, p } = await kfx(); const d = await mkBerthDep(v, p, nextDate());
    const h = await holdBOk(SC(), [bl(p, d, [await cab(d, "D1")])], { purpose: "SHOP_CONFIRM" }); const hs = (await holdsOfBasket(h.v.basketId))[0] ?? {};
    eq([hs.purpose, new Date(String(hs.expiresAt)).getTime(), new Date(String(h.v.expiresAt)).getTime()], ["SHOP_CONFIRM", NOW.getTime() + 48 * HOUR, NOW.getTime() + 48 * HOUR], "hold");
    const a = R((await q<Rec>(`SELECT after FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.hold.place' AND "targetId" = $2`, [tA, hs.id]))[0]?.after);
    eq([a.pax, num(a.payableSatang)], [[[p.adult, 2]], num(R(R(h.q.totals).payable).satang)], "audit pax/payable");
    ok(!/ลูกค้าทดสอบ|08\d{8}/.test(JSON.stringify(a)), "audit มีข้อมูลบุคคล"); await binv(d);
  });
  await st2("K-2", "holdPurpose โดยผู้ที่ไม่ใช่ STAFF (PUBLIC · บรรทัดทัวร์ สินค้า ACTIVE) ⇒ VALIDATION HOLD_PURPOSE_STAFF_ONLY · ไม่มีตะกร้า · STAFF บรรทัดทัวร์ SHOP_CONFIRM ⇒ ok (ใช้ได้ทั้งทัวร์และเตียง)", async () => {
    const { v } = await kfx(); const p = await mkProd(v, { status: "ACTIVE" }); const s = await mkSeatDep(p, nextDate()); const n0 = await nBaskets();
    const tok = `bt${hex(16)}`;
    failR((await holdB(PUB(), [tl(p, s)], { purpose: "SHOP_CONFIRM", token: tok })).r, "VALIDATION", "PUBLIC", "HOLD_PURPOSE_STAFF_ONLY"); eq(await nBaskets(), n0, "ไม่มีตะกร้า");
    const h = await holdBOk(SC(), [tl(p, s)], { purpose: "SHOP_CONFIRM" }); eq((await holdsOfBasket(h.v.basketId))[0]?.purpose, "SHOP_CONFIRM", "ทัวร์ SHOP_CONFIRM");
  });
  await st2("K-3", "ต่ออายุ hold SHOP_CONFIRM ของตะกร้า ⇒ ok · holdTrips ซ้ำคีย์เดิม ⇒ ตะกร้าเดิม value.expiresAt = ค่าใหม่ของ hold (ไม่ใช่ของตะกร้า) · เตียงคง HELD", async () => {
    const { v, p } = await kfx(); const d = await mkBerthDep(v, p, nextDate()); const lines = [bl(p, d, [await cab(d, "D2")])];
    const h = await holdBOk(SC(), lines, { purpose: "SHOP_CONFIRM" }); const hid = strs(h.v.holdIds)[0] ?? "";
    const e2 = String(V(await tsoft("extendHold", SC({ now: at(10 * HOUR) }), { holdId: hid }), "extendHold").expiresAt);
    const again = await holdB(SC(), lines, { purpose: "SHOP_CONFIRM", key: h.key, q: h.q });
    eq([R(again.r.value).basketId, new Date(String(R(again.r.value).expiresAt)).getTime()], [h.v.basketId, new Date(e2).getTime()], "ซ้ำคีย์"); await binv(d);
  });
  await st2("K-4", "ราคาเปลี่ยนระหว่างถือ (แถวราคาเคบิน D +฿3,000): ยืนยันด้วยใบเสนอเดิม ⇒ PRICE_CHANGED details.previous [{holdId, payableSatang = ยอดตอนถือ}] · ใบเสนอใหม่ ⇒ CONFIRMED · ข้อคงที่", async () => {
    const { v } = await kfx(); const p = await mkProd(v); const d = await mkBerthDep(v, p, nextDate());
    const h = await holdBOk(SC(), [bl(p, d, [await cab(d, "D3")])], { purpose: "SHOP_CONFIRM" }); const hid = strs(h.v.holdIds)[0]; const old = num(R(R(h.q.totals).payable).satang);
    await pool.query(`UPDATE "TripPrice" SET "amountMinor" = "amountMinor" + 300000 WHERE "productId" = $1 AND "cabinTypeId" = $2 AND "paxTypeId" IS NULL`, [p.id, v.types.D]);
    const r = failR(await confirmB(h, { ctx: SC({ now: at(HOUR) }), q: null }), "PRICE_CHANGED", "ใบเสนอเดิม");
    eq(asArr(R(r.details).previous).map((x) => [x.holdId, num(x.payableSatang)]), [[hid, old]], "previous");
    eq(refs(okR(await confirmB(h, { ctx: SC({ now: at(HOUR) }) }), "ใบเสนอใหม่"))[0]?.status, "CONFIRMED", "ยืนยัน"); await binv(d);
  });
  await st2("K-5", "A1B-M4 ยืนยัน SHOP_CONFIRM แบบยังไม่จ่าย (PAY_NOW) ที่ +5 ชม. ⇒ การจอง HOLD · hold PAYMENT · expiresAt = เวลายืนยัน + 15 นาที (ค่าตั้ง PAYMENT · ไม่คงเวลาที่เหลือ) · เตียง HELD · ข้อคงที่", async () => {
    const { v, p } = await kfx(); const d = await mkBerthDep(v, p, nextDate());
    const h = await holdBOk(SC(), [bl(p, d, [await cab(d, "D4")])], { purpose: "SHOP_CONFIRM" });
    const r = await confirmB(h, { ctx: SC({ now: at(5 * HOUR) }), pay: "PAY_NOW" }); eq(refs(okR(r, "ยืนยัน")).map((x) => x.status), ["HOLD"], "HOLD");
    const hs = (await holdsOfBasket(h.v.basketId))[0] ?? {}; eq([hs.purpose, new Date(String(hs.expiresAt)).getTime()], ["PAYMENT", at(5 * HOUR + 15 * MIN).getTime()], "เวลาจ่ายใหม่"); await binv(d);
  });
  await st2("K-6", "ถือหลายวันหมดเวลา ⇒ ตัวกวาด (+49 ชม.) EXPIRED เตียง FREE · ปล่อยเอง ⇒ RELEASED เตียง FREE · ข้อคงที่ทุกขั้น", async () => {
    const { v, p } = await kfx(); const d = await mkBerthDep(v, p, nextDate());
    const a = await holdBOk(SC(), [bl(p, d, [await cab(d, "S1")])], { purpose: "SHOP_CONFIRM" }), b = await holdBOk(SC(), [bl(p, d, [await cab(d, "S2")])], { purpose: "SHOP_CONFIRM" });
    V(await tsoft("releaseHold", SC({ now: at(HOUR) }), { holdId: strs(b.v.holdIds)[0], reason: "ปล่อยถือหลายวัน" }), "ปล่อย"); await binv(d, "หลังปล่อย");
    sweepOk(await sweep(at(49 * HOUR)), "กวาด"); eq([(await holdsOfBasket(a.v.basketId))[0]?.status, (await counters(d))[2]], ["EXPIRED", 0], "หมดเวลา"); await binv(d, "หลังกวาด");
  });
  await st2("K-7", "requestHash: คีย์เดิมเตียงต่าง (D1 → D2) ⇒ ไม่ได้ hold เดิม (IDEMPOTENCY_CONFLICT) · คีย์เดิมคำขอเดิม ⇒ ตะกร้าเดิม · คีย์เดิมต่างแค่ holdPurpose ⇒ IDEMPOTENCY_CONFLICT", async () => {
    const { v, p } = await kfx(); const d = await mkBerthDep(v, p, nextDate()); const l1 = [bl(p, d, [await cab(d, "D1")])], l2 = [bl(p, d, [await cab(d, "D2")])];
    const h = await holdBOk(SC(), l1); const k = h.key;
    failR((await holdB(SC(), l2, { key: k })).r, "IDEMPOTENCY_CONFLICT", "เตียงต่าง");
    eq(R((await holdB(SC(), l1, { key: k, q: h.q })).r.value).basketId, h.v.basketId, "ซ้ำเดิม");
    failR((await holdB(SC(), l1, { key: k, q: h.q, purpose: "SHOP_CONFIRM" })).r, "IDEMPOTENCY_CONFLICT", "ต่าง holdPurpose"); await binv(d);
  });
  groupLine("K");

  // ═══════════════ E เตียงเสริม ═══════════════
  section("EX", "เตียงเสริม: เลือกได้เฉพาะเคบินที่เหมาในบรรทัดเดียวกัน · BLOCKED ⇒ BERTH_TAKEN · ผูกบรรทัด SEAT สุดท้าย");
  await st2("EX-1", "ตะกร้า F1 + F1/x (ผู้ใหญ่ 2 + เด็ก 1) ⇒ ถือ 3 เตียง · ยืนยัน ⇒ ADULT 2 เตียง · CHILD 1+1 (เตียงเสริมผูกบรรทัดสุดท้าย = CHILD) · ข้อคงที่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const x = await extraUnit(d, "F1");
    const h = await holdBOk(SC(), [bl(p, d, [await cab(d, "F1")], { a: 2, c: 1 }, { unitIds: [x] })]); eq(num((await holdsOfBasket(h.v.basketId))[0]?.qtyPublic), 3, "ถือ 3");
    const ref = refs(okR(await confirmB(h), "ยืนยัน"))[0] ?? {};
    const it = await q<{ id: string; code: string }>(`SELECT i.id, p.code FROM "TripBookingItem" i JOIN "TripPaxType" p ON p.id = i."paxTypeId" WHERE i."bookingId" = $1 AND i.active AND i.kind = 'SEAT'`, [ref.bookingId]);
    const us = (await unitsOf(d)).filter((u) => u.cab === "F1"); const cnt = (c: string) => us.filter((u) => u.bookingItemId === it.find((z) => z.code === c)?.id).length;
    eq([cnt("ADULT"), cnt("CHILD"), us.find((u) => u.kind === "EXTRA")?.bookingItemId === it.find((z) => z.code === "CHILD")?.id], [2, 1, true], "ผูกบรรทัด (เสริม = บรรทัดสุดท้าย)"); await binv(d);
  });
  await st2("EX-2", "เตียงเสริมปิดขาย (F1/x BLOCKED ในผัง) ⇒ BERTH_TAKEN · ไม่มีการเขียน", async () => {
    needSetup(); const v = await mkVes("E2", { spec: SPEC08.map((c) => (c.code === "F1" ? { ...c, berths: [["1", "SINGLE"], ["2", "SINGLE"], ["x", "EXTRA", false]] as BS[] } : c)) }); const p = await mkProd(v); const d = await mkBerthDep(v, p, nextDate());
    const s0 = await snap([d]); const x = (await unitsOf(d)).find((u) => u.kind === "EXTRA")?.id ?? "";
    taken((await holdB(SC(), [bl(p, d, [await cab(d, "F1")], { a: 3 }, { unitIds: [x] })])).r, "เสริม BLOCKED"); await sameSnap(s0, [d], "เสริมปิด");
  });
  groupLine("EX");

  // ═══════════════ R capacityRowsOf · reserveInTx ═══════════════
  section("R", "capacityRowsOf (1a + 1c ทุกเตียงของเคบินที่แตะ) · reserveInTx 1c ไม่แตะตัวนับ · LOCK_ORDER · เพดาน 50 แถว");
  const rowsOf2 = async (c: Rec, line: Rec): Promise<Rec[]> => { const r = await (trf("capacityRowsOf") as AnyFn)(c, line); return Array.isArray(r) ? asArr(r) : asArr(R(r).value); };
  await st2("R-1", "capacityRowsOf บรรทัด F1 + D1? (บรรทัดเดียวประเภท D: F1 เหมา + F1/x) ⇒ [1a รอบ] + 1c TripUnit ทุกแถวของ F1 (3 แถว รวมเสริม) · บรรทัดทัวร์ = 1a เดียวเดิม", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const s = await mkSeatDep(p, nextDate()); const x = await extraUnit(d, "F1");
    const rs = await rowsOf2(SC(), bl(p, d, [await cab(d, "F1")], { a: 3 }, { unitIds: [x] }));
    eq([rs.filter((r) => r.layer === "1a").map((r) => r.id), sorted(rs.filter((r) => r.layer === "1c" && r.table === "TripUnit").map((r) => String(r.id)))], [[d], sorted(await ids(d, ["F1"], { extra: true }))], "แถว");
    eq((await rowsOf2(SC(), tl(p, s))).map((r) => [r.layer, r.table, r.id]), [["1a", "TripDeparture", s]], "ทัวร์");
  });
  await st2("R-2", "reserveInTx(แถว 1a + 1c ของ D3 · intent unitIds) ⇒ ok · ตัวนับ/เตียงไม่เปลี่ยน (1c = ล็อกอย่างเดียว) · ระหว่าง tx แถวเตียง D3 ถูกล็อก (NOWAIT จากอีกการเชื่อมต่อ ⇒ 55P03)", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const rs = await rowsOf2(SC(), bl(p, d, [await cab(d, "D3")])); const fp = await fpUnits(d), c0 = await counters(d);
    let probe = "";
    const r = await inTx(async (tx) => {
      const x = R(await trf("reserveInTx")(tx, SC(), rs, { op: "HOLD", qtyPublic: 2, qtyAllot: 0, unitIds: rs.filter((y) => y.table === "TripUnit").map((y) => y.id) }));
      const c = await newClient(); try { await c.query("BEGIN"); await c.query(`SELECT id FROM "TripUnit" WHERE id = ANY($1::text[]) FOR UPDATE NOWAIT`, [rs.filter((y) => y.table === "TripUnit").map((y) => y.id)]); probe = "FREE"; } catch (e) { probe = pgCode(e); } finally { await c.query("ROLLBACK").catch(() => undefined); await c.end().catch(() => undefined); }
      return x;
    });
    okR(r, "reserveInTx"); eq([probe, await fpUnits(d), await counters(d)], ["55P03", fp, c0], "ล็อกอย่างเดียว");
  });
  await st2("R-3", "LOCK_ORDER: reserveInTx แถว 1c ของรอบที่ tx ยังไม่ล็อก 1a (ส่งเฉพาะแถว 1c) ⇒ STATE_CONFLICT LOCK_ORDER", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const rs = (await rowsOf2(SC(), bl(p, d, [await cab(d, "D4")]))).filter((r) => r.layer === "1c");
    failR(await inTx((tx) => trf("reserveInTx")(tx, SC(), rs, { op: "HOLD", qtyPublic: 2, qtyAllot: 0, unitIds: rs.map((y) => y.id) }) as Promise<unknown>), "STATE_CONFLICT", "1c ก่อน 1a", "LOCK_ORDER");
  });
  await st2("R-4", "เพดานแถวต่อการเรียก: reserveInTx 1a + 51 แถว 1c ⇒ ok:false (ผู้เรียกต้องแบ่งก้อน) · 1a + 50 แถว ⇒ ok", async () => {
    needSetup(); const v = await mkVes("R4", { spec: Array.from({ length: 30 }, (_, i) => cS(`S${pad(i + 1, 2)}`)) }); const p = await mkProd(v); const d = await mkBerthDep(v, p, nextDate());
    const all = await rowsOf2(SC(), bl(p, d, await cabs(d, Array.from({ length: 26 }, (_, i) => `S${pad(i + 1, 2)}`)), { a: 52 }));
    const a1 = all.filter((r) => r.layer === "1a"), c1 = all.filter((r) => r.layer === "1c");
    const call = (rows: Rec[]) => inTx((tx) => trf("reserveInTx")(tx, SC(), rows, { op: "HOLD", qtyPublic: 1, qtyAllot: 0, unitIds: rows.filter((y) => y.layer === "1c").map((y) => y.id) }) as Promise<unknown>);
    ok((await call([...a1, ...c1.slice(0, 51)])).ok === false, "51 แถว"); okR(await call([...a1, ...c1.slice(0, 49)]), "1a + 49");
  });
  groupLine("R");

  // ═══════════════ D สินค้า DRAFT ═══════════════
  section("D", "สินค้า DRAFT ขายได้โดยพนักงาน · หน้าการจองด้วย token อ่านได้ (a1b-m3)");
  await st2("D-1", "bookTripsNow เตียงบนสินค้า DRAFT (STAFF) ⇒ ok · findBookReservation(sha256(publicToken)) คืนการจอง · loadBookDeparture คืนรอบ (product.status DRAFT ให้หน้าไม่ทำลิงก์กลับ) · ไม่มีช่องที่ว่าง 'เหลือ N ที่'", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    const ref = refs(okR(await bookNowB(SC(), [bl(p, d, [await cab(d, "S5")])]), "bookTripsNow"))[0] ?? {};
    const { createHash } = await import("node:crypto");
    const res = R(await (PUBB?.findBookReservation as AnyFn)({ tenantId: tA, unitIds: [uA] }, createHash("sha256").update(String(ref.publicToken ?? "")).digest("hex")));
    eq([res.bookingId, res.departureId], [ref.bookingId, d], "การจอง");
    const dep = R(await (PUBB?.loadBookDeparture as AnyFn)({ tenantId: tA, unitId: uA, tz: "Asia/Bangkok" }, d, "th"));
    eq(R(dep.product).status, "DRAFT", "สถานะสินค้า"); ok(!/publicLeft|seatsLeft/.test(JSON.stringify(dep)), "ไม่มีที่ว่าง"); await binv(d);
  });
  groupLine("D");

  // ═══════════════ G ตัวกวาด m-7 ═══════════════
  section("G", "ตัวกวาด m-7: CAS ต่อกลุ่มตามรอบที่ล็อก 1c — hold ที่อยู่ผิดกลุ่มไม่ถูกกวาดลอย ๆ");
  await st2("G-1", "sweepDeparturesTx กลุ่ม [{รอบ A: [hold ของรอบ B]}, {รอบ B: []}] (หลังหมดเวลา) ⇒ hold ของรอบ B ไม่ถูก CAS นอกกลุ่มของตัวเอง (คง ACTIVE เตียง HELD) หรือ STATE_CONFLICT incident · ข้อคงที่ทั้งสองรอบ · ตัวควบคุม: กลุ่มถูก ⇒ EXPIRED", async () => {
    const { v, p } = await fx(); const a = await mkBerthDep(v, p, nextDate()), b = await mkBerthDep(v, p, nextDate()); const h = await holdOk(SC(), b, await ids(b, ["D1"]));
    const g = { tenantId: tA, unitId: uA, tz: "Asia/Bangkok" }; const clock = { now: at(HOUR), iso: at(HOUR).toISOString() };
    const r = await inTx((tx) => (CAP?.sweepDeparturesTx as AnyFn)(tx, g, [{ departureId: a, holdIds: [h] }, { departureId: b, holdIds: [] }], undefined, clock) as Promise<unknown>);
    ok((r.ok === false && r.code === "STATE_CONFLICT") || ((await holdRow(h)).status === "ACTIVE"), `ผล ${fmt(r)} · hold ${String((await holdRow(h)).status)}`); await binv(a); await binv(b);
    okR({ ok: true, ...R(await inTx((tx) => (CAP?.sweepDeparturesTx as AnyFn)(tx, g, [{ departureId: b, holdIds: [h] }], undefined, clock) as Promise<unknown>)) }, "กลุ่มถูก");
    eq((await holdRow(h)).status, "EXPIRED", "ตัวควบคุม"); await binv(b);
  });
  groupLine("G");

  // ═══════════════ X ผู้รอล็อกจริง ═══════════════
  section("X", "สองการเชื่อมต่อจริง: ตัวขวางถือ 1a · ยืนยันผู้รอ (wait_event_type Lock) ก่อนปล่อย · ไม่มี 40P01 · ข้อคงที่");
  const judgeOne = (rs: Rec[], what: string) => { for (const r of rs) noDead(r, what); const oks = rs.filter((r) => r.ok === true).length, bad = rs.filter((r) => r.ok !== true && r.code !== "BERTH_TAKEN"); if (oks !== 1 || bad.length) throw new AssertFail(`${what}: สำเร็จ ${oks} (ต้อง 1) · ผลอื่น ${fmt(bad.slice(0, 2))}`); };
  await st2("X-1", "#1 50 holdTrips (STAFF) เหมา D1 เดียวกัน ระหว่างตัวขวางถือ 1a (ผู้รอจริง ≥ 5) ⇒ สำเร็จ 1 · ที่เหลือ BERTH_TAKEN · ตะกร้าที่สำเร็จ 1 · held 2 · ข้อคงที่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const lines = [bl(p, d, [await cab(d, "D1")])]; const qv = V(await qt(SC(), lines), "quote");
    const b = await lockDep(d); let rs: Rec[] = [];
    try { const ps = Array.from({ length: 50 }, () => holdB(SC(), lines, { q: qv }).then((h) => h.r)); await mustWait(b, 5); await release(b); rs = await withTimeout(Promise.all(ps), 180_000, "50 ตะกร้า"); } finally { await release(b); }
    judgeOne(rs, "X-1"); eq((await counters(d))[2], 2, "held"); await binv(d);
  });
  await st2("X-2", "#2 ตะกร้าเหมา S1 ∥ placeHold S1 (ผู้รอ 2) ⇒ ได้ฝ่ายเดียว · อีกฝ่าย BERTH_TAKEN · ข้อคงที่ · ตัวควบคุมบวก: S2 ∥ S3 ⇒ สำเร็จทั้งคู่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const lines = [bl(p, d, [await cab(d, "S1")])]; const qv = V(await qt(SC(), lines), "quote"); const s1 = await ids(d, ["S1"]);
    let b = await lockDep(d); let rs: Rec[] = [];
    try { const pa = holdB(SC(), lines, { q: qv }).then((h) => h.r); await mustWait(b, 1); const pb = hold(SC(), d, s1); await mustWait(b, 2); await release(b); rs = await withTimeout(Promise.all([pa, pb]), 60_000, "X-2"); } finally { await release(b); }
    judgeOne(rs, "X-2"); await binv(d);
    const l2 = [bl(p, d, [await cab(d, "S2")])]; const q2 = V(await qt(SC(), l2), "quote S2");
    b = await lockDep(d);
    try { const pa = holdB(SC(), l2, { q: q2 }).then((h) => h.r); await mustWait(b, 1); const pb = hold(SC(), d, await ids(d, ["S3"])); await mustWait(b, 2); await release(b); rs = await withTimeout(Promise.all([pa, pb]), 60_000, "ตัวควบคุม"); } finally { await release(b); }
    eq(rs.map((r) => r.ok), [true, true], `ตัวควบคุม ${fmt(rs)}`); await binv(d);
  });
  await st2("X-3", "#3 ตะกร้า [รอบ1 S4, รอบ2 S4] ∥ [รอบ2 S4, รอบ1 S4] (ตัวขวางถือ 1a ของรอบ id น้อย · ผู้รอ 2) ⇒ ได้ฝ่ายเดียว · อีกฝ่าย BERTH_TAKEN · ไม่มี 40P01 · ข้อคงที่ทั้งสองรอบ", async () => {
    const { v, p } = await fx(); const d1 = await mkBerthDep(v, p, nextDate()), d2 = await mkBerthDep(v, p, nextDate());
    const la = [bl(p, d1, [await cab(d1, "S4")]), bl(p, d2, [await cab(d2, "S4")])], lb = [la[1] as Rec, la[0] as Rec];
    const qa = V(await qt(SC(), la), "qa"), qb = V(await qt(SC(), lb), "qb");
    const b = await lockDep([d1, d2].sort()[0] ?? d1); let rs: Rec[] = [];
    try { const pa = holdB(SC(), la, { q: qa }).then((h) => h.r); await mustWait(b, 1); const pb = holdB(SC(), lb, { q: qb }).then((h) => h.r); await mustWait(b, 2); await release(b); rs = await withTimeout(Promise.all([pa, pb]), 60_000, "X-3"); } finally { await release(b); }
    judgeOne(rs, "X-3"); await binv(d1); await binv(d2);
  });
  await st2("X-4", "#4 ถือก่อน ∥ เผยแพร่ v2 (เปลี่ยนประเภท S5 · รหัสผลกระทบจากก่อนถือ · ตรึงรอบ) (ผู้รอ 2) ⇒ ถือ ok · เผยแพร่ IMPACT_CHANGED|IMPACT_UNRESOLVED · รอบคง v1 ราคา/เตียงไม่เปลี่ยน · ข้อคงที่ (ลำดับเผยแพร่ก่อน = H-4)", async () => {
    needSetup(); const v = await mkVes("X4", { muts: [{ op: "type", cabin: "S5", type: "D" }] }); const p = await mkProd(v); const d = await mkBerthDep(v, p, nextDate());
    const lines = [bl(p, d, [await cab(d, "S5")])]; const qv = V(await qt(SC(), lines), "quote"); const tok = String(okR(await preview(v2of(v)), "preview").impactToken);
    const b = await lockDep(d); let rh: Rec = {}, rp: Rec = {};
    try { const ph = holdB(SC(), lines, { q: qv }).then((h) => h.r); await mustWait(b, 1); const pp = publishV(v2of(v), { pin: [d], token: tok }); await mustWait(b, 2); await release(b); rh = await withTimeout(ph, 60_000, "hold"); rp = await withTimeout(pp, 60_000, "publish"); } finally { await release(b); }
    noDead(rh, "hold"); noDead(rp, "publish"); okR(rh, "ถือ"); failR(rp, ["IMPACT_CHANGED", "IMPACT_UNRESOLVED"], "เผยแพร่");
    eq((await depRow(d)).v, v.v1.versionId, "คง v1"); await binv(d);
  });
  await st2("X-5", "#10 ต่ออายุ SHOP_CONFIRM ∥ ตัวกวาด บน hold ของตะกร้า (สองลำดับ · ผู้รอ 2): กวาดก่อน ⇒ EXPIRED + ต่ออายุ HOLD_EXPIRED + เตียง FREE · ต่ออายุก่อน ⇒ ACTIVE + เตียง HELD · ข้อคงที่", async () => {
    const { v, p } = await kfx();
    for (const order of ["sweepFirst", "extendFirst"] as const) {
      const d = await mkBerthDep(v, p, nextDate()); const h = await holdBOk(SC(), [bl(p, d, [await cab(d, "S3")])], { purpose: "SHOP_CONFIRM" }); const hid = strs(h.v.holdIds)[0] ?? "";
      const E = new Date(String((await holdRow(hid)).expiresAt)).getTime();
      const b = await lockDep(d); let rs: Rec = {}, re: Rec = {};
      try {
        const S = () => sweep(new Date(E + 1_000)), X = () => tsoft("extendHold", SC({ now: new Date(E - 1_000) }), { holdId: hid });
        const f1 = order === "sweepFirst" ? S() : X(); await mustWait(b, 1); const f2 = order === "sweepFirst" ? X() : S(); await mustWait(b, 2); await release(b);
        const a1 = await withTimeout(f1, 60_000, "1"), a2 = await withTimeout(f2, 60_000, "2"); [rs, re] = order === "sweepFirst" ? [a1, a2] : [a2, a1];
      } finally { await release(b); }
      noDead(rs, "sweep"); noDead(re, "extend");
      if (order === "sweepFirst") { failR(re, "HOLD_EXPIRED", "ต่อหลังหมด"); eq((await holdRow(hid)).status, "EXPIRED", "กวาดก่อน"); } else { okR(re, "ต่ออายุ"); eq((await holdRow(hid)).status, "ACTIVE", "ต่อก่อน"); }
      await binv(d, order);
    }
  });
  await st2("X-6", "ยืนยัน ∥ ยืนยัน (REHOLD) ของตะกร้าเดียวกันหลังหมดเวลา (ผู้รอ 2) ⇒ การจองของตะกร้า 1 ชุดเท่านั้น · อีกฝ่าย ok:false หรือ replay ผลเดียวกัน · ไม่มี 40P01 · ข้อคงที่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const h = await holdBOk(SC(), [bl(p, d, [await cab(d, "D2")])]);
    const ctx = SC({ now: at(20 * MIN) }); const qv = V(await qt(ctx, h.lines), "quote");
    const b = await lockDep(d); let rs: Rec[] = [];
    try { const pa = confirmB(h, { ctx, q: qv, onExpired: "REHOLD" }); await mustWait(b, 1); const pb = confirmB(h, { ctx, q: qv, onExpired: "REHOLD" }); await mustWait(b, 2); await release(b); rs = await withTimeout(Promise.all([pa, pb]), 90_000, "X-6"); } finally { await release(b); }
    for (const r of rs) noDead(r, "confirm");
    eq([(await basketRows(h.v.basketId)).length, rs.some((r) => r.ok === true)], [1, true], `ผล ${fmt(rs)}`); await binv(d);
  });
  await st2("X-7", "ตะกร้าทัวร์+เตียงผสม (หมดเวลา) ยืนยัน REHOLD ∥ ตัวกวาด (ผู้รอ 2) ⇒ ไม่มี 40P01 · ข้อคงที่ของรอบเตียง · ทัวร์ held = Σ hold ACTIVE", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()), s = await mkSeatDep(p, nextDate());
    const h = await holdBOk(SC(), [bl(p, d, [await cab(d, "D3")]), tl(p, s)]); const ctx = SC({ now: at(20 * MIN) }); const qv = V(await qt(ctx, h.lines), "quote");
    const b = await lockDep([d, s].sort()[0] ?? d); let rc: Rec = {}, rw: Rec = {};
    try { const pc = confirmB(h, { ctx, q: qv, onExpired: "REHOLD" }); await mustWait(b, 1); const pw = sweep(at(20 * MIN)); await mustWait(b, 2); await release(b); rc = await withTimeout(pc, 90_000, "confirm"); rw = await withTimeout(pw, 90_000, "sweep"); } finally { await release(b); }
    noDead(rc, "confirm"); noDead(rw, "sweep"); INFO.push(`X-7: confirm ${String(rc.ok)}/${String(rc.code ?? "")}`);
    await binv(d); eq((await counters(s))[2], await n1(`SELECT COALESCE(sum("qtyPublic" + "qtyAllot"), 0)::int AS n FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [s]), "ทัวร์ held");
  });
  await st2("X-8", "r1 มติ (2) 1c ทีละบรรทัดหลัง 1a ครบ: ตะกร้า [S1, S2] ∥ [S2, S1] บนรอบเดียว (ผู้รอ 2) ⇒ สำเร็จหนึ่ง อีกฝ่าย BERTH_TAKEN · ไม่มี 40P01 · ข้อคงที่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const a = bl(p, d, [await cab(d, "S1")]), b2 = bl(p, d, [await cab(d, "S2")]);
    const la = [a, b2], lb = [b2, a]; const qa = V(await qt(SC(), la), "qa"), qb = V(await qt(SC(), lb), "qb");
    const b = await lockDep(d); let rs: Rec[] = [];
    try { const pa = holdB(SC(), la, { q: qa }).then((h) => h.r); await mustWait(b, 1); const pb = holdB(SC(), lb, { q: qb }).then((h) => h.r); await mustWait(b, 2); await release(b); rs = await withTimeout(Promise.all([pa, pb]), 60_000, "X-8"); } finally { await release(b); }
    judgeOne(rs, "X-8"); await binv(d);
  });
  await st2("X-9", "r1 มติ (2) ข้ามสองรอบ: ตะกร้า [รอบ1 S1, รอบ2 S2] ∥ [รอบ2 S2, รอบ1 S1] (ตัวขวางถือ 1a ทั้งสองรอบ · ผู้รอ 2) ⇒ สำเร็จหนึ่ง อีกฝ่าย BERTH_TAKEN · ไม่มี 40P01 · ข้อคงที่ทั้งสองรอบ", async () => {
    const { v, p } = await fx(); const d1 = await mkBerthDep(v, p, nextDate()), d2 = await mkBerthDep(v, p, nextDate());
    const x = bl(p, d1, [await cab(d1, "S1")]), y = bl(p, d2, [await cab(d2, "S2")]); const qa = V(await qt(SC(), [x, y]), "qa"), qb = V(await qt(SC(), [y, x]), "qb");
    const b = await blocker(`SELECT id FROM "TripDeparture" WHERE id = ANY($1::text[]) ORDER BY id FOR UPDATE`, [[d1, d2]]); let rs: Rec[] = [];
    try { const pa = holdB(SC(), [x, y], { q: qa }).then((h) => h.r); await mustWait(b, 1); const pb = holdB(SC(), [y, x], { q: qb }).then((h) => h.r); await mustWait(b, 2); await release(b); rs = await withTimeout(Promise.all([pa, pb]), 60_000, "X-9"); } finally { await release(b); }
    judgeOne(rs, "X-9"); await binv(d1); await binv(d2);
  });
  await st2("X-10", "r1 ลำดับล็อกหลัก 1.4 ของตะกร้า: ขณะ holdTrips รอ 1a (ตัวขวางถือแถวรอบ · ผู้รอ 1) แถวเตียงของเคบินที่ขอยังไม่ถูกล็อก (FOR UPDATE NOWAIT ได้) — 1c หลัง 1a · ปล่อยแล้วถือสำเร็จ · ข้อคงที่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const lines = [bl(p, d, [await cab(d, "D4")])]; const qv = V(await qt(SC(), lines), "quote"); const u = await ids(d, ["D4"]);
    const b = await lockDep(d); let probe = "", r: Rec = {};
    try {
      const pr = holdB(SC(), lines, { q: qv }).then((h) => h.r); await mustWait(b, 1);
      const c = await newClient(); try { await c.query("BEGIN"); await c.query(`SELECT id FROM "TripUnit" WHERE id = ANY($1::text[]) FOR UPDATE NOWAIT`, [u]); probe = "FREE"; } catch (e) { probe = pgCode(e) === "55P03" ? "LOCKED" : `ERR ${errMsg(e).slice(0, 60)}`; } finally { await c.query("ROLLBACK").catch(() => undefined); await c.end().catch(() => undefined); }
      await release(b); r = await withTimeout(pr, 60_000, "hold");
    } finally { await release(b); }
    eq(probe, "FREE", "แถวเตียงถูกล็อกก่อน 1a"); okR(r, "ถือ"); await binv(d);
  });
  groupLine("X");

  // ═══════════════ T แยกร้าน ═══════════════
  section("T", "แยกร้าน/หน่วย: เคบิน/hold ของร้านอื่นใช้ไม่ได้");
  await st2("T-1", "ร้าน B ขอใบเสนอเหมาเคบินของรอบร้าน A ⇒ NOT_FOUND · ร้าน A ใช้รอบของตัวเองแต่ wholeCabinIds ของเรือร้าน B ⇒ NOT_FOUND · ไม่มีการเขียน", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    const vb = await mkVes("TB", { t: tB, u: uB }); const pb = await mkProd(vb); const db2 = await mkBerthDep(vb, pb, nextDate()); const s0 = await snap([d]);
    failR(await qt(SCB(), [bl(p, d, [await cab(d, "D1")])]), "NOT_FOUND", "B ใช้รอบ A");
    failR(await qt(SC(), [bl(p, d, [await cab(db2, "D1")])]), "NOT_FOUND", "A ใช้เคบิน B"); await sameSnap(s0, [d], "แยกร้าน");
  });
  groupLine("T");

  // ═══════════════ N ทางทัวร์เดิม ═══════════════
  section("N", "ทางทัวร์ (deckPlanVersionId NULL) = ทางเดิมทุกบิต: จำนวน SQL 6 ทาง + ตะกร้า · requestHash · ผล");
  const PIN_SQL: Record<string, number> = { placeHold: 17, convertHold: 7, moveSold: 17, releaseHold: 15, returnSold: 11, extendHold: 11, holdTrips: 43, bookTripsNow: 84 }; // ทัวร์: วัดบน 3248b9241 (ก่อน a1b)
  await st("N-1", "จำนวน SQL ทางสำเร็จบนรอบนับที่นั่ง (placeHold convertHold moveSold releaseHold returnSold extendHold = ค่าหลัง a1a · holdTrips bookTripsNow = ค่าก่อน a1b) · ไม่มีคำสั่งอ่าน deckPlanVersionId/TripUnit เพิ่ม", async () => {
    const { p } = await fx(); const d = await mkSeatDep(p, nextDate()), src = await mkSeatDep(p, nextDate(), { sold: 4 });
    await tsoft("placeHold", SC(), { departureId: d, qty: 1, idempotencyKey: key() }); await holdB(SC(), [tl(p, d, 1)]); // อุ่นแคช
    const measure = async (f: () => Promise<Rec>) => { sqlLog.length = 0; logging = true; let r: Rec; try { r = await f(); } finally { logging = false; } return { n: sqlLog.length, extra: sqlLog.filter((x) => (/deckPlanVersionId/.test(x) && !/^\s*UPDATE/i.test(x)) || /"TripUnit"/.test(x)).length, r }; };
    const m: Record<string, { n: number; extra: number; r: Rec }> = {};
    m.placeHold = await measure(() => tsoft("placeHold", SC(), { departureId: d, qty: 1, idempotencyKey: key() }));
    m.convertHold = await measure(() => tsoft("convertHold", SC(), { holdId: String(R(m.placeHold?.r.value).holdId) }));
    m.moveSold = await measure(() => tsoft("moveSold", SC(), { fromDepartureId: src, toDepartureId: d, qty: 1 }));
    const h2 = String(V(await tsoft("placeHold", SC(), { departureId: d, qty: 1, idempotencyKey: key() }), "ถือ").holdId);
    m.releaseHold = await measure(() => tsoft("releaseHold", SC(), { holdId: h2, reason: "วัด SQL" }));
    m.returnSold = await measure(() => tsoft("returnSold", SC(), { departureId: src, qty: 1 }));
    const h3 = String(V(await tsoft("placeHold", SC(), { departureId: d, qty: 1, purpose: "SHOP_CONFIRM", idempotencyKey: key() }), "ถือ").holdId);
    m.extendHold = await measure(() => tsoft("extendHold", SC({ now: at(HOUR) }), { holdId: h3 }));
    const lq = [tl(p, d, 1)]; const qv = V(await qt(SC(), lq), "quote");
    m.holdTrips = await measure(async () => (await holdB(SC(), lq, { q: qv })).r);
    m.bookTripsNow = await measure(() => bookNowB(SC(), lq, { q: qv }));
    INFO.push(`N-1: SQL ${Object.entries(m).map(([k, x]) => `${k} ${x.n}`).join(" · ")}`);
    for (const [k, x] of Object.entries(m)) { eq([x.r.ok, k === "holdTrips" || k === "bookTripsNow" ? "-" : x.extra], [true, k === "holdTrips" || k === "bookTripsNow" ? "-" : 0], `${k}: ผล/คำสั่งเตียง`); /* ตะกร้า: ตัวโหลดราคาอ่าน deckPlanVersionId อยู่แล้วก่อนใบ ⇒ ตรึงด้วยจำนวน SQL */ if ((PIN_SQL[k] ?? -1) >= 0) eq(x.n, PIN_SQL[k], `${k}: จำนวน SQL`); }
  });
  await st("N-2", "requestHash ของ hold ทัวร์ในตะกร้า = holdRequestHash({departureId, qty, purpose PAYMENT, bookingId null, basketId}) ทุกไบต์ (ไม่มีคีย์ unitIds) · ใบเสนอทัวร์ไม่มี splitImpacts", async () => {
    const { p } = await fx(); const s = await mkSeatDep(p, nextDate()); const h = await holdBOk(SC(), [tl(p, s)]); const hr = (await holdsOfBasket(h.v.basketId))[0] ?? {};
    eq((await holdRow(String(hr.id))).requestHash, (CAP?.holdRequestHash as AnyFn)({ departureId: s, qty: 2, purpose: "PAYMENT", bookingId: null, basketId: h.v.basketId }), "requestHash");
    ok(!("splitImpacts" in h.q) || h.q.splitImpacts == null, "splitImpacts บนทัวร์");
  });
  // ORACLE-EDIT L1.4a1b r2 (มติผู้คุมหลังผู้ตรวจโค้ด 0b289078c · จุดเบี่ยง 5 รับแล้ว): ตะกร้าหลายรอบ = เวลาหมดของ hold ที่หมดก่อน · ตะกร้ารอบเดียว = เท่าเดิม
  await st2("N-3", "r2 holdTrips value.expiresAt: ตะกร้าทัวร์รอบเดียว = holdExpiry ของรอบ (เท่าเดิม · 15 นาที) · ตะกร้าทัวร์สองรอบ (holdMinutes รายสินค้า 15 / 60) = เวลาของ hold ที่หมดก่อน (15 นาที) ทั้งทางสร้างและทางซ้ำคีย์ · เวลาของ hold แต่ละตัวถูกต้อง", async () => {
    const { v } = await fx(); const pA = await mkProd(v), pB = await mkProd(v); // holdMinutes ตั้งได้ระดับ UNIT/PRODUCT ⇒ สองสินค้า
    const s1 = await mkSeatDep(pA, nextDate()), s2 = await mkSeatDep(pB, nextDate()), s3 = await mkSeatDep(pA, nextDate());
    await setS(tA, "oa", [{ key: "trips.sell.holdMinutes", scope: "PRODUCT", scopeId: pA.id, value: 15 }, { key: "trips.sell.holdMinutes", scope: "PRODUCT", scopeId: pB.id, value: 60 }]);
    eq(new Date(String((await holdBOk(SC(), [tl(pA, s3)])).v.expiresAt)).getTime(), at(15 * MIN).getTime(), "รอบเดียว = เท่าเดิม");
    const lines = [tl(pB, s2), tl(pA, s1)]; const h = await holdBOk(SC(), lines);
    const hs = await holdsOfBasket(h.v.basketId); eq(hs.map((x) => new Date(String(x.expiresAt)).getTime()).sort(), [at(15 * MIN).getTime(), at(60 * MIN).getTime()], "เวลาของ hold");
    eq(new Date(String(h.v.expiresAt)).getTime(), at(15 * MIN).getTime(), "ทางสร้าง = หมดก่อน");
    eq(new Date(String(R((await holdB(SC(), lines, { key: h.key, q: h.q })).r.value).expiresAt)).getTime(), at(15 * MIN).getTime(), "ทางซ้ำ = หมดก่อน");
  });
  groupLine("N");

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
console.log(`\n===== QC TRIPS L1.4 a1b · ขายเหมาเคบินผ่านตะกร้า =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
