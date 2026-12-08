// QC — TRIPS A1.4a1 · โควตาเอเจนซี่ รอบ a1 (ผู้กระทำ STAFF/SYSTEM เท่านั้น): ฝั่งโควตาของตัวนับ · ตั้ง/ลด/คืน/ดึง/สร้างจากแม่แบบ · งานคืน (รวมรอบ CANCELLED/บัญชี CLOSED)
//   · ปล่อย/กวาด/ยกเลิกรอบที่รู้จัก qtyAllot + ปิดคำขอในธุรกรรมเดียว · ยกเลิก/รวมรอบที่มีแต่โควตา · ฐาน X31 · agentAccountAdmits · บริการร้าน agency §5.4 · สิทธิ์ · event
// oracle ของผู้เขียนข้อสอบ — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบตามมติ)
// ใบสั่ง: ledger/trips-briefs/A1.4.md รอบ 2 (§1 แบบจำลอง · §2 migration · §4 ล็อก/กันซ้ำ/ตัวอย่างคิดมือ · §5 ไฟล์/งบ/สัญญา · §7 เกณฑ์ · มติ §9 §10 ชนะเนื้อใบ) — รอบ a1 (§8.1) เท่านั้น
//   ไม่อยู่ข้อสอบนี้: ผู้กระทำ AGENT (ถือ/ขอ/อนุมัติ/A17/หยุดขายมีผล · §4.4 ค ฉ · ST-1–3 6–8 13–14 = a2) · จอ (b)
//   ตัวอย่างคิดมือที่ใช้ primitive ภายใน (ก ข้อ 3 · ข 3ข · ง) import ไฟล์ capacity.ts / quota.ts ตรง (มติ §11 H7 · รอบ 1)
//   รอบ 1 (ผู้เขียนข้อสอบ): แก้ฟิกซ์เจอร์ F-7 (I11) · ด่านค่าคงที่ต่อข้อ (ข้อที่ทิ้งค่าผิดไว้แดงที่ตัวเอง ไม่ลามข้อหลัง) · H5 H6 H7 H8 H12 · กลุ่ม RS (ย้ายจาก t0.4 RS-4 RS-5 DL-3) · ST-16 รายงานครั้งเดียวต่อ (แถว, วัน) · ST-19 ไม่อดคิว
//
// กลุ่ม (ป้ายระดับในชื่อข้อ: [pure] [service] [code] [db]):
//   PC ตัวควบคุม (เขียวก่อนมีงาน)   S ขอบเขตไฟล์/งบ/กติกาโค้ด §5.1 §5.2 §1.9 §10   M migration §2.1 (หลังลงฐาน)   C บริสุทธิ์ (agentAccountAdmits)
//   K ด่านที่ต้องคงปิด §1.9 (เขียวได้วันนี้ — ต้องคงหลังงาน)   F facade trips §5.3   R ปล่อย/กวาด/T1.6 รู้จัก qtyAllot + ปิดคำขอ §1.7
//   J งานคืน/สร้าง §1.3   G บริการร้าน agency §5.4 + สิทธิ์ §5.7 + audit   D ยกเลิก/รวมรอบที่มีแต่โควตา §1.7   X ที่ว่าง §1.8 + ฐาน X31
//   EV event §5.8   EX ตัวอย่างคิดมือ §4.4 (ตรงทุกช่อง)   ST พายุ §7.4 (ชุดของ a1)   Z ปิดท้าย (ตารางเงิน §3 · ค่าคงที่ทั้งร้าน)
//   กลุ่มที่ของยังไม่มี ⇒ แดงข้อเดียว "<กลุ่ม>-0 ยังไม่สร้าง" (notBuilt) · ข้อสอบ/ฟิกซ์เจอร์พัง ⇒ broken (PC-* · *-X · FATAL)
//
// 🔴 ร้านชั่วคราว slug `trips-a14-*` (ผู้ใช้ `trips-a14-*@qc.invalid` · ตัวตนเอเจนซี่ displayName ขึ้นต้น `a14qc`) ลบใน finally + กวาดค้างตอนเริ่ม · ร้าน seed อ่านอย่างเดียว
// 🔴 นาฬิกา = ctx.now / opts.now / พารามิเตอร์ now ของงาน · ค่าคงที่ I1–I12 ตรวจเฉพาะร้านของข้อสอบนี้ (ร้าน ST-16 ที่ปลอม reserved ไม่นับ)
// 🔴 แถว hold/คำขอ/โควตาของเอเจนซี่สร้างด้วย SQL ดิบ (ฟิกซ์เจอร์ · ปรับตัวนับรอบให้ I1–I4 ถูก) เพราะผู้กระทำ AGENT = รอบ a2
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a1.4a1.mts   (ห้าม timeout ครอบ · ห้าม kill กลางคัน)
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { changedOnlyByMainMerge, fromMainMerge } from "./trips-main-merge.mjs";
import { scopeInfo } from "./trips-scope-info.mjs"; // ข้อขอบเขต → ข้อมูล (ledger/TRIPS-PROCESS-LEAN.md §2 · ledger/wo-notes/trips-scope-cleanup.md)
import { A14A2_FILES, A14_FILES, A14_MIGRATION, A14_ORACLE, a14ControlOk, a14a2ControlOk } from "./trips-lane-a14.mjs";
import { fromT19Lane } from "./trips-lane-t19.mjs"; // ORACLE-EDIT T1.9b รอบ 2 (ถดถอยเลน l3 · ผู้เขียนข้อสอบ): ไฟล์ของใบ T1.9 บนเลน l3 ในงบ §2 ของ T1.9 ไม่ใช่ของใบนี้ (ตัวควบคุมในตัวช่วย)
import { fromT16bLane, t16bControlOk } from "./trips-lane-t16b.mjs"; // ORACLE-EDIT T1.6b1 รอบ 2 (ผู้คุม): ไฟล์ของใบ T1.6b1 บนเลน l1 ไม่ใช่ของใบนี้

const LABEL = "qc-trips-a1.4a1";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;

// ═══════════════ harness (แบบ qc-trips-t1.9) ═══════════════
type Res = "PASS" | "FAIL" | "SKIP";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
const NB = "ยังไม่สร้าง (not built)";
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 280);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 320); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${res !== "PASS" && why ? ` — ${why}` : ""}`);
};
const INFO: string[] = [];
/** ร้านที่ตรวจค่าคงที่ต่อข้อ (ตั้งหลังสร้างฟิกซ์เจอร์) · ค่าผิดที่มีอยู่ก่อนเริ่มข้อ (invBase) ไม่นับในข้อนั้น — ข้อที่ "ทิ้ง" ค่าผิดใหม่ไว้แดงที่ตัวเอง
 *  (ORACLE-EDIT A1.4a1 รอบ 1: ฟิกซ์เจอร์ F-7 รอบ 0 ละเมิด I11 แล้วลามแดงทุก invOk หลังจากนั้น 36 ข้อ — ด่านนี้กันไม่ให้ความผิดข้อเดียวลามเงียบ ๆ · Z-2 ยังตรวจทั้งร้านท้ายชุด) */
let INV_TIDS: string[] = [];
let invBase = new Set<string>();
let invGuard: ((tids: string[]) => Promise<string[]>) | null = null;
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  let base: Set<string> | null = null;
  if (invGuard && INV_TIDS.length) { try { base = new Set(await invGuard(INV_TIDS)); } catch { base = null; } }
  invBase = base ?? new Set();
  if (base?.size) INFO.push(`${id}: ค่าคงที่ผิดค้างจากข้อก่อน ${base.size} รายการ (ไม่นับในข้อนี้) ${[...base].slice(0, 3).join(" · ")}`);
  try {
    await fn();
    const b0 = base, g0 = invGuard;
    if (b0 && g0) { const left = (await g0(INV_TIDS)).filter((v) => !b0.has(v)); if (left.length) throw new AssertFail(`ข้อนี้ทิ้งค่าคงที่ผิดไว้ (ฟิกซ์เจอร์หรือของจริง): ${fmt(left.slice(0, 4))}`); }
    record(id, name, "PASS", "");
  } catch (e) { record(id, name, "FAIL", e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`); }
  finally { invBase = new Set(); }
};
const group = async (g: string, title: string, need: () => string | null, body: () => Promise<void>) => {
  console.log(`\n── ${g}: ${title} ──`);
  const miss = need();
  if (miss) { record(`${g}-0`, `${title} — ยังไม่สร้าง`, "FAIL", `${NB}: ${miss}`); return; }
  try { await body(); } catch (e) { record(`${g}-X`, "กลุ่มล้มกลางทาง", "FAIL", errMsg(e)); }
};
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const git = (args: string[]) => { try { return execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `a14qc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-a14-";
const EMAIL_PREFIX = "trips-a14-";
const IDN_MARK = "a14qc";
const CTL_PREFIX = "_qc_a14_ctl_";
const MIN = 60_000;
const Z = (s: string) => new Date(s);
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const addMin = (d: Date | string, m: number) => new Date(new Date(d).getTime() + m * MIN);
const addYmd = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : typeof d === "string" ? new Date(d).toISOString() : String(d));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const key = () => `qcA14${hex(8)}`;

// ═══════════════ สเปก (ใบสั่ง §5) ═══════════════
const TM = "src/lib/modules/trips/", AM = "src/lib/modules/agency/";
const QUOTA = TM + "quota.ts", CAP = TM + "capacity.ts", JOBS = TM + "jobs.ts", MJ = "src/lib/platform/minute-jobs.ts";
const TRIPS_A1_FNS = ["setAllotmentInTx", "grantFromBlockInTx", "releaseAllotmentsInTx", "pullAllotmentForCounterInTx", "departureAllotmentsOf", "departuresForBlock", "lockDeparturesInTx", "lockProductForStopSellInTx", "agentAccountAdmits", "runReleaseAllotments"] as const;
const WRAPPERS = ["reserveSeatsInTx", "unreserveSeatsInTx", "holdFromReservedInTx", "unholdToReservedInTx"] as const;
const AGENCY_A1_FNS = ["listAllotmentBlocks", "saveAllotmentBlock", "setDepartureAllotment", "releaseAllotmentNow", "listDepartureAllotments", "agentQuotaSummary", "listAgentStopSells", "createAgentStopSell", "liftAgentStopSell"] as const;
const PERM_A1 = ["agency.quota.view", "agency.quota.edit"] as const;
const EVENT_A1 = "agency.allotment.released";
/** ไฟล์ห้ามแตะ §5.2 (ข้อยกเว้น §10: departures.ts · departure-desk.ts · agency/rates.ts · jobs.ts — อยู่ใน A14_FILES) */
const FORBIDDEN = [...["cancel-departure", "cancel-departure-core", "booking", "state", "money", "refund", "late-payment", "pricing", "pricing-core", "snapshot", "departures-core", "products"].map((f) => `${TM}${f}.ts`),
  ...["rates-core", "accounts", "accounts-core", "identity-core", "tokens"].map((f) => `${AM}${f}.ts`), "src/lib/platform/agent-auth.ts", "src/lib/platform/sellables.ts", "src/lib/platform/basket.ts",
  "src/lib/core/db.ts", "src/lib/core/scope.ts", "src/lib/core/outbox.ts", "scripts/trips-fixture.mts", "scripts/seed-trips-qc.mts"];
const MONEY_TABLES = ["TripMoneyEvent", "TripPaymentDue", "TripRefundRequest", "AgentLedgerEntry", "AgentBalance", "AgentCommission", "AgentCommissionLine", "AgentStatement", "TripBooking"];
/** §2.1 — นิยามที่ต้องได้ (pg_get_constraintdef ปกติรูป) */
const MIG_CHECKS: [string, string, RegExp][] = [
  ["TripHold", "TripHold_allot_check", /\(\(?"qtyAllot" = 0\)?\) = \("allotmentId" IS NULL\)/],
  ["TripHold", "TripHold_agent_check", /"allotmentId" IS NULL[\s\S]*AGENT_HOLD[\s\S]*AGENT_REQUEST[\s\S]*"agentAccountId" IS NOT NULL/],
  ["AgentAllotment", "AgentAllotment_releaseAt_trip_check", /"productKind" <> 'TRIP'[\s\S]*"releaseAt" IS NOT NULL/],
];
const MIG_INDEXES: [string, RegExp][] = [
  ["AgentRequest_holdId_key", /CREATE UNIQUE INDEX "AgentRequest_holdId_key" ON [\w".]*"AgentRequest" USING btree \("holdId"\) WHERE \("holdId" IS NOT NULL\)/],
  ["TripHold_allotmentId_active_idx", /ON [\w".]*"TripHold" USING btree \("allotmentId"\) WHERE \(\("?status"? = 'ACTIVE'(::text)?\) AND \("allotmentId" IS NOT NULL\)\)/],
  ["AgentStopSell_agent_open_idx", /ON [\w".]*"AgentStopSell" USING btree \("tenantId", "agentAccountId"\) WHERE \("liftedAt" IS NULL\)/],
];

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 40 });
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => {
  for (let i = 0; ; i++) {
    try { return (await pool.query<T>(sql, params)).rows; } catch (e) { if (i < 2 && /ECONNRESET|terminat|Connection terminated/i.test(errMsg(e))) { await sleep(1500); continue; } throw e; }
  }
};
type ColRow = { column_name: string; data_type: string; udt_name: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string) => { if (!colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, udt_name, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [t])); return colCache.get(t) ?? []; };
const checkLits = async (table: string, col: string): Promise<string[]> => {
  const rows = await q<{ def: string }>(`SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace WHERE c.contype = 'c' AND n.nspname = current_schema() AND t.relname = $1 ORDER BY c.conname`, [table]);
  for (const r of rows) if (r.def.includes(`"${col}" IN`) || r.def.includes(`"${col}" = ANY`)) { const l = [...r.def.matchAll(/'((?:[^']|'')*)'::/g)].map((m) => m[1]); if (l.length) return l; }
  return [];
};
async function insertSql(table: string, vals: Rec): Promise<{ sql: string; params: unknown[]; id: string }> {
  const c0 = await cols(table); if (!c0.length) throw new AssertFail(`ยังไม่มีตาราง ${table}`);
  const v: Rec = { ...vals }; const names = new Set(c0.map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of c0) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    if (t === "text" || t.startsWith("character")) { const l = await checkLits(table, c.column_name); v[c.column_name] = l[0] ?? `qc${hex(4)}`; continue; }
    v[c.column_name] = ["integer", "bigint", "numeric", "double precision", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? "2027-01-01 00:00:00" : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  return { sql: `INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, params: keys.map((k) => v[k]), id: String(v.id ?? "") };
}
async function insertRow(table: string, vals: Rec): Promise<string> { const s = await insertSql(table, vals); await pool.query(s.sql, s.params); return s.id; }
let TENANT_TABLES: string[] = [];
async function loadTenantTables() {
  TENANT_TABLES = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE' ORDER BY c.table_name`)).map((r) => r.t);
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  if (!TENANT_TABLES.length) await loadTenantTables();
  let pending = TENANT_TABLES.filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } } await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); }
  try { await pool.query(`DELETE FROM "AgentIdentity" WHERE "displayName" LIKE $1`, [`${IDN_MARK}%`]); } catch (e) { console.log(`  ⚠️ ลบตัวตนเอเจนซี่: ${errMsg(e)}`); }
}
async function dropControlTables() { for (const r of await q<{ t: string }>(`SELECT tablename AS t FROM pg_tables WHERE schemaname = current_schema() AND tablename LIKE $1`, [`${CTL_PREFIX}%`])) await pool.query(`DROP TABLE IF EXISTS "${r.t}"`); }
const tenantIds: string[] = [];
const withTimer = async <T,>(p: Promise<T>, ms: number, what: string): Promise<T> => {
  let t: NodeJS.Timeout | undefined;
  try { return await Promise.race([p, new Promise<never>((_, rej) => { t = setTimeout(() => rej(new AssertFail(`${what}: ค้างเกิน ${ms / 1000} วินาที (สงสัย deadlock/รอล็อกไม่จบ)`)), ms); })]); }
  finally { if (t) clearTimeout(t); }
};
const isDeadlock = (r: Rec) => /40P01|deadlock|P2034/i.test(`${String(r.e ?? "")} ${String(r.pg ?? "")} ${String(r.messageTh ?? "")} ${String(r.message ?? "")}`);

// ═══════════════ ค่าคงที่ I1–I12 (§1.2) — คืนรายการที่ผิด (ว่าง = ผ่าน) ═══════════════
const INV_SQL = `
WITH dep AS (SELECT * FROM "TripDeparture" WHERE "tenantId" = ANY($1::text[])),
     al AS (SELECT * FROM "AgentAllotment" WHERE "tenantId" = ANY($1::text[])),
     ho AS (SELECT * FROM "TripHold" WHERE "tenantId" = ANY($1::text[])),
     rq AS (SELECT * FROM "AgentRequest" WHERE "tenantId" = ANY($1::text[]))
SELECT 'I1 '||d.id||' c'||d.capacity||' s'||d.sold||' h'||d.held||' r'||d.reserved AS v FROM dep d WHERE d.sold < 0 OR d.held < 0 OR d.reserved < 0 OR d.sold + d.held + d.reserved > d.capacity
UNION ALL SELECT 'I2 '||d.id||' r'||d.reserved||' Σ'||COALESCE(x.s,0) FROM dep d LEFT JOIN (SELECT "slotId", sum(qty - used - held - "returnedToPublic")::int AS s FROM al WHERE "releasedAt" IS NULL AND "productKind" = 'TRIP' GROUP BY 1) x ON x."slotId" = d.id WHERE d.reserved <> COALESCE(x.s,0)
UNION ALL SELECT 'I3 '||d.id||' h'||d.held||' Σ'||COALESCE(x.s,0) FROM dep d LEFT JOIN (SELECT "departureId", sum("qtyPublic" + "qtyAllot")::int AS s FROM ho WHERE status = 'ACTIVE' GROUP BY 1) x ON x."departureId" = d.id WHERE d.held <> COALESCE(x.s,0)
UNION ALL SELECT 'I4 '||a.id||' h'||a.held||' Σ'||COALESCE(x.s,0) FROM al a LEFT JOIN (SELECT "allotmentId", sum("qtyAllot")::int AS s FROM ho WHERE status = 'ACTIVE' AND "allotmentId" IS NOT NULL GROUP BY 1) x ON x."allotmentId" = a.id WHERE a.held <> COALESCE(x.s,0)
UNION ALL SELECT 'I6 '||a.id FROM al a WHERE a."releasedAt" IS NOT NULL AND a.used + a.held + a."returnedToPublic" + COALESCE(a."releasedQty", -999) <> a.qty
UNION ALL SELECT 'I7 '||h.id FROM ho h LEFT JOIN al a ON a.id = h."allotmentId"
  WHERE (h."qtyAllot" > 0) <> (h."allotmentId" IS NOT NULL)
     OR ((h."allotmentId" IS NOT NULL OR h.purpose IN ('AGENT_HOLD','AGENT_REQUEST')) AND h."agentAccountId" IS NULL)
     OR (h."allotmentId" IS NOT NULL AND (a.id IS NULL OR a."agentAccountId" <> h."agentAccountId" OR a."slotId" <> h."departureId"))
UNION ALL SELECT 'I9a '||r.id FROM rq r LEFT JOIN ho h ON h.id = r."holdId" WHERE r.kind = 'BOOKING' AND r.status = 'PENDING' AND NOT (h.status = 'ACTIVE' AND h.purpose = 'AGENT_REQUEST')
UNION ALL SELECT 'I9b '||h.id FROM ho h WHERE h.status = 'ACTIVE' AND h.purpose = 'AGENT_REQUEST' AND NOT EXISTS (SELECT 1 FROM rq r WHERE r."holdId" = h.id AND r.status = 'PENDING')
UNION ALL SELECT 'I10 '||a.id FROM al a LEFT JOIN dep d ON d.id = a."slotId" WHERE a."productKind" = 'TRIP' AND (d.id IS NULL OR d."tenantId" <> a."tenantId" OR d."unitId" <> a."unitId" OR d."productId" <> a."productId" OR d."localDate" <> a."slotDate")
UNION ALL SELECT 'I11 '||a.id FROM al a LEFT JOIN dep d ON d.id = a."slotId" WHERE a."productKind" = 'TRIP' AND (a."releaseAt" IS NULL OR a."releaseAt" > d."startsAt")
UNION ALL SELECT 'I12 '||r.id FROM rq r JOIN ho h ON h.id = r."holdId" WHERE r.status = 'APPROVED' AND h.status = 'ACTIVE'
  AND (h.purpose <> 'AGENT_HOLD' OR r.qty <> h."qtyPublic" + h."qtyAllot" OR r."slotId" <> h."departureId" OR r."agentAccountId" <> h."agentAccountId")
LIMIT 500`;
const invViol = async (tids: string[]): Promise<string[]> => (await q<{ v: string }>(INV_SQL, [tids])).map((r) => r.v);
invGuard = invViol;
type Sample = { n: number; viol: string[] };
function sampler(tids: string[]): () => Promise<Sample> {
  let stop = false; const viol = new Set<string>(); let n = 0;
  const loop = (async () => { while (!stop) { try { for (const v of await invViol(tids)) viol.add(v); n++; } catch { await sleep(5); } } })();
  return async () => { stop = true; await loop; return { n, viol: [...viol] }; };
}

let exitCode = 1;
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers(); await dropControlTables();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  // ── โมดูล ──
  const TRI = await tryImport("@/lib/modules/trips");
  const AGI = await tryImport("@/lib/modules/agency");
  const AGE = existsSync(join(ROOT, AM + "entry.ts")) ? await tryImport("@/lib/modules/agency/entry") : { mod: null, err: "ไม่มี entry.ts" };
  const CCORE = await tryImport("@/lib/modules/trips/capacity-core");
  // H7 (มติ §11): primitive ภายใน — import ระดับไฟล์ (ไม่ผ่าน index.ts) · convertCoreTx(allowAllot) · returnAllotSeatsInTx · SQL ครึ่งฝั่งรอบที่ quota.ts ใช้ (กลุ่ม RS ย้ายจาก t0.4)
  const CAPF = await tryImport("@/lib/modules/trips/capacity");
  const QF = await tryImport("@/lib/modules/trips/quota");
  const SETI = await tryImport("@/lib/core/settings");
  const DBI = await tryImport("@/lib/core/db");
  const PERMI = await tryImport("@/lib/core/permissions");
  const quotaBuilt = existsSync(join(ROOT, QUOTA));
  const tf = (n: string): AnyFn | null => (typeof TRI.mod?.[n] === "function" ? (TRI.mod[n] as AnyFn) : null);
  const af = (n: string): AnyFn | null => (typeof AGI.mod?.[n] === "function" ? (AGI.mod[n] as AnyFn) : null);
  /** งานสร้างจากแม่แบบ: facade agency ก่อน · ไม่มี ⇒ agency/entry.ts (ใบ §5.2: ฟังก์ชันอยู่ entry.ts · facade "ต่อท้ายบล็อก" — ใบไม่ระบุว่าส่งออกทาง facade · wo-notes) */
  const materializeFn = (): AnyFn | null => af("runMaterializeAllotments"); // H4 (มติ §11): ส่งออกทาง agency/index.ts เท่านั้น (รอบ 1 ตัดทาง entry.ts ออก)
  void AGE;
  const T = (n: string): AnyFn => { const f = tf(n); if (!f) throw new AssertFail(`${NB}: facade trips ไม่มี ${n}`); return f; };
  const AG = (n: string): AnyFn => { const f = af(n); if (!f) throw new AssertFail(`${NB}: facade agency ไม่มี ${n}`); return f; };
  const S = (n: string): AnyFn => { const f = SETI.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`settings ไม่มี ${n}`); return f as AnyFn; };
  /** ผลเป็น array (ตัวอ่าน) ⇒ { ok: true, value } · ไม่ใช่ object ⇒ { ok: "NONE" } · throw ⇒ { ok: "THROW" } */
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return Array.isArray(r) ? { ok: true, value: r } : asRec(r) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e), pg: String((e as { code?: unknown }).code ?? "") }; } };
  const tcall = (n: string, ...a: unknown[]) => call(T(n), ...a);
  const acall = async (n: string, ...a: unknown[]) => { const r = await call(AG(n), ...a); if (r.ok === false) AG_FAILS.push({ fn: n, r }); return r; };
  /** ฟังก์ชัน *InTx ใน tx ของข้อสอบ (tenantDb) · CapacityAbort ⇒ {ok:false, code, details, thrown} · อื่น ⇒ THROW */
  const inTx = async (tenantId: string, unitId: string, body: (tx: unknown) => Promise<unknown>): Promise<Rec> => {
    const td = DBI.mod?.tenantDb; if (typeof td !== "function") throw new AssertFail(`โหลด tenantDb ไม่ได้ (${DBI.err.slice(0, 80)})`);
    const db = R((td as AnyFn)({ tenantId, unitId }));
    const tr = db.$transaction as ((f: (tx: unknown) => Promise<unknown>, o?: Rec) => Promise<unknown>) | undefined;
    if (typeof tr !== "function") throw new AssertFail("tenantDb ไม่มี $transaction");
    try { const r = await tr.call(db, body, { timeout: 60_000, maxWait: 60_000 }); return asRec(r) ?? { ok: true, value: r }; }
    catch (e) { const x = e as { code?: unknown; details?: unknown; name?: unknown }; return x.name === "CapacityAbort" || (typeof x.code === "string" && /^[A-Z_]+$/.test(x.code) && !/^P\d/.test(x.code)) ? { ok: false, code: x.code, details: x.details, thrown: true } : { ok: "THROW", e: errMsg(e), pg: String(x.code ?? "") }; }
  };
  const txFn = (n: string, tenantId: string, unitId: string, ctx: Rec, input: Rec) => inTx(tenantId, unitId, (tx) => T(n)(tx, ctx, input) as Promise<unknown>);
  const V = (r: Rec, what: string): Rec => { ok(r.ok === true, `${what}: ${fmt(r)}`); return R(r.value ?? r); };
  const reasonOf = (r: Rec) => R(r.details).reason ?? r.reason;
  const codeR = (r: Rec, code: string | string[], what: string, reason?: string) => {
    const cs = Array.isArray(code) ? code : [code];
    ok(r.ok === false && cs.includes(String(r.code)), `${what}: ต้อง ${cs.join("|")} ได้ ${fmt(r)}`);
    if (reason) eq(reasonOf(r), reason, `${what}: reason`);
  };
  /** AgencyFail ของบริการร้าน (H5 · มติ §11 รัดรอบ 1): code ∈ AGENCY_ERROR_CODES เสมอ · x อยู่ในรายการ ⇒ code = x · ไม่อยู่ (SOLD_OUT · BELOW_USED · BLOCK_OVERLAP …) ⇒ reason = x และ code ≠ x */
  const AG_CODES = (): string[] => { const c = AGI.mod?.AGENCY_ERROR_CODES; if (!Array.isArray(c) || !c.length) throw new AssertFail("facade agency ไม่ส่งออก AGENCY_ERROR_CODES"); return c.map(String); };
  const failIs = (r: Rec, x: string, what: string) => {
    ok(r.ok === false, `${what}: ต้องล้ม ${x} ได้ ${fmt(r)}`);
    ok(AG_CODES().includes(String(r.code)), `${what}: code ${fmt(r.code)} ไม่อยู่ใน AGENCY_ERROR_CODES (H5) · ${fmt(r)}`);
    if (AG_CODES().includes(x)) eq(r.code, x, `${what}: code`); else { eq(r.reason, x, `${what}: reason (H5 · เหตุอยู่ที่ reason เท่านั้น)`); ok(r.code !== x, `${what}: code = ${x}`); }
  };
  /** รูปผลแบบตรึงชุดคีย์ (H6 · รัดเฉพาะรูป) */
  const keysAre = (v: unknown, keys: string[], what: string) => eq(Object.keys(R(v)).sort(), [...keys].sort(), `${what}: ชุดคีย์ (H6)`);
  const AG_FAILS: { fn: string; r: Rec }[] = [];
  const par = async (fs: (() => Promise<Rec>)[]): Promise<Rec[]> => Promise.all(fs.map((f) => f().catch((e) => ({ ok: "THROW", e: errMsg(e) }) as Rec)));
  /** ผลของงาน (runReleaseAllotments/runExpireHolds/runMaterializeAllotments) ไม่มีช่อง ok ⇒ นับว่าสำเร็จถ้าไม่ throw */
  const JV = (r: Rec, what: string): Rec => { ok(r.ok !== "THROW" && r.ok !== "NONE" && r.ok !== false, `${what}: ${fmt(r)}`); return r; };
  const noThrow = (rs: Rec[], what: string, allowed: string[] = []) => {
    const bad = rs.filter((r) => r.ok !== true && r.ok !== undefined && !(r.ok === false && allowed.includes(String(r.code))));
    ok(!rs.some(isDeadlock), `${what}: มี 40P01/deadlock ${fmt(rs.filter(isDeadlock).slice(0, 2))}`);
    ok(bad.length === 0, `${what}: ผลนอกที่ยอม ${fmt(bad.slice(0, 3))}`);
  };

  // ═══════════════ PC ตัวควบคุม (เขียวก่อนมีงาน) ═══════════════
  console.log("\n── PC: ตัวควบคุม ──");
  const CTL = `${CTL_PREFIX}${STAMP}`;
  let ctlErr = "";
  try { await pool.query(`CREATE TABLE "${CTL}" (id text PRIMARY KEY, n int NOT NULL DEFAULT 0)`); } catch (e) { ctlErr = errMsg(e); }
  await st("PC-1", "[db] ฐาน qc-trips ต่อได้ · ตาราง AgentAllotment/AgentRequest/AgentStopSell/AgentAllotmentBlock/TripHold มี · สร้างตารางควบคุมได้", async () => {
    for (const t of ["AgentAllotment", "AgentRequest", "AgentStopSell", "AgentAllotmentBlock", "TripHold", "AgentAccount"]) ok((await cols(t)).length > 0, `ไม่มีตาราง ${t}`);
    ok(!ctlErr, `ตารางควบคุม: ${ctlErr}`);
  });
  await st("PC-2", "[pure] ตัวอย่างคิดมือ §4.4 คิดซ้ำจากสูตร (ก ข้อ 0–5 · ข ข้อ 0–3ง · ช) — ตารางของข้อ EX ไม่ได้พิมพ์ผิด", () => {
    const pub = (c: number, s: number, h: number, r: number) => c - s - h - r;
    eq([pub(24, 0, 0, 10), pub(24, 6, 0, 10), pub(24, 6, 6, 4), pub(24, 12, 0, 4), pub(24, 15, 0, 4), pub(24, 15, 0, 0)], [14, 8, 8, 8, 5, 9], "ก public");
    eq([10 - 6 - 0 - 0, 6 + 0 + 0 + 4], [4, 10], "ก releasedQty · I6");
    eq([pub(24, 4, 0, 10), pub(24, 4, 3, 7), pub(24, 4, 3, 0), pub(24, 4, 0, 0), pub(24, 4, 0, 10)], [10, 10, 17, 20, 10], "ข public");
    eq([pub(24, 3, 0, 10), pub(24, 3, 13, 8)], [11, 0], "ช");
    eq(Z("2026-11-12T00:00:00+07:00").toISOString(), "2026-11-11T17:00:00.000Z", "releaseAt ก");
  });
  await st("PC-3", "[db] ตัวตรวจค่าคงที่จับค่าผิดได้: แถวโควตาที่ reserved ของรอบไม่ตรง Σ (I2) · hold qtyAllot > 0 ไม่มี allotmentId (I7) · ตารางชั่วคราวไม่ใช่ตารางจริง ⇒ ใช้ร้านชั่วคราวแล้วลบทิ้ง", async () => {
    const t = rid("pc"); const u = rid("pu"); const p = rid("pp"); const o = rid("po"); const d = rid("pd");
    try {
      await insertRow("Tenant", { id: t, name: "a14 ตัวควบคุม", slug: `${SLUG}${STAMP}-pc`, updatedAt: new Date() });
      await insertRow("BusinessUnit", { id: u, tenantId: t, type: "TRIPS", name: "pc", slug: `${SLUG}pc-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
      await insertRow("TripProduct", { id: p, tenantId: t, unitId: u, slug: `a14qc-pc-${STAMP}`, productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: "{}", body: "{}", currency: "THB", deepDive: false, crossBorder: false, updatedAt: new Date() });
      await insertRow("TripOption", { id: o, tenantId: t, unitId: u, productId: p, name: "{}", durationMin: 60, sortOrder: 1, active: true, updatedAt: new Date() });
      await insertRow("TripDeparture", { id: d, tenantId: t, unitId: u, productId: p, optionId: o, localDate: "2027-05-01", startsAt: BKK("2027-05-01", "08:00"), endsAt: BKK("2027-05-01", "16:00"), status: "OPEN", capacity: 20, sold: 0, held: 0, reserved: 5, cutoffAt: BKK("2027-05-01", "07:00"), version: 0, updatedAt: new Date() });
      await insertRow("AgentAllotment", { id: rid("pa"), tenantId: t, agentAccountId: rid("pacc"), productKind: "TRIP", slotId: d, unitId: u, productId: p, slotDate: "2027-05-01", qty: 3, releaseAt: BKK("2027-04-29", "00:00"), updatedAt: new Date() });
      const v = await invViol([t]); ok(v.some((x) => x.startsWith("I2 ")), `ไม่จับ I2: ${fmt(v)}`);
      await q(`UPDATE "TripDeparture" SET reserved = 3 WHERE id = $1`, [d]); eq(await invViol([t]), [], "หลังแก้ = ว่าง");
    } finally { await cleanupTenants([t]); }
  });
  await st("PC-4", "[db] ล็อกสลับลำดับบนตารางควบคุม ⇒ Postgres ตอบ 40P01 (ตัวตรวจ deadlock ของพายุมองเห็นได้จริง)", async () => {
    ok(!ctlErr, ctlErr); await pool.query(`INSERT INTO "${CTL}" (id) VALUES ('a'), ('b')`);
    const a = await pool.connect(), b = await pool.connect(); const codes: string[] = [];
    try {
      await a.query("BEGIN"); await b.query("BEGIN");
      await a.query(`SELECT 1 FROM "${CTL}" WHERE id = 'a' FOR UPDATE`); await b.query(`SELECT 1 FROM "${CTL}" WHERE id = 'b' FOR UPDATE`);
      const pa = a.query(`SELECT 1 FROM "${CTL}" WHERE id = 'b' FOR UPDATE`).then(() => "ok", (e) => String((e as { code?: string }).code)); await sleep(150);
      const pb = b.query(`SELECT 1 FROM "${CTL}" WHERE id = 'a' FOR UPDATE`).then(() => "ok", (e) => String((e as { code?: string }).code));
      codes.push(...(await withTimer(Promise.all([pa, pb]), 20_000, "PC-4")));
    } finally { await a.query("ROLLBACK").catch(() => undefined); await b.query("ROLLBACK").catch(() => undefined); a.release(); b.release(); }
    ok(codes.includes("40P01") && isDeadlock({ pg: "40P01" }), `ไม่เห็น 40P01: ${codes.join(",")}`);
  });
  await st("PC-5", "ℹ️ scope: [code] ตัวช่วยเลน trips-lane-a14 ปฏิเสธไฟล์ห้ามแตะ/รอบ a2/จอ + เกินงบ (ตัวควบคุมในตัว)", () => scopeInfo("PC-5", () => ok(a14ControlOk(ROOT), "a14ControlOk = false")));
  await st("PC-6", "[service] ของเดิมที่ข้อสอบใช้มีครบ: placeHold releaseHold convertHold extendHold getAvailability runExpireHolds cancelDeparture decideBelowMin cancelDepartureWithBookings setDepartureCapacity · settings applyTemplate/setSettings · tenantDb", () => {
    for (const n of ["placeHold", "releaseHold", "convertHold", "extendHold", "getAvailability", "runExpireHolds", "cancelDeparture", "decideBelowMin", "cancelDepartureWithBookings", "setDepartureCapacity"]) ok(tf(n), `trips ไม่มี ${n} (${TRI.err.slice(0, 80)})`);
    S("applyTemplate"); S("setSettings"); ok(typeof DBI.mod?.tenantDb === "function", "tenantDb");
  });

  // ═══════════════ S ขอบเขต / กติกาโค้ด ═══════════════
  console.log("\n── S: ขอบเขตไฟล์ · งบ · กติกาโค้ด (§5.1 §5.2 §1.9 §10) ──");
  const tip = git(["rev-parse", "--verify", "-q", "session/trips"]).trim();
  const BASE = git(["merge-base", "HEAD", "session/trips"]).trim() || tip;
  const same = (f: string) => !!tip && git(["diff", "--name-only", tip, "--", f]).trim() === "" && git(["ls-files", "--others", "--exclude-standard", "--", f]).trim() === "" && git(["ls-files", "--", f]).trim() !== "";
  const changedFiles = (paths: string[]) => [...new Set([...git(["diff", "--name-only", BASE, "--", ...paths]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard", "--", ...paths]).split("\n")].filter(Boolean))]
    .filter((f) => !same(f) && !fromMainMerge(ROOT, f) && !changedOnlyByMainMerge(ROOT, BASE, f) && !fromT19Lane(ROOT, f) && !fromT16bLane(ROOT, f)); /* union (ORACLE-EDIT T1.9b รอบ 6 · รวมฐาน e81a24918): + fromT16bLane ของ T1.6b1 */ // ORACLE-EDIT T1.9b รอบ 2: + fromT19Lane (แบบเดียวกับชุดอื่น)
  const numstat = (f: string): [number, number] => {
    const ns = git(["diff", "--numstat", BASE, "--", f]).trim().split(/\s+/);
    if (ns[0]) return [Number(ns[0]), Number(ns[1] || 0)];
    return existsSync(join(ROOT, f)) && git(["ls-files", "--", f]).trim() === "" ? [read(f).split("\n").length, 0] : [0, 0];
  };
  const src = (f: string) => stripComments(read(f));
  const srcFiles = (dir: string): string[] => { const d = join(ROOT, dir); return existsSync(d) ? readdirSync(d, { recursive: true }).map(String).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => `${dir}/${f}`) : []; };
  await st("S-1", `ℹ️ scope: [code] ไฟล์ที่แตะ (prisma/ src/ scripts/) ⊆ ตาราง §5.2 รอบ a1 + ข้อยกเว้น §10 + ข้อสอบ ORACLE-EDIT · งบต่อกลุ่ม (เทียบ merge-base ${BASE.slice(0, 9)})`, () => scopeInfo("S-1", () => {
    ok(BASE, "ไม่มี session/trips"); ok(a14ControlOk(ROOT), "ตัวควบคุมตัวช่วยเลน"); ok(t16bControlOk(ROOT), "ตัวควบคุมตัวช่วยเลน t16b (ORACLE-EDIT T1.6b1 รอบ 2)");
    // ORACLE-EDIT A1.4a2 รอบ 1 (แผนข้อ 1 · มติ §15): หลังรวม a1 ฐาน merge-base = หลัง a1 ⇒ ไฟล์ในตาราง a2 วัดด้วยงบ a2 (A14A2_FILES) · ไฟล์ a1 อย่างเดียววัดด้วยงบ a1 เดิม · นอกทั้งสองตาราง ⇒ แดงเหมือนเดิม
    ok(a14a2ControlOk(ROOT), "ตัวควบคุมตัวช่วยเลน a2");
    const a2Files = new Set(A14A2_FILES.flatMap(([fs]) => [...fs]));
    const allowed = new Set([...A14_FILES.flatMap(([fs]) => [...fs]), ...a2Files]);
    const bad = changedFiles(["prisma", "src", "scripts", "next.config.ts"]).filter((f) => !allowed.has(f) && !A14_ORACLE.includes(f));
    ok(bad.length === 0, `แตะไฟล์นอกขอบเขต: ${bad.slice(0, 6).join(", ")}`);
    const rows = [...A14A2_FILES.map((r) => [...r, "a2"] as const), ...A14_FILES.map((r) => [r[0].filter((f) => !a2Files.has(f)), r[1], r[2], "a1"] as const).filter(([fs]) => fs.length)];
    for (const [fs, maxDel, maxAdd, tb] of rows) { let a = 0, d = 0; for (const f of fs) { if (same(f) || fromT16bLane(ROOT, f) /* ORACLE-EDIT T1.6b1 รอบ 2 (ผู้คุม) · รวมฐานโดยผู้เขียนข้อสอบ A1.4a2: ไฟล์ของ b1 ในงบ §8.1 (fromT16bLane · เกินงบ/นอกตาราง ⇒ ยังนับ) */) continue; const [x, y] = numstat(f); a += x; d += y; } ok(a <= maxAdd && d <= maxDel, `${fs.join("+")}: +${a} −${d} (จำกัด ${tb} +${maxAdd} −${maxDel})`); }
  }));
  await st("S-2", "ℹ️ scope: [code] ตัวช่วยเลน trips-lane-a14 ส่งออกตาราง A14_FILES (ใช้ตารางเดียวกับข้อสอบนี้) · รายชื่อ ORACLE มีข้อสอบนี้ + ทุกชุดใน §2.3", () => scopeInfo("S-2", () => {
    ok(A14_ORACLE.includes("scripts/qc-trips-a1.4a1.mts"), "ไม่มีข้อสอบนี้");
    for (const f of ["scripts/qc-trips-t0.1.mts", "scripts/qc-trips-t0.4.mts", "scripts/qc-trips-a1.1.mts", "scripts/qc-trips-a1.3.mts", "scripts/fitness.mts"]) ok(A14_ORACLE.includes(f), `ขาด ${f}`);
    ok(A14_FILES.some(([fs]) => fs.includes(A14_MIGRATION)), "ไม่มี migration ในตาราง");
  }));
  await st("S-3", "ℹ️ scope: [code] ไฟล์ห้ามแตะ §5.2 (cancel-departure · booking · state · money · refund · late-payment · pricing* · snapshot · departures-core · products · agency accounts/rates-core/identity/tokens · platform agent-auth/sellables/basket · core db/scope/outbox · core/settings/** · ฟิกซ์เจอร์) ไม่เปลี่ยน", () => scopeInfo("S-3", () => {
    ok(t16bControlOk(ROOT), "ตัวควบคุมตัวช่วยเลน t16b (ORACLE-EDIT T1.6b1 รอบ 2)");
    const bad = changedFiles([...FORBIDDEN, "src/lib/core/settings", "src/app", "src/components", "src/messages"]); ok(bad.length === 0, `แตะ: ${bad.slice(0, 6).join(", ")}`);
  }));
  await st("S-4", `[code] migration ${A14_MIGRATION}: มี 6 คำสั่งของ §2.1 ครบ · ไม่มี ADD COLUMN/DROP/NOT VALID/CONCURRENTLY · ไม่มี migration อื่นใหม่ (ℹ️ scope: ส่วน migration อื่นเป็นข้อมูล)`, async () => {
    const s = read(A14_MIGRATION); ok(s, `${NB}: ยังไม่มี ${A14_MIGRATION}`);
    const body = s.replace(/--[^\n]*/g, "").replace(/\s+/g, " ");
    for (const n of ["TripHold_allot_check", "TripHold_agent_check", "AgentAllotment_releaseAt_trip_check", "AgentRequest_holdId_key", "TripHold_allotmentId_active_idx", "AgentStopSell_agent_open_idx"]) ok(body.includes(`"${n}"`), `ไม่มี ${n}`);
    ok(/CREATE UNIQUE INDEX "AgentRequest_holdId_key" ON "AgentRequest"\s*\("holdId"\) WHERE "holdId" IS NOT NULL/.test(body), "AgentRequest_holdId_key ไม่ตรง §2.1");
    ok(!/ADD COLUMN|DROP |NOT VALID|CONCURRENTLY|ALTER COLUMN/i.test(body), "มีคำสั่งนอก §2.1");
    await scopeInfo("S-4", () => { const mig = changedFiles(["prisma/migrations"]).filter((f) => f !== A14_MIGRATION); eq(mig, [], "migration อื่น"); }); // scope-cleanup: migration อื่นที่ต่างจาก merge-base = ข้อมูล
  });
  await st("S-5", "[code] เจ้าของคำสั่งตัวนับโควตา (§5.1 · Q-9): INSERT/UPDATE \"AgentAllotment\" + INSERT/UPDATE \"AgentRequest\" มีเฉพาะ trips/quota.ts · ไม่มี ORM agentAllotment/agentRequest .create/.update* ทั้ง src/ · หัว quota.ts มีข้อห้ามแบบ capacity.ts:5–14", () => {
    ok(quotaBuilt, `${NB}: ไม่มี ${QUOTA}`);
    const qs = src(QUOTA); ok(/(INSERT INTO|UPDATE)\s+"AgentAllotment"/.test(qs), `${NB}: quota.ts ยังไม่มีคำสั่งตัวนับโควตา`);
    const bad: string[] = [];
    for (const f of srcFiles("src")) {
      const s = src(f);
      if (f !== QUOTA && /(INSERT\s+INTO|UPDATE)\s+"Agent(Allotment|Request)"/.test(s)) bad.push(`${f}: SQL`);
      if (/\bagent(Allotment|Request)\s*\.\s*(create|createMany|update|updateMany|upsert)\s*\(/.test(s)) bad.push(`${f}: ORM`);
    }
    ok(bad.length === 0, bad.slice(0, 5).join(" · "));
    const head = read(QUOTA).slice(0, 2500); ok(/AgentAllotment/.test(head) && /AgentRequest/.test(head) && /AgentAccount/.test(head) && /AgentStopSell/.test(head) && /🔴/.test(head), "หัว quota.ts ไม่มีตาราง §5.1/ข้อห้าม");
    ok(!/from\s*["']@\/lib\/core\/(db|settings|rate-limit-db|ops)["']/.test(qs) && !/\b(tenantDb|resolveSettings\w*)\s*\(|\bprisma\./.test(qs), "quota.ts import/เรียกของต้องห้าม (ด่าน capacity.ts:5–14)");
  });
  await st("S-6", "[code] คำสั่งฝั่งโควตา (D.0): ทุก UPDATE \"AgentAllotment\" มี \"tenantId\" + เงื่อนไขกันเกิน/สถานะใน WHERE + RETURNING + expectRows หลังคำสั่ง · quota.ts ไม่มี UPDATE \"TripDeparture\" (ฝั่งรอบใช้ SQL ของ capacity.ts · §4.2)", () => {
    ok(quotaBuilt, `${NB}: ไม่มี ${QUOTA}`);
    const s = src(QUOTA); const bad: string[] = []; let n = 0;
    for (const m of s.matchAll(/UPDATE\s+"AgentAllotment"\s+SET([\s\S]*?)`/g)) {
      n++; const body = m[1]; const where = body.split(/\bWHERE\b/i)[1] ?? ""; const end = (m.index ?? 0) + m[0].length; const after = s.slice(end, end + 320);
      if (!/"tenantId"/.test(where)) bad.push("WHERE ไม่มี tenantId");
      if (!/RETURNING/i.test(where)) bad.push("ไม่มี RETURNING");
      if (!/(<=|>=|IS NULL|"releasedAt")/.test(where)) bad.push("WHERE ไม่มีเงื่อนไข");
      if (!/expectRows\s*\(|\.length\s*(!==|===|<|>)/.test(after)) bad.push("ไม่ตรวจจำนวนแถว");
    }
    ok(n >= 4, `${NB}: พบ UPDATE "AgentAllotment" แค่ ${n} (ต้องมี ถือ/ปล่อย/คืน/ตั้ง)`);
    ok(!/UPDATE\s+"TripDeparture"/.test(s), "quota.ts เขียน TripDeparture เอง");
    ok(bad.length === 0, [...new Set(bad)].join(" · "));
  });
  await st("S-7", "[code] §1.9 เลิกส่งออกสี่ตัวห่อครึ่งฝั่งรอบจาก facade trips (ตรวจทั้ง index.ts และโมดูลที่โหลด) · ไม่มีใครนอก src/lib/modules/trips/ อ้างชื่อ", () => {
    const idx = src(TM + "index.ts");
    const still = WRAPPERS.filter((n) => new RegExp(`\\b${n}\\b`).test(idx) || tf(n));
    ok(still.length === 0, `${NB}: ยังส่งออก ${still.join(", ")}`);
    const out = srcFiles("src").filter((f) => !f.startsWith(TM) && WRAPPERS.some((n) => new RegExp(`\\b${n}\\b`).test(src(f))));
    eq(out, [], "ผู้อ้างนอก modules/trips");
  });
  await st("S-8", "[code] capacity.ts: ด่าน :948 (release ปฏิเสธ qtyAllot > 0) ถูกลบ · ด่าน :871 (convertCoreTx · ทางที่ส่งออก) :1160 (reserveInTx) parseCtx AGENT holdShapeError AGENT ยังอยู่", () => {
    const c = src(CAP); ok(c, "ไม่มี capacity.ts");
    const rel = c.slice(c.indexOf("export async function releaseCoreTx"), c.indexOf("export async function releaseHoldInTx"));
    ok(rel.length > 0, "หา releaseCoreTx ไม่เจอ");
    ok(!/qtyAllot\s*>\s*0\)?\s*throw new CapacityAbort\("STATE_CONFLICT",\s*\{\s*reason:\s*"AGENCY_NOT_ENABLED"/.test(rel), `${NB}: ด่าน :948 ยังอยู่ใน releaseCoreTx`);
    const conv = c.slice(c.indexOf("export async function convertCoreTx"), c.indexOf("export async function convertHoldInTx"));
    ok(/AGENCY_NOT_ENABLED/.test(conv) && /allowAllot/.test(conv), "convertCoreTx: ต้องคงด่าน AGENCY_NOT_ENABLED และมีพารามิเตอร์ภายใน allowAllot");
    const res = c.slice(c.indexOf("export async function reserveInTx"), c.indexOf("export async function acquireHoldCapInTx"));
    ok(/qtyAllot\s*>\s*0\)\s*throw new CapacityAbort\("FORBIDDEN",\s*\{\s*reason:\s*"AGENCY_NOT_ENABLED"/.test(res), "reserveInTx ด่าน :1160 หาย");
    ok(/kind === "AGENT"\) return sellFail\("FORBIDDEN", \{ reason: "AGENCY_NOT_ENABLED" \}\)/.test(c), "parseCtx ด่าน AGENT หาย");
  });
  await st("S-9", "[code] งาน: trips/jobs.ts runReleaseAllotments ใช้ md5(id ‖ ช่วง) · LIMIT 200 · ชุดข้าม skip · reportFailures · อ่าน AgentAccount ก่อนเปิด tx · minute-jobs ลง \"agency.releaseAllotments\" everyMinutes 15 เรียกคืนก่อนสร้าง", () => {
    const j = src(JOBS); const i = j.indexOf("export async function runReleaseAllotments"); ok(i >= 0, `${NB}: jobs.ts ไม่มี runReleaseAllotments`);
    const body = j.slice(i, i + 6000).split(/\nexport async function /)[0];
    ok(/md5\(/.test(body) && /LIMIT\s+\$?\{?[A-Z_]*\}?|LIMIT 200/.test(body) && /skip/.test(body) && /reportFailures\(/.test(body), "md5/LIMIT/skip/reportFailures ไม่ครบ");
    ok(/"CANCELLED"|'CANCELLED'/.test(body) && /CLOSED/.test(body), "ไม่เก็บรอบ CANCELLED/บัญชี CLOSED");
    const m = src(MJ); const k = m.indexOf(`"agency.releaseAllotments"`); ok(k >= 0, `${NB}: minute-jobs ไม่มี agency.releaseAllotments`);
    const blk = m.slice(k, k + 1200); ok(/everyMinutes:\s*15\b/.test(blk), "ไม่ใช่ 15 นาที");
    const a = blk.indexOf("runReleaseAllotments"), b = blk.indexOf("runMaterializeAllotments"); ok(a >= 0 && b > a, "ต้องเรียก runReleaseAllotments ก่อน runMaterializeAllotments");
  });
  await st("S-10", "[code] agency/rates.ts admit เรียก agentAccountAdmits (บรรทัดเดียว ±2) · trips ไม่ import agency (เส้น agency→trips เท่านั้น) · agency ไม่เขียนตารางตัวนับเอง", () => {
    const r = src(AM + "rates.ts"); ok(/agentAccountAdmits\s*\(/.test(r), `${NB}: rates.ts ยังไม่เรียก agentAccountAdmits`);
    ok(!/const admit = \(a: \{ status: string; unitIds: string\[\] \}\) => a\.status === "ACTIVE"/.test(r), "ยังมีกฎ admit แบบเดิม");
    const tImp = srcFiles("src/lib/modules/trips").filter((f) => /from\s*["']@\/lib\/modules\/agency/.test(src(f))); eq(tImp, [], "trips import agency");
    const aw = srcFiles("src/lib/modules/agency").filter((f) => /(INSERT INTO|UPDATE)\s+"(TripDeparture|TripHold|AgentAllotment|AgentRequest)"/.test(src(f))); eq(aw, [], "agency เขียนตารางตัวนับ");
  });
  await st("S-11", "[code] สิทธิ์ §5.7: agency.quota.view + agency.quota.edit ลงบล็อก agency (ป้ายไทย · โมดูล agency) · event §5.8 agency.allotment.released ลง 3 ทะเบียน (ป้ายไทย)", async () => {
    const P = PERMI.mod; const isKey = P?.isPermissionKey as ((k: string) => boolean) | undefined, label = P?.permissionLabel as ((k: string) => string) | undefined, mod = P?.moduleOfPermissionKey as ((k: string) => string) | undefined;
    ok(isKey && label && mod, "โหลด permissions ไม่ได้");
    const miss = PERM_A1.filter((k) => !isKey!(k) || !/[฀-๿]/.test(String(label!(k) ?? "")) || mod!(k) !== "agency"); ok(miss.length === 0, `${NB}: สิทธิ์ยังไม่ลง ${miss.join(", ")}`);
    const cons = src("src/lib/outbox-consumers.ts"); const ae = asArr((await tryImport("@/lib/automation/labels")).mod?.AUTOMATION_EVENTS), we = asArr((await tryImport("@/lib/webhooks/labels")).mod?.WEBHOOK_EVENTS);
    const bad: string[] = [];
    if (!cons.includes(`"${EVENT_A1}"`)) bad.push("consumer");
    const a = ae.find((x) => x.value === EVENT_A1); if (!a || !/[฀-๿]/.test(String(a.label))) bad.push("automation");
    if (!we.some((x) => x.value === EVENT_A1)) bad.push("webhook");
    ok(bad.length === 0, `${NB}: ${EVENT_A1} ขาด ${bad.join(", ")}`);
  });
  await st("S-12", "[code] facade trips มีบล็อก \"// TRIPS A1.4 ▸\" ส่งออกฟังก์ชัน a1 ของ §5.3 ครบ · agency facade ส่งออกบริการร้าน §5.4 ครบ · ไม่มี export *", () => {
    const idx = read(TM + "index.ts"); ok(/\/\/ TRIPS A1\.4 ▸/.test(idx), `${NB}: ไม่มีบล็อก TRIPS A1.4 ใน trips/index.ts`);
    const mt = TRIPS_A1_FNS.filter((n) => !tf(n)), ma = AGENCY_A1_FNS.filter((n) => !af(n));
    ok(mt.length + ma.length === 0, `${NB}: trips ขาด ${mt.join(",")} · agency ขาด ${ma.join(",")}`);
    ok(!/export\s+\*\s+from/.test(src(TM + "index.ts")) && !/export\s+\*\s+from/.test(src(AM + "index.ts")), "export *");
  });

  // ═══════════════ ฟิกซ์เจอร์ ═══════════════
  const tA = rid("ta"), tB = rid("tb"), tC = rid("tc"), tD = rid("td");
  const uA = rid("ua"), uA2 = rid("ub2"), uT = rid("ut"), uE = rid("ue"), uB = rid("ubb"), uC = rid("uc"), uD = rid("ud");
  const TZ: Record<string, string> = { [uA]: "Asia/Bangkok", [uA2]: "Asia/Bangkok", [uT]: "Asia/Tokyo", [uE]: "Europe/Berlin", [uB]: "Asia/Bangkok", [uC]: "Asia/Bangkok", [uD]: "Asia/Bangkok" };
  const UNIT_TENANT: Record<string, string> = { [uA]: tA, [uA2]: tA, [uT]: tA, [uE]: tA, [uB]: tB, [uC]: tC, [uD]: tD };
  const USR: Record<string, string> = {};
  const PRD: Record<string, { id: string; opt: string; opt2: string; unit: string; tenant: string; cap: number }> = {};
  const ACC: Record<string, string> = {};
  let setupErr = "", seq = 0;
  const actorOf = (role: string, userId: string) => ({ role, unitAccess: ["*"], permissions: {}, userId });
  const mkUser = async (tenant: string, k: string, role: string, perms: Record<string, boolean> = {}) => {
    const u = rid(`u${k}`);
    await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${k}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${k}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    USR[k] = u; return u;
  };
  const mkProd = async (k: string, unit: string, cap: number) => {
    const tenant = UNIT_TENANT[unit]; const id = rid(`p${k}`), opt = rid(`o${k}`), opt2 = rid(`o2${k}`);
    await insertRow("TripProduct", { id, tenantId: tenant, unitId: unit, slug: `a14qc-${k.toLowerCase()}-${STAMP}`, productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทริปทดสอบ ${k}`, en: `QC ${k}` }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z"), updatedAt: new Date() });
    await insertRow("TripOption", { id: opt, tenantId: tenant, unitId: unit, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    await insertRow("TripOption", { id: opt2, tenantId: tenant, unitId: unit, productId: id, name: JSON.stringify({ th: "เหมาลำ" }), durationMin: 480, sortOrder: 2, active: true, updatedAt: new Date() });
    PRD[k] = { id, opt, opt2, unit, tenant, cap }; return PRD[k];
  };
  const mkAcc = async (k: string, tenant: string, o: { status?: string; unitIds?: string[] } = {}) => {
    const status = o.status ?? "ACTIVE"; let identityId: string | null = null;
    if (status !== "CLOSED") { identityId = rid(`i${k}`); const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ"; const code = `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`; await insertRow("AgentIdentity", { id: identityId, displayName: `${IDN_MARK} ${k} ${STAMP}`, publicCode: code, status: "ACTIVE", updatedAt: new Date() }); }
    const id = rid(`acc${k}`);
    await insertRow("AgentAccount", { id, tenantId: tenant, identityId, kind: "AGENT", code: `Q${k}${hex(2)}`.toUpperCase().slice(0, 20), status, tierId: null, partyId: rid("party"), unitIds: o.unitIds ?? [], legalName: `${IDN_MARK} บจก. ${k}`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false,
      ...(status === "ACTIVE" ? { approvedAt: new Date() } : {}), ...(status === "SUSPENDED" ? { suspendedAt: new Date() } : {}), ...(status === "CLOSED" ? { statusReason: "CLOSED_BY_SHOP" } : {}), updatedAt: new Date() });
    ACC[k] = id; return id;
  };
  const setV = async (tenant: string, owner: string, changes: Rec[]) => { const r = R(await S("setSettings")(actorOf("OWNER", owner), { tenantId: tenant }, changes, { ackLegalWarn: true })); ok(r.ok === true, `setSettings: ${fmt(r)}`); };
  try {
    await loadTenantTables();
    for (const [t, k] of [[tA, "a"], [tB, "b"], [tC, "c"], [tD, "d"]] as const) { await insertRow("Tenant", { id: t, name: `ทดสอบ A1.4 ${k}`, slug: `${SLUG}${STAMP}-${k}`, updatedAt: new Date() }); tenantIds.push(t); }
    for (const u of [uA, uA2, uT, uE, uB, uC, uD]) await insertRow("BusinessUnit", { id: u, tenantId: UNIT_TENANT[u], type: "TRIPS", status: "ACTIVE", name: `หน่วย ${u.slice(-5)}`, slug: `${SLUG}${u.slice(-8)}-${STAMP}`, settings: JSON.stringify({ timezone: TZ[u] }), updatedAt: new Date() });
    await mkUser(tA, "oa", "OWNER"); await mkUser(tB, "ob", "OWNER"); await mkUser(tC, "oc", "OWNER"); await mkUser(tD, "od", "OWNER");
    await mkUser(tA, "qe", "STAFF", { "agency.quota.edit": true, "agency.quota.view": true });
    await mkUser(tA, "qv", "STAFF", { "agency.quota.view": true });
    await mkUser(tA, "dv", "STAFF", { "trips.departure.view": true });
    await mkUser(tA, "none", "STAFF", {});
    const own: Record<string, string> = { [tA]: USR.oa, [tB]: USR.ob, [tC]: USR.oc, [tD]: USR.od };
    for (const u of [uA, uA2, uT, uE, uB, uC, uD]) for (const dom of ["trips", "agency"]) {
      const r = R(await S("applyTemplate")(actorOf("OWNER", own[UNIT_TENANT[u]]), { tenantId: UNIT_TENANT[u] }, { unitId: u, domain: dom, templateKey: "DIVE_SHOP", overwrite: "KEEP_CUSTOM" }));
      ok(r.ok === true, `applyTemplate ${dom}: ${fmt(r)}`);
    }
    const T6 = { daysBefore: 1, atMin: 1080, perChannel: { COUNTER: { daysBefore: 0, atMin: 420 } } };
    for (const u of [uA, uA2, uT, uE, uB, uC, uD]) await setV(UNIT_TENANT[u], own[UNIT_TENANT[u]], [{ key: "trips.sell.cutoff", scope: "UNIT", scopeId: u, value: T6 }]);
    await mkProd("RACHA", uA, 24); await mkProd("DEEP", uA, 12); await mkProd("PHI", uA, 30); await mkProd("ST", uA, 60); await mkProd("U2", uA2, 20); await mkProd("TOK", uT, 20); await mkProd("BER", uE, 20); await mkProd("B", uB, 20); await mkProd("C", uC, 20); await mkProd("D", uD, 20);
    for (const k of ["PTD", "BP", "K3"]) await mkAcc(k, tA);
    await mkAcc("SU", tA, { status: "SUSPENDED" }); await mkAcc("CL", tA, { status: "CLOSED" }); await mkAcc("RU", tA, { unitIds: [uA2] }); await mkAcc("BB", tB);
    for (let i = 1; i <= 10; i++) { await mkAcc(`C${i}`, tC); await mkAcc(`D${i}`, tD); }
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needFx = () => ok(!setupErr && PRD.RACHA && ACC.PTD, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`);
  /** ctx ของชั้นความจุ (STAFF/SYSTEM/PUBLIC) */
  const C = (o: { unit?: string; now?: Date | string; ch?: string; actor?: Rec } = {}): Rec => { const u = o.unit ?? uA; return { tenantId: UNIT_TENANT[u], unitId: u, channel: o.ch ?? "COUNTER", actor: o.actor ?? { kind: "STAFF", userId: USR.oa }, now: new Date(o.now ?? "2027-03-01T03:00:00Z"), locale: "th" }; };
  const SYS = (now: Date | string, unit = uA) => C({ unit, now, actor: { kind: "SYSTEM", job: "qc" } });
  const PUB = (now: Date | string, unit = uA) => C({ unit, now, ch: "WEB", actor: { kind: "PUBLIC", clientKey: `ck${hex()}` } });
  const SC = (user = "oa", tenant = tA) => ({ tenantId: tenant, actorUserId: USR[user] });
  // ── ตัวสร้างแถว (SQL ดิบ) ──
  type DepO = { k?: string; date?: string; hm?: string; startsAt?: Date; capacity?: number; sold?: number; reserved?: number; status?: string; minPax?: number | null; opt2?: boolean };
  const mkDep = async (o: DepO = {}): Promise<string> => {
    const p = PRD[o.k ?? "RACHA"]; const date = o.date ?? "2027-03-20";
    const startsAt = o.startsAt ?? addMin(BKK(date, o.hm ?? "08:00"), seq++ % 300);
    const id = rid("d");
    await insertRow("TripDeparture", { id, tenantId: p.tenant, unitId: p.unit, productId: p.id, optionId: o.opt2 ? p.opt2 : p.opt, scheduleId: null, localDate: date, startsAt, endsAt: addMin(startsAt, 480), status: o.status ?? "OPEN",
      capacity: o.capacity ?? p.cap, sold: o.sold ?? 0, held: 0, reserved: o.reserved ?? 0, minPax: o.minPax ?? null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    return id;
  };
  type DepRow = { id: string; capacity: number; sold: number; held: number; reserved: number; status: string; version: number; tenantId: string; unitId: string; productId: string; localDate: string; startsAt: Date };
  const dep = async (id: string) => (await q<DepRow>(`SELECT id, capacity, sold, held, reserved, status, version, "tenantId", "unitId", "productId", to_char("localDate", 'YYYY-MM-DD') AS "localDate", "startsAt" FROM "TripDeparture" WHERE id = $1`, [id]))[0];
  const csh = async (id: string) => { const d = await dep(id); return [d.capacity, d.sold, d.held, d.reserved]; };
  const pubLeft = async (id: string) => { const d = await dep(id); return d.capacity - d.sold - d.held - d.reserved; };
  type AlRow = { id: string; agentAccountId: string; slotId: string; qty: number; used: number; held: number; returnedToPublic: number; releaseAt: Date | null; releasedAt: Date | null; releasedQty: number | null; blockId: string | null; tenantId: string; unitId: string; productId: string; slotDate: string };
  const AL_COLS = `id, "agentAccountId", "slotId", qty, used, held, "returnedToPublic", "releaseAt", "releasedAt", "releasedQty", "blockId", "tenantId", "unitId", "productId", to_char("slotDate", 'YYYY-MM-DD') AS "slotDate"`;
  const allotsOf = async (depId: string) => q<AlRow>(`SELECT ${AL_COLS} FROM "AgentAllotment" WHERE "slotId" = $1 ORDER BY id`, [depId]);
  const allot = async (id: string) => (await q<AlRow>(`SELECT ${AL_COLS} FROM "AgentAllotment" WHERE id = $1`, [id]))[0];
  const allotOf = async (depId: string, acc: string) => (await q<AlRow>(`SELECT ${AL_COLS} FROM "AgentAllotment" WHERE "slotId" = $1 AND "agentAccountId" = $2`, [depId, acc]))[0];
  const qurt = (a: AlRow | undefined) => (a ? [a.qty, a.used, a.held, a.returnedToPublic, a.releasedQty] : null);
  /** โควตาดิบ (ฟิกซ์เจอร์) + reserved ของรอบ */
  const fxAllot = async (depId: string, acc: string, qty: number, releaseAt: Date | string): Promise<string> => {
    const d = await dep(depId); const id = rid("al");
    await insertRow("AgentAllotment", { id, tenantId: d.tenantId, agentAccountId: acc, productKind: "TRIP", slotId: depId, unitId: d.unitId, productId: d.productId, slotDate: d.localDate, qty, releaseAt: new Date(releaseAt), updatedAt: new Date() });
    await q(`UPDATE "TripDeparture" SET reserved = reserved + $2 WHERE id = $1`, [depId, qty]);
    return id;
  };
  /** hold ของเอเจนซี่ (ฟิกซ์เจอร์ · ผู้กระทำ AGENT = a2): qa จากโควตา (ยังไม่คืน) + qp สาธารณะ */
  const fxHold = async (depId: string, acc: string, o: { allot?: string | null; qa?: number; qp?: number; purpose?: string; expiresAt: Date | string }): Promise<string> => {
    const d = await dep(depId); const id = rid("h"); const qa = o.qa ?? 0, qp = o.qp ?? 0;
    await insertRow("TripHold", { id, tenantId: d.tenantId, unitId: d.unitId, departureId: depId, bookingId: null, channel: "AGENT_PORTAL", agentAccountId: acc, allotmentId: o.allot ?? null, qtyPublic: qp, qtyAllot: qa, unitIds: [], purpose: o.purpose ?? "AGENT_HOLD",
      capKeyHash: hex(32), requestHash: hex(32), idempotencyKey: `ag:${acc}:qc${hex(6)}`, status: "ACTIVE", expiresAt: new Date(o.expiresAt), updatedAt: new Date() });
    if (qa > 0 && o.allot) { await q(`UPDATE "AgentAllotment" SET held = held + $2 WHERE id = $1`, [o.allot, qa]); await q(`UPDATE "TripDeparture" SET reserved = reserved - $2, held = held + $2 WHERE id = $1`, [depId, qa]); }
    if (qp > 0) await q(`UPDATE "TripDeparture" SET held = held + $2 WHERE id = $1`, [depId, qp]);
    return id;
  };
  const fxRequest = async (holdId: string): Promise<string> => {
    const h = (await q<Rec>(`SELECT "tenantId", "agentAccountId", "departureId", "qtyPublic", "qtyAllot", "idempotencyKey" FROM "TripHold" WHERE id = $1`, [holdId]))[0];
    const d = await dep(String(h.departureId)); const id = rid("rq");
    await insertRow("AgentRequest", { id, tenantId: h.tenantId, agentAccountId: h.agentAccountId, kind: "BOOKING", payload: "{}", holdId, productKind: "TRIP", productId: d.productId, slotId: d.id, qty: Number(h.qtyPublic) + Number(h.qtyAllot), status: "PENDING", expiresAt: null, idempotencyKey: h.idempotencyKey, updatedAt: new Date() });
    return id;
  };
  /** แปลง hold โควตาเป็นขาย (ฟิกซ์เจอร์แทน primitive ภายใน allowAllot · §4.4 ก ข้อ 3) */
  const fxConvert = async (holdId: string) => {
    const h = (await q<Rec>(`SELECT "departureId", "allotmentId", "qtyPublic", "qtyAllot" FROM "TripHold" WHERE id = $1 AND status = 'ACTIVE'`, [holdId]))[0]; ok(h, "fxConvert: ไม่มี hold ACTIVE");
    const n = Number(h.qtyPublic) + Number(h.qtyAllot);
    await q(`UPDATE "TripHold" SET status = 'CONVERTED', "updatedAt" = now() WHERE id = $1`, [holdId]);
    await q(`UPDATE "TripDeparture" SET held = held - $2, sold = sold + $2 WHERE id = $1`, [h.departureId, n]);
    if (h.allotmentId) await q(`UPDATE "AgentAllotment" SET held = held - $2, used = used + $2 WHERE id = $1`, [h.allotmentId, Number(h.qtyAllot)]);
  };
  const fxBlock = async (acc: string, k: string, o: { qty: number; days?: number | null; from?: string | null; to?: string | null; opt?: string | null; active?: boolean }): Promise<string> => {
    const p = PRD[k]; return insertRow("AgentAllotmentBlock", { id: rid("bl"), tenantId: p.tenant, agentAccountId: acc, productKind: "TRIP", productId: p.id, optionId: o.opt ?? null, qtyPerSlot: o.qty, releaseDaysBefore: o.days === undefined ? 2 : o.days, requestFirst: null, freeSale: null, holdHours: null, validFrom: o.from ?? null, validTo: o.to ?? null, active: o.active ?? true, updatedAt: new Date() });
  };
  /** ปิดแม่แบบทั้งหมดของร้านข้อสอบ (กันแม่แบบของข้อก่อนหน้าสร้างแถวบนรอบของข้อถัดไปเมื่องานสร้างวิ่ง) */
  const retire = async () => { await q(`UPDATE "AgentAllotmentBlock" SET active = false WHERE "tenantId" = ANY($1::text[])`, [tenantIds]); };
  const holdRow = async (id: string) => (await q<Rec>(`SELECT id, status, purpose, "qtyPublic", "qtyAllot", "allotmentId", "agentAccountId", "releasedReason" FROM "TripHold" WHERE id = $1`, [id]))[0];
  const reqRow = async (id: string) => (await q<Rec>(`SELECT id, status, "decidedAt" FROM "AgentRequest" WHERE id = $1`, [id]))[0];
  const outbox = async (type: string, field: string, value: string) => q<{ payload: Rec }>(`SELECT payload FROM "OutboxEvent" WHERE "tenantId" = ANY($1::text[]) AND type = $2 AND payload->>'${field}' = $3`, [tenantIds, type, value]);
  const audits = async (tenant: string, action: string) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND action = $2`, [tenant, action]))[0]?.n ?? -1;
  const invOk = async (what: string, tids = [tA, tB, tC]) => { const v = (await invViol(tids)).filter((x) => !invBase.has(x)); eq(v, [], `${what}: ค่าคงที่`); };
  const runRelease = (now: Date | string, tids = [tA, tB, tC]) => call(T("runReleaseAllotments"), new Date(now), { tenantIds: tids });
  const runMat = async (now: Date | string, tids = [tA, tB, tC]) => { const f = materializeFn(); if (!f) throw new AssertFail(`${NB}: ไม่มี runMaterializeAllotments (facade agency / agency/entry.ts)`); return call(f, new Date(now), { tenantIds: tids }); };
  const sweep = (now: Date | string, tids = [tA, tB, tC]) => call(T("runExpireHolds"), new Date(now), { tenantIds: tids });
  const setA = (depId: string, acc: string, qty: number, expectedQty: number | null, releaseAt: Date | string, now: Date | string, unit = uA, actor?: Rec) =>
    txFn("setAllotmentInTx", UNIT_TENANT[unit], unit, C({ unit, now, actor }), { departureId: depId, agentAccountId: acc, qty, expectedQty, releaseAt: iso(releaseAt) });
  const relA = (depId: string, mode: "DUE" | "NOW", now: Date | string, ids?: string[], unit = uA) =>
    txFn("releaseAllotmentsInTx", UNIT_TENANT[unit], unit, SYS(now, unit), { departureId: depId, mode, ...(ids ? { allotmentIds: ids } : {}) });
  const staffHold = async (depId: string, qty: number, now: Date | string, unit = uA) => call(T("placeHold"), C({ unit, now }), { departureId: depId, qty, idempotencyKey: key() });
  const staffSell = async (depId: string, qty: number, now: Date | string, unit = uA) => { const h = V(await staffHold(depId, qty, now, unit), "ถือหน้าร้าน"); V(await call(T("convertHold"), C({ unit, now }), { holdId: String(h.holdId) }), "แปลงหน้าร้าน"); };
  const needTF = (...ns: string[]) => () => (!TRI.mod ? `โหลด trips ไม่ได้ (${TRI.err.slice(0, 80)})` : !quotaBuilt ? `ไม่มี ${QUOTA}` : ns.filter((n) => !tf(n)).length ? `facade trips ไม่มี ${ns.filter((n) => !tf(n)).join(", ")}` : null);
  const needAG = (...ns: string[]) => () => (!AGI.mod ? `โหลด agency ไม่ได้ (${AGI.err.slice(0, 80)})` : ns.filter((n) => !af(n)).length ? `facade agency ไม่มี ${ns.filter((n) => !af(n)).join(", ")}` : null);
  const NOW = Z("2027-03-01T03:00:00Z"); // 1 มี.ค. 2570 10:00 ไทย
  const REL20 = BKK("2027-03-18", "00:00"); // รอบ 20 มี.ค. คืน 2 วันก่อน

  INV_TIDS = setupErr ? [] : [tA, tB, tC];
  await st("PC-8", "[db] ด่านค่าคงที่ต่อข้อ (รอบ 1) จับแถวที่ข้อทิ้งไว้ได้: โควตา releaseAt หลัง startsAt (I11 · แบบฟิกซ์เจอร์ F-7 รอบ 0) ⇒ ตัวตรวจเห็น · ลบแล้วหาย · ค่าที่ค้างก่อนข้อไม่นับใน invOk", async () => {
    needFx(); const base = new Set(await invViol(INV_TIDS)); const d = await mkDep(); const a = await fxAllot(d, ACC.BP, 2, addMin((await dep(d)).startsAt, 60));
    try { const left = (await invViol(INV_TIDS)).filter((v) => !base.has(v)); ok(left.includes(`I11 ${a}`), `ด่านไม่เห็น I11: ${fmt(left)}`); invBase = new Set([...base, ...left]); await invOk("PC-8 (ค่าค้างไม่นับ)"); }
    finally { await q(`DELETE FROM "AgentAllotment" WHERE id = $1`, [a]); await q(`UPDATE "TripDeparture" SET reserved = reserved - 2 WHERE id = $1`, [d]); invBase = base; }
    eq((await invViol(INV_TIDS)).filter((v) => !base.has(v)), [], "หลังลบ");
  });
  await st("PC-7", "[db] ฟิกซ์เจอร์: 4 ร้าน · 7 หน่วย TRIPS (Bangkok/Tokyo/Berlin) · แม่แบบ DIVE_SHOP trips+agency · บัญชีเอเจนซี่ ACTIVE/SUSPENDED/CLOSED/จำกัดหน่วย · ฟิกซ์เจอร์ดิบรักษาค่าคงที่ (I1–I12 ว่าง)", async () => {
    needFx();
    const d = await mkDep(); const a = await fxAllot(d, ACC.PTD, 5, REL20); const h = await fxHold(d, ACC.PTD, { allot: a, qa: 2, qp: 1, purpose: "AGENT_REQUEST", expiresAt: addMin(NOW, 120) }); await fxRequest(h);
    eq(await csh(d), [24, 0, 3, 3], "ตัวนับฟิกซ์เจอร์"); await invOk("PC-7");
  });

  // ═══════════════ M migration §2.1 (หลังลงฐาน) ═══════════════
  const conDefs = async () => new Map((await q<{ n: string; d: string }>(`SELECT c.conname AS n, pg_get_constraintdef(c.oid) AS d FROM pg_constraint c JOIN pg_namespace s ON s.oid = c.connamespace WHERE s.nspname = current_schema() AND c.conname = ANY($1::text[])`, [MIG_CHECKS.map((x) => x[1])])).map((r) => [r.n, r.d]));
  const migApplied = (await conDefs().catch(() => new Map<string, string>())).size > 0;
  await group("M", "migration §2.1 บนฐานเลน (ลงพร้อมโค้ด a1)", () => (!existsSync(join(ROOT, A14_MIGRATION)) ? `ไม่มี ${A14_MIGRATION}` : !migApplied ? "migration ยังไม่ลงฐานนี้" : null), async () => {
    await st("M-1", "[db] CHECK 3 ตัวมีและนิยามตรง §2.1 (TripHold_allot_check · TripHold_agent_check · AgentAllotment_releaseAt_trip_check)", async () => {
      const m = await conDefs(); for (const [, n, re] of MIG_CHECKS) ok(re.test(m.get(n) ?? ""), `${n}: ${m.get(n) ?? "ไม่มี"}`);
    });
    await st("M-2", "[db] ดัชนี 3 ตัว (unique partial AgentRequest_holdId_key · TripHold_allotmentId_active_idx · AgentStopSell_agent_open_idx) นิยามตรง", async () => {
      const rows = new Map((await q<{ n: string; d: string }>(`SELECT indexname AS n, indexdef AS d FROM pg_indexes WHERE schemaname = current_schema() AND indexname = ANY($1::text[])`, [MIG_INDEXES.map((x) => x[0])])).map((r) => [r.n, r.d]));
      for (const [n, re] of MIG_INDEXES) ok(re.test(rows.get(n) ?? ""), `${n}: ${rows.get(n) ?? "ไม่มี"}`);
    });
    await st("M-3", "[db] CHECK ทำงานจริง (ใน tx ที่ rollback): qtyAllot 1 ไม่มี allotmentId ⇒ 23514 · AGENT_HOLD ไม่มี agentAccountId ⇒ 23514 · โควตา TRIP releaseAt NULL ⇒ 23514 · คำขอสองใบ holdId เดียว ⇒ 23505", async () => {
      needFx(); const d = await mkDep(); const codes: string[] = [];
      const tryIns = async (table: string, vals: Rec) => { const c = await pool.connect(); try { await c.query("BEGIN"); const s = await insertSql(table, vals); await c.query(s.sql, s.params); if (table === "AgentRequest") { const s2 = await insertSql(table, { ...vals, id: rid("rq2"), idempotencyKey: key() }); await c.query(s2.sql, s2.params); } codes.push("ok"); } catch (e) { codes.push(String((e as { code?: string }).code)); } finally { await c.query("ROLLBACK").catch(() => undefined); c.release(); } };
      const hb = { tenantId: tA, unitId: uA, departureId: d, channel: "COUNTER", qtyPublic: 0, unitIds: [], capKeyHash: hex(32), requestHash: hex(32), status: "ACTIVE", expiresAt: addMin(NOW, 60), updatedAt: new Date() };
      await tryIns("TripHold", { ...hb, id: rid("h"), qtyAllot: 1, allotmentId: null, agentAccountId: ACC.PTD, purpose: "AGENT_HOLD", idempotencyKey: key() });
      await tryIns("TripHold", { ...hb, id: rid("h"), qtyPublic: 1, qtyAllot: 0, allotmentId: null, agentAccountId: null, purpose: "AGENT_HOLD", idempotencyKey: key() });
      await tryIns("AgentAllotment", { id: rid("al"), tenantId: tA, agentAccountId: ACC.BP, productKind: "TRIP", slotId: d, unitId: uA, productId: PRD.RACHA.id, slotDate: "2027-03-20", qty: 1, releaseAt: null, updatedAt: new Date() });
      await tryIns("AgentRequest", { id: rid("rq"), tenantId: tA, agentAccountId: ACC.PTD, kind: "BOOKING", payload: "{}", holdId: rid("hx"), productKind: "TRIP", qty: 1, status: "PENDING", idempotencyKey: key(), updatedAt: new Date() });
      eq(codes, ["23514", "23514", "23514", "23505"], "รหัส");
    });
    await st("M-4", "[db] คิวรีตรวจ §2.2 ทั้งฐานเลน = 0 ทุกบรรทัด (จดตัวเลขลง INFO)", async () => {
      const n = async (sql: string) => Number((await q<{ n: string }>(sql))[0]?.n ?? 0);
      const r = [await n(`SELECT count(*) AS n FROM "TripHold" WHERE NOT (("qtyAllot" = 0) = ("allotmentId" IS NULL))`),
        await n(`SELECT count(*) AS n FROM "TripHold" WHERE NOT (("allotmentId" IS NULL AND "purpose" NOT IN ('AGENT_HOLD','AGENT_REQUEST')) OR "agentAccountId" IS NOT NULL)`),
        await n(`SELECT count(*) AS n FROM "AgentAllotment" WHERE "productKind" = 'TRIP' AND "releaseAt" IS NULL`),
        await n(`SELECT count(*) AS n FROM (SELECT "holdId" FROM "AgentRequest" WHERE "holdId" IS NOT NULL GROUP BY 1 HAVING count(*) > 1) x`)];
      INFO.push(`M-4 §2.2 = ${r.join(" / ")}`); eq(r, [0, 0, 0, 0], "§2.2");
    });
  });

  // ═══════════════ C บริสุทธิ์ ═══════════════
  await group("C", "agentAccountAdmits (§1.5 กฎรับบัญชีแหล่งเดียว · Q-9)", () => (tf("agentAccountAdmits") ? null : "facade trips ไม่มี agentAccountAdmits"), async () => {
    const f = T("agentAccountAdmits");
    await st("C-1", "[pure] ตาราง 5 สถานะ × unitIds ([] · [u] · [อื่น] · [อื่น,u]) = status ACTIVE ∧ (ว่าง ∨ มี u) — 20 กรณี", () => {
      const bad: string[] = [];
      for (const s of ["INVITED", "PENDING", "ACTIVE", "SUSPENDED", "CLOSED"]) for (const ids of [[], ["u1"], ["u9"], ["u9", "u1"]]) {
        const want = s === "ACTIVE" && (ids.length === 0 || ids.includes("u1")); if (f({ status: s, unitIds: ids }, "u1") !== want) bad.push(`${s}/${ids.join(",")}`);
      }
      eq(bad, [], "ไม่ตรง");
    });
    await st("C-2", "[pure] ส่งออกจาก capacity-core.ts (บริสุทธิ์) และเป็นตัวเดียวกับบน facade · rates.ts เรียกตัวนี้ (S-10)", () => { ok(CCORE.mod?.agentAccountAdmits === f, "ไม่ใช่ตัวเดียวกับ capacity-core"); });
    await st("C-3", "[pure] H7 primitive ระดับไฟล์ capacity-core: releaseAtOf (Tokyo ข้ามปี · Berlin หลังเปลี่ยนเวลา · N=0 · ตัดไม่เกิน startsAt I11) · splitAgentQty (§4.4 ค: 6/4 freeSale ⇒ 4+2 · ปิด ⇒ null · พอ ⇒ ไม่ใช้สาธารณะ)", () => {
      const ra = CCORE.mod?.releaseAtOf as AnyFn | undefined, sp = CCORE.mod?.splitAgentQty as AnyFn | undefined; ok(ra && sp, `${NB}: capacity-core ไม่มี releaseAtOf/splitAgentQty`);
      eq([ra!("Asia/Tokyo", "2027-01-02", 2, Z("2027-01-02T00:00:00Z")), ra!("Europe/Berlin", "2027-03-30", 3, Z("2027-03-30T07:00:00Z")), ra!("Asia/Bangkok", "2027-04-02", 0, BKK("2027-04-02", "06:00")), ra!("Asia/Bangkok", "2027-04-02", 0, Z("2027-04-01T16:00:00Z"))].map(iso),
        ["2026-12-30T15:00:00.000Z", "2027-03-26T23:00:00.000Z", "2027-04-01T17:00:00.000Z", "2027-04-01T16:00:00.000Z"], "releaseAtOf");
      eq([sp!(6, 4, true), sp!(6, 4, false), sp!(3, 4, false), sp!(2, 0, true), sp!(2, -1, false)], [{ nAllot: 4, nPublic: 2 }, null, { nAllot: 3, nPublic: 0 }, { nAllot: 0, nPublic: 2 }, null], "splitAgentQty");
    });
  });

  // ═══════════════ K ด่านที่ต้องคงปิด (เขียวได้วันนี้ — ตรวจว่าใบนี้ไม่เปิดเกิน) ═══════════════
  console.log("\n── K: ด่านที่ต้องคงปิด §1.9 (ผลเดิม · ต้องคงหลังงาน a1) ──");
  await st("K-1", "[service] พนักงาน convertHold บน hold โควตาของเอเจนซี่ ⇒ STATE_CONFLICT AGENCY_NOT_ENABLED · ไม่มีอะไรเปลี่ยน (MAJOR-4 · ทางที่ส่งออกคงด่าน)", async () => {
    needFx(); const d = await mkDep(); const a = await fxAllot(d, ACC.PTD, 6, REL20); const h = await fxHold(d, ACC.PTD, { allot: a, qa: 2, expiresAt: addMin(NOW, 600) });
    const before = [await csh(d), qurt(await allot(a))];
    codeR(await call(T("convertHold"), C({ now: NOW }), { holdId: h }), "STATE_CONFLICT", "convertHold", "AGENCY_NOT_ENABLED");
    codeR(await txFn("convertHoldInTx", tA, uA, C({ now: NOW }), { holdId: h }), "STATE_CONFLICT", "convertHoldInTx", "AGENCY_NOT_ENABLED");
    eq([await csh(d), qurt(await allot(a)), (await holdRow(h)).status], [...before, "ACTIVE"], "ไม่เปลี่ยน");
  });
  await st("K-2", "[service] reserveInTx intent qtyAllot > 0 ⇒ FORBIDDEN AGENCY_NOT_ENABLED (คงปิดจน A1.5)", async () => {
    needFx(); const d = await mkDep();
    const r = await inTx(tA, uA, (tx) => T("reserveInTx")(tx, C({ now: NOW }), [{ layer: "1a", kind: "TRIP", table: "TripDeparture", id: d, sortKey: d }], { op: "HOLD", qtyPublic: 0, qtyAllot: 1 }) as Promise<unknown>);
    codeR(r, "FORBIDDEN", "reserveInTx", "AGENCY_NOT_ENABLED");
  });
  await st("K-3", "[service] ผู้กระทำ AGENT ผ่าน parseCtx เดิม (placeHold · getAvailability) ⇒ FORBIDDEN AGENCY_NOT_ENABLED (a1 ไม่เปิดทาง AGENT)", async () => {
    needFx(); const d = await mkDep(); const ag = C({ ch: "AGENT_PORTAL", now: NOW, actor: { kind: "AGENT", agentAccountId: ACC.PTD, agentUserId: "agu" } });
    codeR(await call(T("placeHold"), ag, { departureId: d, qty: 1, idempotencyKey: key() }), "FORBIDDEN", "placeHold", "AGENCY_NOT_ENABLED");
    codeR(await call(T("getAvailability"), ag, { departureId: d }), "FORBIDDEN", "getAvailability", "AGENCY_NOT_ENABLED");
  });
  await st("K-4", "[service] ที่ว่างสาธารณะ R2 ไม่เปลี่ยนสูตร: c − s − h − r เมื่อมีโควตาและ hold โควตา (§1.8 แถวลูกค้า)", async () => {
    needFx(); const d = await mkDep({ sold: 3 }); const a = await fxAllot(d, ACC.PTD, 10, REL20); await fxHold(d, ACC.PTD, { allot: a, qa: 4, qp: 1, expiresAt: addMin(NOW, 600) });
    const v = V(await call(T("getAvailability"), PUB(NOW), { departureId: d }), "getAvailability"); eq(v.publicLeft, 24 - 3 - 5 - 6, "publicLeft");
  });

  // ═══════════════ F facade trips §5.3 ═══════════════
  await group("F", "facade trips รอบ a1 (§5.3 · §4.2 · §4.3)", needTF("setAllotmentInTx", "grantFromBlockInTx", "releaseAllotmentsInTx", "pullAllotmentForCounterInTx", "departureAllotmentsOf", "departuresForBlock", "lockDeparturesInTx", "lockProductForStopSellInTx"), async () => {
    needFx();
    await st("F-1", "[service] setAllotmentInTx สร้าง: qty 10 บนรอบ c24 ⇒ {allotmentId, qty 10, reserved 10, publicLeft 14, replayed false} · แถว TRIP ตรงรอบ (I10) · releaseAt ที่ส่ง · ค่าคงที่", async () => {
      const d = await mkDep(); const v = V(await setA(d, ACC.PTD, 10, null, REL20, NOW), "set");
      keysAre(v, ["allotmentId", "qty", "reserved", "publicLeft", "replayed"], "setAllotmentInTx"); eq([v.qty, v.reserved, v.publicLeft, v.replayed], [10, 10, 14, false], "ผล");
      const a = await allot(String(v.allotmentId)); ok(a, "ไม่มีแถว");
      eq([a.qty, a.used, a.held, a.returnedToPublic, iso(a.releaseAt), a.releasedAt, a.slotDate, a.unitId, a.productId], [10, 0, 0, 0, REL20.toISOString(), null, "2027-03-20", uA, PRD.RACHA.id], "แถว");
      eq((await q<{ k: string }>(`SELECT "productKind" AS k FROM "AgentAllotment" WHERE id = $1`, [a.id]))[0]?.k, "TRIP", "productKind"); await invOk("F-1");
    });
    await st("F-2", "[service] กันซ้ำ §4.3: เป้าเดิม + expectedQty ตรง ⇒ replayed ไม่เปลี่ยน · expectedQty ไม่ตรง (7) ⇒ STATE_CONFLICT STALE · expectedQty null แต่มีแถวแล้ว ⇒ STALE", async () => {
      const d = await mkDep(); V(await setA(d, ACC.PTD, 10, null, REL20, NOW), "สร้าง");
      eq(V(await setA(d, ACC.PTD, 10, 10, REL20, NOW), "ซ้ำ").replayed, true, "replayed");
      codeR(await setA(d, ACC.PTD, 8, 7, REL20, NOW), "STATE_CONFLICT", "expected ผิด", "STALE");
      codeR(await setA(d, ACC.PTD, 8, null, REL20, NOW), "STATE_CONFLICT", "expected null", "STALE");
      eq([await csh(d), qurt(await allotOf(d, ACC.PTD))], [[24, 0, 0, 10], [10, 0, 0, 0, null]], "ไม่เปลี่ยน");
    });
    await st("F-3", "[service] เพิ่ม: เกินที่ว่างสาธารณะ ⇒ SOLD_OUT ไม่เปลี่ยน · เพิ่มพอดี ⇒ publicLeft 0 · เพิ่มบนรอบ CLOSED ⇒ SLOT_CLOSED · ลดบนรอบ CLOSED ได้", async () => {
      const d = await mkDep({ sold: 10 }); V(await setA(d, ACC.PTD, 10, null, REL20, NOW), "สร้าง");
      codeR(await setA(d, ACC.PTD, 15, 10, REL20, NOW), "SOLD_OUT", "เกิน");
      eq(V(await setA(d, ACC.PTD, 14, 10, REL20, NOW), "พอดี").publicLeft, 0, "publicLeft");
      const c = await mkDep({ status: "CLOSED" }); await fxAllot(c, ACC.PTD, 5, REL20);
      codeR(await setA(c, ACC.PTD, 6, 5, REL20, NOW), "SLOT_CLOSED", "เพิ่มบนรอบปิด");
      eq(V(await setA(c, ACC.PTD, 3, 5, REL20, NOW), "ลดบนรอบปิด").reserved, 3, "reserved"); await invOk("F-3");
    });
    await st("F-4", "[service] ลด: ต่ำกว่า used+held+returnedToPublic ⇒ STATE_CONFLICT BELOW_USED · ลดถึงพอดี (= held) ได้ · reserved ลดตาม", async () => {
      const d = await mkDep(); const a = await fxAllot(d, ACC.PTD, 10, REL20); await fxHold(d, ACC.PTD, { allot: a, qa: 4, expiresAt: addMin(NOW, 600) });
      codeR(await setA(d, ACC.PTD, 3, 10, REL20, NOW), "STATE_CONFLICT", "ลดต่ำกว่า held", "BELOW_USED");
      V(await setA(d, ACC.PTD, 4, 10, REL20, NOW), "ลดถึง held"); eq([await csh(d), qurt(await allot(a))], [[24, 0, 4, 0], [4, 0, 4, 0, null]], "หลังลด"); await invOk("F-4");
    });
    await st("F-5", "[service] แถวคืนแล้ว ⇒ STATE_CONFLICT ALLOTMENT_RELEASED · สร้างใหม่ที่ releaseAt ≤ now ⇒ RELEASE_PASSED ไม่มีแถว · เพิ่ม/ลด (H12) บนแถวที่เลยวันคืน (งานยังไม่วิ่ง) ⇒ RELEASE_PASSED ไม่เปลี่ยน", async () => {
      const d = await mkDep(); V(await setA(d, ACC.PTD, 6, null, REL20, NOW), "สร้าง"); V(await relA(d, "NOW", NOW), "คืน");
      codeR(await setA(d, ACC.PTD, 7, 6, REL20, NOW), "STATE_CONFLICT", "คืนแล้ว", "ALLOTMENT_RELEASED");
      const d2 = await mkDep(); codeR(await setA(d2, ACC.PTD, 5, null, addMin(NOW, -1), NOW), "STATE_CONFLICT", "releaseAt ผ่านแล้ว", "RELEASE_PASSED"); eq((await allotsOf(d2)).length, 0, "ไม่สร้าง");
      const d3 = await mkDep(); V(await setA(d3, ACC.PTD, 5, null, addMin(NOW, 60), NOW), "สร้าง");
      codeR(await setA(d3, ACC.PTD, 6, 5, addMin(NOW, 60), addMin(NOW, 61)), "STATE_CONFLICT", "เพิ่มหลังวันคืน", "RELEASE_PASSED");
      codeR(await setA(d3, ACC.PTD, 4, 5, addMin(NOW, 60), addMin(NOW, 60)), "STATE_CONFLICT", "ลดตรงวันคืน (releaseAt = now · H12)", "RELEASE_PASSED"); // H12 (มติ §11): ขาลดด้วย
      eq([qurt(await allotOf(d3, ACC.PTD)), (await dep(d3)).reserved], [[5, 0, 0, 0, null], 5], "ลดหลังวันคืนไม่เปลี่ยน"); await invOk("F-5");
    });
    await st("F-6", "[service] grantFromBlockInTx (Q-4): ที่ว่าง 6 ขอ 10 ⇒ granted 6 existed false · ซ้ำ ⇒ existed true ไม่เปลี่ยน · ที่ว่าง 0 ⇒ แถว qty 0 · releaseAt ≤ now ⇒ ข้าม ไม่มีแถว · blockId ติดแถว", async () => {
      const bl = await fxBlock(ACC.PTD, "RACHA", { qty: 10 });
      const g = (d: string, rel: Date, now = NOW) => txFn("grantFromBlockInTx", tA, uA, SYS(now), { departureId: d, agentAccountId: ACC.PTD, qtyWanted: 10, releaseAt: iso(rel), blockId: bl });
      const d = await mkDep({ sold: 18 }); const v = V(await g(d, REL20), "grant"); keysAre(v, ["allotmentId", "granted", "wanted", "existed"], "grantFromBlockInTx"); eq([v.granted, v.wanted, v.existed], [6, 10, false], "ครั้งแรก");
      const v2 = V(await g(d, REL20), "ซ้ำ"); eq([v2.existed, v2.allotmentId], [true, v.allotmentId], "ซ้ำ"); eq(await csh(d), [24, 18, 0, 6], "ตัวนับ");
      eq((await allot(String(v.allotmentId))).blockId, bl, "blockId");
      const z = await mkDep({ sold: 24 }); eq(V(await g(z, REL20), "เต็ม").granted, 0, "granted 0"); eq(qurt(await allotOf(z, ACC.PTD)), [0, 0, 0, 0, null], "แถว qty 0");
      const p = await mkDep(); eq(V(await g(p, addMin(NOW, -5)), "ข้าม"), { allotmentId: null, granted: 0, wanted: 10, existed: false }, "ข้าม (H6)"); eq((await allotsOf(p)).length, 0, "releaseAt ผ่าน ⇒ ไม่มีแถว"); await invOk("F-6");
    });
    await st("F-7", "[service] releaseAllotmentsInTx NOW: ทุกแถวของรอบ ⇒ releasedQty = qty−used−held−rtp · reserved −Σ · I6 · ซ้ำ ⇒ released [] ไม่เปลี่ยน (CAS) · DUE ⇒ เฉพาะแถว releaseAt ≤ now", async () => {
      // ORACLE-EDIT A1.4a1 รอบ 1: แถว a2 รอบ 0 ใช้ releaseAt = REL20 + 3 วัน (21 มี.ค. 00:00 +07) > startsAt 20 มี.ค. 08:00 = ละเมิด I11 ของข้อสอบเอง (ฟิกซ์เจอร์ผิด · ไม่ใช่ของจริง:
      //   ทางบริการ setAllotmentInTx/grantFromBlockInTx ตัด releaseAt ไม่เกิน startsAt) ⇒ 19 มี.ค. 00:00 +07 (ยังไม่ถึงวันคืนตอน DUE · ≤ startsAt) — ข้อยังจับ "DUE คืนแถวที่ยังไม่ถึงวัน" ได้เหมือนเดิม
      const d = await mkDep(); const a1 = await fxAllot(d, ACC.PTD, 10, REL20); const a2 = await fxAllot(d, ACC.BP, 5, addMin(REL20, 1 * 24 * 60)); await fxHold(d, ACC.PTD, { allot: a1, qa: 3, expiresAt: addMin(NOW, 600) });
      const v = V(await relA(d, "DUE", addMin(REL20, 1)), "DUE"); eq(asArr(v.released).map((x) => [x.allotmentId, x.qty]), [[a1, 7]], "DUE เฉพาะแถวถึงกำหนด");
      eq([(await allot(a1)).releasedQty, (await allot(a2)).releasedAt, await csh(d)], [7, null, [24, 0, 3, 5]], "หลัง DUE");
      const w = V(await relA(d, "NOW", addMin(REL20, 2)), "NOW"); keysAre(w, ["released", "reserved"], "releaseAllotmentsInTx"); for (const x of asArr(w.released)) keysAre(x, ["allotmentId", "agentAccountId", "qty"], "released[]");
      eq([asArr(w.released).map((x) => [x.allotmentId, x.agentAccountId, x.qty]), w.reserved], [[[a2, ACC.BP, 5]], 0], "NOW");
      eq(asArr(V(await relA(d, "NOW", addMin(REL20, 3)), "ซ้ำ").released), [], "ซ้ำ"); await invOk("F-7");
    });
    await st("F-8", "[service] releaseAllotmentsInTx เมื่อ reserved ของรอบน้อยกว่า Σ (ปลอม) ⇒ STATE_CONFLICT · rollback แถวโควตาไม่ถูกตั้ง releasedAt", async () => {
      const d = await mkDep(); const a = await fxAllot(d, ACC.PTD, 4, REL20); await q(`UPDATE "TripDeparture" SET reserved = 1 WHERE id = $1`, [d]);
      try { codeR(await relA(d, "NOW", NOW), "STATE_CONFLICT", "reserved ไม่พอ"); eq([(await allot(a)).releasedAt, (await dep(d)).reserved], [null, 1], "rollback"); }
      finally { await q(`UPDATE "TripDeparture" SET reserved = 4 WHERE id = $1`, [d]); }
    });
    await st("F-9", "[service] pullAllotmentForCounterInTx (§4.4 ช): ดึง 2 ⇒ {reserved 8, allotLeft 8} · q 10→8 · ดึงเกิน allotLeft ⇒ SOLD_OUT ไม่เปลี่ยน", async () => {
      const d = await mkDep({ sold: 3 }); const a = await fxAllot(d, ACC.PTD, 10, REL20);
      const v = V(await txFn("pullAllotmentForCounterInTx", tA, uA, C({ now: NOW }), { departureId: d, allotmentId: a, qty: 2 }), "ดึง"); eq(v, { reserved: 8, allotLeft: 8 }, "ผล (H6 รูป {reserved, allotLeft})");
      codeR(await txFn("pullAllotmentForCounterInTx", tA, uA, C({ now: NOW }), { departureId: d, allotmentId: a, qty: 9 }), "SOLD_OUT", "ดึงเกิน");
      eq([await csh(d), qurt(await allot(a))], [[24, 3, 0, 8], [8, 0, 0, 0, null]], "หลังดึง"); await invOk("F-9");
    });
    await st("F-10", "[service] departureAllotmentsOf: ฟิลด์ครบ · allotLeft = qty−used−held−rtp ก่อนวันคืน · = 0 เมื่อเลย releaseAt แม้งานยังไม่วิ่ง (MINOR-5) · > 62 รอบ ⇒ VALIDATION", async () => {
      const d = await mkDep(); const a = await fxAllot(d, ACC.PTD, 10, REL20); await fxHold(d, ACC.PTD, { allot: a, qa: 3, expiresAt: addMin(NOW, 600) });
      const rd = async (now: Date) => asArr(R(await call(T("departureAllotmentsOf"), C({ now }), { departureIds: [d] })).value);
      const r0 = (await rd(NOW))[0] ?? {}; const KEYS = ["departureId", "allotmentId", "agentAccountId", "qty", "used", "held", "returnedToPublic", "releaseAt", "releasedAt", "releasedQty", "allotLeft"];
      eq(KEYS.filter((k) => !(k in r0)), [], "ฟิลด์ขาด"); eq([r0.allotmentId, r0.qty, r0.held, r0.allotLeft], [a, 10, 3, 7], "ก่อนวันคืน");
      const raw = await T("departureAllotmentsOf")(C({ now: NOW }), { departureIds: [d] }); ok(Array.isArray(raw), `H3: ต้องคืน array ตรง (ไม่ห่อ ok) ได้ ${fmt(raw)}`);
      eq([r0.releaseAt, r0.releasedAt], [REL20.toISOString(), null], "H6: releaseAt เป็น ISO string · releasedAt null");
      eq(((await rd(addMin(REL20, 1)))[0] ?? {}).allotLeft, 0, "หลัง releaseAt (งานยังไม่วิ่ง)");
      const many = Array.from({ length: 63 }, (_, i) => `x${i}`); const r = await call(T("departureAllotmentsOf"), C({ now: NOW }), { departureIds: many }); codeR(r, "VALIDATION", "63 รอบ");
    });
    await st("F-11", "[service] departuresForBlock: รอบของสินค้าในช่วง (+ตัวเลือก) · localDate/startsAt/status · hasAllotmentFor มีเอเจนซี่ที่มีแถว", async () => {
      const d1 = await mkDep({ date: "2027-04-02" }), d2 = await mkDep({ date: "2027-04-03", opt2: true }), d3 = await mkDep({ date: "2027-04-09" }); await fxAllot(d1, ACC.BP, 2, BKK("2027-03-31", "00:00"));
      const r = await call(T("departuresForBlock"), C({ now: NOW }), { unitId: uA, productId: PRD.RACHA.id, from: "2027-04-01", to: "2027-04-05" });
      const rows = asArr(R(r).value ?? r); const ids = rows.map((x) => x.departureId);
      ok(ids.includes(d1) && ids.includes(d2) && !ids.includes(d3), `ช่วง: ${fmt(ids)}`);
      const r1 = rows.find((x) => x.departureId === d1) ?? {}; eq([r1.localDate, r1.status, (r1.hasAllotmentFor as string[] | undefined)?.includes(ACC.BP)], ["2027-04-02", "OPEN", true], "แถว d1");
      const raw = await T("departuresForBlock")(C({ now: NOW }), { unitId: uA, productId: PRD.RACHA.id, from: "2027-04-01", to: "2027-04-05" }); ok(Array.isArray(raw), `H3: ต้องคืน array ตรง ได้ ${fmt(raw)}`);
      keysAre(r1, ["departureId", "localDate", "startsAt", "status", "hasAllotmentFor"], "departuresForBlock แถว"); eq(r1.startsAt, (await dep(d1)).startsAt.toISOString(), "H6: startsAt ISO string");
      const ro = asArr(R(await call(T("departuresForBlock"), C({ now: NOW }), { unitId: uA, productId: PRD.RACHA.id, optionId: PRD.RACHA.opt2, from: "2027-04-01", to: "2027-04-05" })).value).map((x) => x.departureId);
      eq(ro, [d2], "กรองตัวเลือก");
    });
    await st("F-12", "[service] lockDeparturesInTx / lockProductForStopSellInTx: ของร้านอื่น/ไม่มี ⇒ NOT_FOUND · ของตัวเอง ⇒ ok", async () => {
      const d = await mkDep(); const dB = await mkDep({ k: "B" });
      eq(V(await txFn("lockDeparturesInTx", tA, uA, C({ now: NOW }), { departureIds: [d] }), "lock ของตัวเอง"), { departureIds: [d] }, "H6 รูป");
      codeR(await txFn("lockDeparturesInTx", tA, uA, C({ now: NOW }), { departureIds: [dB] }), "NOT_FOUND", "รอบร้านอื่น");
      eq(V(await txFn("lockProductForStopSellInTx", tA, uA, C({ now: NOW }), { productId: PRD.RACHA.id }), "lock สินค้า"), { productId: PRD.RACHA.id }, "H6 รูป");
      codeR(await txFn("lockProductForStopSellInTx", tA, uA, C({ now: NOW }), { productId: PRD.B.id }), "NOT_FOUND", "สินค้าร้านอื่น");
    });
    await st("F-13", "[service] ผู้กระทำ: PUBLIC/AGENT บน setAllotmentInTx/releaseAllotmentsInTx ⇒ FORBIDDEN · รอบร้านอื่นใต้ ctx ร้าน A ⇒ NOT_FOUND · ไม่เปลี่ยน", async () => {
      const d = await mkDep(); const dB = await mkDep({ k: "B" });
      codeR(await setA(d, ACC.PTD, 2, null, REL20, NOW, uA, { kind: "PUBLIC", clientKey: "ck1" }), ["FORBIDDEN", "VALIDATION"], "PUBLIC");
      codeR(await setA(d, ACC.PTD, 2, null, REL20, NOW, uA, { kind: "AGENT", agentAccountId: ACC.PTD, agentUserId: "x" }), "FORBIDDEN", "AGENT");
      codeR(await txFn("setAllotmentInTx", tA, uA, C({ now: NOW }), { departureId: dB, agentAccountId: ACC.PTD, qty: 2, expectedQty: null, releaseAt: iso(REL20) }), "NOT_FOUND", "รอบร้าน B");
      eq([(await allotsOf(d)).length, (await allotsOf(dB)).length], [0, 0], "ไม่มีแถว");
    });
  });

  // ═══════════════ RS ครึ่งฝั่งรอบ (ย้ายจาก t0.4 RS-4 RS-5 DL-3 · มติ §11 ทาง (ข) · ORACLE-EDIT A1.4a1 รอบ 1) ═══════════════
  //   ตัวห่อสี่ตัวเลิกส่งออกจาก facade (§1.9) ⇒ ข้อเดิมเรียกผ่าน facade ไม่ได้ · ที่นี่เรียก SQL ครึ่งฝั่งรอบตัวเดียวกับที่ quota.ts ใช้ (capacity.ts ระดับไฟล์ · H7)
  //   ความหมายเดิมคงทุกช่อง (ค่าคาดเดิม) · ตารางจับคู่ข้อเดิม → ข้อใหม่ ใน ledger/wo-notes/trips-A1.4a1.md
  await group("RS", "ครึ่งฝั่งรอบ reserve/unreserve/holdFromReserved/unholdToReserved (ย้ายจาก t0.4 RS-4 RS-5 DL-3)", needTF("releaseAllotmentsInTx", "returnSold"), async () => {
    needFx();
    const cf = (): Rec => { const m = CAPF.mod; if (!m || typeof m.gateOfTx !== "function") throw new AssertFail(`โหลด capacity.ts ระดับไฟล์ไม่ได้ (${CAPF.err.slice(0, 80)})`); return m; };
    /** SQL ครึ่งฝั่งรอบ (export ระดับไฟล์ของ capacity.ts ที่ quota.ts ใช้) ใน tx ของข้อสอบ · ผลตัวนับ ⇒ {ok:true, value} · CapacityAbort ⇒ {ok:false, code} */
    const half = (sqlFn: string, depId: string, n: number, now: Date = NOW) => inTx(tA, uA, async (tx) => {
      const m = cf(); const f = m[sqlFn]; if (typeof f !== "function") throw new AssertFail(`capacity.ts ไม่ส่งออก ${sqlFn} ระดับไฟล์`);
      const g = await (m.gateOfTx as AnyFn)(tx, { tenantId: tA, unitId: uA }); return { ok: true, value: await (f as AnyFn)(tx, g, depId, n, { now, iso: now.toISOString() }) };
    });
    await st("RS-4m", "[service] (t0.4 RS-4) reserveSeatsSql กันเกินความจุ ⇒ SOLD_OUT · unreserveSeatsSql เกิน reserved ⇒ STATE_CONFLICT ไม่ปล่อยผ่าน (M-1) · ไม่เปลี่ยน — ตัวเดียวกับที่ setAllotmentInTx/grant/release/pull ใช้", async () => {
      const id = await mkDep({ capacity: 10, sold: 3 });
      try {
        V(await half("reserveSeatsSql", id, 6), "จอง 6");
        codeR(await half("reserveSeatsSql", id, 2), "SOLD_OUT", "เกินความจุ");
        V(await half("unreserveSeatsSql", id, 4), "คืน 4");
        codeR(await half("unreserveSeatsSql", id, 3), "STATE_CONFLICT", "คืนเกิน");
        eq((await dep(id)).reserved, 2, "reserved");
      } finally { await q(`UPDATE "TripDeparture" SET reserved = 0 WHERE id = $1`, [id]); } // ตัวนับดิบไม่มีแถวโควตา ⇒ คืนให้ I2 ถูก
    });
    await st("RS-5m", "[service] (t0.4 RS-5) holdFromReserved (D.1 2 ครึ่งรอบ): held +n reserved −n · เกิน reserved / หลังปิดรับ ⇒ INSUFFICIENT_ALLOTMENT · unholdToReservedSql กลับด้าน", async () => {
      const m = cf(); const id = await mkDep({ capacity: 10, reserved: 4 });
      // holdFromReserved ไม่มีผู้เรียกในรอบ a1 (ถือของเอเจนซี่ = a2) — ใช้ตัวห่อระดับไฟล์ที่ยังอยู่ใน capacity.ts · ถ้าถูกลบ ⇒ notBuilt (ย้ายไปข้อถือของเอเจนซี่ใน a2)
      const hfr = m.holdFromReservedInTx; if (typeof hfr !== "function") throw new AssertFail(`${NB}: capacity.ts ไม่มี holdFromReservedInTx ระดับไฟล์ — ขาถือจากโควตาย้ายไป a2`);
      const viaW = (input: Rec, ctx: Rec = C({ now: NOW })) => inTx(tA, uA, (tx) => (hfr as AnyFn)(tx, ctx, input) as Promise<unknown>);
      try {
        V(await viaW({ departureId: id, qty: 3 }), "ถือจากโควตา");
        let d = await dep(id); eq([d.held, d.reserved], [3, 1], "ตัวนับ");
        codeR(await viaW({ departureId: id, qty: 2 }), "INSUFFICIENT_ALLOTMENT", "เกิน");
        codeR(await viaW({ departureId: id, qty: 1 }, C({ now: "2027-03-21T00:30:00Z" })), ["INSUFFICIENT_ALLOTMENT", "CUTOFF_PASSED"], "หลังปิดรับ");
        V(await half("unholdToReservedSql", id, 3), "คืนเข้าโควตา");
        d = await dep(id); eq([d.held, d.reserved], [0, 4], "กลับ");
        codeR(await half("unholdToReservedSql", id, 1), "STATE_CONFLICT", "คืนเกิน held");
      } finally { await q(`UPDATE "TripDeparture" SET reserved = 0, held = 0 WHERE id = $1`, [id]); }
    });
    await st("RS-DL3", "[service] (t0.4 DL-3) ยกเลิก (คืนที่ขาย) ∥ ตัวกวาด ∥ คืนโควตา (releaseAllotmentsInTx NOW ทีละแถว แทน unreserveSeatsInTx) ∥ ยืนยัน (แปลง) บนรอบเดียว 50 รอบ ⇒ ไม่มี 40P01 · ค่าคงที่ระหว่างยิง · ตัวนับ [reserved 10 · held 0 · sold 60]", async () => {
      const id = await mkDep({ k: "ST", capacity: 300, sold: 60 });
      const als: string[] = []; for (let i = 0; i < 60; i++) als.push(await fxAllot(id, rid("dlacc"), 1, REL20)); // reserved 60 (บัญชีสุ่ม · แถวละ 1)
      const hs: string[] = []; for (let i = 0; i < 50; i++) { const r = await staffHold(id, 1, NOW); hs.push(String(V(r, "ถือ").holdId)); }
      for (let i = 0; i < 25; i++) { await insertRow("TripHold", { id: rid("h"), tenantId: tA, unitId: uA, departureId: id, bookingId: null, channel: "COUNTER", qtyPublic: 1, qtyAllot: 0, unitIds: [], purpose: "PAYMENT", capKeyHash: hex(32), requestHash: hex(32), idempotencyKey: `qc:${hex(8)}`, status: "ACTIVE", expiresAt: addMin(NOW, -1), updatedAt: new Date() }); await q(`UPDATE "TripDeparture" SET held = held + 1 WHERE id = $1`, [id]); }
      const ops: (() => Promise<Rec>)[] = [];
      for (let i = 0; i < 50; i++) {
        ops.push(() => call(T("convertHold"), C({ now: NOW }), { holdId: hs[i] }));
        ops.push(() => call(T("returnSold"), C({ now: NOW }), { departureId: id, qty: 1 }));
        ops.push(() => relA(id, "NOW", NOW, [als[i]]));
        if (i % 5 === 0) ops.push(() => sweep(NOW).then((r) => (r.ok === "THROW" ? r : ({ ok: true }) as Rec)));
      }
      const stop = sampler([tA]); const rs = await withTimer(par(ops), 150_000, "RS-DL3"); const smp = await stop();
      noThrow(rs, "RS-DL3", ["BUSY"]); eq(smp.viol.filter((v) => !invBase.has(v)), [], "ค่าคงที่ระหว่างยิง");
      const d = await dep(id); eq([d.reserved, d.held, d.sold], [10, 0, 60], "ตัวนับ (reserved 60−50 · held 0 · sold 60+50−50)"); await invOk("RS-DL3");
    });
  });

  // ═══════════════ R ปล่อย/กวาด/T1.6 รู้จัก qtyAllot + ปิดคำขอ ═══════════════
  await group("R", "ปล่อย/กวาด/T1.6 ยกเลิกรอบ บน hold โควตา + ปิดคำขอในธุรกรรมเดียว (§1.7 D.1(4) · Q-3 · I9)", needTF("releaseAllotmentsInTx", "runReleaseAllotments"), async () => {
    needFx();
    await st("R-1", "[service] พนักงาน releaseHold hold โควตา ก่อนวันคืน ⇒ RELEASED · รอบ held−q reserved+q · โควตา held−q · คำขอ PENDING ⇒ CANCELLED ในธุรกรรมเดียว", async () => {
      const d = await mkDep(); const a = await fxAllot(d, ACC.PTD, 10, REL20); const h = await fxHold(d, ACC.PTD, { allot: a, qa: 3, purpose: "AGENT_REQUEST", expiresAt: addMin(NOW, 120) }); const rq = await fxRequest(h);
      const r = await call(T("releaseHold"), C({ now: NOW }), { holdId: h, reason: "ร้านปล่อย" });
      if (r.ok === false && reasonOf(r) === "AGENCY_NOT_ENABLED") throw new AssertFail(`${NB}: release ยังปฏิเสธ qtyAllot (:948)`);
      V(r, "release"); eq([(await holdRow(h)).status, (await reqRow(rq)).status, await csh(d), qurt(await allot(a))], ["RELEASED", "CANCELLED", [24, 0, 0, 10], [10, 0, 0, 0, null]], "หลังปล่อย"); await invOk("R-1");
    });
    await st("R-2", "[service] releaseHold hold โควตา หลังโควตาคืนแล้ว ⇒ รอบ held−q (กลับสาธารณะ) · โควตา held−q returnedToPublic+q · I6", async () => {
      const d = await mkDep(); const a = await fxAllot(d, ACC.PTD, 10, REL20); const h = await fxHold(d, ACC.PTD, { allot: a, qa: 4, expiresAt: addMin(REL20, 600) });
      V(await relA(d, "DUE", addMin(REL20, 1)), "คืน"); eq(qurt(await allot(a)), [10, 0, 4, 0, 6], "หลังคืน");
      V(await call(T("releaseHold"), C({ now: addMin(REL20, 5) }), { holdId: h, reason: "ปล่อย" }), "release");
      eq([await csh(d), qurt(await allot(a))], [[24, 0, 0, 0], [10, 0, 0, 4, 6]], "หลังปล่อย"); await invOk("R-2");
    });
    await st("R-3", "[service] hold ผสม (qp 2 · qa 3) ก่อนวันคืน: release ⇒ held −5 · reserved +3 · โควตา held −3", async () => {
      const d = await mkDep(); const a = await fxAllot(d, ACC.PTD, 6, REL20); const h = await fxHold(d, ACC.PTD, { allot: a, qa: 3, qp: 2, expiresAt: addMin(NOW, 600) });
      eq(await csh(d), [24, 0, 5, 3], "ก่อน"); V(await call(T("releaseHold"), C({ now: NOW }), { holdId: h, reason: "ปล่อย" }), "release");
      eq([await csh(d), qurt(await allot(a))], [[24, 0, 0, 6], [6, 0, 0, 0, null]], "หลัง"); await invOk("R-3");
    });
    await st("R-4", "[service] ตัวกวาด runExpireHolds บน hold โควตา: ก่อนวันคืน ⇒ reserved คืน · หลังคืน ⇒ returnedToPublic · คำขอ PENDING ⇒ EXPIRED ในธุรกรรมเดียว (I9) · failed ว่าง", async () => {
      const d1 = await mkDep(), d2 = await mkDep();
      const a1 = await fxAllot(d1, ACC.PTD, 5, REL20), a2 = await fxAllot(d2, ACC.PTD, 5, REL20);
      const h1 = await fxHold(d1, ACC.PTD, { allot: a1, qa: 2, purpose: "AGENT_REQUEST", expiresAt: addMin(NOW, 30) }); const r1 = await fxRequest(h1);
      const h2 = await fxHold(d2, ACC.PTD, { allot: a2, qa: 2, expiresAt: addMin(REL20, 30) }); V(await relA(d2, "DUE", addMin(REL20, 1)), "คืน d2");
      const s1 = await sweep(addMin(NOW, 31)); eq(asArr(s1.failed), [], "failed รอบ 1");
      const s2 = await sweep(addMin(REL20, 31)); eq(asArr(s2.failed), [], "failed รอบ 2");
      eq([(await holdRow(h1)).status, (await reqRow(r1)).status, await csh(d1), qurt(await allot(a1))], ["EXPIRED", "EXPIRED", [24, 0, 0, 5], [5, 0, 0, 0, null]], "ก่อนคืน");
      eq([(await holdRow(h2)).status, await csh(d2), qurt(await allot(a2))], ["EXPIRED", [24, 0, 0, 0], [5, 0, 0, 2, 3]], "หลังคืน"); await invOk("R-4");
    });
    await st("R-5", "[service] T1.6 ยกเลิกรอบที่มี hold โควตา 2 เอเจนซี่ + คำขอ ⇒ สำเร็จ · hold RELEASED · คำขอ CANCELLED · reserved บนรอบ CANCELLED = Σ · งานคืนถัดไป ⇒ reserved 0 ทุกแถวคืน (I2 I6) — ปิดหนี้ T1.6", async () => {
      const d = await mkDep(); const a1 = await fxAllot(d, ACC.PTD, 6, REL20), a2 = await fxAllot(d, ACC.BP, 4, REL20);
      const h1 = await fxHold(d, ACC.PTD, { allot: a1, qa: 2, purpose: "AGENT_REQUEST", expiresAt: addMin(NOW, 120) }); const r1 = await fxRequest(h1);
      const h2 = await fxHold(d, ACC.BP, { allot: a2, qa: 1, qp: 1, expiresAt: addMin(NOW, 600) });
      const v = (await dep(d)).version;
      const c = await call(T("cancelDepartureWithBookings"), SC(), { unitId: uA, departureId: d, expectedVersion: v, kind: "EXTERNAL", reason: "พายุเข้า", confirmBookings: 0, idempotencyKey: key() }, { now: NOW });
      ok(c.ok === true, `T1.6: ${fmt(c)}`);
      eq([(await holdRow(h1)).status, (await holdRow(h2)).status, (await reqRow(r1)).status, await csh(d), (await dep(d)).status], ["RELEASED", "RELEASED", "CANCELLED", [24, 0, 0, 10], "CANCELLED"], "หลังยกเลิก");
      await invOk("R-5 ก่อนงาน"); JV(await runRelease(addMin(NOW, 15)), "งานคืน");
      eq([(await dep(d)).reserved, (await allot(a1)).releasedQty, (await allot(a2)).releasedQty], [0, 6, 4], "หลังงาน"); await invOk("R-5");
    });
    await st("R-6", "[service] releaseHoldInTx โดย SYSTEM (ทาง T1.6 · ไม่มี policies) บน hold โควตา ⇒ ok · คำขอปิด · ไม่ throw", async () => {
      const d = await mkDep(); const a = await fxAllot(d, ACC.PTD, 4, REL20); const h = await fxHold(d, ACC.PTD, { allot: a, qa: 4, purpose: "AGENT_REQUEST", expiresAt: addMin(NOW, 120) }); const rq = await fxRequest(h);
      V(await txFn("releaseHoldInTx", tA, uA, SYS(NOW), { holdId: h, reason: "ระบบปล่อย" }), "releaseHoldInTx");
      eq([(await reqRow(rq)).status, await csh(d)], ["CANCELLED", [24, 0, 0, 4]], "หลังปล่อย"); await invOk("R-6");
    });
    await st("R-7", "[service] ปล่อยซ้ำ hold เดิม ⇒ ไม่นับซ้ำ (ตัวนับ/คำขอไม่เปลี่ยนรอบสอง) · ผลรอบสองไม่ใช่ THROW", async () => {
      const d = await mkDep(); const a = await fxAllot(d, ACC.PTD, 4, REL20); const h = await fxHold(d, ACC.PTD, { allot: a, qa: 2, expiresAt: addMin(NOW, 120) });
      V(await call(T("releaseHold"), C({ now: NOW }), { holdId: h, reason: "x1" }), "ครั้งแรก"); const snap = [await csh(d), qurt(await allot(a))];
      const r2 = await call(T("releaseHold"), C({ now: NOW }), { holdId: h, reason: "x2" }); ok(r2.ok !== "THROW", `ครั้งสอง throw: ${fmt(r2)}`);
      eq([await csh(d), qurt(await allot(a))], snap, "ไม่นับซ้ำ"); await invOk("R-7");
    });
  });

  // ═══════════════ J งานคืน/สร้าง §1.3 ═══════════════
  await group("J", "งาน agency.releaseAllotments: คืน (trips.runReleaseAllotments) → สร้าง (runMaterializeAllotments) §1.3", needTF("runReleaseAllotments", "releaseAllotmentsInTx"), async () => {
    needFx();
    await st("J-1", "[service] คืนตามวัน: now < releaseAt ⇒ ไม่คืน · now = releaseAt ⇒ คืน releasedQty = เหลือ · event agency.allotment.released 1 ครั้ง {allotmentId, slotId, qty, agentAccountId}", async () => {
      const d = await mkDep(); const a = await fxAllot(d, ACC.PTD, 7, REL20);
      const r0 = JV(await runRelease(addMin(REL20, -1)), "ก่อนวัน"); eq((await allot(a)).releasedAt, null, "ยังไม่คืน");
      keysAre(r0, ["released", "departures", "more", "failed"], "runReleaseAllotments (H4)"); ok(Array.isArray(r0.failed) && typeof r0.more === "boolean", `failed/more: ${fmt(r0)}`);
      JV(await runRelease(REL20), "ตรงวัน"); eq([(await allot(a)).releasedQty, (await dep(d)).reserved], [7, 0], "คืนแล้ว");
      const ev = await outbox(EVENT_A1, "allotmentId", a); eq(ev.length, 1, "event"); eq([ev[0]?.payload.slotId, ev[0]?.payload.qty, ev[0]?.payload.agentAccountId], [d, 7, ACC.PTD], "payload"); await invOk("J-1");
    });
    await st("J-2", "[service] รันซ้ำ/สองตัวพร้อมกัน ⇒ คืนครั้งเดียว (releasedAt ไม่เลื่อน · event 1 · reserved ไม่ติดลบ)", async () => {
      const d = await mkDep(); const a = await fxAllot(d, ACC.PTD, 5, REL20);
      const rs = await withTimer(par([() => runRelease(addMin(REL20, 1)), () => runRelease(addMin(REL20, 1)), () => runRelease(addMin(REL20, 2))]), 90_000, "J-2"); noThrow(rs, "J-2");
      const at = (await allot(a)).releasedAt; JV(await runRelease(addMin(REL20, 9)), "รอบสี่");
      eq([iso((await allot(a)).releasedAt), (await outbox(EVENT_A1, "allotmentId", a)).length, (await dep(d)).reserved], [iso(at), 1, 0], "ครั้งเดียว"); await invOk("J-2");
    });
    await st("J-3", "[service] รอบ CANCELLED ⇒ คืนทันทีแม้ releaseAt ยังไม่ถึง (MAJOR-1) · บัญชี CLOSED ⇒ คืนทันที (OQ103) · SUSPENDED ⇒ คงโควตา (Q-5)", async () => {
      const dc = await mkDep(); const ac = await fxAllot(dc, ACC.PTD, 3, REL20); await q(`UPDATE "TripDeparture" SET status = 'CANCELLED' WHERE id = $1`, [dc]);
      const d = await mkDep(); const aCl = await fxAllot(d, ACC.CL, 2, REL20), aSu = await fxAllot(d, ACC.SU, 4, REL20);
      JV(await runRelease(NOW), "งาน");
      eq([(await allot(ac)).releasedQty, (await allot(aCl)).releasedQty, (await allot(aSu)).releasedAt, await csh(dc), await csh(d)], [3, 2, null, [24, 0, 0, 0], [24, 0, 0, 4]], "ผล"); await invOk("J-3");
    });
    await st("J-4", "[service] คิวอุดตันย่อ: แถวคืนล้ม (reserved ปลอม) ไม่บังแถวอื่นของร้านเดียวกัน · ผลงานมี failed · แถวล้มไม่ถูกตั้ง releasedAt", async () => {
      const bad = await mkDep(); const ab = await fxAllot(bad, ACC.PTD, 3, REL20); await q(`UPDATE "TripDeparture" SET reserved = 0 WHERE id = $1`, [bad]);
      const goods: string[] = []; for (let i = 0; i < 3; i++) { const g = await mkDep(); goods.push(await fxAllot(g, ACC.BP, 2, REL20)); }
      try {
        const r = await runRelease(addMin(REL20, 1)); ok(r.ok !== "THROW", `throw: ${fmt(r)}`);
        eq([(await allot(ab)).releasedAt, ...(await Promise.all(goods.map(async (g) => (await allot(g)).releasedQty)))], [null, 2, 2, 2], "แถวดีคืนครบ");
        ok(asArr(r.failed).length > 0 || Number(r.failed) > 0, `ไม่รายงานแถวล้ม: ${fmt(r)}`);
      } finally { await q(`UPDATE "TripDeparture" SET reserved = 3 WHERE id = $1`, [bad]); await relA(bad, "NOW", addMin(REL20, 2)); }
    });
    await st("J-5", "[service] สร้างจากแม่แบบ: รอบ OPEN/GUARANTEED ในช่วง validFrom–validTo ⇒ แถว blockId · CLOSED/นอกช่วง/ตัวเลือกอื่น/releaseAt ≤ now ⇒ ไม่มี · บัญชีจำกัดหน่วยอื่น/ไม่ ACTIVE ⇒ ไม่มี · releaseAt = เที่ยงคืนร้าน N วันก่อน", async () => {
      await retire();
      const dIn = await mkDep({ k: "PHI", date: "2027-03-10" }), dG = await mkDep({ k: "PHI", date: "2027-03-11", status: "GUARANTEED" }), dCl = await mkDep({ k: "PHI", date: "2027-03-12", status: "CLOSED" });
      const dOut = await mkDep({ k: "PHI", date: "2027-04-20" }), dOpt = await mkDep({ k: "PHI", date: "2027-03-13", opt2: true }), dSoon = await mkDep({ k: "PHI", date: "2027-03-02" });
      const bl = await fxBlock(ACC.PTD, "PHI", { qty: 6, days: 2, from: "2027-03-01", to: "2027-03-31", opt: PRD.PHI.opt });
      await fxBlock(ACC.RU, "PHI", { qty: 3, days: 2 }); await fxBlock(ACC.SU, "PHI", { qty: 3, days: 2 });
      const m0 = JV(await runMat(NOW), "งานสร้าง throw");
      keysAre(m0, ["blocks", "created", "partial", "more", "failed"], "runMaterializeAllotments (H4 · ทาง agency/index.ts)"); ok(Array.isArray(m0.failed), `failed: ${fmt(m0.failed)}`);
      const rows = async (x: string) => (await allotsOf(x)).map((r) => [r.agentAccountId === ACC.PTD ? "PTD" : r.agentAccountId, r.qty, r.blockId === bl, iso(r.releaseAt)]);
      eq(await rows(dIn), [["PTD", 6, true, BKK("2027-03-08", "00:00").toISOString()]], "OPEN"); eq((await rows(dG)).length, 1, "GUARANTEED");
      eq([(await rows(dCl)).length, (await rows(dOut)).length, (await rows(dOpt)).length, (await rows(dSoon)).length], [0, 0, 0, 0], "ไม่มีแถว (CLOSED/นอกช่วง/ตัวเลือกอื่น/releaseAt ผ่าน)"); await invOk("J-5");
    });
    await st("J-6", "[service] สร้างซ้ำ = ข้าม (มีแถวแล้ว แม้ qty 0) · ที่ไม่พอ ⇒ แถว granted < qtyPerSlot + audit agency.quota.partial ครั้งเดียว · รันรอบสองไม่เพิ่ม audit/แถว", async () => {
      await retire();
      const dPart = await mkDep({ k: "DEEP", date: "2027-03-15", sold: 10 }), dZero = await mkDep({ k: "DEEP", date: "2027-03-16", sold: 12 });
      await fxBlock(ACC.K3, "DEEP", { qty: 4, days: 2 });
      JV(await runMat(NOW), "รอบ 1"); const a0 = await audits(tA, "agency.quota.partial");
      eq([qurt(await allotOf(dPart, ACC.K3)), qurt(await allotOf(dZero, ACC.K3))], [[2, 0, 0, 0, null], [0, 0, 0, 0, null]], "granted");
      ok(a0 >= 2, `audit partial ${a0}`);
      JV(await runMat(addMin(NOW, 15)), "รอบ 2");
      eq([await audits(tA, "agency.quota.partial"), (await allotsOf(dPart)).length, (await dep(dPart)).reserved], [a0, 1, 2], "รอบสองไม่เพิ่ม"); await invOk("J-6");
    });
    await st("J-7", "[service] ขอบเวลา T8 (departureHorizonDays · DIVE_SHOP 90): รอบเกินขอบไม่ถูกสร้าง", async () => {
      await retire();
      const dFar = await mkDep({ k: "U2", date: "2027-07-15" }), dNear = await mkDep({ k: "U2", date: "2027-04-15" });
      await fxBlock(ACC.RU, "U2", { qty: 2, days: 2 }); JV(await runMat(NOW), "งานสร้าง");
      eq([(await allotsOf(dNear)).length, (await allotsOf(dFar)).length], [1, 0], "ขอบเวลา");
    });
    await st("J-8", "[service] releaseAt ตามเขตเวลาร้าน (§1.3 · §7.3 ข้อ 3): Tokyo 2 ม.ค. N=2 ⇒ 31 ธ.ค. 00:00 JST (ข้ามปี) · Berlin 30 มี.ค. N=3 (หลังเปลี่ยนเวลา) ⇒ 27 มี.ค. 00:00 CET · Bangkok 1 เม.ย. N=1 ⇒ 31 มี.ค. · N=0 ⇒ เที่ยงคืนวันเดินทาง ≤ startsAt", async () => {
      await retire();
      const dT = await mkDep({ k: "TOK", date: "2027-01-02", startsAt: Z("2027-01-02T09:00:00+09:00") }), dE = await mkDep({ k: "BER", date: "2027-03-30", startsAt: Z("2027-03-30T09:00:00+02:00") });
      const dB1 = await mkDep({ k: "DEEP", date: "2027-04-01" }), dB0 = await mkDep({ k: "DEEP", date: "2027-04-02", hm: "06:00" });
      await fxBlock(ACC.PTD, "TOK", { qty: 1, days: 2 }); await fxBlock(ACC.PTD, "BER", { qty: 1, days: 3 }); await fxBlock(ACC.BP, "DEEP", { qty: 1, days: 1, from: "2027-04-01", to: "2027-04-01" }); await fxBlock(ACC.PTD, "DEEP", { qty: 1, days: 0, from: "2027-04-02", to: "2027-04-02" });
      JV(await runMat(Z("2026-12-20T00:00:00Z")), "งาน (ธ.ค.)"); JV(await runMat(NOW), "งาน (มี.ค.)");
      const rel = async (x: string) => iso((await allotsOf(x))[0]?.releaseAt ?? "none");
      eq([await rel(dT), await rel(dE), await rel(dB1), await rel(dB0)], ["2026-12-30T15:00:00.000Z", "2027-03-26T23:00:00.000Z", "2027-03-30T17:00:00.000Z", "2027-04-01T17:00:00.000Z"], "releaseAt"); await invOk("J-8");
    });
    await st("J-9", "[service] A18 เมื่อแม่แบบไม่ระบุวัน: ค่าตั้งชั้นสินค้า agency.quota.releaseDaysBefore = 5 ⇒ releaseAt 5 วันก่อน", async () => {
      await retire();
      await setV(tA, USR.oa, [{ key: "agency.quota.releaseDaysBefore", scope: "PRODUCT", scopeId: PRD.ST.id, value: 5 }]);
      const d = await mkDep({ k: "ST", date: "2027-03-25" }); await fxBlock(ACC.BP, "ST", { qty: 2, days: null, from: "2027-03-25", to: "2027-03-25" });
      JV(await runMat(NOW), "งาน"); eq(iso((await allotsOf(d))[0]?.releaseAt ?? "none"), BKK("2027-03-20", "00:00").toISOString(), "releaseAt");
    });
  });

  // ═══════════════ G บริการร้าน agency §5.4 + สิทธิ์ §5.7 ═══════════════
  await group("G", "บริการร้าน agency (§5.4 · ไม่ throw · zod strict · audit) + สิทธิ์ §5.7 + แยกร้าน", needAG(...AGENCY_A1_FNS), async () => {
    needFx();
    const O = { now: NOW };
    await st("G-1", "[service] saveAllotmentBlock: สร้างแม่แบบ + สร้างทันทีเฉพาะรอบ ≤ 31 วัน (applied.created · deferredAfter) · ได้ไม่ครบ ⇒ applied.partial · audit agency.quota.block.save", async () => {
      const d5 = await mkDep({ k: "PHI", date: "2027-03-06" }), d20 = await mkDep({ k: "PHI", date: "2027-03-21", sold: 27 }), d40 = await mkDep({ k: "PHI", date: "2027-04-10" });
      const r = await acall("saveAllotmentBlock", SC(), { agentAccountId: ACC.BP, productId: PRD.PHI.id, qtyPerSlot: 6, releaseDaysBefore: 2, active: true }, O);
      ok(r.ok === true, `save: ${fmt(r)}`); const ap = R(r.applied);
      keysAre(r, ["ok", "id", "replayed", "applied"], "saveAllotmentBlock"); keysAre(ap, ["created", "partial", "deferredAfter"], "applied"); ok(typeof ap.created === "number", `created: ${fmt(ap.created)}`);
      for (const x of asArr(ap.partial)) keysAre(x, ["departureId", "granted", "wanted"], "applied.partial[]");
      eq([qurt(await allotOf(d5, ACC.BP)), qurt(await allotOf(d20, ACC.BP)), await allotOf(d40, ACC.BP)], [[6, 0, 0, 0, null], [3, 0, 0, 0, null], undefined], "แถว");
      ok(asArr(ap.partial).some((x) => x.departureId === d20 && x.granted === 3 && x.wanted === 6), `partial: ${fmt(ap.partial)}`);
      eq(ap.deferredAfter, "2027-03-21", "deferredAfter (H6: ymd ของรอบสุดท้ายที่สร้างทันที — รอบ PHI ≤ 31 วันล่าสุดของร้าน = 21 มี.ค. · 10 เม.ย./20 เม.ย. งานสร้างให้)");
      ok((await audits(tA, "agency.quota.block.save")) >= 1, "audit"); await invOk("G-1");
    });
    await st("G-2", "[service] BLOCK_OVERLAP: ช่วงซ้อนของเอเจนซี่×สินค้า×ตัวเลือกเดียวกัน ⇒ ปฏิเสธ · ช่วงติดกันไม่ซ้อน/สองช่วงเว้นช่วงพิเศษ ⇒ ได้ · รอบในช่วงเว้นไม่มีแถว", async () => {
      await retire();
      const a = await acall("saveAllotmentBlock", SC(), { agentAccountId: ACC.K3, productId: PRD.ST.id, qtyPerSlot: 2, releaseDaysBefore: 2, validFrom: "2027-03-01", validTo: "2027-03-10", active: true }, O); ok(a.ok === true, `ช่วง 1: ${fmt(a)}`);
      failIs(await acall("saveAllotmentBlock", SC(), { agentAccountId: ACC.K3, productId: PRD.ST.id, qtyPerSlot: 2, validFrom: "2027-03-10", validTo: "2027-03-20", active: true }, O), "BLOCK_OVERLAP", "ซ้อน");
      const b = await acall("saveAllotmentBlock", SC(), { agentAccountId: ACC.K3, productId: PRD.ST.id, qtyPerSlot: 2, releaseDaysBefore: 2, validFrom: "2027-03-16", validTo: "2027-03-31", active: true }, O); ok(b.ok === true, `ช่วง 2: ${fmt(b)}`);
      const gap = await mkDep({ k: "ST", date: "2027-03-13" }); JV(await runMat(NOW), "งาน"); eq(await allotOf(gap, ACC.K3), undefined, "ช่วงเว้น");
    });
    await st("G-3", "[service] saveAllotmentBlock ปฏิเสธ: บัญชี SUSPENDED/CLOSED ⇒ BAD_STATE reason ACCOUNT_NOT_ACTIVE · สินค้าร้านอื่น ⇒ NOT_FOUND ข้อความเดียว (H5 · ไม่มี PRODUCT_NOT_FOUND) · qtyPerSlot 501 · holdHours 0 · ปี 1899 · ช่องเกิน ⇒ VALIDATION · expectedUpdatedAt ผิด ⇒ STALE · ไม่มีแถวใหม่", async () => {
      const n0 = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AgentAllotmentBlock" WHERE "tenantId" = $1`, [tA]))[0]?.n;
      for (const k of ["SU", "CL"]) failIs(await acall("saveAllotmentBlock", SC(), { agentAccountId: ACC[k], productId: PRD.RACHA.id, qtyPerSlot: 2, active: true }, O), "ACCOUNT_NOT_ACTIVE", k);
      const pf = await acall("saveAllotmentBlock", SC(), { agentAccountId: ACC.PTD, productId: PRD.B.id, qtyPerSlot: 2, active: true }, O);
      const pn = await acall("saveAllotmentBlock", SC(), { agentAccountId: ACC.PTD, productId: "a14qcnoprod", qtyPerSlot: 2, active: true }, O);
      eq([pf.ok, pf.code, pf.message], [false, "NOT_FOUND", pn.message], "สินค้าร้านอื่น = NOT_FOUND ข้อความเดียวกับ id ที่ไม่มี (H5)"); eq(pn.code, "NOT_FOUND", "สินค้าไม่มี");
      ok(pf.reason !== "PRODUCT_NOT_FOUND" && pn.reason !== "PRODUCT_NOT_FOUND", `H5 ตัด PRODUCT_NOT_FOUND: ${fmt([pf, pn])}`);
      for (const bad of [{ qtyPerSlot: 501 }, { qtyPerSlot: 2, holdHours: 0 }, { qtyPerSlot: 2, validFrom: "1899-12-31" }, { qtyPerSlot: 2, extra: 1 }]) eq(R(await acall("saveAllotmentBlock", SC(), { agentAccountId: ACC.PTD, productId: PRD.DEEP.id, active: true, ...bad }, O)).code, "VALIDATION", fmt(bad));
      const ok1 = await acall("saveAllotmentBlock", SC(), { agentAccountId: ACC.PTD, productId: PRD.DEEP.id, qtyPerSlot: 1, active: true, validFrom: "2027-06-01", validTo: "2027-06-30" }, O); ok(ok1.ok === true, fmt(ok1));
      failIs(await acall("saveAllotmentBlock", SC(), { id: ok1.id, agentAccountId: ACC.PTD, productId: PRD.DEEP.id, qtyPerSlot: 2, active: true, validFrom: "2027-06-01", validTo: "2027-06-30", expectedUpdatedAt: "2020-01-01T00:00:00.000Z" }, O), "STALE", "STALE");
      eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AgentAllotmentBlock" WHERE "tenantId" = $1`, [tA]))[0]?.n, (n0 ?? 0) + 1, "แถวแม่แบบ");
    });
    await st("G-4", "[service] setDepartureAllotment: สร้าง/แก้ตาม setAllotmentInTx · audit agency.quota.set (from→to) · STALE · เพิ่มเกิน ⇒ SOLD_OUT", async () => {
      const d = await mkDep({ sold: 20 });
      const r = await acall("setDepartureAllotment", SC(), { departureId: d, agentAccountId: ACC.PTD, qty: 3, expectedQty: null }, O); ok(r.ok === true, `set: ${fmt(r)}`);
      keysAre(r, ["ok", "allotmentId", "qty", "reserved", "publicLeft", "replayed"], "setDepartureAllotment"); eq([r.qty, r.reserved, r.publicLeft, r.replayed], [3, 3, 1, false], "ผล");
      failIs(await acall("setDepartureAllotment", SC(), { departureId: d, agentAccountId: ACC.PTD, qty: 5, expectedQty: 3 }, O), "SOLD_OUT", "เกิน");
      failIs(await acall("setDepartureAllotment", SC(), { departureId: d, agentAccountId: ACC.PTD, qty: 2, expectedQty: 1 }, O), "STALE", "STALE");
      const a = await allotOf(d, ACC.PTD); eq([a?.qty, iso(a?.releaseAt)], [3, BKK("2027-03-18", "00:00").toISOString()], "แถว (releaseAt จาก A18 = 2)");
      ok((await audits(tA, "agency.quota.set")) >= 1, "audit"); await invOk("G-4");
    });
    await st("G-5", "[service] releaseAllotmentNow: {releasedQty, replayed false} · ซ้ำ ⇒ replayed true releasedQty เดิม · audit agency.quota.release · event 1", async () => {
      const d = await mkDep(); const a = await fxAllot(d, ACC.PTD, 5, REL20);
      const r1 = await acall("releaseAllotmentNow", SC(), { allotmentId: a }, O); keysAre(r1, ["ok", "releasedQty", "replayed"], "releaseAllotmentNow"); eq([r1.ok, r1.releasedQty, r1.replayed], [true, 5, false], "ครั้งแรก");
      const r2 = await acall("releaseAllotmentNow", SC(), { allotmentId: a }, O); eq([r2.ok, r2.releasedQty, r2.replayed], [true, 5, true], "ซ้ำ");
      eq([(await dep(d)).reserved, (await outbox(EVENT_A1, "allotmentId", a)).length], [0, 1], "รอบ/event"); ok((await audits(tA, "agency.quota.release")) >= 1, "audit");
    });
    await st("G-6", "[service] listDepartureAllotments: แถว + code/displayName · ไม่มีคีย์ NEVER_SHOW_TO_SHOP_KEYS · STAFF มีแค่ trips.departure.view อ่านได้ · ไม่มีสิทธิ์ ⇒ FORBIDDEN", async () => {
      const d = await mkDep(); await fxAllot(d, ACC.PTD, 2, REL20);
      const r = await acall("listDepartureAllotments", SC(), { departureIds: [d] }, O); ok(r.ok === true, fmt(r));
      keysAre(r, ["ok", "items"], "listDepartureAllotments"); const rows = asArr(r.items); ok(rows.length === 1 && typeof rows[0].code === "string" && "displayName" in rows[0], `แถว: ${fmt(rows)}`);
      eq(["departureId", "allotmentId", "agentAccountId", "qty", "used", "held", "returnedToPublic", "releaseAt", "releasedAt", "releasedQty", "allotLeft"].filter((k) => !(k in rows[0])), [], "แถว §5.3 ขาดฟิลด์");
      const never = (AGI.mod?.NEVER_SHOW_TO_SHOP_KEYS as string[] | undefined) ?? []; const leak = never.filter((k) => JSON.stringify(r).includes(`"${k}"`)); eq(leak, [], "คีย์ต้องห้าม");
      ok(R(await acall("listDepartureAllotments", SC("dv"), { departureIds: [d] }, O)).ok === true, "trips.departure.view");
      eq(R(await acall("listDepartureAllotments", SC("none"), { departureIds: [d] }, O)).code, "FORBIDDEN", "ไม่มีสิทธิ์");
    });
    await st("G-7", "[service] agentQuotaSummary {openAllotments, seats, departures} ของบัญชี SUSPENDED (โควตาค้าง 2 รอบ)", async () => {
      const d1 = await mkDep(), d2 = await mkDep({ date: "2027-03-21" }); await fxAllot(d1, ACC.SU, 4, REL20); await fxAllot(d2, ACC.SU, 6, BKK("2027-03-19", "00:00"));
      const r = await acall("agentQuotaSummary", SC(), { agentAccountId: ACC.SU }, O); ok(r.ok === true, fmt(r));
      keysAre(r, ["ok", "openAllotments", "seats", "departures"], "agentQuotaSummary"); ok(Number(r.seats) >= 10 && Number(r.departures) >= 2 && Number(r.openAllotments) >= 2, `summary: ${fmt(r)}`);
    });
    await st("G-8", "[service] หยุดขาย: ไม่ระบุรอบ/สินค้า ⇒ SCOPE_REQUIRED · ช่องทาง WEB ⇒ CHANNEL_NOT_AGENT · to ≤ from ⇒ BAD_RANGE · สร้างซ้ำมิติเดิม ⇒ replayed แถวเดิม · ยก ⇒ liftedAt · ยกซ้ำไม่ throw · audit create/lift", async () => {
      const base = { agentAccountId: ACC.PTD, reason: "ค้างชำระ" };
      failIs(await acall("createAgentStopSell", SC(), base, O), "SCOPE_REQUIRED", "scope");
      failIs(await acall("createAgentStopSell", SC(), { ...base, productId: PRD.DEEP.id, channel: "WEB" }, O), "CHANNEL_NOT_AGENT", "channel");
      failIs(await acall("createAgentStopSell", SC(), { ...base, productId: PRD.DEEP.id, from: "2027-03-05T00:00:00.000Z", to: "2027-03-04T00:00:00.000Z" }, O), "BAD_RANGE", "range");
      const c1 = await acall("createAgentStopSell", SC(), { ...base, productId: PRD.DEEP.id, channel: "AGENT_PORTAL" }, O); ok(c1.ok === true, fmt(c1)); keysAre(c1, ["ok", "id", "replayed"], "createAgentStopSell"); eq(c1.replayed, false, "ครั้งแรก");
      const ls = await acall("listAgentStopSells", SC(), { agentAccountId: ACC.PTD }, O); keysAre(ls, ["ok", "items"], "listAgentStopSells"); ok(asArr(ls.items).some((x) => x.id === c1.id), `list ไม่มีแถวที่สร้าง: ${fmt(ls)}`);
      const c2 = await acall("createAgentStopSell", SC(), { ...base, productId: PRD.DEEP.id, channel: "AGENT_PORTAL" }, O); eq([c2.ok, c2.replayed, c2.id], [true, true, c1.id], "ซ้ำ");
      const l1 = await acall("liftAgentStopSell", SC(), { id: c1.id }, O); ok(l1.ok === true, fmt(l1)); keysAre(l1, ["ok", "id", "replayed"], "liftAgentStopSell"); ok(R(await acall("liftAgentStopSell", SC(), { id: c1.id }, O)).ok !== "THROW", "ยกซ้ำ");
      ok((await q(`SELECT 1 FROM "AgentStopSell" WHERE id = $1 AND "liftedAt" IS NOT NULL`, [c1.id])).length === 1, "liftedAt");
      eq([(await audits(tA, "agency.stopsell.create")) >= 1, (await audits(tA, "agency.stopsell.lift")) >= 1], [true, true], "audit");
    });
    await st("G-9", "[service] สิทธิ์ §5.7: STAFF ไม่มี agency.quota.edit ⇒ FORBIDDEN (save/set/release/stop-sell) ไม่เขียน · STAFF quota.view อ่าน list ได้ · STAFF quota.edit ทำได้", async () => {
      const d = await mkDep(); const a = await fxAllot(d, ACC.BP, 2, REL20);
      for (const u of ["qv", "none"]) {
        eq(R(await acall("setDepartureAllotment", SC(u), { departureId: d, agentAccountId: ACC.PTD, qty: 1, expectedQty: null }, O)).code, "FORBIDDEN", `${u} set`);
        eq(R(await acall("releaseAllotmentNow", SC(u), { allotmentId: a }, O)).code, "FORBIDDEN", `${u} release`);
        eq(R(await acall("saveAllotmentBlock", SC(u), { agentAccountId: ACC.PTD, productId: PRD.RACHA.id, qtyPerSlot: 1, active: true }, O)).code, "FORBIDDEN", `${u} save`);
        eq(R(await acall("createAgentStopSell", SC(u), { agentAccountId: ACC.PTD, productId: PRD.RACHA.id, reason: "x" }, O)).code, "FORBIDDEN", `${u} stopsell`);
      }
      eq([(await allotOf(d, ACC.PTD)), (await allot(a)).releasedAt], [undefined, null], "ไม่เขียน");
      ok(R(await acall("listAllotmentBlocks", SC("qv"), {}, O)).ok === true, "qv list");
      ok(R(await acall("setDepartureAllotment", SC("qe"), { departureId: d, agentAccountId: ACC.PTD, qty: 1, expectedQty: null }, O)).ok === true, "qe set");
    });
    await st("G-10", "[service] แยกร้าน: บัญชี/รอบ/โควตา/หยุดขายของร้าน B ใต้ ctx ร้าน A ⇒ NOT_FOUND ข้อความเดียวกับ id ที่ไม่มี · ไม่มีแถวเปลี่ยนในร้าน B", async () => {
      const dB = await mkDep({ k: "B" }); const aB = await fxAllot(dB, ACC.BB, 2, REL20); const before = [await csh(dB), qurt(await allot(aB))];
      const ref = R(await acall("releaseAllotmentNow", SC(), { allotmentId: "a14qcnope" }, O)); eq(ref.code, "NOT_FOUND", "id ไม่มี");
      const outs = [await acall("releaseAllotmentNow", SC(), { allotmentId: aB }, O), await acall("setDepartureAllotment", SC(), { departureId: dB, agentAccountId: ACC.BB, qty: 3, expectedQty: 2 }, O),
        await acall("setDepartureAllotment", SC(), { departureId: await mkDep(), agentAccountId: ACC.BB, qty: 1, expectedQty: null }, O), await acall("agentQuotaSummary", SC(), { agentAccountId: ACC.BB }, O),
        await acall("listDepartureAllotments", SC(), { departureIds: [dB] }, O)];
      for (const [i, r] of outs.entries()) { if (i === 4 && r.ok === true) { eq(asArr(r.items).length, 0, "list ร้าน B ต้องว่าง"); continue; } eq([r.code, r.message], [ref.code, ref.message], `ข้อ ${i}`); }
      eq([await csh(dB), qurt(await allot(aB))], before, "ร้าน B ไม่เปลี่ยน");
    });
    await st("G-11", "[service] บริการไม่ throw: ctx ผิดรูป / input ไม่ใช่ object ⇒ ok:false (NOT_FOUND|VALIDATION|FORBIDDEN)", async () => {
      for (const n of AGENCY_A1_FNS) { const r1 = await acall(n, {} as Rec, {}, O), r2 = await acall(n, SC(), "x" as unknown as Rec, O); ok(r1.ok === false && r2.ok === false, `${n}: ${fmt([r1, r2])}`); }
    });
    await st("G-12", "[service] listAllotmentBlocks: ค่าที่ resolve + ป้ายที่มา (แม่แบบ/ค่าตั้ง · Q-11) ต่อแถว", async () => {
      const r = await acall("listAllotmentBlocks", SC(), { agentAccountId: ACC.BP }, O); ok(r.ok === true, fmt(r));
      keysAre(r, ["ok", "items"], "listAllotmentBlocks"); const rows = asArr(r.items); ok(rows.length >= 1, "ไม่มีแถว");
      const res = rows.map((x) => x.resolved).filter((x) => x !== null); ok(res.length >= 1, `ไม่มีแถวที่ resolve: ${fmt(rows[0])}`);
      for (const x of res) for (const k of ["freeSale", "requestFirst", "holdMinutes", "requestHours", "maxSeats", "releaseDays"]) { const e = R(R(x)[k]); keysAre(e, ["value", "source"], `resolved.${k}`); ok(e.source === "BLOCK" || e.source === "SETTING", `ป้ายที่มา ${k}: ${fmt(e)} (H6: "BLOCK" | "SETTING")`); }
      const bl = rows.find((x) => x.resolved !== null && x.releaseDaysBefore !== null); if (bl) eq(R(R(bl.resolved).releaseDays).source, "BLOCK", "แม่แบบระบุ releaseDaysBefore ⇒ ที่มา BLOCK");
    });
    await st("G-13", "[service] H5 ทั้งกลุ่ม G: ทุก AgencyFail ที่บริการร้านคืน มี code ∈ AGENCY_ERROR_CODES · ไม่มี PRODUCT_NOT_FOUND ทั้ง code/reason · มี message เป็นข้อความ", () => {
      ok(AG_FAILS.length >= 10, `เก็บผลล้มได้น้อยผิดปกติ ${AG_FAILS.length}`);
      const bad = AG_FAILS.filter(({ r }) => !AG_CODES().includes(String(r.code)) || r.code === "PRODUCT_NOT_FOUND" || r.reason === "PRODUCT_NOT_FOUND" || typeof r.message !== "string");
      eq(bad.map(({ fn, r }) => `${fn}:${String(r.code)}/${String(r.reason)}`), [], "AgencyFail นอกกติกา H5");
    });
  });

  // ═══════════════ D ยกเลิก/รวมรอบที่มีแต่โควตา §1.7 (MAJOR-1) ═══════════════
  await group("D", "ยกเลิกรอบแบบง่าย / รวมรอบ ที่มีแต่โควตา (ธง releaseAgentQuota · QUOTA_ONLY)", needTF("releaseAllotmentsInTx"), async () => {
    needFx();
    await st("D-1", "[service] cancelDeparture รอบ s0 h0 r4 (โควตา PTD) ไม่ส่งธง ⇒ HAS_BOOKINGS details {reason QUOTA_ONLY, agents 1, seats 4} · ไม่เปลี่ยน (§4.4 ซ)", async () => {
      const d = await mkDep({ k: "DEEP", date: "2027-03-22" }); const a = await fxAllot(d, ACC.PTD, 4, BKK("2027-03-20", "00:00"));
      const r = await call(T("cancelDeparture"), SC(), { unitId: uA, departureId: d, reason: "ลมแรง" }, { now: NOW });
      ok(r.ok === false && r.code === "HAS_BOOKINGS", `รหัส: ${fmt(r)}`); eq([R(r.details).reason, R(r.details).agents, R(r.details).seats], ["QUOTA_ONLY", 1, 4], "details");
      eq([(await dep(d)).status, (await allot(a)).releasedAt], ["OPEN", null], "ไม่เปลี่ยน");
    });
    await st("D-2", "[service] cancelDeparture + releaseAgentQuota: true ⇒ CANCELLED · โควตาคืน 4 (r 0) · event released · ธุรกรรมเดียว (I2 I6)", async () => {
      const d = await mkDep({ k: "DEEP", date: "2027-03-22" }); const a = await fxAllot(d, ACC.PTD, 4, BKK("2027-03-20", "00:00"));
      const r = await call(T("cancelDeparture"), SC(), { unitId: uA, departureId: d, reason: "ลมแรง", releaseAgentQuota: true }, { now: NOW }); ok(r.ok === true, fmt(r));
      eq([(await dep(d)).status, (await dep(d)).reserved, (await allot(a)).releasedQty, (await outbox(EVENT_A1, "allotmentId", a)).length], ["CANCELLED", 0, 4, 1], "ผล"); await invOk("D-2");
    });
    await st("D-3", "[service] ธงบนรอบที่ขายแล้ว (s 2 + โควตา) ⇒ HAS_BOOKINGS เดิม ไม่คืนโควตา (ธงใช้ได้เฉพาะ sold = held = 0)", async () => {
      const d = await mkDep({ k: "DEEP", date: "2027-03-22", sold: 2 }); const a = await fxAllot(d, ACC.PTD, 4, BKK("2027-03-20", "00:00"));
      const r = await call(T("cancelDeparture"), SC(), { unitId: uA, departureId: d, reason: "ลมแรง", releaseAgentQuota: true }, { now: NOW });
      eq([r.ok, r.code, (await allot(a)).releasedAt, (await dep(d)).status], [false, "HAS_BOOKINGS", null, "OPEN"], "ผล");
    });
    await st("D-4", "[service] รวมรอบ (decideBelowMin MERGE) รอบต่ำกว่าขั้นต่ำที่มีแต่โควตา: ไม่ส่งธง ⇒ MERGE_NEEDS_BOOKINGS + details QUOTA_ONLY · ส่งธง ⇒ รวมสำเร็จ โควตาคืน", async () => {
      const src = await mkDep({ k: "DEEP", date: "2027-03-23", minPax: 4 }); const tgt = await mkDep({ k: "DEEP", date: "2027-03-23", hm: "13:00", minPax: null }); const a = await fxAllot(src, ACC.PTD, 3, BKK("2027-03-21", "00:00"));
      const r1 = await call(T("decideBelowMin"), SC(), { unitId: uA, departureId: src, decision: "MERGE", targetDepartureId: tgt }, { now: NOW });
      ok(r1.ok === false && r1.code === "MERGE_NEEDS_BOOKINGS", `ไม่ส่งธง: ${fmt(r1)}`); eq(R(r1.details).reason, "QUOTA_ONLY", "details.reason");
      const r2 = await call(T("decideBelowMin"), SC(), { unitId: uA, departureId: src, decision: "MERGE", targetDepartureId: tgt, releaseAgentQuota: true }, { now: NOW });
      ok(r2.ok === true, `ส่งธง: ${fmt(r2)}`); eq([(await dep(src)).status, (await allot(a)).releasedQty, (await dep(src)).reserved], ["CANCELLED", 3, 0], "หลังรวม"); await invOk("D-4");
    });
    await st("D-5", "[service] decideBelowMin CANCEL ของรอบที่มีแต่โควตา + ธง ⇒ CANCELLED · โควตาคืน (ทาง BELOW_MIN ของ §1.7)", async () => {
      const d = await mkDep({ k: "DEEP", date: "2027-03-24", minPax: 4 }); const a = await fxAllot(d, ACC.PTD, 2, BKK("2027-03-22", "00:00"));
      const r = await call(T("decideBelowMin"), SC(), { unitId: uA, departureId: d, decision: "CANCEL", reason: "คนไม่ถึงขั้นต่ำ", releaseAgentQuota: true }, { now: NOW });
      ok(r.ok === true, fmt(r)); eq([(await dep(d)).status, (await allot(a)).releasedQty], ["CANCELLED", 2], "ผล"); await invOk("D-5");
    });
  });

  // ═══════════════ X ที่ว่าง §1.8 + ฐาน X31 (Q-12) ═══════════════
  await group("X", "เพดาน X31 ฐาน capacity − reserved (Q-12 · หนี้ T0.4c)", () => (quotaBuilt ? null : `ไม่มี ${QUOTA}`), async () => {
    needFx();
    await st("X-1", "[service] รอบ c20 r10 · X31 50% ⇒ เพดาน ceil((20−10)×50/100) = 5: ตะกร้า 3 · 1 · 1 ⇒ ได้ (รวม 5) · ตะกร้าที่สี่ 2 ⇒ HOLD_LIMIT PUBLIC_UNPAID_SHARE (ฐานเดิม ceil(20×50%) = 10 จะผ่าน)", async () => {
      const d = await mkDep({ k: "U2", capacity: 20 }); await fxAllot(d, ACC.RU, 10, REL20);
      const ph = (n: number) => call(T("placeHold"), PUB(NOW, uA2), { departureId: d, qty: n, idempotencyKey: key(), capKey: `basket:${hex(16)}` });
      V(await ph(3), "ตะกร้าแรก 3 (ยกเว้นตะกร้าแรก)"); V(await ph(1), "ตะกร้าสอง 1 (3+1=4 ≤ 5)"); V(await ph(1), "ตะกร้าสาม 1 (4+1=5 ≤ 5)");
      codeR(await ph(2), "HOLD_LIMIT", "ตะกร้าสี่ 2 (5+2=7 > 5 · ฐานเดิม 10 ผ่าน)", "PUBLIC_UNPAID_SHARE");
    });
    await st("X-2", "[service] reserved = 0 ⇒ เพดานเท่าเดิม (ข้อสอบ t0.4c ไม่เปลี่ยน): c20 r0 · 4+1+2 = 7 ≤ 10 ⇒ ได้", async () => {
      const d = await mkDep({ k: "U2", capacity: 20 });
      const ph = (n: number) => call(T("placeHold"), PUB(NOW, uA2), { departureId: d, qty: n, idempotencyKey: key(), capKey: `basket:${hex(16)}` });
      V(await ph(4), "4"); V(await ph(1), "1"); V(await ph(2), "2");
    });
  });

  // ═══════════════ EV event §5.8 ═══════════════
  await group("EV", "event agency.allotment.released (§5.8)", needTF("releaseAllotmentsInTx"), async () => {
    needFx();
    await st("EV-1", "[service] คืน 0 ที่ (ทุกที่ของโควตาขายไปแล้ว) ⇒ ยังตั้ง releasedAt releasedQty 0 (§4.4 ค ท้าย) · released มีแถว qty 0 · event = 0 พอดี (H8 · มติ §11 รัดรอบ 1)", async () => {
      const d = await mkDep(); const a = await fxAllot(d, ACC.PTD, 2, REL20); const h = await fxHold(d, ACC.PTD, { allot: a, qa: 2, expiresAt: addMin(NOW, 600) }); await fxConvert(h);
      const v = V(await relA(d, "NOW", NOW), "คืน"); const ev = (await outbox(EVENT_A1, "allotmentId", a)).map((x) => x.payload.qty);
      eq(asArr(v.released).map((x) => [x.allotmentId, x.qty]), [[a, 0]], "released รวมแถวที่คืน 0");
      eq(qurt(await allot(a)), [2, 2, 0, 0, 0], "แถว"); eq(ev, [], "event (H8: คืน 0 ⇒ ไม่มี event)"); eq((await dep(d)).reserved, 0, "reserved");
    });
    await st("EV-2", "[service] payload = {allotmentId, slotId, qty, agentAccountId} เท่านั้น (id + จำนวน · ไม่มีชื่อ/ราคา/ข้อมูลลูกค้า) · แถว outbox อยู่ร้านของโควตา", async () => {
      const rows = await q<{ payload: Rec; tenantId: string }>(`SELECT payload, "tenantId" FROM "OutboxEvent" WHERE "tenantId" = ANY($1::text[]) AND type = $2 LIMIT 20`, [tenantIds, EVENT_A1]);
      ok(rows.length > 0, "ยังไม่มี event"); const extra = rows.flatMap((r) => Object.keys(r.payload).filter((k) => !["allotmentId", "slotId", "qty", "agentAccountId"].includes(k)));
      eq([...new Set(extra)], [], "ฟิลด์เกิน");
    });
  });

  // ═══════════════ EX ตัวอย่างคิดมือ §4.4 ═══════════════
  await group("EX", "ตัวอย่างคิดมือ §4.4 (ก ข จ ช ซ) — ตรงทุกช่อง · เวลาโดย ctx.now", needTF("grantFromBlockInTx", "setAllotmentInTx", "runReleaseAllotments", "departureAllotmentsOf", "pullAllotmentForCounterInTx", "releaseAllotmentsInTx"), async () => {
    needFx();
    const N10 = Z("2026-11-10T03:00:00Z"), REL14 = Z("2026-11-11T17:00:00Z");
    /** H7: convertCoreTx(…, allowAllot = true) ระดับไฟล์ capacity.ts (ทางที่ส่งออกยังปิด — K-1) */
    const convPrim = async (holdId: string, now: Date) => {
      const cf = CAPF.mod; ok(cf && typeof cf.convertCoreTx === "function" && typeof cf.gateOfTx === "function" && typeof cf.parseCtx === "function", `${NB}: capacity.ts ไม่ส่งออก convertCoreTx/gateOfTx/parseCtx ระดับไฟล์ (${CAPF.err.slice(0, 80)})`);
      return inTx(tA, uA, async (tx) => { const g = await (cf!.gateOfTx as AnyFn)(tx, { tenantId: tA, unitId: uA }); const pc = R((cf!.parseCtx as AnyFn)(C({ now }))); if (pc.ok !== true) throw new Error(`parseCtx ${fmt(pc)}`); return { ok: true, value: await (cf!.convertCoreTx as AnyFn)(tx, g, pc.c, holdId, undefined, undefined, true) }; });
    };
    /** H7: returnAllotSeatsInTx ระดับไฟล์ quota.ts (5b/5c · returnToQuota = X25 จาก snapshot) */
    const retPrim = async (d: string, a: string, qty: number, returnToQuota: boolean, now: Date) => {
      const f = QF.mod?.returnAllotSeatsInTx; ok(typeof f === "function", `${NB}: quota.ts ไม่ส่งออก returnAllotSeatsInTx ระดับไฟล์ (${QF.err.slice(0, 80)})`);
      return inTx(tA, uA, (tx) => (f as AnyFn)(tx, C({ now }), { departureId: d, allotmentId: a, qty, returnToQuota }) as Promise<unknown>);
    };
    const allotLeftAt = async (d: string, now: Date) => { const r = await call(T("departureAllotmentsOf"), C({ now }), { departureIds: [d] }); return asArr(R(r).value ?? r)[0]?.allotLeft; };
    await st("EX-1", "[service] ก ส. 14 พ.ย. ราชา: 0 สร้างจากแม่แบบ 24/0/0/10 pub 14 → 1 ขายตรง 6 → 2 PTD ถือ 6 (ฟิกซ์เจอร์) 24/6/6/4 → 3 แปลง (primitive convertCoreTx allowAllot · H7) 24/12/0/4 → 4 ขาย 3 24/15/0/4 pub 5 → 5 งานคืน 12 พ.ย. 00:00 ⇒ 24/15/0/0 · PTD 10/6/0/0 rel 4 · pub 9 (ภาพ 11)", async () => {
      const d = await mkDep({ date: "2026-11-14" }); const bl = await fxBlock(ACC.PTD, "RACHA", { qty: 10, days: 2 });
      const g = V(await txFn("grantFromBlockInTx", tA, uA, SYS(N10), { departureId: d, agentAccountId: ACC.PTD, qtyWanted: 10, releaseAt: iso(REL14), blockId: bl }), "0");
      const a = String(g.allotmentId); const T0 = [await csh(d), await pubLeft(d)];
      await staffSell(d, 6, N10); const T1 = [await csh(d), await pubLeft(d)];
      const h = await fxHold(d, ACC.PTD, { allot: a, qa: 6, expiresAt: Z("2026-11-11T03:00:00Z") }); const T2 = [await csh(d), qurt(await allot(a)), await pubLeft(d)];
      V(await convPrim(h, N10), "3 แปลง (primitive allowAllot · H7)"); const T3 = [await csh(d), qurt(await allot(a)), await pubLeft(d)]; // รอบ 1: แทนฟิกซ์เจอร์ fxConvert
      await staffSell(d, 3, N10); const T4 = [await csh(d), await pubLeft(d)];
      eq([T0, T1, T2, T3, T4], [[[24, 0, 0, 10], 14], [[24, 6, 0, 10], 8], [[24, 6, 6, 4], [10, 0, 6, 0, null], 8], [[24, 12, 0, 4], [10, 6, 0, 0, null], 8], [[24, 15, 0, 4], 5]], "ขั้น 0–4");
      eq([await allotLeftAt(d, addMin(REL14, -1)), await allotLeftAt(d, addMin(REL14, 5))], [4, 0], "allotLeft ก่อน/หลังเที่ยงคืน (งานยังไม่วิ่ง · MINOR-5)");
      JV(await runRelease(REL14), "5 งานคืน"); eq([await csh(d), qurt(await allot(a)), await pubLeft(d)], [[24, 15, 0, 0], [10, 6, 0, 0, 4], 9], "ขั้น 5"); await invOk("EX-1");
    });
    const dB16 = async () => { const d = await mkDep({ date: "2026-11-16", sold: 4 }); const a = String(V(await setA(d, ACC.PTD, 10, null, Z("2026-11-13T17:00:00Z"), Z("2026-11-12T11:00:00Z")), "ข0").allotmentId); return { d, a }; };
    await st("EX-2", "[service] ข จ. 16: 0 24/4/0/10 pub 10 → 1 PTD ถือ 3 (หมด 14 พ.ย. 09:00) 24/4/3/7 → 2 คืน 14 พ.ย. 00:00 = 7 ⇒ 24/4/3/0 pub 17 → 3ก หมดเวลา (สาขาคืนแล้ว) ⇒ 24/4/0/0 · 10/0/0/3 rel 7 · pub 20", async () => {
      const { d, a } = await dB16(); const s0 = [await csh(d), await pubLeft(d)];
      await fxHold(d, ACC.PTD, { allot: a, qa: 3, expiresAt: Z("2026-11-14T02:00:00Z") }); const s1 = [await csh(d), qurt(await allot(a)), await pubLeft(d)];
      JV(await runRelease(Z("2026-11-13T17:00:00Z")), "2"); const s2 = [await csh(d), qurt(await allot(a)), await pubLeft(d)];
      JV(await sweep(Z("2026-11-14T02:00:00Z")), "3ก"); const s3 = [await csh(d), qurt(await allot(a)), await pubLeft(d)];
      eq([s0, s1, s2, s3], [[[24, 4, 0, 10], 10], [[24, 4, 3, 7], [10, 0, 3, 0, null], 10], [[24, 4, 3, 0], [10, 0, 3, 0, 7], 17], [[24, 4, 0, 0], [10, 0, 0, 3, 7], 20]], "ข 0–3ก"); await invOk("EX-2");
    });
    await st("EX-8", "[service] ข 3ข (H7): จ. 16 PTD ถือ 3 → 14 พ.ย. 00:00 คืน 7 (24/4/3/0) → 08:00 แปลง (primitive convertCoreTx allowAllot) ⇒ 24/7/0/0 · PTD 10/3/0/0 rel 7 · pub 17 · I6", async () => {
      const { d, a } = await dB16(); const h = await fxHold(d, ACC.PTD, { allot: a, qa: 3, expiresAt: Z("2026-11-14T02:00:00Z") });
      JV(await runRelease(Z("2026-11-13T17:00:00Z")), "2 คืน"); eq([await csh(d), qurt(await allot(a))], [[24, 4, 3, 0], [10, 0, 3, 0, 7]], "หลังคืน");
      const v = V(await convPrim(h, Z("2026-11-14T01:00:00Z")), "3ข แปลง"); eq([v.qty, v.sold], [3, 7], "ผลแปลง");
      eq([await csh(d), qurt(await allot(a)), await pubLeft(d)], [[24, 7, 0, 0], [10, 3, 0, 0, 7], 17], "3ข"); await invOk("EX-8");
    });
    await st("EX-9", "[service] ง ยกเลิกหลังขาย (H7 · primitive returnAllotSeatsInTx · จ. 16 ก่อนคืน s6 r8 PTD u2): X25 จริง ⇒ s4 r10 u0 pub 10 · X25 เท็จ ⇒ s4 r8 u0 rtp2 pub 12 · หลังวันคืน ⇒ s−2 u−2 rtp+2 pub +2 · I6", async () => {
      const T0 = Z("2026-11-12T11:00:00Z");
      const mk = async () => { const { d, a } = await dB16(); const h = await fxHold(d, ACC.PTD, { allot: a, qa: 2, expiresAt: Z("2026-11-13T00:00:00Z") }); V(await convPrim(h, T0), "แปลง 2"); return { d, a }; };
      const x = await mk(); eq([await csh(x.d), qurt(await allot(x.a)), await pubLeft(x.d)], [[24, 6, 0, 8], [10, 2, 0, 0, null], 10], "เริ่ม s6 r8 u2");
      const vx = V(await retPrim(x.d, x.a, 2, true, T0), "X25 จริง"); keysAre(vx, ["departureId", "capacity", "sold", "held", "reserved", "status"], "returnAllotSeatsInTx");
      eq([await csh(x.d), qurt(await allot(x.a)), await pubLeft(x.d)], [[24, 4, 0, 10], [10, 0, 0, 0, null], 10], "X25 จริง (5b)");
      const y = await mk(); V(await retPrim(y.d, y.a, 2, false, T0), "X25 เท็จ"); eq([await csh(y.d), qurt(await allot(y.a)), await pubLeft(y.d)], [[24, 4, 0, 8], [10, 0, 0, 2, null], 12], "X25 เท็จ (5c)");
      const z = await mk(); JV(await runRelease(Z("2026-11-13T17:00:00Z")), "คืน"); eq([await csh(z.d), qurt(await allot(z.a)), await pubLeft(z.d)], [[24, 6, 0, 0], [10, 2, 0, 0, 8], 18], "หลังวันคืน");
      V(await retPrim(z.d, z.a, 2, true, Z("2026-11-14T01:00:00Z")), "หลังวันคืน X25 จริง"); eq([await csh(z.d), qurt(await allot(z.a)), await pubLeft(z.d)], [[24, 4, 0, 0], [10, 0, 0, 2, 8], 20], "หลังวันคืน ⇒ 5c");
      codeR(await retPrim(z.d, z.a, 1, false, Z("2026-11-14T01:00:00Z")), "STATE_CONFLICT", "คืนเกิน used"); await invOk("EX-9");
    });
    await st("EX-3", "[service] ข 3ค: หมดเวลา 13 พ.ย. 20:00 ก่อนคืน ⇒ 24/4/0/10 · PTD 10/0/0/0 · pub 10", async () => {
      const { d, a } = await dB16(); await fxHold(d, ACC.PTD, { allot: a, qa: 3, expiresAt: Z("2026-11-13T13:00:00Z") });
      JV(await sweep(Z("2026-11-13T13:00:00Z")), "3ค"); eq([await csh(d), qurt(await allot(a)), await pubLeft(d)], [[24, 4, 0, 10], [10, 0, 0, 0, null], 10], "3ค"); await invOk("EX-3");
    });
    await st("EX-4", "[service] ข 3ง / ST-15: hold หมดตรง expiresAt = releaseAt — ลำดับ (ก) ตัวกวาดก่อน ⇒ 24/4/0/10 แล้วงานคืน 10 ⇒ pub 20 · (ข) งานคืนก่อน (คืน 7) แล้วตัวกวาด (rtp 3) ⇒ pub 20 · (ค) พร้อมกัน ×3 ⇒ pub 20 · I6 ทุกแบบ", async () => {
      const R14 = Z("2026-11-13T17:00:00Z"); const out: unknown[] = [];
      const x = await dB16(); await fxHold(x.d, ACC.PTD, { allot: x.a, qa: 3, expiresAt: R14 });
      JV(await sweep(R14), "ก กวาด"); out.push(await csh(x.d)); JV(await runRelease(R14), "ก คืน"); out.push([qurt(await allot(x.a)), await pubLeft(x.d)]);
      const y = await dB16(); await fxHold(y.d, ACC.PTD, { allot: y.a, qa: 3, expiresAt: R14 });
      JV(await runRelease(R14), "ข คืน"); out.push(qurt(await allot(y.a))); JV(await sweep(R14), "ข กวาด"); out.push([qurt(await allot(y.a)), await pubLeft(y.d)]);
      eq(out, [[24, 4, 0, 10], [[10, 0, 0, 0, 10], 20], [10, 0, 3, 0, 7], [[10, 0, 0, 3, 7], 20]], "ลำดับ ก/ข");
      const zs = await Promise.all([0, 1, 2].map(() => dB16()));
      for (const z of zs) await fxHold(z.d, ACC.PTD, { allot: z.a, qa: 3, expiresAt: R14 });
      const rs = await withTimer(par([() => sweep(R14), () => runRelease(R14), () => sweep(R14), () => runRelease(R14)]), 90_000, "3ง พร้อมกัน"); noThrow(rs, "3ง");
      JV(await sweep(R14), "กวาดท้าย"); JV(await runRelease(R14), "คืนท้าย");
      eq(await Promise.all(zs.map((z) => pubLeft(z.d))), [20, 20, 20], "พร้อมกัน pub"); await invOk("EX-4");
    });
    await st("EX-5", "[service] จ ต้องขอก่อน (ดำน้ำลึก c12 s2 · ไม่มีโควตา): hold AGENT_REQUEST qp 2 (ฟิกซ์เจอร์) pub 8 · ไม่ตอบ +2 ชม. ⇒ ตัวกวาด hold EXPIRED + คำขอ EXPIRED (ธุรกรรมเดียว) pub 10 · (แทน) พนักงานปล่อย ⇒ คำขอ CANCELLED pub 10", async () => {
      const d1 = await mkDep({ k: "DEEP", date: "2026-11-16", sold: 2 }), d2 = await mkDep({ k: "DEEP", date: "2026-11-16", sold: 2 }); const T0 = Z("2026-11-12T11:00:00Z");
      const h1 = await fxHold(d1, ACC.PTD, { qp: 2, purpose: "AGENT_REQUEST", expiresAt: addMin(T0, 120) }); const r1 = await fxRequest(h1);
      const h2 = await fxHold(d2, ACC.PTD, { qp: 2, purpose: "AGENT_REQUEST", expiresAt: addMin(T0, 240) }); const r2 = await fxRequest(h2);
      eq(await pubLeft(d1), 8, "pub ระหว่างรอ");
      JV(await sweep(addMin(T0, 120)), "กวาด"); eq([(await holdRow(h1)).status, (await reqRow(r1)).status, await pubLeft(d1)], ["EXPIRED", "EXPIRED", 10], "ไม่ตอบ");
      ok((await reqRow(r1)).status === "EXPIRED", "I9");
      V(await call(T("releaseHold"), C({ now: addMin(T0, 30) }), { holdId: h2, reason: "ร้านปล่อย" }), "ปล่อย"); eq([(await reqRow(r2)).status, await pubLeft(d2)], ["CANCELLED", 10], "ปล่อย"); await invOk("EX-5");
    });
    await st("EX-6", "[service] ช ดึงโควตาหน้าร้าน (พฤ. 19 · s3 r10 pub 11): ขาย 13 ขาด 2 ⇒ ดึง 2 (PTD q 10→8 · r 8) แล้วถือ 13 ⇒ s3 h13 r8 pub 0 · allotLeft 8 · ขาดเกิน allotLeft ⇒ SOLD_OUT", async () => {
      const d = await mkDep({ date: "2026-11-19", sold: 3 }); const a = await fxAllot(d, ACC.PTD, 10, Z("2026-11-16T17:00:00Z")); const N = Z("2026-11-12T11:00:00Z");
      eq(await pubLeft(d), 11, "ก่อน");
      const v = V(await txFn("pullAllotmentForCounterInTx", tA, uA, C({ now: N }), { departureId: d, allotmentId: a, qty: 2 }), "ดึง 2"); eq([v.reserved, v.allotLeft], [8, 8], "ผลดึง");
      V(await staffHold(d, 13, N), "ถือ 13"); eq([await csh(d), (await allot(a)).qty, await pubLeft(d), await allotLeftAt(d, N)], [[24, 3, 13, 8], 8, 0, 8], "หลังดึง+ถือ");
      codeR(await txFn("pullAllotmentForCounterInTx", tA, uA, C({ now: N }), { departureId: d, allotmentId: a, qty: 9 }), "SOLD_OUT", "ขาดเกิน allotLeft"); await invOk("EX-6");
    });
    await st("EX-7", "[service] ซ T1.6 ยกเลิกรอบที่มี hold โควตา 2 ⇒ ปล่อย (r +2 บนรอบ CANCELLED) ⇒ งานคืนรอบถัดไป r → 0", async () => {
      const d = await mkDep({ k: "DEEP", date: "2026-11-16" }); const a = await fxAllot(d, ACC.PTD, 4, Z("2026-11-13T17:00:00Z")); await fxHold(d, ACC.PTD, { allot: a, qa: 2, expiresAt: Z("2026-11-13T00:00:00Z") });
      const N = Z("2026-11-12T11:00:00Z"); eq(await csh(d), [12, 0, 2, 2], "ก่อน");
      const c = await call(T("cancelDepartureWithBookings"), SC(), { unitId: uA, departureId: d, expectedVersion: (await dep(d)).version, kind: "EXTERNAL", reason: "พายุเข้า", confirmBookings: 0, idempotencyKey: key() }, { now: N });
      ok(c.ok === true, `T1.6: ${fmt(c)}`); eq([(await dep(d)).status, await csh(d)], ["CANCELLED", [12, 0, 0, 4]], "หลังยกเลิก");
      JV(await runRelease(addMin(N, 15)), "งานคืน"); eq([(await dep(d)).reserved, (await allot(a)).releasedQty], [0, 4], "หลังงาน"); await invOk("EX-7");
    });
  });

  // ═══════════════ ST พายุ §7.4 (ชุดของ a1) ═══════════════
  // ═══════════════ N ข้อสอบรอบ 2 (มติ §12 รอบ 4 "ผู้เขียนข้อสอบ (รอบถัดไป) เพิ่มข้อ" + J1–J7 ของผู้สร้าง r2) ═══════════════
  //   N-1..3 J1 INTEGRITY สองทาง (รหัสตามมติผู้คุม · ops ERROR หนึ่งแถว · rollback ทั้งก้อน) · N-4 N-5 trips abort กลางธุรกรรมของ agency · N-6 J2 · N-7 J3 · N-8 J4 · N-9 J5 · N-10 J7
  //   N-11 พายุ กวาดหลายรอบ ∥ งานคืน ∥ ลดโควตา · N-12 N-13 รวมรอบ+ธงขณะมีการขายแทรก · N-14 drift Prisma ของ AgentRequest_holdId_key
  await group("N", "ข้อสอบรอบ 2 (มติ §12: J1–J7 · abort กลางธุรกรรม agency · พายุ · รวมรอบ∥ขาย · drift)", () => needTF("releaseAllotmentsInTx", "setAllotmentInTx", "runReleaseAllotments")() ?? needAG(...AGENCY_A1_FNS)(), async () => {
    needFx();
    const O = { now: NOW };
    const one = async <T extends pg.QueryResultRow>(sql: string, p: unknown[] = []) => (await q<T>(sql, p))[0];
    const nOf = async (sql: string, p: unknown[] = []) => Number((await one<{ n: number }>(sql, p))?.n ?? -1);
    const opsErr = (tenant?: string) => (tenant ? nOf(`SELECT count(*)::int AS n FROM "OpsEvent" WHERE level = 'ERROR' AND "tenantId" = $1`, [tenant]) : nOf(`SELECT count(*)::int AS n FROM "OpsEvent" WHERE level = 'ERROR'`));
    /** ภาพทั้งรอบ: แถวรอบ (ทุกคอลัมน์ รวม version/updatedAt) · ทุกแถวโควตาของรอบ · hold ของรอบ · จำนวน outbox/audit ของร้านข้อสอบ */
    const snapDep = async (d: string, withCounts = true) => ({
      dep: (await one<{ j: string }>(`SELECT row_to_json(x)::text AS j FROM "TripDeparture" x WHERE id = $1`, [d]))?.j,
      al: (await q<{ j: string }>(`SELECT row_to_json(x)::text AS j FROM "AgentAllotment" x WHERE "slotId" = $1 ORDER BY id`, [d])).map((r) => r.j),
      ho: (await q<{ j: string }>(`SELECT row_to_json(x)::text AS j FROM "TripHold" x WHERE "departureId" = $1 ORDER BY id`, [d])).map((r) => r.j),
      ...(withCounts ? { ob: await nOf(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = ANY($1::text[])`, [tenantIds]), au: await nOf(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = ANY($1::text[])`, [tenantIds]) } : {}),
    });
    const quotaAudits = async (d: string) => q<{ actorId: string | null; after: Rec }>(`SELECT "actorId", after FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'agency.quota.release' AND "targetId" = $2`, [tA, d]);
    const convPrim = async (holdId: string, now: Date) => {
      const cf = CAPF.mod; ok(cf && typeof cf.convertCoreTx === "function" && typeof cf.gateOfTx === "function" && typeof cf.parseCtx === "function", `${NB}: capacity.ts ไม่ส่งออก convertCoreTx/gateOfTx/parseCtx ระดับไฟล์`);
      return inTx(tA, uA, async (tx) => { const g = await (cf!.gateOfTx as AnyFn)(tx, { tenantId: tA, unitId: uA }); const pc = R((cf!.parseCtx as AnyFn)(C({ now }))); if (pc.ok !== true) throw new Error(`parseCtx ${fmt(pc)}`); return { ok: true, value: await (cf!.convertCoreTx as AnyFn)(tx, g, pc.c, holdId, undefined, undefined, true) }; });
    };
    /** ฟิกซ์เจอร์ INTEGRITY: รอบ DEEP (minPax 4) โควตา PTD 4 + BP 3 (Σ 7) แล้วปลอม reserved = 2 (< Σ) */
    const intFx = async (date: string) => {
      const d = await mkDep({ k: "DEEP", date, minPax: 4 }); const rel = BKK(addYmd(date, -2), "00:00");
      const a1 = await fxAllot(d, ACC.PTD, 4, rel), a2 = await fxAllot(d, ACC.BP, 3, rel);
      await q(`UPDATE "TripDeparture" SET reserved = 2 WHERE id = $1`, [d]); return { d, a1, a2 };
    };
    const intRestore = async (d: string) => { await q(`UPDATE "TripDeparture" SET reserved = 7 WHERE id = $1`, [d]); };
    /** J1 ทั่วไป: เรียกครั้งเดียว ⇒ ผลตามที่คาด · ไม่ throw · OpsEvent ERROR +1 พอดี (ของร้าน A และทั้งฐานเลน) · ภาพรอบเท่าเดิมทุกช่อง */
    const j1 = async (d: string, call1: () => Promise<Rec>, expect: (r: Rec) => void) => {
      const s0 = await snapDep(d); const e0 = await opsErr(tA), g0 = await opsErr();
      const r = await call1(); ok(r.ok !== "THROW" && r.ok !== "NONE", `throw/ไม่มีผล: ${fmt(r)}`); expect(r);
      eq([(await opsErr(tA)) - e0, (await opsErr()) - g0], [1, 1], "OpsEvent ระดับ ERROR ต่อการเรียกหนึ่งครั้ง (ร้าน · ทั้งฐาน)");
      eq(await snapDep(d), s0, "rollback ทั้งก้อน (แถวรอบ · ทุกแถวโควตา · hold · outbox · audit)");
    };
    await st("N-1", "[service] J1(a) releaseAllotmentNow เมื่อ reserved ของรอบ < Σ ที่จะคืน ⇒ {ok:false, code BAD_STATE, reason INTEGRITY} (H5 · มติผู้คุม) · ไม่ throw · OpsEvent ERROR 1 แถว · ทุกตัวนับของรอบ/ทุกแถวโควตา/outbox/audit เท่าเดิม", async () => {
      const x = await intFx("2027-03-27");
      try { await j1(x.d, () => acall("releaseAllotmentNow", SC(), { allotmentId: x.a1 }, O), (r) => eq([r.ok, r.code, r.reason], [false, "BAD_STATE", "INTEGRITY"], "ผล")); }
      finally { await intRestore(x.d); }
    });
    await st("N-2", "[service] J1(b) cancelDeparture + releaseAgentQuota บนรอบ INTEGRITY ⇒ {ok:false, code STATE_CONFLICT, details.reason INTEGRITY} · ไม่ throw · OpsEvent ERROR 1 แถว · rollback ทั้งก้อน (สถานะ OPEN · version เดิม)", async () => {
      const x = await intFx("2027-03-27");
      try { await j1(x.d, () => call(T("cancelDeparture"), SC(), { unitId: uA, departureId: x.d, reason: "ลมแรง", releaseAgentQuota: true }, O), (r) => eq([r.ok, r.code, R(r.details).reason], [false, "STATE_CONFLICT", "INTEGRITY"], "ผล")); }
      finally { await intRestore(x.d); }
    });
    await st("N-3", "[service] J1(c) decideBelowMin MERGE + releaseAgentQuota บนรอบ INTEGRITY ⇒ {ok:false, code STATE_CONFLICT, details.reason INTEGRITY} · ไม่ throw · OpsEvent ERROR 1 แถว · rollback ทั้งก้อน", async () => {
      const x = await intFx("2027-03-27"); const tgt = await mkDep({ k: "DEEP", date: "2027-03-27", hm: "13:00" });
      try { await j1(x.d, () => call(T("decideBelowMin"), SC(), { unitId: uA, departureId: x.d, decision: "MERGE", targetDepartureId: tgt, releaseAgentQuota: true }, O), (r) => eq([r.ok, r.code, R(r.details).reason], [false, "STATE_CONFLICT", "INTEGRITY"], "ผล")); }
      finally { await intRestore(x.d); }
    });
    /** แถวปลอมในร้าน B ที่ชน unique (agentAccountId, productKind, slotId) ทั่วฐานกับรอบของร้าน A — ตัวอ่าน/ล็อกของร้าน A ไม่เห็น (ผูก tenantId) ⇒ INSERT ของ trips ได้ 0 แถวหลัง reserve สำเร็จแล้ว = abort กลางทาง */
    const plantB = async (slotId: string, acc: string, slotDate: string) => insertRow("AgentAllotment", { id: rid("plant"), tenantId: tB, agentAccountId: acc, productKind: "TRIP", slotId, unitId: uB, productId: PRD.B.id, slotDate, qty: 0, releaseAt: BKK(addYmd(slotDate, -2), "00:00"), updatedAt: new Date() });
    await st("N-4", "[service] trips abort กลางธุรกรรมของ agency (saveAllotmentBlock 5 รอบ · รอบที่ 3 trips โยน STATE_CONFLICT หลัง reserve แล้ว): หน่วยงาน = tx ละรอบ (§1.3 · §5.4) ⇒ รอบที่ 3 ตัวนับ/แถว/hold/outbox เท่าเดิมทุกช่อง (ไม่มีครึ่งทาง) · รอบ 1 2 4 5 ได้แถว qty 2 · applied.created 4", async () => {
      await retire(); const P = PRD.AB ?? (await mkProd("AB", uA, 20));
      const days = ["2027-03-05", "2027-03-06", "2027-03-07", "2027-03-08", "2027-03-09"]; const ds: string[] = []; for (const dt of days) ds.push(await mkDep({ k: "AB", date: dt }));
      const victim = ds[2]; const plant = await plantB(victim, ACC.K3, days[2]);
      try {
        const s0 = await snapDep(victim, false); const ob0 = await nOf(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1 AND payload::text LIKE $2`, [tA, `%${victim}%`]);
        const r = await acall("saveAllotmentBlock", SC(), { agentAccountId: ACC.K3, productId: P.id, qtyPerSlot: 2, releaseDaysBefore: 2, active: true }, O);
        INFO.push(`N-4: saveAllotmentBlock ⇒ ${fmt(r)}`); ok(r.ok === true, `บันทึกแม่แบบ: ${fmt(r)}`);
        eq(await snapDep(victim, false), s0, "รอบที่ abort (ไม่มีครึ่งทาง)");
        eq([await nOf(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1 AND payload::text LIKE $2`, [tA, `%${victim}%`]), await nOf(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND after::text LIKE $2`, [tA, `%${victim}%`])], [ob0, 0], "outbox/audit ของรอบที่ abort");
        eq(await Promise.all([ds[0], ds[1], ds[3], ds[4]].map(async (d) => [qurt(await allotOf(d, ACC.K3)), (await dep(d)).reserved])), [0, 1, 3, 4].map(() => [[2, 0, 0, 0, null], 2]), "รอบอื่นสำเร็จครบ (ล้มรอบเดียวไม่หยุดทั้งก้อน)");
        eq(R(r.applied).created, 4, "applied.created");
      } finally { await q(`DELETE FROM "AgentAllotment" WHERE id = $1`, [plant]); await retire(); }
      await invOk("N-4");
    });
    await st("N-5", "[service] trips abort กลาง setDepartureAllotment: (ก) สร้าง — reserve +3 สำเร็จแล้ว INSERT ชน ⇒ ok:false (AGENCY_ERROR_CODES) ไม่ throw · รอบ/โควตา/outbox/audit เท่าเดิม · (ข) เพิ่มเกินที่ว่าง ⇒ SOLD_OUT (reason) · เท่าเดิมทุกช่อง", async () => {
      const dv = await mkDep(); const plant = await plantB(dv, ACC.BP, "2027-03-20");
      try {
        const s0 = await snapDep(dv); const r = await acall("setDepartureAllotment", SC(), { departureId: dv, agentAccountId: ACC.BP, qty: 3, expectedQty: null }, O);
        INFO.push(`N-5 (ก): ${fmt(r)}`); ok(r.ok === false && AG_CODES().includes(String(r.code)), `ต้องล้มด้วยรหัส agency: ${fmt(r)}`); eq(await snapDep(dv), s0, "(ก) ไม่มีครึ่งทาง");
      } finally { await q(`DELETE FROM "AgentAllotment" WHERE id = $1`, [plant]); }
      const ds = await mkDep({ sold: 20 }); await fxAllot(ds, ACC.BP, 2, REL20);
      const s1 = await snapDep(ds); failIs(await acall("setDepartureAllotment", SC(), { departureId: ds, agentAccountId: ACC.BP, qty: 7, expectedQty: 2 }, O), "SOLD_OUT", "(ข) เพิ่มเกิน"); eq(await snapDep(ds), s1, "(ข) ไม่มีครึ่งทาง");
      await invOk("N-5");
    });
    /** OpsEvent ที่มีคีย์ (ระบุเป็นสตริง JSON "<key>") — นับแถว */
    const keyRows = (source: string, k: string) => nOf(`SELECT count(*)::int AS n FROM "OpsEvent" WHERE source = $1 AND strpos(detail, $2) > 0`, [source, `"${k}"`]);
    const wallDay = new Date().toISOString().slice(0, 10);
    await st("N-6", "[service] J2 งานสร้างจากแม่แบบ: แม่แบบล้มถาวร (A18 ชั้นสินค้าเสีย ⇒ SETTINGS_INVALID) รายงานครั้งเดียวต่อ (แม่แบบ, รหัส, วันของ now) · รอบสองวันเดียวกัน ⇒ ไม่มีรายงานใหม่ (failed ยังมี) · วันถัดไป ⇒ รายงานใหม่ 1 · now ห่างนาฬิกาจริง (2027) ⇒ ไม่มีคีย์วันจริง", async () => {
      await retire(); const P = PRD.J2 ?? (await mkProd("J2", uA, 20)); await mkDep({ k: "J2", date: "2027-05-20" });
      const sv = await insertRow("SettingValue", { id: rid("sv"), tenantId: tA, key: "agency.quota.releaseDaysBefore", scope: "PRODUCT", scopeId: P.id, value: JSON.stringify("x"), updatedAt: new Date() });
      const bl = await fxBlock(ACC.PTD, "J2", { qty: 2, days: null });
      try {
        const N1 = Z("2027-05-02T03:00:00Z");
        const r1 = JV(await runMat(N1, [tA]), "รอบ 1"); const f1 = asArr(r1.failed).find((x) => x.blockId === bl);
        ok(f1 && typeof f1.code === "string", `ฟิกซ์เจอร์ต้องทำให้แม่แบบล้ม (failed ของรอบ 1 ไม่มีแม่แบบนี้): ${fmt(r1.failed)}`);
        const k1 = `${bl}:${String(f1!.code)}@2027-05-02`; INFO.push(`N-6: รหัสล้ม ${String(f1!.code)}`);
        eq(await keyRows("agency.jobs", k1), 1, `รอบ 1 รายงาน ${k1}`);
        const r2 = JV(await runMat(addMin(N1, 15), [tA]), "รอบ 2"); ok(asArr(r2.failed).some((x) => x.blockId === bl), `รอบ 2 failed ต้องยังมีแม่แบบ (ไม่หายเงียบ): ${fmt(r2.failed)}`);
        eq(await keyRows("agency.jobs", k1), 1, "รอบ 2 วันเดียวกัน ⇒ ไม่รายงานซ้ำ");
        JV(await runMat(addMin(N1, 24 * 60), [tA]), "วันถัดไป");
        eq([await keyRows("agency.jobs", `${bl}:${String(f1!.code)}@2027-05-03`), await keyRows("agency.jobs", k1), await keyRows("agency.jobs", `${bl}:${String(f1!.code)}@${wallDay}`)], [1, 1, 0], "วันถัดไปรายงานใหม่ 1 · คีย์วันจริง 0");
      } finally { await q(`DELETE FROM "SettingValue" WHERE id = $1`, [sv]); await retire(); }
    });
    await st("N-7", "[service] J3 งานคืนกันซ้ำรายวัน: รอบเดียวมีแถวล้ม 18 แถว (> 15) id/บัญชียาว ~200 ตัวอักษร (detail เกิน 3,500 ⇒ หลายก้อน) · now = 2027 (ห่างนาฬิกาจริง) ⇒ ทุกแถวรายงาน 1 ครั้งพอดี · ทุก detail เป็น JSON ครบ (ไม่ถูกตัด) · รอบสองวันเดียวกัน 0 · วันถัดไปครบ 1 · ไม่มีคีย์วันอื่น", async () => {
      const d = await mkDep({ k: "D", date: "2027-05-12" }); const rel = Z("2027-05-09T17:00:00Z"); const ids: string[] = [];
      for (let i = 0; i < 18; i++) { const id = `a14qcj3${"L".repeat(180)}${String(i).padStart(2, "0")}${hex(3)}`; ids.push(await insertRow("AgentAllotment", { id, tenantId: tD, agentAccountId: `a14qcj3acc${"A".repeat(170)}${hex(4)}`, productKind: "TRIP", slotId: d, unitId: uD, productId: PRD.D.id, slotDate: "2027-05-12", qty: 1, releaseAt: rel, updatedAt: new Date() })); }
      try {
        const N1 = Z("2027-05-10T03:00:00Z");
        const r1 = await withTimer(runRelease(N1, [tD]), 300_000, "N-7 รอบ 1"); ok(r1.ok !== "THROW", fmt(r1));
        const cnt = async (day: string) => Promise.all(ids.map((id) => keyRows("trips.jobs", `${id}@${day}`)));
        eq(await cnt("2027-05-10"), ids.map(() => 1), "รอบ 1: ทุกแถวรายงาน 1 ครั้ง");
        const dets = (await q<{ detail: string }>(`SELECT detail FROM "OpsEvent" WHERE source = 'trips.jobs' AND strpos(detail, $1) > 0`, [d])).map((x) => x.detail);
        const bad: string[] = []; const keys: string[] = [];
        for (const t of dets) { try { for (const x of asArr(JSON.parse(t))) if (typeof x.key === "string") keys.push(x.key); } catch { bad.push(t.slice(-40)); } }
        INFO.push(`N-7: ก้อนรายงาน ${dets.length} · ยาวสุด ${Math.max(...dets.map((t) => t.length))} ตัวอักษร`);
        eq(bad, [], "detail ถูกตัด/ไม่ใช่ JSON");
        const r2 = await withTimer(runRelease(addMin(N1, 15), [tD]), 300_000, "N-7 รอบ 2"); ok(r2.ok !== "THROW", fmt(r2));
        eq(await cnt("2027-05-10"), ids.map(() => 1), "รอบ 2 วันเดียวกัน ⇒ ไม่รายงานซ้ำ");
        const r3 = await withTimer(runRelease(addMin(N1, 24 * 60), [tD]), 300_000, "N-7 วันถัดไป"); ok(r3.ok !== "THROW", fmt(r3));
        eq(await cnt("2027-05-11"), ids.map(() => 1), "วันถัดไป: รายงานใหม่ครบ 1 ครั้ง");
        const allKeys = (await q<{ detail: string }>(`SELECT detail FROM "OpsEvent" WHERE source = 'trips.jobs' AND strpos(detail, $1) > 0`, [d])).flatMap((x) => { try { return asArr(JSON.parse(x.detail)).map((y) => String(y.key)); } catch { return ["UNPARSED"]; } });
        eq([...new Set(allKeys.filter((k) => ids.some((id) => k.startsWith(`${id}@`))).map((k) => k.slice(k.lastIndexOf("@") + 1)))].sort(), ["2027-05-10", "2027-05-11"], "วันในคีย์ (จาก now เท่านั้น)");
        eq(await nOf(`SELECT count(*)::int AS n FROM "AgentAllotment" WHERE id = ANY($1::text[]) AND "releasedAt" IS NOT NULL`, [ids]), 0, "แถวล้มไม่ถูกคืน");
      } finally { await q(`DELETE FROM "AgentAllotment" WHERE id = ANY($1::text[])`, [ids]); }
    });
    await st("N-8", "[service] J4 hold ที่อ้างแถวโควตาของรอบอื่น (ฟิกซ์เจอร์ I7 เพี้ยน): แปลง (primitive allowAllot) · พนักงานปล่อย · ตัวกวาด ⇒ ปฏิเสธ/ล้ม · แถวโควตาของรอบอื่นไม่ขยับ · ทั้งสองรอบเท่าเดิม", async () => {
      const dX = await mkDep(), dY = await mkDep(); const aY = await fxAllot(dY, ACC.PTD, 5, REL20);
      const h = await insertRow("TripHold", { id: rid("h"), tenantId: tA, unitId: uA, departureId: dX, bookingId: null, channel: "AGENT_PORTAL", agentAccountId: ACC.PTD, allotmentId: aY, qtyPublic: 0, qtyAllot: 2, unitIds: [], purpose: "AGENT_HOLD",
        capKeyHash: hex(32), requestHash: hex(32), idempotencyKey: `ag:${ACC.PTD}:qc${hex(6)}`, status: "ACTIVE", expiresAt: addMin(NOW, 60), updatedAt: new Date() });
      await q(`UPDATE "AgentAllotment" SET held = held + 2 WHERE id = $1`, [aY]); await q(`UPDATE "TripDeparture" SET reserved = reserved - 2 WHERE id = $1`, [dY]); await q(`UPDATE "TripDeparture" SET held = held + 2 WHERE id = $1`, [dX]);
      try {
        const sx = await snapDep(dX), sy = await snapDep(dY); const qa = qurt(await allot(aY));
        const rc = await convPrim(h, NOW); INFO.push(`N-8 แปลง: ${fmt(rc)}`); ok(rc.ok === false, `แปลงต้องปฏิเสธ: ${fmt(rc)}`);
        eq([qurt(await allot(aY)), await snapDep(dX), await snapDep(dY)], [qa, sx, sy], "หลังแปลง");
        const rr = await call(T("releaseHold"), C({ now: NOW }), { holdId: h, reason: "ปล่อย" }); INFO.push(`N-8 ปล่อย: ${fmt(rr)}`); ok(rr.ok === false, `ปล่อยต้องปฏิเสธ: ${fmt(rr)}`);
        eq([qurt(await allot(aY)), await snapDep(dX), await snapDep(dY)], [qa, sx, sy], "หลังปล่อย");
        const sw = await sweep(addMin(NOW, 61), [tA]); ok(sw.ok !== "THROW", `กวาด throw: ${fmt(sw)}`);
        const pick = (v: Rec) => ({ dep: v.dep, al: v.al, ho: v.ho });
        eq([qurt(await allot(aY)), pick(await snapDep(dX, false)), pick(await snapDep(dY, false))], [qa, pick(sx), pick(sy)], "หลังกวาด (แถวรอบ/โควตา/hold ของทั้งสองรอบ)");
      } finally {
        await q(`DELETE FROM "TripHold" WHERE id = $1`, [h]); await q(`UPDATE "AgentAllotment" SET held = held - 2 WHERE id = $1`, [aY]);
        await q(`UPDATE "TripDeparture" SET reserved = reserved + 2 WHERE id = $1`, [dY]); await q(`UPDATE "TripDeparture" SET held = held - 2 WHERE id = $1`, [dX]);
      }
      await invOk("N-8");
    });
    await st("N-9", "[service] J5 agentQuotaSummary ของผู้ใช้ที่เห็นหน่วยเดียว (uA2) ⇒ นับเฉพาะแถวของหน่วยนั้น (ตรงกับ SQL) · เจ้าของเห็นทุกหน่วยมากกว่า (ตัวควบคุม: มีแถวหน่วยอื่นจริง)", async () => {
      const d2 = await mkDep({ k: "U2", date: "2027-04-10" }); await fxAllot(d2, ACC.PTD, 3, BKK("2027-04-08", "00:00"));
      const u = rid("uj5"); await insertRow("User", { id: u, email: `${EMAIL_PREFIX}j5-${STAMP}@qc.invalid`, name: "ผู้ทดสอบ J5", updatedAt: new Date() }); USR.j5 = u;
      await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tA, role: "STAFF", unitAccess: JSON.stringify([uA2]), permissions: JSON.stringify({ "agency.quota.view": true }), acceptedAt: new Date(), updatedAt: new Date() });
      const exp = async (units: string[] | null) => { const r = await one<{ o: number; s: number; d: number }>(`SELECT count(*)::int AS o, COALESCE(sum(qty - used - held - "returnedToPublic"), 0)::int AS s, count(DISTINCT "slotId")::int AS d FROM "AgentAllotment"
        WHERE "tenantId" = $1 AND "agentAccountId" = $2 AND "productKind" = 'TRIP' AND "releasedAt" IS NULL AND ($3::text[] IS NULL OR "unitId" = ANY($3::text[]))`, [tA, ACC.PTD, units]); return [r?.o, r?.s, r?.d]; };
      const r = await acall("agentQuotaSummary", { tenantId: tA, actorUserId: u }, { agentAccountId: ACC.PTD }, O); ok(r.ok === true, fmt(r));
      eq([r.openAllotments, r.seats, r.departures], await exp([uA2]), "ผู้ใช้หน่วย uA2");
      const ro = await acall("agentQuotaSummary", SC(), { agentAccountId: ACC.PTD }, O); eq([ro.openAllotments, ro.seats, ro.departures], await exp(null), "เจ้าของ (ทุกหน่วย)");
      ok(Number(ro.openAllotments) > Number(r.openAllotments), `ตัวควบคุม: ต้องมีแถวหน่วยอื่น ${fmt([ro, r])}`);
    });
    await st("N-10", "[service] J7 ยกเลิก+ธง (2 เอเจนซี่) / รวมรอบ+ธง ⇒ audit agency.quota.release หนึ่งแถวต่อรอบ ระบุแถวที่คืน (id · จำนวน) + ผู้ทำ · ไม่ส่งธง (ยกเลิก/รวม) และยกเลิกรอบว่าง ⇒ 0 แถว", async () => {
      const relA2 = BKK("2027-03-24", "00:00");
      const d = await mkDep({ k: "DEEP", date: "2027-03-26" }); const a1 = await fxAllot(d, ACC.PTD, 2, relA2), a2 = await fxAllot(d, ACC.BP, 3, relA2);
      const nf = await call(T("cancelDeparture"), SC(), { unitId: uA, departureId: d, reason: "ลมแรง" }, O); eq([nf.ok, nf.code], [false, "HAS_BOOKINGS"], "ไม่ส่งธง"); eq((await quotaAudits(d)).length, 0, "ไม่ส่งธง ⇒ ไม่มี audit");
      const r = await call(T("cancelDeparture"), SC(), { unitId: uA, departureId: d, reason: "ลมแรง", releaseAgentQuota: true }, O); ok(r.ok === true, fmt(r));
      const rows = await quotaAudits(d); eq(rows.length, 1, "ยกเลิก+ธง: audit 1 แถว");
      const rel = (a: Rec) => asArr(a.released).map((x) => [x.allotmentId, x.qty]).sort((x, y) => (String(x[0]) < String(y[0]) ? -1 : 1));
      eq(rel(R(rows[0].after)), [[a1, 2], [a2, 3]].sort((x, y) => (String(x[0]) < String(y[0]) ? -1 : 1)), "แถวที่คืน");
      ok(R(rows[0].after).actorId === USR.oa || rows[0].actorId === USR.oa, `ผู้ทำ: ${fmt(rows[0])}`);
      const src2 = await mkDep({ k: "DEEP", date: "2027-03-26", hm: "10:00", minPax: 4 }); const tgt = await mkDep({ k: "DEEP", date: "2027-03-26", hm: "13:00" }); const a3 = await fxAllot(src2, ACC.PTD, 2, relA2);
      const mf = await call(T("decideBelowMin"), SC(), { unitId: uA, departureId: src2, decision: "MERGE", targetDepartureId: tgt }, O); eq([mf.ok, mf.code], [false, "MERGE_NEEDS_BOOKINGS"], "รวมไม่ส่งธง"); eq((await quotaAudits(src2)).length, 0, "รวมไม่ส่งธง ⇒ ไม่มี audit");
      const m = await call(T("decideBelowMin"), SC(), { unitId: uA, departureId: src2, decision: "MERGE", targetDepartureId: tgt, releaseAgentQuota: true }, O); ok(m.ok === true, fmt(m));
      const mr = await quotaAudits(src2); eq(mr.length, 1, "รวม+ธง: audit 1 แถว"); eq(rel(R(mr[0].after)), [[a3, 2]], "แถวที่คืน (รวม)"); ok(R(mr[0].after).actorId === USR.oa || mr[0].actorId === USR.oa, `ผู้ทำ: ${fmt(mr[0])}`);
      const e = await mkDep({ k: "DEEP", date: "2027-03-26", hm: "15:00" }); ok((await call(T("cancelDeparture"), SC(), { unitId: uA, departureId: e, reason: "ลมแรง" }, O)).ok === true, "ยกเลิกรอบว่าง"); eq((await quotaAudits(e)).length, 0, "รอบว่าง ⇒ ไม่มี audit");
      await invOk("N-10");
    });
    await st("N-11", "[service] พายุ: ตัวกวาด ×8 ∥ งานคืน ×8 ∥ ลดโควตา (trips ×16 + agency ×8) บน 8 รอบหน่วยเดียว (โควตาถึงวันคืน + hold โควตาหมดอายุ) ⇒ ไม่มี 40P01 · I1–I12 ระหว่างยิง · ทุกแถวที่ถึงวันคืน event 1 · แถวที่ลด qty ∈ [4, 6] ไม่คืน", async () => {
      const TS = Z("2027-03-18T17:00:00Z"), TB = Z("2027-03-19T17:00:00Z"); const xs: { d: string; a: string; b: string }[] = [];
      for (let i = 0; i < 8; i++) { const d = await mkDep({ k: "ST" }); const a = await fxAllot(d, ACC.PTD, 10, TS), b = await fxAllot(d, ACC.BP, 6, TB);
        await fxHold(d, ACC.PTD, { allot: a, qa: 1, expiresAt: addMin(TS, -1) }); await fxHold(d, ACC.PTD, { allot: a, qa: 1, expiresAt: addMin(TS, -2) }); await fxHold(d, ACC.PTD, { allot: a, qa: 1, expiresAt: addMin(TS, 30) }); xs.push({ d, a, b }); }
      const fs: (() => Promise<Rec>)[] = [];
      for (const x of xs) {
        fs.push(() => sweep(TS, [tA]), () => runRelease(TS, [tA]));
        for (let k = 0; k < 2; k++) fs.push(async () => { const c = await allot(x.b); return setA(x.d, ACC.BP, c.qty - 1, c.qty, TB, TS); });
        fs.push(async () => { const c = await allot(x.b); return acall("setDepartureAllotment", SC(), { departureId: x.d, agentAccountId: ACC.BP, qty: c.qty - 1, expectedQty: c.qty }, { now: TS }); });
      }
      const stop = sampler([tA, tB, tC]); const rs = await withTimer(par(fs), 240_000, "N-11"); const s = await stop();
      INFO.push(`N-11: ${fs.length} งาน · สุ่มอ่าน ${s.n} · ${Object.entries(rs.reduce<Record<string, number>>((m, r) => { const k = r.ok === true ? "ok" : r.ok === undefined ? "job" : String(r.code ?? r.ok); m[k] = (m[k] ?? 0) + 1; return m; }, {})).map(([k, v]) => `${k}:${v}`).join(" ")}`);
      noThrow(rs, "N-11", ["STATE_CONFLICT", "STALE", "BAD_STATE", "BUSY", "HOLD_NOT_FOUND", "HOLD_EXPIRED"]); eq(s.viol.filter((v) => !invBase.has(v)), [], "ค่าคงที่ระหว่างยิง");
      JV(await sweep(addMin(TS, 60), [tA]), "กวาดท้าย"); JV(await runRelease(addMin(TS, 60), [tA]), "คืนท้าย");
      for (const x of xs) { const a = await allot(x.a), b = await allot(x.b);
        eq([a.releasedAt !== null, (await outbox(EVENT_A1, "allotmentId", x.a)).length, a.held, b.releasedAt, b.qty >= 4 && b.qty <= 6], [true, 1, 0, null, true], `รอบ ${x.d.slice(-5)} (โควตาถึงวัน ${fmt(qurt(a))} · ลด ${fmt(qurt(b))})`); }
      await invOk("N-11 ท้าย");
    });
    await st("N-12", "[service] รวมรอบ+ธง ขณะมีการขายแทรก (กำหนดลำดับ): ถือล็อกรอบต้นทาง → decideBelowMin MERGE+ธงอ่านแล้วรอล็อก → ขาย 1 ที่ (commit) → ปล่อยล็อก ⇒ จดรหัส · ไม่ยกเลิกรอบที่มีการขาย · ที่นั่งไม่หาย/ไม่ซ้ำ (sold 1 · reserved 3 = Σ · โควตาไม่คืน · ไม่มี event/audit คืน)", async () => {
      const src = await mkDep({ k: "DEEP", date: "2027-03-25", minPax: 4 }); const tgt = await mkDep({ k: "DEEP", date: "2027-03-25", hm: "13:00" }); const a = await fxAllot(src, ACC.PTD, 3, BKK("2027-03-23", "00:00"));
      const c = await pool.connect(); let waited = false; let r: Rec = {};
      try {
        await c.query("BEGIN"); await c.query(`SELECT 1 FROM "TripDeparture" WHERE id = $1 FOR UPDATE`, [src]);
        const p = call(T("decideBelowMin"), SC(), { unitId: uA, departureId: src, decision: "MERGE", targetDepartureId: tgt, releaseAgentQuota: true }, O);
        for (let i = 0; i < 100 && !waited; i++) { await sleep(100); waited = (await nOf(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND pid <> $1`, [(await c.query("SELECT pg_backend_pid() AS p")).rows[0].p])) > 0; }
        await c.query(`UPDATE "TripDeparture" SET sold = sold + 1 WHERE id = $1`, [src]); await c.query("COMMIT");
        r = await withTimer(p, 60_000, "N-12");
      } finally { await c.query("ROLLBACK").catch(() => undefined); c.release(); }
      INFO.push(`N-12: รวม+ธงหลังขายแทรก ⇒ ${fmt({ ok: r.ok, code: r.code, details: r.details })} · รอล็อกจริง ${waited}`);
      ok(waited, "ตัวควบคุม: decideBelowMin ต้องรอล็อกรอบ (ไม่งั้นไม่ได้ทดสอบ 'แทรกระหว่างอ่านกับล็อก')");
      ok(r.ok !== "THROW", fmt(r)); ok(r.ok === false, `รวมสำเร็จบนรอบที่มีการขาย (ที่นั่งที่ขายหาย): ${fmt(r)}`);
      const dd = await dep(src); eq([dd.status, dd.sold, dd.reserved, (await allot(a)).releasedAt, (await outbox(EVENT_A1, "allotmentId", a)).length, (await quotaAudits(src)).length], ["OPEN", 1, 3, null, 0, 0], "ไม่เปลี่ยน");
      await invOk("N-12");
    });
    await st("N-13", "[service] รวมรอบ+ธง ∥ ขายหน้าร้านจริง (ถือ 1 → แปลง) ×6 คู่ ⇒ ไม่มี 40P01 · ต่อคู่ผลเดียว: ยกเลิก ⇒ ขายไม่สำเร็จ sold 0 held 0 reserved 0 คืน 3 · ไม่ยกเลิก ⇒ sold = จำนวนที่แปลงสำเร็จ reserved 3 โควตาไม่คืน · จดรหัส", async () => {
      const xs: { s: string; t: string; a: string }[] = [];
      for (let i = 0; i < 6; i++) { const s = await mkDep({ k: "DEEP", date: "2027-03-31", minPax: 4 }); const t = await mkDep({ k: "DEEP", date: "2027-03-31", hm: "15:00" }); xs.push({ s, t, a: await fxAllot(s, ACC.PTD, 3, BKK("2027-03-29", "00:00")) }); }
      const sale = async (d: string): Promise<Rec> => { const h = await call(T("placeHold"), C({ now: NOW }), { departureId: d, qty: 1, idempotencyKey: key() }); if (h.ok !== true) return { ok: false, code: h.code, step: "hold" }; const holdId = String(R(h.value ?? h).holdId); const cv = await call(T("convertHold"), C({ now: NOW }), { holdId }); return cv.ok === true ? { ok: true, step: "sold" } : { ok: false, code: cv.code, step: "convert" }; };
      const fs: (() => Promise<Rec>)[] = []; for (const x of xs) fs.push(() => call(T("decideBelowMin"), SC(), { unitId: uA, departureId: x.s, decision: "MERGE", targetDepartureId: x.t, releaseAgentQuota: true }, O), () => sale(x.s));
      const stop = sampler([tA, tB, tC]); const rs = await withTimer(par(fs), 180_000, "N-13"); const smp = await stop();
      INFO.push(`N-13: ${xs.map((_, i) => `[รวม ${String(rs[2 * i].ok === true ? "ok" : rs[2 * i].code)} · ขาย ${String(rs[2 * i + 1].ok === true ? "ok" : `${rs[2 * i + 1].step}:${rs[2 * i + 1].code}`)}]`).join(" ")}`);
      ok(!rs.some(isDeadlock) && !rs.some((r) => r.ok === "THROW"), `40P01/throw: ${fmt(rs.filter((r) => isDeadlock(r) || r.ok === "THROW").slice(0, 2))}`); eq(smp.viol.filter((v) => !invBase.has(v)), [], "ค่าคงที่ระหว่างยิง");
      for (const [i, x] of xs.entries()) {
        const m = rs[2 * i], sl = rs[2 * i + 1]; const d = await dep(x.s); const al = await allot(x.a);
        const conv = await nOf(`SELECT COALESCE(sum("qtyPublic" + "qtyAllot"), 0)::int AS n FROM "TripHold" WHERE "departureId" = $1 AND status = 'CONVERTED'`, [x.s]);
        if (d.status === "CANCELLED") eq([m.ok, sl.ok, d.sold, d.held, d.reserved, al.releasedQty], [true, false, 0, 0, 0, 3], `คู่ ${i} ยกเลิก`);
        else eq([m.ok === true, d.sold, conv, d.reserved, al.releasedAt], [false, sl.ok === true ? 1 : 0, sl.ok === true ? 1 : 0, 3, null], `คู่ ${i} ไม่ยกเลิก`);
      }
      await invOk("N-13");
    });
    await st("N-14", "[db] drift ของ Prisma ต่อดัชนี AgentRequest_holdId_key (prisma migrate diff ฐานเลน → schema): ไม่มีคำสั่งใดอ้างชื่อนี้/AgentRequest.holdId · ตัวควบคุม: ตัวกรองจับ DROP/CREATE ของชื่อนี้ได้", async () => {
      const hit = (xs: string[]) => xs.filter((x) => /AgentRequest_holdId_key/.test(x) || (/"AgentRequest"/.test(x) && /"holdId"/.test(x)));
      eq(hit([`DROP INDEX "AgentRequest_holdId_key"`, `CREATE UNIQUE INDEX "AgentRequest_holdId_key" ON "AgentRequest"("holdId")`, `ALTER TABLE "AgentRequest" ADD CONSTRAINT x UNIQUE ("holdId")`, `DROP INDEX "TripHold_x"`]).length, 3, "ตัวควบคุมตัวกรอง");
      const r = spawnSync(join(ROOT, "node_modules/.bin/prisma"), ["migrate", "diff", "--from-config-datasource", "prisma.config.ts", "--to-schema", "prisma/schema", "--script"], { cwd: ROOT, env: process.env, encoding: "utf8", timeout: 600_000, maxBuffer: 64 * 1024 * 1024 });
      ok(r.status === 0, `diff ล้ม exit=${r.status}: ${(r.stderr ?? "").slice(-200)}`);
      const stmts = (r.stdout ?? "").replace(/--[^\n]*/g, "").split(";").map((x) => x.trim().replace(/\s+/g, " ")).filter(Boolean);
      INFO.push(`N-14: diff ${stmts.length} คำสั่ง (ทั้งฐาน · ข้อนี้ดูเฉพาะ AgentRequest_holdId_key)`);
      eq(hit(stmts), [], "drift ของ AgentRequest_holdId_key");
    });
  });

  await group("ST", "พายุ §7.4 รอบ a1 (ไม่มี 40P01 · I1–I12 ระหว่างยิง · จำนวนตรงสูตร) — ฝั่งเอเจนซี่ใช้ hold ฟิกซ์เจอร์", needTF("setAllotmentInTx", "grantFromBlockInTx", "releaseAllotmentsInTx", "pullAllotmentForCounterInTx", "runReleaseAllotments"), async () => {
    needFx();
    const TS = Z("2027-03-18T17:00:00Z"); // เวลาคืนของรอบ 20 มี.ค. (N = 1 · เที่ยงคืน 19 มี.ค.)
    const storm = async (id: string, what: string, fs: (() => Promise<Rec>)[], allowed: string[], ms = 180_000) => {
      const stop = sampler([tA, tB, tC]); const rs = await withTimer(par(fs), ms, id); const s = await stop();
      INFO.push(`${id}: ${fs.length} งาน · สุ่มอ่าน ${s.n} · ${Object.entries(rs.reduce<Record<string, number>>((m, r) => { const k = r.ok === true ? "ok" : r.ok === undefined ? "job" : String(r.code ?? r.ok); m[k] = (m[k] ?? 0) + 1; return m; }, {})).map(([k, v]) => `${k}:${v}`).join(" ")}`);
      noThrow(rs, what, allowed); eq(s.viol.filter((v) => !invBase.has(v)), [], `${what}: ค่าคงที่ระหว่างยิง`); return rs;
    };
    await st("ST-4", "[service] ST-4 (a1): งานคืน ×2 ∥ ตัวกวาด ∥ สาธารณะถือ ×3 ∥ ร้านลดโควตา ×2 ∥ พนักงานปล่อย hold โควตา ณ เวลาคืน บน 10 รอบ ⇒ คืนครั้งเดียว (event 1 ต่อแถว) · I6 · ไม่มี 40P01", async () => {
      const deps: { d: string; a: string; hs: string[] }[] = [];
      for (let i = 0; i < 10; i++) { const d = await mkDep({ k: "ST" }); const a = await fxAllot(d, ACC.PTD, 20, TS); const hs: string[] = []; for (let j = 0; j < 4; j++) hs.push(await fxHold(d, ACC.PTD, { allot: a, qa: 1, expiresAt: addMin(TS, j % 2 === 0 ? -1 : 30) })); deps.push({ d, a, hs }); }
      const fs: (() => Promise<Rec>)[] = [];
      for (const x of deps) {
        fs.push(() => runRelease(TS), () => runRelease(TS), () => sweep(TS));
        for (let k = 0; k < 3; k++) fs.push(() => call(T("placeHold"), PUB(addMin(TS, -60)), { departureId: x.d, qty: 1, idempotencyKey: key(), capKey: `basket:${hex(16)}` }));
        for (let k = 0; k < 2; k++) fs.push(async () => { const cur = await allot(x.a); return setA(x.d, ACC.PTD, cur.qty - 1, cur.qty, TS, addMin(TS, -2)); });
        fs.push(() => call(T("releaseHold"), C({ now: TS }), { holdId: x.hs[1], reason: "ปล่อย" }));
      }
      await storm("ST-4", "ST-4", fs, ["STATE_CONFLICT", "SOLD_OUT", "HOLD_LIMIT", "RATE_LIMITED", "BUSY", "HOLD_NOT_FOUND", "HOLD_EXPIRED", "CUTOFF_PASSED"]);
      JV(await sweep(addMin(TS, 60)), "กวาดท้าย"); JV(await runRelease(addMin(TS, 60)), "คืนท้าย");
      for (const x of deps) { eq([(await outbox(EVENT_A1, "allotmentId", x.a)).length, (await allot(x.a)).releasedAt !== null], [1, true], `event ${x.a.slice(-5)}`); }
      await invOk("ST-4 ท้าย");
    });
    await st("ST-5", "[service] ST-5: T1.6 ยกเลิกรอบ ∥ ตัวกวาด ∥ พนักงานปล่อย ∥ งานคืน บน 6 รอบ (hold โควตา 2 เอเจนซี่ + คำขอ) ⇒ ยกเลิกสำเร็จหรือ rollback ทั้งก้อน · ไม่มี hold ACTIVE บนรอบ CANCELLED · I2 หลังงานคืน", async () => {
      const N = addMin(TS, -600); const xs: { d: string; h: string[] }[] = [];
      for (let i = 0; i < 6; i++) { const d = await mkDep({ k: "ST" }); const a1 = await fxAllot(d, ACC.PTD, 5, TS), a2 = await fxAllot(d, ACC.BP, 5, TS);
        const h1 = await fxHold(d, ACC.PTD, { allot: a1, qa: 2, purpose: "AGENT_REQUEST", expiresAt: addMin(N, -1) }); await fxRequest(h1); const h2 = await fxHold(d, ACC.BP, { allot: a2, qa: 1, qp: 1, expiresAt: addMin(N, 60) }); xs.push({ d, h: [h1, h2] }); }
      const fs: (() => Promise<Rec>)[] = [];
      for (const x of xs) fs.push(async () => call(T("cancelDepartureWithBookings"), SC(), { unitId: uA, departureId: x.d, expectedVersion: (await dep(x.d)).version, kind: "EXTERNAL", reason: "พายุเข้า", confirmBookings: 0, idempotencyKey: key() }, { now: N }),
        () => sweep(N), () => call(T("releaseHold"), C({ now: N }), { holdId: x.h[1], reason: "ปล่อย" }), () => runRelease(N));
      await storm("ST-5", "ST-5", fs, ["STATE_CONFLICT", "HOLD_NOT_FOUND", "HOLD_EXPIRED", "BUSY", "FORBIDDEN_TRANSITION"]);
      JV(await runRelease(addMin(N, 15)), "งานคืนท้าย");
      for (const x of xs) { const d = await dep(x.d); if (d.status === "CANCELLED") eq([(await q(`SELECT 1 FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [x.d])).length, d.reserved], [0, 0], `รอบ ${x.d.slice(-5)}`); }
      await invOk("ST-5 ท้าย");
    });
    await st("ST-9", "[service] ST-9 (a1): สาธารณะถือหลายรอบ ∥ งานคืนของรอบเหล่านั้น (3 รอบ × 8) ⇒ ไม่มี 40P01 · ค่าคงที่", async () => {
      const ds: string[] = []; for (let i = 0; i < 3; i++) { const d = await mkDep({ k: "ST" }); await fxAllot(d, ACC.PTD, 10, TS); await fxAllot(d, ACC.BP, 10, TS); ds.push(d); }
      const fs: (() => Promise<Rec>)[] = [];
      for (let i = 0; i < 8; i++) { for (const d of ds) fs.push(() => call(T("placeHold"), PUB(addMin(TS, -30)), { departureId: d, qty: 2, idempotencyKey: key(), capKey: `basket:${hex(16)}` })); fs.push(() => runRelease(TS)); }
      await storm("ST-9", "ST-9", fs, ["SOLD_OUT", "HOLD_LIMIT", "RATE_LIMITED", "BUSY"]); await invOk("ST-9 ท้าย");
    });
    await st("ST-10", "[service] ST-10: งานคืน ∥ สร้างจากแม่แบบ ∥ ร้านตั้งโควตารายรอบ (qty 5) บนคู่ (เอเจนซี่, รอบ) เดียว ×10 ⇒ แถวเดียวต่อคู่ · reserved = qty ของแถว", async () => {
      await retire();
      const ds: string[] = []; for (let i = 0; i < 10; i++) ds.push(await mkDep({ k: "PHI", date: "2027-03-26" }));
      await fxBlock(ACC.K3, "PHI", { qty: 3, days: 2, from: "2027-03-26", to: "2027-03-26" }); const N = Z("2027-03-10T03:00:00Z");
      const fs: (() => Promise<Rec>)[] = [];
      for (const d of ds) fs.push(() => runRelease(N), () => runMat(N), () => setA(d, ACC.K3, 5, null, BKK("2027-03-24", "00:00"), N));
      await storm("ST-10", "ST-10", fs, ["STATE_CONFLICT"]);
      for (const d of ds) { const rows = (await allotsOf(d)).filter((r) => r.agentAccountId === ACC.K3); eq([rows.length, (await dep(d)).reserved === rows[0]?.qty], [1, true], `รอบ ${d.slice(-5)}`); }
      await invOk("ST-10 ท้าย");
    });
    await st("ST-11", "[service] ST-11: ลดความจุ ∥ เพิ่มโควตา ∥ สาธารณะถือ บน 6 รอบ ⇒ I1 · ผลแต่ละตัวเป็นรหัสที่รู้จัก (ไม่ throw)", async () => {
      const ds: { d: string }[] = []; for (let i = 0; i < 6; i++) { const d = await mkDep({ k: "ST", capacity: 30 }); await fxAllot(d, ACC.PTD, 5, TS); ds.push({ d }); }
      const N = addMin(TS, -120); const fs: (() => Promise<Rec>)[] = [];
      for (const x of ds) fs.push(() => call(T("setDepartureCapacity"), SC(), { unitId: uA, departureId: x.d, capacity: 18 }, { now: N }), () => setA(x.d, ACC.PTD, 12, 5, TS, N),
        () => call(T("placeHold"), PUB(N), { departureId: x.d, qty: 3, idempotencyKey: key(), capKey: `basket:${hex(16)}` }), () => call(T("placeHold"), PUB(N), { departureId: x.d, qty: 4, idempotencyKey: key(), capKey: `basket:${hex(16)}` }));
      await storm("ST-11", "ST-11", fs, ["SOLD_OUT", "STATE_CONFLICT", "HOLD_LIMIT", "CAPACITY_BELOW_USED", "BELOW_USED", "RATE_LIMITED", "BUSY", "INVALID_INPUT"]); await invOk("ST-11 ท้าย");
    });
    await st("ST-12", "[service] ST-12 (a1): ดึงโควตาหน้าร้าน ×3 ∥ ร้านลดโควตา ∥ ปล่อย/กวาด hold โควตาเดียวกัน บน 6 รอบ ⇒ ไม่ติดลบ · ใช้รวมไม่เกิน qty เดิม", async () => {
      const N = addMin(TS, -120); const xs: { d: string; a: string; h: string }[] = [];
      for (let i = 0; i < 6; i++) { const d = await mkDep({ k: "ST", capacity: 20, sold: 5 }); const a = await fxAllot(d, ACC.PTD, 8, TS); const h = await fxHold(d, ACC.PTD, { allot: a, qa: 3, expiresAt: addMin(N, -1) }); xs.push({ d, a, h }); }
      const fs: (() => Promise<Rec>)[] = [];
      for (const x of xs) { for (let k = 0; k < 3; k++) fs.push(() => txFn("pullAllotmentForCounterInTx", tA, uA, C({ now: N }), { departureId: x.d, allotmentId: x.a, qty: 2 }));
        fs.push(async () => { const c = await allot(x.a); return setA(x.d, ACC.PTD, Math.max(0, c.qty - 1), c.qty, TS, N); }, () => call(T("releaseHold"), C({ now: N }), { holdId: x.h, reason: "ปล่อย" }), () => sweep(N)); }
      await storm("ST-12", "ST-12", fs, ["SOLD_OUT", "STATE_CONFLICT", "HOLD_NOT_FOUND", "HOLD_EXPIRED", "BUSY"]);
      for (const x of xs) { const a = await allot(x.a); ok(a.qty >= 0 && a.qty <= 8 && a.held === 0, `โควตา ${fmt(qurt(a))}`); }
      await invOk("ST-12 ท้าย");
    });
    const ST16: { bigIds: string[]; bigDeps: string[] } = { bigIds: [], bigDeps: [] };
    /** OpsEvent ของงานคืน (trips.releaseAllotments) หลังเวลา since → คีย์ "<allotmentId>@<YYYY-MM-DD>" ใน detail (JSON array ของแถวล้ม · ข้อเบี่ยง 3 ของผู้สร้าง) */
    const opsMark = async () => (await q<{ t: string }>(`SELECT COALESCE(max("createdAt"), '1970-01-01')::text AS t FROM "OpsEvent"`))[0]?.t ?? "1970-01-01";
    const reportedKeys = async (since: string): Promise<string[]> => {
      const rows = await q<{ detail: string | null }>(`SELECT detail FROM "OpsEvent" WHERE "createdAt" > $1::timestamp AND message LIKE 'trips.releaseAllotments%'`, [since]);
      const out: string[] = []; for (const r of rows) { try { for (const x of asArr(JSON.parse(r.detail ?? "[]"))) if (typeof x.key === "string") out.push(x.key); } catch { out.push("UNPARSED"); } }
      return out;
    };
    const countBy = (xs: string[]) => xs.reduce<Map<string, number>>((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map());
    await st("ST-16", "[service] ST-16 คิวอุดตัน: ร้านใหญ่ 200 แถวคืนล้มถาวร (reserved ปลอม) + ร้านเล็ก 50 แถวปกติ ⇒ รันงานครั้งเดียว ร้านเล็กคืนครบ 50 · แถวล้มไม่ถูกตั้ง releasedAt · รายงานล้ม (H9 · ข้อเบี่ยง 3) ครบทุกแถวครั้งเดียวต่อ (แถว, วัน): รอบ 1 ทุกแถวล้ม 200 แถว 1 ครั้ง · รันซ้ำวันเดียวกัน 0 · วันถัดไปรายงานใหม่ครบ 200 · ผลงานทุกรอบมี failed (ไม่หายเงียบ)", async () => {
      const N = Z("2027-03-02T03:00:00Z"); const rel = Z("2027-03-01T17:00:00Z");
      const bigDeps: string[] = []; for (let i = 0; i < 20; i++) bigDeps.push(await mkDep({ k: "D", date: "2027-03-04" }));
      const bigIds: string[] = []; for (const d of bigDeps) for (let k = 1; k <= 10; k++) bigIds.push(await fxAllot(d, ACC[`D${k}`], 1, rel));
      await q(`UPDATE "TripDeparture" SET reserved = 0 WHERE id = ANY($1::text[])`, [bigDeps]); ST16.bigIds = bigIds; ST16.bigDeps = bigDeps;
      const smallIds: string[] = []; for (let i = 0; i < 5; i++) { const d = await mkDep({ k: "C", date: "2027-03-04" }); for (let k = 1; k <= 10; k++) smallIds.push(await fxAllot(d, ACC[`C${k}`], 1, rel)); }
      const t0 = await opsMark();
      const r1 = await withTimer(runRelease(N, [tD, tC]), 300_000, "ST-16 รอบ 1"); ok(r1.ok !== "THROW", `throw: ${fmt(r1)}`);
      const doneSmall = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AgentAllotment" WHERE id = ANY($1::text[]) AND "releasedAt" IS NOT NULL`, [smallIds]))[0]?.n;
      const doneBig = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AgentAllotment" WHERE id = ANY($1::text[]) AND "releasedAt" IS NOT NULL`, [bigIds]))[0]?.n;
      eq([doneSmall, doneBig], [50, 0], "ร้านเล็กครบ · ร้านใหญ่ไม่ถูกคืน");
      const failOf = (r: Rec) => asArr(r.failed).filter((x) => x.tenantId === tD);
      ok(failOf(r1).length >= 1 && failOf(r1).every((x) => typeof x.code === "string" && Number(x.count) >= 1), `รอบ 1 failed ไม่มีร้านใหญ่: ${fmt(r1.failed)}`);
      eq(asArr(r1.failed).filter((x) => x.tenantId === tC), [], "ร้านเล็กไม่อยู่ใน failed");
      const k1 = countBy(await reportedKeys(t0));
      eq(bigIds.filter((id) => k1.get(`${id}@2027-03-02`) !== 1), [], "รอบ 1: ทุกแถวล้มรายงานครั้งเดียว (แถวที่ไม่ใช่ 1 ครั้ง)");
      eq([...k1.keys()].filter((k) => smallIds.some((id) => k.startsWith(`${id}@`)) || k === "UNPARSED"), [], "แถวร้านเล็ก/อ่านไม่ได้ไม่ควรถูกรายงาน");
      const t1 = await opsMark(); const r2 = await withTimer(runRelease(addMin(N, 15), [tD, tC]), 300_000, "ST-16 รอบ 2");
      eq((await reportedKeys(t1)).length, 0, "รอบ 2 วันเดียวกันรายงานซ้ำ");
      ok(failOf(r2).length >= 1, `รอบ 2: ความล้มต้องยังอยู่ในผลงาน (ไม่หายเงียบ) ได้ ${fmt(r2.failed)}`);
      const t2 = await opsMark(); const r3 = await withTimer(runRelease(Z("2027-03-03T03:00:00Z"), [tD, tC]), 300_000, "ST-16 วันถัดไป");
      const k3 = countBy(await reportedKeys(t2));
      eq(bigIds.filter((id) => k3.get(`${id}@2027-03-03`) !== 1), [], "วันถัดไป: รายงานใหม่ครบครั้งเดียว"); ok(failOf(r3).length >= 1, `วันถัดไป failed: ${fmt(r3.failed)}`);
      eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AgentAllotment" WHERE id = ANY($1::text[]) AND "releasedAt" IS NOT NULL`, [bigIds]))[0]?.n, 0, "แถวล้มยังไม่ถูกตั้ง releasedAt");
    });
    await st("ST-19", "[service] ST-19 ไม่อดคิว (ข้อเบี่ยง 4 · รอบ 1): แถวล้มถาวร 200 แถวของ ST-16 ยังค้าง · (ก) แถวปกติ 6 รอบที่ถึงวันคืนทีละ 15 นาที ⇒ งานแต่ละรอบคืนครบทุกแถวที่ถึงวัน (ไม่มีแถวรอข้ามรอบงาน) · (ข) งานมีเส้นตาย 3 วิ (ตัดกลางทาง) ต่อเนื่อง ≤ 20 รอบ (เวลาร้านเดิน 15 นาที/รอบ · หมุนลำดับรายชั่วโมง) ⇒ แถวปกติ 30 แถวคืนครบ · แถวล้มไม่ถูกคืน", async () => {
      ok(ST16.bigIds.length === 200, `ต้องรันหลัง ST-16 (แถวล้ม ${ST16.bigIds.length})`);
      const T0 = Z("2027-03-02T17:00:00Z"); const released = async (ids: string[]) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AgentAllotment" WHERE id = ANY($1::text[]) AND "releasedAt" IS NOT NULL`, [ids]))[0]?.n ?? -1;
      const stag: string[][] = []; for (let i = 0; i < 6; i++) { const d = await mkDep({ k: "C", date: "2027-03-06" }); const ids: string[] = []; for (let k = 1; k <= 5; k++) ids.push(await fxAllot(d, ACC[`C${k}`], 1, addMin(T0, i * 15))); stag.push(ids); }
      const got: number[][] = [];
      for (let k = 0; k < 6; k++) { JV(await withTimer(runRelease(addMin(T0, k * 15), [tD, tC]), 300_000, `ST-19 ก รอบ ${k}`), `ก รอบ ${k}`); got.push(await Promise.all(stag.map(released))); }
      eq(got, Array.from({ length: 6 }, (_, k) => Array.from({ length: 6 }, (_, i) => (i <= k ? 5 : 0))), "(ก) แถวที่ถึงวันคืนครบในรอบงานแรกที่ถึง");
      const T1 = addMin(T0, 180); const good: string[] = [];
      for (let i = 0; i < 6; i++) { const d = await mkDep({ k: "C", date: "2027-03-07" }); for (let k = 6; k <= 10; k++) good.push(await fxAllot(d, ACC[`C${k}`], 1, T1)); }
      let runs = 0; const mores: boolean[] = [];
      while (runs < 20 && (await released(good)) < good.length) {
        const r = await call(T("runReleaseAllotments"), addMin(T1, runs * 15), { tenantIds: [tD, tC], deadline: Date.now() + 3000 }); ok(r.ok !== "THROW", `throw: ${fmt(r)}`); mores.push(r.more === true); runs++;
      }
      INFO.push(`ST-19 (ข): คืนแถวปกติครบใน ${runs} รอบงาน (เส้นตาย 3 วิ) · more=${mores.map((m) => (m ? "1" : "0")).join("")}`);
      eq([await released(good), await released(ST16.bigIds)], [30, 0], `(ข) หลัง ${runs} รอบงาน`);
    });
    await st("ST-17", "[service] ST-17 (a1): ยกเลิกรอบแบบง่าย+ธง ∥ รวมรอบ+ธง ∥ งานคืน ∥ ร้านเพิ่มโควตา ∥ สาธารณะถือ บนรอบที่มีแต่โควตา ×6 ⇒ ผลเดียว · รอบ CANCELLED ไม่มี hold ACTIVE และ reserved 0", async () => {
      const N = Z("2027-03-10T03:00:00Z"); const xs: { d: string; t: string; a: string }[] = [];
      for (let i = 0; i < 6; i++) { const d = await mkDep({ k: "DEEP", date: "2027-03-28", minPax: 4 }); const t = await mkDep({ k: "DEEP", date: "2027-03-28", hm: "14:00" }); const a = await fxAllot(d, ACC.PTD, 3, BKK("2027-03-26", "00:00")); xs.push({ d, t, a }); }
      const fs: (() => Promise<Rec>)[] = [];
      for (const x of xs) fs.push(() => call(T("cancelDeparture"), SC(), { unitId: uA, departureId: x.d, reason: "ลมแรง", releaseAgentQuota: true }, { now: N }),
        () => call(T("decideBelowMin"), SC(), { unitId: uA, departureId: x.d, decision: "MERGE", targetDepartureId: x.t, releaseAgentQuota: true }, { now: N }),
        () => runRelease(N), () => setA(x.d, ACC.PTD, 4, 3, BKK("2027-03-26", "00:00"), N), () => call(T("placeHold"), PUB(N), { departureId: x.d, qty: 1, idempotencyKey: key(), capKey: `basket:${hex(16)}` }));
      await storm("ST-17", "ST-17", fs, ["HAS_BOOKINGS", "MERGE_NEEDS_BOOKINGS", "FORBIDDEN_TRANSITION", "NOT_BELOW_MIN", "STATE_CONFLICT", "SLOT_CLOSED", "SOLD_OUT", "HOLD_LIMIT", "MERGE_TARGET_INVALID", "BUSY", "RATE_LIMITED"]);
      for (const x of xs) { const d = await dep(x.d); if (d.status === "CANCELLED") eq([(await q(`SELECT 1 FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [x.d])).length, d.reserved], [0, 0], `รอบ ${x.d.slice(-5)}`); }
      await invOk("ST-17 ท้าย");
    });
    await st("ST-18", "[service] ST-18: พนักงาน convertHold / releaseHold / extendHold ∥ ตัวกวาด บน hold เอเจนซี่ ×20 ⇒ แปลง = ปฏิเสธเสมอ · hold จบสถานะเดียว · คำขอตาม (RELEASED ⇒ CANCELLED · EXPIRED ⇒ EXPIRED)", async () => {
      const N = addMin(TS, -300); const xs: { h: string; r: string }[] = []; const d = await mkDep({ k: "ST" }); const a = await fxAllot(d, ACC.PTD, 20, TS);
      for (let i = 0; i < 20; i++) { const h = await fxHold(d, ACC.PTD, { allot: a, qa: 1, purpose: "AGENT_REQUEST", expiresAt: addMin(N, i % 2 === 0 ? -1 : 1) }); xs.push({ h, r: await fxRequest(h) }); }
      const fs: (() => Promise<Rec>)[] = []; const convs: Promise<Rec>[] = [];
      for (const x of xs) { fs.push(() => { const p = call(T("convertHold"), C({ now: N }), { holdId: x.h }); convs.push(p); return p.then((r) => (r.ok === false && r.code === "STATE_CONFLICT" ? { ok: true } : r)); },
        () => call(T("releaseHold"), C({ now: N }), { holdId: x.h, reason: "ปล่อย" }), () => call(T("extendHold"), C({ now: N }), { holdId: x.h }), () => sweep(N)); }
      await storm("ST-18", "ST-18", fs, ["STATE_CONFLICT", "HOLD_NOT_FOUND", "HOLD_EXPIRED", "VALIDATION", "BUSY"]);
      for (const c of await Promise.all(convs)) ok(c.ok === false && c.code === "STATE_CONFLICT", `แปลงผ่าน: ${fmt(c)}`);
      JV(await sweep(addMin(TS, 600)), "กวาดท้าย");
      for (const x of xs) { const h = await holdRow(x.h), r = await reqRow(x.r); ok(["RELEASED", "EXPIRED"].includes(String(h.status)), `hold ${h.status}`); eq(r.status, h.status === "RELEASED" ? "CANCELLED" : "EXPIRED", `คำขอของ ${x.h.slice(-5)}`); }
      await invOk("ST-18 ท้าย");
    });
  });

  // ═══════════════ Z ปิดท้าย ═══════════════
  console.log("\n── Z: ปิดท้าย (§3 เงิน · ค่าคงที่ทั้งร้าน) ──");
  const anyRan = cks.some((c) => c.res === "PASS" && /^(F|R|J|G|D|EX|ST)-\d+$/.test(c.id));
  await st("Z-1", "[db] ตารางเงิน (TripMoneyEvent TripPaymentDue TripRefundRequest AgentLedgerEntry AgentBalance AgentCommission* AgentStatement) + TripBooking ของร้านข้อสอบ = 0 แถวหลังทั้งชุด (§3 ไม่แตะเงิน · ไม่สร้างการจอง)", async () => {
    ok(anyRan, `${NB}: ยังไม่มีข้อบริการใดผ่าน — ข้อนี้ไม่มีความหมายก่อนมีงาน`);
    const out: Record<string, number> = {};
    for (const t of MONEY_TABLES) { if (!(await cols(t)).length) continue; out[t] = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tenantIds]))[0]?.n ?? -1; }
    eq(Object.entries(out).filter(([, n]) => n !== 0), [], "แถวเงิน/การจอง");
  });
  await st("Z-2", "[db] ค่าคงที่ I1–I12 ทั้งร้าน A B C หลังทั้งชุด (ร้าน D = ST-16 ปลอม reserved ไม่นับ)", async () => { ok(anyRan, `${NB}: ยังไม่มีข้อบริการใดผ่าน`); await invOk("Z-2"); });
  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { await cleanupTenants(tenantIds); await cleanupUsers(); await dropControlTables(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const left = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]); console.log(`  ฟิกซ์เจอร์ค้างหลังลบ: ${left[0]?.n ?? "?"} ร้าน`); } catch { /* */ }
  try { const dbm = await tryImport("@/lib/core/db"); const p = asRec(dbm.mod?.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } catch { /* */ }
  await pool.end().catch(() => undefined);
}

const failed = cks.filter((c) => c.res === "FAIL"), skipped = cks.filter((c) => c.res === "SKIP");
const passed = cks.length - failed.length - skipped.length;
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-(\d+|X)$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
const notBuilt = failed.filter((c) => c.why.includes(NB)).map((c) => c.id);
const broken = failed.filter((c) => !notBuilt.includes(c.id) && (/^PC-/.test(c.id) || /-X$/.test(c.id) || c.id === "FATAL")).map((c) => c.id);
const otherRed = failed.filter((c) => !notBuilt.includes(c.id) && !broken.includes(c.id)).map((c) => c.id);
console.log(`\n===== QC TRIPS A1.4a1 · โควตาเอเจนซี่ (STAFF/SYSTEM) =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} · ข้าม ${skipped.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`แดง "ยังไม่สร้าง": ${notBuilt.join(" ") || "ไม่มี"} · พัง (ข้อสอบ/ฟิกซ์เจอร์): ${broken.join(" ") || "ไม่มี"} · แดงอื่น: ${otherRed.join(" ") || "ไม่มี"}`);
for (const i of INFO) console.log(`ℹ️ ${i}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), notBuilt, broken, otherRed, skipped: skipped.map((c) => c.id), groups: groupsOut })}`);
process.exit(exitCode);
