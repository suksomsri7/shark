// QC — TRIPS L1.3 รอบ a1 · ผูกสินค้า Liveaboard กับเรือ (setProductVessel) · สร้างรอบ (รอบเดียว + กฎซ้ำ) พร้อม TripUnit ทุกเตียง (unitsForVersion) · จองเรือเป็นทรัพยากร
//   · ด่านโหมดเตียง (BERTH_MODE) ในทางเพิ่มที่นั่ง/รายการรอ/โควตา · กัน setDepartureCapacity · ห้ามเผยแพร่สินค้าที่ผูกเรือ — ไม่รวมราคา (a2)
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนมีโค้ด) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// ที่มา: ledger/trips-briefs/L1.3.md §2 §4 §6 + "มติผู้คุม รอบ 1" (ชนะเนื้อใบ: M1 M5 m1–m9 · OQ1–OQ4) · รายการผู้ตรวจ "ให้ผู้เขียนข้อสอบครอบเพิ่ม" ข้อ 1 4 5 6 7 9 (ตามข้อความผู้คุม 11 ธ.ค.)
// กลุ่ม: PC ตัวควบคุม (เขียวตั้งแต่ก่อนสร้าง) · V ผูกเรือ · C สร้างรอบเดี่ยว · R กฎซ้ำ · K ด่านโหมดเตียง (G1–G4) · X พร้อมกัน (สองการเชื่อมต่อจริง + ตัวขวาง) · L L1.2 เห็นรอบที่สร้าง
//        T แยกร้าน/หน่วย/สิทธิ์ · N สินค้าไม่ผูกเรือ = ทางเดิม (R4) · S ขอบเขต (ข้อมูล) · E ปิดท้าย
// ของที่ยังไม่มี ⇒ "ยังไม่สร้าง" (NOTBUILT): ข้อของ a1 (st2) แดงแบบยังไม่สร้างจนกว่าผู้สร้างเริ่ม (มี liveaboard/trips.ts หรือรหัส BERTH_MODE ใน departures-core) — หลังนั้นของที่ขาด/ผิด = FAIL
// 🔴 ไม่แตะเรือ seed ร่วม (MV-AE · ร้าน tripsqc-tenant-dive · MJ-9) — ทุกอย่างบนร้าน/เรือชั่วคราว slug `trips-l13a1-*` ลบใน finally (Vessel* ผ่านทางหนี GUC)
// 🔴 ข้อคงที่ของรอบที่สร้าง (§2.2) ตรวจด้วยตัวช่วยเดียว `bInv()` (+ departureIntegrity ของ L1.2) · ตัวขวาง = การเชื่อมต่อจริงถือ FOR UPDATE/SHARE แล้วปล่อย (คิวล็อก PG เป็น FIFO)
// 🔴 ไม่ยิงเครือข่ายออก · ไม่อ่าน .env (loadTripsQcEnv ผ่าน qc-trips.sh) · ไม่แตะ _prisma_migrations
// รอบ r2 (หลังรอบแก้เดียว 250d9c87c): +K-14 ถอนทรัพยากรเรือจากรอบเตียง ⇒ RESOURCE_IN_USE · +N-7 ถอนบนรอบนับที่นั่งเดิม · +Q-2 แม่แบบโควตาข้ามรอบเตียง
//        +N-8 ทางล้มรอบนับที่นั่ง (join/เสนอที่/holdFailure) รหัส+รายละเอียดเดิม + ตรึงจำนวน SQL joinWaitlist สำเร็จ และ releaseHold ที่เสนอที่ต่อ (offerNextInTx)
// รอบ r1 (ตรวจซ้ำหลังโค้ด e6c4666f1): ตัวขวางทุกข้อ X ต้องมีผู้รอจริง (mustWait) · X-12 ทำแบบมีลำดับ · +N-5 จำนวน SQL ทางสำเร็จของรอบนับที่นั่ง (ตรึงค่าปัจจุบัน) · +N-6 รหัสล้มเดิม
//        +V-9 ด่านเผยแพร่ก่อนด่านครบเนื้อหา · +K-11 join บนรอบเตียง CLOSED · +K-12 ปิด/เปิดรอบเตียง · +K-13 งานเสนอที่ประมวลรอบอื่นต่อ · +C-9 เรือนอกร้าน · +C-10 ผังไม่มีเตียงขายได้ · R-5 MIN_OVER_CAPACITY · +L-2 กฎซ้ำแล้วเผยแพร่ · +Q-1 โควตาแม่แบบ (ข้อมูล)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.3a1.mts
//
// ═══════════════ สัญญาชื่อ (SN) — ผู้สร้างทำตาม · OC-n = ใบไม่ชัด ผู้เขียนข้อสอบเลือกค่าที่ปลอดภัยที่สุด ═══════════════
// SN-1 src/lib/modules/trips/liveaboard/trips.ts ส่งออก setProductVessel(ctx {tenantId, actorUserId}, input {unitId, productId, vesselId: string|null}, opts?: {now?})
//      ⇒ {ok:true, productId, vesselId, warnings: [{code, n?}]} | {ok:false, code, message, details?} · ไม่ throw ผลธุรกิจ · facade trips/index.ts บล็อก L1.3 ส่งออกชื่อเดียวกัน (OC-1)
//      สิทธิ์ trips.product.edit · zod strict (คีย์เกิน ⇒ INVALID_INPUT) · ร้าน/หน่วยอื่น ⇒ NOT_FOUND · ไม่ใช่ TRIPS ⇒ UNIT_NOT_TRIPS · ไม่มีสิทธิ์ ⇒ FORBIDDEN
//      ไม่ใช่ LIVEABOARD / sourceKind ≠ OWN / สถานะ ≠ DRAFT ⇒ BAD_STATE · เรือ ARCHIVED ⇒ VESSEL_ARCHIVED · เรือร้าน/หน่วยอื่น ⇒ NOT_FOUND
//      มีรอบอนาคต (startsAt > now · ไม่ CANCELLED) ⇒ PRODUCT_HAS_DEPARTURES details {departureIds (≤ 50), total} (ทั้งเปลี่ยน/ปลด) · ค่าเดิม ⇒ ok ไม่เขียน (updatedAt/audit ไม่เพิ่ม)
//      คำเตือน: CABIN_PRICES_OTHER_VESSEL {n} · NO_PUBLISHED_PLAN · VESSEL_NO_RESOURCE · audit "trips.product.vessel"
// SN-2 departures.ts createDeparture: capacity optional — สินค้าผูกเรือ + ส่ง capacity ⇒ INVALID_INPUT · ไม่ผูกเรือ + ไม่ส่ง ⇒ INVALID_INPUT · ผล {ok, id} เดิม
//      โหมดเตียง: deckPlanVersionId = E(localDate) · vesselId = เรือของสินค้า · capacity = เตียงขายได้ · TripUnit ทุกเตียง (unitsForVersion · ขายไม่ได้ = BLOCKED)
//      ทรัพยากร = vessel.resourceId ∪ resourceIds ของผู้ใช้ (ตัดซ้ำ) · ไม่มีผัง ⇒ NO_DECKPLAN · เรือ ARCHIVED ⇒ VESSEL_ARCHIVED · ไม่ผูกทรัพยากร ⇒ VESSEL_NO_RESOURCE
//      minPax ที่มีผลจริง (อินพุต หรือค่าตั้ง trips.sell.minToDepart) > ความจุจากผัง ⇒ INVALID_INPUT · ไม่มีอะไรถูกเขียนเมื่อผลพลาด
//      audit trips.departure.create after มี vesselId deckPlanVersionId berths sellable · event trips.departure.created เดิม
//      TRIP_DEPARTURE_ERROR_CODES (departures-core.ts) มี NO_DECKPLAN BERTH_MODE VESSEL_ARCHIVED VESSEL_NO_RESOURCE PRODUCT_HAS_DEPARTURES
// SN-3 กฎซ้ำ (createSchedule เดิม · capacity ยังบังคับในอินพุตแต่ไม่ถูกใช้กับสินค้าผูกเรือ) · materializeSchedule: วันไม่มีผัง ⇒ ข้าม + conflicts[{localDate, reason:"NO_DECKPLAN"}]
//      เรือ ARCHIVED / ไม่ผูกทรัพยากร (OC-3): ได้ {ok:false, code VESSEL_ARCHIVED|VESSEL_NO_RESOURCE} หรือ ok + conflicts reason ชื่อนั้น — ไม่มีรอบถูกสร้างทั้งสองแบบ · รันซ้ำไม่สร้างซ้ำ
// SN-4 M1: ทุกทางสร้างรอบอ่าน TripProduct.vesselId ซ้ำหลังล็อกสินค้า — เปลี่ยน ⇒ BUSY (กฎซ้ำ: ทั้งช่วง) · ไม่มีรอบ deckPlanVersionId NULL บนสินค้าที่ผูกเรือ (และไม่มีรอบชี้ผังเรือลำอื่น)
// SN-5 ด่านโหมดเตียง (M5): รอบ deckPlanVersionId ไม่ NULL ⇒ {ok:false, code:"SLOT_CLOSED", details:{reason:"BERTH_MODE"}} (ไม่ใช่ SOLD_OUT) ทุกทาง:
//      placeHold (ร้าน/สาธารณะ) · reserveInTx (ตะกร้า) · moveSold (ปลายทาง) · joinWaitlist · ข้อเสนอรายการรอ (runWaitlistOffers · หลังตัวกวาด runExpireHolds) · setAllotmentInTx · agentHoldInTx
//      ตัวนับ/แถวไม่เปลี่ยน · ทางที่ throw CapacityAbort ใน tx ของข้อสอบ: ตรวจ code SLOT_CLOSED (details อาจหาย · OC-4)
// SN-6 setDepartureCapacity บนรอบที่มีเตียง ⇒ {ok:false, code:"BERTH_MODE"} (หลังล็อก 1a) · cancelDeparture เดิม (ปล่อยทรัพยากร · แถวเตียงคงไว้)
// SN-7 publishProduct สินค้าที่ vesselId ไม่ null ⇒ BAD_STATE (reason BERTH_SALE_NOT_READY ถ้าใส่ได้ — Fail ของ products-core ไม่มีช่อง details · OC-5) · สถานะคง DRAFT
// SN-8 deckplan.ts ส่งออก publishedOf (ใบ §2.2) · ไม่เรียก repointDeparturesSystem หลังสร้าง (OQ1) — พิสูจน์ด้วย X-1 X-2
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import dnsDefault from "node:dns";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { scopeInfo } from "./trips-scope-info.mjs";

const LABEL = "qc-trips-l1.3a1";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;

// ═══════════════ r1: ตัวนับ SQL จริง (ก่อน import @/lib/core/db · แบบ qc-trips-l1.2a2) ═══════════════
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
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.map(String) : []);
const hex = (n = 6) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `l13a${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-l13a1-";
const EMAIL_PREFIX = "trips-l13a1-";
const IDN_MARK = "QC-L13A1";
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
const runCk = async (id: string, name: string, fn: () => unknown | Promise<unknown>, a: boolean) => {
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
const git = (args: string[]) => { try { return execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } };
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
const TM = "src/lib/modules/trips/";
const F_TRIPS = `${TM}liveaboard/trips.ts`, F_DCORE2 = `${TM}departures-core.ts`;
const TABLES = ["Vessel", "VesselCabinType", "VesselDeckPlanVersion", "VesselDeck", "VesselCabinProfile", "VesselCabin", "VesselBerth"] as const;
const DEL_ORDER = ["VesselBerth", "VesselCabin", "VesselDeck", "VesselDeckPlanVersion", "VesselCabinProfile", "VesselCabinType", "Vessel"] as const;
const SEED_TENANT = "tripsqc-tenant-dive", SEED_V2 = "tripsqc-deckplan-v2", SEED_V3 = "tripsqc-deckplan-v3";
const NEW_CODES = ["NO_DECKPLAN", "BERTH_MODE", "VESSEL_ARCHIVED", "VESSEL_NO_RESOURCE", "PRODUCT_HAS_DEPARTURES"];
const NOW = new Date("2027-04-01T03:00:00.000Z"); // 10:00 BKK
const EFF2 = "2027-05-01";
const pad = (n: number, w: number) => String(n).padStart(w, "0");
const sk = (d: number, c: number, b: number) => `${pad(d, 3)}|${pad(c, 4)}|${pad(b, 2)}`;
type BS = [string, string, boolean?];
type CabinSpec = { code: string; deck: number; type: string; bedType: string; sell: boolean; berths: BS[] };
const BUNK: BS[] = [["ล่าง", "BUNK_LOWER"], ["บน", "BUNK_UPPER"]];
const TWN: BS[] = [["1", "SINGLE"], ["2", "SINGLE"]];
const cD = (code: string): CabinSpec => ({ code, deck: 1, type: "D", bedType: "TWIN_OR_DOUBLE", sell: false, berths: TWN });
const cS = (code: string, berths: BS[] = BUNK): CabinSpec => ({ code, deck: 2, type: "S", bedType: "BUNK", sell: true, berths });
/** ผังฐาน: 7 เคบิน 14 เตียง ขายได้ 13 (X1/บน ไม่ขาย = แถว BLOCKED · R3) */
const BASE: CabinSpec[] = [cD("D1"), cD("D2"), cD("D3"), cS("S1"), cS("S2"), cS("S3"), cS("X1", [["ล่าง", "BUNK_LOWER"], ["บน", "BUNK_UPPER", false]])];
const SM = (codes: string[]): CabinSpec[] => codes.map((c) => cS(c));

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
async function insertRow(c: Qy, table: string, row: Rec): Promise<void> {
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
}
const codeX = (e: unknown): string => { const c = pgCode(e); return c || `ERR(${errMsg(e).slice(0, 60)})`; };
const GUC_ON = "SET LOCAL shark.ledger_purge = 'on'";
const pubSql = (versionId: string, eff: string) => `UPDATE "VesselDeckPlanVersion" SET status = 'PUBLISHED', "publishedAt" = now(), "effectiveFrom" = '${eff}',
  "berthCount" = (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = '${versionId}'), "sellableBerthCount" = (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = '${versionId}' AND b.sellable) WHERE id = '${versionId}'`;
const newClient = async (): Promise<pg.Client> => { const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect(); await c.query("SET lock_timeout = '25s'"); await c.query("SET statement_timeout = '60s'"); return c; };
const pidOf = async (c: pg.ClientBase) => Number((await c.query("SELECT pg_backend_pid() AS p")).rows[0]?.p);
/** ผู้รอล็อกทั้งสาย (ปิดทรานซิทีฟ) ของตัวขวาง */
const waitersOf = async (pid: number) => n1(`WITH RECURSIVE w(p) AS (SELECT $1::int UNION SELECT a.pid FROM pg_stat_activity a JOIN w ON w.p = ANY(pg_blocking_pids(a.pid)) WHERE a.wait_event_type = 'Lock') SELECT (count(*) - 1)::int AS n FROM w`, [pid]);
const waitBlocked = async (pid: number, want = 1, ms = 8000): Promise<number> => { let b = 0; for (let i = 0; i < ms / 100 && b < want; i++) { await sleep(100); b = await waitersOf(pid); } return b; };
/** ตัวขวาง: BEGIN + คำสั่งล็อก (การเชื่อมต่อจริง) */
const blocker = async (sql: string, params: unknown[]) => { const c = await newClient(); await c.query("BEGIN"); await c.query(sql, params); return c; };
/** r1: ตัวขวางต้องมีผู้รอจริง (ผู้รอทั้งสาย ≥ n) — ไม่งั้นข้อ X เขียวเพราะสองคำสั่งวิ่งเรียงกันเฉย ๆ */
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
    for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } }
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
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupGlobal();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const DBOK = (await tableExists("Vessel")) && (await tableExists("TripUnit"));
  const TRI = await tryImport("@/lib/modules/trips"), LVI = existsSync(join(ROOT, F_TRIPS)) ? await tryImport("@/lib/modules/trips/liveaboard/trips") : { mod: null, err: "ไม่มีไฟล์" };
  const DPLI = await tryImport("@/lib/modules/trips/liveaboard/deckplan"), VESI = await tryImport("@/lib/modules/trips/liveaboard/vessel"), DCOREI = await tryImport("@/lib/modules/trips/liveaboard/deckplan-core");
  const DCI = await tryImport("@/lib/modules/trips/departures-core"), DBI = await tryImport("@/lib/core/db"), SETI = await tryImport("@/lib/core/settings"), RESI = await tryImport("@/lib/modules/trips/resources");
  if (DBI.mod) appMods.push(DBI.mod);
  const TR = TRI.mod, LV = LVI.mod, DPL = DPLI.mod, VES = VESI.mod, DCORE = DCOREI.mod;
  const depCodes = strs(DCI.mod?.TRIP_DEPARTURE_ERROR_CODES);
  BUILT = existsSync(join(ROOT, F_TRIPS)) || depCodes.includes("BERTH_MODE");
  console.log(`  ℹ️ สถานะ a1: liveaboard/trips.ts ${existsSync(join(ROOT, F_TRIPS)) ? "มี" : "ไม่มี"} · BERTH_MODE ใน departures-core ${depCodes.includes("BERTH_MODE") ? "มี" : "ไม่มี"} · ตาราง ${DBOK ? "มี" : "ไม่มี"}`);
  const nb = (what: string): never => { if (BUILT) throw new AssertFail(`ไม่มี ${what}`); throw new NotBuilt(what); };
  const needDb = () => { if (!DBOK) throw new AssertFail("ไม่มีตาราง Vessel/TripUnit"); };

  type Ctx = { tenantId: string; actorUserId: string };
  const ALL: [string, Rec][] = [];
  const wrap = async (f: AnyFn, name: string, args: unknown[]): Promise<Rec> => {
    let r: unknown;
    try { r = await f(...args); } catch (e) { throw new AssertFail(`${name} throw: ${errMsg(e)}`); }
    const o = asRec(r); if (!o || typeof o.ok !== "boolean") throw new AssertFail(`${name} คืนรูปไม่ใช่ {ok}: ${fmt(r)}`);
    ALL.push([name, o]); return o;
  };
  const trf = (name: string): AnyFn => { const f = TR?.[name]; if (typeof f !== "function") throw new AssertFail(`facade trips ไม่มี ${name} (${TRI.err.slice(0, 80)})`); return f as AnyFn; };
  const tcall = (name: string, ...a: unknown[]) => wrap(trf(name), name, a);
  /** เรียกแบบทน throw (ทางขาย · ตัดสินเอง) */
  const tsoft = async (name: string, ...a: unknown[]): Promise<Rec> => { try { return asRec(await trf(name)(...a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e), code: pgCode(e) }; } };
  const spvFn = (): AnyFn => { const f = LV?.setProductVessel ?? TR?.setProductVessel; if (typeof f !== "function") nb(`${F_TRIPS} → setProductVessel`); return f as AnyFn; };
  const okR = (r: Rec, what: string): Rec => { if (r.ok !== true) throw new AssertFail(`${what}: ได้ ${fmt(r)}`); return r; };
  const failR = (r: Rec, code: string | readonly string[], what: string): Rec => { const cs: readonly string[] = typeof code === "string" ? [code] : code; if (r.ok !== false || !cs.includes(String(r.code))) throw new AssertFail(`${what}: ได้ ${fmt(r)} ต้อง ${cs.join("|")}`); return r; };
  const reasonOf = (r: Rec) => String(R(r.details).reason ?? r.reason ?? "");
  const berthClosed = (r: Rec, what: string) => { if (r.ok !== false || r.code !== "SLOT_CLOSED" || reasonOf(r) !== "BERTH_MODE") throw new AssertFail(`${what}: ได้ ${fmt(r)} ต้อง SLOT_CLOSED reason BERTH_MODE`); };
  const nowD = () => new Date();

  // ── ร้าน/ผู้ใช้ ──
  const tA = rid("tA"), tB = rid("tB"), uA = rid("uA"), uA2 = rid("uA2"), uB = rid("uB"), uS = rid("uS");
  let setupErr = "";
  const U: Record<string, string> = {};
  const mkUser = async (tag: string, t: string, role: string, unitAccess: string[], perms: Rec) => {
    const uid = rid(`u${tag}`);
    await insertRow(pool, "User", { id: uid, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ L1.3a1 ${tag}`, updatedAt: nowD() });
    await insertRow(pool, "Membership", { id: rid("mb"), userId: uid, tenantId: t, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(perms), acceptedAt: nowD(), updatedAt: nowD() });
    U[tag] = uid;
  };
  const setS = async (t: string, who: string, changes: Rec[]) => {
    const f = SETI.mod?.setSettings; if (typeof f !== "function") throw new Error(`settings ไม่มี setSettings (${SETI.err.slice(0, 60)})`);
    const r = R(await (f as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U[who] }, { tenantId: t }, changes, { ackLegalWarn: true }));
    if (r.ok !== true) throw new Error(`setSettings: ${fmt(r)}`);
  };
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow(pool, "Tenant", { id, name: `ทดสอบ L1.3a1 ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, updatedAt: nowD() }); tenantIds.push(id); }
    for (const [id, t, type, tag] of [[uA, tA, "TRIPS", "a"], [uA2, tA, "TRIPS", "a2"], [uB, tB, "TRIPS", "b"], [uS, tA, "SHOP", "s"]] as const)
      await insertRow(pool, "BusinessUnit", { id, tenantId: t, type, name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: nowD() });
    await mkUser("oa", tA, "OWNER", ["*"], {});
    await mkUser("ob", tB, "OWNER", ["*"], {});
    await mkUser("none", tA, "STAFF", [uA], {});
    await mkUser("pedit", tA, "STAFF", [uA], { "trips.product.edit": true });
    await mkUser("dedit", tA, "STAFF", [uA], { "trips.departure.edit": true });
    for (const u of [uA, uA2]) await setS(tA, "oa", [{ key: "trips.sell.departureHorizonDays", scope: "UNIT", scopeId: u, value: 365 }]);
    await setS(tB, "ob", [{ key: "trips.sell.departureHorizonDays", scope: "UNIT", scopeId: uB, value: 365 }]);
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => { needDb(); if (setupErr) throw new AssertFail(`ตั้งร้านชั่วคราวไม่ได้: ${setupErr}`); };
  const cx = (tag: string): Ctx => ({ tenantId: tag === "ob" ? tB : tA, actorUserId: U[tag] ?? "" });
  const OA = () => cx("oa");

  // ═══════════════ ฟิกซ์เจอร์: ทรัพยากร · เรือ · ผัง ═══════════════
  type BRow = { id: string; berthKey: string; sortKey: string; cabinId: string; sellable: boolean; code: string };
  type P = { versionId: string; cab: Record<string, { id: string; cabinKey: string; code: string }>; b: Record<string, BRow> };
  type Ves = { t: string; u: string; vessel: string; resourceId: string | null; v1: P; v2: P | null; types: Record<string, string> };
  type Mut = { op: "add"; cabin: string; code: string; kind: string; sellable?: boolean } | { op: "addCabin"; code: string; berths: BS[] } | { op: "rm"; path: string };
  const mkRes = async (t = tA, u = uA, kind = "BOAT", active = true) => { const id = rid("res"); await insertRow(pool, "TripResource", { id, tenantId: t, unitId: u, kind, name: `QC ${kind}`, active, updatedAt: nowD() }); return id; };
  const planOf = async (versionId: string): Promise<P> => {
    const cabs = await q<{ id: string; cabinKey: string; code: string }>(`SELECT id, "cabinKey", code FROM "VesselCabin" WHERE "versionId" = $1`, [versionId]);
    const byId = new Map(cabs.map((c) => [c.id, c] as [string, (typeof cabs)[number]]));
    const bs = await q<BRow>(`SELECT id, "berthKey", "sortKey", "cabinId", sellable, code FROM "VesselBerth" WHERE "versionId" = $1`, [versionId]);
    const p: P = { versionId, cab: {}, b: {} };
    for (const c of cabs) p.cab[c.code] = c;
    for (const b of bs) p.b[`${byId.get(b.cabinId)?.code ?? "?"}/${b.code}`] = b;
    return p;
  };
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
    const cab = async (code: string) => (await c.query(`SELECT c.id, c."sortOrder" so, d."sortOrder" dso, c."deckId", c."vesselId", c."cabinTypeId" FROM "VesselCabin" c JOIN "VesselDeck" d ON d.id = c."deckId" WHERE c."versionId" = $1 AND c.code = $2`, [versionId, code])).rows[0] as Rec | undefined;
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
  /** เรือชั่วคราว + ทรัพยากร BOAT (ค่าเริ่ม) · v1 PUBLISHED (eff1 · ไม่ระบุ 2027-01-01 · null = ไม่เผยแพร่ (ร่าง)) · v2 = สำเนา v1 + muts (ร่าง หรือ PUBLISHED eff2) */
  async function mkVes(code: string, o: { t?: string; u?: string; spec?: CabinSpec[]; muts?: Mut[]; eff1?: string | null; eff2?: string; pub2?: boolean; resource?: boolean; status?: string } = {}): Promise<Ves> {
    const t = o.t ?? tA, u = o.u ?? uA;
    const resourceId = o.resource === false ? null : await mkRes(t, u);
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      const vessel = rid("ves");
      await insertRow(c, "Vessel", { id: vessel, tenantId: t, unitId: u, code: `${code}${hex(2).toUpperCase()}`.slice(0, 12), name: { th: `เรือทดสอบ ${code}`, en: `QC ${code}` }, status: o.status ?? "ACTIVE", maxGuests: 40, photoFileIds: [], resourceId, updatedAt: nowD() });
      const types: Record<string, string> = {};
      for (const k of ["S", "D"]) { const id = rid("typ"); await insertRow(c, "VesselCabinType", { id, tenantId: t, unitId: u, vesselId: vessel, code: k, name: { th: k, en: k }, basePriceMinor: 100_000, currency: "THB", photoFileIds: [], sortOrder: 0, status: "ACTIVE", updatedAt: nowD() }); types[k] = id; }
      const v1 = rid("ver");
      await insertRow(c, "VesselDeckPlanVersion", { id: v1, tenantId: t, unitId: u, vesselId: vessel, version: 1, status: "DRAFT", updatedAt: nowD() });
      await mkPlanRows(c, t, u, vessel, v1, o.spec ?? BASE, types);
      if (o.eff1 !== null) await c.query(pubSql(v1, o.eff1 ?? "2027-01-01"));
      let v2: string | null = null;
      if (o.muts) {
        v2 = rid("ver");
        await insertRow(c, "VesselDeckPlanVersion", { id: v2, tenantId: t, unitId: u, vesselId: vessel, version: 2, status: "DRAFT", basedOnVersionId: v1, effectiveFrom: o.eff2 ?? EFF2, updatedAt: nowD() });
        await copyPlan(c, v1, v2, `v2${hex(2)}`);
        for (const m of o.muts) await applyMut(c, { t, u }, v2, m);
        if (o.pub2) await c.query(pubSql(v2, o.eff2 ?? EFF2));
      }
      await c.query("COMMIT");
      return { t, u, vessel, resourceId, v1: await planOf(v1), v2: v2 ? await planOf(v2) : null, types };
    } catch (e) { await c.query("ROLLBACK").catch(() => undefined); throw e; } finally { c.release(); }
  }
  const v2of = (v: Ves): P => { if (!v.v2) throw new AssertFail("ฟิกซ์เจอร์ไม่มี v2"); return v.v2; };
  type Prod = { id: string; opt: string; t: string; u: string };
  /** สินค้าชั่วคราว (SQL ดิบ) · ตัวเลือก 3 คืน (durationMin null ⇒ ระยะ = nights × 1440) · vesselId ใส่ตรงฐานได้ (ฟิกซ์เจอร์ไม่ขึ้นกับ setProductVessel) */
  const mkProd = async (o: { t?: string; u?: string; type?: string; status?: string; vesselId?: string | null; sourceKind?: string; nights?: number } = {}): Promise<Prod> => {
    const t = o.t ?? tA, u = o.u ?? uA, id = rid("prd"), opt = rid("opt");
    // ORACLE-EDIT S1.1 a1 (ผู้คุม 19 ธ.ค.): CHECK TripProduct_supplier_check (SUPPLIER ⇔ supplierId) ⇒ สินค้า SUPPLIER ผูกแถว TripSupplier จริง · สิ่งที่ข้อตรวจไม่เปลี่ยน (V-3 "ไม่ใช่ OWN")
    const supplierId = o.sourceKind === "SUPPLIER" ? rid("sup") : null;
    if (supplierId) await insertRow(pool, "TripSupplier", { id: supplierId, tenantId: t, name: "ผู้ให้บริการ L1.3", partyId: rid("pty"), payeeType: "TH_JURISTIC", status: "ACTIVE", updatedAt: nowD() });
    await insertRow(pool, "TripProduct", { id, tenantId: t, unitId: u, slug: `l13a1-${hex(5)}`, productType: o.type ?? "LIVEABOARD", sourceKind: o.sourceKind ?? "OWN", supplierId, status: o.status ?? "DRAFT", title: JSON.stringify({ th: "ทริปทดสอบ L1.3", en: "QC L1.3" }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, vesselId: o.vesselId ?? null, updatedAt: nowD() });
    await insertRow(pool, "TripOption", { id: opt, tenantId: t, unitId: u, productId: id, name: JSON.stringify({ th: "ห้องรวม" }), durationMin: null, nights: o.nights ?? 3, sortOrder: 1, active: true, updatedAt: nowD() });
    return { id, opt, t, u };
  };
  /** ประเภทผู้เดินทางที่นับที่นั่ง (ด่าน PUBLISH_INCOMPLETE ของ publishProduct) */
  const addPax = async (p: Prod) => insertRow(pool, "TripPaxType", { id: rid("pt"), tenantId: p.t, unitId: p.u, productId: p.id, code: "ADULT", label: JSON.stringify({ th: "นักดำน้ำ", en: "Diver" }), countsCapacity: true, active: true, sortOrder: 0, updatedAt: nowD() });
  const ctxOf = (p: Prod): Ctx => (p.t === tB ? cx("ob") : OA());
  /** createDeparture (opts.now = NOW) */
  const create = (p: Prod, date: string, o: { hm?: number; capacity?: number; minPax?: number | null; resourceIds?: string[]; ctx?: Ctx; unitId?: string } = {}) =>
    tcall("createDeparture", o.ctx ?? ctxOf(p), { unitId: o.unitId ?? p.u, productId: p.id, optionId: p.opt, localDate: date, departTimeMin: o.hm ?? 480, ...(o.capacity !== undefined ? { capacity: o.capacity } : {}), ...(o.minPax !== undefined ? { minPax: o.minPax } : {}), ...(o.resourceIds ? { resourceIds: o.resourceIds } : {}) }, { now: NOW });
  const depRow = async (id: string) => (await q<Rec>(`SELECT id, status, capacity, sold, held, reserved, version, "vesselId" AS ves, "deckPlanVersionId" AS v, "tenantId", "unitId", "minPax" FROM "TripDeparture" WHERE id = $1`, [id]))[0] ?? {};
  const depsOf = async (productId: string) => q<Rec>(`SELECT id, "localDate"::text AS d, "vesselId" AS ves, "deckPlanVersionId" AS v, capacity, status FROM "TripDeparture" WHERE "productId" = $1 ORDER BY "localDate", id`, [productId]);
  const unitsOfDep = async (id: string) => q<Rec>(`SELECT id, "berthId", "cabinId", "sortKey", status, "holdId", "bookingItemId", "allotmentId", "tenantId", "unitId" FROM "TripUnit" WHERE "departureId" = $1`, [id]);
  /** ข้อคงที่ §2.2 ของรอบที่สร้าง (ตัวช่วยเดียว): แถว = เตียงทั้งผัง E · FREE = capacity = เตียงขายได้ · berthId/cabinId/sortKey ตรงผัง · ตัวนับ 0 · ชี้ E ของเรือเดียวกัน · departureIntegrity (L1.2) = null */
  const bInv = async (depId: string, expectVersion: string, vesselId: string): Promise<void> => {
    const d = await depRow(depId); const us = await unitsOfDep(depId); const rows = await rowsOf(expectVersion); const bs = asArr(rows.berths);
    const bad: string[] = [];
    if (d.v !== expectVersion) bad.push(`deckPlanVersionId ${fmt(d.v)} ≠ ${expectVersion}`);
    if (d.ves !== vesselId) bad.push(`vesselId ${fmt(d.ves)}`);
    if (us.length !== bs.length) bad.push(`แถว ${us.length} ≠ เตียง ${bs.length}`);
    const sell = bs.filter((b) => b.sellable).length, free = us.filter((x) => x.status === "FREE").length;
    if (!(free === sell && Number(d.capacity) === sell)) bad.push(`FREE ${free} · capacity ${fmt(d.capacity)} · ขายได้ ${sell}`);
    if (Number(d.sold) || Number(d.held) || Number(d.reserved)) bad.push(`ตัวนับ ${fmt([d.sold, d.held, d.reserved])}`);
    const byId = new Map(bs.map((b) => [String(b.id), b] as [string, Rec]));
    for (const x of us) { const b = byId.get(String(x.berthId)); if (!b || b.cabinId !== x.cabinId || b.sortKey !== x.sortKey) { bad.push(`แถว ${String(x.id).slice(-6)} ไม่ตรงเตียงผัง`); break; } if ((b.sellable ? "FREE" : "BLOCKED") !== x.status) { bad.push(`สถานะแถว ${String(x.status)} ไม่ตรง sellable`); break; } if (x.tenantId !== d.tenantId || x.unitId !== d.unitId) { bad.push("tenant/unit ของแถว"); break; } }
    if (new Set(us.map((x) => x.berthId)).size !== us.length) bad.push("เตียงซ้ำ");
    const di = DCORE?.departureIntegrity;
    if (typeof di === "function") { const ig = (di as AnyFn)({ rows, vesselOk: true, status: "PUBLISHED" }, us, { capacity: d.capacity, sold: d.sold, held: d.held, reserved: d.reserved }); if (ig) bad.push(`departureIntegrity: ${fmt(ig)}`); }
    if (bad.length) throw new AssertFail(`ข้อคงที่ §2.2: ${bad.slice(0, 5).join(" · ")}`);
  };
  const unitCount = async (productId: string) => n1(`SELECT count(*)::int AS n FROM "TripUnit" u JOIN "TripDeparture" d ON d.id = u."departureId" WHERE d."productId" = $1`, [productId]);
  const resUses = async (depId: string) => (await q<{ r: string }>(`SELECT "resourceId" AS r FROM "TripResourceUse" WHERE "departureId" = $1 AND active ORDER BY "resourceId"`, [depId])).map((x) => x.r);
  const auditsOf = async (t: string, action: string, target?: string) => q<Rec>(`SELECT "targetId", after, before FROM "AuditLog" WHERE "tenantId" = $1 AND action = $2 ${target ? `AND "targetId" = '${target}'` : ""}`, [t, action]);
  /** รอบโหมดเตียงจากฟิกซ์เจอร์ (ตรงฐาน · แถวเตียงจาก unitsForVersion ถ้ามี ไม่งั้นตัวอ้างอิงของชุด) — ใช้กับข้อ K (ด่านไม่ขึ้นกับทางสร้าง) */
  const refUnits = (rows: Rec) => asArr(rows.berths).map((b) => ({ id: rid("tu"), berthId: String(b.id), cabinId: String(b.cabinId), sortKey: String(b.sortKey), status: b.sellable ? "FREE" : "BLOCKED" }));
  const mkBerthDep = async (v: Ves, p: Prod, date: string, o: { status?: string; startsAt?: Date } = {}): Promise<string> => {
    const rows = await rowsOf(v.v1.versionId); const ufv = DCORE?.unitsForVersion;
    const us = asArr(typeof ufv === "function" ? (ufv as AnyFn)(rows) : refUnits(rows));
    const id = rid("dep"), startsAt = o.startsAt ?? new Date(`${date}T01:00:00Z`);
    await insertRow(pool, "TripDeparture", { id, tenantId: p.t, unitId: p.u, productId: p.id, optionId: p.opt, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 3 * 86_400_000), status: o.status ?? "OPEN", capacity: us.filter((x) => x.status === "FREE").length, vesselId: v.vessel, deckPlanVersionId: v.v1.versionId, cutoffAt: startsAt, updatedAt: nowD() });
    await pool.query(`INSERT INTO "TripUnit" (id, "tenantId", "unitId", "departureId", "berthId", "cabinId", "sortKey", status, version, "updatedAt") SELECT x.id, $1, $2, $3, x.b, x.c, x.s, x.st, 0, now() FROM unnest($4::text[], $5::text[], $6::text[], $7::text[], $8::text[]) AS x(id, b, c, s, st)`,
      [p.t, p.u, id, us.map((x) => String(x.id)), us.map((x) => String(x.berthId)), us.map((x) => String(x.cabinId)), us.map((x) => String(x.sortKey)), us.map((x) => String(x.status))]);
    return id;
  };
  /** รอบนับที่นั่งจากฟิกซ์เจอร์ */
  const mkSeatDep = async (p: Prod, date: string, o: { capacity?: number; sold?: number; status?: string; hm?: string } = {}): Promise<string> => {
    const id = rid("dep"), startsAt = new Date(`${date}T${o.hm ?? "01:00"}:00Z`);
    await insertRow(pool, "TripDeparture", { id, tenantId: p.t, unitId: p.u, productId: p.id, optionId: p.opt, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 8 * 3_600_000), status: o.status ?? "OPEN", capacity: o.capacity ?? 20, sold: o.sold ?? 0, cutoffAt: startsAt, updatedAt: nowD() });
    return id;
  };
  const counters = async (id: string) => { const d = await depRow(id); return [d.capacity, d.sold, d.held, d.reserved]; };
  // ── ctx ของทางขาย (แบบ t0.4) ──
  const SC = (o: { unit?: string; ch?: string; actor?: Rec; now?: Date } = {}): Rec => ({ tenantId: tA, unitId: o.unit ?? uA, channel: o.ch ?? "COUNTER", actor: o.actor ?? { kind: "STAFF", userId: U.oa ?? "x" }, now: o.now ?? NOW, locale: "th" });
  const PUB = (): Rec => SC({ ch: "WEB", actor: { kind: "PUBLIC", clientKey: `ck${hex()}` } });
  const key = () => `qck${hex(8)}`;
  const inTx = async (body: (tx: unknown) => Promise<unknown>): Promise<Rec> => {
    const td = DBI.mod?.tenantDb; if (typeof td !== "function") throw new AssertFail(`โหลด tenantDb ไม่ได้ (${DBI.err.slice(0, 80)})`);
    const db = R((td as AnyFn)({ tenantId: tA, unitId: uA })); const tr = db.$transaction as ((f: (tx: unknown) => Promise<unknown>, o?: Rec) => Promise<unknown>) | undefined;
    if (typeof tr !== "function") throw new AssertFail("tenantDb ไม่มี $transaction");
    try { return R(await tr.call(db, body, { timeout: 60_000, maxWait: 60_000 })); }
    catch (e) { const c = (e as { code?: unknown; details?: unknown }).code; return typeof c === "string" ? { ok: false, code: c, details: (e as { details?: unknown }).details ?? null, thrown: true } : { ok: "THROW", e: errMsg(e) }; }
  };
  const pols = async (ds: string[]) => { const r = await tsoft("loadCapacityPolicies", SC(), { departureIds: ds }); return r.ok === true ? r.value : undefined; };
  const AGX = (acc: string): Rec => SC({ ch: "AGENT_PORTAL", actor: { kind: "AGENT", agentAccountId: acc, agentUserId: "agu_qc" } });
  const POL = (acc: string): Rec => ({ agentAccountId: acc, tierId: null, freeSale: true, requestFirst: false, holdMinutes: 1440, requestHours: 2, maxSeats: 500, releaseDays: 2 });
  const mkAcc = async (): Promise<string> => {
    const identityId = rid("idn"); const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
    await insertRow(pool, "AgentIdentity", { id: identityId, displayName: `${IDN_MARK} ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE", updatedAt: nowD() });
    const id = rid("acc");
    await insertRow(pool, "AgentAccount", { id, tenantId: tA, identityId, kind: "AGENT", code: `Q${hex(3)}`.toUpperCase(), status: "ACTIVE", tierId: null, partyId: rid("party"), unitIds: [], legalName: `${IDN_MARK} บจก.`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false, approvedAt: nowD(), updatedAt: nowD() });
    return id;
  };
  const mkParty = async () => { const id = rid("pa"); await insertRow(pool, "Party", { id, tenantId: tA, name: "ผู้รอ ทดสอบ", updatedAt: nowD() }); return id; };

  // ═══════════════ PC ตัวควบคุม ═══════════════
  section("PC", "ตัวควบคุม: ฐาน · สองการเชื่อมต่อ · ทางเดิมของรอบนับที่นั่ง/ทางขาย/โควตา/เอเจนซี่/รายการรอ (ฟิกซ์เจอร์ของกลุ่ม K) · L1.2 เห็นรอบฟิกซ์เจอร์ · seed");
  let TOURP: Prod | null = null;
  await st("PC-1", "ฐาน: ตาราง Vessel*/TripUnit/TripResourceUse มี · ร้าน/ผู้ใช้/ค่าตั้ง horizon ตั้งได้ · ฟังก์ชันเดิม (createDeparture createSchedule materializeSchedule setDepartureCapacity placeHold moveSold joinWaitlist runWaitlistOffers runExpireHolds setAllotmentInTx agentHoldInTx reserveInTx publishProduct) มีใน facade", async () => {
    needSetup(); ok(await tableExists("TripResourceUse"), "ไม่มี TripResourceUse");
    const miss = ["createDeparture", "createSchedule", "materializeSchedule", "setDepartureCapacity", "cancelDeparture", "placeHold", "moveSold", "joinWaitlist", "runWaitlistOffers", "runExpireHolds", "setAllotmentInTx", "agentHoldInTx", "reserveInTx", "capacityRowsOf", "publishProduct", "loadCapacityPolicies"].filter((n) => typeof TR?.[n] !== "function");
    eq(miss, [], "facade ขาด");
  });
  await st("PC-2", "สองการเชื่อมต่อจริง: ตัวขวางถือ TripProduct FOR UPDATE ⇒ อีกการเชื่อมต่อรอ (ผู้รอทั้งสาย = 1) จน COMMIT", async () => {
    needSetup(); const p = await mkProd({ type: "TOUR" });
    const b = await blocker(`SELECT id FROM "TripProduct" WHERE id = $1 FOR UPDATE`, [p.id]); const o = await newClient();
    try {
      await o.query("BEGIN"); let done = false; const pr = o.query(`SELECT id FROM "TripProduct" WHERE id = $1 FOR SHARE`, [p.id]).then(() => { done = true; });
      ok((await waitBlocked(await pidOf(b), 1)) === 1 && !done, "ไม่รอ"); await release(b); await pr; await o.query("ROLLBACK");
    } finally { await o.end().catch(() => undefined); }
  });
  await st("PC-3", "ทางเดิม (R4 ฐาน): สินค้า TOUR สร้างรอบด้วย capacity 20 ⇒ ok · ไม่มี TripUnit · deckPlanVersionId/vesselId null · capacity 20", async () => {
    needSetup(); TOURP = await mkProd({ type: "TOUR", status: "ACTIVE" });
    const r = okR(await create(TOURP, "2027-05-10", { capacity: 20 }), "create");
    const d = await depRow(String(r.id));
    eq([d.capacity, d.v, d.ves, (await unitsOfDep(String(r.id))).length], [20, null, null, 0], "รอบนับที่นั่ง");
  });
  const SEATP = async () => { if (!TOURP) throw new AssertFail("PC-3 ไม่สำเร็จ"); return TOURP; };
  await st("PC-4", "ตัวควบคุมทางขาย (รอบนับที่นั่ง): placeHold ร้าน ⇒ ok · placeHold สาธารณะ (สินค้า ACTIVE) ⇒ ok · moveSold เข้า ⇒ ok · reserveInTx (ตะกร้า) ⇒ ok · held/sold เพิ่ม", async () => {
    needSetup(); const p = await SEATP(); const d = await mkSeatDep(p, "2027-05-11"), src = await mkSeatDep(p, "2027-05-12", { sold: 2 });
    eq((await tsoft("placeHold", SC(), { departureId: d, qty: 1, idempotencyKey: key() })).ok, true, "placeHold ร้าน");
    eq((await tsoft("placeHold", PUB(), { departureId: d, qty: 1, idempotencyKey: key(), capKey: `basket:${hex(16)}` })).ok, true, "placeHold สาธารณะ");
    eq((await tsoft("moveSold", SC(), { fromDepartureId: src, toDepartureId: d, qty: 1 })).ok, true, "moveSold");
    const rows = await (trf("capacityRowsOf") as AnyFn)(SC(), { productKind: "TRIP", unitId: uA, productId: p.id, slotId: d, pax: [] });
    const rr = Array.isArray(rows) ? rows : (R(rows).value as unknown[]);
    eq((await inTx((tx) => trf("reserveInTx")(tx, SC(), rr, { op: "HOLD", qtyPublic: 1, qtyAllot: 0 }) as Promise<unknown>)).ok, true, "reserveInTx");
    eq((await counters(d)).slice(1, 3), [1, 3], "sold/held");
  });
  let ACC = "";
  await st("PC-5", "ตัวควบคุมโควตา/เอเจนซี่/รายการรอ (รอบนับที่นั่ง): setAllotmentInTx ⇒ ok (reserved +2) · agentHoldInTx ขายอิสระ ⇒ ok · joinWaitlist บนรอบเต็ม ⇒ ok · แถวรอ WAITING บนรอบว่าง + runWaitlistOffers ⇒ OFFERED", async () => {
    needSetup(); const p = await SEATP(); ACC = await mkAcc();
    const d = await mkSeatDep(p, "2027-05-13"), full = await mkSeatDep(p, "2027-05-14", { capacity: 2, sold: 2, status: "FULL" }), wd = await mkSeatDep(p, "2027-05-15");
    const a = await inTx((tx) => trf("setAllotmentInTx")(tx, SC(), { departureId: d, agentAccountId: ACC, qty: 2, expectedQty: null, releaseAt: "2027-05-10T00:00:00.000Z" }) as Promise<unknown>);
    eq([a.ok, (await counters(d))[3]], [true, 2], `setAllotment ${fmt(a)}`);
    const pl = await pols([d]);
    const h = await inTx((tx) => trf("agentHoldInTx")(tx, AGX(ACC), { departureId: d, qty: 1, idempotencyKey: key(), policy: POL(ACC) }, pl) as Promise<unknown>);
    eq(h.ok, true, `agentHold ${fmt(h)}`);
    eq((await tsoft("joinWaitlist", PUB(), { departureId: full, qty: 1, partyId: await mkParty(), idempotencyKey: key() })).ok, true, "joinWaitlist");
    const w = rid("wl"); await insertRow(pool, "TripWaitlist", { id: w, tenantId: tA, unitId: uA, departureId: wd, partyId: await mkParty(), channel: "WEB", qty: 1, status: "WAITING", updatedAt: nowD() });
    await trf("runWaitlistOffers")(NOW, { tenantIds: [tA] });
    eq((await q<{ s: string }>(`SELECT status AS s FROM "TripWaitlist" WHERE id = $1`, [w]))[0]?.s, "OFFERED", "ข้อเสนอรายการรอ");
  });
  let PCV: Ves | null = null;
  await st("PC-6", "ตัวควบคุม L1.2: รอบโหมดเตียงจากฟิกซ์เจอร์ (แถวเตียงตรงฐาน) ⇒ previewImpact ของร่าง v2 เห็นเป็น REPOINT ไม่ใช่ INTEGRITY · departureIntegrity = null", async () => {
    needSetup(); const v = await mkVes("PC6", { muts: [{ op: "add", cabin: "S1", code: "x", kind: "EXTRA", sellable: false }] }); PCV = v;
    const p = await mkProd({ vesselId: v.vessel }); const d = await mkBerthDep(v, p, "2027-05-10");
    await bInv(d, v.v1.versionId, v.vessel);
    const f = DPL?.previewImpact; if (typeof f !== "function") throw new AssertFail("deckplan ไม่มี previewImpact");
    const r = await wrap(f as AnyFn, "previewImpact", [OA(), { unitId: uA, versionId: v2of(v).versionId, effectiveFrom: EFF2 }]);
    const e = asArr(R(r.report).departures).find((x) => x.departureId === d) ?? {};
    eq([e.action, e.reason ?? null], ["REPOINT", null], "previewImpact");
  });
  await st("PC-8", "ตัวควบคุม publishProduct: สินค้า LIVEABOARD ไม่ผูกเรือ (มีชื่อไทย · ตัวเลือก · ประเภทผู้เดินทาง) ⇒ เผยแพร่ได้ (ACTIVE) — ฟิกซ์เจอร์ของ V-8 ครบ", async () => {
    needSetup(); const p = await mkProd(); await addPax(p);
    okR(await tcall("publishProduct", OA(), { unitId: uA, productId: p.id }), "เผยแพร่");
    eq((await q<{ s: string }>(`SELECT status AS s FROM "TripProduct" WHERE id = $1`, [p.id]))[0]?.s, "ACTIVE", "สถานะ");
  });
  let SEED_FP = "";
  const fpSeed = async (): Promise<string> => { const parts: string[] = []; for (const t of [...TABLES, "TripUnit", "TripDeparture", "TripProduct"]) parts.push((await q<{ h: string | null }>(`SELECT md5(string_agg(row_to_json(x)::text, '|' ORDER BY x.id)) AS h FROM "${t}" x WHERE x."tenantId" = $1`, [SEED_TENANT]))[0]?.h ?? "-"); return parts.join(","); };
  await st("PC-7", "seed MV-AE: v2 PUBLISHED · v3 DRAFT · เก็บลายนิ้วมือร้าน seed (Vessel*/TripUnit/TripDeparture/TripProduct) ไว้เทียบท้ายชุด", async () => {
    needDb(); eq((await q<{ s: string }>(`SELECT status AS s FROM "VesselDeckPlanVersion" WHERE id = ANY($1::text[]) ORDER BY id`, [[SEED_V2, SEED_V3]])).map((r) => r.s), ["PUBLISHED", "DRAFT"], "seed"); SEED_FP = await fpSeed();
  });
  groupLine("PC");

  // ═══════════════ V ผูกเรือ (setProductVessel) ═══════════════
  section("V", "setProductVessel §2.1: ผูก/เปลี่ยน/ปลด · ข้อห้าม · คำเตือน · สิทธิ์");
  const spv = (ctx: Ctx, input: Rec) => wrap(spvFn(), "setProductVessel", [ctx, input, { now: NOW }]);
  const prodRow = async (id: string) => (await q<Rec>(`SELECT "vesselId" AS v, status, "updatedAt"::text AS ua FROM "TripProduct" WHERE id = $1`, [id]))[0] ?? {};
  let VV: Ves | null = null;
  await st2("V-1", "ผูก: สินค้า LIVEABOARD DRAFT + เรือ ACTIVE มีทรัพยากรและผัง PUBLISHED ⇒ ok {productId, vesselId, warnings []} · TripProduct.vesselId = เรือ · audit trips.product.vessel (before/after vesselId) · ไม่มีชื่อ/เบอร์", async () => {
    needSetup(); VV = await mkVes("VV"); const p = await mkProd();
    const r = okR(await spv(OA(), { unitId: uA, productId: p.id, vesselId: VV.vessel }), "ผูก");
    eq([r.productId, r.vesselId, asArr(r.warnings).length, (await prodRow(p.id)).v], [p.id, VV.vessel, 0, VV.vessel], "ผล");
    const a = await auditsOf(tA, "trips.product.vessel", p.id); ok(a.length === 1 && JSON.stringify(a[0]?.after ?? "").includes(VV.vessel), `audit ${fmt(a)}`);
  });
  await st2("V-2", "ค่าเดิม ⇒ ok ไม่เขียน (updatedAt เดิม · audit ไม่เพิ่ม) · ปลด (null) ⇒ ok vesselId null · ผูกเรือลำอื่นต่อได้", async () => {
    needSetup(); const v = VV ?? (await mkVes("VV2")); const p = await mkProd({ vesselId: v.vessel });
    const ua0 = (await prodRow(p.id)).ua;
    okR(await spv(OA(), { unitId: uA, productId: p.id, vesselId: v.vessel }), "ค่าเดิม");
    eq([(await prodRow(p.id)).ua, (await auditsOf(tA, "trips.product.vessel", p.id)).length], [ua0, 0], "ไม่เขียน");
    okR(await spv(OA(), { unitId: uA, productId: p.id, vesselId: null }), "ปลด"); eq((await prodRow(p.id)).v, null, "ปลดแล้ว");
    const w = await mkVes("VV3"); okR(await spv(OA(), { unitId: uA, productId: p.id, vesselId: w.vessel }), "ผูกใหม่"); eq((await prodRow(p.id)).v, w.vessel, "ผูกลำใหม่");
  });
  await st2("V-3", "BAD_STATE: สินค้า TOUR · LIVEABOARD sourceKind ≠ OWN · สินค้า ACTIVE (OQ3) · สินค้า ARCHIVED — ไม่เขียน", async () => {
    needSetup(); const v = await mkVes("V3");
    for (const [n, o] of [["TOUR", { type: "TOUR" }], ["ไม่ใช่ OWN", { sourceKind: "SUPPLIER" }], ["ACTIVE", { status: "ACTIVE" }], ["ARCHIVED", { status: "ARCHIVED" }]] as const) {
      let p: Prod; try { p = await mkProd(o as Rec); } catch (e) { throw new AssertFail(`ฟิกซ์เจอร์ ${n}: ${errMsg(e)}`); }
      failR(await spv(OA(), { unitId: uA, productId: p.id, vesselId: v.vessel }), "BAD_STATE", n); eq((await prodRow(p.id)).v, null, `${n} ไม่เขียน`);
    }
  });
  await st2("V-4", "เรือ ARCHIVED ⇒ VESSEL_ARCHIVED · เรือของร้าน B / หน่วย uA2 ⇒ NOT_FOUND · id เรือไม่มีจริง ⇒ NOT_FOUND · ไม่เขียน", async () => {
    needSetup(); const p = await mkProd();
    failR(await spv(OA(), { unitId: uA, productId: p.id, vesselId: (await mkVes("V4A", { status: "ARCHIVED" })).vessel }), "VESSEL_ARCHIVED", "ARCHIVED");
    failR(await spv(OA(), { unitId: uA, productId: p.id, vesselId: (await mkVes("V4B", { t: tB, u: uB })).vessel }), "NOT_FOUND", "ร้าน B");
    failR(await spv(OA(), { unitId: uA, productId: p.id, vesselId: (await mkVes("V4C", { u: uA2 })).vessel }), "NOT_FOUND", "หน่วย uA2");
    failR(await spv(OA(), { unitId: uA, productId: p.id, vesselId: rid("nov") }), "NOT_FOUND", "ไม่มีจริง");
    eq((await prodRow(p.id)).v, null, "ไม่เขียน");
  });
  await st2("V-5", "มีรอบอนาคตไม่ CANCELLED ⇒ PRODUCT_HAS_DEPARTURES details {departureIds, total} (ทั้งเปลี่ยนและปลด) · รอบ CANCELLED / ผ่านไปแล้ว ไม่นับ (ยกเลิกรอบอนาคตแล้วเปลี่ยนได้)", async () => {
    needSetup(); const v = await mkVes("V5"), w = await mkVes("V5W"); const p = await mkProd({ vesselId: v.vessel });
    const fut = await mkBerthDep(v, p, "2027-05-10"); await mkBerthDep(v, p, "2027-03-01", { status: "OPEN", startsAt: new Date("2027-03-01T01:00:00Z") }); await mkBerthDep(v, p, "2027-05-20", { status: "CANCELLED" });
    const r = failR(await spv(OA(), { unitId: uA, productId: p.id, vesselId: w.vessel }), "PRODUCT_HAS_DEPARTURES", "เปลี่ยน");
    eq([strs(R(r.details).departureIds), R(r.details).total], [[fut], 1], "details");
    failR(await spv(OA(), { unitId: uA, productId: p.id, vesselId: null }), "PRODUCT_HAS_DEPARTURES", "ปลด");
    await pool.query(`UPDATE "TripDeparture" SET status = 'CANCELLED' WHERE id = $1`, [fut]);
    okR(await spv(OA(), { unitId: uA, productId: p.id, vesselId: w.vessel }), "หลังยกเลิก");
  });
  await st2("V-6", "คำเตือน (ไม่บล็อก · ผูกได้): เรือไม่มีผัง PUBLISHED ⇒ NO_PUBLISHED_PLAN · เรือไม่ผูกทรัพยากร ⇒ VESSEL_NO_RESOURCE · มีแถวราคาของประเภทเฉพาะเรือลำอื่น 2 แถว ⇒ CABIN_PRICES_OTHER_VESSEL n 2", async () => {
    needSetup(); const codes = (r: Rec) => asArr(r.warnings).map((w) => String(w.code));
    const p1 = await mkProd(), p2 = await mkProd(), p3 = await mkProd();
    ok(codes(okR(await spv(OA(), { unitId: uA, productId: p1.id, vesselId: (await mkVes("V6A", { eff1: null })).vessel }), "ไม่มีผัง")).includes("NO_PUBLISHED_PLAN"), "NO_PUBLISHED_PLAN");
    ok(codes(okR(await spv(OA(), { unitId: uA, productId: p2.id, vesselId: (await mkVes("V6B", { resource: false })).vessel }), "ไม่มีทรัพยากร")).includes("VESSEL_NO_RESOURCE"), "VESSEL_NO_RESOURCE");
    const other = await mkVes("V6O"), mine = await mkVes("V6M");
    for (const k of ["S", "D"]) await insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: tA, unitId: uA, productId: p3.id, optionId: null, paxTypeId: null, cabinTypeId: other.types[k], seasonId: null, departureId: null, currency: "THB", amountMinor: 100_000, weekdayMask: null, priority: 0, updatedAt: nowD() });
    const r = okR(await spv(OA(), { unitId: uA, productId: p3.id, vesselId: mine.vessel }), "ราคาเรือลำอื่น");
    eq(asArr(r.warnings).find((w) => w.code === "CABIN_PRICES_OTHER_VESSEL")?.n, 2, `คำเตือน ${fmt(r.warnings)}`);
  });
  await st2("V-7", "ด่าน: STAFF ไม่มีสิทธิ์ ⇒ FORBIDDEN · มีแค่ trips.departure.edit ⇒ FORBIDDEN · trips.product.edit ⇒ ok · คีย์เกิน ⇒ INVALID_INPUT · หน่วย SHOP ⇒ UNIT_NOT_TRIPS · ร้าน B ใช้สินค้า A ⇒ NOT_FOUND", async () => {
    needSetup(); const v = await mkVes("V7"); const p = await mkProd();
    failR(await spv(cx("none"), { unitId: uA, productId: p.id, vesselId: v.vessel }), "FORBIDDEN", "none");
    failR(await spv(cx("dedit"), { unitId: uA, productId: p.id, vesselId: v.vessel }), "FORBIDDEN", "departure.edit");
    failR(await spv(OA(), { unitId: uA, productId: p.id, vesselId: v.vessel, x: 1 }), "INVALID_INPUT", "คีย์เกิน");
    failR(await spv(OA(), { unitId: uS, productId: p.id, vesselId: v.vessel }), "UNIT_NOT_TRIPS", "SHOP");
    failR(await spv(cx("ob"), { unitId: uB, productId: p.id, vesselId: v.vessel }), "NOT_FOUND", "ร้าน B");
    okR(await spv(cx("pedit"), { unitId: uA, productId: p.id, vesselId: v.vessel }), "product.edit");
  });
  await st2("V-8", "publishProduct สินค้าที่ผูกเรือครบเนื้อหา ⇒ ACTIVE (L1.5 a1c ถอดด่านผูกเรือ) · กดซ้ำ ⇒ BAD_STATE", async () => {
    needSetup(); const v = await mkVes("V8"); const p = await mkProd({ vesselId: v.vessel }); await addPax(p);
    const r = await tcall("publishProduct", OA(), { unitId: uA, productId: p.id });
    okR(r, "เผยแพร่"); eq((await prodRow(p.id)).status, "ACTIVE", "ACTIVE"); failR(await tcall("publishProduct", OA(), { unitId: uA, productId: p.id }), "BAD_STATE", "กดซ้ำ"); // ORACLE-EDIT L1.5 a1c (Q5 · ผู้คุมอนุมัติ 22 ธ.ค.): เดิมตรึงว่ายังขายไม่ได้
    INFO.push(`V-8: publishProduct ผล ${fmt(r).slice(0, 160)}`);
  });
  await st2("V-9", "r1 มติรอบ 2 ข้อ 1: สินค้าที่ผูกเรือและยังไม่ครบเนื้อหา (ไม่มีประเภทผู้เดินทาง) ⇒ PUBLISH_INCOMPLETE บอกรายการที่ขาด (ไม่มีด่านผูกเรือแล้ว · L1.5 a1c) · คง DRAFT", async () => {
    needSetup(); const v = await mkVes("V9"); const p = await mkProd({ vesselId: v.vessel });
    const r = failR(await tcall("publishProduct", OA(), { unitId: uA, productId: p.id }), "PUBLISH_INCOMPLETE", "ไม่ครบเนื้อหา"); eq(asArr(r.missing), ["SEAT_PAX_TYPE"], "รายการ"); eq((await prodRow(p.id)).status, "DRAFT", "คง DRAFT"); // ORACLE-EDIT L1.5 a1c (Q5 · ผู้คุมอนุมัติ 22 ธ.ค.): ด่านผูกเรือถูกถอด
  });
  groupLine("V");

  // ═══════════════ C สร้างรอบเดี่ยว (โหมดเตียง) ═══════════════
  section("C", "createDeparture บนสินค้าที่ผูกเรือ §2.2: ข้อคงที่ · capacity อินพุต · NO_DECKPLAN · VESSEL_NO_RESOURCE · VESSEL_ARCHIVED · ทรัพยากรเรือ · minPax");
  let CV: Ves | null = null; let CP: Prod | null = null;
  await st2("C-1", "สร้างรอบ 10 พ.ค. (ผัง v1 เผยแพร่ 1 ม.ค. · ร่าง v2 ไม่นับ) ⇒ ok · ข้อคงที่ §2.2 (14 แถว · FREE 13 = capacity · X1/บน BLOCKED (R3) · ตัวนับ 0 · ชี้ v1 · departureIntegrity null) · ทรัพยากรเรือถูกจอง", async () => {
    needSetup(); CV = await mkVes("CV", { muts: [{ op: "add", cabin: "S1", code: "x", kind: "EXTRA" }] }); CP = await mkProd({ vesselId: CV.vessel });
    const id = String(okR(await create(CP, "2027-05-10"), "create").id);
    await bInv(id, CV.v1.versionId, CV.vessel);
    eq((await unitsOfDep(id)).find((u) => u.berthId === CV!.v1.b["X1/บน"]?.id)?.status, "BLOCKED", "X1/บน");
    eq(await resUses(id), [CV.resourceId], "ทรัพยากรเรือ");
  });
  await st2("C-2", "audit trips.departure.create after มี vesselId deckPlanVersionId berths 14 sellable 13 · event trips.departure.created 1 ตัว", async () => {
    if (!CP || !CV) throw new AssertFail("C-1 ไม่สำเร็จ"); const id = String((await depsOf(CP.id))[0]?.id ?? "");
    const a = R((await auditsOf(tA, "trips.departure.create", id))[0]?.after);
    eq([a.vesselId, a.deckPlanVersionId, a.berths, a.sellable], [CV.vessel, CV.v1.versionId, 14, 13], "audit");
    eq(await n1(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE type = 'trips.departure.created' AND payload->>'departureId' = $1`, [id]), 1, "event");
  });
  await st2("C-3", "capacity: ผูกเรือแต่ส่ง capacity ⇒ INVALID_INPUT · ไม่ผูกเรือและไม่ส่ง ⇒ INVALID_INPUT · ไม่มีรอบ/แถวใหม่", async () => {
    needSetup(); const v = await mkVes("C3"); const p = await mkProd({ vesselId: v.vessel }), s = await mkProd();
    failR(await create(p, "2027-05-10", { capacity: 13 }), "INVALID_INPUT", "ผูกเรือ + capacity");
    failR(await create(s, "2027-05-10"), "INVALID_INPUT", "ไม่ผูก + ไม่ส่ง");
    eq([(await depsOf(p.id)).length, (await depsOf(s.id)).length, await unitCount(p.id)], [0, 0, 0], "ไม่เขียน");
  });
  await st2("C-4", "วันไม่มีผังมีผล (ผังแรกเริ่ม 1 พ.ค. · ขอ 20 เม.ย.) ⇒ NO_DECKPLAN · เรือมีแต่ร่าง ⇒ NO_DECKPLAN · ไม่เขียน · ตัวควบคุม: 10 พ.ค. ⇒ ok", async () => {
    needSetup(); const v = await mkVes("C4", { eff1: "2027-05-01" }), dv = await mkVes("C4D", { eff1: null });
    const p = await mkProd({ vesselId: v.vessel }), pd = await mkProd({ vesselId: dv.vessel });
    failR(await create(p, "2027-04-20"), "NO_DECKPLAN", "ก่อนผังแรก"); failR(await create(pd, "2027-05-10"), "NO_DECKPLAN", "มีแต่ร่าง");
    eq([(await depsOf(p.id)).length, (await depsOf(pd.id)).length], [0, 0], "ไม่เขียน");
    okR(await create(p, "2027-05-10"), "ตัวควบคุม");
  });
  await st2("C-5", "เรือไม่ผูกทรัพยากร ⇒ VESSEL_NO_RESOURCE (OQ4) · เรือ ARCHIVED ⇒ VESSEL_ARCHIVED · ไม่เขียน", async () => {
    needSetup(); const a = await mkProd({ vesselId: (await mkVes("C5A", { resource: false })).vessel }), b = await mkProd({ vesselId: (await mkVes("C5B", { status: "ARCHIVED" })).vessel });
    failR(await create(a, "2027-05-10"), "VESSEL_NO_RESOURCE", "ไม่มีทรัพยากร"); failR(await create(b, "2027-05-10"), "VESSEL_ARCHIVED", "ARCHIVED");
    eq([(await depsOf(a.id)).length, (await depsOf(b.id)).length], [0, 0], "ไม่เขียน");
  });
  await st2("C-6", "minPax ที่มีผลจริง > ความจุจากผัง (13): อินพุต 14 ⇒ INVALID_INPUT · ค่าตั้ง trips.sell.minToDepart ของสินค้า minPax 20 (ไม่ส่งอินพุต) ⇒ INVALID_INPUT · อินพุต 13 ⇒ ok minPax 13", async () => {
    needSetup(); const v = await mkVes("C6"); const p = await mkProd({ vesselId: v.vessel }), q2 = await mkProd({ vesselId: v.vessel });
    failR(await create(p, "2027-05-10", { minPax: 14 }), "INVALID_INPUT", "อินพุต 14");
    await setS(tA, "oa", [{ key: "trips.sell.minToDepart", scope: "PRODUCT", scopeId: q2.id, value: { minPax: 20, decideDaysBefore: 30, decideAtMin: 1080 } }]);
    failR(await create(q2, "2027-05-12"), "INVALID_INPUT", "ค่าตั้ง 20");
    const id = String(okR(await create(p, "2027-05-14", { minPax: 13 }), "อินพุต 13").id); eq((await depRow(id)).minPax, 13, "minPax");
  });
  await st2("C-7", "ทรัพยากร = เรือ ∪ ที่ผู้ใช้ส่ง (ตัดซ้ำ): ส่ง [VAN, ทรัพยากรเรือ] ⇒ ใช้ 2 แถว (เรือ 1 ครั้ง) · ข้อคงที่", async () => {
    needSetup(); const v = await mkVes("C7"); const p = await mkProd({ vesselId: v.vessel }); const van = await mkRes(tA, uA, "VAN");
    const id = String(okR(await create(p, "2027-05-10", { resourceIds: [van, v.resourceId ?? ""] }), "create").id);
    eq(await resUses(id), sorted([van, v.resourceId ?? ""]), "ทรัพยากร"); await bInv(id, v.v1.versionId, v.vessel);
  });
  await st2("C-8", "วันหลังวันเริ่มใช้ v2 (PUBLISHED 1 พ.ค. · เพิ่มเคบิน S9) ⇒ รอบ 10 พ.ค. ชี้ v2 (16 เตียง) · รอบ 20 เม.ย. ชี้ v1 (14) · ข้อคงที่ทั้งคู่", async () => {
    needSetup(); const v = await mkVes("C8", { muts: [{ op: "addCabin", code: "S9", berths: BUNK }], pub2: true }); const p = await mkProd({ vesselId: v.vessel });
    const a = String(okR(await create(p, "2027-04-20"), "เม.ย.").id), b = String(okR(await create(p, "2027-05-10"), "พ.ค.").id);
    await bInv(a, v.v1.versionId, v.vessel); await bInv(b, v2of(v).versionId, v.vessel);
    eq([(await unitsOfDep(a)).length, (await unitsOfDep(b)).length], [14, 16], "จำนวนแถว");
  });
  groupLine("C");

  // ═══════════════ R กฎซ้ำ ═══════════════
  section("R", "กฎซ้ำบนสินค้าที่ผูกเรือ: ข้ามวันเริ่มใช้ v2 (R1) · วันก่อนผังแรก (R2) · capacity ของกฎไม่ถูกใช้ · รันซ้ำ · เรือไม่ผูกทรัพยากร/ARCHIVED");
  const mkSched = (p: Prod, dates: string[], o: { capacity?: number; minPax?: number } = {}) => tcall("createSchedule", OA(), { unitId: p.u, productId: p.id, optionId: p.opt, rule: { kind: "DATES", dates }, exceptions: [], departTimeMin: 480, capacity: o.capacity ?? 1, ...(o.minPax !== undefined ? { minPax: o.minPax } : {}), dateFrom: dates[0], dateTo: dates[dates.length - 1] }, { now: NOW });
  const mat = (p: Prod, sid: string) => tcall("materializeSchedule", OA(), { unitId: p.u, scheduleId: sid }, { now: NOW });
  let RV: Ves | null = null; let RP: Prod | null = null; let RS = "";
  await st2("R-1", "กฎซ้ำ 4 วัน (20 · 27 เม.ย. · 4 · 11 พ.ค.) ข้ามวันเริ่มใช้ v2 (1 พ.ค. · 16 เตียง) ⇒ created 4 · เม.ย. ชี้ v1 (14 แถว) · พ.ค. ชี้ v2 (16) · capacity ของกฎ (1) ไม่ถูกใช้ · ข้อคงที่ทุกรอบ", async () => {
    needSetup(); RV = await mkVes("RV", { muts: [{ op: "addCabin", code: "S9", berths: BUNK }], pub2: true }); RP = await mkProd({ vesselId: RV.vessel });
    RS = String(okR(await mkSched(RP, ["2027-04-20", "2027-04-27", "2027-05-04", "2027-05-11"]), "createSchedule").id);
    const r = okR(await mat(RP, RS), "materialize");
    eq(strs(r.created).length, 4, `created ${fmt(r)}`);
    for (const d of await depsOf(RP.id)) await bInv(String(d.id), String(d.d) < EFF2 ? RV.v1.versionId : v2of(RV).versionId, RV.vessel);
    eq((await depsOf(RP.id)).map((d) => d.capacity), [13, 13, 15, 15], "capacity จากผัง");
  });
  await st2("R-2", "รันซ้ำ ⇒ created [] · ไม่มีรอบ/แถวเพิ่ม", async () => {
    if (!RP || !RS) throw new AssertFail("R-1 ไม่สำเร็จ"); const n0 = await unitCount(RP.id);
    eq([strs(okR(await mat(RP, RS), "ซ้ำ").created), (await depsOf(RP.id)).length, await unitCount(RP.id)], [[], 4, n0], "รันซ้ำ");
  });
  await st2("R-3", "R2: เรือที่ผังแรกเริ่ม 1 พ.ค. · กฎซ้ำ 20 เม.ย. + 10 พ.ค. ⇒ created 1 (10 พ.ค.) · conflicts มี {localDate 2027-04-20, reason NO_DECKPLAN}", async () => {
    needSetup(); const v = await mkVes("R3", { eff1: EFF2 }); const p = await mkProd({ vesselId: v.vessel });
    const r = okR(await mat(p, String(okR(await mkSched(p, ["2027-04-20", "2027-05-10"]), "sched").id)), "materialize");
    eq([strs(r.created).length, asArr(r.conflicts).map((c) => [c.localDate, c.reason])], [1, [["2027-04-20", "NO_DECKPLAN"]]], "ผล");
    eq((await depsOf(p.id)).map((d) => d.d), ["2027-05-10"], "รอบ");
  });
  await st2("R-4", "กฎซ้ำบนเรือไม่ผูกทรัพยากร / เรือ ARCHIVED ⇒ ไม่มีรอบถูกสร้าง · รหัส VESSEL_NO_RESOURCE / VESSEL_ARCHIVED ปรากฏ (ผลพลาด หรือ conflicts · OC-3)", async () => {
    needSetup();
    for (const [n, o, code] of [["ไม่มีทรัพยากร", { resource: false }, "VESSEL_NO_RESOURCE"], ["ARCHIVED", { status: "ARCHIVED" }, "VESSEL_ARCHIVED"]] as const) {
      const v = await mkVes(`R4${code.slice(7, 9)}`, o); const p = await mkProd({ vesselId: v.vessel });
      const r = await mat(p, String(okR(await mkSched(p, ["2027-05-10", "2027-05-17"]), "sched").id));
      ok(JSON.stringify(r).includes(code), `${n}: ไม่พบ ${code} ใน ${fmt(r)}`); eq((await depsOf(p.id)).length, 0, `${n}: ไม่มีรอบ`);
    }
  });
  await st2("R-5", "กฎซ้ำ minPax 20 > ความจุจากผัง (13) ⇒ ไม่มีรอบถูกสร้าง · conflicts ต่อวัน reason MIN_OVER_CAPACITY (มติรอบ 2 ข้อ 4)", async () => {
    needSetup(); const v = await mkVes("R5"); const p = await mkProd({ vesselId: v.vessel });
    const s2 = okR(await mkSched(p, ["2027-05-10", "2027-05-17"], { capacity: 30, minPax: 20 }), "createSchedule");
    const r = okR(await mat(p, String(s2.id)), "materialize");
    eq([strs(r.created), asArr(r.conflicts).map((c) => [c.localDate, c.reason]), (await depsOf(p.id)).length], [[], [["2027-05-10", "MIN_OVER_CAPACITY"], ["2027-05-17", "MIN_OVER_CAPACITY"]], 0], "ผล");
  });
  await st2("R-6", "r1 ผังที่มีผลแต่ไม่มีเตียงขายได้: รอบเดียว ⇒ NO_DECKPLAN · กฎซ้ำ ⇒ conflict NO_DECKPLAN · ไม่มีรอบความจุ 0", async () => {
    needSetup(); const v = await mkVes("R6", { spec: [cS("S1", [["ล่าง", "BUNK_LOWER", false], ["บน", "BUNK_UPPER", false]])] }); const p = await mkProd({ vesselId: v.vessel });
    failR(await create(p, "2027-05-10"), "NO_DECKPLAN", "รอบเดียว");
    const r = okR(await mat(p, String(okR(await mkSched(p, ["2027-05-12"]), "sched").id)), "materialize");
    eq([strs(r.created), asArr(r.conflicts).map((c) => c.reason), (await depsOf(p.id)).length], [[], ["NO_DECKPLAN"], 0], "ผล");
  });
  await st2("R-7", "r1 เรือของสินค้าอยู่นอกร้าน (ข้อมูลผิด · มติรอบ 2 ข้อ 3): รอบเดียว ⇒ NOT_FOUND + audit trips.departure.create_blocked · กฎซ้ำ ⇒ conflict ต่อวัน VESSEL_NOT_FOUND · ไม่มีรอบ/แถว", async () => {
    needSetup(); const vb = await mkVes("R7", { t: tB, u: uB }); const p = await mkProd({ vesselId: vb.vessel });
    failR(await create(p, "2027-05-10"), "NOT_FOUND", "รอบเดียว");
    ok((await auditsOf(tA, "trips.departure.create_blocked")).some((a) => JSON.stringify(a).includes("VESSEL_NOT_FOUND")), "ไม่มี audit create_blocked");
    const r = await mat(p, String(okR(await mkSched(p, ["2027-05-12", "2027-05-19"]), "sched").id));
    eq([asArr(r.conflicts).map((c) => c.reason), (await depsOf(p.id)).length, await unitCount(p.id)], [["VESSEL_NOT_FOUND", "VESSEL_NOT_FOUND"], 0, 0], `ผล ${fmt(r).slice(0, 120)}`);
  });
  groupLine("R");

  // ═══════════════ K ด่านโหมดเตียง ═══════════════
  section("K", "ด่านโหมดเตียง (M5): ทุกทางเพิ่มที่นั่ง/รายการรอ/โควตา ⇒ SLOT_CLOSED BERTH_MODE · ตัวนับไม่เปลี่ยน · setDepartureCapacity ⇒ BERTH_MODE · ยกเลิกรอบ");
  let KV: Ves | null = null; let KP: Prod | null = null;
  const kDep = async (date: string) => {
    if (!KV) { KV = await mkVes("KV"); KP = await mkProd({ type: "TOUR", status: "ACTIVE" }); }
    return mkBerthDep(KV, KP as Prod, date);
  };
  const same = async (id: string, c0: unknown[], what: string) => eq(await counters(id), c0, `${what}: ตัวนับเปลี่ยน`);
  await st2("K-1", "placeHold ร้าน (COUNTER) และสาธารณะ (WEB) บนรอบที่มีเตียง ⇒ SLOT_CLOSED reason BERTH_MODE (ไม่ใช่ SOLD_OUT) · ตัวนับ/แถวไม่เปลี่ยน · ไม่มี TripHold", async () => {
    needSetup(); const d = await kDep("2027-05-10"); const c0 = await counters(d);
    berthClosed(await tsoft("placeHold", SC(), { departureId: d, qty: 1, idempotencyKey: key() }), "ร้าน");
    berthClosed(await tsoft("placeHold", PUB(), { departureId: d, qty: 1, idempotencyKey: key(), capKey: `basket:${hex(16)}` }), "สาธารณะ");
    await same(d, c0, "placeHold"); eq(await n1(`SELECT count(*)::int AS n FROM "TripHold" WHERE "departureId" = $1`, [d]), 0, "TripHold");
  });
  await st2("K-2", "ตะกร้า reserveInTx (HOLD) บนรอบที่มีเตียง ⇒ SLOT_CLOSED (BERTH_MODE ถ้าเห็น details · OC-4) · ตัวนับไม่เปลี่ยน", async () => {
    needSetup(); const d = await kDep("2027-05-11"); const c0 = await counters(d);
    const rows = await (trf("capacityRowsOf") as AnyFn)(SC(), { productKind: "TRIP", unitId: uA, productId: (KP as Prod).id, slotId: d, pax: [] });
    const rr = Array.isArray(rows) ? rows : (R(rows).value as unknown[]);
    const r = await inTx((tx) => trf("reserveInTx")(tx, SC(), rr, { op: "HOLD", qtyPublic: 1, qtyAllot: 0 }) as Promise<unknown>);
    ok(r.ok === false && r.code === "SLOT_CLOSED" && (r.details == null || reasonOf(r) === "BERTH_MODE"), `reserveInTx: ${fmt(r)}`);
    await same(d, c0, "reserveInTx");
  });
  await st2("K-3", "moveSold จากรอบนับที่นั่ง (ขาย 2) เข้ารอบที่มีเตียง ⇒ SLOT_CLOSED BERTH_MODE · ตัวนับทั้งสองรอบไม่เปลี่ยน", async () => {
    needSetup(); const d = await kDep("2027-05-12"); const src = await mkSeatDep(KP as Prod, "2027-05-12", { sold: 2, hm: "05:00" });
    const c0 = await counters(d), s0 = await counters(src);
    berthClosed(await tsoft("moveSold", SC(), { fromDepartureId: src, toDepartureId: d, qty: 1 }), "moveSold");
    await same(d, c0, "ปลายทาง"); await same(src, s0, "ต้นทาง");
  });
  await st2("K-4", "joinWaitlist บนรอบที่มีเตียง ⇒ SLOT_CLOSED BERTH_MODE · ไม่มีแถวรายการรอ", async () => {
    needSetup(); const d = await kDep("2027-05-13");
    berthClosed(await tsoft("joinWaitlist", PUB(), { departureId: d, qty: 1, partyId: await mkParty(), idempotencyKey: key() }), "joinWaitlist");
    eq(await n1(`SELECT count(*)::int AS n FROM "TripWaitlist" WHERE "departureId" = $1`, [d]), 0, "แถวรอ");
  });
  await st2("K-5", "ข้อเสนอรายการรอ (offerWaitlistTx ผ่าน runWaitlistOffers): แถว WAITING บนรอบที่มีเตียง (มีเตียงว่าง) ⇒ ไม่เสนอ · แถวคง WAITING · held 0 · ไม่มี TripHold", async () => {
    needSetup(); const d = await kDep("2027-05-14"); const w = rid("wl");
    await insertRow(pool, "TripWaitlist", { id: w, tenantId: tA, unitId: uA, departureId: d, partyId: await mkParty(), channel: "WEB", qty: 1, status: "WAITING", updatedAt: nowD() });
    await trf("runWaitlistOffers")(NOW, { tenantIds: [tA] });
    eq([(await q<{ s: string }>(`SELECT status AS s FROM "TripWaitlist" WHERE id = $1`, [w]))[0]?.s, (await depRow(d)).held, await n1(`SELECT count(*)::int AS n FROM "TripHold" WHERE "departureId" = $1`, [d])], ["WAITING", 0, 0], "ไม่เสนอ");
  });
  await st2("K-6", "ตัวกวาด (runExpireHolds): hold หมดอายุบนรอบที่มีเตียง + แถวรอ WAITING ⇒ hold EXPIRED (ลดตัวนับได้) · ไม่เสนอแถวรอ (คง WAITING · ไม่มี hold ใหม่)", async () => {
    needSetup(); const d = await kDep("2027-05-15"); const h = rid("hd"), w = rid("wl");
    await insertRow(pool, "TripHold", { id: h, tenantId: tA, unitId: uA, departureId: d, channel: "COUNTER", qtyPublic: 1, qtyAllot: 0, unitIds: [], purpose: "PAYMENT", capKeyHash: hex(16), requestHash: hex(16), idempotencyKey: `qc:${h}`, status: "ACTIVE", expiresAt: new Date("2027-03-31T00:00:00Z"), updatedAt: nowD() });
    await pool.query(`UPDATE "TripDeparture" SET held = held + 1 WHERE id = $1`, [d]);
    await insertRow(pool, "TripWaitlist", { id: w, tenantId: tA, unitId: uA, departureId: d, partyId: await mkParty(), channel: "WEB", qty: 1, status: "WAITING", updatedAt: nowD() });
    await trf("runExpireHolds")(NOW, { tenantIds: [tA] });
    eq([(await q<{ s: string }>(`SELECT status AS s FROM "TripHold" WHERE id = $1`, [h]))[0]?.s, (await q<{ s: string }>(`SELECT status AS s FROM "TripWaitlist" WHERE id = $1`, [w]))[0]?.s, await n1(`SELECT count(*)::int AS n FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [d])], ["EXPIRED", "WAITING", 0], "ตัวกวาด");
  });
  await st2("K-7", "setAllotmentInTx (สร้างโควตา) บนรอบที่มีเตียง ⇒ SLOT_CLOSED (BERTH_MODE) · reserved ไม่เปลี่ยน · ไม่มี AgentAllotment", async () => {
    needSetup(); const d = await kDep("2027-05-16"); const c0 = await counters(d); const acc = ACC || (await mkAcc());
    const r = await inTx((tx) => trf("setAllotmentInTx")(tx, SC(), { departureId: d, agentAccountId: acc, qty: 2, expectedQty: null, releaseAt: "2027-05-12T00:00:00.000Z" }) as Promise<unknown>);
    ok(r.ok === false && r.code === "SLOT_CLOSED" && (r.details == null || reasonOf(r) === "BERTH_MODE"), `setAllotment: ${fmt(r)}`);
    await same(d, c0, "โควตา"); eq(await n1(`SELECT count(*)::int AS n FROM "AgentAllotment" WHERE "slotId" = $1`, [d]), 0, "AgentAllotment");
  });
  await st2("K-8", "เอเจนซี่ agentHoldInTx (ขายอิสระ) บนรอบที่มีเตียง ⇒ SLOT_CLOSED (BERTH_MODE) · ตัวนับไม่เปลี่ยน", async () => {
    needSetup(); const d = await kDep("2027-05-17"); const c0 = await counters(d); const acc = ACC || (await mkAcc());
    const r = await inTx(async (tx) => trf("agentHoldInTx")(tx, AGX(acc), { departureId: d, qty: 1, idempotencyKey: key(), policy: POL(acc) }, await pols([d])) as Promise<unknown>);
    ok(r.ok === false && r.code === "SLOT_CLOSED" && (r.details == null || reasonOf(r) === "BERTH_MODE"), `agentHold: ${fmt(r)}`);
    await same(d, c0, "agentHold");
  });
  await st2("K-9", "setDepartureCapacity บนรอบที่มีเตียง ⇒ BERTH_MODE · capacity เดิม · ตัวควบคุม: รอบนับที่นั่ง ⇒ ok", async () => {
    needSetup(); const d = await kDep("2027-05-18"); const c0 = await counters(d); const s = await mkSeatDep(KP as Prod, "2027-05-18", { hm: "06:00" });
    failR(await tcall("setDepartureCapacity", OA(), { unitId: uA, departureId: d, capacity: 5 }, { now: NOW }), "BERTH_MODE", "รอบมีเตียง");
    await same(d, c0, "capacity"); okR(await tcall("setDepartureCapacity", OA(), { unitId: uA, departureId: s, capacity: 5 }, { now: NOW }), "รอบนับที่นั่ง");
  });
  await st2("K-10", "G3: ยกเลิกรอบว่างที่สร้างบนสินค้าผูกเรือ ⇒ CANCELLED · ทรัพยากรเรือปล่อย · แถวเตียงคงไว้ · เผยแพร่ v2 ภายหลัง ⇒ L1.2 ไม่ย้าย/ไม่นับรอบนี้", async () => {
    needSetup(); const v = await mkVes("K10", { muts: [{ op: "add", cabin: "S1", code: "x", kind: "EXTRA" }] }); const p = await mkProd({ vesselId: v.vessel });
    const id = String(okR(await create(p, "2027-05-10"), "create").id); const n0 = (await unitsOfDep(id)).length;
    okR(await tcall("cancelDeparture", OA(), { unitId: uA, departureId: id, reason: "ทดสอบยกเลิกรอบ" }, { now: NOW }), "ยกเลิก");
    eq([(await depRow(id)).status, await resUses(id), (await unitsOfDep(id)).length], ["CANCELLED", [], n0], "หลังยกเลิก");
    const pub = DPL?.publishVersion; if (typeof pub !== "function") throw new AssertFail("ไม่มี publishVersion");
    const r = await wrap(pub as AnyFn, "publishVersion", [OA(), { unitId: uA, versionId: v2of(v).versionId, expectedRevision: Number((await q<{ r: number }>(`SELECT revision AS r FROM "VesselDeckPlanVersion" WHERE id = $1`, [v2of(v).versionId]))[0]?.r ?? 0), idempotencyKey: `qc-${hex(8)}`, effectiveFrom: EFF2, pin: [] }]);
    okR(r, "เผยแพร่"); eq([strs(r.repointed).includes(id), (await depRow(id)).v], [false, v.v1.versionId], "ไม่ย้าย");
  });
  await st2("K-11", "r1 joinWaitlist บนรอบเตียงสถานะ CLOSED (ไม่ใช่เต็ม) ⇒ SLOT_CLOSED reason BERTH_MODE (ด่านเตียงมาก่อนด่านสถานะ · มติรอบ 2 ข้อ 2)", async () => {
    needSetup(); const d = await kDep("2027-05-19"); await pool.query(`UPDATE "TripDeparture" SET status = 'CLOSED' WHERE id = $1`, [d]);
    berthClosed(await tsoft("joinWaitlist", PUB(), { departureId: d, qty: 1, partyId: await mkParty(), idempotencyKey: key() }), "join CLOSED");
  });
  await st2("K-12", "r1 ปิด/เปิดรอบเตียง (setDepartureStatus CLOSED → OPEN) และยกเลิก ⇒ แถว TripUnit ไม่เปลี่ยน (ลายนิ้วมือเดิม) · ข้อคงที่ผ่าน · ยกเลิกแล้ว TripResourceUse ไม่ active", async () => {
    needSetup(); const v = await mkVes("K12"); const p = await mkProd({ vesselId: v.vessel });
    const id = String(okR(await create(p, "2027-05-10"), "create").id);
    const fp = async () => (await q<{ h: string }>(`SELECT md5(string_agg(row_to_json(u)::text, '|' ORDER BY u.id)) AS h FROM "TripUnit" u WHERE u."departureId" = $1`, [id]))[0]?.h ?? "";
    const f0 = await fp();
    okR(await tcall("setDepartureStatus", OA(), { unitId: uA, departureId: id, status: "CLOSED" }, { now: NOW }), "ปิด");
    okR(await tcall("setDepartureStatus", OA(), { unitId: uA, departureId: id, status: "OPEN" }, { now: NOW }), "เปิด");
    eq(await fp(), f0, "แถวเตียงหลังปิด/เปิด"); await bInv(id, v.v1.versionId, v.vessel);
    okR(await tcall("cancelDeparture", OA(), { unitId: uA, departureId: id, reason: "ทดสอบยกเลิก r1" }, { now: NOW }), "ยกเลิก");
    eq([await fp(), await n1(`SELECT count(*)::int AS n FROM "TripResourceUse" WHERE "departureId" = $1 AND active`, [id])], [f0, 0], "หลังยกเลิก");
  });
  await st2("K-13", "r1 runWaitlistOffers รอบงานเดียว: แถว WAITING บนรอบเตียง + แถว WAITING บนรอบนับที่นั่งที่ว่าง ⇒ รอบนับที่นั่งยังถูกเสนอ (OFFERED) · รอบเตียงคง WAITING", async () => {
    needSetup(); const d = await kDep("2027-05-20"); const s1 = await mkSeatDep(KP as Prod, "2027-05-20", { hm: "07:00" });
    const wb = rid("wl"), ws = rid("wl");
    await insertRow(pool, "TripWaitlist", { id: wb, tenantId: tA, unitId: uA, departureId: d, partyId: await mkParty(), channel: "WEB", qty: 1, status: "WAITING", updatedAt: nowD() });
    await insertRow(pool, "TripWaitlist", { id: ws, tenantId: tA, unitId: uA, departureId: s1, partyId: await mkParty(), channel: "WEB", qty: 1, status: "WAITING", updatedAt: nowD() });
    const r = await trf("runWaitlistOffers")(NOW, { tenantIds: [tA] });
    const st = async (w: string) => (await q<{ s: string }>(`SELECT status AS s FROM "TripWaitlist" WHERE id = $1`, [w]))[0]?.s;
    eq([await st(wb), await st(ws)], ["WAITING", "OFFERED"], "สถานะ"); INFO.push(`K-13: runWaitlistOffers ${fmt(r).slice(0, 160)}`);
  });
  await st("Q-1", "ℹ️ ข้อมูล r1: grantFromBlockInTx (แม่แบบโควตา) ทีละรอบใน tx เดียว [รอบนับที่นั่ง, รอบเตียง] — บันทึกผลจริง · ต้องไม่มีโควตาค้างครึ่งเดียว (ทั้ง tx สำเร็จหรือย้อนทั้งหมด)", async () => {
    needSetup(); const d = await kDep("2027-05-21"); const s1 = await mkSeatDep(KP as Prod, "2027-05-21", { hm: "07:00" }); const acc = ACC || (await mkAcc());
    const r = await inTx(async (tx) => { const out: unknown[] = []; for (const dep of [s1, d]) out.push(await trf("grantFromBlockInTx")(tx, SC(), { departureId: dep, agentAccountId: acc, qtyWanted: 2, releaseAt: "2027-05-15T00:00:00.000Z", blockId: rid("blk") })); return { ok: true, out }; });
    const rows = await n1(`SELECT count(*)::int AS n FROM "AgentAllotment" WHERE "slotId" = ANY($1::text[])`, [[s1, d]]);
    INFO.push(`Q-1: grantFromBlockInTx [ที่นั่ง, เตียง] ⇒ ${fmt(r).slice(0, 220)} · แถวโควตา ${rows} · reserved ที่นั่ง ${String((await depRow(s1)).reserved)} เตียง ${String((await depRow(d)).reserved)}`);
    eq((await depRow(d)).reserved, 0, "รอบเตียงไม่ถูกกันที่");
    ok(r.ok === true ? rows >= 1 : rows === 0 && (await depRow(s1)).reserved === 0, "โควตาค้างครึ่งเดียว");
  });
  groupLine("K");

  // ═══════════════ L L1.2 เห็นรอบที่ L1.3 สร้าง ═══════════════
  section("L", "previewImpact/publish ของ L1.2 กับรอบที่ L1.3 สร้าง (รวม BLOCKED) — ข้อคงที่ผ่าน ไม่ใช่ INTEGRITY · ย้ายตามได้");
  await st2("L-1", "รอบที่ createDeparture สร้าง (มี X1/บน BLOCKED) ⇒ previewImpact ร่าง v2: action REPOINT reason null (ไม่ใช่ INTEGRITY) · เผยแพร่ v2 ⇒ รอบถูกย้ายไป v2 · ข้อคงที่ §2.2 เทียบ v2 (แถวเพิ่ม = FREE)", async () => {
    needSetup(); const v = await mkVes("L1", { muts: [{ op: "add", cabin: "S1", code: "x", kind: "EXTRA" }] }); const p = await mkProd({ vesselId: v.vessel });
    const id = String(okR(await create(p, "2027-05-10"), "create").id);
    const pv = await wrap(DPL?.previewImpact as AnyFn, "previewImpact", [OA(), { unitId: uA, versionId: v2of(v).versionId, effectiveFrom: EFF2 }]);
    const e = asArr(R(pv.report).departures).find((x) => x.departureId === id) ?? {}; eq([e.action, e.reason ?? null], ["REPOINT", null], "preview");
    const r = await wrap(DPL?.publishVersion as AnyFn, "publishVersion", [OA(), { unitId: uA, versionId: v2of(v).versionId, expectedRevision: Number((await q<{ r: number }>(`SELECT revision AS r FROM "VesselDeckPlanVersion" WHERE id = $1`, [v2of(v).versionId]))[0]?.r ?? 0), idempotencyKey: `qc-${hex(8)}`, effectiveFrom: EFF2, pin: [] }]);
    okR(r, "publish"); eq(strs(r.repointed), [id], "repointed"); await bInv(id, v2of(v).versionId, v.vessel);
  });
  await st2("L-2", "r1 OQ1 กับกฎซ้ำ: กฎซ้ำสร้าง 4 รอบ (20 · 27 เม.ย. · 4 · 11 พ.ค.) บน v1 (ร่าง v2 เริ่ม 1 พ.ค.) → เผยแพร่ v2 ⇒ repointed = 2 รอบ พ.ค. ครบ · เม.ย. คง v1 · ข้อคงที่ทุกรอบ", async () => {
    needSetup(); const v = await mkVes("L2", { muts: [{ op: "addCabin", code: "S9", berths: BUNK }] }); const p = await mkProd({ vesselId: v.vessel });
    const r = okR(await mat(p, String(okR(await mkSched(p, ["2027-04-20", "2027-04-27", "2027-05-04", "2027-05-11"]), "sched").id)), "materialize"); eq(strs(r.created).length, 4, "created");
    const ds = await depsOf(p.id); const may = ds.filter((d) => String(d.d) >= EFF2).map((d) => String(d.id));
    const pub = await wrap(DPL?.publishVersion as AnyFn, "publishVersion", [OA(), { unitId: uA, versionId: v2of(v).versionId, expectedRevision: Number((await q<{ r: number }>(`SELECT revision AS r FROM "VesselDeckPlanVersion" WHERE id = $1`, [v2of(v).versionId]))[0]?.r ?? 0), idempotencyKey: `qc-${hex(8)}`, effectiveFrom: EFF2, pin: [] }]);
    okR(pub, "publish"); eq(sorted(strs(pub.repointed)), sorted(may), "repointed");
    for (const d of ds) await bInv(String(d.id), String(d.d) >= EFF2 ? v2of(v).versionId : v.v1.versionId, v.vessel);
  });
  groupLine("L");

  // ═══════════════ X พร้อมกัน ═══════════════
  section("X", "สองการเชื่อมต่อจริง + ตัวขวาง: สร้างรอบ ∥ เผยแพร่ / เลิกใช้ / เก็บเรือ / บันทึกร่าง / setProductVessel / ทางนับที่นั่ง · เรือซ้อนทริป · 50 คำขอ · ทรัพยากร");
  const DEAD: string[] = [];
  const noBusyDead = (r: Rec, what: string) => { const s = JSON.stringify(r); if (/40P01|deadlock/i.test(s)) { DEAD.push(what); throw new AssertFail(`${what}: 40P01 ${s.slice(0, 120)}`); } };
  const revOf = async (vid: string) => Number((await q<{ r: number }>(`SELECT revision AS r FROM "VesselDeckPlanVersion" WHERE id = $1`, [vid]))[0]?.r ?? 0);
  const publishV = async (vid: string, eff = EFF2) => wrap(DPL?.publishVersion as AnyFn, "publishVersion", [OA(), { unitId: uA, versionId: vid, expectedRevision: await revOf(vid), idempotencyKey: `qc-${hex(8)}`, effectiveFrom: eff, pin: [] }]);
  const retireV = (vid: string) => wrap(DPL?.retireVersion as AnyFn, "retireVersion", [OA(), { unitId: uA, versionId: vid, idempotencyKey: `qc-${hex(8)}` }]);
  const noNullOnBound = async (productId: string) => eq(await n1(`SELECT count(*)::int AS n FROM "TripDeparture" d JOIN "TripProduct" p ON p.id = d."productId" WHERE p.id = $1 AND p."vesselId" IS NOT NULL AND (d."deckPlanVersionId" IS NULL OR d."vesselId" IS DISTINCT FROM p."vesselId")`, [productId]), 0, "รอบ deckPlanVersionId NULL/เรือคนละลำ บนสินค้าที่ผูกเรือ");
  await st2("X-1", "สร้างรอบค้างหลังล็อกเรือ (ตัวขวางถือ TripProduct) ∥ เผยแพร่ v2 (เริ่ม 1 พ.ค. ≤ วันรอบ) ⇒ เผยแพร่รอ (ผู้รอทั้งสาย 2) · ปล่อย ⇒ รอบชี้ v1 แล้วถูกเผยแพร่ย้ายไป v2 (OQ1 · ไม่มี repoint หลังสร้าง) · ข้อคงที่ · ไม่มี 40P01", async () => {
    needSetup(); const v = await mkVes("X1", { muts: [{ op: "add", cabin: "S1", code: "x", kind: "EXTRA" }] }); const p = await mkProd({ vesselId: v.vessel });
    const b = await blocker(`SELECT id FROM "TripProduct" WHERE id = $1 FOR UPDATE`, [p.id]); let rc: Rec = {}, rp: Rec = {};
    try {
      const pc = create(p, "2027-05-10"); ok((await waitBlocked(await pidOf(b), 1)) >= 1, "สร้างรอบไม่รอสินค้า");
      const pp = publishV(v2of(v).versionId); ok((await waitBlocked(await pidOf(b), 2)) >= 2, "เผยแพร่ไม่รอเรือ (สร้างรอบไม่ได้ถือ Vessel SHARE?)");
      await release(b); rc = await withTimeout(pc, 30_000, "create"); rp = await withTimeout(pp, 30_000, "publish");
    } finally { await release(b); }
    noBusyDead(rc, "create"); noBusyDead(rp, "publish"); const id = String(okR(rc, "create").id); okR(rp, "publish");
    eq(strs(rp.repointed), [id], "เผยแพร่ย้ายรอบใหม่"); await bInv(id, v2of(v).versionId, v.vessel);
  });
  await st2("X-2", "สลับลำดับ: เผยแพร่ v2 ได้คิวเรือก่อน (ตัวขวางถือ Vessel FOR UPDATE · คิว FIFO) ∥ สร้างรอบ ⇒ สร้างรอบเห็น v2 ⇒ ชี้ v2 ตรง · ข้อคงที่", async () => {
    needSetup(); const v = await mkVes("X2", { muts: [{ op: "add", cabin: "S1", code: "x", kind: "EXTRA" }] }); const p = await mkProd({ vesselId: v.vessel });
    const b = await blocker(`SELECT id FROM "Vessel" WHERE id = $1 FOR UPDATE`, [v.vessel]); let rc: Rec = {}, rp: Rec = {};
    try {
      const pp = publishV(v2of(v).versionId); ok((await waitBlocked(await pidOf(b), 1)) >= 1, "เผยแพร่ไม่รอ");
      const pc = create(p, "2027-05-10"); ok((await waitBlocked(await pidOf(b), 2)) >= 2, "สร้างรอบไม่รอเรือ");
      await release(b); rp = await withTimeout(pp, 30_000, "publish"); rc = await withTimeout(pc, 30_000, "create");
    } finally { await release(b); }
    okR(rp, "publish"); await bInv(String(okR(rc, "create").id), v2of(v).versionId, v.vessel);
  });
  await st2("X-3", "สร้างรอบ ∥ เลิกใช้: (ก) เลิกใช้ v2 ได้คิวก่อน ⇒ รอบ 10 พ.ค. ชี้ v1 (ไม่ชี้ RETIRED) · (ข) เรือมีผังเดียว เลิกใช้ v1 ก่อน ⇒ สร้างรอบ NO_DECKPLAN", async () => {
    needSetup();
    const v = await mkVes("X3A", { muts: [{ op: "addCabin", code: "S9", berths: BUNK }], pub2: true }); const p = await mkProd({ vesselId: v.vessel });
    let b = await blocker(`SELECT id FROM "Vessel" WHERE id = $1 FOR UPDATE`, [v.vessel]); let rr: Rec = {}, rc: Rec = {};
    try { const pr = retireV(v2of(v).versionId); await mustWait(b, 1); const pc = create(p, "2027-05-10"); await mustWait(b, 2); await release(b); rr = await withTimeout(pr, 30_000, "retire"); rc = await withTimeout(pc, 30_000, "create"); } finally { await release(b); }
    okR(rr, "retire"); await bInv(String(okR(rc, "create").id), v.v1.versionId, v.vessel);
    const w = await mkVes("X3B"); const pw = await mkProd({ vesselId: w.vessel });
    b = await blocker(`SELECT id FROM "Vessel" WHERE id = $1 FOR UPDATE`, [w.vessel]);
    try { const pr = retireV(w.v1.versionId); await mustWait(b, 1); const pc = create(pw, "2027-05-10"); await mustWait(b, 2); await release(b); rr = await withTimeout(pr, 30_000, "retire"); rc = await withTimeout(pc, 30_000, "create"); } finally { await release(b); }
    okR(rr, "retire v1"); failR(rc, "NO_DECKPLAN", "ไม่มีผังเหลือ"); eq((await depsOf(pw.id)).length, 0, "ไม่มีรอบ");
  });
  await st2("X-4", "สร้างรอบ ∥ เก็บเรือ: (ก) เก็บก่อน ⇒ สร้างรอบ VESSEL_ARCHIVED · (ข) สร้างก่อน ⇒ เก็บไม่ได้ VESSEL_IN_USE (m) · ไม่มี 40P01", async () => {
    needSetup();
    const ua = async (vid: string) => (await q<{ u: string }>(`SELECT to_char("updatedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS u FROM "Vessel" WHERE id = $1`, [vid]))[0]?.u ?? "";
    const arch = async (vid: string) => wrap(VES?.setVesselStatus as AnyFn, "setVesselStatus", [OA(), { unitId: uA, vesselId: vid, status: "ARCHIVED", expectedUpdatedAt: await ua(vid) }]);
    const a = await mkVes("X4A"); const pa = await mkProd({ vesselId: a.vessel });
    let b = await blocker(`SELECT id FROM "Vessel" WHERE id = $1 FOR UPDATE`, [a.vessel]); let r1: Rec = {}, r2: Rec = {};
    try { const ps = arch(a.vessel); await mustWait(b, 1); const pc = create(pa, "2027-05-10"); await mustWait(b, 2); await release(b); r1 = await withTimeout(ps, 30_000, "archive"); r2 = await withTimeout(pc, 30_000, "create"); } finally { await release(b); }
    okR(r1, "เก็บ"); failR(r2, "VESSEL_ARCHIVED", "สร้างหลังเก็บ");
    const c = await mkVes("X4B"); const pc2 = await mkProd({ vesselId: c.vessel });
    b = await blocker(`SELECT id FROM "Vessel" WHERE id = $1 FOR UPDATE`, [c.vessel]);
    try { const pc = create(pc2, "2027-05-10"); await mustWait(b, 1); const ps = arch(c.vessel); await mustWait(b, 2); await release(b); r2 = await withTimeout(pc, 30_000, "create"); r1 = await withTimeout(ps, 30_000, "archive"); } finally { await release(b); }
    okR(r2, "สร้างก่อน"); failR(r1, "VESSEL_IN_USE", "เก็บหลังสร้าง");
  });
  await st2("X-5", "สร้างรอบ ∥ บันทึกร่างผัง (ตัวขวางถือ Vessel FOR SHARE + แถวร่าง FOR UPDATE แบบ saveDraft) ⇒ สร้างรอบไม่รอ (จบใน 5 วิ) · รอบไม่ชี้ร่าง", async () => {
    needSetup(); const v = await mkVes("X5", { muts: [{ op: "add", cabin: "S1", code: "x", kind: "EXTRA" }] }); const p = await mkProd({ vesselId: v.vessel });
    const b = await blocker(`SELECT id FROM "Vessel" WHERE id = $1 FOR SHARE`, [v.vessel]); await b.query(`SELECT id FROM "VesselDeckPlanVersion" WHERE id = $1 FOR UPDATE`, [v2of(v).versionId]);
    try { const id = String(okR(await withTimeout(create(p, "2027-05-10"), 5000, "create ขณะบันทึกร่าง"), "create").id); await bInv(id, v.v1.versionId, v.vessel); } finally { await release(b); }
  });
  await st2("X-6", "สร้างรอบ ∥ setProductVessel เปลี่ยนเรือ (คิวที่แถวสินค้า): (ก) เปลี่ยนก่อน ⇒ สร้างรอบ BUSY (M1 อ่านซ้ำ) หรือ ok บนเรือใหม่ · (ข) สร้างก่อน ⇒ เปลี่ยน PRODUCT_HAS_DEPARTURES · ทั้งสอง: ไม่มีรอบเรือหนึ่งผังอีกลำ/ไม่มี NULL", async () => {
    needSetup(); const a = await mkVes("X6A"), w = await mkVes("X6W");
    const run = async (first: "spv" | "create") => {
      const p = await mkProd({ vesselId: a.vessel }); const b = await blocker(`SELECT id FROM "TripProduct" WHERE id = $1 FOR UPDATE`, [p.id]);
      let rs: Rec = {}, rc: Rec = {};
      try {
        const f1 = first === "spv" ? spv(OA(), { unitId: uA, productId: p.id, vesselId: w.vessel }) : create(p, "2027-05-10");
        await mustWait(b, 1);
        const f2 = first === "spv" ? create(p, "2027-05-10") : spv(OA(), { unitId: uA, productId: p.id, vesselId: w.vessel });
        await mustWait(b, 2); await release(b);
        const [x, y] = await withTimeout(Promise.all([f1, f2]), 30_000, "แข่ง"); if (first === "spv") { rs = x; rc = y; } else { rc = x; rs = y; }
      } finally { await release(b); }
      noBusyDead(rc, "create"); noBusyDead(rs, "spv"); await noNullOnBound(p.id); return { p, rs, rc };
    };
    const g1 = await run("spv"); okR(g1.rs, "(ก) เปลี่ยน"); ok(g1.rc.code === "BUSY" || g1.rc.ok === true, `(ก) สร้างรอบ: ${fmt(g1.rc)}`);
    if (g1.rc.ok === true) await bInv(String(g1.rc.id), w.v1.versionId, w.vessel);
    const g2 = await run("create"); okR(g2.rc, "(ข) สร้าง"); failR(g2.rs, "PRODUCT_HAS_DEPARTURES", "(ข) เปลี่ยน");
  });
  await st2("X-7", "M1 ทางนับที่นั่ง ∥ ผูกเรือ: สินค้าไม่ผูก · (ก) ผูกก่อน ⇒ สร้างรอบนับที่นั่ง (capacity 20) ล้ม (BUSY/INVALID_INPUT) · (ข) สร้างก่อน ⇒ ผูก PRODUCT_HAS_DEPARTURES · กฎซ้ำนับที่นั่ง ∥ ผูก ⇒ ไม่มีรอบ NULL บนสินค้าที่ผูกเรือ", async () => {
    needSetup(); const v = await mkVes("X7");
    const run = async (first: "spv" | "create", seat: (p: Prod) => Promise<Rec>) => {
      const p = await mkProd(); const b = await blocker(`SELECT id FROM "TripProduct" WHERE id = $1 FOR UPDATE`, [p.id]); let rs: Rec = {}, rc: Rec = {};
      try {
        const f1 = first === "spv" ? spv(OA(), { unitId: uA, productId: p.id, vesselId: v.vessel }) : seat(p); await mustWait(b, 1);
        const f2 = first === "spv" ? seat(p) : spv(OA(), { unitId: uA, productId: p.id, vesselId: v.vessel }); await mustWait(b, 2); await release(b);
        const [x, y] = await withTimeout(Promise.all([f1, f2]), 30_000, "แข่ง"); if (first === "spv") { rs = x; rc = y; } else { rc = x; rs = y; }
      } finally { await release(b); }
      await noNullOnBound(p.id); return { rs, rc };
    };
    const one = (p: Prod) => create(p, "2027-05-10", { capacity: 20 });
    const a = await run("spv", one); okR(a.rs, "(ก) ผูก"); failR(a.rc, ["BUSY", "INVALID_INPUT"], "(ก) สร้างนับที่นั่ง");
    const c = await run("create", one); okR(c.rc, "(ข) สร้าง"); failR(c.rs, "PRODUCT_HAS_DEPARTURES", "(ข) ผูก");
    const sch = async (p: Prod) => { const s = await tcall("createSchedule", OA(), { unitId: uA, productId: p.id, optionId: p.opt, rule: { kind: "DATES", dates: ["2027-05-12", "2027-05-19"] }, exceptions: [], departTimeMin: 480, capacity: 20, dateFrom: "2027-05-12", dateTo: "2027-05-19" }, { now: NOW }); return s.ok === true ? mat(p, String(s.id)) : s; };
    await run("spv", sch);
  });
  await st2("X-8", "เรือลำเดียว สองสินค้า เวลาซ้อน พร้อมกัน ⇒ หนึ่งสำเร็จ อีกหนึ่ง RESOURCE_CLASH · แถวเตียงชุดเดียว", async () => {
    needSetup(); const v = await mkVes("X8"); const p1 = await mkProd({ vesselId: v.vessel }), p2 = await mkProd({ vesselId: v.vessel });
    const rs = await withTimeout(Promise.all([create(p1, "2027-05-10"), create(p2, "2027-05-10", { hm: 600 })]), 30_000, "แข่ง");
    eq(sorted(rs.map((r) => (r.ok === true ? "OK" : String(r.code)))), ["OK", "RESOURCE_CLASH"], "ผล");
    eq((await unitCount(p1.id)) + (await unitCount(p2.id)), 14, "แถวเตียงชุดเดียว");
  });
  await st2("X-9", "50 คำขอสร้างรอบ (สินค้าเดียว วัน/เวลาเดียวกัน) ⇒ 1 รอบ · ที่เหลือ DUPLICATE_DEPARTURE (หรือ RESOURCE_CLASH) · แถวเตียงชุดเดียว · ไม่มี 40P01", async () => {
    needSetup(); const v = await mkVes("X9"); const p = await mkProd({ vesselId: v.vessel });
    const rs = await withTimeout(Promise.all(Array.from({ length: 50 }, () => create(p, "2027-05-10").catch((e) => ({ ok: false, code: `THROW ${errMsg(e)}` }) as Rec))), 120_000, "50 คำขอ");
    const codes = rs.map((r) => (r.ok === true ? "OK" : String(r.code)));
    eq([codes.filter((c) => c === "OK").length, codes.filter((c) => c !== "OK" && c !== "DUPLICATE_DEPARTURE" && c !== "RESOURCE_CLASH")], [1, []], `ผล ${[...new Set(codes)].join(",")}`);
    eq([(await depsOf(p.id)).length, await unitCount(p.id)], [1, 14], "รอบ/แถว");
  });
  await st2("X-10", "เรือซ้อนทริป 50 สินค้า (ผูกเรือลำเดียว) เวลาเดียวกัน พร้อมกัน ⇒ 1 รอบ · 49 RESOURCE_CLASH · ไม่มี 40P01", async () => {
    needSetup(); const v = await mkVes("X10"); const ps: Prod[] = []; for (let i = 0; i < 50; i++) ps.push(await mkProd({ vesselId: v.vessel }));
    const rs = await withTimeout(Promise.all(ps.map((p) => create(p, "2027-05-10").catch((e) => ({ ok: false, code: `THROW ${errMsg(e)}` }) as Rec))), 120_000, "50 สินค้า");
    const codes = rs.map((r) => (r.ok === true ? "OK" : String(r.code)));
    eq([codes.filter((c) => c === "OK").length, codes.filter((c) => c === "RESOURCE_CLASH").length], [1, 49], `ผล ${[...new Set(codes)].join(",")}`);
  });
  await st2("X-11", "ต่อทริป: A 10 พ.ค. 08:00 (3 คืน ⇒ ถึง 13 พ.ค. 08:00) · B ออก 13 พ.ค. 08:00 พอดี ⇒ ok · C ออก 13 พ.ค. 07:59 (ซ้อน 1 นาที) ⇒ RESOURCE_CLASH", async () => {
    needSetup(); const v = await mkVes("X11"); const a = await mkProd({ vesselId: v.vessel }), b = await mkProd({ vesselId: v.vessel }), c = await mkProd({ vesselId: v.vessel });
    okR(await create(a, "2027-05-10"), "A"); okR(await create(b, "2027-05-13"), "B ต่อพอดี"); failR(await create(c, "2027-05-13", { hm: 479 }), "RESOURCE_CLASH", "C ซ้อน 1 นาที");
  });
  await st2("X-12", "r1 มีลำดับ: (ก) สร้างรอบค้างที่สินค้า (ถือ Vessel SHARE) → setResourceActive(false) ของทรัพยากรเรือ (ไม่ต้องรอ · จบเอง RESOURCE_IN_USE) → ปล่อย ⇒ สร้างรอบ ok + จองทรัพยากรเรือ · (ข) เช่นเดียวกันกับ updateVessel เปลี่ยนทรัพยากร (รอ Vessel FOR UPDATE) ⇒ VESSEL_IN_USE · ไม่มี 40P01", async () => {
    needSetup(); const sra = RESI.mod?.setResourceActive; if (typeof sra !== "function") throw new AssertFail("ไม่มี setResourceActive");
    const v = await mkVes("X12"); const p = await mkProd({ vesselId: v.vessel }), p2 = await mkProd({ vesselId: v.vessel });
    let b = await blocker(`SELECT id FROM "TripProduct" WHERE id = $1 FOR UPDATE`, [p.id]); let rc: Rec = {}, rr: Rec = {};
    try {
      const pc = create(p, "2027-05-10"); await mustWait(b, 1);
      // setResourceActive ล็อก TripResource FOR UPDATE · สร้างรอบยังไม่ถึงชั้นทรัพยากร (ค้างที่สินค้า) ⇒ ไม่ต้องรอ — ต้องจบเองทันทีด้วย RESOURCE_IN_USE (เรือ ACTIVE ผูกอยู่) ไม่ค้าง/ไม่ deadlock
      rr = await withTimeout(wrap(sra as AnyFn, "setResourceActive", [OA(), { unitId: uA, resourceId: v.resourceId, active: false }]), 10_000, "setResourceActive ขณะสร้างรอบค้าง");
      await release(b); rc = await withTimeout(pc, 30_000, "create");
    } finally { await release(b); }
    noBusyDead(rc, "create"); noBusyDead(rr, "setResourceActive");
    const id = String(okR(rc, "create").id); eq(await resUses(id), [v.resourceId], "ทรัพยากรเรือ"); failR(rr, "RESOURCE_IN_USE", "ปิดใช้ทรัพยากรเรือ");
    const r2 = await mkRes(); const ua = (await q<{ u: string }>(`SELECT to_char("updatedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS u FROM "Vessel" WHERE id = $1`, [v.vessel]))[0]?.u ?? "";
    b = await blocker(`SELECT id FROM "TripProduct" WHERE id = $1 FOR UPDATE`, [p2.id]); let c2: Rec = {}, u2: Rec = {};
    try {
      const pc = create(p2, "2027-05-20"); await mustWait(b, 1);
      const pu = wrap(VES?.updateVessel as AnyFn, "updateVessel", [OA(), { unitId: uA, vesselId: v.vessel, expectedUpdatedAt: ua, resource: { mode: "LINK", resourceId: r2 } }]); await mustWait(b, 2);
      await release(b); c2 = await withTimeout(pc, 30_000, "create 2"); u2 = await withTimeout(pu, 30_000, "updateVessel");
    } finally { await release(b); }
    noBusyDead(c2, "create 2"); noBusyDead(u2, "updateVessel");
    eq(await resUses(String(okR(c2, "create 2").id)), [v.resourceId], "ทรัพยากรของรอบ 2"); ok(u2.ok === false, `updateVessel ควรถูกปฏิเสธเพราะมีรอบอนาคต: ${fmt(u2)}`);
    INFO.push(`X-12: updateVessel ${String(u2.code)} · setResourceActive ${String(rr.code)}`);
  });
  groupLine("X");

  // ═══════════════ T แยกร้าน/หน่วย/สิทธิ์ ═══════════════
  section("T", "ร้าน B / หน่วยอื่น / สิทธิ์ สร้างรอบ");
  await st2("T-1", "ร้าน B: createDeparture ด้วยสินค้า A ⇒ NOT_FOUND · สินค้า B ที่ vesselId ชี้เรือร้าน A (ข้อมูลผิด) ⇒ NOT_FOUND/ไม่สร้าง · ไม่มีแถวของ A เปลี่ยน · รอบที่ B สร้างบนเรือ B มี TripUnit tenantId/unitId ของ B", async () => {
    needSetup(); const va = await mkVes("T1A"); const pa = await mkProd({ vesselId: va.vessel });
    failR(await create(pa, "2027-05-10", { ctx: cx("ob"), unitId: uB }), "NOT_FOUND", "สินค้า A");
    const pb = await mkProd({ t: tB, u: uB, vesselId: va.vessel }); const r = await create(pb, "2027-05-10");
    ok(r.ok === false, `สินค้า B ชี้เรือ A สร้างได้: ${fmt(r)}`); eq([(await depsOf(pa.id)).length, (await depsOf(pb.id)).length], [0, 0], "ไม่เขียน");
    const vb = await mkVes("T1B", { t: tB, u: uB }); const pb2 = await mkProd({ t: tB, u: uB, vesselId: vb.vessel });
    const id = String(okR(await create(pb2, "2027-05-10"), "B บนเรือ B").id); await bInv(id, vb.v1.versionId, vb.vessel);
  });
  await st2("T-2", "หน่วยอื่นในร้านเดียว: สินค้าหน่วย uA2 ผูกเรือหน่วย uA (ข้อมูลผิด) ⇒ ไม่สร้าง · unitId uA2 กับสินค้า uA ⇒ NOT_FOUND", async () => {
    needSetup(); const v = await mkVes("T2"); const p = await mkProd({ vesselId: v.vessel }), p2 = await mkProd({ u: uA2, vesselId: v.vessel });
    failR(await create(p, "2027-05-10", { unitId: uA2 }), "NOT_FOUND", "หน่วยผิด");
    ok((await create(p2, "2027-05-10")).ok === false, "สินค้า uA2 บนเรือ uA สร้างได้"); eq((await depsOf(p2.id)).length, 0, "ไม่มีรอบ");
  });
  await st2("T-3", "สิทธิ์: STAFF ไม่มีสิทธิ์ ⇒ FORBIDDEN · มีแค่ trips.product.edit ⇒ FORBIDDEN (สร้างรอบ) · trips.departure.edit ⇒ ok", async () => {
    needSetup(); const v = await mkVes("T3"); const p = await mkProd({ vesselId: v.vessel });
    failR(await create(p, "2027-05-10", { ctx: cx("none") }), "FORBIDDEN", "none"); failR(await create(p, "2027-05-11", { ctx: cx("pedit") }), "FORBIDDEN", "product.edit");
    okR(await create(p, "2027-05-12", { ctx: cx("dedit") }), "departure.edit");
  });
  groupLine("T");

  // ═══════════════ N สินค้าไม่ผูกเรือ = ทางเดิม (R4) ═══════════════
  section("N", "สินค้า LIVEABOARD ไม่ผูกเรือ = โหมดนับที่นั่ง (OQ2) · รหัสใหม่ · ขอบเขต");
  await st("N-1", "LIVEABOARD ไม่ผูกเรือ: createDeparture capacity 20 ⇒ ok · ไม่มี TripUnit · deckPlanVersionId null · placeHold ⇒ ok (ขายที่นั่งได้)", async () => {
    needSetup(); const p = await mkProd();
    const id = String(okR(await create(p, "2027-05-10", { capacity: 20 }), "create").id);
    eq([(await depRow(id)).v, (await unitsOfDep(id)).length, (await depRow(id)).capacity], [null, 0, 20], "นับที่นั่ง");
    eq((await tsoft("placeHold", SC(), { departureId: id, qty: 2, idempotencyKey: key() })).ok, true, "placeHold");
  });
  await st("N-2", "กฎซ้ำของ LIVEABOARD ไม่ผูกเรือ (capacity 12) ⇒ สร้างรอบนับที่นั่ง capacity 12 · ไม่มี TripUnit", async () => {
    needSetup(); const p = await mkProd();
    const s = okR(await tcall("createSchedule", OA(), { unitId: uA, productId: p.id, optionId: p.opt, rule: { kind: "DATES", dates: ["2027-05-10", "2027-05-17"] }, exceptions: [], departTimeMin: 480, capacity: 12, dateFrom: "2027-05-10", dateTo: "2027-05-17" }, { now: NOW }), "sched");
    eq(strs(okR(await mat(p, String(s.id)), "materialize").created).length, 2, "created");
    eq([(await depsOf(p.id)).map((d) => [d.capacity, d.v]), await unitCount(p.id)], [[[12, null], [12, null]], 0], "รอบ");
  });
  await st2("N-3", "รหัสใหม่ใน TRIP_DEPARTURE_ERROR_CODES (NO_DECKPLAN BERTH_MODE VESSEL_ARCHIVED VESSEL_NO_RESOURCE PRODUCT_HAS_DEPARTURES) · deckplan.ts ส่งออก publishedOf (SN-8) · facade ส่งออก setProductVessel", () => {
    eq(NEW_CODES.filter((c) => !depCodes.includes(c)), [], "รหัสที่ขาด");
    ok(typeof DPL?.publishedOf === "function", "deckplan ไม่ส่งออก publishedOf"); ok(typeof TR?.setProductVessel === "function", "facade ไม่มี setProductVessel");
  });
  await st("N-4", "ℹ️ scope: ไฟล์ต้องห้าม §5 ไม่ต่างจาก merge-base (vessel.ts deckplan-core.ts plan-core.ts snapshot.ts cancel-departure* booking* quota.ts import* jobs.ts public* json-schemas.ts core/** agency/** platform/** migrations schema)", () => scopeInfo("N-4", () => {
    const base = git(["merge-base", "HEAD", "session/trips"]).trim();
    const paths = [`${TM}liveaboard/vessel.ts`, `${TM}liveaboard/deckplan-core.ts`, `${TM}liveaboard/plan-core.ts`, `${TM}snapshot.ts`, `${TM}quota.ts`, `${TM}jobs.ts`, `${TM}json-schemas.ts`, "src/lib/core", "src/lib/modules/agency", "src/lib/platform", "prisma"];
    const ch = git(["diff", "--name-only", base, "--", ...paths]).split("\n").filter(Boolean);
    const pat = git(["diff", "--name-only", base, "--", TM]).split("\n").filter((f) => /\/(cancel-departure|booking|import|public|onboarding)[^/]*\.ts$/.test(f));
    if ([...ch, ...pat].length) throw new Error([...ch, ...pat].join(", "));
  }));
  const PIN_SQL: Record<string, number> = { placeHold: 17, convertHold: 7, moveSold: 17 }; // r1: ตรึงค่าที่วัดบน e6c4666f1 (2 รอบเท่ากัน) — ไม่ได้วัดบน session/trips (ทรีอื่นห้ามแตะ) · เปลี่ยน = ทางเดิมของรอบนับที่นั่งเปลี่ยน ต้องมีเหตุ
  await st2("N-5", "r1 สินค้าไม่ผูกเรือ = ทางเดิมจริง: ทางสำเร็จ placeHold · convertHold · moveSold บนรอบนับที่นั่ง — ไม่มีคำสั่งอ่าน deckPlanVersionId เพิ่ม (มีได้เฉพาะในคำสั่ง UPDATE ตัวนับ) · จำนวนคำสั่ง SQL ตรึงค่าปัจจุบัน (ใบนี้: ทางสำเร็จไม่มีคำสั่งเพิ่ม)", async () => {
    needSetup(); const p = await SEATP(); const d = await mkSeatDep(p, "2027-05-22", { hm: "03:00" }), src = await mkSeatDep(p, "2027-05-23", { sold: 4, hm: "03:00" });
    await tsoft("placeHold", SC(), { departureId: d, qty: 1, idempotencyKey: key() }); // อุ่นแคชค่าตั้ง
    const measure = async (name: string, f: () => Promise<Rec>): Promise<{ n: number; extra: number; r: Rec }> => { sqlLog.length = 0; logging = true; let r: Rec; try { r = await f(); } finally { logging = false; } return { n: sqlLog.length, extra: sqlLog.filter((x) => /deckPlanVersionId/.test(x) && !/^\s*UPDATE/i.test(x)).length, r }; };
    const h = await measure("placeHold", () => tsoft("placeHold", SC(), { departureId: d, qty: 1, idempotencyKey: key() }));
    const c = await measure("convertHold", () => tsoft("convertHold", SC(), { holdId: String(R(h.r.value).holdId) }));
    const m = await measure("moveSold", () => tsoft("moveSold", SC(), { fromDepartureId: src, toDepartureId: d, qty: 1 }));
    for (const [n, x] of [["placeHold", h], ["convertHold", c], ["moveSold", m]] as const) eq([x.r.ok, x.extra], [true, 0], `${n}: ผล/คำสั่งอ่าน deckPlanVersionId`);
    INFO.push(`N-5: SQL ทางสำเร็จ placeHold ${h.n} · convertHold ${c.n} · moveSold ${m.n}`);
    for (const [n, x] of [["placeHold", h], ["convertHold", c], ["moveSold", m]] as const) if ((PIN_SQL[n] ?? -1) >= 0) eq(x.n, PIN_SQL[n], `${n}: จำนวน SQL`);
  });
  await st2("N-6", "r1 รหัสล้มเดิมบนรอบนับที่นั่งไม่เปลี่ยน: ที่ไม่พอ ⇒ SOLD_OUT · รอบ CLOSED ⇒ SLOT_CLOSED (reason ไม่ใช่ BERTH_MODE) · ย้ายเข้ารอบเต็ม ⇒ SOLD_OUT · เอเจนซี่เกินเพดาน ⇒ ไม่ใช่ BERTH_MODE · join รอบที่ยังว่าง ⇒ รหัสเดิม (ไม่ใช่ BERTH_MODE)", async () => {
    needSetup(); const p = await SEATP(); const acc = ACC || (await mkAcc());
    const small = await mkSeatDep(p, "2027-05-24", { capacity: 2, hm: "03:00" }), cl = await mkSeatDep(p, "2027-05-25", { status: "CLOSED", hm: "03:00" }), full = await mkSeatDep(p, "2027-05-26", { capacity: 2, sold: 2, status: "FULL", hm: "03:00" }), src = await mkSeatDep(p, "2027-05-27", { sold: 2, hm: "03:00" }), open = await mkSeatDep(p, "2027-05-28", { hm: "03:00" });
    const a = await tsoft("placeHold", SC(), { departureId: small, qty: 3, idempotencyKey: key() }); failR(a, "SOLD_OUT", "ที่ไม่พอ");
    const b = await tsoft("placeHold", SC(), { departureId: cl, qty: 1, idempotencyKey: key() }); failR(b, "SLOT_CLOSED", "CLOSED"); ok(reasonOf(b) !== "BERTH_MODE", "CLOSED ได้ BERTH_MODE");
    failR(await tsoft("moveSold", SC(), { fromDepartureId: src, toDepartureId: full, qty: 1 }), "SOLD_OUT", "ย้ายเข้ารอบเต็ม");
    const ag = await inTx(async (tx) => trf("agentHoldInTx")(tx, AGX(acc), { departureId: open, qty: 3, idempotencyKey: key(), policy: { ...POL(acc), maxSeats: 1 } }, await pols([open])) as Promise<unknown>);
    ok(ag.ok === false && reasonOf(ag) !== "BERTH_MODE", `เอเจนซี่เกินเพดาน: ${fmt(ag)}`);
    const j = await tsoft("joinWaitlist", PUB(), { departureId: open, qty: 1, partyId: await mkParty(), idempotencyKey: key() }); ok(j.ok === false && reasonOf(j) !== "BERTH_MODE", `join ว่าง: ${fmt(j)}`);
    INFO.push(`N-6: เอเจนซี่เกินเพดาน ${String(ag.code)} · join รอบว่าง ${String(j.code)}`);
  });
  const unassign = (depId: string, resourceId: string) => tcall("unassignResource", OA(), { unitId: uA, departureId: depId, resourceId });
  await st("N-7", "r2 รอบนับที่นั่ง: ถอนทรัพยากร BOAT (ของเรือลำหนึ่ง) และ VAN ออกได้ตามเดิม (ok · ใช้ไม่ active) · ถอนซ้ำ / ทรัพยากรที่ไม่อยู่ในรอบ ⇒ NOT_FOUND เดิม", async () => {
    needSetup(); const v = await mkVes("N7"); const van = await mkRes(tA, uA, "VAN"); const p = await mkProd({ type: "TOUR" });
    const id = String(okR(await create(p, "2027-06-10", { capacity: 20, resourceIds: [v.resourceId ?? "", van] }), "create").id);
    okR(await unassign(id, v.resourceId ?? ""), "ถอน BOAT"); okR(await unassign(id, van), "ถอน VAN");
    eq(await resUses(id), [], "ไม่เหลือทรัพยากร");
    failR(await unassign(id, van), "NOT_FOUND", "ถอนซ้ำ"); failR(await unassign(id, await mkRes()), "NOT_FOUND", "ไม่อยู่ในรอบ");
  });
  await st2("K-14", "r2 รอบเตียง: ถอนทรัพยากรของเรือ ⇒ RESOURCE_IN_USE ไม่มีอะไรเปลี่ยน (ใช้ยัง active) · หลังถูกปฏิเสธ สร้างรอบซ้อนเวลาบนสินค้าอื่นของเรือเดียวกัน ⇒ RESOURCE_CLASH · ถอน VAN ของรอบเตียงได้ · ทรัพยากรที่ไม่อยู่ในรอบ ⇒ NOT_FOUND", async () => {
    needSetup(); const v = await mkVes("K14"); const van = await mkRes(tA, uA, "VAN"); const p = await mkProd({ vesselId: v.vessel }), p2 = await mkProd({ vesselId: v.vessel });
    const id = String(okR(await create(p, "2027-06-10", { resourceIds: [van] }), "create").id);
    failR(await unassign(id, v.resourceId ?? ""), "RESOURCE_IN_USE", "ถอนทรัพยากรเรือ");
    eq(await resUses(id), sorted([v.resourceId ?? "", van]), "ใช้ยังครบ");
    failR(await create(p2, "2027-06-11"), "RESOURCE_CLASH", "สร้างซ้อนเวลา");
    okR(await unassign(id, van), "ถอน VAN"); eq(await resUses(id), [v.resourceId], "เหลือทรัพยากรเรือ");
    failR(await unassign(id, await mkRes()), "NOT_FOUND", "ไม่อยู่ในรอบ"); await bInv(id, v.v1.versionId, v.vessel);
  });
  await st2("Q-2", "r2 แม่แบบโควตาเอเจนซี่ (materializeBlockById): สินค้าที่ผูกเรือ qtyPerSlot 2 และ 0 ⇒ ไม่มี AgentAllotment บนรอบเตียง · failed [] · reserved 0 · สินค้าทัวร์ qtyPerSlot 2 ⇒ รอบนับที่นั่งได้โควตาตามเดิม (created 2 · reserved 2)", async () => {
    needSetup(); const m = (await tryImport("@/lib/modules/agency/allotment")).mod?.materializeBlockById; if (typeof m !== "function") throw new AssertFail("ไม่มี materializeBlockById");
    const acc = ACC || (await mkAcc()); const v = await mkVes("Q2"); const pb = await mkProd({ vesselId: v.vessel }), pt = await mkProd({ type: "TOUR", status: "ACTIVE" });
    const bd = [String(okR(await create(pb, "2027-05-10"), "b1").id), String(okR(await create(pb, "2027-05-20"), "b2").id)];
    const sd = [await mkSeatDep(pt, "2027-05-10"), await mkSeatDep(pt, "2027-05-20")];
    const blk = async (productId: string, qty: number) => { const id = rid("blk"); await insertRow(pool, "AgentAllotmentBlock", { id, tenantId: tA, agentAccountId: acc, productKind: "TRIP", productId, qtyPerSlot: qty, releaseDaysBefore: 2, active: true, updatedAt: nowD() }); return id; };
    const run = async (id: string) => R(await (m as AnyFn)(tA, id, NOW, { aheadDays: null, actor: { kind: "SYSTEM", job: "qc.l13a1" } }));
    const b2 = await run(await blk(pb.id, 2)), b0 = await run(await blk(pb.id, 0)), t2 = await run(await blk(pt.id, 2));
    const allot = async (ids: string[]) => n1(`SELECT count(*)::int AS n FROM "AgentAllotment" WHERE "slotId" = ANY($1::text[])`, [ids]);
    eq([strs(b2.failed), strs(b0.failed), await allot(bd), (await depRow(bd[0] ?? "")).reserved, (await depRow(bd[1] ?? "")).reserved], [[], [], 0, 0, 0], `รอบเตียง ${fmt([b2, b0])}`);
    eq([t2.created, strs(t2.failed), await allot(sd), (await depRow(sd[0] ?? "")).reserved, (await depRow(sd[1] ?? "")).reserved], [2, [], 2, 2, 2], `รอบนับที่นั่ง ${fmt(t2)}`);
    for (const id of bd) await bInv(id, v.v1.versionId, v.vessel);
  });
  const PIN_SQL2: Record<string, number> = { joinWaitlist: 12, releaseOffer: 19 }; // r2: ค่าหลังใบนี้ (วัดบน 250d9c87c) — เทียบก่อนใบไม่ได้ (ทรีอื่นห้ามแตะ)
  await st2("N-8", "r2 ทางล้ม/สำเร็จของรอบนับที่นั่งหลังเปลี่ยนเป็น lockDepartureWithPlan: SOLD_OUT details.publicLeft = ที่เหลือจริง · join รอบ CLOSED ⇒ SLOT_CLOSED (ไม่ใช่ BERTH_MODE) · join รอบว่าง ⇒ STATE_CONFLICT · join รอบเต็มสำเร็จ · ปล่อยที่บนรอบเต็มที่มีแถวรอ ⇒ เสนอที่ต่อ (OFFERED) · ตรึงจำนวน SQL ของ joinWaitlist สำเร็จ และ releaseHold ที่เสนอที่", async () => {
    needSetup(); const p = await SEATP();
    const small = await mkSeatDep(p, "2027-06-01", { capacity: 3, sold: 1, hm: "03:00" }), cl = await mkSeatDep(p, "2027-06-02", { status: "CLOSED", hm: "03:00" }), open = await mkSeatDep(p, "2027-06-03", { hm: "03:00" });
    const full = await mkSeatDep(p, "2027-06-04", { capacity: 2, sold: 1, hm: "03:00" }), full2 = await mkSeatDep(p, "2027-06-05", { capacity: 2, sold: 2, status: "FULL", hm: "03:00" });
    const a = failR(await tsoft("placeHold", SC(), { departureId: small, qty: 3, idempotencyKey: key() }), "SOLD_OUT", "ที่ไม่พอ"); eq(R(a.details).publicLeft, 2, "publicLeft");
    const b = failR(await tsoft("joinWaitlist", PUB(), { departureId: cl, qty: 1, partyId: await mkParty(), idempotencyKey: key() }), "SLOT_CLOSED", "join CLOSED"); ok(reasonOf(b) !== "BERTH_MODE", "BERTH_MODE บนรอบนับที่นั่ง");
    failR(await tsoft("joinWaitlist", PUB(), { departureId: open, qty: 1, partyId: await mkParty(), idempotencyKey: key() }), "STATE_CONFLICT", "join รอบว่าง");
    await tsoft("joinWaitlist", PUB(), { departureId: full2, qty: 1, partyId: await mkParty(), idempotencyKey: key() }); // อุ่นแคช
    const measure = async (f: () => Promise<Rec>) => { sqlLog.length = 0; logging = true; let r: Rec; try { r = await f(); } finally { logging = false; } return { r, n: sqlLog.length }; };
    const party = await mkParty(); const jj = await measure(() => tsoft("joinWaitlist", PUB(), { departureId: full2, qty: 1, partyId: party, idempotencyKey: key() }));
    okR(jj.r, "join รอบเต็ม");
    const h = R(okR(await tsoft("placeHold", SC(), { departureId: full, qty: 1, idempotencyKey: key() }), "ถือที่สุดท้าย").value);
    const w = rid("wl"); await insertRow(pool, "TripWaitlist", { id: w, tenantId: tA, unitId: uA, departureId: full, partyId: await mkParty(), channel: "WEB", qty: 1, status: "WAITING", updatedAt: nowD() });
    const rel = await measure(() => tsoft("releaseHold", SC(), { holdId: String(h.holdId), reason: "ทดสอบปล่อยที่ r2" }));
    okR(rel.r, "releaseHold"); eq((await q<{ s: string }>(`SELECT status AS s FROM "TripWaitlist" WHERE id = $1`, [w]))[0]?.s, "OFFERED", "เสนอที่ต่อ");
    INFO.push(`N-8: SQL joinWaitlist สำเร็จ ${jj.n} · releaseHold + เสนอที่ ${rel.n}`);
    if ((PIN_SQL2.joinWaitlist ?? -1) >= 0) eq(jj.n, PIN_SQL2.joinWaitlist, "SQL joinWaitlist");
    if ((PIN_SQL2.releaseOffer ?? -1) >= 0) eq(rel.n, PIN_SQL2.releaseOffer, "SQL releaseHold + เสนอที่");
  });
  groupLine("N");

  // ═══════════════ E ปิดท้าย ═══════════════
  section("E", "ปิดท้าย: ไม่มี 40P01 · เครือข่าย · ผลไม่รั่ว · seed ไม่ถูกแตะ · ลบร้านชั่วคราว");
  await st("E-1", "[net] ไม่มีการยิงเครือข่ายออก · ไม่มี 40P01 ในกลุ่ม X", () => { eq([NET, DEAD], [[], []], "กับดัก/40P01"); });
  await st("E-2", "ผลของบริการที่ชุดนี้เรียกไม่มีข้อความดิบของฐาน/ชื่อ constraint/tenantId", () => {
    const pats = [new RegExp(`${tA}|${tB}`), /violates|duplicate key|SQLSTATE|relation "/i, /[A-Za-z]_(key|fkey|check|pkey)\b/];
    const bad: string[] = []; for (const [n, r] of ALL) { const s = JSON.stringify(r); for (const re of pats) if (re.test(s)) { bad.push(`${n}:${re.source.slice(0, 16)}`); break; } }
    eq([...new Set(bad)].slice(0, 6), [], "รั่ว");
  });
  await st("E-3", "MJ-9: MV-AE v2 PUBLISHED · v3 DRAFT · ลายนิ้วมือร้าน seed เท่าตอนเริ่ม", async () => {
    needDb(); ok(SEED_FP, "ไม่มีลายนิ้วมือ (PC-7)"); eq([(await q<{ s: string }>(`SELECT status AS s FROM "VesselDeckPlanVersion" WHERE id = ANY($1::text[]) ORDER BY id`, [[SEED_V2, SEED_V3]])).map((r) => r.s), await fpSeed()], [["PUBLISHED", "DRAFT"], SEED_FP], "seed");
  });
  await st("E-4", "[db] ลบร้านชั่วคราว (ทางหนี GUC) ⇒ ไม่เหลือร้าน/Vessel*/TripUnit/TripDeparture/ผู้ใช้/ตัวตนเอเจนซี่ของชุด", async () => {
    const ids = [...tenantIds]; await cleanupTenants(ids); await cleanupGlobal();
    eq(await n1(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]), 0, "ร้านค้าง");
    if (DBOK) for (const t of [...TABLES, "TripUnit", "TripDeparture", "TripProduct", "TripResourceUse"]) eq(await n1(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [ids]), 0, `${t} ค้าง`);
    eq([await n1(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]), await n1(`SELECT count(*)::int AS n FROM "AgentIdentity" WHERE "displayName" LIKE $1`, [`${IDN_MARK}%`])], [0, 0], "ผู้ใช้/ตัวตนค้าง");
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
console.log(`\n===== QC TRIPS L1.3 a1 · ผูกเรือ · สร้างรอบ+เตียง · ด่านโหมดเตียง =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
