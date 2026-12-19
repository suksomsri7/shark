// QC — TRIPS L1.4 รอบ a1a · Liveaboard แกนตัวนับเตียง: ถือ/ยืนยัน/ปล่อย/กวาด/คืนเตียง (ทาง placeHold ตรง) + ผู้เรียกทุกตัว (ตาราง 17 แถว §2.6)
//   + REHOLD ชุดเตียงเดิม + รับเงินหลังหมดเวลา (ฟิกซ์เจอร์ STAND-IN: snapshot ไม่มีผัง ⇒ NOT_SELLABLE ⇒ คืนเงิน · ฟื้นจริงอยู่ใน a3 หมวด L) + ปิดทางแก้การจอง/ย้ายบนรอบเตียง · ขายเหมาเคบินเท่านั้น · ไม่มี migration
// ORACLE-EDIT L1.4 §5.9 (a3 · A3-M1 · ผู้เขียนข้อสอบ 19 ธ.ค. 2569): L-1 L-2 คงผลคาด REFUND NOT_SELLABLE — ฟิกซ์เจอร์ STAND-IN จองบนรอบนับที่นั่งแล้วแปลงเป็นรอบเตียง ⇒ policySnapshot.deckPlanVersionId = null ≠ ผังของรอบ ⇒ ตรงกรณีผังเปลี่ยนรุ่น (R7-T4) · แก้เฉพาะชื่อข้อ/หัวไฟล์ · ถ้าแดงเมื่อรันจริง = ผู้สร้างรายงาน
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนมีโค้ด) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// ที่มา: ledger/trips-briefs/L1.4-current.md §1 §1.1 §2 (a1a ทั้งหมด = ขอบเขตชี้ขาด) §7 (ผู้รอล็อกจริงของ a1a: #1 #5 #6 #7 #8 #9 #10 #11)
//        + reviews/L1.4-brief-review.md B-1 B-3 MJ-1 MJ-2 MJ-4 · TRIPS-PROCESS-LEAN.md (ไม่มีข้อ S ขอบเขต/งบบรรทัด)
// กลุ่ม: PC ตัวควบคุม+ตัวกลายพันธุ์ของตัวตรวจ (เขียวก่อนสร้าง) · H ถือ/ยืนยัน/ปล่อย/กวาด/ต่ออายุ · W รูปคำขอ §2.1 · C ตาราง §2.6 · R REHOLD · L รับเงินหลังหมดเวลา
//        G ทางปิด · X พร้อมกัน (ผู้รอล็อกจริง) · P เผยแพร่ผัง/เปิดคืนหลังการจองหมดเวลา/ยกเลิก (B-1) · T แยกร้าน/รอบ · N ทางทัวร์เดิม · E ปิดท้าย
// ข้อคงที่ (§1.1) ตรวจด้วยตัวช่วยเดียว `binv()` หลังทุกคำสั่งที่แตะรอบเตียง: I-1 ตัวนับ = จำนวนแถว · I-2 FREE/BLOCKED ไม่มี holdId/bookingItemId + HELD ไม่มี bookingItemId
//        · I-3 departureIntegrity (L1.2) = null · I-4 HELD ⇒ hold ACTIVE ที่มี id ใน unitIds · SOLD ⇒ hold CONVERTED + การจอง active · I-5 held = Σ hold ACTIVE · |unitIds| = qtyPublic = แถว HELD
//        ตัวตรวจถูกพิสูจน์ว่ากัดด้วยตัวกลายพันธุ์ (PC-4) · ข้อขายซ้อนมีตัวควบคุมบวก (X-2) + ตัวกลายพันธุ์ของตัวตัดสิน (X-3)
// "ยังไม่สร้าง" (NOTBUILT): ข้อ st2 แดงแบบยังไม่สร้างจนกว่าผู้สร้างเริ่ม (holdInput มีคีย์ unitIds หรือ REASON_TH มี CABIN_WHOLE_ONLY) — หลังนั้นของที่ขาด/ผิด = FAIL
// 🔴 STAND-IN(L1.4a1b): การจองที่มีเตียงสร้างผ่านตะกร้าไม่ได้จน a1b ⇒ ฟิกซ์เจอร์ `standIn()` จองด้วยบริการจริงบนรอบนับที่นั่งของสินค้า Liveaboard
//    (quoteTrips → bookTripsNow/holdTrips → recordTripPayment) แล้ว "แปลงรอบเป็นรอบเตียงตรงฐาน" ให้ข้อคงที่ I-1…I-5 ผ่าน (แถวเตียงทั้งผัง · เตียงของการจอง HELD/SOLD
//    ผูก holdId · SOLD ผูก bookingItemId · TripHold.unitIds · ตัวนับนับจากแถว) — ทุกจุดที่ใช้ติดป้าย STAND-IN(L1.4a1b) · สินค้าที่ต้อง ACTIVE (สาธารณะ/รับเงินหลังหมดเวลา) ตั้งตรงฐานด้วยป้ายเดียวกัน
// 🔴 ไม่แตะ seed ร่วม · ทุกอย่างบนร้าน/เรือชั่วคราว slug `trips-l14a1a-*` ลบใน finally (Vessel* ผ่านทางหนี GUC shark.ledger_purge) · ไม่ยิงเครือข่ายออก · ไม่อ่าน .env (loadTripsQcEnv ผ่าน qc-trips.sh)
// r1 (ตรวจซ้ำหลังโค้ด 571a5eef9 · ผู้เขียนข้อสอบ): ORACLE-EDIT confirmBookingsOf (C-3 ข้อสอบผิด — นับเฉพาะการจองที่ขายแล้วตามบริการ) · H-2 cabinTypeId ตรงเคบิน
//        +H-12 เตียงเกินคนผูกบรรทัดสุดท้าย · +W-11 เคบินมีเตียงปิด · +C-17 toReserved บนรอบเตียง · X-9 ลำดับกำหนดได้ · +X-13 REHOLD ก่อน (ตัวขวาง 1c) · +X-14 REHOLD ตะกร้าไขว้รอบ
//        +X-15 เผยแพร่ ∥ ถือ สองลำดับ · +X-16 ลำดับล็อก 1a ก่อน 1c (NOWAIT probe) · lazy expiry quota.ts:542 ไปไม่ถึงรอบเตียงใน a1a (ต้องมี hold AGENT_REQUEST · agentHoldInTx ปิด G-4)
// ORACLE-EDIT L1.4a1b r1 (ผู้เขียนข้อสอบ · หลังโค้ด ef0752f2a): basketOn/X-14 ใช้ตะกร้าทางจริงเมื่อมี a1b · chg ใบเสนอปลอมเมื่อคิดราคาไม่ได้ · G-3 คงเหตุของใบเสนอ
// ORACLE-EDIT L1.4 §3.12 (a1b · ผู้เขียนข้อสอบ): W-7 PUBLIC ⇒ BERTH_CHANNEL_CLOSED · X-1 STAFF ทั้ง 50 · G-3 เหตุ BERTH_REQUIRED — W-7/G-3 แบบมีเงื่อนไข (มี liveaboard/berths.ts) · STAND-IN คงเป็นตัวควบคุม · C-3 แก้แล้วที่ r1
// r2 (มติผู้คุมหลังผู้ตรวจโค้ด ac0d89ef8 MJ-1 MJ-2 MJ-3(ก)): ORACLE-EDIT H-3 (ยืนยัน hold เตียงลอย ⇒ ปฏิเสธ) · I-4 เคร่งตามใบ (SOLD ⇒ hold ผูกการจอง active)
//        · W-8 X-4 X-11 X-12 ยืนยันผ่านการจอง · C-17 ตรึง VALIDATION · +C-18 toReserved ทางคืนมือ · +C-19 คืนมือด้วย bookingId ของการจอง active ⇒ ไม่คืนเตียง
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.4a1a.mts
//
// ═══════════════ สัญญาที่ข้อสอบอ่าน (จากใบ §2 · OC-n = ใบไม่ชัด ผู้เขียนข้อสอบเลือกค่าที่ปลอดภัยที่สุด) ═══════════════
// SN-1 placeHold(ctx, { departureId, qty, unitIds?, idempotencyKey, purpose?, capKey?, bookingId? }) · มี unitIds ⇒ ทางเตียง · ผลสำเร็จ value.holdId เดิม
// SN-2 รหัส: BERTH_TAKEN · NOT_FOUND · VALIDATION {reason BERTH_QTY_MISMATCH|NOT_BERTH_MODE|CABIN_WHOLE_ONLY|BERTH_CHANGE_NOT_READY} · STATE_CONFLICT {reason BERTH_BOOKING_REQUIRED|BERTH_NONE_SOLD}
//      · SLOT_CLOSED {reason BERTH_MODE} · id ซ้ำใน unitIds ⇒ VALIDATION (reason ไม่ตรึง · OC-1)
// SN-3 returnSoldInTx / returnInput รับ bookingId? · รอบเตียง ⇒ คืน n = เตียง SOLD ของการจอง (ไม่ใช้ qty) · รอบนับที่นั่ง ⇒ qty เดิม (bookingId ไม่มีผล)
// SN-4 ผลรับเงินหลังหมดเวลาบนรอบเตียงของฟิกซ์เจอร์ STAND-IN (snapshot ไม่มีผัง · a3 R7-T4): outcome REFUND reason NOT_SELLABLE · คำขอคืน computed.path = "LATE_PAYMENT" (ค่าคงที่ LATE_PAYMENT_PATH ของ late-payment-core · ใบเขียน "LATE" · OC-2)
// SN-5 audit trips.hold.place ของทางเตียง after มี unitIds + cabinTypeId (m-8) — ชนิดค่าของ unitIds ไม่ตรึง (array หรือสตริงต่อ · OC-3)
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import dnsDefault from "node:dns";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-l1.4a1a";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;

// ═══════════════ ตัวนับ SQL จริง (ก่อน import @/lib/core/db · แบบ qc-trips-l1.3a1) ═══════════════
let logging = false; const sqlLog: string[] = [];
const qcPrisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }), log: [{ emit: "event", level: "query" }] });
(qcPrisma as unknown as { $on: (e: string, cb: (ev: { query: string }) => void) => void }).$on("query", (ev) => { if (logging && !/^\s*(BEGIN|COMMIT|ROLLBACK|DEALLOCATE|SET|SAVEPOINT|RELEASE)\b/i.test(ev.query)) sqlLog.push(ev.query); });
(globalThis as unknown as { prisma?: unknown }).prisma = qcPrisma;

// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "SKIP" | "NOTBUILT";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
const INFO: string[] = [];
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x)) ?? String(v)).slice(0, 400); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const num = (v: unknown) => Number(v ?? NaN);
const hex = (n = 6) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `l14a${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-l14a1a-";
const EMAIL_PREFIX = "trips-l14a1a-";
const IDN_MARK = "QC-L14A1A";
const STAND_IN = "STAND-IN(L1.4a1b)";
const pgCode = (e: unknown): string => (asRec(e) && "code" in (e as Rec) ? String((e as Rec).code) : "");
const sorted = (xs: string[]) => [...xs].sort();
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
const UNHANDLED: string[] = [];
process.on("unhandledRejection", (e) => { UNHANDLED.push(`unhandledRejection: ${errMsg(e)}`); });
process.on("uncaughtException", (e) => { UNHANDLED.push(`uncaughtException: ${errMsg(e)}`); });
let BUILT = false;
/** QC_ONLY=กลุ่ม/ข้อคั่นจุลภาค (เช่น "C-1,P,X") — ใช้เฉพาะตอนพิสูจน์ด้วย patch ชั่วคราว · ข้อที่ไม่อยู่ในรายการ = SKIP (ด่านจริงห้ามตั้ง · ผ่านเมื่อ SKIP 0) · E รันเสมอ */
const ONLY = (process.env.QC_ONLY ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const runCk = async (id: string, name: string, fn: () => unknown | Promise<unknown>, a: boolean) => {
  if (ONLY.length && !id.startsWith("E-") && !ONLY.some((o) => id === o || id.replace(/-\d+$/, "") === o)) { record(id, name, "SKIP", "QC_ONLY"); return; }
  const u0 = UNHANDLED.length;
  try {
    await fn();
    await new Promise((r) => setImmediate(r));
    if (UNHANDLED.length > u0) throw new AssertFail(`เกิด ${UNHANDLED.slice(u0).join(" · ")}`);
    record(id, name, "PASS", "");
  } catch (e) {
    const why = e instanceof AssertFail || e instanceof NotBuilt ? e.message : `throw: ${errMsg(e)}`;
    record(id, name, e instanceof NotBuilt || (a && !BUILT) ? "NOTBUILT" : "FAIL", why);
  }
};
const st = (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, false);
const st2 = (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, true);
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.replace(/-\d+$/, "") === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length} · ยังไม่สร้าง ${m.filter((c) => c.res === "NOTBUILT").length}`); };
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const withTimeout = async <T,>(p: Promise<T>, ms: number, what: string): Promise<T> => {
  let t: NodeJS.Timeout | undefined;
  try { return await Promise.race([p, new Promise<T>((_, rej) => { t = setTimeout(() => rej(new AssertFail(`${what}: เกิน ${ms / 1000} วิ (ค้าง?)`)), ms); })]); } finally { if (t) clearTimeout(t); }
};

// ═══════════════ กับดักเครือข่าย ═══════════════
const NET: string[] = [];
const ALLOW = new Set<string>(["localhost", "127.0.0.1", "::1"]);
for (const k of ["DATABASE_URL", "DIRECT_URL"]) { try { const h = new URL(String(process.env[k] ?? "")).hostname.toLowerCase(); if (h) ALLOW.add(h); } catch { /* */ } }
{
  const G = globalThis as unknown as Rec;
  G.fetch = async (input: unknown) => { NET.push(`fetch:${String(asRec(input)?.url ?? input).slice(0, 80)}`); throw new Error("qc-trap: fetch ถูกบล็อก"); };
  const D = dnsDefault as unknown as Rec;
  const origLookup = D.lookup as AnyFn;
  D.lookup = function (this: unknown, host: unknown, ...rest: unknown[]) {
    if (typeof host === "string" && ALLOW.has(host.toLowerCase())) return origLookup.call(this, host, ...rest);
    NET.push(`dns.lookup:${String(host)}`);
    const cb = rest[rest.length - 1];
    if (typeof cb === "function") process.nextTick(() => (cb as AnyFn)(Object.assign(new Error("qc-trap ENOTFOUND"), { code: "ENOTFOUND" })));
    return undefined;
  };
}

// ═══════════════ สเปก ═══════════════
const DEL_ORDER = ["VesselBerth", "VesselCabin", "VesselDeck", "VesselDeckPlanVersion", "VesselCabinProfile", "VesselCabinType", "Vessel"] as const;
const NOW = new Date("2027-04-01T03:00:00.000Z"); // 10:00 BKK · รอบทั้งหมดอยู่ พ.ค. 2027
const MIN = 60_000, HOUR = 3_600_000;
const at = (ms: number) => new Date(NOW.getTime() + ms);
const EFF2 = "2027-05-01";
const ADULT_PRICE = 100_000;
const pad = (n: number, w: number) => String(n).padStart(w, "0");
const sk = (d: number, c: number, b: number) => `${pad(d, 3)}|${pad(c, 4)}|${pad(b, 2)}`;
type BS = [string, string, boolean?];
type CabinSpec = { code: string; deck: number; type: string; bedType: string; sell: boolean; berths: BS[] };
const BUNK: BS[] = [["ล่าง", "BUNK_LOWER"], ["บน", "BUNK_UPPER"]];
const TWN: BS[] = [["1", "SINGLE"], ["2", "SINGLE"]];
const cD = (code: string, berths: BS[] = TWN): CabinSpec => ({ code, deck: 1, type: "D", bedType: "TWIN_OR_DOUBLE", sell: false, berths });
const cS = (code: string): CabinSpec => ({ code, deck: 2, type: "S", bedType: "BUNK", sell: true, berths: BUNK });
/** ผังภาพ 08: 10 เคบิน 20 เตียงหลัก (D1–D4 + F1 ขายเหมา · S1–S5 sellPerBerth=true) + เตียงเสริม F1/x (EXTRA ขายได้) = 21 แถว · capacity 21 */
const SPEC08: CabinSpec[] = [cD("D1"), cD("D2"), cD("D3"), cD("D4"), cS("S1"), cS("S2"), cS("S3"), cS("S4"), cS("S5"), cD("F1", [["1", "SINGLE"], ["2", "SINGLE"], ["x", "EXTRA"]])];
const ACTIVE_BK = ["HOLD", "PENDING", "CONFIRMED", "PART_PAID", "PAID"];

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
type Qy = pg.Pool | pg.ClientBase;
const q = async <X extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = []) => (await pool.query<X>(sql, params)).rows;
const n1 = async (sql: string, params: unknown[] = []): Promise<number> => Number((await q<{ n: number }>(sql, params))[0]?.n ?? -1);
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (table: string) => {
  if (!colCache.has(table) || (colCache.get(table) ?? []).length === 0) colCache.set(table, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [table]));
  return colCache.get(table) ?? [];
};
const tableExists = async (t: string) => (await q<{ r: string | null }>(`SELECT to_regclass($1)::text AS r`, [`"${t}"`]))[0]?.r != null;
const conDef = async (table: string, name: string): Promise<string | null> => (await q<{ def: string }>(
  `SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace WHERE n.nspname = current_schema() AND t.relname = $1 AND c.conname = $2`, [table, name]))[0]?.def ?? null;
const literalsOf = (def: string) => [...def.matchAll(/'((?:[^']|'')*)'::/g)].map((m) => m[1]);
async function insertRow(c: Qy, table: string, row: Rec): Promise<string> {
  const cs = await cols(table);
  if (cs.length === 0) throw new AssertFail(`ไม่มีตาราง ${table}`);
  const v: Rec = { ...row };
  for (const col of cs) {
    if (col.column_name in v || col.is_nullable === "YES" || col.column_default !== null) continue;
    const t = col.data_type;
    if (col.column_name === "id") { v.id = rid("id"); continue; }
    if (t === "text" || t.startsWith("character")) { const d = await conDef(table, `${table}_${col.column_name}_check`); v[col.column_name] = (d && literalsOf(d)[0]) || `qc${hex(3)}`; continue; }
    v[col.column_name] = ["integer", "bigint", "numeric", "double precision", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}"
      : t.startsWith("timestamp") ? new Date() : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const ty = new Map(cs.map((x) => [x.column_name, x.data_type] as [string, string]));
  const keys = Object.keys(v);
  await c.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`,
    keys.map((k) => { const x = v[k]; const t = ty.get(k); if ((t === "jsonb" || t === "json") && x !== null && typeof x !== "string") return JSON.stringify(x); return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}
const GUC_ON = "SET LOCAL shark.ledger_purge = 'on'";
const pubSql = (versionId: string, eff: string) => `UPDATE "VesselDeckPlanVersion" SET status = 'PUBLISHED', "publishedAt" = now(), "effectiveFrom" = '${eff}',
  "berthCount" = (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = '${versionId}'), "sellableBerthCount" = (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = '${versionId}' AND b.sellable) WHERE id = '${versionId}'`;
// ── สองการเชื่อมต่อจริง (แบบ l1.3a1/k1.1): ตัวขวางถือล็อก 1a · ยืนยันผู้รอจริงด้วย pg_stat_activity.wait_event_type='Lock' + pg_blocking_pids ก่อนปล่อย (ไม่พึ่งเวลา) ──
const newClient = async (): Promise<pg.Client> => { const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect(); await c.query("SET lock_timeout = '25s'"); await c.query("SET statement_timeout = '60s'"); return c; };
const pidOf = async (c: pg.ClientBase) => Number((await c.query("SELECT pg_backend_pid() AS p")).rows[0]?.p);
/** ผู้รอล็อกทั้งสาย (ปิดทรานซิทีฟ) ของตัวขวาง */
const waitersOf = async (pid: number) => n1(`WITH RECURSIVE w(p) AS (SELECT $1::int UNION SELECT a.pid FROM pg_stat_activity a JOIN w ON w.p = ANY(pg_blocking_pids(a.pid)) WHERE a.wait_event_type = 'Lock') SELECT (count(*) - 1)::int AS n FROM w`, [pid]);
const waitBlocked = async (pid: number, want = 1, ms = 15_000): Promise<number> => { let b = 0; const t0 = Date.now(); while (Date.now() - t0 < ms && b < want) { await sleep(50); b = await waitersOf(pid); } return b; };
const blocker = async (sql: string, params: unknown[]) => { const c = await newClient(); await c.query("BEGIN"); await c.query(sql, params); return c; };
const lockDep = (depId: string) => blocker(`SELECT id FROM "TripDeparture" WHERE id = $1 FOR UPDATE`, [depId]);
/** ตัวขวางต้องมีผู้รอจริง ≥ n — ไม่งั้นข้อ X เขียวเพราะคำสั่งวิ่งเรียงกันเฉย ๆ */
const mustWait = async (c: pg.Client, n: number) => { const w = await waitBlocked(await pidOf(c), n); if (w < n) throw new AssertFail(`ตัวขวางมีผู้รอ ${w} < ${n} (คำสั่งไม่ได้รอล็อกจริง)`); };
const release = async (c: pg.Client) => { await c.query("COMMIT").catch(() => undefined); await c.end().catch(() => undefined); };

// ═══════════════ ล้าง ═══════════════
const tenantIds: string[] = [];
async function cleanupPlans(tids: string[]): Promise<string> {
  if (!tids.length || !(await tableExists("Vessel"))) return "";
  const c = await pool.connect();
  try {
    await c.query("BEGIN"); await c.query("SET LOCAL lock_timeout = '20s'"); await c.query(GUC_ON);
    for (const t of DEL_ORDER) await c.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]);
    await c.query("COMMIT"); return "GUC";
  } catch (e) { await c.query("ROLLBACK").catch(() => undefined); return `FAILED ${errMsg(e).slice(0, 80)}`; } finally { c.release(); }
}
let tenantTables: string[] | null = null;
async function cleanupTenants(tids: string[]): Promise<void> {
  if (!tids.length) return;
  const how = await cleanupPlans(tids);
  if (how && how !== "GUC") console.log(`  ⚠️ ล้างผัง: ${how}`);
  if (!tenantTables) tenantTables = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
  let pending = [...tenantTables];
  for (let pass = 0; pass < 14 && pending.length; pass++) {
    const next: string[] = [];
    for (const t of pending) {
      const c = await pool.connect();
      try { await c.query("BEGIN"); await c.query(GUC_ON); await c.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); await c.query("COMMIT"); }
      catch { await c.query("ROLLBACK").catch(() => undefined); next.push(t); } finally { c.release(); }
    }
    pending = next;
  }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupGlobal(): Promise<void> {
  try {
    const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
    if (us.length) { for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } } await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); }
  } catch (e) { console.log(`  ⚠️ ลบ user: ${errMsg(e)}`); }
  try { await pool.query(`DELETE FROM "AgentIdentity" WHERE "displayName" LIKE $1`, [`${IDN_MARK}%`]); } catch (e) { console.log(`  ⚠️ ลบตัวตนเอเจนซี่: ${errMsg(e)}`); }
}

// ═══════════════ main ═══════════════
let exitCode = 1;
const appMods: Rec[] = [];
const DEAD: string[] = [];
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupGlobal();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const DBOK = (await tableExists("Vessel")) && (await tableExists("TripUnit"));
  const TRI = await tryImport("@/lib/modules/trips"), CAPI = await tryImport("@/lib/modules/trips/capacity");
  const DPLI = await tryImport("@/lib/modules/trips/liveaboard/deckplan"), DCOREI = await tryImport("@/lib/modules/trips/liveaboard/deckplan-core");
  const DBI = await tryImport("@/lib/core/db"), SETI = await tryImport("@/lib/core/settings");
  if (DBI.mod) appMods.push(DBI.mod);
  const TR = TRI.mod, CAP = CAPI.mod, DPL = DPLI.mod, DCORE = DCOREI.mod;
  const holdShape = R(R(CAP?.holdInput).shape);
  const reasonTh = R(CAP?.REASON_TH);
  BUILT = "unitIds" in holdShape || "CABIN_WHOLE_ONLY" in reasonTh;
  console.log(`  ℹ️ สถานะ a1a: holdInput.unitIds ${"unitIds" in holdShape ? "มี" : "ไม่มี"} · REASON_TH.CABIN_WHOLE_ONLY ${"CABIN_WHOLE_ONLY" in reasonTh ? "มี" : "ไม่มี"} · ตาราง ${DBOK ? "มี" : "ไม่มี"}`);
  // ORACLE-EDIT L1.4 §3.12 (a1b · ผู้เขียนข้อสอบ): ข้อที่ผลเปลี่ยนเมื่อ a1b ปิดช่องทาง/ใส่ BERTH_REQUIRED ตัดสินตามการมี liveaboard/berths.ts — ไม่แดงย้อนหลังบนฐานก่อน a1b
  const A1B = existsSync(join(ROOT, "src/lib/modules/trips/liveaboard/berths.ts"));
  // ORACLE-EDIT L1.4a2 §4.11: เคบิน S (sellPerBerth=true) ครึ่งเคบิน · T31 ค่าเริ่ม SAME_GENDER + สวิตช์ปิด ⇒ SLOT_CLOSED SHARE_NOT_READY แทน CABIN_WHOLE_ONLY — เมื่อมี a2 (ไม่แดงย้อนหลัง)
  const A2 = "SHARE_NOT_READY" in reasonTh;
  const halfS = (r: Rec, what: string) => (A2 ? failR(r, "SLOT_CLOSED", `${what} (a2)`, "SHARE_NOT_READY") : failR(r, "VALIDATION", what, "CABIN_WHOLE_ONLY"));
  const needDb = () => { if (!DBOK) throw new AssertFail("ไม่มีตาราง Vessel/TripUnit"); };

  type Ctx = { tenantId: string; actorUserId: string };
  const ALL: [string, Rec][] = [];
  const trf = (name: string): AnyFn => { const f = TR?.[name]; if (typeof f !== "function") throw new AssertFail(`facade trips ไม่มี ${name} (${TRI.err.slice(0, 80)})`); return f as AnyFn; };
  /** เรียกแบบทน throw (ทางขาย · ตัดสินเอง) */
  const tsoft = async (name: string, ...a: unknown[]): Promise<Rec> => { let r: Rec; try { r = asRec(await trf(name)(...a)) ?? { ok: "NONE" }; } catch (e) { r = { ok: "THROW", e: errMsg(e), code: pgCode(e) }; } ALL.push([name, r]); return r; };
  const fsoft = async (f: unknown, name: string, ...a: unknown[]): Promise<Rec> => { if (typeof f !== "function") throw new AssertFail(`ไม่มี ${name}`); let r: Rec; try { r = asRec(await (f as AnyFn)(...a)) ?? { ok: "NONE" }; } catch (e) { r = { ok: "THROW", e: errMsg(e), code: pgCode(e) }; } ALL.push([name, r]); return r; };
  const okR = (r: Rec, what: string): Rec => { if (r.ok !== true) throw new AssertFail(`${what}: ได้ ${fmt(r)}`); return r; };
  const V = (r: Rec, what: string): Rec => R(okR(r, what).value);
  const reasonOf = (r: Rec) => String(R(r.details).reason ?? r.reason ?? "");
  const failR = (r: Rec, code: string | readonly string[], what: string, reason?: string): Rec => {
    const cs: readonly string[] = typeof code === "string" ? [code] : code;
    if (r.ok !== false || !cs.includes(String(r.code)) || (reason !== undefined && reasonOf(r) !== reason)) throw new AssertFail(`${what}: ได้ ${fmt(r)} ต้อง ${cs.join("|")}${reason ? ` reason ${reason}` : ""}`);
    return r;
  };
  const berthClosed = (r: Rec, what: string) => failR(r, "SLOT_CLOSED", what, "BERTH_MODE");
  const noDead = (r: Rec, what: string) => { if (/40P01|deadlock/i.test(JSON.stringify(r))) { DEAD.push(what); throw new AssertFail(`${what}: 40P01 ${fmt(r)}`); } };
  const nowD = () => new Date();

  // ── ร้าน/ผู้ใช้ ──
  const tA = rid("tA"), tB = rid("tB"), uA = rid("uA"), uB = rid("uB");
  let setupErr = "";
  const U: Record<string, string> = {};
  const mkUser = async (tag: string, t: string, role: string, unitAccess: string[], perms: Rec) => {
    const uid = rid(`u${tag}`);
    await insertRow(pool, "User", { id: uid, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ L1.4a1a ${tag}`, updatedAt: nowD() });
    await insertRow(pool, "Membership", { id: rid("mb"), userId: uid, tenantId: t, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(perms), acceptedAt: nowD(), updatedAt: nowD() });
    U[tag] = uid;
  };
  const setS = async (t: string, who: string, changes: Rec[]) => {
    const f = SETI.mod?.setSettings; if (typeof f !== "function") throw new Error(`settings ไม่มี setSettings (${SETI.err.slice(0, 60)})`);
    const r = R(await (f as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U[who] }, { tenantId: t }, changes, { ackLegalWarn: true }));
    if (r.ok !== true) throw new Error(`setSettings: ${fmt(r)}`);
  };
  const unitSet = (u: string, key: string, value: unknown): Rec => ({ key, scope: "UNIT", scopeId: u, value });
  const VATREG = { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 };
  const baseSettings = (u: string): Rec[] => [
    unitSet(u, "trips.sell.departureHorizonDays", 365), unitSet(u, "trips.tax.vatRegistered", VATREG), unitSet(u, "trips.pay.depositPct", 30), unitSet(u, "trips.pay.depositBase", "TRIP_ONLY"),
    unitSet(u, "trips.pay.balanceDueDaysBefore", 20), unitSet(u, "trips.pay.overdueAction", "AUTO_RELEASE"), unitSet(u, "trips.pay.overdueGraceHours", 0), unitSet(u, "trips.sell.holdMinutes", 15),
    unitSet(u, "trips.cancel.autoApproveUpTo", 100_000_000), unitSet(u, "trips.cancel.shopCancelRefund", { EXTERNAL: 50, MIN_NOT_MET: 100, SHOP_FAULT: 100 }), unitSet(u, "trips.cancel.moveFreeWithinDays", 60),
  ];
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow(pool, "Tenant", { id, name: `ทดสอบ L1.4a1a ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, updatedAt: nowD() }); tenantIds.push(id); }
    for (const [id, t, tag] of [[uA, tA, "a"], [uB, tB, "b"]] as const)
      await insertRow(pool, "BusinessUnit", { id, tenantId: t, type: "TRIPS", name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: nowD() });
    await mkUser("oa", tA, "OWNER", ["*"], {});
    await mkUser("ob", tB, "OWNER", ["*"], {});
    await setS(tA, "oa", baseSettings(uA));
    await setS(tB, "ob", baseSettings(uB));
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => { needDb(); if (setupErr) throw new AssertFail(`ตั้งร้านชั่วคราวไม่ได้: ${setupErr}`); };
  const cx = (tag: string): Ctx => ({ tenantId: tag === "ob" ? tB : tA, actorUserId: U[tag] ?? "" });
  const OA = () => cx("oa");

  // ═══════════════ ฟิกซ์เจอร์: เรือ · ผัง (แบบ l1.3a1) ═══════════════
  type P = { versionId: string };
  type Ves = { t: string; u: string; vessel: string; v1: P; v2: P | null };
  type Mut = { op: "add"; cabin: string; code: string; kind: string; sellable?: boolean } | { op: "addCabin"; code: string; berths: BS[] } | { op: "rm"; path: string };
  const rowsOf = async (versionId: string): Promise<Rec> => ({
    decks: await q(`SELECT id, name, "sortOrder", canvas, areas, "backgroundFileId" FROM "VesselDeck" WHERE "versionId" = $1 ORDER BY "sortOrder", id`, [versionId]),
    cabins: await q(`SELECT id, "deckId", "cabinKey", code, "cabinTypeId", "bedType", "sellPerBerth", "sortOrder", layout FROM "VesselCabin" WHERE "versionId" = $1 ORDER BY "deckId", "sortOrder", id`, [versionId]),
    berths: await q(`SELECT id, "cabinId", "berthKey", code, "sortOrder", "sortKey", "bedKind", sellable FROM "VesselBerth" WHERE "versionId" = $1 ORDER BY "sortKey", id`, [versionId]),
  });
  async function mkPlanRows(c: Qy, t: string, u: string, vesselId: string, versionId: string, specs: CabinSpec[], types: Record<string, string>): Promise<void> {
    const deckIds = new Map<number, string>();
    for (const d of [...new Set(specs.map((s) => s.deck))].sort((a, b) => a - b)) { const id = rid("dk"); await insertRow(c, "VesselDeck", { id, tenantId: t, unitId: u, versionId, name: { th: `ดาดฟ้า ${d}`, en: `Deck ${d}` }, sortOrder: d, canvas: { mode: "GRID", cols: 12, rows: 4 }, areas: [], updatedAt: nowD() }); deckIds.set(d, id); }
    const perDeck = new Map<number, number>();
    for (const s of specs) {
      const ck = rid("ck");
      await insertRow(c, "VesselCabinProfile", { id: rid("pf"), tenantId: t, unitId: u, vesselId, cabinKey: ck, photoFileIds: [], features: {}, ensuite: true, updatedAt: nowD() });
      const cs = perDeck.get(s.deck) ?? 0; perDeck.set(s.deck, cs + 1);
      const cid = rid("cb");
      await insertRow(c, "VesselCabin", { id: cid, tenantId: t, unitId: u, versionId, vesselId, deckId: deckIds.get(s.deck) ?? "", cabinKey: ck, code: s.code, cabinTypeId: types[s.type] ?? "", bedType: s.bedType, sellPerBerth: s.sell, layout: { x: cs * 2, y: s.deck, w: 2, h: 1 }, sortOrder: cs, updatedAt: nowD() });
      for (const [i, [bc, kind, sell]] of s.berths.entries()) await insertRow(c, "VesselBerth", { id: rid("bt"), tenantId: t, unitId: u, versionId, cabinId: cid, berthKey: rid("bk"), code: bc, sortOrder: i, sortKey: sk(s.deck, cs, i), bedKind: kind, sellable: sell !== false, updatedAt: nowD() });
    }
  }
  async function copyPlan(c: Qy, from: string, to: string, suf: string): Promise<void> {
    const remap: Record<string, Record<string, string>> = { VesselDeck: { id: `x.id || '${suf}'`, versionId: `'${to}'` }, VesselCabin: { id: `x.id || '${suf}'`, versionId: `'${to}'`, deckId: `x."deckId" || '${suf}'` }, VesselBerth: { id: `x.id || '${suf}'`, versionId: `'${to}'`, cabinId: `x."cabinId" || '${suf}'` } };
    for (const t of ["VesselDeck", "VesselCabin", "VesselBerth"]) { const cl = (await cols(t)).map((x) => x.column_name); const m = remap[t] ?? {}; await c.query(`INSERT INTO "${t}" (${cl.map((k) => `"${k}"`).join(", ")}) SELECT ${cl.map((k) => m[k] ?? `x."${k}"`).join(", ")} FROM "${t}" x WHERE x."versionId" = $1`, [from]); }
  }
  async function applyMut(c: Qy, v: { t: string; u: string }, versionId: string, m: Mut): Promise<void> {
    const cab = async (code: string) => (await c.query(`SELECT c.id, c."sortOrder" so, d."sortOrder" dso FROM "VesselCabin" c JOIN "VesselDeck" d ON d.id = c."deckId" WHERE c."versionId" = $1 AND c.code = $2`, [versionId, code])).rows[0] as Rec | undefined;
    if (m.op === "rm") { const [cc, bc] = m.path.split("/"); const cb = await cab(cc ?? ""); await c.query(`DELETE FROM "VesselBerth" WHERE "cabinId" = $1 AND code = $2`, [cb?.id, bc]); return; }
    if (m.op === "add") {
      const cb = await cab(m.cabin); if (!cb) throw new AssertFail(`ไม่มีเคบิน ${m.cabin}`);
      const n = Number((await c.query(`SELECT coalesce(max("sortOrder"), -1) + 1 AS n FROM "VesselBerth" WHERE "cabinId" = $1`, [cb.id])).rows[0]?.n ?? 0);
      await insertRow(c, "VesselBerth", { id: rid("bt"), tenantId: v.t, unitId: v.u, versionId, cabinId: cb.id, berthKey: rid("bk"), code: m.code, sortOrder: n, sortKey: sk(Number(cb.dso), Number(cb.so), n), bedKind: m.kind, sellable: m.sellable !== false, updatedAt: nowD() });
      return;
    }
    const any = (await c.query(`SELECT c."deckId", c."vesselId", c."cabinTypeId", d."sortOrder" dso FROM "VesselCabin" c JOIN "VesselDeck" d ON d.id = c."deckId" WHERE c."versionId" = $1 AND c."bedType" = 'BUNK' LIMIT 1`, [versionId])).rows[0] as Rec;
    const so = Number((await c.query(`SELECT coalesce(max("sortOrder"), -1) + 1 AS n FROM "VesselCabin" WHERE "deckId" = $1`, [any.deckId])).rows[0]?.n ?? 0);
    const ck = rid("ck"), cid = rid("cb");
    await insertRow(c, "VesselCabinProfile", { id: rid("pf"), tenantId: v.t, unitId: v.u, vesselId: any.vesselId, cabinKey: ck, photoFileIds: [], features: {}, ensuite: true, updatedAt: nowD() });
    await insertRow(c, "VesselCabin", { id: cid, tenantId: v.t, unitId: v.u, versionId, vesselId: any.vesselId, deckId: any.deckId, cabinKey: ck, code: m.code, cabinTypeId: any.cabinTypeId, bedType: "BUNK", sellPerBerth: true, layout: { x: so * 2, y: 2, w: 2, h: 1 }, sortOrder: so, updatedAt: nowD() });
    for (const [i, [bc, kind, sell]] of m.berths.entries()) await insertRow(c, "VesselBerth", { id: rid("bt"), tenantId: v.t, unitId: v.u, versionId, cabinId: cid, berthKey: rid("bk"), code: bc, sortOrder: i, sortKey: sk(Number(any.dso), so, i), bedKind: kind, sellable: sell !== false, updatedAt: nowD() });
  }
  /** เรือชั่วคราว · v1 PUBLISHED 1 ม.ค. · v2 = สำเนา v1 + muts (ร่าง หรือ PUBLISHED eff2 ถ้า pub2) */
  async function mkVes(code: string, o: { t?: string; u?: string; spec?: CabinSpec[]; muts?: Mut[]; pub2?: boolean } = {}): Promise<Ves> {
    const t = o.t ?? tA, u = o.u ?? uA;
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      const vessel = rid("ves");
      await insertRow(c, "Vessel", { id: vessel, tenantId: t, unitId: u, code: `${code}${hex(2).toUpperCase()}`.slice(0, 12), name: { th: `เรือทดสอบ ${code}`, en: `QC ${code}` }, status: "ACTIVE", maxGuests: 40, photoFileIds: [], resourceId: null, updatedAt: nowD() });
      const types: Record<string, string> = {};
      for (const k of ["S", "D"]) { const id = rid("typ"); await insertRow(c, "VesselCabinType", { id, tenantId: t, unitId: u, vesselId: vessel, code: k, name: { th: k, en: k }, basePriceMinor: 100_000, currency: "THB", photoFileIds: [], sortOrder: 0, status: "ACTIVE", updatedAt: nowD() }); types[k] = id; }
      const v1 = rid("ver");
      await insertRow(c, "VesselDeckPlanVersion", { id: v1, tenantId: t, unitId: u, vesselId: vessel, version: 1, status: "DRAFT", updatedAt: nowD() });
      await mkPlanRows(c, t, u, vessel, v1, o.spec ?? SPEC08, types);
      await c.query(pubSql(v1, "2027-01-01"));
      let v2: string | null = null;
      if (o.muts) {
        v2 = rid("ver");
        await insertRow(c, "VesselDeckPlanVersion", { id: v2, tenantId: t, unitId: u, vesselId: vessel, version: 2, status: "DRAFT", basedOnVersionId: v1, effectiveFrom: EFF2, updatedAt: nowD() });
        await copyPlan(c, v1, v2, `v2${hex(2)}`);
        for (const m of o.muts) await applyMut(c, { t, u }, v2, m);
        if (o.pub2) await c.query(pubSql(v2, EFF2));
      }
      await c.query("COMMIT");
      return { t, u, vessel, v1: { versionId: v1 }, v2: v2 ? { versionId: v2 } : null };
    } catch (e) { await c.query("ROLLBACK").catch(() => undefined); throw e; } finally { c.release(); }
  }
  const v2of = (v: Ves): string => { if (!v.v2) throw new AssertFail("ฟิกซ์เจอร์ไม่มี v2"); return v.v2.versionId; };
  type Prod = { id: string; opt: string; t: string; u: string; adult: string };
  /** สินค้า LIVEABOARD (DRAFT · ผูกเรือ) + ตัวเลือก 3 คืน + ประเภทคน ADULT + ราคากลาง ฿1,000/คน (ไม่ระบุเคบิน) */
  const mkProd = async (v: Ves | null, o: { status?: string } = {}): Promise<Prod> => {
    const t = v?.t ?? tA, u = v?.u ?? uA, id = rid("prd"), opt = rid("opt"), adult = rid("pt");
    await insertRow(pool, "TripProduct", { id, tenantId: t, unitId: u, slug: `l14a1a-${hex(5)}`, productType: "LIVEABOARD", sourceKind: "OWN", status: o.status ?? "DRAFT", title: JSON.stringify({ th: "ทริปเรือทดสอบ L1.4", en: "QC L1.4" }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, vesselId: v?.vessel ?? null, updatedAt: nowD() });
    await insertRow(pool, "TripOption", { id: opt, tenantId: t, unitId: u, productId: id, name: JSON.stringify({ th: "ห้องรวม" }), durationMin: null, nights: 3, sortOrder: 1, active: true, updatedAt: nowD() });
    await insertRow(pool, "TripPaxType", { id: adult, tenantId: t, unitId: u, productId: id, code: "ADULT", label: JSON.stringify({ th: "นักดำน้ำ", en: "Diver" }), countsCapacity: true, active: true, sortOrder: 0, updatedAt: nowD() });
    await insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: t, unitId: u, productId: id, optionId: null, paxTypeId: adult, cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: ADULT_PRICE, weekdayMask: null, priority: 0, updatedAt: nowD() });
    return { id, opt, t, u, adult };
  };
  const setProdStatus = async (p: Prod, s: string) => pool.query(`UPDATE "TripProduct" SET status = $2 WHERE id = $1`, [p.id, s]); // STAND-IN(L1.4a1b): สินค้าผูกเรือเผยแพร่ไม่ได้จน L1.5
  let hmSeq = 0;
  const nextStart = (date: string) => new Date(`${date}T01:00:00Z`).getTime() + (hmSeq++ % 300) * MIN;
  /** รอบเตียงจากฟิกซ์เจอร์ (แถวเตียงตรงฐานด้วย unitsForVersion แบบ l1.3a1 · v = ผังที่รอบชี้) */
  const mkBerthDep = async (v: Ves, p: Prod, date: string, o: { version?: string } = {}): Promise<string> => {
    const ver = o.version ?? v.v1.versionId;
    const rows = await rowsOf(ver); const ufv = DCORE?.unitsForVersion; if (typeof ufv !== "function") throw new AssertFail("deckplan-core ไม่มี unitsForVersion");
    const us = asArr((ufv as AnyFn)(rows));
    const id = rid("dep"), startsAt = new Date(nextStart(date));
    await insertRow(pool, "TripDeparture", { id, tenantId: p.t, unitId: p.u, productId: p.id, optionId: p.opt, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 3 * 86_400_000), status: "OPEN", capacity: us.filter((x) => x.status === "FREE").length, vesselId: v.vessel, deckPlanVersionId: ver, cutoffAt: startsAt, updatedAt: nowD() });
    await pool.query(`INSERT INTO "TripUnit" (id, "tenantId", "unitId", "departureId", "berthId", "cabinId", "sortKey", status, version, "updatedAt") SELECT x.id, $1, $2, $3, x.b, x.c, x.s, x.st, 0, now() FROM unnest($4::text[], $5::text[], $6::text[], $7::text[], $8::text[]) AS x(id, b, c, s, st)`,
      [p.t, p.u, id, us.map((x) => String(x.id)), us.map((x) => String(x.berthId)), us.map((x) => String(x.cabinId)), us.map((x) => String(x.sortKey)), us.map((x) => String(x.status))]);
    return id;
  };
  /** รอบนับที่นั่ง (deckPlanVersionId NULL) */
  const mkSeatDep = async (p: Prod, date: string, o: { capacity?: number; sold?: number; status?: string } = {}): Promise<string> => {
    const id = rid("dep"), startsAt = new Date(nextStart(date));
    await insertRow(pool, "TripDeparture", { id, tenantId: p.t, unitId: p.u, productId: p.id, optionId: p.opt, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 3 * 86_400_000), status: o.status ?? "OPEN", capacity: o.capacity ?? 21, sold: o.sold ?? 0, cutoffAt: startsAt, updatedAt: nowD() });
    return id;
  };
  const depRow = async (id: string) => (await q<Rec>(`SELECT id, status, capacity, sold, held, reserved, version, "vesselId" AS ves, "deckPlanVersionId" AS v, "tenantId", "unitId" FROM "TripDeparture" WHERE id = $1`, [id]))[0] ?? {};
  const counters = async (id: string) => { const d = await depRow(id); return [num(d.capacity), num(d.sold), num(d.held), num(d.reserved)]; };
  type URow = { id: string; cab: string; bc: string; kind: string; status: string; holdId: string | null; bookingItemId: string | null; sortKey: string };
  const unitsOf = async (dep: string): Promise<URow[]> => q<URow>(`SELECT u.id, c.code AS cab, b.code AS bc, b."bedKind" AS kind, u.status, u."holdId", u."bookingItemId", u."sortKey" FROM "TripUnit" u JOIN "VesselBerth" b ON b.id = u."berthId" JOIN "VesselCabin" c ON c.id = u."cabinId" WHERE u."departureId" = $1 ORDER BY u."sortKey", u.id`, [dep]);
  /** id ของเตียงในเคบิน (เตียงหลักทั้งหมด · extra ⇒ รวมเตียงเสริม) เรียง sortKey */
  const ids = async (dep: string, cabins: string[], o: { extra?: boolean } = {}) => (await unitsOf(dep)).filter((u) => cabins.includes(u.cab) && (o.extra || u.kind !== "EXTRA")).map((u) => u.id);
  const fpUnits = async (dep: string) => (await q<{ h: string }>(`SELECT md5(string_agg(concat_ws('|', id, status, "holdId", "bookingItemId", "berthId", version), ',' ORDER BY id)) AS h FROM "TripUnit" WHERE "departureId" = $1`, [dep]))[0]?.h ?? "";
  const holdRow = async (id: string) => (await q<Rec>(`SELECT id, status, purpose, "qtyPublic", "qtyAllot", "unitIds", "bookingId", "basketId", "expiresAt", "requestHash" FROM "TripHold" WHERE id = $1`, [id]))[0] ?? {};
  const bkRow = async (id: string) => (await q<Rec>(`SELECT id, status, version, "paidSatang", "refundedSatang", "departureId", "policySnapshot" FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};

  /**
   * ข้อคงที่ §1.1 I-1…I-5 ของรอบเตียง (ตัวช่วยเดียว · เรียกหลังทุกคำสั่ง) — คืนรายการที่ผิด (ว่าง = ผ่าน)
   * I-3 ใช้ departureIntegrity ของ L1.2 กับผังที่รอบชี้ ณ ตอนตรวจ
   */
  let I6COL: boolean | null = null;
  const invOf = async (depId: string): Promise<string[]> => {
    const d = await depRow(depId); const bad: string[] = [];
    if (!d.id) return [`ไม่พบรอบ ${depId}`];
    const us = await q<Rec>(`SELECT id, "berthId", "cabinId", "sortKey", status, "holdId", "bookingItemId", "allotmentId" FROM "TripUnit" WHERE "departureId" = $1`, [depId]);
    const cnt = (s: string) => us.filter((u) => u.status === s).length;
    if (cnt("SOLD") !== num(d.sold)) bad.push(`I-1 SOLD ${cnt("SOLD")} ≠ sold ${String(d.sold)}`);
    if (cnt("HELD") !== num(d.held)) bad.push(`I-1 HELD ${cnt("HELD")} ≠ held ${String(d.held)}`);
    if (cnt("ALLOTTED") !== num(d.reserved)) bad.push(`I-1 ALLOTTED ${cnt("ALLOTTED")} ≠ reserved ${String(d.reserved)}`);
    if (us.filter((u) => u.status !== "BLOCKED").length !== num(d.capacity)) bad.push(`I-1 ไม่ BLOCKED ${us.filter((u) => u.status !== "BLOCKED").length} ≠ capacity ${String(d.capacity)}`);
    const stale = us.filter((u) => (u.status === "FREE" || u.status === "BLOCKED") && (u.holdId !== null || u.bookingItemId !== null));
    if (stale.length) bad.push(`I-2 เตียง FREE/BLOCKED ยังผูก holdId/bookingItemId ${stale.length} แถว`);
    if (us.some((u) => u.status === "HELD" && u.bookingItemId !== null)) bad.push("I-2 เตียง HELD มี bookingItemId");
    // ORACLE-EDIT L1.4a2 (a2-m6 · §4.11): I-6 เตียงที่ไม่ใช่ HELD/SOLD ไม่มี shareSex/paxTypeId — ตรวจเมื่อคอลัมน์มี (ไม่แดงย้อนหลัง)
    if (I6COL === null) I6COL = (await cols("TripUnit")).some((c) => c.column_name === "shareSex");
    if (I6COL) { const n6 = await n1(`SELECT count(*)::int AS n FROM "TripUnit" WHERE "departureId" = $1 AND status NOT IN ('HELD', 'SOLD') AND ("shareSex" IS NOT NULL OR "paxTypeId" IS NOT NULL)`, [depId]); if (n6) bad.push(`I-6 เตียงที่ไม่ใช่ HELD/SOLD มีเพศ/ประเภทคน ${n6} แถว`); }
    const hids = [...new Set(us.filter((u) => u.holdId).map((u) => String(u.holdId)))];
    const holds = new Map((await q<Rec>(`SELECT h.id, h.status, h."unitIds", h."qtyPublic", h."qtyAllot", h."bookingId", b.status AS bst FROM "TripHold" h LEFT JOIN "TripBooking" b ON b.id = h."bookingId" WHERE h.id = ANY($1::text[])`, [hids])).map((h) => [String(h.id), h] as [string, Rec]));
    const items = new Map((await q<Rec>(`SELECT id, "bookingId", active FROM "TripBookingItem" WHERE id = ANY($1::text[])`, [us.filter((u) => u.bookingItemId).map((u) => String(u.bookingItemId))])).map((i) => [String(i.id), i] as [string, Rec]));
    for (const u of us) {
      if (u.status === "HELD") {
        const h = holds.get(String(u.holdId));
        if (!h || h.status !== "ACTIVE" || !strs(h.unitIds).includes(String(u.id))) { bad.push(`I-4 เตียง HELD ${String(u.id).slice(-6)} ไม่ชี้ hold ACTIVE ที่มี id ใน unitIds (${fmt(h ? [h.status, strs(h.unitIds).length] : null)})`); break; }
      }
      if (u.status === "SOLD") {
        const h = holds.get(String(u.holdId));
        if (!h || h.status !== "CONVERTED" || h.bookingId === null || !ACTIVE_BK.includes(String(h.bst))) { bad.push(`I-4 เตียง SOLD ${String(u.id).slice(-6)} ไม่ชี้ hold CONVERTED ของการจอง active (${fmt(h ? [h.status, h.bst] : null)})`); break; }
        if (u.bookingItemId !== null) { const it = items.get(String(u.bookingItemId)); if (!it || it.active !== true || it.bookingId !== h.bookingId) { bad.push(`I-4 เตียง SOLD ชี้บรรทัดที่ไม่ active/ไม่ใช่ของการจอง`); break; } }
      }
    }
    const act = await q<Rec>(`SELECT id, "unitIds", "qtyPublic", "qtyAllot" FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [depId]);
    const sumAct = act.reduce((s, h) => s + num(h.qtyPublic) + num(h.qtyAllot), 0);
    if (sumAct !== num(d.held)) bad.push(`I-5 held ${String(d.held)} ≠ Σ hold ACTIVE ${sumAct}`);
    for (const h of act) { const u = strs(h.unitIds); if (u.length && (u.length !== num(h.qtyPublic) || num(h.qtyAllot) !== 0 || us.filter((x) => x.holdId === h.id && x.status === "HELD").length !== u.length)) { bad.push(`I-5 hold ${String(h.id).slice(-6)} |unitIds| ${u.length} · qtyPublic ${String(h.qtyPublic)} · แถว HELD ไม่ตรง`); break; } }
    if (d.v) {
      const ver = (await q<Rec>(`SELECT status, "vesselId" FROM "VesselDeckPlanVersion" WHERE id = $1`, [d.v]))[0];
      const di = DCORE?.departureIntegrity;
      if (typeof di !== "function") bad.push("ไม่มี departureIntegrity");
      else { const ig = (di as AnyFn)(ver ? { rows: await rowsOf(String(d.v)), vesselOk: ver.vesselId === d.ves, status: ver.status } : null, us, { capacity: num(d.capacity), sold: num(d.sold), held: num(d.held), reserved: num(d.reserved) }); if (ig) bad.push(`I-3 departureIntegrity: ${fmt(ig)}`); }
    }
    return bad;
  };
  const binv = async (depId: string, what = ""): Promise<void> => { const b = await invOf(depId); if (b.length) throw new AssertFail(`${what} ข้อคงที่: ${b.slice(0, 4).join(" · ")}`); };

  // ── ctx ของทางขาย ──
  const SC = (o: { unit?: string; tenant?: string; ch?: string; actor?: Rec; now?: Date } = {}): Rec => ({ tenantId: o.tenant ?? tA, unitId: o.unit ?? uA, channel: o.ch ?? "COUNTER", actor: o.actor ?? { kind: "STAFF", userId: U[o.tenant === tB ? "ob" : "oa"] ?? "x" }, now: o.now ?? NOW, locale: "th" });
  const SCB = (now?: Date) => SC({ tenant: tB, unit: uB, now });
  const PUB = (now?: Date): Rec => SC({ ch: "WEB", actor: { kind: "PUBLIC", clientKey: `ck${hex()}` }, now });
  const key = () => `qck${hex(8)}`;
  const hold = (ctx: Rec, dep: string, unitIds: string[], o: { qty?: number; purpose?: string; bookingId?: string; idem?: string; capKey?: string } = {}) =>
    tsoft("placeHold", ctx, { departureId: dep, qty: o.qty ?? unitIds.length, unitIds, idempotencyKey: o.idem ?? key(), ...(o.purpose ? { purpose: o.purpose } : {}), ...(o.bookingId ? { bookingId: o.bookingId } : {}), ...(o.capKey ? { capKey: o.capKey } : {}) });
  const holdOk = async (ctx: Rec, dep: string, unitIds: string[], o: Parameters<typeof hold>[3] = {}): Promise<string> => String(V(await hold(ctx, dep, unitIds, o), "placeHold เตียง").holdId);
  const sweep = (now: Date, tid = tA) => tsoft("runExpireHolds", now, { tenantIds: [tid] });
  /** runExpireHolds คืน {expired, departures, offered, failed} (ไม่ใช่ {ok}) — สำเร็จ = ไม่ throw + failed ว่าง */
  const sweepOk = (r: Rec, what: string): Rec => { if (r.ok === "THROW" || r.ok === false || asArr(r.failed).length) throw new AssertFail(`${what}: ${fmt(r)}`); return r; };
  const inTx = async (body: (tx: unknown) => Promise<unknown>, tid = tA, uid = uA): Promise<Rec> => {
    const td = DBI.mod?.tenantDb; if (typeof td !== "function") throw new AssertFail(`โหลด tenantDb ไม่ได้ (${DBI.err.slice(0, 80)})`);
    const db = R((td as AnyFn)({ tenantId: tid, unitId: uid })); const tr = db.$transaction as ((f: (tx: unknown) => Promise<unknown>, o?: Rec) => Promise<unknown>) | undefined;
    if (typeof tr !== "function") throw new AssertFail("tenantDb ไม่มี $transaction");
    try { return R(await tr.call(db, body, { timeout: 60_000, maxWait: 60_000 })); }
    catch (e) { const c = (e as { code?: unknown; details?: unknown }).code; return typeof c === "string" ? { ok: false, code: c, details: (e as { details?: unknown }).details ?? null, thrown: true } : { ok: "THROW", e: errMsg(e) }; }
  };
  /** ยืนยัน hold เตียงผ่านการจอง (ทางเดียวที่ถูกตาม MJ-3(ก)) */
  const convertFor = (holdId: string, bookingId: string, now = NOW) => inTx((tx) => (CAP?.convertHoldForBookingInTx as AnyFn)(tx, SC({ now }), { holdId }, bookingId) as Promise<unknown>);
  const returnInTx = (dep: string, qty: number, bookingId?: string, now = NOW) => inTx((tx) => trf("returnSoldInTx")(tx, SC({ now }), { departureId: dep, qty, ...(bookingId ? { bookingId } : {}) }) as Promise<unknown>);

  // ── การจองด้วยบริการจริง + STAND-IN(L1.4a1b) แปลงรอบเป็นรอบเตียง ──
  const lineOf = (p: Prod, dep: string, a: number): Rec => ({ productKind: "TRIP", unitId: p.u, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.adult, qty: a }], extras: [] });
  let bkN = 0;
  const booker = () => { bkN++; return { name: `ลูกค้าทดสอบ L14 ${bkN}`, phone: `08${String(10_000_000 + bkN * 7_919 + Number.parseInt(hex(2), 16)).slice(-8)}` }; };
  const quote = async (ctx: Rec, lines: Rec[]) => V(await tsoft("quoteTrips", ctx, { lines }, {}), "quoteTrips");
  type Bk = { id: string; holdId: string; dep: string; payable: number };
  /** STAFF bookTripsNow (PAY_LATER ⇒ CONFIRMED + hold CONVERTED · PAY_NOW ⇒ HOLD + hold PAYMENT ACTIVE) บนรอบนับที่นั่ง */
  const book = async (p: Prod, dep: string, o: { a?: number; pay?: "PAY_LATER" | "PAY_NOW"; now?: Date } = {}): Promise<Bk> => {
    const ctx = SC({ now: o.now ?? NOW }); const lines = [lineOf(p, dep, o.a ?? 2)];
    const qv = await quote(ctx, lines);
    const v = await tsoft("bookTripsNow", ctx, { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `n${hex(6)}`, booker: booker(), pay: { method: o.pay ?? "PAY_LATER" } }, {});
    const ref = asArr(okR(v, "bookTripsNow").value)[0] ?? {};
    const id = String(ref.bookingId);
    const h = (await q<{ id: string }>(`SELECT id FROM "TripHold" WHERE "bookingId" = $1 ORDER BY "createdAt" DESC LIMIT 1`, [id]))[0]?.id ?? "";
    const snap = R((await bkRow(id)).policySnapshot);
    return { id, holdId: h, dep, payable: num(R(snap.totals).payableSatang) };
  };
  type Assign = { holdId: string; cabins: string[]; extra?: boolean; status: "HELD" | "SOLD"; bookingId?: string };
  /**
   * STAND-IN(L1.4a1b): แปลงรอบนับที่นั่ง dep เป็นรอบเตียงของผัง v (ทุกเตียงของผัง · เตียงขายไม่ได้ = BLOCKED) · เตียงของ assign = HELD/SOLD ผูก holdId ·
   * SOLD ของการจอง ⇒ bookingItemId ตามบรรทัด SEAT เรียง (paxTypeCode, id) ตาม qty (เกิน ⇒ บรรทัดสุดท้าย) · TripHold.unitIds/qtyPublic = เตียงจริง · ตัวนับนับจากแถว
   * ใช้แทนตะกร้าแบบเตียงของ a1b เท่านั้น — ทางที่ข้อสอบตรวจ (คืน/ปล่อย/กวาด/ยกเลิก/รับเงิน) วิ่งด้วยโค้ดจริงหลังจุดนี้
   */
  const standIn = async (dep: string, v: Ves, assigns: Assign[], version?: string): Promise<void> => {
    const ver = version ?? v.v1.versionId;
    const ufv = DCORE?.unitsForVersion; if (typeof ufv !== "function") throw new AssertFail("deckplan-core ไม่มี unitsForVersion");
    const us = asArr((ufv as AnyFn)(await rowsOf(ver)));
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await c.query(`UPDATE "TripDeparture" SET "vesselId" = $2, "deckPlanVersionId" = $3 WHERE id = $1`, [dep, v.vessel, ver]);
      await c.query(`INSERT INTO "TripUnit" (id, "tenantId", "unitId", "departureId", "berthId", "cabinId", "sortKey", status, version, "updatedAt") SELECT x.id, d."tenantId", d."unitId", d.id, x.b, x.c, x.s, x.st, 0, now() FROM unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[]) AS x(id, b, c, s, st) JOIN "TripDeparture" d ON d.id = $1`,
        [dep, us.map((x) => String(x.id)), us.map((x) => String(x.berthId)), us.map((x) => String(x.cabinId)), us.map((x) => String(x.sortKey)), us.map((x) => String(x.status))]);
      for (const a of assigns) {
        const rows = (await c.query(`SELECT u.id FROM "TripUnit" u JOIN "VesselCabin" vc ON vc.id = u."cabinId" JOIN "VesselBerth" b ON b.id = u."berthId" WHERE u."departureId" = $1 AND vc.code = ANY($2::text[]) AND ($3 OR b."bedKind" <> 'EXTRA') ORDER BY u."sortKey", u.id`, [dep, a.cabins, a.extra === true])).rows.map((r) => String(r.id));
        if (!rows.length) throw new AssertFail(`STAND-IN: ไม่พบเตียงของ ${a.cabins.join(",")}`);
        const itemOf: (string | null)[] = rows.map(() => null);
        if (a.status === "SOLD" && a.bookingId) {
          const its = (await c.query(`SELECT i.id, i.qty FROM "TripBookingItem" i LEFT JOIN "TripPaxType" p ON p.id = i."paxTypeId" WHERE i."bookingId" = $1 AND i.active AND i.kind = 'SEAT' AND COALESCE(p."countsCapacity", true) ORDER BY p.code NULLS LAST, i.id`, [a.bookingId])).rows;
          let k = 0; for (const it of its) for (let j = 0; j < Number(it.qty) && k < rows.length; j++) itemOf[k++] = String(it.id);
          for (; k < rows.length; k++) itemOf[k] = its.length ? String(its[its.length - 1].id) : null;
        }
        await c.query(`UPDATE "TripUnit" AS u SET status = $2, "holdId" = $3, "bookingItemId" = x.i FROM unnest($1::text[], $4::text[]) AS x(uid, i) WHERE u.id = x.uid`, [rows, a.status, a.holdId, itemOf]);
        await c.query(`UPDATE "TripHold" SET "unitIds" = $2::text[], "qtyPublic" = $3, "qtyAllot" = 0 WHERE id = $1`, [a.holdId, rows, rows.length]);
      }
      await c.query(`UPDATE "TripDeparture" d SET capacity = x.cap, sold = x.s, held = x.h FROM (SELECT count(*) FILTER (WHERE status <> 'BLOCKED')::int AS cap, count(*) FILTER (WHERE status = 'SOLD')::int AS s, count(*) FILTER (WHERE status = 'HELD')::int AS h FROM "TripUnit" WHERE "departureId" = $1) x WHERE d.id = $1`, [dep]);
      await c.query("COMMIT");
    } catch (e) { await c.query("ROLLBACK").catch(() => undefined); throw e; } finally { c.release(); }
  };
  /** STAND-IN(L1.4a1b) การจองบนรอบเตียง: จองบนรอบนับที่นั่งด้วยบริการจริง → (จ่ายถ้าสั่ง) → แปลงรอบ */
  const berthBooking = async (v: Ves, p: Prod, date: string, o: { cabins: string[]; extra?: boolean; pay?: "PAY_LATER" | "PAY_NOW"; paid?: boolean; a?: number }): Promise<Bk> => {
    const dep = await mkSeatDep(p, date);
    const b = await book(p, dep, { a: o.a ?? 2, pay: o.pay });
    if (o.paid) V(await tsoft("recordTripPayment", SC({ now: at(MIN) }), { bookingId: b.id, amountSatang: b.payable, tender: "PROMPTPAY", idempotencyKey: `p${hex(6)}`, reference: `QCREF${hex(4)}` }), "recordTripPayment");
    await standIn(dep, v, [{ holdId: b.holdId, cabins: o.cabins, extra: o.extra, status: o.pay === "PAY_NOW" ? "HELD" : "SOLD", bookingId: b.id }]);
    return b;
  };
  const refundFlow = async (b: Bk, now = at(2 * HOUR)): Promise<Rec> => {
    const ctx = SC({ now });
    const r = V(await tsoft("requestTripRefund", ctx, { bookingId: b.id, expectedVersion: num((await bkRow(b.id)).version), reasonKind: "CUSTOMER", choice: "MONEY", reason: "ลูกค้าขอยกเลิก", idempotencyKey: `r${hex(6)}` }), "requestTripRefund");
    if (r.status === "QUOTED") V(await tsoft("decideTripRefund", ctx, { requestId: r.requestId, decision: "APPROVE", idempotencyKey: `d${hex(6)}` }), "decideTripRefund");
    return tsoft("executeTripRefund", ctx, { requestId: r.requestId, idempotencyKey: `x${hex(6)}` });
  };
  // ORACLE-EDIT L1.4a1a r1 (ผู้เขียนข้อสอบ · ตรวจกับโค้ดแล้ว): บริการยกเลิกรอบนับ confirmBookings เฉพาะการจองที่ขายแล้ว (cancel-departure.ts:53 SOLD · :231–232)
  //   เดิมนับ HOLD/PENDING ด้วย ⇒ C-3 ได้ BOOKINGS_CHANGED ก่อนถึงทางปล่อยเตียง (ข้อสอบผิด · ผู้สร้างรายงานถูก)
  const confirmBookingsOf = (dep: string) => n1(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "departureId" = $1 AND status = ANY($2::text[])`, [dep, ["CONFIRMED", "PART_PAID", "PAID"]]);
  const cancelDep = async (dep: string, now = at(HOUR)) => fsoft(TR?.cancelDepartureWithBookings, "cancelDepartureWithBookings", OA(), { unitId: uA, departureId: dep, expectedVersion: num((await depRow(dep)).version), kind: "EXTERNAL", reason: "พายุเข้า ทดสอบยกเลิกรอบ", confirmBookings: await confirmBookingsOf(dep), idempotencyKey: `cd${hex(6)}` }, { now });
  const revOf = async (vid: string) => Number((await q<{ r: number }>(`SELECT revision AS r FROM "VesselDeckPlanVersion" WHERE id = $1`, [vid]))[0]?.r ?? 0);
  const preview = (vid: string) => fsoft(DPL?.previewImpact, "previewImpact", OA(), { unitId: uA, versionId: vid, effectiveFrom: EFF2 });
  const publishV = async (vid: string, o: { pin?: string[]; token?: string } = {}) => fsoft(DPL?.publishVersion, "publishVersion", OA(), { unitId: uA, versionId: vid, expectedRevision: await revOf(vid), idempotencyKey: `qc-${hex(8)}`, effectiveFrom: EFF2, ...(o.token ? { impactToken: o.token } : {}), pin: (o.pin ?? []).map((departureId) => ({ departureId })) });
  const retireV = (vid: string) => fsoft(DPL?.retireVersion, "retireVersion", OA(), { unitId: uA, versionId: vid, idempotencyKey: `qc-${hex(8)}` });
  const depImpact = (r: Rec, dep: string) => asArr(R(r.report).departures).find((x) => x.departureId === dep) ?? {};
  /** ตรวจรูป {ok} ของการถือที่แพ้: BERTH_TAKEN เท่านั้น */
  const taken = (r: Rec, what: string) => failR(r, "BERTH_TAKEN", what);

  // ═══════════════ PC ตัวควบคุม (เขียวตั้งแต่ก่อนสร้าง) ═══════════════
  section("PC", "ตัวควบคุม: facade · สองการเชื่อมต่อ · ฟิกซ์เจอร์รอบเตียง/STAND-IN ผ่านข้อคงที่ · ตัวกลายพันธุ์ของตัวตรวจข้อคงที่ · ทางเดิม");
  let VES: Ves | null = null; let PRD: Prod | null = null;
  const fx = async () => { needSetup(); if (!VES) VES = await mkVes("FX"); if (!PRD) PRD = await mkProd(VES); return { v: VES, p: PRD }; };
  let dateN = 0;
  const nextDate = () => `2027-05-${pad(10 + (dateN++ % 18), 2)}`;
  await st("PC-1", "facade/โมดูลมีฟังก์ชันที่ข้อสอบเรียก (placeHold convertHold releaseHold extendHold returnSold moveSold runExpireHolds returnSoldInTx quoteTrips bookTripsNow holdTrips confirmTrips cancelTripBooking changeTripBooking recordTripPayment requestTripRefund decideTripRefund executeTripRefund cancelDepartureWithBookings resolveCancelledBooking acceptLatePayment quoteLatePayment joinWaitlist setDepartureCapacity reserveInTx capacityRowsOf agentHoldInTx loadCapacityPolicies) · capacity.convertHoldForBookingInTx · deckplan previewImpact/publishVersion/retireVersion/repointDepartures · departureIntegrity · unitsForVersion", () => {
    needSetup();
    const miss = ["placeHold", "convertHold", "releaseHold", "extendHold", "returnSold", "moveSold", "runExpireHolds", "returnSoldInTx", "quoteTrips", "bookTripsNow", "holdTrips", "confirmTrips", "cancelTripBooking", "changeTripBooking", "recordTripPayment", "requestTripRefund", "decideTripRefund", "executeTripRefund",
      "cancelDepartureWithBookings", "resolveCancelledBooking", "acceptLatePayment", "quoteLatePayment", "joinWaitlist", "setDepartureCapacity", "reserveInTx", "capacityRowsOf", "agentHoldInTx", "loadCapacityPolicies"].filter((n) => typeof TR?.[n] !== "function");
    if (typeof CAP?.convertHoldForBookingInTx !== "function") miss.push("capacity.convertHoldForBookingInTx");
    for (const n of ["previewImpact", "publishVersion", "retireVersion", "repointDepartures"]) if (typeof DPL?.[n] !== "function") miss.push(`deckplan.${n}`);
    for (const n of ["departureIntegrity", "unitsForVersion"]) if (typeof DCORE?.[n] !== "function") miss.push(`deckplan-core.${n}`);
    eq(miss, [], "ขาด");
  });
  await st("PC-2", "สองการเชื่อมต่อจริง: ตัวขวางถือ TripDeparture FOR UPDATE ⇒ อีกการเชื่อมต่อรอ (wait_event_type Lock · ผู้รอ 1) จน COMMIT", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    const b = await lockDep(d); const o = await newClient();
    try {
      await o.query("BEGIN"); let done = false; const pr = o.query(`SELECT id FROM "TripDeparture" WHERE id = $1 FOR UPDATE`, [d]).then(() => { done = true; });
      ok((await waitBlocked(await pidOf(b), 1)) === 1 && !done, "ไม่รอ"); await release(b); await pr; await o.query("ROLLBACK");
    } finally { await release(b); await o.end().catch(() => undefined); }
  });
  await st("PC-3", "ฟิกซ์เจอร์ภาพ 08: รอบเตียงใหม่ 21 แถว (10 เคบิน · 20 เตียงหลัก + F1/x) · capacity 21 · ตัวนับ 0 · ข้อคงที่ I-1…I-5 ผ่าน", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    const us = await unitsOf(d);
    eq([us.length, new Set(us.map((u) => u.cab)).size, us.filter((u) => u.kind === "EXTRA").length, await counters(d)], [21, 10, 1, [21, 0, 0, 0]], "ฟิกซ์เจอร์");
    await binv(d, "รอบใหม่");
  });
  await st("PC-4", "ตัวกลายพันธุ์ของตัวตรวจข้อคงที่ (พิสูจน์ว่ากัด): (ก) เตียง FREE มี holdId ⇒ I-2 · (ข) เตียง HELD ไม่บวก held ⇒ I-1 · (ค) HELD + held+1 แต่ hold ไม่มีจริง ⇒ I-4 · (ง) SOLD + sold+1 ไม่มี hold ⇒ I-4 · (จ) BLOCKED มี bookingItemId ⇒ I-2 · (ฉ) capacity ผิด ⇒ I-1/I-3 · คืนค่าแล้วผ่าน", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const u = (await unitsOf(d))[0]?.id ?? "";
    const mut = async (tag: string, apply: string, revert: string, params: unknown[], want: RegExp) => {
      await pool.query(apply, params); const b = await invOf(d); await pool.query(revert, params);
      ok(b.some((x) => want.test(x)), `${tag}: ตัวตรวจไม่จับ (${fmt(b)})`);
    };
    await mut("ก", `UPDATE "TripUnit" SET "holdId" = 'qcfake' WHERE id = $1`, `UPDATE "TripUnit" SET "holdId" = NULL WHERE id = $1`, [u], /^I-2/);
    await mut("ข", `UPDATE "TripUnit" SET status = 'HELD', "holdId" = 'qcfake' WHERE id = $1`, `UPDATE "TripUnit" SET status = 'FREE', "holdId" = NULL WHERE id = $1`, [u], /^I-1 HELD/);
    await mut("ค", `WITH a AS (UPDATE "TripUnit" SET status = 'HELD', "holdId" = 'qcfake' WHERE id = $1 RETURNING "departureId") UPDATE "TripDeparture" SET held = held + 1 WHERE id IN (SELECT "departureId" FROM a)`,
      `WITH a AS (UPDATE "TripUnit" SET status = 'FREE', "holdId" = NULL WHERE id = $1 RETURNING "departureId") UPDATE "TripDeparture" SET held = held - 1 WHERE id IN (SELECT "departureId" FROM a)`, [u], /^I-4/);
    await mut("ง", `WITH a AS (UPDATE "TripUnit" SET status = 'SOLD' WHERE id = $1 RETURNING "departureId") UPDATE "TripDeparture" SET sold = sold + 1 WHERE id IN (SELECT "departureId" FROM a)`,
      `WITH a AS (UPDATE "TripUnit" SET status = 'FREE' WHERE id = $1 RETURNING "departureId") UPDATE "TripDeparture" SET sold = sold - 1 WHERE id IN (SELECT "departureId" FROM a)`, [u], /^I-4/);
    await mut("จ", `WITH a AS (UPDATE "TripUnit" SET status = 'BLOCKED', "bookingItemId" = 'qcfake' WHERE id = $1 RETURNING "departureId") UPDATE "TripDeparture" SET capacity = capacity - 1 WHERE id IN (SELECT "departureId" FROM a)`,
      `WITH a AS (UPDATE "TripUnit" SET status = 'FREE', "bookingItemId" = NULL WHERE id = $1 RETURNING "departureId") UPDATE "TripDeparture" SET capacity = capacity + 1 WHERE id IN (SELECT "departureId" FROM a)`, [u], /^I-2/);
    await mut("ฉ", `UPDATE "TripDeparture" SET capacity = capacity - 1 WHERE id = (SELECT "departureId" FROM "TripUnit" WHERE id = $1)`, `UPDATE "TripDeparture" SET capacity = capacity + 1 WHERE id = (SELECT "departureId" FROM "TripUnit" WHERE id = $1)`, [u], /^I-1 ไม่ BLOCKED/);
    await binv(d, "หลังคืนค่า");
  });
  let PC5: { b: Bk; dep: string } | null = null;
  await st("PC-5", `ตัวควบคุมฟิกซ์เจอร์ ${STAND_IN}: quoteTrips → bookTripsNow (2 คน) บนรอบนับที่นั่งของสินค้า Liveaboard ⇒ CONFIRMED + hold CONVERTED · recordTripPayment เต็ม ⇒ ok · แปลงรอบเป็นรอบเตียง (D1 SOLD ผูก bookingItemId) ⇒ ข้อคงที่ผ่าน · sold 2`, async () => {
    const { v, p } = await fx();
    const b = await berthBooking(v, p, nextDate(), { cabins: ["D1"], paid: true });
    eq([(await bkRow(b.id)).status, (await holdRow(b.holdId)).status, (await counters(b.dep)).slice(1, 3)], ["PAID", "CONVERTED", [2, 0]], "การจอง");
    eq((await unitsOf(b.dep)).filter((u) => u.status === "SOLD").map((u) => [u.cab, u.holdId === b.holdId, u.bookingItemId !== null]), [["D1", true, true], ["D1", true, true]], "เตียง SOLD");
    await binv(b.dep, "STAND-IN"); PC5 = { b, dep: b.dep };
  });
  await st("PC-6", "ทางเดิมของรอบเตียง (L1.3 ด่าน): placeHold ไม่มี unitIds ⇒ SLOT_CLOSED BERTH_MODE · ไม่มี TripHold · ตัวนับไม่เปลี่ยน · ข้อคงที่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const c0 = await counters(d);
    berthClosed(await tsoft("placeHold", SC(), { departureId: d, qty: 2, idempotencyKey: key() }), "ไม่มี unitIds");
    eq([await counters(d), await n1(`SELECT count(*)::int AS n FROM "TripHold" WHERE "departureId" = $1`, [d])], [c0, 0], "ไม่เปลี่ยน"); await binv(d);
  });
  groupLine("PC");

  // ═══════════════ H ถือ/ยืนยัน/ปล่อย/กวาด/ต่ออายุ ═══════════════
  section("H", "ทางเตียงของ placeHold/convertHold/releaseHold/extendHold/ตัวกวาด (STAFF ตรง) — ข้อคงที่หลังทุกขั้น");
  await st2("H-1", "ถือเหมาเคบิน D1 (2 เตียง · STAFF PAYMENT) ⇒ ok · เตียง 2 แถว HELD ผูก holdId · TripHold.unitIds = ชุดที่ขอ · qtyPublic 2 qtyAllot 0 · held +2 · ไม่มี bookingItemId · เคบินอื่นไม่ถูกแตะ · ข้อคงที่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const want = await ids(d, ["D1"]);
    const h = await holdOk(SC(), d, want);
    const hr = await holdRow(h); const us = await unitsOf(d);
    eq([sorted(strs(hr.unitIds)), num(hr.qtyPublic), num(hr.qtyAllot), hr.status], [sorted(want), 2, 0, "ACTIVE"], "แถว hold");
    eq(sorted(us.filter((u) => u.status === "HELD").map((u) => u.id)), sorted(want), "เตียง HELD");
    ok(us.every((u) => u.status !== "HELD" || (u.holdId === h && u.bookingItemId === null)), "HELD ผูก holdId/ไม่มี bookingItemId");
    eq(await counters(d), [21, 0, 2, 0], "ตัวนับ"); await binv(d);
  });
  await st2("H-2", "audit trips.hold.place ของทางเตียงมี unitIds + cabinTypeId (m-8) · ไม่มีชื่อ/เบอร์ · event trips.hold.created 1 ตัว", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const want = await ids(d, ["D2"]);
    const h = await holdOk(SC(), d, want);
    const a = R((await q<Rec>(`SELECT after FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.hold.place' AND "targetId" = $2`, [tA, h]))[0]?.after);
    const s = JSON.stringify(a.unitIds ?? "");
    ok(want.every((x) => s.includes(x)) && typeof a.cabinTypeId === "string" && a.cabinTypeId !== "", `audit ${fmt(a)}`);
    // r1: cabinTypeId = ประเภทของเคบิน D2 ในผังที่รอบชี้ (ไม่ใช่แค่ไม่ว่าง)
    const ct = (await q<{ t: string }>(`SELECT DISTINCT c."cabinTypeId" AS t FROM "TripUnit" u JOIN "VesselCabin" c ON c.id = u."cabinId" WHERE u.id = ANY($1::text[])`, [want])).map((r) => r.t);
    eq([ct.length, a.cabinTypeId], [1, ct[0]], "cabinTypeId ตรงเคบิน");
    ok(!/ลูกค้า|08\d{8}/.test(JSON.stringify(a)), `audit มีข้อมูลบุคคล ${fmt(a)}`);
    eq(await n1(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE type = 'trips.hold.created' AND payload->>'holdId' = $1`, [h]), 1, "event");
  });
  // ORACLE-EDIT L1.4a1a r2 (มติผู้คุม MJ-3 (ก)): ยืนยัน hold เตียงที่ไม่ผูกการจองต้องถูกปฏิเสธ (เตียง SOLD ไร้การจอง = คืนไม่ได้) — เดิมตรึงว่ายืนยันได้
  await st2("H-3", "r2 MJ-3(ก) convertHold ของ hold เตียงที่ไม่ผูกการจอง ⇒ ปฏิเสธ (VALIDATION หรือรหัส BERTH_* · STATE_CONFLICT BERTH_BOOKING_REQUIRED) · เตียงคง HELD holdId เดิม · ตัวนับไม่ขยับ · hold คง ACTIVE · ข้อคงที่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const want = await ids(d, ["D3"]);
    const h = await holdOk(SC(), d, want); const c0 = await counters(d);
    const r = await tsoft("convertHold", SC(), { holdId: h });
    ok(r.ok === false && (r.code === "VALIDATION" || /^BERTH_/.test(String(r.code)) || /^BERTH_/.test(reasonOf(r))), `ยืนยัน hold ลอย: ${fmt(r)}`);
    eq((await unitsOf(d)).filter((u) => want.includes(u.id)).map((u) => [u.status, u.holdId]), want.map(() => ["HELD", h]), "เตียงคง HELD");
    eq([await counters(d), (await holdRow(h)).status], [c0, "ACTIVE"], "ตัวนับ/hold"); await binv(d);
  });
  await st2("H-4", "ปล่อย releaseHold ⇒ เตียง FREE · holdId/bookingItemId ว่าง (B-1) · held 0 · hold RELEASED · ปล่อยซ้ำ ⇒ duplicated · ข้อคงที่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const want = await ids(d, ["S1"]);
    const h = await holdOk(SC(), d, want);
    V(await tsoft("releaseHold", SC(), { holdId: h, reason: "ทดสอบปล่อยเตียง" }), "releaseHold");
    eq((await unitsOf(d)).filter((u) => want.includes(u.id)).map((u) => [u.status, u.holdId, u.bookingItemId]), want.map(() => ["FREE", null, null]), "เตียง");
    eq([(await holdRow(h)).status, await counters(d)], ["RELEASED", [21, 0, 0, 0]], "hold/ตัวนับ");
    eq(R(V(await tsoft("releaseHold", SC(), { holdId: h, reason: "ซ้ำ" }), "ปล่อยซ้ำ")).duplicated, true, "ซ้ำ"); await binv(d);
  });
  await st2("H-5", "ต่ออายุ: SHOP_CONFIRM ⇒ ok expiresAt ใหม่ > เดิม · เตียงไม่เปลี่ยน · PAYMENT ⇒ STATE_CONFLICT PURPOSE_NOT_EXTENDABLE · ข้อคงที่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    const h = await holdOk(SC(), d, await ids(d, ["S2"]), { purpose: "SHOP_CONFIRM" }); const e0 = new Date(String((await holdRow(h)).expiresAt)).getTime(); const f0 = await fpUnits(d);
    const r = V(await tsoft("extendHold", SC({ now: at(HOUR) }), { holdId: h }), "extendHold");
    ok(new Date(String(r.expiresAt)).getTime() > e0, `expiresAt ${fmt(r)}`); eq(await fpUnits(d), f0, "เตียงไม่เปลี่ยน");
    const hp = await holdOk(SC(), d, await ids(d, ["S3"]));
    failR(await tsoft("extendHold", SC(), { holdId: hp }), "STATE_CONFLICT", "PAYMENT", "PURPOSE_NOT_EXTENDABLE"); await binv(d);
  });
  await st2("H-6", "ตัวกวาด runExpireHolds หลังหมดเวลา ⇒ hold EXPIRED · เตียง FREE ids ว่าง (B-1) · held 0 · hold ที่ยังไม่หมด (SHOP_CONFIRM) คง HELD · ข้อคงที่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    const h = await holdOk(SC(), d, await ids(d, ["S4"])); const k = await holdOk(SC(), d, await ids(d, ["S5"]), { purpose: "SHOP_CONFIRM" });
    sweepOk(await sweep(at(30 * MIN)), "runExpireHolds");
    eq([(await holdRow(h)).status, (await holdRow(k)).status], ["EXPIRED", "ACTIVE"], "hold");
    eq((await unitsOf(d)).filter((u) => u.cab === "S4").map((u) => [u.status, u.holdId, u.bookingItemId]), [["FREE", null, null], ["FREE", null, null]], "S4");
    eq(await counters(d), [21, 0, 2, 0], "ตัวนับ"); await binv(d);
  });
  await st2("H-7", "ตัวกวาดชุดเดียวหลายรอบ (รอบเตียง + รอบนับที่นั่งของหน่วยเดียว) ⇒ ทั้งสองถูกกวาด · รอบนับที่นั่ง held ลดตาม qty เดิม · รอบเตียงข้อคงที่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()), s = await mkSeatDep(p, nextDate());
    const h = await holdOk(SC(), d, await ids(d, ["D4"]));
    const hs = String(V(await tsoft("placeHold", SC(), { departureId: s, qty: 3, idempotencyKey: key() }), "ถือรอบนับที่นั่ง").holdId);
    sweepOk(await sweep(at(30 * MIN)), "runExpireHolds");
    eq([(await holdRow(h)).status, (await holdRow(hs)).status, (await counters(s))[2], (await counters(d))[2]], ["EXPIRED", "EXPIRED", 0, 0], "กวาด"); await binv(d);
  });
  await st2("H-8", "กันซ้ำ (MJ-3(6)): คีย์เดิม + ชุดเตียงเดิม ⇒ duplicated true holdId เดิม (ไม่ถือเพิ่ม) · คีย์เดิม + ชุดเตียงอื่น ⇒ IDEMPOTENCY_CONFLICT (requestHash รวม unitIds) · ข้อคงที่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const idem = key();
    const h = await holdOk(SC(), d, await ids(d, ["D1"]), { idem });
    const r2 = V(await hold(SC(), d, await ids(d, ["D1"]), { idem }), "ซ้ำ");
    eq([r2.holdId, r2.duplicated, (await counters(d))[2]], [h, true, 2], "ซ้ำผลเดิม");
    failR(await hold(SC(), d, await ids(d, ["D2"]), { idem }), "IDEMPOTENCY_CONFLICT", "คีย์เดิมเตียงอื่น");
    eq((await counters(d))[2], 2, "ไม่ถือเพิ่ม"); await binv(d);
  });
  await st2("H-9", `ถือด้วย bookingId (STAFF · ${STAND_IN} การจองบนรอบเดียวกัน) แล้ว convertHoldForBookingInTx ⇒ เตียง SOLD ผูก bookingItemId = บรรทัด SEAT ของการจองนั้น (linkBerthItemsTx) · ข้อคงที่`, async () => {
    const { v, p } = await fx(); const b = await berthBooking(v, p, nextDate(), { cabins: ["D1"] });
    const want = await ids(b.dep, ["D2"]);
    const h = await holdOk(SC(), b.dep, want, { bookingId: b.id });
    const r = await inTx((tx) => (CAP?.convertHoldForBookingInTx as AnyFn)(tx, SC(), { holdId: h }, b.id) as Promise<unknown>); okR(r, "convertHoldForBookingInTx");
    const item = (await q<{ id: string }>(`SELECT id FROM "TripBookingItem" WHERE "bookingId" = $1 AND active AND kind = 'SEAT' ORDER BY id LIMIT 1`, [b.id]))[0]?.id;
    eq((await unitsOf(b.dep)).filter((u) => want.includes(u.id)).map((u) => [u.status, u.bookingItemId]), want.map(() => ["SOLD", item]), "เตียงผูกบรรทัด"); await binv(b.dep);
  });
  await st2("H-10", "หลายเคบินใน hold เดียว (D3 + D4 · 4 เตียง) ⇒ ok qtyPublic 4 · ปล่อย ⇒ ทั้ง 4 FREE · ข้อคงที่ทุกขั้น", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const want = await ids(d, ["D3", "D4"]);
    const h = await holdOk(SC(), d, want); eq([num((await holdRow(h)).qtyPublic), (await counters(d))[2]], [4, 4], "ถือ"); await binv(d, "หลังถือ");
    V(await tsoft("releaseHold", SC(), { holdId: h, reason: "ปล่อยสองเคบิน" }), "ปล่อย");
    eq((await unitsOf(d)).filter((u) => want.includes(u.id)).every((u) => u.status === "FREE" && u.holdId === null), true, "FREE"); await binv(d, "หลังปล่อย");
  });
  await st2("H-11", "เตียงเสริม (MJ-11): F1 เตียงหลัก 2 + F1/x ⇒ ok qty 3 · F1 เตียงหลัก 2 อย่างเดียว ⇒ ok (เสริมเลือกได้) · ข้อคงที่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()), d2 = await mkBerthDep(v, p, nextDate());
    const h = await holdOk(SC(), d, await ids(d, ["F1"], { extra: true })); eq(num((await holdRow(h)).qtyPublic), 3, "รวมเสริม");
    const h2 = await holdOk(SC(), d2, await ids(d2, ["F1"])); eq(num((await holdRow(h2)).qtyPublic), 2, "ไม่รวมเสริม");
    eq((await unitsOf(d2)).find((u) => u.kind === "EXTRA")?.status, "FREE", "เสริมยังว่าง"); await binv(d); await binv(d2);
  });
  await st2("H-12", "r1 (ค) เตียงเกินจำนวนคนผูกบรรทัด SEAT สุดท้าย (linkBerthItemsTx ของผู้สร้าง): การจอง ADULT 1 + CHILD 1 (D1 · STAND-IN) ถือ F1+x (3 เตียง) ด้วย bookingId แล้วยืนยัน ⇒ ADULT 1 เตียง · CHILD 2 เตียง (บรรทัดสุดท้ายตาม paxTypeCode) · ข้อคงที่ · คืนทั้งการจอง (qty ผู้เรียก 1) ⇒ คืน 5 เตียง sold 0 · ข้อคงที่", async () => {
    const { v, p } = await fx(); const child = rid("pt");
    await insertRow(pool, "TripPaxType", { id: child, tenantId: tA, unitId: uA, productId: p.id, code: "CHILD", label: JSON.stringify({ th: "เด็ก", en: "Child" }), countsCapacity: true, active: true, sortOrder: 1, updatedAt: nowD() });
    await insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: tA, unitId: uA, productId: p.id, optionId: null, paxTypeId: child, cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: 50_000, weekdayMask: null, priority: 0, updatedAt: nowD() });
    try {
      const dep = await mkSeatDep(p, nextDate()); const lines = [{ ...lineOf(p, dep, 1), pax: [{ paxTypeId: p.adult, qty: 1 }, { paxTypeId: child, qty: 1 }] }];
      const qv = await quote(SC(), lines);
      const ref = asArr(okR(await tsoft("bookTripsNow", SC(), { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `n${hex(6)}`, booker: booker(), pay: { method: "PAY_LATER" } }, {}), "bookTripsNow").value)[0] ?? {};
      const bid = String(ref.bookingId); const h0 = (await q<{ id: string }>(`SELECT id FROM "TripHold" WHERE "bookingId" = $1`, [bid]))[0]?.id ?? "";
      await standIn(dep, v, [{ holdId: h0, cabins: ["D1"], status: "SOLD", bookingId: bid }]); await binv(dep, "STAND-IN");
      const f1 = await ids(dep, ["F1"], { extra: true });
      const h = await holdOk(SC(), dep, f1, { bookingId: bid });
      okR(await inTx((tx) => (CAP?.convertHoldForBookingInTx as AnyFn)(tx, SC(), { holdId: h }, bid) as Promise<unknown>), "convertHoldForBookingInTx");
      const it = await q<{ id: string; code: string }>(`SELECT i.id, p.code FROM "TripBookingItem" i JOIN "TripPaxType" p ON p.id = i."paxTypeId" WHERE i."bookingId" = $1 AND i.active AND i.kind = 'SEAT'`, [bid]);
      const us = (await unitsOf(dep)).filter((u) => f1.includes(u.id));
      const cnt = (code: string) => us.filter((u) => u.bookingItemId === it.find((x) => x.code === code)?.id).length;
      eq([us.every((u) => u.status === "SOLD"), cnt("ADULT"), cnt("CHILD")], [true, 1, 2], "การผูกบรรทัด"); await binv(dep, "หลังยืนยัน");
      okR(await returnInTx(dep, 1, bid), "คืนทั้งการจอง");
      eq([(await counters(dep))[1], (await unitsOf(dep)).filter((u) => u.status === "SOLD").length], [0, 0], "คืน 5 เตียง"); await binv(dep, "หลังคืน");
    } finally { await pool.query(`UPDATE "TripPaxType" SET active = false WHERE id = $1`, [child]); }
  });
  groupLine("H");

  // ═══════════════ W รูปคำขอ §2.1 ═══════════════
  section("W", "รูปคำขอถือเตียง §2.1: ทุกเหตุ · ไม่เขียนอะไรเมื่อล้ม");
  const noWrite = async (d: string, fp: string, c0: number[], what: string) => { eq([await fpUnits(d), await counters(d), await n1(`SELECT count(*)::int AS n FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [d])], [fp, c0, 0], `${what}: ไม่เขียน`); await binv(d, what); };
  await st2("W-1", "qty ≠ |unitIds| ⇒ VALIDATION BERTH_QTY_MISMATCH · ไม่เขียน", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const fp = await fpUnits(d), c0 = await counters(d);
    failR(await hold(SC(), d, await ids(d, ["D1"]), { qty: 3 }), "VALIDATION", "qty 3 เตียง 2", "BERTH_QTY_MISMATCH");
    failR(await hold(SC(), d, await ids(d, ["D1"]), { qty: 1 }), "VALIDATION", "qty 1 เตียง 2", "BERTH_QTY_MISMATCH"); await noWrite(d, fp, c0, "W-1");
  });
  await st2("W-2", "id ซ้ำใน unitIds ⇒ VALIDATION · unitIds ว่าง ⇒ VALIDATION · เกิน 50 ⇒ VALIDATION · ไม่เขียน", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const fp = await fpUnits(d), c0 = await counters(d); const u = await ids(d, ["D1"]);
    failR(await hold(SC(), d, [u[0] ?? "", u[0] ?? "", u[1] ?? ""], { qty: 3 }), "VALIDATION", "ซ้ำ");
    failR(await tsoft("placeHold", SC(), { departureId: d, qty: 1, unitIds: [], idempotencyKey: key() }), "VALIDATION", "ว่าง");
    failR(await tsoft("placeHold", SC(), { departureId: d, qty: 50, unitIds: Array.from({ length: 51 }, () => rid("x")), idempotencyKey: key() }), "VALIDATION", "เกิน 50"); await noWrite(d, fp, c0, "W-2");
    // ตัวควบคุมบวกในข้อ: รูปเดียวกันแต่ id ไม่ซ้ำ ⇒ ok (VALIDATION ข้างบนมาจาก id ซ้ำ/ว่าง/เกิน ไม่ใช่คีย์ unitIds ที่ไม่รู้จัก)
    const h = await holdOk(SC(), d, u); V(await tsoft("releaseHold", SC(), { holdId: h, reason: "ตัวควบคุม W-2" }), "ปล่อย"); await binv(d, "W-2 ตัวควบคุม");
  });
  await st2("W-3", "unitIds บนรอบนับที่นั่ง ⇒ VALIDATION NOT_BERTH_MODE · ตัวนับไม่เปลี่ยน · ไม่มี TripHold", async () => {
    const { v, p } = await fx(); const s = await mkSeatDep(p, nextDate()); const d = await mkBerthDep(v, p, nextDate()); const c0 = await counters(s);
    failR(await hold(SC(), s, await ids(d, ["D1"])), "VALIDATION", "รอบนับที่นั่ง", "NOT_BERTH_MODE");
    eq([await counters(s), await n1(`SELECT count(*)::int AS n FROM "TripHold" WHERE "departureId" = $1`, [s])], [c0, 0], "ไม่เขียน");
  });
  await st2("W-4", "id ไม่ใช่ของรอบนี้ ⇒ NOT_FOUND: เตียงของรอบอื่นบนเรือเดียวกัน · id ไม่มีจริง · ปนกับเตียงของรอบ — ไม่เขียน", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()), o = await mkBerthDep(v, p, nextDate()); const fp = await fpUnits(d), c0 = await counters(d);
    failR(await hold(SC(), d, await ids(o, ["D1"])), "NOT_FOUND", "เตียงรอบอื่น");
    failR(await hold(SC(), d, [rid("nx"), rid("nx")]), "NOT_FOUND", "ไม่มีจริง");
    failR(await hold(SC(), d, [...(await ids(d, ["D1"])).slice(0, 1), ...(await ids(o, ["D1"])).slice(1)]), ["NOT_FOUND"], "ปน"); await noWrite(d, fp, c0, "W-4");
  });
  await st2("W-5", "เหมาเคบินเท่านั้น (MJ-6): ครึ่งเคบิน D1 (sellPerBerth=false) ⇒ CABIN_WHOLE_ONLY · ครึ่งเคบิน S1 (sellPerBerth=true) ⇒ CABIN_WHOLE_ONLY · เต็ม D1 + ครึ่ง S1 ⇒ CABIN_WHOLE_ONLY · ไม่เขียน", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const fp = await fpUnits(d), c0 = await counters(d);
    failR(await hold(SC(), d, (await ids(d, ["D1"])).slice(0, 1)), "VALIDATION", "ครึ่ง D1", "CABIN_WHOLE_ONLY");
    halfS(await hold(SC(), d, (await ids(d, ["S1"])).slice(1)), "ครึ่ง S1");
    { const r = await hold(SC(), d, [...(await ids(d, ["D1"])), ...(await ids(d, ["S1"])).slice(0, 1)]); ok(r.ok === false && (reasonOf(r) === "CABIN_WHOLE_ONLY" || (A2 && reasonOf(r) === "SHARE_NOT_READY")), `D1 + ครึ่ง S1 ${fmt(r)}`); } await noWrite(d, fp, c0, "W-5");
  });
  await st2("W-6", "เตียงเสริมอย่างเดียว (F1/x) ⇒ CABIN_WHOLE_ONLY · F1 เตียงหลัก 1 + เสริม ⇒ CABIN_WHOLE_ONLY · ไม่เขียน", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const fp = await fpUnits(d), c0 = await counters(d);
    const all = await ids(d, ["F1"], { extra: true }); const x = (await unitsOf(d)).filter((u) => u.kind === "EXTRA").map((u) => u.id);
    failR(await hold(SC(), d, x), "VALIDATION", "เสริมอย่างเดียว", "CABIN_WHOLE_ONLY");
    failR(await hold(SC(), d, all.filter((id) => id !== (all[0] === x[0] ? all[1] : all[0]))), "VALIDATION", "หลัก 1 + เสริม", "CABIN_WHOLE_ONLY"); await noWrite(d, fp, c0, "W-6");
  });
  await st2("W-7", "เตียงไม่ใช่ FREE ⇒ BERTH_TAKEN: เคบินที่ถืออยู่ (STAFF ได้ details.unitIds + status · PUBLIC ไม่มี unitIds ใน details) · ไม่ถือเพิ่ม", async () => {
    const { v, p } = await fx(); await setProdStatus(p, "ACTIVE"); // STAND-IN(L1.4a1b): สาธารณะต้องเห็นสินค้า
    try {
      const d = await mkBerthDep(v, p, nextDate()); const want = await ids(d, ["S1"]); await holdOk(SC(), d, want); const c0 = await counters(d);
      const rs = taken(await hold(SC(), d, want), "STAFF");
      ok(want.some((x) => JSON.stringify(R(rs.details).unitIds ?? "").includes(x)) && R(rs.details).status !== undefined, `STAFF details ${fmt(rs.details)}`);
      const rp = A1B ? failR(await hold(PUB(), d, want, { capKey: `basket:${hex(16)}` }), "SLOT_CLOSED", "PUBLIC (a1b ปิดช่องทาง)", "BERTH_CHANNEL_CLOSED") : taken(await hold(PUB(), d, want, { capKey: `basket:${hex(16)}` }), "PUBLIC");
      ok(!want.some((x) => JSON.stringify(rp).includes(x)), `PUBLIC รั่ว id ${fmt(rp)}`);
      eq(await counters(d), c0, "ไม่ถือเพิ่ม"); await binv(d);
    } finally { await setProdStatus(p, "DRAFT"); }
  });
  await st2("W-8", "เตียง BLOCKED (ปิดขาย) ⇒ BERTH_TAKEN · เตียง SOLD ⇒ BERTH_TAKEN · ไม่เขียน", async () => {
    const { v, p } = await fx(); const d = (await berthBooking(v, p, nextDate(), { cabins: ["S3"] })).dep; const s2 = await ids(d, ["S2"]); // r2: S3 SOLD ผ่านการจอง
    await pool.query(`UPDATE "TripUnit" SET status = 'BLOCKED' WHERE id = ANY($1::text[])`, [s2]); await pool.query(`UPDATE "TripDeparture" SET capacity = capacity - 2 WHERE id = $1`, [d]);
    const fp = await fpUnits(d), c0 = await counters(d);
    taken(await hold(SC(), d, s2), "BLOCKED"); taken(await hold(SC(), d, await ids(d, ["S3"])), "SOLD");
    eq([await fpUnits(d), await counters(d)], [fp, c0], "ไม่เขียน"); await binv(d);
  });
  await st2("W-9", "รอบยกเลิก/ปิด ⇒ SLOT_CLOSED (ไม่ใช่ BERTH_MODE) · ปิดรับแล้ว ⇒ CUTOFF_PASSED · ไม่เขียน", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()), e = await mkBerthDep(v, p, nextDate());
    await pool.query(`UPDATE "TripDeparture" SET status = 'CLOSED' WHERE id = $1`, [d]);
    const r = failR(await hold(SC(), d, await ids(d, ["D1"])), "SLOT_CLOSED", "CLOSED"); ok(reasonOf(r) !== "BERTH_MODE", `reason ${fmt(r)}`);
    const cut = new Date(String((await q<Rec>(`SELECT "cutoffAt" FROM "TripDeparture" WHERE id = $1`, [e]))[0]?.cutoffAt));
    failR(await hold(SC({ now: new Date(cut.getTime() + MIN) }), e, await ids(e, ["D1"])), ["CUTOFF_PASSED", "SLOT_CLOSED"], "เลยปิดรับ");
    eq([(await counters(d))[2], (await counters(e))[2]], [0, 0], "ไม่เขียน"); await binv(d); await binv(e);
  });
  await st2("W-10", "ผู้กระทำ AGENT ส่ง unitIds ⇒ FORBIDDEN (holdShapeError เดิม) · REASON_TH มีข้อความไทยของเหตุใหม่ทุกตัว (BERTH_QTY_MISMATCH NOT_BERTH_MODE CABIN_WHOLE_ONLY BERTH_CHANGE_NOT_READY BERTH_BOOKING_REQUIRED BERTH_NONE_SOLD BERTH_HELD_MISMATCH)", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    failR(await hold(SC({ ch: "AGENT_PORTAL", actor: { kind: "AGENT", agentAccountId: rid("acc"), agentUserId: "agu_qc" } }), d, await ids(d, ["D1"])), "FORBIDDEN", "AGENT");
    const th = R(CAP?.REASON_TH); const miss = ["BERTH_QTY_MISMATCH", "NOT_BERTH_MODE", "CABIN_WHOLE_ONLY", "BERTH_CHANGE_NOT_READY", "BERTH_BOOKING_REQUIRED", "BERTH_NONE_SOLD", "BERTH_HELD_MISMATCH"].filter((k) => !/[฀-๿]/.test(String(th[k] ?? "")));
    eq(miss, [], "ข้อความไทยขาด");
  });
  await st2("W-11", "r1 (ข) ตรวจเหมาเคบินบนเคบินที่มีเตียงปิด: S5/บน ขายไม่ได้ในผัง (BLOCKED) ⇒ ขอ S5/ล่าง อย่างเดียว ok · ขอรวมเตียงปิด ⇒ BERTH_TAKEN · S4/บน ขายได้ในผังแต่แถวถูกปิด (แบบตรึง) ⇒ ขอ S4/ล่าง ⇒ CABIN_WHOLE_ONLY · ขอทั้งคู่ ⇒ BERTH_TAKEN · D1 เต็ม + F1/x เดี่ยว ⇒ CABIN_WHOLE_ONLY · ข้อคงที่", async () => {
    needSetup(); const spec = SPEC08.map((c) => (c.code === "S5" ? { ...c, berths: [["ล่าง", "BUNK_LOWER"], ["บน", "BUNK_UPPER", false]] as BS[] } : c));
    const v = await mkVes("W11", { spec }); const p = await mkProd(v); const d = await mkBerthDep(v, p, nextDate());
    const us = await unitsOf(d); const u = (cab: string, bc: string) => us.find((x) => x.cab === cab && x.bc === bc)?.id ?? "";
    eq(us.find((x) => x.cab === "S5" && x.bc === "บน")?.status, "BLOCKED", "ฟิกซ์เจอร์ S5/บน");
    taken(await hold(SC(), d, [u("S5", "ล่าง"), u("S5", "บน")]), "รวมเตียงปิดในผัง");
    const h = await holdOk(SC(), d, [u("S5", "ล่าง")]); V(await tsoft("releaseHold", SC(), { holdId: h, reason: "W-11" }), "ปล่อย");
    await pool.query(`UPDATE "TripUnit" SET status = 'BLOCKED' WHERE id = $1`, [u("S4", "บน")]); await pool.query(`UPDATE "TripDeparture" SET capacity = capacity - 1 WHERE id = $1`, [d]);
    await binv(d, "หลังปิด S4/บน");
    const fp = await fpUnits(d), c0 = await counters(d);
    halfS(await hold(SC(), d, [u("S4", "ล่าง")]), "S4/ล่าง เดี่ยว");
    taken(await hold(SC(), d, [u("S4", "ล่าง"), u("S4", "บน")]), "S4 ทั้งคู่ (บนถูกปิด)");
    failR(await hold(SC(), d, [u("D1", "1"), u("D1", "2"), u("F1", "x")]), "VALIDATION", "D1 + F1/x", "CABIN_WHOLE_ONLY");
    eq([await fpUnits(d), await counters(d)], [fp, c0], "ไม่เขียน"); await binv(d);
  });
  groupLine("W");

  // ═══════════════ C ตาราง §2.6 ═══════════════
  section("C", `ผู้เรียกทุกเส้นที่ถือ/คืน/ปล่อย/ย้าย (ตาราง 17 แถว §2.6) · การจองบนรอบเตียง = ${STAND_IN}`);
  await st2("C-1", "แถว 1 + B-3 บันทึกโอนคืน (executeTripRefund): การจอง 2 คนที่ได้ F1 + เตียงเสริม (เตียง SOLD 3 ≠ seatsOfSnapshot 2) ⇒ DONE · sold −3 · ทั้ง 3 เตียง FREE ids ว่าง · การจอง CANCELLED · ข้อคงที่", async () => {
    const { v, p } = await fx(); const b = await berthBooking(v, p, nextDate(), { cabins: ["F1"], extra: true, paid: true });
    eq((await counters(b.dep))[1], 3, "ก่อนคืน sold 3"); await binv(b.dep, "ก่อน");
    const r = V(await refundFlow(b), "executeTripRefund");
    eq([r.status, (await bkRow(b.id)).status, (await counters(b.dep))[1]], ["DONE", "CANCELLED", 0], "ผล");
    eq((await unitsOf(b.dep)).filter((u) => u.cab === "F1").map((u) => [u.status, u.holdId, u.bookingItemId]), [["FREE", null, null], ["FREE", null, null], ["FREE", null, null]], "F1"); await binv(b.dep, "หลัง");
  });
  await st2("C-2", "แถว 2 ยกเลิกไม่มีเงิน: ร้านยกเลิกรอบ (การจองยังไม่จ่าย · SOLD D2) → resolveCancelledBooking NO_MONEY ⇒ ok · เตียง D2 FREE · sold 0 · ข้อคงที่", async () => {
    const { v, p } = await fx(); const b = await berthBooking(v, p, nextDate(), { cabins: ["D2"] });
    okR(await cancelDep(b.dep), "ร้านยกเลิกรอบ"); await binv(b.dep, "หลังยกเลิกรอบ");
    okR(await fsoft(TR?.resolveCancelledBooking, "resolveCancelledBooking", OA(), { unitId: uA, bookingId: b.id, expectedVersion: num((await bkRow(b.id)).version), choice: "NO_MONEY", reason: "ไม่มีเงินต้องคืน", idempotencyKey: `rs${hex(6)}` }, { now: at(2 * HOUR) }), "NO_MONEY");
    eq([(await counters(b.dep))[1], (await unitsOf(b.dep)).filter((u) => u.cab === "D2").map((u) => [u.status, u.holdId, u.bookingItemId])], [0, [["FREE", null, null], ["FREE", null, null]]], "คืนเตียง"); await binv(b.dep, "หลัง NO_MONEY");
  });
  await st2("C-3", "แถว 3 ร้านยกเลิกรอบปล่อย hold: hold ร้านไม่มีการจอง (S1) + การจอง HOLD ยังไม่จ่าย (S2 HELD) ⇒ ทั้งคู่ RELEASED · เตียง FREE ids ว่าง (B-1) · held 0 · ข้อคงที่", async () => {
    const { v, p } = await fx(); const b = await berthBooking(v, p, nextDate(), { cabins: ["S2"], pay: "PAY_NOW" });
    const h = await holdOk(SC(), b.dep, await ids(b.dep, ["S1"])); await binv(b.dep, "ก่อน");
    okR(await cancelDep(b.dep), "ร้านยกเลิกรอบ");
    eq([(await holdRow(h)).status, (await holdRow(b.holdId)).status, (await counters(b.dep))[2]], ["RELEASED", "RELEASED", 0], "ปล่อย");
    ok((await unitsOf(b.dep)).every((u) => u.status === "FREE" && u.holdId === null && u.bookingItemId === null), "เตียงว่างหมด"); await binv(b.dep, "หลัง");
  });
  await st2("C-4", "แถว 4 ยกเลิกทางเอเจนซี่ (ป้องกันล่วงหน้า · a3 ทดสอบผล): agency-cancel.ts ส่ง bookingId ในทุกการเรียก returnSoldInTx (ตรวจระดับโค้ด)", () => {
    const src = existsSync(join(ROOT, "src/lib/modules/trips/agency-cancel.ts")) ? readFileSync(join(ROOT, "src/lib/modules/trips/agency-cancel.ts"), "utf8") : "";
    const calls = [...src.matchAll(/returnSoldInTx\s*\(([^;]*?)\)\s*;/g)].map((m) => m[1] ?? "");
    ok(calls.length >= 1 && calls.every((c) => /bookingId/.test(c)), `การเรียก ${calls.length} · ${fmt(calls.map((c) => c.slice(0, 120)))}`);
  });
  const chg = async (b: Bk, p: Prod, line: Rec, extra: Rec = {}) => {
    // ORACLE-EDIT L1.4a1b r1: หลัง a1b บรรทัดทัวร์บนรอบเตียงคิดราคาไม่ได้ (BERTH_REQUIRED) ⇒ ใช้ใบเสนอปลอมรูปถูก — ด่าน MJ-1 อยู่ก่อนตรวจใบเสนอ (ค่าที่ตรวจเท่าเดิม)
    const qr = await tsoft("quoteTrips", SC({ now: at(HOUR) }), { lines: [line] }, {});
    const qv = qr.ok === true ? R(qr.value) : { quoteId: "0".repeat(64), expiresAt: at(2 * HOUR).toISOString() };
    return tsoft("changeTripBooking", SC({ now: at(HOUR) }), { bookingId: b.id, expectedVersion: num((await bkRow(b.id)).version), line, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `ch${hex(6)}`, ...extra }, {});
  };
  await st2("C-5", "แถว 5 แก้การจอง (MJ-1): เปลี่ยนจำนวนคน 2→3 ⇒ VALIDATION BERTH_CHANGE_NOT_READY · ตัวนับ/เตียง/รุ่นการจอง/บรรทัดไม่เปลี่ยน", async () => {
    const { v, p } = await fx(); const b = await berthBooking(v, p, nextDate(), { cabins: ["D3"] }); const fp = await fpUnits(b.dep), c0 = await counters(b.dep), v0 = (await bkRow(b.id)).version;
    failR(await chg(b, p, lineOf(p, b.dep, 3)), "VALIDATION", "จำนวนคน", "BERTH_CHANGE_NOT_READY");
    eq([await fpUnits(b.dep), await counters(b.dep), (await bkRow(b.id)).version], [fp, c0, v0], "ไม่เปลี่ยน"); await binv(b.dep);
  });
  await st2("C-6", "แถว 6 แก้การจองรูปอื่น (MJ-1): บรรทัดเดิม + ใช้นโยบายปัจจุบัน · บรรทัดเดิมเฉย ๆ ⇒ BERTH_CHANGE_NOT_READY ทุกรูป · bookingItemId ยังชี้บรรทัด active", async () => {
    const { v, p } = await fx(); const b = await berthBooking(v, p, nextDate(), { cabins: ["D4"] }); const fp = await fpUnits(b.dep);
    failR(await chg(b, p, lineOf(p, b.dep, 2), { useCurrentPolicy: true, reason: "ใช้นโยบายปัจจุบันของร้าน ทดสอบ" }), "VALIDATION", "ใช้นโยบายปัจจุบัน", "BERTH_CHANGE_NOT_READY");
    failR(await chg(b, p, lineOf(p, b.dep, 2)), "VALIDATION", "บรรทัดเดิม", "BERTH_CHANGE_NOT_READY");
    eq(await fpUnits(b.dep), fp, "เตียงไม่เปลี่ยน"); await binv(b.dep);
  });
  await st2("C-7", "แถว 7 ย้ายการจองออกจากรอบยกเลิก: ทางออก MOVE ไปรอบนับที่นั่งของสินค้าเดียวกัน (MOVE_DATE เปิด) ⇒ VALIDATION MOVE_TARGET_INVALID · เตียง/ตัวนับทั้งสองรอบไม่เปลี่ยน", async () => {
    const { v, p } = await fx(); const b = await berthBooking(v, p, nextDate(), { cabins: ["S5"] }); const tgt = await mkSeatDep(p, nextDate());
    await setS(tA, "oa", [{ key: "trips.cancel.shopCancelOptions", scope: "PRODUCT", scopeId: p.id, value: { options: ["MOVE_DATE"], autoRefundAfterDays: 0 } }]);
    okR(await cancelDep(b.dep), "ร้านยกเลิกรอบ"); const fp = await fpUnits(b.dep), c0 = await counters(b.dep), t0 = await counters(tgt);
    const r = await fsoft(TR?.resolveCancelledBooking, "resolveCancelledBooking", OA(), { unitId: uA, bookingId: b.id, expectedVersion: num((await bkRow(b.id)).version), choice: "MOVE", targetDepartureId: tgt, consent: { channel: "PHONE", at: at(2 * HOUR).toISOString(), note: "ลูกค้ายินยอมย้ายทางโทรศัพท์" }, idempotencyKey: `mv${hex(6)}` }, { now: at(3 * HOUR) });
    failR(r, "VALIDATION", "MOVE", "MOVE_TARGET_INVALID");
    eq([await fpUnits(b.dep), await counters(b.dep), await counters(tgt)], [fp, c0, t0], "ไม่เปลี่ยน"); await binv(b.dep);
  });
  await st2("C-8", "แถว 8 คืนด้วยมือ (returnSold ไม่มี bookingId) ⇒ STATE_CONFLICT BERTH_BOOKING_REQUIRED · ไม่เปลี่ยน", async () => {
    const { v, p } = await fx(); const b = await berthBooking(v, p, nextDate(), { cabins: ["D1"] }); const fp = await fpUnits(b.dep), c0 = await counters(b.dep);
    failR(await tsoft("returnSold", SC(), { departureId: b.dep, qty: 2 }), "STATE_CONFLICT", "คืนมือ", "BERTH_BOOKING_REQUIRED");
    eq([await fpUnits(b.dep), await counters(b.dep)], [fp, c0], "ไม่เปลี่ยน"); await binv(b.dep);
  });
  await st2("C-9", "แถว 9 ย้ายด้วยมือ (moveSold ต้นทางเป็นรอบเตียง → รอบนับที่นั่ง) ⇒ SLOT_CLOSED BERTH_MODE (m-4 ด่านใน moveCoreTx) · ตัวนับทั้งสองรอบ/เตียงไม่เปลี่ยน", async () => {
    const { v, p } = await fx(); const b = await berthBooking(v, p, nextDate(), { cabins: ["D2"] }); const s = await mkSeatDep(p, nextDate());
    const fp = await fpUnits(b.dep), c0 = await counters(b.dep), s0 = await counters(s);
    berthClosed(await tsoft("moveSold", SC(), { fromDepartureId: b.dep, toDepartureId: s, qty: 2 }), "ย้ายออกจากรอบเตียง");
    eq([await fpUnits(b.dep), await counters(b.dep), await counters(s)], [fp, c0, s0], "ไม่เปลี่ยน"); await binv(b.dep);
  });
  await st("C-10", "แถว 10 คืนโควตาไปไม่ถึง: setAllotmentInTx บนรอบเตียง ⇒ SLOT_CLOSED · reserved 0 (ด่าน reserveSeatsSql เดิม)", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const acc = rid("acc");
    const r = await inTx((tx) => trf("setAllotmentInTx")(tx, SC(), { departureId: d, agentAccountId: acc, qty: 2, expectedQty: null, releaseAt: "2027-05-05T00:00:00.000Z" }) as Promise<unknown>);
    ok(r.ok === false, `setAllotment ${fmt(r)}`); eq((await counters(d))[3], 0, "reserved");
  });
  await st2("C-11", "แถว 11 ยกเลิกการจอง HOLD (cancelTripBooking EXECUTE) ⇒ การจอง CANCELLED · hold RELEASED · เตียง FREE ids ว่าง · held 0 · ข้อคงที่", async () => {
    const { v, p } = await fx(); const b = await berthBooking(v, p, nextDate(), { cabins: ["S3"], pay: "PAY_NOW" }); await binv(b.dep, "ก่อน");
    okR(await tsoft("cancelTripBooking", SC({ now: at(5 * MIN) }), { bookingId: b.id, mode: "EXECUTE", reason: "ลูกค้าไม่เอาแล้ว", idempotencyKey: `cx${hex(6)}` }, {}), "cancelTripBooking");
    eq([(await bkRow(b.id)).status, (await holdRow(b.holdId)).status, (await counters(b.dep))[2]], ["CANCELLED", "RELEASED", 0], "ผล");
    eq((await unitsOf(b.dep)).filter((u) => u.cab === "S3").map((u) => [u.status, u.holdId]), [["FREE", null], ["FREE", null]], "S3"); await binv(b.dep);
  });
  await st2("C-12", "แถว 12 ตัวกวาดกับการจอง HOLD ⇒ การจอง EXPIRED · เตียง FREE ไม่ชี้การจอง/hold (B-1) · ข้อคงที่", async () => {
    const { v, p } = await fx(); const b = await berthBooking(v, p, nextDate(), { cabins: ["S4"], pay: "PAY_NOW" });
    sweepOk(await sweep(at(30 * MIN)), "runExpireHolds");
    eq([(await bkRow(b.id)).status, (await holdRow(b.holdId)).status], ["EXPIRED", "EXPIRED"], "หมดเวลา");
    eq(await n1(`SELECT count(*)::int AS n FROM "TripUnit" WHERE "departureId" = $1 AND ("holdId" = $2 OR "bookingItemId" IN (SELECT id FROM "TripBookingItem" WHERE "bookingId" = $3))`, [b.dep, b.holdId, b.id]), 0, "เตียงชี้การจอง EXPIRED"); await binv(b.dep);
  });
  await st2("C-13", "แถว 13 รายการรอ: joinWaitlist บนรอบเตียง ⇒ SLOT_CLOSED BERTH_MODE · ปล่อยเตียงบนรอบที่มีแถว WAITING ⇒ ไม่เสนอ (คง WAITING · ไม่มี hold ใหม่) · ข้อคงที่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    const party = rid("pa"); await insertRow(pool, "Party", { id: party, tenantId: tA, name: "ผู้รอ ทดสอบ", updatedAt: nowD() });
    berthClosed(await tsoft("joinWaitlist", PUB(), { departureId: d, qty: 1, partyId: party, idempotencyKey: key() }), "joinWaitlist");
    const w = rid("wl"); await insertRow(pool, "TripWaitlist", { id: w, tenantId: tA, unitId: uA, departureId: d, partyId: party, channel: "WEB", qty: 1, status: "WAITING", updatedAt: nowD() });
    const h = await holdOk(SC(), d, await ids(d, ["D1"])); V(await tsoft("releaseHold", SC(), { holdId: h, reason: "ปล่อยให้รายการรอ" }), "ปล่อย");
    eq([(await q<{ s: string }>(`SELECT status AS s FROM "TripWaitlist" WHERE id = $1`, [w]))[0]?.s, await n1(`SELECT count(*)::int AS n FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [d])], ["WAITING", 0], "ไม่เสนอ"); await binv(d);
  });
  await st2("C-14", "แถว 14 ต่ออายุ: SHOP_CONFIRM ต่อได้หลายครั้ง (เตียงคง HELD) · hold ผูกการจอง (HOLD booking) ⇒ HOLD_HAS_BOOKING · ข้อคงที่", async () => {
    const { v, p } = await fx(); const b = await berthBooking(v, p, nextDate(), { cabins: ["S5"], pay: "PAY_NOW" });
    const h = await holdOk(SC(), b.dep, await ids(b.dep, ["D1"]), { purpose: "SHOP_CONFIRM" });
    V(await tsoft("extendHold", SC({ now: at(HOUR) }), { holdId: h }), "ต่อ 1"); V(await tsoft("extendHold", SC({ now: at(2 * HOUR) }), { holdId: h }), "ต่อ 2");
    failR(await tsoft("extendHold", SC({ now: at(MIN) }), { holdId: b.holdId }), "STATE_CONFLICT", "ผูกการจอง", "HOLD_HAS_BOOKING");
    eq((await unitsOf(b.dep)).filter((u) => u.cab === "D1").map((u) => u.status), ["HELD", "HELD"], "คง HELD"); await binv(b.dep);
  });
  await st("C-15", "[ตัวควบคุม · ใบ: ไม่แก้] แถว 17 ลดความจุ setDepartureCapacity บนรอบเตียงที่มีเตียง SOLD ⇒ BERTH_MODE · ปิดรอบ (setDepartureStatus CLOSED) ไม่แตะเตียง SOLD · ข้อคงที่", async () => {
    const { v, p } = await fx(); const b = await berthBooking(v, p, nextDate(), { cabins: ["D3"] }); const fp = await fpUnits(b.dep), c0 = await counters(b.dep);
    failR(await tsoft("setDepartureCapacity", OA(), { unitId: uA, departureId: b.dep, capacity: 5 }, { now: NOW }), "BERTH_MODE", "ลดความจุ");
    okR(await tsoft("setDepartureStatus", OA(), { unitId: uA, departureId: b.dep, status: "CLOSED" }, { now: NOW }), "ปิดรอบ");
    eq([await fpUnits(b.dep), (await counters(b.dep)).slice(0, 2)], [fp, c0.slice(0, 2)], "ไม่เปลี่ยน"); await binv(b.dep);
  });
  await st2("C-16", "แถว + แปลงตอนรับเงิน (money.ts): การจอง HOLD (เตียง S1 HELD) รับเงินเต็ม ⇒ hold CONVERTED · เตียง SOLD ผูก bookingItemId = SEAT ของการจองนั้น · held −2 sold +2 · ข้อคงที่", async () => {
    const { v, p } = await fx(); const b = await berthBooking(v, p, nextDate(), { cabins: ["S1"], pay: "PAY_NOW" });
    V(await tsoft("recordTripPayment", SC({ now: at(5 * MIN) }), { bookingId: b.id, amountSatang: b.payable, tender: "PROMPTPAY", idempotencyKey: `p${hex(6)}`, reference: `QCREF${hex(4)}` }), "recordTripPayment");
    const items = (await q<{ id: string }>(`SELECT id FROM "TripBookingItem" WHERE "bookingId" = $1 AND active AND kind = 'SEAT'`, [b.id])).map((r) => r.id);
    eq([(await holdRow(b.holdId)).status, (await counters(b.dep)).slice(1, 3)], ["CONVERTED", [2, 0]], "แปลง");
    ok((await unitsOf(b.dep)).filter((u) => u.cab === "S1").every((u) => u.status === "SOLD" && items.includes(String(u.bookingItemId))), "bookingItemId"); await binv(b.dep);
  });
  await st2("C-17", "r1 (ง)/r2 MJ-1 toReserved บนรอบเตียงผ่าน returnSoldInTx ⇒ VALIDATION · reserved/sold/เตียงไม่เปลี่ยน · ข้อคงที่ (departureIntegrity)", async () => {
    const { v, p } = await fx(); const b = await berthBooking(v, p, nextDate(), { cabins: ["D1"] }); const fp = await fpUnits(b.dep), c0 = await counters(b.dep);
    const r = await inTx((tx) => trf("returnSoldInTx")(tx, SC(), { departureId: b.dep, qty: 2, toReserved: true, bookingId: b.id }) as Promise<unknown>);
    failR(r, "VALIDATION", `toReserved (ตัวนับหลัง ${fmt(await counters(b.dep))})`);
    eq([await fpUnits(b.dep), await counters(b.dep)], [fp, c0], "ไม่เปลี่ยน"); await binv(b.dep);
  });
  await st2("C-18", "r2 MJ-1 คืนมือ (returnSold = ทางของ returnSoldAction) toReserved:true บนรอบเตียง ทั้งไม่มี/มี bookingId ⇒ VALIDATION · ตัวนับ/เตียงไม่เปลี่ยน · departureIntegrity ผ่าน", async () => {
    const { v, p } = await fx(); const b = await berthBooking(v, p, nextDate(), { cabins: ["D2"] }); const fp = await fpUnits(b.dep), c0 = await counters(b.dep);
    failR(await tsoft("returnSold", SC(), { departureId: b.dep, qty: 1, toReserved: true }), "VALIDATION", "toReserved ไม่มี bookingId");
    failR(await tsoft("returnSold", SC(), { departureId: b.dep, qty: 2, toReserved: true, bookingId: b.id }), "VALIDATION", "toReserved มี bookingId");
    eq([await fpUnits(b.dep), await counters(b.dep)], [fp, c0], "ไม่เปลี่ยน"); await binv(b.dep);
  });
  await st2("C-19", "r2 MJ-2 คืนมือของพนักงาน (returnSold service) ส่ง bookingId ของการจอง PAID / CONFIRMED ⇒ ไม่คืนเตียง (ปฏิเสธหรือเมิน bookingId ⇒ ok:false) · เตียงคง SOLD ผูกการจองเดิม · sold ไม่ลด · ถือเตียงเดิมไม่ได้ (BERTH_TAKEN) · ข้อคงที่", async () => {
    const { v, p } = await fx(); const paid = await berthBooking(v, p, nextDate(), { cabins: ["D3"], paid: true });
    for (const [tag, b, cab] of [["PAID", paid, "D3"]] as const) {
      const fp = await fpUnits(b.dep), c0 = await counters(b.dep);
      const r = await tsoft("returnSold", SC(), { departureId: b.dep, qty: 2, bookingId: b.id });
      ok(r.ok === false, `${tag}: คืนมือด้วย bookingId ${fmt(r)}`);
      eq([await fpUnits(b.dep), await counters(b.dep)], [fp, c0], `${tag}: ไม่เปลี่ยน`);
      taken(await hold(SC(), b.dep, await ids(b.dep, [cab])), `${tag}: ถือเตียงที่ขายแล้ว`); await binv(b.dep, tag);
    }
    const conf = await berthBooking(v, p, nextDate(), { cabins: ["D4"] }); const f2 = await fpUnits(conf.dep);
    ok((await tsoft("returnSold", SC(), { departureId: conf.dep, qty: 2, bookingId: conf.id })).ok === false, "CONFIRMED: คืนมือด้วย bookingId");
    eq(await fpUnits(conf.dep), f2, "CONFIRMED: ไม่เปลี่ยน"); await binv(conf.dep, "CONFIRMED");
  });
  groupLine("C");

  // ═══════════════ R REHOLD ═══════════════
  section("R", `REHOLD (MJ-2) ผ่าน confirmTrips onExpired REHOLD (STAFF) · ตะกร้า ${STAND_IN} = holdTrips บนรอบนับที่นั่งแล้วแปลงรอบ`);
  type Bas = { basketId: string; holdIds: string[]; dep: string; lines: Rec[] };
  // ORACLE-EDIT L1.4a1b r1 (ผู้เขียนข้อสอบ · ตรวจกับโค้ดแล้ว · ผู้สร้างรายงานถูก): หลัง a1b บรรทัดทัวร์บนรอบเตียง ⇒ BERTH_REQUIRED (ใบ §3.2) และยืนยันด้วยบรรทัดทัวร์บน hold เตียง ⇒ HOLD_MISMATCH (A1B-B1)
  //   ⇒ เมื่อมี a1b ตะกร้าของ R/X ใช้ทางจริง (holdTrips บรรทัด wholeCabinIds บนรอบเตียง) · ก่อน a1b คง STAND-IN เดิม · ค่าที่ตรวจเท่าเดิม
  const cabIdOf = async (dep: string, code: string) => (await q<{ id: string }>(`SELECT c.id FROM "VesselCabin" c JOIN "TripDeparture" d ON d."deckPlanVersionId" = c."versionId" WHERE d.id = $1 AND c.code = $2`, [dep, code]))[0]?.id ?? "";
  /** ราคาเคบิน (กติกา M3: บรรทัดเตียงใช้เฉพาะแถวของประเภทเคบิน) ของประเภทที่เคบินใช้ — สินค้าฟิกซ์เจอร์ของชุดนี้มีแต่ราคากลาง */
  const ensureCabinPrice = async (p: Prod, dep: string, cabins: string[]) => {
    const ts = (await q<{ t: string }>(`SELECT DISTINCT c."cabinTypeId" AS t FROM "VesselCabin" c JOIN "TripDeparture" d ON d."deckPlanVersionId" = c."versionId" WHERE d.id = $1 AND c.code = ANY($2::text[])`, [dep, cabins])).map((r) => r.t);
    for (const t of ts) if (!(await n1(`SELECT count(*)::int AS n FROM "TripPrice" WHERE "productId" = $1 AND "cabinTypeId" = $2`, [p.id, t]))) await insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: p.t, unitId: p.u, productId: p.id, optionId: null, paxTypeId: null, cabinTypeId: t, seasonId: null, departureId: null, currency: "THB", amountMinor: 100_000, weekdayMask: null, priority: 0, updatedAt: nowD() });
  };
  const berthLine = async (p: Prod, dep: string, cabins: string[]): Promise<Rec> => { await ensureCabinPrice(p, dep, cabins); return { ...lineOf(p, dep, 2 * cabins.length), wholeCabinIds: await Promise.all(cabins.map((c) => cabIdOf(dep, c))) }; };
  const basketOn = async (v: Ves, p: Prod, cabins: string[]): Promise<Bas> => {
    if (A1B) {
      const dep = await mkBerthDep(v, p, nextDate()); const lines = [await berthLine(p, dep, cabins)]; const ctx = SC();
      const qv = await quote(ctx, lines);
      const h = V(await tsoft("holdTrips", ctx, { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `h${hex(6)}` }, {}), "holdTrips (ทางจริง a1b)");
      return { basketId: String(h.basketId), holdIds: strs(h.holdIds), dep, lines };
    }
    const dep = await mkSeatDep(p, nextDate()); const lines = [lineOf(p, dep, 2)]; const ctx = SC();
    const qv = await quote(ctx, lines);
    const h = V(await tsoft("holdTrips", ctx, { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `h${hex(6)}` }, {}), "holdTrips");
    const holdIds = strs(h.holdIds);
    await standIn(dep, v, [{ holdId: holdIds[0] ?? "", cabins, status: "HELD" }]);
    return { basketId: String(h.basketId), holdIds, dep, lines };
  };
  const rehold = async (bs: Bas, now: Date) => {
    const ctx = SC({ now }); const qv = await quote(ctx, bs.lines);
    return tsoft("confirmTrips", ctx, { basketId: bs.basketId, holdIds: bs.holdIds, idempotencyKey: `c${hex(6)}`, quoteId: qv.quoteId, quote: { lines: bs.lines }, booker: booker(), pay: { method: "PAY_LATER" }, onExpired: "REHOLD" }, {});
  };
  await st2("R-1", "hold ตะกร้าหมดเวลา (ยังไม่ถูกกวาด) → confirmTrips REHOLD ⇒ CONFIRMED · hold ใหม่ unitIds = ชุดเตียงเดิม (D1) · เตียง SOLD ผูก hold ใหม่ + bookingItemId · hold เดิมไม่ ACTIVE · ไม่ได้เตียงอื่น · ข้อคงที่", async () => {
    const { v, p } = await fx(); const bs = await basketOn(v, p, ["D1"]); const d1 = await ids(bs.dep, ["D1"]); await binv(bs.dep, "ก่อน");
    const r = await rehold(bs, at(20 * MIN)); const ref = asArr(okR(r, "confirmTrips REHOLD").value)[0] ?? {};
    eq(ref.status, "CONFIRMED", "สถานะ");
    const nh = (await q<Rec>(`SELECT id, status, "unitIds" FROM "TripHold" WHERE "bookingId" = $1`, [ref.bookingId])).find((x) => x.id !== bs.holdIds[0]) ?? {};
    eq([nh.status, sorted(strs(nh.unitIds)), (await holdRow(bs.holdIds[0] ?? "")).status !== "ACTIVE"], ["CONVERTED", sorted(d1), true], "hold ใหม่");
    const us = await unitsOf(bs.dep);
    eq(sorted(us.filter((u) => u.status === "SOLD").map((u) => u.id)), sorted(d1), "เตียงชุดเดิม");
    ok(us.filter((u) => u.status === "SOLD").every((u) => u.holdId === nh.id && u.bookingItemId !== null), "ผูก hold ใหม่/บรรทัด"); await binv(bs.dep);
  });
  await st2("R-2", "REHOLD แพ้: hold ตะกร้าหมดเวลา → ตัวกวาด → อีกคนถือ D2 ชุดเดิม → confirmTrips REHOLD ⇒ BERTH_TAKEN · ไม่มีการจองใหม่ · ไม่ได้เตียงอื่น · hold ของอีกคนไม่ถูกแตะ · ข้อคงที่", async () => {
    const { v, p } = await fx(); const bs = await basketOn(v, p, ["D2"]);
    sweepOk(await sweep(at(16 * MIN)), "กวาด");
    const other = await holdOk(SC({ now: at(17 * MIN) }), bs.dep, await ids(bs.dep, ["D2"]));
    const nb = await n1(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "tenantId" = $1`, [tA]);
    taken(await rehold(bs, at(20 * MIN)), "REHOLD");
    eq([await n1(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "tenantId" = $1`, [tA]), (await holdRow(other)).status, (await counters(bs.dep))[2]], [nb, "ACTIVE", 2], "ไม่เขียน"); await binv(bs.dep);
  });
  groupLine("R");

  // ═══════════════ L รับเงินหลังหมดเวลา ═══════════════
  section("L", `รับเงินหลังหมดเวลา (MJ-4 · ORACLE-EDIT a3 19 ธ.ค. 2569): รอบเตียงของฟิกซ์เจอร์ STAND-IN (snapshot ไม่มีผัง) ⇒ NOT_SELLABLE ⇒ คืนเงินอัตโนมัติ · ไม่ throw · สินค้า ACTIVE = ${STAND_IN}`);
  const lateIn = async (b: Bk): Promise<Rec> => ({ unitId: uA, bookingId: b.id, expectedVersion: num((await bkRow(b.id)).version), amountSatang: b.payable, tender: "TRANSFER", reference: `L14 ${hex(4)}`, idempotencyKey: `lt${hex(8)}` });
  const expiredBooking = async (berth: boolean): Promise<Bk & { p: Prod }> => {
    const { v } = await fx(); const p = await mkProd(v, { status: "ACTIVE" }); // STAND-IN(L1.4a1b)
    const b = berth ? await berthBooking(v, p, nextDate(), { cabins: ["S2"], pay: "PAY_NOW" }) : await (async () => { const dep = await mkSeatDep(p, nextDate()); return book(p, dep, { pay: "PAY_NOW" }); })();
    sweepOk(await sweep(at(30 * MIN)), "กวาด"); eq((await bkRow(b.id)).status, "EXPIRED", "การจองหมดเวลา");
    return { ...b, p };
  };
  await st2("L-1", "การจอง HOLD บนรอบเตียงหมดเวลา (STAND-IN: snapshot ไม่มีผัง ⇒ NOT_SELLABLE · ฟื้นจริงอยู่ใน a3 หมวด L) → acceptLatePayment ⇒ ok (ไม่ throw) · outcome REFUND reason NOT_SELLABLE · มีแถว TripMoneyEvent RECEIVED · มีคำขอคืน computed.path LATE_PAYMENT · การจองคง EXPIRED · ไม่มีเตียง HELD/SOLD ของการจอง · ข้อคงที่", async () => {
    const b = await expiredBooking(true); await binv(b.dep, "ก่อนรับเงิน");
    const r = await fsoft(TR?.acceptLatePayment, "acceptLatePayment", OA(), await lateIn(b), { now: at(2 * HOUR) });
    const val = V(r, "acceptLatePayment");
    eq([val.outcome, val.reason], ["REFUND", "NOT_SELLABLE"], "ผลตัดสิน");
    eq(await n1(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "bookingId" = $1 AND kind = 'RECEIVED'`, [b.id]), 1, "RECEIVED");
    eq((await q<Rec>(`SELECT computed FROM "TripRefundRequest" WHERE "bookingId" = $1`, [b.id])).map((x) => R(x.computed).path), ["LATE_PAYMENT"], "คำขอคืน");
    eq([(await bkRow(b.id)).status, (await counters(b.dep)).slice(1, 3)], ["EXPIRED", [0, 0]], "ไม่ฟื้น"); await binv(b.dep, "หลัง");
  });
  await st2("L-2", "ทาง preview (quoteLatePayment) บนรอบเตียง (STAND-IN: snapshot ไม่มีผัง ⇒ NOT_SELLABLE · ฟื้นจริงอยู่ใน a3 หมวด L) ทำนายผลเดียวกัน: predicted REFUND · NOT_SELLABLE", async () => {
    const b = await expiredBooking(true);
    const val = V(await fsoft(TR?.quoteLatePayment, "quoteLatePayment", OA(), { unitId: uA, bookingId: b.id, amountSatang: b.payable }, { now: at(2 * HOUR) }), "quoteLatePayment");
    eq([R(val.predicted).outcome, R(val.predicted).reason], ["REFUND", "NOT_SELLABLE"], "ทำนาย");
  });
  await st("L-3", "ตัวควบคุมบวก: การจองหมดเวลาบนรอบนับที่นั่งของสินค้า ACTIVE เดียวกัน (ที่ว่างพอ) ⇒ REVIVED (ฟื้น) — ข้อ L-1 แยกได้เพราะโหมดเตียงเท่านั้น", async () => {
    const b = await expiredBooking(false);
    const val = V(await fsoft(TR?.acceptLatePayment, "acceptLatePayment", OA(), await lateIn(b), { now: at(2 * HOUR) }), "acceptLatePayment");
    eq(val.outcome, "REVIVED", `ผล ${fmt(val)}`);
  });
  groupLine("L");

  // ═══════════════ G ทางปิด ═══════════════
  section("G", "ทางปิดบนรอบเตียง: แก้การจอง (ย้ายวัน) · ตะกร้านับที่นั่ง · จองทันทีไม่มีเตียง · เอเจนซี่ · ความจุ");
  await st2("G-1", "แก้การจองย้ายวันไปรอบนับที่นั่ง (line.slotId อื่น) ⇒ BERTH_CHANGE_NOT_READY · ทั้งสองรอบไม่เปลี่ยน", async () => {
    const { v, p } = await fx(); const b = await berthBooking(v, p, nextDate(), { cabins: ["S4"] }); const s = await mkSeatDep(p, nextDate()); const fp = await fpUnits(b.dep), s0 = await counters(s);
    failR(await chg(b, p, lineOf(p, s, 2)), "VALIDATION", "ย้ายวัน", "BERTH_CHANGE_NOT_READY");
    eq([await fpUnits(b.dep), await counters(s)], [fp, s0], "ไม่เปลี่ยน"); await binv(b.dep);
  });
  await st("G-2", "ตะกร้า reserveInTx (HOLD · ไม่มีเตียง) บนรอบเตียง ⇒ SLOT_CLOSED · ตัวนับไม่เปลี่ยน", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const c0 = await counters(d);
    const rows = await (trf("capacityRowsOf") as AnyFn)(SC(), { productKind: "TRIP", unitId: uA, productId: p.id, slotId: d, pax: [] });
    const rr = Array.isArray(rows) ? rows : (R(rows).value as unknown[]);
    const r = await inTx((tx) => trf("reserveInTx")(tx, SC(), rr, { op: "HOLD", qtyPublic: 2, qtyAllot: 0 }) as Promise<unknown>);
    ok(r.ok === false && r.code === "SLOT_CLOSED", `reserveInTx ${fmt(r)}`); eq(await counters(d), c0, "ไม่เปลี่ยน");
  });
  await st("G-3", "จองทันที bookTripsNow บนรอบเตียง (ไม่มีเตียง) ⇒ ok:false · ไม่มีการจอง/hold · ตัวนับไม่เปลี่ยน (a1b จะเปลี่ยนเป็น BERTH_REQUIRED — ตรึงแค่ไม่สำเร็จ)", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const c0 = await counters(d); const lines = [lineOf(p, d, 2)];
    let r: Rec;
    try { const qr = await tsoft("quoteTrips", SC(), { lines }, {}); if (qr.ok !== true) throw Object.assign(new Error("quote"), { r: qr }); const qv = R(qr.value); r = await tsoft("bookTripsNow", SC(), { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `n${hex(6)}`, booker: booker(), pay: { method: "PAY_LATER" } }, {}); }
    catch (e) { r = asRec((e as { r?: unknown }).r) ?? { ok: false, code: "QUOTE", e: errMsg(e) }; } // ORACLE-EDIT L1.4a1b r1: คงเหตุของใบเสนอ (details.reason)
    ok(r.ok === false && (!A1B || reasonOf(r) === "BERTH_REQUIRED"), `bookTripsNow ${fmt(r)}`); // ORACLE-EDIT §3.12 (3): a1b ⇒ เหตุ BERTH_REQUIRED
    eq([await counters(d), await n1(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "departureId" = $1`, [d])], [c0, 0], "ไม่เขียน");
  });
  await st("G-4", "เอเจนซี่ agentHoldInTx บนรอบเตียง ⇒ ok:false (SLOT_CLOSED · AGENT ไม่ผ่านทางเตียงใน a1a) · ตัวนับไม่เปลี่ยน", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const c0 = await counters(d); const acc = rid("acc");
    const pols = R(await trf("loadCapacityPolicies")(SC(), { departureIds: [d] })).value; // ไม่ลง ALL (ค่าตั้งมี tenantId โดยชนิด)
    const r = await inTx((tx) => trf("agentHoldInTx")(tx, SC({ ch: "AGENT_PORTAL", actor: { kind: "AGENT", agentAccountId: acc, agentUserId: "agu_qc" } }), { departureId: d, qty: 2, idempotencyKey: key(), policy: { agentAccountId: acc, tierId: null, freeSale: true, requestFirst: false, holdMinutes: 1440, requestHours: 2, maxSeats: 500, releaseDays: 2 } }, pols) as Promise<unknown>);
    ok(r.ok === false, `agentHold ${fmt(r)}`); eq(await counters(d), c0, "ไม่เปลี่ยน");
  });
  groupLine("G");

  // ═══════════════ X พร้อมกัน (ผู้รอล็อกจริง) ═══════════════
  section("X", "สองการเชื่อมต่อจริง: ตัวขวางถือ 1a · ยืนยันผู้รอ (wait_event_type Lock) ก่อนปล่อย · ไม่มี 40P01 · ข้อคงที่");
  /** ผลของการแข่งถือเคบินเดียว: สำเร็จ 1 · ที่เหลือ BERTH_TAKEN (ตัวตัดสินที่ X-3 กลายพันธุ์) */
  const judgeOne = (rs: Rec[], what: string) => {
    for (const r of rs) noDead(r, what);
    const oks = rs.filter((r) => r.ok === true).length, bad = rs.filter((r) => r.ok !== true && r.code !== "BERTH_TAKEN");
    if (oks !== 1 || bad.length) throw new AssertFail(`${what}: สำเร็จ ${oks} (ต้อง 1) · ผลอื่น ${fmt(bad.slice(0, 2))}`);
  };
  await st2("X-1", "#1 50 คำขอ placeHold เหมาเคบิน S1 เดียวกัน (STAFF ทั้ง 50 · ORACLE-EDIT §3.12) ระหว่างตัวขวางถือ 1a (ผู้รอจริง ≥ 5) ⇒ สำเร็จ 1 · ที่เหลือ BERTH_TAKEN · ไม่มี 40P01 · held 2 · ข้อคงที่", async () => {
    const { v } = await fx(); const p = await mkProd(v, { status: "ACTIVE" }); const d = await mkBerthDep(v, p, nextDate()); const want = await ids(d, ["S1"]);
    const b = await lockDep(d); let rs: Rec[] = [];
    try {
      const ps = Array.from({ length: 50 }, () => hold(SC(), d, want)); // ORACLE-EDIT §3.12 (2): STAFF ทั้ง 50 (PUBLIC ถูกปิดช่องทางใน a1b · ตรวจที่ W-7 / l1.4a1b C)
      await mustWait(b, 5); await release(b); rs = await withTimeout(Promise.all(ps), 120_000, "50 คำขอ");
    } finally { await release(b); }
    judgeOne(rs, "X-1"); eq((await counters(d))[2], 2, "held"); await binv(d);
  });
  await st2("X-2", "ตัวควบคุมบวกของ X-1: สองคำขอคนละเคบิน (S2 · S3) ระหว่างตัวขวาง (ผู้รอ 2) ⇒ สำเร็จทั้งคู่ · held 4 · ข้อคงที่ (การปฏิเสธใน X-1 มาจากเตียงชนกันจริง)", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    const b = await lockDep(d); let rs: Rec[] = [];
    try { const ps = [hold(SC(), d, await ids(d, ["S2"])), hold(SC(), d, await ids(d, ["S3"]))]; await mustWait(b, 2); await release(b); rs = await withTimeout(Promise.all(ps), 60_000, "สองเคบิน"); } finally { await release(b); }
    eq(rs.map((r) => r.ok), [true, true], `ผล ${fmt(rs)}`); eq((await counters(d))[2], 4, "held"); await binv(d);
  });
  await st("X-3", "ตัวกลายพันธุ์ของตัวตัดสินขายซ้อน: ผล [ok, ok, BERTH_TAKEN] ⇒ ถูกจับ · [ok, BUSY] ⇒ ถูกจับ · [ok, BERTH_TAKEN] ⇒ ผ่าน", () => {
    const caught = (rs: Rec[]) => { try { judgeOne(rs, "mut"); return false; } catch { return true; } };
    eq([caught([{ ok: true }, { ok: true }, { ok: false, code: "BERTH_TAKEN" }]), caught([{ ok: true }, { ok: false, code: "BUSY" }]), caught([{ ok: true }, { ok: false, code: "BERTH_TAKEN" }])], [true, true, false], "ตัวตัดสิน");
  });
  await st2("X-4", "#5 ยืนยัน ∥ ตัวกวาด hold เดียวกัน (ตัวกวาดเข้าคิวก่อน · ผู้รอ 2): CAS ฝ่ายเดียว — hold EXPIRED + เตียง FREE + convert HOLD_EXPIRED · ไม่มีเตียง HELD ค้าง · ข้อคงที่", async () => {
    const { v, p } = await fx(); const bk0 = await berthBooking(v, p, nextDate(), { cabins: ["D2"] }); const d = bk0.dep; const h = await holdOk(SC(), d, await ids(d, ["D1"]), { bookingId: bk0.id }); // r2: ยืนยันผ่านการจอง
    const b = await lockDep(d); let rc: Rec = {}, rw: Rec = {};
    try {
      const pw = sweep(at(16 * MIN)); await mustWait(b, 1);
      const pc = convertFor(h, bk0.id, at(14 * MIN)); await mustWait(b, 2);
      await release(b); rw = await withTimeout(pw, 60_000, "กวาด"); rc = await withTimeout(pc, 60_000, "convert");
    } finally { await release(b); }
    noDead(rc, "convert"); noDead(rw, "sweep");
    const hs = (await holdRow(h)).status; const us = (await unitsOf(d)).filter((u) => u.cab === "D1").map((u) => u.status);
    ok((hs === "EXPIRED" && rc.ok === false && us.every((s) => s === "FREE")) || (hs === "CONVERTED" && rc.ok === true && us.every((s) => s === "SOLD")), `ผล hold ${hs} · convert ${fmt(rc)} · เตียง ${us}`);
    eq([hs, rc.code], ["EXPIRED", "HOLD_EXPIRED"], "คิว FIFO ตัวกวาดก่อน"); await binv(d);
  });
  await st2("X-5", "#6 คืนซ้ำพร้อมกัน: returnSoldInTx(bookingId) สองธุรกรรมของการจองเดียว (ผู้รอ 2) ⇒ สำเร็จ 1 (คืน 2 เตียง) · อีกฝ่าย STATE_CONFLICT BERTH_NONE_SOLD · sold 0 · ข้อคงที่", async () => {
    const { v, p } = await fx(); const b = await berthBooking(v, p, nextDate(), { cabins: ["D2"] });
    const bl = await lockDep(b.dep); let rs: Rec[] = [];
    try { const ps = [returnInTx(b.dep, 2, b.id), returnInTx(b.dep, 2, b.id)]; await mustWait(bl, 2); await release(bl); rs = await withTimeout(Promise.all(ps), 60_000, "คืนซ้ำ"); } finally { await release(bl); }
    for (const r of rs) noDead(r, "return");
    eq([rs.filter((r) => r.ok === true).length, rs.filter((r) => r.ok === false && r.code === "STATE_CONFLICT" && reasonOf(r) === "BERTH_NONE_SOLD").length], [1, 1], `ผล ${fmt(rs)}`);
    eq((await counters(b.dep))[1], 0, "sold"); await binv(b.dep);
  });
  await st2("X-6", "#6 บันทึกโอนคืน ∥ ร้านยกเลิกรอบ (คำขออนุมัติแล้ว · ผู้รอ 2): คืนเตียงครั้งเดียว · ไม่มีเตียง SOLD ที่การจองไม่ active · ไม่มี 40P01 · ข้อคงที่", async () => {
    const { v, p } = await fx(); const b = await berthBooking(v, p, nextDate(), { cabins: ["D3"], paid: true });
    const ctx = SC({ now: at(2 * HOUR) });
    const rq = V(await tsoft("requestTripRefund", ctx, { bookingId: b.id, expectedVersion: num((await bkRow(b.id)).version), reasonKind: "CUSTOMER", choice: "MONEY", reason: "ลูกค้าขอยกเลิก", idempotencyKey: `r${hex(6)}` }), "request");
    if (rq.status === "QUOTED") V(await tsoft("decideTripRefund", ctx, { requestId: rq.requestId, decision: "APPROVE", idempotencyKey: `d${hex(6)}` }), "decide");
    const conf = await confirmBookingsOf(b.dep), ver = num((await depRow(b.dep)).version);
    const bl = await lockDep(b.dep); let rx: Rec = {}, rc: Rec = {};
    try {
      const px = tsoft("executeTripRefund", ctx, { requestId: rq.requestId, idempotencyKey: `x${hex(6)}` }); await mustWait(bl, 1);
      const pc = fsoft(TR?.cancelDepartureWithBookings, "cancelDepartureWithBookings", OA(), { unitId: uA, departureId: b.dep, expectedVersion: ver, kind: "EXTERNAL", reason: "พายุเข้า แข่งกับโอนคืน", confirmBookings: conf, idempotencyKey: `cd${hex(6)}` }, { now: at(2 * HOUR) });
      await mustWait(bl, 2); await release(bl); rx = await withTimeout(px, 60_000, "execute"); rc = await withTimeout(pc, 60_000, "cancel");
    } finally { await release(bl); }
    noDead(rx, "execute"); noDead(rc, "cancel"); INFO.push(`X-6: execute ${String(rx.ok)}/${String(rx.code ?? "")} · cancel ${String(rc.ok)}/${String(rc.code ?? "")}`);
    eq(await n1(`SELECT count(*)::int AS n FROM "TripUnit" u JOIN "TripHold" h ON h.id = u."holdId" JOIN "TripBooking" bk ON bk.id = h."bookingId" WHERE u."departureId" = $1 AND u.status = 'SOLD' AND bk.status <> ALL($2::text[])`, [b.dep, ACTIVE_BK]), 0, "SOLD ไร้การจอง active");
    if (rx.ok === true) eq((await counters(b.dep))[1], 0, "คืนแล้ว sold 0"); await binv(b.dep);
  });
  await st2("X-7", "#7 ถือ ∥ retireVersion เปิดเตียงคืน (สองลำดับ): รอบตรึงบน v1 · F1/x ถูกปิด (PINNED) · (ก) เลิกใช้ก่อน ⇒ เปิด F1/x แล้วถือ F1+x สำเร็จ · (ข) ถือก่อน ⇒ BERTH_TAKEN แล้วเปิดคืน · ทุกลำดับข้อคงที่ (I-2)", async () => {
    for (const order of ["retireFirst", "holdFirst"] as const) {
      const v = await mkVes(`X7${order === "retireFirst" ? "R" : "H"}`, { muts: [{ op: "add", cabin: "F1", code: "y", kind: "EXTRA" }] }); const p = await mkProd(v); const d = await mkBerthDep(v, p, nextDate());
      const h0 = await holdOk(SC(), d, await ids(d, ["F1"])); // ทำให้ F1 กระทบ ⇒ ตรึง
      const pv = okR(await preview(v2of(v)), "previewImpact");
      okR(await publishV(v2of(v), { pin: [d], token: String(pv.impactToken) }), "เผยแพร่+ตรึง");
      const x = (await unitsOf(d)).find((u) => u.kind === "EXTRA");
      eq(x?.status, "BLOCKED", `${order}: F1/x ถูกปิด`); await binv(d, `${order} หลังตรึง`);
      V(await tsoft("releaseHold", SC(), { holdId: h0, reason: "ปล่อยก่อนแข่ง" }), "ปล่อย");
      const want = await ids(d, ["F1"], { extra: true });
      const bl = await lockDep(d); let rh: Rec = {}, rr: Rec = {};
      try {
        if (order === "retireFirst") { const pr = retireV(v2of(v)); await mustWait(bl, 1); const ph = hold(SC(), d, want); await mustWait(bl, 2); await release(bl); rr = await withTimeout(pr, 60_000, "retire"); rh = await withTimeout(ph, 60_000, "hold"); }
        else { const ph = hold(SC(), d, want); await mustWait(bl, 1); const pr = retireV(v2of(v)); await mustWait(bl, 2); await release(bl); rh = await withTimeout(ph, 60_000, "hold"); rr = await withTimeout(pr, 60_000, "retire"); }
      } finally { await release(bl); }
      noDead(rh, "hold"); noDead(rr, "retire"); okR(rr, `${order}: retire`);
      if (order === "retireFirst") okR(rh, "ถือหลังเปิดคืน"); else taken(rh, "ถือก่อนเปิดคืน");
      eq((await unitsOf(d)).find((u) => u.kind === "EXTRA")?.status, order === "retireFirst" ? "HELD" : "FREE", `${order}: F1/x`); await binv(d, order);
    }
  });
  await st2("X-8", "#8 ตัวกวาด (การจอง HOLD ถือ S3) ∥ เผยแพร่ v2 ที่ลบ S3/บน (ตัวกวาดเข้าคิวก่อน · ผู้รอ 2) ⇒ การจอง EXPIRED · เผยแพร่ ok ย้ายรอบไป v2 (ไม่ BUSY/INTEGRITY · B-1) · ข้อคงที่บน v2", async () => {
    const v = await mkVes("X8", { muts: [{ op: "rm", path: "S3/บน" }] }); const p = await mkProd(v); const b = await berthBooking(v, p, nextDate(), { cabins: ["S3"], pay: "PAY_NOW" });
    const bl = await lockDep(b.dep); let rw: Rec = {}, rp: Rec = {};
    try { const pw = sweep(at(30 * MIN)); await mustWait(bl, 1); const pp = publishV(v2of(v)); await mustWait(bl, 2); await release(bl); rw = await withTimeout(pw, 60_000, "sweep"); rp = await withTimeout(pp, 60_000, "publish"); } finally { await release(bl); }
    noDead(rw, "sweep"); noDead(rp, "publish");
    eq((await bkRow(b.id)).status, "EXPIRED", "การจอง"); okR(rp, "publish"); ok(strs(rp.repointed).includes(b.dep), `repointed ${fmt(rp)}`);
    eq((await depRow(b.dep)).v, v2of(v), "ชี้ v2"); await binv(b.dep);
  });
  await st2("X-9", "#9 r1 REHOLD ∥ อีกคนถือ D4 — ลำดับ 'อีกคนก่อน' (กำหนดได้: ธุรกรรม FAIL ของ confirm รอ 1a ก่อน · อีกคนรอถัดไป · ผู้รอ 2) ⇒ อีกคนได้ D4 · REHOLD ⇒ BERTH_TAKEN ไม่ได้เตียงอื่น · ไม่มีการจองใหม่ · held 2 · ข้อคงที่", async () => {
    const { v, p } = await fx(); const bs = await basketOn(v, p, ["D4"]); sweepOk(await sweep(at(16 * MIN)), "กวาด"); const d4 = await ids(bs.dep, ["D4"]);
    const nb = await n1(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "tenantId" = $1`, [tA]);
    const bl = await lockDep(bs.dep); let rr: Rec = {}, ro: Rec = {};
    try { const pr = rehold(bs, at(20 * MIN)); await mustWait(bl, 1); const po = hold(SC({ now: at(20 * MIN) }), bs.dep, d4); await mustWait(bl, 2); await release(bl); rr = await withTimeout(pr, 60_000, "rehold"); ro = await withTimeout(po, 60_000, "hold"); } finally { await release(bl); }
    noDead(rr, "rehold"); noDead(ro, "hold"); okR(ro, "อีกคน"); taken(rr, "REHOLD แพ้");
    eq([await n1(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "tenantId" = $1`, [tA]), (await counters(bs.dep)).slice(1, 3), (await unitsOf(bs.dep)).filter((u) => u.status !== "FREE").map((u) => u.cab)], [nb, [0, 2], ["D4", "D4"]], "เตียงเดิมเท่านั้น"); await binv(bs.dep);
  });
  await st2("X-13", "#9 r1 (ก) REHOLD ∥ อีกคนถือ D4 — ลำดับ 'REHOLD ก่อน' (ตัวขวางถือแถวเตียง D4 · REHOLD ถือ 1a แล้วรอ 1c · อีกคนรอ 1a ต่อ REHOLD · ผู้รอทั้งสาย 2) ⇒ REHOLD CONFIRMED ด้วยเตียงเดิม · อีกคน BERTH_TAKEN · ไม่ขายซ้อน · ไม่มีเตียงค้าง · ข้อคงที่", async () => {
    const { v, p } = await fx(); const bs = await basketOn(v, p, ["D4"]); sweepOk(await sweep(at(16 * MIN)), "กวาด"); const d4 = await ids(bs.dep, ["D4"]);
    const bl = await blocker(`SELECT id FROM "TripUnit" WHERE id = ANY($1::text[]) ORDER BY "sortKey", id FOR UPDATE`, [d4]); let rr: Rec = {}, ro: Rec = {};
    try { const pr = rehold(bs, at(20 * MIN)); await mustWait(bl, 1); const po = hold(SC({ now: at(20 * MIN) }), bs.dep, d4); await mustWait(bl, 2); await release(bl); rr = await withTimeout(pr, 60_000, "rehold"); ro = await withTimeout(po, 60_000, "hold"); } finally { await release(bl); }
    noDead(rr, "rehold"); noDead(ro, "hold");
    const ref = asArr(okR(rr, "REHOLD").value)[0] ?? {}; taken(ro, "อีกคนแพ้");
    eq([ref.status, (await counters(bs.dep)).slice(1, 3), sorted((await unitsOf(bs.dep)).filter((u) => u.status === "SOLD").map((u) => u.id))], ["CONFIRMED", [2, 0], sorted(d4)], "REHOLD ได้เตียงเดิม"); await binv(bs.dep);
  });
  await st2("X-14", "#9 r1 (ก) REHOLD ตะกร้าหลายรอบไขว้กัน: ตะกร้า A [รอบ1 S1, รอบ2 S1] ∥ ตะกร้า B [รอบ2 S2, รอบ1 S2] (hold หมดเวลายังไม่กวาด · ตัวขวางถือ 1a ของรอบ id น้อย · ผู้รอ 2) ⇒ ทั้งสอง CONFIRMED · ไม่มี 40P01 · ข้อคงที่ทั้งสองรอบ", async () => {
    const { v, p } = await fx(); const s1 = A1B ? await mkBerthDep(v, p, nextDate()) : await mkSeatDep(p, nextDate()), s2 = A1B ? await mkBerthDep(v, p, nextDate()) : await mkSeatDep(p, nextDate()); const ctx = SC();
    const mk = async (deps: string[], cab = "") => { const lines = A1B ? await Promise.all(deps.map((d) => berthLine(p, d, [cab]))) : deps.map((d) => lineOf(p, d, 2)); const qv = await quote(ctx, lines); const h = V(await tsoft("holdTrips", ctx, { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `h${hex(6)}` }, {}), "holdTrips"); return { basketId: String(h.basketId), holdIds: strs(h.holdIds), dep: deps[0] ?? "", lines }; };
    const A = await mk([s1, s2], "S1"), B = await mk([s2, s1], "S2");
    if (!A1B) await standIn(s1, v, [{ holdId: A.holdIds[0] ?? "", cabins: ["S1"], status: "HELD" }, { holdId: B.holdIds[1] ?? "", cabins: ["S2"], status: "HELD" }]);
    if (!A1B) await standIn(s2, v, [{ holdId: A.holdIds[1] ?? "", cabins: ["S1"], status: "HELD" }, { holdId: B.holdIds[0] ?? "", cabins: ["S2"], status: "HELD" }]);
    await binv(s1, "ก่อน"); await binv(s2, "ก่อน");
    const first = [s1, s2].sort()[0] ?? s1;
    const bl = await lockDep(first); let ra: Rec = {}, rb: Rec = {};
    try { const pa = rehold(A, at(20 * MIN)); await mustWait(bl, 1); const pb = rehold(B, at(20 * MIN)); await mustWait(bl, 2); await release(bl); ra = await withTimeout(pa, 90_000, "A"); rb = await withTimeout(pb, 90_000, "B"); } finally { await release(bl); }
    noDead(ra, "A"); noDead(rb, "B"); okR(ra, "A"); okR(rb, "B");
    for (const d of [s1, s2]) { eq((await counters(d)).slice(1, 3), [4, 0], `ตัวนับ ${d.slice(-6)}`); await binv(d); }
  });
  await st2("X-15", "r1 ตรึง/เผยแพร่ผังระหว่างถือแบบแข่งจริง (v2 เพิ่มเตียงเสริมใน S1 · ผู้รอ 2) · (ก) เผยแพร่ก่อน ⇒ รอบย้ายไป v2 แล้วถือ S1 (id เดิม) สำเร็จ · (ข) ถือก่อน ⇒ เผยแพร่ด้วยรหัสผลกระทบเก่า ⇒ ok:false (IMPACT_CHANGED/UNRESOLVED) รอบคง v1 · ทุกลำดับข้อคงที่", async () => {
    for (const order of ["publishFirst", "holdFirst"] as const) {
      const v = await mkVes(`X15${order === "publishFirst" ? "P" : "H"}`, { muts: [{ op: "add", cabin: "S1", code: "x", kind: "EXTRA" }] }); const p = await mkProd(v); const d = await mkBerthDep(v, p, nextDate()); const s1 = await ids(d, ["S1"]);
      const tok = String(okR(await preview(v2of(v)), "previewImpact").impactToken);
      const bl = await lockDep(d); let rp: Rec = {}, rh: Rec = {};
      try {
        if (order === "publishFirst") { const pp = publishV(v2of(v)); await mustWait(bl, 1); const ph = hold(SC(), d, s1); await mustWait(bl, 2); await release(bl); rp = await withTimeout(pp, 60_000, "publish"); rh = await withTimeout(ph, 60_000, "hold"); }
        else { const ph = hold(SC(), d, s1); await mustWait(bl, 1); const pp = publishV(v2of(v), { pin: [d], token: tok }); await mustWait(bl, 2); await release(bl); rh = await withTimeout(ph, 60_000, "hold"); rp = await withTimeout(pp, 60_000, "publish"); }
      } finally { await release(bl); }
      noDead(rp, "publish"); noDead(rh, "hold"); okR(rh, `${order}: ถือ`);
      if (order === "publishFirst") { okR(rp, "เผยแพร่"); eq((await depRow(d)).v, v2of(v), "ชี้ v2"); }
      else { failR(rp, ["IMPACT_CHANGED", "IMPACT_UNRESOLVED"], "เผยแพร่ด้วยรหัสเก่า"); eq((await depRow(d)).v, v.v1.versionId, "คง v1"); }
      eq(sorted((await unitsOf(d)).filter((u) => u.status === "HELD").map((u) => u.id)), sorted(s1), `${order}: เตียง HELD = id เดิม`); await binv(d, order);
    }
  });
  await st2("X-16", "r1 ลำดับล็อกหลัก 1.4: ขณะ placeHold เตียงรอ 1a (ตัวขวางถือแถวรอบ · ผู้รอ 1) แถวเตียงของเคบินที่ขอยังไม่ถูกล็อก (FOR UPDATE NOWAIT จากอีกการเชื่อมต่อได้) — 1c หลัง 1a เสมอ · ปล่อยแล้วถือสำเร็จ · ข้อคงที่", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const s1 = await ids(d, ["S1"]);
    const bl = await lockDep(d); let rh: Rec = {}; let probe = "";
    try {
      const ph = hold(SC(), d, s1); await mustWait(bl, 1);
      const c = await newClient();
      try { await c.query("BEGIN"); await c.query(`SELECT id FROM "TripUnit" WHERE id = ANY($1::text[]) FOR UPDATE NOWAIT`, [s1]); probe = "FREE"; } catch (e) { probe = pgCode(e) === "55P03" ? "LOCKED" : `ERR ${errMsg(e).slice(0, 60)}`; } finally { await c.query("ROLLBACK").catch(() => undefined); await c.end().catch(() => undefined); }
      await release(bl); rh = await withTimeout(ph, 60_000, "hold");
    } finally { await release(bl); }
    eq(probe, "FREE", "แถวเตียงถูกล็อกก่อน 1a"); okR(rh, "ถือ"); await binv(d);
  });
  await st2("X-10", "#10 ต่ออายุ SHOP_CONFIRM ∥ ตัวกวาด ชิดเวลาหมด (สองลำดับ · ผู้รอ 2): ตัวกวาดก่อน ⇒ EXPIRED + ต่ออายุ HOLD_EXPIRED + เตียง FREE · ต่ออายุก่อน ⇒ ตัวกวาดไม่แตะ + เตียง HELD · ข้อคงที่", async () => {
    const { v, p } = await fx();
    for (const order of ["sweepFirst", "extendFirst"] as const) {
      const d = await mkBerthDep(v, p, nextDate()); const h = await holdOk(SC(), d, await ids(d, ["S5"]), { purpose: "SHOP_CONFIRM" });
      const E = new Date(String((await holdRow(h)).expiresAt)).getTime();
      const bl = await lockDep(d); let rs: Rec = {}, re: Rec = {};
      try {
        const runS = () => sweep(new Date(E + 1_000)), runE = () => tsoft("extendHold", SC({ now: new Date(E - 1_000) }), { holdId: h });
        const first = order === "sweepFirst" ? runS() : runE(); await mustWait(bl, 1); const second = order === "sweepFirst" ? runE() : runS(); await mustWait(bl, 2); await release(bl);
        const a = await withTimeout(first, 60_000, "first"), b2 = await withTimeout(second, 60_000, "second");
        [rs, re] = order === "sweepFirst" ? [a, b2] : [b2, a];
      } finally { await release(bl); }
      noDead(rs, "sweep"); noDead(re, "extend");
      if (order === "sweepFirst") { failR(re, "HOLD_EXPIRED", "ต่ออายุหลังหมด"); eq([(await holdRow(h)).status, (await unitsOf(d)).filter((u) => u.cab === "S5").map((u) => u.status)], ["EXPIRED", ["FREE", "FREE"]], "ตัวกวาดก่อน"); }
      else { okR(re, "ต่ออายุ"); eq([(await holdRow(h)).status, (await unitsOf(d)).filter((u) => u.cab === "S5").map((u) => u.status)], ["ACTIVE", ["HELD", "HELD"]], "ต่ออายุก่อน"); }
      await binv(d, order);
    }
  });
  await st2("X-11", "#11 ยืนยัน ∥ repointDepartures ที่ย้ายแถว HELD (รอบชี้ v1 ทั้งที่ v2 มีผลแล้ว · v2 เพิ่มเคบิน S9 ไม่แตะ S1 · ผู้รอ 2) ⇒ ยืนยันสำเร็จด้วยเตียง id เดิม · รอบชี้ v2 · ข้อคงที่บนผังใหม่", async () => {
    const v = await mkVes("X11", { muts: [{ op: "addCabin", code: "S9", berths: BUNK }], pub2: true }); const p = await mkProd(v);
    const bk0 = await berthBooking(v, p, nextDate(), { cabins: ["D1"] }); const d = bk0.dep; const want = await ids(d, ["S1"]); const h = await holdOk(SC(), d, want, { bookingId: bk0.id }); // r2: รอบชี้ v1 (STAND-IN) · ยืนยันผ่านการจอง
    const bl = await lockDep(d); let rc: Rec = {}, rp: Rec = {};
    try {
      const pc = convertFor(h, bk0.id); await mustWait(bl, 1);
      const pp = fsoft(DPL?.repointDepartures, "repointDepartures", OA(), { unitId: uA, vesselId: v.vessel, departureIds: [d] }); await mustWait(bl, 2);
      await release(bl); rc = await withTimeout(pc, 60_000, "convert"); rp = await withTimeout(pp, 60_000, "repoint");
    } finally { await release(bl); }
    noDead(rc, "convert"); noDead(rp, "repoint"); okR(rc, "convert"); okR(rp, "repoint");
    eq([(await depRow(d)).v, (await unitsOf(d)).filter((u) => want.includes(u.id)).map((u) => u.status)], [v2of(v), want.map(() => "SOLD")], "ผล"); await binv(d);
  });
  await st2("X-12", "X5 ตรึงรอบระหว่างถือ (ลำดับ): ถือ S1 → เผยแพร่ v2 ที่เพิ่มเตียงใน S1 พร้อมตรึงรอบ ⇒ เตียง HELD ไม่ถูกแตะ (id/holdId เดิม) · รอบคง v1 · ยืนยันได้ · ข้อคงที่", async () => {
    const v = await mkVes("X12", { muts: [{ op: "add", cabin: "S1", code: "x", kind: "EXTRA" }] }); const p = await mkProd(v); const bk0 = await berthBooking(v, p, nextDate(), { cabins: ["D1"] }); const d = bk0.dep;
    const want = await ids(d, ["S1"]); const h = await holdOk(SC(), d, want, { bookingId: bk0.id }); // r2: ยืนยันผ่านการจอง
    const pv = okR(await preview(v2of(v)), "previewImpact"); okR(await publishV(v2of(v), { pin: [d], token: String(pv.impactToken) }), "เผยแพร่+ตรึง");
    eq([(await depRow(d)).v, (await unitsOf(d)).filter((u) => want.includes(u.id)).map((u) => [u.status, u.holdId])], [v.v1.versionId, want.map(() => ["HELD", h])], "HELD ไม่ถูกแตะ"); await binv(d, "หลังตรึง");
    okR(await convertFor(h, bk0.id), "ยืนยันผ่านการจอง"); await binv(d, "หลังยืนยัน");
  });
  groupLine("X");

  // ═══════════════ P เผยแพร่ผัง/เปิดคืนหลังการจองหมดเวลา/ยกเลิก (B-1) ═══════════════
  section("P", "B-1: การจองหมดเวลา/ยกเลิกแล้ว ⇒ previewImpact ไม่มี INTEGRITY · เผยแพร่/ลบเตียง/เปิดคืนทำได้ (ไม่ BUSY)");
  await st2("P-1", "การจอง HOLD ถือ S3 → ตัวกวาด (EXPIRED) → previewImpact v2 (ลบ S3/บน) ⇒ REPOINT ไม่มี reason · เผยแพร่ ⇒ ok รอบถูกย้าย · ข้อคงที่บน v2", async () => {
    const v = await mkVes("P1", { muts: [{ op: "rm", path: "S3/บน" }] }); const p = await mkProd(v); const b = await berthBooking(v, p, nextDate(), { cabins: ["S3"], pay: "PAY_NOW" });
    sweepOk(await sweep(at(30 * MIN)), "กวาด"); eq((await bkRow(b.id)).status, "EXPIRED", "การจอง");
    const e = depImpact(okR(await preview(v2of(v)), "previewImpact"), b.dep); eq([e.action, e.reason ?? null], ["REPOINT", null], "preview");
    const r = okR(await publishV(v2of(v)), "publish"); ok(strs(r.repointed).includes(b.dep), `repointed ${fmt(r)}`); await binv(b.dep);
  });
  await st2("P-2", "การจอง HOLD ถือ S2 → ยกเลิก (cancelTripBooking) → เผยแพร่ v2 (ลบ S2/ล่าง) ⇒ ok ไม่ BUSY · ข้อคงที่บน v2", async () => {
    const v = await mkVes("P2", { muts: [{ op: "rm", path: "S2/ล่าง" }] }); const p = await mkProd(v); const b = await berthBooking(v, p, nextDate(), { cabins: ["S2"], pay: "PAY_NOW" });
    okR(await tsoft("cancelTripBooking", SC({ now: at(5 * MIN) }), { bookingId: b.id, mode: "EXECUTE", reason: "ลูกค้ายกเลิก", idempotencyKey: `cx${hex(6)}` }, {}), "cancel");
    const r = okR(await publishV(v2of(v)), "publish"); ok(strs(r.repointed).includes(b.dep), `repointed ${fmt(r)}`); await binv(b.dep);
  });
  await st2("P-3", "เปิดคืนหลังหมดเวลา: การจอง HOLD ถือ F1+x (3 เตียง) → กวาด → ร้านถือ F1 หลัก → เผยแพร่ v2 (เพิ่มเตียงใน F1) ตรึงรอบ ⇒ F1/x BLOCKED ไม่มี id ค้าง (I-2) → retireVersion ⇒ ok · reopened มี F1/x · ข้อคงที่", async () => {
    const v = await mkVes("P3", { muts: [{ op: "add", cabin: "F1", code: "y", kind: "EXTRA" }] }); const p = await mkProd(v); const b = await berthBooking(v, p, nextDate(), { cabins: ["F1"], extra: true, pay: "PAY_NOW" });
    sweepOk(await sweep(at(30 * MIN)), "กวาด"); await holdOk(SC({ now: at(31 * MIN) }), b.dep, await ids(b.dep, ["F1"]));
    const pv = okR(await preview(v2of(v)), "previewImpact"); okR(await publishV(v2of(v), { pin: [b.dep], token: String(pv.impactToken) }), "เผยแพร่+ตรึง");
    const x = (await unitsOf(b.dep)).find((u) => u.kind === "EXTRA"); eq([x?.status, x?.holdId, x?.bookingItemId], ["BLOCKED", null, null], "F1/x"); await binv(b.dep, "หลังตรึง");
    const r = okR(await retireV(v2of(v)), "retire");
    ok(asArr(r.reopened).some((e) => strs(e.unitIds).includes(String(x?.id))), `reopened ${fmt(r.reopened)}`); await binv(b.dep, "หลังเปิดคืน");
  });
  groupLine("P");

  // ═══════════════ T แยกร้าน/รอบ ═══════════════
  section("T", "แยกร้าน/รอบ: เตียง/การจอง/hold ของที่อื่นใช้ไม่ได้");
  await st2("T-1", "ร้าน B ส่งเตียงของรอบร้าน A ⇒ NOT_FOUND · ร้าน A ส่งรอบร้าน B ⇒ NOT_FOUND · ไม่มีอะไรเปลี่ยน", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate());
    const vb = await mkVes("TB", { t: tB, u: uB }); const pb = await mkProd(vb); const db2 = await mkBerthDep(vb, pb, nextDate());
    const fa = await fpUnits(d), fb = await fpUnits(db2);
    failR(await hold(SCB(), db2, await ids(d, ["D1"])), "NOT_FOUND", "B ใช้เตียง A");
    failR(await hold(SC(), db2, await ids(db2, ["D1"])), "NOT_FOUND", "A ใช้รอบ B");
    eq([await fpUnits(d), await fpUnits(db2)], [fa, fb], "ไม่เปลี่ยน");
  });
  await st2("T-2", "returnSoldInTx ด้วย bookingId ของการจองบนรอบอื่น ⇒ STATE_CONFLICT BERTH_NONE_SOLD · ทั้งสองรอบไม่เปลี่ยน", async () => {
    const { v, p } = await fx(); const a = await berthBooking(v, p, nextDate(), { cabins: ["D1"] }), b = await berthBooking(v, p, nextDate(), { cabins: ["D2"] });
    const fa = await fpUnits(a.dep), fb = await fpUnits(b.dep);
    failR(await returnInTx(a.dep, 2, b.id), "STATE_CONFLICT", "การจองรอบอื่น", "BERTH_NONE_SOLD");
    eq([await fpUnits(a.dep), await fpUnits(b.dep)], [fa, fb], "ไม่เปลี่ยน"); await binv(a.dep); await binv(b.dep);
  });
  await st2("T-3", "ร้าน B ปล่อย/ยืนยัน hold เตียงของร้าน A ⇒ HOLD_NOT_FOUND · hold/เตียงไม่เปลี่ยน", async () => {
    const { v, p } = await fx(); const d = await mkBerthDep(v, p, nextDate()); const h = await holdOk(SC(), d, await ids(d, ["D3"])); const fp = await fpUnits(d);
    failR(await tsoft("releaseHold", SCB(), { holdId: h, reason: "ข้ามร้าน" }), "HOLD_NOT_FOUND", "ปล่อยข้ามร้าน");
    failR(await tsoft("convertHold", SCB(), { holdId: h }), "HOLD_NOT_FOUND", "ยืนยันข้ามร้าน");
    eq([(await holdRow(h)).status, await fpUnits(d)], ["ACTIVE", fp], "ไม่เปลี่ยน"); await binv(d);
  });
  groupLine("T");

  // ═══════════════ N ทางทัวร์เดิม ═══════════════
  section("N", "รอบนับที่นั่ง (deckPlanVersionId NULL) = ทางเดิมทุกบิต: จำนวน SQL · requestHash · ผล");
  // จำนวน SQL ทางสำเร็จก่อนใบนี้ (วัดบน 39632db39 · ไม่มีโค้ด a1a): ค่า −1 = ยังไม่ตรึง (บันทึกใน INFO)
  const PIN_SQL: Record<string, number> = { placeHold: 17, convertHold: 7, moveSold: 17, releaseHold: 15, returnSold: 11, extendHold: 11 };
  await st("N-1", "จำนวน SQL ทางสำเร็จบนรอบนับที่นั่ง: placeHold · convertHold · moveSold (N-5 ของ L1.3) · releaseHold · returnSold · extendHold เท่าก่อนใบ · ไม่มีคำสั่งอ่าน deckPlanVersionId เพิ่ม (นอก UPDATE)", async () => {
    const { p } = await fx(); const d = await mkSeatDep(p, nextDate()), src = await mkSeatDep(p, nextDate(), { sold: 4 });
    await tsoft("placeHold", SC(), { departureId: d, qty: 1, idempotencyKey: key() }); // อุ่นแคชค่าตั้ง
    const measure = async (f: () => Promise<Rec>) => { sqlLog.length = 0; logging = true; let r: Rec; try { r = await f(); } finally { logging = false; } return { n: sqlLog.length, extra: sqlLog.filter((x) => /deckPlanVersionId/.test(x) && !/^\s*UPDATE/i.test(x)).length, r }; };
    const m: Record<string, { n: number; extra: number; r: Rec }> = {};
    m.placeHold = await measure(() => tsoft("placeHold", SC(), { departureId: d, qty: 1, idempotencyKey: key() }));
    m.convertHold = await measure(() => tsoft("convertHold", SC(), { holdId: String(R(m.placeHold?.r.value).holdId) }));
    m.moveSold = await measure(() => tsoft("moveSold", SC(), { fromDepartureId: src, toDepartureId: d, qty: 1 }));
    const h2 = String(V(await tsoft("placeHold", SC(), { departureId: d, qty: 1, idempotencyKey: key() }), "ถือ").holdId);
    m.releaseHold = await measure(() => tsoft("releaseHold", SC(), { holdId: h2, reason: "วัดจำนวน SQL" }));
    m.returnSold = await measure(() => tsoft("returnSold", SC(), { departureId: src, qty: 1 }));
    const h3 = String(V(await tsoft("placeHold", SC(), { departureId: d, qty: 1, purpose: "SHOP_CONFIRM", idempotencyKey: key() }), "ถือ").holdId);
    m.extendHold = await measure(() => tsoft("extendHold", SC({ now: at(HOUR) }), { holdId: h3 }));
    INFO.push(`N-1: SQL ${Object.entries(m).map(([k, x]) => `${k} ${x.n}`).join(" · ")}`);
    for (const [k, x] of Object.entries(m)) { eq([x.r.ok, x.extra], [true, 0], `${k}: ผล/คำสั่งอ่าน deckPlanVersionId`); if ((PIN_SQL[k] ?? -1) >= 0) eq(x.n, PIN_SQL[k], `${k}: จำนวน SQL`); }
  });
  await st("N-2", "requestHash ของ placeHold รอบนับที่นั่ง = holdRequestHash({departureId, qty, purpose, bookingId:null, basketId:null}) ทุกไบต์ (ไม่มีคีย์ unitIds · MJ-3(6))", async () => {
    const { p } = await fx(); const d = await mkSeatDep(p, nextDate());
    const h = String(V(await tsoft("placeHold", SC(), { departureId: d, qty: 2, idempotencyKey: key() }), "ถือ").holdId);
    const f = CAP?.holdRequestHash; if (typeof f !== "function") throw new AssertFail("ไม่มี holdRequestHash");
    eq((await holdRow(h)).requestHash, (f as AnyFn)({ departureId: d, qty: 2, purpose: "PAYMENT", bookingId: null, basketId: null }), "requestHash");
  });
  await st2("N-3", "returnSoldInTx บนรอบนับที่นั่งพร้อม bookingId ⇒ คืนตาม qty เดิม (bookingId ไม่มีผลกับทางทัวร์) · sold 5 → 3", async () => {
    const { p } = await fx(); const s = await mkSeatDep(p, nextDate(), { sold: 5 });
    okR(await returnInTx(s, 2, rid("bk")), "returnSoldInTx"); eq((await counters(s))[1], 3, "sold");
  });
  await st("N-4", "ทางทัวร์ผลเดิม: placeHold 3 ⇒ held 3 · ตัวกวาด ⇒ held 0 · ย้าย seat→seat · คืน 1 ⇒ ตัวนับตรง Σ hold ACTIVE", async () => {
    const { p } = await fx(); const s = await mkSeatDep(p, nextDate(), { sold: 2 }), t = await mkSeatDep(p, nextDate());
    const h = String(V(await tsoft("placeHold", SC(), { departureId: s, qty: 3, idempotencyKey: key() }), "ถือ").holdId); eq((await counters(s))[2], 3, "held");
    sweepOk(await sweep(at(30 * MIN)), "กวาด"); eq([(await holdRow(h)).status, (await counters(s))[2]], ["EXPIRED", 0], "กวาด");
    okR(await tsoft("moveSold", SC(), { fromDepartureId: s, toDepartureId: t, qty: 1 }), "ย้าย"); okR(await tsoft("returnSold", SC(), { departureId: t, qty: 1 }), "คืน");
    eq([(await counters(s))[1], (await counters(t))[1]], [1, 0], "sold");
  });
  groupLine("N");

  // ═══════════════ E ปิดท้าย ═══════════════
  section("E", "ปิดท้าย: ไม่มี 40P01 · เครือข่าย · ผลไม่รั่ว · ลบร้านชั่วคราว");
  await st("E-1", "[net] ไม่มีการยิงเครือข่ายออก · ไม่มี 40P01 ในกลุ่ม X", () => { eq([NET, DEAD], [[], []], "กับดัก/40P01"); });
  await st("E-2", "ผลของบริการที่ชุดนี้เรียกไม่มีข้อความดิบของฐาน/ชื่อ constraint/tenantId", () => {
    const pats = [new RegExp(`${tA}|${tB}`), /violates|duplicate key|SQLSTATE|relation "/i, /[A-Za-z]_(key|fkey|check|pkey)\b/];
    const bad: string[] = []; for (const [n, r] of ALL) { const s = JSON.stringify(r); for (const re of pats) if (re.test(s)) { bad.push(`${n}:${re.source.slice(0, 16)}`); break; } }
    eq([...new Set(bad)].slice(0, 6), [], "รั่ว");
  });
  await st("E-3", "[db] ลบร้านชั่วคราว (ทางหนี GUC) ⇒ ไม่เหลือร้าน/Vessel*/TripUnit/TripDeparture/ผู้ใช้ของชุด", async () => {
    const tids = [...tenantIds]; await cleanupTenants(tids); await cleanupGlobal();
    eq(await n1(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]), 0, "ร้านค้าง");
    if (DBOK) for (const t of ["Vessel", "VesselBerth", "TripUnit", "TripDeparture", "TripHold", "TripBooking"]) eq(await n1(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]), 0, `${t} ค้าง`);
    eq(await n1(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]), 0, "ผู้ใช้ค้าง");
    tenantIds.length = 0;
  });
  groupLine("E");

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : 0;
} catch (e) {
  record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { if (tenantIds.length) await cleanupTenants(tenantIds); await cleanupGlobal(); } catch (e) { console.log(`  ⚠️ ลบร้านชั่วคราว: ${errMsg(e)}`); }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await qcPrisma.$disconnect().catch(() => undefined);
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
if (INFO.length) console.log(`\nข้อมูล:\n${INFO.map((x) => `  · ${x}`).join("\n")}`);
console.log(`\n===== QC TRIPS L1.4 a1a · แกนตัวนับเตียง =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
