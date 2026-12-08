// QC — TRIPS A1.5a2 · บริการเงินเอเจนซี่ฝั่งร้าน (agency §5.4): สรุปเงิน · สมุด · รับเงิน/เติมกระเป๋า · ขออนุมัติ/คืนยอด/ปรับยอด · คิวเอกสารรอออก · สิทธิ์ §5.6 · audit · พายุ
//   + มติ §13 (ข้อแรกของ a2): ตัวเขียนอ่านผู้ตัดสินจริงของคำอนุมัติบน tx
// oracle ของผู้เขียนข้อสอบ — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบตามมติ)
// ใบสั่ง: ledger/trips-briefs/A1.5.md (§1.3 §1.10 §5.2 a2 §5.4 §5.6–§5.8 §7.2 §8.3 + มติ §9–§13) — รอบ a2 เท่านั้น · ไม่มีจอ/ทางเข้าเอเจนซี่/a3/a4
//   กติกาประหยัด (TRIPS-PROCESS-LEAN): ไม่มีงบบรรทัด · ไม่มีข้อยกเว้นขอบเขตในชุดอื่น · ด่านไฟล์ต้องห้าม + ตัวเขียนเดียวคงไว้
//   ข้อที่ใบไม่ระบุรูป = ป้าย ในชื่อข้อ (รายการท้ายผล) — ผู้คุมตัดสินแล้วรัดตามจริง
//
// กลุ่ม: PC ตัวควบคุม · W มติ §13 · S ไฟล์ต้องห้าม/ตัวเขียนเดียว/facade/สิทธิ์/ข้อความ · G ประตูสิทธิ์/ร้าน/หน่วย/สถานะ · M รับเงิน · F คืนยอด · J ปรับยอด
//        Y สรุปเงิน/ค่าตั้ง · L ตัวอ่าน/คิวเอกสาร · U audit/PDPA/event · X พายุ · Z ปิดท้าย
//   ข้อที่ของยังไม่มี ⇒ แดงพร้อมคำว่า "ยังไม่สร้าง (not built)" (notBuilt) · ข้อสอบ/ฟิกซ์เจอร์พัง ⇒ broken (PC-* · FATAL)
// 🔴 ร้านชั่วคราว slug `trips-a15b-*` ลบใน finally (สมุดลบด้วย GUC shark.ledger_purge) · ร้าน seed อ่านอย่างเดียว · ยอดยกมาของฟิกซ์เจอร์ = SQL ดิบ (ADJUSTMENT + หัวสมุดตรง)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a1.5a2.mts
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { changedOnlyByMainMerge, fromMainMerge } from "./trips-main-merge.mjs";
import { AGENCY_BALANCE_DRIFT_SQL } from "./trips-agency-invariants.mjs";
import { scopeInfo } from "./trips-scope-info.mjs"; // ledger/TRIPS-PROCESS-LEAN.md §2: ข้อขอบเขต (diff/งบ/ตัวช่วยเลน) เป็นข้อมูล ไม่ใช่ด่าน

const LABEL = "qc-trips-a1.5a2";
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
const rid = (p: string) => `a15bqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-a15b-";
const EMAIL_PREFIX = "trips-a15b-";
const IDN_MARK = "a15bqc";
const CTL_PREFIX = "_qc_a15b_ctl_";
const HOUR = 3_600_000, DAY = 86_400_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const key = (p = "k") => `qcA15b${p}${hex(6)}`;
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const isDeadlock = (r: Rec) => /40P01|deadlock|P2034/i.test(`${String(r.e ?? "")} ${String(r.pg ?? "")} ${String(r.message ?? "")}`);


// ═══════════════ สเปก (ใบ §5.4 §5.6 §5.8) ═══════════════
const TM = "src/lib/modules/trips/", AM = "src/lib/modules/agency/";
const WRITER = TM + "agent-ledger.ts", MONEY = AM + "agent-money.ts", MONEY_CORE = AM + "agent-money-core.ts";
const SERVICES = ["agentMoneySummary", "listAgentLedger", "recordAgentReceipt", "requestAgentRefundApproval", "requestAgentAdjustApproval", "refundToAgent", "adjustAgentLedger", "pendingAgencyMoneyDocs"] as const;
const PERMS = ["agency.ledger.view", "agency.money.receive", "agency.money.refund", "agency.money.adjust"];
/** ตาราง §5.4 คอลัมน์สิทธิ์ — ผู้ใช้ทดสอบ → บริการที่ต้องผ่านประตูสิทธิ์ */
const ALLOWED_BY_USER: Record<string, readonly string[]> = {
  vw: ["agentMoneySummary", "listAgentLedger"], rc: ["recordAgentReceipt", "pendingAgencyMoneyDocs"],
  rf: ["requestAgentRefundApproval", "refundToAgent"], ad: ["requestAgentAdjustApproval", "adjustAgentLedger"],
};
/** §5.8 ข้อความของเหตุใหม่ (ตรงใบทุกตัวอักษร) */
const MSG58: Record<string, string> = {
  OVER_BALANCE: "คืนได้ไม่เกินยอดเงินคงเหลือของเอเจนซี่", APPROVAL_POLICY_REQUIRED: "ร้านต้องตั้งผู้อนุมัติสำหรับเรื่องนี้ก่อน", APPROVAL_SELF: "ผู้บันทึกอนุมัติรายการของตัวเองไม่ได้",
  APPROVAL_USED: "คำอนุมัตินี้ถูกใช้แล้ว", REFERENCE_FORMAT: "ใส่เฉพาะเลขอ้างอิงการโอน (ห้ามใส่ชื่อคน)", UNIT_NOT_IN_ACCOUNT: "หน่วยนี้ไม่อยู่ในสิทธิ์ขายของเอเจนซี่",
};
const FORBIDDEN_A2 = [
  ...["booking", "cancel-departure", "cancel-departure-core", "money", "money-core", "state", "capacity", "capacity-core", "capacity-service", "quota", "pricing", "pricing-core", "refund", "late-payment", "snapshot",
    "booking-core", "booking-screens", "manifest", "report-core", "notify", "agency-booking", "agency-cancel", "jobs", "departures", "departures-core", "products"].map((f) => `${TM}${f}.ts`),
  ...["accounts", "accounts-core", "allotment", "allotment-core", "requests", "entry", "agent-side", "agent-sell", "identity-core", "tokens", "rates", "rates-core"].map((f) => `${AM}${f}.ts`),
  "src/lib/platform", "src/lib/core/settings", "src/lib/core/db.ts", "src/lib/core/scope.ts", "src/lib/core/outbox.ts", "src/lib/core/sellable.ts", "src/lib/staff/levels.ts",
  "src/lib/modules/approval", "src/lib/modules/account", "src/lib/modules/pos", "src/lib/payment", "src/lib/outbox-consumers.ts", "src/lib/automation/labels.ts", "src/lib/webhooks/labels.ts",
  "src/app", "src/components", "src/messages", "prisma", "scripts/trips-fixture.mts", "scripts/seed-trips-qc.mts", "scripts/trips-agency-invariants.mts",
];
/** พายุ X-1: ปรับ 5 ใบ */
const STORM_ADJ = [1_000, -1_000, 2_000, -2_000, 3_000];
const stormExpected = () => -5_000_000 - 10 * 10_000 + 5 * 50_000 + STORM_ADJ.reduce((a, b) => a + b, 0);
const oEntityId = (kind: string, tenantId: string, agentAccountId: string, unitId: string | null, amountSatang: number, reasonCode: string, idempotencyKey: string) =>
  `agl1_${sha256(JSON.stringify(["agency.ledger.v1", kind, tenantId, agentAccountId, unitId ?? "", amountSatang, reasonCode, idempotencyKey]))}`;
/** ตัวจับ PDPA (MINOR 10 · หนี้ §12/§13): ชื่อคน · อีเมล · ไทย · มือถือ · 66… · เบอร์บ้าน 0[2-7]+7 หลัก (หลังตัดตัวคั่น) */
const PII_RE = [/[A-Za-z]{2,}\s+[A-Za-z]{2,}/, /@/, /[\u0E00-\u0E7F]/];
const PHONE_RE = [/^0[689]\d{8}$/, /^\+?66\d{8,9}$/, /^0[2-7]\d{7}$/];
const piiHit = (s: unknown) => typeof s === "string" && (PII_RE.some((r) => r.test(s)) || PHONE_RE.some((r) => r.test(s.replace(/[-._/ ]/g, ""))));
const auditBad = (after: Rec) => Object.keys(after).some((k) => /^(reason|reference|email|phone|name|legalName|contact|note)$/.test(k)) || Object.values(after).some((v) => piiHit(v));
const THROWN: string[] = [];
const execOk = (args: string[]) => { try { execFileSync("git", ["-C", ROOT, ...args], { stdio: "ignore" }); return true; } catch { return false; } };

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


let exitCode = 1;
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers(); await dropControlTables();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  // ── โมดูล ──
  await presetAppPrisma();
  const TRI = await tryImport("@/lib/modules/trips");
  const AGI = await tryImport("@/lib/modules/agency");
  const DBI = await tryImport("@/lib/core/db");
  const SETI = await tryImport("@/lib/core/settings");
  const PERMI = await tryImport("@/lib/core/permissions");
  const LVLI = await tryImport("@/lib/staff/levels");
  const tf = (n: string): AnyFn | null => (typeof TRI.mod?.[n] === "function" ? (TRI.mod[n] as AnyFn) : null);
  const af = (n: string): AnyFn | null => (typeof AGI.mod?.[n] === "function" ? (AGI.mod[n] as AnyFn) : null);
  const T = (n: string): AnyFn => { const f = tf(n); if (!f) throw new AssertFail(`${NB}: facade trips ไม่มี ${n}${TRI.err ? ` (${TRI.err.slice(0, 80)})` : ""}`); return f; };
  const AG = (n: string): AnyFn => { const f = af(n); if (!f) throw new AssertFail(`${NB}: facade agency ไม่มี ${n}${AGI.err ? ` (${AGI.err.slice(0, 80)})` : ""}`); return f; };
  const S = (n: string): AnyFn => { const f = SETI.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`settings ไม่มี ${n}`); return f as AnyFn; };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return Array.isArray(r) ? { ok: true, value: r } : asRec(r) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e), pg: pgCode(e) }; } };
  const inTx = async (tenantId: string, unitId: string, body: (tx: unknown) => Promise<unknown>): Promise<Rec> => {
    const td = DBI.mod?.tenantDb; if (typeof td !== "function") throw new AssertFail(`โหลด tenantDb ไม่ได้ (${DBI.err.slice(0, 80)})`);
    const db = R((td as AnyFn)({ tenantId, unitId }));
    const tr = db.$transaction as ((f: (tx: unknown) => Promise<unknown>, o?: Rec) => Promise<unknown>) | undefined;
    if (typeof tr !== "function") throw new AssertFail("tenantDb ไม่มี $transaction");
    try { const r = await tr.call(db, body, { timeout: 90_000, maxWait: 90_000 }); const rr = asRec(r); return rr && "ok" in rr ? rr : { ok: true, value: r }; }
    catch (e) { const x = e as { code?: unknown; details?: unknown; name?: unknown }; return /Abort$/.test(String(x.name ?? "")) || (typeof x.code === "string" && /^[A-Z_]+$/.test(x.code) && !/^P\d/.test(x.code)) ? { ok: false, code: x.code, details: x.details, thrown: true } : { ok: "THROW", e: errMsg(e), pg: String(x.code ?? "") }; }
  };
  const V = (r: Rec, what: string): Rec => { ok(r.ok === true, `${what}: ${fmt(r)}`); return R(r.value ?? r); };
  const reasonOf = (r: Rec) => r.reason ?? R(r.details).reason;
  /** AgencyFail (H5): code ∈ AGENCY_ERROR_CODES · เหตุที่ไม่ใช่รหัสอยู่ที่ reason */
  const codeR = (r: Rec, code: string | string[], what: string, reason?: string | string[]) => {
    const cs = Array.isArray(code) ? code : [code];
    ok(r.ok === false && cs.includes(String(r.code)), `${what}: ต้อง ${cs.join("|")} ได้ ${fmt(r)}`);
    if (reason) { const rs = Array.isArray(reason) ? reason : [reason]; ok(rs.includes(String(reasonOf(r))), `${what}: reason ต้อง ${rs.join("|")} ได้ ${fmt(reasonOf(r))}`); }
  };
  const agCodes = (): string[] => { const c = AGI.mod?.AGENCY_ERROR_CODES; return Array.isArray(c) ? c.map(String) : []; };
  /** ทุกผลล้มของบริการ agency ต้องเป็น AgencyFail (ไม่ throw · code อยู่ในรายการ · มี message) */
  const isAgencyFail = (r: Rec) => r.ok === false && agCodes().includes(String(r.code)) && typeof r.message === "string";

  // ═══════════════ PC ตัวควบคุม ═══════════════
  section("PC", "ตัวควบคุม (เขียวก่อนมีงาน)");
  const CTL = `${CTL_PREFIX}${STAMP}`;
  let ctlErr = "";
  try { await pool.query(`CREATE TABLE "${CTL}" (id text PRIMARY KEY, n int NOT NULL DEFAULT 0)`); } catch (e) { ctlErr = errMsg(e); }
  await st("PC-1", "[db] ฐานต่อได้ · ตาราง AgentLedgerEntry (มีคอลัมน์ a1 tender) AgentBalance AgentAccount ApprovalRequest ApprovalDecision AuditLog OutboxEvent SettingValue มี · ตารางควบคุมสร้างได้ · facade agency โหลดได้", async () => {
    for (const t of ["AgentLedgerEntry", "AgentBalance", "AgentAccount", "ApprovalRequest", "ApprovalDecision", "ApprovalPolicy", "AuditLog", "OutboxEvent", "SettingValue", "Membership"]) ok((await cols(t)).length > 0, `ไม่มีตาราง ${t}`);
    ok(await hasCol("AgentLedgerEntry", "tender"), "ไม่มีคอลัมน์ a1 (migration a15)"); ok(!ctlErr, ctlErr); ok(AGI.mod && agCodes().length > 0, `facade agency: ${AGI.err}`);
  });
  await st("PC-2", "[pure] เลขคิดมือของข้อสอบ (§4.4 ข + ภาพ 04ค): เติม 1,000,000 ⇒ −1,000,000 · ปรับ +718,150 ⇒ −281,850 · คืนได้สูงสุด 281,850 · 281,851 เกิน · PTD b 8,630,000 L 15,000,000 ⇒ เหลือ 6,370,000 · พายุ: −5,000,000 −10×10,000 +5×50,000 +Σปรับ(±) ⇒ ตามสูตร", () => {
    eq([-1_000_000 + 718_150, -(-281_850), 281_851 > 281_850, 15_000_000 - 8_630_000], [-281_850, 281_850, true, 6_370_000], "ข · 04ค");
    eq(stormExpected(), -5_000_000 - 100_000 + 250_000 + (1_000 - 1_000 + 2_000 - 2_000 + 3_000), "พายุ");
  });
  await st("PC-3", "[db] ล็อกสลับลำดับบนตารางควบคุม ⇒ 40P01 (ตัวตรวจ deadlock ของพายุมองเห็นได้จริง)", async () => {
    ok(!ctlErr, ctlErr); await pool.query(`INSERT INTO "${CTL}" (id) VALUES ('a'), ('b')`);
    const a = await pool.connect(), b = await pool.connect(); const codes: string[] = [];
    try {
      await a.query("BEGIN"); await b.query("BEGIN");
      await a.query(`SELECT 1 FROM "${CTL}" WHERE id = 'a' FOR UPDATE`); await b.query(`SELECT 1 FROM "${CTL}" WHERE id = 'b' FOR UPDATE`);
      const pa = a.query(`SELECT 1 FROM "${CTL}" WHERE id = 'b' FOR UPDATE`).then(() => "ok", (e) => pgCode(e)); await sleep(150);
      const pb = b.query(`SELECT 1 FROM "${CTL}" WHERE id = 'a' FOR UPDATE`).then(() => "ok", (e) => pgCode(e));
      codes.push(...(await withTimer(Promise.all([pa, pb]), 20_000, "PC-3")));
    } finally { await a.query("ROLLBACK").catch(() => undefined); await b.query("ROLLBACK").catch(() => undefined); a.release(); b.release(); }
    ok(codes.includes("40P01") && isDeadlock({ pg: "40P01" }), `ไม่เห็น 40P01: ${codes.join(",")}`);
  });
  await st("PC-4", "[pure] ตัวจับ PDPA ของข้อสอบ: จับชื่อคน/อีเมล/ไทย/เบอร์มือถือ/66xxxxxxxxx/เบอร์บ้าน · ไม่จับเลขอ้างอิงธนาคาร · ตัวจับ audit จับคีย์ reason/reference", () => {
    eq(["John Smith", "a@b.co", "สมชาย", "0812345678", "66812345678", "021234567", "TRX-2026-1104-8821", "202612071234567890"].map(piiHit), [true, true, true, true, true, true, false, false], "piiHit");
    eq([auditBad({ entryId: "e", reason: "x" }), auditBad({ entryId: "e", amountSatang: 1 }), auditBad({ note: "John Smith" })], [true, false, true], "auditBad");
  });

  // ── ฟิกซ์เจอร์ ──
  const tA = rid("ta"), tB = rid("tb"), tC = rid("tc");
  const uA = rid("ua"), uA2 = rid("ua2"), uA3 = rid("ua3"), uB = rid("ub"), uC1 = rid("uc1"), uC2 = rid("uc2"), uC3 = rid("uc3");
  const UNIT_TENANT: Record<string, string> = { [uA]: tA, [uA2]: tA, [uA3]: tA, [uB]: tB, [uC1]: tC, [uC2]: tC, [uC3]: tC };
  const USR: Record<string, string> = {}; const ACC: Record<string, string> = {};
  let setupErr = "";
  const actorOf = (role: string, userId: string) => ({ role, unitAccess: ["*"], permissions: {}, userId });
  const ALL4 = { "agency.ledger.view": true, "agency.money.receive": true, "agency.money.refund": true, "agency.money.adjust": true };
  const mkUser = async (tenant: string, k: string, role: string, perms: Rec = {}, units: string[] = ["*"]) => {
    const u = rid(`u${k}`);
    await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${k}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${k}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(units), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    USR[k] = u; return u;
  };
  const mkAcc = async (k: string, tenant: string, o: { status?: string; unitIds?: string[]; payeeType?: string } = {}) => {
    const status = o.status ?? "ACTIVE"; let identityId: string | null = null;
    if (!["CLOSED", "INVITED"].includes(status)) { identityId = rid(`i${k}`); const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ"; await insertRow("AgentIdentity", { id: identityId, displayName: `${IDN_MARK} ${k} ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE", updatedAt: new Date() }); }
    const id = rid(`acc${k}`);
    await insertRow("AgentAccount", { id, tenantId: tenant, identityId, kind: "AGENT", code: `Q${k}${hex(2)}`.toUpperCase().slice(0, 20), status, tierId: null, partyId: rid("party"), unitIds: o.unitIds ?? [uA, uA2], legalName: `${IDN_MARK} บจก. ${k}`, payeeType: o.payeeType ?? "TH_JURISTIC", country: "TH", vatRegistered: false,
      ...(status === "ACTIVE" ? { approvedAt: new Date() } : {}), ...(status === "SUSPENDED" ? { suspendedAt: new Date() } : {}), ...(status === "CLOSED" ? { statusReason: "CLOSED_BY_SHOP" } : {}), updatedAt: new Date() });
    if (["ACTIVE", "SUSPENDED", "CLOSED"].includes(status)) await insertRow("AgentBalance", { agentAccountId: id, tenantId: tenant, updatedAt: new Date() });
    ACC[k] = id; return id;
  };
  /** ยอดตั้งต้นทางฟิกซ์เจอร์ (SQL ดิบ: ADJUSTMENT + หัวสมุดตรง · ไม่ผ่านบริการ) */
  const seedBalance = async (acc: string, tenant: string, amount: number) => {
    await insertRow("AgentLedgerEntry", { tenantId: tenant, agentAccountId: acc, unitId: null, seq: 1, kind: "ADJUSTMENT", amountSatang: amount, approvalId: "apfx", reasonCode: "OTHER", reason: "ยอดยกมา (ฟิกซ์เจอร์)", idempotencyKey: `fx:${hex()}`, actorId: "qc" });
    await q(`UPDATE "AgentBalance" SET "balanceSatang" = $2, "lastSeq" = 1 WHERE "agentAccountId" = $1`, [acc, amount]);
  };
  const setV = async (changes: Rec[], tenant = tA) => { const r = R(await S("setSettings")(actorOf("OWNER", tenant === tA ? USR.oa : USR.ob), { tenantId: tenant }, changes, { ackLegalWarn: true })); ok(r.ok === true, `setSettings: ${fmt(r)}`); };
  const agentSet = (acc: string, k: string, value: unknown): Rec => ({ key: k, scope: "AGENT", scopeId: acc, value });
  try {
    await loadTenantTables();
    for (const [t, k] of [[tA, "a"], [tB, "b"], [tC, "c"]] as const) { await insertRow("Tenant", { id: t, name: `ทดสอบ A1.5a2 ${k}`, slug: `${SLUG}${STAMP}-${k}`, updatedAt: new Date() }); tenantIds.push(t); }
    for (const u of [uA, uA2, uA3, uB, uC1, uC2, uC3]) await insertRow("BusinessUnit", { id: u, tenantId: UNIT_TENANT[u], type: "TRIPS", status: "ACTIVE", name: `หน่วย ${u.slice(-5)}`, slug: `${SLUG}${u.slice(-8)}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    await mkUser(tA, "oa", "OWNER"); await mkUser(tB, "ob", "OWNER");
    await mkUser(tA, "vw", "STAFF", { "agency.ledger.view": true }); await mkUser(tA, "rc", "STAFF", { "agency.money.receive": true }); await mkUser(tA, "rf", "STAFF", { "agency.money.refund": true });
    await mkUser(tA, "ad", "STAFF", { "agency.money.adjust": true }); await mkUser(tA, "none", "STAFF", {}); await mkUser(tA, "s1", "STAFF", ALL4); await mkUser(tA, "s2", "STAFF", ALL4);
    await mkUser(tA, "ru", "STAFF", ALL4, [uA]); await mkUser(tA, "set", "STAFF", { "agency.settings.money": true }); await mkUser(tA, "s3", "STAFF", ALL4); await mkUser(tC, "oc", "OWNER");
    for (const u of [uA, uA2, uA3, uB, uC1, uC2, uC3]) for (const dom of ["trips", "agency"]) {
      const r = R(await S("applyTemplate")(actorOf("OWNER", UNIT_TENANT[u] === tA ? USR.oa : UNIT_TENANT[u] === tB ? USR.ob : USR.oc), { tenantId: UNIT_TENANT[u] }, { unitId: u, domain: dom, templateKey: "DIVE_SHOP", overwrite: "KEEP_CUSTOM" }));
      ok(r.ok === true, `applyTemplate ${dom}: ${fmt(r)}`);
    }
    for (const k of ["PTD", "WAL", "PN", "TRAP", "RCV", "IDM", "IDM2", "RF", "RACE", "LAST", "ADJ", "STORM", "AUD", "DOCS", "PERM", "U3", "NONE1", "W1", "W4", ...Array.from({ length: 10 }, (_, i) => `NT${i}`)]) await mkAcc(k, tA);
    await mkAcc("ONLYA", tA, { unitIds: [uA] });
    await mkAcc("ONLY3", tA, { unitIds: [uA3] }); await mkAcc("PERSON", tA, { payeeType: "TH_PERSON" });
    for (const [k, s0] of [["INV", "INVITED"], ["PEN", "PENDING"], ["SUS", "SUSPENDED"], ["CLO", "CLOSED"]] as const) await mkAcc(k, tA, { status: s0 });
    await mkAcc("BB", tB, { unitIds: [uB] });
    for (const et of ["agency.ledger.refund", "agency.ledger.adjust"]) await insertRow("ApprovalPolicy", { id: rid("pol"), tenantId: tA, name: `qc ${et}`, entityType: et, active: true, conditionJson: "{}", updatedAt: new Date() });
    await seedBalance(ACC.PTD, tA, 8_630_000); await seedBalance(ACC.PN, tA, -718_150);
    await setV([agentSet(ACC.PTD, "agency.money.paymentMethod", "CREDIT"), agentSet(ACC.PTD, "agency.money.creditLimit", 15_000_000), agentSet(ACC.PTD, "agency.money.overLimitAction", "WARN_ONLY"), agentSet(ACC.PTD, "agency.money.creditTermDays", "15"),
      agentSet(ACC.TRAP, "agency.money.paymentMethod", "CREDIT"), agentSet(ACC.WAL, "agency.money.paymentMethod", "WALLET"), agentSet(ACC.RF, "agency.money.paymentMethod", "WALLET"), agentSet(ACC.RACE, "agency.money.paymentMethod", "WALLET")]);
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  await st("PC-5", "[db] ฟิกซ์เจอร์: ร้าน A (หน่วย 3 · พนักงานแยกสิทธิ์ + จำกัดหน่วย · นโยบายอนุมัติ) · ร้าน B (ไม่มีนโยบาย) · บัญชีทุกสถานะ · ยอดยกมา · ค่าตั้งเงิน A11/A13/A14 ชั้น AGENT", () => ok(!setupErr && ACC.PTD && ACC.BB, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`));
  await st("PC-6", "[db] ตัวตรวจค่าคงที่ (L1–L3 L11ก) ของข้อสอบเขียวบนฟิกซ์เจอร์ · หัวสมุดปลอม +1 ⇒ จับได้ · แก้คืน ⇒ ว่าง", async () => {
    eq(await ledgerViol([tA, tB]), [], "ฟิกซ์เจอร์");
    await q(`UPDATE "AgentBalance" SET "balanceSatang" = "balanceSatang" + 1 WHERE "agentAccountId" = $1`, [ACC.PTD]);
    try { ok((await ledgerViol([tA])).some((x) => x.startsWith(`B2_BALANCE_NE_SUM ${ACC.PTD}`)), "ไม่จับ B2"); } finally { await q(`UPDATE "AgentBalance" SET "balanceSatang" = "balanceSatang" - 1 WHERE "agentAccountId" = $1`, [ACC.PTD]); }
    eq(await ledgerViol([tA]), [], "หลังแก้");
  });
  INV_TIDS = [tA, tB];

  const NOW = new Date("2027-03-01T03:00:00Z");
  const CX = (user = "s1", tenant = tA): Rec => ({ tenantId: tenant, actorUserId: USR[user] });
  const OPT = { now: NOW };
  const recv = new Date(NOW.getTime() - HOUR);
  /** บริการ agency §5.4 — (ctx, input, opts?) */
  const svc = async (n: string, input: Rec, user = "s1", tenant = tA) => { const r = await call(AG(n), CX(user, tenant), input, OPT); if (r.ok === "THROW" || /2351\d|2350\d|duplicate key|violates check/.test(fmt(r))) THROWN.push(`${n}: ${fmt(r).slice(0, 120)}`); return r; };
  const receipt = (acc: string, amount: number, k: string, o: Rec = {}): Rec => ({ agentAccountId: acc, kind: "WALLET_TOPUP", unitId: uA, amountSatang: amount, tender: "TRANSFER", receivedAt: recv, reference: "TRX-2026-1104-8821", idempotencyKey: k, ...o });
  const rowsOf = async (acc: string) => q<Rec>(`SELECT * FROM "AgentLedgerEntry" WHERE "agentAccountId" = $1 ORDER BY seq`, [acc]);
  const headOf = async (acc: string) => (await q<Rec>(`SELECT "tenantId", "balanceSatang"::text AS b, "lastSeq", version FROM "AgentBalance" WHERE "agentAccountId" = $1`, [acc]))[0] ?? null;
  const countRows = async (acc: string) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AgentLedgerEntry" WHERE "agentAccountId" = $1`, [acc]))[0]?.n ?? -1;
  const auditOf = async (acc: string) => q<Rec>(`SELECT id, action, "actorType"::text AS "actorType", "actorId", "tenantId", "unitId", "targetType", "targetId", after FROM "AuditLog" WHERE "tenantId" = $1 AND "targetId" = $2 ORDER BY "createdAt", id`, [tA, acc]);
  /** ผลล้มของบริการ + ฐานไม่เปลี่ยน (แถว · หัวสมุด · audit) */
  const noTouch = async (acc: string, f: () => Promise<Rec>, code: string | string[], reason: string | undefined, what: string) => {
    const n0 = await countRows(acc), h0 = await headOf(acc), a0 = (await auditOf(acc)).length; const r = await f(); codeR(r, code, what, reason);
    ok(isAgencyFail(r), `${what}: ไม่ใช่ AgencyFail ${fmt(r)}`);
    eq([await countRows(acc), await headOf(acc), (await auditOf(acc)).length], [n0, h0, a0], `${what}: ฐาน/audit ต้องไม่เปลี่ยน`);
    return r;
  };
  const decideAp = async (requestId: string, by: string, status: "APPROVED" | "REJECTED") => {
    const t = String((await q<{ t: string }>(`SELECT "tenantId" AS t FROM "ApprovalRequest" WHERE id = $1`, [requestId]))[0]?.t);
    await q(`UPDATE "ApprovalRequest" SET status = $2::"ApprovalStatus", "decidedAt" = now() WHERE id = $1`, [requestId, status]);
    await insertRow("ApprovalDecision", { id: rid("ad"), tenantId: t, requestId, stepOrder: 1, decidedById: by, decision: status });
  };
  /** ขออนุมัติคืนยอด (§5.4 · R-1: ส่ง idempotencyKey ของรายการที่จะบันทึก) → อนุมัติโดย approver */
  const refundAp = async (acc: string, amount: number, o: { unit?: string; k?: string; by?: string; user?: string } = {}) => {
    const k = o.k ?? key("rf"); const r = await svc("requestAgentRefundApproval", { agentAccountId: acc, unitId: o.unit ?? uA, amountSatang: amount, reasonCode: "OTHER", idempotencyKey: k }, o.user ?? "s1");
    const id = String(R(r.value ?? r).requestId ?? ""); ok(id, `ขออนุมัติคืน: ${fmt(r)}`); if (o.by !== "") await decideAp(id, USR[o.by ?? "s2"], "APPROVED"); return { id, k };
  };
  const refund = (acc: string, amount: number, ap: { id: string; k: string }, user = "s1", o: Rec = {}) =>
    svc("refundToAgent", { agentAccountId: acc, unitId: uA, amountSatang: amount, tender: "TRANSFER", paidAt: recv, reference: "TRX-2026-1104-0001", reasonCode: "OTHER", approvalId: ap.id, idempotencyKey: ap.k, ...o }, user);
  const adjustAp = async (acc: string, amount: number, o: { unit?: string | null; rc?: string; k?: string; by?: string; user?: string } = {}) => {
    const k = o.k ?? key("aj"); const r = await svc("requestAgentAdjustApproval", { agentAccountId: acc, unitId: o.unit === undefined ? null : o.unit, amountSatang: amount, reasonCode: o.rc ?? "GOODWILL", idempotencyKey: k }, o.user ?? "s1");
    const id = String(R(r.value ?? r).requestId ?? ""); ok(id, `ขออนุมัติปรับ: ${fmt(r)}`); if (o.by !== "") await decideAp(id, USR[o.by ?? "s2"], "APPROVED"); return { id, k };
  };
  const adjust = (acc: string, amount: number, ap: { id: string; k: string }, o: Rec = {}, user = "s1") =>
    svc("adjustAgentLedger", { agentAccountId: acc, unitId: null, amountSatang: amount, reasonCode: "GOODWILL", reason: "ปรับยอดตามใบแจ้ง", approvalId: ap.id, idempotencyKey: ap.k, ...o }, user);
  const consumedN = async (id: string) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AuditLog" WHERE action = 'agency.approval.consumed' AND "targetId" = $1`, [id]))[0]?.n ?? -1;
  const val = (r: Rec) => R(r.value ?? r);

  // ═══════════════ W มติ §13 — ตัวเขียนอ่านผู้ตัดสินจริงบน tx (ข้อแรกของ a2) ═══════════════
  section("W", "§13: ตัวเขียนไม่เชื่อ decidedById ในใบพิสูจน์");
  const writerSrc = () => { const s0 = stripComments(read(WRITER)); if (!s0) throw new AssertFail(`ไม่มี ${WRITER}`); return s0; };
  await st("W-1", "[db] คำขอที่ผู้บันทึก (s1) อนุมัติเอง + ใบพิสูจน์ปลอม decidedById = s2 ส่งตรงให้ postAgentLedgerInTx ⇒ FORBIDDEN APPROVAL_SELF ไม่มีแถว ไม่มี consumed · ตัวควบคุม: s2 บันทึกด้วยใบพิสูจน์เดียวกัน ⇒ ผ่าน", async () => {
    const f = T("postAgentLedgerInTx"); const k = `st:${key("w1")}`;
    const r0 = await call(T("requestAgentLedgerApproval"), { tenantId: tA, unitId: uA, channel: "COUNTER", actor: { kind: "STAFF", userId: USR.s1 }, now: NOW, locale: "th" }, { agentAccountId: ACC.AUD, kind: "REFUND_TO_AGENT", unitId: uA, amountSatang: 3_333, reasonCode: "OTHER", idempotencyKey: k });
    const id = String(R(r0.value).requestId ?? ""); ok(id, `ขอ: ${fmt(r0)}`); await decideAp(id, USR.s1, "APPROVED");
    const entry = { kind: "REFUND_TO_AGENT", amountSatang: 3_333, unitId: uA, tender: "TRANSFER", receivedAt: recv, approvalId: id, reasonCode: "OTHER", idempotencyKey: k,
      approval: { approvalId: id, entityId: oEntityId("REFUND_TO_AGENT", tA, ACC.AUD, uA, 3_333, "OTHER", k), decidedById: USR.s2 } };
    const ctx = (u: string) => ({ tenantId: tA, unitId: uA, channel: "COUNTER", actor: { kind: "STAFF", userId: USR[u] }, now: NOW, locale: "th" });
    const n0 = await countRows(ACC.AUD);
    const r = await inTx(tA, uA, (tx) => f(tx, ctx("s1"), { agentAccountId: ACC.AUD, entries: [entry] }) as Promise<unknown>);
    ok(r.ok === false && r.code === "FORBIDDEN" && R(r.details).reason === "APPROVAL_SELF", `ต้อง FORBIDDEN APPROVAL_SELF ได้ ${fmt(r)}`);
    eq([await countRows(ACC.AUD), await consumedN(id)], [n0, 0], "ไม่เขียน");
    const c = await inTx(tA, uA, (tx) => f(tx, ctx("s2"), { agentAccountId: ACC.AUD, entries: [entry] }) as Promise<unknown>); ok(c.ok === true, `ตัวควบคุม s2: ${fmt(c)}`);
  });
  await st("W-2", "[code] proofCheckTx อ่าน \"ApprovalDecision\" บน tx (คิวรีเดียว · ไม่ใช่ facade lastDecisionOf) และไม่เทียบ p.decidedById กับผู้บันทึกเป็นทางเดียว", () => {
    const s0 = writerSrc(); const i = s0.search(/function\s+proofCheckTx\s*\(/); ok(i >= 0, "ไม่มี proofCheckTx"); const b = s0.slice(i, s0.indexOf("\n}\n", i));
    ok(/"ApprovalDecision"/.test(b) && /\bt\.\$queryRaw/.test(b), `${NB}: proofCheckTx ยังไม่อ่าน ApprovalDecision บน tx`);
    ok(!/lastDecisionOf\s*\(/.test(b), "proofCheckTx เรียก facade lastDecisionOf");
  });

  // ═══════════════ S ไฟล์ต้องห้าม · ตัวเขียนเดียว · facade · สิทธิ์ ═══════════════
  section("S", "ไฟล์ต้องห้าม · ตัวเขียนเดียว · facade · สิทธิ์ §5.6 · ข้อความ §5.8 (ไม่มีงบบรรทัด)");
  const tip = git(["rev-parse", "--verify", "-q", "session/trips"]).trim();
  // ฐานของรอบ a2 = ปลายที่รับ a1 (มติ §13 · e3f0eea5a) — a1 อาจยังไม่รวมเข้า session/trips ⇒ ไฟล์ของ a1 ไม่นับเป็นของ a2 · ถ้า merge-base ใหม่กว่า (a1 รวมแล้ว) ใช้ merge-base
  const MB = git(["merge-base", "HEAD", "session/trips"]).trim(); const A1_OK = git(["rev-parse", "--verify", "-q", "e3f0eea5a"]).trim();
  const BASE = A1_OK && MB && execOk(["merge-base", "--is-ancestor", MB, A1_OK]) ? A1_OK : MB || tip;
  const same = (f: string) => !!tip && git(["diff", "--name-only", tip, "--", f]).trim() === "" && git(["ls-files", "--others", "--exclude-standard", "--", f]).trim() === "" && git(["ls-files", "--", f]).trim() !== "";
  const changedFiles = (paths: string[]) => [...new Set([...git(["diff", "--name-only", BASE, "--", ...paths]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard", "--", ...paths]).split("\n")].filter(Boolean))]
    .filter((f) => !same(f) && !fromMainMerge(ROOT, f) && !changedOnlyByMainMerge(ROOT, BASE, f));
  const src = (f: string) => stripComments(read(f));
  const srcFiles = (dir: string): string[] => { const d = join(ROOT, dir); return existsSync(d) ? readdirSync(d, { recursive: true }).map(String).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => `${dir}/${f}`) : []; };
  await st("S-1", `ℹ️ scope: [code] ไฟล์ต้องห้ามของ a2 ไม่เปลี่ยน (เทียบ merge-base ${BASE.slice(0, 9)}): ไฟล์ a3/a4 (booking · cancel-departure · money · agency-booking …) · agency อื่น (accounts · allotment · requests · agent-side …) · core/settings · approval · prisma (ไม่มี migration ใน a2) · จอ/ข้อความ · ฟิกซ์เจอร์`, () => scopeInfo("S-1", () => {
    ok(BASE, "ไม่มี session/trips"); const bad = changedFiles(FORBIDDEN_A2); ok(bad.length === 0, `แตะ: ${bad.slice(0, 6).join(", ")}`);
  }));
  const WRITE_SQL = /(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+"(AgentLedgerEntry|AgentBalance)"/;
  const ORM_LEDGER = /\bagentLedgerEntry\s*\.\s*(create|createMany|createManyAndReturn|update|updateMany|upsert|delete|deleteMany)\s*\(/;
  const ORM_BAL = /\bagentBalance\s*\.\s*(update|updateMany|upsert|delete|deleteMany)\s*\(/;
  await st("S-2", "[code] ตัวเขียนเดียว (§5.1): SQL เขียน AgentLedgerEntry/AgentBalance มีเฉพาะ trips/agent-ledger.ts · ORM เขียนสมุด/หัวสมุดไม่มี · agency/* ไม่เขียนสมุด/ApprovalRequest/ApprovalDecision เอง · ตัวควบคุม regex", () => {
    eq([WRITE_SQL.test(`INSERT INTO "AgentLedgerEntry" (`), ORM_LEDGER.test("tx.agentLedgerEntry.create({"), WRITE_SQL.test(`SELECT * FROM "AgentBalance"`)], [true, true, false], "ตัวควบคุม");
    ok(read(MONEY), `${NB}: ไม่มี ${MONEY}`);
    const bad: string[] = [];
    for (const f of srcFiles("src")) { const s0 = src(f); if (f !== WRITER && WRITE_SQL.test(s0)) bad.push(`${f}: SQL`); if (ORM_LEDGER.test(s0) || ORM_BAL.test(s0)) bad.push(`${f}: ORM`); }
    for (const f of srcFiles("src/lib/modules/agency")) if (/(INSERT\s+INTO|UPDATE)\s+"Approval(Request|Decision)"|\bapproval(Request|Decision)\s*\.\s*(create|update)/.test(src(f))) bad.push(`${f}: เขียนตาราง approval`);
    ok(bad.length === 0, bad.slice(0, 5).join(" · "));
  });
  await st("S-3", "[code] agency/agent-money.ts: ไม่ใช้ prisma ดิบ (F5) · import trips ผ่าน facade @/lib/modules/trips เท่านั้น · ไม่ import @/lib/modules/approval (มติ Q-2 ไม่มีเส้น agency→approval) · agent-money-core.ts import ได้เฉพาะ zod/ชนิด/ไฟล์ core ของ agency", () => {
    const m = read(MONEY); ok(m, `${NB}: ไม่มี ${MONEY}`); const ms = stripComments(m);
    ok(!/import\s*\{[^}]*\bprisma\b[^}]*\}\s*from\s*["']@\/lib\/core\/db["']/.test(ms) && !/\bprisma\s*\.\s*\$?\w/.test(ms), "prisma ดิบ");
    ok(!/from\s*["']@\/lib\/modules\/trips\/[^"']+["']/.test(ms), "import ไฟล์ภายใน trips"); ok(!/from\s*["']@\/lib\/modules\/approval/.test(ms), "import approval");
    const core = read(MONEY_CORE); ok(core, `${NB}: ไม่มี ${MONEY_CORE}`);
    const imps = [...core.matchAll(/^\s*import\s+(type\s+)?[^;]*?from\s*["']([^"']+)["']/gm)].filter((x) => !x[1]).map((x) => x[2]);
    eq(imps.filter((p) => !(p === "zod" || /^\.\/[\w-]*-core$/.test(p))), [], "import ของ core");
  });
  await st("S-4", "[code] facade agency ส่งออกบริการ §5.4 ครบ 8 ตัว · ไม่ export * · facade trips ส่งออก verifyAgentLedgerApproval/postAgentLedgerInTx (ที่บริการใช้)", () => {
    const miss = SERVICES.filter((n) => !af(n)); ok(miss.length === 0, `${NB}: agency ขาด ${miss.join(", ")}`);
    ok(!/export\s+\*\s+from/.test(src(AM + "index.ts")), "export *"); ok(tf("verifyAgentLedgerApproval") && tf("postAgentLedgerInTx"), "trips facade");
  });
  await st("S-5", "[code] สิทธิ์ §5.6: 4 คีย์ลงทะเบียน (ป้ายไทย · โมดูล agency) · agency.money.* อ่อนไหว (isSensitiveKey) · agency.ledger.view ไม่อ่อนไหว · ระดับสำเร็จรูป USE ของ agency ไม่แจก agency.money.*", () => {
    const P0 = PERMI.mod; const isKey = P0?.isPermissionKey as ((k: string) => boolean) | undefined, label = P0?.permissionLabel as ((k: string) => string) | undefined, mod = P0?.moduleOfPermissionKey as ((k: string) => string) | undefined;
    ok(isKey && label && mod, "โหลด permissions ไม่ได้");
    const miss = PERMS.filter((k) => !isKey!(k) || !/[฀-๿]/.test(String(label!(k) ?? "")) || mod!(k) !== "agency"); ok(miss.length === 0, `${NB}: สิทธิ์ยังไม่ลง ${miss.join(", ")}`);
    const sens = LVLI.mod?.isSensitiveKey as ((k: string) => boolean) | undefined; ok(sens, "isSensitiveKey");
    eq(PERMS.map((k) => sens!(k)), [false, true, true, true], "อ่อนไหว");
    const lvl = LVLI.mod?.permissionsForLevel as ((m: string, l: string, b?: Rec) => Rec) | undefined; ok(lvl, "permissionsForLevel");
    eq(Object.keys(lvl!("agency", "USE")).filter((k) => k.startsWith("agency.money.")), [], "ระดับ USE แจกคีย์เงิน");
  });
  await st("S-6", "[code] ข้อความ §5.8 ของเหตุใหม่ (ไม่มีค่าของผู้เรียก) — ตารางที่ส่งออกจาก facade agency มีข้อความตรงใบ: OVER_BALANCE · APPROVAL_POLICY_REQUIRED · APPROVAL_SELF · APPROVAL_USED · REFERENCE_FORMAT · UNIT_NOT_IN_ACCOUNT", () => {
    const tbl = R(AGI.mod?.AGENCY_FAIL_MESSAGES); // §14 ข้อ 8: ตาราง AGENCY_FAIL_MESSAGES ของ facade agency
    const miss = Object.entries(MSG58).filter(([k, v]) => tbl[k] !== v); eq(miss.map(([k]) => k), [], `${NB}: ข้อความ §5.8 ไม่พบใน facade agency`);
  });

  // ═══════════════ G ประตูสิทธิ์/ร้าน/หน่วย/สถานะ ═══════════════
  section("G", "ประตูของบริการ: สิทธิ์ต่อคีย์ (ฝั่งเซิร์ฟเวอร์ทุกทางเข้า) · ร้านอื่น = ไม่มี · จำกัดหน่วย (OQ113) · สถานะบัญชี (§1.3)");
  /** อินพุตที่ถูกต้องของแต่ละบริการ (บัญชี PERM) */
  const goodInput = (n: string): Rec => {
    switch (n) {
      case "agentMoneySummary": return { agentAccountId: ACC.PERM };
      case "listAgentLedger": return { agentAccountId: ACC.PERM, limit: 10 };
      case "recordAgentReceipt": return receipt(ACC.PERM, 100, key("g"));
      case "requestAgentRefundApproval": return { agentAccountId: ACC.PERM, unitId: uA, amountSatang: 100, reasonCode: "OTHER", idempotencyKey: key("g") };
      case "requestAgentAdjustApproval": return { agentAccountId: ACC.PERM, unitId: null, amountSatang: 100, reasonCode: "GOODWILL", idempotencyKey: key("g") };
      case "refundToAgent": return { agentAccountId: ACC.PERM, unitId: uA, amountSatang: 100, tender: "TRANSFER", paidAt: recv, reasonCode: "OTHER", approvalId: rid("ap"), idempotencyKey: key("g") };
      case "adjustAgentLedger": return { agentAccountId: ACC.PERM, unitId: null, amountSatang: 100, reasonCode: "GOODWILL", reason: "ปรับยอดทดสอบ", approvalId: rid("ap"), idempotencyKey: key("g") };
      default: return { unitId: uA };
    }
  };
  await st("G-1", "[service] ทุกบริการ §5.4: ผู้ใช้ไม่มีสิทธิ์ใดเลย ⇒ FORBIDDEN (AgencyFail ไม่ throw) · ผู้ใช้ไม่ใช่สมาชิกร้าน (ผู้ใช้ร้าน B) ⇒ FORBIDDEN · ฐานไม่เปลี่ยน", async () => {
    for (const n of SERVICES) { AG(n); await noTouch(ACC.PERM, () => svc(n, goodInput(n), "none"), "FORBIDDEN", undefined, `${n} ไม่มีสิทธิ์`); await noTouch(ACC.PERM, () => call(AG(n), { tenantId: tA, actorUserId: USR.ob }, goodInput(n), OPT), "FORBIDDEN", undefined, `${n} คนนอกร้าน`); }
  });
  await st("G-2", "[service] สิทธิ์ต่อคีย์ (ตาราง §5.4): view ⇒ ดูได้ (summary/list) แต่รับ/คืน/ปรับ/คิวเอกสาร ⇒ FORBIDDEN · receive ⇒ รับเงิน + คิวเอกสาร เท่านั้น · refund ⇒ ขอ/บันทึกคืนเท่านั้น · adjust ⇒ ขอ/บันทึกปรับเท่านั้น (ทางที่ไม่ได้สิทธิ์ ⇒ FORBIDDEN · ทางที่ได้สิทธิ์ ⇒ ไม่ใช่ FORBIDDEN)", async () => {
    const bad: string[] = [];
    for (const [u, allowed] of Object.entries(ALLOWED_BY_USER)) for (const n of SERVICES) {
      const r = await svc(n, goodInput(n), u); const forb = r.ok === false && r.code === "FORBIDDEN" && reasonOf(r) === undefined;
      if (allowed.includes(n) === forb) bad.push(`${u}/${n}: ${fmt(r).slice(0, 90)}`);
    }
    eq(bad, [], "ตารางสิทธิ์");
  });
  await st("G-3", "[service] ร้านอื่น = ไม่มี: id บัญชีของร้าน B ผ่าน ctx ร้าน A (ผู้ใช้มีทุกสิทธิ์) ⇒ NOT_FOUND ผลเท่ากับ id ประดิษฐ์ทุกไบต์ ทุกบริการที่รับ agentAccountId · สมุดร้าน B ไม่เปลี่ยน", async () => {
    const h0 = await headOf(ACC.BB), n0 = await countRows(ACC.BB);
    for (const n of SERVICES.filter((x) => x !== "pendingAgencyMoneyDocs")) {
      const k = key("g3"); const mk = (acc: string) => ({ ...goodInput(n), agentAccountId: acc, ...(goodInput(n).idempotencyKey ? { idempotencyKey: k } : {}) });
      const x = await svc(n, mk(ACC.BB), "oa"), y = await svc(n, mk(rid("ghost")), "oa"); codeR(x, "NOT_FOUND", `${n} ร้าน B`); eq(JSON.stringify(x), JSON.stringify(y), `${n}: เท่ากับไม่มี`);
    }
    eq([await headOf(ACC.BB), await countRows(ACC.BB)], [h0, n0], "ร้าน B");
  });
  await st("G-4", "[service] จำกัดหน่วย (OQ113 · ผู้ใช้ ru เห็นหน่วย A เท่านั้น · ทุกสิทธิ์): บัญชีที่ขายเฉพาะหน่วย A3 ⇒ NOT_FOUND เท่ากับไม่มี · บัญชีหน่วย A+A2: summary balanceSatang null + creditLeftSatang null · รับเงินเข้าหน่วย A2 ⇒ NOT_FOUND (หน่วยที่มองไม่เห็น) · หน่วย A ⇒ ได้", async () => {
    const x = await svc("agentMoneySummary", { agentAccountId: ACC.ONLY3 }, "ru"), y = await svc("agentMoneySummary", { agentAccountId: rid("ghost") }, "ru"); codeR(x, "NOT_FOUND", "บัญชีหน่วยที่มองไม่เห็น"); eq(JSON.stringify(x), JSON.stringify(y), "เท่ากับไม่มี");
    const s0 = V(await svc("agentMoneySummary", { agentAccountId: ACC.U3 }, "ru"), "summary ru"); eq([s0.balanceSatang, s0.creditLeftSatang], [null, null], "ยอดรวมซ่อน (OQ113)");
    const s1 = V(await svc("agentMoneySummary", { agentAccountId: ACC.U3 }, "s1"), "summary s1"); ok(typeof s1.balanceSatang === "number", `ผู้เห็นทุกหน่วยต้องเห็นยอด: ${fmt(s1)}`);
    await noTouch(ACC.U3, () => svc("recordAgentReceipt", receipt(ACC.U3, 500, key(), { unitId: uA2 }), "ru"), "NOT_FOUND", undefined, "รับเข้าหน่วยที่มองไม่เห็น");
    V(await svc("recordAgentReceipt", receipt(ACC.U3, 500, key()), "ru"), "รับเข้าหน่วย A");
  });
  await st("G-5", "[service] listAgentLedger ของผู้จำกัดหน่วย: เห็นเฉพาะแถว unitId ที่เห็น (แถว unitId null ⇒ เห็นเฉพาะผู้เห็นทุกหน่วย) · ผู้เห็นทุกหน่วยเห็นครบ", async () => {
    V(await svc("recordAgentReceipt", receipt(ACC.U3, 700, key(), { unitId: uA2 }), "s1"), "หน่วย A2");
    const all = (await rowsOf(ACC.U3)); ok(all.some((r) => r.unitId === uA) && all.some((r) => r.unitId === uA2), `ฟิกซ์เจอร์: ${fmt(all.map((r) => r.unitId))}`);
    const ru = asArr(V(await svc("listAgentLedger", { agentAccountId: ACC.U3, limit: 100 }, "ru"), "ru").rows); eq(ru.map((r) => r.unitId).sort(), all.filter((r) => r.unitId === uA).map((r) => r.unitId), "ru เห็น");
    const s1 = asArr(V(await svc("listAgentLedger", { agentAccountId: ACC.U3, limit: 100 }, "s1"), "s1").rows); eq(s1.length, all.length, "s1 เห็นครบ");
  });
  await st("G-6", "[service] สถานะบัญชี (§1.3): INVITED / PENDING ⇒ BAD_STATE ACCOUNT_NOT_ACTIVE (รับเงิน · ขอคืน · ขอปรับ) ไม่เขียน · SUSPENDED / CLOSED ⇒ รับเงินได้ (ยอดเข้า)", async () => {
    for (const k of ["INV", "PEN"]) {
      await noTouch(ACC[k], () => svc("recordAgentReceipt", receipt(ACC[k], 100, key())), "BAD_STATE", "ACCOUNT_NOT_ACTIVE", `${k} รับเงิน`);
      codeR(await svc("requestAgentRefundApproval", { ...goodInput("requestAgentRefundApproval"), agentAccountId: ACC[k] }), "BAD_STATE", `${k} ขอคืน`, "ACCOUNT_NOT_ACTIVE");
      codeR(await svc("requestAgentAdjustApproval", { ...goodInput("requestAgentAdjustApproval"), agentAccountId: ACC[k] }), "BAD_STATE", `${k} ขอปรับ`, "ACCOUNT_NOT_ACTIVE");
    }
    for (const k of ["SUS", "CLO"]) { const v = V(await svc("recordAgentReceipt", receipt(ACC[k], 1_000, key())), `${k} รับเงิน`); eq(v.balanceSatang, -1_000, `${k} ยอด`); }
  });

  await st("G-7", "[service] §15 W-2: ผู้จำกัดหน่วย (ru · บัญชีขายหน่วย A+A2 · ru เห็น A) ⇒ requestAgentRefundApproval และ refundToAgent FORBIDDEN ทุกหน่วย (รวมหน่วย A ของตัวเอง) ก่อนตรวจยอด — ยอดต่ำกว่าและสูงกว่ายอดคงเหลือได้ผลเหมือนกันทุกไบต์ · ขอปรับไม่มีหน่วย ⇒ FORBIDDEN · ตัวควบคุม: ru บนบัญชีที่ขายเฉพาะหน่วย A (เห็นทุกหน่วย) ⇒ ขอคืนได้ · s1 (เห็นทุกหน่วย) บนบัญชี A+A2 ⇒ ขอคืนได้", async () => {
    const reqR = (acc: string, unit: string, amt: number, k: string, u = "ru") => svc("requestAgentRefundApproval", { agentAccountId: acc, unitId: unit, amountSatang: amt, reasonCode: "OTHER", idempotencyKey: k }, u);
    const k = key("g7");
    for (const unit of [uA, uA2]) { const lo = await reqR(ACC.U3, unit, 1, k), hi = await reqR(ACC.U3, unit, 999_999_999, k); codeR(lo, "FORBIDDEN", `ขอคืนหน่วย ${unit === uA ? "A" : "A2"}`); eq(JSON.stringify(lo), JSON.stringify(hi), "ยอดต่ำ/สูงเหมือนกันทุกไบต์"); }
    const fake = rid("ap"); const rf = (amt: number) => svc("refundToAgent", { agentAccountId: ACC.U3, unitId: uA, amountSatang: amt, tender: "TRANSFER", paidAt: recv, reasonCode: "OTHER", approvalId: fake, idempotencyKey: k }, "ru");
    const lo = await rf(1), hi = await rf(999_999_999); codeR(lo, "FORBIDDEN", "บันทึกคืน"); eq(JSON.stringify(lo), JSON.stringify(hi), "บันทึกคืน ยอดต่ำ/สูงเหมือนกันทุกไบต์");
    codeR(await svc("requestAgentAdjustApproval", { agentAccountId: ACC.U3, unitId: null, amountSatang: 100, reasonCode: "GOODWILL", idempotencyKey: key() }, "ru"), "FORBIDDEN", "ปรับไม่มีหน่วย (§14 ข้อ 7)");
    ok(V(await reqR(ACC.ONLYA, uA, 100, key()), "ru บนบัญชีหน่วย A อย่างเดียว").requestId, "ไม่มี requestId");
    ok(V(await reqR(ACC.U3, uA, 100, key(), "s1"), "s1").requestId, "ไม่มี requestId");
  });

  // ═══════════════ M รับเงิน/เติมกระเป๋า ═══════════════
  section("M", "recordAgentReceipt (§5.4 · §1.1 · PDPA reference)");
  await st("M-1", "[service] เติมกระเป๋า 1,000,000 (บัญชี WALLET): ผล {entryId, seq 1… , balanceSatang −1,000,000 (หลังยอดเดิม), replayed false} · แถว WALLET_TOPUP −1,000,000 · tender/reference/receivedAt/unitId ตามส่ง · คีย์ในสมุด = st:<คีย์> · actorId = ผู้ใช้", async () => {
    const k = key("m1"); const v = V(await svc("recordAgentReceipt", receipt(ACC.WAL, 1_000_000, k)), "เติม");
    const rows = await rowsOf(ACC.WAL); const r0 = rows.at(-1) ?? {};
    eq([v.entryId, v.seq, v.balanceSatang, v.replayed, Array.isArray(v.warnings)], [r0.id, r0.seq, -1_000_000, false, true], "ผล (§14 ข้อ 3 warnings[])");
    eq([r0.kind, r0.amountSatang, r0.tender, r0.reference, new Date(String(r0.receivedAt)).getTime(), r0.unitId, r0.actorId, r0.idempotencyKey], ["WALLET_TOPUP", -1_000_000, "TRANSFER", "TRX-2026-1104-8821", recv.getTime(), uA, USR.s1, `st:${k}`], "แถว");
  });
  await st("M-2", "[service] รับชำระ PAYMENT 718,150 (บัญชี CREDIT PTD 8,630,000) ⇒ 7,911,850 · ยอดรับต้องเป็นบวก 1…2,147,483,647 (0 / −1 / 2,147,483,648 / ทศนิยม ⇒ VALIDATION) · WALLET_TOPUP บนบัญชีไม่ใช่ WALLET ⇒ ได้ + คำเตือน", async () => {
    eq(V(await svc("recordAgentReceipt", receipt(ACC.PTD, 718_150, key(), { kind: "PAYMENT" })), "รับชำระ").balanceSatang, 7_911_850, "ยอด");
    for (const a of [0, -1, 2_147_483_648, 1.5]) await noTouch(ACC.PTD, () => svc("recordAgentReceipt", receipt(ACC.PTD, a, key(), { kind: "PAYMENT" })), "VALIDATION", undefined, `ยอด ${a}`);
    const w = V(await svc("recordAgentReceipt", receipt(ACC.PTD, 100, key())), "เติมบน CREDIT"); ok(Array.isArray(w.warnings) && (w.warnings as unknown[]).length > 0 && !("warning" in w), `§14 ข้อ 3: warnings: string[] ไม่ว่าง (ไม่มี warning เดี่ยว): ${fmt(w)}`);
  });
  await st("M-3", "[service] receivedAt: อนาคต (> now) ⇒ VALIDATION · เก่ากว่า 400 วัน ⇒ VALIDATION · 399 วัน ⇒ ได้ · tender นอกรายการ ⇒ VALIDATION · ช่องเกิน (zod strict) ⇒ VALIDATION", async () => {
    await noTouch(ACC.RCV, () => svc("recordAgentReceipt", receipt(ACC.RCV, 100, key(), { receivedAt: new Date(NOW.getTime() + 60_000) })), "VALIDATION", undefined, "อนาคต");
    await noTouch(ACC.RCV, () => svc("recordAgentReceipt", receipt(ACC.RCV, 100, key(), { receivedAt: new Date(NOW.getTime() - 401 * DAY) })), "VALIDATION", undefined, "401 วัน");
    V(await svc("recordAgentReceipt", receipt(ACC.RCV, 100, key(), { receivedAt: new Date(NOW.getTime() - 399 * DAY) })), "399 วัน");
    await noTouch(ACC.RCV, () => svc("recordAgentReceipt", receipt(ACC.RCV, 100, key(), { tender: "CARD" })), "VALIDATION", undefined, "tender");
    await noTouch(ACC.RCV, () => svc("recordAgentReceipt", receipt(ACC.RCV, 100, key(), { extra: 1 })), "VALIDATION", undefined, "ช่องเกิน");
  });
  await st("M-4", "[service] หน่วยที่บัญชีไม่ได้ขาย (A3 · ผู้ใช้เห็น) ⇒ VALIDATION UNIT_NOT_IN_ACCOUNT · หน่วยของร้าน B ⇒ NOT_FOUND/VALIDATION ไม่เขียน", async () => {
    await noTouch(ACC.RCV, () => svc("recordAgentReceipt", receipt(ACC.RCV, 100, key(), { unitId: uA3 })), "VALIDATION", "UNIT_NOT_IN_ACCOUNT", "หน่วย A3");
    await noTouch(ACC.RCV, () => svc("recordAgentReceipt", receipt(ACC.RCV, 100, key(), { unitId: uB })), ["NOT_FOUND", "VALIDATION"], undefined, "หน่วยร้าน B");
  });
  await st("M-5", "[service] reference ⇒ VALIDATION REFERENCE_FORMAT ไม่เขียน: ชื่อคน · อีเมล · เบอร์มือถือทุกรูป (0812345678 · 081-234-5678 · 081/234/5678) · ตัวควบคุม: TRX-2026-1104-8821 · 202612071234567890 · ไม่ส่ง reference ⇒ ได้", async () => {
    for (const ref of ["John Smith", "a.b@mail.co", "0812345678", "081-234-5678", "081/234/5678"]) await noTouch(ACC.RCV, () => svc("recordAgentReceipt", receipt(ACC.RCV, 100, key(), { reference: ref })), "VALIDATION", "REFERENCE_FORMAT", `"${ref}"`);
    for (const ref of ["TRX-2026-1104-8821", "202612071234567890", undefined]) V(await svc("recordAgentReceipt", receipt(ACC.RCV, 100, key(), { reference: ref })), `"${String(ref)}"`);
  });
  await st("M-6", "[service] §14 ข้อ 5 ตัวจับ PDPA ของ reference: 66812345678 · 6681-234-5678 · เบอร์บ้าน 021234567 · 02-123-4567 · 053123456 · 13 หลัก 1234567890123 · 1-2345-67890-12-3 ⇒ VALIDATION REFERENCE_FORMAT · ตัวควบคุม: เลขอ้างอิงธนาคาร 18 · 14 · 12 หลัก · TRX-… ⇒ ได้", async () => {
    for (const ref of ["66812345678", "6681-234-5678", "021234567", "02-123-4567", "053123456", "1234567890123", "1-2345-67890-12-3"]) await noTouch(ACC.RCV, () => svc("recordAgentReceipt", receipt(ACC.RCV, 100, key(), { reference: ref })), "VALIDATION", "REFERENCE_FORMAT", `"${ref}"`);
    for (const ref of ["202612071234567890", "12345678901234", "123456789012", "TRX-2026-1104-8821"]) V(await svc("recordAgentReceipt", receipt(ACC.RCV, 100, key(), { reference: ref })), `"${ref}" ผ่าน`);
  });
  await st("M-7", "[service] กันซ้ำ (st: ทั้งร้าน): คีย์เดิมเนื้อเดิม ⇒ replayed true · entryId/seq เดิม · audit ไม่เพิ่ม · คีย์เดิมคนละยอด / คนละบัญชี (ร้านเดียวกัน) / คนละ tender ⇒ IDEMPOTENCY_CONFLICT ไม่เขียน", async () => {
    const k = key("m7"); const a = V(await svc("recordAgentReceipt", receipt(ACC.IDM, 5_000, k)), "แรก"); const au0 = (await auditOf(ACC.IDM)).length;
    const b = V(await svc("recordAgentReceipt", receipt(ACC.IDM, 5_000, k)), "ซ้ำ"); eq([b.entryId, b.seq, b.replayed], [a.entryId, a.seq, true], "replay"); eq((await auditOf(ACC.IDM)).length, au0, "audit ไม่เพิ่ม");
    await noTouch(ACC.IDM, () => svc("recordAgentReceipt", receipt(ACC.IDM, 5_001, k)), "IDEMPOTENCY_CONFLICT", undefined, "คนละยอด");
    await noTouch(ACC.IDM2, () => svc("recordAgentReceipt", receipt(ACC.IDM2, 5_000, k)), "IDEMPOTENCY_CONFLICT", undefined, "คนละบัญชี");
    await noTouch(ACC.IDM, () => svc("recordAgentReceipt", receipt(ACC.IDM, 5_000, k, { tender: "CASH" })), "IDEMPOTENCY_CONFLICT", undefined, "คนละ tender");
  });
  await st("M-8", "[service] คีย์เดียวพร้อมกัน ×8 (เนื้อเดียว) ⇒ แถวเดียว · ใหม่ 1 · replayed 7 · audit 1 · ไม่มี 40P01/throw", async () => {
    AG("recordAgentReceipt"); const k = key("m8"); const n0 = await countRows(ACC.IDM2), a0 = (await auditOf(ACC.IDM2)).length;
    const rs = await withTimer(Promise.all(Array.from({ length: 8 }, () => svc("recordAgentReceipt", receipt(ACC.IDM2, 777, k)))), 120_000, "M-8");
    ok(rs.every((r) => r.ok === true), `ผล: ${fmt(rs.filter((r) => r.ok !== true).slice(0, 2))}`);
    eq([rs.filter((r) => val(r).replayed === false).length, new Set(rs.map((r) => String(val(r).entryId))).size, await countRows(ACC.IDM2) - n0, (await auditOf(ACC.IDM2)).length - a0], [1, 1, 1, 1], "ใหม่/id/แถว/audit");
  });

  await st("M-9", "[service] ยอดรับสูงสุด 2,147,483,647 รับได้ · สองครั้ง ⇒ หัวสมุด −4,294,967,294 (เกิน int4) ตรงทุกหลักในผลและใน summary", async () => {
    const M = 2_147_483_647; V(await svc("recordAgentReceipt", receipt(ACC.IDM2, M, key())), "ครั้ง 1"); const b0 = Number((await headOf(ACC.IDM2))?.b);
    const v = V(await svc("recordAgentReceipt", receipt(ACC.IDM2, M, key())), "ครั้ง 2"); eq(v.balanceSatang, b0 - M, "ผล");
    eq(V(await svc("agentMoneySummary", { agentAccountId: ACC.IDM2 }), "summary").balanceSatang, b0 - M, "summary"); ok(b0 - M < -2 * M + 1, "เกิน int4");
  });

  // ═══════════════ F คืนยอดให้เอเจนซี่ ═══════════════
  section("F", "requestAgentRefundApproval + refundToAgent (§5.4 · §1.10 · OQ118 OQ122 · M-2)");
  await st("F-1", "[service] §4.4 ข เต็มเส้น: เติม 1,000,000 · ปรับ +718,150 (คำอนุมัติ) ⇒ −281,850 · ขอคืน 281,851 + อนุมัติ ⇒ VALIDATION OVER_BALANCE ไม่เขียน (คำอนุมัติไม่ถูกใช้) · ขอคืน 281,850 + อนุมัติ (s2) · บันทึก (s1) ⇒ REFUND_TO_AGENT +281,850 · ยอด 0 · consumed 1", async () => {
    V(await svc("recordAgentReceipt", receipt(ACC.RF, 1_000_000, key())), "เติม");
    const aj = await adjustAp(ACC.RF, 718_150); eq(V(await adjust(ACC.RF, 718_150, aj), "ปรับ").balanceSatang, -281_850, "หลังปรับ");
    const over = await refundAp(ACC.RF, 281_851); await noTouch(ACC.RF, () => refund(ACC.RF, 281_851, over), "VALIDATION", "OVER_BALANCE", "เกินยอด"); eq(await consumedN(over.id), 0, "ไม่ใช้คำอนุมัติ");
    const ap = await refundAp(ACC.RF, 281_850); const v = V(await refund(ACC.RF, 281_850, ap), "คืน"); eq(v.balanceSatang, 0, "ยอด");
    const r0 = (await rowsOf(ACC.RF)).at(-1) ?? {}; eq([r0.kind, r0.amountSatang, r0.approvalId, r0.reasonCode, r0.unitId, new Date(String(r0.receivedAt)).getTime()], ["REFUND_TO_AGENT", 281_850, ap.id, "OTHER", uA, recv.getTime()], "แถว (paidAt ⇒ receivedAt)");
    eq(await consumedN(ap.id), 1, "consumed");
  });
  await st("F-2", "[service] คำอนุมัติ: ร้าน B ไม่มีนโยบาย ⇒ requestAgentRefundApproval FORBIDDEN APPROVAL_POLICY_REQUIRED · PENDING ⇒ FORBIDDEN (ไม่เขียน) · ผู้อนุมัติ = ผู้บันทึก ⇒ FORBIDDEN APPROVAL_SELF · ยอด/คีย์ไม่ตรงคำอนุมัติ ⇒ FORBIDDEN APPROVAL_MISMATCH · ใช้ซ้ำคีย์เดิม ⇒ replayed (แถวเดียว)", async () => {
    V(await svc("recordAgentReceipt", receipt(ACC.RACE, 50_000, key())), "เติม");
    codeR(await svc("requestAgentRefundApproval", { agentAccountId: ACC.BB, unitId: uB, amountSatang: 100, reasonCode: "OTHER", idempotencyKey: key() }, "ob", tB), "FORBIDDEN", "ร้านไม่มีนโยบาย", "APPROVAL_POLICY_REQUIRED");
    const pend = await refundAp(ACC.RACE, 1_000, { by: "" }); await noTouch(ACC.RACE, () => refund(ACC.RACE, 1_000, pend), "FORBIDDEN", undefined, "PENDING");
    const self = await refundAp(ACC.RACE, 1_000, { by: "s1" }); await noTouch(ACC.RACE, () => refund(ACC.RACE, 1_000, self, "s1"), "FORBIDDEN", "APPROVAL_SELF", "ผู้อนุมัติเอง");
    const ap = await refundAp(ACC.RACE, 2_000); await noTouch(ACC.RACE, () => refund(ACC.RACE, 2_001, ap), "FORBIDDEN", "APPROVAL_MISMATCH", "ยอด");
    await noTouch(ACC.RACE, () => refund(ACC.RACE, 2_000, { id: ap.id, k: key() }), "FORBIDDEN", "APPROVAL_MISMATCH", "คีย์");
    const v1 = V(await refund(ACC.RACE, 2_000, ap), "คืน"), v2 = V(await refund(ACC.RACE, 2_000, ap), "ซ้ำ"); eq([v2.entryId, v2.replayed], [v1.entryId, true], "replay");
  });
  await st("F-3", "[service] แข่งยอดก้อนสุดท้าย (guard ใต้ล็อก): บัญชียอด −100,000 · คำอนุมัติคืน 100,000 สองใบ (คีย์ต่างกัน) · บันทึกพร้อมกัน ⇒ สำเร็จ 1 · อีกตัว VALIDATION OVER_BALANCE · ยอด 0 · แถวคืน 1 · consumed รวม 1 · ไม่มี 40P01", async () => {
    AG("refundToAgent"); const acc = ACC.LAST;
    V(await svc("recordAgentReceipt", receipt(acc, 100_000, key())), "ตั้งยอด"); eq((await headOf(acc))?.b, "-100000", "ยอดตั้งต้น");
    const a1 = await refundAp(acc, 100_000), a2 = await refundAp(acc, 100_000);
    const rs = await withTimer(Promise.all([refund(acc, 100_000, a1), refund(acc, 100_000, a2)]), 120_000, "F-3");
    ok(!rs.some(isDeadlock), "40P01"); eq(rs.filter((r) => r.ok === true).length, 1, `สำเร็จ ${fmt(rs)}`);
    const loser = rs.find((r) => r.ok !== true) ?? {}; codeR(loser, "VALIDATION", "ตัวแพ้", "OVER_BALANCE");
    eq([(await headOf(acc))?.b, (await rowsOf(acc)).filter((r) => r.kind === "REFUND_TO_AGENT").length, (await consumedN(a1.id)) + (await consumedN(a2.id))], ["0", 1, 1], "ยอด/แถว/consumed");
  });
  await st("F-4", "[service] บันทึกคืนด้วยผู้ใช้ที่มี refund แต่คำอนุมัติของบัญชีอื่น ⇒ APPROVAL_MISMATCH · คำอนุมัติร้าน B (id จริง) ⇒ NOT_FOUND เท่ากับ id ประดิษฐ์ · ยอดคืนต้องบวก (0/−1 ⇒ VALIDATION)", async () => {
    const ap = await refundAp(ACC.PTD, 1_000);
    await noTouch(ACC.RACE, () => refund(ACC.RACE, 1_000, ap), "FORBIDDEN", "APPROVAL_MISMATCH", "บัญชีอื่น");
    const foreign = await insertRow("ApprovalRequest", { id: rid("ap"), tenantId: tB, policyId: rid("pol"), entityType: "agency.ledger.refund", entityId: "x", unitId: uA, amountSatang: 1_000, status: "APPROVED", requestedById: USR.ob, decidedAt: new Date(), idempotencyKey: `qc-${hex(6)}` });
    const k = key(); const x = await refund(ACC.RACE, 1_000, { id: foreign, k }), y = await refund(ACC.RACE, 1_000, { id: rid("apghost"), k });
    codeR(x, "NOT_FOUND", "คำอนุมัติร้าน B"); eq(JSON.stringify(x), JSON.stringify(y), "เท่ากับไม่มี");
    for (const a of [0, -1]) await noTouch(ACC.RACE, () => refund(ACC.RACE, a, { id: rid("ap"), k: key() }), "VALIDATION", undefined, `ยอด ${a}`);
  });

  await st("F-5", "[service] ขออนุมัติคืน: ไม่มีหน่วย ⇒ VALIDATION · ยอด 0 / −1 ⇒ VALIDATION · reasonCode นอกรายการ ⇒ VALIDATION · ขาด idempotencyKey ⇒ VALIDATION · ไม่มี ApprovalRequest ใหม่", async () => {
    AG("requestAgentRefundApproval"); const n0 = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "ApprovalRequest" WHERE "tenantId" = $1`, [tA]))[0]?.n;
    const base = { agentAccountId: ACC.RACE, unitId: uA, amountSatang: 100, reasonCode: "OTHER", idempotencyKey: key() };
    for (const [w, o] of [["ไม่มีหน่วย", { unitId: null }], ["ยอด 0", { amountSatang: 0 }], ["ยอด −1", { amountSatang: -1 }], ["reasonCode", { reasonCode: "FOO" }], ["ไม่มีคีย์", { idempotencyKey: undefined }]] as const)
      codeR(await svc("requestAgentRefundApproval", { ...base, ...o }), "VALIDATION", w);
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "ApprovalRequest" WHERE "tenantId" = $1`, [tA]))[0]?.n, n0, "ไม่มีคำขอใหม่");
  });

  // ═══════════════ J ปรับยอด ═══════════════
  section("J", "requestAgentAdjustApproval + adjustAgentLedger (§5.4 · OQ120)");
  await st("J-1", "[service] ปรับ ± ด้วยคำอนุมัติ: −2,500 GOODWILL ไม่มีหน่วย ⇒ ยอด −2,500 · +1,000 BANK_FEE หน่วย A ⇒ −1,500 · แถว ADJUSTMENT reason/reasonCode/unitId ตามส่ง · consumed ใบละ 1", async () => {
    const a1 = await adjustAp(ACC.ADJ, -2_500); eq(V(await adjust(ACC.ADJ, -2_500, a1), "ปรับลบ").balanceSatang, -2_500, "ยอด");
    const a2 = await adjustAp(ACC.ADJ, 1_000, { unit: uA, rc: "BANK_FEE" }); eq(V(await adjust(ACC.ADJ, 1_000, a2, { unitId: uA, reasonCode: "BANK_FEE", reason: "ค่าธรรมเนียมโอน" }), "ปรับบวก").balanceSatang, -1_500, "ยอด");
    eq((await rowsOf(ACC.ADJ)).map((r) => [r.kind, r.amountSatang, r.unitId, r.reasonCode, r.reason]), [["ADJUSTMENT", -2_500, null, "GOODWILL", "ปรับยอดตามใบแจ้ง"], ["ADJUSTMENT", 1_000, uA, "BANK_FEE", "ค่าธรรมเนียมโอน"]], "แถว");
    eq([await consumedN(a1.id), await consumedN(a2.id)], [1, 1], "consumed");
  });
  await st("J-2", "[service] ปรับ: ยอด 0 ⇒ VALIDATION · reasonCode นอกรายการ ⇒ VALIDATION · reason < 5 / > 120 ตัว ⇒ VALIDATION · ไม่มีคำอนุมัติ (id ประดิษฐ์) ⇒ NOT_FOUND · ผู้อนุมัติเอง ⇒ APPROVAL_SELF · ร้าน B ไม่มีนโยบาย ⇒ APPROVAL_POLICY_REQUIRED", async () => {
    const ap = await adjustAp(ACC.ADJ, 300);
    await noTouch(ACC.ADJ, () => adjust(ACC.ADJ, 0, ap), "VALIDATION", undefined, "ยอด 0");
    await noTouch(ACC.ADJ, () => adjust(ACC.ADJ, 300, ap, { reasonCode: "FOO" }), "VALIDATION", undefined, "reasonCode");
    await noTouch(ACC.ADJ, () => adjust(ACC.ADJ, 300, ap, { reason: "สั้น" }), "VALIDATION", undefined, "reason 4");
    await noTouch(ACC.ADJ, () => adjust(ACC.ADJ, 300, ap, { reason: "ก".repeat(121) }), "VALIDATION", undefined, "reason 121");
    await noTouch(ACC.ADJ, () => adjust(ACC.ADJ, 300, { id: rid("apghost"), k: ap.k }), "NOT_FOUND", undefined, "ไม่มีคำอนุมัติ");
    const self = await adjustAp(ACC.ADJ, 400, { by: "s1" }); await noTouch(ACC.ADJ, () => adjust(ACC.ADJ, 400, self, {}, "s1"), "FORBIDDEN", "APPROVAL_SELF", "ผู้อนุมัติเอง");
    codeR(await svc("requestAgentAdjustApproval", { agentAccountId: ACC.BB, unitId: null, amountSatang: 100, reasonCode: "GOODWILL", idempotencyKey: key() }, "ob", tB), "FORBIDDEN", "ร้าน B", "APPROVAL_POLICY_REQUIRED");
  });

  await st("J-3", "[service] ปรับด้วยคำอนุมัติเดิม + คีย์เดิมซ้ำ ⇒ replayed (entryId เดิม · แถวเดียว · consumed 1 · audit ไม่เพิ่ม)", async () => {
    const ap = await adjustAp(ACC.ADJ, 700); const a = V(await adjust(ACC.ADJ, 700, ap), "แรก"); const au0 = (await auditOf(ACC.ADJ)).length;
    const b = V(await adjust(ACC.ADJ, 700, ap), "ซ้ำ"); eq([b.entryId, b.replayed], [a.entryId, true], "replay");
    eq([(await rowsOf(ACC.ADJ)).filter((r) => r.approvalId === ap.id).length, await consumedN(ap.id), (await auditOf(ACC.ADJ)).length], [1, 1, au0], "แถว/consumed/audit");
  });

  // ═══════════════ Y สรุปเงิน/ค่าตั้ง ═══════════════
  section("Y", "agentMoneySummary (§5.4 · ค่าตั้ง A11 A13 A14 A12 · คำเตือน)");
  await st("Y-1", "[service] PTD (CREDIT · วงเงิน 15,000,000 · WARN_ONLY · เทอม 15 · ยอดยกมา 8,630,000 − รับชำระ 718,150 + เติม 100 ⇒ 7,911,750): method/creditLimit/overLimitAction/termDays ตามค่าตั้ง · balance 7,911,750 · creditLeft 7,088,250 · overdue false · warnings ไม่มี CREDIT_LIMIT_ZERO · มีช่องครบตาม §5.4", async () => {
    const v = V(await svc("agentMoneySummary", { agentAccountId: ACC.PTD }), "summary");
    for (const k of ["method", "collector", "creditLimitSatang", "overLimitAction", "termDays", "balanceSatang", "creditLeftSatang", "overdue", "pendingDocs", "warnings", "source"]) ok(k in v, `ไม่มีช่อง ${k}`);
    eq([v.method, v.creditLimitSatang, v.overLimitAction, Number(v.termDays), v.balanceSatang, v.creditLeftSatang, v.overdue], ["CREDIT", 15_000_000, "WARN_ONLY", 15, 7_911_750, 7_088_250, false], "ค่า");
    ok(!asArr(v.warnings).length || !(v.warnings as unknown[]).includes("CREDIT_LIMIT_ZERO"), `คำเตือนผิด: ${fmt(v.warnings)}`);
  });
  await st("Y-2", "[service] กับดัก (§1.2 · §8.5 ข้อ 6): บัญชี CREDIT ที่ไม่มีวงเงินชั้น AGENT ⇒ creditLimitSatang 0 · warnings มี CREDIT_LIMIT_ZERO · PAY_NOW ยอดติดลบ (−718,150) ⇒ warnings มี PAY_NOW_CREDIT_BALANCE (MINOR 9) · บัญชีบุคคลธรรมดา ⇒ WHT_NOT_COMPUTED (OQ119)", async () => {
    const t0 = V(await svc("agentMoneySummary", { agentAccountId: ACC.TRAP }), "TRAP"); eq([t0.method, t0.creditLimitSatang], ["CREDIT", 0], "ค่า"); ok((t0.warnings as unknown[]).includes("CREDIT_LIMIT_ZERO"), `TRAP: ${fmt(t0.warnings)}`);
    const p0 = V(await svc("agentMoneySummary", { agentAccountId: ACC.PN }), "PN"); eq([p0.method, p0.balanceSatang], ["PAY_NOW", -718_150], "PN"); ok((p0.warnings as unknown[]).includes("PAY_NOW_CREDIT_BALANCE"), `PN: ${fmt(p0.warnings)}`);
    const w0 = V(await svc("agentMoneySummary", { agentAccountId: ACC.PERSON }), "PERSON"); ok((w0.warnings as unknown[]).includes("WHT_NOT_COMPUTED"), `PERSON: ${fmt(w0.warnings)}`);
  });
  await st("Y-3", "[service] WALLET: creditLeftSatang = −ยอด (ยอดเงินในกระเป๋า) · เปลี่ยนค่าตั้ง (วงเงิน · วิธีจ่าย) ผ่าน setSettings ⇒ summary ครั้งถัดไปเห็นค่าใหม่ทันที", async () => {
    const acc = ACC.RCV; await setV([agentSet(acc, "agency.money.paymentMethod", "WALLET")]); const b = Number((await headOf(acc))?.b);
    const w = V(await svc("agentMoneySummary", { agentAccountId: acc }), "WALLET"); eq([w.method, w.balanceSatang, w.creditLeftSatang], ["WALLET", b, -b], "WALLET");
    await setV([agentSet(acc, "agency.money.paymentMethod", "CREDIT"), agentSet(acc, "agency.money.creditLimit", 500_000)]);
    const c = V(await svc("agentMoneySummary", { agentAccountId: acc }), "CREDIT"); eq([c.method, c.creditLimitSatang, c.creditLeftSatang], ["CREDIT", 500_000, 500_000 - b], "CREDIT");
  });

  // ═══════════════ L ตัวอ่าน + คิวเอกสาร ═══════════════
  section("L", "listAgentLedger · pendingAgencyMoneyDocs (§5.4)");
  await st("L-1", "[service] listAgentLedger: seq มาก→น้อย · limit/beforeSeq/nextBeforeSeq · ช่องตาม §5.3 · limit 0 / 101 ⇒ VALIDATION · ไม่มี reason ในแถว", async () => {
    AG("listAgentLedger"); AG("recordAgentReceipt"); const all = await rowsOf(ACC.RCV); ok(all.length >= 4, `ฟิกซ์เจอร์ (รับเงินของกลุ่ม M) ${all.length}`);
    const p1 = V(await svc("listAgentLedger", { agentAccountId: ACC.RCV, limit: 2 }), "หน้า 1"); eq(asArr(p1.rows).map((r) => r.seq), [all.length, all.length - 1], "seq"); eq(p1.nextBeforeSeq, all.length - 1, "next");
    for (const k of ["id", "seq", "kind", "amountSatang", "unitId", "bookingId", "bookingCode", "commissionId", "tender", "reference", "receivedAt", "reasonCode", "createdAt", "statementId"]) ok(k in asArr(p1.rows)[0], `ไม่มีช่อง ${k}`);
    ok(asArr(p1.rows).every((r) => !("reason" in r) && "reasonCode" in r), "§14 ข้อ 9: ห้ามส่ง reason (ส่ง reasonCode)");
    for (const lim of [0, 101]) codeR(await svc("listAgentLedger", { agentAccountId: ACC.RCV, limit: lim }), "VALIDATION", `limit ${lim}`);
  });
  await st("L-2", "[service] pendingAgencyMoneyDocs (สิทธิ์ receive): แถวรับ/เติม/คืน ที่ accountDocId ว่างของร้าน (บัญชี DOCS: เติม 2 · รับชำระ 1) อยู่ในคิว · ADJUSTMENT ไม่อยู่ · ตั้ง accountDocId (ฟิกซ์เจอร์ · ตัวกันอนุญาตตั้งครั้งเดียว) ⇒ หลุดจากคิว · unitId กรองได้ · ไม่มีแถวร้าน B", async () => {
    const ids: string[] = [];
    for (const [k, u] of [["WALLET_TOPUP", uA], ["WALLET_TOPUP", uA2], ["PAYMENT", uA]] as const) ids.push(String(V(await svc("recordAgentReceipt", receipt(ACC.DOCS, 1_000, key(), { kind: k, unitId: u })), "รับ").entryId));
    const aj = await adjustAp(ACC.DOCS, 500); const adjId = String(V(await adjust(ACC.DOCS, 500, aj), "ปรับ").entryId);
    const idsOf = (r: Rec) => { ok(Array.isArray(val(r).rows), `§14 ข้อ 4: { rows } ${fmt(r).slice(0, 120)}`); return asArr(val(r).rows).map((x) => String(x.entryId)); };
    const q0 = idsOf(await svc("pendingAgencyMoneyDocs", {}, "rc")); ok(ids.every((i) => q0.includes(i)) && !q0.includes(adjId), `คิว: ${fmt(q0.slice(0, 6))}`);
    const qA2 = idsOf(await svc("pendingAgencyMoneyDocs", { unitId: uA2 }, "rc")); ok(qA2.includes(ids[1]) && !qA2.includes(ids[0]), `กรองหน่วย: ${fmt(qA2)}`);
    await q(`UPDATE "AgentLedgerEntry" SET "accountDocId" = 'doc-qc' WHERE id = $1`, [ids[0]]);
    ok(!idsOf(await svc("pendingAgencyMoneyDocs", {}, "rc")).includes(ids[0]), "ออกเอกสารแล้วยังอยู่ในคิว");
    const bRows = (await q<{ id: string }>(`SELECT id FROM "AgentLedgerEntry" WHERE "tenantId" = $1`, [tB])).map((r) => r.id); ok(!q0.some((i) => bRows.includes(i)), "แถวร้าน B หลุด");
  });

  // ═══════════════ U audit / PDPA / event ═══════════════
  section("U", "audit USER (§5.4) · PDPA · ไม่มี event ใหม่ (§5.7)");
  await st("U-1", "[db] audit ของบริการ: หนึ่งแถวต่อรายการใหม่ (เติม · ปรับ · คืน) · actorType USER · actorId = ผู้บันทึก · tenantId ร้าน A · targetType AgentAccount · targetId = บัญชี · after มีเฉพาะ {entryId, kind, amountSatang, seq, unitId, approvalId?} ตรงแถวสมุด · replay ไม่เพิ่มแถว", async () => {
    const k = key("u1"); const v = V(await svc("recordAgentReceipt", receipt(ACC.AUD, 9_000, k)), "เติม"); V(await svc("recordAgentReceipt", receipt(ACC.AUD, 9_000, k)), "ซ้ำ");
    const aj = await adjustAp(ACC.AUD, -1_000); const va = V(await adjust(ACC.AUD, -1_000, aj), "ปรับ");
    const rf = await refundAp(ACC.AUD, 2_000); const vr = V(await refund(ACC.AUD, 2_000, rf), "คืน");
    const au = (await auditOf(ACC.AUD)).filter((r) => r.targetType === "AgentAccount");
    const byEntry = (id: unknown) => au.filter((r) => R(r.after).entryId === id);
    for (const [e, kind, amt, ap] of [[v.entryId, "WALLET_TOPUP", -9_000, null], [va.entryId, "ADJUSTMENT", -1_000, aj.id], [vr.entryId, "REFUND_TO_AGENT", 2_000, rf.id]] as const) {
      const rows = byEntry(e); eq(rows.length, 1, `audit ของ ${kind}`); const r = rows[0]; const after = R(r.after);
      eq([r.actorType, r.actorId, r.tenantId, r.targetId], ["USER", USR.s1, tA, ACC.AUD], `${kind} หัว`);
      const row = (await rowsOf(ACC.AUD)).find((x) => x.id === e) ?? {};
      eq([after.kind, after.amountSatang, after.seq, after.unitId ?? null], [kind, amt, row.seq, row.unitId ?? null], `${kind} after`);
      if (ap) eq(after.approvalId, ap, `${kind} approvalId`);
      eq(Object.keys(after).filter((x) => !["entryId", "kind", "amountSatang", "seq", "unitId", "approvalId"].includes(x)), [], `${kind} คีย์เกิน`);
    }
  });
  await st("U-2", "[db] PDPA: ทุกแถว audit ของร้าน A ที่ targetType AgentAccount — ไม่มีคีย์ reason/reference/ชื่อ/อีเมล/เบอร์ และค่าไม่เข้าตัวจับ · ทุกแถวสมุดของร้าน A: reference ผ่านตัวจับ", async () => {
    const au = (await q<Rec>(`SELECT after FROM "AuditLog" WHERE "tenantId" = $1 AND "targetType" = 'AgentAccount'`, [tA])); ok(au.length > 0, `${NB}: ยังไม่มี audit ของบริการ`);
    eq(au.filter((r) => auditBad(R(r.after))).map((r) => fmt(r.after)).slice(0, 3), [], "audit");
    eq((await q<Rec>(`SELECT id, reference FROM "AgentLedgerEntry" WHERE "tenantId" = $1 AND reference IS NOT NULL`, [tA])).filter((r) => piiHit(r.reference)).map((r) => r.reference), [], "reference ในสมุด");
  });
  await st("U-3", "[db] §5.7: a2 ไม่ปล่อย event ใหม่ — OutboxEvent ของร้าน A ไม่มี type agency.credit.exceeded / agency.ledger.* / agency.money.* หลังทั้งชุด (ต้องมีรายการเงินผ่านบริการแล้ว)", async () => {
    ok(cks.some((c) => c.res === "PASS" && /^(M|F|J)-\d+$/.test(c.id)), `${NB}: ยังไม่มีบริการเงินใดผ่าน`);
    eq((await q<{ t: string }>(`SELECT DISTINCT type AS t FROM "OutboxEvent" WHERE "tenantId" = $1 AND (type = 'agency.credit.exceeded' OR type LIKE 'agency.ledger.%' OR type LIKE 'agency.money.%')`, [tA])).map((r) => r.t), [], "event");
  });

  // ═══════════════ X พายุ ═══════════════
  section("X", "พายุ: เติม ∥ คืน ∥ ปรับ ∥ เปลี่ยนวงเงิน บนบัญชีเดียว (§7.2 LS-1…LS-5)");
  await st("X-1", "[service] บัญชี STORM ยอด −5,000,000 · พร้อมกัน: เติม 10 × 10,000 · คืน 5 × 50,000 (คำอนุมัติแยก) · ปรับ 5 ใบ (+1,000 −1,000 +2,000 −2,000 +3,000) · เปลี่ยนวงเงิน 5 ครั้ง ⇒ ทุกตัวสำเร็จ · ไม่มี 40P01 · seq 1..n ต่อเนื่อง · ยอด = สูตรของข้อสอบ · ตัวสุ่มอ่านคู่ขนานไม่เคยเห็น L1–L3/L11 ผิด", async () => {
    AG("recordAgentReceipt"); const acc = ACC.STORM;
    V(await svc("recordAgentReceipt", receipt(acc, 5_000_000, key())), "ตั้งยอด");
    const rfs = await Promise.all(Array.from({ length: 5 }, () => refundAp(acc, 50_000))); const ajs = await Promise.all(STORM_ADJ.map((a) => adjustAp(acc, a)));
    let stop = false; let samples = 0; const seen = new Set<string>();
    const sampler = (async () => { while (!stop) { try { for (const v0 of await ledgerViol([tA])) seen.add(v0); samples++; } catch { await sleep(5); } } })();
    let rs: Rec[] = [];
    try {
      rs = await withTimer(Promise.all([
        ...Array.from({ length: 10 }, () => svc("recordAgentReceipt", receipt(acc, 10_000, key()))),
        ...rfs.map((ap) => refund(acc, 50_000, ap)), ...ajs.map((ap, i) => adjust(acc, STORM_ADJ[i], ap)),
        ...Array.from({ length: 5 }, (_, i) => call(S("setSettings"), actorOf("OWNER", USR.oa), { tenantId: tA }, [agentSet(acc, "agency.money.creditLimit", 1_000_000 * (i + 1))], { ackLegalWarn: true })),
      ]), 240_000, "X-1");
    } finally { stop = true; await sampler; }
    ok(!rs.some(isDeadlock), `40P01: ${fmt(rs.filter(isDeadlock).slice(0, 2))}`); eq(rs.filter((r) => r.ok !== true).map((r) => fmt(r).slice(0, 100)).slice(0, 3), [], "ผลล้ม");
    const rows = await rowsOf(acc); eq(rows.map((r) => r.seq), Array.from({ length: rows.length }, (_, i) => i + 1), "seq"); eq(rows.length, 1 + 10 + 5 + 5, "จำนวนแถว");
    eq((await headOf(acc))?.b, String(stormExpected()), "ยอด"); eq([...seen], [], `ตัวสุ่มอ่าน (${samples})`); ok(samples >= 3, `ตัวสุ่มอ่านน้อย ${samples}`);
  });

  await st("X-2", "[service] LS-3: คีย์ st: เดียวกันพร้อมกันบนสองบัญชี (ร้านเดียว) ×5 รอบ ⇒ ต่อรอบ สำเร็จ 1 · อีกตัว IDEMPOTENCY_CONFLICT (ไม่ throw/500) · หัวสมุดของตัวแพ้ไม่เปลี่ยน", async () => {
    AG("recordAgentReceipt");
    for (let i = 0; i < 5; i++) {
      const k = key("x2"); const h0 = [await headOf(ACC.IDM), await headOf(ACC.IDM2)];
      const rs = await withTimer(Promise.all([svc("recordAgentReceipt", receipt(ACC.IDM, 1_000, k)), svc("recordAgentReceipt", receipt(ACC.IDM2, 1_000, k))]), 60_000, "X-2");
      eq(rs.map((r) => (r.ok === true ? "ok" : String(r.code))).sort(), ["IDEMPOTENCY_CONFLICT", "ok"], `รอบ ${i}: ${fmt(rs).slice(0, 160)}`);
      const lose = rs[0].ok === true ? 1 : 0; eq(await headOf([ACC.IDM, ACC.IDM2][lose]), h0[lose], `รอบ ${i}: หัวสมุดตัวแพ้`);
    }
  });
  await st("X-3", "[service] LS-5: คำอนุมัติเดียว (คีย์เดียว) บันทึกคืนพร้อมกัน ×10 ⇒ แถวคืน 1 · ใหม่ 1 · replayed 9 · consumed 1 · ไม่มี 40P01", async () => {
    AG("refundToAgent"); const acc = ACC.RACE; const ap = await refundAp(acc, 3_000);
    const rs = await withTimer(Promise.all(Array.from({ length: 10 }, () => refund(acc, 3_000, ap))), 120_000, "X-3");
    ok(!rs.some(isDeadlock), "40P01"); ok(rs.every((r) => r.ok === true), `ผล: ${fmt(rs.filter((r) => r.ok !== true).slice(0, 2))}`);
    eq([rs.filter((r) => val(r).replayed === false).length, (await rowsOf(acc)).filter((r) => r.approvalId === ap.id).length, await consumedN(ap.id)], [1, 1, 1], "ใหม่/แถว/consumed");
  });

  // ═══════════════ N สิ่งที่ยังไม่ได้วัด (มติรอบตรวจซ้ำ a2) + ข้อเท็จจริงที่จด ═══════════════
  section("N", "โพสต์ที่มีคำอนุมัติพร้อมกัน ≥ 10 บนพูลค่าเริ่มของแอป · ข้อความของ AgencyFail · ใครเขียนค่าตั้งเงินได้");
  const poolMax = () => (appPool as unknown as { options: { max: number } }).options.max;
  await st("N-1", "[service] พูลแอปขนาดค่าเริ่ม (pg max 10 · เท่า PrismaPg ของ db.ts) · คืนยอด 10 รายการพร้อมกันบนบัญชีเดียว (คำอนุมัติ 10 ใบ คีย์ต่างกัน · ยอด −1,000,000) ⇒ สำเร็จครบ 10 · ไม่มีหมดเวลา/40P01 · ยอด −1,000,000 + 10×7,000 = −930,000 · seq 1..11 · consumed ใบละ 1", async () => {
    AG("refundToAgent"); eq(poolMax(), 10, "ขนาดพูลแอป"); const acc = ACC.NONE1;
    V(await svc("recordAgentReceipt", receipt(acc, 1_000_000, key())), "ตั้งยอด");
    const aps: { id: string; k: string }[] = []; for (let i = 0; i < 10; i++) aps.push(await refundAp(acc, 7_000));
    const t0 = Date.now(); const rs = await withTimer(Promise.all(aps.map((ap) => refund(acc, 7_000, ap))), 180_000, "N-1"); const ms = Date.now() - t0;
    ok(!rs.some(isDeadlock), "40P01"); eq(rs.filter((r) => r.ok !== true).map((r) => fmt(r).slice(0, 120)), [], "ผลล้ม");
    eq([(await headOf(acc))?.b, (await rowsOf(acc)).map((r) => r.seq)], ["-930000", Array.from({ length: 11 }, (_, i) => i + 1)], "ยอด/seq");
    for (const ap of aps) eq(await consumedN(ap.id), 1, "consumed"); INFO.push(`N-1: 10 คืนพร้อมกันบัญชีเดียว ${ms} ms บนพูล ${poolMax()}`);
  });
  await st("N-2", "[service] คืนยอด 10 รายการพร้อมกันบน 10 บัญชี (บัญชีละ 1 · คำอนุมัติแยก · ยอดบัญชีละ −100,000) บนพูลค่าเริ่ม ⇒ สำเร็จครบ · ไม่มีหมดเวลา/40P01 · ทุกบัญชียอด −90,000 seq 1..2", async () => {
    AG("refundToAgent"); eq(poolMax(), 10, "ขนาดพูลแอป"); const accs = Array.from({ length: 10 }, (_, i) => ACC[`NT${i}`]);
    for (const a of accs) V(await svc("recordAgentReceipt", receipt(a, 100_000, key())), "ตั้งยอด");
    const aps: { id: string; k: string }[] = []; for (const a of accs) aps.push(await refundAp(a, 10_000));
    const t0 = Date.now(); const rs = await withTimer(Promise.all(accs.map((a, i) => refund(a, 10_000, aps[i]))), 180_000, "N-2"); const ms = Date.now() - t0;
    ok(!rs.some(isDeadlock), "40P01"); eq(rs.filter((r) => r.ok !== true).map((r) => fmt(r).slice(0, 120)), [], "ผลล้ม");
    for (const a of accs) eq([(await headOf(a))?.b, (await rowsOf(a)).map((r) => r.seq)], ["-90000", [1, 2]], "ยอด/seq"); INFO.push(`N-2: 10 คืนพร้อมกัน 10 บัญชี ${ms} ms บนพูล ${poolMax()}`);
  });
  await st("N-3", "[service] §15 W-5: AgencyFail จริงของทุกเหตุ a2 — เหตุที่มีข้อความในตาราง AGENCY_FAIL_MESSAGES ของ facade (§5.8: OVER_BALANCE · APPROVAL_SELF · APPROVAL_POLICY_REQUIRED · REFERENCE_FORMAT · UNIT_NOT_IN_ACCOUNT …) ⇒ message = ข้อความของเหตุ · เหตุที่ไม่มีข้อความ (ACCOUNT_NOT_ACTIVE ถ้าไม่มี · BAD_INPUT · NOT_FOUND ไม่มี reason) ⇒ ข้อความต่อรหัส", async () => {
    AG("refundToAgent"); const got: Record<string, Rec> = {};
    const ov = await refundAp(ACC.RACE, 9_999_999); got.OVER_BALANCE = await refund(ACC.RACE, 9_999_999, ov);
    const se = await refundAp(ACC.RACE, 100, { by: "s1" }); got.APPROVAL_SELF = await refund(ACC.RACE, 100, se, "s1");
    const mm = await refundAp(ACC.RACE, 100); got.APPROVAL_MISMATCH = await refund(ACC.RACE, 101, mm);
    got.APPROVAL_POLICY_REQUIRED = await svc("requestAgentRefundApproval", { agentAccountId: ACC.BB, unitId: uB, amountSatang: 100, reasonCode: "OTHER", idempotencyKey: key() }, "ob", tB);
    got.REFERENCE_FORMAT = await svc("recordAgentReceipt", receipt(ACC.RCV, 100, key(), { reference: "0812345678" }));
    got.UNIT_NOT_IN_ACCOUNT = await svc("recordAgentReceipt", receipt(ACC.RCV, 100, key(), { unitId: uA3 }));
    got.ACCOUNT_NOT_ACTIVE = await svc("recordAgentReceipt", receipt(ACC.INV, 100, key()));
    got.BAD_INPUT = await svc("recordAgentReceipt", receipt(ACC.RCV, 0, key()));
    const nf = await svc("agentMoneySummary", { agentAccountId: rid("ghost") });
    const tbl = R(AGI.mod?.AGENCY_FAIL_MESSAGES); const bad: string[] = [];
    for (const [k, r] of Object.entries(got)) {
      if (!isAgencyFail(r) || reasonOf(r) !== k) { bad.push(`${k}: ไม่ได้ผลล้มที่คาด ${fmt(r).slice(0, 100)}`); continue; }
      const want = typeof tbl[k] === "string" ? tbl[k] : tbl[String(r.code)]; if (r.message !== want) bad.push(`${k}: message "${String(r.message)}" ≠ "${String(want)}"`);
      if (MSG58[k] !== undefined && r.message !== MSG58[k]) bad.push(`${k}: ไม่ใช่ข้อความ §5.8`);
    }
    if (nf.message !== tbl.NOT_FOUND) bad.push(`NOT_FOUND: ${String(nf.message)}`);
    INFO.push(`N-3 (W-5): ${Object.entries(got).map(([k, r]) => `${k}→"${String(r.message).slice(0, 30)}"`).join(" · ")}`);
    eq(bad, [], "ข้อความ");
  });
  await st("N-4", "[service] ข้อเท็จจริง (จด · ไม่ตัดสิน): เขียนวงเงิน/วิธีจ่ายของบัญชี (ค่าตั้งชั้น AGENT) ผ่านทะเบียนค่าตั้ง setSettings ด้วย actor ที่สร้างจาก Membership จริงของผู้ใช้: เจ้าของ · พนักงานมี agency.settings.money · พนักงานจำกัดหน่วย (ทุก agency.money.* ไม่มี settings) · พนักงานไม่มีคีย์ใด · เจ้าของร้าน B (ctx ร้าน A) — แดงเฉพาะเมื่อวิธีวัดใช้ไม่ได้ (เจ้าของเขียนไม่ได้)", async () => {
    const actorOfUser = async (u: string, tenant: string) => { const m = (await q<Rec>(`SELECT role::text AS role, "unitAccess", permissions FROM "Membership" WHERE "userId" = $1 AND "tenantId" = $2`, [USR[u], tenant]))[0] ?? {}; return { role: m.role, unitAccess: m.unitAccess, permissions: m.permissions, userId: USR[u] }; };
    const facts: string[] = []; let ownerOk = false;
    for (const [u, t] of [["oa", tA], ["set", tA], ["ru", tA], ["none", tA], ["ob", tB]] as const) for (const [k0, v0] of [["agency.money.creditLimit", 777_000], ["agency.money.paymentMethod", "WALLET"]] as const) {
      const before = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "SettingValue" WHERE "tenantId" = $1 AND key = $2 AND "scopeId" = $3`, [tA, k0, ACC.PERM]))[0]?.n ?? 0;
      const r = await call(S("setSettings"), await actorOfUser(u, t), { tenantId: tA }, [agentSet(ACC.PERM, k0, v0)], { ackLegalWarn: true });
      const after = (await q<Rec>(`SELECT value FROM "SettingValue" WHERE "tenantId" = $1 AND key = $2 AND "scopeId" = $3`, [tA, k0, ACC.PERM]));
      const wrote = after.length > before || after.some((x) => JSON.stringify(x.value) === JSON.stringify(v0));
      if (u === "oa" && r.ok === true) ownerOk = true;
      facts.push(`${u}${t === tB ? "(ร้าน B)" : ""} ${k0.split(".").pop()}: ${r.ok === true ? "ok" : `${String(r.code ?? r.ok)} ${String(r.reason ?? r.e ?? "").slice(0, 40)}`} · ค่าในฐาน${wrote ? "เปลี่ยน/มี" : "ไม่เปลี่ยน"}`);
      await q(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = $2 AND "scopeId" = $3`, [tA, k0, ACC.PERM]);
    }
    INFO.push(`N-4 ค่าตั้งเงิน: ${facts.join(" | ")}`); console.log(`  N-4 ${facts.join("\n  N-4 ")}`); ok(ownerOk, "ตัวควบคุม: เจ้าของร้านเขียนไม่ได้ — วิธีวัดใช้ไม่ได้");
  });

  // ═══════════════ V มติ §15 (W-1 W-3 W-4 W-6) ═══════════════
  section("V", "มติ §15: อนุมัติหลายขั้น · นโยบายตามหน่วย (+ เทียบทะเบียนค่าตั้ง) · ผู้จำกัดหน่วย · fitness F18");
  const tctxOf = (u: string, tenant = tA, unit = uA) => ({ tenantId: tenant, unitId: unit, channel: "COUNTER", actor: { kind: "STAFF", userId: USR[u] }, now: NOW, locale: "th" });
  await st("V-1", "[service] §15 W-1 อนุมัติสองขั้น (ขั้น 1 = s1 · ขั้นสุดท้าย = s2): s1 บันทึก ⇒ APPROVAL_SELF ทั้งที่ verify และที่ตัวเขียน (ใบพิสูจน์ปลอม decidedById = s2) · s2 บันทึก ⇒ APPROVAL_SELF · s3 (ไม่ได้ตัดสิน) ⇒ บันทึกได้ · ไม่มีแถว/consumed จากกรณีที่ถูกปฏิเสธ", async () => {
    AG("refundToAgent"); const acc = ACC.W1; V(await svc("recordAgentReceipt", receipt(acc, 100_000, key())), "ตั้งยอด");
    const ap = await refundAp(acc, 5_000, { by: "", user: "s3" });
    await q(`UPDATE "ApprovalRequest" SET status = 'APPROVED'::"ApprovalStatus", "decidedAt" = now(), "currentStepOrder" = 2 WHERE id = $1`, [ap.id]);
    await insertRow("ApprovalDecision", { id: rid("ad"), tenantId: tA, requestId: ap.id, stepOrder: 1, decidedById: USR.s1, decision: "APPROVED", createdAt: new Date(Date.now() - 60_000) });
    await insertRow("ApprovalDecision", { id: rid("ad"), tenantId: tA, requestId: ap.id, stepOrder: 2, decidedById: USR.s2, decision: "APPROVED" });
    const sk = `st:${ap.k}`; const entry = { kind: "REFUND_TO_AGENT", amountSatang: 5_000, unitId: uA, approvalId: ap.id, reasonCode: "OTHER", idempotencyKey: sk };
    codeR(await call(T("verifyAgentLedgerApproval"), tctxOf("s1"), { agentAccountId: acc, entry }), "FORBIDDEN", "verify โดยผู้ตัดสินขั้น 1", "APPROVAL_SELF");
    const forged = { ...entry, tender: "TRANSFER", receivedAt: recv, approval: { approvalId: ap.id, entityId: oEntityId("REFUND_TO_AGENT", tA, acc, uA, 5_000, "OTHER", sk), decidedById: USR.s2 } };
    const f = T("postAgentLedgerInTx"); const n0 = await countRows(acc);
    const w = await inTx(tA, uA, (tx) => f(tx, tctxOf("s1"), { agentAccountId: acc, entries: [forged] }) as Promise<unknown>);
    ok(w.ok === false && w.code === "FORBIDDEN" && R(w.details).reason === "APPROVAL_SELF", `ตัวเขียน (ผู้ตัดสินขั้น 1 + ใบปลอม): ${fmt(w)}`);
    await noTouch(acc, () => refund(acc, 5_000, ap, "s1"), "FORBIDDEN", "APPROVAL_SELF", "บริการ s1 (ขั้น 1)");
    await noTouch(acc, () => refund(acc, 5_000, ap, "s2"), "FORBIDDEN", "APPROVAL_SELF", "บริการ s2 (ขั้นสุดท้าย)");
    eq([await countRows(acc), await consumedN(ap.id)], [n0, 0], "ไม่มีแถว/consumed");
    eq(V(await refund(acc, 5_000, ap, "s3"), "s3").balanceSatang, -95_000, "s3 บันทึกได้"); eq(await consumedN(ap.id), 1, "consumed");
  });
  const methodKey = "agency.money.paymentMethod";
  const svRow = (scope: string, scopeId: string, value: unknown, eff: Date) => insertRow("SettingValue", { id: rid("sv"), tenantId: tC, key: methodKey, scope, scopeId, value: JSON.stringify(value), effectiveFrom: eff, updatedAt: new Date() });
  let cReady = "";
  const cSetup = async () => {
    if (cReady) return; ok(USR.oc, "ไม่มีฟิกซ์เจอร์ร้าน C");
    const r = R(await S("setSettings")(actorOf("OWNER", USR.oc), { tenantId: tC }, [{ key: methodKey, scope: "UNIT", scopeId: uC1, value: "CREDIT" }, { key: methodKey, scope: "UNIT", scopeId: uC2, value: "PAY_NOW" }, { key: methodKey, scope: "UNIT", scopeId: uC3, value: "WALLET" }], { ackLegalWarn: true }));
    ok(r.ok === true, `ตั้งวิธีจ่ายรายหน่วย: ${fmt(r)}`); cReady = "y";
  };
  await st("V-2", "[service] §15 W-3 นโยบายตามหน่วย (ร้าน C · หน่วย C1 = CREDIT · C2 = PAY_NOW · C3 = WALLET ตั้งชั้น UNIT ผ่านทะเบียน): เติมกระเป๋าเข้า C3 ⇒ ไม่มีคำเตือน · เข้า C1 ⇒ WALLET_TOPUP_NOT_WALLET · summary {unitId: C1} ⇒ CREDIT + CREDIT_LIMIT_ZERO · {unitId: C2} ⇒ PAY_NOW + PAY_NOW_CREDIT_BALANCE (ยอดติดลบ) · ไม่ระบุหน่วย ⇒ POLICY_VARIES_BY_UNIT · บัญชีร้าน A (หน่วยเดียวกันหมด) ⇒ ไม่มีคำเตือนนี้ · วงเงินรายหน่วยตั้งได้ไหม (จด)", async () => {
    AG("agentMoneySummary"); await cSetup(); const acc = await mkAcc("C3U", tC, { unitIds: [uC1, uC2, uC3] });
    /* ORACLE-EDIT A1.5a3 รอบ 1: เลขอ้างอิงไม่ซ้ำต่อรายการ (a3 เตือน REFERENCE_SEEN เมื่อซ้ำ · ข้อเฉพาะอยู่ที่ a3 P-6) */ /* ORACLE-EDIT A1.6a2 (มติรอบ 5): ส่วนสุ่มเป็นตัวเลข 6 หลักเสมอ (เดิม hex บางครั้งตัวเลขไม่ถึง 4 ⇒ REFERENCE_FORMAT ~0.6%) */ const d6 = () => String(Number.parseInt(hex(3), 16) % 1_000_000).padStart(6, "0"); const w3 = V(await svc("recordAgentReceipt", { ...receipt(acc, 1_000, key()), unitId: uC3, reference: `TRX-V2-C3-${d6()}` }, "oc", tC), "เติม C3"), w1 = V(await svc("recordAgentReceipt", { ...receipt(acc, 1_000, key()), unitId: uC1, reference: `TRX-V2-C1-${d6()}` }, "oc", tC), "เติม C1");
    eq([w3.warnings, w1.warnings], [[], ["WALLET_TOPUP_NOT_WALLET"]], "คำเตือนตามหน่วยของรายการ");
    const s1 = V(await svc("agentMoneySummary", { agentAccountId: acc, unitId: uC1 }, "oc", tC), "C1"), s2 = V(await svc("agentMoneySummary", { agentAccountId: acc, unitId: uC2 }, "oc", tC), "C2"), s0 = V(await svc("agentMoneySummary", { agentAccountId: acc }, "oc", tC), "ไม่ระบุ");
    eq([s1.method, (s1.warnings as unknown[]).includes("CREDIT_LIMIT_ZERO"), s2.method, (s2.warnings as unknown[]).includes("PAY_NOW_CREDIT_BALANCE"), (s0.warnings as unknown[]).includes("POLICY_VARIES_BY_UNIT"), (s1.warnings as unknown[]).includes("POLICY_VARIES_BY_UNIT")],
      ["CREDIT", true, "PAY_NOW", true, true, false], "summary ตามหน่วย");
    ok(!(V(await svc("agentMoneySummary", { agentAccountId: ACC.PTD }), "PTD").warnings as unknown[]).includes("POLICY_VARIES_BY_UNIT"), "หน่วยเหมือนกันต้องไม่มี POLICY_VARIES_BY_UNIT");
    const lim = await call(S("setSettings"), actorOf("OWNER", USR.oc), { tenantId: tC }, [{ key: "agency.money.creditLimit", scope: "UNIT", scopeId: uC1, value: 1_000_000 }], { ackLegalWarn: true });
    INFO.push(`V-2: วงเงินรายหน่วย (agency.money.creditLimit ชั้น UNIT) ⇒ ${lim.ok === true ? "ทะเบียนรับ" : `ทะเบียนปฏิเสธ ${String(lim.code ?? "")} ${String(lim.reason ?? "")}`}`);
  });
  await st("V-3", "[service] §15 W-3 เทียบคำตอบของ agentMoneySummary (ไม่ระบุหน่วย · หน่วยของบัญชีมีวิธีจ่ายต่างกัน C1 CREDIT / C2 PAY_NOW) กับการตัดสินของทะเบียนค่าตั้งเอง (resolveSettings ที่ {หน่วย, เอเจนซี่} · resolveSettingsAtTenant) ใน 6 กรณีแถวค่าตั้ง: TENANT อย่างเดียว · AGENT อย่างเดียว · ทั้งสอง · AGENT อนาคต · TENANT เก่าถูกแทน · TENANT อนาคต — ความจริง = แถว AGENT ที่มีผล ⇒ ค่าของทะเบียนที่ {C1, เอเจนซี่} · ไม่มี ⇒ ทะเบียนชั้น TENANT ถ้าทะเบียนนับแถวนั้น · ไม่งั้น ⇒ ทะเบียนที่หน่วยแรก · ไม่ตรง = ข้อบกพร่อง", async () => {
    AG("agentMoneySummary"); await cSetup(); const rs = S("resolveSettings"); const SVC = await tryImport("@/lib/core/settings/service"); const rt = SVC.mod?.resolveSettingsAtTenant as AnyFn; ok(typeof rt === "function", `ทะเบียนไม่มี resolveSettingsAtTenant: ${SVC.err}`);
    const past = new Date("2020-01-01T00:00:00Z"), newer = new Date(NOW.getTime() - 10 * DAY), future = new Date(NOW.getTime() + 30 * DAY);
    const cases: [string, (acc: string) => Promise<void>][] = [
      ["TENANT อย่างเดียว (WALLET)", async () => { await svRow("TENANT", tC, "WALLET", past); }],
      ["AGENT อย่างเดียว (WALLET)", async (a) => { await svRow("AGENT", a, "WALLET", past); }],
      ["TENANT WALLET + AGENT CREDIT", async (a) => { await svRow("TENANT", tC, "WALLET", past); await svRow("AGENT", a, "CREDIT", past); }],
      ["AGENT อนาคต (WALLET +30 วัน)", async (a) => { await svRow("AGENT", a, "WALLET", future); }],
      ["TENANT เก่า WALLET ถูกแทนด้วย TENANT ใหม่ CREDIT", async () => { await svRow("TENANT", tC, "WALLET", past); await svRow("TENANT", tC, "CREDIT", newer); }],
      ["TENANT เก่า WALLET + TENANT อนาคต CREDIT", async () => { await svRow("TENANT", tC, "WALLET", past); await svRow("TENANT", tC, "CREDIT", future); }],
    ];
    const table: string[] = [], bad: string[] = [];
    for (const [name, setup] of cases) {
      const acc = await mkAcc(`CMP${table.length}`, tC, { unitIds: [uC1, uC2] });
      try {
        await setup(acc);
        const b = V(await svc("agentMoneySummary", { agentAccountId: acc }, "oc", tC), name);
        const r1 = R(R(await rs({ tenantId: tC }, [methodKey], { unitId: uC1, agentId: acc }, NOW))[methodKey]), r2 = R(R(await rs({ tenantId: tC }, [methodKey], { unitId: uC2, agentId: acc }, NOW))[methodKey]);
        const rT = R(R(await rt({ tenantId: tC }, [methodKey], uC1, NOW))[methodKey]);
        const truth = r1.source === "AGENT" ? r1.value : rT.source === "TENANT" ? rT.value : r1.value;
        const line = `${name}: บริการ ${String(b.method)} (varies ${(b.warnings as unknown[]).includes("POLICY_VARIES_BY_UNIT")}) · ทะเบียน{C1,A} ${String(r1.value)}/${String(r1.source)} · {C2,A} ${String(r2.value)}/${String(r2.source)} · ชั้นร้าน ${String(rT.value)}/${String(rT.source)} ⇒ ความจริง ${String(truth)}`;
        table.push(line); if (b.method !== truth) bad.push(line);
        if ((r1.value !== r2.value) !== (b.warnings as unknown[]).includes("POLICY_VARIES_BY_UNIT")) bad.push(`${name}: คำเตือน POLICY_VARIES_BY_UNIT ไม่ตรงกับทะเบียนรายหน่วย`);
      } finally { await q(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = $2 AND scope IN ('TENANT','AGENT')`, [tC, methodKey]); }
    }
    const tw = await call(S("setSettings"), actorOf("OWNER", USR.oc), { tenantId: tC }, [{ key: methodKey, scope: "TENANT", scopeId: tC, value: "WALLET" }], { ackLegalWarn: true });
    await q(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = $2 AND scope = 'TENANT'`, [tC, methodKey]);
    table.push(`ทะเบียนรับการเขียนชั้น TENANT ของ ${methodKey}: ${tw.ok === true ? "รับ" : `ไม่รับ (${String(tw.code ?? tw.ok)} ${String(tw.reason ?? "")})`}`);
    for (const l of table) { INFO.push(`V-3 ${l}`); console.log(`  V-3 ${l}`); }
    eq(bad, [], "คำตอบของบริการไม่ตรงทะเบียน");
  });
  await st("V-4", "[service] §15 W-4 ผู้จำกัดหน่วย (ru เห็น A · บัญชี A+A2 มีเอกสารรอออกทั้งสองหน่วย): overdue null · pendingDocs = จำนวนแถวรับ/คืนที่รอออกเฉพาะหน่วย A · s1 (เห็นทุกหน่วย) ⇒ overdue boolean · pendingDocs = ทั้งบัญชี", async () => {
    AG("agentMoneySummary"); const acc = ACC.W4;
    for (const [u, n] of [[uA, 2], [uA2, 3]] as const) for (let i = 0; i < n; i++) V(await svc("recordAgentReceipt", { ...receipt(acc, 100, key()), unitId: u }), "รับ");
    const cnt = async (units: string[]) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AgentLedgerEntry" WHERE "agentAccountId" = $1 AND "accountDocId" IS NULL AND kind IN ('PAYMENT','WALLET_TOPUP','REFUND_TO_AGENT') AND "unitId" = ANY($2::text[])`, [acc, units]))[0]?.n;
    const r = V(await svc("agentMoneySummary", { agentAccountId: acc }, "ru"), "ru"), a = V(await svc("agentMoneySummary", { agentAccountId: acc }, "s1"), "s1");
    eq([r.overdue, r.pendingDocs, r.balanceSatang, r.creditLeftSatang], [null, await cnt([uA]), null, null], "ru"); eq([typeof a.overdue, a.pendingDocs], ["boolean", await cnt([uA, uA2])], "s1");
    eq([await cnt([uA]), await cnt([uA, uA2])], [2, 5], "ฟิกซ์เจอร์");
  });
  await st("V-5", "[code] §15 W-6 fitness F18 กัดจริง: สำเนาไฟล์ที่ commit (git archive · นอก repo · node_modules ลิงก์) + ไฟล์ทดลองนอกทางเข้าที่ import postAgentLedgerInTx และมีสตริง UPDATE \"AgentBalance\" ⇒ fitness exit ≠ 0 · ❌ [F18.1] และ ❌ [F18.2] ชี้ไฟล์ทดลอง · ตัวควบคุม: สำเนาเดียวกันไม่มีไฟล์ทดลอง ⇒ F18.1/F18.2 ✅ · ลบสำเนาทิ้ง", async () => {
    ok(/F18\.1/.test(read("scripts/fitness.mts")) && /F18\.2/.test(read("scripts/fitness.mts")), `${NB}: fitness ไม่มี F18`);
    const dir = `/tmp/a15b-f18-${STAMP}`; const probe = "src/lib/qc-a15b-f18-probe.ts";
    const sh = (cmd: string) => { try { return { code: 0, out: execFileSync("bash", ["-c", cmd], { cwd: dir, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 900_000, stdio: ["ignore", "pipe", "pipe"] }) }; } catch (e) { const x = e as { status?: number; stdout?: string }; return { code: x.status ?? 1, out: String(x.stdout ?? "") }; } };
    try {
      execFileSync("bash", ["-c", `mkdir -p ${dir} && git -C ${ROOT} archive HEAD | tar -x -C ${dir} && ln -s ${ROOT}/node_modules ${dir}/node_modules`], { stdio: "ignore" });
      const ctl = sh("node_modules/.bin/tsx scripts/fitness.mts");
      ok(/✅ \[F18\.1\]/.test(ctl.out) && /✅ \[F18\.2\]/.test(ctl.out), `ตัวควบคุม (สำเนาไม่มีไฟล์ทดลอง) F18 ไม่เขียว: exit ${ctl.code} ${ctl.out.split("\n").filter((l) => /F18/.test(l)).join(" | ").slice(0, 200)}`);
      execFileSync("bash", ["-c", `cat > ${dir}/${probe} <<'X'\nimport { postAgentLedgerInTx } from "@/lib/modules/trips";\nexport const qcA15bProbe = [postAgentLedgerInTx, 'UPDATE "AgentBalance" SET x = 1'];\nX`], { stdio: "ignore" });
      const bad = sh("node_modules/.bin/tsx scripts/fitness.mts"); const f18 = bad.out.split("\n").filter((l) => /F18/.test(l));
      INFO.push(`V-5: ไม่มีไฟล์ทดลอง ⇒ exit ${ctl.code} · มีไฟล์ทดลอง ⇒ exit ${bad.code} · ${f18.map((l) => l.trim().slice(0, 70)).join(" | ")}`);
      ok(bad.code !== 0 && /❌ \[F18\.1\]/.test(bad.out) && /❌ \[F18\.2\]/.test(bad.out) && bad.out.includes("qc-a15b-f18-probe") && !/❌ \[(?!F18)/.test(bad.out), `F18 ไม่กัด: exit ${bad.code} ${f18.join(" | ").slice(0, 300)}`);
    } finally { execFileSync("bash", ["-c", `rm -rf -- ${dir}`], { stdio: "ignore" }); }
  });

  // ═══════════════ Z ปิดท้าย ═══════════════
  section("Z", "ปิดท้าย");
  const anyRan = () => cks.some((c) => c.res === "PASS" && /^(M|F|J)-\d+$/.test(c.id));
  await st("Z-1", "[db] L1 L2 L3 L11(ก) ร้าน A B หลังทั้งชุด", async () => { ok(anyRan(), `${NB}: ยังไม่มีบริการเงินใดผ่าน`); eq(await ledgerViol([tA, tB]), [], "ค่าคงที่"); });
  await st("Z-2", "[db] §3 ไม่ลงเงินลูกค้า/คอมฯ: TripMoneyEvent TripPaymentDue TripRefundRequest AgentCommission TripBooking ของร้าน A B = 0 · แถวสมุด statementId/settledAt/whtCertDocId ว่าง", async () => {
    ok(anyRan(), `${NB}: ยังไม่มีบริการเงินใดผ่าน`);
    const out: Record<string, number> = {};
    for (const t of ["TripMoneyEvent", "TripPaymentDue", "TripRefundRequest", "AgentCommission", "TripBooking"]) out[t] = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [[tA, tB]]))[0]?.n ?? -1;
    eq(Object.entries(out).filter(([, n]) => n !== 0), [], "แถว");
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AgentLedgerEntry" WHERE "tenantId" = ANY($1::text[]) AND ("statementId" IS NOT NULL OR "settledAt" IS NOT NULL OR "whtCertDocId" IS NOT NULL)`, [[tA, tB]]))[0]?.n, 0, "ช่องตั้งครั้งเดียว");
  });
  await st("Z-3", "[db] ทุกผลล้มที่บริการคืนในชุดนี้เป็น AgencyFail (ไม่มี throw หลุด · ไม่มี 23514/23505 ดิบในข้อความ)", () => {
    ok(anyRan(), `${NB}: ยังไม่มีบริการเงินใดผ่าน`); eq(THROWN.slice(0, 3), [], "throw/ข้อความดิบ");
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
console.log(`\n===== QC TRIPS A1.5a2 · บริการเงินเอเจนซี่ฝั่งร้าน =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} · ข้าม ${skipped.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`แดง "ยังไม่สร้าง": ${notBuilt.join(" ") || "ไม่มี"} · พัง (ข้อสอบ/ฟิกซ์เจอร์): ${broken.join(" ") || "ไม่มี"} · แดงอื่น: ${otherRed.join(" ") || "ไม่มี"}`);
console.log(`ข้อชั่วคราว (รอผู้คุม): ${PROVISIONAL.join(" ") || "ไม่มี"}`);
for (const i of INFO) console.log(`ℹ️ ${i}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), notBuilt, broken, otherRed, skipped: skipped.map((c) => c.id), provisional: PROVISIONAL, groups: groupsOut })}`);
process.exit(exitCode);
