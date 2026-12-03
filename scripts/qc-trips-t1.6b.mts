// QC — TRIPS T1.6b1 · ร้านยกเลิกรอบ: งานเลยเส้นตาย (runDepartureCancelDefault) + เงิน · ถอนคำขอเพื่อย้ายรอบ (OQ99) · การ์ด/ลิ้นชักของร้าน [b1]
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · 3 ธ.ค. 2569) — builder ห้ามแก้ไฟล์นี้ (แย้ง = ledger/wo-notes/trips-T1.6b1.md · ORACLE-EDIT เฉพาะผู้คุม)
// ใบสั่ง: ledger/trips-briefs/T1.6b.md รอบ 1 (มติผู้คุมรอบ 1 ท้ายใบชนะ) · ขอบเขตไฟล์นี้ = ทุกข้อที่ติด [b1] · [b2] (หน้าลูกค้า · J2–J5) ไม่อยู่ที่นี่
// มติที่ผูก: T1.6 N1–N14 C10–C14 F1–F6 H1–H8 J1–J7 a2-1…a2-7 · เจ้าของ 3 ธ.ค.: OQ96 OQ97 OQ98ก OQ99 OQ100
// 🔴 ไฟล์แยกจาก qc-trips-t1.6.mts ตามคำสั่งผู้คุม (ใบบรรทัด 8 ให้รวมเป็นกลุ่ม JB/WM/RC2 ใน t1.6 — ดู wo-notes A0) · ไม่แตะข้อสอบอื่นในรอบนี้
//
// กลุ่ม: PC ตัวควบคุม (เขียวก่อนมีงาน) · S ไฟล์/ขอบเขต/โค้ด · P บริสุทธิ์ · JB งาน (§1 §2) · RC2 การ์ด/กระทบยอด (§6.2) · WM ถอนเพื่อย้าย (§4 §6.1) · PM สิทธิ์ (§8.3) · AU audit/อีเวนต์/PDPA (§8.4)
// 🔴 สัญญาที่ข้อสอบตรึง (ใบ §8.2 · ที่ใบไม่ระบุ = ค่าชั่วคราวของผู้เขียนข้อสอบ ดู wo-notes):
//   · runDepartureCancelDefault(now, { tenantIds?, signal?, deadline?, perTenant? }) ⇒ { refunds, refundsAwaitingApproval, noMoney, raced, held: {AGENCY_HELD,CURRENCY,OPEN_REFUND,COOLING,CAP,ANOMALY}, failed: {tenantId,unitId,code,count}[], more } · ไม่ throw
//   · defaultRefundKeyOf(b, d, n) = `refund:${b}:sys:trips.departureCancelDefault:${d}:g${n}` · DEFAULT_GEN_CAP = 3 · DEFAULT_COOLDOWN_MS = 86_400_000 (facade trips)
//   · depCancelReconOf(rows) ⇒ { heldSatang, refundedSatang, refundingSatang, awaitingApprovalSatang, toTransferSatang, movedSatang, waitingSatang }
//       รูปแถว (ใบไม่ระบุ · ชั่วคราว A6): { choice, heldSatang (paid − refunded ตอนนี้), request: { status, amountSatang } | null, movedSatang (MOVED: ค่า ณ ตอนย้าย · อื่น 0) }
//   · DepartureCancelVM.status + systemRefund systemClosed notFiled{AGENCY_HELD,CURRENCY,OPEN_REFUND,CAP,ANOMALY} cooling recon(ผลของ depCancelReconOf) · BookingCancelChoiceVM + by canWithdrawForMove coolingUntil
//   · defaultEligibleSql + defaultResolveOne ส่งออกจาก cancel-departure.ts · ลงทะเบียน minute-jobs "trips.departureCancelDefault" ทุก 15 นาที
// 🔴 นาฬิกา: งาน/บริการได้ now ที่ฉีด (ปี 2027) · withdraw/decide/outcomePending เขียน updatedAt ด้วยนาฬิกาฐาน (refund.ts · ใบ §1.2) ⇒ ข้อสอบตั้ง updatedAt ด้วย SQL (แบบ a2-2 C7)
// 🔴 แถวทดสอบอยู่ใต้ร้านชั่วคราว slug `trips-t16b-*` (ผู้ใช้ `trips-t16b-*@shark.local`) — ลบใน finally + กวาดค้างตอนเริ่ม + ตรวจหลังลบ · ร้าน seed ไม่แตะ · งานรันด้วย tenantIds ของร้านชั่วคราวเสมอ
// 🔴 "แถวตรง" (ระบบวันนี้สร้างไม่ได้/ช้าเกิน): การจองเอเจนซี่ (A1.4) · งวด OVERDUE ของ e2 · สำเนาการจอง (JB-4 121 แถว · JB-11 250 แถว) · สกุลเงิน/คำขอ/รุ่นของแถวข้าม · ใบรับ rcv:late: · ใบรับเกินยอดขาย · ผู้จองถูกลบ · trigger ฉีดความล้ม (JB-13)
// JSON_SUMMARY.notBuilt = ข้อที่แดงเพราะ b1 ยังไม่สร้าง (ไม่มี runDepartureCancelDefault / ช่อง VM / testid / ข้อความ) · broken = แดงด้วยเหตุอื่น (ฟิกซ์เจอร์/ข้อสอบ/โค้ดผิดจริง)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-t1.6b.mts   (ห้าม timeout ครอบ · ห้าม kill กลางคัน)
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import { createRequire } from "node:module";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { t16bBaseOf, t16bControlOk, t16bScopeProblems, fromT16bLane, T16B_FILES } from "./trips-lane-t16b.mjs";
import { t16a2ControlOk, fromT16a2Lane } from "./trips-lane-t16a2.mjs";
import * as FX from "./trips-fixture.mjs";

const LABEL = "qc-trips-t1.6b";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
(globalThis as unknown as Record<string, unknown>).AsyncLocalStorage ??= (await import("node:async_hooks")).AsyncLocalStorage;

// ═══════════════ ตัวนับ SQL จริง (ก่อน import @/lib/core/db) ═══════════════
let sqlFull: { query: string; params: string }[] = [];
let counting = false;
const qcPrisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }), log: [{ emit: "event", level: "query" }], transactionOptions: { timeout: 30_000, maxWait: 10_000 } });
(qcPrisma as unknown as { $on: (e: string, cb: (ev: { query: string; params?: string }) => void) => void }).$on("query", (ev) => { if (counting) sqlFull.push({ query: ev.query, params: String(ev.params ?? "") }); });
(globalThis as unknown as { prisma?: unknown }).prisma = qcPrisma;
const realSql = () => sqlFull.filter((s) => !/^\s*(BEGIN|COMMIT|ROLLBACK|DEALLOCATE|SET|SAVEPOINT|RELEASE)\b/i.test(s.query));

// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "SKIP";
type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
/** ข้อแดงเพราะ b1 ยังไม่สร้าง — แยกจากข้อสอบพัง/ฟิกซ์เจอร์ผิดใน JSON_SUMMARY.notBuilt */
class NotBuilt extends AssertFail {}
const notBuiltIds: string[] = [];
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 320); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${res !== "PASS" && why ? ` — ${why}` : ""}`);
};
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  try { await fn(); record(id, name, "PASS", ""); } catch (e) { if (e instanceof NotBuilt) notBuiltIds.push(id); record(id, name, "FAIL", e instanceof NotBuilt ? `ยังไม่สร้าง (b1) — ${e.message}` : e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`); }
};
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.replace(/-\d+$/, "") === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length}`); };
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const num = (v: unknown): number => Number(v);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const git = (args: string[]) => { try { return execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } };
/** ก้อนประกาศระดับบนสุดของชื่อนี้ (function/const/arrow · ถึงประกาศระดับบนสุดถัดไป) — ใช้กับโค้ดที่ตัดคอมเมนต์แล้ว */
const fnBody = (src: string, name: string): string => {
  const i = src.search(new RegExp(`(^|\\n)(export\\s+)?((async\\s+)?function\\s+${name}\\b|(const|let)\\s+${name}\\b)`)); if (i < 0) return "";
  const rest = src.slice(i + 1); const j = rest.search(/\n(export\s|async\s+function\s|function\s|const\s|let\s|type\s|class\s)/);
  return j < 0 ? src.slice(i) : src.slice(i, i + 1 + j);
};
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const rid = (p: string) => `t16bqc_${p}_${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const SLUG = "trips-t16b-";
const EMAIL_PREFIX = "trips-t16b-";
const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR;
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const addMs = (d: Date | string, ms: number) => new Date(new Date(d).getTime() + ms);
const isoOf = (v: unknown): string => (v instanceof Date ? v.toISOString() : typeof v === "string" ? new Date(v).toISOString() : String(v));
const halfUp = (a: number, b: number, c: number): number => { const n = BigInt(a) * BigInt(b), d = BigInt(c); return Number((BigInt(2) * n + d) / (BigInt(2) * d)); };
const THAI = /[฀-๿]/;
const baht = (s: number) => (s / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const withTimeout = async <T,>(p: Promise<T>, ms: number, what: string): Promise<T> => {
  let t: NodeJS.Timeout | undefined;
  try { return await Promise.race([p, new Promise<T>((_, rej) => { t = setTimeout(() => rej(new AssertFail(`${what}: เกิน ${ms / 1000} วิ (deadlock/ค้าง?)`)), ms); })]); } finally { if (t) clearTimeout(t); }
};

// ═══════════════ สเปก (ใบ T1.6b §2.1 · คิดมือ) ═══════════════
const MOD = "src/lib/modules/trips/";
const SVC = MOD + "cancel-departure.ts", CORE = MOD + "cancel-departure-core.ts", JOBS = MOD + "jobs.ts", MINUTE = "src/lib/platform/minute-jobs.ts";
const COMP = "src/components/trips/DepartureCancel.tsx";
const JOB = "trips.departureCancelDefault";
const R = FX.PRODUCT_RACHA;
const ADULT = R.adultSatang, PARK = R.parkAdultSatang, ONE = ADULT + PARK; // 350,000 + 60,000 = 410,000
const NOW0 = new Date("2027-03-01T03:00:00.000Z"); // เวลาจองของฟิกซ์เจอร์ (10:00 เวลาไทย)
const NOW_C = new Date("2027-04-15T05:00:00.000Z"); // ร้านยกเลิก dB (12:00 เวลาร้าน)
const DECIDE_BY = "2027-04-17T16:59:59.999Z"; // ส. 17 เม.ย. 2570 23:59:59.999 เวลาร้าน (T22 ค่าเริ่ม 2 วัน)
const DECIDE_BY_TOKYO = "2027-04-17T14:59:59.999Z";
const NOW_J1 = new Date("2027-04-17T17:15:00.000Z"); // งานรอบ 1
const T_E12 = addMs(NOW_J1, HOUR); // สลิป e12 หลังงาน
const NOW_W = addMs(NOW_J1, 2 * HOUR); // ร้านถอน e9 เพื่อย้าย
const DEP_TRIP2 = halfUp(2 * ADULT, 30, 100); // 210,000 (มัดจำ TRIP_ONLY 2 ผู้ใหญ่)
const DEP_ALL1 = halfUp(ONE, 30, 100); // 123,000 (มัดจำ ALL_LINES 1 ผู้ใหญ่ · pt 18,000)
const SLIP = 50_000, PT_SLIP = 7_317; // pt ของสลิป 50,000 (ตามสัดส่วนของ ALL_LINES · ตรึงแล้วใน qc-trips-t1.6 P-3)
const E4_TOTAL = DEP_ALL1 + SLIP, E4_PT = 18_000 + PT_SLIP; // 173,000 · 25,317
const AGENCY_E8 = 100_000;
const HELD_AT_CANCEL = ONE + DEP_TRIP2 + 0 + DEP_ALL1 + ONE + ONE + 0 + AGENCY_E8 + ONE + DEP_ALL1; // 2,196,000
const HELD_ALL = HELD_AT_CANCEL + 2 * SLIP; // 2,296,000
const RECON = { heldSatang: HELD_ALL, refundedSatang: ONE, refundingSatang: ONE + DEP_TRIP2 + E4_TOTAL + ONE + E4_TOTAL, awaitingApprovalSatang: 2 * E4_TOTAL, toTransferSatang: ONE + DEP_TRIP2 + ONE, movedSatang: ONE, waitingSatang: AGENCY_E8 };
const HELD_KEYS = ["AGENCY_HELD", "CURRENCY", "OPEN_REFUND", "COOLING", "CAP", "ANOMALY"] as const;
const NOTFILED_KEYS = ["AGENCY_HELD", "CURRENCY", "OPEN_REFUND", "CAP", "ANOMALY"] as const;
const OPEN_REQ = ["REQUESTED", "QUOTED", "APPROVED", "EXECUTING", "FAILED"];
const SOLD_ST = ["CONFIRMED", "PART_PAID", "PAID", "TRAVELLED", "NO_SHOW"];
const keyOf = (b: string, d: string, n: number) => `refund:${b}:sys:${JOB}:${d}:g${n}`;
const prefixOf = (b: string, d: string) => `refund:${b}:sys:${JOB}:${d}:`;
const WITHDRAW_REASON = "ถอนเพื่อย้ายรอบตามที่ลูกค้าแจ้ง";
const MV_NOTE = "ลูกค้ายินยอมย้ายวันทางโทรศัพท์ ทดสอบ b1";
const JB12_SQL_CAP = 90;
const RAW_CODES = ["SYSTEM_DEFAULT", "AGENCY_HELD", "AGENCY_MONEY_HELD", "OPEN_REFUND", "COOLING", "ANOMALY", "CURRENCY", "DEPARTURE_CANCEL", "PENDING", "REFUND_100", "MOVE_DATE"];

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 30 });
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => (await pool.query<T>(sql, params)).rows;
type ColRow = { column_name: string; data_type: string; udt_name: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (table: string) => {
  if (!colCache.has(table)) colCache.set(table, await q<ColRow>(`SELECT column_name, data_type, udt_name, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [table]));
  return colCache.get(table) ?? [];
};
const needTable = async (t: string) => { if ((await cols(t)).length === 0) throw new AssertFail(`ยังไม่มีตาราง ${t}`); };
const checkLits = async (table: string, col: string): Promise<string[]> => {
  const rows = await q<{ def: string }>(`SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace WHERE c.contype = 'c' AND n.nspname = current_schema() AND t.relname = $1`, [table]);
  for (const r of rows) if (r.def.includes(`"${col}"`) || new RegExp(`\\b${col}\\b`).test(r.def)) { const l = [...r.def.matchAll(/'((?:[^']|'')*)'::/g)].map((m) => m[1] ?? ""); if (l.length) return l; }
  return [];
};
async function insertRow(table: string, vals: Rec): Promise<string> {
  await needTable(table);
  const v: Rec = { ...vals };
  const names = new Set((await cols(table)).map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of await cols(table)) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    if (t === "text" || t.startsWith("character")) { const l = await checkLits(table, c.column_name); v[c.column_name] = l[0] ?? `qc${hex(4)}`; continue; }
    if (t === "USER-DEFINED") { v[c.column_name] = (await q<{ l: string }>(`SELECT e.enumlabel AS l FROM pg_enum e JOIN pg_type ty ON ty.oid = e.enumtypid WHERE ty.typname = $1 ORDER BY e.enumsortorder LIMIT 1`, [c.udt_name]))[0]?.l ?? null; continue; }
    v[c.column_name] = ["integer", "bigint", "numeric", "double precision", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? "2027-01-01 00:00:00" : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => v[k]));
  return String(v.id ?? "");
}
/** สำเนาแถว (แถวตรง): INSERT … SELECT จากแถวต้นแบบ × n · over = นิพจน์ SQL ต่อคอลัมน์ (s = แถวต้นแบบ · g = ลำดับ 1…n) */
async function cloneInsert(table: string, whereCol: string, whereVal: string, n: number, over: Record<string, string>) {
  const cs = (await cols(table)).map((c) => c.column_name);
  await pool.query(`INSERT INTO "${table}" (${cs.map((c) => `"${c}"`).join(", ")}) SELECT ${cs.map((c) => over[c] ?? `s."${c}"`).join(", ")} FROM "${table}" s CROSS JOIN generate_series(1, $2::int) g WHERE s."${whereCol}" = $1`, [whereVal, n]);
}

// ═══════════════ ร้านชั่วคราว + กวาด ═══════════════
async function tablesWithTenant(): Promise<string[]> {
  const rows = await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`);
  return rows.map((r) => r.t).filter((t) => t !== "Tenant");
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  let pending = await tablesWithTenant();
  for (let pass = 0; pass < 16 && pending.length; pass++) {
    const next: string[] = [];
    for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } }
    pending = next;
  }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  try {
    const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
    if (!us.length) return;
    for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* ไม่มีคอลัมน์ */ } }
    await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]);
  } catch (e) { console.log(`  ⚠️ ลบ user: ${errMsg(e)}`); }
}
const TRIGGER_FN = `t16bqc_fail_${STAMP.replace(/[^a-z0-9]/g, "")}`;
async function dropTrigger() {
  for (const n of [TRIGGER_FN, `${TRIGGER_FN}_m3`, `${TRIGGER_FN}_m7`]) { // ORACLE-EDIT รอบ 1: trigger ของ MR-3 MR-7
    await pool.query(`DROP TRIGGER IF EXISTS ${n} ON "TripDepartureCancelOutcome"`).catch(() => undefined);
    await pool.query(`DROP FUNCTION IF EXISTS ${n}()`).catch(() => undefined);
  }
}
const tenantIds: string[] = [];
const RUN_START = new Date();
let cleanupReport = "ยังไม่ตรวจ";

// ═══════════════ main ═══════════════
let exitCode = 1;
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers();
    for (const r of await q<{ f: string }>(`SELECT tgname AS f FROM pg_trigger WHERE tgname LIKE 't16bqc_fail_%'`)) { await pool.query(`DROP TRIGGER IF EXISTS ${r.f} ON "TripDepartureCancelOutcome"`).catch(() => undefined); await pool.query(`DROP FUNCTION IF EXISTS ${r.f}()`).catch(() => undefined); }
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  // ORACLE-EDIT รอบ 1 (MR-1 · มติรอบ 3 M1): fileFullRefundInTx ไม่ได้ส่งออกและผู้เรียกจริงทั้ง 3 จุดสร้างผู้กระทำได้แค่ STAFF/งานนี้/lateMoney ⇒ "file-level import":
  //   ดักตัวคอมไพล์ CJS ของ tsx (Module.prototype._compile) เฉพาะไฟล์ cancel-departure.ts แล้วต่อท้ายบรรทัดส่งออกตัวแปรในไฟล์ (fileFullRefundInTx txOf lockOutcomeTx) — ไม่แก้ไฟล์ใด ๆ · พฤติกรรมเดิมทุกบิต
  //   ต้องติดตั้งก่อน import โมดูล trips ครั้งแรก · หาไม่เจอ ⇒ MR-1 แดง (ไม่เงียบ)
  const QC_SVC_FILE = join(ROOT, SVC);
  let qcExposed = false;
  { const Mod = (await import("node:module")).default as unknown as { prototype: { _compile: (c: string, f: string) => unknown } }; const orig = Mod.prototype._compile;
    Mod.prototype._compile = function (code: string, filename: string) {
      if (filename === QC_SVC_FILE) { const sm = code.lastIndexOf("//# sourceMappingURL"); const end = code.lastIndexOf("})()", sm < 0 ? code.length : sm); if (end > 0) { code = `${code.slice(0, end)};module.exports.__qcT16b = { fileFullRefundInTx, txOf, lockOutcomeTx };\n${code.slice(end)}`; qcExposed = true; } }
      return orig.call(this, code, filename);
    }; }
  const TRI = await tryImport("@/lib/modules/trips");
  const TR = TRI.mod;
  const CDI = await tryImport("@/lib/modules/trips/cancel-departure");
  const SETI = await tryImport("@/lib/core/settings");
  const LEVELS = await tryImport("@/lib/staff/levels");
  const MACT = await tryImport("@/lib/modules/trips/money-actions");
  const B1 = typeof TR?.runDepartureCancelDefault === "function";
  console.log(`  ℹ️ b1 ${B1 ? "สร้างแล้ว (facade มี runDepartureCancelDefault)" : "ยังไม่สร้าง — ข้อที่ต้องใช้งาน/ช่องใหม่จะแดงแบบ notBuilt"}`);
  const nb = (why: string): never => { throw new NotBuilt(why); };
  /** เงื่อนไขของสิ่งที่ b1 ต้องสร้าง: b1 ยังไม่สร้าง ⇒ notBuilt · สร้างแล้ว ⇒ แดงจริง */
  const need = (cond: unknown, why: string) => { if (!cond) { if (!B1) nb(why); throw new AssertFail(why); } };
  const needJob = () => { if (!B1) nb(`facade trips ยังไม่มี runDepartureCancelDefault (${TRI.err.slice(0, 80)})`); };
  const needTrips = (): Rec => { if (!TR) throw new AssertFail(`ยังไม่มีโมดูล trips (${TRI.err.slice(0, 120)})`); return TR; };
  const fn = (name: string): AnyFn => { const f = needTrips()[name]; if (typeof f !== "function") throw new AssertFail(`facade trips ไม่มี ${name}`); return f as AnyFn; };
  const call = async (name: string, ...a: unknown[]): Promise<Rec> => { const f = fn(name); try { return asRec(await f(...a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const V = (r: Rec, what: string): Rec => { ok(r.ok === true, `${what}: ${fmt(r)}`); return asRec(r.value) ?? r; };
  const tags = (r: Rec): string[] => [String(r.code ?? ""), String(asRec(r.details)?.reason ?? ""), String(r.reason ?? "")];
  const S = (name: string): AnyFn => { const f = SETI.mod?.[name]; if (typeof f !== "function") throw new AssertFail(`settings ยังไม่มี ${name} (${SETI.err.slice(0, 80)})`); return f as AnyFn; };
  const flat = (o: Rec, p = ""): Record<string, string> => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => (asRec(v) ? Object.entries(flat(asRec(v) ?? {}, `${p}${k}.`)) : [[`${p}${k}`, String(v)]])));
  const parseJson = (s: string): Rec => { try { return asRec(JSON.parse(s)) ?? {}; } catch { return {}; } };
  const th = parseJson(read("src/messages/th/trips.json")), en = parseJson(read("src/messages/en/trips.json"));
  const fth = flat(th), fen = flat(en);

  // ═══════════════ PC-1 คิดมือ (ก่อนตั้งร้าน) ═══════════════
  console.log("\n── PC: ตัวควบคุม ──");
  await st("PC-1", "[บริสุทธิ์] คิดมือ §2.1: ถือ ณ ยกเลิก 2,196,000 · + สลิป e4 e12 = 2,296,000 = คืนแล้ว 410,000 + กำลังคืน 1,376,000 (รออนุมัติ 346,000 · ต้องโอน 1,030,000) + ย้าย 410,000 + ยังรอ 100,000 · e4/e12 หลังสลิป 173,000 (pt 25,317 · nonPt 147,683) · ที่นั่ง dB 12 → 10 → 7 · เส้นตาย = สิ้นวัน 17 เม.ย. เวลาไทย (โตเกียว 2027-04-17T14:59:59.999Z)", () => {
    eq([DEP_TRIP2, DEP_ALL1, halfUp(DEP_ALL1, PARK, ONE), E4_TOTAL, E4_PT, E4_TOTAL - E4_PT], [210_000, 123_000, 18_000, 173_000, 25_317, 147_683], "ยอดต่อการจอง");
    eq([HELD_AT_CANCEL, HELD_ALL], [2_196_000, 2_296_000], "ถือ");
    eq(RECON, { heldSatang: 2_296_000, refundedSatang: 410_000, refundingSatang: 1_376_000, awaitingApprovalSatang: 346_000, toTransferSatang: 1_030_000, movedSatang: 410_000, waitingSatang: 100_000 }, "กระทบยอด");
    eq([RECON.refundedSatang + RECON.refundingSatang + RECON.movedSatang + RECON.waitingSatang, RECON.awaitingApprovalSatang + RECON.toTransferSatang], [HELD_ALL, RECON.refundingSatang], "สมการ");
    eq([1 + 2 + 1 + 1 + 1 + 1 + 2 + 1 + 1 + 1, 12 - 1 - 1, 10 - 1 - 2, 1 + 2 + 1 + 1 + 1 + 1], [12, 10, 7, 7], "ที่นั่ง");
    const ymd = (d: Date, tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    eq([ymd(NOW_C, "Asia/Bangkok"), ymd(new Date(DECIDE_BY), "Asia/Bangkok"), ymd(addMs(DECIDE_BY, 1), "Asia/Bangkok"), ymd(new Date(DECIDE_BY_TOKYO), "Asia/Tokyo"), ymd(addMs(DECIDE_BY_TOKYO, 1), "Asia/Tokyo")], ["2027-04-15", "2027-04-17", "2027-04-18", "2027-04-17", "2027-04-18"], "เส้นตาย");
    eq([keyOf("b", "d", 0), prefixOf("b", "d") + "g" < prefixOf("b", "d") + "h", (prefixOf("b", "d") + "g9") < (prefixOf("b", "d") + "h")], ["refund:b:sys:trips.departureCancelDefault:d:g0", true, true], "ช่วงคีย์ (C.UTF-8)");
  });

  // ═══════════════ ตั้งร้าน ═══════════════
  type Shop = { tag: string; t: string; u: string; slug: string; shopSlug: string; owner: string; prod: string; tz: string };
  type Bk = { key: string; id: string; code: string; dep: string; shop: Shop; phone: string; payable: number };
  const U: Record<string, { userId: string; tenantId: string; membershipId: string }> = {};
  const PRD: Record<string, { id: string; opt: string; unit: string; tenant: string; pt: Record<string, string> }> = {};
  const SH: Record<string, Shop> = {};
  const DEP: Record<string, string> = {};
  const BK: Record<string, Bk> = {};
  const REQ: Record<string, string> = {};
  const fxErr: Record<string, string> = {};
  let setupErr = "", seq = 0, bkN = 0;
  const mkUser = async (tag: string, tenantId: string, role: string, unitAccess: string[], perms: string[] | Record<string, boolean>) => {
    const id = rid(`u${tag}`), mb = rid(`mb${tag}`);
    await insertRow("User", { id, email: `${EMAIL_PREFIX}${tag.toLowerCase()}-${STAMP}@shark.local`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() });
    const pm = Array.isArray(perms) ? Object.fromEntries(perms.map((p) => [p, true])) : perms;
    await insertRow("Membership", { id: mb, userId: id, tenantId, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(pm), acceptedAt: new Date(), updatedAt: new Date() });
    U[tag] = { userId: id, tenantId, membershipId: mb };
  };
  const setV = async (tenantId: string, who: string, changes: Rec[]) => {
    const r = asRec(await S("setSettings")({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U[who]?.userId }, { tenantId }, changes, { ackLegalWarn: true })) ?? {};
    ok(r.ok === true, `setSettings: ${fmt(r)}`);
  };
  const unitSet = (unit: string, key: string, value: unknown): Rec => ({ key, scope: "UNIT", scopeId: unit, value });
  const VATREG = { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 };
  const mkProd = async (key: string, tenantId: string, unitId: string) => {
    const id = rid(`p${key}`), o = rid(`o${key}`);
    await insertRow("TripProduct", { id, tenantId, unitId, slug: `t16bqc-${key}-${STAMP}`.toLowerCase().replace(/[^a-z0-9-]/g, ""), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทดสอบ ${key}`, en: `Test ${key}` }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, updatedAt: new Date() });
    await insertRow("TripOption", { id: o, tenantId, unitId, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม", en: "Join-in" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    const pt: Record<string, string> = {};
    for (const [i, code] of ["ADULT", "CHILD", "INFANT"].entries()) pt[code] = await insertRow("TripPaxType", { id: rid(`pt${code}`), tenantId, unitId, productId: id, code, label: JSON.stringify({ th: code, en: code }), countsCapacity: code !== "INFANT", active: true, sortOrder: i, updatedAt: new Date() });
    await insertRow("TripExtra", { id: rid("xpark"), tenantId, unitId, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: PARK, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE",
      name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), paxPrices: JSON.stringify({ ADULT: PARK, CHILD: R.parkChildSatang }), active: true, updatedAt: new Date() });
    for (const [code, amount] of [["ADULT", ADULT], ["INFANT", 0]] as const) await insertRow("TripPrice", { id: rid("pr"), tenantId, unitId, productId: id, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amount, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PRD[key] = { id, opt: o, unit: unitId, tenant: tenantId, pt };
  };
  const mkShop = async (tag: string, tz = "Asia/Bangkok"): Promise<Shop> => {
    const lt = tag.toLowerCase(); const t = rid(`t${lt}`), u = rid(`u${lt}`); const shopSlug = `${SLUG}${STAMP}-${lt}`, slug = `${SLUG}${lt}-${STAMP}`;
    await insertRow("Tenant", { id: t, name: `ทดสอบ T1.6b ${tag}`, slug: shopSlug, updatedAt: new Date() }); tenantIds.push(t);
    await insertRow("BusinessUnit", { id: u, tenantId: t, type: "TRIPS", name: `หน่วย ${tag}`, slug, settings: JSON.stringify({ timezone: tz }), updatedAt: new Date() });
    await mkUser(`o${tag}`, t, "OWNER", ["*"], []); await mkProd(`P${tag}`, t, u);
    await setV(t, `o${tag}`, [unitSet(u, "trips.tax.vatRegistered", VATREG), unitSet(u, "trips.pay.depositPct", 30), unitSet(u, "trips.pay.balanceDueDaysBefore", 20)]);
    const s: Shop = { tag, t, u, slug, shopSlug, owner: `o${tag}`, prod: `P${tag}`, tz }; SH[tag] = s; return s;
  };
  const shop = (tag: string): Shop => { const s = SH[tag]; if (!s) throw new AssertFail(`ไม่มีร้าน ${tag} (${setupErr || "ยังไม่ตั้ง"})`); return s; };
  const staff = (s: Shop, now: Date, who?: string): Rec => ({ tenantId: s.t, unitId: s.u, channel: "COUNTER", actor: { kind: "STAFF", userId: String(U[who ?? s.owner]?.userId ?? "x") }, now, locale: "th" });
  const tc = (tag: string): Rec => { const a = U[tag]; if (!a) throw new AssertFail(`ไม่มีผู้ใช้ชั่วคราว ${tag}`); return { tenantId: a.tenantId, actorUserId: a.userId }; };
  const mkDep = async (key: string, s: Shop, date: string, o: { prod?: string; cap?: number; hm?: string } = {}): Promise<string> => {
    const p = PRD[o.prod ?? s.prod]; if (!p) throw new AssertFail(`ไม่มีสินค้า ${o.prod ?? s.prod}`);
    const startsAt = new Date(BKK(date, o.hm ?? "08:00").getTime() + (seq++ % 600) * MIN); const id = rid(`d${key}`.toLowerCase());
    await insertRow("TripDeparture", { id, tenantId: p.tenant, unitId: p.unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 8 * HOUR), status: "OPEN", capacity: o.cap ?? 30, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    DEP[key] = id; return id;
  };
  const D = (k: string): string => { const d = DEP[k]; if (!d) throw new AssertFail(`ไม่มีรอบ ${k}`); return d; };
  const B = (k: string): Bk => { const b = BK[k]; if (!b) throw new AssertFail(`ไม่มีการจองฟิกซ์เจอร์ ${k}`); return b; };
  const mkBk = async (key: string, s: Shop, depKey: string, o: { a?: number; now?: Date; prod?: string } = {}): Promise<Bk> => {
    const p = PRD[o.prod ?? s.prod] as NonNullable<(typeof PRD)[string]>; const dep = D(depKey);
    const ctx = staff(s, o.now ?? NOW0); const lines = [{ productKind: "TRIP", unitId: s.u, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.pt.ADULT, qty: o.a ?? 1 }], extras: [] }];
    const quote = V(await call("quoteTrips", ctx, { lines }, {}), `quoteTrips ${key}`);
    bkN++; const phone = `08${String(10_000_000 + bkN * 7_919 + Number.parseInt(hex(2), 16)).slice(-8)}`;
    const r = await call("bookTripsNow", ctx, { quote: { lines }, quoteId: quote.quoteId, quoteExpiresAt: quote.expiresAt, idempotencyKey: `n${hex(6)}`, booker: { name: `ลูกค้าทดสอบ ${bkN}`, phone }, pay: { method: "PAY_LATER" } }, {});
    ok(r.ok === true, `bookTripsNow ${key}: ${fmt(r)}`); const ref = asArr(r.value)[0] ?? {};
    const row = (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [String(ref.bookingId)]))[0] ?? {};
    const b: Bk = { key, id: String(ref.bookingId), code: String(row.code ?? ""), dep, shop: s, phone, payable: num(asRec(asRec(row.policySnapshot)?.totals)?.payableSatang) };
    BK[key] = b; return b;
  };
  const bk = async (id: string): Promise<Rec> => (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};
  const dues = async (bid: string) => q<Rec>(`SELECT * FROM "TripPaymentDue" WHERE "bookingId" = $1 ORDER BY seq`, [bid]);
  const evs = async (bid: string, kind?: string) => q<Rec>(`SELECT * FROM "TripMoneyEvent" WHERE "bookingId" = $1 ${kind ? `AND kind = '${kind}'` : ""} ORDER BY "createdAt", id`, [bid]);
  const reqs = async (bid: string) => q<Rec>(`SELECT * FROM "TripRefundRequest" WHERE "bookingId" = $1 ORDER BY "createdAt", id`, [bid]);
  const flagged = async (bid: string) => q<Rec>(`SELECT * FROM "TripRefundRequest" WHERE "bookingId" = $1 AND computed->>'path' = 'DEPARTURE_CANCEL' ORDER BY "createdAt", id`, [bid]);
  const openFlagged = async (bid: string) => (await flagged(bid)).filter((r) => OPEN_REQ.includes(String(r.status)));
  const jobReqs = async (bid: string, dep: string) => q<Rec>(`SELECT * FROM "TripRefundRequest" WHERE "bookingId" = $1 AND "idempotencyKey" >= $2 AND "idempotencyKey" < $3 ORDER BY "idempotencyKey"`, [bid, prefixOf(bid, dep) + "g", prefixOf(bid, dep) + "h"]);
  const reqRow = async (id: string): Promise<Rec> => (await q<Rec>(`SELECT * FROM "TripRefundRequest" WHERE id = $1`, [id]))[0] ?? {};
  const depRow = async (id: string): Promise<Rec> => (await q<Rec>(`SELECT * FROM "TripDeparture" WHERE id = $1`, [id]))[0] ?? {};
  const outOf = async (b: Bk | string, dep?: string): Promise<Rec> => { const id = typeof b === "string" ? b : b.id; const d = dep ?? (typeof b === "string" ? "" : b.dep); return (await q<Rec>(`SELECT * FROM "TripDepartureCancelOutcome" WHERE "bookingId" = $1 AND "departureId" = $2`, [id, d]))[0] ?? {}; };
  const outbox = async (type: string, tenantId: string) => q<{ payload: Rec; idempotencyKey: string; createdAt: Date; type: string }>(`SELECT payload, "idempotencyKey", "createdAt", type FROM "OutboxEvent" WHERE "tenantId" = $1 AND type = $2 ORDER BY "createdAt", id`, [tenantId, type]).catch(() => []);
  const audits = async (action: string, tenantId: string) => q<Rec>(`SELECT * FROM "AuditLog" WHERE "tenantId" = $1 AND action = $2 ORDER BY "createdAt", id`, [tenantId, action]);
  const choiceAudits = async (b: Bk) => (await audits("trips.booking.cancel_choice", b.shop.t)).filter((a) => a.targetId === b.id);
  const madeEvts = async (b: Bk) => (await outbox("trips.booking.cancel_choice_made", b.shop.t)).filter((e) => asRec(e.payload)?.bookingId === b.id);
  const pay = async (b: Bk, amount: number, now: Date) => call("recordTripPayment", staff(b.shop, now), { bookingId: b.id, amountSatang: amount, tender: "PROMPTPAY", idempotencyKey: `p${hex(6)}`, reference: `QCREF${hex(4)}` });
  const payOk = async (b: Bk, amount: number, now = addMs(NOW0, MIN)) => V(await pay(b, amount, now), `recordTripPayment ${b.key}`);
  const payDeposit = async (b: Bk) => payOk(b, num((await dues(b.id))[0]?.amountSatang));
  const cancelDep = async (s: Shop, depKey: string, confirm: number, now = NOW_C) => V(await call("cancelDepartureWithBookings", tc(s.owner), { unitId: s.u, departureId: D(depKey), expectedVersion: num((await depRow(D(depKey))).version), kind: "EXTERNAL", reason: "คลื่นลมแรง ประกาศเตือนภัย", confirmBookings: confirm, idempotencyKey: `cd${hex(6)}` }, { now }), `ยกเลิก ${depKey}`);
  const resolve = async (b: Bk, choice: "REFUND" | "NO_MONEY", now: Date, who?: string) => call("resolveCancelledBooking", tc(who ?? b.shop.owner), { unitId: b.shop.u, bookingId: b.id, expectedVersion: num((await bk(b.id)).version), choice, ...(b.key.startsWith("e7") ? { reason: "เอเจนซี่แจ้งปิด" } : {}), idempotencyKey: `rs${hex(6)}` }, { now });
  const consentOf = (now: Date): Rec => ({ channel: "PHONE", at: addMs(now, -10 * MIN).toISOString(), note: MV_NOTE });
  const move = async (b: Bk, target: string, now: Date) => call("resolveCancelledBooking", tc(b.shop.owner), { unitId: b.shop.u, bookingId: b.id, expectedVersion: num((await bk(b.id)).version), choice: "MOVE", targetDepartureId: target, consent: consentOf(now), idempotencyKey: `mv${hex(6)}` }, { now });
  const execute = async (b: Bk, requestId: unknown, now: Date) => call("executeTripRefund", staff(b.shop, now), { requestId, idempotencyKey: `x${hex(6)}` });
  const reject = async (b: Bk, requestId: unknown, now: Date) => call("decideTripRefund", staff(b.shop, now), { requestId, decision: "REJECT", reason: "ทดสอบปฏิเสธ", idempotencyKey: `dj${hex(6)}` });
  const withdrawSvc = async (b: Bk, requestId: unknown, now: Date, canDecide: boolean) => call("withdrawTripRefund", staff(b.shop, now), { requestId, reason: WITHDRAW_REASON, idempotencyKey: `wd${hex(6)}` }, { canDecide });
  /** ใบ §1.2: นาฬิกาของช่วงพัก = updatedAt ที่ refund.ts เขียนด้วยนาฬิกาฐาน ⇒ ตั้งให้ตรงนาฬิกาฉีดด้วย SQL */
  const setUpdated = async (requestId: string, at: Date) => { await pool.query(`UPDATE "TripRefundRequest" SET "updatedAt" = $2 WHERE id = $1`, [requestId, at]); };
  const setAgent = async (b: Bk) => { await pool.query(`UPDATE "TripBooking" SET "collectMode" = 'AGENT', "agentAccountId" = $2, "contactRoute" = 'VIA_AGENT' WHERE id = $1`, [b.id, `t16b-agent-${STAMP}`]); };
  const seatsOf = async (bid: string) => (await q<{ n: number }>(`SELECT COALESCE(sum(qty),0)::int AS n FROM "TripBookingItem" WHERE "bookingId" = $1 AND active AND kind IN ('SEAT','BERTH')`, [bid]))[0]?.n ?? 0;
  const moneyInv = async (bid: string): Promise<string[]> => {
    const b = await bk(bid); const bad: string[] = []; const e = await evs(bid);
    const sum = (k: string) => e.filter((x) => x.kind === k).reduce((s, x) => s + num(x.amountSatang), 0);
    if (num(b.paidSatang) !== sum("RECEIVED")) bad.push(`paid ${b.paidSatang} ≠ ΣRECEIVED ${sum("RECEIVED")}`);
    if (num(b.refundedSatang) !== sum("REFUNDED")) bad.push(`refunded ${b.refundedSatang} ≠ ΣREFUNDED ${sum("REFUNDED")}`);
    return bad;
  };
  const seatInv = async (d: string, what: string) => {
    const c = await depRow(d);
    const s = (await q<{ n: number }>(`SELECT COALESCE(sum(i.qty),0)::int AS n FROM "TripBookingItem" i JOIN "TripBooking" b ON b.id = i."bookingId" LEFT JOIN "TripPaxType" p ON p.id = i."paxTypeId"
      WHERE i."departureId" = $1 AND i.active AND i.kind IN ('SEAT','BERTH') AND COALESCE(p."countsCapacity", true) AND b.status = ANY($2::text[])`, [d, SOLD_ST]))[0]?.n ?? -1;
    ok(num(c.sold) === s, `${what} ค่าคงที่ที่นั่ง: sold ${c.sold} ≠ ที่นั่งของการจองที่ขายแล้ว ${s}`);
  };
  /** สำเนาการจอง (แถวตรง · JB-4 JB-11): TripBooking + รายการ + งวด × n · ตัวนับ sold ของรอบตามจำนวนที่นั่ง */
  const cloneBookings = async (src: Bk, n: number): Promise<string[]> => {
    await cloneInsert("TripBooking", "id", src.id, n, { id: `s."id" || '_c' || g`, code: `s."code" || 'C' || g`, publicTokenHash: `md5(s."publicTokenHash" || ':' || g::text)` });
    await cloneInsert("TripBookingItem", "bookingId", src.id, n, { id: `s."id" || '_c' || g`, bookingId: `s."bookingId" || '_c' || g` });
    await cloneInsert("TripPaymentDue", "bookingId", src.id, n, { id: `s."id" || '_c' || g`, bookingId: `s."bookingId" || '_c' || g`, payTokenHash: "NULL" });
    await pool.query(`UPDATE "TripDeparture" SET sold = sold + $2 WHERE id = $1`, [src.dep, (await seatsOf(src.id)) * n]);
    return Array.from({ length: n }, (_, i) => `${src.id}_c${i + 1}`);
  };
  const runJob = async (now: Date, tids: string[], extra: Rec = {}): Promise<Rec> => {
    needJob();
    try { return asRec(await (TR?.runDepartureCancelDefault as AnyFn)(now, { tenantIds: tids, ...extra })) ?? {}; } catch (e) { throw new AssertFail(`งาน throw (§8.2 ห้าม throw): ${errMsg(e)}`); }
  };
  const heldOf = (r: Rec): Record<string, number> => { const h = asRec(r.held) ?? {}; return Object.fromEntries(HELD_KEYS.map((k) => [k, num(h[k] ?? 0)])); };
  const heldExp = (o: Partial<Record<(typeof HELD_KEYS)[number], number>>) => Object.fromEntries(HELD_KEYS.map((k) => [k, o[k] ?? 0]));
  const counts = (r: Rec) => [num(r.refunds), num(r.refundsAwaitingApproval), num(r.noMoney), num(r.raced)];
  const failedOf = (r: Rec) => asArr(r.failed);

  // ═══════════════ ฟิกซ์เจอร์ ═══════════════
  try {
    for (const t of ["TripDepartureCancelOutcome", "TripRefundRequest", "TripMoneyEvent", "TripBooking", "OutboxEvent", "AuditLog", "OpsEvent"]) await needTable(t);
    for (const tag of ["A", "W", "K", "J", "E", "C5", "C6", "C7", "C8", "C9", "D2", "X", "G", "H", "CT", "F", "M", /* ORACLE-EDIT รอบ 1: */ "N", "R2", "R3", "R4", "R6", "R7", "R13", "TZ", "CO", "O", /* ORACLE-EDIT รอบ 3: */ "QA"]) await mkShop(tag, tag === "J" ? "Asia/Tokyo" : "Asia/Bangkok");
    const w = shop("W"); const DV = "trips.departure.view", BV = "trips.booking.view";
    await mkUser("wd", w.t, "STAFF", [w.u], [DV, BV, "trips.refund.request", "trips.refund.approve", "trips.booking.edit"]); // ORACLE-EDIT รอบ 1 (มติรอบ 4 M5): ผู้ถอนเพื่อย้ายต้องย้ายได้จริง (booking.edit)
    await mkUser("wdne", w.t, "STAFF", [w.u], [DV, BV, "trips.refund.request", "trips.refund.approve"]); // WM-5: ถอน+อนุมัติได้แต่ไม่มี booking.edit ⇒ ไม่มีปุ่ม
    await mkProd("PWX", w.t, w.u); // WM-5: สินค้าที่ไม่มีรอบปลายทาง
    await mkUser("rq", w.t, "STAFF", [w.u], [DV, BV, "trips.refund.request"]);
    await mkUser("none", w.t, "STAFF", [w.u], [DV, BV]);
    const pfl = LEVELS.mod?.permissionsForLevel as AnyFn | undefined; ok(typeof pfl === "function", "ไม่มี permissionsForLevel");
    await mkUser("use", w.t, "STAFF", [w.u], (asRec(pfl?.("trips", "USE", {})) ?? {}) as Record<string, boolean>);
    await mkUser("view", w.t, "STAFF", [w.u], (asRec(pfl?.("trips", "VIEW", {})) ?? {}) as Record<string, boolean>);
    await mkProd("PWN", w.t, w.u); // T22 ไม่มี MOVE_DATE (ข้อ WM-3)
    await setV(w.t, w.owner, [{ key: "trips.cancel.shopCancelOptions", scope: "PRODUCT", scopeId: PRD.PWN?.id, value: { options: ["REFUND_100"], autoRefundAfterDays: 2 } }]);
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const fx = async (name: string, f: () => Promise<void>) => { if (setupErr) { fxErr[name] = `ตั้งร้านไม่สำเร็จ: ${setupErr}`; return; } try { await f(); } catch (e) { fxErr[name] = errMsg(e); console.log(`  ⚠️ ฟิกซ์เจอร์ ${name}: ${fxErr[name]}`); } };
  const needFx = (...names: string[]) => { ok(!setupErr, `ตั้งร้านไม่สำเร็จ: ${setupErr}`); for (const n of names) ok(!(n in fxErr), `ฟิกซ์เจอร์ ${n} ไม่สำเร็จ: ${fxErr[n]}`); };

  // ── §2.1 ร้าน A: dB (ยกเลิก NOW_C) · dT (ปลายทางย้าย) · dE (ยกเลิก NOW_J1 − 1 ชม.) · dQ (ปกติ) ──
  await fx("A", async () => {
    const a = shop("A");
    await mkDep("A.B", a, "2027-04-20"); await mkDep("A.T", a, "2027-04-21"); await mkDep("A.E", a, "2027-04-25"); await mkDep("A.Q", a, "2027-04-22");
    await payOk(await mkBk("e1", a, "A.B"), ONE);
    const e2 = await mkBk("e2", a, "A.B", { a: 2 }); await payDeposit(e2);
    await pool.query(`UPDATE "TripPaymentDue" SET status = 'OVERDUE' WHERE "bookingId" = $1 AND seq = (SELECT max(seq) FROM "TripPaymentDue" WHERE "bookingId" = $1)`, [e2.id]); // แถวตรง: งวด 2 OVERDUE (ตาราง §2.1)
    await mkBk("e3", a, "A.B");
    await payOk(await mkBk("e5", a, "A.B"), ONE); await payOk(await mkBk("e6", a, "A.B"), ONE);
    await setAgent(await mkBk("e7", a, "A.B", { a: 2 })); // แถวตรง (A1.4)
    const e8 = await mkBk("e8", a, "A.B"); await payOk(e8, AGENCY_E8); await setAgent(e8); // แถวตรง: เอเจนซี่มีเงิน ⇒ AGENCY_MONEY_HELD
    await payOk(await mkBk("e9", a, "A.B"), ONE);
    await setV(a.t, a.owner, [unitSet(a.u, "trips.pay.depositBase", "ALL_LINES")]);
    const e4 = await mkBk("e4", a, "A.B"); const e12 = await mkBk("e12", a, "A.B");
    await setV(a.t, a.owner, [unitSet(a.u, "trips.pay.depositBase", "TRIP_ONLY")]);
    await payDeposit(e4); await payDeposit(e12);
    await payOk(await mkBk("e10", a, "A.E"), ONE); await payOk(await mkBk("e11", a, "A.Q"), ONE);
    await cancelDep(a, "A.B", 10, NOW_C);
    V(await pay(e4, SLIP, addMs(NOW_C, HOUR)), "สลิป e4 หลังยกเลิก (N13)");
    V(await move(B("e5"), D("A.T"), addMs(NOW_C, 30 * MIN)), "ร้านย้าย e5 → dT");
    const r6 = V(await resolve(B("e6"), "REFUND", addMs(NOW_C, HOUR)), "ร้านคืน e6"); REQ.e6 = String(r6.refundRequestId);
    V(await execute(B("e6"), REQ.e6, addMs(NOW_C, 2 * HOUR)), "บันทึกโอนคืน e6");
    await cancelDep(a, "A.E", 1, addMs(NOW_J1, -HOUR));
  });
  // ── W ถอนเพื่อย้าย ──
  await fx("W", async () => {
    const w = shop("W");
    await mkDep("W.D", w, "2027-04-20"); await mkDep("W.T", w, "2027-04-21"); await mkDep("W.N", w, "2027-04-20", { prod: "PWN" });
    for (const k of ["w1", "w2", "w3", "w4", "w5", "w6", "w7"]) await payOk(await mkBk(k, w, "W.D"), ONE);
    await payDeposit(await mkBk("w8", w, "W.D")); await payDeposit(await mkBk("w9", w, "W.D"));
    await payOk(await mkBk("wn", w, "W.N", { prod: "PWN" }), ONE);
    await cancelDep(w, "W.D", 9); await cancelDep(w, "W.N", 1);
    const t1 = addMs(NOW_C, HOUR);
    for (const k of ["w3", "w5", "w6", "w7", "wn"]) REQ[k] = String(V(await resolve(B(k), "REFUND", t1), `ร้านคืน ${k}`).refundRequestId);
    V(await execute(B("w3"), REQ.w3, addMs(t1, HOUR)), "บันทึกโอนคืน w3");
    await setAgent(B("w6")); // แถวตรง: เอเจนซี่หลังยื่น
    V(await pay(B("w8"), SLIP, t1), "สลิป w8"); REQ.w8 = String(V(await resolve(B("w8"), "REFUND", addMs(t1, MIN)), "ร้านคืน w8 (QUOTED)").refundRequestId);
    V(await pay(B("w9"), SLIP, t1), "สลิป w9 (งานยื่น QUOTED · PM-1)");
    // ORACLE-EDIT รอบ 1 (WM-5 · มติรอบ 4 M5): สินค้า PWX มีรอบเดียว (ไม่มีรอบปลายทางที่ย้ายได้) · ร้านยื่นคืน APPROVED
    await mkDep("W.X", w, "2027-04-20", { prod: "PWX" }); await payOk(await mkBk("wx", w, "W.X", { prod: "PWX" }), ONE); await cancelDep(w, "W.X", 1);
    REQ.wx = String(V(await resolve(B("wx"), "REFUND", t1), "ร้านคืน wx").refundRequestId);
  });
  await fx("K", async () => { const s = shop("K"); await mkDep("K.D", s, "2027-04-20"); await mkBk("k1", s, "K.D"); await cancelDep(s, "K.D", 1); });
  await fx("J", async () => { const s = shop("J"); await mkDep("J.D", s, "2027-04-20"); await mkBk("j1", s, "J.D"); await cancelDep(s, "J.D", 1); });
  // ── E: 121 แถวข้าม (เส้นตายเก่ากว่า) + 1 แถวปกติ ──
  const E_IDS: Record<string, string[]> = { CURRENCY: [], OPEN_REFUND: [], CAP: [], ANOMALY: [] };
  await fx("E", async () => {
    const s = shop("E"); await mkDep("E.1", s, "2027-04-20", { cap: 200 }); await mkDep("E.2", s, "2027-04-21");
    const e0 = await mkBk("E0", s, "E.1"); const an = await mkBk("EAN", s, "E.1"); const clones = await cloneBookings(e0, 119);
    await payOk(await mkBk("Ep", s, "E.2"), ONE);
    await cancelDep(s, "E.1", 121, addMs(NOW_C, -DAY)); await cancelDep(s, "E.2", 1);
    const all = [e0.id, ...clones]; E_IDS.CURRENCY = all.slice(0, 40); E_IDS.OPEN_REFUND = all.slice(40, 80); E_IDS.CAP = all.slice(80, 120); E_IDS.ANOMALY = [an.id];
    await pool.query(`UPDATE "TripBooking" SET currency = 'USD', "paidSatang" = 1000 WHERE id = ANY($1::text[])`, [E_IDS.CURRENCY]); // แถวตรง
    await pool.query(`INSERT INTO "TripRefundRequest" (id, "tenantId", "unitId", "bookingId", "by", "reasonKind", deductions, status, computed, choice, "amountSatang", "manualDeltaSatang", "idempotencyKey", "requestHash", "createdAt", "updatedAt")
      SELECT 'qcr_open_' || x, $1, $2, x, 'STAFF', 'CUSTOMER', '[]'::jsonb, 'QUOTED', '{}'::jsonb, 'MONEY', 0, 0, 'qc:open:' || x, 'qc', $4::timestamp, $4::timestamp FROM unnest($3::text[]) x`, [s.t, s.u, E_IDS.OPEN_REFUND, NOW_C]);
    await pool.query(`INSERT INTO "TripRefundRequest" (id, "tenantId", "unitId", "bookingId", "by", "reasonKind", deductions, status, computed, choice, "amountSatang", "manualDeltaSatang", "idempotencyKey", "requestHash", "createdAt", "updatedAt")
      SELECT 'qcr_cap_' || x || '_' || n, $1, $2, x, 'SYSTEM', 'EXTERNAL', '[]'::jsonb, 'WITHDRAWN', '{}'::jsonb, 'MONEY', 0, 0, 'refund:' || x || ':sys:${JOB}:' || $5 || ':g' || n, 'qc', $4::timestamp, $4::timestamp
      FROM unnest($3::text[]) x CROSS JOIN generate_series(0, 2) n`, [s.t, s.u, E_IDS.CAP, addMs(NOW_C, -10 * DAY), D("E.1")]); // แถวตรง: 3 รุ่นของงาน (ถอนนานแล้ว · ไม่มีป้าย ⇒ ไม่ใช่ COOLING)
    await pool.query(`UPDATE "TripBooking" SET status = 'CANCELLED' WHERE id = $1`, [an.id]); // แถวตรง: แถวผล PENDING แต่การจองไม่ขายแล้ว ⇒ ANOMALY
  });
  // ── C5 ช่วงพัก/เพดาน · C6 ย้ายแล้วปลายทางถูกยกเลิก · C7 ยื่นใหม่ใน payTx · C8 สลิประหว่างอ่านกับล็อก · C9 ใบรับหลังหมดเวลา/ผู้จองถูกลบ/เกินยอดขาย ──
  await fx("C5", async () => {
    const s = shop("C5"); await mkDep("C5.D", s, "2027-04-20");
    await payDeposit(await mkBk("c5a", s, "C5.D")); await payOk(await mkBk("c5b", s, "C5.D"), ONE); await payDeposit(await mkBk("c5c", s, "C5.D"));
    await cancelDep(s, "C5.D", 3);
    V(await pay(B("c5a"), SLIP, addMs(NOW_C, HOUR)), "สลิป c5a");
    REQ.c5b = String(V(await resolve(B("c5b"), "REFUND", addMs(NOW_C, HOUR)), "ร้านคืน c5b").refundRequestId);
    V(await withdrawSvc(B("c5b"), REQ.c5b, addMs(NOW_C, 2 * HOUR), true), "ถอน c5b"); await setUpdated(REQ.c5b, addMs(NOW_C, 2 * HOUR));
  });
  await fx("C6", async () => {
    const s = shop("C6"); await mkDep("C6.1", s, "2027-04-20"); await mkDep("C6.2", s, "2027-04-22");
    await payDeposit(await mkBk("c6", s, "C6.1")); await cancelDep(s, "C6.1", 1);
    V(await move(B("c6"), D("C6.2"), addMs(NOW_C, 30 * MIN)), "ย้าย c6 → C6.2"); await cancelDep(s, "C6.2", 1, addMs(NOW_C, HOUR));
  });
  await fx("C7", async () => {
    const s = shop("C7"); await mkDep("C7.D", s, "2027-04-20");
    await payDeposit(await mkBk("c7a", s, "C7.D")); await payDeposit(await mkBk("c7b", s, "C7.D")); await cancelDep(s, "C7.D", 2);
    REQ.c7b = String(V(await resolve(B("c7b"), "REFUND", addMs(NOW_C, HOUR)), "ร้านคืน c7b").refundRequestId);
    V(await pay(B("c7b"), SLIP, addMs(NOW_C, 2 * HOUR)), "สลิป c7b (ร้านยื่น ⇒ payTx ยื่นใหม่)");
  });
  await fx("C8", async () => { const s = shop("C8"); await mkDep("C8.D", s, "2027-04-20"); await mkBk("c8", s, "C8.D"); await cancelDep(s, "C8.D", 1); });
  await fx("C9", async () => {
    const s = shop("C9"); await mkDep("C9.D", s, "2027-04-20");
    const a = await mkBk("c9a", s, "C9.D"); await payOk(a, ONE); const b = await mkBk("c9b", s, "C9.D"); await payOk(b, ONE); const c = await mkBk("c9c", s, "C9.D"); await payOk(c, ONE);
    await pool.query(`UPDATE "TripMoneyEvent" SET "idempotencyKey" = 'rcv:late:qc' || id WHERE "bookingId" = $1 AND kind = 'RECEIVED'`, [a.id]); // แถวตรง: ใบรับหลังหมดเวลา (W1.4b)
    await pool.query(`UPDATE "TripBooking" SET "piiPurgedAt" = $2, "bookerPartyId" = NULL WHERE id = $1`, [b.id, addMs(NOW0, DAY)]); // แถวตรง: ผู้จองถูกลบ
    const src = String((await evs(c.id, "RECEIVED"))[0]?.id ?? "");
    await cloneInsert("TripMoneyEvent", "id", src, 1, { id: `s."id" || '_x'`, idempotencyKey: `s."idempotencyKey" || ':qcx'`, amountSatang: "10000", vatSatang: String(halfUp(10_000, 700, 10_700)), passThroughSatang: "0", dueId: "NULL", slipId: "NULL", reference: "NULL" });
    await pool.query(`UPDATE "TripBooking" SET "paidSatang" = "paidSatang" + 10000 WHERE id = $1`, [c.id]); // แถวตรง: รับเกินยอดขาย 10,000
    await cancelDep(s, "C9.D", 3);
  });
  await fx("D2", async () => { const s = shop("D2"); await mkDep("D2.D", s, "2027-04-20"); await payOk(await mkBk("d2a", s, "D2.D"), ONE); await payOk(await mkBk("d2b", s, "D2.D"), ONE); await mkBk("d2u", s, "D2.D"); await cancelDep(s, "D2.D", 3); });
  await fx("X", async () => {
    const s = shop("X"); await mkDep("X.D", s, "2027-04-20"); await mkDep("X.T", s, "2027-04-21");
    await payOk(await mkBk("x1", s, "X.D"), ONE); await mkBk("x2", s, "X.D"); await payOk(await mkBk("x3", s, "X.D"), ONE);
    await mkBk("x4u", s, "X.D"); await payDeposit(await mkBk("x4d", s, "X.D")); await payOk(await mkBk("x5p", s, "X.D"), ONE); await payOk(await mkBk("x5q", s, "X.D"), ONE);
    await cancelDep(s, "X.D", 7); REQ.x5p = String(V(await resolve(B("x5p"), "REFUND", addMs(NOW_C, HOUR)), "ร้านคืน x5p").refundRequestId);
  });
  await fx("GH", async () => {
    const g = shop("G"), h = shop("H"); await mkDep("G.D", g, "2027-04-20", { cap: 300 }); await mkDep("H.D", h, "2027-04-20");
    const g0 = await mkBk("g0", g, "G.D"); await cloneBookings(g0, 249); await mkBk("h1", h, "H.D");
    await cancelDep(g, "G.D", 250); await cancelDep(h, "H.D", 1);
  });
  await fx("CT", async () => { const s = shop("CT"); await mkDep("CT.D", s, "2027-04-20"); await payOk(await mkBk("ct1", s, "CT.D"), ONE); await mkBk("ct2", s, "CT.D"); await payOk(await mkBk("ct3", s, "CT.D"), ONE); await cancelDep(s, "CT.D", 3); });
  await fx("F", async () => { const s = shop("F"); await mkDep("F.D", s, "2027-04-20"); await payOk(await mkBk("f1", s, "F.D"), ONE); await mkBk("f2", s, "F.D"); await mkBk("f3", s, "F.D"); await cancelDep(s, "F.D", 3); });
  await fx("M", async () => { const s = shop("M"); await mkDep("M.D", s, "2027-04-20"); await payOk(await mkBk("m1", s, "M.D"), ONE); await payOk(await mkBk("m2", s, "M.D"), ONE); await mkBk("m3", s, "M.D"); await mkBk("m4", s, "M.D"); await cancelDep(s, "M.D", 4); });
  // ═══════════════ ฟิกซ์เจอร์ ORACLE-EDIT รอบ 1 (มติรอบ 3 M1–M7 · A13 · รายการ "อ่านจากโค้ดไม่ได้" ของผู้ตรวจเงิน) ═══════════════
  const REAL = new Date(); // RV-1: นาฬิกาจริง (updatedAt ของถอน = now() ของฐาน)
  const ymdBkk = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const insReq = async (s0: Shop, bookingId: string, key: string, status: string, at: Date, computed = "{}") => pool.query(`INSERT INTO "TripRefundRequest" (id, "tenantId", "unitId", "bookingId", "by", "reasonKind", deductions, status, computed, choice, "amountSatang", "manualDeltaSatang", "idempotencyKey", "requestHash", "createdAt", "updatedAt")
      VALUES ($1, $2, $3, $4, 'SYSTEM', 'EXTERNAL', '[]'::jsonb, $5, $7::jsonb, 'MONEY', 0, 0, $6, 'qc', $8::timestamp, $8::timestamp)`, [rid("rq"), s0.t, s0.u, bookingId, status, key, computed, at]);
  await fx("N", async () => { const s = shop("N"); await mkDep("N.D", s, "2027-04-20"); for (const k of ["n1", "n2", "n3"]) await payOk(await mkBk(k, s, "N.D"), ONE); await cancelDep(s, "N.D", 3); });
  await fx("R2", async () => { const s = shop("R2"); await mkDep("R2.D", s, "2027-04-20"); for (const k of ["r2a", "r2b"]) await payOk(await mkBk(k, s, "R2.D"), ONE); await cancelDep(s, "R2.D", 2); });
  await fx("R3", async () => {
    const s = shop("R3"); await mkDep("R3.1", s, "2027-04-20", { cap: 200 }); await mkDep("R3.2", s, "2027-04-21");
    const f0 = await mkBk("r3f", s, "R3.1"); await cloneBookings(f0, 100); await payOk(await mkBk("r3h", s, "R3.2"), ONE);
    await cancelDep(s, "R3.1", 101, addMs(NOW_C, -DAY)); await cancelDep(s, "R3.2", 1);
  });
  await fx("R4", async () => {
    const s = shop("R4"); await mkDep("R4.1", s, "2027-04-20"); await mkDep("R4.2", s, "2027-04-21");
    const n = await mkBk("r4n", s, "R4.1"); await payOk(n, ONE); await mkBk("r4s", s, "R4.2"); await cancelDep(s, "R4.1", 1); await cancelDep(s, "R4.2", 1);
    await pool.query(`UPDATE "TripBooking" SET "refundedSatang" = "paidSatang" + 1000 WHERE id = $1`, [n.id]); // แถวตรง: paid − refunded = −1,000
    await pool.query(`UPDATE "TripDeparture" SET sold = 0 WHERE id = $1`, [D("R4.2")]); // แถวตรง: sold 0 < ที่นั่งของ snapshot 1
  });
  await fx("R6", async () => {
    const s = shop("R6"); await mkDep("R6.D", s, "2027-04-20"); const ks = ["r6a", "r6b", "r6c", "r6d", "r6e", "r6f"];
    for (const k of ks) await payOk(await mkBk(k, s, "R6.D"), ONE);
    await cancelDep(s, "R6.D", 6); for (const k of ks) REQ[k] = String(V(await resolve(B(k), "REFUND", addMs(NOW_C, HOUR)), `ร้านคืน ${k}`).refundRequestId);
    for (const [k, st0] of [["r6a", "REQUESTED"], ["r6b", "QUOTED"], ["r6d", "EXECUTING"], ["r6e", "FAILED"], ["r6f", "DONE"]] as const) await pool.query(`UPDATE "TripRefundRequest" SET status = $2 WHERE id = $1`, [REQ[k], st0]); // แถวตรง (r6c คง APPROVED)
  });
  await fx("R7", async () => { const s = shop("R7"); await mkDep("R7.D", s, "2027-04-20"); await payOk(await mkBk("r7", s, "R7.D"), ONE); await cancelDep(s, "R7.D", 1); });
  await fx("R13", async () => { const s = shop("R13"); await mkDep("R13.D", s, "2027-04-20"); const a = await mkBk("a13", s, "R13.D"); await payOk(a, ONE); await cancelDep(s, "R13.D", 1); await setAgent(a); }); // แถวตรง: เอเจนซี่มีเงิน แถวผล PENDING
  await fx("TZ", async () => {
    const s = shop("TZ"); await mkDep("TZ.D", s, ymdBkk(addMs(REAL, 10 * DAY)));
    const b = await mkBk("tz1", s, "TZ.D", { now: addMs(REAL, -5 * DAY) }); await payOk(b, ONE, addMs(REAL, -5 * DAY + MIN)); await cancelDep(s, "TZ.D", 1, addMs(REAL, -3 * DAY));
    REQ.tz1 = String(V(await resolve(b, "REFUND", addMs(REAL, -2 * DAY)), "ร้านคืน tz1").refundRequestId);
  });
  await fx("CO", async () => {
    const s = shop("CO"); await mkDep("CO.D", s, "2027-04-20"); const b = await mkBk("co1", s, "CO.D"); await payOk(b, ONE); await cancelDep(s, "CO.D", 1);
    const pre = prefixOf(b.id, D("CO.D")); // แถวตรง: กุญแจล่อ 2 ใบ (C: อยู่นอกช่วง 'g'…'h' · collation ภาษา (ไม่สนเครื่องหมาย/ตัวพิมพ์): อยู่ในช่วง)
    await insReq(s, b.id, `${pre.slice(0, -1)}gz:g0`, "WITHDRAWN", addMs(NOW_C, -10 * DAY)); await insReq(s, b.id, `${pre}G0`, "WITHDRAWN", addMs(NOW_C, -10 * DAY));
  });
  await fx("O", async () => { const s = shop("O"); await mkDep("O.D", s, "2027-04-20"); await payOk(await mkBk("o1", s, "O.D"), ONE); await mkBk("o2", s, "O.D"); await cancelDep(s, "O.D", 2); });
  // ── ORACLE-EDIT ผู้เขียนข้อสอบรอบ 3 (มติรอบ 5–6 Q1): ร้าน QA = §2.1 ซ้ำทุกขั้น (qe1–qe12 บนรอบ QA.B · ขั้นของงาน/สลิป/ถอนทำในข้อ Q1-2) + การจอง ANOMALY 3 ราย (แถวตรง หลังยกเลิก ก่อนงาน) ──
  //   qan: จ่าย 410,000 แล้วมีใบคืน REFUNDED 411,000 (แถวตรง · ใบเงินกับคอลัมน์ตรงกัน ⇒ paid − refunded = −1,000) · qas: ไม่มีเงิน ที่นั่งใน snapshot 99 > sold ของรอบ · qac: จ่าย 410,000 แต่สถานะการจอง CANCELLED (ไม่ขายแล้ว)
  await fx("QA", async () => {
    const a = shop("QA");
    await mkDep("QA.B", a, "2027-04-20"); await mkDep("QA.T", a, "2027-04-21");
    await payOk(await mkBk("qe1", a, "QA.B"), ONE);
    const e2 = await mkBk("qe2", a, "QA.B", { a: 2 }); await payDeposit(e2);
    await pool.query(`UPDATE "TripPaymentDue" SET status = 'OVERDUE' WHERE "bookingId" = $1 AND seq = (SELECT max(seq) FROM "TripPaymentDue" WHERE "bookingId" = $1)`, [e2.id]);
    await mkBk("qe3", a, "QA.B");
    await payOk(await mkBk("qe5", a, "QA.B"), ONE); await payOk(await mkBk("qe6", a, "QA.B"), ONE);
    await setAgent(await mkBk("qe7", a, "QA.B", { a: 2 }));
    const e8 = await mkBk("qe8", a, "QA.B"); await payOk(e8, AGENCY_E8); await setAgent(e8);
    await payOk(await mkBk("qe9", a, "QA.B"), ONE);
    await setV(a.t, a.owner, [unitSet(a.u, "trips.pay.depositBase", "ALL_LINES")]);
    const e4 = await mkBk("qe4", a, "QA.B"); const e12 = await mkBk("qe12", a, "QA.B");
    await setV(a.t, a.owner, [unitSet(a.u, "trips.pay.depositBase", "TRIP_ONLY")]);
    await payDeposit(e4); await payDeposit(e12);
    const qan = await mkBk("qan", a, "QA.B"); await payOk(qan, ONE); const qas = await mkBk("qas", a, "QA.B"); const qac = await mkBk("qac", a, "QA.B"); await payOk(qac, ONE);
    await cancelDep(a, "QA.B", 13, NOW_C);
    V(await pay(e4, SLIP, addMs(NOW_C, HOUR)), "สลิป qe4 หลังยกเลิก");
    V(await move(B("qe5"), D("QA.T"), addMs(NOW_C, 30 * MIN)), "ร้านย้าย qe5 → QA.T");
    const r6 = V(await resolve(B("qe6"), "REFUND", addMs(NOW_C, HOUR)), "ร้านคืน qe6"); REQ.qe6 = String(r6.refundRequestId);
    V(await execute(B("qe6"), REQ.qe6, addMs(NOW_C, 2 * HOUR)), "บันทึกโอนคืน qe6");
    const src = String((await evs(qan.id, "RECEIVED"))[0]?.id ?? ""); // แถวตรง: ใบคืน 411,000 (ก่อนแถวผล · ไม่มีคำขอ) ⇒ ΣREFUNDED = refundedSatang
    await cloneInsert("TripMoneyEvent", "id", src, 1, { id: `s."id" || '_qn'`, kind: `'REFUNDED'`, idempotencyKey: `s."idempotencyKey" || ':qcneg'`, amountSatang: String(ONE + 1_000), vatSatang: "0", passThroughSatang: "0", dueId: "NULL", slipId: "NULL", reference: "NULL", accountDocId: "NULL", accountEntryId: "NULL", refEventId: "NULL", createdAt: `s."createdAt" + interval '1 second'`, updatedAt: `s."updatedAt" + interval '1 second'` });
    await pool.query(`UPDATE "TripBooking" SET "refundedSatang" = $2 WHERE id = $1`, [qan.id, ONE + 1_000]);
    const snap = asRec((await bk(qas.id)).policySnapshot) ?? {}; const lines = asArr(snap.lines).map((l) => (l.kind === "SEAT" ? { ...l, qty: 99 } : l));
    ok(lines.some((l) => l.qty === 99), "qas: snapshot ไม่มีบรรทัด SEAT");
    await pool.query(`UPDATE "TripBooking" SET "policySnapshot" = $2::jsonb WHERE id = $1`, [qas.id, JSON.stringify({ ...snap, lines })]); // แถวตรง: ที่นั่งของ snapshot 99 > sold ของรอบ
    await pool.query(`UPDATE "TripBooking" SET status = 'CANCELLED' WHERE id = $1`, [qac.id]); // แถวตรง: การจองไม่ขายแล้ว
  });

  // ── ตัวเรนเดอร์ / action (แบบ qc-trips-t1.6) ──
  const req = createRequire(import.meta.url);
  let renderErr = "";
  const RX = (() => { try { return { intl: req("next-intl") as Rec, arc: req("next/dist/shared/lib/app-router-context.shared-runtime.js") as Rec, react: req("react") as Rec, rds: req("react-dom/server") as Rec }; } catch (e) { renderErr = errMsg(e); return null; } })();
  const unent = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  const decode = (s: string) => s.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const wrap = (el: unknown, locale: "th" | "en"): string => {
    const ce = RX?.react.createElement as AnyFn; const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
    return String((RX?.rds.renderToStaticMarkup as AnyFn)(ce(asRec(RX?.arc.AppRouterContext)?.Provider, { value: router }, ce(RX?.intl.NextIntlClientProvider, { locale, messages: { trips: locale === "th" ? th : en }, timeZone: "Asia/Bangkok" }, el))));
  };
  const render = (comp: unknown, props: Rec, locale: "th" | "en" = "th"): string => { ok(RX, `เรนเดอร์ไม่ได้ (${renderErr})`); ok(typeof comp === "function", "ไม่มีคอมโพเนนต์"); return wrap((RX?.react.createElement as AnyFn)(comp, props), locale); };
  const byTestid = (html: string, id: string): string => {
    const i = html.indexOf(`data-testid="${id}"`); if (i < 0) return "";
    const st0 = html.lastIndexOf("<", i); const tag = /^<(\w+)/.exec(html.slice(st0))?.[1] ?? "div";
    if (/^(input|img|br|hr|meta|link)$/.test(tag)) return html.slice(st0, html.indexOf(">", i) + 1);
    let depth = 0; const re = new RegExp(`<(/?)${tag}\\b[^>]*?(/?)>`, "g"); re.lastIndex = st0;
    for (let m = re.exec(html); m; m = re.exec(html)) { if (m[2]) continue; depth += m[1] ? -1 : 1; if (depth === 0) return html.slice(st0, m.index + m[0].length); }
    return html.slice(st0);
  };
  const has = (html: string, id: string) => html.includes(`data-testid="${id}"`);
  const inputsOf = (frag: string): Record<string, string> => { const o: Record<string, string> = {}; for (const m of frag.matchAll(/<input\b[^>]*>/g)) { const n = /\sname="([^"]*)"/.exec(m[0])?.[1]; if (n) o[n] = decode(/\svalue="([^"]*)"/.exec(m[0])?.[1] ?? ""); } return o; };
  const nextWork = (await tryImport("next/dist/server/app-render/work-async-storage.external.js")).mod as Rec | null;
  const nextWorkUnit = (await tryImport("next/dist/server/app-render/work-unit-async-storage.external.js")).mod as Rec | null;
  const nextCookies = (await tryImport("next/dist/server/web/spec-extension/cookies.js")).mod as Rec | null;
  const ENV = await tryImport("@/lib/env");
  const HASH = await tryImport("@/lib/core/hash");
  const SESSION_COOKIE = asRec(ENV.mod)?.secureCookies === false ? "shark_session" : "__Host-shark_session";
  const cookieOf: Record<string, string> = {};
  const sessionCookie = async (tag: string): Promise<string> => {
    ok(asRec(nextWork?.workAsyncStorage) && asRec(nextWorkUnit?.workUnitAsyncStorage) && typeof nextCookies?.RequestCookies === "function", "ตั้งขอบเขตคำขอของ Next ไม่ได้");
    if (!cookieOf[tag]) {
      const token = `t16bac${randomBytes(24).toString("hex")}`; const sha = HASH.mod?.sha256 as AnyFn | undefined; ok(typeof sha === "function", "ไม่มี sha256");
      await insertRow("Session", { id: rid("ss"), userId: U[tag]?.userId, tokenHash: String((sha as AnyFn)(token)), idleExpiresAt: new Date(Date.now() + DAY), expiresAt: new Date(Date.now() + DAY), createdAt: new Date() });
      cookieOf[tag] = `${SESSION_COOKIE}=${token}; shark_tenant=${U[tag]?.tenantId}`;
    }
    return cookieOf[tag];
  };
  const inRequest = async (tag: string, path: string, phase: "action" | "render", g: () => unknown): Promise<unknown> => {
    const cookie = await sessionCookie(tag);
    const reqq = new Request(`http://qc.local${path}`, { headers: { cookie, "user-agent": "qc-t16b" } });
    const jar = new (nextCookies?.RequestCookies as new (h: Headers) => unknown)(reqq.headers);
    const workStore = { route: path, page: `${path}/page`, forceStatic: false, dynamicShouldError: false, isStaticGeneration: false, fallbackRouteParams: null, incrementalCache: {}, pendingRevalidatedTags: [] };
    const unitStore = { type: "request", phase, implicitTags: [], cookies: jar, mutableCookies: jar, userspaceMutableCookies: jar, headers: reqq.headers, draftMode: undefined, rootParams: {}, url: { pathname: path, search: "" } };
    const run = (s: Rec | null, store: unknown, h: () => unknown) => (s?.run as (st1: unknown, h1: () => unknown) => unknown).call(s, store, h);
    return run(asRec(nextWork?.workAsyncStorage), workStore, () => run(asRec(nextWorkUnit?.workUnitAsyncStorage), unitStore, g));
  };
  const runAction = async (f: unknown, tag: string, path: string, args: unknown[]): Promise<Rec> => {
    ok(typeof f === "function", "ไม่มี action");
    try { return asRec(await inRequest(tag, path, "action", () => (f as AnyFn)(...args))) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e), digest: String(asRec(e)?.digest ?? "") }; }
  };
  const actWithdraw = (tag: string, s: Shop, input: Rec) => runAction(MACT.mod?.withdrawTripRefundAction, tag, `/app/u/${s.slug}/trips/bookings`, [s.slug, input]);
  const DRAWER = await tryImport("@/components/trips/BookingDrawer");
  const DCC = await tryImport("@/components/trips/DepartureCancel");
  const drawerVM = async (tag: string, b: Bk, now: Date): Promise<Rec> => { const r = await call("loadBookingDetailVM", tc(tag), { unitId: b.shop.u, bookingId: b.id }, { now }); ok(r.ok === true, `loadBookingDetailVM ${b.key}: ${fmt(r)}`); return asRec(r.vm) ?? {}; };
  const drawerAt = async (tag: string, b: Bk, now: Date, locale: "th" | "en" = "th"): Promise<string> => {
    const vm = await drawerVM(tag, b, now); const whens = needTrips().BOOKING_LIST_WHENS as string[] | undefined;
    const qy = { q: null, product: null, when: whens?.[0] ?? "upcoming", date: null, channel: "", chip: "all", dep: null, b: b.id, view: "list", day: null };
    return render(DRAWER.mod?.default, { unitSlug: b.shop.slug, vm, base: `/app/u/${b.shop.slug}/trips/bookings`, q: qy, channels: needTrips().DEPARTURE_SELL_CHANNELS ?? [] }, locale);
  };
  const panelVM = async (s: Shop, depKey: string, now: Date): Promise<Rec> => { const r = await call("loadDeparturePanelVM", tc(s.owner), { unitId: s.u, departureId: D(depKey) }, { now }); ok(r.ok === true, `loadDeparturePanelVM ${depKey}: ${fmt(r)}`); return asRec(r.vm) ?? {}; };
  const statusOf = async (s: Shop, depKey: string, now: Date): Promise<Rec> => asRec(asRec((await panelVM(s, depKey, now)).cancel)?.status) ?? {};
  const cardAt = async (s: Shop, depKey: string, now: Date, locale: "th" | "en" = "th"): Promise<string> => render(DCC.mod?.DepartureCancelStatus, { unitSlug: s.slug, vm: await panelVM(s, depKey, now) }, locale);
  const measure = async <T,>(f: () => Promise<T>): Promise<{ n: number; r: T; full: { query: string; params: string }[] }> => { sqlFull = []; counting = true; try { const r = await f(); return { n: realSql().length, r, full: sqlFull.slice() }; } finally { counting = false; } };

  // ═══════════════ PC (ต่อ) — ฟิกซ์เจอร์ + ของเดิมที่ใบนี้พึ่ง ═══════════════
  await st("PC-2", "[ฐาน] ฟิกซ์เจอร์ §2.1 ก่อนงานจากแถวดิบ: สถานะ/ยอดจ่าย e1–e12 · แถวผล dB (PENDING e1 e2 e3 e4 e7 e9 e12 · MOVED e5 · REFUND e6 คำขอ DONE · AGENCY_MONEY_HELD e8) · e5 อยู่ dT · e4 ใบรับ 2 ใบ 173,000 pt 25,317 · e2 งวดท้าย OVERDUE · dB sold 10 · cancelDecideBy dB = 2027-04-17T16:59:59.999Z · dE เส้นตายหลัง NOW_W + 24 ชม. · e11 ไม่มีแถวผล · ค่าคงที่เงิน/ที่นั่ง", async () => {
    needFx("A"); const bad: string[] = [];
    const want: [string, string | null, number][] = [["e1", "PAID", ONE], ["e2", "PART_PAID", DEP_TRIP2], ["e3", "CONFIRMED", 0], ["e4", "PART_PAID", E4_TOTAL], ["e5", "PAID", ONE], ["e6", "CANCELLED", ONE], ["e7", "CONFIRMED", 0], ["e8", null, AGENCY_E8], ["e9", "PAID", ONE], ["e12", "PART_PAID", DEP_ALL1], ["e10", "PAID", ONE], ["e11", "PAID", ONE]];
    for (const [k, s, p] of want) { const r = await bk(B(k).id); if ((s && r.status !== s) || num(r.paidSatang) !== p) bad.push(`${k} ${r.status}/${r.paidSatang}`); const mi = await moneyInv(B(k).id); if (mi.length) bad.push(`${k}: ${mi.join(",")}`); }
    const oc: Record<string, string> = { e1: "PENDING", e2: "PENDING", e3: "PENDING", e4: "PENDING", e7: "PENDING", e9: "PENDING", e12: "PENDING", e5: "MOVED", e6: "REFUND", e8: "AGENCY_MONEY_HELD" };
    for (const [k, c] of Object.entries(oc)) { const o = await outOf(B(k).id, D("A.B")); if (o.choice !== c || o.by !== "STAFF") bad.push(`แถวผล ${k} ${o.choice}/${o.by}`); }
    if ((await reqRow(REQ.e6 ?? "")).status !== "DONE") bad.push("e6 คำขอไม่ DONE");
    if ((await bk(B("e5").id)).departureId !== D("A.T")) bad.push("e5 ไม่อยู่ dT");
    const r4 = await evs(B("e4").id, "RECEIVED"); if (r4.length !== 2 || r4.reduce((s, x) => s + num(x.amountSatang), 0) !== E4_TOTAL || r4.reduce((s, x) => s + num(x.passThroughSatang), 0) !== E4_PT) bad.push(`e4 ใบรับ ${fmt(r4.map((x) => [x.amountSatang, x.passThroughSatang]))}`);
    const d2 = await dues(B("e2").id); if (d2[0]?.status !== "PAID" || d2[d2.length - 1]?.status !== "OVERDUE" || d2.length < 2) bad.push(`e2 งวด ${fmt(d2.map((x) => x.status))}`);
    const dB = await depRow(D("A.B")); if (num(dB.sold) !== 10 || isoOf(dB.cancelDecideBy) !== DECIDE_BY || dB.cancelKind !== "EXTERNAL") bad.push(`dB ${dB.sold}/${isoOf(dB.cancelDecideBy)}/${dB.cancelKind}`);
    const dE = await depRow(D("A.E")); if (!(new Date(String(isoOf(dE.cancelDecideBy))).getTime() > addMs(NOW_W, DAY + 2).getTime())) bad.push(`dE เส้นตาย ${isoOf(dE.cancelDecideBy)}`);
    if ((await outOf(B("e10").id, D("A.E"))).choice !== "PENDING") bad.push("e10 ไม่ PENDING"); if ((await q(`SELECT 1 FROM "TripDepartureCancelOutcome" WHERE "bookingId" = $1`, [B("e11").id])).length) bad.push("e11 มีแถวผล");
    if ((await outOf(B("e8").id, D("A.B"))).choice !== "AGENCY_MONEY_HELD") bad.push("e8");
    await seatInv(D("A.B"), "dB"); await seatInv(D("A.T"), "dT");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("PC-3", "[บริการ] ของเดิมที่ OQ99 พึ่ง (refund.ts ไม่แตะ): ร้านคืน ct1 ⇒ APPROVED · ถอนโดยไม่มี canDecide ⇒ STATE_CONFLICT ไม่เขียน · ถอนด้วย canDecide ⇒ WITHDRAWN + แถวผลกลับ PENDING + updatedAt ของคำขอ = นาฬิกาฐาน (ไม่ใช่นาฬิกาฉีด — เหตุที่ข้อสอบตั้งด้วย SQL)", async () => {
    needFx("CT"); const b = B("ct1"); const r = V(await resolve(b, "REFUND", addMs(NOW_C, HOUR)), "ร้านคืน ct1"); const id = String(r.refundRequestId); REQ.ct1 = id;
    eq((await reqRow(id)).status, "APPROVED", "สถานะ");
    const no = await withdrawSvc(b, id, addMs(NOW_C, 2 * HOUR), false); ok(no.ok === false && tags(no).includes("STATE_CONFLICT"), `ไม่มี canDecide: ${fmt(no)}`); eq((await reqRow(id)).status, "APPROVED", "ไม่เขียน");
    V(await withdrawSvc(b, id, addMs(NOW_C, 2 * HOUR), true), "ถอน canDecide"); const rr = await reqRow(id);
    eq([rr.status, (await outOf(b)).choice], ["WITHDRAWN", "PENDING"], "ผล"); ok(Math.abs(new Date(isoOf(rr.updatedAt)).getTime() - Date.now()) < 10 * MIN, `updatedAt ${isoOf(rr.updatedAt)} ไม่ใช่นาฬิกาฐาน`);
  });
  let BASE_REFUND_SQL = 0, BASE_NOMONEY_SQL = 0;
  await st("PC-4", "[บริการ] เส้นฐานจำนวนคำสั่ง SQL ของทางร้าน (ใช้ตรึงงบต่อการจองของงาน JB-12): resolve REFUND ct3 · resolve NO_MONEY ct2 ⇒ ok · ตัวนับ > 0", async () => {
    needFx("CT"); const a = await measure(() => resolve(B("ct3"), "REFUND", addMs(NOW_C, 3 * HOUR))); ok(asRec(a.r)?.ok === true, `REFUND: ${fmt(a.r)}`);
    const b = await measure(() => resolve(B("ct2"), "NO_MONEY", addMs(NOW_C, 3 * HOUR))); ok(asRec(b.r)?.ok === true, `NO_MONEY: ${fmt(b.r)}`);
    BASE_REFUND_SQL = a.n; BASE_NOMONEY_SQL = b.n; ok(a.n > 0 && b.n > 0, `ตัวนับ ${a.n}/${b.n}`); console.log(`    ℹ️ เส้นฐาน: REFUND ${a.n} คำสั่ง · NO_MONEY ${b.n} คำสั่ง`);
  });
  await st("PC-5", "[โค้ด] ตัวช่วยเลน: t16bControlOk (ไฟล์นอกตาราง/เกินงบถูกจับ) · t16a2ControlOk · ฐานของ b1 หาได้ (โหมด a2-tip ก่อนรวม a2 · merge-base หลังรวม) · ไฟล์ของ a2 ล้วน (snapshot.ts) ไม่ใช่การแตะของ b1 · ตาราง T16B_FILES ตรงใบ §8.1 + งบมติรอบ 3–5 (ORACLE-EDIT รอบ 1 + รอบ 3)", () => {
    ok(t16bControlOk(ROOT), "ตัวควบคุม t16b ไม่ผ่าน"); ok(t16a2ControlOk(ROOT), "ตัวควบคุม t16a2 ไม่ผ่าน");
    const base = t16bBaseOf(ROOT); ok(base && base.mode !== "fallback", `ฐาน: ${fmt(base)}`);
    ok(git(["diff", "--numstat", String(base?.sha), "HEAD", "--", `${MOD}snapshot.ts`]).trim() === "", "snapshot.ts (ไฟล์ a2) ต่างจากฐานของ b1");
    ok(!fromT16bLane(ROOT, `${MOD}refund.ts`) && !fromT16bLane(ROOT, `${MOD}snapshot.ts`), "fromT16bLane รับไฟล์นอกตาราง");
    eq(T16B_FILES.map(([f, d, a]) => `${f.split("/").pop()}:${d}/${a}`), ["cancel-departure.ts:16/255", "cancel-departure-core.ts:0/60", "jobs.ts:0/175", "minute-jobs.ts:0/8", "index.ts:0/6", "booking-screens.ts:0/4", "DepartureCancel.tsx:2/130", "trips.json:0/34", "trips.json:0/34"], "ตาราง (ORACLE-EDIT รอบ 1 + รอบ 3: §8.1 + มติรอบ 3–5)");
    console.log(`    ℹ️ ฐานของ b1: ${base?.mode} ${String(base?.sha).slice(0, 9)} · fromT16a2Lane(cancel-departure.ts) = ${fromT16a2Lane(ROOT, SVC)}`);
  });
  await st("PC-6", "[ฐาน] ฟิกซ์เจอร์ข้ออื่นครบ (W K J E C5–C9 D2 X GH CT F M) · สำเนา E/G: แถวผล PENDING 121/250 แถว · ค่าคงที่ที่นั่ง G · แถวข้ามของ E: USD 40 · คำขอเปิด 40 · 3 รุ่นของงาน 40 · การจองไม่ขายแล้ว 1 · c9c รับเกินยอดขาย 420,000 > 410,000 · c6 ย้ายไป C6.2 แล้ว C6.2 ถูกยกเลิก (แถวผล MOVED + PENDING) · x5p คำขอ APPROVED", async () => {
    const miss = Object.entries(fxErr); ok(miss.length === 0 && !setupErr, `ฟิกซ์เจอร์ล้ม: ${setupErr || miss.map(([k, v]) => `${k}: ${v.slice(0, 120)}`).join(" · ")}`);
    const bad: string[] = []; const cnt = async (d: string) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripDepartureCancelOutcome" WHERE "departureId" = $1 AND choice = 'PENDING'`, [d]))[0]?.n;
    if ((await cnt(D("E.1"))) !== 121 || (await cnt(D("G.D"))) !== 250) bad.push(`แถวผล E ${await cnt(D("E.1"))} G ${await cnt(D("G.D"))}`);
    await seatInv(D("G.D"), "G");
    const cur = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripBooking" WHERE id = ANY($1::text[]) AND currency = 'USD' AND "paidSatang" > 0`, [E_IDS.CURRENCY]))[0]?.n;
    const op = (await q<{ n: number }>(`SELECT count(DISTINCT "bookingId")::int AS n FROM "TripRefundRequest" WHERE "bookingId" = ANY($1::text[]) AND status = 'QUOTED'`, [E_IDS.OPEN_REFUND]))[0]?.n;
    const cp = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripRefundRequest" r JOIN "TripDepartureCancelOutcome" o ON o."bookingId" = r."bookingId" WHERE r."bookingId" = ANY($1::text[]) AND r."idempotencyKey" >= ('refund:' || o."bookingId" || ':sys:${JOB}:' || o."departureId" || ':g') AND r."idempotencyKey" < ('refund:' || o."bookingId" || ':sys:${JOB}:' || o."departureId" || ':h')`, [E_IDS.CAP]))[0]?.n;
    if (cur !== 40 || op !== 40 || cp !== 120) bad.push(`แถวข้าม USD ${cur} เปิด ${op} รุ่น ${cp}`);
    if ((await bk(B("c9c").id)).paidSatang !== 420_000 || B("c9c").payable !== ONE) bad.push(`c9c ${(await bk(B("c9c").id)).paidSatang}/${B("c9c").payable}`);
    eq(await moneyInv(B("c9c").id), [], "c9c ค่าคงที่เงิน");
    if ((await outOf(B("c6").id, D("C6.1"))).choice !== "MOVED" || (await outOf(B("c6").id, D("C6.2"))).choice !== "PENDING") bad.push("c6 แถวผล");
    if ((await reqRow(REQ.x5p ?? "")).status !== "APPROVED") bad.push("x5p");
    if ((await reqRow(REQ.w8 ?? "")).status !== "QUOTED" || (await reqRow(REQ.w3 ?? "")).status !== "DONE") bad.push("w8/w3");
    if (isoOf((await depRow(D("J.D"))).cancelDecideBy) !== DECIDE_BY_TOKYO) bad.push(`โตเกียว ${isoOf((await depRow(D("J.D"))).cancelDecideBy)}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("PC-7", "[บริการ] ของเดิม (ตัวควบคุม M5): ร้าน REFUND c7b → สลิป ⇒ คำขอใหม่ QUOTED · แถวผล by STAFF · audit ยื่นใหม่ by STAFF + refiledFrom · อีเวนต์ cancel_choice_made by STAFF", async () => {
    needFx("C7"); const b = B("c7b"); const o = await outOf(b); const op = await openFlagged(b.id); const bad: string[] = [];
    if (op.length !== 1 || op[0]?.status !== "QUOTED" || o.by !== "STAFF" || o.refundRequestId !== op[0]?.id) bad.push(`ผล ${fmt([op.map((x) => x.status), o.by])}`);
    const a = (await choiceAudits(b)).pop(); if (asRec(a?.after)?.by !== "STAFF" || !asRec(a?.after)?.refiledFrom) bad.push(`audit ${fmt(a?.after)}`);
    const e = (await madeEvts(b)).pop(); if (asRec(e?.payload)?.by !== "STAFF" || asRec(e?.payload)?.refundRequestId !== op[0]?.id) bad.push(`อีเวนต์ ${fmt(e?.payload)}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("PC-8", "[หน้า] ตัวเรนเดอร์ทำงานกับของเดิม: ลิ้นชัก e1 มี trips-bk-depcancel · การ์ด dB (DepartureCancelStatus) มี trips-depcancel-status · action ถอนของ refund (money-actions) มีจริง", async () => {
    needFx("A"); ok(has(await drawerAt(shop("A").owner, B("e1"), NOW_C), "trips-bk-depcancel"), "ลิ้นชักไม่มี trips-bk-depcancel");
    ok(has(await cardAt(shop("A"), "A.B", NOW_C), "trips-depcancel-status"), "การ์ดไม่มี trips-depcancel-status"); ok(typeof MACT.mod?.withdrawTripRefundAction === "function", "ไม่มี withdrawTripRefundAction");
  });
  groupLine("PC");

  // ═══════════════ S. ไฟล์ · ขอบเขต · โค้ด ═══════════════
  console.log("\n── S: ไฟล์ · ขอบเขต · โค้ด ──");
  const base = t16bBaseOf(ROOT);
  const addedLines = (f: string): string[] => base ? git(["diff", "-U0", base.sha, "--", f]).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).map((l) => l.slice(1)) : [];
  const B1_SRC = [SVC, CORE, JOBS, MINUTE, MOD + "index.ts", MOD + "booking-screens.ts", COMP];
  await st("S-1", "[โค้ด] ขอบเขต §8.1 [b1] (ฐาน = ปลาย a2 ที่รับ ก่อน a2 รวม · merge-base หลังรวม): ทุกไฟล์ที่ต่างอยู่ในตาราง b1 และในงบ · ห้ามแตะ prisma/core/refund.ts/money.ts/booking.ts/capacity*/pdpa/notify*/outbox-consumers/money-actions/trips-self*/api/โมดูลอื่น · ไม่มีไฟล์ใหม่ใน src (ด่านกันถอย — เขียวได้ก่อนสร้าง)", () => {
    const p = t16bScopeProblems(ROOT); ok(p.length === 0, p.slice(0, 8).join(" · "));
    const nw = base ? git(["diff", "--name-only", "--diff-filter=A", base.sha, "--", "src"]).split("\n").filter(Boolean) : ["?"]; const ut = git(["ls-files", "--others", "--exclude-standard", "--", "src"]).split("\n").filter(Boolean);
    ok(nw.length === 0 && ut.length === 0, `ไฟล์ใหม่ใน src: ${[...nw, ...ut].join(", ")}`);
  });
  await st("S-2", "[โค้ด] ของที่ต้องมี: facade ส่งออก runDepartureCancelDefault defaultRefundKeyOf depCancelReconOf DEFAULT_GEN_CAP DEFAULT_COOLDOWN_MS · cancel-departure.ts ส่งออก defaultEligibleSql defaultResolveOne · ไฟล์ b1 ทุกตัวที่ต้องแตะมีบรรทัดเพิ่ม (cancel-departure*.ts jobs.ts minute-jobs.ts index.ts DepartureCancel.tsx trips.json)", () => {
    const t = needTrips(); const miss = ["runDepartureCancelDefault", "defaultRefundKeyOf", "depCancelReconOf"].filter((n) => typeof t[n] !== "function").concat(["DEFAULT_GEN_CAP", "DEFAULT_COOLDOWN_MS"].filter((n) => t[n] === undefined));
    const cd = CDI.mod ?? {}; for (const n of ["defaultEligibleSql", "defaultResolveOne"]) if (cd[n] === undefined) miss.push(`cancel-departure.${n}`);
    for (const f of [SVC, CORE, JOBS, MINUTE, MOD + "index.ts", COMP, "src/messages/th/trips.json", "src/messages/en/trips.json"]) if (!addedLines(f).some((l) => l.trim())) miss.push(`ไม่แตะ ${f.split("/").pop()}`);
    need(miss.length === 0, `ยังไม่มี ${miss.join(" ")}`);
  });
  await st("S-3", "[โค้ด] ทางเงินที่เดียว (§2 · ข้อสอบ S ของใบ): บรรทัดที่ b1 เพิ่มไม่มี INSERT TripMoneyEvent / เขียน refundedSatang manualDeltaSatang deductions(ไม่ว่าง) / INSERT TripRefundRequest ตรง / import account pos notify / AT TIME ZONE / now() CURRENT_TIMESTAMP · refund.ts money.ts ไม่ต่างจากฐาน (ด่านกันถอย — เขียวได้ก่อนสร้าง)", () => {
    const bad: string[] = [];
    for (const f of [SVC, CORE, JOBS, MINUTE]) {
      const add = stripComments(addedLines(f).join("\n"));
      if (/INSERT\s+INTO\s+"TripMoneyEvent"/i.test(add)) bad.push(`${f}: INSERT TripMoneyEvent`);
      if (/INSERT\s+INTO\s+"TripRefundRequest"/i.test(add)) bad.push(`${f}: INSERT TripRefundRequest ตรง`);
      if (add.split("\n").some((l) => /\bSET\b/i.test(l) && /"(refundedSatang|paidSatang|manualDeltaSatang|deductions)"\s*=(?!=)/.test(l))) bad.push(`${f}: เขียนคอลัมน์เงิน (UPDATE … SET)`);
      if (/deductions:\s*\[\s*[^\]\s]/.test(add)) bad.push(`${f}: deductions ไม่ว่าง`);
      if (/from\s+["'](@\/lib\/modules\/(account|pos)|\.\/notify|@\/lib\/platform\/notify)/.test(add)) bad.push(`${f}: import ต้องห้าม`);
      if (/AT\s+TIME\s+ZONE/i.test(add)) bad.push(`${f}: AT TIME ZONE`);
      if (/\bnow\(\)|CURRENT_TIMESTAMP|clock_timestamp|statement_timestamp/i.test(add)) bad.push(`${f}: นาฬิกาฐาน`);
    }
    for (const f of [MOD + "refund.ts", MOD + "money.ts", MOD + "money-core.ts", MOD + "booking.ts", "src/lib/outbox-consumers.ts", MOD + "money-actions.ts"]) if (base && git(["diff", "--name-only", base.sha, "--", f]).trim()) bad.push(`แตะ ${f}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("S-4", "[โค้ด] minute-jobs ลงทะเบียน trips.departureCancelDefault: everyMinutes 15 · cadence \"minute\" · โหลด facade trips ตอนรัน · ส่ง signal + deadline (§1.7)", () => {
    const m = stripComments(read(MINUTE)); const i = m.indexOf('"trips.departureCancelDefault"'); need(i >= 0, "ยังไม่ลงทะเบียน trips.departureCancelDefault");
    const blk = m.slice(m.lastIndexOf("registerMinuteJob", i), m.indexOf("});", i) + 3);
    ok(/everyMinutes:\s*15\b/.test(blk) && /cadence:\s*"minute"/.test(blk) && /import\(\s*"@\/lib\/modules\/trips"\s*\)/.test(blk) && /runDepartureCancelDefault\(/.test(blk) && /signal:\s*ctrl\.signal/.test(blk) && /deadline:\s*ctrl\.deadline/.test(blk), `บล็อก: ${blk.replace(/\s+/g, " ").slice(0, 240)}`);
  });
  await st("S-5", "[โค้ด] ตัวตัดสินชุด §1.2: defaultEligibleSql (Prisma.sql) ใช้ \"cancelDecideBy\" < now · ไม่ new Date()/Date.now()/AT TIME ZONE · มี NOT EXISTS คำขอเปิด · ช่วงพัก 24 ชม. (WITHDRAWN/REJECTED · path DEPARTURE_CANCEL) · ช่วงคีย์ 'g'…'h' + เพดาน 3 · หน่วย TRIPS ACTIVE · THB หรือไม่มีเงิน · jobs.ts ใช้ defaultEligibleSql · ไม่มีไฟล์ใหม่ import prisma (F5)", () => {
    const s = stripComments(read(SVC)); const b = fnBody(s, "defaultEligibleSql"); need(b, "ยังไม่มี defaultEligibleSql ใน cancel-departure.ts");
    const bad: string[] = [];
    if (!/Prisma\.sql/.test(b)) bad.push("ไม่ใช่ Prisma.sql"); if (!/"cancelDecideBy"\s*<\s*\$\{/.test(b)) bad.push("ไม่ใช่ cancelDecideBy < now"); if (/new Date\(|Date\.now\(|AT\s+TIME\s+ZONE|\bnow\(\)/i.test(b)) bad.push("อ่านนาฬิกาเอง");
    if (!/'REQUESTED'[\s\S]*'QUOTED'[\s\S]*'APPROVED'[\s\S]*'EXECUTING'[\s\S]*'FAILED'/.test(b)) bad.push("คำขอเปิด 5 สถานะ"); if (!/'WITHDRAWN'[\s\S]*'REJECTED'|'REJECTED'[\s\S]*'WITHDRAWN'/.test(b) || !/DEPARTURE_CANCEL/.test(b)) bad.push("ช่วงพัก");
    if (!/'g'/.test(b) || !/'h'/.test(b)) bad.push("ช่วงคีย์ g…h"); if (!/'TRIPS'/.test(b) || !/'ACTIVE'/.test(b)) bad.push("หน่วย TRIPS ACTIVE"); if (!/'THB'/.test(b)) bad.push("THB");
    if (!/defaultEligibleSql/.test(stripComments(read(JOBS)))) bad.push("jobs.ts ไม่ใช้ defaultEligibleSql");
    const nf = base ? git(["diff", "--name-only", "--diff-filter=A", base.sha, "--", "src"]).split("\n").filter(Boolean) : []; for (const f of nf) if (/import\s*\{[^}]*\bprisma\b[^}]*\}\s*from\s+["']@\/lib\/core\/db["']/.test(read(f))) bad.push(`ไฟล์ใหม่ import prisma: ${f}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("S-6", "[โค้ด] M5 + ป้าย: fileFullRefundInTx รับ by + approveUpTo (late ? 0 : approveUpTo · ไม่มี \"by\" = 'STAFF' ตายตัว) · withdrawForPaymentInTx (ยื่นใหม่ใน payTx) ไม่จด by: \"STAFF\" ตายตัว · defaultResolveOne เรียก fileFullRefundInTx ด้วย SYSTEM_DEFAULT และ settleNoMoneyInTx ด้วย SYSTEM_DEFAULT · ไม่อ่าน consent · ไม่ throw สู่ผู้เรียก (§8.4)", () => {
    const s = stripComments(read(SVC)); const ff = fnBody(s, "fileFullRefundInTx"), wp = fnBody(s, "withdrawForPaymentInTx"), dr = fnBody(s, "defaultResolveOne"); const bad: string[] = [];
    need(dr, "ยังไม่มี defaultResolveOne");
    if (!/approveUpTo/.test(ff) || !/late\s*\?\s*0\s*:\s*\(?\s*[\w.]*approveUpTo/.test(ff)) bad.push("fileFullRefundInTx ไม่มี approveUpTo ตามใบ"); if (/"by"\s*=\s*'STAFF'/.test(ff)) bad.push("fileFullRefundInTx by STAFF ตายตัว");
    if (/by:\s*"STAFF"/.test(wp) || /madeEvt\([^)]*"STAFF"/.test(wp)) bad.push("payTx ยื่นใหม่จด STAFF ตายตัว");
    if (!/fileFullRefundInTx\([\s\S]*SYSTEM_DEFAULT/.test(dr) || !/settleNoMoneyInTx\([\s\S]*SYSTEM_DEFAULT/.test(dr)) bad.push("defaultResolveOne ไม่ใช้ตัวช่วยเดิมด้วย SYSTEM_DEFAULT"); if (/consent/.test(dr)) bad.push("defaultResolveOne อ่าน consent");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("S-7", "[โค้ด] ข้อความ b1 ใหม่ (th/en เทียบฐานของ b1): มีคีย์ใหม่ · คีย์สองภาษาเท่ากัน · ไม่มี อัตโนมัติ/automatic · ไม่มีรหัสดิบ · อังกฤษไม่มีอักษรไทย · มีถ้อยคำตามใบ: \"แจ้งลูกค้าเอง\" (§6.1/§6.2) · \"ร้านต้องตัดสิน\" (§6.2) · \"ระบบจะไม่ยื่นคืนเงินใหม่จนถึง\" (§4)", () => {
    const bj = (f: string) => { try { return flat(parseJson(git(["show", `${base?.sha}:${f}`]))); } catch { return {}; } };
    const bth = bj("src/messages/th/trips.json"), ben = bj("src/messages/en/trips.json");
    const nth = Object.keys(fth).filter((k) => !(k in bth)), nen = Object.keys(fen).filter((k) => !(k in ben)); need(nth.length > 0, "ยังไม่มีข้อความใหม่ของ b1");
    eq([...nth].sort(), [...nen].sort(), "คีย์ใหม่ th/en"); const bad: string[] = [];
    for (const k of nth) { const a = fth[k] ?? "", b = fen[k] ?? ""; if (/อัตโนมัติ/.test(a) || /automatic/i.test(b)) bad.push(`${k}: อัตโนมัติ`); for (const c of RAW_CODES) if (a.includes(c) || b.includes(c)) bad.push(`${k}: รหัสดิบ ${c}`); if (THAI.test(b)) bad.push(`${k}: อังกฤษมีอักษรไทย`); }
    const vals = nth.map((k) => fth[k] ?? ""); for (const p of ["แจ้งลูกค้าเอง", "ร้านต้องตัดสิน", "ระบบจะไม่ยื่นคืนเงินใหม่จนถึง"]) if (!vals.some((v) => v.includes(p))) bad.push(`ไม่มีถ้อยคำ "${p}"`);
    ok(bad.length === 0, bad.slice(0, 8).join(" · "));
  });
  groupLine("S");

  // ═══════════════ P. บริสุทธิ์ ═══════════════
  console.log("\n── P: ตัวช่วยบริสุทธิ์ ──");
  const pureFn = (name: string): AnyFn => { const f = TR?.[name]; need(typeof f === "function", `facade trips ยังไม่มี ${name}`); return f as AnyFn; };
  await st("P-1", "[บริสุทธิ์] defaultRefundKeyOf(b, d, n) = refund:<b>:sys:trips.departureCancelDefault:<d>:g<n> (n 0/1/2) · DEFAULT_GEN_CAP = 3 · DEFAULT_COOLDOWN_MS = 86,400,000", () => {
    const f = pureFn("defaultRefundKeyOf"); eq([f("bk1", "dp1", 0), f("bk1", "dp1", 2), f("x", "y", 1)], [keyOf("bk1", "dp1", 0), keyOf("bk1", "dp1", 2), keyOf("x", "y", 1)], "กุญแจ");
    eq([TR?.DEFAULT_GEN_CAP, TR?.DEFAULT_COOLDOWN_MS], [3, 86_400_000], "ค่าคงที่");
  });
  const RECON_ROWS: Rec[] = [ // §2.1 หลังทุกขั้น (รูปแถวชั่วคราว A6)
    { choice: "REFUND", heldSatang: ONE, request: { status: "APPROVED", amountSatang: ONE }, movedSatang: 0 }, // e1
    { choice: "REFUND", heldSatang: DEP_TRIP2, request: { status: "APPROVED", amountSatang: DEP_TRIP2 }, movedSatang: 0 }, // e2
    { choice: "NO_MONEY", heldSatang: 0, request: null, movedSatang: 0 }, // e3
    { choice: "REFUND", heldSatang: E4_TOTAL, request: { status: "QUOTED", amountSatang: E4_TOTAL }, movedSatang: 0 }, // e4
    { choice: "MOVED", heldSatang: 0, request: null, movedSatang: ONE }, // e5
    { choice: "REFUND", heldSatang: 0, request: { status: "DONE", amountSatang: ONE }, movedSatang: 0 }, // e6
    { choice: "NO_MONEY", heldSatang: 0, request: null, movedSatang: 0 }, // e7
    { choice: "AGENCY_MONEY_HELD", heldSatang: AGENCY_E8, request: null, movedSatang: 0 }, // e8
    { choice: "REFUND", heldSatang: ONE, request: { status: "APPROVED", amountSatang: ONE }, movedSatang: 0 }, // e9 (g1)
    { choice: "REFUND", heldSatang: E4_TOTAL, request: { status: "QUOTED", amountSatang: E4_TOTAL }, movedSatang: 0 }, // e12
  ];
  await st("P-2", "[บริสุทธิ์] depCancelReconOf(แถว §2.1 หลังทุกขั้น) ⇒ held 2,296,000 = คืนแล้ว 410,000 + กำลังคืน 1,376,000 (รออนุมัติ 346,000 · ต้องโอน 1,030,000) + ย้าย 410,000 + ยังรอ 100,000 (รูปแถวชั่วคราว A6)", () => {
    const r = asRec(pureFn("depCancelReconOf")(RECON_ROWS)) ?? {}; eq(Object.fromEntries(Object.keys(RECON).map((k) => [k, r[k]])), RECON, "กระทบยอด");
  });
  await st("P-3", "[บริสุทธิ์] depCancelReconOf: ว่าง ⇒ ทุกช่อง 0 · ทุกช่องจำนวนเต็ม ≥ 0 · held = คืนแล้ว + กำลังคืน + ย้าย + ยังรอ · กำลังคืน = รออนุมัติ + ต้องโอน · EXECUTING/FAILED นับเป็นต้องโอน (ไม่ใช่ QUOTED) · PENDING นับยังรอ", () => {
    const f = pureFn("depCancelReconOf"); const z = asRec(f([])) ?? {}; eq(Object.keys(RECON).map((k) => z[k]), Object.keys(RECON).map(() => 0), "ว่าง");
    const rows: Rec[] = [{ choice: "REFUND", heldSatang: 5_000, request: { status: "EXECUTING", amountSatang: 5_000 }, movedSatang: 0 }, { choice: "REFUND", heldSatang: 7_000, request: { status: "FAILED", amountSatang: 7_000 }, movedSatang: 0 }, { choice: "PENDING", heldSatang: 3_000, request: null, movedSatang: 0 }];
    const r = asRec(f(rows)) ?? {}; const bad: string[] = [];
    for (const k of Object.keys(RECON)) if (!Number.isSafeInteger(r[k]) || num(r[k]) < 0) bad.push(`${k} ${fmt(r[k])}`);
    if (num(r.heldSatang) !== num(r.refundedSatang) + num(r.refundingSatang) + num(r.movedSatang) + num(r.waitingSatang) || num(r.refundingSatang) !== num(r.awaitingApprovalSatang) + num(r.toTransferSatang)) bad.push(`สมการ ${fmt(r)}`);
    if (num(r.toTransferSatang) !== 12_000 || num(r.awaitingApprovalSatang) !== 0 || num(r.waitingSatang) !== 3_000 || num(r.heldSatang) !== 15_000) bad.push(`ค่า ${fmt(r)}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("P");

  // ═══════════════ JB. งานเลยเส้นตาย ═══════════════
  console.log("\n── JB: งานเลยเส้นตาย (§1 · §2) ──");
  let jb1Done = false, jb14Done = false;
  const tA = () => shop("A").t;
  const countRows = async (sql: string, p: unknown[]) => (await q<{ n: number }>(sql, p))[0]?.n ?? -1;
  const snapA = async () => JSON.stringify([
    await q(`SELECT id, status, version, "paidSatang", "refundedSatang", "departureId" FROM "TripBooking" WHERE "tenantId" = $1 ORDER BY id`, [tA()]),
    await q(`SELECT id, choice, "by", "refundRequestId", "updatedAt" FROM "TripDepartureCancelOutcome" WHERE "tenantId" = $1 ORDER BY id`, [tA()]),
    await q(`SELECT id, status, "amountSatang", "updatedAt" FROM "TripRefundRequest" WHERE "tenantId" = $1 ORDER BY id`, [tA()]),
    await q(`SELECT id, status FROM "TripPaymentDue" WHERE "tenantId" = $1 ORDER BY id`, [tA()]),
    await countRows(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "tenantId" = $1`, [tA()]), await countRows(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1`, [tA()]), await countRows(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1`, [tA()]),
    await q(`SELECT id, sold FROM "TripDeparture" WHERE "tenantId" = $1 ORDER BY id`, [tA()]),
  ]);
  /** ตรวจคำขอของงาน: กุญแจ g<n> · by SYSTEM · ป้ายคืนเต็ม · เหตุ/ยอด/pt/VAT จากใบรับจริง · แถวผล REFUND SYSTEM_DEFAULT */
  const checkJobReq = async (b: Bk, n: number, status: string, amount: number, pt: number | null, bad: string[], dep = b.dep) => {
    const rows = await jobReqs(b.id, dep); const r = rows.find((x) => x.idempotencyKey === keyOf(b.id, dep, n));
    if (!r) { bad.push(`${b.key}: ไม่มีคำขอ g${n} (${fmt(rows.map((x) => x.idempotencyKey))})`); return; }
    const c = asRec(r.computed) ?? {}; const rc = await evs(b.id, "RECEIVED"); const vat = rc.reduce((s, x) => s + num(x.vatSatang), 0) - (await evs(b.id, "REFUNDED")).reduce((s, x) => s + num(x.vatSatang), 0);
    const cancelReason = (await depRow(dep)).cancelReason;
    if (r.status !== status || num(r.amountSatang) !== amount || r.by !== "SYSTEM" || c.path !== "DEPARTURE_CANCEL" || c.fullRefund !== true || r.reasonKind !== "EXTERNAL" || r.decidedById !== null || num(r.manualDeltaSatang) !== 0)
      bad.push(`${b.key} g${n}: ${fmt([r.status, r.amountSatang, r.by, c.path, c.fullRefund, r.reasonKind, r.decidedById])}`);
    if (pt !== null && num(c.refundPassThroughSatang) !== pt) bad.push(`${b.key} pt ${c.refundPassThroughSatang} ≠ ${pt}`);
    if (num(c.refundVatSatang) !== vat) bad.push(`${b.key} VAT ${c.refundVatSatang} ≠ Σ ใบรับ ${vat}`);
    if (c.reason !== cancelReason) bad.push(`${b.key} เหตุ ${fmt(c.reason)} ≠ cancelReason`);
    const o = await outOf(b.id, dep); if (o.choice !== "REFUND" || o.by !== "SYSTEM_DEFAULT" || o.refundRequestId !== r.id) bad.push(`${b.key} แถวผล ${fmt([o.choice, o.by, o.refundRequestId === r.id])}`);
  };
  const checkNoMoney = async (b: Bk, bad: string[]) => {
    const o = await outOf(b); const row = await bk(b.id); const du = await dues(b.id);
    if (o.choice !== "NO_MONEY" || o.by !== "SYSTEM_DEFAULT" || row.status !== "CANCELLED" || du.some((x) => !["CANCELLED", "PAID", "WAIVED"].includes(String(x.status)))) bad.push(`${b.key} ${fmt([o.choice, o.by, row.status, du.map((x) => x.status)])}`);
    if ((await reqs(b.id)).length) bad.push(`${b.key} มีคำขอคืนเงิน`);
  };
  await st("JB-1", "[งาน+ฐาน] §2.1 รอบ 1 (NOW_J1 · tenantIds ร้าน A): ผล refunds 4 (e1 e2 e9 e12) · refundsAwaitingApproval 1 (e4) · noMoney 2 (e3 e7) · raced 0 · held {AGENCY_HELD 1} · failed [] · more false · คำขอ/แถวผล/สถานะตามตาราง (e1 410,000 pt 60,000 · e2 210,000 pt 0 · e4 QUOTED 173,000 pt 25,317 · e9 410,000 · e12 123,000 pt 18,000 · g0 ทุกตัว · by SYSTEM · ป้ายคืนเต็ม · VAT = Σ ใบรับ) · e3 e7 NO_MONEY ปิด · งวด e2 ไม่แตะ · dB sold 7 · e5 e6 e8 e10 e11 ไม่แตะ · ไม่มี TripMoneyEvent ใหม่ · ไม่มีอีเวนต์ trips.payment.* · ไม่มี ServiceMessageLog", async () => {
    needFx("A"); needJob();
    const mev0 = await countRows(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "tenantId" = $1`, [tA()]);
    const pay0 = await countRows(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1 AND type LIKE 'trips.payment.%'`, [tA()]);
    const sml0 = await countRows(`SELECT count(*)::int AS n FROM "ServiceMessageLog" WHERE "tenantId" = $1`, [tA()]);
    const d2due0 = (await dues(B("e2").id)).map((x) => `${x.seq}:${x.status}:${x.paidSatang}:${isoOf(x.dueAt)}`);
    const untouched = ["e5", "e6", "e8", "e10", "e11"]; const before: Record<string, string> = {};
    for (const k of untouched) before[k] = JSON.stringify([await bk(B(k).id), await q(`SELECT choice, "by", "refundRequestId", "updatedAt" FROM "TripDepartureCancelOutcome" WHERE "bookingId" = $1 ORDER BY id`, [B(k).id]), (await reqs(B(k).id)).length]);
    const r = await runJob(NOW_J1, [tA()]);
    const bad: string[] = [];
    if (!isDeepStrictEqual(counts(r), [4, 1, 2, 0])) bad.push(`จำนวน ${fmt(counts(r))}`); if (!isDeepStrictEqual(heldOf(r), heldExp({ AGENCY_HELD: 1 }))) bad.push(`held ${fmt(r.held)}`);
    if (failedOf(r).length || r.more !== false) bad.push(`failed/more ${fmt([r.failed, r.more])}`);
    await checkJobReq(B("e1"), 0, "APPROVED", ONE, PARK, bad); await checkJobReq(B("e2"), 0, "APPROVED", DEP_TRIP2, 0, bad); await checkJobReq(B("e4"), 0, "QUOTED", E4_TOTAL, E4_PT, bad);
    await checkJobReq(B("e9"), 0, "APPROVED", ONE, PARK, bad); await checkJobReq(B("e12"), 0, "APPROVED", DEP_ALL1, 18_000, bad);
    const e4pt = (await evs(B("e4").id, "RECEIVED")).reduce((s, x) => s + num(x.passThroughSatang), 0); if (e4pt !== E4_PT) bad.push(`e4 Σ pt ใบรับ ${e4pt}`);
    await checkNoMoney(B("e3"), bad); await checkNoMoney(B("e7"), bad);
    for (const k of ["e1", "e2", "e4", "e9", "e12"]) if ((await bk(B(k).id)).status === "CANCELLED") bad.push(`${k} ถูกปิด`);
    if (!isDeepStrictEqual((await dues(B("e2").id)).map((x) => `${x.seq}:${x.status}:${x.paidSatang}:${isoOf(x.dueAt)}`), d2due0)) bad.push("งวด e2 ถูกแตะ");
    for (const k of untouched) { const now1 = JSON.stringify([await bk(B(k).id), await q(`SELECT choice, "by", "refundRequestId", "updatedAt" FROM "TripDepartureCancelOutcome" WHERE "bookingId" = $1 ORDER BY id`, [B(k).id]), (await reqs(B(k).id)).length]); if (now1 !== before[k]) bad.push(`${k} ถูกแตะ`); }
    const dB = await depRow(D("A.B")); if (num(dB.sold) !== 7) bad.push(`dB sold ${dB.sold}`); await seatInv(D("A.B"), "dB");
    if ((await countRows(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "tenantId" = $1`, [tA()])) !== mev0) bad.push("มี TripMoneyEvent ใหม่");
    if ((await countRows(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1 AND type LIKE 'trips.payment.%'`, [tA()])) !== pay0) bad.push("มีอีเวนต์ trips.payment.*");
    if ((await countRows(`SELECT count(*)::int AS n FROM "ServiceMessageLog" WHERE "tenantId" = $1`, [tA()])) !== sml0) bad.push("มีแถว ServiceMessageLog");
    for (const k of ["e1", "e2", "e3", "e4", "e7", "e9", "e12"]) { const mi = await moneyInv(B(k).id); if (mi.length) bad.push(`${k}: ${mi.join(",")}`); }
    ok(bad.length === 0, bad.join(" · ")); jb1Done = true;
  });
  await st("JB-2", "[งาน] กันซ้ำ: §2.1 รอบ 2 ทันที (NOW_J1) ⇒ ทุกจำนวน 0 · held {AGENCY_HELD 1} · ไม่มีอะไรเปลี่ยนในร้าน A (การจอง/แถวผล/คำขอ/งวด/เงิน/outbox/audit/ที่นั่ง) · Promise.all สองงานบนร้าน D2 (2 มีเงิน 1 ไม่มี) ⇒ รวม refunds 2 noMoney 1 · คำขอติดป้าย 1 ใบต่อการจอง · failed [] · ไม่มี unique violation", async () => {
    needJob(); ok(jb1Done, "JB-1 ไม่ผ่าน"); const s0 = await snapA();
    const r = await runJob(NOW_J1, [tA()]); const bad: string[] = [];
    if (!isDeepStrictEqual(counts(r), [0, 0, 0, 0]) || !isDeepStrictEqual(heldOf(r), heldExp({ AGENCY_HELD: 1 })) || failedOf(r).length || r.more !== false) bad.push(`รอบ 2 ${fmt(r)}`);
    if ((await snapA()) !== s0) bad.push("ร้าน A เปลี่ยนในรอบ 2");
    needFx("D2"); const d2 = shop("D2"); const [x, y] = await withTimeout(Promise.all([runJob(NOW_J1, [d2.t]), runJob(NOW_J1, [d2.t])]), 90_000, "สองงานพร้อมกัน");
    const sum = (k: string) => num(x[k]) + num(y[k]); if (sum("refunds") !== 2 || sum("noMoney") !== 1 || failedOf(x).length + failedOf(y).length) bad.push(`สองงาน ${fmt([counts(x), counts(y), x.failed, y.failed])}`);
    for (const k of ["d2a", "d2b"]) { const f = await flagged(B(k).id); if (f.length !== 1 || f[0]?.idempotencyKey !== keyOf(B(k).id, D("D2.D"), 0)) bad.push(`${k} คำขอ ${f.length}`); }
    if ((await outOf(B("d2u"))).choice !== "NO_MONEY") bad.push("d2u"); await seatInv(D("D2.D"), "D2");
    ok(bad.length === 0, bad.join(" · "));
  });
  let jb7Done = false;
  await st("JB-7", "[งาน+บริการ] M5: §2.1 e12 สลิป 50,000 หลังงาน (T_E12) ⇒ payTx ถอน g0 + ยื่นใหม่ QUOTED 173,000 (กุญแจ depcancel:<b>:refile:<g0>) ในธุรกรรมเดียว · แถวผลยัง SYSTEM_DEFAULT ชี้คำขอใหม่ · audit ยื่นใหม่ (refiledFrom) by SYSTEM_DEFAULT · cancel_choice_made by SYSTEM_DEFAULT · ร้าน C7: งาน g0 APPROVED ของ c7a → สลิป ⇒ เหมือนกัน (ตัวควบคุม STAFF = PC-7)", async () => {
    needJob(); ok(jb1Done, "JB-1 ไม่ผ่าน"); const bad: string[] = [];
    const chk = async (b: Bk, g0: string, amount: number) => {
      const op = await openFlagged(b.id); const o = await outOf(b); const g = await reqRow(g0);
      if (g.status !== "WITHDRAWN" || op.length !== 1 || op[0]?.status !== "QUOTED" || num(op[0]?.amountSatang) !== amount || op[0]?.idempotencyKey !== `depcancel:${b.id}:refile:${g0}`) bad.push(`${b.key} คำขอ ${fmt([g.status, op.map((x) => [x.status, x.amountSatang, x.idempotencyKey])])}`);
      if (o.choice !== "REFUND" || o.by !== "SYSTEM_DEFAULT" || o.refundRequestId !== op[0]?.id) bad.push(`${b.key} แถวผล ${fmt([o.choice, o.by])}`);
      const a = (await choiceAudits(b)).pop(); if (asRec(a?.after)?.by !== "SYSTEM_DEFAULT" || asRec(a?.after)?.refiledFrom !== g0) bad.push(`${b.key} audit ${fmt(a?.after)}`);
      const e = (await madeEvts(b)).pop(); if (asRec(e?.payload)?.by !== "SYSTEM_DEFAULT" || asRec(e?.payload)?.refundRequestId !== op[0]?.id) bad.push(`${b.key} อีเวนต์ ${fmt(e?.payload)}`);
      eq(await moneyInv(b.id), [], `${b.key} ค่าคงที่เงิน`);
    };
    const e12 = B("e12"); const g0 = String((await jobReqs(e12.id, e12.dep))[0]?.id ?? ""); V(await pay(e12, SLIP, T_E12), "สลิป e12"); await chk(e12, g0, E4_TOTAL);
    needFx("C7"); const c = B("c7a"); const r = await runJob(NOW_J1, [shop("C7").t]); if (num(r.refunds) !== 1) bad.push(`C7 งาน ${fmt(counts(r))}`);
    const cg0 = String((await jobReqs(c.id, c.dep))[0]?.id ?? ""); if ((await reqRow(cg0)).status !== "APPROVED") bad.push("c7a g0 ไม่ APPROVED");
    V(await pay(c, SLIP, T_E12), "สลิป c7a"); await chk(c, cg0, num((await bk(c.id)).paidSatang)); // มัดจำ TRIP_ONLY 105,000 + สลิป 50,000
    ok(bad.length === 0, bad.join(" · ")); jb7Done = true;
  });
  await st("JB-14", "[งาน+บริการ+ลิ้นชัก] §2.1 e9 (OQ99 · M3): ร้าน (canDecide) ถอน g0 ที่ NOW_W (ข้อสอบตั้ง updatedAt) ⇒ PENDING · ลิ้นชัก e9 ที่ NOW_W + 1 ชม. coolingUntil = NOW_W + 24 ชม. · งานที่ NOW_W + 23 ชม. ⇒ held {AGENCY_HELD 1 · COOLING 1} ไม่ยื่น · งานที่ NOW_W + 24 ชม. + 1 ms ⇒ refunds 1 = e9 g1 APPROVED 410,000 · g0 WITHDRAWN · รุ่น 2 ใบ", async () => {
    needJob(); ok(jb7Done, "JB-7 ไม่ผ่าน"); const e9 = B("e9"); const g0 = String((await jobReqs(e9.id, e9.dep))[0]?.id ?? ""); const bad: string[] = [];
    V(await withdrawSvc(e9, g0, NOW_W, true), "ถอน e9 g0"); await setUpdated(g0, NOW_W); if ((await outOf(e9)).choice !== "PENDING") bad.push("แถวผล e9 ไม่ PENDING");
    const cc = asRec((await drawerVM(shop("A").owner, e9, addMs(NOW_W, HOUR))).cancelChoice) ?? {}; need("coolingUntil" in cc, "BookingCancelChoiceVM ยังไม่มี coolingUntil");
    if (isoOf(cc.coolingUntil) !== addMs(NOW_W, DAY).toISOString()) bad.push(`coolingUntil ${fmt(cc.coolingUntil)}`);
    const r1 = await runJob(addMs(NOW_W, 23 * HOUR), [tA()]); if (!isDeepStrictEqual(counts(r1), [0, 0, 0, 0]) || !isDeepStrictEqual(heldOf(r1), heldExp({ AGENCY_HELD: 1, COOLING: 1 }))) bad.push(`+23 ชม. ${fmt([counts(r1), r1.held])}`);
    if ((await jobReqs(e9.id, e9.dep)).length !== 1) bad.push("ยื่นในช่วงพัก");
    const r2 = await runJob(addMs(NOW_W, DAY + 1), [tA()]); if (!isDeepStrictEqual(counts(r2), [1, 0, 0, 0]) || !isDeepStrictEqual(heldOf(r2), heldExp({ AGENCY_HELD: 1 }))) bad.push(`+24 ชม. 1 ms ${fmt([counts(r2), r2.held])}`);
    await checkJobReq(e9, 1, "APPROVED", ONE, PARK, bad); if ((await reqRow(g0)).status !== "WITHDRAWN" || (await jobReqs(e9.id, e9.dep)).length !== 2) bad.push("รุ่น e9");
    ok(bad.length === 0, bad.join(" · ")); jb14Done = true;
  });
  groupLine("JB");

  // ═══════════════ RC2. การ์ด/กระทบยอด (dB หลังทุกขั้น) ═══════════════
  console.log("\n── RC2: การ์ดรอบ · กระทบยอด (§6.2) ──");
  const T_CARD = addMs(NOW_W, DAY + 2);
  await st("RC2-1", "[บริการ+หน้า] การ์ด dB หลังทุกขั้น (T_CARD): systemRefund 5 (e1 e2 e4 e9 e12) · systemClosed 2 · notFiled {AGENCY_HELD 1 · อื่น 0} · cooling 0 · recon 2,296,000 = 410,000 + 1,376,000 (346,000 · 1,030,000) + 410,000 + 100,000 · เรนเดอร์ th/en: trips-depcancel-system (5 · 2 · \"แจ้งลูกค้าเอง\") · trips-depcancel-notfiled (1 · \"ร้านต้องตัดสิน\") · ไม่มี trips-depcancel-cooling · trips-depcancel-recon มีทุกยอด · อังกฤษไม่มีอักษรไทย", async () => {
    needJob(); ok(jb14Done, "JB-14 ไม่ผ่าน"); const s = await statusOf(shop("A"), "A.B", T_CARD); need("recon" in s && "notFiled" in s, "DepartureCancelVM.status ยังไม่มี recon/notFiled");
    const bad: string[] = []; const nf = asRec(s.notFiled) ?? {};
    if (num(s.systemRefund) !== 5 || num(s.systemClosed) !== 2 || num(s.cooling) !== 0) bad.push(`จำนวน ${fmt([s.systemRefund, s.systemClosed, s.cooling])}`);
    if (!isDeepStrictEqual(Object.fromEntries(NOTFILED_KEYS.map((k) => [k, num(nf[k] ?? 0)])), { AGENCY_HELD: 1, CURRENCY: 0, OPEN_REFUND: 0, CAP: 0, ANOMALY: 0 })) bad.push(`notFiled ${fmt(nf)}`);
    const rc = asRec(s.recon) ?? {}; if (!isDeepStrictEqual(Object.fromEntries(Object.keys(RECON).map((k) => [k, rc[k]])), RECON)) bad.push(`recon ${fmt(rc)}`);
    for (const L of ["th", "en"] as const) {
      const h = await cardAt(shop("A"), "A.B", T_CARD, L); const sy = unent(byTestid(h, "trips-depcancel-system")), nfx = unent(byTestid(h, "trips-depcancel-notfiled")), re = unent(byTestid(h, "trips-depcancel-recon"));
      if (!/\b5\b/.test(sy) || !/\b2\b/.test(sy) || (L === "th" && !sy.includes("แจ้งลูกค้าเอง"))) bad.push(`${L} system "${sy}"`);
      if (!/\b1\b/.test(nfx) || (L === "th" && !nfx.includes("ร้านต้องตัดสิน"))) bad.push(`${L} notfiled "${nfx}"`);
      if (has(h, "trips-depcancel-cooling")) bad.push(`${L} มี cooling ทั้งที่ 0`);
      for (const v of Object.values(RECON)) if (!re.includes(baht(v))) bad.push(`${L} recon ไม่มี ${baht(v)}`);
      if (L === "en" && THAI.test(unent(byTestid(h, "trips-depcancel-status")))) bad.push("en มีอักษรไทย");
    }
    ok(bad.length === 0, bad.slice(0, 8).join(" · "));
  });
  await st("RC2-2", "[ฐาน] ส่วนประกอบของ recon เทียบ SQL ดิบอิสระ: คืนแล้ว = Σ คำขอ DONE ของแถวผล REFUND · กำลังคืน/รออนุมัติ/ต้องโอน = Σ คำขอ QUOTED+APPROVED+EXECUTING+FAILED / QUOTED / อื่น · ย้าย = Σ after.amountSatang ของ audit cancel_choice MOVE ที่ after.departureId = dB · ยังรอ = Σ (paid − refunded) ของแถวผล PENDING + AGENCY_MONEY_HELD", async () => {
    needJob(); ok(jb14Done, "JB-14 ไม่ผ่าน"); const s = await statusOf(shop("A"), "A.B", T_CARD); need("recon" in s, "ยังไม่มี recon"); const rc = asRec(s.recon) ?? {};
    const dB = D("A.B"), t = tA();
    const sumReq = async (sts: string[]) => (await q<{ n: number }>(`SELECT COALESCE(sum(r."amountSatang"),0)::int AS n FROM "TripDepartureCancelOutcome" o JOIN "TripRefundRequest" r ON r.id = o."refundRequestId" WHERE o."departureId" = $1 AND o.choice = 'REFUND' AND r.status = ANY($2::text[])`, [dB, sts]))[0]?.n;
    const moved = (await q<{ n: number }>(`SELECT COALESCE(sum((after->>'amountSatang')::int),0)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.booking.cancel_choice' AND after->>'choice' = 'MOVE' AND after->>'departureId' = $2`, [t, dB]))[0]?.n;
    const waiting = (await q<{ n: number }>(`SELECT COALESCE(sum(b."paidSatang" - b."refundedSatang"),0)::int AS n FROM "TripDepartureCancelOutcome" o JOIN "TripBooking" b ON b.id = o."bookingId" WHERE o."departureId" = $1 AND o.choice IN ('PENDING','AGENCY_MONEY_HELD')`, [dB]))[0]?.n;
    const raw = { refundedSatang: await sumReq(["DONE"]), refundingSatang: await sumReq(OPEN_REQ), awaitingApprovalSatang: await sumReq(["QUOTED"]), toTransferSatang: await sumReq(["APPROVED", "EXECUTING", "FAILED"]), movedSatang: moved, waitingSatang: waiting };
    eq(raw, { refundedSatang: RECON.refundedSatang, refundingSatang: RECON.refundingSatang, awaitingApprovalSatang: RECON.awaitingApprovalSatang, toTransferSatang: RECON.toTransferSatang, movedSatang: RECON.movedSatang, waitingSatang: RECON.waitingSatang }, "SQL ดิบ = คิดมือ");
    eq(Object.fromEntries(Object.keys(raw).map((k) => [k, rc[k]])), raw, "recon = SQL ดิบ");
  });
  await st("RC2-3", "[ฐาน] MINOR 3 ไขว้ยอดอิสระจากแถวเงิน: Σ ต่อแถวผลของ dB (RECEIVED − REFUNDED ที่ createdAt ≤ แถวผล.createdAt) + ใบรับหลังแถวผล (MOVED: เฉพาะใบรับก่อน แถวผล.at) = recon.heldSatang = 2,296,000 · รวม e12 (เงินเข้าหลังงานอนุมัติ) · ไม่ใช้ตัวเลขของจอ", async () => {
    needJob(); ok(jb14Done, "JB-14 ไม่ผ่าน"); const s = await statusOf(shop("A"), "A.B", T_CARD); need("recon" in s, "ยังไม่มี recon");
    const indep = (await q<{ n: number }>(`SELECT COALESCE(sum(x),0)::int AS n FROM (
      SELECT (SELECT COALESCE(sum(CASE WHEN e.kind = 'RECEIVED' THEN e."amountSatang" ELSE -e."amountSatang" END),0) FROM "TripMoneyEvent" e WHERE e."bookingId" = o."bookingId" AND e.kind IN ('RECEIVED','REFUNDED') AND e."createdAt" <= o."createdAt")
           + (SELECT COALESCE(sum(e."amountSatang"),0) FROM "TripMoneyEvent" e WHERE e."bookingId" = o."bookingId" AND e.kind = 'RECEIVED' AND e."createdAt" > o."createdAt" AND (o.choice <> 'MOVED' OR e."createdAt" < o."at")) AS x
      FROM "TripDepartureCancelOutcome" o WHERE o."departureId" = $1) t`, [D("A.B")]))[0]?.n;
    eq([indep, num(asRec(s.recon)?.heldSatang)], [HELD_ALL, HELD_ALL], "อิสระ/จอ");
  });
  await st("RC2-4", "[อีเวนต์+ลิ้นชัก] offered ของ dB 10 แถวมี decideBy = cancelDecideBy (ISO · §7) · ลิ้นชัก: e1 by SYSTEM_DEFAULT + ป้าย trips-bk-depcancel-by \"ระบบยื่นคืนเงินเต็มเมื่อเลยกำหนด — แจ้งลูกค้าเอง\" · e3 ป้าย \"ระบบปิดการจองเมื่อเลยกำหนด — แจ้งลูกค้าเอง\" · e6 (STAFF) ไม่มีป้าย · coolingUntil null หลังพ้นช่วงพัก (e9) · อังกฤษไม่มีอักษรไทย", async () => {
    needFx("A"); const of = (await outbox("trips.booking.cancel_choice_offered", tA())).filter((e) => asRec(e.payload)?.departureId === D("A.B")); const bad: string[] = [];
    if (of.length !== 10) bad.push(`offered ${of.length}`); const missing = of.filter((e) => isoOf(asRec(e.payload)?.decideBy) !== DECIDE_BY); need(missing.length === 0, `offered ไม่มี decideBy ${missing.length}/${of.length}`);
    needJob(); ok(jb14Done, "JB-14 ไม่ผ่าน"); const o = shop("A").owner;
    const c1 = asRec((await drawerVM(o, B("e1"), T_CARD)).cancelChoice) ?? {}, c9 = asRec((await drawerVM(o, B("e9"), T_CARD)).cancelChoice) ?? {}, c6 = asRec((await drawerVM(o, B("e6"), T_CARD)).cancelChoice) ?? {};
    if (c1.by !== "SYSTEM_DEFAULT" || c6.by !== "STAFF" || c9.coolingUntil !== null) bad.push(`VM ${fmt([c1.by, c6.by, c9.coolingUntil])}`);
    const h1 = await drawerAt(o, B("e1"), T_CARD), h3 = await drawerAt(o, B("e3"), T_CARD), h6 = await drawerAt(o, B("e6"), T_CARD), h1en = await drawerAt(o, B("e1"), T_CARD, "en");
    if (!unent(byTestid(h1, "trips-bk-depcancel-by")).includes("ระบบยื่นคืนเงินเต็มเมื่อเลยกำหนด — แจ้งลูกค้าเอง")) bad.push(`e1 ป้าย "${unent(byTestid(h1, "trips-bk-depcancel-by"))}"`);
    if (!unent(byTestid(h3, "trips-bk-depcancel-by")).includes("ระบบปิดการจองเมื่อเลยกำหนด — แจ้งลูกค้าเอง")) bad.push(`e3 ป้าย "${unent(byTestid(h3, "trips-bk-depcancel-by"))}"`);
    if (has(h6, "trips-bk-depcancel-by")) bad.push("e6 มีป้ายระบบ"); if (!has(h1en, "trips-bk-depcancel-by") || THAI.test(unent(byTestid(h1en, "trips-bk-depcancel-by")))) bad.push("en ป้าย");
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("RC2");

  // ═══════════════ JB (ต่อ) — ข้อแยก ═══════════════
  console.log("\n── JB (ต่อ): ขอบ · แถวข้าม · รุ่น · แข่ง · งบ ──");
  await st("JB-3", "[งาน] ขอบเส้นตาย (N1 · §1.1): ร้าน K (กรุงเทพ) now = decideBy ⇒ ไม่เลือก (noMoney 0 · แถวผล PENDING) · +1 ms ⇒ NO_MONEY · ร้าน J (Asia/Tokyo) cancelDecideBy = 2027-04-17T14:59:59.999Z (สิ้นวันเวลาโตเกียว) · now = นั้น ⇒ ไม่เลือก · +1 ms ⇒ NO_MONEY", async () => {
    needFx("K", "J"); needJob(); const bad: string[] = [];
    for (const [tag, bkey, dby] of [["K", "k1", DECIDE_BY], ["J", "j1", DECIDE_BY_TOKYO]] as const) {
      const s = shop(tag); const a = await runJob(new Date(dby), [s.t]); if (num(a.noMoney) !== 0 || (await outOf(B(bkey))).choice !== "PENDING") bad.push(`${tag} ตรงเส้นตาย ${fmt(counts(a))}`);
      const b = await runJob(addMs(dby, 1), [s.t]); if (num(b.noMoney) !== 1) bad.push(`${tag} +1 ms ${fmt(counts(b))}`); await checkNoMoney(B(bkey), bad);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("JB-4", "[งาน] M1 แถวข้ามไม่อุดหัวคิว: ร้าน E 121 แถวข้าม (USD 40 · คำขอเปิด 40 · ครบ 3 รุ่น 40 · ไม่ขายแล้ว 1 · เส้นตายเก่ากว่า) + แถวปกติ 1 ⇒ รอบเดียว (perTenant ค่าเริ่ม 100): refunds 1 · held {CURRENCY 40 · OPEN_REFUND 40 · CAP 40 · ANOMALY 1} · failed [] · more false · รัน 3 รอบ ⇒ OpsEvent ของงานไม่เพิ่ม · ไม่แตะแถวข้าม · การ์ด E.1 notFiled ตรงกัน", async () => {
    needFx("E"); needJob(); const s = shop("E"); const bad: string[] = [];
    const ops0 = await countRows(`SELECT count(*)::int AS n FROM "OpsEvent" WHERE message LIKE $1 AND "createdAt" >= $2`, [`${JOB}%`, RUN_START]);
    const req0 = await countRows(`SELECT count(*)::int AS n FROM "TripRefundRequest" WHERE "tenantId" = $1`, [s.t]);
    const r = await runJob(NOW_J1, [s.t]); const exp = heldExp({ CURRENCY: 40, OPEN_REFUND: 40, CAP: 40, ANOMALY: 1 });
    if (num(r.refunds) !== 1 || failedOf(r).length || r.more !== false || !isDeepStrictEqual(heldOf(r), exp)) bad.push(`รอบ 1 ${fmt([counts(r), r.held, r.failed, r.more])}`);
    if ((await openFlagged(B("Ep").id)).length !== 1) bad.push("แถวปกติไม่ได้ยื่น");
    for (let i = 0; i < 2; i++) { const x = await runJob(addMs(NOW_J1, (i + 1) * 15 * MIN), [s.t]); if (!isDeepStrictEqual(counts(x), [0, 0, 0, 0]) || !isDeepStrictEqual(heldOf(x), exp) || failedOf(x).length || x.more !== false) bad.push(`รอบ ${i + 2} ${fmt([counts(x), x.held])}`); }
    if ((await countRows(`SELECT count(*)::int AS n FROM "OpsEvent" WHERE message LIKE $1 AND "createdAt" >= $2`, [`${JOB}%`, RUN_START])) !== ops0) bad.push("OpsEvent ของงานเพิ่ม (แถวข้ามถูกรายงานเป็นความล้ม)");
    if ((await countRows(`SELECT count(*)::int AS n FROM "TripRefundRequest" WHERE "tenantId" = $1`, [s.t])) !== req0 + 1) bad.push("มีคำขอเพิ่มนอกแถวปกติ");
    const pend = await countRows(`SELECT count(*)::int AS n FROM "TripDepartureCancelOutcome" WHERE "departureId" = $1 AND choice = 'PENDING'`, [D("E.1")]); if (pend !== 121) bad.push(`แถวข้ามถูกแตะ PENDING ${pend}`);
    const st1 = await statusOf(s, "E.1", NOW_J1); need("notFiled" in st1, "การ์ดยังไม่มี notFiled");
    if (!isDeepStrictEqual(Object.fromEntries(NOTFILED_KEYS.map((k) => [k, num(asRec(st1.notFiled)?.[k] ?? 0)])), { AGENCY_HELD: 0, CURRENCY: 40, OPEN_REFUND: 40, CAP: 40, ANOMALY: 1 })) bad.push(`การ์ด ${fmt(st1.notFiled)}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("JB-5", "[งาน+บริการ] M3 M4 ช่วงพัก/เพดานรุ่น (ร้าน C5): c5a (เงินเข้าหลังยกเลิก) งาน g0 QUOTED → คน REJECT (T1) ⇒ T1 + 23 ชม. COOLING ไม่ยื่น · T1 + 24 ชม. + 1 ms g1 → REJECT → g2 → REJECT ⇒ ไม่ยื่น g3 · held.CAP 1 · การ์ด notFiled.CAP 1 · c5b คำขอที่ร้านยื่นแล้วถอน (นานแล้ว) ⇒ งานยื่น g0 (คำขอของร้านไม่นับรุ่น) · c5c งาน g0 → สลิป (payTx ยื่นใหม่) → REJECT ยื่นใหม่ ⇒ งานยื่น g1 (ยื่นใหม่ของ payTx ไม่นับรุ่น)", async () => {
    needFx("C5"); needJob(); const s = shop("C5"); const a = B("c5a"), b = B("c5b"), c = B("c5c"); const bad: string[] = [];
    const r0 = await runJob(NOW_J1, [s.t]); if (!isDeepStrictEqual(counts(r0), [2, 1, 0, 0])) bad.push(`รอบแรก ${fmt(counts(r0))}`);
    await checkJobReq(a, 0, "QUOTED", num((await bk(a.id)).paidSatang), null, bad); await checkJobReq(b, 0, "APPROVED", ONE, PARK, bad); await checkJobReq(c, 0, "APPROVED", num((await bk(c.id)).paidSatang), null, bad);
    const T1 = addMs(NOW_J1, HOUR);
    const rej = async (bb: Bk, id: string, at: Date) => { V(await reject(bb, id, at), `REJECT ${bb.key}`); await setUpdated(id, at); };
    await rej(a, String((await jobReqs(a.id, a.dep))[0]?.id), T1);
    const cg0 = String((await jobReqs(c.id, c.dep))[0]?.id); V(await pay(c, SLIP, T1), "สลิป c5c"); await setUpdated(cg0, T1);
    const refile = (await openFlagged(c.id))[0]; ok(refile && String(refile.idempotencyKey).includes(":refile:"), `c5c ยื่นใหม่ ${fmt(refile?.idempotencyKey)}`); await rej(c, String(refile?.id), T1);
    const r1 = await runJob(addMs(T1, 23 * HOUR), [s.t]); if (!isDeepStrictEqual(counts(r1), [0, 0, 0, 0]) || num(heldOf(r1).COOLING) !== 2) bad.push(`+23 ชม. ${fmt([counts(r1), r1.held])}`);
    const r2 = await runJob(addMs(T1, DAY + 1), [s.t]); if (num(r2.refunds) + num(r2.refundsAwaitingApproval) !== 2) bad.push(`+24 ชม. ${fmt(counts(r2))}`);
    if (!(await jobReqs(a.id, a.dep)).some((x) => x.idempotencyKey === keyOf(a.id, a.dep, 1))) bad.push("c5a ไม่มี g1"); if (!(await jobReqs(c.id, c.dep)).some((x) => x.idempotencyKey === keyOf(c.id, c.dep, 1))) bad.push("c5c ไม่ได้ g1 (ยื่นใหม่ของ payTx ถูกนับรุ่น?)");
    const T2 = addMs(T1, DAY + HOUR); await rej(a, String((await jobReqs(a.id, a.dep)).find((x) => x.idempotencyKey === keyOf(a.id, a.dep, 1))?.id), T2);
    await runJob(addMs(T2, DAY + 1), [s.t]); const g2 = (await jobReqs(a.id, a.dep)).find((x) => x.idempotencyKey === keyOf(a.id, a.dep, 2)); if (!g2) bad.push("c5a ไม่มี g2");
    const T3 = addMs(T2, DAY + HOUR); if (g2) await rej(a, String(g2.id), T3);
    const r5 = await runJob(addMs(T3, DAY + 1), [s.t]); if ((await jobReqs(a.id, a.dep)).length !== 3 || num(heldOf(r5).CAP) !== 1 || (await outOf(a)).choice !== "PENDING") bad.push(`เพดาน ${fmt([(await jobReqs(a.id, a.dep)).length, r5.held])}`);
    const st5 = await statusOf(s, "C5.D", addMs(T3, DAY + 2)); need("notFiled" in st5, "การ์ดยังไม่มี notFiled"); if (num(asRec(st5.notFiled)?.CAP) !== 1) bad.push(`การ์ด CAP ${fmt(st5.notFiled)}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("JB-6", "[งาน] ย้ายแล้วปลายทางถูกยกเลิกอีก (ร้าน C6): งานยื่น g0 ด้วยกุญแจของรอบใหม่ (prefix C6.2) · ไม่มีคำขอใน prefix ของรอบเดิม · แถวผล MOVED ของรอบเดิมไม่เปลี่ยน · runPaymentDue ไม่ยื่นคำขอเหตุลูกค้า (ไม่ AUTO_RELEASE · A2/D1)", async () => {
    needFx("C6"); needJob(); const s = shop("C6"); const b = B("c6"); const cur: Bk = { ...b, dep: D("C6.2") }; const bad: string[] = [];
    const o1 = JSON.stringify(await outOf(b.id, D("C6.1"))); const r = await runJob(NOW_J1, [s.t]); if (num(r.refunds) !== 1) bad.push(`งาน ${fmt(counts(r))}`);
    await checkJobReq(cur, 0, "APPROVED", num((await bk(b.id)).paidSatang), null, bad); if ((await jobReqs(b.id, D("C6.1"))).length) bad.push("มีคำขอใน prefix รอบเดิม");
    if (JSON.stringify(await outOf(b.id, D("C6.1"))) !== o1) bad.push("แถวผล MOVED เปลี่ยน");
    try { await fn("runPaymentDue")(addMs(NOW_J1, DAY), { tenantIds: [s.t] }); } catch (e) { bad.push(`runPaymentDue throw ${errMsg(e)}`); }
    if ((await reqs(b.id)).some((x) => x.reasonKind === "CUSTOMER")) bad.push("มีคำขอเหตุลูกค้า (AUTO_RELEASE)");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("JB-8", "[งาน+แข่ง] MINOR 1: สลิปเข้าระหว่างที่งานอ่าน (เงิน 0 ⇒ ทาง NO_MONEY) กับที่งานล็อก (ข้อสอบถือล็อกแถวรอบ C8 ไว้จนสลิป commit) ⇒ raced 1 · การจองไม่ถูกปิด · แถวผลยัง PENDING · รอบถัดไป ⇒ REFUND QUOTED (เงินหลังยกเลิก · F1) ยอด = สลิป", async () => {
    needFx("C8"); needJob(); const s = shop("C8"); const b = B("c8"); const bad: string[] = [];
    const cl = await pool.connect(); let job: Promise<Rec> | null = null;
    try {
      await cl.query("BEGIN"); await cl.query(`SELECT id FROM "TripDeparture" WHERE id = $1 FOR UPDATE`, [D("C8.D")]);
      job = runJob(NOW_J1, [s.t]);
      let waited = false; for (let i = 0; i < 200 && !waited; i++) { await new Promise((res) => setTimeout(res, 100)); waited = (await countRows(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND pid <> pg_backend_pid()`, [])) > 0; }
      ok(waited, "งานไม่ไปรอล็อกแถวรอบ (ทาง NO_MONEY ต้องล็อกตัวนับรอบก่อนการจอง · §1.6)");
      V(await withTimeout(pay(b, SLIP, addMs(NOW_J1, -MIN)), 20_000, "สลิประหว่างงานรอ"), "สลิป c8");
    } finally { await cl.query("COMMIT").catch(() => undefined); cl.release(); }
    const r = await withTimeout(job as Promise<Rec>, 60_000, "งานหลังปล่อยล็อก");
    if (num(r.raced) !== 1 || num(r.noMoney) !== 0 || failedOf(r).length) bad.push(`ผล ${fmt([counts(r), r.failed])}`);
    if ((await bk(b.id)).status === "CANCELLED" || (await outOf(b)).choice !== "PENDING") bad.push("การจองถูกปิด/แถวผลเปลี่ยน");
    const r2 = await runJob(addMs(NOW_J1, 15 * MIN), [s.t]); if (num(r2.refundsAwaitingApproval) !== 1) bad.push(`รอบถัดไป ${fmt(counts(r2))}`); await checkJobReq(b, 0, "QUOTED", SLIP, null, bad);
    eq(await moneyInv(b.id), [], "ค่าคงที่เงิน"); await seatInv(D("C8.D"), "C8");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("JB-9", "[งาน] ด่านอนุมัติให้เอง (P6 · M5): c9a ใบรับ rcv:late: ⇒ QUOTED · c9b ผู้จองถูกลบ ⇒ ยื่นได้ APPROVED (คำขอไม่ใช้ข้อมูลบุคคล) · c9c ยอดคืน 420,000 > payable 410,000 (แถวตรง) ⇒ QUOTED ยอด 420,000 · ไม่มีใดอนุมัติเกินยอดขาย", async () => {
    needFx("C9"); needJob(); const r = await runJob(NOW_J1, [shop("C9").t]); const bad: string[] = [];
    if (!isDeepStrictEqual(counts(r), [1, 2, 0, 0]) || failedOf(r).length) bad.push(`ผล ${fmt([counts(r), r.failed])}`);
    await checkJobReq(B("c9a"), 0, "QUOTED", ONE, PARK, bad); await checkJobReq(B("c9b"), 0, "APPROVED", ONE, PARK, bad); await checkJobReq(B("c9c"), 0, "QUOTED", 420_000, PARK, bad);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("JB-10", "[งาน+แข่ง] 5 คู่พร้อมกันบนร้าน X (Promise.all งาน ∥ ร้าน REFUND x1 ∥ ร้าน NO_MONEY x2 ∥ ร้าน MOVE x3 ∥ สลิป x4u x4d ∥ บันทึกโอนคืน x5p) ⇒ เสร็จใน 90 วิ (ไม่มี deadlock) · failed [] · ผลเดียวต่อการจอง (คำขอติดป้ายเปิด ≤ 1 · แถวผลสอดคล้อง) · ผู้แพ้ได้รหัส STATE_CONFLICT (CHOICE_ALREADY_MADE/REFUND_IN_PROGRESS/NOT_CANCELLED_BY_SHOP) หรือ raced · x5p DONE · มีเงิน ⇒ ไม่ NO_MONEY · ค่าคงที่ที่นั่ง/เงิน · รอบถัดไปไม่เหลือ PENDING ที่มีเงิน/ไม่มีเงิน", async () => {
    needFx("X"); needJob(); const s = shop("X"); const t = addMs(NOW_J1, MIN); const bad: string[] = [];
    const [r, a1, a2, a3, a4u, a4d, a5] = await withTimeout(Promise.all([runJob(NOW_J1, [s.t]), resolve(B("x1"), "REFUND", t), resolve(B("x2"), "NO_MONEY", t), move(B("x3"), D("X.T"), t), pay(B("x4u"), SLIP, t), pay(B("x4d"), SLIP, t), execute(B("x5p"), REQ.x5p, t)]), 90_000, "แข่ง 5 คู่");
    if (failedOf(r).length) bad.push(`failed ${fmt(r.failed)}`);
    const loserOk = (x: Rec) => x.ok === true || (x.ok === false && ["STATE_CONFLICT", "CHOICE_ALREADY_MADE", "REFUND_IN_PROGRESS", "NOT_CANCELLED_BY_SHOP"].some((c) => tags(x).includes(c)));
    for (const [k, x] of [["x1", a1], ["x2", a2], ["x3", a3]] as const) if (!loserOk(x)) bad.push(`${k} รหัส ${fmt(x)}`);
    if (a5.ok !== true || (await reqRow(REQ.x5p ?? "")).status !== "DONE") bad.push(`x5p ${fmt(a5)}`);
    for (const k of ["x1", "x3", "x4d", "x5q"]) if ((await openFlagged(B(k).id)).length > 1) bad.push(`${k} คำขอเปิด > 1`);
    const x1o = await outOf(B("x1")); if (x1o.choice !== "REFUND" || (a1.ok === true) === (x1o.by === "SYSTEM_DEFAULT")) bad.push(`x1 ${fmt([x1o.choice, x1o.by, a1.ok])}`);
    const x2o = await outOf(B("x2")); if (x2o.choice !== "NO_MONEY" || (a2.ok === true) === (x2o.by === "SYSTEM_DEFAULT")) bad.push(`x2 ${fmt([x2o.choice, x2o.by, a2.ok])}`);
    const x3o = await outOf(B("x3")); if (a3.ok === true ? x3o.choice !== "MOVED" || (await openFlagged(B("x3").id)).length !== 0 || (await bk(B("x3").id)).departureId !== D("X.T") : x3o.choice !== "REFUND") bad.push(`x3 ${fmt([x3o.choice, a3.ok])}`);
    for (const k of ["x4u", "x4d"]) { const bb = await bk(B(k).id); const o = await outOf(B(k)); if (num(bb.paidSatang) - num(bb.refundedSatang) > 0 && (o.choice === "NO_MONEY" || bb.status === "CANCELLED")) bad.push(`${k} มีเงินแต่ถูกปิด`); if (o.choice === "NO_MONEY" && a4u.ok === true && k === "x4u") bad.push("x4u ปิดทั้งที่รับสลิป"); }
    await runJob(addMs(NOW_J1, 15 * MIN), [s.t]);
    for (const k of ["x1", "x2", "x3", "x4u", "x4d", "x5q"]) if ((await outOf(B(k))).choice === "PENDING") bad.push(`${k} ยัง PENDING หลังรอบถัดไป`);
    const x4d = await bk(B("x4d").id); const op4 = await openFlagged(B("x4d").id); if (op4.length !== 1 || num(op4[0]?.amountSatang) !== num(x4d.paidSatang) || op4[0]?.status !== "QUOTED") bad.push(`x4d ${fmt(op4.map((x) => [x.status, x.amountSatang]))} paid ${x4d.paidSatang}`);
    await seatInv(D("X.D"), "X.D"); await seatInv(D("X.T"), "X.T"); for (const k of ["x1", "x2", "x3", "x4u", "x4d", "x5p", "x5q"]) { const mi = await moneyInv(B(k).id); if (mi.length) bad.push(`${k}: ${mi.join(",")}`); }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("JB-11", "[งาน] งบต่อร้าน/หมุนร้าน (B10 · §1.7): ร้าน G 250 แถว (ไม่มีเงิน) + ร้าน H 1 แถว · perTenant 100 ⇒ รอบ 1: H ปิดแล้ว · G 100 · more true · รอบ 2: G 100 · more true · รอบ 3: G 50 · more false · ครบ 250 · ที่นั่ง G = 0 · deadline ที่ผ่านแล้ว ⇒ ไม่ทำอะไร · more true · ไม่ throw", async () => {
    needFx("GH"); needJob(); const g = shop("G"), h = shop("H"); const bad: string[] = [];
    const closedG = async () => countRows(`SELECT count(*)::int AS n FROM "TripDepartureCancelOutcome" WHERE "departureId" = $1 AND choice = 'NO_MONEY'`, [D("G.D")]);
    const z = await runJob(NOW_J1, [g.t, h.t], { deadline: Date.now() - 1 }); if (num(z.noMoney) !== 0 || z.more !== true || (await closedG()) !== 0) bad.push(`deadline ${fmt([counts(z), z.more])}`);
    const r1 = await runJob(NOW_J1, [g.t, h.t], { perTenant: 100 }); if (num(r1.noMoney) !== 101 || r1.more !== true || (await outOf(B("h1"))).choice !== "NO_MONEY" || (await closedG()) !== 100) bad.push(`รอบ 1 ${fmt([counts(r1), r1.more, await closedG()])}`);
    const r2 = await runJob(addMs(NOW_J1, 15 * MIN), [g.t, h.t], { perTenant: 100 }); if (num(r2.noMoney) !== 100 || r2.more !== true) bad.push(`รอบ 2 ${fmt([counts(r2), r2.more])}`);
    const r3 = await runJob(addMs(NOW_J1, 30 * MIN), [g.t, h.t], { perTenant: 100 }); if (num(r3.noMoney) !== 50 || r3.more !== false || (await closedG()) !== 250) bad.push(`รอบ 3 ${fmt([counts(r3), r3.more, await closedG()])}`);
    if (num((await depRow(D("G.D"))).sold) !== 0) bad.push(`G sold ${(await depRow(D("G.D"))).sold}`); await seatInv(D("G.D"), "G");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("JB-12", "[งาน+ฐาน] PF: EXPLAIN (enable_seqscan off) คิวรีชุด/นับแถวข้ามของงานที่จับได้จริง ⇒ ไม่ Seq Scan TripBooking/TripRefundRequest · จำนวนคำสั่งของงานบนร้าน M (2 มีเงิน · 2 ไม่มี) ≤ 90 (ตรึงจากผลวัด 84 + เผื่อ 6 · ORACLE-EDIT รอบ 1 · เส้นฐาน PC-4 ยังต้องมี)", async () => {
    needFx("M"); needJob(); ok(BASE_REFUND_SQL > 0 && BASE_NOMONEY_SQL > 0, "ไม่มีเส้นฐาน (PC-4)"); const bad: string[] = [];
    const m = await measure(() => runJob(NOW_J1, [shop("M").t])); const r = m.r; if (num(r.refunds) !== 2 || num(r.noMoney) !== 2) bad.push(`ผล ${fmt(counts(r))}`);
    const lim = JB12_SQL_CAP; /* ORACLE-EDIT รอบ 1: ตรึงจากผลวัดของผู้สร้าง r2/r3 = 84 คำสั่ง + เผื่อ 6 (เดิมเพดานชั่วคราว A9 = 172) */ if (m.n > lim) bad.push(`${m.n} คำสั่ง > ${lim}`); console.log(`    ℹ️ งานบนร้าน M: ${m.n} คำสั่ง (เพดาน ${lim})`);
    const cand = m.full.filter((x) => /TripDepartureCancelOutcome/.test(x.query) && /cancelDecideBy/.test(x.query) && /^\s*SELECT/i.test(x.query)); if (!cand.length) bad.push("จับคิวรีชุดไม่ได้");
    for (const c of cand) {
      let params: unknown[] = []; try { params = JSON.parse(c.params) as unknown[]; } catch { bad.push(`params อ่านไม่ได้: ${c.params.slice(0, 60)}`); continue; }
      const cl = await pool.connect();
      try { await cl.query("BEGIN"); await cl.query("SET LOCAL enable_seqscan = off"); const plan = (await cl.query(`EXPLAIN ${c.query}`, params)).rows.map((x) => String(x["QUERY PLAN"])).join("\n"); if (/Seq Scan on "TripBooking"|Seq Scan on "TripRefundRequest"/.test(plan)) bad.push(`Seq Scan: ${c.query.replace(/\s+/g, " ").slice(0, 100)}`); }
      catch (e) { bad.push(`EXPLAIN ล้ม: ${errMsg(e).slice(0, 100)}`); } finally { await cl.query("ROLLBACK").catch(() => undefined); cl.release(); }
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("JB-13", "[งาน] สัญญา §8.2 + ไม่ throw: ผล = { refunds refundsAwaitingApproval noMoney raced (จำนวนเต็ม) · held 6 เหตุพอดี · failed[] {tenantId unitId code count} · more boolean } · ฉีดความล้มของฐาน (trigger บนแถวผลของ f3) ⇒ งานไม่ throw · f1 REFUND f2 NO_MONEY ยังทำ · failed 1 รายการ count 1 ร้าน/หน่วย F · OpsEvent ของงาน 1 แถว (reportFailures ครั้งเดียว) · f3 ยัง PENDING ไม่มีที่นั่งหาย", async () => {
    needFx("F"); needJob(); const s = shop("F"); const bad: string[] = [];
    const ops0 = await countRows(`SELECT count(*)::int AS n FROM "OpsEvent" WHERE message LIKE $1 AND "createdAt" >= $2`, [`${JOB}%`, RUN_START]);
    await pool.query(`CREATE FUNCTION ${TRIGGER_FN}() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN IF NEW."bookingId" = '${B("f3").id}' THEN RAISE EXCEPTION 'qc injected failure'; END IF; RETURN NEW; END $f$`);
    let r: Rec = {};
    try { await pool.query(`CREATE TRIGGER ${TRIGGER_FN} BEFORE UPDATE ON "TripDepartureCancelOutcome" FOR EACH ROW EXECUTE FUNCTION ${TRIGGER_FN}()`); r = await runJob(NOW_J1, [s.t]); } finally { await dropTrigger(); }
    const keys = Object.keys(r).sort(); if (!isDeepStrictEqual(keys, ["failed", "held", "more", "noMoney", "raced", "refunds", "refundsAwaitingApproval"])) bad.push(`ช่องผล ${fmt(keys)}`);
    for (const k of ["refunds", "refundsAwaitingApproval", "noMoney", "raced"]) if (!Number.isSafeInteger(r[k])) bad.push(`${k} ไม่ใช่จำนวนเต็ม`);
    if (!isDeepStrictEqual(Object.keys(asRec(r.held) ?? {}).sort(), [...HELD_KEYS].sort())) bad.push(`held ${fmt(r.held)}`); if (typeof r.more !== "boolean") bad.push("more");
    const f = failedOf(r); if (f.length !== 1 || f[0]?.tenantId !== s.t || f[0]?.unitId !== s.u || !f[0]?.code || num(f[0]?.count) !== 1) bad.push(`failed ${fmt(f)}`);
    if (num(r.refunds) !== 1 || num(r.noMoney) !== 1) bad.push(`ผล ${fmt(counts(r))}`); if ((await outOf(B("f3"))).choice !== "PENDING" || (await bk(B("f3").id)).status === "CANCELLED") bad.push("f3 เปลี่ยน");
    if ((await countRows(`SELECT count(*)::int AS n FROM "OpsEvent" WHERE message LIKE $1 AND "createdAt" >= $2`, [`${JOB}%`, RUN_START])) !== ops0 + 1) bad.push("OpsEvent ไม่ใช่ 1 แถว");
    await seatInv(D("F.D"), "F");
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("JB");

  // ═══════════════ WM. ถอนคำขอเพื่อย้ายรอบ ═══════════════
  console.log("\n── WM: ถอนคำขอเพื่อย้ายรอบ (§4 · OQ99) ──");
  const T_WM = addMs(NOW_J1, HOUR);
  let wm1Done = false;
  const withdrawForm = async (tag: string, b: Bk, now: Date, locale: "th" | "en" = "th") => { const h = await drawerAt(tag, b, now, locale); return { h, frag: byTestid(h, "trips-bk-depcancel-withdraw") }; };
  await st("WM-1", "[งาน+ลิ้นชัก+action+บริการ] w1: งาน g0 APPROVED → ลิ้นชัก (ผู้มี refund.request + approve) มี trips-bk-depcancel-withdraw (hidden requestId = g0 · reason \"ถอนเพื่อย้ายรอบตามที่ลูกค้าแจ้ง\" · ปุ่มมียอด ฿4,100.00 · canWithdrawForMove true · by SYSTEM_DEFAULT) → ส่งฟอร์มจริงผ่าน withdrawTripRefundAction ⇒ WITHDRAWN · แถวผล PENDING · audit trips.refund.withdraw ผู้กระทำ USER → ลิ้นชัก: trips-bk-depcancel-cooling + ฟอร์มย้าย (a2) · coolingUntil = ถอน + 24 ชม. → MOVE ในช่วงพัก ⇒ MOVED", async () => {
    needFx("W"); needJob(); const w = shop("W"); const b = B("w1"); const bad: string[] = [];
    const r = await runJob(NOW_J1, [w.t]); if (num(r.refunds) !== 2 + 1 || failedOf(r).length) bad.push(`งาน ${fmt(counts(r))} (คาด w1 w2 w4 APPROVED · w9 QUOTED)`);
    const g0 = String((await jobReqs(b.id, b.dep))[0]?.id ?? ""); if ((await reqRow(g0)).status !== "APPROVED") bad.push("w1 g0 ไม่ APPROVED");
    const cc = asRec((await drawerVM("wd", b, T_WM)).cancelChoice) ?? {}; need("canWithdrawForMove" in cc, "BookingCancelChoiceVM ยังไม่มี canWithdrawForMove");
    if (cc.canWithdrawForMove !== true || cc.by !== "SYSTEM_DEFAULT") bad.push(`VM ${fmt([cc.canWithdrawForMove, cc.by])}`);
    const { frag } = await withdrawForm("wd", b, T_WM); need(frag, "ไม่มี trips-bk-depcancel-withdraw"); const inp = inputsOf(frag);
    if (inp.requestId !== g0 || inp.reason !== WITHDRAW_REASON || !inp.idempotencyKey) bad.push(`ฟอร์ม ${fmt(inp)}`); if (!unent(frag).includes(baht(ONE))) bad.push(`ปุ่มไม่มียอด "${unent(frag).slice(0, 80)}"`);
    const a = await actWithdraw("wd", w, inp); if (a.ok !== true) bad.push(`action ${fmt(a)}`);
    if ((await reqRow(g0)).status !== "WITHDRAWN" || (await outOf(b)).choice !== "PENDING") bad.push("ไม่ถอน/แถวผลไม่กลับ PENDING");
    const au = (await audits("trips.refund.withdraw", w.t)).filter((x) => x.targetId === g0); if (au.length !== 1 || au[0]?.actorType !== "USER") bad.push(`audit ${fmt(au.map((x) => x.actorType))}`);
    await setUpdated(g0, T_WM); const T_IN = addMs(T_WM, HOUR);
    const cc2 = asRec((await drawerVM(w.owner, b, T_IN)).cancelChoice) ?? {}; if (isoOf(cc2.coolingUntil) !== addMs(T_WM, DAY).toISOString()) bad.push(`coolingUntil ${fmt(cc2.coolingUntil)}`);
    const h2 = await drawerAt(w.owner, b, T_IN); if (!unent(byTestid(h2, "trips-bk-depcancel-cooling")).includes("ระบบจะไม่ยื่นคืนเงินใหม่จนถึง")) bad.push("ไม่มีบรรทัดพัก"); if (!has(h2, "trips-bk-resolve-move")) bad.push("ไม่มีฟอร์มย้าย");
    const mv = await move(b, D("W.T"), addMs(T_IN, HOUR)); if (mv.ok !== true || (await outOf(b.id, D("W.D"))).choice !== "MOVED") bad.push(`MOVE ${fmt(mv)}`);
    ok(bad.length === 0, bad.join(" · ")); wm1Done = true;
  });
  await st("WM-2", "[งาน] w2 ถอน (action) แต่ไม่ย้ายในช่วงพัก ⇒ งานที่ +23 ชม. COOLING ไม่ยื่น · ที่ +24 ชม. + 1 ms ยื่น g1 APPROVED 410,000 · w1 (ย้ายแล้ว) ไม่ถูกแตะทุกรอบ (ไม่มีคำขอใหม่ · แถวผล MOVED · การจองอยู่รอบใหม่)", async () => {
    needJob(); ok(wm1Done, "WM-1 ไม่ผ่าน"); const w = shop("W"); const b = B("w2"); const bad: string[] = [];
    const g0 = String((await jobReqs(b.id, b.dep))[0]?.id ?? ""); const { frag } = await withdrawForm("wd", b, T_WM); const a = await actWithdraw("wd", w, inputsOf(frag)); if (a.ok !== true) bad.push(`action ${fmt(a)}`); await setUpdated(g0, T_WM);
    const w1r = (await reqs(B("w1").id)).length;
    const r1 = await runJob(addMs(T_WM, 23 * HOUR), [w.t]); if (num(r1.refunds) !== 0 || num(heldOf(r1).COOLING) !== 1) bad.push(`+23 ชม. ${fmt([counts(r1), r1.held])}`);
    const r2 = await runJob(addMs(T_WM, DAY + 1), [w.t]); if (num(r2.refunds) !== 1) bad.push(`+24 ชม. ${fmt(counts(r2))}`); await checkJobReq(b, 1, "APPROVED", ONE, PARK, bad);
    if ((await reqs(B("w1").id)).length !== w1r || (await outOf(B("w1").id, D("W.D"))).choice !== "MOVED" || (await bk(B("w1").id)).departureId !== D("W.T")) bad.push("w1 ถูกแตะ");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("WM-3", "[ลิ้นชัก+action+บริการ] สิทธิ์ 4 ระดับ + เงื่อนไขปุ่ม: w5 (ร้านยื่น APPROVED) ⇒ wd เห็นปุ่ม · rq (refund.request อย่างเดียว) · ระดับ \"ใช้งาน\" · \"ดู\" ไม่เห็นปุ่ม · w8 QUOTED ⇒ wd เห็นปุ่ม · w3 DONE · w6 เอเจนซี่ · wn (MOVE_DATE ∉ options) ⇒ ไม่มีปุ่ม (canWithdrawForMove false) · action: none ⇒ FORBIDDEN · rq ถอน w5 (APPROVED ไม่มี canDecide) ⇒ STATE_CONFLICT ไม่เขียน", async () => {
    needFx("W"); const w = shop("W"); const bad: string[] = [];
    const cc5 = asRec((await drawerVM("wd", B("w5"), T_WM)).cancelChoice) ?? {}; need("canWithdrawForMove" in cc5, "BookingCancelChoiceVM ยังไม่มี canWithdrawForMove");
    const seen = async (tag: string, k: string) => { try { return has(await drawerAt(tag, B(k), T_WM), "trips-bk-depcancel-withdraw"); } catch { return false; } };
    if (!(await seen("wd", "w5"))) bad.push("wd ไม่เห็นปุ่ม w5"); if (!(await seen("wd", "w8"))) bad.push("wd ไม่เห็นปุ่ม w8 (QUOTED)");
    for (const tag of ["rq", "use", "view"]) if (await seen(tag, "w5")) bad.push(`${tag} เห็นปุ่ม`);
    for (const k of ["w3", "w6", "wn"]) { if (await seen("wd", k)) bad.push(`${k} มีปุ่ม`); const c = asRec((await drawerVM("wd", B(k), T_WM)).cancelChoice) ?? {}; if (c.canWithdrawForMove !== false) bad.push(`${k} canWithdrawForMove ${fmt(c.canWithdrawForMove)}`); }
    const inp = { requestId: REQ.w5, reason: WITHDRAW_REASON, idempotencyKey: `wm3${hex(6)}` };
    const n0 = await actWithdraw("none", w, inp); if (!(n0.code === "FORBIDDEN" || /forbidden|ไม่มีสิทธิ์/i.test(String(n0.e ?? "")))) bad.push(`none ${fmt(n0)}`);
    const r0 = await actWithdraw("rq", w, { ...inp, idempotencyKey: `wm3${hex(6)}` }); if (!(r0.ok === false && tags(r0).includes("STATE_CONFLICT"))) bad.push(`rq ${fmt(r0)}`);
    if ((await reqRow(REQ.w5 ?? "")).status !== "APPROVED") bad.push("w5 ถูกถอน");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("WM-4", "[action] กันกดซ้ำ + แท็บค้าง: ฟอร์มถอนของ w4 (งาน g0) ส่งพร้อมกัน 3 ครั้ง (กุญแจเดียวต่อการเรนเดอร์ · H2) ⇒ ถอนครั้งเดียว (audit trips.refund.withdraw 1 แถว · ทุกผล ok หรือ replay) · แท็บค้างของ w7 (ร้านยื่น) หลังอีกคนถอนไปแล้ว ⇒ ok:false STATE_CONFLICT · ข้อความ errors.STATE_CONFLICT / errors.FORBIDDEN มีทั้ง th/en", async () => {
    needJob(); ok(wm1Done, "WM-1 ไม่ผ่าน"); const w = shop("W"); const bad: string[] = [];
    const g0 = String((await jobReqs(B("w4").id, B("w4").dep))[0]?.id ?? ""); const { frag } = await withdrawForm("wd", B("w4"), T_WM); need(frag, "ไม่มีฟอร์มถอน"); const inp = inputsOf(frag);
    const rs = await Promise.all([actWithdraw("wd", w, inp), actWithdraw("wd", w, inp), actWithdraw("wd", w, inp)]);
    if (!rs.every((x) => x.ok === true || tags(x).includes("BUSY") || tags(x).includes("STATE_CONFLICT")) || !rs.some((x) => x.ok === true)) bad.push(`ผล ${fmt(rs)}`);
    if ((await audits("trips.refund.withdraw", w.t)).filter((x) => x.targetId === g0).length !== 1 || (await reqRow(g0)).status !== "WITHDRAWN") bad.push("ถอนไม่ใช่ครั้งเดียว");
    const stale = inputsOf((await withdrawForm("wd", B("w7"), T_WM)).frag); V(await withdrawSvc(B("w7"), REQ.w7, T_WM, true), "อีกคนถอน w7");
    const x = await actWithdraw("wd", w, stale); if (!(x.ok === false && tags(x).includes("STATE_CONFLICT"))) bad.push(`แท็บค้าง ${fmt(x)}`);
    if (!fth["errors.STATE_CONFLICT"] || !fen["errors.STATE_CONFLICT"] || !fth["errors.FORBIDDEN"] || !fen["errors.FORBIDDEN"]) bad.push("ไม่มีข้อความ errors.STATE_CONFLICT/FORBIDDEN");
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("WM");

  // ═══════════════ PM สิทธิ์ · AU audit/อีเวนต์/PDPA ═══════════════
  console.log("\n── PM · AU: สิทธิ์ (§8.3) · audit/อีเวนต์/PDPA (§8.4) ──");
  await st("PM-1", "[action+บริการ] §8.3: คำขอของงานไม่มีผู้อนุมัติที่เป็นคน (decidedById null · audit trips.refund.request/approve ผู้กระทำ SYSTEM) · w9 งานยื่น QUOTED ⇒ อนุมัติผ่าน decideTripRefundAction โดย rq (ไม่มี refund.approve) FORBIDDEN · โดย wd ⇒ APPROVED · บันทึกโอนคืนโดย wd (ไม่มี refund.execute) ⇒ FORBIDDEN", async () => {
    needJob(); ok(wm1Done, "WM-1 ไม่ผ่าน"); const w = shop("W"); const bad: string[] = [];
    const g = (await jobReqs(B("w9").id, B("w9").dep))[0]; if (g?.status !== "QUOTED" || g?.decidedById !== null) bad.push(`w9 ${fmt([g?.status, g?.decidedById])}`);
    const reqAud = (await audits("trips.refund.request", w.t)).filter((x) => x.targetId === g?.id); if (reqAud.length !== 1 || reqAud[0]?.actorType !== "SYSTEM") bad.push(`audit request ${fmt(reqAud.map((x) => x.actorType))}`);
    const w2g0 = String((await jobReqs(B("w2").id, B("w2").dep))[0]?.id ?? ""); const ap = (await audits("trips.refund.approve", w.t)).filter((x) => x.targetId === w2g0);
    if (ap.length !== 1 || ap[0]?.actorType !== "SYSTEM") bad.push(`audit approve ของงาน ${fmt(ap.map((x) => x.actorType))}`);
    const path = `/app/u/${w.slug}/trips/bookings`; const di = { requestId: g?.id, decision: "APPROVE", idempotencyKey: `pm${hex(6)}` };
    const no = await runAction(MACT.mod?.decideTripRefundAction, "rq", path, [w.slug, di]); if (!(no.code === "FORBIDDEN" || /forbidden|ไม่มีสิทธิ์/i.test(String(no.e ?? "")))) bad.push(`rq อนุมัติ ${fmt(no)}`);
    const yes = await runAction(MACT.mod?.decideTripRefundAction, "wd", path, [w.slug, { ...di, idempotencyKey: `pm${hex(6)}` }]); if (yes.ok !== true || (await reqRow(String(g?.id))).status !== "APPROVED") bad.push(`wd อนุมัติ ${fmt(yes)}`);
    const ex = await runAction(MACT.mod?.executeTripRefundAction, "wd", path, [w.slug, { requestId: g?.id, idempotencyKey: `pm${hex(6)}` }]); if (!(ex.code === "FORBIDDEN" || /forbidden|ไม่มีสิทธิ์/i.test(String(ex.e ?? "")))) bad.push(`wd โอน ${fmt(ex)}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("AU-1", "[ฐาน] §1.3 §8.4 audit/อีเวนต์ของงาน (ร้าน A): audit trips.booking.cancel_choice ต่อการจองที่งานทำ = actorType SYSTEM · actorId null · after {choice, by SYSTEM_DEFAULT, job trips.departureCancelDefault, departureId, amountSatang, seq, idemKeyHash (≠ กุญแจดิบ)} + REFUND: refundRequestId requestStatus gen · cancel_choice_made by SYSTEM_DEFAULT (+ refundRequestId) · NO_MONEY ได้ trips.booking.cancelled · ไม่มีชนิดอีเวนต์ใหม่ (ไม่มี cancel_settled) · ไม่มีเบอร์/ชื่อผู้จองใน audit/payload ของงาน/ผลงาน/OpsEvent", async () => {
    needJob(); ok(jb14Done, "JB-14 ไม่ผ่าน"); const bad: string[] = []; const pii = Object.values(BK).filter((b) => b.shop.tag === "A").map((b) => b.phone).concat(["ลูกค้าทดสอบ"]);
    for (const k of ["e1", "e2", "e3", "e4", "e7", "e9", "e12"]) {
      const b = B(k); const as = (await choiceAudits(b)).filter((a) => asRec(a.after)?.job === JOB); const isNm = k === "e3" || k === "e7";
      if (!as.length) { bad.push(`${k} ไม่มี audit ของงาน`); continue; }
      for (const a of as) {
        const x = asRec(a.after) ?? {};
        if (a.actorType !== "SYSTEM" || a.actorId !== null || x.by !== "SYSTEM_DEFAULT" || x.departureId !== D("A.B") || x.choice !== (isNm ? "NO_MONEY" : "REFUND") || !Number.isSafeInteger(x.amountSatang) || !Number.isSafeInteger(x.seq) || typeof x.idemKeyHash !== "string" || String(x.idemKeyHash).includes("refund:")) bad.push(`${k} audit ${fmt(x).slice(0, 160)}`);
        if (!isNm && (!x.refundRequestId || !x.requestStatus || !Number.isSafeInteger(x.gen))) bad.push(`${k} audit REFUND ขาดช่อง`);
        if (pii.some((p) => JSON.stringify(x).includes(p))) bad.push(`${k} audit มีข้อมูลบุคคล`);
      }
      const ev = (await madeEvts(b)).filter((e) => asRec(e.payload)?.by === "SYSTEM_DEFAULT"); if (!ev.length || (!isNm && !asRec(ev[0]?.payload)?.refundRequestId)) bad.push(`${k} cancel_choice_made`);
    }
    for (const k of ["e3", "e7"]) if (!(await outbox("trips.booking.cancelled", tA())).some((e) => asRec(e.payload)?.id === B(k).id || asRec(e.payload)?.bookingId === B(k).id)) bad.push(`${k} ไม่มี trips.booking.cancelled`);
    const types = (await q<{ type: string }>(`SELECT DISTINCT type FROM "OutboxEvent" WHERE "tenantId" = $1`, [tA()])).map((x) => x.type);
    if (types.some((t) => /cancel_settled/.test(t))) bad.push("มี cancel_settled");
    const evRows = await q<{ payload: Rec }>(`SELECT payload FROM "OutboxEvent" WHERE "tenantId" = $1 AND type IN ('trips.booking.cancel_choice_made','trips.refund.requested','trips.refund.approved')`, [tA()]); if (evRows.some((e) => pii.some((p) => JSON.stringify(e.payload).includes(p)))) bad.push("payload มีข้อมูลบุคคล");
    const ops = await q<{ detail: string | null; message: string }>(`SELECT detail, message FROM "OpsEvent" WHERE message LIKE $1 AND "createdAt" >= $2`, [`${JOB}%`, RUN_START]); if (ops.some((o) => pii.some((p) => `${o.message}${o.detail ?? ""}`.includes(p)))) bad.push("OpsEvent มีข้อมูลบุคคล");
    const res = JSON.stringify(await runJob(addMs(T_CARD, MIN), [tA()])); if (pii.some((p) => res.includes(p)) || /phone|name/i.test(res)) bad.push("ผลงานมีข้อมูลบุคคล");
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("PM"); groupLine("AU");

  // ═══════════════ ORACLE-EDIT รอบ 1 — WM-5 (M5) · MR (M1–M7 · A13) · RV (รายการ "อ่านจากโค้ดไม่ได้" ของผู้ตรวจเงิน) ═══════════════
  console.log("\n── WM-5 · MR · RV: มติผู้คุมรอบ 3–4 + ผู้ตรวจเงิน ──");
  const realReq = createRequire(import.meta.url);
  const exposed = (): Rec => { ok(qcExposed, "ดักไฟล์ cancel-departure.ts ไม่ได้ (โครงผลคอมไพล์ของ tsx เปลี่ยน?)"); const x = asRec(asRec(realReq(QC_SVC_FILE))?.__qcT16b) ?? {}; for (const k of ["fileFullRefundInTx", "txOf", "lockOutcomeTx"]) ok(typeof x[k] === "function", `ไม่มี ${k} จากไฟล์`); return x; };
  const OPS_SQL = `SELECT detail FROM "OpsEvent" WHERE message LIKE $1 AND "createdAt" >= $2 ORDER BY "createdAt", id`;
  const withTrigger = async <T,>(suffix: string, body: string, f: () => Promise<T>): Promise<T> => {
    const name = `${TRIGGER_FN}_${suffix}`;
    await pool.query(`CREATE FUNCTION ${name}() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN ${body} RETURN NEW; END $f$`);
    try { await pool.query(`CREATE TRIGGER ${name} BEFORE UPDATE ON "TripDepartureCancelOutcome" FOR EACH ROW EXECUTE FUNCTION ${name}()`); return await f(); }
    finally { await pool.query(`DROP TRIGGER IF EXISTS ${name} ON "TripDepartureCancelOutcome"`).catch(() => undefined); await pool.query(`DROP FUNCTION IF EXISTS ${name}()`).catch(() => undefined);
      const left = await countRows(`SELECT count(*)::int AS n FROM pg_trigger WHERE tgname = $1`, [name]); if (left !== 0) throw new AssertFail(`trigger ${name} ยังค้าง`); }
  };
  await st("WM-5", "[ลิ้นชัก] M5 (มติรอบ 4 · ระดับปุ่ม): wd (request + approve + booking.edit) เห็นปุ่มถอนเพื่อย้ายของ w5 (ตัวควบคุม) · wdne (request + approve ไม่มี booking.edit) ไม่เห็น · canWithdrawForMove false · wx (คำขอ APPROVED · MOVE_DATE ∈ options · สินค้าไม่มีรอบปลายทาง) ⇒ wd ไม่เห็นปุ่ม · canWithdrawForMove false", async () => {
    needFx("W"); const bad: string[] = [];
    const seen = async (tag: string, k: string) => has(await drawerAt(tag, B(k), T_WM), "trips-bk-depcancel-withdraw");
    const cw = async (tag: string, k: string) => (asRec((await drawerVM(tag, B(k), T_WM)).cancelChoice) ?? {}).canWithdrawForMove;
    if (!(await seen("wd", "w5")) || (await cw("wd", "w5")) !== true) bad.push("ตัวควบคุม: wd ไม่เห็นปุ่ม w5");
    if ((await seen("wdne", "w5")) || (await cw("wdne", "w5")) !== false) bad.push("wdne (ไม่มี booking.edit) เห็นปุ่ม/canWithdrawForMove ไม่ false");
    const rx = await reqRow(REQ.wx ?? ""); const ox = (await depRow(D("W.X"))).cancelOptions;
    if (rx.status !== "APPROVED" || !JSON.stringify(ox).includes("MOVE_DATE")) bad.push(`ฟิกซ์เจอร์ wx ${fmt([rx.status, ox])}`);
    if ((await seen("wd", "wx")) || (await cw("wd", "wx")) !== false) bad.push("wx (ไม่มีรอบปลายทาง) มีปุ่ม/canWithdrawForMove ไม่ false");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("MR-1", "[บริการ · file-level] M1: fileFullRefundInTx ด้วยผู้กระทำ SYSTEM งานอื่น (trips.paymentDue · trips.qcOtherJob) ไม่ใช่ lateMoney ⇒ STATE_CONFLICT/INTEGRITY · ไม่มีอะไรเขียน (คำขอ · แถวผล · audit · outbox) · ตัวควบคุม: STAFF ⇒ APPROVED 410,000 by STAFF · งานนี้ ⇒ APPROVED 410,000 by SYSTEM_DEFAULT (ทางเรียกเดียวกัน ต่างแค่ผู้กระทำ)", async () => {
    needFx("N"); const X = exposed(); const s = shop("N"); const bad: string[] = [];
    const CAPM = await tryImport("@/lib/modules/trips/capacity"), MONM = await tryImport("@/lib/modules/trips/money");
    const parse = CAPM.mod?.parseCtx as AnyFn, lockB = MONM.mod?.lockMoneyBookingInTx as AnyFn; ok(typeof parse === "function" && typeof lockB === "function", "ไม่มี parseCtx/lockMoneyBookingInTx");
    const cg = { tenantId: s.t, unitId: s.u, tz: s.tz };
    const callFile = async (b: Bk, actor: Rec): Promise<Rec> => {
      const pc = asRec(parse({ tenantId: s.t, unitId: s.u, channel: "COUNTER", actor, now: NOW_J1, locale: "th" })) ?? {}; ok(pc.ok === true, `parseCtx ${fmt(actor)}: ${fmt(pc)}`);
      try { return asRec(await (X.txOf as AnyFn)(cg, async (tx: unknown) => { const lb = await lockB(tx, cg, b.id); const o = asRec(await (X.lockOutcomeTx as AnyFn)(tx, cg, b.dep, b.id)); return (X.fileFullRefundInTx as AnyFn)(tx, pc.c, lb, { kind: "EXTERNAL", reason: "qc M1", key: `qc:m1:${b.id}:${hex(3)}`, outcomeId: o?.id }); })) ?? {}; } catch (e) { return { ok: "THROW", e: errMsg(e) }; }
    };
    const snap = async (b: Bk) => JSON.stringify([await reqs(b.id), await outOf(b), await countRows(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1`, [s.t]), await countRows(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1`, [s.t]), await countRows(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "tenantId" = $1`, [s.t])]);
    for (const job of ["trips.paymentDue", "trips.qcOtherJob"]) {
      const b = B("n1"); const s0 = await snap(b); const r = await callFile(b, { kind: "SYSTEM", job });
      if (!(r.ok === false && r.code === "STATE_CONFLICT" && asRec(r.details)?.reason === "INTEGRITY")) bad.push(`${job}: ${fmt(r)}`);
      if ((await snap(b)) !== s0) bad.push(`${job}: มีการเขียน`);
    }
    const c1 = await callFile(B("n2"), { kind: "STAFF", userId: String(U[s.owner]?.userId) }); const r2 = (await reqs(B("n2").id))[0];
    if (c1.ok !== true || r2?.status !== "APPROVED" || num(r2?.amountSatang) !== ONE || (await outOf(B("n2"))).by !== "STAFF") bad.push(`ตัวควบคุม STAFF ${fmt([c1, r2?.status, r2?.amountSatang])}`);
    const c2 = await callFile(B("n3"), { kind: "SYSTEM", job: JOB }); const r3 = (await reqs(B("n3").id))[0];
    if (c2.ok !== true || r3?.status !== "APPROVED" || num(r3?.amountSatang) !== ONE || (await outOf(B("n3"))).by !== "SYSTEM_DEFAULT") bad.push(`ตัวควบคุมงาน ${fmt([c2, r3?.status])}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("MR-2", "[งาน+แข่งกำหนดลำดับ] M2: ร้าน R2 สองการจอง 410,000 (Y ก่อน X ตามลำดับหน้า) · ข้อสอบถือล็อกการจอง Y ⇒ งานอ่านหน้าแล้วไปรอที่ Y (pg_stat_activity) · ระหว่างนั้นร้านคืน X แล้วถอนเพื่อย้าย (WITHDRAWN · updatedAt = NOW_J1 − 5 นาที) · ปล่อยล็อก ⇒ Y ยื่น · X raced (ช่วงพักใต้ล็อก) · ไม่มีคำขอ 410,000 ใบที่สองของ X · ตัวควบคุม: พ้นช่วงพัก ⇒ งานยื่น X g0 APPROVED 410,000", async () => {
    needFx("R2"); needJob(); const s = shop("R2"); const bad: string[] = [];
    const ord = (await q<{ b: string }>(`SELECT "bookingId" AS b FROM "TripDepartureCancelOutcome" WHERE "departureId" = $1 ORDER BY "bookingId"`, [D("R2.D")])).map((r) => r.b);
    const y = ord[0] === B("r2a").id ? B("r2a") : B("r2b"), x = y === B("r2a") ? B("r2b") : B("r2a"); ok(ord.length === 2 && ord[0] === y.id, `ลำดับ ${fmt(ord)}`);
    const waiting = async () => countRows(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND pid <> pg_backend_pid() AND query ILIKE '%TripBooking%' AND query ILIKE '%FOR UPDATE%'`, []);
    const T_W = addMs(NOW_J1, -5 * MIN); const cl = await pool.connect(); let job: Promise<Rec> | null = null; let reqX = ""; let stillWaiting = 0;
    try {
      await cl.query("BEGIN"); await cl.query(`SELECT id FROM "TripBooking" WHERE id = $1 FOR UPDATE`, [y.id]);
      job = runJob(NOW_J1, [s.t]);
      let w = 0; for (let i = 0; i < 300 && !w; i++) { await new Promise((res) => setTimeout(res, 100)); w = await waiting(); }
      ok(w > 0, "งานไม่ไปรอล็อกการจอง Y");
      reqX = String(V(await withTimeout(resolve(x, "REFUND", addMs(NOW_J1, -10 * MIN)), 30_000, "ร้านคืน X"), "ร้านคืน X").refundRequestId);
      V(await withTimeout(withdrawSvc(x, reqX, T_W, true), 30_000, "ถอน X"), "ร้านถอน X เพื่อย้าย"); await setUpdated(reqX, T_W);
      stillWaiting = await waiting();
    } finally { await cl.query("COMMIT").catch(() => undefined); cl.release(); }
    ok(stillWaiting > 0, "งานไม่ได้รออยู่ตอนร้านถอน (ลำดับไม่ตามแบบ)");
    const r = await withTimeout(job as Promise<Rec>, 90_000, "งานหลังปล่อยล็อก");
    if (num(r.refunds) !== 1 || num(r.raced) !== 1 || failedOf(r).length) bad.push(`ผล ${fmt([counts(r), r.failed])}`);
    await checkJobReq(y, 0, "APPROVED", ONE, PARK, bad);
    const fx2 = await flagged(x.id); if ((await jobReqs(x.id, x.dep)).length !== 0 || fx2.length !== 1 || fx2[0]?.status !== "WITHDRAWN" || num(fx2[0]?.amountSatang) !== ONE || (await outOf(x)).choice !== "PENDING") bad.push(`X ${fmt(fx2.map((z) => [z.status, z.amountSatang, z.idempotencyKey]))} · คำขอของงาน ${(await jobReqs(x.id, x.dep)).length}`);
    const r2 = await runJob(addMs(T_W, DAY + 1), [s.t]); if (num(r2.refunds) !== 1) bad.push(`ตัวควบคุมหลังพัก ${fmt(counts(r2))}`); await checkJobReq(x, 0, "APPROVED", ONE, PARK, bad);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("MR-3", "[งาน] M3: ร้าน R3 แถวล้มถาวร 101 แถว (trigger ชั่วคราว · เส้นตายเก่ากว่า) + แถวปกติ 1 (410,000) ⇒ รอบ 1 (นาฬิกาฉีด 2027 ห่างนาฬิกาจริง) ยื่นแถวปกติ · failed 101 · more false · รายงาน ops: รอบ 1 = 1 แถว · รอบ 2 วันเดียวกัน = ส่วนเกินเท่านั้น (ไม่ซ้ำรอบ 1 · มติรอบ 4) · รวม 2 รอบครบ 101 แถว · รอบ 3 วันเดียวกัน = 0 ใหม่ · วันถัดไป = รายงานใหม่ · แถวล้มยัง PENDING · ที่นั่งไม่หาย", async () => {
    needFx("R3"); needJob(); const s = shop("R3"); const bad: string[] = []; const f0 = B("r3f"), h = B("r3h");
    ok(!h.id.startsWith(f0.id), "id แถวปกติขึ้นต้นด้วย id แถวล้ม");
    const outIds = new Set((await q<{ id: string }>(`SELECT id FROM "TripDepartureCancelOutcome" WHERE "departureId" = $1`, [D("R3.1")])).map((r) => r.id)); ok(outIds.size === 101, `แถวผล R3.1 ${outIds.size}`);
    const reports = async () => (await q<{ detail: string | null }>(OPS_SQL, [`${JOB}%`, RUN_START])).map((o) => { const d = parseJson(o.detail ?? ""); return (Array.isArray(d.rows) ? d.rows : []).map(String).filter((m: string) => outIds.has(m.split("@")[0] ?? "")); }).filter((m) => m.length > 0);
    const DAYN = Math.floor(NOW_J1.getTime() / DAY);
    await withTrigger("m3", `IF NEW."bookingId" LIKE '${f0.id}%' THEN RAISE EXCEPTION 'qc permanent failure'; END IF;`, async () => {
      const r1 = await runJob(NOW_J1, [s.t]); const f1 = failedOf(r1);
      if (num(r1.refunds) !== 1 || r1.more !== false || f1.length !== 1 || num(f1[0]?.count) !== 101) bad.push(`รอบ 1 ${fmt([counts(r1), r1.more, f1])}`);
      if ((await jobReqs(h.id, h.dep)).length !== 1) bad.push("แถวปกติไม่ได้ยื่นในรอบ 1");
      const a1 = await reports(); if (a1.length !== 1 || !a1[0]?.every((m) => m.endsWith(`@${DAYN}`))) bad.push(`รายงานรอบ 1 ${a1.length} (${a1.map((x) => x.length)})`);
      const r2 = await runJob(addMs(NOW_J1, 15 * MIN), [s.t]); if (num(failedOf(r2)[0]?.count) !== 101) bad.push(`รอบ 2 failed ${fmt(r2.failed)}`);
      const a2 = await reports(); const first = new Set(a1[0] ?? []); const later = a2.slice(a1.length).flat();
      if (a2.length - a1.length > 1 || later.some((m) => first.has(m))) bad.push(`รอบ 2 รายงานซ้ำ ${fmt(a2.map((x) => x.length))}`);
      const all = new Set([...first, ...later].map((m) => m.split("@")[0])); if (all.size !== 101) bad.push(`รายงาน 2 รอบรวม ${all.size}/101 แถว`);
      const r3 = await runJob(addMs(NOW_J1, 30 * MIN), [s.t]); if (num(failedOf(r3)[0]?.count) !== 101) bad.push(`รอบ 3 failed ${fmt(r3.failed)}`);
      const a3 = await reports(); if (a3.length !== a2.length) bad.push(`รอบ 3 วันเดียวกันรายงานใหม่ ${a3.length - a2.length}`);
      await runJob(addMs(NOW_J1, DAY), [s.t]); const a4 = await reports(); const nx = a4.slice(a3.length).flat();
      if (!nx.length || !nx.every((m) => m.endsWith(`@${DAYN + 1}`))) bad.push(`วันถัดไปไม่รายงานใหม่ ${fmt(a4.map((x) => x.length))}`);
      console.log(`    ℹ️ M3 รายงาน ops ต่อรอบ (จำนวนแถว): ${fmt(a4.map((x) => x.length))} · นาฬิกาฉีด ${NOW_J1.toISOString()} vs จริง ${new Date().toISOString()}`);
    });
    const pend = await countRows(`SELECT count(*)::int AS n FROM "TripDepartureCancelOutcome" WHERE "departureId" = $1 AND choice = 'PENDING'`, [D("R3.1")]); if (pend !== 101) bad.push(`แถวล้มถูกแตะ PENDING ${pend}`);
    await seatInv(D("R3.1"), "R3.1");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("MR-4", "[งาน+การ์ด+บริการ] M4: r4n paid − refunded = −1,000 · r4s ไม่มีเงินแต่ sold 0 < ที่นั่ง 1 ⇒ งาน 2 รอบ: ไม่ถูกเลือก (refunds/noMoney/raced 0 · failed []) · held {ANOMALY 2} · การ์ด R4.1/R4.2 notFiled.ANOMALY 1 · ไม่มีอะไรเปลี่ยน · ข้อเท็จจริง returnSoldInTx เมื่อ sold < ที่นั่ง (รายงานรหัส · ต้องไม่สำเร็จ · sold ไม่ติดลบ)", async () => {
    needFx("R4"); needJob(); const s = shop("R4"); const n = B("r4n"), u = B("r4s"); const bad: string[] = [];
    const sn = async () => JSON.stringify([await bk(n.id), await bk(u.id), await reqs(n.id), await reqs(u.id), await outOf(n), await outOf(u), (await depRow(D("R4.1"))).sold, (await depRow(D("R4.2"))).sold]);
    const s0 = await sn();
    for (const t of [NOW_J1, addMs(NOW_J1, 15 * MIN)]) { const r = await runJob(t, [s.t]); if (!isDeepStrictEqual(counts(r), [0, 0, 0, 0]) || failedOf(r).length || r.more !== false || !isDeepStrictEqual(heldOf(r), heldExp({ ANOMALY: 2 }))) bad.push(`งาน ${t.toISOString()} ${fmt([counts(r), r.held, r.failed])}`); }
    if ((await sn()) !== s0) bad.push("มีการเปลี่ยนบนแถว ANOMALY");
    for (const d of ["R4.1", "R4.2"]) { const st1 = await statusOf(s, d, NOW_J1); if (num(asRec(st1.notFiled)?.ANOMALY) !== 1) bad.push(`การ์ด ${d} ${fmt(st1.notFiled)}`); }
    const X = exposed(); const CAPM = await tryImport("@/lib/modules/trips/capacity"); const ret = CAPM.mod?.returnSoldInTx as AnyFn; ok(typeof ret === "function", "ไม่มี returnSoldInTx");
    let rs: Rec = {};
    try { const r = asRec(await (X.txOf as AnyFn)({ tenantId: s.t, unitId: s.u, tz: s.tz }, async (tx: unknown) => { const v = await ret(tx, staff(s, NOW_J1), { departureId: D("R4.2"), qty: 1 }); rs = { returned: v }; throw new Error("qc-rollback"); })) ?? {}; if (!rs.returned) rs = { txOf: r }; }
    catch (e) { if (!rs.returned) rs = { thrown: errMsg(e), name: asRec(e)?.constructor ? (e as Error).constructor.name : "", code: String(asRec(e)?.code ?? "") }; }
    const viaShop = await resolve(u, "NO_MONEY", NOW_J1);
    console.log(`    ℹ️ returnSoldInTx (sold 0 · qty 1): ${fmt(rs)} · ทางร้าน NO_MONEY: ${fmt([viaShop.ok, viaShop.code, asRec(viaShop.details)?.reason])}`);
    if (asRec(rs.returned)?.ok === true || viaShop.ok === true) bad.push(`ตัวคืนที่นั่งยอมคืนเกินที่ขาย ${fmt([rs, viaShop])}`);
    if (num((await depRow(D("R4.2"))).sold) !== 0 || (await bk(u.id)).status === "CANCELLED") bad.push("sold/สถานะ r4s เปลี่ยน");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("MR-6", "[บริการ+หน้า] M6: รอบ R6 คำขอ 6 ใบ 410,000 (REQUESTED · QUOTED · APPROVED · EXECUTING · FAILED · DONE · แถวตรง) ⇒ การ์ด: awaitingApproval 2 · approved 3 · recon รออนุมัติ 820,000 · ต้องโอน 1,230,000 · คืนแล้ว 410,000 = depCancelReconOf(แถวดิบ) ทุกช่อง · บรรทัดสถานะ (นอกกระทบยอด) th/en มี 8,200.00 และ 12,300.00 (นิยามเดิม QUOTED/APPROVED เท่านั้น = 1 · 1 · 4,100.00 · 4,100.00)", async () => {
    needFx("R6"); const s = shop("R6"); const bad: string[] = [];
    const st6 = await statusOf(s, "R6.D", NOW_J1); const rc = asRec(st6.recon) ?? {};
    const raw = await q<{ choice: string; status: string | null; amount: number | null; held: number }>(`SELECT o.choice, r.status, r."amountSatang" AS amount, (b."paidSatang" - b."refundedSatang")::int AS held FROM "TripDepartureCancelOutcome" o JOIN "TripBooking" b ON b.id = o."bookingId" LEFT JOIN "TripRefundRequest" r ON r.id = o."refundRequestId" WHERE o."departureId" = $1`, [D("R6.D")]);
    const pure = asRec(pureFn("depCancelReconOf")(raw.map((x) => ({ choice: x.choice, heldSatang: num(x.held), request: x.status ? { status: x.status, amountSatang: num(x.amount) } : null, movedSatang: 0 })))) ?? {};
    eq(Object.fromEntries(Object.keys(RECON).map((k) => [k, rc[k]])), Object.fromEntries(Object.keys(RECON).map((k) => [k, pure[k]])), "recon ของการ์ด = depCancelReconOf(แถวดิบ)");
    const old = { qa: raw.filter((x) => x.status === "QUOTED").length, c: raw.filter((x) => x.status === "APPROVED").length };
    if (num(st6.awaitingApproval) !== 2 || num(st6.approved) !== 3 || num(rc.awaitingApprovalSatang) !== 2 * ONE || num(rc.toTransferSatang) !== 3 * ONE || num(rc.refundedSatang) !== ONE) bad.push(`การ์ด ${fmt([st6.awaitingApproval, st6.approved, rc.awaitingApprovalSatang, rc.toTransferSatang, rc.refundedSatang])}`);
    if (old.qa === 2 && old.c === 3) bad.push("ฟิกซ์เจอร์ไม่แยกนิยามเดิม/ใหม่");
    for (const L of ["th", "en"] as const) {
      const hh = byTestid(await cardAt(s, "R6.D", NOW_J1, L), "trips-depcancel-status"); const re = byTestid(hh, "trips-depcancel-recon"); const line = unent(re ? hh.replace(re, "") : hh);
      if (!line.includes(baht(2 * ONE)) || !line.includes(baht(3 * ONE))) bad.push(`${L} บรรทัดสถานะ "${line.slice(0, 200)}"`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("MR-7", "[งาน] M7: trigger ชั่วคราวทำให้ UPDATE แถวผลของ r7 ได้ 0 แถว (BEFORE UPDATE RETURN NULL) ⇒ งาน failed [{INTEGRITY · 1}] · ไม่มีคำขอ 410,000 · แถวผล PENDING · ไม่มี audit/outbox/เงินใหม่ · ตัวควบคุม: ลบ trigger ⇒ รอบถัดไปยื่น g0 APPROVED 410,000", async () => {
    needFx("R7"); needJob(); const s = shop("R7"); const b = B("r7"); const bad: string[] = [];
    const cnt = async () => JSON.stringify([await countRows(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1`, [s.t]), await countRows(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1`, [s.t]), await countRows(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "tenantId" = $1`, [s.t])]);
    const c0 = await cnt();
    await withTrigger("m7", `IF NEW."bookingId" = '${b.id}' THEN RETURN NULL; END IF;`, async () => {
      const r = await runJob(NOW_J1, [s.t]); const f = failedOf(r);
      if (!isDeepStrictEqual(counts(r), [0, 0, 0, 0]) || f.length !== 1 || f[0]?.code !== "INTEGRITY" || num(f[0]?.count) !== 1 || f[0]?.tenantId !== s.t) bad.push(`ผล ${fmt([counts(r), f])}`);
    });
    if ((await reqs(b.id)).length || (await outOf(b)).choice !== "PENDING" || (await cnt()) !== c0) bad.push(`มีการเขียน ${fmt([(await reqs(b.id)).map((x) => [x.status, x.amountSatang]), (await outOf(b)).choice])}`);
    const r2 = await runJob(addMs(NOW_J1, 15 * MIN), [s.t]); if (num(r2.refunds) !== 1) bad.push(`ตัวควบคุม ${fmt(counts(r2))}`); await checkJobReq(b, 0, "APPROVED", ONE, PARK, bad);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("MR-13", "[งาน+การ์ด] A13: a13 การจองเอเจนซี่มีเงิน 410,000 แถวผล PENDING ⇒ งาน 2 รอบ: ไม่ถูกเลือก (refunds/raced 0 · failed []) · held {AGENCY_HELD 1} · ไม่มีคำขอ · การ์ด notFiled.AGENCY_HELD 1", async () => {
    needFx("R13"); needJob(); const s = shop("R13"); const a = B("a13"); const bad: string[] = [];
    for (const t of [NOW_J1, addMs(NOW_J1, 15 * MIN)]) { const r = await runJob(t, [s.t]); if (!isDeepStrictEqual(counts(r), [0, 0, 0, 0]) || failedOf(r).length || !isDeepStrictEqual(heldOf(r), heldExp({ AGENCY_HELD: 1 }))) bad.push(`งาน ${fmt([counts(r), r.held, r.failed])}`); }
    if ((await reqs(a.id)).length || (await outOf(a)).choice !== "PENDING") bad.push("a13 ถูกแตะ");
    const st1 = await statusOf(s, "R13.D", NOW_J1); if (num(asRec(st1.notFiled)?.AGENCY_HELD) !== 1) bad.push(`การ์ด ${fmt(st1.notFiled)}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("MR");
  await st("RV-1", "[ฐาน+งาน] m9 เขตเวลาของฐานเลน: SHOW timezone (pool และ Prisma) · ถอนจริง (updatedAt = now() ของฐาน) ⇒ updatedAt ตีความเป็น UTC ห่างนาฬิกาจริง ≤ 5 นาที · coolingUntil ของลิ้นชัก = ถอน + 24 ชม. (±5 นาที) · งานที่ถอน + 23 ชม. ⇒ COOLING 1 ไม่ยื่น · ที่ถอน + 24 ชม. + 2 นาที ⇒ ยื่น g0 APPROVED 410,000 (ช่วงพัก 24 ชม. จริง) — ไม่ใช่ UTC ⇒ ข้อบกพร่องของผลิตภัณฑ์ (แดงค้าง)", async () => {
    needFx("TZ"); needJob(); const s = shop("TZ"); const b = B("tz1"); const bad: string[] = [];
    const tzPool = (await q<{ tz: string }>(`SELECT current_setting('TimeZone') AS tz`))[0]?.tz;
    const tzPrisma = (await (qcPrisma as unknown as { $queryRawUnsafe: (s: string) => Promise<{ tz: string }[]> }).$queryRawUnsafe(`SELECT current_setting('TimeZone') AS tz`))[0]?.tz;
    const src = (await q<{ setting: string; source: string; boot_val: string }>(`SELECT setting, source, boot_val FROM pg_settings WHERE name = 'TimeZone'`))[0];
    const t0 = Date.now(); V(await withdrawSvc(b, REQ.tz1, new Date(), true), "ถอน tz1 (นาฬิกาจริง)"); const t1 = Date.now();
    const u = num((await q<{ ms: string }>(`SELECT (extract(epoch from "updatedAt") * 1000)::bigint AS ms FROM "TripRefundRequest" WHERE id = $1`, [REQ.tz1]))[0]?.ms);
    console.log(`    ℹ️ TimeZone pool=${tzPool} prisma=${tzPrisma} pg_settings=${fmt(src)} · updatedAt(UTC) − นาฬิกาจริง = ${u - t1} ms`);
    // ผู้เขียนข้อสอบรอบ 1 (แก้ข้อของตัวเองหลังรันแรก): ตัดสินจากออฟเซ็ตของโซน (GMT = UTC = ออฟเซ็ต 0 ตลอดปี) ไม่ใช่ชื่อโซน
    const offOf = async (tz: string | undefined) => (await q<{ o: string; d: boolean }>(`SELECT utc_offset::text AS o, is_dst AS d FROM pg_timezone_names WHERE name = $1`, [tz ?? ""]))[0];
    for (const [w, tz] of [["pool", tzPool], ["Prisma", tzPrisma]] as const) { const o = await offOf(tz); if (!o || o.o !== "00:00:00") bad.push(`SHOW timezone (${w}) = ${tz} ออฟเซ็ต ${fmt(o)}`); }
    if (u < t0 - 5 * MIN || u > t1 + 5 * MIN) bad.push(`ข้อบกพร่อง: updatedAt ห่างนาฬิกาจริง ${Math.round((u - t1) / MIN)} นาที`);
    const cc = asRec((await drawerVM(s.owner, b, new Date(t1 + HOUR))).cancelChoice) ?? {}; const cu = new Date(String(cc.coolingUntil ?? "x")).getTime();
    if (!(Math.abs(cu - (t1 + DAY)) <= 5 * MIN)) bad.push(`coolingUntil ${fmt(cc.coolingUntil)} ≠ ถอน + 24 ชม. (${new Date(t1 + DAY).toISOString()})`);
    const r1 = await runJob(new Date(t1 + 23 * HOUR), [s.t]); if (!isDeepStrictEqual(counts(r1), [0, 0, 0, 0]) || num(heldOf(r1).COOLING) !== 1) bad.push(`+23 ชม. ${fmt([counts(r1), r1.held])}`);
    const r2 = await runJob(new Date(t1 + DAY + 2 * MIN), [s.t]); if (num(r2.refunds) !== 1 || num(heldOf(r2).COOLING) !== 0) bad.push(`ข้อบกพร่อง: +24 ชม. 2 นาที ยังไม่ยื่น ${fmt([counts(r2), r2.held])}`);
    await checkJobReq(b, 0, "APPROVED", ONE, PARK, bad);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("RV-2", "[ฐาน+งาน] collation ของช่วงกุญแจ 'g'…'h': รายงาน collation ของคอลัมน์/ฐาน · co1 มีคำขอล่อ 2 ใบ (…<d>gz:g0 · …<d>:G0 — นอกช่วงเมื่อเทียบตามรหัสอักขระ) ⇒ งานยื่น g0 (ไม่ใช่ g2) APPROVED 410,000 · นิพจน์เดียวกับงานในฐานจัดกุญแจล่อนอกช่วงและ g0–g2 ในช่วง", async () => {
    needFx("CO"); needJob(); const s = shop("CO"); const b = B("co1"); const bad: string[] = [];
    const coll = (await q<{ coll: string | null }>(`SELECT c.collname AS coll FROM pg_attribute a JOIN pg_class t ON t.oid = a.attrelid JOIN pg_namespace ns ON ns.oid = t.relnamespace LEFT JOIN pg_collation c ON c.oid = a.attcollation WHERE ns.nspname = current_schema() AND t.relname = 'TripRefundRequest' AND a.attname = 'idempotencyKey'`))[0]?.coll;
    const db = (await q<{ datcollate: string; datctype: string }>(`SELECT datcollate, datctype FROM pg_database WHERE datname = current_database()`))[0];
    const pre = prefixOf(b.id, b.dep);
    const inr = await q<{ k: string; i: boolean }>(`SELECT k, (k >= $2 AND k < $3) AS i FROM (SELECT r."idempotencyKey" AS k FROM "TripRefundRequest" r WHERE r."bookingId" = $1 UNION ALL SELECT unnest($4::text[])) z`, [b.id, `${pre}g`, `${pre}h`, [`${pre}g0`, `${pre}g2`, `${pre}g10`]]);
    console.log(`    ℹ️ collation คอลัมน์ idempotencyKey = ${coll ?? "(ค่าเริ่มของฐาน)"} · ฐาน datcollate=${db?.datcollate} ctype=${db?.datctype} · ในช่วง: ${fmt(inr.map((x) => [x.k.slice(pre.length - 3), x.i]))}`);
    for (const x of inr) { const want = x.k.startsWith(`${pre}g`); if (x.i !== want) bad.push(`${x.k.slice(pre.length - 3)} ในช่วง ${x.i}`); }
    const r = await runJob(NOW_J1, [s.t]); if (num(r.refunds) !== 1) bad.push(`งาน ${fmt(counts(r))}`); await checkJobReq(b, 0, "APPROVED", ONE, PARK, bad);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("RV-3", "[งาน+outbox] ระบายคิวจริง: ร้าน O (o1 410,000 · o2 ไม่มีเงิน) · ระบายอีเวนต์ค้างของร้านก่อน (เส้นฐาน) → งานรอบ 1 (refunds 1 · noMoney 1) → ระบายอีเวนต์ของงานด้วย consumers ของ outbox-consumers (ตัวจริง) ⇒ ทุกชนิด (cancel_choice_made · refund.requested · refund.approved · booking.cancelled) มีตัวรับและไม่ล้ม · ไม่มีแถว ServiceMessageLog · AccountJournalEntry · AccountDocument · AccountDocumentPayment · TripMoneyEvent ใหม่", async () => {
    needFx("O"); needJob(); const s = shop("O"); const bad: string[] = [];
    const OC = await tryImport("@/lib/outbox-consumers"); const cons = asRec(OC.mod?.consumers); ok(cons, `โหลด outbox-consumers ไม่ได้ (${OC.err.slice(0, 100)})`);
    const MH = await tryImport("@/lib/member-hooks"); const reg = MH.mod?.registerMemberHooks; if (typeof reg === "function") (reg as AnyFn)();
    const done = new Set<string>();
    const drain = async () => { const ran: string[] = [], errs: string[] = [];
      for (const e of await q<Rec>(`SELECT * FROM "OutboxEvent" WHERE "tenantId" = $1 AND status = 'PENDING' ORDER BY "createdAt", id`, [s.t])) {
        const id = String(e.id); if (done.has(id)) continue; done.add(id); const h = cons?.[String(e.type)];
        if (typeof h !== "function") { errs.push(`ไม่มีตัวรับ ${e.type}`); continue; }
        try { await (h as AnyFn)(e); ran.push(String(e.type)); } catch (x) { errs.push(`${e.type}: ${errMsg(x).slice(0, 80)}`); }
      } return { ran, errs }; };
    const TABLES = ["ServiceMessageLog", "AccountJournalEntry", "AccountDocument", "AccountDocumentPayment", "TripMoneyEvent"];
    const counts0 = async () => { const o: Record<string, number> = {}; for (const t of TABLES) o[t] = (await cols(t)).some((c) => c.column_name === "tenantId") ? await countRows(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = $1`, [s.t]) : -1; return o; };
    const base = await drain(); const c0 = await counts0();
    const r = await runJob(NOW_J1, [s.t]); if (num(r.refunds) !== 1 || num(r.noMoney) !== 1) bad.push(`งาน ${fmt(counts(r))}`);
    const jobDrain = await drain(); const c1 = await counts0();
    console.log(`    ℹ️ ระบายเส้นฐาน ${base.ran.length} (${base.errs.length} พลาด) · อีเวนต์ของงาน ${fmt(jobDrain.ran)} · ตาราง ${fmt(c1)}`);
    for (const t of ["trips.booking.cancel_choice_made", "trips.refund.requested", "trips.refund.approved", "trips.booking.cancelled"]) if (!jobDrain.ran.includes(t)) bad.push(`ไม่ได้ระบาย ${t}`);
    if (jobDrain.errs.length) bad.push(`ระบายล้ม ${jobDrain.errs.join(" · ")}`);
    if (c1.ServiceMessageLog === -1 || c1.TripMoneyEvent === -1) bad.push("ตาราง ServiceMessageLog/TripMoneyEvent ไม่มี tenantId");
    if (!isDeepStrictEqual(c1, c0)) bad.push(`มีแถวใหม่หลังระบาย ${fmt([c0, c1])}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("WM"); groupLine("RV");

  // ═══════════════ ORACLE-EDIT ผู้เขียนข้อสอบรอบ 3 (มติรอบ 5–6 Q1–Q4 · S-8 บนข้อความที่เรนเดอร์) — ทุกข้อเรนเดอร์จากแถวจริง (loadDeparturePanelVM / loadBookingDetailVM → คอมโพเนนต์จริง) ═══════════════
  console.log("\n── Q1–Q4 · S8R: ถังต้องตรวจ · ถ้อยคำเงิน · เหตุ QUOTED · ขั้นยืนยันถอน · S-8 บนข้อความที่เรนเดอร์ ──");
  const txtOf = (frag: string) => decode(frag.replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  const nodesOf = (frag: string): string[] => frag.split(/<!--[\s\S]*?-->|<[^>]+>/).map((x) => decode(x).replace(/\s+/g, " ").trim()).filter(Boolean);
  /** ข้อความของคีย์ผ่าน ICU จริง (NextIntlClientProvider + useTranslations · ข้อความ th/en ของไฟล์จริง) */
  const icu = (locale: "th" | "en", key: string, v: Rec = {}): string => { const C = () => ((RX?.intl.useTranslations as AnyFn)("trips") as AnyFn)(key, v); return txtOf(wrap((RX?.react.createElement as AnyFn)(C, {}), locale)); };
  const B1_CARD_IDS = ["trips-depcancel-system", "trips-depcancel-notfiled", "trips-depcancel-cooling", "trips-depcancel-recon"];
  const B1_DRAWER_IDS = ["trips-bk-depcancel-by", "trips-bk-depcancel-cooling", "trips-bk-depcancel-quoted-why", "trips-bk-depcancel-anomaly", "trips-bk-depcancel-withdraw-step"];
  const fragsOf = (html: string, ids: string[]): string[] => { const out: string[] = []; for (const id of ids) { let i = html.indexOf(`data-testid="${id}"`); while (i >= 0) { const f = byTestid(html.slice(html.lastIndexOf("<", i)), id); if (f) out.push(f); i = html.indexOf(`data-testid="${id}"`, i + 1); } } return out; };
  const moneyOf = (s: string): number[] => [...s.matchAll(/(?:฿|THB )(-?[\d,]+\.\d{2})/g)].map((m) => Math.round(Number((m[1] ?? "").replace(/,/g, "")) * 100));
  const COOL_H = () => num(needTrips().DEFAULT_COOLDOWN_MS) / 3_600_000;
  /** ข้อความที่เรนเดอร์ (เก็บไว้ให้ S8R + รายงาน) */
  const RENDERED: { what: string; locale: "th" | "en"; html: string; bk?: Bk }[] = [];
  /** bk = ลิ้นชักของการจองนี้ ⇒ S8R ยกเว้น withdrawEffect ด้วยยอดของคำขอจริงที่แถวผลชี้ (ไม่ใช่ตัวเลขบนจอ) */
  const keep = (what: string, locale: "th" | "en", html: string, bk0?: Bk) => { RENDERED.push({ what, locale, html, ...(bk0 ? { bk: bk0 } : {}) }); return html; };
  const indepHeld = async (dep: string) => (await q<{ n: number }>(`SELECT COALESCE(sum(x),0)::int AS n FROM (
      SELECT (SELECT COALESCE(sum(CASE WHEN e.kind = 'RECEIVED' THEN e."amountSatang" ELSE -e."amountSatang" END),0) FROM "TripMoneyEvent" e WHERE e."bookingId" = o."bookingId" AND e.kind IN ('RECEIVED','REFUNDED') AND e."createdAt" <= o."createdAt")
           + (SELECT COALESCE(sum(e."amountSatang"),0) FROM "TripMoneyEvent" e WHERE e."bookingId" = o."bookingId" AND e.kind = 'RECEIVED' AND e."createdAt" > o."createdAt" AND (o.choice <> 'MOVED' OR e."createdAt" < o."at")) AS x
      FROM "TripDepartureCancelOutcome" o WHERE o."departureId" = $1) t`, [dep]))[0]?.n ?? NaN;
  const netOfEvents = async (bid: string) => (await evs(bid)).reduce((s0, e) => s0 + (e.kind === "RECEIVED" ? num(e.amountSatang) : e.kind === "REFUNDED" ? -num(e.amountSatang) : 0), 0);
  /** สมการบนจอ: ยอดแรก = ผลรวมของ คืนแล้ว + กำลังคืน + ย้าย + ยังรอ (+ ต้องตรวจ) — ตัวเลขอ่านจากข้อความที่เรนเดอร์ (ไม่ใช่ VM) */
  const screenIdentity = (recon: string): { held: number; parts: number; ok: boolean; n: number[] } => {
    const n = moneyOf(recon); // held refunded refunding x y moved waiting [p q] [review]
    const review = /ต้องตรวจ|needs review/.test(recon) ? (n[n.length - 1] ?? NaN) : 0;
    const parts = (n[1] ?? NaN) + (n[2] ?? NaN) + (n[5] ?? NaN) + (n[6] ?? NaN) + review;
    return { held: n[0] ?? NaN, parts, ok: n[0] === parts && n[2] === (n[3] ?? NaN) + (n[4] ?? NaN), n };
  };
  const BRIEF_TH = `เงินที่รับไว้ ฿${baht(HELD_ALL)} = คืนแล้ว ฿${baht(RECON.refundedSatang)} + กำลังคืน ฿${baht(RECON.refundingSatang)} (รออนุมัติ ฿${baht(RECON.awaitingApprovalSatang)} · ต้องโอน ฿${baht(RECON.toTransferSatang)}) + ย้ายไปรอบอื่น ฿${baht(RECON.movedSatang)} + ยังรอ ฿${baht(RECON.waitingSatang)}`;
  const BRIEF_EN = `Money received THB ${baht(HELD_ALL)} = refunded THB ${baht(RECON.refundedSatang)} + being refunded THB ${baht(RECON.refundingSatang)} (awaiting approval THB ${baht(RECON.awaitingApprovalSatang)} · to transfer THB ${baht(RECON.toTransferSatang)}) + moved to another departure THB ${baht(RECON.movedSatang)} + still waiting THB ${baht(RECON.waitingSatang)}`;
  let qaReady = false;

  await st("Q1-1", "[หน้า] §2.1 dB (ไม่มี ANOMALY · T_CARD): ข้อความกระทบยอดที่เรนเดอร์ th = สมการของใบ §2.1 ทุกตัวอักษร + วงเล็บแยก \"ยังรอ\" (รอทางเลือก 0 ราย ฿0.00 · เอเจนซี่ถือเงิน 1 ราย ฿1,000.00) · en ตามถ้อยคำที่ผู้คุมรับ (รอบ 6) · ไม่มีบรรทัด \"ต้องตรวจ\"/needs review · recon.reviewCount 0 · ตัวควบคุม: ตัวตรวจสมการบนจอแดงเมื่อยอดคลาด 1 สตางค์", async () => {
    needJob(); ok(jb14Done, "JB-14 ไม่ผ่าน"); const bad: string[] = [];
    const s = await statusOf(shop("A"), "A.B", T_CARD); const rc = asRec(s.recon) ?? {}; need("reviewCount" in rc, "recon ยังไม่มี reviewCount (Q1)");
    if (num(rc.reviewCount) !== 0 || num(rc.reviewSatang) !== 0) bad.push(`review ${fmt([rc.reviewCount, rc.reviewSatang])}`);
    const exp = { th: `${BRIEF_TH} (รอทางเลือก 0 ราย ฿0.00 · เอเจนซี่ถือเงิน 1 ราย ฿${baht(AGENCY_E8)})`, en: `${BRIEF_EN} (awaiting a choice: 0 bookings THB 0.00 · agency holds the money: 1 booking THB ${baht(AGENCY_E8)})` };
    for (const L of ["th", "en"] as const) {
      const h = keep("card dB", L, await cardAt(shop("A"), "A.B", T_CARD, L)); const re = txtOf(byTestid(h, "trips-depcancel-recon"));
      if (re !== exp[L]) bad.push(`${L} กระทบยอด "${re}" ≠ "${exp[L]}"`);
      if (/ต้องตรวจ|needs review/i.test(re)) bad.push(`${L} มีบรรทัดต้องตรวจ`);
      const si = screenIdentity(re); if (!si.ok || si.held !== HELD_ALL) bad.push(`${L} สมการบนจอ ${fmt(si)}`);
      console.log(`    ℹ️ การ์ด dB ${L} (แถวจริง · T_CARD): "${txtOf(byTestid(h, "trips-depcancel-status"))}"`);
    }
    const ctl = screenIdentity(exp.th.replace(`฿${baht(HELD_ALL)}`, `฿${baht(HELD_ALL + 1)}`)); if (ctl.ok) bad.push("ตัวควบคุม: ตัวตรวจสมการไม่จับยอดคลาด 1 สตางค์");
    ok(bad.length === 0, bad.join(" · "));
  });

  await st("Q1-2", "[งาน+ฐาน+หน้า] ร้าน QA = §2.1 ซ้ำทุกขั้น + ANOMALY 3 ราย (qan paid − refunded = −1,000 จากใบเงินจริง · qas ไม่มีเงิน ที่นั่ง 99 > sold · qac จ่าย 410,000 แต่ไม่ขายแล้ว): งาน NOW_J1 [4,1,2,0] held {AGENCY_HELD 1 · ANOMALY 3} → สลิป qe12 → ถอน qe9 → งาน +24 ชม. 1 ms [1,0,0,0] · การ์ด QA.B (T_CARD): ส่วนของ §2.1 ทุกถังเท่า dB · reviewCount 3 · สมการ received = คืนแล้ว + กำลังคืน + ย้าย + ยังรอ + ต้องตรวจ ลงตัวถึงสตางค์กับยอดอิสระจากใบเงิน (TripMoneyEvent ต่อแถวผล · แบบ RC2-3) ทั้งใน VM และข้อความที่เรนเดอร์ th/en · ต้องตรวจ = Σ ใบเงินสุทธิของ 3 ราย", async () => {
    needFx("QA"); needJob(); const qa = shop("QA"); const bad: string[] = [];
    const r1 = await runJob(NOW_J1, [qa.t]); if (!isDeepStrictEqual(counts(r1), [4, 1, 2, 0]) || !isDeepStrictEqual(heldOf(r1), heldExp({ AGENCY_HELD: 1, ANOMALY: 3 })) || failedOf(r1).length) bad.push(`งาน NOW_J1 ${fmt([counts(r1), r1.held, r1.failed])}`);
    V(await pay(B("qe12"), SLIP, T_E12), "สลิป qe12");
    const g0 = String((await jobReqs(B("qe9").id, B("qe9").dep))[0]?.id ?? ""); V(await withdrawSvc(B("qe9"), g0, NOW_W, true), "ถอน qe9 g0"); await setUpdated(g0, NOW_W);
    for (const L of ["th", "en"] as const) { keep("card QA (ช่วงพัก)", L, await cardAt(qa, "QA.B", addMs(NOW_W, HOUR), L)); keep("drawer qe9 (ช่วงพัก)", L, await drawerAt(qa.owner, B("qe9"), addMs(NOW_W, HOUR), L), B("qe9")); }
    const r2 = await runJob(addMs(NOW_W, DAY + 1), [qa.t]); if (!isDeepStrictEqual(counts(r2), [1, 0, 0, 0]) || !isDeepStrictEqual(heldOf(r2), heldExp({ AGENCY_HELD: 1, ANOMALY: 3 }))) bad.push(`งาน +24 ชม. ${fmt([counts(r2), r2.held])}`);
    qaReady = bad.length === 0;
    const qan = await bk(B("qan").id); if (num(qan.paidSatang) - num(qan.refundedSatang) !== -1_000) bad.push(`qan paid − refunded ${num(qan.paidSatang) - num(qan.refundedSatang)}`); eq(await moneyInv(B("qan").id), [], "qan ใบเงิน = คอลัมน์");
    const s = await statusOf(qa, "QA.B", T_CARD); const rc = asRec(s.recon) ?? {}; need("reviewCount" in rc, "recon ยังไม่มี reviewCount (Q1)");
    const base = Object.fromEntries(Object.keys(RECON).filter((k) => k !== "heldSatang").map((k) => [k, rc[k]]));
    if (!isDeepStrictEqual(base, Object.fromEntries(Object.keys(RECON).filter((k) => k !== "heldSatang").map((k) => [k, (RECON as Record<string, number>)[k]])))) bad.push(`ถังของ §2.1 ${fmt(base)}`);
    if (num(rc.reviewCount) !== 3 || num(asRec(s.notFiled)?.ANOMALY) !== 3) bad.push(`ต้องตรวจ ${fmt([rc.reviewCount, s.notFiled])}`);
    const indep = await indepHeld(D("QA.B")); const rawReview = (await netOfEvents(B("qan").id)) + (await netOfEvents(B("qas").id)) + (await netOfEvents(B("qac").id));
    console.log(`    ℹ️ QA.B: ยอดอิสระจากใบเงิน ${indep} (= §2.1 ${HELD_ALL} + ANOMALY สุทธิ ${rawReview}: qan ${await netOfEvents(B("qan").id)} · qas ${await netOfEvents(B("qas").id)} · qac ${await netOfEvents(B("qac").id)}) · VM held ${rc.heldSatang} · reviewSatang ${rc.reviewSatang}`);
    if (indep !== HELD_ALL + rawReview) bad.push(`ฟิกซ์เจอร์: ยอดอิสระ ${indep} ≠ ${HELD_ALL} + ${rawReview}`);
    if (num(rc.reviewSatang) !== rawReview) bad.push(`ข้อบกพร่อง: ต้องตรวจ ${rc.reviewSatang} สตางค์ ≠ ใบเงินสุทธิของ 3 ราย ${rawReview} สตางค์ (Δ ${num(rc.reviewSatang) - rawReview})`);
    if (num(rc.heldSatang) !== indep) bad.push(`ข้อบกพร่อง: เงินที่รับไว้ ${rc.heldSatang} สตางค์ ≠ ยอดอิสระ ${indep} สตางค์ (Δ ${num(rc.heldSatang) - indep})`);
    const sumParts = num(rc.refundedSatang) + num(rc.refundingSatang) + num(rc.movedSatang) + num(rc.waitingSatang) + num(rc.reviewSatang); if (sumParts !== num(rc.heldSatang)) bad.push(`VM สมการ ${sumParts} ≠ ${rc.heldSatang}`);
    for (const L of ["th", "en"] as const) {
      const h = keep("card QA", L, await cardAt(qa, "QA.B", T_CARD, L)); const re = txtOf(byTestid(h, "trips-depcancel-recon")); const si = screenIdentity(re);
      console.log(`    ℹ️ การ์ด QA.B ${L} (แถวจริง · T_CARD): "${txtOf(byTestid(h, "trips-depcancel-status"))}"`);
      if (!si.ok) bad.push(`${L} สมการบนจอไม่ลงตัว ${fmt(si.n)}`);
      if (si.held !== indep) bad.push(`ข้อบกพร่อง ${L}: บนจอ ฿${baht(si.held)} ≠ ยอดอิสระ ฿${baht(indep)}`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });

  await st("Q1-3", "[หน้า] บรรทัด \"ต้องตรวจ\" ขึ้นเมื่อมีราย ANOMALY ≥ 1 เท่านั้น (ตัดสินจากจำนวนราย · มติรอบ 6): QA.B (3 ราย) th/en มี \" + ต้องตรวจ (ข้อมูลเงินหรือที่นั่งผิดปกติ) 3 ราย ฿x\" / \"needs review … 3 bookings THB x\" (x = recon.reviewSatang) · R4.1 (1 ราย · ยอดติดลบ) มีบรรทัด 1 ราย · dB (0) ไม่มี · notFiled ANOMALY ใช้ถ้อยคำมติรอบ 5", async () => {
    needJob(); ok(qaReady, "Q1-2 ฟิกซ์เจอร์ไม่พร้อม"); const bad: string[] = [];
    const cases: [Shop, string, Date, number][] = [[shop("QA"), "QA.B", T_CARD, 3], [shop("R4"), "R4.1", NOW_J1, 1], [shop("A"), "A.B", T_CARD, 0]];
    for (const [s0, dk, at, n] of cases) {
      const rc = asRec((await statusOf(s0, dk, at)).recon) ?? {}; if (num(rc.reviewCount) !== n) bad.push(`${dk} reviewCount ${rc.reviewCount} (คาด ${n})`);
      for (const L of ["th", "en"] as const) {
        const h = await cardAt(s0, dk, at, L); const re = txtOf(byTestid(h, "trips-depcancel-recon")); const nf = txtOf(byTestid(h, "trips-depcancel-notfiled"));
        const line = L === "th" ? `+ ต้องตรวจ (ข้อมูลเงินหรือที่นั่งผิดปกติ) ${n} ราย ฿${baht(num(rc.reviewSatang))}` : `+ needs review (money or seat data inconsistent): ${n} ${n === 1 ? "booking" : "bookings"} THB ${baht(num(rc.reviewSatang))}`;
        if (n > 0 && !re.endsWith(line)) bad.push(`${dk} ${L} ไม่มีบรรทัด "${line}" ใน "${re}"`);
        if (n === 0 && /ต้องตรวจ|needs review/i.test(re)) bad.push(`${dk} ${L} มีบรรทัดต้องตรวจทั้งที่ 0 ราย`);
        const why = L === "th" ? `ข้อมูลเงินหรือที่นั่งของการจองผิดปกติ — ต้องตรวจ ${n} ราย` : `Booking money or seat data is inconsistent — needs review: ${n} ${n === 1 ? "booking" : "bookings"}`;
        if (n > 0 && !nf.includes(why)) bad.push(`${dk} ${L} เหตุ ANOMALY "${nf}"`);
      }
    }
    ok(bad.length === 0, bad.join(" · "));
  });

  await st("Q1-4", "[ลิ้นชัก] การจอง ANOMALY qan qas qac (OWNER · T_CARD · th/en): cancelChoice.anomaly true · ส่วน trips-bk-depcancel มีคำเตือน trips-bk-depcancel-anomaly = ถ้อยคำมติรอบ 5 · ไม่มีฟอร์มย้าย (trips-bk-resolve-move) · ไม่มี \"ยังคืนเงินเต็มได้\"/\"full refund is still available\" · ไม่มี <form>/<button>/<input> ในส่วนนี้ · ไม่มี trips-bk-resolve-* / trips-bk-depcancel-withdraw|transfer|approve ทั้งลิ้นชัก · ตัวควบคุม: qe1 (ไม่ ANOMALY) ไม่มีคำเตือน", async () => {
    needJob(); ok(qaReady, "Q1-2 ฟิกซ์เจอร์ไม่พร้อม"); const qa = shop("QA"); const bad: string[] = [];
    for (const k of ["qan", "qas", "qac"]) {
      const cc = asRec((await drawerVM(qa.owner, B(k), T_CARD)).cancelChoice) ?? {}; if (cc.anomaly !== true) bad.push(`${k} anomaly ${fmt(cc.anomaly)}`);
      for (const L of ["th", "en"] as const) {
        const h = keep(`drawer ${k}`, L, await drawerAt(qa.owner, B(k), T_CARD, L), B(k)); const sec = byTestid(h, "trips-bk-depcancel"); const w = txtOf(byTestid(h, "trips-bk-depcancel-anomaly"));
        if (w !== icu(L, "depCancel.anomaly") || w !== (L === "th" ? "ข้อมูลเงินหรือที่นั่งของการจองผิดปกติ — ต้องตรวจ" : "Booking money or seat data is inconsistent — needs review")) bad.push(`${k} ${L} คำเตือน "${w}"`);
        if (has(h, "trips-bk-resolve-move")) bad.push(`${k} ${L} มีฟอร์มย้าย`);
        if (/ยังคืนเงินเต็มได้|full refund is still available/i.test(txtOf(h))) bad.push(`${k} ${L} มีข้อความยังคืนเงินเต็มได้`);
        if (/<(form|button|input|select|textarea)\b/.test(sec)) bad.push(`${k} ${L} ส่วนทางออกมีปุ่ม/ฟอร์ม`);
        const acts = [...h.matchAll(/data-testid="(trips-bk-resolve-[\w-]+|trips-bk-depcancel-(?:withdraw|transfer|approve)[\w-]*)"/g)].map((m) => m[1]); if (acts.length) bad.push(`${k} ${L} มีทางออก ${acts.join(",")}`);
        if (L === "th" && k === "qan") console.log(`    ℹ️ ลิ้นชัก qan th: ส่วนทางออก "${txtOf(sec)}" · ปุ่มทั้งลิ้นชัก (นอกส่วนนี้ · ข้อเท็จจริง): ${fmt([...h.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)].map((m) => txtOf(m[1] ?? "")))}`);
      }
    }
    if (has(await drawerAt(qa.owner, B("qe1"), T_CARD), "trips-bk-depcancel-anomaly")) bad.push("ตัวควบคุม: qe1 มีคำเตือน ANOMALY");
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("Q1");

  await st("Q2-1", "[หน้า] Q2 ถ้อยคำเงิน (แถวจริง): en ป้าย e1 = \"…filed a full refund request…\" · การ์ด dB en มี \"filed refund requests for 5 bookings and closed 2 bookings\" · O.D (1/1) \"for 1 booking and closed 1 booking\" · th \"5 ราย\"/\"2 ราย\" · ไม่มี \"filed a full refund\" ที่ไม่ตามด้วย request · notFiledWhy ทุกเหตุมีหน่วย (การ์ดจริง: dB AGENCY_HELD 1 · E.1 CURRENCY/OPEN_REFUND/CAP 40 · ANOMALY 1 · QA ANOMALY 3) + ICU ของไฟล์ข้อความ n = 1/2 ทุกเหตุ th \"{n} ราย\" · en \"1 booking\"/\"2 bookings\"", async () => {
    needJob(); ok(qaReady, "Q1-2 ฟิกซ์เจอร์ไม่พร้อม"); needFx("E", "O", "R4"); const bad: string[] = [];
    const en1 = txtOf(byTestid(await drawerAt(shop("A").owner, B("e1"), T_CARD, "en"), "trips-bk-depcancel-by")); if (en1 !== "The system filed a full refund request after the deadline — tell the customer yourself") bad.push(`e1 en "${en1}"`);
    const sysOf = async (s0: Shop, dk: string, at: Date, L: "th" | "en") => txtOf(byTestid(await cardAt(s0, dk, at, L), "trips-depcancel-system"));
    const dBen = await sysOf(shop("A"), "A.B", T_CARD, "en"), dBth = await sysOf(shop("A"), "A.B", T_CARD, "th");
    if (!dBen.includes("filed refund requests for 5 bookings and closed 2 bookings")) bad.push(`dB en "${dBen}"`); if (!dBth.includes("ระบบยื่นคืนให้ 5 ราย · ปิดให้ 2 ราย")) bad.push(`dB th "${dBth}"`);
    const oen = await sysOf(shop("O"), "O.D", addMs(NOW_J1, MIN), "en"); if (!oen.includes("filed refund requests for 1 booking and closed 1 booking")) bad.push(`O.D en "${oen}"`);
    const allEn = [en1, dBen, oen, ...Object.entries(fen).filter(([k]) => k.startsWith("depCancel.")).map(([, v]) => String(v))]; for (const x of allEn) if (/filed a full refund(?! request)/i.test(x)) bad.push(`"filed a full refund" ไม่มี request: "${x.slice(0, 80)}"`);
    const cards: [Shop, string, Date, Record<string, number>][] = [[shop("A"), "A.B", T_CARD, { AGENCY_HELD: 1 }], [shop("E"), "E.1", addMs(NOW_J1, MIN), { CURRENCY: 40, OPEN_REFUND: 40, CAP: 40, ANOMALY: 1 }], [shop("QA"), "QA.B", T_CARD, { AGENCY_HELD: 1, ANOMALY: 3 }]];
    for (const [s0, dk, at, want] of cards) for (const L of ["th", "en"] as const) {
      const nf = txtOf(byTestid(await cardAt(s0, dk, at, L), "trips-depcancel-notfiled"));
      for (const [k, n] of Object.entries(want)) { const w = icu(L, `depCancel.notFiledWhy.${k}`, { n }); const unit = L === "th" ? `${n} ราย` : `${n} ${n === 1 ? "booking" : "bookings"}`; if (!w.endsWith(unit) || !nf.includes(w)) bad.push(`${dk} ${L} ${k} "${nf.slice(0, 160)}"`); }
    }
    for (const k of NOTFILED_KEYS) for (const n of [1, 2]) { const th1 = icu("th", `depCancel.notFiledWhy.${k}`, { n }), en1b = icu("en", `depCancel.notFiledWhy.${k}`, { n }); if (!th1.endsWith(`${n} ราย`)) bad.push(`ICU th ${k} n=${n} "${th1}"`); if (!en1b.endsWith(n === 1 ? "1 booking" : "2 bookings")) bad.push(`ICU en ${k} n=${n} "${en1b}"`); }
    for (const [a0, b0] of [[1, 1], [1, 3], [4, 1]] as const) { const x = icu("en", "depCancel.system", { a: a0, b: b0 }); if (!x.includes(`for ${a0} ${a0 === 1 ? "booking" : "bookings"} and closed ${b0} ${b0 === 1 ? "booking" : "bookings"}`)) bad.push(`ICU system ${a0}/${b0} "${x}"`); }
    ok(bad.length === 0, bad.join(" · "));
  });

  await st("Q2-2", "[หน้า+ฐาน] Q2 \"ยังรอ\" แยกกลุ่ม + ลิงก์: dB / QA.B (th/en) วงเล็บ (รอทางเลือก a ราย ฿p · เอเจนซี่ถือเงิน m ราย ฿q): p + q = ยอด \"ยังรอ\" บนจอ = Σ (paid − refunded) จากแถวดิบของแถวผล PENDING (ไม่ ANOMALY) + AGENCY_MONEY_HELD · a/m = จำนวนแถวผลดิบ · ลิงก์ trips-depcancel-list มี ⇔ แถวผล PENDING ≥ 1 (dB 0 ไม่มี · QA.B 3 (ANOMALY ยังเป็น PENDING · หนี้มติรอบ 6) มี · E.1 มี)", async () => {
    needJob(); ok(qaReady, "Q1-2 ฟิกซ์เจอร์ไม่พร้อม"); needFx("E"); const bad: string[] = [];
    for (const [s0, dk, at] of [[shop("A"), "A.B", T_CARD], [shop("QA"), "QA.B", T_CARD]] as const) {
      const anom = ["qan", "qas", "qac"].map((k) => BK[k]?.id).filter((x): x is string => !!x);
      const raw = await q<{ choice: string; n: number; m: number }>(`SELECT o.choice, count(*)::int AS n, COALESCE(sum(b."paidSatang" - b."refundedSatang"),0)::int AS m FROM "TripDepartureCancelOutcome" o JOIN "TripBooking" b ON b.id = o."bookingId" WHERE o."departureId" = $1 AND o.choice IN ('PENDING','AGENCY_MONEY_HELD') AND NOT (o."bookingId" = ANY($2::text[])) GROUP BY o.choice`, [D(dk), anom]);
      const g = (c: string) => raw.find((x) => x.choice === c) ?? { n: 0, m: 0 };
      for (const L of ["th", "en"] as const) {
        const h = await cardAt(s0, dk, at, L); const re = txtOf(byTestid(h, "trips-depcancel-recon"));
        const sp = L === "th" ? /\(รอทางเลือก (\d+) ราย ฿([\d,.]+) · เอเจนซี่ถือเงิน (\d+) ราย ฿([\d,.]+)\)/.exec(re) : /\(awaiting a choice: (\d+) bookings? THB ([\d,.]+) · agency holds the money: (\d+) bookings? THB ([\d,.]+)\)/.exec(re);
        if (!sp) { bad.push(`${dk} ${L} ไม่มีวงเล็บแยก "${re}"`); continue; }
        const cents = (x: string | undefined) => Math.round(Number((x ?? "").replace(/,/g, "")) * 100); const p = cents(sp[2]), qq = cents(sp[4]); const waiting = moneyOf(re)[6];
        if (p + qq !== waiting) bad.push(`${dk} ${L} ${p} + ${qq} ≠ ยังรอ ${waiting}`);
        if (Number(sp[1]) !== g("PENDING").n || p !== g("PENDING").m || Number(sp[3]) !== g("AGENCY_MONEY_HELD").n || qq !== g("AGENCY_MONEY_HELD").m) bad.push(`${dk} ${L} วงเล็บ ${fmt(sp.slice(1))} ≠ แถวดิบ ${fmt(raw)}`);
      }
    }
    const pend = async (dk: string) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripDepartureCancelOutcome" WHERE "departureId" = $1 AND choice = 'PENDING'`, [D(dk)]))[0]?.n ?? -1;
    for (const [s0, dk, at] of [[shop("A"), "A.B", T_CARD], [shop("QA"), "QA.B", T_CARD], [shop("E"), "E.1", addMs(NOW_J1, MIN)]] as const) {
      const n = await pend(dk); const h = await cardAt(s0, dk, at); if (has(h, "trips-depcancel-list") !== n > 0) bad.push(`${dk} PENDING ${n} ลิงก์ ${has(h, "trips-depcancel-list")}`);
      if (dk === "QA.B") console.log(`    ℹ️ QA.B: แถวผล PENDING ${n} (ANOMALY ทั้งหมด) · บรรทัดสถานะ "${txtOf(byTestid(h, "trips-depcancel-status")).split(" เลยกำหนด")[0]}" · ลิงก์ ${has(h, "trips-depcancel-list")} (หนี้มติรอบ 6)`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("Q2");

  await st("Q3-1", "[ลิ้นชัก] Q3 quotedWhy (แถวจริง · th/en): e4 (ระบบยื่น QUOTED · สลิปหลังยกเลิก) ⇒ [LATE_MONEY] · e12 (ยื่นใหม่ใน payTx · SYSTEM_DEFAULT) ⇒ [LATE_MONEY] · c9c (420,000 > ยอดขาย 410,000 · เงินก่อนยกเลิก) ⇒ [OVER_SALE] · บรรทัด trips-bk-depcancel-quoted-why = ถ้อยคำของเหตุ · ไม่มีเลยเมื่อร้านยื่น (c7b QUOTED · w8 QUOTED) หรือ APPROVED (e1 ระบบ · w5 ร้าน) · c9a (ใบรับ rcv:late: อย่างเดียว) = บันทึกข้อเท็จจริง", async () => {
    needJob(); needFx("C9", "C7", "W"); const bad: string[] = [];
    const at = T_CARD; const L2 = ["th", "en"] as const;
    const caseOf = async (who: string, k: string, wantStatus: string, wantBy: string, want: string[] | null) => {
      const o = await outOf(B(k)); const r = await reqRow(String(o.refundRequestId ?? "")); if (r.status !== wantStatus || o.by !== wantBy) bad.push(`ฟิกซ์เจอร์ ${k} ${fmt([r.status, o.by])} (คาด ${wantStatus} ${wantBy})`);
      const cc = asRec((await drawerVM(who, B(k), at)).cancelChoice) ?? {}; need("quotedWhy" in cc, "BookingCancelChoiceVM ยังไม่มี quotedWhy");
      for (const L of L2) {
        const h = keep(`drawer ${k}`, L, await drawerAt(who, B(k), at, L), B(k)); const lines = fragsOf(h, ["trips-bk-depcancel-quoted-why"]).map(txtOf);
        if (want === null) { console.log(`    ℹ️ ${k} (${r.status} · ${o.by} · ${r.amountSatang}) ${L}: quotedWhy ${fmt(cc.quotedWhy)} · บรรทัด ${fmt(lines)}`); continue; }
        if (!isDeepStrictEqual(lines, want.map((w) => icu(L, `depCancel.quotedWhy.${w}`)))) bad.push(`${k} ${L} บรรทัด ${fmt(lines)} (คาด ${fmt(want)})`);
      }
      if (want !== null && !isDeepStrictEqual(cc.quotedWhy, want)) bad.push(`${k} VM quotedWhy ${fmt(cc.quotedWhy)} (คาด ${fmt(want)})`);
    };
    await caseOf(shop("A").owner, "e4", "QUOTED", "SYSTEM_DEFAULT", ["LATE_MONEY"]);
    await caseOf(shop("A").owner, "e12", "QUOTED", "SYSTEM_DEFAULT", ["LATE_MONEY"]);
    await caseOf(shop("C9").owner, "c9c", "QUOTED", "SYSTEM_DEFAULT", ["OVER_SALE"]);
    await caseOf(shop("C7").owner, "c7b", "QUOTED", "STAFF", []);
    await caseOf(shop("W").owner, "w8", "QUOTED", "STAFF", []);
    await caseOf(shop("A").owner, "e1", "APPROVED", "SYSTEM_DEFAULT", []);
    await caseOf(shop("W").owner, "w5", "APPROVED", "STAFF", []);
    await caseOf(shop("C9").owner, "c9a", "QUOTED", "SYSTEM_DEFAULT", null);
    if (icu("th", "depCancel.quotedWhy.LATE_MONEY") !== "รอผู้มีสิทธิ์อนุมัติคืนเงิน เพราะมีเงินเข้าหลังร้านยกเลิกรอบ" || icu("th", "depCancel.quotedWhy.OVER_SALE") !== "รอผู้มีสิทธิ์อนุมัติคืนเงิน เพราะยอดคืนเกินยอดขาย") bad.push("ถ้อยคำ th ของเหตุ");
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("Q3");

  /** ตัวตรวจขั้นยืนยันการถอน (บริสุทธิ์ · ใช้กับ HTML จริงและตัวควบคุม) */
  const withdrawStepProblems = (h: string, L: "th" | "en", amount: number, requestId: string): string[] => {
    const bad: string[] = []; const step = byTestid(h, "trips-bk-depcancel-withdraw-step");
    if (!step.startsWith("<details")) return [`ไม่มี <details data-testid=trips-bk-depcancel-withdraw-step> ("${step.slice(0, 40)}")`];
    if (/^<details\b[^>]*\sopen\b/.test(step)) bad.push("ขั้นยืนยันเปิดอยู่ตั้งแต่แรก");
    const sum = /<summary\b[^>]*>([\s\S]*?)<\/summary>/.exec(step); if (!sum || txtOf(sum[1] ?? "") !== icu(L, "depCancel.withdraw", { x: baht(amount) })) bad.push(`summary "${txtOf(sum?.[1] ?? "")}"`);
    const form = byTestid(step, "trips-bk-depcancel-withdraw"); if (!form.startsWith("<form")) { bad.push("ฟอร์มถอนไม่อยู่ในขั้นยืนยัน"); return bad; }
    if (byTestid(h.replace(step, ""), "trips-bk-depcancel-withdraw")) bad.push("มีฟอร์มถอนนอกขั้นยืนยัน");
    const eff = icu(L, "depCancel.withdrawEffect", { x: baht(amount), h: COOL_H() }); const ie = nodesOf(step).indexOf(eff), iform = step.indexOf("<form");
    if (ie < 0 || step.indexOf(eff.slice(0, 12)) > iform || step.indexOf(eff.slice(0, 12)) < 0) bad.push(`ไม่มีข้อความผลก่อนฟอร์ม (คาด "${eff}")`);
    const inp = inputsOf(form); if (inp.requestId !== requestId || inp.reason !== WITHDRAW_REASON || !inp.idempotencyKey) bad.push(`ช่องซ่อน ${fmt(inp)}`);
    const btn = /<button\b([^>]*)>([\s\S]*?)<\/button>/.exec(form); if (!btn || !/type="submit"/.test(btn[1] ?? "") || txtOf(btn[2] ?? "") !== icu(L, "depCancel.withdrawConfirm", { x: baht(amount) })) bad.push(`ปุ่มยืนยัน ${fmt(btn?.[0]?.slice(0, 120))}`);
    const tr = byTestid(h, "trips-bk-depcancel-transfer"); if (!tr) bad.push("ตัวควบคุม: ไม่มีปุ่มบันทึกโอน (OWNER ควรเห็น)");
    else { if (step.includes('data-testid="trips-bk-depcancel-transfer"')) bad.push("ปุ่มบันทึกโอนอยู่ในขั้นยืนยัน"); const tcls = /<button\b[^>]*class="([^"]*)"/.exec(tr)?.[1] ?? ""; const scls = /<summary\b[^>]*class="([^"]*)"/.exec(step)?.[1] ?? "";
      if (!tcls || tcls === scls || /<button\b/.test(step.slice(0, step.indexOf("<form")))) bad.push(`หน้าตาขั้นยืนยันไม่ต่างจากปุ่มบันทึกโอน (summary "${scls}" · ปุ่มโอน "${tcls}")`); }
    return bad;
  };
  await st("Q4-1", "[ลิ้นชัก] Q4 ขั้นยืนยันการถอน (w5 · OWNER ที่เห็นทั้งปุ่มถอนและปุ่มบันทึกโอน · T_WM · th/en): <details data-testid=trips-bk-depcancel-withdraw-step> ปิดอยู่ · summary = ถ้อยคำ withdraw ฿4,100.00 (ไม่ใช่ <button>) · ข้อความผล withdrawEffect (x ฿4,100.00 · h = DEFAULT_COOLDOWN_MS ÷ 1 ชม.) มาก่อนฟอร์ม · ฟอร์ม trips-bk-depcancel-withdraw อยู่ใน <details> เท่านั้นและอยู่ใน HTML ของเซิร์ฟเวอร์ (ช่องซ่อน requestId = w5 · reason · idempotencyKey · ปุ่ม submit = withdrawConfirm) · ปุ่ม trips-bk-depcancel-transfer อยู่นอก details และ class ต่างจาก summary · ตัวควบคุม: ย้ายฟอร์มออกนอก details / เปิด details / ปุ่มโอนเข้าไปใน details ⇒ ตัวตรวจแดง", async () => {
    needFx("W"); const w = shop("W"); const bad: string[] = []; const rid0 = String(REQ.w5 ?? ""); if ((await reqRow(rid0)).status !== "APPROVED") bad.push("ฟิกซ์เจอร์ w5 ไม่ APPROVED");
    let th0 = "";
    for (const L of ["th", "en"] as const) {
      const h = keep("drawer w5 (OWNER)", L, await drawerAt(w.owner, B("w5"), T_WM, L), B("w5")); if (L === "th") th0 = h;
      for (const p of withdrawStepProblems(h, L, ONE, rid0)) bad.push(`${L}: ${p}`);
      const form = byTestid(byTestid(h, "trips-bk-depcancel-withdraw-step"), "trips-bk-depcancel-withdraw"); const open = /^<form\b[^>]*>/.exec(form)?.[0] ?? "";
      if (L === "th") console.log(`    ℹ️ ข้อเท็จจริง (ไม่ใช่ข้อตัดสิน): แท็กฟอร์มถอน = ${open} — ${/\saction=/.test(open) ? "มี action" : "ไม่มี action (ส่งผ่าน onSubmit ของ React ⇒ ปิด JS แล้วกดยืนยันเป็น GET กลับหน้าเดิม ไม่ถอน · การเปิดขั้นยืนยัน <details> ไม่ต้องใช้ JS · แบบเดียวกับปุ่มบันทึกโอน/อนุมัติเดิม)"}`);
    }
    if (th0) {
      const step = byTestid(th0, "trips-bk-depcancel-withdraw-step"); const form = byTestid(step, "trips-bk-depcancel-withdraw"); const tr = byTestid(th0, "trips-bk-depcancel-transfer");
      const moved = th0.replace(step, step.replace(form, "")) + form;
      if (withdrawStepProblems(moved, "th", ONE, rid0).length === 0) bad.push("ตัวควบคุม: ฟอร์มนอก details ไม่แดง");
      if (withdrawStepProblems(th0.replace("<details ", "<details open=\"\" "), "th", ONE, rid0).length === 0) bad.push("ตัวควบคุม: details เปิดอยู่ไม่แดง");
      if (tr && withdrawStepProblems(th0.replace(tr, "").replace(form, `${form}${tr}`), "th", ONE, rid0).length === 0) bad.push("ตัวควบคุม: ปุ่มโอนใน details ไม่แดง");
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("Q4");

  /** S-8 บนข้อความที่เรนเดอร์ (มติรอบ 6): ทุกโหนดข้อความในส่วนของ b1 ห้ามสัญญาระยะเวลาคืน/โอน · ยกเว้นเฉพาะโหนดที่เท่ากับ withdrawEffect ที่เรนเดอร์ด้วยยอดและ h จริงทุกตัวอักษร */
  const PROMISE_TH = /(คืน|โอน)[\s\S]*?\d+\s*(วัน|ชั่วโมง|ชม\.)|\d+\s*(วัน|ชั่วโมง|ชม\.)[\s\S]*?(คืน|โอน)/;
  const PROMISE_EN = /\b(refund|transfer)[\s\S]*?\b\d+\s*(business\s+)?(days?|hours?|hrs?)\b|\b\d+\s*(business\s+)?(days?|hours?|hrs?)\b[\s\S]*?\b(refund|transfer)/i;
  const promiseProblems = (frags: string[], L: "th" | "en", exempt: Set<string>): { bad: string[]; exempted: number } => {
    const bad: string[] = []; let exempted = 0;
    for (const f of frags) for (const n of nodesOf(f)) { if (!(L === "th" ? PROMISE_TH : PROMISE_EN).test(n)) continue; if (exempt.has(n)) { exempted++; continue; } bad.push(`"${n.slice(0, 120)}"`); }
    return { bad, exempted };
  };
  await st("S8R-1", "[หน้า] S-8 บนข้อความที่เรนเดอร์จากแถวจริง (มติรอบ 6): ส่วนของ b1 บนการ์ด (system notfiled cooling recon) + ลิ้นชัก (by cooling quoted-why anomaly withdraw-step) ของ dB QA.B (รวมช่วงพัก) E.1 O.D R4.1 · e1 e3 e4 e9 e12 c9a c9c w5 qe9 (ช่วงพัก) qan qas qac · th/en: ไม่มีโหนดที่สัญญาระยะเวลาคืน/โอน ยกเว้นเฉพาะโหนดที่เท่ากับ withdrawEffect (ยอดจริง · h จริง) ทุกตัวอักษร (≥ 1 โหนดต่อภาษา) · h ที่เรนเดอร์ = DEFAULT_COOLDOWN_MS ÷ 3,600,000 = 24 = ช่วงพักจริงของงาน (JB-14: +23 ชม. ไม่ยื่น · +24 ชม. 1 ms ยื่น) · ตัวควบคุม: โหนด \"ระบบจะโอนคืนภายใน 3 วัน\"/\"The refund will be transferred within 3 days\" ในกระทบยอด ⇒ แดง · withdrawEffect ไม่ยกเว้น ⇒ แดง · withdrawEffect ที่ h = 48 ⇒ แดง", async () => {
    needJob(); ok(jb14Done && qaReady, "JB-14/Q1-2 ไม่ผ่าน"); const bad: string[] = [];
    for (const L of ["th", "en"] as const) {
      for (const [s0, dk, at] of [[shop("E"), "E.1", addMs(NOW_J1, MIN)], [shop("O"), "O.D", addMs(NOW_J1, MIN)], [shop("R4"), "R4.1", NOW_J1]] as const) keep(`card ${dk}`, L, await cardAt(s0, dk, at, L));
      for (const k of ["e1", "e3", "e9"]) keep(`drawer ${k}`, L, await drawerAt(shop("A").owner, B(k), T_CARD, L), B(k));
    }
    const h0 = COOL_H(); if (h0 !== 24 || num(needTrips().DEFAULT_COOLDOWN_MS) !== DAY) bad.push(`DEFAULT_COOLDOWN_MS ${needTrips().DEFAULT_COOLDOWN_MS} (ช่วงพักที่ JB-14 วัด = ${DAY} ms)`);
    for (const L of ["th", "en"] as const) {
      const rs = RENDERED.filter((r) => r.locale === L); const frags = rs.flatMap((r) => fragsOf(r.html, [...B1_CARD_IDS, ...B1_DRAWER_IDS]));
      const amts = new Set<number>(); for (const r of rs) if (r.bk && has(r.html, "trips-bk-depcancel-withdraw-step")) { const o = await outOf(r.bk); amts.add(num((await reqRow(String(o.refundRequestId ?? ""))).amountSatang)); }
      const exempt = new Set([...amts].map((a0) => icu(L, "depCancel.withdrawEffect", { x: baht(a0), h: h0 })));
      const res = promiseProblems(frags, L, exempt); if (res.bad.length) bad.push(`${L} สัญญาระยะเวลา: ${res.bad.slice(0, 4).join(" · ")}`); if (res.exempted < 1) bad.push(`${L} ไม่พบโหนด withdrawEffect ที่ยกเว้น`);
      const effNodes = frags.flatMap(nodesOf).filter((n) => exempt.has(n)); for (const n of effNodes) { const m = (L === "th" ? /(\d+)\s*ชั่วโมง/ : /(\d+)\s*hours/).exec(n); if (Number(m?.[1]) !== 24 || Number(m?.[1]) !== h0) bad.push(`${L} h บนจอ ${m?.[1]} (งานพัก ${h0} ชม.)`); }
      console.log(`    ℹ️ S8R ${L}: ${rs.length} หน้า · ${frags.length} ส่วนของ b1 · ${frags.flatMap(nodesOf).length} โหนด · ยกเว้น withdrawEffect ${res.exempted} · ตัวอย่าง "${effNodes[0] ?? "-"}"`);
      const dB = rs.find((r) => r.what === "card dB")?.html ?? ""; const rec = byTestid(dB, "trips-depcancel-recon"); const inj = L === "th" ? "<p>ระบบจะโอนคืนให้ลูกค้าภายใน 3 วัน</p>" : "<p>The refund will be transferred within 3 days</p>";
      if (!rec || promiseProblems([rec.replace("</p>", `${inj}</p>`)], L, exempt).bad.length === 0) bad.push(`${L} ตัวควบคุม: คำสัญญาในกระทบยอดไม่แดง`);
      if (effNodes.length && promiseProblems([`<p>${effNodes[0]}</p>`], L, new Set()).bad.length === 0) bad.push(`${L} ตัวควบคุม: withdrawEffect ไม่ยกเว้นแล้วไม่แดง (ตัวตรวจไม่จับ 24 ชั่วโมง)`);
      const e48 = icu(L, "depCancel.withdrawEffect", { x: baht(ONE), h: 48 }); if (promiseProblems([`<p>${e48}</p>`], L, exempt).bad.length === 0) bad.push(`${L} ตัวควบคุม: withdrawEffect h = 48 ถูกยกเว้น`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("S8R");

  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  console.error(`🔴 ${LABEL}: ${errMsg(e)}`);
  cks.push({ id: "CRASH", res: "FAIL", why: errMsg(e) });
  exitCode = 1;
} finally {
  await dropTrigger();
  try {
    await cleanupTenants(tenantIds); await cleanupUsers();
    await pool.query(`DELETE FROM "OpsEvent" WHERE message LIKE $1 AND "createdAt" >= $2`, [`trips.departureCancelDefault%`, RUN_START]).catch(() => undefined);
    const left: string[] = [];
    if (tenantIds.length) for (const t of await tablesWithTenant()) { const n = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tenantIds]))[0]?.n ?? 0; if (n) left.push(`${t}:${n}`); }
    const tn = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]))[0]?.n ?? 0, us = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]))[0]?.n ?? 0;
    const tg = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM pg_trigger WHERE tgname LIKE 't16bqc_fail_%'`))[0]?.n ?? 0;
    cleanupReport = left.length || tn || us || tg ? `ค้าง: ${[...left, tn ? `Tenant:${tn}` : "", us ? `User:${us}` : "", tg ? `trigger:${tg}` : ""].filter(Boolean).join(" ")}` : "ok";
    console.log(`  🧹 ตรวจหลังลบ (${tenantIds.length} ร้าน): ${cleanupReport}`);
    if (cleanupReport !== "ok") exitCode = 1;
  } catch (e) { cleanupReport = `ตรวจไม่ได้: ${errMsg(e)}`; console.log(`  ⚠️ ${cleanupReport}`); }
  await pool.end().catch(() => undefined);
  await qcPrisma.$disconnect().catch(() => undefined);
}
const passed = cks.filter((c) => c.res === "PASS").length;
const failed = cks.filter((c) => c.res === "FAIL");
const broken = failed.filter((c) => !notBuiltIds.includes(c.id)).map((c) => c.id);
const groups: Record<string, string> = {};
for (const g of [...new Set(cks.map((c) => c.id.replace(/-\d+$/, "")))]) { const m = cks.filter((c) => c.id.replace(/-\d+$/, "") === g); groups[g] = `${m.filter((c) => c.res === "PASS").length}/${m.length}`; }
console.log(`\n===== QC TRIPS T1.6b1 · งานเลยเส้นตาย · ถอนเพื่อย้าย · การ์ด/ลิ้นชัก =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} (ยังไม่สร้าง b1 ${notBuiltIds.length} · อื่น ${broken.length}) · หลังลบ: ${cleanupReport}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), notBuilt: notBuiltIds, broken, groups, cleanup: cleanupReport })}`);
process.exit(exitCode);
