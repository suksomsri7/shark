// QC — TRIPS A1.6a1 · ใบแจ้งยอดรายงวดเอเจนซี่ (ระดับบัญชี · ยอดสะสม) — migration a16 · แกนบริสุทธิ์ agent-statement-core · ผูก/ปลด statementId · สร้าง/ออก/VOID · clawbackWhtSatang · agentOverdueOfTx (คำนวณตอนอ่าน)
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนมีโค้ด) — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบตามมติ)
// ใบสั่ง: ledger/trips-briefs/A1.6.md + "มติผู้คุม รอบ 1" R1–R11 (ชนะตัวใบ) · รายงานผู้ตรวจเงิน scratchpad/a1.6/review-brief-money.md · เลขคิดมือ §4 ก–จ (สตางค์)
// สัญญาที่ใบไม่ระบุ = "คำแนะนำของผู้เขียนข้อสอบ" (OA-1…) — ดูหัวข้อ OA ท้ายไฟล์ · มติรอบ 2: รับ OA-1…14 · มติรอบ 3: สถานะใบ = แบบเดบิต/เครดิต · OA-16 · OA-7 แก้ · มติรอบ 4: R1‴ แถวยกเลิก ≤ 0 หักกับชุด CHARGE ของการจองเดียวกันเสมอ (ORACLE-EDIT A1.6a1 o1) · ข้อที่ขึ้นต้นชื่อ "[ชั่วคราว" = รอผู้คุมลงมติ
// กลุ่ม: PC ตัวควบคุม · M migration · P แกนบริสุทธิ์ · G สร้าง · I ออก · V VOID · OD ค้างเกินกำหนด/สถานะคำนวณตอนอ่าน (B-1) · K ยกเลิก clawbackWht · W ตัวเขียนเจ้าของเดียว · X แยกร้าน · C พร้อมกัน · Z ปิดท้าย
//   ข้อที่ของยังไม่มี ⇒ "ยังไม่สร้าง (not built)" · กติกาประหยัด: ไม่มีข้องบบรรทัด/ขอบเขต diff · ไม่มีตัวช่วยเลน · ไม่แก้ฟิกซ์เจอร์กลาง (ยกเลิกเต็ม 1 ใบ)
// 🔴 ร้านชั่วคราว slug `trips-a16a-*` ลบใน finally · สมุดของใบตามงวด พ.ย. 2569 = แถวฟิกซ์เจอร์ที่แทรกตรง (createdAt ควบคุมได้ · ไม่ผ่านตัวเขียน) · ทางจริงของ A1.5 (ยืนยัน/รับเงิน/ยกเลิก) ใช้นาฬิกาเครื่อง
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a1.6a1.mts
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { AGENCY_BALANCE_DRIFT_SQL, AGENCY_STATEMENT_DRIFT_SQL } from "./trips-agency-invariants.mjs";
import { PRODUCT_RACHA, STATEMENT_ST_PTD_1 } from "./trips-fixture.mjs";

const LABEL = "qc-trips-a1.6a1";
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
const rid = (p: string) => `a16aqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-a16a-";
const EMAIL_PREFIX = "trips-a16a-";
const IDN_MARK = "a16aqc";
const CTL_PREFIX = "_qc_a16a_ctl_";
const HOUR = 3_600_000, DAY = 86_400_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const key = (p = "k") => `qcA16a${p}${hex(6)}`;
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
  const tA = rid("ta"), tB = rid("tb");
  const uA = rid("ua"), uB = rid("ub");
  const UNIT_TENANT: Record<string, string> = { [uA]: tA, [uB]: tB };
  const USR: Record<string, string> = {}; const ACC: Record<string, string> = {}; const CODE: Record<string, string> = {}; const IDN: Record<string, string> = {};
  type Prod = { id: string; opt: string; unit: string; tenant: string; pt: Record<string, string> };
  const PRD: Record<string, Prod> = {};
  let setupErr = "", seqN = 0;
  const actorOf = (role: string, userId: string) => ({ role, unitAccess: ["*"], permissions: {}, userId });
  const mkUser = async (tenant: string, k: string, role: string, perms: Rec = {}) => {
    const u = rid(`u${k}`);
    await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${k}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${k}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    USR[k] = u; return u;
  };
  const mkProd = async (key0: string, tenantId: string, unitId: string) => {
    const id = rid(`p${key0}`), o = rid(`o${key0}`);
    await insertRow("TripProduct", { id, tenantId, unitId, slug: `a16aqc-${key0}-${STAMP}`.toLowerCase().replace(/[^a-z0-9-]/g, ""), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทดสอบ ${key0}` }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z"), updatedAt: new Date() });
    await insertRow("TripOption", { id: o, tenantId, unitId, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    const pt: Record<string, string> = {};
    for (const [i, code] of ["ADULT", "CHILD", "INFANT"].entries()) pt[code] = await insertRow("TripPaxType", { id: rid(`pt${code}`), tenantId, unitId, productId: id, code, label: JSON.stringify({ th: code }), countsCapacity: code !== "INFANT", active: true, sortOrder: i, updatedAt: new Date() });
    await insertRow("TripExtra", { id: rid("xpark"), tenantId, unitId, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: PARK_ADULT, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE",
      name: JSON.stringify({ th: "ค่าอุทยาน" }), paxPrices: JSON.stringify({ ADULT: PARK_ADULT, CHILD: PARK_CHILD }), active: true, updatedAt: new Date() });
    for (const [code, amt] of [["ADULT", ADULT], ["CHILD", CHILD]] as const) await insertRow("TripPrice", { id: rid("pr"), tenantId, unitId, productId: id, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amt, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PRD[key0] = { id, opt: o, unit: unitId, tenant: tenantId, pt };
  };
  const setV = async (tenant: string, changes: Rec[]) => { const r = R(await S("setSettings")(actorOf("OWNER", tenant === tA ? USR.oa! : USR.ob!), { tenantId: tenant }, changes, { ackLegalWarn: true })); ok(r.ok === true, `setSettings: ${fmt(r)}`); };
  const agentSet = (acc: string, k: string, value: unknown): Rec => ({ key: k, scope: "AGENT", scopeId: acc, value });
  const TIER: Record<string, string> = {};
  const mkAcc = async (k: string, tenant: string, o: { status?: string; code?: string } = {}) => {
    const status = o.status ?? "ACTIVE"; const identityId = rid(`i${k}`); const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
    await insertRow("AgentIdentity", { id: identityId, displayName: `${IDN_MARK} ${k} ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE", updatedAt: new Date() }); IDN[k] = identityId;
    const id = rid(`acc${k}`); const code = o.code ?? `Q${k}${hex(2)}`.toUpperCase().slice(0, 16);
    await insertRow("AgentAccount", { id, tenantId: tenant, identityId, kind: "AGENT", code, status, tierId: TIER[tenant] ?? null, partyId: rid("party"), unitIds: [tenant === tA ? uA : uB], legalName: `${IDN_MARK} บจก. ${k}`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false,
      ...(status === "ACTIVE" ? { approvedAt: new Date() } : {}), updatedAt: new Date() });
    await insertRow("AgentBalance", { agentAccountId: id, tenantId: tenant, updatedAt: new Date() });
    ACC[k] = id; CODE[k] = code; return id;
  };
  const credit = (a: string, o: { term?: string; cycle?: string; action?: string } = {}) => [agentSet(a, "agency.money.paymentMethod", "CREDIT"), agentSet(a, "agency.money.creditLimit", 2_000_000_000), agentSet(a, "agency.money.overLimitAction", o.action ?? "BLOCK_NEW"),
    agentSet(a, "agency.money.creditTermDays", o.term ?? "15"), agentSet(a, "agency.money.statementCycle", o.cycle ?? SEMI)];
  const ACC_KEYS = ["PTD", "PTC", "B1A", "B1B", "TRM", "PDR", "VDT", "VHP", "VK", "NEG", "ADJ", "PN", "WL", "EMP", "PEN", "MIX", "DEF", "EDGE", "LATE", "CNT", "OD", "KCX", "VQ", "R2F", "R2P", "RV", "RW", "R1X", "RB", "VC", "DX", "FP", "VS", "VD", "P30", "M1", "M2", "KW", "VP", "RC", "ISS", "STM", "KT", "KF", "KGT", "KGF", "K100"];
  try {
    await loadTenantTables();
    for (const [t, k] of [[tA, "a"], [tB, "b"]] as const) { await insertRow("Tenant", { id: t, name: `ทดสอบ A1.6a1 ${k}`, slug: `${SLUG}${STAMP}-${k}`, updatedAt: new Date() }); tenantIds.push(t); }
    for (const u of [uA, uB]) await insertRow("BusinessUnit", { id: u, tenantId: UNIT_TENANT[u], type: "TRIPS", status: "ACTIVE", name: `หน่วย ${u.slice(-5)}`, slug: `${SLUG}${u.slice(-8)}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    await mkUser(tA, "oa", "OWNER"); await mkUser(tB, "ob", "OWNER");
    const ALL4 = { "agency.ledger.view": true, "agency.money.receive": true, "agency.money.refund": true, "agency.money.adjust": true, "agency.money.statement": true }; await mkUser(tA, "s1", "STAFF", ALL4);
    for (const [t, u] of [[tA, uA], [tB, uB]] as const) {
      const park = R(R(await S("resolveSetting")({ tenantId: t }, "trips.parkFee.table", { unitId: u })).value);
      await setV(t, [{ key: "trips.tax.vatRegistered", scope: "UNIT", scopeId: u, value: { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 } }, { key: "trips.parkFee.table", scope: "UNIT", scopeId: u, value: { ...park, shopRates: [{ label: "เกาะราชา", adultSatang: PARK_ADULT, childSatang: PARK_CHILD, diverSatang: null, effectiveFrom: "2026-11-01" }] } }]);
    }
    await mkProd("A", tA, uA);
    for (const [t, own] of [[tA, "oa"], [tB, "ob"]] as const) { const r = R(await AG("ensureAgentTiers")({ tenantId: t, actorUserId: USR[own] })); ok(r.ok === true, `ensureAgentTiers: ${fmt(r)}`); TIER[t] = String(asArr(r.tiers).find((x) => x.code === "B")?.id ?? ""); }
    for (const k of ACC_KEYS) await mkAcc(k, tA, k === "PTD" ? { code: "PTD" } : k === "PTC" ? { code: "PTC" } : k === "PEN" ? { status: "PENDING" } : {});
    await mkAcc("BB", tB); await mkAcc("BBX", tB);
    const creditKeys = ACC_KEYS.filter((k) => !["PN", "WL", "MIX", "TRM", "B1A", "B1B", "P30"].includes(k));
    await setV(tA, [...creditKeys.flatMap((k) => credit(ACC[k]!)), ...credit(ACC.B1A!, { action: "WARN_ONLY" }), ...credit(ACC.B1B!, { action: "WARN_ONLY" }), ...credit(ACC.TRM!, { term: "30" }), ...credit(ACC.MIX!, { cycle: "MONTHLY" }), ...credit(ACC.P30!, { cycle: "WEEKLY", action: "WARN_ONLY" }),
      agentSet(ACC.PN!, "agency.money.paymentMethod", "PAY_NOW"), agentSet(ACC.WL!, "agency.money.paymentMethod", "WALLET"),
      agentSet(ACC.KT!, "agency.comm.clawbackOnCancel", true), agentSet(ACC.KF!, "agency.comm.clawbackOnCancel", false), agentSet(ACC.KGT!, "agency.comm.clawbackOnCancel", true), agentSet(ACC.KGF!, "agency.comm.clawbackOnCancel", false), agentSet(ACC.K100!, "agency.comm.clawbackOnCancel", false), agentSet(ACC.KW!, "agency.comm.clawbackOnCancel", false),
      agentSet(ACC.KGT!, "agency.wht.grossUpOnNetRemit", false), agentSet(ACC.KGF!, "agency.wht.grossUpOnNetRemit", false)]);
    await setV(tB, credit(ACC.BB!));
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  INV_TIDS = [tA, tB];

  // ── ตัวช่วยของข้อสอบ ──
  /** แทรกแถวสมุดตรง (ฟิกซ์เจอร์ · createdAt ควบคุม) + ปรับหัวสมุดใน tx เดียว (FOR UPDATE) — คืน id ตามลำดับ */
  const seed = async (k: string, rows: [string, number, string | Date, Rec?][], tenant = tA): Promise<string[]> => {
    const acc = ACC[k]; ok(acc, `ไม่มีบัญชี ${k} (${setupErr || "ยังไม่ตั้ง"})`); const unit = tenant === tA ? uA : uB;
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
  const sctx = (o: { now?: Date; tenant?: string; user?: string; actor?: Rec } = {}): Rec => ({ tenantId: o.tenant ?? tA, unitId: (o.tenant ?? tA) === tA ? uA : uB, channel: "COUNTER", actor: o.actor ?? { kind: "STAFF", userId: USR[o.user ?? ((o.tenant ?? tA) === tA ? "oa" : "ob")] }, now: o.now ?? NOWD, locale: "th" });
  const gen = (k: string, periodKey?: string, o: { now?: Date; tenant?: string; acc?: string } = {}) => call(T("generateStatement"), sctx(o), { agentAccountId: o.acc ?? ACC[k], ...(periodKey !== undefined ? { periodKey } : {}) });
  const stRow = async (id: unknown) => (await q<Rec>(`SELECT s.*, to_char(s."periodFrom", 'YYYY-MM-DD') AS pf, to_char(s."periodTo", 'YYYY-MM-DD') AS pt, to_char(s."dueAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS due, to_char(s."issuedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS iss FROM "AgentStatement" s WHERE s.id = $1`, [String(id)]))[0] ?? {};
  const stsOf = async (k: string) => q<Rec>(`SELECT s.*, to_char(s."periodTo", 'YYYY-MM-DD') AS pt FROM "AgentStatement" s WHERE s."agentAccountId" = $1 ORDER BY s."createdAt", s.id`, [ACC[k]]);
  const issue = async (id: unknown, o: { now?: Date; version?: number } = {}) => { const s = await stRow(id); return call(T("issueStatement"), sctx({ now: o.now }), { statementId: String(id), expectedVersion: o.version ?? N(s.version) }); };
  const voidSt = async (id: unknown, o: { now?: Date; version?: number; reason?: string } = {}) => { const s = await stRow(id); return call(T("voidStatement"), sctx({ now: o.now }), { statementId: String(id), expectedVersion: o.version ?? N(s.version), reason: o.reason ?? "ออกใบผิดงวด" }); };
  const genIssue = async (k: string, periodKey: string, now = NOWD) => { const g = V(await gen(k, periodKey, { now }), `สร้าง ${k} ${periodKey}`); ok(g.created === true && g.statementId, `สร้าง ${k}: ${fmt(g)}`); V(await issue(g.statementId, { now }), `ออก ${k} ${periodKey}`); return String(g.statementId); };
  const headOf = async (k: string) => (await q<Rec>(`SELECT "balanceSatang"::text AS b, "lastSeq" FROM "AgentBalance" WHERE "agentAccountId" = $1`, [ACC[k]]))[0] ?? {};
  const boundOf = async (stId: unknown) => q<Rec>(`SELECT id, seq, kind, "amountSatang", "settledAt" FROM "AgentLedgerEntry" WHERE "statementId" = $1 ORDER BY seq`, [String(stId)]);
  const unboundSum = async (k: string) => N((await q<Rec>(`SELECT COALESCE(sum("amountSatang"),0)::text AS s FROM "AgentLedgerEntry" WHERE "agentAccountId" = $1 AND "statementId" IS NULL`, [ACC[k]]))[0]?.s ?? 0);
  const overdue = async (k: string, at: Date): Promise<boolean> => { const f = LEDF.mod?.agentOverdueOfTx; ok(typeof f === "function", "ไม่มี agentOverdueOfTx"); return (await (f as AnyFn)(td(tA, uA), tA, ACC[k], at)) === true; };
  const refresh = async (k: string) => { const f = S6("refreshStatementStatusesInTx"); const r = await inTx(tA, uA, (tx) => f(tx, sctx({ now: new Date() }), { agentAccountId: ACC[k] }) as Promise<unknown>); ok(r.ok !== "THROW" && r.ok !== false, `refresh: ${fmt(r)}`); };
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
  const agentCtx = (acc: string, now?: Date): Rec => ({ tenantId: tA, unitId: uA, channel: "AGENT_PORTAL", actor: { kind: "AGENT", agentAccountId: acc, agentUserId: "agu_qc_a16a" }, now: now ?? new Date(), locale: "th" });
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
  await st("PC-4", "[db] ฟิกซ์เจอร์: ร้าน A/B · หน่วย Asia/Bangkok · สินค้าราชา · ระดับ B · บัญชี CREDIT (ครึ่งเดือน เทอม 15) · PAY_NOW · WALLET · PENDING · เทอม 30 · รายเดือน · WARN_ONLY · A23 จริง/เท็จ · gross-up ปิด · พนักงาน agency.money.*", () => ok(!setupErr && ACC.K100 && ACC.BB && USR.s1, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`));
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

  // ═══════════════ M migration ═══════════════
  section("M", "migration 20270205000000_agency_a16 (เพิ่มอย่างเดียว · ไม่ backfill R7)");
  const mig = () => read(`${MIG_DIR}/migration.sql`);
  await st("M-1", "[code] ไฟล์ migration: ADD clawbackWhtSatang INTEGER NOT NULL DEFAULT 0 + CHECK AgentCommission_clawbackWht_check · ADD prevStatementId + CHECK ≠ id + UNIQUE AgentStatement_prev_key (partial ไม่นับ VOID) · ดัชนี AgentLedgerEntry_unbilled_idx · CHECK สถานะคู่ issuedAt/voidedAt (R9) · ไม่มี UPDATE/DELETE ข้อมูล (R7) · มีหมายเหตุการถอย", () => {
    const m = mig(); ok(m, `${NB}: ไม่มี ${MIG_DIR}/migration.sql`); const s = stripComments(m.replace(/--[^\n]*/g, ""));
    for (const re of [/ADD COLUMN\s+"clawbackWhtSatang"\s+INTEGER\s+NOT NULL\s+DEFAULT\s+0/i, /"AgentCommission_clawbackWht_check"/, /ADD COLUMN\s+"prevStatementId"\s+TEXT/i, /"AgentStatement_prev_key"/, /"AgentLedgerEntry_unbilled_idx"/]) ok(re.test(s), `ไม่มี ${re}`);
    ok(!/\bUPDATE\s+"(AgentCommission|AgentStatement|AgentLedgerEntry)"/i.test(s) && !/\bDELETE\s+FROM/i.test(s), "มีการแก้ข้อมูล (R7 ห้าม backfill)"); ok(/ถอย|rollback|down/i.test(m), "ไม่มีหมายเหตุการถอย");
  });
  await st("M-2", "[db] คอลัมน์บนฐาน: AgentCommission.clawbackWhtSatang integer NOT NULL default 0 · AgentStatement.prevStatementId text NULL · แถวคอมฯ เดิมทุกแถว = 0 (ไม่ backfill)", async () => {
    await needMig(); const c1 = (await cols("AgentCommission", true)).find((c) => c.column_name === "clawbackWhtSatang"), c2 = (await cols("AgentStatement", true)).find((c) => c.column_name === "prevStatementId");
    eq([c1?.data_type, c1?.is_nullable, String(c1?.column_default), c2?.data_type, c2?.is_nullable], ["integer", "NO", "0", "text", "YES"], "ชนิด");
    INFO.push(`M-2: AgentCommission clawbackWhtSatang ≠ 0 ทั้งฐาน = ${(await q<Rec>(`SELECT count(*)::int AS n FROM "AgentCommission" WHERE "clawbackWhtSatang" <> 0`))[0]?.n}`);
  });
  const fakeComm = (o: Rec = {}) => ({ id: rid("cm"), tenantId: tA, agentAccountId: ACC.CNT, bookingKind: "TRIP", bookingId: rid("bk"), bookingUnitId: uA, baseSatang: 700_000, commissionSatang: 105_000, whtMode: "FLAT", whtRateBp: 300, whtSatang: 3_150, settleMode: "NETTED", updatedAt: new Date(), ...o });
  const insQ = async (table: string, v: Rec): Promise<[string, unknown[]]> => { const s = await insertSql(table, v, true); return [s.sql, s.params]; };
  await st("M-3", "[db] CHECK clawbackWht: −1 ⇒ 23514 · > whtSatang (3,151) ⇒ 23514 · = whtSatang ⇒ ผ่าน · whtSatang NULL (ม.50(1)) + 1 ⇒ 23514 · NULL + 0 ⇒ ผ่าน", async () => {
    await needMig();
    const codes = await codesC([await insQ("AgentCommission", fakeComm({ clawbackWhtSatang: -1 })), await insQ("AgentCommission", fakeComm({ clawbackWhtSatang: 3_151 })), await insQ("AgentCommission", fakeComm({ clawbackWhtSatang: 3_150 })),
      await insQ("AgentCommission", fakeComm({ whtMode: "M50_1", whtSatang: null, whtRateBp: 0, clawbackWhtSatang: 1 })), await insQ("AgentCommission", fakeComm({ whtMode: "M50_1", whtSatang: null, whtRateBp: 0, clawbackWhtSatang: 0 }))]);
    eq(codes.map((c) => c.split(":")[0]), ["23514", "23514", "", "23514", ""], `รหัส ${fmt(codes)}`); ok(codes[0]!.includes("AgentCommission_clawbackWht_check"), `ชื่อ CHECK ${codes[0]}`);
  });
  const fakeSt = (o: Rec = {}) => ({ id: rid("st"), tenantId: tA, agentAccountId: ACC.CNT, code: `ST-QC-${hex(3)}`, periodKey: `qc-${hex(4)}`, periodFrom: "2026-10-01", periodTo: "2026-10-15", status: "DRAFT", salesSatang: 0, passThroughSatang: 0, commissionSatang: 0, commissionVatSatang: 0, whtSatang: 0, cancelledSatang: 0, paidDuringPeriodSatang: 0, totalSatang: 0, receiveUnitId: uA, dueAt: new Date(), updatedAt: new Date(), ...o });
  await st("M-4", "[db] โซ่ใบเส้นเดียว: prevStatementId = id ⇒ 23514 · ใบแรก (prev NULL) ไม่ VOID สองใบของบัญชีเดียว ⇒ 23505 AgentStatement_prev_key · ใบ VOID ไม่นับ (ผ่าน) · prev เดียวกันสองใบ ⇒ 23505", async () => {
    await needMig(); const self = rid("st"), a = rid("st");
    const codes = await codesC([await insQ("AgentStatement", fakeSt({ id: self, prevStatementId: self })), await insQ("AgentStatement", fakeSt({ id: a })), await insQ("AgentStatement", fakeSt()), await insQ("AgentStatement", fakeSt({ status: "VOID", voidedAt: new Date() })),
      await insQ("AgentStatement", fakeSt({ prevStatementId: a })), await insQ("AgentStatement", fakeSt({ prevStatementId: a }))]);
    eq(codes.map((c) => c.split(":")[0]), ["23514", "", "23505", "", "", "23505"], `รหัส ${fmt(codes)}`); ok(codes[2]!.includes("AgentStatement_prev_key"), `ชื่อ unique ${codes[2]}`);
  });
  await st("M-5", "[db] CHECK สถานะคู่ (R9 · m-7): ISSUED ไม่มี issuedAt ⇒ 23514 · VOID ไม่มี voidedAt ⇒ 23514 · DRAFT มี voidedAt ⇒ 23514 · ISSUED มี issuedAt ⇒ ผ่าน", async () => {
    await needMig();
    const codes = await codesC([await insQ("AgentStatement", fakeSt({ status: "ISSUED" })), await insQ("AgentStatement", fakeSt({ status: "VOID" })), await insQ("AgentStatement", fakeSt({ voidedAt: new Date() })), await insQ("AgentStatement", fakeSt({ status: "ISSUED", issuedAt: new Date() }))]);
    eq(codes.map((c) => c.split(":")[0]), ["23514", "23514", "23514", ""], `รหัส ${fmt(codes)}`);
  });
  await st("M-6", "[db] ดัชนี: AgentLedgerEntry_unbilled_idx (agentAccountId, createdAt) WHERE statementId IS NULL · AgentStatement_prev_key unique partial status <> 'VOID'", async () => {
    await needMig(); const ix = await q<{ n: string; d: string }>(`SELECT indexname AS n, indexdef AS d FROM pg_indexes WHERE schemaname = current_schema() AND indexname IN ('AgentLedgerEntry_unbilled_idx', 'AgentStatement_prev_key')`);
    const u = ix.find((x) => x.n === "AgentLedgerEntry_unbilled_idx")?.d ?? "", p = ix.find((x) => x.n === "AgentStatement_prev_key")?.d ?? "";
    ok(/"agentAccountId", "createdAt"/.test(u) && /"statementId" IS NULL/.test(u), `unbilled: ${u}`); ok(/UNIQUE/.test(p) && /VOID/.test(p), `prev_key: ${p}`);
  });
  await st("M-7", "[db] คิวรีตรวจก่อนลง (ใบ §5 + R7) บนฐานเลนนี้ — จด: ใบทั้งหมด · แถวผูก/settles · คอมฯ clawback > 0 · code ผิดรูป · ใบแรกซ้ำ (ต้อง 0) · S1 ทั้งฐาน (ต้อง 0)", async () => {
    await needMig(); const n = async (sql: string) => N((await q<Rec>(sql))[0]?.n ?? -1);
    const v = [await n(`SELECT count(*)::int AS n FROM "AgentStatement"`), await n(`SELECT count(*)::int AS n FROM "AgentLedgerEntry" WHERE "statementId" IS NOT NULL OR "settlesStatementId" IS NOT NULL`), await n(`SELECT count(*)::int AS n FROM "AgentCommission" WHERE "clawbackSatang" > 0`), await n(`SELECT count(*)::int AS n FROM "AgentAccount" WHERE "code" !~ '^[A-Z0-9][A-Z0-9-]{0,15}$'`)];
    INFO.push(`M-7 คิวรีตรวจก่อนลง (เลน): ใบ ${v[0]} · ผูก/settles ${v[1]} · clawback>0 ${v[2]} · code ผิดรูป ${v[3]} (ฐานหลัก/prod ต้อง 0 ทุกตัว — ผู้คุมรัน)`);
    eq(await n(`SELECT count(*)::int AS n FROM (SELECT "agentAccountId" FROM "AgentStatement" WHERE "status" <> 'VOID' AND "prevStatementId" IS NULL GROUP BY 1 HAVING count(*) > 1) x`), 0, "ใบแรกซ้ำ"); eq((await pool.query(AGENCY_STATEMENT_DRIFT_SQL, [null])).rows.length, 0, "S1 ทั้งฐาน");
  });
  await st("M-8", "[code] Prisma ประกาศคอลัมน์ (agency.prisma): AgentCommission.clawbackWhtSatang Int @default(0) · AgentStatement.prevStatementId String? · คอมเมนต์ SQL มือของ CHECK/partial", () => {
    const p = read("prisma/schema/agency.prisma"); ok(/clawbackWhtSatang\s+Int\s+@default\(0\)/.test(p), `${NB}: agency.prisma ไม่มี clawbackWhtSatang`); ok(/prevStatementId\s+String\?/.test(p), "ไม่มี prevStatementId String?");
    ok(/AgentStatement_prev_key/.test(p) && /AgentCommission_clawbackWht_check/.test(p), "ไม่มีคอมเมนต์ SQL มือ");
  });
  await st("M-9", "[db] ถอยด้วย migration ตามหลังบนฐานที่ยังไม่มีใบ (ใน tx ที่ย้อน): DROP INDEX unbilled/prev_key · DROP CONSTRAINT ×3 · DROP COLUMN ×2 ⇒ ผ่านทุกคำสั่ง", async () => {
    await needMig();
    const ck = (await q<{ n: string }>(`SELECT conname AS n FROM pg_constraint WHERE conrelid = '"AgentStatement"'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) ~ '(prevStatementId|issuedAt|voidedAt)'`)).map((r) => r.n);
    const codes = await codesC([`DROP INDEX "AgentLedgerEntry_unbilled_idx"`, `DROP INDEX "AgentStatement_prev_key"`, `ALTER TABLE "AgentCommission" DROP CONSTRAINT "AgentCommission_clawbackWht_check"`, ...ck.map((c) => `ALTER TABLE "AgentStatement" DROP CONSTRAINT "${c}"`),
      `ALTER TABLE "AgentCommission" DROP COLUMN "clawbackWhtSatang"`, `ALTER TABLE "AgentStatement" DROP COLUMN "prevStatementId"`]);
    eq(codes.filter(Boolean), [], `ถอยไม่ได้ ${fmt(codes)}`); ok(ck.length >= 2, `CHECK ใหม่ของ AgentStatement น้อยไป ${fmt(ck)}`);
  });
  await st("M-10", "[db] ตัวกันสมุดเดิม (ไม่แก้ trigger): ผูกแถวกับใบของบัญชีอื่น ⇒ 23001 · ผูกจาก NULL ⇒ ผ่าน · ย้ายจากใบที่ยังไม่ VOID ⇒ 23001 · ปลดหลังใบ VOID ⇒ ผ่าน (ใน tx ที่ย้อน)", async () => {
    await needMig(); const r1 = await seed("CNT", [["CHARGE", 1_000, "2026-10-05"]]); const own = rid("st"), other = rid("st");
    const codes = await codesC([await insQ("AgentStatement", fakeSt({ id: own, periodKey: `qc-o-${hex(3)}` })), await insQ("AgentStatement", fakeSt({ id: other, agentAccountId: ACC.OD, periodKey: `qc-x-${hex(3)}` })),
      [`UPDATE "AgentLedgerEntry" SET "statementId" = $1 WHERE id = $2`, [other, r1[0]]], [`UPDATE "AgentLedgerEntry" SET "statementId" = $1 WHERE id = $2`, [own, r1[0]]], [`UPDATE "AgentLedgerEntry" SET "statementId" = NULL WHERE id = $1`, [r1[0]]],
      [`UPDATE "AgentStatement" SET status = 'VOID', "voidedAt" = now() WHERE id = $1`, [own]], [`UPDATE "AgentLedgerEntry" SET "statementId" = NULL WHERE id = $1`, [r1[0]]]]);
    eq(codes.map((c) => c.split(":")[0]), ["", "", "23001", "", "23001", "", ""], `รหัส ${fmt(codes)}`);
  });

  // ═══════════════ P แกนบริสุทธิ์ ═══════════════
  section("P", "แกนบริสุทธิ์ agent-statement-core (งวด · วันครบ · บรรทัด · allocate · aging · เลข) — เลขคิดมือ §4");
  const TZ = "Asia/Bangkok";
  const per = (cycle: string, d: string) => { const r = R(C6("periodOf")(cycle, d)); return [r.periodKey, r.periodFrom, r.periodTo]; };
  await st("P-1", "[pure] periodOf ครึ่งเดือน: 1/15 ⇒ S:2026-11:1 (1–15) · 16/30 ⇒ S:2026-11:2 (16–30) · 31 ต.ค. ⇒ :2 (16–31) · ก.พ. 2570 ⇒ 16–28 · ก.พ. 2571 (อธิกสุรทิน) ⇒ 16–29", () => {
    eq([per(SEMI, "2026-11-01"), per(SEMI, "2026-11-15"), per(SEMI, "2026-11-16"), per(SEMI, "2026-11-30"), per(SEMI, "2026-10-31"), per(SEMI, "2027-02-20"), per(SEMI, "2028-02-29")],
      [["S:2026-11:1", "2026-11-01", "2026-11-15"], ["S:2026-11:1", "2026-11-01", "2026-11-15"], ["S:2026-11:2", "2026-11-16", "2026-11-30"], ["S:2026-11:2", "2026-11-16", "2026-11-30"], ["S:2026-10:2", "2026-10-16", "2026-10-31"], ["S:2027-02:2", "2027-02-16", "2027-02-28"], ["S:2028-02:2", "2028-02-16", "2028-02-29"]], "ครึ่งเดือน");
  });
  await st("P-2", "[pure] periodOf รายสัปดาห์ (จันทร์–อาทิตย์): จันทร์ 2 พ.ย. ⇒ W:2026-11-02 · อาทิตย์ 1 พ.ย. ⇒ W:2026-10-26 (ข้ามเดือน 26 ต.ค.–1 พ.ย.) · ศุกร์ 1 ม.ค. 2570 ⇒ W:2026-12-28 (ข้ามปี ถึง 2027-01-03)", () => {
    eq([per("WEEKLY", "2026-11-02"), per("WEEKLY", "2026-11-01"), per("WEEKLY", "2027-01-01")], [["W:2026-11-02", "2026-11-02", "2026-11-08"], ["W:2026-10-26", "2026-10-26", "2026-11-01"], ["W:2026-12-28", "2026-12-28", "2027-01-03"]], "รายสัปดาห์");
  });
  await st("P-3", "[pure] periodOf รายเดือน: 15 พ.ย. ⇒ M:2026-11 (1–30) · ก.พ. 2571 ⇒ 1–29 · ธ.ค. ⇒ 1–31", () => {
    eq([per("MONTHLY", "2026-11-15"), per("MONTHLY", "2028-02-10"), per("MONTHLY", "2026-12-31")], [["M:2026-11", "2026-11-01", "2026-11-30"], ["M:2028-02", "2028-02-01", "2028-02-29"], ["M:2026-12", "2026-12-01", "2026-12-31"]], "รายเดือน");
  });
  await st("P-4", "[pure] lastClosedPeriod(cycle, now, tz) — งวดล่าสุดที่ periodEnd ≤ now · periodEnd = 00:00 ไทยของวันถัดจาก periodTo: 16 พ.ย. 00:00:00.000 ไทย ⇒ S:2026-11:1 periodEnd 2026-11-15T17:00:00.000Z · 15 พ.ย. 23:59:59.999 ไทย ⇒ S:2026-10:2 · จันทร์ 9 พ.ย. 00:00 ⇒ W:2026-11-02 · 1 ธ.ค. 00:00 ⇒ M:2026-11", () => {
    const f = C6("lastClosedPeriod"); const g = (c: string, t: string) => { const r = R(f(c, new Date(t), TZ)); return [r.periodKey, r.periodTo, r.periodEnd instanceof Date ? r.periodEnd.toISOString() : String(r.periodEnd)]; };
    eq([g(SEMI, "2026-11-16T00:00:00.000+07:00"), g(SEMI, "2026-11-15T23:59:59.999+07:00"), g("WEEKLY", "2026-11-09T00:00:00+07:00"), g("MONTHLY", "2026-12-01T00:00:00+07:00")],
      [["S:2026-11:1", "2026-11-15", "2026-11-15T17:00:00.000Z"], ["S:2026-10:2", "2026-10-31", "2026-10-31T17:00:00.000Z"], ["W:2026-11-02", "2026-11-08", "2026-11-08T17:00:00.000Z"], ["M:2026-11", "2026-11-30", "2026-11-30T17:00:00.000Z"]], "งวดปิดล่าสุด");
  });
  await st("P-5", "[pure] parsePeriodKey: S:2026-11:2 ⇒ {cycle SEMI_MONTHLY_1_16, periodFrom 2026-11-16, periodTo 2026-11-30} · W:2026-10-26 ⇒ WEEKLY · M:2028-02 ⇒ ถึง 29 · ผิดรูป (S:2026-11:3 · W:2026-11-03 ไม่ใช่จันทร์ · M:2026-13 · '' · X:1) ⇒ null", () => {
    const f = C6("parsePeriodKey"); const g = (k0: string) => { const r = asRec(f(k0)); return r ? [r.cycle, r.periodFrom, r.periodTo] : null; };
    eq([g("S:2026-11:2"), g("W:2026-10-26"), g("M:2028-02")], [[SEMI, "2026-11-16", "2026-11-30"], ["WEEKLY", "2026-10-26", "2026-11-01"], ["MONTHLY", "2028-02-01", "2028-02-29"]], "ถูกรูป");
    eq(["S:2026-11:3", "W:2026-11-03", "M:2026-13", "", "X:1", "S:2026-11-1"].map(g), [null, null, null, null, null, null], "ผิดรูป");
  });
  await st("P-6", "[pure] dueOf(periodTo, termDays, tz) (OQ S1 สิ้นงวด + เทอม): 15 พ.ย. + 7/15/30 ⇒ 22 พ.ย./30 พ.ย./15 ธ.ค. · dueAt = 00:00 ไทยของวันถัดไป (30 พ.ย. ⇒ 2026-11-30T17:00:00.000Z) · 15 ก.พ. 2571 + 15 ⇒ 1 มี.ค. · 2570 ⇒ 2 มี.ค.", () => {
    const f = C6("dueOf"); const g = (d: string, n: number) => { const r = R(f(d, n, TZ)); return [r.dueDate, r.dueAt instanceof Date ? r.dueAt.toISOString() : String(r.dueAt)]; };
    eq([g("2026-11-15", 7), g("2026-11-15", 15), g("2026-11-15", 30), g("2028-02-15", 15), g("2027-02-15", 15)],
      [["2026-11-22", "2026-11-22T17:00:00.000Z"], ["2026-11-30", "2026-11-30T17:00:00.000Z"], ["2026-12-15", "2026-12-15T17:00:00.000Z"], ["2028-03-01", "2028-03-01T17:00:00.000Z"], ["2027-03-02", "2027-03-02T17:00:00.000Z"]], "วันครบ");
  });
  const lines = (rows: [string, number][], opening = 0) => { const r = R(C6("statementLinesOf")(rows.map(([kind, amountSatang]) => ({ kind, amountSatang })), opening)); return Object.fromEntries([...LINE_KEYS, "chargeSatang"].map((k0) => [k0, N(r[k0]) + 0])); };
  await st("P-7", "[pure] statementLinesOf ก (§4 ก · ภาพ 13ง): opening 0 · sales 10,170,000 · passThrough 1,140,000 · commission 1,525,500 · commissionVat 0 · wht 45,765 · cancelled −718,150 · adjustment 0 · other 0 · paidDuring 500,000 · total 8,612,115 · charge 9,112,115", () => {
    eq(lines(ROWS_K.map(([a, b]) => [a, b])), { openingSatang: 0, salesSatang: 10_170_000, passThroughSatang: 1_140_000, commissionSatang: 1_525_500, commissionVatSatang: 0, whtSatang: 45_765, cancelledSatang: -718_150, adjustmentSatang: 0, otherSatang: 0, paidDuringPeriodSatang: 500_000, totalSatang: 8_612_115, chargeSatang: 9_112_115 }, "ก");
  });
  await st("P-8", "[pure] statementLinesOf ชนิดอื่น (CC §I.3): COMMISSION_VAT −7,350 ⇒ commissionVat 7,350 · ADJUSTMENT ±⇒ adjustment · REFUND_TO_AGENT ⇒ other · WALLET_TOPUP ⇒ paidDuring · COMMISSION_CLAWBACK ⇒ cancelled · total ผ่านสูตร CHECK", () => {
    const rows: [string, number][] = [["CHARGE", 700_000], ["CHARGE_PASS_THROUGH", 120_000], ["COMMISSION_NETTED", -105_000], ["COMMISSION_VAT", -7_350], ["WHT_GROSSUP", 3_150], ["ADJUSTMENT", 10_000], ["ADJUSTMENT", -2_500], ["REFUND_TO_AGENT", 20_000], ["WALLET_TOPUP", -30_000], ["COMMISSION_CLAWBACK", 5_000], ["PAYMENT", -1_000]];
    eq(lines(rows, 4_000), oLines(rows, 4_000), "ชนิดอื่น");
  });
  await st("P-9", "[pure] statementLinesOf ข/ค (opening 8,612,115): ข total 299,075 charge 299,075 (sales 700,000 · cancelled −419,075 · paidDuring 8,612,115) · ค total 3,911,190", () => {
    const a = lines(rowsKh(8_612_115).map(([x, y]) => [x, y]), 8_612_115), b = lines(rowsKh(5_000_000).map(([x, y]) => [x, y]), 8_612_115);
    eq([a.openingSatang, a.salesSatang, a.passThroughSatang, a.commissionSatang, a.whtSatang, a.cancelledSatang, a.paidDuringPeriodSatang, a.totalSatang, a.chargeSatang, b.totalSatang, b.chargeSatang],
      [8_612_115, 700_000, 120_000, 105_000, 3_150, -419_075, 8_612_115, 299_075, 299_075, 3_911_190, 299_075], "ข/ค");
  });
  const alloc = (B: number, sts: [string, number][]) => asArr(C6("allocateStatements")(B, sts.map(([id, chargeSatang]) => ({ id, chargeSatang })))).map((r) => [String(r.id), N(r.allocSatang), N(r.paidSatang), String(r.status)]);
  // ORACLE-EDIT A1.6a1 o1 (มติรอบ 4 R1‴): ยกเลิก −419,075 ของการจองในใบ 1 ลด charge ใบ 1 ⇒ charge [8,693,040 · 718,150] · ไล่จากใบล่าสุด alloc = min(charge, ที่เหลือ)
  await st("P-10", "[pure] allocateStatements ข ณ 5 ธ.ค. (R1‴: B 299,075 · charge [8,693,040 · 718,150]) ⇒ ใบ 1 alloc 0 PAID paid 8,693,040 · ใบ 2 alloc 299,075 PARTIAL paid 419,075 · ลำดับผลตามอินพุต", () => {
    // B = (8,693,040 + 718,150) + (−500,000 −8,612,115) = 299,075 ⇒ ใบ 2 รับ 299,075 · ใบ 1 รับ 0
    eq(alloc(299_075, [["s1", 8_693_040], ["s2", 718_150]]), [["s1", 0, 8_693_040, "PAID"], ["s2", 299_075, 419_075, "PARTIAL"]], "ข");
  });
  await st("P-11", "[pure] allocateStatements ค ทุกขั้น (R1‴ · charge [8,693,040 · 718,150]): B 3,911,190 ⇒ ใบ 1 PARTIAL alloc 3,193,040 paid 5,500,000 · ใบ 2 ISSUED · จ่าย 3,612,115 (B 299,075) ⇒ ใบ 1 PAID · ใบ 2 PARTIAL paid 419,075 · จ่าย 3,700,000 (B 211,190) ⇒ ใบ 2 PARTIAL paid 506,960 · จ่าย 4,000,000 (B 0) ⇒ ทั้งสอง PAID", () => {
    // ค: B = 9,411,190 − 5,500,000 = 3,911,190 · ใบ 2 รับ 718,150 · ใบ 1 รับ 3,193,040 ⇒ paid 8,693,040 − 3,193,040 = 5,500,000
    const s0: [string, number][] = [["s1", 8_693_040], ["s2", 718_150]];
    eq([alloc(3_911_190, s0), alloc(299_075, s0), alloc(211_190, s0), alloc(0, s0)], [[["s1", 3_193_040, 5_500_000, "PARTIAL"], ["s2", 718_150, 0, "ISSUED"]], [["s1", 0, 8_693_040, "PAID"], ["s2", 299_075, 419_075, "PARTIAL"]],
      [["s1", 0, 8_693_040, "PAID"], ["s2", 211_190, 506_960, "PARTIAL"]], [["s1", 0, 8_693_040, "PAID"], ["s2", 0, 718_150, "PAID"]]], "ค");
  });
  await st("P-12", "[pure] allocateStatements charge 0 (ง · R1″ เครดิตไม่อยู่ใน charge): [0] B 0 ⇒ PAID paid 0 · [500 · 0] B 500 ⇒ ใบ 2 PAID paid 0 · ใบ 1 ISSUED · ก หลังออกใบ (B 8,612,115 · charge 9,112,115) ⇒ PARTIAL paid 500,000 (เงินรับในงวด — OA-6)", () => {
    eq([alloc(0, [["a", 0]]), alloc(500, [["a", 500], ["b", 0]]), alloc(8_612_115, [["k", 9_112_115]])], [[["a", 0, 0, "PAID"]], [["a", 500, 0, "ISSUED"], ["b", 0, 0, "PAID"]], [["k", 8_612_115, 500_000, "PARTIAL"]]], "ง");
  });
  await st("P-13", "[pure] agingOf ขอบวัน (dueDate 30 พ.ย. · ยอด 100): asOf 30 พ.ย. (0) ⇒ notDue · 1 ธ.ค. (1) ⇒ d1_30 · 30 ธ.ค. (30) ⇒ d1_30 · 31 ธ.ค. (31) ⇒ d31_60 · (60) ⇒ d31_60 · (61) ⇒ d61_90 · (90) ⇒ d61_90 · (91) ⇒ d90p", () => {
    const f = C6("agingOf"); const KS = ["notDue", "d1_30", "d31_60", "d61_90", "d90p"];
    const g = (days: number) => { const r = R(f([{ allocSatang: 100, dueDate: "2026-11-30" }], addDays("2026-11-30", days))); return KS.find((k0) => N(r[k0]) === 100) ?? `ไม่มีช่อง ${fmt(r)}`; };
    eq([0, 1, 30, 31, 60, 61, 90, 91].map(g), ["notDue", "d1_30", "d1_30", "d31_60", "d31_60", "d61_90", "d61_90", "d90p"], "ขอบ");
  });
  await st("P-14", "[pure] agingOf ค ณ 5 ธ.ค. (R1″): [{3,193,040 · 30 พ.ย.} · {718,150 · 15 ธ.ค.}] ⇒ notDue 718,150 · d1_30 3,193,040 · ช่องอื่น 0 · alloc 0 ไม่นับ", () => {
    const r = R(C6("agingOf")([{ allocSatang: 3_193_040, dueDate: "2026-11-30" }, { allocSatang: 718_150, dueDate: "2026-12-15" }, { allocSatang: 0, dueDate: "2026-10-01" }], "2026-12-05"));
    eq(["notDue", "d1_30", "d31_60", "d61_90", "d90p"].map((k0) => N(r[k0])), [718_150, 3_193_040, 0, 0, 0], "ค");
  });
  await st("P-15", "[pure] statementCodeOf(periodTo, agentCode, n) = ST-<YY พ.ศ.><MM ของ periodTo>-<code>-<n>: (2026-11-15, PTD, 1) ⇒ ST-6911-PTD-1 · (2027-01-03, AB-1, 12) ⇒ ST-7001-AB-1-12", () => {
    const f = C6("statementCodeOf"); eq([f("2026-11-15", "PTD", 1), f("2027-01-03", "AB-1", 12)], ["ST-6911-PTD-1", "ST-7001-AB-1-12"], "เลข");
  });
  await st("P-16", "[pure] ค่าคงที่ของ allocate (สุ่ม 200 ลำดับ · ยืนยัน/รับเงิน/ออกใบ ไม่มีเครดิตไม่ผูก): ผล = แบบอ้างอิง · Σ alloc = min(B, …) · ใบ PAID ไม่กลับเป็นค้าง · B ≤ Σ max(0, charge) · paid + alloc = max(0, charge)", () => {
    const f = C6("allocateStatements"); let seedR = 0x1606; const rnd = (n: number) => { seedR = (seedR * 1103515245 + 12345) & 0x7fffffff; return seedR % n; };
    for (let run = 0; run < 200; run++) {
      let bal = 0, unbilledCharge = 0; const sts: { id: string; charge: number }[] = []; const paidOnce = new Set<string>();
      for (let step = 0; step < 25; step++) {
        const op = rnd(4);
        if (op === 0) { bal += R0; unbilledCharge += R0; } else if (op === 1 && bal > 0) { const p = 1 + rnd(Math.max(1, bal)); bal -= p; }
        else if (op === 2 && unbilledCharge !== 0) { sts.push({ id: `r${run}s${sts.length}`, charge: unbilledCharge }); unbilledCharge = 0; } else { bal += 0; }
        const B = Math.max(0, bal - Math.max(0, unbilledCharge)); const got = asArr(f(B, sts.map((s) => ({ id: s.id, chargeSatang: s.charge })))); const exp = oAllocate(B, sts);
        ok(got.length === sts.length, `run ${run}: จำนวน`); const sumC = sts.reduce((a, s) => a + Math.max(0, s.charge), 0); ok(B <= sumC, `run ${run}: B ${B} > Σ ${sumC}`);
        for (const [i, e] of exp.entries()) { const g0 = got[i]!; ok(N(g0.allocSatang) === e.alloc && N(g0.paidSatang) === e.paid && g0.status === e.status, `run ${run} step ${step}: ${fmt(g0)} คาด ${fmt(e)}`);
          if (paidOnce.has(e.id)) ok(e.status === "PAID", `run ${run}: ใบ ${e.id} PAID แล้วกลับเป็น ${e.status}`); if (e.status === "PAID") paidOnce.add(e.id); }
      }
    }
  });

  // ORACLE-EDIT A1.6a1 รอบ 0c (มติรอบ 3 · OA-16 รับ · R1″): billedSatangOf(balanceSatang, openRows [{kind, amountSatang, bookingId}]) → number = รูปที่ 2 ของ R1″ (balance − Σ เดบิตเปิด) · charge ต่อใบตรวจที่ S4
  await st("P-17", "[pure] billedSatangOf (OA-16 · balance − Σ เดบิตเปิด): R1‴ ทิศ 1 ⇒ 0 · ทิศ 2 ⇒ 718,150 · ลำดับ A ⇒ 718,150 · ลำดับ B (+101,850 เปิด ⇒ 0 · ผูกแล้ว ⇒ 101,850) · ยกเลิกในใบเดียวกัน ⇒ 299,075 · ADJ ลบ = เครดิต · m-1 ⇒ 5,000,000 · m-2 ⇒ 200,000 · สุ่ม 300 ลำดับ (ยืนยัน/ยกเลิก ±/รับเงิน/ออกใบถัดไป (รวมผูกแถวยกเลิกก่อนชุด)/VOID/ปรับ ±): ผล = แบบอ้างอิง · สองรูปของ B เท่ากัน · B เพิ่มเฉพาะตอนออกใบ · ใบ PAID ไม่กลับเป็นค้าง (ยกเว้นหลัง VOID)", () => {
    const f = C6("billedSatangOf"); type Row = { kind: string; amountSatang: number; bookingId: string | null; statementId: string | null; statementStatus: string | null };
    const cs = (b: string, st0: string | null = null, ss: string | null = null): Row[] => [["CHARGE", 700_000], ["CHARGE_PASS_THROUGH", 120_000], ["COMMISSION_NETTED", -105_000], ["WHT_GROSSUP", 3_150]].map(([kind, a0]) => ({ kind: String(kind), amountSatang: Number(a0), bookingId: b, statementId: st0, statementStatus: ss }));
    const row = (kind: string, a0: number, b0: string | null, st0: string | null = null, ss: string | null = null): Row => ({ kind, amountSatang: a0, bookingId: b0, statementId: st0, statementStatus: ss });
    // ORACLE-EDIT o1 (R1‴ · OA-16 แก้นิยามอินพุต ไม่เปลี่ยนรูป): openRows = แถวเปิด ∪ แถว CANCELLATION ≤ 0 (ผูกที่ใดก็ได้) ของการจองที่ชุด CHARGE ยังเปิด (กรณี m-2)
    const callF = (rows: Row[]) => { const bal = rows.reduce((x, r) => x + r.amountSatang, 0); const op = (r: Row) => r.statementId === null || r.statementStatus === "DRAFT";
      const openCs = new Set(rows.filter((r) => r.kind === "CHARGE" && op(r)).map((r) => r.bookingId)); return N(f(bal, rows.filter((r) => op(r) || (r.kind === "CANCELLATION" && r.amountSatang <= 0 && openCs.has(r.bookingId))).map(({ kind, amountSatang, bookingId }) => ({ kind, amountSatang, bookingId })))); };
    const cases = [[...cs("b1", "S1", "ISSUED"), row("CANCELLATION", -R0, "b1"), ...cs("b2")], [...cs("b1", "S1", "ISSUED"), ...cs("b2"), row("CANCELLATION", -R0, "b2")],
      [...cs("b1", "S1", "PAID"), row("CANCELLATION", -R0, "b1", "S2", "ISSUED"), ...cs("b2", "S2", "ISSUED")],
      [...cs("b1", "S1", "PAID"), row("PAYMENT", -R0, null), row("CANCELLATION", 101_850, "b1")], [...cs("b1", "S1", "PAID"), row("PAYMENT", -R0, null, "S2", "ISSUED"), row("CANCELLATION", 101_850, "b1", "S2", "ISSUED")],
      [...cs("b1", "S1", "ISSUED"), row("CANCELLATION", -419_075, "b1", "S1", "ISSUED")], [...cs("b1", "S1", "ISSUED"), row("ADJUSTMENT", -200, null)],
      [row("CHARGE", 5_000_000, "bX", "S1", "ISSUED"), row("CHARGE", 5_000_000, "bY", "S2", "PAID"), row("CANCELLATION", -5_000_000, "bY")], // m-1
      [row("CHARGE", 200_000, "ba", "S1", "ISSUED"), row("CANCELLATION", -100_000, "bb", "S1", "ISSUED"), row("CHARGE", 500_000, "bb")]]; // m-2
    // R1‴ คิดมือ: ทิศ 1 charge S1 0 ⇒ 0 · ทิศ 2 ⇒ 718,150 · A: S1 0 S2 718,150 ⇒ 718,150 · B: เดบิตเปิด +101,850 ⇒ 0 / ผูก ⇒ 101,850 · ใบเดียวกัน 299,075 · ADJ −200 เครดิต · m-1: S2 = 5,000,000 − 5,000,000 = 0 ⇒ B 5,000,000 (อยู่ใบ 1) · m-2: ยกเลิกอยู่กับชุด bb ที่เปิด ⇒ S1 200,000 · B 200,000
    const want = [0, R0, R0, 0, 101_850, 299_075, R0 - 200, 5_000_000, 200_000];
    eq(cases.map(callF), want, "เลขคิดมือ"); eq(cases.map((c) => oR2(c).billed), want, "แบบอ้างอิง (ตัวควบคุมภายใน)");
    eq([oR2(cases[2]!).charge, oR2(cases[4]!).charge, oR2(cases[7]!).charge, oR2(cases[8]!).charge], [{ S1: 0, S2: R0 }, { S1: R0, S2: 101_850 }, { S1: 5_000_000, S2: 0 }, { S1: 200_000 }], "charge ลำดับ A/B/m-1/m-2 (แบบอ้างอิง)");
    let sd = 0x16a1; const rnd = (n: number) => { sd = (sd * 1103515245 + 12345) & 0x7fffffff; return sd % n; };
    for (let run = 0; run < 300; run++) {
      const rows: Row[] = []; const sts: string[] = []; const live: string[] = []; let bal = 0; let paidSet = new Set<string>();
      const state = () => { const o = oR2(rows); ok(o.billed === o.billed2, `run ${run}: B สองรูปไม่เท่ากัน ${o.billed} ${o.billed2}`); const got = callF(rows);
        ok(got === o.billed, `run ${run}: billed ${got} คาด ${o.billed}`);
        const al = oAllocate(o.billed, sts.map((id) => ({ id, charge: o.charge[id] ?? 0 }))); return { B: o.billed, al }; };
      let prev = state();
      for (let step = 0; step < 30; step++) {
        const op = rnd(7); let kind0 = "x";
        if (op === 0) { const b = `r${run}b${step}`; for (const r of cs(b)) { rows.push(r); bal += r.amountSatang; } live.push(b); kind0 = "confirm"; }
        else if (op === 1 && live.length) { const b = live.splice(rnd(live.length), 1)[0]!; const a = [-R0, -419_075, 101_850][rnd(3)]!; rows.push(row("CANCELLATION", a, b)); bal += a; kind0 = "cancel"; }
        else if (op === 2 && bal > 0) { const a = -(1 + rnd(bal)); rows.push(row("PAYMENT", a, null)); bal += a; kind0 = "pay"; }
        else if (op === 3 || op === 6) { const open = rows.filter((r) => r.statementId === null); if (open.length) { let k = 1 + rnd(open.length); while (k < open.length && CHARGE_KINDS.includes(open[k]!.kind) && open[k]!.kind !== "CHARGE") k++;
          const id = `r${run}S${sts.length + 1}`; sts.push(id); for (const r of open.slice(0, k)) { r.statementId = id; r.statementStatus = "ISSUED"; }
          if (op === 6) { const late = open.slice(k).filter((r) => r.kind === "CANCELLATION" && r.amountSatang <= 0); if (late.length) { const r = late[rnd(late.length)]!; r.statementId = id; r.statementStatus = "ISSUED"; } } // m-2: แถวยกเลิกผูกก่อนชุดของมัน
          kind0 = "issue"; } }
        else if (op === 4 && sts.length) { const id = sts.pop()!; for (const r of rows) if (r.statementId === id) { r.statementId = null; r.statementStatus = null; } kind0 = "void"; }
        else if (op === 5) { const a = rnd(2) ? 20_000 : -20_000; rows.push(row("ADJUSTMENT", a, null)); bal += a; kind0 = "adj"; }
        const now = state(); if (kind0 !== "issue") ok(now.B <= prev.B, `run ${run} step ${step} ${kind0}: B เพิ่ม ${prev.B} → ${now.B} โดยไม่ได้ออกใบ`);
        if (kind0 === "void") paidSet = new Set(); for (const a of now.al) { if (paidSet.has(a.id)) ok(a.status === "PAID", `run ${run} step ${step} ${kind0}: ใบ ${a.id} PAID แล้วกลับเป็น ${a.status}`); if (a.status === "PAID") paidSet.add(a.id); }
        prev = now;
      }
    }
  });

  // ═══════════════ G สร้าง ═══════════════  // ═══════════════ G สร้าง ═══════════════
  section("G", "generateStatement — ยอดสะสม · ผูกแถว · งวด · ปฏิเสธไม่เขียน");
  await st("G-1", "[service] ก (PTD · แถว 1–15 พ.ย.) สร้าง S:2026-11:1 ณ 5 ธ.ค. ⇒ created true · empty false · code ST-6911-PTD-1 · DRAFT version 0 · ช่องตาม §4 ก ทุกช่อง (total 8,612,115) · opening 0 · prevStatementId null · periodFrom/To 2026-11-01/15 · dueAt 2026-11-30T17:00Z · whtCertSatang null · receiveUnitId หน่วย A · issuedAt null", async () => {
    needSvc(); await needMig(); await seedK("PTD"); const v = V(await gen("PTD", "S:2026-11:1"), "สร้าง"); eq([v.created, v.empty, v.code], [true, false, "ST-6911-PTD-1"], "ผล"); const s = await stRow(v.statementId); FX.k1 = v.statementId;
    eq([s.code, s.status, N(s.version), s.pf, s.pt, s.due, s.prevStatementId, s.whtCertSatang, s.receiveUnitId, s.issuedAt, s.periodKey], ["ST-6911-PTD-1", "DRAFT", 0, "2026-11-01", "2026-11-15", "2026-11-30T17:00:00.000Z", null, null, uA, null, "S:2026-11:1"], "หัวใบ");
    eq(Object.fromEntries(LINE_KEYS.map((k0) => [k0, N(s[k0])])), Object.fromEntries(LINE_KEYS.map((k0) => [k0, oLines(ROWS_K.map(([a, b]) => [a, b]))[k0]])), "บรรทัด §4 ก");
  });
  await st("G-2", "[service] ก ผูกแถวทั้ง 42 แถวของงวด (statementId = ใบ) · ไม่มีแถวไม่ผูกเหลือ · S1 S2 S3 S5 เขียว", async () => {
    needSvc(); ok(FX.k1, "G-1 ยังไม่ผ่าน"); eq([(await boundOf(FX.k1)).length, await unboundSum("PTD")], [42, 0], "ผูก"); eq(await invViol([tA]), [], "ค่าคงที่");
  });
  await st("G-3", "[service] สร้างซ้ำงวดเดิมขณะ DRAFT ⇒ created false · statementId เดิม · ไม่มีใบ/ตัวนับเพิ่ม (ซ้ำต้องมาก่อน PREV_DRAFT — OA-4)", async () => {
    needSvc(); ok(FX.k1, "G-1 ยังไม่ผ่าน"); const s0 = await snapW("PTD"); const v = V(await gen("PTD", "S:2026-11:1"), "ซ้ำ"); eq([v.created, v.statementId, v.code], [false, FX.k1, "ST-6911-PTD-1"], "ใบเดิม"); eq(await snapW("PTD"), s0, "ไม่เขียน");
  });
  await st("G-4", "[service] ออกใบ ก ณ 5 ธ.ค. ⇒ ISSUED→แคชตามการกระจาย: status PARTIAL · paidSatang 500,000 (เงินรับในงวด) · issuedAt = 5 ธ.ค. · version 1 · ผล {code status dueAt version replayed false warnings ∋ DUE_PASSED} · R3: whtCertSatang null · ไม่มีแถว WHT_GROSSUP ที่ตั้ง settledAt · ไม่มีคำเตือน WHT", async () => {
    needSvc(); ok(FX.k1, "G-1 ยังไม่ผ่าน"); const v = V(await issue(FX.k1), "ออก"); const s = await stRow(FX.k1);
    eq([v.code, v.status, N(v.version), v.replayed, new Date(String(v.dueAt)).toISOString()], ["ST-6911-PTD-1", "PARTIAL", 1, false, "2026-11-30T17:00:00.000Z"], "ผล"); ok(wcodes(v).includes("DUE_PASSED"), `คำเตือน ${fmt(v.warnings)}`);
    ok(!/WHT_/.test(fmt(v.warnings)), `คำเตือน WHT (R3) ${fmt(v.warnings)}`);
    eq([s.status, N(s.paidSatang), s.iss, N(s.version), s.whtCertSatang], ["PARTIAL", 500_000, NOWD.toISOString(), 1, null], "แถวใบ"); eq((await boundOf(FX.k1)).filter((r) => r.settledAt !== null).length, 0, "settledAt (R3)");
  });
  await st("G-5", "[service] ข (PTD · แถว 16–30 พ.ย.: ยกเลิก 50% −419,075 · ยืนยันใหม่ 4 แถว · จ่าย −8,612,115) สร้าง S:2026-11:2 ⇒ ST-6911-PTD-2 · opening 8,612,115 · prevStatementId = ใบ 1 · sales 700,000 · pt 120,000 · commission 105,000 · wht 3,150 · cancelled −419,075 · paidDuring 8,612,115 · total 299,075 · dueAt 2026-12-15T17:00Z · ผูก 6 แถว", async () => {
    needSvc(); ok(FX.k1, "G-1 ยังไม่ผ่าน"); await seed("PTD", rowsKh(8_612_115, await cxB2("PTD"))); const v = V(await gen("PTD", "S:2026-11:2"), "สร้าง"); const s = await stRow(v.statementId); FX.k2 = v.statementId;
    eq([v.created, s.code, s.prevStatementId, s.pf, s.pt, s.due, (await boundOf(v.statementId)).length], [true, "ST-6911-PTD-2", FX.k1, "2026-11-16", "2026-11-30", "2026-12-15T17:00:00.000Z", 6], "หัวใบ");
    eq(Object.fromEntries(LINE_KEYS.map((k0) => [k0, N(s[k0])])), Object.fromEntries(LINE_KEYS.map((k0) => [k0, oLines(rowsKh(8_612_115).map(([a, b]) => [a, b]), 8_612_115)[k0]])), "บรรทัด §4 ข"); eq(await invViol([tA]), [], "S1–S5");
  });
  await st("G-6", "[service] ออกใบ ข ณ 5 ธ.ค. ⇒ แคช (R1″): ใบ 2 PARTIAL paid 419,075 (charge 718,150 · B 299,075) · ใบ 1 PAID paid 8,693,040 (R1‴: ยกเลิก −419,075 ลด charge ใบ 1) · ไม่มี DUE_PASSED · agentOverdueOfTx: 5 ธ.ค. false · ที่ dueAt พอดี (16 ธ.ค. 00:00 ไทย) false · +1 ms true (dueAt < now)", async () => {
    needSvc(); ok(FX.k2, "G-5 ยังไม่ผ่าน"); const v = V(await issue(FX.k2), "ออก"); ok(!wcodes(v).includes("DUE_PASSED"), `คำเตือน ${fmt(v.warnings)}`);
    eq([await cache(FX.k2), await cache(FX.k1)], [["PARTIAL", 419_075], ["PAID", 8_693_040]], "แคช (R1‴: charge [8,693,040 · 718,150] · B 299,075)"); const due = new Date("2026-12-15T17:00:00.000Z");
    eq([await overdue("PTD", NOWD), await overdue("PTD", due), await overdue("PTD", new Date(due.getTime() + 1))], [false, false, true], "ค้างเกินกำหนด"); eq(await s4("PTD"), [], "S4");
  });
  await st("G-7", "[service] ค (PTC · จ่าย 5,000,000 แทน) ⇒ ใบ 2 total 3,911,190 · หลังออก (R1‴): ใบ 1 PARTIAL paid 5,500,000 · ใบ 2 ISSUED · ค้างเกินกำหนด 5 ธ.ค. true (ใบ 1 ครบ 30 พ.ย. ค้าง 3,193,040)", async () => {
    needSvc(); await needMig(); await seedK("PTC"); const s1 = await genIssue("PTC", "S:2026-11:1"); await seed("PTC", rowsKh(5_000_000, await cxB2("PTC"))); const s2 = await genIssue("PTC", "S:2026-11:2"); FX.c = { s1, s2 };
    eq([N((await stRow(s2)).totalSatang), await cache(s1), await cache(s2), await overdue("PTC", NOWD)], [3_911_190, ["PARTIAL", 5_500_000], ["ISSUED", 0], true], "ค (R1‴)"); eq(await s4("PTC"), [], "S4");
  });
  await st("G-8", "[service] CREDIT ไม่มีแถวในงวด (EMP) ⇒ ok · empty true · created false · statementId null · ไม่มีใบ/ตัวนับเพิ่ม", async () => {
    needSvc(); const s0 = await snapW("EMP"); const v = V(await gen("EMP", "S:2026-11:1"), "ว่าง"); eq([v.empty, v.created, v.statementId ?? null], [true, false, null], "ผล"); eq(await snapW("EMP"), s0, "ไม่เขียน");
  });
  await st("G-9", "[service] ง: PAY_NOW (ชุด +718,150 แล้วรับ −718,150) และ WALLET (เติม −1,000,000 + ยืนยัน) ⇒ STATE_CONFLICT NOT_CREDIT_METHOD · ไม่มีการเขียนใด", async () => {
    needSvc(); await seed("PN", [...CHARGE_SET4("2026-11-05"), ["PAYMENT", -R0, "2026-11-05"]]); await seed("WL", [["WALLET_TOPUP", -1_000_000, "2026-11-03"], ...CHARGE_SET4("2026-11-05")]);
    for (const k of ["PN", "WL"]) { const s0 = await snapW(k); codeR(await gen(k, "S:2026-11:1"), "STATE_CONFLICT", k, "NOT_CREDIT_METHOD"); eq(await snapW(k), s0, `${k} ไม่เขียน`); }
  });
  await st("G-10", "[service] บัญชี PENDING (มีแถว CREDIT) ⇒ STATE_CONFLICT ACCOUNT_NOT_ACTIVE · ไม่เขียน", async () => {
    needSvc(); await seed("PEN", CHARGE_SET4("2026-11-05")); const s0 = await snapW("PEN"); codeR(await gen("PEN", "S:2026-11:1"), "STATE_CONFLICT", "PENDING", "ACCOUNT_NOT_ACTIVE"); eq(await snapW("PEN"), s0, "ไม่เขียน");
  });
  await st("G-11", "[service] งวดยังไม่ปิด (S:2026-12:1 ณ 10 ธ.ค.) ⇒ VALIDATION PERIOD_OPEN · periodKey ผิดรูป (S:2026-11:3 · W:2026-11-03 · M:2026-13 · 'x') ⇒ VALIDATION PERIOD_KEY · ไม่เขียน", async () => {
    needSvc(); await seed("DEF", CHARGE_SET4("2026-11-20")); const s0 = await snapW("DEF");
    codeR(await gen("DEF", "S:2026-12:1", { now: BKK("2026-12-10") }), "VALIDATION", "งวดเปิด", "PERIOD_OPEN"); for (const k0 of ["S:2026-11:3", "W:2026-11-03", "M:2026-13", "x"]) codeR(await gen("DEF", k0), "VALIDATION", k0, "PERIOD_KEY"); eq(await snapW("DEF"), s0, "ไม่เขียน");
  });
  await st("G-12", "[service] ไม่ส่ง periodKey ⇒ งวดล่าสุดที่ปิดตาม A15 (ครึ่งเดือน ณ 5 ธ.ค. ⇒ S:2026-11:2) · ผูกแถว 20 พ.ย.", async () => {
    needSvc(); const v = V(await gen("DEF"), "ไม่ส่งงวด"); const s = await stRow(v.statementId); eq([v.created, s.periodKey, s.pf, s.pt, N(s.totalSatang)], [true, "S:2026-11:2", "2026-11-16", "2026-11-30", R0], "งวดเริ่มต้น");
  });
  await st("G-13", "[service] R2 PREV_DRAFT: ใบล่าสุดยังเป็นร่าง (S:2026-11:1) ⇒ สร้าง :2 ⇒ STATE_CONFLICT PREV_DRAFT ไม่เขียน · VOID ร่าง ⇒ สร้าง :2 กวาดแถวทั้งสองงวด (opening 0 · prev null · total = Σ ทั้งหมด · periodFrom 16 พ.ย.) · S1–S5", async () => {
    needSvc(); await needMig(); await seed("PDR", [["CHARGE", 100_000, "2026-11-05"], ["CHARGE", 40_000, "2026-11-20"]]); const d = V(await gen("PDR", "S:2026-11:1"), "ร่าง 1"); const s0 = await snapW("PDR");
    codeR(await gen("PDR", "S:2026-11:2"), "STATE_CONFLICT", "PREV_DRAFT", "PREV_DRAFT"); eq(await snapW("PDR"), s0, "ไม่เขียน");
    V(await voidSt(d.statementId), "VOID ร่าง"); const v = V(await gen("PDR", "S:2026-11:2"), "สร้าง :2"); const s = await stRow(v.statementId);
    eq([N(s.openingSatang), s.prevStatementId, N(s.totalSatang), s.pf, (await boundOf(v.statementId)).length], [0, null, 140_000, "2026-11-16", 2], "กวาด"); eq(await invViol([tA]), [], "ค่าคงที่");
  });
  await st("G-14", "[service] เปลี่ยนรอบ MONTHLY → WEEKLY (m-3 · R9): M:2026-10 ออกแล้ว · ตั้ง WEEKLY · W:2026-10-19 (periodTo 25 ต.ค. ≤ 31 ต.ค.) ⇒ VALIDATION PERIOD_BEFORE_LAST ไม่เขียน · W:2026-10-26 ⇒ periodFrom 2026-11-01 = periodTo (ไม่ซ้อน) · ผูกเฉพาะแถว 1 พ.ย.", async () => {
    needSvc(); await needMig(); await seed("MIX", [["CHARGE", 10_000, "2026-10-10"], ["CHARGE", 20_000, "2026-11-01"], ["CHARGE", 40_000, "2026-11-03"]]); await genIssue("MIX", "M:2026-10");
    await setV(tA, [agentSet(ACC.MIX!, "agency.money.statementCycle", "WEEKLY")]); const s0 = await snapW("MIX");
    codeR(await gen("MIX", "W:2026-10-19"), "VALIDATION", "ก่อนใบล่าสุด", "PERIOD_BEFORE_LAST"); eq(await snapW("MIX"), s0, "ไม่เขียน");
    const v = V(await gen("MIX", "W:2026-10-26"), "W:2026-10-26"); const s = await stRow(v.statementId); eq([s.pf, s.pt, N(s.totalSatang), N(s.openingSatang)], ["2026-11-01", "2026-11-01", 30_000, 10_000], "ไม่ซ้อน");
  });
  await st("G-15", "[service] ขอบเวลาไทย (m-2 · ข้อ 9): แถว 15 พ.ย. 23:59:59.999 ไทย (16:59:59.999Z) อยู่ :1 · 16 พ.ย. 00:00:00.000 ไทย อยู่ :2 · ช่อง DATE ในฐาน = วันไทย (ไม่เลื่อน)", async () => {
    needSvc(); await needMig(); const r = await seed("EDGE", [["CHARGE", 1_111, new Date("2026-11-15T16:59:59.999Z")], ["CHARGE", 2_222, new Date("2026-11-15T17:00:00.000Z")]]);
    const s1 = await genIssue("EDGE", "S:2026-11:1"); const v = V(await gen("EDGE", "S:2026-11:2"), ":2"); const a = await stRow(s1), b = await stRow(v.statementId);
    eq([(await boundOf(s1)).map((x) => x.id), (await boundOf(v.statementId)).map((x) => x.id), a.pf, a.pt, b.pf, b.pt], [[r[0]], [r[1]], "2026-11-01", "2026-11-15", "2026-11-16", "2026-11-30"], "ขอบ");
  });
  await st("G-16", "[service] จ แถวตกค้าง: แถว createdAt 15 พ.ย. 23:59 ที่ commit หลังสร้างใบ 1 ⇒ ใบ 1 ไม่เปลี่ยน (ยอดตรึง) · ไปอยู่ใบ 2 (createdAt < periodEnd ใบ 2) · S2 S5 เขียวตลอด", async () => {
    needSvc(); await needMig(); await seed("LATE", [["CHARGE", 50_000, "2026-11-10"]]); const s1 = await genIssue("LATE", "S:2026-11:1"); const t1 = N((await stRow(s1)).totalSatang);
    const late = await seed("LATE", [["CHARGE", 7_000, new Date("2026-11-15T16:59:00.000Z")]]); eq(await invViol([tA]), [], "ค่าคงที่หลังแถวตกค้าง");
    const v = V(await gen("LATE", "S:2026-11:2"), ":2"); eq([N((await stRow(s1)).totalSatang), t1, (await boundOf(v.statementId)).map((x) => x.id), N((await stRow(v.statementId)).totalSatang)], [50_000, 50_000, late, 57_000], "ตกค้าง");
  });
  await st("G-17", "[service] ง ยอดใบติดลบ/ไม่มีหนี้: NEG (รับ −1,000,000 + CHARGE 300,000) ⇒ total −700,000 สร้างได้ · ออกแล้ว PAID ทันที paid 300,000 · ADJ (ADJUSTMENT −50,000 อย่างเดียว) ⇒ total −50,000 · ออก ⇒ PAID paid 0", async () => {
    needSvc(); await needMig(); await seed("NEG", [["PAYMENT", -1_000_000, "2026-11-03"], ["CHARGE", 300_000, "2026-11-04"]]); await seed("ADJ", [["ADJUSTMENT", -50_000, "2026-11-04"]]);
    const a = await genIssue("NEG", "S:2026-11:1"), b = await genIssue("ADJ", "S:2026-11:1"); eq([N((await stRow(a)).totalSatang), await cache(a), N((await stRow(b)).totalSatang), await cache(b)], [-700_000, ["PAID", 300_000], -50_000, ["PAID", 0]], "ง");
  });
  await st("G-18", "[db] ตัวนับเลข ST: SellCounter series 'ST:PTD' period '6911' seq = 2 (หลัง ก ข) · ไม่มี series ST อื่นของ PTD", async () => {
    needSvc(); ok(FX.k2, "G-5 ยังไม่ผ่าน"); eq((await q<Rec>(`SELECT series, period, seq FROM "SellCounter" WHERE "tenantId" = $1 AND series LIKE 'ST:PTD%'`, [tA])).map((r) => [r.series, r.period, N(r.seq)]), [["ST:PTD", "6911", 2]], "ตัวนับ");
  });
  await st("G-19", "[service] แยกร้าน/สิทธิ์: บัญชีร้าน B ด้วย ctx ร้าน A ⇒ ผลเท่ากับ id ไม่มีทุกไบต์ (NOT_FOUND) · ผู้กระทำ AGENT ⇒ FORBIDDEN · ไม่เขียน", async () => {
    needSvc(); await seed("BB", CHARGE_SET4("2026-11-05"), tB); const x = await gen("", "S:2026-11:1", { acc: ACC.BB }), y = await gen("", "S:2026-11:1", { acc: rid("ghost") });
    codeR(x, "NOT_FOUND", "ร้าน B"); eq(JSON.stringify(x), JSON.stringify(y), "ข้อความเดียว"); const s0 = await snapW("DEF");
    codeR(await call(T("generateStatement"), sctx({ actor: { kind: "AGENT", agentAccountId: ACC.DEF, agentUserId: "agu_qc" } }), { agentAccountId: ACC.DEF, periodKey: "S:2026-11:1" }), "FORBIDDEN", "AGENT"); eq(await snapW("DEF"), s0, "ไม่เขียน");
  });

  // ═══════════════ I ออก ═══════════════
  section("I", "issueStatement — CAS · replay · ปฏิเสธไม่เขียน");
  await st("I-1", "[service] รุ่นผิด (expectedVersion + 1) บนร่าง ⇒ STATE_CONFLICT STALE · ไม่เขียน", async () => {
    needSvc(); await seed("CNT", [["CHARGE", 9_000, "2026-11-20"]]); const v = V(await gen("CNT", "S:2026-11:2"), "สร้าง"); FX.cnt = v.statementId; const s0 = await snapW("CNT");
    codeR(await issue(v.statementId, { version: N((await stRow(v.statementId)).version) + 1 }), "STATE_CONFLICT", "รุ่นผิด", "STALE"); eq(await snapW("CNT"), s0, "ไม่เขียน");
  });
  await st("I-2", "[service] ออกแล้วออกซ้ำด้วยรุ่นเดิม (ก่อนออก) ⇒ ok replayed true · issuedAt/version ไม่เปลี่ยน · ไม่มี audit เพิ่ม", async () => {
    needSvc(); ok(FX.cnt, "I-1 ยังไม่ผ่าน"); const v0 = N((await stRow(FX.cnt)).version); V(await issue(FX.cnt), "ออก"); const s0 = await snapW("CNT");
    const r = V(await issue(FX.cnt, { version: v0 }), "ซ้ำ"); eq([r.replayed, N(r.version)], [true, v0 + 1], "replay"); eq(await snapW("CNT"), s0, "ไม่เขียน");
  });
  await st("I-3", "[service] ออกใบ VOID ⇒ STATE_CONFLICT NOT_DRAFT · ไม่เขียน · id ไม่มี ⇒ NOT_FOUND", async () => {
    needSvc(); await seed("VK", [["CHARGE", 3_000, "2026-11-05"]]); const id = V(await gen("VK", "S:2026-11:1"), "สร้าง").statementId; V(await voidSt(id), "VOID ร่าง"); const s0 = await snapW("VK");
    codeR(await issue(id), "STATE_CONFLICT", "VOID", "NOT_DRAFT"); eq(await snapW("VK"), s0, "ไม่เขียน"); codeR(await call(T("issueStatement"), sctx(), { statementId: rid("ghost"), expectedVersion: 0 }), "NOT_FOUND", "ไม่มี");
  });

  // ═══════════════ V VOID ═══════════════
  section("V", "voidStatement — เฉพาะใบล่าสุดที่ยังไม่มีรับชำระ · ปลดแล้วสร้างใหม่ได้");
  await st("V-1", "[service] VOID ใบที่ออกแล้ว (VDT · ไม่มีเงินรับ) ⇒ {status VOID · unbound = จำนวนแถว · replayed false} · voidedAt · แถวทั้งหมด statementId null · VOID ซ้ำรุ่นเดิม ⇒ replayed true ไม่เขียน", async () => {
    needSvc(); await needMig(); await seed("VDT", [...CHARGE_SET4("2026-11-05"), ...CHARGE_SET4("2026-11-06")]); const id = await genIssue("VDT", "S:2026-11:1"); const ver = N((await stRow(id)).version);
    const v = V(await voidSt(id), "VOID"); const s = await stRow(id); eq([v.status, N(v.unbound), v.replayed, s.status, s.voidedAt !== null, (await boundOf(id)).length], ["VOID", 8, false, "VOID", true, 0], "VOID");
    const s0 = await snapW("VDT"); eq(V(await voidSt(id, { version: ver }), "ซ้ำ").replayed, true, "replay"); eq(await snapW("VDT"), s0, "ไม่เขียน"); FX.vdt = id;
  });
  await st("V-2", "[service] สร้างงวดเดิมใหม่หลัง VOID ⇒ ใบใหม่ยอดเท่าเดิม (total 1,436,300) · code ST-6911-<code>-2 (ตัวนับไม่ย้อน) · prev null", async () => {
    needSvc(); ok(FX.vdt, "V-1 ยังไม่ผ่าน"); const v = V(await gen("VDT", "S:2026-11:1"), "สร้างใหม่"); const s = await stRow(v.statementId);
    eq([v.created, N(s.totalSatang), s.code, s.prevStatementId, (await boundOf(v.statementId)).length], [true, 2 * R0, `ST-6911-${CODE.VDT}-2`, null, 8], "สร้างใหม่"); V(await issue(v.statementId), "ออก"); FX.vdt2 = v.statementId;
  });
  await st("V-3", "[service] VOID ใบที่ไม่ใช่ล่าสุด ⇒ STATE_CONFLICT NOT_LATEST · ไม่เขียน", async () => {
    needSvc(); ok(FX.vdt2, "V-2 ยังไม่ผ่าน"); await seed("VDT", [["CHARGE", 5_000, "2026-11-20"]]); await genIssue("VDT", "S:2026-11:2"); const s0 = await snapW("VDT");
    codeR(await voidSt(FX.vdt2), "STATE_CONFLICT", "ไม่ใช่ล่าสุด", "NOT_LATEST"); eq(await snapW("VDT"), s0, "ไม่เขียน");
  });
  await st("V-4", "[service] VOID ใบล่าสุดที่มีเงินรับหลังออก (recordAgentReceipt 100,000 · แคชยังไม่ refresh) ⇒ STATE_CONFLICT HAS_PAYMENTS (คำนวณใต้ 2f ไม่เชื่อแคช) · ไม่เขียน", async () => {
    needSvc(); await needMig(); await seed("VHP", CHARGE_SET4("2026-11-05")); const id = await genIssue("VHP", "S:2026-11:1"); ok((await receipt("VHP", 100_000)).ok === true, "รับเงิน");
    FX.vhp = id; const s0 = await snapW("VHP"); codeR(await voidSt(id), "STATE_CONFLICT", "มีรับชำระ", "HAS_PAYMENTS"); eq(await snapW("VHP"), s0, "ไม่เขียน");
  });
  await st("V-5", "[service] reason ว่าง / 121 ตัว ⇒ VALIDATION · รุ่นผิด ⇒ STATE_CONFLICT STALE · ไม่เขียน", async () => {
    needSvc(); await seed("VK", [["CHARGE", 4_000, "2026-11-20"]]); const id = V(await gen("VK", "S:2026-11:2"), "สร้าง").statementId; const s0 = await snapW("VK");
    for (const r0 of ["", "ก".repeat(121)]) codeR(await voidSt(id, { reason: r0 }), "VALIDATION", `reason ${r0.length}`); codeR(await voidSt(id, { version: N((await stRow(id)).version) + 1 }), "STATE_CONFLICT", "รุ่น", "STALE"); eq(await snapW("VK"), s0, "ไม่เขียน");
  });
  // ORACLE-EDIT A1.6a1 รอบ 0c (มติรอบ 3 · OA-7 แก้): HAS_PAYMENTS = PAYMENT/WALLET_TOPUP ที่ seq > lastSeq ของใบเท่านั้น
  await st("V-6", "[service] OA-7 ใหม่: VOID ใบ ก (VQ · เงินรับในงวด 500,000 ผูกใบ ⇒ แคช PARTIAL paid 500,000) ⇒ ok VOID · ปลด 42 แถว (เงินรับก่อนปิดยอดไม่บล็อก)", async () => {
    needSvc(); await needMig(); await seedK("VQ"); const id = await genIssue("VQ", "S:2026-11:1"); eq(await cache(id), ["PARTIAL", 500_000], "ก่อน");
    const v = V(await voidSt(id), "VOID ใบ ก"); eq([v.status, N(v.unbound), (await boundOf(id)).length], ["VOID", 42, 0], "VOID");
  });
  await st("V-8", "[service] OA-7 ใหม่: เครดิตจากการยกเลิกไม่บล็อก VOID (VC: ใบ 1 = b1 718,150 · ยกเลิก b1 50% −419,075 หลังออก ⇒ R1‴ charge ใบ 1 = 299,075 ⇒ แคช ISSUED paid 0) ⇒ VOID ok · แล้วรับเงินจริงหลังออกใบใหม่ ⇒ HAS_PAYMENTS", async () => {
    needSvc(); await needMig(); const ids = await seed("VC", CHARGE_SET4("2026-11-05")); const id = await genIssue("VC", "S:2026-11:1"); await seed("VC", [["CANCELLATION", -419_075, "2026-11-20", { bookingId: await bkOf(ids[0]!), refEntryId: ids[0] }]]);
    await refresh("VC"); eq(await cache(id), ["ISSUED", 0], "ยกเลิกลด charge ของใบตัวเอง (R1‴)"); V(await voidSt(id), "VOID ใบที่มีเครดิตยกเลิก");
    const id2 = await genIssue("VC", "S:2026-11:2"); ok((await receipt("VC", 1_000)).ok === true, "รับเงิน"); const s0 = await snapW("VC"); codeR(await voidSt(id2), "STATE_CONFLICT", "เงินจริงหลังปิดยอด", "HAS_PAYMENTS"); eq(await snapW("VC"), s0, "ไม่เขียน");
  });
  await st("V-7", "[service] VOID ร่าง (DRAFT ล่าสุด) ⇒ ok · แถวปลด", async () => {
    needSvc(); await seed("EMP", [["CHARGE", 2_000, "2026-11-05"]]); const id = V(await gen("EMP", "S:2026-11:1"), "สร้าง").statementId; const v = V(await voidSt(id), "VOID");
    eq([v.status, N(v.unbound), (await boundOf(id)).length], ["VOID", 1, 0], "ร่าง");
  });

  // ═══════════════ OD ค้างเกินกำหนด / สถานะคำนวณตอนอ่าน (R1 R6 · B-1) ═══════════════
  section("OD", "agentOverdueOfTx ใหม่ (allocate · ไม่เชื่อแคช) · B-1 · ด่าน A1.5 พลิกทันที · เทอมหด");
  await st("OD-1", "[db] R6: ใบ ISSUED ที่ไม่มีแถวผูก (total 0) dueAt ผ่านแล้ว ⇒ agentOverdueOfTx false (alloc 0) — ⚠️ ขัด qc-trips-a1.5a1 T-2 (ผู้คุมต้อง ORACLE-EDIT)", async () => {
    needSvc(); await needMig(); await insertRow("AgentStatement", fakeSt({ agentAccountId: ACC.OD, status: "ISSUED", issuedAt: new Date(), dueAt: new Date(Date.now() - 3 * DAY), periodKey: "S:2026-10:1" }), pool, true);
    eq(await overdue("OD", new Date()), false, "ไม่มียอดเรียกเก็บ ⇒ ไม่ค้าง");
  });
  await st("OD-2", "[service] B-1 ข้อ 1: ออกใบ ก (B1A · WARN_ONLY) แล้วยืนยันการจองใหม่จริง (+718,150 ไม่ผูก) ⇒ แคชหลัง refresh ยังเป็น PARTIAL paid 500,000 · ค้างเกินกำหนด true ไม่เปลี่ยน · S4", async () => {
    needSvc(); await needMig(); await seedK("B1A"); const id = await genIssue("B1A", "S:2026-11:1", new Date()); FX.b1a = id; eq(await cache(id), ["PARTIAL", 500_000], "หลังออก");
    await mkConf("B1A"); await refresh("B1A"); eq([await cache(id), await overdue("B1A", new Date())], [["PARTIAL", 500_000], true], "หลังยืนยันใหม่"); eq(await s4("B1A"), [], "S4");
  });
  await st("OD-3", "[service] B-1 ข้อ 2: โอนเท่ายอดใบ (recordAgentReceipt 8,612,115) ⇒ agentOverdueOfTx false ทันที (ก่อน refresh) · refresh ⇒ PAID paid 9,112,115 · ยอดใหม่ 718,150 อยู่นอกใบ (unbilled)", async () => {
    needSvc(); ok(FX.b1a, "OD-2 ยังไม่ผ่าน"); ok((await receipt("B1A", 8_612_115)).ok === true, "รับเงิน"); eq(await overdue("B1A", new Date()), false, "พลิกทันที");
    await refresh("B1A"); eq([await cache(FX.b1a), await unboundSum("B1A"), (await headOf("B1A")).b], [["PAID", 9_112_115], R0 - 8_612_115, String(R0)], "หลังรับ"); eq(await s4("B1A"), [], "S4");
  });
  await st("OD-4", "[service] B-1 ตัวแยกสูตร: B1B ออกใบ ก + ยืนยันใหม่ แล้วโอน 8,507,115 (= ยอดใบ − คอมฯ ของการจองใหม่) ⇒ ยังค้างเกินกำหนด true · refresh ⇒ PARTIAL paid 9,007,115 (สูตรเดิม §2.4 จะได้ PAID)", async () => {
    needSvc(); await needMig(); await seedK("B1B"); const id = await genIssue("B1B", "S:2026-11:1", new Date()); await mkConf("B1B"); ok((await receipt("B1B", 8_507_115)).ok === true, "รับเงิน");
    eq(await overdue("B1B", new Date()), true, "ยังค้าง 105,000"); await refresh("B1B"); eq(await cache(id), ["PARTIAL", 9_007_115], "แคช"); eq(await s4("B1B"), [], "S4");
  });
  // ORACLE-EDIT A1.6a1 รอบ 0b (มติรอบ 2): ใช้ ctx.now ที่ส่งเข้า (8 ธ.ค. 2569 10:00 ไทย · ใบ 1 ครบ 30 พ.ย. ผ่านแล้ว · ใบ 2 ครบ 15 ธ.ค. ยังไม่ถึง) ไม่อิงวันจริงของเครื่อง
  await st("OD-5", "[service] ด่าน A1.5 พลิกทันที (ค · PTC · BLOCK_NEW · ctx.now 8 ธ.ค. 10:00 ไทย): ยืนยันใหม่ ⇒ ไม่ผ่าน reason OVERDUE · recordAgentReceipt 3,612,115 ⇒ agentOverdueOfTx false · ยืนยันใหม่ (prepare ใหม่) ⇒ CONFIRMED · refresh ⇒ ใบ 1 PAID paid 8,693,040", async () => {
    needSvc(); const c = FX.c as { s1: string; s2: string } | undefined; ok(c, "G-7 ยังไม่ผ่าน"); const at = BKK("2026-12-08", "10:00:00");
    const d = await mkDep(); await ladder(d, 100); const h = await fxHold(d, ACC.PTC!); const p = V(await prep(ACC.PTC!, h, R0, at), "prepare"); const r = await confirmTx(p);
    ok(r.ok !== true && String(reasonOf(r)) === "OVERDUE", `ต้องถูกบล็อก OVERDUE: ${fmt(r)}`);
    ok((await receipt("PTC", 3_612_115, at)).ok === true, "รับเงิน"); eq(await overdue("PTC", at), false, "พลิก"); await mkConf("PTC", { now: at }); await refresh("PTC"); eq(await cache(c!.s1), ["PAID", 8_693_040], "ใบ 1 (R1‴)");
  });
  await st("OD-6", "[service] เทอมหดระหว่างใบ (TRM): ใบ 1 เทอม 30 (ครบ 15 ธ.ค.) · ตั้งเทอม 7 · ใบ 2 ครบ 7 ธ.ค. · dueAt ใบ 1 ไม่เปลี่ยน · ค้าง: 6 ธ.ค. false · 10 ธ.ค. true (ใบ 2 ใหม่กว่าครบก่อน) · จ่ายเท่าใบ 1 ⇒ 10 ธ.ค. ยัง true · จ่ายครบ ⇒ false", async () => {
    needSvc(); await needMig(); await seed("TRM", [["CHARGE", 100_000, "2026-11-05"]]); const s1 = await genIssue("TRM", "S:2026-11:1"); await setV(tA, [agentSet(ACC.TRM!, "agency.money.creditTermDays", "7")]);
    await seed("TRM", [["CHARGE", 50_000, "2026-11-20"]]); const s2 = await genIssue("TRM", "S:2026-11:2");
    eq([(await stRow(s1)).due, (await stRow(s2)).due], ["2026-12-15T17:00:00.000Z", "2026-12-07T17:00:00.000Z"], "dueAt ตรึง");
    eq([await overdue("TRM", BKK("2026-12-06")), await overdue("TRM", BKK("2026-12-10"))], [false, true], "ก่อนจ่าย"); ok((await receipt("TRM", 100_000)).ok === true, "จ่าย 1");
    eq(await overdue("TRM", BKK("2026-12-10")), true, "FIFO ตัดใบ 1 ก่อน ⇒ ใบ 2 ยังค้าง"); ok((await receipt("TRM", 50_000)).ok === true, "จ่าย 2"); eq(await overdue("TRM", BKK("2026-12-10")), false, "จ่ายครบ");
  });
  // ORACLE-EDIT A1.6a1 รอบ 0b (มติรอบ 2 · R1″ แทน OA-15): OD-7 ไม่ชั่วคราวแล้ว · เพิ่ม OD-8…OD-12 (สองทิศ · VOID · ทางจริง · ข้อชั่วคราวของลำดับที่ R1″ ยังให้ผลผิด)
  /** การยกเลิกของการจองที่มีแถว CHARGE = chargeId (bookingId เดียวกัน) */
  const cxlOf = async (chargeId: string, amount: number, d: string): Promise<[string, number, string, Rec]> => ["CANCELLATION", amount, d, { bookingId: await bkOf(chargeId), refEntryId: chargeId }];
  await st("OD-7", "[service] R1″ ทิศ 1 (KCX): ใบ 1 = การจอง 718,150 (ออก 5 ธ.ค. · ค้าง) · ยกเลิกการจองนั้นเต็ม −718,150 (ไม่ผูก) ⇒ B 0 · ค้างเกินกำหนด false · ยืนยันการจองใหม่ +718,150 ⇒ B ยัง 0 · ใบ 1 ยัง PAID (R1‴: การยกเลิกลด charge ใบ 1 เป็น 0 ⇒ paid 0) · ค้างเกินกำหนด false · S4", async () => {
    needSvc(); await needMig(); const ids = await seed("KCX", CHARGE_SET4("2026-11-05")); const id = await genIssue("KCX", "S:2026-11:1"); eq([await cache(id), await overdue("KCX", NOWD)], [["ISSUED", 0], true], "หลังออก");
    await seed("KCX", [await cxlOf(ids[0]!, -R0, "2026-11-20")]); eq([await oBilled("KCX"), await overdue("KCX", NOWD)], [0, false], "หลังยกเลิก");
    await seed("KCX", CHARGE_SET4("2026-11-22")); eq([await oBilled("KCX"), await overdue("KCX", NOWD)], [0, false], "ยืนยันใหม่ไม่ทำใบเก่าค้าง"); await refresh("KCX"); eq(await cache(id), ["PAID", 0], "ใบ 1 ยัง PAID (charge 0)"); eq(await s4("KCX"), [], "S4");
  });
  await st("OD-8", "[service] R1″ ทิศ 2 คืนเต็ม (R2F): ใบ 1 ค้าง X = 718,150 · ยืนยันใหม่ +718,150 · ยกเลิกการจองใหม่เต็ม −718,150 (ชุด CHARGE ของมันยังเปิด ⇒ อยู่ใน U) ⇒ B = 718,150 · ใบ 1 ยัง ISSUED paid 0 (ไม่เป็น PARTIAL) · ค้างเกินกำหนด true", async () => {
    needSvc(); await needMig(); await seed("R2F", CHARGE_SET4("2026-11-05")); const id = await genIssue("R2F", "S:2026-11:1"); const n = await seed("R2F", CHARGE_SET4("2026-11-20"));
    await seed("R2F", [await cxlOf(n[0]!, -R0, "2026-11-21")]); eq([await oBilled("R2F"), await overdue("R2F", NOWD)], [R0, true], "B/ค้าง"); await refresh("R2F"); eq(await cache(id), ["ISSUED", 0], "ใบ 1 ค้างเท่าเดิม"); eq(await s4("R2F"), [], "S4");
  });
  await st("OD-9", "[service] R1″ ทิศ 2 ร้านเก็บบางส่วน (R2P): ใบ 1 ค้าง 718,150 · ยืนยันใหม่ +718,150 · ยกเลิก 50% A23 เท็จ −419,075 ⇒ หัวสมุด 1,017,225 · U 299,075 · B 718,150 · ใบ 1 ยัง ISSUED paid 0 · ค้าง true", async () => {
    needSvc(); await needMig(); await seed("R2P", CHARGE_SET4("2026-11-05")); const id = await genIssue("R2P", "S:2026-11:1"); const n = await seed("R2P", CHARGE_SET4("2026-11-20"));
    await seed("R2P", [await cxlOf(n[0]!, -419_075, "2026-11-21")]); eq([(await headOf("R2P")).b, await oBilled("R2P"), await overdue("R2P", NOWD)], ["1017225", R0, true], "B/ค้าง"); await refresh("R2P"); eq(await cache(id), ["ISSUED", 0], "ใบ 1 ค้างเท่าเดิม"); eq(await s4("R2P"), [], "S4");
  });
  await st("OD-10", "[service] R1″ + VOID (RV): ใบ 1 = การจอง b0 718,150 · ใบ 2 = การจอง b1 +718,150 และยกเลิก b1 50% −419,075 ในงวดเดียวกัน (total 1,017,225 · charge 299,075) · VOID ใบ 2 ⇒ แถว b1 ทั้งชุด + การยกเลิกกลับเข้า U (299,075) ⇒ B 718,150 · ใบ 1 ISSUED paid 0 (ไม่เป็น PARTIAL 419,075) · S1–S5 · S4", async () => {
    needSvc(); await needMig(); await seed("RV", CHARGE_SET4("2026-11-03")); const s1 = await genIssue("RV", "S:2026-11:1"); const n = await seed("RV", CHARGE_SET4("2026-11-18")); await seed("RV", [await cxlOf(n[0]!, -419_075, "2026-11-19")]);
    const s2 = await genIssue("RV", "S:2026-11:2"); eq([N((await stRow(s2)).totalSatang), await cache(s1), await cache(s2)], [1_017_225, ["ISSUED", 0], ["ISSUED", 0]], "ก่อน VOID");
    V(await voidSt(s2), "VOID ใบ 2"); eq(await oBilled("RV"), R0, "B หลัง VOID"); await refresh("RV"); eq(await cache(s1), ["ISSUED", 0], "ใบ 1"); eq(await invViol([tA]), [], "ค่าคงที่"); eq(await s4("RV"), [], "S4");
  });
  await st("OD-11", "[service] R1″ ทางจริงทั้งสองทิศ (RW · ยืนยัน/ยกเลิกจริงของ A1.5 · ใบงวดปัจจุบัน ctx หลังปิดงวด): ใบ 1 = b1 718,150 · ยืนยัน b2 แล้วยกเลิก b2 50% (ชุด CHARGE เปิด) ⇒ ใบ 1 ISSUED paid 0 · ค้าง (หลังครบ) true · ยกเลิก b1 100% (ออกใบแล้ว) ⇒ B 0 · ใบ 1 PAID · ค้าง false", async () => {
    needSvc(); await needMig(); T("cancelAgencyBooking"); const P0 = semiOf(bkkToday(new Date())); const after = new Date(bkkMidnight(addDays(P0.periodTo, 1)).getTime() + HOUR); const late = new Date(bkkMidnight(addDays(P0.periodTo, 16)).getTime() + DAY);
    const b1 = await mkConf("RW"); const s1 = await genIssue("RW", P0.periodKey, after); const b2 = await mkConf("RW", { pct: 50 }); V(await cx(b2), "ยกเลิก b2");
    await refresh("RW"); eq([await cache(s1), await oBilled("RW"), await overdue("RW", late)], [["ISSUED", 0], R0, true], "ทิศ 2 (ทางจริง)");
    V(await cx(b1), "ยกเลิก b1"); await refresh("RW"); eq([await cache(s1), await oBilled("RW"), await overdue("RW", late)], [["PAID", 0], 0, false], "ทิศ 1 (ทางจริง · R1‴ charge ใบ 1 = 0)"); eq(await s4("RW"), [], "S4");
  });
  await st("OD-12", "[service] ลำดับ A (มติรอบ 3 · R1X): ใบ 1 = b1 718,150 · ยกเลิก b1 เต็ม (เครดิต) · ยืนยัน b2 · ออกใบ 2 (ผูกการยกเลิก b1 + ชุด b2 · R1‴: ยกเลิก b1 ลด charge ใบ 1 เป็น 0 ⇒ charge ใบ 2 718,150 · total 718,150) ⇒ ใบ 2 ISSUED paid 0 · ใบ 1 ยัง PAID paid 0 · ค้างเกินกำหนด ณ 5 ธ.ค. false · S4", async () => {
    // R1‴: charge [0 · 718,150] · ไม่มีเครดิตทั่วไป ⇒ B = 718,150 ⇒ ใบ 2 รับ 718,150 · ใบ 1 charge 0 ⇒ PAID
    needSvc(); await needMig(); const ids = await seed("R1X", CHARGE_SET4("2026-11-05")); const id = await genIssue("R1X", "S:2026-11:1"); await seed("R1X", [await cxlOf(ids[0]!, -R0, "2026-11-20")]); await seed("R1X", CHARGE_SET4("2026-11-22"));
    const s2 = await genIssue("R1X", "S:2026-11:2"); eq([N((await stRow(s2)).totalSatang), await oBilled("R1X"), await overdue("R1X", NOWD)], [R0, R0, false], "ใบ 2"); await refresh("R1X"); eq([await cache(id), await cache(s2)], [["PAID", 0], ["ISSUED", 0]], "แคช"); eq(await s4("R1X"), [], "S4");
  });
  await st("OD-13", "[service] ลำดับ B (มติรอบ 3 · RB): ใบ 1 = b1 718,150 · รับ −718,150 ⇒ PAID · ยกเลิกคืน 0% + A23 จริง ได้แถว +101,850 (แกน cancellationOf ยืนยันยอด) ⇒ เดบิตเปิด ⇒ B ยัง 0 · ใบ 1 ยัง PAID · ค้าง false · ออกใบ 2 (ผูกรับเงิน + แถว +101,850) ⇒ charge 101,850 · B 101,850 · ใบ 2 ISSUED · ใบ 1 PAID", async () => {
    needSvc(); await needMig(); const f = LCORE.mod?.cancellationOf as AnyFn;
    eq(N(R(f({ bookingId: "b", payableSatang: 820_000, passThroughSatang: 120_000, commissionSatang: 105_000, commissionVatSatang: 0, whtSatang: 3_150, whtGrossUp: true, refundNonPtSatang: 0, refundPassThroughSatang: 0, clawbackOnCancel: true })).amountSatang), 101_850, "แถวยกเลิกยอดบวก");
    const ids = await seed("RB", CHARGE_SET4("2026-11-05")); const id = await genIssue("RB", "S:2026-11:1"); await seed("RB", [["PAYMENT", -R0, "2026-11-20"]]); eq(await oBilled("RB"), 0, "หลังรับเงิน");
    await seed("RB", [await cxlOf(ids[0]!, 101_850, "2026-11-21")]); eq([await oBilled("RB"), await overdue("RB", NOWD)], [0, false], "แถว +101,850 ยังไม่ออกใบ"); await refresh("RB"); eq(await cache(id), ["PAID", R0], "ใบ 1 ยัง PAID");
    const s2 = await genIssue("RB", "S:2026-11:2"); eq(await oBilled("RB"), 101_850, "B หลังออกใบ 2"); eq([await cache(id), await cache(s2)], [["PAID", R0], ["ISSUED", 0]], "แคช"); eq(await s4("RB"), [], "S4");
  });

  // ═══════════════ K ยกเลิก clawbackWhtSatang (R4) ═══════════════
  section("K", "clawbackWhtSatang ตอนยกเลิก (ฐาน = whtSatang ของคอมฯ · ไม่ขึ้นกับ gross-up)");
  await st("K-1", "[pure] cancellationOf คืน clawbackWhtSatang: 50% A23 เท็จ ⇒ 1,575 · 50% A23 จริง ⇒ 3,150 · 100% เท็จ ⇒ 3,150 · gross-up ปิด 50% เท็จ ⇒ 1,575 (ยอดสมุด −417,500 เดิม) · whtSatang 0 ⇒ 0 · 0% เท็จ ⇒ 0 · ช่องเดิมไม่เปลี่ยน", () => {
    const f = LCORE.mod?.cancellationOf as AnyFn; const m = { bookingId: "b1", payableSatang: 820_000, passThroughSatang: 120_000, commissionSatang: 105_000, commissionVatSatang: 0, whtSatang: 3_150, whtGrossUp: true };
    const c = (o: Rec) => R(f({ ...m, refundPassThroughSatang: 120_000, ...o })); ok("clawbackWhtSatang" in c({ refundNonPtSatang: 350_000, clawbackOnCancel: false }), `${NB}: cancellationOf ยังไม่คืน clawbackWhtSatang`);
    eq([c({ refundNonPtSatang: 350_000, clawbackOnCancel: false }).clawbackWhtSatang, c({ refundNonPtSatang: 350_000, clawbackOnCancel: true }).clawbackWhtSatang, c({ refundNonPtSatang: 700_000, clawbackOnCancel: false }).clawbackWhtSatang,
      c({ refundNonPtSatang: 350_000, clawbackOnCancel: false, whtGrossUp: false }).clawbackWhtSatang, c({ refundNonPtSatang: 350_000, clawbackOnCancel: true, whtSatang: 0 }).clawbackWhtSatang, c({ refundNonPtSatang: 0, clawbackOnCancel: false }).clawbackWhtSatang], [1_575, 3_150, 3_150, 1_575, 0, 0], "clawbackWht");
    eq([c({ refundNonPtSatang: 350_000, clawbackOnCancel: false, whtGrossUp: false }).amountSatang, c({ refundNonPtSatang: 350_000, clawbackOnCancel: false }).amountSatang, c({ refundNonPtSatang: 350_000, clawbackOnCancel: false }).clawbackSatang], [-417_500, -419_075, 52_500], "ช่องเดิม");
  });
  const kCase = async (k: string, pct: number, remit: number, exp: { cw: number; claw: number; cx: number }) => {
    await needMig(); T("cancelAgencyBooking"); const b = await mkConf(k, { pct, remit }); const c0 = await commOf(b.id); eq([N(c0.whtSatang), N(c0.clawbackWhtSatang)], [3_150, 0], "คอมฯ ก่อนยกเลิก");
    V(await cx(b), "ยกเลิก"); const c = await commOf(b.id); const cxRow = (await q<Rec>(`SELECT "amountSatang" FROM "AgentLedgerEntry" WHERE "bookingId" = $1 AND kind = 'CANCELLATION'`, [b.id]))[0];
    eq([N(c.clawbackWhtSatang), N(c.clawbackSatang), N(cxRow?.amountSatang)], [exp.cw, exp.claw, exp.cx], "หลังยกเลิก");
  };
  await st("K-2", "[service] gross-up เปิด · 50% · A23 เท็จ (KF) ⇒ AgentCommission.clawbackWhtSatang 1,575 · clawbackSatang 52,500 · CANCELLATION −419,075", async () => kCase("KF", 50, R0, { cw: 1_575, claw: 52_500, cx: -419_075 }));
  await st("K-3", "[service] gross-up เปิด · 50% · A23 จริง (KT) ⇒ clawbackWhtSatang 3,150 · clawbackSatang 105,000 · CANCELLATION −368,150", async () => kCase("KT", 50, R0, { cw: 3_150, claw: 105_000, cx: -368_150 }));
  await st("K-4", "[service] gross-up ปิด (M-3) · 50% · A23 เท็จ (KGF · ยอดส่ง 715,000) ⇒ clawbackWhtSatang 1,575 (ไม่ใช่ 0) · whtSatang ของคอมฯ 3,150 · CANCELLATION −417,500", async () => kCase("KGF", 50, 715_000, { cw: 1_575, claw: 52_500, cx: -417_500 }));
  await st("K-5", "[service] gross-up ปิด · 50% · A23 จริง (KGT) ⇒ clawbackWhtSatang 3,150 · CANCELLATION −365,000", async () => kCase("KGT", 50, 715_000, { cw: 3_150, claw: 105_000, cx: -365_000 }));
  await st("K-6", "[service] gross-up เปิด · 100% · A23 เท็จ (K100) ⇒ clawbackWhtSatang 3,150 · clawbackSatang 105,000 · CANCELLATION −718,150", async () => kCase("K100", 100, R0, { cw: 3_150, claw: 105_000, cx: -718_150 }));
  await st("K-7", "[code] agency-cancel.ts เขียน \"clawbackWhtSatang\" ใน UPDATE AgentCommission เดียวกับ clawbackSatang (ไม่มีที่อื่นเขียนคอลัมน์นี้นอก agency-booking.ts/agency-cancel.ts)", () => {
    const s0 = stripComments(read(TM + "agency-cancel.ts")); ok(/UPDATE "AgentCommission" SET[^;`]*"clawbackSatang"[^;`]*"clawbackWhtSatang"|UPDATE "AgentCommission" SET[^;`]*"clawbackWhtSatang"[^;`]*"clawbackSatang"/.test(s0), `${NB}: agency-cancel.ts ยังไม่เขียน clawbackWhtSatang`);
  });

  // ═══════════════ W ตัวเขียนเจ้าของเดียว ═══════════════
  section("W", "ตัวเขียนสมุดเจ้าของเดียว (F18) · R3 R5 R6");
  const srcFiles = (dir: string): string[] => { const d = join(ROOT, dir); return existsSync(d) ? readdirSync(d, { recursive: true }).map(String).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => `${dir}/${f}`) : []; };
  await st("W-1", "[code] ผูก/ปลด statementId อยู่ใน agent-ledger.ts เท่านั้น (ส่งออก bindStatementEntriesInTx · unbindVoidStatementInTx) · ไม่มีไฟล์อื่น UPDATE \"AgentLedgerEntry\" · INSERT/UPDATE \"AgentStatement\" อยู่ใน agent-statement.ts (+ agent-ledger.ts) เท่านั้น", () => {
    const w = stripComments(read(WRITER)); ok(/export\s+async\s+function\s+bindStatementEntriesInTx/.test(w) && /export\s+async\s+function\s+unbindVoidStatementInTx/.test(w), `${NB}: agent-ledger.ts ยังไม่มี bind/unbind`);
    const bad: string[] = []; for (const f of srcFiles("src")) { const x = stripComments(read(f)); if (f !== WRITER && /UPDATE\s+"AgentLedgerEntry"/.test(x)) bad.push(`${f} สมุด`); if (![WRITER, SVC_FILE].includes(f) && /(INSERT\s+INTO|UPDATE)\s+"AgentStatement"/.test(x)) bad.push(`${f} ใบ`); }
    eq(bad, [], "ผู้เขียน");
  });
  await st("W-2", "[code] R3/R5/R6: ไม่มีโค้ดตั้ง settledAt ของสมุด (\"settledAt\" ใน UPDATE AgentLedgerEntry) · INSERT ของตัวเขียนไม่มี settlesStatementId · writeLedgerInTx ไม่อ้าง AgentStatement (ไม่ refresh ในตัวเขียน) · ไม่มี recordStatementPayment", () => {
    const w = stripComments(read(WRITER)); ok(read(SVC_FILE), `${NB}: ไม่มี ${SVC_FILE}`);
    ok(!/UPDATE\s+"AgentLedgerEntry"\s+SET[^`]*"settledAt"/.test(w), "ตั้ง settledAt"); ok(!/INSERT INTO "AgentLedgerEntry"[^`]*settlesStatementId/.test(w), "INSERT settlesStatementId");
    const body = w.slice(w.indexOf("async function writeLedgerInTx"), w.indexOf("async function proofCheckTx")); ok(!/AgentStatement|refreshStatement/.test(body), "ตัวเขียน refresh ใบ"); ok(!tf("recordStatementPayment") && !/recordStatementPayment/.test(read(SVC_FILE)), "มี recordStatementPayment (R5)");
  });

  // ═══════════════ X แยกร้าน ═══════════════
  section("X", "แยกร้าน (ใบ/สมุดของร้านอื่น)");
  await st("X-1", "[service] ใบของร้าน B (สร้างด้วย ctx ร้าน B) · ctx ร้าน A: issue/void ⇒ ผลเท่ากับ id ไม่มีทุกไบต์ (NOT_FOUND) · ใบร้าน B ไม่เปลี่ยน", async () => {
    needSvc(); await needMig(); const v = V(await gen("BB", "S:2026-11:1", { tenant: tB, acc: ACC.BB }), "สร้างร้าน B"); const b0 = JSON.stringify(await stRow(v.statementId)); const g = rid("ghost");
    for (const [n, inp] of [["issueStatement", (id: string) => ({ statementId: id, expectedVersion: 0 })], ["voidStatement", (id: string) => ({ statementId: id, expectedVersion: 0, reason: "ทดสอบแยกร้าน" })]] as const) {
      const x = await call(T(n), sctx(), inp(String(v.statementId))), y = await call(T(n), sctx(), inp(g)); codeR(x, "NOT_FOUND", n); eq(JSON.stringify(x), JSON.stringify(y), `${n} ข้อความเดียว`);
    }
    eq(JSON.stringify(await stRow(v.statementId)), b0, "ใบร้าน B ไม่เปลี่ยน");
  });

  // ═══════════════ C พร้อมกัน ═══════════════
  section("C", "พร้อมกัน — ไม่มี 40P01 · ไม่ซ้ำใบ · ไม่หลุดแถว · ค่าคงที่ระหว่าง/หลัง");
  await st("C-1", "[service] สร้างงวดเดียวกัน ×10 พร้อมกัน (RC) ⇒ ok ทุกตัว · created true 1 · statementId เดียว · ใบไม่ VOID ของงวด 1 · ตัวนับ ST 1 · ไม่มี 40P01", async () => {
    needSvc(); await needMig(); await seed("RC", [...CHARGE_SET4("2026-11-05"), ...CHARGE_SET4("2026-11-07")]);
    const rs = await withTimer(Promise.all(Array.from({ length: 10 }, () => gen("RC", "S:2026-11:1"))), 120_000, "C-1"); ok(!rs.some((r) => isDeadlock(r) || r.ok === "THROW"), `40P01/throw ${fmt(rs.filter((r) => r.ok !== true).slice(0, 2))}`);
    ok(rs.every((r) => r.ok === true), `ผล ${fmt(rs.filter((r) => r.ok !== true).slice(0, 2))}`);
    eq([rs.filter((r) => R(r.value).created === true).length, new Set(rs.map((r) => R(r.value).statementId)).size, (await stsOf("RC")).filter((s) => s.status !== "VOID").length,
      N((await q<Rec>(`SELECT seq FROM "SellCounter" WHERE "tenantId" = $1 AND series = $2`, [tA, `ST:${CODE.RC}`]))[0]?.seq)], [1, 1, 1, 1], "ใบเดียว"); eq(await invViol([tA]), [], "ค่าคงที่");
  });
  await st("C-2", "[service] ออกใบ ×5 พร้อมกันด้วยรุ่นเดียวกัน (ISS) ⇒ ok ทุกตัว · replayed false 1 · version +1 ครั้งเดียว · ไม่มี 40P01", async () => {
    needSvc(); await needMig(); await seed("ISS", CHARGE_SET4("2026-11-05")); const id = V(await gen("ISS", "S:2026-11:1"), "สร้าง").statementId; const v0 = N((await stRow(id)).version);
    const rs = await withTimer(Promise.all(Array.from({ length: 5 }, () => issue(id, { version: v0 }))), 120_000, "C-2"); ok(!rs.some((r) => isDeadlock(r) || r.ok === "THROW"), `40P01/throw ${fmt(rs.filter((r) => r.ok !== true).slice(0, 2))}`);
    eq([rs.every((r) => r.ok === true), rs.filter((r) => R(r.value).replayed === false).length, N((await stRow(id)).version)], [true, 1, v0 + 1], `ผล ${fmt(rs.filter((r) => r.ok !== true).slice(0, 2))}`);
  });
  await st("C-3", "[service] พายุบัญชีเดียว (STM · งวดปัจจุบันจริง · ctx ใบ = หลังปิดงวด): สร้าง ×2 ∥ ยืนยัน ∥ รับเงิน ×3 ∥ ยกเลิก a4 · แล้ว ออก ∥ ยืนยัน ∥ รับเงิน ×2 ⇒ ไม่มี 40P01/throw · ใบไม่ VOID ของงวด 1 · ค่าคงที่ B1–B3 S1–S3 S5 สุ่มอ่านระหว่าง/หลัง · หลังผูกครบ S4", async () => {
    needSvc(); await needMig(); const today = bkkToday(new Date()); const P0 = semiOf(today); const after = new Date(bkkMidnight(addDays(P0.periodTo, 1)).getTime() + HOUR);
    const b1 = await mkConf("STM"); const d2 = await mkDep(); await ladder(d2, 100); const p2 = V(await prep(ACC.STM!, await fxHold(d2, ACC.STM!)), "prepare 2");
    let stop = false; const seen = new Set<string>(); const sampler = (async () => { while (!stop) { try { for (const v0 of await invViol([tA])) seen.add(v0); } catch { /* */ } await sleep(25); } })();
    let r1: Rec[] = [], r2: Rec[] = [];
    try {
      r1 = await withTimer(Promise.all([gen("STM", P0.periodKey, { now: after }), gen("STM", P0.periodKey, { now: after }), confirmTx(p2), receipt("STM", 1_000), receipt("STM", 2_000), receipt("STM", 3_000), cx(b1, { reasonKind: "EXTERNAL", reason: "คลื่นลม" })]), 240_000, "C-3 รอบ 1");
      const id = String(R(r1.find((r) => r.ok === true && R(r.value).statementId)?.value).statementId ?? ""); ok(id, `ไม่มีใบ: ${fmt(r1.slice(0, 2))}`);
      const d3 = await mkDep(); await ladder(d3, 100); const p3 = V(await prep(ACC.STM!, await fxHold(d3, ACC.STM!)), "prepare 3");
      r2 = await withTimer(Promise.all([issue(id, { now: after }), confirmTx(p3), receipt("STM", 4_000), receipt("STM", 5_000)]), 240_000, "C-3 รอบ 2");
    } finally { stop = true; await sampler; }
    const all = [...r1, ...r2]; ok(!all.some((r) => isDeadlock(r) || r.ok === "THROW"), `40P01/throw ${fmt(all.filter((r) => isDeadlock(r) || r.ok === "THROW").slice(0, 2))}`); eq(all.map((r) => r.ok === true), all.map(() => true), `ผล ${fmt(all.filter((r) => r.ok !== true).slice(0, 2))}`);
    eq([...seen].slice(0, 5), [], "ค่าคงที่ระหว่างพายุ"); eq(await invViol([tA]), [], "หลังพายุ"); eq((await stsOf("STM")).filter((s) => s.status !== "VOID" && s.periodKey === P0.periodKey).length, 1, "ใบเดียวต่องวด");
    const nx = semiOf(addDays(P0.periodTo, 1)); const after2 = new Date(bkkMidnight(addDays(nx.periodTo, 1)).getTime() + HOUR); const g2 = V(await gen("STM", nx.periodKey, { now: after2 }), "ใบถัดไปกวาดที่เหลือ");
    if (g2.statementId) V(await issue(g2.statementId, { now: after2 }), "ออกใบถัดไป"); eq(await unboundSum("STM"), 0, "ผูกครบ"); await refresh("STM"); eq(await s4("STM"), [], "S4");
  });

  // ═══════════════ N ตรวจซ้ำรอบ o1 (ORACLE-EDIT A1.6a1 o1 · ข้อที่ผู้สร้างบอกว่ายังไม่ยืนยัน/ต่างจากใบ · มติ: lastSeq ของใบ = seq สูงสุดที่ผูก) ═══════════════
  section("N", "ตรวจซ้ำ o1: ร่างคร่อมการยกเลิก · ยกเลิกหลังจ่ายครบ · คืนเงินที่จ่ายเกิน · VOID กับเงินจริง · ร่าง VOID ได้เสมอ · 30 ใบ");
  await st("N-1", "[service] ร่างคร่อมการยกเลิก (DX): ชุด b1 718,150 ในใบร่าง S:2026-11:1 · ยกเลิก b1 เต็มเข้าหลังสร้างร่าง (ไม่ผูก · ชุดอยู่ร่าง ⇒ เดบิตเปิด ⇒ B 0) · ออกร่าง ⇒ R1‴ การยกเลิกหักกับชุดของมันในใบ 1 ⇒ charge 0 ⇒ ใบ 1 PAID paid 0 ทันที · ใบ 2 (ผูกการยกเลิก) charge 0 ⇒ PAID · ค้าง false · S4", async () => {
    needSvc(); await needMig(); const ids = await seed("DX", CHARGE_SET4("2026-11-05")); const d = V(await gen("DX", "S:2026-11:1"), "ร่าง"); await seed("DX", [await cxlOf(ids[0]!, -R0, "2026-11-20")]);
    eq(await oBilled("DX"), 0, "B ขณะร่าง"); const r = V(await issue(d.statementId), "ออกร่าง"); eq([r.status, await cache(d.statementId), N((await stRow(d.statementId)).totalSatang)], ["PAID", ["PAID", 0], R0], "ใบ 1");
    const s2 = await genIssue("DX", "S:2026-11:2"); eq([await cache(s2), N((await stRow(s2)).totalSatang), await overdue("DX", NOWD)], [["PAID", 0], 0, false], "ใบ 2"); eq(await s4("DX"), [], "S4");
  });
  await st("N-2", "[service] ยกเลิกเต็มหลังจ่ายครบแล้วออกใบ 2 (FP): ใบ 1 = b1 718,150 · รับ −718,150 (18 พ.ย.) ⇒ PAID · ยกเลิก b1 เต็ม −718,150 (20 พ.ย.) ⇒ หัวสมุด −718,150 · ใบ 2 (รับ + ยกเลิก = เครดิตล้วน) total −718,150 · charge 0 ⇒ PAID paid 0 · ใบ 1 PAID (R1‴ charge 0) · ค้าง false", async () => {
    needSvc(); await needMig(); const ids = await seed("FP", CHARGE_SET4("2026-11-05")); const s1 = await genIssue("FP", "S:2026-11:1"); await seed("FP", [["PAYMENT", -R0, "2026-11-18"], await cxlOf(ids[0]!, -R0, "2026-11-20")]);
    const s2 = await genIssue("FP", "S:2026-11:2"); eq([(await headOf("FP")).b, N((await stRow(s2)).totalSatang), await cache(s1), await cache(s2), await overdue("FP", NOWD)], ["-718150", -R0, ["PAID", 0], ["PAID", 0], false], "หลังใบ 2"); eq(await s4("FP"), [], "S4"); FX.fp = { s1, s2 };
  });
  await st("N-3", "[service] คืนเงินเอเจนซี่ที่จ่ายเกิน (FP ต่อ): REFUND_TO_AGENT +718,150 (1 ธ.ค. · เดบิตเปิด) ⇒ หัวสมุด 0 · B 0 · ใบเดิม PAID · ใบ 3 S:2026-12:1 (ctx 16 ธ.ค.) charge 718,150 · B = Σcharge (0 + 0 + 718,150) + เครดิตทั่วไป −718,150 = 0 ⇒ PAID paid 718,150 · ค้าง false", async () => {
    needSvc(); const x = FX.fp as { s1: string; s2: string } | undefined; ok(x, "N-2 ยังไม่ผ่าน"); await seed("FP", [["REFUND_TO_AGENT", R0, "2026-12-01"]]); eq([(await headOf("FP")).b, await oBilled("FP"), await overdue("FP", NOWD)], ["0", 0, false], "ก่อนออกใบ 3");
    const at = BKK("2026-12-16"); const s3 = await genIssue("FP", "S:2026-12:1", at); eq([await cache(s3), await cache(x!.s1), await cache(x!.s2), await overdue("FP", at)], [["PAID", R0], ["PAID", 0], ["PAID", 0], false], "ใบ 3"); eq(await s4("FP"), [], "S4");
  });
  await st("N-4", "[service] มติ OA-7 (lastSeq ของใบ = seq สูงสุดที่ผูก): PAYMENT −1,000 createdAt 16 พ.ย. (หลังปิดงวด · seq 5) เข้าก่อนสร้างใบ S:2026-11:1 (ผูก seq 1–4) · ออกใบ · VOID ⇒ STATE_CONFLICT HAS_PAYMENTS · ไม่เขียน", async () => {
    needSvc(); await needMig(); await seed("VS", [...CHARGE_SET4("2026-11-05"), ["PAYMENT", -1_000, "2026-11-16"]]); const id = await genIssue("VS", "S:2026-11:1"); eq((await boundOf(id)).map((r) => N(r.seq)), [1, 2, 3, 4], "ผูก seq");
    const s0 = await snapW("VS"); codeR(await voidSt(id), "STATE_CONFLICT", "PAYMENT seq > seq สูงสุดที่ผูก", "HAS_PAYMENTS"); eq(await snapW("VS"), s0, "ไม่เขียน");
  });
  await st("N-5", "[service] ใบร่าง VOID ได้เสมอ (VD): ร่าง S:2026-11:1 แล้ว recordAgentReceipt 1,000 (seq > ที่ผูก) ⇒ VOID ร่าง ok · ปลด 4 แถว", async () => {
    needSvc(); await needMig(); await seed("VD", CHARGE_SET4("2026-11-05")); const d = V(await gen("VD", "S:2026-11:1"), "ร่าง"); ok((await receipt("VD", 1_000)).ok === true, "รับเงิน");
    const v = V(await voidSt(d.statementId), "VOID ร่าง"); eq([v.status, N(v.unbound)], ["VOID", 4], "ร่าง VOID");
  });
  await st("N-6", "[service] 30 ใบออกแล้ว (P30 · รายสัปดาห์ 4 พ.ค.–29 พ.ย. 2569 · WARN_ONLY): สร้าง+ออก 30 ใบ · ค้างเกินกำหนด true · S4 · ทางยืนยันจริงของ A1.5 ยังผ่าน (CONFIRMED) · เวลา agentOverdueOfTx / ยืนยัน = ข้อมูล (ไม่ใช่ด่าน)", async () => {
    needSvc(); await needMig(); const weeks = Array.from({ length: 30 }, (_, i) => addDays("2026-05-04", 7 * i)); await seed("P30", weeks.flatMap((w) => CHARGE_SET4(addDays(w, 1))));
    const t0 = performance.now(); for (const w of weeks) await genIssue("P30", `W:${w}`); const tGen = performance.now() - t0; eq((await stsOf("P30")).filter((x) => x.status !== "VOID").length, 30, "30 ใบ");
    const times: number[] = []; let od = false; for (let i = 0; i < 5; i++) { const a0 = performance.now(); od = await overdue("P30", NOWD); times.push(performance.now() - a0); } eq(od, true, "ค้าง");
    const c0 = performance.now(); const b = await mkConf("P30"); const tConf = performance.now() - c0; ok(b.id, "ยืนยัน"); await refresh("P30"); eq(await s4("P30"), [], "S4");
    INFO.push(`N-6: สร้าง+ออก 30 ใบ ${Math.round(tGen)} ms · agentOverdueOfTx (30 ใบ · 120+ แถว) ${times.map((x) => Math.round(x)).join("/")} ms · prepare+ยืนยันจริง ${Math.round(tConf)} ms`);
  });

  // ═══════════════ N2 มติรอบ 4 (ORACLE-EDIT A1.6a1 o1 · R1‴ · F1 F2 F4 · m-1 m-2 ของผู้ตรวจโค้ด) ═══════════════
  section("N2", "มติรอบ 4: m-1 · VOID ใบ 2 ของ m-1 · m-2 · F4 · VOID ร่างหลังใบก่อน PAID · ไม่อ่านสมุดเมื่อไม่มีใบเลยกำหนด · EXPLAIN");
  await st("N-7", "[service] m-1 (M1): ใบ 1 charge 5,000,000 (ออก 1 ธ.ค.) ไม่จ่าย · การจอง Y +5,000,000 ยืนยัน 30 พ.ย. 23:00 · ยกเลิก Y −5,000,000 วันที่ 1 ธ.ค. 10:00 (หลังสิ้นงวด) · ออกใบ 2 ผูกเฉพาะชุด Y ⇒ R1‴ ยกเลิกหักกับชุด Y ในใบ 2 ⇒ charge 0 ⇒ ใบ 2 PAID paid 0 · ใบ 1 ยัง ISSUED (ค้าง 5,000,000) · B 5,000,000 · ค้างเกินกำหนด 5 ธ.ค. true", async () => {
    needSvc(); await needMig(); const at = BKK("2026-12-01", "12:00:00"); await seed("M1", [["CHARGE", 5_000_000, "2026-11-05"]]); const s1 = await genIssue("M1", "S:2026-11:1", at);
    const y = await seed("M1", [["CHARGE", 5_000_000, BKK("2026-11-30", "23:00:00")]]); await seed("M1", [await cxlOf(y[0]!, -5_000_000, BKK("2026-12-01", "10:00:00").toISOString())]);
    const s2 = await genIssue("M1", "S:2026-11:2", at); eq((await boundOf(s2)).map((r) => r.id), y, "ใบ 2 ผูกเฉพาะชุด Y");
    await refresh("M1"); eq([await cache(s1), await cache(s2), await oBilled("M1"), await overdue("M1", NOWD)], [["ISSUED", 0], ["PAID", 0], 5_000_000, true], "m-1"); eq(await s4("M1"), [], "S4"); FX.m1 = { s1, s2 };
  });
  await st("N-8", "[service] VOID ใบ 2 ของ m-1 ⇒ ok (ไม่มีเงินจริง) · ชุด Y + ยกเลิกเปิด ⇒ B 5,000,000 · ใบ 1 ISSUED paid 0 · ค้าง true · S4", async () => {
    needSvc(); const x = FX.m1 as { s1: string; s2: string } | undefined; ok(x, "N-7 ยังไม่ผ่าน"); V(await voidSt(x!.s2, { now: BKK("2026-12-02") }), "VOID ใบ 2");
    await refresh("M1"); eq([await cache(x!.s1), await oBilled("M1"), await overdue("M1", NOWD)], [["ISSUED", 0], 5_000_000, true], "หลัง VOID"); eq(await s4("M1"), [], "S4");
  });
  await st("N-9", "[service] m-2 (M2): ชุด bb +500,000 createdAt 16 พ.ย. 00:30 ไทย (หลังสิ้นงวด 1) · แถวยกเลิก bb −100,000 createdAt 15 พ.ย. 23:00 (seq หลังชุด) · ใบ 1 (มีชุด ba 200,000) ⇒ charge ใบ 1 = 200,000 (ยกเลิกอยู่กับชุด bb ที่เปิด) · ออกใบ 2 (ผูกชุด bb) ⇒ charge ใบ 1 ยัง 200,000 · ใบ 2 400,000 · B 600,000 · ทั้งสอง ISSUED · S1–S5 · S4", async () => {
    needSvc(); await needMig(); await seed("M2", [["CHARGE", 200_000, "2026-11-05"]]); const bb = await seed("M2", [["CHARGE", 500_000, BKK("2026-11-16", "00:30:00")]]); await seed("M2", [await cxlOf(bb[0]!, -100_000, BKK("2026-11-15", "23:00:00").toISOString())]);
    const s1 = await genIssue("M2", "S:2026-11:1"); const c1 = (await oState("M2")).charge[s1] ?? 0; await refresh("M2"); eq([c1, await cache(s1), await oBilled("M2")], [200_000, ["ISSUED", 0], 200_000], "หลังใบ 1");
    const s2 = await genIssue("M2", "S:2026-11:2"); const o = await oState("M2"); await refresh("M2");
    eq([o.charge[s1] ?? 0, o.charge[s2] ?? 0, o.billed, await cache(s1), await cache(s2)], [200_000, 400_000, 600_000, ["ISSUED", 0], ["ISSUED", 0]], "หลังใบ 2 (charge ใบ 1 ไม่เปลี่ยน)"); eq(await invViol([tA]), [], "ค่าคงที่"); eq(await s4("M2"), [], "S4");
  });
  await st("N-10", "[service] F4 (KW): ยืนยันจริง (whtSatang snapshot 3,150) · แก้คอลัมน์ AgentCommission.whtSatang = 2,000 · ยกเลิก 50% A23 เท็จ ⇒ clawbackWhtSatang = mulDivHalfUp(2,000, 350,000, 700,000) = 1,000 (ตามคอลัมน์ ไม่ใช่ 1,575 ของ snapshot)", async () => {
    await needMig(); T("cancelAgencyBooking"); const b = await mkConf("KW", { pct: 50 }); await q(`UPDATE "AgentCommission" SET "whtSatang" = 2000 WHERE "bookingId" = $1`, [b.id]);
    V(await cx(b), "ยกเลิก"); const c = await commOf(b.id); eq([N(c.whtSatang), N(c.clawbackWhtSatang), N(c.clawbackSatang)], [2_000, 1_000, 52_500], "ตามคอลัมน์");
  });
  await st("N-11", "[service] VOID ใบร่างเมื่อใบก่อนหน้า PAID ด้วยเครดิต (VP): ใบ 1 = b1 718,150 · รับ −718,150 ⇒ PAID · ร่าง S:2026-11:2 (ผูกรับเงิน) · VOID ร่าง ⇒ ok · ใบ 1 ยัง PAID paid 718,150 · B 0 · S4", async () => {
    needSvc(); await needMig(); await seed("VP", CHARGE_SET4("2026-11-05")); const s1 = await genIssue("VP", "S:2026-11:1"); await seed("VP", [["PAYMENT", -R0, "2026-11-20"]]);
    const d = V(await gen("VP", "S:2026-11:2"), "ร่าง"); V(await voidSt(d.statementId), "VOID ร่าง"); await refresh("VP"); eq([await cache(s1), await oBilled("VP")], [["PAID", R0], 0], "หลัง VOID ร่าง"); eq(await s4("VP"), [], "S4");
  });
  await st("N-12", "[service] F2: agentOverdueOfTx ของเอเจนซี่ PAY_NOW (PN) · WALLET (WL) · CREDIT ไม่มีใบออกแล้ว (EMP) ⇒ false โดยไม่มีคิวรีใดอ่าน \"AgentLedgerEntry\" (ตัวดักคิวรีของพูลแอป) · ตัวควบคุม: เอเจนซี่ที่มีใบเลยกำหนด (PTC) ⇒ มีคิวรีอ่านสมุด", async () => {
    needSvc(); ok(FX.c, "G-7 ยังไม่ผ่าน"); const run = async (k: string) => { QLOG.length = 0; QLOGGING = true; try { const r = await overdue(k, NOWD); return { r, n: QLOG.filter((x) => /"AgentLedgerEntry"/.test(x.text)).length, all: QLOG.length }; } finally { QLOGGING = false; } };
    const pn = await run("PN"), wl = await run("WL"), em = await run("EMP"), ctl = await run("PTC"); INFO.push(`N-12: คิวรี (อ่านสมุด/ทั้งหมด) PN ${pn.n}/${pn.all} · WL ${wl.n}/${wl.all} · EMP ${em.n}/${em.all} · PTC ${ctl.n}/${ctl.all}`);
    ok(ctl.all > 0 && ctl.n > 0, `ตัวควบคุม: ตัวดักไม่เห็นคิวรีอ่านสมุดของ PTC (${fmt(ctl)})`); eq([pn.r, wl.r, em.r, pn.n, wl.n, em.n], [false, false, false, 0, 0, 0], "ไม่อ่านสมุด");
  });
  await st("N-13", "[db] F1/F2 EXPLAIN: แถวสมุดร้านอื่น 50,000 แถว (ร้าน B · บัญชี BBX · ANALYZE) · คิวรีจริงของแอปที่แตะ \"AgentLedgerEntry\" ขณะ agentOverdueOfTx(PTC) · refresh(PTC) · VOID ที่ถูกบล็อก (HAS_PAYMENTS · VHP) ⇒ EXPLAIN ไม่มี Seq Scan on AgentLedgerEntry · เวลา = ข้อมูล", async () => {
    needSvc(); await needMig(); ok(FX.c && FX.vhp, "G-7/V-4 ยังไม่ผ่าน");
    const t0 = performance.now(); await q(`INSERT INTO "AgentLedgerEntry" ("id", "tenantId", "agentAccountId", "unitId", "seq", "kind", "amountSatang", "bookingKind", "bookingId", "idempotencyKey", "actorId", "createdAt")
      SELECT 'qcbulk' || $4 || g, $1, $2, $3, g, 'CHARGE', 100, 'TRIP', 'bkqcbulk' || g, 'qcbulk:' || $4 || ':' || g, 'qc', now() FROM generate_series(1, 50000) g`, [tB, ACC.BBX, uB, STAMP]);
    await q(`UPDATE "AgentBalance" SET "balanceSatang" = 5000000, "lastSeq" = 50000 WHERE "agentAccountId" = $1`, [ACC.BBX]); await q(`ANALYZE "AgentLedgerEntry"`); const tIns = performance.now() - t0;
    QLOG.length = 0; QLOGGING = true; const tt: number[] = [];
    try { for (let i = 0; i < 3; i++) { const a0 = performance.now(); await overdue("PTC", NOWD); tt.push(performance.now() - a0); } await refresh("PTC"); await voidSt(FX.vhp); } finally { QLOGGING = false; }
    const qs = [...new Map(QLOG.filter((x) => /"AgentLedgerEntry"/.test(x.text) && !/^\s*(SAVEPOINT|RELEASE|ROLLBACK)/i.test(x.text)).map((x) => [x.text, x])).values()]; ok(qs.length > 0, "ตัวดักไม่เห็นคิวรีสมุด");
    const seq: string[] = []; let planned = 0; for (const x of qs) { let plan = ""; try { plan = (await pool.query(`EXPLAIN ${x.text}`, x.values)).rows.map((r) => String(Object.values(r)[0])).join("\n"); planned++; } catch (e) { INFO.push(`N-13: EXPLAIN ไม่ได้ (${errMsg(e).slice(0, 80)}) · ${x.text.replace(/\s+/g, " ").slice(0, 100)}`); continue; } if (/Seq Scan on "?AgentLedgerEntry"?/.test(plan)) seq.push(`${x.text.replace(/\s+/g, " ").slice(0, 140)} ⇒ ${plan.split("\n").find((l) => /Seq Scan on "?AgentLedgerEntry/.test(l))?.trim()}`); }
    INFO.push(`N-13: แทรก 50,000 แถว+ANALYZE ${Math.round(tIns)} ms · คิวรีสมุดที่ EXPLAIN ${qs.length} · agentOverdueOfTx(PTC) หลังมีแถวร้านอื่น ${tt.map((x) => Math.round(x)).join("/")} ms`);
    const ctl = (await pool.query(`EXPLAIN SELECT sum("amountSatang") FROM "AgentLedgerEntry" WHERE "kind" = 'CHARGE' AND "amountSatang" = $1`, [100])).rows.map((r) => String(Object.values(r)[0])).join(" ");
    ok(/Seq Scan on "?AgentLedgerEntry/.test(ctl), `ตัวควบคุม: คิวรีไม่มีดัชนีต้องเห็น Seq Scan (${ctl.slice(0, 120)})`);
    ok(planned > 0, "EXPLAIN ไม่ได้สักคิวรี"); eq(seq, [], "Seq Scan บน AgentLedgerEntry");
  });

  // ═══════════════ Z ปิดท้าย ═══════════════
  section("Z", "ปิดท้าย");
  const anyRan = () => cks.some((c) => c.res === "PASS" && /^(G|I|V|OD|C)-\d+$/.test(c.id));
  await st("Z-1", "[db] B1–B3 + S1 S2 S3 S5 + ผูกใบที่ถูก ร้าน A B หลังทั้งชุด", async () => { ok(anyRan(), `${NB}: ยังไม่มีข้อ a1 ใดผ่าน`); eq(await invViol([tA, tB]), [], "ค่าคงที่"); });
  await st("Z-2", "[db] S4 ทุกบัญชีที่มีใบ (หลัง refresh): แคช status/paidSatang = การกระจายแบบอ้างอิง · B ≤ Σ max(0, charge) (ข้ามบัญชีที่ B สองสูตรต่างกัน — OA-15)", async () => {
    ok(anyRan(), `${NB}: ยังไม่มีข้อ a1 ใดผ่าน`); const bad: string[] = [];
    for (const k of ACC_KEYS) { if (!(await stsOf(k)).some((s) => ["ISSUED", "PARTIAL", "PAID"].includes(String(s.status)))) continue; await refresh(k); bad.push(...(await s4(k))); }
    eq(bad.slice(0, 6), [], "S4");
  });
  await st("Z-3", "[db] R3: ไม่มีแถวสมุดของร้าน A ที่ settledAt/settlesStatementId/whtCertDocId ถูกตั้ง · ใบทุกใบ whtCertSatang NULL · billingNoteDocId NULL", async () => {
    ok(anyRan(), `${NB}: ยังไม่มีข้อ a1 ใดผ่าน`);
    eq(N((await q<Rec>(`SELECT count(*)::int AS n FROM "AgentLedgerEntry" WHERE "tenantId" = $1 AND ("settledAt" IS NOT NULL OR "settlesStatementId" IS NOT NULL OR "whtCertDocId" IS NOT NULL)`, [tA]))[0]?.n), 0, "สมุด");
    eq(N((await q<Rec>(`SELECT count(*)::int AS n FROM "AgentStatement" WHERE "tenantId" = $1 AND ("whtCertSatang" IS NOT NULL OR "billingNoteDocId" IS NOT NULL)`, [tA]))[0]?.n), 0, "ใบ");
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
console.log(`\n===== QC TRIPS A1.6a1 · ใบแจ้งยอดรายงวดเอเจนซี่ (migration · แกน · สร้าง/ออก/VOID · clawbackWht · ค้างเกินกำหนด) =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} · ข้าม ${skipped.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`แดง "ยังไม่สร้าง": ${notBuilt.join(" ") || "ไม่มี"} · พัง (ข้อสอบ/ฟิกซ์เจอร์): ${broken.join(" ") || "ไม่มี"} · แดงอื่น: ${otherRed.join(" ") || "ไม่มี"}`);
console.log(`ข้อชั่วคราว (รอผู้คุม): ${PROVISIONAL.join(" ") || "ไม่มี"}`);
for (const i of INFO) console.log(`ℹ️ ${i}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), notBuilt, broken, otherRed, skipped: skipped.map((c) => c.id), provisional: PROVISIONAL, groups: groupsOut })}`);
process.exit(exitCode);

// ═══════════════ OA คำแนะนำของผู้เขียนข้อสอบ (สัญญาที่ข้อสอบตรึงในจุดที่ใบ/มติไม่ชัด) ═══════════════
// OA-1  ชั้น trips ใช้รหัส SellErrorCode (ไม่มี BAD_STATE/STALE): BAD_STATE ของใบ ⇒ STATE_CONFLICT + details.reason (PREV_DRAFT NOT_CREDIT_METHOD ACCOUNT_NOT_ACTIVE NOT_DRAFT NOT_LATEST HAS_PAYMENTS) · STALE ⇒ STATE_CONFLICT reason STALE · ชั้น agency (a2) แปลงเป็น BAD_STATE/STALE
// OA-2  ส่งออกจาก facade @/lib/modules/trips: generateStatement issueStatement voidStatement (ctx แบบ parseCtx · ctx.now = เวลาตัดสิน · AGENT ⇒ FORBIDDEN) · refreshStatementStatusesInTx(tx, ctx, {agentAccountId}) ส่งออกจาก trips/agent-statement.ts (ถือ 2f เอง · เขียนแคช status/paidSatang/version เฉพาะใบที่เปลี่ยน)
// OA-3  แกนบริสุทธิ์ trips/agent-statement-core.ts: periodOf(cycle, 'YYYY-MM-DD') → {periodKey, periodFrom, periodTo} · parsePeriodKey(key) → {cycle, periodFrom, periodTo} | null · lastClosedPeriod(cycle, now, tz) → {periodKey, periodFrom, periodTo, periodEnd: Date}
//       dueOf(periodTo, termDays, tz) → {dueDate, dueAt: Date} · statementLinesOf(rows {kind, amountSatang}[], openingSatang) → ช่องชื่อตามคอลัมน์ AgentStatement + chargeSatang · allocateStatements(B, [{id, chargeSatang}] เก่า→ใหม่) → [{id, allocSatang, paidSatang, status}] ลำดับเดิม
//       agingOf([{allocSatang, dueDate}], asOf 'YYYY-MM-DD') → {notDue, d1_30, d31_60, d61_90, d90p} · statementCodeOf(periodTo, agentCode, n) · เลขเป็น number หรือ bigint ก็ได้ (ข้อสอบแปลง Number)
// OA-4  ลำดับตรวจของ generateStatement: NOT_FOUND → VALIDATION (PERIOD_KEY → PERIOD_OPEN) → ACCOUNT_NOT_ACTIVE → NOT_CREDIT_METHOD → (ใต้ 2f) ใบไม่ VOID งวดเดียวกัน ⇒ created:false → PREV_DRAFT → PERIOD_BEFORE_LAST → ไม่มีแถว ⇒ empty:true (statementId null · code null)
// OA-5  issueStatement คืน status = แคชหลังกระจาย (ISSUED/PARTIAL/PAID) ไม่ใช่ "ISSUED" ตายตัว · dueAt = ค่าบนใบ · warnings = [{code,…}] หรือ string[] (ข้อสอบรับทั้งสอง) · DUE_PASSED เมื่อ ctx.now > dueAt · ออกซ้ำ (ISSUED+) ด้วยรุ่นใดก็ได้ ⇒ replayed true
// OA-6  paidSatang ของใบนับเงินรับในงวดที่ผูกใบด้วย (ก หลังออก = PARTIAL 500,000) — ตาม §2.4 ตรงตัว
// OA-7  (แก้ตามมติรอบ 3) HAS_PAYMENTS ⇔ มีแถว PAYMENT/WALLET_TOPUP ของเอเจนซี่ที่ seq > lastSeq ของใบ (มติไม่ระบุว่า lastSeq = seq สูงสุดที่ผูก หรือหัวสมุดตอนสร้าง — ข้อสอบไม่ตรึง: รับเงินทุกข้อเกิดหลังสร้างใบ) · เงินรับในงวด/เครดิตยกเลิกไม่บล็อก — V-4 V-6 V-8
// OA-8  VOID คืน {status:"VOID", unbound, replayed} · VOID ร่างได้ · reason 1–120 ตัว · ไม่ปลด settledAt (R3 ไม่ตั้งอยู่แล้ว)
// OA-9  ใบแรกหลัง VOID ได้เลขลำดับถัดไป (ตัวนับไม่ย้อน · ST-6911-<code>-2)
// OA-10 periodFrom บนใบ = max(ต้นงวด, prev.periodTo + 1) · prev = ใบไม่ VOID ล่าสุด · ไม่มี prev ⇒ ต้นงวด (แม้ผูกแถวก่อนหน้า — m-7/m-8)
// OA-11 periodKey ที่ส่งเองต้องเป็นรอบใดก็ได้ที่ parse ผ่าน — ข้อสอบไม่ตรึง (ใช้รอบตรง A15 เสมอ)
// OA-12 agentOverdueOfTx(t, tenantId, agentAccountId, now) ลายเซ็นเดิม · true ⇔ มีใบ ISSUED+ ที่ alloc > 0 และ dueAt < now (คำนวณจาก B + allocate · ไม่อ่านแคช)
// OA-13 cancellationOf คืนช่องใหม่ clawbackWhtSatang (R4) · agency-cancel.ts เขียนลง AgentCommission ใน UPDATE เดียวกับ clawbackSatang
// OA-14 audit/event ของใบ: ข้อสอบไม่ตรึงชื่อ (R8 ตัด event) · การปฏิเสธต้องไม่เขียน audit/outbox
// OA-15 (มติรอบ 4 R1‴) charge_k = Σ ชุด CHARGE ที่ผูกใบ k + Σ แถวยกเลิก ≤ 0 ของการจองเหล่านั้น (ผูกที่ใดก็ได้) + Σ ยอดบวกอื่นที่ผูกใบ k · เครดิตทั่วไป = PAYMENT WALLET_TOPUP ยอดลบเดี่ยวอื่น · B = max(0, Σ charge + Σ เครดิตทั่วไป) ≡ max(0, balance − เดบิตเปิดสุทธิ)
// OA-16 (รูปเดิม · นิยามอินพุตแก้ตาม R1‴) billedSatangOf(balanceSatang, openRows [{kind, amountSatang, bookingId}]) → number — openRows = แถวที่ยังไม่ผูก/ผูก DRAFT ∪ แถว CANCELLATION ≤ 0 (ผูกใบใดก็ได้) ของการจองที่ชุด CHARGE ยังเปิด · CANCELLATION ≤ 0 เป็นเดบิตเปิดเมื่อชุด CHARGE ของการจองอยู่ใน openRows


