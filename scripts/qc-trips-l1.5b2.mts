// QC — TRIPS L1.5 b2 · หน้ายืนยันทางเรือ + การจองของฉัน (เคบิน/งวด) · ข้อสอบรอบ 0 (เขียนก่อนมีโค้ด · 22 ธ.ค. 2569 · ฐาน session/trips @0070db528) — ผู้สร้างห้ามแก้ (แย้ง = ORACLE-EDIT เฉพาะผู้คุม)
// สัญญา = ledger/trips-briefs/L1.5-current.md · ภาพ ledger/design-trips/03b-liveaboard-confirm.md
// N = ไฟล์/ข้อความ · P = platform (ไม่ต้องมี --base) · B = เซิร์ฟเวอร์จริง + เบราว์เซอร์ (--base) · Z = ปิดท้าย · --shots <dir> = ภาพทุกสถานะ 390/1440 ไทย+อังกฤษ
// 🔴 "ยังไม่สร้าง" (NOTBUILT) = ข้อ st2 จนกว่า BookCheckout.tsx มี data-testid "book-change-cabin" · ก่อนนั้นข้อ st2 ที่ผลบนฐานตรงแล้ว = NOTBUILT + รายชื่อ PREPASS · ข้อ st = จริงตั้งแต่ฐาน ต้องเขียวเสมอ
// 🔴 ฟิกซ์เจอร์ล้ม (FixFail) = FAIL แม้ยังไม่สร้าง · ร้านชั่วคราว slug `trips-l15b2-*` สร้างเองลบเองใน finally + กวาดค้างตอนเริ่ม · ไม่ยิงเครือข่ายออก (นอกจาก --base 127.0.0.1)
// ค่าที่คาดบนจอ = ผลของบริการ/platform ที่เรียกในกระบวนการนี้ด้วยพารามิเตอร์เดียวกัน (ชุดนี้ไม่คำนวณเงินเอง)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.5b2.mts [--base http://127.0.0.1:3241] [--shots <dir>] [--ids B-1,B-3]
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

const LABEL = "qc-trips-l1.5b2";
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
const IDP = "zzqcb2";
const rid = (p: string) => `${IDP}${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-l15b2-";
const EMAIL_PREFIX = "trips-l15b2-";
const PREPASS: string[] = [];
let BUILT = false;
const record = (id: string, name: string, res: Res, why: string) => { cks.push({ id, res, why }); console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ "} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`); };
const runCk = async (id: string, name: string, fn: () => unknown | Promise<unknown>, later: boolean) => {
  if (ONLY.length && !ONLY.includes(id)) return;
  try {
    await fn();
    if (later && !BUILT) { PREPASS.push(id); record(id, name, "NOTBUILT", "ผลบนฐานตรงกับที่คาดแล้ว — นับเมื่อมีปุ่มเปลี่ยนเคบินในหน้ายืนยัน"); return; }
    record(id, name, "PASS", "");
  } catch (e) {
    const why = e instanceof AssertFail || e instanceof SkipErr || e instanceof FixFail ? e.message : `throw: ${errMsg(e)}`;
    record(id, name, e instanceof SkipErr ? "SKIP" : later && !BUILT && !(e instanceof FixFail) ? "NOTBUILT" : "FAIL", why);
  }
};
/** จริงตั้งแต่ฐาน */
const st = (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, false);
/** ของใหม่รอบ b2 */
const st2 = (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, true);
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const tryImport = async (spec: string): Promise<Rec> => R(await import(spec));
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");
/** สร้างแล้ว = ปุ่มเปลี่ยนเคบินอยู่ในหน้ายืนยัน */
BUILT = read("src/components/book/BookCheckout.tsx").includes("book-change-cabin");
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
  for (const t of [tA, tB]) await insertRow(pool, "PaymentProfile", { id: rid("pp"), tenantId: t, promptpayId: "0812345678", displayName: "QC receiver L15b2", updatedAt: now() });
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
  const pay = async (d: Dep, amount: number) => okR(await call(TR, "recordTripPayment", STAFF(d.p.t), { bookingId: String((await bookingOf(d)).id), amountSatang: amount, tender: "PROMPTPAY", idempotencyKey: `b2pay_${hex(6)}` }), "รับเงิน");
  const bedsOf = async (d: Dep, code: string) => (await q<Rec>(`SELECT u.status FROM "TripUnit" u WHERE u."departureId" = $1 AND u."cabinId" = $2 ORDER BY u."sortKey"`, [d.id, await cabId(d, code)])).map((x) => String(x.status));
  const liveHolds = async (d: Dep) => q<Rec>(`SELECT id, "qtyPublic", "expiresAt" FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [d.id]);
  /** งวดที่ต้องจ่ายตอนนี้ตามใบเสนอ (dueLocal null · ยอด > 0) */
  const dueNow = (s: Rec) => asArr(s.schedule).find((x) => x.dueLocal === null && num(x.amountSatang) > 0) ?? null;
  const tidy = async (t: string, u: string, o: string, kv: Rec, back: Rec, f: () => Promise<void>) => { try { await setS(t, u, o, kv); await f(); } finally { await setS(t, u, o, back); } };
  /** ใบเสนอของ D3 (ประเภท/ราคาเดียวกับ D1 ที่ลูกค้าถืออยู่ — ห้องที่ถือเองเสนอซ้ำไม่ได้) */
  const likeD3 = async (d: Dep, pax: Record<string, number> = { ADULT: 2 }) => sumOf(d.p, await sel(d, ["D3"], pax));
  /** ร้านเผยแพร่ผังเวอร์ชันใหม่ที่เตียงเดิมครบ แล้วรอบถูกย้ายไปผังใหม่ (REPOINT ของ deckplan.ts): เตียง/hold เดิม แต่ id เคบินใหม่ ⇒ ref ที่ลูกค้าถืออยู่ชี้ไม่เจอ */
  const repoint = async (d: Dep) => {
    const c = await pool.connect();
    try {
      await c.query("BEGIN"); const old = d.p.v.ver, ver = rid("ver"), ids = new Map<string, string>(), rows = async (t: string) => (await c.query<Rec>(`SELECT * FROM "${t}" WHERE "versionId" = $1`, [old])).rows;
      const v0 = (await c.query<Rec>(`SELECT * FROM "VesselDeckPlanVersion" WHERE id = $1`, [old])).rows[0] ?? {};
      await insertRow(c, "VesselDeckPlanVersion", { id: ver, tenantId: v0.tenantId, unitId: v0.unitId, vesselId: v0.vesselId, version: num(v0.version) + 1, status: "DRAFT", updatedAt: now() });
      for (const [t, link] of [["VesselDeck", {}], ["VesselCabin", { deckId: 1 }], ["VesselBerth", { cabinId: 1 }]] as [string, Rec][]) for (const r of await rows(t)) { const id = rid("n"); ids.set(String(r.id), id); await insertRow(c, t, { ...r, id, versionId: ver, ...Object.fromEntries(Object.keys(link).map((k) => [k, ids.get(String(r[k]))])) }); }
      await c.query(pubSql(ver, "2026-06-01"));
      for (const u of (await c.query<Rec>(`SELECT id, "berthId", "cabinId" FROM "TripUnit" WHERE "departureId" = $1`, [d.id])).rows) await c.query(`UPDATE "TripUnit" SET "berthId" = $2, "cabinId" = $3 WHERE id = $1`, [u.id, ids.get(String(u.berthId)), ids.get(String(u.cabinId))]);
      await c.query(`UPDATE "TripDeparture" SET "deckPlanVersionId" = $2 WHERE id = $1`, [d.id, ver]); await c.query("COMMIT");
    } catch (e) { await c.query("ROLLBACK").catch(() => undefined); throw new FixFail(`ย้ายผัง: ${errMsg(e)}`); } finally { c.release(); }
  };
  const ownVessel = async () => mkProd(await mkVes([cb("Q1", 1, "D"), cb("Q2", 1, "D")]));
  const lapse = async (d: Dep) => { await pool.query(`UPDATE "TripHold" SET "expiresAt" = now() - interval '1 minute' WHERE "departureId" = $1 AND status = 'ACTIVE'`, [d.id]); await call(TR, "runExpireHolds", new Date(), { tenantIds: [d.p.t] }); };
  const mkTour = async (): Promise<{ slug: string; dep: string; date: string }> => {
    const id = rid("prd"), opt = rid("opt"), adult = rid("pt"), slug = `tour-${hex(5)}`, dep = rid("dep"), date = inDays(100), w = { tenantId: tA, unitId: uA, productId: id };
    await insertRow(pool, "TripProduct", { id, tenantId: tA, unitId: uA, slug, productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: "ทัวร์ทดสอบ b2", en: "QC tour b2" }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, vesselId: null, publishedAt: now(), updatedAt: now() });
    await insertRow(pool, "TripOption", { id: opt, ...w, name: JSON.stringify({ th: "รอบเช้า", en: "Morning" }), durationMin: 480, nights: 0, sortOrder: 1, active: true, updatedAt: now() });
    await insertRow(pool, "TripPaxType", { id: adult, ...w, code: "ADULT", label: JSON.stringify({ th: "ผู้ใหญ่", en: "Adult" }), countsCapacity: true, active: true, sortOrder: 0, updatedAt: now() });
    await insertRow(pool, "TripPrice", { id: rid("pr"), ...w, optionId: null, paxTypeId: adult, cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: 150_000, weekdayMask: null, priority: 0, updatedAt: now() });
    const startsAt = new Date(`${date}T01:00:00Z`); await insertRow(pool, "TripDeparture", { id: dep, ...w, optionId: opt, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 8 * 60 * MIN), status: "OPEN", capacity: 10, cutoffAt: startsAt, updatedAt: now() });
    return { slug, dep, date };
  };
  const B0 = "0070db528"; // ฐานของรอบ (ก่อน b2)
  const baseJson = (lang: string) => R(JSON.parse(execFileSync("git", ["-C", ROOT, "show", `${B0}:src/messages/${lang}/book.json`], { encoding: "utf8" })));
  const flat = (o: Rec, p = ""): [string, string][] => Object.entries(o).flatMap(([k, v]) => (asRec(v) ? flat(R(v), `${p}${k}.`) : [[`${p}${k}`, String(v)] as [string, string]]));

  // ═══════════════ N ═══════════════
  section("N", "ไฟล์/ข้อความ");
  await st("N-1", "จอไม่คิดเลขเงิน: หน้ายืนยัน/หน้าการจอง/ชิ้นส่วนร่วม ไม่มี + − × ÷ หรือ reduce กับช่อง …Satang · ไม่ import ชั้นฐาน · ตัวควบคุมบวกจับได้", () => {
    const bad = (s: string) => [...strip(s).matchAll(/Satang\b[\s)!]*(?:\?\?\s*0\s*\)?\s*)?[-+*%](?!\w*-)|Satang\s*\/\s*\w|[-+*%/]\s*[\w.$()?!]*Satang\b|\.reduce\(/g)].map((m) => m[0]);
    for (const f of ["src/components/book/BookCheckout.tsx", "src/components/book/BookReservation.tsx", "src/components/book/BookFlowParts.tsx", "src/app/book/[shop]/c/[basket]/page.tsx", "src/app/book/[shop]/my/[token]/page.tsx"]) { eq(bad(read(f)), [], f); ok(!/@\/lib\/(modules|core)|prisma/.test(strip(read(f))), `${f} import ชั้นฐาน`); }
    eq(["d.amountSatang - d.paidSatang", "a + x.totalSatang", "xs.reduce((n) => n)", "x.totalSatang / 2"].map((s) => bad(s).length > 0), [true, true, true, true], "ตัวควบคุมบวก");
  });
  await st("N-2", "ข้อความเดิมทุกคีย์ (ทัวร์ + la.* ของ b1) ไม่ถูกแก้/ลบ เทียบฐานของรอบ สองภาษา · ชุดคีย์สองภาษาเท่ากัน · อังกฤษไม่มีอักษรไทย (ยกเว้นปุ่มภาษา)", () => {
    const all = ["th", "en"].map((l) => { const cur = new Map(flat(R(JSON.parse(read(`src/messages/${l}/book.json`)))));  eq(flat(baseJson(l)).filter(([k, v]) => cur.get(k) !== v && k !== "la.roundsHint").map(([k]) => k), [], `${l} คีย์เดิม`); /* ORACLE-EDIT L1.5 a1c r1 (ผู้คุมอนุมัติ 23 ธ.ค.): มติ hm-9 สั่งแก้ la.roundsHint คีย์เดียว */ return cur; });
    eq([...(all[0]?.keys() ?? [])].sort(), [...(all[1]?.keys() ?? [])].sort(), "คีย์สองภาษา"); eq([...(all[1] ?? [])].filter(([k, v]) => k !== "shell.langTh" && /[ก-๛]/.test(v)).map(([k]) => k), [], "ไทยในอังกฤษ");
  });
  await st2("N-3", "ข้อความใหม่ของทางเรือ: มี \"กำหนดจ่ายเปลี่ยน\" · ไม่สัญญาสิ่งที่ระบบไม่มี (ไนตร็อกซ์ · ตามใช้จริง · เปลี่ยนชื่อฟรี · เตือนล่วงหน้า · ห้อง/เคบินหลุดเมื่อเลยกำหนด) · ไม่ใช้คำว่า \"ที่นั่ง\"", () => {
    const old = new Set(flat(baseJson("th")).map(([k]) => k)), fresh = flat(R(JSON.parse(read("src/messages/th/book.json")))).filter(([k]) => !old.has(k)), en = new Map(flat(R(JSON.parse(read("src/messages/en/book.json")))));
    ok(fresh.some(([, v]) => v.includes("กำหนดจ่ายเปลี่ยน")), "ไม่มีข้อความกำหนดจ่ายเปลี่ยน"); ok(fresh.some(([, v]) => v.includes("เปลี่ยนเคบิน/จำนวนคน")), "ไม่มีข้อความปุ่มเปลี่ยนเคบิน");
    eq(fresh.filter(([k, v]) => /ไนตร็อกซ์|ตามใช้จริง|เปลี่ยนชื่อ|เตือนล่วงหน้า|เตือน.*วัน|ที่นั่ง|หลุดทันที|ปล่อยห้อง/.test(v) || /nitrox|as used|name change|reminder|\bseats?\b/i.test(String(en.get(k)))).map(([k]) => k), [], "ข้อความต้องห้าม");
  });

  // ═══════════════ P ═══════════════
  section("P", "platform (ไม่ต้องมี --base)");
  await st("P-1", "ปล่อยที่ถือ (ทางของปุ่มเปลี่ยนเคบิน): เตียงกลับ FREE · คืนการเลือกเดิมครบ (kind c n.*) ไม่มี a · ปล่อยซ้ำได้ผลเดิม · ถือเคบินอื่นต่อ ⇒ hold ACTIVE เดียว · ร้านอื่น/sel ปลอม ⇒ NOT_FOUND ไม่แตะ hold", async () => {
    const d = await kidDep(), h = await pHold(d, ["D1"], { ADULT: 1, GUEST: 1 }); eq(await bedsOf(d, "D1"), ["HELD", "HELD"], "ถือ");
    eq([await pRelease(h, { shop: SB }), await pRelease(h, { sel64: `${h.sel64.slice(0, -1)}${h.sel64.endsWith("A") ? "B" : "A"}` })].map((r) => [r.ok, r.code]), [[false, "NOT_FOUND"], [false, "NOT_FOUND"]], "ปลอม"); eq(await bedsOf(d, "D1"), ["HELD", "HELD"], "ยังถือ");
    const r = okR(await pRelease(h), "ปล่อย"), b = R(r.back), qy = R(b.query); eq([b.kind, b.productSlug, qy.c, qy["n.ADULT"], qy["n.GUEST"], "a" in qy], ["liveaboard", d.p.slug, h.sel.c, "1", "1", false], "การเลือกเดิม"); eq(await bedsOf(d, "D1"), ["FREE", "FREE"], "FREE");
    okR(await pRelease(h), "ปล่อยซ้ำ"); await pHold(d, ["D3"], { ADULT: 2 }); eq([(await liveHolds(d)).length, await bedsOf(d, "D1"), await bedsOf(d, "D3")], [1, ["FREE", "FREE"], ["HELD", "HELD"]], "hold เดียว");
  });
  await st("P-2", "กดเปลี่ยนเคบินจากแท็บเก่าหลังยืนยันแล้ว ⇒ DONE + token เดิม · การจอง/hold/เตียงไม่ถูกแตะ", async () => {
    const d = await kidDep(), { h, token } = await booked(d, ["D1"], { ADULT: 2 }), r = await pRelease(h); eq([r.ok, r.code, r.token], [false, "DONE", token], "DONE"); eq([(await bookingOf(d)).status, (await liveHolds(d)).length, await bedsOf(d, "D1")], ["HOLD", 1, ["HELD", "HELD"]], "ไม่แตะ");
  });
  await st2("P-3", "วันสุดท้ายของทริป: VM หน้ายืนยัน + หน้าการจองทางเรือมี endDate = วันของ endsAt (เวลาร้าน) · ทางทัวร์ไม่มีคีย์", async () => {
    const d = await kidDep(), h = await pHold(d, ["D1"], { ADULT: 2 }), vm = R(okR(await pCheck(h), "หน้ายืนยัน").vm); eq([vm.date, vm.endDate], [d.date, plus(d.date, 4)], "หน้ายืนยัน");
    const c = okR(await pConfirm(h), "ยืนยัน"), rv = await pRes(d, String(c.token)); eq([rv.date, rv.endDate], [d.date, plus(d.date, 4)], "หน้าการจอง");
  });
  await st2("P-4", "ข้ามเที่ยงคืนเข้าวันครบ: ยอดเท่าเดิม แต่งวดยุบเป็นงวดเดียว ⇒ PRICE_CHANGED reason DUE + schedule ใหม่จากบริการ + rehold · ร้านเปลี่ยนวันครบ ⇒ DUE เช่นกัน", async () => {
    const d = await mkDep(KID, inDays(61)), h = await pHold(d, ["D1"], { ADULT: 2 }), at = new Date(Date.now() + DAY); await pool.query(`UPDATE "TripHold" SET "expiresAt" = $2 WHERE "departureId" = $1 AND status = 'ACTIVE'`, [d.id, new Date(at.getTime() + 30 * MIN)]);
    const r = await pCheck(h, at); eq([r.ok, r.code, r.heldTotalSatang === r.totalSatang, r.totalSatang, R(r.rehold).kind], [false, "PRICE_CHANGED", true, h.total, "liveaboard"], "ยอดเท่าเดิม"); eq([r.reason, r.schedule], ["DUE", [{ kind: "BALANCE", amountSatang: h.total, dueLocal: null }]], "งวดใหม่");
    const d2 = await kidDep(), h2 = await pHold(d2, ["D1"], { ADULT: 2 });
    await tidy(tA, uA, oA, { "trips.pay.balanceDueDaysBefore": 50 }, { "trips.pay.balanceDueDaysBefore": 60 }, async () => { const x = await pCheck(h2); eq([x.code, x.reason, x.totalSatang === x.heldTotalSatang, x.schedule], ["PRICE_CHANGED", "DUE", true, (await likeD3(d2)).schedule], "ร้านเปลี่ยนวันครบ"); });
    okR(await pCheck(h2), "ตั้งค่ากลับ ⇒ ใช้ต่อได้");
  });
  await st("P-5", "ไม่ใช่เรื่องกำหนดจ่าย ⇒ ไม่อ้าง DUE: ร้านเปลี่ยนตารางยกเลิกอย่างเดียว (ยอด/งวดเท่าเดิม) และร้านขึ้นราคา (ยอดเปลี่ยน)", async () => {
    const p1 = await mkProd(V03), d = await mkDep(p1, inDays(150)), h = await pHold(d, ["D1"], { ADULT: 2 }), LAD = [{ fromDaysBefore: 30, refundPct: 100 }, { fromDaysBefore: 15, refundPct: 50 }, { fromDaysBefore: 0, refundPct: 0 }];
    await tidy(tA, uA, oA, { "trips.cancel.ladder": [{ fromDaysBefore: 45, refundPct: 100 }, ...LAD.slice(1)] }, { "trips.cancel.ladder": LAD }, async () => { const r = await pCheck(h); eq([r.code, r.heldTotalSatang === r.totalSatang], ["PRICE_CHANGED", true], "ตารางยกเลิก"); ok(r.reason !== "DUE", "อ้าง DUE ผิด"); });
    await pool.query(`UPDATE "TripPrice" SET "amountMinor" = "amountMinor" + 100000 WHERE "productId" = $1`, [p1.id]); const r = await pCheck(h); eq([r.code, num(r.totalSatang) > num(r.heldTotalSatang)], ["PRICE_CHANGED", true], "ขึ้นราคา"); ok(r.reason !== "DUE", "ยอดเปลี่ยนต้องเป็นราคาเปลี่ยน");
  });
  await st("P-6", "ร้านย้ายรอบไปผังเวอร์ชันใหม่หลังลูกค้าถือ (id เคบินใหม่): หน้ายืนยัน/ยืนยันไม่ผ่าน ไม่เกิดการจอง · คืน rehold ทางเรือ (มีทางไปต่อ) · ปล่อยได้ ⇒ ไม่เหลือ hold", async () => {
    const d = await mkDep(await ownVessel(), inDays(152)), h = await pHold(d, ["Q1"], { ADULT: 2 }); await repoint(d);
    const r = await pCheck(h); eq([r.ok, r.code, R(r.rehold).kind], [false, "UNAVAILABLE", "liveaboard"], "หน้ายืนยัน"); const c = await pConfirm(h); eq([c.ok, (await bookingOf(d)).id], [false, undefined], "ยืนยัน"); okR(await pRelease(h), "ปล่อย"); eq((await liveHolds(d)).length, 0, "hold");
  });
  await st("P-7", "มัดจำ 0% (ความจริงที่จอต้องพูดตาม): ยืนยันแล้วการจอง CONFIRMED ทันที ไม่มี QR/ไม่มีเวลาโอน · เตียง SOLD · ส่วนที่เหลือค้างตามวันครบของใบเสนอ", async () => {
    const d = await kidDep(); let token = "", sum: Rec = {};
    await tidy(tA, uA, oA, { "trips.pay.depositPct": 0 }, { "trips.pay.depositPct": 30 }, async () => { const b = await booked(d, ["D1"], { ADULT: 2 }); token = b.token; sum = b.h.sum; });
    const vm = await pRes(d, token), bal = asArr(sum.schedule).find((x) => x.kind === "BALANCE") ?? {}; eq([vm.state, vm.pay, vm.payByLocal, (await bookingOf(d)).status, await bedsOf(d, "D1")], ["VOUCHER", null, null, "CONFIRMED", ["SOLD", "SOLD"]], "สภาพ"); eq(asArr(vm.dues).filter((x) => num(x.amountSatang) > 0).map((x) => [x.kind, x.amountSatang, x.state, x.dueLocal]), [["BALANCE", bal.amountSatang, "OPEN", bal.dueLocal]], "งวด");
  });
  await st2("P-8", "การจองเรือหมดเวลา: ที่ว่างของรอบเดิมนับเคบิน (ไม่ใช่เตียง) ตรงกับการ์ดรอบ · ไม่เหลือเคบินว่าง (เหลือแต่ห้องที่ร้านปิดบางเตียง) ⇒ FULL ไม่มีลิงก์ถือใหม่", async () => {
    const d = await kidDep(), { token } = await booked(d, ["D1"], { ADULT: 2 }); await lapse(d);
    const ex = R((await pRes(d, token)).expired), free = asArr((await vmOf(KID, await sel(d, []))).cabins).filter((c) => c.state === "FREE").length; ok(String(R(ex.rehold).href).includes("/l/"), "ลิงก์"); eq([R(ex.now).state, R(ex.now).left], ["OPEN", free], "เคบินว่าง");
    const pr = await mkProd(await mkVes([cb("Q1", 1, "D"), cb("Q2", 1, "D", 3, true)])), e = await mkDep(pr, inDays(154)), b = await booked(e, ["Q1"], { ADULT: 2 }); await lapse(e); await occupy(e, ["Q1"], "SOLD");
    const y = R((await pRes(e, b.token)).expired); eq([R(y.now).state, y.rehold], ["FULL", null], "ไม่มีเคบินว่าง");
  });

  await st("P-9", "งวดของหน้าการจองตามเงินจริง: จ่ายมัดจำ ⇒ PAID/OPEN วอเชอร์ · จ่ายบางส่วน ⇒ PARTLY_PAID + ยอดที่จ่าย · เลยกำหนด ⇒ OVERDUE เตียงยัง SOLD · จ่ายครบ ⇒ PAID ทั้งหมด · reminderDays ว่าง (ลูกค้าเว็บยังไม่มีทางรับข้อความ)", async () => {
    const d = await kidDep(), { token } = await booked(d, ["D1"], { ADULT: 2 }), dues = asArr((await pRes(d, token)).dues), dep = num(dues[0]?.amountSatang), bal = num(dues[1]?.amountSatang);
    const see = async () => { const v = await pRes(d, token); return [v.state, asArr(v.dues).map((x) => [x.state, x.paidSatang]), v.reminderDays]; }, late = async (to: string) => pool.query(`UPDATE "TripPaymentDue" SET status = $2 WHERE "bookingId" = $1 AND kind = 'BALANCE'`, [(await bookingOf(d)).id, to]);
    eq(await see(), ["PAY", [["OPEN", 0], ["OPEN", 0]], []], "ก่อนจ่าย"); await pay(d, dep); eq(await see(), ["VOUCHER", [["PAID", dep], ["OPEN", 0]], []], "มัดจำ"); await pay(d, 100_000); eq(await see(), ["VOUCHER", [["PAID", dep], ["PARTLY_PAID", 100_000]], []], "บางส่วน");
    await late("OVERDUE"); eq([(await see())[1], await bedsOf(d, "D1")], [[["PAID", dep], ["OVERDUE", 100_000]], ["SOLD", "SOLD"]], "เลยกำหนด"); await late("PARTLY_PAID"); await pay(d, bal - 100_000); eq(await see(), ["VOUCHER", [["PAID", dep], ["PAID", bal]], []], "ครบ");
  });
  await st("P-10", "กดยืนยัน ∥ กดเปลี่ยนเคบิน (สองแท็บพร้อมกัน 6 รอบ): ผลอย่างใดอย่างหนึ่งเท่านั้น — มีการจองที่เตียงยัง HELD หรือไม่มีการจองและเตียง FREE · ไม่มีการจองที่ไม่มีเตียง · ไม่มีข้อผิดดิบ", async () => {
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) { const d = await kidDep(), h = await pHold(d, ["D1"], { ADULT: 2 }), late = async (f: () => Promise<Rec>, ms: number) => { await sleep(ms); return f(); }, [c, r] = await Promise.all([late(() => pConfirm(h), 0), late(() => pRelease(h), [0, 150, 300, 500, 800, 1200][i] ?? 0)]), b = await bookingOf(d), beds = await bedsOf(d, "D1"); seen.push(`${c.ok ? "ยืนยัน" : String(c.code)}/${r.ok ? "ปล่อย" : String(r.code)}/${String(b.status ?? "-")}/${String(beds[0])}`); eq([c.ok === true, beds, (await liveHolds(d)).length], b.id ? [true, ["HELD", "HELD"], 1] : [false, ["FREE", "FREE"], 0], `รอบ ${i} ${seen[i]}`); }
    INFO.push(`P-10: ${seen.join(" · ")}`);
  });

  // ═══════════════ r1 (มติผู้คุม 23 ธ.ค. · ยกจาก probe ของผู้ตรวจ R2 R3 R4 R7 R8 + m-2 m-3 m-4 m-6) ═══════════════
  const R1P = await mkProd(V03); let rn = 0;
  /** รอบของสินค้า r1 เอง (ไม่กินลำดับวันของ kidDep) */
  const r1Dep = async (p: Prod = R1P) => mkDep(p, plus(inDays(130), rn++));
  /** ตัวนับของรอบ = สภาพเตียงจริง · HELD ต้องมี hold ACTIVE */
  const inv = async (d: Dep): Promise<string[]> => {
    const x = (await q<Rec>(`SELECT held, sold FROM "TripDeparture" WHERE id = $1`, [d.id]))[0] ?? {}, us = await q<Rec>(`SELECT u.status, u."holdId", h.status AS hs FROM "TripUnit" u LEFT JOIN "TripHold" h ON h.id = u."holdId" WHERE u."departureId" = $1`, [d.id]), n = (st0: string) => us.filter((u) => u.status === st0).length, bad: string[] = [];
    if (n("SOLD") !== num(x.sold)) bad.push(`SOLD ${n("SOLD")}≠${x.sold}`); if (n("HELD") !== num(x.held)) bad.push(`HELD ${n("HELD")}≠${x.held}`); if (us.some((u) => u.status === "HELD" && u.hs !== "ACTIVE")) bad.push("HELD ไม่มี hold ACTIVE"); return bad;
  };
  await st("P-11", "sel ปลอม (R2): แก้ g · ลบ g · แก้ t · ใช้ sel ของตะกร้าอื่น ⇒ NOT_FOUND ทั้งหน้ายืนยัน/ยืนยัน/ปล่อย · hold ไม่ถูกแตะ · ของจริงยังใช้ได้", async () => {
    const d = await r1Dep(), h = await pHold(d, ["D1"], { ADULT: 2 }), h2 = await pHold(d, ["D3"], { ADULT: 2 }), [v, part, mac] = h.sel64.split("."), j = R(JSON.parse(Buffer.from(String(part), "base64url").toString())); ok(/^[0-9a-f]{12}$/.test(String(j.g)), `ไม่มี g ใน sel ${fmt(j)}`);
    const mk = (x: Rec) => `${v}.${Buffer.from(JSON.stringify(x)).toString("base64url")}.${mac}`, res: unknown[] = [];
    for (const f of [mk({ ...j, g: "000000000000" }), mk(Object.fromEntries(Object.entries(j).filter(([k]) => k !== "g"))), mk({ ...j, t: 100 }), h2.sel64]) { const a = await pCheck({ ...h, sel64: f }), b = await pConfirm({ ...h, sel64: f }), c = await pRelease(h, { sel64: f }); res.push([a.code, b.code, c.code]); }
    eq(res, Array(4).fill(["NOT_FOUND", "NOT_FOUND", "NOT_FOUND"]), "ปลอม"); okR(await pCheck(h), "ของจริง"); eq([(await liveHolds(d)).length, await inv(d)], [2, []], "hold");
  });
  await st("P-12", "เที่ยงคืนตามเวลาร้าน (R3 · กรุงเทพ +7 · ปาเลา +9 · ฮาวาย −10): 23:58 ก่อนวันครบใช้ได้ · 00:01 ⇒ DUE งวดเดียว · ยืนยันจากหน้าเก่า ⇒ ไม่เกิดการจอง · ถือใหม่ตอนนั้นใช้ต่อได้ (ไม่วน) · endDate ตามเวลาร้าน", async () => {
    const setTz = (tz: string) => pool.query(`UPDATE "BusinessUnit" SET settings = $2 WHERE id = $1`, [uA, JSON.stringify({ timezone: tz })]);
    for (const [tz, off] of [["Asia/Bangkok", 7], ["Pacific/Palau", 9], ["Pacific/Honolulu", -10]] as [string, number][]) try {
      await setTz(tz); const KZ = await mkProd(V03), dueD = plus(new Date(Date.now() + off * 60 * MIN).toISOString().slice(0, 10), 2), d = await mkDep(KZ, plus(dueD, 60)), h = await pHold(d, ["D1"], { ADULT: 2 }), mid = Date.parse(`${dueD}T00:00:00Z`) - off * 60 * MIN, at = new Date(mid + MIN);
      await pool.query(`UPDATE "TripHold" SET "expiresAt" = $2 WHERE "departureId" = $1 AND status = 'ACTIVE'`, [d.id, new Date(mid + 60 * MIN)]);
      const x = await pCheck(h, new Date(mid - 2 * MIN)), y = await pCheck(h, at); eq([x.ok, y.code, y.reason, asArr(y.schedule).length], [true, "PRICE_CHANGED", "DUE", 1], tz);
      const c = await call(BOOK, "confirmBookHold", { shop: SA, basketToken: h.basketToken, sel: h.sel64, form: { name: "ผู้จอง ทดสอบ", phone: "0891234567", email: "", accept: "on", nonce: nonceFor(tA, "confirm", at), seen: String(h.total) }, clientKey: pck() }, { now: at }); eq([c.ok, c.code, (await bookingOf(d)).id], [false, "PRICE_CHANGED", undefined], `${tz} ยืนยันหน้าเก่า`);
      okR(await pRelease(h), "ปล่อย"); const n = okR(await call(BOOK, "startBookHold", { shop: SA, productSlug: KZ.slug, kind: "liveaboard", form: { ...h.sel, nonce: nonceFor(tA, "hold", at), seen: String(h.total) }, acceptLanguage: "th", clientKey: pck() }, { now: at }), "ถือใหม่");
      const z = okR(await call(BOOK, "loadBookCheckout", { shop: SA, basketToken: n.basketToken, sel: n.sel, lang: "th", acceptLanguage: "th", clientKey: pck() }, { now: new Date(at.getTime() + 2 * MIN) }), `${tz} วน`); eq(R(z.vm).endDate, new Date(Date.parse(`${d.date}T01:00:00Z`) + 4 * DAY + 8 * 60 * MIN + off * 60 * MIN).toISOString().slice(0, 10), `${tz} endDate`);
    } finally { await setTz("Asia/Bangkok"); }
  });
  await st("P-13", "ลูกค้าปล่อยเคบินเอง ⇒ HOLD_EXPIRED reason RELEASED · หมดเวลาจริง ⇒ ไม่มีเหตุนี้ · ทั้งสองมี rehold (m-6)", async () => {
    const d = await r1Dep(), h = await pHold(d, ["D1"], { ADULT: 2 }); okR(await pRelease(h), "ปล่อย"); const a = await pCheck(h), e = await r1Dep(), k = await pHold(e, ["D1"], { ADULT: 2 }); await lapse(e); const b = await pCheck(k);
    eq([a.code, a.reason, R(a.rehold).kind, b.code, b.reason, R(b.rehold).kind], ["HOLD_EXPIRED", "RELEASED", "liveaboard", "HOLD_EXPIRED", undefined, "liveaboard"], "เหตุ");
  });
  await st("P-14", "firstMonth ข้ามรอบที่ขาย WEB ไม่ได้ (m-3): หยุดขาย WEB/ทุกช่องทาง · เลยเวลาปิดรับทุกช่องทาง ⇒ ไปเดือนหลัง · ไม่มีเวลาปิดรับ/หยุดขายเฉพาะช่องทางอื่น/หมดช่วงหยุดแล้ว ⇒ เดือนแรกตามเดิม · ไม่เหลือเลย ⇒ ไม่มีคีย์", async () => {
    const VS = await mkVes([cb("Q1", 1, "D"), cb("Q2", 1, "D")]), near = inDays(70), far = inDays(140);
    const first = async (set: string, val: unknown, later = true) => { const c = await mkProd(VS), x = await mkDep(c, near); if (later) await mkDep(c, far); await pool.query(`UPDATE "TripDeparture" SET ${set} = $2 WHERE id = $1`, [x.id, val]); return (await vmOf(c, {})).firstMonth; }, J = (v: Rec) => JSON.stringify(v), N = near.slice(0, 7), F = far.slice(0, 7);
    eq([await first(`"stopSell"`, J({ channels: ["WEB"], reason: "qc" })), await first(`"stopSell"`, J({ channels: [], reason: "qc" })), await first(`"cutoffAt"`, new Date(Date.now() - DAY)), await first(`"cutoffAt"`, null), await first(`"stopSell"`, J({ channels: ["COUNTER"], reason: "qc" })), await first(`"stopSell"`, J({ channels: ["WEB"], reason: "qc", until: new Date(Date.now() - DAY).toISOString() })), await first(`"stopSell"`, J({ channels: ["WEB"], reason: "qc" }), false)], [F, F, F, N, N, N, undefined], "เดือน");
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
  const cUrl = (h: Held, lang?: string) => `${BASE}/book/${shopOf(h.d.p)}/c/${h.basketToken}?sel=${encodeURIComponent(h.sel64)}${lang ? `&lang=${lang}` : ""}`;
  const mUrl = (d: Dep, token: string, lang?: string) => `${BASE}/book/${shopOf(d.p)}/my/${token}${lang ? `?lang=${lang}` : ""}`;
  const tid = (k: string) => `[data-testid="${k}"]`;
  const txt = async (p: Any, k: string) => String(await p.locator(tid(k)).first().innerText({ timeout: 8000 })).replace(/\s+/g, " ").trim();
  const has = async (p: Any, k: string) => (await p.locator(tid(k)).count()) > 0;
  const body = async (p: Any) => String(await p.locator("main").innerText()).replace(/\s+/g, " ");
  const money = (s: string) => [...s.matchAll(/(?:฿|THB )([\d,]+\.\d{2})/g)].map((m) => Math.round(Number(String(m[1]).replace(/,/g, "")) * 100));
  const go = async (p: Any, l: Any) => { await Promise.all([p.waitForNavigation({ waitUntil: "load" }), l.click()]); };
  /** กดปุ่มฟอร์มแล้วรอ URL ใหม่ (มี JS = นำทางนุ่ม · ไม่มี JS = โหลดเอกสาร) */
  const press = async (p: Any, k: string, to: RegExp, js = true) => { if (js) await Promise.all([p.waitForURL(to), p.locator(tid(k)).first().click()]); else await go(p, p.locator(tid(k)).first()); ok(to.test(p.url()), `ไปผิดหน้า ${p.url()}`); await p.waitForLoadState("load"); };
  const hold = async (p: Any, js = true) => { await sleep(1300); await press(p, "book-continue", /\/c\/[A-Za-z0-9_-]{43}\?/, js); await p.waitForSelector(tid("book-booker-name")); };
  const fill = async (p: Any) => { await p.locator(tid("book-booker-name")).fill("ผู้จอง ทดสอบ"); await p.locator(tid("book-booker-phone")).fill(`08${String(10_000_000 + Number.parseInt(hex(3), 16)).slice(-8)}`); await p.locator(tid("book-accept")).check(); };
  const confirm = async (p: Any, js = true) => { await fill(p); await sleep(1300); await press(p, "book-pay-submit", /\/my\/[A-Za-z0-9_-]{43}/, js); await p.waitForSelector(tid("book-res")); };
  const tokenIn = (p: Any) => String(/\/my\/([A-Za-z0-9_-]{43})/.exec(p.url())?.[1] ?? "");
  const raw = (path: string, h: Record<string, string> = {}): Promise<{ s: number; b: string }> => new Promise((res, rej) => { const u = new URL(BASE); const r = httpRequest({ host: u.hostname, port: u.port, path, headers: { "x-forwarded-for": ip(), "accept-language": "th", ...h } }, (m) => { const c: Buffer[] = []; m.on("data", (x: Buffer) => c.push(x)); m.on("end", () => res({ s: m.statusCode ?? 0, b: Buffer.concat(c).toString("utf8") })); }); r.on("error", rej); r.end(); });
  const rangeText = async (d: Dep, lang = "th") => String(((await tryImport("@/components/book/book-i18n")).bookRangeText as AnyFn)(d.date, plus(d.date, 4), lang, true));

  // ── รูปแบบเงิน 4 แบบ ──
  const VB = await mkVes(SPEC03, tB, uB), ODD = await mkProd(VB, { price: { M: [3_333_333, 3_333_333], D: [3_333_333, 3_333_333], S: [3_333_333, 3_333_333] } }), PERB = await mkProd(V03);
  await insertRow(pool, "TripExtra", { id: rid("xp"), tenantId: tA, unitId: uA, productId: PERB.id, kind: "OTHER", basis: "PER_BOOKING", mandatory: true, priceMinor: 12_345, currency: "THB", commissionable: false, discountable: false, passThrough: false, taxKind: "VAT7", name: JSON.stringify({ th: "ค่าดำเนินการ", en: "Handling fee" }), active: true, updatedAt: now() });
  let k4 = 0;
  const CASES: [string, Prod, string[], Record<string, number>][] = [["ภาษีรวม D1", KID, ["D1"], { ADULT: 2 }], ["ภาษีเพิ่ม เศษสตางค์", ODD, ["D1"], { ADULT: 2 }], ["หลายเคบิน + ไม่ดำน้ำ + ทารก", KID, ["D1", "D3"], { ADULT: 3, GUEST: 1, INFANT: 1 }], ["ค่าต่อการจอง หลายเคบิน", PERB, ["D1", "D3"], { ADULT: 4 }]];
  await st("B-1", "ครบวง 4 รูปแบบเงิน: 03ก → ถือ → หน้ายืนยัน → ยืนยัน → QR → การจองของฉัน · ยอดรวมทุกจอ = ใบเสนอทุกสตางค์ · seen เท่ากัน · ยอด QR = งวดที่ต้องจ่ายตอนนี้ = tripPaymentIntent · การจอง HOLD จริง", async () => {
    need();
    for (const [name, pr, codes, pax] of CASES) {
      const d = await mkDep(pr, plus(inDays(200), k4++)), s = await sel(d, codes, pax), sum = await sumOf(pr, s);
      await withPage(url(pr, s), async (p) => {
        eq(money(await txt(p, "book-total")), [sum.totalSatang], `${name}: หน้าเรือ`); await hold(p); eq(money(await txt(p, "book-total")), [sum.totalSatang], `${name}: หน้ายืนยัน`); eq(await p.locator('input[name="seen"]').first().getAttribute("value"), String(sum.totalSatang), `${name}: seen`);
        await confirm(p); eq(money(await txt(p, "book-res-total")), [sum.totalSatang], `${name}: หน้าการจอง`); eq(money(await txt(p, "book-pay-amount")), [dueNow(sum)?.amountSatang], `${name}: ยอด QR`); ok(await has(p, "book-pay-qr"), "QR");
        const pi = R(okR(await call(TR, "tripPaymentIntent", STAFF(pr.t), { bookingId: String((await bookingOf(d)).id) }), "tripPaymentIntent").value); eq([pi.amountSatang, (await bookingOf(d)).status], [dueNow(sum)?.amountSatang, "HOLD"], `${name}: บริการ`);
      });
    }
  });
  await st2("B-2", "หน้ายืนยันทางเรือ 4 รูปแบบ: เคบิน + ประเภท · ช่วงวันของทริป · กำหนดจ่ายทุกงวด = ใบเสนอ · ป้ายเงินเก็บแทนไม่บอกว่าจ่ายพร้อมการจอง · ยกเลิก \"ของยอดที่จ่ายแล้ว\" · ขั้นแรก \"เลือกเคบิน\" · ช่องยอมรับถ้อยคำเดิม", async () => {
    need(); const accept = String(R(R(JSON.parse(read("src/messages/th/book.json"))).checkout).accept);
    for (const [name, pr, codes, pax] of CASES) {
      const d = await mkDep(pr, plus(inDays(210), k4++)), h = await pHold(d, codes, pax), sum = h.sum;
      await withPage(cUrl(h), async (p) => {
        ok((await txt(p, "book-summary-cabins")).startsWith(`เคบิน ${codes.join(", ")} · ดีลักซ์`), `${name}: เคบิน`); eq(await txt(p, "book-trip-dates"), await rangeText(d), `${name}: ช่วงวัน`); eq(money(await txt(p, "book-schedule")), asArr(sum.schedule).map((x) => x.amountSatang), `${name}: งวด`);
        ok((await txt(p, "book-due-0")).startsWith("มัดจำ · จ่ายวันนี้") && /^ส่วนที่เหลือ ภายใน \d/.test(await txt(p, "book-due-1")), `${name}: ป้ายงวด`); ok(/ก่อนออกเรือ — คืน 100% ของยอดที่จ่ายแล้ว/.test(await txt(p, "book-cancel")), "ยกเลิก");
        const t = await body(p); ok(!t.includes("จ่ายพร้อมการจอง") && t.includes("รวมอยู่ในยอดรวมแล้ว") && t.includes(accept), `${name}: ป้าย/ยอมรับ`); const steps = await txt(p, "book-steps"); ok(steps.includes("เลือกเคบิน") && !steps.includes("เลือกคน"), steps); ok(await has(p, "book-change-cabin"), "ปุ่มเปลี่ยนเคบิน");
      });
    }
  });
  await st2("B-3", "ปุ่ม \"เปลี่ยนเคบิน/จำนวนคน\" (มี JS และไม่มี JS): ปล่อย hold ก่อน ⇒ กลับ 03ก เคบิน/คนเดิมเลือกอยู่และว่าง · เลือก D3 ถือใหม่ ⇒ hold ACTIVE เดียว D1 FREE · บอกก่อนกดว่าเคบินจะถูกปล่อย", async () => {
    need();
    for (const js of [true, false]) {
      const d = await kidDep(), h = await pHold(d, ["D1"], { ADULT: 1, GUEST: 1 });
      await withPage(cUrl(h), async (p) => {
        ok((await txt(p, "book-change-cabin")).includes("เปลี่ยนเคบิน/จำนวนคน"), "ป้ายปุ่ม"); ok(/ปล่อย/.test(await body(p)), "คำเตือน"); await press(p, "book-change-cabin", /\/l\//, js); await p.waitForSelector(tid("book-cabin-D1"));
        eq([(await liveHolds(d)).length, await bedsOf(d, "D1"), await p.locator(tid("book-cabin-D1")).getAttribute("data-state")], [0, ["FREE", "FREE"], "SELECTED"], `js=${js} หลังกด`); ok((await txt(p, "book-pax-GUEST")).includes("1") && !(await has(p, "book-error")), "คนเดิม");
        await go(p, p.locator(tid("book-cabin-D1"))); await go(p, p.locator(tid("book-cabin-D3"))); await hold(p, js); eq([(await liveHolds(d)).length, await bedsOf(d, "D1"), await bedsOf(d, "D3")], [1, ["FREE", "FREE"], ["HELD", "HELD"]], `js=${js} ถือห้องเดียว`);
      }, { js });
    }
  });
  await st2("B-4", "ปุ่มเปลี่ยนเคบินจากแท็บเก่าหลังยืนยันแล้ว ⇒ หน้าการจองเดิม · hold/การจองไม่ถูกปล่อย · ปุ่มนี้ไม่อยู่ในฟอร์มผู้จอง (กด Enter ในช่องชื่อไม่ปล่อยเคบิน)", async () => {
    const d = await kidDep(), h = await pHold(d, ["D1"], { ADULT: 2 });
    await withPage(cUrl(h), async (p) => {
      eq(await p.evaluate((s: string) => { const b = document.querySelector(`${s}[type=submit], ${s} [type=submit], ${s}`), n = document.querySelector('input[name="name"]'); return [(b as HTMLButtonElement | null)?.closest("form") === (n as HTMLInputElement | null)?.closest("form"), (n as HTMLInputElement | null)?.form?.querySelectorAll('button[type="submit"],button:not([type])').length ?? 0]; }, tid("book-change-cabin")), [false, 1], "แยกฟอร์ม");
      const token = String(okR(await pConfirm(h), "ยืนยันจากอีกแท็บ").token); await press(p, "book-change-cabin", /\/my\//); eq([tokenIn(p), (await bookingOf(d)).status, await bedsOf(d, "D1")], [token, "HOLD", ["HELD", "HELD"]], "การจองเดิม");
    });
  });
  await st("B-5", "หมดเวลาถือบนหน้ายืนยัน: กล่อง \"หมดเวลาถือเคบินแล้ว\" → เลือกเคบินอีกครั้ง ⇒ 03ก เคบิน/คนเดิม ไม่ถือให้เอง · ส่งฟอร์มหลังหมดเวลา ⇒ ไม่เกิดการจอง", async () => {
    const d = await kidDep(), h = await pHold(d, ["D1"], { ADULT: 2 });
    await withPage(cUrl(h), async (p) => {
      await fill(p); await pool.query(`UPDATE "TripHold" SET "expiresAt" = now() + interval '60 seconds' WHERE "departureId" = $1 AND status = 'ACTIVE'`, [d.id]); await sleep(1300);
      await Promise.all([p.waitForSelector(tid("book-la-expired")), p.locator(tid("book-pay-submit")).click()]); eq((await bookingOf(d)).id, undefined, "ไม่มีการจอง"); await press(p, "book-rehold", /\/l\//); await p.waitForSelector(tid("book-cabin-D1")); eq([await p.locator(tid("book-cabin-D1")).getAttribute("data-state"), (await liveHolds(d)).length], ["SELECTED", 0], "กลับมา");
    });
  });
  await st2("B-6", "กำหนดจ่ายเปลี่ยน (ยอดเท่าเดิม): บอก \"กำหนดจ่ายเปลี่ยน\" + งวดใหม่จากบริการ · ไม่พูดว่าราคาเปลี่ยน ไม่โชว์ยอดเดิม/ใหม่ · ไม่มีฟอร์มผู้จอง · ปุ่ม ⇒ ปล่อยแล้วกลับ 03ก ที่แสดงงวดใหม่", async () => {
    need(); const d = await kidDep(), h = await pHold(d, ["D1"], { ADULT: 2 });
    await tidy(tA, uA, oA, { "trips.pay.balanceDueDaysBefore": 50 }, { "trips.pay.balanceDueDaysBefore": 60 }, async () => withPage(cUrl(h), async (p) => {
      const b = p.locator(tid("book-price-changed")); eq([await b.getAttribute("data-same-total"), await b.getAttribute("data-reason")], ["true", "DUE"], "ชนิด"); const t = await txt(p, "book-price-changed"), s = asArr((await likeD3(d)).schedule); ok(t.includes("กำหนดจ่ายเปลี่ยน") && !/ราคาเปลี่ยน|ถือที่/.test(t), t); eq(money(t), s.map((x) => x.amountSatang), "งวดใหม่"); ok(!(await has(p, "book-booker-name")), "ฟอร์ม");
      const nw = await txt(p, "book-due-1"); await press(p, "book-rehold", /\/l\//); await p.waitForSelector(tid("book-schedule")); eq([(await liveHolds(d)).length, await txt(p, "book-due-1")], [0, nw], "03ก งวดเดียวกัน");
    }));
  });
  await st2("B-7", "ราคาเปลี่ยน/เงื่อนไขเปลี่ยน ทางเรือ: ยอดเดิม → ยอดใหม่ ถ้อยคำเรื่องเคบิน (ไม่พูด \"ถือที่\") · ตารางยกเลิกเปลี่ยนอย่างเดียว ⇒ เงื่อนไขเปลี่ยน ไม่ใช่กำหนดจ่าย · ปุ่มปล่อยก่อนกลับ", async () => {
    need(); const pr = await mkProd(V03), d = await mkDep(pr, inDays(156)), h = await pHold(d, ["D1"], { ADULT: 2 }), LAD = [{ fromDaysBefore: 30, refundPct: 100 }, { fromDaysBefore: 15, refundPct: 50 }, { fromDaysBefore: 0, refundPct: 0 }];
    await tidy(tA, uA, oA, { "trips.cancel.ladder": [{ fromDaysBefore: 45, refundPct: 100 }, ...LAD.slice(1)] }, { "trips.cancel.ladder": LAD }, async () => withPage(cUrl(h), async (p) => { const t = await txt(p, "book-price-changed"); ok(t.includes("เงื่อนไขการจองเปลี่ยน") && !/กำหนดจ่ายเปลี่ยน|ถือที่/.test(t), t); eq(await p.locator(tid("book-price-changed")).getAttribute("data-reason"), null, "เหตุ"); }));
    await pool.query(`UPDATE "TripPrice" SET "amountMinor" = "amountMinor" + 100000 WHERE "productId" = $1`, [pr.id]); const nw = num((await likeD3(d)).totalSatang);
    await withPage(cUrl(h), async (p) => { const t = await txt(p, "book-price-changed"); eq(money(t), [h.total, nw], "ยอดเดิม/ใหม่"); ok(t.includes("ราคาเปลี่ยน") && !t.includes("ถือที่"), t); await press(p, "book-rehold", /\/l\//); await p.waitForSelector(tid("book-total")); eq([(await liveHolds(d)).length, money(await txt(p, "book-total"))], [0, [nw]], "กลับ 03ก ยอดใหม่"); });
  });
  await st2("B-8", "เคบินที่ถือจองต่อไม่ได้แล้ว (ร้านย้ายผังหลังถือ): กดยืนยัน ⇒ ไม่เกิดการจอง · กล่อง book-la-taken บอกว่าจองต่อไม่ได้ + ยังไม่เก็บเงิน + ปุ่มเลือกเคบินอีกครั้ง ⇒ ปล่อย hold กลับ 03ก ที่เลือกเคบินอื่นได้", async () => {
    need(); const d = await mkDep(await ownVessel(), inDays(158)), h = await pHold(d, ["Q1"], { ADULT: 2 });
    await withPage(cUrl(h), async (p) => {
      await fill(p); await repoint(d); await sleep(1300); await Promise.all([p.waitForSelector(tid("book-la-taken"), { timeout: 15_000 }), p.locator(tid("book-pay-submit")).click()]); const t = await txt(p, "book-la-taken"); ok(/ยังไม่ได้เก็บเงิน/.test(t) && !/ผังเรือ|ร้านปิด|ถือถึง|ติดต่อร้าน$/.test(t), t); ok((await txt(p, "book-brand")).includes(NAME_A), "ชื่อร้านที่หัวหน้าหยุด"); eq((await bookingOf(d)).id, undefined, "การจอง");
      await press(p, "book-rehold", /\/l\//); await p.waitForSelector(tid("book-cabin-Q2")); eq([(await liveHolds(d)).length, await p.locator(tid("book-cabin-Q2")).getAttribute("data-state")], [0, "FREE"], "กลับมา");
    });
  });
  await st("B-20", "หมดเวลาแล้วมีคนอื่นจองเคบินเดิมไป: กดยืนยัน ⇒ หน้าหมดเวลา ไม่เกิดการจอง · ปุ่มกลับ ⇒ 03ก เคบินเดิมไม่ว่าง เลือกห้องอื่นได้ · hold ของคนอื่นไม่ถูกปล่อย · ไม่บอกผู้ถือ/เวลา", async () => {
    need(); const d = await kidDep(), h = await pHold(d, ["D1"], { ADULT: 2 });
    await withPage(cUrl(h), async (p) => {
      await fill(p); await lapse(d); await pHold(d, ["D1"], { ADULT: 2 }); await sleep(1300); await Promise.all([p.waitForSelector(tid("book-la-expired")), p.locator(tid("book-pay-submit")).click()]); eq((await bookingOf(d)).id, undefined, "การจอง");
      await press(p, "book-rehold", /\/l\//); await p.waitForSelector(tid("book-cabin-D3")); eq([(await liveHolds(d)).length, await bedsOf(d, "D1"), await p.locator(tid("book-cabin-D1")).getAttribute("data-state"), await p.locator(tid("book-cabin-D3")).getAttribute("data-state")], [1, ["HELD", "HELD"], "UNAVAILABLE", "FREE"], "กลับมา"); ok(!/ถือถึง|\d{1,2}:\d{2}/.test(await txt(p, "book-error")), "เวลาหลุด");
    });
  });
  await st2("B-9", "มัดจำ 0%: ไม่มี ฿0.00 และไม่มี \"จ่ายวันนี้\" ทั้งสามจอ · หน้ายืนยันบอกส่วนที่เหลือ + วันครบ + ปุ่มไม่พูดว่าไปหน้าจ่ายเงิน · ยืนยันแล้วหน้าการจองไม่มี QR มีส่วนที่เหลือค้าง + วิธีจ่าย", async () => {
    need(); const d = await kidDep();
    await tidy(tA, uA, oA, { "trips.pay.depositPct": 0 }, { "trips.pay.depositPct": 30 }, async () => withPage(url(KID, await sel(d, ["D1"], { ADULT: 2 })), async (p) => {
      const zero = async (w: string) => { const t = await body(p); ok(!t.includes("฿0.00") && !t.includes("จ่ายวันนี้"), `${w}: ฿0.00/จ่ายวันนี้`); }; await zero("หน้าเรือ"); await hold(p); await zero("หน้ายืนยัน"); ok(/^ส่วนที่เหลือ ภายใน \d/.test(await txt(p, "book-due-0")), "งวด"); const btn = await txt(p, "book-pay-submit"); ok(!/จ่ายเงิน/.test(btn), btn);
      await confirm(p); await zero("หน้าการจอง"); eq([await has(p, "book-pay-qr"), await p.locator(tid("book-res-due-0")).getAttribute("data-kind"), await has(p, "book-res-due-1"), await has(p, "book-res-balance-how")], [false, "BALANCE", false, true], "หน้าการจอง"); ok((await txt(p, "book-res-due-0")).startsWith("ส่วนที่เหลือ"), "ป้าย");
    }));
  });
  await st2("B-10", "จ่ายเต็ม (ออกเรือภายใน 60 วัน): หน้ายืนยัน \"จ่ายเต็มจำนวน · วันนี้\" งวดเดียว = ยอดรวม = QR · หน้าการจองงวดเดียว ไม่เรียกว่าส่วนที่เหลือ", async () => {
    need(); const d = await mkDep(KID, inDays(24)), h = await pHold(d, ["D1"], { ADULT: 2 });
    await withPage(cUrl(h), async (p) => { ok((await txt(p, "book-due-0")).startsWith("จ่ายเต็มจำนวน · วันนี้") && !(await has(p, "book-due-1")), "งวด"); eq(money(await txt(p, "book-schedule")), [h.total], "ยอด"); await confirm(p); eq(money(await txt(p, "book-pay-amount")), [h.total], "QR"); ok(!(await txt(p, "book-res-dues")).includes("ส่วนที่เหลือ") && !(await has(p, "book-res-due-1")), "หน้าการจอง"); });
  });
  await st("B-11", "ปิด JavaScript ครบวง: ถือ → ยืนยัน → QR ยอดมัดจำถูก · กรอกไม่ครบ (เบอร์ผิด) ⇒ อยู่หน้ายืนยันพร้อมช่องผิด ไม่มีค่าที่กรอกใน URL", async () => {
    const d = await kidDep(), s = await sel(d, ["D1"], { ADULT: 2 }), sum = await sumOf(KID, s);
    await withPage(url(KID, s), async (p) => {
      await hold(p, false); await fill(p); await p.locator(tid("book-booker-phone")).fill("12"); await sleep(1300); await go(p, p.locator(tid("book-pay-submit"))); ok(/e=INVALID/.test(p.url()) && /f=phone/.test(p.url()) && !/12&|%E0/.test(p.url().split("sel=")[1]?.split("&").slice(1).join("&") ?? ""), p.url()); ok((await txt(p, "book-error")).includes("เบอร์โทร"), "ช่อง");
      await confirm(p, false); eq(money(await txt(p, "book-pay-amount")), [dueNow(sum)?.amountSatang], "QR"); eq((await bookingOf(d)).status, "HOLD", "การจอง");
    }, { js: false });
  });
  await st2("B-12", "การจองของฉัน รอจ่ายมัดจำ: เคบิน + ช่วงวัน · งวดทุกงวด = TripPaymentDue พร้อมสภาพ · \"ถือเคบินไว้ถึง\" · ยกเลิก \"ของยอดที่จ่ายแล้ว\" · จัดการเอง = ติดต่อร้าน · ไม่มีคำสัญญาเตือน/ปุ่มไนตร็อกซ์", async () => {
    need(); const d = await kidDep(), { token } = await booked(d, ["D1", "D3"], { ADULT: 4 }), vm = await pRes(d, token);
    await withPage(mUrl(d, token), async (p) => {
      ok((await txt(p, "book-res-cabins")).includes("เคบิน D1, D3 · ดีลักซ์"), "เคบิน"); eq(await txt(p, "book-trip-dates"), await rangeText(d), "ช่วงวัน"); eq(asArr(vm.dues).map((x) => x.amountSatang), money(await txt(p, "book-res-dues")), "งวด");
      eq([await p.locator(tid("book-res-due-0")).getAttribute("data-state"), await p.locator(tid("book-res-due-1")).getAttribute("data-state")], ["OPEN", "OPEN"], "สภาพ"); ok((await txt(p, "book-res-due-0")).startsWith("มัดจำ") && /^ส่วนที่เหลือ ภายใน \d/.test(await txt(p, "book-res-due-1")), "ป้าย");
      const t = await body(p); ok(t.includes("ถือเคบินไว้ถึง") && !/ถือที่|ที่นั่ง|ไนตร็อกซ์|เตือนล่วงหน้า|จ่ายพร้อมการจอง/.test(t), "ถ้อยคำทางเรือ"); ok(/ของยอดที่จ่ายแล้ว/.test(await txt(p, "book-cancel")) && t.includes("การจองเรือ Liveaboard ยกเลิกหรือเปลี่ยนแปลงเองไม่ได้"), "ยกเลิก"); ok(!(await has(p, "book-res-balance-how")), "ยังไม่ชวนจ่ายส่วนที่เหลือก่อนมัดจำ");
    });
  });
  await st2("B-13", "จ่ายมัดจำแล้วมีงวดค้าง: มัดจำ \"จ่ายแล้ว\" · ส่วนที่เหลือค้าง + วันครบ + วิธีจ่าย = ติดต่อร้านพร้อมรหัส (ไม่มี QR/ปุ่มจ่ายใหม่) · จ่ายบางส่วน ⇒ บอกยอดที่จ่ายแล้วของงวด · เลยกำหนด ⇒ ไม่บอกว่าเคบินหลุด · จ่ายครบ ⇒ ทุกงวดจ่ายแล้ว", async () => {
    need(); const d = await kidDep(), { token } = await booked(d, ["D1"], { ADULT: 2 }), dues = asArr((await pRes(d, token)).dues), dep = num(dues[0]?.amountSatang), bal = num(dues[1]?.amountSatang), code = String((await bookingOf(d)).code);
    const see = (f: (p: Any) => Promise<void>) => withPage(mUrl(d, token), f), state = async (p: Any) => Promise.all([0, 1].map((i) => p.locator(tid(`book-res-due-${i}`)).getAttribute("data-state")));
    await pay(d, dep); await see(async (p) => { eq([await p.locator(tid("book-res")).getAttribute("data-state"), await state(p), await has(p, "book-pay-qr")], ["VOUCHER", ["PAID", "OPEN"], false], "หลังมัดจำ"); ok((await txt(p, "book-res-due-0")).includes("จ่ายแล้ว") && money(await txt(p, "book-res-due-1")).includes(bal), "งวด"); const how = await txt(p, "book-res-balance-how"); ok(how.includes("076 123 456") && how.includes(code), how); });
    await pay(d, 100_000); await see(async (p) => { eq(await state(p), ["PAID", "PARTLY_PAID"], "บางส่วน"); const m = money(await txt(p, "book-res-due-1")); ok(m.includes(100_000) && m.includes(bal), fmt(m)); });
    await pool.query(`UPDATE "TripPaymentDue" SET status = 'OVERDUE' WHERE "bookingId" = $1 AND kind = 'BALANCE'`, [(await bookingOf(d)).id]); await see(async (p) => { eq((await state(p))[1], "OVERDUE", "เลยกำหนด"); const t = await body(p); ok(t.includes("เลยกำหนด") && !/หลุด|ถูกปล่อย|ยกเลิกอัตโนมัติ/.test(t), "ถ้อยคำเลยกำหนด"); });
    await pool.query(`UPDATE "TripPaymentDue" SET status = 'PARTLY_PAID' WHERE "bookingId" = $1 AND kind = 'BALANCE'`, [(await bookingOf(d)).id]); await pay(d, bal - 100_000); await see(async (p) => { eq([await state(p), await has(p, "book-res-balance-how")], [["PAID", "PAID"], false], "ครบ"); });
  });
  await st2("B-14", "การจองเรือหมดเวลา: ถ้อยคำเรื่องเคบิน (ไม่มี \"ที่นั่ง\"/\"ว่าง n ที่\") · จำนวนเคบินว่างตรงการ์ดรอบ · ลิงก์เลือกเคบินอีกครั้ง ⇒ 03ก เคบินเดิม ไม่ถือให้ · บอกว่าต้องกรอกใหม่/รหัสใหม่", async () => {
    need(); const d = await kidDep(), { token } = await booked(d, ["D1"], { ADULT: 2 }); await lapse(d);
    await withPage(mUrl(d, token), async (p) => { const t = await txt(p, "book-res-expired"); ok(!/ที่นั่ง|ว่าง \d+ ที่|ถือที่|รับส่ง/.test(t) && t.includes("ว่าง 10 เคบิน") && t.includes("รหัสการจองใหม่"), t); await go(p, p.locator(`${tid("book-res-rehold")} a`)); await p.waitForSelector(tid("book-cabin-D1")); eq([await p.locator(tid("book-cabin-D1")).getAttribute("data-state"), (await liveHolds(d)).length], ["SELECTED", 0], "03ก"); });
  });
  await st("B-15", "ทางทัวร์ไม่เปลี่ยน: /t/ → ถือ → หน้ายืนยัน → หน้าการจอง ถ้อยคำ/ป้ายเดิม · ไม่มีชิ้นส่วนเรือ (เคบิน · กำหนดจ่าย · ปุ่มเปลี่ยนเคบิน · ช่วงวัน)", async () => {
    need(); const t0 = await mkTour(), m = R(JSON.parse(read("src/messages/th/book.json"))), LA = ["book-summary-cabins", "book-schedule", "book-change-cabin", "book-trip-dates", "book-res-cabins", "book-res-dues", "book-res-balance-how"];
    const none = async (p: Any, w: string) => { for (const k of LA) ok(!(await has(p, k)), `${w}: มี ${k}`); };
    await withPage(`${BASE}/book/${SA}/t/${t0.slug}?d=${t0.date}&n.ADULT=2`, async (p) => {
      await hold(p); await none(p, "หน้ายืนยัน"); const t = await body(p); ok(t.includes("เลือกคน") && t.includes("30 วันขึ้นไปก่อนเดินทาง — คืน 100%") && !t.includes("ของยอดที่จ่ายแล้ว") && t.includes(String(R(m.checkout).title)), "ถ้อยคำเดิม"); await confirm(p); await none(p, "หน้าการจอง"); ok((await body(p)).includes("ถือที่ไว้ถึง"), "ถ้อยคำเดิม (การจอง)");
    });
  });
  await st("B-16", "ข้อมูลภายใน/ของผู้อื่นไม่อยู่ใน HTML/RSC ของหน้ายืนยัน · หน้าการจอง · หน้าหยุด: id · เตียง · ผู้ถือรายอื่น · เบอร์/ชื่อผู้จอง · nonce ร้านอื่นเปิดไม่ได้", async () => {
    need(); const d = await kidDep(); await occupy(d, ["D2"]); await occupy(d, ["S1"], "SOLD"); const h = await pHold(d, ["D1"], { ADULT: 2 }), { token } = await booked(d, ["D3"], { ADULT: 2 }), x = await pHold(await kidDep(), ["D1"], { ADULT: 2 }); await pool.query(`UPDATE "TripHold" SET "expiresAt" = now() - interval '1 minute' WHERE "departureId" = $1`, [x.d.id]);
    for (const u of [cUrl(h), mUrl(d, token), cUrl(x)]) for (const rq of [{}, { RSC: "1" }] as Record<string, string>[]) { const r = await raw(u.slice(BASE.length), rq); eq(r.s, 200, "สถานะ"); for (const w of [IDP, "QC_PRIVATE_NOTE", "\"HELD\"", "\"SOLD\"", "holdId", "sellable", "cabinTypeId", "bookingId", "เคบิน D2", "ผู้จอง ทดสอบ"]) ok(!r.b.includes(w), `${u.includes("/my/") ? "การจอง" : "ยืนยัน"} พบ ${w}`); }
    for (const u of [cUrl(h), mUrl(d, token)]) { const r = await raw(u.slice(BASE.length).replace(`/book/${SA}/`, `/book/${SB}/`)); ok(r.s === 404 && r.b.includes("book-not-found"), `ร้านอื่น ${r.s}`); }
  });
  await st2("B-17", "อังกฤษ: หน้ายืนยัน · หน้าการจอง (รอจ่าย/จ่ายมัดจำแล้ว/หมดเวลา) · หน้าหยุด 3 แบบ ไม่มีอักษรไทยนอกปุ่มภาษา/ชื่อร้าน · ไม่มีคีย์/รหัสดิบ สองภาษา · สลับภาษาแล้วอยู่หน้าเดิม", async () => {
    need(); const d = await kidDep(), h = await pHold(d, ["D1"], { ADULT: 2 }), w = await booked(d, ["D3"], { ADULT: 2 }), e = await kidDep(), v = await booked(e, ["D1"], { ADULT: 2 }); await pay(e, num(asArr((await pRes(e, v.token)).dues)[0]?.amountSatang));
    const f = await kidDep(), z = await booked(f, ["D1"], { ADULT: 2 }), g = await kidDep(), y = await pHold(g, ["D1"], { ADULT: 2 }); for (const i of [f.id, g.id]) await pool.query(`UPDATE "TripHold" SET "expiresAt" = now() - interval '1 minute' WHERE "departureId" = $1`, [i]);
    const clean = async (p: Any, lang: string) => { const t = String(await p.evaluate((ids: string[]) => { const b = document.body.cloneNode(true) as HTMLElement; for (const i of ids) b.querySelectorAll(`[data-testid="${i}"]`).forEach((q) => q.remove()); b.querySelectorAll("script,style").forEach((q) => q.remove()); return b.textContent ?? ""; }, ["book-lang-th", "book-brand"])).split(NAME_A).join(""); if (lang === "en") { const m = /[ก-ฺเ-๛]+/.exec(t); ok(!m, `อักษรไทย: ${m ? t.slice(Math.max(0, m.index - 30), m.index + 40) : ""}`); } const m = /\b(la|err|res|todo|checkout|priceChanged|summary|cancel|steps|self)\.[A-Za-z]+|\{\w+\}|\b(PARTLY_PAID|DEPOSIT|BALANCE|OVERDUE|CABIN_TAKEN|HOLD_EXPIRED|undefined|NaN)\b/.exec(t); ok(!m, `รหัสดิบ ${m?.[0]}`); };
    for (const lang of ["th", "en"]) for (const u of [cUrl(h, lang), mUrl(d, w.token, lang), mUrl(e, v.token, lang), mUrl(f, z.token, lang), cUrl(y, lang)]) await withPage(u, (p) => clean(p, lang), { lang });
    await tidy(tA, uA, oA, { "trips.pay.balanceDueDaysBefore": 50 }, { "trips.pay.balanceDueDaysBefore": 60 }, async () => { for (const lang of ["th", "en"]) await withPage(cUrl(h, lang), async (p) => { ok(await has(p, "book-price-changed"), "หน้าหยุด"); await clean(p, lang); }, { lang }); });
    await withPage(cUrl(h, "en"), async (p) => { ok((await txt(p, "book-cancel")).includes("of what you have paid back"), "ถ้อยคำ"); await go(p, p.locator(tid("book-lang-th"))); ok((await txt(p, "book-summary-cabins")).startsWith("เคบิน D1"), "สลับภาษา"); });
  });
  await st2("B-18", "ไม่ล้น 360/390/1440 สองภาษา: หน้ายืนยัน 5 เคบินรหัสยาว · หน้าการจอง 2 งวด · หน้าหยุด · ปุ่มเปลี่ยนเคบินสูง ≥ 44", async () => {
    need(); const v = await mkVes(["DELUXE-101", "DELUXE-102", "DELUXE-103", "DELUXE-104", "DELUXE-105"].map((c) => cb(c, 1, "D"))); await pool.query(`UPDATE "VesselCabinType" SET name = $1 WHERE id = $2`, [JSON.stringify({ th: "ดีลักซ์พรีเมียมวิวทะเลหน้าต่างบานใหญ่พิเศษ", en: "Deluxe Premium Oceanview Extra-Large-Window-Suite" }), v.types.D]);
    const pr = await mkProd(v), codes = ["DELUXE-101", "DELUXE-102", "DELUXE-103", "DELUXE-104", "DELUXE-105"], d = await mkDep(pr, inDays(180)), h = await pHold(d, codes, { ADULT: 10 }), e = await mkDep(pr, inDays(186)), b = await booked(e, codes, { ADULT: 10 }), x = await kidDep(), y = await pHold(x, ["D1"], { ADULT: 2 }); await pool.query(`UPDATE "TripHold" SET "expiresAt" = now() - interval '1 minute' WHERE "departureId" = $1`, [x.id]);
    for (const w of [360, 390, 1440]) for (const lang of ["th", "en"]) for (const u of [cUrl(h, lang), mUrl(e, b.token, lang), cUrl(y, lang)]) await withPage(u, async (p) => { eq(await p.evaluate(() => { const W = document.documentElement.clientWidth; return [document.documentElement.scrollWidth - W, [...document.querySelectorAll("body *")].filter((q) => { const r = q.getBoundingClientRect(); return r.width > 0 && r.right > W + 1; }).length]; }), [0, 0], `${w} ${lang}`); if (await has(p, "book-change-cabin")) ok((await p.locator(tid("book-change-cabin")).first().boundingBox()).height >= 44, "ความสูงปุ่ม"); }, { w, lang });
  });
  await st2("B-19", "ฟอร์มผู้จองปลอม/ผิดบนทางเรือ: ไม่ติ๊กยอมรับ · แก้ seen ⇒ ไม่เกิดการจอง ข้อความตรง ยอดเดิม · ปุ่มเปลี่ยนเคบินยังอยู่ในหน้าที่มีข้อผิด · e=CABIN_TAKEN ใน URL เฉย ๆ ไม่ซ่อนฟอร์มเมื่อยังถือได้", async () => {
    const d = await kidDep(), h = await pHold(d, ["D1"], { ADULT: 2 });
    await withPage(cUrl(h), async (p) => { await fill(p); await p.waitForLoadState("networkidle"); await p.evaluate(() => { document.querySelectorAll("form").forEach((f) => { (f as HTMLFormElement).noValidate = true; }); }); await p.locator(tid("book-accept")).uncheck(); await sleep(1300); await press(p, "book-pay-submit", /e=ACCEPT_REQUIRED/); await p.waitForSelector(tid("book-error")); eq([(await bookingOf(d)).id, await has(p, "book-change-cabin"), money(await txt(p, "book-total"))], [undefined, true, [h.total]], "ไม่ยอมรับ"); });
    await withPage(cUrl(h), async (p) => { await fill(p); await p.waitForLoadState("networkidle"); await sleep(1300); await p.evaluate(() => document.querySelectorAll('input[name="seen"]').forEach((e) => { (e as HTMLInputElement).value = "100"; })); await Promise.all([p.waitForURL(/e=PRICE_CHANGED/), p.locator(tid("book-pay-submit")).click()]); await p.waitForSelector(tid("book-booker-name")); eq([(await bookingOf(d)).id, money(await txt(p, "book-total"))], [undefined, [h.total]], "แก้ seen"); });
    await withPage(`${cUrl(h)}&e=CABIN_TAKEN`, async (p) => { ok((await has(p, "book-booker-name")) && (await has(p, "book-change-cabin")) && !(await has(p, "book-la-taken")), "ยังถือได้"); });
  });

  await st2("B-21", "เปิดหน้าเรือโดยไม่ระบุเดือน/วัน เมื่อเดือนนี้ไม่มีรอบ ⇒ เปิดที่เดือนแรกที่มีรอบ พร้อมผังของรอบแรกที่ว่าง (ลิงก์ที่ร้านส่งไม่เปิดมาเจอเดือนว่าง) · ปุ่มเดือนก่อนยังกลับมาเดือนนี้ได้ · ไม่มีรอบเลย ⇒ เดือนนี้", async () => {
    need(); const I = await tryImport("@/components/book/book-i18n"), pr = await ownVessel(), d = await mkDep(pr, inDays(170)); await withPage(url(pr, {}), async (p) => { eq([await txt(p, "book-month"), await has(p, "book-cabin-Q1"), (await p.locator(`a${tid("book-month-prev")}`).count()) > 0], [String((I.bookMonthTitle as AnyFn)(d.date.slice(0, 7), "th")), true, true], "เดือนแรกที่มีรอบ"); });
    const past = await ownVessel(); await mkDep(past, inDays(-40)); await withPage(url(past, {}), async (p) => eq([await txt(p, "book-month"), await has(p, "book-no-rounds")], [String((I.bookMonthTitle as AnyFn)(inDays(0).slice(0, 7), "th")), true], "ไม่มีรอบข้างหน้า"));
  });

  await st("B-22", "ร้านแก้มัดจำระหว่างลูกค้าถือ (R4 · T13 = 0 · 50 · 100): หน้าหยุดกำหนดจ่ายเปลี่ยน งวดใหม่ = ใบเสนอ · ยืนยันไม่ผ่าน · ปล่อย ถือใหม่ ยืนยันได้ (ไม่วน)", async () => {
    need(); for (const pct of [0, 50, 100]) { const d = await r1Dep(), h = await pHold(d, ["D1"], { ADULT: 2 }); await tidy(tA, uA, oA, { "trips.pay.depositPct": pct }, { "trips.pay.depositPct": 30 }, async () => {
      const r = await pCheck(h), c = await pConfirm(h); eq([r.code, r.reason, c.ok, c.code, r.schedule], ["PRICE_CHANGED", "DUE", false, "PRICE_CHANGED", (await likeD3(d)).schedule], `${pct}%`); await withPage(cUrl(h), async (p) => { eq([await p.locator(tid("book-price-changed")).getAttribute("data-reason"), money(await txt(p, "book-schedule"))], ["DUE", asArr(r.schedule).map((x) => num(x.amountSatang)).filter((x) => x > 0)], `${pct}% จอ`); }, { js: false });
      okR(await pRelease(h), "ปล่อย"); const h2 = await pHold(d, ["D1"], { ADULT: 2 }); okR(await pCheck(h2), `${pct}% วน`); okR(await pConfirm(h2), `${pct}% ยืนยันใหม่`); }); eq(await inv(d), [], "ตัวนับ"); }
  });
  await st("B-23", "ปลอมค่าที่ผูกกับปุ่มเปลี่ยนเคบิน (R7 · แก้ช่องซ่อน ไม่มี JS): ตะกร้า/sel ของคนอื่น · ข้ามร้านสองทาง ⇒ ไม่มี hold ใดถูกปล่อย · ของตัวเอง (ตัวควบคุมบวก) ⇒ ปล่อยของตัวเองอย่างเดียว", async () => {
    need(); const d = await r1Dep(), v = await pHold(d, ["D1"], { ADULT: 2 }), me = await pHold(d, ["D3"], { ADULT: 2 }), dB = await mkDep(await mkProd(VB), inDays(133)), vb = await pHold(dB, ["D1"], { ADULT: 2 });
    for (const [n, tok2, sel2, shop2] of [["ตะกร้าเหยื่อ + sel ฉัน", v.basketToken, me.sel64, SA], ["ตะกร้าฉัน + sel เหยื่อ", me.basketToken, v.sel64, SA], ["ร้าน B + ตะกร้าร้าน A", v.basketToken, v.sel64, SB], ["ร้าน A + ตะกร้าร้าน B", vb.basketToken, vb.sel64, SA], ["ของฉันเอง", me.basketToken, me.sel64, SA]] as string[][]) await withPage(cUrl(me), async (p) => {
      const n0 = Number(await p.evaluate(([a, b, c, x, y, z]: string[]) => { let k = 0; document.querySelector('[data-testid="book-change-cabin"]')!.closest("form")!.querySelectorAll("input[type=hidden]").forEach((i) => { const e = i as HTMLInputElement, o = e.value; if (o.includes(a!)) k++; e.value = o.split(a!).join("@T@").split(b!).join("@S@").split(`"${c}"`).join("@H@").split("@T@").join(x!).split("@S@").join(y!).split("@H@").join(`"${z}"`); }); return k; }, [me.basketToken, me.sel64, SA, tok2, sel2, shop2])); ok(n0 > 0, `${n}: ไม่พบค่าที่ผูกในฟอร์ม (ข้อสอบใช้ไม่ได้)`);
      await go(p, p.locator(tid("book-change-cabin"))); eq([(await liveHolds(d)).length, (await liveHolds(dB)).length, await bedsOf(d, "D1")], [n === "ของฉันเอง" ? 1 : 2, 1, ["HELD", "HELD"]], n!);
    }, { js: false });
    eq([await inv(d), await inv(dB)], [[], []], "ตัวนับ");
  });
  await st("B-24", "หน้าหยุดเพราะร้าน (R8 · m-4): ปิดจองออนไลน์/ร้านยืนยันก่อน ⇒ ทางติดต่อร้าน + ยังไม่ได้เก็บเงิน ไม่มีปุ่ม/ฟอร์ม ไม่พูดว่าเคบินหลุด (ไทย/อังกฤษ · ร้านไม่มีเบอร์ ⇒ ไม่มีชื่อร้านลอย) · ถอนเผยแพร่ ⇒ 404 · รอบปิด/ยกเลิก ⇒ ยืนยันแล้วไม่เกิดการจอง ปุ่มเปลี่ยนยังปล่อยได้", async () => {
    need(); const dB = await mkDep(await mkProd(VB), inDays(134)), hB = await pHold(dB, ["D1"], { ADULT: 2 });
    for (const [kv, back, why] of [[{ "trips.public.bookingEnabled": false }, { "trips.public.bookingEnabled": true }, "BOOKING_OFF"], [{ "trips.sell.confirmMode": "SHOP_CONFIRMS" }, { "trips.sell.confirmMode": "AUTO" }, "SHOP_CONFIRMS"]] as [Rec, Rec, string][]) { const d = await r1Dep(), h = await pHold(d, ["D1"], { ADULT: 2 }); await tidy(tA, uA, oA, kv, back, async () => {
      const r = await pCheck(h); eq([r.code, r.reason], ["UNAVAILABLE", why], why);
      for (const lang of ["th", "en"]) await withPage(cUrl(h, lang), async (p) => { const t = await body(p); ok(t.includes("076 123 456") && t.includes(lang === "th" ? "ยังไม่ได้เก็บเงินใด ๆ" : "Nothing has been charged"), `${why} ${lang}: ${t}`); ok((await txt(p, "book-brand")).includes(NAME_A), "ชื่อร้าน"); eq([await p.locator("main button").count(), await has(p, "book-booker-name"), await has(p, "book-la-taken")], [0, false, false], `${why} ปุ่ม/ฟอร์ม`); }, { lang });
    }); }
    await tidy(tB, uB, oB, { "trips.public.bookingEnabled": false }, { "trips.public.bookingEnabled": true }, () => withPage(cUrl(hB), async (p) => { const t = await body(p); ok(t.includes("ยังไม่ได้เก็บเงินใด ๆ") && !t.includes(NAME_B) && !/ร้าน\s*$/.test((await txt(p, "book-la-closed")).trim()), `ร้านไม่มีเบอร์: ${t}`); }));
    { const pr = await mkProd(V03), d = await mkDep(pr, inDays(150)), h = await pHold(d, ["D1"], { ADULT: 2 }); await pool.query(`UPDATE "TripProduct" SET status = 'DRAFT' WHERE id = $1`, [pr.id]); eq((await raw(cUrl(h).slice(BASE.length))).s, 404, "ถอนเผยแพร่"); }
    for (const to of ["CLOSED", "CANCELLED"]) { const d = await r1Dep(), h = await pHold(d, ["D1"], { ADULT: 2 }); await withPage(cUrl(h), async (p) => { await fill(p); await pool.query(`UPDATE "TripDeparture" SET status = $2 WHERE id = $1`, [d.id, to]); await sleep(1300); await press(p, "book-pay-submit", /e=SLOT_CLOSED/); eq((await bookingOf(d)).id, undefined, `${to} การจอง`); await p.waitForSelector(tid("book-change-cabin")); await press(p, "book-change-cabin", /\/l\//); eq([(await liveHolds(d)).length, await inv(d)], [0, []], `${to} ปล่อย`); }); }
  });
  await st("B-25", "ลิงก์เก่า (m-2): วันที่ผ่านไปแล้ว `d` และเดือนที่ผ่านไปแล้ว `m` เมื่อเดือนนี้ไม่มีรอบ ⇒ เปิดเดือนแรกที่มีรอบพร้อมผัง · `d` ยังบอกว่าวันนั้นไม่มีรอบ · เดือนแรกหยุดขาย WEB ⇒ เปิดเดือนหลัง (m-3) · m ของเดือนนี้ที่ลูกค้าเลือกเอง ⇒ อยู่เดือนนี้", async () => {
    need(); const I = await tryImport("@/components/book/book-i18n"), M = (ymd: string) => String((I.bookMonthTitle as AnyFn)(ymd.slice(0, 7), "th")), pr = await ownVessel(), d = await mkDep(pr, inDays(75)), old = inDays(-70);
    for (const [n, qy, bad] of [["d เก่า", { d: old }, true], ["m เก่า", { m: old.slice(0, 7) }, false]] as [string, Rec, boolean][]) await withPage(url(pr, qy), async (p) => eq([await txt(p, "book-month"), await has(p, "book-cabin-Q1"), await has(p, "book-requested-unavailable")], [M(d.date), true, bad], n));
    await withPage(url(pr, { m: inDays(0).slice(0, 7) }), async (p) => eq([await txt(p, "book-month"), await has(p, "book-no-rounds")], [M(inDays(0)), true], "m เดือนนี้"));
    const c = await ownVessel(), x = await mkDep(c, inDays(75)), y = await mkDep(c, inDays(140)); await pool.query(`UPDATE "TripDeparture" SET "stopSell" = $2 WHERE id = $1`, [x.id, JSON.stringify({ channels: ["WEB"], reason: "qc" })]); await withPage(url(c, {}), async (p) => eq([await txt(p, "book-month"), await has(p, "book-cabin-Q1")], [M(y.date), true], "หยุดขาย"));
  });
  await st("B-26", "ปล่อยเคบินเองแล้วเปิด/ส่งหน้ายืนยันเดิม (m-6): บอกว่า \"เคบินนี้ไม่ได้ถือไว้แล้ว\" ไม่พูดว่าหมดเวลา · ปุ่มเลือกเคบินอีกครั้งใช้ได้ · อังกฤษไม่มีคำว่า expired · หมดเวลาจริงยังบอกว่าหมดเวลา", async () => {
    need(); const d = await r1Dep(), h = await pHold(d, ["D1"], { ADULT: 2 });
    await withPage(cUrl(h), async (p) => { await fill(p); okR(await pRelease(h), "ปล่อยจากอีกแท็บ"); await sleep(1300); await Promise.all([p.waitForSelector(tid("book-la-expired")), p.locator(tid("book-pay-submit")).click()]); const t = await txt(p, "book-la-expired"); ok(t.includes("เคบินนี้ไม่ได้ถือไว้แล้ว") && !t.includes("หมดเวลา"), t); eq((await bookingOf(d)).id, undefined, "การจอง"); await press(p, "book-rehold", /\/l\//); await p.waitForSelector(tid("book-cabin-D1")); });
    await withPage(cUrl(h, "en"), async (p) => { const t = await txt(p, "book-la-expired"); ok(!/expired/i.test(t) && !/[ก-ฺเ-๛]/.test(t), t); }, { lang: "en" });
    const e = await r1Dep(), k = await pHold(e, ["D1"], { ADULT: 2 }); await lapse(e); await withPage(cUrl(k), async (p) => ok((await txt(p, "book-la-expired")).includes("หมดเวลาถือเคบินแล้ว"), "หมดเวลาจริง"));
  });

  // ═══════════════ ภาพ (--shots) ═══════════════
  if (SHOTS && BASE) {
    mkdirSync(SHOTS, { recursive: true }); console.log(`\n── ภาพ → ${SHOTS} ──`);
    // ORACLE-EDIT r1 (ผู้คุมอนุมัติ 23 ธ.ค.): สินค้าของก้อนภาพเอง — รอบของ KID จากข้อก่อนหน้าไม่ชนวัน (เดิมล้ม unique productId+optionId+startsAt เมื่อรันเต็มพร้อม --shots)
    const SP = await mkProd(V03, { infant: true }), spDep = () => kidDep(SP);
    const a = await pHold(await spDep(), ["D1"], { ADULT: 2 }), b = await pHold(await spDep(), ["D1", "D3"], { ADULT: 4 }), c = await pHold(await mkDep(SP, inDays(26)), ["D1"], { ADULT: 2 }), x = await pHold(await spDep(), ["D1"], { ADULT: 2 }), r1d = await spDep(), r1 = await booked(r1d, ["D1"], { ADULT: 2 }), r2d = await spDep(), r2 = await booked(r2d, ["D1"], { ADULT: 2 }), r3d = await spDep(), r3 = await booked(r3d, ["D1"], { ADULT: 2 });
    await pay(r2d, num(asArr((await pRes(r2d, r2.token)).dues)[0]?.amountSatang)); for (const i of [x.d.id, r3d.id]) await pool.query(`UPDATE "TripHold" SET "expiresAt" = now() - interval '1 minute' WHERE "departureId" = $1`, [i]); await call(TR, "runExpireHolds", new Date(), { tenantIds: [tA] });
    const tk = await mkDep(await ownVessel(), inDays(190)), t = await pHold(tk, ["Q1"], { ADULT: 2 }); await repoint(tk);
    const shot = async (name: string, u: (l: string) => string) => { for (const lang of ["th", "en"]) for (const w of [390, 1440]) try { await withPage(u(lang), async (p) => { await sleep(250); await p.screenshot({ path: join(SHOTS, `${name}-${lang}-${w}.png`), fullPage: true }); }, { w, lang }); } catch (e) { console.log(`  ⚠️ ${name}: ${errMsg(e)}`); } };
    await shot("c1-normal", (l) => cUrl(a, l)); await shot("c2-multi", (l) => cUrl(b, l)); await shot("c3-full", (l) => cUrl(c, l)); await shot("c5-expired", (l) => cUrl(x, l)); await shot("c8-taken", (l) => cUrl(t, l)); await shot("m1-pay", (l) => mUrl(r1d, r1.token, l)); await shot("m2-balance", (l) => mUrl(r2d, r2.token, l)); await shot("m3-expired", (l) => mUrl(r3d, r3.token, l));
    await tidy(tA, uA, oA, { "trips.pay.balanceDueDaysBefore": 50 }, { "trips.pay.balanceDueDaysBefore": 60 }, () => shot("c6-due", (l) => cUrl(a, l)));
    await tidy(tA, uA, oA, { "trips.pay.depositPct": 0 }, { "trips.pay.depositPct": 30 }, async () => { const z = await pHold(await spDep(), ["D1"], { ADULT: 2 }); await shot("c4-deposit0", (l) => cUrl(z, l)); });
  }

  // ═══════════════ Z ═══════════════
  section("Z", "ปิดท้าย");
  await st("Z-1", "ลบร้านชั่วคราว + ถัง ⇒ ไม่เหลือร้าน/เรือ/รอบ/เตียง/hold/ตะกร้า/ผู้ใช้/ถังของชุด", async () => {
    if (BR) { await BR.close(); BR = null; }
    const tids = [...tenantIds]; await cleanupTenants(tids); await cleanupGlobal(); await cleanupBuckets();
    for (const t of ["Vessel", "VesselBerth", "TripUnit", "TripDeparture", "TripProduct", "TripHold", "TripBooking", "SellBasket", "PaymentProfile"]) eq(await n1(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]), 0, `${t} ค้าง`);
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
console.log(`\n===== QC TRIPS L1.5 b2 · หน้ายืนยันทางเรือ + การจองของฉัน =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups })}`);
process.exit(exitCode);
