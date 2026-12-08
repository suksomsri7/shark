// QC — TRIPS A1.6a2 · ใบแจ้งยอดเอเจนซี่ฝั่งร้าน — บริการ agency/agent-money-statement.ts (สร้าง/ออก/VOID) · ตัวอ่านรายการ/รายละเอียดใบ · ลูกหนี้ตามอายุ · งานรายวัน agency.statements · POLICY_VARIES_BY_UNIT · fitness
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนมีโค้ด) — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบตามมติ)
// ใบสั่ง: ledger/trips-briefs/A1.6.md §2.4 §3.1–§3.4 §7 + มติผู้คุมรอบ 1–5 (ชนะตัวใบ · ขอบเขต a2 = บรรทัด "a2 (เต็ม · ⇒ นับ)" มติรอบ 5) · ไม่มี recordStatementPayment/settles/event/คิวเอกสาร/WHT/จอ/migration
// ยอด = R1‴ (มติรอบ 4) · เลขคิดมือ ก ข ค ของ a1.6a1 (charge ใบ 1 = 8,693,040 · ใบ 2 = 718,150) · สัญญาที่ใบไม่ระบุ = "คำแนะนำของผู้เขียนข้อสอบ" OB-n ท้ายไฟล์
// กลุ่ม: PC ตัวควบคุม (a1 ทำงาน) · A บริการสร้าง/ออก/VOID · R ตัวอ่าน · G อายุลูกหนี้ · J งานรายวัน · F fitness · C พร้อมกัน · Z ปิดท้าย — ข้อที่ของยังไม่มี ⇒ "ยังไม่สร้าง (not built)"
// 🔴 ร้านชั่วคราว slug `trips-a16b-*` (A · B · J งานรายวัน · K แยกร้านของงาน) ลบใน finally · นาฬิกา = ctx.now / opts.now · ไม่มีข้องบบรรทัด/ขอบเขต diff/ตัวช่วยเลน
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a1.6a2.mts
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { AGENCY_BALANCE_DRIFT_SQL, AGENCY_STATEMENT_DRIFT_SQL } from "./trips-agency-invariants.mjs";
import { PRODUCT_RACHA, STATEMENT_ST_PTD_1 } from "./trips-fixture.mjs";

const LABEL = "qc-trips-a1.6a2";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
(globalThis as unknown as Record<string, unknown>).AsyncLocalStorage ??= (await import("node:async_hooks")).AsyncLocalStorage;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
// ═══════════════ harness (แบบ qc-trips-a1.5a4) ═══════════════
type Res = "PASS" | "FAIL" | "SKIP";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
const NB = "ยังไม่สร้าง (not built)";
const PROVISIONAL: string[] = [];
const INFO: string[] = [];
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 280);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x)) ?? String(v)).slice(0, 320); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${res !== "PASS" && why ? ` — ${why}` : ""}`);
};
let INV_TIDS: string[] = [];
let invGuard: ((tids: string[]) => Promise<string[]>) | null = null;
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  if (/\[ชั่วคราว/.test(name)) PROVISIONAL.push(id);
  let base: Set<string> | null = null;
  if (invGuard && INV_TIDS.length) { try { base = new Set(await invGuard(INV_TIDS)); } catch { base = null; } }
  if (base?.size) INFO.push(`${id}: ค่าคงที่ผิดค้างจากข้อก่อน ${base.size} รายการ (ไม่นับในข้อนี้) ${[...base].slice(0, 3).join(" · ")}`);
  try {
    await fn();
    const b0 = base, g0 = invGuard;
    if (b0 && g0) { const left = (await g0(INV_TIDS)).filter((v) => !b0.has(v)); if (left.length) throw new AssertFail(`ข้อนี้ทิ้งค่าคงที่ B1–B3/S1–S3/S5 ผิดไว้: ${fmt(left.slice(0, 4))}`); }
    record(id, name, "PASS", "");
  } catch (e) { record(id, name, "FAIL", e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`); }
};
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `a16bqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-a16b-";
const EMAIL_PREFIX = "trips-a16b-";
const IDN_MARK = "a16bqc";
const CTL_PREFIX = "_qc_a16b_ctl_";
const HOUR = 3_600_000, DAY = 86_400_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const key = (p = "k") => `qcA16b${p}${hex(6)}`;
const isDeadlock = (r: Rec) => /40P01|deadlock|P2034/i.test(`${String(r.e ?? "")} ${String(r.pg ?? "")} ${String(r.message ?? "")}`);
const N = (v: unknown) => Number(v);

// ═══════════════ สเปก ═══════════════
const TM = "src/lib/modules/trips/";
const CORE_FILE = TM + "agent-statement-core.ts", SVC_FILE = TM + "agent-statement.ts", WRITER = TM + "agent-ledger.ts";
const MIG_DIR = "prisma/migrations/20270205000000_agency_a16";
const ADULT = PRODUCT_RACHA.adultSatang, CHILD = PRODUCT_RACHA.childSatang, PARK_ADULT = PRODUCT_RACHA.parkAdultSatang, PARK_CHILD = PRODUCT_RACHA.parkChildSatang;
const R0 = 718_150;
/** เวลาไทย → ISO (UTC) */
const BKK = (ymd: string, hms = "10:00:00") => new Date(`${ymd}T${hms}+07:00`);
const refDigits = () => `TRX-2026-${String(randomBytes(3).readUIntBE(0, 3) % 1_000_000).padStart(6, "0")}`;
const SEMI = "SEMI_MONTHLY_1_16";

// ═══ แบบอ้างอิงของผู้เขียนข้อสอบ (บริสุทธิ์ · ใช้ตรวจผลของผู้สร้าง ไม่ใช่สัญญาของชื่อ) ═══
const addDays = (ymd: string, d: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + d * DAY).toISOString().slice(0, 10);
/** 00:00 ไทยของวัน ymd (UTC = วันก่อน 17:00) */
const bkkMidnight = (ymd: string) => new Date(Date.parse(`${ymd}T00:00:00Z`) - 7 * HOUR);
const bkkToday = (d: Date) => new Date(d.getTime() + 7 * HOUR).toISOString().slice(0, 10);
/** งวดครึ่งเดือนของวันไทย ymd */
const semiOf = (ymd: string) => { const [y, m, dd] = ymd.split("-").map(Number); const last = new Date(Date.UTC(y!, m!, 0)).getUTCDate(); const mm = `${y}-${String(m).padStart(2, "0")}`;
  return dd! <= 15 ? { periodKey: `S:${mm}:1`, periodFrom: `${mm}-01`, periodTo: `${mm}-15` } : { periodKey: `S:${mm}:2`, periodFrom: `${mm}-16`, periodTo: `${mm}-${String(last).padStart(2, "0")}` }; };
/** แบบอ้างอิง: กระจายยกยอด (§2.4 · ไล่ใบใหม่สุด · เหลือ ⇒ ใบเก่าสุด) — statements เรียงเก่า→ใหม่ */
function oAllocate(B: number, sts: { id: string; charge: number }[]): { id: string; alloc: number; paid: number; status: string }[] {
  let rem = Math.max(0, B); const alloc = new Map<string, number>();
  for (let i = sts.length - 1; i >= 0; i--) { const s = sts[i]!; const a = Math.min(rem, Math.max(0, s.charge)); alloc.set(s.id, a); rem -= a; } // R1″: B ≤ Σ charge เสมอ (ไม่มีส่วนเหลือ)
  return sts.map((s) => { const a = alloc.get(s.id) ?? 0; const c = Math.max(0, s.charge); return { id: s.id, alloc: a, paid: Math.max(0, c - a), status: a === 0 ? "PAID" : a < c ? "PARTIAL" : "ISSUED" }; });
}
/** แบบอ้างอิง: บรรทัดใบ (CC §I.3 :888 · ใบ §2.2) */
function oLines(rows: [string, number][], opening = 0) {
  const s = (ks: string[]) => rows.filter(([k]) => ks.includes(k)).reduce((a, [, v]) => a + v, 0);
  const L = { openingSatang: opening, salesSatang: s(["CHARGE"]), passThroughSatang: s(["CHARGE_PASS_THROUGH"]), commissionSatang: -s(["COMMISSION_NETTED"]), commissionVatSatang: -s(["COMMISSION_VAT"]), whtSatang: s(["WHT_GROSSUP"]),
    cancelledSatang: s(["CANCELLATION", "COMMISSION_CLAWBACK"]), adjustmentSatang: s(["ADJUSTMENT"]), otherSatang: s(["REFUND_TO_AGENT", "COMMISSION_EARNED", "COMMISSION_PAID", "WHT_WITHHELD"]), paidDuringPeriodSatang: -s(["PAYMENT", "WALLET_TOPUP"]), totalSatang: 0, chargeSatang: 0 };
  L.totalSatang = L.openingSatang + L.salesSatang + L.passThroughSatang - L.commissionSatang - L.commissionVatSatang + L.whtSatang + L.cancelledSatang + L.adjustmentSatang + L.otherSatang - L.paidDuringPeriodSatang;
  L.chargeSatang = L.totalSatang - L.openingSatang + L.paidDuringPeriodSatang; for (const k0 of Object.keys(L) as (keyof typeof L)[]) L[k0] = L[k0] + 0; return L; // ORACLE-EDIT รอบ 0c: −0 → 0
}
const LINE_KEYS = ["openingSatang", "salesSatang", "passThroughSatang", "commissionSatang", "commissionVatSatang", "whtSatang", "cancelledSatang", "adjustmentSatang", "otherSatang", "paidDuringPeriodSatang", "totalSatang"] as const;
const CHARGE_KINDS = ["CHARGE", "CHARGE_PASS_THROUGH", "COMMISSION_NETTED", "COMMISSION_VAT", "WHT_GROSSUP"];
/** แบบอ้างอิง R1″ (มติรอบ 3 · เดบิต/เครดิต · คิดจากสภาพปัจจุบัน): เดบิต = ชุด CHARGE ทั้งชุด · CANCELLATION ≤ 0 ที่ชุด CHARGE ของการจองยังเปิดหรือผูกใบเดียวกัน · แถวยอดบวกทุกชนิด (ไม่ใช่ PAYMENT/WALLET_TOPUP)
 *  เครดิต = ที่เหลือ (PAYMENT · WALLET_TOPUP · CANCELLATION ≤ 0 ของการจองที่ชุด CHARGE ผูกใบที่ออกแล้วคนละใบ · ยอดลบเดี่ยว) · เปิด = ไม่ผูก/ผูก DRAFT
 *  charge_k = Σ เดบิตที่ผูกใบ k (ออกแล้ว) · B = max(0, Σ charge + Σ เครดิต) ≡ max(0, balance − Σ เดบิตเปิด) */
type ORow = { kind: string; amountSatang: number; bookingId: string | null; statementId: string | null; statementStatus: string | null };
function oR2(rows: ORow[]) { // R1‴ (มติรอบ 4 · แทนกฎแถวยกเลิกของ R1″)
  const isOpen = (st: string | null, ss: string | null) => st === null || ss === "DRAFT" || ss === "VOID";
  const cs = new Map<string, ORow>(); for (const r of rows) if (r.kind === "CHARGE" && r.bookingId) cs.set(r.bookingId, r);
  /** ตำแหน่งเดบิตของแถว: ชุด CHARGE = ของตัวเอง · CANCELLATION ≤ 0 = ตำแหน่งของชุด CHARGE การจองเดียวกัน · ยอดบวกอื่น = ของตัวเอง · null = เครดิตทั่วไป */
  const loc = (r: ORow): { st: string | null; ss: string | null } | null => {
    if (CHARGE_KINDS.includes(r.kind)) return { st: r.statementId, ss: r.statementStatus };
    if (r.kind === "CANCELLATION" && r.amountSatang <= 0) { const c = r.bookingId ? cs.get(r.bookingId) : undefined; return c ? { st: c.statementId, ss: c.statementStatus } : null; }
    if (r.amountSatang > 0 && !["PAYMENT", "WALLET_TOPUP"].includes(r.kind)) return { st: r.statementId, ss: r.statementStatus };
    return null; };
  let bal = 0, openDebit = 0, credits = 0; const charge: Record<string, number> = {};
  for (const r of rows) { bal += r.amountSatang; const l = loc(r); if (!l) credits += r.amountSatang; else if (isOpen(l.st, l.ss)) openDebit += r.amountSatang; else charge[l.st!] = (charge[l.st!] ?? 0) + r.amountSatang; }
  const sumC = Object.values(charge).reduce((a, b) => a + b, 0);
  return { billed: Math.max(0, sumC + credits), billed2: Math.max(0, bal - openDebit), charge, credits };
}
const halfUp = (x: number, n: number, d: number) => Math.floor((x * n * 2 + d) / (2 * d));

// ═══ เลขคิดมือ §4 (ชุดแถวฟิกซ์เจอร์ · สตางค์) ═══
/** ก: 10 การจอง (CHARGE 1,017,000 · PT 114,000 · NET −152,550 · WHT 4,577×9 + 4,572) · ยกเลิกเต็ม 1 การจอง −718,150 · รับ −500,000 */
const ROWS_K: [string, number, string][] = [];
for (let i = 0; i < 10; i++) { const d = `2026-11-${String(2 + i).padStart(2, "0")}`; ROWS_K.push(["CHARGE", 1_017_000, d], ["CHARGE_PASS_THROUGH", 114_000, d], ["COMMISSION_NETTED", -152_550, d], ["WHT_GROSSUP", i < 9 ? 4_577 : 4_572, d]); }
ROWS_K.push(["PAYMENT", -500_000, "2026-11-13"], ["CANCELLATION", -718_150, "2026-11-14"]);
/** ข: ยกเลิก 50% A23 เท็จ −419,075 (18 พ.ย.) · ยืนยันใหม่ 4 แถว (20 พ.ย.) · จ่าย (25 พ.ย.) */
const rowsKh = (pay: number, cx: Rec = {}): [string, number, string, Rec?][] => [["CANCELLATION", -419_075, "2026-11-18", cx], ["CHARGE", 700_000, "2026-11-20"], ["CHARGE_PASS_THROUGH", 120_000, "2026-11-20"], ["COMMISSION_NETTED", -105_000, "2026-11-20"], ["WHT_GROSSUP", 3_150, "2026-11-20"], ["PAYMENT", -pay, "2026-11-25"]];
const CHARGE_SET4 = (d: string): [string, number, string][] => [["CHARGE", 700_000, d], ["CHARGE_PASS_THROUGH", 120_000, d], ["COMMISSION_NETTED", -105_000, d], ["WHT_GROSSUP", 3_150, d]];

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 30 });
const appPool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 12 });
appPool.on("error", () => undefined);
/** ORACLE-EDIT o1: ตัวดักคิวรีของพูลแอป (แบบ qc-trips-a1.5a4 · เปิดด้วย QLOGGING) — ใช้พิสูจน์ "ไม่อ่านแถวสมุด" และ EXPLAIN คิวรีจริงของแอป */
type QLog = { text: string; values: unknown[] };
const QLOG: QLog[] = []; let QLOGGING = false;
appPool.on("connect", (client: pg.PoolClient) => {
  const cl = client as unknown as Rec; const orig = (cl.query as AnyFn).bind(client);
  cl.query = (...a: unknown[]) => { if (QLOGGING) { const x = a[0]; if (typeof x === "string") QLOG.push({ text: x, values: Array.isArray(a[1]) ? (a[1] as unknown[]) : [] }); else { const o = R(x); QLOG.push({ text: String(o.text ?? ""), values: Array.isArray(o.values) ? (o.values as unknown[]) : [] }); } } return orig(...a); };
});
async function presetAppPrisma(): Promise<void> {
  try {
    const g = globalThis as unknown as { prisma?: unknown }; if (g.prisma) return;
    const PCm = (await import("@prisma/client")) as unknown as Rec, AD = (await import("@prisma/adapter-pg")) as unknown as Rec;
    const adapter = new (AD.PrismaPg as new (p: unknown) => Rec)(appPool);
    g.prisma = new (PCm.PrismaClient as new (o: unknown) => unknown)({ adapter, transactionOptions: { timeout: 30_000, maxWait: 10_000 } });
  } catch (e) { INFO.push(`presetAppPrisma: ${errMsg(e)}`); }
}
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => {
  for (let i = 0; ; i++) { try { return (await pool.query<T>(sql, params)).rows; } catch (e) { if (i < 2 && /ECONNRESET|terminat|Connection terminated/i.test(errMsg(e))) { await sleep(1500); continue; } throw e; } }
};
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string, fresh = false) => { if (fresh || !colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [t])); return colCache.get(t) ?? []; };
const hasCol = async (t: string, c: string) => (await cols(t)).some((x) => x.column_name === c);
const pgCode = (e: unknown) => String((e as { code?: unknown }).code ?? "");
async function insertSql(table: string, vals: Rec, strict = false): Promise<{ sql: string; params: unknown[]; id: string }> {
  const c0 = await cols(table); if (!c0.length) throw new AssertFail(`ยังไม่มีตาราง ${table}`);
  const v: Rec = { ...vals }; const names = new Set(c0.map((c) => c.column_name));
  if (!strict) for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of c0) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    v[c.column_name] = t === "text" ? `qc${hex(4)}` : ["integer", "bigint", "numeric", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  return { sql: `INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, params: keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }), id: String(v.id ?? "") };
}
async function insertRow(table: string, vals: Rec, client: pg.Pool | pg.PoolClient = pool, strict = false): Promise<string> { const s = await insertSql(table, vals, strict); await client.query(s.sql, s.params); return s.id; }
async function pgTx<T>(f: (c: pg.PoolClient) => Promise<T>, commit = false): Promise<T> {
  const c = await pool.connect();
  try { await c.query("BEGIN"); const r = await f(c); await c.query(commit ? "COMMIT" : "ROLLBACK"); return r; }
  catch (e) { try { await c.query("ROLLBACK"); } catch { /* */ } throw e; } finally { c.release(); }
}
/** ลำดับคำสั่งใน tx เดียว (savepoint ต่อคำสั่ง) → "<code>:<constraint>" ("" = ผ่าน) · ROLLBACK ทั้งหมด */
async function codesC(steps: (string | [string, unknown[]] | ((c: pg.PoolClient) => Promise<unknown>))[]): Promise<string[]> {
  return pgTx(async (c) => {
    const out: string[] = [];
    for (const s of steps) {
      await c.query("SAVEPOINT s");
      try { if (typeof s === "string") await c.query(s); else if (typeof s === "function") await s(c); else await c.query(s[0], s[1]); out.push(""); await c.query("RELEASE SAVEPOINT s"); }
      catch (e) { if (e instanceof AssertFail) throw e; out.push(`${pgCode(e) || errMsg(e)}:${String(R(e).constraint ?? "")}`); await c.query("ROLLBACK TO SAVEPOINT s"); }
    }
    return out;
  });
}
let TENANT_TABLES: string[] = [];
async function loadTenantTables() {
  TENANT_TABLES = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE' ORDER BY c.table_name`)).map((r) => r.t);
}
async function purgeLedger(tids: string[]) {
  if (!tids.length) return;
  try { await pgTx(async (c) => { await c.query(`SET LOCAL shark.ledger_purge = 'on'`); await c.query(`DELETE FROM "AgentLedgerEntry" WHERE "tenantId" = ANY($1::text[]) OR "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); }, true); }
  catch (e) { console.log(`  ⚠️ ลบสมุดทดสอบ: ${errMsg(e)}`); }
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  if (!TENANT_TABLES.length) await loadTenantTables();
  await purgeLedger(tids);
  try { await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE ANY($1::text[])`, [tids.map((t) => `%${t}%`)]); } catch { /* */ }
  try { await pool.query(`DELETE FROM "AgentBalance" WHERE "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); } catch { /* */ }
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

// ═══════════════ ค่าคงที่ (ใบ §7 แถว "ค่าคงที่") ═══════════════
/** B1–B3 (เดิม) + S1 total = opening + Σ ผูก · S2 ใบล่าสุด: total + Σ ไม่ผูก = หัวสมุด · S3 opening = total ของ prev (ใบแรก 0) · S5 ไม่มีแถวไม่ผูกที่ createdAt < periodEnd ของใบล่าสุดและ seq ≤ seq สูงสุดที่ผูก · ผูกใบ VOID/ใบบัญชีอื่น = ผิด */
async function invViol(tids: string[]): Promise<string[]> {
  if (!(await cols("AgentLedgerEntry")).length) return [];
  const out: string[] = [];
  for (const r of (await pool.query(AGENCY_BALANCE_DRIFT_SQL, [tids])).rows as Rec[]) out.push(`${String(r.rule)} ${String(r.agentAccountId)} b${String(r.balanceSatang)} Σ${String(r.ledgerSatang)}`);
  for (const r of (await pool.query(AGENCY_STATEMENT_DRIFT_SQL, [tids])).rows as Rec[]) out.push(`S1 ${String(r.id)} total${String(r.totalSatang)} open${String(r.openingSatang)} Σ${String(r.entriesSatang)}`);
  for (const r of await q<{ v: string }>(`SELECT 'SB '||e.id AS v FROM "AgentLedgerEntry" e LEFT JOIN "AgentStatement" s ON s.id = e."statementId"
      WHERE e."tenantId" = ANY($1::text[]) AND e."statementId" IS NOT NULL AND (s.id IS NULL OR s.status = 'VOID' OR s."agentAccountId" <> e."agentAccountId" OR s."tenantId" <> e."tenantId")`, [tids])) out.push(r.v);
  if (await hasCol("AgentStatement", "prevStatementId")) {
    const latest = `SELECT s.* FROM "AgentStatement" s WHERE s."tenantId" = ANY($1::text[]) AND s.status <> 'VOID' AND NOT EXISTS (SELECT 1 FROM "AgentStatement" x WHERE x."prevStatementId" = s.id AND x.status <> 'VOID')`;
    for (const r of await q<{ v: string }>(`WITH l AS (${latest}) SELECT 'S2 '||l.id||' total'||l."totalSatang"||' free'||COALESCE(u.s,0)||' bal'||b."balanceSatang" AS v FROM l JOIN "AgentBalance" b ON b."agentAccountId" = l."agentAccountId"
        LEFT JOIN (SELECT "agentAccountId", sum("amountSatang")::bigint AS s FROM "AgentLedgerEntry" WHERE "statementId" IS NULL GROUP BY 1) u ON u."agentAccountId" = l."agentAccountId" WHERE l."totalSatang" + COALESCE(u.s,0) <> b."balanceSatang"`, [tids])) out.push(r.v);
    for (const r of await q<{ v: string }>(`SELECT 'S2n '||"agentAccountId"||' n'||count(*) AS v FROM (${latest}) l GROUP BY "agentAccountId" HAVING count(*) > 1`, [tids])) out.push(r.v);
    for (const r of await q<{ v: string }>(`SELECT 'S3 '||s.id AS v FROM "AgentStatement" s LEFT JOIN "AgentStatement" p ON p.id = s."prevStatementId"
        WHERE s."tenantId" = ANY($1::text[]) AND s.status <> 'VOID' AND ((s."prevStatementId" IS NULL AND s."openingSatang" <> 0) OR (s."prevStatementId" IS NOT NULL AND (p.id IS NULL OR p.status = 'VOID' OR p."agentAccountId" <> s."agentAccountId" OR p."totalSatang" <> s."openingSatang")))`, [tids])) out.push(r.v);
    for (const r of await q<{ v: string }>(`WITH l AS (${latest}), mx AS (SELECT l.id, l."agentAccountId", l."periodTo", (SELECT max(e.seq) FROM "AgentLedgerEntry" e WHERE e."statementId" = l.id) AS m FROM l)
        SELECT 'S5 '||e.id AS v FROM mx JOIN "AgentLedgerEntry" e ON e."agentAccountId" = mx."agentAccountId" AND e."statementId" IS NULL AND e.seq <= COALESCE(mx.m, 0)
        AND e."createdAt" < (((mx."periodTo" + 1)::timestamp) - interval '7 hours')`, [tids])) out.push(r.v);
  }
  return out;
}
invGuard = invViol;

let exitCode = 1;
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers(); await dropControlTables();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  await presetAppPrisma();
  const TRI = await tryImport("@/lib/modules/trips");
  const AGI = await tryImport("@/lib/modules/agency");
  const DBI = await tryImport("@/lib/core/db");
  const SETI = await tryImport("@/lib/core/settings");
  const LEDF = await tryImport("@/lib/modules/trips/agent-ledger");
  const LCORE = await tryImport("@/lib/modules/trips/agent-ledger-core");
  const SCORE = await tryImport("@/lib/modules/trips/agent-statement-core");
  const SSVC = await tryImport("@/lib/modules/trips/agent-statement");
  const tf = (n: string): AnyFn | null => (typeof TRI.mod?.[n] === "function" ? (TRI.mod[n] as AnyFn) : null);
  const T = (n: string): AnyFn => { const f = tf(n); if (!f) throw new AssertFail(`${NB}: facade trips ไม่มี ${n}${TRI.err ? ` (${TRI.err.slice(0, 80)})` : ""}`); return f; };
  const AG = (n: string): AnyFn => { const f = AGI.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`facade agency ไม่มี ${n}`); return f as AnyFn; };
  const S = (n: string): AnyFn => { const f = SETI.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`settings ไม่มี ${n}`); return f as AnyFn; };
  /** ฟังก์ชันของ A1.6 (ไม่มี ⇒ ยังไม่สร้าง) */
  const C6 = (n: string): AnyFn => { const f = SCORE.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`${NB}: agent-statement-core ไม่มี ${n}${SCORE.err ? ` (${SCORE.err.slice(0, 60)})` : ""}`); return f as AnyFn; };
  const S6 = (n: string): AnyFn => { const f = SSVC.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`${NB}: agent-statement ไม่มี ${n}${SSVC.err ? ` (${SSVC.err.slice(0, 60)})` : ""}`); return f as AnyFn; };
  const needSvc = () => { T("generateStatement"); T("issueStatement"); T("voidStatement"); };
  const needMig = async () => { if (!(await hasCol("AgentStatement", "prevStatementId")) || !(await hasCol("AgentCommission", "clawbackWhtSatang"))) throw new AssertFail(`${NB}: migration a16 ยังไม่ลงฐาน (ไม่มีคอลัมน์ prevStatementId/clawbackWhtSatang)`); };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return Array.isArray(r) ? { ok: true, value: r } : asRec(r) ?? { ok: "NONE" }; } catch (e) { const x = R(e); return /Abort$/.test(String(x.name ?? "")) ? { ok: false, code: x.code, details: x.details, thrown: true } : { ok: "THROW", e: errMsg(e), pg: pgCode(e) }; } };
  const td = (tenantId: string, unitId: string): unknown => { const f = DBI.mod?.tenantDb; if (typeof f !== "function") throw new AssertFail(`โหลด tenantDb ไม่ได้ (${DBI.err.slice(0, 80)})`); return (f as AnyFn)({ tenantId, unitId }); };
  const inTx = async (tenantId: string, unitId: string, body: (tx: unknown) => Promise<unknown>): Promise<Rec> => {
    const db = R(td(tenantId, unitId));
    const tr = db.$transaction as ((f: (tx: unknown) => Promise<unknown>, o?: Rec) => Promise<unknown>) | undefined;
    if (typeof tr !== "function") throw new AssertFail("tenantDb ไม่มี $transaction");
    try { const r = await tr.call(db, body, { timeout: 90_000, maxWait: 90_000 }); const rr = asRec(r); return rr && "ok" in rr ? rr : { ok: true, value: r }; }
    catch (e) { const x = e as { code?: unknown; details?: unknown; name?: unknown }; return /Abort$/.test(String(x.name ?? "")) || (typeof x.code === "string" && /^[A-Z_]+$/.test(x.code) && !/^P\d/.test(x.code)) ? { ok: false, code: x.code, details: x.details, thrown: true } : { ok: "THROW", e: errMsg(e), pg: String(x.code ?? "") }; }
  };
  const wcodes = (v: Rec): string[] => (Array.isArray(v.warnings) ? (v.warnings as unknown[]) : []).map((w) => (typeof w === "string" ? w : String(R(w).code)));
  const V = (r: Rec, what: string): Rec => { ok(r.ok === true, `${what}: ${fmt(r)}`); return R(r.value ?? r); };
  const reasonOf = (r: Rec) => R(r.details).reason ?? r.reason;
  const codeR = (r: Rec, code: string | string[], what: string, reason?: string | string[]) => {
    const cs = Array.isArray(code) ? code : [code];
    ok(r.ok === false && cs.includes(String(r.code)), `${what}: ต้อง ${cs.join("|")} ได้ ${fmt(r)}`);
    if (reason) { const rs = Array.isArray(reason) ? reason : [reason]; ok(rs.includes(String(reasonOf(r))), `${what}: reason ต้อง ${rs.join("|")} ได้ ${fmt(reasonOf(r))}`); }
  };

  // ═══════════════ PC ตัวควบคุม ═══════════════
  section("PC", "ตัวควบคุม (เขียวก่อนมีงาน)");
  const CTL = `${CTL_PREFIX}${STAMP}`;
  let ctlErr = "";
  try { await pool.query(`CREATE TABLE "${CTL}" (id text PRIMARY KEY, n int NOT NULL DEFAULT 0)`); } catch (e) { ctlErr = errMsg(e); }
  await st("PC-1", "[db] ฐานต่อได้ · ตารางที่ข้อสอบใช้มีครบ (AgentStatement · AgentLedgerEntry statementId/settledAt · AgentCommission · AgentBalance · SellCounter · OutboxEvent · AuditLog) · ตารางควบคุมสร้างได้", async () => {
    for (const t of ["AgentStatement", "AgentLedgerEntry", "AgentCommission", "AgentBalance", "SellCounter", "OutboxEvent", "AuditLog", "TripBooking", "TripHold"]) ok((await cols(t)).length > 0, `ไม่มีตาราง ${t}`);
    for (const c of ["statementId", "settledAt", "settlesStatementId", "tender"]) ok(await hasCol("AgentLedgerEntry", c), `ไม่มี AgentLedgerEntry.${c}`); ok(!ctlErr, ctlErr);
  });
  await st("PC-2", "[pure] เลขคิดมือ §4 ของข้อสอบ (แบบอ้างอิง): ก แถว Σ = 8,612,115 · บรรทัด = ฟิกซ์เจอร์ STATEMENT_ST_PTD_1 (ยกเว้นวันครบ ⚖️ S1) · charge 9,112,115 · ข total 299,075 · ค 3,911,190 · กระจาย ข/ค ตรงใบ · ง 0 / −281,850 · 50% Wr 1,575", () => {
    const k = oLines(ROWS_K.map(([a, b]) => [a, b]));
    eq([ROWS_K.reduce((a, r) => a + r[1], 0), k.salesSatang, k.passThroughSatang, k.commissionSatang, k.whtSatang, k.cancelledSatang, k.paidDuringPeriodSatang, k.totalSatang, k.chargeSatang], [8_612_115, 10_170_000, 1_140_000, 1_525_500, 45_765, -718_150, 500_000, 8_612_115, 9_112_115], "ก");
    const F = STATEMENT_ST_PTD_1; eq([F.salesSatang, F.parkPassThroughSatang, F.commissionSatang, F.whtSatang, -F.cancelledSatang, F.paidDuringPeriodSatang, F.totalSatang], [k.salesSatang, k.passThroughSatang, k.commissionSatang, k.whtSatang, k.cancelledSatang, k.paidDuringPeriodSatang, k.totalSatang], "ฟิกซ์เจอร์กลาง");
    const kh = oLines(rowsKh(8_612_115).map(([a, b]) => [a, b]), 8_612_115), kc = oLines(rowsKh(5_000_000).map(([a, b]) => [a, b]), 8_612_115);
    eq([kh.totalSatang, kh.chargeSatang, kc.totalSatang, kc.chargeSatang], [299_075, 299_075, 3_911_190, 299_075], "ข/ค");
    // R1‴: ยกเลิก −419,075 เป็นของการจองในใบ 1 ⇒ charge ใบ 1 = 9,112,115 − 419,075 = 8,693,040 · charge ใบ 2 = ชุดใหม่ 718,150 · เครดิตทั่วไป −500,000 −8,612,115 ⇒ B = 9,411,190 − 9,112,115 = 299,075
    eq(oAllocate(299_075, [{ id: "1", charge: 8_693_040 }, { id: "2", charge: 718_150 }]).map((x) => [x.status, x.paid]), [["PAID", 8_693_040], ["PARTIAL", 419_075]], "ข 5 ธ.ค.");
    eq(oAllocate(3_911_190, [{ id: "1", charge: 8_693_040 }, { id: "2", charge: 718_150 }]).map((x) => [x.status, x.alloc, x.paid]), [["PARTIAL", 3_193_040, 5_500_000], ["ISSUED", 718_150, 0]], "ค 5 ธ.ค."); // ค: เครดิตทั่วไป −5,500,000 ⇒ B 3,911,190
    eq([-1_000_000 + R0, halfUp(3_150, 350_000, 700_000), halfUp(105_000, 350_000, 700_000)], [-281_850, 1_575, 52_500], "ง/ส่วน");
  });
  await st("PC-3", "[db] ล็อกสลับลำดับบนตารางควบคุม ⇒ 40P01 (ตัวตรวจ deadlock ของพายุ)", async () => {
    ok(!ctlErr, ctlErr); await pool.query(`INSERT INTO "${CTL}" (id) VALUES ('a'), ('b')`);
    const a = await pool.connect(), b = await pool.connect(); const codes: string[] = [];
    try {
      await a.query("BEGIN"); await b.query("BEGIN");
      await a.query(`SELECT 1 FROM "${CTL}" WHERE id = 'a' FOR UPDATE`); await b.query(`SELECT 1 FROM "${CTL}" WHERE id = 'b' FOR UPDATE`);
      const pa = a.query(`SELECT 1 FROM "${CTL}" WHERE id = 'b' FOR UPDATE`).then(() => "ok", (e) => pgCode(e)); await sleep(150);
      const pb = b.query(`SELECT 1 FROM "${CTL}" WHERE id = 'a' FOR UPDATE`).then(() => "ok", (e) => pgCode(e));
      codes.push(...(await withTimer(Promise.all([pa, pb]), 20_000, "PC-3")));
    } finally { await a.query("ROLLBACK").catch(() => undefined); await b.query("ROLLBACK").catch(() => undefined); a.release(); b.release(); }
    ok(codes.includes("40P01"), `ไม่เห็น 40P01: ${codes.join(",")}`);
  });

  // ── ฟิกซ์เจอร์ (แบบ qc-trips-a1.5a4) ──
  const tA = rid("ta"), tB = rid("tb"), tJ = rid("tj"), tK = rid("tk"), tH = rid("th"), tQ = rid("tq");
  const uA = rid("ua"), uA2 = rid("uc"), uB = rid("ub"), uJ = rid("uj"), uK = rid("uk"), uH = rid("uh"), uQ = rid("uq");
  const UNIT_TENANT: Record<string, string> = { [uA]: tA, [uA2]: tA, [uB]: tB, [uJ]: tJ, [uK]: tK, [uH]: tH, [uQ]: tQ };
  const UNIT_OF: Record<string, string> = { [tA]: uA, [tB]: uB, [tJ]: uJ, [tK]: uK, [tH]: uH, [tQ]: uQ };
  const OWNER_OF: Record<string, string> = { [tA]: "oa", [tB]: "ob", [tJ]: "oj", [tK]: "ok", [tH]: "oh", [tQ]: "oq" };
  const TEN: Record<string, string> = {};
  const USR: Record<string, string> = {}; const ACC: Record<string, string> = {}; const CODE: Record<string, string> = {}; const IDN: Record<string, string> = {};
  type Prod = { id: string; opt: string; unit: string; tenant: string; pt: Record<string, string> };
  const PRD: Record<string, Prod> = {};
  let setupErr = "", seqN = 0;
  const actorOf = (role: string, userId: string) => ({ role, unitAccess: ["*"], permissions: {}, userId });
  const mkUser = async (tenant: string, k: string, role: string, perms: Rec = {}, unitAccess: string[] = ["*"]) => {
    const u = rid(`u${k}`);
    await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${k}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${k}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    USR[k] = u; return u;
  };
  const mkProd = async (key0: string, tenantId: string, unitId: string) => {
    const id = rid(`p${key0}`), o = rid(`o${key0}`);
    await insertRow("TripProduct", { id, tenantId, unitId, slug: `a16bqc-${key0}-${STAMP}`.toLowerCase().replace(/[^a-z0-9-]/g, ""), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทดสอบ ${key0}` }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z"), updatedAt: new Date() });
    await insertRow("TripOption", { id: o, tenantId, unitId, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    const pt: Record<string, string> = {};
    for (const [i, code] of ["ADULT", "CHILD", "INFANT"].entries()) pt[code] = await insertRow("TripPaxType", { id: rid(`pt${code}`), tenantId, unitId, productId: id, code, label: JSON.stringify({ th: code }), countsCapacity: code !== "INFANT", active: true, sortOrder: i, updatedAt: new Date() });
    await insertRow("TripExtra", { id: rid("xpark"), tenantId, unitId, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: PARK_ADULT, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE",
      name: JSON.stringify({ th: "ค่าอุทยาน" }), paxPrices: JSON.stringify({ ADULT: PARK_ADULT, CHILD: PARK_CHILD }), active: true, updatedAt: new Date() });
    for (const [code, amt] of [["ADULT", ADULT], ["CHILD", CHILD]] as const) await insertRow("TripPrice", { id: rid("pr"), tenantId, unitId, productId: id, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amt, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PRD[key0] = { id, opt: o, unit: unitId, tenant: tenantId, pt };
  };
  const setV = async (tenant: string, changes: Rec[]) => { const r = R(await S("setSettings")(actorOf("OWNER", USR[OWNER_OF[tenant]!]!), { tenantId: tenant }, changes, { ackLegalWarn: true })); ok(r.ok === true, `setSettings: ${fmt(r)}`); };
  const agentSet = (acc: string, k: string, value: unknown): Rec => ({ key: k, scope: "AGENT", scopeId: acc, value });
  const TIER: Record<string, string> = {};
  const mkAcc = async (k: string, tenant: string, o: { status?: string; code?: string; unitIds?: string[] } = {}) => {
    const status = o.status ?? "ACTIVE"; const identityId = rid(`i${k}`); const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
    await insertRow("AgentIdentity", { id: identityId, displayName: `${IDN_MARK} ${k} ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE", updatedAt: new Date() }); IDN[k] = identityId;
    const id = rid(`acc${k}`); const code = o.code ?? `Q${k}${hex(2)}`.toUpperCase().slice(0, 16);
    await insertRow("AgentAccount", { id, tenantId: tenant, identityId, kind: "AGENT", code, status, tierId: TIER[tenant] ?? null, partyId: rid("party"), unitIds: o.unitIds ?? [UNIT_OF[tenant]!], legalName: `${IDN_MARK} บจก. ${k}`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false,
      ...(status === "ACTIVE" ? { approvedAt: new Date() } : {}), updatedAt: new Date() });
    await insertRow("AgentBalance", { agentAccountId: id, tenantId: tenant, updatedAt: new Date() });
    ACC[k] = id; CODE[k] = code; TEN[k] = tenant; return id;
  };
  const credit = (a: string, o: { term?: string; cycle?: string | null; action?: string } = {}) => [agentSet(a, "agency.money.paymentMethod", "CREDIT"), agentSet(a, "agency.money.creditLimit", 2_000_000_000), agentSet(a, "agency.money.overLimitAction", o.action ?? "BLOCK_NEW"),
    agentSet(a, "agency.money.creditTermDays", o.term ?? "15"), ...(o.cycle === null ? [] : [agentSet(a, "agency.money.statementCycle", o.cycle ?? SEMI)])];
  const ACC_KEYS = ["CNT", "OD", "PTD", "PTC", "SG", "PN", "WL", "MU", "SU", "VAR", "VR", "TS", "AG1", "FPX", "PG", "RC2", "GC", "AS", "AU", "PEN", "A2D", "CV"];
  const J_KEYS = ["J1", "J2", "J3", "J4", "JF", "JR", "JC"];
  try {
    await loadTenantTables();
    for (const [t, k] of [[tA, "a"], [tB, "b"], [tJ, "j"], [tK, "k"], [tH, "h"], [tQ, "q"]] as const) { await insertRow("Tenant", { id: t, name: `ทดสอบ A1.6a2 ${k}`, slug: `${SLUG}${STAMP}-${k}`, updatedAt: new Date() }); tenantIds.push(t); }
    for (const u of [uA, uA2, uB, uJ, uK, uH, uQ]) await insertRow("BusinessUnit", { id: u, tenantId: UNIT_TENANT[u], type: "TRIPS", status: "ACTIVE", name: `หน่วย ${u.slice(-5)}`, slug: `${SLUG}${u.slice(-8)}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    await mkUser(tA, "oa", "OWNER"); await mkUser(tB, "ob", "OWNER"); await mkUser(tJ, "oj", "OWNER"); await mkUser(tK, "ok", "OWNER"); await mkUser(tH, "oh", "OWNER"); await mkUser(tQ, "oq", "OWNER");
    const ALL5 = { "agency.ledger.view": true, "agency.money.receive": true, "agency.money.refund": true, "agency.money.adjust": true, "agency.money.statement": true };
    await mkUser(tA, "s1", "STAFF", ALL5); await mkUser(tA, "s0", "STAFF", { "agency.ledger.view": true, "agency.money.receive": true }); await mkUser(tA, "r1", "STAFF", ALL5, [uA]); await mkUser(tA, "v1", "STAFF", { "agency.money.statement": true });
    const park = R(R(await S("resolveSetting")({ tenantId: tA }, "trips.parkFee.table", { unitId: uA })).value);
    await setV(tA, [{ key: "trips.tax.vatRegistered", scope: "UNIT", scopeId: uA, value: { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 } }, { key: "trips.parkFee.table", scope: "UNIT", scopeId: uA, value: { ...park, shopRates: [{ label: "เกาะราชา", adultSatang: PARK_ADULT, childSatang: PARK_CHILD, diverSatang: null, effectiveFrom: "2026-11-01" }] } }]);
    await mkProd("A", tA, uA);
    for (const [t, own] of [[tA, "oa"], [tB, "ob"], [tJ, "oj"], [tK, "ok"], [tH, "oh"], [tQ, "oq"]] as const) { const r = R(await AG("ensureAgentTiers")({ tenantId: t, actorUserId: USR[own] })); ok(r.ok === true, `ensureAgentTiers: ${fmt(r)}`); TIER[t] = String(asArr(r.tiers).find((x) => x.code === "B")?.id ?? ""); }
    for (const k of ACC_KEYS) await mkAcc(k, tA, k === "PTD" ? { code: "PTD" } : k === "PTC" ? { code: "PTC" } : ["MU", "VAR"].includes(k) ? { unitIds: [uA, uA2] } : k === "PEN" ? { status: "PENDING" } : {});
    await mkAcc("BB", tB); for (const k of J_KEYS) await mkAcc(k, tJ); await mkAcc("JK", tK); await mkAcc("JP", tK, { status: "PENDING" }); for (const k of ["JD1", "JD2", "JD3"]) await mkAcc(k, tK);
    for (let i = 0; i < 100; i++) await mkAcc(`H${i}`, tH);
    for (let i = 0; i < 60; i++) await mkAcc(`Q${i}`, tQ); await mkAcc("QB", tQ); await mkUser(tQ, "sq", "STAFF", ALL5);
    const creditA = ACC_KEYS.filter((k) => !["PN", "WL", "PG", "VAR"].includes(k));
    await setV(tA, [...creditA.flatMap((k) => credit(ACC[k]!)), ...credit(ACC.PG!, { cycle: "WEEKLY" }), ...credit(ACC.VAR!, { cycle: null }), { key: "agency.money.statementCycle", scope: "UNIT", scopeId: uA2, value: "MONTHLY" },
      agentSet(ACC.PN!, "agency.money.paymentMethod", "PAY_NOW"), agentSet(ACC.WL!, "agency.money.paymentMethod", "WALLET")]);
    await setV(tB, credit(ACC.BB!)); await setV(tK, [...credit(ACC.JK!), ...credit(ACC.JP!), ...["JD1", "JD2", "JD3"].flatMap((k) => credit(ACC[k]!))]);
    await setV(tH, Array.from({ length: 100 }, (_, i) => agentSet(ACC[`H${i}`]!, "agency.money.paymentMethod", "CREDIT"))); // 100 เอเจนซี่: เครดิตชั้น AGENT (ชั้นระดับเอเจนซี่ชนะชั้นหน่วย · ค่าอื่นค่าเริ่ม)
    await setV(tQ, [...Array.from({ length: 60 }, (_, i) => agentSet(ACC[`Q${i}`]!, "agency.money.paymentMethod", "CREDIT")), agentSet(ACC.QB!, "agency.money.paymentMethod", "CREDIT")]);
    await setV(tJ, [...J_KEYS.filter((k) => k !== "J3").flatMap((k) => credit(ACC[k]!)), agentSet(ACC.J3!, "agency.money.paymentMethod", "PAY_NOW")]);
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  INV_TIDS = [tA, tB, tJ, tK, tH, tQ];

  // ── ตัวช่วยของข้อสอบ ──
  /** แทรกแถวสมุดตรง (ฟิกซ์เจอร์ · createdAt ควบคุม) + ปรับหัวสมุดใน tx เดียว (FOR UPDATE) — คืน id ตามลำดับ */
  const seed = async (k: string, rows: [string, number, string | Date, Rec?][], tenant = TEN[k] ?? tA): Promise<string[]> => {
    const acc = ACC[k]; ok(acc, `ไม่มีบัญชี ${k} (${setupErr || "ยังไม่ตั้ง"})`); const unit = UNIT_OF[tenant]!;
    return pgTx(async (c) => {
      const h = (await c.query(`SELECT "lastSeq" FROM "AgentBalance" WHERE "agentAccountId" = $1 FOR UPDATE`, [acc])).rows[0] as Rec | undefined; ok(h, `ไม่มีหัวสมุด ${k}`);
      let sq = N(h!.lastSeq), sum = 0; const ids: string[] = []; let lastCharge: Rec | null = null;
      for (const [kind, amt, at0, ex] of rows) {
        sq++; const id = rid("se"); const at = at0 instanceof Date ? at0 : at0.length === 10 ? BKK(at0) : new Date(at0); const x = ex ?? {};
        const v: Rec = { id, tenantId: tenant, agentAccountId: acc, unitId: unit, seq: sq, kind, amountSatang: amt, idempotencyKey: `qcseed:${hex(8)}`, actorId: "qc", createdAt: at };
        if (["CHARGE", "CHARGE_PASS_THROUGH", "COMMISSION_NETTED", "COMMISSION_VAT", "WHT_GROSSUP", "CANCELLATION"].includes(kind)) { v.bookingKind = "TRIP"; v.bookingId = x.bookingId ?? (kind === "CHARGE" ? `bkqc${hex(4)}` : String(lastCharge?.bookingId ?? `bkqc${hex(4)}`)); }
        if (["COMMISSION_NETTED", "COMMISSION_VAT", "WHT_GROSSUP"].includes(kind)) v.commissionId = x.commissionId ?? `cmqc${String(v.bookingId).slice(-8)}`;
        if (kind === "CANCELLATION") v.refEntryId = x.refEntryId ?? ids[0] ?? id;
        if (["PAYMENT", "WALLET_TOPUP", "REFUND_TO_AGENT"].includes(kind)) { v.tender = "TRANSFER"; v.receivedAt = at; }
        if (["ADJUSTMENT", "REFUND_TO_AGENT"].includes(kind)) { v.approvalId = `apqc${hex(3)}`; v.reasonCode = "OTHER"; v.reason = "ปรับยอด (ฟิกซ์เจอร์)"; if (kind === "ADJUSTMENT") v.unitId = null; }
        if (kind === "CANCELLATION" && x.bookingId === undefined && lastCharge) v.bookingId = lastCharge.bookingId;
        Object.assign(v, Object.fromEntries(Object.entries(x).filter(([kk]) => !["bookingId", "commissionId", "refEntryId"].includes(kk))));
        await insertRow("AgentLedgerEntry", v, c, true); ids.push(id); sum += amt; if (kind === "CHARGE") lastCharge = v;
      }
      await c.query(`UPDATE "AgentBalance" SET "balanceSatang" = "balanceSatang" + $2::bigint, "lastSeq" = $3, version = version + 1 WHERE "agentAccountId" = $1`, [acc, sum, sq]);
      return ids;
    }, true);
  };
  const seedK = async (k: string) => seed(k, ROWS_K.map(([a, b, d]) => [a, b, d]));
  /** ข/ค: แถวยกเลิก 50% เป็นของการจองที่ 2 ของ ก (แถว CHARGE ลำดับ 2 · ผูกใบ 1) — R1‴ ลด charge ใบ 1 */
  const cxB2 = async (k: string): Promise<Rec> => { const r = (await q<Rec>(`SELECT id, "bookingId" FROM "AgentLedgerEntry" WHERE "agentAccountId" = $1 AND kind = 'CHARGE' ORDER BY seq LIMIT 1 OFFSET 1`, [ACC[k]]))[0] ?? {}; return { bookingId: r.bookingId, refEntryId: r.id }; };
  const NOWD = BKK("2026-12-05", "10:00:00");
  const sctx = (o: { now?: Date; tenant?: string; user?: string; actor?: Rec } = {}): Rec => ({ tenantId: o.tenant ?? tA, unitId: UNIT_OF[o.tenant ?? tA], channel: "COUNTER", actor: o.actor ?? { kind: "STAFF", userId: USR[o.user ?? OWNER_OF[o.tenant ?? tA]!] }, now: o.now ?? NOWD, locale: "th" });
  const gen = (k: string, periodKey?: string, o: { now?: Date; tenant?: string; acc?: string } = {}) => call(T("generateStatement"), sctx({ ...o, tenant: o.tenant ?? TEN[k] }), { agentAccountId: o.acc ?? ACC[k], ...(periodKey !== undefined ? { periodKey } : {}) });
  const stRow = async (id: unknown) => (await q<Rec>(`SELECT s.*, to_char(s."periodFrom", 'YYYY-MM-DD') AS pf, to_char(s."periodTo", 'YYYY-MM-DD') AS pt, to_char(s."dueAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS due, to_char(s."issuedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS iss FROM "AgentStatement" s WHERE s.id = $1`, [String(id)]))[0] ?? {};
  const stsOf = async (k: string) => q<Rec>(`SELECT s.*, to_char(s."periodTo", 'YYYY-MM-DD') AS pt FROM "AgentStatement" s WHERE s."agentAccountId" = $1 ORDER BY s."createdAt", s.id`, [ACC[k]]);
  const issue = async (id: unknown, o: { now?: Date; version?: number } = {}) => { const s = await stRow(id); return call(T("issueStatement"), sctx({ now: o.now, tenant: String(s.tenantId ?? tA) }), { statementId: String(id), expectedVersion: o.version ?? N(s.version) }); };
  const voidSt = async (id: unknown, o: { now?: Date; version?: number; reason?: string } = {}) => { const s = await stRow(id); return call(T("voidStatement"), sctx({ now: o.now, tenant: String(s.tenantId ?? tA) }), { statementId: String(id), expectedVersion: o.version ?? N(s.version), reason: o.reason ?? "ออกใบผิดงวด" }); };
  const genIssue = async (k: string, periodKey: string, now = NOWD) => { const g = V(await gen(k, periodKey, { now }), `สร้าง ${k} ${periodKey}`); ok(g.created === true && g.statementId, `สร้าง ${k}: ${fmt(g)}`); V(await issue(g.statementId, { now }), `ออก ${k} ${periodKey}`); return String(g.statementId); };
  const headOf = async (k: string) => (await q<Rec>(`SELECT "balanceSatang"::text AS b, "lastSeq" FROM "AgentBalance" WHERE "agentAccountId" = $1`, [ACC[k]]))[0] ?? {};
  const boundOf = async (stId: unknown) => q<Rec>(`SELECT id, seq, kind, "amountSatang", "settledAt" FROM "AgentLedgerEntry" WHERE "statementId" = $1 ORDER BY seq`, [String(stId)]);
  const unboundSum = async (k: string) => N((await q<Rec>(`SELECT COALESCE(sum("amountSatang"),0)::text AS s FROM "AgentLedgerEntry" WHERE "agentAccountId" = $1 AND "statementId" IS NULL`, [ACC[k]]))[0]?.s ?? 0);
  const overdue = async (k: string, at: Date): Promise<boolean> => { const f = LEDF.mod?.agentOverdueOfTx; ok(typeof f === "function", "ไม่มี agentOverdueOfTx"); const t0 = TEN[k] ?? tA; return (await (f as AnyFn)(td(t0, UNIT_OF[t0]!), t0, ACC[k], at)) === true; };
  const refresh = async (k: string) => { const f = S6("refreshStatementStatusesInTx"); const t0 = TEN[k] ?? tA; const r = await inTx(t0, UNIT_OF[t0]!, (tx) => f(tx, sctx({ now: new Date(), tenant: t0 }), { agentAccountId: ACC[k] }) as Promise<unknown>); ok(r.ok !== "THROW" && r.ok !== false, `refresh: ${fmt(r)}`); };
  const cache = async (id: unknown) => { const s = await stRow(id); return [String(s.status), N(s.paidSatang)]; };
  /** แบบอ้างอิง R1″ จากฐาน (ทุกแถวของเอเจนซี่ + สถานะใบที่ผูก) */
  const oState = async (k: string) => {
    const rows = await q<Rec>(`SELECT e.kind, e."amountSatang", e."bookingId", e."statementId", s.status AS ss FROM "AgentLedgerEntry" e LEFT JOIN "AgentStatement" s ON s.id = e."statementId" WHERE e."agentAccountId" = $1`, [ACC[k]]);
    return oR2(rows.map((r) => ({ kind: String(r.kind), amountSatang: N(r.amountSatang), bookingId: (r.bookingId as string | null) ?? null, statementId: (r.statementId as string | null) ?? null, statementStatus: (r.ss as string | null) ?? null })));
  };
  const oBilled = async (k: string): Promise<number> => (await oState(k)).billed;
  /** S4 (R1″): แคช status/paidSatang ของใบ ISSUED/PARTIAL/PAID = การกระจายแบบอ้างอิง (charge = Σ เดบิตที่ผูก) · B สองรูปเท่ากัน · B ≤ Σ charge */
  const s4 = async (k: string): Promise<string[]> => {
    const o = await oState(k); const bad: string[] = []; if (o.billed !== o.billed2) bad.push(`B สองรูป ${o.billed} ≠ ${o.billed2}`);
    const sts = (await stsOf(k)).filter((s) => ["ISSUED", "PARTIAL", "PAID"].includes(String(s.status))).sort((a, b) => String(a.pt).localeCompare(String(b.pt)));
    const exp = oAllocate(o.billed, sts.map((s) => ({ id: String(s.id), charge: o.charge[String(s.id)] ?? 0 })));
    for (const [i, s] of sts.entries()) { const e = exp[i]!; if (String(s.status) !== e.status || N(s.paidSatang) !== e.paid) bad.push(`S4 ${k} ${String(s.code)} แคช ${String(s.status)}/${N(s.paidSatang)} คาด ${e.status}/${e.paid}`); }
    const sumC = sts.reduce((a, s) => a + Math.max(0, o.charge[String(s.id)] ?? 0), 0); if (o.billed > sumC) bad.push(`B ${o.billed} > Σ charge ${sumC}`);
    return bad;
  };
  const bkOf = async (entryId: string) => String((await q<Rec>(`SELECT "bookingId" FROM "AgentLedgerEntry" WHERE id = $1`, [entryId]))[0]?.bookingId ?? "");
  /** ไม่มีการเขียนใด (ใบของบัญชี · การผูก · หัวสมุด · ตัวนับ ST · audit/outbox ของร้าน) */
  const snapW = async (k: string) => JSON.stringify([
    await q(`SELECT id, status, version, "paidSatang"::text, "issuedAt", "voidedAt" FROM "AgentStatement" WHERE "agentAccountId" = $1 ORDER BY id`, [ACC[k]]),
    await q(`SELECT id, "statementId", "settledAt" FROM "AgentLedgerEntry" WHERE "agentAccountId" = $1 ORDER BY seq`, [ACC[k]]), await headOf(k),
    await q(`SELECT series, period, seq FROM "SellCounter" WHERE "tenantId" = $1 AND series LIKE 'ST:%' ORDER BY series, period`, [tA]),
    (await q<Rec>(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1`, [tA]))[0]?.n, (await q<Rec>(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1`, [tA]))[0]?.n]);

  // ── ทางจริงของ A1.5 (ยืนยัน · รับเงิน · ยกเลิก) ──
  const DEP_DATE = "2027-03-10";
  const mkDep = async (): Promise<string> => {
    const p = PRD.A!; const startsAt = new Date(BKK(DEP_DATE, "08:00:00").getTime() + (seqN++ % 500) * 60_000); const id = rid("d");
    await insertRow("TripDeparture", { id, tenantId: p.tenant, unitId: p.unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate: DEP_DATE, startsAt, endsAt: new Date(startsAt.getTime() + 8 * HOUR), status: "OPEN", capacity: 24, sold: 0, held: 0, reserved: 0, minPax: 8, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    return id;
  };
  const fxHold = async (depId: string, acc: string): Promise<string> => {
    const d = (await q<Rec>(`SELECT * FROM "TripDeparture" WHERE id = $1`, [depId]))[0] ?? {}; const id = rid("h");
    await insertRow("TripHold", { id, tenantId: d.tenantId, unitId: d.unitId, departureId: depId, bookingId: null, channel: "AGENT_PORTAL", agentAccountId: acc, allotmentId: null, qtyPublic: 2, qtyAllot: 0, unitIds: [], purpose: "AGENT_HOLD",
      capKeyHash: hex(32), requestHash: hex(32), idempotencyKey: `ag:${acc}:qc${hex(6)}`, status: "ACTIVE", expiresAt: new Date(Date.now() + 3 * HOUR), updatedAt: new Date() });
    await q(`UPDATE "TripDeparture" SET held = held + 2 WHERE id = $1`, [depId]); return id;
  };
  const ladder = async (dep: string, pct: number) => setV(tA, [{ key: "trips.cancel.ladder", scope: "DEPARTURE", scopeId: dep, value: [{ fromDaysBefore: 60, refundPct: pct }, { fromDaysBefore: 0, refundPct: pct }] }]);
  const agentCtx = (acc: string, now?: Date): Rec => ({ tenantId: tA, unitId: uA, channel: "AGENT_PORTAL", actor: { kind: "AGENT", agentAccountId: acc, agentUserId: "agu_qc_a16b" }, now: now ?? new Date(), locale: "th" });
  const prep = async (acc: string, hold: string, remit = R0, now?: Date) => { await AG("installAgencyPricingPort")(); return call(T("prepareAgencyConfirm"), agentCtx(acc, now), { holdId: hold, pax: [{ paxTypeId: PRD.A!.pt.ADULT, qty: 2 }], booker: { name: "Jonas Weber", phone: "+66812345678", email: "jonas@example.invalid" }, agentRef: "PTD-2291", expectedRemitSatang: remit, idempotencyKey: key("cf") }); };
  const confirmTx = async (prepared: Rec) => { const f = T("confirmAgencyHoldInTx"); return inTx(tA, uA, (tx) => f(tx, prepared) as Promise<unknown>); };
  type Bk = { id: string; dep: string; acc: string };
  const mkConf = async (k: string, o: { pct?: number; remit?: number; now?: Date } = {}): Promise<Bk> => {
    const acc = ACC[k]; ok(acc, `ไม่มีบัญชี ${k}`); const d = await mkDep(); await ladder(d, o.pct ?? 100); const h = await fxHold(d, acc!);
    const v = V(await confirmTx(V(await prep(acc!, h, o.remit ?? R0, o.now), `prepare ${k}`)), `ยืนยัน ${k}`); return { id: String(v.bookingId), dep: d, acc: acc! };
  };
  const receipt = (k: string, amount: number, now?: Date) => call(AG("recordAgentReceipt"), { tenantId: tA, actorUserId: USR.s1 }, { agentAccountId: ACC[k], kind: "PAYMENT", unitId: uA, amountSatang: amount, tender: "TRANSFER", receivedAt: new Date((now ?? new Date()).getTime() - HOUR), reference: refDigits(), idempotencyKey: key("rc") }, { now: now ?? new Date() });
  const sCtxNow = (): Rec => ({ tenantId: tA, unitId: uA, channel: "COUNTER", actor: { kind: "STAFF", userId: USR.oa }, now: new Date(), locale: "th" });
  const cx = async (b: Bk, o: Rec = {}) => {
    const r0 = (await q<Rec>(`SELECT version FROM "TripBooking" WHERE id = $1`, [b.id]))[0] ?? {};
    const qv = await call(T("cancelAgencyBooking"), sCtxNow(), { bookingId: b.id, mode: "QUOTE", reasonKind: "CUSTOMER", reason: "ขอยอดก่อนยกเลิก" });
    return call(T("cancelAgencyBooking"), sCtxNow(), { bookingId: b.id, mode: "EXECUTE", reasonKind: "CUSTOMER", reason: "ลูกค้ายกเลิกผ่านเอเจนซี่", expectedVersion: N(r0.version ?? 0), idempotencyKey: key("cx"), expectedCancellationSatang: qv.ok === true ? N(R(qv.value).cancellationSatang) : 0, ...o });
  };
  const commOf = async (bookingId: string) => (await q<Rec>(`SELECT * FROM "AgentCommission" WHERE "bookingId" = $1`, [bookingId]))[0] ?? {};

  const FX: Record<string, unknown> = {};
  await st("PC-4", "[db] ฟิกซ์เจอร์: ร้าน A (หน่วย A + A2) · B · J (งานรายวัน) · K (แยกร้านของงาน) · สินค้าราชา · บัญชี CREDIT/PAY_NOW/WALLET · หลายหน่วย · ค่าตั้งรายหน่วยต่างกัน · พนักงาน: มีสิทธิ์ใบแจ้งยอด / ไม่มี / จำกัดหน่วย / ไม่มีสิทธิ์ดู", () => ok(!setupErr && ACC.JK && ACC.VAR && USR.r1 && USR.v1, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`));
  await st("PC-5", "[db] ตัวช่วยแทรกแถวสมุด (ฟิกซ์เจอร์ ก): 42 แถว · หัวสมุด 8,612,115 · lastSeq 42 · B1–B3 เขียว · ตัวควบคุม: ใบปลอมยอดไม่ตรง (DRAFT ใน tx ที่ย้อน) ⇒ AGENCY_STATEMENT_DRIFT_SQL จับ S1", async () => {
    ok(!setupErr, setupErr); const ids = await seedK("CNT"); eq([ids.length, (await headOf("CNT")).b, N((await headOf("CNT")).lastSeq)], [42, "8612115", 42], "ฟิกซ์เจอร์ ก"); eq(await invViol([tA]), [], "ค่าคงที่");
    const hit = await pgTx(async (c) => { await insertRow("AgentStatement", { id: rid("stx"), tenantId: tA, agentAccountId: ACC.CNT, code: `ST-QC-${hex(3)}`, periodKey: `qc-${hex(3)}`, periodFrom: "2026-11-01", periodTo: "2026-11-15", status: "DRAFT", salesSatang: 0, passThroughSatang: 0, commissionSatang: 0, commissionVatSatang: 0, whtSatang: 0, cancelledSatang: 0, paidDuringPeriodSatang: 0, totalSatang: 5, openingSatang: 5, receiveUnitId: uA, dueAt: new Date(), updatedAt: new Date() }, c);
      await c.query(`UPDATE "AgentLedgerEntry" SET "statementId" = (SELECT id FROM "AgentStatement" WHERE "agentAccountId" = $1 LIMIT 1) WHERE id = $2`, [ACC.CNT, ids[0]]);
      return (await c.query(AGENCY_STATEMENT_DRIFT_SQL, [[tA]])).rows.length; });
    eq(hit, 1, "ตัวตรวจ S1 ต้องจับใบปลอม");
  });
  await st("PC-6", "[service] ตัวควบคุมของ A1.5 ยังทำงาน: ยืนยันการจองเอเจนซี่ CREDIT จริง (OD) ⇒ 4 แถว Σ 718,150 · recordAgentReceipt 1,000 ⇒ แถว PAYMENT · agentOverdueOfTx เรียกได้ (บัญชีไม่มีใบ ⇒ false)", async () => {
    ok(!setupErr, setupErr); const b = await mkConf("OD"); const rows = await q<Rec>(`SELECT kind, "amountSatang" FROM "AgentLedgerEntry" WHERE "bookingId" = $1 ORDER BY seq`, [b.id]);
    eq(rows.map((r) => [r.kind, N(r.amountSatang)]), [["CHARGE", 700_000], ["CHARGE_PASS_THROUGH", 120_000], ["COMMISSION_NETTED", -105_000], ["WHT_GROSSUP", 3_150]], "ชุด CHARGE");
    const r = await receipt("OD", 1_000); ok(r.ok === true, `recordAgentReceipt: ${fmt(r)}`); eq((await headOf("OD")).b, String(R0 - 1_000), "หัวสมุด"); eq(await overdue("OD", new Date(Date.now() + 400 * DAY)), false, "ไม่มีใบ ⇒ ไม่ค้าง");
  });
  await st("PC-7", "[pure] cancellationOf (A1.5a4 · ของเดิม) ยังให้ §4.4 ง: 50% A23 จริง −368,150 VOID 105,000 · 50% เท็จ −419,075 PENDING 52,500 · 100% −718,150", () => {
    const f = LCORE.mod?.cancellationOf as AnyFn; ok(typeof f === "function", "ไม่มี cancellationOf"); const m = { bookingId: "b1", payableSatang: 820_000, passThroughSatang: 120_000, commissionSatang: 105_000, commissionVatSatang: 0, whtSatang: 3_150, whtGrossUp: true };
    const c = (nonPt: number, claw: boolean) => { const r = R(f({ ...m, refundNonPtSatang: nonPt, refundPassThroughSatang: 120_000, clawbackOnCancel: claw })); return [r.amountSatang, r.commissionStatus, r.clawbackSatang]; };
    eq([c(350_000, true), c(350_000, false), c(700_000, true)], [[-368_150, "VOID", 105_000], [-419_075, "PENDING", 52_500], [-718_150, "VOID", 105_000]], "§4.4 ง");
  });

  await st("PC-8", "[service] ตัวควบคุมของ a1 ยังทำงาน (ชั้น trips): ก (CNT) สร้าง+ออก S:2026-11:1 ⇒ total 8,612,115 · แคช PARTIAL paid 500,000 · S1–S5 เขียว", async () => {
    ok(!setupErr, setupErr); const id = await genIssue("CNT", "S:2026-11:1"); eq([N((await stRow(id)).totalSatang), await cache(id)], [8_612_115, ["PARTIAL", 500_000]], "a1"); eq(await invViol([tA]), [], "ค่าคงที่");
  });

  // ═══════════════ a2: ตัวช่วยของข้อสอบ ═══════════════
  const AGN = (n: string): AnyFn => { const f = AGI.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`${NB}: facade agency ไม่มี ${n}`); return f as AnyFn; };
  /** ประตู "ยังไม่สร้าง" ของบริการ a2 (ข้อที่พึ่งข้อก่อนหน้าแจ้ง NB ก่อน) */
  const needA2 = () => { for (const n of ["generateAgentStatement", "issueAgentStatement", "voidAgentStatement", "listAgentStatements", "agentStatementDetail", "agencyAging"]) AGN(n); };
  const svc = (n: string, input: unknown, o: { user?: string; tenant?: string; now?: Date } = {}) => call(AGN(n), { tenantId: o.tenant ?? tA, actorUserId: o.user && !USR[o.user] ? o.user : USR[o.user ?? "s1"] }, input, { now: o.now ?? NOWD });
  /** ผลพลาดของชั้น agency: {ok:false, code, message (ไทย), reason?} */
  const codeA = (r: Rec, code: string, what: string, reason?: string) => {
    ok(r.ok === false && r.code === code, `${what}: ต้อง ${code} ได้ ${fmt(r)}`); if (reason) eq(r.reason, reason, `${what} reason`);
    ok(typeof r.message === "string" && /[฀-๿]/.test(String(r.message)), `${what}: ข้อความไทย ${fmt(r.message)}`);
  };
  const genA = (k: string, periodKey?: string, o: { user?: string; now?: Date; acc?: string } = {}) => svc("generateAgentStatement", { agentAccountId: o.acc ?? ACC[k], ...(periodKey ? { periodKey } : {}) }, o);
  const verOf = async (id: unknown) => N((await stRow(id)).version);
  const issueA = async (id: unknown, o: { user?: string; now?: Date; version?: number } = {}) => svc("issueAgentStatement", { statementId: String(id), expectedVersion: o.version ?? (await verOf(id)) }, o);
  const voidA = async (id: unknown, reason = "ออกใบผิดงวด", o: { user?: string; now?: Date; version?: number } = {}) => svc("voidAgentStatement", { statementId: String(id), expectedVersion: o.version ?? (await verOf(id)), reason }, o);
  const genIssueA = async (k: string, periodKey: string, now = NOWD) => { const g = await genA(k, periodKey, { now }); ok(g.ok === true && g.created === true, `สร้าง ${k}: ${fmt(g)}`); const i = await issueA(g.statementId, { now }); ok(i.ok === true, `ออก ${k}: ${fmt(i)}`); return String(g.statementId); };
  const listA = (input: Rec, o: { user?: string; now?: Date } = {}) => svc("listAgentStatements", input, o);
  const detailA = (id: unknown, o: { user?: string; now?: Date } = {}) => svc("agentStatementDetail", { statementId: String(id) }, o);
  const agingA = (input: Rec, o: { user?: string; now?: Date } = {}) => svc("agencyAging", input, o);
  const auditIds = async (t = tA) => new Set((await q<Rec>(`SELECT id FROM "AuditLog" WHERE "tenantId" = $1`, [t])).map((r) => String(r.id)));
  const newAudit = async (before: Set<string>, t = tA) => (await q<Rec>(`SELECT * FROM "AuditLog" WHERE "tenantId" = $1`, [t])).filter((r) => !before.has(String(r.id)));
  /** audit ของคำสั่งเดียว: แถวใหม่ 1 แถว · actorType USER · actorId = ผู้ใช้จริง · อ้าง statementId (OB-4) */
  const oneAudit = async (before: Set<string>, stId: string, user = "s1") => { const a = await newAudit(before); eq(a.length, 1, `audit ใหม่ (ได้ ${fmt(a.map((x) => x.action))})`); eq([a[0]!.actorType, a[0]!.actorId], ["USER", USR[user]], "ผู้กระทำ"); ok(JSON.stringify(a[0]).includes(stId), "audit ไม่อ้างใบ"); };
  const rowF = (r: Rec) => [r.code, r.status, N(r.totalSatang), N(r.chargeSatang), N(r.outstandingSatang), N(r.paidSatang), new Date(String(r.dueAt)).toISOString()];
  const stOf = (d: Rec) => R(d.statement ?? d);
  const ymd = (v: unknown): string | null => (v === null || v === undefined ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
  const BK = ["notDue", "d1_30", "d31_60", "d61_90", "d90p"] as const;
  const agRow = (r: Rec) => ({ billed: N(r.billedSatang), b: BK.map((k0) => N(R(r.buckets)[k0])), overdue: N(r.overdueSatang), unbilled: N(r.unbilledSatang), credit: N(r.creditSatang), balance: N(r.balanceSatang), oldest: ymd(r.oldestDueDate), open: N(r.openStatements) });
  const rowsOfAging = (v: Rec) => asArr(v.rows);
  const recon = (r: Rec): string | null => { const x = agRow(r); const sb = x.b.reduce((a, b) => a + b, 0); return sb !== x.billed ? `Σbucket ${sb} ≠ billed ${x.billed}` : x.billed - x.credit + x.unbilled !== x.balance ? `billed − credit + unbilled ≠ balance ${fmt(x)}` : x.overdue !== x.b.slice(1).reduce((a, b) => a + b, 0) ? `overdue ${x.overdue}` : null; };

  /** ORACLE-EDIT o1: แถวยกเลิกของการจองที่มีแถว CHARGE = chargeId (เดิมอ้างโดยไม่ประกาศ · G-3) */
  const cxlOf = async (chargeId: string, amount: number, d: string): Promise<[string, number, string, Rec]> => ["CANCELLATION", amount, d, { bookingId: await bkOf(chargeId), refEntryId: chargeId }];
  // ═══════════════ A บริการฝั่งร้าน: สร้าง/ออก/VOID ═══════════════
  section("A", "agency/agent-money-statement.ts — สร้าง/ออก/VOID (agency.money.statement · seesAll · แปลงรหัส · เหตุ VOID · audit ครั้งเดียว · ไม่เขียนเมื่อปฏิเสธ)");
  await st("A-1", "[service] generateAgentStatement (s1 · SG · ก) S:2026-11:1 ⇒ ok · created true · empty false · code ST-6911-<code>-1 · warnings [] · ใบ DRAFT total 8,612,115 · audit ใหม่ 1 แถว (USER · actorId = s1 · อ้างใบ) — ไม่ซ้ำกับชั้น trips", async () => {
    await seedK("SG"); const a0 = await auditIds(); const r = await genA("SG", "S:2026-11:1"); ok(r.ok === true, `ผล ${fmt(r)}`);
    eq([r.created, r.empty, r.code, wcodes(r)], [true, false, `ST-6911-${CODE.SG}-1`, []], "ผล"); const s = await stRow(r.statementId); eq([s.status, N(s.totalSatang)], ["DRAFT", 8_612_115], "ใบ"); await oneAudit(a0, String(r.statementId)); FX.sg = r.statementId;
  });
  await st("A-2", "[service] issueAgentStatement (s1) ⇒ ok · status PARTIAL · dueAt 2026-11-30T17:00Z · version 1 · replayed false · warnings ∋ DUE_PASSED · audit 1 แถว (s1) · ออกซ้ำรุ่นเดิม ⇒ replayed true · audit 0 แถว", async () => {
    needA2();
    ok(FX.sg, "A-1 ยังไม่ผ่าน"); const v0 = await verOf(FX.sg); const a0 = await auditIds(); const r = await issueA(FX.sg); ok(r.ok === true, `ผล ${fmt(r)}`);
    eq([r.status, new Date(String(r.dueAt)).toISOString(), N(r.version), r.replayed], ["PARTIAL", "2026-11-30T17:00:00.000Z", v0 + 1, false], "ผล"); ok(wcodes(r).includes("DUE_PASSED"), `คำเตือน ${fmt(r.warnings)}`); await oneAudit(a0, String(FX.sg));
    const a1 = await auditIds(); const rp = await issueA(FX.sg, { version: v0 }); ok(rp.ok === true && rp.replayed === true, `ซ้ำ ${fmt(rp)}`); eq((await newAudit(a1)).length, 0, "replay ไม่ลง audit");
  });
  await st("A-3", "[service] voidAgentStatement (s1 · VR ใบออกแล้วไม่มีเงินรับ) ⇒ ok · status VOID · unbound 4 · replayed false · audit 1 แถว (s1) · VOID ซ้ำรุ่นเดิม ⇒ replayed true", async () => {
    await seed("VR", CHARGE_SET4("2026-11-05")); const id = await genIssueA("VR", "S:2026-11:1"); const v0 = await verOf(id); const a0 = await auditIds(); const r = await voidA(id); ok(r.ok === true, `ผล ${fmt(r)}`);
    eq([r.status, N(r.unbound), r.replayed], ["VOID", 4, false], "ผล"); await oneAudit(a0, id); const rp = await voidA(id, "ออกใบผิดงวด", { version: v0 }); ok(rp.ok === true && rp.replayed === true, `ซ้ำ ${fmt(rp)}`);
  });
  await st("A-4", "[service] ไม่มีสิทธิ์ agency.money.statement (s0) ⇒ สร้าง/ออก/VOID FORBIDDEN · ไม่มีการเขียนใด", async () => {
    await seed("TS", [...CHARGE_SET4("2026-11-05"), ...CHARGE_SET4("2026-11-20")]); const d = await genA("TS", "S:2026-11:1"); ok(d.ok === true, `ร่าง ${fmt(d)}`); FX.ts = d.statementId; const s0 = await snapW("TS");
    codeA(await genA("TS", "S:2026-11:2", { user: "s0" }), "FORBIDDEN", "สร้าง"); codeA(await issueA(d.statementId, { user: "s0" }), "FORBIDDEN", "ออก"); codeA(await voidA(d.statementId, "ทดสอบสิทธิ์", { user: "s0" }), "FORBIDDEN", "VOID"); eq(await snapW("TS"), s0, "ไม่เขียน");
  });
  await st("A-5", "[service] seesAll (R11 · OQ127): r1 (เห็นหน่วย A เท่านั้น) · MU ขายหน่วย A+A2 ⇒ สร้าง/ออก/VOID NOT_FOUND เท่ากับ id ไม่มีทุกไบต์ · ไม่เขียน · SU ขายหน่วย A ⇒ r1 สร้างได้", async () => {
    await seed("MU", CHARGE_SET4("2026-11-05")); await seed("SU", CHARGE_SET4("2026-11-05")); const m = await genA("MU", "S:2026-11:1"); ok(m.ok === true, `MU (s1) ${fmt(m)}`); FX.mu = m.statementId; const s0 = await snapW("MU");
    const ga = await genA("MU", "S:2026-11:2", { user: "r1" }), gg = await genA("", "S:2026-11:2", { user: "r1", acc: rid("ghost") }); codeA(ga, "NOT_FOUND", "สร้าง MU"); eq(JSON.stringify(ga), JSON.stringify(gg), "ข้อความเดียว");
    const ia = await issueA(m.statementId, { user: "r1" }), ig = await svc("issueAgentStatement", { statementId: rid("ghost"), expectedVersion: 0 }, { user: "r1" }); codeA(ia, "NOT_FOUND", "ออก MU"); eq(JSON.stringify(ia), JSON.stringify(ig), "ข้อความเดียว (ออก)");
    codeA(await voidA(m.statementId, "ทดสอบ", { user: "r1" }), "NOT_FOUND", "VOID MU"); eq(await snapW("MU"), s0, "ไม่เขียน"); const su = await genA("SU", "S:2026-11:1", { user: "r1" }); ok(su.ok === true && su.created === true, `SU ${fmt(su)}`);
  });
  await st("A-6", "[service] แยกร้าน: บัญชี/ใบของร้าน B ด้วย ctx ร้าน A (s1) ⇒ NOT_FOUND เท่ากับ id ไม่มีทุกไบต์ · ใบร้าน B ไม่เปลี่ยน", async () => {
    await seed("BB", CHARGE_SET4("2026-11-05")); const b = V(await gen("BB", "S:2026-11:1"), "สร้างร้าน B"); FX.bb = b.statementId; const b0 = JSON.stringify(await stRow(b.statementId));
    const x = await genA("", "S:2026-11:2", { acc: ACC.BB }), y = await genA("", "S:2026-11:2", { acc: rid("ghost") }); codeA(x, "NOT_FOUND", "สร้าง"); eq(JSON.stringify(x), JSON.stringify(y), "สร้าง ข้อความเดียว");
    const i1 = await svc("issueAgentStatement", { statementId: String(b.statementId), expectedVersion: 0 }), i2 = await svc("issueAgentStatement", { statementId: rid("ghost"), expectedVersion: 0 }); codeA(i1, "NOT_FOUND", "ออก"); eq(JSON.stringify(i1), JSON.stringify(i2), "ออก ข้อความเดียว");
    codeA(await svc("voidAgentStatement", { statementId: String(b.statementId), expectedVersion: 0, reason: "ทดสอบ" }), "NOT_FOUND", "VOID"); eq(JSON.stringify(await stRow(b.statementId)), b0, "ใบร้าน B ไม่เปลี่ยน");
  });
  await st("A-7", "[service] ผู้กระทำที่ไม่ใช่สมาชิกร้าน (ผู้ใช้เอเจนซี่/ไม่มีตัวตน · เจ้าของร้าน B) ⇒ FORBIDDEN ทุกบริการ · ไม่เขียน", async () => {
    needA2();
    ok(FX.ts, "A-4 ยังไม่ผ่าน"); const s0 = await snapW("TS");
    for (const u of ["agu_qc_a16b", rid("ghostuser"), USR.ob!]) { codeA(await genA("TS", "S:2026-11:2", { user: u }), "FORBIDDEN", `สร้าง ${u.slice(0, 8)}`); codeA(await issueA(FX.ts, { user: u }), "FORBIDDEN", "ออก"); codeA(await listA({}, { user: u }), "FORBIDDEN", "รายการ"); }
    eq(await snapW("TS"), s0, "ไม่เขียน");
  });
  await st("A-8", "[service] แปลงรหัส (สร้าง): ใบล่าสุดเป็นร่าง ⇒ BAD_STATE PREV_DRAFT · PAY_NOW ⇒ BAD_STATE NOT_CREDIT_METHOD · งวดยังไม่ปิด ⇒ VALIDATION PERIOD_OPEN · รหัสงวดผิด ⇒ VALIDATION PERIOD_KEY · ข้อความไทย · ไม่เขียน", async () => {
    needA2();
    ok(FX.ts, "A-4 ยังไม่ผ่าน"); await seed("PN", [...CHARGE_SET4("2026-11-05"), ["PAYMENT", -R0, "2026-11-05"]]); const s0 = await snapW("TS"), p0 = await snapW("PN");
    codeA(await genA("TS", "S:2026-11:2"), "BAD_STATE", "ร่าง", "PREV_DRAFT"); codeA(await genA("PN", "S:2026-11:1"), "BAD_STATE", "PAY_NOW", "NOT_CREDIT_METHOD");
    codeA(await genA("TS", "S:2026-12:1", { now: BKK("2026-12-10") }), "VALIDATION", "งวดเปิด", "PERIOD_OPEN"); codeA(await genA("TS", "S:2026-11:3"), "VALIDATION", "รหัส", "PERIOD_KEY"); eq([await snapW("TS"), await snapW("PN")], [s0, p0], "ไม่เขียน");
  });
  await st("A-9", "[service] แปลงรหัส (ออก/VOID): รุ่นผิด ⇒ STALE · ออกใบ VOID ⇒ BAD_STATE NOT_DRAFT · VOID ใบที่ไม่ใช่ล่าสุด ⇒ BAD_STATE NOT_LATEST · VOID เมื่อมีเงินจริงหลังปิดยอด ⇒ BAD_STATE HAS_PAYMENTS · ไม่เขียน", async () => {
    needA2();
    ok(FX.ts, "A-4 ยังไม่ผ่าน"); const s0 = await snapW("TS"); codeA(await issueA(FX.ts, { version: (await verOf(FX.ts)) + 1 }), "STALE", "รุ่นผิด"); eq(await snapW("TS"), s0, "ไม่เขียน (STALE)");
    ok((await issueA(FX.ts)).ok === true, "ออก TS"); const s2 = await genIssueA("TS", "S:2026-11:2"); const s1 = await snapW("TS"); codeA(await voidA(FX.ts), "BAD_STATE", "ไม่ใช่ล่าสุด", "NOT_LATEST"); eq(await snapW("TS"), s1, "ไม่เขียน (NOT_LATEST)");
    ok((await receipt("TS", 1_000)).ok === true, "รับเงิน"); const s3 = await snapW("TS"); codeA(await voidA(s2), "BAD_STATE", "มีเงินรับ", "HAS_PAYMENTS"); eq(await snapW("TS"), s3, "ไม่เขียน (HAS_PAYMENTS)");
  });
  await st("A-10", "[service] เหตุ VOID (OB-6): ว่าง / 121 ตัว ⇒ VALIDATION · มีเบอร์โทร / อีเมล / เลข 13 หลัก ⇒ VALIDATION reason REASON_PII · ไม่เขียน · ข้อความธรรมดา ⇒ ok", async () => {
    await seed("VR", CHARGE_SET4("2026-11-20")); const d = await genA("VR", "S:2026-11:2"); ok(d.ok === true, `ร่าง ${fmt(d)}`); const s0 = await snapW("VR");
    for (const r0 of ["", "ก".repeat(121)]) codeA(await voidA(d.statementId, r0), "VALIDATION", `ยาว ${r0.length}`);
    for (const r0 of ["โทรหาคุณเอ 081-234-5678", "ส่งให้ a.b@mail.co แล้ว", "บัตร 1234567890123"]) codeA(await voidA(d.statementId, r0), "VALIDATION", r0, "REASON_PII");
    eq(await snapW("VR"), s0, "ไม่เขียน"); const ok1 = await voidA(d.statementId, "ร่างซ้ำกับงวดก่อน"); ok(ok1.ok === true, `ข้อความธรรมดา ${fmt(ok1)}`);
  });
  await st("A-11", "[service] คำเตือน POLICY_VARIES_BY_UNIT: VAR ขายหน่วย A+A2 · รอบใบแจ้งยอดตั้งชั้นหน่วยต่างกัน (A2 = MONTHLY) ⇒ สร้างได้ (ใช้หน่วยอ้างอิง = หน่วยแรกเมื่อเรียง) + คำเตือน · ตัวควบคุม: SG ไม่มีคำเตือน (A-1)", async () => {
    await seed("VAR", CHARGE_SET4("2026-11-05")); const ref = [uA, uA2].sort()[0]; const key0 = ref === uA2 ? "M:2026-11" : "S:2026-11:1";
    const r = await genA("VAR", key0); ok(r.ok === true && r.created === true, `ผล ${fmt(r)}`); ok(wcodes(r).includes("POLICY_VARIES_BY_UNIT"), `คำเตือน ${fmt(r.warnings)}`);
  });

  await st("A-12", "[service] บัญชี PENDING (มีแถว · CREDIT) ⇒ BAD_STATE ACCOUNT_NOT_ACTIVE · ไม่เขียน", async () => {
    await seed("PEN", CHARGE_SET4("2026-11-05")); const s0 = await snapW("PEN"); codeA(await genA("PEN", "S:2026-11:1"), "BAD_STATE", "PENDING", "ACCOUNT_NOT_ACTIVE"); eq(await snapW("PEN"), s0, "ไม่เขียน");
  });
  await st("A-13", "[service] รูปคำขอ (zod strict): ช่องเกิน · id ว่าง · expectedVersion ไม่ใช่จำนวนเต็ม · periodKey ยาวเกิน ⇒ VALIDATION · ไม่เขียน", async () => {
    needA2();
    ok(FX.ts, "A-4 ยังไม่ผ่าน"); AGN("generateAgentStatement"); const s0 = await snapW("TS");
    for (const [n, inp] of [["generateAgentStatement", { agentAccountId: ACC.TS, extra: 1 }], ["generateAgentStatement", { agentAccountId: "" }], ["generateAgentStatement", { agentAccountId: ACC.TS, periodKey: "S".repeat(300) }],
      ["issueAgentStatement", { statementId: String(FX.ts), expectedVersion: 1.5 }], ["voidAgentStatement", { statementId: String(FX.ts), expectedVersion: 0 }]] as const) codeA(await svc(n, inp), "VALIDATION", `${n} ${fmt(inp).slice(0, 40)}`);
    eq(await snapW("TS"), s0, "ไม่เขียน");
  });
  await st("A-14", "[service] ผู้มีสิทธิ์ agency.money.statement อย่างเดียว (v1 · ไม่มี ledger.view) สร้าง/ออกได้ (R11 แยกจากสิทธิ์ดู) · audit actorId = v1", async () => {
    await seed("AU", CHARGE_SET4("2026-11-05")); const a0 = await auditIds(); const g = await genA("AU", "S:2026-11:1", { user: "v1" }); ok(g.ok === true && g.created === true, `สร้าง ${fmt(g)}`); await oneAudit(a0, String(g.statementId), "v1");
    const i = await issueA(g.statementId, { user: "v1" }); ok(i.ok === true, `ออก ${fmt(i)}`);
  });
  // ═══════════════ R ตัวอ่าน: รายการใบ / รายละเอียดใบ ═══════════════
  section("R", "listAgentStatements · agentStatementDetail — ยอดเอกสาร + ยอดเรียกเก็บคงเหลือ (R1‴) + เงินรับจากสมุด · แบ่งหน้า · แยกร้าน · สิทธิ์");
  await st("R-1", "[service] รายการใบ PTD (ก ข · ออกผ่านบริการ · ณ 5 ธ.ค.) ใหม่→เก่า: ใบ 2 [ST-6911-PTD-2 · PARTIAL · total 299,075 · charge 718,150 · คงเหลือ 299,075 · paid 419,075 · ครบ 15 ธ.ค.] · ใบ 1 [PAID · 8,612,115 · charge 8,693,040 · คงเหลือ 0 · paid 8,693,040 · ครบ 30 พ.ย.] · nextCursor null", async () => {
    await seedK("PTD"); const s1 = await genIssueA("PTD", "S:2026-11:1"); await seed("PTD", rowsKh(8_612_115, await cxB2("PTD"))); const s2 = await genIssueA("PTD", "S:2026-11:2"); FX.ptd = { s1, s2 };
    const v = await listA({ agentAccountId: ACC.PTD }); ok(v.ok === true, `ผล ${fmt(v)}`);
    eq([asArr(v.rows).map(rowF), v.nextCursor ?? null], [[["ST-6911-PTD-2", "PARTIAL", 299_075, 718_150, 299_075, 419_075, "2026-12-15T17:00:00.000Z"], ["ST-6911-PTD-1", "PAID", 8_612_115, 8_693_040, 0, 8_693_040, "2026-11-30T17:00:00.000Z"]], null], "รายการ");
  });
  await st("R-2", "[service] รายละเอียดใบ 1 PTD: บรรทัด §4 ก ทุกช่อง · charge 8,693,040 · คงเหลือ 0 · PAID · overdue false · แถวที่ผูก 42 · เงินรับจากสมุด [500,000] (receivedSatang 500,000) · ใบ 2: บรรทัด §4 ข · เงินรับ [8,612,115] · คงเหลือ 299,075", async () => {
    needA2();
    const x = FX.ptd as { s1: string; s2: string } | undefined; ok(x, "R-1 ยังไม่ผ่าน"); const d1 = await detailA(x!.s1), d2 = await detailA(x!.s2); ok(d1.ok === true && d2.ok === true, `ผล ${fmt(d1).slice(0, 120)}`);
    const L = (d: Rec) => { const s = stOf(d); const l = R(s.lines ?? s); return Object.fromEntries(LINE_KEYS.map((k0) => [k0, N(l[k0])])); };
    const exp1 = oLines(ROWS_K.map(([a, b]) => [a, b])), exp2 = oLines(rowsKh(8_612_115).map(([a, b]) => [a, b]), 8_612_115);
    eq([L(d1), L(d2)], [Object.fromEntries(LINE_KEYS.map((k0) => [k0, exp1[k0]])), Object.fromEntries(LINE_KEYS.map((k0) => [k0, exp2[k0]]))], "บรรทัด");
    eq([N(stOf(d1).chargeSatang), N(stOf(d1).outstandingSatang), stOf(d1).status, stOf(d1).overdue, asArr(d1.entries).length, asArr(d1.receipts).map((r) => N(r.amountSatang)), N(stOf(d1).receivedSatang)], [8_693_040, 0, "PAID", false, 42, [500_000], 500_000], "ใบ 1");
    eq([N(stOf(d2).outstandingSatang), asArr(d2.receipts).map((r) => N(r.amountSatang)), asArr(d2.entries).length], [299_075, [8_612_115], 6], "ใบ 2");
  });
  await st("R-3", "[service] ค (PTC): รายการ ใบ 1 PARTIAL คงเหลือ 3,193,040 paid 5,500,000 · ใบ 2 ISSUED คงเหลือ 718,150 · รายละเอียดใบ 1 overdue true (ณ 5 ธ.ค.)", async () => {
    await seedK("PTC"); const s1 = await genIssueA("PTC", "S:2026-11:1"); await seed("PTC", rowsKh(5_000_000, await cxB2("PTC"))); await genIssueA("PTC", "S:2026-11:2");
    const v = await listA({ agentAccountId: ACC.PTC }); ok(v.ok === true, `ผล ${fmt(v)}`); eq(asArr(v.rows).map((r) => [r.status, N(r.outstandingSatang), N(r.paidSatang)]), [["ISSUED", 718_150, 0], ["PARTIAL", 3_193_040, 5_500_000]], "ค");
    const d = await detailA(s1); ok(d.ok === true, fmt(d)); eq(stOf(d).overdue, true, "ค้าง");
  });
  await st("R-4", "[service] สถานะคิดตอนอ่าน ไม่อ่านแคช (RC2): ออกใบ 718,150 · recordAgentReceipt 718,150 (ไม่ refresh) ⇒ รายการ PAID คงเหลือ 0 ทันที · กรอง status PAID ⇒ 1 ใบ · ISSUED ⇒ 0", async () => {
    await seed("RC2", CHARGE_SET4("2026-11-05")); await genIssueA("RC2", "S:2026-11:1"); ok((await receipt("RC2", R0)).ok === true, "รับเงิน");
    const v = await listA({ agentAccountId: ACC.RC2 }); ok(v.ok === true, fmt(v)); eq(asArr(v.rows).map((r) => [r.status, N(r.outstandingSatang)]), [["PAID", 0]], "คิดตอนอ่าน");
    eq([asArr((await listA({ agentAccountId: ACC.RC2, status: "PAID" })).rows).length, asArr((await listA({ agentAccountId: ACC.RC2, status: "ISSUED" })).rows).length], [1, 0], "กรองสถานะ");
  });
  await st("R-5", "[service] แบ่งหน้า (PG รายสัปดาห์ 5 ใบ): limit 2 ⇒ 2 · 2 · 1 (nextCursor null) · ไม่ซ้ำ ครบ 5 · เรียง periodTo ใหม่→เก่า · limit 0 / 201 ⇒ VALIDATION", async () => {
    const weeks = ["2026-10-05", "2026-10-12", "2026-10-19", "2026-10-26", "2026-11-02"]; await seed("PG", weeks.flatMap((w) => CHARGE_SET4(addDays(w, 1)))); for (const w of weeks) await genIssue("PG", `W:${w}`);
    const pages: Rec[][] = []; let cur: unknown = null; for (let i = 0; i < 5; i++) { const v = await listA({ agentAccountId: ACC.PG, limit: 2, ...(cur ? { cursor: cur } : {}) }); ok(v.ok === true, fmt(v)); pages.push(asArr(v.rows)); cur = v.nextCursor ?? null; if (!cur) break; }
    const all = pages.flat(); eq([pages.map((p) => p.length), new Set(all.map((r) => r.code)).size, all.map((r) => ymd(r.periodTo))], [[2, 2, 1], 5, [...weeks].reverse().map((w) => addDays(w, 6))], "หน้า");
    for (const lim of [0, 201]) codeA(await listA({ agentAccountId: ACC.PG, limit: lim }), "VALIDATION", `limit ${lim}`);
  });
  await st("R-6", "[service] สิทธิ์/แยกร้านของตัวอ่าน: ไม่มี agency.ledger.view (v1) ⇒ FORBIDDEN (รายการ/รายละเอียด/อายุ) · ใบ/บัญชีร้าน B ⇒ NOT_FOUND เท่ากับ id ไม่มี · รายการทั้งร้านไม่มีใบร้าน B · r1 ไม่เห็นใบของ MU (รายการ/รายละเอียด NOT_FOUND)", async () => {
    needA2();
    ok(FX.bb && FX.mu && FX.ptd, "A-5/A-6/R-1 ยังไม่ผ่าน"); codeA(await listA({}, { user: "v1" }), "FORBIDDEN", "รายการ"); codeA(await detailA(FX.sg, { user: "v1" }), "FORBIDDEN", "รายละเอียด"); codeA(await agingA({}, { user: "v1" }), "FORBIDDEN", "อายุ");
    const d1 = await detailA(FX.bb), d2 = await detailA(rid("ghost")); codeA(d1, "NOT_FOUND", "ใบร้าน B"); eq(JSON.stringify(d1), JSON.stringify(d2), "ข้อความเดียว");
    const l1 = await listA({ agentAccountId: ACC.BB }), l2 = await listA({ agentAccountId: rid("ghost") }); codeA(l1, "NOT_FOUND", "บัญชีร้าน B"); eq(JSON.stringify(l1), JSON.stringify(l2), "ข้อความเดียว (รายการ)");
    const all: Rec[] = []; let cur: unknown = null; for (let i = 0; i < 20; i++) { const v = await listA({ limit: 200, ...(cur ? { cursor: cur } : {}) }); ok(v.ok === true, fmt(v)); all.push(...asArr(v.rows)); cur = v.nextCursor ?? null; if (!cur) break; }
    ok(!all.some((r) => r.id === FX.bb || r.agentAccountId === ACC.BB), "หลุดใบร้าน B"); ok(all.some((r) => r.id === (FX.ptd as Rec).s1), "ไม่มีใบ PTD");
    const rl: Rec[] = asArr((await listA({ limit: 200 }, { user: "r1" })).rows); ok(!rl.some((r) => r.agentAccountId === ACC.MU), "r1 เห็นใบ MU"); codeA(await detailA(FX.mu, { user: "r1" }), "NOT_FOUND", "r1 รายละเอียด MU");
  });

  await st("R-7", "[service] รายละเอียดใบร่าง (A2D · ร่าง 718,150): status DRAFT · คงเหลือ 0 · บรรทัดครบ (total 718,150) · แถวที่ผูก 4 · ใบ VOID: status VOID คงเหลือ 0 · กรอง status VOID ⇒ ได้ใบนั้น", async () => {
    await seed("A2D", CHARGE_SET4("2026-11-05")); const g = await genA("A2D", "S:2026-11:1"); ok(g.ok === true, fmt(g)); const d = await detailA(g.statementId); ok(d.ok === true, fmt(d));
    eq([stOf(d).status, N(stOf(d).outstandingSatang), N(R(stOf(d).lines ?? stOf(d)).totalSatang), asArr(d.entries).length], ["DRAFT", 0, R0, 4], "ร่าง"); FX.a2d = g.statementId;
    const vr = await listA({ agentAccountId: ACC.VR, status: "VOID" }); ok(vr.ok === true, fmt(vr)); ok(asArr(vr.rows).length >= 1 && asArr(vr.rows).every((r) => r.status === "VOID" && N(r.outstandingSatang) === 0), `VOID ${fmt(vr.rows)}`);
  });
  await st("R-8", "[service] รูปคำขอตัวอ่าน: ช่องเกิน / status นอกชุด / cursor ปลอม ⇒ VALIDATION (หรือหน้าแรกว่าง ไม่ throw) · limit ค่าเริ่ม ≤ 50", async () => {
    AGN("listAgentStatements"); codeA(await listA({ bogus: 1 }), "VALIDATION", "ช่องเกิน"); codeA(await listA({ status: "LOST" }), "VALIDATION", "status"); codeA(await detailA(""), "VALIDATION", "id ว่าง");
    const c = await listA({ cursor: "zz-not-a-cursor" }); ok(c.ok === true || c.code === "VALIDATION", `cursor ปลอม ${fmt(c)}`); const d = await listA({}); ok(d.ok === true && asArr(d.rows).length <= 50, `ค่าเริ่ม ${asArr(d.rows).length}`);
  });
  // ═══════════════ G ลูกหนี้ตามอายุ ═══════════════
  section("G", "agencyAging — snapshot เดียว · อายุตามวันไทย · Σ ช่วง = ยอดเรียกเก็บ · กระทบยอดสมุด · เฉพาะเครดิต · seesAll · แบ่งหน้า");
  await st("G-1", "[service] ค (PTC) ณ 5 ธ.ค.: billed 3,911,190 · ยังไม่ครบ 718,150 · 1–30 วัน 3,193,040 · ค้างเกิน 3,193,040 · unbilled 0 · credit 0 · balance 3,911,190 · ครบเก่าสุด 2026-11-30 · ใบค้าง 2 · PTD: billed 299,075 ยังไม่ครบ 299,075 · ใบค้าง 1 · ครบเก่าสุด 2026-12-15", async () => {
    needA2();
    ok(FX.ptd, "R-1/R-3 ยังไม่ผ่าน"); const v = await agingA({ agentAccountIds: [ACC.PTC, ACC.PTD] }); ok(v.ok === true, fmt(v)); const by = new Map(rowsOfAging(v).map((r) => [r.agentAccountId, r]));
    eq(agRow(R(by.get(ACC.PTC))), { billed: 3_911_190, b: [718_150, 3_193_040, 0, 0, 0], overdue: 3_193_040, unbilled: 0, credit: 0, balance: 3_911_190, oldest: "2026-11-30", open: 2 }, "PTC");
    eq(agRow(R(by.get(ACC.PTD))), { billed: 299_075, b: [299_075, 0, 0, 0, 0], overdue: 0, unbilled: 0, credit: 0, balance: 299_075, oldest: "2026-12-15", open: 1 }, "PTD");
  });
  await st("G-2", "[service] ขอบวันตามเวลาไทย (PTC): asOf 30 ธ.ค. 23:59:59.999 ไทย ⇒ ใบ 1 (30 วัน) + ใบ 2 (15 วัน) อยู่ 1–30 = 3,911,190 · asOf 31 ธ.ค. 00:00 ไทย ⇒ ใบ 1 31–60 = 3,193,040 · ใบ 2 1–30 = 718,150", async () => {
    const at = (t: string) => agingA({ agentAccountIds: [ACC.PTC], asOf: t }); const a = await at("2026-12-30T16:59:59.999Z"), b = await at("2026-12-30T17:00:00.000Z"); ok(a.ok === true && b.ok === true, fmt(a));
    eq([agRow(rowsOfAging(a)[0]!).b, agRow(rowsOfAging(b)[0]!).b], [[0, 3_911_190, 0, 0, 0], [0, 718_150, 3_193_040, 0, 0]], "ขอบ");
  });
  await st("G-3", "[service] กระทบยอด: AG1 (ใบ ก ออกแล้ว + ชุดใหม่ยังไม่ออกใบ) billed 8,612,115 · unbilled 718,150 · balance 9,330,265 · FPX (จ่ายครบแล้วยกเลิกเต็ม) billed 0 · credit 718,150 · balance −718,150 · ทุกแถว Σ ช่วง = billed · billed − credit + unbilled = balance = หัวสมุด · totals = Σ แถว", async () => {
    await seedK("AG1"); await genIssueA("AG1", "S:2026-11:1"); await seed("AG1", CHARGE_SET4("2026-12-01"));
    const f = await seed("FPX", CHARGE_SET4("2026-11-05")); await genIssueA("FPX", "S:2026-11:1"); await seed("FPX", [["PAYMENT", -R0, "2026-11-18"], await cxlOf(f[0]!, -R0, "2026-11-20")]);
    const v = await agingA({ agentAccountIds: [ACC.AG1, ACC.FPX] }); ok(v.ok === true, fmt(v)); const rows = rowsOfAging(v); const by = new Map(rows.map((r) => [r.agentAccountId, agRow(r)]));
    eq([by.get(ACC.AG1)?.billed, by.get(ACC.AG1)?.unbilled, by.get(ACC.AG1)?.balance, by.get(ACC.FPX)?.billed, by.get(ACC.FPX)?.credit, by.get(ACC.FPX)?.balance], [8_612_115, R0, 9_330_265, 0, R0, -R0], "ตัวเลข");
    eq(rows.map(recon).filter(Boolean), [], "กระทบยอด"); for (const r of rows) eq(N(r.balanceSatang), N((await q<Rec>(`SELECT "balanceSatang"::text AS b FROM "AgentBalance" WHERE "agentAccountId" = $1`, [r.agentAccountId]))[0]?.b), "balance = หัวสมุด");
    const T0 = R(v.totals); eq([N(T0.billedSatang), N(T0.unbilledSatang), N(T0.creditSatang), BK.map((k0) => N(R(T0.buckets)[k0]))], [rows.reduce((a, r) => a + N(r.billedSatang), 0), rows.reduce((a, r) => a + N(r.unbilledSatang), 0), rows.reduce((a, r) => a + N(r.creditSatang), 0), BK.map((k0) => rows.reduce((a, r) => a + N(R(r.buckets)[k0]), 0))], "totals");
  });
  await st("G-4", "[service] เฉพาะเอเจนซี่เครดิต: ขอ [PN (PAY_NOW) · WL (WALLET) · PTD] ⇒ มีแถว PTD เท่านั้น", async () => {
    await seed("WL", [["WALLET_TOPUP", -1_000_000, "2026-11-03"], ...CHARGE_SET4("2026-11-05")]); const v = await agingA({ agentAccountIds: [ACC.PN, ACC.WL, ACC.PTD] }); ok(v.ok === true, fmt(v)); eq(rowsOfAging(v).map((r) => r.agentAccountId), [ACC.PTD], "แถว");
  });
  await st("G-5", "[service] seesAll: r1 ขอ [MU · SU] ⇒ เฉพาะ SU · s1 ⇒ ทั้งสอง · บัญชีร้าน B ใน agentAccountIds ⇒ ไม่มีแถว (ไม่ error) · ไม่ส่งตัวกรอง ⇒ ไม่มีบัญชีร้าน B", async () => {
    const r = await agingA({ agentAccountIds: [ACC.MU, ACC.SU] }, { user: "r1" }), s = await agingA({ agentAccountIds: [ACC.MU, ACC.SU] }); ok(r.ok === true && s.ok === true, fmt(r));
    eq([rowsOfAging(r).map((x) => x.agentAccountId), rowsOfAging(s).map((x) => x.agentAccountId).sort()], [[ACC.SU], [ACC.MU, ACC.SU].sort()], "seesAll");
    const b = await agingA({ agentAccountIds: [ACC.BB] }); ok(b.ok === true, fmt(b)); eq(rowsOfAging(b).length, 0, "ร้าน B");
    const all: Rec[] = []; let cur: unknown = null; for (let i = 0; i < 20; i++) { const v = await agingA({ limit: 200, ...(cur ? { cursor: cur } : {}) }); ok(v.ok === true, fmt(v)); all.push(...rowsOfAging(v)); cur = v.nextCursor ?? null; if (!cur) break; } ok(!all.some((x) => x.agentAccountId === ACC.BB), "หลุดร้าน B");
  });
  await st("G-6", "[service] แบ่งหน้า: [PTD · PTC] limit 1 ⇒ 2 หน้า · ครบสองบัญชีไม่ซ้ำ · totals = ยอดรวมทั้งชุดตามตัวกรอง (มติรอบ 6): totals หน้า 1 = totals หน้า 2 = Σ ทุกแถวของทั้งสองหน้า · limit 0 / 201 ⇒ VALIDATION", async () => {
    const p1 = await agingA({ agentAccountIds: [ACC.PTD, ACC.PTC], limit: 1 }); ok(p1.ok === true && p1.nextCursor, fmt(p1)); const p2 = await agingA({ agentAccountIds: [ACC.PTD, ACC.PTC], limit: 1, cursor: p1.nextCursor }); ok(p2.ok === true, fmt(p2));
    // ORACLE-EDIT A1.6a2 มติรอบ 6: totals = ทั้งชุดตามตัวกรอง (ไม่ใช่เฉพาะหน้า)
    const all = [...rowsOfAging(p1), ...rowsOfAging(p2)]; const tot = (v: Rec) => { const t = R(v.totals); return [N(t.billedSatang), N(t.overdueSatang), N(t.unbilledSatang), N(t.creditSatang), BK.map((k0) => N(R(t.buckets)[k0]))]; };
    const sum = [all.reduce((a, r) => a + N(r.billedSatang), 0), all.reduce((a, r) => a + N(r.overdueSatang), 0), all.reduce((a, r) => a + N(r.unbilledSatang), 0), all.reduce((a, r) => a + N(r.creditSatang), 0), BK.map((k0) => all.reduce((a, r) => a + N(R(r.buckets)[k0]), 0))];
    eq([all.map((r) => r.agentAccountId).sort(), p2.nextCursor ?? null, tot(p1), tot(p2)], [[ACC.PTD, ACC.PTC].sort(), null, sum, sum], "หน้า/totals ทั้งชุด");
    for (const lim of [0, 201]) codeA(await agingA({ limit: lim }), "VALIDATION", `limit ${lim}`);
  });

  await st("G-7", "[service] asOf ไม่ส่ง = opts.now (5 ธ.ค.) ⇒ ผลเท่ากับส่ง asOf 5 ธ.ค. 10:00 ไทย · ใบร่างอย่างเดียว (A2D) ⇒ billed 0 · unbilled 718,150 (แถวผูกร่าง = เปิด) · ใบค้าง 0", async () => {
    needA2();
    ok(FX.a2d, "R-7 ยังไม่ผ่าน"); const a = await agingA({ agentAccountIds: [ACC.PTC] }), b = await agingA({ agentAccountIds: [ACC.PTC], asOf: NOWD.toISOString() }); ok(a.ok === true, fmt(a)); eq(JSON.stringify(rowsOfAging(a)), JSON.stringify(rowsOfAging(b)), "asOf ค่าเริ่ม");
    const d = await agingA({ agentAccountIds: [ACC.A2D] }); ok(d.ok === true, fmt(d)); const x = agRow(rowsOfAging(d)[0] ?? {}); eq([x.billed, x.unbilled, x.balance, x.open], [0, R0, R0, 0], "ร่าง");
  });
  await st("G-8", "[service] หลังรับเงินครบ (RC2 · ไม่ refresh) ⇒ อายุคิดตอนอ่าน: billed 0 · ทุกช่อง 0 · ใบค้าง 0 · balance 0", async () => {
    const v = await agingA({ agentAccountIds: [ACC.RC2] }); ok(v.ok === true, fmt(v)); const x = agRow(rowsOfAging(v)[0] ?? {}); eq([x.billed, x.b, x.open, x.balance], [0, [0, 0, 0, 0, 0], 0, 0], "RC2");
  });
  await st("G-9", "[service] ผู้ใช้เห็นบางสาขา (r1 · เห็น A) · ตัวกรอง [MU (A+A2) · SU (A)] ⇒ แถวเฉพาะ SU และ totals ไม่รวม MU (totals.billed/unbilled = ของ SU) · s1 ⇒ totals = MU + SU", async () => {
    needA2(); const r = await agingA({ agentAccountIds: [ACC.MU, ACC.SU] }, { user: "r1" }), s0 = await agingA({ agentAccountIds: [ACC.MU, ACC.SU] }); ok(r.ok === true && s0.ok === true, fmt(r));
    const su = rowsOfAging(r)[0] ?? {}; const tot = (v: Rec) => [N(R(v.totals).billedSatang), N(R(v.totals).unbilledSatang), N(R(v.totals).creditSatang)];
    eq(tot(r), [N(su.billedSatang), N(su.unbilledSatang), N(su.creditSatang)], "r1 totals = SU"); const all = rowsOfAging(s0);
    eq(tot(s0), [all.reduce((a, x) => a + N(x.billedSatang), 0), all.reduce((a, x) => a + N(x.unbilledSatang), 0), all.reduce((a, x) => a + N(x.creditSatang), 0)], "s1 totals = MU + SU"); ok(tot(s0)[1]! > tot(r)[1]!, `MU ต้องทำให้ totals ของ s1 มากกว่า ${fmt([tot(s0), tot(r)])}`);
  });

  // ═══════════════ J งานรายวัน agency.statements ═══════════════
  section("J", "runAgentStatements (trips/jobs.ts · งาน agency.statements) — ร่างใบงวดที่ปิด · ไม่ออกเอง · ข้าม PREV_DRAFT/ไม่ใช่เครดิต/ว่าง · refresh · ต่อเอเจนซี่หนึ่ง tx · ล้มหนึ่งรายไม่ล้มทั้งงาน · แยกร้าน");
  const job = (tids: string[], now = NOWD) => withTimer(call(T("runAgentStatements"), now, { tenantIds: tids }), 60_000, "งานรายวัน (มติรอบ 6: เพดานรอล็อก ≈ 5 วิ/เอเจนซี่)");
  const nonVoid = async (k: string) => (await stsOf(k)).filter((s) => s.status !== "VOID").map((s) => [s.periodKey, s.status, s.issuedAt === null]);
  const opsN = async (t: string) => N((await q<Rec>(`SELECT count(*)::int AS n FROM "OpsEvent" WHERE "tenantId" = $1`, [t]))[0]?.n ?? 0);
  await st("J-1", "[code] trips/jobs.ts ส่งออก runAgentStatements · facade trips ส่งออก · platform/minute-jobs.ts ลงทะเบียน 'agency.statements' (vpsOnly · everyMinutes 60 · รายชั่วโมง — มติหลังรอบ 7) เรียก runAgentStatements", () => {
    const j = stripComments(read(TM + "jobs.ts")), m = stripComments(read("src/lib/platform/minute-jobs.ts")); ok(/export\s+async\s+function\s+runAgentStatements/.test(j), `${NB}: jobs.ts ไม่มี runAgentStatements`); T("runAgentStatements");
    ok(/["']agency\.statements["']/.test(m) && /runAgentStatements/.test(m), "minute-jobs ไม่ลงทะเบียน"); const blk = m.slice(m.indexOf("agency.statements"), m.indexOf("agency.statements") + 400); ok(/vpsOnly:\s*true/.test(blk) && /everyMinutes:\s*60\b/.test(blk), `ไม่ vpsOnly/รายชั่วโมง: ${blk.slice(0, 160)}`);
  });
  await st("J-2", "[service] งาน ณ 5 ธ.ค. (ร้าน J · JF ถูกล็อกหัวสมุดโดยข้อสอบ): J1 ⇒ ร่าง S:2026-11:2 (DRAFT ไม่ออกเอง) · J2 (ร่าง :1 ค้าง) ⇒ ข้าม PREV_DRAFT · J3 (PAY_NOW) / J4 (ไม่มีแถว) ⇒ ไม่มีใบ · JR ⇒ ร่าง :2 + refresh แคชใบ 1 เป็น PAID · JF ⇒ ล้ม (ไม่มีใบ) แต่งานจบ · ผลมีตัวนับ generated/skipped/failed · OpsEvent ของร้าน J เพิ่ม", async () => {
    T("runAgentStatements"); await seed("J1", CHARGE_SET4("2026-11-20")); await seed("J2", CHARGE_SET4("2026-11-05")); V(await gen("J2", "S:2026-11:1"), "ร่าง J2"); await seed("J2", CHARGE_SET4("2026-11-20")); await seed("J3", CHARGE_SET4("2026-11-20"));
    await seed("JR", CHARGE_SET4("2026-11-05")); const jr1 = await genIssue("JR", "S:2026-11:1"); await seed("JR", [["PAYMENT", -R0, "2026-11-20"]]); eq(await cache(jr1), ["ISSUED", 0], "JR แคชก่อนงาน");
    await seed("JF", CHARGE_SET4("2026-11-20")); await seed("JC", CHARGE_SET4("2026-11-05")); V(await gen("JC", "S:2026-11:1"), "ร่าง JC"); await seed("JC", CHARGE_SET4("2026-11-20")); await seed("JK", CHARGE_SET4("2026-11-20"));
    const o0 = await opsN(tJ); const lk = await pool.connect(); let r: Rec = {};
    let tJob = 0; try { await lk.query("BEGIN"); await lk.query(`SELECT 1 FROM "AgentBalance" WHERE "agentAccountId" = $1 FOR UPDATE`, [ACC.JF]); const t0 = performance.now(); r = await job([tJ]); tJob = performance.now() - t0; } finally { await lk.query("ROLLBACK").catch(() => undefined); lk.release(); }
    INFO.push(`J-2: เวลางาน (JF ถูกล็อก) ${Math.round(tJob)} ms`); ok(tJob < 20_000, `งานรอล็อกนานเกิน (มติรอบ 6 ≈ 5 วิ/เอเจนซี่): ${Math.round(tJob)} ms`);
    INFO.push(`J-2: ผลงาน ${fmt(r).slice(0, 240)}`); ok(r.ok !== "THROW", `งาน throw: ${fmt(r)}`);
    eq([await nonVoid("J1"), await nonVoid("J2"), await nonVoid("J3"), await nonVoid("J4"), await nonVoid("JF"), await cache(jr1), (await nonVoid("JR")).length],
      [[["S:2026-11:2", "DRAFT", true]], [["S:2026-11:1", "DRAFT", true]], [], [], [], ["PAID", R0], 2], "ผลต่อเอเจนซี่");
    ok(N(r.generated) >= 2 && N(r.failed) >= 1 && N(R(r.skipped).prevDraft) >= 2 && N(R(r.skipped).notCredit) >= 1 && N(R(r.skipped).empty) >= 1, `ตัวนับ ${fmt(r)}`); ok((await opsN(tJ)) > o0, "ไม่มี OpsEvent ของรายที่ล้ม");
  });
  await st("J-3", "[service] รันซ้ำ ณ เวลาเดิม (ไม่ล็อกแล้ว) ⇒ JF ได้ร่าง :2 · บัญชีอื่นไม่มีใบเพิ่ม (รันซ้ำไม่สร้างซ้ำ) · รันอีกครั้ง ⇒ generated 0", async () => {
    T("runAgentStatements"); const before = await Promise.all(["J1", "J2", "J3", "J4", "JR", "JC"].map(nonVoid)); const r = await job([tJ]); ok(r.ok !== "THROW", fmt(r));
    eq([await nonVoid("JF"), await Promise.all(["J1", "J2", "J3", "J4", "JR", "JC"].map(nonVoid))], [[["S:2026-11:2", "DRAFT", true]], before], "ครั้งที่ 2"); const r3 = await job([tJ]); eq(N(r3.generated), 0, "ครั้งที่ 3");
  });
  await st("J-4", "[service] แยกร้าน: งานร้าน J ไม่แตะ JK (ร้าน K) · งาน [K] ⇒ JK ร่าง :2 (tenantId = K) · บัญชีร้าน J ไม่เปลี่ยน", async () => {
    T("runAgentStatements"); eq(await nonVoid("JK"), [], "ก่อน"); const jb = await Promise.all(J_KEYS.map(nonVoid)); const r = await job([tK]); ok(r.ok !== "THROW", fmt(r));
    const s = await stsOf("JK"); eq([s.map((x) => [x.periodKey, x.status, x.tenantId]), await Promise.all(J_KEYS.map(nonVoid))], [[["S:2026-11:2", "DRAFT", tK]], jb], "แยกร้าน");
  });
  await st("J-5", "[service] งาน ∥ ออกใบมือ (JC · ร่าง :1 ค้าง): พร้อมกัน ⇒ ไม่มี 40P01/throw · :1 ISSUED · ถ้ามี :2 ต้องเป็น DRAFT และ :1 ออกแล้ว · ใบไม่ VOID ต่องวด ≤ 1 · ค่าคงที่ · งานรอบถัดไป ⇒ มี :2 แน่นอน", async () => {
    T("runAgentStatements"); const d = (await stsOf("JC")).find((x) => x.periodKey === "S:2026-11:1" && x.status === "DRAFT"); ok(d, "ไม่มีร่าง JC");
    const rs = await withTimer(Promise.all([job([tJ]), issue(d!.id)]), 90_000, "J-5"); ok(!rs.some((r) => isDeadlock(r) || r.ok === "THROW"), `40P01/throw ${fmt(rs)}`); ok(rs[1]!.ok === true, `ออกใบ ${fmt(rs[1])}`);
    const s = await nonVoid("JC"); INFO.push(`J-5: หลังพร้อมกัน ${fmt(s)}`); eq(new Set(s.map((x) => x[0])).size, s.length, "ต่องวด ≤ 1"); eq(s.find((x) => x[0] === "S:2026-11:1")?.[1], "ISSUED", ":1");
    eq(await invViol([tJ]), [], "ค่าคงที่"); await job([tJ]); eq((await nonVoid("JC")).map((x) => x[0]).sort(), ["S:2026-11:1", "S:2026-11:2"], "รอบถัดไป");
  });

  await st("J-6", "[service] สร้างวันปิดงวด ไม่สร้างก่อน (JK · ออกร่าง :2 ก่อน · แถว 10 ธ.ค.): งาน ณ 15 ธ.ค. 23:59:59 ไทย ⇒ ไม่มีใบใหม่ · ณ 16 ธ.ค. 00:00:00 ไทย ⇒ ร่าง S:2026-12:1", async () => {
    T("runAgentStatements"); const dk = (await stsOf("JK")).find((x) => x.status === "DRAFT"); if (dk) V(await issue(dk.id), "ออกร่าง :2 ของ JK (กัน PREV_DRAFT)"); await seed("JK", CHARGE_SET4("2026-12-10")); const n0 = (await nonVoid("JK")).length;
    await job([tK], new Date("2026-12-15T16:59:59.000Z")); eq((await nonVoid("JK")).length, n0, "ก่อนปิดงวด"); await job([tK], new Date("2026-12-15T17:00:00.000Z")); ok((await nonVoid("JK")).some((x) => x[0] === "S:2026-12:1" && x[1] === "DRAFT"), `วันปิดงวด ${fmt(await nonVoid("JK"))}`);
  });
  await st("J-7", "[service] บัญชี PENDING (JP · มีแถว) ⇒ งานข้าม (ไม่มีใบ · ไม่นับล้ม) · failed 0", async () => {
    T("runAgentStatements"); await seed("JP", CHARGE_SET4("2026-11-20")); const r = await job([tK]); ok(r.ok !== "THROW", fmt(r)); eq([await nonVoid("JP"), N(r.failed)], [[], 0], "PENDING");
  });
  // ORACLE-EDIT A1.6a2 o1 (รอบตรวจซ้ำ): งานรายวันสองตัวพร้อมกัน · 100 เอเจนซี่
  await st("J-8", "[service] งานรายวันสองตัวพร้อมกัน (ร้าน K · JD1–JD3 มีแถว 20 พ.ย.) ⇒ ไม่มี 40P01/throw · แต่ละรายมีร่าง S:2026-11:2 ใบเดียว · ใบไม่ VOID ต่องวด ≤ 1 · ค่าคงที่", async () => {
    T("runAgentStatements"); for (const k of ["JD1", "JD2", "JD3"]) await seed(k, CHARGE_SET4("2026-11-20"));
    const rs = await withTimer(Promise.all([job([tK]), job([tK])]), 90_000, "J-8"); ok(!rs.some((r) => isDeadlock(r) || r.ok === "THROW"), `40P01/throw ${fmt(rs)}`); INFO.push(`J-8: ${rs.map((r) => fmt(r).slice(0, 100)).join(" ∥ ")}`);
    eq(await Promise.all(["JD1", "JD2", "JD3"].map(nonVoid)), [0, 1, 2].map(() => [["S:2026-11:2", "DRAFT", true]]), "ใบเดียวต่อราย"); eq(await invViol([tK]), [], "ค่าคงที่");
  });
  await st("J-9", "[service] งานรายวันกับเอเจนซี่ 100 ราย (ร้าน H · เครดิตชั้น AGENT · แถวรายละ 1 ชุด 20 พ.ย.) ⇒ ร่าง :2 ครบ 100 ราย · failed 0 · เวลารวม = ข้อมูล", async () => {
    T("runAgentStatements"); for (let i = 0; i < 100; i++) await seed(`H${i}`, CHARGE_SET4("2026-11-20")); const t0 = performance.now(); const r = await withTimer(call(T("runAgentStatements"), NOWD, { tenantIds: [tH] }), 600_000, "J-9"); const ms = performance.now() - t0;
    INFO.push(`J-9: งาน 100 เอเจนซี่ ${Math.round(ms)} ms · ผล ${fmt(r).slice(0, 160)}`); ok(r.ok !== "THROW", fmt(r));
    const n = N((await q<Rec>(`SELECT count(*)::int AS n FROM "AgentStatement" WHERE "tenantId" = $1 AND "periodKey" = 'S:2026-11:2' AND status = 'DRAFT'`, [tH]))[0]?.n); eq([n, N(r.failed)], [100, 0], "100 ราย");
  });

  // ═══════════════ F fitness ═══════════════
  section("F", "fitness: ฟังก์ชันใบแจ้งยอดของ trips เรียกได้จาก agency/agent-money-statement.ts และ trips/jobs.ts เท่านั้น + F18_NAMES");
  await st("F-1", "[code] fitness มีกฎผู้เรียกฟังก์ชันใบแจ้งยอด (อ้าง agent-money-statement) และ F18_NAMES มี generateStatement issueStatement voidStatement refreshStatementStatusesInTx · กัดจริง: สำเนาที่ commit ⇒ เขียว · + ไฟล์ทดลอง agency/agent-money-qcprobe.ts (ผ่าน F18 เดิม) อ้าง generateStatement ⇒ exit ≠ 0 · ❌ ชี้ไฟล์ทดลอง", () => {
    const fit = read("scripts/fitness.mts"); ok(/agent-money-statement/.test(fit), `${NB}: fitness ยังไม่มีกฎผู้เรียกใบแจ้งยอด`);
    const names = fit.slice(fit.indexOf("const F18_NAMES"), fit.indexOf("\n", fit.indexOf("const F18_NAMES"))); for (const n of ["generateStatement", "issueStatement", "voidStatement", "refreshStatementStatusesInTx"]) ok(names.includes(n), `F18_NAMES ไม่มี ${n}`);
    const dir = `/tmp/a16b-fit-${STAMP}`; const probe = "src/lib/modules/agency/agent-money-qcprobe.ts";
    const sh = (cmd: string) => { try { return { code: 0, out: execFileSync("bash", ["-c", cmd], { cwd: dir, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 900_000, stdio: ["ignore", "pipe", "pipe"] }) }; } catch (e) { const x = e as { status?: number; stdout?: string }; return { code: x.status ?? 1, out: String(x.stdout ?? "") }; } };
    try {
      execFileSync("bash", ["-c", `mkdir -p ${dir} && git -C ${ROOT} archive HEAD | tar -x -C ${dir} && ln -s ${ROOT}/node_modules ${dir}/node_modules`], { stdio: "ignore" });
      const ctl = sh("node_modules/.bin/tsx scripts/fitness.mts"); ok(ctl.code === 0, `ตัวควบคุม: สำเนาไม่มีไฟล์ทดลองไม่เขียว exit ${ctl.code} ${ctl.out.split("\n").filter((l) => /❌/.test(l)).join(" | ").slice(0, 200)}`);
      execFileSync("bash", ["-c", `cat > ${dir}/${probe} <<'X'\nimport { generateStatement } from "@/lib/modules/trips";\nexport const qcA16bProbe = [generateStatement];\nX`], { stdio: "ignore" });
      const bad = sh("node_modules/.bin/tsx scripts/fitness.mts"); const red = bad.out.split("\n").filter((l) => /❌/.test(l)); INFO.push(`F-1: ไม่มีไฟล์ทดลอง ⇒ exit ${ctl.code} · มีไฟล์ทดลอง ⇒ exit ${bad.code} · ${red.map((l) => l.trim().slice(0, 80)).join(" | ")}`);
      ok(bad.code !== 0 && bad.out.includes("agent-money-qcprobe"), `กฎไม่กัด: exit ${bad.code} ${red.join(" | ").slice(0, 300)}`);
    } finally { execFileSync("bash", ["-c", `rm -rf -- ${dir}`], { stdio: "ignore" }); }
  });

  // ═══════════════ Q ข้อตรวจเพิ่มตามมติรอบ 7 (Q-1…Q-8 ของผู้ตรวจโค้ด) + งานรายชั่วโมง (ORACLE-EDIT A1.6a2 o1) ═══════════════
  section("Q", "มติรอบ 7: งบเวลาหลายรอบ · lock_timeout ไม่รั่ว · audit SYSTEM · cursor ที่มองไม่เห็น · PII เลี่ยง · F18.4 สองกรณี · กรองสถานะบนใบหลายพัน · ร่าง VOID แล้วสร้างใหม่ · รันซ้ำไม่เขียน");
  await st("Q-1", "[service] งบเวลาสั้นหลายรอบ (ร้าน Q · 60 เอเจนซี่มีแถว 20 พ.ย.): รันรายชั่วโมงติดกันด้วย deadline ≈ 1.5 วิ (now +1 ชม. ทุกรอบ) ⇒ ภายใน 12 รอบทุกรายได้ร่าง S:2026-11:2 (บัญชี id ท้ายสุดไม่อดตาย) · รอบที่ถูกตัด (more) ⇒ OpsEvent WARN ไม่ครบรอบ ของวันนั้น = 1 แถว (dedupe รายวัน · ผู้สร้างผูกคีย์ทั้งงาน ไม่ผูกร้าน)", async () => {
    T("runAgentStatements"); const ks = Array.from({ length: 60 }, (_, i) => `Q${i}`); for (const k of ks) await seed(k, CHARGE_SET4("2026-11-20"));
    const runs: Rec[] = []; let done = 0; const cutKey = `%"agency.statements:cut@${NOWD.toISOString().slice(0, 10)}"%`;
    for (let h = 0; h < 12; h++) { const r = await withTimer(call(T("runAgentStatements"), new Date(NOWD.getTime() + h * HOUR), { tenantIds: [tQ], deadline: Date.now() + 1_500 }), 60_000, `Q-1 รอบ ${h}`); runs.push(r);
      done = N((await q<Rec>(`SELECT count(DISTINCT "agentAccountId")::int AS n FROM "AgentStatement" WHERE "tenantId" = $1 AND "periodKey" = 'S:2026-11:2' AND status <> 'VOID'`, [tQ]))[0]?.n); if (done >= 60) break; }
    const lastId = ks.map((k) => ACC[k]!).sort().at(-1)!; const cut = runs.filter((r) => r.more === true).length; const w1 = N((await q<Rec>(`SELECT count(*)::int AS n FROM "OpsEvent" WHERE level = 'WARN' AND source = 'trips.jobs' AND detail LIKE $1`, [cutKey]))[0]?.n);
    INFO.push(`Q-1: ${runs.length} รอบ · ถูกตัด ${cut} รอบ · ครอบ ${done}/60 · WARN "ไม่ครบรอบ" ของวัน ${w1} · ผล ${runs.map((r) => `${N(r.generated)}${r.more ? "+" : ""}`).join(" ")}`);
    eq([done, (await nonVoid(Object.keys(ACC).find((k) => ACC[k] === lastId)!)).length], [60, 1], "ครอบทุกราย"); if (cut > 0) eq(w1, 1, "WARN ไม่ครบรอบ dedupe 1/วัน"); else INFO.push("Q-1: ไม่มีรอบถูกตัด — ข้อ WARN ไม่ได้ทดสอบ (เครื่องเร็วกว่างบ)");
  });
  await st("Q-2", "[service] lock_timeout ไม่รั่ว (SET LOCAL ในงาน): หลัง J-2 (JF ถูกล็อก ⇒ หมดเวลารอ) อ่าน SHOW lock_timeout ผ่านพูลของแอป 12 ครั้ง ⇒ ทุกครั้ง = ค่าเริ่มของฐาน (จากการเชื่อมต่อใหม่)", async () => {
    T("runAgentStatements"); const def = String((await q<Rec>(`SHOW lock_timeout`))[0]?.lock_timeout); const db = R(DBI.mod?.prisma); const qr = db.$queryRawUnsafe as AnyFn; ok(typeof qr === "function", "ไม่มี prisma ของแอป");
    const got = await Promise.all(Array.from({ length: 12 }, () => (qr.call(db, "SHOW lock_timeout") as Promise<Rec[]>).then((r) => String(r[0]?.lock_timeout)))); eq([...new Set(got)], [def], `ค่าเริ่ม ${def}`);
  });
  await st("Q-3", "[db] audit ของร่างที่งานสร้าง (J1 · ร้าน J): 1 แถวต่อร่าง · actorType SYSTEM · actorId null · tenantId = J · รันงานซ้ำไม่เพิ่ม", async () => {
    T("runAgentStatements"); const d = (await stsOf("J1")).find((x) => x.periodKey === "S:2026-11:2"); ok(d, "ไม่มีร่างของงาน (J-2)");
    const au = async () => (await q<Rec>(`SELECT "actorType", "actorId", "tenantId" FROM "AuditLog" WHERE "tenantId" = ANY($1::text[]) AND (("targetId" = $2) OR after::text LIKE $3)`, [[tA, tB, tJ, tK, tH, tQ], d!.id, `%${String(d!.id)}%`])).map((r) => [r.actorType, r.actorId ?? null, r.tenantId]);
    const a0 = await au(); eq(a0, [["SYSTEM", null, tJ]], "audit ร่างของระบบ"); await job([tJ]); eq(await au(), a0, "รันซ้ำไม่เพิ่ม");
  });
  await st("Q-4", "[service] cursor ที่มองไม่เห็น (H3 · m-3): r1 ส่ง cursor = id ใบของ MU (มองไม่เห็น) / ใบร้าน B / id ไม่มีอยู่ ⇒ ผลเดียวกันทุกไบต์ (VALIDATION ตามผู้สร้าง — มติรับ)", async () => {
    needA2(); ok(FX.mu && FX.bb, "A-5/A-6 ยังไม่ผ่าน"); const c = async (cur: unknown) => JSON.stringify(await listA({ cursor: cur, limit: 5 }, { user: "r1" }));
    const g = await c(rid("ghost")); eq([await c(FX.mu), await c(FX.bb)], [g, g], "cursor ที่มองไม่เห็น = ไม่มีอยู่");
  });
  await st("Q-5", "[service] เหตุ VOID เลี่ยง PII (H4): 081_234_5678 · ๐๘๑๒๓๔๕๖๗๘ · ０８１２３４５６７８ · a＠b.com · 081.234.5678 ⇒ VALIDATION REASON_PII · ไม่เขียน", async () => {
    needA2(); await seed("VR", CHARGE_SET4("2026-11-22")); const d = (await stsOf("VR")).find((x) => x.status === "DRAFT") ?? (await (async () => { const g = await genA("VR", "S:2026-11:2"); ok(g.ok === true, fmt(g)); return await stRow(g.statementId); })()); const s0 = await snapW("VR");
    for (const r0 of ["โทร 081_234_5678", "โทร ๐๘๑๒๓๔๕๖๗๘", "โทร ０８１２３４５６７８", "ส่งให้ a＠b.com", "โทร 081.234.5678"]) codeA(await voidA(d.id, r0), "VALIDATION", r0, "REASON_PII");
    eq(await snapW("VR"), s0, "ไม่เขียน");
  });
  await st("Q-6", "[code] F18.4 กัดจริงอีกสองกรณี (H5): สำเนาที่ commit + src/app/qcprobe.ts อ้าง runAgentStatements ⇒ exit ≠ 0 ชี้ไฟล์ · + trips/agent-statement-xyz.ts re-export `generateStatement as g` ⇒ exit ≠ 0 ชี้ไฟล์", () => {
    const fit = read("scripts/fitness.mts"); ok(/F18\.4/.test(fit) && /runAgentStatements/.test(fit.slice(fit.indexOf("F184_NAMES"))), `${NB}: F18.4 ยังไม่มี runAgentStatements`);
    const dir = `/tmp/a16b-fit2-${STAMP}`; const sh = (cmd: string) => { try { return { code: 0, out: execFileSync("bash", ["-c", cmd], { cwd: dir, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 900_000, stdio: ["ignore", "pipe", "pipe"] }) }; } catch (e) { const x = e as { status?: number; stdout?: string }; return { code: x.status ?? 1, out: String(x.stdout ?? "") }; } };
    try {
      execFileSync("bash", ["-c", `mkdir -p ${dir} && git -C ${ROOT} archive HEAD | tar -x -C ${dir} && ln -s ${ROOT}/node_modules ${dir}/node_modules`], { stdio: "ignore" });
      const probe = (rel: string, body: string) => { execFileSync("bash", ["-c", `rm -f ${dir}/src/app/qcprobe.ts ${dir}/src/lib/modules/trips/agent-statement-xyz.ts && mkdir -p $(dirname ${dir}/${rel}) && cat > ${dir}/${rel} <<'X'\n${body}\nX`], { stdio: "ignore" }); const r = sh("node_modules/.bin/tsx scripts/fitness.mts"); return { code: r.code, hit: r.out.split("\n").some((l) => /❌/.test(l) && l.includes(rel.split("/").at(-1)!.replace(".ts", ""))), red: r.out.split("\n").filter((l) => /❌/.test(l)).map((l) => l.trim().slice(0, 80)) }; };
      const a = probe("src/app/qcprobe.ts", `import { runAgentStatements } from "@/lib/modules/trips";\nexport const qcA16bProbe2 = [runAgentStatements];`);
      const b = probe("src/lib/modules/trips/agent-statement-xyz.ts", `export { generateStatement as g } from "./agent-statement";`);
      INFO.push(`Q-6: src/app ⇒ exit ${a.code} ${a.red.join(" | ")} · re-export as ⇒ exit ${b.code} ${b.red.join(" | ")}`); ok(a.code !== 0 && a.hit, `ไม่กัด runAgentStatements นอก minute-jobs ${fmt(a)}`); ok(b.code !== 0 && b.hit, `ไม่กัด re-export as ${fmt(b)}`);
    } finally { execFileSync("bash", ["-c", `rm -rf -- ${dir}`], { stdio: "ignore" }); }
  });
  await st("Q-7", "[service] กรอง status ที่ไม่มีแถวตรงบนร้านที่มีใบ 3,000 ใบ (QB · โซ่ใบ ISSUED ยอด 0 ⇒ PAID ทั้งหมด): listAgentStatements {status PARTIAL} ⇒ แต่ละคำขอจบ < 10 วิ · rows [] · ไล่ cursor จนจบ ≤ 60 หน้า · รวม < 60 วิ", async () => {
    needA2(); await q(`INSERT INTO "AgentStatement" ("id", "tenantId", "agentAccountId", "code", "periodKey", "periodFrom", "periodTo", "status", "issuedAt", "salesSatang", "passThroughSatang", "commissionSatang", "commissionVatSatang", "whtSatang", "cancelledSatang", "paidDuringPeriodSatang", "totalSatang", "receiveUnitId", "dueAt", "updatedAt", "prevStatementId")
      SELECT 'qcq7' || $3 || g, $1, $2, 'ST-QB-' || $3 || '-' || g, 'qcq7-' || g, DATE '2020-01-01' + g, DATE '2020-01-01' + g, 'ISSUED', now(), 0, 0, 0, 0, 0, 0, 0, 0, $4, now(), now(), CASE WHEN g = 1 THEN NULL ELSE 'qcq7' || $3 || (g - 1) END FROM generate_series(1, 3000) g`, [tQ, ACC.QB, STAMP, uQ]);
    const t0 = performance.now(); let cur: unknown = null, pages = 0, worst = 0, rows = 0;
    for (; pages < 60; pages++) { const a0 = performance.now(); const v = await withTimer(svc("listAgentStatements", { agentAccountId: ACC.QB, status: "PARTIAL", ...(cur ? { cursor: cur } : {}) }, { user: "sq", tenant: tQ }), 30_000, "Q-7 หน้า"); worst = Math.max(worst, performance.now() - a0); ok(v.ok === true, fmt(v)); rows += asArr(v.rows).length; cur = v.nextCursor ?? null; if (!cur) break; }
    const all = performance.now() - t0; INFO.push(`Q-7: ${pages + 1} หน้า · ช้าสุด ${Math.round(worst)} ms · รวม ${Math.round(all)} ms`); eq([rows, cur === null, worst < 10_000, all < 60_000], [0, true, true, true], "เพดาน");
  });
  await st("Q-8", "[service] m-7 (ตั้งใจ): ร่างที่งานสร้าง (J1 :2) ถูก VOID ⇒ งานรอบถัดไปสร้างร่างใหม่ของงวดเดียวกัน · ใบไม่ VOID ของงวด = 1 · ใบ VOID ยังอยู่", async () => {
    T("runAgentStatements"); const d = (await stsOf("J1")).find((x) => x.periodKey === "S:2026-11:2" && x.status === "DRAFT"); ok(d, "ไม่มีร่าง J1"); V(await voidSt(d!.id), "VOID ร่าง J1");
    await job([tJ]); const s = (await stsOf("J1")).filter((x) => x.periodKey === "S:2026-11:2"); eq([s.filter((x) => x.status === "VOID").length, s.filter((x) => x.status === "DRAFT").length], [1, 1], "สร้างร่างใหม่");
  });
  await st("Q-9", "[service] งานรายชั่วโมงรันสองรอบติดกันโดยไม่มีอะไรเปลี่ยน (ร้าน J หลังรอบที่ตั้งตัว) ⇒ ไม่มีการเขียนแถวใบ (id/status/version/paidSatang/updatedAt เท่าเดิม) · audit ของร้าน J ไม่เพิ่ม", async () => {
    T("runAgentStatements"); await job([tJ], new Date(NOWD.getTime() + 2 * HOUR)); const snap = async () => JSON.stringify([await q(`SELECT id, status, version, "paidSatang"::text, "updatedAt" FROM "AgentStatement" WHERE "tenantId" = $1 ORDER BY id`, [tJ]), (await q<Rec>(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1`, [tJ]))[0]?.n]);
    const s0 = await snap(); await job([tJ], new Date(NOWD.getTime() + 3 * HOUR)); eq(await snap(), s0, "รอบที่สองไม่เขียน");
  });

  // ═══════════════ C พร้อมกัน ═══════════════
  section("C", "พร้อมกัน — สร้างผ่านบริการซ้ำ · อายุลูกหนี้ snapshot เดียวระหว่างพายุ");
  await st("C-1", "[service] generateAgentStatement ×5 พร้อมกัน (GC) ⇒ ok ทุกตัว · created true 1 · statementId เดียว · ใบไม่ VOID 1 · audit ของใบ 1 แถว · ไม่มี 40P01", async () => {
    await seed("GC", CHARGE_SET4("2026-11-05")); AGN("generateAgentStatement"); const a0 = await auditIds(); const rs = await withTimer(Promise.all(Array.from({ length: 5 }, () => genA("GC", "S:2026-11:1"))), 120_000, "C-1");
    ok(!rs.some((r) => isDeadlock(r) || r.ok === "THROW"), `40P01/throw ${fmt(rs.filter((r) => r.ok !== true).slice(0, 2))}`); ok(rs.every((r) => r.ok === true), `ผล ${fmt(rs.filter((r) => r.ok !== true).slice(0, 2))}`);
    const id = String(rs.find((r) => r.created === true)?.statementId ?? ""); eq([rs.filter((r) => r.created === true).length, new Set(rs.map((r) => r.statementId)).size, (await nonVoid("GC")).length, (await newAudit(a0)).filter((x) => JSON.stringify(x).includes(id)).length], [1, 1, 1, 1], "ครั้งเดียว");
  });
  await st("C-2", "[service] อายุลูกหนี้ระหว่างพายุ (AS · ใบออกแล้ว): recordAgentReceipt ×5 ∥ ยืนยันการจองจริง ∥ เรียก agencyAging ต่อเนื่อง ⇒ ทุกผล: Σ ช่วง = billed · billed − credit + unbilled = balance (snapshot เดียว) · หลังพายุ balance = หัวสมุด · ไม่มี 40P01", async () => {
    AGN("agencyAging"); await seed("AS", CHARGE_SET4("2026-11-05")); await genIssueA("AS", "S:2026-11:1"); const d = await mkDep(); await ladder(d, 100); const p = V(await prep(ACC.AS!, await fxHold(d, ACC.AS!)), "prepare");
    let stop = false; const bad: string[] = []; let n = 0; const sampler = (async () => { while (!stop) { const v = await agingA({ agentAccountIds: [ACC.AS] }, { now: new Date() }); n++; if (v.ok !== true) bad.push(fmt(v).slice(0, 80)); else for (const r of rowsOfAging(v)) { const e = recon(r); if (e) bad.push(e); } } })();
    let rs: Rec[] = []; try { rs = await withTimer(Promise.all([confirmTx(p), ...[1, 2, 3, 4, 5].map((i) => receipt("AS", 1_000 * i))]), 180_000, "C-2"); } finally { stop = true; await sampler; }
    ok(!rs.some((r) => isDeadlock(r) || r.ok === "THROW"), `40P01/throw ${fmt(rs)}`); INFO.push(`C-2: อ่านอายุลูกหนี้ ${n} ครั้งระหว่างพายุ`); eq(bad.slice(0, 3), [], "snapshot เดียว");
    const v = await agingA({ agentAccountIds: [ACC.AS] }, { now: new Date() }); eq(N(rowsOfAging(v)[0]?.balanceSatang), N((await headOf("AS")).b), "balance = หัวสมุด");
  });

  await st("C-3", "[service] ออก ∥ VOID ใบร่างเดียวกันด้วยรุ่นเดียวกัน (CV) ⇒ สำเร็จ 1 · อีกตัว STALE/BAD_STATE · สถานะสุดท้ายตรงกับผู้ชนะ · ไม่มี 40P01 · ค่าคงที่", async () => {
    await seed("CV", CHARGE_SET4("2026-11-05")); const g = await genA("CV", "S:2026-11:1"); ok(g.ok === true, fmt(g)); const v = await verOf(g.statementId);
    const [a, b] = await withTimer(Promise.all([issueA(g.statementId, { version: v }), voidA(g.statementId, "ร่างผิด", { version: v })]), 120_000, "C-3"); ok(![a, b].some((r) => isDeadlock(r!) || r!.ok === "THROW"), `40P01/throw ${fmt([a, b])}`);
    const win = [a, b].filter((r) => r!.ok === true && r!.replayed !== true); eq(win.length, 1, `ผู้ชนะ ${fmt([a, b])}`); const lose = [a, b].find((r) => r !== win[0])!; ok(["STALE", "BAD_STATE"].includes(String(lose.code)), `ผู้แพ้ ${fmt(lose)}`);
    const st0 = String((await stRow(g.statementId)).status); ok(win[0] === a ? st0 !== "VOID" && st0 !== "DRAFT" : st0 === "VOID", `สถานะ ${st0}`); eq(await invViol([tA]), [], "ค่าคงที่");
  });
  // ═══════════════ Z ปิดท้าย ═══════════════
  section("Z", "ปิดท้าย");
  const anyRan = () => cks.some((c) => c.res === "PASS" && /^(A|R|G|J|C)-\d+$/.test(c.id));
  await st("Z-1", "[db] B1–B3 + S1 S2 S3 S5 + ผูกใบที่ถูก ร้าน A B J K H หลังทั้งชุด", async () => { ok(anyRan(), `${NB}: ยังไม่มีข้อ a2 ใดผ่าน`); eq(await invViol([tA, tB, tJ, tK, tH, tQ]), [], "ค่าคงที่"); });
  await st("Z-2", "[db] S4 (R1‴) ทุกบัญชีที่มีใบออกแล้ว (หลัง refresh): แคช = การกระจายแบบอ้างอิง · B สองรูปเท่ากัน", async () => {
    ok(anyRan(), `${NB}: ยังไม่มีข้อ a2 ใดผ่าน`); const bad: string[] = [];
    for (const k of [...ACC_KEYS, ...J_KEYS, "JK", "BB"]) { if (!(await stsOf(k)).some((s) => ["ISSUED", "PARTIAL", "PAID"].includes(String(s.status)))) continue; await refresh(k); bad.push(...(await s4(k))); } eq(bad.slice(0, 6), [], "S4");
  });
  await st("Z-3", "[db] R3 R5 R8: ไม่มีแถวสมุดที่ settledAt/settlesStatementId ถูกตั้ง · ใบไม่มี whtCertSatang/billingNoteDocId · ไม่มี OutboxEvent ชนิด agency.statement.*", async () => {
    ok(anyRan(), `${NB}: ยังไม่มีข้อ a2 ใดผ่าน`); const T4 = [tA, tB, tJ, tK, tH, tQ];
    eq(N((await q<Rec>(`SELECT count(*)::int AS n FROM "AgentLedgerEntry" WHERE "tenantId" = ANY($1::text[]) AND ("settledAt" IS NOT NULL OR "settlesStatementId" IS NOT NULL)`, [T4]))[0]?.n), 0, "สมุด");
    eq(N((await q<Rec>(`SELECT count(*)::int AS n FROM "AgentStatement" WHERE "tenantId" = ANY($1::text[]) AND ("whtCertSatang" IS NOT NULL OR "billingNoteDocId" IS NOT NULL)`, [T4]))[0]?.n), 0, "ใบ");
    eq(N((await q<Rec>(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = ANY($1::text[]) AND type LIKE 'agency.statement%'`, [T4]))[0]?.n), 0, "event");
  });
  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { await cleanupTenants(tenantIds); await cleanupUsers(); await dropControlTables(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const left = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]); console.log(`  ฟิกซ์เจอร์ค้างหลังลบ: ${left[0]?.n ?? "?"} ร้าน`); } catch { /* */ }
  try { const dbm = await tryImport("@/lib/core/db"); const p = asRec(dbm.mod?.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } catch { /* */ }
  await pool.end().catch(() => undefined);
  await appPool.end().catch(() => undefined);
}

const failed = cks.filter((c) => c.res === "FAIL"), skipped = cks.filter((c) => c.res === "SKIP");
const passed = cks.length - failed.length - skipped.length;
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-(\d+|X)$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
const notBuilt = failed.filter((c) => c.why.includes(NB)).map((c) => c.id);
const broken = failed.filter((c) => !notBuilt.includes(c.id) && (/^PC-/.test(c.id) || /-X$/.test(c.id) || c.id === "FATAL")).map((c) => c.id);
const otherRed = failed.filter((c) => !notBuilt.includes(c.id) && !broken.includes(c.id)).map((c) => c.id);
console.log(`\n===== QC TRIPS A1.6a2 · ใบแจ้งยอดเอเจนซี่ฝั่งร้าน (บริการ · ตัวอ่าน · อายุลูกหนี้ · งานรายวัน · fitness) =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} · ข้าม ${skipped.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`แดง "ยังไม่สร้าง": ${notBuilt.join(" ") || "ไม่มี"} · พัง (ข้อสอบ/ฟิกซ์เจอร์): ${broken.join(" ") || "ไม่มี"} · แดงอื่น: ${otherRed.join(" ") || "ไม่มี"}`);
console.log(`ข้อชั่วคราว (รอผู้คุม): ${PROVISIONAL.join(" ") || "ไม่มี"}`);
for (const i of INFO) console.log(`ℹ️ ${i}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), notBuilt, broken, otherRed, skipped: skipped.map((c) => c.id), provisional: PROVISIONAL, groups: groupsOut })}`);
process.exit(exitCode);

// ═══════════════ OB คำแนะนำของผู้เขียนข้อสอบ (สัญญาที่ข้อสอบตรึงในจุดที่ใบ/มติไม่ชัด) ═══════════════
// OB-1  facade @/lib/modules/agency ส่งออก generateAgentStatement issueAgentStatement voidAgentStatement (agency.money.statement) · listAgentStatements agentStatementDetail agencyAging (agency.ledger.view) ·
//       ลายเซ็น (ctx {tenantId, actorUserId}, input, opts?{now}) · ไม่ throw · ผล {ok:true, ...ช่องแบน} | AgencyFail {ok:false, code, message ไทย, reason?}
// OB-2  input: สร้าง {agentAccountId, periodKey?} → {statementId, code, created, empty, warnings[]} · ออก {statementId, expectedVersion} → {code, status, dueAt, version, replayed, warnings[]} · VOID {statementId, expectedVersion, reason} → {status:"VOID", unbound, replayed}
// OB-3  แปลงรหัส trips → agency: STATE_CONFLICT + reason X ⇒ BAD_STATE reason X (PREV_DRAFT NOT_CREDIT_METHOD ACCOUNT_NOT_ACTIVE NOT_DRAFT NOT_LATEST HAS_PAYMENTS) · STATE_CONFLICT STALE ⇒ STALE · VALIDATION reason เดิม (PERIOD_KEY PERIOD_OPEN PERIOD_BEFORE_LAST) · NOT_FOUND · FORBIDDEN
// OB-4  audit: ชั้น trips เขียนครั้งเดียวต่อคำสั่งที่เปลี่ยนข้อมูล (actorType USER · actorId = ผู้ใช้จริงจาก ctx STAFF) · บริการ agency ไม่เขียนซ้ำ · replay/ปฏิเสธ ไม่เขียน
// OB-5  สิทธิ์: บัญชีที่ผู้ใช้ไม่เห็นทุกหน่วย (seesAll) ⇒ NOT_FOUND ข้อความเดียวกับไม่มี (ทุกบริการของใบ) · ผู้ไม่ใช่สมาชิก/ไม่มีคีย์ ⇒ FORBIDDEN · ตัวอ่าน/อายุ: กรองออกเงียบ ๆ (ไม่ error)
// OB-6  เหตุ VOID: ตัดช่องว่างแล้ว 1–120 ตัว (ไม่ผ่าน ⇒ VALIDATION) · มีเบอร์โทร/อีเมล/เลข 13 หลัก (ตัวจับ PII แบบ referenceOk + '@') ⇒ VALIDATION reason REASON_PII — ชื่อคนตรวจด้วยเครื่องไม่ได้ (ข้อความในจอเตือน)
// OB-7  รายการใบ {agentAccountId?, status?, cursor?, limit 1–200 (ค่าเริ่ม 50)} → {rows, nextCursor} · เรียง periodTo ใหม่→เก่า (แล้ว id) · แถว {id, agentAccountId, code, periodKey, periodFrom, periodTo ('YYYY-MM-DD'), status, totalSatang, chargeSatang, outstandingSatang, paidSatang, dueAt, issuedAt}
//       status/outstanding/paid = คิดตอนอ่าน (R1‴ · ไม่อ่านแคช) · ร่าง/VOID: outstanding 0 · กรอง status ใช้ค่าที่คิดตอนอ่าน
// OB-8  รายละเอียด {statementId} → {statement: {...แถวรายการ, lines: {opening…total}, overdue, receivedSatang}, entries: แถวที่ผูก (หน้าแรก ≤ 100 · seq น้อย→มาก), receipts: แถว PAYMENT/WALLET_TOPUP ที่ผูกใบนี้ [{entryId, kind, amountSatang (บวก = รับ), receivedAt}]}
// OB-9  อายุ {asOf?, agentAccountIds?, cursor?, limit 1–200} → {rows, totals, nextCursor} · แถว {agentAccountId, billedSatang (= B), buckets {notDue d1_30 d31_60 d61_90 d90p}, overdueSatang, unbilledSatang (= เดบิตเปิดสุทธิ), creditSatang (= max(0, −(Σcharge + เครดิต))),
//       balanceSatang, oldestDueDate (วันครบเก่าสุดที่ alloc > 0), openStatements (ใบที่ alloc > 0)} · billed − credit + unbilled = balance · totals = ยอดรวมทั้งชุดตามตัวกรองที่ผู้ใช้มองเห็น (มติรอบ 6 · ไม่ใช่เฉพาะหน้า) · เฉพาะ CREDIT (A11 ที่หน่วยอ้างอิง) · วัน = วันไทยของ asOf − dueDate · อ่าน snapshot เดียว
// OB-10 งาน trips/jobs.ts runAgentStatements(now, {tenantIds?, deadline?, signal?}) → {generated, refreshed, failed, more, skipped: {notCredit, empty, prevDraft, ...}} · ต่อเอเจนซี่ tx ละราย · ไม่ออกใบ · ล้มหนึ่งราย ⇒ failed + OpsEvent · ลงทะเบียน 'agency.statements' vpsOnly รายชั่วโมง (everyMinutes 60 · มติหลังรอบ 7) · จุดเริ่มหมุนรายชั่วโมง · more ⇒ WARN ≤ 1/วัน/ร้าน · รันซ้ำไม่มีอะไรเปลี่ยน ⇒ ไม่เขียน · ร่างที่ VOID ⇒ รอบถัดไปสร้างร่างใหม่ (m-7)
// OB-11 POLICY_VARIES_BY_UNIT = คำเตือนในผลของ generateAgentStatement เมื่อ A11/A12/A15 ต่างกันระหว่างหน่วยที่เอเจนซี่ขาย (ใช้หน่วยอ้างอิง = unitIds เรียงแล้วตัวแรก)
