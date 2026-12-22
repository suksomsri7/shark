// QC — TRIPS A1.5a4 · ร้านยกเลิกการจองเอเจนซี่ทั้งใบ (cancelAgencyBooking · QUOTE/EXECUTE) · แถว CANCELLATION เดียว · คอมฯ · ที่นั่ง 5b/5c · AGENCY_SETTLED · migration a4
// oracle ของผู้เขียนข้อสอบ — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบตามมติ)
// ใบสั่ง: ledger/trips-briefs/A1.5.md "A1.5a4 — ใบสรุปปัจจุบัน" (ชนะ §0–§8) + §4.4 ง · เจ้าของ: OQ116 ทั้งใบเท่านั้น · OQ121 CONTRACT + ลูกค้า ⇒ ปฏิเสธ + ทางปฏิบัติ · OQ117 ร้านยกเลิกรอบไม่ลงสมุดอัตโนมัติ (AGENCY_MONEY_HELD → AGENCY_SETTLED ทางนี้)
// กลุ่ม: PC ตัวควบคุม · MG migration · S โค้ด · Q QUOTE · X EXECUTE §4.4 ง · SE ที่นั่ง · G ปฏิเสธ (+ OQ121) · I กันซ้ำ · C พร้อมกัน · D รอบที่ร้านยกเลิก · DC ตัวควบคุมการจองตรง · Z ปิดท้าย
//   ข้อที่ของยังไม่มี ⇒ "ยังไม่สร้าง (not built)" · กติกาประหยัด: ไม่มีงบบรรทัด · ไม่มีข้อยกเว้นขอบเขตในชุดอื่น
// 🔴 ร้านชั่วคราว slug `trips-a15e-*` ลบใน finally · การจองเอเจนซี่ = ทางจริงของแกน a3 (prepare + confirm · PAY_NOW + รับยอดส่ง) บน hold ฟิกซ์เจอร์ · นาฬิกาเครื่อง (hold หมดหลังเวลาจริง 3 ชม.)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a1.5a4.mts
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
import { A15A3_FILES, A15A3B_FILES } from "./trips-lane-a15.mjs";

const LABEL = "qc-trips-a1.5a4";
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
const rid = (p: string) => `a15eqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-a15e-";
const EMAIL_PREFIX = "trips-a15e-";
const IDN_MARK = "a15eqc";
const CTL_PREFIX = "_qc_a15e_ctl_";
const HOUR = 3_600_000, DAY = 86_400_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const key = (p = "k") => `qcA15e${p}${hex(6)}`;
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
/** ใบสรุป a4 "ห้ามแตะ" (quota.ts ยกเว้นตัวช่วย ~+15 ⇒ ไม่อยู่ในรายการ · พิมพ์เป็นข้อมูล) */
const FORBIDDEN_A4 = [
  ...["booking", "state", "capacity", "capacity-core", "capacity-service", "refund", "late-payment", "money", "money-core", "pricing", "pricing-core", "snapshot"].map((f) => `${TM}${f}.ts`),
  AM, "src/lib/platform", "src/app", "src/components", "src/messages",
];
const ALLOWED_A4: string[] = [];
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
    await insertRow("TripProduct", { id, tenantId, unitId, slug: `a15eqc-${key0}-${STAMP}`.toLowerCase().replace(/[^a-z0-9-]/g, ""), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทดสอบ ${key0}` }), body: "{}", currency, deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z"), updatedAt: new Date() });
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
    for (const [t, k] of [[tA, "a"], [tB, "b"]] as const) { await insertRow("Tenant", { id: t, name: `ทดสอบ A1.5a4 ${k}`, slug: `${SLUG}${STAMP}-${k}`, updatedAt: new Date() }); tenantIds.push(t); }
    for (const u of [uA, uA2, uB]) { UNIT_SLUG[u] = `${SLUG}${u.slice(-8)}-${STAMP}`; await insertRow("BusinessUnit", { id: u, tenantId: UNIT_TENANT[u], type: "TRIPS", status: "ACTIVE", name: `หน่วย ${u.slice(-5)}`, slug: UNIT_SLUG[u], settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() }); }
    await mkUser(tA, "oa", "OWNER"); await mkUser(tB, "ob", "OWNER");
    await mkUser(tA, "ra", "STAFF", { "trips.booking.view": true, "trips.refund.approve": true }); await mkUser(tA, "rv", "STAFF", { "trips.booking.view": true });
    const ALL4 = { "agency.ledger.view": true, "agency.money.receive": true, "agency.money.refund": true, "agency.money.adjust": true }; await mkUser(tA, "s1", "STAFF", ALL4); await mkUser(tA, "s2", "STAFF", ALL4);
    for (const [t, u] of [[tA, uA], [tA, uA2], [tB, uB]] as const) {
      const park = R(R(await S("resolveSetting")({ tenantId: t }, "trips.parkFee.table", { unitId: u })).value);
      await setV(t, [{ key: "trips.tax.vatRegistered", scope: "UNIT", scopeId: u, value: { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 } }, { key: "trips.parkFee.table", scope: "UNIT", scopeId: u, value: { ...park, shopRates: PARK_TABLE_RATES } }]);
    }
    await mkProd("A", tA, uA); await mkProd("NP", tA, uA); await mkProd("B", tB, uB); await q(`DELETE FROM "TripExtra" WHERE "productId" = $1`, [PRD.NP!.id]); // NP = ไม่มีค่าส่งผ่าน (ยอดยกเลิก 0)
    for (const [t, own] of [[tA, "oa"], [tB, "ob"]] as const) {
      const r = R(await AG("ensureAgentTiers")({ tenantId: t, actorUserId: USR[own] }));
      ok(r.ok === true, `ensureAgentTiers: ${fmt(r)}`); TIER[t] = String(asArr(r.tiers).find((x) => x.code === "B")?.id ?? "");
    }
    for (const k of ["C50T", "C50F", "C100", "C0T", "C0F"]) await mkAcc(k, tA, { balance: 8_630_000 });
    await mkAcc("WAL", tA, { balance: -1_000_000 }); await mkAcc("PNR", tA); await mkAcc("PNH", tA); await mkAcc("NP0", tA, { balance: 0 }); await mkAcc("GEN", tA, { balance: 0 }); await mkAcc("SEA", tA, { balance: 0 });
    await mkAcc("CTR", tA, { balance: 0 }); await mkAcc("RACE", tA, { balance: 0 }); await mkAcc("DEPA", tA, { balance: 0 }); await mkAcc("BB", tB); await mkAcc("LAD", tA, { balance: 0 }); await mkAcc("STM", tA, { balance: 0 }); await mkAcc("WLA", tA, { balance: 0 }); // ORACLE-EDIT A1.5a4 รอบ 1
    await mkAcc("CC4", tA, { balance: 0 }); // ORACLE-EDIT A1.5a4 รอบ 2: บัญชีสะอาดของ I-3 (หัวสมุดคิดมือได้)
    const credit = (a: string, lim = L0) => [agentSet(a, "agency.money.paymentMethod", "CREDIT"), agentSet(a, "agency.money.creditLimit", lim), agentSet(a, "agency.money.overLimitAction", "BLOCK_NEW")];
    const claw = (a: string, v: boolean) => agentSet(a, "agency.comm.clawbackOnCancel", v);
    await setV(tA, [...["C50T", "C50F", "C100", "C0T", "C0F"].flatMap((k) => credit(ACC[k]!)), ...["NP0", "GEN", "SEA", "CTR", "RACE", "DEPA", "WLA", "CC4"].flatMap((k) => credit(ACC[k]!, 2_000_000_000)), ...credit(ACC.LAD!), ...credit(ACC.STM!, 3 * R0), claw(ACC.LAD!, true),
      agentSet(ACC.WAL!, "agency.money.paymentMethod", "WALLET"), agentSet(ACC.PNR!, "agency.money.paymentMethod", "PAY_NOW"), agentSet(ACC.PNH!, "agency.money.paymentMethod", "PAY_NOW"),
      claw(ACC.C50T!, true), claw(ACC.C50F!, false), claw(ACC.C100!, true), claw(ACC.C0T!, true), claw(ACC.C0F!, false), claw(ACC.WAL!, true), claw(ACC.PNR!, true), claw(ACC.NP0!, false),
      agentSet(ACC.CTR!, "agency.cancel.policySource", "CONTRACT")]);
    await setV(tB, credit(ACC.BB!));
    for (const et of ["agency.ledger.refund", "agency.ledger.adjust"]) await insertRow("ApprovalPolicy", { id: rid("pol"), tenantId: tA, name: `qc ${et}`, entityType: et, active: true, conditionJson: "{}", updatedAt: new Date() }); // ORACLE-EDIT A1.5a4 รอบ 1 (ผู้สร้าง O-2 · จริง): ขั้นปรับยอดของ OQ121 ต้องมีผู้อนุมัติของร้าน
    try { await setV(tA, [agentSet(ACC.SEA!, "agency.quota.returnCancelledToQuota", true)]); } catch (e) { INFO.push(`ฟิกซ์เจอร์: ตั้ง X25 ชั้น AGENT ไม่ได้ (${errMsg(e).slice(0, 100)}) — ใช้ค่าเริ่ม`); }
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

  const FX: Record<string, unknown> = {};
  await st("PC-4", "[db] ฟิกซ์เจอร์: ร้าน A/B · สินค้าราชา + สินค้าไม่มีค่าส่งผ่าน · ระดับ B · บัญชี CREDIT (A23 จริง/เท็จ) · WALLET · PAY_NOW · CONTRACT · X25 · พนักงาน trips.refund.approve / ดูอย่างเดียว / agency.money.*", () => ok(!setupErr && ACC.CTR && USR.s2, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`));
  await st("PC-5", "[service] ตัวควบคุมราคา (ของเดิม A1.3): ราคาเอเจนซี่ระดับ B 2 ผู้ใหญ่ ⇒ เก็บ 820,000 · อุทยาน 120,000 · คอมฯ 105,000 · หัก 3,150 · ส่งร้าน 718,150", async () => {
    ok(!setupErr, setupErr); await AG("installAgencyPricingPort")(); const d = await mkDep();
    const v = V(await call(T("quoteTripLine"), agentCtx(ACC.GEN!), { productKind: "TRIP", unitId: uA, productId: PRD.A.id, slotId: d, optionId: PRD.A.opt, pax: [{ paxTypeId: PRD.A.pt.ADULT, qty: 2 }], extras: [] }), "quote");
    const tot = R(v.totals), com = R(v.agent ?? R(v.commission)), wht = R(com.wht ?? v.wht);
    eq([tot.payableSatang, tot.passThroughSatang, com.commissionSatang, wht.whtSatang ?? com.whtSatang, com.remitToShopSatang], [820_000, 120_000, 105_000, 3_150, R0], "ราคาเอเจนซี่");
  });
  await st("PC-6", "[db] ตัวตรวจค่าคงที่ I1–I12 + L1–L3/L11 เขียวบนฟิกซ์เจอร์ · ตัวควบคุม: held เพี้ยน 1 ⇒ จับ I3", async () => {
    ok(!setupErr, setupErr); const d = await mkDep(); await fxHold(d, ACC.GEN!);
    eq([await invI([tA]), await ledgerViol([tA, tB])], [[], []], "ฟิกซ์เจอร์");
    await q(`UPDATE "TripDeparture" SET held = held + 1 WHERE id = $1`, [d]);
    try { ok((await invI([tA])).some((x) => x.startsWith("I3 ")), "ไม่จับ I3"); } finally { await q(`UPDATE "TripDeparture" SET held = held - 1 WHERE id = $1`, [d]); }
  });
  const cancelDep = async (dep: string, n: number) => call(T("cancelDepartureWithBookings"), { tenantId: tA, actorUserId: USR.oa }, { unitId: uA, departureId: dep, expectedVersion: Number((await depRow(dep)).version), kind: "EXTERNAL", reason: "คลื่นลมแรง", confirmBookings: n, idempotencyKey: key("cd") }, { now: new Date() });
  // ═══════════════ a4: ตัวช่วย ═══════════════
  const CDEP = await tryImport("@/lib/modules/trips/cancel-departure");
  const CORE = await tryImport("@/lib/modules/trips/agent-ledger-core");
  const fn = (m: { mod: Rec | null; err: string }, n: string, where: string): AnyFn => { const f = m.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`ไม่มี ${n} ใน ${where} (${m.err.slice(0, 80)})`); return f as AnyFn; };
  const needA4 = () => { T("cancelAgencyBooking"); };
  const now = () => new Date();
  const sCtx = (user = "oa"): Rec => ({ tenantId: USR_T[user] ?? tA, unitId: uA, channel: "COUNTER", actor: { kind: "STAFF", userId: USR[user] }, now: now(), locale: "th" });
  const ladder = async (dep: string, pct: number) => setV(tA, [{ key: "trips.cancel.ladder", scope: "DEPARTURE", scopeId: dep, value: [{ fromDaysBefore: 60, refundPct: pct }, { fromDaysBefore: 0, refundPct: pct }] }]);
  type Bk = { id: string; dep: string; hold: string; acc: string; allot: string | null };
  /** การจองเอเจนซี่ CONFIRMED ผ่านแกน a3 (CREDIT/WALLET ⇒ CONFIRMED · PAY_NOW ⇒ HOLD แล้วรับยอดส่ง ⇒ CONFIRMED) · ขั้นคืนเงินของรอบ = pct */
  const mkConf = async (accKey: string, o: { pct?: number; dep?: string; allot?: boolean; prod?: string; pax?: Rec[]; remit?: number } = {}): Promise<Bk> => {
    const acc = ACC[accKey]; ok(acc, `ไม่มีบัญชี ${accKey} (${setupErr || "ยังไม่ตั้ง"})`); const prod = o.prod ?? "A";
    const d = o.dep ?? await mkDep(prod); if (!o.dep) await ladder(d, o.pct ?? 100);
    const al = o.allot ? await fxAllot(d, acc, 2) : null; const h = al ? await fxHold(d, acc, { allot: al, qa: 2 }) : await fxHold(d, acc);
    const p = V(await prep(acc, h, { pax: o.pax ?? [{ paxTypeId: PRD[prod]!.pt.ADULT, qty: 2 }], ...(o.remit !== undefined ? { expectedRemitSatang: o.remit } : {}) }, { now: now() }), `prepare ${accKey}`); const v = V(await confirmTx(p), `ยืนยัน ${accKey}`);
    const id = String(v.bookingId);
    if (v.status === "HOLD") { const b = await bk(id); V(await call(T("recordAgencyRemittance"), sCtx(), { bookingId: id, expectedVersion: Number(b.version), amountSatang: Number(v.remitSatang ?? R0), tender: "TRANSFER", receivedAt: new Date(Date.now() - HOUR), reference: refDigits(), idempotencyKey: key("rm") }), `รับยอดส่ง ${accKey}`); }
    eq((await bk(id)).status, "CONFIRMED", `ฟิกซ์เจอร์ ${accKey} CONFIRMED`); return { id, dep: d, hold: h, acc, allot: al };
  };
  /** ORACLE-EDIT A1.5a4 รอบ 1: ถ้าบริการรับ expectedCancellationSatang (ยืนยันยอดที่ QUOTE ไว้ · ผู้สร้างกำลังเพิ่ม) ⇒ ใส่ยอดจาก QUOTE ล่าสุด (QUOTE พลาด ⇒ 0 ให้ถึงด่านจริง) · ไม่รับ ⇒ ไม่ใส่ */
  const EXP_REQ = () => /expectedCancellationSatang/.test(read(TM + "agency-cancel.ts"));
  const expFor = async (id: string, o: Rec, user: string): Promise<Rec> => {
    if (!EXP_REQ() || "expectedCancellationSatang" in o) return {};
    const r = await call(T("cancelAgencyBooking"), sCtx(user), { bookingId: id, mode: "QUOTE", reasonKind: o.reasonKind ?? "CUSTOMER", reason: "ขอยอดก่อนยกเลิก" });
    return { expectedCancellationSatang: r.ok === true ? Number(R(r.value).cancellationSatang) : 0 };
  };
  const cx = async (b: Bk | string, o: Rec = {}, user = "oa") => { const id = typeof b === "string" ? b : b.id; const r0 = await bk(id); const ex = await expFor(id, o, user); return call(T("cancelAgencyBooking"), sCtx(user), { bookingId: id, mode: "EXECUTE", reasonKind: "CUSTOMER", reason: "ลูกค้ายกเลิกผ่านเอเจนซี่", expectedVersion: Number(r0.version ?? 0), idempotencyKey: key("cx"), ...ex, ...o }); };
  const qt = async (b: Bk, o: Rec = {}, user = "oa") => call(T("cancelAgencyBooking"), sCtx(user), { bookingId: b.id, mode: "QUOTE", reasonKind: "CUSTOMER", reason: "ลูกค้าถามยอดยกเลิก", ...o });
  const cxRows = async (id: string) => (await ledgerOf(id)).filter((r) => r.kind === "CANCELLATION");
  const sumOf = async (id: string) => (await ledgerOf(id)).reduce((s, r) => s + Number(r.amountSatang), 0);
  const commOf = async (id: string) => (await q<Rec>(`SELECT status, "clawbackSatang" FROM "AgentCommission" WHERE "bookingId" = $1`, [id]))[0] ?? {};
  const allotRow = async (id: string) => (await q<Rec>(`SELECT qty, used, held, "returnedToPublic" AS rtp, "releasedAt" FROM "AgentAllotment" WHERE id = $1`, [id]))[0] ?? {};
  const seats = async (d: string) => { const r = await depRow(d); return [Number(r.sold), Number(r.held), Number(r.reserved)]; };
  const outcomeOf = async (bookingId: string) => (await q<Rec>(`SELECT choice FROM "TripDepartureCancelOutcome" WHERE "bookingId" = $1`, [bookingId]))[0]?.choice ?? null; // ORACLE-EDIT A1.5a4 รอบ 1 (ผู้สร้าง O-3 · จริง): ย้ายขึ้นก่อน C-2 (TDZ)
  const msgOf = (r: Rec) => String(r.messageTh ?? r.message ?? "");
  /** ค่าคงที่ต่อการจอง (L4′ ของข้อสอบ): CANCELLATION ≤ 1 ต่อการจอง · การจองที่ยัง CONFIRMED ไม่มี CANCELLATION */
  const perBooking = async (tids: string[]) => (await q<{ v: string }>(`SELECT 'L4c '||b.id||' '||b.status||' n'||count(e.id) AS v FROM "TripBooking" b JOIN "AgentLedgerEntry" e ON e."bookingId" = b.id AND e.kind = 'CANCELLATION'
      WHERE b."tenantId" = ANY($1::text[]) GROUP BY b.id, b.status HAVING count(e.id) > 1 OR b.status <> 'CANCELLED'`, [tids])).map((r) => r.v);
  const allInv = async () => [...await invI([tA, tB]), ...await ledgerViol([tA, tB]), ...await perBooking([tA, tB])];
  /** หลังยกเลิก: ไม่เขียนอะไรเลย (การจอง · สมุด · คอมฯ · ที่นั่ง) */
  const snapNoSeats = async (b: Bk) => JSON.stringify([await bk(b.id).then((x) => [x.status, x.version]), (await ledgerOf(b.id)).length, await commOf(b.id), b.allot ? await allotRow(b.allot) : null, await headOf(b.acc)]);
  const snapB = async (b: Bk) => JSON.stringify([await bk(b.id).then((x) => [x.status, x.version]), (await ledgerOf(b.id)).length, await commOf(b.id), await seats(b.dep), b.allot ? await allotRow(b.allot) : null, await headOf(b.acc)]);
  /** ORACLE-EDIT A1.5a4 รอบ 2: "ไม่มีการเขียนใด" แบบเต็ม = snapB + แถวผล + audit + outbox ของการจอง + คอมฯ + แถวสมุดทั้งบัญชี */
  const noWrite = async (b: Bk) => JSON.stringify([await snapB(b), await outcomeOf(b.id), (await rowsOf(b.acc)).length,
    await countOf(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND "targetId" = $2`, [tA, b.id]),
    await countOf(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1 AND payload::text LIKE $2`, [tA, `%${b.id}%`])]);
  /** ORACLE-EDIT A1.5a4 รอบ 2: EXECUTE แบบประกอบเอง (ไม่ผ่าน cx — ละช่องได้) */
  const ex0 = (b: Bk | string, o: Rec, user = "oa") => call(T("cancelAgencyBooking"), sCtx(user), { bookingId: typeof b === "string" ? b : b.id, mode: "EXECUTE", reasonKind: "EXTERNAL", reason: "คลื่นลม", ...o });
  const ALREADY_TH = "การจองนี้ถูกยกเลิกแล้ว";

  // ═══════════════ PC+ ตัวควบคุมของ a4 ═══════════════
  section("PC", "ตัวควบคุมของ a4 (เขียวก่อนมีงาน)");
  await st("PC-7", "[pure] cancellationOf (แกน a1 · agent-ledger-core) ให้ §4.4 ง ทุกแถว: 50% A23 จริง −368,150 VOID claw 105,000 · 50% A23 เท็จ −419,075 PENDING claw 52,500 · 100% −718,150 · 0% A23 จริง −18,150 · 0% A23 เท็จ −120,000 · คีย์ cxl:<b>:1", () => {
    const f = fn(CORE, "cancellationOf", "agent-ledger-core"); const m = { bookingId: "b1", payableSatang: 820_000, passThroughSatang: 120_000, commissionSatang: 105_000, commissionVatSatang: 0, whtSatang: 3_150, whtGrossUp: true };
    const c = (nonPt: number, pt: number, claw: boolean) => { const r = R(f({ ...m, refundNonPtSatang: nonPt, refundPassThroughSatang: pt, clawbackOnCancel: claw })); return [r.amountSatang, r.commissionStatus, r.clawbackSatang]; };
    eq([c(350_000, 120_000, true), c(350_000, 120_000, false), c(700_000, 120_000, true), c(0, 120_000, true), c(0, 120_000, false)],
      [[-368_150, "VOID", 105_000], [-419_075, "PENDING", 52_500], [-718_150, "VOID", 105_000], [-18_150, "VOID", 105_000], [-120_000, "PENDING", 0]], "§4.4 ง");
    eq(R(R(f({ ...m, refundNonPtSatang: 350_000, refundPassThroughSatang: 120_000, clawbackOnCancel: true })).entry).idempotencyKey, "cxl:b1:1", "คีย์");
  });
  await st("PC-8", "[service] ฟิกซ์เจอร์ a4: การจองเอเจนซี่ CREDIT ขั้น 50% ยืนยันจริง (แกน a3) ⇒ หัวสมุด 9,348,150 · L4 Σ 718,150 · ค่าคงที่เขียว", async () => {
    const b = await mkConf("C50T", { pct: 50 }); eq([(await headOf(b.acc))?.b, await sumOf(b.id)], ["9348150", R0], "ก่อนยกเลิก"); eq(await allInv(), [], "ค่าคงที่"); FX.c50t = b;
  });
  await st("PC-9", "[service] ตัวควบคุมการจองตรง (ทางคืนเงินเดิม T0.6/T0.7 · บริการจริง): bookTripsNow PAY_LATER → recordTripPayment 100,000 → cancelTripBooking QUOTE ⇒ ok · ไม่มีแถวสมุดเอเจนซี่", async () => {
    const d = await mkDep(); const id = await mkDirect(d); V(await call(T("recordTripPayment"), staffCtx(), { bookingId: id, amountSatang: 100_000, tender: "PROMPTPAY", reference: `QCPC9${hex(3)}`, idempotencyKey: key("p9") }), "รับเงิน");
    const r = await call(T("cancelTripBooking"), staffCtx(), { bookingId: id, mode: "QUOTE", reason: "ลูกค้าขอดูยอดคืน", idempotencyKey: key("c9") }); INFO.push(`PC-9: cancelTripBooking QUOTE การจองตรง ⇒ ${r.ok === true ? "ok" : `${String(r.code)} ${String(reasonOf(r) ?? "")}`}`);
    ok(r.ok === true, `QUOTE: ${fmt(r)}`); eq((await ledgerOf(id)).length, 0, "สมุด"); FX.dir = { id, dep: d };
  });
  await st("PC-10", "[db] MG-pre คิวรีตรวจก่อนลง a4 บนฐานของเลนนี้: แถวผลที่ choice นอก 5 ค่าเดิม (PENDING MOVED REFUND NO_MONEY AGENCY_MONEY_HELD) = 0 · จดจำนวนแถวต่อค่า", async () => {
    const rows = await q<{ c: string; n: number }>(`SELECT choice AS c, count(*)::int AS n FROM "TripDepartureCancelOutcome" GROUP BY 1 ORDER BY 1`); INFO.push(`PC-10 (ก่อนลง a4): ${rows.map((r) => `${r.c}=${r.n}`).join(" · ") || "ไม่มีแถว"}`);
    eq(rows.filter((r) => !["PENDING", "MOVED", "REFUND", "NO_MONEY", "AGENCY_MONEY_HELD", "AGENCY_SETTLED"].includes(r.c)).length, 0, "ค่านอกชุด");
  });

  // ═══════════════ MG migration ═══════════════
  section("MG", "migration a4 (CHECK แถวผลรับ AGENCY_SETTLED · ถอยได้เมื่อไม่มีแถวนั้น)");
  const MIG_DIR = "prisma/migrations/20270204000000_trips_a15a4";
  await st("MG-1", "[code] มีไฟล์ migration 20270204000000_trips_a15a4: แทน CHECK TripDepartureCancelOutcome_choice_check ด้วย 6 ค่า (+AGENCY_SETTLED) · มีหมายเหตุการถอย (ถอยได้เฉพาะเมื่อไม่มีแถว AGENCY_SETTLED)", () => {
    const m = read(`${MIG_DIR}/migration.sql`); ok(m, `${NB}: ไม่มี ${MIG_DIR}/migration.sql`);
    ok(/DROP CONSTRAINT\s+(IF EXISTS\s+)?"TripDepartureCancelOutcome_choice_check"/.test(m) && /ADD CONSTRAINT\s+"TripDepartureCancelOutcome_choice_check"\s+CHECK/.test(m), "แทน CHECK");
    for (const v of ["PENDING", "MOVED", "REFUND", "NO_MONEY", "AGENCY_MONEY_HELD", "AGENCY_SETTLED"]) ok(m.includes(`'${v}'`), `ไม่มีค่า ${v}`);
    ok(/ถอย|rollback|down/i.test(m) && /AGENCY_SETTLED/.test(m), "ไม่มีหมายเหตุการถอย");
  });
  await st("MG-2", "[db] CHECK บนฐานรับ AGENCY_SETTLED (แทรกในธุรกรรมที่ย้อน) · ยังปฏิเสธค่าอื่น (BOGUS ⇒ 23514) · ข้อ CHECK อื่นของแถวผลคงเดิม (by · consent · refund)", async () => {
    const d = await mkDep(); const bid = await mkDirect(d);
    const base = { tenantId: tA, unitId: uA, departureId: d, bookingId: bid, by: "STAFF", refundRequestId: null, consent: null, at: new Date(), createdAt: new Date(), updatedAt: new Date() };
    const codes = await codesC([["TripDepartureCancelOutcome", { id: rid("o1"), ...base, choice: "BOGUS" }], ["TripDepartureCancelOutcome", { id: rid("o2"), ...base, choice: "AGENCY_SETTLED" }], ["TripDepartureCancelOutcome", { id: rid("o3"), ...base, choice: "PENDING", by: "X" }]]);
    eq(codes[0]!.startsWith("23514"), true, `BOGUS ${codes[0]}`); eq(codes[2]!.startsWith("23514"), true, `by ${codes[2]}`); ok(codes[1] === "", `${NB}: CHECK ยังไม่รับ AGENCY_SETTLED (${codes[1]})`);
  });
  await st("MG-3", "[db] แถวผลเดิมทุกแถวผ่าน CHECK ใหม่ (constraint validated · convalidated true) · cancel-departure-core CANCEL_OUTCOMES มี AGENCY_SETTLED", async () => {
    const c = (await q<{ v: boolean; d: string }>(`SELECT convalidated AS v, pg_get_constraintdef(oid) AS d FROM pg_constraint WHERE conname = 'TripDepartureCancelOutcome_choice_check'`))[0]; ok(c, "ไม่มี constraint");
    ok(c.d.includes("AGENCY_SETTLED"), `${NB}: CHECK บนฐานยังไม่มี AGENCY_SETTLED`); eq(c.v, true, "convalidated");
    ok((asRec(await import("@/lib/modules/trips/cancel-departure-core").catch(() => null))?.CANCEL_OUTCOMES as string[] | undefined)?.includes("AGENCY_SETTLED"), "CANCEL_OUTCOMES ไม่มี AGENCY_SETTLED");
  });

  // ═══════════════ S โค้ด ═══════════════
  section("S", "ไฟล์ต้องห้าม a4 · ส่งออก · ตัวเขียนเดียว · ลำดับล็อก · ข้อความ");
  const tip = git(["rev-parse", "--verify", "-q", "session/trips"]).trim();
  const BASE = git(["merge-base", "HEAD", "session/trips"]).trim() || tip;
  const same = (f: string) => !!tip && git(["diff", "--name-only", tip, "--", f]).trim() === "" && git(["ls-files", "--others", "--exclude-standard", "--", f]).trim() === "" && git(["ls-files", "--", f]).trim() !== "";
  const changedFiles = (paths: string[]) => [...new Set([...git(["diff", "--name-only", BASE, "--", ...paths]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard", "--", ...paths]).split("\n")].filter(Boolean))]
    .filter((f) => !same(f) && !fromMainMerge(ROOT, f) && !changedOnlyByMainMerge(ROOT, BASE, f));
  const src = (f: string) => stripComments(read(f));
  const srcFiles = (dir: string): string[] => { const d = join(ROOT, dir); return existsSync(d) ? readdirSync(d, { recursive: true }).map(String).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => `${dir}/${f}`) : []; };
  const CXF = TM + "agency-cancel.ts";
  await st("S-1", `ℹ️ scope: [code] ไฟล์ต้องห้ามของ a4 (ใบสรุป "ห้ามแตะ") ไม่เปลี่ยน เทียบ merge-base ${BASE.slice(0, 9)}: trips/{booking state capacity* refund late-payment money money-core pricing* snapshot}.ts · agency/** · platform/** · src/app src/components src/messages (quota.ts: เฉพาะตัวช่วย ≤ ~15 ⇒ ข้อมูล) — ไฟล์ของรอบ a3/a3b บนเลนเดียวกันไม่นับ (ตารางเลน)`, () => scopeInfo("S-1", () => { // ORACLE-EDIT A1.6 (มติผู้คุม A1.6 รอบ o1 · TRIPS-PROCESS-LEAN §2): ข้อขอบเขต diff = ข้อมูล ไม่ใช่ด่าน
    ok(BASE, "ไม่มี session/trips"); const bad = changedFiles(FORBIDDEN_A4).filter((f) => !A15A3_FILES.includes(f) && !A15A3B_FILES.includes(f) && !ALLOWED_A4.includes(f)); ok(bad.length === 0, `แตะ: ${bad.slice(0, 6).join(", ")}`);
    const qd = git(["diff", "--numstat", BASE, "--", TM + "quota.ts"]).trim(); if (qd) INFO.push(`S-1: quota.ts ${qd.split(/\s+/).slice(0, 2).join("/")} (ข้อมูล · ใบ ~+15)`);
  }));
  await st("S-2", "[code] trips/agency-cancel.ts มี · facade trips ส่งออก cancelAgencyBooking · ไม่ใช้ prisma ดิบ · เรียก lockMoneyKey(…\"refund\"…) · casStatus · postBookingLedgerInTx · releasePromoInTx · returnAllotSeatsInTx/returnSoldInTx", () => {
    const s0 = src(CXF); ok(s0, `${NB}: ไม่มี ${CXF}`); ok(tf("cancelAgencyBooking"), `${NB}: facade ไม่ส่งออก cancelAgencyBooking`); ok(!/\bprisma\s*\.\s*\$?\w/.test(s0), "prisma ดิบ");
    const miss = ["lockMoneyKey", "\"refund\"", "casStatus", "postBookingLedgerInTx", "releasePromoInTx", "returnSoldInTx"].filter((x) => !s0.includes(x)); eq(miss, [], "การเรียกที่ใบกำหนด");
    ok(/returnAllotSeatsInTx|returnAllot\w*InTx/.test(s0), "ไม่มีทางคืนโควตา 5b/5c");
  });
  await st("S-3", "[code] ลำดับ EXECUTE (ใบ): lockMoneyKey refund ก่อน casStatus · casStatus ก่อน postBookingLedgerInTx · คีย์ ctx SYSTEM agency.cancel · audit trips.booking.agency_cancel · ตัวเขียนสมุดเดียว (ไม่มี SQL เขียน AgentLedgerEntry/AgentBalance นอก agent-ledger.ts) · UPDATE AgentCommission เฉพาะ agency-booking.ts/agency-cancel.ts", () => {
    const s0 = src(CXF); ok(s0, `${NB}: ไม่มี ${CXF}`); const p = ["lockMoneyKey", "casStatus", "postBookingLedgerInTx"].map((x) => s0.indexOf(x)); ok(p[0]! < p[1]! && p[1]! < p[2]!, `ลำดับ ${fmt(p)}`);
    ok(/agency\.cancel/.test(s0) && /trips\.booking\.agency_cancel/.test(s0), "ctx SYSTEM agency.cancel / audit");
    const W = /(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+"(AgentLedgerEntry|AgentBalance)"/, C = /(INSERT\s+INTO|UPDATE)\s+"AgentCommission"/; const bad: string[] = [];
    for (const f of srcFiles("src")) { const x = src(f); if (f !== TM + "agent-ledger.ts" && W.test(x)) bad.push(`${f} สมุด`); if (![TM + "agency-booking.ts", CXF, TM + "agency-link.ts" /* ORACLE-EDIT A1.8 (รอบตรวจซ้ำ · ผู้เขียนข้อสอบ A1.8a): แถวคอมฯ PAYOUT ของการจองผ่านลิงก์ (ใบ A1.8 §6 · OE-12) — คู่กับ a1.5a3 S-2 */, TM + "close.ts" /* ORACLE-EDIT 2 (มติ A2.5a1 r1): T1.5a2 ปิดทริปตัดสินคอมฯ PENDING → EARNED/VOID */].includes(f) && C.test(x)) bad.push(`${f} คอมฯ`); } ok(bad.length === 0, bad.slice(0, 4).join(" · "));
  });
  await st("S-4", "[code] ข้อความของใบ (ไทย + อังกฤษ): CANCEL_POLICY_CONTRACT · DEPARTURE_STARTED · REASON_KIND_ON_CANCELLED_DEPARTURE · ป้าย AGENCY_SETTLED 'ปิดกับเอเจนซี่แล้ว' / 'Settled with agency'", () => {
    const all = [CXF, TM + "agent-ledger-core.ts", TM + "cancel-departure.ts", TM + "cancel-departure-core.ts", TM + "capacity.ts", "src/messages/th.json", "src/messages/en.json"].map(read).join("\n");
    const want = ["นโยบายยกเลิกตามสัญญาเอเจนซี่ยังไม่รองรับในรุ่นนี้", "Contract cancellation terms are not supported yet", "รอบนี้ออกเดินทางแล้ว", "The trip has started", "รอบที่ร้านยกเลิกแล้วต้องใช้เหตุจากร้านหรือภายนอก", "Use a shop or external reason for a shop-cancelled departure", "ปิดกับเอเจนซี่แล้ว", "Settled with agency"];
    const miss = want.filter((w) => !all.includes(w)); ok(miss.length === 0, `${read(CXF) ? "" : `${NB}: `}ไม่มีข้อความ: ${miss.join(" | ")}`);
  });

  // ═══════════════ Q QUOTE ═══════════════
  section("Q", "QUOTE: ยอดตาม §4.4 ง · ไม่เขียนอะไร");
  await st("Q-1", "[service] QUOTE 50% A23 จริง (C50T) ⇒ refundBp 5000 · cancellationSatang −368,150 · keepSatang 350,000 · commissionClawSatang 105,000 · seatsBack {allot 0 public 2} · ไม่เขียน (การจอง/สมุด/คอมฯ/ที่นั่ง/หัวสมุด)", async () => {
    needA4(); const b = FX.c50t as Bk | undefined; ok(b, "PC-8 ยังไม่ผ่าน"); const s0 = await snapB(b!); const v = V(await qt(b!), "QUOTE");
    eq([v.refundBp, v.cancellationSatang, v.keepSatang, v.commissionClawSatang, R(v.seatsBack).allot, R(v.seatsBack).public], [5000, -368_150, 350_000, 105_000, 0, 2], "ยอด"); eq(await snapB(b!), s0, "ไม่เขียน");
  });
  await st("Q-2", "[service] QUOTE 50% A23 เท็จ ⇒ −419,075 · keep 299,075 · claw 52,500 · QUOTE ×3 ⇒ ผลเดียวกัน ไม่เขียน", async () => {
    needA4(); const b = await mkConf("C50F", { pct: 50 }); FX.c50f = b; const s0 = await snapB(b); const rs = [await qt(b), await qt(b), await qt(b)]; const v = V(rs[0]!, "QUOTE");
    eq([v.cancellationSatang, v.keepSatang, v.commissionClawSatang], [-419_075, 299_075, 52_500], "ยอด"); eq(new Set(rs.map((r) => JSON.stringify(r))).size, 1, "ผลเดียว"); eq(await snapB(b), s0, "ไม่เขียน");
  });

  // ═══════════════ X EXECUTE §4.4 ง ═══════════════
  section("X", "EXECUTE: แถว CANCELLATION เดียว · ยอด §4.4 ง · คอมฯ · หัวสมุด · L4");
  const execCase = async (b: Bk, o: Rec, amount: number | null, comm: [string, number], head: string, sum: number) => {
    const v = V(await cx(b, o), "EXECUTE"); const rows = await cxRows(b.id); const charge = (await ledgerOf(b.id)).find((r) => r.kind === "CHARGE");
    eq((await bk(b.id)).status, "CANCELLED", "สถานะ");
    if (amount === null) eq(rows.length, 0, "ยอด 0 ⇒ ไม่มีแถว"); else eq([rows.length, Number(rows[0]?.amountSatang), rows[0]?.idempotencyKey, rows[0]?.refEntryId, rows[0]?.bookingKind, rows[0]?.bookingId], [1, amount, `cxl:${b.id}:1`, charge?.id ?? "@@", "TRIP", b.id], "แถว CANCELLATION");
    const c = await commOf(b.id); eq([c.status, Number(c.clawbackSatang)], comm, "คอมฯ"); eq([(await headOf(b.acc))?.b, await sumOf(b.id)], [head, sum], "หัวสมุด/L4′"); return v;
  };
  await st("X-1", "[service] CREDIT 50% A23 จริง (C50T · 9,348,150) ⇒ CANCELLATION −368,150 (cxl:<b>:1 · refEntryId = แถว CHARGE) · การจอง CANCELLED · คอมฯ VOID claw 105,000 · หัวสมุด 8,980,000 · Σ การจอง 350,000", async () => {
    needA4(); const b = FX.c50t as Bk | undefined; ok(b, "PC-8 ยังไม่ผ่าน"); const v = await execCase(b!, {}, -368_150, ["VOID", 105_000], "8980000", 350_000); FX.x1 = { b, v };
  });
  await st("X-2", "[service] CREDIT 50% A23 เท็จ (C50F) ⇒ −419,075 · คอมฯ PENDING claw 52,500 · หัวสมุด 8,929,075 · Σ 299,075", async () => { needA4(); const b = FX.c50f as Bk | undefined; ok(b, "Q-2 ยังไม่ผ่าน"); await execCase(b!, {}, -419_075, ["PENDING", 52_500], "8929075", 299_075); });
  await st("X-3", "[service] CREDIT 100% A23 จริง (C100) ⇒ −718,150 · VOID 105,000 · หัวสมุด 8,630,000 · Σ 0", async () => { needA4(); const b = await mkConf("C100", { pct: 100 }); await execCase(b, {}, -718_150, ["VOID", 105_000], "8630000", 0); });
  await st("X-4", "[service] CREDIT 0% A23 จริง (C0T) ⇒ −18,150 · VOID 105,000 · หัวสมุด 9,330,000 · Σ 700,000", async () => { needA4(); const b = await mkConf("C0T", { pct: 0 }); await execCase(b, {}, -18_150, ["VOID", 105_000], "9330000", 700_000); });
  await st("X-5", "[service] CREDIT 0% A23 เท็จ (C0F) ⇒ −120,000 · PENDING claw 0 · หัวสมุด 9,228,150 · Σ 598,150", async () => { needA4(); const b = await mkConf("C0F", { pct: 0 }); await execCase(b, {}, -120_000, ["PENDING", 0], "9228150", 598_150); });
  await st("X-6", "[service] WALLET 100% (WAL · −1,000,000 → −281,850) ⇒ −718,150 · หัวสมุด −1,000,000", async () => { needA4(); const b = await mkConf("WAL", { pct: 100 }); eq((await headOf(b.acc))?.b, "-281850", "ก่อน"); await execCase(b, {}, -718_150, ["VOID", 105_000], "-1000000", 0); });
  await st("X-7", "[service] PAY_NOW ที่รับยอดส่งแล้ว (PNR · หัวสมุด 0 · ชุด 5 แถว Σ 0) 100% ⇒ −718,150 · หัวสมุด −718,150 (ร้านค้างคืนเอเจนซี่) · Σ การจอง −718,150", async () => { needA4(); const b = await mkConf("PNR", { pct: 100 }); eq([(await headOf(b.acc))?.b, (await ledgerOf(b.id)).length], ["0", 5], "ก่อน"); await execCase(b, {}, -718_150, ["VOID", 105_000], "-718150", -718_150); });
  await st("X-8", "[service] ยอด 0 (สินค้าไม่มีค่าส่งผ่าน NP · 0% · A23 เท็จ) ⇒ ยกเลิกสำเร็จ ไม่มีแถว CANCELLATION · คอมฯ PENDING claw 0", async () => {
    needA4(); const b = await mkConf("NP0", { pct: 0, prod: "NP", remit: 700_000 - 105_000 + 3_150 }); /* ORACLE-EDIT A1.5a4 รอบ 1 (ผู้สร้าง O-1 · จริง): สินค้า NP ไม่มีค่าอุทยาน ⇒ ยอดส่งร้าน 598,150 */ const h0 = String((await headOf(b.acc))?.b); await execCase(b, {}, null, ["PENDING", 0], h0, await sumOf(b.id));
  });
  await st("X-9", "[service] เหตุไม่ใช่ลูกค้า (EXTERNAL · MIN_NOT_MET · SHOP_FAULT) บนรอบขั้น 0% ⇒ คืนเต็มตาม shopCancelRefund 100% ⇒ −718,150 ทุกเหตุ", async () => {
    needA4(); for (const k of ["EXTERNAL", "MIN_NOT_MET", "SHOP_FAULT"]) { const b = await mkConf("GEN", { pct: 0 }); V(await cx(b, { reasonKind: k, reason: "เรือเสีย" }), k); eq(Number((await cxRows(b.id))[0]?.amountSatang), -718_150, k); }
  });

  // ═══════════════ SE ที่นั่ง ═══════════════
  section("SE", "ที่นั่งคืน: สาธารณะ · โควตา 5b (ก่อนวันคืน X25 จริง) · 5c (หลังคืน) · รอบที่ร้านยกเลิก ⇒ สาธารณะเสมอ (ปัก MINOR 13)");
  await st("SE-1", "[service] การจองจากที่สาธารณะ ⇒ sold −2 · held/reserved เท่าเดิม · I1–I12", async () => {
    needA4(); const b = await mkConf("GEN", { pct: 100 }); const s0 = await seats(b.dep); V(await cx(b, { reasonKind: "EXTERNAL", reason: "คลื่นลม" }), "ยกเลิก");
    const s1 = await seats(b.dep); eq([s0[0]! - s1[0]!, s1[1]! - s0[1]!, s1[2]! - s0[2]!], [2, 0, 0], "ที่นั่ง"); eq(await invI([tA]), [], "ค่าคงที่");
  });
  await st("SE-2", "[service] 5b: การจองจากโควตา 2 ที่ (SEA · X25 จริง · ยังไม่ถึงวันคืน) ⇒ sold −2 · reserved +2 · used −2 · rtp เท่าเดิม", async () => {
    needA4(); const b = await mkConf("SEA", { pct: 100, allot: true }); const s0 = await seats(b.dep), a0 = await allotRow(b.allot!); eq(Number(a0.used), 2, "ฟิกซ์เจอร์ used 2");
    V(await cx(b, { reasonKind: "EXTERNAL", reason: "คลื่นลม" }), "ยกเลิก"); const s1 = await seats(b.dep), a1 = await allotRow(b.allot!);
    eq([s0[0]! - s1[0]!, s1[2]! - s0[2]!, Number(a0.used) - Number(a1.used), Number(a1.rtp) - Number(a0.rtp)], [2, 2, 2, 0], "5b"); eq(await invI([tA]), [], "ค่าคงที่");
  });
  await st("SE-3", "[service] 5c: โควตาที่คืนแล้ว (releasedAt ตั้ง) ⇒ sold −2 · used −2 · rtp +2 · reserved เท่าเดิม", async () => {
    needA4(); const b = await mkConf("SEA", { pct: 100, allot: true }); await q(`UPDATE "AgentAllotment" SET "releasedAt" = now(), "releasedQty" = 0 WHERE id = $1`, [b.allot]);
    const s0 = await seats(b.dep), a0 = await allotRow(b.allot!); V(await cx(b, { reasonKind: "EXTERNAL", reason: "คลื่นลม" }), "ยกเลิก"); const s1 = await seats(b.dep), a1 = await allotRow(b.allot!);
    eq([s0[0]! - s1[0]!, s1[2]! - s0[2]!, Number(a0.used) - Number(a1.used), Number(a1.rtp) - Number(a0.rtp)], [2, 0, 2, 2], "5c"); eq(await invI([tA]), [], "ค่าคงที่");
  });
  await st("SE-4", "[service] ปัก MINOR 13: รอบที่ร้านยกเลิก (CANCELLED) + โควตายังไม่คืน (X25 จริง) ⇒ SHOP_FAULT ⇒ คืนสาธารณะเสมอ: used −2 · rtp +2 · reserved เท่าเดิม", async () => {
    needA4(); const b = await mkConf("SEA", { pct: 100, allot: true }); V(await cancelDep(b.dep, 1), "ร้านยกเลิกรอบ"); const s0 = await seats(b.dep), a0 = await allotRow(b.allot!);
    V(await cx(b, { reasonKind: "SHOP_FAULT", reason: "ร้านยกเลิกรอบ" }), "ยกเลิก"); const s1 = await seats(b.dep), a1 = await allotRow(b.allot!);
    eq([s1[2]! - s0[2]!, Number(a0.used) - Number(a1.used), Number(a1.rtp) - Number(a0.rtp)], [0, 2, 2], "รอบที่ยกเลิก ⇒ สาธารณะ"); eq(await invI([tA]), [], "ค่าคงที่");
  });

  // ═══════════════ G ปฏิเสธ ═══════════════
  section("G", "ปฏิเสธ: สิทธิ์ · เหตุลูกค้าหลังออกเดินทาง · สัญญา (OQ121) · ไม่ใช่เอเจนซี่ · ยกเลิกแล้ว · version · รอบที่ร้านยกเลิก · รูปอินพุต — ไม่เขียนทุกข้อ");
  await st("G-1", "[service] สิทธิ์ trips.refund.approve: พนักงานดูอย่างเดียว ⇒ FORBIDDEN (EXECUTE และ QUOTE) ไม่เขียน · พนักงานที่มี trips.refund.approve ⇒ ok", async () => {
    needA4(); const b = await mkConf("GEN", { pct: 100 }); const s0 = await snapB(b);
    codeR(await cx(b, {}, "rv"), "FORBIDDEN", "ดูอย่างเดียว EXECUTE"); codeR(await qt(b, {}, "rv"), "FORBIDDEN", "ดูอย่างเดียว QUOTE"); eq(await snapB(b), s0, "ไม่เขียน");
    V(await cx(b, {}, "ra"), "มีสิทธิ์");
  });
  await st("G-2", "[service] MINOR 10: เหตุ CUSTOMER เมื่อ now ≥ startsAt ⇒ STATE_CONFLICT DEPARTURE_STARTED (QUOTE ด้วย) ไม่เขียน · เหตุ EXTERNAL หลังออกเดินทางยังได้", async () => {
    needA4(); const b = await mkConf("GEN", { pct: 100 }); await q(`UPDATE "TripDeparture" SET "startsAt" = now() - interval '1 hour', "cutoffAt" = now() - interval '2 hours' WHERE id = $1`, [b.dep]); const s0 = await snapB(b);
    codeR(await cx(b), "STATE_CONFLICT", "หลังออกเดินทาง", "DEPARTURE_STARTED"); codeR(await qt(b), "STATE_CONFLICT", "QUOTE", "DEPARTURE_STARTED"); eq(await snapB(b), s0, "ไม่เขียน");
    V(await cx(b, { reasonKind: "EXTERNAL", reason: "พายุ" }), "EXTERNAL หลังออกเดินทาง");
  });
  await st("G-3", "[service] OQ121: บัญชี CONTRACT + CUSTOMER ⇒ FORBIDDEN AGENCY_NOT_ENABLED reason CANCEL_POLICY_CONTRACT ข้อความไทยตามใบทุกตัวอักษร (QUOTE + EXECUTE) ไม่เขียน", async () => {
    needA4(); const b = await mkConf("CTR", { pct: 100 }); FX.ctr = b; const s0 = await snapB(b);
    for (const r of [await cx(b), await qt(b)]) { codeR(r, "FORBIDDEN", "สัญญา", "CANCEL_POLICY_CONTRACT"); eq(msgOf(r), "นโยบายยกเลิกตามสัญญาเอเจนซี่ยังไม่รองรับในรุ่นนี้ — ใช้เหตุ 'ร้าน/ภายนอก' (คืนเต็ม) แล้วบันทึกค่ายกเลิกตามสัญญาเป็น 'ปรับยอด' ที่มีผู้อนุมัติ", "ข้อความ"); }
    eq(await snapB(b), s0, "ไม่เขียน");
  });
  await st("G-4", "[service] OQ121 ทางปฏิบัติครบสามขั้น: (1) CTR เหตุ EXTERNAL ⇒ −718,150 (หัวสมุด 0) (2) requestAgentAdjustApproval +200,000 OTHER → คนที่สองอนุมัติ (3) adjustAgentLedger ⇒ ADJUSTMENT +200,000 · หัวสมุด 200,000 = ค่ายกเลิกตามสัญญา", async () => {
    needA4(); const b = FX.ctr as Bk | undefined; ok(b, "G-3 ยังไม่ผ่าน"); V(await cx(b!, { reasonKind: "EXTERNAL", reason: "ยกเลิกตามสัญญาเอเจนซี่ ข้อ 7" }), "EXTERNAL"); eq((await headOf(b!.acc))?.b, "0", "หลังยกเลิก");
    const k = key("aj"); const r = await call(AG("requestAgentAdjustApproval"), { tenantId: tA, actorUserId: USR.s1 }, { agentAccountId: b!.acc, unitId: null, amountSatang: 200_000, reasonCode: "OTHER", idempotencyKey: k }, { now: now() });
    const id = String(R(r.value ?? r).requestId ?? ""); ok(id, `ขออนุมัติ: ${fmt(r)}`);
    await q(`UPDATE "ApprovalRequest" SET status = 'APPROVED'::"ApprovalStatus", "decidedAt" = now() WHERE id = $1`, [id]); await insertRow("ApprovalDecision", { id: rid("ad"), tenantId: tA, requestId: id, stepOrder: 1, decidedById: USR.s2, decision: "APPROVED" });
    V(await call(AG("adjustAgentLedger"), { tenantId: tA, actorUserId: USR.s1 }, { agentAccountId: b!.acc, unitId: null, amountSatang: 200_000, reasonCode: "OTHER", reason: "ค่ายกเลิกตามสัญญาเอเจนซี่ ข้อ 7", approvalId: id, idempotencyKey: k }, { now: now() }), "ปรับยอด");
    eq((await headOf(b!.acc))?.b, "200000", "ยอดตามสัญญา");
  });
  await st("G-5", "[service] ไม่ใช่การจองเอเจนซี่ / ไม่ CONFIRMED ⇒ NOT_FOUND ข้อความเดียวทุกไบต์: การจองตรง CONFIRMED · การจองเอเจนซี่ PAY_NOW ที่ยัง HOLD · การจองร้าน B · id ที่ไม่มี — ไม่เขียน", async () => {
    needA4(); const d = await mkDep(); const dir = await mkDirect(d); await ladder(d, 100); const h = await fxHold(d, ACC.PNH!); const pv = V(await confirmTx(V(await prep(ACC.PNH!, h, {}, { now: now() }), "prep")), "PAY_NOW HOLD"); eq(pv.status, "HOLD", "HOLD");
    const dB = await mkDep("B"); const bB = rid("bkb"); const k = key("g5"); // การจองเอเจนซี่ดิบของร้าน B (แถวตรง · ฟิกซ์เจอร์)
    await insertRow("TripBooking", { id: bB, tenantId: tB, unitId: uB, code: `TR-QC-${hex(3)}`, publicTokenHash: hex(32), status: "CONFIRMED", productId: PRD.B!.id, departureId: dB, travelDate: DEP_DATE, channel: "AGENT_PORTAL", agentAccountId: ACC.BB, collectMode: "AGENT", payMethod: "CREDIT", contactRoute: "VIA_AGENT",
      currency: "THB", grossSatang: 820_000, discountSatang: 0, agentDiscountSatang: 0, passThroughSatang: 120_000, vatSatang: 0, commissionSatang: 105_000, commissionVatSatang: 0, whtSatang: 3_150, netToShopSatang: R0, accountingState: "NONE", policySnapshot: "{}" });
    const rs = [await cx(dir, { idempotencyKey: k }), await cx(String(pv.bookingId), { idempotencyKey: k }), await cx(bB, { idempotencyKey: k, expectedVersion: 0 }), await cx(rid("bghost"), { idempotencyKey: k, expectedVersion: 0 })];
    codeR(rs[0]!, "NOT_FOUND", "การจองตรง"); eq(new Set(rs.map((r) => JSON.stringify(r))).size, 1, `ผลต่างกัน ${rs.map((r) => fmt(r).slice(0, 60)).join(" | ")}`);
    eq([(await bk(dir)).status, (await bk(String(pv.bookingId))).status], ["CONFIRMED", "HOLD"], "ไม่เขียน");
  });
  // ORACLE-EDIT A1.5a4 รอบ 2 (มติ m-3 = สัญญา): เดิมคาด "คีย์ใหม่ ⇒ NOT_FOUND" (พฤติกรรมก่อนมติ) — m-3 กำหนดการจองเอเจนซี่ของร้านนี้ที่ CANCELLED แล้ว (คีย์ใหม่/QUOTE) ⇒ STATE_CONFLICT ALREADY_CANCELLED
  //   + เพิ่มกันรั่ว: การจองตรงที่ยกเลิกแล้ว / การจองเอเจนซี่ที่ยกเลิกแล้วของร้าน B ⇒ NOT_FOUND เท่ากับ id ที่ไม่มีทุกไบต์ (ALREADY_CANCELLED ต้องไม่บอกการมีอยู่ข้ามร้าน/ข้ามชนิด)
  await st("G-6", "[service] ยกเลิกแล้ว (m-3): คีย์ใหม่ EXECUTE ⇒ STATE_CONFLICT ALREADY_CANCELLED + ข้อความไทย · QUOTE ⇒ เหมือนกัน · ไม่เขียน · คีย์เดิม ⇒ replayed true ผลเดิม · แถว CANCELLATION ยัง 1 · กันรั่ว: การจองตรง CANCELLED · การจองเอเจนซี่ CANCELLED ของร้าน B ⇒ NOT_FOUND เท่ากับ id ที่ไม่มีทุกไบต์", async () => {
    needA4(); const b = await mkConf("GEN", { pct: 100 }); const k = key("g6"); const v1 = V(await cx(b, { idempotencyKey: k }), "แรก"); const s0 = await noWrite(b);
    const rN = await cx(b), rQ = await qt(b); for (const [r, w] of [[rN, "คีย์ใหม่"], [rQ, "QUOTE"]] as const) { codeR(r, "STATE_CONFLICT", w, "ALREADY_CANCELLED"); eq(msgOf(r), ALREADY_TH, `${w} ข้อความ`); }
    eq(await noWrite(b), s0, "ไม่เขียน");
    const v2 = V(await cx(b, { idempotencyKey: k, expectedVersion: Number(v1.version ?? 0) - 1 }), "ซ้ำ"); eq([v2.replayed, (await cxRows(b.id)).length, v2.cancellationSatang, v2.version], [true, 1, v1.cancellationSatang, v1.version], "ซ้ำ");
    const dir = await mkDirect(await mkDep()); await q(`UPDATE "TripBooking" SET status = 'CANCELLED' WHERE id = $1`, [dir]);
    const dB = await mkDep("B"); const bB = rid("bkb6"); const k2 = key("g6n");
    await insertRow("TripBooking", { id: bB, tenantId: tB, unitId: uB, code: `TR-QC-${hex(3)}`, publicTokenHash: hex(32), status: "CANCELLED", productId: PRD.B!.id, departureId: dB, travelDate: DEP_DATE, channel: "AGENT_PORTAL", agentAccountId: ACC.BB, collectMode: "AGENT", payMethod: "CREDIT", contactRoute: "VIA_AGENT",
      currency: "THB", grossSatang: 820_000, discountSatang: 0, agentDiscountSatang: 0, passThroughSatang: 120_000, vatSatang: 0, commissionSatang: 105_000, commissionVatSatang: 0, whtSatang: 3_150, netToShopSatang: R0, accountingState: "NONE", policySnapshot: "{}" });
    const nf = [await ex0(dir, { idempotencyKey: k2, expectedCancellationSatang: -1 }), await ex0(bB, { idempotencyKey: k2, expectedCancellationSatang: -1 }), await ex0(rid("bghost6"), { idempotencyKey: k2, expectedCancellationSatang: -1 })];
    codeR(nf[0]!, "NOT_FOUND", "การจองตรง CANCELLED"); eq(new Set(nf.map((r) => JSON.stringify(r))).size, 1, `ผลต่างกัน ${nf.map((r) => fmt(r).slice(0, 80)).join(" | ")}`);
    const qn = [await call(T("cancelAgencyBooking"), sCtx(), { bookingId: dir, mode: "QUOTE", reasonKind: "EXTERNAL", reason: "x" }), await call(T("cancelAgencyBooking"), sCtx(), { bookingId: rid("bghost6q"), mode: "QUOTE", reasonKind: "EXTERNAL", reason: "x" })];
    eq(new Set(qn.map((r) => JSON.stringify(r))).size, 1, `QUOTE ผลต่างกัน ${qn.map((r) => fmt(r).slice(0, 80)).join(" | ")}`);
  });
  await st("G-7", "[service] expectedVersion ผิด ⇒ STATE_CONFLICT ไม่เขียน · รูปอินพุตผิด (เหตุยาว 121 · ไม่มีเหตุ · mode อื่น · reasonKind อื่น) ⇒ VALIDATION ไม่เขียน", async () => {
    needA4(); const b = await mkConf("GEN", { pct: 100 }); const s0 = await snapB(b); const v = Number((await bk(b.id)).version);
    codeR(await cx(b, { expectedVersion: v + 1 }), "STATE_CONFLICT", "version"); for (const o of [{ reason: "ก".repeat(121) }, { reason: "" }, { mode: "PREVIEW" }, { reasonKind: "WEATHER" }]) codeR(await cx(b, o), "VALIDATION", `รูป ${fmt(o)}`);
    eq(await snapB(b), s0, "ไม่เขียน");
  });
  // ORACLE-EDIT A1.5a4 รอบ 2 (มติ m-1 m-3 = สัญญา): ข้อใหม่
  await st("G-8", "[service] m-1 m-3 รูปคำขอ EXECUTE: ไม่มี idempotencyKey ⇒ VALIDATION details.field idempotencyKey · ไม่มี expectedCancellationSatang ⇒ VALIDATION details.field expectedCancellationSatang · ไม่เขียนทั้งสอง · ตัวควบคุม: QUOTE ไม่ต้องมีทั้งสองช่อง ⇒ ok", async () => {
    needA4(); const b = await mkConf("GEN", { pct: 100 }); const v = Number((await bk(b.id)).version); const s0 = await noWrite(b);
    const r1 = await ex0(b, { expectedVersion: v, expectedCancellationSatang: -718_150 }), r2 = await ex0(b, { expectedVersion: v, idempotencyKey: key("g8") });
    codeR(r1, "VALIDATION", "ไม่มีคีย์"); eq(R(r1.details).field, "idempotencyKey", "field คีย์"); codeR(r2, "VALIDATION", "ไม่มียอด"); eq(R(r2.details).field, "expectedCancellationSatang", "field ยอด");
    eq(await noWrite(b), s0, "ไม่เขียน"); V(await call(T("cancelAgencyBooking"), sCtx(), { bookingId: b.id, mode: "QUOTE", reasonKind: "EXTERNAL", reason: "ถามยอด" }), "QUOTE ไม่ต้องมีคีย์/ยอด");
  });
  await st("G-9", "[service] m-1 ยอดที่ส่งไม่ตรงยอดใต้ล็อก (ต่าง 1 สตางค์ · เวลาเดียวกัน) ⇒ PRICE_CHANGED reason CANCELLATION_CHANGED · details.quote = ใบเสนอใหม่ (−718,150) · ข้อความไทย · ไม่มีการเขียนใด (การจอง/สมุด/คอมฯ/ที่นั่ง/หัวสมุด/แถวผล/audit/outbox) · ตัวควบคุม: ส่งยอดตาม details.quote ⇒ ok −718,150", async () => {
    needA4(); const b = await mkConf("GEN", { pct: 100 }); const v = Number((await bk(b.id)).version); const s0 = await noWrite(b);
    const r = await ex0(b, { expectedVersion: v, idempotencyKey: key("g9"), expectedCancellationSatang: -718_149 }); codeR(r, "PRICE_CHANGED", "ยอดต่าง", "CANCELLATION_CHANGED");
    const nq = R(R(r.details).quote); eq([nq.cancellationSatang, nq.refundBp, nq.keepSatang], [-718_150, 10_000, 0], "ใบเสนอใหม่"); ok(/[\u0E00-\u0E7F]/.test(msgOf(r)), `ข้อความไทย ${msgOf(r)}`);
    eq(await noWrite(b), s0, "ไม่เขียน");
    V(await ex0(b, { expectedVersion: v, idempotencyKey: key("g9b"), expectedCancellationSatang: Number(nq.cancellationSatang) }), "ตัวควบคุม"); eq(Number((await cxRows(b.id))[0]?.amountSatang), -718_150, "แถว");
  });

  // ═══════════════ I กันซ้ำ ═══════════════
  section("I", "กันซ้ำ · ยกเลิกสองคนพร้อมกัน");
  await st("I-1", "[service] คีย์เดียว ×5 พร้อมกัน ⇒ แถว CANCELLATION 1 · ผลอื่น replayed · ไม่มี 40P01/throw · ที่นั่งคืนครั้งเดียว", async () => {
    needA4(); const b = await mkConf("GEN", { pct: 100 }); const s0 = await seats(b.dep); const k = key("i1"); const v = Number((await bk(b.id)).version);
    const ex = await expFor(b.id, { reasonKind: "EXTERNAL" }, "oa"); const rs = await withTimer(Promise.all(Array.from({ length: 5 }, () => call(T("cancelAgencyBooking"), sCtx(), { bookingId: b.id, mode: "EXECUTE", reasonKind: "EXTERNAL", reason: "คลื่นลม", expectedVersion: v, idempotencyKey: k, ...ex }))), 120_000, "I-1");
    ok(!rs.some((r) => isDeadlock(r) || r.ok === "THROW"), `40P01/throw ${fmt(rs.filter((r) => r.ok !== true).slice(0, 2))}`); ok(rs.every((r) => r.ok === true), `ผล ${fmt(rs.filter((r) => r.ok !== true).slice(0, 2))}`);
    eq([(await cxRows(b.id)).length, s0[0]! - (await seats(b.dep))[0]!, rs.filter((r) => R(r.value).replayed !== true).length], [1, 2, 1], "ครั้งเดียว");
  });
  await st("I-2", "[service] สองคนยกเลิกพร้อมกัน (คนละคีย์) ⇒ สำเร็จ 1 · อีกคน NOT_FOUND/STATE_CONFLICT · แถว 1 · ไม่มี 40P01 · ค่าคงที่ต่อการจอง", async () => {
    needA4(); const b = await mkConf("GEN", { pct: 100 }); const rs = await withTimer(Promise.all([cx(b, { reasonKind: "EXTERNAL", reason: "ก" }), cx(b, { reasonKind: "EXTERNAL", reason: "ข" })]), 120_000, "I-2");
    ok(!rs.some(isDeadlock), "40P01"); eq([rs.filter((r) => r.ok === true).length, rs.filter((r) => r.code === "STATE_CONFLICT" && reasonOf(r) === "ALREADY_CANCELLED").length, (await cxRows(b.id)).length], [1, 1, 1], `ผล ${fmt(rs.filter((r) => r.ok !== true))}`); eq(await allInv(), [], "ค่าคงที่"); // ORACLE-EDIT A1.5a4 รอบ 2: m-3 ⇒ ผู้แพ้ = STATE_CONFLICT ALREADY_CANCELLED (เดิมรับ NOT_FOUND ด้วย)
  });
  // ORACLE-EDIT A1.5a4 รอบ 2: ข้อใหม่ (ผู้คุมสั่ง)
  await st("I-3", "[service] EXECUTE ×4 พร้อมกัน คีย์ต่างกันทุกตัว (ยอดถูกจาก QUOTE เดียว · CC4 หัวสมุด 0 → 718,150) ⇒ สำเร็จ 1 (replayed false) · อีก 3 STATE_CONFLICT ALREADY_CANCELLED · แถว CANCELLATION 1 −718,150 · audit 1 · event cancelled 1 · ที่นั่งคืนครั้งเดียว (sold −2) · หัวสมุด 0 · Σ การจอง 0 · คอมฯ VOID 105,000 · ไม่มี 40P01/throw · ค่าคงที่", async () => {
    needA4(); const b = await mkConf("CC4", { pct: 100 }); eq((await headOf(b.acc))?.b, String(R0), "ก่อน (0 + 718,150)"); const s0 = await seats(b.dep); const v = Number((await bk(b.id)).version);
    const qv = V(await call(T("cancelAgencyBooking"), sCtx(), { bookingId: b.id, mode: "QUOTE", reasonKind: "EXTERNAL", reason: "ถามยอด" }), "QUOTE"); eq(qv.cancellationSatang, -718_150, "QUOTE");
    const rs = await withTimer(Promise.all([0, 1, 2, 3].map((i) => ex0(b, { reason: `พร้อมกัน ${i}`, expectedVersion: v, idempotencyKey: key(`i3${i}`), expectedCancellationSatang: -718_150 }))), 180_000, "I-3");
    ok(!rs.some((r) => isDeadlock(r) || r.ok === "THROW"), `40P01/throw ${fmt(rs.filter((r) => r.ok !== true && r.ok !== false).slice(0, 2))}`);
    eq([rs.filter((r) => r.ok === true && R(r.value).replayed === false).length, rs.filter((r) => r.code === "STATE_CONFLICT" && reasonOf(r) === "ALREADY_CANCELLED").length], [1, 3], `ผล ${fmt(rs.filter((r) => r.ok !== true).slice(0, 3))}`);
    const audits = await countOf(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.booking.agency_cancel' AND "targetId" = $2`, [tA, b.id]);
    const evs = await countOf(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1 AND type = 'trips.booking.cancelled' AND payload::text LIKE $2`, [tA, `%${b.id}%`]);
    const rows = await cxRows(b.id); const c = await commOf(b.id);
    eq([rows.length, Number(rows[0]?.amountSatang), audits, evs, s0[0]! - (await seats(b.dep))[0]!, (await headOf(b.acc))?.b, await sumOf(b.id), c.status, Number(c.clawbackSatang)], [1, -718_150, 1, 1, 2, "0", 0, "VOID", 105_000], "ครั้งเดียว · เลขคิดมือ");
    eq(await allInv(), [], "ค่าคงที่");
  });

  // ═══════════════ C พร้อมกัน ═══════════════
  section("C", "พร้อมกัน: ยกเลิก ∥ รับยอดส่ง ∥ ตัวกวาด ∥ ร้านยกเลิกรอบ ∥ ยืนยันใบอื่นของเอเจนซี่เดียว — ไม่มี 40P01 · ค่าคงที่ (I · L · ต่อการจอง)");
  await st("C-1", "[service] ยกเลิก (CONFIRMED) ∥ ยืนยันอีกใบของบัญชีเดียว ∥ รับยอดส่งของ PAY_NOW อีกบัญชี ∥ ตัวกวาด runExpireHolds ⇒ ทุกตัวจบ · ไม่มี 40P01/throw · seq ของสมุดต่อกันไม่มีช่อง · ค่าคงที่ทั้งหมด", async () => {
    needA4(); const b = await mkConf("RACE", { pct: 100 }); const d2 = await mkDep(); await ladder(d2, 100); const h2 = await fxHold(d2, ACC.RACE!); const p2 = V(await prep(ACC.RACE!, h2, {}, { now: now() }), "prep2");
    const dP = await mkDep(); await ladder(dP, 100); const hP = await fxHold(dP, ACC.PNH!); const pv = V(await confirmTx(V(await prep(ACC.PNH!, hP, {}, { now: now() }), "prepP")), "PAY_NOW"); const bP = await bk(String(pv.bookingId));
    const rs = await withTimer(Promise.all([cx(b, { reasonKind: "EXTERNAL", reason: "คลื่นลม" }), confirmTx(p2), call(T("recordAgencyRemittance"), sCtx(), { bookingId: bP.id, expectedVersion: Number(bP.version), amountSatang: R0, tender: "TRANSFER", receivedAt: new Date(Date.now() - HOUR), reference: refDigits(), idempotencyKey: key("c1") }), call(T("runExpireHolds"), now(), { tenantIds: [tA] })]), 180_000, "C-1");
    ok(!rs.some((r) => isDeadlock(r) || r.ok === "THROW"), `40P01/throw ${fmt(rs.filter((r) => r.ok !== true).slice(0, 2))}`); eq(rs.slice(0, 3).map((r) => r.ok), [true, true, true], `ผล ${fmt(rs.filter((r) => r.ok !== true).slice(0, 2))}`);
    const seqs = (await rowsOf(ACC.RACE!)).map((r) => Number(r.seq)); eq(seqs, seqs.map((_, i) => i + 1), "seq ต่อกัน"); eq(await allInv(), [], "ค่าคงที่");
  });
  await st("C-2", "[service] ยกเลิกการจองเอเจนซี่ ∥ ร้านยกเลิกรอบเดียวกัน ⇒ ผลเดียวที่สอดคล้อง: (ก) ยกเลิกก่อน ⇒ การจอง CANCELLED ไม่มีแถวผล หรือ (ข) รอบก่อน ⇒ แถวผล AGENCY_MONEY_HELD แล้วการยกเลิกเหตุ CUSTOMER ถูกปฏิเสธ (VALIDATION REASON_KIND_ON_CANCELLED_DEPARTURE) · ไม่มี 40P01 · ค่าคงที่", async () => {
    needA4(); const b = await mkConf("RACE", { pct: 100 }); const rs = await withTimer(Promise.all([cx(b), cancelDep(b.dep, 1)]), 180_000, "C-2"); ok(!rs.some(isDeadlock), "40P01");
    const st0 = String((await bk(b.id)).status), oc = await outcomeOf(b.id); INFO.push(`C-2: ยกเลิก ${rs[0]!.ok === true ? "ok" : String(rs[0]!.code)} · ยกเลิกรอบ ${rs[1]!.ok === true ? "ok" : String(rs[1]!.code)} · การจอง ${st0} · แถวผล ${String(oc)}`);
    ok((rs[0]!.ok === true && st0 === "CANCELLED" && oc === null) || (rs[0]!.ok === false && st0 === "CONFIRMED" && oc === "AGENCY_MONEY_HELD"), `สภาพผสม: ${fmt(rs).slice(0, 200)}`); eq(await allInv(), [], "ค่าคงที่");
  });

  // ═══════════════ D รอบที่ร้านยกเลิก (OQ117) ═══════════════
  section("D", "รอบที่ร้านยกเลิก: AGENCY_MONEY_HELD → ยกเลิกทางนี้ 100% ⇒ AGENCY_SETTLED · การ์ด · งานเลยเส้นตาย · ตัวควบคุมการจองตรง");
  const summaryOf = async (dep: string): Promise<Rec> => { const td = DBI.mod?.tenantDb as AnyFn; return R(await fn(CDEP, "departureCancelSummaryOf", "cancel-departure")(td({ tenantId: tA, unitId: uA }), { tenantId: tA, unitId: uA }, dep, now())); };
  await st("D-1", "[service] รอบมีการจองเอเจนซี่ (DEPA) + การจองตรง · ร้านยกเลิกรอบ (EXTERNAL) ⇒ เอเจนซี่ AGENCY_MONEY_HELD · ไม่มีแถวสมุดอัตโนมัติ (OQ117) · ตรง PENDING", async () => {
    const b = await mkConf("DEPA", { pct: 100 }); const dir = await mkDirect(b.dep); const n0 = (await ledgerOf(b.id)).length; V(await cancelDep(b.dep, 2), "ร้านยกเลิกรอบ");
    eq([await outcomeOf(b.id), await outcomeOf(dir), (await ledgerOf(b.id)).length], ["AGENCY_MONEY_HELD", "PENDING", n0], "แถวผล/สมุด"); FX.dep = { b, dir };
  });
  await st("D-2", "[service] เหตุ CUSTOMER บนรอบที่ร้านยกเลิก ⇒ VALIDATION REASON_KIND_ON_CANCELLED_DEPARTURE ไม่เขียน · SHOP_FAULT 100% ⇒ CANCELLATION −718,150 · แถวผล AGENCY_MONEY_HELD → AGENCY_SETTLED · การจอง CANCELLED · หัวสมุดกลับ", async () => {
    needA4(); const x = FX.dep as { b: Bk; dir: string } | undefined; ok(x, "D-1 ยังไม่ผ่าน"); const s0 = await snapB(x!.b);
    codeR(await cx(x!.b), "VALIDATION", "CUSTOMER บนรอบที่ยกเลิก", "REASON_KIND_ON_CANCELLED_DEPARTURE"); eq(await snapB(x!.b), s0, "ไม่เขียน");
    V(await cx(x!.b, { reasonKind: "SHOP_FAULT", reason: "ร้านยกเลิกรอบ" }), "SHOP_FAULT");
    eq([Number((await cxRows(x!.b.id))[0]?.amountSatang), await outcomeOf(x!.b.id), (await bk(x!.b.id)).status, await sumOf(x!.b.id)], [-718_150, "AGENCY_SETTLED", "CANCELLED", 0], "ปิด");
  });
  await st("D-3", "[service] การ์ดรอบ: status.agencySettled 1 · agencyHeld 0 · agencyLedgerSatang 0 · recon ไม่นับเป็นรอ · ตัวควบคุม: การจองตรง pending 1", async () => {
    needA4(); const x = FX.dep as { b: Bk; dir: string } | undefined; ok(x, "D-1 ยังไม่ผ่าน"); const s = R((await summaryOf(x!.b.dep)).status);
    eq([s.agencySettled, s.agencyHeld, s.agencyLedgerSatang ?? 0, s.pending], [1, 0, 0, 1], "การ์ด");
  });
  await st("D-4", "[service] งานเลยเส้นตาย runDepartureCancelDefault ×2 (หลัง decideBy) ⇒ แถวผล AGENCY_SETTLED ไม่เปลี่ยน · การจองเอเจนซี่ไม่ถูกแตะ · ตัวควบคุม: การจองตรงถูกงานปิด (≠ PENDING)", async () => {
    needA4(); const x = FX.dep as { b: Bk; dir: string } | undefined; ok(x, "D-1 ยังไม่ผ่าน"); const s0 = await snapNoSeats(x!.b); /* ORACLE-EDIT A1.5a4 รอบ 1 (ผู้สร้าง O-4 · จริง): ตัวนับที่นั่งของรอบเปลี่ยนโดยชอบจากการจองตรงที่งานปิด */ const later = new Date(Date.now() + 40 * DAY);
    for (let i = 0; i < 2; i++) await T("runDepartureCancelDefault")(later, { tenantIds: [tA] });
    eq([await outcomeOf(x!.b.id), await snapNoSeats(x!.b)], ["AGENCY_SETTLED", s0], "ไม่แตะ"); ok((await outcomeOf(x!.dir)) !== "PENDING", "ตัวควบคุม: การจองตรงต้องถูกปิด");
  });

  // ═══════════════ DC ตัวควบคุมการจองตรง ═══════════════
  section("DC", "ตัวควบคุมการจองตรงของบรรทัดที่ใช้ร่วม (บริการจริง)");
  await st("DC-1", "[service] cancelTripBooking บนการจองเอเจนซี่ CONFIRMED ยังปฏิเสธ (ทางเดียวคือ a4) · บนการจองตรงที่ยังไม่จ่าย (bookTripsNow) EXECUTE ⇒ ok ตามทางเดิม (สถานะจดไว้) · ไม่มีแถวสมุดเอเจนซี่", async () => {
    const b = await mkConf("GEN", { pct: 100 }); const ra = await call(T("cancelTripBooking"), staffCtx(), { bookingId: b.id, mode: "EXECUTE", reason: "ลูกค้ายกเลิก", idempotencyKey: key("d1") }); ok(ra.ok !== true, "ทางเดิมรับการจองเอเจนซี่"); INFO.push(`DC-1: cancelTripBooking การจองเอเจนซี่ ⇒ ${String(ra.code)} ${String(reasonOf(ra) ?? "")}`);
    const x = { id: await mkDirect(await mkDep()) }; const r = await call(T("cancelTripBooking"), staffCtx(), { bookingId: x.id, mode: "EXECUTE", reason: "ลูกค้ายกเลิก", idempotencyKey: key("d1b") });
    INFO.push(`DC-1: cancelTripBooking การจองตรง ⇒ ${r.ok === true ? "ok" : `${String(r.code)} ${String(reasonOf(r) ?? "")}`}`); ok(r.ok === true, `การจองตรง: ${fmt(r)}`); INFO.push(`DC-1: สถานะการจองตรงหลัง EXECUTE = ${String((await bk(x.id)).status)} · ผล ${fmt(r.value).slice(0, 120)}`); eq((await ledgerOf(x.id)).length, 0, "สมุด");
  });
  await st("DC-2", "[service] การ์ดของรอบที่ไม่มีเอเจนซี่ (ร้านยกเลิก · การจองตรงล้วน) ⇒ agencySettled 0/ไม่มี · agencyHeld 0 · pending 1 (เท่าเดิม)", async () => {
    const d = await mkDep(); await mkDirect(d); V(await cancelDep(d, 1), "ยกเลิกรอบ"); const s = R((await summaryOf(d)).status); eq([s.agencySettled ?? 0, s.agencyHeld, s.pending], [0, 0, 1], "การ์ด");
  });


  // ═══════════════ ข้อเพิ่มรอบ 1 (ผู้คุม: สิ่งที่ยังไม่พิสูจน์) ═══════════════
  section("SX", "เพิ่มรอบ 1: โควตาหลายแถว + สาธารณะ · QUOTE/EXECUTE ข้ามขั้น · รายการรอ · พายุ");
  await st("SX-1", "[service] ที่นั่งผสม: โควตา 2 ที่ + สาธารณะ 2 ที่ (ผู้ใหญ่ 3 · เด็ก 1 ⇒ บรรทัดผู้ใหญ่แบ่ง 2 โควตา + 1 สาธารณะ · เด็กสาธารณะ) ⇒ ยกเลิก EXTERNAL (X25 จริง ยังไม่คืน) ⇒ sold −4 · reserved +2 · used −2 · rtp เท่าเดิม · I1–I12 — หมายเหตุ: 'หลายแถวโควตา' ต่อการจองเดียวเกิดไม่ได้ (unique AgentAllotment(agentAccountId, productKind, slotId) · hold มี allotmentId เดียว)", async () => { // ORACLE-EDIT A1.5a4 รอบ 1
    needA4(); const acc = ACC.SEA!; const d = await mkDep(); await ladder(d, 100); const a1 = await fxAllot(d, acc, 2); const h = await fxHold(d, acc, { allot: a1, qa: 2, qp: 2 } as { allot: string; qa: number });
    const pax = [{ paxTypeId: PRD.A.pt.ADULT, qty: 3 }, { paxTypeId: PRD.A.pt.CHILD, qty: 1 }]; await AG("installAgencyPricingPort")();
    const qv = V(await call(T("quoteTripLine"), agentCtx(acc), { productKind: "TRIP", unitId: uA, productId: PRD.A.id, slotId: d, optionId: PRD.A.opt, pax, extras: [] }), "quote"); const remit = Number(R(qv.agent ?? R(qv.commission)).remitToShopSatang);
    const v = V(await confirmTx(V(await prep(acc, h, { pax, expectedRemitSatang: remit }, { now: now() }), "prepare")), "ยืนยัน"); const id = String(v.bookingId);
    const items = await q<Rec>(`SELECT "paxTypeId", "allotmentId", qty FROM "TripBookingItem" WHERE "bookingId" = $1 AND kind = 'SEAT' AND active ORDER BY "createdAt", id`, [id]);
    eq(items.map((x) => [x.paxTypeId === PRD.A.pt.ADULT ? "A" : "C", x.allotmentId ? "Q" : "P", Number(x.qty)]).sort(), [["A", "P", 1], ["A", "Q", 2], ["C", "P", 1]], "บรรทัดแยกแหล่ง (§4.4 จ)");
    const s0 = await seats(d), x1 = await allotRow(a1); V(await cx(id, { reasonKind: "EXTERNAL", reason: "คลื่นลม" }), "ยกเลิก"); const s1 = await seats(d), y1 = await allotRow(a1);
    INFO.push(`SX-1: ก่อน s/h/r ${s0.join("/")} used/rtp ${fmt([x1.used, x1.rtp])} · หลัง ${s1.join("/")} ${fmt([y1.used, y1.rtp])}`);
    eq([s0[0]! - s1[0]!, s1[2]! - s0[2]!, Number(x1.used) - Number(y1.used), Number(y1.rtp) - Number(x1.rtp)], [4, 2, 2, 0], "ตัวนับ [sold− reserved+ used− rtp+]"); eq(await invI([tA]), [], "ค่าคงที่");
  });
  // ORACLE-EDIT A1.5a4 รอบ 2 (มติ m-1 = สัญญา): เดิมจดพฤติกรรมสองทาง (ทำ/ปฏิเสธ) — มติบังคับทางปฏิเสธ: PRICE_CHANGED CANCELLATION_CHANGED + details.quote + ไม่มีการเขียนใด · เพิ่มตัวควบคุม: ยืนยันตามยอดใหม่ ⇒ ขั้น 0% ตรงเลขคิดมือ
  await st("SX-2", "[service] m-1 QUOTE แล้ว EXECUTE ข้ามขั้นตาราง (≥60 วัน 50% · <60 วัน 0% · A23 จริง · LAD หัวสมุด 0 → 718,150): QUOTE ณ 61 วันก่อน ⇒ 50% −368,150 · EXECUTE ณ 57 วันก่อนด้วยยอด −368,150 ⇒ PRICE_CHANGED reason CANCELLATION_CHANGED · details.quote {refundBp 0 · −18,150} · ข้อความไทย · ไม่มีการเขียนใด (การจอง/สมุด/คอมฯ/ที่นั่ง/หัวสมุด/แถวผล/audit/outbox) · ตัวควบคุม: EXECUTE ด้วย −18,150 ⇒ แถว −18,150 · หัวสมุด 700,000 · Σ 700,000 · คอมฯ VOID 105,000", async () => {
    needA4(); const d = await mkDep(); await setV(tA, [{ key: "trips.cancel.ladder", scope: "DEPARTURE", scopeId: d, value: [{ fromDaysBefore: 60, refundPct: 50 }, { fromDaysBefore: 0, refundPct: 0 }] }]);
    const b = await mkConf("LAD", { dep: d }); const at = (t: string): Rec => ({ ...sCtx(), now: new Date(t) }); eq((await headOf(b.acc))?.b, String(R0), "ก่อน");
    const qv = V(await call(T("cancelAgencyBooking"), at("2027-01-08T10:00:00+07:00"), { bookingId: b.id, mode: "QUOTE", reasonKind: "CUSTOMER", reason: "ถามยอดยกเลิก" }), "QUOTE");
    eq([qv.refundBp, qv.cancellationSatang], [5000, -368_150], "QUOTE ขั้น 50%"); const s0 = await noWrite(b); const v = Number((await bk(b.id)).version);
    const xr = await call(T("cancelAgencyBooking"), at("2027-01-12T10:00:00+07:00"), { bookingId: b.id, mode: "EXECUTE", reasonKind: "CUSTOMER", reason: "ลูกค้ายกเลิก", expectedVersion: v, idempotencyKey: key("sx2"), expectedCancellationSatang: Number(qv.cancellationSatang) });
    INFO.push(`SX-2: QUOTE ${fmt([qv.refundBp, qv.cancellationSatang])} · EXECUTE ⇒ ${xr.ok === true ? `ok ${fmt(R(xr.value)).slice(0, 160)}` : `${String(xr.code)} ${String(reasonOf(xr) ?? "")} quote ${fmt(R(R(xr.details).quote)).slice(0, 120)} "${msgOf(xr).slice(0, 60)}"`}`);
    codeR(xr, "PRICE_CHANGED", "ข้ามขั้น", "CANCELLATION_CHANGED"); const nq = R(R(xr.details).quote); eq([nq.refundBp, nq.cancellationSatang, nq.keepSatang], [0, -18_150, 700_000], "ใบเสนอใหม่");
    ok(/[\u0E00-\u0E7F]/.test(msgOf(xr)), "ข้อความไทย"); eq(await noWrite(b), s0, "ไม่มีการเขียนใด");
    V(await call(T("cancelAgencyBooking"), at("2027-01-12T10:00:00+07:00"), { bookingId: b.id, mode: "EXECUTE", reasonKind: "CUSTOMER", reason: "ลูกค้ายกเลิก", expectedVersion: v, idempotencyKey: key("sx2b"), expectedCancellationSatang: Number(nq.cancellationSatang) }), "ตัวควบคุม: ยอดใหม่");
    const c = await commOf(b.id); eq([Number((await cxRows(b.id))[0]?.amountSatang), (await headOf(b.acc))?.b, await sumOf(b.id), c.status, Number(c.clawbackSatang)], [-18_150, "700000", 700_000, "VOID", 105_000], "ขั้น 0% เลขคิดมือ");
  });
  // ORACLE-EDIT A1.5a4 รอบ 2 (มติ m-2 = สัญญา): เดิมคาด "ที่ว่าง 0 → 2 · คนรอยัง WAITING ในธุรกรรมนั้น · งานเสนอ" (พฤติกรรมก่อนมติ D-1) — m-2 ให้เสนอรายการรอในธุรกรรมเดียวกับการคืน (ทางเดียวกับคืนเงินการจองตรง)
  //   ⇒ ที่ว่าง 0 → 0 (2 ที่ถูกถือเป็นข้อเสนอ) · คนรอ OFFERED ทันที · hold WAITLIST_OFFER ACTIVE 2 ที่ · event trips.waitlist.offered 1 · งานรอบถัดไปไม่เสนอซ้ำ
  const wlRow = async (id: string) => (await q<Rec>(`SELECT status, "offerHoldId" FROM "TripWaitlist" WHERE id = $1`, [id]))[0] ?? {};
  const fullDepWithWaiter = async (o: { allot?: boolean; acc?: string } = {}) => {
    const d = await mkDep("A", { capacity: 4 }); await ladder(d, 100); const ag = await mkConf(o.acc ?? "WLA", { dep: d, allot: o.allot }); const dir = await mkDirect(d); const party = String((await bk(dir)).bookerPartyId ?? "");
    const wl = rid("wl"); await insertRow("TripWaitlist", { id: wl, tenantId: tA, unitId: uA, departureId: d, partyId: party || null, channel: "COUNTER", qty: 2, status: "WAITING", updatedAt: new Date() });
    const free = async () => { const r = await depRow(d); return Number(r.capacity) - Number(r.sold) - Number(r.held) - Number(r.reserved); };
    eq(await free(), 0, "ฟิกซ์เจอร์: รอบเต็ม"); return { d, ag, dir, wl, free };
  };
  const wlOffered = async (wl: string) => countOf(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1 AND type = 'trips.waitlist.offered' AND payload::text LIKE $2`, [tA, `%${wl}%`]);
  await st("SX-3", "[service] m-2 รายการรอ: รอบความจุ 4 (เอเจนซี่ 2 สาธารณะ + ตรง 2 = เต็ม) + คนรอ 2 ที่ · ยกเลิกการจองเอเจนซี่ ⇒ คนรอ OFFERED ในธุรกรรมเดียวกัน · ที่ว่าง 0 → 0 · hold WAITLIST_OFFER ACTIVE qty 2 · event offered 1 · runWaitlistOffers ⇒ ยัง OFFERED ไม่เสนอซ้ำ · ตัวควบคุม: ยกเลิกการจองตรง (cancelTripBooking) รอบแบบเดียวกัน — จด", async () => {
    needA4();
    const run = async (agency: boolean) => {
      const x = await fullDepWithWaiter(); const target = agency ? x.ag.id : x.dir;
      const r = agency ? await cx(x.ag.id, { reasonKind: "EXTERNAL", reason: "คลื่นลม" }) : await call(T("cancelTripBooking"), staffCtx(), { bookingId: x.dir, mode: "EXECUTE", reason: "ลูกค้ายกเลิก", idempotencyKey: key("wd") });
      const w1 = await wlRow(x.wl), f1 = await x.free(); const h = w1.offerHoldId ? await holdRow(String(w1.offerHoldId)) : {}; const ev = await wlOffered(x.wl);
      await T("runWaitlistOffers")(now(), { tenantIds: [tA] }); const w2 = await wlRow(x.wl);
      return { ok: r.ok === true ? "ok" : String(r.code), status: String((await bk(target)).status), free1: f1, imm: String(w1.status ?? "-"), hold: [h.status ?? null, h.purpose ?? null, Number(h.qtyPublic ?? -1)], ev, job: String(w2.status ?? "-"), ev2: await wlOffered(x.wl) };
    };
    const A = await run(true), D = await run(false); INFO.push(`SX-3 เอเจนซี่: ${fmt(A)} · ตรง (ตัวควบคุม จด): ${fmt(D)}`);
    eq([A.ok, A.status, A.free1, A.imm, A.hold, A.ev, A.job, A.ev2], ["ok", "CANCELLED", 0, "OFFERED", ["ACTIVE", "WAITLIST_OFFER", 2], 1, "OFFERED", 1], "ยกเลิกเอเจนซี่ ⇒ เสนอในธุรกรรมเดียวกัน"); eq(await invI([tA]), [], "ค่าคงที่");
  });
  // ORACLE-EDIT A1.5a4 รอบ 2: ข้อใหม่ (m-2 ขอบ: ที่คืนเข้าโควตาไม่เสนอ · ค่าตั้งความจุเสีย · ข้อเสนอที่ล้มถูกรายงานหลัง commit)
  await st("SX-5", "[service] m-2 ที่คืนเข้าโควตาไม่เสนอรายการรอ: รอบความจุ 4 (โควตา SEA 2 ที่ X25 จริง ยังไม่ถึงวันคืน + ตรง 2 = เต็ม) + คนรอ 2 ที่ · ยกเลิกการจองเอเจนซี่ ⇒ reserved +2 · ที่ว่างสาธารณะ 0 · คนรอยัง WAITING · ไม่มี event offered · runWaitlistOffers ⇒ ยัง WAITING (ตัวควบคุมบวก = SX-3)", async () => {
    needA4(); const x = await fullDepWithWaiter({ allot: true, acc: "SEA" }); const r0 = Number((await depRow(x.d)).reserved);
    V(await cx(x.ag.id, { reasonKind: "EXTERNAL", reason: "คลื่นลม" }), "ยกเลิก"); const w1 = await wlRow(x.wl);
    eq([Number((await depRow(x.d)).reserved) - r0, await x.free(), w1.status, await wlOffered(x.wl)], [2, 0, "WAITING", 0], "ไม่เสนอ");
    await T("runWaitlistOffers")(now(), { tenantIds: [tA] }); eq((await wlRow(x.wl)).status, "WAITING", "งานก็ไม่เสนอ (ที่อยู่ในโควตา)"); eq(await invI([tA]), [], "ค่าคงที่");
  });
  await st("SX-6", "[service] m-2 ค่าตั้งความจุเสีย (trips.sell.waitlistHoldMinutes ชั้น PRODUCT = \"x\" ชั่วคราว · chain U_P ไม่มีชั้นรอบ — รอบ 2 รันแรกใช้ชั้น DEPARTURE แล้วฟิกซ์เจอร์ไม่ล้ม ⇒ loadCapacityPolicies ล้ม SETTINGS_INVALID · ตัวควบคุม) ⇒ การยกเลิกยังสำเร็จ (ไม่ throw) · −718,150 · ตัวนับ/คนรอสอดคล้อง (WAITING ว่าง 2 หรือ OFFERED ด้วยแคชค่าตั้งของกระบวนการ ว่าง 0) · ค่าคงที่ · ลบค่าเสียแล้ว runWaitlistOffers ⇒ OFFERED", async () => {
    needA4(); const x = await fullDepWithWaiter(); const sv = rid("sv");
    await insertRow("SettingValue", { id: sv, tenantId: tA, key: "trips.sell.waitlistHoldMinutes", scope: "PRODUCT", scopeId: PRD.A!.id, value: JSON.stringify("x"), updatedAt: new Date() });
    try {
      const CS = await tryImport("@/lib/modules/trips/capacity-service"); const pol = R(await fn(CS, "loadCapacityPolicies", "capacity-service")({ tenantId: tA, unitId: uA, channel: "COUNTER", actor: { kind: "STAFF", userId: USR.oa }, now: now() }, { departureIds: [x.d] }));
      INFO.push(`SX-6: loadCapacityPolicies บนค่าเสีย ⇒ ${fmt(pol).slice(0, 120)}`); ok(pol.ok === false, `ฟิกซ์เจอร์ต้องทำให้ค่าตั้งเสีย: ${fmt(pol).slice(0, 120)}`);
      const r = await cx(x.ag.id, { reasonKind: "EXTERNAL", reason: "คลื่นลม" }); INFO.push(`SX-6: ยกเลิกบนค่าตั้งเสีย ⇒ ${r.ok === true ? "ok" : fmt(r).slice(0, 160)}`);
      ok(r.ok === true, `ค่าตั้งความจุเสียต้องไม่ขวางการยกเลิก: ${fmt(r).slice(0, 200)}`);
      // ตัวนับ/รายการรอต้องสอดคล้องกันอย่างใดอย่างหนึ่ง: ไม่เสนอ (WAITING · ว่าง 2) หรือเสนอด้วยแคชค่าตั้งล่าสุดของกระบวนการ (capacity.ts departurePolicyOf → depCache · ออกแบบของ T0.4 · OFFERED · ว่าง 0 · hold ACTIVE 2)
      const w = await wlRow(x.wl); const f = await x.free(); const h = w.offerHoldId ? await holdRow(String(w.offerHoldId)) : {}; INFO.push(`SX-6: หลังยกเลิก waitlist ${String(w.status)} · ว่าง ${f} · ${w.status === "OFFERED" ? "เสนอด้วยแคชค่าตั้ง (departurePolicyOf → depCache)" : "ไม่เสนอ"}`);
      eq([(await bk(x.ag.id)).status, Number((await cxRows(x.ag.id))[0]?.amountSatang)], ["CANCELLED", -718_150], "สำเร็จ");
      ok((w.status === "WAITING" && f === 2) || (w.status === "OFFERED" && f === 0 && h.status === "ACTIVE" && Number(h.qtyPublic) === 2), `สภาพผสม ${fmt([w.status, f, h.status, h.qtyPublic])}`); eq(await invI([tA]), [], "ค่าคงที่");
    } finally { await q(`DELETE FROM "SettingValue" WHERE id = $1`, [sv]); }
    await T("runWaitlistOffers")(now(), { tenantIds: [tA] }); eq((await wlRow(x.wl)).status, "OFFERED", "งานรับช่วงต่อ/คงข้อเสนอ"); eq(await invI([tA]), [], "ค่าคงที่หลังงาน");
  });
  await st("SX-7", "[service] runTxC offerFailures: ข้อเสนอของคนรอล้มใน SAVEPOINT (มี hold คีย์ wl:<id> อยู่ก่อน ⇒ STATE_CONFLICT) ⇒ การยกเลิกยังสำเร็จ · −718,150 · คนรอยัง WAITING · held ไม่ค้าง (ย้อนเฉพาะข้อเสนอ) · ที่ว่าง 2 · หลัง commit มี OpsEvent trips.waitlist WARN 1 แถวที่ detail มี waitlistId + STATE_CONFLICT · ค่าคงที่", async () => {
    needA4(); const x = await fullDepWithWaiter(); const h0 = Number((await depRow(x.d)).held);
    await insertRow("TripHold", { id: rid("hwl"), tenantId: tA, unitId: uA, departureId: x.d, bookingId: null, channel: "WEB", agentAccountId: null, allotmentId: null, qtyPublic: 2, qtyAllot: 0, unitIds: [], purpose: "WAITLIST_OFFER",
      capKeyHash: hex(32), requestHash: hex(32), idempotencyKey: `wl:${x.wl}`, status: "EXPIRED", expiresAt: new Date(Date.now() - HOUR), updatedAt: new Date() });
    const ops = () => countOf(`SELECT count(*)::int AS n FROM "OpsEvent" WHERE "tenantId" = $1 AND source = 'trips.waitlist' AND detail LIKE $2 AND detail LIKE '%STATE_CONFLICT%'`, [tA, `%${x.wl}%`]); const o0 = await ops();
    const r = await cx(x.ag.id, { reasonKind: "EXTERNAL", reason: "คลื่นลม" }); ok(r.ok === true, `การยกเลิกต้องสำเร็จแม้ข้อเสนอล้ม: ${fmt(r).slice(0, 200)}`);
    eq([(await bk(x.ag.id)).status, Number((await cxRows(x.ag.id))[0]?.amountSatang), (await wlRow(x.wl)).status, Number((await depRow(x.d)).held) - h0, await x.free(), (await ops()) - o0], ["CANCELLED", -718_150, "WAITING", 0, 2, 1], "สำเร็จ · รายงาน"); eq(await invI([tA]), [], "ค่าคงที่");
  });
  await st("SX-4", "[service] พายุ (บัญชี STM วงเงิน 3×718,150 · ยอด 2×718,150 · ใบที่ 3 พอดีวงเงินสุดท้าย): ยกเลิก b1 ∥ ร้านยกเลิกรอบของ b2 (T1.6) ∥ งานเลยเส้นตาย ×2 ∥ ยืนยัน b3 ∥ recordAgentReceipt PAYMENT 1,000 ×5 ⇒ ไม่มี 40P01/throw · ค่าคงที่ I1–I12 + L1–L3/L11 + ต่อการจองสุ่มอ่านระหว่าง/หลัง · หัวสมุด 1,431,300 · b1 CANCELLED · b2 AGENCY_MONEY_HELD · b3 CONFIRMED", async () => { // ORACLE-EDIT A1.5a4 รอบ 1
    needA4(); const b1 = await mkConf("STM", { pct: 100 }), b2 = await mkConf("STM", { pct: 100 }); const d3 = await mkDep(); await ladder(d3, 100); const h3 = await fxHold(d3, ACC.STM!); const p3 = V(await prep(ACC.STM!, h3, {}, { now: now() }), "prepare b3");
    const rec = (i: number) => call(AG("recordAgentReceipt"), { tenantId: tA, actorUserId: USR.s1 }, { agentAccountId: ACC.STM, kind: "PAYMENT", unitId: uA, amountSatang: 1_000, tender: "TRANSFER", receivedAt: new Date(Date.now() - HOUR), reference: refDigits(), idempotencyKey: key(`r${i}`) }, { now: now() });
    let stop = false; const seen = new Set<string>(); const sampler = (async () => { while (!stop) { try { for (const v0 of await allInv()) seen.add(v0); } catch { /* */ } await sleep(20); } })();
    let rs: Rec[] = []; const later = new Date(Date.now() + 40 * DAY);
    try { rs = await withTimer(Promise.all([cx(b1, { reasonKind: "EXTERNAL", reason: "คลื่นลม" }), cancelDep(b2.dep, 1), call(T("runDepartureCancelDefault"), later, { tenantIds: [tA] }), call(T("runDepartureCancelDefault"), later, { tenantIds: [tA] }), confirmTx(p3), ...[1, 2, 3, 4, 5].map(rec)]), 240_000, "SX-4"); }
    finally { stop = true; await sampler; }
    ok(!rs.some((r) => isDeadlock(r) || r.ok === "THROW"), `40P01/throw ${fmt(rs.filter((r) => isDeadlock(r) || r.ok === "THROW").slice(0, 2))}`);
    INFO.push(`SX-4: ${rs.map((r) => (r.ok === true ? "ok" : String(r.code ?? r.ok))).join(" ")}`); eq([...seen].slice(0, 5), [], "ค่าคงที่ระหว่างพายุ"); eq(await allInv(), [], "หลังพายุ");
    eq([rs[0]!.ok, rs[1]!.ok, rs[4]!.ok, rs.slice(5).every((r) => r.ok === true)], [true, true, true, true], `ผล ${fmt(rs.filter((r) => r.ok !== true).slice(0, 2))}`);
    eq([(await headOf(ACC.STM!))?.b, (await bk(b1.id)).status, await outcomeOf(b2.id), (await bk(String(R(rs[4]!.value).bookingId))).status], [String(3 * R0 - R0 - 5_000), "CANCELLED", "AGENCY_MONEY_HELD", "CONFIRMED"], "สภาพหลังพายุ");
  });
  // ═══════════════ Z ปิดท้าย ═══════════════
  section("Z", "ปิดท้าย");
  const anyRan = () => cks.some((c) => c.res === "PASS" && /^(X|SE|G|I|C|D)-\d+$/.test(c.id) && !/^D-1$/.test(c.id));
  await st("Z-1", "[db] I1–I12 + L1–L3/L11 + ต่อการจอง (CANCELLATION ≤ 1 · CONFIRMED ไม่มี CANCELLATION) ร้าน A B หลังทั้งชุด", async () => { ok(anyRan(), `${NB}: ยังไม่มีข้อ a4 ใดผ่าน`); eq(await allInv(), [], "ค่าคงที่"); });
  await st("Z-2", "[db] audit trips.booking.agency_cancel: 1 แถวต่อการจองที่ยกเลิก · after มี bookingId reasonKind cancellationSatang seats · ไม่มีข้อมูลบุคคล", async () => {
    ok(anyRan(), `${NB}: ยังไม่มีข้อ a4 ใดผ่าน`); const a = await q<Rec>(`SELECT "targetId", after FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.booking.agency_cancel'`, [tA]); ok(a.length > 0, "ไม่มี audit");
    const per = new Map<string, number>(); for (const x of a) { const id = String(R(x.after).bookingId ?? x.targetId); per.set(id, (per.get(id) ?? 0) + 1); } eq([...per.values()].filter((n) => n !== 1), [], "แถวต่อการจอง");
    ok(a.every((x) => ["bookingId", "reasonKind", "cancellationSatang", "seats"].every((k0) => k0 in R(x.after))), `ช่อง ${fmt(a[0])}`); ok(!/Jonas|Weber|jonas@|812345678/.test(JSON.stringify(a)), "ข้อมูลบุคคล");
  });
  await st("Z-3", "[db] L6: การจองเอเจนซี่ที่ยกเลิกไม่มี TripPaymentDue / TripMoneyEvent / TripRefundRequest · คอมฯ ของการจองที่ยกเลิกไม่เหลือ status PENDING ที่ clawback > ค่าคอมฯ", async () => {
    ok(anyRan(), `${NB}: ยังไม่มีข้อ a4 ใดผ่าน`);
    eq(await countOf(`SELECT count(*)::int AS n FROM "TripBooking" b WHERE b."tenantId" = $1 AND b."collectMode" = 'AGENT' AND (EXISTS (SELECT 1 FROM "TripPaymentDue" d WHERE d."bookingId" = b.id) OR EXISTS (SELECT 1 FROM "TripMoneyEvent" m WHERE m."bookingId" = b.id) OR EXISTS (SELECT 1 FROM "TripRefundRequest" r WHERE r."bookingId" = b.id))`, [tA]), 0, "L6");
    eq(await countOf(`SELECT count(*)::int AS n FROM "AgentCommission" WHERE "tenantId" = $1 AND "clawbackSatang" > "commissionSatang" + "vatSatang"`, [tA]), 0, "clawback เกิน");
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
