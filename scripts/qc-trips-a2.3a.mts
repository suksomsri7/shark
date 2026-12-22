// QC — TRIPS A2.3a · พอร์ทัลเอเจนซี่จอใหญ่ (บริการอ่าน): portalDesk · portalTable · portalExport (+ route ส่งออก) · portalStatements · portalStatement · portalPay · portalQuota
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนสร้าง) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบตามมติ)
// ใบสั่ง: ledger/trips-briefs/A2.3-current.md §2 (รอบ a) + มติผู้คุมรอบ 1–3 · ผลตรวจใบ reviews/A2.3-brief-review.md (M1–M6 M8 · MINOR 2–13)
// ระดับเต็ม (TRIPS-PROCESS-LEAN §3): สิทธิ์ · แยกร้าน/บัญชี · PDPA · แสดงเงินให้คนนอกร้าน (ทุกตัวเลขเทียบบริการจริงของร้าน ไม่คิดสูตรซ้ำอย่างเดียว)
// กลุ่ม: PC ตัวควบคุม · F มีตัวห่อ/route · G ประตู/ขอบเขต/IDOR · S บทบาท (M1) · M เงิน (M2 M3 MINOR 5 7 8 13) · P จ่าย/QR (M4) · X ส่งออก CSV (M5 M6 MINOR 2 14)
//        T ตาราง (M8) · Q โควตา (MINOR 9) · D11 ฟีด · L ปิดบัง · R ถัง/คิวรี/ภาระ/ไม่เขียนฐาน (MINOR 3 10)
// ผล: ✅ ผ่าน · 🚧 ยังไม่สร้าง (นับเป็นไม่ผ่าน · ไม่ throw ทั้งชุด) · ❌ พัง
// 🔴 ร้านชั่วคราว slug `trips-a23a-*` · ตัวตน/ผู้ใช้เอเจนซี่ `a23aqc*` · อีเมล `trips-a23a-*` · ถัง rate ของร้านชั่วคราว — ลบใน finally + กวาดค้างตอนเริ่ม
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a2.3a.mts
//
// ═══════════════ สัญญาชื่อ (SN) — ผู้สร้างทำตามตรงตัว ═══════════════
// SN-1 ตัวห่อใหม่ (platform/agent-auth.ts · fn(token, { shopSlug, … }, meta?: { now?: Date }) → portalCall เดิม · ประตูไม่ผ่าน/นอกขอบเขต = NOT_FOUND รูปประตูทุกไบต์):
//   portalDesk(token, { shopSlug, period?: "MONTH"|"YEAR" }) → { ok:true, tz, period, sales, commission{nettedSatang, travelledSatang, awaitingSatang, linkSatang},
//       money{method, creditLeftSatang, creditLimitSatang, balanceSatang, overdue, usedSatang, usedBp, termDays, payNowPending{count, remitSatang}} | null,
//       statement{code, openCount, lines{salesSatang, cancelledSatang, paidDuringPeriodSatang, totalSatang}, outstandingTotalSatang, dueDate, dueInDays, overdue, complete} | null,
//       quota: QuotaRow[] (≤ 10 · 7 วัน), alerts: Alert[] | null, todo | null, upcoming | null, head{agentName, shopName} }
//   portalTable(token, { shopSlug, status?, from?, to?, q?, cursor? }) → { ok:true, items: Row[], nextCursor, tz, range{from,to}, counts{ALL,HOLD,ACTIVE,NAMES_MISSING,CANCELLED} }
//       Row = แถว portalBookings + money{collectSatang, remitSatang, earnSatang, remitIncludesWht} | null + seller | null + depCancelled
//   portalExport(token, { shopSlug, status?, from?, to?, q?, lang?: "th"|"en" }) → { ok:true, filename, csv, rows, truncated }
//   portalStatements(token, { shopSlug, cursor?: <code ST> }) → { ok:true, items: StRow[], nextCursor: <code ST> | null }
//       StRow = { code, periodFrom, periodTo, status, dueDate, dueInDays, overdue, totalSatang, chargeSatang, outstandingSatang }
//   portalStatement(token, { shopSlug, code }) → { ok:true, …StRow, lines(11), receivedSatang, receipts[{amountSatang, receivedAt}], entries[{bookingCode, kind, amountSatang, at}], entriesMore, whtNote, payAccount }
//   portalPay(token, { shopSlug } | { shopSlug, code }) → { ok:true, pay: {payload, receiverName, promptpayIdMasked, amountSatang, refText, generatedAt} | null, block? }
//   portalQuota(token, { shopSlug, days?: 1..14 }) → { ok:true, items: QuotaRow[] } · QuotaRow = { title{th,en}, localDate, startTime, qty, taken, left, releaseAt, released }
// SN-2 route `src/app/agent/[shop]/bookings/export/route.ts` → `export const GET = agentRoute(…)` · query ?status&from&to&q&lang · 200 text/csv; charset=utf-8 ·
//       content-disposition attachment ASCII · x-export-truncated: 1 เมื่อตัด · `sec-fetch-site` มีค่าและไม่ใช่ same-origin ⇒ 403
// SN-3 รหัสผิดพลาด: NOT_FOUND (ประตู/นอกขอบเขต/ใบ DRAFT/VOID ไม่เคยออก) · FORBIDDEN (SALES: statements/statement/pay{} ก่อนแตะ id และก่อนถัง) · VALIDATION · RATE_LIMITED{retryAfterSec}
//       ถังส่งออก agency:portal:export:<t>:<acc>:<member> 20/ชม. → agency:portal:export:<t>:<acc> 60/ชม. · ถังอ่านเดิม agency:portal:read:… (600/2,000)
//
// ═══════════════ OC (จุดที่ใบไม่ชัด · เลือกค่าที่ปลอดภัยที่สุด) ═══════════════
// OC-1 ผลแบบแบน (flat) เหมือน A2.1/A2.2 · รายการใช้คีย์ `items` · ผลรายละเอียดใบที่ห่อใน `statement` ก็รับ (ข้อสอบรวมชั้นให้)
// OC-2 "null ทุกช่อง" ของ SALES (M1) = ค่า null หรือไม่มีคีย์ · desk.alerts / desk.quota รับทั้งอาร์เรย์และ { items }
// OC-3 เงินใน CSV = ข้อความบาททศนิยม 2 ตำแหน่ง (มีจุลภาคหลักพันหรือไม่ก็ได้) · null ⇒ เซลล์ว่าง · หัวคอลัมน์ไม่บังคับข้อความตรงตัว (หาคอลัมน์จากค่าในแถวที่รู้ผล)
// OC-4 บรรทัดแจ้งตัดไฟล์ = แถวสุดท้ายของไฟล์ (ไม่ใช่รหัสการจอง) · ไฟล์ไม่ถูกตัด ⇒ ไม่มีบรรทัดนี้ · filename = bookings-<from>-<to>.csv
// OC-5 งบคิวรี [ชั่วคราว]: (คิวรีของคำขอ) − (คิวรีของคำขอเดียวกันที่ถังสมาชิกเต็ม · บัญชี KZ) ≤ (งบของใบ − 1) — ถังแรกนับในฐาน
// OC-6 cursor ของ portalStatements ที่เป็นใบมองไม่เห็น/ผิดรูป ⇒ VALIDATION · portalStatement {code} มองไม่เห็น ⇒ NOT_FOUND รูปประตู (ใบ §2.8 vs §2.10 G)
// OC-7 payNowPending = การจอง HOLD ∧ payMethod PAY_NOW ของบัญชี (ฟิกซ์เจอร์ไม่มีแถวที่ hold หมดเวลาในบัญชี KA — แถวนั้นอยู่บัญชี KP แยก)
// OC-8 dueInDays = dueDate − วันนี้ตามเขตเวลาร้าน (จำนวนเต็ม · ติดลบได้) · dueDate = วันท้องถิ่นของ (dueAt − 1 มิลลิวิ) แบบ myOpenStatementDue
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { PRODUCT_RACHA } from "./trips-fixture.mjs";

const LABEL = "qc-trips-a2.3a";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) process.env.SESSION_SECRET = `qc-a23a-session-${"s".repeat(40)}`;
if (!process.env.INTEGRATIONS_CREDENTIALS_KEY || process.env.INTEGRATIONS_CREDENTIALS_KEY.trim().length < 32) process.env.INTEGRATIONS_CREDENTIALS_KEY = `qc-a23a-${"k".repeat(40)}`;
process.env.RESEND_API_KEY = "";
pg.defaults.parseInputDatesAsUTC = true;
(globalThis as unknown as Record<string, unknown>).AsyncLocalStorage ??= (await import("node:async_hooks")).AsyncLocalStorage; // ขอบเขตคำขอของ Next (route ส่งออก · แบบ qc-trips-w1.4b)
const RUN_START = new Date();

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "NOTBUILT";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
const PROVISIONAL: string[] = [];
const INFO: string[] = [];
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x)) ?? String(v)).slice(0, 320); } catch { return String(v); } };
function ok(cond: unknown, why: string): asserts cond { if (!cond) throw new AssertFail(why); }
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "🚧"} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  if (/\[ชั่วคราว/.test(name)) PROVISIONAL.push(id);
  try { await fn(); record(id, name, "PASS", ""); } catch (e) {
    if (e instanceof NotBuilt) record(id, name, "NOTBUILT", e.message);
    else record(id, name, "FAIL", e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`);
  }
};
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `a23aqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-a23a-";
const EMAIL_PREFIX = "trips-a23a-";
const IDN_MARK = "a23aqc";
const HOUR = 3_600_000, DAY = 86_400_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const key = (p = "k") => `qcA23a${p}${hex(6)}`;
const num = (v: unknown): number => (typeof v === "bigint" ? Number(v) : typeof v === "number" ? v : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : NaN);
const BKK_TZ = "Asia/Bangkok";
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const ymdIn = (tz: string, ms = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
const hmIn = (tz: string, d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", hour: "2-digit", minute: "2-digit" }).format(d);
const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);
const localAt = (ymd: string, tz: string, hh = 8): Date => {
  const guess = Date.parse(`${ymd}T${String(hh).padStart(2, "0")}:00:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(guess));
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return new Date(guess - (Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute")) - guess));
};
const ADULT = PRODUCT_RACHA.adultSatang, PARK = PRODUCT_RACHA.parkAdultSatang;
const DEP_DATE = "2027-03-10", DEP2_DATE = "2027-03-11", DEP3_DATE = "2027-03-12";
const RANGE = { from: "2027-03-01", to: "2027-03-31" };
// เลขคิดมือ (ระดับ B 15% · ไม่จด VAT · WHT 3% gross-up · ค่าอุทยานเก็บแทน): ส่งร้าน = ผู้ใหญ่×(350,000+60,000) − 15%×ผู้ใหญ่×350,000 + 3%×คอมฯ
const remitOf = (n: number, grossUp = true) => n * (ADULT + PARK) - Math.round(0.15 * n * ADULT) + (grossUp ? Math.round(0.03 * Math.round(0.15 * n * ADULT)) : 0);
const NOWD = BKK("2026-12-05", "10:00");
const SEMI = "SEMI_MONTHLY_1_16";
const CHARGE_SET4 = (d: string): [string, number, string][] => [["CHARGE", 700_000, d], ["CHARGE_PASS_THROUGH", 120_000, d], ["COMMISSION_NETTED", -105_000, d], ["WHT_GROSSUP", 3_150, d]];
const refDigits = () => `TRX-2026-${String(randomBytes(3).readUIntBE(0, 3) % 1_000_000).padStart(6, "0")}`;
const NEW_FNS = ["portalDesk", "portalTable", "portalExport", "portalStatements", "portalStatement", "portalPay", "portalQuota"] as const;
type NewFn = (typeof NEW_FNS)[number];
const ROUTE_FILE = "src/app/agent/[shop]/bookings/export/route.ts";
// คีย์ของผลเดิม (ตรึงไว้ใน qc-trips-a2.2a ORACLE-EDIT A2.2b) — ตัวห่อเดิมต้องไม่ได้คีย์ใหม่ของ A2.3
const ROW_KEYS_A22 = ["code", "agentRef", "product", "travelDate", "timeText", "pax", "status", "namesMissing", "holdExpiresAt", "leadName", "bookedAt", "payMethod"];
const ALERT_KEYS_A22 = ["kind", "code", "at", "title", "travelDate", "titles"];
const FORBIDDEN_KEYS = ["policySnapshot", "priceTrace", "refId", "rateSource", "priceSource", "cost", "costSatang", "grossSatang", "payable", "payableSatang", "cancelReason", "salesStaffId", "createdById", "bookerPartyId",
  "agentUserId", "identityId", "tenantId", "agentAccountId", "bookingId", "departureId", "productId", "unitId", "itemId", "id", "docNumber", "docNumberEnc", "guardian", "guardianConsent", "identityVerified", "allergies", "conditions", "fileId", "url", "answers", "waiverEvidence", "memberId", "logoFileId",
  "receiveUnitId", "statementId", "allotmentId", "promptpayId", "reference", "tender", "reason", "voidReason", "decisionNote", "entryId", "seq", "tierId", "tier", "legalName", "taxId", "contract", "slotId", "prevStatementId", "approvalId", "commissionId", "dob", "phone", "email"];
const BAD_CHARS = /[\x00-\x1f\x7f\u2028\u2029\u202A-\u202E\u2066-\u2069]/;

// ═══════════════ pg + พูลแอปที่นับคิวรีได้ ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 30 });
const QLOG: string[] = [];
let QLOGGING = false, APP_POOL_ERR = "";
const appPool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 12 });
appPool.on("connect", (client: pg.PoolClient) => {
  const cl = client as unknown as Rec; const orig = (cl.query as AnyFn).bind(client);
  cl.query = (...a: unknown[]) => { if (QLOGGING) { const x = a[0]; QLOG.push(typeof x === "string" ? x : String(R(x).text ?? "")); } return orig(...a); };
});
appPool.on("error", () => undefined);
// a-r2 (เพิ่มโดยผู้สร้าง 19 ธ.ค.): ตัวฉีดคิวรีล้มบนพูลแอป — ใช้เฉพาะข้อ AR2-3 · ค่าเริ่ม null = ไม่มีผลกับข้อเดิม (ตัวนับ QLOG ยังนับทุกคิวรีเหมือนเดิม)
let QFAULT: RegExp | null = null;
appPool.on("connect", (client: pg.PoolClient) => {
  const cl = client as unknown as Rec; const prev = cl.query as AnyFn;
  cl.query = (...a: unknown[]) => { const x = a[0]; const text = typeof x === "string" ? x : String(R(x).text ?? ""); if (QFAULT && QFAULT.test(text)) { const e = new Error("QC_FAULT_INJECTED"); const cb = a.find((y) => typeof y === "function") as AnyFn | undefined; if (cb) { setImmediate(() => cb(e)); return undefined; } return Promise.reject(e); } return prev(...a); };
});
async function presetAppPrisma(): Promise<void> {
  try {
    const g = globalThis as unknown as { prisma?: unknown };
    if (g.prisma) { APP_POOL_ERR = "มี prisma อยู่ก่อนแล้ว"; return; }
    const PCm = (await import("@prisma/client")) as unknown as Rec, AD = (await import("@prisma/adapter-pg")) as unknown as Rec;
    const adapter = new (AD.PrismaPg as new (p: unknown) => Rec)(appPool);
    g.prisma = new (PCm.PrismaClient as new (o: unknown) => unknown)({ adapter, transactionOptions: { timeout: 60_000, maxWait: 10_000 } });
  } catch (e) { APP_POOL_ERR = errMsg(e); }
}
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => {
  for (let i = 0; ; i++) { try { return (await pool.query<T>(sql, params)).rows; } catch (e) { if (i < 2 && /ECONNRESET|terminat/i.test(errMsg(e))) { await sleep(1500); continue; } throw e; } }
};
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string) => { if (!colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [t])); return colCache.get(t) ?? []; };
async function insertRow(table: string, vals: Rec, client: pg.Pool | pg.PoolClient = pool): Promise<string> {
  const c0 = await cols(table); if (!c0.length) throw new AssertFail(`ยังไม่มีตาราง ${table}`);
  const v: Rec = { ...vals }; const names = new Set(c0.map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of c0) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    v[c.column_name] = t === "text" ? `qc${hex(4)}` : ["integer", "bigint", "numeric", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  await client.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`,
    keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}
async function pgTx<T>(f: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try { await c.query("BEGIN"); const r = await f(c); await c.query("COMMIT"); return r; }
  catch (e) { try { await c.query("ROLLBACK"); } catch { /* */ } throw e; } finally { c.release(); }
}
let TENANT_TABLES: string[] = [];
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  if (!TENANT_TABLES.length) TENANT_TABLES = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE' ORDER BY c.table_name`)).map((r) => r.t);
  try { await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE 'agency:%' AND key LIKE ANY($1::text[])`, [tids.map((t) => `%${t}%`)]); } catch { /* */ }
  try {
    const c = await pool.connect();
    try { await c.query("BEGIN"); await c.query(`SET LOCAL shark.ledger_purge = 'on'`); await c.query(`DELETE FROM "AgentLedgerEntry" WHERE "tenantId" = ANY($1::text[]) OR "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); await c.query("COMMIT"); }
    catch (e) { await c.query("ROLLBACK").catch(() => undefined); console.log(`  ⚠️ ลบสมุดทดสอบ: ${errMsg(e)}`); } finally { c.release(); }
  } catch { /* */ }
  try { await pool.query(`DELETE FROM "AgentBalance" WHERE "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); } catch { /* */ }
  let pending = TENANT_TABLES.filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
const codeIds: string[] = [];
async function cleanupUsers() {
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } } await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); }
  try {
    const au = (await q<{ id: string }>(`SELECT u.id FROM "AgentUser" u LEFT JOIN "AgentIdentity" i ON i.id = u."identityId" WHERE u."displayName" LIKE $1 OR i."displayName" LIKE $1`, [`${IDN_MARK}%`])).map((r) => r.id);
    if (au.length) for (const t of ["AgentLogin", "AgentSession"]) await pool.query(`DELETE FROM "${t}" WHERE "agentUserId" = ANY($1::text[])`, [au]);
    await pool.query(`DELETE FROM "AgentLogin" WHERE subject LIKE $1`, [`${EMAIL_PREFIX}%`]);
    await pool.query(`DELETE FROM "AgentLoginCode" WHERE id = ANY($1::text[]) OR "createdAt" >= $2`, [codeIds, RUN_START]);
    if (au.length) await pool.query(`DELETE FROM "AgentUser" WHERE id = ANY($1::text[])`, [au]);
    await pool.query(`DELETE FROM "AgentIdentity" WHERE "displayName" LIKE $1`, [`${IDN_MARK}%`]);
  } catch (e) { console.log(`  ⚠️ ลบตัวตนเอเจนซี่: ${errMsg(e)}`); }
}
/** ถอด payload EMVCo พร้อมเพย์ → { id (เบอร์ 0xxxxxxxxx / เลข 13 หลัก), amountSatang } */
function decodePP(payload: string): { id: string | null; amountSatang: number | null } {
  const tlv = (s: string) => { const m: Record<string, string> = {}; let i = 0; while (i + 4 <= s.length) { const t = s.slice(i, i + 2), l = Number(s.slice(i + 2, i + 4)); if (!Number.isFinite(l)) break; m[t] = s.slice(i + 4, i + 4 + l); i += 4 + l; } return m; };
  const top = tlv(String(payload ?? "")); const sub = tlv(top["29"] ?? "");
  const raw = sub["01"] ?? sub["02"] ?? sub["03"] ?? null; const ph = raw ? /^0066(\d{9})$/.exec(raw) : null;
  return { id: ph ? `0${ph[1]}` : raw, amountSatang: top["54"] ? Math.round(Number(top["54"]) * 100) : null };
}
/** ข้อความเงินใน CSV → สตางค์ (OC-3) · รูปผิด ⇒ NaN · ว่าง ⇒ null */
const satOf = (s: string | undefined): number | null => { const t = String(s ?? ""); if (t === "") return null; if (!/^(\d{1,3}(,\d{3})+|\d+)\.\d{2}$/.test(t)) return NaN; return Math.round(Number(t.replace(/,/g, "")) * 100); };
const tenantIds: string[] = [];

let exitCode = 1;
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  await presetAppPrisma();
  const PAXM = await tryImport("@/lib/modules/trips/passengers");
  const TRI = await tryImport("@/lib/modules/trips");
  const AGI = await tryImport("@/lib/modules/agency");
  const AGS = await tryImport("@/lib/modules/agency/agent-side");
  const AMS = await tryImport("@/lib/modules/agency/agent-money-statement");
  const AU = await tryImport("@/lib/platform/agent-auth");
  const SETI = await tryImport("@/lib/core/settings");
  const CSVM = await tryImport("@/lib/core/csv");
  const PPM = await tryImport("@/lib/payment/promptpay");
  const RCV = await tryImport("@/lib/payment/receiver");
  const PSV = await tryImport("@/lib/payment/service");
  const LKM = await tryImport("@/lib/modules/agency/links");
  const PUBI = await tryImport("@/lib/platform/trips-public");
  const fnOf = (m: { mod: Rec | null; err: string }, n: string, where: string): AnyFn => { const f = m.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`${where} ไม่มี ${n}${m.err ? ` (${m.err.slice(0, 80)})` : ""}`); return f as AnyFn; };
  const PX = (n: string) => fnOf(PAXM, n, "trips/passengers");
  const T = (n: string) => fnOf(TRI, n, "facade trips");
  const AG = (n: string) => fnOf(AGI, n, "facade agency");
  const AS = (n: string) => fnOf(AGS, n, "agency/agent-side");
  const AUo = (n: string) => fnOf(AU, n, "platform/agent-auth");
  const S = (n: string) => fnOf(SETI, n, "settings");
  const parseCsv = (s: string) => R(fnOf(CSVM, "parseCsv", "core/csv")(s)) as unknown as { headers: string[]; rows: string[][] };
  /** ตัวห่อของใบ (ยังไม่มี ⇒ 🚧) */
  const PF = (n: NewFn): AnyFn => { const f = AU.mod?.[n]; if (typeof f !== "function") throw new NotBuilt(`platform/agent-auth ไม่ส่งออก ${n}`); return f as AnyFn; };
  const needP = (...ns: NewFn[]) => { for (const n of ns) PF(n); };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return Array.isArray(r) ? { ok: true, value: r } : asRec(r) ?? { ok: "NONE", raw: r }; } catch (e) { if (e instanceof NotBuilt) throw e; return { ok: "THROW", e: errMsg(e) }; } };
  const V = (r: Rec, what: string): Rec => { ok(r.ok === true, `${what}: ${fmt(r)}`); return R(r.value ?? r); };
  const codeR = (r: Rec, code: string | string[], what: string) => { const cs = Array.isArray(code) ? code : [code]; ok(r.ok === false && cs.includes(String(r.code)), `${what}: ต้อง ${cs.join("|")} ได้ ${fmt(r)}`); };
  const keysForScan = (v: unknown, out: string[] = []): string[] => { if (Array.isArray(v)) v.forEach((x) => keysForScan(x, out)); else { const o = asRec(v); if (o) for (const [k0, x] of Object.entries(o)) { out.push(k0); keysForScan(x, out); } } return out; };
  const deepLeaves = (v: unknown, out: string[] = []): string[] => { if (typeof v === "string" || typeof v === "number") out.push(String(v)); else if (Array.isArray(v)) v.forEach((x) => deepLeaves(x, out)); else { const o = asRec(v); if (o) for (const x of Object.values(o)) deepLeaves(x, out); } return out; };
  const forbiddenIn = (v: unknown) => [...new Set(keysForScan(v).filter((k0) => FORBIDDEN_KEYS.includes(k0)))];
  const OUT: { fn: string; r: Rec; who: string }[] = [];

  // ═══════════════ PC-1 / PC-3 (บริสุทธิ์) ═══════════════
  section("PC", "ตัวควบคุมของเครื่องมือข้อสอบ (เขียวก่อนมีงาน)");
  await st("PC-1", "[db+pure] ฐานต่อได้ · ตารางที่ใช้มีครบ · พูลแอปนับคิวรีได้ · เลขคิดมือ ส่งร้าน 1/2 ผู้ใหญ่ = 359,075 / 718,150 · ไม่ gross-up 2 ผู้ใหญ่ = 715,000 · ตัวถอด QR อ่าน payload ของ promptpayPayload จริง (0812345678 · ฿7,181.50) ได้ id/ยอดตรง", async () => {
    for (const t of ["AgentAccount", "AgentAccountMember", "TripBooking", "AgentStatement", "AgentLedgerEntry", "AgentAllotment", "AgentRequest", "TripDepartureCancelOutcome", "AuditLog", "ChatRateBucket", "PaymentProfile"]) ok((await cols(t)).length > 0, `ไม่มีตาราง ${t}`);
    ok(!APP_POOL_ERR, `พูลแอป: ${APP_POOL_ERR}`);
    eq([remitOf(1), remitOf(2), remitOf(2, false)], [359_075, 718_150, 715_000], "เลขคิดมือ");
    const p = String(fnOf(PPM, "promptpayPayload", "payment/promptpay")({ id: "0812345678", amountSatang: 718_150 }));
    eq(decodePP(p), { id: "0812345678", amountSatang: 718_150 }, "ถอด QR");
    eq(decodePP(String(fnOf(PPM, "promptpayPayload", "payment/promptpay")({ id: "0812345678", amountSatang: 718_151 }))).amountSatang, 718_151, "ถอด QR ยอดต่าง (ตัวถอดกัด)");
  });
  await st("PC-3", "[pure] ตัวควบคุมตัวสแกน: คีย์ต้องห้ามซ้อนลึก (promptpayId ในอาร์เรย์ · id ใต้ entries · receiveUnitId) ถูกจับ · ผลสะอาดไม่ถูกจับ · ตัวตรวจเซลล์พิษ CSV จับ \\r \\n U+202E · satOf อ่าน 7181.50 / 7,181.50 · ปฏิเสธ 7181.5", () => {
    eq([forbiddenIn({ a: [{ x: { promptpayId: "0812345678" } }] }), forbiddenIn({ entries: [{ id: "e1", kind: "CHARGE" }] }), forbiddenIn({ statement: { receiveUnitId: "u" } }), forbiddenIn({ code: "ST-1", amountSatang: 1, bookingCode: null })],
      [["promptpayId"], ["id"], ["receiveUnitId"], []], "ตัวสแกน");
    eq(["a\rb", "a\nb", "x\u202Ey", "ok cell"].map((s) => BAD_CHARS.test(s)), [true, true, true, false], "ตัวตรวจเซลล์");
    eq([satOf("7181.50"), satOf("7,181.50"), satOf(""), Number.isNaN(satOf("7181.5"))], [718_150, 718_150, null, true], "satOf");
  });

  // ═══════════════ ฟิกซ์เจอร์ ═══════════════
  const FAR_TZ = ymdIn("Pacific/Pago_Pago") !== ymdIn(BKK_TZ) ? "Pacific/Pago_Pago" : "Pacific/Kiritimati";
  const tA = rid("ta"), tB = rid("tb"), tF = rid("tf"), uA = rid("ua"), uA2 = rid("ub2"), uB = rid("ub"), uF = rid("uf");
  const SA = `${SLUG}${STAMP}-a`, SB = `${SLUG}${STAMP}-b`, SF = `${SLUG}${STAMP}-f`;
  const SHOP_A_NAME = `ร้านทดสอบ A23 ${STAMP}`, SHOP_B_NAME = `ร้านทดสอบ A23 b ${STAMP}`;
  const UNIT_OF: Record<string, string> = { [tA]: uA, [tB]: uB, [tF]: uF };
  const USR: Record<string, string> = {}; const TIER: Record<string, string> = {}; const OWNER_OF: Record<string, string> = {};
  type Prod = { id: string; opt: string; unit: string; tenant: string; pt: Record<string, string> };
  const PRD: Record<string, Prod> = {};
  type AgUser = { userId: string; memberId: string; email: string; token: string; name: string };
  type Ag = { k: string; acc: string; idn: string; idnName: string; tenant: string; u: Record<string, AgUser> };
  const AGY: Record<string, Ag> = {};
  let setupErr = "", seq = 0;
  const FXW: string[] = []; // คำเตือนฟิกซ์เจอร์ย่อย (ข้อที่พึ่งจะล้มเอง)
  const actorOf = (role: string, userId: string) => ({ role, unitAccess: ["*"], permissions: {}, userId });
  const mkUser = async (tenant: string, k0: string, role: string) => {
    const u = rid(`u${k0}`);
    await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${k0}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${k0}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify({}), acceptedAt: new Date(), updatedAt: new Date() });
    USR[k0] = u; if (role === "OWNER") OWNER_OF[tenant] = u; return u;
  };
  const mkProd = async (k0: string, tenantId: string, unitId: string) => {
    const id = rid(`p${k0}`), opt = rid(`o${k0}`);
    await insertRow("TripProduct", { id, tenantId, unitId, slug: `a23aqc-${k0}-${STAMP}`.toLowerCase().replace(/[^a-z0-9-]/g, ""), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทริปทดสอบ ${k0}`, en: `Test trip ${k0}` }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z"), updatedAt: new Date() });
    await insertRow("TripOption", { id: opt, tenantId, unitId, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม", en: "Join-in" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    const pt: Record<string, string> = {};
    for (const [i, code] of ["ADULT", "CHILD", "INFANT"].entries()) pt[code] = await insertRow("TripPaxType", { id: rid(`pt${code}`), tenantId, unitId, productId: id, code, label: JSON.stringify({ th: code, en: code }), countsCapacity: code !== "INFANT", active: true, sortOrder: i, updatedAt: new Date() });
    await insertRow("TripExtra", { id: rid("xpark"), tenantId, unitId, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: PARK, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), paxPrices: JSON.stringify({ ADULT: PARK, CHILD: PRODUCT_RACHA.parkChildSatang }), active: true, sortOrder: 0, updatedAt: new Date() });
    for (const [code, amt] of [["ADULT", ADULT], ["CHILD", PRODUCT_RACHA.childSatang], ["INFANT", 0]] as const) await insertRow("TripPrice", { id: rid("pr"), tenantId, unitId, productId: id, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amt, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PRD[k0] = { id, opt, unit: unitId, tenant: tenantId, pt }; return PRD[k0];
  };
  const setV = async (tenant: string, changes: Rec[]) => {
    for (let i = 0; i < changes.length; i += 15) { const r = R(await S("setSettings")(actorOf("OWNER", OWNER_OF[tenant]), { tenantId: tenant }, changes.slice(i, i + 15), { ackLegalWarn: true })); ok(r.ok === true, `setSettings: ${fmt(r)}`); }
  };
  const agentSet = (acc: string, k0: string, value: unknown): Rec => ({ key: k0, scope: "AGENT", scopeId: acc, value });
  const credit = (acc: string, term = "15") => [agentSet(acc, "agency.money.paymentMethod", "CREDIT"), agentSet(acc, "agency.money.creditLimit", 2_000_000_000), agentSet(acc, "agency.money.overLimitAction", "BLOCK_NEW"), agentSet(acc, "agency.money.creditTermDays", term), agentSet(acc, "agency.money.statementCycle", SEMI)];
  const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
  const mkAgency = async (k0: string, tenant: string, o: { idn?: string; idnName?: string } = {}): Promise<Ag> => {
    let idn = o.idn ?? ""; const idnName = o.idnName ?? `${IDN_MARK} ${k0} ${STAMP}`;
    if (!idn) { idn = rid(`i${k0}`); await insertRow("AgentIdentity", { id: idn, displayName: idnName, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE", updatedAt: new Date() }); }
    const acc = rid(`acc${k0}`);
    await insertRow("AgentAccount", { id: acc, tenantId: tenant, identityId: idn, kind: "AGENT", code: `Q${k0}${hex(2)}`.toUpperCase().slice(0, 20), status: "ACTIVE", tierId: TIER[tenant] || null, partyId: rid("party"), unitIds: [UNIT_OF[tenant]], legalName: `${IDN_MARK} บจก. ${k0}`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false, approvedAt: new Date(), updatedAt: new Date() });
    await insertRow("AgentBalance", { agentAccountId: acc, tenantId: tenant, updatedAt: new Date() });
    AGY[k0] = { k: k0, acc, idn, idnName, tenant, u: {} }; return AGY[k0];
  };
  const mkAgUser = async (k0: string, tag: string, role: string) => {
    const a = AGY[k0]; const userId = rid("agu"); const email = `${EMAIL_PREFIX}${k0}-${tag}-${STAMP}@example.test`.toLowerCase(); const name = `${IDN_MARK} ${k0} ${tag}`;
    await insertRow("AgentUser", { id: userId, identityId: a.idn, displayName: name, role, status: "ACTIVE", updatedAt: new Date() });
    await insertRow("AgentLogin", { id: rid("lg"), agentUserId: userId, kind: "EMAIL", providerId: "email", subject: email, verifiedAt: new Date() });
    const memberId = rid("mem");
    await insertRow("AgentAccountMember", { id: memberId, tenantId: a.tenant, agentAccountId: a.acc, agentUserId: userId, role, active: true, addedByAgentUserId: userId, updatedAt: new Date() });
    a.u[tag] = { userId, memberId, email, token: "", name }; return a.u[tag];
  };
  const mails: { to: string; code: string }[] = [];
  const AUTH_DEPS: Rec = { sendAgentMail: async (m: unknown) => { const r = R(m); mails.push({ to: String(r.to ?? ""), code: typeof r.code === "string" ? r.code : "" }); }, rateLimit: async () => ({ ok: true, count: 1 }) };
  const loginMeta = (): Rec => ({ clientKey: `qc-${hex(6)}`, ip: `10.${randomBytes(1)[0]}.${randomBytes(1)[0]}.${randomBytes(1)[0]}`, userAgent: "qca23a-oracle", deps: AUTH_DEPS });
  const loginAs = async (u: AgUser): Promise<string> => {
    const r1 = R(await AUo("requestAgentLoginCode")({ email: u.email }, loginMeta())); ok(r1.ok === true, `ขอรหัส ${u.email}: ${fmt(r1)}`); codeIds.push(String(r1.codeId));
    const code = [...mails].reverse().find((m) => m.to === u.email)?.code; ok(code, `ไม่มีรหัส ${u.email}`);
    const r2 = R(await AUo("verifyAgentLoginCode")({ email: u.email, codeId: r1.codeId, code }, loginMeta())); ok(r2.ok === true && typeof r2.token === "string", `ยืนยันรหัส: ${fmt(r2)}`);
    u.token = String(r2.token); return u.token;
  };
  const tok = (k0: string, tag = "own"): string => { const u = AGY[k0]?.u[tag]; ok(u?.token, `ไม่มี token ${k0}:${tag} (${setupErr || "ยังไม่ตั้ง"})`); return u.token; };
  const actor = (k0: string, tag = "own"): Rec => ({ agentUserId: AGY[k0].u[tag].userId });
  const mkDep = async (prod: string, o: { date?: string; capacity?: number } = {}): Promise<string> => {
    const p = PRD[prod]; const date = o.date ?? DEP_DATE; const startsAt = new Date(BKK(date, "08:00").getTime() + (seq++ % 500) * 60_000); const id = rid("d");
    await insertRow("TripDeparture", { id, tenantId: p.tenant, unitId: p.unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 8 * HOUR),
      status: "OPEN", capacity: o.capacity ?? 200, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    return id;
  };
  const fxHold = async (depId: string, acc: string, qp: number, expiresIn = 3 * HOUR): Promise<string> => {
    const d = (await q<Rec>(`SELECT * FROM "TripDeparture" WHERE id = $1`, [depId]))[0]; const id = rid("h");
    await insertRow("TripHold", { id, tenantId: d.tenantId, unitId: d.unitId, departureId: depId, bookingId: null, channel: "AGENT_PORTAL", agentAccountId: acc, allotmentId: null, qtyPublic: qp, qtyAllot: 0, unitIds: [], purpose: "AGENT_HOLD",
      capKeyHash: hex(32), requestHash: hex(32), idempotencyKey: `ag:${acc}:qc${hex(6)}`, status: "ACTIVE", expiresAt: new Date(Date.now() + expiresIn), updatedAt: new Date() });
    await q(`UPDATE "TripDeparture" SET held = held + $2 WHERE id = $1`, [depId, qp]);
    return id;
  };
  const BOOKER = { name: "Jonas Weber", phone: "+66812345678", email: "jonas@example.invalid" };
  /** การจองเอเจนซี่ผ่านทางเดิม A1.5 (hold ดิบ → confirmAgentBooking) */
  const agBook = async (k0: string, tag: string, dep: string, prod: string, qty: number, remit = remitOf(qty)): Promise<string> => {
    const h = await fxHold(dep, AGY[k0].acc, qty);
    const r = await call(AS("confirmAgentBooking"), actor(k0, tag), { holdId: h, pax: [{ paxTypeId: PRD[prod].pt.ADULT, qty }], booker: BOOKER, agentRef: `PTD-${hex(2)}`, expectedRemitSatang: remit, idempotencyKey: key("cf") }, { now: new Date() });
    ok(r.ok === true && typeof r.bookingId === "string", `ยืนยัน ${k0}:${tag}: ${fmt(r)}`); return String(r.bookingId);
  };
  const staffCtx = (tenant = tA, unit = uA): Rec => ({ tenantId: tenant, unitId: unit, channel: "COUNTER", actor: { kind: "STAFF", userId: OWNER_OF[tenant] }, now: new Date(), locale: "th" });
  const bk = async (id: string) => (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};
  const codeOf = async (id: string) => String((await bk(id)).code ?? "");
  const countOf = async (sql: string, p: unknown[]) => num((await q<{ n: number }>(sql, p))[0]?.n ?? -1);
  /** สมุดดิบ (แบบ a1.6a2 seed) — แถว CHARGE ชุด + วันที่ไทย 10:00 */
  const seedLedger = async (k0: string, rows: [string, number, string][]) => {
    const a = AGY[k0]; const unit = UNIT_OF[a.tenant];
    await pgTx(async (c) => {
      const h = (await c.query(`SELECT "lastSeq" FROM "AgentBalance" WHERE "agentAccountId" = $1 FOR UPDATE`, [a.acc])).rows[0] as Rec | undefined; ok(h, `ไม่มีหัวสมุด ${k0}`);
      let sq = num(h!.lastSeq), sum = 0; let lastBk = "";
      for (const [kind, amt, d] of rows) {
        sq++; const at = new Date(`${d}T10:00:00+07:00`);
        const v: Rec = { id: rid("se"), tenantId: a.tenant, agentAccountId: a.acc, unitId: unit, seq: sq, kind, amountSatang: amt, idempotencyKey: `qcseed:${hex(8)}`, actorId: "qc", createdAt: at };
        if (kind === "CHARGE") lastBk = `bkqc${hex(4)}`;
        if (["CHARGE", "CHARGE_PASS_THROUGH", "COMMISSION_NETTED", "WHT_GROSSUP"].includes(kind)) { v.bookingKind = "TRIP"; v.bookingId = lastBk; }
        if (["COMMISSION_NETTED", "WHT_GROSSUP"].includes(kind)) v.commissionId = `cmqc${lastBk.slice(-8)}`;
        await insertRow("AgentLedgerEntry", v, c); sum += amt;
      }
      await c.query(`UPDATE "AgentBalance" SET "balanceSatang" = "balanceSatang" + $2::bigint, "lastSeq" = $3, version = version + 1 WHERE "agentAccountId" = $1`, [a.acc, sum, sq]);
    });
  };
  const stCtx = (tenant: string): Rec => ({ tenantId: tenant, actorUserId: OWNER_OF[tenant] });
  const STC: Record<string, string> = {}; const STID: Record<string, string> = {};
  /** สร้าง+ออกใบผ่านบริการจริงของร้าน (A1.6) */
  const genIssue = async (k0: string, periodKey: string, tag: string) => {
    const a = AGY[k0];
    const g = V(await call(AG("generateAgentStatement"), stCtx(a.tenant), { agentAccountId: a.acc, periodKey }, { now: NOWD }), `สร้างใบ ${k0} ${periodKey}`); ok(g.created === true && g.statementId, `สร้างใบ ${k0}: ${fmt(g)}`);
    const ver = num((await q<Rec>(`SELECT version FROM "AgentStatement" WHERE id = $1`, [g.statementId]))[0]?.version);
    V(await call(AG("issueAgentStatement"), stCtx(a.tenant), { statementId: String(g.statementId), expectedVersion: ver }, { now: NOWD }), `ออกใบ ${k0} ${periodKey}`);
    STID[tag] = String(g.statementId); STC[tag] = String((await q<Rec>(`SELECT code FROM "AgentStatement" WHERE id = $1`, [g.statementId]))[0]?.code ?? "");
  };
  const rawSt = async (k0: string, tag: string, o: Rec) => {
    const a = AGY[k0]; const id = rid("st"); const code = `ST-QC-${tag.toUpperCase()}-${hex(3)}`.toUpperCase();
    await insertRow("AgentStatement", { id, tenantId: a.tenant, agentAccountId: a.acc, code, periodKey: `qc:${tag}:${hex(2)}`, periodFrom: "2026-10-01", periodTo: "2026-10-15", status: "DRAFT", salesSatang: 0, passThroughSatang: 0, commissionSatang: 0, commissionVatSatang: 0, whtSatang: 0, cancelledSatang: 0, paidDuringPeriodSatang: 0, totalSatang: 0, openingSatang: 0, receiveUnitId: UNIT_OF[a.tenant], dueAt: BKK("2026-10-23", "00:00"), updatedAt: new Date(), ...o });
    STID[tag] = id; STC[tag] = code;
  };
  const receipt = (k0: string, amount: number) => call(AG("recordAgentReceipt"), stCtx(AGY[k0].tenant), { agentAccountId: AGY[k0].acc, kind: "PAYMENT", unitId: UNIT_OF[AGY[k0].tenant], amountSatang: amount, tender: "TRANSFER", receivedAt: new Date(Date.now() - HOUR), reference: refDigits(), idempotencyKey: key("rc") }, { now: new Date() });
  const cloneBookings = async (srcId: string, n: number, tag: string) => {
    const cs = (await cols("TripBooking")).map((c) => c.column_name);
    const expr = cs.map((c) => c === "id" ? `'${IDN_MARK}cl${tag}' || g::text` : c === "code" ? `'TR-Q${tag.toUpperCase()}-' || lpad(g::text, 6, '0')` : c === "publicTokenHash" ? `CASE WHEN b."publicTokenHash" IS NULL THEN NULL ELSE md5(b.id || g::text) END` : `b."${c}"`);
    await pool.query(`INSERT INTO "TripBooking" (${cs.map((c) => `"${c}"`).join(", ")}) SELECT ${expr.join(", ")} FROM "TripBooking" b CROSS JOIN generate_series(1, $2::int) g WHERE b.id = $1`, [srcId, n]);
  };
  const B: Record<string, string> = {}; const BC: Record<string, string> = {}; const D: Record<string, string> = {}; const H: Record<string, string> = {};
  const POISON: Record<string, string> = { p1: `=HYPERLINK("http://x.invalid","y")`, p2: "+1", p3: "-2", p4: "@x", p5: "\t=x", p6: `A\r\nB\u202EC"q",z` };
  const POISON_OUT: Record<string, string> = { p1: `'=HYPERLINK("http://x.invalid","y")`, p2: "'+1", p3: "'-2", p4: "'@x", p5: "'=x", p6: `A  B C"q",z` };
  const P6_NAME = "N\u2028ame\u2066", P6_NAME_OUT = "N ame";
  const LEAD = "Somchai Leadname", LEAD_PHONE = "+66899990001", MED_DOB = "1990-05-17", MED_DOC = "QX1234567";
  const TODAY = ymdIn(BKK_TZ);
  let LINK_BOOKING = "";
  try {
    for (const [t, k0, slug, name] of [[tA, "a", SA, SHOP_A_NAME], [tB, "b", SB, SHOP_B_NAME], [tF, "f", SF, `ร้านทดสอบ A23 f ${STAMP}`]] as const) { await insertRow("Tenant", { id: t, name, slug, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(t); void k0; }
    for (const [u, t, tz] of [[uA, tA, BKK_TZ], [uA2, tA, BKK_TZ], [uB, tB, BKK_TZ], [uF, tF, FAR_TZ]] as const) await insertRow("BusinessUnit", { id: u, tenantId: t, type: "TRIPS", status: "ACTIVE", name: `หน่วย ${u.slice(-5)}`, slug: `${SLUG}${u.slice(-8)}-${STAMP}`, settings: JSON.stringify({ timezone: tz }), updatedAt: new Date() });
    await mkUser(tA, "oa", "OWNER"); await mkUser(tB, "ob", "OWNER"); await mkUser(tF, "of", "OWNER");
    for (const t of [tA, tB]) await insertRow("PaymentProfile", { id: rid("pp"), tenantId: t, promptpayId: "0812345678", displayName: `ร้าน A23 ${STAMP}`, updatedAt: new Date() });
    const PAXF = { fullName: "REQUIRED", nationality: "REQUIRED", dob: "REQUIRED", sex: "OPTIONAL", docType: "REQUIRED", docNumber: "REQUIRED", docExpiry: "REQUIRED", phone: "OPTIONAL", birthPlace: "OFF", certLevel: "OFF", diveCount: "OFF", lastDiveAt: "OFF", finSize: "OFF", allergies: "OFF", pickupHotel: "OPTIONAL" };
    for (const [t, u] of [[tA, uA], [tB, uB]] as const) {
      const park = R(R(await S("resolveSetting")({ tenantId: t }, "trips.parkFee.table", { unitId: u })).value);
      await setV(t, [{ key: "trips.tax.vatRegistered", scope: "UNIT", scopeId: u, value: { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 } },
        { key: "trips.parkFee.table", scope: "UNIT", scopeId: u, value: { ...park, shopRates: [{ label: "เกาะราชา", adultSatang: PARK, childSatang: PRODUCT_RACHA.parkChildSatang, diverSatang: null, effectiveFrom: "2026-11-01" }] } },
        { key: "trips.public.bookingEnabled", scope: "UNIT", scopeId: u, value: true }, { key: "trips.pax.fields", scope: "UNIT", scopeId: u, value: PAXF },
        { key: "trips.pdpa.maskOnScreen", scope: "UNIT", scopeId: u, value: true }]);
    }
    await mkProd("A", tA, uA); await mkProd("A2", tA, uA2); await mkProd("B", tB, uB);
    for (const t of [tA, tB, tF]) { const r = R(await AG("ensureAgentTiers")({ tenantId: t, actorUserId: OWNER_OF[t] })); ok(r.ok === true, `ensureAgentTiers: ${fmt(r)}`); TIER[t] = String(asArr(r.tiers).find((x) => x.code === "B")?.id ?? ""); }
    for (const k0 of ["KA", "KY", "KS", "KM", "KN", "KT", "KP", "KQ", "KX", "KC", "KZ", "KBIG"]) await mkAgency(k0, tA);
    await mkAgency("KAB", tB, { idn: AGY.KA.idn, idnName: AGY.KA.idnName }); await mkAgency("KF", tF);
    await setV(tA, [...credit(AGY.KA.acc, "7"), ...["KY", "KS", "KM", "KN", "KT", "KQ", "KX", "KC", "KZ", "KBIG"].flatMap((k0) => credit(AGY[k0].acc)), agentSet(AGY.KP.acc, "agency.money.paymentMethod", "PAY_NOW")]);
    await setV(tB, credit(AGY.KAB.acc)); await setV(tF, credit(AGY.KF.acc));
    await mkAgUser("KA", "own", "OWNER"); await mkAgUser("KA", "adm", "ADMIN"); await mkAgUser("KA", "sal", "SALES"); await mkAgUser("KA", "sal2", "SALES"); await mkAgUser("KA", "acct", "ACCOUNTING");
    for (const k0 of ["KY", "KS", "KM", "KN", "KT", "KP", "KQ", "KX", "KC", "KZ", "KBIG", "KF"]) await mkAgUser(k0, "own", "OWNER");
    { const mem = rid("mem"); await insertRow("AgentAccountMember", { id: mem, tenantId: tB, agentAccountId: AGY.KAB.acc, agentUserId: AGY.KA.u.own.userId, role: "OWNER", active: true, addedByAgentUserId: AGY.KA.u.own.userId, updatedAt: new Date() }); AGY.KAB.u.own = { ...AGY.KA.u.own, memberId: mem }; }
    for (const a of Object.values(AGY)) if (a.k !== "KAB") for (const u of Object.values(a.u)) await loginAs(u);
    AGY.KAB.u.own.token = AGY.KA.u.own.token;
    await AG("installAgencyPricingPort")();
    D.D1 = await mkDep("A"); D.D2 = await mkDep("A", { date: DEP2_DATE }); D.D3 = await mkDep("A", { date: DEP3_DATE }); D.DB = await mkDep("B"); D.DB2 = await mkDep("B", { date: "2027-04-15" });
    const plan: [string, string, string, string, string, number][] = [
      ["main", "KA", "own", "D1", "A", 2], ["med", "KA", "own", "D1", "A", 1], ["s1", "KA", "sal", "D1", "A", 1], ["s2", "KA", "sal2", "D1", "A", 1], ["adm", "KA", "adm", "D1", "A", 2],
      ["can", "KA", "own", "D1", "A", 2], ["exp", "KA", "own", "D1", "A", 1], ["trv", "KA", "own", "D1", "A", 1], ["hold", "KA", "own", "D1", "A", 1], ["pend", "KA", "own", "D1", "A", 1],
      ["pn", "KA", "own", "D1", "A", 2], ["pns", "KA", "sal", "D1", "A", 1], ["pns2", "KA", "sal2", "D1", "A", 1], ["dc", "KA", "own", "D3", "A", 2], ["hc", "KA", "own", "D2", "A", 1],
      ["net", "KA", "own", "D1", "A", 1], ["shop", "KA", "own", "D1", "A", 1], ["chg", "KA", "own", "D1", "A", 2],
      ["p1", "KA", "own", "D1", "A", 1], ["p2", "KA", "own", "D1", "A", 1], ["p3", "KA", "own", "D1", "A", 1], ["p4", "KA", "own", "D1", "A", 1], ["p5", "KA", "own", "D1", "A", 1], ["p6", "KA", "own", "D1", "A", 1],
      ["y", "KY", "own", "D1", "A", 2], ["b", "KAB", "own", "DB", "B", 2], ["b2", "KAB", "own", "DB2", "B", 1], ["pnx", "KP", "own", "D1", "A", 1], ["pex", "KP", "own", "D1", "A", 1],
      ["q1", "KQ", "own", "D1", "A", 1], ["x", "KX", "own", "D1", "A", 1], ["big", "KBIG", "own", "D1", "A", 1], ["z1", "KZ", "own", "D1", "A", 1],
    ];
    for (const [k0, ag, tag, dep, prod, qty] of plan) { B[k0] = await agBook(ag, tag, D[dep], prod, qty); BC[k0] = await codeOf(B[k0]); }
    // M3: ไม่ gross-up (ค่าตั้งระดับเอเจนซี่ · การจองใหม่เท่านั้น) แล้วคืนค่า
    await setV(tA, [agentSet(AGY.KA.acc, "agency.wht.grossUpOnNetRemit", false)]);
    B.ng = await agBook("KA", "own", D.D1, "A", 2, remitOf(2, false)); BC.ng = await codeOf(B.ng);
    await setV(tA, [agentSet(AGY.KA.acc, "agency.wht.grossUpOnNetRemit", true)]);
    // ผู้เดินทาง (ทางร้าน STAFF) — ชื่อคนแรก/ข้อมูลอ่อนไหวที่ต้องไม่หลุด
    const slots = async (bookingId: string) => { const r = R(await PX("ensurePassengerSlots")(staffCtx(), { bookingId })); ok(r.ok === true, `ensurePassengerSlots: ${fmt(r)}`); return (await q<{ id: string }>(`SELECT id FROM "TripPassenger" WHERE "bookingId" = $1 ORDER BY "createdAt", id`, [bookingId])).map((x) => x.id); };
    const staffSave = async (pid: string, fields: Rec) => { const p = (await q<Rec>(`SELECT answers FROM "TripPassenger" WHERE id = $1`, [pid]))[0] ?? {}; const rev = num(R(p.answers).rev ?? 0) || 0; const r = R(await PX("updateTripPassenger")(staffCtx(), { passengerId: pid, idempotencyKey: key("st"), expectedRev: rev, fields })); ok(r.ok === true, `updateTripPassenger: ${fmt(r)}`); };
    const pm = await slots(B.main); await staffSave(pm[0], { fullName: LEAD, phone: LEAD_PHONE });
    const pmed = await slots(B.med); await staffSave(pmed[0], { fullName: "Mali Medical", dob: MED_DOB, docNumber: MED_DOC });
    const ps1 = await slots(B.s1); await staffSave(ps1[0], { fullName: "Sal Lead" });
    const p6 = await slots(B.p6); await q(`UPDATE "TripPassenger" SET "fullName" = $2 WHERE id = $1`, [p6[0], P6_NAME]);
    const py = await slots(B.y); await staffSave(py[0], { fullName: "Yother Traveller" });
    // สถานะ (ตั้งตรงแบบ a2.1a/a2.2a · ไม่แตะสมุด) — can: ยกเลิกแต่คอมฯ ยังเหลือ (NO_CLAWBACK · ไม่ VOID) · hold/pend มีคอมฯ (M2)
    await q(`UPDATE "TripBooking" SET status = 'CANCELLED', "cancelledAt" = now(), "cancelReason" = 'QCSECRET ข้อความภายในร้าน', version = version + 1 WHERE id = $1`, [B.can]);
    await q(`UPDATE "TripBooking" SET status = 'EXPIRED', version = version + 1 WHERE id = ANY($1::text[])`, [[B.exp]]);
    await q(`UPDATE "TripBooking" SET status = 'TRAVELLED', "travelledAt" = now(), version = version + 1 WHERE id = $1`, [B.trv]);
    await q(`UPDATE "TripBooking" SET status = 'HOLD', version = version + 1 WHERE id = $1`, [B.hold]);
    await q(`UPDATE "TripBooking" SET status = 'PENDING', version = version + 1 WHERE id = $1`, [B.pend]);
    for (const k0 of ["pn", "pns", "pns2", "pnx"]) { await q(`UPDATE "TripBooking" SET status = 'HOLD', "payMethod" = 'PAY_NOW', version = version + 1 WHERE id = $1`, [B[k0]]); await q(`UPDATE "TripHold" SET status = 'ACTIVE', "expiresAt" = $2 WHERE "bookingId" = $1`, [B[k0], new Date(Date.now() + (k0 === "pnx" ? -HOUR : 2 * HOUR))]); }
    await q(`UPDATE "TripBooking" SET status = 'EXPIRED', "payMethod" = 'PAY_NOW', version = version + 1 WHERE id = $1`, [B.pex]);
    // รอบยกเลิก: hc = HOLD ที่ถูกยกเลิกพร้อมรอบ (D2 CANCELLED · ไม่มีแถวผล) · dc = ขายแล้ว มีแถวผล AGENCY_MONEY_HELD บนรอบปัจจุบัน (D3 ยังเปิด)
    await q(`UPDATE "TripBooking" SET status = 'CANCELLED', "cancelledAt" = now(), version = version + 1 WHERE id = $1`, [B.hc]);
    await q(`UPDATE "TripDeparture" SET status = 'CANCELLED' WHERE id = $1`, [D.D2]);
    await insertRow("TripDepartureCancelOutcome", { id: rid("oc"), tenantId: tA, unitId: uA, departureId: D.D3, bookingId: B.dc, choice: "AGENCY_MONEY_HELD", by: "SYSTEM_DEFAULT", consent: null, at: new Date(), createdAt: new Date(), updatedAt: new Date() });
    // M3/MINOR 7/8: snapshot NET · collectMode SHOP · snapshot ใหม่ (การจองถูกแก้: สามช่องชุดใหม่ · totals.payableSatang ยังเป็นค่าเก่า = กับดักแหล่งผสม)
    await q(`UPDATE "TripBooking" SET "policySnapshot" = jsonb_set("policySnapshot"::jsonb, '{commission,mode}', '"NET"') WHERE id = $1`, [B.net]);
    try { await q(`UPDATE "TripBooking" SET "collectMode" = 'SHOP' WHERE id = $1`, [B.shop]); } catch (e) { FXW.push(`collectMode SHOP: ${errMsg(e)}`); }
    await q(`UPDATE "TripBooking" SET "policySnapshot" = jsonb_set(jsonb_set(jsonb_set("policySnapshot"::jsonb, '{commission,collectFromCustomerSatang}', '410000'), '{commission,remitToShopSatang}', '359075'), '{commission,agentEarnsSatang}', '52500'),
      "netToShopSatang" = 359075, "commissionSatang" = 52500, version = version + 1 WHERE id = $1`, [B.chg]);
    for (const k0 of Object.keys(POISON)) await q(`UPDATE "TripBooking" SET "agentRef" = $2 WHERE id = $1`, [B[k0], POISON[k0]]);
    // ลิงก์ขายของ KA (การจองของร้าน · ต้องไม่อยู่ในตาราง/ไฟล์ของเอเจนซี่)
    try {
      const f = (LKM.mod?.createAgentLink ?? AGI.mod?.createAgentLink) as AnyFn | undefined; ok(typeof f === "function", "ไม่มี createAgentLink");
      const lk = V(await call(f as AnyFn, { tenantId: tA, actorUserId: USR.oa }, { agentAccountId: AGY.KA.acc, showBrand: true, idempotencyKey: key("lk") }, { now: new Date() }), "createAgentLink");
      const linkId = String(R(lk.link ?? lk).id);
      const ckey = String(fnOf(PUBI, "bookClientKey", "platform/trips-public")(`100.74.${randomBytes(1)[0]}.${randomBytes(1)[0]}`));
      const pubCtx: Rec = { tenantId: tA, unitId: uA, channel: "WEB", actor: { kind: "PUBLIC", clientKey: ckey }, now: new Date(), locale: "th" };
      const quote: Rec = { lines: [{ productKind: "TRIP", unitId: uA, productId: PRD.A.id, slotId: D.D1, optionId: PRD.A.opt, pax: [{ paxTypeId: PRD.A.pt.ADULT, qty: 2 }], extras: [] }], attribution: { linkId } };
      const qt = V(await call(T("quoteTrips"), pubCtx, quote), "quoteTrips"); const basketToken = randomBytes(24).toString("base64url");
      const h = V(await call(T("holdTrips"), pubCtx, { quote, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("bh"), basketToken }), "holdTrips");
      const c = await call(T("confirmTrips"), pubCtx, { holdIds: h.holdIds, basketId: h.basketId, basketToken, quote, quoteId: qt.quoteId, idempotencyKey: key("bc"), booker: { name: "ลูกค้าลิงก์ ทดสอบ", phone: `06${String(Date.now() % 100_000_000).padStart(8, "0")}` }, pay: { method: "PAY_NOW" } });
      LINK_BOOKING = String(asArr(c.value)[0]?.bookingId ?? ""); ok(c.ok === true && LINK_BOOKING, `confirmTrips: ${fmt(c)}`); BC.link = await codeOf(LINK_BOOKING);
    } catch (e) { FXW.push(`การจองลิงก์: ${errMsg(e)}`); }
    // D11: hold ACTIVE (≤ 6 ชม.) + คำขอ APPROVED ผูก hold นั้น · คำขอ REJECTED ผูก hold ที่ปล่อยแล้ว
    H.hA = await fxHold(D.D1, AGY.KA.acc, 1); H.hR = await fxHold(D.D1, AGY.KA.acc, 1); await q(`UPDATE "TripHold" SET status = 'RELEASED' WHERE id = $1`, [H.hR]); await q(`UPDATE "TripDeparture" SET held = held - 1 WHERE id = $1`, [D.D1]);
    for (const [hid, stt, ago] of [[H.hA, "APPROVED", 2], [H.hR, "REJECTED", 1]] as const) await insertRow("AgentRequest", { id: rid("rq"), tenantId: tA, agentAccountId: AGY.KA.acc, requestedByAgentUserId: AGY.KA.u.own.userId, kind: "BOOKING", payload: {}, holdId: hid, productKind: "TRIP", productId: PRD.A.id, slotId: D.D1, qty: 1, status: stt, decidedById: USR.oa, decidedAt: new Date(Date.now() - ago * HOUR), updatedAt: new Date() });
    H.hX = await fxHold(D.D1, AGY.KX.acc, 1);
    // ใบแจ้งยอด (บริการจริงของร้าน · NOWD = 5 ธ.ค. 2569): KA/KS/KM 2 ใบเปิด (718,150 + 1,436,300) · KT ใบเดียว 1e10 · KF ร้านเขตไกล · KAB ร้าน B
    for (const k0 of ["KA", "KS", "KM"]) { await seedLedger(k0, [...CHARGE_SET4("2026-11-05"), ...CHARGE_SET4("2026-11-20"), ...CHARGE_SET4("2026-11-21")]); await genIssue(k0, "S:2026-11:1", `${k0}1`); await genIssue(k0, "S:2026-11:2", `${k0}2`); }
    await q(`UPDATE "AgentStatement" SET "receiveUnitId" = $2 WHERE id = $1`, [STID.KM2, uA2]);
    await rawSt("KA", "dr", { periodKey: "S:2026-12:1", periodFrom: "2026-12-01", periodTo: "2026-12-15", status: "DRAFT", totalSatang: 5_000, salesSatang: 5_000, dueAt: BKK("2026-12-23", "00:00"), prevStatementId: STID.KA2 });
    await rawSt("KA", "vi", { status: "VOID", issuedAt: BKK("2026-10-16", "09:00"), voidedAt: BKK("2026-10-20", "09:00"), totalSatang: 7_000, salesSatang: 7_000 });
    await rawSt("KA", "vn", { periodFrom: "2026-09-16", periodTo: "2026-09-30", status: "VOID", issuedAt: null, voidedAt: BKK("2026-10-02", "09:00"), totalSatang: 9_000, salesSatang: 9_000 });
    try { await seedLedger("KT", Array.from({ length: 5 }, () => ["CHARGE", 2_000_000_000, "2026-11-05"] as [string, number, string])); await genIssue("KT", "S:2026-11:1", "KT1"); } catch (e) { FXW.push(`KT (TOO_LARGE): ${errMsg(e)}`); }
    try { await seedLedger("KF", CHARGE_SET4("2026-11-20")); await genIssue("KF", "S:2026-11:2", "KF2"); await q(`UPDATE "AgentStatement" SET "dueAt" = $2 WHERE id = $1`, [STID.KF2, localAt(addDays(ymdIn(FAR_TZ), 4), FAR_TZ, 0)]); } catch (e) { FXW.push(`KF (เขตเวลาไกล): ${errMsg(e)}`); }
    try { await seedLedger("KAB", CHARGE_SET4("2026-11-05")); await genIssue("KAB", "S:2026-11:1", "KAB1"); } catch (e) { FXW.push(`KAB (ใบร้าน B): ${errMsg(e)}`); }
    for (let i = 0; i < 21; i++) { const pf = addDays("2025-01-01", i * 16); await rawSt("KC", `c${i}`, { periodKey: `qc:c:${i}`, periodFrom: pf, periodTo: addDays(pf, 14), status: "ISSUED", issuedAt: new Date(Date.parse(`${addDays(pf, 15)}T03:00:00Z`)), dueAt: new Date(Date.parse(`${addDays(pf, 22)}T17:00:00Z`)), prevStatementId: i ? STID[`c${i - 1}`] : null }); }
    // โควตา (วันนี้ไทย +1..+10): ปกติ · ว่าง · รอบยกเลิก · คืนแล้ว · เลย releaseAt · หน่วยนอกบัญชี · +10 วัน · บัญชีอื่น
    const qd = async (n: number, prod = "A") => { const id = await mkDep(prod, { date: addDays(TODAY, n) }); return id; };
    D.Q1 = await qd(1); D.Q2 = await qd(2); D.Q3 = await qd(3); D.Q4 = await qd(4); D.Q5 = await qd(5); D.QU = await qd(2, "A2"); D.Q10 = await qd(10);
    await q(`UPDATE "TripDeparture" SET status = 'CANCELLED' WHERE id = $1`, [D.Q3]);
    const startOf = async (dep: string) => (await q<Rec>(`SELECT "startsAt" FROM "TripDeparture" WHERE id = $1`, [dep]))[0]?.startsAt as Date;
    const allot = async (k0: string, dep: string, prod: string, o: Rec) => { const d = (await q<Rec>(`SELECT * FROM "TripDeparture" WHERE id = $1`, [dep]))[0]; return insertRow("AgentAllotment", { id: rid("al"), tenantId: tA, agentAccountId: AGY[k0].acc, productKind: "TRIP", slotId: dep, unitId: PRD[prod].unit, productId: PRD[prod].id, slotDate: String(d.localDate instanceof Date ? (d.localDate as Date).toISOString().slice(0, 10) : d.localDate).slice(0, 10), used: 0, held: 0, returnedToPublic: 0, releaseAt: new Date((await startOf(dep)).getTime() - HOUR), updatedAt: new Date(), ...o }); };
    await allot("KA", D.Q1, "A", { qty: 10, used: 4, held: 2 }); await allot("KA", D.Q2, "A", { qty: 5 }); await allot("KA", D.Q3, "A", { qty: 3 });
    await allot("KA", D.Q4, "A", { qty: 6, used: 1, releaseAt: new Date(Date.now() - 2 * HOUR), releasedAt: new Date(Date.now() - HOUR), releasedQty: 5 });
    await allot("KA", D.Q5, "A", { qty: 4, used: 1, releaseAt: new Date(Date.now() - HOUR) }); await allot("KA", D.QU, "A2", { qty: 3 }); await allot("KA", D.Q10, "A", { qty: 2 }); await allot("KY", D.Q1, "A", { qty: 9 });
    // ภาระ: KX 2,001 การจอง (ตัด 2,000) · KBIG 20,000 (MINOR 10 จดตัวเลข)
    await cloneBookings(B.x, 2_000, "x"); await cloneBookings(B.big, 19_999, "big");
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งฟิกซ์เจอร์ไม่สำเร็จ: ${setupErr}`); }
  if (FXW.length) for (const w of FXW) console.log(`  ⚠️ ฟิกซ์เจอร์ย่อย: ${w}`);
  const needFx = () => ok(!setupErr && AGY.KA?.u.own?.token && B.main && STID.KA2, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`);
  /** ถังอ่าน/ส่งออกของร้านถูกล้างก่อนทุกคำขอของข้อสอบ (ข้อสอบเรียกซ้ำมาก) — ยกเว้นข้อที่วัดถังเอง (KEEP) */
  let KEEP = false; const TEN_OF: Record<string, string> = { [SA]: tA, [SB]: tB, [SF]: tF };
  const pcall = async (fn: NewFn, token: string, input: Rec, slug = SA, who = ""): Promise<Rec> => {
    if (!KEEP) await q(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1 OR key LIKE $2`, [`agency:portal:read:${TEN_OF[slug] ?? "x"}:%`, `agency:portal:export:${TEN_OF[slug] ?? "x"}:%`]);
    const r = await call(PF(fn), token, { shopSlug: slug, ...input }); OUT.push({ fn, r, who }); return r;
  };
  const keep = async <X,>(f: () => Promise<X>): Promise<X> => { KEEP = true; try { return await f(); } finally { KEEP = false; } };
  const pin = (fn: NewFn, k0: string, input: Rec = {}, tag = "own", slug = SA) => pcall(fn, tok(k0, tag), input, slug, `${k0}:${tag}`);
  const GARBAGE = "ag_garbagegarbagegarbagegarbagegarbagegarbagega";
  const gateFail = async (fn: NewFn, input: Rec = {}) => JSON.stringify(await call(PF(fn), GARBAGE, { shopSlug: SA, ...input }));
  const home = (k0: string, tag = "own", input: Rec = {}) => call(AUo("portalHome"), tok(k0, tag), { shopSlug: SA, ...input });
  const walkT = async (k0: string, tag: string, input: Rec): Promise<{ items: Rec[]; first: Rec; pages: number }> => {
    const items: Rec[] = []; let cursor: unknown = undefined, first: Rec = {}, pages = 0;
    for (let i = 0; i < 400; i++) { const r = await pin("portalTable", k0, { ...input, ...(cursor ? { cursor } : {}) }, tag); ok(r.ok === true, `portalTable ${k0}:${tag}: ${fmt(r)}`); if (i === 0) first = r; pages++; items.push(...asArr(r.items)); cursor = r.nextCursor; if (!cursor) break; }
    return { items, first, pages };
  };
  const stRowsShop = async (k0: string): Promise<Rec[]> => { const a = AGY[k0]; const r = await call(AG("listAgentStatements"), stCtx(a.tenant), { agentAccountId: a.acc, limit: 50 }); ok(r.ok === true, `listAgentStatements: ${fmt(r)}`); return asArr(r.rows); };
  const stDetailShop = async (k0: string, tag: string): Promise<Rec> => { const r = await call(AG("agentStatementDetail"), stCtx(AGY[k0].tenant), { statementId: STID[tag] }); ok(r.ok === true, `agentStatementDetail: ${fmt(r)}`); return r; };
  const openDue = async (k0: string): Promise<Rec> => R(await fnOf(AMS, "myOpenStatementDue", "agent-money-statement")({ tenantId: AGY[k0].tenant, agentAccountId: AGY[k0].acc }, { now: new Date() }));
  const dueDateOf = (dueAt: unknown, tz = BKK_TZ) => ymdIn(tz, new Date(dueAt as Date).getTime() - 1);
  const stFlat = (r: Rec): Rec => (asRec(r.statement) ? { ...R(r.statement), ...r } : r);
  const alertsOf = (d: Rec): Rec[] => (Array.isArray(d.alerts) ? asArr(d.alerts) : asArr(R(d.alerts).items));
  const quotaOf = (d: Rec): Rec[] => (Array.isArray(d.quota) ? asArr(d.quota) : asArr(R(d.quota).items));
  const isNullish = (v: unknown) => v === null || v === undefined;
  /** oracle เงินต่อแถว (§2.3 ตาราง · จากฐานโดยตรง) */
  const moneyOracle = async (code: string, tenant = tA): Promise<Rec | null> => {
    const b = (await q<Rec>(`SELECT status, "collectMode", "netToShopSatang", "policySnapshot"->'commission' AS c FROM "TripBooking" WHERE "tenantId" = $1 AND code = $2`, [tenant, code]))[0]; ok(b, `ไม่มีการจอง ${code}`);
    const c = R(b.c); if (b.collectMode !== "AGENT" || ["CANCELLED", "EXPIRED"].includes(String(b.status))) return null;
    const net = ["NET", "MARKUP"].includes(String(c.mode)); const gu = R(c.wht).grossUp === true;
    return { collectSatang: net ? null : num(c.collectFromCustomerSatang), remitSatang: num(c.remitToShopSatang), earnSatang: net ? null : num(c.agentEarnsSatang), remitIncludesWht: gu };
  };
  const pickMoney = (m: unknown): Rec | null => { const x = asRec(m); return x ? { collectSatang: x.collectSatang ?? null, remitSatang: x.remitSatang ?? null, earnSatang: x.earnSatang ?? null, remitIncludesWht: x.remitIncludesWht } : null; };
  const kaCodes = async (where = "TRUE", p: unknown[] = []) => new Set((await q<{ code: string }>(`SELECT code FROM "TripBooking" WHERE "tenantId" = $1 AND "agentAccountId" = $2 AND "linkId" IS NULL AND "travelDate" BETWEEN $3 AND $4 AND ${where}`, [tA, AGY.KA.acc, RANGE.from, RANGE.to, ...p])).map((r) => r.code));

  await st("PC-2", "[db] ฟิกซ์เจอร์: ร้าน A/B/F(เขตเวลาไกล) · KA (OWNER/ADMIN/SALES×2/ACCOUNTING) + 13 บัญชี · การจอง 34 รายการผ่านทางเดิม · ใบแจ้งยอดผ่านบริการร้าน (KA/KS/KM 2 ใบเปิด) · โควตา 8 แถว · คัดลอก KX 2,001 / KBIG 20,000", async () => {
    needFx(); for (const a of Object.values(AGY)) for (const [tag, u] of Object.entries(a.u)) ok(u.token, `${a.k}:${tag} ไม่มี token`);
    eq([Object.keys(B).length, await countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "agentAccountId" = $1`, [AGY.KX.acc]), await countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "agentAccountId" = $1`, [AGY.KBIG.acc]), await countOf(`SELECT count(*)::int AS n FROM "AgentAllotment" WHERE "tenantId" = $1`, [tA])], [34, 2_001, 20_000, 8], "จำนวน");
  });
  await st("PC-4", "[service] ตัวควบคุมบริการร้านเดิม (oracle ของข้อเงิน): myOpenStatementDue(KA) = Σ คงเหลือ listAgentStatements = 2,154,450 · 2 ใบเปิด · ใบเก่าครบกำหนดก่อน · KA เทอม 7 วัน (dueAt − periodTo) · receiverFor(A) = 0812345678 · receiverFor(F) = null · ส่งร้าน main = 718,150 · ng = 715,000", async () => {
    needFx(); const due = await openDue("KA"); const rows = await stRowsShop("KA");
    const open = rows.filter((r) => num(r.outstandingSatang) > 0);
    eq([num(due.outstandingSatang), num(due.openStatements), open.reduce((s, r) => s + num(r.outstandingSatang), 0), due.dueDate], [2_154_450, 2, 2_154_450, dueDateOf(rows.find((r) => r.code === STC.KA1)?.dueAt)], "ใบเปิด");
    const s2 = rows.find((r) => r.code === STC.KA2) ?? {}; eq(daysBetween(String(s2.periodTo), dueDateOf(s2.dueAt)), 7, "เทอม KA");
    const rf = fnOf(RCV, "receiverFor", "payment/receiver");
    eq([R(await rf({ tenantId: tA }, uA)).promptpayId, await rf({ tenantId: tF }, uF)], ["0812345678", null], "ผู้รับ");
    eq([num((await bk(B.main)).netToShopSatang), num((await bk(B.ng)).netToShopSatang)], [718_150, 715_000], "ส่งร้าน");
  });
  await st("PC-5", "[pure] ตัวกลายพันธุ์ของข้อเงิน: oracle ต่อแถวจับ (ก) remit +1 (ข) collect จาก totals.payableSatang ของ chg (ค) earn ของการจองอื่น (ง) remitIncludesWht กลับค่า — ตัวเทียบไม่ผ่านทุกตัวกลายพันธุ์", async () => {
    needFx(); const o = await moneyOracle(BC.chg); ok(o, "chg ไม่มีเงิน"); const om = await moneyOracle(BC.main); ok(om, "main ไม่มีเงิน");
    const payableChg = num(R(R((await bk(B.chg)).policySnapshot).totals).payableSatang);
    const mut = [{ ...o, remitSatang: num(o.remitSatang) + 1 }, { ...o, collectSatang: payableChg }, { ...o, earnSatang: om.earnSatang }, { ...o, remitIncludesWht: !o.remitIncludesWht }];
    eq(mut.map((m) => isDeepStrictEqual(m, o)), [false, false, false, false], "กลายพันธุ์ต้องไม่เท่า oracle"); ok(payableChg !== num(o.collectSatang), `กับดักแหล่งผสมใช้ไม่ได้ (${payableChg})`);
  });

  // ═══════════════ F. มีตัวห่อ/route ═══════════════
  section("F", "ตัวห่อใหม่ 7 ตัว · route ส่งออก (SN-1 · SN-2)");
  await st("F-1", "[code] agent-auth ส่งออก portalDesk · portalTable · portalExport · portalStatements · portalStatement · portalPay · portalQuota", () => { const miss = NEW_FNS.filter((n) => typeof AU.mod?.[n] !== "function"); if (miss.length) throw new NotBuilt(`ยังไม่ส่งออก ${miss.join(", ")}`); });
  let ROUTE: { mod: Rec | null; err: string } = { mod: null, err: "" };
  await st("F-2", "[code] route ส่งออก src/app/agent/[shop]/bookings/export/route.ts มี GET (agentRoute) และนำเข้าได้", async () => {
    if (!existsSync(join(ROOT, ROUTE_FILE))) throw new NotBuilt(`ไม่มี ${ROUTE_FILE}`);
    ROUTE = await tryImport("@/app/agent/[shop]/bookings/export/route"); ok(typeof ROUTE.mod?.GET === "function", `นำเข้า route ไม่ได้/ไม่มี GET: ${ROUTE.err}`);
  });

  // ═══════════════ G. ประตู/ขอบเขต/IDOR ═══════════════
  section("G", "ประตู · แยกร้าน/บัญชี · IDOR ด้วยรหัสใบ/การจอง · บัญชีถูกปิด/สมาชิกถอน — ผลล้มรูปเดียวทุกไบต์");
  const ALL_IN = (): [NewFn, Rec][] => [["portalDesk", {}], ["portalTable", RANGE], ["portalExport", RANGE], ["portalStatements", {}], ["portalStatement", { code: STC.KA1 }], ["portalPay", {}], ["portalQuota", {}]];
  await st("G-1", "[service] ตัวบวก: OWNER ของ KA เรียกได้ทุกตัวห่อ (ok:true) · ใบ ST ของตัวเองเปิดได้ · portalPay {code} ของการจอง PAY_NOW ของตัวเองได้ QR", async () => {
    needP(...NEW_FNS); needFx(); const bad: string[] = [];
    for (const [fn, inp] of ALL_IN()) { const r = await pin(fn, "KA", inp); if (r.ok !== true) bad.push(`${fn}: ${fmt(r).slice(0, 120)}`); }
    const p = await pin("portalPay", "KA", { code: BC.pn }); if (!(p.ok === true && asRec(p.pay))) bad.push(`pay code: ${fmt(p).slice(0, 120)}`);
    eq(bad, [], "ตัวบวก");
  });
  await st("G-2", "[service] S1 ข้ามร้าน: ผู้ใช้สมาชิกสองร้าน ส่งรหัสใบ ST ของร้าน B (KAB) / รหัสการจองที่มีเฉพาะร้าน B (b2) ผ่าน shopSlug A ⇒ portalStatement/portalPay = ผลประตูล้มทุกไบต์ · ตัวบวก: slug B เปิดใบนั้นได้", async () => {
    needP("portalStatement", "portalPay"); needFx(); ok(STC.KAB1, `ไม่มีใบร้าน B (${FXW.join(" · ")})`);
    eq(await countOf(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "tenantId" = $1 AND code = $2`, [tA, BC.b2]), 0, "รหัส b2 มีในร้าน A (ฟิกซ์เจอร์)");
    eq(await countOf(`SELECT count(*)::int AS n FROM "AgentStatement" WHERE "tenantId" = $1 AND code = $2`, [tA, STC.KAB1]), 0, "รหัสใบร้าน B มีในร้าน A (ฟิกซ์เจอร์)");
    const r1 = JSON.stringify(await pin("portalStatement", "KA", { code: STC.KAB1 })), r2 = JSON.stringify(await pin("portalPay", "KA", { code: BC.b2 }));
    eq([r1 === await gateFail("portalStatement", { code: STC.KAB1 }), r2 === await gateFail("portalPay", { code: BC.b2 })], [true, true], `ข้ามร้าน ${r1.slice(0, 80)} · ${r2.slice(0, 80)}`);
    const pos = await pin("portalStatement", "KAB", { code: STC.KAB1 }, "own", SB); ok(pos.ok === true && stFlat(pos).code === STC.KAB1, `ตัวบวก slug B: ${fmt(pos)}`);
  });
  await st("G-3", "[service] ข้ามบัญชีร้านเดียวกัน: KY ขอใบ ST ของ KA / QR PAY_NOW ของการจอง KA ⇒ ผลประตูล้มทุกไบต์ · cursor ใบแจ้งยอดเป็นรหัสใบของ KA ⇒ VALIDATION (OC-6) ไม่เผยใบ", async () => {
    needP("portalStatement", "portalPay", "portalStatements"); needFx();
    const r1 = JSON.stringify(await pin("portalStatement", "KY", { code: STC.KA1 })), r2 = JSON.stringify(await pin("portalPay", "KY", { code: BC.pn }));
    eq([r1 === await gateFail("portalStatement", { code: STC.KA1 }), r2 === await gateFail("portalPay", { code: BC.pn })], [true, true], `ข้ามบัญชี ${r1.slice(0, 80)} · ${r2.slice(0, 80)}`);
    const c = await pin("portalStatements", "KY", { cursor: STC.KA1 }); codeR(c, "VALIDATION", "cursor ของบัญชีอื่น"); ok(!JSON.stringify(c).includes(STC.KA2), "ผลเผยใบของ KA");
  });
  await st("G-4", "[service] ใบ DRAFT และ VOID ที่ไม่เคยออก ⇒ NOT_FOUND รูปประตู · VOID ที่เคยออก ⇒ เปิดได้ status VOID · คงเหลือ 0 · payAccount ไม่ true · อยู่ในรายการ (DRAFT/VOID-ไม่เคยออกไม่อยู่)", async () => {
    needP("portalStatement", "portalStatements"); needFx();
    const dr = JSON.stringify(await pin("portalStatement", "KA", { code: STC.dr })), vn = JSON.stringify(await pin("portalStatement", "KA", { code: STC.vn }));
    eq([dr === await gateFail("portalStatement", { code: STC.dr }), vn === await gateFail("portalStatement", { code: STC.vn })], [true, true], `DRAFT/VOID ไม่เคยออก ${dr.slice(0, 60)} · ${vn.slice(0, 60)}`);
    const vi = stFlat(await pin("portalStatement", "KA", { code: STC.vi })); ok(vi.ok === true, `VOID เคยออก: ${fmt(vi)}`);
    eq([vi.status, num(vi.outstandingSatang), vi.payAccount === true], ["VOID", 0, false], "VOID เคยออก");
    const codes = asArr((await pin("portalStatements", "KA")).items).map((x) => x.code);
    eq([codes.includes(STC.vi), codes.includes(STC.dr), codes.includes(STC.vn), codes.includes(STC.KA1), codes.includes(STC.KA2)], [true, false, false, true, true], "รายการ");
  });
  await st("G-5", "[service] บัญชีถูกพัก (KQ SUSPENDED) ⇒ ทั้ง 7 ตัวห่อ = ผลประตูล้มทุกไบต์ · สมาชิกถูกถอนกลางทาง (KA sal2 active=false) ⇒ portalDesk/portalTable/portalExport = ผลประตูล้ม · คืนค่าแล้วตัวบวกกลับมา", async () => {
    needP(...NEW_FNS); needFx(); const bad: string[] = [];
    try {
      await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED' WHERE id = $1`, [AGY.KQ.acc]);
      for (const [fn, inp] of ALL_IN()) { const r = JSON.stringify(await pin(fn, "KQ", inp)); if (r !== await gateFail(fn, inp)) bad.push(`KQ ${fn}: ${r.slice(0, 80)}`); }
      await q(`UPDATE "AgentAccountMember" SET active = false WHERE id = $1`, [AGY.KA.u.sal2.memberId]);
      for (const [fn, inp] of ALL_IN().slice(0, 3)) { const r = JSON.stringify(await pin(fn, "KA", inp, "sal2")); if (r !== await gateFail(fn, inp)) bad.push(`sal2 ${fn}: ${r.slice(0, 80)}`); }
    } finally { await q(`UPDATE "AgentAccount" SET status = 'ACTIVE' WHERE id = $1`, [AGY.KQ.acc]); await q(`UPDATE "AgentAccountMember" SET active = true WHERE id = $1`, [AGY.KA.u.sal2.memberId]); }
    ok((await pin("portalDesk", "KQ")).ok === true && (await pin("portalDesk", "KA", {}, "sal2")).ok === true, "ตัวบวกหลังคืนค่า");
    eq(bad, [], "ปิด/ถอน");
  });
  await st("G-6", "[service] ขอบเขตตาราง/ไฟล์: รหัสในตาราง (ทุกหน้า) และในไฟล์ของ KA ⊆ การจองของ KA ร้าน A (ไม่มีของ KY · ร้าน B · การจองผ่านลิงก์) · และครบทุกการจองของ KA ในช่วง", async () => {
    needP("portalTable", "portalExport"); needFx(); const mine = await kaCodes();
    const t = (await walkT("KA", "own", RANGE)).items.filter((x) => x.code).map((x) => String(x.code));
    const ex = await pin("portalExport", "KA", RANGE); ok(ex.ok === true, `export: ${fmt(ex)}`); const csv = String(ex.csv);
    const others = [BC.y, BC.link].filter(Boolean); // รหัสร้าน B อาจซ้ำรหัสร้าน A (เลขต่อร้าน) — ข้ามร้านพิสูจน์ใน G-2
    eq([t.filter((c) => !mine.has(c)), [...mine].filter((c) => !t.includes(c)), others.filter((c) => t.includes(c) || csv.includes(c))], [[], [], []], "ขอบเขต");
  });
  await st("G-7", "[service] token ขยะ/หมดอายุ ⇒ ทั้ง 7 ตัวห่อได้ผลรูปเดียวกับ portalHome ที่ประตูล้ม (NOT_FOUND ไม่มีรายละเอียด)", async () => {
    needP(...NEW_FNS); const h = R(await call(AUo("portalHome"), GARBAGE, { shopSlug: SA })); codeR(h, "NOT_FOUND", "portalHome ประตูล้ม");
    const bad: string[] = []; for (const [fn, inp] of [["portalDesk", {}], ["portalTable", {}], ["portalExport", {}], ["portalStatements", {}], ["portalStatement", { code: "ST-X" }], ["portalPay", {}], ["portalQuota", {}]] as [NewFn, Rec][]) { const r = await gateFail(fn, inp); if (r !== JSON.stringify(h)) bad.push(`${fn}: ${r.slice(0, 80)}`); }
    eq(bad, [], "รูปประตู");
  });

  // ═══════════════ S. บทบาท (M1) ═══════════════
  section("S", "บทบาท: SALES ไม่ได้ช่องเงินระดับบัญชี · ของตัวเองเท่านั้น · ACCOUNTING ไม่มีชื่อในไฟล์ (M1 · OQ268)");
  const SALES_NULL = ["usedSatang", "usedBp", "termDays", "creditLimitSatang", "balanceSatang", "overdue", "payNowPending"];
  await st("S-1", "[service] M1 SALES: portalDesk money.{usedSatang usedBp termDays creditLimitSatang balanceSatang overdue payNowPending} + statement = null (ผลจริง · ทั้ง sal และ sal2) · method/creditLeftSatang = portalHome ของ SALES · ตัวบวก: OWNER ได้ค่าไม่ null ครบ", async () => {
    needP("portalDesk"); needFx(); const bad: string[] = [];
    for (const tag of ["sal", "sal2"]) {
      const d = await pin("portalDesk", "KA", {}, tag); ok(d.ok === true, `desk ${tag}: ${fmt(d)}`); const m = R(d.money); const h = R(R(await home("KA", tag)).money);
      for (const k0 of SALES_NULL) if (!isNullish(m[k0])) bad.push(`${tag}.money.${k0}=${fmt(m[k0])}`);
      if (!isNullish(d.statement)) bad.push(`${tag}.statement`);
      if (m.method !== h.method || m.creditLeftSatang !== h.creditLeftSatang) bad.push(`${tag} method/creditLeft ${fmt([m.method, m.creditLeftSatang])} ≠ home ${fmt([h.method, h.creditLeftSatang])}`);
    }
    const o = await pin("portalDesk", "KA"); const om = R(o.money);
    for (const k0 of SALES_NULL) if (isNullish(om[k0])) bad.push(`OWNER.money.${k0} ว่าง (ตัวบวก)`);
    if (isNullish(o.statement)) bad.push("OWNER.statement ว่าง (ตัวบวก)");
    eq(bad, [], "M1");
  });
  await st("S-2", "[service] SALES desk sales/commission/todo/upcoming = ของตัวเอง (= portalHome ของ SALES ทุกช่อง · OWNER ก็ = portalHome) และไม่เท่าของ OWNER (ตัวกัด: OWNER มียอดมากกว่า) · awaitingSatang ของ SALES = oracle ฐานเฉพาะ agentUserId ตัวเอง", async () => {
    needP("portalDesk"); needFx();
    for (const tag of ["sal", "own"]) {
      const d = await pin("portalDesk", "KA", {}, tag); const h = await home("KA", tag);
      eq([d.period, d.sales, { nettedSatang: R(d.commission).nettedSatang, linkSatang: R(d.commission).linkSatang, travelledSatang: R(d.commission).travelledSatang }, d.todo, d.upcoming], [h.period, h.sales, h.commission, h.todo, h.upcoming], `${tag} = portalHome`);
    }
    const ds = R((await pin("portalDesk", "KA", {}, "sal")).sales), dow = R((await pin("portalDesk", "KA")).sales); ok(num(ds.bookings) < num(dow.bookings), `SALES ไม่แคบกว่า OWNER ${fmt([ds, dow])}`);
    eq(num(R((await pin("portalDesk", "KA", {}, "sal")).commission).awaitingSatang), await awaitingOracle(AGY.KA.u.sal.userId), "awaiting SALES");
  });
  await st("S-3", "[service] ตาราง SALES (sal): แถวที่มีรหัส = การจองที่ sal ขายเท่านั้น (ครบ) · seller ทุกแถวที่มีรหัส = ชื่อ sal · earn ของแถวผู้อื่นไม่ปรากฏ · ตัวบวก: OWNER เห็นการจองของ sal2", async () => {
    needP("portalTable"); needFx(); const want = await kaCodes(`"agentUserId" = $5`, [AGY.KA.u.sal.userId]);
    const xs = (await walkT("KA", "sal", RANGE)).items; const codes = xs.filter((x) => x.code).map((x) => String(x.code));
    eq([codes.filter((c) => !want.has(c)), [...want].filter((c) => !codes.includes(c)), [...new Set(xs.filter((x) => x.code).map((x) => x.seller))]], [[], [], [AGY.KA.u.sal.name]], "SALES ตาราง");
    ok((await walkT("KA", "own", RANGE)).items.some((x) => x.code === BC.s2), "ตัวบวก OWNER เห็น s2");
  });
  await st("S-4", "[service] ไฟล์ SALES (sal): รหัสการจองในไฟล์ = การจองที่ sal ขายเท่านั้น · ไม่มีรหัส/ชื่อผู้ขายของ sal2/own · จำนวนแถว = แถวมีรหัสในตาราง SALES", async () => {
    needP("portalExport"); needFx(); const ex = await pin("portalExport", "KA", RANGE, "sal"); ok(ex.ok === true, `export sal: ${fmt(ex)}`);
    const want = await kaCodes(`"agentUserId" = $5`, [AGY.KA.u.sal.userId]); const csv = String(ex.csv); const p = parseCsv(csv);
    const allKa = [...(await kaCodes())]; const inFile = allKa.filter((c) => p.rows.some((r) => r.includes(c)));
    eq([inFile.sort(), num(ex.rows), csv.includes(AGY.KA.u.sal2.name), csv.includes(AGY.KA.u.own.name)], [[...want].sort(), want.size, false, false], "SALES ไฟล์");
  });
  await st("S-5", "[service] SALES: portalStatements · portalStatement (รหัสจริง และรหัสขยะ) · portalPay {} = FORBIDDEN ผลเดียวกันทุกไบต์ (ก่อนแตะ id) · ถังอ่านสมาชิกไม่เพิ่ม (ก่อนถัง)", async () => {
    needP("portalStatements", "portalStatement", "portalPay"); needFx(); const bk0 = `agency:portal:read:${tA}:${AGY.KA.acc}:${AGY.KA.u.sal.memberId}`;
    await pin("portalDesk", "KA", {}, "sal"); const c0 = num((await q<Rec>(`SELECT count FROM "ChatRateBucket" WHERE key = $1`, [bk0]))[0]?.count ?? 0); ok(c0 >= 1, "ถังสมาชิก SALES ไม่ถูกนับ (ตัวบวก)");
    const rs = await keep(async () => [await pin("portalStatements", "KA", {}, "sal"), await pin("portalStatement", "KA", { code: STC.KA1 }, "sal"), await pin("portalStatement", "KA", { code: "ST-NOPE-0000" }, "sal"), await pin("portalPay", "KA", {}, "sal")]);
    for (const r of rs) codeR(r, "FORBIDDEN", "SALES");
    eq([JSON.stringify(rs[1]) === JSON.stringify(rs[2]), num((await q<Rec>(`SELECT count FROM "ChatRateBucket" WHERE key = $1`, [bk0]))[0]?.count ?? 0)], [true, c0], "ก่อนแตะ id/ถัง");
  });
  await st("S-6", "[service] SALES portalPay {code}: การจอง PAY_NOW ที่ตัวเองขาย (pns) ⇒ QR ยอด = netToShopSatang · ของ sal2 (pns2) ⇒ ผลประตูล้มทุกไบต์", async () => {
    needP("portalPay"); needFx(); const p = await pin("portalPay", "KA", { code: BC.pns }, "sal"); ok(p.ok === true && asRec(p.pay), `pns: ${fmt(p)}`);
    eq(num(R(p.pay).amountSatang), num((await bk(B.pns)).netToShopSatang), "ยอด");
    eq(JSON.stringify(await pin("portalPay", "KA", { code: BC.pns2 }, "sal")), await gateFail("portalPay", { code: BC.pns2 }), "ของผู้อื่น");
  });
  await st("S-7", "[service] ACCOUNTING desk: alerts/todo/upcoming = null · money/statement มีค่า = OWNER ทุกช่องเงิน (usedSatang usedBp termDays payNowPending balanceSatang creditLimitSatang) · statement เท่ากัน", async () => {
    needP("portalDesk"); needFx(); const a = await pin("portalDesk", "KA", {}, "acct"), o = await pin("portalDesk", "KA"); ok(a.ok === true, `acct: ${fmt(a)}`);
    eq([isNullish(a.alerts), isNullish(a.todo), isNullish(a.upcoming)], [true, true, true], "ACCOUNTING null");
    const pick = (d: Rec) => { const m = R(d.money); return [m.usedSatang, m.usedBp, m.termDays, m.payNowPending, m.balanceSatang, m.creditLimitSatang, d.statement]; };
    ok(!isNullish(R(a.money).usedSatang), "ACCOUNTING ไม่มีเงิน"); eq(pick(a), pick(o), "ACCOUNTING = OWNER");
  });
  await st("S-8", "[service] OQ268 ACCOUNTING ไฟล์ไม่มีคอลัมน์ชื่อผู้เดินทาง: หัวน้อยกว่า OWNER 1 คอลัมน์ (= หัว OWNER ลบคอลัมน์ชื่อ) · ชื่อ Somchai Leadname / Sal Lead ไม่อยู่ในไฟล์ · ตัวบวก: ไฟล์ OWNER มีชื่อ", async () => {
    needP("portalExport"); needFx(); const a = await pin("portalExport", "KA", RANGE, "acct"), o = await pin("portalExport", "KA", RANGE); ok(a.ok === true && o.ok === true, `export: ${fmt([a, o])}`);
    const pa = parseCsv(String(a.csv)), po = parseCsv(String(o.csv)); const mainRow = po.rows.find((r) => r.includes(BC.main)) ?? []; const nameIdx = mainRow.indexOf(LEAD); ok(nameIdx >= 0, "ไฟล์ OWNER ไม่มีชื่อคนแรก (ตัวบวก)");
    eq([pa.headers, String(a.csv).includes(LEAD), String(a.csv).includes("Sal Lead"), num(a.rows)], [po.headers.filter((_, i) => i !== nameIdx), false, false, num(o.rows)], "ACCOUNTING ไฟล์");
  });
  await st("S-9", "[service] ADMIN = OWNER: desk money/statement/commission เท่ากันทุกช่อง · ตาราง/ไฟล์ทั้งบัญชีเท่ากัน (จำนวนแถว)", async () => {
    needP("portalDesk", "portalTable", "portalExport"); needFx(); const a = await pin("portalDesk", "KA", {}, "adm"), o = await pin("portalDesk", "KA");
    eq([a.money, a.statement, a.commission, a.sales], [o.money, o.statement, o.commission, o.sales], "desk");
    eq([(await walkT("KA", "adm", RANGE)).items.length, num((await pin("portalExport", "KA", RANGE, "adm")).rows)], [(await walkT("KA", "own", RANGE)).items.length, num((await pin("portalExport", "KA", RANGE)).rows)], "ตาราง/ไฟล์");
  });
  await st("S-10", "[service] ACCOUNTING ตาราง = ทั้งบัญชี (รหัสชุดเดียวกับ OWNER) · เงินต่อแถวเท่า OWNER · ACCOUNTING เปิด statements/statement/pay {} ได้", async () => {
    needP("portalTable", "portalStatements", "portalStatement", "portalPay"); needFx();
    const a = (await walkT("KA", "acct", RANGE)).items, o = (await walkT("KA", "own", RANGE)).items; const m = (xs: Rec[]) => xs.filter((x) => x.code).map((x) => [x.code, pickMoney(x.money)]).sort();
    eq(m(a), m(o), "ตาราง ACCOUNTING");
    for (const [fn, inp] of [["portalStatements", {}], ["portalStatement", { code: STC.KA1 }], ["portalPay", {}]] as [NewFn, Rec][]) ok((await pin(fn, "KA", inp, "acct")).ok === true, `ACCOUNTING ${fn}`);
  });

  // ═══════════════ M. เงิน ═══════════════
  section("M", "เงินทุกตัวเลข = บริการ/ฐานของร้าน (M2 M3 MINOR 5 7 8 13)");
  async function awaitingOracle(user: string | null): Promise<number> {
    return countOf(`SELECT COALESCE(sum(c."commissionSatang" - c."clawbackSatang"), 0)::bigint AS n FROM "AgentCommission" c JOIN "TripBooking" b ON b.id = c."bookingId" AND b."tenantId" = c."tenantId"
      WHERE c."bookingKind" = 'TRIP' AND c."agentAccountId" = $1 AND c."settleMode" = 'NETTED' AND c.status <> 'VOID' AND b."tenantId" = $2 AND b.status IN ('CONFIRMED', 'PART_PAID', 'PAID')
        AND b."createdAt" >= $3 AND b."createdAt" < $4 AND ($5::text IS NULL OR b."agentUserId" = $5)`, [AGY.KA.acc, tA, BKK(`${TODAY.slice(0, 7)}-01`, "00:00"), BKK(addDays(`${TODAY.slice(0, 7)}-28`, 4).slice(0, 7) + "-01", "00:00"), user]);
  }
  await st("M-1", "[service] แถว main (2 ผู้ใหญ่ · gross-up): money = {collect 820,000 · remit 718,150 · earn = snapshot agentEarnsSatang · remitIncludesWht true} · remit = TripBooking.netToShopSatang", async () => {
    needP("portalTable"); needFx(); const row = (await walkT("KA", "own", RANGE)).items.find((x) => x.code === BC.main) ?? {};
    const snap = R(R((await bk(B.main)).policySnapshot).commission);
    eq(pickMoney(row.money), { collectSatang: 820_000, remitSatang: 718_150, earnSatang: num(snap.agentEarnsSatang), remitIncludesWht: true }, "main"); eq(num((await bk(B.main)).netToShopSatang), 718_150, "คอลัมน์");
  });
  await st("M-2", "[service] ทุกแถวของ KA (OWNER · ทุกหน้า): money = oracle ฐานตาม §2.3 (snapshot ชุดเดียว · NET/CANCELLED/EXPIRED/SHOP/แถวถือที่) · แถวที่มีเงิน remitSatang = TripBooking.netToShopSatang", async () => {
    needP("portalTable"); needFx(); const bad: string[] = [];
    for (const x of (await walkT("KA", "own", RANGE)).items) {
      const want = x.code ? await moneyOracle(String(x.code)) : null; const got = pickMoney(x.money);
      if (!isDeepStrictEqual(got, want)) bad.push(`${String(x.code ?? "hold")}: ${fmt(got)} ≠ ${fmt(want)}`);
      if (got && x.code) { const nts = num((await q<Rec>(`SELECT "netToShopSatang" FROM "TripBooking" WHERE "tenantId" = $1 AND code = $2`, [tA, x.code]))[0]?.netToShopSatang); if (num(got.remitSatang) !== nts) bad.push(`${String(x.code)} remit ≠ netToShop ${nts}`); }
    }
    eq(bad.slice(0, 6), [], "เงินต่อแถว");
  });
  await st("M-3", "[service] M3 ไม่ gross-up (ng): remit 715,000 · remitIncludesWht false · collect 820,000 · ตัวบวก main true (ป้ายถูกตามกรณี)", async () => {
    needP("portalTable"); needFx(); const xs = (await walkT("KA", "own", RANGE)).items; const ng = pickMoney(xs.find((x) => x.code === BC.ng)?.money), mn = pickMoney(xs.find((x) => x.code === BC.main)?.money);
    eq([ng?.collectSatang, ng?.remitSatang, ng?.remitIncludesWht, mn?.remitIncludesWht], [820_000, 715_000, false, true], "grossUp");
  });
  await st("M-4", "[service] §2.3/MINOR 8: NET ⇒ {collect null · remit · earn null · remitIncludesWht} · collectMode SHOP ⇒ null · CANCELLED (can · hc) / EXPIRED ⇒ null · แถวถือที่ ⇒ null", async () => {
    needP("portalTable"); needFx(); ok(!FXW.some((w) => w.startsWith("collectMode")), FXW.join(" · ")); const xs = (await walkT("KA", "own", RANGE)).items; const m = (c: string) => pickMoney(xs.find((x) => x.code === c)?.money);
    const nt = m(BC.net); eq([nt?.collectSatang, nt?.earnSatang, nt?.remitSatang, m(BC.shop), m(BC.can), m(BC.hc), m(BC.exp), xs.filter((x) => !x.code).map((x) => x.money ?? null).every((v) => v === null)], [null, null, num((await bk(B.net)).netToShopSatang), null, null, null, null, true], "แถวไม่มีเงิน");
  });
  await st("M-5", "[service] MINOR 7 การจองถูกแก้ (chg · snapshot ชุดใหม่ 410,000/359,075/52,500 · totals.payableSatang ยังเป็น 820,000) ⇒ สามช่องมาจาก snapshot ชุดเดียวกัน (collect 410,000 ไม่ใช่ 820,000)", async () => {
    needP("portalTable"); needFx(); eq(pickMoney((await walkT("KA", "own", RANGE)).items.find((x) => x.code === BC.chg)?.money), { collectSatang: 410_000, remitSatang: 359_075, earnSatang: 52_500, remitIncludesWht: true }, "chg");
  });
  await st("M-6", "[service] M2 desk.commission: nettedSatang/travelledSatang/linkSatang = portalHome · awaitingSatang = Σ netted ของ CONFIRMED/PART_PAID/PAID (oracle ฐาน) — ไม่นับ can (ยกเลิกมีคอมฯ) · hold · pend · ตัวกัด: oracle ≠ netted − travelled", async () => {
    needP("portalDesk"); needFx(); const d = await pin("portalDesk", "KA"); const h = await home("KA"); const c = R(d.commission); const hc = R(h.commission);
    const aw = await awaitingOracle(null);
    eq([c.nettedSatang, c.travelledSatang, c.linkSatang, num(c.awaitingSatang)], [hc.nettedSatang, hc.travelledSatang, hc.linkSatang, aw], "commission");
    ok(aw !== num(hc.nettedSatang) - num(hc.travelledSatang), `ฟิกซ์เจอร์ไม่กัด M2 (${aw})`);
  });
  await st("M-7", "[service] desk.money (OWNER): method/creditLimitSatang/creditLeftSatang/balanceSatang/overdue = portalHome · usedSatang = balanceSatang · usedBp = ⌊balance×10,000/วงเงิน⌋ · termDays = 7 = (วันครบกำหนดใบ − periodTo) ของใบ KA (MINOR 13) · payNowPending = oracle ฐาน (HOLD ∧ PAY_NOW · Σ netToShopSatang)", async () => {
    needP("portalDesk"); needFx(); const m = R((await pin("portalDesk", "KA")).money); const h = R(R(await home("KA")).money);
    eq([m.method, m.creditLimitSatang, m.creditLeftSatang, m.balanceSatang, m.overdue], [h.method, h.creditLimitSatang, h.creditLeftSatang, h.balanceSatang, h.overdue], "= portalHome");
    const bal = num(h.balanceSatang), lim = num(h.creditLimitSatang); const s2 = (await stRowsShop("KA")).find((r) => r.code === STC.KA2) ?? {};
    const pn = (await q<Rec>(`SELECT count(*)::int AS n, COALESCE(sum("netToShopSatang"), 0)::bigint AS s FROM "TripBooking" WHERE "tenantId" = $1 AND "agentAccountId" = $2 AND status = 'HOLD' AND "payMethod" = 'PAY_NOW'`, [tA, AGY.KA.acc]))[0] ?? {};
    eq([num(m.usedSatang), num(m.usedBp), num(m.termDays), daysBetween(String(s2.periodTo), dueDateOf(s2.dueAt)), { count: num(R(m.payNowPending).count), remitSatang: num(R(m.payNowPending).remitSatang) }],
      [bal, Math.min(10_000, Math.max(0, Math.floor((bal * 10_000) / lim))), 7, 7, { count: num(pn.n), remitSatang: num(pn.s) }], "ช่องใหม่");
    ok(num(pn.n) === 3, `ฟิกซ์เจอร์ PAY_NOW ของ KA ต้อง 3 (${fmt(pn)})`);
  });
  await st("M-8", "[service] MINOR 5 usedBp: ยอดค้างเกินวงเงิน 3 เท่า ⇒ 10,000 · ยอดติดลบ (จ่ายเกิน) ⇒ 0 · บัญชี PAY_NOW (KP) ⇒ null (คืนยอดเดิมหลังทดสอบ)", async () => {
    needP("portalDesk"); needFx(); const b0 = String((await q<Rec>(`SELECT "balanceSatang"::text AS b FROM "AgentBalance" WHERE "agentAccountId" = $1`, [AGY.KQ.acc]))[0]?.b ?? "0"); const got: unknown[] = [];
    try {
      await q(`UPDATE "AgentBalance" SET "balanceSatang" = 6000000000 WHERE "agentAccountId" = $1`, [AGY.KQ.acc]); got.push(R((await pin("portalDesk", "KQ")).money).usedBp);
      await q(`UPDATE "AgentBalance" SET "balanceSatang" = -5000 WHERE "agentAccountId" = $1`, [AGY.KQ.acc]); got.push(R((await pin("portalDesk", "KQ")).money).usedBp);
    } finally { await q(`UPDATE "AgentBalance" SET "balanceSatang" = $2::bigint WHERE "agentAccountId" = $1`, [AGY.KQ.acc, b0]); }
    got.push(R((await pin("portalDesk", "KP")).money).usedBp ?? null); eq(got, [10_000, 0, null], "usedBp");
  });
  await st("M-9", "[service] M8 การ์ดใบแจ้งยอด (OWNER): code = ใบเปิดครบกำหนดเร็วสุด (KA1) · openCount 2 · outstandingTotalSatang = myOpenStatementDue = 2,154,450 · dueDate = myOpenStatementDue.dueDate · dueInDays = dueDate − วันนี้ไทย · overdue/complete · lines 4 ช่อง = agentStatementDetail ของใบนั้น", async () => {
    needP("portalDesk"); needFx(); const s = R((await pin("portalDesk", "KA")).statement); const due = await openDue("KA"); const det = R(R(await stDetailShop("KA", "KA1")).statement); const L = R(det.lines);
    eq([s.code, num(s.openCount), num(s.outstandingTotalSatang), s.dueDate, num(s.dueInDays), s.overdue, s.complete], [STC.KA1, 2, num(due.outstandingSatang), due.dueDate, daysBetween(TODAY, String(due.dueDate)), det.overdue, due.complete], "การ์ด");
    eq(s.lines, { salesSatang: L.salesSatang, cancelledSatang: L.cancelledSatang, paidDuringPeriodSatang: L.paidDuringPeriodSatang, totalSatang: L.totalSatang }, "lines");
  });
  await st("M-10", "[service] portalStatements (OWNER) = listAgentStatements ฝั่งร้านของใบเดียวกันทุกช่อง (status · total · charge · outstanding · periodFrom/To · dueDate · overdue · dueInDays) · ไม่มี DRAFT/VOID-ไม่เคยออก", async () => {
    needP("portalStatements"); needFx(); const p = asArr((await pin("portalStatements", "KA")).items); const shop = await stRowsShop("KA"); const bad: string[] = [];
    for (const x of p) {
      const s = shop.find((r) => r.code === x.code); if (!s) { bad.push(`${String(x.code)} ไม่มีฝั่งร้าน`); continue; }
      const dd = dueDateOf(s.dueAt); const want = { status: s.status, totalSatang: num(s.totalSatang), chargeSatang: num(s.chargeSatang), outstandingSatang: num(s.outstandingSatang), periodFrom: s.periodFrom, periodTo: s.periodTo, dueDate: dd, overdue: num(s.outstandingSatang) > 0 && new Date(s.dueAt as Date).getTime() < Date.now(), dueInDays: daysBetween(TODAY, dd) };
      const got = { status: x.status, totalSatang: num(x.totalSatang), chargeSatang: num(x.chargeSatang), outstandingSatang: num(x.outstandingSatang), periodFrom: x.periodFrom, periodTo: x.periodTo, dueDate: x.dueDate, overdue: x.overdue, dueInDays: num(x.dueInDays) };
      if (!isDeepStrictEqual(got, want)) bad.push(`${String(x.code)}: ${fmt(got)} ≠ ${fmt(want)}`);
    }
    eq([bad, p.map((x) => x.code).sort()], [[], [STC.KA1, STC.KA2, STC.vi].sort()], "รายการใบ");
  });
  await st("M-11", "[service] portalStatement (KA2) = agentStatementDetail: lines 11 ช่อง · receivedSatang · receipts ยอด · entries (kind/amountSatang ลำดับเดียวกัน · bookingCode null เมื่อการจองไม่อยู่ในขอบเขต) · whtNote CHECK_WITH_ACCOUNTANT · payAccount true", async () => {
    needP("portalStatement"); needFx(); const p = stFlat(await pin("portalStatement", "KA", { code: STC.KA2 })); ok(p.ok === true, `detail: ${fmt(p)}`); const d = await stDetailShop("KA", "KA2"); const ds = R(d.statement);
    eq([p.lines, num(p.receivedSatang), asArr(p.receipts).map((x) => num(x.amountSatang)), asArr(p.entries).map((e) => [e.kind, num(e.amountSatang), e.bookingCode ?? null]), p.whtNote, p.payAccount],
      [ds.lines, num(ds.receivedSatang), asArr(d.receipts).map((x) => num(x.amountSatang)), asArr(d.entries).map((e) => [e.kind, num(e.amountSatang), null]), "CHECK_WITH_ACCOUNTANT", true], "รายละเอียด");
  });
  await st("M-12", "[service] ไม่ถดถอย (เขียวตอนนี้ · ต้องเขียวหลังสร้าง): portalHome คีย์เดิมตรงตัว (commission 3 คีย์ไม่มี awaitingSatang · money OWNER 8 คีย์ / SALES 2 คีย์) · portalBookings ไม่มีคีย์เงิน/seller/depCancelled · portalAlerts คีย์ ⊆ ชุด A2.2", async () => {
    needFx(); const o = await home("KA"), s = await home("KA", "sal");
    eq([Object.keys(o).sort(), Object.keys(R(o.commission)).sort(), Object.keys(R(o.money)).sort(), Object.keys(R(s.money)).sort()],
      [["commission", "money", "ok", "period", "sales", "todo", "upcoming"], ["linkSatang", "nettedSatang", "travelledSatang"], ["balanceSatang", "creditLeftSatang", "creditLimitSatang", "dueDate", "method", "overdue", "statementComplete", "statementOutstandingSatang"], ["creditLeftSatang", "method"]], "portalHome");
    const l = await call(AUo("portalBookings"), tok("KA"), { shopSlug: SA, ...RANGE }); const extra = [...new Set(asArr(l.items).flatMap((x) => Object.keys(x)))].filter((k0) => !ROW_KEYS_A22.includes(k0));
    const al = await call(AUo("portalAlerts"), tok("KA"), { shopSlug: SA }); const extraA = [...new Set(asArr(al.items).flatMap((x) => Object.keys(x)))].filter((k0) => !ALERT_KEYS_A22.includes(k0));
    eq([l.ok, extra, al.ok, extraA, asArr(al.items).length > 0], [true, [], true, [], true], "portalBookings/portalAlerts");
  });
  await st("M-13", "[service] OC-8 ร้านนอกเขตไทย (KF · " + FAR_TZ + "): dueInDays ของการ์ด/รายการ = dueDate − วันนี้ตามเขตเวลาร้าน (= 3) · ตัวกัด: คิดด้วยวันไทยได้ค่าอื่น", async () => {
    needP("portalDesk", "portalStatements"); needFx(); ok(STC.KF2, `ไม่มีใบ KF (${FXW.join(" · ")})`); ok(ymdIn(FAR_TZ) !== ymdIn(BKK_TZ), "วันนี้ของร้านไกลตรงกับไทย (ตัวกัดใช้ไม่ได้)");
    const d = await call(PF("portalDesk"), tok("KF"), { shopSlug: SF }); const l = await call(PF("portalStatements"), tok("KF"), { shopSlug: SF }); const due = await openDue("KF");
    const want = daysBetween(ymdIn(FAR_TZ), String(due.dueDate)); ok(want !== daysBetween(ymdIn(BKK_TZ), String(due.dueDate)), "ตัวกัด");
    eq([R(d.statement).dueDate, num(R(d.statement).dueInDays), num(asArr(l.items).find((x) => x.code === STC.KF2)?.dueInDays), want, d.tz], [due.dueDate, want, want, 3, FAR_TZ], "dueInDays");
  });

  // ═══════════════ T. ตาราง ═══════════════
  section("T", "ตาราง: counts · depCancelled · range/tz · แบ่งหน้า · seller (M8)");
  const CHIPS = ["ALL", "HOLD", "ACTIVE", "NAMES_MISSING", "CANCELLED"];
  await st("T-1", "[service] M8 counts = จำนวนแถวจริงที่เดินครบทุกหน้าของชิปนั้น (OWNER และ SALES) · counts ไม่ขึ้นกับชิปที่เลือก", async () => {
    needP("portalTable"); needFx();
    for (const tag of ["own", "sal"]) {
      const first = await pin("portalTable", "KA", RANGE, tag); const want: Rec = {}; for (const c of CHIPS) want[c] = (await walkT("KA", tag, { ...RANGE, status: c })).items.length;
      const cs = R(first.counts); eq(Object.fromEntries(CHIPS.map((c) => [c, num(cs[c])])), want, `counts ${tag}`);
      eq(R((await pin("portalTable", "KA", { ...RANGE, status: "CANCELLED" }, tag)).counts), cs, `counts คงที่ ${tag}`);
    }
  });
  await st("T-2", "[service] depCancelled: dc (ขายแล้ว · แถวผลบนรอบปัจจุบัน) true · hc (HOLD ยกเลิกพร้อมรอบ CANCELLED) true · main/ng false", async () => {
    needP("portalTable"); needFx(); const xs = (await walkT("KA", "own", RANGE)).items; const f = (c: string) => xs.find((x) => x.code === c)?.depCancelled;
    eq([f(BC.dc), f(BC.hc), f(BC.main), f(BC.ng)], [true, true, false, false], "depCancelled");
  });
  await st("T-3", "[service] range = ช่วงที่ใช้จริง (ส่ง from/to ⇒ เท่าที่ส่ง · ไม่ส่ง ⇒ วันนี้ไทย −7 .. +60) · tz Asia/Bangkok · ช่วง 93 วัน / from > to / cursor ผิดรูป ⇒ VALIDATION", async () => {
    needP("portalTable"); needFx(); const a = await pin("portalTable", "KA", RANGE), b = await pin("portalTable", "KA", {});
    eq([a.range, b.range, a.tz], [RANGE, { from: addDays(TODAY, -7), to: addDays(TODAY, 60) }, BKK_TZ], "range");
    for (const inp of [{ from: "2027-01-01", to: "2027-04-04" }, { from: "2027-03-10", to: "2027-03-01" }, { ...RANGE, cursor: "!!bad!!" }]) codeR(await pin("portalTable", "KA", inp), "VALIDATION", fmt(inp));
  });
  await st("T-4", "[service] แบ่งหน้า: หน้าละ ≤ 20 · เดินสองรอบได้ลำดับเดียวกัน · ไม่มีแถวซ้ำ · รวม = counts.ALL · หน้าแรกเต็ม 20 (มี ≥ 2 หน้า)", async () => {
    needP("portalTable"); needFx(); const w1 = await walkT("KA", "own", RANGE), w2 = await walkT("KA", "own", RANGE); const k = (x: Rec) => String(x.code ?? `${x.travelDate}|${x.holdExpiresAt}|${x.pax}`);
    eq([asArr(w1.first.items).length, w1.pages >= 2, w1.items.map(k), new Set(w1.items.map((x) => x.code).filter(Boolean)).size, w1.items.length], [20, true, w2.items.map(k), w1.items.filter((x) => x.code).length, num(R(w1.first.counts).ALL)], "หน้า");
  });
  await st("T-5", "[service] seller = ชื่อผู้ใช้เอเจนซี่ที่ขาย (main = KA own · s1 = sal · adm = adm) · แถวถือที่ seller null", async () => {
    needP("portalTable"); needFx(); const xs = (await walkT("KA", "own", RANGE)).items; const f = (c: string) => xs.find((x) => x.code === c)?.seller;
    eq([f(BC.main), f(BC.s1), f(BC.adm), xs.filter((x) => !x.code).every((x) => isNullish(x.seller)), xs.some((x) => !x.code)], [AGY.KA.u.own.name, AGY.KA.u.sal.name, AGY.KA.u.adm.name, true, true], "seller");
  });

  // ═══════════════ Q. โควตา ═══════════════
  section("Q", "โควตา: แถว · คืนแล้ว/เลยเวลา · รอบยกเลิก · หน่วย/บัญชีอื่น (MINOR 9)");
  const quotaWant = async (days: number) => {
    const rows = await q<Rec>(`SELECT a.*, d."startsAt", d.status AS dst, to_char(a."slotDate", 'YYYY-MM-DD') AS sd FROM "AgentAllotment" a JOIN "TripDeparture" d ON d.id = a."slotId" WHERE a."agentAccountId" = $1 AND a."unitId" = $2 AND d.status <> 'CANCELLED' AND a."slotDate" BETWEEN $3 AND $4 ORDER BY a."slotDate", d."startsAt"`, [AGY.KA.acc, uA, TODAY, addDays(TODAY, days)]);
    const now = Date.now();
    return rows.map((a) => ({ localDate: a.sd, startTime: hmIn(BKK_TZ, a.startsAt as Date), qty: num(a.qty), taken: num(a.used) + num(a.held), left: a.releasedAt === null && a.releaseAt !== null && new Date(a.releaseAt as Date).getTime() > now ? num(a.qty) - num(a.used) - num(a.held) - num(a.returnedToPublic) : 0, released: a.releasedAt !== null, releaseAt: new Date(a.releaseAt as Date).toISOString() }));
  };
  const quotaGot = (xs: Rec[]) => xs.map((x) => ({ localDate: x.localDate, startTime: x.startTime, qty: num(x.qty), taken: num(x.taken), left: num(x.left), released: x.released, releaseAt: x.releaseAt ? new Date(String(x.releaseAt)).toISOString() : null }));
  await st("Q-1", "[service] portalQuota (ค่าเริ่ม 7 วัน): แถว = oracle ฐาน (Q1 ใช้ 6/10 เหลือ 4 · Q2 เหลือ 5 · Q4 คืนแล้ว เหลือ 0 · Q5 เลย releaseAt เหลือ 0) เรียงวัน→เวลา · title ของทริป", async () => {
    needP("portalQuota"); needFx(); const r = await pin("portalQuota", "KA"); ok(r.ok === true, fmt(r)); const xs = asArr(r.items);
    eq(quotaGot(xs), await quotaWant(7), "แถว"); eq([xs.map((x) => num(x.left)), xs.map((x) => num(x.taken)), R(xs[0]?.title).th], [[4, 5, 0, 0], [6, 0, 1, 1], "ทริปทดสอบ A"], "ตัวเลขคิดมือ");
  });
  await st("Q-2", "[service] ไม่มี: รอบ CANCELLED (Q3) · หน่วยนอก unitIds ของบัญชี (QU) · โควตาของ KY บนรอบเดียวกัน (qty 9) · days 14 ⇒ เพิ่มแถว +10 วัน · days 0 / 15 / 1.5 ⇒ VALIDATION", async () => {
    needP("portalQuota"); needFx(); const xs = asArr((await pin("portalQuota", "KA")).items); const dates = xs.map((x) => x.localDate);
    eq([dates.includes(addDays(TODAY, 3)), xs.some((x) => num(x.qty) === 3 || num(x.qty) === 9)], [false, false], "ไม่ควรมี");
    eq(asArr((await pin("portalQuota", "KA", { days: 14 })).items).map((x) => x.localDate).includes(addDays(TODAY, 10)), true, "days 14");
    for (const d of [0, 15, 1.5]) codeR(await pin("portalQuota", "KA", { days: d }), "VALIDATION", `days ${d}`);
  });
  await st("Q-3", "[service] desk.quota = แถวแรก ≤ 10 ของ portalQuota ค่าเริ่ม (OWNER) · SALES เห็นโควตาของบัญชีเดียวกัน (portalQuota ok · แถวเท่า OWNER)", async () => {
    needP("portalDesk", "portalQuota"); needFx(); const qx = asArr((await pin("portalQuota", "KA")).items);
    eq([quotaGot(quotaOf(await pin("portalDesk", "KA"))), quotaGot(asArr((await pin("portalQuota", "KA", {}, "sal")).items))], [quotaGot(qx.slice(0, 10)), quotaGot(qx)], "quota");
  });

  // ═══════════════ D11 ═══════════════
  section("D11", "ฟีดของ portalDesk: decision + holdId (เฉพาะตัวห่อใหม่)");
  await st("D11-1", "[service] desk.alerts (OWNER): REQUEST_DECIDED มี decision ตรงสถานะคำขอ + holdId ของคำขอ {APPROVED:hA, REJECTED:hR} · HOLD_EXPIRING มี holdId = hA ∈ portalHome.todo · ตัด decision/holdId ออกแล้วเท่ากับ portalAlerts ทุกไบต์", async () => {
    needP("portalDesk"); needFx(); const al = alertsOf(await pin("portalDesk", "KA"));
    const rd = al.filter((x) => x.kind === "REQUEST_DECIDED").map((x) => [x.decision, x.holdId]).sort(); const he = al.filter((x) => x.kind === "HOLD_EXPIRING").map((x) => x.holdId);
    const todo = asArr(R(await home("KA")).todo).map((x) => x.holdId);
    eq([rd, he, he.every((h) => todo.includes(h))], [[["APPROVED", H.hA], ["REJECTED", H.hR]].sort(), [H.hA], true], "D11");
    const strip = al.map((x) => Object.fromEntries(Object.entries(x).filter(([k0]) => k0 !== "decision" && k0 !== "holdId")));
    eq(strip, asArr(R(await call(AUo("portalAlerts"), tok("KA"), { shopSlug: SA })).items), "แกนเดียวกับ portalAlerts");
  });

  // ═══════════════ X. ส่งออก ═══════════════
  section("X", "ส่งออก CSV: parseCsv · ข้อมูลพิษ · เงิน · ตัดที่ 2,000 · คิวรี · ถัง · audit · route (M5 M6 MINOR 2 14)");
  const csvOk = (csv: string) => { const bad: string[] = []; if (csv.charCodeAt(0) !== 0xfeff) bad.push("ไม่มี BOM"); if (/[\r\n]/.test(csv.replace(/\r\n/g, ""))) bad.push("มีขึ้นบรรทัดที่ไม่ใช่ CRLF"); const p = parseCsv(csv);
    for (const r of [p.headers, ...p.rows]) for (const c of r) { if (BAD_CHARS.test(c)) bad.push(`อักขระควบคุมในเซลล์ ${fmt(c)}`); if (/^[=+\-@]/.test(c)) bad.push(`เซลล์ขึ้นต้นสูตร ${fmt(c)}`); } return bad.slice(0, 5); };
  await st("X-1", "[service] OWNER: BOM + CRLF · parseCsv หัว 14 คอลัมน์ไม่ซ้ำไม่ว่าง · แถว = แถวมีรหัสของตาราง (ไม่มีแถวถือที่) · rows ตรง · truncated false · ไม่มีบรรทัดแจ้งตัด · filename bookings-<from>-<to>.csv", async () => {
    needP("portalExport", "portalTable"); needFx(); const ex = await pin("portalExport", "KA", RANGE); ok(ex.ok === true, fmt(ex)); const p = parseCsv(String(ex.csv));
    const t = (await walkT("KA", "own", RANGE)).items.filter((x) => x.code).map((x) => String(x.code)).sort();
    const codes = p.rows.map((r) => r.find((c) => t.includes(c)) ?? "").sort();
    eq([csvOk(String(ex.csv)), p.headers.length, new Set(p.headers).size, p.headers.every((h) => h.trim() !== ""), codes, num(ex.rows), ex.truncated, ex.filename], [[], 14, 14, true, t, t.length, false, `bookings-${RANGE.from}-${RANGE.to}.csv`], "ไฟล์");
  });
  await st("X-2", "[service] M5 ข้อมูลพิษใน agentRef: =HYPERLINK(…) +1 -2 @x \\t=x ⇒ ขึ้นต้น ' · CR/LF/U+202E ⇒ ช่องว่าง (\"q\",z ครอบถูก อ่านกลับได้ตรง) · ชื่อคนแรกมี U+2028/U+2066 ⇒ \"N ame\" · ไม่มีเซลล์ใดมีอักขระควบคุม/ขึ้นต้นสูตร", async () => {
    needP("portalExport"); needFx(); const ex = await pin("portalExport", "KA", RANGE); const p = parseCsv(String(ex.csv)); const bad: string[] = [];
    for (const k0 of Object.keys(POISON)) { const row = p.rows.find((r) => r.includes(BC[k0])); if (!row) { bad.push(`${k0} ไม่มีแถว`); continue; } if (!row.includes(POISON_OUT[k0])) bad.push(`${k0}: ${fmt(row)}`); }
    const r6 = p.rows.find((r) => r.includes(BC.p6)) ?? []; if (!r6.includes(P6_NAME_OUT)) bad.push(`ชื่อ p6: ${fmt(r6)}`);
    eq([bad, csvOk(String(ex.csv))], [[], []], "พิษ");
  });
  const colIdx = (p: { rows: string[][] }, code: string, val: string) => (p.rows.find((r) => r.includes(code)) ?? []).indexOf(val);
  await st("X-3", "[service] เงินในไฟล์ = ตาราง: คอลัมน์เก็บลูกค้า/ส่งร้าน/ฉันได้ ของทุกแถว = money ของแถวในตาราง (บาท 2 ตำแหน่ง · null ⇒ ว่าง) · คอลัมน์ \"รวมภาษีหัก\" ไม่ว่างเฉพาะ remitIncludesWht · หัวคอลัมน์ส่งร้านไม่อ้างภาษี (M3)", async () => {
    needP("portalExport", "portalTable"); needFx(); const ex = await pin("portalExport", "KA", RANGE); const p = parseCsv(String(ex.csv)); const xs = (await walkT("KA", "own", RANGE)).items;
    const ci = colIdx(p, BC.main, "8200.00") >= 0 ? colIdx(p, BC.main, "8200.00") : colIdx(p, BC.main, "8,200.00"), ri = colIdx(p, BC.main, "7181.50") >= 0 ? colIdx(p, BC.main, "7181.50") : colIdx(p, BC.main, "7,181.50");
    ok(ci >= 0 && ri >= 0, `หาคอลัมน์เงินไม่พบ: ${fmt(p.rows.find((r) => r.includes(BC.main)))}`);
    const earnMain = num(pickMoney(xs.find((x) => x.code === BC.main)?.money)?.earnSatang); const ei = (p.rows.find((r) => r.includes(BC.main)) ?? []).findIndex((c, i) => i !== ci && i !== ri && satOf(c) === earnMain);
    const ti = p.headers.findIndex((h) => /ภาษี/.test(h)); ok(ei >= 0 && ti >= 0, `หาคอลัมน์ฉันได้/รวมภาษีไม่พบ ${fmt(p.headers)}`); const bad: string[] = [];
    for (const x of xs.filter((y) => y.code)) { const row = p.rows.find((r) => r.includes(String(x.code))); const m = pickMoney(x.money); if (!row) { bad.push(`${String(x.code)} ไม่มีในไฟล์`); continue; }
      const got = [satOf(row[ci]), satOf(row[ri]), satOf(row[ei]), row[ti] !== ""], want = [m?.collectSatang ?? null, m?.remitSatang ?? null, m?.earnSatang ?? null, m?.remitIncludesWht === true];
      if (!isDeepStrictEqual(got, want)) bad.push(`${String(x.code)}: ${fmt(got)} ≠ ${fmt(want)}`); }
    eq([bad.slice(0, 5), /ภาษี|WHT|tax/i.test(p.headers[ri] ?? "")], [[], false], "เงินในไฟล์");
  });
  await st("X-4", "[service] lang en: หัวคอลัมน์ไม่มีอักษรไทย · จำนวนคอลัมน์/แถวเท่าไฟล์ไทย · หัวต่างจากไทย", async () => {
    needP("portalExport"); needFx(); const th = parseCsv(String((await pin("portalExport", "KA", { ...RANGE, lang: "th" })).csv)), en = parseCsv(String((await pin("portalExport", "KA", { ...RANGE, lang: "en" })).csv));
    eq([en.headers.some((h) => /[฀-๿]/.test(h)), en.headers.length, en.rows.length, isDeepStrictEqual(en.headers, th.headers)], [false, th.headers.length, th.rows.length, false], "en");
  });
  await st("X-5", "[service] M6 KX 2,001 การจอง + แถวถือที่ 1: rows 2,000 · truncated true · แถวข้อมูล 2,000 แถว (ไม่มีแถวถือที่) + บรรทัดแจ้งตัดเป็นแถวสุดท้าย (ไม่ใช่รหัส · ไม่ใช่หัว) · หัวยังเป็นบรรทัดแรก", async () => {
    needP("portalExport"); needFx(); const ex = await pin("portalExport", "KX", RANGE); ok(ex.ok === true, fmt(ex)); const p = parseCsv(String(ex.csv));
    const data = p.rows.filter((r) => r.some((c) => /^TR-/.test(c))); const last = p.rows[p.rows.length - 1] ?? [];
    eq([num(ex.rows), ex.truncated, data.length, p.rows.length, last.some((c) => /^TR-/.test(c)), last.join("").trim() !== "", p.headers.length], [2_000, true, 2_000, 2_001, false, true, 14], "ตัด");
  });
  const bucketAt = async (k0: string, n: number) => { await q(`INSERT INTO "ChatRateBucket" (id, key, count, "windowStart", "createdAt", "updatedAt") VALUES (gen_random_uuid()::text, $1, $2, now(), now(), now()) ON CONFLICT (key) DO UPDATE SET count = $2, "windowStart" = now()`, [k0, n]); };
  const qcount = async (f: () => Promise<Rec>): Promise<{ r: Rec; n: number; log: string[] }> => { QLOG.length = 0; QLOGGING = true; let r: Rec = {}; try { r = await f(); } finally { QLOGGING = false; } return { r, n: QLOG.length, log: [...QLOG] }; };
  await st("X-6", "[service] [ชั่วคราว: OC-5] M6 งบคิวรีส่งออก ≤ 8 ที่ 2,000 แถว (KX) · ไม่มีคิวรีต่อแถว", async () => {
    needP("portalExport"); needFx(); ok(!APP_POOL_ERR, APP_POOL_ERR); await bucketAt(`agency:portal:export:${tA}:${AGY.KZ.acc}:${AGY.KZ.u.own.memberId}`, 20);
    const base = await keep(() => qcount(() => pin("portalExport", "KZ", RANGE))); codeR(base.r, "RATE_LIMITED", "ฐาน KZ");
    const full = await keep(() => qcount(() => pin("portalExport", "KX", RANGE))); ok(full.r.ok === true, fmt(full.r)); ok(full.n - base.n <= 7, `คิวรีเกิน: ${full.n} − ฐาน ${base.n} = ${full.n - base.n} (งบ 8 − ถังแรก)`);
    INFO.push(`X-6: ส่งออก 2,000 แถว = ${full.n} คิวรี (ฐาน ${base.n})`);
  });
  await st("X-7", "[service] VALIDATION: ช่วง 93 วัน · from > to · lang xx · คีย์แปลก ⇒ VALIDATION · ไม่มี AuditLog ส่งออกใหม่", async () => {
    needP("portalExport"); needFx(); const t0 = new Date();
    for (const inp of [{ from: "2027-01-01", to: "2027-04-04" }, { from: "2027-03-10", to: "2027-03-01" }, { ...RANGE, lang: "xx" }, { ...RANGE, extra: 1 }]) codeR(await pin("portalExport", "KA", inp), "VALIDATION", fmt(inp));
    eq(await countOf(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'agency.portal.export' AND "createdAt" >= $2`, [tA, t0]), 0, "audit");
  });
  await st("X-8", "[service] MINOR 14 AuditLog: 1 แถวต่อการส่งออก · action agency.portal.export · actorType SYSTEM · unitId null · มี memberId ผู้ส่ง + rows/from/to/status/truncated ถูกค่า · ไม่มี PII (ชื่อผู้เดินทาง · เบอร์ · อีเมล · agentUserId · รหัสการจอง)", async () => {
    // ORACLE-EDIT 18 ธ.ค. 2569: เดิมนับทั้งร้านในช่วง now − 1 วิ ⇒ การส่งออกของ KX (X-5/X-6) และของ KA เอง (X-1..X-4) ใน 1 วิก่อนหน้าปน
    // ⇒ กรองเฉพาะ KA (actorId = สมาชิก own หรือ targetId = บัญชี KA) + นับเฉพาะแถวที่เกิดใหม่ (ส่วนต่างจากชุด id ก่อนส่งออก) · ยังพิสูจน์ 1 แถวต่อการส่งออก
    needP("portalExport"); needFx(); const t0 = new Date(Date.now() - 60_000);
    const AQ = `FROM "AuditLog" a WHERE a."tenantId" = $1 AND a.action = 'agency.portal.export' AND a."createdAt" >= $2 AND (a."actorId" = $3 OR a."targetId" = $4)`, AP = [tA, t0, AGY.KA.u.own.memberId, AGY.KA.acc];
    const before = new Set((await q<{ id: string }>(`SELECT a.id ${AQ}`, AP)).map((x) => x.id));
    const ex = await pin("portalExport", "KA", { ...RANGE, status: "ACTIVE" }); ok(ex.ok === true, fmt(ex));
    const rows = (await q<{ id: string; j: string; action: string; at: string; unitId: string | null; after: unknown }>(`SELECT a.id, row_to_json(a)::text AS j, a.action, a."actorType"::text AS at, a."unitId", a.after ${AQ}`, AP)).filter((x) => !before.has(x.id));
    eq(rows.length, 1, "จำนวน audit"); const a = rows[0]!; const af = R(a.after);
    eq([a.at, a.unitId, num(af.rows), af.from, af.to, af.status, af.truncated, a.j.includes(AGY.KA.u.own.memberId)], ["SYSTEM", null, num(ex.rows), RANGE.from, RANGE.to, "ACTIVE", false, true], "audit");
    const pii = [LEAD, LEAD_PHONE, "Sal Lead", AGY.KA.u.own.userId, AGY.KA.u.own.email, BC.main, BOOKER.phone, BOOKER.email].filter((s) => a.j.includes(s)); eq(pii, [], "PII ใน audit");
  });
  await st("X-9", "[service] ถังส่งออก: สมาชิกเต็ม (20) ⇒ RATE_LIMITED{retryAfterSec>0} ก่อนอ่านแถว (ไม่มีคิวรีแตะ TripBooking · ไม่มี audit) · ถังบัญชีเต็ม (60) ⇒ สมาชิกอื่นของบัญชีเดียวกันก็ RATE_LIMITED", async () => {
    needP("portalExport"); needFx(); const t0 = new Date(); const mk = `agency:portal:export:${tA}:${AGY.KA.acc}:${AGY.KA.u.adm.memberId}`, ak = `agency:portal:export:${tA}:${AGY.KA.acc}`;
    try {
      await bucketAt(mk, 20); const r = await keep(() => qcount(() => pin("portalExport", "KA", RANGE, "adm"))); codeR(r.r, "RATE_LIMITED", "สมาชิกเต็ม"); ok(num(r.r.retryAfterSec ?? R(r.r.details).retryAfterSec) > 0, `retryAfterSec ${fmt(r.r)}`);
      eq(r.log.filter((s) => /"TripBooking"/.test(s)).length, 0, "แตะ TripBooking ก่อนถัง");
      await q(`DELETE FROM "ChatRateBucket" WHERE key = $1`, [mk]); await bucketAt(ak, 60); codeR(await keep(() => pin("portalExport", "KA", RANGE, "acct")), "RATE_LIMITED", "บัญชีเต็ม");
      eq(await countOf(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'agency.portal.export' AND "createdAt" >= $2`, [tA, t0]), 0, "audit");
    } finally { await q(`DELETE FROM "ChatRateBucket" WHERE key = ANY($1::text[])`, [[mk, ak]]); }
  });
  /** เรียก route ในขอบเขตคำขอของ Next (แบบ w1.4b) */
  const routeGet = async (slug: string, query: string, token: string, hdr: Record<string, string> = {}, handler?: AnyFn): Promise<{ status: number; headers: Headers; text: string; bytes: Uint8Array }> => {
    const W = (await tryImport("next/dist/server/app-render/work-async-storage.external.js")).mod, WU = (await tryImport("next/dist/server/app-render/work-unit-async-storage.external.js")).mod, CK = (await tryImport("next/dist/server/web/spec-extension/cookies.js")).mod;
    const ENV = await tryImport("@/lib/env"); const appUrl = String(R(ENV.mod?.env).APP_URL ?? "http://localhost:3000"); const host = new URL(appUrl).host;
    ok(asRec(W?.workAsyncStorage) && asRec(WU?.workUnitAsyncStorage) && typeof CK?.RequestCookies === "function", "ตั้งขอบเขตคำขอของ Next ไม่ได้");
    const path = `/agent/${slug}/bookings/export`; const cname = String(AUo("agentCookieName")());
    const req = new Request(`${new URL(appUrl).origin}${path}?${query}`, { headers: { host, cookie: `${cname}=${token}`, "user-agent": "qc-a23a", ...hdr } });
    const jar = new (CK?.RequestCookies as new (h: Headers) => unknown)(req.headers);
    const workStore = { route: path, page: `${path}/route`, forceStatic: false, dynamicShouldError: false, isStaticGeneration: false, fallbackRouteParams: null, incrementalCache: {}, pendingRevalidatedTags: [] };
    const unitStore = { type: "request", phase: "action", implicitTags: [], cookies: jar, mutableCookies: jar, userspaceMutableCookies: jar, headers: req.headers, draftMode: undefined, rootParams: {}, url: { pathname: path, search: `?${query}` } };
    const run = (s: Rec | null, store: unknown, h: () => unknown) => (s?.run as (st1: unknown, h1: () => unknown) => unknown).call(s, store, h);
    const res = (await run(asRec(W?.workAsyncStorage), workStore, () => run(asRec(WU?.workUnitAsyncStorage), unitStore, () => ((handler ?? ROUTE.mod?.GET) as AnyFn)(req, { params: Promise.resolve({ shop: slug }) })))) as Response;
    // ORACLE-EDIT 18 ธ.ค. 2569: อ่านไบต์ดิบ — res.text() (UTF-8 decode ตาม Fetch spec) ตัด BOM ทิ้งเสมอ ⇒ X-10 เช็ก BOM ด้วย bytes
    const bytes = new Uint8Array(await res.arrayBuffer());
    return { status: res.status, headers: res.headers, text: new TextDecoder("utf-8").decode(bytes), bytes };
  };
  const fingerprint = async () => (await q<{ f: string }>(`SELECT concat_ws('|',
      (SELECT md5(string_agg(id || ':' || version || ':' || status || ':' || "updatedAt"::text, ',' ORDER BY id)) FROM "TripBooking" WHERE "tenantId" = ANY($1::text[]) AND id NOT LIKE '${IDN_MARK}cl%'),
      (SELECT count(*) FROM "TripBooking" WHERE "tenantId" = ANY($1::text[])),
      (SELECT md5(string_agg(id || ':' || version || ':' || status || ':' || "paidSatang" || ':' || "updatedAt"::text, ',' ORDER BY id)) FROM "AgentStatement" WHERE "tenantId" = ANY($1::text[])),
      (SELECT count(*) || ':' || COALESCE(max(seq), 0) FROM "AgentLedgerEntry" WHERE "tenantId" = ANY($1::text[])),
      (SELECT md5(string_agg("agentAccountId" || ':' || version || ':' || "balanceSatang", ',' ORDER BY "agentAccountId")) FROM "AgentBalance" WHERE "tenantId" = ANY($1::text[])),
      (SELECT md5(string_agg(id || ':' || "updatedAt"::text, ',' ORDER BY id)) FROM "AgentAllotment" WHERE "tenantId" = ANY($1::text[])),
      (SELECT md5(string_agg(id || ':' || status || ':' || "updatedAt"::text, ',' ORDER BY id)) FROM "TripHold" WHERE "tenantId" = ANY($1::text[])),
      (SELECT count(*) FROM "AuditLog" WHERE "tenantId" = ANY($1::text[])),
      (SELECT count(*) FROM "OutboxEvent" WHERE "tenantId" = ANY($1::text[]))) AS f`, [tenantIds]))[0]?.f ?? "";
  await st("PC-6", "[db] ตัวควบคุม oracle ของข้อสอบ (เขียวก่อนมีงาน): awaiting ทั้งบัญชี = 1,102,500 (คิดมือ: CONFIRMED 15 รายการ) · ของ sal = 52,500 · โควตา 7 วัน left [4,5,0,0] taken [6,0,1,1] · 14 วันมี +10 · รหัสของ KA ในช่วง 25 (sal 2) · ลายนิ้วมือคงที่และกัดเมื่อแถวเปลี่ยน · csvOk ผ่านไฟล์สะอาด/จับไฟล์พิษ", async () => {
    needFx(); const qw = await quotaWant(7);
    eq([await awaitingOracle(null), await awaitingOracle(AGY.KA.u.sal.userId), qw.map((x) => x.left), qw.map((x) => x.taken), (await quotaWant(14)).some((x) => x.localDate === addDays(TODAY, 10)), (await kaCodes()).size, (await kaCodes(`"agentUserId" = $5`, [AGY.KA.u.sal.userId])).size],
      [1_102_500, 52_500, [4, 5, 0, 0], [6, 0, 1, 1], true, 25, 2], "oracle");
    const f0 = await fingerprint(), f1 = await fingerprint(); await q(`UPDATE "TripHold" SET "updatedAt" = now() WHERE id = $1`, [H.hX]); const f2 = await fingerprint();
    eq([f0 === f1, f2 !== f1, csvOk("\uFEFFa,b\r\n'=x,1\r\n"), csvOk("a,b\n=x,1").length > 0], [true, true, [], true], "ลายนิ้วมือ/csvOk");
  });
  await st("PC-7", "[route] ตัวควบคุมขอบเขตคำขอของข้อสอบ: route หยั่ง agentRoute(withAgentToken) ผ่านตัวเรียกเดียวกับ X-10 ⇒ 200 + token ของ KA ถูกอ่านจากคุกกี้ · host ผิด ⇒ 403", async () => {
    needFx(); const AWm = await tryImport("@/lib/platform/agent-web"); const ar = fnOf(AWm, "agentRoute", "platform/agent-web"), wt = fnOf(AWm, "withAgentToken", "platform/agent-web");
    const probe = ar(async (_req: unknown, c: unknown) => { const ag = R(c).agent; return new Response(JSON.stringify({ t: ag ? await wt(ag, async (t: unknown) => t) : null })); }) as AnyFn;
    const a = await routeGet(SA, "x=1", tok("KA"), {}, probe); const b = await routeGet(SA, "x=1", tok("KA"), { host: "evil.invalid" }, probe);
    eq([a.status, R(JSON.parse(a.text)).t, b.status], [200, tok("KA"), 403], "หยั่ง");
  });
  await st("X-10", "[route] GET same-origin ⇒ 200 · text/csv; charset=utf-8 · attachment filename ASCII · เนื้อมี BOM และหัวเท่าผลบริการ · KX ⇒ x-export-truncated: 1 · sec-fetch-site cross-site ⇒ 403 ไม่มี audit · ร้านที่ไม่ใช่สมาชิก (slug F) ⇒ ไม่ใช่ 200", async () => {
    needP("portalExport"); needFx(); if (!existsSync(join(ROOT, ROUTE_FILE))) throw new NotBuilt(`ไม่มี ${ROUTE_FILE}`); if (!ROUTE.mod) ROUTE = await tryImport("@/app/agent/[shop]/bookings/export/route"); ok(typeof ROUTE.mod?.GET === "function", `route: ${ROUTE.err}`);
    const qs = `from=${RANGE.from}&to=${RANGE.to}`; const a = await routeGet(SA, qs, tok("KA"), { "sec-fetch-site": "same-origin" });
    const cd = a.headers.get("content-disposition") ?? ""; const svc = parseCsv(String((await pin("portalExport", "KA", RANGE)).csv));
    eq([a.status, (a.headers.get("content-type") ?? "").toLowerCase().replace(/\s/g, ""), /^attachment;\s*filename="[\x20-\x7e]+"$/.test(cd), [...a.bytes.slice(0, 3)], parseCsv(a.text).headers], [200, "text/csv;charset=utf-8", true, [0xef, 0xbb, 0xbf], svc.headers], `route ${cd}`);
    const x = await routeGet(SA, qs, tok("KX")); eq([x.status, x.headers.get("x-export-truncated")], [200, "1"], "ตัด");
    const t0 = new Date(); const c = await routeGet(SA, qs, tok("KA"), { "sec-fetch-site": "cross-site" });
    eq([c.status, await countOf(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'agency.portal.export' AND "createdAt" >= $2`, [tA, t0])], [403, 0], "cross-site");
    ok((await routeGet(SF, qs, tok("KA"), { "sec-fetch-site": "same-origin" })).status !== 200, "ร้านที่ไม่ใช่สมาชิกได้ 200");
  });
  await st("X-11", "[service] ขอบเขตชิป/ค้นหาในไฟล์ = ตาราง: status CANCELLED ⇒ รหัสชุดเดียวกับตาราง CANCELLED · q=รหัส main ⇒ แถวเดียว", async () => {
    needP("portalExport", "portalTable"); needFx(); const t = (await walkT("KA", "own", { ...RANGE, status: "CANCELLED" })).items.map((x) => String(x.code)).sort();
    const p = parseCsv(String((await pin("portalExport", "KA", { ...RANGE, status: "CANCELLED" })).csv)); const codes = p.rows.map((r) => r.find((c) => /^TR-/.test(c)) ?? "").sort();
    const qq = await pin("portalExport", "KA", { ...RANGE, q: BC.main }); eq([codes, num(qq.rows)], [t, 1], "ชิป/ค้นหา");
  });

  // ═══════════════ P. จ่าย/QR ═══════════════
  section("P", "QR รวมระดับบัญชี · ผู้รับจริง · MULTI_RECEIVER · NO_RECEIVER · TOO_LARGE · NOTHING_DUE · PAY_NOW (M4)");
  const ppIdShop = "0812345678";
  await st("P-1", "[service] KA {} (2 ใบเปิด): QR เดียว · amountSatang = Σ คงเหลือ = myOpenStatementDue = desk.statement.outstandingTotalSatang = 2,154,450 · ถอด payload ได้ไอดีผู้รับจริง (receiverFor ของหน่วยรับเงินใบเก่าสุด) + ยอดเดียวกัน · receiverName · promptpayIdMasked = maskPromptPayId · refText = รหัสใบเก่าสุด · generatedAt ISO", async () => {
    needP("portalPay", "portalDesk"); needFx(); const r = await pin("portalPay", "KA"); ok(r.ok === true && asRec(r.pay), fmt(r)); const p = R(r.pay);
    const rc = R(await fnOf(RCV, "receiverFor", "payment/receiver")({ tenantId: tA }, uA)); const mask = fnOf(PSV, "maskPromptPayId", "payment/service")(rc.promptpayId);
    eq([num(p.amountSatang), num((await openDue("KA")).outstandingSatang), num(R((await pin("portalDesk", "KA")).statement).outstandingTotalSatang), decodePP(String(p.payload)), p.receiverName, p.promptpayIdMasked, p.refText, !Number.isNaN(Date.parse(String(p.generatedAt))), r.block ?? null],
      [2_154_450, 2_154_450, 2_154_450, { id: rc.promptpayId, amountSatang: 2_154_450 }, rc.displayName, mask, STC.KA1, true, null], "QR บัญชี");
  });
  await st("P-2", "[service] ไอดีพร้อมเพย์เต็มไม่อยู่นอก payload: ผล portalPay (บัญชี + PAY_NOW · ทุกบทบาทที่เปิดได้) ลบ payload แล้วไม่มี \"0812345678\"/\"812345678\" · ไม่มีคีย์ promptpayId · ตัวบวก: masked ลงท้าย 5678", async () => {
    needP("portalPay"); needFx(); const rs = [await pin("portalPay", "KA"), await pin("portalPay", "KA", { code: BC.pn }), await pin("portalPay", "KA", {}, "acct"), await pin("portalPay", "KA", { code: BC.pns }, "sal")];
    const strip = rs.map((r) => ({ ...r, pay: r.pay ? { ...R(r.pay), payload: "<payload>" } : r.pay })); const s = JSON.stringify(strip);
    eq([s.includes(ppIdShop), s.includes(ppIdShop.slice(1)), forbiddenIn(rs).includes("promptpayId"), rs.every((r) => String(R(r.pay).promptpayIdMasked ?? "").endsWith("5678"))], [false, false, false, true], "ไอดีเต็ม");
  });
  await st("P-3", "[service] M4 KS: ร้านบันทึกรับเงินเท่ายอดใบใหม่ (1,436,300) ⇒ โหลดใหม่: ใบเก่า PAID (คงเหลือ 0) ใบใหม่ยังค้าง 718,150 (= listAgentStatements ฝั่งร้าน) · QR = 718,150 · refText = ใบใหม่ (ใบเปิดเก่าสุดที่เหลือ)", async () => {
    needP("portalPay", "portalStatements"); needFx(); ok((await receipt("KS", 1_436_300)).ok === true, "บันทึกรับเงิน");
    const l = asArr((await pin("portalStatements", "KS")).items); const shop = await stRowsShop("KS"); const f = (xs: Rec[], c: string) => { const x = xs.find((y) => y.code === c) ?? {}; return [x.status, num(x.outstandingSatang)]; };
    const p = await pin("portalPay", "KS");
    eq([f(l, STC.KS1), f(l, STC.KS2), f(shop, STC.KS1), f(shop, STC.KS2), num(R(p.pay).amountSatang), R(p.pay).refText, decodePP(String(R(p.pay).payload)).amountSatang], [["PAID", 0], ["PARTIAL", 718_150], ["PAID", 0], ["PARTIAL", 718_150], 718_150, STC.KS2, 718_150], "หลังรับเงิน");
  });
  await st("P-4", "[service] M4/มติรอบ 3 KM: ใบเปิด 2 ใบหน่วยรับเงินต่างกัน ⇒ pay null · block MULTI_RECEIVER (ไม่มี payload ใดในผล)", async () => {
    needP("portalPay"); needFx(); const r = await pin("portalPay", "KM"); eq([r.ok, r.pay ?? null, r.block, JSON.stringify(r).includes("000201")], [true, null, "MULTI_RECEIVER", false], "MULTI_RECEIVER");
  });
  await st("P-5", "[service] NO_RECEIVER (ร้าน F ไม่มีผู้รับ) · TOO_LARGE (KT คงเหลือ 10,000,000,000 > เพดาน QR) ⇒ pay null + block ตามกรณี", async () => {
    needP("portalPay"); needFx(); ok(STC.KF2 && STC.KT1, `ฟิกซ์เจอร์ ${FXW.join(" · ")}`);
    const f = await call(PF("portalPay"), tok("KF"), { shopSlug: SF }), t = await pin("portalPay", "KT");
    eq([f.ok, f.pay ?? null, f.block, t.ok, t.pay ?? null, t.block, num((await openDue("KT")).outstandingSatang)], [true, null, "NO_RECEIVER", true, null, "TOO_LARGE", 10_000_000_000], "block");
  });
  await st("P-6", "[service] NOTHING_DUE: บัญชีไม่มีใบ (KN) · KS หลังจ่ายครบ (รับเงินอีก 718,150 ⇒ ทุกใบ PAID) ⇒ pay null · block NOTHING_DUE · ใบ VOID ที่เคยออกไม่ทำให้มี QR", async () => {
    needP("portalPay"); needFx(); ok((await receipt("KS", 718_150)).ok === true, "รับเงินส่วนที่เหลือ");
    const n = await pin("portalPay", "KN"), s = await pin("portalPay", "KS"); eq([n.pay ?? null, n.block, s.pay ?? null, s.block, num((await openDue("KS")).outstandingSatang)], [null, "NOTHING_DUE", null, "NOTHING_DUE", 0], "NOTHING_DUE");
  });
  await st("P-7", "[service] PAY_NOW {code} (pn · HOLD ยังถือ): amountSatang = netToShopSatang ของการจอง = ยอดใน payload · refText = รหัสการจอง · ผู้รับ = receiverFor(หน่วยของการจอง)", async () => {
    needP("portalPay"); needFx(); const r = await pin("portalPay", "KA", { code: BC.pn }); const p = R(r.pay); const nts = num((await bk(B.pn)).netToShopSatang); const rc = R(await fnOf(RCV, "receiverFor", "payment/receiver")({ tenantId: tA }, uA));
    eq([num(p.amountSatang), decodePP(String(p.payload)), p.refText, p.receiverName], [nts, { id: rc.promptpayId, amountSatang: nts }, BC.pn, rc.displayName], "PAY_NOW"); eq(nts, remitOf(2), "ยอดคิดมือ");
  });
  await st("P-8", "[service] ไม่ใช่ PAY_NOW ⇒ pay null · block NOT_PAY_NOW: การจอง CREDIT ยืนยันแล้ว (main) · EXPIRED PAY_NOW (pex) · HOLD PAY_NOW ที่ hold หมดเวลา (pnx ⇒ ไม่มี QR)", async () => {
    needP("portalPay"); needFx(); const m = await pin("portalPay", "KA", { code: BC.main }), e = await pin("portalPay", "KP", { code: BC.pex }), x = await pin("portalPay", "KP", { code: BC.pnx });
    eq([m.pay ?? null, m.block, e.pay ?? null, e.block, x.pay ?? null, typeof x.block === "string"], [null, "NOT_PAY_NOW", null, "NOT_PAY_NOW", null, true], "NOT_PAY_NOW");
  });

  // ═══════════════ L. ปิดบัง ═══════════════
  section("L", "สแกนคีย์ต้องห้ามทุกชั้น × 4 บทบาท × ทุกตัวห่อ · ไม่มีข้อมูลบัญชี/ร้านอื่น · cursor ใบไม่ใช่ id");
  await st("L-1", "[service] ผลจริงทุกตัวห่อ × OWNER/ADMIN/SALES/ACCOUNTING: ไม่มีคีย์ต้องห้ามทุกชั้น (§2.1 · รวม promptpayId reference tender receiveUnitId id) · ไม่มีค่า id ภายใน (บัญชี/ผู้ใช้/การจอง/ใบ) เป็นค่าใด ๆ", async () => {
    needP(...NEW_FNS); needFx(); const bad: string[] = [];
    const ids = [...Object.values(AGY).flatMap((a) => [a.acc, a.idn, ...Object.values(a.u).flatMap((u) => [u.userId, u.memberId])]), ...Object.values(B), ...Object.values(STID), tA, tB, uA, uA2, uB].filter(Boolean);
    for (const tag of ["own", "adm", "sal", "acct"]) for (const [fn, inp] of [...ALL_IN(), ["portalStatement", { code: STC.KA2 }], ["portalPay", { code: BC.pn }], ["portalTable", { ...RANGE, status: "HOLD" }]] as [NewFn, Rec][]) {
      const r = await pin(fn, "KA", inp, tag); if (r.ok !== true) continue; const f = forbiddenIn(fn === "portalDesk" ? { ...r, todo: null } : r); // todo = แกน portalHome เดิม (A2.1 · มี departureId/requestId · S-2 ตรึงว่าเท่า portalHome)
      // ORACLE-EDIT 18 ธ.ค. 2569: เดิม if(...) อยู่ท้ายความเห็นบรรทัดเดียวกัน ⇒ ไม่เคยสแกนคีย์ · แยกบรรทัดให้ตรวจจริง
      if (f.length) bad.push(`${tag} ${fn}: ${f.join(",")}`);
      const lv = new Set(deepLeaves(r)); const leak = ids.filter((x) => lv.has(x)); if (leak.length) bad.push(`${tag} ${fn}: ค่า id ${leak.length}`);
    }
    eq([bad.slice(0, 8), OUT.filter((o) => o.r.ok === true).length > 20], [[], true], "ปิดบัง");
  });
  await st("L-2", "[service] MINOR 6 cursor ใบแจ้งยอดไม่ใช่ id: KC 21 ใบ ⇒ หน้าแรก 20 · nextCursor = รหัสใบสุดท้ายของหน้า (ไม่ใช่ AgentStatement.id) · หน้าสองได้ใบที่เหลือ 1 ใบ · ไม่ซ้ำ · cursor ผิดรูป ⇒ VALIDATION", async () => {
    needP("portalStatements"); needFx(); const p1 = await pin("portalStatements", "KC"); const xs1 = asArr(p1.items); const cur = String(p1.nextCursor ?? "");
    const p2 = await pin("portalStatements", "KC", { cursor: cur }); const xs2 = asArr(p2.items); const all = [...xs1, ...xs2].map((x) => String(x.code));
    const stIds = new Set((await q<{ id: string }>(`SELECT id FROM "AgentStatement" WHERE "agentAccountId" = $1`, [AGY.KC.acc])).map((r) => r.id));
    eq([xs1.length, cur === String(xs1[xs1.length - 1]?.code), stIds.has(cur), xs2.length, new Set(all).size, p2.nextCursor ?? null], [20, true, false, 1, 21, null], "cursor");
    codeR(await pin("portalStatements", "KC", { cursor: "!!" }), "VALIDATION", "cursor ผิดรูป");
  });
  await st("L-3", "[service] ไม่มีข้อมูลบัญชี/ร้านอื่น และ PII ที่ห้ามในผลทุกตัวห่อของ KA (OWNER): รหัสการจอง/ใบของ KY · ชื่อตัวตน KY · ชื่อร้าน B · เบอร์/อีเมลผู้จอง · เบอร์ผู้เดินทาง · วันเกิด/เลขเอกสาร (Mali) · cancelReason ภายในร้าน · head = {agentName: ชื่อตัวตน KA, shopName: ชื่อร้าน A}", async () => {
    needP(...NEW_FNS); needFx(); const s = JSON.stringify(await Promise.all([...ALL_IN(), ["portalStatement", { code: STC.KA2 }] as [NewFn, Rec]].map(([fn, inp]) => pin(fn, "KA", inp))));
    const ban = [BC.y, AGY.KY.idnName, SHOP_B_NAME, BOOKER.phone, BOOKER.email, LEAD_PHONE, MED_DOB, MED_DOC, "QCSECRET", AGY.KY.acc]; const hit = ban.filter((x) => x && s.includes(x));
    eq([hit, (await pin("portalDesk", "KA")).head], [[], { agentName: AGY.KA.idnName, shopName: SHOP_A_NAME }], "อื่น/PII");
  });
  await st("L-4", "[service] ไฟล์ทุกบทบาท (OWNER/ADMIN/SALES/ACCOUNTING): ไม่มีเบอร์/อีเมลผู้จอง · เบอร์ผู้เดินทาง · วันเกิด/เลขเอกสาร · ข้อความ cancelReason · ชื่อร้าน/โดเมนใน filename", async () => {
    needP("portalExport"); needFx(); const bad: string[] = [];
    for (const tag of ["own", "adm", "sal", "acct"]) { const ex = await pin("portalExport", "KA", RANGE, tag); const s = String(ex.csv); for (const x of [BOOKER.phone, BOOKER.email, LEAD_PHONE, MED_DOB, MED_DOC, "QCSECRET"]) if (s.includes(x)) bad.push(`${tag}: ${x}`); if (/a23a|shark|\.th|\.com/i.test(String(ex.filename))) bad.push(`${tag} filename ${String(ex.filename)}`); }
    eq(bad, [], "ไฟล์");
  });

  // ═══════════════ r1 (เพิ่มโดยผู้สร้าง รอบแก้ r1 ตามคำสั่งผู้คุม 18 ธ.ค.): BLOCKER-1 · MINOR-1 · MINOR-2 · tz/ชื่อเอเจนซี่สำหรับจอ b ═══════════════
  section("R1", "รอบแก้ r1: โควตาบนรอบยกเลิกเท่านั้น · LIMIT หลังกรองวัน · ส่งออกตรวจช่วงก่อนถัง · tz ของ pay/quota · ชื่อเอเจนซี่ของใบ");
  /** โควตาชั่วคราวของ KQ บนรอบที่มีอยู่ (ลบใน finally ของแต่ละข้อ) */
  const allotR1 = async (acc: string, dep: string, o: Rec = {}) => {
    const d = (await q<Rec>(`SELECT to_char("localDate", 'YYYY-MM-DD') AS ld, "startsAt", "unitId", "productId" FROM "TripDeparture" WHERE id = $1`, [dep]))[0]; ok(d, `ไม่มีรอบ ${dep}`);
    return insertRow("AgentAllotment", { id: rid("al"), tenantId: tA, agentAccountId: acc, productKind: "TRIP", slotId: dep, unitId: d.unitId, productId: d.productId, slotDate: d.ld, qty: 3, used: 0, held: 0, returnedToPublic: 0, releaseAt: new Date(new Date(d.startsAt as Date).getTime() - HOUR), updatedAt: new Date(), ...o });
  };
  const dropKqAllot = () => q(`DELETE FROM "AgentAllotment" WHERE "agentAccountId" = $1`, [AGY.KQ.acc]);
  await st("Q-4", "[service] r1 BLOCKER-1: บัญชี KQ มีโควตาในช่วงเฉพาะบนรอบ CANCELLED (Q3) ⇒ portalDesk ok + quota [] · portalQuota ok + items [] (ไม่ใช่ NOT_FOUND)", async () => {
    needP("portalDesk", "portalQuota"); needFx();
    try {
      await dropKqAllot(); await allotR1(AGY.KQ.acc, D.Q3);
      const d = await pin("portalDesk", "KQ"), r = await pin("portalQuota", "KQ");
      eq([d.ok, quotaOf(d).length, r.ok, asArr(r.items).length], [true, 0, true, 0], `desk ${fmt(d).slice(0, 80)} · quota ${fmt(r).slice(0, 80)}`);
    } finally { await dropKqAllot(); }
  });
  await st("Q-5", "[service] r1 BLOCKER-1: KQ มีโควตาทั้งรอบยกเลิก (Q3) และรอบปกติ (Q2) ⇒ portalQuota/desk.quota เห็นเฉพาะ Q2 (วัน +2 · qty 7)", async () => {
    needP("portalDesk", "portalQuota"); needFx();
    try {
      await dropKqAllot(); await allotR1(AGY.KQ.acc, D.Q3); await allotR1(AGY.KQ.acc, D.Q2, { qty: 7 });
      const want = [[addDays(TODAY, 2), 7]]; const pick = (xs: Rec[]) => xs.map((x) => [x.localDate, num(x.qty)]);
      eq([pick(asArr((await pin("portalQuota", "KQ")).items)), pick(quotaOf(await pin("portalDesk", "KQ")))], [want, want], "เฉพาะรอบปกติ");
    } finally { await dropKqAllot(); }
  });
  await st("Q-6", "[service] r1 MINOR-1: KQ มีโควตาเก่า 201 แถว (วัน UTC −2 · รอบเปิด) + โควตาในช่วง 1 แถว (Q2) ⇒ portalQuota ยังเห็นแถว Q2 (LIMIT ไม่ตัดแถวในช่วงทิ้ง)", async () => {
    needP("portalQuota"); needFx(); const pre = rid("r1d"); const old = addDays(new Date().toISOString().slice(0, 10), -2);
    try {
      await dropKqAllot(); const tpl = await allotR1(AGY.KQ.acc, D.Q2, { qty: 7 });
      await q(`INSERT INTO "TripDeparture" SELECT (jsonb_populate_record(NULL::"TripDeparture", to_jsonb(d) || jsonb_build_object('id', $2::text || g, 'localDate', $3::text, 'startsAt', d."startsAt" - interval '3 days' + g * interval '1 second'))).* FROM "TripDeparture" d, generate_series(1, 201) g WHERE d.id = $1`, [D.Q2, pre, old]);
      await q(`INSERT INTO "AgentAllotment" SELECT (jsonb_populate_record(NULL::"AgentAllotment", to_jsonb(a) || jsonb_build_object('id', 'al' || d.id, 'slotId', d.id, 'slotDate', d."localDate", 'qty', 1))).* FROM "AgentAllotment" a, "TripDeparture" d WHERE a.id = $1 AND d.id LIKE $2`, [tpl, `${pre}%`]);
      eq(await countOf(`SELECT count(*)::int AS n FROM "AgentAllotment" WHERE "agentAccountId" = $1`, [AGY.KQ.acc]), 202, "ฟิกซ์เจอร์");
      eq(asArr((await pin("portalQuota", "KQ")).items).map((x) => [x.localDate, num(x.qty)]), [[addDays(TODAY, 2), 7]], "แถวในช่วง");
    } finally { await dropKqAllot(); await q(`DELETE FROM "TripDeparture" WHERE id LIKE $1`, [`${pre}%`]); }
  });
  await st("X-12", "[service] r1 MINOR-2: ส่งออกช่วงผิด (ข้างเดียวย้อน 200 วัน / ถึงก่อนค่าเริ่ม) 22 ครั้ง (> ถังสมาชิก 20) ⇒ VALIDATION ทุกครั้ง (ไม่ใช่ RATE_LIMITED) · ส่งออกที่ถูกครั้งถัดไปยังผ่าน", async () => {
    needP("portalExport"); needFx(); await q(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`agency:portal:export:${tA}:${AGY.KA.acc}%`]); const got: string[] = [];
    await keep(async () => {
      for (let i = 0; i < 22; i++) { const r = await pin("portalExport", "KA", i % 2 ? { to: addDays(TODAY, -100) } : { from: addDays(TODAY, -200) }); got.push(r.ok === true ? "OK" : String(r.code)); }
      const v = await pin("portalExport", "KA", RANGE); got.push(v.ok === true ? "OK" : String(v.code));
    });
    eq(got, [...Array(22).fill("VALIDATION"), "OK"], "ผล");
  });
  await st("TZ-1", "[service] r1 ข้อมูลจอ b: portalPay ({} และ {code}) และ portalQuota คืน tz = desk.tz (ร้าน A ไทย · ร้าน F เขตเวลาไกล รวมผล block) · portalStatement คืน agentName = desk.head.agentName (ไม่ว่าง)", async () => {
    needP("portalDesk", "portalPay", "portalQuota", "portalStatement"); needFx(); ok(STC.KF2, `ไม่มีใบ KF (${FXW.join(" · ")})`);
    const dA = await pin("portalDesk", "KA"), dF = await pin("portalDesk", "KF", {}, "own", SF);
    const pA = await pin("portalPay", "KA"), pC = await pin("portalPay", "KA", { code: BC.pn }), pF = await pin("portalPay", "KF", {}, "own", SF);
    const qA = await pin("portalQuota", "KA"), qF = await pin("portalQuota", "KF", {}, "own", SF);
    eq([dA.tz, dF.tz, pA.tz, pC.tz, pF.tz, qA.tz, qF.tz], [BKK_TZ, FAR_TZ, BKK_TZ, BKK_TZ, FAR_TZ, BKK_TZ, FAR_TZ], `tz (pay ${fmt([pA.block, pC.block, pF.block])})`);
    const sA = stFlat(await pin("portalStatement", "KA", { code: STC.KA2 })), sF = stFlat(await pin("portalStatement", "KF", { code: STC.KF2 }, "own", SF));
    eq([sA.agentName, sF.agentName], [R(dA.head).agentName, R(dF.head).agentName], "agentName = desk.head");
    eq([sA.agentName, sF.agentName], [AGY.KA.idnName, AGY.KF.idnName], "agentName = ชื่อตัวตน");
  });

  // ═══════════════ a-r2 (เพิ่มโดยผู้สร้าง 19 ธ.ค. ตามคำสั่งผู้คุม): ช่องที่จอ b2 ต้องใช้ — G-1 tz ใบ · G-4 issuedAt · G-3 งวด/สถานะการ์ดใบ · G-6 openCount · statementState (G-2 ไม่ทำ: เกินงบ) ═══════════════
  section("AR2", "รอบ a-r2: tz/issuedAt ของใบ · งวด/สถานะในการ์ดใบ · openCount ของแผงจ่าย (ทุกผล ok รวม block) · statementState สามค่า · งบคิวรี");
  const SHOP_F_NAME = `ร้านทดสอบ A23 f ${STAMP}`;
  await st("AR2-1", "[service] G-1 portalStatement.tz = desk.tz (ร้าน A ไทย · ร้าน F เขตเวลาไกล) · G-4 issuedAt = AgentStatement.issuedAt (ISO) ทั้งรายละเอียดและทุกแถวของ portalStatements · G-3 desk.statement.{periodFrom, periodTo, status} = แถวฐานของใบที่การ์ดแสดง · ช่องเดิมของการ์ดไม่เปลี่ยน", async () => {
    needP("portalDesk", "portalStatement", "portalStatements"); needFx(); ok(STC.KF2, `ไม่มีใบ KF (${FXW.join(" · ")})`);
    const dA = await pin("portalDesk", "KA"), dF = await pin("portalDesk", "KF", {}, "own", SF);
    const sA = stFlat(await pin("portalStatement", "KA", { code: STC.KA2 })), sF = stFlat(await pin("portalStatement", "KF", { code: STC.KF2 }, "own", SF));
    eq([sA.tz, sF.tz, dA.tz, dF.tz], [BKK_TZ, FAR_TZ, BKK_TZ, FAR_TZ], "tz ของใบ = เขตเวลาร้าน");
    const iso = async (code: string) => { const r = (await q<Rec>(`SELECT "issuedAt" FROM "AgentStatement" WHERE code = $1 AND "tenantId" = ANY($2::text[])`, [code, [tA, tF]]))[0]; return r?.issuedAt ? new Date(r.issuedAt as Date).toISOString() : null; };
    const want = await iso(STC.KA2); ok(want, "ใบ KA2 ต้องมี issuedAt");
    eq([sA.issuedAt, sF.issuedAt], [want, await iso(STC.KF2)], "issuedAt รายละเอียด");
    const rows = asArr((await pin("portalStatements", "KA")).items); ok(rows.length >= 2, `แถวใบ KA ${rows.length}`);
    const bad: string[] = []; for (const x of rows) { const w = await iso(String(x.code)); if (x.issuedAt !== w) bad.push(`${String(x.code)} ${fmt(x.issuedAt)} ≠ ${w}`); } eq(bad, [], "issuedAt ทุกแถว");
    const c = R(dA.statement); const db = (await q<Rec>(`SELECT to_char("periodFrom", 'YYYY-MM-DD') AS pf, to_char("periodTo", 'YYYY-MM-DD') AS pt, status::text AS st FROM "AgentStatement" WHERE code = $1 AND "tenantId" = $2`, [c.code, tA]))[0] ?? {};
    eq([c.periodFrom, c.periodTo, c.status, typeof c.code, num(c.openCount), num(c.outstandingTotalSatang)], [db.pf, db.pt, db.st, "string", 2, 2_154_450], "การ์ดใบ G-3");
    ok(["ISSUED", "PARTIAL"].includes(String(c.status)), `สถานะใบเปิด ${fmt(c.status)}`);
  });
  await st("AR2-2", "[service] G-6 portalPay.openCount ในทุกผล ok — QR บัญชี · NOT_PAY_NOW/PAY_NOW {code} ⇒ null · MULTI_RECEIVER · TOO_LARGE · NOTHING_DUE (KN/KS) · NO_RECEIVER (ร้าน F) ⇒ = myOpenStatementDue.openStatements (KA 2 · KM 2 · KN 0) · ไม่มีคีย์ต้องห้าม · SALES {} ยัง FORBIDDEN", async () => {
    needP("portalPay"); needFx();
    const cases: [string, Rec, string | null, string][] = [["KA", {}, null, SA], ["KA", { code: BC.pn }, null, SA], ["KA", { code: BC.main }, "NOT_PAY_NOW", SA], ["KM", {}, "MULTI_RECEIVER", SA], ["KT", {}, "TOO_LARGE", SA], ["KN", {}, "NOTHING_DUE", SA], ["KS", {}, "NOTHING_DUE", SA], ["KF", {}, "NO_RECEIVER", SF]];
    const out: Rec[] = []; for (const [k0, inp, , slug] of cases) out.push(await pin("portalPay", k0, inp, "own", slug));
    eq(out.map((r) => [r.ok, r.block ?? null]), cases.map((c) => [true, c[2]]), "ผล (ครอบทุก block ที่ฟิกซ์เจอร์ทำได้)");
    const oc: (number | null)[] = []; for (const [k0, inp] of cases) oc.push("code" in inp ? null : num((await openDue(k0)).openStatements));
    eq(out.map((r) => (r.openCount === null ? null : num(r.openCount))), oc, "openCount = myOpenStatementDue.openStatements");
    eq([oc[0], oc[3], oc[5], oc[6]], [2, 2, 0, 0], "openCount คิดมือ (KA 2 · KM 2 · KN 0 · KS จ่ายครบ 0)");
    eq(forbiddenIn(out), [], "คีย์ต้องห้าม");
    codeR(await pin("portalPay", "KA", {}, "sal"), "FORBIDDEN", "SALES {}");
  });
  await st("AR2-3", "[service] desk.statementState: OPEN (KA · statement ไม่ null) · NONE (KN ไม่มีใบ · KS จ่ายครบแล้ว · statement null) · UNAVAILABLE (ฉีดคิวรีใบเปิดล้ม ⇒ statement null · money เท่าเดิมทุกไบต์) · SALES / PAY_NOW (KP) ⇒ null", async () => {
    needP("portalDesk"); needFx();
    const a = await pin("portalDesk", "KA"), n = await pin("portalDesk", "KN"), s = await pin("portalDesk", "KS"), sal = await pin("portalDesk", "KA", {}, "sal"), kp = await pin("portalDesk", "KP");
    let f: Rec = {}; QFAULT = /"receiveUnitId" FROM "AgentStatement"/; try { f = await pin("portalDesk", "KA"); } finally { QFAULT = null; }
    eq([a.statementState, a.statement !== null, n.statementState, n.statement ?? null, s.statementState, s.statement ?? null, sal.statementState ?? null, sal.statement ?? null, kp.statementState ?? null, kp.statement ?? null],
      ["OPEN", true, "NONE", null, "NONE", null, null, null, null, null], "สถานะการ์ด");
    eq([f.ok, f.statementState, f.statement ?? null, isDeepStrictEqual(f.money, a.money), R(f.money).method], [true, "UNAVAILABLE", null, true, "CREDIT"], `ฉีดล้ม ${fmt(f).slice(0, 120)}`);
    const back = await pin("portalDesk", "KA"); eq(back.statementState, "OPEN", "ถอนตัวฉีดแล้วกลับเป็น OPEN (ตัวควบคุม)");
  });
  await st("AR2-4", "[service] [ชั่วคราว: OC-5] งบคิวรี a-r2 (หัก ฐาน KZ): portalPay {code} (PAY_NOW) ≤ 10 · portalPay NOTHING_DUE (KN) ≤ 10 — คู่กับ R-3 ({} · statement · desk)", async () => {
    needP("portalPay"); needFx(); ok(!APP_POOL_ERR, APP_POOL_ERR); const got: string[] = []; const bad: string[] = [];
    for (const [k0, inp] of [["KA", { code: BC.pn }], ["KN", {}]] as [string, Rec][]) {
      await bucketAt(`agency:portal:read:${tA}:${AGY.KZ.acc}:${AGY.KZ.u.own.memberId}`, 600); const base = await keep(() => qcount(() => pin("portalPay", "KZ", inp))); const full = await qcount(() => pin("portalPay", k0, inp)); got.push(`portalPay ${k0} ${fmt(inp)} ${full.n}−${base.n}`);
      if (full.r.ok !== true || full.n - base.n > 9) bad.push(`${k0}: ${full.n} − ${base.n} > 9`);
    }
    INFO.push(`AR2-4: ${got.join(" · ")}`); eq(bad, [], "งบคิวรี");
  });

  // ═══════════════ R. ถัง/คิวรี/ภาระ/ไม่เขียนฐาน ═══════════════
  section("R", "ถังอ่านครั้งเดียว · งบคิวรี · คงที่ตามขนาด · ไม่เขียนฐาน · 20,000 การจอง (MINOR 3 10)");
  await st("R-1", "[service] MINOR 3 portalDesk เรียกถังอ่านครั้งเดียว: ถังสมาชิก +1 และถังบัญชี +1 ต่อคำขอ (ไม่ใช่ +2/+3 จากแกน home/alerts)", async () => {
    needP("portalDesk"); needFx(); const km = `agency:portal:read:${tA}:${AGY.KA.acc}:${AGY.KA.u.adm.memberId}`, ka = `agency:portal:read:${tA}:${AGY.KA.acc}`;
    const c = async (k0: string) => num((await q<Rec>(`SELECT count FROM "ChatRateBucket" WHERE key = $1`, [k0]))[0]?.count ?? 0);
    await pin("portalDesk", "KA", {}, "adm"); const m0 = await c(km), a0 = await c(ka); ok((await keep(() => pin("portalDesk", "KA", {}, "adm"))).ok === true, "desk"); eq([await c(km) - m0, await c(ka) - a0], [1, 1], "ถัง");
  });
  await st("R-2", "[service] ถังอ่านสมาชิกเต็ม (KZ) ⇒ portalDesk · portalTable · portalStatements · portalStatement · portalPay · portalQuota = RATE_LIMITED{retryAfterSec>0}", async () => {
    needP(...NEW_FNS); needFx(); await bucketAt(`agency:portal:read:${tA}:${AGY.KZ.acc}:${AGY.KZ.u.own.memberId}`, 600); const bad: string[] = [];
    for (const [fn, inp] of [["portalDesk", {}], ["portalTable", RANGE], ["portalStatements", {}], ["portalStatement", { code: "ST-NONE-1" }], ["portalPay", {}], ["portalQuota", {}]] as [NewFn, Rec][]) { const r = await keep(() => pin(fn, "KZ", inp)); if (r.code !== "RATE_LIMITED" || !(num(r.retryAfterSec ?? R(r.details).retryAfterSec) > 0)) bad.push(`${fn}: ${fmt(r).slice(0, 80)}`); }
    eq(bad, [], "ถังอ่าน");
  });
  await st("R-3", "[service] [ชั่วคราว: OC-5] งบคิวรี §2.8 (หัก ฐาน KZ ที่ถังเต็ม): portalDesk ≤ 45 · portalTable ≤ 7/หน้า · portalStatements ≤ 8 · portalStatement ≤ 10 · portalPay ≤ 10 · portalQuota ≤ 4 · หน้า 20 แถว = หน้าน้อยแถว (ไม่มีต่อแถว)", async () => {
    needP(...NEW_FNS); needFx(); ok(!APP_POOL_ERR, APP_POOL_ERR); await bucketAt(`agency:portal:read:${tA}:${AGY.KZ.acc}:${AGY.KZ.u.own.memberId}`, 600); const bad: string[] = []; const got: string[] = [];
    for (const [fn, inp, cap] of [["portalDesk", {}, 45], ["portalTable", RANGE, 7], ["portalStatements", {}, 8], ["portalStatement", { code: STC.KA2 }, 10], ["portalPay", {}, 10], ["portalQuota", {}, 4]] as [NewFn, Rec, number][]) {
      await bucketAt(`agency:portal:read:${tA}:${AGY.KZ.acc}:${AGY.KZ.u.own.memberId}`, 600); const base = await keep(() => qcount(() => pin(fn, "KZ", inp))); const full = await qcount(() => pin(fn, "KA", inp)); got.push(`${fn} ${full.n}−${base.n}`);
      if (full.r.ok !== true || full.n - base.n > cap - 1) bad.push(`${fn}: ${full.n} − ${base.n} > ${cap - 1} (${fmt(full.r).slice(0, 60)})`);
    }
    const a = await qcount(() => pin("portalTable", "KA", RANGE)), b = await qcount(() => pin("portalTable", "KA", { ...RANGE, status: "CANCELLED" })); if (a.n !== b.n) bad.push(`ตาราง 20 แถว ${a.n} ≠ น้อยแถว ${b.n}`);
    INFO.push(`R-3: ${got.join(" · ")}`); eq(bad, [], "งบคิวรี");
  });
  await st("R-4", "[service] portalDesk งบคิวรีคงที่: KBIG (20,000 การจอง) = KQ (1 การจอง) ทุกคิวรี · ค่าสูงสุดของ KA 5 ครั้ง ≤ 900 มิลลิวิ (อุ่น 1 · ไม่เกิน 2 ชุด) [ชั่วคราว: เครื่อง QC]", async () => {
    needP("portalDesk"); needFx(); const big = await qcount(() => pin("portalDesk", "KBIG")), small = await qcount(() => pin("portalDesk", "KQ")); ok(big.r.ok === true && small.r.ok === true, "desk");
    // ORACLE-EDIT A2.4 b-จอ r1 (ผู้คุมอนุมัติ 22 ธ.ค.): อุ่น 1 ครั้งก่อนวัด · วัดชุดละ 5 ครั้ง ไม่เกิน 2 ชุด ผ่านเมื่อมีชุดใดค่าสูงสุด ≤ 900 (เกณฑ์เดิม) — เดิมวัดชุดเดียวไม่อุ่น แดงตามโหลดเครื่อง
    await pin("portalDesk", "KA"); const sets: number[][] = [];
    while (sets.length < 2 && !sets.some((m) => m[4]! <= 900)) { const ms: number[] = []; for (let i = 0; i < 5; i++) { const t0 = performance.now(); await pin("portalDesk", "KA"); ms.push(performance.now() - t0); } sets.push(ms.sort((x, y) => x - y)); }
    const times = sets.map((m) => m.map((x) => Math.round(x)).join("/")).join(" | ");
    INFO.push(`R-4: desk คิวรี KBIG ${big.n} · KQ ${small.n} · KA เวลา ${times} มิลลิวิ`); eq([big.n, sets.some((m) => m[4]! <= 900)], [small.n, true], `คงที่/เวลา (${sets.length} ชุด: ${times})`);
  });
  await st("R-5", "[service] ตัวอ่านไม่เขียนฐาน: desk/table/statements/statement/pay(ทั้งสองแบบ)/quota × 4 บทบาท ⇒ ลายนิ้วมือ TripBooking · AgentStatement · AgentLedgerEntry · AgentBalance · AgentAllotment · TripHold · AuditLog · OutboxEvent ไม่เปลี่ยน · ตัวควบคุม: ส่งออก 1 ครั้งเปลี่ยน (audit)", async () => {
    needP(...NEW_FNS); needFx(); const f0 = await fingerprint();
    for (const tag of ["own", "adm", "sal", "acct"]) for (const [fn, inp] of [["portalDesk", {}], ["portalTable", RANGE], ["portalStatements", {}], ["portalStatement", { code: STC.KA1 }], ["portalPay", {}], ["portalPay", { code: BC.pns }], ["portalQuota", {}]] as [NewFn, Rec][]) await pin(fn, "KA", inp, tag);
    const f1 = await fingerprint(); await pin("portalExport", "KA", RANGE, "sal2"); const f2 = await fingerprint(); eq([f1 === f0, f2 !== f1], [true, true], "ลายนิ้วมือ");
  });
  await st("R-6", "[service] MINOR 10 ฟิกซ์เจอร์ 20,000 การจอง (KBIG · ดัชนี agentAccountId+createdAt): ตาราง/ส่งออกตอบได้ (ok) · จดเวลา/คิวรี (ข้อมูล · ไม่กักใบ)", async () => {
    needP("portalTable", "portalExport", "portalDesk"); needFx(); const out: string[] = [];
    for (const [fn, inp] of [["portalTable", RANGE], ["portalExport", RANGE], ["portalDesk", {}]] as [NewFn, Rec][]) { const t0 = performance.now(); const r = await qcount(() => pin(fn, "KBIG", inp)); ok(r.r.ok === true, `${fn}: ${fmt(r.r).slice(0, 100)}`); out.push(`${fn} ${Math.round(performance.now() - t0)} มิลลิวิ/${r.n} คิวรี`); }
    INFO.push(`R-6 (20,000 การจอง): ${out.join(" · ")}`);
  });

  if (INFO.length) for (const x of INFO) console.log(`  ℹ️ ${x}`);
  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try {
    const left = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]))[0]?.n ?? -1;
    console.log(`  🧹 หลังลบ: ร้านชั่วคราวค้าง ${left}`);
  } catch { /* */ }
  try { const g = globalThis as unknown as { prisma?: { $disconnect?: () => Promise<void> } }; await g.prisma?.$disconnect?.(); } catch { /* */ }
  await pool.end().catch(() => undefined); await appPool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS A2.3a · พอร์ทัลเอเจนซี่จอใหญ่ (บริการอ่าน) =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · พัง ${by("FAIL").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}${PROVISIONAL.length ? `\n[ชั่วคราว]: ${PROVISIONAL.join(", ")}` : ""}`);
if (by("FAIL").length) console.log(`พัง: ${by("FAIL").join(", ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: [...by("FAIL"), ...by("NOTBUILT")], broken: by("FAIL"), skipped: [], provisional: PROVISIONAL, groups: groupsOut })}`);
process.exit(exitCode);
