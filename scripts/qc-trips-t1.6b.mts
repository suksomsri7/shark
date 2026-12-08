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
// ═══ ORACLE T1.6b2 รอบ 0 (ผู้เขียนข้อสอบ · 4 ธ.ค. 2569 · มติผู้คุมรอบ 9 · A0 ไฟล์เดียวกัน) ═══ กลุ่มใหม่ท้ายไฟล์ (ก่อนสรุป):
//   S2 ขอบเขต/โค้ดของ b2 (§8.1 T1.6b2 + งบรอบ 9) · PG2 หน้าลูกค้า my/[token] (§5 · PG2-1..6) · J (J2–J5 §6.3 + K2) · K (K1 รับเงินจากจอเมื่อมีคำขอคืนของการยกเลิกรอบเปิดอยู่ · K4)
//   b2 ยังไม่สร้าง (ไม่มี bookDepCancelOf ใน trips-book-core) ⇒ ข้อที่ต้องใช้ของ b2 แดงแบบ notBuilt · ข้อด่านกันถอย/ตัวควบคุมเขียวได้ก่อนสร้าง
//   ระยะ b2 (b1 รวมแล้ว 23f8a61b7): ข้อของ b1 (S-1 S-2 S-3 S-7) ใช้ช่วงงาน b1 ที่ตรึง 2001d4d08..23f8a61b7 (trips-lane-t16b t16bBaseOf mode "b1-merged") · งบ b2 = T16B2_GROUPS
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
import { t16bBaseOf, t16bControlOk, t16bScopeProblems, fromT16bLane, T16B_FILES, t16bPhase, t16b2ScopeProblems, t16b2ControlOk, t16b2BudgetOk, t16b2BaseOf, T16B2_GROUPS } from "./trips-lane-t16b.mjs";
import { t16a2ControlOk, fromT16a2Lane } from "./trips-lane-t16a2.mjs";
import { fromA14Lane } from "./trips-lane-a14.mjs"; // ORACLE-EDIT T1.6b2 รอบ 1 (มติรอบ 11): S-3 บนเลนอื่น — ไฟล์ของเลนอื่นรับเฉพาะผ่านตัวช่วยของเลนนั้น (เกินงบยังนับ)
import { fromT19Lane } from "./trips-lane-t19.mjs";
import * as FX from "./trips-fixture.mjs";
import { scopeInfo } from "./trips-scope-info.mjs"; // ledger/TRIPS-PROCESS-LEAN.md §2: ข้อขอบเขต (diff/งบ/ตัวช่วยเลน) เป็นข้อมูล ไม่ใช่ด่าน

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
  try { await fn(); record(id, name, "PASS", ""); } catch (e) { if (e instanceof NotBuilt) notBuiltIds.push(id); record(id, name, "FAIL", e instanceof NotBuilt ? `ยังไม่สร้าง — ${e.message}` : e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`); }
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
const usedClientKeys: string[] = []; // ORACLE T1.6b2: กุญแจเครื่องของหน้าลูกค้า (ลบถังอัตราใน finally)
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
  const QC_PB_FILE = join(ROOT, MOD + "public-booking.ts");
  let qcPbInjected = ""; // ORACLE T1.6b2 PG2-4
  const QC_DC_FILE0 = join(ROOT, "src/components/trips/DepartureCancel.tsx"); let qcDcExposed = false; // ORACLE T1.6b2 รอบ 1 N1: ดึง lostOf/useRunner (ไม่แก้ไฟล์)
  { const Mod = (await import("node:module")).default as unknown as { prototype: { _compile: (c: string, f: string) => unknown } }; const orig = Mod.prototype._compile;
    Mod.prototype._compile = function (code: string, filename: string) {
      if (filename === QC_SVC_FILE) { const sm = code.lastIndexOf("//# sourceMappingURL"); const end = code.lastIndexOf("})()", sm < 0 ? code.length : sm); if (end > 0) { code = `${code.slice(0, end)};module.exports.__qcT16b = { fileFullRefundInTx, txOf, lockOutcomeTx };\n${code.slice(end)}`; qcExposed = true; } }
      // ORACLE T1.6b2 (PG2-4 · ฉีดข้อผิดพลาดตัวอ่านแถวผล): ห่อ findBookDepCancel ของ public-booking.ts ด้วยสวิตช์ globalThis.__qcT16bDcThrow (ปิด = พฤติกรรมเดิมทุกบิต · นับจำนวนครั้งที่ถูกเรียก) — หาไม่เจอ ⇒ PG2-4 รายงาน (ไม่เงียบ)
      if (filename === QC_DC_FILE0 && /\blostOf\b/.test(code) && /function\s+useRunner\b/.test(code)) { const sm = code.lastIndexOf("//# sourceMappingURL"); const end = code.lastIndexOf("})()", sm < 0 ? code.length : sm); const at = end > 0 ? end : sm > 0 ? sm : code.length; const names = ["lostOf", "noteOf", "useRunner", "NoteSink"].filter((n) => new RegExp(`(const|let|function)\\s+${n}\\b`).test(code)); code = `${code.slice(0, at)};module.exports.__qcT16bLost = { ${names.join(", ")} };\n${code.slice(at)}`; qcDcExposed = true; }
      if (filename === QC_PB_FILE) {
        const W = (orig: string) => `{ const __g = globalThis; __g.__qcT16bDcCalls = (__g.__qcT16bDcCalls || 0) + 1; if (__g.__qcT16bDcThrow) return Promise.reject(new Error("qc-t16b2-inject")); return ${orig}(...__qa); }`;
        if (/async\s+function\s+findBookDepCancel\s*\(/.test(code)) { code = code.replace(/async\s+function\s+findBookDepCancel\s*\(/, `function findBookDepCancel(...__qa) ${W("__qcT16bOrigDc")}\nasync function __qcT16bOrigDc(`); qcPbInjected = "function"; }
        else if (/(const|let|var)\s+findBookDepCancel\s*=\s*/.test(code)) { code = code.replace(/(const|let|var)\s+findBookDepCancel\s*=\s*/, `const findBookDepCancel = (...__qa) => ${W("__qcT16bOrigDc")};\nconst __qcT16bOrigDc = `); qcPbInjected = "const"; }
      }
      return orig.call(this, code, filename);
    }; }
  const W15I = await tryImport("./trips-lane-w15.mjs"); // ORACLE-EDIT T1.6b2 รอบ 1: มีเฉพาะบนเลน W1.5 (ไม่มี = ไม่ใช้)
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
  const fthCur = fth, fenCur = fen;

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
  type Bk = { key: string; id: string; code: string; dep: string; shop: Shop; phone: string; payable: number; token: string; name: string };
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
    const name = `ลูกค้าทดสอบ ${bkN}`; // ORACLE T1.6b2: เก็บชื่อ/token ไว้ตรวจหน้าลูกค้า (PG2 · PDPA)
    const r = await call("bookTripsNow", ctx, { quote: { lines }, quoteId: quote.quoteId, quoteExpiresAt: quote.expiresAt, idempotencyKey: `n${hex(6)}`, booker: { name, phone }, pay: { method: "PAY_LATER" } }, {});
    ok(r.ok === true, `bookTripsNow ${key}: ${fmt(r)}`); const ref = asArr(r.value)[0] ?? {};
    const row = (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [String(ref.bookingId)]))[0] ?? {};
    const b: Bk = { key, id: String(ref.bookingId), code: String(row.code ?? ""), dep, shop: s, phone, payable: num(asRec(asRec(row.policySnapshot)?.totals)?.payableSatang), token: String(ref.publicToken ?? ""), name };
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

  // ═══════════════ ORACLE T1.6b2 รอบ 0 — ฟิกซ์เจอร์ b2 ═══════════════
  //   PG = หน้าลูกค้าผ่าน page.tsx จริง (นาฬิกาจริง: หน้าไม่รับ now) — รอบรอทางเลือก PG.P (ยกเลิก REAL − 2 ชม.) · เลยกำหนด PG.O (SHOP_FAULT · ยกเลิก REAL − 4 วัน) · ย้ายแล้ว PG.T · ย้ายแล้วปลายทางถูกยกเลิก PG.T2 · สินค้าไม่มี MOVE_DATE PG.NP · รอบปกติ PG.Q
  //   KP = K1 (รับเงินจากจอเมื่อมีคำขอคืนเปิด) + J5 · JD = J2 (กล่องตัดสินต่ำกว่าขั้นต่ำ) · ร้าน PG/KP/JD สร้างที่นี่ (ไม่แตะร้านของ b1)
  const PG_CONTACT = { phone: "0812345678", line: "qct16b2", address: null };
  const nOn = (depKey: string) => Object.values(BK).filter((b) => b.dep === D(depKey)).length;
  const cancelDepK = async (s: Shop, depKey: string, kind: string, now: Date) => V(await call("cancelDepartureWithBookings", tc(s.owner), { unitId: s.u, departureId: D(depKey), expectedVersion: num((await depRow(D(depKey))).version), kind, reason: "ร้านแจ้งเหตุภายในทดสอบ b2", confirmBookings: nOn(depKey), idempotencyKey: `cd${hex(6)}` }, { now }), `ยกเลิก ${depKey}`);
  const insCustReq = async (b: Bk, status: string, amount: number) => pool.query(`INSERT INTO "TripRefundRequest" (id, "tenantId", "unitId", "bookingId", "by", "reasonKind", deductions, status, computed, choice, "amountSatang", "manualDeltaSatang", "idempotencyKey", "requestHash", "createdAt", "updatedAt")
      VALUES ($1, $2, $3, $4, 'STAFF', 'CUSTOMER', '[]'::jsonb, $5, '{}'::jsonb, 'MONEY', $6, 0, $7, 'qc', $8::timestamp, $8::timestamp)`, [rid("rqc"), b.shop.t, b.shop.u, b.id, status, amount, `qc:cust:${b.id}`, addMs(NOW_C, 2 * HOUR)]);
  const T_K = addMs(NOW_C, 3 * HOUR);
  const B2_FX = ["PG", "KP", "JD", "VR", "VS"]; // ฟิกซ์เจอร์ของ b2 — ล้มแล้วไม่ทำให้ข้อของ b1 (PC-6 · needFx) แดง
  if (!setupErr) { try { for (const tag of B2_FX) await mkShop(tag); } catch (e) { for (const t of B2_FX) fxErr[t] = `ตั้งร้าน b2: ${errMsg(e)}`; console.log(`  ⚠️ ตั้งร้าน b2 ไม่สำเร็จ: ${errMsg(e)}`); } }
  await fx("PG", async () => {
    const s = shop("PG"); await pool.query(`UPDATE "Tenant" SET name = $2 WHERE id = $1`, [s.t, `QC T16b2 PG ${STAMP}`]); // แถวตรง: ชื่อร้านอังกฤษ (?lang=en ตรวจอักษรไทยทั้งหน้า)
    await setV(s.t, s.owner, [unitSet(s.u, "trips.public.shopContact", PG_CONTACT)]);
    await mkProd("PGN", s.t, s.u); await setV(s.t, s.owner, [{ key: "trips.cancel.shopCancelOptions", scope: "PRODUCT", scopeId: PRD.PGN?.id, value: { options: ["REFUND_100"], autoRefundAfterDays: 2 } }]);
    const t0 = addMs(REAL, -6 * DAY), tp = addMs(t0, MIN);
    await mkDep("PG.P", s, ymdBkk(addMs(REAL, 20 * DAY))); await mkDep("PG.T", s, ymdBkk(addMs(REAL, 21 * DAY))); await mkDep("PG.T2", s, ymdBkk(addMs(REAL, 22 * DAY)));
    await mkDep("PG.O", s, ymdBkk(addMs(REAL, 12 * DAY))); await mkDep("PG.Q", s, ymdBkk(addMs(REAL, 25 * DAY))); await mkDep("PG.NP", s, ymdBkk(addMs(REAL, 20 * DAY)), { prod: "PGN" });
    const paid = async (k: string, d: string, prod?: string) => { const b = await mkBk(k, s, d, { now: t0, ...(prod ? { prod } : {}) }); await payOk(b, ONE, tp); return b; };
    for (const k of ["pP1", "pPR", "pPD", "pPM", "pPX"]) await paid(k, "PG.P");
    await mkBk("pP0", s, "PG.P", { now: t0 }); await mkBk("pPC", s, "PG.P", { now: t0 });
    const pq = await mkBk("pPQ", s, "PG.P", { now: t0 }); await payOk(pq, num((await dues(pq.id))[0]?.amountSatang), tp);
    await setAgent(await paid("pPA", "PG.P"));
    await paid("pPN", "PG.NP", "PGN"); await mkBk("pPN0", s, "PG.NP", { now: t0, prod: "PGN" }); /* ORACLE-EDIT รอบ 1 L8 */ await paid("pO1", "PG.O"); await mkBk("pO0", s, "PG.O", { now: t0 }); await paid("pN1", "PG.Q");
    await cancelDepK(s, "PG.O", "SHOP_FAULT", addMs(REAL, -4 * DAY)); // เส้นตาย = สิ้นวัน (REAL − 4 วัน + 2) เวลาไทย < REAL ⇒ เลยกำหนดตามนาฬิกาจริง
    const tc0 = addMs(REAL, -2 * HOUR); await cancelDepK(s, "PG.P", "EXTERNAL", tc0); await cancelDepK(s, "PG.NP", "EXTERNAL", tc0);
    const t1 = addMs(REAL, -90 * MIN);
    V(await pay(pq, SLIP, t1), "สลิป pPQ หลังยกเลิก");
    for (const k of ["pPR", "pPD", "pPQ"]) REQ[k] = String(V(await resolve(B(k), "REFUND", t1), `ร้านคืน ${k}`).refundRequestId);
    V(await execute(B("pPD"), REQ.pPD, addMs(t1, MIN)), "บันทึกโอนคืน pPD");
    V(await resolve(B("pPC"), "NO_MONEY", t1), "ร้านปิด pPC");
    V(await move(B("pPM"), D("PG.T"), t1), "ย้าย pPM → PG.T"); V(await move(B("pPX"), D("PG.T2"), t1), "ย้าย pPX → PG.T2");
    BK.pPM = { ...B("pPM"), dep: D("PG.T") }; BK.pPX = { ...B("pPX"), dep: D("PG.T2") };
    await cancelDepK(s, "PG.T2", "MIN_NOT_MET", addMs(REAL, -HOUR));
  });
  // K1: การจอง PART_PAID (มัดจำ) บน KP.D (ยกเลิก NOW_C) ในทุกสถานะคำขอที่ร้านเจอได้ + แถวตรงที่ระบุ · KP.N รอบปกติ (ตัวควบคุม) · ผู้ใช้ kv (ไม่มี payment.record) · kp (payment.record อย่างเดียว)
  const K_ON_D = ["kNone", "kQ", "kA", "kAkp", "kR", "kX", "kF", "kW", "kRj", "kCQ", "kCA", "kD", "kP1", "kP2", "kP3", /* ORACLE-EDIT รอบ 1 L4: */ "kL"];
  await fx("KP", async () => {
    const s = shop("KP"); const DVK = "trips.departure.view", BVK = "trips.booking.view";
    await mkUser("kv", s.t, "STAFF", [s.u], [DVK, BVK]); await mkUser("kp", s.t, "STAFF", [s.u], [DVK, BVK, "trips.payment.record"]);
    await mkDep("KP.D", s, "2027-04-20"); await mkDep("KP.T", s, "2027-04-21"); await mkDep("KP.N", s, "2027-04-22");
    const dep = async (k: string, d: string) => { const b = await mkBk(k, s, d); await payDeposit(b); return b; };
    for (const k of K_ON_D) await dep(k, "KP.D");
    await payOk(await mkBk("kPd", s, "KP.D"), ONE); await setAgent(await dep("kAg", "KP.D"));
    const kc = await mkBk("kCash", s, "KP.D"); V(await call("recordTripPayment", staff(s, addMs(NOW0, MIN)), { bookingId: kc.id, amountSatang: ONE, tender: "CASH", idempotencyKey: `p${hex(6)}` }), "จ่ายเงินสด kCash");
    for (const k of ["nNone", "nCQ", /* ORACLE-EDIT รอบ 1 L4: */ "nL"]) await dep(k, "KP.N"); await setAgent(await dep("nAg", "KP.N")); await payOk(await mkBk("nPd", s, "KP.N"), ONE);
    await cancelDepK(s, "KP.D", "EXTERNAL", NOW_C);
    const t1 = addMs(NOW_C, HOUR);
    for (const k of ["kQ", "kRj", "kP2"]) V(await pay(B(k), SLIP, t1), `สลิป ${k} (⇒ ร้านคืน = QUOTED)`);
    for (const k of ["kQ", "kA", "kAkp", "kR", "kX", "kF", "kW", "kRj", "kD", "kPd", "kP1", "kP2", "kP3", "kCash"]) REQ[k] = String(V(await resolve(B(k), "REFUND", addMs(t1, MIN)), `ร้านคืน ${k}`).refundRequestId);
    for (const [k, st0] of [["kR", "REQUESTED"], ["kX", "EXECUTING"], ["kF", "FAILED"]] as const) await pool.query(`UPDATE "TripRefundRequest" SET status = $2 WHERE id = $1`, [REQ[k], st0]); // แถวตรง (แบบ R6)
    V(await withdrawSvc(B("kW"), REQ.kW, addMs(t1, 2 * MIN), true), "ถอน kW"); V(await reject(B("kRj"), REQ.kRj, addMs(t1, 2 * MIN)), "ปฏิเสธ kRj");
    V(await execute(B("kD"), REQ.kD, addMs(t1, 3 * MIN)), "บันทึกโอนคืน kD");
    await insCustReq(B("kCQ"), "QUOTED", num((await bk(B("kCQ").id)).paidSatang)); await insCustReq(B("kCA"), "APPROVED", num((await bk(B("kCA").id)).paidSatang)); // แถวตรง: คำขอไม่มีป้ายบนรอบที่ร้านยกเลิก (ระบบวันนี้สร้างไม่ได้ — ยกเลิกรอบถอนคำขอเปิดทุกใบ)
    await insCustReq(B("nCQ"), "QUOTED", num((await bk(B("nCQ").id)).paidSatang)); // แถวตรง: คำขอลูกค้าเปิดบนรอบปกติ
  });
  // ORACLE-EDIT รอบ 2 (มติรอบ 12 V1): ร้าน VR (หน่วยที่ 2 VR2 ในร้านเดียวกัน) · ร้าน VS (ร้านอื่น) — การจองมัดจำ + คำขอคืนเต็ม APPROVED บนรอบที่ร้านยกเลิก · รอบปกติ VR.N
  const V_C = ["vc0", "vc1", "vc2", "vc3", "vc4"], V_D = ["vd0", "vd1", "vd2", "vd3", "vd4", "vd5"];
  await fx("VR", async () => {
    const s = shop("VR"); const u2 = rid("uvr2"); const slug2 = `${SLUG}vr2-${STAMP}`;
    await insertRow("BusinessUnit", { id: u2, tenantId: s.t, type: "TRIPS", name: "หน่วย VR2", slug: slug2, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    await mkProd("PVR2", s.t, u2); await setV(s.t, s.owner, [unitSet(u2, "trips.tax.vatRegistered", VATREG), unitSet(u2, "trips.pay.depositPct", 30), unitSet(u2, "trips.pay.balanceDueDaysBefore", 20)]);
    const s2: Shop = { ...s, tag: "VR2", u: u2, slug: slug2, prod: "PVR2" }; SH.VR2 = s2;
    await mkDep("VR.D", s, "2027-04-20", { cap: 60 }); await mkDep("VR.N", s, "2027-04-22"); await mkDep("VR2.D", s2, "2027-04-20");
    const dep = async (k: string, sh: Shop, d: string) => { const b = await mkBk(k, sh, d); await payDeposit(b); return b; };
    for (const k of ["v1", "v2", ...V_C, ...V_D]) await dep(k, s, "VR.D"); for (const k of ["vn1", "vn2"]) await dep(k, s, "VR.N"); await dep("vw1", s2, "VR2.D");
    await cancelDepK(s, "VR.D", "EXTERNAL", NOW_C); await cancelDepK(s2, "VR2.D", "EXTERNAL", NOW_C);
    for (const k of ["v1", "v2", ...V_C, ...V_D, "vw1"]) REQ[k] = String(V(await resolve(B(k), "REFUND", addMs(NOW_C, HOUR)), `ร้านคืน ${k}`).refundRequestId);
    const x = shop("VS"); await mkDep("VS.D", x, "2027-04-20"); await dep("vx1", x, "VS.D"); await cancelDepK(x, "VS.D", "EXTERNAL", NOW_C);
    REQ.vx1 = String(V(await resolve(B("vx1"), "REFUND", addMs(NOW_C, HOUR)), "ร้านคืน vx1").refundRequestId);
  });
  await fx("JD", async () => {
    const s = shop("JD"); await mkUser("js", s.t, "STAFF", [s.u], ["trips.departure.view", "trips.departure.status", "trips.booking.view"]);
    await mkDep("JD.D", s, "2027-04-20"); await payOk(await mkBk("jd1", s, "JD.D"), ONE);
    await pool.query(`UPDATE "TripDeparture" SET "minPax" = 4 WHERE id = $1`, [D("JD.D")]); // แถวตรง: ต่ำกว่าขั้นต่ำ (กล่องตัดสิน J2)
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
  await st("PC-2", "[ฐาน] ฟิกซ์เจอร์ §2.1 ก่อนงานจากแถวดิบ: สถานะ/ยอดจ่าย e1–e12 · แถวผล dB (PENDING e1 e2 e3 e4 e9 e12 · MOVED e5 · REFUND e6 คำขอ DONE · AGENCY_MONEY_HELD e7 e8 [B-1]) · e5 อยู่ dT · e4 ใบรับ 2 ใบ 173,000 pt 25,317 · e2 งวดท้าย OVERDUE · dB sold 10 · cancelDecideBy dB = 2027-04-17T16:59:59.999Z · dE เส้นตายหลัง NOW_W + 24 ชม. · e11 ไม่มีแถวผล · ค่าคงที่เงิน/ที่นั่ง", async () => {
    needFx("A"); const bad: string[] = [];
    const want: [string, string | null, number][] = [["e1", "PAID", ONE], ["e2", "PART_PAID", DEP_TRIP2], ["e3", "CONFIRMED", 0], ["e4", "PART_PAID", E4_TOTAL], ["e5", "PAID", ONE], ["e6", "CANCELLED", ONE], ["e7", "CONFIRMED", 0], ["e8", null, AGENCY_E8], ["e9", "PAID", ONE], ["e12", "PART_PAID", DEP_ALL1], ["e10", "PAID", ONE], ["e11", "PAID", ONE]];
    for (const [k, s, p] of want) { const r = await bk(B(k).id); if ((s && r.status !== s) || num(r.paidSatang) !== p) bad.push(`${k} ${r.status}/${r.paidSatang}`); const mi = await moneyInv(B(k).id); if (mi.length) bad.push(`${k}: ${mi.join(",")}`); }
    const oc: Record<string, string> = { e1: "PENDING", e2: "PENDING", e3: "PENDING", e4: "PENDING", e7: "AGENCY_MONEY_HELD", e9: "PENDING", e12: "PENDING", e5: "MOVED", e6: "REFUND", e8: "AGENCY_MONEY_HELD" }; // ORACLE-EDIT A1.5a3 B-1 (ผู้เขียนข้อสอบ a4 รอบ 2): การจองเอเจนซี่ที่ขายแล้วได้แถวผล AGENCY_MONEY_HELD เสมอแม้ยอดจ่าย 0 (§1.12 · cancel-departure.ts :262) ⇒ e7/qe7 ไม่เข้างานปิด NO_MONEY (ปิดเป็น NO_MONEY ไม่ได้ :368 :579) · การจองตรงไม่เปลี่ยน · เดิม e7 PENDING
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
  await st("PC-5", "ℹ️ scope: [โค้ด] ตัวช่วยเลน: t16bControlOk (ไฟล์นอกตาราง/เกินงบถูกจับ) · t16a2ControlOk · ฐานของ b1 หาได้ (โหมด a2-tip ก่อนรวม a2 · merge-base หลังรวม) · ไฟล์ของ a2 ล้วน (snapshot.ts) ไม่ใช่การแตะของ b1 · ตาราง T16B_FILES ตรงใบ §8.1 + งบมติรอบ 3–5 (ORACLE-EDIT รอบ 1 + รอบ 3)", () => scopeInfo("PC-5", () => {
    ok(t16bControlOk(ROOT), "ตัวควบคุม t16b ไม่ผ่าน"); ok(t16a2ControlOk(ROOT), "ตัวควบคุม t16a2 ไม่ผ่าน");
    const base = t16bBaseOf(ROOT); ok(base && base.mode !== "fallback", `ฐาน: ${fmt(base)}`);
    ok(git(["diff", "--numstat", String(base?.sha), "HEAD", "--", `${MOD}snapshot.ts`]).trim() === "", "snapshot.ts (ไฟล์ a2) ต่างจากฐานของ b1");
    ok(!fromT16bLane(ROOT, `${MOD}refund.ts`) && !fromT16bLane(ROOT, `${MOD}snapshot.ts`), "fromT16bLane รับไฟล์นอกตาราง");
    eq(T16B_FILES.map(([f, d, a]) => `${f.split("/").pop()}:${d}/${a}`), ["cancel-departure.ts:16/255", "cancel-departure-core.ts:0/60", "jobs.ts:0/175", "minute-jobs.ts:0/8", "index.ts:0/6", "booking-screens.ts:0/4", "DepartureCancel.tsx:2/130", "trips.json:0/34", "trips.json:0/34"], "ตาราง (ORACLE-EDIT รอบ 1 + รอบ 3: §8.1 + มติรอบ 3–5)");
    console.log(`    ℹ️ ฐานของ b1: ${base?.mode} ${String(base?.sha).slice(0, 9)} · fromT16a2Lane(cancel-departure.ts) = ${fromT16a2Lane(ROOT, SVC)}`);
  }));
  await st("PC-6", "[ฐาน] ฟิกซ์เจอร์ข้ออื่นครบ (W K J E C5–C9 D2 X GH CT F M) · สำเนา E/G: แถวผล PENDING 121/250 แถว · ค่าคงที่ที่นั่ง G · แถวข้ามของ E: USD 40 · คำขอเปิด 40 · 3 รุ่นของงาน 40 · การจองไม่ขายแล้ว 1 · c9c รับเกินยอดขาย 420,000 > 410,000 · c6 ย้ายไป C6.2 แล้ว C6.2 ถูกยกเลิก (แถวผล MOVED + PENDING) · x5p คำขอ APPROVED", async () => {
    const miss = Object.entries(fxErr).filter(([k]) => !["PG", "KP", "JD", "VR", "VS"].includes(k)); ok(miss.length === 0 && !setupErr, `ฟิกซ์เจอร์ล้ม: ${setupErr || miss.map(([k, v]) => `${k}: ${v.slice(0, 120)}`).join(" · ")}`);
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
  const b1Range = (): string[] => (base ? [base.sha, ...(base.head ? [base.head] : [])] : []); // ORACLE T1.6b2: ระยะ b2 ⇒ ช่วงงาน b1 ที่ตรึง
  const addedLines = (f: string): string[] => base ? git(["diff", "-U0", ...b1Range(), "--", f]).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).map((l) => l.slice(1)) : [];
  const B1_SRC = [SVC, CORE, JOBS, MINUTE, MOD + "index.ts", MOD + "booking-screens.ts", COMP];
  await st("S-1", "ℹ️ scope: [โค้ด] ขอบเขต §8.1 [b1] (ฐาน = ปลาย a2 ที่รับ ก่อน a2 รวม · merge-base หลังรวม): ทุกไฟล์ที่ต่างอยู่ในตาราง b1 และในงบ · ห้ามแตะ prisma/core/refund.ts/money.ts/booking.ts/capacity*/pdpa/notify*/outbox-consumers/money-actions/trips-self*/api/โมดูลอื่น · ไม่มีไฟล์ใหม่ใน src (ด่านกันถอย — เขียวได้ก่อนสร้าง)", () => scopeInfo("S-1", () => {
    const p = t16bScopeProblems(ROOT); ok(p.length === 0, p.slice(0, 8).join(" · "));
    const nw = base ? git(["diff", "--name-only", "--diff-filter=A", ...b1Range(), "--", "src"]).split("\n").filter(Boolean) : ["?"]; const ut = base?.head ? [] : git(["ls-files", "--others", "--exclude-standard", "--", "src"]).split("\n").filter(Boolean); // ORACLE T1.6b2: ไฟล์ใหม่ของ b2 ตรวจที่ S2-1
    ok(nw.length === 0 && ut.length === 0, `ไฟล์ใหม่ใน src: ${[...nw, ...ut].join(", ")}`);
  }));
  await st("S-2", "[โค้ด] ของที่ต้องมี: facade ส่งออก runDepartureCancelDefault defaultRefundKeyOf depCancelReconOf DEFAULT_GEN_CAP DEFAULT_COOLDOWN_MS · cancel-departure.ts ส่งออก defaultEligibleSql defaultResolveOne · (ℹ️ scope: ไฟล์ b1 ทุกตัวที่ต้องแตะมีบรรทัดเพิ่ม — cancel-departure*.ts jobs.ts minute-jobs.ts index.ts DepartureCancel.tsx trips.json)", async () => {
    const t = needTrips(); const miss = ["runDepartureCancelDefault", "defaultRefundKeyOf", "depCancelReconOf"].filter((n) => typeof t[n] !== "function").concat(["DEFAULT_GEN_CAP", "DEFAULT_COOLDOWN_MS"].filter((n) => t[n] === undefined));
    const cd = CDI.mod ?? {}; for (const n of ["defaultEligibleSql", "defaultResolveOne"]) if (cd[n] === undefined) miss.push(`cancel-departure.${n}`);
    await scopeInfo("S-2", () => { const nt: string[] = []; for (const f of [SVC, CORE, JOBS, MINUTE, MOD + "index.ts", COMP, "src/messages/th/trips.json", "src/messages/en/trips.json"]) if (!addedLines(f).some((l) => l.trim())) nt.push(`ไม่แตะ ${f.split("/").pop()}`); ok(nt.length === 0, nt.join(" ")); }); // TRIPS-PROCESS-LEAN §2 (แยกข้อ): "ไฟล์ b1 มีบรรทัดเพิ่ม" = diff ⇒ ข้อมูล · ของที่ต้องมี (facade/cancel-departure) ยังเป็นด่าน
    need(miss.length === 0, `ยังไม่มี ${miss.join(" ")}`);
  });
  /** ORACLE-EDIT T1.6b2 รอบ 2 (มติรอบ 12 V1): money.ts ได้ข้อยกเว้นเฉพาะบรรทัด V1 — เทียบ merge-base(HEAD, session/trips): เพิ่ม ≤ 4 · ลบ 0 · ทุกบรรทัดอยู่ใน payTx · มี referenceUsedOf + REFERENCE_ALREADY_USED · ไม่มี INSERT/SET เงิน */
  const v1MoneyCheck = (): { ok: boolean; changed: boolean; why: string } => {
    const f = MOD + "money.ts"; const mb0 = git(["merge-base", "HEAD", "session/trips"]).trim(); const d = mb0 ? git(["diff", "-U0", mb0, "--", f]) : "";
    if (!d.trim()) return { ok: true, changed: false, why: "money.ts ไม่ต่างจากฐาน" };
    const ls = d.split("\n"); const add = ls.filter((l) => l.startsWith("+") && !l.startsWith("+++")).map((l) => l.slice(1)); const del = ls.filter((l) => l.startsWith("-") && !l.startsWith("---"));
    const nums: number[] = []; for (const m of d.matchAll(/^@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/gm)) { const st0 = Number(m[1]), n = m[2] === undefined ? 1 : Number(m[2]); for (let i = 0; i < n; i++) nums.push(st0 + i); }
    const cur = read(f).split("\n"); const a = cur.findIndex((l) => /^async function payTx\(/.test(l)) + 1; const e = cur.findIndex((l, i) => i >= a && /^(export\s+)?(async\s+)?function\s/.test(l)) + 1;
    const code = stripComments(add.join("\n"));
    const bad = [del.length ? `ลบ ${del.length}` : "", add.length > 4 ? `เพิ่ม ${add.length} > 4` : "", a > 0 && e > a && nums.every((n) => n > a && n < e) ? "" : `บรรทัด ${fmt(nums)} ไม่อยู่ใน payTx (${a}–${e})`,
      /referenceUsedOf\(/.test(code) && /REFERENCE_ALREADY_USED/.test(code) ? "" : "ไม่มี referenceUsedOf/REFERENCE_ALREADY_USED", /INSERT\s+INTO|\bSET\b/i.test(code) ? "มี INSERT/SET" : ""].filter(Boolean);
    return { ok: bad.length === 0, changed: true, why: bad.join(" · ") || `V1 ${add.length} บรรทัดใน payTx` };
  };
  await st("S-3", "[โค้ด] ทางเงินที่เดียว (§2 · ข้อสอบ S ของใบ): บรรทัดที่ b1 เพิ่มไม่มี INSERT TripMoneyEvent / เขียน refundedSatang manualDeltaSatang deductions(ไม่ว่าง) / INSERT TripRefundRequest ตรง / import account pos notify / AT TIME ZONE / now() CURRENT_TIMESTAMP · (ℹ️ scope: refund.ts money.ts ไม่ต่างจากฐาน) (ด่านกันถอย — เขียวได้ก่อนสร้าง)", async () => {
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
    // ORACLE-EDIT T1.6b2 รอบ 1 (มติรอบ 11): (ก) งานของ b1 = ช่วงตรึง (b1Range) · (ข) ต้นไม้ปัจจุบันเทียบ merge-base(HEAD, session/trips): ไฟล์ที่ตรงกับ session/trips ไม่นับ · ไฟล์ของเลนอื่นรับเฉพาะผ่าน fromA14Lane/fromT19Lane/fromW15Lane (เกินงบยังนับ) · ไม่มีเลนใดรับ refund.ts ⇒ ยังแดง
    const fromW15 = asRec(W15I.mod)?.fromW15Lane as AnyFn | undefined;
    const otherLane = (f: string) => fromA14Lane(ROOT, f) || fromT19Lane(ROOT, f) || (typeof fromW15 === "function" && fromW15(ROOT, f) === true);
    const mb = git(["merge-base", "HEAD", "session/trips"]).trim(); const sess = (f: string) => git(["diff", "--name-only", "session/trips", "--", f]).trim() === "";
    // TRIPS-PROCESS-LEAN §2 (แยกข้อ): "แตะ refund/money/booking… เทียบช่วง b1 / merge-base(HEAD, session/trips)" = diff ⇒ ข้อมูล · กฎทางเงินบนบรรทัดที่ b1 เพิ่ม (ข้างบน) ยังเป็นด่าน
    await scopeInfo("S-3", () => { const sc: string[] = [];
    for (const f of [MOD + "refund.ts", MOD + "money.ts", MOD + "money-core.ts", MOD + "booking.ts", "src/lib/outbox-consumers.ts", MOD + "money-actions.ts"]) {
      if (base && git(["diff", "--name-only", ...b1Range(), "--", f]).trim()) sc.push(`b1 แตะ ${f}`);
      if (mb && git(["diff", "--name-only", mb, "--", f]).trim() && !sess(f) && !otherLane(f) && !(f === MOD + "money.ts" && v1MoneyCheck().ok)) sc.push(`แตะ ${f} (ไม่ใช่ของเลนอื่นในงบ${f === MOD + "money.ts" ? ` · V1: ${v1MoneyCheck().why}` : ""})`); // มติรอบ 12: money.ts เฉพาะบรรทัด V1
    }
    if (otherLane(MOD + "refund.ts") && !git(["diff", "--name-only", mb, "--", MOD + "refund.ts"]).trim()) console.log("    ℹ️ ตัวช่วยเลนอื่นรับ refund.ts ที่ไม่ต่าง (ไม่มีผล)");
    ok(sc.length === 0, sc.join(" · ")); });
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("S-4", "[โค้ด] minute-jobs ลงทะเบียน trips.departureCancelDefault: everyMinutes 15 · cadence \"minute\" · โหลด facade trips ตอนรัน · ส่ง signal + deadline (§1.7)", () => {
    const m = stripComments(read(MINUTE)); const i = m.indexOf('"trips.departureCancelDefault"'); need(i >= 0, "ยังไม่ลงทะเบียน trips.departureCancelDefault");
    const blk = m.slice(m.lastIndexOf("registerMinuteJob", i), m.indexOf("});", i) + 3);
    ok(/everyMinutes:\s*15\b/.test(blk) && /cadence:\s*"minute"/.test(blk) && /import\(\s*"@\/lib\/modules\/trips"\s*\)/.test(blk) && /runDepartureCancelDefault\(/.test(blk) && /signal:\s*ctrl\.signal/.test(blk) && /deadline:\s*ctrl\.deadline/.test(blk), `บล็อก: ${blk.replace(/\s+/g, " ").slice(0, 240)}`);
  });
  await st("S-5", "[โค้ด] ตัวตัดสินชุด §1.2: defaultEligibleSql (Prisma.sql) ใช้ \"cancelDecideBy\" < now · ไม่ new Date()/Date.now()/AT TIME ZONE · มี NOT EXISTS คำขอเปิด · ช่วงพัก 24 ชม. (WITHDRAWN/REJECTED · path DEPARTURE_CANCEL) · ช่วงคีย์ 'g'…'h' + เพดาน 3 · หน่วย TRIPS ACTIVE · THB หรือไม่มีเงิน · jobs.ts ใช้ defaultEligibleSql · ไฟล์ใหม่ของใบ (รายชื่อ) ไม่ import prisma (F5 · ไฟล์ใหม่อื่นเทียบฐาน = ℹ️ scope)", async () => {
    const s = stripComments(read(SVC)); const b = fnBody(s, "defaultEligibleSql"); need(b, "ยังไม่มี defaultEligibleSql ใน cancel-departure.ts");
    const bad: string[] = [];
    if (!/Prisma\.sql/.test(b)) bad.push("ไม่ใช่ Prisma.sql"); if (!/"cancelDecideBy"\s*<\s*\$\{/.test(b)) bad.push("ไม่ใช่ cancelDecideBy < now"); if (/new Date\(|Date\.now\(|AT\s+TIME\s+ZONE|\bnow\(\)/i.test(b)) bad.push("อ่านนาฬิกาเอง");
    if (!/'REQUESTED'[\s\S]*'QUOTED'[\s\S]*'APPROVED'[\s\S]*'EXECUTING'[\s\S]*'FAILED'/.test(b)) bad.push("คำขอเปิด 5 สถานะ"); if (!/'WITHDRAWN'[\s\S]*'REJECTED'|'REJECTED'[\s\S]*'WITHDRAWN'/.test(b) || !/DEPARTURE_CANCEL/.test(b)) bad.push("ช่วงพัก");
    if (!/'g'/.test(b) || !/'h'/.test(b)) bad.push("ช่วงคีย์ g…h"); if (!/'TRIPS'/.test(b) || !/'ACTIVE'/.test(b)) bad.push("หน่วย TRIPS ACTIVE"); if (!/'THB'/.test(b)) bad.push("THB");
    if (!/defaultEligibleSql/.test(stripComments(read(JOBS)))) bad.push("jobs.ts ไม่ใช้ defaultEligibleSql");
    // TRIPS-PROCESS-LEAN §2 (แยกข้อ): F5 ยึดไฟล์ใหม่ของใบนี้ตามรายชื่อ (T1.6b1 23f8a61b7 + T1.6b2 de6660b57 ไม่เพิ่มไฟล์ใหม่ใน src — ตรวจจาก git ตอนแยกข้อ 8 ธ.ค.) · "ไฟล์ใหม่ใดก็ได้ตั้งแต่ฐาน b1" = diff ⇒ ข้อมูล (เดิมจับ src/lib/branding/tokens.ts ที่ใบอื่นย้าย)
    const T16B_OWN_NEW_SRC: readonly string[] = [];
    const PRISMA_IMPORT = /import\s*\{[^}]*\bprisma\b[^}]*\}\s*from\s+["']@\/lib\/core\/db["']/; const importsPrisma = (f: string) => PRISMA_IMPORT.test(read(f));
    for (const f of T16B_OWN_NEW_SRC) if (importsPrisma(f)) bad.push(`ไฟล์ใหม่ของใบ import prisma: ${f}`);
    if (!PRISMA_IMPORT.test('import { prisma } from "@/lib/core/db"')) bad.push("ตัวควบคุม F5: ตัวจับ import prisma ไม่จับสตริงสังเคราะห์");
    await scopeInfo("S-5", () => { const nf = base ? git(["diff", "--name-only", "--diff-filter=A", base.sha, "--", "src"]).split("\n").filter(Boolean) : []; const hit = nf.filter(importsPrisma); ok(hit.length === 0, `ไฟล์ใหม่ (เทียบฐาน b1) import prisma: ${hit.join(", ")}`); });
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
    const hj = (f: string, cur: Record<string, string>) => (base?.head ? (() => { try { return flat(parseJson(git(["show", `${base.head}:${f}`]))); } catch { return {}; } })() : cur); // ORACLE T1.6b2: ข้อความของ b1 ที่ตรึง
    const fth = hj("src/messages/th/trips.json", fthCur), fen = hj("src/messages/en/trips.json", fenCur);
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
    { choice: "AGENCY_MONEY_HELD", heldSatang: 0, request: null, movedSatang: 0 }, // e7 — ORACLE-EDIT A1.5a3 B-1 (ผู้เขียนข้อสอบ a4 รอบ 2): การจองเอเจนซี่ที่ขายแล้วได้แถวผล AGENCY_MONEY_HELD เสมอแม้ยอดจ่าย 0 (§1.12 · cancel-departure.ts :262) ⇒ e7/qe7 ไม่เข้างานปิด NO_MONEY (ปิดเป็น NO_MONEY ไม่ได้ :368 :579) · การจองตรงไม่เปลี่ยน · เดิม NO_MONEY (ยอด 0 ⇒ recon เท่าเดิม)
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

  // ═══════════════ ORACLE T1.6b2 รอบ 0 — ตัวช่วยหน้าลูกค้า + ภาพก่อนงาน (ต้องอยู่ก่อน JB-1: §2.1 ก่อน/หลังเส้นตาย ก่อนงานรัน) ═══════════════
  const BKC = await tryImport("@/lib/platform/trips-book-core");
  const BKS = await tryImport("@/lib/platform/trips-book");
  const PUBI = await tryImport("@/lib/platform/trips-public");
  const BRC = await tryImport("@/components/book/BookReservation");
  const BPR = await tryImport("@/components/book/BookPrices");
  const BI18 = await tryImport("@/components/book/book-i18n");
  const TSH = await tryImport("@/components/trips/trips-shared");
  const B2 = typeof BKC.mod?.bookDepCancelOf === "function";
  console.log(`  ℹ️ b2 ${B2 ? "สร้างแล้ว (trips-book-core มี bookDepCancelOf)" : "ยังไม่สร้าง — ข้อของ b2 จะแดงแบบ notBuilt"} · ระยะเลน ${t16bPhase(ROOT)}`);
  /** เงื่อนไขของสิ่งที่ b2 ต้องสร้าง: b2 ยังไม่สร้าง ⇒ notBuilt · สร้างแล้ว ⇒ แดงจริง */
  const need2 = (cond: unknown, why: string) => { if (!cond) { if (!B2) nb(why); throw new AssertFail(why); } };
  let ipN = 0;
  const nextIp = () => { ipN++; const ip = `100.73.${(ipN >> 8) & 255}.${ipN & 255}`; const f = PUBI.mod?.bookClientKey; if (typeof f === "function") usedClientKeys.push(String((f as AnyFn)(ip))); return ip; };
  /** openBookReservation จริง (นาฬิกาฉีด) ⇒ { ok, vm } | ผิด */
  const openRes = async (b: Bk, now: Date, lang: "th" | "en" = "th"): Promise<Rec> => {
    const f = BKS.mod?.openBookReservation; if (typeof f !== "function") return { ok: "NONE", e: `ไม่มี openBookReservation (${BKS.err.slice(0, 80)})` };
    const ck = typeof PUBI.mod?.bookClientKey === "function" ? String((PUBI.mod.bookClientKey as AnyFn)(nextIp())) : null;
    try { return asRec(await (f as AnyFn)({ shop: b.shop.shopSlug, token: b.token, lang, acceptLanguage: lang, clientKey: ck }, { now })) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; }
  };
  /** BookReservation จริงกับ vm ของบริการ (ไม่ผ่าน page.tsx · หน้าจริงตรวจที่ pageHtml) */
  const resComp = (vm: Rec, b: Bk): string => {
    ok(RX, `เรนเดอร์ไม่ได้ (${renderErr})`); const C = BRC.mod?.BookReservation; ok(typeof C === "function", `ไม่มี BookReservation (${BRC.err.slice(0, 80)})`);
    const home = `/book/${b.shop.shopSlug}`; const frame = { locale: vm.locale, homeHref: home, langHrefs: { th: `${home}/my/${b.token}?lang=th`, en: `${home}/my/${b.token}?lang=en` } };
    return String((RX?.rds.renderToStaticMarkup as AnyFn)((RX?.react.createElement as AnyFn)(C, { vm, frame })));
  };
  const inPublic = async (path: string, search: string, hdrs: Record<string, string>, g: () => unknown): Promise<unknown> => {
    ok(asRec(nextWork?.workAsyncStorage) && asRec(nextWorkUnit?.workUnitAsyncStorage) && typeof nextCookies?.RequestCookies === "function", "ตั้งขอบเขตคำขอของ Next ไม่ได้");
    const reqq = new Request(`http://qc.local${path}${search}`, { headers: { "user-agent": "qc-t16b2", ...hdrs } });
    const jar = new (nextCookies?.RequestCookies as new (h: Headers) => unknown)(reqq.headers);
    const workStore = { route: path, page: `${path}/page`, forceStatic: false, dynamicShouldError: false, isStaticGeneration: false, fallbackRouteParams: null, incrementalCache: {}, pendingRevalidatedTags: [] };
    const unitStore = { type: "request", phase: "render", implicitTags: [], cookies: jar, mutableCookies: jar, userspaceMutableCookies: jar, headers: reqq.headers, draftMode: undefined, rootParams: {}, url: { pathname: path, search } };
    const run = (s0: Rec | null, store: unknown, h: () => unknown) => (s0?.run as (st1: unknown, h1: () => unknown) => unknown).call(s0, store, h);
    return run(asRec(nextWork?.workAsyncStorage), workStore, () => run(asRec(nextWorkUnit?.workUnitAsyncStorage), unitStore, g));
  };
  /** หน้า /book/[shop]/my/[token] จริง (page.tsx · นาฬิกาจริง · ไม่มี JS) */
  const pageHtml = async (b: Bk, sp: Record<string, string> = {}): Promise<string> => {
    const PRES = await tryImport("@/app/book/[shop]/my/[token]/page"); const Page = PRES.mod?.default; ok(typeof Page === "function", `โหลดหน้า my/[token] ไม่ได้ (${PRES.err.slice(0, 100)})`); ok(RX, `เรนเดอร์ไม่ได้ (${renderErr})`);
    const search = Object.keys(sp).length ? `?${new URLSearchParams(sp)}` : ""; let el: unknown;
    try { el = await inPublic(`/book/${b.shop.shopSlug}/my/${b.token}`, search, { "x-real-ip": nextIp(), "accept-language": sp.lang ?? "th" }, () => (Page as AnyFn)({ params: Promise.resolve({ shop: b.shop.shopSlug, token: b.token }), searchParams: Promise.resolve(sp) })); }
    catch (e) { throw new AssertFail(`หน้าลูกค้า ${b.key} throw: ${errMsg(e).slice(0, 100)} ${String(asRec(e)?.digest ?? "")}`); }
    return String((RX?.rds.renderToStaticMarkup as AnyFn)(el));
  };
  type Cap = { at: string; key: string; lang: "th" | "en"; r: Rec; html: string };
  const CAPS: Cap[] = [];
  const capture = async (at: string, now: Date, keys: string[], langs: ("th" | "en")[] = ["th", "en"]) => {
    for (const k of keys) for (const L of langs) {
      const b = BK[k]; if (!b) { CAPS.push({ at, key: k, lang: L, r: { ok: "NOFX" }, html: "" }); continue; }
      const r = await openRes(b, now, L); let html = "";
      if (r.ok === true) { try { html = resComp(asRec(r.vm) ?? {}, b); } catch (e) { html = `RENDER_ERR ${errMsg(e)}`; } }
      CAPS.push({ at, key: k, lang: L, r, html });
    }
  };
  const E_KEYS = ["e1", "e2", "e3", "e4", "e5", "e6", "e7", "e8", "e9", "e10", "e11", "e12"];
  const T_PRE = addMs(NOW_C, 3 * HOUR);
  if (!fxErr.A && !setupErr) {
    try {
      await capture("pre", T_PRE, E_KEYS); // ก่อนเส้นตาย (e5 ย้ายแล้ว · e6 โอนคืนแล้ว)
      await capture("edge0", new Date(DECIDE_BY), ["e1", "e3"], ["th"]); await capture("edge1", addMs(DECIDE_BY, 1), ["e1", "e3"], ["th"]); // ขอบเส้นตาย
      await capture("overdue", NOW_J1, E_KEYS); // เลยเส้นตาย ก่อนงานรัน
      if (!fxErr.J) { await capture("tzedge0", new Date(DECIDE_BY_TOKYO), ["j1"], ["th"]); await capture("tzedge1", addMs(DECIDE_BY_TOKYO, 1), ["j1"], ["th"]); } // ORACLE-EDIT รอบ 1 N2: หน่วยโตเกียวที่ขอบเส้นตาย (ก่อน JB-3 ปิด j1)
    } catch (e) { console.log(`  ⚠️ ภาพก่อนงาน (b2): ${errMsg(e)}`); }
  }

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
  await st("JB-1", "[งาน+ฐาน] §2.1 รอบ 1 (NOW_J1 · tenantIds ร้าน A): ผล refunds 4 (e1 e2 e9 e12) · refundsAwaitingApproval 1 (e4) · noMoney 1 (e3) · raced 0 · held {AGENCY_HELD 2 (e7 e8 · B-1)} · failed [] · more false · คำขอ/แถวผล/สถานะตามตาราง (e1 410,000 pt 60,000 · e2 210,000 pt 0 · e4 QUOTED 173,000 pt 25,317 · e9 410,000 · e12 123,000 pt 18,000 · g0 ทุกตัว · by SYSTEM · ป้ายคืนเต็ม · VAT = Σ ใบรับ) · e3 NO_MONEY ปิด · งวด e2 ไม่แตะ · dB sold 9 · e5 e6 e7 e8 e10 e11 ไม่แตะ · ไม่มี TripMoneyEvent ใหม่ · ไม่มีอีเวนต์ trips.payment.* · ไม่มี ServiceMessageLog", async () => {
    needFx("A"); needJob();
    const mev0 = await countRows(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "tenantId" = $1`, [tA()]);
    const pay0 = await countRows(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1 AND type LIKE 'trips.payment.%'`, [tA()]);
    const sml0 = await countRows(`SELECT count(*)::int AS n FROM "ServiceMessageLog" WHERE "tenantId" = $1`, [tA()]);
    const d2due0 = (await dues(B("e2").id)).map((x) => `${x.seq}:${x.status}:${x.paidSatang}:${isoOf(x.dueAt)}`);
    const untouched = ["e5", "e6", "e7", "e8", "e10", "e11"]; /* ORACLE-EDIT A1.5a3 B-1 (ผู้เขียนข้อสอบ a4 รอบ 2): การจองเอเจนซี่ที่ขายแล้วได้แถวผล AGENCY_MONEY_HELD เสมอแม้ยอดจ่าย 0 (§1.12 · cancel-departure.ts :262) ⇒ e7/qe7 ไม่เข้างานปิด NO_MONEY (ปิดเป็น NO_MONEY ไม่ได้ :368 :579) · การจองตรงไม่เปลี่ยน · เดิมไม่มี e7 */ const before: Record<string, string> = {};
    for (const k of untouched) before[k] = JSON.stringify([await bk(B(k).id), await q(`SELECT choice, "by", "refundRequestId", "updatedAt" FROM "TripDepartureCancelOutcome" WHERE "bookingId" = $1 ORDER BY id`, [B(k).id]), (await reqs(B(k).id)).length]);
    const r = await runJob(NOW_J1, [tA()]);
    const bad: string[] = [];
    if (!isDeepStrictEqual(counts(r), [4, 1, 1, 0])) bad.push(`จำนวน ${fmt(counts(r))}`); if (!isDeepStrictEqual(heldOf(r), heldExp({ AGENCY_HELD: 2 }))) bad.push(`held ${fmt(r.held)}`); // ORACLE-EDIT A1.5a3 B-1 (ผู้เขียนข้อสอบ a4 รอบ 2): การจองเอเจนซี่ที่ขายแล้วได้แถวผล AGENCY_MONEY_HELD เสมอแม้ยอดจ่าย 0 (§1.12 · cancel-departure.ts :262) ⇒ e7/qe7 ไม่เข้างานปิด NO_MONEY (ปิดเป็น NO_MONEY ไม่ได้ :368 :579) · การจองตรงไม่เปลี่ยน · เดิม [4,1,2,0] · AGENCY_HELD 1
    if (failedOf(r).length || r.more !== false) bad.push(`failed/more ${fmt([r.failed, r.more])}`);
    await checkJobReq(B("e1"), 0, "APPROVED", ONE, PARK, bad); await checkJobReq(B("e2"), 0, "APPROVED", DEP_TRIP2, 0, bad); await checkJobReq(B("e4"), 0, "QUOTED", E4_TOTAL, E4_PT, bad);
    await checkJobReq(B("e9"), 0, "APPROVED", ONE, PARK, bad); await checkJobReq(B("e12"), 0, "APPROVED", DEP_ALL1, 18_000, bad);
    const e4pt = (await evs(B("e4").id, "RECEIVED")).reduce((s, x) => s + num(x.passThroughSatang), 0); if (e4pt !== E4_PT) bad.push(`e4 Σ pt ใบรับ ${e4pt}`);
    await checkNoMoney(B("e3"), bad); { const o7 = await outOf(B("e7")); if (o7.choice !== "AGENCY_MONEY_HELD" || o7.by !== "STAFF" || (await bk(B("e7").id)).status !== "CONFIRMED" || (await reqs(B("e7").id)).length) bad.push(`e7 ${fmt([o7.choice, o7.by])}`); } // B-1: เดิม checkNoMoney(e7)
    for (const k of ["e1", "e2", "e4", "e9", "e12"]) if ((await bk(B(k).id)).status === "CANCELLED") bad.push(`${k} ถูกปิด`);
    if (!isDeepStrictEqual((await dues(B("e2").id)).map((x) => `${x.seq}:${x.status}:${x.paidSatang}:${isoOf(x.dueAt)}`), d2due0)) bad.push("งวด e2 ถูกแตะ");
    for (const k of untouched) { const now1 = JSON.stringify([await bk(B(k).id), await q(`SELECT choice, "by", "refundRequestId", "updatedAt" FROM "TripDepartureCancelOutcome" WHERE "bookingId" = $1 ORDER BY id`, [B(k).id]), (await reqs(B(k).id)).length]); if (now1 !== before[k]) bad.push(`${k} ถูกแตะ`); }
    const dB = await depRow(D("A.B")); if (num(dB.sold) !== 9) bad.push(`dB sold ${dB.sold}`); /* B-1: เดิม 7 (e7 2 ที่ไม่ถูกงานคืน) */ await seatInv(D("A.B"), "dB");
    if ((await countRows(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "tenantId" = $1`, [tA()])) !== mev0) bad.push("มี TripMoneyEvent ใหม่");
    if ((await countRows(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1 AND type LIKE 'trips.payment.%'`, [tA()])) !== pay0) bad.push("มีอีเวนต์ trips.payment.*");
    if ((await countRows(`SELECT count(*)::int AS n FROM "ServiceMessageLog" WHERE "tenantId" = $1`, [tA()])) !== sml0) bad.push("มีแถว ServiceMessageLog");
    for (const k of ["e1", "e2", "e3", "e4", "e7", "e9", "e12"]) { const mi = await moneyInv(B(k).id); if (mi.length) bad.push(`${k}: ${mi.join(",")}`); }
    ok(bad.length === 0, bad.join(" · ")); jb1Done = true;
  });
  await st("JB-2", "[งาน] กันซ้ำ: §2.1 รอบ 2 ทันที (NOW_J1) ⇒ ทุกจำนวน 0 · held {AGENCY_HELD 2 (B-1)} · ไม่มีอะไรเปลี่ยนในร้าน A (การจอง/แถวผล/คำขอ/งวด/เงิน/outbox/audit/ที่นั่ง) · Promise.all สองงานบนร้าน D2 (2 มีเงิน 1 ไม่มี) ⇒ รวม refunds 2 noMoney 1 · คำขอติดป้าย 1 ใบต่อการจอง · failed [] · ไม่มี unique violation", async () => {
    needJob(); ok(jb1Done, "JB-1 ไม่ผ่าน"); const s0 = await snapA();
    const r = await runJob(NOW_J1, [tA()]); const bad: string[] = [];
    if (!isDeepStrictEqual(counts(r), [0, 0, 0, 0]) || !isDeepStrictEqual(heldOf(r), heldExp({ AGENCY_HELD: 2 })) || failedOf(r).length || r.more !== false) bad.push(`รอบ 2 ${fmt(r)}`); // B-1: เดิม AGENCY_HELD 1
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
  await st("JB-14", "[งาน+บริการ+ลิ้นชัก] §2.1 e9 (OQ99 · M3): ร้าน (canDecide) ถอน g0 ที่ NOW_W (ข้อสอบตั้ง updatedAt) ⇒ PENDING · ลิ้นชัก e9 ที่ NOW_W + 1 ชม. coolingUntil = NOW_W + 24 ชม. · งานที่ NOW_W + 23 ชม. ⇒ held {AGENCY_HELD 2 (B-1) · COOLING 1} ไม่ยื่น · งานที่ NOW_W + 24 ชม. + 1 ms ⇒ refunds 1 = e9 g1 APPROVED 410,000 · g0 WITHDRAWN · รุ่น 2 ใบ", async () => {
    needJob(); ok(jb7Done, "JB-7 ไม่ผ่าน"); const e9 = B("e9"); const g0 = String((await jobReqs(e9.id, e9.dep))[0]?.id ?? ""); const bad: string[] = [];
    V(await withdrawSvc(e9, g0, NOW_W, true), "ถอน e9 g0"); await setUpdated(g0, NOW_W); if ((await outOf(e9)).choice !== "PENDING") bad.push("แถวผล e9 ไม่ PENDING");
    const cc = asRec((await drawerVM(shop("A").owner, e9, addMs(NOW_W, HOUR))).cancelChoice) ?? {}; need("coolingUntil" in cc, "BookingCancelChoiceVM ยังไม่มี coolingUntil");
    if (isoOf(cc.coolingUntil) !== addMs(NOW_W, DAY).toISOString()) bad.push(`coolingUntil ${fmt(cc.coolingUntil)}`);
    const r1 = await runJob(addMs(NOW_W, 23 * HOUR), [tA()]); if (!isDeepStrictEqual(counts(r1), [0, 0, 0, 0]) || !isDeepStrictEqual(heldOf(r1), heldExp({ AGENCY_HELD: 2, COOLING: 1 }))) bad.push(`+23 ชม. ${fmt([counts(r1), r1.held])}`);
    if ((await jobReqs(e9.id, e9.dep)).length !== 1) bad.push("ยื่นในช่วงพัก");
    const r2 = await runJob(addMs(NOW_W, DAY + 1), [tA()]); if (!isDeepStrictEqual(counts(r2), [1, 0, 0, 0]) || !isDeepStrictEqual(heldOf(r2), heldExp({ AGENCY_HELD: 2 }))) bad.push(`+24 ชม. 1 ms ${fmt([counts(r2), r2.held])}`);
    await checkJobReq(e9, 1, "APPROVED", ONE, PARK, bad); if ((await reqRow(g0)).status !== "WITHDRAWN" || (await jobReqs(e9.id, e9.dep)).length !== 2) bad.push("รุ่น e9");
    ok(bad.length === 0, bad.join(" · ")); jb14Done = true;
  });
  groupLine("JB");

  // ═══════════════ RC2. การ์ด/กระทบยอด (dB หลังทุกขั้น) ═══════════════
  console.log("\n── RC2: การ์ดรอบ · กระทบยอด (§6.2) ──");
  const T_CARD = addMs(NOW_W, DAY + 2);
  await st("RC2-1", "[บริการ+หน้า] การ์ด dB หลังทุกขั้น (T_CARD): systemRefund 5 (e1 e2 e4 e9 e12) · systemClosed 1 (e3 · B-1 เดิม 2) · notFiled {AGENCY_HELD 2 (e7 e8 · B-1 เดิม 1) · อื่น 0} · cooling 0 · recon 2,296,000 = 410,000 + 1,376,000 (346,000 · 1,030,000) + 410,000 + 100,000 · เรนเดอร์ th/en: trips-depcancel-system (5 · 1 · \"แจ้งลูกค้าเอง\") · trips-depcancel-notfiled (2 · \"ร้านต้องตัดสิน\") · ไม่มี trips-depcancel-cooling · trips-depcancel-recon มีทุกยอด · อังกฤษไม่มีอักษรไทย", async () => {
    needJob(); ok(jb14Done, "JB-14 ไม่ผ่าน"); const s = await statusOf(shop("A"), "A.B", T_CARD); need("recon" in s && "notFiled" in s, "DepartureCancelVM.status ยังไม่มี recon/notFiled");
    const bad: string[] = []; const nf = asRec(s.notFiled) ?? {};
    if (num(s.systemRefund) !== 5 || num(s.systemClosed) !== 1 || num(s.cooling) !== 0) /* B-1: เดิม systemClosed 2 */ bad.push(`จำนวน ${fmt([s.systemRefund, s.systemClosed, s.cooling])}`);
    if (!isDeepStrictEqual(Object.fromEntries(NOTFILED_KEYS.map((k) => [k, num(nf[k] ?? 0)])), { AGENCY_HELD: 2, CURRENCY: 0, OPEN_REFUND: 0, CAP: 0, ANOMALY: 0 })) bad.push(`notFiled ${fmt(nf)}`); // B-1: เดิม AGENCY_HELD 1
    const rc = asRec(s.recon) ?? {}; if (!isDeepStrictEqual(Object.fromEntries(Object.keys(RECON).map((k) => [k, rc[k]])), RECON)) bad.push(`recon ${fmt(rc)}`);
    for (const L of ["th", "en"] as const) {
      const h = await cardAt(shop("A"), "A.B", T_CARD, L); const sy = unent(byTestid(h, "trips-depcancel-system")), nfx = unent(byTestid(h, "trips-depcancel-notfiled")), re = unent(byTestid(h, "trips-depcancel-recon"));
      if (!/\b5\b/.test(sy) || !/\b1\b/.test(sy) || /* B-1: เดิม 2 */ (L === "th" && !sy.includes("แจ้งลูกค้าเอง"))) bad.push(`${L} system "${sy}"`);
      if (!/\b2\b/.test(nfx) || /* B-1: เดิม 1 */ (L === "th" && !nfx.includes("ร้านต้องตัดสิน"))) bad.push(`${L} notfiled "${nfx}"`);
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
    for (const k of ["e1", "e2", "e3", "e4", "e9", "e12"]) { // ORACLE-EDIT A1.5a3 B-1 (ผู้เขียนข้อสอบ a4 รอบ 2): การจองเอเจนซี่ที่ขายแล้วได้แถวผล AGENCY_MONEY_HELD เสมอแม้ยอดจ่าย 0 (§1.12 · cancel-departure.ts :262) ⇒ e7/qe7 ไม่เข้างานปิด NO_MONEY (ปิดเป็น NO_MONEY ไม่ได้ :368 :579) · การจองตรงไม่เปลี่ยน · เดิมมี e7 (NO_MONEY ของงาน)
      const b = B(k); const as = (await choiceAudits(b)).filter((a) => asRec(a.after)?.job === JOB); const isNm = k === "e3";
      if (!as.length) { bad.push(`${k} ไม่มี audit ของงาน`); continue; }
      for (const a of as) {
        const x = asRec(a.after) ?? {};
        if (a.actorType !== "SYSTEM" || a.actorId !== null || x.by !== "SYSTEM_DEFAULT" || x.departureId !== D("A.B") || x.choice !== (isNm ? "NO_MONEY" : "REFUND") || !Number.isSafeInteger(x.amountSatang) || !Number.isSafeInteger(x.seq) || typeof x.idemKeyHash !== "string" || String(x.idemKeyHash).includes("refund:")) bad.push(`${k} audit ${fmt(x).slice(0, 160)}`);
        if (!isNm && (!x.refundRequestId || !x.requestStatus || !Number.isSafeInteger(x.gen))) bad.push(`${k} audit REFUND ขาดช่อง`);
        if (pii.some((p) => JSON.stringify(x).includes(p))) bad.push(`${k} audit มีข้อมูลบุคคล`);
      }
      const ev = (await madeEvts(b)).filter((e) => asRec(e.payload)?.by === "SYSTEM_DEFAULT"); if (!ev.length || (!isNm && !asRec(ev[0]?.payload)?.refundRequestId)) bad.push(`${k} cancel_choice_made`);
    }
    if ((await choiceAudits(B("e7"))).some((a) => asRec(a.after)?.job === JOB)) bad.push("e7 (AGENCY_MONEY_HELD) ถูกงานแตะ"); // B-1
    for (const k of ["e3"]) if (!(await outbox("trips.booking.cancelled", tA())).some((e) => asRec(e.payload)?.id === B(k).id || asRec(e.payload)?.bookingId === B(k).id)) bad.push(`${k} ไม่มี trips.booking.cancelled`);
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

  await st("Q1-1", "[หน้า] §2.1 dB (ไม่มี ANOMALY · T_CARD): ข้อความกระทบยอดที่เรนเดอร์ th = สมการของใบ §2.1 ทุกตัวอักษร + วงเล็บแยก \"ยังรอ\" (รอทางเลือก 0 ราย ฿0.00 · เอเจนซี่ถือเงิน 2 ราย ฿1,000.00 · B-1 เดิม 1 ราย) · en ตามถ้อยคำที่ผู้คุมรับ (รอบ 6) · ไม่มีบรรทัด \"ต้องตรวจ\"/needs review · recon.reviewCount 0 · ตัวควบคุม: ตัวตรวจสมการบนจอแดงเมื่อยอดคลาด 1 สตางค์", async () => {
    needJob(); ok(jb14Done, "JB-14 ไม่ผ่าน"); const bad: string[] = [];
    const s = await statusOf(shop("A"), "A.B", T_CARD); const rc = asRec(s.recon) ?? {}; need("reviewCount" in rc, "recon ยังไม่มี reviewCount (Q1)");
    if (num(rc.reviewCount) !== 0 || num(rc.reviewSatang) !== 0) bad.push(`review ${fmt([rc.reviewCount, rc.reviewSatang])}`);
    const exp = { th: `${BRIEF_TH} (รอทางเลือก 0 ราย ฿0.00 · เอเจนซี่ถือเงิน 2 ราย ฿${baht(AGENCY_E8)})`, en: `${BRIEF_EN} (awaiting a choice: 0 bookings THB 0.00 · agency holds the money: 2 bookings THB ${baht(AGENCY_E8)})` }; // B-1: เดิม 1 ราย/1 booking (e7 ยอด 0 ⇒ ยอดเท่าเดิม)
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

  await st("Q1-2", "[งาน+ฐาน+หน้า] ร้าน QA = §2.1 ซ้ำทุกขั้น + ANOMALY 3 ราย (qan paid − refunded = −1,000 จากใบเงินจริง · qas ไม่มีเงิน ที่นั่ง 99 > sold · qac จ่าย 410,000 แต่ไม่ขายแล้ว): งาน NOW_J1 [4,1,1,0] held {AGENCY_HELD 2 (B-1) · ANOMALY 3} → สลิป qe12 → ถอน qe9 → งาน +24 ชม. 1 ms [1,0,0,0] · การ์ด QA.B (T_CARD): ส่วนของ §2.1 ทุกถังเท่า dB · reviewCount 3 · สมการ received = คืนแล้ว + กำลังคืน + ย้าย + ยังรอ + ต้องตรวจ ลงตัวถึงสตางค์กับยอดอิสระจากใบเงิน (TripMoneyEvent ต่อแถวผล · แบบ RC2-3) ทั้งใน VM และข้อความที่เรนเดอร์ th/en · ต้องตรวจ = Σ ใบเงินสุทธิของ 3 ราย", async () => {
    needFx("QA"); needJob(); const qa = shop("QA"); const bad: string[] = [];
    const r1 = await runJob(NOW_J1, [qa.t]); if (!isDeepStrictEqual(counts(r1), [4, 1, 1, 0]) || /* B-1: เดิม [4,1,2,0] · AGENCY_HELD 1 */ !isDeepStrictEqual(heldOf(r1), heldExp({ AGENCY_HELD: 2, ANOMALY: 3 })) || failedOf(r1).length) bad.push(`งาน NOW_J1 ${fmt([counts(r1), r1.held, r1.failed])}`);
    V(await pay(B("qe12"), SLIP, T_E12), "สลิป qe12");
    const g0 = String((await jobReqs(B("qe9").id, B("qe9").dep))[0]?.id ?? ""); V(await withdrawSvc(B("qe9"), g0, NOW_W, true), "ถอน qe9 g0"); await setUpdated(g0, NOW_W);
    for (const L of ["th", "en"] as const) { keep("card QA (ช่วงพัก)", L, await cardAt(qa, "QA.B", addMs(NOW_W, HOUR), L)); keep("drawer qe9 (ช่วงพัก)", L, await drawerAt(qa.owner, B("qe9"), addMs(NOW_W, HOUR), L), B("qe9")); }
    const r2 = await runJob(addMs(NOW_W, DAY + 1), [qa.t]); if (!isDeepStrictEqual(counts(r2), [1, 0, 0, 0]) || !isDeepStrictEqual(heldOf(r2), heldExp({ AGENCY_HELD: 2, ANOMALY: 3 }))) bad.push(`งาน +24 ชม. ${fmt([counts(r2), r2.held])}`);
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

  await st("Q2-1", "[หน้า] Q2 ถ้อยคำเงิน (แถวจริง): en ป้าย e1 = \"…filed a full refund request…\" · การ์ด dB en มี \"filed refund requests for 5 bookings and closed 1 booking\" (B-1 เดิม 2) · O.D (1/1) \"for 1 booking and closed 1 booking\" · th \"5 ราย\"/\"1 ราย\" · ไม่มี \"filed a full refund\" ที่ไม่ตามด้วย request · notFiledWhy ทุกเหตุมีหน่วย (การ์ดจริง: dB AGENCY_HELD 2 · E.1 CURRENCY/OPEN_REFUND/CAP 40 · ANOMALY 1 · QA AGENCY_HELD 2 ANOMALY 3) + ICU ของไฟล์ข้อความ n = 1/2 ทุกเหตุ th \"{n} ราย\" · en \"1 booking\"/\"2 bookings\"", async () => {
    needJob(); ok(qaReady, "Q1-2 ฟิกซ์เจอร์ไม่พร้อม"); needFx("E", "O", "R4"); const bad: string[] = [];
    const en1 = txtOf(byTestid(await drawerAt(shop("A").owner, B("e1"), T_CARD, "en"), "trips-bk-depcancel-by")); if (en1 !== "The system filed a full refund request after the deadline — tell the customer yourself") bad.push(`e1 en "${en1}"`);
    const sysOf = async (s0: Shop, dk: string, at: Date, L: "th" | "en") => txtOf(byTestid(await cardAt(s0, dk, at, L), "trips-depcancel-system"));
    const dBen = await sysOf(shop("A"), "A.B", T_CARD, "en"), dBth = await sysOf(shop("A"), "A.B", T_CARD, "th");
    if (!dBen.includes("filed refund requests for 5 bookings and closed 1 booking")) bad.push(`dB en "${dBen}"`); if (!dBth.includes("ระบบยื่นคืนให้ 5 ราย · ปิดให้ 1 ราย")) bad.push(`dB th "${dBth}"`); // B-1: เดิม closed 2 bookings / ปิดให้ 2 ราย
    const oen = await sysOf(shop("O"), "O.D", addMs(NOW_J1, MIN), "en"); if (!oen.includes("filed refund requests for 1 booking and closed 1 booking")) bad.push(`O.D en "${oen}"`);
    const allEn = [en1, dBen, oen, ...Object.entries(fen).filter(([k]) => k.startsWith("depCancel.")).map(([, v]) => String(v))]; for (const x of allEn) if (/filed a full refund(?! request)/i.test(x)) bad.push(`"filed a full refund" ไม่มี request: "${x.slice(0, 80)}"`);
    const cards: [Shop, string, Date, Record<string, number>][] = [[shop("A"), "A.B", T_CARD, { AGENCY_HELD: 2 }], [shop("E"), "E.1", addMs(NOW_J1, MIN), { CURRENCY: 40, OPEN_REFUND: 40, CAP: 40, ANOMALY: 1 }], [shop("QA"), "QA.B", T_CARD, { AGENCY_HELD: 2, ANOMALY: 3 }]]; // B-1: เดิม AGENCY_HELD 1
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

  // ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
  // ═══ ORACLE T1.6b2 รอบ 0 (ผู้เขียนข้อสอบ · 4 ธ.ค. 2569 · ใบ T1.6b §5 §6.3 §8.1 T1.6b2 §9 PG2/J + มติผู้คุมรอบ 9 K1–K4) ═══
  // ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
  const tx2 = (frag: string) => decode(frag.replace(/<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const BOOK: Record<"th" | "en", Record<string, string>> = { th: flat(parseJson(read("src/messages/th/book.json"))), en: flat(parseJson(read("src/messages/en/book.json"))) };
  const DCK = (k: string) => `res.depCancel.${k}`;
  /** ข้อความของคีย์ §5.5 เป็น regex (ตัวแปร {x} = อะไรก็ได้) · ไม่มีคีย์ ⇒ null */
  const tplRe = (L: "th" | "en", key: string): RegExp | null => { const v = BOOK[L][DCK(key)]; return typeof v === "string" && v.trim() ? new RegExp(v.split(/\{[^}]+\}/).map((p) => esc(p.replace(/\s+/g, " ").trim())).join("[\\s\\S]*?")) : null; };
  const bt = (L: "th" | "en"): AnyFn => { const f = BI18.mod?.bookT; ok(typeof f === "function", "ไม่มี bookT"); return (f as AnyFn)(L) as AnyFn; };
  const bMoney = (L: "th" | "en", satang: number): string => { const f = BPR.mod?.bookMoney; ok(typeof f === "function", "ไม่มี bookMoney"); return decode(String((f as AnyFn)(bt(L), satang))); };
  const fYmd = (L: "th" | "en", ymd: string, wd = true): string => { const f = TSH.mod?.formatYmd, n = BI18.mod?.bookDateNames; ok(typeof f === "function" && typeof n === "function", "ไม่มี formatYmd/bookDateNames"); return String((f as AnyFn)(ymd, (n as AnyFn)(L), wd)); };
  const ymdTz = (d: unknown, tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(isoOf(d)));
  type DcExp = { state: string; heldSatang: number; canMove: boolean; decideByDate: string | null; refundSatang: number | null; kind: string } | null;
  const X = (state: string, heldSatang: number, o: { refund?: number; decide?: string; canMove?: boolean; kind?: string } = {}): DcExp => ({ state, heldSatang, canMove: o.canMove ?? true, decideByDate: o.decide ?? null, refundSatang: o.refund ?? null, kind: o.kind ?? "EXTERNAL" });
  const DC_FIELDS = ["state", "heldSatang", "canMove", "decideByDate", "refundSatang", "kind"] as const;
  const pickDc = (v: unknown): Rec | null => { const r = asRec(v); return r ? Object.fromEntries(DC_FIELDS.map((k) => [k, r[k] ?? null])) : null; };
  const PARTS: Record<string, string[]> = { PENDING: ["title", "reason", "money", "next", "deadline", "ask"], OVERDUE: ["title", "reason", "money", "status", "ask"], REFUND_REVIEW: ["title", "reason", "status", "ask"], REFUND_APPROVED: ["title", "reason", "status", "ask"], REFUND_DONE: ["title", "reason", "status", "ask"], CLOSED: ["title", "reason", "status", "ask"], AGENT: ["title", "reason", "status"] };
  const ALL_PARTS = ["title", "reason", "money", "next", "deadline", "status", "ask"];
  const statusKeyOf = (e: NonNullable<DcExp>): string => ({ OVERDUE: e.heldSatang > 0 ? "overdue" : "overdueNoMoney", REFUND_REVIEW: "review", REFUND_APPROVED: "approved", REFUND_DONE: "done", CLOSED: "closed", AGENT: "agent" } as Record<string, string>)[e.state] ?? "";
  /** §5.4 "ไม่มีใน HTML เลย" — testid ต้องห้าม (prefix) */
  const FORBID_IDS = ["book-voucher", "book-pay", "book-todo", "book-cancel", "book-manage", "book-res-cancelled", "book-res-ended", "book-res-expired", "book-res-late", "book-verify", "book-self", "book-refund-status", "book-full", "book-res-rehold"];
  const forbidRe = new RegExp(`data-testid="(${FORBID_IDS.map(esc).join("|")})[^"]*"`, "g");
  /** รายการต้องห้าม §5.4 + PDPA §8.4 ของหน้าหนึ่งหน้า (ตัวตรวจเดียวกันใช้กับตัวควบคุม) */
  const forbiddenIn = (html: string, ctx: { b: Bk; reqIds: string[]; reasons: string[]; otherDates: string[] }): string[] => {
    const bad: string[] = []; const text = tx2(html);
    for (const m of html.matchAll(forbidRe)) bad.push(`testid ${m[1]}…`);
    if (html.includes("data:image/")) bad.push("data:image/");
    for (const id of ctx.reqIds) if (id && html.includes(id)) bad.push(`เลขคำขอ ${id.slice(0, 12)}`);
    for (const r of ctx.reasons) if (r && text.includes(r)) bad.push(`เหตุที่ร้านพิมพ์ "${r.slice(0, 20)}"`);
    if (text.includes("ผู้ทดสอบ")) bad.push("ชื่อพนักงาน");
    if (ctx.b.name && text.includes(ctx.b.name)) bad.push("ชื่อผู้จอง"); if (ctx.b.phone && html.includes(ctx.b.phone)) bad.push("เบอร์ผู้จอง");
    for (const d of ctx.otherDates) if (d && text.includes(d)) bad.push(`วันของรอบอื่น "${d}"`);
    return [...new Set(bad)];
  };
  const ctxOfBk = async (b: Bk, L: "th" | "en") => {
    const cur = String((await bk(b.id)).departureId ?? b.dep); const prod = String((await depRow(cur)).productId ?? "");
    const others = await q<{ localDate: unknown }>(`SELECT "localDate" FROM "TripDeparture" WHERE "productId" = $1 AND id <> $2`, [prod, cur]);
    const otherDates = others.flatMap((o) => { const y = isoOf(o.localDate).slice(0, 10); return [y, fYmd(L, y, false)]; });
    const reqIds = (await reqs(b.id)).map((r) => String(r.id));
    const reasons = (await q<{ r: string | null }>(`SELECT "cancelReason" AS r FROM "TripDeparture" WHERE id IN (SELECT "departureId" FROM "TripDepartureCancelOutcome" WHERE "bookingId" = $1)`, [b.id])).map((x) => String(x.r ?? "")).concat([WITHDRAW_REASON]);
    return { b, reqIds, reasons, otherDates };
  };
  /** ส่วนตามตาราง §5.4 ของ state ที่คาด + ข้อความตามคีย์ §5.5 + ไม่มีองค์ประกอบโต้ตอบ */
  /** ORACLE-EDIT T1.6b2 รอบ 1 (มติรอบ 11 PG2-1): อักษรไทยในถ้อยคำเท่านั้น — ข้อมูลร้าน (ชื่อร้าน/ช่องทางติดต่อที่แทนใน {contact}) ถูกตัดออกก่อนตรวจ */
  const thaiWording = (text: string, data: string[]): boolean => { let t0 = text; for (const d of data.filter(Boolean).sort((a, b) => b.length - a.length)) t0 = t0.split(d).join(" "); return THAI.test(t0); };
  const shopData = async (b: Bk): Promise<string[]> => [String((await q<{ name: string }>(`SELECT name FROM "Tenant" WHERE id = $1`, [b.shop.t]))[0]?.name ?? "")];
  const blockProblems = (html: string, e: NonNullable<DcExp>, L: "th" | "en", b: Bk, contact: boolean, data: string[] = []): string[] => {
    const bad: string[] = []; const blk = byTestid(html, "book-res-depcancel");
    if (!blk) return ["ไม่มี book-res-depcancel"];
    const open = blk.slice(0, blk.indexOf(">") + 1);
    if (!/role="status"/.test(open)) bad.push("ไม่มี role=status");
    if (!open.includes(`data-state="${e.state}"`)) bad.push(`data-state ${/data-state="([^"]*)"/.exec(open)?.[1]} ≠ ${e.state}`);
    if (!open.includes(`data-kind="${e.kind}"`)) bad.push(`data-kind ${/data-kind="([^"]*)"/.exec(open)?.[1]} ≠ ${e.kind}`);
    const root = byTestid(html, "book-res"); if (!root.slice(0, root.indexOf(">") + 1).includes(`data-depcancel="${e.state}"`)) bad.push("book-res ไม่มี data-depcancel");
    if (/<(form|button|input|select|textarea|script)\b/i.test(blk)) bad.push("มีองค์ประกอบโต้ตอบ/สคริปต์ในก้อน");
    const want = (PARTS[e.state] ?? []).filter((p) => !(p === "next" && e.state === "PENDING" && e.heldSatang === 0 && !e.canMove)); // มติรอบ 10 L8(ก): ไม่มีเงิน + ไม่มี MOVE_DATE ⇒ ไม่มี -next
    for (const p of ALL_PARTS) { const present = has(blk, `book-res-depcancel-${p}`); if (want.includes(p) && !present) bad.push(`ขาด -${p}`); if (!want.includes(p) && present) bad.push(`เกิน -${p}`); }
    const sec = (p: string) => tx2(byTestid(blk, `book-res-depcancel-${p}`));
    const must = (p: string, key: string, extra: string[] = []) => { if (!want.includes(p)) return; const re = tplRe(L, key); const t0 = sec(p); if (!re) bad.push(`ไม่มีคีย์ ${DCK(key)} (${L})`); else if (!re.test(t0)) bad.push(`-${p} ≠ ${key}: "${t0.slice(0, 90)}"`); for (const x of extra) if (!t0.includes(x)) bad.push(`-${p} ไม่มี "${x}"`); };
    must("title", "title"); must("reason", `kind.${e.kind}`);
    const rs = byTestid(blk, "book-res-depcancel-reason"); if (rs && !rs.slice(0, rs.indexOf(">") + 1).includes(`data-kind="${e.kind}"`)) bad.push("-reason ไม่มี data-kind");
    must("money", e.heldSatang > 0 ? "money" : "noMoney", e.heldSatang > 0 ? [bMoney(L, e.heldSatang)] : []);
    must("next", e.canMove ? `${e.heldSatang > 0 ? "nextMove" : "nextMoveNoMoney"}${contact ? "" : "NoContact"}` : "nextRefund", e.canMove ? [b.code] : []); // มติรอบ 12 V4: ไม่มีช่องทางติดต่อ ⇒ คีย์ NoContact (เงื่อนไขเดียวกับ ask)
    must("deadline", e.heldSatang > 0 ? "deadline" : "deadlineNoMoney");
    if (want.includes("status")) { const sk = statusKeyOf(e); const st0 = byTestid(blk, "book-res-depcancel-status"); if (!st0.slice(0, st0.indexOf(">") + 1).includes(`data-state="${sk}"`)) bad.push(`-status data-state ≠ ${sk}`); must("status", sk, e.refundSatang !== null ? [bMoney(L, e.refundSatang)] : []); }
    must("ask", contact ? "ask" : "askNoContact", [b.code]);
    if (L === "en" && thaiWording(tx2(blk), data)) bad.push("ถ้อยคำอังกฤษมีอักษรไทย (หลังตัดข้อมูลร้าน)");
    if (!has(html, "book-res-code")) bad.push("หัวไม่มีรหัสการจอง");
    return bad;
  };
  const dcOf = (r: Rec): { has: boolean; dc: Rec | null } => { const vm = asRec(r.vm) ?? {}; return { has: "depCancel" in vm, dc: asRec(vm.depCancel) }; };

  // ═══════════════ PG2 — หน้าลูกค้า my/[token] (§5 · J6) ═══════════════
  console.log("\n── PG2: หน้าลูกค้าหลังร้านยกเลิกรอบ (§5 · b2) ──");
  if (!fxErr.A && !setupErr && jb14Done) { try { await capture("end", T_CARD, E_KEYS); if (BK.c6) await capture("end", T_CARD, ["c6"]); } catch (e) { console.log(`  ⚠️ ภาพหลังงาน (b2): ${errMsg(e)}`); } }
  const dBy = "2027-04-17";
  const dEy = BK.e10 ? ymdTz((await depRow(D("A.E")).catch(() => ({} as Rec))).cancelDecideBy, "Asia/Bangkok") : "";
  const EXP: Record<string, Record<string, DcExp>> = {
    pre: { e1: X("PENDING", ONE, { decide: dBy }), e2: X("PENDING", DEP_TRIP2, { decide: dBy }), e3: X("PENDING", 0, { decide: dBy }), e4: X("PENDING", E4_TOTAL, { decide: dBy }), e5: null, e6: X("REFUND_DONE", 0, { refund: ONE }),
      e7: X("AGENT", 0), e8: X("AGENT", AGENCY_E8), e9: X("PENDING", ONE, { decide: dBy }), e10: X("PENDING", ONE, { decide: dEy }), e11: null, e12: X("PENDING", DEP_ALL1, { decide: dBy }) },
    edge0: { e1: X("PENDING", ONE, { decide: dBy }), e3: X("PENDING", 0, { decide: dBy }) },
    edge1: { e1: X("OVERDUE", ONE), e3: X("OVERDUE", 0) },
    overdue: { e1: X("OVERDUE", ONE), e2: X("OVERDUE", DEP_TRIP2), e3: X("OVERDUE", 0), e4: X("OVERDUE", E4_TOTAL), e5: null, e6: X("REFUND_DONE", 0, { refund: ONE }), e7: X("AGENT", 0), e8: X("AGENT", AGENCY_E8),
      e9: X("OVERDUE", ONE), e10: X("PENDING", ONE, { decide: dEy }), e11: null, e12: X("OVERDUE", DEP_ALL1) },
    end: { e1: X("REFUND_APPROVED", ONE, { refund: ONE }), e2: X("REFUND_APPROVED", DEP_TRIP2, { refund: DEP_TRIP2 }), e3: X("CLOSED", 0), e4: X("REFUND_REVIEW", E4_TOTAL, { refund: E4_TOTAL }), e5: null, e6: X("REFUND_DONE", 0, { refund: ONE }),
      e7: X("AGENT", 0) /* B-1: เดิม CLOSED (งานปิดไม่ได้แล้ว) */, e8: X("AGENT", AGENCY_E8), e9: X("REFUND_APPROVED", ONE, { refund: ONE }), e10: X("PENDING", ONE, { decide: dEy }), e11: null, e12: X("REFUND_REVIEW", E4_TOTAL, { refund: E4_TOTAL }) },
  };
  /** ตัวตรวจหนึ่งภาพ (VM + HTML ของ BookReservation จริง) */
  const capProblems = async (c: Cap, e: DcExp): Promise<string[]> => {
    if (c.r.ok !== true) return [`${c.at}/${c.key}/${c.lang}: บริการ ${fmt(c.r).slice(0, 120)}`];
    const { has: hasField, dc } = dcOf(c.r); const b = B(c.key); const vm = asRec(c.r.vm) ?? {}; const tag = `${c.at}/${c.key}/${c.lang}`;
    if (!hasField) need2(false, `BookReservationVM ยังไม่มีช่อง depCancel (${tag})`);
    if (e === null) {
      const bad: string[] = []; if (dc !== null) bad.push(`${tag}: depCancel ต้อง null ได้ ${fmt(pickDc(dc))}`);
      if (has(c.html, "book-res-depcancel")) bad.push(`${tag}: มีก้อน depcancel`);
      if (vm.state !== "VOUCHER" || !has(c.html, "book-voucher-qr")) bad.push(`${tag}: ไม่มีวอเชอร์ (state ${vm.state})`);
      return bad;
    }
    const bad: string[] = [];
    if (!isDeepStrictEqual(pickDc(dc), pickDc(e))) bad.push(`${tag}: depCancel ${fmt(pickDc(dc))} ≠ ${fmt(pickDc(e))}`);
    if (vm.voucher !== null || vm.pay !== null || asArr(vm.todo).length || asArr(vm.cancelRows).length || asArr(vm.cancelUntil).length || num(vm.outstandingSatang) !== 0 || vm.selfVerifyNonce !== null || vm.expired !== null) bad.push(`${tag}: vm ยังมีวอเชอร์/จ่าย/สิ่งที่ต้องทำ/ตารางคืน/ยอดค้าง/nonce (${fmt([!!vm.voucher, !!vm.pay, asArr(vm.todo).length, asArr(vm.cancelRows).length, vm.outstandingSatang])})`);
    const mg = asRec(vm.manage); if (!mg || mg.cancel !== null || mg.block !== "ENDED" || mg.refund !== null) bad.push(`${tag}: manage ${fmt(mg)} ≠ { cancel null · ENDED · refund null }`);
    for (const x of forbiddenIn(c.html, await ctxOfBk(b, c.lang))) bad.push(`${tag}: ต้องห้าม ${x}`);
    for (const x of blockProblems(c.html, e, c.lang, b, false, await shopData(b))) bad.push(`${tag}: ${x}`);
    return bad;
  };
  const runCaps = async (ats: string[], keys?: string[]) => {
    const bad: string[] = []; let n = 0;
    for (const c of CAPS) { if (!ats.includes(c.at) || (keys && !keys.includes(c.key))) continue; const e = EXP[c.at]?.[c.key]; if (e === undefined) continue; n++; bad.push(...(await capProblems(c, e))); }
    return { bad, n };
  };
  await st("PG2-1", "[บริการ+หน้า] §2.1 e1–e12 ทุกช่วง (ก่อนเส้นตาย NOW_C+3 ชม. · ขอบเส้นตาย = decideBy / +1 ms · เลยเส้นตายก่อนงาน NOW_J1 · หลังงาน+สลิป+ถอน/ยื่น g1 T_CARD) × th/en: openBookReservation จริง ⇒ vm.depCancel ตามตาราง §5.2 (state · heldSatang · canMove · decideByDate · refundSatang · kind) · การจองที่ย้ายแล้ว/รอบปกติ (e5 e11) ⇒ null + วอเชอร์ · ก้อน book-res-depcancel ตามตาราง §5.4 (ส่วนที่ต้องมี/ห้ามมี · ข้อความตามคีย์ §5.5 · data-state/data-kind · role=status · ไม่มี form/button/input/script) · ไม่มีรายการต้องห้าม §5.4 (book-voucher* book-pay* book-todo* book-cancel* book-manage* book-res-cancelled/ended/expired · data:image/ · เลขคำขอ · เหตุที่ร้านพิมพ์ · ชื่อพนักงาน · ชื่อ/เบอร์ผู้จอง · วันของรอบอื่น) · vm ไม่มีวอเชอร์/จ่าย/สิ่งที่ต้องทำ/ตารางคืน/ยอดค้าง · manage ENDED · ตัวควบคุม: ตัวตรวจต้องห้ามจับวอเชอร์ของ e11 และ HTML สังเคราะห์", async () => {
    needFx("A"); ok(CAPS.some((c) => c.at === "pre"), "ไม่มีภาพก่อนงาน (ฟิกซ์เจอร์ A/ตัวเปิดหน้า)");
    const ctl = CAPS.find((c) => c.at === "pre" && c.key === "e11" && c.lang === "th"); ok(ctl && ctl.r.ok === true, `ตัวควบคุม e11: ${fmt(ctl?.r).slice(0, 160)}`);
    const cx = await ctxOfBk(B("e11"), "th"); const fz = forbiddenIn(ctl?.html ?? "", cx);
    ok(fz.some((x) => x.includes("book-voucher")) && fz.includes("data:image/"), `ตัวควบคุม: ตัวตรวจไม่จับวอเชอร์ของ e11 (${fmt(fz)})`);
    const syn = `<div data-testid="book-res"><p data-testid="book-cancel-until">x</p><p>คลื่นลมแรง ประกาศเตือนภัย</p><p>${B("e11").phone}</p></div>`; const fs = forbiddenIn(syn, { ...cx, reasons: ["คลื่นลมแรง ประกาศเตือนภัย"] });
    ok(fs.length >= 3, `ตัวควบคุม: HTML สังเคราะห์ ${fmt(fs)}`);
    ok(!thaiWording("Tell the shop (ทดสอบ T1.6b A) with booking code X", ["ทดสอบ T1.6b A"]) && thaiWording("Tell the ร้าน (ทดสอบ T1.6b A) code", ["ทดสอบ T1.6b A"]), "ตัวควบคุม: ตัดข้อมูลร้านแล้วถ้อยคำไทยต้องยังถูกจับ");
    const ats = ["pre", "edge0", "edge1", "overdue", ...(jb14Done ? ["end"] : [])]; const { bad, n } = await runCaps(ats);
    console.log(`    ℹ️ PG2-1 ตรวจ ${n} ภาพ (${ats.join("/")}) · ปัญหา ${bad.length}`);
    ok(jb14Done, "JB-14 ไม่ผ่าน ⇒ ไม่มีภาพหลังงาน"); need2(bad.length === 0, bad.slice(0, 6).join(" · "));
  });
  const PG_EXP = async (): Promise<Record<string, DcExp>> => {
    const by = async (k: string) => ymdTz((await depRow(D(k))).cancelDecideBy, "Asia/Bangkok"); const pP = await by("PG.P"), pNP = await by("PG.NP"), pT2 = await by("PG.T2");
    const pq = num((await bk(B("pPQ").id)).paidSatang);
    return { pP1: X("PENDING", ONE, { decide: pP }), pP0: X("PENDING", 0, { decide: pP }), pPR: X("REFUND_APPROVED", ONE, { refund: ONE }), pPD: X("REFUND_DONE", 0, { refund: ONE }), pPQ: X("REFUND_REVIEW", pq, { refund: pq }),
      pPC: X("CLOSED", 0), pPA: X("AGENT", ONE), pPN: X("PENDING", ONE, { decide: pNP, canMove: false }), pPN0: X("PENDING", 0, { decide: pNP, canMove: false }), pO1: X("OVERDUE", ONE, { kind: "SHOP_FAULT" }), pO0: X("OVERDUE", 0, { kind: "SHOP_FAULT" }),
      pPM: null, pPX: X("PENDING", ONE, { decide: pT2, kind: "MIN_NOT_MET" }), pN1: null };
  };
  const PAGES: { key: string; sp: Record<string, string>; html: string; err: string }[] = [];
  const pageOf = async (k: string, sp: Record<string, string> = {}): Promise<string> => {
    const hit = PAGES.find((p) => p.key === k && isDeepStrictEqual(p.sp, sp)); if (hit) { if (hit.err) throw new AssertFail(hit.err); return hit.html; }
    try { const html = await pageHtml(B(k), sp); PAGES.push({ key: k, sp, html, err: "" }); return html; } catch (e) { PAGES.push({ key: k, sp, html: "", err: errMsg(e) }); throw e; }
  };
  /** หน้าจริงหนึ่งหน้า: ค่าคาด null ⇒ วอเชอร์ ไม่มีก้อน · ไม่ null ⇒ ก้อนตาม §5.4 + ต้องห้าม + ไม่มี book-manage (page.tsx selfManage null) */
  const pageProblems = async (k: string, e: DcExp, sp: Record<string, string> = {}): Promise<string[]> => {
    const L = sp.lang === "en" ? "en" : "th"; const html = await pageOf(k, sp); const tag = `หน้า ${k}${Object.keys(sp).length ? `?${new URLSearchParams(sp)}` : ""}`;
    if (e === null) return has(html, "book-res-depcancel") || !has(html, "book-voucher-qr") ? [`${tag}: ต้องเป็นวอเชอร์ไม่มีก้อน`] : [];
    if (!has(html, "book-res-depcancel")) need2(false, `${tag}: ยังไม่มีก้อน book-res-depcancel`);
    return [...forbiddenIn(html, await ctxOfBk(B(k), L)).map((x) => `${tag}: ต้องห้าม ${x}`), ...blockProblems(html, e, L, B(k), true, await shopData(B(k))).map((x) => `${tag}: ${x}`)];
  };
  await st("PG2-2", "[บริการ+หน้า] ย้ายแล้ว (A7): e5 (ย้ายไป dT · ทุกช่วง) และ pPM (หน้าจริง) ⇒ ไม่มี book-res-depcancel · มีวอเชอร์ (book-voucher-qr) · วันที่บนหัว = วันของรอบใหม่ · c6 (ย้าย C6.1 → C6.2 แล้ว C6.2 ถูกยกเลิก · งานยื่น g0) ⇒ ก้อนขึ้นตามรอบใหม่ (REFUND_APPROVED · วันที่ = C6.2) · pPX (หน้าจริง · ปลายทาง PG.T2 ถูกยกเลิก MIN_NOT_MET) ⇒ ก้อน PENDING ของ PG.T2 · ตัวควบคุม: pN1 รอบปกติ = วอเชอร์", async () => {
    needFx("A", "PG"); const bad: string[] = [];
    for (const c of CAPS.filter((x) => x.key === "e5")) { if (c.r.ok !== true) { bad.push(`e5 ${c.at} ${fmt(c.r).slice(0, 80)}`); continue; } const vm = asRec(c.r.vm) ?? {}; if (vm.date !== isoOf((await depRow(D("A.T"))).localDate).slice(0, 10)) bad.push(`e5 ${c.at} วันที่ ${vm.date}`); }
    const r5 = await runCaps(["pre", "overdue", "end"], ["e5"]); bad.push(...r5.bad);
    const ex = await PG_EXP();
    for (const k of ["pPM", "pN1"]) bad.push(...(await pageProblems(k, null)));
    const hm = await pageOf("pPM"); if (!tx2(byTestid(hm, "book-res")).includes(fYmd("th", isoOf((await depRow(D("PG.T"))).localDate).slice(0, 10)))) bad.push("pPM หัวไม่ใช่วันของ PG.T");
    const c6 = CAPS.filter((x) => x.key === "c6" && x.at === "end"); if (!c6.length) bad.push("ไม่มีภาพ c6");
    for (const c of c6) { const { has: hf, dc } = dcOf(c.r); if (!hf) need2(false, "BookReservationVM ยังไม่มี depCancel"); const vm = asRec(c.r.vm) ?? {}; if (asRec(dc)?.state !== "REFUND_APPROVED" || vm.date !== isoOf((await depRow(D("C6.2"))).localDate).slice(0, 10) || has(c.html, "book-voucher-qr")) bad.push(`c6 ${c.lang} ${fmt([pickDc(dc), vm.date])}`); }
    bad.push(...(await pageProblems("pPX", ex.pPX ?? null)));
    need2(bad.length === 0, bad.slice(0, 6).join(" · "));
  });
  await st("PG2-3", "[หน้า] page.tsx จริง (นาฬิกาจริง · ไม่มี JS): ทุกการจองของร้าน PG ตามตาราง §5.2/§5.4 (PENDING มี/ไม่มีเงิน · ไม่มี MOVE_DATE ⇒ nextRefund · OVERDUE มี/ไม่มีเงิน SHOP_FAULT · REVIEW · APPROVED · DONE · CLOSED · AGENT · ask มีช่องทางติดต่อ) · CLOSED/REFUND_DONE ไม่มี book-res-cancelled ซ้อน · ไม่มี book-manage (selfManage null) · ?do=cancel (pP1 pO1 pPR) ⇒ ไม่มี book-verify / <form · ?lang=en ⇒ ไม่มีอักษรไทยทั้งหน้า (ยกเว้นชื่อตัวเลือก \"ร่วมกลุ่ม\" = หนี้ J7 เดิม · รายงาน) · ตัวควบคุม: pN1 ?do=cancel ยังมีทางยืนยันเบอร์ (book-verify) และ ?lang=en ของ pN1 ผ่านตัวตรวจเดียวกัน", async () => {
    needFx("PG"); const ex = await PG_EXP(); const bad: string[] = [];
    for (const [k, e] of Object.entries(ex)) if (e) for (const L of ["th", "en"] as const) bad.push(...(await pageProblems(k, e, L === "en" ? { lang: "en" } : {})));
    for (const k of ["pPC", "pPD"]) if (has(await pageOf(k), "book-res-cancelled")) bad.push(`${k}: book-res-cancelled ซ้อน`);
    for (const k of ["pP1", "pO1", "pPR"]) { const h = await pageOf(k, { do: "cancel" }); if (has(h, "book-verify") || /<form\b/i.test(h)) bad.push(`${k}?do=cancel: มีฟอร์มยืนยันเบอร์`); if (ex[k]) bad.push(...blockProblems(h, ex[k] as NonNullable<DcExp>, "th", B(k), true).map((x) => `${k}?do=cancel: ${x}`)); }
    const ctl = await pageOf("pN1", { do: "cancel" }); ok(has(ctl, "book-verify") && /<form\b/i.test(ctl), "ตัวควบคุม: pN1 ?do=cancel ไม่มีฟอร์มยืนยันเบอร์ (ตัวตรวจ ?do=cancel ใช้ไม่ได้)");
    // ORACLE-EDIT T1.6b2 รอบ 1 (มติรอบ 11 PG2-3): ยกเว้นป้ายสลับภาษา shell.langTh ของ BookShell (ของเดิม · ทั้งโหนดเท่ากับป้ายเท่านั้น) + หนี้ J7 "ร่วมกลุ่ม" · ตัวควบคุม pN1: ไม่ยกเว้น ⇒ เจอป้าย · ยกเว้น ⇒ ไม่เหลือ
    const LANG_TH = BOOK.en["shell.langTh"] ?? ""; ok(THAI.test(LANG_TH), `ไม่มีป้าย shell.langTh (${LANG_TH})`);
    const debt = ["ร่วมกลุ่ม"]; const thaiLeft = (h: string, exemptLabel = true) => nodesOf(h).filter((n) => !(exemptLabel && n === LANG_TH)).map((n) => { let t0 = n; for (const d of debt) t0 = t0.split(d).join(""); return t0; }).join(" ").match(/[฀-๿]+/g) ?? ([] as string[]);
    { const h0 = await pageOf("pN1", { lang: "en" }); ok(thaiLeft(h0, false).includes(LANG_TH) && thaiLeft(h0).length === 0, `ตัวควบคุม pN1: ไม่ยกเว้น ${fmt(thaiLeft(h0, false))} · ยกเว้น ${fmt(thaiLeft(h0))}`); }
    for (const k of [...Object.keys(ex), "pN1"]) { const h = await pageOf(k, { lang: "en" }); const left = thaiLeft(h); if (left.length) bad.push(`${k}?lang=en: อักษรไทย ${fmt(left.slice(0, 3))}`); }
    const j7 = tx2(await pageOf("pN1", { lang: "en" })).includes("ร่วมกลุ่ม"); console.log(`    ℹ️ หนี้ J7 (ชื่อตัวเลือกไทยบนหน้าอังกฤษ): ${j7 ? "ยังเห็น" : "ไม่เห็นแล้ว"}`);
    need2(bad.length === 0, bad.slice(0, 6).join(" · "));
  });
  await st("PG2-4", "[บริการ+หน้า] ฉีดข้อผิดพลาดตัวอ่านแถวผล (findBookDepCancel โยน · ห่อที่ตัวคอมไพล์ของ public-booking.ts): openBookReservation ของ e1 (T_CARD) ⇒ ok:false BUSY (ไม่ใช่วอเชอร์) · หน้า pP1 / pO1 ⇒ book-res-unavailable ไม่มี book-voucher* / data:image/ · ตัวควบคุม: ปิดสวิตช์ ⇒ ok + depCancel ไม่ null · ตัวห่อถูกเรียกจริง (ตัวนับ > 0) · ค่าผิดรูปจากฐาน: cancelKind ของ PG.O = 'XYZ' (แถวตรง · คืนค่าใน finally) ⇒ BUSY", async () => {
    needFx("A", "PG"); const G = globalThis as unknown as Record<string, unknown>;
    need2(qcPbInjected !== "", "public-booking.ts ไม่มี findBookDepCancel (ห่อไม่ได้)"); const bad: string[] = [];
    const c0 = num(G.__qcT16bDcCalls ?? 0); const off = await openRes(B("e1"), T_CARD); if (off.ok !== true || !dcOf(off).dc) bad.push(`ตัวควบคุม (ปิดสวิตช์) ${fmt(off).slice(0, 100)}`);
    G.__qcT16bDcThrow = true;
    try {
      const on = await openRes(B("e1"), T_CARD); if (on.ok !== false || on.code !== "BUSY") bad.push(`e1 ฉีดแล้ว ${fmt(on).slice(0, 120)}`);
      for (const k of ["pP1", "pO1"]) { PAGES.splice(0, PAGES.length, ...PAGES.filter((p) => p.key !== k)); const h = await pageHtml(B(k)); if (!has(h, "book-res-unavailable") || /data-testid="book-voucher/.test(h) || h.includes("data:image/")) bad.push(`หน้า ${k} ฉีดแล้ว: ${has(h, "book-res-unavailable") ? "" : "ไม่ใช่ book-res-unavailable · "}${h.includes("data:image/") ? "มี data:image/" : ""}`); }
    } finally { G.__qcT16bDcThrow = false; }
    if (num(G.__qcT16bDcCalls ?? 0) <= c0) bad.push("ตัวห่อไม่ถูกเรียก (ตัวอ่านไม่ได้ผ่าน findBookDepCancel ของ public-booking.ts)");
    const ok1 = await openRes(B("e1"), T_CARD); if (ok1.ok !== true) bad.push(`หลังปิดสวิตช์ ${fmt(ok1).slice(0, 100)}`);
    const dO = D("PG.O"); const kind0 = String((await depRow(dO)).cancelKind ?? "");
    try {
      let planted = true; try { await pool.query(`UPDATE "TripDeparture" SET "cancelKind" = 'XYZ' WHERE id = $1`, [dO]); } catch (e) { planted = false; console.log(`    ℹ️ ปลูก cancelKind ผิดรูปไม่ได้ (constraint): ${errMsg(e).slice(0, 80)}`); }
      if (planted) { const r = await openRes(B("pO1"), new Date()); if (r.ok !== false || r.code !== "BUSY") bad.push(`cancelKind ผิดรูป ⇒ ${fmt(r).slice(0, 120)} (ต้อง BUSY)`); }
    } finally { await pool.query(`UPDATE "TripDeparture" SET "cancelKind" = $2 WHERE id = $1`, [dO, kind0]); }
    need2(bad.length === 0, bad.join(" · "));
  });
  const DC_KEYS = ["title", "kind.EXTERNAL", "kind.MIN_NOT_MET", "kind.SHOP_FAULT", "money", "noMoney", "nextMove", "nextMoveNoMoney", "nextRefund", "deadline", "deadlineNoMoney", "overdue", "overdueNoMoney", "review", "approved", "done", "closed", "agent", "ask", "askNoContact", /* มติรอบ 12 V4 */ "nextMoveNoContact", "nextMoveNoMoneyNoContact"];
  /** ถ้อยคำ §5.5 (มติ B7 · ผู้คุมรับ) — ตรึงทุกตัวอักษรหลังยุบช่องว่าง */
  const DC_TEXT: Record<string, [string, string]> = {
    title: ["ทริปวันที่ {date} ไม่ออกเดินทาง", "Your trip on {date} will not go ahead"],
    "kind.EXTERNAL": ["ร้านยกเลิกรอบนี้เพราะเหตุนอกเหนือการควบคุม เช่น สภาพอากาศ", "The shop cancelled this departure due to circumstances beyond its control, such as weather"],
    "kind.MIN_NOT_MET": ["ร้านยกเลิกรอบนี้เพราะผู้เดินทางไม่ครบจำนวนขั้นต่ำ", "The shop cancelled this departure because the minimum number of travellers was not reached"],
    "kind.SHOP_FAULT": ["ร้านยกเลิกรอบนี้ด้วยเหตุจากทางร้าน", "The shop cancelled this departure for reasons on its side"],
    money: ["เงิน {amount} ที่คุณจ่ายไว้ยังอยู่ครบ", "The {amount} you paid is held in full"],
    noMoney: ["การจองนี้ยังไม่มีการชำระเงิน", "No payment has been made for this booking"],
    nextMove: ["แจ้งร้าน {contact} พร้อมรหัสการจอง {code} ว่าขอย้ายไปวันอื่น (ถ้ามีรอบที่ร้านย้ายให้ได้) หรือขอรับเงินคืนเต็มจำนวน", "Tell the shop ({contact}) with booking code {code} whether you would like to move to another date (if the shop has a departure it can move you to) or receive a full refund"],
    nextMoveNoMoney: ["แจ้งร้าน {contact} พร้อมรหัสการจอง {code} ถ้าต้องการย้ายไปวันอื่น (ถ้ามีรอบที่ร้านย้ายให้ได้)", "Tell the shop ({contact}) with booking code {code} if you would like to move to another date (if the shop has a departure it can move you to)"],
    nextRefund: ["ร้านจะคืนเงินเต็มจำนวน", "The shop will refund you in full"],
    deadline: ["ถ้าร้านยังไม่ได้บันทึกทางเลือกของคุณภายในวันที่ {date} ร้านจะคืนเงินเต็มจำนวน — แจ้งร้านก่อนวันนั้น", "If the shop has not recorded your choice by {date}, the shop will refund you in full — tell the shop before then"],
    deadlineNoMoney: ["ถ้าร้านยังไม่ได้บันทึกทางเลือกของคุณภายในวันที่ {date} ร้านจะปิดการจองนี้ — แจ้งร้านก่อนวันนั้น", "If the shop has not recorded your choice by {date}, the shop will close this booking — tell the shop before then"],
    overdue: ["เลยวันที่กำหนดแล้ว ถ้าร้านยังไม่ได้บันทึกทางเลือกของคุณ ร้านจะคืนเงินเต็มจำนวน", "The date has passed. If the shop has not recorded your choice, the shop will refund you in full"],
    overdueNoMoney: ["เลยวันที่กำหนดแล้ว ถ้าร้านยังไม่ได้บันทึกทางเลือกของคุณ ร้านจะปิดการจองนี้", "The date has passed. If the shop has not recorded your choice, the shop will close this booking"],
    review: ["ร้านกำลังตรวจรายการคืนเงินเต็มจำนวน {amount}", "The shop is reviewing your full refund of {amount}"],
    approved: ["ร้านอนุมัติคืนเงินเต็มจำนวน {amount} แล้ว ร้านเป็นผู้โอนคืน", "The shop has approved a full refund of {amount} and will transfer it to you"],
    done: ["ร้านบันทึกว่าโอนคืนแล้ว {amount}", "The shop has recorded the refund of {amount} as transferred"],
    closed: ["การจองนี้ปิดแล้ว ไม่มีเงินที่ต้องคืน", "This booking is closed. There is no money to refund"],
    agent: ["การจองนี้ทำผ่านตัวแทน ติดต่อตัวแทนที่คุณจองผ่านเรื่องการย้ายวันหรือเงินคืน", "This booking was made through an agent. Contact your agent about a new date or a refund"],
    ask: ["มีคำถาม ติดต่อร้าน {contact} พร้อมรหัสการจอง {code}", "Questions: contact the shop ({contact}) with booking code {code}"],
    askNoContact: ["มีคำถาม ติดต่อร้านพร้อมรหัสการจอง {code}", "Questions: contact the shop with booking code {code}"],
    // มติรอบ 12 V4 (nextMoveNoMoneyNoContact = "ทำนองเดียวกัน" ⇒ ตรึงตามรูปของคีย์คู่)
    nextMoveNoContact: ["แจ้งร้านพร้อมรหัสการจอง {code} ว่าขอย้ายไปวันอื่น (ถ้ามีรอบที่ร้านย้ายให้ได้) หรือขอรับเงินคืนเต็มจำนวน", "Tell the shop, with booking code {code}, whether you would like to move to another date (if the shop has a departure it can move you to) or receive a full refund"],
    nextMoveNoMoneyNoContact: ["แจ้งร้านพร้อมรหัสการจอง {code} ถ้าต้องการย้ายไปวันอื่น (ถ้ามีรอบที่ร้านย้ายให้ได้)", "Tell the shop, with booking code {code}, if you would like to move to another date (if the shop has a departure it can move you to)"],
  };
  const FORBID_WORDS: [RegExp, string][] = [[/อัตโนมัติ/, "อัตโนมัติ"], [/automatic/i, "automatic"], [/ทันที/, "ทันที"], [/immediately/i, "immediately"], [/วันทำการ/, "วันทำการ"], [/business\s+days?/i, "business day"],
    [/ภายใน\s*(\{[^}]+\}|\d+)\s*(วัน|ชั่วโมง|ชม)/, "ภายใน N วัน"], [/within\s*(\{[^}]+\}|\d+)\s*(days?|hours?)/i, "within N days"], [/รับประกัน/, "รับประกัน"], [/guarantee/i, "guarantee"], [/เครดิต/, "เครดิต"], [/\bcredit/i, "credit"],
    [/ร้านจะติดต่อ/, "ร้านจะติดต่อ"], [/will contact/i, "will contact"], [/ได้รับแจ้งแล้ว/, "ได้รับแจ้งแล้ว"], [/has been notified/i, "has been notified"]];
  const forbidWordsIn = (s0: string): string[] => FORBID_WORDS.filter(([re]) => re.test(s0)).map(([, w]) => w);
  await st("PG2-5", "[ข้อความ+บริสุทธิ์] §5.5: book.json th/en มีครบ 22 คีย์ (มติรอบ 12 V4 +2) res.depCancel.* (คีย์สองภาษาเท่ากัน · ตัวแปรตรงกัน) · ถ้อยคำตรงตารางใบทุกตัวอักษร · ทุกคีย์ใหม่ของ res.depCancel ไม่มีคำต้องห้าม (อัตโนมัติ · ทันที · วันทำการ · ภายใน N วัน · รับประกัน · เครดิต · ร้านจะติดต่อ · ได้รับแจ้งแล้ว + อังกฤษ) · อังกฤษไม่มีอักษรไทย · bookDepCancelOf บริสุทธิ์: ตารางสถานะ §5.2 ครบทุกแถว · ขอบเส้นตาย (now = decideBy ⇒ PENDING · +1 ms ⇒ OVERDUE) · เขตเวลาโตเกียว decideByDate ตามเวลาร้าน · canMove ⇔ MOVE_DATE · ค่าผิดรูป (kind/choice/สถานะคำขอ/ยอด/decideBy/REFUND ไม่มีคำขอ) ⇒ null · เรียกซ้ำได้ผลเดิม · ตัวควบคุม: ตัวจับคำต้องห้ามจับ \"ระบบจะคืนเงินให้อัตโนมัติภายใน 3 วันทำการ\"", async () => {
    const bad: string[] = [];
    if (forbidWordsIn("ระบบจะคืนเงินให้อัตโนมัติภายใน 3 วันทำการ").length < 3 || forbidWordsIn("We will contact you and refund within {n} days").length < 2) bad.push("ตัวควบคุม: ตัวจับคำต้องห้ามไม่ทำงาน");
    const thK = Object.keys(BOOK.th).filter((k) => k.startsWith("res.depCancel.")), enK = Object.keys(BOOK.en).filter((k) => k.startsWith("res.depCancel."));
    need2(thK.length > 0, "book.json ยังไม่มีคีย์ res.depCancel.*");
    const miss = DC_KEYS.filter((k) => !(DCK(k) in BOOK.th) || !(DCK(k) in BOOK.en)); if (miss.length) bad.push(`ขาดคีย์ ${miss.join(" ")}`);
    if (!isDeepStrictEqual([...thK].sort(), [...enK].sort())) bad.push(`คีย์ th/en ไม่เท่ากัน ${fmt(thK.filter((k) => !enK.includes(k)).concat(enK.filter((k) => !thK.includes(k))))}`);
    const vars = (s0: string) => [...s0.matchAll(/\{(\w+)/g)].map((m) => m[1]).sort();
    for (const k of thK) { const a = BOOK.th[k] ?? "", b = BOOK.en[k] ?? ""; for (const w of forbidWordsIn(a).concat(forbidWordsIn(b))) bad.push(`${k}: คำต้องห้าม ${w}`); if (THAI.test(b)) bad.push(`${k}: อังกฤษมีอักษรไทย`); if (!isDeepStrictEqual(vars(a), vars(b))) bad.push(`${k}: ตัวแปร th ${fmt(vars(a))} ≠ en ${fmt(vars(b))}`); }
    const norm = (s0: string) => s0.replace(/\s+/g, " ").trim();
    for (const [k, [a, b]] of Object.entries(DC_TEXT)) { if (DCK(k) in BOOK.th && norm(BOOK.th[DCK(k)] ?? "") !== norm(a)) bad.push(`ถ้อยคำ th ${k}: "${BOOK.th[DCK(k)]}"`); if (DCK(k) in BOOK.en && norm(BOOK.en[DCK(k)] ?? "") !== norm(b)) bad.push(`ถ้อยคำ en ${k}: "${BOOK.en[DCK(k)]}"`); }
    for (const [, [a, b]] of Object.entries(DC_TEXT)) if (forbidWordsIn(a).length || forbidWordsIn(b).length || THAI.test(b)) bad.push(`ตัวควบคุม: ถ้อยคำของใบเองติดตัวจับ "${a.slice(0, 30)}"`);
    // ── bookDepCancelOf (บริสุทธิ์) ──
    const f = BKC.mod?.bookDepCancelOf as AnyFn | undefined; need2(typeof f === "function", "trips-book-core ยังไม่มี bookDepCancelOf");
    const base0: Rec = { kind: "EXTERNAL", decideBy: new Date(DECIDE_BY), options: ["MOVE_DATE", "REFUND_100"], choice: "PENDING", request: null, agent: false };
    const m0 = { paidSatang: ONE, refundedSatang: 0, now: new Date(DECIDE_BY), tz: "Asia/Bangkok" };
    // ชนิดของ decideBy/now (Date หรือ ISO) — ใบไม่ระบุ ⇒ ลองทั้งสองแบบ ใช้แบบที่แถวปกติได้ค่า (รายงาน)
    // ORACLE-EDIT รอบ 1 (มติรอบ 10 L8ค): decideBy/now เป็น Date (ไม่ลองแบบ ISO แล้ว) · ISO string = ค่าผิดรูป ⇒ null
    const call0 = (row: Rec, m: Rec): Rec | null => { try { return asRec((f as AnyFn)(row, m)); } catch (e) { return { THROW: errMsg(e) }; } };
    const T = (row: Partial<Rec>, m: Partial<typeof m0>, exp: DcExp, what: string) => { const r = call0({ ...base0, ...row }, { ...m0, ...m }); const got = r === null ? null : pickDc(r); const want = exp === null ? null : pickDc(exp); if (!isDeepStrictEqual(got, want)) bad.push(`${what}: ${fmt(got)} ≠ ${fmt(want)}`); };
    const RQ = (status: string, amountSatang = ONE) => ({ status, amountSatang });
    T({}, {}, X("PENDING", ONE, { decide: "2027-04-17" }), "PENDING ที่ now = decideBy");
    T({}, { now: addMs(DECIDE_BY, 1) }, X("OVERDUE", ONE), "OVERDUE ที่ +1 ms");
    T({}, { now: addMs(DECIDE_BY, -DAY), paidSatang: 0 }, X("PENDING", 0, { decide: "2027-04-17" }), "PENDING ไม่มีเงิน");
    T({ decideBy: new Date(DECIDE_BY_TOKYO) }, { now: new Date(DECIDE_BY_TOKYO), tz: "Asia/Tokyo" }, X("PENDING", ONE, { decide: "2027-04-17" }), "โตเกียว");
    T({ options: ["REFUND_100"] }, {}, X("PENDING", ONE, { decide: "2027-04-17", canMove: false }), "ไม่มี MOVE_DATE");
    T({ choice: "REFUND", request: RQ("QUOTED", 173_000) }, { paidSatang: 173_000 }, X("REFUND_REVIEW", 173_000, { refund: 173_000 }), "QUOTED");
    for (const s0 of ["APPROVED", "EXECUTING", "FAILED"]) T({ choice: "REFUND", request: RQ(s0) }, {}, X("REFUND_APPROVED", ONE, { refund: ONE }), s0);
    T({ choice: "REFUND", request: RQ("DONE") }, { refundedSatang: ONE }, X("REFUND_DONE", 0, { refund: ONE }), "DONE");
    T({ choice: "NO_MONEY" }, { paidSatang: 0 }, X("CLOSED", 0), "NO_MONEY");
    T({ choice: "AGENCY_MONEY_HELD" }, {}, X("AGENT", ONE), "AGENCY_MONEY_HELD");
    T({ agent: true }, {}, X("AGENT", ONE), "เอเจนซี่ PENDING");
    T({ agent: true }, { now: addMs(DECIDE_BY, DAY) }, X("AGENT", ONE), "เอเจนซี่ เลยกำหนด");
    T({ agent: true, choice: "REFUND", request: RQ("APPROVED") }, {}, X("REFUND_APPROVED", ONE, { refund: ONE }), "เอเจนซี่ REFUND");
    T({ agent: true, choice: "NO_MONEY" }, { paidSatang: 0 }, X("CLOSED", 0), "เอเจนซี่ NO_MONEY");
    for (const k of ["MIN_NOT_MET", "SHOP_FAULT"]) T({ kind: k }, {}, X("PENDING", ONE, { decide: "2027-04-17", kind: k }), k);
    for (const [row, what] of [[{ kind: "XYZ" }, "kind ผิด"], [{ choice: "XYZ" }, "choice ผิด"], [{ choice: "REFUND", request: null }, "REFUND ไม่มีคำขอ"], [{ choice: "REFUND", request: RQ("XYZ") }, "สถานะคำขอผิด"],
      [{ choice: "REFUND", request: { status: "APPROVED", amountSatang: "abc" } }, "ยอดคำขอไม่ใช่ตัวเลข"], [{ choice: "REFUND", request: { status: "APPROVED", amountSatang: 1.5 } }, "ยอดคำขอไม่เต็มสตางค์"], [{ decideBy: "garbage" }, "decideBy ผิดรูป"], [{ decideBy: null }, "decideBy null"]] as [Rec, string][])
      T(row, {}, null, `ผิดรูป ${what}`);
    T({}, { paidSatang: Number.NaN }, null, "ผิดรูป paid NaN");
    // ORACLE-EDIT รอบ 1 (มติรอบ 10 L8): (ข) paid − refunded < 0 ⇒ heldSatang 0 · (ค) เวลาเป็น Date — ISO string ⇒ null
    T({}, { paidSatang: 1_000, refundedSatang: 2_000 }, X("PENDING", 0, { decide: "2027-04-17" }), "L8ข เงินติดลบ ⇒ 0");
    T({ choice: "REFUND", request: RQ("APPROVED", ONE) }, { paidSatang: 0, refundedSatang: 5 }, X("REFUND_APPROVED", 0, { refund: ONE }), "L8ข เงินติดลบ REFUND ⇒ 0");
    T({ decideBy: DECIDE_BY }, {}, null, "L8ค decideBy ISO string"); T({}, { now: DECIDE_BY as unknown as Date }, null, "L8ค now ISO string");
    const a1 = call0(base0, m0), a2 = call0(base0, m0); if (!isDeepStrictEqual(a1, a2)) bad.push("เรียกซ้ำได้ผลต่าง");
    need2(bad.length === 0, bad.slice(0, 8).join(" · "));
  });
  const B2_BASE = t16b2BaseOf(ROOT);
  const added2 = (f: string): string[] => (B2_BASE ? git(["diff", "-U0", B2_BASE, "--", f]).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).map((l) => l.slice(1)) : []);
  await st("PG2-6", "[หน้า+โค้ด] ใช้ได้เมื่อปิด JS + 390: ก้อน book-res-depcancel ของหน้าจริงทุก state (PG2-3) อยู่ใน HTML ของเซิร์ฟเวอร์ครบทุกส่วน (ไม่มี <script>/form/button/input ในก้อน) · บรรทัดที่ b2 เพิ่มใน BookReservation.tsx ไม่มี \"use client\"/onClick/useState/useEffect/<form/<button · trips-book-core.ts ที่เพิ่มไม่มี I/O (prisma/db/fetch/new Date() ไร้อาร์กิวเมนต์/Date.now) · 390 (ตรวจแบบคงที่ · ไม่มีเบราว์เซอร์): ก้อนไม่มีความกว้างตายตัว > 358px (w-/min-w-[Npx] · width:) · ไม่มี whitespace-nowrap/truncate บนข้อความยาว · ไม่มี <table> · ตัวควบคุม: ตัวตรวจ 390 จับ class min-w-[420px] และ whitespace-nowrap", async () => {
    needFx("PG"); const bad: string[] = []; const ex = await PG_EXP();
    const css390 = (blk: string): string[] => { const o: string[] = []; for (const m of blk.matchAll(/(?:\bw|min-w)-\[(\d+)px\]|width:\s*(\d+)px/g)) if (Number(m[1] ?? m[2]) > 358) o.push(m[0]); if (/whitespace-nowrap|\btruncate\b/.test(blk)) o.push("nowrap/truncate"); if (/<table\b/i.test(blk)) o.push("<table>"); return o; };
    if (css390(`<div class="min-w-[420px] whitespace-nowrap">x</div>`).length < 2) bad.push("ตัวควบคุม 390 ไม่จับ");
    let n = 0;
    for (const [k, e] of Object.entries(ex)) { if (!e) continue; const h = await pageOf(k); const blk = byTestid(h, "book-res-depcancel"); if (!blk) { need2(false, `หน้า ${k}: ยังไม่มีก้อน`); continue; } n++;
      if (/<script\b/i.test(blk)) bad.push(`${k}: มี script`); for (const x of css390(blk)) bad.push(`${k}: 390 ${x}`); }
    const br = stripComments(added2("src/components/book/BookReservation.tsx").join("\n")); if (/["']use client["']|onClick|useState|useEffect|<form\b|<button\b/.test(br)) bad.push("BookReservation.tsx เพิ่มองค์ประกอบโต้ตอบ");
    const core = stripComments(added2("src/lib/platform/trips-book-core.ts").join("\n")); if (/\bprisma\b|tenantDb|@\/lib\/core\/db|\bfetch\(|new Date\(\s*\)|Date\.now\(/.test(core)) bad.push("trips-book-core.ts เพิ่ม I/O/นาฬิกา");
    console.log(`    ℹ️ PG2-6 ตรวจก้อนของหน้าจริง ${n} หน้า · 390 ตรวจแบบคงที่เท่านั้น (ภาพจริง 390 = นักล่า/ภาพผู้คุม)`);
    need2(bad.length === 0 && n > 0, bad.slice(0, 6).join(" · ") || "ไม่มีหน้าที่มีก้อน");
  });
  groupLine("PG2");

  // ═══════════════ S2 — ขอบเขต/โค้ดของ b2 (§8.1 T1.6b2 + มติรอบ 9) ═══════════════
  console.log("\n── S2: ขอบเขต · งบ · โค้ดของ b2 ──");
  const PB = MOD + "public-booking.ts", TBK = "src/lib/platform/trips-book.ts", TBC = "src/lib/platform/trips-book-core.ts", BRES = "src/components/book/BookReservation.tsx", PAGE = "src/app/book/[shop]/my/[token]/page.tsx";
  await st("S2-1", "ℹ️ scope: [โค้ด] ขอบเขต b2 (ด่านกันถอย — เขียวได้ก่อนสร้าง): ระยะเลน = b2 (merge ของ b1 อยู่ใน session/trips + HEAD) · ทุกไฟล์ที่ต่างจาก merge-base(HEAD, session/trips) (commit + working tree + untracked) อยู่ในตาราง §8.1 T1.6b2 และทุกกลุ่มอยู่ในงบ (มติรอบ 9) · ห้ามแตะ prisma/core/refund.ts/money.ts/cancel-departure.ts/booking.ts/capacity*/pdpa/notify*/outbox-consumers/money-actions/trips-self*/api · ข้อสอบ/ledger/scratchpad ไม่นับ", () => scopeInfo("S2-1", () => {
    // ORACLE-EDIT T1.6b2 รอบ 2 (มติรอบ 12 · TRIPS-PROCESS-LEAN): งบบรรทัด = ข้อมูลเท่านั้น (พิมพ์ ไม่แดง) · ไฟล์ห้ามแตะ/นอกตารางยังแดง · money.ts รับเฉพาะบรรทัด V1 (v1MoneyCheck)
    eq(t16bPhase(ROOT), "b2", "ระยะเลน"); const p = t16b2ScopeProblems(ROOT); const v1 = v1MoneyCheck();
    const info = p.filter((x) => x.startsWith("เกินงบ")); const hard = p.filter((x) => !x.startsWith("เกินงบ") && !(v1.ok && x.startsWith(`ห้ามแตะ (b2): ${MOD}money.ts `)));
    console.log(`    ℹ️ งบบรรทัด (ข้อมูล): ${info.length ? info.join(" · ") : "ทุกกลุ่มอยู่ในงบเดิม"} · money.ts: ${v1.why}`);
    ok(v1.ok, `money.ts: ${v1.why}`); ok(hard.length === 0, hard.slice(0, 8).join(" · "));
  }));
  await st("S2-2", "ℹ️ scope: [โค้ด] ตัวช่วยเลน (ตัวควบคุม): T16B2_GROUPS ตรงใบ §8.1 T1.6b2 + มติรอบ 9 · t16b2ControlOk (ห้ามแตะ/นอกตาราง/เกินงบ 1 บรรทัดถูกจับ · กลุ่มคู่ใช้งบรวม) · t16bControlOk ผ่านในระยะ b2 · fromT16bLane: public-booking.ts (ในงบ) รับ · cancel-departure.ts / money.ts / jobs.ts ไม่รับ · ข้อสอบชุดเก่ารับไฟล์ b2 เฉพาะในงบ (ผ่าน fromT16bLane เดียวกัน)", () => scopeInfo("S2-2", () => {
    eq(T16B2_GROUPS.map(([fs, d, a]) => `${fs.map((f) => f.split("/").pop()).join("+")}:${d}/${a}`), ["public-booking.ts:0/40", "index.ts:0/2", "trips-book-core.ts:0/63", "trips-book.ts:4/30", "page.tsx:2/4", "BookReservation.tsx:6/75", "book.json:0/24", "book.json:0/24",
      "DepartureDialogs.tsx+departure-screens.ts:3/10", "DepartureCancel.tsx+DeparturePanel.tsx:2/23", "BookingDialogs.tsx:2/16", "BookingDrawer.tsx:1/4", "BookingsTable.tsx+booking-screens.ts:2/25", "trips.json:0/14", "trips.json:0/14", "trips-ui-inventory.json:Infinity/Infinity"], "ตาราง b2");
    ok(t16b2ControlOk(), "t16b2ControlOk ไม่ผ่าน"); ok(t16bControlOk(ROOT), "t16bControlOk ไม่ผ่าน (ระยะ b2)");
    ok(t16b2BudgetOk("src/components/trips/BookingsTable.tsx", 20, 0) && !t16b2BudgetOk("src/components/trips/BookingsTable.tsx", 26, 0), "กลุ่ม BookingsTable+booking-screens");
    ok(fromT16bLane(ROOT, PB) && !fromT16bLane(ROOT, SVC) && !fromT16bLane(ROOT, MOD + "money.ts") && !fromT16bLane(ROOT, JOBS), `fromT16bLane: ${fmt([fromT16bLane(ROOT, PB), fromT16bLane(ROOT, SVC), fromT16bLane(ROOT, JOBS)])}`);
  }));
  await st("S2-3", "[โค้ด] ของที่ b2 ต้องมี (§5.2 §5.3 §8.2): trips-book-core ส่งออก bookDepCancelOf (+ ชนิด BookDepCancelVM/BookDepCancelState) · public-booking.ts มี findBookDepCancel ในรั้ว // TRIPS T1.6b ▸ … ◂ เรียกฐานครั้งเดียว · openBookReservation อ่าน findBookDepCancel ก่อน tripPaymentIntent( และ QRCode.toString( · page.tsx อ้าง depCancel · BookReservation มี book-res-depcancel ทุกส่วน · ของ b2 อยู่ในไฟล์ตอนนี้: book.json th/en ก้อน res.depCancel · DepartureDialogs blockedKey · BookingDialogs trips-pay-depcancel (สภาพปัจจุบัน · แทน “ไฟล์มีบรรทัดเพิ่ม”) · ℹ️ scope: BookResState/reservationStateOf ไม่ต่างจากฐาน b2", async () => {
    const miss: string[] = [];
    const core = stripComments(read(TBC)); if (!/export\s+(function|const)\s+bookDepCancelOf\b/.test(core)) miss.push("bookDepCancelOf"); if (!/BookDepCancelVM/.test(core) || !/BookDepCancelState/.test(core)) miss.push("ชนิด BookDepCancelVM/State");
    const pbRaw = read(PB); const fi = pbRaw.indexOf("TRIPS T1.6b ▸"); const fe = fi < 0 ? -1 : pbRaw.indexOf("◂", fi); const fd = pbRaw.search(/function\s+findBookDepCancel\b|findBookDepCancel\s*=/);
    if (fd < 0) miss.push("findBookDepCancel"); else if (!(fi >= 0 && fi < fd)) miss.push("findBookDepCancel ไม่อยู่ในรั้ว TRIPS T1.6b ▸");
    if (fd >= 0) { const body = fnBody(stripComments(pbRaw), "findBookDepCancel"); const nq = (body.match(/\$queryRaw|\.findFirst\(|\.findMany\(|\.findUnique\(/g) ?? []).length; if (nq !== 1) miss.push(`findBookDepCancel เรียกฐาน ${nq} ครั้ง (ต้อง 1)`); }
    const tb = stripComments(read(TBK)); const ob = tb.slice(tb.indexOf("export async function openBookReservation")); const iF = ob.indexOf("findBookDepCancel("), iP = ob.indexOf("tripPaymentIntent("), iQ = ob.indexOf("QRCode.toString(");
    if (iF < 0) miss.push("openBookReservation ไม่เรียก findBookDepCancel"); else if (!(iF < iP && iF < iQ)) miss.push(`ลำดับ §5.3 (อ่าน ${iF} · จ่าย ${iP} · QR ${iQ})`);
    await scopeInfo("S2-3", () => { const sc: string[] = []; if (B2_BASE) { for (const n of ["reservationStateOf", "BookResState"]) { const a = fnBody(stripComments(git(["show", `${B2_BASE}:${TBC}`])), n) || (stripComments(git(["show", `${B2_BASE}:${TBC}`])).match(new RegExp(`export type ${n}[^;]*;`))?.[0] ?? ""); const b0 = fnBody(core, n) || (core.match(new RegExp(`export type ${n}[^;]*;`))?.[0] ?? ""); if (a !== b0) sc.push(`${n} ถูกแก้ (ห้าม · MINOR 11)`); } } ok(sc.length === 0, sc.join(" · ")); }); // TRIPS-PROCESS-LEAN §2 (แยกข้อ): "ไม่ต่างจากฐาน b2" = diff ⇒ ข้อมูล
    if (!/depCancel/.test(stripComments(read(PAGE)))) miss.push("page.tsx ไม่อ้าง depCancel");
    const br = read(BRES); for (const p of ["", ...ALL_PARTS.map((x) => `-${x}`)]) if (!br.includes(`book-res-depcancel${p}`)) miss.push(`BookReservation ไม่มี book-res-depcancel${p}`);
    // TRIPS-PROCESS-LEAN §2 (เขียนใหม่เป็นสภาพปัจจุบัน): เดิม "ไฟล์ที่ต้องแตะมีบรรทัดเพิ่มเทียบ merge-base" (แดงบนฐานหลังรวม) ⇒ ของที่ b2 เพิ่มต้องอยู่ในไฟล์ตอนนี้
    //   public-booking/trips-book-core/trips-book/page/BookReservation ตรวจข้างบนแล้ว · book.json th/en มีก้อน depCancel · DepartureDialogs มี blockedKey + depCancel.useNewButton/needApprover · BookingDialogs มี trips-pay-depcancel + depCancel.payRefUsed
    for (const L of ["th", "en"]) { const dc = asRec(asRec(asRec((() => { try { return JSON.parse(read(`src/messages/${L}/book.json`)); } catch { return null; } })())?.res)?.depCancel); for (const k of ["title", "money", "noMoney", "nextMove", "nextRefund", "deadline"]) if (typeof dc?.[k] !== "string" || !String(dc[k]).trim()) miss.push(`book.json ${L} ไม่มี res.depCancel.${k}`); }
    const ddlg = stripComments(read("src/components/trips/DepartureDialogs.tsx")); if (!/const\s+blockedKey\b/.test(ddlg) || !ddlg.includes('"depCancel.useNewButton"') || !ddlg.includes('"depCancel.needApprover"')) miss.push("DepartureDialogs ไม่มี blockedKey/depCancel.useNewButton/needApprover");
    const bdlg = read("src/components/trips/BookingDialogs.tsx"); if (!bdlg.includes('data-testid="trips-pay-depcancel"') || !stripComments(bdlg).includes('"depCancel.payRefUsed"')) miss.push("BookingDialogs ไม่มี trips-pay-depcancel/depCancel.payRefUsed");
    need2(miss.length === 0, miss.slice(0, 10).join(" · "));
  });
  await st("S2-4", "[โค้ด] ทางเงิน/นาฬิกา/ข้อความของ b2 (ด่านกันถอย): บรรทัดที่ b2 เพิ่มในทุกไฟล์ของตาราง b2 ไม่มี INSERT TripMoneyEvent/TripRefundRequest · ไม่เขียนคอลัมน์เงิน (UPDATE … SET paid/refunded/manualDelta/deductions) · ไม่ import account/pos/notify · ไม่มี AT TIME ZONE · ไม่มี อัตโนมัติ/automatic ในข้อความที่เพิ่ม · ตัวควบคุม: ตัวจับเจอ INSERT/SET ในข้อความสังเคราะห์", () => {
    const bad: string[] = []; const probe = (add: string, f: string) => { const o: string[] = [];
      if (/INSERT\s+INTO\s+"(TripMoneyEvent|TripRefundRequest)"/i.test(add)) o.push(`${f}: INSERT เงิน`);
      if (add.split("\n").some((l) => /\bSET\b/i.test(l) && /"(refundedSatang|paidSatang|manualDeltaSatang|deductions)"\s*=(?!=)/.test(l))) o.push(`${f}: เขียนคอลัมน์เงิน`);
      if (/from\s+["'](@\/lib\/modules\/(account|pos)|\.\/notify|@\/lib\/platform\/notify)/.test(add)) o.push(`${f}: import ต้องห้าม`); if (/AT\s+TIME\s+ZONE/i.test(add)) o.push(`${f}: AT TIME ZONE`); return o; };
    ok(probe(`INSERT INTO "TripMoneyEvent" x\nUPDATE "TripBooking" SET "paidSatang" = 1`, "สังเคราะห์").length === 2, "ตัวควบคุม: ตัวจับไม่ทำงาน");
    for (const [fs] of T16B2_GROUPS) for (const f of fs) { if (f.endsWith(".json")) { const add = added2(f).join("\n"); if (/อัตโนมัติ|automatic/i.test(add)) bad.push(`${f}: อัตโนมัติ`); continue; } bad.push(...probe(stripComments(added2(f).join("\n")), f)); }
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("S2");

  // ═══════════════ J — จอร้าน J2–J5 (§6.3) + K2 ข้อความผู้แพ้ ═══════════════
  console.log("\n── J: จอร้าน J2–J5 · ข้อความผู้แพ้ (§6.3 · มติรอบ 9 K2) ──");
  const DDI = await tryImport("@/components/trips/DepartureDialogs");
  const PDI = await tryImport("@/components/trips/BookingDialogs");
  const BTI = await tryImport("@/components/trips/BookingsTable");
  const fBaht = (s0: number): string => { const f = TSH.mod?.formatBaht; ok(typeof f === "function", "ไม่มี formatBaht"); return String((f as AnyFn)(s0)); };
  const keyByTh = (txt: string): string | null => Object.keys(fth).find((k) => (fth[k] ?? "").replace(/\s+/g, " ").trim() === txt) ?? null;
  const attrOf = (tag: string, name: string): string | null => { const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag); return m ? decode(m[1] ?? "") : null; };
  const J2_TH = "ต้องให้ผู้มีสิทธิ์อนุมัติคืนเงินเป็นผู้ยกเลิก";
  await st("J-1", "[จอ] J2 กล่องตัดสินต่ำกว่าขั้นต่ำ + กล่องยกเลิกรอบเดิม (DecideDialog · CancelDialog · VM จริงของรอบ JD.D ที่มีคนจองและต่ำกว่าขั้นต่ำ): ผู้ใช้ js (departure.status ไม่มี refund.approve ⇒ actions.cancelWithBookings ไม่จริง) ไม่เห็น \"ใช้ปุ่มยกเลิกรอบ (มีคนจอง)\" (depCancel.useNewButton) เห็น \"ต้องให้ผู้มีสิทธิ์อนุมัติคืนเงินเป็นผู้ยกเลิก\" (th) / ข้อความอังกฤษของคีย์เดียวกัน (ไม่มีอักษรไทย) · ตัวควบคุม: เจ้าของ (มีสิทธิ์) ยังเห็น useNewButton และไม่เห็นข้อความ J2", async () => {
    needFx("JD"); const s = shop("JD"); const bad: string[] = [];
    const vmO = await panelVM(s, "JD.D", NOW_C); const rj = await call("loadDeparturePanelVM", tc("js"), { unitId: s.u, departureId: D("JD.D") }, { now: NOW_C }); ok(rj.ok === true, `VM ของ js: ${fmt(rj)}`); const vmJ = asRec(rj.vm) ?? {};
    ok(vmO.cancelBlocked === true && asRec(vmO.actions)?.cancelWithBookings === true && vmJ.cancelBlocked === true && asRec(vmJ.actions)?.cancelWithBookings !== true, `ฟิกซ์เจอร์ ${fmt([vmO.cancelBlocked, asRec(vmO.actions)?.cancelWithBookings, vmJ.cancelBlocked, asRec(vmJ.actions)?.cancelWithBookings])}`);
    const k2 = keyByTh(J2_TH);
    for (const L of ["th", "en"] as const) {
      const useNew = icu(L, "depCancel.useNewButton"); const j2 = k2 ? (L === "th" ? J2_TH : fen[k2] ?? "") : "";
      for (const [nm, comp] of [["DecideDialog", DDI.mod?.DecideDialog], ["CancelDialog", DDI.mod?.CancelDialog]] as const) {
        const hO = tx2(render(comp, { unitSlug: s.slug, vm: vmO, onClose() {} }, L)), hJ = tx2(render(comp, { unitSlug: s.slug, vm: vmJ, onClose() {} }, L));
        ok(hO.includes(useNew), `ตัวควบคุม ${nm} ${L}: เจ้าของไม่เห็น useNewButton`); if (j2 && hO.includes(j2)) bad.push(`${nm} ${L}: เจ้าของเห็นข้อความ J2`);
        if (hJ.includes(useNew)) bad.push(`${nm} ${L}: js เห็น useNewButton`); if (!j2 || !hJ.includes(j2)) bad.push(`${nm} ${L}: js ไม่เห็นข้อความ J2${k2 ? "" : " (ไม่มีคีย์)"}`);
        if (L === "en" && j2 && THAI.test(j2)) bad.push("ข้อความ J2 อังกฤษมีอักษรไทย");
      }
    }
    need2(bad.length === 0, bad.slice(0, 6).join(" · "));
  });
  await st("J-2", "[บริการ+action+โค้ด] J3 + K2 ผู้แพ้ (ผลจริง): ยกเลิก KP.D ซ้ำด้วยรุ่นเก่า (แท็บที่แพ้) ⇒ ok:false FORBIDDEN_TRANSITION/STATE_CONFLICT · ลิ้นชักที่แพ้: resolve kA (คืนไปแล้ว) ⇒ STATE_CONFLICT CHOICE_ALREADY_MADE · resolve nNone (รอบปกติ) ⇒ NOT_CANCELLED_BY_SHOP · ปุ่มถอนเพื่อย้ายที่แพ้ (withdrawTripRefundAction ของคำขอที่ถอนไปแล้ว kW) ⇒ ok:false STATE_CONFLICT · ไม่มีอะไรเขียน · ข้อความเฉพาะ: trips.json มีคีย์ของเหตุ CHOICE_ALREADY_MADE และ NOT_CANCELLED_BY_SHOP ทั้ง th/en (อังกฤษไม่มีอักษรไทย · ไม่ใช่ common.failed) · DepartureCancel.tsx/DeparturePanel.tsx (สภาพปัจจุบัน) อ้างรหัสผู้แพ้ของแผงรอบ (LOST) + เรียก refresh() (ตรวจแบบคงที่ · พฤติกรรมบนเบราว์เซอร์ = นักล่า)", async () => {
    needFx("KP"); const s = shop("KP"); const bad: string[] = []; const obs: string[] = []; const snap0 = JSON.stringify(await q(`SELECT id, status, version FROM "TripBooking" WHERE "tenantId" = $1 ORDER BY id`, [s.t]));
    const r1 = await call("cancelDepartureWithBookings", tc(s.owner), { unitId: s.u, departureId: D("KP.D"), expectedVersion: 0, kind: "EXTERNAL", reason: "แท็บค้าง ทดสอบผู้แพ้", confirmBookings: nOn("KP.D"), idempotencyKey: `cd${hex(6)}` }, { now: T_K });
    obs.push(`ยกเลิกซ้ำ ${fmt([r1.code, asRec(r1.details)?.reason])}`); if (r1.ok !== false || !["FORBIDDEN_TRANSITION", "STATE_CONFLICT"].includes(String(r1.code))) bad.push(`ยกเลิกซ้ำ ${fmt(r1).slice(0, 120)}`);
    const r2 = await resolve(B("kA"), "REFUND", T_K); obs.push(`resolve kA ${fmt(tags(r2))}`); if (r2.ok !== false || !tags(r2).includes("STATE_CONFLICT") || !tags(r2).includes("CHOICE_ALREADY_MADE")) bad.push(`resolve kA ${fmt(r2).slice(0, 120)}`);
    const r3 = await resolve(B("nNone"), "REFUND", T_K); obs.push(`resolve nNone ${fmt(tags(r3))}`); if (r3.ok !== false || !tags(r3).includes("NOT_CANCELLED_BY_SHOP")) bad.push(`resolve nNone ${fmt(r3).slice(0, 120)}`);
    const r4 = await actWithdraw(s.owner, s, { requestId: REQ.kW, reason: WITHDRAW_REASON, idempotencyKey: `wd${hex(6)}` }); obs.push(`ถอนซ้ำ ${fmt(tags(r4))}`); if (r4.ok !== false || !tags(r4).includes("STATE_CONFLICT")) bad.push(`ถอนซ้ำ ${fmt(r4).slice(0, 120)}`);
    if (JSON.stringify(await q(`SELECT id, status, version FROM "TripBooking" WHERE "tenantId" = $1 ORDER BY id`, [s.t])) !== snap0) bad.push("ผู้แพ้เขียนการจอง");
    console.log(`    ℹ️ ผู้แพ้ที่สังเกตได้: ${obs.join(" · ")}`);
    ok(bad.length === 0, bad.join(" · "));
    const miss: string[] = [];
    for (const R0 of ["CHOICE_ALREADY_MADE", "NOT_CANCELLED_BY_SHOP"]) { const k = Object.keys(fth).find((x) => x.split(".").includes(R0)); if (!k || !fen[k] || THAI.test(fen[k] ?? "") || fth[k] === fth["common.failed"]) miss.push(`ข้อความเฉพาะ ${R0}`); }
    // TRIPS-PROCESS-LEAN §2 (เขียนใหม่เป็นสภาพปัจจุบัน): เดิมอ่าน "บรรทัดที่ b2 เพิ่ม" (merge-base · ว่างบนฐานหลังรวม) ⇒ อ่านไฟล์ตอนนี้: รายการรหัสผู้แพ้ LOST มี FORBIDDEN_TRANSITION + STATE_CONFLICT · ข้อความ depCancel.lost.<เหตุ> · router.refresh() เมื่อแพ้
    const comp = stripComments(["src/components/trips/DepartureCancel.tsx", "src/components/trips/DeparturePanel.tsx"].map(read).join("\n"));
    if (!/\.refresh\(\)/.test(comp)) miss.push("แผงรอบไม่ refresh() เมื่อแพ้"); if (!/\bLOST\s*=\s*\[[^\]]*"FORBIDDEN_TRANSITION"[^\]]*"STATE_CONFLICT"/.test(comp) || !comp.includes("depCancel.lost.")) miss.push("แผงรอบไม่อ้างรหัสผู้แพ้ (LOST · depCancel.lost.)");
    need2(miss.length === 0, miss.join(" · "));
  });
  const payDialogHtml = async (k: string, L: "th" | "en"): Promise<string> => render(PDI.mod?.PayDialog, { unitSlug: shop("KP").slug, vm: await drawerVM(shop("KP").owner, B(k), T_K), initialTender: "CASH", onClose() {} }, L);
  const amountOf = (html: string): string | null => { const tag = byTestid(html, "trips-pay-amount"); return tag ? attrOf(tag, "value") : null; };
  const J4_TH = "บันทึกเฉพาะเงินที่ลูกค้าโอนมาแล้ว";
  await st("J-3", "[จอ] J4 กล่องรับเงิน (PayDialog จริง · VM ลิ้นชักจริง · ก่อน K รับเงิน): kNone บนรอบที่ร้านยกเลิก ⇒ ช่องยอด trips-pay-amount ว่าง (ไม่เติมยอดค้าง) + บรรทัด depCancel.payOnlyReceived \"บันทึกเฉพาะเงินที่ลูกค้าโอนมาแล้ว\" (th) / อังกฤษของคีย์เดียวกัน (ไม่มีอักษรไทย) · ตัวควบคุม: nNone รอบปกติ ⇒ ยอดเริ่ม = ยอดค้าง (formatBaht) และไม่มีบรรทัดนี้", async () => {
    needFx("KP"); const bad: string[] = []; const outN = num((await drawerVM(shop("KP").owner, B("nNone"), T_K)).outstandingSatang);
    for (const L of ["th", "en"] as const) {
      const hN = await payDialogHtml("nNone", L); ok(amountOf(hN) === fBaht(outN), `ตัวควบคุม ${L}: ยอดเริ่มรอบปกติ ${amountOf(hN)} ≠ ${fBaht(outN)}`);
      const hC = await payDialogHtml("kNone", L); const line = L === "th" ? J4_TH : fen["depCancel.payOnlyReceived"] ?? "";
      if (amountOf(hC) !== "") bad.push(`${L}: ยอดเริ่ม "${amountOf(hC)}" (ต้องว่าง)`);
      if (!line || !tx2(hC).includes(line)) bad.push(`${L}: ไม่มีบรรทัด payOnlyReceived`); if (line && tx2(hN).includes(line)) bad.push(`${L}: รอบปกติมีบรรทัด payOnlyReceived`);
      if (L === "en" && THAI.test(line)) bad.push("payOnlyReceived อังกฤษมีอักษรไทย");
    }
    if ((fth["depCancel.payOnlyReceived"] ?? "") !== J4_TH) bad.push(`depCancel.payOnlyReceived th = "${fth["depCancel.payOnlyReceived"] ?? ""}"`);
    need2(bad.length === 0, bad.join(" · "));
  });
  const J5_CASH = "ใบรับเป็นเงินสด — คืนเป็นเงินสด";
  await st("J-4", "[จอ] J5 (VM + คอมโพเนนต์จริง): (ก) แถวรายการการจอง (BookingsTable · ตาราง + การ์ดมือถือ) ของ kNone บนรอบที่ร้านยกเลิก ไม่มี \"ค้าง\"/\"ครบกำหนด\" (en \"· due\"/\"Due\") · ตัวควบคุม: nNone รอบปกติยังมี \"ครบกำหนด\" · (ข) ลิ้นชัก kCash (ใบรับเงินสด · ร้านคืน APPROVED) ส่วน trips-bk-depcancel บอก \"ใบรับเป็นเงินสด — คืนเป็นเงินสด\" (th) / อังกฤษของคีย์เดียวกัน · kA (ใบรับโอน) ไม่มี · (ค) การ์ดไม่ซ้อน (ค่าชั่วคราว · ถามผู้คุม): ลิ้นชัก kA คำขอคืนเปิดของการยกเลิกรอบแสดงใน trips-bk-depcancel ที่เดียว — trips-bk-refund-open ไม่แสดงยอดคำขอเดียวกันซ้ำ", async () => {
    needFx("KP"); const s = shop("KP"); const bad: string[] = [];
    const listHtml = async (dk: string, L: "th" | "en") => { const r = await call("loadBookingListVM", tc(s.owner), { unitId: s.u, dep: D(dk) }, { now: T_K }); ok(r.ok === true, `loadBookingListVM ${dk}: ${fmt(r)}`); const qy = { q: null, product: null, when: (needTrips().BOOKING_LIST_WHENS as string[] | undefined)?.[0] ?? "upcoming", date: null, channel: "", chip: "all", dep: D(dk), b: null, view: "list", day: null }; return render(BTI.mod?.default, { vm: r.vm, base: `/app/u/${s.slug}/trips/bookings`, q: qy, channels: needTrips().DEPARTURE_SELL_CHANNELS ?? [] }, L); };
    for (const L of ["th", "en"] as const) {
      const due = L === "th" ? /ครบกำหนด/ : /\bDue\b/; const owe = L === "th" ? /ค้าง/ : /· due\b/;
      const hn = await listHtml("KP.N", L); const nrow = tx2(byTestid(hn, `trips-bk-row-${B("nNone").id}`)); ok(due.test(nrow), `ตัวควบคุม ${L}: แถวรอบปกติไม่มีครบกำหนด "${nrow.slice(0, 120)}"`);
      const hc = await listHtml("KP.D", L);
      for (const id of [`trips-bk-row-${B("kNone").id}`, `trips-bk-card-${B("kNone").id}`]) { const t0 = tx2(byTestid(hc, id)); if (!t0) bad.push(`${L} ไม่มี ${id}`); else if (due.test(t0) || owe.test(t0)) bad.push(`${L} ${id.split("-").slice(0, 3).join("-")}: "${t0.slice(0, 140)}"`); }
    }
    const kc = keyByTh(J5_CASH);
    for (const L of ["th", "en"] as const) {
      const line = kc ? (L === "th" ? J5_CASH : fen[kc] ?? "") : "";
      const hc = tx2(byTestid(await drawerAt(s.owner, B("kCash"), T_K, L), "trips-bk-depcancel")); const ha = tx2(byTestid(await drawerAt(s.owner, B("kA"), T_K, L), "trips-bk-depcancel"));
      if (!line || !hc.includes(line)) bad.push(`${L}: kCash ไม่บอกคืนเป็นเงินสด${kc ? "" : " (ไม่มีคีย์)"}`); if (line && ha.includes(line)) bad.push(`${L}: kA (โอน) บอกเงินสด`); if (L === "en" && THAI.test(line)) bad.push("ข้อความเงินสดอังกฤษมีอักษรไทย");
    }
    const ra = await reqRow(REQ.kA ?? ""); const hA = await drawerAt(s.owner, B("kA"), T_K); const amt = fBaht(num(ra.amountSatang));
    ok(tx2(byTestid(hA, "trips-bk-depcancel")).includes(amt), `ตัวควบคุม: trips-bk-depcancel ของ kA ไม่มียอด ${amt}`);
    if (tx2(byTestid(hA, "trips-bk-refund-open")).includes(amt)) bad.push(`kA: คำขอ ${amt} ซ้อนใน trips-bk-refund-open`);
    need2(bad.length === 0, bad.slice(0, 6).join(" · "));
  });
  groupLine("J");

  // ═══════════════ K — K1 รับเงินจากจอเมื่อมีคำขอคืนของการยกเลิกรอบเปิดอยู่ (มติรอบ 9 · K4) ═══════════════
  console.log("\n── K: ปุ่มรับเงิน ⇔ บริการรับ (มติรอบ 9 K1 · K4) ──");
  const AMT_K = 10_000;
  type KCell = { key: string; user: string; desc: string; reach: "real" | "row" | "nonflag"; dep: "D" | "N"; button: boolean | null; res: Rec; cash: Rec | null; noRef: Rec | null; before: Rec; after: Rec };
  const KC: KCell[] = []; const KDLG: Record<string, Record<string, string>> = {}; let kReady = false;
  const KOBS: Record<string, { oldStatus: string; newStatus: string }> = {};
  /** [การจอง, ผู้ใช้, คำอธิบาย, ที่มา (real = เส้นจริง · row = แถวตรงสถานะคำขอ · nonflag = คำขอไม่มีป้ายบนรอบที่ร้านยกเลิก = ระบบวันนี้สร้างไม่ได้), รอบ] */
  const KDEF: [string, string, string, KCell["reach"], KCell["dep"]][] = [
    ["kNone", "oKP", "ยกเลิก · ไม่มีคำขอ (รอทางเลือก)", "real", "D"], ["kQ", "oKP", "ยกเลิก · คำขอป้าย QUOTED", "real", "D"], ["kA", "kv", "ยกเลิก · ป้าย APPROVED · ผู้ใช้ไม่มี payment.record", "real", "D"],
    ["kA", "oKP", "ยกเลิก · ป้าย APPROVED", "real", "D"], ["kAkp", "kp", "ยกเลิก · ป้าย APPROVED · ผู้ใช้มีแค่ payment.record", "real", "D"], ["kR", "oKP", "ยกเลิก · ป้าย REQUESTED", "row", "D"], ["kX", "oKP", "ยกเลิก · ป้าย EXECUTING", "row", "D"],
    ["kF", "oKP", "ยกเลิก · ป้าย FAILED", "row", "D"], ["kW", "oKP", "ยกเลิก · ป้าย WITHDRAWN (ถอนแล้ว)", "real", "D"], ["kRj", "oKP", "ยกเลิก · ป้าย REJECTED", "real", "D"], ["kD", "oKP", "ยกเลิก · ป้าย DONE (การจองปิด)", "real", "D"],
    ["kPd", "oKP", "ยกเลิก · PAID ครบ + ป้าย APPROVED", "real", "D"], ["kAg", "oKP", "ยกเลิก · เอเจนซี่เก็บเงิน", "real", "D"], ["kCQ", "oKP", "ยกเลิก · คำขอลูกค้า QUOTED (ไม่มีป้าย)", "nonflag", "D"], ["kCA", "oKP", "ยกเลิก · คำขอลูกค้า APPROVED (ไม่มีป้าย)", "nonflag", "D"],
    ["nNone", "oKP", "รอบปกติ · ไม่มีคำขอ", "real", "N"], ["nCQ", "oKP", "รอบปกติ · คำขอลูกค้า QUOTED", "row", "N"], ["nAg", "oKP", "รอบปกติ · เอเจนซี่", "real", "N"], ["nPd", "oKP", "รอบปกติ · PAID ครบ", "real", "N"],
  ];
  const kState = async (bid: string): Promise<Rec> => { const b0 = await bk(bid); const rq = await reqs(bid); const ev = await evs(bid, "RECEIVED"); const o = (await q<Rec>(`SELECT choice, "by", "refundRequestId" FROM "TripDepartureCancelOutcome" WHERE "bookingId" = $1 AND "departureId" = $2`, [bid, String(b0.departureId)]))[0] ?? null;
    return { status: b0.status, agent: b0.collectMode !== "SHOP" || b0.agentAccountId !== null, thb: b0.currency === "THB", purged: b0.piiPurgedAt !== null, paid: num(b0.paidSatang), refunded: num(b0.refundedSatang), received: ev.reduce((s0, e) => s0 + num(e.amountSatang), 0), nReceived: ev.length, reqs: rq.map((r) => ({ id: r.id, status: r.status, amount: num(r.amountSatang), path: asRec(r.computed)?.path ?? null, key: r.idempotencyKey })), open: rq.filter((r) => OPEN_REQ.includes(String(r.status))).length, outcome: o }; };
  const kPayAct = (tag: string, b: Bk, input: Rec) => runAction(MACT.mod?.recordTripPaymentAction, tag, `/app/u/${b.shop.slug}/trips/bookings`, [b.shop.slug, input]);
  const kInput = (b: Bk, tender: string, ref: boolean, key = `kp${hex(6)}`, amount = AMT_K): Rec => ({ bookingId: b.id, amountSatang: amount, tender, idempotencyKey: key, ...(ref ? { reference: `QCK${hex(4)}` } : {}) });
  const svcOk = (r: Rec) => r.ok === true;
  await st("K-1", "[บริการ+action+ลิ้นชัก] ตารางจริง (ไม่คัดจากถ้อยคำใบ): การจองแต่ละสถานะคำขอ × ผู้ใช้ (เจ้าของ · kp payment.record อย่างเดียว · kv ไม่มี payment.record) × ช่องทาง (เงินสด · พร้อมเพย์ไม่มีเลขอ้างอิง · โอน + เลขอ้างอิง) บนรอบที่ร้านยกเลิก KP.D และรอบปกติ KP.N: อ่าน actions.pay ของลิ้นชัก (ผู้ใช้นั้น · ก่อนเรียก) แล้วเรียก recordTripPayment จริง (เจ้าของ) / recordTripPaymentAction (kp kv) ยอด 10,000 ⇒ บันทึกผลรับ/ปฏิเสธ + รหัส · ค่าคงที่ทุกช่อง: ไม่ throw · ไม่มีคำขอเปิดสองใบ · ใบเงิน = คอลัมน์ · รับแล้วเงินเพิ่มเท่ายอดพอดี · ปฏิเสธแล้วไม่มีอะไรเปลี่ยน · บนรอบที่ร้านยกเลิก เงินสด/ไม่มีเลขอ้างอิงถูกปฏิเสธ (DEPARTURE_CANCELLED_SLIP_ONLY)", async () => {
    needFx("KP"); const s = shop("KP"); const bad: string[] = [];
    for (const k of ["kNone", "kQ", "kA"]) { KDLG[k] = {}; for (const L of ["th", "en"] as const) KDLG[k][L] = await payDialogHtml(k, L); } // ภาพกล่องก่อนรับเงิน (K-5)
    for (const [key, user, desc, reach, dep] of KDEF) {
      const b = B(key); const before = await kState(b.id);
      const vm = await drawerVM(user, b, T_K); const button = asRec(vm.actions)?.pay === true;
      let res: Rec, cash: Rec | null = null, noRef: Rec | null = null;
      if (user === "oKP") {
        if (dep === "D") { cash = await call("recordTripPayment", staff(s, addMs(T_K, MIN)), kInput(b, "CASH", false)); noRef = await call("recordTripPayment", staff(s, addMs(T_K, MIN)), kInput(b, "PROMPTPAY", false)); }
        res = await call("recordTripPayment", staff(s, addMs(T_K, MIN)), kInput(b, "TRANSFER", true));
      } else res = await kPayAct(user, b, kInput(b, "TRANSFER", true));
      const after = await kState(b.id);
      KC.push({ key, user, desc, reach, dep, button, res, cash, noRef, before, after });
      for (const [what, r] of [["โอน", res], ["เงินสด", cash], ["ไม่มีเลขอ้างอิง", noRef]] as const) if (r && (r.ok === "THROW" || r.ok === "NONE")) bad.push(`${key}/${user} ${what} throw ${fmt(r).slice(0, 100)}`);
      if (num(after.open) > 1) bad.push(`${key}: คำขอเปิด ${after.open} ใบ`);
      const mi = await moneyInv(b.id); if (mi.length) bad.push(`${key}: ${mi.join(",")}`);
      const accepted = svcOk(res) || svcOk(cash ?? {}) || svcOk(noRef ?? {});
      if (accepted && num(after.paid) - num(before.paid) !== AMT_K * [res, cash, noRef].filter((x) => x && svcOk(x)).length) bad.push(`${key}: เงินเพิ่ม ${num(after.paid) - num(before.paid)}`);
      if (!accepted && JSON.stringify(after) !== JSON.stringify(before)) bad.push(`${key}/${user}: ปฏิเสธแต่มีการเปลี่ยน`);
      if (dep === "D" && cash && (svcOk(cash) || !tags(cash).includes("DEPARTURE_CANCELLED_SLIP_ONLY")) && !["kPd", "kD", "kAg", "kR", "kX", "kF"].includes(key)) bad.push(`${key}: เงินสด ${fmt(tags(cash))}`);
      if (dep === "D" && noRef && svcOk(noRef)) bad.push(`${key}: พร้อมเพย์ไม่มีเลขอ้างอิงถูกรับ`);
    }
    console.log("    ℹ️ ตาราง K1 (ปุ่ม = actions.pay ก่อนเรียก · บริการ = โอน + เลขอ้างอิง · เงินสด/ไม่มีเลขอ้างอิง):");
    for (const c of KC) console.log(`      ${c.key.padEnd(6)} ${c.user.padEnd(4)} ${c.reach.padEnd(7)} ปุ่ม ${c.button ? "มี " : "ไม่มี"} · บริการ ${svcOk(c.res) ? "รับ" : `ปฏิเสธ ${fmt(tags(c.res).filter(Boolean))}`}${c.cash ? ` · เงินสด ${svcOk(c.cash) ? "รับ" : tags(c.cash).filter(Boolean).join("/")}` : ""}${svcOk(c.res) ? ` · หลัง: คำขอ ${fmt((c.after.reqs as Rec[]).map((r) => `${r.status}${r.path === "DEPARTURE_CANCEL" ? "*" : ""}:${r.amount}`))} · แถวผล ${fmt(c.after.outcome)}` : ""} — ${c.desc}`);
    ok(bad.length === 0, bad.slice(0, 6).join(" · ")); kReady = true;
  });
  const kMismatch = (cells: KCell[]) => cells.filter((c) => c.button !== svcOk(c.res)).map((c) => `${c.key}/${c.user}: ปุ่ม ${c.button ? "มี" : "ไม่มี"} · บริการ ${svcOk(c.res) ? "รับ" : `ปฏิเสธ ${tags(c.res).filter(Boolean).join("/")}`}`);
  await st("K-2", "[ลิ้นชัก ⇔ บริการ] ทั้งสองทิศบนรอบที่ร้านยกเลิก (ช่องที่ร้านเจอได้จริง + แถวตรงสถานะคำขอ REQUESTED/EXECUTING/FAILED): ปุ่มรับเงินขึ้น ⇔ recordTripPayment (โอน + เลขอ้างอิง) รับ · รวมผู้ใช้ kv (ไม่มีสิทธิ์ ⇒ ไม่มีปุ่ม · action FORBIDDEN) และ kp (payment.record อย่างเดียว) · ตัวควบคุม: ตารางมีทั้งช่องที่บริการรับและปฏิเสธ (ไม่ใช่ทุกช่องเหมือนกัน)", () => {
    ok(kReady, "K-1 ไม่ผ่าน"); const cells = KC.filter((c) => c.dep === "D" && c.reach !== "nonflag");
    ok(cells.some((c) => svcOk(c.res)) && cells.some((c) => !svcOk(c.res)), "ตัวควบคุม: ตารางไม่มีทั้งรับและปฏิเสธ");
    const kv = KC.find((c) => c.user === "kv"); ok(kv && !svcOk(kv.res) && tags(kv.res).includes("FORBIDDEN"), `kv ต้อง FORBIDDEN: ${fmt(kv?.res)}`);
    const mm = kMismatch(cells); need2(mm.length === 0, mm.join(" · "));
  });
  await st("K-3", "[action จริง] กดรับเงินจากจอ (recordTripPaymentAction · เจ้าของ · โอน + เลขอ้างอิง 50,000) บน kP1 (คำขอป้าย APPROVED) และ kP2 (QUOTED): คำขอเดิม WITHDRAWN · คำขอเปิด 1 ใบ = ใบใหม่ ป้ายคืนเต็ม ยอด = เงินที่รับไว้ทั้งหมด (paid − refunded หลังรับ) · แถวผล REFUND ชี้ใบใหม่ · เงินลงครั้งเดียว: กดซ้ำกุญแจเดิม ⇒ replay ไม่มีใบรับ/ยอดเพิ่ม · kP3 กดพร้อมกันสองกุญแจ ⇒ ไม่มีคำขอเปิดสองใบ และยอดใบเปิด = เงินที่รับไว้ · สังเกตสถานะใบใหม่ (ใช้ตัดสินบรรทัด payRefileApproved ใน K-5)", async () => {
    needFx("KP"); const s = shop("KP"); const bad: string[] = []; const AMT = 50_000;
    for (const k of ["kP1", "kP2"]) {
      const b = B(k); const old = String(REQ[k]); const before = await kState(b.id); const key = `kpress${hex(6)}`; const input = kInput(b, "TRANSFER", true, key, AMT);
      const r1 = await kPayAct(s.owner, b, input); const r2 = await kPayAct(s.owner, b, input); const after = await kState(b.id);
      if (r1.ok !== true) { bad.push(`${k} กดครั้งแรก ${fmt(tags(r1))}`); continue; }
      if (r2.ok !== true || asRec(r2.value)?.replayed !== true) bad.push(`${k} กดซ้ำ ${fmt(r2).slice(0, 100)}`);
      if (num(after.paid) - num(before.paid) !== AMT || num(after.received) - num(before.received) !== AMT) bad.push(`${k} เงินลง ${num(after.paid) - num(before.paid)} / ใบรับ ${num(after.received) - num(before.received)}`);
      const rq = after.reqs as Rec[]; const op = rq.filter((r) => OPEN_REQ.includes(String(r.status))); const o = asRec(after.outcome) ?? {};
      if ((rq.find((r) => r.id === old) ?? {}).status !== "WITHDRAWN") bad.push(`${k} คำขอเดิม ${fmt((rq.find((r) => r.id === old) ?? {}).status)}`);
      if (op.length !== 1 || op[0]?.id === old || op[0]?.path !== "DEPARTURE_CANCEL" || num(op[0]?.amount) !== num(after.paid) - num(after.refunded)) bad.push(`${k} ใบเปิด ${fmt(op)}`);
      if (o.choice !== "REFUND" || o.refundRequestId !== op[0]?.id) bad.push(`${k} แถวผล ${fmt(o)}`);
      eq(await moneyInv(b.id), [], `${k} ค่าคงที่เงิน`);
      KOBS[k] = { oldStatus: String((before.reqs as Rec[]).find((r) => r.id === old)?.status ?? ""), newStatus: String(op[0]?.status ?? "") };
    }
    const b3 = B("kP3"); const [x, y] = await withTimeout(Promise.all([kPayAct(s.owner, b3, kInput(b3, "TRANSFER", true, `kc1${hex(5)}`)), kPayAct(s.owner, b3, kInput(b3, "TRANSFER", true, `kc2${hex(5)}`))]), 60_000, "กดพร้อมกัน");
    const a3 = await kState(b3.id); const op3 = (a3.reqs as Rec[]).filter((r) => OPEN_REQ.includes(String(r.status)));
    if (op3.length !== 1 || num(op3[0]?.amount) !== num(a3.paid) - num(a3.refunded)) bad.push(`kP3 พร้อมกัน ${fmt([tags(x), tags(y), op3])}`);
    eq(await moneyInv(b3.id), [], "kP3 ค่าคงที่เงิน");
    console.log(`    ℹ️ สถานะคำขอใหม่หลังรับเงิน: ${fmt(KOBS)} · กดพร้อมกัน: ${fmt([x.ok, y.ok])}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("K-4", "[ลิ้นชัก+บริการ · ตัวควบคุม] การจองนอกรอบที่ร้านยกเลิก (KP.N) พฤติกรรมเดิม: actions.pay = สูตรเดิมจากแถวดิบ (payment.record ∧ สถานะ HOLD/CONFIRMED/PART_PAID ∧ ยอดค้าง > 0 ∧ ไม่มีคำขอเปิด ∧ ไม่ถูกลบข้อมูล ∧ THB ∧ ร้านเก็บ ∧ ไม่ใช่เอเจนซี่) และ = ผลของบริการ ทุกช่อง (nNone รับ · nCQ ปฏิเสธ REFUND_IN_PROGRESS · nAg · nPd ปฏิเสธ) · ข้อความกล่องเดิม (K-5)", () => {
    ok(kReady, "K-1 ไม่ผ่าน"); const bad: string[] = [];
    for (const c of KC.filter((x) => x.dep === "N")) {
      const bf = c.before; const payable = B(c.key).payable;
      const formula = ["HOLD", "CONFIRMED", "PART_PAID"].includes(String(bf.status)) && payable - num(bf.paid) > 0 && num(bf.open) === 0 && bf.purged === false && bf.thb === true && bf.agent === false;
      if (c.button !== formula || c.button !== svcOk(c.res)) bad.push(`${c.key}: ปุ่ม ${c.button} · สูตรเดิม ${formula} · บริการ ${svcOk(c.res) ? "รับ" : tags(c.res).filter(Boolean).join("/")}`);
    }
    const nq = KC.find((c) => c.key === "nCQ"); if (!nq || !tags(nq.res).includes("REFUND_IN_PROGRESS")) bad.push(`nCQ ${fmt(nq?.res)}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("K-5", "[จอ] กล่องรับเงิน (PayDialog จริง · ภาพก่อนรับเงินใน K-1): kQ (ป้าย QUOTED) และ kA (ป้าย APPROVED) มีบรรทัด depCancel.payRefile \"เมื่อบันทึก ระบบจะถอนคำขอคืนเงินเดิมแล้วยื่นใหม่ด้วยยอดรวมเงินที่รับไว้\" / \"Saving withdraws the current refund request and files a new one for the total received\" · kA มี depCancel.payRefileApproved \"คำขอใหม่ต้องอนุมัติอีกครั้ง\" / \"The new request needs approval again\" ก็ต่อเมื่อบริการทำเช่นนั้นจริง (K-3: คำขอเดิม APPROVED ⇒ ใบใหม่ QUOTED) · kQ ไม่มี payRefileApproved · kNone (ไม่มีคำขอ) และ nNone (รอบปกติ) ไม่มีทั้งสองบรรทัด", async () => {
    ok(kReady, "K-1 ไม่ผ่าน"); const bad: string[] = [];
    const TXT: Record<string, [string, string]> = { payRefile: ["เมื่อบันทึก ระบบจะถอนคำขอคืนเงินเดิมแล้วยื่นใหม่ด้วยยอดรวมเงินที่รับไว้", "Saving withdraws the current refund request and files a new one for the total received"], payRefileApproved: ["คำขอใหม่ต้องอนุมัติอีกครั้ง", "The new request needs approval again"] };
    for (const [k, [a, b0]] of Object.entries(TXT)) { if ((fth[`depCancel.${k}`] ?? "") !== a) bad.push(`depCancel.${k} th = "${fth[`depCancel.${k}`] ?? ""}"`); if ((fen[`depCancel.${k}`] ?? "") !== b0) bad.push(`depCancel.${k} en = "${fen[`depCancel.${k}`] ?? ""}"`); }
    const approvedAgain = KOBS.kP1 ? KOBS.kP1.oldStatus === "APPROVED" && KOBS.kP1.newStatus === "QUOTED" : null; ok(approvedAgain !== null, "K-3 ไม่มีผลสังเกต kP1");
    const nN = { th: await payDialogHtml("nNone", "th"), en: await payDialogHtml("nNone", "en") };
    for (const L of ["th", "en"] as const) {
      const [re, ra] = [TXT.payRefile?.[L === "th" ? 0 : 1] ?? "", TXT.payRefileApproved?.[L === "th" ? 0 : 1] ?? ""];
      const t = (k: string) => tx2(k === "nNone" ? nN[L] : KDLG[k]?.[L] ?? "");
      for (const k of ["kQ", "kA"]) if (!t(k).includes(re)) bad.push(`${k} ${L}: ไม่มี payRefile`);
      if (t("kA").includes(ra) !== approvedAgain) bad.push(`kA ${L}: payRefileApproved ${t("kA").includes(ra) ? "มี" : "ไม่มี"} (บริการ: ใบใหม่ ${KOBS.kP1?.newStatus})`);
      if (t("kQ").includes(ra)) bad.push(`kQ ${L}: มี payRefileApproved`);
      for (const k of ["kNone", "nNone"]) if (t(k).includes(re) || t(k).includes(ra)) bad.push(`${k} ${L}: มีบรรทัดยื่นใหม่`);
    }
    need2(bad.length === 0, bad.slice(0, 6).join(" · "));
  });
  await st("K-6", "[ลิ้นชัก ⇔ บริการ · ถามผู้คุม] คำขอเปิดที่ไม่มีป้าย (คำขอลูกค้า QUOTED/APPROVED · แถวตรง: ระบบวันนี้สร้างไม่ได้เพราะการยกเลิกรอบถอนคำขอเปิดทุกใบ) บนรอบที่ร้านยกเลิก: ปุ่มรับเงิน ⇔ บริการรับ (มติรอบ 9 \"ไม่กว้างกว่า ไม่แคบกว่า\") — ข้อความใบ \"คำขอของการยกเลิกรอบ\" ขัดกับพฤติกรรมจริงของ withdrawForPaymentInTx (ถอนทุกใบ QUOTED/APPROVED) ⇒ รายงานผู้คุม", () => {
    ok(kReady, "K-1 ไม่ผ่าน"); const cells = KC.filter((c) => c.reach === "nonflag"); ok(cells.length === 2, "ไม่มีช่องไม่มีป้าย");
    const mm = kMismatch(cells); need2(mm.length === 0, mm.join(" · "));
  });
  groupLine("K");
  // ═══════════════ ORACLE T1.6b2 รอบ 1 — ข้อใหม่ตามมติรอบ 10–11 (L4 L8 M1 M2 N1 N2) ═══════════════
  console.log("\n── R1: L4 L8 M1 M2 N1 N2 (มติรอบ 10–11) ──");
  await st("L4-1", "[จอ ⊆ บริการ] L4 บนรอบที่ร้านยกเลิก: ช่องทางที่กล่องรับเงิน (PayDialog จริง · kNone) เสนอ (trips-pay-tender-*) ⊆ ช่องทางที่ recordTripPayment จริงรับเมื่อมีเลขอ้างอิง (ไล่ทุกช่องทาง CASH PROMPTPAY TRANSFER CARD × มี/ไม่มีเลขอ้างอิง บน kL ยอด 1,000) · ทุกช่องทางที่เสนอ: ไม่มีเลขอ้างอิง ⇒ บริการปฏิเสธ ⇒ ช่อง trips-pay-reference ต้อง required · ไม่เสนอเงินสด · ตัวควบคุม: รอบปกติ (nL) กล่องเสนอเงินสดและบริการรับเงินสด (ตัวตรวจแยกได้)", async () => {
    needFx("KP"); const s = shop("KP"); const bad: string[] = []; const TENDERS = ["CASH", "PROMPTPAY", "TRANSFER", "CARD"];
    const offered = (h: string) => TENDERS.filter((t0) => has(h, `trips-pay-tender-${t0}`));
    const acc: Record<string, { ref: boolean; noRef: boolean; why: string }> = {};
    for (const t0 of TENDERS) { const r1 = await call("recordTripPayment", staff(s, addMs(T_K, MIN)), kInput(B("kL"), t0, true, `l4${hex(6)}`, 1_000)); const r0 = await call("recordTripPayment", staff(s, addMs(T_K, MIN)), kInput(B("kL"), t0, false, `l4${hex(6)}`, 1_000));
      acc[t0] = { ref: r1.ok === true, noRef: r0.ok === true, why: `${tags(r1).filter(Boolean).join("/")}|${tags(r0).filter(Boolean).join("/")}` }; }
    const cn = await call("recordTripPayment", staff(s, addMs(T_K, MIN)), kInput(B("nL"), "CASH", false, `l4${hex(6)}`, 1_000));
    console.log(`    ℹ️ บริการรับ (รอบที่ร้านยกเลิก · เลขอ้างอิง มี|ไม่มี): ${TENDERS.map((t0) => `${t0} ${acc[t0]?.ref ? "รับ" : "ไม่"}|${acc[t0]?.noRef ? "รับ" : "ไม่"}`).join(" · ")} · รอบปกติเงินสด ${cn.ok === true ? "รับ" : fmt(tags(cn))}`);
    const hN = await payDialogHtml("nL", "th"); ok(offered(hN).includes("CASH") && cn.ok === true, `ตัวควบคุม: รอบปกติ ${fmt(offered(hN))} / ${fmt(tags(cn))}`);
    for (const L of ["th", "en"] as const) {
      const h = await payDialogHtml("kNone", L); const off = offered(h); if (!off.length) bad.push(`${L}: ไม่พบตัวเลือกช่องทาง`);
      for (const t0 of off) { if (!acc[t0]?.ref) bad.push(`${L}: เสนอ ${t0} แต่บริการไม่รับ (${acc[t0]?.why})`); if (acc[t0]?.noRef) bad.push(`${t0}: บริการรับโดยไม่มีเลขอ้างอิง`); }
      const refTag = byTestid(h, "trips-pay-reference"); if (!refTag || !/\srequired(=|\s|>|\/)/.test(refTag)) bad.push(`${L}: ช่องเลขอ้างอิงไม่ required`);
      if (off.includes("CASH")) bad.push(`${L}: เสนอเงินสด`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("M2-1", "[จอ] M2 (มติรอบ 11): เปิดกล่องรับเงินบนรอบที่ร้านยกเลิก (kNone · ยอดเริ่มว่าง) ⇒ ไม่มีข้อความ \"ยอดไม่ถูกต้อง\" (bookings.pay.invalidAmount · trips-pay-amount-error) จนกว่าจะพิมพ์ · ปุ่ม trips-pay-confirm ปิด (disabled) · ตัวควบคุม/รอบปกติไม่เปลี่ยน: nNone ยอดเริ่ม = ยอดค้าง · ไม่มีข้อความผิด · ปุ่มยืนยันเปิด · (ข้อจำกัด: พฤติกรรมหลังพิมพ์ตรวจไม่ได้โดยไม่มีเบราว์เซอร์)", async () => {
    needFx("KP"); const bad: string[] = [];
    for (const L of ["th", "en"] as const) {
      const inv = icu(L, "bookings.pay.invalidAmount"); ok(inv.length > 3, "ไม่มีข้อความ invalidAmount");
      const hC = await payDialogHtml("kNone", L), hN = await payDialogHtml("nNone", L);
      const dis = (h: string) => /\sdisabled(=|\s|>|\/)/.test(byTestid(h, "trips-pay-confirm").slice(0, byTestid(h, "trips-pay-confirm").indexOf(">") + 1));
      if (amountOf(hC) !== "") bad.push(`${L}: ยอดเริ่มไม่ว่าง`); if (tx2(hC).includes(inv) || has(hC, "trips-pay-amount-error") || hC.includes('id="trips-pay-amount-error"')) bad.push(`${L}: ขึ้นยอดไม่ถูกต้องตั้งแต่เปิด`); if (!dis(hC)) bad.push(`${L}: ปุ่มยืนยันไม่ปิดเมื่อว่าง`);
      ok(amountOf(hN) !== "" && !tx2(hN).includes(inv) && !dis(hN), `ตัวควบคุม ${L} รอบปกติ: ${fmt([amountOf(hN), tx2(hN).includes(inv), dis(hN)])}`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("M1-1", "[โค้ด+VM+ลิ้นชัก] M1 (มติรอบ 11): cashReceipts เป็นช่องที่ประกาศของ BookingDetailVM (cashReceipts: boolean ใน booking-screens.ts) · BookingDrawer ส่ง cashReceipts={vm.cashReceipts} · ไม่มี \"cashReceipts\" in / Object.assign ลง cancelChoice · VM จริง: kCash (ใบรับเงินสด) true · kA (ใบรับโอน) false · ลิ้นชัก: kCash มี trips-bk-depcancel-cash (ข้อความ depCancel.cashRefund) · kA ไม่มี · ตัวควบคุม: ตัวจับ \"in\" จับข้อความสังเคราะห์", async () => {
    needFx("KP"); const s = shop("KP"); const bad: string[] = [];
    const bs = stripComments(read(MOD + "booking-screens.ts")); const typ = bs.slice(bs.indexOf("export type BookingDetailVM"), bs.indexOf("\n};", bs.indexOf("export type BookingDetailVM")));
    if (!/\bcashReceipts:\s*boolean\b/.test(typ)) bad.push("BookingDetailVM ไม่ประกาศ cashReceipts: boolean");
    const inRe = /["']cashReceipts["']\s+in\b|Object\.assign\([^)]*cashReceipts/; ok(inRe.test(`if ("cashReceipts" in cc) x`), "ตัวควบคุมตัวจับ in");
    for (const f of ["src/components/trips/DepartureCancel.tsx", "src/components/trips/BookingDrawer.tsx", MOD + "booking-screens.ts"]) if (inRe.test(stripComments(read(f)))) bad.push(`${f.split("/").pop()}: ใช้ "in"/Object.assign`);
    if (!/cashReceipts=\{vm\.cashReceipts\}/.test(stripComments(read("src/components/trips/BookingDrawer.tsx")))) bad.push("BookingDrawer ไม่ส่ง cashReceipts");
    const vc = await drawerVM(s.owner, B("kCash"), T_K), va = await drawerVM(s.owner, B("kA"), T_K);
    if (vc.cashReceipts !== true || va.cashReceipts !== false) bad.push(`VM ${fmt([vc.cashReceipts, va.cashReceipts])}`);
    for (const L of ["th", "en"] as const) { const t0 = icu(L, "depCancel.cashRefund"); const hc = byTestid(await drawerAt(s.owner, B("kCash"), T_K, L), "trips-bk-depcancel-cash"), ha = await drawerAt(s.owner, B("kA"), T_K, L);
      if (!hc || !tx2(hc).includes(t0)) bad.push(`${L}: kCash ไม่มี trips-bk-depcancel-cash`); if (has(ha, "trips-bk-depcancel-cash")) bad.push(`${L}: kA มีข้อความเงินสด`); }
    need2(bad.length === 0, bad.join(" · "));
  });
  const QC_DC_FILE = join(ROOT, "src/components/trips/DepartureCancel.tsx");
  await st("N1-1", "[บริการ+hook จริง] N1 (ผู้ตรวจโค้ด · มติรอบ 11): ผลผิดพลาดจริงของบริการ → lostOf/useRunner ของ DepartureCancel.tsx (ดึงจากตัวคอมไพล์ · router จำลองนับ refresh): ผู้แพ้จริง — ยกเลิกรอบซ้ำ (FORBIDDEN_TRANSITION ไม่มีเหตุ) · resolve ซ้ำ (STATE_CONFLICT + CHOICE_ALREADY_MADE) · resolve บนรอบปกติ (NOT_CANCELLED_BY_SHOP) ⇒ depCancel.lost.<เหตุ> + refresh ≥ 1 · เหตุอื่นจริง — ยกเลิกรอบที่เริ่มแล้ว (STATE_CONFLICT + DEPARTURE_STARTED) · รับเงินขณะคำขอ REQUESTED (STATE_CONFLICT + REFUND_IN_PROGRESS) ⇒ ไม่ใช่ lost (ข้อความเดิมของบริการ) · ไม่ refresh · มี messageTh ของบริการ · ข้อความ depCancel.lost.* ตรงมติ L7 th/en · ตัวควบคุม: ok:true ⇒ null · {STATE_CONFLICT ไม่มีเหตุ} ⇒ STATE_CONFLICT", async () => {
    needFx("KP", "JD"); const bad: string[] = []; const s = shop("KP"), j = shop("JD");
    const LX = (() => { try { return asRec(asRec(realReq(QC_DC_FILE))?.__qcT16bLost); } catch { return null; } })();
    need2(qcDcExposed && LX && typeof LX.lostOf === "function" && typeof LX.useRunner === "function", "DepartureCancel.tsx ไม่มี lostOf/useRunner (ดึงไม่ได้)");
    const lostOf = LX?.lostOf as AnyFn, useR = LX?.useRunner as AnyFn;
    const real: [string, Rec, string | null][] = [
      ["ยกเลิกซ้ำ", await call("cancelDepartureWithBookings", tc(s.owner), { unitId: s.u, departureId: D("KP.D"), expectedVersion: 0, kind: "EXTERNAL", reason: "แท็บค้าง ทดสอบผู้แพ้", confirmBookings: nOn("KP.D"), idempotencyKey: `cd${hex(6)}` }, { now: T_K }), "FORBIDDEN_TRANSITION"],
      ["resolve ซ้ำ", await resolve(B("kA"), "REFUND", T_K), "CHOICE_ALREADY_MADE"],
      ["รอบปกติ", await resolve(B("nNone"), "REFUND", T_K), "NOT_CANCELLED_BY_SHOP"],
      ["รอบเริ่มแล้ว", await call("cancelDepartureWithBookings", tc(j.owner), { unitId: j.u, departureId: D("JD.D"), expectedVersion: num((await depRow(D("JD.D"))).version), kind: "EXTERNAL", reason: "ทดสอบรอบเริ่มแล้ว", confirmBookings: 1, idempotencyKey: `cd${hex(6)}` }, { now: new Date("2027-04-21T00:00:00Z") }), null],
      ["คำขอกำลังดำเนินการ", await call("recordTripPayment", staff(s, addMs(T_K, MIN)), kInput(B("kR"), "TRANSFER", true)), null],
    ];
    console.log(`    ℹ️ ผลจริง: ${real.map(([n, r]) => `${n} ${fmt([r.ok, r.code, asRec(r.details)?.reason ?? null])}`).join(" · ")}`);
    if (!tags(real[3]?.[1] ?? {}).includes("DEPARTURE_STARTED") || !tags(real[4]?.[1] ?? {}).includes("REFUND_IN_PROGRESS")) bad.push("ฟิกซ์เจอร์: เหตุอื่นไม่ได้ DEPARTURE_STARTED/REFUND_IN_PROGRESS");
    ok(lostOf({ ok: true }) === null && lostOf({ ok: false, code: "STATE_CONFLICT" }) === "STATE_CONFLICT" && lostOf({ ok: false, code: "STATE_CONFLICT", details: { reason: "X_OTHER" } }) === null, "ตัวควบคุม lostOf");
    let refresh = 0; let R = null as Rec | null; const router = { push() {}, replace() {}, refresh() { refresh++; }, back() {}, forward() {}, prefetch() {} };
    const Probe = () => { R = asRec(useR("FAILED")); return null; };
    (RX?.rds.renderToStaticMarkup as AnyFn)((RX?.react.createElement as AnyFn)(asRec(RX?.arc.AppRouterContext)?.Provider, { value: router }, (RX?.react.createElement as AnyFn)(RX?.intl.NextIntlClientProvider, { locale: "th", messages: { trips: th }, timeZone: "Asia/Bangkok" }, (RX?.react.createElement as AnyFn)(Probe, {}))));
    const RR = R as Rec | null; ok(RR && typeof RR.run === "function", "useRunner ไม่มี run");
    for (const [n, r, want] of real) {
      if (r.ok !== false) { bad.push(`${n}: ไม่ใช่ความล้ม ${fmt(r).slice(0, 80)}`); continue; }
      const got = lostOf(r); refresh = 0; const okr = await ((RR as Rec).run as AnyFn)(async () => r);
      if (got !== want) bad.push(`${n}: lostOf ${fmt(got)} ≠ ${fmt(want)}`);
      if (okr !== false) bad.push(`${n}: run คืน ${fmt(okr)}`);
      // ORACLE-EDIT รอบ 2 (มติรอบ 12 V3): DEPARTURE_STARTED ⇒ depCancel.reason.* + รีเฟรช · REFUND_IN_PROGRESS ⇒ depCancel.reason.* ไม่รีเฟรช · ผู้แพ้ ⇒ lost + รีเฟรช
      const why = String(asRec(r.details)?.reason ?? ""); const wantNote = want ? `depCancel.lost.${want}` : why ? `depCancel.reason.${why}` : null;
      const noteOf0 = LX?.noteOf as AnyFn | undefined; const gotNote = typeof noteOf0 === "function" ? noteOf0(r) : "(ไม่มี noteOf)";
      if (gotNote !== wantNote) bad.push(`${n}: noteOf ${fmt(gotNote)} ≠ ${fmt(wantNote)}`);
      const wantRefresh = !!want || why === "DEPARTURE_STARTED";
      if (wantRefresh && refresh < 1) bad.push(`${n}: ไม่ refresh`); if (!wantRefresh && refresh !== 0) bad.push(`${n}: refresh ${refresh} (REFUND_IN_PROGRESS ต้องไม่รีเฟรช)`);
    }
    const V3: Record<string, [string, string]> = { DEPARTURE_STARTED: ["รอบนี้ออกเดินทางแล้ว ยกเลิกทางนี้ไม่ได้", "This departure has already started and cannot be cancelled here"], REFUND_IN_PROGRESS: ["มีคำขอคืนเงินกำลังดำเนินการ — ถอนคำขอก่อนจึงย้ายได้", "A refund request is in progress — withdraw it before moving"] };
    const generic = [fth["errors.STATE_CONFLICT"], fen["errors.STATE_CONFLICT"], fth["depCancel.lost.STATE_CONFLICT"], fen["depCancel.lost.STATE_CONFLICT"]];
    for (const [k, [a, b0]] of Object.entries(V3)) { if (fth[`depCancel.reason.${k}`] !== a) bad.push(`reason.${k} th "${fth[`depCancel.reason.${k}`] ?? ""}"`); if (fen[`depCancel.reason.${k}`] !== b0 || THAI.test(b0)) bad.push(`reason.${k} en "${fen[`depCancel.reason.${k}`] ?? ""}"`);
      for (const L of ["th", "en"] as const) { const shown = icu(L, `depCancel.reason.${k}`); if (!shown || generic.includes(shown) || /changed at the same time/i.test(shown)) bad.push(`reason.${k} ${L} = ข้อความทั่วไป "${shown}"`); } }
    const L7: Record<string, [string, string]> = { FORBIDDEN_TRANSITION: ["รอบนี้ถูกยกเลิกหรือเปลี่ยนสถานะไปแล้ว", "This departure has already been cancelled or changed"], STATE_CONFLICT: ["รายการนี้เปลี่ยนไปแล้ว กำลังโหลดข้อมูลล่าสุด", "This has changed. Loading the latest"], CHOICE_ALREADY_MADE: ["มีคนบันทึกทางเลือกของการจองนี้ไปแล้ว", "Someone has already recorded a choice for this booking"], NOT_CANCELLED_BY_SHOP: ["รอบนี้ไม่ได้อยู่ในสถานะร้านยกเลิกแล้ว", "This departure is no longer cancelled by the shop"] };
    for (const [k, [a, b0]] of Object.entries(L7)) { if (fth[`depCancel.lost.${k}`] !== a) bad.push(`lost.${k} th "${fth[`depCancel.lost.${k}`] ?? ""}"`); if (fen[`depCancel.lost.${k}`] !== b0) bad.push(`lost.${k} en "${fen[`depCancel.lost.${k}`] ?? ""}"`); }
    need2(bad.length === 0, bad.join(" · "));
  });
  await st("N2-1", "[บริสุทธิ์+บริการ] N2: วันเส้นตายตามเขตเวลาร้านที่ขอบวัน (bookDepCancelOf · now ก่อนเส้นตาย): กรุงเทพ 16:59:59.999Z ⇒ 17 · 17:00:00.000Z ⇒ 18 · โตเกียว 14:59:59.999Z ⇒ 17 · 15:00Z ⇒ 18 · ลอสแอนเจลิส 2027-04-18T06:59:59.999Z ⇒ 17 · 07:00Z ⇒ 18 · UTC 23:59:59.999Z ⇒ 17 · decideBy ผิดรูป (Invalid Date / null / ตัวเลข) ⇒ null · บริการจริง: j1 (หน่วยโตเกียว) ที่ decideBy พอดี ⇒ PENDING decideByDate 2027-04-17 · +1 ms ⇒ OVERDUE · ปลูก cancelDecideBy NULL บนรอบที่ร้านยกเลิก (แถวตรง · คืนค่าใน finally) ⇒ BUSY หรือ constraint กันไว้ (รายงาน)", async () => {
    const f0 = BKC.mod?.bookDepCancelOf as AnyFn | undefined; need2(typeof f0 === "function", "ไม่มี bookDepCancelOf"); const f = f0 as AnyFn; const bad: string[] = [];
    const row = (d: unknown): Rec => ({ kind: "EXTERNAL", decideBy: d, options: ["MOVE_DATE"], choice: "PENDING", request: null, agent: false });
    const m = (tz: string) => ({ paidSatang: ONE, refundedSatang: 0, now: new Date("2027-04-10T00:00:00Z"), tz });
    const cases: [string, string, string][] = [["2027-04-17T16:59:59.999Z", "Asia/Bangkok", "2027-04-17"], ["2027-04-17T17:00:00.000Z", "Asia/Bangkok", "2027-04-18"], ["2027-04-17T14:59:59.999Z", "Asia/Tokyo", "2027-04-17"], ["2027-04-17T15:00:00.000Z", "Asia/Tokyo", "2027-04-18"],
      ["2027-04-18T06:59:59.999Z", "America/Los_Angeles", "2027-04-17"], ["2027-04-18T07:00:00.000Z", "America/Los_Angeles", "2027-04-18"], ["2027-04-17T23:59:59.999Z", "UTC", "2027-04-17"]];
    for (const [d, tz, y] of cases) { const r = asRec(f(row(new Date(d)), m(tz))); if (r?.decideByDate !== y) bad.push(`${tz} ${d}: ${fmt(r?.decideByDate)} ≠ ${y}`); }
    for (const [d, n] of [[new Date("garbage"), "Invalid Date"], [null, "null"], [Date.parse(DECIDE_BY), "ตัวเลข"]] as [unknown, string][]) if (f(row(d), m("Asia/Bangkok")) !== null) bad.push(`ผิดรูป ${n} ไม่ใช่ null`);
    const tzc = (at: string) => CAPS.find((c) => c.at === at && c.key === "j1"); const e0 = tzc("tzedge0"), e1 = tzc("tzedge1");
    if (!e0 || !e1) bad.push("ไม่มีภาพ j1 (ฟิกซ์เจอร์ J)"); else { const a = pickDc(dcOf(e0.r).dc), b0 = pickDc(dcOf(e1.r).dc);
      if (!isDeepStrictEqual(a, pickDc(X("PENDING", 0, { decide: "2027-04-17" }))) || !isDeepStrictEqual(b0, pickDc(X("OVERDUE", 0)))) bad.push(`j1 โตเกียว ${fmt([a, b0])}`); }
    needFx("PG"); const dP = D("PG.P"); const old = (await depRow(dP)).cancelDecideBy; let planted = true;
    try { try { await pool.query(`UPDATE "TripDeparture" SET "cancelDecideBy" = NULL WHERE id = $1`, [dP]); } catch (e) { planted = false; console.log(`    ℹ️ ปลูก cancelDecideBy NULL ไม่ได้ (constraint): ${errMsg(e).slice(0, 90)}`); }
      if (planted) { const r = await openRes(B("pP1"), new Date()); if (r.ok !== false || r.code !== "BUSY") bad.push(`decideBy NULL ⇒ ${fmt(r).slice(0, 100)} (ต้อง BUSY)`); }
    } finally { if (planted) await pool.query(`UPDATE "TripDeparture" SET "cancelDecideBy" = $2 WHERE id = $1`, [dP, old]); }
    need2(bad.length === 0, bad.join(" · "));
  });
  await st("L8-1", "[หน้า] L8(ก) หน้าจริง pPN0 (PENDING · ไม่มีเงิน · สินค้าไม่มี MOVE_DATE) th/en: ก้อนมี title/reason/money(noMoney)/deadline(deadlineNoMoney)/ask และไม่มี -next (ห้าม nextRefund เมื่อไม่มีเงิน) · ตัวควบคุม: pPN (มีเงิน · ไม่มี MOVE_DATE) มี -next = nextRefund", async () => {
    needFx("PG"); const bad: string[] = [];
    for (const L of ["th", "en"] as const) { const sp: Record<string, string> = L === "en" ? { lang: "en" } : {};
      const h0 = await pageOf("pPN0", sp), h1 = await pageOf("pPN", sp); const b0 = byTestid(h0, "book-res-depcancel"), b1 = byTestid(h1, "book-res-depcancel");
      if (!b0) need2(false, `pPN0 ${L}: ยังไม่มีก้อน`);
      ok(has(b1, "book-res-depcancel-next") && (tplRe(L, "nextRefund")?.test(tx2(byTestid(b1, "book-res-depcancel-next"))) ?? false), `ตัวควบคุม pPN ${L}: ไม่มี -next = nextRefund`);
      if (has(b0, "book-res-depcancel-next")) bad.push(`pPN0 ${L}: มี -next "${tx2(byTestid(b0, "book-res-depcancel-next")).slice(0, 60)}"`);
      for (const p of ["title", "reason", "money", "deadline", "ask"]) if (!has(b0, `book-res-depcancel-${p}`)) bad.push(`pPN0 ${L}: ขาด -${p}`);
      if (!(tplRe(L, "noMoney")?.test(tx2(byTestid(b0, "book-res-depcancel-money"))) ?? false)) bad.push(`pPN0 ${L}: -money ไม่ใช่ noMoney`); }
    need2(bad.length === 0, bad.join(" · "));
  });
  groupLine("L4"); groupLine("M2"); groupLine("M1"); groupLine("N1"); groupLine("N2"); groupLine("L8");
  // ═══════════════ ORACLE T1.6b2 รอบ 2 — มติรอบ 12 V1 V2 ═══════════════
  console.log("\n── V: เลขอ้างอิงซ้ำบนรอบที่ร้านยกเลิก (V1) · ข้อความผู้แพ้หลังรีเฟรช (V2) ──");
  const T_V = addMs(NOW_C, 2 * HOUR);
  const vPay = (b: Bk, ref: string, key = `vp${hex(6)}`, amount = 10_000) => call("recordTripPayment", staff(b.shop, T_V), { bookingId: b.id, amountSatang: amount, tender: "TRANSFER", idempotencyKey: key, reference: ref });
  const vSnap = async (bid: string) => JSON.stringify([await q(`SELECT id, status, "amountSatang", "updatedAt" FROM "TripRefundRequest" WHERE "bookingId" = $1 ORDER BY id`, [bid]), await q(`SELECT id FROM "TripMoneyEvent" WHERE "bookingId" = $1 ORDER BY id`, [bid]), (await bk(bid)).paidSatang, (await bk(bid)).version]);
  const refUsed = (r: Rec) => r.ok === false && r.code === "IDEMPOTENCY_CONFLICT" && asRec(r.details)?.reason === "REFERENCE_ALREADY_USED";
  const REF_A = `VREF-A-${STAMP}`.toUpperCase();
  await st("V1-1", "[บริการจริง] V1 บนรอบที่ร้านยกเลิก: v1 รับโอนเลขอ้างอิง A (ถอน + ยื่นใหม่) · ส่งซ้ำคีย์เดิม ⇒ replay · เลข A คีย์ใหม่บนการจองเดิม / v2 (การจองอื่น · ตัวพิมพ์เล็ก + ช่องว่างหน้าหลัง) / vw1 (หน่วยที่ 2 ของร้านเดียวกัน) ⇒ IDEMPOTENCY_CONFLICT REFERENCE_ALREADY_USED · ไม่มีแถวเงินใหม่ · คำขอคืนเปิดเดิมไม่ถูกถอน (แถวคำขอ/เงิน/รุ่นการจองไม่เปลี่ยนทุกไบต์) · ร้านอื่น (vx1) ใช้เลข A ได้ · รอบปกติ (ORACLE-EDIT OQ126): vn1 รับ · vn2 เลขเดียวกัน และเลข A บนรอบปกติ ⇒ REFERENCE_ALREADY_USED (กฎ V1 ขยายไปรอบปกติ) · ข้อความกล่อง depCancel.payRefUsed th/en", async () => {
    needFx("VR"); const bad: string[] = []; const obs: string[] = [];
    const k1 = `vpA${hex(6)}`; const a1 = await vPay(B("v1"), REF_A, k1); if (a1.ok !== true) bad.push(`v1 ครั้งแรก ${fmt(a1).slice(0, 100)}`);
    const op = (await reqs(B("v1").id)).filter((r) => OPEN_REQ.includes(String(r.status))); if (op.length !== 1 || (await reqRow(REQ.v1 ?? "")).status !== "WITHDRAWN") bad.push(`v1 ยื่นใหม่ ${fmt(op.map((r) => r.status))}`);
    const a2 = await vPay(B("v1"), REF_A, k1); if (a2.ok !== true || asRec(a2.value)?.replayed !== true) bad.push(`replay ${fmt(a2).slice(0, 100)}`);
    for (const [k, ref, what] of [["v1", REF_A, "การจองเดิม คีย์ใหม่"], ["v2", `  ${REF_A.toLowerCase()} `, "การจองอื่น (ตัวพิมพ์/ช่องว่าง)"], ["vw1", REF_A, "หน่วยที่ 2 ร้านเดียวกัน"]] as const) {
      const s0 = await vSnap(B(k).id); const r = await vPay(B(k), ref); obs.push(`${what} ${fmt(tags(r).filter(Boolean))}`);
      if (!refUsed(r)) bad.push(`${what}: ${fmt(r).slice(0, 100)}`); if ((await vSnap(B(k).id)) !== s0) bad.push(`${what}: มีการเปลี่ยน (คำขอ/เงิน)`);
      if (k !== "v1" && (await reqRow(REQ[k] ?? "")).status !== "APPROVED") bad.push(`${what}: คำขอเดิมไม่ใช่ APPROVED`);
    }
    const x = await vPay(B("vx1"), REF_A); obs.push(`ร้านอื่น ${x.ok === true ? "รับ" : fmt(tags(x))}`); if (x.ok !== true) bad.push(`ร้านอื่น ${fmt(x).slice(0, 100)}`);
    const REF_N = `VREF-N-${STAMP}`.toUpperCase(); const n1 = await vPay(B("vn1"), REF_N), n2 = await vPay(B("vn2"), REF_N), n3 = await vPay(B("vn2"), REF_A);
    obs.push(`รอบปกติ เลขซ้ำ ${fmt([n1.ok, n2.ok === true ? "รับ" : tags(n2), n3.ok === true ? "รับ" : tags(n3)])}`);
    // ORACLE-EDIT OQ126 ▸ มติเจ้าของ: กฎ V1 ขยายไปรอบปกติ (พนักงาน · กลุ่มโอน) ⇒ vn1 รับ · vn2 เลขซ้ำ / เลข A ⇒ REFERENCE_ALREADY_USED (เดิมตรึง "รับทั้งสาม") ◂
    if (n1.ok !== true || !refUsed(n2) || !refUsed(n3)) bad.push(`รอบปกติ (OQ126 ต้องรับ/ปฏิเสธ/ปฏิเสธ) ${fmt([tags(n1), tags(n2), tags(n3)])}`);
    // ORACLE-EDIT OQ126 ▸ เงื่อนไขไม่ผูก shopCancelled อย่างเดียวแล้ว: ตรวจว่ายังมี shopCancelled เป็นกิ่งหนึ่งของกฎ + กิ่ง STAFF·BANK (เดิมตรึง `if (shopCancelled && … referenceUsedOf`) ◂
    const pd = stripComments(read(MOD + "money.ts")); if (!/const refRule = shopCancelled \|\| \(c\.actor\.kind === "STAFF" && tenderGroupOf\(v\.tender\) === "BANK"\);\s*if \(refRule && [^\n]*referenceUsedOf\([^\n]*REFERENCE_ALREADY_USED/.test(pd)) bad.push("money.ts: เงื่อนไข V1/OQ126 ไม่ตรง");
    // ORACLE-EDIT OQ126 ▸ มติผู้คุม m1: ข้อความ payRefUsed บอกว่านับทั้งร้าน (รวมเงินหลังหมดเวลา) + ทำอะไรต่อ (เดิม "เลขอ้างอิงนี้ถูกบันทึกแล้ว" / "This transfer reference has already been recorded") ◂
    for (const [L, want] of [["th", "เลขอ้างอิงนี้ถูกบันทึกในร้านแล้ว (รวมเงินที่รับหลังหมดเวลา) — ตรวจว่าเป็นการโอนครั้งเดียวกันหรือไม่"], ["en", "This transfer reference is already recorded in this shop (including late payments) — check whether it is the same transfer"]] as const) if ((L === "th" ? fth : fen)["depCancel.payRefUsed"] !== want) bad.push(`payRefUsed ${L}`);
    if (!/REFERENCE_ALREADY_USED["'][^\n]*depCancel\.payRefUsed/.test(stripComments(read("src/components/trips/BookingDialogs.tsx")))) bad.push("กล่องรับเงินไม่แสดง payRefUsed เมื่อ REFERENCE_ALREADY_USED");
    console.log(`    ℹ️ V1: ${obs.join(" · ")}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("V1-2", "[บริการจริง · ยิงพร้อมกัน] V1: สองการบันทึกพร้อมกัน (คนละคีย์ · เลขอ้างอิงเดียวกัน · คนละธุรกรรม/การเชื่อมต่อ) — 5 รอบบนการจองเดียวกัน (vc0–vc4) + 3 รอบข้ามการจอง (vd0/vd1 · vd2/vd3 · vd4/vd5) ⇒ ทุกรอบรับ 1 ปฏิเสธ 1 (REFERENCE_ALREADY_USED) · เงินเข้าเท่าหนึ่งรายการ · ใบรับใหม่ 1 ใบ · คำขอเปิด 1 ใบต่อการจอง ยอด = paid − refunded (สะท้อนการรับครั้งเดียว) · ฝั่งที่ถูกปฏิเสธ (ข้ามการจอง) คำขอเดิมยัง APPROVED · ค่าคงที่เงิน", async () => {
    needFx("VR"); const bad: string[] = []; const tally: string[] = [];
    for (let i = 0; i < V_C.length; i++) {
      const b = B(V_C[i] ?? ""); const ref = `VREF-C${i}-${STAMP}`.toUpperCase(); const p0 = num((await bk(b.id)).paidSatang), e0 = (await evs(b.id, "RECEIVED")).length;
      const rs = await withTimeout(Promise.all([vPay(b, ref), vPay(b, ref)]), 60_000, "พร้อมกัน"); const okN = rs.filter((r) => r.ok === true).length, refN = rs.filter(refUsed).length;
      const after = await bk(b.id); const op = (await reqs(b.id)).filter((r) => OPEN_REQ.includes(String(r.status)));
      tally.push(`${b.key} ${okN}/${refN}`);
      if (okN !== 1 || refN !== 1) bad.push(`${b.key}: รับ ${okN} ปฏิเสธ ${refN} ${fmt(rs.map((r) => tags(r)))}`);
      if (num(after.paidSatang) - p0 !== 10_000 || (await evs(b.id, "RECEIVED")).length - e0 !== 1) bad.push(`${b.key}: เงิน +${num(after.paidSatang) - p0} ใบรับ +${(await evs(b.id, "RECEIVED")).length - e0}`);
      if (op.length !== 1 || num(op[0]?.amountSatang) !== num(after.paidSatang) - num(after.refundedSatang)) bad.push(`${b.key}: คำขอเปิด ${fmt(op.map((r) => [r.status, r.amountSatang]))}`);
      const mi = await moneyInv(b.id); if (mi.length) bad.push(`${b.key}: ${mi.join(",")}`);
    }
    for (let i = 0; i < V_D.length; i += 2) {
      const bA = B(V_D[i] ?? ""), bB = B(V_D[i + 1] ?? ""); const ref = `VREF-D${i}-${STAMP}`.toUpperCase(); const pA = num((await bk(bA.id)).paidSatang), pB = num((await bk(bB.id)).paidSatang);
      const [ra, rb] = await withTimeout(Promise.all([vPay(bA, ref), vPay(bB, ref)]), 60_000, "พร้อมกันข้ามการจอง"); const okN = [ra, rb].filter((r) => r.ok === true).length, refN = [ra, rb].filter(refUsed).length;
      tally.push(`${bA.key}+${bB.key} ${okN}/${refN}`); if (okN !== 1 || refN !== 1) bad.push(`${bA.key}/${bB.key}: รับ ${okN} ปฏิเสธ ${refN}`);
      const win = ra.ok === true ? bA : bB, lose = ra.ok === true ? bB : bA; const dW = num((await bk(win.id)).paidSatang) - (win === bA ? pA : pB), dL = num((await bk(lose.id)).paidSatang) - (lose === bA ? pA : pB);
      if (dW !== 10_000 || dL !== 0) bad.push(`${bA.key}/${bB.key}: เงิน ${dW}/${dL}`); if ((await reqRow(REQ[lose.key] ?? "")).status !== "APPROVED") bad.push(`${lose.key}: คำขอเดิมถูกแตะ`);
    }
    console.log(`    ℹ️ V1 พร้อมกัน (รับ/ปฏิเสธ): ${tally.join(" · ")}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("V2-1", "[บริการจริง + hook จริง] V2: ผู้แพ้ของปุ่มถอนเพื่อย้าย (withdrawTripRefundAction ของคำขอที่ถอนแล้ว kW) และปุ่มบันทึกโอนคืน (executeTripRefund ของคำขอที่ DONE แล้ว kD) — ผลจริงเข้า noteOf/useRunner ของ DepartureCancel.tsx ภายใต้ NoteSink (ตัวรับจำลองแทน BookingCancelChoice) ⇒ ตัวรับได้ depCancel.lost.STATE_CONFLICT + refresh ≥ 1 + error ของปุ่มเป็น null (ข้อความอยู่ที่ส่วนรอบยกเลิก) · BookingCancelChoice ถือข้อความใน state ของตัวเองและเรนเดอร์ trips-bk-depcancel-note (อยู่รอด router.refresh) · ข้อความ th/en ของ lost.STATE_CONFLICT · ตัวควบคุม: ไม่มี NoteSink ⇒ ข้อความอยู่ที่ปุ่ม (error ไม่ null หลัง run ไม่ตรวจได้ · ตรวจว่า sink ถูกเรียกเฉพาะใน Provider)", async () => {
    needFx("KP"); const s = shop("KP"); const bad: string[] = [];
    const LX = (() => { try { return asRec(asRec(realReq(QC_DC_FILE))?.__qcT16bLost); } catch { return null; } })();
    need2(LX && typeof LX.noteOf === "function" && LX.NoteSink && typeof LX.useRunner === "function", "DepartureCancel.tsx ไม่มี noteOf/NoteSink (ดึงไม่ได้)");
    const w = await actWithdraw(s.owner, s, { requestId: REQ.kW, reason: WITHDRAW_REASON, idempotencyKey: `wd${hex(6)}` });
    const x = await execute(B("kD"), REQ.kD, T_K);
    console.log(`    ℹ️ ผู้แพ้จริง: ถอนซ้ำ ${fmt([w.ok, w.code, asRec(w.details)?.reason ?? null])} · บันทึกโอนซ้ำ ${fmt([x.ok, x.code, asRec(x.details)?.reason ?? null])}`);
    let refresh = 0; const got: (string | null)[] = []; const router = { push() {}, replace() {}, refresh() { refresh++; }, back() {}, forward() {}, prefetch() {} };
    let R = null as Rec | null; const Probe = () => { R = asRec((LX?.useRunner as AnyFn)("FAILED")); return null; };
    const ce = RX?.react.createElement as AnyFn;
    (RX?.rds.renderToStaticMarkup as AnyFn)(ce(asRec(RX?.arc.AppRouterContext)?.Provider, { value: router }, ce(RX?.intl.NextIntlClientProvider, { locale: "th", messages: { trips: th }, timeZone: "Asia/Bangkok" }, ce(asRec(LX?.NoteSink)?.Provider, { value: (k: string | null) => { got.push(k); } }, ce(Probe, {})))));
    const RR = R as Rec | null; ok(RR && typeof RR.run === "function", "useRunner ไม่มี run");
    for (const [n, r] of [["ถอนเพื่อย้ายที่แพ้", w], ["บันทึกโอนคืนที่แพ้", x]] as const) {
      if (r.ok !== false) { bad.push(`${n}: ไม่ใช่ความล้ม`); continue; }
      const nk = (LX?.noteOf as AnyFn)(r); if (nk !== "depCancel.lost.STATE_CONFLICT") bad.push(`${n}: noteOf ${fmt(nk)} (ผล ${fmt([r.code, asRec(r.details)?.reason ?? null])})`);
      got.length = 0; refresh = 0; await ((RR as Rec).run as AnyFn)(async () => r);
      if (got[got.length - 1] !== "depCancel.lost.STATE_CONFLICT") bad.push(`${n}: ส่วนรอบยกเลิกได้ ${fmt(got)}`); if (refresh < 1) bad.push(`${n}: ไม่ refresh`);
    }
    const dc = stripComments(read("src/components/trips/DepartureCancel.tsx")); const bc = fnBody(dc, "BookingCancelChoice");
    if (!/useState<[^>]*>\(null\)/.test(bc) || !/NoteSink\.Provider\s+value=\{setNote\}/.test(bc) || !/data-testid="trips-bk-depcancel-note"/.test(bc)) bad.push("BookingCancelChoice ไม่ถือข้อความใน state / ไม่เรนเดอร์ trips-bk-depcancel-note");
    if (!/error:\s*note\s*\?\s*\(sink\s*\?\s*null/.test(dc)) bad.push("ปุ่มใน Provider ยังแสดงข้อความซ้ำ");
    for (const [L, want] of [["th", "รายการนี้เปลี่ยนไปแล้ว กำลังโหลดข้อมูลล่าสุด"], ["en", "This has changed. Loading the latest"]] as const) if (icu(L, "depCancel.lost.STATE_CONFLICT") !== want) bad.push(`lost.STATE_CONFLICT ${L}`);
    need2(bad.length === 0, bad.join(" · "));
  });
  groupLine("V1"); groupLine("V2");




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
    await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE ANY($1::text[])`, [[...tenantIds.map((t) => `trips:%:${t}:%`), ...[...new Set(usedClientKeys)].map((k) => `trips:%:none:${k}`)]]).catch(() => undefined); // ORACLE T1.6b2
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
console.log(`\n===== QC TRIPS T1.6b (b1 งาน · ถอนเพื่อย้าย · การ์ด/ลิ้นชัก + b2 หน้าลูกค้า · J · K) =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} (ยังไม่สร้าง ${notBuiltIds.length} · อื่น ${broken.length}) · หลังลบ: ${cleanupReport}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), notBuilt: notBuiltIds, broken, groups, cleanup: cleanupReport })}`);
process.exit(exitCode);
