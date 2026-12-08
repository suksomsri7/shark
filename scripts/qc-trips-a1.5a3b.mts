// QC — TRIPS A1.5a3b · ตัวอ่านของร้าน (เอเจนซี่เก็บ · ค้างลูกค้า 0) + ทางเข้าเอเจนซี่ agency/agent-book.ts (confirmAgentBooking · myMoney) + มติผู้คุม R-a R-b R-c
// oracle ของผู้เขียนข้อสอบ — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบตามมติ)
// ใบสั่ง: ledger/trips-briefs/A1.5.md "A1.5a3b — ใบสรุปปัจจุบัน" (ชนะ §0–§8) + มติผู้คุม (รีวิวโค้ด a3): R-a action รับยอดส่งตรวจสิทธิ์ + fitness · R-b audit 1 แถว · R-c prepare+confirm ในคำขอเดียว
// กลุ่ม: PC ตัวควบคุม · S โค้ด · RD ตัวอ่านของร้าน (ตัวควบคุมการจองตรงทุกข้อ) · E confirmAgentBooking · M myMoney · RA action รับยอดส่ง · Z ปิดท้าย
//   ข้อที่ของยังไม่มี ⇒ "ยังไม่สร้าง (not built)" (ตัวอ่าน: ไฟล์ยังไม่มีเครื่องหมาย a3b) · กติกาประหยัด: ไม่มีงบบรรทัด · ไม่มีข้อยกเว้นขอบเขตในชุดอื่น
// 🔴 ร้านชั่วคราว slug `trips-a15d-*` ลบใน finally · hold/โควตา = ฟิกซ์เจอร์ (หมดอายุหลังเวลาจริง 3 ชม. — ทางเข้า/action ใช้นาฬิกาเครื่อง) · ยอดยกมา = ADJUSTMENT ดิบ
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a1.5a3b.mts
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
import { A15A4_FILES } from "./trips-lane-a15.mjs"; // ORACLE-EDIT A1.5a4 รอบ 1

const LABEL = "qc-trips-a1.5a3b";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
// ORACLE-EDIT A1.5a3b รอบ 1 (ผู้สร้าง O-3 · จริง): action ของ Next ต้องมี globalThis.AsyncLocalStorage (แบบ qc-trips-t1.6b)
(globalThis as unknown as Record<string, unknown>).AsyncLocalStorage ??= (await import("node:async_hooks")).AsyncLocalStorage;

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
const rid = (p: string) => `a15dqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-a15d-";
const EMAIL_PREFIX = "trips-a15d-";
const IDN_MARK = "a15dqc";
const CTL_PREFIX = "_qc_a15d_ctl_";
const HOUR = 3_600_000, DAY = 86_400_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const key = (p = "k") => `qcA15d${p}${hex(6)}`;
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
const isDeadlock = (r: Rec) => /40P01|deadlock|P2034/i.test(`${String(r.e ?? "")} ${String(r.pg ?? "")} ${String(r.message ?? "")}`);



// ═══════════════ สเปก (ใบสรุป a3) ═══════════════
const TM = "src/lib/modules/trips/", AM = "src/lib/modules/agency/";
const WRITER = TM + "agent-ledger.ts", BOOKING_FILE = TM + "agency-booking.ts";
const COMMISSION_WRITERS = [BOOKING_FILE, TM + "agency-cancel.ts"];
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
/** ใบสรุป a3b "ห้ามแตะ" (ไฟล์ของ a3 ที่ผู้สร้าง r2 แก้บนเลนเดียวกันแยกจาก a3b ไม่ได้ ⇒ ไม่อยู่ในรายการ) */
const FORBIDDEN_A3B = [
  ...["state", "capacity", "capacity-core", "capacity-service", "quota", "pricing", "pricing-core", "snapshot", "booking-core", "booking-view-core", "refund", "late-payment"].map((f) => `${TM}${f}.ts`),
  "src/lib/platform", AM, "prisma", "src/app", "src/components", "src/messages",
];
/** ไฟล์ในโฟลเดอร์ห้ามที่ใบอนุญาต (a3b ข้อ 7 · agent-money.ts ของ a2/a3) */
const ALLOWED_A3B = [AM + "agent-book.ts", AM + "agent-side.ts", AM + "agent-money.ts"];
const sha256h = (s: string) => createHash("sha256").update(s).digest("hex");
/** เลขอ้างอิงที่ผ่าน referenceOk เสมอ (ตัวเลข ≥ 4 · ไม่ใช่รูปเบอร์โทร) — แก้ฟิกซ์เจอร์ที่สุ่มแล้วบางครั้งตัวเลขไม่ถึง 4 (REFERENCE_FORMAT) */
const refDigits = () => `TRX-2026-${String(randomBytes(3).readUIntBE(0, 3) % 1_000_000).padStart(6, "0")}`;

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
  const au = (await q<{ id: string }>(`SELECT id FROM "AgentUser" WHERE "displayName" LIKE $1`, [`${IDN_MARK}%`])).map((r) => r.id);
  if (au.length) { for (const t of ["AgentLogin", "AgentSession", "AgentAccountMember"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "agentUserId" = ANY($1::text[])`, [au]); } catch { /* */ } } try { await pool.query(`DELETE FROM "AgentUser" WHERE id = ANY($1::text[])`, [au]); } catch (e) { console.log(`  ⚠️ ลบผู้ใช้เอเจนซี่: ${errMsg(e)}`); } }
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
  const USR_T: Record<string, string> = {}; const IDN: Record<string, string> = {}; const UNIT_SLUG: Record<string, string> = {};
  const AGU: Record<string, { userId: string; memberId: string }> = {};
  type Prod = { id: string; opt: string; unit: string; tenant: string; pt: Record<string, string> };
  const PRD: Record<string, Prod> = {};
  let setupErr = "", seq = 0;
  const actorOf = (role: string, userId: string) => ({ role, unitAccess: ["*"], permissions: {}, userId });
  const mkUser = async (tenant: string, k: string, role: string, perms: Rec = {}) => {
    const u = rid(`u${k}`);
    await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${k}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${k}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    USR[k] = u; USR_T[k] = tenant; return u;
  };
  const mkProd = async (key0: string, tenantId: string, unitId: string, currency = "THB") => {
    const id = rid(`p${key0}`), o = rid(`o${key0}`);
    await insertRow("TripProduct", { id, tenantId, unitId, slug: `a15dqc-${key0}-${STAMP}`.toLowerCase().replace(/[^a-z0-9-]/g, ""), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทดสอบ ${key0}` }), body: "{}", currency, deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z"), updatedAt: new Date() });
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
    if (status !== "CLOSED") { identityId = rid(`i${k}`); const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ"; await insertRow("AgentIdentity", { id: identityId, displayName: `${IDN_MARK} ${k} ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE", updatedAt: new Date() }); IDN[k] = identityId; }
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
  /** ผู้ใช้เอเจนซี่จริง (AgentUser + AgentAccountMember · แบบ qc-trips-a1.4a2) — actor { agentUserId } */
  const mkAgentUser = async (k: string, role = "SALES", o: { active?: boolean; tag?: string } = {}) => {
    const acc = ACC[k], idn = IDN[k]; ok(acc && idn, `ไม่มีบัญชี/ตัวตน ${k}`);
    const userId = rid("agu"); await insertRow("AgentUser", { id: userId, identityId: idn, displayName: `${IDN_MARK} ${k} ${role}`, role, status: "ACTIVE", updatedAt: new Date() });
    const memberId = rid("mem"); const tenant = (await q<{ t: string }>(`SELECT "tenantId" AS t FROM "AgentAccount" WHERE id = $1`, [acc]))[0]?.t;
    await insertRow("AgentAccountMember", { id: memberId, tenantId: tenant, agentAccountId: acc, agentUserId: userId, role, active: o.active ?? true, addedByAgentUserId: userId, updatedAt: new Date() });
    AGU[o.tag ? `${k}:${o.tag}` : k] = { userId, memberId }; return { userId, memberId };
  };
  try {
    await loadTenantTables();
    for (const [t, k] of [[tA, "a"], [tB, "b"]] as const) { await insertRow("Tenant", { id: t, name: `ทดสอบ A1.5a3b ${k}`, slug: `${SLUG}${STAMP}-${k}`, updatedAt: new Date() }); tenantIds.push(t); }
    for (const u of [uA, uA2, uB]) { UNIT_SLUG[u] = `${SLUG}${u.slice(-8)}-${STAMP}`; await insertRow("BusinessUnit", { id: u, tenantId: UNIT_TENANT[u], type: "TRIPS", status: "ACTIVE", name: `หน่วย ${u.slice(-5)}`, slug: UNIT_SLUG[u], settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() }); }
    await mkUser(tA, "oa", "OWNER"); await mkUser(tB, "ob", "OWNER");
    await mkUser(tA, "rx", "STAFF", { "trips.booking.view": true, "trips.payment.record": true, "agency.money.receive": true }); await mkUser(tA, "rv", "STAFF", { "trips.booking.view": true });
    await mkUser(tA, "rp", "STAFF", { "trips.booking.view": true, "trips.payment.record": true }); await mkUser(tA, "rm", "STAFF", { "trips.booking.view": true, "agency.money.receive": true });
    for (const [t, u] of [[tA, uA], [tA, uA2], [tB, uB]] as const) {
      const park = R(R(await S("resolveSetting")({ tenantId: t }, "trips.parkFee.table", { unitId: u })).value);
      await setV(t, [{ key: "trips.tax.vatRegistered", scope: "UNIT", scopeId: u, value: { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 } }, { key: "trips.parkFee.table", scope: "UNIT", scopeId: u, value: { ...park, shopRates: PARK_TABLE_RATES } }]);
    }
    await mkProd("A", tA, uA); await mkProd("A2", tA, uA2); await mkProd("B", tB, uB); await mkProd("SC", tA, uA);
    await setV(tA, [{ key: "trips.sell.confirmMode", scope: "PRODUCT", scopeId: PRD.SC!.id, value: "SHOP_CONFIRMS" }]);
    for (const [t, own] of [[tA, "oa"], [tB, "ob"]] as const) {
      const r = R(await AG("ensureAgentTiers")({ tenantId: t, actorUserId: USR[own] }));
      ok(r.ok === true, `ensureAgentTiers: ${fmt(r)}`); TIER[t] = String(asArr(r.tiers).find((x) => x.code === "B")?.id ?? "");
    }
    await mkAcc("RDA", tA, { balance: 0 }); await mkAcc("CRB", tA, { balance: 8_630_000 }); await mkAcc("WAB", tA, { balance: -1_000_000 }); await mkAcc("PNA", tA); await mkAcc("BLKB", tA, { balance: 14_500_000 });
    await mkAcc("SUB", tA, { balance: 0 }); await mkAcc("RLB", tA, { balance: 0 }); await mkAcc("RL2", tA, { balance: 0 }); await mkAcc("OTHB", tA, { balance: 0 }); await mkAcc("IDB", tA, { balance: 0 }); await mkAcc("QTB", tA, { balance: 0 });
    await mkAcc("BBB", tB); await mkAcc("WAZ", tA, { balance: 0 }); await mkAcc("SCC", tA); await mkAcc("MSGB", tA, { balance: 0 }); // ORACLE-EDIT A1.5a3b รอบ 1 (ข้อความต่อรหัส)
    const credit = (a: string, lim = L0) => [agentSet(a, "agency.money.paymentMethod", "CREDIT"), agentSet(a, "agency.money.creditLimit", lim), agentSet(a, "agency.money.overLimitAction", "BLOCK_NEW")];
    await setV(tA, [...credit(ACC.RDA, 2_000_000_000), ...credit(ACC.CRB), ...credit(ACC.BLKB), ...credit(ACC.SUB), ...credit(ACC.RLB), ...credit(ACC.RL2), ...credit(ACC.OTHB), ...credit(ACC.IDB, 2_000_000_000), ...credit(ACC.QTB),
      agentSet(ACC.WAB, "agency.money.paymentMethod", "WALLET"), agentSet(ACC.PNA, "agency.money.paymentMethod", "PAY_NOW"),
      agentSet(ACC.WAZ, "agency.money.paymentMethod", "WALLET"), agentSet(ACC.SCC, "agency.money.collector", "SHOP_COLLECTS"), ...credit(ACC.MSGB)]);
    await setV(tB, credit(ACC.BBB));
    for (const k of ["CRB", "WAB", "PNA", "BLKB", "SUB", "RLB", "RL2", "OTHB", "IDB", "QTB", "BBB", "WAZ", "SCC", "MSGB"]) await mkAgentUser(k, "SALES");
    await mkAgentUser("CRB", "ACCOUNTING", { tag: "acct" }); await mkAgentUser("CRB", "OWNER", { tag: "own" }); await mkAgentUser("CRB", "ADMIN", { tag: "adm" }); await mkAgentUser("CRB", "SALES", { tag: "off", active: false });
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
      capKeyHash: hex(32), requestHash: hex(32), idempotencyKey: `ag:${acc}:qc${hex(6)}`, status: "ACTIVE", expiresAt: o.expiresAt ?? new Date(Math.max(Date.now(), NOW.getTime()) + 3 * HOUR), updatedAt: new Date() });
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

  await st("PC-4", "[db] ฟิกซ์เจอร์: ร้าน A/B · สินค้าราชา · ระดับ B · บัญชี CREDIT/WALLET/PAY_NOW + ยอดยกมา · ผู้ใช้เอเจนซี่ SALES/ACCOUNTING/OWNER/ADMIN/ไม่ active · พนักงานร้าน 4 ชุดสิทธิ์", () => ok(!setupErr && ACC.CRB && AGU["CRB:acct"] && USR.rm, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`));
  await st("PC-5", "[service] ตัวควบคุมราคา (ของเดิม A1.3): quoteTripLine ของเอเจนซี่ระดับ B (port จริง) 2 ผู้ใหญ่ ⇒ เก็บ 820,000 · อุทยาน 120,000 · คอมฯ 105,000 · หัก 3,150 · ส่งร้าน 718,150", async () => {
    ok(!setupErr, setupErr); await AG("installAgencyPricingPort")(); const d = await mkDep();
    const v = V(await call(T("quoteTripLine"), agentCtx(ACC.CRB), { productKind: "TRIP", unitId: uA, productId: PRD.A.id, slotId: d, optionId: PRD.A.opt, pax: [{ paxTypeId: PRD.A.pt.ADULT, qty: 2 }], extras: [] }), "quote");
    const tot = R(v.totals), com = R(v.agent ?? R(v.commission)), wht = R(com.wht ?? v.wht);
    eq([tot.payableSatang, tot.passThroughSatang, com.commissionSatang, wht.whtSatang ?? com.whtSatang, com.remitToShopSatang], [820_000, 120_000, 105_000, 3_150, R0], "ราคาเอเจนซี่");
  });
  await st("PC-6", "[db] ตัวตรวจค่าคงที่ I1–I12 + L1–L3/L11 เขียวบนฟิกซ์เจอร์ · ตัวควบคุม: held เพี้ยน 1 ⇒ จับ I3", async () => {
    ok(!setupErr, setupErr); const d = await mkDep(); await fxHold(d, ACC.OTHB);
    eq([await invI([tA]), await ledgerViol([tA, tB])], [[], []], "ฟิกซ์เจอร์");
    await q(`UPDATE "TripDeparture" SET held = held + 1 WHERE id = $1`, [d]);
    try { ok((await invI([tA])).some((x) => x.startsWith("I3 ")), "ไม่จับ I3"); } finally { await q(`UPDATE "TripDeparture" SET held = held - 1 WHERE id = $1`, [d]); }
  });

  // ═══════════════ a3b: ตัวช่วย ═══════════════
  const AGS = await tryImport("@/lib/modules/agency/agent-side");
  const MACT = await tryImport("@/lib/modules/trips/money-actions");
  const SCRN = await tryImport("@/lib/modules/trips/booking-screens");
  const MANI = await tryImport("@/lib/modules/trips/manifest");
  const REPC = await tryImport("@/lib/modules/trips/report-core");
  const NCORE = await tryImport("@/lib/modules/trips/notify-core");
  const CDEP = await tryImport("@/lib/modules/trips/cancel-departure");
  const sf = (n: string): AnyFn | null => (typeof AGS.mod?.[n] === "function" ? (AGS.mod[n] as AnyFn) : null);
  const AS = (n: string): AnyFn => { const f = sf(n); if (!f) throw new AssertFail(`${NB}: agency/agent-side ไม่ส่งออก ${n}${AGS.err ? ` (${AGS.err.slice(0, 80)})` : ""}`); return f; };
  const needE = () => { AS("confirmAgentBooking"); };
  const needM = () => { AS("myMoney"); };
  const actor = (k: string): Rec => { const a = AGU[k]; ok(a, `ไม่มีผู้ใช้เอเจนซี่ ${k} (${setupErr || "ยังไม่ตั้ง"})`); return { agentUserId: a.userId }; };
  /** ทางเข้าเอเจนซี่ (นาฬิกาเครื่อง — hold ของฟิกซ์เจอร์หมดอายุหลังเวลาจริง 3 ชม.) */
  const ce = (k: string, hold: string, o: Rec = {}, act?: Rec) => call(AS("confirmAgentBooking"), act ?? actor(k), confirmIn(hold, o), { now: new Date() });
  const valOf = (r: Rec): Rec => (asRec(r.value) && !("ok" in R(r.value)) ? R(r.value) : r);
  const vE = (r: Rec, what: string): Rec => { ok(r.ok === true, `${what}: ${fmt(r)}`); return valOf(r); };
  /** myMoney: ลองรูป (actor) ก่อน · VALIDATION ⇒ ลอง (actor, {agentAccountId}) — จดรูปที่ได้ */
  let MM_SHAPE = "";
  const mm = async (k: string, acc?: string, act?: Rec): Promise<Rec> => {
    const f = AS("myMoney"); const a = act ?? actor(k);
    { const r = await call(f, a); if (r.ok === true || r.code !== "VALIDATION") { if (r.ok === true) MM_SHAPE ||= "myMoney(actor)"; return r; } }
    const r2 = await call(f, a, { agentAccountId: acc ?? ACC[k.split(":")[0] ?? k] }); if (r2.ok === true) MM_SHAPE ||= "myMoney(actor, {agentAccountId})"; return r2;
  };
  const auditsOf = async (action: string, bookingId: string) => q<Rec>(`SELECT * FROM "AuditLog" WHERE "tenantId" = ANY($1::text[]) AND action = $2 AND ("targetId" = $3 OR "after"->>'bookingId' = $3)`, [[tA, tB], action, bookingId]);
  const PII = /Jonas|Weber|jonas@|812345678|\+66/;
  const SHOP_INTERNAL = /netToShop|commissionVat|cost|margin|snapshot|tenantId|settings|partyId|grossSatang|discount/i;
  const deepKeys = (v: unknown, out: string[] = []): string[] => { if (Array.isArray(v)) v.forEach((x) => deepKeys(x, out)); else { const o = asRec(v); if (o) for (const [k0, x] of Object.entries(o)) { out.push(k0); deepKeys(x, out); } } return out; };
  const findObjs = (v: unknown, pred: (o: Rec) => boolean, out: Rec[] = []): Rec[] => { if (Array.isArray(v)) v.forEach((x) => findObjs(x, pred, out)); else { const o = asRec(v); if (o) { if (pred(o)) out.push(o); for (const x of Object.values(o)) findObjs(x, pred, out); } } return out; };
  const deepVals = (v: unknown, key0: string): unknown[] => findObjs(v, (o) => key0 in o).map((o) => o[key0]);
  /** ข้อตัวอ่าน: แดงขณะไฟล์ยังไม่มีเครื่องหมาย a3b ⇒ ติดป้าย "ยังไม่สร้าง" (การแก้ไฟล์เดิม ไม่มีฟังก์ชันใหม่ให้ตรวจ) */
  const rd = async (file: string, f: () => Promise<void>) => { try { await f(); } catch (e) { const m = e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`; if (!/a3b/i.test(read(file))) throw new AssertFail(`${NB}: ${m}`); throw e; } };
  const tc = (k = "oa"): Rec => ({ tenantId: USR_T[k] ?? tA, actorUserId: USR[k] });
  const fn = (m: { mod: Rec | null; err: string }, n: string, where: string): AnyFn => { const f = m.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`ไม่มี ${n} ใน ${where} (${m.err.slice(0, 80)})`); return f as AnyFn; };
  // ── คำขอของ Next (แบบ qc-trips-t1.6) สำหรับ action ──
  const nextWork = (await tryImport("next/dist/server/app-render/work-async-storage.external.js")).mod as Rec | null;
  const nextWorkUnit = (await tryImport("next/dist/server/app-render/work-unit-async-storage.external.js")).mod as Rec | null;
  const nextCookies = (await tryImport("next/dist/server/web/spec-extension/cookies.js")).mod as Rec | null;
  const ENV = await tryImport("@/lib/env"); const HASH = await tryImport("@/lib/core/hash");
  const SESSION_COOKIE = asRec(ENV.mod)?.secureCookies === false ? "shark_session" : "__Host-shark_session";
  const cookieOf: Record<string, string> = {};
  const sessionCookie = async (k: string): Promise<string> => {
    ok(asRec(nextWork?.workAsyncStorage) && asRec(nextWorkUnit?.workUnitAsyncStorage) && typeof nextCookies?.RequestCookies === "function", "ตั้งขอบเขตคำขอของ Next ไม่ได้");
    if (!cookieOf[k]) {
      const token = `a15dac${randomBytes(24).toString("hex")}`; const sha = HASH.mod?.sha256 as AnyFn | undefined; ok(typeof sha === "function", "ไม่มี sha256");
      await insertRow("Session", { id: rid("ss"), userId: USR[k], tokenHash: String((sha as AnyFn)(token)), idleExpiresAt: new Date(Date.now() + DAY), expiresAt: new Date(Date.now() + DAY), createdAt: new Date() });
      cookieOf[k] = `${SESSION_COOKIE}=${token}; shark_tenant=${USR_T[k] ?? tA}`;
    }
    return cookieOf[k];
  };
  const inRequest = async (k: string, path: string, g: () => unknown): Promise<unknown> => {
    const cookie = await sessionCookie(k);
    const reqq = new Request(`http://qc.local${path}`, { headers: { cookie, "user-agent": "qc-a15d" } });
    const jar = new (nextCookies?.RequestCookies as new (h: Headers) => unknown)(reqq.headers);
    const workStore = { route: path, page: `${path}/page`, forceStatic: false, dynamicShouldError: false, isStaticGeneration: false, fallbackRouteParams: null, incrementalCache: {}, pendingRevalidatedTags: [] };
    const unitStore = { type: "request", phase: "action", implicitTags: [], cookies: jar, mutableCookies: jar, userspaceMutableCookies: jar, headers: reqq.headers, draftMode: undefined, rootParams: {}, url: { pathname: path, search: "" } };
    const run = (s: Rec | null, store: unknown, h: () => unknown) => (s?.run as (st1: unknown, h1: () => unknown) => unknown).call(s, store, h);
    return run(asRec(nextWork?.workAsyncStorage), workStore, () => run(asRec(nextWorkUnit?.workUnitAsyncStorage), unitStore, g));
  };
  const remitActionName = () => Object.keys(MACT.mod ?? {}).find((n) => /agency/i.test(n) && /remit/i.test(n) && /Action$/.test(n)) ?? null;
  const needRA = () => { const n = remitActionName(); if (!n) throw new AssertFail(`${NB}: trips/money-actions.ts ไม่มี action รับยอดส่งของเอเจนซี่ (เช่น recordAgencyRemittanceAction)${MACT.err ? ` (${MACT.err.slice(0, 80)})` : ""}`); return MACT.mod?.[n] as AnyFn; };
  const remitAct = async (k: string, bookingId: string, o: Rec = {}): Promise<Rec> => {
    const f = needRA(); const b = await bk(bookingId);
    const input = { bookingId, expectedVersion: Number(b.version ?? 0), amountSatang: R0, tender: "TRANSFER", receivedAt: new Date(Date.now() - HOUR), reference: refDigits(), idempotencyKey: key("ra"), ...o };
    try { return asRec(await inRequest(k, `/app/u/${UNIT_SLUG[uA]}/trips/bookings`, () => f(UNIT_SLUG[uA], input))) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e), digest: String(asRec(e)?.digest ?? "") }; }
  };

  // ═══════════════ S โค้ด ═══════════════
  section("S", "ไฟล์ต้องห้าม a3b · ทางเข้าเอเจนซี่ส่งออก/โครง · ไม่มีผู้เรียกใน src/app · fitness กัดจริง (R-a) · audit แถวเดียว (R-b) · prepare+confirm ในคำขอเดียว (R-c)");
  const tip = git(["rev-parse", "--verify", "-q", "session/trips"]).trim();
  const BASE = git(["merge-base", "HEAD", "session/trips"]).trim() || tip;
  const same = (f: string) => !!tip && git(["diff", "--name-only", tip, "--", f]).trim() === "" && git(["ls-files", "--others", "--exclude-standard", "--", f]).trim() === "" && git(["ls-files", "--", f]).trim() !== "";
  const changedFiles = (paths: string[]) => [...new Set([...git(["diff", "--name-only", BASE, "--", ...paths]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard", "--", ...paths]).split("\n")].filter(Boolean))]
    .filter((f) => !same(f) && !fromMainMerge(ROOT, f) && !changedOnlyByMainMerge(ROOT, BASE, f));
  const src = (f: string) => stripComments(read(f));
  const srcFiles = (dir: string): string[] => { const d = join(ROOT, dir); return existsSync(d) ? readdirSync(d, { recursive: true }).map(String).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => `${dir}/${f}`) : []; };
  const BOOK = AM + "agent-book.ts", SIDE = AM + "agent-side.ts";
  await st("S-1", `ℹ️ scope: [code] ไฟล์ต้องห้ามของ a3b (ใบสรุป "ห้ามแตะ") ไม่เปลี่ยน เทียบ merge-base ${BASE.slice(0, 9)}: trips/{state capacity* quota pricing* snapshot booking-core booking-view-core refund late-payment} · platform/** · agency/ (ยกเว้น agent-book.ts agent-side.ts · agent-money.ts ของ a2/a3) · prisma/** · src/app src/components src/messages — ไฟล์ของ a3 ที่ผู้สร้าง r2 แก้บนเลนเดียวกันแยกไม่ได้ (ไม่นับ)`, () => scopeInfo("S-1", () => { // ORACLE-EDIT A1.6 (มติผู้คุม A1.6 รอบ o1 · TRIPS-PROCESS-LEAN §2): ข้อขอบเขต diff = ข้อมูล ไม่ใช่ด่าน
    ok(BASE, "ไม่มี session/trips"); const bad = changedFiles(FORBIDDEN_A3B).filter((f) => !ALLOWED_A3B.includes(f) && !A15A4_FILES.includes(f)); /* ORACLE-EDIT A1.5a4 รอบ 1 */
    ok(bad.length === 0, `แตะ: ${bad.slice(0, 6).join(", ")}`);
  }));
  await st("S-2", "[code] agency/agent-book.ts มี · ส่งออก confirmAgentBooking myMoney ทาง agent-side.ts เท่านั้น (ไม่อยู่บน agency/index.ts · ไม่อยู่บน facade trips) · agent-book ไม่ import agent-side · ไม่ใช้ prisma ดิบ", async () => {
    const b = src(BOOK); ok(b, `${NB}: ไม่มี ${BOOK}`);
    ok(/\bconfirmAgentBooking\b/.test(src(SIDE)) && /\bmyMoney\b/.test(src(SIDE)), `${NB}: agent-side.ts ไม่ส่งออก confirmAgentBooking/myMoney`);
    const AGX = await tryImport("@/lib/modules/agency"); eq(["confirmAgentBooking", "myMoney"].filter((n) => n in (AGX.mod ?? {}) || n in (TRI.mod ?? {})), [], "หลุดออก facade");
    ok(!/from\s+["']\.\/agent-side["']/.test(b), "agent-book import agent-side"); ok(!/\bprisma\s*\.\s*\$?\w/.test(b), "agent-book ใช้ prisma ดิบ");
  });
  await st("S-3", "[code] R-c + ใบข้อ 7: ใน confirmAgentBooking เรียก installAgencyPricingPort → prepareAgencyConfirm → confirmAgencyHoldInTx ในฟังก์ชันเดียว (ก้อนเตรียมไม่ออกนอกคำขอ: ไม่ส่งออก/ไม่คืนก้อน) · rate limit checkRateLimitDb(`agency:confirm:<tenant>:<agent>`) 120 ต่อชั่วโมงเป็นค่าคงที่ในไฟล์ · บทบาท OWNER ADMIN SALES", () => {
    const b = src(BOOK); ok(b, `${NB}: ไม่มี ${BOOK}`);
    const i0 = b.search(/export\s+async\s+function\s+confirmAgentBooking\b/); ok(i0 >= 0, `${NB}: ไม่มี confirmAgentBooking`);
    const i1 = b.slice(i0 + 10).search(/\nexport\s/); const body = i1 < 0 ? b.slice(i0) : b.slice(i0, i0 + 10 + i1);
    const pos = ["installAgencyPricingPort", "prepareAgencyConfirm", "confirmAgencyHoldInTx"].map((n) => body.indexOf(n)); ok(pos.every((p) => p >= 0) && pos[0]! < pos[1]! && pos[1]! < pos[2]!, `ลำดับ/การเรียกในฟังก์ชันเดียว: ${fmt(pos)}`);
    ok(!/export\s+(const|let|function|async function)\s+\w*[Pp]repar/.test(b), "ส่งออกก้อนเตรียม");
    ok(/agency:confirm:/.test(b) && /checkRateLimitDb/.test(b) && /\b120\b/.test(b), "rate limit agency:confirm 120");
    ok(/["']OWNER["']/.test(b) && /["']ADMIN["']/.test(b) && /["']SALES["']/.test(b), "บทบาท");
  });
  await st("S-4", "[code] ไม่มีผู้เรียกใน src/app / src/components: confirmAgentBooking myMoney (A2.1) · recordAgencyRemittance prepareAgencyConfirm confirmAgencyHoldInTx agentMoneyFactsOf (R-a) — ตัวควบคุม: regex จับตัวอย่าง", () => {
    const RE = /\b(confirmAgentBooking|myMoney|recordAgencyRemittance|prepareAgencyConfirm|confirmAgencyHoldInTx|agentMoneyFactsOf)\b/; ok(RE.test("await recordAgencyRemittance(ctx)") && !RE.test("recordAgencyRemittanceAction"), "ตัวควบคุม regex");
    const bad = [...srcFiles("src/app"), ...srcFiles("src/components")].filter((f) => RE.test(src(f))); ok(bad.length === 0, `ผู้เรียก: ${bad.slice(0, 5).join(", ")}`);
  });
  await st("S-5", "[code] R-a fitness กัดจริง: สำเนาไฟล์ที่ commit (git archive · node_modules ลิงก์) ⇒ fitness exit 0 · + ไฟล์ทดลองใน src/lib/modules/agency/agent-book-qcprobe.ts (ที่อนุญาต) อ้าง recordAgencyRemittance ⇒ ยัง exit 0 · + ไฟล์ทดลอง src/app/qc-a15d-probe.ts อ้าง recordAgencyRemittance ⇒ exit ≠ 0 และบรรทัด ❌ ชี้ไฟล์ทดลอง · ตัวควบคุม 57/57 มี ✅ F18.3 · ไฟล์ทดลองใน src/app ⇒ ❌ F18.3 (ORACLE-EDIT A1.5a3b รอบ 1) (ทดสอบเฉพาะสิ่งที่ commit แล้ว)", () => {
    const dir = `/tmp/a15d-fit-${STAMP}`;
    const sh = (cmd: string) => { try { return { code: 0, out: execFileSync("bash", ["-c", cmd], { cwd: dir, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 900_000, stdio: ["ignore", "pipe", "pipe"] }) }; } catch (e) { const x = e as { status?: number; stdout?: string }; return { code: x.status ?? 1, out: String(x.stdout ?? "") }; } };
    const put = (rel: string, body: string) => execFileSync("bash", ["-c", `mkdir -p "$(dirname ${dir}/${rel})" && cat > ${dir}/${rel} <<'X'\n${body}\nX`], { stdio: "ignore" });
    try {
      execFileSync("bash", ["-c", `mkdir -p ${dir} && git -C ${ROOT} archive HEAD | tar -x -C ${dir} && ln -s ${ROOT}/node_modules ${dir}/node_modules`], { stdio: "ignore" });
      const ctl = sh("node_modules/.bin/tsx scripts/fitness.mts"); ok(ctl.code === 0, `ตัวควบคุม (สำเนาไม่มีไฟล์ทดลอง) fitness ไม่เขียว: exit ${ctl.code} ${ctl.out.split("\n").filter((l) => /❌/.test(l)).join(" | ").slice(0, 240)}`);
      put("src/lib/modules/agency/agent-book-qcprobe.ts", `import { recordAgencyRemittance } from "@/lib/modules/trips";\nexport const qcA15dOk = recordAgencyRemittance;`);
      const okp = sh("node_modules/.bin/tsx scripts/fitness.mts");
      put("src/app/qc-a15d-probe.ts", `import { recordAgencyRemittance } from "@/lib/modules/trips";\nexport const qcA15dBad = recordAgencyRemittance;`);
      const bad = sh("node_modules/.bin/tsx scripts/fitness.mts"); const hit = bad.out.split("\n").filter((l) => /❌/.test(l));
      INFO.push(`S-5: สำเนา ⇒ exit ${ctl.code} · ไฟล์ทดลองที่อนุญาต ⇒ exit ${okp.code} · ไฟล์ทดลองใน src/app ⇒ exit ${bad.code} · ${hit.map((l) => l.trim().slice(0, 80)).join(" | ").slice(0, 300)}`);
      /* ORACLE-EDIT A1.6 (F18.4 เพิ่มข้อ fitness 57 → 58): ไม่ตรึงจำนวน — ผ่านครบทุกข้อ (n/n) */ ok(/\b(\d+)\/\1\b/.test(ctl.out) && !/❌/.test(ctl.out) && /✅ \[F18\.3\]/.test(ctl.out), `ตัวควบคุม: fitness ต้องผ่านครบ (n/n) และมี F18.3 (${ctl.out.split("\n").filter((l) => /ผ่าน|F18/.test(l)).join(" | ").slice(0, 200)})`); ok(/❌ \[F18\.3\]/.test(bad.out), "F18.3 ไม่กัด");
      ok(okp.code === 0, `ไฟล์ทดลองในที่อนุญาตถูกจับ: ${okp.out.split("\n").filter((l) => /❌/.test(l)).join(" | ").slice(0, 200)}`);
      ok(bad.code !== 0 && bad.out.includes("qc-a15d-probe"), `${NB}: fitness ไม่กัดการอ้าง recordAgencyRemittance จาก src/app (exit ${bad.code})`);
    } finally { execFileSync("bash", ["-c", `rm -rf -- ${dir}`], { stdio: "ignore" }); }
  });
  await st("S-6", "[code] R-b: แกน trips/agency-booking.ts ไม่มีสตริง action 'agency.booking.confirm' (เจ้าของแถว audit = agent-book.ts) · agent-book.ts มี 'agency.booking.confirm'", () => {
    const b = src(BOOK); ok(b, `${NB}: ไม่มี ${BOOK}`); ok(/agency\.booking\.confirm/.test(b), "agent-book ไม่มี audit agency.booking.confirm");
    ok(!/agency\.booking\.confirm\b/.test(src(TM + "agency-booking.ts")), "แกน agency-booking.ts ยังเขียน audit ชื่อเดียวกัน (R-b)");
  });
  await st("S-7", "[code] R-a: trips/money-actions.ts มี action รับยอดส่งของเอเจนซี่ ที่ assertCan ทั้ง trips.payment.record และ agency.money.receive ก่อนเรียก recordAgencyRemittance", () => {
    const n = remitActionName(); ok(n, `${NB}: ไม่มี action รับยอดส่ง`); const s0 = src(TM + "money-actions.ts");
    const i0 = s0.search(new RegExp(`export\\s+async\\s+function\\s+${n}\\b`)); const i1 = s0.slice(i0 + 10).search(/\nexport\s/); const body = i1 < 0 ? s0.slice(i0) : s0.slice(i0, i0 + 10 + i1);
    const a = body.indexOf("trips.payment.record"), m = body.indexOf("agency.money.receive"), c = body.lastIndexOf("recordAgencyRemittance("); /* ORACLE-EDIT A1.5a3b รอบ 1 (ผู้สร้าง O-1 · จริง): เดิม indexOf ชนชื่อ action เอง */ ok(a >= 0 && m >= 0 && c > Math.max(a, m), `ด่านสิทธิ์ก่อนเรียก: ${fmt([a, m, c])}`);
  });

  // ═══════════════ RD ตัวอ่านของร้าน ═══════════════
  section("RD", "ตัวอ่านของร้าน: การจองเอเจนซี่ CONFIRMED = เอเจนซี่เก็บ · ค้างลูกค้า 0 · ไม่มีงวด — ตัวควบคุมการจองตรงในรอบเดียวกันทุกข้อ");
  const RD: { dep: string; ag: string; dir: string; payable: number } = { dep: "", ag: "", dir: "", payable: 0 };
  const needRD = () => ok(RD.ag && RD.dir, `ฟิกซ์เจอร์ RD ยังไม่พร้อม (RD-1) ${setupErr}`);
  await st("RD-1", "[service] ฟิกซ์เจอร์ตัวอ่าน: รอบเดียว — การจองเอเจนซี่ CONFIRMED (แกน a3 prepare + confirm · RDA CREDIT) + การจองตรง CONFIRMED (bookTripsNow PAY_LATER)", async () => {
    needA3(); const d = await mkDep(); const h = await fxHold(d, ACC.RDA); const v = V(await confirmFull(ACC.RDA, h), "ยืนยันเอเจนซี่ (แกน)"); eq(v.status, "CONFIRMED", "สถานะ");
    const dir = await mkDirect(d); RD.dep = d; RD.ag = String(v.bookingId); RD.dir = dir;
    RD.payable = Number(V(await call(T("tripMoneySummary"), staffCtx(), { bookingId: dir }), "สรุปเงินการจองตรง").payableSatang); ok(RD.payable > 0, "payable ของการจองตรง");
  });
  await st("RD-12", "[service] R-b: แกน a3 (prepare + confirmAgencyHoldInTx ตรง ไม่ผ่านทางเข้า) ไม่เขียน audit action agency.booking.confirm ของการจอง RD-1 (0 แถว — เจ้าของแถว = ทางเข้า agent-book.ts)", async () => {
    needRD(); const a = await auditsOf("agency.booking.confirm", RD.ag); eq(a.length, 0, `R-b: แกนเขียน audit agency.booking.confirm (actorId ${fmt(a.map((x) => x.actorId))})`);
  });
  await st("RD-2", "[service] tripMoneySummary (ลิ้นชัก/สรุปเงิน · money.ts duesView+outstanding): เอเจนซี่ ⇒ outstandingSatang 0 · dues [] · ตัวควบคุมการจองตรง ⇒ outstanding = payable · paid 0 · Σ งวด = payable", async () => rd(TM + "money.ts", async () => {
    needRD(); const a = V(await call(T("tripMoneySummary"), staffCtx(), { bookingId: RD.ag }), "เอเจนซี่"), d = V(await call(T("tripMoneySummary"), staffCtx(), { bookingId: RD.dir }), "ตรง");
    eq([d.outstandingSatang, d.paidSatang, asArr(d.dues).reduce((s, x) => s + Number(x.amountSatang), 0)], [RD.payable, 0, RD.payable], "ตัวควบคุมการจองตรง");
    eq([a.outstandingSatang, asArr(a.dues).length], [0, 0], "เอเจนซี่");
  }));
  await st("RD-3", "[service] listTripDues: เอเจนซี่ ⇒ items [] · การจองตรง ⇒ งวด Σ = payable · tripPaymentIntent: เอเจนซี่ ⇒ ปฏิเสธ (เดิม)", async () => rd(TM + "money.ts", async () => {
    needRD(); const d = V(await call(T("listTripDues"), staffCtx(), { bookingId: RD.dir }), "ตรง"); eq(asArr(d.items).reduce((s, x) => s + Number(x.amountSatang), 0), RD.payable, "ตัวควบคุม");
    ok((await call(T("tripPaymentIntent"), staffCtx(), { bookingId: RD.ag })).ok !== true, "intent เอเจนซี่ต้องปฏิเสธ");
    const a = await call(T("listTripDues"), staffCtx(), { bookingId: RD.ag }); eq([a.ok, asArr(R(a.value).items).length], [true, 0], `เอเจนซี่ ${fmt(a).slice(0, 160)}`);
  }));
  await st("RD-4", "[service] ลิ้นชักการจอง loadBookingDetailVM: เอเจนซี่ ⇒ ทุก outstandingSatang ใน VM = 0 · dues [] · การจองตรง ⇒ outstandingSatang = payable · มีงวด", async () => rd(TM + "money.ts", async () => {
    needRD(); const f = fn(SCRN, "loadBookingDetailVM", "booking-screens");
    const a = R(await f(tc(), { unitId: uA, bookingId: RD.ag }, { now: NOW })), d = R(await f(tc(), { unitId: uA, bookingId: RD.dir }, { now: NOW })); ok(a.ok === true && d.ok === true, `VM: ${fmt(a).slice(0, 120)} ${fmt(d).slice(0, 120)}`);
    const dd = deepVals(d.vm, "dues").flatMap((x) => asArr(x)); ok(deepVals(d.vm, "outstandingSatang").includes(RD.payable) && dd.length > 0, `ตัวควบคุม: ${fmt(deepVals(d.vm, "outstandingSatang"))}`);
    eq([[...new Set(deepVals(a.vm, "outstandingSatang").filter((x) => typeof x === "number"))], deepVals(a.vm, "dues").flatMap((x) => asArr(x)).length], [[0], 0], "เอเจนซี่");
  }));
  await st("RD-5", "[service] รายการการจอง loadBookingListVM (dep = รอบ): แถวเอเจนซี่ outstandingSatang 0 · แถวการจองตรง = payable (booking-screens.ts :428)", async () => rd(TM + "booking-screens.ts", async () => {
    needRD(); const r = R(await fn(SCRN, "loadBookingListVM", "booking-screens")(tc(), { unitId: uA, dep: RD.dep }, { now: NOW })); ok(r.ok === true, `list: ${fmt(r).slice(0, 160)}`);
    const row = (id: string) => findObjs(r.vm, (o) => (o.bookingId === id || o.id === id) && "outstandingSatang" in o)[0];
    ok(row(RD.dir) && row(RD.ag), `ไม่พบแถว: ${fmt(findObjs(r.vm, (o) => "outstandingSatang" in o).map((o) => o.bookingId ?? o.id))}`);
    eq([row(RD.dir)?.outstandingSatang, row(RD.ag)?.outstandingSatang], [RD.payable, 0], "ค้างต่อแถว");
  }));
  await st("RD-6", "[service] manifest loadManifestVM: แถวเอเจนซี่ outstandingSatang 0 · แถวตรง = payable · ยอดรวม outstandingSatang = payable ของการจองตรงอย่างเดียว · agentCollectBookings 1 · CSV ส่งออกได้ มีรหัสการจองทั้งสอง (CSV ไม่มีคอลัมน์เงิน — จดไว้)", async () => rd(TM + "manifest.ts", async () => {
    needRD(); const r = R(await T("loadManifestVM")(tc(), { unitId: uA, departureId: RD.dep }, { now: NOW })); ok(r.ok === true, `manifest: ${fmt(r).slice(0, 160)}`);
    const row = (id: string) => findObjs(r.vm, (o) => o.bookingId === id && "outstandingSatang" in o)[0]; const tot = findObjs(r.vm, (o) => "agentCollectBookings" in o)[0] ?? {};
    eq([row(RD.dir)?.outstandingSatang, row(RD.ag)?.outstandingSatang, tot.outstandingSatang, tot.agentCollectBookings], [RD.payable, 0, RD.payable, 1], "manifest");
    const c = R(await fn(MANI, "exportManifestCsv", "manifest")(tc(), { unitId: uA, departureId: RD.dep }, { now: NOW })); ok(c.ok === true, `CSV: ${fmt(c).slice(0, 160)}`);
    const csv = String(R(c.value).csv ?? ""); ok([RD.ag, RD.dir].every((id) => csv.includes(String(R(row(id)).code ?? "@@"))), "CSV ไม่มีรหัสการจอง"); INFO.push("RD-6: CSV ของ manifest ไม่มีคอลัมน์เงิน (MANIFEST_CSV_COLUMNS) — 'CSV 0' ตรวจได้แค่ว่าใช้ VM เดียวกัน");
  }));
  await st("RD-7", "[pure] รายงาน bookingMoneyOf (report-core :91): เอเจนซี่ NO_SHOW paid 0 ⇒ LIVE ยอดขายเต็ม 700,000 · ส่งผ่าน 120,000 · noShowUnpaid false · ค้าง 0 · ตัวควบคุม: การจองตรง NO_SHOW paid 0 ⇒ ยอดขาย 0 · noShowUnpaid true (เท่าเดิม) · เอเจนซี่ CONFIRMED เท่าเดิม", async () => rd(TM + "report-core.ts", async () => {
    const f = fn(REPC, "bookingMoneyOf", "report-core");
    const base: Rec = { status: "NO_SHOW", collectMode: "AGENT", agentAccountId: "acc_qc", channel: "AGENT_PORTAL", seats: 2, payableSatang: 820_000, passThroughSatang: 120_000, vatSatang: 0, commissionSatang: 105_000, commissionVatSatang: 0, vatRegistered: false, paidSatang: 0, refundedSatang: 0, pendingRefund: false, retained: [] };
    const dir = R(f({ ...base, collectMode: "SHOP", agentAccountId: null, channel: "COUNTER", commissionSatang: 0 })); eq([dir.counted, dir.salesSatang, dir.passThroughSatang, dir.noShowUnpaid], ["LIVE", 0, 0, true], "ตัวควบคุมการจองตรง NO_SHOW");
    const cf = R(f({ ...base, status: "CONFIRMED" })); eq([cf.salesSatang, cf.outstandingSatang, cf.agentCollect], [700_000, 0, true], "เอเจนซี่ CONFIRMED (เดิม)");
    const ns = R(f(base)); eq([ns.counted, ns.salesSatang, ns.passThroughSatang, ns.noShowUnpaid, ns.outstandingSatang, ns.agentCollect], ["LIVE", 700_000, 120_000, false, 0, true], "เอเจนซี่ NO_SHOW");
  }));
  await st("RD-8", "[code+pure] ข้อความถึงลูกค้า (notify.ts :176 · OQ127/MINOR 8): token ⇒ null เมื่อเป็นการจองเอเจนซี่ (การจองตรงยังใช้ bookingPublicToken) · tripsMsgVars ลิงก์ว่าง ⇒ ไม่มีค่าใดมี URL / 'undefined' (th en) · ตัวควบคุม: ลิงก์จริงปรากฏในตัวแปร — การส่งจริงผ่านช่องทาง (LINE ตัวจำลอง) ไม่ได้ทดสอบ", async () => rd(TM + "notify.ts", async () => {
    const f = fn(NCORE, "tripsMsgVars", "notify-core");
    const fx = (link: string): Rec => ({ shopName: "ร้านคิวซี", code: "TR-QC-1", productTitle: "ทริปทดสอบ", meetingPoint: null, travelDate: "2027-03-10", tz: "Asia/Bangkok", link, pickup: null, outstandingSatang: null, dueAt: null });
    for (const L of ["th", "en"]) { const v = JSON.stringify(f(fx(""), L)); ok(!/undefined|https?:|\/my\//.test(v), `ลิงก์ว่าง ${L}: ${v.slice(0, 200)}`); ok(JSON.stringify(f(fx("https://qc.invalid/book/x/my/t"), L)).includes("https://qc.invalid/book/x/my/t"), `ตัวควบคุม ${L}`); }
    const s0 = src(TM + "notify.ts"); ok(/\w+\([^)]*\)\s*\?\s*null\s*:\s*bookingPublicToken\(/.test(s0), "notify.ts: token ไม่ตัดสำหรับการจองเอเจนซี่"); /* ORACLE-EDIT A1.5a3b รอบ 1: ไม่ผูกชื่อฟังก์ชันตัดสิน (ผู้สร้างเปลี่ยนชื่อระหว่างรัน) */
  }));
  await st("RD-13", "[service] (ข) มติผู้คุมรอบนี้: การจองเอเจนซี่ที่ร้านเก็บเงินเอง (collectMode SHOP + agentAccountId · ทางจริงยังสร้างไม่ได้ — A18 ปฏิเสธที่ prepare ⇒ ฟิกซ์เจอร์ = การจองตรงจริง + ตั้ง agentAccountId) ⇒ ทุกตัวอ่านยังแสดงยอดค้าง/งวดของลูกค้า: tripMoneySummary · listTripDues · ลิ้นชัก · รายการ · manifest = payable (เฉพาะ collectMode AGENT ที่เป็น 0)", async () => { // ORACLE-EDIT A1.5a3b รอบ 1
    const d = await mkDep(); const id = await mkDirect(d); await q(`UPDATE "TripBooking" SET "agentAccountId" = $2 WHERE id = $1`, [id, ACC.OTHB]); const b0 = await bk(id); eq([b0.collectMode, b0.agentAccountId], ["SHOP", ACC.OTHB], "ฟิกซ์เจอร์");
    const P = Number(V(await call(T("tripMoneySummary"), staffCtx(), { bookingId: id }), "สรุปเงิน").payableSatang); const bad: string[] = [];
    const sm = V(await call(T("tripMoneySummary"), staffCtx(), { bookingId: id }), "สรุปเงิน"); if (sm.outstandingSatang !== P || asArr(sm.dues).length === 0) bad.push(`tripMoneySummary ${fmt([sm.outstandingSatang, asArr(sm.dues).length])}`);
    const du = await call(T("listTripDues"), staffCtx(), { bookingId: id }); if (asArr(R(du.value).items).reduce((x, y) => x + Number(y.amountSatang), 0) !== P) bad.push(`listTripDues ${fmt(du).slice(0, 80)}`);
    const dv = R(await fn(SCRN, "loadBookingDetailVM", "booking-screens")(tc(), { unitId: uA, bookingId: id }, { now: NOW })); if (!deepVals(dv.vm, "outstandingSatang").includes(P)) bad.push(`ลิ้นชัก ${fmt(deepVals(dv.vm, "outstandingSatang"))}`);
    const lv = R(await fn(SCRN, "loadBookingListVM", "booking-screens")(tc(), { unitId: uA, dep: d }, { now: NOW })); const lr = findObjs(lv.vm, (o) => (o.bookingId === id || o.id === id) && "outstandingSatang" in o)[0]; if (lr?.outstandingSatang !== P) bad.push(`รายการ ${fmt(lr?.outstandingSatang)}`);
    const mv = R(await T("loadManifestVM")(tc(), { unitId: uA, departureId: d }, { now: NOW })); const mr = findObjs(mv.vm, (o) => o.bookingId === id && "outstandingSatang" in o)[0]; const mt = findObjs(mv.vm, (o) => "agentCollectBookings" in o)[0] ?? {};
    if (mr?.outstandingSatang !== P || mt.outstandingSatang !== P) bad.push(`manifest แถว ${fmt(mr?.outstandingSatang)} รวม ${fmt(mt.outstandingSatang)}`);
    ok(P > 0 && bad.length === 0, `ยอดค้างของลูกค้าถูกซ่อน (P ${P}): ${bad.join(" · ")}`);
  });
  const RDC: { dep: string; ag: string; dir: string; ctl: string } = { dep: "", ag: "", dir: "", ctl: "" };
  const cancelDep = async (dep: string, n: number) => call(T("cancelDepartureWithBookings"), { tenantId: tA, actorUserId: USR.oa }, { unitId: uA, departureId: dep, expectedVersion: Number((await depRow(dep)).version), kind: "EXTERNAL", reason: "คลื่นลมแรง", confirmBookings: n, idempotencyKey: key("cd") }, { now: NOW });
  const summaryOf = async (dep: string): Promise<Rec> => { const td = DBI.mod?.tenantDb as AnyFn; return R(await fn(CDEP, "departureCancelSummaryOf", "cancel-departure")(td({ tenantId: tA, unitId: uA }), { tenantId: tA, unitId: uA }, dep, NOW)); };
  await st("RD-9", "[service] การ์ดรอบก่อนยกเลิก departureCancelSummaryOf: รอบที่มีเอเจนซี่ (แกน) + ตรง ⇒ confirm.agencyRemitSatang 718,150 · bookings 2 · agency 1 · ตัวควบคุม: รอบตรงล้วน ⇒ bookings 1 · agency 0 · heldSatang 0 · agencyRemitSatang 0/ไม่มี", async () => rd(TM + "cancel-departure.ts", async () => {
    needA3(); const d = await mkDep(); const h = await fxHold(d, ACC.RDA); RDC.ag = String(V(await confirmFull(ACC.RDA, h), "เอเจนซี่").bookingId); RDC.dir = await mkDirect(d); RDC.dep = d;
    RDC.ctl = await mkDep(); await mkDirect(RDC.ctl);
    const c0 = R((await summaryOf(RDC.ctl)).confirm); eq([c0.bookings, c0.agency, c0.heldSatang, c0.agencyRemitSatang ?? 0], [1, 0, 0, 0], "ตัวควบคุมรอบตรงล้วน");
    const c = R((await summaryOf(d)).confirm); eq([c.bookings, c.agency, c.agencyRemitSatang], [2, 1, R0], "รอบมีเอเจนซี่");
  }));
  await st("RD-10", "[service] ยกเลิกรอบ ⇒ event cancel_choice_offered ของเอเจนซี่มี agencyRemitSatang 718,150 · paidSatang 0 · ของการจองตรง: ช่องเท่าเดิม {bookingId departureId options recipient agentAccountId paidSatang decideBy} ไม่มี agencyRemitSatang", async () => rd(TM + "cancel-departure.ts", async () => {
    ok(RDC.ag, "RD-9 ยังไม่ผ่าน"); V(await cancelDep(RDC.dep, 2), "ยกเลิกรอบ"); V(await cancelDep(RDC.ctl, 1), "ยกเลิกรอบควบคุม");
    const of = (await q<{ payload: Rec }>(`SELECT payload FROM "OutboxEvent" WHERE "tenantId" = $1 AND type = 'trips.booking.cancel_choice_offered'`, [tA])).map((x) => R(x.payload));
    const a = of.find((p) => p.bookingId === RDC.ag) ?? {}, d = of.find((p) => p.bookingId === RDC.dir) ?? {};
    eq(Object.keys(d).sort(), ["agentAccountId", "bookingId", "decideBy", "departureId", "options", "paidSatang", "recipient"], "ตัวควบคุม: ช่องของการจองตรง");
    eq([a.agencyRemitSatang, a.paidSatang, a.recipient], [R0, 0, "AGENT"], "เอเจนซี่");
  }));
  await st("RD-11", "[service] การ์ดหลังยกเลิก: status.agencyLedgerSatang 718,150 · agencyHeld 1 · recon ไม่มี 718,150 (เงินลูกค้าไม่เปลี่ยน) · ตัวควบคุม: รอบตรงล้วน agencyLedgerSatang 0/ไม่มี · pending 1", async () => rd(TM + "cancel-departure.ts", async () => {
    ok(RDC.ag, "RD-9 ยังไม่ผ่าน"); const s0 = R((await summaryOf(RDC.ctl)).status); eq([s0.pending, s0.agencyHeld, s0.agencyLedgerSatang ?? 0], [1, 0, 0], "ตัวควบคุม");
    const s = R((await summaryOf(RDC.dep)).status); INFO.push(`RD-11: recon ${fmt(s.recon).slice(0, 200)}`);
    eq([s.agencyHeld, s.pending, s.agencyLedgerSatang], [1, 1, R0], "การ์ด"); ok(!JSON.stringify(s.recon ?? {}).includes(String(R0)), "recon นับยอดเอเจนซี่");
  }));

  // ═══════════════ E ทางเข้าเอเจนซี่: confirmAgentBooking ═══════════════
  section("E", "agency/agent-book.ts confirmAgentBooking: ผู้กระทำ · บทบาท · ขอบเขต · กันซ้ำ · rate limit · ผล/ข้อความ · PDPA · 3 วิธีจ่าย §4.4");
  const E: Rec = {};
  const noWrite = async (acc: string, hold: string, f: () => Promise<void>) => { const s0 = await snapAcc(acc, hold); await f(); eq(await snapAcc(acc, hold), s0, "ไม่เขียน"); };
  await st("E-1", "[service] CREDIT (§4.4 ก): SALES ของ CRB (ยอด 8,630,000 · วงเงิน 15,000,000) ⇒ ok · status CONFIRMED · payMethod CREDIT · remitSatang 718,150 · creditLeftSatang 5,651,850 · warning null · duplicated false · สมุด 4 แถว Σ 718,150 · หัวสมุด 9,348,150 · hold CONVERTED · การจอง agentAccountId CRB channel AGENT_PORTAL", async () => {
    needE(); const d = await mkDep(); const h = await fxHold(d, ACC.CRB); const v = vE(await ce("CRB", h), "ยืนยัน");
    eq([v.status, v.payMethod, v.remitSatang, v.creditLeftSatang, v.warning ?? null, v.duplicated], ["CONFIRMED", "CREDIT", R0, 5_651_850, null, false], "ผล");
    const b = await bk(String(v.bookingId)); const rows = await ledgerOf(b.id as string);
    eq([rows.length, rows.reduce((s, r) => s + Number(r.amountSatang), 0), (await headOf(ACC.CRB))?.b, (await holdRow(h)).status, b.agentAccountId, b.channel], [4, R0, "9348150", "CONVERTED", ACC.CRB, "AGENT_PORTAL"], "ฐาน");
    E.crb = v.bookingId; E.crbHold = h;
  });
  await st("E-2", "[service] R-b: audit agency.booking.confirm ของการจอง E-1 = 1 แถวพอดี · actorType SYSTEM · actorId = AgentAccountMember.id ของผู้ใช้ · after มี bookingId holdId status remitSatang warning · ไม่มีข้อมูลบุคคล", async () => {
    ok(E.crb, `${NB}: E-1 ยังไม่ผ่าน`); const a = await auditsOf("agency.booking.confirm", String(E.crb)); eq(a.length, 1, "จำนวนแถว");
    const r = a[0] ?? {}; const af = R(r.after); eq([r.actorType, r.actorId, af.bookingId, af.holdId, af.status, af.remitSatang, af.warning ?? null], ["SYSTEM", AGU.CRB?.memberId, E.crb, E.crbHold, "CONFIRMED", R0, null], "แถว");
    ok(!PII.test(JSON.stringify(r)), "audit มีข้อมูลบุคคล");
  });
  await st("E-3", "[service] myMoney (SALES ของ CRB หลัง E-1) ⇒ method CREDIT · balanceSatang 9,348,150 · creditLimitSatang 15,000,000 · creditLeftSatang 5,651,850 · overdue false · ช่องไม่มีของภายในร้าน", async () => {
    needM(); ok(E.crb, `${NB}: E-1 ยังไม่ผ่าน`); const v = vE(await mm("CRB"), "myMoney");
    eq([v.method, v.balanceSatang, v.creditLimitSatang, v.creditLeftSatang, v.overdue], ["CREDIT", 9_348_150, L0, 5_651_850, false], "ยอด"); eq(deepKeys(v).filter((k0) => SHOP_INTERNAL.test(k0)), [], "ช่องภายในร้าน");
    INFO.push(`E-3: รูปเรียก ${MM_SHAPE}`);
  });
  await st("E-4", "[service] WALLET (§4.4 ข): WAB ยอด −1,000,000 ⇒ CONFIRMED · payMethod WALLET · หัวสมุด −281,850 · สมุด 4 แถว", async () => {
    needE(); const d = await mkDep(); const h = await fxHold(d, ACC.WAB); const v = vE(await ce("WAB", h), "ยืนยัน");
    eq([v.status, v.payMethod, v.remitSatang, (await headOf(ACC.WAB))?.b, (await ledgerOf(String(v.bookingId))).length], ["CONFIRMED", "WALLET", R0, "-281850", 4], "ผล");
  });
  await st("E-5", "[service] PAY_NOW (§4.4 ค): PNA ⇒ status HOLD · payMethod PAY_NOW · remitSatang 718,150 · holdExpiresAt = expiresAt ของ hold · ไม่มีแถวสมุด", async () => {
    needE(); const d = await mkDep(); const h = await fxHold(d, ACC.PNA); const exp = new Date((await holdRow(h)).expiresAt as Date | string).toISOString(); /* ORACLE-EDIT A1.5a3b รอบ 1 (ผู้สร้าง O-2 · จริง): String(Date) ตัดมิลลิวินาที */ const v = vE(await ce("PNA", h), "ยืนยัน");
    eq([v.status, v.payMethod, v.remitSatang, v.holdExpiresAt ? new Date(String(v.holdExpiresAt)).toISOString() : null, (await rowsOf(ACC.PNA)).length], ["HOLD", "PAY_NOW", R0, exp, 0], "ผล"); E.pn = v.bookingId;
  });
  await st("E-6", "[service] กันซ้ำ (R-c): คีย์เดิมเนื้อเดิมซ้ำ (เตรียมใหม่ทุกครั้ง) ⇒ bookingId เดิม duplicated true · ไม่มีแถวสมุด/คอมฯ/audit เพิ่ม · คีย์เดิม ×5 พร้อมกันบน hold ใหม่ ⇒ การจอง 1 · audit 1 · สมุด 4 · ไม่มี throw/40P01", async () => {
    needE(); const d = await mkDep(); const h = await fxHold(d, ACC.IDB); const k = key("e6"); const v1 = vE(await ce("IDB", h, { idempotencyKey: k }), "แรก"); const n0 = (await rowsOf(ACC.IDB)).length;
    const v2 = vE(await ce("IDB", h, { idempotencyKey: k }), "ซ้ำ"); eq([v2.bookingId, v2.duplicated, (await rowsOf(ACC.IDB)).length, (await auditsOf("agency.booking.confirm", String(v1.bookingId))).length], [v1.bookingId, true, n0, 1], "ซ้ำ");
    const h2 = await fxHold(d, ACC.IDB); const k2 = key("e6b"); const rs = await withTimer(Promise.all(Array.from({ length: 5 }, () => ce("IDB", h2, { idempotencyKey: k2 }))), 180_000, "E-6");
    ok(rs.every((r) => r.ok === true), `ผล: ${fmt(rs.filter((r) => r.ok !== true).slice(0, 2))}`); const ids = [...new Set(rs.map((r) => String(valOf(r).bookingId)))]; eq(ids.length, 1, "การจอง");
    eq([(await ledgerOf(ids[0]!)).length, (await auditsOf("agency.booking.confirm", ids[0]!)).length, rs.filter((r) => valOf(r).duplicated === false).length], [4, 1, 1], "ฐาน");
  });
  await st("E-7", "[service] คีย์เดิมกับคนละ hold ⇒ IDEMPOTENCY_CONFLICT (AgencyFail ไม่ throw) ไม่เขียน", async () => {
    needE(); const d = await mkDep(); const h1 = await fxHold(d, ACC.IDB), h2 = await fxHold(d, ACC.IDB); const k = key("e7"); vE(await ce("IDB", h1, { idempotencyKey: k }), "แรก");
    await noWrite(ACC.IDB, h2, async () => { codeR(await ce("IDB", h2, { idempotencyKey: k }), "IDEMPOTENCY_CONFLICT", "คนละ hold"); });
  });
  await st("E-8", "[service] บทบาท: ACCOUNTING ของ CRB ⇒ FORBIDDEN ไม่เขียน (ยืนยันไม่ได้) · myMoney ของ ACCOUNTING ⇒ ok ยอดเดียวกับ SALES · OWNER และ ADMIN ยืนยันได้", async () => {
    needE(); needM(); const d = await mkDep(); const h = await fxHold(d, ACC.CRB);
    await noWrite(ACC.CRB, h, async () => { codeR(await ce("CRB:acct", h), "FORBIDDEN", "ACCOUNTING"); });
    const s = vE(await mm("CRB"), "SALES"), a = vE(await mm("CRB:acct", ACC.CRB), "ACCOUNTING"); eq([a.method, a.balanceSatang, a.creditLeftSatang], [s.method, s.balanceSatang, s.creditLeftSatang], "ACCOUNTING ดูเงินได้");
    eq(vE(await ce("CRB:own", h), "OWNER").status, "CONFIRMED", "OWNER"); const h2 = await fxHold(d, ACC.CRB); eq(vE(await ce("CRB:adm", h2), "ADMIN").status, "CONFIRMED", "ADMIN");
  });
  await st("E-9", "[service] ขอบเขต ⇒ ผลเดียวทุกไบต์ (เหมือนไม่มีจริง · NOT_FOUND): hold ของเอเจนซี่อื่น · hold ของร้าน B · hold ของบัญชีตัวเองบนหน่วยนอก unitIds · id ที่ไม่มี · ผู้ใช้ไม่ active · ACCOUNTING กับ hold หน่วยนอก (หน่วยก่อนบทบาท) — ไม่เขียน", async () => {
    needE(); const d = await mkDep(), dB = await mkDep("B"), d2 = await mkDep("A2"); const hO = await fxHold(d, ACC.OTHB), hB = await fxHold(dB, ACC.BBB), hU = await fxHold(d2, ACC.CRB); const k = key("e9");
    const rs = [await ce("CRB", hO, { idempotencyKey: k }), await ce("CRB", hB, { idempotencyKey: k }), await ce("CRB", hU, { idempotencyKey: k }), await ce("CRB", rid("hghost"), { idempotencyKey: k }), await ce("CRB:off", hO, { idempotencyKey: k }), await ce("CRB:acct", hU, { idempotencyKey: k })];
    codeR(rs[0]!, "NOT_FOUND", "เอเจนซี่อื่น"); eq(new Set(rs.map((r) => JSON.stringify(r))).size, 1, `ผลต่างกัน: ${rs.map((r) => fmt(r).slice(0, 70)).join(" | ")}`);
    eq([(await holdRow(hO)).status, (await holdRow(hB)).status, (await holdRow(hU)).status], ["ACTIVE", "ACTIVE", "ACTIVE"], "ไม่เขียน");
  });
  await st("E-10", "[service] ผู้กระทำผิดรูป ⇒ NOT_FOUND ข้อความเดียวกับ E-9: {} · agentUserId ที่ไม่มี · มีช่องเกิน · null", async () => {
    needE(); const d = await mkDep(); const h = await fxHold(d, ACC.CRB); const k = key("e10"); const ref = await ce("CRB", rid("hghost"), { idempotencyKey: k });
    const rs = [await ce("", h, { idempotencyKey: k }, {}), await ce("", h, { idempotencyKey: k }, { agentUserId: rid("aguX") }), await ce("", h, { idempotencyKey: k }, { agentUserId: AGU.CRB?.userId, x: 1 }), await call(AS("confirmAgentBooking"), null, confirmIn(h, { idempotencyKey: k }), { now: new Date() })];
    eq(rs.map((r) => JSON.stringify(r)), rs.map(() => JSON.stringify(ref)), "ผลเดียว"); eq((await holdRow(h)).status, "ACTIVE", "ไม่เขียน");
  });
  await st("E-11", "[service] บัญชีถูกระงับ (SUSPENDED) ⇒ ปฏิเสธ AGENT_SUSPENDED (AgencyFail ไม่ throw) ไม่เขียน · กลับ ACTIVE ⇒ ยืนยันได้ (ตัวควบคุม)", async () => {
    needE(); const d = await mkDep(); const h = await fxHold(d, ACC.SUB); await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED', "suspendedAt" = now() WHERE id = $1`, [ACC.SUB]);
    try { await noWrite(ACC.SUB, h, async () => { const r = await ce("SUB", h); codeR(r, ["AGENT_SUSPENDED", "FORBIDDEN", "NOT_FOUND"], "ระงับ"); INFO.push(`E-11: บัญชีระงับ ⇒ ${String(r.code)} ${String(reasonOf(r) ?? "")}`); ok(r.code === "AGENT_SUSPENDED", `รหัสต้อง AGENT_SUSPENDED (ข้อถาม Q2) ได้ ${String(r.code)}`); }); }
    finally { await q(`UPDATE "AgentAccount" SET status = 'ACTIVE', "suspendedAt" = NULL WHERE id = $1`, [ACC.SUB]); }
    eq(vE(await ce("SUB", h), "หลังกลับ ACTIVE").status, "CONFIRMED", "ตัวควบคุม");
  });
  await st("E-12", "[service] rate limit: ถัง agency:confirm:<tenant>:<RLB> ครบ 120 ในหน้าต่าง ⇒ RATE_LIMITED ไม่เขียน · บัญชีอื่น (RL2) ไม่กระทบ · ล้างถัง ⇒ ได้", async () => {
    needE(); const d = await mkDep(); const h = await fxHold(d, ACC.RLB), h2 = await fxHold(d, ACC.RL2);
    await q(`INSERT INTO "ChatRateBucket" (id, key, count, "windowStart", "createdAt", "updatedAt") VALUES ($1, $2, 120, $3, now(), now())`, [rid("rb"), `agency:confirm:${tA}:${ACC.RLB}`, new Date()]);
    try { await noWrite(ACC.RLB, h, async () => { codeR(await ce("RLB", h), "RATE_LIMITED", "เต็มถัง"); }); eq(vE(await ce("RL2", h2), "บัญชีอื่น").status, "CONFIRMED", "RL2"); }
    finally { await q(`DELETE FROM "ChatRateBucket" WHERE key = $1`, [`agency:confirm:${tA}:${ACC.RLB}`]); }
    eq(vE(await ce("RLB", h), "หลังล้าง").status, "CONFIRMED", "หลังล้างถัง");
  });
  await st("E-13", "[service] ผล/ข้อความ (AgencyFail ไม่ throw): BLKB (14,500,000 · BLOCK_NEW) ⇒ CREDIT_LIMIT ข้อความไทยตรงตาราง a3 · expectedRemit 718,149 ⇒ PRICE_CHANGED · ทุกผลมี message ไทยไม่ว่าง · ไม่เขียน", async () => {
    needE(); const d = await mkDep(); const h = await fxHold(d, ACC.BLKB), h2 = await fxHold(d, ACC.CRB);
    await noWrite(ACC.BLKB, h, async () => { const r = await ce("BLKB", h); codeR(r, "CREDIT_LIMIT", "วงเงิน"); eq([r.message, r.thrown ?? false], [MSG_A3.CREDIT_LIMIT, false], "ข้อความ"); });
    await noWrite(ACC.CRB, h2, async () => { const r = await ce("CRB", h2, { expectedRemitSatang: R0 - 1 }); codeR(r, "PRICE_CHANGED", "ราคาเปลี่ยน"); ok(typeof r.message === "string" && /[฀-๿]/.test(String(r.message)), `ข้อความ ${fmt(r)}`); });
  });
  await st("E-14", "[service] รูปอินพุต strict: ช่องเกิน ⇒ VALIDATION · ไม่มี idempotencyKey ⇒ VALIDATION · channel AGENT_LINK ⇒ การจอง channel AGENT_LINK · channel COUNTER ⇒ VALIDATION — ที่ปฏิเสธไม่เขียน", async () => {
    needE(); const d = await mkDep(); const h = await fxHold(d, ACC.CRB);
    await noWrite(ACC.CRB, h, async () => {
      codeR(await ce("CRB", h, { foo: 1 }), "VALIDATION", "ช่องเกิน"); const noKey = confirmIn(h); delete noKey.idempotencyKey;
      codeR(await call(AS("confirmAgentBooking"), actor("CRB"), noKey, { now: new Date() }), "VALIDATION", "ไม่มีคีย์"); codeR(await ce("CRB", h, { channel: "COUNTER" }), "VALIDATION", "ช่องทางร้าน");
    });
    const v = vE(await ce("CRB", h, { channel: "AGENT_LINK" }), "AGENT_LINK"); eq((await bk(String(v.bookingId))).channel, "AGENT_LINK", "ช่องทาง");
  });
  await st("E-15", "[service] PDPA ของสิ่งที่เอเจนซี่เห็น: ผลยืนยัน (ok/ซ้ำ) ไม่มีชื่อ/เบอร์/อีเมลผู้จอง · ไม่มีช่องภายในร้าน (netToShop · cost · snapshot · tenantId · partyId · gross/discount) · ผลปฏิเสธไม่บอกว่ามี hold ของคนอื่น (E-9)", async () => {
    needE(); const d = await mkDep(); const h = await fxHold(d, ACC.CRB); const k = key("e15"); const a = await ce("CRB", h, { idempotencyKey: k }), b = await ce("CRB", h, { idempotencyKey: k });
    for (const r of [a, b]) { ok(r.ok === true, fmt(r)); ok(!PII.test(JSON.stringify(r)), `มีข้อมูลบุคคล ${fmt(r)}`); eq(deepKeys(r).filter((k0) => SHOP_INTERNAL.test(k0)), [], "ช่องภายในร้าน"); }
  });
  await st("E-16", "[service] ปลายถึงปลายผ่านทางเข้าเอเจนซี่: placeAgentHold (โควตา 2 ที่ของ QTB) ⇒ HELD → confirmAgentBooking ⇒ CONFIRMED · โควตา used 2 held 0 · สมุด Σ 718,150", async () => {
    needE(); const d = await mkDep(); const al = await fxAllot(d, ACC.QTB, 2);
    const p = await call(AS("placeAgentHold"), actor("QTB"), { departureId: d, qty: 2, idempotencyKey: key("e16") }, { now: new Date() }); ok(p.ok === true && p.status === "HELD", `placeAgentHold: ${fmt(p)}`);
    const v = vE(await ce("QTB", String(p.holdId)), "ยืนยัน"); const a = (await q<Rec>(`SELECT used, held FROM "AgentAllotment" WHERE id = $1`, [al]))[0] ?? {};
    eq([v.status, a.used, a.held, (await ledgerOf(String(v.bookingId))).reduce((s, r) => s + Number(r.amountSatang), 0)], ["CONFIRMED", 2, 0, R0], "ผล");
  });

  /** ล็อกแถวรอบจากอีกธุรกรรมไว้ ms มิลลิวินาที ระหว่างที่ f ทำงาน */
  const withDepLock = async <X,>(dep: string, ms: number, f: () => Promise<X>): Promise<{ r: X; waited: number }> => {
    const c = await pool.connect(); try { await c.query("BEGIN"); await c.query(`SELECT 1 FROM "TripDeparture" WHERE id = $1 FOR UPDATE`, [dep]);
      const t0 = Date.now(); const p0 = f(); await sleep(ms); await c.query("COMMIT"); const r = await withTimer(p0, 120_000, "รอล็อก"); return { r, waited: Date.now() - t0 }; }
    catch (e) { await c.query("ROLLBACK").catch(() => undefined); throw e; } finally { c.release(); }
  };
  await st("E-17", "[service] (ก) hold หมดอายุระหว่างธุรกรรมยืนยันรอล็อก (นาฬิกาสด a3 r2): prepare ตอน hold ยังดี (หมดใน 5 วิ) → อีกธุรกรรมถือแถวรอบไว้เลยเวลาหมด (ไม่รันตัวกวาด) → confirmAgencyHoldInTx ⇒ ปฏิเสธด้วยรหัสหมดอายุ (HOLD_EXPIRED | HOLD_NOT_FOUND) · ไม่เขียน · รอล็อกจริง ≥ 6 วิ", async () => { // ORACLE-EDIT A1.5a3b รอบ 1
    needA3(); const d = await mkDep(); const h = await fxHold(d, ACC.MSGB, { expiresAt: new Date(Date.now() + 5_000) }); const p = V(await prep(ACC.MSGB, h, {}, { now: new Date() }), "prepare"); const s0 = await snapAcc(ACC.MSGB, h);
    const { r, waited } = await withDepLock(d, 7_000, () => confirmTx(p)); INFO.push(`E-17: รอ ${waited} ms ⇒ ${r.ok === true ? `CONFIRMED ${String(R(r.value).bookingId)}` : `${String(r.code)} ${String(reasonOf(r) ?? "")}`}`);
    ok(waited >= 6_000, `ไม่ได้รอล็อก (${waited} ms)`); codeR(r, ["HOLD_EXPIRED", "HOLD_NOT_FOUND"], "หมดอายุระหว่างรอ"); eq(await snapAcc(ACC.MSGB, h), s0, "ไม่เขียน");
  });
  await st("E-18", "[service] (ก) เลย cutoff ระหว่างธุรกรรมยืนยันรอล็อก: รอบ cutoffAt = ตอนนี้ + 5 วิ (hold ยังดีอีก 3 ชม.) → prepare → อีกธุรกรรมถือแถวรอบ 7 วิ → confirm ⇒ CUTOFF_PASSED · ไม่เขียน", async () => { // ORACLE-EDIT A1.5a3b รอบ 1
    needA3(); const d = await mkDep("A", { cutoffAt: new Date(Date.now() + 5_000) }); const h = await fxHold(d, ACC.MSGB); const p = V(await prep(ACC.MSGB, h, {}, { now: new Date() }), "prepare"); const s0 = await snapAcc(ACC.MSGB, h);
    const { r, waited } = await withDepLock(d, 7_000, () => confirmTx(p)); INFO.push(`E-18: รอ ${waited} ms ⇒ ${r.ok === true ? "CONFIRMED" : `${String(r.code)} ${String(reasonOf(r) ?? "")}`}`);
    ok(waited >= 6_000, `ไม่ได้รอล็อก (${waited} ms)`); codeR(r, "CUTOFF_PASSED", "เลย cutoff ระหว่างรอ"); eq(await snapAcc(ACC.MSGB, h), s0, "ไม่เขียน");
  });
  await st("E-19", "[service] (ค) ทุกรหัสที่ทางเข้าเอเจนซี่ส่งถึงเอเจนซี่มีข้อความไทยไม่ว่าง และไม่ใช่ข้อความกลาง BAD_STATE (เว้นรหัส BAD_STATE): NOT_FOUND · FORBIDDEN (ACCOUNTING · SHOP_COLLECTS_A18) · AGENT_SUSPENDED · RATE_LIMITED · CREDIT_LIMIT · WALLET_INSUFFICIENT · PRICE_CHANGED · VALIDATION (HOLD_MISMATCH · รูปอินพุต) · IDEMPOTENCY_CONFLICT · SLOT_CLOSED · CUTOFF_PASSED · REQUIRES_APPROVAL", async () => { // ORACLE-EDIT A1.5a3b รอบ 1
    needE(); const ACF = await tryImport("@/lib/modules/agency/accounts-core"); const generic = String(R(ACF.mod?.AGENCY_FAIL_MESSAGES).BAD_STATE ?? "@@");
    const got: [string, Rec][] = []; const d = await mkDep(); const H = (acc: string, o: Rec = {}) => fxHold(d, acc, o as { expiresAt?: Date });
    got.push(["ghost", await ce("MSGB", rid("hghost"))]); got.push(["acct", await ce("CRB:acct", await H(ACC.CRB))]); got.push(["a18", await ce("SCC", await H(ACC.SCC), { expectedRemitSatang: 0 })]);
    await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED', "suspendedAt" = now() WHERE id = $1`, [ACC.SUB]); try { got.push(["susp", await ce("SUB", await H(ACC.SUB))]); } finally { await q(`UPDATE "AgentAccount" SET status = 'ACTIVE', "suspendedAt" = NULL WHERE id = $1`, [ACC.SUB]); }
    await q(`INSERT INTO "ChatRateBucket" (id, key, count, "windowStart", "createdAt", "updatedAt") VALUES ($1, $2, 120, $3, now(), now()) ON CONFLICT (key) DO UPDATE SET count = 120, "windowStart" = EXCLUDED."windowStart"`, [rid("rb"), `agency:confirm:${tA}:${ACC.RLB}`, new Date()]); // ฟิกซ์เจอร์รอบ 1: E-12 สร้างถังใหม่ไว้แล้ว
    try { got.push(["rate", await ce("RLB", await H(ACC.RLB))]); } finally { await q(`DELETE FROM "ChatRateBucket" WHERE key = $1`, [`agency:confirm:${tA}:${ACC.RLB}`]); }
    got.push(["limit", await ce("BLKB", await H(ACC.BLKB))]); got.push(["wallet", await ce("WAZ", await H(ACC.WAZ))]); got.push(["price", await ce("MSGB", await H(ACC.MSGB), { expectedRemitSatang: R0 - 1 })]);
    got.push(["mismatch", await ce("MSGB", await H(ACC.MSGB), { pax: [{ paxTypeId: PRD.A.pt.ADULT, qty: 3 }] })]); got.push(["shape", await ce("MSGB", await H(ACC.MSGB), { foo: 1 })]);
    const k = key("e19"); vE(await ce("MSGB", await H(ACC.MSGB), { idempotencyKey: k }), "แรก"); got.push(["idem", await ce("MSGB", await H(ACC.MSGB), { idempotencyKey: k })]);
    const hs = await H(ACC.MSGB); await insertRow("AgentStopSell", { id: rid("ss"), tenantId: tA, agentAccountId: ACC.MSGB, productKind: "TRIP", slotId: d, productId: PRD.A.id, channel: null, from: new Date(Date.now() - HOUR), to: null, reason: "หยุดขาย qc", updatedAt: new Date() });
    got.push(["stop", await ce("MSGB", hs)]); await q(`DELETE FROM "AgentStopSell" WHERE "agentAccountId" = $1`, [ACC.MSGB]);
    const dc = await mkDep("A", { cutoffAt: new Date(Date.now() - HOUR) }); got.push(["cutoff", await ce("MSGB", await fxHold(dc, ACC.MSGB))]);
    const dsc = await mkDep("SC"); got.push(["approval", await ce("MSGB", await fxHold(dsc, ACC.MSGB), { pax: [{ paxTypeId: PRD.SC!.pt.ADULT, qty: 2 }] })]);
    const bad: string[] = [];
    for (const [tag, r] of got) { const m = String(r.message ?? ""); if (r.ok !== false) bad.push(`${tag}: ไม่ใช่ผลพลาด ${fmt(r).slice(0, 80)}`); else if (!/[\u0E00-\u0E7F]/.test(m) || (r.code !== "BAD_STATE" && m === generic)) bad.push(`${tag} ${String(r.code)}/${String(r.reason ?? "")}: ข้อความ "${m.slice(0, 40)}"`); }
    INFO.push(`E-19: ${got.map(([t, r]) => `${t}=${String(r.code)}${r.reason ? `/${String(r.reason)}` : ""}`).join(" · ")}`);
    ok(bad.length === 0, bad.join(" · "));
  });

  // ═══════════════ M myMoney ═══════════════
  section("M", "myMoney: เฉพาะบัญชีตัวเอง · บทบาท · ผู้ใช้ไม่ active");
  await st("M-1", "[service] เฉพาะบัญชีตัวเอง: ผู้ใช้ CRB ขอด้วย agentAccountId ของ WAB ⇒ NOT_FOUND (หรือได้ของ CRB เท่านั้น) — ไม่เคยได้ยอดของ WAB · ผู้ใช้ร้าน B (BBB) ได้ยอดของ BBB เท่านั้น", async () => {
    needM(); const r = await call(AS("myMoney"), actor("CRB"), { agentAccountId: ACC.WAB }); const own = Number((await headOf(ACC.CRB))?.b ?? NaN);
    ok((r.ok === false && r.code === "NOT_FOUND") || (r.ok === true && Number(valOf(r).balanceSatang) === own), `ได้ของบัญชีอื่น: ${fmt(r)}`); INFO.push(`M-1: myMoney(CRB, {agentAccountId: WAB}) ⇒ ${r.ok === true ? "ยอดของ CRB" : String(r.code)}`);
    const b = vE(await mm("BBB", ACC.BBB), "BBB"); eq([b.balanceSatang, b.method], [0, "CREDIT"], "ร้าน B");
  });
  await st("M-2", "[service] ผู้ใช้ไม่ active / ไม่มี / ผิดรูป ⇒ NOT_FOUND ไม่มียอด", async () => {
    needM(); for (const a of [actor("CRB:off"), { agentUserId: rid("aguX") }, {}]) { const r = await call(AS("myMoney"), a); ok(r.ok === false && ["NOT_FOUND", "VALIDATION"].includes(String(r.code)) && !("balanceSatang" in r), `${fmt(a)}: ${fmt(r)}`); }
  });
  await st("M-3", "[service] ช่องของ myMoney = {method balanceSatang creditLimitSatang creditLeftSatang overdue} (มติ a3 ข้อ 4) · ไม่มีข้อมูลบุคคล/ของภายในร้าน · WALLET (WAB) ⇒ method WALLET balance −281,850", async () => {
    needM(); const v = vE(await mm("WAB", ACC.WAB), "WAB"); const keys = Object.keys(v).filter((k0) => k0 !== "ok").sort();
    eq(keys, ["balanceSatang", "creditLeftSatang", "creditLimitSatang", "method", "overdue"], "ช่อง"); eq([v.method, v.balanceSatang], ["WALLET", -281_850], "WALLET"); ok(!PII.test(JSON.stringify(v)), "ข้อมูลบุคคล");
  });

  // ═══════════════ RA รับยอดส่งผ่าน action (R-a) ═══════════════
  section("RA", "รับยอดส่งผ่าน action ที่ตรวจสิทธิ์ (trips.payment.record ∧ agency.money.receive) — การจอง PAY_NOW จาก E-5");
  await st("RA-1", "[action] ผู้ดูอย่างเดียว · มีแค่ trips.payment.record · มีแค่ agency.money.receive ⇒ FORBIDDEN ทั้งสาม · การจองยัง HOLD · ไม่มีแถวสมุด", async () => {
    needRA(); ok(E.pn, `${NB}: E-5 ยังไม่ผ่าน`); const id = String(E.pn);
    for (const u of ["rv", "rp", "rm"]) { const r = await remitAct(u, id); ok(r.ok === false && r.code === "FORBIDDEN", `${u}: ${fmt(r)}`); }
    eq([(await bk(id)).status, (await ledgerOf(id)).length], ["HOLD", 0], "ไม่เขียน");
  });
  await st("RA-2", "[action] ผู้มีทั้งสองสิทธิ์ ⇒ CONFIRMED · 5 แถว (ชุด CHARGE + PAYMENT −718,150) Σ 0 · ซ้ำคีย์เดิม ⇒ replayed", async () => {
    needRA(); ok(E.pn, `${NB}: E-5 ยังไม่ผ่าน`); const id = String(E.pn); const k = key("ra2");
    const r = await remitAct("rx", id, { idempotencyKey: k }); ok(r.ok === true, `รับยอดส่ง: ${fmt(r)}`); const rows = await ledgerOf(id);
    eq([(await bk(id)).status, rows.length, rows.reduce((s, x) => s + Number(x.amountSatang), 0)], ["CONFIRMED", 5, 0], "ผล");
    const r2 = await remitAct("rx", id, { idempotencyKey: k, expectedVersion: Number(R(r.value ?? r).version ?? 0) - 1 }); ok(r2.ok === true && valOf(r2).replayed === true, `ซ้ำ: ${fmt(r2)}`); eq((await ledgerOf(id)).length, 5, "ไม่เพิ่มแถว");
  });

  // ═══════════════ Z ปิดท้าย ═══════════════
  section("Z", "ปิดท้าย");
  const anyRan = () => cks.some((c) => c.res === "PASS" && /^(E|RD)-\d+$/.test(c.id));
  await st("Z-1", "[db] I1–I12 + L1–L3/L11 ร้าน A B หลังทั้งชุด", async () => { ok(anyRan(), `${NB}: ยังไม่มีข้อ E/RD ใดผ่าน`); eq([await invI([tA, tB]), await ledgerViol([tA, tB])], [[], []], "ค่าคงที่"); });
  await st("Z-2", "[db] L6: การจองเอเจนซี่ทุกใบของร้าน A ไม่มี TripPaymentDue / TripMoneyEvent / TripRefundRequest", async () => {
    ok(anyRan(), `${NB}: ยังไม่มีข้อ E/RD ใดผ่าน`);
    eq(await countOf(`SELECT count(*)::int AS n FROM "TripBooking" b WHERE b."tenantId" = $1 AND b."collectMode" = 'AGENT' AND (EXISTS (SELECT 1 FROM "TripPaymentDue" d WHERE d."bookingId" = b.id) OR EXISTS (SELECT 1 FROM "TripMoneyEvent" m WHERE m."bookingId" = b.id) OR EXISTS (SELECT 1 FROM "TripRefundRequest" r WHERE r."bookingId" = b.id))`, [tA]), 0, "L6");
  });
  await st("Z-3", "[db] PDPA: ไม่มีชื่อ/เบอร์/อีเมลผู้จองใน audit agency.* และในสมุด (reference/reason/idempotencyKey)", async () => {
    ok(anyRan(), `${NB}: ยังไม่มีข้อ E/RD ใดผ่าน`);
    const txt = JSON.stringify([...(await q<Rec>(`SELECT action, after FROM "AuditLog" WHERE "tenantId" = $1 AND action LIKE 'agency.%'`, [tA])), ...(await q<Rec>(`SELECT reference, reason, "idempotencyKey" FROM "AgentLedgerEntry" WHERE "tenantId" = $1`, [tA]))]);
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
