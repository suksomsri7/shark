// QC — TRIPS T1.5a2 · ปิดทริป + เงิน (ดูตัวอย่าง → ยืนยันด้วย planHash · สรุปไม่มา · แก้ไม่มา · ปิดรายการตกค้าง · งานอัตโนมัติ · แถวรับรู้รายได้
//   · รับเงินค้างหลังเดินทาง · คอมฯ PENDING → EARNED/VOID · event trips.booking.travelled) 🔴 เงิน · ระดับเต็ม
// oracle ของผู้เขียนข้อสอบ รอบ 0 (เขียนก่อนมีโค้ด) — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้เขียนข้อสอบ/ผู้คุม)
// ใบสั่ง: ledger/trips-briefs/T1.5.md §3 §7 §9 + "มติผู้คุม รอบ 1" (ชนะตัวใบ) + scratchpad/t1.5/review-brief-money.md (B1 B2 M1–M8 MINOR 1–14 · ข้อความมติรายข้อ = สัญญา)
//   + A1.5 (A21 A23) · A1.6 (ใบแจ้งยอด) · A1.8 (L4 effectiveLinkCommission · PAYOUT ไม่ลงสมุด) · CC :496 (ลำดับล็อก)
//
// กลุ่ม: PC ตัวควบคุม · P0 ของเดิมไม่เปลี่ยนทุกสตางค์ (เขียวตั้งแต่รอบ 0) · EX เลขคิดมือ §7 + 4ง + VAT 4 แบบ · ID idempotency/ชนกัน · NS ไม่มา/แก้ไม่มา
//   RF คำขอคืนเงินกั้น · LT ขายหลังปิด · AU งานอัตโนมัติ · PY รับเงินหลังเดินทาง · AR ลูกหนี้หลังเดินทาง · CM ค่าคอมฯ · EV event · PM สิทธิ์
//   LK ลำดับล็อก (ยิงพร้อมกันจริง) · NA ไม่มีบัญชี V2/จ่าย/WHT · TD tender NONE · Z ปิดท้าย
//   RV (ORACLE-EDIT T1.5a2 รอบตรวจซ้ำ): มติรอบ 4 ข้อ 1/5/6 · MN-10 · MJ-1 × a2 · เงินหลังปิด · ตัวอ่านเงินไม่นับแถวรับรู้/RETAINED · HOLD กลายเป็นขาย · migration t15b · ตัวเขียนคอมฯ
//   + ORACLE-EDIT ฟิกซ์เจอร์ EX-1 (ค่าอุทยานเด็ก) · EX-4 (balanceDueDaysBefore) · EV-1 (ตรวจทะเบียนจากค่าจริง) · V2 ยกเว้นการจองที่ข้อสอบทำ snapshot เสียเอง
//   ของยังไม่มี ⇒ ทุกข้อของกลุ่มแดง "ยังไม่สร้าง (not built)" · PC/P0/-X ล้ม ⇒ broken · ผลรอบ 0 ที่ถูก: PC + P0 (+ TD-1/TD-2) เขียว · ที่เหลือยังไม่สร้าง · พัง 0
//
// ═══ สัญญาชื่อ (ใบไม่ได้ตั้งรูปเรียก ⇒ ผู้เขียนข้อสอบตั้ง · ผู้คุมประสานกับชุด a1) ═══
//  a2 (`src/lib/modules/trips/close.ts` · ส่งออกผ่าน facade `@/lib/modules/trips` ด้วย) — รูปเรียกแบบ cancelDepartureWithBookings (TripCtx + opts.now):
//   previewTripClose({tenantId, actorUserId}, {unitId, departureId, allTravelled?}, {now}) → {ok:true, value:{planHash:string, ...}} (รายการ HOLD/PENDING "ยังไม่จบ" อยู่ใน value)
//   closeTrip({tenantId, actorUserId}, {unitId, departureId, planHash, idempotencyKey, confirmNoShow: true, allTravelled?, confirmEarly?, notes?}, {now})
//       (ชื่อช่อง confirmNoShow/confirmEarly ตาม design-trips/12b-guide.md §5 ที่มติรอบ 3 รับ) · value.planHash ของ preview + value.hasCheckinEvents
//       → {ok:true, value:{replayed:boolean, ...}} · ปฏิเสธ = {ok:false, code, details:{reason}} — ข้อสอบตรวจ "ชื่อ" ที่ code หรือ details.reason:
//       PLAN_CHANGED · OPEN_REFUND · ALREADY_CLOSED · BEFORE_START · CANCELLED · BEFORE_END (ไม่ส่ง confirmEarly ก่อน endsAt) · FORBIDDEN/NOT_FOUND
//       (รับชื่อเดิมของร่างนี้ด้วย: NOT_STARTED · DEPARTURE_CANCELLED · BEFORE_END_ACK)
//   confirmNoShowFix({tenantId, actorUserId}, {unitId, bookingId, idempotencyKey}, {now})   (เกินช่วง ⇒ FIX_WINDOW_PASSED)
//   closeLateBooking({tenantId, actorUserId}, {unitId, bookingId, outcome:"TRAVELLED"|"NO_SHOW", idempotencyKey}, {now})   (รอบยังไม่ปิด ⇒ NOT_CLOSED)
//   listTripsAwaitingClose({tenantId, actorUserId}, {unitId}, {now}) (ชื่อตาม 12b-guide §5) → {ok:true, value:{items:[{departureId, reason(s)…, bookingIds?}]}}
//       ข้อสอบหาแถวของรอบด้วย departureId แล้วจับเหตุแบบไม่สนตัวพิมพ์: /partial/ · /overdue/ · /late.?sale/ (ตามป้าย data-reason ของภาพ 12b)
//   closeLateBooking NO_SHOW คืน value.noShowFixUntil ของการจองนั้น (D8)
//   runTripAutoClose(now: Date, {tenantIds?, signal?, deadline?}) ใน trips/jobs.ts (+ facade) · ลงทะเบียน minute-jobs ชื่อ "trips.autoClose" everyMinutes 60
//   แถวปิด «TripDepartureClose»: departureId closedAt closedByKind closedById planHash travelledCount noShowCount noShowFixUntil (M2)
//   คีย์แถวเงิน: `trips-rev:<bookingId>` · `trips-ns:<bookingId>:<receivedEventId>` · `trips-ns:<bookingId>:agent` (M3) · AgentCommission.earnedSatang/earnedVatSatang (M5)
//  a1 (ข้อสอบนี้เรียกเพื่อทำฟิกซ์เจอร์เท่านั้น · ตรงกับ SN-3/SN-4 ของ qc-trips-t1.5a1): recordCheckinEvents(SellCtx STAFF, {departureId, events:[{bookingId, kind:"CHECKIN", paxCount, deviceId, epoch, eventKey}]})
//   ใน trips/ops.ts (+ facade) · ถ้าบริการไม่มี/ตอบไม่ตรง แต่ตาราง a1 มีแล้ว ⇒ ฟิกซ์เจอร์ SQL (ประกาศ): INSERT TripCheckinEvent + UPDATE checkedInPax (ข้อแข่ง B2/M7 ต้องใช้บริการจริงเท่านั้น)
// 🔴 ฟิกซ์เจอร์ SQL ที่ประกาศ: TripHold ของเอเจนซี่ (แบบ qc-trips-a1.8a PC-6) · สถานะคำขอคืน FAILED · แถว AgentCommission ที่ตั้ง VOID/EARNED/earnedAt ไว้ก่อน (CM-9/CM-10)
//   · แถว PAYOUT ไม่มี linkId (MINOR 13) · ไม่มีการตั้งสถานะ TRAVELLED/NO_SHOW ด้วย SQL (ต้องมาจากบริการของใบเท่านั้น)
// 🔴 นาฬิกา: ทุกบริการรับ now ที่ส่งเข้า (จอง ณ TRIPS_AS_OF 2026-11-12 18:00 · รอบ มี.ค. 2027) · ไม่พึ่งนาฬิกาจริง
// 🔴 ร้านชั่วคราว slug `trips-t15a2-*` ลบใน finally + กวาดค้างตอนเริ่ม · ห้ามยิงเครือข่ายออก (fetch ถูกดัก) · ไม่มีข้อเทียบ diff ขอบเขตแบบแข็ง
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-t1.5a2.mts   (ห้าม timeout ครอบ · ห้าม kill กลางคัน)
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { PRODUCT_RACHA, TRIPS_AS_OF } from "./trips-fixture.mjs";

const LABEL = "qc-trips-t1.5a2";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;

// ═══════════════ ดักเครือข่ายออก ═══════════════
const REAL_FETCH = globalThis.fetch;
const BLOCKED: string[] = [];
globalThis.fetch = (async (input: unknown, init?: unknown): Promise<Response> => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : String((input as { url?: unknown })?.url ?? "");
  let host = ""; try { host = new URL(url).hostname; } catch { /* */ }
  if (host === "127.0.0.1" || host === "localhost" || host.endsWith(".neon.tech")) return REAL_FETCH(input as RequestInfo, init as RequestInit);
  BLOCKED.push(host.slice(0, 80));
  return new Response(JSON.stringify({ message: "blocked by qc" }), { status: 503, headers: { "content-type": "application/json" } });
}) as typeof fetch;

// ═══════════════ harness (แบบ qc-trips-a1.8a + โหมด "ยังไม่สร้าง" ทั้งกลุ่ม) ═══════════════
type Res = "PASS" | "FAIL" | "SKIP";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
const NB = "ยังไม่สร้าง (not built)";
const INFO: string[] = [];
const UNHANDLED: string[] = [];
process.on("unhandledRejection", (e) => { UNHANDLED.push(`unhandledRejection: ${e instanceof Error ? e.message : String(e)}`.slice(0, 240)); });
process.on("uncaughtException", (e) => { UNHANDLED.push(`uncaughtException: ${e instanceof Error ? e.message : String(e)}`.slice(0, 240)); });
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 280);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x)) ?? String(v)).slice(0, 360); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const nb = (cond: unknown, what: string): void => { if (!cond) throw new AssertFail(`${NB}: ${what}`); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${res !== "PASS" && why ? ` — ${why}` : ""}`);
};
const tick = () => new Promise((r) => setImmediate(r));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let INV_TIDS: string[] = [];
let invGuard: ((tids: string[]) => Promise<string[]>) | null = null;
let GATE: string | null = null; // ≠ null ⇒ กลุ่มนี้ยังไม่สร้าง: ทุก st แดง NB โดยไม่รัน
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  if (GATE !== null) { record(id, name, "FAIL", `${NB}: ${GATE}`); return; }
  let base: Set<string> | null = null;
  if (invGuard && INV_TIDS.length) { try { base = new Set(await invGuard(INV_TIDS)); } catch { base = null; } }
  if (base?.size) INFO.push(`${id}: ค่าคงที่ผิดค้างจากข้อก่อน ${base.size} รายการ (ไม่นับในข้อนี้) ${[...base].slice(0, 3).join(" · ")}`);
  const u0 = UNHANDLED.length;
  try {
    await fn();
    await tick(); await tick();
    if (UNHANDLED.length > u0) throw new AssertFail(`มี promise ล้มที่ไม่มีใครจับระหว่างข้อนี้: ${UNHANDLED.slice(u0, u0 + 2).join(" | ")}`);
    const b0 = base, g0 = invGuard;
    if (b0 && g0) { const left = (await g0(INV_TIDS)).filter((v) => !b0.has(v)); if (left.length) throw new AssertFail(`ข้อนี้ทิ้งค่าคงที่ผิดไว้: ${fmt(left.slice(0, 4))}`); }
    record(id, name, "PASS", "");
  } catch (e) { record(id, name, "FAIL", e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`); }
};
/** กลุ่ม: need() คืนข้อความ = ยังไม่สร้าง ⇒ ทุกข้อในกลุ่มแดง NB (ไม่รันตัวข้อ) */
const group = async (g: string, title: string, need: () => Promise<string | null> | string | null, body: () => Promise<void>) => {
  console.log(`\n── ${g}: ${title} ──`);
  let miss: string | null = null;
  try { miss = await need(); } catch (e) { miss = errMsg(e); }
  GATE = miss;
  try { await body(); } catch (e) { if (GATE === null) record(`${g}-X`, "กลุ่มล้มกลางทาง", "FAIL", errMsg(e)); }
  GATE = null;
};
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `t15a2qc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-t15a2-";
const EMAIL_PREFIX = "trips-t15a2-";
const IDN_MARK = "t15a2qc";
const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
const key = (p = "k") => `qcT15a2${p}${hex(6)}`;
const sha256hex = (s: string) => createHash("sha256").update(s).digest("hex");
const isDeadlock = (r: Rec) => /40P01|deadlock|P2034/i.test(`${String(r.e ?? "")} ${String(r.pg ?? "")} ${String(r.message ?? "")} ${String(r.code ?? "")}`);
const num = (v: unknown) => (typeof v === "bigint" ? Number(v) : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : v);
const N = (v: unknown) => Number(num(v));
/** ปัดครึ่งขึ้น a×b/c (สตางค์ · ตัวช่วยของข้อสอบ — ตรวจใน PC-2) */
const mulDivHalfUp = (a: number, b: number, c: number) => { const n = BigInt(a) * BigInt(b); const d = BigInt(c); const q0 = n / d, r0 = n % d; return Number(r0 * BigInt(2) >= d ? q0 + BigInt(1) : q0); };
const vatIn = (gross: number) => mulDivHalfUp(gross, 7, 107);
const withTimer = async <T,>(p: Promise<T>, ms: number, what: string): Promise<T> => {
  let t: NodeJS.Timeout | undefined;
  try { return await Promise.race([p, new Promise<never>((_, rej) => { t = setTimeout(() => rej(new AssertFail(`${what}: ค้างเกิน ${ms / 1000} วินาที`)), ms); })]); }
  finally { if (t) clearTimeout(t); }
};

// ═══════════════ สเปก: เลขคิดมือ (คิดซ้ำทีละสตางค์ · ตรวจใน PC-2) ═══════════════
const ADULT = PRODUCT_RACHA.adultSatang, CHILD = PRODUCT_RACHA.childSatang, PARK_ADULT = PRODUCT_RACHA.parkAdultSatang, PARK_CHILD = PRODUCT_RACHA.parkChildSatang;
const EXT50 = 50_000; // รายการเสริม VAT7 ของกรณี 1 (995,000 − 945,000)
const CAMERA = 100_000;
const HAND = {
  /** 1 ตรง จ่ายครบ (H.2 TR-6911-0142): 2 ผู้ใหญ่ + 1 เด็ก + เสริม 50,000 · เก็บแทน 2×60,000 + 30,000 */
  E1: { payable: 1_145_000, vatable: 995_000, pt: 150_000, vat: 65_093, base: 929_907 },
  /** 2 เอเจนซี่เครดิต PTD (NETTED · ไม่จด VAT) 2 ผู้ใหญ่ */
  E2: { rev: 700_000, vat: 45_794, C: 105_000, Vc: 0, remit: 718_150 },
  /** 3 ลิงก์ ลดจากคอมฯ 5% (35,000) */
  E3: { payable: 785_000, rev: 665_000, vat: 43_505, C: 70_000, pt: 120_000 },
  /** 4ก มาบางคน + ค้างจ่าย: 3 ผู้ใหญ่ · มัดจำ 30% TRIP_ONLY */
  E4a: { payable: 1_230_000, rev: 1_050_000, vat: 68_692, dep: 315_000, bal: 915_000 },
  /** 4ข ไม่มาทั้งการจอง ตรง 2 ผู้ใหญ่ จ่ายครบ */
  E4b: { payable: 820_000, ret: 700_000, vat: 45_794 },
  /** 4ค ลิงก์ไม่มา */
  E4c: { ret: 665_000, vat: 43_505, earned: 70_000 },
  /** 4ง (M3) เอเจนซี่เครดิตไม่มา */
  E4d: { ret: 700_000, vat: 45_794, earned: 105_000 },
  /** VAT 4 แบบ (M1): ไม่จด · ราคาไม่รวม VAT · ที่นั่งยกเว้น + กล้อง VAT7 */
  VN: { rev: 700_000, vat: 0 },
  VX: { lineVat: 49_000, rev: 749_000, vat: 49_000, payable: 869_000 },
  VE: { rev: 800_000, vat: 6_542, payable: 920_000 },
  /** คอมฯ ของการจองที่ยกเลิก (NO_CLAWBACK · คืน 50%) */
  CX50: { Cr: 52_500, earned: 52_500 },
};
const NOW = new Date(TRIPS_AS_OF);
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const bkkYmd = (d: Date) => new Date(d.getTime() + 7 * HOUR).toISOString().slice(0, 10);
const X19H = 48;

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 30 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => {
  for (let i = 0; ; i++) {
    try { return (await pool.query<T>(sql, params)).rows; } catch (e) { if (i < 2 && /ECONNRESET|terminat|Connection terminated/i.test(errMsg(e))) { await sleep(1500); continue; } throw e; }
  }
};
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string, fresh = false) => { if (fresh || !colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [t])); return colCache.get(t) ?? []; };
const hasCol = async (t: string, c: string, fresh = false) => (await cols(t, fresh)).some((x) => x.column_name === c);
const hasTable = async (t: string) => (await cols(t, true)).length > 0;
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
/** คำสั่งทีละตัวใน tx เดียว (savepoint) → "<code>:<constraint>" ("" = ผ่าน) · ROLLBACK ทั้งหมด */
async function codesC(steps: (string | [string, unknown[]])[]): Promise<string[]> {
  return pgTx(async (c) => {
    const out: string[] = [];
    for (const s of steps) {
      await c.query("SAVEPOINT s");
      try { if (typeof s === "string") await c.query(s); else await c.query(s[0], s[1]); out.push(""); await c.query("RELEASE SAVEPOINT s"); }
      catch (e) { out.push(`${pgCode(e) || errMsg(e)}:${String(R(e).constraint ?? "")}`); await c.query("ROLLBACK TO SAVEPOINT s"); }
    }
    return out;
  });
}
let TENANT_TABLES: string[] = [];
async function loadTenantTables() {
  TENANT_TABLES = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE' ORDER BY c.table_name`)).map((r) => r.t);
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  await loadTenantTables();
  try { await pgTx(async (c) => { await c.query(`SET LOCAL shark.ledger_purge = 'on'`); await c.query(`DELETE FROM "AgentLedgerEntry" WHERE "tenantId" = ANY($1::text[]) OR "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); }, true); } catch (e) { console.log(`  ⚠️ ลบสมุดทดสอบ: ${errMsg(e)}`); }
  try { await pool.query(`DELETE FROM "AgentBalance" WHERE "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); } catch { /* */ }
  try { for (const t of tids) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`trips:%:${t}:%`]); } catch { /* ถัง */ }
  let pending = TENANT_TABLES.filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } } try { await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); } catch (e) { console.log(`  ⚠️ ลบผู้ใช้: ${errMsg(e)}`); } }
  try { await pool.query(`DELETE FROM "AgentUser" WHERE "identityId" IN (SELECT id FROM "AgentIdentity" WHERE "displayName" LIKE $1)`, [`${IDN_MARK}%`]); } catch { /* */ }
  try { await pool.query(`DELETE FROM "AgentIdentity" WHERE "displayName" LIKE $1`, [`${IDN_MARK}%`]); } catch (e) { console.log(`  ⚠️ ลบตัวตนเอเจนซี่: ${errMsg(e)}`); }
}
/** ลายนิ้วมือทุกตารางที่มี tenantId (จำนวนแถว + updatedAt ล่าสุด) */
async function fingerprint(tids: string[]): Promise<Record<string, string>> {
  await loadTenantTables();
  const out: Record<string, string> = {};
  for (const t of TENANT_TABLES) {
    const upd = await hasCol(t, "updatedAt");
    try { const r = await q<{ v: string }>(`SELECT count(*)::text || '|' || coalesce(${upd ? `max("updatedAt")::text` : "''"}, '') AS v FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); out[t] = r[0]?.v ?? ""; } catch { /* */ }
  }
  return out;
}
const fpDiff = (a: Record<string, string>, b: Record<string, string>) => Object.keys({ ...a, ...b }).filter((k) => a[k] !== b[k]);

// ═══════════════ ค่าคงที่ของใบ (ตรวจก่อน/หลังทุกข้อ · แต่ละส่วนรันแยก — ตาราง/คอลัมน์ของใบยังไม่มี ⇒ ข้ามส่วนนั้น) ═══════════════
// V1 แถว REVENUE_RECOGNISED: tender NONE · UNPOSTED · เก็บแทน 0 · ไม่มีเอกสารบัญชี · คีย์ trips-rev:<bookingId> · การจอง TRAVELLED
// V2 การจอง TRAVELLED ⇒ accountingState RECOGNISED + แถวรับรู้ 1 แถวพอดี · V3 แถว trips-ns: ⇒ การจอง NO_SHOW ∧ RECOGNISED
// V4 คอมฯ EARNED ⇒ earnedSatang/earnedAt ไม่ว่าง · 0 ≤ earned ≤ C · 0 ≤ earnedVat ≤ vat (M5) · V5 NO_SHOW ⇒ checkedInPax = 0 (B2)
// V7 event trips.booking.travelled ≤ 1 ต่อการจอง · V8 TRAVELLED/NO_SHOW ต้องมีแถวปิดของรอบ · V9 แถวปิด noShowFixUntil = closedAt + 48 ชม.
const INV_PARTS: string[] = [
  `SELECT 'V1 '||e.id AS v FROM "TripMoneyEvent" e JOIN "TripBooking" b ON b.id = e."bookingId" WHERE e."tenantId" = ANY($1::text[]) AND e.kind = 'REVENUE_RECOGNISED' AND (e.tender <> 'NONE' OR e."postingStatus" <> 'UNPOSTED' OR e."passThroughSatang" <> 0 OR e."accountDocId" IS NOT NULL OR e."accountEntryId" IS NOT NULL OR e."idempotencyKey" <> 'trips-rev:'||e."bookingId" OR b.status <> 'TRAVELLED')`,
  `SELECT 'V2 '||b.id AS v FROM "TripBooking" b WHERE b."tenantId" = ANY($1::text[]) AND b.status = 'TRAVELLED' /*V2X*/ AND (b."accountingState" <> 'RECOGNISED' OR (SELECT count(*) FROM "TripMoneyEvent" e WHERE e."bookingId" = b.id AND e.kind = 'REVENUE_RECOGNISED') <> 1)`,
  `SELECT 'V3 '||e.id AS v FROM "TripMoneyEvent" e JOIN "TripBooking" b ON b.id = e."bookingId" WHERE e."tenantId" = ANY($1::text[]) AND e."idempotencyKey" LIKE 'trips-ns:%' AND (e.kind <> 'RETAINED' OR b.status <> 'NO_SHOW' OR b."accountingState" <> 'RECOGNISED' OR e."postingStatus" <> 'UNPOSTED' OR e."accountDocId" IS NOT NULL)`,
  `SELECT 'V4 '||c.id AS v FROM "AgentCommission" c WHERE c."tenantId" = ANY($1::text[]) AND c.status = 'EARNED' AND (c."earnedSatang" IS NULL OR c."earnedAt" IS NULL OR c."earnedSatang" < 0 OR c."earnedSatang" > c."commissionSatang" OR c."earnedVatSatang" IS NULL OR c."earnedVatSatang" < 0 OR c."earnedVatSatang" > c."vatSatang")`,
  `SELECT 'V5 '||b.id AS v FROM "TripBooking" b WHERE b."tenantId" = ANY($1::text[]) AND b.status = 'NO_SHOW' AND b."checkedInPax" >= 1`,
  `SELECT 'V7 '||x.k AS v FROM (SELECT payload->>'bookingId' AS k FROM "OutboxEvent" WHERE "tenantId" = ANY($1::text[]) AND type = 'trips.booking.travelled' GROUP BY 1 HAVING count(*) > 1) x`,
  `SELECT 'V8 '||b.id AS v FROM "TripBooking" b WHERE b."tenantId" = ANY($1::text[]) AND b.status IN ('TRAVELLED', 'NO_SHOW') AND NOT EXISTS (SELECT 1 FROM "TripDepartureClose" c WHERE c."departureId" = b."departureId")`,
  `SELECT 'V9 '||c.id AS v FROM "TripDepartureClose" c WHERE c."tenantId" = ANY($1::text[]) AND c."noShowFixUntil" <> c."closedAt" + interval '${X19H} hours'`,
];
/** ORACLE-EDIT T1.5a2 (รอบตรวจซ้ำ · มติรอบ 4 ข้อ 5): การจองที่ข้อสอบทำ snapshot ราคาเสียเอง (RV-3/RV-4) — มติให้ "ปิดสถานะตามปกติ" แต่ใบไม่ได้บอกว่าแถวรับรู้ต้องมีไหม (คิดยอดไม่ได้)
 *  ⇒ ยกเว้นเฉพาะ id เหล่านี้จาก V2 (ส่วน "แถวรับรู้ 1 แถวพอดี" · จุดกำกวมรายงานผู้คุม) · V1/V3–V9 ยังครอบ */
const V2_EXEMPT: string[] = [];
async function invRun(tids: string[], client: pg.Pool | pg.PoolClient = pool, parts0 = INV_PARTS): Promise<string[]> {
  const out: string[] = [];
  const ex = V2_EXEMPT.filter((x) => /^[A-Za-z0-9_-]+$/.test(x));
  const parts = parts0.map((p) => p.replace("/*V2X*/", ex.length ? `AND b.id NOT IN (${ex.map((x) => `'${x}'`).join(", ")})` : ""));
  for (const p of parts) {
    if (client === pool) { try { for (const r of (await pool.query(p + " LIMIT 50", [tids])).rows as Rec[]) out.push(String(r.v)); } catch { /* ส่วนนี้ยังไม่มีตาราง */ } }
    else { await client.query("SAVEPOINT inv"); try { for (const r of (await client.query(p + " LIMIT 50", [tids])).rows as Rec[]) out.push(String(r.v)); await client.query("RELEASE SAVEPOINT inv"); } catch { await client.query("ROLLBACK TO SAVEPOINT inv"); } }
  }
  return out;
}
invGuard = (t) => invRun(t);

const tenantIds: string[] = [];
let exitCode = 1;
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  // ── ตัวดัก unhandledRejection (positive control) ──
  const probe = `qc-t15a2-probe-${hex(3)}`;
  void Promise.reject(new Error(probe)); await tick(); await tick(); await sleep(5);
  const trapOk = UNHANDLED.some((x) => x.includes(probe));
  for (let i = UNHANDLED.length - 1; i >= 0; i--) if ((UNHANDLED[i] ?? "").includes(probe)) UNHANDLED.splice(i, 1);

  const TRI = await tryImport("@/lib/modules/trips");
  const AGI = await tryImport("@/lib/modules/agency");
  const SETI = await tryImport("@/lib/core/settings");
  const DBI = await tryImport("@/lib/core/db");
  const PUBI = await tryImport("@/lib/platform/trips-public");
  const LKM = await tryImport("@/lib/modules/agency/links");
  const ALM = await tryImport("@/lib/modules/trips/agency-link");
  const ALC = await tryImport("@/lib/modules/trips/agency-link-core");
  const CLOSE = await tryImport("@/lib/modules/trips/close");
  const OPS = await tryImport("@/lib/modules/trips/ops");
  const JOBS = await tryImport("@/lib/modules/trips/jobs");
  const fnOf = (n: string, ...mods: { mod: Rec | null }[]): AnyFn | null => { for (const m of [TRI, ...mods]) { const f = m.mod?.[n]; if (typeof f === "function") return f as AnyFn; } return null; };
  const T = (n: string): AnyFn => { const f = fnOf(n); if (!f) throw new AssertFail(`facade trips ไม่มี ${n}${TRI.err ? ` (${TRI.err.slice(0, 80)})` : ""}`); return f; };
  const AG = (n: string): AnyFn => { const f = AGI.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`facade agency ไม่มี ${n} (${AGI.err.slice(0, 80)})`); return f as AnyFn; };
  const S = (n: string): AnyFn => { const f = SETI.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`settings ไม่มี ${n}`); return f as AnyFn; };
  const P = (mod: { mod: Rec | null; err: string }, n: string): AnyFn => { const f = mod.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`ไม่มี ${n} (${mod.err.slice(0, 80)})`); return f as AnyFn; };
  /** บริการของรอบ a2 (สัญญาชื่อหัวไฟล์) — ไม่มี ⇒ ยังไม่สร้าง */
  const A2 = (n: string): AnyFn => { const f = fnOf(n, CLOSE, JOBS); if (!f) throw new AssertFail(`${NB}: ไม่มี ${n} (trips/close.ts · trips/jobs.ts · facade)`); return f; };
  const A2_FNS = ["previewTripClose", "closeTrip", "confirmNoShowFix"];
  let migA2: boolean | null = null;
  const migA2Ok = async () => { if (migA2 !== true) migA2 = (await hasCol("TripDepartureClose", "noShowFixUntil", true)) && (await hasCol("TripBooking", "checkedInPax", true)) && (await hasCol("AgentCommission", "earnedSatang", true)) && (await hasCol("AgentCommission", "earnedVatSatang", true)); return migA2; };
  /** ประตูกลุ่ม: บริการปิดทริป + migration ของใบ (แถวปิด · checkedInPax · earnedSatang/earnedVatSatang) */
  const needClose = async (extra: string[] = []): Promise<string | null> => {
    const miss = [...A2_FNS, ...extra].filter((n) => !fnOf(n, CLOSE, JOBS));
    if (miss.length) return `ไม่มี ${miss.join(", ")}`;
    if (!(await migA2Ok())) return "migration ของ T1.5 ยังไม่ลง (TripDepartureClose.noShowFixUntil · TripBooking.checkedInPax · AgentCommission.earnedSatang/earnedVatSatang)";
    return null;
  };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => {
    try { const r = await f(...a); return Array.isArray(r) ? { ok: true, value: r } : asRec(r) ?? { ok: "NONE", raw: r }; }
    catch (e) { const x = R(e); return /Abort$/.test(String(x.name ?? "")) ? { ok: false, code: x.code, details: x.details, thrown: true } : { ok: "THROW", e: errMsg(e), pg: pgCode(e) }; }
  };
  const inTx = async (tenantId: string, unitId: string, body: (tx: unknown) => Promise<unknown>): Promise<Rec> => {
    const td = DBI.mod?.tenantDb; if (typeof td !== "function") throw new AssertFail(`โหลด tenantDb ไม่ได้ (${DBI.err.slice(0, 80)})`);
    const db = R((td as AnyFn)({ tenantId, unitId })); const tr = db.$transaction as ((f: (tx: unknown) => Promise<unknown>, o?: Rec) => Promise<unknown>) | undefined;
    if (typeof tr !== "function") throw new AssertFail("tenantDb ไม่มี $transaction");
    try { const r = await tr.call(db, body, { timeout: 90_000, maxWait: 90_000 }); const rr = asRec(r); return rr && "ok" in rr ? rr : { ok: true, value: r }; }
    catch (e) { const x = e as { code?: unknown; details?: unknown; name?: unknown }; return /Abort$/.test(String(x.name ?? "")) || (typeof x.code === "string" && /^[A-Z_]+$/.test(x.code) && !/^P\d/.test(x.code)) ? { ok: false, code: x.code, details: x.details, thrown: true } : { ok: "THROW", e: errMsg(e), pg: String(x.code ?? "") }; }
  };
  const V = (r: Rec, what: string): Rec => { ok(r.ok === true, `${what}: ${fmt(r)}`); return R(r.value ?? r); };
  const reasonOf = (r: Rec) => R(r.details).reason ?? r.reason;
  /** ปฏิเสธด้วย "ชื่อ" (ที่ code หรือ details.reason) */
  const rej = (r: Rec, names: string | string[], what: string) => {
    const ns = Array.isArray(names) ? names : [names];
    ok(r.ok === false && (ns.includes(String(r.code)) || ns.includes(String(reasonOf(r)))), `${what}: ต้องปฏิเสธ ${ns.join("|")} ได้ ${fmt(r)}`);
  };

  // ═══════════════ ฟิกซ์เจอร์ ═══════════════
  // ร้าน A (X17 = null ทุกหน่วย — งานปิดเองไม่แตะ · สรุปไม่มายังทำ M8): uA จด VAT รวม VAT · uA2 หน่วยที่สอง · uN ไม่จด VAT · uX ราคาไม่รวม VAT · uE ที่นั่งยกเว้น VAT
  //   · uD มัดจำ 30% TRIP_ONLY · uP0 หน่วยของ P0 (แยกตัวเลขรายงาน)   ร้าน J (งานอัตโนมัติ X17 = 12)   ร้าน B (ข้ามร้าน)
  const tA = rid("ta"), tB = rid("tb"), tJ = rid("tj");
  const uA = rid("ua"), uA2 = rid("ua2"), uN = rid("un"), uX = rid("ux"), uE = rid("ue"), uD = rid("ud"), uP0 = rid("up"), uJ = rid("uj"), uB = rid("ub");
  const UNIT_TENANT: Record<string, string> = { [uA]: tA, [uA2]: tA, [uN]: tA, [uX]: tA, [uE]: tA, [uD]: tA, [uP0]: tA, [uJ]: tJ, [uB]: tB };
  const OWNER_OF: Record<string, string> = { [tA]: "oa", [tB]: "ob", [tJ]: "oj" };
  const USR: Record<string, string> = {}; const ACC: Record<string, string> = {}; const IDN: Record<string, string> = {};
  type Prod = { id: string; opt: string; unit: string; tenant: string; slug: string; pt: Record<string, string>; ext: string | null };
  const PRD: Record<string, Prod> = {};
  const TIER: Record<string, string> = {};
  const FX_WARN: string[] = [];
  let setupErr = "", seq = 0;
  const actorOf = (role: string, userId: string) => ({ role, unitAccess: ["*"], permissions: {}, userId });
  const mkUser = async (tenant: string, k: string, role: string, perms: Rec = {}, unitAccess: string[] = ["*"]) => {
    const u = rid(`u${k}`);
    await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${k}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${k}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    USR[k] = u; return u;
  };
  // ORACLE-EDIT T1.5a2 (รอบตรวจซ้ำ · EX-1 ข้ออ้างผู้สร้างจริง): ค่าอุทยาน PER_PAX ไม่มี paxPrices ⇒ pricing-core.ts:703 คิด totalPax × priceMinor (เด็กโดน 60,000)
  //   ⇒ ฟิกซ์เจอร์ (ไม่ใช่ค่าคาด) ต้องเป็นค่าอุทยานต่อประเภทคนตามตัวอย่างใบ §7 กรณี 1 (ผู้ใหญ่ 60,000 · เด็ก 30,000) — o.parkByPax ใส่ paxPrices (ใช้เฉพาะสินค้า H2 · สินค้าผู้ใหญ่ล้วนผลเท่าเดิม)
  const mkProd = async (k: string, tenantId: string, unitId: string, o: { ext?: { price: number; commissionable?: boolean }; parkByPax?: boolean } = {}) => {
    const id = rid(`p${k}`), opt = rid(`o${k}`), slug = `t15a2qc-${k}-${STAMP}`.toLowerCase().replace(/[^a-z0-9-]/g, "");
    await insertRow("TripProduct", { id, tenantId, unitId, slug, productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทดสอบ ${k}`, en: `Test ${k}` }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z"), updatedAt: new Date() });
    await insertRow("TripOption", { id: opt, tenantId, unitId, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม", en: "Join-in" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    const pt: Record<string, string> = {};
    for (const [i, code] of ["ADULT", "CHILD", "INFANT"].entries()) pt[code] = await insertRow("TripPaxType", { id: rid(`pt${code}`), tenantId, unitId, productId: id, code, label: JSON.stringify({ th: code, en: code }), ageMin: code === "CHILD" ? 4 : code === "ADULT" ? 12 : null, ageMax: code === "CHILD" ? 11 : code === "INFANT" ? 3 : null, countsTowardCapacity: code !== "INFANT", sortOrder: i, active: true, updatedAt: new Date() });
    await insertRow("TripExtra", { id: rid("xpark"), tenantId, unitId, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: PARK_ADULT, ...(o.parkByPax ? { paxPrices: { ADULT: PARK_ADULT, CHILD: PARK_CHILD } } : {}), currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), active: true, sortOrder: 0, updatedAt: new Date() });
    const ext = o.ext ? await insertRow("TripExtra", { id: rid("xext"), tenantId, unitId, productId: id, kind: "EQUIPMENT", basis: "PER_BOOKING", mandatory: false, priceMinor: o.ext.price, currency: "THB", commissionable: o.ext.commissionable ?? true, discountable: true, passThrough: false, taxKind: "VAT7", name: JSON.stringify({ th: "อุปกรณ์เสริม", en: "Extra" }), active: true, sortOrder: 1, updatedAt: new Date() }) : null;
    for (const [code, amt] of [["ADULT", ADULT], ["CHILD", CHILD], ["INFANT", 0]] as const) await insertRow("TripPrice", { id: rid("pr"), tenantId, unitId, productId: id, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amt, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PRD[k] = { id, opt, unit: unitId, tenant: tenantId, slug, pt, ext };
  };
  const setV = async (tenant: string, changes: Rec[]) => { const r = R(await S("setSettings")(actorOf("OWNER", USR[OWNER_OF[tenant] ?? "oa"] ?? ""), { tenantId: tenant }, changes, { ackLegalWarn: true })); ok(r.ok === true, `setSettings: ${fmt(r).slice(0, 240)}`); };
  const uSet = (u: string, k: string, value: unknown): Rec => ({ key: k, scope: "UNIT", scopeId: u, value });
  const agentSet = (acc: string, k: string, value: unknown): Rec => ({ key: k, scope: "AGENT", scopeId: acc, value });
  const capOf = (acc: string, capPct: number) => agentSet(acc, "agency.comm.discountFromCommission", { enabled: true, capPct });
  const credit = (a: string) => [agentSet(a, "agency.money.paymentMethod", "CREDIT"), agentSet(a, "agency.money.creditLimit", 2_000_000_000), agentSet(a, "agency.money.overLimitAction", "BLOCK_NEW")];
  const mkAcc = async (k: string, tenant: string, unitIds: string[], vatRegistered = false) => {
    const identityId = rid(`i${k}`); const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
    await insertRow("AgentIdentity", { id: identityId, displayName: `${IDN_MARK} ${k} ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE", updatedAt: new Date() });
    const id = rid(`acc${k}`);
    await insertRow("AgentAccount", { id, tenantId: tenant, identityId, kind: "AGENT", code: `Q${k}${hex(2)}`.toUpperCase().slice(0, 20), status: "ACTIVE", tierId: TIER[tenant] ?? null, partyId: rid("party"), unitIds, legalName: `${IDN_MARK} บจก. ${k}`, payeeType: "TH_JURISTIC", country: "TH", ...(vatRegistered ? { vatRegistered: true } : {}), approvedAt: new Date(), updatedAt: new Date() });
    await insertRow("AgentBalance", { agentAccountId: id, tenantId: tenant, updatedAt: new Date() });
    ACC[k] = id; IDN[k] = identityId; return id;
  };
  const PARK_TABLE_RATES = [{ label: "เกาะราชา", adultSatang: PARK_ADULT, childSatang: PARK_CHILD, diverSatang: null, effectiveFrom: "2026-11-01" }];
  const VAT_ON = { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 };
  try {
    await loadTenantTables();
    for (const [t, k] of [[tA, "a"], [tB, "b"], [tJ, "j"]] as const) { await insertRow("Tenant", { id: t, name: `ทดสอบ T1.5a2 ${k}`, slug: `${SLUG}${STAMP}-${k}`, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(t); }
    for (const u of Object.keys(UNIT_TENANT)) await insertRow("BusinessUnit", { id: u, tenantId: UNIT_TENANT[u], type: "TRIPS", status: "ACTIVE", name: `หน่วย ${u.slice(-5)}`, slug: `${SLUG}${u.slice(-8)}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    await mkUser(tA, "oa", "OWNER"); await mkUser(tB, "ob", "OWNER"); await mkUser(tJ, "oj", "OWNER");
    await mkUser(tA, "sc", "STAFF", { "trips.trip.close": true, "trips.booking.view": true });
    await mkUser(tA, "sf", "STAFF", { "trips.trip.close": true, "trips.booking.fix": true, "trips.booking.view": true });
    await mkUser(tA, "s0", "STAFF", { "trips.booking.view": true, "trips.ops.checkin": true });
    await mkUser(tA, "su2", "STAFF", { "trips.trip.close": true, "trips.booking.fix": true, "trips.booking.view": true }, [uA2]);
    for (const t of [tA, tB, tJ]) await insertRow("PaymentProfile", { id: rid("pp"), tenantId: t, promptpayId: "0812345678", displayName: `ร้าน T15 ${STAMP}`, updatedAt: new Date() });
    for (const u of Object.keys(UNIT_TENANT)) {
      const t = UNIT_TENANT[u] as string;
      const park = R(R(await S("resolveSetting")({ tenantId: t }, "trips.parkFee.table", { unitId: u })).value);
      await setV(t, [uSet(u, "trips.tax.vatRegistered", u === uN ? { ...VAT_ON, registered: false } : VAT_ON), uSet(u, "trips.parkFee.table", { ...park, shopRates: PARK_TABLE_RATES }),
        uSet(u, "trips.public.bookingEnabled", true), uSet(u, "trips.pay.depositPct", u === uD ? 30 : 100), uSet(u, "trips.ops.autoCloseHoursAfterEnd", u === uJ ? 12 : null), uSet(u, "trips.ops.noShowFixHours", X19H)]);
    }
    try { await setV(tA, [uSet(uX, "trips.tax.priceIncludesVat", false)]); } catch (e) { FX_WARN.push(`uX ราคาไม่รวม VAT: ${errMsg(e)}`); }
    try { await setV(tA, [uSet(uD, "trips.pay.depositBase", "TRIP_ONLY")]); } catch (e) { FX_WARN.push(`uD มัดจำ TRIP_ONLY: ${errMsg(e)}`); }
    // ORACLE-EDIT T1.5a2 (รอบตรวจซ้ำ · EX-4 ข้ออ้างผู้สร้างจริง): งวดมัดจำแยกเมื่อมี trips.pay.balanceDueDaysBefore และวันครบหลังวันจองเท่านั้น (pricing-core.ts:1144)
    //   ฟิกซ์เจอร์ไม่ได้ตั้ง ⇒ งวดเดียว 1,230,000 · ตั้ง 20 วัน (ครบ ก.พ. 2027 > วันจอง พ.ย. 2026) ⇒ งวด [315,000 · 915,000] ตามใบ §7 กรณี 4ก · ค่าคาดไม่แตะ
    try { await setV(tA, [uSet(uD, "trips.pay.balanceDueDaysBefore", 20)]); } catch (e) { FX_WARN.push(`uD balanceDueDaysBefore: ${errMsg(e)}`); }
    try { await setV(tA, [uSet(uE, "trips.tax.vatRate", { mode: "EXEMPT_81_1_N", rateBp: 700 })]); } catch (e) { FX_WARN.push(`uE ยกเว้น VAT: ${errMsg(e)}`); }
    await mkProd("A", tA, uA); await mkProd("H2", tA, uA, { ext: { price: EXT50 }, parkByPax: true }); /* ORACLE-EDIT T1.5a2: parkByPax (EX-1) */ await mkProd("A2", tA, uA2); await mkProd("N", tA, uN); await mkProd("X", tA, uX); await mkProd("E", tA, uE, { ext: { price: CAMERA } });
    await mkProd("D", tA, uD); await mkProd("P0", tA, uP0); await mkProd("J", tJ, uJ); await mkProd("B", tB, uB);
    for (const [t, own] of [[tA, "oa"], [tB, "ob"], [tJ, "oj"]] as const) { const r = R(await AG("ensureAgentTiers")({ tenantId: t, actorUserId: USR[own] })); ok(r.ok === true, `ensureAgentTiers: ${fmt(r)}`); TIER[t] = String(asArr(r.tiers).find((x) => x.code === "B")?.id ?? ""); }
    // เอเจนซี่ร้าน A (ระดับ B 15% · TH_JURISTIC · ไม่จด VAT): PTD เครดิต (A23 เปิด) · PTC เครดิต A23 ปิด · PTO ON_CONFIRM · PS เครดิตของ P0 (ใบแจ้งยอด)
    //   ลิงก์: LD เพดาน 10% (ลิงก์ลด 5%) · LNC A23 ปิด · LCB A23 เปิด   ร้าน J: JPTC เครดิต A23 ปิด · JLCB ลิงก์
    for (const k of ["PTD", "PTC", "PTO"]) await mkAcc(k, tA, [uA]);
    await mkAcc("PTCV", tA, [uA], true); // ORACLE-EDIT T1.5a2 (มติรอบ 6 CM-1): เอเจนซี่จด VAT · เครดิต · A23 ปิด — ทดสอบการแยก clawback จริง (Vc ≠ 0)
    await mkAcc("PS", tA, [uP0]); for (const k of ["LD", "LNC", "LCB"]) await mkAcc(k, tA, [uA, uP0]);
    await mkAcc("JPTC", tJ, [uJ]); await mkAcc("JLCB", tJ, [uJ]);
    await setV(tA, [...credit(ACC.PTD!), ...credit(ACC.PTC!), ...credit(ACC.PTO!), ...credit(ACC.PS!), agentSet(ACC.PTC!, "agency.comm.clawbackOnCancel", false), ...credit(ACC.PTCV!), agentSet(ACC.PTCV!, "agency.comm.clawbackOnCancel", false), agentSet(ACC.PTO!, "agency.comm.earnedAt", "ON_CONFIRM"),
      capOf(ACC.LD!, 10), capOf(ACC.LNC!, 10), capOf(ACC.LCB!, 10), agentSet(ACC.LNC!, "agency.comm.clawbackOnCancel", false)]);
    await setV(tJ, [...credit(ACC.JPTC!), agentSet(ACC.JPTC!, "agency.comm.clawbackOnCancel", false), capOf(ACC.JLCB!, 10)]);
    await AG("installAgencyPricingPort")();
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  INV_TIDS = [tA, tB, tJ];
  const needFx = () => ok(!setupErr && PRD.A && ACC.PTD, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`);

  // ── รอบ · บริบท ──
  type D = { id: string; unit: string; tenant: string; prod: string; startsAt: Date; endsAt: Date };
  type Bk = { id: string; d: D };
  const depDate = (i: number) => new Date(Date.UTC(2027, 2, 1 + (i % 28))).toISOString().slice(0, 10);
  const mkDep = async (k = "A", o: { date?: string; capacity?: number } = {}): Promise<D> => {
    const p = PRD[k] as Prod; ok(p, `ไม่มีสินค้า ${k} (${setupErr})`); const n = seq++; const date = o.date ?? depDate(n); const startsAt = new Date(BKK(date, "07:00").getTime() + (n % 300) * MIN); const id = rid("d");
    const endsAt = new Date(startsAt.getTime() + 8 * HOUR);
    await insertRow("TripDeparture", { id, tenantId: p.tenant, unitId: p.unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate: date, startsAt, endsAt, status: "OPEN", capacity: o.capacity ?? 40, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    return { id, unit: p.unit, tenant: p.tenant, prod: k, startsAt, endsAt };
  };
  const after = (d: D, h: number) => new Date(d.endsAt.getTime() + h * HOUR);
  const bk = async (id: string) => (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};
  const countOf = async (sql: string, p: unknown[]) => Number((await q<{ n: number }>(sql, p))[0]?.n ?? -1);
  const shop = (u = "oa", tenant = tA) => ({ tenantId: tenant, actorUserId: USR[u] ?? u });
  const staffCtx = (u: string, o: { unit: string; tenant?: string; now?: Date }): Rec => ({ tenantId: o.tenant ?? UNIT_TENANT[o.unit], unitId: o.unit, channel: "COUNTER", actor: { kind: "STAFF", userId: USR[u] }, now: o.now ?? NOW, locale: "th" });
  const ownerOfUnit = (u: string) => OWNER_OF[UNIT_TENANT[u] ?? tA] ?? "oa";
  const agentCtx = (acc: string, unit: string): Rec => ({ tenantId: UNIT_TENANT[unit], unitId: unit, channel: "AGENT_PORTAL", actor: { kind: "AGENT", agentAccountId: acc, agentUserId: "agu_qc_t15a2" }, now: NOW, locale: "th" });
  let ipN = 0;
  const ck = (): string => { ipN++; const k = P(PUBI, "bookClientKey")(`100.72.${(ipN >> 8) & 255}.${ipN & 255}`); if (typeof k !== "string") throw new AssertFail(`bookClientKey: ${fmt(k)}`); return k; };
  const pubCtx = (ckey: string, unit: string, now = NOW): Rec => ({ tenantId: UNIT_TENANT[unit], unitId: unit, channel: "WEB", actor: { kind: "PUBLIC", clientKey: ckey }, now, locale: "th" });
  let phoneN = 0;
  const freshPhone = () => { phoneN++; return `06${String(Number.parseInt(hex(2), 16) % 10_000).padStart(4, "0")}${String(phoneN).padStart(4, "0")}`; };
  const lineOf = (d: D, o: { adults?: number; child?: number; ext?: boolean } = {}): Rec => {
    const p = PRD[d.prod] as Prod;
    return { productKind: "TRIP", unitId: p.unit, productId: p.id, slotId: d.id, optionId: p.opt, pax: [{ paxTypeId: p.pt.ADULT, qty: o.adults ?? 2 }, ...(o.child ? [{ paxTypeId: p.pt.CHILD, qty: o.child }] : [])], extras: o.ext && p.ext ? [{ extraId: p.ext, qty: 1 }] : [] };
  };
  /** การจองหน้าร้าน (STAFF · PAY_LATER ⇒ CONFIRMED) */
  const staffBook = async (d: D, o: { adults?: number; child?: number; ext?: boolean } = {}): Promise<Bk> => {
    const ctx = staffCtx(ownerOfUnit(d.unit), { unit: d.unit }); const lines = [lineOf(d, o)];
    const qt = V(await call(T("quoteTrips"), ctx, { lines }), "quoteTrips STAFF");
    const r = await call(T("bookTripsNow"), ctx, { quote: { lines }, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("sb"), booker: { name: `ผู้จองทดสอบ ${hex(2)}`, phone: freshPhone() }, pay: { method: "PAY_LATER" } });
    ok(r.ok === true, `bookTripsNow: ${fmt(r)}`); const id = String(asArr(r.value)[0]?.bookingId ?? ""); ok(id, `bookTripsNow ไม่มี bookingId ${fmt(r)}`);
    return { id, d };
  };
  const pay = async (b: Bk | string, amount: number, o: { now?: Date; tender?: string; u?: string } = {}): Promise<Rec> => {
    const id = typeof b === "string" ? b : b.id; const row = await bk(id); const unit = String(row.unitId);
    return call(T("recordTripPayment"), staffCtx(o.u ?? ownerOfUnit(unit), { unit, now: o.now }), { bookingId: id, amountSatang: amount, tender: o.tender ?? "PROMPTPAY", reference: `QCT15${hex(3)}`, idempotencyKey: key("pay") });
  };
  const payOk = async (b: Bk | string, amount: number, o: { now?: Date } = {}) => V(await pay(b, amount, o), `recordTripPayment ${amount}`);
  /** การจองเอเจนซี่เครดิต (NETTED) ผ่าน prepareAgencyConfirm + confirmAgencyHoldInTx (ฟิกซ์เจอร์ TripHold SQL แบบ a1.8a PC-6) */
  const agencyBook = async (accKey: string, d: D, remit: number = HAND.E2.remit): Promise<Bk> => {
    const acc = ACC[accKey] ?? ""; const h = rid("h");
    await insertRow("TripHold", { id: h, tenantId: d.tenant, unitId: d.unit, departureId: d.id, bookingId: null, channel: "AGENT_PORTAL", agentAccountId: acc, allotmentId: null, qtyPublic: 2, qtyAllot: 0, unitIds: [], purpose: "AGENT_HOLD", capKeyHash: hex(32), requestHash: hex(32), idempotencyKey: `ag:${acc}:qc${hex(6)}`, status: "ACTIVE", expiresAt: new Date(NOW.getTime() + 2 * HOUR), updatedAt: new Date() });
    await q(`UPDATE "TripDeparture" SET held = held + 2 WHERE id = $1`, [d.id]);
    const p = V(await call(T("prepareAgencyConfirm"), agentCtx(acc, d.unit), { holdId: h, pax: [{ paxTypeId: PRD[d.prod]?.pt.ADULT, qty: 2 }], booker: { name: "Jonas Weber", phone: "+66812345678" }, agentRef: `PTD-${hex(2)}`, expectedRemitSatang: remit, idempotencyKey: key("cf") }), "prepareAgencyConfirm");
    const v = V(await inTx(d.tenant, d.unit, (tx) => T("confirmAgencyHoldInTx")(tx, p) as Promise<unknown>), "confirmAgencyHoldInTx");
    ok(v.status === "CONFIRMED" && v.bookingId, `การจองเอเจนซี่: ${fmt(v)}`); return { id: String(v.bookingId), d };
  };
  // ── ลิงก์ (ผ่านบริการ A1.8) ──
  const LINK: Record<string, string> = {};
  const linkOf = async (accKey: string, tenant = tA): Promise<string> => {
    if (LINK[accKey]) return LINK[accKey] as string;
    const f = LKM.mod?.createAgentLink ?? AGI.mod?.createAgentLink; ok(typeof f === "function", "ไม่มี createAgentLink");
    const r = await call(f as AnyFn, shop(OWNER_OF[tenant], tenant), { agentAccountId: ACC[accKey], showBrand: true, discountBp: 500, idempotencyKey: key("lk") }, { now: NOW });
    const l = R(R(V(r, `createAgentLink ${accKey}`)).link ?? r.value); ok(typeof l.id === "string", `createAgentLink: ${fmt(r)}`); LINK[accKey] = String(l.id); return LINK[accKey] as string;
  };
  /** การจองผ่านลิงก์ (PUBLIC · quoteTrips → holdTrips → confirmTrips) ⇒ HOLD · paid = จ่ายครบ (PAID) / ตัวเลข = จ่ายบางส่วน */
  const linkBook = async (accKey: string, d: D, paid: number | "full" | 0 = "full"): Promise<Bk> => {
    const linkId = await linkOf(accKey, d.tenant); const ckey = ck(); const lines = [lineOf(d)]; const quote: Rec = { lines, attribution: { linkId } };
    const qt = V(await call(T("quoteTrips"), pubCtx(ckey, d.unit), quote), "quoteTrips PUBLIC");
    const basketToken = randomBytes(24).toString("base64url");
    const h = V(await call(T("holdTrips"), pubCtx(ckey, d.unit), { quote, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("bh"), basketToken }), "holdTrips PUBLIC");
    const c = await call(T("confirmTrips"), pubCtx(ckey, d.unit, new Date(NOW.getTime() + 10_000)), { holdIds: h.holdIds, basketId: h.basketId, basketToken, quote: { lines }, quoteId: qt.quoteId, idempotencyKey: key("bc"), booker: { name: "ผู้จอง ลิงก์", phone: freshPhone() }, pay: { method: "PAY_NOW" } });
    ok(c.ok === true, `confirmTrips: ${fmt(c)}`); const id = String(asArr(c.value)[0]?.bookingId ?? ""); ok(id, "confirmTrips ไม่มี bookingId");
    if (paid === "full") await payOk(id, HAND.E3.payable, { now: new Date(NOW.getTime() + 60_000) }); else if (paid > 0) await payOk(id, paid, { now: new Date(NOW.getTime() + 60_000) });
    return { id, d };
  };
  /** การจองสาธารณะไม่มีลิงก์ ⇒ HOLD (ยังไม่จ่าย) */
  const pubHold = async (d: D): Promise<Bk> => {
    const ckey = ck(); const lines = [lineOf(d)]; const quote: Rec = { lines };
    const qt = V(await call(T("quoteTrips"), pubCtx(ckey, d.unit), quote), "quoteTrips PUBLIC"); const basketToken = randomBytes(24).toString("base64url");
    const h = V(await call(T("holdTrips"), pubCtx(ckey, d.unit), { quote, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: key("bh"), basketToken }), "holdTrips PUBLIC");
    const c = await call(T("confirmTrips"), pubCtx(ckey, d.unit, new Date(NOW.getTime() + 10_000)), { holdIds: h.holdIds, basketId: h.basketId, basketToken, quote: { lines }, quoteId: qt.quoteId, idempotencyKey: key("bc"), booker: { name: "ผู้จอง สาธารณะ", phone: freshPhone() }, pay: { method: "PAY_NOW" } });
    ok(c.ok === true, `confirmTrips: ${fmt(c)}`); return { id: String(asArr(c.value)[0]?.bookingId ?? ""), d };
  };
  const payableOf = async (id: string) => N(R(R((await bk(id)).policySnapshot).totals).payableSatang ?? NaN);
  const directPaid = async (d: D, o: { adults?: number; child?: number; ext?: boolean } = {}) => { const b = await staffBook(d, o); await payOk(b, await payableOf(b.id)); ok((await bk(b.id)).status === "PAID", `ไม่ PAID: ${String((await bk(b.id)).status)}`); return b; };
  // ── เช็กอิน (บริการ a1 ตามสัญญาชื่อ · ไม่ตรง ⇒ ฟิกซ์เจอร์ SQL ประกาศ) ──
  let ckNote = false;
  const checkinSvc = async (b: Bk, pax: number, now?: Date): Promise<Rec> => {
    const f = fnOf("recordCheckinEvents", OPS); if (!f) return { ok: "NONE", why: "ไม่มี recordCheckinEvents" };
    const epoch = N((await bk(b.id)).checkinEpoch ?? 0) || 0;
    return call(f, staffCtx(ownerOfUnit(b.d.unit), { unit: b.d.unit, now: now ?? new Date(b.d.startsAt.getTime() + 30 * MIN) }), { departureId: b.d.id, events: [{ bookingId: b.id, kind: "CHECKIN", paxCount: pax, deviceId: "qcdev1", epoch, eventKey: `ck:qcdev1:${randomUUID()}` }] });
  };
  const checkin = async (b: Bk, pax: number) => {
    const r = await checkinSvc(b, pax);
    if (N((await bk(b.id)).checkedInPax) >= pax) return;
    if (!ckNote) { ckNote = true; INFO.push(`เช็กอิน: บริการ a1 ไม่ตรงสัญญาชื่อ/ยังไม่มี ⇒ ใช้ฟิกซ์เจอร์ SQL (${fmt(r).slice(0, 140)})`); }
    await insertRow("TripCheckinEvent", { id: rid("ce"), tenantId: b.d.tenant, unitId: b.d.unit, departureId: b.d.id, bookingId: b.id, kind: "CHECKIN", paxCount: pax, deviceId: "qcsql", receivedAt: new Date(b.d.startsAt.getTime() + 30 * MIN), actorKind: "STAFF", actorRef: USR.oa, eventKey: `ck:qcsql:${randomUUID()}`, result: "APPLIED", updatedAt: new Date() });
    await q(`UPDATE "TripBooking" SET "checkedInPax" = GREATEST("checkedInPax", $2), "checkinAt" = COALESCE("checkinAt", $3) WHERE id = $1`, [b.id, pax, new Date(b.d.startsAt.getTime() + 30 * MIN)]);
  };
  // ── บริการของใบ (สัญญาชื่อ) ──
  const preview = (d: D, o: { u?: string; now?: Date; allTravelled?: boolean; unit?: string; tenant?: string } = {}) => call(A2("previewTripClose"), shop(o.u ?? OWNER_OF[d.tenant], o.tenant ?? d.tenant), { unitId: o.unit ?? d.unit, departureId: d.id, ...(o.allTravelled ? { allTravelled: true } : {}) }, { now: o.now ?? after(d, 1) });
  const closeWith = (d: D, planHash: unknown, o: { u?: string; now?: Date; allTravelled?: boolean; key?: string; ack?: boolean; unit?: string; tenant?: string; noConfirmNoShow?: boolean } = {}) =>
    call(A2("closeTrip"), shop(o.u ?? OWNER_OF[d.tenant], o.tenant ?? d.tenant), { unitId: o.unit ?? d.unit, departureId: d.id, planHash, idempotencyKey: o.key ?? key("cl"), ...(o.noConfirmNoShow ? {} : { confirmNoShow: true }), ...(o.allTravelled ? { allTravelled: true } : {}), ...(o.ack ? { confirmEarly: true } : {}) }, { now: o.now ?? after(d, 1) });
  /** ดูตัวอย่าง → ปิด (ต้องผ่าน) */
  const closeOk = async (d: D, o: { u?: string; now?: Date; allTravelled?: boolean; ack?: boolean } = {}) => {
    const pv = V(await preview(d, o), "previewTripClose"); ok(typeof pv.planHash === "string" && pv.planHash.length >= 16, `planHash: ${fmt(pv)}`);
    return { pv, r: V(await closeWith(d, pv.planHash, o), "closeTrip") };
  };
  const fix = (b: Bk, o: { u?: string; now: Date; key?: string }) => call(A2("confirmNoShowFix"), shop(o.u ?? OWNER_OF[b.d.tenant], b.d.tenant), { unitId: b.d.unit, bookingId: b.id, idempotencyKey: o.key ?? key("fx") }, { now: o.now });
  const late = (b: Bk, outcome: string, o: { u?: string; now: Date; key?: string }) => call(A2("closeLateBooking"), shop(o.u ?? OWNER_OF[b.d.tenant], b.d.tenant), { unitId: b.d.unit, bookingId: b.id, outcome, idempotencyKey: o.key ?? key("lt") }, { now: o.now });
  const job = (now: Date, tids: string[], o: { signal?: AbortSignal } = {}) => withTimer(call(A2("runTripAutoClose"), now, { tenantIds: tids, ...(o.signal ? { signal: o.signal } : {}) }), 120_000, "runTripAutoClose");
  const awaitFn = () => fnOf("listTripsAwaitingClose", CLOSE, JOBS) ?? fnOf("listDeparturesAwaitingClose", CLOSE, JOBS) ?? A2("listTripsAwaitingClose");
  const awaiting = async (d: D, now: Date) => { const v = V(await call(awaitFn(), shop(OWNER_OF[d.tenant], d.tenant), { unitId: d.unit }, { now }), "listTripsAwaitingClose"); return asArr(v.items ?? v.value ?? v.rows ?? v.departures); };
  /** แถวของรอบ d ในรายการรอปิด ที่มีเหตุตรง re (ค้นทั้งแถวแบบไม่สนตัวพิมพ์) */
  const hasReason = (items: Rec[], d: D, re: RegExp) => items.filter((x) => (x.departureId ?? R(x.departure).id) === d.id && re.test(JSON.stringify(x)));
  // ── ตัวอ่าน ──
  const closeRow = async (d: D) => (await q<Rec>(`SELECT * FROM "TripDepartureClose" WHERE "departureId" = $1`, [d.id]));
  const moneyRows = async (id: string, kind?: string) => q<Rec>(`SELECT * FROM "TripMoneyEvent" WHERE "bookingId" = $1 ${kind ? `AND kind = '${kind}'` : ""} ORDER BY "createdAt", id`, [id]);
  const revOf = async (id: string) => moneyRows(id, "REVENUE_RECOGNISED");
  const retOf = async (id: string) => (await moneyRows(id, "RETAINED")).filter((r) => String(r.idempotencyKey).startsWith("trips-ns:"));
  const commOf = async (id: string) => (await q<Rec>(`SELECT * FROM "AgentCommission" WHERE "bookingId" = $1`, [id]))[0] ?? {};
  const duesOf = async (id: string) => q<Rec>(`SELECT seq, kind, status, "amountSatang", "paidSatang", "passThroughSatang" FROM "TripPaymentDue" WHERE "bookingId" = $1 ORDER BY seq`, [id]);
  const evOf = async (id: string, type = "trips.booking.travelled") => q<Rec>(`SELECT payload, "idempotencyKey" FROM "OutboxEvent" WHERE type = $2 AND payload->>'bookingId' = $1`, [id, type]);
  const ledgerOf = async (acc: string) => (await q<Rec>(`SELECT count(*)::int AS n, COALESCE(sum("amountSatang"), 0)::text AS s FROM "AgentLedgerEntry" WHERE "agentAccountId" = $1`, [acc]))[0] ?? {};
  const balOf = async (acc: string) => (await q<Rec>(`SELECT "balanceSatang"::text AS b, "lastSeq" FROM "AgentBalance" WHERE "agentAccountId" = $1`, [acc]))[0] ?? {};
  const rcvOf = async (id: string) => moneyRows(id, "RECEIVED");
  /** ตรวจแถวรับรู้รายได้ 1 แถว */
  const expectRev = async (id: string, amount: number, vat: number, what: string) => {
    const rs = await revOf(id); eq(rs.length, 1, `${what}: จำนวนแถวรับรู้`); const r = rs[0] as Rec;
    eq([N(r.amountSatang), N(r.vatSatang), N(r.passThroughSatang), r.tender, r.postingStatus, r.accountDocId, r.accountEntryId, r.idempotencyKey], [amount, vat, 0, "NONE", "UNPOSTED", null, null, `trips-rev:${id}`], `${what}: แถวรับรู้`);
    const b = await bk(id); eq([b.status, b.accountingState], ["TRAVELLED", "RECOGNISED"], `${what}: สถานะ`); ok(b.travelledAt !== null, `${what}: travelledAt ว่าง`);
  };
  /** ผลงาน = อ็อบเจ็กต์ตัวนับ (ไม่ใช่ {ok}) · ล้ม = ok false/THROW */
  const jobOk = (r: Rec, what: string): Rec => { ok(r.ok !== false && r.ok !== "THROW" && r.ok !== "NONE", `${what}: ${fmt(r)}`); return r; };
  const settle = async (d: D, closedAt: Date, extraH = 0) => jobOk(await job(new Date(closedAt.getTime() + X19H * HOUR + MIN + extraH * HOUR), [d.tenant]), "runTripAutoClose (สรุปไม่มา)");

  // ═══════════════ PC ตัวควบคุม ═══════════════
  await group("PC", "ตัวควบคุม (เขียวก่อนมีงาน · ตัวช่วยของข้อสอบถูก · เส้นเดิมทำงาน)", () => null, async () => {
    await st("PC-1", "[db] ตารางที่ข้อสอบใช้มีครบ: TripBooking (status version accountingState travelledAt paidSatang) · TripMoneyEvent (kind tender idempotencyKey refEventId postingStatus) · AgentCommission (status earnedAt settleMode clawbackSatang vatSatang) · TripPaymentDue · OutboxEvent · TripRefundRequest", async () => {
      for (const [t, cs] of [["TripBooking", ["status", "version", "accountingState", "travelledAt", "paidSatang", "departureId"]], ["TripMoneyEvent", ["kind", "tender", "idempotencyKey", "refEventId", "postingStatus", "accountDocId"]], ["AgentCommission", ["status", "earnedAt", "settleMode", "clawbackSatang", "vatSatang", "commissionSatang"]], ["TripPaymentDue", ["status", "amountSatang", "paidSatang"]], ["OutboxEvent", ["type", "payload", "idempotencyKey"]], ["TripRefundRequest", ["status", "bookingId"]]] as const)
        for (const c of cs) ok(await hasCol(t, c), `ไม่มี ${t}.${c}`);
    });
    await st("PC-2", "[pure] เลขคิดมือ §7 คิดซ้ำ + ตรงกับ receiptVatSatang/receiptVatCtxOf/effectiveLinkCommission ของโค้ดจริง: 1 vat 65,093 · 2 45,794 · 3 43,505 · 4ก 68,692 · ไม่จด VAT 0 · ราคาไม่รวม VAT 49,000 · ยกเว้น+กล้อง 6,542 · 4ค 70,000 · ยกเลิก 50% Cr 52,500", () => {
      eq([vatIn(HAND.E1.vatable), HAND.E1.vatable - vatIn(HAND.E1.vatable), vatIn(HAND.E2.rev), vatIn(HAND.E3.rev), vatIn(HAND.E4a.rev), vatIn(HAND.E4b.ret)], [HAND.E1.vat, HAND.E1.base, HAND.E2.vat, HAND.E3.vat, HAND.E4a.vat, HAND.E4b.vat], "VAT รวมใน");
      eq([2 * ADULT + CHILD + EXT50, 2 * PARK_ADULT + PARK_CHILD, 3 * ADULT * 30 / 100, 3 * ADULT * 70 / 100 + 3 * PARK_ADULT, 2 * ADULT + 2 * PARK_ADULT - 35_000], [HAND.E1.vatable, HAND.E1.pt, HAND.E4a.dep, HAND.E4a.bal, HAND.E3.payable], "ยอดฐาน");
      const rv = P(TRI, "receiptVatSatang"), rc = P(TRI, "receiptVatCtxOf");
      eq([rv(HAND.E1.vatable, { vatRegistered: true, vatRateBp: 700, vat7Satang: HAND.E1.vatable, nonPtSatang: HAND.E1.vatable }), rv(700_000, { vatRegistered: false, vatRateBp: 700, vat7Satang: 700_000, nonPtSatang: 700_000 }), rv(800_000, { vatRegistered: true, vatRateBp: 700, vat7Satang: CAMERA, nonPtSatang: 800_000 })], [HAND.E1.vat, 0, HAND.VE.vat], "receiptVatSatang");
      const ctxX = R(rc({ tax: { vatRegistered: true, pricesIncludeVat: false, vatRateBp: 700 }, lines: [{ amountSatang: 700_000, vatSatang: HAND.VX.lineVat, taxKind: "VAT7", passThrough: false }, { amountSatang: 120_000, vatSatang: 0, taxKind: "NONE", passThrough: true }] }));
      eq([ctxX.vat7Satang, ctxX.nonPtSatang, rv(HAND.VX.rev, ctxX)], [HAND.VX.rev, HAND.VX.rev, HAND.VX.vat], "ราคาไม่รวม VAT");
      eq(HAND.VX.payable, 700_000 + HAND.VX.lineVat + 120_000, "ยอดจ่าย uX"); eq(HAND.VE.payable, 700_000 + CAMERA + 120_000, "ยอดจ่าย uE");
      const eff = P(ALC, "effectiveLinkCommission");
      eq([eff({ status: "NO_SHOW", commissionSatang: 70_000, clawbackRule: "CLAWBACK_PRO_RATA", payableSatang: 785_000, passThroughSatang: 120_000, receivedSatang: 785_000, receivedPassThroughSatang: 120_000, refundedSatang: 0, refundedPassThroughSatang: 0 }), eff({ status: "TRAVELLED", commissionSatang: 70_000, clawbackRule: null, payableSatang: 785_000, passThroughSatang: 120_000, receivedSatang: 0, receivedPassThroughSatang: 0, refundedSatang: 0, refundedPassThroughSatang: 0 })], [HAND.E4c.earned, HAND.E3.C], "effectiveLinkCommission");
      eq([105_000 - mulDivHalfUp(105_000, 350_000, 700_000), mulDivHalfUp(0, 70_000, 70_000), mulDivHalfUp(1, 1, 2), mulDivHalfUp(7, 1, 2)], [HAND.CX50.earned, 0, 1, 4], "Cr 50% · ปัดครึ่งขึ้น");
    });
    await st("PC-3", "[fixture] ร้านชั่วคราว 3 ร้าน · 9 หน่วย · ค่าตั้ง (VAT/มัดจำ/X17/X19) · เอเจนซี่ 9 บัญชี", () => { needFx(); eq(FX_WARN, [], "ค่าตั้งเสริม"); });
    await st("PC-4", "[service] ตัวควบคุมเส้นเดิม: การจองหน้าร้าน 2 ผู้ใหญ่ ⇒ CONFIRMED · รับ 820,000 ⇒ PAID · แถว RECEIVED vat 45,794 เก็บแทน 120,000 · ไม่มีแถว REVENUE_RECOGNISED", async () => {
      needFx(); const b = await staffBook(await mkDep()); eq((await bk(b.id)).status, "CONFIRMED", "หลังจอง"); await payOk(b, HAND.E4b.payable);
      const r = await rcvOf(b.id); eq([(await bk(b.id)).status, r.map((x) => [N(x.amountSatang), N(x.vatSatang), N(x.passThroughSatang)]), (await revOf(b.id)).length], ["PAID", [[820_000, 45_794, 120_000]], 0], "รับเงิน");
    });
    await st("PC-5", "[service] ตัวควบคุมเอเจนซี่ (A1.8 §5 ค): PTD เครดิต ⇒ CONFIRMED · สมุด Σ +718,150 · คอมฯ NETTED PENDING 105,000 vat 0", async () => {
      needFx(); const b = await agencyBook("PTD", await mkDep()); const c = await commOf(b.id);
      eq([(await ledgerOf(ACC.PTD!)).s, c.settleMode, c.status, N(c.commissionSatang), N(c.vatSatang), c.earnedAt], [String(HAND.E2.remit), "NETTED", "PENDING", 105_000, 0, null], "เอเจนซี่");
    });
    await st("PC-6", "[service] ตัวควบคุมลิงก์ (A1.8 §5 ข): ลิงก์ลด 5% ⇒ ยอดจ่าย 785,000 · VAT 43,505 · คอมฯ PAYOUT PENDING 70,000 · ไม่มีแถวสมุด", async () => {
      needFx(); const b = await linkBook("LD", await mkDep()); const r = await bk(b.id); const c = await commOf(b.id);
      eq([r.status, N(r.vatSatang), await payableOf(b.id), c.settleMode, c.status, N(c.commissionSatang), N((await ledgerOf(ACC.LD!)).n)], ["PAID", HAND.E3.vat, HAND.E3.payable, "PAYOUT", "PENDING", HAND.E3.C, 0], "ลิงก์");
    });
    await st("PC-7", "[harness] ตัวดัก unhandledRejection ทำงาน (positive control)", () => ok(trapOk, "ตัวดักไม่จับ promise ที่ล้ม"));
    await st("PC-8", "[harness] ตัวตรวจค่าคงที่จับของผิดได้ (positive control): ใน tx ที่ย้อน ตั้งการจองเป็น TRAVELLED โดยไม่มีแถวรับรู้ ⇒ V2 · ตั้งแถว RECEIVED เป็นคีย์ trips-ns: ⇒ V3", async () => {
      needFx(); const b = await directPaid(await mkDep());
      const got = await pgTx(async (c) => { await c.query(`UPDATE "TripBooking" SET status = 'TRAVELLED' WHERE id = $1`, [b.id]); await c.query(`UPDATE "TripMoneyEvent" SET "idempotencyKey" = 'trips-ns:'||"bookingId"||':x' WHERE "bookingId" = $1`, [b.id]); return invRun([tA], c, INV_PARTS.slice(1, 3)); });
      ok(got.some((v) => v === `V2 ${b.id}`) && got.some((v) => v.startsWith("V3 ")), `ตัวตรวจไม่จับ: ${fmt(got)}`); eq(await invRun([tA], pool, INV_PARTS.slice(1, 3)), [], "หลังย้อนต้องสะอาด");
    });
    await st("PC-9", "[pure] สัญญาชื่อ: ตัวช่วยเรียกบริการของใบตอบ \"ยังไม่สร้าง\" เมื่อไม่มีฟังก์ชัน (ไม่ใช่พัง)", () => { let m = ""; try { A2("__ไม่มีจริง__"); } catch (e) { m = errMsg(e); } ok(m.includes(NB), m); });
  });

  // ═══════════════ P0 ของเดิมไม่เปลี่ยนทุกสตางค์ ═══════════════
  // ฉาก (หน่วย uP0 แยก): รอบ P0A = ตรงจ่ายครบ ×2 (หนึ่งรายจะไม่มา) + ลิงก์จ่ายครบ + เอเจนซี่ PS (ใบแจ้งยอดออกแล้ว) · รอบ P0U ไม่เกี่ยวการปิด = ตรงจ่ายครบ + ตรงค้างจ่าย + ถือ + เอเจนซี่
  // ก่อน: ภาพตัวอ่าน S0 · การกระทำ (ถ้ามีของ a2): เช็กอิน 3 ราย → ปิด P0A → สรุปไม่มาหลัง 48 ชม. · หลัง: S1 · เทียบใบไม้ *Satang/*Bp ทุกช่อง + แถวการจองที่ไม่เกี่ยวทุกไบต์
  await group("P0", "ของเดิมไม่เปลี่ยนทุกสตางค์ (รายงานเงินสด · T1.7 · ต้นทุน/กำไร · ใบแจ้งยอด A1.6 · ยอดค้างเอเจนซี่ · ผลลิงก์ A1.8 · การจองที่ไม่เกี่ยว)", () => null, async () => {
    type Snap = Record<string, Record<string, unknown>>;
    const leaves = (v: unknown, path = "", out: Record<string, unknown> = {}, all = false): Record<string, unknown> => {
      if (Array.isArray(v)) v.forEach((x, i) => leaves(x, `${path}[${i}]`, out, all));
      else if (v !== null && typeof v === "object" && !(v instanceof Date)) for (const [k, x] of Object.entries(v as Rec)) leaves(x, path ? `${path}.${k}` : k, out, all);
      else if (all || (typeof v === "number" && /(Satang|Bp)$/.test(path.replace(/\[\d+\]$/, "")))) out[path] = v;
      return out;
    };
    let dA: D | null = null, dU: D | null = null; const P0B: Record<string, Bk> = {}; let stId = "";
    const ACCS = () => [ACC.PS!, ACC.LD!];
    const snap = async (): Promise<Snap> => {
      const s: Snap = {}; const sc = staffCtx("oa", { unit: uP0, now: new Date("2027-04-15T10:00:00+07:00") });
      s.cash = leaves(V(await call(T("tripCashDay"), sc, { businessDate: bkkYmd(NOW) }), "tripCashDay"));
      s.cash2 = leaves(V(await call(T("tripCashDay"), sc, { businessDate: bkkYmd(new Date()) }), "tripCashDay วันนี้ (createdAt จริง)"));
      const rep = await call(T("loadTripReportVM"), shop(), { unitId: uP0, from: "2027-03-01", to: "2027-03-31" }, { now: new Date("2027-04-15T10:00:00+07:00") }); ok(rep.ok === true, `loadTripReportVM: ${fmt(rep)}`); s.report = leaves(rep.vm);
      for (const d of [dA, dU] as D[]) { const m = await call(T("departureMoneySummary"), shop(), { unitId: uP0, departureId: d.id }, { now: new Date("2027-04-15T10:00:00+07:00") }); ok(m.ok === true, `departureMoneySummary: ${fmt(m)}`); s[`money:${d.id}`] = leaves(m.value); }
      const det = await call(T("statementDetailOf"), staffCtx("oa", { unit: uP0 }), { statementId: stId }); ok(det.ok === true, `statementDetailOf: ${fmt(det)}`); s.statement = leaves(det.value);
      s.statementRow = leaves((await q<Rec>(`SELECT "totalSatang", "paidSatang", "salesSatang", "passThroughSatang", status, version FROM "AgentStatement" WHERE id = $1`, [stId]))[0], "", {}, true);
      const ag = await call(T("agentAgingRowsOf"), staffCtx("oa", { unit: uP0 }), { agentAccountIds: [ACC.PS], asOf: new Date("2027-04-15T10:00:00+07:00") }); ok(ag.ok === true, `agentAgingRowsOf: ${fmt(ag)}`); s.aging = leaves(ag.value);
      s.ledger = leaves({ ps: await ledgerOf(ACC.PS!), psb: await balOf(ACC.PS!), ld: await ledgerOf(ACC.LD!), ldb: await balOf(ACC.LD!) }, "", {}, true);
      const lr = P(ALM, "linkResults"); const lv = R(await lr(shop(), { agentAccountId: ACC.LD, from: "2027-03-01", to: "2027-03-31" }, { now: NOW }));
      ok(lv.ok !== false, `linkResults: ${fmt(lv)}`); const rows = asArr(R(lv.value ?? lv).rows ?? R(lv.value ?? lv).bookings);
      s.link = Object.fromEntries(rows.flatMap((r) => [[`${String(r.code)}.eff`, r.effectiveCommissionSatang], [`${String(r.code)}.sale`, r.saleSatang], [`${String(r.code)}.disc`, r.discountSatang]]));
      const un = Object.values(P0B).filter((b) => b.d === dU).map((b) => b.id);
      for (const [t, col] of [["TripBooking", "id"], ["TripPaymentDue", "bookingId"], ["TripMoneyEvent", "bookingId"], ["AgentCommission", "bookingId"], ["AgentLedgerEntry", "bookingId"]] as const)
        s[`rows:${t}`] = Object.fromEntries((await q<Rec>(`SELECT * FROM "${t}" WHERE "${col}" = ANY($1::text[]) ORDER BY id`, [un])).map((r) => [String(r.id), JSON.stringify(r)]));
      return s;
    };
    let S0: Snap = {}, S1: Snap = {};
    const cmp = (k: string | RegExp) => { const ks = Object.keys(S0).filter((x) => (typeof k === "string" ? x === k : k.test(x))); ok(ks.length, `ไม่มีภาพ ${String(k)}`); const bad: string[] = []; let n = 0; for (const kk of ks) { const a = S0[kk] ?? {}, b = S1[kk] ?? {}; for (const p of Object.keys(a)) { n++; if (!isDeepStrictEqual(a[p], b[p])) bad.push(`${kk}:${p} ${fmt(a[p])}→${fmt(b[p])}`); } } eq(bad.slice(0, 6), [], `เทียบ ${n} ช่อง`); return n; };
    await st("P0-1", "[service] ตั้งฉาก P0 + ภาพก่อน S0 (ตัวอ่านทุกตัวตอบ ok · รวม ≥ 200 ช่องตัวเลข)", async () => {
      needFx(); dA = await mkDep("P0"); dU = await mkDep("P0");
      P0B.a1 = await directPaid(dA); P0B.a2 = await directPaid(dA); P0B.l = await linkBook("LD", dA); P0B.g = await agencyBook("PS", dA);
      P0B.u1 = await directPaid(dU); P0B.u2 = await staffBook(dU); P0B.u3 = await pubHold(dU); P0B.u4 = await agencyBook("PS", dU);
      // ใบแจ้งยอด A1.6 ของ PS: งวดครึ่งเดือนที่มีแถว CHARGE → สร้าง + ออก (ณ หลังงวดปิด)
      const at = new Date(String((await q<Rec>(`SELECT max("createdAt") AS t FROM "AgentLedgerEntry" WHERE "agentAccountId" = $1`, [ACC.PS]))[0]?.t));
      const ymd = bkkYmd(at), mm = ymd.slice(0, 7), dd = Number(ymd.slice(8)); const last = new Date(Date.UTC(Number(mm.slice(0, 4)), Number(mm.slice(5)), 0)).getUTCDate();
      const pk = dd <= 15 ? `S:${mm}:1` : `S:${mm}:2`; const now = new Date(BKK(`${mm}-${dd <= 15 ? "15" : String(last)}`, "10:00").getTime() + 2 * DAY); const sc = staffCtx("oa", { unit: uP0, now });
      const g = V(await call(T("generateStatement"), sc, { agentAccountId: ACC.PS, periodKey: pk }), `generateStatement ${pk}`); ok(g.statementId, `ไม่มีใบ ${fmt(g)}`); stId = String(g.statementId);
      V(await call(T("issueStatement"), sc, { statementId: stId, expectedVersion: N((await q<Rec>(`SELECT version FROM "AgentStatement" WHERE id = $1`, [stId]))[0]?.version) }), "issueStatement");
      S0 = await snap(); const n = Object.values(S0).reduce((a, x) => a + Object.keys(x).length, 0); ok(n >= 200, `ช่องรวมแค่ ${n}`); INFO.push(`P0: ภาพก่อน ${n} ช่อง · ใบแจ้งยอด ${pk}`);
    });
    await st("P0-2", "[harness] positive control ของตัวเทียบ: แก้ยอด RECEIVED ของการจองที่ไม่เกี่ยว +1 สตางค์ (SQL) ⇒ ตัวเทียบเห็นต่าง · คืนค่าแล้วเท่าเดิม", async () => {
      ok(dU && S0.cash, "ไม่มี S0"); const id = P0B.u1!.id;
      await q(`UPDATE "TripMoneyEvent" SET "amountSatang" = "amountSatang" + 1 WHERE "bookingId" = $1 AND kind = 'RECEIVED'`, [id]);
      try { S1 = await snap(); let seen = false; try { cmp(/^(cash|rows:TripMoneyEvent)$/); } catch { seen = true; } ok(seen, "ตัวเทียบไม่เห็นการเปลี่ยน 1 สตางค์"); }
      finally { await q(`UPDATE "TripMoneyEvent" SET "amountSatang" = "amountSatang" - 1 WHERE "bookingId" = $1 AND kind = 'RECEIVED'`, [id]); }
      S1 = await snap(); cmp(/^(cash|rows:TripMoneyEvent)$/);
    });
    await st("P0-3", "[service] การกระทำของใบ (ถ้ามี): เช็กอิน 3 ราย → ดูตัวอย่าง → ปิด P0A (ตรง 1 ราย 0 คน ⇒ ไม่มา) → สรุปไม่มาหลัง 48 ชม. · แล้วถ่ายภาพหลัง S1", async () => {
      ok(dA && S0.cash, "ไม่มี S0");
      if (!(await needClose(["runTripAutoClose"]))) {
        for (const k of ["a1", "l", "g"]) await checkin(P0B[k]!, 2);
        const c = await (async () => { try { return await closeOk(dA as D); } catch (e) { INFO.push(`P0-3: ปิดไม่สำเร็จ (ข้อ EX/NS จะจับ): ${errMsg(e)}`); return null; } })();
        if (c) { const cr = (await closeRow(dA as D))[0]; if (cr) await call(A2("runTripAutoClose"), new Date(new Date(String(cr.closedAt)).getTime() + X19H * HOUR + MIN), { tenantIds: [tA] }); }
      } else INFO.push("P0-3: ยังไม่มีบริการปิดทริป — เทียบก่อน/หลังแบบไม่มีการกระทำ (เขียวตั้งแต่รอบ 0 ตามสัญญา)");
      S1 = await snap();
    });
    await st("P0-4", "[service] รายงานเงินสดรายวัน (tripCashDay) ทุกช่องสตางค์เท่าเดิม (แถวรับรู้/RETAINED ไม่เข้าเงินสด)", () => { cmp(/^cash/); });
    await st("P0-5", "[service] รายงาน T1.7 (loadTripReportVM เดือน มี.ค. 2027 หน่วย P0) ทุกช่องสตางค์เท่าเดิม (การจองจ่ายครบ/เอเจนซี่ · ไม่มา + สรุปแล้ว)", () => { cmp("report"); });
    await st("P0-6", "[service] ต้นทุน/กำไรต่อรอบ (departureMoneySummary) ของรอบที่ปิดและรอบที่ไม่เกี่ยว ทุกช่องสตางค์เท่าเดิม", () => { cmp(/^money:/); });
    await st("P0-7", "[service] ใบแจ้งยอด A1.6 ที่ออกแล้ว (statementDetailOf + แถว AgentStatement) เท่าเดิมทุกช่อง", () => { cmp("statement"); cmp("statementRow"); });
    await st("P0-8", "[service] ยอดค้างเอเจนซี่ (agentAgingRowsOf + หัวสมุด + Σ สมุด PS/LD) เท่าเดิม · ไม่มีแถวสมุดใหม่", () => { cmp("aging"); cmp("ledger"); });
    await st("P0-9", "[service] ผลของลิงก์ A1.8 (linkResults: คอมฯ ที่มีผล · ยอดขาย · ส่วนลด ต่อการจอง) เท่าเดิม", () => { cmp("link"); });
    await st("P0-10", "[db] การจองที่ไม่เกี่ยวกับการปิด (ตรงจ่ายครบ · ค้างจ่าย · ถือ · เอเจนซี่): แถว TripBooking/งวด/เงิน/คอมฯ/สมุด เท่าเดิมทุกไบต์ (รวม updatedAt)", () => { cmp(/^rows:/); });
  });

  // ═══════════════ EX เลขคิดมือ §7 ═══════════════
  await group("EX", "เลขคิดมือ §7 ทุกกรณี + 4ง (M3) + VAT 4 แบบ (M1) — ทุกแถวที่ถูกเขียน: จำนวน · ยอด · VAT · tender · คีย์", () => needClose(["runTripAutoClose"]), async () => {
    await st("EX-1", "[service] 1 ตรงจ่ายครบ (2A1C + เสริม 50,000): RECEIVED 1,145,000 ⇒ ปิด (เช็กอิน 2) ⇒ TRAVELLED · REVENUE_RECOGNISED 995,000 · vat 65,093 · PT 0 · NONE · trips-rev:<id> · event amount 995,000 · ไม่มีแถวอื่นนอกจาก RECEIVED", async () => {
      const d = await mkDep("H2"); const b = await directPaid(d, { adults: 2, child: 1, ext: true }); eq(await payableOf(b.id), HAND.E1.payable, "ฟิกซ์เจอร์ยอดจ่าย");
      await checkin(b, 2); const { r } = await closeOk(d); eq(r.replayed === true, false, "replayed");
      await expectRev(b.id, HAND.E1.vatable, HAND.E1.vat, "กรณี 1");
      eq((await moneyRows(b.id)).map((x) => x.kind).sort(), ["RECEIVED", "REVENUE_RECOGNISED"], "แถวเงินทั้งหมด");
      const ev = await evOf(b.id); eq([ev.length, N(R(ev[0]?.payload).amountSatang)], [1, HAND.E1.vatable], "event");
    });
    await st("EX-2", "[service] 2 เอเจนซี่เครดิต PTD NETTED (ทุกคนเดินทาง · รอบไม่สแกน): รับรู้ 700,000 · vat 45,794 · คอมฯ EARNED earned 105,000 · earnedVat 0 · earnedAt = closedAt · สมุด/หัวสมุดเท่าเดิม (ไม่มีแถวสมุดใหม่)", async () => {
      const d = await mkDep(); const b = await agencyBook("PTD", d); const l0 = await ledgerOf(ACC.PTD!), h0 = await balOf(ACC.PTD!);
      const now = after(d, 2); await closeOk(d, { allTravelled: true, now }); await expectRev(b.id, HAND.E2.rev, HAND.E2.vat, "กรณี 2");
      const c = await commOf(b.id); eq([c.status, N(c.earnedSatang), N(c.earnedVatSatang), new Date(String(c.earnedAt)).getTime()], ["EARNED", HAND.E2.C, HAND.E2.Vc, now.getTime()], "คอมฯ");
      eq([await ledgerOf(ACC.PTD!), await balOf(ACC.PTD!)], [l0, h0], "สมุด");
    });
    await st("EX-3", "[service] 3 ลิงก์ลดจากคอมฯ (PAID 785,000 · เช็กอิน 2): รับรู้ 665,000 · vat 43,505 · คอมฯ PAYOUT EARNED earned 70,000 · earnedVat = round½↑(vat × 70,000/70,000) · ไม่มีแถวสมุด", async () => {
      const d = await mkDep(); const b = await linkBook("LD", d); await checkin(b, 2); await closeOk(d); await expectRev(b.id, HAND.E3.rev, HAND.E3.vat, "กรณี 3");
      const c = await commOf(b.id); eq([c.status, N(c.earnedSatang), N(c.earnedVatSatang), N((await ledgerOf(ACC.LD!)).n)], ["EARNED", HAND.E3.C, mulDivHalfUp(N(c.vatSatang), HAND.E3.C, N(c.commissionSatang)), 0], "คอมฯ");
    });
    await st("EX-4", "[service] 4ก มาบางคน (2/3) + ค้างจ่าย (หน่วยมัดจำ 30% TRIP_ONLY): งวด [315,000 · 915,000] · รับ 315,000 ⇒ PART_PAID ⇒ ปิด ⇒ TRAVELLED ทั้งการจอง · รับรู้ 1,050,000 · vat 68,692 · งวด 2 คง OPEN 915,000 (ลูกหนี้) · paid 315,000 · event amount 315,000", async () => {
      const d = await mkDep("D"); const b = await staffBook(d, { adults: 3 }); eq((await duesOf(b.id)).map((x) => N(x.amountSatang)), [HAND.E4a.dep, HAND.E4a.bal], "ฟิกซ์เจอร์งวด");
      await payOk(b, HAND.E4a.dep); eq((await bk(b.id)).status, "PART_PAID", "ก่อนปิด"); await checkin(b, 2); await closeOk(d);
      await expectRev(b.id, HAND.E4a.rev, HAND.E4a.vat, "กรณี 4ก");
      eq([(await duesOf(b.id)).map((x) => [x.status, N(x.amountSatang), N(x.paidSatang)]), N((await bk(b.id)).paidSatang), N(R((await evOf(b.id))[0]?.payload).amountSatang)], [[["PAID", HAND.E4a.dep, HAND.E4a.dep], ["OPEN", HAND.E4a.bal, 0]], HAND.E4a.dep, HAND.E4a.dep], "งวด/event");
    });
    await st("EX-5", "[service] 4ข ไม่มาทั้งการจอง (ตรง จ่ายครบ 820,000 · ร้านปิดโดยไม่ติ๊กทุกคนเดินทาง): ปิด ⇒ NO_SHOW เท่านั้น ไม่มีแถวเงินใหม่ · 47:59 ชม. ⇒ ยังไม่สรุป · ≥ 48 ชม. ⇒ RETAINED 700,000 · vat 45,794 (= vat ของใบรับ) · PT 0 · tender ตามใบรับ · คีย์ trips-ns:<id>:<rcvId> · refEventId · RECOGNISED · ไม่มี event travelled", async () => {
      const d = await mkDep(); const b = await directPaid(d); const closedAt = after(d, 1); await closeOk(d, { now: closedAt });
      eq([(await bk(b.id)).status, (await moneyRows(b.id)).length, (await bk(b.id)).accountingState], ["NO_SHOW", 1, "NONE"], "หลังปิด");
      await job(new Date(closedAt.getTime() + X19H * HOUR - MIN), [tA]); eq([(await retOf(b.id)).length, (await bk(b.id)).accountingState], [0, "NONE"], "ก่อน 48 ชม.");
      await settle(d, closedAt); const rc = (await rcvOf(b.id))[0] as Rec; const rs = await retOf(b.id);
      eq(rs.map((x) => [N(x.amountSatang), N(x.vatSatang), N(x.passThroughSatang), x.tender, x.idempotencyKey, x.refEventId, x.postingStatus]), [[HAND.E4b.ret, HAND.E4b.vat, 0, rc.tender, `trips-ns:${b.id}:${String(rc.id)}`, rc.id, "UNPOSTED"]], "RETAINED");
      eq([(await bk(b.id)).accountingState, (await evOf(b.id)).length, (await revOf(b.id)).length], ["RECOGNISED", 0, 0], "หลังสรุป");
    });
    await st("EX-6", "[service] 4ค ลิงก์ไม่มา (PAID 785,000): หลัง 48 ชม. RETAINED 665,000 · vat 43,505 · คอมฯ EARNED 70,000 (= 70,000 × min(665,000, 665,000)/665,000) · ก่อนพ้น 48 ชม. คอมฯ ยัง PENDING", async () => {
      const d = await mkDep(); const b = await linkBook("LD", d); const closedAt = after(d, 1); await closeOk(d, { now: closedAt });
      eq((await commOf(b.id)).status, "PENDING", "ก่อนสรุป"); await settle(d, closedAt);
      eq((await retOf(b.id)).map((x) => [N(x.amountSatang), N(x.vatSatang), N(x.passThroughSatang)]), [[HAND.E4c.ret, HAND.E4c.vat, 0]], "RETAINED");
      const c = await commOf(b.id); eq([c.status, N(c.earnedSatang)], ["EARNED", HAND.E4c.earned], "คอมฯ");
    });
    await st("EX-7", "[service] 4ง (M3) เอเจนซี่เครดิตไม่มา: หลัง 48 ชม. RETAINED แถวเดียว 700,000 · vat 45,794 · PT 0 · tender AGENCY · คีย์ trips-ns:<id>:agent · คอมฯ EARNED 105,000/0 · สมุดเท่าเดิม", async () => {
      const d = await mkDep(); const b = await agencyBook("PTD", d); const closedAt = after(d, 1); await closeOk(d, { now: closedAt }); const l0 = await ledgerOf(ACC.PTD!);
      await settle(d, closedAt);
      eq((await retOf(b.id)).map((x) => [N(x.amountSatang), N(x.vatSatang), N(x.passThroughSatang), x.tender, x.idempotencyKey]), [[HAND.E4d.ret, HAND.E4d.vat, 0, "AGENCY", `trips-ns:${b.id}:agent`]], "RETAINED");
      const c = await commOf(b.id); eq([c.status, N(c.earnedSatang), N(c.earnedVatSatang), await ledgerOf(ACC.PTD!)], ["EARNED", HAND.E4d.earned, 0, l0], "คอมฯ/สมุด");
    });
    await st("EX-8", "[service] M1 ร้านไม่จด VAT (หน่วย uN): จ่ายครบ 820,000 ⇒ รับรู้ 700,000 · vat 0", async () => {
      const d = await mkDep("N"); const b = await directPaid(d); await closeOk(d, { allTravelled: true }); await expectRev(b.id, HAND.VN.rev, HAND.VN.vat, "ไม่จด VAT");
    });
    await st("EX-9", "[service] M1 ราคาไม่รวม VAT (หน่วย uX): VAT บรรทัด 49,000 · ยอดจ่าย 869,000 ⇒ รับรู้ 749,000 (= ยอดจ่าย − เก็บแทน) · vat 49,000", async () => {
      const d = await mkDep("X"); const b = await directPaid(d); eq(await payableOf(b.id), HAND.VX.payable, "ฟิกซ์เจอร์ยอดจ่าย"); await closeOk(d, { allTravelled: true }); await expectRev(b.id, HAND.VX.rev, HAND.VX.vat, "ไม่รวม VAT");
    });
    await st("EX-10", "[service] M1 บรรทัดผสม (หน่วย uE: ที่นั่งยกเว้น VAT 700,000 + กล้อง VAT7 100,000 + เก็บแทน 120,000 = 920,000) ⇒ รับรู้ 800,000 · vat 6,542 (ปันฐานตาม VAT7)", async () => {
      const d = await mkDep("E"); const b = await directPaid(d, { ext: true }); eq(await payableOf(b.id), HAND.VE.payable, "ฟิกซ์เจอร์ยอดจ่าย"); await closeOk(d, { allTravelled: true }); await expectRev(b.id, HAND.VE.rev, HAND.VE.vat, "ผสม");
    });
    await st("EX-11", "[service] ตรงไม่ได้จ่ายเลย (CONFIRMED): เดินทาง ⇒ รับรู้เต็ม 700,000/45,794 + งวดคง OPEN 820,000 · ไม่มา ⇒ หลัง 48 ชม. ไม่มีแถวเงิน · งวด OPEN → CANCELLED · RECOGNISED (M3 · OQ194)", async () => {
      const d = await mkDep(); const t = await staffBook(d); const n = await staffBook(d); await checkin(t, 2); const closedAt = after(d, 1); await closeOk(d, { now: closedAt });
      await expectRev(t.id, 700_000, 45_794, "เดินทางไม่จ่าย"); eq((await duesOf(t.id)).map((x) => [x.status, N(x.amountSatang)]), [["OPEN", 820_000]], "งวดของคนเดินทาง");
      eq((await bk(n.id)).status, "NO_SHOW", "ไม่มา"); await settle(d, closedAt);
      eq([(await moneyRows(n.id)).length, (await duesOf(n.id)).map((x) => x.status), (await bk(n.id)).accountingState, (await duesOf(t.id)).map((x) => x.status)], [0, ["CANCELLED"], "RECOGNISED", ["OPEN"]], "หลังสรุป");
    });
    await st("EX-12", "[service] MINOR 4 ไม่มาที่รับเงิน 2 ใบ (300,000 + 520,000): RETAINED 2 แถว ต่อใบรับ (amount = ใบรับ − เก็บแทนของใบรับ · vat = vat ของใบรับ · refEventId) · Σ amount 700,000", async () => {
      const d = await mkDep(); const b = await staffBook(d); await payOk(b, 300_000); await payOk(b, 520_000); const closedAt = after(d, 1); await closeOk(d, { now: closedAt }); await settle(d, closedAt);
      const rc = await rcvOf(b.id); const rs = await retOf(b.id); eq(rc.length, 2, "ใบรับ");
      eq(rs.map((x) => [x.refEventId, N(x.amountSatang), N(x.vatSatang), x.idempotencyKey]).sort((a, c) => String(a[0]).localeCompare(String(c[0]))), rc.map((x) => [x.id, N(x.amountSatang) - N(x.passThroughSatang), N(x.vatSatang), `trips-ns:${b.id}:${String(x.id)}`]).sort((a, c) => String(a[0]).localeCompare(String(c[0]))), "ต่อใบรับ");
      eq(rs.reduce((a, x) => a + N(x.amountSatang), 0), 700_000, "Σ");
    });
  });

  // ═══════════════ ID idempotency / ชนกัน ═══════════════
  await group("ID", "idempotency/ชนกัน: กดปิดซ้ำ · พร้อมกัน ≥ 8 · งาน ∥ คน · planHash เก่า (B2) · สรุปไม่มาซ้ำ (M2) · แก้ไม่มา ∥ สรุป", () => needClose(["runTripAutoClose"]), async () => {
    const counts = async (d: D) => ({ close: (await closeRow(d)).length, rev: await countOf(`SELECT count(*)::int AS n FROM "TripMoneyEvent" e JOIN "TripBooking" b ON b.id = e."bookingId" WHERE b."departureId" = $1 AND e.kind IN ('REVENUE_RECOGNISED', 'RETAINED')`, [d.id]),
      ev: await countOf(`SELECT count(*)::int AS n FROM "OutboxEvent" o JOIN "TripBooking" b ON b.id = o.payload->>'bookingId' WHERE b."departureId" = $1 AND o.type = 'trips.booking.travelled'`, [d.id]),
      comm: (await q<Rec>(`SELECT c.status, c."earnedSatang", c."updatedAt"::text AS u FROM "AgentCommission" c JOIN "TripBooking" b ON b.id = c."bookingId" WHERE b."departureId" = $1 ORDER BY c.id`, [d.id])).map((x) => `${String(x.status)}|${String(x.earnedSatang)}|${String(x.u)}`),
      bk: (await q<Rec>(`SELECT status, version FROM "TripBooking" WHERE "departureId" = $1 ORDER BY id`, [d.id])).map((x) => `${String(x.status)}|${String(x.version)}`),
      audit: await countOf(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "targetId" = $1 OR "targetId" IN (SELECT id FROM "TripBooking" WHERE "departureId" = $1)`, [d.id]),
      outbox: await countOf(`SELECT count(*)::int AS n FROM "OutboxEvent" o JOIN "TripBooking" b ON b.id = o.payload->>'bookingId' WHERE b."departureId" = $1`, [d.id]),
      rows: (await q<Rec>(`SELECT 'b'||id||status||version||"updatedAt"::text||"accountingState" AS v FROM "TripBooking" WHERE "departureId" = $1 UNION ALL SELECT 'd'||x.id||x.status||x."paidSatang"||x."updatedAt"::text FROM "TripPaymentDue" x JOIN "TripBooking" b ON b.id = x."bookingId" WHERE b."departureId" = $1 UNION ALL SELECT 'm'||e.id||e."updatedAt"::text FROM "TripMoneyEvent" e JOIN "TripBooking" b ON b.id = e."bookingId" WHERE b."departureId" = $1 ORDER BY 1`, [d.id])).map((x) => String(x.v)) });
    await st("ID-1", "[service] กดปิดซ้ำด้วยคีย์เดิม ⇒ replayed · ไม่มีแถวปิด/แถวเงิน/คอมฯ/event/audit เพิ่ม · คีย์ใหม่ ⇒ ALREADY_CLOSED (MINOR 7)", async () => {
      const d = await mkDep(); const b1 = await directPaid(d); await linkBook("LD", d); await checkin(b1, 2);
      const pv = V(await preview(d), "preview"); const k = key("same"); V(await closeWith(d, pv.planHash, { key: k }), "ปิดครั้งแรก"); const c0 = await counts(d);
      const r2 = V(await closeWith(d, pv.planHash, { key: k }), "ปิดซ้ำคีย์เดิม"); eq(r2.replayed, true, "replayed"); eq(await counts(d), c0, "ไม่มีอะไรเพิ่ม");
      rej(await closeWith(d, pv.planHash, { key: key("new") }), "ALREADY_CLOSED", "คีย์ใหม่"); eq(await counts(d), c0, "ไม่มีอะไรเพิ่ม (คีย์ใหม่)");
    });
    await st("ID-2", "[service] ยิงปิดพร้อมกัน 10 คำขอ (คีย์ต่างกัน · planHash เดียวกัน) ⇒ สำเร็จจริง 1 · ที่เหลือ ALREADY_CLOSED/replayed · แถวปิด 1 · แถวรับรู้ = จำนวนที่เดินทาง · event 1 ต่อการจอง · ไม่มี 40P01 · จบภายใน 90 วิ", async () => {
      const d = await mkDep(); const bs = [await directPaid(d), await directPaid(d), await agencyBook("PTD", d), await linkBook("LD", d)]; for (const b of bs) await checkin(b, 2);
      const pv = V(await preview(d), "preview"); const rs = await withTimer(Promise.all(Array.from({ length: 10 }, () => closeWith(d, pv.planHash))), 90_000, "ปิดพร้อมกัน");
      ok(!rs.some(isDeadlock), `deadlock: ${fmt(rs.filter(isDeadlock)[0])}`); const won = rs.filter((r) => r.ok === true && R(r.value).replayed !== true);
      eq(won.length, 1, `สำเร็จจริง (${fmt(rs.map((r) => r.ok === true ? "ok" : String(reasonOf(r) ?? r.code)))})`);
      for (const r of rs.filter((x) => x.ok !== true)) rej(r, ["ALREADY_CLOSED", "BUSY"], "ที่แพ้");
      const c = await counts(d); eq([c.close, c.rev, c.ev], [1, 4, 4], "ผล");
    });
    await st("ID-3", "[service] ยิงปิดพร้อมกัน 8 คำขอคีย์เดียวกัน ⇒ ทุกคำขอ ok (1 จริง + replayed) · แถวปิด 1", async () => {
      const d = await mkDep(); const b = await directPaid(d); await checkin(b, 2); const pv = V(await preview(d), "preview"); const k = key("par");
      const rs = await withTimer(Promise.all(Array.from({ length: 8 }, () => closeWith(d, pv.planHash, { key: k }))), 90_000, "ปิดพร้อมกันคีย์เดียว");
      ok(!rs.some(isDeadlock), "deadlock"); eq([rs.filter((r) => r.ok === true).length, rs.filter((r) => r.ok === true && R(r.value).replayed !== true).length, (await closeRow(d)).length, (await revOf(b.id)).length], [8, 1, 1, 1], "ผล");
    });
    await st("ID-4", "[service] งานอัตโนมัติชนคนกด (ร้าน J X17 = 12 · รอบไม่สแกน): runTripAutoClose ∥ closeTrip ⇒ แถวปิด 1 · แถวรับรู้ 1 ต่อการจอง · คอมฯ EARNED ครั้งเดียว · event 1", async () => {
      const d = await mkDep("J"); const b = await directPaid(d); const a = await agencyBook("JPTC", d); const now = after(d, 12.5);
      const pv = V(await preview(d, { now, allTravelled: true }), "preview");
      const [rj, rc] = await withTimer(Promise.all([job(now, [tJ]), closeWith(d, pv.planHash, { now, allTravelled: true })]), 90_000, "งาน ∥ คน");
      ok(!isDeadlock(rj) && !isDeadlock(rc), "deadlock"); if (rc.ok !== true) rej(rc, ["ALREADY_CLOSED", "PLAN_CHANGED"], "คนกดแพ้");
      eq([(await closeRow(d)).length, (await revOf(b.id)).length, (await revOf(a.id)).length, (await evOf(b.id)).length, (await commOf(a.id)).status], [1, 1, 1, 1, "EARNED"], "ผล");
    });
    await st("ID-5", "[service] B2 planHash เก่า: ดูตัวอย่าง → เช็กอินการจองที่ 0 คน (commit) → ยืนยันด้วย hash เดิม ⇒ PLAN_CHANGED · ไม่มีแถวปิด · ดูตัวอย่างใหม่ → ปิดได้ และการจองนั้น TRAVELLED", async () => {
      const d = await mkDep(); const a = await directPaid(d); const b = await directPaid(d); await checkin(a, 2);
      const pv = V(await preview(d), "preview"); await checkin(b, 1);
      rej(await closeWith(d, pv.planHash), "PLAN_CHANGED", "hash เก่า"); eq((await closeRow(d)).length, 0, "ไม่มีแถวปิด");
      await closeOk(d); eq((await bk(b.id)).status, "TRAVELLED", "หลังดูใหม่");
    });
    await st("ID-6", "[service] B2 คำขอคืนเงินที่ commit ระหว่างดูตัวอย่างกับยืนยัน ⇒ PLAN_CHANGED หรือ OPEN_REFUND (ตรวจใต้ล็อก) · ไม่มีแถวปิด · ไม่มีการจอง TRAVELLED ที่มีคำขอเปิด", async () => {
      const d = await mkDep(); const a = await directPaid(d); const b = await directPaid(d); await checkin(a, 2); await checkin(b, 2);
      const pv = V(await preview(d), "preview");
      V(await call(T("cancelTripBooking"), staffCtx("oa", { unit: uA }), { bookingId: b.id, mode: "EXECUTE", reason: "ลูกค้าขอคืน ทดสอบ", reasonKind: "CUSTOMER", choice: "MONEY", idempotencyKey: key("cx") }), "คำขอคืน");
      rej(await closeWith(d, pv.planHash), ["PLAN_CHANGED", "OPEN_REFUND"], "ยืนยันหลังมีคำขอ"); eq([(await closeRow(d)).length, (await bk(b.id)).status], [0, "PAID"], "ไม่เปลี่ยน");
    });
    await st("ID-7", "[service] B2 แข่งจริง เช็กอิน ∥ ปิด 12 รอบ (บริการเช็กอินจริงของ a1): ไม่มีการจอง NO_SHOW ที่ checkedInPax ≥ 1 · ถ้าเช็กอิน APPLIED ก่อน ⇒ ปิด PLAN_CHANGED หรือการจอง TRAVELLED · ไม่มี 40P01", async () => {
      nb(fnOf("recordCheckinEvents", OPS), "บริการเช็กอิน (a1) ยังไม่มี"); const bad: string[] = [];
      for (let i = 0; i < 12; i++) {
        const d = await mkDep(); const a = await directPaid(d); const b = await directPaid(d); await checkin(a, 2); const pv = V(await preview(d), "preview");
        const [rc, rk] = await withTimer(Promise.all([closeWith(d, pv.planHash), checkinSvc(b, 2)]), 60_000, `รอบ ${i}`);
        if (isDeadlock(rc) || isDeadlock(rk)) bad.push(`${i}: deadlock`);
        const row = await bk(b.id); if (row.status === "NO_SHOW" && N(row.checkedInPax) >= 1) bad.push(`${i}: NO_SHOW ทั้งที่ checkedInPax ${String(row.checkedInPax)}`);
        if (rc.ok !== true) rej(rc, "PLAN_CHANGED", `รอบ ${i} ปิดแพ้`);
      }
      eq(bad, [], "แข่ง");
    });
    await st("ID-8", "[service] M2 งานสรุปไม่มารันซ้ำไม่เขียนเพิ่มและจบ: การจอง (1) จ่ายครบ (2) ไม่จ่าย (3) เอเจนซี่เก็บเงิน — รอบ 2 และรอบ 3 (เวลาถัดไป) ไม่มีแถวเงิน/คอมฯ/งวด/audit/outbox เปลี่ยน · accountingState = RECOGNISED", async () => {
      const d = await mkDep(); const bs = [await directPaid(d), await staffBook(d), await agencyBook("PTD", d)]; const closedAt = after(d, 1); await closeOk(d, { now: closedAt });
      await settle(d, closedAt); const c0 = await counts(d);
      await settle(d, closedAt, 1); await settle(d, closedAt, 30);
      eq(await counts(d), c0, "ไม่มีอะไรเพิ่ม (แถวการจอง/งวด/เงิน/คอมฯ/audit/outbox ของรอบ)");
      eq(await Promise.all(bs.map(async (b) => String((await bk(b.id)).accountingState))), ["RECOGNISED", "RECOGNISED", "RECOGNISED"], "ตัวบอกสรุปแล้ว");
    });
    await st("ID-9", "[service] M2 แก้ไม่มา ∥ งานสรุป ที่เส้นตาย (แก้ ณ deadline−1ms · งาน ณ deadline+1s) สำหรับ (1) จ่ายครบ (2) ไม่จ่าย (3) เอเจนซี่เก็บ ⇒ ผลมีได้แบบเดียว: TRAVELLED (งวดไม่ถูกยกเลิก · มีแถวรับรู้ · ไม่มี trips-ns) หรือ NO_SHOW สรุปแล้ว (แก้ได้ FIX_WINDOW_PASSED)", async () => {
      const bad: string[] = [];
      for (const kind of ["paid", "unpaid", "agency"] as const) for (let i = 0; i < 2; i++) {
        const d = await mkDep(); const b = kind === "paid" ? await directPaid(d) : kind === "unpaid" ? await staffBook(d) : await agencyBook("PTD", d); const closedAt = after(d, 1); await closeOk(d, { now: closedAt });
        const dl = new Date(closedAt.getTime() + X19H * HOUR);
        const [rf, rj] = await withTimer(Promise.all([fix(b, { u: "sf", now: new Date(dl.getTime() - 1) }), job(new Date(dl.getTime() + 1000), [tA])]), 60_000, `${kind} ${i}`);
        if (isDeadlock(rf) || isDeadlock(rj)) bad.push(`${kind}${i}: deadlock`);
        const row = await bk(b.id); const ns = await retOf(b.id);
        if (row.status === "TRAVELLED") { if ((await duesOf(b.id)).some((x) => x.status === "CANCELLED")) bad.push(`${kind}${i}: TRAVELLED แต่งวดถูกยกเลิก`); if (ns.length) bad.push(`${kind}${i}: TRAVELLED แต่มี trips-ns`); if ((await revOf(b.id)).length !== 1) bad.push(`${kind}${i}: ไม่มีแถวรับรู้`); if (rf.ok !== true) bad.push(`${kind}${i}: TRAVELLED แต่แก้ไม่ ok`); }
        else if (row.status === "NO_SHOW") { if (row.accountingState !== "RECOGNISED") bad.push(`${kind}${i}: NO_SHOW ไม่สรุป`); if (rf.ok === true || ![rf.code, reasonOf(rf)].includes("FIX_WINDOW_PASSED")) bad.push(`${kind}${i}: แก้ไม่ถูกปฏิเสธ FIX_WINDOW_PASSED ${fmt(rf)}`); }
        else bad.push(`${kind}${i}: สถานะ ${String(row.status)}`);
      }
      eq(bad, [], "แข่งที่เส้นตาย");
    });
    await st("ID-10", "[service] M2 noShowFixUntil ตรึงตอนปิด: แถวปิดมี noShowFixUntil = closedAt + 48 ชม. · ร้านเปลี่ยน X19 เป็น 0 หลังปิด ⇒ งาน ณ closedAt+1 ชม. ไม่สรุป · แก้ไม่มา ณ closedAt+2 ชม. ยังได้", async () => {
      const d = await mkDep(); const b = await directPaid(d); const closedAt = after(d, 1); await closeOk(d, { now: closedAt });
      eq(new Date(String((await closeRow(d))[0]?.noShowFixUntil)).getTime(), closedAt.getTime() + X19H * HOUR, "noShowFixUntil");
      await setV(tA, [uSet(uA, "trips.ops.noShowFixHours", 0)]);
      try { await job(new Date(closedAt.getTime() + HOUR), [tA]); eq([(await bk(b.id)).accountingState, (await retOf(b.id)).length], ["NONE", 0], "ไม่สรุปตามค่าตั้งใหม่"); V(await fix(b, { u: "sf", now: new Date(closedAt.getTime() + 2 * HOUR) }), "แก้ไม่มา"); eq((await bk(b.id)).status, "TRAVELLED", "หลังแก้"); }
      finally { await setV(tA, [uSet(uA, "trips.ops.noShowFixHours", X19H)]); }
    });
  });

  // ═══════════════ NS ไม่มา / มาบางคน / 48 ชม. / แก้ไม่มา ═══════════════
  await group("NS", "ไม่มา · มาบางคน · 48 ชม. · แก้ไม่มา · เงื่อนไขการปิด", () => needClose(["runTripAutoClose"]), async () => {
    await st("NS-1", "[service] แถวปิด: closedByKind STAFF · closedById = ผู้กด · closedAt = now · planHash = ของหน้าตัวอย่าง · travelledCount/noShowCount ณ ตอนปิด (มา 2 การจอง · ไม่มา 1)", async () => {
      const d = await mkDep(); const a = await directPaid(d); const b = await directPaid(d); await directPaid(d); await checkin(a, 2); await checkin(b, 1); const now = after(d, 1);
      const { pv } = await closeOk(d, { u: "sc", now }); const c = (await closeRow(d))[0] ?? {};
      eq([c.closedByKind, c.closedById, new Date(String(c.closedAt)).getTime(), c.planHash, N(c.travelledCount), N(c.noShowCount)], ["STAFF", USR.sc, now.getTime(), pv.planHash, 2, 1], "แถวปิด");
    });
    await st("NS-2", "[service] OQ178 มาบางคน (1 จาก 2) ⇒ ทั้งการจอง TRAVELLED · รับรู้เต็ม 700,000 · ไม่คืนอัตโนมัติ (ไม่มี REFUNDED/RETAINED)", async () => {
      const d = await mkDep(); const b = await directPaid(d); await checkin(b, 1); await closeOk(d); await expectRev(b.id, 700_000, 45_794, "มาบางคน");
      eq((await moneyRows(b.id)).filter((x) => ["REFUNDED", "RETAINED"].includes(String(x.kind))).length, 0, "ไม่คืน");
    });
    await st("NS-3", "[service] ทุกการจอง 0 คน + ไม่มีเหตุการณ์เช็กอินเลย: ไม่ติ๊ก ⇒ ทุกการจอง NO_SHOW · ติ๊ก \"ทุกคนเดินทาง\" ⇒ ทุกการจอง TRAVELLED · รอบที่มีเหตุการณ์เช็กอิน ติ๊กไม่ได้ · ดูตัวอย่างบอก hasCheckinEvents", async () => {
      const d1 = await mkDep(); const x = [await directPaid(d1), await staffBook(d1)]; await closeOk(d1); eq(await Promise.all(x.map(async (b) => (await bk(b.id)).status)), ["NO_SHOW", "NO_SHOW"], "ไม่ติ๊ก");
      const d2 = await mkDep(); const y = [await directPaid(d2), await staffBook(d2)]; await closeOk(d2, { allTravelled: true }); eq(await Promise.all(y.map(async (b) => (await bk(b.id)).status)), ["TRAVELLED", "TRAVELLED"], "ติ๊ก");
      const d3 = await mkDep(); const z = await directPaid(d3); await directPaid(d3); await checkin(z, 2);
      const pv = await preview(d3, { allTravelled: true }); const r = pv.ok === true ? await closeWith(d3, R(pv.value).planHash, { allTravelled: true }) : pv; ok(r.ok === false, `มีเหตุการณ์แล้วติ๊กได้: ${fmt(r)}`); eq((await closeRow(d3)).length, 0, "ไม่มีแถวปิด");
      const pd = await preview(d3); eq(R(pd.value).hasCheckinEvents, true, "hasCheckinEvents รอบมีสแกน"); const pn = await preview(await mkDep()); eq(R(pn.value).hasCheckinEvents, false, "hasCheckinEvents รอบไม่สแกน");
    });
    await st("NS-4", "[service] ไม่มา ก่อนพ้น 48 ชม.: คอมฯ ยัง PENDING · ไม่มีแถวเงิน · แก้ไม่มา (sf · ภายในช่วง) ⇒ TRAVELLED + รับรู้ 700,000/45,794 + คอมฯ EARNED + event 1 · แก้ซ้ำคีย์เดิม ⇒ ไม่มีอะไรเพิ่ม", async () => {
      const d = await mkDep(); const b = await linkBook("LD", d); const closedAt = after(d, 1); await closeOk(d, { now: closedAt });
      eq([(await bk(b.id)).status, (await commOf(b.id)).status, (await moneyRows(b.id)).length], ["NO_SHOW", "PENDING", 1], "หลังปิด");
      const k = key("fx"); V(await fix(b, { u: "sf", now: new Date(closedAt.getTime() + 47 * HOUR), key: k }), "แก้ไม่มา"); await expectRev(b.id, HAND.E3.rev, HAND.E3.vat, "หลังแก้");
      eq([(await commOf(b.id)).status, N((await commOf(b.id)).earnedSatang), (await evOf(b.id)).length], ["EARNED", HAND.E3.C, 1], "คอมฯ/event");
      const r2 = await fix(b, { u: "sf", now: new Date(closedAt.getTime() + 47 * HOUR), key: k }); ok(r2.ok === true || [r2.code, reasonOf(r2)].some((x) => ["ALREADY_FIXED", "BAD_STATE", "STATE_CONFLICT"].includes(String(x))), `แก้ซ้ำ: ${fmt(r2)}`);
      eq([(await revOf(b.id)).length, (await evOf(b.id)).length], [1, 1], "ไม่มีอะไรเพิ่ม");
    });
    await st("NS-5", "[service] แก้ไม่มาหลังพ้นช่วง (closedAt + 48 ชม. พอดี) ⇒ FIX_WINDOW_PASSED · แก้การจองที่ TRAVELLED ⇒ ปฏิเสธ (ไม่มีทาง TRAVELLED → NO_SHOW/แก้ซ้ำ) · การจองที่ยังไม่ปิด ⇒ ปฏิเสธ", async () => {
      const d = await mkDep(); const a = await directPaid(d); const b = await directPaid(d); await checkin(a, 2); const closedAt = after(d, 1); await closeOk(d, { now: closedAt });
      rej(await fix(b, { u: "sf", now: new Date(closedAt.getTime() + X19H * HOUR) }), "FIX_WINDOW_PASSED", "พ้นช่วง"); eq((await bk(b.id)).status, "NO_SHOW", "ยัง NO_SHOW");
      const ra = await fix(a, { u: "sf", now: new Date(closedAt.getTime() + HOUR) }); ok(ra.ok !== true, `แก้ TRAVELLED ได้: ${fmt(ra)}`); eq((await bk(a.id)).status, "TRAVELLED", "ยัง TRAVELLED");
      const d2 = await mkDep(); const c = await directPaid(d2); const rc = await fix(c, { u: "sf", now: after(d2, 1) }); ok(rc.ok !== true, `แก้การจองที่รอบยังไม่ปิด: ${fmt(rc)}`); eq((await bk(c.id)).status, "PAID", "คงเดิม");
    });
    await st("NS-6", "[service] HOLD/PENDING ไม่ถูกแตะ (ปล่อยให้ตัวกวาดเดิม): การจองถือ (ยังไม่จ่าย) ในรอบที่ปิด ⇒ สถานะ/version เดิม · ไม่มีแถวเงิน", async () => {
      const d = await mkDep(); const a = await directPaid(d); const h = await pubHold(d); await checkin(a, 2); const v0 = await bk(h.id); await closeOk(d);
      const v1 = await bk(h.id); eq([v1.status, v1.version, (await moneyRows(h.id)).length], [v0.status, v0.version, 0], "HOLD");
    });
    await st("NS-7", "[service] เงื่อนไข: ก่อน startsAt ⇒ BEFORE_START · รอบ CANCELLED ⇒ CANCELLED · ระหว่าง startsAt–endsAt ไม่ส่ง confirmEarly ⇒ BEFORE_END · ส่ง confirmEarly ⇒ ปิดได้ (MINOR 10)", async () => {
      const d = await mkDep(); const a = await directPaid(d); await checkin(a, 2);
      const early = new Date(d.startsAt.getTime() - MIN); const pe = await preview(d, { now: early }); rej(pe.ok === true ? await closeWith(d, R(pe.value).planHash, { now: early }) : pe, ["BEFORE_START", "NOT_STARTED"], "ก่อนเริ่ม");
      const mid = new Date(d.startsAt.getTime() + HOUR); const pm = V(await preview(d, { now: mid }), "preview กลางทริป"); rej(await closeWith(d, pm.planHash, { now: mid }), ["BEFORE_END", "BEFORE_END_ACK"], "ไม่ติ๊ก");
      V(await closeWith(d, pm.planHash, { now: mid, ack: true }), "ติ๊กแล้ว"); eq((await bk(a.id)).status, "TRAVELLED", "ปิดกลางทริป");
      const dc = await mkDep(); V(await call(T("cancelDepartureWithBookings"), shop(), { unitId: uA, departureId: dc.id, expectedVersion: 0, kind: "EXTERNAL", reason: "คลื่นลมแรง ทดสอบ", confirmBookings: 0, idempotencyKey: key("cd") }, { now: NOW }), "ยกเลิกรอบ");
      const pc = await preview(dc); rej(pc.ok === true ? await closeWith(dc, R(pc.value).planHash) : pc, ["CANCELLED", "DEPARTURE_CANCELLED"], "รอบยกเลิก"); eq((await closeRow(dc)).length, 0, "ไม่มีแถวปิด");
    });
    await st("NS-9", "[service] แผนที่มี \"ไม่มา\" ต้องยืนยัน (confirmNoShow: true ตาม 12b §5) — ไม่ส่ง ⇒ ปฏิเสธ ไม่มีแถวปิด · ส่ง ⇒ ปิดได้ · แผนที่ไม่มีไม่มาไม่ต้องส่ง", async () => {
      const d = await mkDep(); const a = await directPaid(d); await directPaid(d); await checkin(a, 2); const pv = V(await preview(d), "preview");
      const r = await closeWith(d, pv.planHash, { noConfirmNoShow: true }); ok(r.ok === false, `ปิดได้โดยไม่ยืนยันไม่มา: ${fmt(r)}`); eq((await closeRow(d)).length, 0, "ไม่มีแถวปิด");
      V(await closeWith(d, pv.planHash), "ยืนยันแล้ว"); const d2 = await mkDep(); const b = await directPaid(d2); await checkin(b, 2); const p2 = V(await preview(d2), "preview 2"); V(await closeWith(d2, p2.planHash, { noConfirmNoShow: true }), "ไม่มีไม่มา");
    });
    await st("NS-8", "[service] M7 เหตุการณ์เช็กอินที่มาหลังปิด (บริการ a1) ⇒ LATE_AFTER_CLOSE · การจองยัง NO_SHOW · checkedInPax ไม่เปลี่ยน · ไม่มีแถวเงินใหม่", async () => {
      nb(fnOf("recordCheckinEvents", OPS), "บริการเช็กอิน (a1) ยังไม่มี");
      const d = await mkDep(); const a = await directPaid(d); const b = await directPaid(d); await checkin(a, 2); await closeOk(d);
      const r = await checkinSvc(b, 2, after(d, 3)); ok(fmt(r).includes("LATE_AFTER_CLOSE"), `ผลต้อง LATE_AFTER_CLOSE: ${fmt(r)}`);
      const row = await bk(b.id); eq([row.status, N(row.checkedInPax), (await moneyRows(b.id)).length], ["NO_SHOW", 0, 1], "ไม่เปลี่ยน");
      eq(await countOf(`SELECT count(*)::int AS n FROM "TripCheckinEvent" WHERE "bookingId" = $1 AND result = 'LATE_AFTER_CLOSE'`, [b.id]), 1, "แถว LATE");
    });
  });

  // ═══════════════ RF คำขอคืนเงินค้างกั้นการปิด ═══════════════
  await group("RF", "คำขอคืนเงินค้างกั้นการปิด (OQ190 · B2)", () => needClose(), async () => {
    const reqRefund = async (b: Bk) => { V(await call(T("cancelTripBooking"), staffCtx("oa", { unit: b.d.unit }), { bookingId: b.id, mode: "EXECUTE", reason: "ลูกค้าขอคืน ทดสอบ", reasonKind: "CUSTOMER", choice: "MONEY", idempotencyKey: key("cx") }), "คำขอคืน"); return String((await q<Rec>(`SELECT id FROM "TripRefundRequest" WHERE "bookingId" = $1 ORDER BY "createdAt" DESC LIMIT 1`, [b.id]))[0]?.id ?? ""); };
    await st("RF-1", "[service] คำขอคืน REQUESTED ในรอบ ⇒ ดูตัวอย่างแสดงรายการ/ปิด ⇒ OPEN_REFUND พร้อมรายการ bookingId · ไม่มีแถวปิด · ไม่มีการจองเปลี่ยน", async () => {
      const d = await mkDep(); const a = await directPaid(d); const b = await directPaid(d); await checkin(a, 2); await checkin(b, 2); await reqRefund(b);
      const pv = await preview(d); const r = pv.ok === true ? await closeWith(d, R(pv.value).planHash) : pv; rej(r, "OPEN_REFUND", "ปิด"); ok(fmt(r).includes(b.id) || fmt(pv).includes(b.id), `รายการไม่มี ${b.id}: ${fmt(r)}`);
      eq([(await closeRow(d)).length, (await bk(a.id)).status, (await bk(b.id)).status], [0, "PAID", "PAID"], "ไม่เปลี่ยน");
    });
    await st("RF-2", "[service] สถานะ FAILED (ฟิกซ์เจอร์ SQL) ยังกั้น · ถอนคำขอ (WITHDRAWN) แล้ว ⇒ ปิดได้ · การจอง TRAVELLED", async () => {
      const d = await mkDep(); const b = await directPaid(d); await checkin(b, 2); const rq = await reqRefund(b);
      await q(`UPDATE "TripRefundRequest" SET status = 'FAILED' WHERE id = $1`, [rq]); const pv = await preview(d); rej(pv.ok === true ? await closeWith(d, R(pv.value).planHash) : pv, "OPEN_REFUND", "FAILED");
      await q(`UPDATE "TripRefundRequest" SET status = 'WITHDRAWN' WHERE id = $1`, [rq]); await closeOk(d); eq((await bk(b.id)).status, "TRAVELLED", "หลังถอน");
    });
  });

  // ═══════════════ LT ขายหลังปิด (M4) ═══════════════
  await group("LT", "การจองที่กลายเป็นขายแล้วหลังรอบปิด · closeLateBooking (M4)", () => needClose(["closeLateBooking", "listTripsAwaitingClose", "runTripAutoClose"]), async () => {
    const mkLate = async () => { const d = await mkDep(); const a = await directPaid(d); const h = await pubHold(d); await checkin(a, 2); const { pv } = await closeOk(d); ok(fmt(pv).includes(h.id), "ดูตัวอย่างไม่แสดง HOLD เป็นรายการยังไม่จบ"); await payOk(h, 820_000, { now: new Date(NOW.getTime() + 5 * MIN) }); eq((await bk(h.id)).status, "PAID", "HOLD จ่ายหลังปิด"); return { d, h }; };
    await st("LT-1", "[service] HOLD ที่จ่ายหลังปิด ⇒ PAID บนรอบที่ปิดแล้ว · งานอัตโนมัติไม่เปลี่ยนเอง · อยู่ในรายการรอปิด reason LATE_SALE พร้อม bookingId", async () => {
      const { d, h } = await mkLate(); const now = after(d, 3); await job(now, [tA]);
      eq((await bk(h.id)).status, "PAID", "งานไม่เปลี่ยน"); const it = hasReason(await awaiting(d, now), d, /late.?sale/i); ok(it.length === 1 && JSON.stringify(it).includes(h.id), `รายการรอปิด: ${fmt(it)}`);
    });
    await st("LT-2", "[service] closeLateBooking TRAVELLED ⇒ รับรู้ 700,000/45,794 · event 1 · ซ้ำคีย์เดิม ⇒ ไม่มีอะไรเพิ่ม · หายจากรายการ LATE_SALE", async () => {
      const { d, h } = await mkLate(); const now = after(d, 3); const k = key("lt"); V(await late(h, "TRAVELLED", { now, key: k }), "closeLateBooking");
      await expectRev(h.id, 700_000, 45_794, "ขายหลังปิด"); eq((await evOf(h.id)).length, 1, "event"); V(await late(h, "TRAVELLED", { now, key: k }), "ซ้ำ"); eq([(await revOf(h.id)).length, (await evOf(h.id)).length], [1, 1], "ไม่เพิ่ม");
      eq(hasReason(await awaiting(d, now), d, /late.?sale/i).filter((x) => JSON.stringify(x).includes(h.id)).length, 0, "หายจากรายการ");
    });
    await st("LT-3", "[service] closeLateBooking NO_SHOW ⇒ ช่วงแก้นับจากเวลากดของการจองนี้ (ไม่ใช่ของรอบ): งาน ณ เวลากด + 47 ชม. ไม่สรุป · + 48 ชม. 1 นาที ⇒ RETAINED 700,000", async () => {
      const { d, h } = await mkLate(); const t0 = after(d, 100); const rl = V(await late(h, "NO_SHOW", { now: t0 }), "closeLateBooking NO_SHOW"); eq([(await bk(h.id)).status, new Date(String(rl.noShowFixUntil ?? R(rl.booking).noShowFixUntil)).getTime()], ["NO_SHOW", t0.getTime() + X19H * HOUR], "สถานะ · noShowFixUntil ของการจอง (D8)");
      await job(new Date(t0.getTime() + 47 * HOUR), [tA]); eq((await retOf(h.id)).length, 0, "ก่อนพ้น");
      await job(new Date(t0.getTime() + X19H * HOUR + MIN), [tA]); eq((await retOf(h.id)).map((x) => N(x.amountSatang)), [700_000], "หลังพ้น");
    });
    await st("LT-4", "[service] closeLateBooking ปฏิเสธ: รอบยังไม่ปิด ⇒ NOT_CLOSED · การจอง HOLD ⇒ ปฏิเสธ · ผู้ไม่มีสิทธิ์ trips.trip.close ⇒ FORBIDDEN", async () => {
      const d = await mkDep(); const a = await directPaid(d); rej(await late(a, "TRAVELLED", { now: after(d, 1) }), "NOT_CLOSED", "ยังไม่ปิด");
      const { d: d2, h } = await mkLate(); const h2 = await pubHold(d2); ok((await late(h2, "TRAVELLED", { now: after(d2, 2) })).ok !== true, "HOLD ปิดได้");
      rej(await late(h, "TRAVELLED", { u: "s0", now: after(d2, 2) }), ["FORBIDDEN", "NOT_FOUND"], "ไม่มีสิทธิ์"); eq((await bk(h.id)).status, "PAID", "คงเดิม");
    });
  });

  // ═══════════════ AU งานอัตโนมัติ ═══════════════
  await group("AU", "งานอัตโนมัติ trips.autoClose (X17 ปิดเอง · สรุปไม่มาทุกร้าน M8 · รอปิดทริป · คอมฯ ของรอบที่ร้านยกเลิก)", () => needClose(["runTripAutoClose", "listTripsAwaitingClose"]), async () => {
    await st("AU-1", "[service] รอบไม่สแกนเลย (ร้าน J X17 = 12): endsAt + 11 ชม. ⇒ ไม่ปิด · + 12 ชม. 1 นาที ⇒ ปิดเอง SYSTEM (closedById ว่าง) · ทุกการจองที่เข้าเกณฑ์ TRAVELLED · HOLD ไม่ถูกแตะ", async () => {
      const d = await mkDep("J"); const a = await directPaid(d); const u = await staffBook(d); const h = await pubHold(d);
      await job(after(d, 11), [tJ]); eq((await closeRow(d)).length, 0, "ก่อน X17");
      await job(after(d, 12 + 1 / 60), [tJ]); const c = (await closeRow(d))[0] ?? {};
      eq([c.closedByKind, c.closedById ?? null, (await bk(a.id)).status, (await bk(u.id)).status, (await bk(h.id)).status], ["SYSTEM", null, "TRAVELLED", "TRAVELLED", "HOLD"], "ปิดเอง");
    });
    await st("AU-2", "[service] รอบสแกนบางส่วน ⇒ ไม่ปิด (SYSTEM ทำ NO_SHOW ไม่ได้) · สถานะการจองไม่เปลี่ยน · อยู่ในรายการรอปิด reason PARTIAL_SCAN", async () => {
      const d = await mkDep("J"); const a = await directPaid(d); const b = await directPaid(d); await checkin(a, 2); const now = after(d, 13);
      await job(now, [tJ]); eq([(await closeRow(d)).length, (await bk(a.id)).status, (await bk(b.id)).status], [0, "PAID", "PAID"], "ไม่ปิด");
      ok(hasReason(await awaiting(d, now), d, /partial/i).length === 1, "ไม่อยู่ในรายการรอปิด (partial)");
    });
    await st("AU-3", "[service] M8-1 ร้าน A (X17 = null): รอบไม่สแกนไม่ถูกปิดเอง · แต่ NO_SHOW ที่พ้น noShowFixUntil ถูกสรุป (ไม่ขึ้นกับ X17)", async () => {
      const d1 = await mkDep(); await directPaid(d1); await job(after(d1, 200), [tA]); eq((await closeRow(d1)).length, 0, "X17 null ไม่ปิด");
      const d2 = await mkDep(); const b = await directPaid(d2); const closedAt = after(d2, 1); await closeOk(d2, { now: closedAt }); await settle(d2, closedAt);
      eq([(await bk(b.id)).accountingState, (await retOf(b.id)).length], ["RECOGNISED", 1], "สรุปไม่มา");
    });
    await st("AU-4", "[service] M8-2 รอบที่ endsAt + 72 ชม. ยังไม่ปิด ⇒ รายการรอปิด reason OVERDUE (ร้าน A ที่ไม่ปิดเอง) · ก่อน 72 ชม. ไม่อยู่ (ถ้าไม่มีเหตุอื่น)", async () => {
      const d = await mkDep(); await directPaid(d);
      eq(hasReason(await awaiting(d, after(d, 71)), d, /overdue/i).length, 0, "ขึ้นก่อน 72 ชม.");
      eq(hasReason(await awaiting(d, after(d, 73)), d, /overdue/i).length, 1, "ไม่ขึ้นหลัง 72 ชม.");
    });
    await st("AU-5", "[service] M8-3 รอบที่ร้านยกเลิก (ร้าน J): คอมฯ ของการจองที่ยกเลิก — NETTED A23 ปิด คืน 50% ⇒ EARNED 52,500 · ลิงก์ที่ไม่เคยจ่าย ⇒ VOID — เฉพาะเมื่อ startsAt ผ่าน · ไม่สร้างแถวปิด · ไม่แตะการจอง", async () => {
      const d = await mkDep("J", { date: "2026-11-30" }); const a = await agencyBook("JPTC", d); const l = await linkBook("JLCB", d, 0);
      const qq = V(await call(T("cancelAgencyBooking"), staffCtx("oj", { unit: uJ }), { bookingId: a.id, mode: "QUOTE", reasonKind: "CUSTOMER", reason: "ลูกค้ายกเลิก ทดสอบ" }), "QUOTE");
      V(await call(T("cancelAgencyBooking"), staffCtx("oj", { unit: uJ }), { bookingId: a.id, mode: "EXECUTE", reasonKind: "CUSTOMER", reason: "ลูกค้ายกเลิก ทดสอบ", expectedVersion: N((await bk(a.id)).version), idempotencyKey: key("acx"), expectedCancellationSatang: N(qq.cancellationSatang ?? R(qq.quote).cancellationSatang) }), "EXECUTE");
      V(await call(T("cancelTripBooking"), staffCtx("oj", { unit: uJ }), { bookingId: l.id, mode: "EXECUTE", reason: "ยกเลิก ทดสอบ", reasonKind: "CUSTOMER", idempotencyKey: key("lcx") }), "ยกเลิก HOLD ลิงก์");
      eq([N((await commOf(a.id)).clawbackSatang), (await commOf(a.id)).status, (await commOf(l.id)).status], [HAND.CX50.Cr, "PENDING", "PENDING"], "ฟิกซ์เจอร์ก่อนยกเลิกรอบ");
      V(await call(T("cancelDepartureWithBookings"), shop("oj", tJ), { unitId: uJ, departureId: d.id, expectedVersion: N((await q<Rec>(`SELECT version FROM "TripDeparture" WHERE id = $1`, [d.id]))[0]?.version), kind: "EXTERNAL", reason: "คลื่นลมแรง ทดสอบ", confirmBookings: 0, idempotencyKey: key("cd") }, { now: NOW }), "ยกเลิกรอบ");
      const b0 = [await bk(a.id), await bk(l.id)].map((x) => `${String(x.status)}|${String(x.version)}`);
      await job(new Date(d.startsAt.getTime() - HOUR), [tJ]); eq([(await commOf(a.id)).status, (await commOf(l.id)).status], ["PENDING", "PENDING"], "ก่อน startsAt");
      await job(new Date(d.startsAt.getTime() + MIN), [tJ]); const ca = await commOf(a.id), cl = await commOf(l.id);
      eq([ca.status, N(ca.earnedSatang), N(ca.earnedVatSatang), cl.status, cl.earnedSatang ?? null, (await closeRow(d)).length, [await bk(a.id), await bk(l.id)].map((x) => `${String(x.status)}|${String(x.version)}`)], ["EARNED", HAND.CX50.earned, 0, "VOID", null, 0, b0], "หลัง startsAt");
    });
    await st("AU-6", "[service] แยกร้าน: งานที่ระบุ tenantIds [ร้าน B] ไม่ปิดรอบของร้าน J ที่เข้าเกณฑ์ · signal ที่ยกเลิกแล้ว ⇒ ไม่ปิดอะไร", async () => {
      const d = await mkDep("J"); await directPaid(d); await job(after(d, 13), [tB]); eq((await closeRow(d)).length, 0, "ข้ามร้าน");
      const ac = new AbortController(); ac.abort(); await job(after(d, 13), [tJ], { signal: ac.signal }); eq((await closeRow(d)).length, 0, "signal");
      await job(after(d, 13), [tJ]); eq((await closeRow(d)).length, 1, "งานปกติปิดได้ (positive control)");
    });
    await st("AU-7", "[code] งานลงทะเบียน minute-jobs ชื่อ \"trips.autoClose\" เรียก runTripAutoClose (ทางเข้าข้ามร้านอยู่ trips/jobs.ts เท่านั้น · CC :946) · everyMinutes 60", () => {
      const m = stripComments(read("src/lib/platform/minute-jobs.ts")); const i = m.indexOf("\"trips.autoClose\""); ok(i >= 0, "ไม่ลงทะเบียน trips.autoClose");
      const blk = m.slice(i, i + 500); ok(/runTripAutoClose/.test(blk) && /everyMinutes:\s*60\b/.test(blk), `บล็อก: ${blk.slice(0, 200)}`);
      ok(/export\s+async\s+function\s+runTripAutoClose/.test(stripComments(read("src/lib/modules/trips/jobs.ts"))), "jobs.ts ไม่มี runTripAutoClose");
    });
  });

  // ═══════════════ PY รับเงินค้างหลังเดินทาง (B1) ═══════════════
  await group("PY", "รับเงินค้างหลังเดินทาง (มติ B1: payableStatusGate เฉพาะ TRAVELLED · สถานะคงเดิม · ทางพนักงานเท่านั้น)", () => needClose(), async () => {
    let tv: Bk | null = null;
    await st("PY-1", "[service] TRAVELLED ค้าง 915,000 (4ก): รับ 500,000 ⇒ ok · สถานะคง TRAVELLED · paid 815,000 · ยิง trips.payment.received · ไม่ยิง trips.booking.part_paid/paid เพิ่ม · แถวรับรู้ไม่เปลี่ยน", async () => {
      const d = await mkDep("D"); const b = await staffBook(d, { adults: 3 }); await payOk(b, HAND.E4a.dep); await checkin(b, 2); const t = after(d, 1); await closeOk(d, { now: t }); tv = b;
      const pp0 = (await evOf(b.id, "trips.booking.part_paid")).length, rv0 = await revOf(b.id), rc0 = (await evOf(b.id, "trips.payment.received")).length;
      await payOk(b, 500_000, { now: after(d, 2) }); const row = await bk(b.id);
      eq([row.status, N(row.paidSatang), (await evOf(b.id, "trips.booking.part_paid")).length, (await evOf(b.id, "trips.payment.received")).length > rc0, await revOf(b.id)], ["TRAVELLED", 815_000, pp0, true, rv0], "หลังรับ");
    });
    await st("PY-2", "[service] รับจนครบ 415,000 ⇒ ยัง TRAVELLED · paid 1,230,000 · ไม่มี event trips.booking.paid · รับเกิน 1 สตางค์ ⇒ ปฏิเสธ (OVERPAYMENT/NOTHING_DUE) ไม่มีแถว RECEIVED เพิ่ม", async () => {
      ok(tv, "PY-1 ไม่ผ่าน"); const b = tv as Bk; await payOk(b, 415_000, { now: after(b.d, 3) });
      eq([(await bk(b.id)).status, N((await bk(b.id)).paidSatang), (await evOf(b.id, "trips.booking.paid")).length], ["TRAVELLED", HAND.E4a.payable, 0], "ครบ");
      const n0 = (await rcvOf(b.id)).length; const r = await pay(b, 1, { now: after(b.d, 4) }); ok(r.ok === false, `รับเกินได้: ${fmt(r)}`); eq((await rcvOf(b.id)).length, n0, "ไม่มีใบรับเพิ่ม");
    });
    await st("PY-3", "[service] NO_SHOW ⇒ รับเงินไม่ได้ (STATE_CONFLICT NOT_PAYABLE) ทั้งก่อนและหลังสรุป · QR พนักงาน (bookingId) ⇒ ปฏิเสธ", async () => {
      const d = await mkDep(); const b = await staffBook(d); const closedAt = after(d, 1); await closeOk(d, { now: closedAt }); eq((await bk(b.id)).status, "NO_SHOW", "ฟิกซ์เจอร์");
      rej(await pay(b, 100_000, { now: after(d, 2) }), "NOT_PAYABLE", "ก่อนสรุป");
      ok((await call(T("tripPaymentIntent"), staffCtx("oa", { unit: uA, now: after(d, 2) }), { bookingId: b.id })).ok !== true, "QR พนักงานของ NO_SHOW");
      await settle(d, closedAt); rej(await pay(b, 100_000, { now: after(d, 60) }), "NOT_PAYABLE", "หลังสรุป"); eq((await rcvOf(b.id)).length, 0, "ไม่มีใบรับ");
    });
    await st("PY-4", "[service] มติ B1 (บรรทัดผู้คุม): ทางลูกค้าไม่เปิดเพิ่ม — QR ผ่าน publicToken ของการจอง TRAVELLED ที่ค้าง ⇒ ปฏิเสธ · พนักงานรับได้ (positive control)", async () => {
      const d = await mkDep(); const b = await staffBook(d); await checkin(b, 2); await closeOk(d); const tok = P(TRI, "bookingPublicToken")(b.id); ok(typeof tok === "string", "ไม่มี token");
      const ckey = ck(); const r = await call(T("tripPaymentIntent"), pubCtx(ckey, uA, after(d, 2)), { publicToken: tok }); ok(r.ok !== true, `QR ลูกค้าออกได้: ${fmt(r).slice(0, 160)}`);
      await payOk(b, 100_000, { now: after(d, 2) }); eq((await bk(b.id)).status, "TRAVELLED", "พนักงานรับได้");
    });
  });

  // ═══════════════ AR ลูกหนี้หลังเดินทางปรากฏ (M6) ═══════════════
  await group("AR", "ลูกหนี้หลังเดินทางปรากฏ (M6): ปุ่มรับเงิน · งานทวงไม่ยกเลิก/ปล่อยที่นั่ง", () => needClose(), async () => {
    await st("AR-1", "[service] จอการจอง (loadBookingDetailVM): TRAVELLED มีงวดเปิด ⇒ actions.pay = true · TRAVELLED จ่ายครบ ⇒ false · NO_SHOW ⇒ false", async () => {
      const d = await mkDep(); const owe = await staffBook(d); const full = await directPaid(d); const ns = await staffBook(d); await checkin(owe, 2); await checkin(full, 2); await closeOk(d);
      const pay0 = async (b: Bk) => { const r = await call(T("loadBookingDetailVM"), shop(), { unitId: uA, bookingId: b.id }, { now: after(d, 2) }); ok(r.ok === true, `VM: ${fmt(r)}`); return R(R(r.vm).actions).pay; };
      eq([await pay0(owe), await pay0(full), await pay0(ns)], [true, false, false], "ปุ่มรับเงิน");
    });
    await st("AR-2", "[service] งานงวด (runPaymentDue · ร้าน J) หลังเลยกำหนดของการจอง TRAVELLED ค้างจ่าย ⇒ สถานะคง TRAVELLED · งวดไม่ CANCELLED · ไม่มีคำขอคืนเงิน (ไม่ AUTO_RELEASE)", async () => {
      const d = await mkDep("J"); const b = await staffBook(d); await closeOk(d, { allTravelled: true });
      for (const h of [24, 24 * 10]) await withTimer(call(T("runPaymentDue"), after(d, h), { tenantIds: [tJ] }), 90_000, "runPaymentDue");
      eq([(await bk(b.id)).status, (await duesOf(b.id)).some((x) => x.status === "CANCELLED"), await countOf(`SELECT count(*)::int AS n FROM "TripRefundRequest" WHERE "bookingId" = $1`, [b.id])], ["TRAVELLED", false, 0], "ลูกหนี้คงอยู่");
    });
    await st("AR-3", "[service] t1.7: การจองตรงค้างจ่ายที่เดินทาง — ยอดขาย/VAT ของรายงานเท่าเดิม (ยอดค้างของรายงานเป็นตัวเลขตามสถานะ = ข้อกำกวม M6 · บันทึก INFO)", async () => {
      const d = await mkDep(); const b = await staffBook(d); const rp = async () => { const r = await call(T("loadTripReportVM"), shop(), { unitId: uA, from: bkkYmd(d.startsAt), to: bkkYmd(d.startsAt) }, { now: after(d, 5) }); ok(r.ok === true, `report: ${fmt(r)}`); return R(r.vm); };
      const flat = (v: unknown) => JSON.stringify(v).match(/"(salesSatang|vatSatang|outstandingSatang)":-?\d+/g) ?? [];
      const a0 = flat(await rp()); await checkin(b, 2); await closeOk(d); const a1 = flat(await rp());
      eq([a0.filter((x) => !x.includes("outstanding")), a1.filter((x) => !x.includes("outstanding"))].map((x) => x.join(",")), [a0.filter((x) => !x.includes("outstanding")).join(","), a0.filter((x) => !x.includes("outstanding")).join(",")], "ยอดขาย/VAT");
      INFO.push(`AR-3 (M6 กำกวม): ยอดค้างในรายงาน T1.7 ก่อน ${a0.filter((x) => x.includes("outstanding")).slice(0, 2).join(" ")} → หลัง ${a1.filter((x) => x.includes("outstanding")).slice(0, 2).join(" ")}`);
    });
  });

  // ═══════════════ CM ค่าคอมฯ ═══════════════
  await group("CM", "ค่าคอมฯ PENDING → EARNED/VOID (M5 earnedSatang ไม่รวม VAT · earnedVatSatang · OQ184 · OQ186 แก้ · WHERE status='PENDING')", () => needClose(["runTripAutoClose"]), async () => {
    // ORACLE-EDIT T1.5a2 (มติรอบ 6 · ข้อเสนอผู้ตรวจเงิน): CM-1 เดิมใช้ PTC (Vc 0) ⇒ clawbackSplitOf ทางค้นทวิภาคไม่ถูกเรียก — เปลี่ยนเป็น PTCV (จด VAT)
    //   คิดเอง: C = 15% × 700,000 = 105,000 · Vc = 7% × 105,000 = 7,350 · คืน 50% (ฐาน 350,000/700,000) ⇒ Cr = 52,500 · Vcr = 3,675 · clawbackSatang = 56,175
    //   ⇒ earned = 105,000 − 52,500 = 52,500 · earnedVat = 7,350 − 3,675 = 3,675 (ตรงตารางคิดซ้ำของผู้ตรวจ) · กรณี Vc 0 ยังครอบโดย AU-5 (JPTC)
    await st("CM-1", "[service] OQ184 การจองเอเจนซี่จด VAT ที่ยกเลิกแล้วในรอบ (A23 ปิด · คืน 50%: Cr 52,500 · Vcr 3,675 · clawback 56,175) ⇒ ปิดทริป ⇒ EARNED earned 52,500 · earnedVat 3,675 (แยกกลับด้วย cancellationOf) · การจองยัง CANCELLED", async () => {
      const d = await mkDep("A", { date: "2026-11-30" }); const o = await directPaid(d); const a = await agencyBook("PTCV", d, 820_000 - 105_000 - 7_350 + 3_150); /* ยอดส่งร้าน = 820,000 − C − Vc + WHT gross-up 3,150 = 710,800 (คิดเอง · ตรงที่บริการตอบ) */
      eq([N((await commOf(a.id)).commissionSatang), N((await commOf(a.id)).vatSatang)], [105_000, 7_350], "ฟิกซ์เจอร์ C/Vc (จด VAT)");
      const qq = V(await call(T("cancelAgencyBooking"), staffCtx("oa", { unit: uA }), { bookingId: a.id, mode: "QUOTE", reasonKind: "CUSTOMER", reason: "ลูกค้ายกเลิก ทดสอบ" }), "QUOTE");
      V(await call(T("cancelAgencyBooking"), staffCtx("oa", { unit: uA }), { bookingId: a.id, mode: "EXECUTE", reasonKind: "CUSTOMER", reason: "ลูกค้ายกเลิก ทดสอบ", expectedVersion: N((await bk(a.id)).version), idempotencyKey: key("acx"), expectedCancellationSatang: N(qq.cancellationSatang ?? R(qq.quote).cancellationSatang) }), "EXECUTE");
      eq([(await bk(a.id)).status, (await commOf(a.id)).status, N((await commOf(a.id)).clawbackSatang)], ["CANCELLED", "PENDING", 52_500 + 3_675], "ฟิกซ์เจอร์"); const l0 = await ledgerOf(ACC.PTCV!);
      await checkin(o, 2); await closeOk(d); const c = await commOf(a.id);
      eq([c.status, N(c.earnedSatang), N(c.earnedVatSatang), (await bk(a.id)).status, await ledgerOf(ACC.PTCV!)], ["EARNED", 52_500, 3_675, "CANCELLED", l0], "หลังปิด");
    });
    await st("CM-2", "[service] OQ184 ยอดที่มีผล = 0 ⇒ VOID: ลิงก์ A23 เปิด ที่ยกเลิกก่อนจ่าย (HOLD → CANCELLED · แถว PAYOUT ยัง PENDING) ⇒ ปิดทริป ⇒ VOID · earnedSatang ว่าง", async () => {
      const d = await mkDep(); const o = await directPaid(d); const l = await linkBook("LCB", d, 0);
      V(await call(T("cancelTripBooking"), staffCtx("oa", { unit: uA }), { bookingId: l.id, mode: "EXECUTE", reason: "ยกเลิก ทดสอบ", reasonKind: "CUSTOMER", idempotencyKey: key("lcx") }), "ยกเลิก"); eq((await commOf(l.id)).status, "PENDING", "ฟิกซ์เจอร์");
      await checkin(o, 2); await closeOk(d); const c = await commOf(l.id); eq([c.status, c.earnedSatang ?? null], ["VOID", null], "VOID");
    });
    await st("CM-3", "[service] ลิงก์ไม่มาที่จ่ายบางส่วน (300,000 จาก 785,000) ⇒ หลัง 48 ชม. EARNED = round½↑(70,000 × min(รับ − เก็บแทนของใบรับ, 665,000)/665,000) · earnedVat = round½↑(vat × earned/C)", async () => {
      const d = await mkDep(); const l = await linkBook("LNC", d, 300_000); const closedAt = after(d, 1); await closeOk(d, { now: closedAt }); await settle(d, closedAt);
      const rc = await rcvOf(l.id); const kept = Math.min(rc.reduce((a, x) => a + N(x.amountSatang) - N(x.passThroughSatang), 0), HAND.E3.rev); const exp = mulDivHalfUp(HAND.E3.C, kept, HAND.E3.rev); const c = await commOf(l.id);
      eq([c.status, N(c.earnedSatang), N(c.earnedVatSatang)], ["EARNED", exp, mulDivHalfUp(N(c.vatSatang), exp, N(c.commissionSatang))], `pro-rata (kept ${kept})`);
    });
    await st("CM-4", "[service] OQ186 (แก้) ON_CONFIRM: ปิดทริป ⇒ EARNED earned 105,000 · earnedAt = เวลายืนยันการจอง (createdAt ของแถวคอมฯ) ไม่ใช่ closedAt · แถวที่มี earnedAt อยู่แล้ว (ฟิกซ์เจอร์) ⇒ ไม่เขียนทับ", async () => {
      const d = await mkDep(); const a = await agencyBook("PTO", d); const b = await agencyBook("PTO", d); const c0 = await commOf(a.id);
      const preset = new Date("2026-11-12T12:34:56.000Z"); await q(`UPDATE "AgentCommission" SET "earnedAt" = $2 WHERE "bookingId" = $1`, [b.id, preset]);
      await closeOk(d, { allTravelled: true }); const ca = await commOf(a.id), cb = await commOf(b.id);
      eq([ca.status, N(ca.earnedSatang), new Date(String(ca.earnedAt)).getTime(), cb.status, new Date(String(cb.earnedAt)).getTime()], ["EARNED", 105_000, new Date(String(c0.createdAt)).getTime(), "EARNED", preset.getTime()], "ON_CONFIRM");
    });
    await st("CM-5", "[service] WHERE status='PENDING' กันเขียนซ้ำ: แถวที่ตั้ง VOID ไว้ก่อน (ฟิกซ์เจอร์) ⇒ คง VOID · earnedSatang ว่าง · แถวที่ EARNED แล้ว (earned 1) ⇒ คงค่าเดิม", async () => {
      const d = await mkDep(); const a = await agencyBook("PTD", d); const b = await agencyBook("PTD", d);
      await q(`UPDATE "AgentCommission" SET status = 'VOID' WHERE "bookingId" = $1`, [a.id]);
      const pre = await pgTx(async (c) => { try { await c.query(`UPDATE "AgentCommission" SET status = 'EARNED', "earnedSatang" = 1, "earnedVatSatang" = 0, "earnedAt" = $2 WHERE "bookingId" = $1`, [b.id, NOW]); return true; } catch { return false; } }, true);
      await closeOk(d, { allTravelled: true }); const ca = await commOf(a.id); eq([ca.status, ca.earnedSatang ?? null], ["VOID", null], "VOID คง");
      if (pre) { const cb = await commOf(b.id); eq([cb.status, N(cb.earnedSatang), new Date(String(cb.earnedAt)).getTime()], ["EARNED", 1, NOW.getTime()], "EARNED คง"); } else INFO.push("CM-5: ตั้ง EARNED ล่วงหน้าไม่ได้ (CHECK) — ตรวจเฉพาะ VOID");
    });
    await st("CM-6", "[service] MINOR 13 แถว PAYOUT ที่การจองไม่มี linkId (ฟิกซ์เจอร์ SQL) ⇒ ไม่เดา: แถวคอมฯ คง PENDING · earnedSatang ว่าง", async () => {
      const d = await mkDep(); const b = await directPaid(d); await checkin(b, 2);
      await insertRow("AgentCommission", { id: rid("cm"), tenantId: tA, agentAccountId: ACC.LD, bookingKind: "TRIP", bookingId: b.id, bookingUnitId: uA, baseSatang: 700_000, rateBp: 1_000, commissionSatang: 70_000, vatSatang: 0, whtMode: "NONE", whtRateBp: 0, whtSatang: 0, clawbackSatang: 0, currency: "THB", status: "PENDING", settleMode: "PAYOUT", updatedAt: new Date() });
      await (async () => { try { await closeOk(d); } catch (e) { INFO.push(`CM-6: ปิดรอบที่มีแถวผิดรูปไม่สำเร็จ (${errMsg(e).slice(0, 80)})`); } })();
      const c = await commOf(b.id); eq([c.status, c.earnedSatang ?? null], ["PENDING", null], "ไม่เดา");
    });
  });

  // ═══════════════ EV event ═══════════════
  await group("EV", "event trips.booking.travelled ครั้งเดียวต่อการจอง · 3 ทะเบียน · payload ไม่มีข้อมูลบุคคล", () => needClose(["closeLateBooking"]), async () => {
    // ORACLE-EDIT T1.5a2 (รอบตรวจซ้ำ · EV-1 ข้ออ้างผู้สร้างจริง): webhooks/labels.ts ได้ event จาก `...AUTOMATION_EVENTS` (กติกาของไฟล์ :6–:54 ห้ามประกาศซ้ำ — ช่องติ๊ก 2 แถว)
    //   เดิมตรวจสตริงตรงตัวในไฟล์ webhooks ⇒ เปลี่ยนเป็นตรวจค่าจริงแบบชุดก่อนหน้า (a1.5a3 S-4 :476) + เข้มขึ้น: ป้ายไทยมีจริง · ทะเบียนละ 1 แถวพอดี (ไม่ซ้ำ) · consumer ยังตรวจสตริง
    //   ป้ายอังกฤษ: AutomationEventDef = {value, label} ไม่มีช่องภาษาอังกฤษทั้งระบบ (ทุก event ป้ายไทยอย่างเดียว) ⇒ ตรวจไม่ได้ — รายงานผู้คุม
    await st("EV-1", "[code] ลงทะเบียน \"trips.booking.travelled\" ครบ 3 ที่: outbox-consumers.ts (สตริง) · AUTOMATION_EVENTS (1 แถว · ป้ายไทย) · WEBHOOK_EVENTS (1 แถว · มาจาก spread)", async () => {
      ok(stripComments(read("src/lib/outbox-consumers.ts")).includes("\"trips.booking.travelled\""), "outbox-consumers.ts ไม่มี");
      const ae = asArr((await tryImport("@/lib/automation/labels")).mod?.AUTOMATION_EVENTS), we = asArr((await tryImport("@/lib/webhooks/labels")).mod?.WEBHOOK_EVENTS);
      ok(ae.length > 10 && we.length > 10, `โหลดทะเบียนไม่ได้ (${ae.length}/${we.length})`);
      const a = ae.filter((x) => x.value === "trips.booking.travelled"), w = we.filter((x) => x.value === "trips.booking.travelled");
      eq([a.length, w.length], [1, 1], "จำนวนแถว [automation, webhook]"); ok(/[\u0E00-\u0E7F]/.test(String(a[0]?.label ?? "")), `ป้ายไทย: ${fmt(a[0])}`);
      eq(String(w[0]?.label ?? ""), String(a[0]?.label ?? ""), "ป้าย webhook = ป้าย automation");
    });
    await st("EV-2", "[service] payload = {bookingId unitId departureId status channel amountSatang (+ agentAccountId)} · ไม่มีชื่อ/เบอร์/อีเมล/party · amount = Σ RECEIVED − REFUNDED ส่วนไม่ใช่เก็บแทน (ตรง 700,000 · เอเจนซี่ 0) · ไม่มี event สำหรับ NO_SHOW/สรุปไม่มา", async () => {
      const d = await mkDep(); const a = await directPaid(d); const g = await agencyBook("PTD", d); const n = await directPaid(d); await checkin(a, 2); await checkin(g, 2); const closedAt = after(d, 1); await closeOk(d, { now: closedAt }); await settle(d, closedAt);
      const pa = R((await evOf(a.id))[0]?.payload), pg0 = R((await evOf(g.id))[0]?.payload); const row = await bk(a.id);
      eq([pa.bookingId, pa.unitId, pa.departureId, pa.status, pa.channel, N(pa.amountSatang), N(pg0.amountSatang), pg0.agentAccountId, (await evOf(n.id)).length], [a.id, uA, d.id, "TRAVELLED", row.channel, 700_000, 0, ACC.PTD, 0], "payload");
      for (const p of [pa, pg0]) { const ks = Object.keys(p).filter((k) => /name|phone|email|party|booker|passenger/i.test(k)); eq(ks, [], "คีย์ข้อมูลบุคคล"); ok(!/ผู้จอง|Jonas|\+66|06\d{8}/.test(JSON.stringify(p)), `ค่าข้อมูลบุคคล: ${fmt(p)}`); }
    });
    await st("EV-3", "[service] ครั้งเดียวต่อการจองข้ามทุกทาง: ปิด (+ ปิดซ้ำ) · แก้ไม่มา · closeLateBooking — แต่ละการจองมี event 1 แถวพอดี", async () => {
      const d = await mkDep(); const a = await directPaid(d); const b = await directPaid(d); const h = await pubHold(d); await checkin(a, 2); const k = key("ev"); const closedAt = after(d, 1);
      const pv = V(await preview(d, { now: closedAt }), "preview"); V(await closeWith(d, pv.planHash, { now: closedAt, key: k }), "ปิด"); V(await closeWith(d, pv.planHash, { now: closedAt, key: k }), "ปิดซ้ำ");
      V(await fix(b, { u: "sf", now: new Date(closedAt.getTime() + HOUR) }), "แก้ไม่มา"); await payOk(h, 820_000, { now: new Date(NOW.getTime() + 5 * MIN) }); V(await late(h, "TRAVELLED", { now: after(d, 3) }), "closeLateBooking");
      eq([(await evOf(a.id)).length, (await evOf(b.id)).length, (await evOf(h.id)).length], [1, 1, 1], "ครั้งเดียว");
    });
  });

  // ═══════════════ PM สิทธิ์ ═══════════════
  await group("PM", "สิทธิ์: ใครปิด/แก้ไม่มาได้ · ข้ามร้าน/หน่วย · ผู้ถือลิงก์ทีมงานปิดทริปไม่ได้", async () => {
    const perm = stripComments(read("src/lib/core/permissions.ts")); if (!/["']trips\.trip\.close["']/.test(perm) || !/["']trips\.booking\.fix["']/.test(perm)) return "permissions.ts ไม่มี trips.trip.close / trips.booking.fix";
    return needClose(["closeLateBooking"]);
  }, async () => {
    const mk = async () => { const d = await mkDep(); const a = await directPaid(d); await checkin(a, 2); return { d, a }; };
    await st("PM-1", "[service] STAFF ไม่มี trips.trip.close ⇒ ดูตัวอย่าง/ปิด FORBIDDEN · ไม่มีแถวปิด · STAFF มีสิทธิ์ (sc) ⇒ ปิดได้", async () => {
      const { d } = await mk(); const pv = await preview(d, { u: "s0" }); const r = pv.ok === true ? await closeWith(d, R(pv.value).planHash, { u: "s0" }) : pv; rej(r, "FORBIDDEN", "s0"); eq((await closeRow(d)).length, 0, "ไม่มีแถวปิด");
      await closeOk(d, { u: "sc" }); eq((await closeRow(d)).length, 1, "sc ปิดได้");
    });
    await st("PM-2", "[service] แก้ไม่มาต้อง trips.booking.fix: sc (ปิดได้แต่ไม่มี fix) ⇒ FORBIDDEN · sf ⇒ ได้", async () => {
      const d = await mkDep(); const b = await directPaid(d); const closedAt = after(d, 1); await closeOk(d, { now: closedAt });
      rej(await fix(b, { u: "sc", now: new Date(closedAt.getTime() + HOUR) }), "FORBIDDEN", "sc"); eq((await bk(b.id)).status, "NO_SHOW", "คงเดิม");
      V(await fix(b, { u: "sf", now: new Date(closedAt.getTime() + HOUR) }), "sf"); eq((await bk(b.id)).status, "TRAVELLED", "sf แก้ได้");
    });
    await st("PM-3", "[service] ข้ามหน่วย/ร้าน: STAFF เข้าได้เฉพาะ uA2 ⇒ ปิดรอบของ uA ไม่ได้ · เจ้าของร้าน B ⇒ ไม่ได้ · unitId ไม่ตรงรอบ (uA2 กับรอบของ uA) ⇒ NOT_FOUND · ไม่มีแถวปิด", async () => {
      const { d } = await mk(); const pvOk = V(await preview(d), "preview เจ้าของ");
      rej(await closeWith(d, pvOk.planHash, { u: "su2" }), ["FORBIDDEN", "NOT_FOUND"], "su2"); rej(await closeWith(d, pvOk.planHash, { u: "ob", tenant: tB }), ["FORBIDDEN", "NOT_FOUND"], "ร้าน B");
      rej(await closeWith(d, pvOk.planHash, { u: "ob", tenant: tB, unit: uB }), ["FORBIDDEN", "NOT_FOUND"], "ร้าน B unit B"); rej(await closeWith(d, pvOk.planHash, { unit: uA2 }), ["NOT_FOUND", "FORBIDDEN"], "unit ไม่ตรง");
      rej(await preview(d, { u: "ob", tenant: tB }), ["FORBIDDEN", "NOT_FOUND"], "ดูตัวอย่างข้ามร้าน"); eq((await closeRow(d)).length, 0, "ไม่มีแถวปิด");
    });
    await st("PM-4", "[service+code] ผู้ถือลิงก์ทีมงาน (ไม่มีบัญชี) ปิดทริป/แก้ไม่มา/ปิดรายการตกค้างไม่ได้: actorUserId = id ลิงก์ ⇒ ปฏิเสธ · โค้ดใต้ src/app/crew และไฟล์ crew* ไม่เรียก previewTripClose/closeTrip/confirmNoShowFix/closeLateBooking", async () => {
      const { d, a } = await mk(); const pv = V(await preview(d), "preview"); const crew = rid("crew");
      const r = await call(A2("closeTrip"), { tenantId: tA, actorUserId: crew }, { unitId: uA, departureId: d.id, planHash: pv.planHash, idempotencyKey: key("cr") }, { now: after(d, 1) }); ok(r.ok !== true, `ลิงก์ปิดได้: ${fmt(r)}`);
      ok((await call(A2("confirmNoShowFix"), { tenantId: tA, actorUserId: crew }, { unitId: uA, bookingId: a.id, idempotencyKey: key("cf") }, { now: after(d, 1) })).ok !== true, "ลิงก์แก้ไม่มาได้"); eq((await closeRow(d)).length, 0, "ไม่มีแถวปิด");
      const files: string[] = []; const walk = (rel: string) => { const abs = join(ROOT, rel); if (!existsSync(abs)) return; for (const n of readdirSync(abs)) { const p = join(rel, n); if (statSync(join(ROOT, p)).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(n) && (/crew/i.test(p))) files.push(p); } };
      walk("src"); const bad = files.filter((f) => /\b(previewTripClose|closeTrip|confirmNoShowFix|closeLateBooking)\b/.test(stripComments(read(f)))); eq(bad, [], "ไฟล์ crew เรียกบริการปิด");
    });
    await st("PM-5", "[service] SYSTEM ไม่ทำ transition ที่ต้องเป็น STAFF: หลังงานอัตโนมัติทุกรอบในชุด ไม่มีการจอง NO_SHOW ที่เกิดจากรอบที่ closedByKind = SYSTEM (ยกเว้นผ่านคน)", async () => {
      const rows = await q<Rec>(`SELECT b.id FROM "TripBooking" b JOIN "TripDepartureClose" c ON c."departureId" = b."departureId" WHERE b."tenantId" = ANY($1::text[]) AND c."closedByKind" = 'SYSTEM' AND b.status = 'NO_SHOW'`, [tenantIds]); eq(rows.length, 0, "NO_SHOW จาก SYSTEM");
    });
  });

  // ═══════════════ LK ลำดับล็อก (ยิงพร้อมกันจริง) ═══════════════
  await group("LK", "ลำดับล็อก CC :496 — ปิดทริป ∥ รับเงิน ∥ ยกเลิก ∥ คำขอคืน ∥ เช็กอิน ∥ ออกใบแจ้งยอด ∥ ยกเลิกรอบ ∥ ยกเลิกของเอเจนซี่: ไม่มี 40P01 · ทุกคำขอจบภายในเวลา", () => needClose(), async () => {
    await st("LK-1", "[service] 8 รอบ: ปิด ∥ รับเงินงวดค้าง ∥ ยกเลิกการจองค้างจ่าย ∥ คำขอคืนการจองจ่ายครบ ∥ เช็กอิน ⇒ ไม่มี deadlock · ทุกคำขอจบใน 60 วิ · ปิดได้หรือถูกปฏิเสธด้วยชื่อ (PLAN_CHANGED/OPEN_REFUND) · ค่าคงที่ครบ", async () => {
      const bad: string[] = [];
      for (let i = 0; i < 8; i++) {
        const d = await mkDep(); const b1 = await staffBook(d); await payOk(b1, 300_000); const b2 = await directPaid(d); const b3 = await staffBook(d); const b4 = await directPaid(d); await checkin(b4, 2);
        const pv = V(await preview(d), "preview");
        const rs = await withTimer(Promise.all([
          closeWith(d, pv.planHash), pay(b1, 100_000, { now: after(d, 1) }),
          call(T("cancelTripBooking"), staffCtx("oa", { unit: uA }), { bookingId: b3.id, mode: "EXECUTE", reason: "ยกเลิก ทดสอบ", reasonKind: "CUSTOMER", idempotencyKey: key("c3") }),
          call(T("cancelTripBooking"), staffCtx("oa", { unit: uA }), { bookingId: b2.id, mode: "EXECUTE", reason: "ขอคืน ทดสอบ", reasonKind: "CUSTOMER", choice: "MONEY", idempotencyKey: key("c2") }),
          checkinSvc(b1, 2),
        ]), 60_000, `รอบ ${i}`);
        rs.forEach((r, j) => { if (isDeadlock(r)) bad.push(`${i}.${j}: deadlock`); if (r.ok === "THROW") bad.push(`${i}.${j}: ${String(r.e).slice(0, 80)}`); });
        if (rs[0]?.ok !== true && !["PLAN_CHANGED", "OPEN_REFUND", "BUSY"].some((x) => [rs[0]?.code, reasonOf(rs[0] ?? {})].includes(x))) bad.push(`${i}: ปิดแพ้ด้วย ${fmt(rs[0]).slice(0, 100)}`);
      }
      eq(bad, [], "ยิงพร้อมกัน");
    });
    await st("LK-2", "[service] ปิดทริป ∥ ออกใบแจ้งยอด A1.6 (ร่างของเอเจนซี่ที่มีการจองในรอบ) ⇒ ทั้งคู่จบใน 60 วิ · ไม่มี deadlock · ยอดใบแจ้งยอดเท่ากับก่อนปิด", async () => {
      const d = await mkDep(); const g = await agencyBook("PTD", d); await checkin(g, 2);
      const at = new Date(String((await q<Rec>(`SELECT max("createdAt") AS t FROM "AgentLedgerEntry" WHERE "agentAccountId" = $1`, [ACC.PTD]))[0]?.t)); const ymd = bkkYmd(at); const pk = Number(ymd.slice(8)) <= 15 ? `S:${ymd.slice(0, 7)}:1` : `S:${ymd.slice(0, 7)}:2`;
      const now = new Date(at.getTime() + 40 * DAY); const sc = staffCtx("oa", { unit: uA, now });
      const gen = await call(T("generateStatement"), sc, { agentAccountId: ACC.PTD, periodKey: pk }); const sid = String(R(gen.value).statementId ?? "");
      if (!sid) { INFO.push(`LK-2: สร้างร่างใบแจ้งยอดไม่ได้ (${fmt(gen).slice(0, 100)}) — ตรวจเฉพาะการปิด`); }
      const tot0 = sid ? (await q<Rec>(`SELECT "totalSatang" FROM "AgentStatement" WHERE id = $1`, [sid]))[0]?.totalSatang : null;
      const pv = V(await preview(d), "preview");
      const rs = await withTimer(Promise.all([closeWith(d, pv.planHash), sid ? call(T("issueStatement"), sc, { statementId: sid, expectedVersion: N((await q<Rec>(`SELECT version FROM "AgentStatement" WHERE id = $1`, [sid]))[0]?.version) }) : Promise.resolve({ ok: true })]), 60_000, "ปิด ∥ ออกใบ");
      ok(!rs.some(isDeadlock), "deadlock"); V(rs[0] as Rec, "ปิด"); if (sid) eq((await q<Rec>(`SELECT "totalSatang" FROM "AgentStatement" WHERE id = $1`, [sid]))[0]?.totalSatang, tot0, "ยอดใบ");
    });
    await st("LK-3", "[service] ปิดทริป ∥ ร้านยกเลิกรอบเดียวกัน (5 รอบ) ⇒ ฝ่ายเดียวชนะ: ปิดแล้ว ⇒ รอบไม่ CANCELLED · ยกเลิกแล้ว ⇒ ไม่มีแถวปิด · ไม่มี deadlock", async () => {
      const bad: string[] = [];
      for (let i = 0; i < 5; i++) {
        const d = await mkDep(); const a = await directPaid(d); await checkin(a, 2); const pv = V(await preview(d), "preview"); const ver = N((await q<Rec>(`SELECT version FROM "TripDeparture" WHERE id = $1`, [d.id]))[0]?.version);
        const rs = await withTimer(Promise.all([closeWith(d, pv.planHash), call(T("cancelDepartureWithBookings"), shop(), { unitId: uA, departureId: d.id, expectedVersion: ver, kind: "EXTERNAL", reason: "คลื่นลมแรง ทดสอบ", confirmBookings: 1, idempotencyKey: key("cd") }, { now: after(d, 1) })]), 60_000, `รอบ ${i}`);
        if (rs.some(isDeadlock)) bad.push(`${i}: deadlock`);
        const dep = (await q<Rec>(`SELECT status FROM "TripDeparture" WHERE id = $1`, [d.id]))[0]; const cl = (await closeRow(d)).length;
        if (cl === 1 && dep?.status === "CANCELLED") bad.push(`${i}: ทั้งปิดและยกเลิก`);
      }
      eq(bad, [], "ปิด ∥ ยกเลิกรอบ");
    });
    await st("LK-4", "[service] ปิดทริป ∥ ร้านยกเลิกการจองเอเจนซี่ในรอบ (cancelAgencyBooking) ⇒ ไม่มี deadlock · ผลสอดคล้อง (ยกเลิกชนะ ⇒ การจอง CANCELLED ไม่มีแถวรับรู้ · ปิดชนะ ⇒ TRAVELLED)", async () => {
      const d = await mkDep(); const o = await directPaid(d); const g = await agencyBook("PTD", d); await checkin(o, 2); await checkin(g, 2);
      const qq = V(await call(T("cancelAgencyBooking"), staffCtx("oa", { unit: uA }), { bookingId: g.id, mode: "QUOTE", reasonKind: "CUSTOMER", reason: "ยกเลิก ทดสอบ" }), "QUOTE"); const pv = V(await preview(d), "preview");
      const rs = await withTimer(Promise.all([closeWith(d, pv.planHash), call(T("cancelAgencyBooking"), staffCtx("oa", { unit: uA }), { bookingId: g.id, mode: "EXECUTE", reasonKind: "CUSTOMER", reason: "ยกเลิก ทดสอบ", expectedVersion: N((await bk(g.id)).version), idempotencyKey: key("acx"), expectedCancellationSatang: N(qq.cancellationSatang ?? R(qq.quote).cancellationSatang) })]), 60_000, "ปิด ∥ ยกเลิกเอเจนซี่");
      ok(!rs.some(isDeadlock), "deadlock"); const st0 = String((await bk(g.id)).status); ok(["CANCELLED", "TRAVELLED"].includes(st0), `สถานะ ${st0}`);
      if (st0 === "CANCELLED") eq((await revOf(g.id)).length, 0, "ยกเลิกชนะ");
    });
  });


  // ═══════════════ RV รอบตรวจซ้ำ (ข้อสอบเพิ่มตามมติรอบ 4–5 ที่ออกหลังรอบ 0 + ข้อโจมตีจากโค้ดจริง) ═══════════════
  // ORACLE-EDIT T1.5a2 (รอบตรวจซ้ำ): กลุ่มใหม่ทั้งกลุ่ม — เรียกบริการจริง · เลขคิดเองทีละสตางค์ (ตรง 2 ผู้ใหญ่ = 700,000 + เก็บแทน 120,000 = 820,000)
  const BOOKI = await tryImport("@/lib/platform/trips-book");
  await group("RV", "รอบตรวจซ้ำ: มติรอบ 4 ข้อ 1/5/6 · MN-10 · MJ-1 × a2 · เงินหลังปิด · ตัวอ่านเงินไม่นับแถวรับรู้/RETAINED · HOLD กลายเป็นขาย · migration t15b · ตัวเขียนคอมฯ", () => needClose(["closeLateBooking", "listTripsAwaitingClose", "runTripAutoClose"]), async () => {
    const sysCtx = (now: Date, unit = uA): Rec => ({ tenantId: UNIT_TENANT[unit], unitId: unit, channel: "COUNTER", actor: { kind: "SYSTEM", job: "qc.t15a2" }, now, locale: "th" });
    const tokOf = (b: Bk) => { const t = P(TRI, "bookingPublicToken")(b.id); ok(typeof t === "string", "ไม่มี token"); return String(t); };
    /** หน้าการจองของลูกค้า (platform) — ok ⇒ ต้องไม่มีก้อนจ่าย/QR · ไม่ ok ⇒ INFO (ไม่ใช่ทางจ่าย) */
    const custPage = async (b: Bk, now: Date, what: string) => {
      const f = BOOKI.mod?.openBookReservation; if (typeof f !== "function") { INFO.push(`${what}: ไม่มี openBookReservation`); return; }
      const r = await call(f as AnyFn, { shop: `${SLUG}${STAMP}-a`, token: tokOf(b), lang: "th", clientKey: ck() }, { now });
      if (r.ok !== true) { INFO.push(`${what}: หน้าการจองตอบ ${fmt(r).slice(0, 120)}`); return; }
      const vm = R(r.vm); eq([vm.pay ?? null, vm.state === "PAY"], [null, false], `${what}: หน้าการจองของลูกค้าต้องไม่มีก้อนจ่าย/QR`);
    };
    const lv = (v: unknown, path = "", out: Record<string, unknown> = {}): Record<string, unknown> => {
      if (Array.isArray(v)) v.forEach((x, i) => lv(x, `${path}[${i}]`, out));
      else if (v !== null && typeof v === "object" && !(v instanceof Date)) for (const [k, x] of Object.entries(v as Rec)) lv(x, path ? `${path}.${k}` : k, out);
      else if (typeof v === "number" && /Satang$/.test(path.replace(/\[\d+\]$/, ""))) out[path] = v;
      return out;
    };

    // ── (ก) มติรอบ 4 ข้อ 1 ──
    await st("RV-1", "[service] (ก) มติรอบ 4 ข้อ 1: \"ไม่มา\" ที่งวดถูกยกเลิกแล้ว (ตรงไม่จ่าย · หลังสรุป) — QR ลูกค้าผ่าน publicToken ⇒ ปฏิเสธ · หน้าการจองของลูกค้าไม่มีก้อนจ่าย · QR พนักงาน/SYSTEM ⇒ ปฏิเสธ · ไม่มีใบรับ", async () => {
      const d = await mkDep(); const b = await staffBook(d); const closedAt = after(d, 1); await closeOk(d, { now: closedAt }); await settle(d, closedAt);
      eq([(await bk(b.id)).status, (await duesOf(b.id)).map((x) => x.status)], ["NO_SHOW", ["CANCELLED"]], "ฟิกซ์เจอร์ (ไม่มา + งวดยกเลิก)");
      const t = after(d, 60);
      const rp = await call(T("tripPaymentIntent"), pubCtx(ck(), uA, t), { publicToken: tokOf(b) }); ok(rp.ok !== true, `QR ลูกค้าของไม่มาออกได้: ${fmt(rp).slice(0, 160)}`);
      const rs = await call(T("tripPaymentIntent"), sysCtx(t), { bookingId: b.id }); ok(rs.ok !== true, `QR SYSTEM ของไม่มาออกได้: ${fmt(rs).slice(0, 160)}`);
      await custPage(b, t, "RV-1 ไม่มา");
      eq((await rcvOf(b.id)).length, 0, "ไม่มีใบรับ");
    });
    await st("RV-2", "[service] (ก)(ฉ) \"เดินทางแล้ว\" ค้าง 820,000: SYSTEM รับเงิน/ออก QR ⇒ NOT_PAYABLE · ลูกค้า (PUBLIC) ⇒ ปฏิเสธ · หน้าการจองไม่มีก้อนจ่าย · QR พนักงาน = 820,000 · รับ 820,001 ⇒ ปฏิเสธ ไม่มีใบรับ · รับ 820,000 ⇒ คง TRAVELLED · แถวรับรู้เดิมไม่เปลี่ยนทุกไบต์ · ไม่มีแถวรับรู้/RETAINED เพิ่ม · event travelled ไม่ยิงซ้ำ (ใบ §3: ค้าง = รับรู้เต็มตอนปิด)", async () => {
      const c = await staffBook(await mkDep());
      const ctl = await call(T("recordTripPayment"), sysCtx(NOW), { bookingId: c.id, amountSatang: 100_000, tender: "TRANSFER", reference: `QCSY${hex(3)}`, idempotencyKey: key("sy") });
      INFO.push(`RV-2: ตัวควบคุม SYSTEM รับเงินการจอง CONFIRMED ⇒ ${c.id && ctl.ok === true ? "ได้" : fmt(ctl).slice(0, 100)}`);
      const d = await mkDep(); const b = await staffBook(d); await checkin(b, 2); await closeOk(d); eq((await bk(b.id)).status, "TRAVELLED", "ฟิกซ์เจอร์");
      const rev0 = JSON.stringify(await revOf(b.id)); const t = after(d, 2);
      const rs = await call(T("recordTripPayment"), sysCtx(t), { bookingId: b.id, amountSatang: 100_000, tender: "TRANSFER", reference: `QCSY${hex(3)}`, idempotencyKey: key("sy") });
      ok(rs.ok !== true, `SYSTEM รับเงิน TRAVELLED ได้: ${fmt(rs).slice(0, 160)}`); if (ctl.ok === true) rej(rs, "NOT_PAYABLE", "SYSTEM รับเงิน TRAVELLED");
      const ri = await call(T("tripPaymentIntent"), sysCtx(t), { bookingId: b.id }); ok(ri.ok !== true, `SYSTEM ออก QR TRAVELLED ได้: ${fmt(ri).slice(0, 160)}`);
      const rpub = await call(T("recordTripPayment"), pubCtx(ck(), uA, t), { bookingId: b.id, amountSatang: 100_000, tender: "PROMPTPAY", idempotencyKey: key("pu") }); ok(rpub.ok !== true, `PUBLIC รับเงิน TRAVELLED ได้: ${fmt(rpub).slice(0, 160)}`);
      const rq = await call(T("tripPaymentIntent"), pubCtx(ck(), uA, t), { publicToken: tokOf(b) }); ok(rq.ok !== true, `QR ลูกค้า TRAVELLED ออกได้: ${fmt(rq).slice(0, 160)}`);
      await custPage(b, t, "RV-2 เดินทางแล้วค้าง");
      const si = V(await call(T("tripPaymentIntent"), staffCtx("oa", { unit: uA, now: t }), { bookingId: b.id }), "QR พนักงาน"); eq(N(si.amountSatang), 820_000, "ยอด QR พนักงาน");
      const over = await pay(b, 820_001, { now: t }); ok(over.ok !== true, `รับเกินยอดค้างได้: ${fmt(over).slice(0, 160)}`); eq((await rcvOf(b.id)).length, 0, "ไม่มีใบรับจากคำขอที่ถูกปฏิเสธ");
      await payOk(b, 820_000, { now: after(d, 3) }); const row = await bk(b.id);
      eq([row.status, N(row.paidSatang), JSON.stringify(await revOf(b.id)) === rev0, (await retOf(b.id)).length, (await moneyRows(b.id)).map((x) => x.kind).sort(), (await evOf(b.id)).length], ["TRAVELLED", 820_000, true, 0, ["RECEIVED", "REVENUE_RECOGNISED"], 1], "หลังรับครบ");
    });

    // ── (ข) มติรอบ 4 ข้อ 5 + มติรอบ 6 MN-1: ข้อมูลราคาอ่านไม่ได้ ──
    const snapOf = async (id: string) => (await q<Rec>(`SELECT "policySnapshot" AS s FROM "TripBooking" WHERE id = $1`, [id]))[0]?.s;
    const breakSnap = async (id: string) => { await q(`UPDATE "TripBooking" SET "policySnapshot" = jsonb_set("policySnapshot"::jsonb, '{totals,payableSatang}', '"qc-broken"'::jsonb) WHERE id = $1`, [id]); V2_EXEMPT.push(id); };
    await st("RV-3", "[service] (ข) มติรอบ 4 ข้อ 5 + รอบ 6 MN-1 (ร้านกดปิด): การจองเอเจนซี่ที่ snapshot อ่านยอดไม่ได้ (ฟิกซ์เจอร์ SQL) · รอบไม่สแกน ติ๊กทุกคนเดินทาง ⇒ รอบปิดได้ · การจองอื่น TRAVELLED · การจองนั้น TRAVELLED · ไม่มีแถวรับรู้ · accountingState NONE · คอมฯ PENDING · NEEDS_REVIEW (ไม่ใช่ขายหลังปิด) · ทางซ่อม: ข้อมูลกลับมาอ่านได้ ⇒ closeLateBooking TRAVELLED เขียนแถวรับรู้ 700,000/45,794 + คอมฯ EARNED 105,000 ครั้งเดียว (เรียกซ้ำคีย์ใหม่ไม่เพิ่ม)", async () => {
      const d = await mkDep(); const o = await directPaid(d); const g = await agencyBook("PTD", d); const orig = await snapOf(g.id); await breakSnap(g.id);
      const now = after(d, 1); await closeOk(d, { allTravelled: true, now });
      eq([(await closeRow(d)).length, (await bk(o.id)).status], [1, "TRAVELLED"], "รอบปิดได้ (ไม่ทำให้ทั้งรอบปิดไม่ได้)");
      const c = await commOf(g.id); const items = await awaiting(d, after(d, 2)); const row = await bk(g.id);
      const inBk = (re: RegExp) => hasReason(items, d, re).some((x) => Object.entries(R(x.bookings)).some(([k, v]) => re.test(k) && JSON.stringify(v).includes(g.id)));
      eq([row.status, row.accountingState, (await revOf(g.id)).length, c.status, c.earnedSatang ?? null, inBk(/review/i), inBk(/late.?sale/i)], ["TRAVELLED", "NONE", 0, "PENDING", null, true, false], "การจองข้อมูลราคาเสีย [สถานะ, accountingState, แถวรับรู้, คอมฯ, earned, ต้องดู, ขายหลังปิด]");
      // ทางซ่อม (มติรอบ 6 MN-1: closeLateBooking รับการจองสถานะนี้ได้เมื่อข้อมูลอ่านได้แล้ว)
      await q(`UPDATE "TripBooking" SET "policySnapshot" = $2::jsonb WHERE id = $1`, [g.id, JSON.stringify(orig)]);
      const rr = await late(g, "TRAVELLED", { now: after(d, 3) }); ok(rr.ok === true, `ทางซ่อม closeLateBooking (ถ้าผู้สร้างใช้ชื่ออื่น ⇒ ข้อนี้รอชื่อ): ${fmt(rr).slice(0, 200)}`);
      await late(g, "TRAVELLED", { now: after(d, 4) });
      await expectRev(g.id, HAND.E2.rev, HAND.E2.vat, "หลังซ่อม"); const c2 = await commOf(g.id);
      eq([c2.status, N(c2.earnedSatang), N(c2.earnedVatSatang), (await evOf(g.id)).length <= 1], ["EARNED", HAND.E2.C, 0, true], "คอมฯ/event หลังซ่อม");
      V2_EXEMPT.splice(V2_EXEMPT.indexOf(g.id), 1); // ซ่อมแล้ว ⇒ V2 ครอบเต็มอีกครั้ง
    });
    await st("RV-4", "[service] (ข) มติรอบ 4 ข้อ 5 + รอบ 6 MN-1 (งานปิดเอง · ร้าน J X17 = 12 · รอบไม่สแกน): มีการจองที่ snapshot อ่านไม่ได้ ⇒ ยังปิดรอบ · การจองนั้น TRAVELLED · ไม่มีแถวรับรู้ · คอมฯ คง PENDING", async () => {
      const d = await mkDep("J"); const a = await directPaid(d); const g = await agencyBook("JPTC", d); await breakSnap(g.id);
      jobOk(await job(after(d, 12 + 1 / 60), [tJ]), "runTripAutoClose");
      eq([(await closeRow(d)).length, (await bk(a.id)).status, (await bk(g.id)).status, (await revOf(g.id)).length, (await commOf(g.id)).status], [1, "TRAVELLED", "TRAVELLED", 0, "PENDING"], "งานปิดเอง [แถวปิด, การจองปกติ, การจองข้อมูลเสีย, แถวรับรู้, คอมฯ]");
    });

    // ── (ค) มติรอบ 4 ข้อ 6: closedOutAt + หน้าต่างแก้ต่อการจอง ──
    await st("RV-5", "[service] (ค) มติรอบ 4 ข้อ 6: closeLateBooking ตั้ง TripBooking.closedOutAt = เวลากด (ทั้ง NO_SHOW/TRAVELLED) · แก้ไม่มาของรายการนั้นได้ถึง closedOutAt + 48 ชม. (ทั้งที่ช่วงของรอบพ้นแล้ว): +47 ชม. ⇒ TRAVELLED · +48 ชม. ⇒ FIX_WINDOW_PASSED", async () => {
      ok(await hasCol("TripBooking", "closedOutAt", true), "ไม่มีคอลัมน์ TripBooking.closedOutAt");
      const d = await mkDep(); const a = await directPaid(d); const hs = [await pubHold(d), await pubHold(d), await pubHold(d)]; await checkin(a, 2); await closeOk(d);
      for (const h of hs) await payOk(h, 820_000, { now: new Date(NOW.getTime() + 5 * MIN) });
      const t0 = after(d, 100); V(await late(hs[0]!, "NO_SHOW", { now: t0 }), "late NO_SHOW 1"); V(await late(hs[1]!, "NO_SHOW", { now: t0 }), "late NO_SHOW 2"); V(await late(hs[2]!, "TRAVELLED", { now: t0 }), "late TRAVELLED");
      eq(await Promise.all(hs.map(async (h) => { const r = await bk(h.id); return r.closedOutAt ? new Date(String(r.closedOutAt)).getTime() : null; })), [t0.getTime(), t0.getTime(), t0.getTime()], "closedOutAt");
      V(await fix(hs[0]!, { u: "sf", now: new Date(t0.getTime() + 47 * HOUR) }), "แก้ไม่มา +47 ชม."); eq((await bk(hs[0]!.id)).status, "TRAVELLED", "หลังแก้");
      rej(await fix(hs[1]!, { u: "sf", now: new Date(t0.getTime() + X19H * HOUR) }), "FIX_WINDOW_PASSED", "+48 ชม."); eq((await bk(hs[1]!.id)).status, "NO_SHOW", "คง NO_SHOW");
    });

    // ── (ง) MN-10 ──
    await st("RV-6", "[service] (ง) MN-10 ก: เช็กอินเพิ่ม (1 → 2 · ผลยังเดินทาง · version ไม่ขยับ) ระหว่างดูตัวอย่างกับยืนยัน ⇒ PLAN_CHANGED · ยกเลิกเช็กอิน (2 → 1) ระหว่างนั้น ⇒ PLAN_CHANGED · ไม่มีแถวปิด · ดูใหม่แล้วปิดได้", async () => {
      nb(fnOf("recordCheckinEvents", OPS) && fnOf("undoCheckin", OPS), "บริการเช็กอิน/ยกเลิก (a1) ยังไม่มี");
      const d = await mkDep(); const a = await directPaid(d); const b = await directPaid(d); await checkin(a, 1); await checkin(b, 2);
      const pv = V(await preview(d), "preview 1"); const v0 = N((await bk(a.id)).version);
      await checkinSvc(a, 2); eq([N((await bk(a.id)).checkedInPax), N((await bk(a.id)).version)], [2, v0], "เช็กอินเพิ่ม (pax, version เดิม)");
      rej(await closeWith(d, pv.planHash), "PLAN_CHANGED", "หลังเช็กอินเพิ่ม"); eq((await closeRow(d)).length, 0, "ไม่มีแถวปิด 1");
      const pv2 = V(await preview(d), "preview 2");
      V(await call(fnOf("undoCheckin", OPS) as AnyFn, staffCtx(ownerOfUnit(uA), { unit: uA, now: new Date(d.startsAt.getTime() + 40 * MIN) }), { bookingId: b.id, paxCount: 1, expectedCheckedInPax: 2, eventKey: `ck:qcdev1:${randomUUID()}` }), "ยกเลิกเช็กอิน");
      eq(N((await bk(b.id)).checkedInPax), 1, "หลังยกเลิก"); rej(await closeWith(d, pv2.planHash), "PLAN_CHANGED", "หลังยกเลิกเช็กอิน"); eq((await closeRow(d)).length, 0, "ไม่มีแถวปิด 2");
      await closeOk(d); eq([(await bk(a.id)).status, (await bk(b.id)).status], ["TRAVELLED", "TRAVELLED"], "ปิดหลังดูใหม่");
    });
    await st("RV-7", "[service] (ง) MN-10 ข: หน้าตัวอย่าง noShowOwing = การจองที่จะเป็นไม่มาและยังค้าง (ตรงไม่จ่าย 820,000 · จ่ายบางส่วน 300,000 ⇒ 520,000) · ไม่มีการจองจ่ายครบ/เอเจนซี่เก็บ/คนที่มา", async () => {
      const d = await mkDep(); const a = await staffBook(d); await checkin(a, 2); const n1 = await staffBook(d); const n2 = await staffBook(d); await payOk(n2, 300_000); await directPaid(d); await agencyBook("PTD", d);
      const pv = V(await preview(d, { u: "sc" }), "preview"); const srt = (x: unknown[][]) => x.sort((p, c) => String(p[0]).localeCompare(String(c[0])));
      eq(srt(asArr(pv.noShowOwing).map((x) => [x.bookingId, N(x.outstandingSatang)])), srt([[n1.id, 820_000], [n2.id, 520_000]]), "noShowOwing");
    });

    // ── (จ) MJ-1 × a2 ──
    await st("RV-8", "[service] (จ) MJ-1 × a2: เช็กอิน 2 ที่รอบต้นทาง → ร้านยกเลิกรอบ → ย้าย (MOVE) ไปรอบปลายทาง ⇒ ปิดรอบปลายทางเห็น \"ยังไม่เช็กอิน\" (checkedInPax 0 · ผล NO_SHOW · hasCheckinEvents false) · ปิดแล้วเป็น NO_SHOW ไม่มีแถวรับรู้", async () => {
      nb(fnOf("recordCheckinEvents", OPS), "บริการเช็กอิน (a1) ยังไม่มี");
      const src = await mkDep(); const dst = await mkDep("A", { date: new Date(Date.parse(`${bkkYmd(src.startsAt)}T00:00:00Z`) + 3 * DAY).toISOString().slice(0, 10) });
      const b = await staffBook(src); await checkinSvc(b, 2, new Date(src.startsAt.getTime() - 3 * HOUR)); eq(N((await bk(b.id)).checkedInPax), 2, "เช็กอินที่รอบต้นทาง");
      const tC = new Date(src.startsAt.getTime() - 2 * HOUR), tM = new Date(tC.getTime() + 30 * MIN);
      V(await call(T("cancelDepartureWithBookings"), shop(), { unitId: uA, departureId: src.id, expectedVersion: N((await q<Rec>(`SELECT version FROM "TripDeparture" WHERE id = $1`, [src.id]))[0]?.version), kind: "EXTERNAL", reason: "คลื่นลมแรง ประกาศเตือนภัย ทดสอบ", confirmBookings: 1, idempotencyKey: key("cd") }, { now: tC }), "ยกเลิกรอบต้นทาง");
      V(await call(T("resolveCancelledBooking"), shop(), { unitId: uA, bookingId: b.id, expectedVersion: N((await bk(b.id)).version), choice: "MOVE", targetDepartureId: dst.id, consent: { channel: "PHONE", at: new Date(tM.getTime() - 10 * MIN).toISOString(), note: "ลูกค้ายินยอมย้ายวันทางโทรศัพท์ ทดสอบปิดทริป" }, idempotencyKey: key("mv") }, { now: tM }), "ย้ายรอบ");
      eq((await bk(b.id)).departureId, dst.id, "อยู่รอบปลายทาง");
      const pv = V(await preview(dst), "preview รอบปลายทาง"); const row = asArr(pv.bookings).find((x) => x.bookingId === b.id) ?? {};
      eq([N(row.checkedInPax), row.outcome, pv.hasCheckinEvents], [0, "NO_SHOW", false], "หน้าตัวอย่างรอบปลายทาง");
      V(await closeWith(dst, pv.planHash), "ปิดรอบปลายทาง"); eq([(await bk(b.id)).status, (await revOf(b.id)).length], ["NO_SHOW", 0], "หลังปิด");
    });

    // ── (ช) แถวรับรู้/RETAINED ไม่ใช่เงินรับ ──
    await st("RV-9", "[service] (ช) ตัวอ่านเงินก่อน/หลัง ปิด + สรุปไม่มา (ตรงจ่ายครบเดินทาง · ลิงก์จ่ายครบ · เอเจนซี่ · ตรงจ่ายครบไม่มา): รายงานเงินสดของวันปิดและวันสรุป · tripMoneySummary · listTripDues · paid/refunded ของการจอง — ทุกช่องสตางค์เดิมเท่าเดิม (ยกเว้น vat.retainedVatSatang ของการจองไม่มา)", async () => {
      const d = await mkDep(); const a = await directPaid(d); const l = await linkBook("LD", d); const g = await agencyBook("PTD", d); const n = await directPaid(d); for (const b of [a, l, g]) await checkin(b, 2);
      const closedAt = after(d, 1), settleAt = new Date(closedAt.getTime() + X19H * HOUR + MIN); const sc = staffCtx("oa", { unit: uA, now: new Date(settleAt.getTime() + DAY) });
      const snap = async () => {
        const s: Record<string, Record<string, unknown>> = {};
        for (const day of [...new Set([bkkYmd(closedAt), bkkYmd(settleAt)])]) s[`cash:${day}`] = lv(V(await call(T("tripCashDay"), sc, { businessDate: day }), `tripCashDay ${day}`));
        for (const b of [a, l, g, n]) {
          s[`sum:${b.id}`] = lv(V(await call(T("tripMoneySummary"), sc, { bookingId: b.id }), "tripMoneySummary"));
          s[`dues:${b.id}`] = lv(V(await call(T("listTripDues"), sc, { bookingId: b.id }), "listTripDues"));
          const r = await bk(b.id); s[`bk:${b.id}`] = { paidSatang: N(r.paidSatang), refundedSatang: N(r.refundedSatang) };
        }
        return s;
      };
      const S0 = await snap(); ok(Object.values(S0).reduce((x, v) => x + Object.keys(v).length, 0) >= 40, `ช่องน้อยไป ${fmt(Object.keys(S0))}`);
      await closeOk(d, { now: closedAt }); await settle(d, closedAt); eq([(await bk(n.id)).status, (await retOf(n.id)).length, (await revOf(a.id)).length], ["NO_SHOW", 1, 1], "ฉาก (มีแถวรับรู้/RETAINED จริง)");
      const S1 = await snap(); const bad: string[] = [];
      for (const [k, v] of Object.entries(S0)) for (const [p0, x] of Object.entries(v)) { if (k === `sum:${n.id}` && p0 === "vat.retainedVatSatang") continue; if (!isDeepStrictEqual(x, S1[k]?.[p0])) bad.push(`${k}:${p0} ${fmt(x)}→${fmt(S1[k]?.[p0])}`); }
      eq(bad.slice(0, 6), [], "ตัวอ่านเงินก่อน/หลัง");
    });
    await st("RV-10", "[service] (ช × M6) ลูกหนี้หลังเดินทางต้องปรากฏ: TRAVELLED ค้าง 820,000 ⇒ tripMoneySummary.outstandingSatang = 820,000 = Σ ยอดค้างของงวด (ไม่ขัดกันในผลเดียว)", async () => {
      const d = await mkDep(); const b = await staffBook(d); await checkin(b, 2); await closeOk(d);
      const v = V(await call(T("tripMoneySummary"), staffCtx("oa", { unit: uA, now: after(d, 2) }), { bookingId: b.id }), "tripMoneySummary");
      eq([v.status, N(v.outstandingSatang), asArr(v.dues).reduce((x, y) => x + N(y.outstandingSatang), 0)], ["TRAVELLED", 820_000, 820_000], "[สถานะ, outstanding, Σ งวด]");
    });

    // ── (ซ) HOLD กลายเป็นขายระหว่างดูตัวอย่างกับยืนยัน ──
    await st("RV-11", "[service] (ซ) HOLD ที่จ่ายครบระหว่างดูตัวอย่างกับยืนยัน ⇒ ยืนยันด้วย hash เดิม PLAN_CHANGED (ไม่ถูกปิดเป็นไม่มาเงียบ ๆ) · ไม่มีแถวปิด · การจองคง PAID · ดูใหม่เห็นเป็นไม่มา (ร้านยืนยันเอง)", async () => {
      const d = await mkDep(); const a = await directPaid(d); await checkin(a, 2); const h = await pubHold(d);
      const pv = V(await preview(d), "preview"); ok(!asArr(pv.bookings).some((x) => x.bookingId === h.id), "HOLD อยู่ในแผน");
      await payOk(h, 820_000, { now: new Date(NOW.getTime() + 5 * MIN) }); eq((await bk(h.id)).status, "PAID", "HOLD จ่ายแล้ว");
      rej(await closeWith(d, pv.planHash), "PLAN_CHANGED", "hash เดิม"); eq([(await closeRow(d)).length, (await bk(h.id)).status], [0, "PAID"], "ไม่เปลี่ยน");
      const pv2 = V(await preview(d), "preview ใหม่"); eq((asArr(pv2.bookings).find((x) => x.bookingId === h.id) ?? {}).outcome, "NO_SHOW", "ดูใหม่เห็นไม่มา");
    });

    // ── (ฌ) migration 20270207010000_trips_t15b ──
    await st("RV-12", "[db] (ฌ) CHECK TripMoneyEvent_tender_none_check: NONE กับ RETAINED/RECEIVED/REFUNDED ⇒ 23514 · NONE กับ REVENUE_RECOGNISED ผ่าน · RETAINED ด้วย PROMPTPAY/AGENCY ผ่าน · แถว trips-ns: ทั้งชุด tender = ของใบรับ (ตรง) หรือ AGENCY (เอเจนซี่) ไม่มี NONE", async () => {
      const b = await staffBook(await mkDep());
      const ins = (kind: string, tender: string): [string, unknown[]] => [`INSERT INTO "TripMoneyEvent" (id, "tenantId", "unitId", "bookingId", kind, "amountSatang", "vatSatang", "passThroughSatang", tender, "postingStatus", "idempotencyKey", "updatedAt") VALUES ($1, $2, $3, $4, $5, 1, 0, 0, $6, 'UNPOSTED', $7, now())`, [rid("me"), tA, uA, b.id, kind, tender, `qc:${hex(6)}`]];
      const r = await codesC([ins("RETAINED", "NONE"), ins("RECEIVED", "NONE"), ins("REFUNDED", "NONE"), ins("REVENUE_RECOGNISED", "NONE"), ins("RETAINED", "PROMPTPAY"), ins("RETAINED", "AGENCY")]);
      const C = "23514:TripMoneyEvent_tender_none_check"; eq(r, [C, C, C, "", "", ""], "CHECK");
      const bad = await q<Rec>(`SELECT e.id FROM "TripMoneyEvent" e LEFT JOIN "TripMoneyEvent" r ON r.id = e."refEventId" WHERE e."tenantId" = ANY($1::text[]) AND e."idempotencyKey" LIKE 'trips-ns:%' AND NOT ((e."idempotencyKey" LIKE '%:agent' AND e.tender = 'AGENCY') OR (r.kind = 'RECEIVED' AND e.tender = r.tender))`, [tenantIds]);
      eq(bad.map((x) => x.id), [], "tender ของแถว trips-ns:"); ok((await q<Rec>(`SELECT 1 FROM "TripMoneyEvent" WHERE "tenantId" = ANY($1::text[]) AND "idempotencyKey" LIKE 'trips-ns:%' LIMIT 1`, [tenantIds])).length, "ยังไม่มีแถว trips-ns: ในชุด (positive control)");
    });

    // ── ORACLE-EDIT a1.5a3 S-2 (พฤติกรรม): ปิดทริปแตะ AgentCommission ได้เฉพาะ status/earned* ──
    await st("RV-13", "[service] ตัวเขียน AgentCommission ใน close.ts (คู่กับ a1.5a3 S-2): ปิด + สรุปไม่มา (NETTED เดินทาง · PAYOUT เดินทาง · PAYOUT ไม่มา) ⇒ จำนวนแถวเท่าเดิม (ไม่ INSERT) · ช่องอื่นนอก status/earnedSatang/earnedVatSatang/earnedAt/updatedAt ไม่เปลี่ยน · สถานะใหม่ ∈ EARNED/VOID", async () => {
      const d = await mkDep(); const g = await agencyBook("PTD", d); const l = await linkBook("LD", d); const n = await linkBook("LNC", d); await checkin(g, 2); await checkin(l, 2);
      const ids = [g.id, l.id, n.id];
      const snapC = async () => (await q<Rec>(`SELECT * FROM "AgentCommission" WHERE "bookingId" = ANY($1::text[]) ORDER BY id`, [ids])).map((r) => { const x: Rec = { ...r }; for (const k of ["status", "earnedSatang", "earnedVatSatang", "earnedAt", "updatedAt"]) delete x[k]; return JSON.stringify(x); });
      const n0 = await countOf(`SELECT count(*)::int AS n FROM "AgentCommission" WHERE "tenantId" = $1`, [tA]); const c0 = await snapC(); eq(c0.length, 3, "ฟิกซ์เจอร์คอมฯ 3 แถว");
      const closedAt = after(d, 1); await closeOk(d, { now: closedAt }); await settle(d, closedAt);
      eq([await countOf(`SELECT count(*)::int AS n FROM "AgentCommission" WHERE "tenantId" = $1`, [tA]), await snapC()], [n0, c0], "จำนวนแถว/ช่องอื่น");
      const sts = await Promise.all(ids.map(async (id) => String((await commOf(id)).status))); ok(sts.every((x) => ["EARNED", "VOID"].includes(x)), `สถานะ ${fmt(sts)}`);
    });

    // ═══ มติผู้คุม รอบ 6 (ORACLE-EDIT T1.5a2 · ข้อสอบเพิ่มของรอบแก้ a2) ═══
    const cancelAgency = async (b: Bk, now = NOW) => {
      const sc = staffCtx(ownerOfUnit(b.d.unit), { unit: b.d.unit, now });
      const qq = V(await call(T("cancelAgencyBooking"), sc, { bookingId: b.id, mode: "QUOTE", reasonKind: "CUSTOMER", reason: "ลูกค้ายกเลิก ทดสอบ" }), "QUOTE");
      V(await call(T("cancelAgencyBooking"), sc, { bookingId: b.id, mode: "EXECUTE", reasonKind: "CUSTOMER", reason: "ลูกค้ายกเลิก ทดสอบ", expectedVersion: N((await bk(b.id)).version), idempotencyKey: key("acx"), expectedCancellationSatang: N(qq.cancellationSatang ?? R(qq.quote).cancellationSatang) }), "EXECUTE");
    };
    await st("RV-14", "[service] r6 MJ-1: รอบปกติ (ไม่ถูกยกเลิก) ที่ไม่เหลือการจองขายแล้ว — การจองเอเจนซี่เดียว (PTC · A23 ปิด) ยกเลิกคืน 50% ⇒ งาน ณ startsAt − 1 ชม. คง PENDING · ณ startsAt + 1 นาที ⇒ EARNED 52,500 · earnedVat 0 · ไม่มีแถวปิด · การจองคง CANCELLED", async () => {
      const d = await mkDep("A", { date: "2026-11-30" }); const a = await agencyBook("PTC", d); await cancelAgency(a);
      eq([(await bk(a.id)).status, (await commOf(a.id)).status, N((await commOf(a.id)).clawbackSatang)], ["CANCELLED", "PENDING", HAND.CX50.Cr], "ฟิกซ์เจอร์");
      await job(new Date(d.startsAt.getTime() - HOUR), [tA]); eq((await commOf(a.id)).status, "PENDING", "ก่อน startsAt");
      await job(new Date(d.startsAt.getTime() + MIN), [tA]); const c = await commOf(a.id);
      eq([c.status, N(c.earnedSatang), N(c.earnedVatSatang), (await closeRow(d)).length, (await bk(a.id)).status], ["EARNED", HAND.CX50.earned, 0, 0, "CANCELLED"], "หลัง startsAt");
    });
    await st("RV-15", "[service] r6 MJ-1: การจองที่ขายหลังปิดทริปแล้วถูกยกเลิกทีหลัง (เอเจนซี่ PTC · คืน 50%) ⇒ งานรอบถัดไปทำคอมฯ EARNED 52,500", async () => {
      const d = await mkDep("A", { date: "2026-11-30" }); const o = await directPaid(d); await checkin(o, 2); await closeOk(d);
      const a = await agencyBook("PTC", d); await cancelAgency(a); eq([(await bk(a.id)).status, (await commOf(a.id)).status], ["CANCELLED", "PENDING"], "ฟิกซ์เจอร์ (ขายหลังปิด → ยกเลิก)");
      await job(after(d, 3), [tA]); const c = await commOf(a.id); eq([c.status, N(c.earnedSatang)], ["EARNED", HAND.CX50.earned], "หลังงาน");
    });
    const rejectedOn = async (d: D, other: Bk) => {
      const f = fnOf("recordCheckinEvents", OPS); nb(f, "บริการเช็กอิน (a1) ยังไม่มี");
      await call(f as AnyFn, staffCtx(ownerOfUnit(d.unit), { unit: d.unit, now: new Date(d.startsAt.getTime() + 30 * MIN) }), { departureId: d.id, events: [{ bookingId: other.id, kind: "CHECKIN", paxCount: 2, deviceId: "qcdev1", epoch: N((await bk(other.id)).checkinEpoch ?? 0) || 0, eventKey: `ck:qcdev1:${randomUUID()}` }] });
      if (!(await q<Rec>(`SELECT 1 FROM "TripCheckinEvent" WHERE "departureId" = $1`, [d.id])).length) { INFO.push("rejectedOn: บริการไม่บันทึกแถว REJECTED ⇒ ฟิกซ์เจอร์ SQL (ประกาศ)"); await insertRow("TripCheckinEvent", { id: rid("ce"), tenantId: d.tenant, unitId: d.unit, departureId: d.id, bookingId: other.id, kind: "CHECKIN", paxCount: 2, deviceId: "qcsql", receivedAt: new Date(d.startsAt.getTime() + 30 * MIN), actorKind: "STAFF", actorRef: USR.oa, eventKey: `ck:qcsql:${randomUUID()}`, result: "REJECTED", reason: "WRONG_DEPARTURE", updatedAt: new Date() }); }
      const rs = await q<Rec>(`SELECT result FROM "TripCheckinEvent" WHERE "departureId" = $1`, [d.id]);
      eq([rs.length >= 1, rs.every((x) => x.result !== "APPLIED"), N((await bk(other.id)).checkedInPax)], [true, true, 0], "ฟิกซ์เจอร์ (มีแต่เหตุการณ์ไม่ APPLIED)");
    };
    await st("RV-16", "[service] r6 MJ-2 (งานปิดเอง · ร้าน J): รอบที่มีแต่เหตุการณ์ REJECTED (สแกนการจองของรอบอื่น) ไม่มี APPLIED ⇒ งานปิดเอง SYSTEM · ทุกการจอง TRAVELLED", async () => {
      const d = await mkDep("J"); const a = await directPaid(d); const other = await directPaid(await mkDep("J")); await rejectedOn(d, other);
      await job(after(d, 12 + 1 / 60), [tJ]); eq([(await closeRow(d)).length, (await bk(a.id)).status], [1, "TRAVELLED"], "ปิดเอง");
    });
    await st("RV-17", "[service] r6 MJ-2 (ร้านกด): รอบที่มีแต่เหตุการณ์ REJECTED ⇒ หน้าตัวอย่าง hasCheckinEvents false · รายการรอปิดไม่ขึ้น PARTIAL_SCAN · ติ๊ก \"ทุกคนเดินทาง\" ได้ ⇒ TRAVELLED", async () => {
      const d = await mkDep(); const a = await directPaid(d); const other = await directPaid(await mkDep()); await rejectedOn(d, other);
      eq(R((await preview(d)).value).hasCheckinEvents, false, "hasCheckinEvents"); eq(hasReason(await awaiting(d, after(d, 13)), d, /partial/i).length, 0, "PARTIAL_SCAN");
      await closeOk(d, { allTravelled: true }); eq((await bk(a.id)).status, "TRAVELLED", "ติ๊กทุกคนเดินทาง");
    });
    await st("RV-18", "[service] r6 MJ-2 (ข้อผู้ตรวจ ID-11 · ตัวควบคุมกลับด้าน): เช็กอิน APPLIED แล้วยกเลิกจนทุกการจอง 0 คน ⇒ ยังถือว่าสแกน: งานไม่ปิดเอง · ติ๊กทุกคนเดินทางไม่ได้", async () => {
      nb(fnOf("undoCheckin", OPS), "undoCheckin (a1) ยังไม่มี");
      const d = await mkDep("J"); const a = await directPaid(d); await checkinSvc(a, 1); eq(N((await bk(a.id)).checkedInPax), 1, "เช็กอิน");
      V(await call(fnOf("undoCheckin", OPS) as AnyFn, staffCtx("oj", { unit: uJ, now: new Date(d.startsAt.getTime() + 40 * MIN) }), { bookingId: a.id, paxCount: 0, expectedCheckedInPax: 1, eventKey: `ck:qcdev1:${randomUUID()}` }), "ยกเลิกเช็กอิน");
      await job(after(d, 13), [tJ]); eq((await closeRow(d)).length, 0, "งานไม่ปิดเอง");
      const pv = await preview(d, { allTravelled: true, now: after(d, 13) }); const r = pv.ok === true ? await closeWith(d, R(pv.value).planHash, { allTravelled: true, now: after(d, 13) }) : pv; ok(r.ok !== true, `ติ๊กทุกคนเดินทางได้: ${fmt(r).slice(0, 160)}`);
    });
    await st("RV-19", "[service] r6 MN-2: สรุปไม่มาที่ถูกข้าม (เอเจนซี่ไม่มา · snapshot อ่านยอดไม่ได้) — งานรัน 3 รอบ (+48 ชม. · +49 · +50) ⇒ ไม่มีแถวเงิน/งวด/คอมฯ เปลี่ยนหลังรอบแรก · คำเตือนที่อ้างการจองนี้ ≤ 1 แถว", async () => {
      const d = await mkDep(); const a = await directPaid(d); const g = await agencyBook("PTD", d); await checkin(a, 2); await breakSnap(g.id);
      const closedAt = after(d, 1); await closeOk(d, { now: closedAt }); eq((await bk(g.id)).status, "NO_SHOW", "ฟิกซ์เจอร์ (ไม่มา)");
      const rowsOf = async () => JSON.stringify([await moneyRows(g.id), await duesOf(g.id), await commOf(g.id), (await bk(g.id)).updatedAt]);
      await settle(d, closedAt); const r1 = await rowsOf(); await settle(d, closedAt, 1); await settle(d, closedAt, 2);
      const warns = await countOf(`SELECT count(*)::int AS n FROM "OpsEvent" WHERE "tenantId" = $1 AND detail LIKE $2`, [tA, `%${g.id}%`]);
      eq([await rowsOf() === r1, warns <= 1], [true, true], `[ไม่มีอะไรเปลี่ยนหลังรอบแรก, คำเตือน ≤ 1 (ได้ ${warns})]`);
    });
    await st("RV-20", "[service] r6 MN-3: รอบที่จบเกิน 31 วัน/90 วันยังไม่ปิด — ร้าน A: รายการรอปิด ณ endsAt + 40 วัน และ + 100 วัน ยังขึ้น OVERDUE · ร้าน J: งาน ณ endsAt + 40 วัน ปิดเอง · อีกรอบ ณ endsAt + 100 วัน ปิดเอง", async () => {
      const d = await mkDep(); await directPaid(d);
      eq([hasReason(await awaiting(d, after(d, 40 * 24)), d, /overdue/i).length, hasReason(await awaiting(d, after(d, 100 * 24)), d, /overdue/i).length], [1, 1], "รายการรอปิด [+40 วัน, +100 วัน]");
      const j1 = await mkDep("J"); await directPaid(j1); await job(after(j1, 40 * 24), [tJ]);
      const j2 = await mkDep("J"); await directPaid(j2); await job(after(j2, 100 * 24), [tJ]);
      eq([(await closeRow(j1)).length, (await closeRow(j2)).length], [1, 1], "งานปิดเอง [+40 วัน, +100 วัน]");
    });
    await st("RV-21", "[service] r6 MN-4: ทางเร็วของ closeTrip ข้ามหน่วย — su2 (เข้าได้เฉพาะ uA2) ส่ง unitId uA2 + รอบของ uA ที่ปิดแล้ว · เจ้าของส่งคีย์เดิมแต่ unitId uA2 ⇒ ไม่ ok · ไม่มีผลการปิด (closedAt/planHash/travelledCount) ของหน่วย uA รั่วในคำตอบ", async () => {
      const d = await mkDep(); const a = await directPaid(d); await checkin(a, 2); const pv = V(await preview(d), "preview"); const k = key("mn4"); V(await closeWith(d, pv.planHash, { key: k }), "ปิด");
      const cr = (await closeRow(d))[0] ?? {}; const leaks = (r: Rec) => [String(cr.planHash), "closedAt", "travelledCount", "noShowFixUntil"].filter((x) => fmt(r).includes(x));
      const r1 = await closeWith(d, pv.planHash, { u: "su2", unit: uA2 }); const r2 = await closeWith(d, pv.planHash, { unit: uA2, key: k });
      eq([r1.ok === true, leaks(r1), r2.ok === true, leaks(r2)], [false, [], false, []], "ข้ามหน่วย [su2 ok, รั่ว, เจ้าของคีย์เดิม ok, รั่ว]");
    });
    await st("RV-22", "[service] r6 MN-7: หน่วยที่ปิดใช้ (BusinessUnit.status = PAUSED · ฟิกซ์เจอร์ SQL ชั่วคราว) ⇒ งานปิดเองข้าม · คืน ACTIVE ⇒ งานปิดได้ (ตัวควบคุม)", async () => {
      const d = await mkDep("J"); const a = await directPaid(d);
      await q(`UPDATE "BusinessUnit" SET status = 'PAUSED' WHERE id = $1`, [uJ]);
      try { await job(after(d, 13), [tJ]); eq((await closeRow(d)).length, 0, "หน่วยปิดใช้ ⇒ ไม่ปิดเอง"); }
      finally { await q(`UPDATE "BusinessUnit" SET status = 'ACTIVE' WHERE id = $1`, [uJ]); }
      await job(after(d, 13), [tJ]); eq([(await closeRow(d)).length, (await bk(a.id)).status], [1, "TRAVELLED"], "ตัวควบคุม");
    });
    await st("RV-23", "[service] r6 MN-8: การจองลิงก์ถือแล้วหมดเวลา (EXPIRED · runExpireHolds) ⇒ ปิดทริป + งานหลัง startsAt: คอมฯ คง PENDING (ไม่ VOID — ฟื้นได้) · ขึ้นรายการต้องดู (/review/) พร้อม bookingId", async () => {
      const d = await mkDep(); const o = await directPaid(d); await checkin(o, 2); const l = await linkBook("LD", d, 0); eq((await commOf(l.id)).status, "PENDING", "ฟิกซ์เจอร์ PENDING");
      await withTimer(call(T("runExpireHolds"), new Date(NOW.getTime() + 6 * HOUR), { tenantIds: [tA] }), 90_000, "runExpireHolds"); eq((await bk(l.id)).status, "EXPIRED", "หมดเวลา");
      await closeOk(d); await job(after(d, 2), [tA]);
      const items = await awaiting(d, after(d, 3)); const inReview = hasReason(items, d, /review/i).some((x) => JSON.stringify(x).includes(l.id));
      eq([(await commOf(l.id)).status, inReview], ["PENDING", true], "[คอมฯ, ต้องดู]");
    });
    await st("RV-24", "[service] r6 MJ-1 + MN-5 (แบบย่อ): รอบที่คอมฯ ของการจองยกเลิกถูกข้าม (SKIP · ฟิกซ์เจอร์ SQL 205 รอบ startsAt/ id มาก่อน) ไม่ทำให้งานค้างที่หัวรายการ — รอบจริงที่อยู่ท้าย (PTC ยกเลิก 50%) ยังได้ EARNED 52,500 ใน 1 รอบงาน · (ย่อ: ข้ามที่ SKIP ด้วย snapshot ว่าง แทนรอบที่มีคำขอคืนเปิด) · ลบฟิกซ์เจอร์ท้ายข้อ", async () => {
      const deps: string[] = [], bks: string[] = [], cms: string[] = []; const p = PRD.A as Prod;
      try {
        for (let i = 0; i < 205; i++) {
          const id = rid("c"); const st0 = new Date(BKK("2026-11-20", "06:00").getTime() + i * MIN);
          await insertRow("TripDeparture", { id, tenantId: tA, unitId: uA, productId: p.id, optionId: p.opt, scheduleId: null, localDate: "2026-11-20", startsAt: st0, endsAt: new Date(st0.getTime() + 8 * HOUR), status: "OPEN", capacity: 40, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: st0, version: 0, updatedAt: new Date() }); deps.push(id);
          const b = await insertRow("TripBooking", { id: rid("b"), tenantId: tA, unitId: uA, code: `QX${hex(5)}`.toUpperCase(), publicTokenHash: hex(32), status: "CANCELLED", productId: p.id, departureId: id, travelDate: "2026-11-20", channel: "COUNTER", collectMode: "SHOP", payMethod: "PAY_LATER", contactRoute: "DIRECT", currency: "THB", grossSatang: 0, discountSatang: 0, agentDiscountSatang: 0, passThroughSatang: 0, vatSatang: 0, commissionSatang: 0, commissionVatSatang: 0, whtSatang: 0, netToShopSatang: 0, accountingState: "NONE", policySnapshot: {}, updatedAt: new Date() }); bks.push(b);
          cms.push(await insertRow("AgentCommission", { id: rid("cm"), tenantId: tA, agentAccountId: ACC.PTC, bookingKind: "TRIP", bookingId: b, bookingUnitId: uA, baseSatang: 700_000, rateBp: 1_500, commissionSatang: 105_000, vatSatang: 0, whtMode: "NONE", whtRateBp: 0, whtSatang: 0, clawbackSatang: 52_500, currency: "THB", status: "PENDING", settleMode: "NETTED", updatedAt: new Date() }));
        }
        const d = await mkDep("A", { date: "2026-11-30" }); const a = await agencyBook("PTC", d); await cancelAgency(a);
        await job(new Date(d.startsAt.getTime() + MIN), [tA]);
        const stuck = await countOf(`SELECT count(*)::int AS n FROM "AgentCommission" WHERE id = ANY($1::text[]) AND status = 'PENDING'`, [cms]);
        eq([(await commOf(a.id)).status, N((await commOf(a.id)).earnedSatang)], ["EARNED", HAND.CX50.earned], `รอบท้ายรายการ (ฟิกซ์เจอร์ที่ยัง PENDING ${stuck}/205)`);
      } finally {
        try { await q(`DELETE FROM "AgentCommission" WHERE id = ANY($1::text[])`, [cms]); await q(`DELETE FROM "TripBooking" WHERE id = ANY($1::text[])`, [bks]); await q(`DELETE FROM "TripDeparture" WHERE id = ANY($1::text[])`, [deps]); } catch (e) { INFO.push(`RV-24: ลบฟิกซ์เจอร์ไม่หมด ${errMsg(e)}`); }
      }
    });
  });

  // ═══════════════ NA ไม่มีบัญชี V2 / ไม่จ่าย / ไม่หัก ณ ที่จ่าย ═══════════════
  await group("NA", "ไม่ลงบัญชี V2 · ไม่จ่ายคอมฯ · ไม่หัก ณ ที่จ่าย · ไม่เขียนสมุดเอเจนซี่", () => needClose(["runTripAutoClose"]), async () => {
    await st("NA-1", "[service] ปิด + สรุปไม่มา (ตรง · เอเจนซี่ · ลิงก์): ตารางบัญชี/สมุด/ใบแจ้งยอด/จ่ายคอมฯ/สมาชิก/แต้ม ของร้านไม่เปลี่ยน (ลายนิ้วมือ) · ตารางที่เปลี่ยนจริงจดเป็น INFO", async () => {
      const d = await mkDep(); const a = await directPaid(d); const g = await agencyBook("PTD", d); await linkBook("LD", d); const n = await directPaid(d); await checkin(a, 2); await checkin(g, 2); void n;
      const fp0 = await fingerprint([tA]); const closedAt = after(d, 1); await closeOk(d, { now: closedAt }); await settle(d, closedAt); const fp1 = await fingerprint([tA]);
      const ch = fpDiff(fp0, fp1); INFO.push(`NA-1: ตารางที่เปลี่ยน ${ch.join(", ")}`);
      eq(ch.filter((t) => /^(Agent(Ledger|Balance|Statement|Payout|Settlement)|Account|Acc[A-Z]|Journal|Wht|Withholding|Member|Point|Loyalty|Wallet|Voucher|TaxInvoice|Receipt)/.test(t)), [], "ตารางต้องห้าม");
    });
    await st("NA-2", "[db] แถวเงินที่ใบเขียน (REVENUE_RECOGNISED · RETAINED trips-ns:) ทั้งหมดในชุด: UNPOSTED · accountDocId/accountEntryId ว่าง · postingAttempts 0 · whtByCustomerSatang ว่าง", async () => {
      const rows = await q<Rec>(`SELECT id, "postingStatus", "accountDocId", "accountEntryId", "postingAttempts", "whtByCustomerSatang" FROM "TripMoneyEvent" WHERE "tenantId" = ANY($1::text[]) AND (kind = 'REVENUE_RECOGNISED' OR "idempotencyKey" LIKE 'trips-ns:%')`, [tenantIds]);
      ok(rows.length > 0, "ไม่มีแถวของใบในชุด"); eq(rows.filter((r) => r.postingStatus !== "UNPOSTED" || r.accountDocId || r.accountEntryId || N(r.postingAttempts) !== 0 || r.whtByCustomerSatang !== null).map((r) => r.id), [], "แถวที่ลงบัญชี");
    });
    await st("NA-3", "[db] คอมฯ ที่ EARNED: whtSatang/clawbackWhtSatang เท่าค่าตอนยืนยัน · คอลัมน์จ่าย (paid*/payout*/settled*) ว่าง", async () => {
      const cs = (await cols("AgentCommission", true)).map((c) => c.column_name).filter((c) => /^(paid|payout|settled)/i.test(c));
      const rows = await q<Rec>(`SELECT * FROM "AgentCommission" WHERE "tenantId" = ANY($1::text[]) AND status = 'EARNED'`, [tenantIds]); ok(rows.length > 0, "ไม่มีคอมฯ EARNED");
      eq(rows.filter((r) => cs.some((c) => r[c] !== null && r[c] !== 0 && r[c] !== false)).map((r) => r.id), [], `คอลัมน์จ่าย ${cs.join(",")}`);
      eq(rows.filter((r) => r.settleMode === "NETTED" && N(r.whtSatang) !== 3_150).map((r) => r.id), [], "WHT ของ NETTED (ตอนยืนยัน 3,150)");
    });
    await st("NA-4", "[code] trips/close.ts ไม่ import modules/account · ไม่เขียน AgentLedgerEntry · ไม่เรียกพอร์ตลงบัญชี (recogniseTripRevenue/post*)", () => {
      const s = stripComments(read("src/lib/modules/trips/close.ts")); nb(s, "ไม่มี trips/close.ts");
      eq([/@\/lib\/modules\/account/.test(s), /INSERT\s+INTO\s+"AgentLedgerEntry"/i.test(s), /recogniseTripRevenue|postingPort\.|postTripMoney/.test(s)], [false, false, false], "close.ts");
    });
  });

  // ═══════════════ TD tender NONE ═══════════════
  await group("TD", "tender NONE: ไม่อยู่ใน TRIP_TENDERS · รับเงินด้วย NONE ไม่ได้ (MINOR 2) · CHECK ของฐานรับ NONE (OQ183)", () => null, async () => {
    await st("TD-1", "[pure] TRIP_TENDERS ไม่มี \"NONE\" (เขียวตั้งแต่รอบ 0 · ต้องเขียวตลอด)", () => { const t = TRI.mod?.TRIP_TENDERS; ok(Array.isArray(t) && t.length >= 4, "ไม่มี TRIP_TENDERS"); ok(!(t as string[]).includes("NONE"), "มี NONE"); });
    await st("TD-2", "[service] recordTripPayment tender \"NONE\" ⇒ VALIDATION · ไม่มีใบรับ (เขียวตั้งแต่รอบ 0)", async () => {
      needFx(); const b = await staffBook(await mkDep()); const r = await call(T("recordTripPayment"), staffCtx("oa", { unit: uA }), { bookingId: b.id, amountSatang: 100_000, tender: "NONE", idempotencyKey: key("tn") });
      ok(r.ok === false && r.code === "VALIDATION", `ต้อง VALIDATION: ${fmt(r)}`); eq((await rcvOf(b.id)).length, 0, "ใบรับ");
    });
    await st("TD-3", "[db] CHECK TripMoneyEvent_tender_check รับ NONE (หลัง migration) · ยังปฏิเสธค่าอื่น (BOGUS ⇒ 23514) · ชุดใหม่ครอบชุดเดิม", async () => {
      const def = String((await q<Rec>(`SELECT pg_get_constraintdef(oid) AS d FROM pg_constraint WHERE conname = 'TripMoneyEvent_tender_check'`))[0]?.d ?? ""); nb(/'NONE'/.test(def), "CHECK ยังไม่รับ NONE");
      for (const t of ["CASH", "PROMPTPAY", "TRANSFER", "CARD", "AGENCY"]) ok(def.includes(`'${t}'`), `ชุดใหม่ไม่มี ${t}`);
      const b = await staffBook(await mkDep()); const ins = (tender: string): [string, unknown[]] => [`INSERT INTO "TripMoneyEvent" (id, "tenantId", "unitId", "bookingId", kind, "amountSatang", "vatSatang", "passThroughSatang", tender, "postingStatus", "idempotencyKey", "updatedAt") VALUES ($1, $2, $3, $4, 'REVENUE_RECOGNISED', 1, 0, 0, $5, 'UNPOSTED', $6, now())`, [rid("me"), tA, uA, b.id, tender, `qc:${hex(6)}`]];
      const r = await codesC([ins("NONE"), ins("BOGUS")]); eq([r[0], String(r[1]).split(":")[0]], ["", "23514"], "CHECK");
    });
  });

  // ═══════════════ Z ปิดท้าย ═══════════════
  await group("Z", "ปิดท้าย: ค่าคงที่ทั้งชุด · ไม่มีคำขอออกนอก", () => null, async () => {
    await st("Z-1", "[db] ค่าคงที่ V1–V9 ทั้งชุด (ส่วนที่ตารางยังไม่มี = ข้าม) ว่าง", async () => { eq(await invRun(tenantIds), [], "ค่าคงที่"); });
    await st("Z-2", "[harness] ไม่มีคำขอเครือข่ายออกนอกเครื่อง", () => eq(BLOCKED, [], "คำขอออกนอก"));
  });
  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const left = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]); console.log(`  ฟิกซ์เจอร์ค้างหลังลบ: ${left[0]?.n ?? "?"} ร้าน`); } catch { /* */ }
  try { const dbm = await tryImport("@/lib/core/db"); const p = asRec(dbm.mod?.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } catch { /* */ }
  await pool.end().catch(() => undefined);
  globalThis.fetch = REAL_FETCH;
}

const failed = cks.filter((c) => c.res === "FAIL"), skipped = cks.filter((c) => c.res === "SKIP");
const passed = cks.length - failed.length - skipped.length;
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-(\d+|X)$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
const notBuilt = failed.filter((c) => c.why.includes(NB)).map((c) => c.id);
const broken = failed.filter((c) => !notBuilt.includes(c.id) && (/^(PC|P0)-/.test(c.id) || /-X$/.test(c.id) || c.id === "FATAL")).map((c) => c.id);
const otherRed = failed.filter((c) => !notBuilt.includes(c.id) && !broken.includes(c.id)).map((c) => c.id);
console.log(`\n===== QC TRIPS T1.5a2 · ปิดทริป + เงิน =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} · ข้าม ${skipped.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`แดง "ยังไม่สร้าง": ${notBuilt.join(" ") || "ไม่มี"} · พัง (ข้อสอบ/ฟิกซ์เจอร์/ตัวควบคุม): ${broken.join(" ") || "ไม่มี"} · แดงอื่น: ${otherRed.join(" ") || "ไม่มี"}`);
for (const i of INFO) console.log(`ℹ️ ${i}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), notBuilt, broken, otherRed, skipped: skipped.map((c) => c.id), groups: groupsOut })}`);
process.exit(exitCode);

/*
 * คำแนะนำของผู้เขียนข้อสอบ (OT-n) — จุดที่ใบ/มติไม่ระบุรูป ข้อสอบตรึงค่าที่สมเหตุผลที่สุด (ผู้คุมแก้ได้ด้วย ORACLE-EDIT):
 * OT-1 สัญญาชื่อทั้งหมดอยู่หัวไฟล์ · รูปเรียกบริการ a2 ตาม cancelDepartureWithBookings (TripCtx {tenantId, actorUserId} + input มี unitId + opts {now})
 * OT-2 ชื่อปฏิเสธตรวจที่ code หรือ details.reason (ไม่บังคับว่าเป็น code ไหน) — B2 ใช้ PLAN_CHANGED ตามมติ (รายงานผู้ตรวจเขียน STALE)
 * OT-3 ปิดไม่ติ๊ก "ทุกคนเดินทาง" บนรอบที่ไม่มีเหตุการณ์เช็กอินเลย ⇒ ทุกการจอง NO_SHOW (ตามแถว 2 ของตาราง §3 · ร้านยืนยันในหน้าตัวอย่าง)
 * OT-4 รอปิดทริป (M8-2) · ขายหลังปิด (M4) · สแกนบางส่วน (OQ177) อ่านผ่านตัวอ่านเดียว listTripsAwaitingClose (12b §5) · จับเหตุแบบไม่สนรูปคำ
 * OT-5 earnedAt ของ AFTER_TRAVEL = closedAt (= now ที่ส่งเข้า) · ON_CONFIRM = AgentCommission.createdAt (MINOR 6)
 * OT-6 มติ B1 บรรทัดผู้คุม "ทางพนักงานเท่านั้น (ไม่เปิด QR/หน้าจ่ายของลูกค้า)" ชนะข้อเสนอผู้ตรวจ "QR สาธารณะออกให้ได้" ⇒ PY-4
 */
