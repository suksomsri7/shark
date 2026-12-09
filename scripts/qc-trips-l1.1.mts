// QC — TRIPS L1.1 · migration liveaboard (Vessel · VesselCabinType · VesselDeckPlanVersion · VesselDeck · VesselCabinProfile · VesselCabin · VesselBerth)
//   + ตัวกันในฐาน (vessel_plan_guard · vessel_plan_version_guard · vessel_cabin_type_guard) + ชั้นค่าตั้ง VESSEL + plan-core.ts + ฟิกซ์เจอร์ภาพ 08/09
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนมีโค้ด) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// ที่มา: ledger/trips-briefs/L1.1.md (ร่าง 2 + "มติผู้คุม รอบ 1" — มติชนะ) · ledger/trips-briefs/reviews/L1.1-brief-review.md (B1 4 ทาง · M1 · M2 · M5 · M7)
// กลุ่ม: PC ตัวควบคุม · P0 ของเดิมไม่เปลี่ยน (เขียวตั้งแต่ก่อนสร้าง) · MG migration/แคตตาล็อก · CK ข้อจำกัด (แทรกจริง) · GD ตัวกัน G1–G6/V1–V5 + โจมตี B1 4 ทาง
//        XT ข้ามร้าน/ข้ามเรือ/ข้ามหน่วย (M1) · PG ทางหนี purge (M2) · PL plan-core (pure · M5) · J json-schemas · FX ฟิกซ์เจอร์ v2/v3 · ST ค่าตั้ง/สิทธิ์/fitness
//        NS ไม่มีผลกับการขาย · XH ช่องโหว่นอกใบ (XH-1/2/3/5/7 = ด่านตามมติรอบ 2–3 · XH-4/6 = ข้อมูล) · XE ช่องโหว่รอบตรวจซ้ำ · Z ปิดท้าย
// ORACLE-EDIT L1.1 (รอบตรวจซ้ำ 9 ธ.ค. · ผู้เขียนข้อสอบ): CK-3 (expectCodes) · CK-10/GD-17 (FK RESTRICT = 23001 + ชื่อ FK · PC-7 ตัวควบคุม) · PL-8 (รหัสใหม่ D2-ใหม่)
//   · MG-8 (vessel_cabin_type_guard BEFORE DELETE+UPDATE · มติรอบ 3) · XH-1/2/3/5 ยกเป็นด่าน + XH-7 · กลุ่ม XE ใหม่ — เหตุผลอยู่ที่แต่ละข้อ
//   ของที่ยังไม่มี ⇒ "ยังไม่สร้าง" (NOTBUILT) — เมื่อเริ่มสร้างแล้ว (มีโฟลเดอร์ migration หรือตาราง Vessel / มีไฟล์ plan-core.ts) ของที่ขาด = FAIL
// 🔴 SQL ดิบผ่าน pg ทุกข้อของตัวกัน · ข้อที่ทำได้รันใน tx ROLLBACK · แข่งการเผยแพร่ใช้ 2 การเชื่อมต่อจริง (pg.Client แยก · lock_timeout)
// 🔴 ร้านชั่วคราว slug `trips-l11-*` (ลบใน finally ด้วยทางหนี `SET LOCAL shark.ledger_purge = 'on'` · ทางหนียังไม่มี ⇒ ทางสำรอง PENDING_DELETE → ปิด trigger ใน tx เดียว)
// 🔴 ไม่ยิงเครือข่ายออก (กับดัก fetch/dns ทั้งโพรเซส · ลูกโพรเซส prisma/fitness ตั้ง CHECKPOINT_DISABLE) · ไม่อ่าน .env (loadTripsQcEnv ผ่าน qc-trips.sh)
// 🔴 sweepPendingDeletes เรียกด้วย now = 2000-02-15 และร้านชั่วคราว deleteRequestedAt = 2000-01-01 ⇒ เข้าเกณฑ์เฉพาะร้านของชุดนี้ (ตรวจก่อนว่าไม่มีร้านอื่นเข้าเกณฑ์)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.1.mts
//
// ═══════════════ สัญญาชื่อ (ใบไม่ได้กำหนด — ผู้เขียนข้อสอบตรึง · OC-n) ═══════════════
// OC-1  ข้อผิดของตัวกัน: ERRCODE 23001 · ข้อความมี "VESSEL_PLAN_LOCKED" สำหรับ G2/G3/V1/V2/V4/V5 (ข้อสอบใช้รหัส "23001!")
//       G6 · V3 · vessel_cabin_type_guard: ERRCODE 23001 (ข้อความอิสระ) · ข้อที่ CHECK/FK อาจชนก่อน ⇒ ยอม "ถูกปฏิเสธ" รหัสใดก็ได้ (REJ)
// OC-2  ฟังก์ชัน trigger ชื่อตามใบ: vessel_plan_guard (BEFORE INSERT/UPDATE/DELETE บน VesselDeck VesselCabin VesselBerth) ·
//       vessel_plan_version_guard (BEFORE INSERT/UPDATE/DELETE บน VesselDeckPlanVersion) · vessel_cabin_type_guard (BEFORE DELETE + BEFORE UPDATE บน VesselCabinType · ORACLE-EDIT L1.1 มติรอบ 3)
//       ทุกตัว `SET search_path = pg_catalog, public` (proconfig) · ชื่อ trigger อิสระ
// OC-3  plan-core.ts (src/lib/modules/trips/liveaboard/plan-core.ts · pure):
//       berthSortKey(deckSort, cabinSort, berthSort) ⇒ "DDD|CCCC|BB" (เติม 0 หน้า) · นอกช่วง 0–999/0–9999/0–99 หรือไม่ใช่จำนวนเต็ม ⇒ throw
//       แผน (Plan) = แถวแบน แบบตารางฐาน: { vesselId, decks: [{ id, sortOrder }],
//         cabins: [{ id, deckId, cabinKey, code, cabinTypeId, bedType, sellPerBerth, sortOrder, layout? }],
//         berths: [{ id, cabinId, berthKey, code, sortOrder, bedKind, sellable }] }   (เตียงโยงเคบินด้วย cabinId ภายในแผนเดียวกัน)
//       validatePlan(plan, { base?, everCabinKeys?, everBerthKeys?, maxGuests, licenceCapacity?, cabinTypes: [{ id, code, vesselId, status }] })
//         ⇒ PlanIssue[] (ไม่ throw) · PlanIssue = { level: "ERROR" | "WARN", code, ... } · แผนถูกต้องไม่มีคำเตือน ⇒ []
//         code: DUP_CABIN_CODE · DUP_CABIN_KEY · DUP_BERTH_KEY · CABIN_NO_BERTHS · BED_KIND_MISMATCH · DOUBLE_SELL_PER_BERTH ·
//               OVER_MAX_GUESTS (นับเตียง sellable) · CABIN_TYPE_ARCHIVED · DUP_TYPE_LABEL · BERTH_KEY_MOVED (M5-2) · KEY_REUSED (M5-1) · W28 (WARN)
//         เตียงที่เข้ากันได้: DOUBLE ⇒ DOUBLE_HALF×2 · BUNK ⇒ BUNK_UPPER/BUNK_LOWER · TWIN_OR_DOUBLE ⇒ SINGLE×2 หรือ DOUBLE_HALF×2 (ฟิกซ์เจอร์ดีลักซ์)
//       diffPlans(base, next) ⇒ [{ berthKey, kind: "ADDED" | "REMOVED" | "STRUCT_CHANGED" | "UNCHANGED", ... }] หนึ่งแถวต่อ berthKey ที่อยู่ในแผนใดแผนหนึ่ง
//         STRUCT_CHANGED = cabinTypeId · bedType · sellPerBerth (ของเคบินที่ถือเตียง) · bedKind · sellable เปลี่ยน · ย้ายดาดฟ้า/code/layout/sortOrder ไม่นับ
// OC-4  ราคาฟิกซ์เจอร์: basePriceMinor หน่วยสตางค์ (THB) — มาสเตอร์ 3,890,000 · ดีลักซ์ 3,290,000 · สแตนดาร์ด 2,790,000 ⇒ เต็มลำ v2 64,200,000 · v3 75,360,000
// OC-5  seed QC (ร้าน tripsqc-tenant-dive): เรือชื่อ th = "MV อันดามัน เอ็กซ์พลอเรอร์" maxGuests 24 · ประเภท M D ผูกเรือ · S vesselId null ·
//       v2 PUBLISHED (3 ดาดฟ้า 10 เคบิน 20 เตียง · berthCount 20) · v3 DRAFT effectiveFrom 2027-05-01 basedOnVersionId = v2 (12 เคบิน 24 เตียง · กุญแจ+sortKey ของ v2 คัดลอกตาม)
// OC-6  ค่าตั้ง: refsFor(ctx, "VESSEL", id) ⇒ { unitId, vesselId, … } · ร้านอื่น ⇒ null · setSettings ชั้น VESSEL id ร้านอื่น ⇒ code NOT_FOUND
//       tripEntitiesWithRows(db, tenantId, unitId, { scopes: ["VESSEL"] }) คืนคู่ { scope: "VESSEL", scopeId } ของเรือที่มีแถวค่าตั้ง
// OC-7  json-schemas: vesselDeckCanvasSchema {mode GRID|LIST|IMAGE, cols, rows} · vesselDeckAreasSchema [{key, label{th,en}, layout{x,y,w,h}}] ·
//       vesselCabinLayoutSchema {x,y,w,h} int ≥ 0 · vesselCabinFeaturesSchema {windowKind?, sizeSqm?} · ทุกตัว .strict()
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import dnsDefault from "node:dns";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { scopeInfo } from "./trips-scope-info.mjs"; // ledger/TRIPS-PROCESS-LEAN.md §2: ข้อขอบเขต = ข้อมูล ไม่ใช่ด่าน

const LABEL = "qc-trips-l1.1";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;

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
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const stripSqlComments = (s: string) => s.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const hex = (n = 6) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `l11qc${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-l11-";
const EMAIL_PREFIX = "trips-l11-";
const pgCode = (e: unknown): string => (asRec(e) && "code" in (e as Rec) ? String((e as Rec).code) : "");
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
const UNHANDLED: string[] = [];
process.on("unhandledRejection", (e) => { UNHANDLED.push(`unhandledRejection: ${errMsg(e)}`); });
process.on("uncaughtException", (e) => { UNHANDLED.push(`uncaughtException: ${errMsg(e)}`); });
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  const u0 = UNHANDLED.length;
  try {
    await fn();
    await new Promise((r) => setImmediate(r));
    if (UNHANDLED.length > u0) throw new AssertFail(`เกิด ${UNHANDLED.slice(u0).join(" · ")}`);
    record(id, name, "PASS", "");
  } catch (e) {
    record(id, name, e instanceof NotBuilt ? "NOTBUILT" : "FAIL", e instanceof AssertFail || e instanceof NotBuilt ? e.message : `throw: ${errMsg(e)}`);
  }
};
/** ข้อเสนอนอกใบ: รันแล้วพิมพ์ผลเป็นข้อมูล — นับผ่านเสมอ (ไม่ใช่ด่านจนกว่าผู้คุมมีมติ) */
const proposal = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  let note = "";
  try { await fn(); note = "กันแล้ว/ตรงข้อเสนอ"; } catch (e) { note = e instanceof NotBuilt ? `ยังไม่สร้าง (${e.message})` : `ช่องโหว่ยังเปิด: ${e instanceof AssertFail ? e.message : errMsg(e)}`; }
  record(id, `ℹ️ ข้อเสนอนอกใบ: ${name}`, "PASS", "");
  console.log(`     ℹ️ proposal: [${id}] ${note}`);
  INFO.push(`[${id}] ${note}`);
};
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.replace(/-\d+$/, "") === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length} · ยังไม่สร้าง ${m.filter((c) => c.res === "NOTBUILT").length}`); };
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const git = (args: string[]) => { try { return execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } };

// ═══════════════ กับดักเครือข่าย (ทั้งโพรเซส · ก่อน import โค้ดแอป) ═══════════════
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
const CHILD_ENV = { ...process.env, CHECKPOINT_DISABLE: "1", PRISMA_HIDE_UPDATE_MESSAGE: "1", NEXT_TELEMETRY_DISABLED: "1" };

// ═══════════════ สเปก (ใบ §2–§6 + มติ) ═══════════════
const TM = "src/lib/modules/trips/";
const F_CORE = `${TM}liveaboard/plan-core.ts`;
const F_JSON = `${TM}json-schemas.ts`;
const F_INDEX = `${TM}index.ts`;
const F_PRISMA = "prisma/schema/liveaboard.prisma";
const MIG_NAME = "20270210000000_liveaboard";
const MIG_DIR = `prisma/migrations/${MIG_NAME}`;
// ORACLE-EDIT L1.2a1 (ผู้เขียนข้อสอบ · ใบ L1.2 §2.0 §5 + มติผู้คุม รอบ 1–3): ข้อ MG-1 MG-3 P0-4 ST-4 เคยตรึงสภาพ "ก่อนมี L1.2" — ใบ L1.2 บังคับ migration
//   `20270211000000_liveaboard_l12` (+3 คอลัมน์ VesselDeckPlanVersion) และสิทธิ์ 2 ตัว · ตัวบอกแบบมีเงื่อนไข (แบบ t0.1 RS-5): ทรีที่มีโฟลเดอร์ l12 ⇒ ตรึงค่าใหม่ตรงตัว · ไม่มี ⇒ ค่าเดิมตรงตัว (ไม่อ่อนลงทั้งสองทาง)
const MIG_L12 = "20270211000000_liveaboard_l12";
const HAS_L12 = existsSync(join(ROOT, `prisma/migrations/${MIG_L12}`));
const VESSEL_PERMS_L12 = ["trips.vessel.edit", "trips.vessel.publish"];
const BASE_LAST_MIG = "20270206000000_agency_a18";
const TABLES = ["Vessel", "VesselCabinType", "VesselDeckPlanVersion", "VesselDeck", "VesselCabinProfile", "VesselCabin", "VesselBerth"] as const;
type Tbl = (typeof TABLES)[number];
/** §5 ลำดับใน scope.ts (ลูกก่อนแม่) */
const SCOPE_ORDER = ["VesselBerth", "VesselCabin", "VesselDeck", "VesselDeckPlanVersion", "VesselCabinProfile", "VesselCabinType", "Vessel"];
/** ลบลูกก่อนแม่ (ล้างฟิกซ์เจอร์) */
const DEL_ORDER: Tbl[] = ["VesselBerth", "VesselCabin", "VesselDeck", "VesselDeckPlanVersion", "VesselCabinProfile", "VesselCabinType", "Vessel"];
const DELEGATE = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const LOCK = "23001!";
const FN_PLAN = "vessel_plan_guard", FN_VER = "vessel_plan_version_guard", FN_TYPE = "vessel_cabin_type_guard";
const DEP_CHECK = "TripDeparture_deckplan_needs_vessel_check";
const T = "text", I = "integer", J = "jsonb", B = "boolean", TS = "timestamp without time zone", DT = "date", N = "numeric", A = "ARRAY";
type ColSpec = [string, string, boolean]; // [ชื่อ, ชนิด, nullable]
const COMMON: ColSpec[] = [["id", T, false], ["tenantId", T, false], ["unitId", T, false], ["createdAt", TS, false], ["updatedAt", TS, false]];
/** §2 ทีละตาราง (ไม่มี `?` = NOT NULL) */
const COLS: Record<Tbl, ColSpec[]> = {
  Vessel: [...COMMON, ["code", T, false], ["name", J, false], ["status", T, false], ["maxGuests", I, false], ["licenceCapacity", I, true], ["grossTonnage", I, true],
    ["lengthM", N, true], ["homePort", T, true], ["photoFileIds", A, false], ["resourceId", T, true]],
  VesselCabinType: [...COMMON, ["vesselId", T, true], ["code", T, false], ["name", J, false], ["description", J, true], ["basePriceMinor", I, true], ["currency", T, true],
    ["photoFileIds", A, false], ["sortOrder", I, false], ["status", T, false]],
  VesselDeckPlanVersion: [...COMMON, ["vesselId", T, false], ["version", I, false], ["status", T, false], ["effectiveFrom", DT, true], ["basedOnVersionId", T, true],
    ["publishedAt", TS, true], ["publishedById", T, true], ["retiredAt", TS, true], ["berthCount", I, true], ["sellableBerthCount", I, true], ["impactReport", J, true], ["note", T, true],
    // ORACLE-EDIT L1.2a1: ใบ L1.2 §2.0 (OQ10 · MJ-4) เพิ่ม 3 คอลัมน์ตรงตัว — คอลัมน์อื่นตรึงเดิม (ดูหัวไฟล์ HAS_L12)
    ...(HAS_L12 ? ([["revision", I, false], ["lastIdemKey", T, true], ["lastIdemHash", T, true]] as ColSpec[]) : [])],
  VesselDeck: [...COMMON, ["versionId", T, false], ["name", J, false], ["sortOrder", I, false], ["canvas", J, false], ["backgroundFileId", T, true], ["areas", J, false]],
  VesselCabinProfile: [...COMMON, ["vesselId", T, false], ["cabinKey", T, false], ["photoFileIds", A, false], ["features", J, true], ["ensuite", B, false], ["internalNote", T, true]],
  VesselCabin: [...COMMON, ["versionId", T, false], ["vesselId", T, false], ["deckId", T, false], ["cabinKey", T, false], ["code", T, false], ["cabinTypeId", T, false],
    ["bedType", T, false], ["sellPerBerth", B, false], ["layout", J, false], ["sortOrder", I, false]],
  VesselBerth: [...COMMON, ["versionId", T, false], ["cabinId", T, false], ["berthKey", T, false], ["code", T, false], ["sortOrder", I, false], ["sortKey", T, false],
    ["bedKind", T, false], ["sellable", B, false]],
};
/** CHECK ชุดค่า (ชื่อ "<Table>_<col>_check") */
const SET_CHECKS: [Tbl, string, string[]][] = [
  ["Vessel", "status", ["ACTIVE", "ARCHIVED"]], ["VesselCabinType", "status", ["ACTIVE", "ARCHIVED"]], ["VesselDeckPlanVersion", "status", ["DRAFT", "PUBLISHED", "RETIRED"]],
  ["VesselCabin", "bedType", ["BUNK", "DOUBLE", "MIXED", "TWIN", "TWIN_OR_DOUBLE"]], ["VesselBerth", "bedKind", ["BUNK_LOWER", "BUNK_UPPER", "DOUBLE_HALF", "EXTRA", "SINGLE"]],
];
/** unique: [ตาราง, คอลัมน์, เงื่อนไขบางส่วน (regex) | null, NND] */
const UQ_SPEC: [Tbl, string[], RegExp | null, boolean][] = [
  ["Vessel", ["unitId", "code"], null, false], ["Vessel", ["id", "tenantId", "unitId"], null, false], ["Vessel", ["resourceId"], /resourceId"?\s+IS\s+NOT\s+NULL/i, false],
  ["VesselCabinType", ["unitId", "vesselId", "code"], null, true], ["VesselCabinType", ["id", "tenantId", "unitId"], null, false],
  ["VesselDeckPlanVersion", ["vesselId", "version"], null, false], ["VesselDeckPlanVersion", ["id", "tenantId", "unitId"], null, false],
  ["VesselDeckPlanVersion", ["id", "vesselId", "tenantId", "unitId"], null, false], ["VesselDeckPlanVersion", ["vesselId"], /DRAFT/, false],
  ["VesselDeckPlanVersion", ["vesselId", "effectiveFrom"], /PUBLISHED/, false],
  ["VesselDeck", ["id", "versionId"], null, false], ["VesselCabinProfile", ["vesselId", "cabinKey"], null, false],
  ["VesselCabin", ["versionId", "code"], null, false], ["VesselCabin", ["versionId", "cabinKey"], null, false], ["VesselCabin", ["id", "versionId", "tenantId", "unitId"], null, false],
  ["VesselBerth", ["cabinId", "code"], null, false], ["VesselBerth", ["versionId", "berthKey"], null, false],
];
const IX_SPEC: [string, string[]][] = [["VesselCabinType", ["tenantId", "unitId"]], ["VesselDeck", ["versionId", "sortOrder"]], ["VesselBerth", ["versionId", "sortKey"]], ["TripUnit", ["departureId", "cabinId", "sortKey"]]];
/** FK ผสมในต้นไม้ (§2 · M1) — ทั้งหมด ON DELETE RESTRICT ON UPDATE NO ACTION · ไม่มี FK อื่นเข้า/ออก 7 ตาราง */
const FK_SPEC: [Tbl, string[], Tbl, string[]][] = [
  ["VesselCabinType", ["vesselId", "tenantId", "unitId"], "Vessel", ["id", "tenantId", "unitId"]],
  ["VesselDeckPlanVersion", ["vesselId", "tenantId", "unitId"], "Vessel", ["id", "tenantId", "unitId"]],
  ["VesselDeck", ["versionId", "tenantId", "unitId"], "VesselDeckPlanVersion", ["id", "tenantId", "unitId"]],
  ["VesselCabinProfile", ["vesselId", "tenantId", "unitId"], "Vessel", ["id", "tenantId", "unitId"]],
  ["VesselCabin", ["deckId", "versionId"], "VesselDeck", ["id", "versionId"]],
  ["VesselCabin", ["versionId", "vesselId", "tenantId", "unitId"], "VesselDeckPlanVersion", ["id", "vesselId", "tenantId", "unitId"]],
  ["VesselCabin", ["vesselId", "cabinKey"], "VesselCabinProfile", ["vesselId", "cabinKey"]],
  ["VesselCabin", ["cabinTypeId", "tenantId", "unitId"], "VesselCabinType", ["id", "tenantId", "unitId"]],
  ["VesselBerth", ["cabinId", "versionId", "tenantId", "unitId"], "VesselCabin", ["id", "versionId", "tenantId", "unitId"]],
];
/** drift ที่รู้ของ trips.prisma:9–11 (NND) */
const DRIFT_TRIPS = ["TripDeparture_productId_optionId_startsAt_key", "TripPrice_dims_key", "TripLinkStat_unitId_day_channel_linkId_key"];
/** ภาพ 08/09 */
const PRICE = { M: 3_890_000, D: 3_290_000, S: 2_790_000 } as const;
const FULL_V2 = 64_200_000, FULL_V3 = 75_360_000;
const VESSEL_NAME_TH = "MV อันดามัน เอ็กซ์พลอเรอร์";
const SEED_TENANT = "tripsqc-tenant-dive";
const pad = (n: number, w: number) => String(n).padStart(w, "0");
const sk = (d: number, c: number, b: number) => `${pad(d, 3)}|${pad(c, 4)}|${pad(b, 2)}`;

type CabinSpec = { code: string; deck: number; type: string; bedType: string; sell: boolean; berths: [string, string][] };
const BUNK: [string, string][] = [["ล่าง", "BUNK_LOWER"], ["บน", "BUNK_UPPER"]];
const DBL: [string, string][] = [["1", "DOUBLE_HALF"], ["2", "DOUBLE_HALF"]];
const TWN: [string, string][] = [["1", "SINGLE"], ["2", "SINGLE"]];
const cM = (code: string): CabinSpec => ({ code, deck: 0, type: "M", bedType: "DOUBLE", sell: false, berths: DBL });
const cD = (code: string, deck: number): CabinSpec => ({ code, deck, type: "D", bedType: "TWIN_OR_DOUBLE", sell: false, berths: TWN });
const cS = (code: string): CabinSpec => ({ code, deck: 2, type: "S", bedType: "BUNK", sell: true, berths: BUNK });
/** v2 PUBLISHED: บน M1 M2 · หลัก D1 D2 · ล่าง S1 S2 D3 S3 S4 D4 (ลำดับจอ 08) */
const V2_SPEC: CabinSpec[] = [cM("M1"), cM("M2"), cD("D1", 1), cD("D2", 1), cS("S1"), cS("S2"), cD("D3", 2), cS("S3"), cS("S4"), cD("D4", 2)];
const V3_SPEC: CabinSpec[] = [...V2_SPEC, cS("S5"), cS("S6")];
const SMALL_SPEC = (type = "S"): CabinSpec[] => [{ code: "X1", deck: 0, type, bedType: "BUNK", sell: true, berths: BUNK }];

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
type Qy = pg.Pool | pg.ClientBase;
const q = async <X extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = []) => (await pool.query<X>(sql, params)).rows;
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null; udt_name: string; numeric_precision: number | null; numeric_scale: number | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (table: string) => {
  if (!colCache.has(table) || (colCache.get(table) ?? []).length === 0) colCache.set(table, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default, udt_name, numeric_precision, numeric_scale FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [table]));
  return colCache.get(table) ?? [];
};
const tableExists = async (t: string) => (await q<{ r: string | null }>(`SELECT to_regclass($1)::text AS r`, [`"${t}"`]))[0]?.r != null;
const conDef = async (table: string, name: string): Promise<string | null> => (await q<{ def: string }>(
  `SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace WHERE n.nspname = current_schema() AND t.relname = $1 AND c.conname = $2`, [table, name]))[0]?.def ?? null;
const literalsOf = (def: string) => [...def.matchAll(/'((?:[^']|'')*)'::/g)].map((m) => m[1]);
type IxRow = { name: string; uniq: boolean; cols: string[]; pred: string | null; def: string; nnd: boolean };
const ixOf = (table: string) => q<IxRow>(
  `SELECT i.relname AS name, ix.indisunique AS uniq, ix.indnullsnotdistinct AS nnd, pg_get_indexdef(ix.indexrelid) AS def,
          ARRAY(SELECT a.attname::text FROM unnest(ix.indkey) WITH ORDINALITY k(n, o) JOIN pg_attribute a ON a.attrelid = ix.indrelid AND a.attnum = k.n ORDER BY k.o) AS cols,
          pg_get_expr(ix.indpred, ix.indrelid) AS pred
     FROM pg_index ix JOIN pg_class i ON i.oid = ix.indexrelid JOIN pg_class t ON t.oid = ix.indrelid JOIN pg_namespace ns ON ns.oid = t.relnamespace
    WHERE t.relname = $1 AND ns.nspname = current_schema()`, [table]);
type FkRow = { name: string; src: string; dst: string; scols: string[]; dcols: string[]; del: string; upd: string };
const fks = () => q<FkRow>(
  `SELECT c.conname AS name, s.relname AS src, d.relname AS dst, c.confdeltype::text AS del, c.confupdtype::text AS upd,
          ARRAY(SELECT a.attname::text FROM unnest(c.conkey) WITH ORDINALITY k(n, o) JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.n ORDER BY k.o) AS scols,
          ARRAY(SELECT a.attname::text FROM unnest(c.confkey) WITH ORDINALITY k(n, o) JOIN pg_attribute a ON a.attrelid = c.confrelid AND a.attnum = k.n ORDER BY k.o) AS dcols
     FROM pg_constraint c JOIN pg_class s ON s.oid = c.conrelid JOIN pg_class d ON d.oid = c.confrelid JOIN pg_namespace n ON n.oid = s.relnamespace
    WHERE c.contype = 'f' AND n.nspname = current_schema() AND (s.relname = ANY($1::text[]) OR d.relname = ANY($1::text[]))`, [[...TABLES]]);
const fkSig = (sc: string[], dc: string[]) => sc.map((c, i) => `${c}>${dc[i]}`).sort().join(",");
/** ORACLE-EDIT L1.1: รหัสที่คาดของ FK RESTRICT ที่ชี้ไป dst (จากตาราง src ถ้าระบุ) = "23001@<ชื่อ FK จริงในแคตตาล็อก>" */
const fkCodes = async (dst: string, src?: string): Promise<string[]> => {
  const n = (await fks()).filter((f) => f.dst === dst && (!src || f.src === src)).map((f) => `23001@${f.name}`);
  if (!n.length) throw new Error(`ไม่พบ FK ${src ?? "*"}→${dst} ในแคตตาล็อก`);
  return n;
};

/** INSERT — jsonb ⇒ JSON.stringify · คอลัมน์ NOT NULL ไม่มี default ที่ไม่ได้ส่ง เติมให้ (ใช้กับตารางแพลตฟอร์ม/ตารางเดิม · แถวผังส่งเต็มเสมอ) */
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
class ZeroRows extends Error {}
type Step = string | [string, unknown[]] | ((c: pg.ClientBase) => Promise<unknown>);
const codeOf = (e: unknown): string => { if (e instanceof ZeroRows) return "0ROWS"; const c = pgCode(e); return c ? `${c}${/VESSEL_PLAN_LOCKED/.test(errMsg(e)) ? "!" : ""}` : `ERR(${errMsg(e).slice(0, 60)})`; };
async function execStep(c: pg.ClientBase, s: Step): Promise<void> {
  if (typeof s === "function") { await s(c); return; }
  const [sql, params] = typeof s === "string" ? [s, [] as unknown[]] : s;
  const r = await c.query(sql, params);
  if (/^\s*(UPDATE|DELETE)\b/i.test(sql) && r.rowCount === 0) throw new ZeroRows("0 แถว");
}
/** ลำดับคำสั่งใน tx เดียว (savepoint ต่อคำสั่ง) → รหัสผล ("" = ผ่าน · "0ROWS" = UPDATE/DELETE ไม่โดนแถว · "23001!" = ตัวกัน VESSEL_PLAN_LOCKED) · ROLLBACK เสมอ */
async function run(steps: Step[], coder: (e: unknown) => string = codeOf): Promise<string[]> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query("SET LOCAL lock_timeout = '15s'");
    const out: string[] = [];
    for (const s of steps) {
      await c.query("SAVEPOINT s");
      try { await execStep(c, s); out.push(""); await c.query("RELEASE SAVEPOINT s"); }
      catch (e) { if (e instanceof AssertFail || e instanceof NotBuilt) throw e; out.push(coder(e)); await c.query("ROLLBACK TO SAVEPOINT s"); }
    }
    return out;
  } finally { try { await c.query("ROLLBACK"); } catch { /* */ } c.release(); }
}
const REJ = "REJ";
const rejected = (code: string) => code !== "" && code !== "0ROWS";
/** เทียบผลทีละขั้น: "REJ" = ถูกปฏิเสธด้วยรหัสใดก็ได้ · "23001" = รหัส 23001 (มี/ไม่มี token) · อื่น = ตรงตัว */
function expectCodes(act: string[], exp: string[], what: string): void {
  const bad: string[] = [];
  exp.forEach((e, i) => {
    const a = act[i] ?? "<ไม่มี>";
    const good = e === REJ ? rejected(a) : e === "23001" ? a.startsWith("23001") : a === e;
    if (!good) bad.push(`#${i + 1} ได้ ${a || "ผ่าน"} ต้อง ${e || "ผ่าน"}`);
  });
  if (bad.length) throw new AssertFail(`${what}: ${bad.slice(0, 6).join(" · ")}${bad.length > 6 ? ` …(+${bad.length - 6})` : ""}`);
}
// ORACLE-EDIT L1.1 (รอบตรวจซ้ำ 9 ธ.ค.): PG 18 รายงาน FK ON DELETE RESTRICT เป็น SQLSTATE 23001 (restrict_violation) — รหัสเดียวกับตัวกันของเรา
//   ⇒ ข้อที่คาด FK RESTRICT แยกจากตัวกันด้วยชื่อ constraint ของ FK (pg error .constraint) ไม่ใช่ด้วยข้อความ VESSEL_* (ตัวควบคุม PC-7 พิสูจน์พฤติกรรมของ PG บนตารางชั่วคราว)
/** รหัสละเอียด: "23001!" = VESSEL_PLAN_LOCKED · "23001V" = ข้อความ VESSEL_* อื่น (ตัวกันของเรา) · "<รหัส>@<constraint>" = ข้อจำกัดของ PG (FK/unique/CHECK) · อื่นเหมือน codeOf */
const codeX = (e: unknown): string => {
  if (e instanceof ZeroRows) return "0ROWS";
  const c = pgCode(e); if (!c) return codeOf(e);
  const m = errMsg(e);
  if (/VESSEL_PLAN_LOCKED/.test(m)) return `${c}!`;
  if (/VESSEL_/.test(m)) return `${c}V`;
  const k = String(R(e).constraint ?? "");
  return k ? `${c}@${k}` : c;
};
const VG = "23001V";
type XExp = string | readonly string[] | RegExp;
/** เทียบผลทีละขั้น (ใช้กับ codeX): สตริง = ตรงตัว · อาร์เรย์ = ตัวใดตัวหนึ่งตรงตัว · RegExp = ตรงรูป */
function expectX(act: string[], exp: XExp[], what: string): void {
  const bad: string[] = [];
  exp.forEach((e, i) => {
    const a = act[i] ?? "<ไม่มี>";
    const good = typeof e === "string" ? a === e : e instanceof RegExp ? e.test(a) : e.includes(a);
    if (!good) bad.push(`#${i + 1} ได้ ${a || "ผ่าน"} ต้อง ${typeof e === "string" ? e || "ผ่าน" : e instanceof RegExp ? e.source : e.join("|")}`);
  });
  if (bad.length) throw new AssertFail(`${what}: ${bad.slice(0, 6).join(" · ")}${bad.length > 6 ? ` …(+${bad.length - 6})` : ""}`);
}
const insStep = (table: string, row: Rec): Step => (c) => insertRow(c, table, row);
const upd = (table: string, set: string, id: string): Step => `UPDATE "${table}" SET ${set} WHERE id = '${id}'`;
const del = (table: string, id: string): Step => `DELETE FROM "${table}" WHERE id = '${id}'`;
const GUC_ON = "SET LOCAL shark.ledger_purge = 'on'";

// ═══════════════ ร้านชั่วคราว + ฟิกซ์เจอร์ผัง ═══════════════
const tenantIds: string[] = [];
let BUILT = false; // มีโฟลเดอร์ migration หรือมีตาราง Vessel ⇒ ของที่ขาด = FAIL
const nb = (what: string): never => { if (BUILT) throw new AssertFail(`ไม่มี ${what}`); throw new NotBuilt(what); };

async function cleanupPlans(tids: string[]): Promise<string> {
  if (!tids.length || !(await tableExists("Vessel"))) return "";
  const delAll = async (c: pg.ClientBase) => { for (const t of DEL_ORDER) if (await tableExists(t)) await c.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); };
  const viaTx = async (pre: string[], post: string[] = []) => {
    const c = await pool.connect();
    try { await c.query("BEGIN"); await c.query("SET LOCAL lock_timeout = '20s'"); for (const s of pre) await c.query(s); await delAll(c); for (const s of post) await c.query(s); await c.query("COMMIT"); return true; }
    catch { try { await c.query("ROLLBACK"); } catch { /* */ } return false; } finally { c.release(); }
  };
  if (await viaTx([GUC_ON])) return "GUC";
  try { await pool.query(`UPDATE "Tenant" SET status = 'PENDING_DELETE', "deleteRequestedAt" = now() WHERE id = ANY($1::text[])`, [tids]); } catch { /* */ }
  if (await viaTx([])) return "PENDING_DELETE";
  const ex: string[] = []; for (const t of DEL_ORDER) if (await tableExists(t)) ex.push(t);
  if (await viaTx(ex.map((t) => `ALTER TABLE "${t}" DISABLE TRIGGER USER`), ex.map((t) => `ALTER TABLE "${t}" ENABLE TRIGGER USER`))) return "DISABLE_TRIGGER";
  return "FAILED";
}
let tenantTables: string[] | null = null;
async function cleanupTenants(tids: string[]): Promise<void> {
  if (!tids.length) return;
  const how = await cleanupPlans(tids);
  if (how && how !== "GUC") console.log(`  ⚠️ ล้างผังด้วยทางสำรอง: ${how}`);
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
async function cleanupUsers(): Promise<void> {
  try {
    const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
    if (!us.length) return;
    for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } }
    await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]);
  } catch (e) { console.log(`  ⚠️ ลบ user: ${errMsg(e)}`); }
}

type Cab = { id: string; cabinKey: string; deckId: string; typeId: string };
type Bth = { id: string; berthKey: string; cabinId: string; sortKey: string; code: string };
type Plan = { versionId: string; vesselId: string; decks: string[]; cabins: Record<string, Cab>; berths: Record<string, Bth>; n: number; nSell: number };
type KeyMap = Map<string, { cabinKey: string; berthKeys: string[] }>;
const PROFILE_SEEN = new Set<string>();
const nowD = () => new Date();
const vesselRow = (t: string, u: string, code: string, o: Rec = {}): Rec => ({ id: rid("ves"), tenantId: t, unitId: u, code, name: { th: `เรือทดสอบ ${code}`, en: `QC vessel ${code}` }, status: "ACTIVE", maxGuests: 24, photoFileIds: [], updatedAt: nowD(), ...o });
const typeRow = (t: string, u: string, vesselId: string | null, code: string, price: number | null, o: Rec = {}): Rec => ({ id: rid("typ"), tenantId: t, unitId: u, vesselId, code, name: { th: `ประเภท ${code}`, en: `Type ${code}` }, basePriceMinor: price, currency: price === null ? null : "THB", photoFileIds: [], sortOrder: 0, status: "ACTIVE", updatedAt: nowD(), ...o });
const versionRow = (t: string, u: string, vesselId: string, version: number, o: Rec = {}): Rec => ({ id: rid("ver"), tenantId: t, unitId: u, vesselId, version, status: "DRAFT", updatedAt: nowD(), ...o });
const deckRow = (t: string, u: string, versionId: string, sortOrder: number, o: Rec = {}): Rec => ({ id: rid("dk"), tenantId: t, unitId: u, versionId, name: { th: `ดาดฟ้า ${sortOrder}`, en: `Deck ${sortOrder}` }, sortOrder, canvas: { mode: "GRID", cols: 12, rows: 4 }, areas: [], updatedAt: nowD(), ...o });
const profileRow = (t: string, u: string, vesselId: string, cabinKey: string, o: Rec = {}): Rec => ({ id: rid("pf"), tenantId: t, unitId: u, vesselId, cabinKey, photoFileIds: [], features: { sizeSqm: 12 }, ensuite: true, updatedAt: nowD(), ...o });
const cabinRow = (t: string, u: string, versionId: string, vesselId: string, deckId: string, cabinKey: string, code: string, cabinTypeId: string, o: Rec = {}): Rec => ({ id: rid("cb"), tenantId: t, unitId: u, versionId, vesselId, deckId, cabinKey, code, cabinTypeId, bedType: "BUNK", sellPerBerth: true, layout: { x: 0, y: 0, w: 2, h: 1 }, sortOrder: 0, updatedAt: nowD(), ...o });
const berthRow = (t: string, u: string, versionId: string, cabinId: string, code: string, sortOrder: number, o: Rec = {}): Rec => ({ id: rid("bt"), tenantId: t, unitId: u, versionId, cabinId, berthKey: rid("bk"), code, sortOrder, sortKey: sk(0, 0, sortOrder), bedKind: "BUNK_LOWER", sellable: true, updatedAt: nowD(), ...o });

async function mkPlan(c: Qy, t: string, u: string, vesselId: string, versionId: string, specs: CabinSpec[], types: Record<string, string>, keys: KeyMap): Promise<Plan> {
  const plan: Plan = { versionId, vesselId, decks: [], cabins: {}, berths: {}, n: 0, nSell: 0 };
  const deckIdx = [...new Set(specs.map((s) => s.deck))].sort((a, b) => a - b);
  const deckIds = new Map<number, string>();
  for (const d of deckIdx) { const row = deckRow(t, u, versionId, d); await insertRow(c, "VesselDeck", row); deckIds.set(d, String(row.id)); plan.decks[d] = String(row.id); }
  const perDeck = new Map<number, number>();
  for (const s of specs) {
    const k = keys.get(s.code) ?? { cabinKey: rid("ck"), berthKeys: s.berths.map(() => rid("bk")) };
    keys.set(s.code, k);
    if (!PROFILE_SEEN.has(`${vesselId}|${k.cabinKey}`)) { await insertRow(c, "VesselCabinProfile", profileRow(t, u, vesselId, k.cabinKey)); PROFILE_SEEN.add(`${vesselId}|${k.cabinKey}`); }
    const cs = perDeck.get(s.deck) ?? 0; perDeck.set(s.deck, cs + 1);
    const deckId = deckIds.get(s.deck) ?? "";
    const typeId = types[s.type] ?? "";
    const cr = cabinRow(t, u, versionId, vesselId, deckId, k.cabinKey, s.code, typeId, { bedType: s.bedType, sellPerBerth: s.sell, sortOrder: cs, layout: { x: cs * 2, y: s.deck, w: 2, h: 1 } });
    await insertRow(c, "VesselCabin", cr);
    plan.cabins[s.code] = { id: String(cr.id), cabinKey: k.cabinKey, deckId, typeId };
    for (const [i, [bc, kind]] of s.berths.entries()) {
      const br = berthRow(t, u, versionId, String(cr.id), bc, i, { berthKey: k.berthKeys[i], sortKey: sk(s.deck, cs, i), bedKind: kind, sellable: true });
      await insertRow(c, "VesselBerth", br);
      plan.berths[`${s.code}/${bc}`] = { id: String(br.id), berthKey: String(br.berthKey), cabinId: String(cr.id), sortKey: String(br.sortKey), code: bc };
      plan.n++; plan.nSell++;
    }
  }
  return plan;
}
const publishSql = (versionId: string, eff: string, n: number, ns: number) => `UPDATE "VesselDeckPlanVersion" SET status = 'PUBLISHED', "publishedAt" = now(), "effectiveFrom" = '${eff}', "berthCount" = ${n}, "sellableBerthCount" = ${ns} WHERE id = '${versionId}'`;
async function mkVesselWithVersion(c: Qy, t: string, u: string, code: string, specs: CabinSpec[], types: Record<string, string>, o: Rec = {}): Promise<{ vessel: string; v1: Plan; keys: KeyMap }> {
  const vr = vesselRow(t, u, code, o); await insertRow(c, "Vessel", vr);
  const ver = versionRow(t, u, String(vr.id), 1); await insertRow(c, "VesselDeckPlanVersion", ver);
  const keys: KeyMap = new Map();
  const v1 = await mkPlan(c, t, u, String(vr.id), String(ver.id), specs, types, keys);
  return { vessel: String(vr.id), v1, keys };
}
type Full = { vessel: string; types: Record<string, string>; v1: Plan; v2: Plan; v3: Plan };
/** เรือเต็ม: v1 RETIRED (เล็ก) · v2 PUBLISHED (ภาพ 08) · v3 DRAFT (ภาพ 09 คัดลอกกุญแจ v2) */
async function mkFull(c: Qy, t: string, u: string, code: string, types: Record<string, string>): Promise<Full> {
  const { vessel, v1 } = await mkVesselWithVersion(c, t, u, code, SMALL_SPEC(), types);
  await c.query(publishSql(v1.versionId, "2026-06-01", v1.n, v1.nSell));
  const r2 = versionRow(t, u, vessel, 2, { basedOnVersionId: v1.versionId }); await insertRow(c, "VesselDeckPlanVersion", r2);
  const keys: KeyMap = new Map();
  const v2 = await mkPlan(c, t, u, vessel, String(r2.id), V2_SPEC, types, keys);
  await c.query(publishSql(v2.versionId, "2027-01-01", v2.n, v2.nSell));
  await c.query(`UPDATE "VesselDeckPlanVersion" SET status = 'RETIRED', "retiredAt" = now() WHERE id = '${v1.versionId}'`);
  const r3 = versionRow(t, u, vessel, 3, { effectiveFrom: "2027-05-01", basedOnVersionId: v2.versionId }); await insertRow(c, "VesselDeckPlanVersion", r3);
  const v3 = await mkPlan(c, t, u, vessel, String(r3.id), V3_SPEC, types, keys);
  return { vessel, types, v1, v2, v3 };
}

// ═══════════════ main ═══════════════
let exitCode = 1;
const appMods: Rec[] = [];
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  BUILT = existsSync(join(ROOT, MIG_DIR)) || (await tableExists("Vessel"));
  const DBOK = await tableExists("Vessel");
  const BUILT_CORE = existsSync(join(ROOT, F_CORE));
  console.log(`  ℹ️ สถานะ: โฟลเดอร์ migration ${existsSync(join(ROOT, MIG_DIR)) ? "มี" : "ไม่มี"} · ตาราง Vessel ${DBOK ? "มี" : "ไม่มี"} · plan-core ${BUILT_CORE ? "มี" : "ไม่มี"}`);

  // ── โมดูล (spec เป็นตัวแปร: tsc ไม่ตามไฟล์ที่ยังไม่มี) ──
  const SPEC = { set: "@/lib/core/settings", svc: "@/lib/core/settings/service", scope: "@/lib/core/scope", perm: "@/lib/core/permissions", db: "@/lib/core/db", pdpa: "@/lib/platform/pdpa", core: "@/lib/modules/trips/liveaboard/plan-core", json: "@/lib/modules/trips/json-schemas" };
  const SETI = await tryImport(SPEC.set), SVCI = await tryImport(SPEC.svc), SCI = await tryImport(SPEC.scope), PERMI = await tryImport(SPEC.perm), DBI = await tryImport(SPEC.db), PDPAI = await tryImport(SPEC.pdpa);
  const COREI = BUILT_CORE ? await tryImport(SPEC.core) : { mod: null, err: "ไม่มีไฟล์" };
  const JSONI = await tryImport(SPEC.json);
  for (const m of [DBI.mod]) if (m) appMods.push(m);
  const SET = SETI.mod, SVC = SVCI.mod, SCOPE = SCI.mod, PERM = PERMI.mod, DB = DBI.mod, PDPA = PDPAI.mod;
  const fnOf = (mod: Rec | null, name: string, where: string): AnyFn => { const f = mod?.[name]; if (typeof f !== "function") throw new AssertFail(`${where} ไม่มี ${name}`); return f as AnyFn; };
  const prismaC = (): Rec => { const p = asRec(DB?.prisma); if (!p) throw new AssertFail(`ไม่มี prisma ใน core/db (${DBI.err.slice(0, 80)})`); return p; };
  const tdb = (ctx: Rec): Rec => asRec(fnOf(DB, "tenantDb", "core/db")(ctx)) ?? {};
  const dlg = (db: Rec, t: string): Rec => { const d = asRec(db[DELEGATE(t)]); if (!d) nb(`Prisma client ${DELEGATE(t)} (prisma generate)`); return d as Rec; };
  const needDb = () => { if (!DBOK) nb("ตาราง Vessel* (migration liveaboard ยังไม่ลงฐานเลน)"); };

  // ═══════════════ PC ตัวควบคุม ═══════════════
  section("PC", "ตัวควบคุม (ต้องเขียวตั้งแต่ก่อนมีงาน)");
  await st("PC-1", `ฐาน QC ต่อได้ + migration ฐาน ${BASE_LAST_MIG} ลงแล้ว`, async () => {
    const r = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "_prisma_migrations" WHERE migration_name = $1 AND finished_at IS NOT NULL AND rolled_back_at IS NULL`, [BASE_LAST_MIG]);
    eq(r[0]?.n, 1, "migration ฐาน");
  });
  await st("PC-2", "ตัวรัน tx/savepoint คืนรหัส 23514/23505/ผ่าน ถูก (TripHold · SellCounter · ROLLBACK)", async () => {
    const t = rid("pc"), u = rid("pcu");
    const r = await run([
      insStep("TripHold", { tenantId: t, unitId: u, departureId: "d", channel: "WEB", unitIds: [], purpose: "PAYMENT", capKeyHash: "x", requestHash: "x", idempotencyKey: "k", status: "NOPE", expiresAt: new Date() }),
      insStep("SellCounter", { tenantId: t, series: "TR", period: "6911", seq: 1 }), insStep("SellCounter", { tenantId: t, series: "TR", period: "6911", seq: 2 }),
      `UPDATE "SellCounter" SET seq = 3 WHERE "tenantId" = '${t}-ไม่มี'`,
    ]);
    eq(r, ["23514", "", "23505", "0ROWS"], "รหัส");
    eq((await q(`SELECT 1 FROM "SellCounter" WHERE "tenantId" = $1`, [t])).length, 0, "ROLLBACK ไม่ทิ้งแถว");
  });
  await st("PC-3", "ตัวจับข้อความตัวกัน: trigger ชั่วคราว (pg_temp · tx ROLLBACK) RAISE 'VESSEL_PLAN_LOCKED' 23001 ⇒ \"23001!\" · RAISE อื่น 23001 ⇒ \"23001\"", async () => {
    const r = await run([
      `CREATE TEMP TABLE qc_l11_t (id int, v int)`, `INSERT INTO qc_l11_t VALUES (1, 1)`,
      `CREATE FUNCTION pg_temp.qc_l11_f() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.v = 2 THEN RAISE EXCEPTION 'VESSEL_PLAN_LOCKED' USING ERRCODE = '23001'; END IF; IF NEW.v = 3 THEN RAISE EXCEPTION 'OTHER' USING ERRCODE = '23001'; END IF; RETURN NEW; END $$`,
      `CREATE TRIGGER qc_l11_tr BEFORE UPDATE ON qc_l11_t FOR EACH ROW EXECUTE FUNCTION pg_temp.qc_l11_f()`,
      `UPDATE qc_l11_t SET v = 2 WHERE id = 1`, `UPDATE qc_l11_t SET v = 3 WHERE id = 1`, `UPDATE qc_l11_t SET v = 4 WHERE id = 1`,
    ]);
    eq(r, ["", "", "", "", LOCK, "23001", ""], "รหัส");
  });
  // ORACLE-EDIT L1.1 (รอบตรวจซ้ำ): ตัวควบคุมของ CK-10/GD-17 — พิสูจน์ว่า PG ของฐานเลนรายงาน ON DELETE RESTRICT = 23001 (restrict_violation) และ NO ACTION = 23503 พร้อมชื่อ constraint
  await st("PC-7", "ตัวควบคุม FK (pg_temp · tx ROLLBACK): ลบแม่ที่ลูก ON DELETE RESTRICT อ้าง ⇒ \"23001@<ชื่อ FK>\" (ข้อความไม่มี VESSEL_) · NO ACTION ⇒ \"23503@<ชื่อ FK>\" · server_version_num ≥ 180000", async () => {
    const ver = Number((await q<{ v: string }>(`SELECT current_setting('server_version_num') AS v`))[0]?.v ?? 0);
    INFO.push(`PC-7: server_version_num=${ver}`);
    ok(ver >= 180000, `PG ${ver} < 18 (สมมติฐาน 23001 ของ FK RESTRICT ใช้ไม่ได้)`);
    const r = await run([
      `CREATE TEMP TABLE qc_l11_p (id int PRIMARY KEY)`, `INSERT INTO qc_l11_p VALUES (1), (2)`,
      `CREATE TEMP TABLE qc_l11_r (p int CONSTRAINT qc_l11_r_fk REFERENCES qc_l11_p ON DELETE RESTRICT)`, `CREATE TEMP TABLE qc_l11_n (p int CONSTRAINT qc_l11_n_fk REFERENCES qc_l11_p ON DELETE NO ACTION)`,
      `INSERT INTO qc_l11_r VALUES (1)`, `INSERT INTO qc_l11_n VALUES (2)`,
      `DELETE FROM qc_l11_p WHERE id = 1`, `DELETE FROM qc_l11_p WHERE id = 2`,
    ], codeX);
    eq(r, ["", "", "", "", "", "", "23001@qc_l11_r_fk", "23503@qc_l11_n_fk"], "รหัส");
  });

  // ── ร้านชั่วคราว (แพลตฟอร์ม) ──
  const tA = rid("tA"), tB = rid("tB"), tP = rid("tP"), tQ = rid("tQ"), tC = rid("tC");
  const uA = rid("uA"), uA2 = rid("uA2"), uB = rid("uB"), uP = rid("uP"), uQ = rid("uQ"), uC = rid("uC");
  let setupErr = "";
  type Actor = { role: "OWNER"; unitAccess: string[]; permissions: Rec; userId: string };
  let OWNER_A: Actor | null = null;
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"], [tP, "p"], [tQ, "q"], [tC, "c"]] as const) { await insertRow(pool, "Tenant", { id, name: `ทดสอบ L1.1 ${tag}`, slug: `${SLUG}${STAMP}-${tag}` }); tenantIds.push(id); }
    for (const [id, t, tag] of [[uA, tA, "a"], [uA2, tA, "a2"], [uB, tB, "b"], [uP, tP, "p"], [uQ, tQ, "q"], [uC, tC, "c"]] as const) await insertRow(pool, "BusinessUnit", { id, tenantId: t, type: "TRIPS", name: `หน่วยทริป ${tag}`, slug: `${SLUG}${tag}-${STAMP}` });
    const uid = rid("uoa");
    await insertRow(pool, "User", { id: uid, email: `${EMAIL_PREFIX}oa-${STAMP}@shark.local`, name: "ผู้ทดสอบ L1.1" });
    await insertRow(pool, "Membership", { id: rid("mb"), userId: uid, tenantId: tA, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify({}), acceptedAt: nowD() });
    OWNER_A = { role: "OWNER", unitAccess: ["*"], permissions: {}, userId: uid };
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => { if (setupErr) throw new AssertFail(`ตั้งร้านชั่วคราวไม่ได้: ${setupErr}`); };
  const ctxA = { tenantId: tA }, ctxB = { tenantId: tB };
  const SWEEP_NOW = new Date("2000-02-15T00:00:00Z"), SWEEP_REQ = "2000-01-01T00:00:00Z", SWEEP_CUT = "2000-01-16T00:00:00Z";
  const sweep = async (): Promise<number> => Number(await (fnOf(PDPA, "sweepPendingDeletes", "platform/pdpa") as (now: Date, g: number) => Promise<number>)(SWEEP_NOW, 30));
  const othersDue = async (mine: string) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE status = 'PENDING_DELETE' AND "deleteRequestedAt" < $1 AND id <> $2`, [SWEEP_CUT, mine]))[0]?.n ?? 0;

  await st("PC-4", "สองการเชื่อมต่อจริง: B UPDATE แถวที่ A ถือ FOR SHARE ⇒ B รอ (pg_stat_activity = Lock) จน A COMMIT ⇒ B ผ่าน (ตัวควบคุมของข้อแข่ง B1(3))", async () => {
    needSetup();
    const a = new pg.Client({ connectionString: process.env.DATABASE_URL }), b = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await a.connect(); await b.connect();
    try {
      for (const c of [a, b]) { await c.query("SET lock_timeout = '20s'"); await c.query("SET statement_timeout = '30s'"); }
      await a.query("BEGIN"); await a.query(`SELECT id FROM "Tenant" WHERE id = $1 FOR SHARE`, [tC]);
      const bPid = Number((await b.query("SELECT pg_backend_pid() AS p")).rows[0]?.p);
      await b.query("BEGIN");
      let bDone = false; const pB = b.query(`UPDATE "Tenant" SET name = name WHERE id = $1`, [tC]).then(() => { bDone = true; return ""; }, (e) => { bDone = true; return codeOf(e); });
      await sleep(600);
      const w = (await q<{ w: string | null }>(`SELECT wait_event_type AS w FROM pg_stat_activity WHERE pid = $1`, [bPid]))[0]?.w;
      ok(!bDone && w === "Lock", `B ไม่รอ (done=${bDone} wait=${w})`);
      await a.query("COMMIT");
      eq(await pB, "", "B หลัง A commit");
      await b.query("ROLLBACK");
    } finally { await a.end().catch(() => undefined); await b.end().catch(() => undefined); }
  });
  await st("PC-5", "sweepPendingDeletes(now=2000-02-15, 30) ลบเฉพาะร้านชั่วคราวที่ deleteRequestedAt 2000-01-01 (TripResource ของร้าน) · ร้านอื่นไม่เข้าเกณฑ์ (ตัวควบคุมของ PG)", async () => {
    needSetup();
    eq(await othersDue(tC), 0, "ร้านอื่นที่เข้าเกณฑ์ (ห้ามรันต่อ)");
    await insertRow(pool, "TripResource", { id: rid("res"), tenantId: tC, unitId: uC, kind: "BOAT", name: "เรือควบคุม", updatedAt: nowD() });
    await pool.query(`UPDATE "Tenant" SET status = 'PENDING_DELETE', "deleteRequestedAt" = $2 WHERE id = $1`, [tC, SWEEP_REQ]);
    const n = await sweep();
    ok(n >= 1, `sweep คืน ${n}`);
    eq((await q(`SELECT 1 FROM "Tenant" WHERE id = $1`, [tC])).length, 0, "ร้านควบคุมถูกลบ");
    eq((await q(`SELECT 1 FROM "TripResource" WHERE "tenantId" = $1`, [tC])).length, 0, "TripResource ของร้าน");
    tenantIds.splice(tenantIds.indexOf(tC), 1);
  });
  await st("PC-6", "tenantDb แยกร้าน/หน่วยบนตารางเดิม (TripResource): ร้าน B = 0 · หน่วยอื่นของร้าน A = 0 · ร้าน A หน่วยเดียวกัน = 1", async () => {
    needSetup();
    const id = rid("res"); await insertRow(pool, "TripResource", { id, tenantId: tA, unitId: uA, kind: "VAN", name: "รถควบคุม", updatedAt: nowD() });
    const n = async (ctx: Rec) => ((await (dlg(tdb(ctx), "TripResource").findMany as AnyFn)({ where: { id } })) as unknown[]).length;
    eq([await n({ tenantId: tB, unitId: uB }), await n({ tenantId: tA, unitId: uA2 }), await n({ tenantId: tA, unitId: uA })], [0, 0, 1], "B · A/อื่น · A");
  });
  groupLine("PC");

  // ═══════════════ P0 ของเดิมไม่เปลี่ยน ═══════════════
  section("P0", "ของเดิมไม่เปลี่ยน (เขียวตั้งแต่ก่อนสร้าง)");
  await st("P0-1", `migration เดิมทุกโฟลเดอร์ ≤ ${BASE_LAST_MIG} ลงครบ (finished · ไม่ rolled back) · ไม่มีแถวล้มค้าง · ชื่อโฟลเดอร์ ${MIG_NAME} อยู่หลังทั้งหมด`, async () => {
    const dirs = readdirSync(join(ROOT, "prisma/migrations")).filter((d) => /^\d{14}_/.test(d) && d <= BASE_LAST_MIG);
    const rows = await q<{ migration_name: string; finished_at: Date | null; rolled_back_at: Date | null }>(`SELECT migration_name, finished_at, rolled_back_at FROM "_prisma_migrations"`);
    const okNames = new Set(rows.filter((r) => r.finished_at && !r.rolled_back_at).map((r) => r.migration_name));
    eq(dirs.filter((d) => !okNames.has(d)), [], "โฟลเดอร์ที่ยังไม่ลง");
    eq(rows.filter((r) => !r.finished_at && !r.rolled_back_at).map((r) => r.migration_name), [], "แถวล้มค้าง");
    ok(dirs.every((d) => d < MIG_NAME), "ชื่อโฟลเดอร์ใหม่ต้องเรียงหลังของเดิม");
  });
  await st("P0-2", "TripUnit/TripDeparture: คอลัมน์เดิมครบ (berthId cabinId sortKey · vesselId deckPlanVersionId) · ดัชนีเดิม TripUnit ครบ (unique departureId+berthId · departureId+status · allotmentId · holdId)", async () => {
    const tu = (await cols("TripUnit")).map((c) => c.column_name), td = (await cols("TripDeparture")).map((c) => c.column_name);
    eq(["departureId", "berthId", "cabinId", "sortKey", "status", "holdId", "bookingItemId", "allotmentId", "version"].filter((c) => !tu.includes(c)), [], "TripUnit ขาด");
    eq(["vesselId", "deckPlanVersionId", "capacity", "sold", "held", "reserved"].filter((c) => !td.includes(c)), [], "TripDeparture ขาด");
    const ix = await ixOf("TripUnit");
    const has = (c: string[], u: boolean) => ix.some((r) => r.uniq === u && isDeepStrictEqual(r.cols, c));
    eq([has(["departureId", "berthId"], true), has(["departureId", "status"], false), has(["allotmentId"], false), has(["holdId"], false)], [true, true, true, true], "ดัชนีเดิม");
  });
  const depRow = (t: string, u: string, o: Rec = {}): Rec => ({ id: rid("dep"), tenantId: t, unitId: u, productId: rid("prd"), localDate: "2027-02-14", startsAt: new Date("2027-02-14T11:00:00Z"), endsAt: new Date("2027-02-18T03:00:00Z"), status: "OPEN", capacity: 20, updatedAt: nowD(), ...o });
  await st("P0-3", "แทรกรอบทัวร์ (ไม่มีเรือ) ผ่าน · TripUnit ซ้ำ (departureId, berthId) ⇒ 23505 · รอบที่มี vesselId + deckPlanVersionId ผ่าน (tx ROLLBACK)", async () => {
    needSetup();
    const d = depRow(tA, uA);
    const tu = (o: Rec): Rec => ({ id: rid("tu"), tenantId: tA, unitId: uA, departureId: String(d.id), berthId: "b1", cabinId: "c1", sortKey: sk(0, 0, 0), status: "FREE", updatedAt: nowD(), ...o });
    eq(await run([insStep("TripDeparture", d), insStep("TripUnit", tu({})), insStep("TripUnit", tu({ cabinId: "c2" })), insStep("TripDeparture", depRow(tA, uA, { vesselId: "v", deckPlanVersionId: "p" }))]), ["", "", "23505", ""], "รหัส");
  });
  await st("P0-4", "ทะเบียนค่าตั้งเดิม: T31 trips.pax.cabinSharing chain UNIT→VESSEL→DEPARTURE · คีย์ที่มีชั้น VESSEL = 3 ตัวเดิม (T31 T59 T60) · ไม่มีคีย์ trips.* ที่ชื่อมี vessel/liveaboard/deckplan · trips.resource.edit ยังมี · ไม่มีสิทธิ์ trips.vessel.* (ORACLE-EDIT L1.2a1: ทรีที่มี L1.2 ⇒ = [trips.vessel.edit, trips.vessel.publish] ตรงตัว)", () => {
    const listDefs = fnOf(SET, "listDefs", "settings") as (d: string) => Rec[];
    const defs = listDefs("trips");
    ok(defs.length > 0, `ทะเบียน trips ว่าง (${SETI.err.slice(0, 60)})`);
    eq(R((fnOf(SET, "getDef", "settings") as (k: string) => unknown)("trips.pax.cabinSharing")).chain, ["UNIT", "VESSEL", "DEPARTURE"], "T31 chain");
    eq(defs.filter((d) => JSON.stringify(d.chain ?? []).includes("VESSEL")).map((d) => String(d.key)).sort(), ["trips.marine.manifestColumns", "trips.marine.tm30Notice", "trips.pax.cabinSharing"], "คีย์ชั้น VESSEL");
    eq(defs.map((d) => String(d.key)).filter((k) => /vessel|liveaboard|deckplan/i.test(k)), [], "คีย์ใหม่ของเรือ");
    const keys = [...((PERM?.PERMISSION_KEYS as Set<string> | undefined) ?? new Set<string>())];
    ok(keys.includes("trips.resource.edit"), "ไม่มี trips.resource.edit");
    // ORACLE-EDIT L1.2a1: ใบ L1.2 §5 (SN-8) บังคับ 2 คีย์ตรงตัว — ทรีที่มี L1.2 ⇒ [edit, publish] · ไม่มี ⇒ ว่าง (ค่าเดิม)
    eq(keys.filter((k) => /^trips\.(vessel|liveaboard|deckplan)/i.test(k)).sort(), HAS_L12 ? VESSEL_PERMS_L12 : [], "สิทธิ์ใหม่ของเรือ");
  });
  await st("P0-5", "ทะเบียน scope: TripUnit/TripDeparture = unit · ทุก model ใน prisma/schema ลงทะเบียน (assertRegistryComplete ไม่โยน · fitness F1 แบบ static)", () => {
    const scopeOf = fnOf(SCOPE, "scopeOf", "core/scope") as (m: string) => Rec;
    eq([scopeOf("TripUnit").axis, scopeOf("TripDeparture").axis], ["unit", "unit"], "แกน");
    const models: string[] = [];
    for (const f of readdirSync(join(ROOT, "prisma/schema")).filter((x) => x.endsWith(".prisma"))) for (const m of read(`prisma/schema/${f}`).matchAll(/^model\s+(\w+)\s*\{/gm)) models.push(m[1]);
    (fnOf(SCOPE, "assertRegistryComplete", "core/scope") as (m: string[]) => void)(models);
  });
  groupLine("P0");

  // ═══════════════ ฟิกซ์เจอร์ผัง (commit · ใช้ทั้ง CK GD XT PG FX ST NS) ═══════════════
  let FA: Full | null = null, FP: Full | null = null;
  let VA2: { vessel: string; v1: Plan } | null = null, VB: { vessel: string; v1: Plan; typeS: string } | null = null, VQ: { vessel: string; v1: Plan } | null = null;
  const VR: { vessel: string; v1: Plan }[] = [];
  let typeX = "", typeU2 = "", typeUnused = "";
  let fxErr = "";
  if (DBOK && !setupErr) {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      const vA = vesselRow(tA, uA, "QCA"); await insertRow(c, "Vessel", vA);
      const vA2 = vesselRow(tA, uA, "QCA2"); await insertRow(c, "Vessel", vA2);
      const tyA: Record<string, string> = {};
      const rows = [typeRow(tA, uA, String(vA.id), "M", PRICE.M), typeRow(tA, uA, String(vA.id), "D", PRICE.D), typeRow(tA, uA, null, "S", PRICE.S), typeRow(tA, uA, String(vA2.id), "X", null), typeRow(tA, uA2, null, "S", null), typeRow(tA, uA, null, "Z", null)];
      for (const r of rows) await insertRow(c, "VesselCabinType", r);
      tyA.M = String(rows[0].id); tyA.D = String(rows[1].id); tyA.S = String(rows[2].id); typeX = String(rows[3].id); typeU2 = String(rows[4].id); typeUnused = String(rows[5].id);
      // เรือเต็ม A: ใช้ Vessel vA ที่สร้างแล้ว (mkFull สร้างเรือใหม่ ⇒ สร้างแผนเองตรงนี้)
      const ver1 = versionRow(tA, uA, String(vA.id), 1); await insertRow(c, "VesselDeckPlanVersion", ver1);
      const v1 = await mkPlan(c, tA, uA, String(vA.id), String(ver1.id), SMALL_SPEC(), tyA, new Map());
      await c.query(publishSql(v1.versionId, "2026-06-01", v1.n, v1.nSell));
      const ver2 = versionRow(tA, uA, String(vA.id), 2, { basedOnVersionId: v1.versionId }); await insertRow(c, "VesselDeckPlanVersion", ver2);
      const keys: KeyMap = new Map();
      const v2 = await mkPlan(c, tA, uA, String(vA.id), String(ver2.id), V2_SPEC, tyA, keys);
      await c.query(publishSql(v2.versionId, "2027-01-01", v2.n, v2.nSell));
      await c.query(`UPDATE "VesselDeckPlanVersion" SET status = 'RETIRED', "retiredAt" = now() WHERE id = '${v1.versionId}'`);
      const ver3 = versionRow(tA, uA, String(vA.id), 3, { effectiveFrom: "2027-05-01", basedOnVersionId: v2.versionId }); await insertRow(c, "VesselDeckPlanVersion", ver3);
      const v3 = await mkPlan(c, tA, uA, String(vA.id), String(ver3.id), V3_SPEC, tyA, keys);
      FA = { vessel: String(vA.id), types: tyA, v1, v2, v3 };
      const ver4 = versionRow(tA, uA, String(vA2.id), 1); await insertRow(c, "VesselDeckPlanVersion", ver4);
      VA2 = { vessel: String(vA2.id), v1: await mkPlan(c, tA, uA, String(vA2.id), String(ver4.id), SMALL_SPEC("X"), { X: typeX }, new Map()) };
      // ร้าน B
      const vB = vesselRow(tB, uB, "QCB"); await insertRow(c, "Vessel", vB);
      const tyB = typeRow(tB, uB, null, "S", PRICE.S); await insertRow(c, "VesselCabinType", tyB);
      const verB = versionRow(tB, uB, String(vB.id), 1); await insertRow(c, "VesselDeckPlanVersion", verB);
      VB = { vessel: String(vB.id), typeS: String(tyB.id), v1: await mkPlan(c, tB, uB, String(vB.id), String(verB.id), SMALL_SPEC(), { S: String(tyB.id) }, new Map()) };
      // ร้าน P (ต้นไม้ลึกครบ · ให้ PG ลบผ่าน sweep) · ร้าน Q (ลบผ่าน GUC)
      const tyP = [typeRow(tP, uP, null, "M", PRICE.M), typeRow(tP, uP, null, "D", PRICE.D), typeRow(tP, uP, null, "S", PRICE.S)];
      for (const r of tyP) await insertRow(c, "VesselCabinType", r);
      FP = await mkFull(c, tP, uP, "QCP", { M: String(tyP[0].id), D: String(tyP[1].id), S: String(tyP[2].id) });
      const pM = typeRow(tP, uP, FP.vessel, "PM", null); await insertRow(c, "VesselCabinType", pM); // ประเภทผูกเรือ (ชั้น type→vessel)
      const tyQ = typeRow(tQ, uQ, null, "S", null); await insertRow(c, "VesselCabinType", tyQ);
      const q1 = await mkVesselWithVersion(c, tQ, uQ, "QCQ", SMALL_SPEC(), { S: String(tyQ.id) });
      await c.query(publishSql(q1.v1.versionId, "2027-01-01", q1.v1.n, q1.v1.nSell));
      VQ = { vessel: q1.vessel, v1: q1.v1 };
      // เรือแข่ง 4 ลำ (ร่างเล็ก)
      for (const i of [1, 2, 3, 4]) { const r = await mkVesselWithVersion(c, tA, uA, `QCR${i}`, SMALL_SPEC(), tyA); VR.push({ vessel: r.vessel, v1: r.v1 }); }
      await c.query("COMMIT");
    } catch (e) { fxErr = errMsg(e); try { await c.query("ROLLBACK"); } catch { /* */ } FA = null; console.log(`  ⚠️ สร้างฟิกซ์เจอร์ผังไม่สำเร็จ: ${fxErr}`); }
    finally { c.release(); }
  }
  const needFx = (): Full => { needDb(); needSetup(); if (!FA || fxErr) throw new AssertFail(`ฟิกซ์เจอร์ผังสร้างไม่ได้: ${fxErr}`); return FA; };

  // ═══════════════ MG migration / แคตตาล็อก ═══════════════
  section("MG", "migration · ตาราง/คอลัมน์/ดัชนี/FK/CHECK ในแคตตาล็อก · scope.ts");
  const migSql = read(`${MIG_DIR}/migration.sql`), downSql = read(`${MIG_DIR}/down.sql`);
  /** แยกคำสั่งระดับบน (เคารพ $$…$$ และ '…') หลังตัดคอมเมนต์ */
  const splitSql = (sql: string): string[] => {
    const s = stripSqlComments(sql); const out: string[] = []; let cur = "", dollar: string | null = null, quote = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (!quote && ch === "$") { const m = /^\$[A-Za-z_]*\$/.exec(s.slice(i)); if (m) { if (dollar === null) dollar = m[0]; else if (dollar === m[0]) dollar = null; cur += m[0]; i += m[0].length - 1; continue; } }
      if (dollar === null && ch === "'") quote = !quote;
      if (dollar === null && !quote && ch === ";") { if (cur.trim()) out.push(cur.trim().replace(/\s+/g, " ")); cur = ""; continue; }
      cur += ch;
    }
    if (cur.trim()) out.push(cur.trim().replace(/\s+/g, " "));
    return out;
  };
  await st("MG-1", `โฟลเดอร์ ${MIG_DIR}/ มี migration.sql + down.sql · ลงฐานเลนแล้ว (_prisma_migrations finished) · ไม่มีโฟลเดอร์ใหม่อื่นของใบนี้ (ORACLE-EDIT L1.2a1: ทรีที่มี L1.2 ⇒ ชื่อ liveaboard 3 ตัวตรงตัว + l12 ลงฐานแล้ว)`, async () => {
    if (!existsSync(join(ROOT, MIG_DIR))) nb(`โฟลเดอร์ ${MIG_DIR}`);
    ok(migSql.length > 0, "ไม่มี migration.sql"); ok(downSql.length > 0, "ไม่มี down.sql");
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "_prisma_migrations" WHERE migration_name = $1 AND finished_at IS NOT NULL AND rolled_back_at IS NULL`, [MIG_NAME]))[0]?.n, 1, "ลงฐานเลน");
    // ORACLE-EDIT L1.1 (ผู้คุม · มติรอบ 3): รอบแก้เพิ่ม migration ต่อท้าย `20270210010000_liveaboard_b` ตามมติ — ตรึงชื่อทั้งสองตรงตัว และตัวที่สองต้องลงฐานแล้ว
    // ORACLE-EDIT L1.2a1: ใบ L1.2 §2.0 (SN-9) เพิ่มโฟลเดอร์ที่สาม `20270211000000_liveaboard_l12` — ทรีที่มี L1.2 ⇒ 3 ชื่อตรงตัว + ตัวที่สามลงฐานแล้ว · ไม่มี ⇒ 2 ชื่อเดิม
    eq(readdirSync(join(ROOT, "prisma/migrations")).filter((d) => /liveaboard/i.test(d)).sort(), HAS_L12 ? [MIG_NAME, "20270210010000_liveaboard_b", MIG_L12] : [MIG_NAME, "20270210010000_liveaboard_b"], "โฟลเดอร์ชื่อ liveaboard");
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "_prisma_migrations" WHERE migration_name = $1 AND finished_at IS NOT NULL AND rolled_back_at IS NULL`, ["20270210010000_liveaboard_b"]))[0]?.n, 1, "ลงฐานเลน (_b)");
    if (HAS_L12) eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "_prisma_migrations" WHERE migration_name = $1 AND finished_at IS NOT NULL AND rolled_back_at IS NULL`, [MIG_L12]))[0]?.n, 1, "ลงฐานเลน (l12)");
  });
  await st("MG-2", "migration.sql เพิ่มอย่างเดียว: ไม่มี DROP/UPDATE/DELETE/TRUNCATE/INSERT/RENAME/ALTER COLUMN/CREATE|ALTER TYPE ระดับบน · ตารางเดิมแตะได้แค่ CREATE INDEX บน TripUnit + ADD CONSTRAINT บน TripDeparture", () => {
    if (!migSql) nb("migration.sql");
    const stmts = splitSql(migSql);
    const bad: string[] = [];
    const NEW = new Set<string>(TABLES);
    for (const s of stmts) {
      if (/^(DROP|UPDATE|DELETE|TRUNCATE|INSERT|COPY|GRANT|REVOKE)\b/i.test(s) || /^(CREATE|ALTER)\s+TYPE\b/i.test(s) || /^ALTER\s+INDEX\b/i.test(s)) { bad.push(s.slice(0, 80)); continue; }
      const at = /^ALTER\s+TABLE\s+(?:ONLY\s+)?"?(\w+)"?\s+(.*)$/i.exec(s);
      if (at) {
        if (/\b(RENAME|ALTER\s+COLUMN|DROP\b|SET\s+DATA\s+TYPE|DISABLE|ENABLE|OWNER)/i.test(at[2])) { bad.push(s.slice(0, 80)); continue; }
        if (!NEW.has(at[1]) && !(at[1] === "TripDeparture" && new RegExp(`ADD CONSTRAINT "?${DEP_CHECK}"?`).test(at[2]))) bad.push(`ตารางเดิม: ${s.slice(0, 80)}`);
        continue;
      }
      const ix = /^CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:CONCURRENTLY\s+)?(?:IF NOT EXISTS\s+)?"?\w+"?\s+ON\s+(?:ONLY\s+)?"?(\w+)"?/i.exec(s);
      if (ix) { if (/CONCURRENTLY/i.test(s)) bad.push(`CONCURRENTLY: ${s.slice(0, 60)}`); if (!NEW.has(ix[1]) && ix[1] !== "TripUnit") bad.push(`ดัชนีตารางเดิม: ${s.slice(0, 80)}`); if (ix[1] === "TripUnit" && /UNIQUE/i.test(s)) bad.push(`TripUnit UNIQUE: ${s.slice(0, 60)}`); continue; }
      const tr = /^CREATE\s+TRIGGER\s+"?\w+"?\s+.*?\sON\s+"?(\w+)"?/i.exec(s);
      if (tr && !NEW.has(tr[1])) bad.push(`trigger บนตารางเดิม: ${s.slice(0, 80)}`);
    }
    eq(bad, [], "คำสั่งต้องห้าม");
    ok(stmts.some((s) => /^CREATE TABLE "?Vessel"?/i.test(s)), "ไม่มี CREATE TABLE Vessel");
  });
  await st("MG-3", "7 ตารางตาม §2 ทีละตาราง: ชุดคอลัมน์ตรงตัว (ไม่มี basis · ไม่มีคอลัมน์นอกใบ) · ชนิด · NULL ได้/ไม่ได้ · lengthM numeric(5,2) · photoFileIds text[] (ORACLE-EDIT L1.2a1: ทรีที่มี L1.2 ⇒ VesselDeckPlanVersion + revision integer NOT NULL · lastIdemKey/lastIdemHash text NULL)", async () => {
    needDb();
    const bad: string[] = [];
    for (const t of TABLES) {
      const cs = await cols(t);
      if (!cs.length) { bad.push(`${t}: ไม่มีตาราง`); continue; }
      const got = new Map(cs.map((c) => [c.column_name, c] as [string, ColRow]));
      const want = new Map(COLS[t].map((c) => [c[0], c] as [string, ColSpec]));
      for (const [n] of got) if (!want.has(n)) bad.push(`${t}.${n} นอกใบ`);
      for (const [n, ty, nul] of COLS[t]) {
        const g = got.get(n);
        if (!g) { bad.push(`${t}.${n} ไม่มี`); continue; }
        if (g.data_type !== ty) bad.push(`${t}.${n} ชนิด ${g.data_type}≠${ty}`);
        if ((g.is_nullable === "YES") !== nul) bad.push(`${t}.${n} nullable ${g.is_nullable}`);
        if (ty === A && g.udt_name !== "_text") bad.push(`${t}.${n} ${g.udt_name}`);
        if (ty === N && (g.numeric_precision !== 5 || g.numeric_scale !== 2)) bad.push(`${t}.${n} numeric(${g.numeric_precision},${g.numeric_scale})`);
      }
    }
    eq(bad, [], "คอลัมน์");
  });
  await st("MG-4", "ไม่มีตารางนอกใบ: CabinAssignment (m1 → L1.4) · TripFolio* · TripDiveGroup* · TripSupplierPeerLink · TripGroupQuoteRequest (หนี้ §9.3 ไม่รับ) ยังไม่มี", async () => {
    needDb();
    const extra: string[] = [];
    for (const t of ["CabinAssignment", "VesselCabinAssignment", "TripFolio", "TripFolioItem", "TripDiveGroup", "TripSupplierPeerLink", "TripGroupQuoteRequest"]) if (await tableExists(t)) extra.push(t);
    eq(extra, [], "ตารางนอกใบ");
  });
  await st("MG-5", `unique/partial/NND ${UQ_SPEC.length} ตัว + ดัชนี ${IX_SPEC.length} ตัว (รวม TripUnit(departureId, cabinId, sortKey) ไม่ unique) อยู่ในแคตตาล็อก`, async () => {
    needDb();
    const miss: string[] = [];
    for (const [t, c, pred, nnd] of UQ_SPEC) {
      const ix = await ixOf(t);
      if (!ix.some((r) => r.uniq && isDeepStrictEqual(r.cols, c) && (pred ? r.pred !== null && pred.test(r.pred) : r.pred === null) && (!nnd || r.nnd))) miss.push(`${t}(${c.join(",")})${pred ? " partial" : ""}${nnd ? " NND" : ""}`);
    }
    for (const [t, c] of IX_SPEC) { const ix = await ixOf(t); if (!ix.some((r) => isDeepStrictEqual(r.cols, c) && (t !== "TripUnit" || !r.uniq))) miss.push(`ดัชนี ${t}(${c.join(",")})`); }
    eq(miss, [], "ขาด");
  });
  await st("MG-6", `FK ผสม ${FK_SPEC.length} ตัวตรงตัว (ON DELETE RESTRICT · ON UPDATE NO ACTION) · ไม่มี FK อื่นเข้า/ออก 7 ตาราง (ไม่มี FK ไป Trip*/FileAsset/TripResource)`, async () => {
    needDb();
    const all = await fks();
    const want = FK_SPEC.map(([s, sc, d, dc]) => `${s}->${d}[${fkSig(sc, dc)}]`).sort();
    const got = all.map((f) => `${f.src}->${f.dst}[${fkSig(f.scols, f.dcols)}]`).sort();
    const missing = want.filter((w) => !got.includes(w)), extra = got.filter((g) => !want.includes(g));
    ok(!missing.length && !extra.length, `ขาด ${missing.join(" ")} · เกิน ${extra.join(" ")}`);
    eq(all.filter((f) => f.del !== "r" || f.upd !== "a").map((f) => `${f.name}:${f.del}${f.upd}`), [], "ON DELETE/UPDATE");
  });
  await st("MG-7", "CHECK ชุดค่าตามชื่อ \"<Table>_<col>_check\" (status ×3 · bedType · bedKind) มีค่าตรงชุด · CHECK ใหม่บน TripDeparture ชื่อ " + DEP_CHECK, async () => {
    needDb();
    const bad: string[] = [];
    for (const [t, c, vals] of SET_CHECKS) { const d = await conDef(t, `${t}_${c}_check`); if (!d) bad.push(`${t}_${c}_check ไม่มี`); else if (!isDeepStrictEqual(literalsOf(d).sort(), [...vals].sort())) bad.push(`${t}_${c}_check ${fmt(literalsOf(d))}`); }
    const dd = await conDef("TripDeparture", DEP_CHECK);
    if (!dd || !/deckPlanVersionId"?\s+IS\s+NULL/i.test(dd) || !/vesselId"?\s+IS\s+NOT\s+NULL/i.test(dd)) bad.push(`${DEP_CHECK}: ${fmt(dd)}`);
    eq(bad, [], "CHECK");
  });
  await st("MG-8", "trigger + ฟังก์ชันตัวกัน: vessel_plan_guard BEFORE INSERT/UPDATE/DELETE ROW บน Deck/Cabin/Berth · vessel_plan_version_guard บนเวอร์ชัน · vessel_cabin_type_guard BEFORE DELETE+UPDATE (UPDATE OF ครอบ id/tenantId/unitId/vesselId หรือทุกคอลัมน์ · มติรอบ 3 XH-1) บนประเภท · search_path ตรึง pg_catalog, public · ไม่มี trigger อื่นบน 7 ตาราง", async () => {
    needDb();
    type TgRow = { tbl: string; fn: string; tgtype: number; cols: string[] };
    const rows = await q<TgRow>(`SELECT c.relname AS tbl, p.proname AS fn, t.tgtype::int AS tgtype, ARRAY(SELECT a.attname::text FROM unnest(t.tgattr::int2[]) k(n) JOIN pg_attribute a ON a.attrelid = t.tgrelid AND a.attnum = k.n) AS cols FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_proc p ON p.oid = t.tgfoid JOIN pg_namespace n ON n.oid = c.relnamespace WHERE NOT t.tgisinternal AND n.nspname = current_schema() AND c.relname = ANY($1::text[])`, [[...TABLES]]);
    // tgtype: 1 ROW · 2 BEFORE · 4 INSERT · 8 DELETE · 16 UPDATE
    const sig = (r: TgRow) => `${r.tbl}:${r.fn}:${r.tgtype & 1 ? "ROW" : "STMT"}:${r.tgtype & 2 ? "BEFORE" : "AFTER"}:${["I", "D", "U"].filter((_, i) => r.tgtype & [4, 8, 16][i]).join("")}`;
    const want = [...["VesselDeck", "VesselCabin", "VesselBerth"].map((t) => `${t}:${FN_PLAN}:ROW:BEFORE:IDU`), `VesselDeckPlanVersion:${FN_VER}:ROW:BEFORE:IDU`, `VesselCabinType:${FN_TYPE}:ROW:BEFORE:DU`].sort();
    // ยอมแยกเป็นหลาย trigger ต่อเหตุการณ์ได้: รวมบิตต่อ (ตาราง, ฟังก์ชัน)
    const merged = new Map<string, TgRow>();
    for (const r of rows) { const k = `${r.tbl}|${r.fn}`; const m = merged.get(k); merged.set(k, m ? { ...m, tgtype: m.tgtype | r.tgtype } : r); }
    eq([...merged.values()].map(sig).sort(), want, "trigger");
    // ORACLE-EDIT L1.1 (มติผู้คุม รอบ 3 · XH-1 เป็นด่าน): vessel_cabin_type_guard ต้องกันทั้ง BEFORE DELETE และ BEFORE UPDATE (เดิม ":D") · UPDATE OF ต้องครอบคอลัมน์ตัวตน
    const typeUpd = rows.filter((r) => r.tbl === "VesselCabinType" && r.fn === FN_TYPE && (r.tgtype & 16) !== 0);
    const IDENT = ["id", "tenantId", "unitId", "vesselId"];
    const updCols = new Set(typeUpd.flatMap((r) => r.cols));
    ok(typeUpd.length > 0 && (typeUpd.some((r) => r.cols.length === 0) || IDENT.every((c) => updCols.has(c))), `UPDATE OF ของ vessel_cabin_type_guard ต้องครอบ ${IDENT.join("/")} (หรือไม่ระบุคอลัมน์) · ได้ ${fmt(typeUpd.map((r) => r.cols))}`);
    const fns = await q<{ name: string; cfg: string[] | null }>(`SELECT proname AS name, proconfig AS cfg FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = current_schema() AND proname = ANY($1::text[])`, [[FN_PLAN, FN_VER, FN_TYPE]]);
    eq(fns.map((f) => f.name).sort(), [FN_PLAN, FN_TYPE, FN_VER].sort(), "ฟังก์ชัน");
    eq(fns.filter((f) => !(f.cfg ?? []).some((c) => /^search_path=pg_catalog,\s*public$/.test(c))).map((f) => `${f.name}:${fmt(f.cfg)}`), [], "search_path");
  });
  await st("MG-9", "ตัวกันเทียบทั้งแถว (B1(4) แบบอ่านนิยาม): vessel_plan_guard/vessel_plan_version_guard มี `IS DISTINCT FROM OLD` · อ่านสถานะแม่ด้วย FOR SHARE · ทางหนี shark.ledger_purge + PENDING_DELETE · ERRCODE 23001 · VESSEL_PLAN_LOCKED", async () => {
    needDb();
    const src = async (n: string) => (await q<{ s: string }>(`SELECT pg_get_functiondef(p.oid) AS s FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace WHERE ns.nspname = current_schema() AND proname = $1`, [n]))[0]?.s ?? "";
    const p = await src(FN_PLAN), v = await src(FN_VER), ty = await src(FN_TYPE);
    if (!p) nb(FN_PLAN);
    const miss: string[] = [];
    for (const [n, s, res] of [[FN_PLAN, p, [/IS\s+DISTINCT\s+FROM\s+OLD/i, /FOR\s+SHARE/i, /shark\.ledger_purge/, /PENDING_DELETE/, /23001/, /VESSEL_PLAN_LOCKED/]], [FN_VER, v, [/IS\s+DISTINCT\s+FROM\s+OLD/i, /shark\.ledger_purge/, /PENDING_DELETE/, /23001/, /VESSEL_PLAN_LOCKED/, /count\s*\(/i]], [FN_TYPE, ty, [/shark\.ledger_purge/, /PENDING_DELETE/, /23001/]]] as [string, string, RegExp[]][])
      for (const re of res) if (!re.test(s)) miss.push(`${n}∌${re.source}`);
    eq(miss, [], "นิยาม");
  });
  await st("MG-10", "scope.ts: 7 โมเดล = unit · ลำดับใน registeredModels = ลูกก่อนแม่ตาม §5 (VesselBerth VesselCabin VesselDeck VesselDeckPlanVersion VesselCabinProfile VesselCabinType Vessel)", () => {
    const reg = (fnOf(SCOPE, "registeredModels", "core/scope") as () => string[])();
    if (!reg.includes("Vessel")) nb("ทะเบียน scope ของ Vessel*");
    const scopeOf = fnOf(SCOPE, "scopeOf", "core/scope") as (m: string) => Rec;
    eq(SCOPE_ORDER.map((m) => (reg.includes(m) ? String(scopeOf(m).axis) : "ไม่มี")), SCOPE_ORDER.map(() => "unit"), "แกน");
    eq(reg.filter((m) => SCOPE_ORDER.includes(m)), SCOPE_ORDER, "ลำดับ");
  });
  await st("MG-11", "down.sql (รันมือ): หมายเหตุตรวจก่อนถอย (count Vessel · TripDeparture vesselId/deckPlanVersionId) · DROP TRIGGER→FUNCTION ×3→TABLE ×7 ลูกก่อนแม่ → DROP INDEX TripUnit ใหม่ → DROP CONSTRAINT " + DEP_CHECK, async () => {
    if (!downSql) nb("down.sql");
    const s = downSql;
    const miss: string[] = [];
    if (!/count\(\*\)[^\n]*"Vessel"/i.test(s)) miss.push("ตรวจก่อนถอย Vessel");
    if (!/deckPlanVersionId/.test(s)) miss.push("ตรวจก่อนถอย deckPlanVersionId");
    if (!/DROP\s+TRIGGER/i.test(stripSqlComments(s))) miss.push("DROP TRIGGER");
    for (const f of [FN_PLAN, FN_VER, FN_TYPE]) if (!new RegExp(`DROP\\s+FUNCTION\\s+(IF\\s+EXISTS\\s+)?"?${f}"?`, "i").test(s)) miss.push(`DROP FUNCTION ${f}`);
    const pos = DEL_ORDER.map((t) => { const m = new RegExp(`DROP\\s+TABLE\\s+(IF\\s+EXISTS\\s+)?"${t}"`, "i").exec(stripSqlComments(s)); return m ? m.index : -1; });
    DEL_ORDER.forEach((t, i) => { if (pos[i] < 0) miss.push(`DROP TABLE ${t}`); });
    if (pos.every((p) => p >= 0)) for (const [a, b] of [[0, 1], [1, 2], [1, 4], [1, 5], [2, 3], [3, 6], [4, 6], [5, 6]]) if (pos[a] > pos[b]) miss.push(`ลำดับ ${DEL_ORDER[a]} ก่อน ${DEL_ORDER[b]}`);
    const tuIx = DBOK ? (await ixOf("TripUnit")).find((r) => isDeepStrictEqual(r.cols, ["departureId", "cabinId", "sortKey"]))?.name : undefined;
    if (!tuIx || !new RegExp(`DROP\\s+INDEX\\s+(IF\\s+EXISTS\\s+)?"?${tuIx}"?`, "i").test(s)) miss.push(`DROP INDEX TripUnit (${tuIx ?? "ไม่พบดัชนี"})`);
    if (!new RegExp(`DROP\\s+CONSTRAINT\\s+(IF\\s+EXISTS\\s+)?"?${DEP_CHECK}"?`, "i").test(s)) miss.push(`DROP CONSTRAINT ${DEP_CHECK}`);
    eq(miss, [], "down.sql");
  });
  await st("MG-12", "down.sql ถอยได้จริงแล้ว migration.sql ลงซ้ำได้ (ทั้งหมดใน tx เดียวที่ ROLLBACK · ตัดคำสั่งที่แตะ _prisma_migrations ทิ้งก่อนรัน) · หลังถอย 7 ตาราง/3 ฟังก์ชัน/ดัชนี/CHECK หาย · หลังลงซ้ำกลับมา", async () => {
    needDb(); if (!downSql || !migSql) nb("down.sql/migration.sql");
    const runnable = (sql: string) => splitSql(sql).filter((x) => !/_prisma_migrations/.test(x)).join(";\n");
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
    try {
      await c.query("SET lock_timeout = '20s'"); await c.query("BEGIN");
      const state = async () => {
        const t = await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM unnest($1::text[]) x WHERE to_regclass('"' || x || '"') IS NOT NULL`, [[...TABLES]]);
        const f = await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = current_schema() AND proname = ANY($1::text[])`, [[FN_PLAN, FN_VER, FN_TYPE]]);
        const k = await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM pg_constraint WHERE conname = $1`, [DEP_CHECK]);
        const i = await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM pg_index ix JOIN pg_class t ON t.oid = ix.indrelid WHERE t.relname = 'TripUnit' AND ARRAY(SELECT a.attname::text FROM unnest(ix.indkey) WITH ORDINALITY k(n, o) JOIN pg_attribute a ON a.attrelid = ix.indrelid AND a.attnum = k.n ORDER BY k.o) = ARRAY['departureId','cabinId','sortKey']`);
        return [t.rows[0]?.n, f.rows[0]?.n, k.rows[0]?.n, i.rows[0]?.n];
      };
      eq(await state(), [7, 3, 1, 1], "ก่อนถอย");
      await c.query(runnable(downSql));
      eq(await state(), [0, 0, 0, 0], "หลังถอย");
      await c.query(runnable(migSql));
      eq(await state(), [7, 3, 1, 1], "หลังลงซ้ำ");
    } finally { try { await c.query("ROLLBACK"); } catch { /* */ } await c.end().catch(() => undefined); colCache.clear(); }
  });
  await st("MG-13", "prisma migrate diff (ฐาน → schema) ไม่เสนออะไรกับ Vessel*/TripUnit/TripDeparture นอก DROP INDEX/DROP CONSTRAINT ที่จดเป็น \"ห้ามรับ DROP\" ในหัว liveaboard.prisma (หรือ 3 ชื่อ NND ของ trips.prisma:9–11)", () => {
    needDb(); const hdr = read(F_PRISMA); if (!hdr) nb(F_PRISMA);
    const r = spawnSync(join(ROOT, "node_modules/.bin/prisma"), ["migrate", "diff", "--from-config-datasource", "prisma.config.ts", "--to-schema", "prisma/schema", "--script"], { cwd: ROOT, env: CHILD_ENV, encoding: "utf8", timeout: 600_000, maxBuffer: 64 * 1024 * 1024 });
    ok(r.status === 0, `diff ล้ม exit=${r.status}: ${(r.stderr ?? "").slice(-200)}`);
    const stm = splitSql(r.stdout ?? "").filter((s) => /"(Vessel\w*|TripUnit|TripDeparture)"/.test(s));
    const allowed = (s: string) => { const m = /^DROP INDEX "(\w+)"$/.exec(s) ?? /^ALTER TABLE "\w+" DROP CONSTRAINT "(\w+)"$/.exec(s); return !!m && (DRIFT_TRIPS.includes(m[1]) || hdr.includes(m[1])); };
    eq(stm.filter((s) => !allowed(s)).map((s) => s.slice(0, 110)), [], "drift");
  });
  await st("MG-14", "schema: liveaboard.prisma มี 7 model · หัวไฟล์จดชื่อ SQL มือ (NND/partial ทุกตัวในแคตตาล็อก + 3 ฟังก์ชันตัวกัน) · trips.prisma มี @@index([departureId, cabinId, sortKey]) บน TripUnit + คอมเมนต์ " + DEP_CHECK, async () => {
    const s = read(F_PRISMA); if (!s) nb(F_PRISMA);
    eq([...s.matchAll(/^model\s+(\w+)\s*\{/gm)].map((m) => m[1]).sort(), [...TABLES].sort(), "model");
    const miss: string[] = [];
    if (DBOK) for (const t of TABLES) for (const ix of await ixOf(t)) if (ix.nnd || ix.pred !== null) if (!s.includes(ix.name)) miss.push(ix.name);
    for (const f of [FN_PLAN, FN_VER, FN_TYPE]) if (!s.includes(f)) miss.push(f);
    eq(miss, [], "หัวไฟล์ไม่จด");
    const tp = read("prisma/schema/trips.prisma");
    const tu = /model TripUnit \{[\s\S]*?\n\}/.exec(tp)?.[0] ?? "";
    ok(/@@index\(\[departureId,\s*cabinId,\s*sortKey\]\)/.test(tu), "TripUnit ไม่มี @@index([departureId, cabinId, sortKey])");
    ok(tp.includes(DEP_CHECK), `trips.prisma ไม่มีคอมเมนต์ ${DEP_CHECK}`);
  });
  groupLine("MG");

  // ═══════════════ CK ข้อจำกัด (แทรกจริง · tx ROLLBACK) ═══════════════
  section("CK", "CHECK · unique · FK RESTRICT — ลองแทรก/แก้แถวที่ต้องถูกปฏิเสธจริง");
  await st("CK-1", "Vessel: code ว่าง/ตัวเล็ก/13 ตัว/มีช่องว่าง · status นอกชุด · maxGuests 0/201 · licenceCapacity 0 · grossTonnage 0 ⇒ 23514 · maxGuests 200 + code 12 ตัว 'MV-0123456789'[0..12] ผ่าน", async () => {
    needFx();
    const v = (o: Rec) => insStep("Vessel", vesselRow(tA, uA, `C${hex(2).toUpperCase()}`, o));
    eq(await run([v({ code: "" }), v({ code: "mv1" }), v({ code: "ABCDEFGHIJKLM" }), v({ code: "MV 1" }), v({ status: "SUNK" }), v({ maxGuests: 0 }), v({ maxGuests: 201 }), v({ licenceCapacity: 0 }), v({ grossTonnage: 0 }), v({ maxGuests: 200, code: "MV-012345678", licenceCapacity: 1, grossTonnage: 1, lengthM: 32.5 })]),
      ["23514", "23514", "23514", "23514", "23514", "23514", "23514", "23514", "23514", ""], "รหัส");
  });
  await st("CK-2", "VesselCabinType: ราคาไม่มีสกุล/สกุลไม่มีราคา · ราคาติดลบ · สกุล 'thb'/'THBX' · status นอกชุด · code ว่าง/5 ตัว ⇒ 23514 · ราคา 0 THB ผ่าน", async () => {
    const F = needFx();
    const ty = (o: Rec) => insStep("VesselCabinType", typeRow(tA, uA, F.vessel, `K${hex(1)}`.slice(0, 3).toUpperCase(), PRICE.M, o));
    eq(await run([ty({ currency: null }), ty({ basePriceMinor: null, currency: "THB" }), ty({ basePriceMinor: -1 }), ty({ currency: "thb" }), ty({ currency: "THBX" }), ty({ status: "GONE" }), ty({ code: "" }), ty({ code: "ABCDE" }), ty({ basePriceMinor: 0 })]),
      ["23514", "23514", "23514", "23514", "23514", "23514", "23514", "23514", ""], "รหัส");
  });
  await st("CK-3", "VesselDeckPlanVersion: version 0 ⇒ ปฏิเสธ · เผยแพร่โดยไม่มี effectiveFrom ⇒ 23514 · RETIRED ไม่มี retiredAt ⇒ ปฏิเสธ · sellableBerthCount > berthCount / ติดลบ ⇒ ปฏิเสธ", async () => {
    const F = needFx();
    const vr = VR[0];
    expectCodes(await run([
      insStep("VesselDeckPlanVersion", versionRow(tQ, uQ, VQ?.vessel ?? "", 0)),
      `UPDATE "VesselDeckPlanVersion" SET status = 'PUBLISHED', "publishedAt" = now(), "berthCount" = ${vr.v1.n}, "sellableBerthCount" = ${vr.v1.nSell} WHERE id = '${vr.v1.versionId}'`,
      `UPDATE "VesselDeckPlanVersion" SET status = 'RETIRED' WHERE id = '${F.v2.versionId}'`,
      `UPDATE "VesselDeckPlanVersion" SET status = 'PUBLISHED', "publishedAt" = now(), "effectiveFrom" = '2027-09-01', "berthCount" = ${vr.v1.n}, "sellableBerthCount" = ${vr.v1.n + 1} WHERE id = '${vr.v1.versionId}'`,
      `UPDATE "VesselDeckPlanVersion" SET status = 'PUBLISHED', "publishedAt" = now(), "effectiveFrom" = '2027-09-01', "berthCount" = ${vr.v1.n}, "sellableBerthCount" = -1 WHERE id = '${vr.v1.versionId}'`,
    ]), ["23514", REJ, REJ, REJ, REJ], "รหัส"); // ORACLE-EDIT L1.1 (รอบตรวจซ้ำ): เดิม eq(…) เทียบสตริง "REJ" ตรงตัว (codeOf ไม่มีทางคืน "REJ" ⇒ แดงเสมอ) — เจตนาตามชื่อข้อ = "ปฏิเสธ" ⇒ expectCodes (ค่าคาดเดิมทุกขั้น)
    eq(await run([`UPDATE "VesselDeckPlanVersion" SET status = 'PUBLISHED', "publishedAt" = now(), "berthCount" = ${vr.v1.n}, "sellableBerthCount" = ${vr.v1.nSell} WHERE id = '${vr.v1.versionId}'`]), ["23514"], "ไม่มี effectiveFrom = CHECK (นับเตียงตรง ⇒ V3 ไม่ขวาง)");
  });
  await st("CK-4", "ช่วง sortOrder (m9): ดาดฟ้า -1/1000 · เคบิน -1/10000 · เตียง -1/100 ⇒ 23514 · 999/9999/99 ผ่าน (ในร่าง v3)", async () => {
    const F = needFx(); const v3 = F.v3; const cab = v3.cabins.S1;
    const dk = (s: number) => insStep("VesselDeck", deckRow(tA, uA, v3.versionId, s));
    const cb = (s: number, code: string) => async (c: pg.ClientBase) => { const k = rid("ck"); await insertRow(c, "VesselCabinProfile", profileRow(tA, uA, F.vessel, k)); await insertRow(c, "VesselCabin", cabinRow(tA, uA, v3.versionId, F.vessel, v3.decks[2], k, code, F.types.S, { sortOrder: s })); };
    const bt = (s: number, code: string) => insStep("VesselBerth", berthRow(tA, uA, v3.versionId, cab.id, code, s, { sortKey: sk(2, 0, Math.max(0, Math.min(99, s))) }));
    eq(await run([dk(-1), dk(1000), dk(999), cb(-1, "Q1"), cb(10000, "Q2"), cb(9999, "Q3"), bt(-1, "q1"), bt(100, "q2"), bt(99, "q3")]), ["23514", "23514", "", "23514", "23514", "", "23514", "23514", ""], "รหัส");
  });
  await st("CK-5", "ชุดค่า: bedType 'KING' · bedKind 'SOFA' ⇒ 23514 · รูป sortKey ผิด ('1|1|1' · '001|0001|1' · 'abc' · '001|0001|01x' · '001-0001-01') ⇒ 23514 · '999|9999|99' ผ่าน", async () => {
    const F = needFx(); const v3 = F.v3; const cab = v3.cabins.S2;
    const bt = (o: Rec) => insStep("VesselBerth", berthRow(tA, uA, v3.versionId, cab.id, `z${hex(1)}`, 5, o));
    const cb = async (c: pg.ClientBase) => { const k = rid("ck"); await insertRow(c, "VesselCabinProfile", profileRow(tA, uA, F.vessel, k)); await insertRow(c, "VesselCabin", cabinRow(tA, uA, v3.versionId, F.vessel, v3.decks[2], k, "KX", F.types.S, { bedType: "KING" })); };
    eq(await run([cb, bt({ bedKind: "SOFA" }), bt({ sortKey: "1|1|1" }), bt({ sortKey: "001|0001|1" }), bt({ sortKey: "abc" }), bt({ sortKey: "001|0001|01x" }), bt({ sortKey: "001-0001-01" }), bt({ sortKey: "999|9999|99" })]),
      ["23514", "23514", "23514", "23514", "23514", "23514", "23514", ""], "รหัส");
  });
  await st("CK-6", "unique ในเวอร์ชัน: รหัสเคบินซ้ำ · cabinKey ซ้ำ · รหัสเตียงซ้ำในเคบิน · berthKey ซ้ำ (คนละเคบิน) ⇒ 23505 · รหัส/กุญแจเดียวกันคนละเวอร์ชัน (v2 กับ v3) ผ่าน (ฟิกซ์เจอร์)", async () => {
    const F = needFx(); const v3 = F.v3;
    const dupCode = async (c: pg.ClientBase) => { const k = rid("ck"); await insertRow(c, "VesselCabinProfile", profileRow(tA, uA, F.vessel, k)); await insertRow(c, "VesselCabin", cabinRow(tA, uA, v3.versionId, F.vessel, v3.decks[2], k, "S1", F.types.S)); };
    const dupKey = insStep("VesselCabin", cabinRow(tA, uA, v3.versionId, F.vessel, v3.decks[2], v3.cabins.S1.cabinKey, "SX", F.types.S));
    const dupBerth = insStep("VesselBerth", berthRow(tA, uA, v3.versionId, v3.cabins.S1.id, "ล่าง", 3));
    const dupBk = insStep("VesselBerth", berthRow(tA, uA, v3.versionId, v3.cabins.S2.id, "x9", 3, { berthKey: v3.berths["S1/ล่าง"].berthKey }));
    eq(await run([dupCode, dupKey, dupBerth, dupBk]), ["23505", "23505", "23505", "23505"], "รหัส");
    eq(F.v2.cabins.S1.cabinKey === v3.cabins.S1.cabinKey && F.v2.berths["S1/ล่าง"].berthKey === v3.berths["S1/ล่าง"].berthKey, true, "ฟิกซ์เจอร์คัดลอกกุญแจ");
  });
  await st("CK-7", "เวอร์ชัน: ร่างที่ 2 ของเรือ ⇒ 23505 · (vesselId, version) ซ้ำ (เรือ Q ไม่มีร่าง) ⇒ 23505 · เผยแพร่ v3 ด้วย effectiveFrom ซ้ำ v2 (2027-01-01) ⇒ 23505 · ร่างของเรืออื่นพร้อมกันได้", async () => {
    const F = needFx();
    eq(await run([
      insStep("VesselDeckPlanVersion", versionRow(tA, uA, F.vessel, 9)),
      insStep("VesselDeckPlanVersion", versionRow(tQ, uQ, VQ?.vessel ?? "", 1)),
      publishSql(F.v3.versionId, "2027-01-01", F.v3.n, F.v3.nSell),
    ]), ["23505", "23505", "23505"], "รหัส");
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "VesselDeckPlanVersion" WHERE status = 'DRAFT' AND "tenantId" = $1`, [tA]))[0]?.n, 6, "ร่างพร้อมกันหลายเรือ (QCA QCA2 QCR1–4)");
  });
  await st("CK-8", "ประเภท NND (m7): (หน่วย, null, 'S') ซ้ำ ⇒ 23505 · ซ้ำแบบ ARCHIVED ก็ 23505 · (หน่วย, เรือ, 'M') ซ้ำ ⇒ 23505 · 'M' ของเรืออื่น/หน่วยอื่น ผ่าน · 'S' ผูกเรือ (ต่าง null) ผ่าน", async () => {
    const F = needFx();
    const ty = (u: string, v: string | null, code: string, o: Rec = {}) => insStep("VesselCabinType", typeRow(tA, u, v, code, null, o));
    eq(await run([ty(uA, null, "S"), ty(uA, null, "S", { status: "ARCHIVED" }), ty(uA, F.vessel, "M"), ty(uA, VA2?.vessel ?? "", "M"), ty(uA2, null, "M"), ty(uA, F.vessel, "S")]), ["23505", "23505", "23505", "", "", ""], "รหัส");
  });
  await st("CK-9", "Vessel: (หน่วย, code) ซ้ำ ⇒ 23505 · code เดียวกันคนละหน่วยผ่าน · resourceId ซ้ำ ⇒ 23505 · resourceId null สองลำผ่าน", async () => {
    needFx(); const res = rid("res");
    eq(await run([insStep("Vessel", vesselRow(tA, uA, "QCA")), insStep("Vessel", vesselRow(tA, uA2, "QCA")), insStep("Vessel", vesselRow(tA, uA, "R1", { resourceId: res })), insStep("Vessel", vesselRow(tA, uA, "R2", { resourceId: res })), insStep("Vessel", vesselRow(tA, uA, "N1")), insStep("Vessel", vesselRow(tA, uA, "N2"))]),
      ["23505", "", "", "23505", "", ""], "รหัส");
  });
  // ORACLE-EDIT L1.1 (รอบตรวจซ้ำ): เดิมคาด FK RESTRICT = 23503 — PG 18 รายงาน ON DELETE RESTRICT เป็น 23001 restrict_violation (PC-7 พิสูจน์) · ใบ §2 + MG-6 บังคับ RESTRICT
  //   ⇒ ค่าคาด = 23001 และต้องเป็น FK ตัวที่ถูก (ชื่อ constraint จากแคตตาล็อก) ไม่ใช่ตัวกัน (ข้อความ VESSEL_* ⇒ "23001!"/"23001V" ไม่ผ่าน) — ไม่อ่อนลง: ระบุ FK ต่อขั้น
  await st("CK-10", "profile (vesselId, cabinKey) ซ้ำ ⇒ 23505 · FK RESTRICT (PG 18 = 23001 + ชื่อ FK ไม่ใช่ตัวกัน): ลบเคบินร่างที่มีเตียง ⇒ FK เตียง→เคบิน · ลบ profile ที่เคบินอ้าง ⇒ FK เคบิน→profile · ลบเรือที่มีเวอร์ชัน ⇒ FK →Vessel · ลบ profile ที่ไม่มีใครอ้าง ผ่าน", async () => {
    const F = needFx(); const v3 = F.v3;
    const pid = rid("pf");
    const r = await run([insStep("VesselCabinProfile", profileRow(tA, uA, F.vessel, v3.cabins.S1.cabinKey)), del("VesselCabin", v3.cabins.S5.id),
      `DELETE FROM "VesselCabinProfile" WHERE "vesselId" = '${F.vessel}' AND "cabinKey" = '${v3.cabins.S5.cabinKey}'`, del("Vessel", F.vessel),
      insStep("VesselCabinProfile", profileRow(tA, uA, F.vessel, rid("ck"), { id: pid })), del("VesselCabinProfile", pid)], codeX);
    expectX(r, [/^23505@/, await fkCodes("VesselCabin", "VesselBerth"), await fkCodes("VesselCabinProfile", "VesselCabin"), await fkCodes("Vessel"), "", ""], "รหัส");
  });
  await st("CK-11", `TripDeparture: ${DEP_CHECK} — deckPlanVersionId ไม่มี vesselId ⇒ 23514 (ชื่อข้อจำกัดตรง) · มีทั้งคู่ ⇒ ผ่าน · ไม่มีทั้งคู่ ⇒ ผ่าน · มีแต่ vesselId ⇒ ผ่าน`, async () => {
    needDb(); needSetup();
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      let name = "";
      try { await insertRow(c, "TripDeparture", depRow(tA, uA, { deckPlanVersionId: "p1" })); } catch (e) { name = `${pgCode(e)}:${String(R(e).constraint ?? "")}`; }
      await c.query("ROLLBACK"); await c.query("BEGIN");
      eq(name, `23514:${DEP_CHECK}`, "ไม่มีเรือ");
      for (const o of [{ vesselId: "v", deckPlanVersionId: "p" }, {}, { vesselId: "v" }]) await insertRow(c, "TripDeparture", depRow(tA, uA, o));
    } finally { try { await c.query("ROLLBACK"); } catch { /* */ } c.release(); }
  });
  groupLine("CK");

  // ═══════════════ GD ตัวกันในฐาน (SQL ดิบ) ═══════════════
  section("GD", "ตัวกันในฐาน G1–G6 · V1–V5 · ประเภท · โจมตี B1 4 ทาง");
  await st("GD-1", "G2 ห้ามเปลี่ยนเสมอแม้ร่าง (v3 DRAFT): ดาดฟ้า id/tenantId/unitId/versionId · เคบิน id/tenantId/unitId/versionId/vesselId/cabinKey · เตียง id/tenantId/unitId/versionId/cabinId/berthKey/sortKey ⇒ 23001 VESSEL_PLAN_LOCKED", async () => {
    const F = needFx(); const v3 = F.v3; const d = v3.decks[2], cb = v3.cabins.S1, bt = v3.berths["S1/ล่าง"];
    const other = VA2?.v1.versionId ?? "";
    eq(await run([
      upd("VesselDeck", `id = '${rid("x")}'`, d), upd("VesselDeck", `"tenantId" = '${tB}'`, d), upd("VesselDeck", `"unitId" = '${uA2}'`, d), upd("VesselDeck", `"versionId" = '${other}'`, d),
      upd("VesselCabin", `id = '${rid("x")}'`, cb.id), upd("VesselCabin", `"tenantId" = '${tB}'`, cb.id), upd("VesselCabin", `"unitId" = '${uA2}'`, cb.id), upd("VesselCabin", `"versionId" = '${other}'`, cb.id),
      upd("VesselCabin", `"vesselId" = '${VA2?.vessel}'`, cb.id), upd("VesselCabin", `"cabinKey" = '${v3.cabins.S5.cabinKey}'`, cb.id),
      upd("VesselBerth", `id = '${rid("x")}'`, bt.id), upd("VesselBerth", `"tenantId" = '${tB}'`, bt.id), upd("VesselBerth", `"unitId" = '${uA2}'`, bt.id), upd("VesselBerth", `"versionId" = '${other}'`, bt.id),
      upd("VesselBerth", `"cabinId" = '${v3.cabins.S2.id}'`, bt.id), upd("VesselBerth", `"berthKey" = '${rid("bk")}'`, bt.id), upd("VesselBerth", `"sortKey" = '002|0009|00'`, bt.id),
    ]), Array(17).fill(LOCK), "รหัส");
  });
  await st("GD-2", "B1(1) คอลัมน์ตัวตนบนผังที่เผยแพร่ (v2) และ RETIRED (v1): เคบิน versionId → ร่าง v3 · tenantId/unitId ของดาดฟ้า/เคบิน/เตียง ⇒ 23001 VESSEL_PLAN_LOCKED · แถวไม่ขยับ", async () => {
    const F = needFx(); const v2 = F.v2, v1 = F.v1;
    eq(await run([
      upd("VesselCabin", `"versionId" = '${F.v3.versionId}'`, v2.cabins.D1.id),
      ...(["VesselDeck", "VesselCabin", "VesselBerth"] as const).flatMap((t) => { const id = t === "VesselDeck" ? v2.decks[1] : t === "VesselCabin" ? v2.cabins.D1.id : v2.berths["D1/1"].id; return [upd(t, `"tenantId" = '${tB}'`, id), upd(t, `"unitId" = '${uA2}'`, id)]; }),
      upd("VesselCabin", `"versionId" = '${F.v3.versionId}'`, v1.cabins.X1.id), upd("VesselBerth", `"tenantId" = '${tB}'`, v1.berths["X1/ล่าง"].id),
    ]), Array(9).fill(LOCK), "รหัส");
    eq((await q<{ v: string }>(`SELECT "versionId" AS v FROM "VesselCabin" WHERE id = $1`, [v2.cabins.D1.id]))[0]?.v, v2.versionId, "D1 ยังอยู่ v2");
  });
  await st("GD-3", "B1(2) ย้ายแถวข้ามแม่ (ตรวจทั้ง OLD และ NEW): ร่าง→เผยแพร่ (เคบิน v3 versionId=v2 · เตียง v3 cabinId=เคบิน v2 · เคบิน v3 deckId=ดาดฟ้า v2 · แทรกเตียง versionId=v3 ใต้เคบิน v2 · แทรกเคบิน v3 บนดาดฟ้า v2) และ เผยแพร่→ร่าง (เคบิน v2 deckId=ดาดฟ้า v3 · เตียง v2 cabinId=เคบิน v3) ⇒ ปฏิเสธทุกทาง", async () => {
    const F = needFx(); const v2 = F.v2, v3 = F.v3;
    const r = await run([
      upd("VesselCabin", `"versionId" = '${v2.versionId}'`, v3.cabins.S5.id),
      upd("VesselBerth", `"cabinId" = '${v2.cabins.S1.id}'`, v3.berths["S5/ล่าง"].id),
      upd("VesselCabin", `"deckId" = '${v2.decks[2]}'`, v3.cabins.S5.id),
      insStep("VesselBerth", berthRow(tA, uA, v3.versionId, v2.cabins.S1.id, "แทรก", 5)),
      async (c) => { const k = rid("ck"); await insertRow(c, "VesselCabinProfile", profileRow(tA, uA, F.vessel, k)); await insertRow(c, "VesselCabin", cabinRow(tA, uA, v3.versionId, F.vessel, v2.decks[2], k, "SZ", F.types.S)); },
      upd("VesselCabin", `"deckId" = '${v3.decks[2]}'`, v2.cabins.S1.id),
      upd("VesselBerth", `"cabinId" = '${v3.cabins.S5.id}'`, v2.berths["S1/ล่าง"].id),
    ]);
    expectCodes(r, [LOCK, LOCK, REJ, REJ, REJ, LOCK, LOCK], "รหัส");
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "VesselBerth" WHERE "versionId" = $1`, [v2.versionId]))[0]?.n, 20, "v2 ยัง 20 เตียง");
  });

  /** แข่งการเผยแพร่ด้วยสองการเชื่อมต่อจริง */
  const race = async (aFirst: boolean, vr: { vessel: string; v1: Plan }, aSql: string, bCounts: [number, number]): Promise<{ aCode: string; bCode: string; waited: boolean }> => {
    const a = new pg.Client({ connectionString: process.env.DATABASE_URL }), b = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await a.connect(); await b.connect();
    try {
      for (const c of [a, b]) { await c.query("SET lock_timeout = '20s'"); await c.query("SET statement_timeout = '40s'"); await c.query("BEGIN"); }
      const pubSql = publishSql(vr.v1.versionId, "2027-03-01", bCounts[0], bCounts[1]);
      const first = aFirst ? a : b, second = aFirst ? b : a;
      const firstSql = aFirst ? aSql : pubSql, secondSql = aFirst ? pubSql : aSql;
      let firstCode = "";
      try { await first.query(firstSql); } catch (e) { firstCode = codeOf(e); }
      const pid = Number((await second.query("SELECT pg_backend_pid() AS p")).rows[0]?.p);
      let done = false;
      const p2 = second.query(secondSql).then(() => { done = true; return ""; }, (e) => { done = true; return codeOf(e); });
      await sleep(700);
      const w = (await q<{ w: string | null }>(`SELECT wait_event_type AS w FROM pg_stat_activity WHERE pid = $1`, [pid]))[0]?.w;
      const waited = !done && w === "Lock";
      if (firstCode) await first.query("ROLLBACK"); else await first.query("COMMIT");
      const secondCode = await p2;
      if (secondCode) await second.query("ROLLBACK"); else await second.query("COMMIT");
      return aFirst ? { aCode: firstCode, bCode: secondCode, waited } : { aCode: secondCode, bCode: firstCode, waited };
    } finally { await a.end().catch(() => undefined); await b.end().catch(() => undefined); }
  };
  const verState = async (versionId: string) => {
    const r = (await q<{ status: string; n: number | null; ns: number | null; real: number; realS: number }>(`SELECT v.status, v."berthCount" AS n, v."sellableBerthCount" AS ns, (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = v.id) AS real, (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = v.id AND b.sellable) AS "realS" FROM "VesselDeckPlanVersion" v WHERE v.id = $1`, [versionId]))[0];
    return r;
  };
  const invariantOk = (r: { status: string; n: number | null; ns: number | null; real: number; realS: number } | undefined) => !!r && (r.status === "DRAFT" || (r.n === r.real && r.ns === r.realS));
  await st("GD-4", "B1(3) แข่ง: A แทรกเตียงเข้าร่าง (ค้าง tx) ∥ B เผยแพร่ด้วยจำนวนที่นับก่อน ⇒ B รอ แล้วล้ม (V3) · เผยแพร่ซ้ำด้วยจำนวนจริงผ่าน · สุดท้ายเตียงจริง = berthCount/sellableBerthCount (ไม่มีเตียงผี)", async () => {
    needFx(); const vr = VR[0];
    const aSql = `INSERT INTO "VesselBerth" ("id","tenantId","unitId","versionId","cabinId","berthKey","code","sortOrder","sortKey","bedKind","sellable","updatedAt") VALUES ('${rid("bt")}','${tA}','${uA}','${vr.v1.versionId}','${vr.v1.cabins.X1.id}','${rid("bk")}','เสริม',2,'000|0000|02','EXTRA',false,now())`;
    const r = await race(true, vr, aSql, [vr.v1.n, vr.v1.nSell]);
    INFO.push(`GD-4: B รอล็อก=${r.waited}`);
    const s1 = await verState(vr.v1.versionId);
    ok(r.aCode === "", `A แทรกไม่ได้: ${r.aCode}`);
    ok(rejected(r.bCode), `B เผยแพร่ด้วยจำนวนเก่าผ่าน (เตียงผี) · state=${fmt(s1)}`);
    ok(invariantOk(s1), `ผี: ${fmt(s1)}`);
    eq(await run([publishSql(vr.v1.versionId, "2027-03-01", vr.v1.n + 1, vr.v1.nSell)]), [""], "เผยแพร่ด้วยจำนวนจริง (tx rollback)");
  });
  await st("GD-5", "B1(3) สลับลำดับ: B เผยแพร่ (ค้าง tx) ∥ A แทรกเตียงเข้าเวอร์ชันนั้น ⇒ A รอ แล้วล้ม 23001 VESSEL_PLAN_LOCKED (อ่านสถานะแม่ FOR SHARE เห็น PUBLISHED) · เตียงจริง = berthCount", async () => {
    needFx(); const vr = VR[1];
    const aSql = `INSERT INTO "VesselBerth" ("id","tenantId","unitId","versionId","cabinId","berthKey","code","sortOrder","sortKey","bedKind","sellable","updatedAt") VALUES ('${rid("bt")}','${tA}','${uA}','${vr.v1.versionId}','${vr.v1.cabins.X1.id}','${rid("bk")}','เสริม',2,'000|0000|02','EXTRA',false,now())`;
    const r = await race(false, vr, aSql, [vr.v1.n, vr.v1.nSell]);
    INFO.push(`GD-5: A รอล็อก=${r.waited}`);
    eq(r.bCode, "", "B เผยแพร่");
    eq(r.aCode, LOCK, "A แทรกหลังเผยแพร่");
    const s = await verState(vr.v1.versionId);
    ok(s?.status === "PUBLISHED" && invariantOk(s), `สถานะ ${fmt(s)}`);
  });
  await st("GD-6", "B1(3) แข่งแบบแก้/ลบ: A เปลี่ยน sellable=false (G4) ค้าง ∥ B เผยแพร่ด้วย sellable เดิม ⇒ B ล้ม · A ลบเตียงในร่าง ค้าง ∥ B เผยแพร่ด้วยจำนวนเดิม ⇒ B ล้ม · ทั้งคู่ไม่มีเวอร์ชันที่จำนวนไม่ตรง", async () => {
    needFx(); const v3r = VR[2], v4r = VR[3];
    const r1 = await race(true, v3r, `UPDATE "VesselBerth" SET sellable = false WHERE id = '${v3r.v1.berths["X1/บน"].id}'`, [v3r.v1.n, v3r.v1.nSell]);
    const r2 = await race(true, v4r, `DELETE FROM "VesselBerth" WHERE id = '${v4r.v1.berths["X1/บน"].id}'`, [v4r.v1.n, v4r.v1.nSell]);
    INFO.push(`GD-6: รอล็อก sellable=${r1.waited} ลบ=${r2.waited}`);
    const s1 = await verState(v3r.v1.versionId), s2 = await verState(v4r.v1.versionId);
    eq([r1.aCode, r2.aCode], ["", ""], "A ในร่าง");
    ok(rejected(r1.bCode) && rejected(r2.bCode), `B ผ่าน: sellable=${r1.bCode || "ผ่าน"} ${fmt(s1)} · ลบ=${r2.bCode || "ผ่าน"} ${fmt(s2)}`);
    ok(invariantOk(s1) && invariantOk(s2), `จำนวนไม่ตรง ${fmt(s1)} ${fmt(s2)}`);
  });
  const futureCol = async (stmts: [string, string][]): Promise<string[]> => {
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
    const out: string[] = [];
    try {
      await c.query("SET lock_timeout = '15s'"); await c.query("BEGIN");
      for (const t of new Set(stmts.map((s) => s[0]))) await c.query(`ALTER TABLE "${t}" ADD COLUMN "qcFuture" integer`);
      for (const [, sql] of stmts) { await c.query("SAVEPOINT s"); try { const r = await c.query(sql); out.push(r.rowCount === 0 ? "0ROWS" : ""); await c.query("RELEASE SAVEPOINT s"); } catch (e) { out.push(codeOf(e)); await c.query("ROLLBACK TO SAVEPOINT s"); } }
    } finally { try { await c.query("ROLLBACK"); } catch { /* */ } await c.end().catch(() => undefined); }
    return out;
  };
  await st("GD-7", "B1(4) คอลัมน์ในอนาคต (ALTER TABLE ADD COLUMN \"qcFuture\" ใน tx แล้ว ROLLBACK): UPDATE qcFuture บนแถว PUBLISHED ของดาดฟ้า/เคบิน/เตียง/เวอร์ชัน ⇒ 23001 VESSEL_PLAN_LOCKED · บนร่าง v3 ⇒ ผ่าน", async () => {
    const F = needFx(); const v2 = F.v2, v3 = F.v3;
    const u = (t: string, id: string) => `UPDATE "${t}" SET "qcFuture" = 1 WHERE id = '${id}'`;
    const r = await futureCol([
      ["VesselCabin", u("VesselCabin", v2.cabins.D1.id)], ["VesselBerth", u("VesselBerth", v2.berths["D1/1"].id)], ["VesselDeck", u("VesselDeck", v2.decks[0])], ["VesselDeckPlanVersion", u("VesselDeckPlanVersion", v2.versionId)],
      ["VesselCabin", u("VesselCabin", v3.cabins.D1.id)], ["VesselBerth", u("VesselBerth", v3.berths["D1/1"].id)], ["VesselDeck", u("VesselDeck", v3.decks[0])], ["VesselDeckPlanVersion", u("VesselDeckPlanVersion", v3.versionId)],
    ]);
    eq(r, [LOCK, LOCK, LOCK, LOCK, "", "", "", ""], "รหัส");
    eq((await q(`SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND column_name = 'qcFuture'`)).length, 0, "ROLLBACK คอลัมน์ชั่วคราว");
  });
  await st("GD-8", "G3 INSERT/DELETE บนแม่ที่ไม่ใช่ร่าง ⇒ 23001 VESSEL_PLAN_LOCKED: แทรกดาดฟ้า/เคบิน/เตียงเข้า v2 (PUBLISHED) และ v1 (RETIRED) · ลบเตียง/เคบิน/ดาดฟ้าของ v2 และเตียงของ v1", async () => {
    const F = needFx(); const v2 = F.v2, v1 = F.v1;
    const cabIns = (v: Plan, deck: string) => async (c: pg.ClientBase) => { const k = rid("ck"); await insertRow(c, "VesselCabinProfile", profileRow(tA, uA, F.vessel, k)); await insertRow(c, "VesselCabin", cabinRow(tA, uA, v.versionId, F.vessel, deck, k, "N9", F.types.S)); };
    eq(await run([
      insStep("VesselDeck", deckRow(tA, uA, v2.versionId, 7)), cabIns(v2, v2.decks[2]), insStep("VesselBerth", berthRow(tA, uA, v2.versionId, v2.cabins.S1.id, "3", 2)),
      insStep("VesselDeck", deckRow(tA, uA, v1.versionId, 7)), cabIns(v1, v1.decks[0]), insStep("VesselBerth", berthRow(tA, uA, v1.versionId, v1.cabins.X1.id, "3", 2)),
      del("VesselBerth", v2.berths["D4/2"].id), del("VesselCabin", v2.cabins.D4.id), del("VesselDeck", v2.decks[0]), del("VesselBerth", v1.berths["X1/บน"].id),
    ]), Array(10).fill(LOCK), "รหัส");
  });
  await st("GD-9", "G3 allow-list หน้าตาบน v2 (PUBLISHED) ผ่าน: ดาดฟ้า name/sortOrder/canvas/areas/backgroundFileId/updatedAt · เคบิน code/layout/sortOrder/updatedAt · เตียง code/sortOrder/updatedAt · รวมหลายคอลัมน์ในคำสั่งเดียว · บน v1 (RETIRED) แก้ code ได้", async () => {
    const F = needFx(); const v2 = F.v2; const d = v2.decks[1], cb = v2.cabins.D2.id, bt = v2.berths["D2/1"].id;
    eq(await run([
      upd("VesselDeck", `name = '{"th":"ดาดฟ้าหลัก","en":"Main"}'::jsonb`, d), upd("VesselDeck", `"sortOrder" = 5`, d), upd("VesselDeck", `canvas = '{"mode":"LIST","cols":1,"rows":9}'::jsonb`, d),
      upd("VesselDeck", `areas = '[{"key":"salon","label":{"th":"ห้องนั่งเล่น","en":"Salon"},"layout":{"x":0,"y":0,"w":2,"h":1}}]'::jsonb`, d), upd("VesselDeck", `"backgroundFileId" = 'file-x'`, d), upd("VesselDeck", `"updatedAt" = now()`, d),
      upd("VesselCabin", `code = 'D2a'`, cb), upd("VesselCabin", `layout = '{"x":4,"y":1,"w":2,"h":1}'::jsonb`, cb), upd("VesselCabin", `"sortOrder" = 7`, cb), upd("VesselCabin", `"updatedAt" = now()`, cb),
      upd("VesselBerth", `code = 'ซ้าย'`, bt), upd("VesselBerth", `"sortOrder" = 9`, bt), upd("VesselBerth", `"updatedAt" = now()`, bt),
      upd("VesselCabin", `code = 'D2b', "sortOrder" = 8, layout = '{"x":1,"y":1,"w":1,"h":1}'::jsonb, "updatedAt" = now()`, cb),
      upd("VesselCabin", `code = 'X1r'`, F.v1.cabins.X1.id),
    ]), Array(15).fill(""), "รหัส");
  });
  await st("GD-10", "G3 นอก allow-list บน v2 (PUBLISHED) ⇒ 23001 VESSEL_PLAN_LOCKED: เคบิน cabinTypeId/bedType/sellPerBerth/deckId/createdAt · เตียง bedKind/sellable/createdAt · ดาดฟ้า createdAt · ปน allow-list + โครงในคำสั่งเดียว · บน v1 RETIRED bedType", async () => {
    const F = needFx(); const v2 = F.v2; const cb = v2.cabins.D3.id, bt = v2.berths["D3/1"].id;
    eq(await run([
      upd("VesselCabin", `"cabinTypeId" = '${F.types.S}'`, cb), upd("VesselCabin", `"bedType" = 'TWIN'`, cb), upd("VesselCabin", `"sellPerBerth" = true`, cb), upd("VesselCabin", `"deckId" = '${v2.decks[1]}'`, cb), upd("VesselCabin", `"createdAt" = now() - interval '1 day'`, cb),
      upd("VesselBerth", `"bedKind" = 'DOUBLE_HALF'`, bt), upd("VesselBerth", `sellable = false`, bt), upd("VesselBerth", `"createdAt" = now() - interval '1 day'`, bt),
      upd("VesselDeck", `"createdAt" = now() - interval '1 day'`, v2.decks[2]),
      upd("VesselCabin", `code = 'D3x', "bedType" = 'TWIN'`, cb),
      upd("VesselCabin", `"bedType" = 'DOUBLE'`, F.v1.cabins.X1.id),
    ]), Array(11).fill(LOCK), "รหัส");
  });
  await st("GD-11", "G4 ร่าง (v3) แก้ได้ทุกคอลัมน์ยกเว้น G2: เคบิน cabinTypeId/bedType/sellPerBerth/deckId (ย้ายดาดฟ้าในเวอร์ชัน)/code/layout · เตียง bedKind/sellable/code/sortOrder · แทรกดาดฟ้า/เคบิน/เตียง · ลบเตียง/เคบินว่าง/ดาดฟ้าว่าง ผ่าน", async () => {
    const F = needFx(); const v3 = F.v3; const cb = v3.cabins.D3.id, bt = v3.berths["D3/1"].id;
    const k = rid("ck"), cid = rid("cb"), did = rid("dk");
    eq(await run([
      upd("VesselCabin", `"cabinTypeId" = '${F.types.S}'`, cb), upd("VesselCabin", `"bedType" = 'TWIN'`, cb), upd("VesselCabin", `"sellPerBerth" = true`, cb), upd("VesselCabin", `"deckId" = '${v3.decks[1]}'`, cb),
      upd("VesselCabin", `code = 'D3n', layout = '{"x":9,"y":9,"w":1,"h":1}'::jsonb`, cb),
      upd("VesselBerth", `"bedKind" = 'BUNK_LOWER'`, bt), upd("VesselBerth", `sellable = false`, bt), upd("VesselBerth", `code = 'L', "sortOrder" = 4`, bt),
      insStep("VesselDeck", deckRow(tA, uA, v3.versionId, 3, { id: did })), insStep("VesselCabinProfile", profileRow(tA, uA, F.vessel, k)),
      insStep("VesselCabin", cabinRow(tA, uA, v3.versionId, F.vessel, did, k, "S7", F.types.S, { id: cid })), insStep("VesselBerth", berthRow(tA, uA, v3.versionId, cid, "1", 0)),
      `DELETE FROM "VesselBerth" WHERE "cabinId" = '${cid}'`, del("VesselCabin", cid), del("VesselDeck", did), del("VesselBerth", v3.berths["S6/บน"].id),
    ]), Array(16).fill(""), "รหัส");
  });
  await st("GD-12", "G6 ประเภทของเรือลำอื่น (หน่วยเดียวกัน) ⇒ 23001: แทรกเคบิน v3 ด้วยประเภท X (ของ QCA2) · แก้เคบินร่างเป็นประเภท X · เคบินร่างของ QCA2 ใช้ประเภท M (ของ QCA) · ประเภทร่วม (vesselId null) และประเภทของเรือตัวเองผ่าน", async () => {
    const F = needFx(); const v3 = F.v3; if (!VA2) throw new AssertFail("ไม่มี QCA2");
    const ins = (vid: string, ver: Plan, type: string, code: string) => async (c: pg.ClientBase) => { const k = rid("ck"); await insertRow(c, "VesselCabinProfile", profileRow(tA, uA, vid, k)); await insertRow(c, "VesselCabin", cabinRow(tA, uA, ver.versionId, vid, ver.decks[Math.max(0, ver.decks.length - 1)], k, code, type)); };
    const r = await run([ins(F.vessel, v3, typeX, "G1"), upd("VesselCabin", `"cabinTypeId" = '${typeX}'`, v3.cabins.S5.id), ins(VA2.vessel, VA2.v1, F.types.M, "G2"),
      ins(F.vessel, v3, F.types.S, "G3"), upd("VesselCabin", `"cabinTypeId" = '${F.types.M}'`, v3.cabins.S6.id), ins(VA2.vessel, VA2.v1, F.types.S, "G4")]);
    expectCodes(r, ["23001", "23001", "23001", "", "", ""], "รหัส");
  });
  await st("GD-13", "V1 INSERT เวอร์ชันต้อง DRAFT: แทรก PUBLISHED (ครบช่อง) / RETIRED ⇒ 23001 VESSEL_PLAN_LOCKED · DRAFT ผ่าน · id/tenantId/unitId/vesselId/version ของร่างห้ามเปลี่ยน ⇒ 23001 VESSEL_PLAN_LOCKED", async () => {
    const F = needFx(); const vNew = vesselRow(tA, uA, "QCV1"); const v3 = F.v3.versionId;
    eq(await run([
      insStep("Vessel", vNew),
      insStep("VesselDeckPlanVersion", versionRow(tA, uA, String(vNew.id), 1, { status: "PUBLISHED", publishedAt: nowD(), effectiveFrom: "2027-06-01", berthCount: 0, sellableBerthCount: 0 })),
      insStep("VesselDeckPlanVersion", versionRow(tA, uA, String(vNew.id), 2, { status: "RETIRED", publishedAt: nowD(), effectiveFrom: "2027-07-01", berthCount: 0, sellableBerthCount: 0, retiredAt: nowD() })),
      insStep("VesselDeckPlanVersion", versionRow(tA, uA, String(vNew.id), 3)),
      upd("VesselDeckPlanVersion", `id = '${rid("x")}'`, v3), upd("VesselDeckPlanVersion", `"tenantId" = '${tB}'`, v3), upd("VesselDeckPlanVersion", `"unitId" = '${uA2}'`, v3),
      upd("VesselDeckPlanVersion", `"vesselId" = '${String(vNew.id)}'`, v3), upd("VesselDeckPlanVersion", `version = 33`, v3),
    ]), ["", LOCK, LOCK, "", LOCK, LOCK, LOCK, LOCK, LOCK], "รหัส");
  });
  await st("GD-14", "V2 สถานะทางเดียว: DRAFT→RETIRED · PUBLISHED→DRAFT · RETIRED→PUBLISHED · RETIRED→DRAFT ⇒ 23001 VESSEL_PLAN_LOCKED · PUBLISHED→RETIRED (+retiredAt) ผ่าน", async () => {
    const F = needFx();
    eq(await run([
      upd("VesselDeckPlanVersion", `status = 'RETIRED', "retiredAt" = now(), "publishedAt" = now(), "berthCount" = ${F.v3.n}, "sellableBerthCount" = ${F.v3.nSell}`, F.v3.versionId),
      upd("VesselDeckPlanVersion", `status = 'DRAFT'`, F.v2.versionId), upd("VesselDeckPlanVersion", `status = 'PUBLISHED', "retiredAt" = NULL`, F.v1.versionId), upd("VesselDeckPlanVersion", `status = 'DRAFT', "retiredAt" = NULL`, F.v1.versionId),
      upd("VesselDeckPlanVersion", `status = 'RETIRED', "retiredAt" = now()`, F.v2.versionId),
    ]), [LOCK, LOCK, LOCK, LOCK, ""], "รหัส");
  });
  await st("GD-15", "V3 เผยแพร่ต้องนับตรงในคำสั่งเดียว: berthCount ผิด (23) · sellableBerthCount ผิด (23) ⇒ 23001 · ตรง (24/24 · 2027-05-01) ผ่าน · ร่างที่มีเตียง sellable=false นับแยกถูก", async () => {
    const F = needFx(); const v = F.v3.versionId;
    const r = await run([publishSql(v, "2027-05-01", 23, 23), publishSql(v, "2027-05-01", 24, 23), publishSql(v, "2027-05-01", 24, 24)]);
    expectCodes(r, ["23001", "23001", ""], "รหัส");
    const r2 = await run([upd("VesselBerth", `sellable = false`, F.v3.berths["S6/บน"].id), publishSql(v, "2027-05-01", 24, 24), publishSql(v, "2027-05-01", 24, 23)]);
    expectCodes(r2, ["", "23001", ""], "เตียงปิดขาย 1");
  });
  await st("GD-16", "V4 เวอร์ชันที่ไม่ใช่ร่าง แก้ได้เฉพาะ status(ตาม V2)/retiredAt/note/updatedAt: v2 note/updatedAt ผ่าน · effectiveFrom/berthCount/sellableBerthCount/impactReport/publishedAt/publishedById/basedOnVersionId/createdAt ⇒ 23001 VESSEL_PLAN_LOCKED · v1 RETIRED note ผ่าน effectiveFrom ล้ม", async () => {
    const F = needFx(); const v2 = F.v2.versionId, v1 = F.v1.versionId;
    eq(await run([
      upd("VesselDeckPlanVersion", `note = 'อู่เลื่อน'`, v2), upd("VesselDeckPlanVersion", `"updatedAt" = now()`, v2),
      upd("VesselDeckPlanVersion", `"effectiveFrom" = '2027-02-01'`, v2), upd("VesselDeckPlanVersion", `"berthCount" = 21`, v2), upd("VesselDeckPlanVersion", `"sellableBerthCount" = 19`, v2),
      upd("VesselDeckPlanVersion", `"impactReport" = '{"x":1}'::jsonb`, v2), upd("VesselDeckPlanVersion", `"publishedAt" = now() - interval '1 day'`, v2), upd("VesselDeckPlanVersion", `"publishedById" = 'someone'`, v2),
      upd("VesselDeckPlanVersion", `"basedOnVersionId" = '${F.v3.versionId}'`, v2), upd("VesselDeckPlanVersion", `"createdAt" = now() - interval '1 day'`, v2),
      upd("VesselDeckPlanVersion", `note = 'เลิกใช้'`, v1), upd("VesselDeckPlanVersion", `"effectiveFrom" = '2026-07-01'`, v1),
    ]), ["", "", LOCK, LOCK, LOCK, LOCK, LOCK, LOCK, LOCK, LOCK, "", LOCK], "รหัส");
  });
  // ORACLE-EDIT L1.1 (รอบตรวจซ้ำ): ขั้นสุดท้ายเดิมคาด 23503 — PG 18 ON DELETE RESTRICT = 23001 (PC-7) ⇒ ต้องเป็น "23001@<FK ลูก→เวอร์ชัน>" (ไม่ใช่ตัวกัน VESSEL_*)
  await st("GD-17", "V5 ลบเวอร์ชัน: ร่างว่างลบได้ · v2 PUBLISHED / v1 RETIRED ⇒ 23001 VESSEL_PLAN_LOCKED (ตัวกันก่อน FK) · ร่าง v3 ที่มีลูก ⇒ FK RESTRICT (PG 18 = 23001 + ชื่อ FK ลูก→เวอร์ชัน)", async () => {
    const F = needFx(); const vNew = vesselRow(tA, uA, "QCV5"); const ver = versionRow(tA, uA, String(vNew.id), 1);
    const r = await run([insStep("Vessel", vNew), insStep("VesselDeckPlanVersion", ver), del("VesselDeckPlanVersion", String(ver.id)), del("VesselDeckPlanVersion", F.v2.versionId), del("VesselDeckPlanVersion", F.v1.versionId), del("VesselDeckPlanVersion", F.v3.versionId)], codeX);
    expectX(r, ["", "", "", LOCK, LOCK, await fkCodes("VesselDeckPlanVersion")], "รหัส");
  });
  await st("GD-18", "ประเภทเคบิน (§3.4): ห้ามลบเสมอ ⇒ 23001 (ประเภทที่เคบินอ้าง · ประเภทที่ไม่มีใครอ้าง · ประเภท ARCHIVED) · แก้ name/code/description/status ARCHIVED/ราคา ได้ทุกเวลา", async () => {
    const F = needFx();
    const r = await run([del("VesselCabinType", F.types.S), del("VesselCabinType", typeUnused), `UPDATE "VesselCabinType" SET status = 'ARCHIVED' WHERE id = '${typeUnused}'`, del("VesselCabinType", typeUnused),
      upd("VesselCabinType", `name = '{"th":"สแตนดาร์ดใหม่","en":"Std"}'::jsonb, code = 'S2', description = '{"th":"x"}'::jsonb, "basePriceMinor" = 2900000, "updatedAt" = now()`, F.types.S),
      upd("VesselCabinType", `status = 'ARCHIVED'`, F.types.D)]);
    expectCodes(r, ["23001", "23001", "", "23001", "", ""], "รหัส");
  });
  await st("GD-19", "profile (M6): แก้ photoFileIds/features/ensuite/internalNote ได้ทุกเวลา (เคบินของ v2 PUBLISHED อ้างอยู่) · มีผลข้ามเวอร์ชัน (v2 D1 และ v3 D1 อ่าน profile แถวเดียวกัน)", async () => {
    const F = needFx(); const key = F.v2.cabins.D1.cabinKey;
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      const r = await c.query(`UPDATE "VesselCabinProfile" SET "photoFileIds" = ARRAY['f1','f2'], features = '{"sizeSqm":14,"windowKind":"PORTHOLE"}'::jsonb, ensuite = false, "internalNote" = 'รีโนเวต', "updatedAt" = now() WHERE "vesselId" = $1 AND "cabinKey" = $2`, [F.vessel, key]);
      eq(r.rowCount, 1, "แก้ profile");
      const rows = (await c.query<{ ver: string; sz: number; ph: string[] }>(`SELECT cb."versionId" AS ver, (p.features->>'sizeSqm')::int AS sz, p."photoFileIds" AS ph FROM "VesselCabin" cb JOIN "VesselCabinProfile" p ON p."vesselId" = cb."vesselId" AND p."cabinKey" = cb."cabinKey" WHERE cb."cabinKey" = $1 ORDER BY cb."versionId" = $2 DESC`, [key, F.v2.versionId])).rows;
      eq(rows.map((x) => [x.sz, x.ph.length]), [[14, 2], [14, 2]], "v2 และ v3");
    } finally { try { await c.query("ROLLBACK"); } catch { /* */ } c.release(); }
  });
  groupLine("GD");

  // ═══════════════ XT ข้ามร้าน/ข้ามเรือ/ข้ามหน่วย ═══════════════
  section("XT", "ข้ามร้าน · ข้ามเรือ · ข้ามหน่วย (M1 FK ผสม · tenantDb)");
  await st("XT-1", "M1 ต้นไม้ในเวอร์ชันเดียว: เตียง versionId ≠ ของเคบิน · เคบิน deckId ของเวอร์ชันอื่น · เคบิน vesselId ≠ เรือของเวอร์ชัน · เคบินที่ไม่มี profile ⇒ ปฏิเสธทุกข้อ (ในร่างทั้งสองฝั่ง)", async () => {
    const F = needFx(); const v3 = F.v3; const va2 = VA2; if (!va2) throw new AssertFail("ไม่มี QCA2");
    const r = await run([
      insStep("VesselBerth", berthRow(tA, uA, va2.v1.versionId, v3.cabins.S1.id, "m1", 5)),
      async (c) => { const k = rid("ck"); await insertRow(c, "VesselCabinProfile", profileRow(tA, uA, F.vessel, k)); await insertRow(c, "VesselCabin", cabinRow(tA, uA, v3.versionId, F.vessel, va2.v1.decks[0], k, "M1x", F.types.S)); },
      async (c) => { const k = rid("ck"); await insertRow(c, "VesselCabinProfile", profileRow(tA, uA, va2.vessel, k)); await insertRow(c, "VesselCabin", cabinRow(tA, uA, v3.versionId, va2.vessel, v3.decks[2], k, "M1y", F.types.S)); },
      insStep("VesselCabin", cabinRow(tA, uA, v3.versionId, F.vessel, v3.decks[2], rid("ck-noprofile"), "M1z", F.types.S)),
    ]);
    expectCodes(r, [REJ, REJ, REJ, "23503"], "รหัส");
  });
  await st("XT-2", "M1 ข้ามหน่วย/ร้าน: เคบินใช้ประเภทของหน่วยอื่น (uA2) / ร้านอื่น (B) ⇒ ปฏิเสธ · profile/เวอร์ชัน/ประเภทของร้าน A ชี้เรือร้าน B ⇒ ปฏิเสธ · ดาดฟ้าร้าน A ชี้เวอร์ชันร้าน B ⇒ ปฏิเสธ · เตียงร้าน A ชี้เคบินร้าน B ⇒ ปฏิเสธ", async () => {
    const F = needFx(); const v3 = F.v3; if (!VB) throw new AssertFail("ไม่มีเรือร้าน B");
    const cab = (type: string) => async (c: pg.ClientBase) => { const k = rid("ck"); await insertRow(c, "VesselCabinProfile", profileRow(tA, uA, F.vessel, k)); await insertRow(c, "VesselCabin", cabinRow(tA, uA, v3.versionId, F.vessel, v3.decks[2], k, `T${hex(1)}`, type)); };
    const r = await run([cab(typeU2), cab(VB.typeS),
      insStep("VesselCabinProfile", profileRow(tA, uA, VB.vessel, rid("ck"))), insStep("VesselDeckPlanVersion", versionRow(tA, uA, VB.vessel, 5)), insStep("VesselCabinType", typeRow(tA, uA, VB.vessel, "BB", null)),
      insStep("VesselDeck", deckRow(tA, uA, VB.v1.versionId, 4)), insStep("VesselBerth", berthRow(tA, uA, VB.v1.versionId, VB.v1.cabins.X1.id, "xb", 4)),
      insStep("VesselBerth", berthRow(tA, uA2, v3.versionId, v3.cabins.S1.id, "xu", 4))]);
    expectCodes(r, Array(8).fill(REJ), "รหัส");
  });
  await st("XT-3", "tenantDb 7 โมเดล: ร้าน B มองไม่เห็นแถวร้าน A · หน่วยอื่น (uA2) ของร้าน A มองไม่เห็น · ร้าน A หน่วย uA เห็น 1 (positive control) · updateMany ร้าน B บนเรือ A = 0", async () => {
    const F = needFx();
    const ids: Record<Tbl, string> = { Vessel: F.vessel, VesselCabinType: F.types.M, VesselDeckPlanVersion: F.v2.versionId, VesselDeck: F.v2.decks[0], VesselCabinProfile: "", VesselCabin: F.v2.cabins.M1.id, VesselBerth: F.v2.berths["M1/1"].id };
    ids.VesselCabinProfile = (await q<{ id: string }>(`SELECT id FROM "VesselCabinProfile" WHERE "vesselId" = $1 LIMIT 1`, [F.vessel]))[0]?.id ?? "";
    const bad: string[] = [];
    for (const t of TABLES) {
      const n = async (ctx: Rec) => ((await (dlg(tdb(ctx), t).findMany as AnyFn)({ where: { id: ids[t] } })) as unknown[]).length;
      const got = [await n({ tenantId: tB, unitId: uB }), await n({ tenantId: tA, unitId: uA2 }), await n({ tenantId: tA, unitId: uA })];
      if (!isDeepStrictEqual(got, [0, 0, 1])) bad.push(`${t} ${fmt(got)}`);
    }
    eq(bad, [], "B · A/uA2 · A/uA");
    const um = R(await (dlg(tdb({ tenantId: tB, unitId: uB }), "Vessel").updateMany as AnyFn)({ where: { id: F.vessel }, data: { homePort: "แฮก" } }));
    eq(um.count, 0, "updateMany ร้าน B");
  });
  await st("XT-4", "FileAsset (m11): ฐานไม่ตรวจ id หลวม — json-schemas.ts บล็อก L1.1 มีหมายเหตุให้ L1.2 ตรวจ FileAsset.tenantId = ร้าน และ kind = ATTACHMENT", () => {
    const s = read(F_JSON); const i = s.search(/TRIPS L1\.1/);
    if (i < 0) nb("บล็อก // TRIPS L1.1 ใน json-schemas.ts");
    const blk = s.slice(i);
    ok(/FileAsset/.test(blk) && /ATTACHMENT/.test(blk) && /tenantId/.test(blk), "บล็อก L1.1 ไม่มีหมายเหตุ FileAsset/ATTACHMENT/tenantId");
  });
  groupLine("XT");

  // ═══════════════ PG ทางหนี purge ═══════════════
  section("PG", "ทางหนี (M2 · G5): GUC shark.ledger_purge · Tenant PENDING_DELETE · sweepPendingDeletes");
  await st("PG-1", "นอกบริบท purge ลบไม่ได้: ร้าน ACTIVE ลบเตียง/เคบิน/ดาดฟ้า/เวอร์ชันของผังเผยแพร่ ⇒ 23001 · GUC ค่าอื่น ('off' 'true' '1') ไม่เปิดทาง · ตั้ง 'on' ใน tx ก่อนหน้าแล้วไม่ค้างข้าม tx", async () => {
    const F = needFx(); const bt = F.v2.berths["M2/1"].id;
    expectCodes(await run([del("VesselBerth", bt), del("VesselCabin", F.v2.cabins.M2.id), del("VesselDeck", F.v2.decks[0]), del("VesselDeckPlanVersion", F.v2.versionId)]), [LOCK, LOCK, LOCK, LOCK], "ACTIVE");
    for (const v of ["off", "true", "1"]) expectCodes(await run([`SET LOCAL shark.ledger_purge = '${v}'`, del("VesselBerth", bt)]), ["", LOCK], `GUC=${v}`);
    expectCodes(await run([GUC_ON, del("VesselBerth", bt)]), ["", ""], "GUC on");
    expectCodes(await run([del("VesselBerth", bt)]), [LOCK], "tx ถัดไป (ไม่ค้าง)");
  });
  await st("PG-2", "ทางหนีเฉพาะ DELETE: ใน tx ที่ GUC on — UPDATE โครง (bedType/versionId) บน v2 ⇒ 23001 · INSERT เตียงเข้า v2 ⇒ 23001 · DRAFT→RETIRED ⇒ 23001 · ลบประเภทที่ไม่มีใครอ้าง ผ่าน", async () => {
    const F = needFx();
    const r = await run([GUC_ON, upd("VesselCabin", `"bedType" = 'TWIN'`, F.v2.cabins.M1.id), upd("VesselCabin", `"versionId" = '${F.v3.versionId}'`, F.v2.cabins.M1.id),
      insStep("VesselBerth", berthRow(tA, uA, F.v2.versionId, F.v2.cabins.S1.id, "3", 2)), upd("VesselDeckPlanVersion", `status = 'RETIRED', "retiredAt" = now(), "publishedAt" = now(), "berthCount" = 0, "sellableBerthCount" = 0`, F.v3.versionId),
      del("VesselCabinType", typeUnused)]);
    expectCodes(r, ["", LOCK, LOCK, LOCK, LOCK, ""], "รหัส");
  });
  await st("PG-3", "ล้างฟิกซ์เจอร์ด้วย GUC (ร้าน Q · ผังเผยแพร่): tx เดียว `SET LOCAL shark.ledger_purge='on'` ลบ 7 ตารางลูกก่อนแม่ commit ⇒ ร้าน Q เหลือ 0 ทุกตาราง · ร้าน A ไม่ถูกแตะ", async () => {
    needFx(); if (!VQ) throw new AssertFail("ไม่มีเรือร้าน Q");
    const cnt = async (t: string) => Object.fromEntries(await Promise.all(TABLES.map(async (x) => [x, (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "${x}" WHERE "tenantId" = $1`, [t]))[0]?.n ?? -1] as [string, number])));
    const a0 = await cnt(tA);
    const c = await pool.connect();
    try { await c.query("BEGIN"); await c.query(GUC_ON); for (const t of DEL_ORDER) await c.query(`DELETE FROM "${t}" WHERE "tenantId" = $1`, [tQ]); await c.query("COMMIT"); }
    catch (e) { try { await c.query("ROLLBACK"); } catch { /* */ } throw new AssertFail(`ลบด้วย GUC ไม่ได้: ${codeOf(e)}`); } finally { c.release(); }
    eq(Object.values(await cnt(tQ)).every((n) => n === 0), true, "ร้าน Q เหลือแถว");
    eq(await cnt(tA), a0, "ร้าน A");
  });
  await st("PG-4", "ร้าน PENDING_DELETE: ทางหนีเปิดเฉพาะ DELETE ของร้านนั้น — UPDATE โครง/INSERT บนผังเผยแพร่ของร้าน P ⇒ 23001 · ลบเตียงร้าน P ผ่าน (tx rollback) · ร้าน A (ACTIVE) ยังลบไม่ได้", async () => {
    needFx(); if (!FP) throw new AssertFail("ไม่มีเรือร้าน P");
    await pool.query(`UPDATE "Tenant" SET status = 'PENDING_DELETE', "deleteRequestedAt" = $2 WHERE id = $1`, [tP, SWEEP_REQ]);
    const r = await run([upd("VesselCabin", `"bedType" = 'TWIN'`, FP.v2.cabins.M1.id), insStep("VesselBerth", berthRow(tP, uP, FP.v2.versionId, FP.v2.cabins.S1.id, "3", 2)), del("VesselBerth", FP.v2.berths["M1/1"].id), del("VesselBerth", FA?.v2.berths["M1/1"].id ?? "")]);
    expectCodes(r, [LOCK, LOCK, "", LOCK], "รหัส");
  });
  await st("PG-5", "PDPA: sweepPendingDeletes (purgeTenantRows · เพดาน 5 รอบ) ลบร้าน P ที่มีผังเผยแพร่+RETIRED+ร่าง+ประเภทผูกเรือ ได้หมดในการเรียกเดียว ⇒ 7 ตารางของ P = 0 · Tenant P ถูกลบ · ร้าน A ไม่ถูกแตะ", async () => {
    needFx(); if (!FP) throw new AssertFail("ไม่มีเรือร้าน P");
    eq(await othersDue(tP), 0, "ร้านอื่นที่เข้าเกณฑ์ (ห้ามรันต่อ)");
    await pool.query(`UPDATE "Tenant" SET status = 'PENDING_DELETE', "deleteRequestedAt" = $2 WHERE id = $1`, [tP, SWEEP_REQ]);
    const a0 = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "VesselBerth" WHERE "tenantId" = $1`, [tA]))[0]?.n;
    const n = await sweep();
    const left: string[] = [];
    for (const t of TABLES) { const k = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = $1`, [tP]))[0]?.n ?? 0; if (k) left.push(`${t}=${k}`); }
    eq(left, [], `ตารางผังของ P ที่เหลือ (sweep คืน ${n})`);
    eq((await q(`SELECT 1 FROM "Tenant" WHERE id = $1`, [tP])).length, 0, "Tenant P");
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "VesselBerth" WHERE "tenantId" = $1`, [tA]))[0]?.n, a0, "ร้าน A");
    tenantIds.splice(tenantIds.indexOf(tP), 1);
  });
  groupLine("PG");

  // ═══════════════ PL plan-core (pure) ═══════════════
  section("PL", "plan-core.ts — berthSortKey · validatePlan · diffPlans (M5)");
  const CORE = COREI.mod;
  const core = (n: string): AnyFn => { if (!BUILT_CORE) nb(F_CORE); const f = CORE?.[n]; if (typeof f !== "function") throw new AssertFail(`plan-core ไม่มี ${n} (${COREI.err.slice(0, 80)})`); return f as AnyFn; };
  type JPlan = { vesselId: string; decks: Rec[]; cabins: Rec[]; berths: Rec[] };
  const JV = "vessel-js";
  const JT = [{ id: "tM", code: "M", vesselId: JV, status: "ACTIVE" }, { id: "tD", code: "D", vesselId: JV, status: "ACTIVE" }, { id: "tS", code: "S", vesselId: null, status: "ACTIVE" }];
  const jsKeys = (specs: CabinSpec[], pre: KeyMap = new Map()): KeyMap => { const m: KeyMap = new Map(pre); for (const s of specs) if (!m.has(s.code)) m.set(s.code, { cabinKey: `ck-${s.code}-${hex(2)}`, berthKeys: s.berths.map((_, i) => `bk-${s.code}-${i}-${hex(2)}`) }); return m; };
  const jsPlan = (specs: CabinSpec[], keys: KeyMap, types: Record<string, string> = { M: "tM", D: "tD", S: "tS" }): JPlan => {
    const p: JPlan = { vesselId: JV, decks: [], cabins: [], berths: [] };
    for (const d of [...new Set(specs.map((s) => s.deck))].sort()) p.decks.push({ id: `d${d}-${hex(2)}`, sortOrder: d });
    const per = new Map<number, number>();
    for (const s of specs) {
      const k = keys.get(s.code); if (!k) throw new AssertFail(`ไม่มีกุญแจ ${s.code}`);
      const cs = per.get(s.deck) ?? 0; per.set(s.deck, cs + 1);
      const deck = p.decks.find((d) => d.sortOrder === s.deck) ?? {};
      const cid = `c-${s.code}-${hex(2)}`;
      p.cabins.push({ id: cid, deckId: deck.id, cabinKey: k.cabinKey, code: s.code, cabinTypeId: types[s.type], bedType: s.bedType, sellPerBerth: s.sell, sortOrder: cs, layout: { x: cs * 2, y: 0, w: 2, h: 1 } });
      s.berths.forEach(([bc, kind], i) => p.berths.push({ id: `b-${s.code}-${i}-${hex(2)}`, cabinId: cid, berthKey: k.berthKeys[i], code: bc, sortOrder: i, bedKind: kind, sellable: true }));
    }
    return p;
  };
  const clone = (p: JPlan): JPlan => JSON.parse(JSON.stringify(p)) as JPlan;
  const cabOf = (p: JPlan, code: string): Rec => { const c = p.cabins.find((x) => x.code === code); if (!c) throw new AssertFail(`ไม่มีเคบิน ${code}`); return c; };
  const berthsOf = (p: JPlan, code: string): Rec[] => p.berths.filter((b) => b.cabinId === cabOf(p, code).id);
  const K2 = jsKeys(V2_SPEC), K3 = jsKeys(V3_SPEC, K2);
  const P2 = jsPlan(V2_SPEC, K2), P3 = jsPlan(V3_SPEC, K3);
  const vp = (plan: JPlan, o: Rec = {}): Rec[] => { const r = core("validatePlan")(plan, { maxGuests: 24, licenceCapacity: null, cabinTypes: JT, ...o }); ok(Array.isArray(r), `validatePlan ไม่คืน array: ${fmt(r)}`); return asArr(r); };
  const sig = (is: Rec[]) => is.map((i) => `${String(i.level)}:${String(i.code)}`);
  const hasIssue = (is: Rec[], level: string, code: string, what: string) => ok(sig(is).includes(`${level}:${code}`), `${what}: ไม่มี ${level}:${code} (ได้ ${fmt(sig(is))})`);
  await st("PL-1", "berthSortKey: (0,0,0)→'000|0000|00' · (2,15,1)→'002|0015|01' · (999,9999,99) ผ่าน · นอกช่วง (1000,·,·)/(·,10000,·)/(·,·,100)/ติดลบ/ทศนิยม ⇒ throw · เรียงสตริง = เรียงตามผัง (200 ชุดสุ่ม)", () => {
    const f = core("berthSortKey") as (a: number, b: number, c: number) => string;
    eq([f(0, 0, 0), f(2, 15, 1), f(999, 9999, 99)], ["000|0000|00", "002|0015|01", "999|9999|99"], "ค่า");
    const thr = (a: number, b: number, c: number) => { try { f(a, b, c); return false; } catch { return true; } };
    eq([thr(1000, 0, 0), thr(0, 10000, 0), thr(0, 0, 100), thr(-1, 0, 0), thr(0, -1, 0), thr(0, 0, -1), thr(1.5, 0, 0)], [true, true, true, true, true, true, true], "นอกช่วง throw");
    const tri = Array.from({ length: 200 }, () => [Math.floor(Math.random() * 1000), Math.floor(Math.random() * 10000), Math.floor(Math.random() * 100)] as [number, number, number]);
    const byNum = [...tri].sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]).map((t) => f(...t));
    eq([...tri].map((t) => f(...t)).sort(), byNum, "ลำดับ");
  });
  await st("PL-2", "validatePlan ผังถูก (ภาพ 08 v2 · ภาพ 09 v3 เทียบฐาน v2 + everKeys = กุญแจ v2) ⇒ [] · ไม่ throw", () => {
    eq(sig(vp(P2)), [], "v2");
    const ever = { everCabinKeys: P2.cabins.map((c) => c.cabinKey), everBerthKeys: P2.berths.map((b) => b.berthKey) };
    eq(sig(vp(P3, { base: P2, ...ever })), [], "v3 เทียบ v2");
  });
  await st("PL-3", "validatePlan ข้อผิดโครง: DUP_CABIN_CODE · DUP_CABIN_KEY · DUP_BERTH_KEY · CABIN_NO_BERTHS · BED_KIND_MISMATCH (DOUBLE+BUNK_UPPER · BUNK+DOUBLE_HALF) — ระดับ ERROR", () => {
    const a = clone(P2); cabOf(a, "D2").code = "D1"; hasIssue(vp(a), "ERROR", "DUP_CABIN_CODE", "รหัสซ้ำ");
    const b = clone(P2); cabOf(b, "D2").cabinKey = cabOf(b, "D1").cabinKey; hasIssue(vp(b), "ERROR", "DUP_CABIN_KEY", "cabinKey ซ้ำ");
    const c = clone(P2); berthsOf(c, "D2")[0].berthKey = berthsOf(c, "D1")[0].berthKey; hasIssue(vp(c), "ERROR", "DUP_BERTH_KEY", "berthKey ซ้ำ");
    const d = clone(P2); d.cabins.push({ ...cabOf(d, "S4"), id: "c-empty", code: "S9", cabinKey: "ck-empty" }); hasIssue(vp(d), "ERROR", "CABIN_NO_BERTHS", "เคบินไม่มีเตียง");
    const e = clone(P2); berthsOf(e, "M1")[0].bedKind = "BUNK_UPPER"; hasIssue(vp(e), "ERROR", "BED_KIND_MISMATCH", "DOUBLE+BUNK");
    const f = clone(P2); berthsOf(f, "S1")[0].bedKind = "DOUBLE_HALF"; hasIssue(vp(f), "ERROR", "BED_KIND_MISMATCH", "BUNK+DOUBLE_HALF");
  });
  await st("PL-4", "validatePlan กติกาขาย: DOUBLE + sellPerBerth = ERROR DOUBLE_SELL_PER_BERTH (m2/OQ3) · เตียง sellable 20 > maxGuests 19 = ERROR OVER_MAX_GUESTS · ปิดขาย 1 เตียงแล้ว 19 ≤ 19 ไม่มี · licenceCapacity 18 < 20 = WARN W28 (ไม่ใช่ ERROR)", () => {
    const a = clone(P2); cabOf(a, "M1").sellPerBerth = true; hasIssue(vp(a), "ERROR", "DOUBLE_SELL_PER_BERTH", "เตียงคู่ขายแยก");
    hasIssue(vp(P2, { maxGuests: 19 }), "ERROR", "OVER_MAX_GUESTS", "เกินแขกสูงสุด");
    const b = clone(P2); berthsOf(b, "S4")[1].sellable = false; eq(sig(vp(b, { maxGuests: 19 })), [], "ปิดขาย 1 เตียง");
    const w = vp(P2, { licenceCapacity: 18 }); eq(sig(w), ["WARN:W28"], "W28");
  });
  await st("PL-5", "validatePlan ประเภท: ประเภท ARCHIVED ในผัง = ERROR CABIN_TYPE_ARCHIVED · ป้ายประเภทซ้ำในผัง (S ร่วม + S เฉพาะเรือ) = ERROR DUP_TYPE_LABEL · ประเภท S ที่มีป้ายซ้ำแต่ไม่ถูกใช้ ⇒ ไม่มี", () => {
    hasIssue(vp(P2, { cabinTypes: JT.map((t) => (t.code === "S" ? { ...t, status: "ARCHIVED" } : t)) }), "ERROR", "CABIN_TYPE_ARCHIVED", "ARCHIVED");
    const types2 = [...JT, { id: "tS2", code: "S", vesselId: JV, status: "ACTIVE" }];
    const a = clone(P2); cabOf(a, "S2").cabinTypeId = "tS2"; hasIssue(vp(a, { cabinTypes: types2 }), "ERROR", "DUP_TYPE_LABEL", "ป้ายซ้ำ");
    eq(sig(vp(P2, { cabinTypes: types2 })), [], "ป้ายซ้ำแต่ไม่ถูกใช้");
  });
  await st("PL-6", "validatePlan กุญแจ (M5): berthKey เดิมไปอยู่ใต้ cabinKey อื่นเทียบฐาน = ERROR BERTH_KEY_MOVED · cabinKey/berthKey ที่เคยใช้แต่ไม่อยู่ในฐานกลับมา = ERROR KEY_REUSED · กุญแจที่อยู่ในฐาน (และใน ever) ไม่ใช่ข้อผิด", () => {
    const a = clone(P2); berthsOf(a, "S2")[1].cabinId = cabOf(a, "S3").id; berthsOf(a, "S3")[1].cabinId = cabOf(a, "S2").id;
    hasIssue(vp(a, { base: P2 }), "ERROR", "BERTH_KEY_MOVED", "สลับเตียงข้ามเคบิน");
    const oldK = jsKeys([cS("S8")]); const old = oldK.get("S8");
    const K = new Map(K2); if (old) K.set("S5", old);
    const b = jsPlan([...V2_SPEC, cS("S5")], K);
    hasIssue(vp(b, { base: P2, everCabinKeys: [old?.cabinKey ?? ""], everBerthKeys: [] }), "ERROR", "KEY_REUSED", "cabinKey กลับมา");
    hasIssue(vp(b, { base: P2, everCabinKeys: [], everBerthKeys: old?.berthKeys ?? [] }), "ERROR", "KEY_REUSED", "berthKey กลับมา");
    eq(sig(vp(P2, { base: P2, everCabinKeys: P2.cabins.map((c) => c.cabinKey), everBerthKeys: P2.berths.map((x) => x.berthKey) })), [], "กุญแจในฐาน");
  });
  await st("PL-7", "diffPlans(v2, v3): 20 UNCHANGED + 4 ADDED (S5 S6) · หนึ่งแถวต่อ berthKey", () => {
    const d = asArr(core("diffPlans")(P2, P3));
    const by = new Map(d.map((x) => [String(x.berthKey), String(x.kind)] as [string, string]));
    eq(d.length, 24, "จำนวนแถว");
    eq([...by.values()].sort(), [...Array(4).fill("ADDED"), ...Array(20).fill("UNCHANGED")], "ชนิด");
    eq(berthsOf(P3, "S5").concat(berthsOf(P3, "S6")).map((b) => by.get(String(b.berthKey))), ["ADDED", "ADDED", "ADDED", "ADDED"], "S5 S6");
  });
  await st("PL-8", "diffPlans แยกชนิด: ลบ D4 ⇒ REMOVED×2 · D3 เปลี่ยนประเภท ⇒ STRUCT_CHANGED×2 · S1 เตียงปิดขาย ⇒ STRUCT_CHANGED×1 (อีกเตียง UNCHANGED) · S2 sellPerBerth ⇒ STRUCT_CHANGED×2 · M1 bedType+bedKind ⇒ STRUCT_CHANGED×2 · ย้าย D1 ไปดาดฟ้าอื่น/แก้รหัส D2/layout/sortOrder ⇒ UNCHANGED", () => {
    const n = clone(P2);
    const d4 = cabOf(n, "D4"); n.berths = n.berths.filter((b) => b.cabinId !== d4.id); n.cabins = n.cabins.filter((c) => c !== d4);
    cabOf(n, "D3").cabinTypeId = "tS";
    berthsOf(n, "S1")[1].sellable = false;
    cabOf(n, "S2").sellPerBerth = false;
    cabOf(n, "M1").bedType = "TWIN"; for (const b of berthsOf(n, "M1")) b.bedKind = "SINGLE";
    cabOf(n, "D1").deckId = n.decks[2].id; cabOf(n, "D2").code = "D2-ใหม่"; cabOf(n, "M2").layout = { x: 9, y: 9, w: 1, h: 1 }; cabOf(n, "S3").sortOrder = 8; berthsOf(n, "S4")[0].sortOrder = 5; berthsOf(n, "S4")[0].code = "L";
    const d = asArr(core("diffPlans")(P2, n));
    const by = new Map(d.map((x) => [String(x.berthKey), String(x.kind)] as [string, string]));
    const k = (p: JPlan, code: string) => berthsOf(p, code).map((b) => by.get(String(b.berthKey)));
    eq({ D4: k(P2, "D4"), D3: k(n, "D3"), S1: k(n, "S1"), S2: k(n, "S2"), M1: k(n, "M1"), D1: k(n, "D1"), D2: k(n, "D2-ใหม่") /* ORACLE-EDIT L1.1 (รอบตรวจซ้ำ): เดิม k(n, "D2") หลังเปลี่ยนรหัสเป็น "D2-ใหม่" ⇒ cabOf โยนก่อนเทียบ · ค่าคาดเดิม */, M2: k(n, "M2"), S3: k(n, "S3"), S4: k(n, "S4") },
      { D4: ["REMOVED", "REMOVED"], D3: ["STRUCT_CHANGED", "STRUCT_CHANGED"], S1: ["UNCHANGED", "STRUCT_CHANGED"], S2: ["STRUCT_CHANGED", "STRUCT_CHANGED"], M1: ["STRUCT_CHANGED", "STRUCT_CHANGED"],
        D1: ["UNCHANGED", "UNCHANGED"], D2: ["UNCHANGED", "UNCHANGED"], M2: ["UNCHANGED", "UNCHANGED"], S3: ["UNCHANGED", "UNCHANGED"], S4: ["UNCHANGED", "UNCHANGED"] }, "ชนิดต่อเคบิน");
    eq(d.length, 20, "จำนวนแถว (18 ใน next + 2 REMOVED)");
  });
  await st("PL-9", "plan-core.ts บริสุทธิ์: ไม่ import prisma/core/db/next/server-only/node:* · ไม่อ้าง tripUnit/TripUnit/sellable.ts (ไม่สร้างที่ขาย) · trips/index.ts มีบล็อก `// TRIPS L1.1 ▸`", () => {
    const s = read(F_CORE); if (!s) nb(F_CORE);
    const imps = [...stripComments(s).matchAll(/(?:import|export)\s[^;]*?from\s+["']([^"']+)["']/g)].map((m) => m[1]);
    eq(imps.filter((m) => /prisma|core\/db|^next|server-only|^node:|^fs$|^path$/.test(m)), [], "import ต้องห้าม");
    ok(!/tripUnit|TripUnit|core\/sellable/.test(stripComments(s)), "อ้างที่ขาย");
    ok(/\/\/ TRIPS L1\.1 ▸/.test(read(F_INDEX)), "index.ts ไม่มีบล็อก // TRIPS L1.1 ▸");
  });
  groupLine("PL");

  // ═══════════════ J json-schemas ═══════════════
  section("J", "json-schemas (zod .strict)");
  const JS = JSONI.mod;
  const sch = (n: string): Rec => { const s = asRec(JS?.[n]); if (!s || typeof s.safeParse !== "function") nb(`json-schemas ${n}`); return s as Rec; };
  const parses = (n: string, v: unknown) => R((sch(n).safeParse as AnyFn).call(sch(n), v)).success === true;
  await st("J-1", "vesselDeckCanvasSchema {mode,cols,rows} · vesselDeckAreasSchema [{key,label{th,en},layout}] · vesselCabinLayoutSchema {x,y,w,h} int ≥ 0 · vesselCabinFeaturesSchema {windowKind?,sizeSqm?} — ค่าถูกผ่าน · คีย์เกิน/ติดลบ/ทศนิยม/โหมดนอกชุด ไม่ผ่าน", () => {
    const L = { x: 0, y: 0, w: 2, h: 1 };
    eq([parses("vesselDeckCanvasSchema", { mode: "GRID", cols: 12, rows: 4 }), parses("vesselDeckCanvasSchema", { mode: "IMAGE", cols: 1000, rows: 1000 }), parses("vesselDeckCanvasSchema", { mode: "HEX", cols: 1, rows: 1 }), parses("vesselDeckCanvasSchema", { mode: "GRID", cols: 1, rows: 1, x: 1 })], [true, true, false, false], "canvas");
    eq([parses("vesselDeckAreasSchema", []), parses("vesselDeckAreasSchema", [{ key: "salon", label: { th: "ห้องนั่งเล่น", en: "Salon" }, layout: L }]), parses("vesselDeckAreasSchema", [{ key: "salon", label: { th: "x", en: "x" }, layout: L, price: 1 }])], [true, true, false], "areas");
    eq([parses("vesselCabinLayoutSchema", L), parses("vesselCabinLayoutSchema", { ...L, x: -1 }), parses("vesselCabinLayoutSchema", { ...L, w: 1.5 }), parses("vesselCabinLayoutSchema", { ...L, z: 1 })], [true, false, false, false], "layout");
    eq([parses("vesselCabinFeaturesSchema", {}), parses("vesselCabinFeaturesSchema", { sizeSqm: 12 }), parses("vesselCabinFeaturesSchema", { sizeSqm: 12, pool: true })], [true, true, false], "features");
  });
  groupLine("J");

  // ═══════════════ FX ฟิกซ์เจอร์ ═══════════════
  section("FX", "ฟิกซ์เจอร์ภาพ 08/09 (ฐานจริง)");
  const planStat = async (versionId: string) => (await q<{ decks: number; cabins: number; berths: number; full: string | null }>(`SELECT (SELECT count(*)::int FROM "VesselDeck" WHERE "versionId" = $1) AS decks, (SELECT count(*)::int FROM "VesselCabin" WHERE "versionId" = $1) AS cabins, (SELECT count(*)::int FROM "VesselBerth" WHERE "versionId" = $1) AS berths, (SELECT sum(t."basePriceMinor")::text FROM "VesselBerth" b JOIN "VesselCabin" c ON c.id = b."cabinId" JOIN "VesselCabinType" t ON t.id = c."cabinTypeId" WHERE b."versionId" = $1) AS full`, [versionId]))[0];
  await st("FX-1", `ผังของชุดนี้บนฐานจริง: v2 = 3 ดาดฟ้า 10 เคบิน 20 เตียง เต็มลำ ฿642,000 (${FULL_V2} สตางค์) · v3 = 12 เคบิน 24 เตียง ฿753,600 (${FULL_V3}) · ประเภทร่วม S (vesselId null) ใช้ได้กับเรือ`, async () => {
    const F = needFx();
    const s2 = await planStat(F.v2.versionId), s3 = await planStat(F.v3.versionId);
    eq([s2?.decks, s2?.cabins, s2?.berths, Number(s2?.full)], [3, 10, 20, FULL_V2], "v2");
    eq([s3?.decks, s3?.cabins, s3?.berths, Number(s3?.full)], [3, 12, 24, FULL_V3], "v3");
  });
  await st("FX-2", "seed QC ร้าน tripsqc-tenant-dive (OC-5): เรือ \"MV อันดามัน เอ็กซ์พลอเรอร์\" maxGuests 24 · M/D ผูกเรือ S ร่วม · v2 PUBLISHED 3/10/20 berthCount 20 ฿642,000 · v3 DRAFT 2027-05-01 basedOn v2 12/24 ฿753,600 · กุญแจ+sortKey ของ v2 อยู่ใน v3 ครบ", async () => {
    needDb();
    const v = (await q<{ id: string; maxGuests: number }>(`SELECT id, "maxGuests" FROM "Vessel" WHERE "tenantId" = $1 AND name->>'th' = $2`, [SEED_TENANT, VESSEL_NAME_TH]));
    ok(v.length === 1, `เรือ seed ${v.length} ลำ (รัน seed-trips-qc ก่อน)`);
    const vid = v[0].id; eq(v[0].maxGuests, 24, "maxGuests");
    const ty = await q<{ code: string; vid: string | null; p: number | null }>(`SELECT code, "vesselId" AS vid, "basePriceMinor" AS p FROM "VesselCabinType" WHERE "tenantId" = $1 AND code IN ('M','D','S') AND status = 'ACTIVE' AND ("vesselId" = $2 OR "vesselId" IS NULL) AND "unitId" = (SELECT "unitId" FROM "Vessel" WHERE id = $2) ORDER BY code`, [SEED_TENANT, vid]);
    eq(ty.map((t) => [t.code, t.vid === null ? "ร่วม" : "เรือ", t.p]), [["D", "เรือ", PRICE.D], ["M", "เรือ", PRICE.M], ["S", "ร่วม", PRICE.S]], "ประเภท");
    const vs = await q<{ id: string; version: number; status: string; eff: string | null; based: string | null; n: number | null }>(`SELECT id, version, status, "effectiveFrom"::text AS eff, "basedOnVersionId" AS based, "berthCount" AS n FROM "VesselDeckPlanVersion" WHERE "vesselId" = $1 ORDER BY version`, [vid]);
    const v2 = vs.find((x) => x.version === 2), v3 = vs.find((x) => x.version === 3);
    ok(v2 && v3, `เวอร์ชัน ${fmt(vs)}`);
    eq([v2?.status, v2?.n, v3?.status, v3?.eff, v3?.based === v2?.id], ["PUBLISHED", 20, "DRAFT", "2027-05-01", true], "สถานะ");
    const s2 = await planStat(v2?.id ?? ""), s3 = await planStat(v3?.id ?? "");
    eq([s2?.decks, s2?.cabins, s2?.berths, Number(s2?.full), s3?.cabins, s3?.berths, Number(s3?.full)], [3, 10, 20, FULL_V2, 12, 24, FULL_V3], "ผัง");
    const miss = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "VesselBerth" a WHERE a."versionId" = $1 AND NOT EXISTS (SELECT 1 FROM "VesselBerth" b JOIN "VesselCabin" cb ON cb.id = b."cabinId" JOIN "VesselCabin" ca ON ca.id = a."cabinId" WHERE b."versionId" = $2 AND b."berthKey" = a."berthKey" AND b."sortKey" = a."sortKey" AND cb."cabinKey" = ca."cabinKey")`, [v2?.id ?? "", v3?.id ?? ""]);
    eq(miss[0]?.n, 0, "เตียง v2 ที่กุญแจ/sortKey/cabinKey ไม่ตามมาใน v3");
  });
  await st("FX-3", "ฟิกซ์เจอร์/seed สร้าง DRAFT → ลูก → UPDATE เป็น PUBLISHED และล้างด้วย `shark.ledger_purge` (บล็อกต่อท้ายใน trips-fixture.mts หรือ seed-trips-qc.mts)", () => {
    const s = `${read("scripts/trips-fixture.mts")}\n${read("scripts/seed-trips-qc.mts")}`;
    if (!/VesselDeckPlanVersion|vesselDeckPlanVersion/.test(s)) nb("บล็อกฟิกซ์เจอร์เรือใน trips-fixture/seed");
    ok(/shark\.ledger_purge/.test(read("scripts/seed-trips-qc.mts")), "seed ไม่ล้างด้วย shark.ledger_purge");
    ok(/PUBLISHED/.test(s), "seed ไม่เผยแพร่ v2");
  });
  groupLine("FX");

  // ═══════════════ ST ค่าตั้ง · สิทธิ์ · fitness ═══════════════
  section("ST", "ชั้นค่าตั้ง VESSEL · ไม่มีคีย์/สิทธิ์ใหม่ · fitness");
  const S = <X,>(name: string) => fnOf(SET, name, "settings") as (...a: unknown[]) => Promise<X>;
  let depA = "";
  await st("ST-1", "T31 ชั้น VESSEL: ตั้ง UNIT=ANY · VESSEL=SHOP_CONFIRM · DEPARTURE(รอบของเรือ)=ANY ⇒ อ่าน {unit}=ANY/UNIT · {unit,vessel}=SHOP_CONFIRM/VESSEL (ชนะ UNIT) · {unit,vessel,departure}=ANY/DEPARTURE (ชนะ VESSEL)", async () => {
    const F = needFx(); const o = OWNER_A; if (!o) throw new AssertFail("ไม่มีเจ้าของร้าน A");
    const d = depRow(tA, uA, { vesselId: F.vessel }); await insertRow(pool, "TripDeparture", d); depA = String(d.id);
    const K = "trips.pax.cabinSharing";
    const w = R(await S<unknown>("setSettings")(o, ctxA, [{ key: K, scope: "UNIT", scopeId: uA, value: "ANY" }, { key: K, scope: "VESSEL", scopeId: F.vessel, value: "SHOP_CONFIRM" }, { key: K, scope: "DEPARTURE", scopeId: depA, value: "ANY" }], { ackLegalWarn: true }));
    ok(w.ok === true, `setSettings: ${fmt(w)}`);
    const rv = async (refs: Rec) => { const r = R(await S<unknown>("resolveSetting")(ctxA, K, refs)); return [r.value, r.source]; };
    eq([await rv({ unitId: uA }), await rv({ unitId: uA, vesselId: F.vessel }), await rv({ unitId: uA, vesselId: F.vessel, departureId: depA })], [["ANY", "UNIT"], ["SHOP_CONFIRM", "VESSEL"], ["ANY", "DEPARTURE"]], "ลำดับชั้น");
  });
  await st("ST-2", "refsFor VESSEL (locateMany สาขา Vessel): เรือร้าน A ⇒ {unitId, vesselId} · จากร้าน B ⇒ null · setSettings ชั้น VESSEL ด้วยเรือร้าน B จากร้าน A ⇒ NOT_FOUND ไม่มีแถว", async () => {
    const F = needFx();
    const r = R(await S<unknown>("refsFor")(ctxA, "VESSEL", F.vessel));
    eq([r.unitId, r.vesselId], [uA, F.vessel], "ร้าน A");
    eq(await S<unknown>("refsFor")(ctxB, "VESSEL", F.vessel), null, "ร้าน B");
    const o = OWNER_A; if (!o || !VB) throw new AssertFail("ไม่มีเจ้าของร้าน A/เรือร้าน B");
    const w = R(await S<unknown>("setSettings")(o, ctxA, [{ key: "trips.pax.cabinSharing", scope: "VESSEL", scopeId: VB.vessel, value: "ANY" }], { ackLegalWarn: true }));
    eq(w.code, "NOT_FOUND", `เรือร้าน B จากร้าน A (${fmt(w)})`);
    eq((await q(`SELECT 1 FROM "SettingValue" WHERE "scopeId" = $1`, [VB.vessel])).length, 0, "แถวค่าตั้งของเรือร้าน B");
  });
  await st("ST-3", "tripEntitiesWithRows รับชั้น VESSEL (มีแถวค่าตั้งจริงเท่านั้น): คืน {VESSEL, เรือ A} · เรือที่ไม่มีแถว (QCA2) ไม่คืน · form.ts deeperPairs มีสาขา VESSEL", async () => {
    const F = needFx();
    const f = fnOf(SVC, "tripEntitiesWithRows", "settings/service") as (...a: unknown[]) => Promise<unknown>;
    const out = asArr(await f(prismaC(), tA, uA, { scopes: ["VESSEL"] })).map((x) => `${String(x.scope)}|${String(x.scopeId)}`);
    ok(out.includes(`VESSEL|${F.vessel}`) && !out.includes(`VESSEL|${VA2?.vessel}`), `ผล ${fmt(out)}`);
    ok(/VESSEL/.test(/async function deeperPairs[\s\S]*?\n\}/.exec(read("src/lib/core/settings/form.ts"))?.[0] ?? ""), "deeperPairs ไม่มีสาขา VESSEL");
  });
  await st("ST-4", "ไม่มีคีย์/สิทธิ์ใหม่นอกใบ: คีย์ชั้น VESSEL ยัง 3 ตัวเดิม · ไม่มีคีย์ trips.*vessel* · ไม่มีสิทธิ์ trips.vessel.* (เสนอให้ L1.2 · ORACLE-EDIT L1.2a1: ทรีที่มี L1.2 ⇒ = [trips.vessel.edit, trips.vessel.publish] ตรงตัว) · คีย์ trips ทั้งหมดยังผ่าน getDef", () => {
    if (!BUILT) nb("งานของใบ (ข้อนี้ตรวจหลังสร้าง · ค่าเดิมดู P0-4)");
    const defs = (fnOf(SET, "listDefs", "settings") as (d: string) => Rec[])("trips");
    eq(defs.filter((d) => JSON.stringify(d.chain ?? []).includes("VESSEL")).map((d) => String(d.key)).sort(), ["trips.marine.manifestColumns", "trips.marine.tm30Notice", "trips.pax.cabinSharing"], "คีย์ชั้น VESSEL");
    eq(defs.map((d) => String(d.key)).filter((k) => /vessel|liveaboard|deckplan/i.test(k)), [], "คีย์ใหม่");
    // ORACLE-EDIT L1.2a1: ใบ L1.2 §5 (SN-8) — ทรีที่มี L1.2 ⇒ สิทธิ์ที่มีคำ vessel/liveaboard/deckplan = [trips.vessel.edit, trips.vessel.publish] ตรงตัว · ไม่มี ⇒ ว่าง
    eq([...((PERM?.PERMISSION_KEYS as Set<string> | undefined) ?? new Set<string>())].filter((k) => /vessel|liveaboard|deckplan/i.test(k)).sort(), HAS_L12 ? VESSEL_PERMS_L12 : [], "สิทธิ์ใหม่");
  });
  await st("ST-5", "fitness (ลูกโพรเซส · หลังสร้าง): ไม่มี ❌ ที่เกี่ยวกับ liveaboard/Vessel/plan-core/scope · F1 (ทะเบียน scope) ไม่แดง", () => {
    if (!BUILT || !BUILT_CORE) nb("งานของใบ (fitness ตรวจหลังสร้าง)");
    const r = spawnSync(join(ROOT, "node_modules/.bin/tsx"), ["scripts/fitness.mts"], { cwd: ROOT, env: CHILD_ENV, encoding: "utf8", timeout: 900_000, maxBuffer: 64 * 1024 * 1024 });
    const lines = `${r.stdout ?? ""}\n${r.stderr ?? ""}`.split("\n");
    const bad = lines.filter((l) => l.includes("❌") && /liveaboard|Vessel|plan-core|\[F1[.\]]/i.test(l));
    eq(bad.map((l) => l.trim().slice(0, 140)), [], "❌ ของใบ");
    const other = lines.filter((l) => l.includes("❌")); if (other.length) INFO.push(`ST-5: ❌ อื่นของ fitness (ไม่ใช่ของใบ): ${other.length}`);
  });
  groupLine("ST");

  // ═══════════════ NS ไม่มีผลกับการขาย ═══════════════
  section("NS", "ไม่มีผลกับการขาย (ใบนี้ไม่สร้าง TripUnit จากเตียง)");
  await st("NS-1", "หลังสร้างเรือ+ผังเผยแพร่ 2 เวอร์ชัน+รอบที่ชี้เรือ: TripUnit ของร้าน A = 0 · ไม่มีแถว TripDeparture ใหม่นอกที่ชุดนี้แทรก · counter รอบเดิมไม่ขยับ", async () => {
    needFx();
    eq((await q(`SELECT 1 FROM "TripUnit" WHERE "tenantId" = $1`, [tA])).length, 0, "TripUnit");
    const deps = await q<{ id: string; sold: number; held: number; reserved: number; capacity: number }>(`SELECT id, sold, held, reserved, capacity FROM "TripDeparture" WHERE "tenantId" = $1`, [tA]);
    eq(deps.filter((d) => d.id !== depA).length, 0, "รอบที่ไม่ได้แทรกเอง");
    eq(deps.map((d) => [d.sold, d.held, d.reserved, d.capacity]), deps.length ? [[0, 0, 0, 20]] : [], "counter");
  });
  await st("NS-2", "ไม่มี trigger ใหม่บนตาราง Trip*/Sell* · ฟังก์ชันตัวกันไม่เขียนตารางอื่น (ไม่มี INSERT INTO/UPDATE …SET/DELETE FROM ในตัวฟังก์ชัน)", async () => {
    needDb();
    const tg = await q<{ tbl: string; fn: string }>(`SELECT c.relname AS tbl, p.proname AS fn FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_proc p ON p.oid = t.tgfoid WHERE NOT t.tgisinternal AND (c.relname LIKE 'Trip%' OR c.relname LIKE 'Sell%') AND p.proname LIKE 'vessel%'`);
    eq(tg, [], "trigger vessel_* บนตาราง trips");
    for (const n of [FN_PLAN, FN_VER, FN_TYPE]) {
      const s = (await q<{ s: string }>(`SELECT pg_get_functiondef(p.oid) AS s FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace WHERE ns.nspname = current_schema() AND proname = $1`, [n]))[0]?.s ?? "";
      if (!s) nb(n);
      ok(!/INSERT\s+INTO|DELETE\s+FROM|\bUPDATE\s+public\./i.test(s), `${n} เขียนตารางอื่น`);
    }
  });
  await st("NS-3", "ℹ️ scope: ไฟล์ต้องห้าม §8 ไม่ต่างจาก merge-base กับ session/trips (sellable.ts db.ts pdpa.ts capacity* pricing* booking* cancel-departure* departures* snapshot.ts products* import* agency/** defs/*.ts permissions.ts fitness.mts migration เก่า)", () => scopeInfo("NS-3", () => {
    const base = git(["merge-base", "HEAD", "session/trips"]).trim();
    if (!base) throw new Error("ไม่มี merge-base กับ session/trips");
    const paths = ["src/lib/core/sellable.ts", "src/lib/core/db.ts", "src/lib/platform/pdpa.ts", "src/lib/modules/agency", "src/lib/core/settings/defs", "src/lib/core/permissions.ts", "scripts/fitness.mts"];
    const ch = git(["diff", "--name-only", base, "--", ...paths]).split("\n").filter(Boolean);
    const tm = git(["diff", "--name-only", base, "--", TM]).split("\n").filter((f) => /\/(capacity|pricing|booking|cancel-departure|departures|products|import)[^/]*\.ts$|\/snapshot\.ts$/.test(f));
    const mig = git(["diff", "--name-only", "--diff-filter=MD", base, "--", "prisma/migrations"]).split("\n").filter(Boolean);
    const all = [...ch, ...tm, ...mig];
    if (all.length) throw new Error(all.join(", "));
  }));
  groupLine("NS");

  // ═══════════════ XH ช่องโหว่ที่ผู้เขียนข้อสอบพบ (มติรอบ 2 ข้อ 4 + รอบ 3: XH-1 XH-2 XH-3 XH-5 = ด่าน · XH-4 XH-6 = ข้อมูล) ═══════════════
  // ORACLE-EDIT L1.1 (รอบตรวจซ้ำ 9 ธ.ค.): XH-1 XH-2 XH-3 XH-5 ยกจาก proposal (ข้อมูล) เป็นข้อสอบเชิงพฤติกรรม (ด่าน) ตามมติผู้คุมรอบ 2 ข้อ 4 + รอบ 3
  //   เทียบด้วยรหัส 23001 + คำ VESSEL_ ในข้อความ ("23001V"/"23001!" ผ่าน codeX) ไม่ตรึงข้อความเต็ม · XH-5 ใบกำหนด VESSEL_PLAN_LOCKED ⇒ "23001!"
  section("XH", "ช่องโหว่ที่ผู้เขียนข้อสอบพบเพิ่ม — XH-1/2/3/5/7 ด่าน (มติรอบ 2–3) · XH-4/6 ข้อมูล");
  const GUARD = /^23001[V!]$/;
  await st("XH-1", "มติรอบ 3: vessel_cabin_type_guard BEFORE UPDATE — ย้าย VesselCabinType.vesselId ไปเรือลำอื่นทั้งที่เคบินอ้างอยู่ ⇒ 23001 + VESSEL_ (M ผูกเรือ A ที่ผัง v2 PUBLISHED อ้าง → QCA2 · S ร่วม (null) ที่ผัง PUBLISHED อ้าง → QCA2 · X ของ QCA2 ที่ร่างอ้าง → เรือ A) · คอลัมน์ตัวตน id/tenantId/unitId ของประเภทที่ถูกอ้าง ⇒ ปฏิเสธ · ตัวควบคุม: ประเภทที่ไม่ถูกอ้าง/ถูกอ้าง แก้ชื่อ/รหัสได้", async () => {
    const F = needFx(); if (!VA2) throw new AssertFail("ไม่มี QCA2");
    const r = await run([
      upd("VesselCabinType", `"vesselId" = '${VA2.vessel}'`, F.types.M), upd("VesselCabinType", `"vesselId" = '${VA2.vessel}'`, F.types.S), upd("VesselCabinType", `"vesselId" = '${F.vessel}'`, typeX),
      upd("VesselCabinType", `"tenantId" = '${tB}'`, F.types.M), upd("VesselCabinType", `"unitId" = '${uA2}'`, F.types.M), upd("VesselCabinType", `id = '${rid("x")}'`, F.types.M),
      upd("VesselCabinType", `name = '{"th":"ไม่ถูกอ้าง","en":"Unused"}'::jsonb, code = 'Z2'`, typeUnused), upd("VesselCabinType", `name = '{"th":"มาสเตอร์ใหม่","en":"Master"}'::jsonb, code = 'MM'`, F.types.M),
    ], codeX);
    expectX(r, [GUARD, GUARD, GUARD, /^23(001|503)/, /^23(001|503)/, /^23(001|503)/, "", ""], "รหัส");
  });
  await st("XH-7", "มติรอบ 3 (อ่านตรงตัว): UPDATE vesselId ของประเภทที่ผัง PUBLISHED อ้าง ⇒ ปฏิเสธ 23001 แม้ไม่ทำให้เคบินผิดเรือ (M ผูกเรือ A → null = ใช้ร่วม) · ตัวควบคุม: ประเภทที่ไม่มีเคบินอ้าง (Z ร่วม) ย้าย vesselId → เรือ A ได้", async () => {
    const F = needFx();
    const r = await run([upd("VesselCabinType", `"vesselId" = NULL`, F.types.M), upd("VesselCabinType", `"vesselId" = '${F.vessel}'`, typeUnused)], codeX);
    expectX(r, [GUARD, ""], "รหัส");
  });
  await st("XH-2", "basedOnVersionId ต้องเป็นเวอร์ชันของเรือเดียวกัน ⇒ 23001 + VESSEL_: แทรกร่างที่อ้างเวอร์ชันร้าน B · เรืออื่นร้านเดียวกัน (v2 ของเรือ A) · id ไม่มีจริง · แก้ร่างให้อ้างเรืออื่น · ตัวควบคุม: ไม่อ้าง (null) ผ่าน · ร่าง v3 เปลี่ยนไปอ้าง v1 ของเรือเดียวกัน ผ่าน", async () => {
    const F = needFx(); if (!VB) throw new AssertFail("ไม่มีเรือร้าน B");
    const vN = vesselRow(tA, uA, "QCX2"); const vid = String(vN.id); const verId = rid("ver");
    const r = await run([
      insStep("Vessel", vN),
      insStep("VesselDeckPlanVersion", versionRow(tA, uA, vid, 1, { basedOnVersionId: VB.v1.versionId })),
      insStep("VesselDeckPlanVersion", versionRow(tA, uA, vid, 1, { basedOnVersionId: F.v2.versionId })),
      insStep("VesselDeckPlanVersion", versionRow(tA, uA, vid, 1, { basedOnVersionId: rid("nope") })),
      insStep("VesselDeckPlanVersion", versionRow(tA, uA, vid, 1, { id: verId })),
      upd("VesselDeckPlanVersion", `"basedOnVersionId" = '${F.v2.versionId}'`, verId),
      upd("VesselDeckPlanVersion", `"basedOnVersionId" = '${F.v1.versionId}'`, F.v3.versionId),
    ], codeX);
    expectX(r, ["", VG, VG, VG, "", VG, ""], "รหัส");
  });
  await st("XH-3", "เผยแพร่ได้เมื่อ effectiveFrom หลังวันเริ่มใช้ของ PUBLISHED ล่าสุดของเรือ: v3 = 2026-12-01 (< v2 2027-01-01) ⇒ 23001 + VESSEL_ · วันเดียวกัน 2027-01-01 ⇒ ปฏิเสธ (unique 23505 หรือตัวกัน) · 2027-05-01 ผ่าน (ตัวควบคุม)", async () => {
    const F = needFx(); const v = F.v3;
    const r = await run([publishSql(v.versionId, "2026-12-01", v.n, v.nSell), publishSql(v.versionId, "2027-01-01", v.n, v.nSell), publishSql(v.versionId, "2027-05-01", v.n, v.nSell)], codeX);
    expectX(r, [VG, /^23(505@|001[V!])/, ""], "รหัส");
  });
  await proposal("XH-4", "ร้าน PENDING_DELETE ช่วง 30 วัน: ลบเตียงของผังเผยแพร่ได้ แล้ว cancelTenantDeletion คืนร้าน ⇒ ผังเผยแพร่เสีย berthCount ≠ จริง (ทางหนีไม่ผูกกับรอบ purge จริง)", async () => {
    const F = needFx();
    const c = await pool.connect();
    try { await c.query("BEGIN"); await c.query(`UPDATE "Tenant" SET status = 'PENDING_DELETE' WHERE id = $1`, [tA]); await c.query("SAVEPOINT s"); let code = ""; try { await c.query(`DELETE FROM "VesselBerth" WHERE id = $1`, [F.v2.berths["M2/2"].id]); } catch (e) { code = codeOf(e); } ok(rejected(code), "ลบได้ระหว่างรอลบร้าน"); }
    finally { try { await c.query("ROLLBACK"); } catch { /* */ } c.release(); }
  });
  await st("XH-5", "retiredAt ตั้งได้เฉพาะตอน PUBLISHED→RETIRED ⇒ อื่นทั้งหมด 23001 VESSEL_PLAN_LOCKED: PUBLISHED ตั้ง retiredAt (สถานะเดิม) · RETIRED เขียน retiredAt ใหม่ / ล้างเป็น NULL · ร่างตั้ง retiredAt · แทรกร่างพร้อม retiredAt · ตัวควบคุม: PUBLISHED→RETIRED + retiredAt ผ่าน", async () => {
    const F = needFx(); const vN = vesselRow(tA, uA, "QCX5");
    const r = await run([
      upd("VesselDeckPlanVersion", `"retiredAt" = now()`, F.v2.versionId), upd("VesselDeckPlanVersion", `"retiredAt" = now() + interval '1 day'`, F.v1.versionId),
      upd("VesselDeckPlanVersion", `"retiredAt" = NULL`, F.v1.versionId), upd("VesselDeckPlanVersion", `"retiredAt" = now()`, F.v3.versionId),
      insStep("Vessel", vN), insStep("VesselDeckPlanVersion", versionRow(tA, uA, String(vN.id), 1, { retiredAt: nowD() })),
      upd("VesselDeckPlanVersion", `status = 'RETIRED', "retiredAt" = now()`, F.v2.versionId),
    ]);
    eq(r, [LOCK, LOCK, LOCK, LOCK, "", LOCK, ""], "รหัส");
  });
  await proposal("XH-6", "Vessel.resourceId ชี้ TripResource ของร้าน/หน่วยอื่น หรือไม่ใช่ BOAT/active=false ได้ (ฐานไม่ตรวจ · m5 ให้ L1.2)", async () => {
    needFx(); const r = await run([insStep("Vessel", vesselRow(tA, uA, "QCX6", { resourceId: `res-of-other-${hex(2)}` }))]); ok(rejected(r[0]), "ผูกทรัพยากรหลวมได้");
  });
  groupLine("XH");

  // ═══════════════ XE ช่องโหว่ที่ผู้เขียนข้อสอบรอบตรวจซ้ำลองเพิ่ม (ORACLE-EDIT L1.1 · 9 ธ.ค.) ═══════════════
  section("XE", "รอบตรวจซ้ำ: คอลัมน์นอก allow-list ทีละคอลัมน์ · ย้ายแถวลูก · ลบเวอร์ชันที่มีรอบอ้าง · เผยแพร่ซ้อน · ตัวตนของ profile/ประเภท · ทางหนี GUC · TRUNCATE");
  await st("XE-1", "แก้ทีละคอลัมน์ (อ่านคอลัมน์จริงจากแคตตาล็อก) บนแถวของ v2 PUBLISHED และ v1 RETIRED: ดาดฟ้า/เคบิน/เตียง/เวอร์ชัน — allow-list ผ่าน · อื่นทั้งหมด (รวมคอลัมน์ที่เพิ่มในอนาคต) ⇒ 23001 VESSEL_PLAN_LOCKED (สถานะ/retiredAt ของเวอร์ชันอยู่ใน GD-14/XH-5)", async () => {
    const F = needFx();
    const ALLOW: Record<string, string[]> = { VesselDeck: ["name", "sortOrder", "canvas", "areas", "backgroundFileId", "updatedAt"], VesselCabin: ["code", "layout", "sortOrder", "updatedAt"], VesselBerth: ["code", "sortOrder", "updatedAt"], VesselDeckPlanVersion: ["note", "updatedAt"] };
    const SKIP: Record<string, string[]> = { VesselDeckPlanVersion: ["status", "retiredAt"] };
    const targets: [string, string, string][] = [
      ["VesselDeck", F.v2.decks[1], "v2"], ["VesselCabin", F.v2.cabins.D1.id, "v2"], ["VesselBerth", F.v2.berths["D1/1"].id, "v2"], ["VesselDeckPlanVersion", F.v2.versionId, "v2"],
      ["VesselDeck", F.v1.decks[0], "v1"], ["VesselCabin", F.v1.cabins.X1.id, "v1"], ["VesselBerth", F.v1.berths["X1/ล่าง"].id, "v1"], ["VesselDeckPlanVersion", F.v1.versionId, "v1"],
    ];
    const steps: Step[] = [], exp: string[] = [], lbl: string[] = [];
    for (const [t, id, tag] of targets) for (const c of await cols(t)) {
      if ((SKIP[t] ?? []).includes(c.column_name)) continue;
      const n = `"${c.column_name}"`, ty = c.data_type;
      const v = ty === "text" ? `COALESCE(${n}, '') || 'q'` : ty === "integer" || ty === "numeric" ? `COALESCE(${n}, 0) + 1` : ty === "jsonb" ? `'{"qcSweep":1}'::jsonb`
        : ty === "boolean" ? `NOT COALESCE(${n}, false)` : ty.startsWith("timestamp") ? `COALESCE(${n}, now()) + interval '1 second'` : ty === "date" ? `COALESCE(${n}, DATE '2027-01-01') + 1`
        : ty === "ARRAY" ? `array_append(COALESCE(${n}, '{}'), 'q')` : null;
      if (v === null) throw new AssertFail(`ไม่รู้จักชนิด ${t}.${c.column_name} (${ty})`);
      steps.push(upd(t, `${n} = ${v}`, id)); exp.push((ALLOW[t] ?? []).includes(c.column_name) ? "" : LOCK); lbl.push(`${tag}:${t}.${c.column_name}`);
    }
    ok(steps.length >= 60, `คอลัมน์น้อยผิดปกติ (${steps.length})`);
    const r = await run(steps);
    eq(lbl.map((l, i) => (r[i] === exp[i] ? "" : `${l} ได้ ${r[i] || "ผ่าน"} ต้อง ${exp[i] || "ผ่าน"}`)).filter(Boolean), [], "คอลัมน์ที่ผลไม่ตรง");
  });
  await st("XE-2", "ย้ายแถวลูกจากร่างเข้าเวอร์ชันที่เผยแพร่ด้วย versionId (ดาดฟ้า/เคบิน/เตียงของ v3 → v2 · ดาดฟ้าร่างของ QCA2 → v2 เรือ A) และย้าย tenantId/vesselId ของแถวลูกในร่าง ⇒ 23001 VESSEL_PLAN_LOCKED · v2 ยัง 3 ดาดฟ้า 10 เคบิน 20 เตียง", async () => {
    const F = needFx(); const v2 = F.v2.versionId, v3 = F.v3; if (!VA2) throw new AssertFail("ไม่มี QCA2");
    eq(await run([
      upd("VesselDeck", `"versionId" = '${v2}'`, v3.decks[0]), upd("VesselCabin", `"versionId" = '${v2}'`, v3.cabins.S6.id), upd("VesselBerth", `"versionId" = '${v2}'`, v3.berths["S6/ล่าง"].id),
      upd("VesselDeck", `"versionId" = '${v2}'`, VA2.v1.decks[0]),
      upd("VesselDeck", `"tenantId" = '${tB}', "unitId" = '${uB}'`, v3.decks[2]), upd("VesselCabin", `"vesselId" = '${VA2.vessel}'`, v3.cabins.S6.id), upd("VesselBerth", `"tenantId" = '${tB}', "unitId" = '${uB}'`, v3.berths["S6/บน"].id),
    ]), Array(7).fill(LOCK), "รหัส");
    const n = (await q<{ d: number; c: number; b: number }>(`SELECT (SELECT count(*)::int FROM "VesselDeck" WHERE "versionId" = $1) AS d, (SELECT count(*)::int FROM "VesselCabin" WHERE "versionId" = $1) AS c, (SELECT count(*)::int FROM "VesselBerth" WHERE "versionId" = $1) AS b`, [v2]))[0];
    eq([n?.d, n?.c, n?.b], [3, 10, 20], "v2");
  });
  await st("XE-3", "ลบเวอร์ชัน PUBLISHED (v2) และ RETIRED (v1) ที่มีรอบทริปอ้าง (TripDeparture.deckPlanVersionId · id หลวม) ⇒ 23001 VESSEL_PLAN_LOCKED (ร้าน ACTIVE · ไม่มีทางหนี)", async () => {
    const F = needFx();
    eq(await run([insStep("TripDeparture", depRow(tA, uA, { vesselId: F.vessel, deckPlanVersionId: F.v2.versionId })), insStep("TripDeparture", depRow(tA, uA, { vesselId: F.vessel, deckPlanVersionId: F.v1.versionId })),
      del("VesselDeckPlanVersion", F.v2.versionId), del("VesselDeckPlanVersion", F.v1.versionId)]), ["", "", LOCK, LOCK], "รหัส");
  });
  await st("XE-4", "เผยแพร่ซ้อน 2 ธุรกรรม (ร่างเดียวกัน · จำนวนถูก): A เผยแพร่ค้าง tx ∥ B เผยแพร่ ⇒ B รอล็อก แล้วล้ม 23001 VESSEL_PLAN_LOCKED (หรือเป็น no-op) · สุดท้าย PUBLISHED ครั้งเดียว จำนวนตรง", async () => {
    needFx();
    const made = await mkVesselWithVersion(pool, tA, uA, "QCXP", SMALL_SPEC(), FA?.types ?? {});
    const vr = { vessel: made.vessel, v1: made.v1 };
    const pub = publishSql(vr.v1.versionId, "2027-03-01", vr.v1.n, vr.v1.nSell);
    const a = new pg.Client({ connectionString: process.env.DATABASE_URL }), b = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await a.connect(); await b.connect();
    let aCode = "", bCode = "", waited = false;
    try {
      for (const c of [a, b]) { await c.query("SET lock_timeout = '20s'"); await c.query("SET statement_timeout = '40s'"); await c.query("BEGIN"); }
      try { await a.query(pub); } catch (e) { aCode = codeOf(e); }
      const pid = Number((await b.query("SELECT pg_backend_pid() AS p")).rows[0]?.p);
      let done = false;
      const pB = b.query(pub).then(() => { done = true; return ""; }, (e) => { done = true; return codeOf(e); });
      await sleep(700);
      waited = !done && (await q<{ w: string | null }>(`SELECT wait_event_type AS w FROM pg_stat_activity WHERE pid = $1`, [pid]))[0]?.w === "Lock";
      if (aCode) await a.query("ROLLBACK"); else await a.query("COMMIT");
      bCode = await pB;
      if (bCode) await b.query("ROLLBACK"); else await b.query("COMMIT");
    } finally { await a.end().catch(() => undefined); await b.end().catch(() => undefined); }
    INFO.push(`XE-4: B รอล็อก=${waited} · B=${bCode || "ผ่าน(no-op)"}`);
    eq(aCode, "", "A เผยแพร่");
    ok(waited, "B ไม่รอล็อกแถวเวอร์ชัน");
    ok(bCode === LOCK || bCode === "", `B ได้ ${bCode}`);
    const s1 = await verState(vr.v1.versionId);
    ok(s1?.status === "PUBLISHED" && invariantOk(s1), `สถานะ ${fmt(s1)}`);
  });
  await st("XE-5", "profile ที่เคบินของ v2 PUBLISHED อ้าง: ย้าย vesselId / เปลี่ยน cabinKey / ย้าย tenantId+unitId ⇒ ปฏิเสธ (FK ผสม ON UPDATE NO ACTION) · แก้หน้าตาผ่าน (ตัวควบคุม GD-19)", async () => {
    const F = needFx(); if (!VA2) throw new AssertFail("ไม่มี QCA2");
    const pid = (await q<{ id: string }>(`SELECT id FROM "VesselCabinProfile" WHERE "vesselId" = $1 AND "cabinKey" = $2`, [F.vessel, F.v2.cabins.D1.cabinKey]))[0]?.id ?? "";
    ok(pid, "ไม่พบ profile D1");
    expectCodes(await run([upd("VesselCabinProfile", `"vesselId" = '${VA2.vessel}'`, pid), upd("VesselCabinProfile", `"cabinKey" = '${rid("ck")}'`, pid), upd("VesselCabinProfile", `"tenantId" = '${tB}', "unitId" = '${uB}'`, pid), upd("VesselCabinProfile", `ensuite = false`, pid)]),
      [REJ, REJ, REJ, ""], "รหัส");
  });
  await st("XE-6", "ประเภทที่ไม่มีเคบินอ้าง (Z ร่วม · ราคา/อัตราเอเจนซี่อ้าง id หลวม): ย้ายร้าน (tenantId+unitId → ร้าน B) · ย้ายหน่วย (unitId → uA2) · เปลี่ยน id ⇒ ปฏิเสธ (มติรอบ 3: คอลัมน์ตัวตนที่ทำให้ประเภทย้ายร้าน — FK MATCH SIMPLE ข้ามเมื่อ vesselId null ⇒ ต้องเป็นตัวกัน)", async () => {
    needFx();
    expectCodes(await run([upd("VesselCabinType", `"tenantId" = '${tB}', "unitId" = '${uB}'`, typeUnused), upd("VesselCabinType", `"unitId" = '${uA2}'`, typeUnused), upd("VesselCabinType", `id = '${rid("x")}'`, typeUnused)]),
      [REJ, REJ, REJ], "รหัส");
  });
  await st("XE-7", "ทางหนี shark.ledger_purge ไม่มีทางเปิดจากธุรกรรมปกติของ service: src/** ไม่อ้าง ledger_purge · ทุกไฟล์ใน src/ scripts/ prisma/ ตั้งค่าแบบ SET LOCAL เท่านั้น (ไม่มีระดับ session / set_config(…, false)) · pg_db_role_setting ไม่มีค่า · การเชื่อมต่อใหม่ (pg และ prisma ของ core/db) ค่าไม่ใช่ 'on'", async () => {
    needDb();
    const walk = (dir: string): string[] => (existsSync(join(ROOT, dir)) ? readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? (e.name === "node_modules" ? [] : walk(`${dir}/${e.name}`)) : /\.(ts|tsx|mts|mjs|js|cjs|sql)$/.test(e.name) ? [`${dir}/${e.name}`] : [])) : []);
    const self = "scripts/qc-trips-l1.1.mts";
    eq(walk("src").filter((f) => /ledger_purge/.test(read(f))), [], "src/** อ้าง ledger_purge");
    const SESSION_SET = /\bSET\s+(?!LOCAL\b)(?:SESSION\s+)?shark\.ledger_purge/i, CFG_SESSION = /set_config\(\s*'shark\.ledger_purge'\s*,[^,)]*,\s*false\s*\)/i;
    eq(["src", "scripts", "prisma"].flatMap(walk).filter((f) => f !== self).filter((f) => { const x = read(f); return SESSION_SET.test(x) || CFG_SESSION.test(x); }), [], "ตั้งค่าระดับ session");
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM pg_db_role_setting WHERE array_to_string(setconfig, ',') ILIKE '%ledger_purge%'`))[0]?.n, 0, "pg_db_role_setting");
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
    let fresh: string | null = null;
    try { fresh = (await c.query<{ v: string | null }>(`SELECT current_setting('shark.ledger_purge', true) AS v`)).rows[0]?.v ?? null; } finally { await c.end().catch(() => undefined); }
    ok(fresh !== "on", `การเชื่อมต่อใหม่ (pg) = ${fresh}`);
    const pr = prismaC(); const qr = pr.$queryRawUnsafe as AnyFn | undefined; ok(typeof qr === "function", "prisma ไม่มี $queryRawUnsafe");
    const viaPrisma = asArr(await (qr as AnyFn).call(pr, `SELECT current_setting('shark.ledger_purge', true) AS v`))[0]?.v ?? null;
    ok(viaPrisma !== "on", `prisma ของ core/db = ${String(viaPrisma)}`);
    const role = (await q<{ u: string; su: boolean }>(`SELECT current_user AS u, rolsuper AS su FROM pg_roles WHERE rolname = current_user`))[0];
    INFO.push(`XE-7: role ${role?.u} superuser=${role?.su} ตั้ง SET LOCAL shark.ledger_purge ได้เอง (GUC แบบ placeholder ไม่มีสิทธิ์กำกับ) — กันได้ด้วยวินัยโค้ดเท่านั้น`);
  });
  await proposal("XE-8", "TRUNCATE บนตารางผังไม่ถูกตัวกัน (ใบ §3.4 ยอมโดยตั้งใจ) — รายงานว่า role ของแอปมีสิทธิ์ TRUNCATE ไหม (ลองใน tx ROLLBACK · lock_timeout 5s)", async () => {
    needDb();
    const priv = (await q<{ p: boolean }>(`SELECT has_table_privilege(current_user, '"VesselBerth"', 'TRUNCATE') AS p`))[0]?.p;
    const c = await pool.connect(); let code = "";
    try { await c.query("BEGIN"); await c.query("SET LOCAL lock_timeout = '5s'"); try { await c.query(`TRUNCATE "VesselBerth"`); } catch (e) { code = codeOf(e); } }
    finally { try { await c.query("ROLLBACK"); } catch { /* */ } c.release(); }
    ok(rejected(code), `role มีสิทธิ์ TRUNCATE=${priv} · TRUNCATE "VesselBerth" ผ่าน (rollback แล้ว)`);
  });
  groupLine("XE");

  // ═══════════════ Z ปิดท้าย ═══════════════
  section("Z", "ค่าคงที่ปิดท้าย + ลบร้านชั่วคราว");
  await st("Z-1", "[net] ทั้งชุดไม่มีการยิงเครือข่ายออก (กับดักว่าง)", () => { eq(NET, [], "การยิงที่กับดักจด"); });
  await st("Z-2", "[db] ทุกเวอร์ชันที่ไม่ใช่ร่างของร้านชั่วคราว: berthCount/sellableBerthCount = จำนวนเตียงจริง (ไม่มีเตียงผี)", async () => {
    if (!DBOK) nb("ตาราง Vessel*");
    const bad = await q<{ id: string }>(`SELECT v.id FROM "VesselDeckPlanVersion" v WHERE v."tenantId" = ANY($1::text[]) AND v.status <> 'DRAFT' AND (v."berthCount" IS DISTINCT FROM (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = v.id) OR v."sellableBerthCount" IS DISTINCT FROM (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = v.id AND b.sellable))`, [tenantIds]);
    eq(bad.length, 0, "เวอร์ชันที่จำนวนไม่ตรง");
  });
  await st("Z-3", "[db] ลบร้านชั่วคราว (ทางหนี GUC) ⇒ ไม่เหลือร้าน/แถวผัง", async () => {
    const how = await cleanupPlans(tenantIds); await cleanupTenants(tenantIds); await cleanupUsers();
    eq((await q(`SELECT 1 FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).length, 0, "ร้านค้าง");
    if (DBOK) { for (const t of TABLES) eq((await q(`SELECT 1 FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tenantIds])).length, 0, `${t} ค้าง`); ok(how === "GUC" || how === "", `ล้างผังได้ด้วยทางสำรอง ${how} (ทางหนี GUC ไม่ทำงาน)`); }
    tenantIds.length = 0;
  });
  groupLine("Z");

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : 0;
} catch (e) {
  record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { if (tenantIds.length) await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ ลบร้านชั่วคราว: ${errMsg(e)}`); }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
if (INFO.length) console.log(`\nข้อมูล:\n${INFO.map((x) => `  · ${x}`).join("\n")}`);
console.log(`\n===== QC TRIPS L1.1 · migration liveaboard + ตัวกันในฐาน + plan-core =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
