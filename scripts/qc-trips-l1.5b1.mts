// QC — TRIPS L1.5 b1 · จอ 03ก หน้าจองเรือของลูกค้า `/book/[shop]/l/[productSlug]` (ชุดของผู้สร้าง · ระดับจอเบา · ≤ 30 ข้อ)
// N = ไฟล์/ข้อความ · V = ฟิลด์แสดงผลของ VM (platform ไม่ต้องมี --base) · B = เซิร์ฟเวอร์จริง + เบราว์เซอร์ (--base) · Z = ปิดท้าย
//   ไม่มี --base ⇒ ข้อ B ข้าม · --shots <dir> = ภาพทุกสถานะ 390/1024/1440 ไทย+อังกฤษ (ถ่ายก่อนล้างข้อมูล)
// 🔴 ร้านชั่วคราว slug `trips-l15b1-*` สร้างเองลบเองใน finally + กวาดค้างตอนเริ่ม · ไม่ยิงเครือข่ายออก (นอกจาก --base 127.0.0.1)
// ค่าที่คาดบนจอ = ผลของบริการ/platform ที่เรียกในกระบวนการนี้ด้วยพารามิเตอร์เดียวกัน (ชุดนี้ไม่คำนวณเงินเอง)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.5b1.mts [--base http://127.0.0.1:3241] [--shots <dir>]
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { request as httpRequest } from "node:http";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-l1.5b1";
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
/** ถ่ายเฉพาะสถานะที่เปลี่ยนในรอบแก้ r1 (390 ไทย+อังกฤษ) */
const R1_SHOTS = process.argv.includes("--r1-shots");
const ONLY = argOf("--ids").split(",").filter(Boolean);

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "SKIP";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class SkipErr extends Error {}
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
const IDP = "zzqcb1";
const rid = (p: string) => `${IDP}${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-l15b1-";
const EMAIL_PREFIX = "trips-l15b1-";
const record = (id: string, name: string, res: Res, why: string) => { cks.push({ id, res, why }); console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${res !== "PASS" && why ? ` — ${why}` : ""}`); };
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  if (ONLY.length && !ONLY.includes(id)) return;
  try { await fn(); record(id, name, "PASS", ""); } catch (e) { record(id, name, e instanceof SkipErr ? "SKIP" : "FAIL", e instanceof AssertFail || e instanceof SkipErr ? e.message : `throw: ${errMsg(e)}`); }
};
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const tryImport = async (spec: string): Promise<Rec> => R(await import(spec));
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");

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
  const SET = await tryImport("@/lib/core/settings"), BOOK = await tryImport("@/lib/platform/trips-book"), TPUB = await tryImport("@/lib/platform/trips-public"), PASS = await tryImport("@/lib/platform/trips-embed-pass");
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
      const id = rid("ves"), ver = rid("ver"), types: Record<string, string> = {}, decks = new Map<number, string>(), seq = new Map<number, number>();
      await insertRow(c, "Vessel", { id, tenantId: t, unitId: u, code: `V${hex(3).toUpperCase()}`, name: { th: "MV อันดามัน เอ็กซ์พลอเรอร์", en: "MV Andaman Explorer" }, status: "ACTIVE", maxGuests: 40, photoFileIds: [], resourceId: null, updatedAt: now() });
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
  const monthOf = (ymd: string, by: number) => { const [y, m] = ymd.split("-").map(Number); return new Date(Date.UTC(y ?? 0, (m ?? 1) - 1 + by, 1)).toISOString().slice(0, 7); };
  /** วันอาทิตย์ทั้งหมดของเดือนที่อยู่ห่าง ~85 วัน (ทุกวัน > 60 วัน ⇒ มีมัดจำ + ส่วนที่เหลือ) */
  const MAIN_M = monthOf(inDays(85), 0) < inDays(75).slice(0, 7) ? monthOf(inDays(85), 1) : inDays(85).slice(0, 7);
  const suns = Array.from({ length: 28 }, (_, i) => `${MAIN_M}-${pad(i + 1, 2)}`).filter((d) => new Date(`${d}T00:00:00Z`).getUTCDay() === 0);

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
  /** ลูกค้าอีกคนถือผ่านทางสาธารณะจริง */
  const otherHold = async (d: Dep, codes: string[]) => {
    const s = await sel(d, codes, { ADULT: 2 * codes.length }), total = (await sumOf(d.p, s)).totalSatang;
    const nonce = String((BOOK.issueBookFormNonce as AnyFn)({ now: new Date(Date.now() - MIN), scope: { tenantId: d.p.t, purpose: "hold" } }));
    return okR(await call(BOOK, "startBookHold", { shop: shopOf(d.p), productSlug: d.p.slug, kind: "liveaboard", form: { ...s, nonce, seen: String(total) }, acceptLanguage: "th", clientKey: pck() }), "ลูกค้าอีกคนถือ");
  };

  // ฟิกซ์เจอร์ร่วม: เรือภาพ 03ก + ทริปหลัก 4 รอบ (เต็ม · ว่าง 5 · ว่าง 6 · ว่าง 10) + สินค้าทดสอบที่มีทารก
  const V03 = await mkVes(SPEC03), MAIN = await mkProd(V03), KID = await mkProd(V03, { infant: true });
  const M1 = await mkDep(MAIN, suns[0] ?? ""), M2 = await mkDep(MAIN, suns[1] ?? ""), M3 = await mkDep(MAIN, suns[2] ?? ""), M4 = await mkDep(MAIN, suns[3] ?? "");
  await occupy(M1, SPEC03.map((s) => s.code), "SOLD");
  await occupy(M2, ["M1", "D2", "S3"], "SOLD"); await occupy(M2, ["D4", "S1"]);
  await occupy(M3, ["M1", "D1", "S1", "S2"], "SOLD");
  let dn = 0;
  /** รอบใหม่ของข้อ (วันไม่ซ้ำ · ห่าง ≥ 100 วัน) */
  const kidDep = async (p: Prod = KID) => mkDep(p, plus(inDays(130), dn++ * 2));

  // ═══════════════ N ═══════════════
  section("N", "ไฟล์/ข้อความ");
  const NEW_UI = ["src/components/book/BookCabins.tsx", "src/components/book/BookCabinPick.ts", "src/app/book/[shop]/l/[productSlug]/page.tsx"];
  await st("N-1", "จอไม่คิดเลขเงิน: ช่อง …Satang ในไฟล์ใหม่ใช้ได้เฉพาะเป็นอาร์กิวเมนต์ของ bookMoney · seen: String(…) · เทียบ 0 · ไม่มี cabinSatang ในจอ · ตัวควบคุมบวกจับการคูณ/บวกได้ · จอไม่ import ฐาน/โมดูล", () => {
    const bad = (s: string) => [...strip(s).matchAll(/[\w$.?]*Satang\b/g)].filter((m) => { const b = strip(s).slice(Math.max(0, (m.index ?? 0) - 30), m.index), a = strip(s).slice((m.index ?? 0) + m[0].length, (m.index ?? 0) + m[0].length + 12); return !((/bookMoney\(t, $/.test(b) && /^\s*[,)]/.test(a)) || (/seen: String\($/.test(b) && /^\)/.test(a)) || /^ === 0 \?/.test(a)); }).map((m) => m[0]);
    for (const f of NEW_UI) { eq(bad(read(f)), [], f); ok(!/cabinSatang/.test(strip(read(f))), `${f} ใช้ cabinSatang`); ok(!/@\/lib\/(modules|core)|prisma/.test(strip(read(f))), `${f} import ชั้นฐาน`); }
    eq([bad("bookMoney(t, x.unitSatang * q)").length, bad("const a = l.unitSatang + 1").length], [1, 1], "ตัวควบคุมบวก");
  });
  await st("N-2", "ข้อความ: ชุดคีย์ la.* เท่ากันสองภาษา · อังกฤษไม่มีอักษรไทย · ยกเลิกใช้คีย์ใหม่ที่มี \"ของยอดที่จ่ายแล้ว\" · คีย์ cancel.* เดิมของทัวร์ไม่ถูกแก้ (เทียบฐาน) · SLOT_BUSY ทางเรือไม่พูดถึงการถือ", () => {
    const th = R(JSON.parse(read("src/messages/th/book.json"))), en = R(JSON.parse(read("src/messages/en/book.json"))), lt = R(th.la), le = R(en.la);
    eq(Object.keys(lt).sort(), Object.keys(le).sort(), "คีย์"); eq(Object.entries(le).filter(([, v]) => /[ก-๛]/.test(String(v))).map(([k]) => k), [], "ไทยในอังกฤษ");
    ok(String(lt.cancelRow).includes("ของยอดที่จ่ายแล้ว") && String(lt.cancelLast).includes("ของยอดที่จ่ายแล้ว") && String(le.cancelRow).includes("of what you have paid"), "ถ้อยคำยกเลิก");
    for (const k of ["busy", "busyLater", "busyBare", "busyLaterBare"]) ok(!/ถือ|รอชำระ/.test(String(lt[k])) && !/held|hold|awaiting/i.test(String(le[k])), `la.${k} บอกว่ามีคนถือ`);
    const old = R(JSON.parse(execFileSync("git", ["-C", ROOT, "show", "cf9c57c6c:src/messages/th/book.json"], { encoding: "utf8" })));
    eq([th.cancel, R(th.err).SLOT_BUSY], [old.cancel, R(old.err).SLOT_BUSY], "ข้อความเดิมของทัวร์");
  });

  // ═══════════════ V ═══════════════
  section("V", "ฟิลด์แสดงผลของ VM (platform)");
  const deep = (v: unknown, f: (k: string, x: unknown) => void): void => { if (Array.isArray(v)) v.forEach((x) => deep(x, f)); else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { f(k, x); deep(x, f); } };
  const s2 = await sel(M2, []);
  await st("V-1", "brand · locale · product · tz ตรงข้อมูลสินค้า ทั้งไทยและอังกฤษ (ไม่มีอังกฤษ ⇒ ไทย + fallback)", async () => {
    for (const lang of ["th", "en"] as const) {
      const vm = await vmOf(MAIN, { ...s2, lang }), t = (x: Rec) => ({ text: String(x[lang] ?? x.th).trim(), fallback: x[lang] === undefined });
      eq([vm.locale, R(vm.brand).slug, R(vm.brand).name, vm.tz], [lang, SA, NAME_A, { name: "Asia/Bangkok", offsetMin: 420 }], `${lang} ตรา/เขตเวลา`);
      eq(vm.product, { title: t(TITLE), summary: t(BODY.summary), itinerary: t(BODY.itinerary), includes: t(BODY.includes), meeting: { text: lang === "th" ? "ท่าเรือทับละมุ" : "Thap Lamu pier", fallback: false } }, `${lang} เนื้อหา`);
    }
  });
  await st("V-2", "cancelRows ของ VM = cancelRows ของใบเสนอทุกแถว (เคบินว่างทุกประเภท) · ไม่ได้เลือกรอบ ⇒ [] · รอบปิดยังแสดงได้", async () => {
    const vm = await vmOf(MAIN, s2); ok(asArr(vm.cancelRows).length >= 2, `cancelRows ${fmt(vm.cancelRows)}`);
    for (const c of ["M2", "D1", "S2"]) eq(vm.cancelRows, (await sumOf(MAIN, await sel(M2, [c], { ADULT: 2 }))).cancelRows, `ใบเสนอ ${c}`);
    eq((await vmOf(MAIN, { m: MAIN_M })).cancelRows, [], "ไม่มีรอบ");
    const cl = await mkDep(KID, plus(inDays(120), 0), "CLOSED"), cv = await vmOf(KID, await sel(cl, []));
    eq([R(cv.slot).state, asArr(cv.cabins).some((c) => c.state === "FREE"), cv.cancelRows], ["CLOSED", false, vm.cancelRows], "รอบปิด");
  });
  await st("V-3", "VM ไม่มีคีย์/ค่าภายในทั้งโครงสร้าง (id · ต้นทุน · หมายเหตุ · สถานะเตียง · ผู้ถือ) · สินค้าไม่เผยแพร่/ร้านอื่น ⇒ {ok:false, code:NOT_FOUND} ล้วน", async () => {
    const bad = /^(id|tenantId|unitId|productId|departureId|vesselId|cabinId|cabinTypeId|versionId|berthKey|cabinKey|holdIds?|expiresAt|closed|busy|sellable|publicLeft|saleBlock|cost|costs|supplier|supplierId|note|staffNote|body|sex|allowedSex|status)$/, hits: string[] = [];
    const vm = await vmOf(MAIN, s2); deep(vm, (k) => { if (bad.test(k)) hits.push(k); }); eq(hits, [], "คีย์ต้องห้าม");
    ok(!JSON.stringify(vm).includes(IDP) && !JSON.stringify(vm).includes("QC_PRIVATE_NOTE"), "ค่าภายในหลุด");
    let ctl = 0; deep({ a: [{ supplier: 1 }] }, (k) => { if (bad.test(k)) ctl++; }); eq(ctl, 1, "ตัวควบคุมบวก");
    const draft = await mkProd(V03, { status: "DRAFT" }); const dd = await mkDep(draft, plus(inDays(121), 0));
    eq([await vmR(draft, await sel(dd, [])), await vmR(MAIN, s2, SB)], [{ ok: false, code: "NOT_FOUND" }, { ok: false, code: "NOT_FOUND" }], "ไม่พบ");
  });

  // ═══════════════ B ═══════════════
  section("B", `เซิร์ฟเวอร์จริง + เบราว์เซอร์ ${BASE || "(ไม่มี --base)"}`);
  const need = () => { if (!BASE) throw new SkipErr("ไม่มี --base"); };
  const exe = existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : "/usr/bin/chromium-browser";
  let ipN = Number.parseInt(hex(1), 16);
  const ip = () => { ipN++; return `100.${64 + (process.pid % 60)}.${(ipN >> 8) & 255}.${ipN & 255}`; };
  const open = async (url: string, o: { w?: number; js?: boolean; lang?: string } = {}): Promise<Any> => {
    BR ??= await (createRequire(import.meta.url)("/tmp/pef/node_modules/playwright-core") as Any).chromium.launch({ executablePath: exe, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] });
    const c = await BR.newContext({ viewport: { width: o.w ?? 1440, height: 1000 }, deviceScaleFactor: 1, javaScriptEnabled: o.js !== false, extraHTTPHeaders: { "x-forwarded-for": ip(), "accept-language": o.lang ?? "th" } });
    const p = await c.newPage(); p.setDefaultTimeout(45_000); await p.goto(url, { waitUntil: "load" }); return p;
  };
  const withPage = async (url: string, f: (p: Any) => Promise<void>, o: Parameters<typeof open>[1] = {}) => { need(); const p = await open(url, o); try { await f(p); } finally { await p.context().close(); } };
  const url = (p: Prod, qy: Rec, lang?: string) => `${BASE}/book/${shopOf(p)}/l/${p.slug}?${new URLSearchParams({ ...(lang ? { lang } : {}), ...(qy as Record<string, string>) }).toString()}`;
  const tid = (k: string) => `[data-testid="${k}"]`;
  const txt = async (p: Any, k: string) => String(await p.locator(tid(k)).first().innerText()).replace(/\s+/g, " ").trim();
  const has = async (p: Any, k: string) => (await p.locator(tid(k)).count()) > 0;
  const cabin = async (p: Any, code: string) => { const l = p.locator(tid(`book-cabin-${code}`)); return { state: await l.getAttribute("data-state"), link: (await l.evaluate((e: Element) => e.tagName)) === "A", dim: String(await l.getAttribute("class")).includes("opacity-45"), red: String(await l.getAttribute("class")).includes("outline-2") }; };
  const states = async (p: Any) => Object.fromEntries(await Promise.all((await p.locator('[data-testid^="book-cabin-"]').all()).map(async (l: Any) => [String(await l.getAttribute("data-testid")).slice(11), await l.getAttribute("data-state")]))) as Record<string, string>;
  const canHold = async (p: Any) => !(await p.locator(tid("book-continue")).first().isDisabled());
  /** กดแล้วรอหน้าใหม่ (ลิงก์/ฟอร์ม GET = โหลดเอกสาร) */
  const go = async (p: Any, l: Any) => { await Promise.all([p.waitForNavigation({ waitUntil: "load" }), l.click()]); };
  const money = (s: string) => [...s.matchAll(/(?:฿|THB )([\d,]+\.\d{2})/g)].map((m) => Math.round(Number(String(m[1]).replace(/,/g, "")) * 100));
  const lineMoney = (s: Rec) => asArr(s.lines).flatMap((l) => [...(l.kind !== "VAT" && num(l.qty) > 1 ? [num(l.unitSatang)] : []), ...(num(l.amountSatang) !== 0 ? [num(l.amountSatang)] : [])]); // ยอดบรรทัด 0 = "ฟรี"
  /** ยอดทุกตัวในแผงสรุป (ตามลำดับ) = ใบเสนอของบริการ */
  const sameMoney = async (p: Any, s: Rec, what: string) => {
    const due = asArr(s.schedule);
    eq(money(await txt(p, "book-summary")), [...lineMoney(s), num(s.totalSatang), ...due.map((d) => num(d.amountSatang))], `${what}: ยอดในแผงสรุป`);
    eq(money(await txt(p, "book-total")), [s.totalSatang], `${what}: ยอดรวม`);
    eq(await p.locator('input[name="seen"]').first().getAttribute("value"), String(s.totalSatang), `${what}: ยอดที่ส่งกลับ`);
    const today = due.find((d) => d.dueLocal === null);
    eq(money(String(await p.locator(tid("book-bar-amount")).textContent())), [num(today ? today.amountSatang : s.totalSatang)], `${what}: แถบล่าง`);
  };
  const typeMoney = (vm: Rec) => asArr(vm.cabinTypes).flatMap((t) => asArr(t.rates).flatMap((r) => asArr(r.pax).map((x) => num(x.unitSatang)))).filter((n) => n !== 0);
  /** หน้ายืนยัน: ยอดที่ฟอร์มส่ง (seen) และยอดรวมบนจอ = ยอดของใบเสนอบนหน้าเรือ */
  const sameCheckout = async (p: Any, s: Rec, what: string) => {
    await p.waitForSelector(tid("book-booker-name")); eq(await p.locator('input[name="seen"]').first().getAttribute("value"), String(s.totalSatang), `${what}: seen ของหน้ายืนยัน`);
    ok(money(String(await p.locator(tid("book-checkout")).innerText())).includes(num(s.totalSatang)), `${what}: ยอดรวมไม่อยู่บนหน้ายืนยัน`);
  };
  /** กดถือ (รอฟอร์มเก่าพอ 1 วิ) แล้วรอหน้ายืนยัน */
  const holdOk = async (p: Any, js = true) => { await sleep(1300); if (js) await Promise.all([p.waitForURL(/\/c\/[A-Za-z0-9_-]{43}\?/), p.locator(tid("book-continue")).click()]); else await go(p, p.locator(tid("book-continue"))); ok(/\/c\//.test(p.url()), p.url()); };
  const liveHolds = async (d: Dep) => q<Rec>(`SELECT id, "qtyPublic", "expiresAt" FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [d.id]);

  await st("B-1", "ครบวง: เปิดหน้าไม่มีวัน ⇒ เลือกรอบแรกที่ว่างให้ → แตะ D1 ⇒ นักดำน้ำ 2 ครบเตียง → ยอดตรงใบเสนอ → ถือสำเร็จ ⇒ หน้ายืนยัน + hold จริง 2 เตียง → เปิดหน้าเดิมใหม่ D1 ไม่ว่าง จำนวนว่างลด", async () => {
    const p1 = await mkProd(V03), d = await mkDep(p1, suns[2] ?? "");
    await withPage(url(p1, { m: MAIN_M }), async (p) => {
      eq([await states(p), await canHold(p)], [Object.fromEntries(SPEC03.map((s) => [s.code, "FREE"])), false], "ก่อนเลือก"); ok((await txt(p, "book-round-0")).includes("ว่าง 10 เคบิน"), "การ์ดรอบ");
      await go(p, p.locator(tid("book-cabin-D1")));
      eq((await cabin(p, "D1")).state, "SELECTED", "D1"); ok((await txt(p, "book-pax-full")).includes("ครบ 2 คน"), "ครบเตียง");
      const sum = await sumOf(p1, await sel(d, ["D1"], { ADULT: 2 })); await sameMoney(p, sum, "D1"); await holdOk(p); await sameCheckout(p, sum, "D1"); eq((await liveHolds(d)).map((h) => h.qtyPublic), [2], "hold");
      await p.goto(url(p1, { m: MAIN_M }), { waitUntil: "load" });
      eq([(await cabin(p, "D1")).state, (await txt(p, "book-round-0")).includes("ว่าง 9 เคบิน")], ["UNAVAILABLE", true], "หน้าอัปเดตหลังถือ");
    });
  });
  await st("B-2", "ร้านภาษีรวม: ยอดทุกตัวบนจอ = ใบเสนอ (D1 2 คน · D1+D3 4 คน · คนละประเภท + ทารก) · ตารางราคา = VM · มัดจำ/ส่วนที่เหลือ/วันครบจากงวดของใบเสนอ", async () => {
    const d = await kidDep(), vm = await vmOf(KID, await sel(d, []));
    for (const [codes, pax] of [[["D1"], { ADULT: 2 }], [["D1", "D3"], { ADULT: 4 }], [["S2"], { ADULT: 1, GUEST: 1, INFANT: 1 }]] as [string[], Record<string, number>][]) {
      const s = await sel(d, codes, pax), sum = await sumOf(KID, s);
      await withPage(url(KID, s), async (p) => {
        await sameMoney(p, sum, codes.join("+")); eq(money(await txt(p, "book-types")), typeMoney(vm), "ตารางราคา"); eq(asArr(sum.schedule).map((x) => x.kind), ["DEPOSIT", "BALANCE"], "งวด");
        ok((await txt(p, "book-due-0")).startsWith("มัดจำ · จ่ายวันนี้") && /^ส่วนที่เหลือ ภายใน \d/.test(await txt(p, "book-due-1")), "ป้ายงวด"); eq(await txt(p, "book-summary-cabins"), `เคบิน ${codes.join(", ")} · ${codes[0] === "S2" ? "สแตนดาร์ด" : "ดีลักซ์"} ${2 * codes.length} เตียง · จองทั้งห้อง`, "เคบินในสรุป");
      });
    }
  });
  await st("B-3", "ร้านภาษีเพิ่ม: ราคาต่อคน × คน ≠ ยอดจริง (ต่าง 1 สตางค์) จอแสดงยอดของใบเสนอ + บรรทัด VAT · กฎลดกลุ่ม: หลายห้องลดเพิ่ม จอใช้ยอดของใบเสนอ ไม่ใช่ราคาในผัง", async () => {
    const v = await mkVes(SPEC03, tB, uB), odd = await mkProd(v, { price: { M: [3_333_333, 3_333_333], D: [3_333_333, 3_333_333], S: [3_333_333, 3_333_333] }, fee: false }), d = await mkDep(odd, inDays(140));
    const s = await sel(d, ["D1"], { ADULT: 2 }), sum = await sumOf(odd, s), vm = await vmOf(odd, s), unit = num(asArr(asArr(asArr(vm.cabinTypes)[0]?.rates)[0]?.pax)[0]?.unitSatang);
    eq([sum.vatNote, unit * 2 === sum.totalSatang], ["ADDED", false], "ฟิกซ์เจอร์: ผลคูณต้องไม่เท่ายอดจริง");
    await withPage(url(odd, s), async (p) => { await sameMoney(p, sum, "VAT เพิ่ม"); ok((await txt(p, "book-summary")).includes("ภาษีมูลค่าเพิ่ม"), "บรรทัด VAT"); });
    const grp = await mkProd(v), g = await mkDep(grp, inDays(142));
    await insertRow(pool, "TripPriceRule", { id: rid("rl"), tenantId: tB, unitId: uB, productId: grp.id, kind: "GROUP_TIER", params: { kind: "GROUP_TIER", tiers: [{ minPax: 2, discountBp: 1000 }, { minPax: 4, discountBp: 2000 }] }, priority: 0, active: true, updatedAt: now() });
    const one = await sumOf(grp, await sel(g, ["D1"], { ADULT: 2 })), gs = await sel(g, ["D1", "D3"], { ADULT: 4 }), two = await sumOf(grp, gs);
    ok(num(two.totalSatang) < num(one.totalSatang) * 2, "ฟิกซ์เจอร์: กฎกลุ่มต้องลดเพิ่ม");
    await withPage(url(grp, gs), async (p) => { await sameMoney(p, two, "กฎกลุ่ม"); eq(money(await txt(p, "book-travellers")), [], "ร้านภาษีเพิ่ม + หลายห้อง: ไม่แสดงราคาต่อคนที่ไม่ตรงใบเสนอ"); });
  });
  await st("B-4", "ก.1 ยังไม่เลือก: ปุ่มถือปิด (แผง + แถบล่าง) · ข้อความให้เลือกเคบิน · ช่องคนยังไม่เปิด · 5 ห้องไม่ว่างรูปเดียวไม่มีลิงก์ · เงื่อนไขยกเลิกถ้อยคำใหม่ · เนื้อหาร้านครบ", async () => {
    await withPage(url(MAIN, s2), async (p) => {
      eq([await canHold(p), await p.locator(tid("book-bar-continue")).isDisabled(), await has(p, "book-pax-ADULT"), await has(p, "book-total")], [false, true, false, false], "ปุ่ม"); ok((await txt(p, "book-summary-empty")).includes("เลือกเคบินที่ว่าง"), "ข้อความ");
      const s = await states(p); eq(Object.keys(s).filter((k) => s[k] === "UNAVAILABLE").sort(), ["D2", "D4", "M1", "S1", "S3"], "ไม่ว่าง"); for (const c of ["D2", "D4"]) eq([(await cabin(p, c)).link, (await cabin(p, c)).red], [false, false], c);
      ok(/30 วันขึ้นไปก่อนออกเรือ — คืน 100% ของยอดที่จ่ายแล้ว/.test(await txt(p, "book-cancel")), await txt(p, "book-cancel")); ok((await txt(p, "book-title")) === TITLE.th && (await txt(p, "book-meeting")).includes("ทับละมุ"), "เนื้อหา");
      eq([await txt(p, "book-round-0"), await txt(p, "book-round-1")].map((x) => /เต็มแล้ว|รอบที่เลือก · ว่าง 5 เคบิน/.exec(x)?.[0]), ["เต็มแล้ว", "รอบที่เลือก · ว่าง 5 เคบิน"], "การ์ดรอบ");
    });
  });
  await st("B-5", "ก.2 → ก.3: เลือก D1 ⇒ ห้องประเภทอื่นจาง กดไม่ได้ · D3 กดเพิ่มได้ ⇒ 4 คน · แตะซ้ำเอาออกได้ · เกินเพดานคนต่อครั้ง ⇒ ห้องที่เหลือกดไม่ได้", async () => {
    await withPage(url(MAIN, await sel(M2, ["D1"], { ADULT: 2 })), async (p) => {
      for (const c of ["M2", "S2", "S4"]) eq(await cabin(p, c), { state: "FREE", link: false, dim: true, red: false }, `${c} จาง`);
      await go(p, p.locator(tid("book-cabin-D3"))); ok((await txt(p, "book-pax-full")).includes("ครบ 4 คน") && (await txt(p, "book-pax-full")).includes("D1, D3"), "สองห้อง"); ok(await canHold(p), "ถือได้");
      await go(p, p.locator(tid("book-cabin-D1"))); await go(p, p.locator(tid("book-cabin-D3"))); eq([(await cabin(p, "M2")).link, await has(p, "book-pax-ADULT")], [true, false], "ล้างแล้วเลือกประเภทอื่นได้");
    });
    const v = await mkVes(["A1", "A2", "A3", "A4", "A5", "A6"].map((c) => cb(c, 1, "D"))), pr = await mkProd(v), d = await mkDep(pr, inDays(144));
    await withPage(url(pr, await sel(d, ["A1", "A2", "A3", "A4", "A5"], { ADULT: 10 })), async (p) => eq([await cabin(p, "A6"), await canHold(p)], [{ state: "FREE", link: false, dim: true, red: false }, true], "ห้องที่หกเกิน 10 คน"));
  });
  await st("B-6", "ก.4 คนไม่ครบเตียง: กด − ⇒ ปุ่มถือปิด ไม่มียอด + ให้ติดต่อร้าน (ชื่อ/เบอร์/LINE) · กด + ปิดเมื่อครบเตียง · เปลี่ยนเป็นไม่ดำน้ำได้", async () => {
    await withPage(url(MAIN, await sel(M2, ["D1"], { ADULT: 2 })), async (p) => {
      const btn = (code: string, i: number) => p.locator(`${tid(`book-pax-${code}`)} button`).nth(i);
      ok(await btn("ADULT", 1).isDisabled(), "+ ต้องปิดเมื่อครบ"); await go(p, btn("ADULT", 0));
      const t = await txt(p, "book-pax-need"); ok(t.includes("เคบิน D1 มี 2 เตียง ต้องมีผู้เดินทาง 2 คน") && t.includes(NAME_A) && t.includes("076 123 456") && t.includes("@andamandive"), t);
      eq([await canHold(p), await has(p, "book-total")], [false, false], "ปิดถือ"); await go(p, btn("GUEST", 1)); eq([await canHold(p), await has(p, "book-pax-need")], [true, false], "ครบด้วยคนไม่ดำน้ำ");
    });
  });
  await st("B-7", "ก.5 CABIN_TAKEN หลังกดถือ (มีคนตัดหน้าระหว่างเปิดหน้า): กล่องแจ้งบนผัง · D1 ไม่ว่าง กรอบแดง · ล้างที่เลือก · ผังเป็นข้อมูลล่าสุด · แตะห้องใหม่จำนวนคนกลับมา · ไม่บอกเวลา/ผู้ถือ", async () => {
    const d = await kidDep();
    await withPage(url(KID, await sel(d, ["D1"], { GUEST: 2 })), async (p) => {
      ok(await canHold(p), "ก่อนถูกตัดหน้า"); await otherHold(d, ["D1"]); await sleep(1300);
      await Promise.all([p.waitForURL(/e=CABIN_TAKEN/), p.locator(tid("book-continue")).click()]); await p.waitForSelector(tid("book-error"));
      const t = await txt(p, "book-error"); ok(t.includes("เคบินที่เลือกมีผู้จองไปแล้ว") && t.includes("ยังไม่ได้ถือเคบินหรือเก็บเงินใด ๆ") && !/\d{1,2}:\d{2}|ถือถึง/.test(t), t);
      eq([await cabin(p, "D1"), await canHold(p), await has(p, "book-total")], [{ state: "UNAVAILABLE", link: false, dim: false, red: true }, false, false], "หลังถูกตัดหน้า"); ok((await txt(p, "book-rounds")).includes("ว่าง 9 เคบิน"), "ผังล่าสุด");
      await p.waitForLoadState("load"); await go(p, p.locator(tid("book-cabin-D3"))); ok((await txt(p, "book-pax-GUEST")).includes("2") && (await canHold(p)), "คนเดิมกลับมา"); ok(!(await has(p, "book-error")), "กล่องหาย");
    });
  });
  await st("B-8", "ลิงก์ที่พาเคบินไม่ว่างมา (ถือใหม่) แสดงแบบ ก.5 · อ้างเคบินผิดรอบ ⇒ ช่องเคบิน ไม่ล้ม · e=CABIN_TAKEN แต่ห้องว่างแล้ว ⇒ ไม่อ้างว่ามีผู้จอง", async () => {
    await withPage(url(MAIN, await sel(M2, ["D4"], { ADULT: 2 })), async (p) => { eq([(await cabin(p, "D4")).red, await p.locator(tid("book-error")).getAttribute("data-code")], [true, "CABIN_TAKEN"], "D4"); const t = await txt(p, "book-error"); ok(t.includes("ไม่ว่างแล้ว") && t.includes("กลับไปที่หน้ายืนยันเดิม") && !/ยังไม่ได้ถือ|มีผู้จอง/.test(t), t); });
    await withPage(url(MAIN, { ...(await sel(M2, [], { ADULT: 2 })), c: await refOf(M3, "D3") }), async (p) => { ok((await txt(p, "book-error")).includes("เคบิน"), "ช่องเคบิน"); eq(await canHold(p), false, "ถือไม่ได้"); });
    await withPage(url(MAIN, { ...(await sel(M2, ["D1"], { ADULT: 2 })), e: "CABIN_TAKEN" }), async (p) => { ok(!(await txt(p, "book-error")).includes("มีผู้จองไปแล้ว") && (await canHold(p)), "ห้องว่าง"); });
  });
  await st("B-9", "ก.6 รอบเต็ม: ทุกห้องไม่ว่าง ปุ่มปิด \"เต็มแล้ว — เลือกรอบอื่นด้านบน\" · รอบปิดขาย (มีเคบินในลิงก์) ⇒ บอกว่ารอบปิด ไม่บอกว่าเคบินถูกจอง · เงื่อนไขยกเลิกยังแสดง", async () => {
    await withPage(url(MAIN, await sel(M1, [])), async (p) => { eq([new Set(Object.values(await states(p))), await canHold(p)], [new Set(["UNAVAILABLE"]), false], "เต็ม"); ok(/เต็มแล้ว — เลือกรอบอื่นด้านบน$/.test(await txt(p, "book-pinned")) && (await has(p, "book-cancel")) && (await txt(p, "book-types")).includes("ไม่มีห้องว่าง"), await txt(p, "book-pinned")); });
    const d = await mkDep(KID, inDays(122), "CLOSED");
    await withPage(url(KID, { ...(await sel(d, ["D1"], { ADULT: 2 })), e: "SLOT_CLOSED" }), async (p) => { eq([await canHold(p), (await cabin(p, "D1")).red, await p.locator(tid("book-error")).getAttribute("data-code")], [false, false, "SLOT_CLOSED"], "ปิด"); ok((await txt(p, "book-pinned")).includes("ปิดรับจองแล้ว"), "ข้อความ"); });
  });
  await st("B-10", "SLOT_BUSY จริง (เพดานที่ถือรอชำระของรอบ): ถ้อยคำกลาง ไม่บอกว่ามีคนถือ + นาที + ทางติดต่อ · การเลือกคงเดิม · ถังเครื่องเต็ม (HOLD_LIMITED) มีข้อความ", async () => {
    const v = await mkVes([cb("B1", 1, "D"), cb("B2", 1, "D"), cb("B3", 1, "D"), cb("B4", 1, "D")]), pr = await mkProd(v), d = await mkDep(pr, inDays(146)); await otherHold(d, ["B1", "B2"]);
    await withPage(url(pr, await sel(d, ["B3"], { ADULT: 2 })), async (p) => {
      await sleep(1300); await Promise.all([p.waitForURL(/e=SLOT_BUSY/), p.locator(tid("book-continue")).click()]); await p.waitForSelector(tid("book-error"));
      const t = await txt(p, "book-error"); ok(/^ตอนนี้จองรอบนี้ไม่ได้ชั่วคราว ลองใหม่ในอีกประมาณ \d+ นาที หรือติดต่อร้าน/.test(t) && t.includes("076 123 456") && !/ถือ|รอชำระ/.test(t), t); eq((await cabin(p, "B3")).state, "SELECTED", "คงที่เลือก");
    });
    await withPage(url(MAIN, { ...(await sel(M2, ["D1"], { ADULT: 2 })), e: "HOLD_LIMITED" }), async (p) => ok((await txt(p, "book-error")).includes("หลายครั้งแล้ว"), "HOLD_LIMITED"));
  });
  await st("B-11", "ก.7ก หมดเวลาถือ: หน้ายืนยันบอก \"หมดเวลาถือเคบินแล้ว\" → เลือกเคบินอีกครั้ง ⇒ กลับหน้าเรือ เคบินและคนเดิมเลือกอยู่ · ไม่ถือให้เอง", async () => {
    const d = await kidDep();
    await withPage(url(KID, await sel(d, ["D1"], { ADULT: 1, GUEST: 1 })), async (p) => {
      await sleep(1300); await Promise.all([p.waitForURL(/\/c\//), p.locator(tid("book-continue")).click()]); await p.waitForLoadState("load");
      await pool.query(`UPDATE "TripHold" SET "expiresAt" = now() + interval '60 seconds' WHERE "departureId" = $1 AND status = 'ACTIVE'`, [d.id]); await p.reload({ waitUntil: "load" });
      const t = await txt(p, "book-la-expired"); ok(t.includes("หมดเวลาถือเคบินแล้ว") && t.includes("ระบบไม่ถือให้อัตโนมัติ"), t);
      await Promise.all([p.waitForURL(/\/l\//), p.locator(tid("book-rehold")).click()]); await p.waitForSelector(tid("book-cabin-D1"));
      eq([(await cabin(p, "D1")).state, await canHold(p), (await liveHolds(d)).length], ["SELECTED", true, 0], "กลับมา"); ok((await txt(p, "book-pax-GUEST")).includes("1"), "คนเดิม");
    });
  });
  await st("B-12", "ก.7ค งวดเดียว (ออกเรือภายใน 60 วัน): \"จ่ายเต็มจำนวน · วันนี้\" บรรทัดเดียว = ยอดรวม · แถบล่างบอกเต็มจำนวน", async () => {
    const d = await mkDep(KID, inDays(20)), s = await sel(d, ["D1"], { ADULT: 2 }), sum = await sumOf(KID, s); eq(asArr(sum.schedule).length, 1, "ฟิกซ์เจอร์");
    await withPage(url(KID, s), async (p) => { await sameMoney(p, sum, "งวดเดียว"); ok((await txt(p, "book-due-0")).startsWith("จ่ายเต็มจำนวน · วันนี้") && !(await has(p, "book-due-1")), "งวด"); eq(String(await p.locator(tid("book-bar-label")).textContent()), "จ่ายวันนี้ (เต็มจำนวน)", "แถบล่าง"); });
  });
  await st("B-13", "ทารก (ไม่นับที่): แถวที่ 3 \"ไม่นับเตียง\" · เพิ่มได้แม้ครบเตียง และยังถือได้ · ตารางราคาแสดงฟรี", async () => {
    const d = await kidDep();
    await withPage(url(KID, await sel(d, ["S2"], { ADULT: 2 })), async (p) => { ok((await txt(p, "book-pax-INFANT")).includes("ฟรี · ไม่นับเตียง"), "ป้าย"); await go(p, p.locator(`${tid("book-pax-INFANT")} button`).nth(1)); eq([await canHold(p), await has(p, "book-pax-need")], [true, false], "ถือได้"); ok((await txt(p, "book-types")).includes("ฟรี"), "ฟรี"); });
  });
  await st("B-14", "เลือกเดือน/รอบ: เดือนถัดไป/ก่อน · เดือนไม่มีรอบมีข้อความ · วันในลิงก์ไม่มีรอบ ⇒ บอกและแสดงรอบอื่น · แตะการ์ดรอบอื่นเปลี่ยนผัง · ปุ่มคำนวณราคาใหม่คงการเลือก", async () => {
    await withPage(url(MAIN, { m: monthOf(`${MAIN_M}-01`, 1) }), async (p) => { ok(await has(p, "book-no-rounds"), "เดือนว่าง"); eq(await canHold(p), false, "ปุ่ม"); await go(p, p.locator(tid("book-month-prev"))); eq([await has(p, "book-no-rounds"), await p.locator(tid("book-round-1")).getAttribute("data-selected")], [false, "true"], "กลับมา"); await go(p, p.locator(`${tid("book-round-3")} a`)); eq(new Set(Object.values(await states(p))), new Set(["FREE"]), "รอบที่สี่"); });
    await withPage(url(MAIN, { d: plus(suns[1] ?? "", 1) }), async (p) => ok((await has(p, "book-requested-unavailable")) && (await has(p, "book-cabin-D1")), "วันไม่มีรอบ"));
    await withPage(url(MAIN, await sel(M2, ["D1"], { ADULT: 2 })), async (p) => { await go(p, p.locator(tid("book-update"))); eq([(await cabin(p, "D1")).state, await canHold(p)], ["SELECTED", true], "คำนวณใหม่"); });
  });
  await st("B-15", "ปิด JavaScript ครบวง: เลือกเคบิน → − + → ถือสำเร็จ ⇒ หน้ายืนยัน + hold จริง", async () => {
    const d = await kidDep();
    await withPage(url(KID, await sel(d, [])), async (p) => {
      await go(p, p.locator(tid("book-cabin-D1"))); await go(p, p.locator(`${tid("book-pax-ADULT")} button`).nth(0)); await go(p, p.locator(`${tid("book-pax-GUEST")} button`).nth(1));
      const sum = await sumOf(KID, await sel(d, ["D1"], { ADULT: 1, GUEST: 1 })); await sameMoney(p, sum, "ปิด JS"); await holdOk(p, false); await sameCheckout(p, sum, "ปิด JS"); eq((await liveHolds(d)).map((h) => h.qtyPublic), [2], "hold");
    }, { js: false });
  });

  // ── HTML/RSC ดิบ ──
  const raw = (path: string, h: Record<string, string> = {}): Promise<{ s: number; b: string; h: Record<string, unknown> }> => new Promise((res, rej) => { const u = new URL(BASE); const r = httpRequest({ host: u.hostname, port: u.port, path, headers: { "x-forwarded-for": ip(), "accept-language": "th", ...h } }, (m) => { const c: Buffer[] = []; m.on("data", (x: Buffer) => c.push(x)); m.on("end", () => res({ s: m.statusCode ?? 0, b: Buffer.concat(c).toString("utf8"), h: m.headers })); }); r.on("error", rej); r.end(); });
  const path = (p: Prod, qy: Rec) => url(p, qy).slice(BASE.length);
  await st("B-16", "ร้านปิดเตียง ≡ มีคนถือ ≡ ขายแล้ว: HTML และ RSC ดิบทั้งหน้าเหมือนกันทุกไบต์ (ตัดเฉพาะ slug · ref · เลขคำขอสุ่มของ Next) ทั้งตอนเปิดผัง ตอนลิงก์พาห้องนั้นมา และหลังถือไม่สำเร็จ · ตัวควบคุม: ห้องว่างไม่เหมือน", async () => {
    need(); const date = inDays(150), spec = (closed: boolean) => [cb("Z1", 1, "D", 2, closed), cb("Z2", 1, "D")];
    const mk = async (closed: boolean, how?: "HOLD" | "SOLD") => { const p = await mkProd(await mkVes(spec(closed))), d = await mkDep(p, date); if (how) await occupy(d, ["Z1"], how); return d; };
    const all = [await mk(true), await mk(false, "HOLD"), await mk(false, "SOLD"), await mk(false)];
    for (const rsc of [false, true]) for (const [pick, e] of [[[], ""], [["Z1"], ""], [["Z1"], "CABIN_TAKEN"]] as [string[], string][]) {
      const out: string[] = [];
      for (const d of all) { const r = await raw(path(d.p, { ...(await sel(d, pick, pick.length ? { ADULT: 2 } : {})), ...(e ? { e } : {}) }), rsc ? { RSC: "1" } : {}); eq(r.s, 200, "สถานะ"); ok(r.b.includes("Z1"), "มีผัง"); out.push(r.b.split(d.p.slug).join("SLUG").replace(/\b[a-z2-7]{12}\b/g, "REF").replace(/"[A-Za-z0-9_-]{21}[a-z]?"/g, '"REQ"')); }
      const at = (a: string, b: string) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return `${a.slice(Math.max(0, i - 60), i + 80)} ⟷ ${b.slice(Math.max(0, i - 60), i + 80)}`; };
      for (const i of [1, 2]) ok(out[0] === out[i], `${rsc ? "RSC" : "HTML"} ${pick.length ? "ลิงก์" : "ผัง"} ปิด ≠ ${i === 1 ? "ถือ" : "ขาย"}: ${at(out[0] ?? "", out[i] ?? "")}`);
      ok(out[0] !== out[3], "ตัวควบคุม: ห้องว่างต้องต่าง");
    }
  });
  await st("B-17", "HTML/RSC ไม่มี id ภายใน/หมายเหตุภายใน/สถานะเตียงดิบ · ไม่มีคีย์ข้อความดิบบนจอ (ทุกสถานะ · สองภาษา)", async () => {
    need(); const cases: Rec[] = [s2, await sel(M2, ["D1"], { ADULT: 2 }), await sel(M2, ["D1"], { ADULT: 1 }), await sel(M2, ["D4"], { ADULT: 2 }), await sel(M1, []), { m: monthOf(`${MAIN_M}-01`, 1) }];
    for (const lang of ["th", "en"]) for (const c of cases) for (const h of [{}, { RSC: "1" }] as Record<string, string>[]) { const r = await raw(path(MAIN, { ...c, lang }), h); eq(r.s, 200, "สถานะ"); for (const w of [IDP, "QC_PRIVATE_NOTE", "HELD", "BLOCKED", "\"SOLD\"", "holdId", "sellable", "cabinTypeId", "cabinSatang"]) ok(!r.b.includes(w), `พบ ${w} (${fmt(c)} ${lang})`); }
    for (const lang of ["th", "en"]) for (const c of cases) await withPage(url(MAIN, c, lang), async (p) => { const t = String(await p.locator("body").innerText()); const m = /\b(la|err|field|select|summary|cancel|price|product|slotState)\.[A-Za-z]+|\{\w+\}|\b(UNAVAILABLE|CABIN_TAKEN|DEPOSIT|BALANCE|ADULT|FREE|undefined|null|NaN)\b/.exec(t); ok(!m, `รหัสดิบ ${m?.[0]}`); });
  });
  await st("B-18", "ไม่พบ: สินค้า DRAFT · slug ทัวร์/ไม่มีจริง · ร้านอื่น ⇒ 404 เนื้อเดียวกัน ไม่มีชื่อร้าน/ทริป · หน้าเรือไม่เปิดทางเส้นทัวร์ (/t/)", async () => {
    need(); const dr = await mkProd(V03, { status: "DRAFT" }); await mkDep(dr, inDays(123));
    for (const x of [path(dr, {}), `/book/${SA}/l/nope-${hex(3)}`, `/book/${SB}/l/${MAIN.slug}`, `/book/${SA}/t/${MAIN.slug}`]) { const r = await raw(x); eq(r.s, 404, x); ok(r.b.includes("book-not-found") && !r.b.includes(TITLE.th) && !r.b.includes(NAME_A), `${x}: ข้อมูลหลุด`); }
    eq((await raw(path(MAIN, s2))).s, 200, "ตัวควบคุม");
  });
  await st("B-19", "เฟรมฝัง: บัตรฝังที่ผ่านจริง + Sec-Fetch-Dest iframe ⇒ หน้าเรือ 404 ไม่มีข้อมูล (หน้าร้านด้วยบัตรเดียวกันเปิดได้ = ตัวควบคุม) · ไม่มีบัตร ⇒ X-Frame-Options DENY", async () => {
    need(); const origin = "https://partner.example.com", pass = R(await (PASS.issueEmbedPass as AnyFn)(SA, origin, process.env.SESSION_SECRET, Math.floor(Date.now() / 1000)));
    const h = { "sec-fetch-dest": "iframe", cookie: `${String((PASS.embedPassCookieName as AnyFn)(SA))}=${String(pass.value)}` };
    const shop = await raw(`/book/${SA}`, h); eq([shop.s, shop.h["content-security-policy"], shop.h["x-frame-options"] ?? null], [200, `frame-ancestors ${origin}`, null], "ตัวควบคุม: บัตรใช้ได้กับหน้าร้าน");
    const r = await raw(path(MAIN, await sel(M2, ["D1"], { ADULT: 2 })), h); eq(r.s, 404, "หน้าเรือในเฟรม"); ok(!r.b.includes(TITLE.th) && !r.b.includes("book-cabins"), "ข้อมูลหลุดในเฟรม");
    eq((await raw(path(MAIN, s2), { "sec-fetch-dest": "iframe" })).h["x-frame-options"], "DENY", "ไม่มีบัตร");
    const mk = async (slug: string, ago = 0) => `${String((PASS.embedPassCookieName as AnyFn)(SA))}=${String(R(await (PASS.issueEmbedPass as AnyFn)(slug, origin, process.env.SESSION_SECRET, Math.floor(Date.now() / 1000) - ago)).value)}`;
    for (const [n, c] of [["บัตรร้านอื่น", { "sec-fetch-dest": "iframe", cookie: await mk(SB) }], ["บัตรหมดอายุ", { "sec-fetch-dest": "iframe", cookie: await mk(SA, 90_000) }], ["มีบัตรแต่ไม่มี sec-fetch-dest", { cookie: h.cookie }]] as [string, Record<string, string>][]) { const x = await raw(path(MAIN, s2), c); eq([x.h["x-frame-options"], x.h["content-security-policy"] ?? null], ["DENY", null], n); }
  });
  await st("B-20", "อังกฤษ: ไม่มีอักษรไทยนอกปุ่มภาษา ชื่อร้าน และเนื้อหาที่ร้านยังไม่แปล (มีป้าย) · ชื่อเคบิน/ดาดฟ้า/คน/เงื่อนไขเป็นอังกฤษ · สลับภาษาคงการเลือก", async () => {
    const s = await sel(M2, ["D1"], { ADULT: 2 });
    for (const c of [s2, s, await sel(M2, ["D1"], { ADULT: 1 }), await sel(M2, ["D4"], { ADULT: 2 }), await sel(M1, [])]) await withPage(url(MAIN, c, "en"), async (p) => {
      ok(await p.locator(`${tid("book-includes")} ${tid("book-untranslated")}`).count(), "ป้ายยังไม่แปล");
      const t = (await p.evaluate((ids: string[]) => { const b = document.body.cloneNode(true) as HTMLElement; for (const i of ids) b.querySelectorAll(`[data-testid="${i}"]`).forEach((e) => e.remove()); b.querySelectorAll("script,style").forEach((e) => e.remove()); return b.textContent ?? ""; }, ["book-lang-th", "book-brand", "book-includes"])).split(NAME_A).join("");
      const m = /[ก-ฺเ-๛]+/.exec(t); ok(!m, `อักษรไทย: ${m ? t.slice(Math.max(0, (m.index ?? 0) - 30), (m.index ?? 0) + 40) : ""}`);
    }, { lang: "en" });
    await withPage(url(MAIN, s, "en"), async (p) => { ok((await txt(p, "book-cancel")).includes("30+ days before departure — 100% of what you have paid back") && (await txt(p, "book-deck-0")).includes("Upper deck"), "ถ้อยคำ"); await sameMoney(p, await sumOf(MAIN, { ...s, lang: "en" }), "อังกฤษ"); await go(p, p.locator(tid("book-lang-th"))); eq([(await cabin(p, "D1")).state, await canHold(p)], ["SELECTED", true], "สลับภาษา"); });
  });
  await st("B-21", "ไม่ล้นแนวนอน 390/1024/1440 ทุกสถานะหลัก สองภาษา · แถบล่างแสดงเฉพาะต่ำกว่า 1280 และไม่บังท้ายหน้า", async () => {
    const cases: Rec[] = [s2, await sel(M2, ["D1", "D3"], { ADULT: 4 }), await sel(M2, ["D1"], { ADULT: 1 }), await sel(M2, ["D4"], { ADULT: 2 }), await sel(M1, [])];
    for (const w of [390, 1024, 1440]) for (const lang of ["th", "en"]) for (const c of cases) await withPage(url(MAIN, c, lang), async (p) => {
      const r = await p.evaluate(() => { const W = document.documentElement.clientWidth; return { sw: document.documentElement.scrollWidth - W, bad: [...document.querySelectorAll("body *")].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.right > W + 1; }).length, clip: [...document.querySelectorAll("[data-testid^='book-cabin-'],[data-testid^='book-round-'] > *")].filter((e) => e.scrollWidth > e.clientWidth + 1).length }; });
      eq([r.sw, r.bad, r.clip, await p.locator(tid("book-bottom-bar")).isVisible()], [0, 0, 0, w < 1280], `${w} ${lang}`);
    }, { w });
  });
  await st("B-22", "server action ถือเคบินเรียกตรงด้วยข้อมูลปลอม (ยอดผิด): ยิงฟอร์มที่แก้ seen ⇒ PRICE_CHANGED กลับหน้าเรือพร้อมยอดจริง · ไม่มี hold", async () => {
    const d = await kidDep(), s = await sel(d, ["D1"], { ADULT: 2 });
    await withPage(url(KID, s), async (p) => { await p.waitForLoadState("networkidle"); await sleep(1300); await p.evaluate(() => document.querySelectorAll('input[name="seen"]').forEach((e) => { (e as HTMLInputElement).value = "100"; })); /* หลัง hydrate — ก่อนนั้น React คืนค่าเดิมของช่องซ่อน */ await Promise.all([p.waitForURL(/e=PRICE_CHANGED/), p.locator(tid("book-continue")).click()]); await p.waitForSelector(tid("book-error")); ok((await txt(p, "book-error")).includes("ราคาเปลี่ยน"), "ข้อความ"); await p.waitForLoadState("load"); await sameMoney(p, await sumOf(KID, s), "ยอดจริง"); eq((await liveHolds(d)).length, 0, "hold"); });
  });

  // ── รอบแก้ r1 (ผู้ตรวจโค้ดอิสระ) ──
  await st("B-23", "ถือสำเร็จ → Back → กด − / โหลดใหม่ (มี JS และไม่มี JS): ไม่บอกว่า \"ยังไม่ได้ถือ\" หรือ \"มีผู้จองไปแล้ว\" กับเคบินที่ลูกค้าถือเอง · ชี้ทางกลับหน้ายืนยันเดิม · hold เดิมยังอยู่", async () => {
    for (const js of [true, false]) {
      const d = await kidDep();
      await withPage(url(KID, await sel(d, ["D1"], { ADULT: 2 })), async (p) => {
        await holdOk(p, js); await p.goBack(); await sleep(1500); await p.waitForSelector(tid("book-cabin-D1"));
        const minus = p.locator(`${tid("book-pax-ADULT")} button`).nth(0); if ((await minus.count()) && !(await minus.isDisabled())) await go(p, minus); else await p.reload({ waitUntil: "load" });
        for (const step of ["หลังกด −", "โหลดใหม่"]) { const t = await txt(p, "book-error"); ok(!/ยังไม่ได้ถือ|มีผู้จอง/.test(t) && t.includes("กลับไปที่หน้ายืนยันเดิม"), `js=${js} ${step}: ${t}`); await p.reload({ waitUntil: "load" }); }
        eq((await liveHolds(d)).length, 1, "hold เดิม");
      }, { js });
    }
  });
  await st("B-24", "ยอดหน้าเรือ = seen = ยอดบนหน้ายืนยัน: 3 เตียงกฎกลุ่ม · 3+2 เตียงผสม+ทารก · 2 เตียง+ทารก 2 · ภาษีเพิ่ม 3+2 เตียงเศษสตางค์", async () => {
    const rule = (p: Prod, tiers: Rec[]) => insertRow(pool, "TripPriceRule", { id: rid("rl"), tenantId: p.t, unitId: p.u, productId: p.id, kind: "GROUP_TIER", params: { kind: "GROUP_TIER", tiers }, priority: 0, active: true, updatedAt: now() });
    const spec = [cb("T1", 1, "D", 3), cb("T2", 1, "D", 2), cb("S1", 1, "S")], a = await mkProd(await mkVes(spec), { infant: true }), b = await mkProd(await mkVes(spec, tB, uB), { infant: true, price: { M: [3_333_333, 3_111_111], D: [3_333_333, 3_111_111], S: [3_333_333, 3_111_111] } });
    await rule(a, [{ minPax: 3, discountBp: 700 }, { minPax: 5, discountBp: 1300 }]); await rule(b, [{ minPax: 3, discountBp: 733 }]);
    let k = 0;
    for (const [pr, codes, pax, name] of [[a, ["T1"], { ADULT: 3 }, "3 เตียง"], [a, ["T1", "T2"], { ADULT: 4, GUEST: 1, INFANT: 1 }, "3+2 ผสม"], [a, ["T2"], { ADULT: 1, GUEST: 1, INFANT: 2 }, "ทารก 2"], [b, ["T1", "T2"], { ADULT: 5 }, "ภาษีเพิ่ม 3+2"]] as [Prod, string[], Record<string, number>, string][]) {
      const d = await mkDep(pr, inDays(160 + 2 * k++)), s = await sel(d, codes, pax), sum = await sumOf(pr, s);
      await withPage(url(pr, s), async (p) => { await sameMoney(p, sum, name); await holdOk(p); await sameCheckout(p, sum, name); });
    }
  });
  await st("B-25", "ประเภทเคบินไม่มีราคา: ผังไม่ว่าง · ตารางไม่บอกว่า \"ว่าง n ห้อง\" · ไม่มีราคาเลยทั้งรอบ ⇒ แผงสรุป/แถบล่างบอก \"ราคายังไม่พร้อมแสดง\" ไม่ชวนเลือกเคบิน", async () => {
    const p0 = await mkProd(V03, { price: { D: PRICE.D ?? [], S: PRICE.S ?? [] } }), d0 = await mkDep(p0, inDays(171));
    await withPage(url(p0, await sel(d0, [])), async (p) => { eq((await cabin(p, "M1")).state, "UNAVAILABLE", "ผัง"); const row = await txt(p, "book-type-0-2"); ok(!/ว่าง \d+ ห้อง/.test(row) && row.includes("ราคายังไม่พร้อมแสดง"), row); ok(/ว่าง \d+ ห้อง/.test(await txt(p, "book-type-1-2")), "ประเภทที่มีราคา (ตัวควบคุม)"); ok((await txt(p, "book-summary-empty")).includes("เลือกเคบินที่ว่าง"), "ยังเลือกได้"); });
    const p1 = await mkProd(V03, { price: {} }), d1 = await mkDep(p1, inDays(172));
    await withPage(url(p1, await sel(d1, [])), async (p) => { const t = await txt(p, "book-summary"), bar = String(await p.locator(tid("book-bottom-bar")).textContent()); ok(t.includes("ราคายังไม่พร้อมแสดง") && !t.includes("เลือกเคบินที่ว่าง") && bar.includes("ราคายังไม่พร้อมแสดง"), `${t} | ${bar}`); ok(!(await txt(p, "book-plan")).includes("แตะเคบินที่ว่าง"), "คำชวนบนผัง"); });
  });
  await st("B-26", "มัดจำ 0%: ไม่มีบรรทัด \"จ่ายวันนี้ ฿0.00\" · เหลืองวดที่ครบภายหลัง · แถบล่างแสดงยอดรวม · ถือได้ · ป้ายเงินเก็บแทนไม่บอกว่าจ่ายพร้อมการจอง", async () => {
    const s = await sel(M4, ["D1"], { ADULT: 2 });
    try {
      await setS(tA, uA, oA, { "trips.pay.depositPct": 0 }); const sum = await sumOf(MAIN, s); eq(asArr(sum.schedule).map((x) => [x.kind, x.amountSatang === 0]), [["DEPOSIT", true], ["BALANCE", false]], "ฟิกซ์เจอร์");
      await withPage(url(MAIN, s), async (p) => { const t = await txt(p, "book-schedule"); ok(!t.includes("จ่ายวันนี้") && !t.includes("฿0.00") && t.includes("ส่วนที่เหลือ"), t); eq([String(await p.locator(tid("book-bar-label")).textContent()), money(String(await p.locator(tid("book-bar-amount")).textContent())), await canHold(p)], ["รวมทั้งหมด", [num(sum.totalSatang)], true], "แถบล่าง"); const fee = await txt(p, "book-summary-line-1"); ok(fee.includes("เงินเก็บแทน · รวมอยู่ในยอดรวมแล้ว") && !fee.includes("จ่ายพร้อมการจอง"), fee); });
    } finally { await setS(tA, uA, oA, { "trips.pay.depositPct": 30 }); }
  });
  await st("B-27", "ข้อความร้านมี HTML/สคริปต์ ⇒ ไม่ทำงาน (จอและ HTML ดิบ) · ชื่อทริป/ประเภท/รหัสเคบินยาวที่ 360 และ 390 ไม่ล้น สองภาษา", async () => {
    const X = `</script><img src=x onerror="window.__x=1"><b>B</b>`, v = await mkVes([cb("DELUXE-PREMIUM-101", 1, "D", 3), cb("D2", 1, "D"), cb("S1", 1, "S")]);
    await pool.query(`UPDATE "VesselCabinType" SET name = $1 WHERE id = $2`, [JSON.stringify({ th: `ดีลักซ์พรีเมียมวิวทะเลหน้าต่างบานใหญ่พิเศษ ${X}`, en: "Deluxe Premium Oceanview Extra-Large-Window-Suite" }), v.types.D]);
    const pr = await mkProd(v, { infant: true, title: { th: `ทริป ${X}`, en: `Trip ${X}` } }), d = await mkDep(pr, inDays(175)); await pool.query(`UPDATE "TripProduct" SET body = $1 WHERE id = $2`, [JSON.stringify({ summary: { th: X }, itinerary: { th: X }, includes: { th: X } }), pr.id]);
    for (const w of [360, 390]) for (const lang of ["th", "en"]) await withPage(url(pr, await sel(d, ["DELUXE-PREMIUM-101"], { ADULT: 3 }), lang), async (p) => {
      const r = await p.evaluate(() => { const W = document.documentElement.clientWidth; return [(window as Any).__x ?? null, document.querySelectorAll('img[src="x"]').length, document.documentElement.scrollWidth - W, [...document.querySelectorAll("body *")].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.right > W + 1; }).length]; }); eq(r, [null, 0, 0, 0], `${w} ${lang}`);
    }, { w });
    const h = await raw(path(pr, await sel(d, []))); ok(h.s === 200 && !h.b.includes("<img src=x"), "HTML ดิบ");
  });
  await st("B-28", "วันในอดีต/เดือนนอกช่วง ⇒ เดือนแรกที่มีรอบ (ไม่ค้างในเดือนเก่า/เดือนนี้ที่ว่าง) · ปุ่มเดือนก่อนปิดที่เดือนนี้ ปุ่มถัดไปปิดที่สุดช่วง · วันผิดในเดือนที่มีรอบ ⇒ อยู่เดือนนั้น", async () => {
    const I = await tryImport("@/components/book/book-i18n"), PC = await tryImport("@/lib/platform/trips-public-core"), cur = inDays(0).slice(0, 7), title = (m: string) => String((I.bookMonthTitle as AnyFn)(m, "th")), last = monthOf(`${cur}-01`, num(PC.BOOK_MONTHS_AHEAD));
    // ORACLE-EDIT L1.5 b2 r1 (ผู้คุมอนุมัติ 23 ธ.ค. 2569 · มติ m-2 แทนพฤติกรรมเดิมของ b1): ลิงก์วัน/เดือนเก่าหรือนอกช่วง เมื่อเดือนนี้ไม่มีรอบให้เลือก ⇒ เดือนแรกที่มีรอบ (เดิม: เดือนนี้ที่ว่าง)
    const first = String((await vmOf(MAIN, {})).firstMonth ?? cur); ok(first > cur, `ฟิกซ์เจอร์: เดือนแรก ${first} ต้องหลังเดือนนี้ ${cur}`);
    const nav = async (p: Any) => [await txt(p, "book-month"), (await p.locator(`a${tid("book-month-prev")}`).count()) > 0, (await p.locator(`a${tid("book-month-next")}`).count()) > 0];
    for (const qy of [{ d: "2020-01-01" }, { d: "2099-01-01" }, { m: "2020-01" }, { m: "9999-12" }, { m: "0000-01" }] as Rec[]) await withPage(url(MAIN, qy), async (p) => { eq(await nav(p), [title(first), true, true], fmt(qy)); if (qy.d) ok(await has(p, "book-requested-unavailable"), "บอกว่าวันนั้นไม่มีรอบ"); });
    await withPage(url(MAIN, { m: last }), async (p) => eq(await nav(p), [title(last), true, false], "สุดช่วง"));
    await withPage(url(MAIN, { d: plus(suns[1] ?? "", 1) }), async (p) => eq([await nav(p), await has(p, "book-requested-unavailable"), await has(p, "book-cabin-D1")], [[title(MAIN_M), true, true], true, true], "วันผิดในเดือนที่มีรอบ"));
  });

  // ═══════════════ ภาพ (--shots) ═══════════════
  if (SHOTS && BASE && R1_SHOTS) {
    mkdirSync(SHOTS, { recursive: true }); console.log(`\n── ภาพรอบแก้ r1 → ${SHOTS} ──`);
    const pa = await mkProd(V03, { price: { D: PRICE.D ?? [], S: PRICE.S ?? [] } }), da = await mkDep(pa, inDays(171)), pn = await mkProd(V03, { price: {} }), dnp = await mkDep(pn, inDays(172));
    const shot = async (name: string, u: (l: string) => string) => { for (const lang of ["th", "en"]) await withPage(u(lang), async (p) => { await sleep(250); await p.addStyleTag({ content: "[data-book-bottombar]{position:static!important}" }); await p.screenshot({ path: join(SHOTS, `r1-${name}-${lang}-390.png`), fullPage: true }); }, { w: 390, lang }); console.log(`  📷 r1-${name}`); };
    const tk = await sel(M2, ["D4"], { ADULT: 2 }), a0 = await sel(da, []), n0 = await sel(dnp, []), d1 = await sel(M4, ["D1"], { ADULT: 2 });
    await shot("taken-link", (l) => url(MAIN, tk, l)); await shot("noprice-type", (l) => url(pa, a0, l)); await shot("noprice-all", (l) => url(pn, n0, l)); await shot("passthrough", (l) => url(MAIN, d1, l));
    await shot("month-first", (l) => url(MAIN, { d: "2020-01-01" }, l)); await shot("month-last", (l) => url(MAIN, { m: monthOf(`${inDays(0).slice(0, 7)}-01`, 12) }, l));
    try { await setS(tA, uA, oA, { "trips.pay.depositPct": 0 }); await shot("deposit0", (l) => url(MAIN, d1, l)); } finally { await setS(tA, uA, oA, { "trips.pay.depositPct": 30 }); }
  } else if (SHOTS && BASE) {
    mkdirSync(SHOTS, { recursive: true }); console.log(`\n── ภาพ → ${SHOTS} ──`);
    const D1 = await sel(M2, ["D1"], { ADULT: 2 }), near = await mkDep(MAIN, inDays(25)), five = await mkProd(V03), f2 = await mkDep(five, suns[1] ?? "");
    for (const [i, d] of suns.slice(0, 4).entries()) if (i !== 1) { const x = await mkDep(five, d); if (i === 0) await occupy(x, SPEC03.map((c) => c.code), "SOLD"); else if (i === 2) await occupy(x, ["M1", "S1", "S2", "S3"]); }
    await occupy(f2, ["M1", "D1", "D2", "D4", "S1", "S3"]);
    const exp = await kidDep(); let expUrl = "";
    await withPage(url(KID, await sel(exp, ["D1"], { ADULT: 2 })), async (p) => { await sleep(1300); await Promise.all([p.waitForURL(/\/c\//), p.locator(tid("book-continue")).click()]); expUrl = p.url(); });
    await pool.query(`UPDATE "TripHold" SET "expiresAt" = now() + interval '60 seconds' WHERE "departureId" = $1 AND status = 'ACTIVE'`, [exp.id]);
    const scenes: [string, (l: string) => string][] = [["1-empty", (l) => url(MAIN, s2, l)], ["2-selected", (l) => url(MAIN, D1, l)], ["6-full", () => ""], ["7b-busy", (l) => url(MAIN, { ...D1, e: "SLOT_BUSY", r: "10" }, l)], ["7b-limited", (l) => url(MAIN, { ...D1, e: "HOLD_LIMITED" }, l)], ["7a-expired", (l) => `${expUrl.replace(/([?&])lang=\w+&?/, "$1")}&lang=${l}`]];
    const s3 = await sel(M2, ["D1", "D3"], { ADULT: 4 }), s4 = await sel(M2, ["D1"], { ADULT: 1 }), s5 = { ...(await sel(f2, ["D1"], { ADULT: 2 })), e: "CABIN_TAKEN" }, s6 = await sel(M1, []), s7 = await sel(near, ["D1"], { ADULT: 2 }), s8 = await sel(await kidDep(), ["D1"], { ADULT: 2, INFANT: 1 });
    scenes[2] = ["6-full", (l) => url(MAIN, s6, l)];
    scenes.push(["3-multi", (l) => url(MAIN, s3, l)], ["4-paxshort", (l) => url(MAIN, s4, l)], ["5-taken", (l) => url(five, s5, l)], ["7c-single", (l) => url(MAIN, s7, l)], ["8-infant", (l) => url(KID, s8, l)], ["9-notfound", () => `${BASE}/book/${SA}/l/nope`], ["9-emptymonth", (l) => url(MAIN, { m: monthOf(`${MAIN_M}-01`, 1) }, l)]);
    for (const [name, u] of scenes) for (const lang of ["th", "en"]) for (const w of [390, 1024, 1440]) {
      try { await withPage(u(lang), async (p) => { await sleep(250); await p.addStyleTag({ content: "[data-book-bottombar]{position:static!important}" }); await p.screenshot({ path: join(SHOTS, `${name}-${lang}-${w}.png`), fullPage: true }); }, { w, lang }); } catch (e) { console.log(`  ⚠️ ${name}-${lang}-${w}: ${errMsg(e)}`); }
    }
    console.log(`  📷 ${scenes.length * 6} ภาพ`);
  }

  // ═══════════════ Z ═══════════════
  section("Z", "ปิดท้าย");
  await st("Z-1", "ลบร้านชั่วคราว + ถัง ⇒ ไม่เหลือร้าน/เรือ/รอบ/เตียง/hold/ตะกร้า/ผู้ใช้/ถังของชุด", async () => {
    if (BR) { await BR.close(); BR = null; }
    const tids = [...tenantIds]; await cleanupTenants(tids); await cleanupGlobal(); await cleanupBuckets();
    for (const t of ["Vessel", "VesselBerth", "TripUnit", "TripDeparture", "TripProduct", "TripHold", "TripBooking", "SellBasket"]) eq(await n1(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]), 0, `${t} ค้าง`);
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
if (INFO.length) console.log(`\nข้อมูล:\n${INFO.map((x) => `  · ${x}`).join("\n")}`);
console.log(`\n===== QC TRIPS L1.5 b1 · จอ 03ก หน้าจองเรือของลูกค้า =====\nผ่าน ${by("PASS").length}/${cks.length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, failed: by("FAIL"), skipped: by("SKIP"), groups })}`);
process.exit(exitCode);
