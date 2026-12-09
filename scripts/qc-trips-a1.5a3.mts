// QC — TRIPS A1.5a3 · ยืนยันการจองของเอเจนซี่ (CREDIT · WALLET · PAY_NOW) + รับยอดส่ง + ตัวเขียนชุดของการจอง + ตะเข็บ booking.ts / cancel-departure.ts
// oracle ของผู้เขียนข้อสอบ — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบตามมติ)
// ใบสั่ง: ledger/trips-briefs/A1.5.md "A1.5a3 — ใบสรุปปัจจุบัน" (ชนะ §0–§8) + §4.4 · OQ126–128 ของใบ = OQ130–132 ในทะเบียน (ค่าที่แนะนำใช้แล้ว)
//   ทางเข้าเอเจนซี่ (confirmAgentBooking/myMoney) = a3b · ยกเลิก = a4 · กติกาประหยัด: ไม่มีงบบรรทัด · ไม่มีข้อยกเว้นขอบเขตในชุดอื่น
// กลุ่ม: PC ตัวควบคุม · S ไฟล์ต้องห้าม/ตัวเขียนเดียว/ส่งออก/event · B CREDIT (0151) · W WALLET · D ตัดสินวงเงิน · G ด่าน · I กันซ้ำ · P PAY_NOW + รับยอดส่ง
//        R ตัวเขียนชุดการจอง · C ร้านยกเลิกรอบ (B-1) · O ทางเดิม · K ติดต่อ/การตลาด/manifest · X ตัวควบคุมการจองตรง · ST พายุ · Z ปิดท้าย
//   ข้อที่ของยังไม่มี ⇒ "ยังไม่สร้าง (not built)" · ข้อที่ใบไม่ระบุรูป = [ชั่วคราว]
// 🔴 ร้านชั่วคราว slug `trips-a15c-*` ลบใน finally · hold/โควตา/การจองดิบ = ฟิกซ์เจอร์ (ปรับตัวนับให้ I1–I4 ถูก) · ยอดยกมา = ADJUSTMENT ดิบ
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a1.5a3.mts
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { changedOnlyByMainMerge, fromMainMerge } from "./trips-main-merge.mjs";
import { scopeInfo } from "./trips-scope-info.mjs"; // ORACLE-EDIT A1.6: ข้อขอบเขตเป็นข้อมูล (TRIPS-PROCESS-LEAN §2)
import { AGENCY_BALANCE_DRIFT_SQL } from "./trips-agency-invariants.mjs";
import { PRODUCT_RACHA, TRIPS_AS_OF } from "./trips-fixture.mjs";
import { A15A3B_FILES, A15A4_FILES } from "./trips-lane-a15.mjs"; // ORACLE-EDIT A1.5a3b รอบ 1

const LABEL = "qc-trips-a1.5a3";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
// ═══════════════ harness (แบบ qc-trips-a1.4a2) ═══════════════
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
    if (b0 && g0) { const left = (await g0(INV_TIDS)).filter((v) => !b0.has(v)); if (left.length) throw new AssertFail(`ข้อนี้ทิ้งค่าคงที่ L1–L3/L11 ผิดไว้: ${fmt(left.slice(0, 4))}`); }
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
const git = (args: string[]) => { try { return execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `a15cqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-a15c-";
const EMAIL_PREFIX = "trips-a15c-";
const IDN_MARK = "a15cqc";
const CTL_PREFIX = "_qc_a15c_ctl_";
const HOUR = 3_600_000, DAY = 86_400_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const key = (p = "k") => `qcA15c${p}${hex(6)}`;
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const isDeadlock = (r: Rec) => /40P01|deadlock|P2034/i.test(`${String(r.e ?? "")} ${String(r.pg ?? "")} ${String(r.message ?? "")}`);



// ═══════════════ สเปก (ใบสรุป a3) ═══════════════
const TM = "src/lib/modules/trips/", AM = "src/lib/modules/agency/";
const WRITER = TM + "agent-ledger.ts", BOOKING_FILE = TM + "agency-booking.ts";
const CLOSE_FILE = TM + "close.ts"; // ORACLE-EDIT T1.5a2 (ผู้เขียนข้อสอบ T1.5 รอบตรวจซ้ำ): ใบ T1.5 §3 2e + มติ M5/OQ184 ให้ปิดทริปเปลี่ยน PENDING → EARNED/VOID — อนุญาตแบบมีเงื่อนไข (ข้อ S-2b) ไม่ใช่ตัวเขียนอิสระ
const CLOSE_WRITERS = [CLOSE_FILE, TM + "jobs.ts"]; // ORACLE-EDIT T1.5a2 (มติรอบ 6): ไฟล์งานที่ผู้สร้างอาจย้ายตัวเขียนของปิดทริปไป — เงื่อนไขเดียวกับ close.ts (S-2b)
const COMMISSION_WRITERS = [BOOKING_FILE, TM + "agency-cancel.ts", TM + "agency-link.ts", ...CLOSE_WRITERS]; // ORACLE-EDIT A1.8 (รอบตรวจซ้ำ · ผู้เขียนข้อสอบ A1.8a): แถว AgentCommission PAYOUT ของการจองผ่านลิงก์เขียนใน trips/agency-link.ts (ใบ A1.8 §6 · OE-12) — กฎอื่นของ S-2 คงบังคับ
const A3_FNS = ["prepareAgencyConfirm", "confirmAgencyHoldInTx", "recordAgencyRemittance", "agentMoneyFactsOf"] as const;
const EV_EXCEEDED = "agency.credit.exceeded";
const ADULT = PRODUCT_RACHA.adultSatang, CHILD = PRODUCT_RACHA.childSatang, PARK_ADULT = PRODUCT_RACHA.parkAdultSatang, PARK_CHILD = PRODUCT_RACHA.parkChildSatang;
/** §4.4 ก (ของข้อสอบ) */
const CHARGE_SET: [string, number][] = [["CHARGE", 700_000], ["CHARGE_PASS_THROUGH", 120_000], ["COMMISSION_NETTED", -105_000], ["WHT_GROSSUP", 3_150]];
const R0 = 718_150, L0 = 15_000_000;
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
/** ข้อความไทยของเหตุใหม่ (ใบสรุป "ข้อความ") */
const MSG_A3: Record<string, string> = {
  CREDIT_LIMIT: "ยอดเกินวงเงินของเอเจนซี่", WALLET_INSUFFICIENT: "ยอดในกระเป๋าเอเจนซี่ไม่พอ", OVERDUE: "เอเจนซี่มียอดค้างชำระเกินกำหนด", CREDIT_LIMIT_EXCEEDED: "ยืนยันแล้ว แต่ยอดเกินวงเงินของเอเจนซี่",
  SHOP_COLLECTS_A18: "การจองที่ร้านเก็บเงินเองยังไม่เปิดผ่านช่องทางนี้", AMOUNT_MISMATCH: "ยอดที่รับต้องเท่ายอดส่งร้านของการจองนี้", NOT_AGENCY_PAY_NOW: "การจองนี้ไม่ใช่แบบเอเจนซี่จ่ายทันที",
  REFERENCE_SEEN: "เลขอ้างอิงนี้เคยบันทึกในสมุดเอเจนซี่แล้ว — ตรวจว่าไม่ใช่เงินก้อนเดียวกัน", REFS_OWNER: "ข้อมูลอ้างอิงของรายการไม่ตรงกับการจอง",
};
/** ใบสรุป a3 "ห้ามแตะ" */
const FORBIDDEN_A3 = [
  ...["state", "capacity", "capacity-core", "capacity-service", "quota", "pricing", "pricing-core", "snapshot", "booking-core", "money", "money-core", "refund", "late-payment", "departures", "departures-core", "manifest", "report-core", "notify", "booking-screens"].map((f) => `${TM}${f}.ts`),
  AM, "src/lib/platform", "src/lib/core", "src/lib/modules/approval", "src/lib/modules/account", "src/lib/modules/pos", "prisma", "src/app", "src/components", "src/messages",
];
/** ไฟล์ในโฟลเดอร์ห้ามที่ใบอนุญาต */
const ALLOWED_IN_FORBIDDEN_DIRS = [AM + "agent-money.ts"];
const sha256h = (s: string) => createHash("sha256").update(s).digest("hex");

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 30 });
// ═══ พูลของแอปที่ข้อสอบวัดได้ (มติ §11 R-2) — ข้อสอบสร้าง PrismaClient ของแอปเองก่อน import @/lib/core/db (db.ts ใช้ globalThis.prisma ถ้ามี)
//   รูปเดียวกับ db.ts (PrismaPg + transactionOptions 30 วิ / 10 วิ) แต่ส่ง pg.Pool ของข้อสอบเข้า adapter ⇒ บันทึกคำสั่งต่อการเชื่อมต่อ + ลดความจุชั่วคราวได้ · ไม่แตะ src/ ไม่แตะ .env
type QLog = { c: number; sql: string };
const QLOG: QLog[] = [];
let QLOGGING = false, CID = 0, APP_POOL_ERR = "";
const appPool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
appPool.on("connect", (client: pg.PoolClient) => {
  const id = ++CID; const cl = client as unknown as Rec; const orig = (cl.query as AnyFn).bind(client);
  cl.query = (...a: unknown[]) => { if (QLOGGING) { const x = a[0]; QLOG.push({ c: id, sql: typeof x === "string" ? x : String(R(x).text ?? "") }); } return orig(...a); };
});
appPool.on("error", () => undefined);
async function presetAppPrisma(): Promise<void> {
  try {
    const g = globalThis as unknown as { prisma?: unknown };
    if (g.prisma) { APP_POOL_ERR = "มี prisma อยู่ก่อนแล้ว"; return; }
    const PCm = (await import("@prisma/client")) as unknown as Rec, AD = (await import("@prisma/adapter-pg")) as unknown as Rec;
    const adapter = new (AD.PrismaPg as new (p: unknown) => Rec)(appPool);
    if (adapter.externalPool !== appPool) { APP_POOL_ERR = "adapter ไม่รับพูลของข้อสอบ"; return; }
    g.prisma = new (PCm.PrismaClient as new (o: unknown) => unknown)({ adapter, transactionOptions: { timeout: 30_000, maxWait: 10_000 } });
  } catch (e) { APP_POOL_ERR = errMsg(e); }
}
/** ทำ f ขณะพูลแอปมีการเชื่อมต่อว่างได้ไม่เกิน free (จองที่เหลือไว้ · เพดาน max ชั่วคราว) */
async function withAppPoolFree<T>(free: number, f: () => Promise<T>): Promise<T> {
  const P = appPool as unknown as { options: { max: number }; totalCount: number };
  const oldMax = P.options.max; const cap = Math.max(P.totalCount, free); P.options.max = cap; const held: pg.PoolClient[] = [];
  try { for (let i = 0; i < cap - free; i++) held.push(await appPool.connect()); return await f(); }
  finally { for (const h of held) h.release(); P.options.max = oldMax; }
}
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => {
  for (let i = 0; ; i++) {
    try { return (await pool.query<T>(sql, params)).rows; } catch (e) { if (i < 2 && /ECONNRESET|terminat|Connection terminated/i.test(errMsg(e))) { await sleep(1500); continue; } throw e; }
  }
};
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string, fresh = false) => { if (fresh || !colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [t])); return colCache.get(t) ?? []; };
const hasCol = async (t: string, c: string) => (await cols(t)).some((x) => x.column_name === c);
const pgCode = (e: unknown) => String((e as { code?: unknown }).code ?? "");
/** INSERT ของฟิกซ์เจอร์: เติมช่อง NOT NULL ที่ไม่ให้ · strict = false ⇒ ตัดคอลัมน์ที่ยังไม่มี (ก่อน migration) */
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
async function codesC(steps: (string | [string, Rec])[], commit = false): Promise<string[]> {
  return pgTx(async (c) => {
    const out: string[] = [];
    for (const s of steps) {
      await c.query("SAVEPOINT s");
      try { if (typeof s === "string") await c.query(s); else await insertRow(s[0], s[1], c, true); out.push(""); await c.query("RELEASE SAVEPOINT s"); }
      catch (e) { if (e instanceof AssertFail) throw e; out.push(`${pgCode(e) || errMsg(e)}:${String(R(e).constraint ?? "")}`); await c.query("ROLLBACK TO SAVEPOINT s"); }
    }
    return out;
  }, commit);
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

// ═══════════════ ค่าคงที่ L1 L2 L3 L11(ก) (§1.8) ═══════════════
async function ledgerViol(tids: string[]): Promise<string[]> {
  if (!(await cols("AgentLedgerEntry")).length) return [];
  const out: string[] = [];
  for (const r of (await pool.query(AGENCY_BALANCE_DRIFT_SQL, [tids])).rows as Rec[]) out.push(`${String(r.rule)} ${String(r.agentAccountId)} b${String(r.balanceSatang)} Σ${String(r.ledgerSatang)} last${String(r.lastSeq)} max${String(r.maxSeq)} n${String(r.entries)}`);
  for (const r of await q<{ a: string }>(`SELECT b."agentAccountId" AS a FROM "AgentBalance" b JOIN "AgentAccount" a ON a.id = b."agentAccountId" WHERE (a."tenantId" = ANY($1::text[]) OR b."tenantId" = ANY($1::text[])) AND a."tenantId" <> b."tenantId"`, [tids])) out.push(`L1 ${r.a}`);
  for (const r of await q<{ id: string }>(`SELECT e.id FROM "AgentLedgerEntry" e JOIN "AgentAccount" a ON a.id = e."agentAccountId" WHERE (a."tenantId" = ANY($1::text[]) OR e."tenantId" = ANY($1::text[])) AND a."tenantId" <> e."tenantId"`, [tids])) out.push(`L11a ${r.id}`);
  return out;
}
invGuard = ledgerViol;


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
  const tf = (n: string): AnyFn | null => (typeof TRI.mod?.[n] === "function" ? (TRI.mod[n] as AnyFn) : null);
  const T = (n: string): AnyFn => { const f = tf(n); if (!f) throw new AssertFail(`${NB}: facade trips ไม่มี ${n}${TRI.err ? ` (${TRI.err.slice(0, 80)})` : ""}`); return f; };
  const AG = (n: string): AnyFn => { const f = AGI.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`${NB}: facade agency ไม่มี ${n}`); return f as AnyFn; };
  const S = (n: string): AnyFn => { const f = SETI.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`settings ไม่มี ${n}`); return f as AnyFn; };
  /** ทาง a3 สร้างแล้วหรือยัง (ส่งออกจาก facade trips · ใบ a3 ข้อ 1/5) — ข้อที่ตรึงพฤติกรรมใหม่ของไฟล์เดิมใช้เป็นประตู notBuilt */
  const needA3 = () => { for (const n of A3_FNS) T(n); };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return Array.isArray(r) ? { ok: true, value: r } : asRec(r) ?? { ok: "NONE" }; } catch (e) { const x = R(e); return /Abort$/.test(String(x.name ?? "")) ? { ok: false, code: x.code, details: x.details, thrown: true } : { ok: "THROW", e: errMsg(e), pg: pgCode(e) }; } };
  const inTx = async (tenantId: string, unitId: string, body: (tx: unknown) => Promise<unknown>): Promise<Rec> => {
    const td = DBI.mod?.tenantDb; if (typeof td !== "function") throw new AssertFail(`โหลด tenantDb ไม่ได้ (${DBI.err.slice(0, 80)})`);
    const db = R((td as AnyFn)({ tenantId, unitId }));
    const tr = db.$transaction as ((f: (tx: unknown) => Promise<unknown>, o?: Rec) => Promise<unknown>) | undefined;
    if (typeof tr !== "function") throw new AssertFail("tenantDb ไม่มี $transaction");
    try { const r = await tr.call(db, body, { timeout: 90_000, maxWait: 90_000 }); const rr = asRec(r); return rr && "ok" in rr ? rr : { ok: true, value: r }; }
    catch (e) { const x = e as { code?: unknown; details?: unknown; name?: unknown }; return /Abort$/.test(String(x.name ?? "")) || (typeof x.code === "string" && /^[A-Z_]+$/.test(x.code) && !/^P\d/.test(x.code)) ? { ok: false, code: x.code, details: x.details, thrown: true } : { ok: "THROW", e: errMsg(e), pg: String(x.code ?? "") }; }
  };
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
  await st("PC-1", "[db] ฐานต่อได้ · ตารางที่ข้อสอบใช้มีครบ (สมุด · คอมฯ · การจอง · hold · ตะกร้า · แถวผล T1.6 · outbox) · คอลัมน์ a1 ของสมุด · ตารางควบคุมสร้างได้", async () => {
    for (const t of ["AgentLedgerEntry", "AgentBalance", "AgentCommission", "TripBooking", "TripBookingItem", "TripHold", "SellBasket", "TripDepartureCancelOutcome", "OutboxEvent", "TripPaymentDue", "TripMoneyEvent", "AgentRequest", "AgentStopSell"]) ok((await cols(t)).length > 0, `ไม่มีตาราง ${t}`);
    ok(await hasCol("AgentLedgerEntry", "tender"), "ไม่มีคอลัมน์ a1"); ok(!ctlErr, ctlErr);
  });
  await st("PC-2", "[pure] เลขคิดมือ §4.4 ของข้อสอบ: ชุด CHARGE 700,000 + 120,000 − 105,000 + 3,150 = 718,150 · CREDIT 8,630,000 → 9,348,150 เหลือ 5,651,850 · 14,500,000 ⇒ 15,218,150 > 15,000,000 · WARN เหลือ −218,150 · 14,000,000 + 2×718,150 = 15,436,300 > L (สำเร็จ 1) · WALLET −1,000,000 → −281,850 → +436,300 · PAY_NOW +4 แถว −718,150 = 0 · แยก 700,000/2 = 350,000", () => {
    eq(CHARGE_SET.reduce((a, [, v]) => a + v, 0), R0, "Σ ชุด");
    eq([8_630_000 + R0, L0 - (8_630_000 + R0), 14_500_000 + R0, L0 - (14_500_000 + R0), 14_000_000 + R0 <= L0, 14_000_000 + 2 * R0 > L0], [9_348_150, 5_651_850, 15_218_150, -218_150, true, true], "CREDIT");
    eq([-1_000_000 + R0, -281_850 + R0, R0 - R0, 700_000 / 2], [-281_850, 436_300, 0, 350_000], "WALLET/PAY_NOW/แยก");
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

  // ── ฟิกซ์เจอร์ (แบบ qc-trips-a1.3: สินค้าราชา + ค่าอุทยาน + ราคา + ระดับ B ⇒ ราคาเอเจนซี่จริงผ่าน port) ──
  const tA = rid("ta"), tB = rid("tb");
  const uA = rid("ua"), uA2 = rid("ua2"), uB = rid("ub");
  const UNIT_TENANT: Record<string, string> = { [uA]: tA, [uA2]: tA, [uB]: tB };
  const USR: Record<string, string> = {}; const ACC: Record<string, string> = {};
  type Prod = { id: string; opt: string; unit: string; tenant: string; pt: Record<string, string> };
  const PRD: Record<string, Prod> = {};
  let setupErr = "", seq = 0;
  const actorOf = (role: string, userId: string) => ({ role, unitAccess: ["*"], permissions: {}, userId });
  const mkUser = async (tenant: string, k: string, role: string, perms: Rec = {}) => {
    const u = rid(`u${k}`);
    await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${k}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${k}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    USR[k] = u; return u;
  };
  const mkProd = async (key0: string, tenantId: string, unitId: string, currency = "THB") => {
    const id = rid(`p${key0}`), o = rid(`o${key0}`);
    await insertRow("TripProduct", { id, tenantId, unitId, slug: `a15cqc-${key0}-${STAMP}`.toLowerCase().replace(/[^a-z0-9-]/g, ""), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทดสอบ ${key0}` }), body: "{}", currency, deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z"), updatedAt: new Date() });
    await insertRow("TripOption", { id: o, tenantId, unitId, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    const pt: Record<string, string> = {};
    for (const [i, code] of ["ADULT", "CHILD", "INFANT"].entries()) pt[code] = await insertRow("TripPaxType", { id: rid(`pt${code}`), tenantId, unitId, productId: id, code, label: JSON.stringify({ th: code }), countsCapacity: code !== "INFANT", active: true, sortOrder: i, updatedAt: new Date() });
    await insertRow("TripExtra", { id: rid("xpark"), tenantId, unitId, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: PARK_ADULT, currency, commissionable: false, discountable: false, passThrough: true, taxKind: "NONE",
      name: JSON.stringify({ th: "ค่าอุทยาน" }), paxPrices: JSON.stringify({ ADULT: PARK_ADULT, CHILD: PARK_CHILD }), active: true, updatedAt: new Date() });
    for (const [code, amt] of [["ADULT", ADULT], ["CHILD", CHILD]] as const) await insertRow("TripPrice", { id: rid("pr"), tenantId, unitId, productId: id, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency, amountMinor: amt, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PRD[key0] = { id, opt: o, unit: unitId, tenant: tenantId, pt };
  };
  const setV = async (tenant: string, changes: Rec[]) => { const r = R(await S("setSettings")(actorOf("OWNER", tenant === tA ? USR.oa : USR.ob), { tenantId: tenant }, changes, { ackLegalWarn: true })); ok(r.ok === true, `setSettings: ${fmt(r)}`); };
  const agentSet = (acc: string, k: string, value: unknown): Rec => ({ key: k, scope: "AGENT", scopeId: acc, value });
  const mkAcc = async (k: string, tenant: string, o: { status?: string; unitIds?: string[]; balance?: number } = {}) => {
    const status = o.status ?? "ACTIVE"; let identityId: string | null = null;
    if (status !== "CLOSED") { identityId = rid(`i${k}`); const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ"; await insertRow("AgentIdentity", { id: identityId, displayName: `${IDN_MARK} ${k} ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE", updatedAt: new Date() }); }
    const id = rid(`acc${k}`);
    await insertRow("AgentAccount", { id, tenantId: tenant, identityId, kind: "AGENT", code: `Q${k}${hex(2)}`.toUpperCase().slice(0, 20), status, tierId: TIER[tenant] ?? null, partyId: rid("party"), unitIds: o.unitIds ?? [tenant === tA ? uA : uB], legalName: `${IDN_MARK} บจก. ${k}`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false,
      ...(status === "ACTIVE" ? { approvedAt: new Date() } : {}), ...(status === "SUSPENDED" ? { suspendedAt: new Date() } : {}), updatedAt: new Date() });
    await insertRow("AgentBalance", { agentAccountId: id, tenantId: tenant, updatedAt: new Date() });
    if (o.balance) {
      await insertRow("AgentLedgerEntry", { tenantId: tenant, agentAccountId: id, unitId: null, seq: 1, kind: "ADJUSTMENT", amountSatang: o.balance, approvalId: "apfx", reasonCode: "OTHER", reason: "ยอดยกมา (ฟิกซ์เจอร์)", idempotencyKey: `fx:${hex()}`, actorId: "qc" });
      await q(`UPDATE "AgentBalance" SET "balanceSatang" = $2, "lastSeq" = 1 WHERE "agentAccountId" = $1`, [id, o.balance]);
    }
    ACC[k] = id; return id;
  };
  const TIER: Record<string, string> = {};
  const PARK_TABLE_RATES = [{ label: "เกาะราชา", adultSatang: PARK_ADULT, childSatang: PARK_CHILD, diverSatang: null, effectiveFrom: "2026-11-01" }];
  try {
    await loadTenantTables();
    for (const [t, k] of [[tA, "a"], [tB, "b"]] as const) { await insertRow("Tenant", { id: t, name: `ทดสอบ A1.5a3 ${k}`, slug: `${SLUG}${STAMP}-${k}`, updatedAt: new Date() }); tenantIds.push(t); }
    for (const u of [uA, uA2, uB]) await insertRow("BusinessUnit", { id: u, tenantId: UNIT_TENANT[u], type: "TRIPS", status: "ACTIVE", name: `หน่วย ${u.slice(-5)}`, slug: `${SLUG}${u.slice(-8)}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    await mkUser(tA, "oa", "OWNER"); await mkUser(tB, "ob", "OWNER"); await mkUser(tA, "s1", "STAFF", { "trips.payment.record": true, "agency.money.receive": true });
    for (const [t, u] of [[tA, uA], [tA, uA2], [tB, uB]] as const) {
      const park = R(R(await S("resolveSetting")({ tenantId: t }, "trips.parkFee.table", { unitId: u })).value);
      await setV(t, [{ key: "trips.tax.vatRegistered", scope: "UNIT", scopeId: u, value: { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 } }, { key: "trips.parkFee.table", scope: "UNIT", scopeId: u, value: { ...park, shopRates: PARK_TABLE_RATES } }]);
    }
    await mkProd("A", tA, uA); await mkProd("SC", tA, uA); await mkProd("A2", tA, uA2); await mkProd("B", tB, uB);
    await setV(tA, [{ key: "trips.sell.confirmMode", scope: "PRODUCT", scopeId: PRD.SC.id, value: "SHOP_CONFIRMS" }]);
    for (const [t, own] of [[tA, "oa"], [tB, "ob"]] as const) {
      const r = R(await AG("ensureAgentTiers")({ tenantId: t, actorUserId: USR[own] }));
      ok(r.ok === true, `ensureAgentTiers: ${fmt(r)}`); TIER[t] = String(asArr(r.tiers).find((x) => x.code === "B")?.id ?? "");
    }
    await mkAcc("CR", tA, { balance: 8_630_000 }); await mkAcc("BLK", tA, { balance: 14_500_000 }); await mkAcc("WRN", tA, { balance: 14_500_000 }); await mkAcc("RACE", tA, { balance: 14_000_000 }); await mkAcc("LOW", tA, { balance: 8_630_000 });
    await mkAcc("WA", tA, { balance: -1_000_000 }); await mkAcc("PN", tA); await mkAcc("PN2", tA); await mkAcc("PNX", tA); await mkAcc("PNR", tA); await mkAcc("SU", tA, { balance: 0 }); await mkAcc("SC", tA); await mkAcc("OTH", tA); await mkAcc("IDEM", tA);
    await mkAcc("MIX", tA); await mkAcc("QTA", tA); await mkAcc("DIR", tA); await mkAcc("STORM", tA, { balance: 0 }); await mkAcc("BB", tB); await mkAcc("WR", tA); await mkAcc("CD", tA); await mkAcc("APR", tA); await mkAcc("MK", tA);
    const credit = (a: string, act = "BLOCK_NEW") => [agentSet(a, "agency.money.paymentMethod", "CREDIT"), agentSet(a, "agency.money.creditLimit", L0), agentSet(a, "agency.money.overLimitAction", act)];
    await setV(tA, [...credit(ACC.CR), ...credit(ACC.BLK), ...credit(ACC.WRN, "WARN_ONLY"), ...credit(ACC.RACE), ...credit(ACC.LOW), ...credit(ACC.SU), ...credit(ACC.OTH), ...credit(ACC.IDEM), ...credit(ACC.MIX), ...credit(ACC.QTA), ...credit(ACC.WR), ...credit(ACC.CD), ...credit(ACC.APR), ...credit(ACC.MK),
      agentSet(ACC.WA, "agency.money.paymentMethod", "WALLET"), agentSet(ACC.SC, "agency.money.collector", "SHOP_COLLECTS"), agentSet(ACC.STORM, "agency.money.paymentMethod", "CREDIT"), agentSet(ACC.STORM, "agency.money.creditLimit", 2_000_000_000), agentSet(ACC.STORM, "agency.money.overLimitAction", "BLOCK_NEW"),
      agentSet(ACC.MK, "agency.crm.customerContactRoute", "DIRECT"), agentSet(ACC.MK, "agency.crm.addToShopMarketing", true)]);
    await setV(tB, [...[agentSet(ACC.BB, "agency.money.paymentMethod", "CREDIT"), agentSet(ACC.BB, "agency.money.creditLimit", L0)]]);
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  INV_TIDS = [tA, tB];

  const NOW = new Date(TRIPS_AS_OF); const DEP_DATE = "2027-03-10";
  const mkDep = async (key0 = "A", o: { capacity?: number; cutoffAt?: Date } = {}): Promise<string> => {
    const p = PRD[key0]; const startsAt = new Date(BKK(DEP_DATE, "08:00").getTime() + (seq++ % 500) * 60_000); const id = rid("d");
    await insertRow("TripDeparture", { id, tenantId: p.tenant, unitId: p.unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate: DEP_DATE, startsAt, endsAt: new Date(startsAt.getTime() + 8 * HOUR),
      status: "OPEN", capacity: o.capacity ?? 24, sold: 0, held: 0, reserved: 0, minPax: 8, cutoffAt: o.cutoffAt ?? startsAt, version: 0, updatedAt: new Date() });
    return id;
  };
  const depRow = async (id: string) => (await q<Rec>(`SELECT * FROM "TripDeparture" WHERE id = $1`, [id]))[0] ?? {};
  const fxAllot = async (depId: string, acc: string, qty: number): Promise<string> => {
    const d = await depRow(depId); const id = rid("al");
    await insertRow("AgentAllotment", { id, tenantId: d.tenantId, agentAccountId: acc, productKind: "TRIP", slotId: depId, unitId: d.unitId, productId: d.productId, slotDate: DEP_DATE, qty, releaseAt: new Date(BKK("2027-03-01", "00:00")), updatedAt: new Date() });
    await q(`UPDATE "TripDeparture" SET reserved = reserved + $2 WHERE id = $1`, [depId, qty]); return id;
  };
  const fxHold = async (depId: string, acc: string, o: { allot?: string | null; qa?: number; qp?: number; purpose?: string; expiresAt?: Date } = {}): Promise<string> => {
    const d = await depRow(depId); const id = rid("h"); const qa = o.qa ?? 0, qp = o.qp ?? (o.qa ? 0 : 2);
    await insertRow("TripHold", { id, tenantId: d.tenantId, unitId: d.unitId, departureId: depId, bookingId: null, channel: "AGENT_PORTAL", agentAccountId: acc, allotmentId: o.allot ?? null, qtyPublic: qp, qtyAllot: qa, unitIds: [], purpose: o.purpose ?? "AGENT_HOLD",
      capKeyHash: hex(32), requestHash: hex(32), idempotencyKey: `ag:${acc}:qc${hex(6)}`, status: "ACTIVE", expiresAt: o.expiresAt ?? new Date(NOW.getTime() + 2 * HOUR), updatedAt: new Date() });
    if (qa > 0 && o.allot) { await q(`UPDATE "AgentAllotment" SET held = held + $2 WHERE id = $1`, [o.allot, qa]); await q(`UPDATE "TripDeparture" SET reserved = reserved - $2, held = held + $2 WHERE id = $1`, [depId, qa]); }
    if (qp > 0) await q(`UPDATE "TripDeparture" SET held = held + $2 WHERE id = $1`, [depId, qp]);
    return id;
  };
  const agentCtx = (acc: string, o: { unit?: string; tenant?: string; now?: Date } = {}): Rec => ({ tenantId: o.tenant ?? tA, unitId: o.unit ?? uA, channel: "AGENT_PORTAL", actor: { kind: "AGENT", agentAccountId: acc, agentUserId: "agu_qc_a15c" }, now: o.now ?? NOW, locale: "th" });
  const staffCtx = (user = "oa", o: { unit?: string; now?: Date } = {}): Rec => ({ tenantId: tA, unitId: o.unit ?? uA, channel: "COUNTER", actor: { kind: "STAFF", userId: USR[user] }, now: o.now ?? NOW, locale: "th" });
  const confirmIn = (hold: string, o: Rec = {}): Rec => ({ holdId: hold, pax: [{ paxTypeId: PRD.A.pt.ADULT, qty: 2 }], booker: { name: "Jonas Weber", phone: "+66812345678", email: "jonas@example.invalid" }, agentRef: "PTD-2291", expectedRemitSatang: R0, idempotencyKey: key("cf"), ...o });
  const prep = async (acc: string, hold: string, o: Rec = {}, c: Rec = {}) => { await AG("installAgencyPricingPort")(); return call(T("prepareAgencyConfirm"), agentCtx(acc, c), confirmIn(hold, o)); };
  const confirmTx = async (prepared: Rec) => { const f = T("confirmAgencyHoldInTx"); return inTx(tA, uA, (tx) => f(tx, prepared) as Promise<unknown>); };
  const confirmFull = async (acc: string, hold: string, o: Rec = {}) => { const p = await prep(acc, hold, o); if (p.ok !== true) return p; return confirmTx(R(p.value)); };
  const bk = async (id: string) => (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};
  const ledgerOf = async (bookingId: string) => q<Rec>(`SELECT * FROM "AgentLedgerEntry" WHERE "bookingId" = $1 ORDER BY seq`, [bookingId]);
  const rowsOf = async (acc: string) => q<Rec>(`SELECT * FROM "AgentLedgerEntry" WHERE "agentAccountId" = $1 ORDER BY seq`, [acc]);
  const headOf = async (acc: string) => (await q<Rec>(`SELECT "balanceSatang"::text AS b, "lastSeq" FROM "AgentBalance" WHERE "agentAccountId" = $1`, [acc]))[0] ?? null;
  const holdRow = async (id: string) => (await q<Rec>(`SELECT * FROM "TripHold" WHERE id = $1`, [id]))[0] ?? {};
  const countOf = async (sql: string, p: unknown[]) => (await q<{ n: number }>(sql, p))[0]?.n ?? -1;
  const bookingsOfAcc = async (acc: string) => countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "agentAccountId" = $1`, [acc]);
  const remit = async (bookingId: string, amount: number, o: Rec = {}, user = "oa") => { const b = await bk(bookingId); return call(T("recordAgencyRemittance"), staffCtx(user), { bookingId, expectedVersion: Number(b.version ?? 0), amountSatang: amount, tender: "TRANSFER", receivedAt: new Date(NOW.getTime() - HOUR), reference: "TRX-2026-1112-0151", idempotencyKey: key("rm"), ...o }); };
  /** ORACLE-EDIT A1.5a3 รอบ 1: การจองตรงผ่านบริการจริง (quoteTrips → bookTripsNow ผู้กระทำ STAFF) — ตัวควบคุมของทางตรง (แทนแถวดิบ policySnapshot "{}") */
  const lineA = (dep: string, a = 2): Rec => ({ productKind: "TRIP", unitId: uA, productId: PRD.A.id, slotId: dep, optionId: PRD.A.opt, pax: [{ paxTypeId: PRD.A.pt.ADULT, qty: a }], extras: [] });
  const mkDirect = async (dep: string, pay: "PAY_LATER" | "PAY_NOW" = "PAY_LATER"): Promise<string> => {
    const lines = [lineA(dep)]; const qt = V(await call(T("quoteTrips"), staffCtx(), { lines }, {}), "quoteTrips (การจองตรง)");
    const r = await call(T("bookTripsNow"), staffCtx(), { quote: { lines }, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("dir"), booker: { name: "ลูกค้าตรง ทดสอบ", phone: `08${String(10_000_000 + (Number.parseInt(hex(3), 16) % 89_999_999)).slice(-8)}` }, pay: { method: pay } }, {});
    ok(r.ok === true, `bookTripsNow (การจองตรง): ${fmt(r)}`); const id = String((asArr(r.value)[0] ?? {}).bookingId ?? ""); ok(id, `ไม่มี bookingId: ${fmt(r)}`); return id;
  };
  /** ผลรวมแถวสมุดของการจอง (L4) · ตามชนิด */
  const kindsOf = (rows: Rec[]) => rows.map((r) => [r.kind, r.amountSatang]);
  const invI = async (tids: string[]) => (await q<{ v: string }>(INV_SQL, [tids])).map((r) => r.v);
  /** ฐานไม่เปลี่ยน: การจอง/สมุด/คอมฯ/หัวสมุด ของบัญชี + hold */
  const snapAcc = async (acc: string, hold?: string) => JSON.stringify([await bookingsOfAcc(acc), (await rowsOf(acc)).length, await headOf(acc), await countOf(`SELECT count(*)::int AS n FROM "AgentCommission" WHERE "agentAccountId" = $1`, [acc]), hold ? [(await holdRow(hold)).status, (await holdRow(hold)).purpose, (await holdRow(hold)).bookingId] : null]);

  await st("PC-4", "[db] ฟิกซ์เจอร์: ร้าน A/B · สินค้าราชา (ผู้ใหญ่ 3,500 · อุทยาน 600 ส่งผ่าน) · ระดับ B · บัญชี CREDIT/WALLET/PAY_NOW + ยอดยกมา · ตั้งค่าเงิน/CRM ชั้น AGENT · สินค้า SHOP_CONFIRMS", () => ok(!setupErr && ACC.CR && PRD.SC, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`));
  await st("PC-5", "[service] ตัวควบคุมราคา (ของเดิม A1.3): quoteTripLine ของเอเจนซี่ระดับ B (port จริง) บนรอบใหม่ 2 ผู้ใหญ่ ⇒ เก็บ 820,000 · อุทยาน 120,000 · คอมฯ 105,000 · หัก 3,150 · ส่งร้าน 718,150 — ตัวเลขของทุกข้อข้างล่างมาจากฟิกซ์เจอร์จริง", async () => {
    ok(!setupErr, setupErr); await AG("installAgencyPricingPort")(); const d = await mkDep();
    const v = V(await call(T("quoteTripLine"), agentCtx(ACC.CR), { productKind: "TRIP", unitId: uA, productId: PRD.A.id, slotId: d, optionId: PRD.A.opt, pax: [{ paxTypeId: PRD.A.pt.ADULT, qty: 2 }], extras: [] }), "quote");
    const tot = R(v.totals), com = R(v.agent ?? R(v.commission)), wht = R(com.wht ?? v.wht);
    eq([tot.payableSatang, tot.passThroughSatang, com.commissionSatang, wht.whtSatang ?? com.whtSatang, com.remitToShopSatang], [820_000, 120_000, 105_000, 3_150, R0], "ราคาเอเจนซี่");
  });
  await st("PC-6", "[db] ตัวตรวจค่าคงที่ I1–I12 (A1.4) + L1–L3/L11 ของข้อสอบเขียวบนฟิกซ์เจอร์ · hold ฟิกซ์เจอร์ทำให้ held ตรง (I3) · ปลอม held +1 ⇒ จับได้", async () => {
    ok(!setupErr, setupErr); const d = await mkDep(); await fxHold(d, ACC.OTH);
    eq([await invI([tA]), await ledgerViol([tA, tB])], [[], []], "ฟิกซ์เจอร์");
    await q(`UPDATE "TripDeparture" SET held = held + 1 WHERE id = $1`, [d]);
    try { ok((await invI([tA])).some((x) => x.startsWith("I3 ")), "ไม่จับ I3"); } finally { await q(`UPDATE "TripDeparture" SET held = held - 1 WHERE id = $1`, [d]); }
  });

  // ═══════════════ S ไฟล์ต้องห้าม · ตัวเขียนเดียว · facade · ตะเข็บ ═══════════════
  section("S", "ไฟล์ต้องห้าม · ตัวเขียนเดียว · ส่งออก · ข้อความ · event (ไม่มีงบบรรทัด)");
  const tip = git(["rev-parse", "--verify", "-q", "session/trips"]).trim();
  const BASE = git(["merge-base", "HEAD", "session/trips"]).trim() || tip;
  const same = (f: string) => !!tip && git(["diff", "--name-only", tip, "--", f]).trim() === "" && git(["ls-files", "--others", "--exclude-standard", "--", f]).trim() === "" && git(["ls-files", "--", f]).trim() !== "";
  const changedFiles = (paths: string[]) => [...new Set([...git(["diff", "--name-only", BASE, "--", ...paths]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard", "--", ...paths]).split("\n")].filter(Boolean))]
    .filter((f) => !same(f) && !fromMainMerge(ROOT, f) && !changedOnlyByMainMerge(ROOT, BASE, f));
  const src = (f: string) => stripComments(read(f));
  const srcFiles = (dir: string): string[] => { const d = join(ROOT, dir); return existsSync(d) ? readdirSync(d, { recursive: true }).map(String).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => `${dir}/${f}`) : []; };
  await st("S-1", `ℹ️ scope: [code] ไฟล์ต้องห้ามของ a3 (ใบสรุป "ห้ามแตะ") ไม่เปลี่ยน เทียบ merge-base ${BASE.slice(0, 9)}: trips/{state capacity* quota pricing* snapshot booking-core money* refund late-payment departures* manifest report-core notify booking-screens} · agency/ ยกเว้น agent-money.ts · platform · core · approval/account/pos · prisma · จอ/ข้อความ`, () => scopeInfo("S-1", () => { // ORACLE-EDIT A1.6 (มติผู้คุม A1.6 รอบ o1 · TRIPS-PROCESS-LEAN §2): ข้อขอบเขต diff = ข้อมูล ไม่ใช่ด่าน
    ok(BASE, "ไม่มี session/trips"); const bad = changedFiles(FORBIDDEN_A3).filter((f) => !ALLOWED_IN_FORBIDDEN_DIRS.includes(f) && !A15A3B_FILES.includes(f) && !A15A4_FILES.includes(f)); /* ORACLE-EDIT A1.5a4 รอบ 1 */ /* ORACLE-EDIT A1.5a3b รอบ 1: ไฟล์ของรอบ a3b ไม่นับ */ ok(bad.length === 0, `แตะ: ${bad.slice(0, 6).join(", ")}`);
  }));
  const WRITE_SQL = /(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+"(AgentLedgerEntry|AgentBalance)"/;
  const ORM_LEDGER = /\bagentLedgerEntry\s*\.\s*(create|createMany|createManyAndReturn|update|updateMany|upsert|delete|deleteMany)\s*\(/;
  await st("S-2", "[code] ตัวเขียนเดียว: SQL เขียนสมุด/หัวสมุดเฉพาะ trips/agent-ledger.ts · INSERT/UPDATE \"AgentCommission\" เฉพาะ trips/agency-booking.ts (+ agency-cancel.ts ของ a4) · agency-booking.ts ไม่ใช้ prisma ดิบ · ตัวควบคุม regex", () => {
    eq([WRITE_SQL.test(`INSERT INTO "AgentLedgerEntry" (`), WRITE_SQL.test(`SELECT 1 FROM "AgentBalance"`)], [true, false], "ตัวควบคุม");
    const ab = read(BOOKING_FILE); ok(ab, `${NB}: ไม่มี ${BOOKING_FILE}`);
    const bad: string[] = [];
    for (const f of srcFiles("src")) { const s0 = src(f); if (f !== WRITER && WRITE_SQL.test(s0)) bad.push(`${f}: สมุด SQL`); if (ORM_LEDGER.test(s0)) bad.push(`${f}: สมุด ORM`); if (!COMMISSION_WRITERS.includes(f) && /(INSERT\s+INTO|UPDATE)\s+"AgentCommission"|\bagentCommission\s*\.\s*(create|update|upsert)/.test(s0)) bad.push(`${f}: AgentCommission`); }
    ok(!/\bprisma\s*\.\s*\$?\w/.test(stripComments(ab)), "agency-booking.ts ใช้ prisma ดิบ"); ok(bad.length === 0, bad.slice(0, 5).join(" · "));
  });
  // ORACLE-EDIT T1.5a2: เงื่อนไขของ close.ts ในรายชื่อตัวเขียน (พฤติกรรมจริงตรวจใน qc-trips-t1.5a2 RV-13 · CM-5)
  await st("S-2b", "[code] trips/close.ts (+ jobs.ts ถ้าย้ายไป) แตะ AgentCommission ได้เฉพาะ UPDATE PENDING → EARNED/VOID: ไม่มี INSERT/DELETE/ORM เขียน · ทุก UPDATE มี WHERE \"status\" = 'PENDING' · ช่องที่ SET ⊆ {status, earnedSatang, earnedVatSatang, earnedAt, updatedAt} · ค่าสถานะ ∈ {EARNED, VOID} · ตัวควบคุม regex", () => {
    const ups = (s0: string) => [...s0.matchAll(/UPDATE\s+"AgentCommission"\s+SET\s+([\s\S]*?)\bWHERE\b([\s\S]*?)(?:RETURNING|`)/g)].map((m) => ({ set: m[1] ?? "", where: m[2] ?? "" }));
    const colsOf = (set: string) => [...set.matchAll(/"(\w+)"\s*=/g)].map((m) => m[1]);
    const ctl = ups('UPDATE "AgentCommission" SET "status" = \'EARNED\', "commissionSatang" = 1 WHERE "id" = x AND "status" = \'PENDING\' RETURNING');
    eq([ctl.length, colsOf(ctl[0]?.set ?? "")], [1, ["status", "commissionSatang"]], "ตัวควบคุม");
    ok(src(CLOSE_FILE), `${NB}: ไม่มี ${CLOSE_FILE}`); const bad: string[] = []; const us: { set: string; where: string }[] = [];
    for (const f of CLOSE_WRITERS) { const s0 = src(f);
      if (/(INSERT\s+INTO|DELETE\s+FROM)\s+"AgentCommission"|\bagentCommission\s*\.\s*(create|createMany|update|updateMany|upsert|delete|deleteMany)\s*\(/.test(s0)) bad.push(`${f}: INSERT/DELETE/ORM`);
      us.push(...ups(s0)); }
    if (!us.length) bad.push("ไม่พบ UPDATE ในไฟล์ปิดทริป (ตัวอ่านผิด?)");
    const ALLOW = ["status", "earnedSatang", "earnedVatSatang", "earnedAt", "updatedAt"]; // มติรอบ 6: ห้ามแตะ clawback*/commission*/wht* (และช่องอื่นทั้งหมด)
    for (const u of us) {
      const cs = colsOf(u.set).filter((c) => !ALLOW.includes(String(c))); if (cs.length) bad.push(`SET ช่องต้องห้าม ${cs.join(",")}`);
      if (!/"status"\s*=\s*'PENDING'/.test(u.where)) bad.push("UPDATE ไม่มี WHERE status='PENDING'");
      const sv = [...u.set.matchAll(/"status"\s*=\s*'(\w+)'/g)].map((m) => m[1]); if (!sv.length || sv.some((x) => !["EARNED", "VOID"].includes(String(x)))) bad.push(`สถานะ ${sv.join(",") || "(ไม่ใช่ค่าคงที่)"}`);
    }
    eq(bad, [], "close.ts");
  });
  await st("S-3", "[code] facade trips ส่งออก prepareAgencyConfirm confirmAgencyHoldInTx recordAgencyRemittance agentMoneyFactsOf · booking.ts ส่งออกระดับไฟล์ prepareCore finalizeCoreInTx seal casStatus · postBookingLedgerInTx ไม่อยู่ใน facade", async () => {
    const miss = A3_FNS.filter((n) => !tf(n)); ok(miss.length === 0, `${NB}: facade ขาด ${miss.join(", ")}`);
    const BF = await tryImport("@/lib/modules/trips/booking"); const missB = ["prepareCore", "finalizeCoreInTx", "seal", "casStatus"].filter((n) => typeof BF.mod?.[n] !== "function"); eq(missB, [], "booking.ts ส่งออก");
    ok(!tf("postBookingLedgerInTx"), "postBookingLedgerInTx หลุดออก facade");
  });
  await st("S-4", "[code] event agency.credit.exceeded ลงทะเบียน 3 ที่ (outbox-consumers · automation labels ป้ายไทย · webhook labels) · ข้อความไทยของเหตุใหม่ (ใบสรุป \"ข้อความ\") อยู่ในตารางข้อความของ trips", async () => {
    needA3();
    const cons = src("src/lib/outbox-consumers.ts"); const ae = asArr((await tryImport("@/lib/automation/labels")).mod?.AUTOMATION_EVENTS), we = asArr((await tryImport("@/lib/webhooks/labels")).mod?.WEBHOOK_EVENTS);
    const bad: string[] = []; if (!cons.includes(`"${EV_EXCEEDED}"`)) bad.push("consumer"); const a = ae.find((x) => x.value === EV_EXCEEDED); if (!a || !/[฀-๿]/.test(String(a.label))) bad.push("automation"); if (!we.some((x) => x.value === EV_EXCEEDED)) bad.push("webhook");
    eq(bad, [], "ทะเบียน event");
    const tbl = R((await tryImport("@/lib/modules/trips/agent-ledger-core")).mod?.LEDGER_REASON_TH);
    eq(Object.entries(MSG_A3).filter(([k, v]) => tbl[k] !== v).map(([k]) => k), [], "ข้อความไทยของเหตุ");
  });
  await st("S-5", "[code] ตะเข็บ booking.ts: ด่าน AGENCY_NOT_ENABLED อยู่ใน changeImpl · moveCancelledBookingInTx · transitionBookingInTx · publicTokenHash สุ่มเมื่อ agency (randomBytes) · งวด if (!P.agency) · cancel-departure.ts :261 ⇒ AGENCY_MONEY_HELD สำหรับ isAgency ไม่ดูยอด · settleNoMoneyInTx มีด่าน isAgency", () => {
    needA3(); const b = src("src/lib/modules/trips/booking.ts"), c = src("src/lib/modules/trips/cancel-departure.ts");
    const body = (s0: string, name: string) => { const i = s0.search(new RegExp(`function\\s+${name}\\s*\\(`)); return i < 0 ? "" : s0.slice(i, s0.indexOf("\n}\n", i)); };
    for (const n of ["changeImpl", "moveCancelledBookingInTx", "transitionBookingInTx"]) ok(/AGENCY_NOT_ENABLED/.test(body(b, n)) || /AGENCY_NOT_ENABLED/.test(body(c, n)), `${n} ไม่มีด่าน AGENCY_NOT_ENABLED`);
    ok(/randomBytes\s*\(\s*32\s*\)/.test(b), "publicTokenHash สุ่ม"); ok(/isAgency\s*\(\s*b\s*\)\s*\?\s*"AGENCY_MONEY_HELD"/.test(c), "cancel-departure :261"); ok(/AGENCY_NOT_ENABLED/.test(body(c, "settleNoMoneyInTx")), "settleNoMoneyInTx");
  });

  // ═══════════════ B CREDIT — ชีวิตของ 0151 ═══════════════
  section("B", "ยืนยัน CREDIT: การจอง 0151 (§4.4 ก) · โควตา/สาธารณะ/ผสม");
  let B1: Rec = {};
  await st("B-1", "[service] CREDIT สาธารณะ 2 ที่ (บัญชี CR ยอด 8,630,000 · วงเงิน 15,000,000): ผล {status CONFIRMED · payMethod CREDIT · remit 718,150 · creditLeft 5,651,850 · warning null · holdExpiresAt null · duplicated false · ไม่มี publicToken} · หัวสมุด 9,348,150", async () => {
    const d = await mkDep(); const h = await fxHold(d, ACC.CR); const r = await confirmFull(ACC.CR, h); const v = V(r, "ยืนยัน");
    eq([v.status, v.payMethod, v.remitSatang, v.creditLeftSatang, v.warning, v.holdExpiresAt, v.duplicated, "publicToken" in v], ["CONFIRMED", "CREDIT", R0, 5_651_850, null, null, false, false], "ผล");
    eq((await headOf(ACC.CR))?.b, "9348150", "หัวสมุด"); B1 = { ...v, dep: d, hold: h };
  });
  await st("B-2", "[db] สมุดของ 0151: 4 แถว (CHARGE +700,000 charge:<b> · PT +120,000 pt:<b> · NET −105,000 net:<c> · WHT +3,150 wht:<c>) · ทุกแถว bookingKind TRIP + bookingId + unitId · แถวคอมฯ มี commissionId · actorId system:agency.confirm · Σ = netToShopSatang (L4)", async () => {
    ok(B1.bookingId, `${NB}: B-1 ยังไม่ผ่าน`); const b = String(B1.bookingId); const rows = await ledgerOf(b); const cm = (await q<Rec>(`SELECT id FROM "AgentCommission" WHERE "bookingId" = $1`, [b]))[0]?.id;
    eq(rows.map((r) => [r.kind, r.amountSatang, r.idempotencyKey, r.bookingKind, r.unitId, r.commissionId ?? null, r.actorId]), [
      ["CHARGE", 700_000, `charge:${b}`, "TRIP", uA, null, "system:agency.confirm"], ["CHARGE_PASS_THROUGH", 120_000, `pt:${b}`, "TRIP", uA, null, "system:agency.confirm"],
      ["COMMISSION_NETTED", -105_000, `net:${String(cm)}`, "TRIP", uA, cm, "system:agency.confirm"], ["WHT_GROSSUP", 3_150, `wht:${String(cm)}`, "TRIP", uA, cm, "system:agency.confirm"]], "แถว");
    eq(rows.reduce((a, r) => a + Number(r.amountSatang), 0), Number((await bk(b)).netToShopSatang), "L4");
  });
  await st("B-3", "[db] การจอง 0151: collectMode AGENT · agentAccountId/agentUserId/agentRef · payMethod CREDIT · netToShopSatang 718,150 · paidSatang 0 · contactRoute VIA_AGENT · marketingEligible false (ค่าเริ่ม A30/A31) · publicTokenHash ≠ sha256(HMAC token) · ไม่มี TripPaymentDue/TripMoneyEvent · AgentCommission NETTED PENDING 105,000 vat 0 wht 3,150 (L7)", async () => {
    ok(B1.bookingId, `${NB}: B-1 ยังไม่ผ่าน`); const b = await bk(String(B1.bookingId)); const tok = tf("bookingPublicToken")?.(b.id) as string | null;
    eq([b.collectMode, b.agentAccountId, b.agentUserId, b.agentRef, b.payMethod, b.netToShopSatang, b.paidSatang, b.contactRoute, b.marketingEligible], ["AGENT", ACC.CR, "agu_qc_a15c", "PTD-2291", "CREDIT", R0, 0, "VIA_AGENT", false], "คอลัมน์");
    ok(tok && b.publicTokenHash !== sha256h(tok), `publicTokenHash ตรง HMAC (L12): ${String(tok).slice(0, 6)}`);
    eq([await countOf(`SELECT count(*)::int AS n FROM "TripPaymentDue" WHERE "bookingId" = $1`, [b.id]), await countOf(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "bookingId" = $1`, [b.id])], [0, 0], "L6");
    const c = (await q<Rec>(`SELECT "settleMode", status, "commissionSatang", "vatSatang", "whtSatang" FROM "AgentCommission" WHERE "bookingId" = $1`, [b.id])); eq(c, [{ settleMode: "NETTED", status: "PENDING", commissionSatang: 105_000, vatSatang: 0, whtSatang: 3_150 }], "L7");
  });
  await st("B-4", "[db] ที่นั่งของ 0151 (สาธารณะ): รอบ held −2 sold +2 · hold CONVERTED ผูก bookingId · บรรทัด SEAT allotmentId null · I1–I12 ผ่าน", async () => {
    ok(B1.bookingId, `${NB}: B-1 ยังไม่ผ่าน`); const d = await depRow(String(B1.dep)); const h = await holdRow(String(B1.hold));
    eq([d.held, d.sold, h.status, h.bookingId], [0, 2, "CONVERTED", B1.bookingId], "ตัวนับ");
    eq((await q<Rec>(`SELECT "allotmentId", qty FROM "TripBookingItem" WHERE "bookingId" = $1 AND kind = 'SEAT'`, [B1.bookingId])).map((x) => [x.allotmentId, x.qty]), [[null, 2]], "บรรทัด"); eq(await invI([tA]), [], "I1–I12");
  });
  await st("B-5", "[db] CREDIT จากโควตา 2 ที่ (บัญชี QTA): allotment held −2 used +2 · รอบ held −2 sold +2 · บรรทัด SEAT allotmentId = โควตา (I5 used = Σ qty) · หัวสมุด +718,150", async () => {
    needA3(); const d = await mkDep(); const al = await fxAllot(d, ACC.QTA, 4); const h = await fxHold(d, ACC.QTA, { allot: al, qa: 2 });
    const v = V(await confirmFull(ACC.QTA, h), "ยืนยันโควตา"); const a = (await q<Rec>(`SELECT held, used FROM "AgentAllotment" WHERE id = $1`, [al]))[0];
    eq([a.held, a.used, (await depRow(d)).sold, (await depRow(d)).held], [0, 2, 2, 0], "ตัวนับ");
    eq((await q<Rec>(`SELECT "allotmentId", qty FROM "TripBookingItem" WHERE "bookingId" = $1 AND kind = 'SEAT'`, [v.bookingId])).map((x) => [x.allotmentId, x.qty]), [[al, 2]], "บรรทัด"); eq(await invI([tA]), [], "I1–I12");
  });
  await st("B-6", "[db] CREDIT ผสม (โควตา 1 + สาธารณะ 1 · บัญชี MIX): บรรทัดผู้ใหญ่แยก [1 · 350,000 · allot] + [1 · 350,000 · null] (§4.4 จ · Σ 700,000) · used +1 · sold +2", async () => {
    needA3(); const d = await mkDep(); const al = await fxAllot(d, ACC.MIX, 2); const h = await fxHold(d, ACC.MIX, { allot: al, qa: 1, qp: 1 });
    const v = V(await confirmFull(ACC.MIX, h), "ยืนยันผสม");
    const items = (await q<Rec>(`SELECT "allotmentId", qty, "amountSatang" FROM "TripBookingItem" WHERE "bookingId" = $1 AND kind = 'SEAT' ORDER BY "allotmentId" NULLS LAST`, [v.bookingId])).map((x) => [x.allotmentId, x.qty, x.amountSatang]);
    eq(items, [[al, 1, 350_000], [null, 1, 350_000]], "แยกบรรทัด"); eq([(await q<Rec>(`SELECT used FROM "AgentAllotment" WHERE id = $1`, [al]))[0]?.used, (await depRow(d)).sold], [1, 2], "ตัวนับ");
  });

  // ═══════════════ W WALLET ═══════════════
  section("W", "ยืนยัน WALLET (§4.4 ข · OQ108)");
  await st("W-1", "[service] WALLET ยอด −1,000,000 ⇒ ยืนยัน CONFIRMED · creditLeft 281,850 · หัวสมุด −281,850 · ใบที่สอง (ต้องการ 718,150) ⇒ CREDIT_LIMIT reason WALLET_INSUFFICIENT · ไม่เขียนอะไร (การจอง/สมุด/คอมฯ/hold ยัง ACTIVE)", async () => {
    const d = await mkDep(); const h1 = await fxHold(d, ACC.WA), h2 = await fxHold(d, ACC.WA);
    const v = V(await confirmFull(ACC.WA, h1), "ใบแรก"); eq([v.status, v.payMethod, v.creditLeftSatang, (await headOf(ACC.WA))?.b], ["CONFIRMED", "WALLET", 281_850, "-281850"], "ใบแรก");
    const s0 = await snapAcc(ACC.WA, h2); codeR(await confirmFull(ACC.WA, h2), "CREDIT_LIMIT", "ใบที่สอง", "WALLET_INSUFFICIENT"); eq(await snapAcc(ACC.WA, h2), s0, "ไม่เขียน");
  });

  // ═══════════════ D ตัดสินวงเงิน ═══════════════
  section("D", "ตัดสินวงเงินตอนยืนยัน (§1.5 · ค่า A13/A14 ณ prepare)");
  await st("D-1", "[service] BLOCK_NEW: ยอด 14,500,000 ⇒ CREDIT_LIMIT reason CREDIT_LIMIT details {afterSatang 15,218,150 · limitSatang 15,000,000} · ไม่เขียนอะไร", async () => {
    const d = await mkDep(); const h = await fxHold(d, ACC.BLK); const s0 = await snapAcc(ACC.BLK, h);
    const r = await confirmFull(ACC.BLK, h); codeR(r, "CREDIT_LIMIT", "เกิน", "CREDIT_LIMIT"); eq([Number(R(r.details).afterSatang), Number(R(r.details).limitSatang)], [15_218_150, L0], "details"); eq(await snapAcc(ACC.BLK, h), s0, "ไม่เขียน");
  });
  await st("D-2", "[service] WARN_ONLY: ยอด 14,500,000 ⇒ CONFIRMED · warning CREDIT_LIMIT_EXCEEDED · creditLeft −218,150 · OutboxEvent agency.credit.exceeded หนึ่งแถว payload {agentAccountId, bookingId, exposureSatang 15,218,150, limitSatang 15,000,000}", async () => {
    const d = await mkDep(); const h = await fxHold(d, ACC.WRN); const v = V(await confirmFull(ACC.WRN, h), "WARN");
    eq([v.status, v.warning, v.creditLeftSatang], ["CONFIRMED", "CREDIT_LIMIT_EXCEEDED", -218_150], "ผล");
    const ev = await q<Rec>(`SELECT payload FROM "OutboxEvent" WHERE "tenantId" = $1 AND type = $2`, [tA, EV_EXCEEDED]);
    eq(ev.map((e) => { const p = R(e.payload); return [p.agentAccountId, p.bookingId, Number(p.exposureSatang), Number(p.limitSatang)]; }), [[ACC.WRN, v.bookingId, 15_218_150, L0]], "event ครั้งเดียว");
  });
  await st("D-3", "[service] แข่งวงเงินก้อนสุดท้าย: ยอด 14,000,000 · สองยืนยันพร้อมกัน (hold ต่างกัน) ⇒ สำเร็จ 1 · อีกตัว CREDIT_LIMIT · หัวสมุด 14,718,150 · ไม่มี 40P01", async () => {
    needA3(); const d = await mkDep(); const h1 = await fxHold(d, ACC.RACE), h2 = await fxHold(d, ACC.RACE);
    const p1 = await prep(ACC.RACE, h1), p2 = await prep(ACC.RACE, h2);
    const rs = await withTimer(Promise.all([confirmTx(V(p1, "prep1")), confirmTx(V(p2, "prep2"))]), 120_000, "D-3");
    ok(!rs.some(isDeadlock), "40P01"); eq([rs.filter((r) => r.ok === true).length, rs.filter((r) => r.code === "CREDIT_LIMIT").length, (await headOf(ACC.RACE))?.b], [1, 1, "14718150"], "ผล");
  });
  await st("D-4", "[service] ใบสรุป: ค่า A13/A14 อ่านตอน prepare — prepare (วงเงิน 15,000,000) → ร้านลดวงเงินเป็น 0 → tx ⇒ ยังยืนยันได้ด้วยค่าเดิม (creditLeft 5,651,850) · prepare ใหม่หลังลด ⇒ CREDIT_LIMIT", async () => {
    needA3(); const d = await mkDep(); const h1 = await fxHold(d, ACC.LOW), h2 = await fxHold(d, ACC.LOW);
    const p = V(await prep(ACC.LOW, h1), "prepare"); await setV(tA, [agentSet(ACC.LOW, "agency.money.creditLimit", 0)]);
    const v = V(await confirmTx(p), "tx หลังลดวงเงิน"); eq([v.status, v.creditLeftSatang], ["CONFIRMED", 5_651_850], "ค่า ณ prepare");
    codeR(await confirmFull(ACC.LOW, h2), "CREDIT_LIMIT", "prepare ใหม่", "CREDIT_LIMIT");
  });

  await st("D-5", "[service] ก้อนเตรียม (prepared) ข้ามอินสแตนซ์โมดูล/ข้ามโปรเซส (ข้อเท็จจริง · มติรอบ 1): สำเนา structuredClone และ JSON (สิ่งเดียวที่ข้ามโปรเซสได้) ของก้อนที่ถูกต้อง ⇒ ปฏิเสธ ไม่เขียน · ก้อนจากอินสแตนซ์โมดูลใหม่ (import ซ้ำ ≈ โปรเซสใหม่) ยืนยันด้วยอินสแตนซ์เดิม ⇒ ปฏิเสธ · อินสแตนซ์ใหม่ยืนยันก้อนเดิม ⇒ ปฏิเสธ · ไม่เขียน · ตัวควบคุม: ก้อนเดิมในอินสแตนซ์เดิม ⇒ CONFIRMED", async () => { // ORACLE-EDIT A1.5a3 รอบ 1
    needA3(); const d = await mkDep(); const h = await fxHold(d, ACC.STORM); const p = V(await prep(ACC.STORM, h, { idempotencyKey: key("d5") }), "prepare"); const s0 = await snapAcc(ACC.STORM, h);
    const facts: string[] = []; const say = (r: Rec) => (r.ok === true ? `CONFIRMED(${String(R(r.value ?? r).status ?? "")})` : `${String(r.code)} ${String(reasonOf(r) ?? "")}`.trim());
    let cl: Rec | null = null; try { cl = structuredClone(p); } catch (e) { facts.push(`structuredClone โยน ${errMsg(e).slice(0, 60)}`); }
    if (cl) { const r = await confirmTx(cl); facts.push(`สำเนา structuredClone ⇒ ${say(r)}`); ok(r.ok !== true, `สำเนาต้องถูกปฏิเสธ: ${fmt(r)}`); }
    const rj = await confirmTx(JSON.parse(JSON.stringify(p)) as Rec); facts.push(`สำเนา JSON ⇒ ${say(rj)}`); ok(rj.ok !== true, `สำเนา JSON ต้องถูกปฏิเสธ: ${fmt(rj)}`);
    // อินสแตนซ์ใหม่: โปรเจกต์เป็น CJS — import ด้วย ?query ได้อินสแตนซ์เดิม (ตรวจแล้ว) ⇒ ลบรายการใน require.cache ของไฟล์นี้ชั่วคราว แล้ว require ใหม่ แล้วคืนรายการเดิม (ไฟล์พึ่งพาใช้ร่วม)
    let fresh: Rec | null = null; const abPath = join(ROOT, "src/lib/modules/trips/agency-booking.ts"); const rq = createRequire(import.meta.url);
    try { const m0 = rq.cache[abPath]; delete rq.cache[abPath]; try { fresh = R(rq(abPath)); } finally { if (m0) rq.cache[abPath] = m0; } } catch (e) { facts.push(`require อินสแตนซ์ใหม่ไม่ได้: ${errMsg(e).slice(0, 80)}`); }
    ok(fresh && typeof fresh.prepareAgencyConfirm === "function" && typeof fresh.confirmAgencyHoldInTx === "function", "จำลองอินสแตนซ์ใหม่ไม่ได้");
    ok(fresh?.confirmAgencyHoldInTx !== T("confirmAgencyHoldInTx"), "ตัวควบคุมการจำลอง: ได้อินสแตนซ์เดิม (ไม่ใช่อินสแตนซ์ใหม่)");
    const F = fresh as Rec; const pf = await call(F.prepareAgencyConfirm as AnyFn, agentCtx(ACC.STORM), confirmIn(h, { idempotencyKey: key("d5f") })); ok(pf.ok === true, `prepare ของอินสแตนซ์ใหม่: ${fmt(pf)}`);
    const r1 = await confirmTx(R(pf.value)); facts.push(`ก้อนของอินสแตนซ์ใหม่ → ยืนยันด้วยอินสแตนซ์เดิม ⇒ ${say(r1)}`); ok(r1.ok !== true, `ใหม่→เดิม ต้องถูกปฏิเสธ: ${fmt(r1)}`);
    const r2 = await inTx(tA, uA, (tx) => (F.confirmAgencyHoldInTx as AnyFn)(tx, p) as Promise<unknown>); facts.push(`ก้อนเดิม → ยืนยันด้วยอินสแตนซ์ใหม่ ⇒ ${say(r2)}`); ok(r2.ok !== true, `เดิม→ใหม่ ต้องถูกปฏิเสธ: ${fmt(r2)}`);
    eq(await snapAcc(ACC.STORM, h), s0, "ไม่เขียน (ทุกกรณีที่ปฏิเสธ)");
    const v = V(await confirmTx(p), "ตัวควบคุม: ก้อนเดิมในอินสแตนซ์เดิม"); facts.push(`ตัวควบคุม ก้อนเดิม/อินสแตนซ์เดิม ⇒ ${String(v.status)}`); ok(["CONFIRMED", "HOLD"].includes(String(v.status)), "ตัวควบคุม");
    INFO.push(`D-5 ก้อนเตรียมข้ามโปรเซส: ${facts.join(" · ")}`);
  });

  // ═══════════════ G ด่านของการยืนยัน ═══════════════
  section("G", "ด่าน: hold · ราคา · บัญชี · SHOP_CONFIRMS · ผู้เก็บเงิน · สกุล · หยุดขาย/ปิด/cutoff ระหว่าง prepare กับ tx");
  await st("G-1", "[service] HOLD_NOT_FOUND ข้อความเดียวทุกไบต์: hold ของเอเจนซี่อื่น · hold ของร้าน B · hold หน่วยอื่น (ctx หน่วย A2) · hold purpose AGENT_REQUEST · hold ที่ไม่มี — ไม่เขียนอะไร", async () => {
    needA3(); const d = await mkDep(); const hO = await fxHold(d, ACC.OTH); const hR = await fxHold(d, ACC.CR, { purpose: "AGENT_REQUEST" });
    /* ORACLE-EDIT A1.5a3 รอบ 1 (ฟิกซ์เจอร์ I9b): hold AGENT_REQUEST ต้องมีคำขอ PENDING คู่กัน — ฟิกซ์เจอร์รอบ 0 ไม่มี ⇒ I9b ใน P-5 P-8 ST-1 Z-1 เป็นความผิดของข้อสอบ */
    await insertRow("AgentRequest", { id: rid("rq"), tenantId: tA, agentAccountId: ACC.CR, kind: "BOOKING", payload: "{}", holdId: hR, productKind: "TRIP", productId: PRD.A.id, slotId: d, qty: 2, status: "PENDING", expiresAt: (await holdRow(hR)).expiresAt, idempotencyKey: `rq${hex()}`, updatedAt: new Date() });
    eq((await invI([tA])).filter((x) => x.includes(hR)), [], "ตัวควบคุมฟิกซ์เจอร์: hR ไม่ละเมิด I9a/I9b"); const dB = await mkDep("B"); const hB = await fxHold(dB, ACC.BB);
    const k = key("g1"); const res = [await prep(ACC.CR, hO, { idempotencyKey: k }), await prep(ACC.CR, hB, { idempotencyKey: k }), await prep(ACC.OTH, hO, { idempotencyKey: k }, { unit: uA2 }), await prep(ACC.CR, hR, { idempotencyKey: k }), await prep(ACC.CR, rid("hghost"), { idempotencyKey: k })];
    codeR(res[0], "HOLD_NOT_FOUND", "เอเจนซี่อื่น"); const strip = (r: Rec) => JSON.stringify(r); eq(new Set(res.map(strip)).size, 1, `ข้อความต่างกัน: ${res.map((r) => fmt(r).slice(0, 60)).join(" | ")}`);
  });
  await st("G-2", "[service] expectedRemitSatang 718,149 ⇒ PRICE_CHANGED · Σ pax ≠ ที่นั่งของ hold (3 ผู้ใหญ่ บน hold 2) ⇒ VALIDATION HOLD_MISMATCH · ไม่เขียน", async () => {
    const d = await mkDep(); const h = await fxHold(d, ACC.OTH); const s0 = await snapAcc(ACC.OTH, h);
    codeR(await prep(ACC.OTH, h, { expectedRemitSatang: R0 - 1 }), "PRICE_CHANGED", "ราคาเปลี่ยน");
    codeR(await prep(ACC.OTH, h, { pax: [{ paxTypeId: PRD.A.pt.ADULT, qty: 3 }] }), "VALIDATION", "pax ไม่ตรง", "HOLD_MISMATCH"); eq(await snapAcc(ACC.OTH, h), s0, "ไม่เขียน");
  });
  await st("G-3", "[service] บัญชีถูกระงับระหว่าง prepare กับ tx ⇒ AGENT_SUSPENDED ไม่เขียน", async () => {
    needA3(); const d = await mkDep(); const h = await fxHold(d, ACC.SU); const p = V(await prep(ACC.SU, h), "prepare"); const s0 = await snapAcc(ACC.SU, h);
    await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED', "suspendedAt" = now() WHERE id = $1`, [ACC.SU]);
    try { codeR(await confirmTx(p), "AGENT_SUSPENDED", "ระงับ"); eq(await snapAcc(ACC.SU, h), s0, "ไม่เขียน"); } finally { await q(`UPDATE "AgentAccount" SET status = 'ACTIVE', "suspendedAt" = NULL WHERE id = $1`, [ACC.SU]); }
  });
  await st("G-4", "[service] สินค้า SHOP_CONFIRMS: hold ไม่มีคำขอ APPROVED ⇒ REQUIRES_APPROVAL ไม่เขียน · มี AgentRequest APPROVED ของ hold นั้น ⇒ ยืนยันได้ (ตัวควบคุม)", async () => {
    needA3(); const d = await mkDep("SC"); const h1 = await fxHold(d, ACC.APR), h2 = await fxHold(d, ACC.APR); const pax = [{ paxTypeId: PRD.SC.pt.ADULT, qty: 2 }];
    const s0 = await snapAcc(ACC.APR, h1); codeR(await prep(ACC.APR, h1, { pax }), "REQUIRES_APPROVAL", "ไม่มีคำขอ"); eq(await snapAcc(ACC.APR, h1), s0, "ไม่เขียน");
    await insertRow("AgentRequest", { id: rid("rq"), tenantId: tA, agentAccountId: ACC.APR, kind: "BOOKING", payload: "{}", holdId: h2, productKind: "TRIP", productId: PRD.SC.id, slotId: d, qty: 2, status: "APPROVED", expiresAt: null, idempotencyKey: `rq${hex()}`, updatedAt: new Date() });
    eq(V(await confirmFull(ACC.APR, h2, { pax }), "มีคำขอ APPROVED").status, "CONFIRMED", "ตัวควบคุม");
  });
  await st("G-5", "[service] ผู้เก็บเงิน SHOP_COLLECTS (A10 ชั้น AGENT) ⇒ FORBIDDEN AGENCY_NOT_ENABLED reason SHOP_COLLECTS_A18 ไม่เขียน", async () => {
    const d = await mkDep(); const h = await fxHold(d, ACC.SC); const s0 = await snapAcc(ACC.SC, h);
    codeR(await prep(ACC.SC, h, { expectedRemitSatang: 0 }), "FORBIDDEN", "ร้านเก็บ", "SHOP_COLLECTS_A18"); eq(await snapAcc(ACC.SC, h), s0, "ไม่เขียน");
  });
  await st("G-6", "[service] หยุดขายรายเอเจนซี่เกิดหลัง prepare ⇒ SLOT_CLOSED reason AGENT_STOP_SELL · รอบปิด (CLOSED) หลัง prepare ⇒ SLOT_CLOSED · เลย cutoff หลัง prepare ⇒ CUTOFF_PASSED — ทุกกรณีไม่เขียน hold ยัง ACTIVE AGENT_HOLD", async () => {
    needA3();
    const one = async (mut: (d: string) => Promise<void>, code: string, reason?: string) => {
      const d = await mkDep(); const h = await fxHold(d, ACC.OTH); const p = V(await prep(ACC.OTH, h), "prepare"); const s0 = await snapAcc(ACC.OTH, h);
      await mut(d); codeR(await confirmTx(p), code, `${code} ${reason ?? ""}`, reason); eq(await snapAcc(ACC.OTH, h), s0, `${code}: ไม่เขียน`);
    };
    await one(async (d) => { await insertRow("AgentStopSell", { id: rid("ss"), tenantId: tA, agentAccountId: ACC.OTH, productKind: "TRIP", slotId: d, productId: PRD.A.id, channel: null, from: new Date(NOW.getTime() - HOUR), to: null, reason: "หยุดขาย qc", updatedAt: new Date() }); }, "SLOT_CLOSED", "AGENT_STOP_SELL");
    await one(async (d) => { await q(`UPDATE "TripDeparture" SET status = 'CLOSED' WHERE id = $1`, [d]); }, "SLOT_CLOSED");
    await one(async (d) => { await q(`UPDATE "TripDeparture" SET "cutoffAt" = $2 WHERE id = $1`, [d, new Date(NOW.getTime() - HOUR)]); }, "CUTOFF_PASSED");
  });
  await st("G-7", "[code+db] สกุลเงิน (มติรอบ 1: สินค้า TOUR ไม่ใช่ THB สร้างไม่ได้ ⇒ ทดสอบผ่านบริการไม่ได้): decide ของ prepareAgencyConfirm มีด่าน CURRENCY_NOT_ALLOWED (currency ≠ THB) · ฐานปฏิเสธสินค้า TOUR สกุล USD (23514 · ตัวยืนยันว่าทางนี้ทดสอบไม่ได้ · ย้อนธุรกรรม) — ทางพฤติกรรมจดเป็น 'ทดสอบไม่ได้'", async () => { // ORACLE-EDIT A1.5a3 รอบ 1: ตัดทางฟิกซ์เจอร์ USD
    const s0 = src(`${TM}agency-booking.ts`); ok(s0, `${NB}: ไม่มี agency-booking.ts`);
    const dec = /const\s+decide\s*:[^=]*=\s*\([\s\S]{0,1200}/.exec(s0)?.[0] ?? "";
    ok(/currency\s*!==\s*"THB"[\s\S]{0,80}CURRENCY_NOT_ALLOWED/.test(dec), "decide ไม่มีด่าน currency !== THB ⇒ CURRENCY_NOT_ALLOWED");
    const pc = await pgTx(async (c) => { try { await insertRow("TripProduct", { id: rid("pusd"), tenantId: tA, unitId: uA, slug: `a15cqc-usd-${STAMP}`.toLowerCase(), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: "USD" }), body: "{}", currency: "USD", deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z"), updatedAt: new Date() }, c); return "INSERTED"; } catch (e) { return pgCode(e); } });
    eq(pc, "23514", "ฐานต้องปฏิเสธสินค้า TOUR สกุล USD (CHECK)"); INFO.push("G-7: CURRENCY_NOT_ALLOWED ของทางยืนยันเอเจนซี่ = ทดสอบผ่านบริการไม่ได้ (ฐานห้ามสินค้า TOUR ไม่ใช่ THB · 23514) — ตรวจเฉพาะว่าด่านอยู่ใน decide");
  });

  // ═══════════════ I กันซ้ำ ═══════════════
  section("I", "กันซ้ำของการยืนยัน (ตะกร้า ag:<agent>:<key>)");
  await st("I-1", "[service] คีย์เดียว ×20 พร้อมกัน (prepare เดียวกัน) ⇒ การจอง 1 · ชุดสมุด 1 (4 แถว) · คอมฯ 1 · ผลอื่น duplicated true bookingId เดียวกัน · ไม่มี 40P01/throw", async () => {
    needA3(); const d = await mkDep(); const h = await fxHold(d, ACC.IDEM); const p = V(await prep(ACC.IDEM, h, { idempotencyKey: key("i1") }), "prepare");
    const rs = await withTimer(Promise.all(Array.from({ length: 20 }, () => confirmTx(p))), 180_000, "I-1");
    ok(!rs.some(isDeadlock), "40P01"); ok(rs.every((r) => r.ok === true), `ผล: ${fmt(rs.filter((r) => r.ok !== true).slice(0, 2))}`);
    const ids = new Set(rs.map((r) => String(V(r, "x").bookingId))); eq([ids.size, rs.filter((r) => V(r, "x").duplicated === false).length], [1, 1], "จอง/ใหม่");
    eq([await bookingsOfAcc(ACC.IDEM), (await rowsOf(ACC.IDEM)).length, await countOf(`SELECT count(*)::int AS n FROM "AgentCommission" WHERE "agentAccountId" = $1`, [ACC.IDEM])], [1, 4, 1], "ฐาน");
  });
  await st("I-2", "[service] คีย์เดียวกับคนละ hold ⇒ IDEMPOTENCY_CONFLICT (ไม่ใช่ 500) ไม่เขียน · คีย์เดียวเนื้อเดียวหลังบัญชีถูกระงับ ⇒ ผลเดิม duplicated (กันซ้ำก่อนประเมินนโยบาย)", async () => {
    needA3(); const d = await mkDep(); const h1 = await fxHold(d, ACC.IDEM), h2 = await fxHold(d, ACC.IDEM); const k = key("i2");
    const p1 = V(await prep(ACC.IDEM, h1, { idempotencyKey: k }), "p1"); const v1 = V(await confirmTx(p1), "แรก");
    const s0 = await snapAcc(ACC.IDEM, h2); codeR(await confirmFull(ACC.IDEM, h2, { idempotencyKey: k }), "IDEMPOTENCY_CONFLICT", "คนละ hold"); eq(await snapAcc(ACC.IDEM, h2), s0, "ไม่เขียน");
    await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED', "suspendedAt" = now() WHERE id = $1`, [ACC.IDEM]);
    try { const v2 = V(await confirmTx(p1), "replay หลังระงับ"); eq([v2.bookingId, v2.duplicated], [v1.bookingId, true], "replay"); } finally { await q(`UPDATE "AgentAccount" SET status = 'ACTIVE', "suspendedAt" = NULL WHERE id = $1`, [ACC.IDEM]); }
  });

  // ═══════════════ P PAY_NOW + รับยอดส่ง ═══════════════
  section("P", "PAY_NOW: ยืนยัน ⇒ HOLD · รับยอดส่ง (§4.4 ค)");
  let PN: Rec = {};
  await st("P-1", "[service] PAY_NOW ยืนยัน ⇒ status HOLD · payMethod PAY_NOW · holdExpiresAt = expiresAt เดิมของ hold · hold purpose PAYMENT (ยัง ACTIVE) · ไม่มีแถวสมุด/คอมฯ · การจอง HOLD collectMode AGENT", async () => {
    const d = await mkDep(); const h = await fxHold(d, ACC.PN); const exp = new Date(String((await holdRow(h)).expiresAt)).toISOString();
    const v = V(await confirmFull(ACC.PN, h), "ยืนยัน"); const hr = await holdRow(h);
    eq([v.status, v.payMethod, new Date(String(v.holdExpiresAt)).toISOString(), hr.purpose, hr.status, (await rowsOf(ACC.PN)).length, (await bk(String(v.bookingId))).status, (await bk(String(v.bookingId))).collectMode], ["HOLD", "PAY_NOW", exp, "PAYMENT", "ACTIVE", 0, "HOLD", "AGENT"], "ผล");
    PN = { ...v, hold: h, dep: d };
  });
  await st("P-2", "[service] รับยอดส่ง 718,000 ⇒ VALIDATION AMOUNT_MISMATCH ไม่เขียน · 718,150 ⇒ CONFIRMED · 5 แถว (4 ชุด CHARGE + PAYMENT −718,150 คีย์ pay:rem:<b> · bookingId ทุกแถว) Σ 0 (L5) · hold CONVERTED · sold +2 · event trips.booking.confirmed 1 แถว · ผล {status, version, ledgerSeqs ×5, replayed false, warnings}", async () => {
    ok(PN.bookingId, `${NB}: P-1 ยังไม่ผ่าน`); const b = String(PN.bookingId); const s0 = await snapAcc(ACC.PN, String(PN.hold));
    codeR(await remit(b, 718_000), "VALIDATION", "ยอดไม่ตรง", "AMOUNT_MISMATCH"); eq(await snapAcc(ACC.PN, String(PN.hold)), s0, "ไม่เขียน");
    const v = V(await remit(b, R0), "รับยอดส่ง"); const rows = await ledgerOf(b);
    eq([v.status, asArr(v.ledgerSeqs).length || (v.ledgerSeqs as unknown[])?.length, v.replayed], ["CONFIRMED", 5, false], "ผล");
    eq([rows.length, rows.reduce((a, r) => a + Number(r.amountSatang), 0), rows.find((r) => r.kind === "PAYMENT")?.idempotencyKey, rows.find((r) => r.kind === "PAYMENT")?.amountSatang], [5, 0, `pay:rem:${b}`, -R0], "สมุด (L5)");
    eq([(await holdRow(String(PN.hold))).status, (await depRow(String(PN.dep))).sold, await countOf(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1 AND type = 'trips.booking.confirmed' AND payload::text LIKE $2`, [tA, `%${b}%`])], ["CONVERTED", 2, 1], "ที่นั่ง/event");
  });
  await st("P-3", "[service] ยอด/คีย์ใหม่บนการจองที่ CONFIRMED แล้ว ⇒ STATE_CONFLICT reason ALREADY_CONFIRMED (มติรอบ 1: รหัสต้องอยู่ในชุดรหัสของ trips — ไม่ใช่ BAD_STATE ผ่าน cast · คาดแดงจนผู้สร้างรอบถัดไป) · รับยอดส่งบนการจอง CREDIT ⇒ VALIDATION NOT_AGENCY_PAY_NOW", async () => {
    ok(PN.bookingId && B1.bookingId, `${NB}: P-2/B-1 ยังไม่ผ่าน`); const b = String(PN.bookingId);
    codeR(await remit(b, R0), "STATE_CONFLICT", "คีย์ใหม่หลังยืนยัน", "ALREADY_CONFIRMED"); /* ORACLE-EDIT A1.5a3 รอบ 1: เดิม BAD_STATE */
    codeR(await remit(String(B1.bookingId), R0), "VALIDATION", "CREDIT", "NOT_AGENCY_PAY_NOW");
  });
  await st("P-4", "[service] PAY_NOW หมดเวลา: hold หมด (expiresAt ผ่าน) → ตัวกวาด runExpireHolds ⇒ ที่นั่งคืน (held −2) · รับยอดส่งหลังหมด ⇒ HOLD_EXPIRED ไม่ฟื้น · ไม่มีแถวสมุด", async () => {
    needA3(); const d = await mkDep(); const h = await fxHold(d, ACC.PN2, { expiresAt: new Date(NOW.getTime() + 10 * 60_000) }); const v = V(await confirmFull(ACC.PN2, h), "ยืนยัน");
    const later = new Date(NOW.getTime() + 30 * 60_000); await call(T("runExpireHolds"), later, { tenantIds: [tA] });
    eq([(await holdRow(h)).status, (await depRow(d)).held], ["EXPIRED", 0], "กวาด");
    const b = await bk(String(v.bookingId)); const r = await call(T("recordAgencyRemittance"), staffCtx("oa", { now: later }), { bookingId: b.id, expectedVersion: Number(b.version), amountSatang: R0, tender: "TRANSFER", receivedAt: later, idempotencyKey: key() });
    codeR(r, ["HOLD_EXPIRED", "BAD_STATE"], "หลังหมดเวลา"); eq((await rowsOf(ACC.PN2)).length, 0, "ไม่มีแถว");
  });
  await st("P-5", "[service] รับยอดส่ง ×2 ∥ ตัวกวาด ณ วินาทีหมดเวลา ⇒ ผลเดียว: CONFIRMED (5 แถว Σ 0 · hold CONVERTED) หรือ EXPIRED (0 แถว · held คืน) · ไม่มี 40P01 · I1–I12 · L1–L3", async () => {
    needA3(); const d = await mkDep(); const exp = new Date(NOW.getTime() + 10 * 60_000); const h = await fxHold(d, ACC.PNX, { expiresAt: exp }); const v = V(await confirmFull(ACC.PNX, h), "ยืนยัน");
    const b = await bk(String(v.bookingId)); const at = new Date(exp.getTime() - 1);
    const rm = () => call(T("recordAgencyRemittance"), staffCtx("oa", { now: at }), { bookingId: b.id, expectedVersion: Number(b.version), amountSatang: R0, tender: "TRANSFER", receivedAt: at, idempotencyKey: `same${b.id}` });
    const rs = await withTimer(Promise.all([rm(), rm(), call(T("runExpireHolds"), exp, { tenantIds: [tA] })]), 120_000, "P-5"); ok(!rs.some(isDeadlock), "40P01");
    const rows = await ledgerOf(String(b.id)); const st0 = String((await holdRow(h)).status);
    ok((st0 === "CONVERTED" && rows.length === 5 && rows.reduce((a, r) => a + Number(r.amountSatang), 0) === 0) || (st0 === "EXPIRED" && rows.length === 0), `ผลผสม: hold ${st0} แถว ${rows.length}`);
    eq([await invI([tA]), await ledgerViol([tA])], [[], []], "ค่าคงที่");
  });
  await st("P-6", "[service] OQ132 (เดิม OQ128): เลขอ้างอิงเดียวกัน — recordAgentReceipt ก่อน แล้วรับยอดส่ง ⇒ สำเร็จ + warnings มี REFERENCE_SEEN · กลับกัน (รับยอดส่งก่อน แล้ว recordAgentReceipt) ⇒ สำเร็จ + warnings มี REFERENCE_SEEN · ตัวควบคุม: เลขใหม่ ⇒ ไม่มีคำเตือน", async () => {
    needA3(); const ref1 = "TRX-2026-1112-7001", ref2 = "TRX-2026-1112-7002";
    const d = await mkDep(); const h1 = await fxHold(d, ACC.PNR), h2 = await fxHold(d, ACC.PNR);
    const rec = (ref: string) => call(AG("recordAgentReceipt"), { tenantId: tA, actorUserId: USR.oa }, { agentAccountId: ACC.PNR, kind: "PAYMENT", unitId: uA, amountSatang: 1_000, tender: "TRANSFER", receivedAt: new Date(NOW.getTime() - HOUR), reference: ref, idempotencyKey: key() }, { now: NOW });
    const c0 = V(await rec("TRX-2026-1112-7000"), "ตัวควบคุม"); eq(c0.warnings, [], "เลขใหม่");
    V(await rec(ref1), "รับเงิน"); const b1 = V(await confirmFull(ACC.PNR, h1), "ยืนยัน 1"); const r1 = V(await remit(String(b1.bookingId), R0, { reference: ref1 }), "รับยอดส่ง 1"); ok(asArr(r1.warnings).length === 0 ? (r1.warnings as unknown[] ?? []).includes("REFERENCE_SEEN") : (r1.warnings as unknown[]).includes("REFERENCE_SEEN"), `ไม่เตือน: ${fmt(r1)}`);
    const b2 = V(await confirmFull(ACC.PNR, h2), "ยืนยัน 2"); V(await remit(String(b2.bookingId), R0, { reference: ref2 }), "รับยอดส่ง 2"); const w2 = V(await rec(ref2), "รับเงินซ้ำเลข"); ok((w2.warnings as unknown[]).includes("REFERENCE_SEEN"), `ไม่เตือน: ${fmt(w2)}`);
  });

  await st("P-7", "[service] การจองเอเจนซี่ PAY_NOW ที่ยัง HOLD: recordTripPayment / tripPaymentIntent ⇒ ปฏิเสธ (moneyBookingGate เดิม) · ไม่มี TripMoneyEvent", async () => {
    needA3(); const d = await mkDep(); const h = await fxHold(d, ACC.PN2); const v = V(await confirmFull(ACC.PN2, h), "PAY_NOW HOLD"); const id = String(v.bookingId);
    ok((await call(T("recordTripPayment"), staffCtx(), { bookingId: id, amountSatang: R0, tender: "TRANSFER", idempotencyKey: key() })).ok !== true, "recordTripPayment");
    ok((await call(T("tripPaymentIntent"), staffCtx(), { bookingId: id })).ok !== true, "payment intent"); eq(await countOf(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "bookingId" = $1`, [id]), 0, "TripMoneyEvent");
  });
  await st("P-8", "[service] รับยอดส่ง ∥ ร้านยกเลิกการจอง HOLD (cancelTripBooking) ⇒ ผลเดียว: CONFIRMED + 5 แถว Σ 0 หรือ CANCELLED + 0 แถว · ไม่มี 40P01 · ค่าคงที่ [ชั่วคราว: รูปอินพุต cancelTripBooking]", async () => {
    needA3(); const d = await mkDep(); const h = await fxHold(d, ACC.PN2); const v = V(await confirmFull(ACC.PN2, h), "PAY_NOW HOLD"); const b = await bk(String(v.bookingId));
    const rs = await withTimer(Promise.all([remit(String(b.id), R0), call(T("cancelTripBooking"), staffCtx(), { bookingId: b.id, expectedVersion: Number(b.version), reason: "ลูกค้ายกเลิก", idempotencyKey: key() })]), 120_000, "P-8");
    ok(!rs.some(isDeadlock), "40P01"); const st0 = String((await bk(String(b.id))).status); const rows = await ledgerOf(String(b.id));
    ok((st0 === "CONFIRMED" && rows.length === 5 && rows.reduce((a, r) => a + Number(r.amountSatang), 0) === 0) || (st0 === "CANCELLED" && rows.length === 0), `ผลผสม: ${st0} แถว ${rows.length} · ${fmt(rs).slice(0, 160)}`);
    eq([await invI([tA]), await ledgerViol([tA])], [[], []], "ค่าคงที่");
  });
  await st("G-8", "[service] hold หมดเวลาแล้ว (expiresAt < now) ⇒ HOLD_NOT_FOUND หรือ HOLD_EXPIRED · ไม่เขียน", async () => {
    needA3(); const d = await mkDep(); const h = await fxHold(d, ACC.OTH, { expiresAt: new Date(NOW.getTime() - 60_000) }); const s0 = await snapAcc(ACC.OTH, h);
    const r = await confirmFull(ACC.OTH, h); codeR(r, ["HOLD_NOT_FOUND", "HOLD_EXPIRED"], "หมดเวลา"); eq(await snapAcc(ACC.OTH, h), s0, "ไม่เขียน");
  });
  await st("B-7", "[service] agentMoneyFactsOf (ctx AGENT ของบัญชี CR หลัง B-1) ⇒ ยอด 9,348,150 · วงเงิน 15,000,000 · เหลือ 5,651,850 · วิธีจ่าย CREDIT [ชั่วคราว: ชื่อช่องผล]", async () => {
    ok(B1.bookingId, `${NB}: B-1 ยังไม่ผ่าน`); const v = V(await call(T("agentMoneyFactsOf"), agentCtx(ACC.CR)), "facts");
    const nums = Object.values(v).filter((x) => typeof x === "number"); ok(nums.includes(9_348_150) && nums.includes(5_651_850), `ไม่มียอด/วงเงินที่เหลือ: ${fmt(v)}`); ok(JSON.stringify(v).includes("CREDIT"), "วิธีจ่าย");
  });
  await st("K-3", "[db] OQ130: ผู้จองของการจองเอเจนซี่ยังเป็น Party ของร้าน (bookerPartyId ไม่ว่าง) แต่ marketingEligible false (ค่าเริ่ม)", async () => {
    ok(B1.bookingId, `${NB}: B-1 ยังไม่ผ่าน`); const b = await bk(String(B1.bookingId)); ok(b.bookerPartyId, "ไม่มี bookerPartyId"); eq(b.marketingEligible, false, "การตลาด");
  });
  // ═══════════════ R ตัวเขียนชุดของการจอง (postBookingLedgerInTx · ระดับไฟล์) ═══════════════
  section("R", "postBookingLedgerInTx: ชุด 1–6 แถว · PAYMENT+bookingId · ความเป็นเจ้าของ (m-7 REFS_OWNER)");
  /** การจอง/คอมฯ ดิบ (ฟิกซ์เจอร์) ของบัญชี — ใช้ทดสอบตัวเขียนแยกจากทางยืนยัน */
  const rawBooking = async (acc: string, o: { tenant?: string; unit?: string; status?: string; collectMode?: string; payMethod?: string; dep?: string } = {}) => {
    const tenant = o.tenant ?? tA, unit = o.unit ?? (tenant === tA ? uA : uB); const id = rid("bk");
    await insertRow("TripBooking", { id, tenantId: tenant, unitId: unit, code: `TR-QC-${hex(3)}`, publicTokenHash: hex(32), status: o.status ?? "CONFIRMED", productId: tenant === tA ? PRD.A?.id ?? rid("p") : PRD.B?.id ?? rid("p"), departureId: o.dep ?? rid("d"), travelDate: DEP_DATE, channel: acc ? "AGENT_PORTAL" : "COUNTER",
      agentAccountId: acc || null, collectMode: o.collectMode ?? (acc ? "AGENT" : "SHOP"), payMethod: o.payMethod ?? (acc ? "CREDIT" : "PAY_LATER"), contactRoute: acc ? "VIA_AGENT" : "DIRECT", currency: "THB", grossSatang: 820_000, discountSatang: 0, agentDiscountSatang: 0, passThroughSatang: 120_000,
      vatSatang: 0, commissionSatang: acc ? 105_000 : 0, commissionVatSatang: 0, whtSatang: acc ? 3_150 : 0, netToShopSatang: acc ? R0 : 820_000, accountingState: "NONE", policySnapshot: "{}" });
    let cm: string | null = null;
    if (acc) cm = await insertRow("AgentCommission", { id: rid("cm"), tenantId: tenant, agentAccountId: acc, bookingKind: "TRIP", bookingId: id, bookingUnitId: unit, baseSatang: 700_000, rateBp: 1500, commissionSatang: 105_000, vatSatang: 7_350, whtMode: "FLAT", whtRateBp: 300, whtSatang: 3_150, settleMode: "NETTED" });
    return { id, cm, unit, tenant };
  };
  const sysCtx = (tenant = tA, unit = uA): Rec => ({ tenantId: tenant, unitId: unit, channel: "COUNTER", actor: { kind: "SYSTEM", job: "agency.confirm" }, now: NOW, locale: "th" });
  const writeBooking = async (acc: string, entries: Rec[], tenant = tA, unit = uA) => { const f = LEDF.mod?.postBookingLedgerInTx as AnyFn | undefined; if (typeof f !== "function") throw new AssertFail(`${NB}: agent-ledger.ts ไม่ส่งออก postBookingLedgerInTx`); return inTx(tenant, unit, (tx) => f(tx, R(sysCtxParsed(tenant, unit)), acc, entries) as Promise<unknown>); };
  const sysCtxParsed = (tenant: string, unit: string) => { const pc = R((TRI.mod?.parseCtx as AnyFn | undefined)?.(sysCtx(tenant, unit))); return pc.ok === true ? pc.c : { tenantId: tenant, unitId: unit, channel: "COUNTER", actor: { kind: "SYSTEM", job: "agency.confirm" }, clock: { now: NOW, iso: NOW.toISOString() }, offerFailures: [] }; };
  const setRows = (b: { id: string; cm: string | null; unit: string }, o: { vat?: number; payment?: number } = {}): Rec[] => {
    const ref = { bookingKind: "TRIP", bookingId: b.id, unitId: b.unit };
    const rows: Rec[] = [{ kind: "CHARGE", amountSatang: 700_000, idempotencyKey: `charge:${b.id}`, ...ref }, { kind: "CHARGE_PASS_THROUGH", amountSatang: 120_000, idempotencyKey: `pt:${b.id}`, ...ref },
      { kind: "COMMISSION_NETTED", amountSatang: -105_000, idempotencyKey: `net:${b.cm}`, commissionId: b.cm, ...ref }];
    if (o.vat) rows.push({ kind: "COMMISSION_VAT", amountSatang: -o.vat, idempotencyKey: `cvat:${b.cm}`, commissionId: b.cm, ...ref });
    rows.push({ kind: "WHT_GROSSUP", amountSatang: 3_150, idempotencyKey: `wht:${b.cm}`, commissionId: b.cm, ...ref });
    if (o.payment) rows.push({ kind: "PAYMENT", amountSatang: -o.payment, idempotencyKey: `pay:rem:${b.id}`, bookingId: b.id, unitId: b.unit, tender: "TRANSFER", receivedAt: new Date(NOW.getTime() - HOUR), reference: "TRX-2026-1112-5555" });
    return rows;
  };
  await st("R-1", "[db] ชุด 5 แถว (VAT คอมฯ 7,350 ≠ 0) ⇒ seq ติดกัน · Σ 710,800 · ชุด 6 แถว (+PAYMENT −710,800 ที่มี bookingId) ⇒ Σ 0 · แถว PAYMENT มี bookingId tender receivedAt reference", async () => {
    needA3(); const b5 = await rawBooking(ACC.WR), b6 = await rawBooking(ACC.WR);
    const v5 = V(await writeBooking(ACC.WR, setRows(b5, { vat: 7_350 })), "ชุด 5"); eq([asArr(v5.entries).map((e) => e.seq), v5.balanceSatang], [[1, 2, 3, 4, 5], 710_800], "5 แถว");
    const v6 = V(await writeBooking(ACC.WR, setRows(b6, { vat: 7_350, payment: 710_800 })), "ชุด 6"); eq([asArr(v6.entries).length, v6.balanceSatang], [6, 710_800], "6 แถว");
    const pay = (await ledgerOf(b6.id)).find((r) => r.kind === "PAYMENT") ?? {}; eq([pay.bookingId, pay.bookingKind, pay.tender, pay.reference, pay.amountSatang], [b6.id, "TRIP", "TRANSFER", "TRX-2026-1112-5555", -710_800], "PAYMENT");
  });
  await st("R-2", "[db] ชุด 7 แถว ⇒ VALIDATION field entries ไม่เขียน · ทาง facade postAgentLedgerInTx ยังปฏิเสธ PAYMENT ที่มี bookingId (VALIDATION REFS)", async () => {
    needA3(); const b = await rawBooking(ACC.WR); const seven = [...setRows(b, { vat: 1_000, payment: 1 }), { kind: "CHARGE", amountSatang: 1, idempotencyKey: `x:${hex()}`, bookingKind: "TRIP", bookingId: b.id, unitId: uA }];
    const n0 = (await rowsOf(ACC.WR)).length; const r = await writeBooking(ACC.WR, seven); ok(r.ok === false && r.code === "VALIDATION" && R(r.details).field === "entries", `7 แถว: ${fmt(r)}`); eq((await rowsOf(ACC.WR)).length, n0, "ไม่เขียน");
    const f = T("postAgentLedgerInTx"); const fr = await inTx(tA, uA, (tx) => f(tx, staffCtx(), { agentAccountId: ACC.WR, entries: [{ kind: "PAYMENT", amountSatang: -100, unitId: uA, bookingId: b.id, tender: "CASH", receivedAt: NOW, idempotencyKey: key() }] }) as Promise<unknown>);
    ok(fr.ok === false && fr.code === "VALIDATION", `facade: ${fmt(fr)}`);
  });
  await st("R-3", "[db] m-7 ความเป็นเจ้าของ: bookingId ของร้าน B · ของเอเจนซี่อื่น · ที่ไม่มี ⇒ STATE_CONFLICT REFS_OWNER ผลเท่ากันทุกไบต์ · commissionId ของการจองอื่น ⇒ REFS_OWNER · refEntryId ของบัญชีอื่น ⇒ REFS_OWNER · ไม่เขียน", async () => {
    needA3(); const mine = await rawBooking(ACC.CD), other = await rawBooking(ACC.OTH), foreign = await rawBooking(ACC.BB, { tenant: tB });
    const charge = (bId: string, k = `charge:${bId}`) => [{ kind: "CHARGE", amountSatang: 700_000, idempotencyKey: k, bookingKind: "TRIP", bookingId: bId, unitId: uA }];
    const k = key("r3"); const rs = [await writeBooking(ACC.CD, charge(foreign.id, k)), await writeBooking(ACC.CD, charge(other.id, k)), await writeBooking(ACC.CD, charge(rid("bghost"), k))];
    codeR(rs[0], "STATE_CONFLICT", "ร้าน B", "REFS_OWNER"); eq(new Set(rs.map((r) => JSON.stringify(r))).size, 1, `ผลต่างกัน ${rs.map((r) => fmt(r).slice(0, 60)).join(" | ")}`);
    codeR(await writeBooking(ACC.CD, [{ kind: "COMMISSION_NETTED", amountSatang: -105_000, idempotencyKey: key(), commissionId: other.cm, bookingKind: "TRIP", bookingId: mine.id, unitId: uA }]), "STATE_CONFLICT", "คอมฯ ของการจองอื่น", "REFS_OWNER");
    const oe = String((await insertRow("AgentLedgerEntry", { tenantId: tA, agentAccountId: ACC.OTH, unitId: uA, seq: 999, kind: "CHARGE", amountSatang: 1, bookingKind: "TRIP", bookingId: other.id, idempotencyKey: `fx:${hex()}`, actorId: "qc" })));
    try { codeR(await writeBooking(ACC.CD, [{ kind: "CANCELLATION", amountSatang: -1, idempotencyKey: key(), refEntryId: oe, bookingKind: "TRIP", bookingId: mine.id, unitId: uA }]), "STATE_CONFLICT", "refEntryId บัญชีอื่น", "REFS_OWNER"); }
    finally { await pgTx(async (c) => { await c.query(`SET LOCAL shark.ledger_purge = 'on'`); await c.query(`DELETE FROM "AgentLedgerEntry" WHERE id = $1`, [oe]); }, true); }
    eq((await rowsOf(ACC.CD)).length, 0, "ไม่เขียน");
  });

  // ═══════════════ C ร้านยกเลิกรอบ (B-1 · cancel-departure.ts) ═══════════════
  section("C", "ร้านยกเลิกรอบที่มีการจองเอเจนซี่ (B-1) + ตัวควบคุมการจองตรง");
  let CD: Rec = {};
  const cancelDep = async (dep: string, n: number) => call(T("cancelDepartureWithBookings"), { tenantId: tA, actorUserId: USR.oa }, { unitId: uA, departureId: dep, expectedVersion: Number((await depRow(dep)).version), kind: "EXTERNAL", reason: "คลื่นลมแรง", confirmBookings: n, idempotencyKey: key("cd") }, { now: NOW });
  const outcomeOf = async (bookingId: string) => (await q<Rec>(`SELECT choice FROM "TripDepartureCancelOutcome" WHERE "bookingId" = $1`, [bookingId]))[0]?.choice ?? null;
  await st("C-1", "[service] ร้านยกเลิกรอบที่มี: การจองเอเจนซี่ CONFIRMED (paid 0) + การจองตรง CONFIRMED (paid 0 · ตัวควบคุม · สร้างผ่าน bookTripsNow จริง) ⇒ แถวผลของเอเจนซี่ AGENCY_MONEY_HELD (ไม่ดูยอด) · การจองตรง PENDING เหมือนเดิม", async () => {
    needA3(); const d = await mkDep(); const ag = await rawBooking(ACC.CD, { dep: d }); await q(`UPDATE "TripDeparture" SET sold = sold + 2 WHERE id = $1`, [d]); const dir = { id: await mkDirect(d) }; eq((await bk(dir.id)).status, "CONFIRMED", "การจองตรงผ่านบริการ"); /* ORACLE-EDIT A1.5a3 รอบ 1: การจองตรงผ่าน bookTripsNow (เดิมแถวดิบ) */
    const r = await cancelDep(d, 2); V(r, "ยกเลิกรอบ"); eq([await outcomeOf(ag.id), await outcomeOf(dir.id)], ["AGENCY_MONEY_HELD", "PENDING"], "แถวผล"); CD = { dep: d, ag: ag.id, dir: dir.id };
  });
  await st("C-2", "[service] งานเลยเส้นตาย runDepartureCancelDefault ×2 (หลัง decideBy) ⇒ แถวผลเอเจนซี่ยัง AGENCY_MONEY_HELD · การจองเอเจนซี่ยัง CONFIRMED · นับใน held.AGENCY_HELD · ตัวควบคุม: การจองตรง (bookTripsNow) ถูกงานปิด (แถวผล ≠ PENDING)", async () => {
    ok(CD.ag, `${NB}: C-1 ยังไม่ผ่าน`); const later = new Date(NOW.getTime() + 40 * DAY); let held = 0;
    for (let i = 0; i < 2; i++) { const r = R(await T("runDepartureCancelDefault")(later, { tenantIds: [tA] })); held = Number(R(r.held).AGENCY_HELD ?? 0); }
    eq([await outcomeOf(String(CD.ag)), (await bk(String(CD.ag))).status], ["AGENCY_MONEY_HELD", "CONFIRMED"], "ไม่แตะ"); ok(held >= 1, `held.AGENCY_HELD ${held}`);
    const od = await outcomeOf(String(CD.dir)); ok(od !== "PENDING", `ตัวควบคุม: งานต้องยังปิดการจองตรง (แถวผล ${String(od)})`); INFO.push(`C-2: งานเลยเส้นตาย ⇒ การจองตรง ${String(od)} / ${String((await bk(String(CD.dir))).status)} · เอเจนซี่ข้าม`); /* ORACLE-EDIT A1.5a3 รอบ 1 */
  });
  await st("C-3", "[service] NO_MONEY ของร้านบนการจองเอเจนซี่ ⇒ ปฏิเสธ · แถวผลเก่า PENDING (ฟิกซ์เจอร์จำลองข้อมูลก่อน a3) + NO_MONEY ⇒ settleNoMoneyInTx FORBIDDEN AGENCY_NOT_ENABLED · MOVE ⇒ ปฏิเสธ · ตัวควบคุม: การจองตรง NO_MONEY ⇒ ok", async () => {
    ok(CD.ag, `${NB}: C-1 ยังไม่ผ่าน`);
    const res = (b: string, choice: string) => call(T("resolveCancelledBooking"), { tenantId: tA, actorUserId: USR.oa }, { unitId: uA, bookingId: b, expectedVersion: 0, choice, idempotencyKey: key() }, { now: NOW });
    const ex = async (b: string) => Number((await bk(b)).version);
    const r1 = await call(T("resolveCancelledBooking"), { tenantId: tA, actorUserId: USR.oa }, { unitId: uA, bookingId: CD.ag, expectedVersion: await ex(String(CD.ag)), choice: "NO_MONEY", idempotencyKey: key() }, { now: NOW }); ok(r1.ok === false, `NO_MONEY เอเจนซี่: ${fmt(r1)}`);
    await q(`UPDATE "TripDepartureCancelOutcome" SET choice = 'PENDING' WHERE "bookingId" = $1`, [CD.ag]);
    try { const r2 = await call(T("resolveCancelledBooking"), { tenantId: tA, actorUserId: USR.oa }, { unitId: uA, bookingId: CD.ag, expectedVersion: await ex(String(CD.ag)), choice: "NO_MONEY", idempotencyKey: key() }, { now: NOW }); codeR(r2, "FORBIDDEN", "แถวผลเก่า", "AGENCY_NOT_ENABLED"); }
    finally { await q(`UPDATE "TripDepartureCancelOutcome" SET choice = 'AGENCY_MONEY_HELD' WHERE "bookingId" = $1 AND choice = 'PENDING'`, [CD.ag]); }
    eq((await bk(String(CD.ag))).status, "CONFIRMED", "ยังไม่ถูกปิด"); void res;
    /* ORACLE-EDIT A1.5a3 รอบ 1: ตัวควบคุมบนรอบใหม่ (การจองตรงของ C-1 ถูกงานเลยเส้นตายใน C-2 ปิดไปแล้ว — ถูกต้อง) · การจองตรงผ่าน bookTripsNow */
    const d2 = await mkDep(); const dir2 = await mkDirect(d2); V(await cancelDep(d2, 1), "ยกเลิกรอบควบคุม"); eq(await outcomeOf(dir2), "PENDING", "แถวผลการจองตรง");
    V(await call(T("resolveCancelledBooking"), { tenantId: tA, actorUserId: USR.oa }, { unitId: uA, bookingId: dir2, expectedVersion: await ex(dir2), choice: "NO_MONEY", idempotencyKey: key() }, { now: NOW }), "ตัวควบคุม: การจองตรง NO_MONEY");
    eq([await outcomeOf(dir2), (await bk(dir2)).status, Number((await depRow(d2)).sold)], ["NO_MONEY", "CANCELLED", 0], "ตัวควบคุม: ปิดจริง (settleNoMoneyInTx)");
  });
  await st("C-4", "[service] ยกเลิกรอบที่มีการจองเอเจนซี่ PAY_NOW ที่ยัง HOLD (จริงจาก P-path) ⇒ สภาพหลังยกเลิก: แถวผล AGENCY_MONEY_HELD หรือการจอง HOLD ถูกยกเลิกพร้อมคืนที่ — ไม่มีสมุด · จดผล [ชั่วคราว: ใบสรุปไม่ระบุการจอง HOLD]", async () => {
    needA3(); const d = await mkDep(); const h = await fxHold(d, ACC.PN2); const v = V(await confirmFull(ACC.PN2, h), "PAY_NOW HOLD");
    const r = await cancelDep(d, 0); const b = await bk(String(v.bookingId)); const oc = await outcomeOf(String(v.bookingId));
    INFO.push(`C-4: ยกเลิกรอบ ⇒ ${r.ok === true ? "ok" : String(r.code)} · การจอง ${String(b.status)} · แถวผล ${String(oc)} · hold ${String((await holdRow(h)).status)}`);
    ok(r.ok === true, `ยกเลิกรอบ: ${fmt(r)}`); ok(oc === "AGENCY_MONEY_HELD" || ["CANCELLED", "EXPIRED"].includes(String(b.status)), `สภาพ: ${String(b.status)} ${String(oc)}`); eq((await ledgerOf(String(v.bookingId))).length, 0, "ไม่มีสมุด");
  });

  // ═══════════════ O ทางเดิมบนการจองเอเจนซี่ ═══════════════
  section("O", "ทางเดิมที่ต้องปิดบนการจองเอเจนซี่ + ตัวควบคุมการจองตรง");
  await st("O-1", "[service] transitionBookingInTx CONFIRMED→CANCELLED: การจองเอเจนซี่ ⇒ FORBIDDEN AGENCY_NOT_ENABLED (สถานะไม่เปลี่ยน) · การจองตรง (ตัวควบคุม) ⇒ ok · เอเจนซี่ CONFIRMED→TRAVELLED ⇒ ok (state.ts :49)", async () => {
    needA3(); const ag = await rawBooking(ACC.OTH), ag2 = await rawBooking(ACC.OTH); const dir = { id: await mkDirect(await mkDep()) }; /* ORACLE-EDIT A1.5a3 รอบ 1: ตัวควบคุมการจองตรงผ่าน bookTripsNow */
    const tr = async (id: string, to: string) => { const v0 = Number((await bk(id)).version); return inTx(tA, uA, (tx) => T("transitionBookingInTx")(tx, staffCtx(), { bookingId: id, from: "CONFIRMED", to, expectedVersion: v0 }) as Promise<unknown>); };
    codeR(await tr(ag.id, "CANCELLED"), "FORBIDDEN", "เอเจนซี่ยกเลิก", "AGENCY_NOT_ENABLED"); eq((await bk(ag.id)).status, "CONFIRMED", "สถานะ");
    const rd = await tr(dir.id, "CANCELLED"); ok(rd.ok === true, `ตัวควบคุม: การจองตรงยกเลิกได้ ${fmt(rd)}`); eq((await bk(dir.id)).status, "CANCELLED", "การจองตรง CANCELLED"); ok((await tr(ag2.id, "TRAVELLED")).ok === true, "เอเจนซี่ TRAVELLED ได้");
  });
  await st("O-2", "[service] changeTripBooking บนการจองเอเจนซี่ ⇒ FORBIDDEN AGENCY_NOT_ENABLED · คำขอรูปถูก (quote จริง) · ไม่เขียน · การจองตรง (bookTripsNow) รูปเดียวกัน ⇒ ok ย้ายรอบจริง (ตัวควบคุม)", async () => {
    needA3(); const d1 = await mkDep(), d2 = await mkDep(); const ag = await rawBooking(ACC.OTH, { dep: d1 }); const dir = await mkDirect(d1); /* ORACLE-EDIT A1.5a3 รอบ 1: คำขอรูปถูก (quoteId/quoteExpiresAt จริง) ⇒ ถึงด่านหลังอ่านการจอง · ตัวควบคุมการจองตรงผ่านบริการ */
    const ch = async (id: string) => { const ln = lineA(d2); const qt = V(await call(T("quoteTrips"), staffCtx(), { lines: [ln] }, {}), "quote"); return call(T("changeTripBooking"), staffCtx(), { bookingId: id, expectedVersion: Number((await bk(id)).version), line: ln, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("ch") }, {}); };
    const a0 = await bk(ag.id); codeR(await ch(ag.id), "FORBIDDEN", "เอเจนซี่", "AGENCY_NOT_ENABLED"); const a1 = await bk(ag.id); eq([a1.departureId, a1.version], [a0.departureId, a0.version], "เอเจนซี่ไม่เขียน");
    const c = await ch(dir); ok(c.ok === true, `ตัวควบคุม: การจองตรงเปลี่ยนรอบได้ ${fmt(c)}`); eq((await bk(dir)).departureId, d2, "การจองตรงย้ายไป d2");
  });
  await st("O-3", "[service] การจองเอเจนซี่จริง (B-1): token HMAC ของ id เปิดหน้าลูกค้าไม่ได้ (ค้นด้วย sha256(token) ⇒ ไม่พบ) · tripPaymentIntent ⇒ ปฏิเสธ · recordTripPayment ⇒ ปฏิเสธ (moneyBookingGate) · listTripDues ⇒ []", async () => {
    ok(B1.bookingId, `${NB}: B-1 ยังไม่ผ่าน`); const id = String(B1.bookingId); const tok = String(tf("bookingPublicToken")?.(id));
    eq(await countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "publicTokenHash" = $1`, [sha256h(tok)]), 0, "หน้าลูกค้า");
    ok((await call(T("tripPaymentIntent"), staffCtx(), { bookingId: id })).ok !== true, "payment intent");
    ok((await call(T("recordTripPayment"), staffCtx(), { bookingId: id, amountSatang: 1_000, tender: "CASH", idempotencyKey: key() })).ok !== true, "recordTripPayment");
    const d0 = await call(T("listTripDues"), staffCtx(), { bookingId: id }); ok(d0.ok !== true || asArr(R(d0).value ?? []).length === 0 || asArr(R(R(d0).value).dues).length === 0, `dues: ${fmt(d0)}`);
  });
  await st("O-4", "[service] ด่านเดิมของ AGENT คงปิด: initialBookingStatus กับผู้กระทำ AGENT ⇒ ปฏิเสธ · confirmTrips / bookTripsNow ด้วย ctx AGENT ⇒ FORBIDDEN (ไม่ใช่ทางลัดไปยืนยันเอเจนซี่)", async () => {
    needA3();
    for (const n of ["confirmTrips", "bookTripsNow"]) { const f = tf(n); if (!f) continue; const r = await call(f, agentCtx(ACC.OTH), {}); ok(r.ok !== true && (r.code === "FORBIDDEN" || r.code === "VALIDATION"), `${n}: ${fmt(r)}`); }
    const ib = tf("initialBookingStatus"); if (ib) { const r = R(ib({ actorKind: "AGENT", confirmMode: "AUTO", payMethod: "PAY_NOW" })); ok(r.ok !== true, `initialBookingStatus AGENT: ${fmt(r)}`); }
  });

  // ═══════════════ K ติดต่อ/การตลาด/manifest ═══════════════
  section("K", "contactRoute / marketingEligible จาก snapshot (A30/A31 · OQ130) + manifest");
  await st("K-1", "[service] บัญชีตั้ง A31 DIRECT + A30 true ⇒ การจอง contactRoute DIRECT · marketingEligible true · ค่าเริ่ม (B-3) VIA_AGENT/false", async () => {
    const d = await mkDep(); const h = await fxHold(d, ACC.MK); const v = V(await confirmFull(ACC.MK, h), "ยืนยัน"); const b = await bk(String(v.bookingId));
    eq([b.contactRoute, b.marketingEligible], ["DIRECT", true], "ตามค่าตั้ง");
  });
  await st("K-2", "[service] manifest ของรอบ: แถวการจองเอเจนซี่ (VIA_AGENT) phoneMasked null · contactRoute VIA_AGENT · agentAccountId · แถวการจองเอเจนซี่ DIRECT ⇒ phoneMasked ไม่ null", async () => {
    ok(B1.bookingId, `${NB}: B-1 ยังไม่ผ่าน`);
    const vm = R(await T("loadManifestVM")({ tenantId: tA, actorUserId: USR.oa }, { unitId: uA, departureId: B1.dep }, { now: NOW })); ok(vm.ok === true, `manifest: ${fmt(vm).slice(0, 200)}`);
    const row = asArr(R(vm.vm).groups).flatMap((g) => asArr(g.rows)).find((r) => r.bookingId === B1.bookingId) ?? {};
    eq([row.phoneMasked, row.contactRoute, row.agentAccountId], [null, "VIA_AGENT", ACC.CR], "แถว");
  });

  // ═══════════════ X ตัวควบคุมการจองตรง ═══════════════
  section("X", "ตัวควบคุมการจองตรง (บรรทัดที่แก้ใน booking.ts / cancel-departure.ts / agent-money.ts) — ผลเท่าที่ฐานเดิมให้");
  await st("X-1", "[service] recordAgentReceipt ที่ไม่มี reference ซ้ำ ⇒ warnings [] (ทาง a2 เดิม) · ไม่มี reference ⇒ warnings []", async () => {
    needA3(); const rec = (ref?: string) => call(AG("recordAgentReceipt"), { tenantId: tA, actorUserId: USR.oa }, { agentAccountId: ACC.DIR, kind: "PAYMENT", unitId: uA, amountSatang: 500, tender: "CASH", receivedAt: new Date(NOW.getTime() - HOUR), ...(ref ? { reference: ref } : {}), idempotencyKey: key() }, { now: NOW });
    eq([V(await rec("TRX-2026-1112-9001"), "เลขใหม่").warnings, V(await rec(), "ไม่มีเลข").warnings], [[], []], "ไม่เตือน");
  });
  await st("X-2", "[db] การจองตรงที่ T1.6 ยกเลิกรอบ (C-1): แถวผล PENDING · resolve NO_MONEY ได้ (C-3) · การจองตรงไม่มี agentAccountId/collectMode SHOP (ไม่ถูกจัดเป็นเอเจนซี่)", async () => {
    ok(CD.dir, `${NB}: C-1 ยังไม่ผ่าน`); const b = await bk(String(CD.dir)); eq([b.agentAccountId, b.collectMode], [null, "SHOP"], "การจองตรง");
  });

  await st("X-3", "[service] ตัวควบคุมทางตรงผ่านบริการจริง (บรรทัดที่ a3 แก้ใน booking.ts): bookTripsNow PAY_LATER ⇒ CONFIRMED · agentAccountId null · collectMode SHOP · publicTokenHash = sha256(token ของ id) (L12 กลับด้าน) · recordTripPayment 100,000 ⇒ ok · TripMoneyEvent RECEIVED 1 · ไม่มีแถวสมุดเอเจนซี่ · PAY_NOW ⇒ HOLD", async () => { // ORACLE-EDIT A1.5a3 รอบ 1
    needA3(); const d = await mkDep(); const id = await mkDirect(d); const b = await bk(id);
    eq([b.status, b.agentAccountId, b.collectMode], ["CONFIRMED", null, "SHOP"], "การจองตรง"); const tok = tf("bookingPublicToken")?.(id) as string | null; ok(tok && sha256h(tok) === b.publicTokenHash, "publicTokenHash ของการจองตรงต้อง = sha256(token)");
    V(await call(T("recordTripPayment"), staffCtx(), { bookingId: id, amountSatang: 100_000, tender: "PROMPTPAY", reference: `QCX3${hex(3)}`, idempotencyKey: key("x3") }), "recordTripPayment การจองตรง");
    eq([await countOf(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "bookingId" = $1 AND kind = 'RECEIVED'`, [id]), (await ledgerOf(id)).length], [1, 0], "เงิน/สมุด");
    eq((await bk(await mkDirect(d, "PAY_NOW"))).status, "HOLD", "PAY_NOW ⇒ HOLD");
  });
  // ═══════════════ ST พายุ ═══════════════
  section("ST", "พายุ: ยืนยัน ∥ ตัวกวาด ∥ ร้านยกเลิกรอบ ∥ เอเจนซี่ปล่อย hold");
  await st("ST-1", "[service] รอบเดียว 8 hold ของบัญชี STORM (วงเงินกว้าง) · พร้อมกัน: ยืนยัน 8 · ปล่อย hold 2 ตัว (agentReleaseInTx) · ตัวกวาด · ร้านยกเลิกรอบ 1 ครั้ง ⇒ ไม่มี 40P01/throw · ทุก hold จบสถานะเดียว · ทุกการจองที่ยืนยันมีชุด CHARGE Σ = netToShop (L4) · I1–I12 + L1–L3/L11 ระหว่าง/หลังพายุ", async () => {
    needA3(); const d = await mkDep("A", { capacity: 40 }); const hs: string[] = []; for (let i = 0; i < 8; i++) hs.push(await fxHold(d, ACC.STORM));
    const preps = await Promise.all(hs.map((h) => prep(ACC.STORM, h))); const ready = preps.filter((p) => p.ok === true).map((p) => R(p.value));
    let stop = false; const seen = new Set<string>(); const sampler = (async () => { while (!stop) { try { for (const v0 of [...await invI([tA]), ...await ledgerViol([tA])]) seen.add(v0); } catch { await sleep(5); } } })();
    let rs: Rec[] = [];
    try {
      rs = await withTimer(Promise.all([...ready.map((p) => confirmTx(p)), ...hs.slice(6).map((h) => inTx(tA, uA, (tx) => T("agentReleaseInTx")(tx, agentCtx(ACC.STORM), { holdId: h }) as Promise<unknown>)), call(T("runExpireHolds"), NOW, { tenantIds: [tA] }), (async () => { await sleep(300); return cancelDep(d, Number((await depRow(d)).sold)); })()]), 240_000, "ST-1");
    } finally { stop = true; await sampler; }
    ok(!rs.some(isDeadlock) && !rs.some((r) => r.ok === "THROW"), `40P01/throw: ${fmt(rs.filter((r) => isDeadlock(r) || r.ok === "THROW").slice(0, 2))}`);
    for (const b of await q<Rec>(`SELECT id, "netToShopSatang", status FROM "TripBooking" WHERE "agentAccountId" = $1 AND "departureId" = $2`, [ACC.STORM, d])) {
      const rows = (await ledgerOf(String(b.id))).filter((r) => r.kind !== "CANCELLATION"); if (["CONFIRMED", "CANCELLED"].includes(String(b.status))) eq(rows.reduce((a, r) => a + Number(r.amountSatang), 0), Number(b.netToShopSatang), `L4 ${String(b.id).slice(-5)}`);
    }
    eq([...seen].slice(0, 5), [], "ค่าคงที่ระหว่างพายุ"); eq([await invI([tA]), await ledgerViol([tA])], [[], []], "หลังพายุ");
  });

  // ═══════════════ Z ปิดท้าย ═══════════════
  section("Z", "ปิดท้าย");
  const anyRan = () => cks.some((c) => c.res === "PASS" && /^(B|W|P|D)-\d+$/.test(c.id));
  await st("Z-1", "[db] I1–I12 + L1–L3/L11 ร้าน A B หลังทั้งชุด", async () => { ok(anyRan(), `${NB}: ยังไม่มีการยืนยันใดผ่าน`); eq([await invI([tA, tB]), await ledgerViol([tA, tB])], [[], []], "ค่าคงที่"); });
  await st("Z-2", "[db] L6: การจองเอเจนซี่ทุกใบของร้าน A ไม่มี TripPaymentDue / TripMoneyEvent / TripRefundRequest · L12: ไม่มีการจองเอเจนซี่ที่ publicTokenHash = sha256(HMAC token)", async () => {
    ok(anyRan(), `${NB}: ยังไม่มีการยืนยันใดผ่าน`);
    eq(await countOf(`SELECT count(*)::int AS n FROM "TripBooking" b WHERE b."tenantId" = $1 AND b."collectMode" = 'AGENT' AND (EXISTS (SELECT 1 FROM "TripPaymentDue" d WHERE d."bookingId" = b.id) OR EXISTS (SELECT 1 FROM "TripMoneyEvent" m WHERE m."bookingId" = b.id) OR EXISTS (SELECT 1 FROM "TripRefundRequest" r WHERE r."bookingId" = b.id))`, [tA]), 0, "L6");
    const bs = await q<Rec>(`SELECT id, "publicTokenHash" FROM "TripBooking" WHERE "tenantId" = $1 AND "collectMode" = 'AGENT' AND code NOT LIKE 'TR-QC-%'`, [tA]);
    eq(bs.filter((b) => { const t = tf("bookingPublicToken")?.(b.id) as string | null; return t && sha256h(t) === b.publicTokenHash; }).map((b) => b.id), [], "L12");
  });
  await st("Z-3", "[db] PDPA: ไม่มีชื่อ/เบอร์/อีเมลของผู้จองในสมุด (reference/reason/idempotencyKey) และใน payload ของ agency.credit.exceeded", async () => {
    ok(anyRan(), `${NB}: ยังไม่มีการยืนยันใดผ่าน`);
    const txt = JSON.stringify([...(await q<Rec>(`SELECT reference, reason, "idempotencyKey" FROM "AgentLedgerEntry" WHERE "tenantId" = $1`, [tA])), ...(await q<Rec>(`SELECT payload FROM "OutboxEvent" WHERE "tenantId" = $1 AND type = $2`, [tA, EV_EXCEEDED]))]);
    ok(!/Jonas|Weber|jonas@|812345678/.test(txt), "พบข้อมูลผู้จอง");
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
console.log(`\n===== QC TRIPS A1.5a3 · ยืนยันการจองเอเจนซี่ + รับยอดส่ง =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} · ข้าม ${skipped.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`แดง "ยังไม่สร้าง": ${notBuilt.join(" ") || "ไม่มี"} · พัง (ข้อสอบ/ฟิกซ์เจอร์): ${broken.join(" ") || "ไม่มี"} · แดงอื่น: ${otherRed.join(" ") || "ไม่มี"}`);
console.log(`ข้อชั่วคราว (รอผู้คุม): ${PROVISIONAL.join(" ") || "ไม่มี"}`);
for (const i of INFO) console.log(`ℹ️ ${i}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), notBuilt, broken, otherRed, skipped: skipped.map((c) => c.id), provisional: PROVISIONAL, groups: groupsOut })}`);
process.exit(exitCode);
