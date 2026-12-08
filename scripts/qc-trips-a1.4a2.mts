// QC — TRIPS A1.4a2 · โควตาเอเจนซี่ รอบ a2 (ผู้กระทำ AGENT): ประตูบัญชีในธุรกรรม (0′) · ช่องทาง · ถือจากโควตา/ที่ว่างสาธารณะ · เพดานถือพร้อมกัน A17 (I8)
//   · กันซ้ำ · "ต้องขอก่อน" (สร้าง/อนุมัติ/ปฏิเสธ/ถอน/หมดเวลา/reconcile) · หยุดขายมีผล · agentSlotsOf / agentAvailability (ใครเห็นเท่าไร) · ร้านต่ออายุ (OQ104)
//   · ระงับคงโควตา/ปิดคืนโควตา (OQ103) · ดึงหน้าร้านไม่แจ้งเอเจนซี่ (OQ105) · rate limit · สิทธิ์ §5.7 · event §5.8 · audit · PDPA · §4.4 ที่มี hold ของเอเจนซี่ · พายุของ a2
//   + พายุ a1 ที่ขาเอเจนซี่เคยเป็นฟิกซ์เจอร์ (ST-4 ST-9 ST-12 ST-17) ยิงซ้ำด้วย hold จริง
// oracle ของผู้เขียนข้อสอบ — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบตามมติ)
// ใบสั่ง: ledger/trips-briefs/A1.4.md (§1.4 §1.5 §1.6 §1.8 §1.9 §4 §5.3 §5.5–§5.8 §7 · มติ §9–§14 ชนะเนื้อใบ · OQ103–OQ105 = ค่าปลอดภัยถาวร) — รอบ a2 (§8.1) เท่านั้น · จอ (b) ไม่อยู่
//   รูป input/ผลที่ใบไม่ระบุ = ทางเลือกชั่วคราวของผู้เขียนข้อสอบ (จดใน ledger/wo-notes/trips-A1.4a2.md · ผู้คุมตัดสิน · รัดตามรูปจริงหลัง r1 ห้ามผ่อนความหมาย)
//
// กลุ่ม (ป้ายระดับในชื่อข้อ: [pure] [service] [code] [db]):
//   PC ตัวควบคุม   S ขอบเขต/งบ/กติกาโค้ด (ฐาน = merge-base หลังรวม a1)   M migration ของ a1 ที่ a2 พึ่ง   K ด่านที่ต้องคงปิดจน A1.5
//   A ctx + ประตูบัญชี   H ถือ (โควตา/สาธารณะ)   L เพดาน A17 (I8)   I กันซ้ำ   Q ต้องขอก่อน   X หยุดขาย   V ที่ว่างของเอเจนซี่   E ต่ออายุ   R เอเจนซี่ปล่อย
//   G บริการ agency (ทางเข้าเอเจนซี่ §5.5 · คิวร้าน §5.6 · สิทธิ์ · audit · OQ103 OQ105 · rate limit)   EV event   EX ตัวอย่างคิดมือ §4.4   ST พายุ   Z ปิดท้าย (เงิน · ค่าคงที่ · PDPA)
//   P มติรอบ 9 (§17 P1–P7) + ข้อของผู้ตรวจโค้ด (ผู้เขียนข้อสอบ A1.4a2 รอบ 2)
//   กลุ่มที่ของยังไม่มี ⇒ แดงข้อเดียว "<กลุ่ม>-0 ยังไม่สร้าง" (notBuilt) · ข้อสอบ/ฟิกซ์เจอร์พัง ⇒ broken (PC-* · *-X · FATAL)
//
// 🔴 ร้านชั่วคราว slug `trips-a14b-*` (ผู้ใช้ `trips-a14b-*@qc.invalid` · ตัวตน/ผู้ใช้เอเจนซี่ displayName ขึ้นต้น `a14bqc`) ลบใน finally + กวาดค้างตอนเริ่ม · ร้าน seed อ่านอย่างเดียว
// 🔴 นาฬิกา = ctx.now / opts.now / พารามิเตอร์ now ของงาน · ค่าคงที่ I1–I12 ตรวจเฉพาะร้านของข้อสอบนี้
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a1.4a2.mts   (ห้าม timeout ครอบ · ห้าม kill กลางคัน)
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes, randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { changedOnlyByMainMerge, fromMainMerge } from "./trips-main-merge.mjs";
import { scopeInfo } from "./trips-scope-info.mjs"; // ข้อขอบเขต → ข้อมูล (ledger/TRIPS-PROCESS-LEAN.md §2 · ledger/wo-notes/trips-scope-cleanup.md)
import { A14A2_FILES, A14_FILES, A14_ORACLE, a14ControlOk, a14a2ControlOk, a14a2FileOk } from "./trips-lane-a14.mjs";
import { fromT16bLane } from "./trips-lane-t16b.mjs"; // ORACLE-EDIT T1.6b2 รอบ 1 (ยูเนียนตัวช่วยเลนหลังรวมฐาน)

const LABEL = "qc-trips-a1.4a2";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;

// ═══════════════ harness (แบบ qc-trips-a1.4a1) ═══════════════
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
/** ด่านค่าคงที่ต่อข้อ (แบบ a1.4a1 รอบ 1): ค่าผิดที่มีก่อนเริ่มข้อไม่นับในข้อนั้น · ข้อที่ทิ้งค่าผิดใหม่ไว้แดงที่ตัวเอง */
let INV_TIDS: string[] = [];
let invBase = new Set<string>();
let invGuard: ((tids: string[]) => Promise<string[]>) | null = null;
let beforeEach: (() => Promise<void>) | null = null;
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  let base: Set<string> | null = null;
  if (beforeEach) { try { await beforeEach(); } catch { /* */ } }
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
const rid = (p: string) => `a14bqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-a14b-";
const EMAIL_PREFIX = "trips-a14b-";
const IDN_MARK = "a14bqc";
const CTL_PREFIX = "_qc_a14b_ctl_";
const MIN = 60_000;
const Z = (s: string) => new Date(s);
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const addMin = (d: Date | string, m: number) => new Date(new Date(d).getTime() + m * MIN);
const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : typeof d === "string" ? new Date(d).toISOString() : String(d));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const key = () => `qcA14b${hex(8)}`;

// ═══════════════ สเปก (ใบสั่ง §5.2 §5.3 §5.5–§5.8) ═══════════════
const TM = "src/lib/modules/trips/", AM = "src/lib/modules/agency/";
const QUOTA = TM + "quota.ts", CAP = TM + "capacity.ts", AHOLD = TM + "agent-hold.ts", JOBS = TM + "jobs.ts", MJ = "src/lib/platform/minute-jobs.ts";
const REQS = AM + "requests.ts", ASELL = AM + "agent-sell.ts", ASIDE = AM + "agent-side.ts";
const TRIPS_A2_FNS = ["agentHoldInTx", "agentReleaseInTx", "decideAgentRequestInTx", "extendAgentHoldInTx", "agentSlotsOf", "runRequestsReconcile"] as const;
const AGENCY_A2_FNS = ["listAgentRequests", "decideAgentRequest", "extendAgentHold"] as const;
const AGENT_SIDE_FNS = ["agentAvailability", "placeAgentHold", "releaseAgentHold", "cancelAgentRequest", "listMyHolds"] as const;
const PERM_A2 = "agency.request.decide";
const EV_CREATED = "agency.request.created", EV_DECIDED = "agency.request.decided", EV_EXPIRED = "agency.request.expired";
const EVENTS_A2 = [EV_CREATED, EV_DECIDED, EV_EXPIRED] as const;
/** ไฟล์ห้ามแตะของรอบ a2: §5.2 ห้ามแตะ + ไฟล์ของ a1 อย่างเดียว (รวมแล้ว · a2 ไม่มีงานในไฟล์เหล่านี้) + จอ (b) */
const FORBIDDEN_A2 = [...["cancel-departure", "cancel-departure-core", "booking", "state", "money", "refund", "late-payment", "pricing", "pricing-core", "snapshot", "departures-core", "products", "departures", "departure-desk"].map((f) => `${TM}${f}.ts`),
  ...["rates-core", "accounts", "accounts-core", "identity-core", "tokens", "rates", "allotment", "allotment-core", "entry"].map((f) => `${AM}${f}.ts`), "src/lib/platform/agent-auth.ts", "src/lib/platform/sellables.ts", "src/lib/platform/basket.ts",
  "src/lib/core/db.ts", "src/lib/core/scope.ts", "src/lib/core/outbox.ts", "src/lib/core/settings", "prisma", "src/app", "src/components", "src/messages", "scripts/trips-fixture.mts", "scripts/seed-trips-qc.mts"];
const MONEY_TABLES = ["TripMoneyEvent", "TripPaymentDue", "TripRefundRequest", "AgentLedgerEntry", "AgentBalance", "AgentCommission", "AgentCommissionLine", "AgentStatement", "TripBooking"];
/** คีย์ที่ห้ามโผล่ในผลฝั่งเอเจนซี่/event/payload คำขอ (PDPA · ข้อมูลบุคคล/ภายใน) */
const PII_KEYS = ["email", "phone", "lineId", "legalName", "taxId", "taxIdEnc", "taxIdHash", "bankAccountEnc", "contact", "identityId", "partyId", "customerName"];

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
  for (const r of rows) { if (/"agentAccountId" IS NOT NULL/.test(r.def)) continue; if (r.def.includes(`"${col}" IN`) || r.def.includes(`"${col}" = ANY`)) { const l = [...r.def.matchAll(/'((?:[^']|'')*)'::/g)].map((m) => m[1]); if (l.length) return l; } }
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
  try { await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE ANY($1::text[])`, [tids.map((t) => `%${t}%`)]); } catch { /* */ }
  let pending = TENANT_TABLES.filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } } await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); }
  try {
    const au = (await q<{ id: string }>(`SELECT id FROM "AgentUser" WHERE "displayName" LIKE $1`, [`${IDN_MARK}%`])).map((r) => r.id);
    if (au.length) { for (const t of ["AgentLogin", "AgentSession"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "agentUserId" = ANY($1::text[])`, [au]); } catch { /* */ } } await pool.query(`DELETE FROM "AgentUser" WHERE id = ANY($1::text[])`, [au]); }
  } catch (e) { console.log(`  ⚠️ ลบผู้ใช้เอเจนซี่: ${errMsg(e)}`); }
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

// ═══════════════ ค่าคงที่ I1–I12 (§1.2) — I8 ตรวจ ณ INSERT (ข้อ L · ST-3) ═══════════════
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
UNION ALL SELECT 'I7r '||h.id FROM ho h LEFT JOIN "AgentAccount" a ON a.id = h."agentAccountId" WHERE h."agentAccountId" IS NOT NULL AND h.purpose IN ('AGENT_HOLD','AGENT_REQUEST') AND h."createdAt" > now() - interval '1 day' AND (a.id IS NULL OR a."tenantId" <> h."tenantId")
LIMIT 500`;
const invViol = async (tids: string[]): Promise<string[]> => (await q<{ v: string }>(INV_SQL, [tids])).map((r) => r.v);
invGuard = invViol;
/** I8 ตรวจได้เฉพาะเวลาเดียว: Σ ที่นั่งของ hold ACTIVE ที่ expiresAt > now ของเอเจนซี่ (ทั้งร้าน) */
const agentSeats = async (tenant: string, acc: string, now: Date | string) => (await q<{ n: number }>(`SELECT COALESCE(sum("qtyPublic" + "qtyAllot"), 0)::int AS n FROM "TripHold" WHERE "tenantId" = $1 AND "agentAccountId" = $2 AND status = 'ACTIVE' AND "expiresAt" > $3`, [tenant, acc, new Date(now)]))[0]?.n ?? -1;
type Sample = { n: number; viol: string[] };
function sampler(tids: string[], extra?: () => Promise<string[]>): () => Promise<Sample> {
  let stop = false; const viol = new Set<string>(); let n = 0;
  const loop = (async () => { while (!stop) { try { for (const v of await invViol(tids)) viol.add(v); if (extra) for (const v of await extra()) viol.add(v); n++; } catch { await sleep(5); } } })();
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
  const AGS = await tryImport("@/lib/modules/agency/agent-side");
  const CCORE = await tryImport("@/lib/modules/trips/capacity-core");
  const CAPF = await tryImport("@/lib/modules/trips/capacity");
  const ACORE = await tryImport("@/lib/modules/agency/allotment-core");
  const SETI = await tryImport("@/lib/core/settings");
  const DBI = await tryImport("@/lib/core/db");
  const PERMI = await tryImport("@/lib/core/permissions");
  const tf = (n: string): AnyFn | null => (typeof TRI.mod?.[n] === "function" ? (TRI.mod[n] as AnyFn) : null);
  const af = (n: string): AnyFn | null => (typeof AGI.mod?.[n] === "function" ? (AGI.mod[n] as AnyFn) : null);
  const sf = (n: string): AnyFn | null => (typeof AGS.mod?.[n] === "function" ? (AGS.mod[n] as AnyFn) : null);
  const T = (n: string): AnyFn => { const f = tf(n); if (!f) throw new AssertFail(`${NB}: facade trips ไม่มี ${n}`); return f; };
  const AG = (n: string): AnyFn => { const f = af(n); if (!f) throw new AssertFail(`${NB}: facade agency ไม่มี ${n}`); return f; };
  const AS = (n: string): AnyFn => { const f = sf(n); if (!f) throw new AssertFail(`${NB}: agency/agent-side ไม่มี ${n}`); return f; };
  const S = (n: string): AnyFn => { const f = SETI.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`settings ไม่มี ${n}`); return f as AnyFn; };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return Array.isArray(r) ? { ok: true, value: r } : asRec(r) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e), pg: String((e as { code?: unknown }).code ?? "") }; } };
  const acall = (n: string, ...a: unknown[]) => call(AG(n), ...a);
  const scall = (n: string, ...a: unknown[]) => call(AS(n), ...a);
  /** ฟังก์ชัน *InTx ใน tx ของข้อสอบ (tenantDb) · CapacityAbort ⇒ {ok:false, code, details, messageTh, thrown} · อื่น ⇒ THROW */
  const inTx = async (tenantId: string, unitId: string, body: (tx: unknown) => Promise<unknown>): Promise<Rec> => {
    const td = DBI.mod?.tenantDb; if (typeof td !== "function") throw new AssertFail(`โหลด tenantDb ไม่ได้ (${DBI.err.slice(0, 80)})`);
    const db = R((td as AnyFn)({ tenantId, unitId }));
    const tr = db.$transaction as ((f: (tx: unknown) => Promise<unknown>, o?: Rec) => Promise<unknown>) | undefined;
    if (typeof tr !== "function") throw new AssertFail("tenantDb ไม่มี $transaction");
    try { const r = await tr.call(db, body, { timeout: 60_000, maxWait: 60_000 }); return asRec(r) ?? { ok: true, value: r }; }
    catch (e) { const x = e as { code?: unknown; details?: unknown; name?: unknown; message?: unknown }; return x.name === "CapacityAbort" || (typeof x.code === "string" && /^[A-Z_]+$/.test(x.code) && !/^P\d/.test(x.code)) ? { ok: false, code: x.code, details: x.details, messageTh: x.message, thrown: true } : { ok: "THROW", e: errMsg(e), pg: String(x.code ?? "") }; }
  };
  const V = (r: Rec, what: string): Rec => { ok(r.ok === true, `${what}: ${fmt(r)}`); return R(r.value ?? r); };
  /** ผลของ decideAgentRequestInTx (§5.3 "ไม่ throw · commit แล้วคืน fail"): ห่อ {ok:true, value} หรือคืนตรง {settled, fail?, replayed} — ยอมทั้งสอง (รอรูปจริง r1) */
  // ORACLE-EDIT A1.4a2 รอบ 1 (มติ §15 "คืนค่าตรง ไม่ห่อ ok"): รัดเป็นรูปเดียว {settled, fail?, replayed} · ห่อ {ok, value} ⇒ แดง
  const DV = (r: Rec, what: string): Rec => {
    ok(r.ok === undefined && "settled" in r && typeof r.replayed === "boolean", `${what}: ต้องคืนตรง {settled, fail?, replayed} (ไม่ห่อ ok · ไม่ throw) ได้ ${fmt(r)}`);
    const extra = Object.keys(r).filter((x) => !["settled", "fail", "replayed"].includes(x)); eq(extra, [], `${what}: คีย์นอกรูป`); return r;
  };
  const reasonOf = (r: Rec) => R(r.details).reason ?? r.reason;
  const codeR = (r: Rec, code: string | string[], what: string, reason?: string | string[]) => {
    const cs = Array.isArray(code) ? code : [code];
    ok(r.ok === false && cs.includes(String(r.code)), `${what}: ต้อง ${cs.join("|")} ได้ ${fmt(r)}`);
    if (reason) { const rs = Array.isArray(reason) ? reason : [reason]; ok(rs.includes(String(reasonOf(r))), `${what}: reason ต้อง ${rs.join("|")} ได้ ${fmt(reasonOf(r))}`); }
  };
  const AG_CODES = (): string[] => { const c = AGI.mod?.AGENCY_ERROR_CODES; if (!Array.isArray(c) || !c.length) throw new AssertFail("facade agency ไม่ส่งออก AGENCY_ERROR_CODES"); return c.map(String); };
  /** AgencyFail (H5): code ∈ AGENCY_ERROR_CODES · x ในรายการ ⇒ code = x · นอกรายการ ⇒ reason ∈ xs */
  const failIs = (r: Rec, x: string | string[], what: string) => {
    const xs = Array.isArray(x) ? x : [x];
    ok(r.ok === false, `${what}: ต้องล้ม ${xs.join("|")} ได้ ${fmt(r)}`);
    ok(AG_CODES().includes(String(r.code)), `${what}: code ${fmt(r.code)} ไม่อยู่ใน AGENCY_ERROR_CODES (H5) · ${fmt(r)}`);
    ok(xs.some((v) => (AG_CODES().includes(v) ? r.code === v : r.reason === v)), `${what}: ต้อง ${xs.join("|")} (code ในรายการ/ reason นอกรายการ) ได้ ${fmt(r)}`);
  };
  const keysHave = (v: unknown, keys: string[], what: string) => { const miss = keys.filter((k) => !(k in R(v))); eq(miss, [], `${what}: คีย์ที่ขาด`); };
  const noPii = (v: unknown, what: string) => {
    const bad: string[] = []; const walk = (x: unknown, p: string) => { if (Array.isArray(x)) x.forEach((y, i) => walk(y, `${p}[${i}]`)); else if (x && typeof x === "object") for (const [k, y] of Object.entries(x)) { if (PII_KEYS.includes(k)) bad.push(`${p}.${k}`); walk(y, `${p}.${k}`); } };
    walk(v, ""); eq(bad, [], `${what}: คีย์ข้อมูลบุคคล/ภายใน (PDPA)`);
  };
  const par = async (fs: (() => Promise<Rec>)[]): Promise<Rec[]> => Promise.all(fs.map((f) => f().catch((e) => ({ ok: "THROW", e: errMsg(e) }) as Rec)));
  const JV = (r: Rec, what: string): Rec => { ok(r.ok !== "THROW" && r.ok !== "NONE" && r.ok !== false, `${what}: ${fmt(r)}`); return r; };
  const noThrow = (rs: Rec[], what: string, allowed: string[] = []) => {
    const bad = rs.filter((r) => r.ok !== true && r.ok !== undefined && !(r.ok === false && allowed.includes(String(r.code))));
    ok(!rs.some(isDeadlock), `${what}: มี 40P01/deadlock ${fmt(rs.filter(isDeadlock).slice(0, 2))}`);
    ok(bad.length === 0, `${what}: ผลนอกที่ยอม ${fmt(bad.slice(0, 3))}`);
  };

  // ═══════════════ PC ตัวควบคุม ═══════════════
  console.log("\n── PC: ตัวควบคุม ──");
  const CTL = `${CTL_PREFIX}${STAMP}`;
  let ctlErr = "";
  try { await pool.query(`CREATE TABLE "${CTL}" (id text PRIMARY KEY, n int NOT NULL DEFAULT 0)`); } catch (e) { ctlErr = errMsg(e); }
  await st("PC-1", "[db] ฐาน qc-trips ต่อได้ · ตาราง AgentAllotment/AgentRequest/AgentStopSell/AgentAccount/AgentAccountMember/AgentUser/TripHold/ChatRateBucket มี · สร้างตารางควบคุมได้", async () => {
    for (const t of ["AgentAllotment", "AgentRequest", "AgentStopSell", "AgentAccount", "AgentAccountMember", "AgentUser", "TripHold", "ChatRateBucket"]) ok((await cols(t)).length > 0, `ไม่มีตาราง ${t}`);
    ok(!ctlErr, `ตารางควบคุม: ${ctlErr}`);
  });
  await st("PC-2", "[pure] ตัวอย่างคิดมือ §4.4 ที่มี hold ของเอเจนซี่ คิดซ้ำจากสูตร (ก agentLeft ทุกขั้น · ค แยกที่มา · จ · ฉ) — ตารางของข้อ EX ไม่ได้พิมพ์ผิด", () => {
    const pub = (c: number, s: number, h: number, r: number) => c - s - h - r;
    const al = (q: number, u: number, h: number, rtp: number) => q - u - h - rtp;
    // ก: agentLeft = allotLeft + (freeSale ? publicLeft : 0) · BP ไม่มีโควตา
    const steps: [number, number][] = [[al(10, 0, 0, 0), pub(24, 0, 0, 10)], [al(10, 0, 0, 0), pub(24, 6, 0, 10)], [al(10, 0, 6, 0), pub(24, 6, 6, 4)], [al(10, 6, 0, 0), pub(24, 12, 0, 4)], [al(10, 6, 0, 0), pub(24, 15, 0, 4)], [0, pub(24, 15, 0, 0)]];
    eq(steps.map(([a, p]) => [a + p, p]), [[24, 14], [18, 8], [12, 8], [12, 8], [9, 5], [9, 9]], "ก agentLeft PTD · BP");
    const nAllot = Math.min(6, 4); eq([nAllot, 6 - nAllot, pub(24, 15, 6, 0)], [4, 2, 3], "ค 6 = 4 โควตา + 2 สาธารณะ · public 3");
    eq([pub(12, 2, 2, 0), pub(12, 2, 0, 0)], [8, 10], "จ");
    eq([18 + 3 > 20, 18 + 2 <= 20, 20 + 1 > 10], [true, true, true], "ฉ");
  });
  await st("PC-3", "[db] ตัวตรวจค่าคงที่จับค่าผิดของ a2 ได้: คำขอ PENDING ที่ hold EXPIRED (I9a) · APPROVED ที่ hold ยัง AGENT_REQUEST (I12) · hold เอเจนซี่ของบัญชีร้านอื่น (I7r) · agentSeats นับ I8 ทั้งร้านแบบ expiresAt > now", async () => {
    const t = rid("pc"), t2 = rid("pc2"); const u = rid("pu"); const p = rid("pp"); const o = rid("po"); const d = rid("pd"); const acc = rid("pacc"), acc2 = rid("pacc2");
    try {
      await insertRow("Tenant", { id: t, name: "a14b ตัวควบคุม", slug: `${SLUG}${STAMP}-pc`, updatedAt: new Date() });
      await insertRow("Tenant", { id: t2, name: "a14b ตัวควบคุม 2", slug: `${SLUG}${STAMP}-pc2`, updatedAt: new Date() });
      await insertRow("BusinessUnit", { id: u, tenantId: t, type: "TRIPS", name: "pc", slug: `${SLUG}pc-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
      await insertRow("TripProduct", { id: p, tenantId: t, unitId: u, slug: `a14bqc-pc-${STAMP}`, productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: "{}", body: "{}", currency: "THB", deepDive: false, crossBorder: false, updatedAt: new Date() });
      await insertRow("TripOption", { id: o, tenantId: t, unitId: u, productId: p, name: "{}", durationMin: 60, sortOrder: 1, active: true, updatedAt: new Date() });
      await insertRow("TripDeparture", { id: d, tenantId: t, unitId: u, productId: p, optionId: o, localDate: "2027-05-01", startsAt: BKK("2027-05-01", "08:00"), endsAt: BKK("2027-05-01", "16:00"), status: "OPEN", capacity: 20, sold: 0, held: 2, reserved: 0, cutoffAt: BKK("2027-05-01", "07:00"), version: 0, updatedAt: new Date() });
      await insertRow("AgentAccount", { id: acc, tenantId: t, kind: "AGENT", code: `PC${hex(2)}`.toUpperCase(), status: "CLOSED", statusReason: "CLOSED_BY_SHOP", identityId: null, partyId: rid("party"), unitIds: [], legalName: "pc", payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false, updatedAt: new Date() });
      await insertRow("AgentAccount", { id: acc2, tenantId: t2, kind: "AGENT", code: `PD${hex(2)}`.toUpperCase(), status: "CLOSED", statusReason: "CLOSED_BY_SHOP", identityId: null, partyId: rid("party"), unitIds: [], legalName: "pc2", payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false, updatedAt: new Date() });
      const hb = { tenantId: t, unitId: u, departureId: d, channel: "AGENT_PORTAL", qtyAllot: 0, unitIds: [], capKeyHash: hex(32), requestHash: hex(32), updatedAt: new Date() };
      const h = await insertRow("TripHold", { ...hb, id: rid("h"), qtyPublic: 2, agentAccountId: acc, purpose: "AGENT_REQUEST", idempotencyKey: key(), status: "EXPIRED", expiresAt: BKK("2027-04-01", "00:00") });
      const r = await insertRow("AgentRequest", { id: rid("rq"), tenantId: t, agentAccountId: acc, kind: "BOOKING", payload: "{}", holdId: h, productKind: "TRIP", qty: 2, status: "PENDING", idempotencyKey: key(), updatedAt: new Date() });
      const h2 = await insertRow("TripHold", { ...hb, id: rid("h"), qtyPublic: 2, agentAccountId: acc, purpose: "AGENT_REQUEST", idempotencyKey: key(), status: "ACTIVE", expiresAt: BKK("2027-04-01", "00:00") });
      const r2 = await insertRow("AgentRequest", { id: rid("rq"), tenantId: t, agentAccountId: acc, kind: "BOOKING", payload: "{}", holdId: h2, productKind: "TRIP", slotId: d, qty: 2, status: "APPROVED", idempotencyKey: key(), updatedAt: new Date() });
      const v = await invViol([t]); ok(v.includes(`I9a ${r}`) && v.includes(`I12 ${r2}`), `ไม่จับ I9a/I12: ${fmt(v)}`);
      await q(`UPDATE "TripHold" SET "agentAccountId" = $2 WHERE id = $1`, [h2, acc2]); ok((await invViol([t])).includes(`I7r ${h2}`), "ไม่จับ hold ของบัญชีร้านอื่น (I7r)");
      eq([await agentSeats(t, acc2, BKK("2027-03-31", "00:00")), await agentSeats(t, acc2, BKK("2027-04-01", "00:00"))], [2, 0], "agentSeats ตัด expiresAt ≤ now");
    } finally { await cleanupTenants([t, t2]); }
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
  await st("PC-5", "ℹ️ scope: [code] ตัวช่วยเลน trips-lane-a14: ตัวควบคุม a1 + a2 ผ่าน (ขอบงบ a2 พอดี ⇒ ผ่าน · เกิน 1 ⇒ ไม่ผ่าน · ไฟล์ a1 อย่างเดียวที่เปลี่ยน/ไฟล์ห้ามแตะ ⇒ ไม่ผ่าน)", () => scopeInfo("PC-5", () => {
    ok(a14ControlOk(ROOT), "a14ControlOk = false"); ok(a14a2ControlOk(ROOT), "a14a2ControlOk = false");
    // ORACLE-EDIT A1.4a2 รอบ 2 (มติ §17 งบ r2): quota +10 ⇒ ขอบ 270
    ok(!a14a2FileOk(TM + "booking.ts", 0, 0) && a14a2FileOk(QUOTA, 282, 20) && !a14a2FileOk(QUOTA, 283, 20), "a14a2FileOk ไม่ตรงตาราง"); // ORACLE-EDIT A1.4a2 รอบ 3 (มติ §19): quota 282
  }));
  await st("PC-6", "[service] ของเดิมที่ a2 พึ่งมีครบ: trips a1 (setAllotmentInTx releaseAllotmentsInTx pullAllotmentForCounterInTx departureAllotmentsOf runReleaseAllotments agentAccountAdmits loadCapacityPolicies holdCapKeyHash placeHold releaseHold extendHold convertHold runExpireHolds cancelDeparture decideBelowMin cancelDepartureWithBookings getAvailability) · agency a1 (createAgentStopSell liftAgentStopSell suspendAgentAccount closeAgentAccount AGENCY_ERROR_CODES) · AGENT_SELL_LIMITS.holdsPerHour = 120 · settings · tenantDb", () => {
    for (const n of ["setAllotmentInTx", "releaseAllotmentsInTx", "pullAllotmentForCounterInTx", "departureAllotmentsOf", "runReleaseAllotments", "agentAccountAdmits", "loadCapacityPolicies", "holdCapKeyHash", "placeHold", "releaseHold", "extendHold", "convertHold", "runExpireHolds", "cancelDeparture", "decideBelowMin", "cancelDepartureWithBookings", "getAvailability"]) ok(tf(n), `trips ไม่มี ${n} (${TRI.err.slice(0, 80)})`);
    for (const n of ["createAgentStopSell", "liftAgentStopSell", "suspendAgentAccount", "closeAgentAccount"]) ok(af(n), `agency ไม่มี ${n} (${AGI.err.slice(0, 80)})`);
    AG_CODES(); eq(R(ACORE.mod?.AGENT_SELL_LIMITS).holdsPerHour, 120, "AGENT_SELL_LIMITS.holdsPerHour");
    S("applyTemplate"); S("setSettings"); S("resolveSettings"); ok(typeof DBI.mod?.tenantDb === "function", "tenantDb");
  });

  // ═══════════════ S ขอบเขต / กติกาโค้ด ═══════════════
  console.log("\n── S: ขอบเขตไฟล์ · งบ a2 · กติกาโค้ด (§5.1 §5.2 §5.5 §1.9) ──");
  const tip = git(["rev-parse", "--verify", "-q", "session/trips"]).trim();
  const BASE = git(["merge-base", "HEAD", "session/trips"]).trim() || tip;
  const same = (f: string) => !!tip && git(["diff", "--name-only", tip, "--", f]).trim() === "" && git(["ls-files", "--others", "--exclude-standard", "--", f]).trim() === "" && git(["ls-files", "--", f]).trim() !== "";
  const changedFiles = (paths: string[]) => [...new Set([...git(["diff", "--name-only", BASE, "--", ...paths]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard", "--", ...paths]).split("\n")].filter(Boolean))]
    .filter((f) => !same(f) && !fromMainMerge(ROOT, f) && !changedOnlyByMainMerge(ROOT, BASE, f) && !fromT16bLane(ROOT, f) /* ORACLE-EDIT T1.6b2 รอบ 1 (รวม session/trips 502bf4cf5 เข้าเลน l1 · ยูเนียนตัวช่วยเลน): ไฟล์ของ T1.6b2 ในงบ b2 (ตัวควบคุมในตัวช่วย · เกินงบยังนับ) ไม่ใช่การแตะของ A1.4a2 */);
  const numstat = (f: string): [number, number] => {
    const ns = git(["diff", "--numstat", BASE, "--", f]).trim().split(/\s+/);
    if (ns[0]) return [Number(ns[0]), Number(ns[1] || 0)];
    return existsSync(join(ROOT, f)) && git(["ls-files", "--", f]).trim() === "" ? [read(f).split("\n").length, 0] : [0, 0];
  };
  const src = (f: string) => stripComments(read(f));
  const srcFiles = (dir: string): string[] => { const d = join(ROOT, dir); return existsSync(d) ? readdirSync(d, { recursive: true }).map(String).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => `${dir}/${f}`) : []; };
  const tripsA2Src = () => [QUOTA, CAP, AHOLD, TM + "capacity-service.ts", JOBS].map(src).join("\n");
  await st("S-1", `ℹ️ scope: [code] ไฟล์ที่แตะ (prisma/ src/ scripts/) ⊆ ตาราง a2 (A14A2_FILES · §5.2 แถว a2) + ข้อสอบ ORACLE · งบต่อกลุ่ม a2 · ไฟล์ของ a1 อย่างเดียวไม่เปลี่ยน (ฐาน merge-base ${BASE.slice(0, 9)} = หลังรวม a1)`, () => scopeInfo("S-1", () => {
    ok(BASE, "ไม่มี session/trips"); ok(a14a2ControlOk(ROOT), "ตัวควบคุมตัวช่วยเลน a2");
    const allowed = new Set(A14A2_FILES.flatMap(([fs]) => [...fs]));
    const bad = changedFiles(["prisma", "src", "scripts", "next.config.ts"]).filter((f) => !allowed.has(f) && !A14_ORACLE.includes(f));
    ok(bad.length === 0, `แตะไฟล์นอกขอบเขต a2: ${bad.slice(0, 6).join(", ")}`);
    for (const [fs, maxDel, maxAdd] of A14A2_FILES) { let a = 0, d = 0; for (const f of fs) { if (same(f)) continue; const [x, y] = numstat(f); a += x; d += y; } ok(a <= maxAdd && d <= maxDel, `${fs.join("+")}: +${a} −${d} (จำกัด a2 +${maxAdd} −${maxDel})`); }
  }));
  await st("S-2", "ℹ️ scope: [code] ตัวช่วยเลน: A14A2_FILES มีไฟล์ใหม่ของ a2 (requests · agent-sell · capacity-service · agent-hold) · งบ §15 (jobs +80 · allotment +30 · allotment-core +15) · ไม่มีไฟล์ของ a1 อย่างเดียว (departures · desk · entry · rates · migration) · รายชื่อ ORACLE มีข้อสอบนี้", () => scopeInfo("S-2", () => {
    const a2 = A14A2_FILES.flatMap(([fs]) => [...fs]);
    for (const f of [REQS, ASELL, TM + "capacity-service.ts", AHOLD, QUOTA, CAP]) ok(a2.includes(f), `ตาราง a2 ขาด ${f}`);
    // ORACLE-EDIT A1.4a2 รอบ 1 (มติ §15): allotment.ts/allotment-core.ts ได้งบ a2 แล้ว ⇒ ย้ายจาก "ห้ามอยู่" เป็น "ต้องอยู่ด้วยงบ §15"
    const addOf = (f: string) => A14A2_FILES.find(([fs]) => fs.includes(f))?.[2];
    eq([addOf(JOBS), addOf(AM + "allotment.ts"), addOf(AM + "allotment-core.ts")], [80, 30, 15], "งบ a2 ตามมติ §15");
    // ORACLE-EDIT A1.4a2 รอบ 2 (มติ §17 งบ r2): capacity +20 · capacity-service +15 · quota +10 · requests ≤ 275 · agent-sell +25 · jobs รวม +80 คงเดิม
    eq([addOf(CAP), addOf(AHOLD), addOf(TM + "capacity-service.ts"), addOf(QUOTA), addOf(REQS), addOf(ASELL), addOf(JOBS)], [200, 200, 85, 282, 280, 360, 80], "งบ a2 ตามมติ §17 + §19 (ORACLE-EDIT A1.4a2 รอบ 3: quota +12 · requests +5 · agent-sell +15)");
    for (const f of [TM + "departures.ts", TM + "departure-desk.ts", AM + "entry.ts", AM + "rates.ts", "prisma/migrations/20270202000000_agency_a14/migration.sql"]) ok(!a2.includes(f), `ตาราง a2 มีไฟล์ a1 ${f}`);
    ok(A14_FILES.length > 0 && A14_ORACLE.includes("scripts/qc-trips-a1.4a2.mts"), "ORACLE ไม่มีข้อสอบนี้");
  }));
  await st("S-3", "ℹ️ scope: [code] ไฟล์ห้ามแตะรอบ a2 ไม่เปลี่ยน: §5.2 ห้ามแตะ (เงิน/การจอง/ยกเลิกรอบ/ราคา/agent-auth/sellables/basket/core/settings) + ไฟล์ของ a1 อย่างเดียว + prisma + จอ/ข้อความ (b)", () => scopeInfo("S-3", () => {
    const bad = changedFiles(FORBIDDEN_A2); ok(bad.length === 0, `แตะ: ${bad.slice(0, 6).join(", ")}`);
  }));
  await st("S-4", "[code] §5.1 (Q-9): INSERT/UPDATE \"AgentAllotment\"/\"AgentRequest\" มีเฉพาะ trips/quota.ts · ไม่มี ORM agentAllotment/agentRequest .create/.update* ทั้ง src/ · agency ไม่เขียนตารางตัวนับ/คำขอเอง · ไฟล์ใหม่ของ a2 ไม่มี UPDATE \"TripDeparture\" (ฝั่งรอบใช้ SQL ของ capacity.ts · §4.2)", () => {
    const bad: string[] = [];
    for (const f of srcFiles("src")) {
      const s = src(f);
      if (f !== QUOTA && /(INSERT\s+INTO|UPDATE)\s+"Agent(Allotment|Request)"/.test(s)) bad.push(`${f}: SQL`);
      if (/\bagent(Allotment|Request)\s*\.\s*(create|createMany|update|updateMany|upsert|delete|deleteMany)\s*\(/.test(s)) bad.push(`${f}: ORM`);
    }
    for (const f of [QUOTA, AHOLD, REQS, ASELL]) if (/UPDATE\s+"TripDeparture"/.test(src(f))) bad.push(`${f}: UPDATE TripDeparture`);
    const aw = srcFiles("src/lib/modules/agency").filter((f) => /(INSERT INTO|UPDATE)\s+"(TripDeparture|TripHold|AgentAllotment|AgentRequest)"/.test(src(f))); bad.push(...aw.map((f) => `${f}: agency เขียนตารางตัวนับ`));
    ok(bad.length === 0, bad.slice(0, 5).join(" · "));
  });
  await st("S-5", "[code] ทางถือของ AGENT ใน trips (§4.1 แถวแรก · §1.5): advisory 'trips-agentcap:' · \"AgentAccount\" … FOR SHARE · อ่าน \"AgentStopSell\" (liftedAt IS NULL) · นับเพดานด้วย \"agentAccountId\" (ไม่ใช้ capKeyHash · MINOR-2) · INSERT INTO \"AgentRequest\" · PURPOSES ของ AGENT = AGENT_HOLD/AGENT_REQUEST", () => {
    const s = tripsA2Src();
    ok(/trips-agentcap:/.test(s), `${NB}: ไม่มี advisory trips-agentcap`);
    ok(/"AgentAccount"[\s\S]{0,400}FOR SHARE/.test(s), "ไม่มี AgentAccount FOR SHARE (0′)");
    ok(/"AgentStopSell"[\s\S]{0,600}"liftedAt" IS NULL/.test(s), "ไม่อ่าน AgentStopSell ที่มีผล");
    ok(/"agentAccountId"\s*=\s*\$\{[^}]+\}[\s\S]{0,200}"status"\s*=\s*'ACTIVE'[\s\S]{0,200}"expiresAt"\s*>/.test(s) || /"status"\s*=\s*'ACTIVE'[\s\S]{0,200}"agentAccountId"\s*=/.test(s), "นับ A17 ไม่ใช่ด้วย agentAccountId/ACTIVE/expiresAt");
    ok(/INSERT INTO "AgentRequest"/.test(src(QUOTA)), "INSERT AgentRequest ต้องอยู่ quota.ts");
    ok(/AGENT\s*:\s*\[\s*"AGENT_HOLD"\s*,\s*"AGENT_REQUEST"\s*\]/.test(s), "PURPOSES_BY_ACTOR.AGENT ไม่ใช่ [AGENT_HOLD, AGENT_REQUEST] (§1.5 ไม่มี PAYMENT ของเอเจนซี่)");
  });
  await st("S-6", "[code] ทางเข้าเอเจนซี่ §5.5: agent-sell.ts ส่งออกทาง agent-side.ts เท่านั้น (ไม่อยู่บน agency/index.ts) · rate limit checkRateLimitDb(\"agency:hold:\" …) + AGENT_SELL_LIMITS.holdsPerHour ก่อนเปิด tx · ไม่ import prisma ตรงเพื่อเขียนตัวนับ", () => {
    const s = src(ASELL); ok(s, `${NB}: ไม่มี ${ASELL}`);
    ok(/checkRateLimitDb\s*\(/.test(s) && /["'`]agency:hold:/.test(s) && /AGENT_SELL_LIMITS\.holdsPerHour/.test(s), "rate limit ไม่ตรง §1.5");
    const side = src(ASIDE); ok(AGENT_SIDE_FNS.every((n) => new RegExp(`\\b${n}\\b`).test(side)), "agent-side.ts ไม่ส่งออกฟังก์ชันเอเจนซี่ครบ");
    const leaked = AGENT_SIDE_FNS.filter((n) => af(n) || new RegExp(`\\b${n}\\b`).test(src(AM + "index.ts"))); eq(leaked, [], "ฟังก์ชันเอเจนซี่อยู่บน facade agency");
  });
  await st("S-7", "[code] ด่านเดิมคงอยู่ (§1.9): parseCtx ยังปฏิเสธ AGENT · holdShapeError AGENT ยัง FORBIDDEN · convertCoreTx คงด่าน :871 · reserveInTx :1160 · trips ไม่ import agency · capacity-service ไม่ import agency", () => {
    const c = src(CAP); ok(c, "ไม่มี capacity.ts");
    ok(/kind === "AGENT"\) return sellFail\("FORBIDDEN", \{ reason: "AGENCY_NOT_ENABLED" \}\)/.test(c), "parseCtx ด่าน AGENT หาย");
    ok(/if \(kind === "AGENT"\) return sellFail\("FORBIDDEN", \{ reason: "AGENCY_NOT_ENABLED" \}\)/.test(c), "holdShapeError ด่าน AGENT หาย");
    const conv = c.slice(c.indexOf("export async function convertCoreTx"), c.indexOf("export async function convertHoldInTx"));
    ok(/qtyAllot > 0 && !allowAllot\) throw new CapacityAbort\("STATE_CONFLICT", \{ reason: "AGENCY_NOT_ENABLED" \}\)/.test(conv), "ด่าน :871 หาย");
    ok(/qtyAllot\s*>\s*0\)\s*throw new CapacityAbort\("FORBIDDEN",\s*\{\s*reason:\s*"AGENCY_NOT_ENABLED"/.test(c), "reserveInTx ด่าน :1160 หาย");
    const tImp = srcFiles("src/lib/modules/trips").filter((f) => /from\s*["']@\/lib\/modules\/agency|import\(\s*["']@\/lib\/modules\/agency/.test(src(f))); eq(tImp, [], "trips import agency");
  });
  await st("S-8", "[code] งาน: trips/jobs.ts runRequestsReconcile ทีละแถว (FOR UPDATE SKIP LOCKED · §1.4 · §4.1) · minute-jobs ลง \"agency.requestsExpire\" everyMinutes 5 เรียก runRequestsReconcile", () => {
    const j = src(JOBS); const i = j.indexOf("export async function runRequestsReconcile"); ok(i >= 0, `${NB}: jobs.ts ไม่มี runRequestsReconcile`);
    const s = j.slice(i, i + 5000) + src(QUOTA); ok(/SKIP LOCKED/.test(s), "ไม่มี SKIP LOCKED");
    const m = src(MJ); const k = m.indexOf(`"agency.requestsExpire"`); ok(k >= 0, `${NB}: minute-jobs ไม่มี agency.requestsExpire`);
    const blk = m.slice(k, k + 800); ok(/everyMinutes:\s*5\b/.test(blk) && /runRequestsReconcile/.test(blk), "ไม่ใช่ 5 นาที/ไม่เรียก runRequestsReconcile");
  });
  await st("S-9", "[code] สิทธิ์ §5.7: agency.request.decide (ป้ายไทย · โมดูล agency) · event §5.8 created/decided/expired ลง 3 ทะเบียน (consumer · automation ป้ายไทย · webhook)", async () => {
    const P = PERMI.mod; const isKey = P?.isPermissionKey as ((k: string) => boolean) | undefined, label = P?.permissionLabel as ((k: string) => string) | undefined, mod = P?.moduleOfPermissionKey as ((k: string) => string) | undefined;
    ok(isKey && label && mod, "โหลด permissions ไม่ได้");
    ok(isKey!(PERM_A2) && /[฀-๿]/.test(String(label!(PERM_A2) ?? "")) && mod!(PERM_A2) === "agency", `${NB}: สิทธิ์ ${PERM_A2} ยังไม่ลง`);
    const cons = src("src/lib/outbox-consumers.ts"); const ae = asArr((await tryImport("@/lib/automation/labels")).mod?.AUTOMATION_EVENTS), we = asArr((await tryImport("@/lib/webhooks/labels")).mod?.WEBHOOK_EVENTS);
    const bad: string[] = [];
    for (const e of EVENTS_A2) { if (!cons.includes(`"${e}"`)) bad.push(`${e} consumer`); const a = ae.find((x) => x.value === e); if (!a || !/[฀-๿]/.test(String(a.label))) bad.push(`${e} automation`); if (!we.some((x) => x.value === e)) bad.push(`${e} webhook`); }
    ok(bad.length === 0, `${NB}: ${bad.join(", ")}`);
  });
  await st("S-10", "[code] facade: trips บล็อก \"// TRIPS A1.4\" ส่งออก a2 ครบ (agentHoldInTx agentReleaseInTx decideAgentRequestInTx extendAgentHoldInTx agentSlotsOf runRequestsReconcile) · agency/index.ts ส่งออกคิวร้าน §5.6 ครบ · agent-side ส่งออก §5.5 ครบ · ไม่มี export * · ไม่มี extend ฝั่งเอเจนซี่ (OQ104)", () => {
    const mt = TRIPS_A2_FNS.filter((n) => !tf(n)), ma = AGENCY_A2_FNS.filter((n) => !af(n)), ms = AGENT_SIDE_FNS.filter((n) => !sf(n));
    ok(mt.length + ma.length + ms.length === 0, `${NB}: trips ขาด ${mt.join(",")} · agency ขาด ${ma.join(",")} · agent-side ขาด ${ms.join(",")}`);
    ok(!/export\s+\*\s+from/.test(src(TM + "index.ts")) && !/export\s+\*\s+from/.test(src(AM + "index.ts")) && !/export\s+\*\s+from/.test(src(ASIDE)), "export *");
    eq(Object.keys(AGS.mod ?? {}).filter((n) => /extend/i.test(n)), [], "agent-side มีฟังก์ชันต่ออายุ (OQ104: ร้านเท่านั้น)");
  });
  await st("S-11", "[code] สี่ตัวห่อครึ่งฝั่งรอบยังไม่อยู่บน facade (§1.9) · REASON_TH มีเหตุ a2 (AGENT_STOP_SELL AGENT_SEATS_CAP AGENT_NOT_IN_UNIT EXTEND_STAFF_ONLY) — คงจาก a1", () => {
    for (const n of ["reserveSeatsInTx", "unreserveSeatsInTx", "holdFromReservedInTx", "unholdToReservedInTx"]) ok(!tf(n), `ส่งออก ${n}`);
    const th = R(CAPF.mod?.REASON_TH); for (const k of ["AGENT_STOP_SELL", "AGENT_SEATS_CAP", "AGENT_NOT_IN_UNIT", "EXTEND_STAFF_ONLY"]) ok(/[฀-๿]/.test(String(th[k] ?? "")), `REASON_TH ขาด ${k}`);
  });

  // ═══════════════ M migration ของ a1 ที่ a2 พึ่ง ═══════════════
  console.log("\n── M: migration ของ a1 ที่ a2 พึ่ง ──");
  await st("M-1", "[db] คำขอหนึ่งใบต่อ hold (AgentRequest_holdId_key unique partial) + TripHold_agent_check + TripHold_allot_check อยู่บนฐานเลน (ลงพร้อม a1)", async () => {
    const idx = await q<{ d: string }>(`SELECT indexdef AS d FROM pg_indexes WHERE schemaname = current_schema() AND indexname = 'AgentRequest_holdId_key'`);
    ok(/CREATE UNIQUE INDEX/.test(idx[0]?.d ?? ""), `ไม่มี unique: ${fmt(idx)}`);
    const c = (await q<{ n: string }>(`SELECT conname AS n FROM pg_constraint WHERE conname = ANY($1::text[])`, [["TripHold_agent_check", "TripHold_allot_check"]])).map((r) => r.n).sort();
    eq(c, ["TripHold_agent_check", "TripHold_allot_check"], "CHECK");
  });

  // ═══════════════ ฟิกซ์เจอร์ ═══════════════
  const tA = rid("ta"), tB = rid("tb");
  const uA = rid("ua"), uA2 = rid("ub2"), uB = rid("ubb");
  const TZ: Record<string, string> = { [uA]: "Asia/Bangkok", [uA2]: "Asia/Bangkok", [uB]: "Asia/Bangkok" };
  const UNIT_TENANT: Record<string, string> = { [uA]: tA, [uA2]: tA, [uB]: tB };
  const USR: Record<string, string> = {};
  const PRD: Record<string, { id: string; opt: string; unit: string; tenant: string; cap: number }> = {};
  const ACC: Record<string, string> = {};
  const IDN: Record<string, string> = {};
  const AGU: Record<string, { userId: string; memberId: string }> = {};
  let setupErr = "", seq = 0;
  const actorOf = (role: string, userId: string) => ({ role, unitAccess: ["*"], permissions: {}, userId });
  const mkUser = async (tenant: string, k: string, role: string, perms: Record<string, boolean> = {}) => {
    const u = rid(`u${k}`);
    await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${k}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${k}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    USR[k] = u; return u;
  };
  const mkProd = async (k: string, unit: string, cap: number) => {
    const tenant = UNIT_TENANT[unit]; const id = rid(`p${k}`), opt = rid(`o${k}`);
    await insertRow("TripProduct", { id, tenantId: tenant, unitId: unit, slug: `a14bqc-${k.toLowerCase()}-${STAMP}`, productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทริปทดสอบ ${k}`, en: `QC ${k}` }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z"), updatedAt: new Date() });
    await insertRow("TripOption", { id: opt, tenantId: tenant, unitId: unit, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    PRD[k] = { id, opt, unit, tenant, cap }; return PRD[k];
  };
  const mkAcc = async (k: string, tenant: string, o: { status?: string; unitIds?: string[] } = {}) => {
    const status = o.status ?? "ACTIVE"; let identityId: string | null = null;
    if (status !== "CLOSED") { identityId = rid(`i${k}`); const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ"; const code = `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`; await insertRow("AgentIdentity", { id: identityId, displayName: `${IDN_MARK} ${k} ${STAMP}`, publicCode: code, status: "ACTIVE", updatedAt: new Date() }); IDN[k] = identityId; }
    const id = rid(`acc${k}`);
    await insertRow("AgentAccount", { id, tenantId: tenant, identityId, kind: "AGENT", code: `Q${k}${hex(2)}`.toUpperCase().slice(0, 20), status, tierId: null, partyId: rid("party"), unitIds: o.unitIds ?? [], legalName: `${IDN_MARK} บจก. ${k}`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false,
      ...(status === "ACTIVE" ? { approvedAt: new Date() } : {}), ...(status === "SUSPENDED" ? { suspendedAt: new Date() } : {}), ...(status === "CLOSED" ? { statusReason: "CLOSED_BY_SHOP" } : {}), updatedAt: new Date() });
    ACC[k] = id; return id;
  };
  /** ผู้ใช้เอเจนซี่จริง (AgentUser + AgentAccountMember) — ทางเข้า §5.5 ใช้ actor { agentUserId } (แบบ agent-side เดิม · ทางเลือกชั่วคราว wo-notes) */
  const mkAgentUser = async (k: string, role = "SALES", o: { active?: boolean; tag?: string } = {}) => {
    const acc = ACC[k], idn = IDN[k]; ok(acc && idn, `ไม่มีบัญชี/ตัวตน ${k}`);
    const userId = rid("agu"); await insertRow("AgentUser", { id: userId, identityId: idn, displayName: `${IDN_MARK} ${k} ${role}`, role, status: "ACTIVE", updatedAt: new Date() });
    const memberId = rid("mem"); const tenant = (await q<{ t: string }>(`SELECT "tenantId" AS t FROM "AgentAccount" WHERE id = $1`, [acc]))[0]?.t;
    await insertRow("AgentAccountMember", { id: memberId, tenantId: tenant, agentAccountId: acc, agentUserId: userId, role, active: o.active ?? true, addedByAgentUserId: userId, updatedAt: new Date() });
    if (!o.tag) AGU[k] = { userId, memberId }; else AGU[`${k}:${o.tag}`] = { userId, memberId };
    return { userId, memberId };
  };
  let freshN = 0;
  /** บัญชีใหม่ต่อข้อ (เพดาน A17 · rate limit นับต่อบัญชี — ไม่ให้ข้อหนึ่งกินเพดานของอีกข้อ) */
  const freshAcc = async (o: { status?: string; unitIds?: string[]; tenant?: string; role?: string } = {}) => { const k = `F${++freshN}`; await mkAcc(k, o.tenant ?? tA, { status: o.status, unitIds: o.unitIds }); if ((o.status ?? "ACTIVE") !== "CLOSED") await mkAgentUser(k, o.role ?? "SALES"); return k; };
  const setV = async (tenant: string, owner: string, changes: Rec[]) => { const r = R(await S("setSettings")(actorOf("OWNER", owner), { tenantId: tenant }, changes, { ackLegalWarn: true })); ok(r.ok === true, `setSettings: ${fmt(r)}`); };
  try {
    await loadTenantTables();
    for (const [t, k] of [[tA, "a"], [tB, "b"]] as const) { await insertRow("Tenant", { id: t, name: `ทดสอบ A1.4a2 ${k}`, slug: `${SLUG}${STAMP}-${k}`, updatedAt: new Date() }); tenantIds.push(t); }
    for (const u of [uA, uA2, uB]) await insertRow("BusinessUnit", { id: u, tenantId: UNIT_TENANT[u], type: "TRIPS", status: "ACTIVE", name: `หน่วย ${u.slice(-5)}`, slug: `${SLUG}${u.slice(-8)}-${STAMP}`, settings: JSON.stringify({ timezone: TZ[u] }), updatedAt: new Date() });
    await mkUser(tA, "oa", "OWNER"); await mkUser(tB, "ob", "OWNER");
    await mkUser(tA, "rd", "STAFF", { [PERM_A2]: true });
    await mkUser(tA, "qv", "STAFF", { "agency.quota.view": true });
    await mkUser(tA, "none", "STAFF", {});
    const own: Record<string, string> = { [tA]: USR.oa, [tB]: USR.ob };
    for (const u of [uA, uA2, uB]) for (const dom of ["trips", "agency"]) {
      const r = R(await S("applyTemplate")(actorOf("OWNER", own[UNIT_TENANT[u]]), { tenantId: UNIT_TENANT[u] }, { unitId: u, domain: dom, templateKey: "DIVE_SHOP", overwrite: "KEEP_CUSTOM" }));
      ok(r.ok === true, `applyTemplate ${dom}: ${fmt(r)}`);
    }
    const T6 = { daysBefore: 1, atMin: 1080, perChannel: { COUNTER: { daysBefore: 0, atMin: 420 } } };
    for (const u of [uA, uA2, uB]) await setV(UNIT_TENANT[u], own[UNIT_TENANT[u]], [{ key: "trips.sell.cutoff", scope: "UNIT", scopeId: u, value: T6 }]);
    await mkProd("RACHA", uA, 24); await mkProd("DEEP", uA, 12); await mkProd("ST", uA, 60); await mkProd("SS", uA, 20); await mkProd("VIS", uA, 24); await mkProd("U2", uA2, 20); await mkProd("B", uB, 20);
    for (const k of ["PTD", "BP", "K3"]) await mkAcc(k, tA);
    await mkAcc("SU", tA, { status: "SUSPENDED" }); await mkAcc("PE", tA, { status: "PENDING" }); await mkAcc("IV", tA, { status: "INVITED" }); await mkAcc("CL", tA, { status: "CLOSED" }); await mkAcc("RU", tA, { unitIds: [uA2] }); await mkAcc("BB", tB);
    for (const k of ["PTD", "BP", "K3", "SU", "RU", "BB"]) await mkAgentUser(k, "SALES");
    await mkAgentUser("PTD", "ACCOUNTING", { tag: "acct" }); await mkAgentUser("PTD", "OWNER", { tag: "own" }); await mkAgentUser("PTD", "SALES", { tag: "off", active: false });
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needFx = () => ok(!setupErr && PRD.RACHA && ACC.PTD, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`);
  /** ctx ชั้นความจุ STAFF/SYSTEM/PUBLIC */
  const C = (o: { unit?: string; now?: Date | string; ch?: string; actor?: Rec } = {}): Rec => { const u = o.unit ?? uA; return { tenantId: UNIT_TENANT[u], unitId: u, channel: o.ch ?? "COUNTER", actor: o.actor ?? { kind: "STAFF", userId: USR.oa }, now: new Date(o.now ?? "2027-03-01T03:00:00Z"), locale: "th" }; };
  const SYS = (now: Date | string, unit = uA) => C({ unit, now, actor: { kind: "SYSTEM", job: "qc" } });
  const PUB = (now: Date | string, unit = uA) => C({ unit, now, ch: "WEB", actor: { kind: "PUBLIC", clientKey: `ck${hex()}` } });
  const SC = (user = "oa", tenant = tA) => ({ tenantId: tenant, actorUserId: USR[user] });
  /** ctx ของผู้กระทำ AGENT (แบบ a1.3 agentCtx) */
  const AGX = (k: string, o: { unit?: string; tenant?: string; now?: Date | string; ch?: string; user?: string } = {}): Rec => {
    const u = o.unit ?? uA; return { tenantId: o.tenant ?? UNIT_TENANT[u], unitId: u, channel: o.ch ?? "AGENT_PORTAL", actor: { kind: "AGENT", agentAccountId: ACC[k] ?? k, agentUserId: o.user ?? AGU[k]?.userId ?? "agu_qc" }, now: new Date(o.now ?? "2027-03-01T03:00:00Z"), locale: "th" };
  };
  /** AgentSellPolicy (§5.3) — ค่าตั้งของร้านดำน้ำ (§4.4) เป็นค่าเริ่ม · maxSeats ใหญ่เมื่อข้อไม่ได้ทดสอบเพดาน (กันข้อหนึ่งกินเพดานของอีกข้อ) */
  const POL = (k: string, o: Rec = {}): Rec => ({ agentAccountId: ACC[k] ?? k, tierId: null, freeSale: true, requestFirst: false, holdMinutes: 1440, requestHours: 2, maxSeats: 500, releaseDays: 2, ...o });
  type DepO = { k?: string; date?: string; hm?: string; capacity?: number; sold?: number; reserved?: number; status?: string };
  const mkDep = async (o: DepO = {}): Promise<string> => {
    const p = PRD[o.k ?? "RACHA"]; const date = o.date ?? "2027-03-20";
    const startsAt = addMin(BKK(date, o.hm ?? "08:00"), seq++ % 300);
    const id = rid("d");
    await insertRow("TripDeparture", { id, tenantId: p.tenant, unitId: p.unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate: date, startsAt, endsAt: addMin(startsAt, 480), status: o.status ?? "OPEN",
      capacity: o.capacity ?? p.cap, sold: o.sold ?? 0, held: 0, reserved: o.reserved ?? 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    return id;
  };
  type DepRow = { id: string; capacity: number; sold: number; held: number; reserved: number; status: string; version: number; tenantId: string; unitId: string; productId: string; localDate: string; startsAt: Date };
  const dep = async (id: string) => (await q<DepRow>(`SELECT id, capacity, sold, held, reserved, status, version, "tenantId", "unitId", "productId", to_char("localDate", 'YYYY-MM-DD') AS "localDate", "startsAt" FROM "TripDeparture" WHERE id = $1`, [id]))[0];
  const csh = async (id: string) => { const d = await dep(id); return [d.capacity, d.sold, d.held, d.reserved]; };
  const pubLeft = async (id: string) => { const d = await dep(id); return d.capacity - d.sold - d.held - d.reserved; };
  type AlRow = { id: string; agentAccountId: string; slotId: string; qty: number; used: number; held: number; returnedToPublic: number; releaseAt: Date | null; releasedAt: Date | null; releasedQty: number | null };
  const AL_COLS = `id, "agentAccountId", "slotId", qty, used, held, "returnedToPublic", "releaseAt", "releasedAt", "releasedQty"`;
  const allot = async (id: string) => (await q<AlRow>(`SELECT ${AL_COLS} FROM "AgentAllotment" WHERE id = $1`, [id]))[0];
  const qurt = (a: AlRow | undefined) => (a ? [a.qty, a.used, a.held, a.returnedToPublic, a.releasedQty] : null);
  /** โควตาฟิกซ์เจอร์ · used > 0 = ที่นั่งที่ขายจากโควตาแล้ว (อยู่ใน sold ของรอบที่ตั้งไว้ก่อน) ⇒ reserved + (qty − used) เท่านั้น
   *  ORACLE-EDIT A1.4a2 รอบ 1: เดิม stateC/EX-4 เพิ่ม reserved + qty ก่อนตั้ง used ⇒ sold 15 + 10 = 25 > 24 ชน CHECK TripDeparture_counters_capacity_check ในฟิกซ์เจอร์ — ตอนนี้ไม่มีจังหวะไหนเกินความจุ */
  const fxAllot = async (depId: string, acc: string, qty: number, releaseAt: Date | string, used = 0): Promise<string> => {
    const d = await dep(depId); const id = rid("al");
    await insertRow("AgentAllotment", { id, tenantId: d.tenantId, agentAccountId: acc, productKind: "TRIP", slotId: depId, unitId: d.unitId, productId: d.productId, slotDate: d.localDate, qty, used, releaseAt: new Date(releaseAt), updatedAt: new Date() });
    await q(`UPDATE "TripDeparture" SET reserved = reserved + $2 WHERE id = $1`, [depId, qty - used]);
    return id;
  };
  /** hold ฟิกซ์เจอร์ (ใช้เฉพาะตั้งสภาพก่อนข้อ เช่น เพดาน 18 ที่นั่ง · capKeyHash สุ่ม = พิสูจน์ว่านับด้วย agentAccountId ไม่ใช่ capKey) */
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
  /** ทำให้ hold ACTIVE หายใต้คำขอ PENDING (ฟิกซ์เจอร์ I9 พัง — จำลองสิ่งที่ reconcile/HOLD_GONE ต้องเก็บ) · ปรับตัวนับให้ I1–I4 ถูก */
  const fxBreakHold = async (holdId: string, to: "EXPIRED" | "RELEASED") => {
    const h = (await q<Rec>(`SELECT "departureId", "allotmentId", "qtyPublic", "qtyAllot" FROM "TripHold" WHERE id = $1 AND status = 'ACTIVE'`, [holdId]))[0]; ok(h, "fxBreakHold: ไม่มี hold ACTIVE");
    await q(`UPDATE "TripHold" SET status = $2, "updatedAt" = now() WHERE id = $1`, [holdId, to]);
    await q(`UPDATE "TripDeparture" SET held = held - $2 - $3, reserved = reserved + $3 WHERE id = $1`, [h.departureId, Number(h.qtyPublic), Number(h.qtyAllot)]);
    if (h.allotmentId) await q(`UPDATE "AgentAllotment" SET held = held - $2 WHERE id = $1`, [h.allotmentId, Number(h.qtyAllot)]);
  };
  const holdRow = async (id: string) => (await q<Rec>(`SELECT id, status, purpose, "qtyPublic", "qtyAllot", "allotmentId", "agentAccountId", "releasedReason", "expiresAt", channel, "capKeyHash", "idempotencyKey", "departureId" FROM "TripHold" WHERE id = $1`, [id]))[0] ?? {};
  const reqRow = async (id: string) => (await q<Rec>(`SELECT * FROM "AgentRequest" WHERE id = $1`, [id]))[0] ?? {};
  const reqsOfHold = async (holdId: string) => q<Rec>(`SELECT * FROM "AgentRequest" WHERE "holdId" = $1`, [holdId]);
  const outbox = async (type: string, field: string, value: string) => q<{ payload: Rec }>(`SELECT payload FROM "OutboxEvent" WHERE "tenantId" = ANY($1::text[]) AND type = $2 AND payload->>'${field}' = $3`, [tenantIds, type, value]);
  const invOk = async (what: string, tids = [tA, tB]) => { const v = (await invViol(tids)).filter((x) => !invBase.has(x)); eq(v, [], `${what}: ค่าคงที่`); };
  const runRelease = (now: Date | string, tids = [tA, tB]) => call(T("runReleaseAllotments"), new Date(now), { tenantIds: tids });
  const sweep = (now: Date | string, tids = [tA, tB]) => call(T("runExpireHolds"), new Date(now), { tenantIds: tids });
  const reconcile = (now: Date | string, tids = [tA, tB]) => call(T("runRequestsReconcile"), new Date(now), { tenantIds: tids });
  /** ค่าตั้งของรอบ (loadCapacityPolicies · STAFF) ก่อนเปิด tx — ส่งเป็นอาร์กิวเมนต์ที่ 5 (ทางเลือกชั่วคราว: agentHoldInTx(tx, ctx, input, policies?) · แคชของกระบวนการเป็นตัวสำรอง) */
  const pols = async (ds: string[], unit: string, now: Date | string) => { const r = await call(T("loadCapacityPolicies"), C({ unit, now }), { departureIds: ds }); return r.ok === true ? r.value : undefined; };
  type AH = { pol?: Rec; key?: string; ch?: string; unit?: string; tenant?: string; user?: string; qtyRaw?: unknown };
  const aHold = async (d: string, k: string, qty: number, now: Date | string, o: AH = {}): Promise<Rec> => {
    const f = T("agentHoldInTx"); const dr = await dep(d); const unit = o.unit ?? dr?.unitId ?? uA; const tenant = o.tenant ?? UNIT_TENANT[unit] ?? tA;
    const pl = await pols([d], unit, now);
    return inTx(tenant, unit, (tx) => f(tx, AGX(k, { unit, tenant, now, ch: o.ch, user: o.user }), { departureId: d, qty: o.qtyRaw ?? qty, idempotencyKey: o.key ?? key(), policy: POL(k, o.pol) }, pl) as Promise<unknown>);
  };
  const aRel = async (holdId: string, k: string, now: Date | string, o: { unit?: string; tenant?: string } = {}): Promise<Rec> => {
    const f = T("agentReleaseInTx"); const unit = o.unit ?? uA; return inTx(o.tenant ?? UNIT_TENANT[unit], unit, (tx) => f(tx, AGX(k, { unit, tenant: o.tenant, now }), { holdId }) as Promise<unknown>);
  };
  const decide = async (requestId: string, decision: "APPROVE" | "REJECT", now: Date | string, o: { holdMinutes?: number; note?: string; unit?: string; tenant?: string; ctx?: Rec } = {}): Promise<Rec> => {
    const f = T("decideAgentRequestInTx"); const unit = o.unit ?? uA;
    return inTx(o.tenant ?? UNIT_TENANT[unit], unit, (tx) => f(tx, o.ctx ?? C({ unit, now }), { requestId, decision, holdMinutes: o.holdMinutes ?? 1440, ...(o.note !== undefined ? { note: o.note } : {}) }) as Promise<unknown>);
  };
  const extA = async (holdId: string, minutes: number, now: Date | string, ctx?: Rec): Promise<Rec> => { const f = T("extendAgentHoldInTx"); return inTx(tA, uA, (tx) => f(tx, ctx ?? C({ now }), { holdId, holdMinutes: minutes }) as Promise<unknown>); };
  /** agentSlotsOf (ตัวอ่าน · ctx SYSTEM ของหน่วย — ทางเลือกชั่วคราว) → แถวต่อรอบ */
  const slots = async (k: string, prod: string, now: Date | string, o: { from?: string; to?: string; ch?: string } = {}): Promise<Rec[]> => {
    const r = await call(T("agentSlotsOf"), C({ unit: PRD[prod].unit, now, actor: { kind: "SYSTEM", job: "agency.availability" } }), { productId: PRD[prod].id, from: o.from ?? "2027-03-01", to: o.to ?? "2027-04-30", agentAccountId: ACC[k] ?? k, channel: o.ch ?? "AGENT_PORTAL" });
    ok(r.ok === true, `agentSlotsOf: ${fmt(r)}`); return asArr(r.value);
  };
  const slotOf = async (k: string, prod: string, d: string, now: Date | string, ch?: string) => (await slots(k, prod, now, { ch })).find((x) => x.slotId === d) ?? {};
  const actor = (k: string) => ({ agentUserId: AGU[k]?.userId ?? "missing" });
  const resetRate = async () => { if (tenantIds.length) await q(`DELETE FROM "ChatRateBucket" WHERE key LIKE ANY($1::text[])`, [tenantIds.map((t) => `%${t}%`)]); };
  const audits = async (tenant: string, where: string, params: unknown[] = []) => q<Rec>(`SELECT action, "actorType", "actorId", after FROM "AuditLog" WHERE "tenantId" = $1 ${where}`, [tenant, ...params]);
  const needTF = (...ns: string[]) => () => (!TRI.mod ? `โหลด trips ไม่ได้ (${TRI.err.slice(0, 80)})` : ns.filter((n) => !tf(n)).length ? `facade trips ไม่มี ${ns.filter((n) => !tf(n)).join(", ")}` : null);
  const needAG = (...ns: string[]) => () => (!AGI.mod ? `โหลด agency ไม่ได้ (${AGI.err.slice(0, 80)})` : ns.filter((n) => !af(n)).length ? `facade agency ไม่มี ${ns.filter((n) => !af(n)).join(", ")}` : null);
  const needAS = (...ns: string[]) => () => (!AGS.mod ? `โหลด agent-side ไม่ได้ (${AGS.err.slice(0, 80)})` : ns.filter((n) => !sf(n)).length ? `agent-side ไม่มี ${ns.filter((n) => !sf(n)).join(", ")}` : null);
  const both = (...fs: (() => string | null)[]) => () => { for (const f of fs) { const m = f(); if (m) return m; } return null; };
  const NOW = Z("2027-03-01T03:00:00Z"); // 1 มี.ค. 2570 10:00 ไทย
  const REL20 = BKK("2027-03-18", "00:00"); // รอบ 20 มี.ค. คืน 2 วันก่อน
  const AG_CUT = BKK("2027-03-19", "18:00"); // ปิดรับช่องทางเอเจนซี่ของรอบ 20 มี.ค. (T6 วันก่อน 18:00 · COUNTER 07:00 วันเดินทาง)
  beforeEach = resetRate;
  const HOLD_KEYS = ["holdId", "purpose", "qtyAllot", "qtyPublic", "allotmentId", "requestId", "expiresAt", "agentLeft", "duplicated"];

  INV_TIDS = setupErr ? [] : [tA, tB];
  await st("PC-7", "[db] ฟิกซ์เจอร์: 2 ร้าน · 3 หน่วย · แม่แบบ DIVE_SHOP ให้ค่าตั้งตาม §4.4 (A16 ทัวร์ 24 ชม. · A17 20 · A19 2 ชม. · A20 เปิด · X24 ปิด) · บัญชี ACTIVE/SUSPENDED/PENDING/INVITED/CLOSED/จำกัดหน่วย · ผู้ใช้เอเจนซี่ SALES/ACCOUNTING/OWNER/ไม่ active", async () => {
    needFx();
    const rs = R(await S("resolveSettings")({ tenantId: tA }, ["agency.hold.duration", "agency.hold.maxConcurrent", "agency.quota.requestResponseHours", "agency.quota.freeSale", "agency.quota.requestFirst"], { unitId: uA, agentId: ACC.PTD, productId: PRD.RACHA.id }, NOW));
    const v = (k: string) => R(rs[k]).value;
    eq([R(v("agency.hold.duration")).tourHours, R(v("agency.hold.maxConcurrent")).tourSeats, v("agency.quota.requestResponseHours"), v("agency.quota.freeSale"), v("agency.quota.requestFirst")], [24, 20, 2, true, false], "ค่าตั้ง §4.4");
    ok(AGU.PTD && AGU["PTD:acct"] && AGU["PTD:own"] && AGU["PTD:off"] && AGU.BB, "ผู้ใช้เอเจนซี่");
  });
  await st("PC-8", "[db] ด่านค่าคงที่ต่อข้อจับแถวที่ข้อทิ้งไว้: hold AGENT_REQUEST ACTIVE ไม่มีคำขอ (I9b) ⇒ ด่านเห็น · ลบแล้วหาย", async () => {
    needFx(); const base = new Set(await invViol(INV_TIDS)); const d = await mkDep(); const h = await fxHold(d, ACC.K3, { qp: 1, purpose: "AGENT_REQUEST", expiresAt: addMin(NOW, 60) });
    try { const left = (await invViol(INV_TIDS)).filter((v) => !base.has(v)); ok(left.includes(`I9b ${h}`), `ด่านไม่เห็น I9b: ${fmt(left)}`); }
    finally { await q(`DELETE FROM "TripHold" WHERE id = $1`, [h]); await q(`UPDATE "TripDeparture" SET held = held - 1 WHERE id = $1`, [d]); }
    eq((await invViol(INV_TIDS)).filter((v) => !base.has(v)), [], "หลังลบ");
  });

  // ═══════════════ K ด่านที่ต้องคงปิดจน A1.5 (เขียววันนี้ · ต้องคงหลัง a2) ═══════════════
  console.log("\n── K: ด่านที่ต้องคงปิดจน A1.5 (§1.9 · ผลเดิม) ──");
  await st("K-1", "[service] พนักงาน convertHold / convertHoldInTx บน hold โควตาของเอเจนซี่ ⇒ STATE_CONFLICT AGENCY_NOT_ENABLED · ไม่มีอะไรเปลี่ยน (ทางแปลงที่ส่งออกคงด่าน · MAJOR-4)", async () => {
    needFx(); const d = await mkDep(); const a = await fxAllot(d, ACC.K3, 6, REL20); const h = await fxHold(d, ACC.K3, { allot: a, qa: 2, expiresAt: addMin(NOW, 600) });
    const before = [await csh(d), qurt(await allot(a))];
    const r1 = await call(T("convertHold"), C({ now: NOW }), { holdId: h }); codeR(r1, "STATE_CONFLICT", "convertHold", "AGENCY_NOT_ENABLED");
    const f = T("convertHoldInTx"); codeR(await inTx(tA, uA, (tx) => f(tx, C({ now: NOW }), { holdId: h }) as Promise<unknown>), "STATE_CONFLICT", "convertHoldInTx", "AGENCY_NOT_ENABLED");
    eq([await csh(d), qurt(await allot(a)), (await holdRow(h)).status], [...before, "ACTIVE"], "ไม่เปลี่ยน");
  });
  await st("K-2", "[service] reserveInTx intent qtyAllot > 0 ⇒ FORBIDDEN AGENCY_NOT_ENABLED (การจอง/ตะกร้าจากโควตาคงปิดจน A1.5)", async () => {
    needFx(); const d = await mkDep(); const f = T("reserveInTx");
    codeR(await inTx(tA, uA, (tx) => f(tx, C({ now: NOW }), [{ layer: "1a", kind: "TRIP", table: "TripDeparture", id: d, sortKey: d }], { op: "HOLD", qtyPublic: 0, qtyAllot: 1 }) as Promise<unknown>), "FORBIDDEN", "reserveInTx", "AGENCY_NOT_ENABLED");
  });
  await st("K-3", "[service] ทางเข้าเดิมทุกตัวที่ใช้ parseCtx ยังปิดผู้กระทำ AGENT (placeHold · getAvailability · releaseHold · extendHold · convertHold ⇒ FORBIDDEN AGENCY_NOT_ENABLED) — AGENT เข้าได้ทางเดียวคือ agentHoldInTx/ทางเข้า agency", async () => {
    needFx(); const d = await mkDep(); const h = await fxHold(d, ACC.K3, { qp: 1, expiresAt: addMin(NOW, 60) }); const ag = AGX("K3", { now: NOW });
    for (const [n, inp] of [["placeHold", { departureId: d, qty: 1, idempotencyKey: key() }], ["getAvailability", { departureId: d }], ["releaseHold", { holdId: h, reason: "x" }], ["extendHold", { holdId: h }], ["convertHold", { holdId: h }]] as const)
      codeR(await call(T(n), ag, inp), "FORBIDDEN", n, "AGENCY_NOT_ENABLED");
    eq((await holdRow(h)).status, "ACTIVE", "hold ไม่เปลี่ยน");
  });
  await st("K-4", "[code] จุดกั้น AGENCY_NOT_ENABLED ของเงิน/สถานะ/ราคา/ย้ายรอบ (state.ts · money.ts · pricing-core.ts) ยังอยู่ และไฟล์เหล่านี้ + booking.ts + cancel-departure.ts ไม่ถูกแตะใน a2 (การจอง/ย้ายรอบการจองจากโควตาคง FORBIDDEN AGENCY_NOT_ENABLED จน A1.5 · Q-13) (ℹ️ scope: ส่วน ไม่ถูกแตะ เป็นข้อมูล)", async () => {
    for (const f of ["state.ts", "money.ts", "pricing-core.ts"]) ok(read(TM + f).includes("AGENCY_NOT_ENABLED"), `${f} ไม่มีจุดกั้น`);
    await scopeInfo("K-4", () => eq(changedFiles([TM + "state.ts", TM + "money.ts", TM + "pricing-core.ts", TM + "booking.ts", TM + "cancel-departure.ts"]), [], "ไฟล์ที่แตะ")); // scope-cleanup: "ไม่ถูกแตะเทียบ merge-base" = ข้อมูล · จุดกั้นตรวจบรรทัดบน
  });

  // ═══════════════ A ctx + ประตูบัญชี ═══════════════
  await group("A", "parseAgentCtx + ประตูบัญชีในธุรกรรม 0′ (§5.3 · §1.5 กฎรับบัญชีแหล่งเดียว)", needTF("agentHoldInTx", "agentAccountAdmits"), async () => {
    needFx();
    await st("A-1", "[service] ช่องทางไม่ใช่ AGENT_PORTAL/AGENT_LINK/AGENT_API (WEB · COUNTER) ⇒ VALIDATION field channel · ctx STAFF เข้า agentHoldInTx ⇒ FORBIDDEN|VALIDATION · ไม่มีอะไรเปลี่ยน", async () => {
      const d = await mkDep();
      for (const ch of ["WEB", "COUNTER"]) { const r = await aHold(d, "K3", 1, NOW, { ch }); codeR(r, "VALIDATION", `ช่องทาง ${ch}`); const det = R(r.details); ok(det.field === "channel" || (Array.isArray(det.fields) && (det.fields as unknown[]).includes("channel")), `${ch}: details ต้องชี้ channel ได้ ${fmt(det)}`); }
      const f = T("agentHoldInTx"); const pl = await pols([d], uA, NOW);
      codeR(await inTx(tA, uA, (tx) => f(tx, C({ now: NOW }), { departureId: d, qty: 1, idempotencyKey: key(), policy: POL("K3") }, pl) as Promise<unknown>), ["FORBIDDEN", "VALIDATION"], "ctx STAFF");
      eq(await csh(d), [24, 0, 0, 0], "ไม่เปลี่ยน");
    });
    await st("A-2", "[service] บัญชีไม่ ACTIVE (SUSPENDED · PENDING · INVITED · CLOSED) ⇒ AGENT_SUSPENDED ข้อความเดียวกันทุกเหตุ · ไม่มี hold · ตัวนับ/โควตาไม่เปลี่ยน (OQ103: ระงับคงโควตา)", async () => {
      const d = await mkDep(); const a = await fxAllot(d, ACC.SU, 4, REL20); const rs: Rec[] = [];
      for (const k of ["SU", "PE", "IV", "CL"]) { const r = await aHold(d, k, 1, NOW); codeR(r, "AGENT_SUSPENDED", k); rs.push(r); }
      eq(new Set(rs.map((r) => String(r.messageTh ?? r.message))).size, 1, "ข้อความเดียวกันทุกเหตุ");
      eq([await csh(d), qurt(await allot(a)), (await q(`SELECT 1 FROM "TripHold" WHERE "departureId" = $1`, [d])).length], [[24, 0, 0, 4], [4, 0, 0, 0, null], 0], "ไม่เปลี่ยน");
    });
    await st("A-3", "[service] บัญชีจำกัดหน่วย (unitIds [uA2]) ถือรอบของ uA ⇒ SLOT_CLOSED reason AGENT_NOT_IN_UNIT · ถือรอบของ uA2 ⇒ ได้", async () => {
      const d = await mkDep(), d2 = await mkDep({ k: "U2" });
      codeR(await aHold(d, "RU", 1, NOW), "SLOT_CLOSED", "หน่วยนอก unitIds", "AGENT_NOT_IN_UNIT");
      const v = V(await aHold(d2, "RU", 1, NOW), "หน่วยใน unitIds"); eq([v.qtyPublic, (await csh(d2))[2], (await csh(d))[2]], [1, 1, 0], "ถือได้ที่ uA2 เท่านั้น"); await invOk("A-3");
    });
    await st("A-4", "[service] แยกร้าน (§0.4 ข้อ 5): บัญชีร้าน B บนรอบร้าน A · ctx ร้าน B กับรอบร้าน A · บัญชีไม่มีจริง · รอบไม่มีจริง ⇒ NOT_FOUND ข้อความเดียวกันทุกเหตุ · ไม่มีอะไรเปลี่ยน", async () => {
      const d = await mkDep(); const rs = [await aHold(d, "BB", 1, NOW, { unit: uA, tenant: tA }), await aHold(d, "BB", 1, NOW, { unit: uB, tenant: tB }), await aHold(d, rid("noacc"), 1, NOW), await aHold(rid("nodep"), "K3", 1, NOW, { unit: uA })];
      rs.forEach((r, i) => codeR(r, "NOT_FOUND", `กรณี ${i + 1}`));
      eq(new Set(rs.map((r) => String(r.messageTh ?? r.message))).size, 1, "ข้อความเดียวกัน"); eq(await csh(d), [24, 0, 0, 0], "ไม่เปลี่ยน");
    });
    await st("A-5", "[service] กฎรับบัญชีแหล่งเดียว: ผลประตูของ agentHoldInTx ตรงกับ agentAccountAdmits ทุกกรณี (ACTIVE/[] · ACTIVE/[uA] · ACTIVE/[uA2] · ACTIVE/[uA2,uA] · SUSPENDED/[] · SUSPENDED/[uA])", async () => {
      const adm = T("agentAccountAdmits"); const bad: string[] = [];
      for (const [status, units] of [["ACTIVE", []], ["ACTIVE", [uA]], ["ACTIVE", [uA2]], ["ACTIVE", [uA2, uA]], ["SUSPENDED", []], ["SUSPENDED", [uA]]] as [string, string[]][]) {
        const k = await freshAcc({ status: status === "ACTIVE" ? "ACTIVE" : "SUSPENDED", unitIds: units }); const d = await mkDep();
        const r = await aHold(d, k, 1, NOW); const want = adm({ status, unitIds: units }, uA) === true;
        const got = r.ok === true ? "ok" : `${r.code}/${reasonOf(r) ?? ""}`; const exp = want ? "ok" : status !== "ACTIVE" ? "AGENT_SUSPENDED/" : "SLOT_CLOSED/AGENT_NOT_IN_UNIT";
        if (!got.startsWith(exp)) bad.push(`${status}/${units.length}: ${got} ≠ ${exp}`);
      }
      eq(bad, [], "ไม่ตรง"); await invOk("A-5");
    });
    await st("A-6", "[service] policy ของเอเจนซี่อื่น (policy.agentAccountId ≠ ผู้กระทำ) ⇒ ปฏิเสธ (VALIDATION|FORBIDDEN) · ไม่มีอะไรเปลี่ยน · qty 0 / 51 / ไม่ใช่จำนวนเต็ม ⇒ VALIDATION", async () => {
      const d = await mkDep(); codeR(await aHold(d, "K3", 1, NOW, { pol: { agentAccountId: ACC.BP } }), ["VALIDATION", "FORBIDDEN"], "policy ผิดคน");
      for (const qv of [0, 1.5, -1]) codeR(await aHold(d, "K3", 1, NOW, { qtyRaw: qv }), "VALIDATION", `qty ${qv}`);
      // ORACLE-EDIT A1.4a2 รอบ 1 (มติ §15): policy อยู่ใน input — ไม่ส่ง policy ใน input (แม้ส่งค่าตั้งของรอบเป็นอาร์กิวเมนต์ที่ 4) ⇒ VALIDATION
      { const f = T("agentHoldInTx"); const pl = await pols([d], uA, NOW); codeR(await inTx(tA, uA, (tx) => f(tx, AGX("K3", { now: NOW }), { departureId: d, qty: 1, idempotencyKey: key() }, pl) as Promise<unknown>), "VALIDATION", "ไม่มี policy ใน input"); }
      eq(await csh(d), [24, 0, 0, 0], "ไม่เปลี่ยน");
    });
  });

  // ═══════════════ H ถือจากโควตา/สาธารณะ ═══════════════
  await group("H", "ถือของเอเจนซี่: โควตาก่อน · ขายอิสระ · ปิดรับ · วันคืน (§1.5 · §4.2 (2b) · §4.4 ค)", needTF("agentHoldInTx"), async () => {
    needFx();
    await st("H-1", "[service] โควตาก่อน: โควตา 10 · ถือ 4 ⇒ AGENT_HOLD qtyAllot 4 qtyPublic 0 · หมด now + holdMinutes · agentLeft 6+14 = 20 · ตัวนับ 24/0/4/6 · โควตา 10/0/4/0 · แถว hold: agentAccountId · allotmentId · ช่องทาง · capKeyHash = holdCapKeyHash('agent:<id>') · คีย์ ag:<id>:<key>", async () => {
      const k = await freshAcc(); const d = await mkDep(); const a = await fxAllot(d, ACC[k], 10, REL20); const ky = key();
      const r0 = await aHold(d, k, 4, NOW, { key: ky }); const v = V(r0, "ถือ"); keysHave(v, HOLD_KEYS, "agentHoldInTx");
      eq([Object.keys(r0).sort(), Object.keys(v).sort(), typeof v.expiresAt], [["ok", "value"], [...HOLD_KEYS].sort(), "string"], "รูปผล {ok, value:{…9 คีย์}} · expiresAt ISO (ORACLE-EDIT A1.4a2 รอบ 1)");
      eq([v.purpose, v.qtyAllot, v.qtyPublic, v.allotmentId, v.requestId ?? null, iso(v.expiresAt), v.agentLeft, v.duplicated], ["AGENT_HOLD", 4, 0, a, null, addMin(NOW, 1440).toISOString(), 20, false], "ผล");
      eq([await csh(d), qurt(await allot(a))], [[24, 0, 4, 6], [10, 0, 4, 0, null]], "ตัวนับ");
      const h = await holdRow(String(v.holdId));
      eq([h.status, h.agentAccountId, h.allotmentId, h.channel, h.capKeyHash], ["ACTIVE", ACC[k], a, "AGENT_PORTAL", String(T("holdCapKeyHash")(`agent:${ACC[k]}`))], "แถว hold");
      ok(String(h.idempotencyKey).startsWith(`ag:${ACC[k]}:${ky}`), `คีย์กันซ้ำ ${h.idempotencyKey}`); await invOk("H-1");
    });
    /** สภาพ §4.4 ค: ส. 14 หลังข้อ 4 = 24/15/0/4 · PTD q10 u6 (ฟิกซ์เจอร์ · I5 ไม่ตรวจ) · allotLeft 4 · public 5 */
    const stateC = async (k: string) => { const d = await mkDep({ sold: 15 }); const a = await fxAllot(d, ACC[k], 10, REL20, 6); eq([await csh(d), qurt(await allot(a)), await pubLeft(d)], [[24, 15, 0, 4], [10, 6, 0, 0, null], 5], "ฟิกซ์เจอร์ stateC (§4.4 ค)"); return { d, a }; }; // ORACLE-EDIT A1.4a2 รอบ 1: ตั้ง used ในแถวเดียว (ไม่ผ่าน 25 > 24)
    await st("H-2", "[service] §4.4 ค ขอเกินโควตา · ขายอิสระ: allotLeft 4 public 5 · ขอ 6 ⇒ qtyAllot 4 + qtyPublic 2 (hold เดียว) ⇒ 24/15/6/0 · โควตา 10/6/4/0 · public 3 · agentLeft 3", async () => {
      const k = await freshAcc(); const { d, a } = await stateC(k); eq([await csh(d), await pubLeft(d)], [[24, 15, 0, 4], 5], "สภาพเริ่ม");
      const v = V(await aHold(d, k, 6, NOW), "ขอ 6"); eq([v.qtyAllot, v.qtyPublic, v.allotmentId, v.agentLeft], [4, 2, a, 3], "แยกที่มา");
      eq([await csh(d), qurt(await allot(a)), await pubLeft(d)], [[24, 15, 6, 0], [10, 6, 4, 0, null], 3], "หลังถือ"); await invOk("H-2");
    });
    await st("H-3", "[service] §4.4 ค ขายอิสระปิด: ขอ 6 ⇒ INSUFFICIENT_ALLOTMENT details.allotLeft 4 (ไม่บอกที่ว่างสาธารณะ) · ไม่เปลี่ยน · ขอ 4 ⇒ ได้จากโควตาล้วน", async () => {
      const k = await freshAcc(); const { d, a } = await stateC(k);
      const r = await aHold(d, k, 6, NOW, { pol: { freeSale: false } }); codeR(r, "INSUFFICIENT_ALLOTMENT", "freeSale ปิด"); eq(R(r.details).allotLeft, 4, "allotLeft"); ok(!("publicLeft" in R(r.details)), `บอกที่ว่างสาธารณะ ${fmt(r.details)}`);
      eq([await csh(d), qurt(await allot(a))], [[24, 15, 0, 4], [10, 6, 0, 0, null]], "ไม่เปลี่ยน");
      eq([V(await aHold(d, k, 4, NOW, { pol: { freeSale: false } }), "ขอ 4").qtyAllot, await csh(d)], [4, [24, 15, 4, 0]], "จากโควตาล้วน"); await invOk("H-3");
    });
    await st("H-4", "[service] ไม่มีโควตา · ขายอิสระ: ถือ 3 ⇒ qtyPublic 3 qtyAllot 0 allotmentId null · §4.4 ค Blue Planet ขอ 6 ขณะ public 5 ⇒ SOLD_OUT details.publicLeft 5 · ไม่เปลี่ยน", async () => {
      const k = await freshAcc(); const d = await mkDep(); const v = V(await aHold(d, k, 3, NOW), "ถือ 3"); eq([v.qtyPublic, v.qtyAllot, v.allotmentId ?? null, v.agentLeft], [3, 0, null, 21], "สาธารณะ");
      const k2 = await freshAcc(); const { d: dc } = await stateC(await freshAcc());
      const r = await aHold(dc, k2, 6, NOW); codeR(r, "SOLD_OUT", "BP ขอ 6"); eq(R(r.details).publicLeft, 5, "publicLeft"); eq(await csh(dc), [24, 15, 0, 4], "ไม่เปลี่ยน"); await invOk("H-4");
    });
    await st("H-5", "[service] ไม่มีโควตา · ขายอิสระปิด ⇒ INSUFFICIENT_ALLOTMENT allotLeft 0 · โควตาของเอเจนซี่อื่นบนรอบเดียวกันไม่ถูกใช้", async () => {
      const k = await freshAcc(), o = await freshAcc(); const d = await mkDep(); const a = await fxAllot(d, ACC[o], 5, REL20);
      const r = await aHold(d, k, 1, NOW, { pol: { freeSale: false } }); codeR(r, "INSUFFICIENT_ALLOTMENT", "ไม่มีโควตา"); eq(R(r.details).allotLeft, 0, "allotLeft");
      eq([await csh(d), qurt(await allot(a))], [[24, 0, 0, 5], [5, 0, 0, 0, null]], "ไม่แตะโควตาคนอื่น");
    });
    await st("H-6", "[service] เลยวันคืนแต่งานยังไม่วิ่ง (releaseAt ≤ now · releasedAt null) ⇒ allotLeft = 0 (MINOR-5): ขายอิสระ ⇒ สาธารณะล้วน (โควตา/reserved ไม่ขยับ) · ปิด ⇒ INSUFFICIENT_ALLOTMENT allotLeft 0 · โควตาที่คืนแล้ว ⇒ เหมือนกัน", async () => {
      const k = await freshAcc(); const d = await mkDep(); const a = await fxAllot(d, ACC[k], 6, REL20); const N = addMin(REL20, 1);
      const v = V(await aHold(d, k, 2, N), "หลังวันคืน"); eq([v.qtyAllot, v.qtyPublic], [0, 2], "สาธารณะล้วน"); eq([await csh(d), qurt(await allot(a))], [[24, 0, 2, 6], [6, 0, 0, 0, null]], "โควตาไม่ขยับ");
      const r = await aHold(d, k, 1, N, { pol: { freeSale: false } }); codeR(r, "INSUFFICIENT_ALLOTMENT", "ปิดขายอิสระ"); eq(R(r.details).allotLeft, 0, "allotLeft");
      JV(await runRelease(N), "งานคืน"); const r2 = await aHold(d, k, 1, addMin(N, 5), { pol: { freeSale: false } }); codeR(r2, "INSUFFICIENT_ALLOTMENT", "คืนแล้ว"); eq(R(r2.details).allotLeft, 0, "allotLeft หลังคืน"); await invOk("H-6");
    });
    await st("H-7", "[service] ปิดรับ: เลยเวลาปิดของช่องทางเอเจนซี่ (19 มี.ค. 18:00) แต่ COUNTER ยังเปิด ⇒ CUTOFF_PASSED · เริ่มแล้ว ⇒ CUTOFF_PASSED · รอบ CLOSED/CANCELLED ⇒ SLOT_CLOSED · ไม่มีอะไรเปลี่ยน", async () => {
      const k = await freshAcc(); const d = await mkDep(); const a = await fxAllot(d, ACC[k], 4, REL20);
      codeR(await aHold(d, k, 1, addMin(AG_CUT, 1)), "CUTOFF_PASSED", "เลยปิดรับช่องทางเอเจนซี่");
      codeR(await aHold(d, k, 1, BKK("2027-03-20", "23:00")), "CUTOFF_PASSED", "เริ่มแล้ว");
      for (const s of ["CLOSED", "CANCELLED"]) { const x = await mkDep({ status: s }); codeR(await aHold(x, k, 1, NOW), "SLOT_CLOSED", s); }
      eq([await csh(d), qurt(await allot(a))], [[24, 0, 0, 4], [4, 0, 0, 0, null]], "ไม่เปลี่ยน");
    });
    await st("H-8", "[service] หยุดขายของรอบ (TripDeparture.stopSell channels [AGENT_PORTAL]) ⇒ ทุกเอเจนซี่บนช่องนั้น SLOT_CLOSED (blockOf ส่ง agentAccountId · §1.6 Q-7) · AGENT_LINK ยังได้", async () => {
      const k = await freshAcc(); const d = await mkDep(); await q(`UPDATE "TripDeparture" SET "stopSell" = $2::jsonb WHERE id = $1`, [d, JSON.stringify({ channels: ["AGENT_PORTAL"], reason: "ปิดพอร์ทัล" })]);
      codeR(await aHold(d, k, 1, NOW), "SLOT_CLOSED", "AGENT_PORTAL"); eq(V(await aHold(d, k, 1, NOW, { ch: "AGENT_LINK" }), "AGENT_LINK").qtyPublic, 1, "AGENT_LINK"); await invOk("H-8");
    });
  });

  // ═══════════════ L เพดานถือพร้อมกัน A17 (I8) ═══════════════
  await group("L", "เพดานถือพร้อมกัน A17 ต่อเอเจนซี่ทั้งร้าน (§1.5 · I8 · §4.4 ฉ)", needTF("agentHoldInTx"), async () => {
    needFx();
    await st("L-1", "[service] §4.4 ฉ: hold ACTIVE ของเอเจนซี่ 18 ที่นั่ง (2 หน่วย · AGENT_HOLD + AGENT_REQUEST · capKeyHash สุ่ม) + hold หมดเวลาแต่ยังไม่กวาด 5 + ของเอเจนซี่อื่น 7 · ขอ 3 ⇒ HOLD_LIMIT {AGENT_SEATS_CAP, count 18, limit 20} · ขอ 2 ⇒ ได้", async () => {
      const k = await freshAcc(), o = await freshAcc(); const d1 = await mkDep({ k: "ST" }), d2 = await mkDep({ k: "U2" }), d3 = await mkDep({ k: "ST" });
      await fxHold(d1, ACC[k], { qp: 10, expiresAt: addMin(NOW, 60) }); const hr = await fxHold(d2, ACC[k], { qp: 5, purpose: "AGENT_REQUEST", expiresAt: addMin(NOW, 60) }); await fxRequest(hr); await fxHold(d1, ACC[k], { qp: 3, expiresAt: addMin(NOW, 1) });
      await fxHold(d1, ACC[k], { qp: 5, expiresAt: addMin(NOW, -1) }); await fxHold(d1, ACC[o], { qp: 7, expiresAt: addMin(NOW, 60) });
      const r = await aHold(d3, k, 3, NOW, { pol: { maxSeats: 20 } }); codeR(r, "HOLD_LIMIT", "ขอ 3", "AGENT_SEATS_CAP"); eq([R(r.details).count, R(r.details).limit], [18, 20], "count · limit");
      eq(V(await aHold(d3, k, 2, NOW, { pol: { maxSeats: 20 } }), "ขอ 2").qtyPublic, 2, "ได้ 2"); eq(await agentSeats(tA, ACC[k], NOW), 20, "รวม 20"); await invOk("L-1");
    });
    await st("L-2", "[service] เพดานใช้กับ \"ต้องขอก่อน\" ด้วย (AGENT_REQUEST นับ) · ถึงเพดานแล้ว ขอแบบ requestFirst ⇒ HOLD_LIMIT ไม่มีคำขอเกิด", async () => {
      const k = await freshAcc(); const d = await mkDep({ k: "ST" }); await fxHold(d, ACC[k], { qp: 4, expiresAt: addMin(NOW, 60) });
      const r = await aHold(d, k, 1, NOW, { pol: { maxSeats: 4, requestFirst: true } }); codeR(r, "HOLD_LIMIT", "requestFirst ที่เพดาน", "AGENT_SEATS_CAP");
      eq((await q(`SELECT 1 FROM "AgentRequest" WHERE "agentAccountId" = $1`, [ACC[k]])).length, 0, "ไม่มีคำขอ");
    });
    await st("L-3", "[service] ร้านลด A17 เป็น 10 ขณะถือ 20 ⇒ hold เดิมไม่ถูกปล่อย · ขอใหม่ HOLD_LIMIT count 20 limit 10 · ปล่อยจนเหลือ 9 ⇒ ขอ 1 ได้", async () => {
      const k = await freshAcc(); const d = await mkDep({ k: "ST" }); const hs: string[] = [];
      for (let i = 0; i < 4; i++) hs.push(String(V(await aHold(d, k, 5, NOW, { pol: { maxSeats: 20 } }), `ถือ ${i}`).holdId));
      const r = await aHold(d, k, 1, NOW, { pol: { maxSeats: 10 } }); codeR(r, "HOLD_LIMIT", "ลดเพดาน", "AGENT_SEATS_CAP"); eq([R(r.details).count, R(r.details).limit], [20, 10], "count · limit");
      eq((await q(`SELECT 1 FROM "TripHold" WHERE "agentAccountId" = $1 AND status = 'ACTIVE'`, [ACC[k]])).length, 4, "hold เดิมคงอยู่");
      for (const h of hs.slice(0, 3)) V(await aRel(h, k, NOW), "ปล่อย"); codeR(await aHold(d, k, 6, NOW, { pol: { maxSeats: 10 } }), "HOLD_LIMIT", "5 + 6 > 10");
      V(await aHold(d, k, 5, NOW, { pol: { maxSeats: 10 } }), "5 + 5 ≤ 10"); await invOk("L-3");
    });
    await st("L-4", "[service] hold ของเอเจนซี่ไม่กินเพดานลูกค้า (X10 นับ capKey สาธารณะ): เอเจนซี่ถึงเพดาน · ลูกค้าเว็บยังถือได้ · hold เอเจนซี่ที่หมดเวลา (ยังไม่กวาด) ไม่นับ ⇒ ขอใหม่ได้ทันที (MINOR-8)", async () => {
      const k = await freshAcc(); const d = await mkDep({ k: "ST" }); V(await aHold(d, k, 3, NOW, { pol: { maxSeats: 3, holdMinutes: 30 } }), "ถือเต็มเพดาน");
      V(await call(T("placeHold"), PUB(NOW), { departureId: d, qty: 2, idempotencyKey: key(), capKey: `basket:${hex(16)}` }), "ลูกค้าเว็บถือ");
      codeR(await aHold(d, k, 1, addMin(NOW, 29), { pol: { maxSeats: 3 } }), "HOLD_LIMIT", "ยังไม่หมด");
      V(await aHold(d, k, 3, addMin(NOW, 30), { pol: { maxSeats: 3 } }), "หมดเวลาแล้ว (ยังไม่กวาด) ⇒ ขอใหม่ได้"); await invOk("L-4");
    });
  });

  // ═══════════════ I กันซ้ำ ═══════════════
  await group("I", "กันซ้ำ ag:<agent>:<key> · requestHash {departureId, qty} · ตรวจก่อนนโยบาย (§1.5 · §4.3)", needTF("agentHoldInTx"), async () => {
    needFx();
    await st("I-1", "[service] คีย์เดิม + คำขอเดิม ⇒ duplicated true · holdId/ผลเดิม · ตัวนับไม่เปลี่ยน · requestFirst ซ้ำ ⇒ requestId เดิม และมีคำขอแถวเดียว", async () => {
      const k = await freshAcc(); const d = await mkDep(); const ky = key();
      const v1 = V(await aHold(d, k, 2, NOW, { key: ky }), "ครั้งแรก"); const v2 = V(await aHold(d, k, 2, NOW, { key: ky }), "ซ้ำ");
      eq([v2.duplicated, v2.holdId, v2.qtyPublic, await csh(d)], [true, v1.holdId, 2, [24, 0, 2, 0]], "ซ้ำ");
      const d2 = await mkDep({ k: "DEEP" }); const k2 = key(); const r1 = V(await aHold(d2, k, 1, NOW, { key: k2, pol: { requestFirst: true } }), "ขอ"); const r2 = V(await aHold(d2, k, 1, NOW, { key: k2, pol: { requestFirst: true } }), "ขอซ้ำ");
      eq([r2.duplicated, r2.requestId, (await reqsOfHold(String(r1.holdId))).length, await csh(d2)], [true, r1.requestId, 1, [12, 0, 1, 0]], "คำขอซ้ำ"); await invOk("I-1");
    });
    await st("I-2", "[service] คีย์เดิม แต่ qty/รอบต่าง ⇒ IDEMPOTENCY_CONFLICT · ไม่เปลี่ยน", async () => {
      const k = await freshAcc(); const d = await mkDep(), d2 = await mkDep(); const ky = key(); V(await aHold(d, k, 2, NOW, { key: ky }), "ครั้งแรก");
      codeR(await aHold(d, k, 3, NOW, { key: ky }), "IDEMPOTENCY_CONFLICT", "qty ต่าง"); codeR(await aHold(d2, k, 2, NOW, { key: ky }), "IDEMPOTENCY_CONFLICT", "รอบต่าง");
      eq([await csh(d), await csh(d2)], [[24, 0, 2, 0], [24, 0, 0, 0]], "ไม่เปลี่ยน");
    });
    await st("I-3", "[service] ตรวจคีย์ก่อนนโยบาย: ซ้ำหลังที่นั่งเต็ม ⇒ duplicated (ไม่ใช่ SOLD_OUT) · ซ้ำหลังถึงเพดาน A17 ⇒ duplicated (ไม่ใช่ HOLD_LIMIT) · ซ้ำหลังเลยปิดรับ ⇒ duplicated", async () => {
      const k = await freshAcc(); const d = await mkDep({ capacity: 4 }); const ky = key(); const v = V(await aHold(d, k, 4, NOW, { key: ky, pol: { maxSeats: 4 } }), "เต็ม");
      for (const [what, now] of [["เต็ม+เพดาน", NOW], ["เลยปิดรับ", addMin(AG_CUT, 5)]] as const) { const r = V(await aHold(d, k, 4, now, { key: ky, pol: { maxSeats: 4 } }), what); eq([r.duplicated, r.holdId], [true, v.holdId], what); }
    });
    await st("I-4", "[service] คีย์เดียวกันคนละเอเจนซี่ ⇒ แยกกัน (namespace ag:<agent>) · ทั้งสองได้ hold ของตัวเอง", async () => {
      const k1 = await freshAcc(), k2 = await freshAcc(); const d = await mkDep(); const ky = key();
      const a = V(await aHold(d, k1, 1, NOW, { key: ky }), "k1"), b = V(await aHold(d, k2, 1, NOW, { key: ky }), "k2"); ok(a.holdId !== b.holdId && b.duplicated === false, "ไม่แยก"); eq(await csh(d), [24, 0, 2, 0], "สอง hold");
    });
    await st("I-5", "[service] requestHash ไม่รวม purpose (MINOR-14): ครั้งแรก requestFirst ปิด (AGENT_HOLD) · ซ้ำขณะ requestFirst เปิด ⇒ duplicated · purpose AGENT_HOLD เดิม · ไม่มีคำขอเกิด", async () => {
      const k = await freshAcc(); const d = await mkDep(); const ky = key(); const v = V(await aHold(d, k, 1, NOW, { key: ky }), "ครั้งแรก");
      const r = V(await aHold(d, k, 1, NOW, { key: ky, pol: { requestFirst: true } }), "ซ้ำ"); eq([r.duplicated, r.purpose, (await reqsOfHold(String(v.holdId))).length], [true, "AGENT_HOLD", 0], "ซ้ำ");
    });
    await st("I-6", "[service] มติ §15 คีย์ซ้ำ: hold เดิมยัง ACTIVE ⇒ ผลเดิม duplicated true แม้บัญชีถูกระงับ และมีหยุดขายภายหลัง (ไม่สร้างอะไรใหม่) · hold เดิมไม่ ACTIVE แล้ว (ร้านปล่อย) + บัญชีระงับ ⇒ AGENT_SUSPENDED (ผ่านด่านปกติ)", async () => {
      const k = await freshAcc(); const d = await mkDep(); const ky = key(); const v = V(await aHold(d, k, 2, NOW, { key: ky }), "ครั้งแรก");
      await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED', "suspendedAt" = now() WHERE id = $1`, [ACC[k]]);
      const s1 = V(await aHold(d, k, 2, NOW, { key: ky }), "ซ้ำหลังระงับ"); eq([s1.duplicated, s1.holdId], [true, v.holdId], "ซ้ำหลังระงับ");
      const ss = await call(AG("createAgentStopSell"), SC(), { agentAccountId: ACC[k], slotId: d, reason: "ทดสอบคีย์ซ้ำ" }, { now: NOW }); ok(ss.ok === true, `หยุดขาย: ${fmt(ss)}`);
      const s2 = V(await aHold(d, k, 2, addMin(NOW, 1), { key: ky }), "ซ้ำหลังระงับ+หยุดขาย"); eq([s2.duplicated, s2.holdId], [true, v.holdId], "ซ้ำหลังหยุดขาย");
      eq([await csh(d), (await q(`SELECT 1 FROM "TripHold" WHERE "departureId" = $1`, [d])).length], [[24, 0, 2, 0], 1], "ไม่สร้างอะไรใหม่");
      V(await call(T("releaseHold"), C({ now: addMin(NOW, 2) }), { holdId: String(v.holdId), reason: "ร้านปล่อย" }), "ร้านปล่อย");
      codeR(await aHold(d, k, 2, addMin(NOW, 3), { key: ky }), "AGENT_SUSPENDED", "hold เดิมไม่ ACTIVE + ระงับ"); eq(await csh(d), [24, 0, 0, 0], "ไม่เปลี่ยน");
      await call(AG("liftAgentStopSell"), SC(), { id: String(ss.id) }, { now: addMin(NOW, 4) }); await invOk("I-6");
    });
  });

  // ═══════════════ Q ต้องขอก่อน ═══════════════
  await group("Q", "\"ต้องขอก่อน\" — สร้าง · อนุมัติ · ปฏิเสธ · ถอน · หมดเวลา · reconcile (§1.4 · I9 I12 · Q-3)", needTF("agentHoldInTx", "decideAgentRequestInTx", "agentReleaseInTx"), async () => {
    needFx();
    const mkReq = async (k: string, o: { dk?: string; qty?: number; now?: Date; pol?: Rec; d?: string } = {}) => { const d = o.d ?? await mkDep({ k: o.dk ?? "DEEP", sold: 2 }); const v = V(await aHold(d, k, o.qty ?? 2, o.now ?? NOW, { pol: { requestFirst: true, ...(o.pol ?? {}) } }), "ขอ"); return { d, h: String(v.holdId), r: String(v.requestId), v }; };
    await st("Q-1", "[service] §4.4 จ สร้าง (ดำน้ำลึก c12 s2 · ไม่มีโควตา · ขายอิสระ): hold AGENT_REQUEST qp 2 หมด +2 ชม. (A19) · s2 h2 public 8 · คำขอ {BOOKING · holdId · agentAccountId · requestedByAgentUserId · TRIP · productId · slotId · qty 2 · PENDING · expiresAt NULL · idempotencyKey = คีย์ของ hold · payload {}} ในธุรกรรมเดียว", async () => {
      const k = await freshAcc(); const { d, h, r, v } = await mkReq(k);
      eq([v.purpose, v.qtyPublic, iso(v.expiresAt), await csh(d), await pubLeft(d)], ["AGENT_REQUEST", 2, addMin(NOW, 120).toISOString(), [12, 2, 2, 0], 8], "hold");
      const rq = await reqRow(r); const hr = await holdRow(h);
      eq([rq.kind, rq.holdId, rq.agentAccountId, rq.requestedByAgentUserId, rq.productKind, rq.productId, rq.slotId, rq.qty, rq.status, rq.expiresAt, rq.idempotencyKey, rq.payload], ["BOOKING", h, ACC[k], AGU[k].userId, "TRIP", PRD.DEEP.id, d, 2, "PENDING", null, hr.idempotencyKey, {}], "คำขอ");
      eq(hr.purpose, "AGENT_REQUEST", "purpose"); await invOk("Q-1");
    });
    await st("Q-2", "[service] อนุมัติ +1 ชม. (holdMinutes 1440 · note) ⇒ {settled APPROVED, replayed false, ไม่มี fail} · hold AGENT_HOLD หมด อนุมัติ+24 ชม. · ตัวนับไม่เปลี่ยน · คำขอ APPROVED decidedById = พนักงาน · decidedAt · decisionNote (I12)", async () => {
      const k = await freshAcc(); const { d, h, r } = await mkReq(k); const A = addMin(NOW, 60);
      const v = DV(await decide(r, "APPROVE", A, { note: "ได้ครับ" }), "อนุมัติ"); eq([v.settled, v.replayed, v.fail ?? null], ["APPROVED", false, null], "ผล");
      const hr = await holdRow(h), rq = await reqRow(r);
      eq([hr.status, hr.purpose, iso(hr.expiresAt), await csh(d)], ["ACTIVE", "AGENT_HOLD", addMin(A, 1440).toISOString(), [12, 2, 2, 0]], "hold");
      eq([rq.status, rq.decidedById, iso(rq.decidedAt), rq.decisionNote], ["APPROVED", USR.oa, A.toISOString(), "ได้ครับ"], "คำขอ"); await invOk("Q-2");
    });
    await st("Q-3", "[service] ปฏิเสธ ⇒ {settled REJECTED} · hold RELEASED releasedReason AGENT_REQUEST_REJECTED · h0 public 10 · คำขอ REJECTED (ฟังก์ชันเดียว · ธุรกรรมเดียว)", async () => {
      const k = await freshAcc(); const { d, h, r } = await mkReq(k);
      eq(DV(await decide(r, "REJECT", addMin(NOW, 10), { note: "เต็ม" }), "ปฏิเสธ").settled, "REJECTED", "ผล");
      eq([(await holdRow(h)).status, (await holdRow(h)).releasedReason, (await reqRow(r)).status, await csh(d), await pubLeft(d)], ["RELEASED", "AGENT_REQUEST_REJECTED", "REJECTED", [12, 2, 0, 0], 10], "หลังปฏิเสธ"); await invOk("Q-3");
    });
    await st("Q-4", "[service] กันซ้ำการตัดสิน (§4.3): อนุมัติซ้ำ ⇒ replayed true settled APPROVED · ปฏิเสธหลังอนุมัติ ⇒ fail REQUEST_NOT_PENDING (ไม่ throw · ไม่เปลี่ยน) · ปฏิเสธซ้ำ ⇒ replayed", async () => {
      const k = await freshAcc(); const x = await mkReq(k); const A = addMin(NOW, 60);
      DV(await decide(x.r, "APPROVE", A), "อนุมัติ"); const s1 = [await holdRow(x.h), await csh(x.d)];
      eq([DV(await decide(x.r, "APPROVE", addMin(A, 5)), "ซ้ำ").replayed, DV(await decide(x.r, "APPROVE", addMin(A, 5)), "ซ้ำ").settled], [true, "APPROVED"], "อนุมัติซ้ำ");
      const c = DV(await decide(x.r, "REJECT", addMin(A, 6)), "ปฏิเสธหลังอนุมัติ"); eq([c.fail, c.settled], ["REQUEST_NOT_PENDING", "APPROVED"], "ผลต่าง");
      eq([await holdRow(x.h), await csh(x.d)], s1, "ไม่เปลี่ยน (expiresAt ไม่ขยับ)");
      const y = await mkReq(k); DV(await decide(y.r, "REJECT", A), "ปฏิเสธ"); eq(DV(await decide(y.r, "REJECT", addMin(A, 1)), "ปฏิเสธซ้ำ").replayed, true, "ปฏิเสธซ้ำ"); await invOk("Q-4");
    });
    await st("Q-5", "[service] หมดเวลา: ตัวกวาด ณ expiresAt ⇒ hold EXPIRED + คำขอ EXPIRED (ธุรกรรมเดียว) · public 10 · อนุมัติภายหลัง ⇒ fail REQUEST_NOT_PENDING settled EXPIRED", async () => {
      const k = await freshAcc(); const { d, h, r } = await mkReq(k);
      JV(await sweep(addMin(NOW, 120)), "กวาด"); eq([(await holdRow(h)).status, (await reqRow(r)).status, await pubLeft(d)], ["EXPIRED", "EXPIRED", 10], "หมดเวลา");
      const v = DV(await decide(r, "APPROVE", addMin(NOW, 121)), "อนุมัติหลังหมด"); eq([v.fail, v.settled], ["REQUEST_NOT_PENDING", "EXPIRED"], "ผล"); await invOk("Q-5");
    });
    await st("Q-6", "[service] hold หายใต้คำขอ PENDING (ฟิกซ์เจอร์ I9 พัง): อนุมัติ ⇒ ไม่ throw · {settled EXPIRED, fail HOLD_GONE} และคำขอ EXPIRED ถูก commit · hold RELEASED ⇒ {settled CANCELLED, fail HOLD_GONE} · hold ACTIVE แต่เลยเวลา (ยังไม่กวาด) ⇒ ไม่อนุมัติ (มี fail · hold ไม่เป็น AGENT_HOLD)", async () => {
      const k = await freshAcc();
      const x = await mkReq(k); await fxBreakHold(x.h, "EXPIRED"); const v = DV(await decide(x.r, "APPROVE", addMin(NOW, 10)), "EXPIRED"); eq([v.settled, v.fail, (await reqRow(x.r)).status], ["EXPIRED", "HOLD_GONE", "EXPIRED"], "EXPIRED");
      const y = await mkReq(k); await fxBreakHold(y.h, "RELEASED"); const w = DV(await decide(y.r, "APPROVE", addMin(NOW, 10)), "RELEASED"); eq([w.settled, w.fail, (await reqRow(y.r)).status], ["CANCELLED", "HOLD_GONE", "CANCELLED"], "RELEASED");
      // ORACLE-EDIT A1.4a2 รอบ 1 (มติ §15 · ข้อเบี่ยง 2 §16): hold ACTIVE ที่เลยเวลา (ยังไม่กวาด) ⇒ fail HOLD_GONE · คำขอ EXPIRED · hold ถูกกวาดใน tx เดียวกัน (EXPIRED · ตัวนับคืน) · I9b ถูกทันที (ไม่ต้องรอตัวกวาด)
      const z = await mkReq(k); const u = DV(await decide(z.r, "APPROVE", addMin(NOW, 125)), "เลยเวลา");
      eq([u.settled, u.fail, u.replayed, (await reqRow(z.r)).status, (await holdRow(z.h)).status, (await holdRow(z.h)).purpose, await csh(z.d)], ["EXPIRED", "HOLD_GONE", false, "EXPIRED", "EXPIRED", "AGENT_REQUEST", [12, 2, 0, 0]], "อนุมัติ hold ที่เลยเวลา");
      eq((await outbox(EV_EXPIRED, "requestId", z.r)).length, 1, "event expired ของคำขอ"); await invOk("Q-6 (ก่อนกวาด · I9b)");
      JV(await sweep(addMin(NOW, 130)), "กวาดท้าย"); await invOk("Q-6");
    });
    await st("Q-7", "[service] บัญชีถูกระงับหลังขอ ⇒ อนุมัติ fail AGENT_SUSPENDED · คำขอคง PENDING · hold คง ACTIVE AGENT_REQUEST (OQ103) · ปฏิเสธยังทำได้ ⇒ REJECTED", async () => {
      const k = await freshAcc(); const x = await mkReq(k); await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED' WHERE id = $1`, [ACC[k]]);
      const v = DV(await decide(x.r, "APPROVE", addMin(NOW, 10)), "อนุมัติ"); eq([v.fail, v.settled, (await reqRow(x.r)).status, (await holdRow(x.h)).status, (await holdRow(x.h)).purpose], ["AGENT_SUSPENDED", "PENDING", "PENDING", "ACTIVE", "AGENT_REQUEST"], "ระงับ");
      eq(DV(await decide(x.r, "REJECT", addMin(NOW, 11)), "ปฏิเสธ").settled, "REJECTED", "ปฏิเสธได้"); await invOk("Q-7");
    });
    await st("Q-8", "[service] รอบปิด/เลยปิดรับของช่องทางของ hold/เริ่มแล้ว ⇒ อนุมัติ fail DEPARTURE_CLOSED คำขอคง PENDING · ปฏิเสธยังทำได้", async () => {
      const k = await freshAcc(); const N0 = addMin(AG_CUT, -60); const x = await mkReq(k, { now: N0 }); await q(`UPDATE "TripDeparture" SET status = 'CLOSED' WHERE id = $1`, [x.d]);
      eq([DV(await decide(x.r, "APPROVE", addMin(N0, 10)), "ปิด").fail, (await reqRow(x.r)).status], ["DEPARTURE_CLOSED", "PENDING"], "รอบปิด"); await q(`UPDATE "TripDeparture" SET status = 'OPEN' WHERE id = $1`, [x.d]);
      eq(DV(await decide(x.r, "APPROVE", addMin(AG_CUT, 1)), "เลยปิดรับ").fail, "DEPARTURE_CLOSED", "เลยปิดรับของช่องทาง AGENT_PORTAL");
      eq(DV(await decide(x.r, "REJECT", addMin(AG_CUT, 2)), "ปฏิเสธ").settled, "REJECTED", "ปฏิเสธได้"); await invOk("Q-8");
    });
    await st("Q-9", "[service] เอเจนซี่ถอน (agentReleaseInTx บน hold ของคำขอ) ⇒ hold RELEASED · คำขอ CANCELLED · ผลมี requestId · ตัวนับคืน", async () => {
      const k = await freshAcc(); const x = await mkReq(k); const v = V(await aRel(x.h, k, addMin(NOW, 5)), "ถอน");
      eq([v.status, v.requestId, (await holdRow(x.h)).status, (await reqRow(x.r)).status, await csh(x.d)], ["RELEASED", x.r, "RELEASED", "CANCELLED", [12, 2, 0, 0]], "ถอน"); await invOk("Q-9");
    });
    await st("Q-10", "[service] พนักงานปล่อย hold ของคำขอ (releaseHold เดิม) ⇒ คำขอ CANCELLED ในธุรกรรมเดียว (hold จริงจากทางเอเจนซี่)", async () => {
      const k = await freshAcc(); const x = await mkReq(k); V(await call(T("releaseHold"), C({ now: addMin(NOW, 5) }), { holdId: x.h, reason: "ร้านปล่อย" }), "ปล่อย");
      eq([(await reqRow(x.r)).status, await pubLeft(x.d)], ["CANCELLED", 10], "หลังปล่อย"); await invOk("Q-10");
    });
    await st("Q-11", "[db] คำขอหนึ่งใบต่อ hold: ขอซ้ำ (คีย์เดิม) ไม่เกิดแถวที่สอง · แทรกคำขอที่สองของ hold เดียวด้วย SQL ⇒ 23505", async () => {
      const k = await freshAcc(); const x = await mkReq(k); eq((await reqsOfHold(x.h)).length, 1, "แถวเดียว");
      let code = ""; try { await insertRow("AgentRequest", { id: rid("rq"), tenantId: tA, agentAccountId: ACC[k], kind: "BOOKING", payload: "{}", holdId: x.h, productKind: "TRIP", qty: 2, status: "CANCELLED", idempotencyKey: key(), updatedAt: new Date() }); } catch (e) { code = String((e as { code?: string }).code); }
      eq(code, "23505", "unique holdId");
    });
    await st("Q-12", "[service] ตัวสำรอง runRequestsReconcile: คำขอ PENDING ที่ hold EXPIRED ⇒ EXPIRED · hold RELEASED ⇒ CANCELLED · คำขอปกติ (hold ACTIVE) ไม่แตะ · รอบสองไม่มีงาน · ไม่ throw", async () => {
      const k = await freshAcc(); const x = await mkReq(k), y = await mkReq(k), z = await mkReq(k); await fxBreakHold(x.h, "EXPIRED"); await fxBreakHold(y.h, "RELEASED");
      JV(await reconcile(addMin(NOW, 10)), "reconcile"); eq([(await reqRow(x.r)).status, (await reqRow(y.r)).status, (await reqRow(z.r)).status, (await holdRow(z.h)).status], ["EXPIRED", "CANCELLED", "PENDING", "ACTIVE"], "หลัง reconcile");
      const before = await q(`SELECT id, status, "updatedAt" FROM "AgentRequest" WHERE "agentAccountId" = $1 ORDER BY id`, [ACC[k]]); JV(await reconcile(addMin(NOW, 15)), "รอบสอง");
      eq(await q(`SELECT id, status, "updatedAt" FROM "AgentRequest" WHERE "agentAccountId" = $1 ORDER BY id`, [ACC[k]]), before, "รอบสองไม่เปลี่ยน"); await invOk("Q-12");
    });
    await st("Q-13", "[service] ขอจากโควตา (requestFirst + โควตา): hold AGENT_REQUEST qtyAllot จากโควตา · ปฏิเสธก่อนวันคืน ⇒ ที่นั่งกลับ reserved (โควตา held 0) · อนุมัติแล้วคำขอ qty = qtyPublic + qtyAllot (I12)", async () => {
      const k = await freshAcc(); const d = await mkDep(); const a = await fxAllot(d, ACC[k], 5, REL20);
      const x = await mkReq(k, { d, qty: 3 }); eq([x.v.qtyAllot, x.v.qtyPublic, await csh(d), qurt(await allot(a))], [3, 0, [24, 0, 3, 2], [5, 0, 3, 0, null]], "ขอจากโควตา");
      DV(await decide(x.r, "REJECT", addMin(NOW, 5)), "ปฏิเสธ"); eq([await csh(d), qurt(await allot(a))], [[24, 0, 0, 5], [5, 0, 0, 0, null]], "กลับ reserved");
      const y = await mkReq(k, { d, qty: 6 }); eq([y.v.qtyAllot, y.v.qtyPublic], [5, 1], "ผสม"); DV(await decide(y.r, "APPROVE", addMin(NOW, 5)), "อนุมัติ"); eq((await reqRow(y.r)).qty, 6, "qty"); await invOk("Q-13");
    });
  });

  // ═══════════════ X หยุดขาย ═══════════════
  await group("X", "หยุดขายมีผล (AgentStopSell §1.6: เอเจนซี่/สินค้า/รอบ/ช่องทาง/ช่วงเวลา)", both(needTF("agentHoldInTx"), needAG("createAgentStopSell", "liftAgentStopSell")), async () => {
    needFx();
    const ss = async (o: Rec, now = NOW) => { const r = await call(AG("createAgentStopSell"), SC(), { reason: "ทดสอบหยุดขาย", ...o }, { now }); ok(r.ok === true, `createAgentStopSell: ${fmt(r)}`); return String(r.id); };
    const lift = async (id: string, now = NOW) => { const r = await call(AG("liftAgentStopSell"), SC(), { id }, { now }); ok(r.ok === true, `lift: ${fmt(r)}`); };
    await st("X-1", "[service] หยุดขายเอเจนซี่รายตัว × รอบ ⇒ เอเจนซี่นั้น SLOT_CLOSED reason AGENT_STOP_SELL · เอเจนซี่อื่นรอบเดียวกันได้ · รอบอื่นได้ · โควตาไม่ถูกคืน", async () => {
      const k = await freshAcc(), o = await freshAcc(); const d = await mkDep(), d2 = await mkDep(); const a = await fxAllot(d, ACC[k], 4, REL20); await ss({ agentAccountId: ACC[k], slotId: d });
      codeR(await aHold(d, k, 1, NOW), "SLOT_CLOSED", "หยุดขาย", "AGENT_STOP_SELL"); V(await aHold(d, o, 1, NOW), "เอเจนซี่อื่น"); V(await aHold(d2, k, 1, NOW), "รอบอื่น");
      eq(qurt(await allot(a)), [4, 0, 0, 0, null], "โควตาไม่ถูกคืน"); await invOk("X-1");
    });
    await st("X-2", "[service] หยุดขายทั้งสินค้า (ทุกรอบ) ของเอเจนซี่ ⇒ ทุกรอบของสินค้านั้นปิด (ถือและ \"ขอ\") · สินค้าอื่นได้", async () => {
      const k = await freshAcc(); const d1 = await mkDep({ k: "SS" }), d2 = await mkDep({ k: "SS", date: "2027-03-25" }), d3 = await mkDep(); const id = await ss({ agentAccountId: ACC[k], productId: PRD.SS.id });
      try {
        codeR(await aHold(d1, k, 1, NOW), "SLOT_CLOSED", "รอบ 1", "AGENT_STOP_SELL"); codeR(await aHold(d2, k, 1, NOW, { pol: { requestFirst: true } }), "SLOT_CLOSED", "ขอ รอบ 2", "AGENT_STOP_SELL");
        V(await aHold(d3, k, 1, NOW), "สินค้าอื่น"); eq((await q(`SELECT 1 FROM "AgentRequest" WHERE "agentAccountId" = $1`, [ACC[k]])).length, 0, "ไม่มีคำขอ");
      } finally { await lift(id); }
      await invOk("X-2");
    });
    await st("X-3", "[service] หยุดขายทุกเอเจนซี่ (agentAccountId null) บนรอบ ⇒ ทุกเอเจนซี่ปิด · ลูกค้าเว็บ/หน้าร้านไม่กระทบ", async () => {
      const k = await freshAcc(), o = await freshAcc(); const d = await mkDep(); await ss({ agentAccountId: null, slotId: d });
      codeR(await aHold(d, k, 1, NOW), "SLOT_CLOSED", "k", "AGENT_STOP_SELL"); codeR(await aHold(d, o, 1, NOW), "SLOT_CLOSED", "o", "AGENT_STOP_SELL");
      V(await call(T("placeHold"), PUB(NOW), { departureId: d, qty: 1, idempotencyKey: key(), capKey: `basket:${hex(16)}` }), "ลูกค้าเว็บ"); await invOk("X-3");
    });
    await st("X-4", "[service] หยุดขายระบุช่องทาง AGENT_LINK ⇒ AGENT_LINK ปิด · AGENT_PORTAL/AGENT_API ได้", async () => {
      const k = await freshAcc(); const d = await mkDep(); await ss({ agentAccountId: ACC[k], slotId: d, channel: "AGENT_LINK" });
      codeR(await aHold(d, k, 1, NOW, { ch: "AGENT_LINK" }), "SLOT_CLOSED", "AGENT_LINK", "AGENT_STOP_SELL"); V(await aHold(d, k, 1, NOW, { ch: "AGENT_PORTAL" }), "PORTAL"); V(await aHold(d, k, 1, NOW, { ch: "AGENT_API" }), "API"); await invOk("X-4");
    });
    await st("X-5", "[service] ช่วงเวลา: from อนาคต ⇒ ยังไม่มีผล · ภายในช่วง ⇒ ปิด · เลย to ⇒ ไม่มีผล · ยก (liftedAt) แล้ว ⇒ ไม่มีผล", async () => {
      const k = await freshAcc(); const d = await mkDep(); const id = await ss({ agentAccountId: ACC[k], slotId: d, from: addMin(NOW, 60).toISOString(), to: addMin(NOW, 120).toISOString() });
      V(await aHold(d, k, 1, NOW), "ก่อน from"); codeR(await aHold(d, k, 1, addMin(NOW, 61)), "SLOT_CLOSED", "ในช่วง", "AGENT_STOP_SELL"); V(await aHold(d, k, 1, addMin(NOW, 121)), "เลย to");
      const d2 = await mkDep(); const id2 = await ss({ agentAccountId: ACC[k], slotId: d2 }); codeR(await aHold(d2, k, 1, NOW), "SLOT_CLOSED", "ก่อนยก", "AGENT_STOP_SELL"); await lift(id2, addMin(NOW, 1)); V(await aHold(d2, k, 1, addMin(NOW, 2)), "หลังยก"); void id; await invOk("X-5");
    });
    await st("X-6", "[service] หยุดขายไม่ปล่อย hold เดิมและไม่คืนโควตา (§1.6): hold ACTIVE คงอยู่ · โควตาเท่าเดิม · agentSlotsOf saleBlock ไม่ว่าง", async () => {
      const k = await freshAcc(); const d = await mkDep(); const a = await fxAllot(d, ACC[k], 5, REL20); const v = V(await aHold(d, k, 2, NOW), "ถือก่อน");
      await ss({ agentAccountId: ACC[k], slotId: d }); eq([(await holdRow(String(v.holdId))).status, qurt(await allot(a)), await csh(d)], ["ACTIVE", [5, 0, 2, 0, null], [24, 0, 2, 3]], "คงเดิม");
      if (tf("agentSlotsOf")) ok((await slotOf(k, "RACHA", d, NOW)).saleBlock, "agentSlotsOf saleBlock ว่าง"); await invOk("X-6");
    });
  });

  // ═══════════════ V ใครเห็นเท่าไร ═══════════════
  await group("V", "agentSlotsOf — ตัวเลขของเอเจนซี่เทียบสาธารณะ (§1.8 · R2)", needTF("agentSlotsOf"), async () => {
    needFx();
    await st("V-1", "[service] แถวต่อรอบ {slotId, localDate, startsAt, publicLeft, allotLeft, releaseAt, saleBlock}: รอบที่มีโควตา (PTD 10 · BP 5 · ขาย 2) ⇒ PTD publicLeft 7 allotLeft 10 releaseAt ISO · รอบไม่มีโควตา ⇒ publicLeft 24 allotLeft 0 releaseAt null · saleBlock null", async () => {
      const k = await freshAcc(), o = await freshAcc(); const d1 = await mkDep({ k: "VIS", sold: 2 }), d2 = await mkDep({ k: "VIS", date: "2027-03-21" }); await fxAllot(d1, ACC[k], 10, REL20); await fxAllot(d1, ACC[o], 5, REL20);
      const rows = await slots(k, "VIS", NOW); const r1 = rows.find((x) => x.slotId === d1) ?? {}, r2 = rows.find((x) => x.slotId === d2) ?? {};
      keysHave(r1, ["slotId", "localDate", "startsAt", "publicLeft", "allotLeft", "releaseAt", "saleBlock"], "แถว");
      eq([r1.localDate, r1.publicLeft, r1.allotLeft, r1.releaseAt, r1.saleBlock ?? null], ["2027-03-20", 7, 10, REL20.toISOString(), null], "รอบมีโควตา");
      eq([r2.publicLeft, r2.allotLeft, r2.releaseAt ?? null], [24, 0, null], "รอบไม่มีโควตา");
    });
    await st("V-2", "[service] ไม่เห็นตัวเลขของเอเจนซี่อื่น: ผลของ PTD ไม่มี id/จำนวนโควตาของ BP · ผลของ BP เห็นโควตาตัวเอง 5", async () => {
      const k = await freshAcc(), o = await freshAcc(); const d = await mkDep({ k: "VIS", date: "2027-03-22" }); await fxAllot(d, ACC[k], 10, REL20); await fxAllot(d, ACC[o], 5, REL20);
      const rk = await slots(k, "VIS", NOW), ro = await slots(o, "VIS", NOW);
      ok(!JSON.stringify(rk).includes(ACC[o]), "ผลของ k มี id ของ o"); eq([(rk.find((x) => x.slotId === d) ?? {}).allotLeft, (ro.find((x) => x.slotId === d) ?? {}).allotLeft], [10, 5], "เห็นของตัวเอง");
      noPii(rk, "agentSlotsOf");
    });
    await st("V-3", "[service] เลยวันคืน (งานยังไม่วิ่ง) ⇒ allotLeft 0 · เลยปิดรับของช่องทาง ⇒ saleBlock ไม่ว่าง · รอบ CANCELLED ⇒ saleBlock ไม่ว่าง หรือไม่อยู่ในผล", async () => {
      const k = await freshAcc(); const d = await mkDep({ k: "VIS", date: "2027-03-23" }); await fxAllot(d, ACC[k], 10, BKK("2027-03-21", "00:00")); const dc = await mkDep({ k: "VIS", date: "2027-03-23", status: "CANCELLED" });
      eq((await slotOf(k, "VIS", d, BKK("2027-03-21", "00:01"))).allotLeft, 0, "หลังวันคืน");
      ok((await slotOf(k, "VIS", d, BKK("2027-03-22", "18:01"))).saleBlock, "เลยปิดรับแต่ saleBlock ว่าง");
      const c = (await slots(k, "VIS", NOW)).find((x) => x.slotId === dc); ok(!c || c.saleBlock, `รอบ CANCELLED ขายได้: ${fmt(c)}`);
    });
  });

  // ═══════════════ E ต่ออายุ ═══════════════
  await group("E", "ต่ออายุ hold ของเอเจนซี่ — ร้านเท่านั้น (OQ104 · §1.5 MINOR-12)", needTF("agentHoldInTx", "extendAgentHoldInTx"), async () => {
    needFx();
    await st("E-1", "[service] ร้าน extendAgentHoldInTx(holdMinutes 1440) ⇒ expiresAt = now + 1440 นาที (ระยะของเอเจนซี่ ไม่ใช่ T5 ของรอบ) · ตัวนับไม่เปลี่ยน", async () => {
      const k = await freshAcc(); const d = await mkDep(); const v = V(await aHold(d, k, 2, NOW, { pol: { holdMinutes: 60 } }), "ถือ 60 นาที"); const N = addMin(NOW, 30);
      const e = V(await extA(String(v.holdId), 1440, N), "ต่อ"); eq([iso(e.expiresAt), iso((await holdRow(String(v.holdId))).expiresAt), await csh(d)], [addMin(N, 1440).toISOString(), addMin(N, 1440).toISOString(), [24, 0, 2, 0]], "ต่ออายุ");
    });
    await st("E-2", "[service] เอเจนซี่ต่อเอง (ctx AGENT) ⇒ FORBIDDEN reason EXTEND_STAFF_ONLY · ไม่เปลี่ยน", async () => {
      const k = await freshAcc(); const d = await mkDep(); const v = V(await aHold(d, k, 1, NOW, { pol: { holdMinutes: 60 } }), "ถือ");
      codeR(await extA(String(v.holdId), 1440, addMin(NOW, 10), AGX(k, { now: addMin(NOW, 10) })), "FORBIDDEN", "เอเจนซี่ต่อเอง", "EXTEND_STAFF_ONLY"); eq(iso((await holdRow(String(v.holdId))).expiresAt), addMin(NOW, 60).toISOString(), "ไม่เปลี่ยน");
    });
    await st("E-3", "[service] ต่อ hold ที่เลยเวลา ⇒ HOLD_EXPIRED · รอบ CANCELLED ⇒ SLOT_CLOSED · hold ไม่มีจริง ⇒ HOLD_NOT_FOUND", async () => {
      const k = await freshAcc(); const d = await mkDep(); const v = V(await aHold(d, k, 1, NOW, { pol: { holdMinutes: 60 } }), "ถือ");
      codeR(await extA(String(v.holdId), 1440, addMin(NOW, 61)), "HOLD_EXPIRED", "เลยเวลา");
      const d2 = await mkDep(); const w = V(await aHold(d2, k, 1, NOW), "ถือ 2"); await q(`UPDATE "TripDeparture" SET status = 'CANCELLED' WHERE id = $1`, [d2]);
      codeR(await extA(String(w.holdId), 1440, addMin(NOW, 1)), "SLOT_CLOSED", "รอบยกเลิก"); await q(`UPDATE "TripDeparture" SET status = 'OPEN' WHERE id = $1`, [d2]);
      codeR(await extA(rid("nohold"), 1440, NOW), "HOLD_NOT_FOUND", "ไม่มีจริง"); JV(await sweep(addMin(NOW, 61)), "กวาด"); await invOk("E-3");
    });
  });

  // ═══════════════ R เอเจนซี่ปล่อย ═══════════════
  await group("R", "เอเจนซี่ปล่อย hold ของตัวเอง (§1.5 · D.1(4) สองสาขาตาม releasedAt)", needTF("agentHoldInTx", "agentReleaseInTx"), async () => {
    needFx();
    await st("R-1", "[service] ปล่อย hold โควตาก่อนวันคืน ⇒ RELEASED · ที่นั่งกลับ reserved (24/0/0/10) · โควตา held 0 · ซ้ำ ⇒ duplicated true ไม่เปลี่ยน", async () => {
      const k = await freshAcc(); const d = await mkDep(); const a = await fxAllot(d, ACC[k], 10, REL20); const v = V(await aHold(d, k, 3, NOW), "ถือ");
      const r = V(await aRel(String(v.holdId), k, addMin(NOW, 5)), "ปล่อย"); eq([r.status, r.duplicated, await csh(d), qurt(await allot(a))], ["RELEASED", false, [24, 0, 0, 10], [10, 0, 0, 0, null]], "ปล่อย");
      eq(V(await aRel(String(v.holdId), k, addMin(NOW, 6)), "ซ้ำ").duplicated, true, "ซ้ำ"); await invOk("R-1");
    });
    await st("R-2", "[service] ปล่อยหลังโควตาคืนแล้ว (releasedAt ตั้ง) ⇒ กลับสาธารณะ: รอบ held − q · โควตา returnedToPublic + q · I6", async () => {
      const k = await freshAcc(); const d = await mkDep(); const a = await fxAllot(d, ACC[k], 10, REL20); const v = V(await aHold(d, k, 4, NOW, { pol: { holdMinutes: 30 * 1440 } }), "ถือ");
      JV(await runRelease(addMin(REL20, 1)), "คืน"); eq(qurt(await allot(a)), [10, 0, 4, 0, 6], "หลังคืน");
      V(await aRel(String(v.holdId), k, addMin(REL20, 5)), "ปล่อย"); eq([await csh(d), qurt(await allot(a))], [[24, 0, 0, 0], [10, 0, 0, 4, 6]], "หลังปล่อย"); await invOk("R-2");
    });
    await st("R-3", "[service] ปล่อย hold ของเอเจนซี่อื่น / hold ลูกค้าเว็บ / hold ที่ไม่มีจริง ⇒ HOLD_NOT_FOUND ข้อความเดียวกัน · ไม่เปลี่ยน", async () => {
      const k = await freshAcc(), o = await freshAcc(); const d = await mkDep(); const v = V(await aHold(d, o, 1, NOW), "o ถือ");
      const p = V(await call(T("placeHold"), PUB(NOW), { departureId: d, qty: 1, idempotencyKey: key(), capKey: `basket:${hex(16)}` }), "เว็บถือ");
      const rs = [await aRel(String(v.holdId), k, NOW), await aRel(String(p.holdId), k, NOW), await aRel(rid("nohold"), k, NOW)];
      rs.forEach((r, i) => codeR(r, "HOLD_NOT_FOUND", `กรณี ${i + 1}`)); eq(new Set(rs.map((r) => String(r.messageTh ?? r.message))).size, 1, "ข้อความเดียว");
      eq([(await holdRow(String(v.holdId))).status, await csh(d)], ["ACTIVE", [24, 0, 2, 0]], "ไม่เปลี่ยน");
    });
  });

  // ═══════════════ G บริการ agency ═══════════════
  await group("G", "บริการ agency: ทางเข้าเอเจนซี่ §5.5 (agent-side) · คิวร้าน §5.6 · สิทธิ์ §5.7 · rate limit · audit · OQ103 OQ105", both(needAS(...AGENT_SIDE_FNS), needAG(...AGENCY_A2_FNS)), async () => {
    needFx();
    const place = (k: string, d: string, qty: number, now: Date | string, ky = key(), act?: Rec) => scall("placeAgentHold", act ?? actor(k), { departureId: d, qty, idempotencyKey: ky }, { now: new Date(now) });
    await st("G-1", "[service] placeAgentHold (SALES · ค่าตั้งร้านดำน้ำ) ⇒ {ok, holdId, status HELD, expiresAt now+24 ชม. (A16), qtyAllot, qtyPublic} · ถือจริง · audit SYSTEM actorId = AgentAccountMember.id · ไม่มีข้อมูลบุคคลในผล/audit", async () => {
      const k = await freshAcc(); const d = await mkDep(); const a = await fxAllot(d, ACC[k], 2, REL20);
      const r = await place(k, d, 3, NOW); ok(r.ok === true, `place: ${fmt(r)}`); keysHave(r, ["holdId", "status", "expiresAt", "qtyAllot", "qtyPublic"], "placeAgentHold");
      eq([r.status, iso(r.expiresAt), r.qtyAllot, r.qtyPublic, await csh(d), qurt(await allot(a))], ["HELD", addMin(NOW, 1440).toISOString(), 2, 1, [24, 0, 3, 0], [2, 0, 2, 0, null]], "ผล"); noPii(r, "placeAgentHold");
      const au = await audits(tA, `AND "actorId" = $2`, [AGU[k].memberId]); ok(au.length >= 1 && au.every((x) => x.actorType === "SYSTEM"), `audit ของสมาชิก: ${fmt(au)}`); noPii(au.map((x) => x.after), "audit"); await invOk("G-1");
    });
    await st("G-2", "[service] บทบาท (§5.5): ACCOUNTING ⇒ FORBIDDEN · OWNER ได้ · สมาชิกไม่ active ⇒ FORBIDDEN|NOT_FOUND · ผู้ใช้ไม่มีจริง ⇒ FORBIDDEN|NOT_FOUND · ไม่มีอะไรเปลี่ยนเมื่อปฏิเสธ", async () => {
      const d = await mkDep({ k: "ST" });
      failIs(await place("PTD", d, 1, NOW, key(), { agentUserId: AGU["PTD:acct"].userId }), "FORBIDDEN", "ACCOUNTING");
      failIs(await place("PTD", d, 1, NOW, key(), { agentUserId: AGU["PTD:off"].userId }), ["FORBIDDEN", "NOT_FOUND"], "ไม่ active");
      failIs(await place("PTD", d, 1, NOW, key(), { agentUserId: rid("nouser") }), ["FORBIDDEN", "NOT_FOUND"], "ไม่มีจริง");
      eq((await csh(d))[2], 0, "ไม่มี hold"); const r = await place("PTD", d, 1, NOW, key(), { agentUserId: AGU["PTD:own"].userId }); ok(r.ok === true, `OWNER: ${fmt(r)}`); await invOk("G-2");
    });
    await st("G-3", "[service] แยกร้าน: ผู้ใช้ของเอเจนซี่ร้าน B ถือรอบร้าน A ⇒ NOT_FOUND ข้อความเดียวกับรอบที่ไม่มีจริง · ไม่เปลี่ยน", async () => {
      const d = await mkDep(); const r1 = await place("BB", d, 1, NOW), r2 = await place("BB", rid("nodep"), 1, NOW);
      failIs(r1, "NOT_FOUND", "ร้านอื่น"); failIs(r2, "NOT_FOUND", "ไม่มีจริง"); eq(r1.message, r2.message, "ข้อความเดียว"); eq(await csh(d), [24, 0, 0, 0], "ไม่เปลี่ยน");
    });
    await st("G-4", "[service] rate limit (§1.5): ถัง agency:hold:<tenant>:<agent> ครบ 120 ในหน้าต่าง ⇒ RATE_LIMITED ไม่มี hold · ถังของเอเจนซี่อื่นไม่กระทบ · ล้างถัง ⇒ ได้", async () => {
      const k = await freshAcc(), o = await freshAcc(); const d = await mkDep();
      await q(`INSERT INTO "ChatRateBucket" (id, key, count, "windowStart", "createdAt", "updatedAt") VALUES ($1, $2, 120, $3, now(), now())`, [rid("rb"), `agency:hold:${tA}:${ACC[k]}`, new Date(Math.max(Date.now(), NOW.getTime()))]);
      failIs(await place(k, d, 1, NOW), "RATE_LIMITED", "ครบ 120"); eq((await csh(d))[2], 0, "ไม่มี hold");
      ok((await place(o, d, 1, NOW)).ok === true, "เอเจนซี่อื่นถูกจำกัดด้วย"); await resetRate(); ok((await place(k, d, 1, NOW)).ok === true, "หลังล้างถัง"); await invOk("G-4");
    });
    await st("G-5", "[service] ผลพลาดของ trips ⇒ AgencyFail (H5): ระงับ ⇒ BAD_STATE reason AGENT_SUSPENDED · หยุดขาย ⇒ BAD_STATE reason AGENT_STOP_SELL|SLOT_CLOSED · ขอเกินที่ว่าง ⇒ BAD_STATE reason SOLD_OUT · คีย์เดิมคำขอต่าง ⇒ IDEMPOTENCY_CONFLICT · ซ้ำ ⇒ holdId เดิม", async () => {
      const k = await freshAcc(), s = await freshAcc(); const d = await mkDep({ capacity: 3 });
      await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED' WHERE id = $1`, [ACC[s]]); failIs(await place(s, d, 1, NOW), "AGENT_SUSPENDED", "ระงับ");
      failIs(await place(k, d, 4, NOW), "SOLD_OUT", "เกินที่ว่าง");
      const ky = key(); const r1 = await place(k, d, 1, NOW, ky); ok(r1.ok === true, fmt(r1)); eq((await place(k, d, 1, NOW, ky)).holdId, r1.holdId, "ซ้ำ"); failIs(await place(k, d, 2, NOW, ky), "IDEMPOTENCY_CONFLICT", "คำขอต่าง");
      // ORACLE-EDIT A1.4a2 รอบ 1 (มติ §15): ชั้น agency ต้องคง reason AGENT_STOP_SELL (ไม่ยอม SLOT_CLOSED เปล่า)
      await call(AG("createAgentStopSell"), SC(), { agentAccountId: ACC[k], slotId: d, reason: "ทดสอบ" }, { now: NOW }); const rs = await place(k, d, 1, NOW); failIs(rs, "AGENT_STOP_SELL", "หยุดขาย"); eq([rs.code, rs.reason], ["BAD_STATE", "AGENT_STOP_SELL"], "หยุดขาย (รูปของผู้สร้าง)"); await invOk("G-5");
    });
    await st("G-6", "[service] ค่าตั้ง → AgentSellPolicy: X24 (AGENT) เปิด ⇒ status REQUESTED + requestId หมด +2 ชม. (A19) · A16 (AGENT) tourHours 48 ⇒ หมด +48 ชม. · แม่แบบ holdHours 6 ชนะค่าตั้ง (Q-11) · A20 (AGENT) ปิด + ไม่มีโควตา ⇒ BAD_STATE INSUFFICIENT_ALLOTMENT · A17 (AGENT) 2 ⇒ ขอ 3 ⇒ BAD_STATE HOLD_LIMIT|AGENT_SEATS_CAP", async () => {
      const kr = await freshAcc(), kh = await freshAcc(), kb = await freshAcc(), kf = await freshAcc(), kc = await freshAcc(); const d = await mkDep({ k: "ST" });
      await setV(tA, USR.oa, [{ key: "agency.quota.requestFirst", scope: "AGENT", scopeId: ACC[kr], value: true }, { key: "agency.hold.duration", scope: "AGENT", scopeId: ACC[kh], value: { tourHours: 48, liveaboardDays: 7, ticketMinutes: null } },
        { key: "agency.quota.freeSale", scope: "AGENT", scopeId: ACC[kf], value: false }, { key: "agency.hold.maxConcurrent", scope: "AGENT", scopeId: ACC[kc], value: { tourSeats: 2, liveaboardCabins: 2 } }]);
      await insertRow("AgentAllotmentBlock", { id: rid("bl"), tenantId: tA, agentAccountId: ACC[kb], productKind: "TRIP", productId: PRD.ST.id, optionId: null, qtyPerSlot: 0, releaseDaysBefore: 2, requestFirst: null, freeSale: null, holdHours: 6, validFrom: null, validTo: null, active: true, updatedAt: new Date() });
      const rr = await place(kr, d, 1, NOW); ok(rr.ok === true, fmt(rr)); eq([rr.status, typeof rr.requestId, iso(rr.expiresAt)], ["REQUESTED", "string", addMin(NOW, 120).toISOString()], "X24");
      eq(iso((await place(kh, d, 1, NOW)).expiresAt), addMin(NOW, 48 * 60).toISOString(), "A16 48 ชม."); eq(iso((await place(kb, d, 1, NOW)).expiresAt), addMin(NOW, 360).toISOString(), "แม่แบบ 6 ชม.");
      failIs(await place(kf, d, 1, NOW), "INSUFFICIENT_ALLOTMENT", "A20 ปิด"); failIs(await place(kc, d, 3, NOW), "AGENT_SEATS_CAP", "A17 2"); await invOk("G-6"); // ORACLE-EDIT A1.4a2 รอบ 1: รูปของผู้สร้าง reason = details.reason (AGENT_SEATS_CAP)
    });
    await st("G-7", "[service] releaseAgentHold / cancelAgentRequest: ของตัวเอง ⇒ ได้ (คำขอ CANCELLED) · ของเอเจนซี่อื่น ⇒ NOT_FOUND · ยกเลิกคำขอที่อนุมัติแล้ว ⇒ BAD_STATE REQUEST_NOT_PENDING", async () => {
      const k = await freshAcc(), o = await freshAcc(); const d = await mkDep({ k: "ST" });
      const h = await place(k, d, 1, NOW); failIs(await scall("releaseAgentHold", actor(o), { holdId: h.holdId }, { now: NOW }), "NOT_FOUND", "ปล่อยของคนอื่น"); ok((await scall("releaseAgentHold", actor(k), { holdId: h.holdId }, { now: NOW })).ok === true, "ปล่อยของตัวเอง");
      await setV(tA, USR.oa, [{ key: "agency.quota.requestFirst", scope: "AGENT", scopeId: ACC[k], value: true }]);
      const r1 = await place(k, d, 1, NOW), r2 = await place(k, d, 1, NOW);
      failIs(await scall("cancelAgentRequest", actor(o), { requestId: r1.requestId }, { now: NOW }), "NOT_FOUND", "ยกเลิกของคนอื่น");
      ok((await scall("cancelAgentRequest", actor(k), { requestId: r1.requestId }, { now: NOW })).ok === true, "ยกเลิกของตัวเอง"); eq((await reqRow(String(r1.requestId))).status, "CANCELLED", "CANCELLED");
      eq((await outbox(EV_DECIDED, "requestId", String(r1.requestId))).map((e) => e.payload.status), ["CANCELLED"], "ถอนผ่านทางเข้าเอเจนซี่ ⇒ decided CANCELLED หนึ่งครั้ง (มติ §15 · ORACLE-EDIT A1.4a2 รอบ 1)");
      DV(await decide(String(r2.requestId), "APPROVE", addMin(NOW, 1)), "อนุมัติ"); failIs(await scall("cancelAgentRequest", actor(k), { requestId: r2.requestId }, { now: addMin(NOW, 2) }), "REQUEST_NOT_PENDING", "ยกเลิกหลังอนุมัติ"); await invOk("G-7");
    });
    await st("G-8", "[service] listMyHolds: เฉพาะ hold ของบัญชีตัวเอง (ไม่มีของเอเจนซี่อื่น/ลูกค้า) · ไม่มีข้อมูลบุคคล", async () => {
      const k = await freshAcc(), o = await freshAcc(); const d = await mkDep({ k: "ST" }); const a = await place(k, d, 1, NOW), b = await place(o, d, 1, NOW);
      const r = await scall("listMyHolds", actor(k), { now: NOW }); ok(r.ok === true, fmt(r)); const items = asArr(r.items ?? r.value); const ids = items.map((x) => x.holdId ?? x.id);
      ok(ids.includes(a.holdId) && !ids.includes(b.holdId), `รายการ: ${fmt(ids)}`); noPii(items, "listMyHolds");
    });
    await st("G-9", "[service] listAgentRequests (ร้าน): สิทธิ์ decide หรือ quota.view ⇒ ได้ · ไม่มีสิทธิ์ ⇒ FORBIDDEN · แถว {id, agent{code, displayName}, product, localDate, qty, status, holdExpiresAt, createdAt} · กรอง status · ร้าน B ไม่เห็นคำขอร้าน A", async () => {
      const k = await freshAcc(); await setV(tA, USR.oa, [{ key: "agency.quota.requestFirst", scope: "AGENT", scopeId: ACC[k], value: true }]); const d = await mkDep({ k: "DEEP" }); const r = await place(k, d, 2, NOW); ok(r.ok === true, fmt(r));
      const l = await acall("listAgentRequests", SC("rd"), { status: "PENDING", agentAccountId: ACC[k] }, { now: NOW }); ok(l.ok === true, fmt(l)); const it = asArr(l.items).find((x) => x.id === r.requestId) ?? {};
      keysHave(it, ["id", "agent", "product", "localDate", "qty", "status", "holdExpiresAt", "createdAt"], "แถว"); keysHave(it.agent, ["code", "displayName"], "agent"); eq([it.qty, it.status, it.localDate], [2, "PENDING", "2027-03-20"], "ค่า");
      ok((await acall("listAgentRequests", SC("qv"), {}, { now: NOW })).ok === true, "quota.view"); failIs(await acall("listAgentRequests", SC("none"), {}, { now: NOW }), "FORBIDDEN", "ไม่มีสิทธิ์");
      const lb = await acall("listAgentRequests", SC("ob", tB), {}, { now: NOW }); ok(lb.ok === true && !asArr(lb.items).some((x) => x.id === r.requestId), "ร้าน B เห็นคำขอร้าน A");
    });
    await st("G-10", "[service] decideAgentRequest (ร้าน · agency.request.decide): quota.view อย่างเดียว ⇒ FORBIDDEN · อนุมัติ ⇒ ok (คำขอ APPROVED · hold AGENT_HOLD หมด +24 ชม. ตาม A16) · hold หาย ⇒ BAD_STATE reason HOLD_GONE แต่คำขอ EXPIRED ถูก commit · ระงับ ⇒ BAD_STATE AGENT_SUSPENDED · note > 200 ⇒ VALIDATION · ร้านอื่น ⇒ NOT_FOUND", async () => {
      const k = await freshAcc(); await setV(tA, USR.oa, [{ key: "agency.quota.requestFirst", scope: "AGENT", scopeId: ACC[k], value: true }]); const d = await mkDep({ k: "DEEP" });
      const r1 = await place(k, d, 1, NOW), r2 = await place(k, d, 1, NOW), r3 = await place(k, d, 1, NOW); const A = addMin(NOW, 30);
      failIs(await acall("decideAgentRequest", SC("qv"), { requestId: r1.requestId, decision: "APPROVE" }, { now: A }), "FORBIDDEN", "quota.view");
      failIs(await acall("decideAgentRequest", SC("rd"), { requestId: r1.requestId, decision: "APPROVE", note: "x".repeat(201) }, { now: A }), "VALIDATION", "note ยาว");
      failIs(await acall("decideAgentRequest", SC("ob", tB), { requestId: r1.requestId, decision: "APPROVE" }, { now: A }), "NOT_FOUND", "ร้านอื่น");
      ok((await acall("decideAgentRequest", SC("rd"), { requestId: r1.requestId, decision: "APPROVE", note: "ok" }, { now: A })).ok === true, "อนุมัติ");
      eq([(await reqRow(String(r1.requestId))).status, (await holdRow(String(r1.holdId))).purpose, iso((await holdRow(String(r1.holdId))).expiresAt), (await reqRow(String(r1.requestId))).decidedById], ["APPROVED", "AGENT_HOLD", addMin(A, 1440).toISOString(), USR.rd], "หลังอนุมัติ");
      await fxBreakHold(String(r2.holdId), "EXPIRED"); failIs(await acall("decideAgentRequest", SC("rd"), { requestId: r2.requestId, decision: "APPROVE" }, { now: A }), "HOLD_GONE", "hold หาย"); eq((await reqRow(String(r2.requestId))).status, "EXPIRED", "commit ก่อนคืนผลพลาด");
      await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED' WHERE id = $1`, [ACC[k]]); failIs(await acall("decideAgentRequest", SC("rd"), { requestId: r3.requestId, decision: "APPROVE" }, { now: A }), "AGENT_SUSPENDED", "ระงับ"); eq((await reqRow(String(r3.requestId))).status, "PENDING", "คง PENDING");
      await invOk("G-10");
    });
    await st("G-11", "[service] extendAgentHold (ร้าน · agency.request.decide): ใช้ holdMinutes ของนโยบายเอเจนซี่ (A16 24 ชม. · แม่แบบ holdHours ชนะ) · quota.view ⇒ FORBIDDEN · ร้านอื่น ⇒ NOT_FOUND", async () => {
      const k = await freshAcc(); const d = await mkDep({ k: "ST" }); const h = await place(k, d, 1, NOW); const E = addMin(NOW, 600);
      failIs(await acall("extendAgentHold", SC("qv"), { holdId: h.holdId }, { now: E }), "FORBIDDEN", "quota.view"); failIs(await acall("extendAgentHold", SC("ob", tB), { holdId: h.holdId }, { now: E }), "NOT_FOUND", "ร้านอื่น");
      ok((await acall("extendAgentHold", SC("rd"), { holdId: h.holdId }, { now: E })).ok === true, "ต่อ"); eq(iso((await holdRow(String(h.holdId))).expiresAt), addMin(E, 1440).toISOString(), "A16 24 ชม.");
    });
    await st("G-12", "[service] OQ103: ระงับบัญชี (suspendAgentAccount) ⇒ งานคืนไม่คืนโควตา (ก่อนวันคืน) · hold คง ACTIVE · ถือใหม่ไม่ได้ · ปิดบัญชี (closeAgentAccount) ⇒ งานคืนคืนทันที (releasedQty = qty − held) · hold อยู่จนหมด แล้วตัวกวาดคืนสาธารณะ", async () => {
      const k = await freshAcc(); const d = await mkDep(); const a = await fxAllot(d, ACC[k], 6, REL20); const h = await place(k, d, 2, NOW);
      ok((await acall("suspendAgentAccount", SC(), { agentAccountId: ACC[k] }, { now: NOW })).ok === true, "ระงับ"); JV(await runRelease(addMin(NOW, 5)), "งานคืน");
      eq([(await allot(a)).releasedAt, (await holdRow(String(h.holdId))).status], [null, "ACTIVE"], "ระงับคงโควตา"); failIs(await place(k, d, 1, addMin(NOW, 6)), "AGENT_SUSPENDED", "ถือหลังระงับ"); /* ORACLE-EDIT A1.4a2 รอบ 1: รูปของผู้สร้าง (ระงับ ⇒ BAD_STATE AGENT_SUSPENDED) */
      ok((await acall("closeAgentAccount", SC(), { agentAccountId: ACC[k] }, { now: addMin(NOW, 10) })).ok === true, "ปิด"); JV(await runRelease(addMin(NOW, 15)), "งานคืนหลังปิด");
      eq([qurt(await allot(a)), await csh(d)], [[6, 0, 2, 0, 4], [24, 0, 2, 0]], "ปิดคืนทันที"); JV(await sweep(addMin(NOW, 1441)), "กวาด"); eq([qurt(await allot(a)), await csh(d)], [[6, 0, 0, 2, 4], [24, 0, 0, 0]], "หมดแล้วกลับสาธารณะ"); await invOk("G-12");
    });
    await st("G-13", "[service] OQ105: ดึงโควตาหน้าร้าน (pullAllotmentForCounterInTx) ขณะเอเจนซี่ถือ ⇒ ไม่มี OutboxEvent/AppNotification ถึงเอเจนซี่ (ยังไม่แจ้ง · A2.2) · hold ของเอเจนซี่ไม่ถูกแตะ", async () => {
      const k = await freshAcc(); const d = await mkDep({ sold: 3 }); const a = await fxAllot(d, ACC[k], 10, REL20); const h = await place(k, d, 2, NOW);
      const cnt = async () => [(await q<{ n: number }>(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1`, [tA]))[0]?.n, (await cols("AppNotification")).some((c) => c.column_name === "tenantId") ? (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AppNotification" WHERE "tenantId" = $1`, [tA]))[0]?.n : 0];
      const b = await cnt(); const f = T("pullAllotmentForCounterInTx"); V(await inTx(tA, uA, (tx) => f(tx, C({ now: NOW }), { departureId: d, allotmentId: a, qty: 2 }) as Promise<unknown>), "ดึง 2");
      eq([await cnt(), (await holdRow(String(h.holdId))).status, qurt(await allot(a))], [b, "ACTIVE", [8, 0, 2, 0, null]], "ไม่แจ้ง · hold คง"); await invOk("G-13");
    });
    await st("G-14", "[service] agentAvailability (§5.5 · §1.8): agentLeft = allotLeft + publicLeft (ขายอิสระ) · A20 ปิด ⇒ agentLeft = allotLeft และไม่มี publicLeft ในผล · requestFirst ป้าย · บัญชีระงับ ⇒ agentLeft 0 ทุกรอบ · ไม่เห็นเอเจนซี่อื่น", async () => {
      const k = await freshAcc(), f = await freshAcc(), s = await freshAcc(), o = await freshAcc(); const d = await mkDep({ k: "VIS", date: "2027-03-24", sold: 2 });
      await fxAllot(d, ACC[k], 10, REL20); await fxAllot(d, ACC[f], 4, REL20); await fxAllot(d, ACC[o], 5, REL20); await setV(tA, USR.oa, [{ key: "agency.quota.freeSale", scope: "AGENT", scopeId: ACC[f], value: false }]);
      const av = async (kk: string) => { const r = await scall("agentAvailability", actor(kk), { productId: PRD.VIS.id, from: "2027-03-24", to: "2027-03-24" }, { now: NOW }); ok(r.ok === true, fmt(r)); return asArr(r.items ?? r.value).find((x) => x.slotId === d) ?? {}; };
      const rk = await av(k); keysHave(rk, ["slotId", "localDate", "agentLeft", "allotLeft", "releaseAt", "requestFirst", "saleBlock"], "แถว"); eq([rk.agentLeft, rk.allotLeft, rk.requestFirst], [10 + 3, 10, false], "ขายอิสระ (public = 24−2−19 = 3)");
      const rf = await av(f); eq([rf.agentLeft, "publicLeft" in rf], [4, false], "A20 ปิด"); ok(!JSON.stringify(rk).includes(ACC[o]), "เห็น id เอเจนซี่อื่น");
      await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED' WHERE id = $1`, [ACC[s]]); const rs = await scall("agentAvailability", actor(s), { productId: PRD.VIS.id, from: "2027-03-24", to: "2027-03-24" }, { now: NOW });
      ok(rs.ok === true ? asArr(rs.items ?? rs.value).every((x) => x.agentLeft === 0) : AG_CODES().includes(String(rs.code)), `ระงับ: ${fmt(rs)}`);
    });
    // ── ORACLE-EDIT A1.4a2 รอบ 1 (ผู้เขียนข้อสอบ · มติ §16 ข้อเบี่ยง 1) ──
    await st("G-15", "[service] ชั้น agency (requests.ts) ไม่ throw ถึงผู้เรียก: ไม่พบคำขอ/hold ⇒ NOT_FOUND · input ผิด (null · ตัวเลข · decision แปลก · requestId ว่าง · คีย์เกิน · status แปลก) ⇒ VALIDATION · ctx ผิด ⇒ AgencyFail · ค่าตั้งของเอเจนซี่เสีย (ไม่มี AgentSellPolicy) ตอนอนุมัติ ⇒ AgencyFail คำขอคง PENDING · trips decideAgentRequestInTx โยน VALIDATION POLICIES_REQUIRED เมื่อไม่มีค่าตั้งของรอบ (ข้อเบี่ยงที่รับ)", async () => {
      const bad: string[] = []; const isFail = (r: Rec, what: string, code?: string) => { if (!(r.ok === false && AG_CODES().includes(String(r.code)) && (!code || r.code === code))) bad.push(`${what}: ${fmt(r)}`); };
      isFail(await acall("decideAgentRequest", SC("rd"), { requestId: rid("noreq"), decision: "APPROVE" }, { now: NOW }), "decide ไม่พบ", "NOT_FOUND");
      isFail(await acall("extendAgentHold", SC("rd"), { holdId: rid("nohold") }, { now: NOW }), "extend ไม่พบ", "NOT_FOUND");
      for (const [i, inp] of ([null, 42, "x", { requestId: "x", decision: "MAYBE" }, { requestId: "", decision: "APPROVE" }, { requestId: "x", decision: "APPROVE", extra: 1 }] as unknown[]).entries()) isFail(await acall("decideAgentRequest", SC("rd"), inp, { now: NOW }), `decide input ${i}`, "VALIDATION");
      for (const [i, inp] of ([null, { holdId: "" }, { holdId: "x", extra: 1 }] as unknown[]).entries()) isFail(await acall("extendAgentHold", SC("rd"), inp, { now: NOW }), `extend input ${i}`, "VALIDATION");
      isFail(await acall("listAgentRequests", SC("rd"), { status: "WHATEVER" }, { now: NOW }), "list status แปลก", "VALIDATION");
      for (const c of [null, {}, { tenantId: tA }]) for (const n of ["decideAgentRequest", "extendAgentHold", "listAgentRequests"]) isFail(await acall(n, c, { requestId: "x", decision: "APPROVE", holdId: "x" }, { now: NOW }), `${n} ctx ${fmt(c)}`);
      // ค่าตั้งของเอเจนซี่เสีย: คำขอฟิกซ์เจอร์ของบัญชีใหม่ (ไม่เคยโหลดนโยบาย) + แถว SettingValue รูปผิด ⇒ ตัวโหลด AgentSellPolicy ล้ม
      const k = await freshAcc(); const d = await mkDep({ k: "DEEP" }); const h = await fxHold(d, ACC[k], { qp: 1, purpose: "AGENT_REQUEST", expiresAt: addMin(NOW, 120) }); const r = await fxRequest(h);
      await insertRow("SettingValue", { id: rid("sv"), tenantId: tA, key: "agency.hold.duration", scope: "AGENT", scopeId: ACC[k], value: JSON.stringify("broken"), updatedAt: new Date() });
      const pr = await acall("decideAgentRequest", SC("rd"), { requestId: r, decision: "APPROVE" }, { now: addMin(NOW, 5) }); isFail(pr, "ค่าตั้งเอเจนซี่เสีย");
      INFO.push(`G-15: อนุมัติเมื่อค่าตั้งเอเจนซี่เสีย ⇒ ${fmt({ code: pr.code, reason: pr.reason })}`);
      eq([(await reqRow(r)).status, (await holdRow(h)).status, (await holdRow(h)).purpose], ["PENDING", "ACTIVE", "AGENT_REQUEST"], "ไม่เปลี่ยน");
      // trips: ไม่มีค่าตั้งของรอบ (ไม่ส่ง policies · รอบใหม่ไม่เคยโหลด ⇒ ไม่มีแคช) ⇒ โยน CapacityAbort VALIDATION POLICIES_REQUIRED (ข้อเบี่ยงที่รับ §16 ข้อ 1) · คำขอไม่เปลี่ยน
      const d2 = await mkDep({ k: "DEEP", date: "2027-04-02" }); const h2 = await fxHold(d2, ACC[k], { qp: 1, purpose: "AGENT_REQUEST", expiresAt: addMin(NOW, 120) }); const r2 = await fxRequest(h2);
      const tr = await decide(r2, "APPROVE", addMin(NOW, 5)); codeR(tr, "VALIDATION", "trips ไม่มีค่าตั้งของรอบ", "POLICIES_REQUIRED"); ok(tr.thrown === true, `ต้องโยน (ข้อเบี่ยง) ได้ ${fmt(tr)}`); eq((await reqRow(r2)).status, "PENDING", "คำขอคง PENDING");
      eq(bad, [], "ผลที่ไม่ใช่ AgencyFail (หลุด throw/ok)");
      await q(`UPDATE "TripHold" SET status = 'RELEASED' WHERE id = ANY($1::text[])`, [[h, h2]]); await q(`UPDATE "AgentRequest" SET status = 'CANCELLED' WHERE id = ANY($1::text[])`, [[r, r2]]); await q(`UPDATE "TripDeparture" SET held = held - 1 WHERE id = ANY($1::text[])`, [[d, d2]]); await invOk("G-15");
    });
    await st("G-16", "[db] audit ของทางเอเจนซี่/การตัดสินอ้าง hold และคำขอได้ (มติ §16 · audit ต้องอ้าง hold/คำขอ): agency.hold.place ของคำขอ ⇒ อ้าง requestId · agency.request.approve/reject ⇒ อ้าง holdId · agency.request.cancel ⇒ อ้าง holdId · agency.hold.release ของคำขอ ⇒ อ้าง requestId (อ้าง = targetId หรือค่าใน after)", async () => {
      const k = await freshAcc(); await setV(tA, USR.oa, [{ key: "agency.quota.requestFirst", scope: "AGENT", scopeId: ACC[k], value: true }]); const d = await mkDep({ k: "DEEP", date: "2027-04-03" });
      const xs: Rec[] = []; for (let i = 0; i < 4; i++) { const r = await place(k, d, 1, NOW); ok(r.ok === true && r.status === "REQUESTED", fmt(r)); xs.push(r); }
      ok((await acall("decideAgentRequest", SC("rd"), { requestId: xs[0].requestId, decision: "APPROVE" }, { now: addMin(NOW, 5) })).ok === true, "อนุมัติ");
      ok((await acall("decideAgentRequest", SC("rd"), { requestId: xs[1].requestId, decision: "REJECT" }, { now: addMin(NOW, 5) })).ok === true, "ปฏิเสธ");
      ok((await scall("cancelAgentRequest", actor(k), { requestId: xs[2].requestId }, { now: addMin(NOW, 5) })).ok === true, "ถอน");
      ok((await scall("releaseAgentHold", actor(k), { holdId: xs[3].holdId }, { now: addMin(NOW, 5) })).ok === true, "ปล่อย hold ของคำขอ");
      const rowsOf = async (action: string, targetId: string) => q<Rec>(`SELECT action, "targetType", "targetId", after FROM "AuditLog" WHERE "tenantId" = $1 AND action = $2 AND "targetId" = $3`, [tA, action, targetId]);
      const refs = (row: Rec | undefined, id: string) => !!row && (row.targetId === id || Object.values(R(row.after)).includes(id));
      const miss: string[] = [];
      const need = async (action: string, targetId: unknown, mustRef: unknown, what: string) => { const rs = await rowsOf(action, String(targetId)); if (!rs.length) miss.push(`${action}: ไม่มีแถว (target ${String(targetId).slice(0, 10)})`); else if (!refs(rs[0], String(mustRef))) miss.push(`${action}: ไม่อ้าง ${what} · after=${fmt(rs[0].after)}`); };
      for (const x of xs) await need("agency.hold.place", x.holdId, x.requestId, "requestId");
      await need("agency.request.approve", xs[0].requestId, xs[0].holdId, "holdId"); await need("agency.request.reject", xs[1].requestId, xs[1].holdId, "holdId");
      await need("agency.request.cancel", xs[2].requestId, xs[2].holdId, "holdId"); await need("agency.hold.release", xs[3].holdId, xs[3].requestId, "requestId");
      INFO.push(`G-16: audit ที่อ้างไม่ได้ ${miss.length} แถว — ${miss.map((m) => m.split(" · after=")[0]).join(" | ")}`);
      eq(miss, [], "audit ที่อ้าง hold/คำขอไม่ได้ (ช่องว่างผลิตภัณฑ์ · ผู้สร้าง r2 คืน id)"); await invOk("G-16");
    });
  });

  // ═══════════════ EV event ═══════════════
  await group("EV", "event §5.8 (payload = id + จำนวน)", needTF("agentHoldInTx", "decideAgentRequestInTx"), async () => {
    needFx();
    const mk = async () => { const k = await freshAcc(); const d = await mkDep({ k: "DEEP" }); const v = V(await aHold(d, k, 2, NOW, { pol: { requestFirst: true } }), "ขอ"); return { k, d, h: String(v.holdId), r: String(v.requestId) }; };
    await st("EV-1", "[service] agency.request.created = 1 ต่อคำขอ · payload ชุดคีย์ {requestId, holdId, slotId, qty, agentAccountId} ค่าตรง · ขอซ้ำ (คีย์เดิม) ไม่เกิดซ้ำ", async () => {
      const x = await mk(); const ev = await outbox(EV_CREATED, "requestId", x.r); eq(ev.length, 1, "จำนวน");
      eq(Object.keys(ev[0].payload).sort(), ["agentAccountId", "holdId", "qty", "requestId", "slotId"], "ชุดคีย์"); eq([ev[0].payload.holdId, ev[0].payload.slotId, ev[0].payload.qty, ev[0].payload.agentAccountId], [x.h, x.d, 2, ACC[x.k]], "ค่า");
    });
    await st("EV-2", "[service] agency.request.decided {requestId, status} = 1 ต่อการตัดสิน (APPROVED · REJECTED · ซ้ำไม่เกิด) · agency.request.expired {requestId} จากตัวกวาด และจาก reconcile · ถอน (CANCELLED) ⇒ ไม่มี expired (decided CANCELLED ยอม — ใบไม่ระบุ · wo-notes)", async () => {
      // ORACLE-EDIT A1.4a2 รอบ 1: เดิมกวาด ณ NOW+120 ก่อนทำ e/w ⇒ hold ทั้ง 5 ใบ (หมดพร้อมกัน) ถูกกวาดด้วย ⇒ fxBreakHold(e) โยนในฟิกซ์เจอร์ · ตอนนี้ทำ e (reconcile) w (ถอน) s (พนักงานปล่อย) ก่อนกวาด c
      //   + มติ §15/§16: ถอน และพนักงานปล่อย hold ของคำขอ ⇒ decided {CANCELLED} หนึ่งครั้ง (ไม่ใช่ "ยอมไม่มี" แล้ว)
      const a = await mk(), b = await mk(), c = await mk(), e = await mk(), w = await mk(), sr = await mk();
      DV(await decide(a.r, "APPROVE", addMin(NOW, 5)), "อนุมัติ"); DV(await decide(a.r, "APPROVE", addMin(NOW, 6)), "ซ้ำ"); DV(await decide(b.r, "REJECT", addMin(NOW, 5)), "ปฏิเสธ");
      V(await aRel(w.h, w.k, addMin(NOW, 1)), "ถอน"); V(await call(T("releaseHold"), C({ now: addMin(NOW, 1) }), { holdId: sr.h, reason: "ร้านปล่อย" }), "พนักงานปล่อย");
      for (const [x, s] of [[a, "APPROVED"], [b, "REJECTED"], [w, "CANCELLED"], [sr, "CANCELLED"]] as const) { const ev = await outbox(EV_DECIDED, "requestId", x.r); eq([ev.length, Object.keys(ev[0]?.payload ?? {}).sort(), ev[0]?.payload.status], [1, ["requestId", "status"], s], `decided ${s} ${x === sr ? "(พนักงานปล่อย)" : x === w ? "(ถอน)" : ""}`); }
      await fxBreakHold(e.h, "EXPIRED"); JV(await reconcile(addMin(NOW, 2)), "reconcile"); eq((await reqRow(e.r)).status, "EXPIRED", "reconcile ปิดคำขอ e");
      eq((await holdRow(c.h)).status, "ACTIVE", "c ยัง ACTIVE ก่อนกวาด"); JV(await sweep(addMin(NOW, 120)), "กวาด"); eq((await reqRow(c.r)).status, "EXPIRED", "ตัวกวาดปิดคำขอ c");
      for (const x of [c, e]) { const ev = await outbox(EV_EXPIRED, "requestId", x.r); eq([ev.length, Object.keys(ev[0]?.payload ?? {})], [1, ["requestId"]], `expired ${x === c ? "c (ตัวกวาด)" : "e (reconcile)"}`); }
      for (const x of [w, sr]) eq((await outbox(EV_EXPIRED, "requestId", x.r)).length, 0, "ถอน/พนักงานปล่อย ไม่มี expired");
      await invOk("EV-2");
    });
    await st("EV-3", "[service] trips.hold.created / trips.hold.expired ของ hold เอเจนซี่มี agentAccountId (§5.8) · ของลูกค้าเว็บไม่มี · payload ไม่มีข้อมูลบุคคล", async () => {
      const k = await freshAcc(); const d = await mkDep(); const v = V(await aHold(d, k, 1, NOW, { pol: { holdMinutes: 10 } }), "ถือ"); const p = V(await call(T("placeHold"), PUB(NOW), { departureId: d, qty: 1, idempotencyKey: key(), capKey: `basket:${hex(16)}` }), "เว็บ");
      JV(await sweep(addMin(NOW, 11)), "กวาด"); const c = await outbox("trips.hold.created", "holdId", String(v.holdId)), x = await outbox("trips.hold.expired", "holdId", String(v.holdId)), pc = await outbox("trips.hold.created", "holdId", String(p.holdId));
      eq([c[0]?.payload.agentAccountId, x[0]?.payload.agentAccountId, "agentAccountId" in R(pc[0]?.payload)], [ACC[k], ACC[k], false], "agentAccountId"); noPii([...c, ...x].map((e) => e.payload), "payload");
    });
  });

  // ═══════════════ EX ตัวอย่างคิดมือ §4.4 (hold ของเอเจนซี่จริง) ═══════════════
  await group("EX", "ตัวอย่างคิดมือ §4.4 ที่มี hold ของเอเจนซี่ (ก ข ค จ ฉ ซ) — ตรงทุกช่อง · เวลาโดย ctx.now", needTF("agentHoldInTx", "agentSlotsOf", "decideAgentRequestInTx", "agentReleaseInTx"), async () => {
    needFx();
    const N10 = Z("2026-11-10T03:00:00Z"), REL14 = Z("2026-11-11T17:00:00Z");
    const convPrim = async (holdId: string, now: Date) => {
      const cf = CAPF.mod; ok(cf && typeof cf.convertCoreTx === "function" && typeof cf.gateOfTx === "function" && typeof cf.parseCtx === "function", `capacity.ts ไม่ส่งออก convertCoreTx/gateOfTx/parseCtx ระดับไฟล์`);
      return inTx(tA, uA, async (tx) => { const g = await (cf!.gateOfTx as AnyFn)(tx, { tenantId: tA, unitId: uA }); const pc = R((cf!.parseCtx as AnyFn)(C({ now }))); if (pc.ok !== true) throw new Error(`parseCtx ${fmt(pc)}`); return { ok: true, value: await (cf!.convertCoreTx as AnyFn)(tx, g, pc.c, holdId, undefined, undefined, true) }; });
    };
    const staffSell = async (d: string, qty: number, now: Date) => { const h = V(await call(T("placeHold"), C({ now }), { departureId: d, qty, idempotencyKey: key() }), "ถือหน้าร้าน"); V(await call(T("convertHold"), C({ now }), { holdId: String(h.holdId) }), "แปลงหน้าร้าน"); };
    const left = async (k: string, d: string, now: Date) => { const s = (await slots(k, "RACHA", now, { from: "2026-11-01", to: "2026-11-30" })).find((x) => x.slotId === d) ?? {}; return Number(s.allotLeft) + Number(s.publicLeft); };
    await st("EX-1", "[service] ก ส. 14 พ.ย. ราชา (ภาพ 11): 0 โควตา PTD 10 (คืน 12 พ.ย. 00:00) 24/0/0/10 → 1 ขายตรง 6 → 2 PTD ถือ 6 จริง (agentHoldInTx · โควตา) 24/6/6/4 → 3 แปลง (primitive) 24/12/0/4 → 4 BP ถือ 3 (ขายอิสระ) + แปลง 24/15/0/4 pub 5 → 5 งานคืน ⇒ 24/15/0/0 · PTD 10/6/0/0 rel 4 · pub 9 · agentLeft PTD·BP ทุกขั้น 24·14 18·8 12·8 12·8 9·5 9·9", async () => {
      const P = await freshAcc(), B = await freshAcc(); const d = await mkDep({ date: "2026-11-14" }); const a = await fxAllot(d, ACC[P], 10, REL14);
      const L: number[][] = []; const snap = async () => L.push([await left(P, d, N10), await left(B, d, N10)]);
      const T0 = [await csh(d), await pubLeft(d)]; await snap();
      await staffSell(d, 6, N10); const T1 = [await csh(d), await pubLeft(d)]; await snap();
      const h = V(await aHold(d, P, 6, N10), "2 PTD ถือ 6"); eq([h.qtyAllot, h.qtyPublic], [6, 0], "จากโควตา"); const T2 = [await csh(d), qurt(await allot(a)), await pubLeft(d)]; await snap();
      V(await convPrim(String(h.holdId), N10), "3 แปลง"); const T3 = [await csh(d), qurt(await allot(a)), await pubLeft(d)]; await snap();
      const hb = V(await aHold(d, B, 3, N10), "4 BP ถือ 3"); eq([hb.qtyAllot, hb.qtyPublic], [0, 3], "BP สาธารณะ"); V(await convPrim(String(hb.holdId), N10), "4 แปลง"); const T4 = [await csh(d), await pubLeft(d)]; await snap();
      eq([T0, T1, T2, T3, T4], [[[24, 0, 0, 10], 14], [[24, 6, 0, 10], 8], [[24, 6, 6, 4], [10, 0, 6, 0, null], 8], [[24, 12, 0, 4], [10, 6, 0, 0, null], 8], [[24, 15, 0, 4], 5]], "ขั้น 0–4");
      JV(await runRelease(REL14), "5 งานคืน"); eq([await csh(d), qurt(await allot(a)), await pubLeft(d)], [[24, 15, 0, 0], [10, 6, 0, 0, 4], 9], "ขั้น 5");
      L.push([await left(P, d, addMin(REL14, 1)), await left(B, d, addMin(REL14, 1))]); eq(L, [[24, 14], [18, 8], [12, 8], [12, 8], [9, 5], [9, 9]], "agentLeft PTD · BP"); await invOk("EX-1");
    });
    const dB16 = async (k: string) => { const d = await mkDep({ date: "2026-11-16", sold: 4 }); const a = await fxAllot(d, ACC[k], 10, Z("2026-11-13T17:00:00Z")); return { d, a }; };
    const H13 = Z("2026-11-13T02:00:00Z"); // 13 พ.ย. 09:00 ไทย
    await st("EX-2", "[service] ข จ. 16: 0 24/4/0/10 pub 10 → 1 13 พ.ย. 09:00 PTD ถือ 3 จริง (หมด 14 พ.ย. 09:00 · A16 24 ชม.) 24/4/3/7 → 2 14 พ.ย. 00:00 คืน 7 ⇒ 24/4/3/0 pub 17 → 3ก หมดเวลา (สาขาคืนแล้ว) ⇒ 24/4/0/0 · 10/0/0/3 rel 7 · pub 20", async () => {
      const k = await freshAcc(); const { d, a } = await dB16(k); const s0 = [await csh(d), await pubLeft(d)];
      const v = V(await aHold(d, k, 3, H13), "1"); eq(iso(v.expiresAt), "2026-11-14T02:00:00.000Z", "หมด 14 พ.ย. 09:00"); const s1 = [await csh(d), qurt(await allot(a)), await pubLeft(d)];
      JV(await runRelease(Z("2026-11-13T17:00:00Z")), "2"); const s2 = [await csh(d), qurt(await allot(a)), await pubLeft(d)];
      JV(await sweep(Z("2026-11-14T02:00:00Z")), "3ก"); const s3 = [await csh(d), qurt(await allot(a)), await pubLeft(d)];
      eq([s0, s1, s2, s3], [[[24, 4, 0, 10], 10], [[24, 4, 3, 7], [10, 0, 3, 0, null], 10], [[24, 4, 3, 0], [10, 0, 3, 0, 7], 17], [[24, 4, 0, 0], [10, 0, 0, 3, 7], 20]], "ข 0–3ก"); await invOk("EX-2");
    });
    await st("EX-3", "[service] ข 3ค (หมด 13 พ.ย. 20:00 ก่อนคืน ⇒ 24/4/0/10 · 10/0/0/0 · pub 10) · 3ง (หมดตรง releaseAt 14 พ.ย. 00:00 · ตัวกวาดก่อนแล้วงานคืน ⇒ คืน 10 · pub 20) — hold จริง", async () => {
      const k = await freshAcc(); const x = await dB16(k); V(await aHold(x.d, k, 3, H13, { pol: { holdMinutes: 660 } }), "3ค ถือ");
      JV(await sweep(Z("2026-11-13T13:00:00Z")), "3ค กวาด"); eq([await csh(x.d), qurt(await allot(x.a)), await pubLeft(x.d)], [[24, 4, 0, 10], [10, 0, 0, 0, null], 10], "3ค");
      const y = await dB16(k); const R14 = Z("2026-11-13T17:00:00Z"); const v = V(await aHold(y.d, k, 3, H13, { pol: { holdMinutes: 900 } }), "3ง ถือ"); eq(iso(v.expiresAt), R14.toISOString(), "หมดตรงวันคืน");
      JV(await sweep(R14), "3ง กวาด"); eq(await csh(y.d), [24, 4, 0, 10], "หลังกวาด"); JV(await runRelease(R14), "3ง คืน"); eq([qurt(await allot(y.a)), await pubLeft(y.d)], [[10, 0, 0, 0, 10], 20], "3ง"); await invOk("EX-3");
    });
    await st("EX-4", "[service] ค (ส. 14 หลังข้อ 4 · 24/15/0/4 · allotLeft 4 · pub 5): PTD ขอ 6 ขายอิสระ ⇒ 24/15/6/0 · PTD 10/6/4/0 · pub 3 · งานคืนหลังจากนั้น ⇒ releasedQty 0 (ยังตั้ง releasedAt) · ขายอิสระปิด ⇒ INSUFFICIENT_ALLOTMENT {allotLeft 4} · BP ขอ 6 ⇒ SOLD_OUT {publicLeft 5}", async () => {
      const P = await freshAcc(), B = await freshAcc();
      const mk = async () => { const d = await mkDep({ date: "2026-11-14", sold: 15 }); const a = await fxAllot(d, ACC[P], 10, REL14, 6); eq([await csh(d), qurt(await allot(a)), await pubLeft(d)], [[24, 15, 0, 4], [10, 6, 0, 0, null], 5], "ฟิกซ์เจอร์ ค"); return { d, a }; }; // ORACLE-EDIT A1.4a2 รอบ 1: ไม่ผ่าน 25 > 24
      const x = await mk(); const v = V(await aHold(x.d, P, 6, N10), "PTD 6"); eq([v.qtyAllot, v.qtyPublic, await csh(x.d), qurt(await allot(x.a)), await pubLeft(x.d)], [4, 2, [24, 15, 6, 0], [10, 6, 4, 0, null], 3], "ค");
      JV(await runRelease(REL14), "คืน"); eq([(await allot(x.a)).releasedQty, (await allot(x.a)).releasedAt !== null], [0, true], "คืน 0");
      const y = await mk(); const r = await aHold(y.d, P, 6, N10, { pol: { freeSale: false } }); codeR(r, "INSUFFICIENT_ALLOTMENT", "ปิดขายอิสระ"); eq(R(r.details).allotLeft, 4, "allotLeft");
      const s = await aHold(y.d, B, 6, N10); codeR(s, "SOLD_OUT", "BP 6"); eq(R(s.details).publicLeft, 5, "publicLeft"); eq(await csh(y.d), [24, 15, 0, 4], "ไม่เปลี่ยน"); await invOk("EX-4");
    });
    await st("EX-5", "[service] จ ต้องขอก่อน (ดำน้ำลึก จ. 16 c12 s2 · ไม่มีโควตา · requestFirst ที่แม่แบบ · ขายอิสระ): ขอ 2 ⇒ AGENT_REQUEST qp 2 หมด +2 ชม. · s2 h2 pub 8 · อนุมัติ +1 ชม. ⇒ AGENT_HOLD หมด อนุมัติ+24 ชม. ตัวนับไม่เปลี่ยน · (แทน) ปฏิเสธ ⇒ h0 pub 10 · (แทน) ไม่ตอบ ⇒ +2 ชม. ตัวกวาด hold+คำขอ EXPIRED pub 10 · (แทน) พนักงานปล่อย ⇒ CANCELLED", async () => {
      const k = await freshAcc(); const T0 = Z("2026-11-12T11:00:00Z"); const out: unknown[] = [];
      const mk = async () => { const d = await mkDep({ k: "DEEP", date: "2026-11-16", sold: 2 }); const v = V(await aHold(d, k, 2, T0, { pol: { requestFirst: true } }), "ขอ"); out.push([v.purpose, iso(v.expiresAt), await csh(d), await pubLeft(d)]); return { d, h: String(v.holdId), r: String(v.requestId) }; };
      const a = await mk(); DV(await decide(a.r, "APPROVE", addMin(T0, 60)), "อนุมัติ"); out.push([(await holdRow(a.h)).purpose, iso((await holdRow(a.h)).expiresAt), (await reqRow(a.r)).status, await csh(a.d)]);
      const b = await mk(); DV(await decide(b.r, "REJECT", addMin(T0, 30)), "ปฏิเสธ"); out.push([(await reqRow(b.r)).status, await csh(b.d), await pubLeft(b.d)]);
      const c = await mk(); JV(await sweep(addMin(T0, 120)), "ไม่ตอบ"); out.push([(await holdRow(c.h)).status, (await reqRow(c.r)).status, await pubLeft(c.d)]);
      const e = await mk(); V(await call(T("releaseHold"), C({ now: addMin(T0, 10) }), { holdId: e.h, reason: "ร้านปล่อย" }), "ปล่อย"); out.push([(await reqRow(e.r)).status, await pubLeft(e.d)]);
      const req = ["AGENT_REQUEST", "2026-11-12T13:00:00.000Z", [12, 2, 2, 0], 8];
      eq(out, [req, ["AGENT_HOLD", "2026-11-13T12:00:00.000Z", "APPROVED", [12, 2, 2, 0]], req, ["REJECTED", [12, 2, 0, 0], 10], req, ["EXPIRED", "EXPIRED", 10], req, ["CANCELLED", 10]], "จ"); await invOk("EX-5");
    });
    await st("EX-6", "[service] ฉ เพดาน A17 = 20: PTD ถือ ACTIVE 18 (ทางจริง) · ขอ 3 ⇒ HOLD_LIMIT {AGENT_SEATS_CAP, 18, 20} · ขอ 2 ⇒ ได้ · ร้านลด A17 เป็น 10 ⇒ hold เดิม 20 ไม่ถูกปล่อย · ขอใหม่ไม่ได้จนต่ำกว่า 10", async () => {
      const k = await freshAcc(); const d = await mkDep({ k: "ST" }); const hs: string[] = [];
      for (const n of [6, 6, 6]) hs.push(String(V(await aHold(d, k, n, NOW, { pol: { maxSeats: 20 } }), `ถือ ${n}`).holdId));
      const r = await aHold(d, k, 3, NOW, { pol: { maxSeats: 20 } }); codeR(r, "HOLD_LIMIT", "ขอ 3", "AGENT_SEATS_CAP"); eq([R(r.details).count, R(r.details).limit], [18, 20], "18/20");
      hs.push(String(V(await aHold(d, k, 2, NOW, { pol: { maxSeats: 20 } }), "ขอ 2").holdId));
      codeR(await aHold(d, k, 1, NOW, { pol: { maxSeats: 10 } }), "HOLD_LIMIT", "A17 10", "AGENT_SEATS_CAP"); eq((await q(`SELECT 1 FROM "TripHold" WHERE "agentAccountId" = $1 AND status = 'ACTIVE'`, [ACC[k]])).length, 4, "hold เดิม");
      V(await aRel(hs[0], k, NOW), "ปล่อย 6"); V(await aRel(hs[1], k, NOW), "ปล่อย 6"); eq(await agentSeats(tA, ACC[k], NOW), 8, "เหลือ 8"); V(await aHold(d, k, 2, NOW, { pol: { maxSeats: 10 } }), "8 + 2 ≤ 10"); await invOk("EX-6");
    });
    await st("EX-7", "[service] ซ T1.6 ยกเลิกรอบที่มี hold โควตา 2 (hold จริงของเอเจนซี่) ⇒ ปล่อย (r +2 บนรอบ CANCELLED) ⇒ งานคืนรอบถัดไป r → 0", async () => {
      const k = await freshAcc(); const d = await mkDep({ k: "DEEP", date: "2026-11-16" }); const a = await fxAllot(d, ACC[k], 4, Z("2026-11-13T17:00:00Z")); const N = Z("2026-11-12T11:00:00Z");
      V(await aHold(d, k, 2, addMin(N, -60)), "ถือ 2"); eq(await csh(d), [12, 0, 2, 2], "ก่อน");
      const c = await call(T("cancelDepartureWithBookings"), SC(), { unitId: uA, departureId: d, expectedVersion: (await dep(d)).version, kind: "EXTERNAL", reason: "พายุเข้า", confirmBookings: 0, idempotencyKey: key() }, { now: N });
      ok(c.ok === true, `T1.6: ${fmt(c)}`); eq([(await dep(d)).status, await csh(d)], ["CANCELLED", [12, 0, 0, 4]], "หลังยกเลิก");
      JV(await runRelease(addMin(N, 15)), "งานคืน"); eq([(await dep(d)).reserved, (await allot(a)).releasedQty], [0, 4], "หลังงาน"); await invOk("EX-7");
    });
  });

  // ═══════════════ ST พายุ ═══════════════
  await group("ST", "พายุ §7.4 รอบ a2 + ยิงซ้ำ a1 ด้วย hold จริง (ไม่มี 40P01 · I1–I12 ระหว่างยิง · จำนวนตรงสูตร)", both(needTF("agentHoldInTx", "agentReleaseInTx", "decideAgentRequestInTx", "runRequestsReconcile"), needAG("suspendAgentAccount", "closeAgentAccount", "createAgentStopSell")), async () => {
    needFx();
    const TS = Z("2027-03-18T17:00:00Z");
    const storm = async (id: string, fs: (() => Promise<Rec>)[], allowed: string[], o: { ms?: number; extra?: () => Promise<string[]> } = {}) => {
      const stop = sampler([tA, tB], o.extra); const rs = await withTimer(par(fs), o.ms ?? 240_000, id); const s = await stop();
      INFO.push(`${id}: ${fs.length} งาน · สุ่มอ่าน ${s.n} · ${Object.entries(rs.reduce<Record<string, number>>((m, r) => { const k = r.ok === true ? "ok" : r.ok === undefined ? "job" : String(r.code ?? r.ok); m[k] = (m[k] ?? 0) + 1; return m; }, {})).map(([k, v]) => `${k}:${v}`).join(" ")}`);
      noThrow(rs, id, allowed); eq(s.viol.filter((v) => !invBase.has(v)), [], `${id}: ค่าคงที่ระหว่างยิง`); return rs;
    };
    /** เปิดงานทีละตัวห่างกัน (ใช้ตัดสิน "เริ่มหลังการกระทำ X เสร็จ") */
    const staggered = async (fs: (() => Promise<Rec>)[], gapMs: number) => Promise.all(fs.map(async (f, i) => { await sleep(i * gapMs); const t0 = Date.now(); const r = await f().catch((e) => ({ ok: "THROW", e: errMsg(e) }) as Rec); return { r, t0 }; }));
    await st("ST-1", "[service] ST-1: 50 คำขอถือ 1 ที่ของเอเจนซี่ (โควตา 10 · ขายอิสระปิด) พร้อมกัน ⇒ สำเร็จ 10 พอดี · ที่เหลือ INSUFFICIENT_ALLOTMENT · 24/0/10/0 · โควตา 10/0/10/0", async () => {
      const k = await freshAcc(); const d = await mkDep(); const a = await fxAllot(d, ACC[k], 10, REL20);
      const rs = await storm("ST-1", Array.from({ length: 50 }, () => () => aHold(d, k, 1, NOW, { pol: { freeSale: false } })), ["INSUFFICIENT_ALLOTMENT", "BUSY"]);
      eq([rs.filter((r) => r.ok === true).length, await csh(d), qurt(await allot(a))], [10, [24, 0, 10, 0], [10, 0, 10, 0, null]], "สำเร็จ 10"); await invOk("ST-1 ท้าย");
    });
    await st("ST-2", "[service] ST-2: 50 PTD + 50 ลูกค้าเว็บ + 20 BP ถือ 1 ที่ · public 4 · โควตา PTD 10 · ขายอิสระ ⇒ ที่นั่งรวม ≤ 14 · PTD ได้จากโควตาครบ 10 (ใช้โควตาก่อน · ไม่มี hold PTD ที่เป็นสาธารณะขณะโควตายังเหลือ) · public ≥ 0", async () => {
      const P = await freshAcc(), B = await freshAcc(); const d = await mkDep({ sold: 10 }); const a = await fxAllot(d, ACC[P], 10, REL20); eq(await pubLeft(d), 4, "เริ่ม public 4");
      const fs: (() => Promise<Rec>)[] = [];
      for (let i = 0; i < 50; i++) fs.push(() => aHold(d, P, 1, NOW), () => call(T("placeHold"), PUB(NOW), { departureId: d, qty: 1, idempotencyKey: key(), capKey: `basket:${hex(16)}` }));
      for (let i = 0; i < 20; i++) fs.push(() => aHold(d, B, 1, NOW));
      await storm("ST-2", fs, ["SOLD_OUT", "INSUFFICIENT_ALLOTMENT", "HOLD_LIMIT", "RATE_LIMITED", "BUSY"]);
      const c = await csh(d); const pa = (await q<{ qa: number; qp: number }>(`SELECT COALESCE(sum("qtyAllot"),0)::int AS qa, COALESCE(sum("qtyPublic"),0)::int AS qp FROM "TripHold" WHERE "departureId" = $1 AND "agentAccountId" = $2 AND status = 'ACTIVE'`, [d, ACC[P]]))[0];
      ok(c[2] <= 14 && c[1] + c[2] + c[3] <= 24, `รวมเกิน: ${fmt(c)}`); eq([pa.qa, qurt(await allot(a))], [10, [10, 0, 10, 0, null]], "โควตาครบ 10"); await invOk("ST-2 ท้าย");
    });
    await st("ST-3", "[service] ST-3: 30 คำขอถือ 1 ที่ของเอเจนซี่เดียว (A17 20) บน 3 รอบ 2 หน่วยพร้อมกัน ⇒ สำเร็จ 20 พอดี · ที่เหลือ HOLD_LIMIT AGENT_SEATS_CAP · ระหว่างยิง Σ ที่นั่ง ≤ 20 เสมอ (I8)", async () => {
      const k = await freshAcc(); const ds = [await mkDep({ k: "ST" }), await mkDep({ k: "ST" }), await mkDep({ k: "U2" })];
      const cap = async () => { const n = await agentSeats(tA, ACC[k], NOW); return n > 20 ? [`I8 ${n}`] : []; };
      const rs = await storm("ST-3", Array.from({ length: 30 }, (_, i) => () => aHold(ds[i % 3], k, 1, NOW, { pol: { maxSeats: 20 } })), ["HOLD_LIMIT", "BUSY"], { extra: cap });
      eq([rs.filter((r) => r.ok === true).length, await agentSeats(tA, ACC[k], NOW)], [20, 20], "สำเร็จ 20"); ok(rs.filter((r) => r.ok === false).every((r) => reasonOf(r) === "AGENT_SEATS_CAP"), "เหตุไม่ใช่ AGENT_SEATS_CAP"); await invOk("ST-3 ท้าย");
    });
    await st("ST-4", "[service] ST-4 (a1 ยิงซ้ำด้วย hold จริง): งานคืน ×2 ∥ ตัวกวาด ∥ เอเจนซี่ถือ ×2 ∥ เอเจนซี่ปล่อย ∥ สาธารณะถือ ×2 ∥ ร้านลดโควตา ×2 ณ เวลาคืน บน 8 รอบ ⇒ คืนครั้งเดียว (event 1 ต่อแถว) · I6 · ไม่มี 40P01", async () => {
      const k = await freshAcc(); const xs: { d: string; a: string; hs: string[] }[] = [];
      for (let i = 0; i < 8; i++) { const d = await mkDep({ k: "ST" }); const a = await fxAllot(d, ACC[k], 20, TS); const hs: string[] = []; for (let j = 0; j < 4; j++) hs.push(String(V(await aHold(d, k, 1, addMin(TS, -61), { pol: { holdMinutes: j % 2 === 0 ? 60 : 91 } }), "ถือก่อน").holdId)); xs.push({ d, a, hs }); }
      const setA = async (x: { d: string; a: string }) => { const cur = await allot(x.a); const f = T("setAllotmentInTx"); return inTx(tA, uA, (tx) => f(tx, C({ now: addMin(TS, -2) }), { departureId: x.d, agentAccountId: ACC[k], qty: cur.qty - 1, expectedQty: cur.qty, releaseAt: TS.toISOString() }) as Promise<unknown>); };
      const fs: (() => Promise<Rec>)[] = [];
      for (const x of xs) { fs.push(() => runRelease(TS), () => runRelease(TS), () => sweep(TS), () => aHold(x.d, k, 1, addMin(TS, -2)), () => aHold(x.d, k, 1, addMin(TS, -2)), () => aRel(x.hs[1], k, TS));
        for (let j = 0; j < 2; j++) fs.push(() => call(T("placeHold"), PUB(addMin(TS, -60)), { departureId: x.d, qty: 1, idempotencyKey: key(), capKey: `basket:${hex(16)}` }), () => setA(x)); }
      await storm("ST-4", fs, ["STATE_CONFLICT", "SOLD_OUT", "HOLD_LIMIT", "RATE_LIMITED", "BUSY", "HOLD_NOT_FOUND", "HOLD_EXPIRED", "CUTOFF_PASSED", "INSUFFICIENT_ALLOTMENT"]);
      JV(await sweep(addMin(TS, 60)), "กวาดท้าย"); JV(await runRelease(addMin(TS, 60)), "คืนท้าย");
      for (const x of xs) eq([(await outbox("agency.allotment.released", "allotmentId", x.a)).length <= 1, (await allot(x.a)).releasedAt !== null], [true, true], `คืนครั้งเดียว ${x.a.slice(-5)}`);
      await invOk("ST-4 ท้าย");
    });
    await st("ST-6", "[service] ST-6: อนุมัติ ∥ ปฏิเสธ ∥ ถอน ∥ ตัวกวาด (ขอบเวลา) ของคำขอเดียว ×25 รอบ ⇒ ผลเดียวต่อคำขอ (APPROVED ⇔ hold AGENT_HOLD หรือถูกถอนหลังอนุมัติ · REJECTED/CANCELLED ⇔ RELEASED · EXPIRED ⇔ EXPIRED) · ไม่มีการตัดสินสำเร็จสองแบบ · I9 I12", async () => {
      const k = await freshAcc(); const X = addMin(NOW, 120); const xs: { d: string; h: string; r: string }[] = [];
      for (let i = 0; i < 25; i++) { const d = await mkDep({ k: "ST" }); const v = V(await aHold(d, k, 1, NOW, { pol: { requestFirst: true } }), "ขอ"); xs.push({ d, h: String(v.holdId), r: String(v.requestId) }); }
      const fs: (() => Promise<Rec>)[] = []; const wins: Rec[][] = xs.map(() => []);
      xs.forEach((x, i) => fs.push(async () => { const r = await decide(x.r, "APPROVE", addMin(X, -0.02)); if (r.ok === true || "settled" in r) wins[i].push({ a: DV(r, "a") }); return r.ok === undefined ? { ok: true } : r; },
        async () => { const r = await decide(x.r, "REJECT", addMin(X, -0.02)); if (r.ok === true || "settled" in r) wins[i].push({ j: DV(r, "j") }); return r.ok === undefined ? { ok: true } : r; },
        () => aRel(x.h, k, addMin(X, -0.02)), () => sweep(X)));
      await storm("ST-6", fs, ["HOLD_NOT_FOUND", "HOLD_EXPIRED", "STATE_CONFLICT", "BUSY"]);
      const bad: string[] = [];
      for (const [i, x] of xs.entries()) {
        const rq = await reqRow(x.r), h = await holdRow(x.h); const okDec = wins[i].map((w) => R(w.a ?? w.j)).filter((v) => !v.fail && v.replayed === false).map((v) => v.settled);
        if (okDec.length > 1) bad.push(`${x.r.slice(-5)} ตัดสินสำเร็จ ${okDec.join(",")}`);
        const pair = `${rq.status}/${h.status}/${h.purpose}`;
        if (!(["APPROVED/ACTIVE/AGENT_HOLD", "APPROVED/RELEASED/AGENT_HOLD", "REJECTED/RELEASED/AGENT_REQUEST", "CANCELLED/RELEASED/AGENT_REQUEST", "EXPIRED/EXPIRED/AGENT_REQUEST"].includes(pair))) bad.push(`${x.r.slice(-5)} ${pair}`);
      }
      eq(bad, [], "ผลเดียว"); JV(await sweep(addMin(X, 2000)), "กวาดท้าย"); await invOk("ST-6 ท้าย");
    });
    await st("ST-7", "[service] ST-7: ระงับบัญชี (suspendAgentAccount) ∥ ถือ ×20 (เปิดห่าง 15 ms) ⇒ ถือที่เริ่มหลังการระงับเสร็จ = AGENT_SUSPENDED ทั้งหมด · ผลอื่น ok/AGENT_SUSPENDED เท่านั้น · ไม่มี 40P01", async () => {
      const k = await freshAcc(); const d = await mkDep({ k: "ST" }); let doneAt = Infinity;
      const stop = sampler([tA, tB]);
      const susp = (async () => { await sleep(100); const r = await acall("suspendAgentAccount", SC(), { agentAccountId: ACC[k] }, { now: NOW }); doneAt = Date.now(); return r; })();
      const rs = await withTimer(staggered(Array.from({ length: 20 }, () => () => aHold(d, k, 1, NOW)), 15), 120_000, "ST-7"); const sr = await susp; const s = await stop();
      ok(sr.ok === true, `ระงับ: ${fmt(sr)}`); noThrow(rs.map((x) => x.r), "ST-7", ["AGENT_SUSPENDED", "BUSY"]);
      eq(rs.filter((x) => x.t0 > doneAt && x.r.ok === true).length, 0, "ถือที่เริ่มหลังระงับสำเร็จ"); eq(s.viol.filter((v) => !invBase.has(v)), [], "ค่าคงที่ระหว่างยิง");
      INFO.push(`ST-7: ok ${rs.filter((x) => x.r.ok === true).length} · ระงับ ${rs.filter((x) => x.r.code === "AGENT_SUSPENDED").length}`); await invOk("ST-7 ท้าย");
    });
    await st("ST-8", "[service] ST-8: หยุดขายระบุรอบ ∥ ถือ ×20 · หยุดขายทั้งสินค้า ∥ ถือ ×20 (เปิดห่าง 15 ms) ⇒ ถือที่เริ่มหลังหยุดขาย commit = SLOT_CLOSED AGENT_STOP_SELL ทั้งหมด (ทั้งสองแบบ · ไม่มีช่องแข่ง MINOR-11)", async () => {
      const k = await freshAcc(); const d1 = await mkDep({ k: "SS", date: "2027-03-26" }), d2 = await mkDep({ k: "SS", date: "2027-03-27" }); const ids: string[] = [];
      try {
        for (const [what, d, scope] of [["รอบ", d1, { slotId: d1 }], ["สินค้า", d2, { productId: PRD.SS.id }]] as const) {
          let doneAt = Infinity;
          const ssp = (async () => { await sleep(100); const r = await acall("createAgentStopSell", SC(), { agentAccountId: ACC[k], reason: "พายุ", ...scope }, { now: NOW }); doneAt = Date.now(); if (r.ok === true) ids.push(String(r.id)); return r; })();
          const rs = await withTimer(staggered(Array.from({ length: 20 }, () => () => aHold(d, k, 1, NOW)), 15), 120_000, `ST-8 ${what}`); ok((await ssp).ok === true, "หยุดขาย");
          noThrow(rs.map((x) => x.r), `ST-8 ${what}`, ["SLOT_CLOSED", "BUSY"]); eq(rs.filter((x) => x.t0 > doneAt && x.r.ok === true).length, 0, `${what}: ถือหลังหยุดขาย`);
        }
      } finally { for (const id of ids) await call(AG("liftAgentStopSell"), SC(), { id }, { now: NOW }); }
      await invOk("ST-8 ท้าย");
    });
    await st("ST-9", "[service] ST-9 (a1 ยิงซ้ำด้วย hold จริง): ลูกค้าเว็บถือหลายรอบ ∥ งานคืนของรอบเหล่านั้น ∥ เอเจนซี่ถือบนรอบเดียวกัน (ชั้น 0 ต่างคีย์) 3 รอบ × 8 ⇒ ไม่มี 40P01 · ค่าคงที่", async () => {
      const k = await freshAcc(); const ds: string[] = []; for (let i = 0; i < 3; i++) { const d = await mkDep({ k: "ST" }); await fxAllot(d, ACC[k], 10, TS); ds.push(d); }
      const fs: (() => Promise<Rec>)[] = [];
      for (let i = 0; i < 8; i++) { for (const d of ds) fs.push(() => call(T("placeHold"), PUB(addMin(TS, -30)), { departureId: d, qty: 2, idempotencyKey: key(), capKey: `basket:${hex(16)}` }), () => aHold(d, k, 1, addMin(TS, -30))); fs.push(() => runRelease(TS)); }
      await storm("ST-9", fs, ["SOLD_OUT", "HOLD_LIMIT", "RATE_LIMITED", "BUSY", "INSUFFICIENT_ALLOTMENT"]); await invOk("ST-9 ท้าย");
    });
    await st("ST-12", "[service] ST-12 (a1 ยิงซ้ำด้วย hold จริง): ดึงโควตาหน้าร้าน ×3 ∥ เอเจนซี่ถือจากโควตาเดียวกัน ×3 ∥ ร้านลดโควตา บน 6 รอบ ⇒ ไม่ติดลบ · used+held+rtp ≤ qty · qty ≤ เดิม", async () => {
      const k = await freshAcc(); const N = addMin(TS, -120); const xs: { d: string; a: string }[] = [];
      for (let i = 0; i < 6; i++) { const d = await mkDep({ k: "ST", capacity: 20, sold: 5 }); xs.push({ d, a: await fxAllot(d, ACC[k], 8, TS) }); }
      const fp = T("pullAllotmentForCounterInTx"), fset = T("setAllotmentInTx"); const fs: (() => Promise<Rec>)[] = [];
      for (const x of xs) { for (let j = 0; j < 3; j++) fs.push(() => inTx(tA, uA, (tx) => fp(tx, C({ now: N }), { departureId: x.d, allotmentId: x.a, qty: 2 }) as Promise<unknown>), () => aHold(x.d, k, 2, N, { pol: { freeSale: false } }));
        fs.push(async () => { const c = await allot(x.a); return inTx(tA, uA, (tx) => fset(tx, C({ now: N }), { departureId: x.d, agentAccountId: ACC[k], qty: Math.max(0, c.qty - 1), expectedQty: c.qty, releaseAt: TS.toISOString() }) as Promise<unknown>); }); }
      await storm("ST-12", fs, ["SOLD_OUT", "STATE_CONFLICT", "INSUFFICIENT_ALLOTMENT", "BUSY"]);
      for (const x of xs) { const a = await allot(x.a); ok(a.qty >= 0 && a.qty <= 8 && a.used + a.held + a.returnedToPublic <= a.qty, `โควตา ${fmt(qurt(a))}`); }
      await invOk("ST-12 ท้าย");
    });
    await st("ST-13", "[service] ST-13: ระงับ/ปิดบัญชี ∥ อนุมัติคำขอ ×10 ∥ reconcile ⇒ อนุมัติที่เริ่มหลังระงับเสร็จ = fail AGENT_SUSPENDED · คำขอที่ไม่อนุมัติคง PENDING · ไม่มี 40P01 · I9 I12", async () => {
      const k = await freshAcc(); const xs: string[] = []; for (let i = 0; i < 10; i++) { const d = await mkDep({ k: "ST" }); xs.push(String(V(await aHold(d, k, 1, NOW, { pol: { requestFirst: true } }), "ขอ").requestId)); }
      let doneAt = Infinity; const stop = sampler([tA, tB]);
      const susp = (async () => { await sleep(60); const r = await acall("suspendAgentAccount", SC(), { agentAccountId: ACC[k] }, { now: NOW }); doneAt = Date.now(); return r; })();
      const rec = reconcile(addMin(NOW, 1));
      const rs = await withTimer(staggered(xs.map((r) => () => decide(r, "APPROVE", addMin(NOW, 1))), 15), 120_000, "ST-13"); await susp; JV(await rec, "reconcile"); const s = await stop();
      const bad = rs.filter((x) => x.t0 > doneAt).map((x) => DV(x.r, "อนุมัติ")).filter((v) => v.settled === "APPROVED" && v.replayed === false && !v.fail);
      eq(bad.length, 0, "อนุมัติหลังระงับสำเร็จ"); ok(!rs.some((x) => isDeadlock(x.r)), "40P01"); eq(s.viol.filter((v) => !invBase.has(v)), [], "ค่าคงที่");
      for (const [i, r] of xs.entries()) { const v = DV(rs[i].r, "อนุมัติ"); const st0 = String((await reqRow(r)).status); ok(v.fail === "AGENT_SUSPENDED" ? st0 === "PENDING" : st0 === "APPROVED", `คำขอ ${r.slice(-5)}: ${st0} · ${fmt(v)}`); }
      await invOk("ST-13 ท้าย");
    });
    await st("ST-14", "[service] ST-14: reconcile ×2 ∥ ตัวกวาด ∥ อนุมัติ บน 20 คำขอ (ครึ่งหนึ่ง hold หมดเวลา ณ เวลากวาด · 4 ใบฟิกซ์เจอร์ I9 พัง) ⇒ ไม่มี 40P01 · หลังจบ I9 ถูก (ไม่มีคำขอ PENDING ที่ hold ไม่ ACTIVE) · คำขอแต่ละใบสถานะสุดท้ายเดียว", async () => {
      const k = await freshAcc(); const X = addMin(NOW, 120); const xs: { h: string; r: string }[] = [];
      for (let i = 0; i < 20; i++) { const d = await mkDep({ k: "ST" }); const v = V(await aHold(d, k, 1, NOW, { pol: { requestFirst: true, requestHours: i % 2 === 0 ? 2 : 5 } }), "ขอ"); xs.push({ h: String(v.holdId), r: String(v.requestId) }); }
      for (const x of xs.slice(16)) await fxBreakHold(x.h, "EXPIRED");
      invBase = new Set([...invBase, ...(await invViol([tA, tB]))]); // ฟิกซ์เจอร์ I9 พังโดยตั้งใจ (4 ใบ) — ไม่นับระหว่างยิง · ต้องหายหลัง reconcile (ตรวจท้ายข้อ)
      const fs: (() => Promise<Rec>)[] = [() => reconcile(X), () => reconcile(X), () => sweep(X)];
      for (const x of xs) fs.push(async () => { const r = await decide(x.r, "APPROVE", addMin(X, -0.02)); return r.ok === undefined ? { ok: true } : r; });
      await storm("ST-14", fs, ["BUSY"]); JV(await reconcile(addMin(X, 5)), "reconcile ท้าย");
      eq((await q(`SELECT r.id FROM "AgentRequest" r JOIN "TripHold" h ON h.id = r."holdId" WHERE r."agentAccountId" = $1 AND r.status = 'PENDING' AND h.status <> 'ACTIVE'`, [ACC[k]])).length, 0, "I9 หลังจบ");
      await invOk("ST-14 ท้าย");
    });
    await st("ST-17", "[service] ST-17 (a1 ยิงซ้ำด้วย hold จริง): ยกเลิกรอบแบบง่าย+ธง ∥ รวมรอบ+ธง ∥ งานคืน ∥ เอเจนซี่ถือจากโควตา บนรอบที่มีแต่โควตา ×6 ⇒ ผลเดียว · รอบ CANCELLED ไม่มี hold ACTIVE และ reserved 0", async () => {
      const k = await freshAcc(); const N = Z("2027-03-10T03:00:00Z"); const xs: { d: string; t: string }[] = [];
      for (let i = 0; i < 6; i++) { const d = await mkDep({ k: "DEEP", date: "2027-03-28" }); const t = await mkDep({ k: "DEEP", date: "2027-03-28", hm: "14:00" }); await q(`UPDATE "TripDeparture" SET "minPax" = 4 WHERE id = $1`, [d]); await fxAllot(d, ACC[k], 3, BKK("2027-03-26", "00:00")); xs.push({ d, t }); }
      const fs: (() => Promise<Rec>)[] = [];
      for (const x of xs) fs.push(() => call(T("cancelDeparture"), SC(), { unitId: uA, departureId: x.d, reason: "ลมแรง", releaseAgentQuota: true }, { now: N }),
        () => call(T("decideBelowMin"), SC(), { unitId: uA, departureId: x.d, decision: "MERGE", targetDepartureId: x.t, releaseAgentQuota: true }, { now: N }),
        () => runRelease(N), () => aHold(x.d, k, 2, N, { pol: { freeSale: false } }));
      await storm("ST-17", fs, ["HAS_BOOKINGS", "MERGE_NEEDS_BOOKINGS", "FORBIDDEN_TRANSITION", "NOT_BELOW_MIN", "STATE_CONFLICT", "SLOT_CLOSED", "SOLD_OUT", "MERGE_TARGET_INVALID", "BUSY", "INSUFFICIENT_ALLOTMENT"]);
      for (const x of xs) { const d = await dep(x.d); if (d.status === "CANCELLED") eq([(await q(`SELECT 1 FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [x.d])).length, d.reserved], [0, 0], `รอบ ${x.d.slice(-5)}`); }
      await invOk("ST-17 ท้าย");
    });
  });

  // ═══════════════ P มติรอบ 9 (§17 P1–P7) + รายการ "ตัดสินด้วยการอ่านไม่ได้" ของผู้ตรวจโค้ด — ผู้เขียนข้อสอบ A1.4a2 รอบ 2 ═══════════════
  await group("P", "มติ §17 P1–P7 + ข้อของผู้ตรวจโค้ด (advisory A17 ใน tx เดียว · ถือข้ามรอบ/หน่วยไม่เกินเพดาน · กวาดใน tx อนุมัติที่มีรายการรอ · hold เกินเวลาเริ่ม)",
    both(needTF("agentHoldInTx", "agentReleaseInTx", "decideAgentRequestInTx", "convertHold", "convertHoldInTx", "releaseHold", "extendHold", "placeHold", "agentSlotsOf", "runRequestsReconcile", "joinWaitlist", "holdCapKeyHash"), needAS(...AGENT_SIDE_FNS), needAG(...AGENCY_A2_FNS)), async () => {
    needFx();
    const place = (k: string, d: string, qty: number, now: Date | string, ky = key()) => scall("placeAgentHold", actor(k), { departureId: d, qty, idempotencyKey: ky }, { now: new Date(now) });
    const snap = async (d: string, h: string, r?: string) => ({ c: await csh(d), h: await holdRow(h), r: r ? (await reqRow(r)).status : null });
    const rawTx = (tx: unknown) => tx as { $queryRawUnsafe: (sql: string, ...p: unknown[]) => Promise<Rec[]> };
    /** INSERT หลายแถวคำสั่งเดียว (ฟิกซ์เจอร์จำนวนมาก · คอลัมน์ตามแถวแรกที่ insertSql เติมค่า) */
    const insertMany = async (table: string, rows: Rec[]) => {
      if (!rows.length) return; const first = await insertSql(table, rows[0]); const ks = first.sql.slice(first.sql.indexOf("(") + 1, first.sql.indexOf(")")).split(", ").map((x) => x.replace(/"/g, ""));
      const base: Rec = Object.fromEntries(ks.map((k, i) => [k, first.params[i]]));
      for (let i = 0; i < rows.length; i += 200) {
        const part = rows.slice(i, i + 200); const params: unknown[] = [];
        const vals = part.map((r) => `(${ks.map((k) => { params.push(k in r ? r[k] : base[k]); return `$${params.length}`; }).join(", ")})`).join(", ");
        await pool.query(`INSERT INTO "${table}" (${ks.map((k) => `"${k}"`).join(", ")}) VALUES ${vals}`, params);
      }
    };

    await st("P-1", "[service] P1 (MAJOR-1): hold ของเอเจนซี่ qtyAllot 0 (AGENT_HOLD และ AGENT_REQUEST · ถือจริงทางเอเจนซี่) ผ่านทุกทางแปลง — convertHold (บริการ) · convertHold ด้วย ctx แบบ convertHoldAction (STAFF COUNTER นาฬิกาจริง · action = ส่งต่อ 1 บรรทัด) · convertHoldInTx (STAFF/SYSTEM) · convertHoldForBookingInTx (ทางการจอง) ⇒ STATE_CONFLICT AGENCY_NOT_ENABLED · ตัวนับ/hold/คำขอไม่เปลี่ยน (sold ไม่ขยับ = ไม่มีขายโดยไม่มีการจอง) · ตัวควบคุม: hold ของพนักงานแปลงได้ตามปกติ", async () => {
      const act = stripComments(read(TM + "capacity-actions.ts"));
      ok(/export async function convertHoldAction\(unitSlug: string, input: unknown\) \{\s*return cap\.convertHold\(await staffCtx\(unitSlug, SELL\), input\);\s*\}/.test(act), "convertHoldAction ไม่ใช่การส่งต่อ cap.convertHold(staffCtx) ตรงตัว — ctx แบบ action ในข้อนี้ไม่แทนทางจริง");
      ok(/channel: "COUNTER" as const, actor: \{ kind: "STAFF" as const, userId: auth\.user\.id \}/.test(act), "staffCtx ไม่ใช่ STAFF/COUNTER");
      const convFB = CAPF.mod?.convertHoldForBookingInTx; ok(typeof convFB === "function", "capacity.ts ไม่ส่งออก convertHoldForBookingInTx");
      const k = await freshAcc(); const bad: string[] = [];
      for (const purpose of ["AGENT_HOLD", "AGENT_REQUEST"] as const) {
        const d = await mkDep({ k: "DEEP", sold: 2 });
        const v = V(await aHold(d, k, 2, NOW, { pol: { requestFirst: purpose === "AGENT_REQUEST" } }), `ถือ ${purpose}`); const h = String(v.holdId), r = v.requestId ? String(v.requestId) : undefined;
        eq([v.purpose, v.qtyAllot, v.qtyPublic, v.allotmentId, !!r], [purpose, 0, 2, null, purpose === "AGENT_REQUEST"], `ฟิกซ์เจอร์ ${purpose} qtyAllot 0`);
        const before = await snap(d, h, r); eq([before.c, before.r], [[12, 2, 2, 0], r ? "PENDING" : null], `ก่อน ${purpose}`);
        const N5 = addMin(NOW, 5); const actionCtx = { tenantId: tA, unitId: uA, channel: "COUNTER", actor: { kind: "STAFF", userId: USR.oa } };
        const entries: [string, () => Promise<Rec>][] = [
          ["convertHold", () => call(T("convertHold"), C({ now: N5 }), { holdId: h })],
          ["convertHoldAction-ctx", () => call(T("convertHold"), actionCtx, { holdId: h })],
          ["convertHoldInTx STAFF", () => inTx(tA, uA, (tx) => T("convertHoldInTx")(tx, C({ now: N5 }), { holdId: h }) as Promise<unknown>)],
          ["convertHoldInTx SYSTEM", () => inTx(tA, uA, (tx) => T("convertHoldInTx")(tx, SYS(N5), { holdId: h }) as Promise<unknown>)],
          ["convertHoldForBookingInTx", () => inTx(tA, uA, (tx) => (convFB as AnyFn)(tx, C({ now: N5 }), { holdId: h }, rid("bk")) as Promise<unknown>)],
        ];
        for (const [what, f] of entries) { const res = await f(); if (!(res.ok === false && res.code === "STATE_CONFLICT" && reasonOf(res) === "AGENCY_NOT_ENABLED")) bad.push(`${purpose} ${what}: ${fmt(res)}`); }
        const after = await snap(d, h, r); if (!isDeepStrictEqual(after, before)) bad.push(`${purpose}: เปลี่ยน ${fmt([before.c, before.h.status, before.r])} → ${fmt([after.c, after.h.status, after.r])}`);
      }
      eq(bad, [], "ทางแปลงที่ไม่ปฏิเสธ hold เอเจนซี่ qtyAllot 0");
      const d2 = await mkDep({ k: "ST" }); const sh = V(await call(T("placeHold"), C({ now: NOW }), { departureId: d2, qty: 1, idempotencyKey: key() }), "ตัวควบคุม: พนักงานถือ");
      V(await call(T("convertHold"), C({ now: addMin(NOW, 1) }), { holdId: sh.holdId }), "ตัวควบคุม: พนักงานแปลง hold ของตัวเอง"); eq(await csh(d2), [60, 1, 0, 0], "ตัวควบคุม: sold +1");
      await invOk("P-1");
    });
    await st("P-2", "[service] P1: ผู้กระทำ PUBLIC ที่รู้ holdId และส่ง capKey ของเอเจนซี่ (agent:<acc> · ตรวจแล้วว่าแฮชตรง capKeyHash ของ hold) ⇒ convertHold / releaseHold / extendHold = HOLD_NOT_FOUND · hold/ตัวนับไม่เปลี่ยน · ตัวควบคุม: PUBLIC ปล่อย hold ของตัวเองด้วย capKey ของตัวเองได้", async () => {
      const k = await freshAcc(); const bad: string[] = [];
      for (const purpose of ["AGENT_HOLD", "AGENT_REQUEST"] as const) {
        const d = await mkDep(); const v = V(await aHold(d, k, 2, NOW, { pol: { requestFirst: purpose === "AGENT_REQUEST" } }), "ถือ"); const h = String(v.holdId), r = v.requestId ? String(v.requestId) : undefined;
        const capKey = `agent:${ACC[k]}`; eq((await holdRow(h)).capKeyHash, T("holdCapKeyHash")(capKey), "ตัวควบคุม: capKey agent:<acc> ตรงแฮชของ hold (ถ้าด่านรั่ว PUBLIC จะผ่าน)");
        const before = await snap(d, h, r);
        for (const [n, inp] of [["convertHold", { holdId: h, capKey }], ["releaseHold", { holdId: h, reason: "ลอง", capKey }], ["extendHold", { holdId: h, capKey }]] as const) {
          const res = await call(T(n), PUB(addMin(NOW, 5)), inp); if (!(res.ok === false && res.code === "HOLD_NOT_FOUND")) bad.push(`${purpose} PUBLIC ${n}: ${fmt(res)}`);
        }
        if (!isDeepStrictEqual(await snap(d, h, r), before)) bad.push(`${purpose}: hold/ตัวนับเปลี่ยน`);
      }
      eq(bad, [], "PUBLIC แตะ hold เอเจนซี่");
      const d = await mkDep(); const ck = `basket:${hex(16)}`; const ph = V(await call(T("placeHold"), PUB(NOW), { departureId: d, qty: 1, idempotencyKey: key(), capKey: ck }), "ตัวควบคุม: PUBLIC ถือ");
      V(await call(T("releaseHold"), PUB(addMin(NOW, 5)), { holdId: ph.holdId, reason: "ปล่อย", capKey: ck }), "ตัวควบคุม: PUBLIC ปล่อยของตัวเอง"); await invOk("P-2");
    });
    await st("P-3", "[service] P2: คีย์ซ้ำ — hold เดิมมีชีวิต ⇒ ผลเดิม duplicated true (holdStatus ACTIVE · ชั้น agency HELD/REQUESTED holdId เดิม) · เลยเวลา (ยังไม่กวาด/กวาดแล้ว) ⇒ EXPIRED · ปล่อยแล้ว ⇒ RELEASED · แปลงแล้ว (ฟิกซ์เจอร์) ⇒ CONVERTED · ไม่มีผลใดเป็น HELD/REQUESTED คู่กับ expiresAt ที่ผ่านแล้ว · ไม่สร้าง hold ใหม่", async () => {
      const k = await freshAcc(); const ST60 = [60, 0, 0, 0];
      // ชั้น trips
      const d1 = await mkDep({ k: "ST" }); const ky1 = key(); const v1 = V(await aHold(d1, k, 1, NOW, { key: ky1, pol: { holdMinutes: 60 } }), "ถือ 60 นาที");
      const live = V(await aHold(d1, k, 1, addMin(NOW, 30), { key: ky1 }), "ซ้ำขณะมีชีวิต"); eq([live.duplicated, live.holdId, live.holdStatus ?? "ACTIVE", iso(live.expiresAt)], [true, v1.holdId, "ACTIVE", addMin(NOW, 60).toISOString()], "trips ซ้ำขณะ ACTIVE");
      const ex = V(await aHold(d1, k, 1, addMin(NOW, 61), { key: ky1 }), "ซ้ำหลังเลยเวลา (ยังไม่กวาด)"); eq([ex.duplicated, ex.holdId, ex.holdStatus], [true, v1.holdId, "EXPIRED"], "trips เลยเวลายังไม่กวาด");
      JV(await sweep(addMin(NOW, 62)), "กวาด"); const ex2 = V(await aHold(d1, k, 1, addMin(NOW, 63), { key: ky1 }), "ซ้ำหลังกวาด"); eq([ex2.duplicated, ex2.holdId, ex2.holdStatus], [true, v1.holdId, "EXPIRED"], "trips หลังกวาด");
      eq(await csh(d1), ST60, "trips ไม่สร้างใหม่หลังหมดเวลา");
      const d2 = await mkDep({ k: "ST" }); const ky2 = key(); const v2 = V(await aHold(d2, k, 1, NOW, { key: ky2 }), "ถือ"); V(await aRel(String(v2.holdId), k, addMin(NOW, 1)), "ปล่อย");
      const rl = V(await aHold(d2, k, 1, addMin(NOW, 2), { key: ky2 }), "ซ้ำหลังปล่อย"); eq([rl.duplicated, rl.holdId, rl.holdStatus], [true, v2.holdId, "RELEASED"], "trips หลังปล่อย"); eq(await csh(d2), ST60, "ไม่สร้างใหม่");
      const d3 = await mkDep({ k: "ST" }); const ky3 = key(); const v3 = V(await aHold(d3, k, 1, NOW, { key: ky3 }), "ถือ");
      await q(`UPDATE "TripHold" SET status = 'CONVERTED', "updatedAt" = now() WHERE id = $1`, [v3.holdId]); await q(`UPDATE "TripDeparture" SET held = held - 1, sold = sold + 1 WHERE id = $1`, [d3]); // ฟิกซ์เจอร์ "แปลงแล้ว" (ทางแปลงจริงปิดสำหรับเอเจนซี่จน A1.5)
      const cv = V(await aHold(d3, k, 1, addMin(NOW, 2), { key: ky3 }), "ซ้ำหลังแปลง"); eq([cv.duplicated, cv.holdId, cv.holdStatus], [true, v3.holdId, "CONVERTED"], "trips หลังแปลง"); eq(await csh(d3), [60, 1, 0, 0], "ไม่สร้างใหม่");
      // ชั้น agency
      const bad: string[] = []; const chk = (r: Rec, now: Date, exp: string, hid: unknown, what: string) => {
        if (r.ok !== true) { bad.push(`${what}: ${fmt(r)}`); return; }
        if (["HELD", "REQUESTED"].includes(String(r.status)) && new Date(String(r.expiresAt)).getTime() <= now.getTime()) bad.push(`${what}: ${r.status} คู่กับ expiresAt ที่ผ่านแล้ว ${String(r.expiresAt)}`);
        if (r.status !== exp || r.holdId !== hid) bad.push(`${what}: status ${fmt(r.status)} holdId ${fmt(r.holdId === hid)} ต้อง ${exp}`);
      };
      const e1 = await mkDep({ k: "ST" }); const ka = key(); const a1 = await place(k, e1, 1, NOW, ka); ok(a1.ok === true && a1.status === "HELD", fmt(a1));
      chk(await place(k, e1, 1, addMin(NOW, 10), ka), addMin(NOW, 10), "HELD", a1.holdId, "agency ซ้ำขณะมีชีวิต");
      chk(await place(k, e1, 1, addMin(NOW, 1441), ka), addMin(NOW, 1441), "EXPIRED", a1.holdId, "agency ซ้ำหลังเลยเวลา (ยังไม่กวาด)");
      const e2 = await mkDep({ k: "ST" }); const kb = key(); const a2 = await place(k, e2, 1, NOW, kb); ok((await scall("releaseAgentHold", actor(k), { holdId: a2.holdId }, { now: addMin(NOW, 1) })).ok === true, "ปล่อย");
      chk(await place(k, e2, 1, addMin(NOW, 2), kb), addMin(NOW, 2), "RELEASED", a2.holdId, "agency ซ้ำหลังปล่อย");
      const e3 = await mkDep({ k: "ST" }); const kc = key(); const a3 = await place(k, e3, 1, NOW, kc);
      await q(`UPDATE "TripHold" SET status = 'CONVERTED', "updatedAt" = now() WHERE id = $1`, [a3.holdId]); await q(`UPDATE "TripDeparture" SET held = held - 1, sold = sold + 1 WHERE id = $1`, [e3]);
      chk(await place(k, e3, 1, addMin(NOW, 2), kc), addMin(NOW, 2), "CONVERTED", a3.holdId, "agency ซ้ำหลังแปลง");
      const kr = await freshAcc(); await setV(tA, USR.oa, [{ key: "agency.quota.requestFirst", scope: "AGENT", scopeId: ACC[kr], value: true }]);
      const e4 = await mkDep({ k: "ST" }); const kd = key(); const a4 = await place(kr, e4, 1, NOW, kd); ok(a4.status === "REQUESTED", fmt(a4));
      chk(await place(kr, e4, 1, addMin(NOW, 5), kd), addMin(NOW, 5), "REQUESTED", a4.holdId, "agency คำขอซ้ำขณะมีชีวิต");
      chk(await place(kr, e4, 1, addMin(NOW, 121), kd), addMin(NOW, 121), "EXPIRED", a4.holdId, "agency คำขอซ้ำหลังเลยเวลา");
      eq(bad, [], "ผลคีย์ซ้ำชั้น agency"); eq([await csh(e1), await csh(e2), await csh(e4)], [[60, 0, 1, 0], ST60, [60, 0, 1, 0]], "ไม่สร้าง hold ใหม่");
      JV(await sweep(addMin(NOW, 1500)), "กวาดท้าย"); await invOk("P-3");
    });
    await st("P-4", "[service] P3: คีย์เดิมของเอเจนซี่เดียว กับรอบอื่นของหน่วยเดียวกัน / รอบของหน่วยอื่น ⇒ IDEMPOTENCY_CONFLICT (trips และชั้น agency) · คีย์ที่เก็บ ag:<acc>:<key> ไม่ต่อ @unit · เอเจนซี่อื่นใช้คีย์ดิบเดียวกันได้อิสระ (ทั้งสองหน่วย) · ตัวควบคุมทางพนักงาน: คีย์ยังเป็น …@unit · คีย์เดิมหน่วยอื่น ⇒ hold ใหม่ (พฤติกรรมเดิม)", async () => {
      const k = await freshAcc(), k2 = await freshAcc(), k3 = await freshAcc(); const d = await mkDep(), dSame = await mkDep(), dOther = await mkDep({ k: "U2" }); const ky = key();
      const v = V(await aHold(d, k, 2, NOW, { key: ky }), "ครั้งแรก"); eq((await holdRow(String(v.holdId))).idempotencyKey, `ag:${ACC[k]}:${ky}`, "คีย์ที่เก็บ");
      codeR(await aHold(dSame, k, 2, NOW, { key: ky }), "IDEMPOTENCY_CONFLICT", "รอบอื่น หน่วยเดียวกัน");
      codeR(await aHold(dOther, k, 2, NOW, { key: ky, unit: uA }), "IDEMPOTENCY_CONFLICT", "รอบของหน่วยอื่น (ctx หน่วยเดิม)");
      codeR(await aHold(dOther, k, 2, NOW, { key: ky, unit: uA2 }), "IDEMPOTENCY_CONFLICT", "รอบของหน่วยอื่น (ctx หน่วยนั้น)");
      const o = V(await aHold(d, k2, 2, NOW, { key: ky }), "เอเจนซี่อื่น คีย์ดิบเดียวกัน"); const o3 = V(await aHold(dOther, k3, 2, NOW, { key: ky }), "เอเจนซี่ที่สาม หน่วยอื่น คีย์ดิบเดียวกัน");
      ok(o.duplicated === false && o3.duplicated === false && new Set([v.holdId, o.holdId, o3.holdId]).size === 3, "เอเจนซี่อื่นไม่อิสระ");
      eq([await csh(d), await csh(dSame), await csh(dOther)], [[24, 0, 4, 0], [24, 0, 0, 0], [20, 0, 2, 0]], "ตัวนับ");
      const ka = await freshAcc(); const kyA = key(); ok((await place(ka, d, 1, NOW, kyA)).ok === true, "agency ครั้งแรก");
      failIs(await place(ka, dSame, 1, NOW, kyA), "IDEMPOTENCY_CONFLICT", "agency รอบอื่นหน่วยเดียวกัน"); failIs(await place(ka, dOther, 1, NOW, kyA), "IDEMPOTENCY_CONFLICT", "agency หน่วยอื่น");
      const sk = key(); const s1 = V(await call(T("placeHold"), C({ now: NOW }), { departureId: d, qty: 1, idempotencyKey: sk }), "STAFF uA");
      ok(String((await holdRow(String(s1.holdId))).idempotencyKey).endsWith(`@${uA}`), `ตัวควบคุม STAFF: คีย์ต้องยังเป็น …@unit ได้ ${fmt((await holdRow(String(s1.holdId))).idempotencyKey)}`);
      codeR(await call(T("placeHold"), C({ now: NOW }), { departureId: dSame, qty: 1, idempotencyKey: sk }), "IDEMPOTENCY_CONFLICT", "STAFF รอบอื่นหน่วยเดียวกัน (เดิม)");
      const s2 = V(await call(T("placeHold"), C({ now: NOW, unit: uA2 }), { departureId: dOther, qty: 1, idempotencyKey: sk }), "STAFF หน่วยอื่น คีย์เดิม (เดิม: hold ใหม่)"); ok(s2.holdId !== s1.holdId, "STAFF หน่วยอื่นต้องได้ hold ใหม่");
      await invOk("P-4");
    });
    await st("P-5", "[service] P4 + §19 Q1: สินค้า DRAFT — ไม่อยู่ใน agentSlotsOf · agentAvailability ของ DRAFT และ ARCHIVED = สินค้าไม่มีจริงทุกไบต์ · ถือไม่ได้: trips NOT_FOUND รหัส+ข้อความเท่ารอบไม่มีจริง · ชั้น agency ผลเท่ารอบไม่มีจริงทุกไบต์ · ไม่เปลี่ยน · เผยแพร่แล้ว ⇒ เห็นและถือได้", async () => {
      const pk = `DR${hex(2)}`.toUpperCase(); await mkProd(pk, uA, 20); await q(`UPDATE "TripProduct" SET status = 'DRAFT', "publishedAt" = NULL WHERE id = $1`, [PRD[pk].id]);
      const d = await mkDep({ k: pk }); const k = await freshAcc();
      eq((await slots(k, pk, NOW)).map((x) => x.slotId), [], "agentSlotsOf DRAFT");
      const avIn = { from: "2027-03-01", to: "2027-04-30" };
      // ORACLE-EDIT A1.4a2 รอบ 3 (มติ §19 Q1): agentAvailability ของสินค้าที่ไม่เปิดขาย (DRAFT · ARCHIVED) = สินค้าที่ไม่มีจริงทุกไบต์ (เดิมบันทึกเป็นข้อเท็จจริง {ok:true, items:[]})
      const avNo = await scall("agentAvailability", actor(k), { productId: rid("noprod"), ...avIn }, { now: NOW }); failIs(avNo, "NOT_FOUND", "ตัวควบคุม: สินค้าไม่มีจริง");
      const av = await scall("agentAvailability", actor(k), { productId: PRD[pk].id, ...avIn }, { now: NOW }); eq(JSON.stringify(av), JSON.stringify(avNo), "agentAvailability DRAFT = ไม่มีจริงทุกไบต์");
      await q(`UPDATE "TripProduct" SET status = 'ARCHIVED' WHERE id = $1`, [PRD[pk].id]); eq(JSON.stringify(await scall("agentAvailability", actor(k), { productId: PRD[pk].id, ...avIn }, { now: NOW })), JSON.stringify(avNo), "agentAvailability ARCHIVED = ไม่มีจริงทุกไบต์");
      failIs(await place(k, d, 1, NOW), "NOT_FOUND", "agency ถือ ARCHIVED"); await q(`UPDATE "TripProduct" SET status = 'DRAFT' WHERE id = $1`, [PRD[pk].id]);
      const tr = await aHold(d, k, 1, NOW), trNo = await aHold(rid("nodep"), k, 1, NOW, { unit: uA }); codeR(tr, "NOT_FOUND", "trips ถือ DRAFT"); eq([tr.code, tr.messageTh], [trNo.code, trNo.messageTh], "trips: เท่ารอบไม่มีจริง");
      const ar = await place(k, d, 1, NOW), arNo = await place(k, rid("nodep"), 1, NOW); failIs(ar, "NOT_FOUND", "agency ถือ DRAFT"); eq(JSON.stringify(ar), JSON.stringify(arNo), "agency: เท่ารอบไม่มีจริงทุกไบต์");
      eq(await csh(d), [20, 0, 0, 0], "ไม่เปลี่ยน");
      await q(`UPDATE "TripProduct" SET status = 'ACTIVE', "publishedAt" = now() WHERE id = $1`, [PRD[pk].id]);
      ok((await slots(k, pk, NOW)).some((x) => x.slotId === d), "เผยแพร่แล้วต้องเห็นใน agentSlotsOf");
      const av2 = await scall("agentAvailability", actor(k), { productId: PRD[pk].id, ...avIn }, { now: NOW }); ok(av2.ok === true && asArr(av2.items).some((x) => x.slotId === d), `เผยแพร่แล้ว agentAvailability: ${fmt(av2)}`);
      V(await aHold(d, k, 1, NOW), "เผยแพร่แล้วถือได้ (trips)"); ok((await place(k, d, 1, NOW)).ok === true, "เผยแพร่แล้วถือได้ (agency)"); eq(await csh(d), [20, 0, 2, 0], "หลังเผยแพร่"); await invOk("P-5");
    });
    await st("P-6", "[service] P5: บัญชีจำกัดหน่วย (unitIds [uA2]) กับสินค้า/รอบของ uA — agentSlotsOf [] · agentAvailability ไม่มีแถว · placeAgentHold = ผลของรอบที่ไม่มีจริงทุกไบต์ (code + message) · ไม่เปลี่ยน · trips agentHoldInTx คง SLOT_CLOSED AGENT_NOT_IN_UNIT (รับ) · ตัวควบคุม: หน่วยของตัวเองเห็นและถือได้", async () => {
      const k = await freshAcc({ unitIds: [uA2] }); const d = await mkDep(), d2 = await mkDep({ k: "U2" });
      eq(await slots(k, "RACHA", NOW), [], "agentSlotsOf หน่วยนอก unitIds");
      const avIn = { from: "2027-03-01", to: "2027-04-30" };
      const av = await scall("agentAvailability", actor(k), { productId: PRD.RACHA.id, ...avIn }, { now: NOW }); ok(av.ok === true ? asArr(av.items).length === 0 : av.code === "NOT_FOUND", `agentAvailability หน่วยนอก: ${fmt(av)}`);
      const avNo = await scall("agentAvailability", actor(k), { productId: rid("noprod"), ...avIn }, { now: NOW });
      INFO.push(`P-6 (ข้อเท็จจริง): agentAvailability สินค้าหน่วยนอก unitIds ⇒ ${fmt(av)} · สินค้าไม่มีจริง ⇒ ${fmt(avNo)} · เท่ากันทุกไบต์: ${JSON.stringify(av) === JSON.stringify(avNo)}`);
      const r1 = await place(k, d, 1, NOW), r2 = await place(k, rid("nodep"), 1, NOW); failIs(r1, "NOT_FOUND", "ถือรอบหน่วยนอก"); eq(JSON.stringify(r1), JSON.stringify(r2), "agency: เท่ารอบไม่มีจริงทุกไบต์");
      codeR(await aHold(d, k, 1, NOW), "SLOT_CLOSED", "trips ชั้นคงเหตุ (รับ §17)", "AGENT_NOT_IN_UNIT"); eq(await csh(d), [24, 0, 0, 0], "ไม่เปลี่ยน");
      ok((await slots(k, "U2", NOW)).some((x) => x.slotId === d2), "ตัวควบคุม: หน่วยของตัวเองเห็น"); ok((await place(k, d2, 1, NOW)).ok === true, "ตัวควบคุม: หน่วยของตัวเองถือได้"); await invOk("P-6");
    });
    await st("P-7", "[service] P6: runRequestsReconcile ที่ล้มถาวร (หน่วยไม่ใช่ TRIPS ⇒ UNIT_NOT_TRIPS · ฟิกซ์เจอร์) รายงาน OpsEvent ครั้งเดียวต่อ (คำขอ, วันของ now ที่ส่งเข้า) — ครั้งแรก 1 · รอบสองวันเดียวกัน ไม่เพิ่ม · วันถัดไป ⇒ อีก 1 · แก้หน่วยแล้วปิดคำขอได้", async () => {
      const uX = rid("ux"); UNIT_TENANT[uX] = tA; TZ[uX] = "Asia/Bangkok";
      await insertRow("BusinessUnit", { id: uX, tenantId: tA, type: "TRIPS", status: "ACTIVE", name: "หน่วย P6", slug: `${SLUG}ux-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
      const pk = `PX${hex(2)}`.toUpperCase(); await mkProd(pk, uX, 10); const d = await mkDep({ k: pk }); const k = await freshAcc();
      const h = await fxHold(d, ACC[k], { qp: 1, purpose: "AGENT_REQUEST", expiresAt: addMin(NOW, 120) }); const r = await fxRequest(h); await fxBreakHold(h, "EXPIRED");
      const reports = async (day: string) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "OpsEvent" WHERE source = 'trips.jobs' AND message LIKE 'agency.requestsExpire%' AND detail LIKE $1`, [`%"${r}@${day}"%`]))[0]?.n ?? -1;
      const D1 = Z("2027-03-02T02:00:00Z"), D1b = Z("2027-03-02T09:00:00Z"), D2 = Z("2027-03-03T02:00:00Z");
      await q(`UPDATE "BusinessUnit" SET type = 'SHOP' WHERE id = $1`, [uX]);
      try {
        const x1 = JV(await reconcile(D1), "ครั้งแรก"); eq(await reports("2027-03-02"), 1, "ครั้งแรกต้องรายงาน 1 (ตัวควบคุม: แถวล้มจริง)"); INFO.push(`P-7: ผล reconcile ครั้งแรก failed = ${fmt(x1.failed)}`);
        JV(await reconcile(D1b), "รอบสองวันเดียวกัน"); JV(await reconcile(addMin(D1b, 5)), "รอบสามวันเดียวกัน"); eq(await reports("2027-03-02"), 1, "วันเดียวกันไม่รายงานซ้ำ");
        JV(await reconcile(D2), "วันถัดไป"); eq([await reports("2027-03-02"), await reports("2027-03-03")], [1, 1], "วันถัดไปรายงานใหม่ 1");
        eq((await reqRow(r)).status, "PENDING", "ยังล้ม (คง PENDING)");
      } finally { await q(`UPDATE "BusinessUnit" SET type = 'TRIPS' WHERE id = $1`, [uX]); }
      JV(await reconcile(addMin(D2, 5)), "หลังแก้หน่วย"); eq((await reqRow(r)).status, "EXPIRED", "แก้แล้วปิดได้"); await invOk("P-7");
    });
    await st("P-8", "[service] P7: ผู้ใช้จำกัดสาขา (unitAccess [uA2] · quota.view) — มีคำขอของหน่วยอื่น (uA) ใหม่กว่า 505 ใบ + คำขอของ uA2 เก่ากว่า 1 ใบ ⇒ listAgentRequests ได้คำขอของ uA2 (และเฉพาะของ uA2) · ตัวควบคุม: ผู้ใช้ไม่จำกัดได้ 500 แถวพอดีและไม่มีคำขอของ uA2 (อยู่นอก 500 แรก ⇒ กรองหลัง LIMIT จะหาย)", async () => {
      const k = await freshAcc(); const dA = await mkDep({ k: "ST" }), d2 = await mkDep({ k: "U2" }); const DA = await dep(dA), D2 = await dep(d2);
      const mkRows = (dd: DepRow, n: number, createdAt: Date) => { const hs: Rec[] = [], rs: Rec[] = []; for (let i = 0; i < n; i++) { const h = rid("h"), ik = `ag:${ACC[k]}:p7${hex(8)}`;
        hs.push({ id: h, tenantId: tA, unitId: dd.unitId, departureId: dd.id, bookingId: null, basketId: null, channel: "AGENT_PORTAL", agentAccountId: ACC[k], allotmentId: null, qtyPublic: 1, qtyAllot: 0, unitIds: [], purpose: "AGENT_REQUEST", capKeyHash: hex(32), requestHash: hex(32), idempotencyKey: ik, status: "RELEASED", expiresAt: addMin(NOW, 120), createdAt, updatedAt: new Date() });
        rs.push({ id: rid("rq"), tenantId: tA, agentAccountId: ACC[k], kind: "BOOKING", payload: "{}", holdId: h, productKind: "TRIP", productId: dd.productId, slotId: dd.id, qty: 1, status: "CANCELLED", expiresAt: null, idempotencyKey: ik, createdAt, updatedAt: new Date() }); } return { hs, rs }; };
      const own = mkRows(D2, 1, Z("2026-01-01T00:00:00Z")); const other = mkRows(DA, 505, new Date());
      await insertMany("TripHold", [...own.hs, ...other.hs]); await insertMany("AgentRequest", [...own.rs, ...other.rs]); const ownId = String(own.rs[0].id);
      const ub = rid("ubr"); await insertRow("User", { id: ub, email: `${EMAIL_PREFIX}br-${STAMP}@qc.invalid`, name: "ผู้ทดสอบ สาขา", updatedAt: new Date() });
      await insertRow("Membership", { id: rid("mb"), userId: ub, tenantId: tA, role: "STAFF", unitAccess: JSON.stringify([uA2]), permissions: JSON.stringify({ "agency.quota.view": true }), acceptedAt: new Date(), updatedAt: new Date() }); USR.br = ub;
      const la = await acall("listAgentRequests", SC("rd"), { agentAccountId: ACC[k] }, { now: NOW }); ok(la.ok === true, fmt(la));
      eq([asArr(la.items).length, asArr(la.items).some((x) => x.id === ownId)], [500, false], "ตัวควบคุม: ไม่จำกัดสาขา 500 แถว ไม่มีคำขอ uA2");
      const lb = await acall("listAgentRequests", SC("br"), { agentAccountId: ACC[k] }, { now: NOW }); ok(lb.ok === true, fmt(lb));
      eq(asArr(lb.items).map((x) => x.id), [ownId], "ผู้ใช้สาขา uA2 ต้องได้คำขอของ uA2 (และเฉพาะของ uA2)"); await invOk("P-8");
    });
    await st("P-9", "[db] A17: advisory lock 'trips-agentcap:<acc>' ถูกขอใน tx เดียวกับการถือ (pg_locks · pid ของ tx) · ระหว่าง tx เปิด การเชื่อมต่ออื่นขอไม่ได้ · หลัง commit ว่าง (xact-level) · ตัวควบคุม: ก่อนถือว่าง", async () => {
      const k = await freshAcc(); const d = await mkDep({ k: "ST" }); const f = T("agentHoldInTx"); const pl = await pols([d], uA, NOW); const lk = `trips-agentcap:${ACC[k]}`;
      const probe = async () => { const cl = await pool.connect(); try { await cl.query("BEGIN"); const got = (await cl.query<{ got: boolean }>(`SELECT pg_try_advisory_xact_lock(hashtext($1)) AS got`, [lk])).rows[0]?.got; await cl.query("ROLLBACK"); return got; } finally { cl.release(); } };
      eq(await probe(), true, "ตัวควบคุม: ก่อนถือ ล็อกว่าง");
      const LOCK_SQL = `SELECT count(*)::int AS n FROM pg_locks l WHERE l.locktype = 'advisory' AND l.granted AND l.pid = $1::int AND l.objsubid = 1
        AND l.objid::text::bigint = (hashtext($2::text)::bigint & 4294967295) AND l.classid::text::bigint = ((hashtext($2::text)::bigint >> 32) & 4294967295)`;
      let inside: Rec = {};
      const r = await inTx(tA, uA, async (tx) => {
        const v = await f(tx, AGX(k, { now: NOW }), { departureId: d, qty: 1, idempotencyKey: key(), policy: POL(k) }, pl);
        const pid = Number((await rawTx(tx).$queryRawUnsafe(`SELECT pg_backend_pid() AS pid`))[0]?.pid);
        inside = { mine: Number((await rawTx(tx).$queryRawUnsafe(LOCK_SQL, pid, lk))[0]?.n), other: await probe() }; return v;
      });
      V(r, "ถือ"); eq([inside.mine, inside.other], [1, false], "ใน tx ของการถือ: ล็อกเป็นของ backend เดียวกับ tx · การเชื่อมต่ออื่นขอไม่ได้");
      eq(await probe(), true, "หลัง commit ล็อกถูกปล่อย"); await invOk("P-9");
    });
    await st("P-10", "[service] A17 ข้ามรอบ/ข้ามหน่วยแบบกำหนดจังหวะ: tx A ถือ 3 (เพดาน 4) ค้างไว้ไม่ commit · tx B ของเอเจนซี่เดียวกันขอ 2 บน (ก) รอบอื่นหน่วยเดียว (ข) รอบของอีกหน่วย ⇒ B ต้องรอ A (ยังไม่จบหลัง 1.2 วินาที) แล้วได้ HOLD_LIMIT {AGENT_SEATS_CAP, count 3, limit 4} · Σ = 3 · ตัวควบคุม: ขอ 1 ⇒ ได้ (Σ 4)", async () => {
      for (const [what, unitB, kB] of [["สองรอบหน่วยเดียว", uA, "ST"], ["สองหน่วย", uA2, "U2"]] as const) {
        const k = await freshAcc(); const dA = await mkDep({ k: "ST" }), dB = await mkDep({ k: kB }); const f = T("agentHoldInTx"); const plA = await pols([dA], uA, NOW), plB = await pols([dB], unitB, NOW);
        let release: () => void = () => undefined; const gate = new Promise<void>((res) => { release = res; }); let aDone: () => void = () => undefined; const aHeld = new Promise<void>((res) => { aDone = res; });
        let aParked = false;
        const pA = inTx(tA, uA, async (tx) => { const v = await f(tx, AGX(k, { now: NOW }), { departureId: dA, qty: 3, idempotencyKey: key(), policy: POL(k, { maxSeats: 4 }) }, plA); aParked = true; aDone(); await gate; return v; });
        try { await withTimer(Promise.race([aHeld, pA.then(() => undefined)]), 60_000, `${what} A`); if (!aParked) throw new AssertFail(`${what}: A จบก่อนถึงจุดค้าง ${fmt(await pA)}`); } catch (e) { release(); throw e; }
        let bDone = false; const pB = inTx(tA, unitB, (tx) => f(tx, AGX(k, { unit: unitB, now: NOW }), { departureId: dB, qty: 2, idempotencyKey: key(), policy: POL(k, { maxSeats: 4 }) }, plB) as Promise<unknown>).then((x) => { bDone = true; return x; });
        await sleep(1200); const waited = !bDone; release();
        const [ra, rb] = await withTimer(Promise.all([pA, pB]), 90_000, what);
        V(ra, `${what}: A`); ok(waited, `${what}: B ไม่รอ A (advisory ไม่ครอบข้ามรอบ/หน่วย) ผล B ${fmt(rb)}`);
        codeR(rb, "HOLD_LIMIT", `${what}: B`, "AGENT_SEATS_CAP"); eq([R(rb.details).count, R(rb.details).limit, await agentSeats(tA, ACC[k], NOW)], [3, 4, 3], `${what}: Σ`);
        V(await aHold(dB, k, 1, NOW, { pol: { maxSeats: 4 } }), `${what}: ตัวควบคุม ขอ 1`); eq(await agentSeats(tA, ACC[k], NOW), 4, `${what}: Σ หลังตัวควบคุม`);
      }
      await invOk("P-10");
    });
    await st("P-11", "[service] อนุมัติคำขอที่ hold เลยเวลา (ยังไม่กวาด) บนรอบที่มีรายการรอ ⇒ กวาดใน tx อนุมัติ + เสนอที่ให้รายการรอใน tx เดียวกัน: ไม่มี 40P01 · {settled EXPIRED, fail HOLD_GONE} · hold/คำขอ EXPIRED · รายการรอ OFFERED · ตัวนับตรง (c12 s2: h 10 → 2) · แบบพร้อมกัน 6 รอบ (อนุมัติ ∥ ตัวกวาด ∥ ลูกค้าเว็บถือ) ไม่มี 40P01 · ค่าคงที่ระหว่างยิง", async () => {
      const mkCase = async () => {
        const k = await freshAcc(); const d = await mkDep({ k: "DEEP", sold: 2 }); const v = V(await aHold(d, k, 10, NOW, { pol: { requestFirst: true } }), "ขอ 10");
        const party = await insertRow("Party", { id: rid("pty"), tenantId: tA, name: "ผู้รอ QC", updatedAt: new Date() });
        const w = await call(T("joinWaitlist"), C({ now: addMin(NOW, 5) }), { departureId: d, qty: 2, partyId: party, idempotencyKey: key() }); ok(w.ok === true, `ฝากชื่อ: ${fmt(w)}`);
        return { k, d, h: String(v.holdId), r: String(v.requestId), w: String(R(w.value).waitlistId) };
      };
      const x = await mkCase(); eq(await csh(x.d), [12, 2, 10, 0], "ก่อน"); const A = addMin(NOW, 125); const pl = await pols([x.d], uA, A);
      const res = await withTimer(inTx(tA, uA, (tx) => T("decideAgentRequestInTx")(tx, C({ now: A }), { requestId: x.r, decision: "APPROVE", holdMinutes: 1440 }, pl) as Promise<unknown>), 60_000, "อนุมัติ");
      ok(!isDeadlock(res), `40P01: ${fmt(res)}`); const dv = DV(res, "อนุมัติ"); eq([dv.settled, dv.fail], ["EXPIRED", "HOLD_GONE"], "ผล");
      const wr = (await q<Rec>(`SELECT status, "offerHoldId" FROM "TripWaitlist" WHERE id = $1`, [x.w]))[0] ?? {};
      eq([(await holdRow(x.h)).status, (await reqRow(x.r)).status, wr.status, await csh(x.d)], ["EXPIRED", "EXPIRED", "OFFERED", [12, 2, 2, 0]], "หลังอนุมัติ (กวาด + เสนอใน tx เดียว)");
      eq([(await holdRow(String(wr.offerHoldId))).purpose, (await holdRow(String(wr.offerHoldId))).qtyPublic], ["WAITLIST_OFFER", 2], "hold ข้อเสนอ");
      const xs: Awaited<ReturnType<typeof mkCase>>[] = []; for (let i = 0; i < 6; i++) xs.push(await mkCase());
      const stop = sampler([tA, tB]); const fs: (() => Promise<Rec>)[] = [];
      for (const y of xs) fs.push(async () => { const r = await acall("decideAgentRequest", SC("rd"), { requestId: y.r, decision: "APPROVE" }, { now: A }); return r.ok === false && r.reason === "HOLD_GONE" ? { ok: true } : r; },
        () => sweep(A), () => call(T("placeHold"), PUB(A), { departureId: y.d, qty: 1, idempotencyKey: key(), capKey: `basket:${hex(16)}` }));
      const rs = await withTimer(par(fs), 240_000, "P-11 พร้อมกัน"); const s = await stop();
      noThrow(rs, "P-11 พร้อมกัน", ["SOLD_OUT", "BUSY", "HOLD_LIMIT", "STATE_CONFLICT", "BAD_STATE", "NOT_FOUND"]); eq(s.viol.filter((v) => !invBase.has(v)), [], "ค่าคงที่ระหว่างยิง");
      const fin = await Promise.all(xs.map(async (y) => `${(await reqRow(y.r)).status}/${(await holdRow(y.h)).status}`)); eq([...new Set(fin)], ["EXPIRED/EXPIRED"], "ทุกคำขอ EXPIRED");
      INFO.push(`P-11: พร้อมกัน ${fs.length} งาน · สุ่มอ่าน ${s.n} · ผล ${fmt(rs.map((r) => (r.ok === true ? "ok" : r.ok === undefined ? "job" : String(r.code ?? r.reason ?? r.ok))))}`);
      await invOk("P-11");
    });
    await st("P-12", "[service] ข้อเท็จจริง (ผู้ตรวจข้อ 6 · รายงานเท่านั้น): hold เอเจนซี่วางก่อนปิดรับช่องทางเอเจนซี่ 30 นาที (A16 24 ชม.) · อนุมัติคำขอใกล้ปิดรับ · ร้านต่ออายุ — expiresAt เทียบเวลาเริ่มรอบ และสถานะหลังรอบเริ่ม", async () => {
      const k = await freshAcc(); const d = await mkDep(); const s0 = (await dep(d)).startsAt; const N1 = addMin(AG_CUT, -30);
      const a = await place(k, d, 1, N1); ok(a.ok === true, `ถือ: ${fmt(a)}`); const exp = new Date(String(a.expiresAt));
      const kr = await freshAcc(); await setV(tA, USR.oa, [{ key: "agency.quota.requestFirst", scope: "AGENT", scopeId: ACC[kr], value: true }]);
      const rq = await place(kr, d, 1, N1); ok(rq.ok === true, `ขอ: ${fmt(rq)}`); const dec = await acall("decideAgentRequest", SC("rd"), { requestId: rq.requestId, decision: "APPROVE" }, { now: addMin(N1, 10) });
      const expR = (await holdRow(String(rq.holdId))).expiresAt;
      const ex = await acall("extendAgentHold", SC("rd"), { holdId: a.holdId }, { now: addMin(N1, 20) }); const expE = (await holdRow(String(a.holdId))).expiresAt;
      JV(await sweep(addMin(s0, 1)), "กวาดหลังรอบเริ่ม 1 นาที"); const hs = [(await holdRow(String(a.holdId))).status, (await holdRow(String(rq.holdId))).status]; const c1 = await csh(d);
      const conv = await call(T("convertHold"), C({ now: addMin(s0, 2) }), { holdId: a.holdId });
      const mins = (x: unknown) => Math.round((new Date(x as string).getTime() - new Date(s0).getTime()) / MIN);
      INFO.push(`P-12 (ข้อเท็จจริง): รอบเริ่ม ${iso(s0)} · ถือ ณ ${iso(N1)} ⇒ expiresAt ${iso(exp)} (หลังเริ่ม ${mins(exp)} นาที) · อนุมัติ ณ +10 นาที ⇒ ${fmt(dec.ok === true ? "ok" : dec)} expiresAt ${iso(expR)} (หลังเริ่ม ${mins(expR)} นาที) · ร้านต่ออายุ ณ +20 นาที ⇒ ${fmt(ex.ok === true ? "ok" : ex)} expiresAt ${iso(expE)} (หลังเริ่ม ${mins(expE)} นาที) · ตัวกวาด ณ เริ่ม+1 นาที ⇒ hold ${hs.join("/")} · ตัวนับ ${fmt(c1)} · พนักงานแปลงหลังเริ่ม ⇒ ${fmt({ code: conv.code, reason: reasonOf(conv) })}`);
      JV(await sweep(addMin(s0, 3000)), "กวาดท้าย"); eq((await csh(d))[2], 0, "กวาดท้ายคืนที่"); await invOk("P-12");
    });
    // ── ผู้เขียนข้อสอบ A1.4a2 รอบ 3 (มติ §19 Q1–Q3) ──
    await st("P-13", "[service] Q1: บัญชีจำกัดหน่วย [uA2] · ทุกบทบาท (OWNER ADMIN SALES ACCOUNTING + สมาชิกไม่ active) — agentAvailability ของสินค้า uA และ placeAgentHold รอบ uA = id ที่ไม่มีจริงทุกไบต์ · trips agentSlotsOf สินค้า uA = สินค้าไม่มีจริง ([]) · ไม่มี hold · ตัวควบคุม: หน่วยของตัวเอง ACCOUNTING ⇒ FORBIDDEN (ด่านบทบาทยังทำงาน) · OWNER/ADMIN/SALES ⇒ ได้", async () => {
      const k = await freshAcc({ unitIds: [uA2] }); const d = await mkDep(), d2 = await mkDep({ k: "U2" }); const avIn = { from: "2027-03-01", to: "2027-04-30" };
      const users: [string, string, boolean][] = [["SALES", AGU[k].userId, true]];
      for (const role of ["OWNER", "ADMIN", "ACCOUNTING"]) users.push([role, (await mkAgentUser(k, role, { tag: role })).userId, role !== "ACCOUNTING"]);
      users.push(["SALES(ไม่ active)", (await mkAgentUser(k, "SALES", { tag: "off", active: false })).userId, false]);
      const bad: string[] = [];
      for (const [role, uid] of users) {
        const a = { agentUserId: uid };
        const av = await scall("agentAvailability", a, { productId: PRD.RACHA.id, ...avIn }, { now: NOW }), avNo = await scall("agentAvailability", a, { productId: rid("noprod"), ...avIn }, { now: NOW });
        if (JSON.stringify(av) !== JSON.stringify(avNo) || av.ok !== false) bad.push(`${role} availability: ${fmt(av)} ≠ ${fmt(avNo)}`);
        const ph = await scall("placeAgentHold", a, { departureId: d, qty: 1, idempotencyKey: key() }, { now: NOW }), phNo = await scall("placeAgentHold", a, { departureId: rid("nodep"), qty: 1, idempotencyKey: key() }, { now: NOW });
        if (JSON.stringify(ph) !== JSON.stringify(phNo) || ph.ok !== false) bad.push(`${role} placeAgentHold: ${fmt(ph)} ≠ ${fmt(phNo)}`);
      }
      eq(bad, [], "หน่วยนอก unitIds ต้องเท่ากับไม่มีจริงทุกไบต์ทุกบทบาท");
      const sl = await call(T("agentSlotsOf"), C({ unit: uA, now: NOW, actor: { kind: "SYSTEM", job: "agency.availability" } }), { productId: PRD.RACHA.id, ...avIn, agentAccountId: ACC[k], channel: "AGENT_PORTAL" });
      const slNo = await call(T("agentSlotsOf"), C({ unit: uA, now: NOW, actor: { kind: "SYSTEM", job: "agency.availability" } }), { productId: rid("noprod"), ...avIn, agentAccountId: ACC[k], channel: "AGENT_PORTAL" });
      eq([JSON.stringify(sl), JSON.stringify(sl) === JSON.stringify(slNo)], [JSON.stringify({ ok: true, value: [] }), true], "trips agentSlotsOf หน่วยนอก = สินค้าไม่มีจริง");
      eq((await csh(d))[2], 0, "ไม่มี hold บนรอบ uA");
      const ctl: string[] = [];
      for (const [role, uid, allowed] of users) {
        if (role.includes("ไม่ active")) continue;
        const a = { agentUserId: uid }; const av = await scall("agentAvailability", a, { productId: PRD.U2.id, ...avIn }, { now: NOW }); const ph = await scall("placeAgentHold", a, { departureId: d2, qty: 1, idempotencyKey: key() }, { now: NOW });
        const got = [av.ok === true ? "ok" : String(av.code), ph.ok === true ? "ok" : String(ph.code)], exp = allowed ? ["ok", "ok"] : ["FORBIDDEN", "FORBIDDEN"];
        if (!isDeepStrictEqual(got, exp)) ctl.push(`${role}: ${fmt(got)} ต้อง ${fmt(exp)}`);
      }
      eq(ctl, [], "ตัวควบคุมหน่วยของตัวเอง (ด่านบทบาท)"); await invOk("P-13");
    });
    const PDPA_PHONE = /(?<![A-Za-z0-9_])(?:\+?66[- ]?|0)[689][0-9][- ]?[0-9]{3}[- ]?[0-9]{4}(?![A-Za-z0-9_])/, PDPA_EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
    const goneRows = async (r: string) => q<Rec>(`SELECT "tenantId", "unitId", "actorType", "actorId", "targetType", "targetId", after FROM "AuditLog" WHERE action = 'agency.request.gone' AND "targetId" = $1`, [r]);
    await st("P-14", "[service] Q2: ร้านอนุมัติคำขอที่ hold เลยเวลา (ยังไม่กวาด) และร้านปฏิเสธคำขอที่ hold EXPIRED ใต้คำขอ PENDING (ฟิกซ์เจอร์) ⇒ HOLD_GONE ⇒ AuditLog agency.request.gone หนึ่งแถว: เป้า AgentRequest · ผู้กระทำ USER = พนักงาน · tenant/unit ตั้ง · after = {holdId, status} เท่านั้น (status EXPIRED) · ตัวจับ PDPA สะอาด · ตัดสินซ้ำไม่เพิ่มแถว · ตัวควบคุม: อนุมัติ/ปฏิเสธปกติไม่มีแถว gone · ข้อเท็จจริง: hold หาย (RELEASED ฟิกซ์เจอร์) และทางชั้น trips", async () => {
      const k = await freshAcc(); await setV(tA, USR.oa, [{ key: "agency.quota.requestFirst", scope: "AGENT", scopeId: ACC[k], value: true }]); const d = await mkDep({ k: "ST" });
      const xs: Rec[] = []; for (let i = 0; i < 5; i++) { const r = await scall("placeAgentHold", actor(k), { departureId: d, qty: 1, idempotencyKey: key() }, { now: NOW }); ok(r.ok === true && r.status === "REQUESTED", fmt(r)); xs.push(r); }
      const G = addMin(NOW, 125); const bad: string[] = [];
      // อนุมัติ: hold ACTIVE เลยเวลา (ยังไม่กวาด) ⇒ กวาดใน tx ⇒ HOLD_GONE · ปฏิเสธ: ทางที่จบด้วย HOLD_GONE คือ hold ไม่ ACTIVE ใต้คำขอ PENDING (ฟิกซ์เจอร์ I9 พัง · hold EXPIRED)
      //   (ปฏิเสธ hold ACTIVE ที่เลยเวลา ⇒ REJECTED ไม่ใช่ HOLD_GONE — บันทึกเป็นข้อเท็จจริงท้ายข้อ)
      await fxBreakHold(String(xs[1].holdId), "EXPIRED");
      for (const [i, decision] of [[0, "APPROVE"], [1, "REJECT"]] as const) {
        const x = xs[i]; const res = await acall("decideAgentRequest", SC("rd"), { requestId: x.requestId, decision }, { now: G }); failIs(res, "HOLD_GONE", `${decision} hold เลยเวลา`);
        const rows = await goneRows(String(x.requestId));
        const want = [{ tenantId: tA, unitId: uA, actorType: "USER", actorId: USR.rd, targetType: "AgentRequest", targetId: x.requestId, after: { holdId: x.holdId, status: "EXPIRED" } }];
        if (!isDeepStrictEqual(rows, want)) bad.push(`${decision}: ${fmt(rows)}`);
        if (rows.some((r) => PDPA_PHONE.test(JSON.stringify(r.after)) || PDPA_EMAIL.test(JSON.stringify(r.after)))) bad.push(`${decision}: PDPA`);
        const again = await acall("decideAgentRequest", SC("rd"), { requestId: x.requestId, decision }, { now: addMin(G, 1) }); const again2 = await acall("decideAgentRequest", SC("rd"), { requestId: x.requestId, decision: decision === "APPROVE" ? "REJECT" : "APPROVE" }, { now: addMin(G, 2) });
        if ((await goneRows(String(x.requestId))).length !== 1) bad.push(`${decision}: ตัดสินซ้ำเพิ่มแถว gone (${fmt(again)} · ${fmt(again2)})`);
        eq([(await reqRow(String(x.requestId))).status, (await holdRow(String(x.holdId))).status], ["EXPIRED", "EXPIRED"], `${decision}: ปิดแล้ว`);
      }
      eq(bad, [], "audit agency.request.gone");
      const k2 = await freshAcc(); await setV(tA, USR.oa, [{ key: "agency.quota.requestFirst", scope: "AGENT", scopeId: ACC[k2], value: true }]); const d2 = await mkDep({ k: "ST" });
      const a = await scall("placeAgentHold", actor(k2), { departureId: d2, qty: 1, idempotencyKey: key() }, { now: NOW }), b = await scall("placeAgentHold", actor(k2), { departureId: d2, qty: 1, idempotencyKey: key() }, { now: NOW });
      ok((await acall("decideAgentRequest", SC("rd"), { requestId: a.requestId, decision: "APPROVE" }, { now: addMin(NOW, 5) })).ok === true, "ตัวควบคุม อนุมัติปกติ"); ok((await acall("decideAgentRequest", SC("rd"), { requestId: b.requestId, decision: "REJECT" }, { now: addMin(NOW, 5) })).ok === true, "ตัวควบคุม ปฏิเสธปกติ");
      eq([(await goneRows(String(a.requestId))).length, (await goneRows(String(b.requestId))).length], [0, 0], "ตัวควบคุม: ตัดสินปกติไม่มีแถว gone");
      // ข้อเท็จจริง: hold RELEASED ใต้คำขอ PENDING (ฟิกซ์เจอร์ I9 พัง) · ทางชั้น trips ctx SYSTEM
      await fxBreakHold(String(xs[2].holdId), "RELEASED"); const rr = await acall("decideAgentRequest", SC("rd"), { requestId: xs[2].requestId, decision: "APPROVE" }, { now: addMin(NOW, 10) });
      const ts = DV(await decide(String(xs[3].requestId), "APPROVE", G, { ctx: SYS(G) }), "trips SYSTEM");
      const rj = await acall("decideAgentRequest", SC("rd"), { requestId: xs[4].requestId, decision: "REJECT" }, { now: G });
      const rjAud = await q<Rec>(`SELECT action, "actorType", "actorId" FROM "AuditLog" WHERE "targetId" = $1 AND action LIKE 'agency.request.%'`, [xs[4].requestId]);
      INFO.push(`P-14 (ข้อเท็จจริง · ให้ผู้คุมตัดสิน): ร้านปฏิเสธคำขอที่ hold ACTIVE เลยเวลา (ยังไม่กวาด) ⇒ ${fmt(rj)} · คำขอ ${(await reqRow(String(xs[4].requestId))).status} · hold ${(await holdRow(String(xs[4].holdId))).status}/${(await holdRow(String(xs[4].holdId))).releasedReason} · audit ${fmt(rjAud.map((r) => [r.action, r.actorType, r.actorId === USR.rd ? "พนักงาน" : r.actorId]))} (ไม่ใช่ HOLD_GONE · ผู้กระทำถูกบันทึกในแถว reject)`);
      INFO.push(`P-14 (ข้อเท็จจริง): hold RELEASED ใต้คำขอ PENDING ⇒ ${fmt(rr)} · แถว gone ${fmt((await goneRows(String(xs[2].requestId))).map((r) => [r.actorType, r.after]))} · ชั้น trips ctx SYSTEM hold เลยเวลา ⇒ ${fmt(ts)} · แถว gone ${fmt((await goneRows(String(xs[3].requestId))).map((r) => [r.actorType, r.actorId, r.after]))} · ทาง PENDING ใน holdGoneTx: ไม่พบทางเข้าถึงจากบริการ (กวาด/settle ปิดคำขอเสมอก่อนอ่าน)`);
      await invOk("P-14");
    });
    await st("P-15", "[service] Q3: ร้านต่ออายุ hold ของบัญชี SUSPENDED / CLOSED / ถูกตัดหน่วย ⇒ ผลเท่ากับทางอนุมัติของบัญชีเดียวกันทุกไบต์ (ชั้น agency BAD_STATE AGENT_SUSPENDED) · ชั้น trips extendAgentHoldInTx = AGENT_SUSPENDED (อนุมัติ = fail AGENT_SUSPENDED) · expiresAt ไม่เปลี่ยน · ไม่มี audit trips.hold.extend · ตัวควบคุม: บัญชีปกติต่อได้ (expiresAt ขยับ + audit 1)", async () => {
      const extAudits = async (h: string) => (await q(`SELECT 1 FROM "AuditLog" WHERE action = 'trips.hold.extend' AND "targetId" = $1`, [h])).length;
      const mk = async () => {
        const k = await freshAcc(); const d = await mkDep({ k: "ST" }); const h = await scall("placeAgentHold", actor(k), { departureId: d, qty: 1, idempotencyKey: key() }, { now: NOW }); ok(h.ok === true && h.status === "HELD", fmt(h));
        await setV(tA, USR.oa, [{ key: "agency.quota.requestFirst", scope: "AGENT", scopeId: ACC[k], value: true }]); const r = await scall("placeAgentHold", actor(k), { departureId: d, qty: 1, idempotencyKey: key() }, { now: NOW }); ok(r.ok === true && r.status === "REQUESTED", fmt(r));
        return { k, d, h: String(h.holdId), r: String(r.requestId) };
      };
      const E = addMin(NOW, 30); const bad: string[] = [];
      for (const [what, sql] of [["SUSPENDED", `UPDATE "AgentAccount" SET status = 'SUSPENDED', "suspendedAt" = now() WHERE id = $1`], ["CLOSED", `UPDATE "AgentAccount" SET status = 'CLOSED', "statusReason" = 'CLOSED_BY_SHOP' WHERE id = $1`], ["ตัดหน่วย", `UPDATE "AgentAccount" SET "unitIds" = ARRAY['${uA2}']::text[] WHERE id = $1`]] as const) {
        const x = await mk(); await q(sql, [ACC[x.k]]); const exp0 = (await holdRow(x.h)).expiresAt;
        const ex = await acall("extendAgentHold", SC("rd"), { holdId: x.h }, { now: E }), ap = await acall("decideAgentRequest", SC("rd"), { requestId: x.r, decision: "APPROVE" }, { now: E });
        if (JSON.stringify(ex) !== JSON.stringify(ap)) bad.push(`${what}: ต่อ ${fmt(ex)} ≠ อนุมัติ ${fmt(ap)}`);
        if (!(ex.ok === false && ex.reason === "AGENT_SUSPENDED")) bad.push(`${what}: ต่อ ${fmt(ex)}`);
        const tx = await extA(x.h, 1440, E); if (!(tx.ok === false && tx.code === "AGENT_SUSPENDED")) bad.push(`${what}: trips ต่อ ${fmt(tx)}`);
        const td = DV(await decide(x.r, "APPROVE", E), "trips อนุมัติ"); if (td.fail !== "AGENT_SUSPENDED") bad.push(`${what}: trips อนุมัติ ${fmt(td)}`);
        if (!isDeepStrictEqual((await holdRow(x.h)).expiresAt, exp0) || (await extAudits(x.h)) !== 0) bad.push(`${what}: hold เปลี่ยน/มี audit ต่ออายุ`);
      }
      eq(bad, [], "ต่ออายุบัญชีไม่ผ่าน");
      const y = await mk(); const ok1 = await acall("extendAgentHold", SC("rd"), { holdId: y.h }, { now: E }); ok(ok1.ok === true, `ตัวควบคุม: ${fmt(ok1)}`);
      eq([iso((await holdRow(y.h)).expiresAt), await extAudits(y.h)], [addMin(E, 1440).toISOString(), 1], "ตัวควบคุม: ต่อได้ + audit 1"); await invOk("P-15");
    });
    await st("P-16", "[service] Q3 ลำดับล็อก: ต่ออายุ (trips extendAgentHoldInTx · ไม่มีลองซ้ำ) ∥ อนุมัติคำขอ ∥ ตัวกวาด ∥ ระงับบัญชี × 6 รอบ (บัญชี/รอบละชุด · hold ใกล้หมดเวลา) ⇒ ไม่มี 40P01 · ผลอยู่ในชุดที่ยอม · ค่าคงที่ระหว่างยิง", async () => {
      const xs: { k: string; h: string; r: string }[] = [];
      for (let i = 0; i < 6; i++) { const k = await freshAcc(); const d = await mkDep({ k: "ST" }); const h = V(await aHold(d, k, 1, NOW, { pol: { holdMinutes: 61 } }), "ถือ"); const r = V(await aHold(d, k, 1, NOW, { pol: { requestFirst: true } }), "ขอ"); xs.push({ k, h: String(h.holdId), r: String(r.requestId) }); }
      const T1 = addMin(NOW, 60); const stop = sampler([tA, tB]); const fs: (() => Promise<Rec>)[] = [];
      for (const x of xs) fs.push(() => extA(x.h, 1440, T1), async () => { const r = await decide(x.r, "APPROVE", T1); return r.ok === undefined && "settled" in r ? { ok: true } : r; }, () => sweep(addMin(T1, 1)),
        () => acall("suspendAgentAccount", SC(), { agentAccountId: ACC[x.k] }, { now: T1 }));
      const rs = await withTimer(par(fs), 240_000, "P-16"); const s = await stop();
      noThrow(rs, "P-16", ["AGENT_SUSPENDED", "HOLD_EXPIRED", "HOLD_NOT_FOUND", "STATE_CONFLICT"]); eq(s.viol.filter((v) => !invBase.has(v)), [], "ค่าคงที่ระหว่างยิง");
      INFO.push(`P-16: ${fs.length} งาน · สุ่มอ่าน ${s.n} · ${fmt(rs.map((r) => (r.ok === true ? "ok" : r.ok === undefined ? "job" : String(r.code ?? r.ok))))}`);
      JV(await sweep(addMin(NOW, 3000)), "กวาดท้าย"); await invOk("P-16");
    });
  });

  // ═══════════════ Z ปิดท้าย ═══════════════
  console.log("\n── Z: ปิดท้าย (§3 เงิน · ค่าคงที่ทั้งร้าน · PDPA) ──");
  const anyRan = cks.some((c) => c.res === "PASS" && /^(A|H|L|I|Q|X|V|E|R|G|EX|ST)-\d+$/.test(c.id));
  await st("Z-1", "[db] ตารางเงิน + TripBooking ของร้านข้อสอบ = 0 แถวหลังทั้งชุด (§3 ไม่แตะเงิน · ไม่สร้างการจอง · อนุมัติไม่สร้างการจอง Q-2)", async () => {
    ok(anyRan, `${NB}: ยังไม่มีข้อบริการใดผ่าน — ข้อนี้ไม่มีความหมายก่อนมีงาน`);
    const out: Record<string, number> = {};
    for (const t of MONEY_TABLES) { if (!(await cols(t)).length) continue; out[t] = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tenantIds]))[0]?.n ?? -1; }
    eq(Object.entries(out).filter(([, n]) => n !== 0), [], "แถวเงิน/การจอง");
  });
  await st("Z-2", "[db] ค่าคงที่ I1–I12 ทั้งร้าน A B หลังทั้งชุด", async () => { ok(anyRan, `${NB}: ยังไม่มีข้อบริการใดผ่าน`); await invOk("Z-2"); });
  await st("Z-3", "[db] PDPA: AgentRequest.payload = {} ทุกแถว · payload ของ agency.request.* มีเฉพาะ id/จำนวน/สถานะ · AuditLog ของร้านข้อสอบไม่มีอีเมล/เบอร์โทร", async () => {
    ok(anyRan && (await q(`SELECT 1 FROM "AgentRequest" WHERE "tenantId" = ANY($1::text[]) LIMIT 1`, [tenantIds])).length > 0, `${NB}: ยังไม่มีคำขอจากทางจริง`);
    eq((await q(`SELECT id FROM "AgentRequest" WHERE "tenantId" = ANY($1::text[]) AND payload::text <> '{}'`, [tenantIds])).length, 0, "payload ไม่ว่าง");
    const ev = await q<{ payload: Rec }>(`SELECT payload FROM "OutboxEvent" WHERE "tenantId" = ANY($1::text[]) AND type LIKE 'agency.request.%'`, [tenantIds]);
    eq([...new Set(ev.flatMap((e) => Object.keys(e.payload)))].filter((x) => !["requestId", "holdId", "slotId", "qty", "agentAccountId", "status"].includes(x)), [], "คีย์ payload");
    // ORACLE-EDIT A1.4a2 รอบ 1 (มติ §16): ตัวจับเดิม '0[689][0-9]{8}' จับเลข 10 หลักกลาง id (th_/ar_ + uuid hex) ⇒ ผลบวกเท็จ · รัดด้วยขอบคำ (ก่อน/หลังต้องไม่ใช่ตัวอักษร/ตัวเลข/_)
    //   + รูปเบอร์ไทยที่มีขีด/เว้นวรรค/+66 · ตัวควบคุมทั้งสองทาง (เบอร์/อีเมลจริงต้องจับได้ · id ต้องไม่ถูกจับ) ทั้งแบบบริสุทธิ์และบนแถวจริงในฐาน
    const OLD_PHONE = /0[689][0-9]{8}/;
    const PHONE = /(?<![A-Za-z0-9_])(?:\+?66[- ]?|0)[689][0-9][- ]?[0-9]{3}[- ]?[0-9]{4}(?![A-Za-z0-9_])/;
    const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
    const pii = (t: string) => PHONE.test(t) || EMAIL.test(t);
    const idOf = (p: string) => `${p}${randomUUID().replace(/-/g, "")}`; // ตัวสร้าง id เดียวกับ capacity.ts newId / quota.ts (th_ · ar_ + uuid hex)
    const posCtl = ["0812345678", "โทร 081-234-5678", JSON.stringify({ phone: "+66812345678" }), JSON.stringify({ note: "ติดต่อ 0912345678 ครับ" }), JSON.stringify({ x: "06 1234 5678".replace(/ /, "") }), "a.b+c@example.co.th", JSON.stringify({ email: "x@qc.invalid" })];
    const negCtl = ["th_0812345678abcdef0123456789abcd", "ar_ab0912345678ffee00112233445566", JSON.stringify({ holdId: "th_ffee0612345678aa0011223344556677", requestId: "ar_0812345678901234567890abcdefab" }), "a14bqcd0812345678x", JSON.stringify({ qty: 2, expiresAt: "2027-03-01T03:00:00.000Z" })];
    eq([posCtl.filter((t) => !pii(t)), negCtl.filter(pii)], [[], []], "ตัวควบคุมตัวจับ (เบอร์/อีเมลจริงต้องจับ · id ต้องไม่จับ)");
    ok(negCtl.slice(0, 3).every((t) => OLD_PHONE.test(t)), "ตัวควบคุม: ตัวจับเดิมจับ id พวกนี้ (ยืนยันว่าเป็นผลบวกเท็จจริง)");
    let oldHit = 0, newHit = 0; for (let i = 0; i < 20_000; i++) { const t = JSON.stringify({ holdId: idOf("th_"), requestId: idOf("ar_") }); if (OLD_PHONE.test(t)) oldHit++; if (pii(t)) newHit++; }
    INFO.push(`Z-3: id สุ่ม 20,000 คู่ (th_/ar_ + uuid hex) — ตัวจับเดิมจับ ${oldHit} (${(oldHit / 200).toFixed(2)}%) · ตัวจับใหม่ ${newHit}`); eq(newHit, 0, "ตัวจับใหม่จับ id สุ่ม");
    // ตัวควบคุมบนฐาน: แถว audit ควบคุม (เบอร์ · อีเมล · id) ⇒ ตัวจับเห็นเฉพาะแถวเบอร์/อีเมล
    const auditText = async () => (await q<{ id: string; t: string }>(`SELECT id, COALESCE(after::text, '') AS t FROM "AuditLog" WHERE "tenantId" = ANY($1::text[])`, [tenantIds]));
    const ctlIds = [rid("zp"), rid("ze"), rid("zi")];
    const ctlAfter = [{ note: "โทร 081-234-5678" }, { contact: "someone@example.com" }, { holdId: "th_0812345678abcdef0123456789abcd" }];
    for (const [i, id] of ctlIds.entries()) await insertRow("AuditLog", { id, tenantId: tA, actorType: "SYSTEM", action: "qc.z3.control", after: JSON.stringify(ctlAfter[i]) });
    try { eq((await auditText()).filter((r) => ctlIds.includes(r.id) && pii(r.t)).map((r) => r.id), ctlIds.slice(0, 2), "ตัวควบคุมบนฐาน"); }
    finally { await q(`DELETE FROM "AuditLog" WHERE id = ANY($1::text[])`, [ctlIds]); }
    // ทำซ้ำรูปก่อนตัด (after + holdId + requestId ของแถวจริงในรอบนี้) ⇒ ดูว่าตัวจับเดิมชนอะไร
    const ag = await q<Rec>(`SELECT a.action, a."targetId", COALESCE(a.after::text, '{}') AS t, r.id AS rid, r."holdId" AS hid FROM "AuditLog" a LEFT JOIN "AgentRequest" r ON (a."targetType" = 'TripHold' AND r."holdId" = a."targetId") OR (a."targetType" = 'AgentRequest' AND r.id = a."targetId")
      WHERE a."tenantId" = ANY($1::text[]) AND a.action IN ('agency.hold.place', 'agency.hold.release', 'agency.request.cancel')`, [tenantIds]);
    const pre = ag.map((r) => { const after = { ...R(JSON.parse(String(r.t))), holdId: r.action === "agency.request.cancel" ? r.hid : r.targetId, requestId: r.action === "agency.request.cancel" ? r.targetId : r.rid ?? null }; return JSON.stringify(after); });
    const preHits = pre.map((t) => t.match(OLD_PHONE)?.[0]).filter(Boolean);
    INFO.push(`Z-3: ทำซ้ำรูปก่อนตัด id บน ${pre.length} แถว audit ทางเอเจนซี่ของรอบนี้ — ตัวจับเดิมชน ${preHits.length} แถว (ค่าที่ชน: ${preHits.slice(0, 4).join(", ") || "-"} · อยู่ใน holdId/requestId ทั้งหมด: ${pre.filter((t) => OLD_PHONE.test(t)).every((t) => { const o = JSON.parse(t) as Rec; const strip = JSON.stringify({ ...o, holdId: null, requestId: null }); return !OLD_PHONE.test(strip); })}) · ตัวจับใหม่ชน ${pre.filter(pii).length}`);
    const real = (await auditText()).filter((r) => pii(r.t));
    eq(real.map((r) => r.t.slice(0, 120)), [], "audit มีอีเมล/เบอร์");
  });
  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { await cleanupTenants(tenantIds); await cleanupUsers(); await dropControlTables(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const left = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]); const lu = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AgentUser" WHERE "displayName" LIKE $1`, [`${IDN_MARK}%`]); console.log(`  ฟิกซ์เจอร์ค้างหลังลบ: ${left[0]?.n ?? "?"} ร้าน · ผู้ใช้เอเจนซี่ ${lu[0]?.n ?? "?"}`); } catch { /* */ }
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
console.log(`\n===== QC TRIPS A1.4a2 · โควตาเอเจนซี่ (ผู้กระทำ AGENT) =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} · ข้าม ${skipped.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`แดง "ยังไม่สร้าง": ${notBuilt.join(" ") || "ไม่มี"} · พัง (ข้อสอบ/ฟิกซ์เจอร์): ${broken.join(" ") || "ไม่มี"} · แดงอื่น: ${otherRed.join(" ") || "ไม่มี"}`);
for (const i of INFO) console.log(`ℹ️ ${i}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), notBuilt, broken, otherRed, skipped: skipped.map((c) => c.id), groups: groupsOut })}`);
process.exit(exitCode);
