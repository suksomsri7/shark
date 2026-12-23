// QC — TRIPS L1.5 d · จอร้านที่มีผลจริงเมื่อขายเรือออนไลน์ (จำนวนคืน · รับเงินตามงวด · hold ของลูกค้าเว็บ · ราคาทารก · ยกเลิกรอบขณะยังไม่จ่าย) · ข้อสอบรอบ 0 (เขียนก่อนมีโค้ด · 23 ธ.ค. 2569 · ฐาน session/trips @314130999) — ผู้สร้างห้ามแก้ (แย้ง = ORACLE-EDIT เฉพาะผู้คุม)
// สัญญา = ledger/trips-briefs/L1.5-current.md (รอบ d) · ภาพ ledger/design-trips/03d-liveaboard-shop-fixes.md
// กลุ่ม: N จำนวนคืน · D รับเงินตามงวด · F ราคาทารก (ส่วน d1) · H hold ลูกค้าเว็บ · C ยกเลิกรอบ (ส่วน d2) · L ข้อความ · Z ปิดท้าย
// 🔴 ข้อพฤติกรรมเดินทางจริง: จอจริง (--base) → server action → บริการ → ฐาน แล้วเทียบกับผลของบริการที่เรียกในกระบวนการนี้ (ชุดนี้ไม่คำนวณเงินเอง นอกจากจำนวนวัน = คืน + 1)
// 🔴 "ยังไม่สร้าง" (NOTBUILT) = ข้อ st2 จนกว่ามี data-testid หลักของกลุ่มในไฟล์จอ (MARK) · ข้อ st = จริงตั้งแต่ฐาน ต้องเขียวเสมอ · ฟิกซ์เจอร์ล้ม (FixFail) = FAIL เสมอ
// 🔴 ร้านชั่วคราว slug `trips-l15d-*` สร้างเองลบเองใน finally + กวาดค้างตอนเริ่ม · ไม่ยิงเครือข่ายออก (นอกจาก --base 127.0.0.1)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.5d.mts --base http://127.0.0.1:3241 [--part d1|d2] [--ids N-1,D-2] [--shots <dir>]
import { createHash, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-l1.5d";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;
const argOf = (n: string) => { const i = process.argv.indexOf(n); return i >= 0 ? String(process.argv[i + 1] ?? "") : ""; };
const BASE = argOf("--base").replace(/\/$/, "");
if (BASE && !/^http:\/\/127\.0\.0\.1:\d+$/.test(BASE)) { console.error(`🔴 ${LABEL}: --base ต้องเป็น http://127.0.0.1:<port>`); process.exit(2); }
const SHOTS = argOf("--shots");
const ONLY = argOf("--ids").split(",").filter(Boolean);
const PART = argOf("--part");
if (PART && PART !== "d1" && PART !== "d2") { console.error(`🔴 ${LABEL}: --part ต้องเป็น d1 หรือ d2`); process.exit(2); }

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "SKIP" | "NOTBUILT";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class SkipErr extends Error {}
/** ฟิกซ์เจอร์ล้ม (ก่อนถึงสิ่งที่ข้อตรวจ) = FAIL เสมอ */
class FixFail extends Error {}
const INFO: string[] = [];
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 500);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 700); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const num = (v: unknown) => Number(v ?? NaN);
const hex = (n = 6) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
/** ส่วนหน้าของทุก id ที่ชุดนี้สร้าง — ใช้จับ id ภายในที่หลุดบนหน้า */
const IDP = "zzqcd";
const rid = (p: string) => `${IDP}${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-l15d-";
const EMAIL_PREFIX = "trips-l15d-";
const PREPASS: string[] = [];
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");
/** สร้างแล้วต่อกลุ่ม = มี data-testid หลักของกลุ่มในไฟล์จอ (ใช้แยก "ยังไม่สร้าง" กับ "ผิด" เท่านั้น · ไม่ใช่เกณฑ์ผ่าน) */
const MARK: Record<string, [string, string]> = {
  N: ["src/components/trips/ProductsScreenEditor.tsx", "trips-option-nights"], D: ["src/components/trips/BookingDialogs.tsx", "trips-pay-due"], F: ["src/components/trips/LiveaboardTab.tsx", "trips-lvb-infant-full"],
  H: ["src/components/trips/berths/BerthHold.tsx", "berth-hold-online"], C: ["src/components/trips/DepartureCancel.tsx", "trips-depcancel-unpaid"],
};
const built = (g: string) => { const m = MARK[g]; return m ? read(m[0]).includes(m[1]) : true; };
const PARTS: Record<string, string> = { N: "d1", D: "d1", F: "d1", H: "d2", C: "d2" };
const record = (id: string, name: string, res: Res, why: string) => { cks.push({ id, res, why }); console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ "} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`); };
const runCk = async (id: string, name: string, fn: () => unknown | Promise<unknown>, later: boolean) => {
  const g = id.split("-")[0] ?? "", B = built(g);
  if ((ONLY.length && !ONLY.includes(id)) || (PART && PARTS[g] && PARTS[g] !== PART)) return;
  try {
    await fn();
    if (later && !B) { PREPASS.push(id); record(id, name, "NOTBUILT", "ผลบนฐานตรงกับที่คาดแล้ว — นับเมื่อกลุ่มนี้สร้าง"); return; }
    record(id, name, "PASS", "");
  } catch (e) {
    const why = e instanceof AssertFail || e instanceof SkipErr || e instanceof FixFail ? e.message : `throw: ${errMsg(e)}`;
    record(id, name, e instanceof SkipErr ? "SKIP" : later && !B && !(e instanceof FixFail) ? "NOTBUILT" : "FAIL", why);
  }
};
/** จริงตั้งแต่ฐาน */
const st = (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, false);
/** ของใหม่รอบ d */
const st2 = (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, true);
/** ก่อนถึงสิ่งที่ข้อตรวจ — ล้ม = FAIL แม้ยังไม่สร้าง */
const fix = async <T,>(what: string, f: () => Promise<T>): Promise<T> => { try { return await f(); } catch (e) { throw new FixFail(`ฟิกซ์เจอร์ ${what}: ${errMsg(e)}`); } };
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const tryImport = async (spec: string): Promise<Rec> => R(await import(spec));

// ═══════════════ สเปกผัง ═══════════════
const DEL_ORDER = ["VesselBerth", "VesselCabin", "VesselDeck", "VesselDeckPlanVersion", "VesselCabinProfile", "VesselCabinType", "Vessel"] as const;
const MIN = 60_000, DAY = 86_400_000;
const pad = (n: number, w: number) => String(n).padStart(w, "0");
const sk = (d: number, c: number, b: number) => `${pad(d, 3)}|${pad(c, 4)}|${pad(b, 2)}`;
type CabinSpec = { code: string; deck: number; type: string; beds: number; closed?: boolean };
const cb = (code: string, deck: number, type: string, beds = 2, closed = false): CabinSpec => ({ code, deck, type, beds, closed });
/** ผังภาพ 03ก: ดาดฟ้าบน M1 M2 D1 D2 · ดาดฟ้าล่าง D3 D4 S1 S2 S3 S4 */
const SPEC03: CabinSpec[] = [cb("M1", 1, "M"), cb("M2", 1, "M"), cb("D1", 1, "D"), cb("D2", 1, "D"), cb("D3", 2, "D"), cb("D4", 2, "D"), cb("S1", 2, "S"), cb("S2", 2, "S"), cb("S3", 2, "S"), cb("S4", 2, "S")];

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
}

const BUCKET_IDS: string[] = [];
const USED_CKS: string[] = [];
async function cleanupBuckets(): Promise<void> {
  try {
    for (const t of BUCKET_IDS) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`%${t}%`]);
    if (USED_CKS.length) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key = ANY($1::text[])`, [USED_CKS.flatMap((k) => [`trips:book:none:${k}`, `trips:token:none:${k}`])]);
  } catch (e) { console.log(`  ⚠️ ลบถัง: ${errMsg(e)}`); }
}

// ═══════════════ main ═══════════════
let exitCode = 1;
let BR: Any = null;
const appMods: Rec[] = [];
try {
  const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
  if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
  await cleanupGlobal();

  const TR = await tryImport("@/lib/modules/trips"), DCORE = await tryImport("@/lib/modules/trips/liveaboard/deckplan-core");
  const SET = await tryImport("@/lib/core/settings"), BOOK = await tryImport("@/lib/platform/trips-book"), TPUB = await tryImport("@/lib/platform/trips-public");
  appMods.push(await tryImport("@/lib/core/db"));
  const call = async (m: Rec, name: string, ...a: unknown[]): Promise<Rec> => { const f = m[name]; if (typeof f !== "function") throw new AssertFail(`ไม่มี ${name}`); return R(await (f as AnyFn)(...a)); };
  const okR = (r: Rec, what: string): Rec => { if (r.ok !== true) throw new AssertFail(`${what}: ได้ ${fmt(r)}`); return r; };

  // ── ร้าน A (ราคารวม VAT) · ร้าน B (ราคายังไม่รวม VAT) ──
  const tA = rid("tA"), tB = rid("tB"), uA = rid("uA"), uB = rid("uB"), oA = rid("oa"), oB = rid("ob");
  const SA = `${SLUG}${STAMP}-a`, SB = `${SLUG}${STAMP}-b`;
  const NAME_A = "อันดามันไดฟ์", NAME_B = "Andaman VAT Shop";
  const now = () => new Date();
  const setS = async (t: string, u: string, o: string, kv: Record<string, unknown>) => {
    okR(await call(SET, "setSettings", { role: "OWNER", unitAccess: ["*"], permissions: {}, userId: o }, { tenantId: t }, Object.entries(kv).map(([key, value]) => ({ key, scope: "UNIT", scopeId: u, value })), { ackLegalWarn: true }), "setSettings");
  };
  const base = { "trips.sell.departureHorizonDays": 365, "trips.tax.vatRegistered": { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 }, "trips.pay.depositPct": 30, "trips.pay.depositBase": "TRIP_ONLY", "trips.pay.balanceDueDaysBefore": 60, "trips.sell.holdMinutes": 35, "trips.public.bookingEnabled": true };
  for (const [t, u, o, slug, name, tag] of [[tA, uA, oA, SA, NAME_A, "a"], [tB, uB, oB, SB, NAME_B, "b"]] as const) {
    await insertRow(pool, "Tenant", { id: t, name, slug, status: "ACTIVE", updatedAt: now() }); tenantIds.push(t); BUCKET_IDS.push(t, u);
    await insertRow(pool, "BusinessUnit", { id: u, tenantId: t, type: "TRIPS", name: `unit ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: now() });
    await insertRow(pool, "User", { id: o, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `owner ${tag}`, updatedAt: now() });
    await insertRow(pool, "Membership", { id: rid("mb"), userId: o, tenantId: t, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: "{}", acceptedAt: now(), updatedAt: now() });
    await setS(t, u, o, { ...base, ...(tag === "a" ? { "trips.public.shopContact": { phone: "076 123 456", line: "@andamandive", address: null } } : { "trips.tax.priceIncludesVat": false }) });
  }

  // ── เรือ · ผัง · สินค้า · รอบ ──
  type Ves = { t: string; u: string; id: string; ver: string; types: Record<string, string> };
  type Prod = { id: string; opt: string; t: string; u: string; slug: string; pax: Record<string, string>; v: Ves };
  type Dep = { id: string; date: string; p: Prod };
  const TYPE_NAME: Record<string, Rec> = { M: { th: "มาสเตอร์", en: "Master" }, D: { th: "ดีลักซ์", en: "Deluxe" }, S: { th: "สแตนดาร์ด", en: "Standard" } };
  const DECK_NAME: Record<number, Rec> = { 1: { th: "ดาดฟ้าบน", en: "Upper deck" }, 2: { th: "ดาดฟ้าล่าง", en: "Lower deck" } };
  const mkVes = async (spec: CabinSpec[], t = tA, u = uA): Promise<Ves> => {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      const id = rid("ves"), ver = rid("ver"), rsc = rid("rs"), types: Record<string, string> = {}, decks = new Map<number, string>(), seq = new Map<number, number>();
      await insertRow(c, "TripResource", { id: rsc, tenantId: t, unitId: u, kind: "BOAT", name: "เรือทดสอบ d", seats: 40, active: true, updatedAt: now() });
      await insertRow(c, "Vessel", { id, tenantId: t, unitId: u, code: `V${hex(3).toUpperCase()}`, name: { th: "MV อันดามัน เอ็กซ์พลอเรอร์", en: "MV Andaman Explorer" }, status: "ACTIVE", maxGuests: 40, photoFileIds: [], resourceId: rsc, updatedAt: now() });
      for (const k of ["M", "D", "S"]) { const ty = rid("typ"); await insertRow(c, "VesselCabinType", { id: ty, tenantId: t, unitId: u, vesselId: id, code: k, name: TYPE_NAME[k], basePriceMinor: 100_000, currency: "THB", photoFileIds: [], sortOrder: 0, status: "ACTIVE", updatedAt: now() }); types[k] = ty; }
      await insertRow(c, "VesselDeckPlanVersion", { id: ver, tenantId: t, unitId: u, vesselId: id, version: 1, status: "DRAFT", updatedAt: now() });
      for (const d of [...new Set(spec.map((s) => s.deck))]) { const dk = rid("dk"); await insertRow(c, "VesselDeck", { id: dk, tenantId: t, unitId: u, versionId: ver, name: DECK_NAME[d], sortOrder: d, canvas: { mode: "GRID", cols: 12, rows: 4 }, areas: [], updatedAt: now() }); decks.set(d, dk); }
      for (const s of spec) {
        const ck = rid("ck"), cid = rid("cb"), so = seq.get(s.deck) ?? 0; seq.set(s.deck, so + 1);
        await insertRow(c, "VesselCabinProfile", { id: rid("pf"), tenantId: t, unitId: u, vesselId: id, cabinKey: ck, photoFileIds: [], features: {}, ensuite: true, updatedAt: now() });
        await insertRow(c, "VesselCabin", { id: cid, tenantId: t, unitId: u, versionId: ver, vesselId: id, deckId: decks.get(s.deck) ?? "", cabinKey: ck, code: s.code, cabinTypeId: types[s.type] ?? "", bedType: "TWIN_OR_DOUBLE", sellPerBerth: false, layout: { x: so * 2, y: s.deck, w: 2, h: 1 }, sortOrder: so, updatedAt: now() });
        for (let i = 0; i < s.beds; i++) await insertRow(c, "VesselBerth", { id: rid("bt"), tenantId: t, unitId: u, versionId: ver, cabinId: cid, berthKey: rid("bk"), code: String(i + 1), sortOrder: i, sortKey: sk(s.deck, so, i), bedKind: "SINGLE", sellable: !(s.closed && i === s.beds - 1), updatedAt: now() });
      }
      await c.query(pubSql(ver, "2026-01-01"));
      await c.query("COMMIT");
      return { t, u, id, ver, types };
    } catch (e) { await c.query("ROLLBACK").catch(() => undefined); throw e; } finally { c.release(); }
  };
  const TITLE = { th: "สิมิลัน · เกาะบอน · ริเชลิว 4 คืน", en: "Similan · Koh Bon · Richelieu, 4 nights" };
  const BODY = {
    summary: { th: "ทริปดำน้ำค้างคืนบนเรือ สี่คืนในอุทยานฝั่งอันดามัน", en: "Four nights diving the Andaman marine parks" },
    itinerary: { th: "วันแรก ออกเรือช่วงเช้า\nวันสุดท้าย กลับถึงท่าช่วงบ่าย", en: "Day 1 morning departure\nLast day back at the pier in the afternoon" },
    includes: { th: "อาหารทุกมื้อ ถังอากาศ ตะกั่ว" }, // ตั้งใจไม่มีอังกฤษ ⇒ fallback
    note: { th: "QC_PRIVATE_NOTE" }, supplier: "QC_PRIVATE_NOTE", cost: 123,
  };
  const PRICE = { M: [3_890_000, 3_490_000], D: [3_290_000, 2_890_000], S: [2_790_000, 2_390_000] } as Record<string, number[]>;
  const mkProd = async (v: Ves, o: { status?: string; infant?: boolean; price?: Record<string, number[]>; fee?: boolean; title?: Rec } = {}): Promise<Prod> => {
    const id = rid("prd"), opt = rid("opt"), slug = `lvb-${hex(5)}`, w = { tenantId: v.t, unitId: v.u, productId: id }, pax: Record<string, string> = {};
    await insertRow(pool, "TripProduct", { id, tenantId: v.t, unitId: v.u, slug, productType: "LIVEABOARD", sourceKind: "OWN", status: o.status ?? "ACTIVE", title: JSON.stringify(o.title ?? TITLE), body: JSON.stringify(BODY), meetingPoint: JSON.stringify({ text: { th: "ท่าเรือทับละมุ", en: "Thap Lamu pier" }, staffNote: "QC_PRIVATE_NOTE" }), currency: "THB", deepDive: false, crossBorder: false, vesselId: v.id, updatedAt: now() });
    await insertRow(pool, "TripOption", { id: opt, ...w, name: JSON.stringify({}), durationMin: null, nights: 4, sortOrder: 1, active: true, updatedAt: now() });
    for (const [i, [code, th, en, seat]] of ([["ADULT", "นักดำน้ำ", "Diver", true], ["GUEST", "ไม่ดำน้ำ", "Non-diver", true], ...(o.infant ? [["INFANT", "ทารก", "Infant", false]] : [])] as [string, string, string, boolean][]).entries()) {
      pax[code] = rid("pt"); await insertRow(pool, "TripPaxType", { id: pax[code], ...w, code, label: JSON.stringify({ th, en }), countsCapacity: seat, active: true, sortOrder: i, updatedAt: now() });
      for (const [k, p] of Object.entries(o.price ?? PRICE)) await insertRow(pool, "TripPrice", { id: rid("pr"), ...w, optionId: null, paxTypeId: pax[code], cabinTypeId: v.types[k] ?? "", seasonId: null, departureId: null, currency: "THB", amountMinor: seat ? (p[i] ?? 0) : 0, weekdayMask: null, priority: 0, updatedAt: now() });
    }
    if (o.fee !== false) await insertRow(pool, "TripExtra", { id: rid("xp"), ...w, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: 180_000, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), active: true, updatedAt: now() });
    return { id, opt, t: v.t, u: v.u, slug, pax, v };
  };
  const mkDep = async (p: Prod, date: string, status = "OPEN"): Promise<Dep> => {
    const by = async (sql: string) => q<Rec>(sql, [p.v.ver]);
    const rows = { decks: await by(`SELECT id, name, "sortOrder", canvas, areas, "backgroundFileId" FROM "VesselDeck" WHERE "versionId" = $1 ORDER BY "sortOrder", id`), cabins: await by(`SELECT id, "deckId", "cabinKey", code, "cabinTypeId", "bedType", "sellPerBerth", "sortOrder", layout FROM "VesselCabin" WHERE "versionId" = $1 ORDER BY "deckId", "sortOrder", id`), berths: await by(`SELECT id, "cabinId", "berthKey", code, "sortOrder", "sortKey", "bedKind", sellable FROM "VesselBerth" WHERE "versionId" = $1 ORDER BY "sortKey", id`) };
    const us = asArr((DCORE.unitsForVersion as AnyFn)(rows)), id = rid("dep"), startsAt = new Date(`${date}T01:00:00Z`);
    await insertRow(pool, "TripDeparture", { id, tenantId: p.t, unitId: p.u, productId: p.id, optionId: p.opt, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 4 * DAY + 8 * 60 * MIN), status, capacity: us.filter((x) => x.status === "FREE").length, vesselId: p.v.id, deckPlanVersionId: p.v.ver, cutoffAt: startsAt, updatedAt: now() });
    await pool.query(`INSERT INTO "TripUnit" (id, "tenantId", "unitId", "departureId", "berthId", "cabinId", "sortKey", status, version, "updatedAt") SELECT x.id, $1, $2, $3, x.b, x.c, x.s, x.st, 0, now() FROM unnest($4::text[], $5::text[], $6::text[], $7::text[], $8::text[]) AS x(id, b, c, s, st)`,
      [p.t, p.u, id, ...["id", "berthId", "cabinId", "sortKey", "status"].map((k) => us.map((x) => String(x[k])))]);
    return { id, date, p };
  };
  /** วันที่ n วันจากวันนี้ (เวลาร้าน) */
  const inDays = (n: number) => new Date(Date.now() + 7 * 60 * MIN + n * DAY).toISOString().slice(0, 10);
  const plus = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

  const STAFF = (t = tA) => ({ tenantId: t, unitId: t === tA ? uA : uB, channel: "COUNTER", actor: { kind: "STAFF", userId: t === tA ? oA : oB }, now: now(), locale: "th" });
  const cabId = async (d: Dep, code: string) => String((await q<Rec>(`SELECT id FROM "VesselCabin" WHERE "versionId" = $1 AND code = $2`, [d.p.v.ver, code]))[0]?.id ?? "");
  let bkN = 0;
  /** ร้านถือ (HOLD) หรือขาย (SOLD) เคบินผ่านบริการจริง ทีละห้อง */
  const occupy = async (d: Dep, codes: string[], how: "HOLD" | "SOLD" = "HOLD") => {
    for (const c of codes) {
      const ctx = STAFF(d.p.t), beds = Number((await q<Rec>(`SELECT count(*)::int AS n FROM "VesselBerth" WHERE "cabinId" = $1`, [await cabId(d, c)]))[0]?.n ?? 2);
      const lines = [{ productKind: "TRIP", unitId: d.p.u, productId: d.p.id, slotId: d.id, optionId: d.p.opt, pax: [{ paxTypeId: d.p.pax.ADULT, qty: beds }], wholeCabinIds: [await cabId(d, c)], extras: [] }];
      const qv = R(okR(await call(TR, "quoteTrips", ctx, { lines }, {}), `quoteTrips ${c}`).value), arg = { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `o${hex(8)}` };
      if (how === "HOLD") okR(await call(TR, "holdTrips", ctx, arg, {}), `holdTrips ${c}`);
      else okR(await call(TR, "bookTripsNow", ctx, { ...arg, booker: { name: `QC ${++bkN}`, phone: `08${String(10_000_000 + bkN * 7919 + Number.parseInt(hex(2), 16)).slice(-8)}` }, pay: { method: "PAY_LATER" } }, {}), `bookTripsNow ${c}`);
    }
  };
  const pck = () => { const k = `pc_${hex(20)}`; USED_CKS.push(k); return k; };
  const tok = (d: Dep) => String((TPUB.bookSlotToken as AnyFn)(d.p.t, d.id));
  const refOf = async (d: Dep, code: string) => String((TPUB.bookCabinRef as AnyFn)(process.env.SESSION_SECRET, d.p.t, d.id, await cabId(d, code)));
  const shopOf = (p: Prod) => (p.t === tA ? SA : SB);
  const sel = async (d: Dep, codes: string[], pax: Record<string, number> = {}): Promise<Record<string, string>> => ({ d: d.date, t: tok(d), ...(codes.length ? { c: (await Promise.all(codes.map((c) => refOf(d, c)))).join(",") } : {}), ...Object.fromEntries(Object.entries(pax).map(([k, n]) => [`n.${k}`, String(n)])) });
  const vmR = (p: Prod, query: Rec, shop = shopOf(p)) => call(BOOK, "loadBookLiveaboardVM", { shop, productSlug: p.slug, query, acceptLanguage: "th", clientKey: pck() });
  const vmOf = async (p: Prod, query: Rec) => R(okR(await vmR(p, query), "loadBookLiveaboardVM").vm);
  const quoteR = (p: Prod, query: Rec) => call(BOOK, "quoteBookSelection", { shop: shopOf(p), productSlug: p.slug, kind: "liveaboard", query, acceptLanguage: "th", clientKey: pck() });
  const sumOf = async (p: Prod, query: Rec) => R(okR(await quoteR(p, query), "quoteBookSelection").summary);
  // ฟิกซ์เจอร์ร่วม: เรือภาพ 03ก + ทริปที่มีทารก
  const V03 = await mkVes(SPEC03), KID = await mkProd(V03, { infant: true });
  let dn = 0;
  /** รอบใหม่ของข้อ (วันไม่ซ้ำ · ห่าง ≥ 100 วัน) */
  const kidDep = async (p: Prod = KID) => mkDep(p, plus(inDays(130), dn++ * 2));

  // ═══════════════ ตัวช่วยของรอบ b2 (platform จริง · นาฬิกาจริงเว้นแต่ระบุ) ═══════════════
  for (const t of [tA, tB]) await insertRow(pool, "PaymentProfile", { id: rid("pp"), tenantId: t, promptpayId: "0812345678", displayName: "QC receiver L15d", updatedAt: now() });
  const nonceFor = (t: string, purpose: "hold" | "confirm", at: Date) => String((BOOK.issueBookFormNonce as AnyFn)({ now: new Date(at.getTime() - MIN), scope: { tenantId: t, purpose } }));
  type Held = { d: Dep; sel: Record<string, string>; total: number; sum: Rec; basketToken: string; sel64: string };
  /** ลูกค้าถือเคบินผ่าน platform จริง */
  const pHold = async (d: Dep, codes: string[], pax: Record<string, number>): Promise<Held> => {
    const s = await sel(d, codes, pax), sum = await sumOf(d.p, s), total = num(sum.totalSatang);
    const r = okR(await call(BOOK, "startBookHold", { shop: shopOf(d.p), productSlug: d.p.slug, kind: "liveaboard", form: { ...s, nonce: nonceFor(d.p.t, "hold", now()), seen: String(total) }, acceptLanguage: "th", clientKey: pck() }), "ถือ");
    return { d, sel: s, total, sum, basketToken: String(r.basketToken), sel64: String(r.sel) };
  };
  const pCheck = (h: Held, at?: Date) => call(BOOK, "loadBookCheckout", { shop: shopOf(h.d.p), basketToken: h.basketToken, sel: h.sel64, lang: "th", acceptLanguage: "th", clientKey: pck() }, at ? { now: at } : undefined);
  const pConfirm = (h: Held) => call(BOOK, "confirmBookHold", { shop: shopOf(h.d.p), basketToken: h.basketToken, sel: h.sel64, form: { name: "ผู้จอง ทดสอบ", phone: `08${String(10_000_000 + Number.parseInt(hex(3), 16)).slice(-8)}`, email: "", accept: "on", nonce: nonceFor(h.d.p.t, "confirm", now()), seen: String(h.total) }, clientKey: pck() });
  const pRelease = (h: Held, o: { shop?: string; sel64?: string } = {}) => call(BOOK, "releaseBookHold", { shop: o.shop ?? shopOf(h.d.p), basketToken: h.basketToken, sel: o.sel64 ?? h.sel64, lang: "th", clientKey: pck() });
  const pRes = async (d: Dep, token: string) => R(okR(await call(BOOK, "openBookReservation", { shop: shopOf(d.p), token, lang: "th", acceptLanguage: "th", clientKey: pck() }), "openBookReservation").vm);
  const booked = async (d: Dep, codes: string[], pax: Record<string, number>) => { const h = await pHold(d, codes, pax); const c = okR(await pConfirm(h), "ยืนยัน"); return { h, token: String(c.token) }; };
  const bookingOf = async (d: Dep) => (await q<Rec>(`SELECT id, code, status, "paidSatang" FROM "TripBooking" WHERE "departureId" = $1 AND channel = 'WEB' ORDER BY "createdAt" DESC LIMIT 1`, [d.id]))[0] ?? {};
  const pay = async (d: Dep, amount: number) => okR(await call(TR, "recordTripPayment", STAFF(d.p.t), { bookingId: String((await bookingOf(d)).id), amountSatang: amount, tender: "PROMPTPAY", idempotencyKey: `dpay_${hex(6)}` }), "รับเงิน");
  const bedsOf = async (d: Dep, code: string) => (await q<Rec>(`SELECT u.status FROM "TripUnit" u WHERE u."departureId" = $1 AND u."cabinId" = $2 ORDER BY u."sortKey"`, [d.id, await cabId(d, code)])).map((x) => String(x.status));
  const liveHolds = async (d: Dep) => q<Rec>(`SELECT id, "qtyPublic", "expiresAt" FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [d.id]);
  /** งวดที่ต้องจ่ายตอนนี้ตามใบเสนอ (dueLocal null · ยอด > 0) */

  /** ร้านเปลี่ยนค่าตั้งชั่วคราว */
  const tidy = async (t: string, u: string, o: string, kv: Rec, back: Rec, f: () => Promise<void>) => { try { await setS(t, u, o, kv); await f(); } finally { await setS(t, u, o, back); } };
  const mkTour = async (): Promise<{ slug: string; dep: string; date: string }> => {
    const id = rid("prd"), opt = rid("opt"), adult = rid("pt"), slug = `tour-${hex(5)}`, dep = rid("dep"), date = inDays(100), w = { tenantId: tA, unitId: uA, productId: id };
    await insertRow(pool, "TripProduct", { id, tenantId: tA, unitId: uA, slug, productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: "ทัวร์ทดสอบ d", en: "QC tour d" }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, vesselId: null, publishedAt: now(), updatedAt: now() });
    await insertRow(pool, "TripOption", { id: opt, ...w, name: JSON.stringify({ th: "รอบเช้า", en: "Morning" }), durationMin: 480, nights: 0, sortOrder: 1, active: true, updatedAt: now() });
    await insertRow(pool, "TripPaxType", { id: adult, ...w, code: "ADULT", label: JSON.stringify({ th: "ผู้ใหญ่", en: "Adult" }), countsCapacity: true, active: true, sortOrder: 0, updatedAt: now() });
    await insertRow(pool, "TripPrice", { id: rid("pr"), ...w, optionId: null, paxTypeId: adult, cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: 150_000, weekdayMask: null, priority: 0, updatedAt: now() });
    const startsAt = new Date(`${date}T01:00:00Z`); await insertRow(pool, "TripDeparture", { id: dep, ...w, optionId: opt, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 8 * 60 * MIN), status: "OPEN", capacity: 10, cutoffAt: startsAt, updatedAt: now() });
    return { slug, dep, date };
  };

  // ═══════════════ ตัวช่วยของรอบ d ═══════════════
  const CX = (t = tA) => ({ tenantId: t, actorUserId: t === tA ? oA : oB });
  const T = (name: string, ...a: unknown[]) => call(TR, name, ...a);
  const row1 = async (sql: string, p: unknown[] = []) => (await q<Rec>(sql, p))[0] ?? {};
  const optRow = (id: string) => row1(`SELECT name, nights, "durationMin" FROM "TripOption" WHERE id = $1`, [id]);
  const statusOf = async (id: string) => String((await row1(`SELECT status FROM "TripProduct" WHERE id = $1`, [id])).status);
  /** สินค้าสร้างผ่านบริการจริงทั้งหมด (ร่าง) — เรือผูกด้วย setProductVessel · ราคาเคบินด้วย setPrice · ไม่มีตัวเลือก */
  const svcProd = async (o: { type?: string; vessel?: Ves | null; price?: boolean } = {}): Promise<Prod> => fix("สินค้าผ่านบริการ", async () => {
    const type = o.type ?? "LIVEABOARD", v = o.vessel === undefined ? V03 : o.vessel, slug = `svc-${hex(5)}`;
    const id = String(okR(await T("createProduct", CX(), { unitId: uA, productType: type, title: { th: type === "TOUR" ? "ทัวร์ทดสอบ d" : "ทริปเรือทดสอบ d", en: type === "TOUR" ? "QC tour d" : "QC liveaboard d" }, slug, currency: "THB" }), "createProduct").id);
    const pax: Record<string, string> = {}; for (const r of await q<Rec>(`SELECT id, code FROM "TripPaxType" WHERE "productId" = $1`, [id])) pax[String(r.code)] = String(r.id);
    if (type === "LIVEABOARD" && v) okR(await T("setProductVessel", CX(), { unitId: uA, productId: id, vesselId: v.id }), "setProductVessel");
    if (o.price !== false) { if (v && type === "LIVEABOARD") for (const k of ["M", "D", "S"]) okR(await T("setPrice", STAFF(), { productId: id, cabinTypeId: v.types[k], paxTypeId: null, currency: "THB", amountMinor: 3_000_000 }), "setPrice"); else okR(await T("setPrice", STAFF(), { productId: id, paxTypeId: pax.ADULT, currency: "THB", amountMinor: 150_000 }), "setPrice"); }
    return { id, opt: "", t: tA, u: uA, slug, pax, v: v ?? V03 };
  });
  const addOpt = async (p: Prod, o: Rec) => String(okR(await T("createOption", CX(), { unitId: uA, productId: p.id, name: { th: "ตัวเลือกทดสอบ", en: "Option" }, ...o }), "createOption").id);
  const addExtra = async (productId: string | null, basis: string, o: Rec = {}) => String(okR(await T("createExtra", CX(), { unitId: uA, productId, kind: "PARK_FEE", basis, mandatory: basis !== "PER_BOAT_NIGHT", priceMinor: 50_000, name: { th: `ค่าอุทยาน ${basis}`, en: `Park fee ${basis}` }, ...o }), "createExtra").id);
  const publish = (p: Prod) => T("publishProduct", CX(), { unitId: uA, productId: p.id });
  let depN = 0;
  /** รอบผ่านบริการจริง (เรือเดียวซ้อนเวลาไม่ได้ ⇒ ห่างกัน 12 วัน) */
  const svcDep = async (p: Prod, opt: string, o: Rec = {}): Promise<Dep> => { const date = plus(inDays(70), depN++ * 12), tour = !(await row1(`SELECT "vesselId" AS v FROM "TripProduct" WHERE id = $1`, [p.id])).v; const id = String(okR(await T("createDeparture", CX(), { unitId: uA, productId: p.id, optionId: opt, localDate: date, departTimeMin: 480, ...(tour ? { capacity: 10 } : {}), ...o }), "createDeparture").id); return { id, date, p }; };
  /** ใบเสนอหน้าร้านจริงของ 2 ผู้ใหญ่ → จำนวน/ยอดของรายการเสริมหนึ่งรายการ */
  const extraLine = async (d: Dep, extraId: string, code = "D1") => {
    const v = R(okR(await T("quoteTrips", STAFF(), { lines: [{ productKind: "TRIP", unitId: uA, productId: d.p.id, slotId: d.id, pax: [{ paxTypeId: d.p.pax.ADULT, qty: 2 }], ...((await row1(`SELECT "deckPlanVersionId" AS v FROM "TripDeparture" WHERE id = $1`, [d.id])).v ? { wholeCabinIds: [await cabId(d, code)] } : {}), extras: [] }] }, {}), "quoteTrips").value);
    const name = String(R((await row1(`SELECT name FROM "TripExtra" WHERE id = $1`, [extraId])).name).th), hit = asArr(asArr(v.lines)[0]?.items).filter((x) => String(x.label ?? "") === name), it = hit[0] ?? {}; if (hit.length > 1) throw new FixFail("ใบเสนอมีรายการซ้ำ"); return { qty: num(it.qty), satang: num(R(it.amount).satang ?? R(it.amount).minor) };
  };
  const bookingId = async (d: Dep) => String((await bookingOf(d)).id);
  const money1 = async (id: string) => R(okR(await T("tripMoneySummary", STAFF(), { bookingId: id }), "tripMoneySummary").value);
  /** งวดแรกที่ยังรับได้ ตามบริการ = ยอดของ tripPaymentIntent (ตัวเดียวกับ QR ของลูกค้า) */
  const intent = async (id: string) => num(R(okR(await T("tripPaymentIntent", STAFF(), { bookingId: id }), "tripPaymentIntent").value).amountSatang);

  // ── เบราว์เซอร์ ──
  const need = () => { if (!BASE) throw new SkipErr("ไม่มี --base"); };
  let ipN = Number.parseInt(hex(1), 16);
  const ip = () => { ipN++; return `100.${64 + (process.pid % 60)}.${(ipN >> 8) & 255}.${ipN & 255}`; };
  const pageOf = async (path: string, o: { lang?: string; w?: number; shop?: boolean; user?: string } = {}): Promise<Any> => {
    BR ??= await (createRequire(import.meta.url)("/tmp/pef/node_modules/playwright-core") as Any).chromium.launch({ executablePath: "/usr/bin/chromium-browser", args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] });
    const c = await BR.newContext({ viewport: { width: o.w ?? 1440, height: 1000 }, extraHTTPHeaders: { "x-forwarded-for": ip(), "accept-language": o.lang ?? "th" } });
    if (o.shop !== false) {
      const tk = `l15d${randomBytes(24).toString("base64url")}`; await insertRow(pool, "Session", { id: rid("se"), userId: o.user ?? oA, tokenHash: createHash("sha256").update(tk).digest("hex"), userAgent: "l15d", idleExpiresAt: new Date(Date.now() + 7_200_000), expiresAt: new Date(Date.now() + 7_200_000) });
      await c.addCookies([["shark_session", tk], ["shark_tenant", tA], ["LOCALE", o.lang ?? "th"]].map(([name, value]) => ({ name, value, domain: "127.0.0.1", path: "/" })));
    }
    const p = await c.newPage(); p.setDefaultTimeout(20_000); await p.goto(`${BASE}${path}`, { waitUntil: "networkidle", timeout: 60_000 }); return p;
  };
  const on = async (path: string, f: (p: Any) => Promise<void>, o: Parameters<typeof pageOf>[1] = {}) => { need(); const p = await pageOf(path, o); try { await f(p); } finally { await p.context().close(); } };
  const tid = (k: string) => `[data-testid="${k}"]`;
  const txt = async (p: Any, k: string) => { try { return String(await p.locator(tid(k)).first().innerText({ timeout: 6000 })).replace(/\s+/g, " ").trim(); } catch { throw new AssertFail(`ไม่มี ${k} บนจอ`); } };
  const n = (p: Any, k: string): Promise<number> => p.locator(tid(k)).count();
  const seen = async (p: Any, k: string, ms = 8000) => { try { await p.locator(tid(k)).first().waitFor({ state: "visible", timeout: ms }); } catch { throw new AssertFail(`ไม่มี ${k} บนจอ`); } };
  const click = async (p: Any, k: string) => { await seen(p, k); await p.locator(tid(k)).first().click(); };
  const until = async (what: string, f: () => Promise<boolean>, ms = 12_000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return; await sleep(250); } throw new AssertFail(`${what} (รอ ${ms / 1000} วิ)`); };
  const val = async (p: Any, k: string) => { await seen(p, k); return Math.round(Number(String(await p.locator(tid(k)).first().inputValue()).replace(/[^\d.]/g, "")) * 100); };
  const attr = async (p: Any, k: string, a: string) => { await seen(p, k); return p.locator(tid(k)).first().getAttribute(a) as Promise<string | null>; };
  const app = `/app/u/${SLUG}a-${STAMP}/trips`;
  const editor = (p: Prod) => `${app}/products?p=${p.id}`, mapUrl = (d: Dep) => `${app}/departures/${d.id}/berths`, drawer = (id: string) => `${app}/bookings?when=all&b=${id}`, panel = (d: Dep) => `${app}/departures?view=trips&dep=${d.id}`;
  const mUrl = (d: Dep, token: string, lang = "th") => `/book/${shopOf(d.p)}/my/${token}?lang=${lang}`;
  const THAI = /[ก-ฺเ-๛]/;
  const satangIn = (s: string) => [...s.matchAll(/(?:฿|THB )\s?([\d,]+(?:\.\d{2})?)/g)].map((m) => Math.round(Number(String(m[1]).replace(/,/g, "")) * 100));

  // ═══════════════ N จำนวนคืน (hM-1) ═══════════════
  section("N", "จำนวนคืนของตัวเลือกเรือ");
  await st("N-1", "[บริการ] ความจริงของราคา: 4 คืน + PER_PAX_DAY ⇒ คน × 5 · PER_DAY ⇒ 5 · ไม่มีคืน ⇒ ×1 (พฤติกรรมเดิมของข้อมูลเก่า) · แก้ 4→3 ผ่าน updateOption ⇒ ×4", async () => {
    const p = await svcProd(), a = await addOpt(p, { nights: 4 }), z = await addOpt(p, { durationMin: 5760 }), x = await addExtra(p.id, "PER_PAX_DAY"), y = await addExtra(p.id, "PER_DAY", { kind: "OTHER" }), d = await svcDep(p, a), e = await svcDep(p, z);
    eq([(await extraLine(d, x)).qty, (await extraLine(d, y)).qty, (await extraLine(e, x)).qty], [10, 5, 2], "จำนวน"); okR(await T("updateOption", CX(), { unitId: uA, optionId: a, nights: 3 }), "updateOption"); eq((await extraLine(d, x)).qty, 8, "3 คืน");
  });
  await st2("N-2", "ร้านสร้างตัวเลือกเรือบนจอจริงด้วยจำนวนคืน 4 ⇒ ตัวเลือกมี nights 4 ไม่มีนาที · รอบที่สร้างจบวันที่ +4 · ค่าอุทยานต่อคนต่อวันในใบเสนอหน้าร้าน = 2 คน × 5 วัน · หน้าลูกค้าได้ยอดเดียวกัน", async () => {
    need(); const p = await svcProd(); let opt = "";
    await on(editor(p), async (g) => { await click(g, "trips-option-add"); await g.locator(tid("trips-option-name-th")).fill("4 คืน"); await g.locator(tid("trips-option-nights")).fill("4"); await click(g, "trips-option-save"); await until("ตัวเลือกไม่ถูกสร้าง", async () => { opt = String((await row1(`SELECT id FROM "TripOption" WHERE "productId" = $1`, [p.id])).id ?? ""); return !!opt; }); await until("แถวตัวเลือกไม่แสดงจำนวนคืน", async () => (await txt(g, `trips-option-row-${opt}`)).includes("4 คืน · ") || (await txt(g, `trips-option-row-${opt}`)).split("4 คืน").length > 2); });
    const o = await optRow(opt); eq([o.nights, o.durationMin], [4, null], "ตัวเลือก"); const x = await addExtra(p.id, "PER_PAX_DAY"), d = await svcDep(p, opt); okR(await publish(p), "เปิดขาย");
    const l = await extraLine(d, x); eq([l.qty, l.satang], [10, 500_000], "ใบเสนอหน้าร้าน"); const end = await row1(`SELECT to_char("endsAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Bangkok', 'YYYY-MM-DD') AS e FROM "TripDeparture" WHERE id = $1`, [d.id]); eq(end.e, plus(d.date, 4), "วันจบ");
    const s = await sumOf(p, await sel(d, ["D1"], { ADULT: 2 })); eq(asArr(s.lines).filter((z) => num(z.amountSatang) === 500_000).map((z) => num(z.qty)), [10], `ใบเสนอลูกค้า ${fmt(s.lines)}`);
  });
  await st2("N-3", "ข้อมูลเดิม (ตัวเลือกมีแต่นาที ไม่มีคืน): จอเตือนที่แถวและในแท็บเรือ · ราคาเดิมไม่ถูกแก้เอง · กดแก้จำนวนคืนบนจอ ⇒ คำเตือนหาย ใบเสนอใหม่ ×5 · นาทีเดิม/วันของรอบเดิม/ยอดการจองเดิมไม่เปลี่ยน", async () => {
    need(); const p = await svcProd(), opt = await addOpt(p, { durationMin: 6240 }), x = await addExtra(p.id, "PER_PAX_DAY"), d = await svcDep(p, opt); await pool.query(`UPDATE "TripProduct" SET status = 'ACTIVE', "publishedAt" = now() WHERE id = $1`, [p.id]);
    const { token } = await booked(d, ["D1"], { ADULT: 2 }), old = await pRes(d, token), ends = await row1(`SELECT "endsAt" FROM "TripDeparture" WHERE id = $1`, [d.id]); eq((await extraLine(d, x, "D3")).qty, 2, "ก่อนแก้");
    const warn = (g: Any) => g.locator(`${tid("trips-lvb-warning")}[data-code="NIGHTS_MISSING"]`);
    for (const lang of ["en", "th"]) await on(editor(p), async (g) => { await seen(g, `trips-option-nights-missing-${opt}`); eq(await warn(g).count(), 1, "คำเตือนในแท็บเรือ"); const w = String(await warn(g).innerText()); eq(THAI.test(w), lang === "th", `ภาษา ${w}`);
      if (lang === "th") { await click(g, `trips-option-edit-${opt}`); await g.locator(tid("trips-option-nights")).fill("4"); await click(g, "trips-option-save"); await until("คืนไม่ถูกบันทึก", async () => (await optRow(opt)).nights === 4); await until("คำเตือนไม่หาย", async () => (await warn(g).count()) === 0 && (await n(g, `trips-option-nights-missing-${opt}`)) === 0); } }, { lang });
    eq([(await optRow(opt)).durationMin, (await extraLine(d, x, "D3")).qty], [6240, 10], "หลังแก้"); const nw = await pRes(d, token); eq([nw.totalSatang, nw.lines, (await row1(`SELECT "endsAt" FROM "TripDeparture" WHERE id = $1`, [d.id])).endsAt], [old.totalSatang, old.lines, ends.endsAt], "ของเดิม");
  });
  await st2("N-4", "ช่องคืนบังคับสำหรับเรือ: ว่าง 0 −1 1.5 อักษร ⇒ บันทึกไม่ได้ · 4 คืนกับ 480 นาที (ขัดกันเกินหนึ่งวัน) ⇒ บันทึกไม่ได้พร้อมเหตุ · 4 คืนกับ 6240 นาที ⇒ บันทึกได้ · ไม่มีแถวเกิดระหว่างทาง", async () => {
    need(); const p = await svcProd({ price: false });
    await on(editor(p), async (g) => { await click(g, "trips-option-add"); await g.locator(tid("trips-option-name-th")).fill("ทดสอบ"); const can = async (v: string, d = "") => { await g.locator(tid("trips-option-nights")).fill(v); await g.locator(tid("trips-option-duration")).fill(d); await sleep(120); return g.locator(tid("trips-option-save")).isEnabled(); };
      eq([await can(""), await can("0"), await can("-1"), await can("1.5"), await can("abc"), await can("4", "480")], [false, false, false, false, false, false], "ต้องบันทึกไม่ได้"); await seen(g, "trips-option-clash"); eq([await can("4", "6240"), await n(g, "trips-option-clash"), await can("4")], [true, 0, true], "บันทึกได้"); });
    eq(await n1(`SELECT count(*)::int AS n FROM "TripOption" WHERE "productId" = $1`, [p.id]), 0, "แถว");
  });
  await st2("N-5", "ด่านเปิดขายที่บริการ: เรือที่ผูกลำ + ตัวเลือกที่เปิดอยู่ไม่มีคืน (null/0) + มีรายการคิดต่อวัน/ต่อคืนที่เปิดอยู่ (ของสินค้าหรือของร้าน) ⇒ NIGHTS_REQUIRED คงร่าง · ตัวควบคุมทุกด้านยังเปิดขายได้", async () => {
    const bad: unknown[] = [], go = async (what: string, want: string, f: () => Promise<Prod>) => { const p = await fix(what, f), r = await publish(p), got = r.ok === true ? "OK" : String(r.code), s = await statusOf(p.id); if (got !== want || s !== (want === "OK" ? "ACTIVE" : "DRAFT")) bad.push([what, got, s]); };
    for (const b of ["PER_DAY", "PER_PAX_DAY", "PER_BOAT_NIGHT"]) await go(b, "NIGHTS_REQUIRED", async () => { const p = await svcProd(); await addOpt(p, { durationMin: 5760 }); await addExtra(p.id, b); return p; });
    await go("คืน 0", "NIGHTS_REQUIRED", async () => { const p = await svcProd(); await addOpt(p, { nights: 0, durationMin: 600 }); await addExtra(p.id, "PER_DAY"); return p; });
    await go("สองตัวเลือก ขาดหนึ่ง", "NIGHTS_REQUIRED", async () => { const p = await svcProd(); await addOpt(p, { nights: 4 }); await addOpt(p, { durationMin: 60 }); await addExtra(p.id, "PER_DAY"); return p; });
    await go("ครบคืน", "OK", async () => { const p = await svcProd(); await addOpt(p, { nights: 4 }); await addExtra(p.id, "PER_PAX_DAY"); return p; });
    await go("ตัวเลือกที่ขาดคืนปิดอยู่", "OK", async () => { const p = await svcProd(); await addOpt(p, { nights: 4 }); await addOpt(p, { durationMin: 60, active: false }); await addExtra(p.id, "PER_DAY"); return p; });
    await go("ไม่มีรายการต่อวัน", "OK", async () => { const p = await svcProd(); await addOpt(p, { durationMin: 5760 }); await addExtra(p.id, "PER_PAX"); return p; });
    await go("รายการต่อวันปิดอยู่", "OK", async () => { const p = await svcProd(); await addOpt(p, { durationMin: 5760 }); const x = await addExtra(p.id, "PER_DAY"); okR(await T("setExtraActive", CX(), { unitId: uA, extraId: x, active: false }), "ปิดรายการ"); return p; });
    await go("ไม่ผูกลำ", "OK", async () => { const p = await svcProd({ vessel: null, price: false }); await addOpt(p, { durationMin: 5760 }); await addExtra(p.id, "PER_DAY"); return p; });
    await go("ทัวร์", "OK", async () => { const p = await svcProd({ type: "TOUR", vessel: null }); await addOpt(p, { durationMin: 480 }); await addExtra(p.id, "PER_DAY"); return p; });
    const u = await addExtra(null, "PER_DAY", { kind: "FUEL" }); try { await go("รายการของร้าน", "NIGHTS_REQUIRED", async () => { const p = await svcProd(); await addOpt(p, { durationMin: 5760 }); return p; }); } finally { okR(await T("setExtraActive", CX(), { unitId: uA, extraId: u, active: false }), "ปิดรายการของร้าน"); }
    eq(bad, [], "ผลเปิดขาย");
  });
  await st2("N-6", "กดเปิดขายบนจอเมื่อขาดคืน ⇒ ข้อความบอกให้ใส่จำนวนคืน (ไทย/อังกฤษไม่มีอักษรไทย) สินค้ายังเป็นร่าง · เพิ่มรายการต่อวันหลังเปิดขายแล้ว ⇒ แท็บเรือเตือน", async () => {
    need(); const p = await svcProd(); await addOpt(p, { durationMin: 5760 }); await addExtra(p.id, "PER_DAY");
    for (const [lang, re] of [["th", /จำนวนคืน/], ["en", /nights/i]] as [string, RegExp][]) await on(editor(p), async (g) => { const head = g.locator("header").filter({ has: g.locator(tid("trips-product-publish")) }).last(); await click(g, "trips-product-publish"); const al = head.locator('[role="alert"]').first(); await al.waitFor({ timeout: 8000 }).catch(() => { throw new AssertFail("ไม่มีข้อความผิด"); }); const s = String(await al.innerText()); ok(re.test(s) && THAI.test(s) === (lang === "th"), `${lang}: ${s}`); }, { lang });
    eq(await statusOf(p.id), "DRAFT", "สถานะ"); const w = await svcProd(); await addOpt(w, { durationMin: 5760 }); okR(await publish(w), "เปิดขาย"); await addExtra(w.id, "PER_PAX_DAY"); await on(editor(w), async (g) => { await seen(g, "trips-lvb-warning"); eq(await g.locator(`${tid("trips-lvb-warning")}[data-code="NIGHTS_MISSING"]`).count(), 1, "เตือนหลังเปิดขาย"); });
  });
  await st("N-7", "ทัวร์ไม่เปลี่ยน: กล่องเพิ่มตัวเลือกของทัวร์ไม่มีช่องคืน บันทึกนาทีได้ตามเดิม · ไม่มีปุ่มแก้คืน/คำเตือนคืนที่แถว", async () => {
    need(); const p = await svcProd({ type: "TOUR", vessel: null }), o = await addOpt(p, { durationMin: 480 }); await addExtra(p.id, "PER_DAY");
    await on(editor(p), async (g) => { await click(g, "trips-option-add"); const dlg = g.locator('[role="dialog"]').last(); eq([await n(g, "trips-option-nights"), await dlg.locator("input").count(), await n(g, `trips-option-edit-${o}`), await n(g, `trips-option-nights-missing-${o}`)], [0, 3, 0, 0], "ช่อง"); await dlg.locator("input").nth(0).fill("รอบบ่าย"); await dlg.locator("input").nth(2).fill("240"); await dlg.getByRole("button", { name: "บันทึก", exact: true }).click(); await until("ไม่บันทึก", async () => (await n1(`SELECT count(*)::int AS n FROM "TripOption" WHERE "productId" = $1 AND "durationMin" = 240 AND nights IS NULL`, [p.id])) === 1); });
  });

  // ═══════════════ D รับเงินตามงวด (hM-2) ═══════════════
  section("D", "กล่องรับเงินตามงวด");
  /** การจองเรือของลูกค้าเว็บ รอจ่ายมัดจำ */
  const web = async (): Promise<{ d: Dep; id: string; token: string }> => fix("การจองเว็บ", async () => { const d = await kidDep(), { token } = await booked(d, ["D1"], { ADULT: 2 }); return { d, id: await bookingId(d), token }; });
  const openPay = async (g: Any) => { await click(g, "trips-bk-pay"); await seen(g, "trips-pay-dialog"); };
  await st2("D-1", "ลูกค้าเว็บรอมัดจำ: ยอดตั้งต้นของเงินสด = งวดค้างแรกของบริการ = ยอดใน QR ของลูกค้า (ไม่ใช่ยอดเต็ม) · บรรทัดมัดจำที่ลูกค้าถูกแจ้งให้โอน · กดยืนยันเลย ⇒ รับเท่ามัดจำ งวดแรก PAID งวดหลัง OPEN PART_PAID · หน้าลูกค้าเป็นวอเชอร์", async () => {
    need(); const b = await web(), due = await intent(b.id), qr = num(R((await pRes(b.d, b.token)).pay).amountSatang), all = num((await money1(b.id)).outstandingSatang); ok(due === qr && due < all, `ฟิกซ์เจอร์งวด ${due} ${qr} ${all}`);
    await on(drawer(b.id), async (g) => { await openPay(g); eq([await val(g, "trips-pay-amount"), await attr(g, "trips-pay-due", "data-kind"), Number(await attr(g, "trips-pay-due", "data-satang"))], [due, "DEPOSIT", due], "ยอดตั้งต้น"); const s = await txt(g, "trips-pay-due"); ok(s.includes("มัดจำที่ลูกค้าถูกแจ้งให้โอน") && satangIn(s).includes(due), s); await click(g, "trips-pay-confirm"); await until("ไม่บันทึก", async () => num((await money1(b.id)).paidSatang) > 0); });
    const m = await money1(b.id); eq([m.paidSatang, m.status, asArr(m.dues).map((x) => x.status)], [due, "PART_PAID", ["PAID", "OPEN"]], "เงิน"); eq((await pRes(b.d, b.token)).state, "VOUCHER", "หน้าลูกค้า");
  });
  await st2("D-2", "ปุ่ม \"รับทั้งหมด\" = ยอดค้างรวมของบริการ · กดแล้วยืนยัน ⇒ PAID ทุกงวด · อังกฤษไม่มีอักษรไทยในกล่อง · พิมพ์ยอดเองระหว่างงวดกับยอดเต็มยังรับได้ · เกินยอดเต็มไม่ได้", async () => {
    need(); const b = await web(), due = await intent(b.id), all = num((await money1(b.id)).outstandingSatang);
    await on(drawer(b.id), async (g) => { await openPay(g); ok(!THAI.test(await txt(g, "trips-pay-dialog")), "ไทยในอังกฤษ"); ok(satangIn(await txt(g, "trips-pay-all")).includes(all), "ป้ายปุ่ม"); const can = async (s: number) => { await g.locator(tid("trips-pay-amount")).fill((s / 100).toFixed(2)); await sleep(100); return g.locator(tid("trips-pay-confirm")).isEnabled(); }; eq([await can(due + 100), await can(all), await can(all + 1)], [true, true, false], "ยอดที่พิมพ์"); await g.locator(tid("trips-pay-amount")).fill("1"); await click(g, "trips-pay-all"); eq(await val(g, "trips-pay-amount"), all, "รับทั้งหมด"); await click(g, "trips-pay-confirm"); await until("ไม่บันทึก", async () => num((await money1(b.id)).paidSatang) > 0); }, { lang: "en" });
    const m = await money1(b.id); eq([m.paidSatang, m.outstandingSatang, m.status, asArr(m.dues).map((x) => x.status)], [all, 0, "PAID", ["PAID", "PAID"]], "เงิน");
  });
  await st2("D-3", "พร้อมเพย์: ช่องยอดล็อกแสดงยอดงวดตั้งแต่ก่อนกดแสดง QR (ไม่กระโดดจากยอดเต็ม) = ยอดหลังได้ QR = tripPaymentIntent · ไม่มีปุ่มรับทั้งหมดในโหมดนี้", async () => {
    need(); const b = await web(), due = await intent(b.id);
    await on(drawer(b.id), async (g) => { await openPay(g); await click(g, "trips-pay-tender-PROMPTPAY"); eq([await val(g, "trips-pay-amount-locked"), await n(g, "trips-pay-qr"), await n(g, "trips-pay-all")], [due, 0, 0], "ก่อน QR"); await click(g, "trips-pay-show-qr"); await seen(g, "trips-pay-qr"); eq(await val(g, "trips-pay-amount-locked"), due, "หลัง QR"); });
  });
  await st2("D-4", "งวดเดินตามเงินจริง: จ่ายมัดจำบางส่วนแล้ว ⇒ ตั้งต้น = ส่วนที่เหลือของมัดจำ · มัดจำครบแล้ว (เหลืองวดเดียว) ⇒ ยอดค้างรวม ไม่มีบรรทัดงวด/ปุ่มรับทั้งหมด", async () => {
    need(); const b = await web(), due = await intent(b.id); await pay(b.d, 100_000); eq(await intent(b.id), due - 100_000, "บริการ");
    await on(drawer(b.id), async (g) => { await openPay(g); eq([await val(g, "trips-pay-amount"), Number(await attr(g, "trips-pay-due", "data-satang"))], [due - 100_000, due - 100_000], "บางส่วน"); }); await pay(b.d, due - 100_000); const all = num((await money1(b.id)).outstandingSatang);
    await on(drawer(b.id), async (g) => { await openPay(g); eq([await val(g, "trips-pay-amount"), await n(g, "trips-pay-due"), await n(g, "trips-pay-all")], [all, 0, 0], "งวดเดียว"); });
  });
  /** การจองทัวร์หน้าร้าน (PAY_NOW ⇒ HOLD รอรับเงิน) · dep = % มัดจำ */
  const tourBk = async (depositPct: number): Promise<string> => fix("การจองทัวร์", async () => {
    const t = await mkTour(), pr = await row1(`SELECT p.id, o.id AS opt, x.id AS pax FROM "TripProduct" p JOIN "TripOption" o ON o."productId" = p.id JOIN "TripPaxType" x ON x."productId" = p.id WHERE p.slug = $1`, [t.slug]); let id = "";
    await tidy(tA, uA, oA, { "trips.pay.depositPct": depositPct }, { "trips.pay.depositPct": 30 }, async () => { const lines = [{ productKind: "TRIP", unitId: uA, productId: pr.id, slotId: t.dep, optionId: pr.opt, pax: [{ paxTypeId: pr.pax, qty: 2 }], extras: [] }], qv = R(okR(await T("quoteTrips", STAFF(), { lines }, {}), "quoteTrips").value); id = String(asArr(okR(await T("bookTripsNow", STAFF(), { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `t${hex(8)}`, booker: { name: "ลูกค้าทัวร์", phone: "0891112222" }, pay: { method: "PAY_NOW" } }, {}), "bookTripsNow").value)[0]?.bookingId); }); return id;
  });
  /** HTML ของกล่องบนฐาน @314130999 (ตัดเฉพาะรหัสการจอง) — ทัวร์งวดเดียวต้องเท่าเดิมทุกไบต์ */
  const GOLDEN = {"th-CASH":"b4dfc54ef444a806","th-TRANSFER":"3c9f65c654dc36a2","th-PROMPTPAY":"c36ac2ad95064a23","en-CASH":"f1713d5180759f77","en-TRANSFER":"6b336d5337e455ef","en-PROMPTPAY":"52e7ccc541efa882"} as Record<string, string>;
  await st("D-5", "[ตรึง] ทัวร์ที่ไม่แบ่งงวด (100%): กล่องรับเงิน HTML เท่าเดิมทุกไบต์เทียบฐาน ทั้งเงินสด · โอน · พร้อมเพย์ก่อน QR สองภาษา · ยอดตั้งต้น = ยอดเต็ม · รับแล้ว PAID", async () => {
    need(); const id = await tourBk(100), got: Record<string, string> = {}, code = String((await row1(`SELECT code FROM "TripBooking" WHERE id = $1`, [id])).code); eq(asArr((await money1(id)).dues).filter((x) => num(x.outstandingSatang) > 0).length, 1, "ฟิกซ์เจอร์งวดเดียว");
    for (const lang of ["th", "en"]) await on(drawer(id), async (g) => { await openPay(g); eq(await val(g, "trips-pay-amount"), 300_000, "ตั้งต้น"); for (const t of ["CASH", "TRANSFER", "PROMPTPAY"]) { await click(g, `trips-pay-tender-${t}`); await sleep(150); const h = String(await g.locator(tid("trips-pay-dialog")).first().evaluate((e: Any) => e.outerHTML)).split(code).join("CODE"); got[`${lang}-${t}`] = createHash("sha256").update(h).digest("hex").slice(0, 16); } if (lang === "en") { await click(g, "trips-pay-tender-CASH"); await click(g, "trips-pay-confirm"); await until("ไม่บันทึก", async () => (await money1(id)).status === "PAID"); } }, { lang });
    if (argOf("--golden")) INFO.push(`GOLDEN ${JSON.stringify(got)}`); eq(got, GOLDEN, "HTML");
  });
  await st2("D-6", "ทัวร์ที่ร้านตั้งมัดจำ 30% และการจองที่พนักงานทำหน้าร้าน: ตั้งต้น = งวดแรกเช่นกัน แต่ถ้อยคำไม่อ้างว่าลูกค้าถูกแจ้งให้โอน · รับทั้งหมด = ยอดค้างรวม", async () => {
    need(); const id = await tourBk(30), due = await intent(id), all = num((await money1(id)).outstandingSatang); ok(due < all, "ฟิกซ์เจอร์สองงวด");
    await on(drawer(id), async (g) => { await openPay(g); eq([await val(g, "trips-pay-amount"), Number(await attr(g, "trips-pay-due", "data-satang"))], [due, due], "ตั้งต้น"); ok(!(await txt(g, "trips-pay-due")).includes("ถูกแจ้ง"), "ถ้อยคำ"); await click(g, "trips-pay-all"); eq(await val(g, "trips-pay-amount"), all, "รับทั้งหมด"); });
  });

  // ═══════════════ F ราคาทารก (hm-1) ═══════════════
  section("F", "ราคาทารกบนตารางราคาเคบิน");
  const infantOf = async (p: Prod, d: Dep) => asArr((await sumOf(p, await sel(d, ["D1"], { ADULT: 2, INFANT: 1 }))).lines); const adultOnly = async (p: Prod, d: Dep) => num((await sumOf(p, await sel(d, ["D1"], { ADULT: 2 }))).totalSatang), withInf = async (p: Prod, d: Dep) => num((await sumOf(p, await sel(d, ["D1"], { ADULT: 2, INFANT: 1 }))).totalSatang);
  await st2("F-1", "กด \"ใช้ราคาประเภท\" ⇒ ทารกโดนราคาเต็ม (พิสูจน์จากใบเสนอลูกค้า) · จอเตือนพร้อมชื่อประเภทและจำนวนเคบิน · กดปุ่มฟรี ⇒ ใบเสนอทารก ฿0 ผู้ใหญ่ยอดเดิม · คำเตือนหาย · แถวราคาทุกคนไม่ถูกแตะ", async () => {
    need(); const p = await svcProd({ price: false }), opt = await addOpt(p, { nights: 4 }), d = await svcDep(p, opt); okR(await publish(p), "เปิดขาย"); await pool.query(`UPDATE "VesselCabinType" SET "basePriceMinor" = 2790000 WHERE id = ANY($1::text[])`, [Object.values(V03.types)]);
    await on(editor(p), async (g) => { eq(await n(g, "trips-lvb-infant-full"), 0, "ยังไม่มีราคา ⇒ ไม่เตือน"); await click(g, "trips-lvb-price-apply"); await seen(g, "trips-lvb-apply-result"); const a = await adultOnly(p, d); eq((await withInf(p, d)) - a, 2_790_000, "ทารกเต็มราคา"); await seen(g, "trips-lvb-infant-full"); eq(await attr(g, "trips-lvb-infant-full", "data-n"), "3", "จำนวน"); const s = await txt(g, "trips-lvb-infant-full"); ok(s.includes("ทารก") && s.includes("ดีลักซ์"), s);
      await click(g, "trips-lvb-infant-free"); await until("คำเตือนไม่หาย", async () => (await n(g, "trips-lvb-infant-full")) === 0); eq([await withInf(p, d), await adultOnly(p, d)], [a, a], "หลังตั้งฟรี"); });
    eq(await q<Rec>(`SELECT ("paxTypeId" = $2) AS inf, count(*)::int AS n, min("amountMinor") AS a, max("amountMinor") AS b FROM "TripPrice" WHERE "productId" = $1 GROUP BY 1 ORDER BY 1 NULLS FIRST`, [p.id, p.pax.INFANT]), [{ inf: null, n: 3, a: 2_790_000, b: 2_790_000 }, { inf: true, n: 3, a: 0, b: 0 }], "แถวราคา"); ok((await infantOf(p, d)).length > 0, "ใบเสนอ");
  });
  await st2("F-2", "ฤดูกาลที่ตั้งแค่ช่อง \"ทุกคน\" ทับราคาฟรีของฐาน: คำเตือนกลับมา (บอกแม้อยู่แท็บราคาฐาน) · ปุ่มฟรีตั้งให้ระดับฤดูด้วย ⇒ ใบเสนอในฤดูทารก ฿0", async () => {
    need(); const p = await svcProd(), opt = await addOpt(p, { nights: 4 }), d = await svcDep(p, opt); okR(await publish(p), "เปิดขาย"); for (const k of ["M", "D", "S"]) okR(await T("setPrice", STAFF(), { productId: p.id, cabinTypeId: V03.types[k], paxTypeId: p.pax.INFANT, currency: "THB", amountMinor: 0 }), "ฟรีฐาน");
    const s = String(R(okR(await T("saveSeason", STAFF(), { name: `ฤดู d ${hex(2)}`, dateStart: plus(d.date, -1), dateEnd: plus(d.date, 5) }), "ฤดู").value).id); okR(await T("setPrice", STAFF(), { productId: p.id, cabinTypeId: V03.types.D, paxTypeId: null, seasonId: s, currency: "THB", amountMinor: 3_300_000 }), "ราคาฤดู"); eq((await withInf(p, d)) - (await adultOnly(p, d)), 3_300_000, "ฟิกซ์เจอร์ทารกเต็มในฤดู");
    await on(editor(p), async (g) => { eq(await attr(g, "trips-lvb-infant-full", "data-n"), "1", "จำนวน"); ok(!THAI.test((await txt(g, "trips-lvb-infant-full")).split("ดีลักซ์").join("")), "ไทยในอังกฤษ"); await click(g, "trips-lvb-infant-free"); await until("คำเตือนไม่หาย", async () => (await n(g, "trips-lvb-infant-full")) === 0); }, { lang: "en" }); eq((await withInf(p, d)) - (await adultOnly(p, d)), 0, "ในฤดู");
  });
  await st2("F-3", "ไม่เตือนผิด: ร้านตั้งราคาทารกเองมากกว่า 0 · ช่องทุกคน ฿0 · ผู้ไม่มีสิทธิ์แก้ราคาเห็นคำเตือนแต่ไม่มีปุ่ม", async () => {
    need(); const p = await svcProd(); for (const k of ["M", "D", "S"]) okR(await T("setPrice", STAFF(), { productId: p.id, cabinTypeId: V03.types[k], paxTypeId: p.pax.INFANT, currency: "THB", amountMinor: 50_000 }), "ราคาทารก"); const z = await svcProd({ price: false }); okR(await T("setPrice", STAFF(), { productId: z.id, cabinTypeId: V03.types.D, paxTypeId: null, currency: "THB", amountMinor: 0 }), "ทุกคน 0");
    for (const x of [p, z]) await on(editor(x), async (g) => { await seen(g, "trips-lvb-prices"); eq(await n(g, "trips-lvb-infant-full"), 0, "เตือนผิด"); });
    const v = rid("vu"); await insertRow(pool, "User", { id: v, email: `${EMAIL_PREFIX}view-${STAMP}-${hex(2)}@shark.local`, name: "viewer", updatedAt: now() }); await insertRow(pool, "Membership", { id: rid("mb"), userId: v, tenantId: tA, role: "STAFF", unitAccess: JSON.stringify([uA]), permissions: JSON.stringify({ "trips.product.view": true, "trips.unit.view": true, "trips.departure.view": true }), acceptedAt: now(), updatedAt: now() });
    const w = await svcProd(); await on(editor(w), async (g) => { await seen(g, "trips-lvb-infant-full"); eq([await n(g, "trips-lvb-infant-free"), await n(g, "trips-lvb-price-save")], [0, 0], "ปุ่ม"); }, { user: v });
  });

  // ═══════════════ H hold ของลูกค้าเว็บ (hM-5) ═══════════════
  section("H", "ร้านกับลูกค้าออนไลน์บนผังเดียวกัน");
  const card = (code: string) => `${tid("berth-cabin")}[data-cabin="${code}"]`;
  const pickCabin = async (g: Any, code: string) => { await g.locator(card(code)).click(); await g.locator(`${tid("berth-quote")}[data-state="ok"]`).waitFor({ timeout: 15_000 }); };
  const staffHolds = (d: Dep) => n1(`SELECT count(*)::int AS n FROM "TripHold" WHERE "departureId" = $1 AND channel = 'COUNTER'`, [d.id]);
  const lost = async (g: Any, d: Dep, lang: string) => { await g.locator(`${card("D1")}[data-state="HELD"]`).waitFor({ timeout: 15_000 }).catch(() => { throw new AssertFail("ผังไม่โหลดใหม่"); }); await sleep(3000); const al = (await g.locator('[data-testid="berth-screen"] [role="alert"]').allInnerTexts()).join(" | "); ok(lang === "th" ? al.includes("มีคนถือ/จองไปแล้ว") : al.length > 0 && !THAI.test(al), `ข้อผิดหายหลังโหลดผัง: ${al || "(ไม่มีข้อความ)"}`); eq([await staffHolds(d), await bedsOf(d, "D1")], [0, ["HELD", "HELD"]], "ฐาน"); };
  await st2("H-1", "ร้านกดถือชนลูกค้าเว็บที่เพิ่งถือเคบินเดียวกัน: ผังโหลดใหม่ (เคบินเป็นถือไว้) และข้อความผิดยังอยู่หลัง 3 วิ สองภาษา · ไม่เกิด hold ของร้าน · hold ลูกค้าไม่ถูกแตะ · ปิดข้อความได้", async () => {
    need(); for (const lang of ["th", "en"]) { const d = await kidDep(); await on(mapUrl(d), async (g) => { await pickCabin(g, "D1"); await pHold(d, ["D1"], { ADULT: 2 }); await click(g, "berth-hold-btn"); await lost(g, d, lang); await g.locator(`${tid("berth-error")} button`).last().click(); await sleep(300); eq(await n(g, "berth-error"), 0, "ปิดข้อความ"); }, { lang }); }
  });
  await st2("H-2", "ทาง \"จองเลย\" ชนลูกค้าเว็บ: ข้อความผิดคงอยู่หลังโหลดผัง ไม่เกิดการจอง · เลือกสองห้องชนหนึ่ง ⇒ ข้อความคงอยู่ ห้องที่ยังว่างยังเลือกไว้", async () => {
    need(); const d = await kidDep(); await on(mapUrl(d), async (g) => { await pickCabin(g, "D1"); await click(g, "berth-booknow-btn"); await g.locator(tid("berth-booker-name")).fill("ลูกค้าหน้าร้าน"); await pHold(d, ["D1"], { ADULT: 2 }); await g.locator(`${tid("berth-booknow-dialog")} button`).last().click(); await lost(g, d, "th"); }); eq((await q(`SELECT id FROM "TripBooking" WHERE "departureId" = $1`, [d.id])).length, 0, "การจอง");
    const e = await kidDep(); await on(mapUrl(e), async (g) => { await pickCabin(g, "D1"); await pickCabin(g, "D3"); await pHold(e, ["D1"], { ADULT: 2 }); await sleep(600); await click(g, "berth-hold-btn"); await lost(g, e, "th"); eq(await g.locator(`${tid("berth-book-cabin")}`).evaluateAll((x: Any[]) => x.map((y) => y.getAttribute("data-cabin"))), ["D3"], "ห้องที่เหลือ"); });
  });
  await st2("H-3", "hold ของลูกค้าเว็บบนผัง: การ์ดห้องและแผงบอก \"ลูกค้าจองผ่านเว็บ\" ผู้ถือไม่เป็นขีดว่าง · ไม่มีปุ่มไปยืนยัน/ต่ออายุ · บอกว่าให้รอลูกค้า · hold ของพนักงานไม่มีป้าย และปุ่มยืนยัน/ปล่อยอยู่ครบ (ตัวควบคุม)", async () => {
    need(); const d = await kidDep(); await pHold(d, ["D1"], { ADULT: 2 }); await occupy(d, ["D3"]);
    for (const lang of ["th", "en"]) await on(mapUrl(d), async (g) => { eq([await g.locator(card("D1")).getAttribute("data-online"), await g.locator(card("D3")).getAttribute("data-online")], ["1", null], "การ์ด"); await g.locator(card("D1")).click(); await seen(g, "berth-hold-online"); const s = await txt(g, "berth-hold-online"), by = await txt(g, "berth-hold-by"); ok(lang === "th" ? s.includes("ลูกค้าจองผ่านเว็บ") : /online/i.test(s), s); ok(by !== "—" && by.length > 3, `ผู้ถือ ${by}`); await seen(g, "berth-online-note"); if (lang === "en") ok(!THAI.test(`${s}${by}${await txt(g, "berth-online-note")}`), "ไทยในอังกฤษ"); eq([await n(g, "berth-confirm-open"), await n(g, "berth-extend"), await n(g, "berth-release")], [0, 0, 1], "ปุ่ม");
      await g.locator(card("D3")).click(); await seen(g, "berth-confirm-open"); eq([await n(g, "berth-hold-online"), await n(g, "berth-online-note"), await n(g, "berth-release")], [0, 0, 1], "ของพนักงาน"); }, { lang });
  });
  await st2("H-4", "ปล่อย hold ของลูกค้าเว็บต้องเตือนก่อน: กดไม่ปล่อย ⇒ hold อยู่ · ยืนยันปล่อย ⇒ เตียงว่าง หน้าลูกค้าบอกว่าไม่ได้ถือไว้แล้ว · hold ของพนักงานไม่มีคำเตือนนี้", async () => {
    need(); const d = await kidDep(), h = await pHold(d, ["D1"], { ADULT: 2 }); await occupy(d, ["D3"]);
    await on(mapUrl(d), async (g) => { await g.locator(card("D3")).click(); await click(g, "berth-release"); await seen(g, "berth-release-dialog"); eq(await n(g, "berth-release-online"), 0, "พนักงาน"); await g.locator(`${tid("berth-release-dialog")} button`).first().click(); await g.locator(card("D1")).click(); await click(g, "berth-release"); ok((await txt(g, "berth-release-online")).includes("ลูกค้า"), "คำเตือน"); await g.locator(`${tid("berth-release-dialog")} button`).first().click(); eq(await bedsOf(d, "D1"), ["HELD", "HELD"], "ไม่ปล่อย"); await click(g, "berth-release"); await click(g, "berth-release-confirm"); await until("ไม่ปล่อย", async () => (await bedsOf(d, "D1"))[0] === "FREE"); });
    const c = await pCheck(h); eq([c.ok, c.code], [false, "HOLD_EXPIRED"], "หน้าลูกค้า");
  });
  await st2("H-5", "ลูกค้ายืนยันแล้ว (รอจ่าย): ยังมีป้ายลูกค้าเว็บ + เลขจอง · ไม่มีปุ่มปล่อย/ยืนยัน · ร้านเปิดแผงค้างไว้ก่อนลูกค้ายืนยันแล้วกดปล่อย ⇒ ไม่ปล่อย การจอง/เตียงคงเดิม และข้อความผิดยังอยู่", async () => {
    need(); const d = await kidDep(), h = await pHold(d, ["D1"], { ADULT: 2 });
    await on(mapUrl(d), async (g) => { await g.locator(card("D1")).click(); await click(g, "berth-release"); await seen(g, "berth-release-online"); okR(await pConfirm(h), "ลูกค้ายืนยัน"); await click(g, "berth-release-confirm"); await sleep(3500); ok((await g.locator('[data-testid="berth-screen"] [role="alert"]').allInnerTexts()).join("").length > 3, "ไม่มีข้อความผิด"); }); eq([(await bookingOf(d)).status, await bedsOf(d, "D1")], ["HOLD", ["HELD", "HELD"]], "ฐาน");
    await on(mapUrl(d), async (g) => { await g.locator(card("D1")).click(); await seen(g, "berth-hold-online"); ok((await txt(g, "berth-hold-booking")).includes(String((await bookingOf(d)).code)), "เลขจอง"); eq([await n(g, "berth-release"), await n(g, "berth-confirm-open")], [0, 0], "ปุ่ม"); });
  });

  await st2("H-6", "มือถือ 390: ร้านกดถือจากแผงใต้ผังแล้วชนลูกค้าเว็บ ⇒ ข้อความผิดอยู่ในจอที่มองเห็น (ไม่ต้องเลื่อนขึ้นไปหาเอง)", async () => {
    need(); const d = await kidDep(); await on(mapUrl(d), async (g) => { await pickCabin(g, "D1"); await pHold(d, ["D1"], { ADULT: 2 }); await g.locator(tid("berth-hold-btn")).first().scrollIntoViewIfNeeded(); await click(g, "berth-hold-btn"); await lost(g, d, "th"); const top = await g.locator('[data-testid="berth-screen"] [role="alert"]').evaluateAll((x: Any[]) => x.map((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= (globalThis as Any).innerHeight; })); ok(top.includes(true), `ข้อความอยู่นอกจอ ${fmt(top)}`); }, { w: 390 });
  });

  await st2("H-7", "[งานพ่วง · บริการ] countOtherDepartureHolds (ย้ายจากชั้นหน้า): ตะกร้าที่ถือสองรอบ ⇒ เห็นอีกรอบ 1 รายการจากทั้งสองด้าน · ปล่อยแล้ว ⇒ 0 · ร้านอื่น/หน่วยอื่น ⇒ 0", async () => {
    const BM = await tryImport("@/lib/modules/trips/liveaboard/berth-map"), f = BM.countOtherDepartureHolds; ok(typeof f === "function", "ไม่มี countOtherDepartureHolds ใน liveaboard/berth-map"); const cnt = (t: string, u: string, b: string, d: string) => (f as AnyFn)({ tenantId: t, unitId: u }, b, d);
    const d = await kidDep(), e = await kidDep(), h = await fix("ตะกร้าสองรอบ", async () => { const lines = await Promise.all([d, e].map(async (x) => ({ productKind: "TRIP", unitId: uA, productId: x.p.id, slotId: x.id, optionId: x.p.opt, pax: [{ paxTypeId: x.p.pax.ADULT, qty: 2 }], wholeCabinIds: [await cabId(x, "D1")], extras: [] }))), qv = R(okR(await T("quoteTrips", STAFF(), { lines }, {}), "quoteTrips").value); return R(okR(await T("holdTrips", STAFF(), { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `m${hex(8)}`, acceptSplit: true }, {}), "holdTrips").value); });
    const b = String(h.basketId); eq([await cnt(tA, uA, b, d.id), await cnt(tA, uA, b, e.id), await cnt(tB, uB, b, d.id), await cnt(tA, uB, b, d.id)], [1, 1, 0, 0], "จำนวน"); const other = String((await row1(`SELECT id FROM "TripHold" WHERE "basketId" = $1 AND "departureId" = $2`, [b, e.id])).id); okR(await T("releaseHold", STAFF(), { holdId: other, reason: "ทดสอบ" }), "ปล่อย"); eq(await cnt(tA, uA, b, d.id), 0, "ปล่อยแล้ว");
  });

  // ═══════════════ C ยกเลิกรอบขณะยังไม่จ่าย (hm-2) ═══════════════
  section("C", "ร้านยกเลิกรอบขณะมีการจองยังไม่จ่าย");
  const phone = () => `08${String(10_000_000 + Number.parseInt(hex(3), 16)).slice(-8)}`;
  const cancelUi = async (d: Dep, sold: number, look: (g: Any) => Promise<void>, kind = "EXTERNAL", lang = "th") => on(panel(d), async (g) => { await click(g, "trips-dep-cancel-bookings"); await seen(g, "trips-depcancel-dialog"); await look(g); await click(g, `trips-depcancel-kind-${kind}`); await g.locator(`${tid("trips-depcancel-dialog")} textarea`).fill("พายุเข้า ทดสอบ"); await g.locator(`${tid("trips-depcancel-dialog")} input[name="confirmBookings"]`).fill(String(sold)); await click(g, "trips-depcancel-submit"); await until("รอบไม่ถูกยกเลิก", async () => (await row1(`SELECT status FROM "TripDeparture" WHERE id = $1`, [d.id])).status === "CANCELLED", 20_000); }, { lang });
  await st2("C-1", "กล่องยืนยันนับครบ: จ่ายแล้ว 1 · ยังไม่จ่าย 2 · ลูกค้ากำลังถือ 1 ⇒ จอบอก 2 และ 1 (= ที่บริการยกเลิก/ปล่อยจริงตามบันทึก) + เตือนว่าอาจเพิ่งโอน · เลขที่ต้องพิมพ์ยังเป็นจำนวนที่ยืนยันแล้ว · ยกเลิกสำเร็จ", async () => {
    need(); const d = await kidDep(); await booked(d, ["D1"], { ADULT: 2 }); await pay(d, await intent(await bookingId(d))); await booked(d, ["D2"], { ADULT: 2 }); await booked(d, ["D3"], { ADULT: 2 }); await pHold(d, ["D4"], { ADULT: 2 });
    await cancelUi(d, 1, async (g) => { eq([await attr(g, "trips-depcancel-unpaid", "data-bookings"), await attr(g, "trips-depcancel-unpaid", "data-holds")], ["2", "1"], "จำนวน"); const s = await txt(g, "trips-depcancel-unpaid"); ok(/ยังไม่จ่าย\D*2/.test(s) && s.includes("เพิ่งโอน"), s); });
    const a = R((await row1(`SELECT after FROM "AuditLog" WHERE "targetId" = $1 AND action = 'trips.departure.cancel'`, [d.id])).after); eq([a.releasedBookings, a.bookings, a.releasedHolds], [2, 1, 3], "บันทึก"); eq((await q<Rec>(`SELECT status, count(*)::int AS n FROM "TripBooking" WHERE "departureId" = $1 GROUP BY 1 ORDER BY 1`, [d.id])).map((x) => [x.status, x.n]), [["CANCELLED", 2], ["PART_PAID", 1]], "การจอง");
  });
  await st2("C-2", "รอบที่มีแต่ยังไม่จ่าย (พิมพ์ 0) ⇒ ยังเตือน · รอบที่จ่ายแล้วล้วน ⇒ ไม่มีกล่องเตือน · อังกฤษไม่มีอักษรไทย", async () => {
    need(); const d = await kidDep(); await booked(d, ["D1"], { ADULT: 2 }); await cancelUi(d, 0, async (g) => { const s = await txt(g, "trips-depcancel-unpaid"); eq([await attr(g, "trips-depcancel-unpaid", "data-bookings"), await attr(g, "trips-depcancel-unpaid", "data-holds"), THAI.test(s)], ["1", "0", false], s); }, "EXTERNAL", "en"); const e = await kidDep(); await booked(e, ["D1"], { ADULT: 2 }); await pay(e, await intent(await bookingId(e))); await cancelUi(e, 1, async (g) => eq(await n(g, "trips-depcancel-unpaid"), 0, "ไม่มีค้าง"));
  });
  await st2("C-3", "หน้าลูกค้าที่ยังไม่จ่ายหลังร้านยกเลิกรอบ (3 เหตุ · ไทย/อังกฤษ): บอกว่ารอบไม่ออก ร้านเป็นผู้ยกเลิก ไม่ต้องโอนแล้ว · ถ้าเพิ่งโอนติดต่อร้าน + เบอร์ + รหัส · ไม่มี QR/ตารางยกเลิก/รายการต้องทำ/ก้อนจัดการ · ลูกค้าที่จ่ายแล้วเห็นหน้าเดิม", async () => {
    need(); for (const kind of ["EXTERNAL", "MIN_NOT_MET", "SHOP_FAULT"]) { const d = await kidDep(), paid = await booked(d, ["D1"], { ADULT: 2 }); await pay(d, await intent(await bookingId(d))); const b = await booked(d, ["D2"], { ADULT: 2 }), code = String((await bookingOf(d)).code); await cancelUi(d, 1, async () => undefined, kind);
      for (const lang of ["th", "en"]) await on(mUrl(d, b.token, lang), async (g) => { eq(await attr(g, "book-res-shop-cancelled", "data-kind"), kind, "เหตุ"); const s = await txt(g, "book-res-shop-cancelled"); ok(s.includes("076 123 456") && s.includes(code) && (lang === "th" ? s.includes("ร้านยกเลิกรอบนี้") && s.includes("ไม่ออกเดินทาง") && s.includes("ถ้าเพิ่งโอน") : /shop cancelled/i.test(s) && /just transferred/i.test(s) && !THAI.test(s.split(NAME_A).join(""))), `${lang} ${s}`); eq([await n(g, "book-res-cancelled"), await n(g, "book-pay-qr"), await n(g, "book-todo"), await n(g, "book-cancel-until"), await g.locator("main").innerText().then((x: string) => /เงื่อนไขการยกเลิก|จัดการการจอง|Cancellation terms|Manage/i.test(x))], [0, 0, 0, 0, false], "ของที่ต้องไม่มี"); }, { shop: false, lang });
      if (kind === "EXTERNAL") await on(mUrl(d, paid.token), async (g) => { eq([await n(g, "book-res-shop-cancelled"), await g.locator(tid("book-res")).getAttribute("data-depcancel") !== null], [0, true], "จ่ายแล้ว"); }, { shop: false }); }
  });
  await st2("C-4", "ไม่ปนกับการยกเลิกแบบอื่น: ร้านยกเลิกการจองใบเดียว (รอบยังออก) · ร้านยกเลิกใบนั้นก่อนแล้วจึงยกเลิกทั้งรอบ ⇒ ข้อความเดิม ไม่อ้างว่ารอบไม่ออก · ร้านไม่มีเบอร์/LINE ⇒ ไม่มีชื่อร้านลอย ๆ แทนช่องทาง", async () => {
    need(); const d = await kidDep(), b = await booked(d, ["D1"], { ADULT: 2 }), id = await bookingId(d); okR(await T("cancelTripBooking", STAFF(), { bookingId: id, mode: "EXECUTE", reason: "ลูกค้าโทรมายกเลิก", reasonKind: "CUSTOMER", idempotencyKey: `x${hex(8)}` }), "ยกเลิกใบเดียว");
    const same = async () => on(mUrl(d, b.token), async (g) => eq([await n(g, "book-res-shop-cancelled"), await n(g, "book-res-cancelled")], [0, 1], "ข้อความเดิม"), { shop: false }); await same(); const o = await booked(d, ["D2"], { ADULT: 2 }); await cancelUi(d, 0, async () => undefined); await same();
    await tidy(tA, uA, oA, { "trips.public.shopContact": { phone: null, line: null, address: null } }, { "trips.public.shopContact": { phone: "076 123 456", line: "@andamandive", address: null } }, () => on(mUrl(d, o.token), async (g) => { const s = await txt(g, "book-res-shop-cancelled"); ok(s.includes("ติดต่อร้าน") && !s.includes(NAME_A) && !s.includes("076"), s); }, { shop: false }));
  });
  await st2("C-5", "ทัวร์ (จอร่วม): กล่องยืนยันนับการจองทัวร์ที่ยังไม่จ่าย และหน้าลูกค้าทัวร์บอกว่าร้านยกเลิกรอบเช่นกัน (ไม่มีคำว่าเคบิน)", async () => {
    need(); const id = await tourBk(100), b = await row1(`SELECT "departureId" AS d FROM "TripBooking" WHERE id = $1`, [id]), token = randomBytes(32).toString("base64url"), d: Dep = { id: String(b.d), date: "", p: KID }; await pool.query(`UPDATE "TripBooking" SET "publicTokenHash" = $2 WHERE id = $1`, [id, createHash("sha256").update(token).digest("hex")]);
    await cancelUi(d, 0, async (g) => eq(await attr(g, "trips-depcancel-unpaid", "data-bookings"), "1", "จำนวน")); await on(mUrl(d, token), async (g) => { const s = await txt(g, "book-res-shop-cancelled"); ok(s.includes("ร้านยกเลิกรอบนี้") && !s.includes("เคบิน"), s); }, { shop: false }); ok(phone().length === 10, "");
  });

  // ═══════════════ L ข้อความ ═══════════════
  section("L", "ข้อความ");
  const BASE_SHA = "314130999", flat = (o: Rec, p = ""): [string, string][] => Object.entries(o).flatMap(([k, v]) => (asRec(v) ? flat(R(v), `${p}${k}.`) : [[`${p}${k}`, String(v)] as [string, string]]));
  await st("L-1", "ชุดคีย์ไทย/อังกฤษของ trips.json book.json เท่ากัน · คีย์เดิมทุกคีย์ไม่ถูกแก้/ลบเทียบฐานของรอบ · ข้อความใหม่: อังกฤษไม่มีอักษรไทย · ไม่มีชื่อระบบเก่า · ไม่มีรหัสดิบ", () => {
    for (const ns of ["trips", "book"]) { const cur = ["th", "en"].map((l) => new Map(flat(R(JSON.parse(read(`src/messages/${l}/${ns}.json`)))))), old = ["th", "en"].map((l) => new Map(flat(R(JSON.parse(execFileSync("git", ["-C", ROOT, "show", `${BASE_SHA}:src/messages/${l}/${ns}.json`], { encoding: "utf8", maxBuffer: 1 << 26 }))))));
      eq([...(cur[0]?.keys() ?? [])].filter((k) => !cur[1]?.has(k)).concat([...(cur[1]?.keys() ?? [])].filter((k) => !cur[0]?.has(k))), [], `${ns} คีย์สองภาษา`); for (const i of [0, 1]) eq([...(old[i] ?? [])].filter(([k, v]) => cur[i]?.get(k) !== v).map(([k]) => k), [], `${ns} คีย์เดิม`);
      const fresh = [0, 1].map((i) => [...(cur[i] ?? [])].filter(([k]) => !old[i]?.has(k))); eq([(fresh[1] ?? []).filter(([, v]) => THAI.test(v)).map(([k]) => k), fresh.flat().filter(([, v]) => /shark|lekaa|leka\b|leka\.plus/i.test(v) || /\b[A-Z]{3,}_[A-Z_]+\b/.test(v)).map(([k]) => k)], [[], []], `${ns} ข้อความใหม่`); }
  });

  // ═══════════════ ภาพ (--shots) ═══════════════
  if (SHOTS && BASE) {
    mkdirSync(SHOTS, { recursive: true }); console.log(`\n── ภาพ → ${SHOTS} ──`);
    const shot = async (name: string, path: string, f: (g: Any) => Promise<void>, o: { shop?: boolean; only?: number[] } = {}) => { for (const lang of ["th", "en"]) for (const w of o.only ?? [390, 1440]) try { await on(path.replace("lang=th", `lang=${lang}`), async (g) => { await f(g); await sleep(300); await g.screenshot({ path: join(SHOTS, `${name}-${lang}-${w}.png`), fullPage: o.shop === false }); }, { lang, w, shop: o.shop }); } catch (e) { console.log(`  ⚠️ ${name}-${lang}-${w}: ${errMsg(e)}`); } };
    const mid = async (g: Any, k: string) => { await g.locator(tid(k)).first().evaluate((e: Any) => e.scrollIntoView({ block: "center" })).catch(() => undefined); };
    const p = await svcProd({ price: false }), o1 = await addOpt(p, { durationMin: 6240, name: { th: "4 คืน สิมิลัน", en: "4 nights Similan" } }); await addExtra(p.id, "PER_PAX_DAY"); await shot("n1-row", editor(p), async (g) => mid(g, `trips-option-row-${o1}`)); await shot("n2-dialog", editor(p), async (g) => { await click(g, `trips-option-edit-${o1}`); await g.locator(tid("trips-option-nights")).fill("4"); }); await shot("n3-new", editor(p), async (g) => { await click(g, "trips-option-add"); await g.locator(tid("trips-option-nights")).fill("4"); }); await shot("n4-publish", editor(p), async (g) => { await click(g, "trips-product-publish"); await sleep(1500); });
    const w = await web(); await shot("d1-due", drawer(w.id), async (g) => openPay(g)); await shot("d2-promptpay", drawer(w.id), async (g) => { await openPay(g); await click(g, "trips-pay-tender-PROMPTPAY"); }); const tb = await tourBk(100); await shot("d3-tour", drawer(tb), async (g) => openPay(g));
    const f = await svcProd(); await shot("f1-infant", editor(f), async (g) => mid(g, "trips-lvb-infant-full"));
    const h = await kidDep(); await pHold(h, ["D1"], { ADULT: 2 }); await occupy(h, ["D3"]); await shot("h1-online", mapUrl(h), async (g) => { await g.locator(card("D1")).click(); await sleep(500); }); await shot("h2-release", mapUrl(h), async (g) => { await g.locator(card("D1")).click(); await click(g, "berth-release"); }); for (const wd of [390, 1440]) for (const lang of ["th", "en"]) { const r = await kidDep(); await on(mapUrl(r), async (g) => { await pickCabin(g, "D1"); await pHold(r, ["D1"], { ADULT: 2 }); await click(g, "berth-hold-btn"); await sleep(3000); await g.evaluate(() => (globalThis as Any).scrollTo(0, 0)); await g.screenshot({ path: join(SHOTS, `h3-lost-${lang}-${wd}.png`) }); }, { w: wd, lang }); }
    const c = await kidDep(); await booked(c, ["D1"], { ADULT: 2 }); await pay(c, await intent(await bookingId(c))); const u = await booked(c, ["D2"], { ADULT: 2 }); await pHold(c, ["D4"], { ADULT: 2 }); await shot("c1-cancel", panel(c), async (g) => { await click(g, "trips-dep-cancel-bookings"); await seen(g, "trips-depcancel-dialog"); }); await cancelUi(c, 1, async () => undefined); await shot("c2-customer", mUrl(c, u.token), async () => undefined, { shop: false });
  }

  // ═══════════════ Z ═══════════════
  section("Z", "ปิดท้าย");
  await st("Z-1", "ลบร้านชั่วคราว + ถัง ⇒ ไม่เหลือร้าน/เรือ/รอบ/เตียง/hold/ตะกร้า/ผู้ใช้/ถังของชุด", async () => {
    if (BR) { await BR.close(); BR = null; }
    const tids = [...tenantIds]; await cleanupTenants(tids); await cleanupGlobal(); await cleanupBuckets();
    for (const t of ["Vessel", "VesselBerth", "TripUnit", "TripDeparture", "TripProduct", "TripHold", "TripBooking", "SellBasket", "PaymentProfile", "TripResource"]) eq(await n1(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]), 0, `${t} ค้าง`);
    eq([await n1(`SELECT count(*)::int AS n FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]), await n1(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]), await n1(`SELECT count(*)::int AS n FROM "ChatRateBucket" WHERE key LIKE ANY($1::text[])`, [tids.map((t) => `%${t}%`)])], [0, 0, 0], "ร้าน/ผู้ใช้/ถังค้าง");
    tenantIds.length = 0;
  });
  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : 0;
} catch (e) {
  record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", `${errMsg(e)} ${e instanceof Error ? String(e.stack).split("\n").slice(1, 4).join(" ") : ""}`);
  exitCode = 1;
} finally {
  try { if (BR) await BR.close(); } catch { /* */ }
  try { const tids = [...tenantIds]; if (tids.length) await cleanupTenants(tids); await cleanupGlobal(); await cleanupBuckets(); } catch (e) { console.log(`  ⚠️ ลบร้านชั่วคราว: ${errMsg(e)}`); }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groups: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groups[g] ?? "0/0").split("/").map(Number); groups[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
if (PREPASS.length) INFO.push(`PREPASS (st2 ที่ผลบนฐานตรงแล้ว): ${PREPASS.join(" ")}`);
if (INFO.length) console.log(`\nข้อมูล:\n${INFO.map((x) => `  · ${x}`).join("\n")}`);
console.log(`\n===== QC TRIPS L1.5 d · จอร้านเมื่อขายเรือออนไลน์${PART ? ` · ส่วน ${PART}` : ""} =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups })}`);
process.exit(exitCode);
