// QC — TRIPS L1.2 รอบ a1 · บริการเรือ Liveaboard ส่วนแรก: เรือ · ประเภทเคบิน · หน้าตาเคบิน · ร่างผัง/แม่แบบ/บันทึกร่าง/ทิ้งร่าง
//   · เผยแพร่เมื่อไม่มีรอบให้ย้าย (มีรอบ ⇒ REPOINT_NOT_READY) · migration 20270211000000_liveaboard_l12 (3 คอลัมน์) · สิทธิ์ 2 ตัว · event trips.deckplan.published
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนมีโค้ด) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// ที่มา: ledger/trips-briefs/L1.2.md (ร่าง 1 + "มติผู้คุม รอบ 1") · ledger/trips-briefs/reviews/L1.2-brief-review.md (มติรับทั้งหมด — รายงาน + มติชนะเนื้อใบ)
//   ครอบเฉพาะ a1: MJ-3 MJ-4 MJ-9 · MN-1 MN-7 MN-8 MN-9 MN-10 MN-11 MN-12 · "สิ่งที่ผู้เขียนข้อสอบต้องครอบเพิ่ม" ข้อ 4 (เผยแพร่∥เผยแพร่ · เผยแพร่∥ทิ้งร่าง) 5 10 13 14
// กลุ่ม: PC ตัวควบคุม · P0 ของเดิมไม่เปลี่ยน · MG migration · G ด่าน/สิทธิ์ · V เรือ · C ประเภท/โปรไฟล์ · D ร่าง · P เผยแพร่ (ไม่มีรอบ)
//        M รหัสผิดพลาดจากฐาน (ตัวแปลงใน deckplan-core) · X แข่ง 2 ธุรกรรมที่รอล็อกจริง · T แยกร้าน/หน่วย · E sweep · Z ปิดท้าย
// รอบตรวจซ้ำ (หลังโค้ด 181e72e97 · มติผู้คุม รอบ 3): TP applyTemplate MN-12 · AC การตัดสินใจของผู้สร้างที่รับแล้ว · K กุญแจเตียง/เคบินหลายรอบบันทึก · W เขียนผิดเป้า/ล้มกลางธุรกรรม/คีย์ข้ามชนิด
//        PB วันนี้ตามเขตเวลาหน่วย + นิยามรอบ · S สิทธิ์เพิ่ม · Y แข่ง (ผูก BOAT · แม่แบบ) + คัดลอกเรือที่มีร่าง · L ผลไม่มีข้อความดิบ/tenantId
// ORACLE-EDIT มติผู้คุม รอบ 3 (ผู้เขียนข้อสอบ · 9 ธ.ค. 2569 · หลังโค้ด 7b6bb9801): พลิกข้อมูล→ด่าน AC-4 (ARCHIVED มีร่าง) · AC-5 (discardDraft บน ARCHIVED ok) · Y-3 (fromVersionId ร่าง ⇒ INVALID_INPUT · ไม่มีเวอร์ชันเผยแพร่ ⇒ เรือ+ประเภท+ร่างว่าง)
//        · PB-4 (NO_SELLABLE_BERTH ผังว่าง + ทุกเตียงขายไม่ได้) · +กลุ่ม R 7 ข้อ (ข้อ 4 mapDbError/lengthM/รหัสประเภทซ้ำ · ข้อ 5 §6 (ข) (จ) ARCHIVED∥saveDraft ด้วยตัวหยุดกลางธุรกรรม PAUSE)
//        ตัวฉีดข้อผิดกลางธุรกรรม (TP-5 W-4) ห่อ pg.Client.prototype.query ในโพรเซสชุดตรวจเท่านั้น (ไม่แตะ schema/trigger ของฐาน)
// ของที่ยังไม่มี ⇒ "ยังไม่สร้าง" (NOTBUILT) — เมื่อเริ่มสร้างแล้ว (มี vessel.ts / deckplan.ts / deckplan-core.ts / โฟลเดอร์ migration l12) ของที่ขาด = FAIL
// 🔴 MJ-9: ไม่เผยแพร่/ไม่เขียนบนเรือ seed ร่วม (MV-AE · ร้าน tripsqc-tenant-dive) — ทุกอย่างทำบนร้าน/เรือชั่วคราว slug `trips-l12a1-*` (ลบใน finally ด้วยทางหนี GUC)
//    ท้ายชุด (Z-2) ยืนยัน MV-AE v3 ยังเป็นร่าง + ลายนิ้วมือแถว Vessel* ของร้าน seed ไม่เปลี่ยนตั้งแต่ต้นชุด
// 🔴 ไม่ยิงเครือข่ายออก (กับดัก fetch/dns) · ไม่อ่าน .env (loadTripsQcEnv ผ่าน qc-trips.sh) · ไม่แตะ _prisma_migrations
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.2a1.mts
//
// ═══════════════ สัญญาชื่อ (ใบ §2 + มติ · OC-n = ใบไม่กำหนด ผู้เขียนข้อสอบตั้ง) ═══════════════
// SN-1 ไฟล์/โมดูล: src/lib/modules/trips/liveaboard/vessel.ts · deckplan.ts · deckplan-core.ts (บริสุทธิ์ · ไม่ import ฐาน)
// SN-2 รูปฟังก์ชันบริการ: fn(ctx: {tenantId, actorUserId}, input: unknown, opts?: {now?}) → {ok:true,…} | {ok:false, code, message?, details?} · ไม่ throw ผลพลาดธุรกิจ
//      zod .strict() ก่อนด่าน ⇒ คีย์เกิน = INVALID_INPUT · ด่าน: หน่วยร้านอื่น/เข้าไม่ได้ ⇒ NOT_FOUND · ไม่ใช่ TRIPS ⇒ UNIT_NOT_TRIPS · สิทธิ์ ⇒ FORBIDDEN · แถวของหน่วยอื่น ⇒ NOT_FOUND
// SN-3 vessel.ts: listVessels{unitId, includeArchived?} ⇒ {items[{id code name status maxGuests …}]} · getVessel{unitId, vesselId} ⇒ {…, versions[]}
//      createVessel{unitId code name{th,en} maxGuests licenceCapacity? grossTonnage? lengthM? homePort? photoFileIds[] resource:{mode:"LINK",resourceId}|{mode:"NEW"}|{mode:"NONE"}} ⇒ {id, draftVersionId}
//      updateVessel{unitId vesselId expectedUpdatedAt + ฟิลด์ข้างบน ยกเว้น code (OQ11 · ส่ง code = INVALID_INPUT)} ⇒ {id, updatedAt}
//      setVesselStatus{unitId vesselId status(ACTIVE|ARCHIVED) expectedUpdatedAt} ⇒ {id, status} · copyVessel{unitId sourceVesselId fromVersionId? code name} ⇒ {id, draftVersionId}
//      listCabinTypes{unitId vesselId?} ⇒ {items[]} · createCabinType{unitId vesselId(null=ใช้ร่วม) code name description? basePriceMinor? currency? photoFileIds[] sortOrder} ⇒ {id}
//      updateCabinType{unitId cabinTypeId expectedUpdatedAt + ฟิลด์} (OC-1 ชื่อคีย์ cabinTypeId) · setCabinTypeStatus{unitId cabinTypeId status expectedUpdatedAt} · ไม่มีฟังก์ชันลบประเภท
//      updateCabinProfile{unitId vesselId cabinKey photoFileIds features ensuite internalNote expectedUpdatedAt} (expectedUpdatedAt = ของแถว VesselCabinProfile)
// SN-4 deckplan.ts: loadDeckPlanVM{unitId vesselId versionId?} · openDraft{unitId vesselId fromVersionId?} ⇒ {versionId, revision, created}
//      saveDraft{unitId versionId expectedRevision idempotencyKey plan{decks[],cabins[],berths[]} effectiveFrom? note?} ⇒ {revision, issues, replayed}
//      applyTemplate{unitId versionId expectedRevision idempotencyKey template(6|8|10|12) cabinTypeId} · discardDraft{unitId versionId expectedRevision}
//      publishVersion{unitId versionId expectedRevision idempotencyKey effectiveFrom("YYYY-MM-DD") impactToken? pin[{departureId}]} ⇒ {versionId, version, effectiveFrom, repointed, pinned, replayed}
// SN-5 OC-2 รูปผังที่ส่งให้ saveDraft (แถวแบนแบบตาราง · อ้างแถวในผังด้วย id ของแถวเดิมหรือ tempId ของแถวใหม่):
//      decks[{ id | tempId, name{th,en}, sortOrder, canvas, areas, backgroundFileId? }]
//      cabins[{ id + cabinKey (แถวเดิม) | tempId (แถวใหม่ · เซิร์ฟเวอร์ออก cabinKey), deckId(=id|tempId ของดาดฟ้า), code, cabinTypeId, bedType, sellPerBerth, sortOrder, layout }]
//      berths[{ id + berthKey + sortKey (แถวเดิม) | tempId (แถวใหม่ · เซิร์ฟเวอร์ออก berthKey + sortKey=berthSortKey), cabinId(=id|tempId ของเคบิน), code, sortOrder, bedKind, sellable }]
//      ข้อผิดที่บล็อกการบันทึก ⇒ {ok:false, code:"PLAN_INVALID", details:{issues[{code,…}]}} · ข้อผิดที่ยอมบันทึก ⇒ ok + issues[] (รหัส plan-core)
// SN-6 รหัส (ใบ §2.3 รหัสรวม): INVALID_INPUT NOT_FOUND UNIT_NOT_TRIPS FORBIDDEN STALE IDEMPOTENCY_MISMATCH BUSY DUPLICATE_CODE PLAN_INVALID PLAN_LOCKED NOT_DRAFT
//      DRAFT_NOT_EMPTY EFFECTIVE_IN_PAST EFFECTIVE_NOT_AFTER REPOINT_NOT_READY VESSEL_IN_USE VESSEL_ARCHIVED OVER_MAX_GUESTS RESOURCE_INVALID RESOURCE_TAKEN FILE_INVALID
//      CABIN_TYPE_IN_USE CABIN_TYPE_OTHER_VESSEL IN_USE  (⚠️ คีย์เดิมเนื้อใหม่ = IDEMPOTENCY_MISMATCH ตามใบ §2.3/§6 — ไม่ใช่ "IDEMPOTENCY_CONFLICT")
// SN-7 OC-3 ตัวแปลงข้อผิดฐาน (deckplan-core.ts · บริสุทธิ์): mapDbError(e: unknown): string | null — รับ error ตามที่ Prisma (driver adapter) โยน
//      VESSEL_PLAN_LOCKED⇒PLAN_LOCKED · VESSEL_PLAN_COUNT_MISMATCH⇒STALE · VESSEL_PLAN_EFFECTIVE_NOT_AFTER⇒EFFECTIVE_NOT_AFTER · VESSEL_CABIN_TYPE_IN_USE⇒CABIN_TYPE_IN_USE
//      VESSEL_CABIN_TYPE_OTHER_VESSEL⇒CABIN_TYPE_OTHER_VESSEL · VESSEL_PLAN_BASE_OTHER_VESSEL/VESSEL_PLAN_PUBLISH_ISOLATION/VESSEL_CABIN_TYPE_LOCKED/VESSEL_CABIN_TYPE_NO_DELETE ⇒ null (บั๊ก ⇒ throw)
//      23001 ของ FK RESTRICT (แยกด้วยชื่อ constraint · MN-9) ⇒ IN_USE · 23503 ⇒ NOT_FOUND · 23505 ตามชื่อ index: Vessel_unitId_code_key/VesselCabinType_unitId_vesselId_code_key ⇒ DUPLICATE_CODE
//      VesselDeckPlanVersion_vesselId_draft_key ⇒ "DRAFT_EXISTS" (OC · บริการคืนร่างเดิม) · …_effectiveFrom_published_key ⇒ EFFECTIVE_NOT_AFTER · Vessel_resourceId_key ⇒ RESOURCE_TAKEN
// SN-8 สิทธิ์: trips.vessel.edit · trips.vessel.publish · ดู = vessel.edit ∨ vessel.publish ∨ trips.product.view ∨ trips.departure.view (OQ8) · NEW ทรัพยากร + trips.resource.edit
// SN-9 migration 20270211000000_liveaboard_l12/{migration.sql,down.sql}: VesselDeckPlanVersion + revision integer NOT NULL DEFAULT 0 · lastIdemKey text NULL · lastIdemHash text NULL
//      ไม่แตะตาราง/ฟังก์ชันอื่น · หลังเผยแพร่ 3 คอลัมน์ถูกตัวกันเดิมแช่แข็ง (MJ-4 ⇒ 23001 VESSEL_PLAN_LOCKED)
// SN-10 event: outbox type "trips.deckplan.published" payload ⊆ {vesselId, versionId, effectiveFrom, unitId} (3 ตัวแรกบังคับ · MN-15) · ลง AUTOMATION_EVENTS + WEBHOOK_EVENTS + consumers
//       audit "trips.deckplan.publish" ในธุรกรรมเดียวกัน · OC-4 คำเตือน W28 ของ updateVessel = ok:true และผลมีคำ "W28" (ที่ใดก็ได้ในผล)
// SN-11 แม่แบบ (OQ5): 1 ดาดฟ้า · N เคบิน TWIN_OR_DOUBLE รหัส C1…CN · เตียง SINGLE ×2 ขายได้ · sellPerBerth=false · ประเภทเดียวตาม cabinTypeId · ผลผ่าน validatePlan ไม่มี ERROR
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

const LABEL = "qc-trips-l1.2a1";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;

// ═══════════════ harness (แบบ qc-trips-l1.1) ═══════════════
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
const rid = (p: string) => `l12qc${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-l12a1-";
const EMAIL_PREFIX = "trips-l12a1-";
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
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.replace(/-\d+$/, "") === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length} · ยังไม่สร้าง ${m.filter((c) => c.res === "NOTBUILT").length}`); };
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const git = (args: string[]) => { try { return execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } };
const ymd = (d: Date) => d.toISOString().slice(0, 10);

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

// ═══════════════ สเปก ═══════════════
const TM = "src/lib/modules/trips/";
const F_VES = `${TM}liveaboard/vessel.ts`, F_DPL = `${TM}liveaboard/deckplan.ts`, F_DCORE = `${TM}liveaboard/deckplan-core.ts`, F_CORE = `${TM}liveaboard/plan-core.ts`;
const F_PRISMA = "prisma/schema/liveaboard.prisma";
const MIG_NAME = "20270211000000_liveaboard_l12";
const MIG_DIR = `prisma/migrations/${MIG_NAME}`;
const BASE_LAST_MIG = "20270210010000_liveaboard_b";
const NEW_COLS: [string, string, boolean][] = [["revision", "integer", false], ["lastIdemKey", "text", true], ["lastIdemHash", "text", true]];
const TABLES = ["Vessel", "VesselCabinType", "VesselDeckPlanVersion", "VesselDeck", "VesselCabinProfile", "VesselCabin", "VesselBerth"] as const;
const DEL_ORDER = ["VesselBerth", "VesselCabin", "VesselDeck", "VesselDeckPlanVersion", "VesselCabinProfile", "VesselCabinType", "Vessel"] as const;
const FN_PLAN = "vessel_plan_guard", FN_VER = "vessel_plan_version_guard", FN_TYPE = "vessel_cabin_type_guard";
const PERM_EDIT = "trips.vessel.edit", PERM_PUB = "trips.vessel.publish";
const EVENT = "trips.deckplan.published", AUDIT_PUB = "trips.deckplan.publish";
const NEIGHBOURS = ["qc-trips-l1.1", "qc-trips-t0.3", "qc-trips-a1.1"];
const SEED_TENANT = "tripsqc-tenant-dive", SEED_VESSEL = "tripsqc-vessel-andaman", SEED_V2 = "tripsqc-deckplan-v2", SEED_V3 = "tripsqc-deckplan-v3";
const LOCK = "23001!";
const DRIFT_TRIPS = ["TripDeparture_productId_optionId_startsAt_key", "TripPrice_dims_key", "TripLinkStat_unitId_day_channel_linkId_key"];
const pad = (n: number, w: number) => String(n).padStart(w, "0");
const sk = (d: number, c: number, b: number) => `${pad(d, 3)}|${pad(c, 4)}|${pad(b, 2)}`;
type CabinSpec = { code: string; deck: number; type: string; bedType: string; sell: boolean; berths: [string, string][] };
const BUNK: [string, string][] = [["ล่าง", "BUNK_LOWER"], ["บน", "BUNK_UPPER"]];
const DBL: [string, string][] = [["1", "DOUBLE_HALF"], ["2", "DOUBLE_HALF"]];
const TWN: [string, string][] = [["1", "SINGLE"], ["2", "SINGLE"]];
const cM = (code: string): CabinSpec => ({ code, deck: 0, type: "M", bedType: "DOUBLE", sell: false, berths: DBL });
const cD = (code: string, deck: number): CabinSpec => ({ code, deck, type: "D", bedType: "TWIN_OR_DOUBLE", sell: false, berths: TWN });
const cS = (code: string): CabinSpec => ({ code, deck: 2, type: "S", bedType: "BUNK", sell: true, berths: BUNK });
/** สำเนาโครง MV-AE (ภาพ 08/09) บนร้านชั่วคราว — v2 20 เตียง · v3 24 เตียง (MJ-9: ห้ามเผยแพร่บน MV-AE จริง) */
const V2_SPEC: CabinSpec[] = [cM("M1"), cM("M2"), cD("D1", 1), cD("D2", 1), cS("S1"), cS("S2"), cD("D3", 2), cS("S3"), cS("S4"), cD("D4", 2)];
const V3_SPEC: CabinSpec[] = [...V2_SPEC, cS("S5"), cS("S6")];
const SMALL = (type = "S"): CabinSpec[] => [{ code: "X1", deck: 0, type, bedType: "BUNK", sell: true, berths: BUNK }];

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
type FkRow = { name: string; src: string; dst: string };
const fks = () => q<FkRow>(`SELECT c.conname AS name, s.relname AS src, d.relname AS dst FROM pg_constraint c JOIN pg_class s ON s.oid = c.conrelid JOIN pg_class d ON d.oid = c.confrelid JOIN pg_namespace n ON n.oid = s.relnamespace
    WHERE c.contype = 'f' AND n.nspname = current_schema() AND s.relname = ANY($1::text[])`, [[...TABLES]]);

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
/** "23001!" = VESSEL_PLAN_LOCKED · "23001V" = ข้อความ VESSEL_* อื่น · "<รหัส>@<constraint>" = ข้อจำกัดของ PG · "0ROWS" */
const codeX = (e: unknown): string => {
  if (e instanceof ZeroRows) return "0ROWS";
  const c = pgCode(e); if (!c) return `ERR(${errMsg(e).slice(0, 60)})`;
  const m = errMsg(e);
  if (/VESSEL_PLAN_LOCKED/.test(m)) return `${c}!`;
  if (/VESSEL_/.test(m)) return `${c}V`;
  const k = String(R(e).constraint ?? "");
  return k ? `${c}@${k}` : c;
};
async function execStep(c: pg.ClientBase, s: Step): Promise<void> {
  if (typeof s === "function") { await s(c); return; }
  const [sql, params] = typeof s === "string" ? [s, [] as unknown[]] : s;
  const r = await c.query(sql, params);
  if (/^\s*(UPDATE|DELETE)\b/i.test(sql) && r.rowCount === 0) throw new ZeroRows("0 แถว");
}
/** ลำดับคำสั่งใน tx เดียว (savepoint ต่อคำสั่ง) → รหัสผล ("" = ผ่าน) · ROLLBACK เสมอ */
async function run(steps: Step[], pre: string[] = []): Promise<string[]> {
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    for (const p of pre) await c.query(p);
    await c.query("SET LOCAL lock_timeout = '15s'");
    const out: string[] = [];
    for (const s of steps) {
      await c.query("SAVEPOINT s");
      try { await execStep(c, s); out.push(""); await c.query("RELEASE SAVEPOINT s"); }
      catch (e) { if (e instanceof AssertFail || e instanceof NotBuilt) throw e; out.push(codeX(e)); await c.query("ROLLBACK TO SAVEPOINT s"); }
    }
    return out;
  } finally { try { await c.query("ROLLBACK"); } catch { /* */ } c.release(); }
}
const upd = (table: string, set: string, id: string): Step => `UPDATE "${table}" SET ${set} WHERE id = '${id}'`;
const GUC_ON = "SET LOCAL shark.ledger_purge = 'on'";
const pubCountsSql = (versionId: string, eff: string) => `UPDATE "VesselDeckPlanVersion" SET status = 'PUBLISHED', "publishedAt" = now(), "effectiveFrom" = '${eff}',
  "berthCount" = (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = '${versionId}'), "sellableBerthCount" = (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = '${versionId}' AND b.sellable) WHERE id = '${versionId}'`;

// ═══════════════ ร้านชั่วคราว + ฟิกซ์เจอร์ผัง ═══════════════
const tenantIds: string[] = [];
let BUILT = false; // มีไฟล์บริการ/โฟลเดอร์ migration ⇒ ของที่ขาด = FAIL
const nb = (what: string): never => { if (BUILT) throw new AssertFail(`ไม่มี ${what}`); throw new NotBuilt(what); };

async function cleanupPlans(tids: string[]): Promise<string> {
  if (!tids.length || !(await tableExists("Vessel"))) return "";
  const viaTx = async (pre: string[], post: string[] = []) => {
    const c = await pool.connect();
    try {
      await c.query("BEGIN"); await c.query("SET LOCAL lock_timeout = '20s'"); for (const s of pre) await c.query(s);
      for (const t of DEL_ORDER) await c.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]);
      for (const s of post) await c.query(s); await c.query("COMMIT"); return true;
    } catch { try { await c.query("ROLLBACK"); } catch { /* */ } return false; } finally { c.release(); }
  };
  if (await viaTx([GUC_ON])) return "GUC";
  try { await pool.query(`UPDATE "Tenant" SET status = 'PENDING_DELETE', "deleteRequestedAt" = now() WHERE id = ANY($1::text[])`, [tids]); } catch { /* */ }
  if (await viaTx([])) return "PENDING_DELETE";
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

type Plan = { versionId: string; vesselId: string; decks: string[]; cabins: Record<string, { id: string; cabinKey: string; deckId: string }>; berths: Record<string, { id: string; berthKey: string; sortKey: string }>; n: number };
type KeyMap = Map<string, { cabinKey: string; berthKeys: string[] }>;
const PROFILE_SEEN = new Set<string>();
const nowD = () => new Date();
const vesselRow = (t: string, u: string, code: string, o: Rec = {}): Rec => ({ id: rid("ves"), tenantId: t, unitId: u, code, name: { th: `เรือทดสอบ ${code}`, en: `QC vessel ${code}` }, status: "ACTIVE", maxGuests: 24, photoFileIds: [], updatedAt: nowD(), ...o });
const typeRow = (t: string, u: string, vesselId: string | null, code: string, o: Rec = {}): Rec => ({ id: rid("typ"), tenantId: t, unitId: u, vesselId, code, name: { th: `ประเภท ${code}`, en: `Type ${code}` }, basePriceMinor: 2_790_000, currency: "THB", photoFileIds: [], sortOrder: 0, status: "ACTIVE", updatedAt: nowD(), ...o });
const versionRow = (t: string, u: string, vesselId: string, version: number, o: Rec = {}): Rec => ({ id: rid("ver"), tenantId: t, unitId: u, vesselId, version, status: "DRAFT", updatedAt: nowD(), ...o });
async function mkPlan(c: Qy, t: string, u: string, vesselId: string, versionId: string, specs: CabinSpec[], types: Record<string, string>, keys: KeyMap): Promise<Plan> {
  const plan: Plan = { versionId, vesselId, decks: [], cabins: {}, berths: {}, n: 0 };
  const deckIds = new Map<number, string>();
  for (const d of [...new Set(specs.map((s) => s.deck))].sort((a, b) => a - b)) {
    const id = rid("dk");
    await insertRow(c, "VesselDeck", { id, tenantId: t, unitId: u, versionId, name: { th: `ดาดฟ้า ${d}`, en: `Deck ${d}` }, sortOrder: d, canvas: { mode: "GRID", cols: 12, rows: 4 }, areas: [], updatedAt: nowD() });
    deckIds.set(d, id); plan.decks[d] = id;
  }
  const perDeck = new Map<number, number>();
  for (const s of specs) {
    const k = keys.get(s.code) ?? { cabinKey: rid("ck"), berthKeys: s.berths.map(() => rid("bk")) };
    keys.set(s.code, k);
    if (!PROFILE_SEEN.has(`${vesselId}|${k.cabinKey}`)) { await insertRow(c, "VesselCabinProfile", { id: rid("pf"), tenantId: t, unitId: u, vesselId, cabinKey: k.cabinKey, photoFileIds: [], features: { sizeSqm: 12 }, ensuite: true, updatedAt: nowD() }); PROFILE_SEEN.add(`${vesselId}|${k.cabinKey}`); }
    const cs = perDeck.get(s.deck) ?? 0; perDeck.set(s.deck, cs + 1);
    const deckId = deckIds.get(s.deck) ?? "";
    const cid = rid("cb");
    await insertRow(c, "VesselCabin", { id: cid, tenantId: t, unitId: u, versionId, vesselId, deckId, cabinKey: k.cabinKey, code: s.code, cabinTypeId: types[s.type] ?? "", bedType: s.bedType, sellPerBerth: s.sell, layout: { x: cs * 2, y: s.deck, w: 2, h: 1 }, sortOrder: cs, updatedAt: nowD() });
    plan.cabins[s.code] = { id: cid, cabinKey: k.cabinKey, deckId };
    for (const [i, [bc, kind]] of s.berths.entries()) {
      const bid = rid("bt"), bk = k.berthKeys[i] ?? rid("bk");
      await insertRow(c, "VesselBerth", { id: bid, tenantId: t, unitId: u, versionId, cabinId: cid, berthKey: bk, code: bc, sortOrder: i, sortKey: sk(s.deck, cs, i), bedKind: kind, sellable: true, updatedAt: nowD() });
      plan.berths[`${s.code}/${bc}`] = { id: bid, berthKey: bk, sortKey: sk(s.deck, cs, i) };
      plan.n++;
    }
  }
  return plan;
}
type Fx = { vessel: string; v1: Plan; v2: Plan | null; keys: KeyMap };
/** เรือ: v1 (PUBLISHED eff ถ้าระบุ · ไม่ระบุ = DRAFT) + v2 DRAFT (ถ้าระบุสเปก · กุญแจคัดลอกจาก v1) */
async function mkVessel(c: Qy, t: string, u: string, code: string, s1: CabinSpec[], types: Record<string, string>, o: { pub1?: string; s2?: CabinSpec[]; eff2?: string; vo?: Rec } = {}): Promise<Fx> {
  const vr = vesselRow(t, u, code, o.vo ?? {}); await insertRow(c, "Vessel", vr);
  const vessel = String(vr.id);
  const r1 = versionRow(t, u, vessel, 1); await insertRow(c, "VesselDeckPlanVersion", r1);
  const keys: KeyMap = new Map();
  const v1 = await mkPlan(c, t, u, vessel, String(r1.id), s1, types, keys);
  if (o.pub1) await c.query(pubCountsSql(v1.versionId, o.pub1));
  let v2: Plan | null = null;
  if (o.s2) { const r2 = versionRow(t, u, vessel, 2, { basedOnVersionId: v1.versionId, effectiveFrom: o.eff2 ?? null }); await insertRow(c, "VesselDeckPlanVersion", r2); v2 = await mkPlan(c, t, u, vessel, String(r2.id), o.s2, types, keys); }
  return { vessel, v1, v2, keys };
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

  BUILT = [F_VES, F_DPL, F_DCORE, MIG_DIR].some((f) => existsSync(join(ROOT, f)));
  const DBOK = await tableExists("Vessel");
  console.log(`  ℹ️ สถานะ: vessel.ts ${existsSync(join(ROOT, F_VES)) ? "มี" : "ไม่มี"} · deckplan.ts ${existsSync(join(ROOT, F_DPL)) ? "มี" : "ไม่มี"} · deckplan-core.ts ${existsSync(join(ROOT, F_DCORE)) ? "มี" : "ไม่มี"} · migration l12 ${existsSync(join(ROOT, MIG_DIR)) ? "มี" : "ไม่มี"} · ตาราง Vessel ${DBOK ? "มี" : "ไม่มี"}`);

  // ── โมดูล (spec เป็นตัวแปร: tsc ไม่ตามไฟล์ที่ยังไม่มี) ──
  const SPEC = { ves: "@/lib/modules/trips/liveaboard/vessel", dpl: "@/lib/modules/trips/liveaboard/deckplan", dcore: "@/lib/modules/trips/liveaboard/deckplan-core", core: "@/lib/modules/trips/liveaboard/plan-core",
    db: "@/lib/core/db", perm: "@/lib/core/permissions", res: "@/lib/modules/trips/resources", stor: "@/lib/storage/service", pdpa: "@/lib/platform/pdpa", auto: "@/lib/automation/labels", hook: "@/lib/webhooks/labels" };
  const VESI = existsSync(join(ROOT, F_VES)) ? await tryImport(SPEC.ves) : { mod: null, err: "ไม่มีไฟล์" };
  const DPLI = existsSync(join(ROOT, F_DPL)) ? await tryImport(SPEC.dpl) : { mod: null, err: "ไม่มีไฟล์" };
  const DCOREI = existsSync(join(ROOT, F_DCORE)) ? await tryImport(SPEC.dcore) : { mod: null, err: "ไม่มีไฟล์" };
  const COREI = await tryImport(SPEC.core), DBI = await tryImport(SPEC.db), PERMI = await tryImport(SPEC.perm), RESI = await tryImport(SPEC.res), STORI = await tryImport(SPEC.stor);
  const PDPAI = await tryImport(SPEC.pdpa), AUTOI = await tryImport(SPEC.auto), HOOKI = await tryImport(SPEC.hook);
  if (BUILT) for (const [n, m] of [["vessel.ts", VESI], ["deckplan.ts", DPLI], ["deckplan-core.ts", DCOREI]] as const) if (!m.mod && m.err !== "ไม่มีไฟล์") console.log(`  ⚠️ import ${n} ล้ม: ${m.err}`);
  for (const m of [DBI.mod]) if (m) appMods.push(m);
  const VES = VESI.mod, DPL = DPLI.mod, DCORE = DCOREI.mod, CORE = COREI.mod, DB = DBI.mod;
  const fnOf = (mod: Rec | null, name: string, where: string): AnyFn => { const f = mod?.[name]; if (typeof f !== "function") throw new AssertFail(`${where} ไม่มี ${name}`); return f as AnyFn; };
  const prismaC = (): Rec => { const p = asRec(DB?.prisma); if (!p) throw new AssertFail(`ไม่มี prisma ใน core/db (${DBI.err.slice(0, 80)})`); return p; };
  const needDb = () => { if (!DBOK) throw new AssertFail("ไม่มีตาราง Vessel (ฐาน L1.1)"); };

  type Ctx = { tenantId: string; actorUserId: string };
  const ALL_RESULTS: [string, Rec][] = [];
  const needFn = (m: "v" | "d", name: string): AnyFn => {
    const mod = m === "v" ? VES : DPL;
    const f = mod?.[name];
    if (typeof f !== "function") nb(`${m === "v" ? F_VES : F_DPL} → ${name}${mod ? "" : ` (${(m === "v" ? VESI : DPLI).err.slice(0, 80)})`}`);
    return f as AnyFn;
  };
  /** เรียกบริการ — throw = FAIL (ใบ: ไม่ throw ผลพลาดธุรกิจ) · ผลต้องเป็น {ok:boolean} */
  const svc = async (m: "v" | "d", name: string, ctx: Ctx, input: Rec): Promise<Rec> => {
    const f = needFn(m, name);
    let r: unknown;
    try { r = await f(ctx, input); } catch (e) { throw new AssertFail(`${name} throw: ${errMsg(e)}`); }
    const o = asRec(r); if (!o || typeof o.ok !== "boolean") throw new AssertFail(`${name} คืนรูปไม่ใช่ {ok}: ${fmt(r)}`);
    ALL_RESULTS.push([name, o]); // รอบตรวจซ้ำ L-1: ผลทุกตัวต้องไม่มีข้อความดิบของฐาน/ชื่อ constraint/tenantId
    return o;
  };
  const okR = (r: Rec, what: string): Rec => { if (r.ok !== true) throw new AssertFail(`${what}: ได้ ${fmt(r)}`); return r; };
  const failR = (r: Rec, code: string | readonly string[], what: string): Rec => { const cs: readonly string[] = typeof code === "string" ? [code] : code; if (r.ok !== false || !cs.includes(String(r.code))) throw new AssertFail(`${what}: ได้ ${fmt(r)} ต้อง ${cs.join("|")}`); return r; };
  const issueCodes = (r: Rec): string[] => asArr(R(r.details).issues ?? r.issues).map((i) => String(i.code));
  const hasRev = async () => { colCache.delete("VesselDeckPlanVersion"); return (await cols("VesselDeckPlanVersion")).some((c) => c.column_name === "revision"); };
  type VerRow = { id: string; status: string; version: number; eff: string | null; base: string | null; n: number | null; ns: number | null; pub: string | null; pubAt: Date | null; rep: unknown; revision: number | null; idemKey: string | null; idemHash: string | null; ua: string };
  const ver = async (id: string): Promise<VerRow | null> => {
    const rc = (await hasRev()) ? `revision, "lastIdemKey" AS "idemKey", "lastIdemHash" AS "idemHash"` : `NULL::int AS revision, NULL::text AS "idemKey", NULL::text AS "idemHash"`;
    return (await q<VerRow>(`SELECT id, status, version, "effectiveFrom"::text AS eff, "basedOnVersionId" AS base, "berthCount" AS n, "sellableBerthCount" AS ns, "publishedById" AS pub, "publishedAt" AS "pubAt", "impactReport" AS rep, ${rc}, "updatedAt"::text AS ua FROM "VesselDeckPlanVersion" WHERE id = $1`, [id]))[0] ?? null;
  };
  const curRev = async (versionId: string): Promise<number> => { if (!(await hasRev())) nb(`คอลัมน์ revision (${MIG_NAME})`); const v = await ver(versionId); if (!v) throw new AssertFail(`ไม่พบเวอร์ชัน ${versionId}`); return Number(v.revision); };
  const uaOf = async (table: string, id: string): Promise<string> => (await q<{ u: string }>(`SELECT to_char("updatedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS u FROM "${table}" WHERE id = $1`, [id]))[0]?.u ?? "";
  /** ลายนิ้วมือของเวอร์ชัน + ลูกทั้งหมด (ข้อ "ไม่เขียนอะไร") */
  const fpVer = async (vid: string): Promise<string> => (await q<{ h: string }>(`SELECT md5(
      coalesce((SELECT row_to_json(v)::text FROM "VesselDeckPlanVersion" v WHERE v.id = $1), '-') ||
      coalesce((SELECT string_agg(row_to_json(d)::text, '|' ORDER BY d.id) FROM "VesselDeck" d WHERE d."versionId" = $1), '') ||
      coalesce((SELECT string_agg(row_to_json(c)::text, '|' ORDER BY c.id) FROM "VesselCabin" c WHERE c."versionId" = $1), '') ||
      coalesce((SELECT string_agg(row_to_json(b)::text, '|' ORDER BY b.id) FROM "VesselBerth" b WHERE b."versionId" = $1), '')) AS h`, [vid]))[0]?.h ?? "";
  /** ลายนิ้วมือแถว Vessel* ทั้งร้าน */
  const fpTenant = async (tid: string): Promise<string> => {
    const parts: string[] = [];
    for (const t of TABLES) parts.push((await q<{ h: string | null }>(`SELECT md5(string_agg(row_to_json(x)::text, '|' ORDER BY x.id)) AS h FROM "${t}" x WHERE x."tenantId" = $1`, [tid]))[0]?.h ?? "-");
    return parts.join(",");
  };
  const obRows = async (versionId: string) => q<{ payload: unknown; unitId: string | null }>(`SELECT payload, "unitId" FROM "OutboxEvent" WHERE type = $1 AND payload->>'versionId' = $2`, [EVENT, versionId]);
  const auCount = async (tid: string, versionId: string) => n1(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND action = $2 AND ("targetId" = $3 OR coalesce(after::text, '') LIKE '%' || $3 || '%')`, [tid, AUDIT_PUB, versionId]);
  type Payload = { decks: Rec[]; cabins: Rec[]; berths: Rec[] };
  /** OC-2: ผังของเวอร์ชันในรูปที่ saveDraft รับ (แถวเดิมทั้งหมด) */
  const payloadOf = async (versionId: string): Promise<Payload> => {
    const decks = (await q(`SELECT id, name, "sortOrder", canvas, areas, "backgroundFileId" FROM "VesselDeck" WHERE "versionId" = $1 ORDER BY "sortOrder", id`, [versionId])).map((d) => { const o: Rec = { id: d.id, name: d.name, sortOrder: d.sortOrder, canvas: d.canvas, areas: d.areas }; if (d.backgroundFileId) o.backgroundFileId = d.backgroundFileId; return o; });
    const cabins = (await q(`SELECT id, "cabinKey", "deckId", code, "cabinTypeId", "bedType", "sellPerBerth", "sortOrder", layout FROM "VesselCabin" WHERE "versionId" = $1 ORDER BY "deckId", "sortOrder", id`, [versionId])).map((c) => ({ ...c }));
    const berths = (await q(`SELECT id, "berthKey", "sortKey", "cabinId", code, "sortOrder", "bedKind", sellable FROM "VesselBerth" WHERE "versionId" = $1 ORDER BY "sortKey", id`, [versionId])).map((b) => ({ ...b }));
    return { decks, cabins, berths };
  };
  const clone = <X,>(x: X): X => JSON.parse(JSON.stringify(x)) as X;
  const cabinsOf = async (versionId: string) => q<{ id: string; cabinKey: string; code: string; cabinTypeId: string; bedType: string; sellPerBerth: boolean; deckId: string; sortOrder: number }>(`SELECT id, "cabinKey", code, "cabinTypeId", "bedType", "sellPerBerth", "deckId", "sortOrder" FROM "VesselCabin" WHERE "versionId" = $1 ORDER BY code`, [versionId]);
  const berthsOf = async (versionId: string) => q<{ id: string; berthKey: string; sortKey: string; cabinId: string; code: string; bedKind: string; sellable: boolean }>(`SELECT id, "berthKey", "sortKey", "cabinId", code, "bedKind", sellable FROM "VesselBerth" WHERE "versionId" = $1 ORDER BY "sortKey", id`, [versionId]);
  const everKeys = async (vesselId: string) => ({
    cabin: new Set((await q<{ k: string }>(`SELECT "cabinKey" AS k FROM "VesselCabinProfile" WHERE "vesselId" = $1`, [vesselId])).map((r) => r.k)),
    berth: new Set((await q<{ k: string }>(`SELECT b."berthKey" AS k FROM "VesselBerth" b JOIN "VesselDeckPlanVersion" v ON v.id = b."versionId" WHERE v."vesselId" = $1`, [vesselId])).map((r) => r.k)),
  });
  const draftsOf = async (vesselId: string) => q<{ id: string }>(`SELECT id FROM "VesselDeckPlanVersion" WHERE "vesselId" = $1 AND status = 'DRAFT'`, [vesselId]);
  const idem = () => `qc-${hex(10)}`;
  const TODAY = ymd(new Date());
  const PAST = ymd(new Date(Date.now() - 3 * 86_400_000));
  const depRow = (t: string, u: string, o: Rec = {}): Rec => ({ id: rid("dep"), tenantId: t, unitId: u, productId: rid("prd"), localDate: "2027-04-10", startsAt: new Date("2027-04-10T01:00:00Z"), endsAt: new Date("2027-04-14T03:00:00Z"), status: "OPEN", capacity: 20, updatedAt: nowD(), ...o });

  // ═══════════════ PC ตัวควบคุม (ต้องเขียวตั้งแต่ก่อนมีงาน) ═══════════════
  section("PC", "ตัวควบคุม (ต้องเขียวตั้งแต่ก่อนมีงาน)");
  await st("PC-1", `ฐาน QC ต่อได้ + migration ฐาน ${BASE_LAST_MIG} ลงแล้ว (ฐาน L1.1) · ตาราง Vessel มี`, async () => {
    eq(await n1(`SELECT count(*)::int AS n FROM "_prisma_migrations" WHERE migration_name = $1 AND finished_at IS NOT NULL AND rolled_back_at IS NULL`, [BASE_LAST_MIG]), 1, "migration ฐาน");
    needDb();
  });
  await st("PC-2", "ตัวรัน tx/savepoint + codeX: FK RESTRICT ⇒ \"23001@<ชื่อ FK>\" · RAISE 'VESSEL_X' 23001 ⇒ \"23001V\" · 'VESSEL_PLAN_LOCKED' ⇒ \"23001!\" · unique ⇒ \"23505@<index>\" (pg_temp · ROLLBACK)", async () => {
    const r = await run([
      `CREATE TEMP TABLE qc_l12_p (id int PRIMARY KEY, v int)`, `INSERT INTO qc_l12_p VALUES (1, 1), (2, 1)`,
      `CREATE TEMP TABLE qc_l12_r (p int CONSTRAINT qc_l12_r_fk REFERENCES qc_l12_p ON DELETE RESTRICT)`, `INSERT INTO qc_l12_r VALUES (1)`,
      `CREATE FUNCTION pg_temp.qc_l12_f() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.v = 2 THEN RAISE EXCEPTION 'VESSEL_PLAN_LOCKED: x' USING ERRCODE = '23001'; END IF; IF NEW.v = 3 THEN RAISE EXCEPTION 'VESSEL_X: y' USING ERRCODE = '23001'; END IF; RETURN NEW; END $$`,
      `CREATE TRIGGER qc_l12_tr BEFORE UPDATE ON qc_l12_p FOR EACH ROW EXECUTE FUNCTION pg_temp.qc_l12_f()`,
      `DELETE FROM qc_l12_p WHERE id = 1`, `UPDATE qc_l12_p SET v = 2 WHERE id = 2`, `UPDATE qc_l12_p SET v = 3 WHERE id = 2`, `INSERT INTO qc_l12_p VALUES (2, 1)`, `UPDATE qc_l12_p SET v = 4 WHERE id = 2`,
    ]);
    eq(r, ["", "", "", "", "", "", "23001@qc_l12_r_fk", LOCK, "23001V", "23505@qc_l12_p_pkey", ""], "รหัส");
  });

  // ── ร้านชั่วคราว ──
  const tA = rid("tA"), tB = rid("tB"), tP = rid("tP");
  const uA = rid("uA"), uA2 = rid("uA2"), uAx = rid("uAx"), uB = rid("uB"), uP = rid("uP");
  let setupErr = "";
  const U: Record<string, string> = {};
  const mkUser = async (tag: string, t: string, role: string, unitAccess: string[], perms: Rec) => {
    const uid = rid(`u${tag}`);
    await insertRow(pool, "User", { id: uid, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ L1.2a1 ${tag}` });
    await insertRow(pool, "Membership", { id: rid("mb"), userId: uid, tenantId: t, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(perms), acceptedAt: nowD() });
    U[tag] = uid;
  };
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"], [tP, "p"]] as const) { await insertRow(pool, "Tenant", { id, name: `ทดสอบ L1.2a1 ${tag}`, slug: `${SLUG}${STAMP}-${tag}` }); tenantIds.push(id); }
    for (const [id, t, type, tag] of [[uA, tA, "TRIPS", "a"], [uA2, tA, "TRIPS", "a2"], [uAx, tA, "SHOP", "ax"], [uB, tB, "TRIPS", "b"], [uP, tP, "TRIPS", "p"]] as const) await insertRow(pool, "BusinessUnit", { id, tenantId: t, type, name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}` });
    await mkUser("oa", tA, "OWNER", ["*"], {});
    await mkUser("ob", tB, "OWNER", ["*"], {});
    await mkUser("none", tA, "STAFF", [uA], {});
    await mkUser("edit", tA, "STAFF", [uA], { [PERM_EDIT]: true });
    await mkUser("pub", tA, "STAFF", [uA], { [PERM_PUB]: true });
    await mkUser("editres", tA, "STAFF", [uA], { [PERM_EDIT]: true, "trips.resource.edit": true });
    await mkUser("prod", tA, "STAFF", [uA], { "trips.product.view": true });
    await mkUser("dep", tA, "STAFF", [uA], { "trips.departure.view": true });
    await mkUser("u2", tA, "STAFF", [uA2], { [PERM_EDIT]: true, [PERM_PUB]: true, "trips.product.view": true });
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => { if (setupErr) throw new AssertFail(`ตั้งร้านชั่วคราวไม่ได้: ${setupErr}`); };
  const cx = (tag: string): Ctx => ({ tenantId: tag === "ob" ? tB : tA, actorUserId: U[tag] ?? "" });
  const OA = () => cx("oa"), OB = () => cx("ob");

  // ── ไฟล์ · ทรัพยากร · ฟิกซ์เจอร์ผัง (commit) ──
  const FILE = { img: rid("fimg"), logo: rid("flogo"), priv: rid("fpriv"), pdf: rid("fpdf"), b: rid("fb") };
  const RES = { boat: rid("rboat"), linked: rid("rlnk"), u2: rid("ru2"), van: rid("rvan"), off: rid("roff"), b: rid("rb") };
  const TY: Record<string, string> = {};
  let RV: Fx | null = null, DV: Fx | null = null, PV1: Fx | null = null, PV2: Fx | null = null, PV3: Fx | null = null, PV4: Fx | null = null, PV5: Fx | null = null;
  let MV: Fx | null = null, OV: Fx | null = null, XV: Fx | null = null, YV: Fx | null = null, SV: Fx | null = null, GV: Fx | null = null, BV: Fx | null = null;
  let fxErr = "";
  if (DBOK && !setupErr) {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      const fa = (id: string, t: string, kind: string, path: string, ct: string, url?: string) => insertRow(c, "FileAsset", { id, tenantId: t, kind, path, cdnUrl: url ?? `https://example.invalid/${path}`, contentType: ct, bytes: 1234 });
      await fa(FILE.img, tA, "ATTACHMENT", `t/${tA}/attachment/${hex(16)}.jpg`, "image/jpeg");
      await fa(FILE.logo, tA, "LOGO", `t/${tA}/logo/${hex(16)}.png`, "image/png");
      const pp = `t/${tA}/private/${hex(20)}.jpg`; await fa(FILE.priv, tA, "ATTACHMENT", pp, "image/jpeg", `private://${pp}`);
      await fa(FILE.pdf, tA, "ATTACHMENT", `t/${tA}/attachment/${hex(16)}.pdf`, "application/pdf");
      await fa(FILE.b, tB, "ATTACHMENT", `t/${tB}/attachment/${hex(16)}.jpg`, "image/jpeg");
      const tr = (id: string, t: string, u: string, kind: string, active = true) => insertRow(c, "TripResource", { id, tenantId: t, unitId: u, kind, name: `ทรัพยากร ${kind}`, active, updatedAt: nowD() });
      await tr(RES.boat, tA, uA, "BOAT"); await tr(RES.linked, tA, uA, "BOAT"); await tr(RES.u2, tA, uA2, "BOAT"); await tr(RES.van, tA, uA, "VAN"); await tr(RES.off, tA, uA, "BOAT", false); await tr(RES.b, tB, uB, "BOAT");
      // ประเภทใช้ร่วมของหน่วย uA
      for (const [k, code, o] of [["S", "S", {}], ["Ms", "M", {}], ["SA", "SA", { status: "ARCHIVED" }]] as const) { const r = typeRow(tA, uA, null, code, o); await insertRow(c, "VesselCabinType", r); TY[k] = String(r.id); }
      { const r = typeRow(tA, uA2, null, "S"); await insertRow(c, "VesselCabinType", r); TY.U2 = String(r.id); }
      // RV = สำเนาโครง MV-AE: v1 PUBLISHED 20 เตียง (2027-01-01) + v2 DRAFT 24 เตียง (2027-05-01) · ผูกทรัพยากร linked
      const rvRow = vesselRow(tA, uA, "QRV", { resourceId: RES.linked }); await insertRow(c, "Vessel", rvRow);
      for (const k of ["M", "D"]) { const r = typeRow(tA, uA, String(rvRow.id), k); await insertRow(c, "VesselCabinType", r); TY[`rv${k}`] = String(r.id); }
      {
        const rv = String(rvRow.id), keys: KeyMap = new Map(), types = { M: TY.rvM ?? "", D: TY.rvD ?? "", S: TY.S ?? "" };
        const r1 = versionRow(tA, uA, rv, 1); await insertRow(c, "VesselDeckPlanVersion", r1);
        const v1 = await mkPlan(c, tA, uA, rv, String(r1.id), V2_SPEC, types, keys); await c.query(pubCountsSql(v1.versionId, "2027-01-01"));
        const r2 = versionRow(tA, uA, rv, 2, { basedOnVersionId: v1.versionId, effectiveFrom: "2027-05-01" }); await insertRow(c, "VesselDeckPlanVersion", r2);
        const v2 = await mkPlan(c, tA, uA, rv, String(r2.id), V3_SPEC, types, keys);
        RV = { vessel: rv, v1, v2, keys };
      }
      // DV = เรือของกลุ่ม D: v1 PUBLISHED 20 เตียง ไม่มีร่าง · ประเภท M/D ผูก DV
      const dvRow = vesselRow(tA, uA, "QDV"); await insertRow(c, "Vessel", dvRow);
      for (const k of ["M", "D"]) { const r = typeRow(tA, uA, String(dvRow.id), k); await insertRow(c, "VesselCabinType", r); TY[`dv${k}`] = String(r.id); }
      {
        const dv = String(dvRow.id), keys: KeyMap = new Map();
        const r1 = versionRow(tA, uA, dv, 1); await insertRow(c, "VesselDeckPlanVersion", r1);
        const v1 = await mkPlan(c, tA, uA, dv, String(r1.id), V2_SPEC, { M: TY.dvM ?? "", D: TY.dvD ?? "", S: TY.S ?? "" }, keys); await c.query(pubCountsSql(v1.versionId, "2027-01-01"));
        DV = { vessel: dv, v1, v2: null, keys };
      }
      const sT = { S: TY.S ?? "" };
      PV1 = await mkVessel(c, tA, uA, "QPV1", SMALL(), sT, { pub1: "2027-01-01", s2: SMALL() });
      PV2 = await mkVessel(c, tA, uA, "QPV2", SMALL(), sT, { pub1: "2027-01-01", s2: SMALL() });
      PV3 = await mkVessel(c, tA, uA, "QPV3", SMALL(), sT, { vo: { status: "ARCHIVED" } });
      PV4 = await mkVessel(c, tA, uA, "QPV4", SMALL(), sT);
      PV5 = await mkVessel(c, tA, uA, "QPV5", SMALL(), sT);
      XV = await mkVessel(c, tA, uA, "QXV", SMALL(), sT, { pub1: "2027-01-01" });
      YV = await mkVessel(c, tA, uA, "QYV", SMALL(), sT, { pub1: "2027-01-01" });
      SV = await mkVessel(c, tA, uA, "QSV", SMALL(), sT);
      GV = await mkVessel(c, tA, uA, "QGV", SMALL(), sT);
      MV = await mkVessel(c, tA, uA, "QMV", SMALL(), sT, { pub1: "2027-01-01", s2: SMALL() }); // กลุ่ม PC-5/M เท่านั้น (ROLLBACK ทุกครั้ง · บริการไม่แตะ)
      // OV: ประเภท X ผูก OV · ร่าง v1
      const ovRow = vesselRow(tA, uA, "QOV"); await insertRow(c, "Vessel", ovRow);
      { const r = typeRow(tA, uA, String(ovRow.id), "X"); await insertRow(c, "VesselCabinType", r); TY.X = String(r.id); }
      { const ov = String(ovRow.id), keys: KeyMap = new Map(); const r1 = versionRow(tA, uA, ov, 1); await insertRow(c, "VesselDeckPlanVersion", r1); OV = { vessel: ov, v1: await mkPlan(c, tA, uA, ov, String(r1.id), SMALL("X"), { X: TY.X ?? "" }, keys), v2: null, keys }; }
      // ร้าน B
      { const r = typeRow(tB, uB, null, "S"); await insertRow(c, "VesselCabinType", r); TY.B = String(r.id); }
      BV = await mkVessel(c, tB, uB, "QBV", SMALL(), { S: TY.B ?? "" });
      await c.query("COMMIT");
    } catch (e) { fxErr = errMsg(e); try { await c.query("ROLLBACK"); } catch { /* */ } console.log(`  ⚠️ สร้างฟิกซ์เจอร์ไม่สำเร็จ: ${fxErr}`); }
    finally { c.release(); }
  }
  const needFx = () => { needDb(); needSetup(); if (fxErr || !RV || !DV || !PV1 || !PV2 || !PV3 || !PV4 || !PV5 || !OV || !XV || !YV || !SV || !GV || !BV || !MV) throw new AssertFail(`ฟิกซ์เจอร์สร้างไม่ได้: ${fxErr}`); };
  const fx = <X,>(x: X | null): X => { needFx(); if (!x) throw new AssertFail("ฟิกซ์เจอร์ขาด"); return x; };
  const v2Of = (f: Fx): Plan => { if (!f.v2) throw new AssertFail("ฟิกซ์เจอร์ไม่มีร่าง v2"); return f.v2; };

  await st("PC-3", "สองการเชื่อมต่อจริง: ตัวขวาง FOR SHARE แถว Tenant ⇒ UPDATE อีกการเชื่อมต่อรอ (pg_blocking_pids มีตัวขวาง) จน COMMIT ⇒ ผ่าน (ตัวควบคุมของกลุ่ม X)", async () => {
    needSetup();
    const a = new pg.Client({ connectionString: process.env.DATABASE_URL }), b = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await a.connect(); await b.connect();
    try {
      for (const c of [a, b]) { await c.query("SET lock_timeout = '20s'"); await c.query("SET statement_timeout = '30s'"); }
      await a.query("BEGIN"); await a.query(`SELECT id FROM "Tenant" WHERE id = $1 FOR SHARE`, [tP]);
      const aPid = Number((await a.query("SELECT pg_backend_pid() AS p")).rows[0]?.p);
      await b.query("BEGIN");
      let done = false; const pB = b.query(`UPDATE "Tenant" SET name = name WHERE id = $1`, [tP]).then(() => { done = true; return ""; }, (e) => { done = true; return codeX(e); });
      let blocked = 0; for (let i = 0; i < 20 && blocked === 0; i++) { await sleep(100); blocked = await n1(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))`, [aPid]); }
      ok(!done && blocked === 1, `B ไม่รอ (done=${done} blocked=${blocked})`);
      await a.query("COMMIT");
      eq(await pB, "", "B หลัง A commit");
      await b.query("ROLLBACK");
    } finally { await a.end().catch(() => undefined); await b.end().catch(() => undefined); }
  });
  await st("PC-4", "ด่านเดิม gateUnit (resources.ts) กับผู้ใช้ของชุด: เจ้าของ A หน่วย A ผ่าน · STAFF ไม่มีคีย์ ⇒ FORBIDDEN · ผู้ถูกจำกัดหน่วย ⇒ NOT_FOUND · เจ้าของ B ⇒ NOT_FOUND · หน่วย SHOP ⇒ UNIT_NOT_TRIPS", async () => {
    needSetup();
    const g = fnOf(RESI.mod, "gateUnit", "trips/resources") as (c: Ctx, u: string, n: string) => Promise<Rec>;
    const codeOfG = (r: Rec) => (r.ok === false ? String(r.code) : "OK");
    eq([codeOfG(await g(OA(), uA, "resourceRead")), codeOfG(await g(cx("none"), uA, "resourceRead")), codeOfG(await g(cx("u2"), uA, "resourceRead")), codeOfG(await g(OB(), uA, "resourceRead")), codeOfG(await g(OA(), uAx, "resourceRead"))],
      ["OK", "FORBIDDEN", "NOT_FOUND", "NOT_FOUND", "UNIT_NOT_TRIPS"], "ด่าน");
  });
  await st("PC-5", "ข้อผิดที่ Prisma (driver adapter · ทางเดียวกับบริการ) โยน ยังพา SQLSTATE 23001 + ข้อความ VESSEL_* ของตัวกัน และ 23001 ของ FK RESTRICT (ตัวควบคุมของกลุ่ม M · ROLLBACK ทุกครั้ง)", async () => {
    needFx(); const mv = fx(MV);
    const e1 = await viaPrisma([`UPDATE "VesselBerth" SET "bedKind" = 'EXTRA' WHERE id = '${Object.values(mv.v1.berths)[0]?.id}'`]);
    ok(deepHas(e1, "VESSEL_PLAN_LOCKED"), `ข้อผิดตัวกันไม่มีข้อความ VESSEL_PLAN_LOCKED: ${errMsg(e1)}`);
    const e2 = await viaPrisma([`DELETE FROM "VesselDeck" WHERE id = '${v2Of(mv).decks[0]}'`]);
    ok(deepHas(e2, "23001"), `FK RESTRICT ไม่มี 23001: ${errMsg(e2)}`);
    const fkName = (await fks()).find((f) => f.src === "VesselCabin" && f.dst === "VesselDeck")?.name ?? "?";
    INFO.push(`PC-5: ชื่อ FK ${fkName} อยู่ในข้อผิดของ Prisma = ${deepHas(e2, fkName)} (MN-9 ใช้ชื่อ constraint ถ้ามี · ไม่มีก็ใช้ข้อความ/รหัส)`);
    eq([(await ver(v2Of(mv).versionId))?.status, (await berthsOf(v2Of(mv).versionId)).length], ["DRAFT", 2], "ร่าง QMV ไม่เปลี่ยน");
  });
  await st("PC-6", "ตัวช่วยไฟล์ส่วนตัวเดิม: isPrivateStoragePath(ไฟล์ private ของชุด) = true · ไฟล์ attachment สาธารณะ = false (ตัวควบคุมของ C-6/m11)", async () => {
    needFx();
    const f = fnOf(STORI.mod, "isPrivateStoragePath", "storage/service") as (p: string) => boolean;
    const rows = await q<{ id: string; path: string }>(`SELECT id, path FROM "FileAsset" WHERE id = ANY($1::text[])`, [[FILE.priv, FILE.img]]);
    const byId = new Map(rows.map((r) => [r.id, r.path] as [string, string]));
    eq([f(byId.get(FILE.priv) ?? ""), f(byId.get(FILE.img) ?? "")], [true, false], "private/public");
  });
  groupLine("PC");

  // ── ตัวช่วย Prisma: รันคำสั่งใน $transaction แล้วบังคับย้อน · คืน error ที่ Prisma โยน ──
  async function viaPrisma(stmts: string[], txOpts?: Rec): Promise<unknown> {
    const pr = prismaC(); let err: unknown = null;
    try {
      await (pr.$transaction as AnyFn).call(pr, async (tx: Rec) => { for (const s of stmts) await (tx.$executeRawUnsafe as AnyFn).call(tx, s); throw new Error("QC_NO_ERROR"); }, txOpts);
    } catch (e) { err = e; }
    if (err instanceof Error && err.message === "QC_NO_ERROR") throw new AssertFail(`คำสั่งไม่ล้ม: ${stmts[stmts.length - 1]?.slice(0, 100)}`);
    return err;
  }
  function deepHas(e: unknown, needle: string): boolean {
    const seen = new Set<unknown>(); const stack: unknown[] = [e]; let depth = 0;
    while (stack.length && depth++ < 200) {
      const cur = stack.pop();
      if (typeof cur === "string") { if (cur.includes(needle)) return true; continue; }
      if (!cur || typeof cur !== "object" || seen.has(cur)) continue;
      seen.add(cur);
      if (cur instanceof Error && cur.message.includes(needle)) return true;
      for (const v of Object.values(cur as Rec)) stack.push(v);
      const cause = (cur as { cause?: unknown }).cause; if (cause) stack.push(cause);
    }
    return false;
  }

  // ═══════════════ P0 ของเดิมไม่เปลี่ยน ═══════════════
  section("P0", "ของเดิมไม่เปลี่ยน (เขียวตั้งแต่ก่อนสร้าง)");
  let SEED_FP = "";
  await st("P0-1", `migration เดิมทุกโฟลเดอร์ ≤ ${BASE_LAST_MIG} ลงครบ · ไม่มีแถวล้มค้าง · ${MIG_NAME} เรียงหลังทั้งหมด`, async () => {
    const dirs = readdirSync(join(ROOT, "prisma/migrations")).filter((d) => /^\d{14}_/.test(d) && d <= BASE_LAST_MIG);
    const rows = await q<{ migration_name: string; finished_at: Date | null; rolled_back_at: Date | null }>(`SELECT migration_name, finished_at, rolled_back_at FROM "_prisma_migrations"`);
    const okNames = new Set(rows.filter((r) => r.finished_at && !r.rolled_back_at).map((r) => r.migration_name));
    eq(dirs.filter((d) => !okNames.has(d)), [], "โฟลเดอร์ที่ยังไม่ลง");
    eq(rows.filter((r) => !r.finished_at && !r.rolled_back_at).map((r) => r.migration_name), [], "แถวล้มค้าง");
    ok(dirs.every((d) => d < MIG_NAME), "ชื่อโฟลเดอร์ใหม่ต้องเรียงหลังของเดิม");
  });
  await st("P0-2", "ตัวกันเดิมครบ: 3 ฟังก์ชัน prosrc = ตัวสุดท้ายใน migration liveaboard_b (ตรงตัวหลังยุบช่องว่าง) · search_path ตั้งไว้ · trigger 5 ตัวบน 5 ตาราง (Deck/Cabin/Berth/Version/CabinType) เปิดอยู่", async () => {
    needDb();
    const src = read(`prisma/migrations/${BASE_LAST_MIG}/migration.sql`);
    const norm = (s: string) => s.replace(/\s+/g, " ").trim();
    const bad: string[] = [];
    for (const fn of [FN_PLAN, FN_VER, FN_TYPE]) {
      const m = new RegExp(`CREATE OR REPLACE FUNCTION "${fn}"\\(\\)[^$]*AS \\$\\$([\\s\\S]*?)\\$\\$;`).exec(src);
      const db = (await q<{ s: string; cfg: string[] | null }>(`SELECT p.prosrc AS s, p.proconfig AS cfg FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = current_schema() AND p.proname = $1`, [fn]))[0];
      if (!m || !db) { bad.push(`${fn}: ${!m ? "ไม่พบในไฟล์" : "ไม่พบในฐาน"}`); continue; }
      if (norm(m[1] ?? "") !== norm(db.s)) bad.push(`${fn}: เนื้อฟังก์ชันในฐานต่างจาก migration`);
      if (!(db.cfg ?? []).some((x) => /^search_path=/.test(x))) bad.push(`${fn}: ไม่มี search_path`);
    }
    const tg = await q<{ t: string; tbl: string; en: string }>(`SELECT tg.tgname AS t, c.relname AS tbl, tg.tgenabled::text AS en FROM pg_trigger tg JOIN pg_class c ON c.oid = tg.tgrelid JOIN pg_proc p ON p.oid = tg.tgfoid WHERE NOT tg.tgisinternal AND p.proname = ANY($1::text[])`, [[FN_PLAN, FN_VER, FN_TYPE]]);
    eq(tg.map((r) => r.tbl).sort(), ["VesselBerth", "VesselCabin", "VesselCabinType", "VesselDeck", "VesselDeckPlanVersion"], "ตารางที่มี trigger");
    eq(tg.filter((r) => r.en === "D").map((r) => r.t), [], "trigger ที่ปิด");
    eq(bad, [], "ฟังก์ชัน");
  });
  await st("P0-3", "plan-core เดิม: berthSortKey(1,2,3) = \"001|0002|03\" · validatePlan(ผังเล็กถูกต้อง) = [] · diffPlans(ผัง, ผังเดียวกัน) = UNCHANGED ทั้งหมด", () => {
    const bsk = fnOf(CORE, "berthSortKey", "plan-core") as (a: number, b: number, c: number) => string;
    const vp = fnOf(CORE, "validatePlan", "plan-core") as (p: Rec, o: Rec) => Rec[];
    const dp = fnOf(CORE, "diffPlans", "plan-core") as (a: Rec, b: Rec) => Rec[];
    eq(bsk(1, 2, 3), "001|0002|03", "berthSortKey");
    const plan = { vesselId: "v", decks: [{ id: "d", sortOrder: 0 }], cabins: [{ id: "c", deckId: "d", cabinKey: "ck", code: "X1", cabinTypeId: "t", bedType: "BUNK", sellPerBerth: true, sortOrder: 0 }],
      berths: [{ id: "b1", cabinId: "c", berthKey: "bk1", code: "ล่าง", sortOrder: 0, bedKind: "BUNK_LOWER", sellable: true }, { id: "b2", cabinId: "c", berthKey: "bk2", code: "บน", sortOrder: 1, bedKind: "BUNK_UPPER", sellable: true }] };
    eq(vp(plan, { maxGuests: 10, cabinTypes: [{ id: "t", code: "S", vesselId: null, status: "ACTIVE" }] }), [], "validatePlan");
    eq(dp(plan, plan).map((r) => r.kind), ["UNCHANGED", "UNCHANGED"], "diffPlans");
  });
  await st("P0-4", "seed MV-AE (ร้าน tripsqc-tenant-dive) ก่อนเริ่ม: v2 PUBLISHED 20 เตียง · v3 DRAFT 24 เตียง eff 2027-05-01 · เก็บลายนิ้วมือแถว Vessel* ของร้าน seed ไว้เทียบท้ายชุด (MJ-9)", async () => {
    needDb();
    const r = await q<{ id: string; status: string; eff: string | null; n: number }>(`SELECT v.id, v.status, v."effectiveFrom"::text AS eff, (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = v.id) AS n FROM "VesselDeckPlanVersion" v WHERE v."vesselId" = $1 ORDER BY v.version`, [SEED_VESSEL]);
    const m = new Map(r.map((x) => [x.id, x] as [string, typeof x]));
    eq([m.get(SEED_V2)?.status, m.get(SEED_V2)?.n, m.get(SEED_V3)?.status, m.get(SEED_V3)?.n, m.get(SEED_V3)?.eff], ["PUBLISHED", 20, "DRAFT", 24, "2027-05-01"], "MV-AE");
    SEED_FP = await fpTenant(SEED_TENANT);
  });
  await st("P0-5", "ตัวกันเดิม: เผยแพร่ในธุรกรรม REPEATABLE READ ⇒ 23001 VESSEL_PLAN_PUBLISH_ISOLATION · ใน read committed (ค่าเริ่ม) ผ่าน (ร่าง GV · ROLLBACK)", async () => {
    needFx(); const gv = fx(GV);
    const rr = await run([pubCountsSql(gv.v1.versionId, "2030-01-01")], ["SET TRANSACTION ISOLATION LEVEL REPEATABLE READ"]);
    const rc = await run([pubCountsSql(gv.v1.versionId, "2030-01-01")]);
    eq([rr[0], rc[0]], ["23001V", ""], "RR · RC");
    eq((await ver(gv.v1.versionId))?.status, "DRAFT", "ยังร่าง");
  });
  await st("P0-6", "ℹ️ scope: ไฟล์ต้องห้ามของใบ §7 ไม่ต่างจาก merge-base (migration เก่า · sellable.ts db.ts pdpa.ts · capacity* pricing* booking* departures* products* import* cancel-departure-core.ts · agency/** · settings/** · fitness.mts · json-schemas.ts)", () => scopeInfo("P0-6", () => {
    const base = git(["merge-base", "HEAD", "session/trips"]).trim() || "e454bfb9c";
    const paths = ["src/lib/core/sellable.ts", "src/lib/core/db.ts", "src/lib/platform/pdpa.ts", "src/lib/modules/agency", "src/lib/core/settings", "scripts/fitness.mts", `${TM}json-schemas.ts`, `${TM}cancel-departure-core.ts`];
    const ch = git(["diff", "--name-only", base, "--", ...paths]).split("\n").filter(Boolean);
    const tm = git(["diff", "--name-only", base, "--", TM]).split("\n").filter((f) => /\/(capacity|pricing|booking|departures|products|import)[^/]*\.ts$/.test(f));
    const mig = git(["diff", "--name-only", "--diff-filter=MD", base, "--", "prisma/migrations"]).split("\n").filter(Boolean);
    const all = [...ch, ...tm, ...mig];
    if (all.length) throw new Error(all.join(", "));
  }));
  await st("P0-7", `ℹ️ ชุดเพื่อนบ้านที่ผู้คุมต้องรันที่ด่าน a1 (ใบ §8 · MJ-9): ${NEIGHBOURS.join(" · ")} — ต้องเขียวเท่าเดิมหลังรันชุดนี้ต่อกัน`, () => { INFO.push(`P0-7: เพื่อนบ้าน a1 = ${NEIGHBOURS.join(", ")} (qc-trips-l1.1 ต้อง 104/104 หลังชุดนี้)`); });
  groupLine("P0");

  // ═══════════════ MG migration ═══════════════
  section("MG", `migration ${MIG_NAME} (เพิ่มอย่างเดียว · 3 คอลัมน์ · MJ-4)`);
  const migSql = read(`${MIG_DIR}/migration.sql`), downSql = read(`${MIG_DIR}/down.sql`);
  const splitSql = (sql: string): string[] => {
    const s = stripSqlComments(sql); const out: string[] = []; let cur = "", dollar: string | null = null, quote = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i] ?? "";
      if (!quote && ch === "$") { const m = /^\$[A-Za-z_]*\$/.exec(s.slice(i)); if (m) { if (dollar === null) dollar = m[0]; else if (dollar === m[0]) dollar = null; cur += m[0]; i += m[0].length - 1; continue; } }
      if (dollar === null && ch === "'") quote = !quote;
      if (dollar === null && !quote && ch === ";") { if (cur.trim()) out.push(cur.trim().replace(/\s+/g, " ")); cur = ""; continue; }
      cur += ch;
    }
    if (cur.trim()) out.push(cur.trim().replace(/\s+/g, " "));
    return out;
  };
  await st("MG-1", `โฟลเดอร์ ${MIG_DIR}/ มี migration.sql + down.sql · ลงฐานเลนแล้ว · เป็นโฟลเดอร์ใหม่ตัวเดียวหลัง ${BASE_LAST_MIG}`, async () => {
    if (!existsSync(join(ROOT, MIG_DIR))) nb(`โฟลเดอร์ ${MIG_DIR}`);
    ok(migSql.length > 0, "ไม่มี migration.sql"); ok(downSql.length > 0, "ไม่มี down.sql");
    eq(await n1(`SELECT count(*)::int AS n FROM "_prisma_migrations" WHERE migration_name = $1 AND finished_at IS NOT NULL AND rolled_back_at IS NULL`, [MIG_NAME]), 1, "ลงฐานเลน");
    // ORACLE-EDIT ผู้คุม 11 ธ.ค.: "โฟลเดอร์ใหม่ตัวเดียว" เป็นข้อขอบเขตของรอบสร้าง — หลังรวม ใบอื่นเพิ่ม migration ต่อท้ายได้ (ticket_v2 · ticket_k12) ⇒ ตรวจว่าโฟลเดอร์ของใบนี้เป็นตัวแรกหลังฐาน
    eq(readdirSync(join(ROOT, "prisma/migrations")).filter((d) => /^\d{14}_/.test(d) && d > BASE_LAST_MIG).sort()[0], MIG_NAME, "โฟลเดอร์ใหม่ตัวแรกหลังฐาน");
  });
  await st("MG-2", "migration.sql เพิ่มอย่างเดียว: ทุกคำสั่ง = ALTER TABLE \"VesselDeckPlanVersion\" ADD COLUMN (3 ตัว: revision · lastIdemKey · lastIdemHash) · ไม่มีคำสั่งอื่น (ไม่แตะฟังก์ชัน/trigger/ตารางอื่น)", () => {
    if (!migSql) nb("migration.sql");
    const stmts = splitSql(migSql);
    const added: string[] = [], bad: string[] = [];
    for (const s of stmts) {
      const m = /^ALTER TABLE "?VesselDeckPlanVersion"? (.*)$/i.exec(s);
      if (!m) { bad.push(s.slice(0, 90)); continue; }
      for (const part of (m[1] ?? "").split(/,(?![^()]*\))/)) { const a = /^\s*ADD COLUMN (?:IF NOT EXISTS )?"?(\w+)"?/i.exec(part); if (a) added.push(a[1] ?? ""); else bad.push(`ส่วน: ${part.slice(0, 60)}`); }
    }
    eq(bad, [], "คำสั่งนอกขอบเขต");
    eq(added.sort(), ["lastIdemHash", "lastIdemKey", "revision"], "คอลัมน์ที่เพิ่ม");
  });
  await st("MG-3", "แคตตาล็อก: VesselDeckPlanVersion.revision integer NOT NULL DEFAULT 0 · lastIdemKey text NULL · lastIdemHash text NULL · ตาราง Vessel* อื่นไม่มีคอลัมน์ใหม่ (ชุดคอลัมน์ตาม L1.1)", async () => {
    needDb(); colCache.clear();
    const cs = new Map((await cols("VesselDeckPlanVersion")).map((c) => [c.column_name, c] as [string, ColRow]));
    if (!cs.has("revision") && !existsSync(join(ROOT, MIG_DIR))) nb("คอลัมน์ revision/lastIdemKey/lastIdemHash");
    const bad: string[] = [];
    for (const [n, t, nul] of NEW_COLS) { const c = cs.get(n); if (!c) { bad.push(`${n} ไม่มี`); continue; } if (c.data_type !== t) bad.push(`${n} ชนิด ${c.data_type}`); if ((c.is_nullable === "YES") !== nul) bad.push(`${n} nullable ${c.is_nullable}`); }
    if (!/^0\b/.test(cs.get("revision")?.column_default ?? "")) bad.push(`revision default ${cs.get("revision")?.column_default}`);
    eq(bad, [], "คอลัมน์");
    const counts: Record<string, number> = { Vessel: 15, VesselCabinType: 14, VesselDeckPlanVersion: 20, VesselDeck: 11, VesselCabinProfile: 11, VesselCabin: 15, VesselBerth: 13 };
    const got: Record<string, number> = {}; for (const t of TABLES) got[t] = (await cols(t)).length;
    eq(got, counts, "จำนวนคอลัมน์ต่อตาราง (L1.1 + 3 ของใบนี้)");
  });
  await st("MG-4", "schema: liveaboard.prisma model VesselDeckPlanVersion มี revision Int @default(0) · lastIdemKey String? · lastIdemHash String? · หัวไฟล์อ้างชื่อ migration ใหม่", () => {
    const s = read(F_PRISMA);
    const m = /model VesselDeckPlanVersion \{[\s\S]*?\n\}/.exec(s)?.[0] ?? "";
    if (!/\brevision\b/.test(m) && !existsSync(join(ROOT, MIG_DIR))) nb("ฟิลด์ใน liveaboard.prisma");
    const miss: string[] = [];
    if (!/^\s*revision\s+Int\s+@default\(0\)/m.test(m)) miss.push("revision Int @default(0)");
    if (!/^\s*lastIdemKey\s+String\?/m.test(m)) miss.push("lastIdemKey String?");
    if (!/^\s*lastIdemHash\s+String\?/m.test(m)) miss.push("lastIdemHash String?");
    if (!s.includes(MIG_NAME)) miss.push(`หัวไฟล์ไม่อ้าง ${MIG_NAME}`);
    eq(miss, [], "schema");
  });
  await st("MG-5", "down.sql: มีบล็อก DO กันถอยเมื่อมีแถว Vessel (แบบ liveaboard_b) + DROP COLUMN 3 ตัว · บล็อก DO ทำงานจริง (ฐานมีเรือ seed ⇒ ปฏิเสธ) · DROP 3 คอลัมน์แล้วลง migration.sql ซ้ำได้ (tx ROLLBACK)", async () => {
    needDb(); if (!downSql || !migSql) nb("down.sql/migration.sql");
    const stm = splitSql(downSql).filter((x) => !/_prisma_migrations/.test(x));
    const doBlk = stm.filter((x) => /^DO\b/i.test(x)), drops = stm.filter((x) => /DROP COLUMN/i.test(x));
    ok(doBlk.length >= 1 && /"Vessel"/.test(doBlk.join(" ")), "ไม่มีบล็อก DO ที่ตรวจตาราง Vessel");
    ok(NEW_COLS.every(([n]) => drops.join(" ").includes(n)), `DROP COLUMN ไม่ครบ: ${drops.join(" | ").slice(0, 160)}`);
    const r = await run([doBlk.join(";\n")]);
    ok(r[0] !== "", "บล็อก DO ไม่ปฏิเสธทั้งที่มีแถว Vessel");
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
    try {
      await c.query("SET lock_timeout = '20s'"); await c.query("BEGIN");
      const has = async () => (await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'VesselDeckPlanVersion' AND column_name = ANY($1::text[])`, [NEW_COLS.map((x) => x[0])])).rows[0]?.n;
      eq(await has(), 3, "ก่อนถอย");
      await c.query(drops.join(";\n")); eq(await has(), 0, "หลังถอย");
      await c.query(splitSql(migSql).join(";\n")); eq(await has(), 3, "หลังลงซ้ำ");
    } finally { try { await c.query("ROLLBACK"); } catch { /* */ } await c.end().catch(() => undefined); colCache.clear(); }
  });
  await st("MG-6", "MJ-4 แช่แข็งหลังเผยแพร่: UPDATE revision / lastIdemKey / lastIdemHash บนเวอร์ชัน PUBLISHED (RV v1) ⇒ 23001 VESSEL_PLAN_LOCKED ทีละคอลัมน์ · ตัวควบคุม: note บน PUBLISHED ผ่าน · revision บนร่างผ่าน (ROLLBACK)", async () => {
    needFx(); if (!(await hasRev())) nb(`คอลัมน์ revision (${MIG_NAME})`);
    const rv = fx(RV);
    eq(await run([upd("VesselDeckPlanVersion", `revision = revision + 1`, rv.v1.versionId), upd("VesselDeckPlanVersion", `"lastIdemKey" = 'qc'`, rv.v1.versionId), upd("VesselDeckPlanVersion", `"lastIdemHash" = 'qc'`, rv.v1.versionId),
      upd("VesselDeckPlanVersion", `note = 'qc-note'`, rv.v1.versionId), upd("VesselDeckPlanVersion", `revision = revision + 1, "lastIdemKey" = 'k'`, v2Of(rv).versionId)]), [LOCK, LOCK, LOCK, "", ""], "รหัส");
  });
  await st("MG-7", "prisma migrate diff (ฐาน → schema) ไม่เสนออะไรกับ Vessel*/TripUnit/TripDeparture นอกรายการ \"ห้ามรับ DROP\" ในหัว liveaboard.prisma (หรือ 3 ชื่อ NND ของ trips.prisma)", () => {
    needDb(); if (!existsSync(join(ROOT, MIG_DIR))) nb(`โฟลเดอร์ ${MIG_DIR}`);
    const hdr = read(F_PRISMA);
    const r = spawnSync(join(ROOT, "node_modules/.bin/prisma"), ["migrate", "diff", "--from-config-datasource", "prisma.config.ts", "--to-schema", "prisma/schema", "--script"], { cwd: ROOT, env: CHILD_ENV, encoding: "utf8", timeout: 600_000, maxBuffer: 64 * 1024 * 1024 });
    ok(r.status === 0, `diff ล้ม exit=${r.status}: ${(r.stderr ?? "").slice(-200)}`);
    const stm = splitSql(r.stdout ?? "").filter((s) => /"(Vessel\w*|TripUnit|TripDeparture)"/.test(s));
    const allowed = (s: string) => { const m = /^DROP INDEX "(\w+)"$/.exec(s) ?? /^ALTER TABLE "\w+" DROP CONSTRAINT "(\w+)"$/.exec(s); return !!m && (DRIFT_TRIPS.includes(m[1] ?? "") || hdr.includes(m[1] ?? "")); };
    eq(stm.filter((s) => !allowed(s)).map((s) => s.slice(0, 110)), [], "drift");
  });
  groupLine("MG");

  // ═══════════════ G ด่าน/สิทธิ์ ═══════════════
  section("G", "ด่าน: zod strict · ร้าน/หน่วย · ชนิดหน่วย · สิทธิ์ 2 คีย์ + การดู (OQ8)");
  const ALL_FNS: ["v" | "d", string][] = [["v", "listVessels"], ["v", "getVessel"], ["v", "createVessel"], ["v", "updateVessel"], ["v", "setVesselStatus"], ["v", "copyVessel"], ["v", "listCabinTypes"], ["v", "createCabinType"],
    ["v", "updateCabinType"], ["v", "setCabinTypeStatus"], ["v", "updateCabinProfile"], ["d", "loadDeckPlanVM"], ["d", "openDraft"], ["d", "saveDraft"], ["d", "applyTemplate"], ["d", "discardDraft"], ["d", "publishVersion"]];
  const newVessel = (code: string, o: Rec = {}): Rec => ({ unitId: uA, code, name: { th: `เรือ ${code}`, en: `Vessel ${code}` }, maxGuests: 30, photoFileIds: [], resource: { mode: "NONE" }, ...o });
  const pubIn = (versionId: string, rev: number, key: string, eff: string, o: Rec = {}): Rec => ({ unitId: uA, versionId, expectedRevision: rev, idempotencyKey: key, effectiveFrom: eff, pin: [], ...o });
  const vesselByCode = async (t: string, u: string, code: string) => (await q<{ id: string; resourceId: string | null; status: string; maxGuests: number; code: string }>(`SELECT id, "resourceId", status, "maxGuests", code FROM "Vessel" WHERE "tenantId" = $1 AND "unitId" = $2 AND code = $3`, [t, u, code]))[0] ?? null;
  await st("G-1", `zod .strict() ทุกฟังก์ชัน (${ALL_FNS.length} ตัว): คีย์เกิน ⇒ INVALID_INPUT (ก่อนด่าน) · อินพุตไม่ใช่วัตถุ ⇒ INVALID_INPUT · ไม่ throw`, async () => {
    needSetup();
    const bad: string[] = [];
    for (const [m, n] of ALL_FNS) {
      const a = await svc(m, n, OA(), { unitId: uA, __qc: 1 });
      const b = await svc(m, n, OA(), [] as unknown as Rec);
      if (a.ok !== false || a.code !== "INVALID_INPUT") bad.push(`${n} คีย์เกิน ⇒ ${fmt(a).slice(0, 80)}`);
      if (b.ok !== false || b.code !== "INVALID_INPUT") bad.push(`${n} อาร์เรย์ ⇒ ${fmt(b).slice(0, 80)}`);
    }
    eq(bad, [], "ผล");
  });
  await st("G-2", "ร้านอื่น: เจ้าของ B ขอหน่วย A ⇒ NOT_FOUND · เจ้าของ B ขอเรือ A ผ่านหน่วย B ⇒ NOT_FOUND · ตัวควบคุม: เจ้าของ A ได้เรือ RV · เจ้าของ B list หน่วย B เห็นเฉพาะ QBV", async () => {
    needFx(); const rv = fx(RV), bv = fx(BV);
    failR(await svc("v", "listVessels", OB(), { unitId: uA }), "NOT_FOUND", "B → หน่วย A");
    failR(await svc("v", "getVessel", OB(), { unitId: uB, vesselId: rv.vessel }), "NOT_FOUND", "B → เรือ A");
    okR(await svc("v", "getVessel", OA(), { unitId: uA, vesselId: rv.vessel }), "A → RV");
    const l = okR(await svc("v", "listVessels", OB(), { unitId: uB }), "B list");
    eq(asArr(l.items).map((i) => String(i.id)), [bv.vessel], "รายการของ B");
  });
  await st("G-3", "หน่วยไม่ใช่ TRIPS (SHOP ของร้าน A) ⇒ UNIT_NOT_TRIPS (listVessels · createVessel) · ไม่มีเรือเกิด", async () => {
    needFx();
    failR(await svc("v", "listVessels", OA(), { unitId: uAx }), "UNIT_NOT_TRIPS", "list");
    failR(await svc("v", "createVessel", OA(), newVessel("QNX", { unitId: uAx })), "UNIT_NOT_TRIPS", "create");
    eq(await vesselByCode(tA, uAx, "QNX"), null, "ไม่มีเรือเกิด");
  });
  await st("G-4", "STAFF ไม่มีคีย์ ⇒ FORBIDDEN: ดู (listVessels · loadDeckPlanVM) · แก้ (createVessel · saveDraft) · เผยแพร่ (publishVersion) · ไม่มีอะไรเปลี่ยน", async () => {
    needFx(); const gv = fx(GV); const ctx = cx("none"); const fp = await fpVer(gv.v1.versionId);
    failR(await svc("v", "listVessels", ctx, { unitId: uA }), "FORBIDDEN", "list");
    failR(await svc("d", "loadDeckPlanVM", ctx, { unitId: uA, vesselId: gv.vessel }), "FORBIDDEN", "VM");
    failR(await svc("v", "createVessel", ctx, newVessel("QNONE")), "FORBIDDEN", "create");
    failR(await svc("d", "saveDraft", ctx, { unitId: uA, versionId: gv.v1.versionId, expectedRevision: 0, idempotencyKey: idem(), plan: await payloadOf(gv.v1.versionId) }), "FORBIDDEN", "save");
    failR(await svc("d", "publishVersion", ctx, pubIn(gv.v1.versionId, 0, idem(), "2027-03-01")), "FORBIDDEN", "publish");
    eq([await vesselByCode(tA, uA, "QNONE"), await fpVer(gv.v1.versionId)], [null, fp], "ไม่มีอะไรเปลี่ยน");
  });
  await st("G-5", "มีแค่ trips.vessel.edit: createVessel ได้ (ร่าง v1 เกิด) · listVessels ได้ · publishVersion ⇒ FORBIDDEN (ร่างไม่เปลี่ยน)", async () => {
    needFx(); const ctx = cx("edit");
    const c = okR(await svc("v", "createVessel", ctx, newVessel("QSE1")), "create");
    okR(await svc("v", "listVessels", ctx, { unitId: uA }), "list");
    const dv = String(c.draftVersionId ?? "");
    const fp = await fpVer(dv);
    failR(await svc("d", "publishVersion", ctx, pubIn(dv, 0, idem(), "2027-03-01")), "FORBIDDEN", "publish");
    eq(await fpVer(dv), fp, "ร่างไม่เปลี่ยน");
  });
  await st("G-6", "มีแค่ trips.vessel.publish: เผยแพร่ร่าง GV ได้ · ดู getVessel ได้ · saveDraft/openDraft/createVessel ⇒ FORBIDDEN", async () => {
    needFx(); const gv = fx(GV); const ctx = cx("pub");
    okR(await svc("v", "getVessel", ctx, { unitId: uA, vesselId: gv.vessel }), "get");
    failR(await svc("d", "openDraft", ctx, { unitId: uA, vesselId: gv.vessel }), "FORBIDDEN", "openDraft");
    failR(await svc("d", "saveDraft", ctx, { unitId: uA, versionId: gv.v1.versionId, expectedRevision: await curRev(gv.v1.versionId), idempotencyKey: idem(), plan: await payloadOf(gv.v1.versionId) }), "FORBIDDEN", "save");
    failR(await svc("v", "createVessel", ctx, newVessel("QPUBX")), "FORBIDDEN", "create");
    okR(await svc("d", "publishVersion", ctx, pubIn(gv.v1.versionId, await curRev(gv.v1.versionId), idem(), "2027-03-01")), "publish");
    const v = await ver(gv.v1.versionId);
    eq([v?.status, v?.pub], ["PUBLISHED", U.pub], "สถานะ/ผู้เผยแพร่");
  });
  await st("G-7", "ดูได้ด้วย trips.product.view (list · get · VM · listCabinTypes) และ trips.departure.view (get) · แต่แก้ไม่ได้: createVessel/updateCabinProfile/openDraft ⇒ FORBIDDEN", async () => {
    needFx(); const rv = fx(RV); const p = cx("prod"), d = cx("dep");
    okR(await svc("v", "listVessels", p, { unitId: uA }), "prod list");
    okR(await svc("v", "getVessel", p, { unitId: uA, vesselId: rv.vessel }), "prod get");
    okR(await svc("d", "loadDeckPlanVM", p, { unitId: uA, vesselId: rv.vessel, versionId: rv.v1.versionId }), "prod VM");
    okR(await svc("v", "listCabinTypes", p, { unitId: uA }), "prod types");
    okR(await svc("v", "getVessel", d, { unitId: uA, vesselId: rv.vessel }), "dep get");
    failR(await svc("v", "createVessel", p, newVessel("QPRODX")), "FORBIDDEN", "prod create");
    const ck = rv.v1.cabins.D1?.cabinKey ?? "";
    const pid = (await q<{ id: string }>(`SELECT id FROM "VesselCabinProfile" WHERE "vesselId" = $1 AND "cabinKey" = $2`, [rv.vessel, ck]))[0]?.id ?? "";
    failR(await svc("v", "updateCabinProfile", p, { unitId: uA, vesselId: rv.vessel, cabinKey: ck, photoFileIds: [], features: { sizeSqm: 9 }, ensuite: true, internalNote: null, expectedUpdatedAt: await uaOf("VesselCabinProfile", pid) }), "FORBIDDEN", "prod profile");
    failR(await svc("d", "openDraft", d, { unitId: uA, vesselId: rv.vessel }), "FORBIDDEN", "dep openDraft");
  });
  await st("G-8", "resource NEW ต้องมี trips.resource.edit เพิ่ม: vessel.edit อย่างเดียว ⇒ FORBIDDEN (ไม่มีเรือ/ทรัพยากรเกิด) · vessel.edit + resource.edit ⇒ ได้ + BOAT ใหม่", async () => {
    needFx();
    const nRes = async () => n1(`SELECT count(*)::int AS n FROM "TripResource" WHERE "tenantId" = $1 AND "unitId" = $2 AND kind = 'BOAT'`, [tA, uA]);
    const n0 = await nRes();
    failR(await svc("v", "createVessel", cx("edit"), newVessel("QNEW1", { resource: { mode: "NEW" } })), "FORBIDDEN", "edit only");
    eq([await vesselByCode(tA, uA, "QNEW1"), await nRes()], [null, n0], "ไม่มีอะไรเกิด");
    okR(await svc("v", "createVessel", cx("editres"), newVessel("QNEW2", { resource: { mode: "NEW" } })), "edit+resource");
    const v = await vesselByCode(tA, uA, "QNEW2");
    ok(v?.resourceId, "เรือไม่ผูกทรัพยากรใหม่"); eq(await nRes(), n0 + 1, "BOAT ใหม่ 1 แถว");
  });
  await st("G-9", "ผู้ถูกจำกัดหน่วย (unitAccess = [uA2] · มีทุกคีย์): หน่วย uA ⇒ NOT_FOUND (list · get · publish) · ตัวควบคุม: สร้างเรือในหน่วย uA2 ได้", async () => {
    needFx(); const rv = fx(RV), pv = fx(PV1); const ctx = cx("u2");
    failR(await svc("v", "listVessels", ctx, { unitId: uA }), "NOT_FOUND", "list");
    failR(await svc("v", "getVessel", ctx, { unitId: uA, vesselId: rv.vessel }), "NOT_FOUND", "get");
    failR(await svc("d", "publishVersion", ctx, pubIn(v2Of(pv).versionId, 0, idem(), "2027-03-01")), "NOT_FOUND", "publish");
    okR(await svc("v", "createVessel", ctx, newVessel("QU2", { unitId: uA2 })), "สร้างใน uA2");
  });
  await st("G-10", `ทะเบียนสิทธิ์: PERMISSION_KEYS มี ${PERM_EDIT} + ${PERM_PUB} · trips.resource.edit ยังอยู่`, () => {
    const keys = [...((PERMI.mod?.PERMISSION_KEYS as Set<string> | undefined) ?? new Set<string>())];
    ok(keys.includes("trips.resource.edit"), "ไม่มี trips.resource.edit (ทะเบียนเดิม)");
    if (!keys.includes(PERM_EDIT) && !BUILT) nb("คีย์สิทธิ์ trips.vessel.*");
    eq([PERM_EDIT, PERM_PUB].filter((k) => !keys.includes(k)), [], "คีย์ที่ขาด");
  });
  groupLine("G");

  // ═══════════════ V เรือ ═══════════════
  section("V", "เรือ: สร้าง · XH-6 ผูกทรัพยากร · แก้ (code แก้ไม่ได้) · m4 · W28 · เก็บ · คัดลอก");
  await st("V-1", "createVessel: {id, draftVersionId} · Vessel ACTIVE · ร่าง v1 (DRAFT · version 1 · ว่าง · revision 0 · basedOn null) ในธุรกรรมเดียว (OQ9) · audit อ้าง id เรือ · resource NONE ⇒ resourceId null", async () => {
    needFx();
    const r = okR(await svc("v", "createVessel", OA(), newVessel("QV1")), "create");
    const v = await vesselByCode(tA, uA, "QV1");
    eq([v?.id, v?.status, v?.resourceId], [r.id, "ACTIVE", null], "เรือ");
    const d = await ver(String(r.draftVersionId));
    eq([d?.status, d?.version, d?.base, d?.revision], ["DRAFT", 1, null, 0], "ร่าง v1");
    eq(await n1(`SELECT (SELECT count(*) FROM "VesselDeck" WHERE "versionId" = $1) + (SELECT count(*) FROM "VesselCabin" WHERE "versionId" = $1)::int AS n`, [String(r.draftVersionId)]), 0, "ร่างว่าง");
    ok(await n1(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND "targetId" = $2`, [tA, String(r.id)]) >= 1, "ไม่มี audit ของเรือ");
  });
  await st("V-2", "รหัสซ้ำในหน่วยเดียวกัน ⇒ DUPLICATE_CODE (ไม่มีแถวที่ 2) · รหัสเดียวกันในหน่วยอื่น (uA2) ได้ (ตัวควบคุม)", async () => {
    needFx();
    failR(await svc("v", "createVessel", OA(), newVessel("QRV")), "DUPLICATE_CODE", "ซ้ำ");
    eq(await n1(`SELECT count(*)::int AS n FROM "Vessel" WHERE "tenantId" = $1 AND "unitId" = $2 AND code = 'QRV'`, [tA, uA]), 1, "แถว QRV");
    okR(await svc("v", "createVessel", OA(), newVessel("QRV", { unitId: uA2 })), "หน่วยอื่น");
  });
  await st("V-3", "XH-6 LINK: ทรัพยากรหน่วยอื่น · ไม่ใช่ BOAT · ปิดใช้ · ร้านอื่น ⇒ RESOURCE_INVALID (ไม่มีเรือเกิด) · ตัวควบคุม: BOAT หน่วยเดียวกัน ACTIVE ว่าง ⇒ ผูกได้", async () => {
    needFx();
    const bad: string[] = [];
    for (const [code, rid0] of [["QL1", RES.u2], ["QL2", RES.van], ["QL3", RES.off], ["QL4", RES.b]] as const) {
      const r = await svc("v", "createVessel", OA(), newVessel(code, { resource: { mode: "LINK", resourceId: rid0 } }));
      if (r.ok !== false || r.code !== "RESOURCE_INVALID") bad.push(`${code} ⇒ ${fmt(r).slice(0, 80)}`);
      if (await vesselByCode(tA, uA, code)) bad.push(`${code} เรือเกิด`);
    }
    eq(bad, [], "ทางที่ต้องปฏิเสธ");
    okR(await svc("v", "createVessel", OA(), newVessel("QL5", { resource: { mode: "LINK", resourceId: RES.boat } })), "ผูกได้");
    eq((await vesselByCode(tA, uA, "QL5"))?.resourceId, RES.boat, "resourceId");
  });
  await st("V-4", "XH-6 ทรัพยากรที่ผูกเรือลำอื่นแล้ว (RV ผูก linked) ⇒ RESOURCE_TAKEN · ไม่มีเรือเกิด · RV ยังผูกเดิม", async () => {
    needFx(); const rv = fx(RV);
    failR(await svc("v", "createVessel", OA(), newVessel("QL6", { resource: { mode: "LINK", resourceId: RES.linked } })), "RESOURCE_TAKEN", "taken");
    eq([await vesselByCode(tA, uA, "QL6"), (await q<{ r: string }>(`SELECT "resourceId" AS r FROM "Vessel" WHERE id = $1`, [rv.vessel]))[0]?.r], [null, RES.linked], "สถานะ");
  });
  await st("V-5", "resource NEW (เจ้าของ): สร้าง TripResource BOAT ACTIVE หน่วยเดียวกัน ชื่อ = ชื่อเรือ (th หรือ en) ในธุรกรรมเดียว · Vessel.resourceId ชี้แถวนั้น", async () => {
    needFx();
    okR(await svc("v", "createVessel", OA(), newVessel("QN3", { resource: { mode: "NEW" } })), "create NEW");
    const v = await vesselByCode(tA, uA, "QN3");
    const r = (await q<{ kind: string; active: boolean; name: string; unitId: string; tenantId: string }>(`SELECT kind, active, name, "unitId", "tenantId" FROM "TripResource" WHERE id = $1`, [v?.resourceId ?? ""]))[0];
    eq([r?.kind, r?.active, r?.unitId, r?.tenantId], ["BOAT", true, uA, tA], "ทรัพยากร");
    ok(r && ["เรือ QN3", "Vessel QN3"].includes(r.name), `ชื่อทรัพยากร ${r?.name}`);
  });
  await st("V-6", "updateVessel: ส่ง code ⇒ INVALID_INPUT (OQ11 · code ไม่เปลี่ยน) · expectedUpdatedAt เก่า ⇒ STALE · ตัวควบคุม: แก้ชื่อได้ + คืน updatedAt ใหม่", async () => {
    needFx();
    const v = await vesselByCode(tA, uA, "QV1"); if (!v) { needFn("v", "createVessel"); throw new AssertFail("ไม่มีเรือ QV1 (V-1)"); }
    const u0 = await uaOf("Vessel", v.id);
    failR(await svc("v", "updateVessel", OA(), { unitId: uA, vesselId: v.id, expectedUpdatedAt: u0, code: "QV1X" }), "INVALID_INPUT", "code");
    const r = okR(await svc("v", "updateVessel", OA(), { unitId: uA, vesselId: v.id, expectedUpdatedAt: u0, name: { th: "เรือใหม่", en: "New name" } }), "แก้ชื่อ");
    ok(r.updatedAt, "ไม่คืน updatedAt");
    failR(await svc("v", "updateVessel", OA(), { unitId: uA, vesselId: v.id, expectedUpdatedAt: u0, name: { th: "ทับ", en: "Over" } }), "STALE", "เก่า");
    const row = (await q<{ code: string; th: string }>(`SELECT code, name->>'th' AS th FROM "Vessel" WHERE id = $1`, [v.id]))[0];
    eq([row?.code, row?.th], ["QV1", "เรือใหม่"], "แถว");
  });
  await st("V-7", "m4: maxGuests < sellableBerthCount ของเวอร์ชัน PUBLISHED (DV v1 = 20) ⇒ OVER_MAX_GUESTS {details.versions ไม่ว่าง} ไม่เปลี่ยน · ตัวควบคุม: = 20 ได้ (ร่างเกินไม่บล็อก · MN-10) แล้วคืน 24", async () => {
    needFx(); const dv = fx(DV);
    const r = failR(await svc("v", "updateVessel", OA(), { unitId: uA, vesselId: dv.vessel, expectedUpdatedAt: await uaOf("Vessel", dv.vessel), maxGuests: 19 }), "OVER_MAX_GUESTS", "19");
    const vs = R(r.details).versions; ok(Array.isArray(vs) && vs.length > 0, `details.versions ว่าง: ${fmt(r.details)}`);
    eq((await vesselByCode(tA, uA, "QDV"))?.maxGuests, 24, "ไม่เปลี่ยน");
    okR(await svc("v", "updateVessel", OA(), { unitId: uA, vesselId: dv.vessel, expectedUpdatedAt: await uaOf("Vessel", dv.vessel), maxGuests: 20 }), "20");
    okR(await svc("v", "updateVessel", OA(), { unitId: uA, vesselId: dv.vessel, expectedUpdatedAt: await uaOf("Vessel", dv.vessel), maxGuests: 24 }), "คืน 24");
  });
  await st("V-8", "W28 (⚖️ เตือนไม่บล็อก): licenceCapacity 10 < เตียงขายได้ 20 ⇒ ok:true + ผลมีคำ \"W28\" (OC-4) · ค่าถูกบันทึก", async () => {
    needFx(); const dv = fx(DV);
    const r = okR(await svc("v", "updateVessel", OA(), { unitId: uA, vesselId: dv.vessel, expectedUpdatedAt: await uaOf("Vessel", dv.vessel), licenceCapacity: 10 }), "W28");
    ok(JSON.stringify(r).includes("W28"), `ผลไม่มีคำเตือน W28: ${fmt(r)}`);
    eq((await q<{ l: number }>(`SELECT "licenceCapacity" AS l FROM "Vessel" WHERE id = $1`, [dv.vessel]))[0]?.l, 10, "บันทึก");
  });
  await st("V-9", "setVesselStatus ARCHIVED เมื่อมีรอบอนาคต (OPEN) ⇒ VESSEL_IN_USE {departureIds มี id} · รอบ CANCELLED ⇒ เก็บได้ · listVessels ค่าเริ่มไม่เห็น · includeArchived เห็น", async () => {
    needFx();
    const v = await vesselByCode(tA, uA, "QV1"); if (!v) { needFn("v", "setVesselStatus"); throw new AssertFail("ไม่มีเรือ QV1"); }
    const dep = depRow(tA, uA, { vesselId: v.id }); await insertRow(pool, "TripDeparture", dep);
    const r = failR(await svc("v", "setVesselStatus", OA(), { unitId: uA, vesselId: v.id, status: "ARCHIVED", expectedUpdatedAt: await uaOf("Vessel", v.id) }), "VESSEL_IN_USE", "มีรอบ");
    ok(JSON.stringify(r.details ?? null).includes(String(dep.id)), `details ไม่มี departureId: ${fmt(r.details)}`);
    await pool.query(`UPDATE "TripDeparture" SET status = 'CANCELLED' WHERE id = $1`, [dep.id]);
    okR(await svc("v", "setVesselStatus", OA(), { unitId: uA, vesselId: v.id, status: "ARCHIVED", expectedUpdatedAt: await uaOf("Vessel", v.id) }), "เก็บ");
    const ids = async (inc: boolean) => asArr(okR(await svc("v", "listVessels", OA(), inc ? { unitId: uA, includeArchived: true } : { unitId: uA }), "list").items).map((i) => String(i.id));
    eq([(await ids(false)).includes(v.id), (await ids(true)).includes(v.id)], [false, true], "list");
  });
  await st("V-10", "XH-6: ปลดการผูกทรัพยากร (resource NONE) ของเรือที่มีรอบอนาคต ⇒ VESSEL_IN_USE · resourceId ไม่เปลี่ยน · ตัวควบคุม: เรือไม่มีรอบ ปลดได้", async () => {
    needFx();
    const v = await vesselByCode(tA, uA, "QL5"); if (!v) { needFn("v", "updateVessel"); throw new AssertFail("ไม่มีเรือ QL5 (V-3)"); }
    const dep = depRow(tA, uA, { vesselId: v.id }); await insertRow(pool, "TripDeparture", dep);
    failR(await svc("v", "updateVessel", OA(), { unitId: uA, vesselId: v.id, expectedUpdatedAt: await uaOf("Vessel", v.id), resource: { mode: "NONE" } }), "VESSEL_IN_USE", "มีรอบ");
    eq((await vesselByCode(tA, uA, "QL5"))?.resourceId, RES.boat, "ยังผูก");
    await pool.query(`DELETE FROM "TripDeparture" WHERE id = $1`, [dep.id]);
    okR(await svc("v", "updateVessel", OA(), { unitId: uA, vesselId: v.id, expectedUpdatedAt: await uaOf("Vessel", v.id), resource: { mode: "NONE" } }), "ปลดได้");
    eq((await vesselByCode(tA, uA, "QL5"))?.resourceId, null, "ปลดแล้ว");
  });
  await st("V-11", "copyVessel(RV จาก v1 20 เตียง): ร่างใหม่ 20 เตียง · กุญแจเคบิน/เตียงใหม่ทั้งหมด (ไม่ซ้ำต้นทาง) · basedOnVersionId null · โปรไฟล์ใหม่ 10 แถว · ประเภทร่วม S ใช้ตัวเดิม · ประเภทเฉพาะเรือ M/D ถูกคัดลอกผูกเรือใหม่ (OQ6) · ไม่ผูกทรัพยากร", async () => {
    needFx(); const rv = fx(RV);
    const r = okR(await svc("v", "copyVessel", OA(), { unitId: uA, sourceVesselId: rv.vessel, fromVersionId: rv.v1.versionId, code: "QCPY", name: { th: "สำเนา", en: "Copy" } }), "copy");
    const nv = String(r.id), nd = String(r.draftVersionId);
    const d = await ver(nd); eq([d?.status, d?.base], ["DRAFT", null], "ร่าง");
    const cabs = await cabinsOf(nd), bs = await berthsOf(nd);
    eq([cabs.length, bs.length], [10, 20], "จำนวน");
    const src = await everKeys(rv.vessel);
    eq([cabs.filter((c) => src.cabin.has(c.cabinKey)).length, bs.filter((b) => src.berth.has(b.berthKey)).length], [0, 0], "กุญแจซ้ำต้นทาง");
    eq(await n1(`SELECT count(*)::int AS n FROM "VesselCabinProfile" WHERE "vesselId" = $1`, [nv]), 10, "โปรไฟล์");
    const types = await q<{ id: string; code: string; vesselId: string | null }>(`SELECT id, code, "vesselId" FROM "VesselCabinType" WHERE id = ANY($1::text[])`, [[...new Set(cabs.map((c) => c.cabinTypeId))]]);
    const byCode = Object.fromEntries(types.map((t) => [t.code, t] as [string, typeof t]));
    eq([byCode.S?.id, byCode.M?.vesselId, byCode.D?.vesselId, byCode.M?.id === TY.rvM, byCode.D?.id === TY.rvD], [TY.S, nv, nv, false, false], "ประเภท");
    eq((await q<{ r: string | null }>(`SELECT "resourceId" AS r FROM "Vessel" WHERE id = $1`, [nv]))[0]?.r, null, "resourceId");
  });
  groupLine("V");

  // ═══════════════ C ประเภท/โปรไฟล์ ═══════════════
  section("C", "ประเภทเคบิน (เพิ่ม/แก้/เลิกใช้ · ไม่มีลบ) · หน้าตาเคบิน · m11/MN-8 รูป · MN-7");
  const typeId = async (code: string, vesselId: string | null) => (await q<{ id: string }>(`SELECT id FROM "VesselCabinType" WHERE "tenantId" = $1 AND "unitId" = $2 AND code = $3 AND "vesselId" IS NOT DISTINCT FROM $4`, [tA, uA, code, vesselId]))[0]?.id ?? "";
  const newType = (code: string, vesselId: string | null): Rec => ({ unitId: uA, vesselId, code, name: { th: `ประเภท ${code}`, en: `Type ${code}` }, photoFileIds: [], sortOrder: 1 });
  await st("C-1", "createCabinType: ใช้ร่วม QS ได้ · ซ้ำ ⇒ DUPLICATE_CODE · (ORACLE-EDIT L1.2b) เฉพาะเรือ RV รหัส QS ⇒ DUPLICATE_CODE · เฉพาะเรือ QV ได้ · ซ้ำ ⇒ DUPLICATE_CODE · ใช้ร่วม QV ⇒ DUPLICATE_CODE · listCabinTypes เห็นทั้งสอง", async () => {
    needFx(); const rv = fx(RV);
    okR(await svc("v", "createCabinType", OA(), newType("QS", null)), "ร่วม");
    failR(await svc("v", "createCabinType", OA(), newType("QS", null)), "DUPLICATE_CODE", "ร่วมซ้ำ");
    // ORACLE-EDIT(L1.2b · ผู้คุมสั่ง r4): มติใหม่ — createCabinType รหัสซ้ำข้ามขอบเขต (ใช้ร่วม ↔ เฉพาะเรือ) ⇒ DUPLICATE_CODE ทั้งสองทิศ (เดิม: เฉพาะเรือใช้ QS ซ้ำใช้ร่วมได้)
    failR(await svc("v", "createCabinType", OA(), newType("QS", rv.vessel)), "DUPLICATE_CODE", "เฉพาะเรือซ้ำรหัสใช้ร่วม"); // ORACLE-EDIT(L1.2b)
    okR(await svc("v", "createCabinType", OA(), newType("QV", rv.vessel)), "เฉพาะเรือ"); // ORACLE-EDIT(L1.2b)
    failR(await svc("v", "createCabinType", OA(), newType("QV", rv.vessel)), "DUPLICATE_CODE", "เฉพาะเรือซ้ำ");
    failR(await svc("v", "createCabinType", OA(), newType("QV", null)), "DUPLICATE_CODE", "ใช้ร่วมซ้ำรหัสเฉพาะเรือ"); // ORACLE-EDIT(L1.2b)
    const ids = asArr(okR(await svc("v", "listCabinTypes", OA(), { unitId: uA }), "list").items).map((i) => String(i.id));
    eq([ids.includes(await typeId("QS", null)), ids.includes(await typeId("QV", rv.vessel))], [true, true], "list"); // ORACLE-EDIT(L1.2b)
  });
  await st("C-2", "updateCabinType เปลี่ยน vesselId ของประเภทที่มีเคบินอ้าง (S ใช้ร่วม → OV) ⇒ CABIN_TYPE_IN_USE (ไม่เปลี่ยน) · ตัวควบคุม: ประเภทใหม่ไม่มีใครใช้ (QZ) ย้ายไปผูก RV ได้", async () => {
    needFx(); const ov = fx(OV), rv = fx(RV);
    failR(await svc("v", "updateCabinType", OA(), { unitId: uA, cabinTypeId: TY.S, expectedUpdatedAt: await uaOf("VesselCabinType", TY.S ?? ""), vesselId: ov.vessel }), "CABIN_TYPE_IN_USE", "มีเคบินอ้าง");
    eq((await q<{ v: string | null }>(`SELECT "vesselId" AS v FROM "VesselCabinType" WHERE id = $1`, [TY.S]))[0]?.v, null, "S ยังใช้ร่วม");
    okR(await svc("v", "createCabinType", OA(), newType("QZ", null)), "สร้าง QZ");
    const qz = await typeId("QZ", null);
    okR(await svc("v", "updateCabinType", OA(), { unitId: uA, cabinTypeId: qz, expectedUpdatedAt: await uaOf("VesselCabinType", qz), vesselId: rv.vessel }), "ย้าย QZ");
    eq((await q<{ v: string | null }>(`SELECT "vesselId" AS v FROM "VesselCabinType" WHERE id = $1`, [qz]))[0]?.v, rv.vessel, "QZ ผูก RV");
  });
  await st("C-3", "เลิกใช้แทนลบ: setCabinTypeStatus ARCHIVED ได้ (แถวยังอยู่) · โมดูล vessel.ts ไม่ส่งออกฟังก์ชันลบประเภท (delete/remove/destroy*CabinType)", async () => {
    needFx();
    const qz = await typeId("QZ", fx(RV).vessel); if (!qz) { needFn("v", "setCabinTypeStatus"); throw new AssertFail("ไม่มี QZ (C-2)"); }
    okR(await svc("v", "setCabinTypeStatus", OA(), { unitId: uA, cabinTypeId: qz, status: "ARCHIVED", expectedUpdatedAt: await uaOf("VesselCabinType", qz) }), "archive");
    eq((await q<{ s: string }>(`SELECT status AS s FROM "VesselCabinType" WHERE id = $1`, [qz]))[0]?.s, "ARCHIVED", "สถานะ");
    eq(Object.keys(VES ?? {}).filter((k) => /^(delete|remove|destroy|purge)\w*CabinType/i.test(k)), [], "ฟังก์ชันลบ");
  });
  await st("C-4", "listCabinTypes ของหน่วย uA ไม่มีประเภทของหน่วย uA2 / ร้าน B", async () => {
    needFx();
    const ids = asArr(okR(await svc("v", "listCabinTypes", OA(), { unitId: uA }), "list").items).map((i) => String(i.id));
    eq([ids.includes(TY.U2 ?? ""), ids.includes(TY.B ?? ""), ids.includes(TY.S ?? "")], [false, false, true], "รายการ");
  });
  const profileOf = async (vesselId: string, cabinKey: string) => (await q<{ id: string; photos: string[]; features: Rec | null; ensuite: boolean; note: string | null }>(`SELECT id, "photoFileIds" AS photos, features, ensuite, "internalNote" AS note FROM "VesselCabinProfile" WHERE "vesselId" = $1 AND "cabinKey" = $2`, [vesselId, cabinKey]))[0] ?? null;
  const NOTE = `QCNOTE-${hex(4)}`;
  await st("C-5", "updateCabinProfile (D1 ของ RV): มีผลทุกเวอร์ชันทันที (M6) — loadDeckPlanVM ของ v1 (PUBLISHED) และ v2 (ร่าง) เห็น sizeSqm ใหม่ · รูปของร้าน (ATTACHMENT image/* สาธารณะ) ผ่าน · expectedUpdatedAt เก่า ⇒ STALE", async () => {
    needFx(); const rv = fx(RV); const ck = rv.v1.cabins.D1?.cabinKey ?? "";
    const p0 = await profileOf(rv.vessel, ck); if (!p0) throw new AssertFail("ไม่มีโปรไฟล์ D1");
    const u0 = await uaOf("VesselCabinProfile", p0.id);
    okR(await svc("v", "updateCabinProfile", OA(), { unitId: uA, vesselId: rv.vessel, cabinKey: ck, photoFileIds: [FILE.img], features: { sizeSqm: 17.25, windowKind: "porthole" }, ensuite: false, internalNote: NOTE, expectedUpdatedAt: u0 }), "update");
    const p1 = await profileOf(rv.vessel, ck);
    eq([p1?.photos, R(p1?.features).sizeSqm, p1?.ensuite, p1?.note], [[FILE.img], 17.25, false, NOTE], "แถว");
    for (const vid of [rv.v1.versionId, v2Of(rv).versionId]) ok(JSON.stringify(okR(await svc("d", "loadDeckPlanVM", OA(), { unitId: uA, vesselId: rv.vessel, versionId: vid }), "VM")).includes("17.25"), `VM ${vid} ไม่เห็น sizeSqm ใหม่`);
    failR(await svc("v", "updateCabinProfile", OA(), { unitId: uA, vesselId: rv.vessel, cabinKey: ck, photoFileIds: [], features: { sizeSqm: 1 }, ensuite: true, internalNote: null, expectedUpdatedAt: u0 }), "STALE", "เก่า");
  });
  await st("C-6", "m11 + MN-8 รูป ⇒ FILE_INVALID {fileIds}: ไฟล์ร้านอื่น · LOGO · ไฟล์ส่วนตัว (path private) · ATTACHMENT ที่ไม่ใช่ image/* (PDF) · โปรไฟล์ไม่เปลี่ยน · createVessel ด้วยไฟล์ร้านอื่น ⇒ FILE_INVALID ไม่มีเรือเกิด", async () => {
    needFx(); const rv = fx(RV); const ck = rv.v1.cabins.D2?.cabinKey ?? "";
    const p0 = await profileOf(rv.vessel, ck); if (!p0) throw new AssertFail("ไม่มีโปรไฟล์ D2");
    const bad: string[] = [];
    for (const [tag, f] of [["ร้านอื่น", FILE.b], ["LOGO", FILE.logo], ["ส่วนตัว", FILE.priv], ["PDF", FILE.pdf]] as const) {
      const r = await svc("v", "updateCabinProfile", OA(), { unitId: uA, vesselId: rv.vessel, cabinKey: ck, photoFileIds: [FILE.img, f], features: { sizeSqm: 11 }, ensuite: true, internalNote: null, expectedUpdatedAt: await uaOf("VesselCabinProfile", p0.id) });
      if (r.ok !== false || r.code !== "FILE_INVALID" || !JSON.stringify(r.details ?? null).includes(f)) bad.push(`${tag} ⇒ ${fmt(r).slice(0, 90)}`);
    }
    eq(bad, [], "ผล");
    eq((await profileOf(rv.vessel, ck))?.photos, p0.photos, "โปรไฟล์ไม่เปลี่ยน");
    failR(await svc("v", "createVessel", OA(), newVessel("QFB", { photoFileIds: [FILE.b] })), "FILE_INVALID", "create");
    eq(await vesselByCode(tA, uA, "QFB"), null, "ไม่มีเรือเกิด");
  });
  await st("C-7", "MN-7: internalNote ของโปรไฟล์ไม่ออก VM ของผู้ดูอย่างเดียว (trips.product.view) · ผู้มี vessel.edit เห็น (ตัวควบคุม)", async () => {
    needFx(); const rv = fx(RV);
    if ((await profileOf(rv.vessel, rv.v1.cabins.D1?.cabinKey ?? ""))?.note !== NOTE) { needFn("v", "updateCabinProfile"); throw new AssertFail("ไม่มี internalNote (C-5)"); }
    const ed = JSON.stringify(okR(await svc("d", "loadDeckPlanVM", cx("edit"), { unitId: uA, vesselId: rv.vessel, versionId: rv.v1.versionId }), "edit VM"));
    const vw = JSON.stringify(okR(await svc("d", "loadDeckPlanVM", cx("prod"), { unitId: uA, vesselId: rv.vessel, versionId: rv.v1.versionId }), "prod VM"));
    eq([ed.includes(NOTE), vw.includes(NOTE)], [true, false], "edit เห็น · prod ไม่เห็น");
  });
  groupLine("C");

  // ═══════════════ D ร่าง ═══════════════
  section("D", "ร่าง: เปิด · แม่แบบ · saveDraft ทั้งผัง · กุญแจ · ข้อผิดบล็อกบันทึก vs เผยแพร่ · CAS revision · คีย์กันซ้ำ · ทิ้งร่าง");
  let dvDraft = "";
  await st("D-1", "openDraft(DV ไม่มีร่าง · ไม่ระบุ from) ⇒ created:true · version 2 · basedOn = v1 (PUBLISHED ล่าสุด) · effectiveFrom null · revision 0 · id ใหม่ · cabinKey/berthKey→sortKey/code ชุดเดิม", async () => {
    needFx(); const dv = fx(DV);
    const r = okR(await svc("d", "openDraft", OA(), { unitId: uA, vesselId: dv.vessel }), "open");
    eq(r.created, true, "created"); dvDraft = String(r.versionId);
    const d = await ver(dvDraft); eq([d?.status, d?.version, d?.base, d?.eff, d?.revision], ["DRAFT", 2, dv.v1.versionId, null, 0], "ร่าง");
    const [c0, c1, b0, b1] = [await cabinsOf(dv.v1.versionId), await cabinsOf(dvDraft), await berthsOf(dv.v1.versionId), await berthsOf(dvDraft)];
    eq(c1.map((c) => `${c.code}:${c.cabinKey}`).sort(), c0.map((c) => `${c.code}:${c.cabinKey}`).sort(), "เคบิน");
    eq(b1.map((b) => `${b.berthKey}:${b.sortKey}:${b.code}`).sort(), b0.map((b) => `${b.berthKey}:${b.sortKey}:${b.code}`).sort(), "เตียง");
    const old = new Set([...c0.map((c) => c.id), ...b0.map((b) => b.id)]);
    eq([...c1, ...b1].filter((x) => old.has(x.id)).length, 0, "id ซ้ำต้นทาง");
  });
  const needDvDraft = () => { if (!dvDraft) { needFn("d", "openDraft"); throw new AssertFail("ไม่มีร่าง DV (D-1)"); } return dvDraft; };
  await st("D-2", "openDraft ซ้ำบนเรือที่มีร่าง ⇒ คืนร่างเดิม created:false (ไม่ใช่ข้อผิด) · ยังมีร่างเดียว", async () => {
    needFx(); const dv = fx(DV); const id = needDvDraft();
    const r = okR(await svc("d", "openDraft", OA(), { unitId: uA, vesselId: dv.vessel }), "open ซ้ำ");
    eq([r.versionId, r.created, (await draftsOf(dv.vessel)).length], [id, false, 1], "ผล");
  });
  await st("D-3", "XH-2: openDraft fromVersionId ของเรือลำอื่น (DV v1 → XV) ⇒ NOT_FOUND|INVALID_INPUT ไม่มีร่างเกิด · ตัวควบคุม: XV ไม่ระบุ from ⇒ created:true", async () => {
    needFx(); const xv = fx(XV), dv = fx(DV);
    failR(await svc("d", "openDraft", OA(), { unitId: uA, vesselId: xv.vessel, fromVersionId: dv.v1.versionId }), ["NOT_FOUND", "INVALID_INPUT"], "ข้ามลำ");
    eq((await draftsOf(xv.vessel)).length, 0, "ไม่มีร่าง");
    eq(okR(await svc("d", "openDraft", OA(), { unitId: uA, vesselId: xv.vessel }), "open").created, true, "created");
  });
  await st("D-4", "MN-9: openDraft ∥ openDraft พร้อมกันบนเรือไม่มีร่าง (YV) ⇒ ทั้งคู่ ok versionId เดียวกัน · created:true ตัวเดียว · ร่างในฐาน 1 แถว (ชน unique ร่าง ⇒ คืนร่างเดิม)", async () => {
    needFx(); const yv = fx(YV);
    needFn("d", "openDraft");
    const [a, b] = await Promise.all([svc("d", "openDraft", OA(), { unitId: uA, vesselId: yv.vessel }), svc("d", "openDraft", OA(), { unitId: uA, vesselId: yv.vessel })]);
    okR(a, "A"); okR(b, "B");
    eq([a.versionId === b.versionId, [a.created, b.created].filter((x) => x === true).length, (await draftsOf(yv.vessel)).length], [true, 1, 1], "ผล");
  });
  const tplVessels: Record<number, string> = {};
  await st("D-5", "applyTemplate 6/8/10/12 บนร่างว่างของเรือใหม่ (OQ5 · SN-11): 1 ดาดฟ้า · N เคบิน C1…CN TWIN_OR_DOUBLE sellPerBerth=false ประเภทที่เลือก · 2N เตียง SINGLE ขายได้ · sortKey ไม่ซ้ำ · validatePlan ไม่มี ERROR · revision 1", async () => {
    needFx();
    const vp = fnOf(CORE, "validatePlan", "plan-core") as (p: Rec, o: Rec) => Rec[];
    const bad: string[] = [];
    for (const n of [6, 8, 10, 12]) {
      const c = okR(await svc("v", "createVessel", OA(), newVessel(`QT${n}`)), `create ${n}`);
      const vid = String(c.draftVersionId); tplVessels[n] = vid;
      const r = await svc("d", "applyTemplate", OA(), { unitId: uA, versionId: vid, expectedRevision: 0, idempotencyKey: idem(), template: n, cabinTypeId: TY.S });
      if (r.ok !== true) { bad.push(`${n}: ${fmt(r).slice(0, 80)}`); continue; }
      const decks = await q<{ id: string; sortOrder: number }>(`SELECT id, "sortOrder" FROM "VesselDeck" WHERE "versionId" = $1`, [vid]);
      const cabs = await cabinsOf(vid), bs = await berthsOf(vid);
      if (decks.length !== 1) bad.push(`${n}: ดาดฟ้า ${decks.length}`);
      if (cabs.length !== n || bs.length !== 2 * n) bad.push(`${n}: เคบิน ${cabs.length} เตียง ${bs.length}`);
      const codes = cabs.map((x) => x.code).sort(); const want = Array.from({ length: n }, (_, i) => `C${i + 1}`).sort();
      if (!isDeepStrictEqual(codes, want)) bad.push(`${n}: รหัส ${codes.join(",")}`);
      if (cabs.some((x) => x.bedType !== "TWIN_OR_DOUBLE" || x.sellPerBerth || x.cabinTypeId !== TY.S)) bad.push(`${n}: เคบินผิดรูป`);
      if (bs.some((x) => x.bedKind !== "SINGLE" || !x.sellable)) bad.push(`${n}: เตียงผิดรูป`);
      if (new Set(bs.map((x) => x.sortKey)).size !== bs.length) bad.push(`${n}: sortKey ซ้ำ`);
      const plan = { vesselId: String(c.id), decks: decks.map((d) => ({ id: d.id, sortOrder: d.sortOrder })), cabins: cabs.map((x) => ({ ...x })), berths: (await q(`SELECT id, "cabinId", "berthKey", code, "sortOrder", "bedKind", sellable FROM "VesselBerth" WHERE "versionId" = $1`, [vid])).map((x) => ({ ...x })) };
      const errs = vp(plan, { maxGuests: 30, cabinTypes: [{ id: TY.S, code: "S", vesselId: null, status: "ACTIVE" }] }).filter((i) => i.level === "ERROR").map((i) => String(i.code));
      if (errs.length) bad.push(`${n}: validatePlan ${errs.join(",")}`);
      if ((await ver(vid))?.revision !== 1) bad.push(`${n}: revision ${(await ver(vid))?.revision}`);
    }
    eq(bad, [], "แม่แบบ");
  });
  await st("D-6", "applyTemplate บนร่างไม่ว่าง ⇒ DRAFT_NOT_EMPTY (ร่างไม่เปลี่ยน) · template 7 ⇒ INVALID_INPUT", async () => {
    needFx(); const vid = tplVessels[6]; if (!vid) { needFn("d", "applyTemplate"); throw new AssertFail("ไม่มีร่างแม่แบบ 6 (D-5)"); }
    const fp = await fpVer(vid);
    failR(await svc("d", "applyTemplate", OA(), { unitId: uA, versionId: vid, expectedRevision: await curRev(vid), idempotencyKey: idem(), template: 8, cabinTypeId: TY.S }), "DRAFT_NOT_EMPTY", "ไม่ว่าง");
    failR(await svc("d", "applyTemplate", OA(), { unitId: uA, versionId: vid, expectedRevision: await curRev(vid), idempotencyKey: idem(), template: 7, cabinTypeId: TY.S }), "INVALID_INPUT", "7");
    eq(await fpVer(vid), fp, "ไม่เปลี่ยน");
  });
  const saveIn = (versionId: string, rev: number, key: string, plan: Payload, o: Rec = {}): Rec => ({ unitId: uA, versionId, expectedRevision: rev, idempotencyKey: key, plan, ...o });
  await st("D-7", "saveDraft เพิ่มเคบิน N1 (tempId) + 2 เตียง: revision +1 · replayed false · cabinKey/berthKey ใหม่ที่เรือไม่เคยใช้ · sortKey = berthSortKey(ดาดฟ้า, 9, i) · โปรไฟล์ของกุญแจใหม่เกิด · แถวเดิม id/กุญแจคงเดิม", async () => {
    needFx(); const dv = fx(DV); const vid = needDvDraft();
    const bsk = fnOf(CORE, "berthSortKey", "plan-core") as (a: number, b: number, c: number) => string;
    const before = await everKeys(dv.vessel), r0 = await curRev(vid), p = await payloadOf(vid);
    const deck = p.decks[0] ?? {}; const deckSort = Number(deck.sortOrder);
    p.cabins.push({ tempId: "tc1", deckId: deck.id, code: "N1", cabinTypeId: TY.S, bedType: "BUNK", sellPerBerth: true, sortOrder: 9, layout: { x: 4, y: 0, w: 2, h: 1 } });
    p.berths.push({ tempId: "tb1", cabinId: "tc1", code: "ล่าง", sortOrder: 0, bedKind: "BUNK_LOWER", sellable: true }, { tempId: "tb2", cabinId: "tc1", code: "บน", sortOrder: 1, bedKind: "BUNK_UPPER", sellable: true });
    const r = okR(await svc("d", "saveDraft", OA(), saveIn(vid, r0, idem(), p)), "save");
    eq([r.revision, r.replayed], [r0 + 1, false], "revision/replayed");
    const n1c = (await cabinsOf(vid)).find((c) => c.code === "N1");
    ok(n1c && !before.cabin.has(n1c.cabinKey), "cabinKey ไม่ใหม่");
    const nb2 = (await berthsOf(vid)).filter((b) => b.cabinId === n1c?.id);
    eq(nb2.map((b) => b.sortKey).sort(), [bsk(deckSort, 9, 0), bsk(deckSort, 9, 1)].sort(), "sortKey");
    eq(nb2.filter((b) => before.berth.has(b.berthKey)).length, 0, "berthKey ไม่ใหม่");
    ok(await profileOf(dv.vessel, n1c?.cabinKey ?? ""), "ไม่มีโปรไฟล์ของกุญแจใหม่");
    const old = await berthsOf(dv.v1.versionId); const cur = new Map((await berthsOf(vid)).map((b) => [b.berthKey, b] as [string, typeof b]));
    eq(old.filter((b) => cur.get(b.berthKey)?.sortKey !== b.sortKey).length, 0, "แถวเดิมคงกุญแจ/sortKey");
  });
  await st("D-8", "ลูกข่ายปลอม (G2): berthKey · sortKey · cabinKey ของแถวเดิมไม่ตรง ⇒ INVALID_INPUT ทุกทาง · ร่างไม่เปลี่ยน (revision · ลายนิ้วมือ)", async () => {
    needFx(); const vid = needDvDraft(); const r0 = await curRev(vid); const fp = await fpVer(vid);
    const bad: string[] = [];
    for (const [tag, mut] of [["berthKey", (p: Payload) => { const b = p.berths[0]; if (b) b.berthKey = rid("bk"); }], ["sortKey", (p: Payload) => { const b = p.berths[0]; if (b) b.sortKey = "999|9999|99"; }], ["cabinKey", (p: Payload) => { const c = p.cabins[0]; if (c) c.cabinKey = rid("ck"); }]] as const) {
      const p = await payloadOf(vid); mut(p);
      const r = await svc("d", "saveDraft", OA(), saveIn(vid, r0, idem(), p));
      if (r.ok !== false || r.code !== "INVALID_INPUT") bad.push(`${tag} ⇒ ${fmt(r).slice(0, 80)}`);
    }
    eq(bad, [], "ผล"); eq(await fpVer(vid), fp, "ร่างไม่เปลี่ยน");
  });
  await st("D-9", "สลับรหัส D1↔D2 ในคำขอเดียว (ชน unique (versionId, code) กลางคำสั่ง) ⇒ บันทึกได้ · กุญแจคงเดิม รหัสสลับ", async () => {
    needFx(); const dv = fx(DV); const vid = needDvDraft(); const r0 = await curRev(vid); const p = await payloadOf(vid);
    const k1 = dv.v1.cabins.D1?.cabinKey, k2 = dv.v1.cabins.D2?.cabinKey;
    for (const c of p.cabins) { if (c.cabinKey === k1) c.code = "D2"; else if (c.cabinKey === k2) c.code = "D1"; }
    okR(await svc("d", "saveDraft", OA(), saveIn(vid, r0, idem(), p)), "swap");
    const m = new Map((await cabinsOf(vid)).map((c) => [c.cabinKey, c.code] as [string, string]));
    eq([m.get(k1 ?? ""), m.get(k2 ?? "")], ["D2", "D1"], "รหัส");
  });
  await st("D-10", "ข้อผิดที่บล็อกการบันทึก ⇒ PLAN_INVALID {issues มีรหัส}: DUP_CABIN_CODE · DUP_BERTH_CODE · ORPHAN_ROW · CABIN_TYPE_UNKNOWN · CABIN_TYPE_OTHER_VESSEL · BERTH_KEY_MOVED|INVALID_INPUT · แถวเดิมซ้ำ (DUP_*_KEY)|INVALID_INPUT · แถวใหม่ถือกุญแจ (KEY_REUSED)|INVALID_INPUT · ไม่เขียนอะไร", async () => {
    needFx(); const vid = needDvDraft(); const r0 = await curRev(vid); const fp = await fpVer(vid);
    type Case = [string, (p: Payload) => void, string | null];
    const cases: Case[] = [
      ["DUP_CABIN_CODE", (p) => { const a = p.cabins[0], b = p.cabins[1]; if (a && b) b.code = a.code; }, "DUP_CABIN_CODE"],
      ["DUP_BERTH_CODE", (p) => { const a = p.berths[0]; const b = p.berths.find((x) => x !== a && x.cabinId === a?.cabinId); if (a && b) b.code = a.code; }, "DUP_BERTH_CODE"],
      ["ORPHAN_ROW", (p) => { p.berths.push({ tempId: "to1", cabinId: "nope-cabin", code: "Z", sortOrder: 5, bedKind: "SINGLE", sellable: true }); }, "ORPHAN_ROW"],
      ["CABIN_TYPE_UNKNOWN", (p) => { const c = p.cabins[0]; if (c) c.cabinTypeId = "nope-type"; }, "CABIN_TYPE_UNKNOWN"],
      ["CABIN_TYPE_OTHER_VESSEL", (p) => { const c = p.cabins.find((x) => x.code === "N1") ?? p.cabins[0]; if (c) c.cabinTypeId = TY.X; }, "CABIN_TYPE_OTHER_VESSEL"],
      ["BERTH_KEY_MOVED", (p) => { const b = p.berths[0]; const other = p.cabins.find((c) => c.id !== b?.cabinId); if (b && other) b.cabinId = other.id; }, null],
      ["DUP_KEY (แถวเดิมซ้ำ)", (p) => { const b = p.berths[0]; if (b) p.berths.push({ ...b }); }, null],
      ["KEY_REUSED (แถวใหม่ถือกุญแจ)", (p) => { const b = p.berths[0]; p.berths.push({ tempId: "tk1", berthKey: b?.berthKey, cabinId: b?.cabinId, code: "K9", sortOrder: 9, bedKind: "SINGLE", sellable: true }); }, null],
    ];
    const bad: string[] = [];
    for (const [tag, mut, code] of cases) {
      const p = await payloadOf(vid); mut(p);
      const r = await svc("d", "saveDraft", OA(), saveIn(vid, r0, idem(), p));
      const good = code ? r.ok === false && r.code === "PLAN_INVALID" && issueCodes(r).includes(code) : r.ok === false && (r.code === "INVALID_INPUT" || r.code === "PLAN_INVALID");
      if (!good) bad.push(`${tag} ⇒ ${fmt(r).slice(0, 100)}`);
    }
    eq(bad, [], "ผล"); eq([await curRev(vid), await fpVer(vid)], [r0, fp], "ไม่เขียนอะไร");
  });
  await st("D-11", "CAS revision: expectedRevision เก่า ⇒ STALE · สองคำขอสลับกัน: A(k1,r)→r+1 · B(k2,r+1)→r+2 · A ยิงซ้ำ (k1,r) ⇒ STALE (ไม่ใช่ replay) · ร่าง = เนื้อของ B ทั้งชุด (ไม่ผสม)", async () => {
    needFx(); const vid = needDvDraft(); const r0 = await curRev(vid);
    failR(await svc("d", "saveDraft", OA(), saveIn(vid, r0 - 1, idem(), await payloadOf(vid))), "STALE", "เก่า");
    const pA = await payloadOf(vid); const nA = pA.cabins.find((c) => c.code === "N1"); if (nA) nA.code = "NA";
    const k1 = idem();
    okR(await svc("d", "saveDraft", OA(), saveIn(vid, r0, k1, pA)), "A");
    const pB = await payloadOf(vid); const nB = pB.cabins.find((c) => c.code === "NA"); if (nB) nB.code = "NB";
    okR(await svc("d", "saveDraft", OA(), saveIn(vid, r0 + 1, idem(), pB)), "B");
    failR(await svc("d", "saveDraft", OA(), saveIn(vid, r0, k1, pA)), "STALE", "A ยิงซ้ำหลัง B");
    const codes = (await cabinsOf(vid)).map((c) => c.code);
    eq([codes.includes("NB"), codes.includes("NA"), await curRev(vid)], [true, false, r0 + 2], "เนื้อของ B");
  });
  await st("D-12", "คีย์กันซ้ำ saveDraft: คีย์+เนื้อเดิม ⇒ replayed:true revision เดิม ไม่เขียนซ้ำ · คีย์เดิมเนื้อใหม่ ⇒ IDEMPOTENCY_MISMATCH (SN-6 · ไม่เปลี่ยน)", async () => {
    needFx(); const vid = needDvDraft(); const r0 = await curRev(vid);
    const p = await payloadOf(vid); const n = p.cabins.find((c) => c.code === "NB"); if (n) n.code = "NC";
    const k = idem();
    const a = okR(await svc("d", "saveDraft", OA(), saveIn(vid, r0, k, p)), "ครั้งแรก");
    const fp = await fpVer(vid);
    const b = okR(await svc("d", "saveDraft", OA(), saveIn(vid, r0, k, p)), "ซ้ำ");
    eq([a.revision, b.revision, b.replayed, await fpVer(vid)], [r0 + 1, r0 + 1, true, fp], "replay");
    const p2 = clone(p); const n2 = p2.cabins.find((c) => c.code === "NC"); if (n2) n2.code = "ND";
    failR(await svc("d", "saveDraft", OA(), saveIn(vid, r0, k, p2)), "IDEMPOTENCY_MISMATCH", "เนื้อใหม่");
    eq(await fpVer(vid), fp, "ไม่เปลี่ยน");
  });
  await st("D-13", "ข้อผิดที่ยอมบันทึกร่างแต่บล็อกเผยแพร่: CABIN_NO_BERTHS · BED_KIND_MISMATCH · DOUBLE_SELL_PER_BERTH · OVER_MAX_GUESTS · CABIN_TYPE_ARCHIVED · DUP_TYPE_LABEL ⇒ saveDraft ok + issues ครบ · publishVersion ⇒ PLAN_INVALID issues ครบ · ยังเป็นร่าง ไม่มี event", async () => {
    needFx(); const vid = needDvDraft(); const r0 = await curRev(vid); const p = await payloadOf(vid);
    const deck = p.decks[0] ?? {};
    const m1 = p.cabins.find((c) => c.bedType === "DOUBLE"); if (m1) m1.sellPerBerth = true; // DOUBLE_SELL_PER_BERTH
    const twinCabin = p.cabins.find((c) => c.bedType === "TWIN_OR_DOUBLE"); const tb = p.berths.find((b) => b.cabinId === twinCabin?.id); if (tb) tb.bedKind = "BUNK_LOWER"; // BED_KIND_MISMATCH
    p.cabins.push({ tempId: "te1", deckId: deck.id, code: "E1", cabinTypeId: TY.SA, bedType: "BUNK", sellPerBerth: true, sortOrder: 11, layout: { x: 6, y: 0, w: 2, h: 1 } }); // CABIN_NO_BERTHS + CABIN_TYPE_ARCHIVED
    p.cabins.push({ tempId: "te2", deckId: deck.id, code: "E2", cabinTypeId: TY.Ms, bedType: "BUNK", sellPerBerth: true, sortOrder: 12, layout: { x: 8, y: 0, w: 2, h: 1 } }); // DUP_TYPE_LABEL (M ร่วม + M ผูกเรือ)
    for (let i = 0; i < 6; i++) p.berths.push({ tempId: `te2b${i}`, cabinId: "te2", code: `B${i}`, sortOrder: i, bedKind: i % 2 ? "BUNK_UPPER" : "BUNK_LOWER", sellable: true }); // OVER_MAX_GUESTS (> 24)
    const want = ["CABIN_NO_BERTHS", "BED_KIND_MISMATCH", "DOUBLE_SELL_PER_BERTH", "OVER_MAX_GUESTS", "CABIN_TYPE_ARCHIVED", "DUP_TYPE_LABEL"];
    const s = okR(await svc("d", "saveDraft", OA(), saveIn(vid, r0, idem(), p)), "save");
    eq(want.filter((c) => !issueCodes(s).includes(c)), [], "issues ของ saveDraft ขาด");
    const pr = failR(await svc("d", "publishVersion", OA(), pubIn(vid, r0 + 1, idem(), "2027-06-01")), "PLAN_INVALID", "publish");
    eq(want.filter((c) => !issueCodes(pr).includes(c)), [], "issues ของ publish ขาด");
    eq([(await ver(vid))?.status, (await obRows(vid)).length], ["DRAFT", 0], "ยังร่าง");
  });
  await st("D-14", "discardDraft: expectedRevision เก่า ⇒ STALE · ถูก ⇒ เวอร์ชัน+ลูกหาย · โปรไฟล์ของกุญแจที่เกิดในร่าง (N*/E1/E2) หาย · โปรไฟล์ของกุญแจ v1 คงอยู่ 10 · discard เวอร์ชัน PUBLISHED ⇒ NOT_DRAFT", async () => {
    needFx(); const dv = fx(DV); const vid = needDvDraft(); const r0 = await curRev(vid);
    const v1keys = new Set((await cabinsOf(dv.v1.versionId)).map((c) => c.cabinKey));
    const newKeys = (await cabinsOf(vid)).map((c) => c.cabinKey).filter((k) => !v1keys.has(k));
    ok(newKeys.length >= 1, "ร่างไม่มีกุญแจใหม่ (D-7/D-13)");
    failR(await svc("d", "discardDraft", OA(), { unitId: uA, versionId: vid, expectedRevision: r0 - 1 }), "STALE", "เก่า");
    okR(await svc("d", "discardDraft", OA(), { unitId: uA, versionId: vid, expectedRevision: r0 }), "discard");
    eq([await ver(vid), await n1(`SELECT ((SELECT count(*) FROM "VesselDeck" WHERE "versionId" = $1) + (SELECT count(*) FROM "VesselCabin" WHERE "versionId" = $1) + (SELECT count(*) FROM "VesselBerth" WHERE "versionId" = $1))::int AS n`, [vid])], [null, 0], "หาย");
    eq([await n1(`SELECT count(*)::int AS n FROM "VesselCabinProfile" WHERE "vesselId" = $1 AND "cabinKey" = ANY($2::text[])`, [dv.vessel, newKeys]), await n1(`SELECT count(*)::int AS n FROM "VesselCabinProfile" WHERE "vesselId" = $1 AND "cabinKey" = ANY($2::text[])`, [dv.vessel, [...v1keys]])], [0, 10], "โปรไฟล์");
    failR(await svc("d", "discardDraft", OA(), { unitId: uA, versionId: dv.v1.versionId, expectedRevision: 0 }), "NOT_DRAFT", "PUBLISHED");
  });
  await st("D-15", "โหมด IMAGE ตำแหน่งต่อพัน: layout.x 1001 ⇒ INVALID_INPUT|PLAN_INVALID ไม่เขียน · x 950 + w 50 (= 1000) บันทึกได้ (ร่าง XV)", async () => {
    needFx(); const xv = fx(XV);
    const d = (await draftsOf(xv.vessel))[0]?.id; if (!d) { needFn("d", "openDraft"); throw new AssertFail("ไม่มีร่าง XV (D-3)"); }
    const r0 = await curRev(d); const fp = await fpVer(d);
    const mk = async (x: number) => { const p = await payloadOf(d); const dk = p.decks[0]; if (dk) dk.canvas = { mode: "IMAGE", cols: 1000, rows: 1000 }; const c = p.cabins[0]; if (c) c.layout = { x, y: 10, w: 50, h: 40 }; return p; };
    failR(await svc("d", "saveDraft", OA(), saveIn(d, r0, idem(), await mk(1001))), ["INVALID_INPUT", "PLAN_INVALID"], "1001");
    eq(await fpVer(d), fp, "ไม่เขียน");
    okR(await svc("d", "saveDraft", OA(), saveIn(d, r0, idem(), await mk(950))), "950 (+w 50 = 1000)");
  });
  groupLine("D");

  // ═══════════════ P เผยแพร่ (ไม่มีรอบ) ═══════════════
  section("P", "เผยแพร่เมื่อไม่มีรอบให้ย้าย (บนสำเนาโครง MV-AE · MJ-9)");
  const kP = idem();
  await st("P-1", "publishVersion(RV v2 · 2027-05-01) ⇒ ok replayed:false · PUBLISHED · berthCount 24 ขายได้ 24 (นับหลังล็อก) · publishedById/At · impactReport มี · revision +1 · lastIdemKey = คีย์ · lastIdemHash มี", async () => {
    needFx(); const rv = fx(RV); const vid = v2Of(rv).versionId; const r0 = await curRev(vid);
    const r = okR(await svc("d", "publishVersion", OA(), pubIn(vid, r0, kP, "2027-05-01")), "publish");
    eq([r.versionId, r.replayed], [vid, false], "ผล");
    const v = await ver(vid);
    eq([v?.status, v?.n, v?.ns, v?.eff, v?.pub, v?.revision, v?.idemKey], ["PUBLISHED", 24, 24, "2027-05-01", U.oa, r0 + 1, kP], "เวอร์ชัน");
    ok(v?.pubAt && v.rep !== null && v.idemHash, `publishedAt/impactReport/lastIdemHash ว่าง: ${fmt(v)}`);
  });
  await st("P-2", `event ${EVENT} 1 แถวใน outbox · payload ⊆ {vesselId, versionId, effectiveFrom, unitId} มีสามตัวแรกค่าถูก (MN-15) · audit ${AUDIT_PUB} 1 แถว`, async () => {
    needFx(); const rv = fx(RV); const vid = v2Of(rv).versionId;
    if ((await ver(vid))?.status !== "PUBLISHED") { needFn("d", "publishVersion"); throw new AssertFail("RV v2 ยังไม่เผยแพร่ (P-1)"); }
    const ob = await obRows(vid); eq(ob.length, 1, "outbox");
    const pl = R(ob[0]?.payload);
    eq(Object.keys(pl).filter((k) => !["vesselId", "versionId", "effectiveFrom", "unitId"].includes(k)), [], "คีย์เกิน");
    eq([pl.vesselId, pl.versionId, String(pl.effectiveFrom ?? "").slice(0, 10)], [rv.vessel, vid, "2027-05-01"], "ค่า");
    eq(await auCount(tA, vid), 1, "audit");
  });
  await st("P-3", "ยิง publish ซ้ำคีย์เดิมเนื้อเดิม ⇒ ok replayed:true (คอลัมน์ถูกแช่แข็งแล้ว ตอบซ้ำได้) · outbox/audit ไม่เพิ่ม · แถวไม่เปลี่ยน", async () => {
    needFx(); const rv = fx(RV); const vid = v2Of(rv).versionId; const v0 = await ver(vid);
    if (v0?.status !== "PUBLISHED") { needFn("d", "publishVersion"); throw new AssertFail("RV v2 ยังไม่เผยแพร่ (P-1)"); }
    const r = okR(await svc("d", "publishVersion", OA(), pubIn(vid, Number(v0.revision) - 1, kP, "2027-05-01")), "replay");
    eq([r.replayed, (await obRows(vid)).length, await auCount(tA, vid), (await ver(vid))?.ua], [true, 1, 1, v0.ua], "ผล");
  });
  await st("P-4", "คีย์เดิมเนื้อใหม่ (effectiveFrom 2027-06-01) ⇒ IDEMPOTENCY_MISMATCH · คีย์ใหม่บนเวอร์ชันที่เผยแพร่แล้ว ⇒ NOT_DRAFT · ไม่มีอะไรเปลี่ยน", async () => {
    needFx(); const rv = fx(RV); const vid = v2Of(rv).versionId; const v0 = await ver(vid);
    if (v0?.status !== "PUBLISHED") { needFn("d", "publishVersion"); throw new AssertFail("RV v2 ยังไม่เผยแพร่ (P-1)"); }
    failR(await svc("d", "publishVersion", OA(), pubIn(vid, Number(v0.revision) - 1, kP, "2027-06-01")), "IDEMPOTENCY_MISMATCH", "เนื้อใหม่");
    failR(await svc("d", "publishVersion", OA(), pubIn(vid, Number(v0.revision), idem(), "2027-06-01")), "NOT_DRAFT", "คีย์ใหม่");
    eq([(await ver(vid))?.ua, (await obRows(vid)).length], [v0.ua, 1], "ไม่เปลี่ยน");
  });
  /** ไม่เขียนอะไร: ลายนิ้วมือ + ไม่มี event/audit */
  const noWrite = async (vid: string, fp: string, what: string) => eq([await fpVer(vid), (await obRows(vid)).length, await auCount(tA, vid)], [fp, 0, 0], `${what}: ไม่เขียนอะไร`);
  await st("P-5", "ร่าง PV1: expectedRevision ผิด ⇒ STALE · วันในอดีต ⇒ EFFECTIVE_IN_PAST (OQ2) · วันก่อน/เท่า PUBLISHED ล่าสุด (2027-01-01) ⇒ EFFECTIVE_NOT_AFTER (XH-3) · ไม่มีการเขียนทุกกรณี", async () => {
    needFx(); const vid = v2Of(fx(PV1)).versionId; const r0 = await curRev(vid); const fp = await fpVer(vid);
    failR(await svc("d", "publishVersion", OA(), pubIn(vid, r0 + 5, idem(), "2027-03-01")), "STALE", "revision");
    failR(await svc("d", "publishVersion", OA(), pubIn(vid, r0, idem(), PAST)), "EFFECTIVE_IN_PAST", "อดีต");
    for (const e of ["2026-12-31", "2027-01-01"]) if (e >= TODAY) failR(await svc("d", "publishVersion", OA(), pubIn(vid, r0, idem(), e)), "EFFECTIVE_NOT_AFTER", e);
    await noWrite(vid, fp, "PV1");
  });
  await st("P-6", "MN-11: ร่างบันทึก effectiveFrom 2027-02-01 แต่ publish ส่ง 2027-03-01 ⇒ ค่าของ publish ชนะ (เวอร์ชัน eff 2027-03-01) · berthCount ถูก", async () => {
    needFx(); const vid = v2Of(fx(PV1)).versionId; const r0 = await curRev(vid);
    okR(await svc("d", "saveDraft", OA(), saveIn(vid, r0, idem(), await payloadOf(vid), { effectiveFrom: "2027-02-01" })), "save eff");
    eq((await ver(vid))?.eff, "2027-02-01", "ร่างเก็บค่า");
    okR(await svc("d", "publishVersion", OA(), pubIn(vid, r0 + 1, idem(), "2027-03-01")), "publish");
    const v = await ver(vid); eq([v?.status, v?.eff, v?.n], ["PUBLISHED", "2027-03-01", 2], "เวอร์ชัน");
  });
  await st("P-7", "เรือ ARCHIVED (PV3) ⇒ VESSEL_ARCHIVED · ยังเป็นร่าง ไม่มี event", async () => {
    needFx(); const vid = fx(PV3).v1.versionId; const fp = await fpVer(vid);
    failR(await svc("d", "publishVersion", OA(), pubIn(vid, await curRev(vid), idem(), "2027-03-01")), "VESSEL_ARCHIVED", "archived");
    await noWrite(vid, fp, "PV3");
  });
  // ORACLE-EDIT(L1.2a2 · ผู้คุมอนุญาต · ผู้เขียนข้อสอบ r2): a2 เลิกส่ง REPOINT_NOT_READY (SN-A5 ของ qc-trips-l1.2a2) — ฟิกซ์เจอร์รอบของชุดนี้ไม่มีแถว TripUnit ⇒ ข้อคงที่เสีย ⇒ IMPACT_UNRESOLVED เหตุ INTEGRITY (MJ-5) · details.report.departures = รอบที่ต้องย้ายเท่านั้น
  const integOnly = (r: Rec, ids: unknown[], what: string) => eq(asArr(R(R(r.details).report).departures).map((d) => `${String(d.departureId)}:${String(d.reason)}`).sort(), ids.map((i) => `${String(i)}:INTEGRITY`).sort(), `${what}: report.departures`);
  await st("P-8", "a1 มีรอบให้ย้าย ⇒ (ORACLE-EDIT L1.2a2) IMPACT_UNRESOLVED เหตุ INTEGRITY ไม่เขียนอะไร: รอบอนาคต OPEN ชี้ v1 วัน ≥ effectiveFrom · และ CLOSED (MJ-2) · รอบก่อนวันเริ่มใช้/ไม่มีผัง ไม่นับ · ตัวควบคุม: ตั้งรอบนั้น CANCELLED ⇒ เผยแพร่ได้", async () => {
    needFx(); const pv = fx(PV2); const vid = v2Of(pv).versionId; const r0 = await curRev(vid); const fp = await fpVer(vid);
    const dMove = depRow(tA, uA, { vesselId: pv.vessel, deckPlanVersionId: pv.v1.versionId });
    const dBefore = depRow(tA, uA, { vesselId: pv.vessel, deckPlanVersionId: pv.v1.versionId, localDate: "2027-02-10", startsAt: new Date("2027-02-10T01:00:00Z"), endsAt: new Date("2027-02-12T01:00:00Z") });
    const dNoPlan = depRow(tA, uA, { vesselId: pv.vessel });
    for (const d of [dMove, dBefore, dNoPlan]) await insertRow(pool, "TripDeparture", d);
    integOnly(failR(await svc("d", "publishVersion", OA(), pubIn(vid, r0, idem(), "2027-03-01")), "IMPACT_UNRESOLVED", "OPEN"), [dMove.id], "OPEN"); // ORACLE-EDIT(L1.2a2)
    await pool.query(`UPDATE "TripDeparture" SET status = 'CLOSED' WHERE id = $1`, [dMove.id]);
    integOnly(failR(await svc("d", "publishVersion", OA(), pubIn(vid, r0, idem(), "2027-03-01")), "IMPACT_UNRESOLVED", "CLOSED (MJ-2)"), [dMove.id], "CLOSED"); // ORACLE-EDIT(L1.2a2)
    await noWrite(vid, fp, "PV2");
    eq((await q<{ v: string | null }>(`SELECT "deckPlanVersionId" AS v FROM "TripDeparture" WHERE id = $1`, [dMove.id]))[0]?.v, pv.v1.versionId, "รอบไม่ถูกแตะ");
    await pool.query(`UPDATE "TripDeparture" SET status = 'CANCELLED' WHERE id = $1`, [dMove.id]);
    okR(await svc("d", "publishVersion", OA(), pubIn(vid, r0, idem(), "2027-03-01")), "หลังยกเลิกรอบ");
    eq((await ver(vid))?.status, "PUBLISHED", "เผยแพร่");
  });
  await st("P-9", "inTx ไม่ส่ง isolation: deckplan.ts/vessel.ts ไม่มี isolationLevel (ตัดคอมเมนต์) · การเผยแพร่ที่สำเร็จ (P-1/P-6/P-8) = พิสูจน์ read committed เพราะตัวกันปฏิเสธระดับอื่น", async () => {
    const src = [F_DPL, F_VES, F_DCORE].map((f) => stripComments(read(f))).join("\n");
    if (!read(F_DPL)) nb(F_DPL);
    ok(!/isolationLevel|SET\s+TRANSACTION\s+ISOLATION|REPEATABLE\s+READ|SERIALIZABLE/i.test(src), "พบการตั้ง isolation");
    needFx(); eq((await ver(v2Of(fx(RV)).versionId))?.status, "PUBLISHED", "มีการเผยแพร่สำเร็จจริง (P-1)");
  });
  await st("P-10", `ทะเบียน event: ${EVENT} อยู่ใน AUTOMATION_EVENTS · WEBHOOK_EVENTS · consumers ของ outbox-consumers.ts (CC :906 สามทะเบียน)`, () => {
    const vals = (m: Rec | null, k: string) => asArr(m?.[k]).map((x) => String(x.value));
    const inAuto = vals(AUTOI.mod, "AUTOMATION_EVENTS").includes(EVENT), inHook = vals(HOOKI.mod, "WEBHOOK_EVENTS").includes(EVENT), inCons = stripComments(read("src/lib/outbox-consumers.ts")).includes(`"${EVENT}"`);
    if (!inAuto && !inHook && !inCons && !BUILT) nb(`event ${EVENT}`);
    eq([inAuto, inHook, inCons], [true, true, true], "อัตโนมัติ · webhook · consumers");
  });
  groupLine("P");

  // ═══════════════ M รหัสผิดพลาดจากฐาน ═══════════════
  section("M", "ตัวแปลงข้อผิดฐาน mapDbError (deckplan-core · SN-7) — ป้อน error จริงที่ Prisma โยน (ทุกข้อ ROLLBACK)");
  const mapDb = (e: unknown): string | null => {
    const f = DCORE?.mapDbError; if (typeof f !== "function") nb(`${F_DCORE} → mapDbError${DCORE ? "" : ` (${DCOREI.err.slice(0, 60)})`}`);
    const r = (f as AnyFn)(e); if (r !== null && typeof r !== "string") throw new AssertFail(`mapDbError คืน ${fmt(r)} (ต้อง string|null)`); return r;
  };
  /** ตัวบ่งชี้ข้อผิดดิบที่คาด (ตัวควบคุมในตัว: ทุกคำสั่งต้องล้มด้วยข้อผิดนี้จริงก่อนจะตัดสินตัวแปลง — แดงแม้รอบ 0 ถ้าฐาน/ชุดตรวจเพี้ยน) */
  const MARK: Record<string, string> = { PLAN_LOCKED: "VESSEL_PLAN_LOCKED", COUNT_MISMATCH: "VESSEL_PLAN_COUNT_MISMATCH", EFFECTIVE_NOT_AFTER: "VESSEL_PLAN_EFFECTIVE_NOT_AFTER", CABIN_TYPE_IN_USE: "VESSEL_CABIN_TYPE_IN_USE",
    CABIN_TYPE_OTHER_VESSEL: "VESSEL_CABIN_TYPE_OTHER_VESSEL", BASE_OTHER_VESSEL: "VESSEL_PLAN_BASE_OTHER_VESSEL", PUBLISH_ISOLATION: "VESSEL_PLAN_PUBLISH_ISOLATION", CABIN_TYPE_LOCKED: "VESSEL_CABIN_TYPE_LOCKED",
    CABIN_TYPE_NO_DELETE: "VESSEL_CABIN_TYPE_NO_DELETE", "FK RESTRICT": "VesselCabin_deckId_versionId_fkey", "23503": "VesselCabinProfile_vesselId_tenantId_unitId_fkey", "Vessel code": "Vessel_unitId_code_key",
    "Type code NND": "VesselCabinType_unitId_vesselId_code_key", draft_key: "VesselDeckPlanVersion_vesselId_draft_key", published_key: "VesselDeckPlanVersion_vesselId_effectiveFrom_published_key", resourceId: "Vessel_resourceId_key" };
  const expectMap = async (cases: [string, string[], string | null, Rec?][]) => {
    const errs: [string, unknown, string | null][] = [], pre: string[] = [];
    for (const [tag, stmts, want, opts] of cases) {
      const e = await viaPrisma(stmts, opts); errs.push([tag, e, want]);
      const mk = MARK[tag]; if (mk && !deepHas(e, mk)) pre.push(`${tag}: ข้อผิดดิบไม่มี ${mk} (${errMsg(e).slice(0, 90)})`);
    }
    eq(pre, [], "ตัวควบคุม: ข้อผิดดิบที่ฐานโยน");
    const bad: string[] = [];
    for (const [tag, e, want] of errs) { const got = mapDb(e); if (got !== want) bad.push(`${tag}: ได้ ${got} ต้อง ${want} (${errMsg(e).slice(0, 70)})`); }
    eq(bad, [], "การแปลง");
  };
  await st("M-1", "ข้อความตัวกัน ⇒ รหัสบริการ: VESSEL_PLAN_LOCKED⇒PLAN_LOCKED · COUNT_MISMATCH⇒STALE · EFFECTIVE_NOT_AFTER⇒EFFECTIVE_NOT_AFTER · CABIN_TYPE_IN_USE⇒CABIN_TYPE_IN_USE · CABIN_TYPE_OTHER_VESSEL⇒CABIN_TYPE_OTHER_VESSEL (เรือ QMV · ROLLBACK)", async () => {
    needFx(); const mv = fx(MV), ov = fx(OV); const d = v2Of(mv); const ck = rid("ck");
    await expectMap([
      ["PLAN_LOCKED", [`UPDATE "VesselBerth" SET "bedKind" = 'EXTRA' WHERE id = '${Object.values(mv.v1.berths)[0]?.id}'`], "PLAN_LOCKED"],
      ["COUNT_MISMATCH", [`UPDATE "VesselDeckPlanVersion" SET status = 'PUBLISHED', "effectiveFrom" = '2030-01-01', "berthCount" = 999, "sellableBerthCount" = 999 WHERE id = '${d.versionId}'`], "STALE"],
      ["EFFECTIVE_NOT_AFTER", [pubCountsSql(d.versionId, "2026-12-31")], "EFFECTIVE_NOT_AFTER"],
      ["CABIN_TYPE_IN_USE", [`UPDATE "VesselCabinType" SET "vesselId" = '${ov.vessel}' WHERE id = '${TY.S}'`], "CABIN_TYPE_IN_USE"],
      ["CABIN_TYPE_OTHER_VESSEL", [`INSERT INTO "VesselCabinProfile" (id, "tenantId", "unitId", "vesselId", "cabinKey", "photoFileIds", ensuite, "updatedAt") VALUES ('${rid("pf")}', '${tA}', '${uA}', '${mv.vessel}', '${ck}', '{}', true, now())`,
        `INSERT INTO "VesselCabin" (id, "tenantId", "unitId", "versionId", "vesselId", "deckId", "cabinKey", code, "cabinTypeId", "bedType", "sellPerBerth", layout, "sortOrder", "updatedAt") VALUES ('${rid("cb")}', '${tA}', '${uA}', '${d.versionId}', '${mv.vessel}', '${d.decks[0]}', '${ck}', 'Q9', '${TY.X}', 'BUNK', true, '{"x":0,"y":0,"w":1,"h":1}', 5, now())`], "CABIN_TYPE_OTHER_VESSEL"],
    ]);
  });
  await st("M-2", "ข้อความที่เป็นบั๊กของบริการ ⇒ null (throw): VESSEL_PLAN_BASE_OTHER_VESSEL · VESSEL_PLAN_PUBLISH_ISOLATION (tx RepeatableRead) · VESSEL_CABIN_TYPE_LOCKED · VESSEL_CABIN_TYPE_NO_DELETE", async () => {
    needFx(); const mv = fx(MV), rv = fx(RV); const d = v2Of(mv);
    await expectMap([
      ["BASE_OTHER_VESSEL", [`UPDATE "VesselDeckPlanVersion" SET "basedOnVersionId" = '${rv.v1.versionId}' WHERE id = '${d.versionId}'`], null],
      ["PUBLISH_ISOLATION", [pubCountsSql(d.versionId, "2030-01-01")], null, { isolationLevel: "RepeatableRead" }],
      ["CABIN_TYPE_LOCKED", [`UPDATE "VesselCabinType" SET "unitId" = '${uA2}' WHERE id = '${TY.S}'`], null],
      ["CABIN_TYPE_NO_DELETE", [`DELETE FROM "VesselCabinType" WHERE id = '${TY.SA}'`], null],
    ]);
  });
  await st("M-3", "23001 ของ FK RESTRICT (ลบดาดฟ้าที่มีเคบินในร่าง · MN-9 แยกด้วยชื่อ constraint) ⇒ IN_USE ไม่ใช่ PLAN_LOCKED · 23503 (โปรไฟล์ชี้เรือที่ไม่มี) ⇒ NOT_FOUND", async () => {
    needFx(); const mv = fx(MV);
    await expectMap([
      ["FK RESTRICT", [`DELETE FROM "VesselDeck" WHERE id = '${v2Of(mv).decks[0]}'`], "IN_USE"],
      ["23503", [`INSERT INTO "VesselCabinProfile" (id, "tenantId", "unitId", "vesselId", "cabinKey", "photoFileIds", ensuite, "updatedAt") VALUES ('${rid("pf")}', '${tA}', '${uA}', 'nope-vessel', '${rid("ck")}', '{}', true, now())`], "NOT_FOUND"],
    ]);
  });
  await st("M-4", "23505 ตามชื่อ index: Vessel_unitId_code_key ⇒ DUPLICATE_CODE · VesselCabinType_unitId_vesselId_code_key (NND ใช้ร่วม) ⇒ DUPLICATE_CODE · …_draft_key ⇒ DRAFT_EXISTS · …_effectiveFrom_published_key (วันเท่า) ⇒ EFFECTIVE_NOT_AFTER · Vessel_resourceId_key ⇒ RESOURCE_TAKEN", async () => {
    needFx(); const mv = fx(MV);
    await expectMap([
      ["Vessel code", [`INSERT INTO "Vessel" (id, "tenantId", "unitId", code, name, status, "maxGuests", "photoFileIds", "updatedAt") VALUES ('${rid("ves")}', '${tA}', '${uA}', 'QRV', '{"th":"x","en":"x"}', 'ACTIVE', 10, '{}', now())`], "DUPLICATE_CODE"],
      ["Type code NND", [`INSERT INTO "VesselCabinType" (id, "tenantId", "unitId", "vesselId", code, name, "photoFileIds", "sortOrder", status, "updatedAt") VALUES ('${rid("typ")}', '${tA}', '${uA}', NULL, 'S', '{"th":"x","en":"x"}', '{}', 0, 'ACTIVE', now())`], "DUPLICATE_CODE"],
      ["draft_key", [`INSERT INTO "VesselDeckPlanVersion" (id, "tenantId", "unitId", "vesselId", version, status, "updatedAt") VALUES ('${rid("ver")}', '${tA}', '${uA}', '${mv.vessel}', 77, 'DRAFT', now())`], "DRAFT_EXISTS"],
      ["published_key", [pubCountsSql(v2Of(mv).versionId, "2027-01-01")], "EFFECTIVE_NOT_AFTER"],
      ["resourceId", [`UPDATE "Vessel" SET "resourceId" = '${RES.linked}' WHERE id = '${mv.vessel}'`], "RESOURCE_TAKEN"],
    ]);
  });
  groupLine("M");

  // ═══════════════ X แข่ง 2 ธุรกรรมที่รอล็อกจริง ═══════════════
  section("X", "แข่ง: ตัวขวางถือ Vessel FOR SHARE ⇒ บริการที่ล็อก Vessel FOR UPDATE ก่อนอย่างอื่น (MJ-3) ต้องรอจริง · ระหว่างรอ แถวเวอร์ชันยังไม่ถูกล็อก · ปล่อยแล้วได้ผลเดียว");
  type RaceOut = { results: Rec[]; blocked: number; verFree: boolean; settledEarly: boolean };
  const underVesselShare = async (vesselId: string, versionId: string, calls: (() => Promise<Rec>)[]): Promise<RaceOut> => {
    const blk = new pg.Client({ connectionString: process.env.DATABASE_URL }); await blk.connect();
    const chk = new pg.Client({ connectionString: process.env.DATABASE_URL }); await chk.connect();
    try {
      await blk.query("SET lock_timeout = '20s'"); await blk.query("BEGIN");
      await blk.query(`SELECT id FROM "Vessel" WHERE id = $1 FOR SHARE`, [vesselId]);
      const bpid = Number((await blk.query("SELECT pg_backend_pid() AS p")).rows[0]?.p);
      const settled = calls.map(() => false);
      const ps = calls.map((c, i) => c().then((r) => { settled[i] = true; return r; }, (e: unknown) => { settled[i] = true; return { ok: false, code: `THROW:${errMsg(e)}` } as Rec; }));
      let blocked = 0;
      /** ผู้รอที่สาวถึงตัวขวาง (ผู้รอคนที่สองบนแถวเดียวกันรอ tuple lock ของคนแรก ⇒ นับทั้งสาย) */
      const waitingChain = async (): Promise<number> => {
        const rows = await q<{ pid: number; b: number[] }>(`SELECT pid, pg_blocking_pids(pid) AS b FROM pg_stat_activity WHERE wait_event_type = 'Lock'`);
        const w = new Set<number>([bpid]);
        for (let k = 0; k < 4; k++) for (const r of rows) if (!w.has(r.pid) && (r.b ?? []).some((x) => w.has(Number(x)))) w.add(r.pid);
        return w.size - 1;
      };
      for (let t = 0; t < 60; t++) { await sleep(150); blocked = await waitingChain(); if (blocked >= calls.length || settled.every(Boolean)) break; }
      const settledEarly = settled.some(Boolean);
      let verFree = false;
      try { await chk.query("BEGIN"); await chk.query(`SELECT id FROM "VesselDeckPlanVersion" WHERE id = $1 FOR UPDATE NOWAIT`, [versionId]); verFree = true; } catch { verFree = false; } finally { await chk.query("ROLLBACK").catch(() => undefined); }
      await blk.query("COMMIT");
      const results = await Promise.all(ps);
      return { results, blocked, verFree, settledEarly };
    } finally { await blk.query("ROLLBACK").catch(() => undefined); await blk.end().catch(() => undefined); await chk.end().catch(() => undefined); }
  };
  await st("X-0", "ตัวควบคุมของตัวช่วยแข่ง (ต้องเขียวตั้งแต่ก่อนสร้าง): 2 การเชื่อมต่อดิบขอ Vessel FOR UPDATE (เรือ QMV) ⇒ นับผู้รอได้ 2 (ทั้งสาย) · ไม่จบก่อนปล่อย · แถวเวอร์ชันว่าง · ปล่อยแล้วผ่านทั้งคู่", async () => {
    needFx(); const mv = fx(MV);
    const raw = (): (() => Promise<Rec>) => async () => {
      const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
      try { await c.query("SET lock_timeout = '20s'"); await c.query("BEGIN"); await c.query(`SELECT id FROM "Vessel" WHERE id = $1 FOR UPDATE`, [mv.vessel]); await c.query("COMMIT"); return { ok: true }; }
      finally { await c.end().catch(() => undefined); }
    };
    const o = await underVesselShare(mv.vessel, v2Of(mv).versionId, [raw(), raw()]);
    eq([o.blocked >= 2, o.settledEarly, o.verFree, o.results.map((r) => r.ok)], [true, false, true, [true, true]], `ตัวช่วยแข่ง (blocked=${o.blocked})`);
  });
  await st("X-1", "เผยแพร่ซ้อน 2 ธุรกรรม (ร่าง PV4 · คีย์ต่าง · revision เดียวกัน): ทั้งคู่รอล็อก Vessel จริง · ระหว่างรอแถวเวอร์ชันว่าง (ล็อกเรือก่อน) · ผล = ok 1 + NOT_DRAFT 1 · PUBLISHED ครั้งเดียว · event 1 · berthCount ถูก", async () => {
    needFx(); const pv = fx(PV4); const vid = pv.v1.versionId; needFn("d", "publishVersion"); const r0 = await curRev(vid);
    const o = await underVesselShare(pv.vessel, vid, [() => svc("d", "publishVersion", OA(), pubIn(vid, r0, idem(), "2027-03-01")), () => svc("d", "publishVersion", OA(), pubIn(vid, r0, idem(), "2027-03-01"))]);
    INFO.push(`X-1: รอ ${o.blocked} · แถวเวอร์ชันว่างระหว่างรอ ${o.verFree} · ผล ${o.results.map((r) => (r.ok ? "ok" : String(r.code))).join("/")}`);
    ok(!o.settledEarly && o.blocked >= 2, `ไม่รอล็อก Vessel (blocked=${o.blocked} settledEarly=${o.settledEarly}) — MJ-3 publish ต้อง Vessel FOR UPDATE ก่อน`);
    ok(o.verFree, "ระหว่างรอล็อกเรือ แถวเวอร์ชันถูกล็อกแล้ว (ลำดับล็อกผิด · MJ-3)");
    eq(o.results.map((r) => (r.ok ? "ok" : String(r.code))).sort(), ["NOT_DRAFT", "ok"], "ผล");
    const v = await ver(vid); eq([v?.status, v?.n, (await obRows(vid)).length, await auCount(tA, vid)], ["PUBLISHED", 2, 1, 1], "สถานะ");
  });
  await st("X-2", "เผยแพร่ ∥ ทิ้งร่าง (PV5): ทั้งคู่รอล็อก Vessel จริง (discard ก็ FOR UPDATE · MJ-3) · ผลเดียว: (เผยแพร่ ok + ทิ้ง NOT_DRAFT|STALE) หรือ (ทิ้ง ok + เผยแพร่ NOT_FOUND) · สถานะตรงผล ไม่มีลูกค้าง/event เกิน", async () => {
    needFx(); const pv = fx(PV5); const vid = pv.v1.versionId; needFn("d", "publishVersion"); needFn("d", "discardDraft"); const r0 = await curRev(vid);
    const o = await underVesselShare(pv.vessel, vid, [() => svc("d", "publishVersion", OA(), pubIn(vid, r0, idem(), "2027-03-01")), () => svc("d", "discardDraft", OA(), { unitId: uA, versionId: vid, expectedRevision: r0 })]);
    const [p, d] = o.results as [Rec, Rec];
    INFO.push(`X-2: รอ ${o.blocked} · แถวเวอร์ชันว่างระหว่างรอ ${o.verFree} · publish ${p.ok ? "ok" : p.code} · discard ${d.ok ? "ok" : d.code}`);
    ok(!o.settledEarly && o.blocked >= 2, `ไม่รอล็อก Vessel (blocked=${o.blocked})`);
    ok(o.verFree, "ระหว่างรอล็อกเรือ แถวเวอร์ชันถูกล็อกแล้ว (MJ-3)");
    const v = await ver(vid);
    const kids = await n1(`SELECT ((SELECT count(*) FROM "VesselDeck" WHERE "versionId" = $1) + (SELECT count(*) FROM "VesselCabin" WHERE "versionId" = $1) + (SELECT count(*) FROM "VesselBerth" WHERE "versionId" = $1))::int AS n`, [vid]);
    if (p.ok === true) { ok(d.ok === false && ["NOT_DRAFT", "STALE"].includes(String(d.code)), `discard ได้ ${fmt(d)}`); eq([v?.status, kids, (await obRows(vid)).length], ["PUBLISHED", 4, 1], "เผยแพร่ชนะ"); }
    else { ok(d.ok === true && p.code === "NOT_FOUND", `ผลไม่ตรงกัน publish=${fmt(p)} discard=${fmt(d)}`); eq([v, kids, (await obRows(vid)).length], [null, 0, 0], "ทิ้งชนะ"); }
  });
  await st("X-3", "saveDraft ∥ saveDraft (SV · revision เดียวกัน · คีย์ต่าง · เนื้อต่าง) ⇒ ok 1 + STALE 1 · ร่าง = เนื้อของผู้ชนะทั้งชุด · revision +1", async () => {
    needFx(); const sv = fx(SV); const vid = sv.v1.versionId; needFn("d", "saveDraft"); const r0 = await curRev(vid);
    const pa = await payloadOf(vid), pb = clone(pa);
    const ca = pa.cabins[0], cb = pb.cabins[0]; if (ca) ca.code = "RA"; if (cb) cb.code = "RB";
    const [a, b] = await Promise.all([svc("d", "saveDraft", OA(), saveIn(vid, r0, idem(), pa)), svc("d", "saveDraft", OA(), saveIn(vid, r0, idem(), pb))]);
    eq([a, b].map((r) => (r.ok ? "ok" : String(r.code))).sort(), ["STALE", "ok"], "ผล");
    eq([(await cabinsOf(vid)).map((c) => c.code), await curRev(vid)], [[a.ok ? "RA" : "RB"], r0 + 1], "เนื้อผู้ชนะ");
  });
  groupLine("X");

  // ═══════════════ รอบตรวจซ้ำ (ผู้เขียนข้อสอบ · หลังโค้ด 181e72e97 · มติผู้คุม รอบ 3) ═══════════════
  //   TP = applyTemplate MN-12 (มติรอบ 2 ข้อ 9 + มติรอบ 3 รับการตีความ "ไม่มีประเภทผูกลำนั้น") · AC = การตัดสินใจของผู้สร้างที่รับแล้ว
  //   K = กุญแจเตียง/เคบินหลายรอบบันทึก (a2 จับคู่ด้วย berthKey) · W = เขียนผิดเป้า/ล้มกลางธุรกรรม/คีย์กันซ้ำข้ามชนิด · PB = เผยแพร่: วันนี้ตามเขตเวลาหน่วย + นิยามรอบ
  //   S = สิทธิ์เพิ่ม · Y = แข่ง (ผูก BOAT · แม่แบบ) + คัดลอกเรือที่มีร่าง · L = ผลไม่มีข้อความดิบ/tenantId
  const TWO = (type = "S"): CabinSpec[] => [{ code: "X1", deck: 0, type, bedType: "BUNK", sell: true, berths: BUNK }, { code: "X2", deck: 0, type, bedType: "BUNK", sell: true, berths: BUNK }];
  const fresh = async (code: string, specs: CabinSpec[], o: { pub1?: string; s2?: CabinSpec[]; vo?: Rec; unit?: string; types?: Record<string, string> } = {}): Promise<Fx> =>
    mkVessel(pool, tA, o.unit ?? uA, code, specs, o.types ?? { S: TY.S ?? "" }, { pub1: o.pub1, s2: o.s2, vo: o.vo });
  const ownTypes = async (vesselId: string) => q<{ id: string; code: string; status: string }>(`SELECT id, code, status FROM "VesselCabinType" WHERE "vesselId" = $1 ORDER BY code`, [vesselId]);
  /** เรียกบริการพร้อม opts (now ที่ฉีด) — throw = FAIL */
  const svcO = async (m: "v" | "d", name: string, ctx: Ctx, input: Rec, opts: Rec): Promise<Rec> => {
    const f = needFn(m, name);
    let r: unknown;
    try { r = await f(ctx, input, opts); } catch (e) { throw new AssertFail(`${name} throw: ${errMsg(e)}`); }
    const o = asRec(r); if (!o || typeof o.ok !== "boolean") throw new AssertFail(`${name} คืนรูปไม่ใช่ {ok}: ${fmt(r)}`);
    ALL_RESULTS.push([name, o]);
    return o;
  };
  // ── ตัวฉีดข้อผิดกลางธุรกรรม: ห่อ pg.Client.prototype.query (ตัวเดียวกับ driver adapter ของ Prisma · pg@8 ชุดเดียวในทรี) — ยิงครั้งเดียวกับคำสั่งแรกที่ตรง regex แล้วปลดเอง ──
  const FAULT: { re: RegExp | null; hits: number } = { re: null, hits: 0 };
  {
    const proto = pg.Client.prototype as unknown as Rec;
    const orig = proto.query as AnyFn;
    proto.query = function (this: unknown, ...a: unknown[]) {
      if (FAULT.re) {
        const t = typeof a[0] === "string" ? a[0] : String(asRec(a[0])?.text ?? "");
        if (FAULT.re.test(t)) {
          FAULT.re = null; FAULT.hits++;
          const e = Object.assign(new Error("QC_FAULT: ข้อผิดที่ชุดตรวจฉีดกลางธุรกรรม"), { code: "XX000" });
          const cb = a[a.length - 1];
          if (typeof cb === "function") { process.nextTick(() => (cb as AnyFn)(e)); return undefined; }
          return Promise.reject(e);
        }
      }
      return orig.apply(this, a);
    };
  }
  /** เรียกบริการขณะติดอาวุธตัวฉีด — คืน {threw, res, hits} (ข้อผิดที่ไม่รู้จัก = บั๊กของบริการ ⇒ throw ได้ตามสัญญา vtx) */
  const withFault = async (re: RegExp, call: () => Promise<unknown>): Promise<{ threw: string; res: Rec | null; hits: number }> => {
    const h0 = FAULT.hits; FAULT.re = re;
    let threw = "", res: Rec | null = null;
    try { res = asRec(await call()); } catch (e) { threw = errMsg(e); } finally { FAULT.re = null; }
    return { threw, res, hits: FAULT.hits - h0 };
  };

  section("TP", "applyTemplate MN-12 (มติรอบ 2 ข้อ 9 · มติผู้คุม รอบ 3: \"เรือยังไม่มีประเภท\" = ไม่มีประเภทผูกลำนั้น · ไม่นับประเภทใช้ร่วมของหน่วย)");
  const tplIn = (versionId: string, rev: number, key: string, o: Rec = {}): Rec => ({ unitId: uA, versionId, expectedRevision: rev, idempotencyKey: key, template: 6, ...o });
  await st("TP-1", "เรือไม่มีประเภทผูกลำ (หน่วยมีประเภทใช้ร่วม S/M อยู่) + ไม่ส่ง cabinTypeId ⇒ สร้าง STD ผูกลำนั้น 1 ตัว (ACTIVE) · ทุกเคบินใช้ STD · ผลคืน cabinTypeId = STD · ประเภทใช้ร่วมไม่ถูกใช้/ไม่เพิ่ม", async () => {
    needFx();
    const c = okR(await svc("v", "createVessel", OA(), newVessel("QTP1")), "create"); const vid = String(c.draftVersionId);
    const shared0 = await n1(`SELECT count(*)::int AS n FROM "VesselCabinType" WHERE "unitId" = $1 AND "vesselId" IS NULL`, [uA]);
    const r = okR(await svc("d", "applyTemplate", OA(), tplIn(vid, 0, idem())), "applyTemplate");
    const own = await ownTypes(String(c.id));
    eq(own.map((t) => `${t.code}:${t.status}`), ["STD:ACTIVE"], "ประเภทผูกลำ");
    eq([...new Set((await cabinsOf(vid)).map((x) => x.cabinTypeId))], [own[0]?.id], "เคบินใช้ STD");
    eq([r.cabinTypeId, await n1(`SELECT count(*)::int AS n FROM "VesselCabinType" WHERE "unitId" = $1 AND "vesselId" IS NULL`, [uA])], [own[0]?.id, shared0], "ผล/ประเภทใช้ร่วม");
  });
  await st("TP-2", "เรือมีประเภทของตัวเอง ACTIVE ตัวเดียว (+ ARCHIVED อีกตัว) + ไม่ส่ง cabinTypeId ⇒ ใช้ตัว ACTIVE · ไม่สร้าง STD", async () => {
    needFx();
    const c = okR(await svc("v", "createVessel", OA(), newVessel("QTP2")), "create"); const vid = String(c.draftVersionId), ves = String(c.id);
    const a = typeRow(tA, uA, ves, "QA"), z = typeRow(tA, uA, ves, "QZ", { status: "ARCHIVED" }); await insertRow(pool, "VesselCabinType", a); await insertRow(pool, "VesselCabinType", z);
    const r = okR(await svc("d", "applyTemplate", OA(), tplIn(vid, 0, idem())), "applyTemplate");
    eq([[...new Set((await cabinsOf(vid)).map((x) => x.cabinTypeId))], r.cabinTypeId, (await ownTypes(ves)).map((t) => t.code)], [[a.id], a.id, ["QA", "QZ"]], "ใช้ตัว ACTIVE · ไม่มี STD");
  });
  await st("TP-3", "เรือมีประเภทของตัวเอง ACTIVE หลายตัว + ไม่ส่ง cabinTypeId ⇒ INVALID_INPUT · ร่างไม่เปลี่ยน (revision 0 · ว่าง) · ไม่มี STD", async () => {
    needFx();
    const c = okR(await svc("v", "createVessel", OA(), newVessel("QTP3")), "create"); const vid = String(c.draftVersionId), ves = String(c.id);
    for (const k of ["QA", "QB"]) await insertRow(pool, "VesselCabinType", typeRow(tA, uA, ves, k));
    const fp = await fpVer(vid);
    failR(await svc("d", "applyTemplate", OA(), tplIn(vid, 0, idem())), "INVALID_INPUT", "หลายตัว");
    eq([await fpVer(vid), (await ownTypes(ves)).map((t) => t.code)], [fp, ["QA", "QB"]], "ไม่เขียน");
  });
  await st("TP-4", "ส่ง cabinTypeId ที่ ARCHIVED ⇒ INVALID_INPUT ไม่เขียน: ประเภทใช้ร่วม ARCHIVED (SA) และประเภทผูกลำ ARCHIVED · ตัวควบคุม: ส่ง cabinTypeId ACTIVE (S ใช้ร่วม) ⇒ ใช้ตัวนั้น ไม่สร้าง STD", async () => {
    needFx();
    const c = okR(await svc("v", "createVessel", OA(), newVessel("QTP4")), "create"); const vid = String(c.draftVersionId), ves = String(c.id);
    const z = typeRow(tA, uA, ves, "QZ", { status: "ARCHIVED" }); await insertRow(pool, "VesselCabinType", z);
    const fp = await fpVer(vid);
    failR(await svc("d", "applyTemplate", OA(), tplIn(vid, 0, idem(), { cabinTypeId: TY.SA })), "INVALID_INPUT", "ใช้ร่วม ARCHIVED");
    failR(await svc("d", "applyTemplate", OA(), tplIn(vid, 0, idem(), { cabinTypeId: z.id })), "INVALID_INPUT", "ผูกลำ ARCHIVED");
    eq(await fpVer(vid), fp, "ไม่เขียน");
    okR(await svc("d", "applyTemplate", OA(), tplIn(vid, 0, idem(), { cabinTypeId: TY.S })), "S");
    eq([[...new Set((await cabinsOf(vid)).map((x) => x.cabinTypeId))], (await ownTypes(ves)).map((t) => t.code)], [[TY.S], ["QZ"]], "ใช้ S · ไม่มี STD");
  });
  await st("TP-5", "STD อยู่ในธุรกรรมเดียวกับผัง: ฉีดข้อผิดที่ INSERT VesselBerth (หลังสร้าง STD + ดาดฟ้า/เคบิน/โปรไฟล์) ⇒ applyTemplate ไม่ ok · ไม่มี STD ค้าง · ร่างว่าง revision 0 · ไม่มีโปรไฟล์ค้าง · ตัวควบคุม: ตัวฉีดยิงจริง 1 ครั้ง แล้วเรียกซ้ำ (ไม่ฉีด) ได้ STD 1 ตัว", async () => {
    needFx();
    const c = okR(await svc("v", "createVessel", OA(), newVessel("QTP5")), "create"); const vid = String(c.draftVersionId), ves = String(c.id);
    const fp = await fpVer(vid);
    const o = await withFault(/INSERT INTO "VesselBerth"/, () => needFn("d", "applyTemplate")(OA(), tplIn(vid, 0, idem())) as Promise<unknown>);
    eq(o.hits, 1, "ตัวควบคุม: ตัวฉีดยิง (adapter ใช้ pg.Client ตัวเดียวกัน)");
    ok(o.threw || o.res?.ok === false, `applyTemplate ok ทั้งที่ INSERT เตียงล้ม: ${fmt(o.res)}`);
    eq([(await ownTypes(ves)).length, await fpVer(vid), await n1(`SELECT count(*)::int AS n FROM "VesselCabinProfile" WHERE "vesselId" = $1`, [ves])], [0, fp, 0], "ไม่มีอะไรค้าง (STD · ร่าง · โปรไฟล์)");
    okR(await svc("d", "applyTemplate", OA(), tplIn(vid, 0, idem())), "ซ้ำไม่ฉีด");
    eq((await ownTypes(ves)).map((t) => t.code), ["STD"], "STD 1 ตัว");
  });
  groupLine("TP");

  section("AC", "การตัดสินใจของผู้สร้างที่ผู้คุมรับแล้ว (wo-notes ข้อ 9 10 12 8)");
  await st("AC-1", "publishVersion ส่ง pin ไม่ว่างขณะไม่มีรอบให้ย้าย ⇒ INVALID_INPUT · ไม่เขียนอะไร (ไม่มี event/audit) · ตัวควบคุม: pin ว่าง ⇒ เผยแพร่ได้", async () => {
    needFx(); const f = await fresh("QAC1", SMALL(), { pub1: "2027-01-01", s2: SMALL() }); const vid = v2Of(f).versionId; const fp = await fpVer(vid);
    failR(await svc("d", "publishVersion", OA(), pubIn(vid, await curRev(vid), idem(), "2027-03-01", { pin: [{ departureId: rid("dep") }] })), "INVALID_INPUT", "pin");
    await noWrite(vid, fp, "pin");
    okR(await svc("d", "publishVersion", OA(), pubIn(vid, await curRev(vid), idem(), "2027-03-01")), "pin ว่าง");
  });
  await st("AC-2", "discardDraft: ลบโปรไฟล์ที่ไม่มีเคบินใดอ้าง (เคบินใหม่ในร่าง N9) แต่ไม่ลบโปรไฟล์ที่เวอร์ชันเผยแพร่ยังอ้าง (X2 ถูกลบออกจากร่างแล้ว · X1 ยังอยู่) ", async () => {
    needFx(); const f = await fresh("QAC2", TWO(), { pub1: "2027-01-01" });
    const d = okR(await svc("d", "openDraft", OA(), { unitId: uA, vesselId: f.vessel }), "open"); const vid = String(d.versionId);
    const p = await payloadOf(vid); const x2 = p.cabins.find((c) => c.code === "X2");
    p.cabins = p.cabins.filter((c) => c !== x2); p.berths = p.berths.filter((b) => b.cabinId !== x2?.id);
    p.cabins.push({ tempId: "tn9", deckId: p.decks[0]?.id, code: "N9", cabinTypeId: TY.S, bedType: "BUNK", sellPerBerth: true, sortOrder: 9, layout: { x: 6, y: 0, w: 2, h: 1 } });
    p.berths.push({ tempId: "tn9b", cabinId: "tn9", code: "ล่าง", sortOrder: 0, bedKind: "BUNK_LOWER", sellable: true });
    okR(await svc("d", "saveDraft", OA(), saveIn(vid, 0, idem(), p)), "save");
    const n9 = (await cabinsOf(vid)).find((c) => c.code === "N9")?.cabinKey ?? "";
    ok(await profileOf(f.vessel, n9), "ไม่มีโปรไฟล์ N9 หลังบันทึก");
    okR(await svc("d", "discardDraft", OA(), { unitId: uA, versionId: vid, expectedRevision: 1 }), "discard");
    eq([!!(await profileOf(f.vessel, f.v1.cabins.X1?.cabinKey ?? "")), !!(await profileOf(f.vessel, f.v1.cabins.X2?.cabinKey ?? "")), !!(await profileOf(f.vessel, n9))], [true, true, false], "โปรไฟล์ X1 · X2 · N9");
  });
  await st("AC-3", "setVesselStatus ARCHIVED ของเรือที่ TripProduct.vesselId ชี้อยู่ (ไม่มีรอบ) ⇒ ok + คำเตือน PRODUCT_LINKED (มี id สินค้า) · เรือ ARCHIVED จริง", async () => {
    needFx(); const f = await fresh("QAC3", SMALL());
    const prodId = rid("prd");
    await insertRow(pool, "TripProduct", { id: prodId, tenantId: tA, unitId: uA, productType: "LIVEABOARD", sourceKind: "OWN", slug: `qc-l12-${hex(5)}`, status: "DRAFT", title: { th: "ทริปเรือ", en: "Boat trip" }, body: {}, currency: "THB", vesselId: f.vessel, updatedAt: nowD() });
    const r = okR(await svc("v", "setVesselStatus", OA(), { unitId: uA, vesselId: f.vessel, status: "ARCHIVED", expectedUpdatedAt: await uaOf("Vessel", f.vessel) }), "archive");
    const s = JSON.stringify(r);
    ok(s.includes("PRODUCT_LINKED") && s.includes(prodId), `ไม่มีคำเตือน PRODUCT_LINKED/id สินค้า: ${fmt(r)}`);
    eq((await q<{ s: string }>(`SELECT status AS s FROM "Vessel" WHERE id = $1`, [f.vessel]))[0]?.s, "ARCHIVED", "สถานะ");
  });
  await st("AC-5", "ใบ §6 \"เก็บเรือ (ARCHIVED) ∥ เผยแพร่/บันทึกร่าง · ARCHIVED ก่อน ⇒ VESSEL_ARCHIVED\" (ลำดับเรียง = เก็บก่อน แล้วบันทึก): ร่างของเรือที่เก็บแล้ว — saveDraft · applyTemplate ⇒ VESSEL_ARCHIVED · ร่างไม่เปลี่ยน · discardDraft บนเรือ ARCHIVED ⇒ ok ร่างหายพร้อมลูก (ORACLE-EDIT มติรอบ 3 ข้อ 1: จากข้อมูลเป็นด่าน)", async () => {
    needFx(); const f = await fresh("QAC5", SMALL(), { vo: { status: "ARCHIVED" } }); const vid = f.v1.versionId; const fp = await fpVer(vid);
    const c = okR(await svc("v", "createVessel", OA(), newVessel("QAC5E")), "create เรือว่าง");
    await pool.query(`UPDATE "Vessel" SET status = 'ARCHIVED' WHERE id = $1`, [String(c.id)]);
    const p = await payloadOf(vid); const c0 = p.cabins[0]; if (c0) c0.code = "AR";
    const a = await svc("d", "saveDraft", OA(), saveIn(vid, await curRev(vid), idem(), p));
    const b = await svc("d", "applyTemplate", OA(), tplIn(String(c.draftVersionId), 0, idem(), { cabinTypeId: TY.S }));
    eq([a.ok ? "ok" : String(a.code), b.ok ? "ok" : String(b.code)], ["VESSEL_ARCHIVED", "VESSEL_ARCHIVED"], "saveDraft · applyTemplate บนเรือ ARCHIVED");
    eq([await fpVer(vid), (await cabinsOf(String(c.draftVersionId))).length], [fp, 0], "ไม่เขียน");
    okR(await svc("d", "discardDraft", OA(), { unitId: uA, versionId: vid, expectedRevision: await curRev(vid) }), "discardDraft บนเรือ ARCHIVED (มติรอบ 3 ข้อ 1: ล้างร่างค้างได้)");
    eq([await ver(vid), (await cabinsOf(vid)).length, (await berthsOf(vid)).length, (await draftsOf(f.vessel)).length], [null, 0, 0, 0], "ร่างหายพร้อมลูก");
  });
  await st("AC-4", "openDraft บนเรือ ARCHIVED ⇒ VESSEL_ARCHIVED ทั้งกรณีไม่มีร่าง (ไม่มีร่างเกิด) และกรณีมีร่างเดิม (ไม่คืนร่างเดิม · ร่าง/revision ไม่เปลี่ยน) (ORACLE-EDIT มติรอบ 3 ข้อ 1: กรณีมีร่างจากข้อมูลเป็นด่าน)", async () => {
    needFx(); const f = await fresh("QAC4", SMALL(), { pub1: "2027-01-01", vo: { status: "ARCHIVED" } });
    failR(await svc("d", "openDraft", OA(), { unitId: uA, vesselId: f.vessel }), "VESSEL_ARCHIVED", "archived");
    eq((await draftsOf(f.vessel)).length, 0, "ไม่มีร่าง");
    const g = await fresh("QAC4B", SMALL(), { vo: { status: "ARCHIVED" } }); const gv = g.v1.versionId; const fp = await fpVer(gv);
    failR(await svc("d", "openDraft", OA(), { unitId: uA, vesselId: g.vessel }), "VESSEL_ARCHIVED", "archived + มีร่างเดิม");
    eq([(await draftsOf(g.vessel)).map((x) => x.id), await fpVer(gv)], [[gv], fp], "ร่างเดิมไม่เปลี่ยน");
  });
  groupLine("AC");

  section("K", "กุญแจเตียง/เคบินตลอดหลายรอบบันทึก (a2 จับคู่เตียงเก่า↔ใหม่ด้วย berthKey)");
  let KF: Fx | null = null, kDraft = "", kX = { id: "", berthKey: "", sortKey: "" };
  await st("K-1", "ร่างจากเวอร์ชันเผยแพร่ → ลบเตียง X (X1/บน) → บันทึก → เพิ่มเตียงใหม่รหัส/ลำดับเดียวกับ X → บันทึก ⇒ เตียงใหม่ได้ berthKey ใหม่ (≠ X · ไม่เคยใช้ในเรือ) และ id ใหม่ · ทุกเตียงที่ไม่แตะคง id + berthKey + sortKey (= ของ v1) ทั้งสามรอบ · cabinKey คงเดิม", async () => {
    needFx(); KF = await fresh("QK1", TWO(), { pub1: "2027-01-01" });
    const d = okR(await svc("d", "openDraft", OA(), { unitId: uA, vesselId: KF.vessel }), "open"); kDraft = String(d.versionId);
    const snap = async () => new Map((await berthsOf(kDraft)).map((b) => [b.berthKey, `${b.id}#${b.sortKey}#${b.cabinId}`] as [string, string]));
    const s0 = await snap(); const c0 = (await cabinsOf(kDraft)).map((c) => `${c.id}|${c.cabinKey}`).sort();
    const v1b = new Map((await berthsOf(KF.v1.versionId)).map((b) => [b.berthKey, b.sortKey] as [string, string]));
    const xb = KF.v1.berths["X1/บน"]; if (!xb) throw new AssertFail("ฟิกซ์เจอร์ไม่มี X1/บน");
    const p1 = await payloadOf(kDraft); const xRow = p1.berths.find((b) => b.berthKey === xb.berthKey); ok(xRow, "ร่างไม่มีเตียง X");
    kX = { id: String(xRow?.id), berthKey: xb.berthKey, sortKey: xb.sortKey };
    p1.berths = p1.berths.filter((b) => b !== xRow);
    okR(await svc("d", "saveDraft", OA(), saveIn(kDraft, 0, idem(), p1)), "ลบ X");
    const s1 = await snap();
    const ever = await everKeys(KF.vessel);
    const p2 = await payloadOf(kDraft); p2.berths.push({ tempId: "tkx", cabinId: String(xRow?.cabinId), code: "บน", sortOrder: 1, bedKind: "BUNK_UPPER", sellable: true });
    okR(await svc("d", "saveDraft", OA(), saveIn(kDraft, 1, idem(), p2)), "เพิ่มเตียงใหม่");
    const s2 = await snap();
    const added = [...s2.keys()].filter((k) => !s1.has(k));
    eq(added.length, 1, "เตียงใหม่ 1");
    const nk = added[0] ?? "";
    eq([nk === kX.berthKey, ever.berth.has(nk), (s2.get(nk) ?? "").split("#")[0] === kX.id], [false, false, false], "กุญแจ/id ของเตียงใหม่ไม่ซ้ำ X/ของเดิม");
    const untouched = [...s0.keys()].filter((k) => k !== kX.berthKey);
    const drift = untouched.filter((k) => s1.get(k) !== s0.get(k) || s2.get(k) !== s0.get(k) || (s0.get(k) ?? "").split("#")[1] !== v1b.get(k));
    eq(drift, [], "เตียงที่ไม่แตะเปลี่ยน id/sortKey/cabinId");
    eq((await cabinsOf(kDraft)).map((c) => `${c.id}|${c.cabinKey}`).sort(), c0, "เคบินคง id/cabinKey");
    INFO.push(`K-1: sortKey เตียงใหม่ ${(s2.get(nk) ?? "").split("#")[1]} · ของ X ${kX.sortKey} (เท่ากันได้ตามสูตร berthSortKey — a2 จับคู่ด้วย berthKey ไม่ใช่ sortKey)`);
  });
  await st("K-2", "คืนชีพเตียงที่ลบ: ส่งแถวเดิมของ X (id+berthKey+sortKey เดิม) ⇒ INVALID_INPUT · แถวใหม่ (tempId) ถือ berthKey ของ X ⇒ INVALID_INPUT|PLAN_INVALID(KEY_REUSED) · ไม่เขียน", async () => {
    needFx(); if (!kDraft || !KF) throw new AssertFail("ไม่มีร่าง K (K-1)");
    const r0 = await curRev(kDraft); const fp = await fpVer(kDraft);
    const p = await payloadOf(kDraft); const sib = p.berths.find((b) => b.code === "ล่าง" && p.cabins.find((c) => c.id === b.cabinId)?.code === "X1");
    p.berths.push({ id: kX.id, berthKey: kX.berthKey, sortKey: kX.sortKey, cabinId: sib?.cabinId, code: "Z", sortOrder: 5, bedKind: "BUNK_UPPER", sellable: true });
    failR(await svc("d", "saveDraft", OA(), saveIn(kDraft, r0, idem(), p)), "INVALID_INPUT", "แถวเดิมของ X");
    const p2 = await payloadOf(kDraft); p2.berths.push({ tempId: "tz", berthKey: kX.berthKey, cabinId: sib?.cabinId, code: "Z", sortOrder: 5, bedKind: "BUNK_UPPER", sellable: true });
    failR(await svc("d", "saveDraft", OA(), saveIn(kDraft, r0, idem(), p2)), ["INVALID_INPUT", "PLAN_INVALID"], "แถวใหม่ถือกุญแจ X");
    eq([await curRev(kDraft), await fpVer(kDraft)], [r0, fp], "ไม่เขียน");
  });
  await st("K-3", "ลูกข่ายสลับกุญแจระหว่างแถวเดิม (berthKey/sortKey ของสองเตียง · cabinKey ของสองเคบิน) ⇒ INVALID_INPUT ทั้งสองทาง · ไม่เขียน", async () => {
    needFx(); if (!kDraft) throw new AssertFail("ไม่มีร่าง K (K-1)");
    const r0 = await curRev(kDraft); const fp = await fpVer(kDraft);
    const p = await payloadOf(kDraft); const [b1, b2] = p.berths; if (b1 && b2) { const t = [b1.berthKey, b1.sortKey]; b1.berthKey = b2.berthKey; b1.sortKey = b2.sortKey; [b2.berthKey, b2.sortKey] = t; }
    failR(await svc("d", "saveDraft", OA(), saveIn(kDraft, r0, idem(), p)), "INVALID_INPUT", "สลับกุญแจเตียง");
    const p2 = await payloadOf(kDraft); const [c1, c2] = p2.cabins; if (c1 && c2) { const t = c1.cabinKey; c1.cabinKey = c2.cabinKey; c2.cabinKey = t; }
    failR(await svc("d", "saveDraft", OA(), saveIn(kDraft, r0, idem(), p2)), "INVALID_INPUT", "สลับกุญแจเคบิน");
    eq([await curRev(kDraft), await fpVer(kDraft)], [r0, fp], "ไม่เขียน");
  });
  await st("K-4", "ย้ายเตียงเดิมข้ามเคบิน (X2/ล่าง → X1) ⇒ PLAN_INVALID มี issue BERTH_KEY_MOVED · ไม่เขียน", async () => {
    needFx(); if (!kDraft) throw new AssertFail("ไม่มีร่าง K (K-1)");
    const r0 = await curRev(kDraft); const fp = await fpVer(kDraft);
    const p = await payloadOf(kDraft); const x1 = p.cabins.find((c) => c.code === "X1"), x2 = p.cabins.find((c) => c.code === "X2");
    const b = p.berths.find((x) => x.cabinId === x2?.id && x.code === "ล่าง"); if (b) { b.cabinId = x1?.id; b.code = "ย้าย"; b.sortOrder = 7; }
    const r = failR(await svc("d", "saveDraft", OA(), saveIn(kDraft, r0, idem(), p)), "PLAN_INVALID", "ย้ายข้ามเคบิน");
    ok(issueCodes(r).includes("BERTH_KEY_MOVED"), `issues ${issueCodes(r).join(",")}`);
    eq([await curRev(kDraft), await fpVer(kDraft)], [r0, fp], "ไม่เขียน");
  });
  groupLine("K");

  section("W", "เขียนผิดเป้า · ล้มกลางธุรกรรม · คีย์กันซ้ำข้ามชนิด");
  await st("W-1", "saveDraft ใส่ id ของแถวจากเวอร์ชันอื่น (v1 เผยแพร่ของลำเดียวกัน) · เรืออื่น (ร่าง SV) · ร้านอื่น (QBV) — ดาดฟ้า/เคบิน/เตียง ⇒ INVALID_INPUT ทุกทาง · ไม่เขียน (ร่าง + เวอร์ชันต้นทาง)", async () => {
    needFx(); if (!kDraft || !KF) throw new AssertFail("ไม่มีร่าง K (K-1)"); const sv = fx(SV), bv = fx(BV);
    const r0 = await curRev(kDraft); const fp = await fpVer(kDraft); const fps = [await fpVer(KF.v1.versionId), await fpVer(sv.v1.versionId), await fpVer(bv.v1.versionId)];
    const src: [string, Plan][] = [["v1 ลำเดียวกัน", KF.v1], ["เรืออื่น", sv.v1], ["ร้านอื่น", bv.v1]];
    const bad: string[] = [];
    for (const [tag, pl] of src) {
      const fb = Object.values(pl.berths)[0], fc = Object.values(pl.cabins)[0];
      const muts: [string, (p: Payload) => void][] = [
        ["deck", (p) => { const d = p.decks[0]; if (d) { const old = d.id; d.id = pl.decks.find(Boolean); for (const c of p.cabins) if (c.deckId === old) c.deckId = d.id; } }],
        ["cabin", (p) => { const c = p.cabins[0]; if (c && fc) { const old = c.id; c.id = fc.id; c.cabinKey = fc.cabinKey; for (const b of p.berths) if (b.cabinId === old) b.cabinId = fc.id; } }],
        ["berth", (p) => { const b = p.berths[0]; if (b && fb) { b.id = fb.id; b.berthKey = fb.berthKey; b.sortKey = fb.sortKey; } }],
      ];
      for (const [what, mut] of muts) { const p = await payloadOf(kDraft); mut(p); const r = await svc("d", "saveDraft", OA(), saveIn(kDraft, r0, idem(), p)); if (r.ok !== false || r.code !== "INVALID_INPUT") bad.push(`${tag}/${what} ⇒ ${fmt(r).slice(0, 90)}`); }
    }
    eq(bad, [], "ผล");
    eq([await curRev(kDraft), await fpVer(kDraft), await fpVer(KF.v1.versionId), await fpVer(sv.v1.versionId), await fpVer(bv.v1.versionId)], [r0, fp, ...fps], "ไม่เขียน");
  });
  await st("W-2", "saveDraft อ้าง deckId/cabinId ของแถวในเวอร์ชันอื่น (ไม่อยู่ในผัง) ⇒ PLAN_INVALID ORPHAN_ROW · cabinTypeId ของเรืออื่น (ประเภทผูก OV) ⇒ CABIN_TYPE_OTHER_VESSEL · ของร้านอื่น ⇒ CABIN_TYPE_UNKNOWN · ไม่เขียน", async () => {
    needFx(); if (!kDraft || !KF) throw new AssertFail("ไม่มีร่าง K (K-1)");
    const r0 = await curRev(kDraft); const fp = await fpVer(kDraft);
    const cases: [string, (p: Payload) => void, string][] = [
      ["deckId ของ v1", (p) => { const c = p.cabins[0]; if (c) c.deckId = KF?.v1.decks.find(Boolean); }, "ORPHAN_ROW"],
      ["cabinId ของ v1", (p) => { p.berths.push({ tempId: "tw2", cabinId: Object.values(KF?.v1.cabins ?? {})[0]?.id, code: "W", sortOrder: 9, bedKind: "BUNK_LOWER", sellable: true }); }, "ORPHAN_ROW"],
      ["ประเภทเรืออื่น", (p) => { const c = p.cabins[0]; if (c) c.cabinTypeId = TY.X; }, "CABIN_TYPE_OTHER_VESSEL"],
      ["ประเภทร้านอื่น", (p) => { const c = p.cabins[0]; if (c) c.cabinTypeId = TY.B; }, "CABIN_TYPE_UNKNOWN"],
    ];
    const bad: string[] = [];
    for (const [tag, mut, code] of cases) { const p = await payloadOf(kDraft); mut(p); const r = await svc("d", "saveDraft", OA(), saveIn(kDraft, r0, idem(), p)); if (r.ok !== false || r.code !== "PLAN_INVALID" || !issueCodes(r).includes(code)) bad.push(`${tag} ⇒ ${fmt(r).slice(0, 90)}`); }
    eq(bad, [], "ผล"); eq([await curRev(kDraft), await fpVer(kDraft)], [r0, fp], "ไม่เขียน");
  });
  await st("W-3", "เป้าหมายไม่ใช่ร่าง ⇒ NOT_DRAFT ไม่เขียน: saveDraft/applyTemplate บน PUBLISHED (v1 ของ K) · saveDraft/applyTemplate/publishVersion/discardDraft บน RETIRED", async () => {
    needFx(); if (!KF) throw new AssertFail("ไม่มีฟิกซ์เจอร์ K (K-1)");
    const rf = await fresh("QW3", SMALL(), { pub1: "2027-01-01" });
    await pool.query(`UPDATE "VesselDeckPlanVersion" SET status = 'RETIRED', "retiredAt" = now() WHERE id = $1`, [rf.v1.versionId]);
    const pubV = KF.v1.versionId, retV = rf.v1.versionId; const fp1 = await fpVer(pubV), fp2 = await fpVer(retV);
    const bad: string[] = [];
    const chk = async (tag: string, r: Rec) => { if (r.ok !== false || r.code !== "NOT_DRAFT") bad.push(`${tag} ⇒ ${fmt(r).slice(0, 80)}`); };
    await chk("save PUBLISHED", await svc("d", "saveDraft", OA(), saveIn(pubV, 0, idem(), await payloadOf(pubV))));
    await chk("template PUBLISHED", await svc("d", "applyTemplate", OA(), tplIn(pubV, 0, idem(), { cabinTypeId: TY.S })));
    await chk("save RETIRED", await svc("d", "saveDraft", OA(), saveIn(retV, 0, idem(), await payloadOf(retV))));
    await chk("template RETIRED", await svc("d", "applyTemplate", OA(), tplIn(retV, 0, idem(), { cabinTypeId: TY.S })));
    await chk("publish RETIRED", await svc("d", "publishVersion", OA(), pubIn(retV, 0, idem(), "2027-06-01")));
    await chk("discard RETIRED", await svc("d", "discardDraft", OA(), { unitId: uA, versionId: retV, expectedRevision: 0 }));
    eq(bad, [], "ผล"); eq([await fpVer(pubV), await fpVer(retV)], [fp1, fp2], "ไม่เขียน");
  });
  await st("W-4", "saveDraft ล้มกลางธุรกรรม (ฉีดข้อผิดที่ INSERT VesselBerth = ขั้นสุดท้าย หลังลบเตียง/แก้เคบิน/เพิ่มโปรไฟล์+เคบิน) ⇒ ไม่ ok · ร่างไม่เปลี่ยน (ลายนิ้วมือ · revision · lastIdemKey) · ไม่มีโปรไฟล์ค้าง · ตัวควบคุม: ตัวฉีดยิง 1 ครั้ง · ส่งซ้ำคีย์เดิม (ไม่ฉีด) ⇒ บันทึกจริง replayed:false", async () => {
    needFx(); if (!kDraft || !KF) throw new AssertFail("ไม่มีร่าง K (K-1)");
    const r0 = await curRev(kDraft); const fp = await fpVer(kDraft); const k0 = (await ver(kDraft))?.idemKey;
    const prof0 = await n1(`SELECT count(*)::int AS n FROM "VesselCabinProfile" WHERE "vesselId" = $1`, [KF.vessel]);
    const p = await payloadOf(kDraft);
    const x1 = p.cabins.find((c) => c.code === "X1"); if (x1) x1.code = "X1R"; // แก้เคบินเดิม (รหัสชั่วคราว + UPDATE)
    const dropB = p.berths.find((b) => b.cabinId === p.cabins.find((c) => c.code === "X2")?.id); p.berths = p.berths.filter((b) => b !== dropB); // ลบเตียง
    p.cabins.push({ tempId: "tw4", deckId: p.decks[0]?.id, code: "W4", cabinTypeId: TY.S, bedType: "BUNK", sellPerBerth: true, sortOrder: 8, layout: { x: 8, y: 0, w: 2, h: 1 } });
    p.berths.push({ tempId: "tw4b", cabinId: "tw4", code: "ล่าง", sortOrder: 0, bedKind: "BUNK_LOWER", sellable: true });
    const key = idem();
    const o = await withFault(/INSERT INTO "VesselBerth"/, () => needFn("d", "saveDraft")(OA(), saveIn(kDraft, r0, key, p)) as Promise<unknown>);
    eq(o.hits, 1, "ตัวควบคุม: ตัวฉีดยิง");
    ok(o.threw || o.res?.ok === false, `saveDraft ok ทั้งที่ INSERT เตียงล้ม: ${fmt(o.res)}`);
    eq([await fpVer(kDraft), await curRev(kDraft), (await ver(kDraft))?.idemKey, await n1(`SELECT count(*)::int AS n FROM "VesselCabinProfile" WHERE "vesselId" = $1`, [KF.vessel])], [fp, r0, k0, prof0], "ไม่มีอะไรค้าง");
    const r = okR(await svc("d", "saveDraft", OA(), saveIn(kDraft, r0, key, p)), "ส่งซ้ำ");
    eq([r.replayed, r.revision, (await cabinsOf(kDraft)).map((c) => c.code).sort()], [false, r0 + 1, ["W4", "X1R", "X2"]], "บันทึกจริง");
  });
  await st("W-5", "คีย์กันซ้ำข้ามชนิด (คอลัมน์เดียวต่อเวอร์ชัน): saveDraft(k1) แล้ว applyTemplate(k1) / publishVersion(k1) ⇒ IDEMPOTENCY_MISMATCH (ไม่ replay ผิดชนิด) · applyTemplate(k3) แล้ว saveDraft(k3) ⇒ IDEMPOTENCY_MISMATCH · saveDraft(k1)→saveDraft(k2)→ยิง k1 ซ้ำ ⇒ STALE ไม่ทำซ้ำ · ไม่เขียนทุกกรณี", async () => {
    needFx();
    const c = okR(await svc("v", "createVessel", OA(), newVessel("QW5")), "create"); const vid = String(c.draftVersionId);
    const k3 = idem();
    okR(await svc("d", "applyTemplate", OA(), tplIn(vid, 0, k3, { cabinTypeId: TY.S })), "template k3");
    let fp = await fpVer(vid);
    failR(await svc("d", "saveDraft", OA(), saveIn(vid, 0, k3, await payloadOf(vid))), "IDEMPOTENCY_MISMATCH", "save ด้วยคีย์ของ template");
    eq(await fpVer(vid), fp, "ไม่เขียน (k3)");
    const k1 = idem(), p1 = await payloadOf(vid); const c1 = p1.cabins.find((x) => x.code === "C1"); if (c1) c1.code = "K1";
    okR(await svc("d", "saveDraft", OA(), saveIn(vid, 1, k1, p1)), "save k1"); fp = await fpVer(vid);
    failR(await svc("d", "applyTemplate", OA(), tplIn(vid, 1, k1, { cabinTypeId: TY.S })), "IDEMPOTENCY_MISMATCH", "template ด้วยคีย์ของ save");
    failR(await svc("d", "publishVersion", OA(), pubIn(vid, 1, k1, "2027-06-01")), "IDEMPOTENCY_MISMATCH", "publish ด้วยคีย์ของ save");
    eq([await fpVer(vid), (await ver(vid))?.status], [fp, "DRAFT"], "ไม่เขียน (k1)");
    const p2 = await payloadOf(vid); const c2 = p2.cabins.find((x) => x.code === "K1"); if (c2) c2.code = "K2";
    okR(await svc("d", "saveDraft", OA(), saveIn(vid, 2, idem(), p2)), "save k2"); fp = await fpVer(vid);
    failR(await svc("d", "saveDraft", OA(), saveIn(vid, 1, k1, p1)), "STALE", "ยิง k1 ซ้ำหลัง k2");
    eq([await fpVer(vid), (await cabinsOf(vid)).some((x) => x.code === "K2")], [fp, true], "ไม่ทำซ้ำ");
  });
  groupLine("W");

  section("PB", "เผยแพร่: วันนี้ตามเขตเวลาของหน่วย (now ที่ฉีด · รอยต่อเที่ยงคืน) · นิยามรอบที่ต้องย้าย (§4.1 + MJ-2 + มติรอบ 2 ข้อ 8) · ผังว่าง");
  await st("PB-1", "หน่วย uA (ไม่ตั้งเขตเวลา ⇒ Asia/Bangkok): now 2027-03-01T17:01Z (BKK 2 มี.ค. 00:01) + effectiveFrom 2027-03-01 ⇒ EFFECTIVE_IN_PAST ไม่เขียน · now 2027-03-01T16:59Z (BKK 1 มี.ค. 23:59) ⇒ เผยแพร่ได้", async () => {
    needFx(); const f = await fresh("QPB1", SMALL(), { pub1: "2027-01-01", s2: SMALL() }); const vid = v2Of(f).versionId; const fp = await fpVer(vid);
    failR(await svcO("d", "publishVersion", OA(), pubIn(vid, await curRev(vid), idem(), "2027-03-01"), { now: new Date("2027-03-01T17:01:00Z") }), "EFFECTIVE_IN_PAST", "หลังเที่ยงคืน BKK");
    await noWrite(vid, fp, "หลังเที่ยงคืน");
    okR(await svcO("d", "publishVersion", OA(), pubIn(vid, await curRev(vid), idem(), "2027-03-01"), { now: new Date("2027-03-01T16:59:00Z") }), "ก่อนเที่ยงคืน BKK");
    eq([(await ver(vid))?.status, (await ver(vid))?.eff], ["PUBLISHED", "2027-03-01"], "เผยแพร่");
  });
  await st("PB-2", "เขตเวลาของหน่วยชนะ: หน่วย uA2 ตั้ง settings.timezone = America/Los_Angeles · now 2027-03-02T05:00Z (LA 1 มี.ค. 21:00 · BKK 2 มี.ค.) + effectiveFrom 2027-03-01 ⇒ เผยแพร่ได้ · now 2027-03-02T08:30Z (LA 2 มี.ค. 00:30) ⇒ EFFECTIVE_IN_PAST", async () => {
    needFx();
    await pool.query(`UPDATE "BusinessUnit" SET settings = coalesce(settings, '{}'::jsonb) || '{"timezone":"America/Los_Angeles"}'::jsonb WHERE id = $1`, [uA2]);
    const f1 = await fresh("QPB2A", SMALL(), { pub1: "2027-01-01", s2: SMALL(), unit: uA2, types: { S: TY.U2 ?? "" } });
    const f2 = await fresh("QPB2B", SMALL(), { pub1: "2027-01-01", s2: SMALL(), unit: uA2, types: { S: TY.U2 ?? "" } });
    const i1 = { ...pubIn(v2Of(f1).versionId, await curRev(v2Of(f1).versionId), idem(), "2027-03-01"), unitId: uA2 }, i2 = { ...pubIn(v2Of(f2).versionId, await curRev(v2Of(f2).versionId), idem(), "2027-03-01"), unitId: uA2 };
    failR(await svcO("d", "publishVersion", cx("u2"), i2, { now: new Date("2027-03-02T08:30:00Z") }), "EFFECTIVE_IN_PAST", "LA หลังเที่ยงคืน");
    okR(await svcO("d", "publishVersion", cx("u2"), i1, { now: new Date("2027-03-02T05:00:00Z") }), "LA ก่อนเที่ยงคืน (BKK เลยแล้ว)");
    eq([(await ver(v2Of(f1).versionId))?.status, (await ver(v2Of(f2).versionId))?.status], ["PUBLISHED", "DRAFT"], "สถานะ");
  });
  await st("PB-3", "รอบที่ไม่นับเป็น \"ต้องย้าย\": deckPlanVersionId null · เริ่มแล้ว (startsAt ≤ now วันเดียวกับวันเริ่มใช้) · CANCELLED · ปิดทริปแล้ว (แถว TripDepartureClose · สถานะ CLOSED) — มีรอบควบคุม OPEN ชี้ v1 ⇒ (ORACLE-EDIT L1.2a2) IMPACT_UNRESOLVED report.departures = [รอบควบคุม เหตุ INTEGRITY] เท่านั้น · ยกเลิกรอบควบคุม ⇒ เผยแพร่ได้ · รอบอื่นไม่ถูกแตะ", async () => {
    needFx(); const f = await fresh("QPB3", SMALL(), { pub1: "2027-01-01", s2: SMALL() }); const vid = v2Of(f).versionId; const now = new Date("2027-03-10T05:00:00Z");
    const base = { vesselId: f.vessel, deckPlanVersionId: f.v1.versionId };
    const dNull = depRow(tA, uA, { vesselId: f.vessel, localDate: "2027-04-10" });
    const dStarted = depRow(tA, uA, { ...base, localDate: "2027-03-10", startsAt: new Date("2027-03-10T01:00:00Z"), endsAt: new Date("2027-03-12T01:00:00Z") });
    const dCancel = depRow(tA, uA, { ...base, localDate: "2027-04-12", startsAt: new Date("2027-04-12T01:00:00Z"), endsAt: new Date("2027-04-14T01:00:00Z"), status: "CANCELLED" });
    const dClosed = depRow(tA, uA, { ...base, localDate: "2027-04-14", startsAt: new Date("2027-04-14T01:00:00Z"), endsAt: new Date("2027-04-16T01:00:00Z"), status: "CLOSED" });
    const dCtl = depRow(tA, uA, { ...base, localDate: "2027-04-20", startsAt: new Date("2027-04-20T01:00:00Z"), endsAt: new Date("2027-04-22T01:00:00Z") });
    for (const d of [dNull, dStarted, dCancel, dClosed, dCtl]) await insertRow(pool, "TripDeparture", d);
    await insertRow(pool, "TripDepartureClose", { id: rid("dcl"), tenantId: tA, unitId: uA, departureId: dClosed.id, closedAt: nowD(), closedByKind: "STAFF", planHash: `qc${hex(4)}`, noShowFixUntil: new Date("2027-05-01T00:00:00Z") });
    const fp = await fpVer(vid);
    const r = failR(await svcO("d", "publishVersion", OA(), pubIn(vid, await curRev(vid), idem(), "2027-03-10"), { now }), "IMPACT_UNRESOLVED", "มีรอบควบคุม"); // ORACLE-EDIT(L1.2a2)
    integOnly(r, [dCtl.id], "PB-3"); // ORACLE-EDIT(L1.2a2)
    await noWrite(vid, fp, "IMPACT_UNRESOLVED");
    await pool.query(`UPDATE "TripDeparture" SET status = 'CANCELLED' WHERE id = $1`, [dCtl.id]);
    okR(await svcO("d", "publishVersion", OA(), pubIn(vid, await curRev(vid), idem(), "2027-03-10"), { now }), "หลังยกเลิกรอบควบคุม");
    eq((await q<{ v: string | null }>(`SELECT "deckPlanVersionId" AS v FROM "TripDeparture" WHERE id = ANY($1::text[]) ORDER BY id`, [[dStarted.id, dCancel.id, dClosed.id]])).map((x) => x.v), [f.v1.versionId, f.v1.versionId, f.v1.versionId], "รอบไม่ถูกแตะ");
  });
  await st("PB-4", "เผยแพร่ผังที่ไม่มีเตียงขายได้ ⇒ PLAN_INVALID issue NO_SELLABLE_BERTH ไม่เขียน (ORACLE-EDIT มติรอบ 3 ข้อ 3 · mn-3: จากข้อมูลเป็นด่าน): (ก) ผังว่าง (ร่าง v1 ของเรือใหม่ ไม่มีดาดฟ้า/เคบิน/เตียง) · (ข) ผังมีเตียงแต่ทุกเตียง sellable=false · ตัวควบคุม: ผังเดียวกันมีเตียงขายได้ 1 ⇒ ok", async () => {
    needFx();
    const c = okR(await svc("v", "createVessel", OA(), newVessel("QPB4")), "create"); const vid = String(c.draftVersionId);
    const fa = await fpVer(vid);
    const ra = failR(await svc("d", "publishVersion", OA(), pubIn(vid, await curRev(vid), idem(), "2027-06-01")), "PLAN_INVALID", "(ก) ผังว่าง");
    ok(issueCodes(ra).includes("NO_SELLABLE_BERTH"), `(ก) issues ${issueCodes(ra).join(",")}`);
    await noWrite(vid, fa, "(ก) ผังว่าง");
    const f = await fresh("QPB4N", TWO()); const vb = f.v1.versionId;
    await pool.query(`UPDATE "VesselBerth" SET sellable = false WHERE "versionId" = $1`, [vb]); // แถวตรงบนร่าง (ตัวกันยอม)
    const fb = await fpVer(vb);
    const rb = failR(await svc("d", "publishVersion", OA(), pubIn(vb, await curRev(vb), idem(), "2027-06-01")), "PLAN_INVALID", "(ข) ทุกเตียง sellable=false");
    ok(issueCodes(rb).includes("NO_SELLABLE_BERTH"), `(ข) issues ${issueCodes(rb).join(",")}`);
    await noWrite(vb, fb, "(ข) ทุกเตียงขายไม่ได้");
    await pool.query(`UPDATE "VesselBerth" SET sellable = true WHERE id = $1`, [Object.values(f.v1.berths)[0]?.id]);
    okR(await svc("d", "publishVersion", OA(), pubIn(vb, await curRev(vb), idem(), "2027-06-01")), "ตัวควบคุม: เตียงขายได้ 1");
    const v = await ver(vb); eq([v?.status, v?.n, v?.ns], ["PUBLISHED", 4, 1], "ตัวควบคุม: สถานะ/จำนวน");
  });
  groupLine("PB");

  section("S", "สิทธิ์เพิ่ม: แยก edit/publish ทุกฟังก์ชันเขียน · ผู้ถูกจำกัดหน่วย · เรือของหน่วยอื่นในร้านเดียว · บทบาทเริ่มต้น (ข้อมูล)");
  let U2V: Fx | null = null;
  await st("S-1", "มีแค่ trips.vessel.publish ⇒ FORBIDDEN: applyTemplate · discardDraft · updateVessel · setVesselStatus · copyVessel · createCabinType · updateCabinProfile · ไม่มีอะไรเปลี่ยน", async () => {
    needFx(); const f = await fresh("QS1", SMALL(), { pub1: "2027-01-01", s2: SMALL() }); const vid = v2Of(f).versionId; const ctx = cx("pub");
    const fpT = await fpTenant(tA);
    const ck = f.v1.cabins.X1?.cabinKey ?? ""; const pid = (await profileOf(f.vessel, ck))?.id ?? "";
    const calls: ["v" | "d", string, Rec][] = [
      ["d", "applyTemplate", tplIn(vid, 0, idem(), { cabinTypeId: TY.S })], ["d", "discardDraft", { unitId: uA, versionId: vid, expectedRevision: 0 }],
      ["v", "updateVessel", { unitId: uA, vesselId: f.vessel, expectedUpdatedAt: await uaOf("Vessel", f.vessel), maxGuests: 30 }],
      ["v", "setVesselStatus", { unitId: uA, vesselId: f.vessel, status: "ARCHIVED", expectedUpdatedAt: await uaOf("Vessel", f.vessel) }],
      ["v", "copyVessel", { unitId: uA, sourceVesselId: f.vessel, code: "QS1C", name: { th: "x", en: "x" } }], ["v", "createCabinType", newType("QS1T", null)],
      ["v", "updateCabinProfile", { unitId: uA, vesselId: f.vessel, cabinKey: ck, photoFileIds: [], features: { sizeSqm: 3 }, ensuite: true, internalNote: null, expectedUpdatedAt: await uaOf("VesselCabinProfile", pid) }],
    ];
    const bad: string[] = [];
    for (const [m, n, inp] of calls) { const r = await svc(m, n, ctx, inp); if (r.ok !== false || r.code !== "FORBIDDEN") bad.push(`${n} ⇒ ${fmt(r).slice(0, 80)}`); }
    eq(bad, [], "ผล"); eq(await fpTenant(tA), fpT, "ไม่มีอะไรเปลี่ยน");
  });
  await st("S-2", "ผู้ถูกจำกัดหน่วย (uA2 · มีทุกคีย์) บน id ของหน่วย uA ⇒ NOT_FOUND: openDraft · saveDraft · applyTemplate · discardDraft (ส่ง unitId uA) · เจ้าของ A ส่ง unitId uA กับเรือ/ร่างของหน่วย uA2 ⇒ NOT_FOUND (getVessel · openDraft · saveDraft · publishVersion · discardDraft) · ไม่มีอะไรเปลี่ยน", async () => {
    needFx(); const f = await fresh("QS2", SMALL(), { s2: undefined }); const vid = f.v1.versionId;
    U2V = await fresh("QS2U", SMALL(), { unit: uA2, types: { S: TY.U2 ?? "" } }); const v2id = U2V.v1.versionId;
    const fpT = await fpTenant(tA);
    const bad: string[] = [];
    const chk = async (tag: string, r: Rec) => { if (r.ok !== false || r.code !== "NOT_FOUND") bad.push(`${tag} ⇒ ${fmt(r).slice(0, 80)}`); };
    const u2 = cx("u2");
    await chk("u2 openDraft", await svc("d", "openDraft", u2, { unitId: uA, vesselId: f.vessel }));
    await chk("u2 saveDraft", await svc("d", "saveDraft", u2, saveIn(vid, 0, idem(), await payloadOf(vid))));
    await chk("u2 applyTemplate", await svc("d", "applyTemplate", u2, tplIn(vid, 0, idem(), { cabinTypeId: TY.S })));
    await chk("u2 discard", await svc("d", "discardDraft", u2, { unitId: uA, versionId: vid, expectedRevision: 0 }));
    await chk("OA getVessel uA2", await svc("v", "getVessel", OA(), { unitId: uA, vesselId: U2V.vessel }));
    await chk("OA openDraft uA2", await svc("d", "openDraft", OA(), { unitId: uA, vesselId: U2V.vessel }));
    await chk("OA saveDraft uA2", await svc("d", "saveDraft", OA(), saveIn(v2id, 0, idem(), await payloadOf(v2id))));
    await chk("OA publish uA2", await svc("d", "publishVersion", OA(), pubIn(v2id, 0, idem(), "2027-06-01")));
    await chk("OA discard uA2", await svc("d", "discardDraft", OA(), { unitId: uA, versionId: v2id, expectedRevision: 0 }));
    eq(bad, [], "ผล"); eq(await fpTenant(tA), fpT, "ไม่มีอะไรเปลี่ยน");
  });
  await st("S-3", "ℹ️ บทบาทเริ่มต้นที่ได้ trips.vessel.edit/publish โดยปริยาย (rbac.evaluate): ตัวควบคุม STAFF ไม่มีคีย์ = ไม่ได้ · ที่เหลือบันทึกเป็นข้อมูล", async () => {
    const R0 = await tryImport("@/lib/core/rbac"); const ev = fnOf(R0.mod, "evaluate", "core/rbac") as (m: Rec, q: Rec) => boolean;
    const who: [string, Rec][] = [["OWNER", { role: "OWNER", unitAccess: ["*"], permissions: {} }], ["MANAGER", { role: "MANAGER", unitAccess: [uA], permissions: {} }], ["STAFF trips.*", { role: "STAFF", unitAccess: [uA], permissions: { "trips.*": true } }], ["STAFF ว่าง", { role: "STAFF", unitAccess: [uA], permissions: {} }]];
    const out = who.map(([n, m]) => `${n}: edit=${ev(m, { module: "trips", action: PERM_EDIT, unitId: uA })} publish=${ev(m, { module: "trips", action: PERM_PUB, unitId: uA })}`);
    eq([ev(who[3]?.[1] ?? {}, { module: "trips", action: PERM_EDIT, unitId: uA }), ev(who[3]?.[1] ?? {}, { module: "trips", action: PERM_PUB, unitId: uA })], [false, false], "STAFF ไม่มีคีย์");
    INFO.push(`S-3: บทบาทเริ่มต้น — ${out.join(" · ")}`);
  });
  groupLine("S");

  section("Y", "แข่ง: ผูก BOAT ลำเดียวกันพร้อมกัน · แม่แบบซ้อน (STD ตัวเดียว) · คัดลอกเรือที่มีร่างค้าง");
  await st("Y-1", "createVessel 2 คำขอพร้อมกันผูก BOAT ว่างตัวเดียวกัน (รหัสต่าง) ⇒ ok 1 + RESOURCE_TAKEN 1 · มีเรือผูกทรัพยากรนั้น 1 ลำ · ไม่มีเรือที่แพ้ค้าง", async () => {
    needFx(); const res = rid("rrace"); await insertRow(pool, "TripResource", { id: res, tenantId: tA, unitId: uA, kind: "BOAT", name: "ทรัพยากรแข่ง", active: true, updatedAt: nowD() });
    needFn("v", "createVessel");
    const [a, b] = await Promise.all(["QY1A", "QY1B"].map((code) => svc("v", "createVessel", OA(), newVessel(code, { resource: { mode: "LINK", resourceId: res } }))));
    eq([a, b].map((r) => (r.ok ? "ok" : String(r.code))).sort(), ["RESOURCE_TAKEN", "ok"], "ผล");
    eq([await n1(`SELECT count(*)::int AS n FROM "Vessel" WHERE "resourceId" = $1`, [res]), await n1(`SELECT count(*)::int AS n FROM "Vessel" WHERE "tenantId" = $1 AND code IN ('QY1A','QY1B')`, [tA])], [1, 1], "เรือ");
  });
  await st("Y-2", "applyTemplate 2 คำขอพร้อมกันบนร่างว่างเดียวกัน (revision 0 · คีย์ต่าง · เรือไม่มีประเภท) ⇒ ok 1 + STALE 1 · STD ผูกลำ 1 ตัว · เคบิน 6", async () => {
    needFx(); const c = okR(await svc("v", "createVessel", OA(), newVessel("QY2")), "create"); const vid = String(c.draftVersionId);
    const [a, b] = await Promise.all([svc("d", "applyTemplate", OA(), tplIn(vid, 0, idem())), svc("d", "applyTemplate", OA(), tplIn(vid, 0, idem()))]);
    eq([a, b].map((r) => (r.ok ? "ok" : String(r.code))).sort(), ["STALE", "ok"], "ผล");
    eq([(await ownTypes(String(c.id))).map((t) => t.code), (await cabinsOf(vid)).length], [["STD"], 6], "STD/เคบิน");
  });
  await st("Y-3", "copyVessel (ORACLE-EDIT มติรอบ 3 ข้อ 2 · MJ-B: ส่วนข้อมูลเป็นด่าน): (ก) เรือที่มีร่างค้าง (v1 PUBLISHED 2 เคบิน + ร่าง v2 3 เคบิน) ไม่ระบุ fromVersionId ⇒ คัดลอกจาก PUBLISHED (2 เคบิน 4 เตียง) · ร่างต้นทางไม่เปลี่ยน · เรือใหม่มีร่างเดียว · (ข) fromVersionId = ร่าง ⇒ INVALID_INPUT ไม่มีเรือใหม่ · (ค) เรือต้นทางไม่มีเวอร์ชันเผยแพร่ (มีแต่ร่าง 2 เคบิน) ⇒ ได้เรือ + ประเภทเฉพาะเรือ (คัดลอก) + ร่างว่าง v1 ไม่มีเคบิน/เตียงของร่างต้นทาง · ร่างต้นทางไม่เปลี่ยน", async () => {
    needFx(); const f = await fresh("QY3", TWO(), { pub1: "2027-01-01", s2: [...TWO(), { code: "X3", deck: 0, type: "S", bedType: "BUNK", sell: true, berths: BUNK }] });
    const fp = await fpVer(v2Of(f).versionId);
    const r = okR(await svc("v", "copyVessel", OA(), { unitId: uA, sourceVesselId: f.vessel, code: "QY3C", name: { th: "สำเนา", en: "Copy" } }), "copy");
    const nd = String(r.draftVersionId);
    eq([(await cabinsOf(nd)).map((x) => x.code).sort(), (await berthsOf(nd)).length, (await draftsOf(String(r.id))).length, await fpVer(v2Of(f).versionId)], [["X1", "X2"], 4, 1, fp], "(ก) ผล");
    failR(await svc("v", "copyVessel", OA(), { unitId: uA, sourceVesselId: f.vessel, fromVersionId: v2Of(f).versionId, code: "QY3D", name: { th: "สำเนา", en: "Copy" } }), "INVALID_INPUT", "(ข) fromVersionId = ร่าง");
    eq([await n1(`SELECT count(*)::int AS n FROM "Vessel" WHERE "tenantId" = $1 AND code = 'QY3D'`, [tA]), await fpVer(v2Of(f).versionId)], [0, fp], "(ข) ไม่มีเรือใหม่ · ร่างต้นทางไม่เปลี่ยน");
    const u = await fresh("QY3U", TWO()); const own = typeRow(tA, uA, u.vessel, "Y3Q"); await insertRow(pool, "VesselCabinType", own);
    const fpu = await fpVer(u.v1.versionId);
    const ru = okR(await svc("v", "copyVessel", OA(), { unitId: uA, sourceVesselId: u.vessel, code: "QY3E", name: { th: "สำเนา", en: "Copy" } }), "(ค) copy เรือไม่มีเวอร์ชันเผยแพร่");
    const nu = String(ru.draftVersionId); const nv = await ver(nu);
    eq([nv?.status, nv?.version, nv?.base, (await draftsOf(String(ru.id))).map((x) => x.id), (await cabinsOf(nu)).length, (await berthsOf(nu)).length,
      await n1(`SELECT count(*)::int AS n FROM "VesselDeck" WHERE "versionId" = $1`, [nu]), (await ownTypes(String(ru.id))).map((t) => t.code), await fpVer(u.v1.versionId)],
      ["DRAFT", 1, null, [nu], 0, 0, 0, ["Y3Q"], fpu], "(ค) เรือ + ประเภท + ร่างว่าง v1");
  });
  await st("Y-4", "ใบ §6 บันทึกร่าง ∥ เผยแพร่ (revision เดียวกัน · ร่างเพิ่มเตียง): ผลเดียว (save ok + publish STALE) หรือ (publish ok + save NOT_DRAFT) · berthCount/sellableBerthCount = เตียงจริงของเวอร์ชัน · event ตรงผล", async () => {
    needFx(); const f = await fresh("QY4", SMALL(), { pub1: "2027-01-01", s2: SMALL() }); const vid = v2Of(f).versionId; const r0 = await curRev(vid);
    const p = await payloadOf(vid); p.berths.push({ tempId: "ty4", cabinId: p.cabins[0]?.id, code: "เสริม", sortOrder: 2, bedKind: "EXTRA", sellable: true });
    needFn("d", "saveDraft"); needFn("d", "publishVersion");
    const [sv, pb] = await Promise.all([svc("d", "saveDraft", OA(), saveIn(vid, r0, idem(), p)), svc("d", "publishVersion", OA(), pubIn(vid, r0, idem(), "2027-03-01"))]);
    const tag = `${sv.ok ? "ok" : String(sv.code)}/${pb.ok ? "ok" : String(pb.code)}`;
    ok(tag === "ok/STALE" || tag === "NOT_DRAFT/ok", `ผล save/publish = ${tag}`);
    const v = await ver(vid); const real = await berthsOf(vid);
    if (pb.ok) eq([v?.status, v?.n, v?.ns, (await obRows(vid)).length], ["PUBLISHED", real.length, real.filter((b) => b.sellable).length, 1], "เผยแพร่ชนะ");
    else eq([v?.status, real.length, (await obRows(vid)).length], ["DRAFT", 3, 0], "บันทึกชนะ");
  });
  groupLine("Y");

  // ═══════════════ R มติผู้คุม รอบ 3 ข้อ 4 + 5 (ORACLE-EDIT ผู้เขียนข้อสอบ · 9 ธ.ค. 2569 · หลังโค้ด 7b6bb9801) ═══════════════
  section("R", "มติรอบ 3 ข้อ 4 (mapDbError mn-1 mn-2 · lengthM mn-4 · รหัสประเภทซ้ำ mn-8) + ข้อ 5 พร้อมกันตามตาราง §6 (ข) ย้ายประเภท ∥ วางเคบิน · (จ) copyVessel ∥ saveDraft · ARCHIVED ∥ saveDraft");
  // ── ตัวหยุดกลางธุรกรรม: ห่อ pg.Client.prototype.query ชั้นนอก (แบบตัวฉีดข้างบน) — คำสั่งแรกที่ตรง regex รอจนปล่อย (ธุรกรรมถือล็อกเดิมไว้) แล้วส่งจริง ──
  const PAUSE: { re: RegExp | null; gate: Promise<void> | null; hit: (() => void) | null } = { re: null, gate: null, hit: null };
  {
    const proto = pg.Client.prototype as unknown as Rec;
    const orig = proto.query as AnyFn;
    proto.query = function (this: unknown, ...a: unknown[]) {
      if (PAUSE.re && PAUSE.gate) {
        const t = typeof a[0] === "string" ? a[0] : String(asRec(a[0])?.text ?? "");
        if (PAUSE.re.test(t)) {
          PAUSE.re = null; const gate = PAUSE.gate; PAUSE.hit?.();
          const cb = a[a.length - 1];
          if (typeof cb === "function") { void gate.then(() => orig.apply(this, a)); return undefined; }
          return gate.then(() => orig.apply(this, a));
        }
      }
      return orig.apply(this, a);
    };
  }
  /** เรียก main จนหยุดที่คำสั่งแรกที่ตรง re → เรียก during (รอได้ไม่เกิน waitMs) → ปล่อย main · คืนผลทั้งคู่ + hit (หยุดจริง) + duringEarly (during จบขณะ main หยุดอยู่) */
  const withPause = async (re: RegExp, main: () => Promise<Rec>, during: () => Promise<Rec>, waitMs = 2500): Promise<{ res: Rec; dur: Rec | null; hit: boolean; duringEarly: boolean }> => {
    let release: () => void = () => undefined; const gate = new Promise<void>((r) => { release = r; });
    let hitR: () => void = () => undefined; const hitP = new Promise<void>((r) => { hitR = r; });
    PAUSE.gate = gate; PAUSE.hit = hitR; PAUSE.re = re;
    const wrap = (p: Promise<Rec>): Promise<Rec> => p.catch((e: unknown) => ({ ok: false, code: `THROW:${errMsg(e)}` }) as Rec);
    const pm = wrap(main());
    const first = await Promise.race([hitP.then(() => "hit"), pm.then(() => "done"), sleep(20_000).then(() => "timeout")]);
    PAUSE.re = null;
    let dur: Rec | null = null, duringEarly = false;
    if (first === "hit") {
      let settled = false; const pd = wrap(during()).then((r) => { settled = true; return r; });
      await Promise.race([pd, sleep(waitMs)]); duringEarly = settled;
      release(); dur = await pd;
    } else release();
    return { res: await pm, dur, hit: first === "hit", duringEarly };
  };
  const tagOf = (r: Rec | null) => (!r ? "-" : r.ok === true ? "ok" : String(r.code));
  /** ไม่มีเคบินที่ประเภทผูกเรือลำอื่น (ทั้งร้าน A) */
  const wrongVesselCabins = () => n1(`SELECT count(*)::int AS n FROM "VesselCabin" c JOIN "VesselCabinType" t ON t.id = c."cabinTypeId" WHERE c."tenantId" = $1 AND t."vesselId" IS NOT NULL AND t."vesselId" <> c."vesselId"`, [tA]);
  const isOtherVessel = (r: Rec) => r.ok === false && (r.code === "CABIN_TYPE_OTHER_VESSEL" || (r.code === "PLAN_INVALID" && issueCodes(r).includes("CABIN_TYPE_OTHER_VESSEL")));

  await st("R-1", "มติรอบ 3 ข้อ 4 mn-1 mn-2 · mapDbError (error จริงผ่าน Prisma · ROLLBACK): ข้อความหลักไม่ขึ้นต้น VESSEL_* (RAISE 23001 ที่มีคำ VESSEL_PLAN_LOCKED กลางข้อความ · CHECK ล้มที่ค่าข้อมูลมีคำ VESSEL_CABIN_TYPE_IN_USE) ⇒ null · ตัวควบคุม RAISE 'VESSEL_PLAN_LOCKED: …' ⇒ PLAN_LOCKED · 23503 ของ constraint ที่ไม่รู้จัก (qc_r1_c_fk) ⇒ null · \"update or delete on table\" (23503 NO ACTION) ⇒ IN_USE", async () => {
    needFx();
    MARK["mid VESSEL"] = "กลางข้อความ"; MARK["head VESSEL"] = "VESSEL_PLAN_LOCKED"; MARK["check value"] = "Vessel_code_check"; MARK["23503 unknown"] = "qc_r1_c_fk"; MARK["update or delete"] = "update or delete on table";
    const tmp = [`CREATE TEMP TABLE qc_r1_p (id int PRIMARY KEY)`, `CREATE TEMP TABLE qc_r1_c (p int CONSTRAINT qc_r1_c_fk REFERENCES qc_r1_p)`];
    await expectMap([
      ["mid VESSEL", [`DO $$ BEGIN RAISE EXCEPTION 'ข้อผิดอื่น: คำว่า VESSEL_PLAN_LOCKED อยู่กลางข้อความ' USING ERRCODE = '23001'; END $$`], null],
      ["head VESSEL", [`DO $$ BEGIN RAISE EXCEPTION 'VESSEL_PLAN_LOCKED: ตัวควบคุมของ R-1' USING ERRCODE = '23001'; END $$`], "PLAN_LOCKED"],
      ["check value", [`INSERT INTO "Vessel" (id, "tenantId", "unitId", code, name, status, "maxGuests", "photoFileIds", "updatedAt") VALUES ('${rid("ves")}', '${tA}', '${uA}', 'bad code', '{"th":"VESSEL_CABIN_TYPE_IN_USE: x","en":"x"}', 'ACTIVE', 10, '{}', now())`], null],
      ["23503 unknown", [...tmp, `INSERT INTO qc_r1_c VALUES (5)`], null],
      ["update or delete", [...tmp, `INSERT INTO qc_r1_p VALUES (1)`, `INSERT INTO qc_r1_c VALUES (1)`, `DELETE FROM qc_r1_p WHERE id = 1`], "IN_USE"],
    ]);
  });
  await st("R-2", "มติรอบ 3 ข้อ 4 mn-4 · lengthM ทศนิยม 3 หลัก ⇒ INVALID_INPUT (createVessel 25.125 ไม่มีเรือเกิด · updateVessel 12.345 ค่าเดิมคง) · ตัวควบคุม 2 หลัก (25.12) ⇒ ok เก็บ 25.12", async () => {
    needFx();
    failR(await svc("v", "createVessel", OA(), newVessel("QR2A", { lengthM: 25.125 })), "INVALID_INPUT", "create 25.125");
    eq(await n1(`SELECT count(*)::int AS n FROM "Vessel" WHERE "tenantId" = $1 AND code = 'QR2A'`, [tA]), 0, "ไม่มีเรือเกิด");
    const c = okR(await svc("v", "createVessel", OA(), newVessel("QR2B", { lengthM: 25.12 })), "ตัวควบคุม 25.12"); const id = String(c.id);
    failR(await svc("v", "updateVessel", OA(), { unitId: uA, vesselId: id, expectedUpdatedAt: await uaOf("Vessel", id), lengthM: 12.345 }), "INVALID_INPUT", "update 12.345");
    eq((await q<{ l: string }>(`SELECT "lengthM"::text AS l FROM "Vessel" WHERE id = $1`, [id]))[0]?.l, "25.12", "ค่าเดิมคง");
  });
  await st("R-3", "มติรอบ 3 ข้อ 4 mn-8 · updateCabinType ประเภทเฉพาะเรือเปลี่ยนรหัสให้ซ้ำประเภทใช้ร่วมของหน่วย (S) ⇒ DUPLICATE_CODE ไม่เขียน · ตัวควบคุม: รหัสใหม่ไม่ซ้ำ ⇒ ok", async () => {
    needFx(); const f = await fresh("QR3", SMALL()); const own = typeRow(tA, uA, f.vessel, "R3Q"); await insertRow(pool, "VesselCabinType", own); const tid = String(own.id);
    const ua0 = await uaOf("VesselCabinType", tid);
    failR(await svc("v", "updateCabinType", OA(), { unitId: uA, cabinTypeId: tid, expectedUpdatedAt: ua0, code: "S" }), "DUPLICATE_CODE", "รหัสซ้ำประเภทใช้ร่วม S");
    eq([(await ownTypes(f.vessel)).map((t) => t.code), await uaOf("VesselCabinType", tid)], [["R3Q"], ua0], "ไม่เขียน");
    okR(await svc("v", "updateCabinType", OA(), { unitId: uA, cabinTypeId: tid, expectedUpdatedAt: ua0, code: "R3Z" }), "ตัวควบคุม");
    eq((await ownTypes(f.vessel)).map((t) => t.code), ["R3Z"], "ตัวควบคุม: รหัสใหม่");
  });
  /** ร่าง v1 ของเรือใหม่ A + เรือ B + ประเภทใช้ร่วมใหม่ T · payload ของ A ที่เพิ่มเคบินประเภท T */
  const typeRaceFx = async (tag: string) => {
    const A = await fresh(`QR${tag}A`, SMALL()), Bv = await fresh(`QR${tag}B`, SMALL());
    const T = String(okR(await svc("v", "createCabinType", OA(), newType(`R${tag}`, null)), `ประเภท ${tag}`).id);
    const vid = A.v1.versionId; const p = await payloadOf(vid);
    p.cabins.push({ tempId: "trt", deckId: p.decks[0]?.id, code: `T${tag}`, cabinTypeId: T, bedType: "BUNK", sellPerBerth: true, sortOrder: 9, layout: { x: 8, y: 0, w: 2, h: 1 } });
    p.berths.push({ tempId: "trtb", cabinId: "trt", code: "ล่าง", sortOrder: 0, bedKind: "BUNK_LOWER", sellable: true });
    return { A, Bv, T, vid, p, fp: await fpVer(vid), rev: await curRev(vid) };
  };
  const moveType = async (T: string, to: string) => svc("v", "updateCabinType", OA(), { unitId: uA, cabinTypeId: T, expectedUpdatedAt: await uaOf("VesselCabinType", T), vesselId: to });
  const typeRaceCheck = async (x: Awaited<ReturnType<typeof typeRaceFx>>, save: Rec, move: Rec, what: string) => {
    const ty = (await q<{ v: string | null }>(`SELECT "vesselId" AS v FROM "VesselCabinType" WHERE id = $1`, [x.T]))[0]?.v ?? null;
    const placed = (await cabinsOf(x.vid)).filter((c) => c.cabinTypeId === x.T).length;
    if (save.ok === true) { eq([tagOf(move), ty, placed], ["CABIN_TYPE_IN_USE", null, 1], `${what}: วางเคบินชนะ`); }
    else { ok(move.ok === true && isOtherVessel(save), `${what}: ผลไม่สอดคล้อง save=${fmt(save)} move=${fmt(move)}`); eq([ty, placed, await fpVer(x.vid)], [x.Bv.vessel, 0, x.fp], `${what}: ย้ายประเภทชนะ`); }
    eq(await wrongVesselCabins(), 0, `${what}: มีเคบินผิดเรือค้าง`);
  };
  await st("R-4", "มติรอบ 3 ข้อ 5 · ตาราง §6 (ข) ย้ายประเภทใช้ร่วม T ไปเรือ B ∥ saveDraft ร่างเรือ A ที่วางเคบินประเภท T — บังคับลำดับด้วยตัวหยุดกลางธุรกรรม: (1) saveDraft หยุดก่อน INSERT VesselCabin (ตรวจผังผ่านแล้ว) แล้วย้ายประเภทจบ ⇒ ย้าย ok + saveDraft CABIN_TYPE_OTHER_VESSEL (ไม่ throw) · (2) ย้ายประเภทหยุดที่ UPDATE (ถือ FOR UPDATE) แล้ว saveDraft ⇒ ย้าย ok + saveDraft CABIN_TYPE_OTHER_VESSEL|PLAN_INVALID · (3) saveDraft หยุดหลังวางเคบิน (bump revision) แล้วย้าย ⇒ save ok + ย้าย CABIN_TYPE_IN_USE · ทุกทาง: ไม่มีเคบินผิดเรือค้าง ไม่ throw", async () => {
    needFx(); needFn("d", "saveDraft"); needFn("v", "updateCabinType");
    const x1 = await typeRaceFx("41");
    const o1 = await withPause(/INSERT INTO "VesselCabin" \(/, () => svc("d", "saveDraft", OA(), saveIn(x1.vid, x1.rev, idem(), x1.p)), () => moveType(x1.T, x1.Bv.vessel));
    INFO.push(`R-4(1): hit ${o1.hit} · ย้ายจบระหว่างหยุด ${o1.duringEarly} · save ${tagOf(o1.res)} · move ${tagOf(o1.dur)}`);
    ok(o1.hit, "ตัวควบคุม: saveDraft ไม่ถึง INSERT VesselCabin");
    eq([tagOf(o1.dur), tagOf(o1.res)], ["ok", "CABIN_TYPE_OTHER_VESSEL"], "(1) ผล move/save");
    await typeRaceCheck(x1, o1.res, o1.dur ?? {}, "(1)");
    const x2 = await typeRaceFx("42");
    const o2 = await withPause(/UPDATE "VesselCabinType" SET/, () => moveType(x2.T, x2.Bv.vessel), () => svc("d", "saveDraft", OA(), saveIn(x2.vid, x2.rev, idem(), x2.p)));
    INFO.push(`R-4(2): hit ${o2.hit} · save จบระหว่างหยุด ${o2.duringEarly} · move ${tagOf(o2.res)} · save ${tagOf(o2.dur)}`);
    ok(o2.hit, "ตัวควบคุม: updateCabinType ไม่ถึง UPDATE");
    ok(o2.res.ok === true && isOtherVessel(o2.dur ?? {}), `(2) ผล move=${fmt(o2.res)} save=${fmt(o2.dur)}`);
    await typeRaceCheck(x2, o2.dur ?? {}, o2.res, "(2)");
    const x3 = await typeRaceFx("43");
    const o3 = await withPause(/UPDATE "VesselDeckPlanVersion" SET/, () => svc("d", "saveDraft", OA(), saveIn(x3.vid, x3.rev, idem(), x3.p)), () => moveType(x3.T, x3.Bv.vessel));
    INFO.push(`R-4(3): hit ${o3.hit} · ย้ายจบระหว่างหยุด ${o3.duringEarly} · save ${tagOf(o3.res)} · move ${tagOf(o3.dur)}`);
    ok(o3.hit, "ตัวควบคุม: saveDraft ไม่ถึง bump revision");
    eq([tagOf(o3.res), tagOf(o3.dur)], ["ok", "CABIN_TYPE_IN_USE"], "(3) ผล save/move");
    await typeRaceCheck(x3, o3.res, o3.dur ?? {}, "(3)");
  });
  await st("R-5", "มติรอบ 3 ข้อ 5 · (ข) แข่งจริง 3 รอบ (Promise.all ไม่บังคับลำดับ): ทุกรอบได้ผลเดียวที่สอดคล้อง — (save ok + ย้าย CABIN_TYPE_IN_USE) หรือ (ย้าย ok + save CABIN_TYPE_OTHER_VESSEL|PLAN_INVALID[CABIN_TYPE_OTHER_VESSEL]) · ไม่มีเคบินผิดเรือค้าง", async () => {
    needFx(); needFn("d", "saveDraft"); needFn("v", "updateCabinType");
    const tags: string[] = [];
    for (const k of ["51", "52", "53"]) {
      const x = await typeRaceFx(k);
      const [sv, mv] = await Promise.all([svc("d", "saveDraft", OA(), saveIn(x.vid, x.rev, idem(), x.p)), moveType(x.T, x.Bv.vessel)]);
      tags.push(`${tagOf(sv)}/${tagOf(mv)}`); await typeRaceCheck(x, sv, mv, `รอบ ${k}`);
    }
    INFO.push(`R-5: save/move ${tags.join(" · ")}`);
  });
  /** ลายเซ็นผัง: เคบิน/เตียง/ชนิด/ขายได้ (ไม่รวม id/กุญแจ — สำเนาออกกุญแจใหม่) */
  const sigOf = async (versionId: string) => (await q<{ s: string }>(`SELECT c.code || '/' || b.code || '/' || b."bedKind" || '/' || b.sellable::text || '/' || c."bedType" AS s FROM "VesselBerth" b JOIN "VesselCabin" c ON c.id = b."cabinId" WHERE b."versionId" = $1 ORDER BY 1`, [versionId])).map((r) => r.s);
  await st("R-6", "มติรอบ 3 ข้อ 5 · ตาราง §6 (จ) copyVessel ∥ saveDraft ของเรือต้นทาง (v1 PUBLISHED 2 เคบิน 4 เตียง + ร่าง v2 · save ลบ X2 เพิ่ม N6): (1) copy หยุดก่อน INSERT VesselBerth แล้ว save จบ · (2) save หยุดก่อน INSERT VesselBerth แล้ว copy · (3) แข่งจริง ⇒ ทุกทาง ทั้งคู่ ok · สำเนา = ผังเวอร์ชันเผยแพร่ v1 ครบ (เคบิน/เตียงไม่ขาดไม่เกิน) · เรือใหม่มีร่างเดียว", async () => {
    needFx(); needFn("v", "copyVessel"); needFn("d", "saveDraft");
    const mk = async (k: string) => {
      const f = await fresh(`QR6${k}`, TWO(), { pub1: "2027-01-01", s2: TWO() }); const d = v2Of(f).versionId;
      const p = await payloadOf(d); const x2 = p.cabins.find((c) => c.code === "X2");
      p.cabins = p.cabins.filter((c) => c !== x2); p.berths = p.berths.filter((b) => b.cabinId !== x2?.id);
      p.cabins.push({ tempId: "t6", deckId: p.decks[0]?.id, code: "N6", cabinTypeId: TY.S, bedType: "BUNK", sellPerBerth: true, sortOrder: 9, layout: { x: 8, y: 0, w: 2, h: 1 } });
      p.berths.push({ tempId: "t6b", cabinId: "t6", code: "ล่าง", sortOrder: 0, bedKind: "BUNK_LOWER", sellable: true });
      return { f, d, p, rev: await curRev(d), sig1: await sigOf(f.v1.versionId) };
    };
    const copy = (f: Fx, code: string) => () => svc("v", "copyVessel", OA(), { unitId: uA, sourceVesselId: f.vessel, code, name: { th: "สำเนา", en: "Copy" } });
    const check = async (x: Awaited<ReturnType<typeof mk>>, c: Rec, s: Rec, what: string) => {
      eq([tagOf(c), tagOf(s)], ["ok", "ok"], `${what}: copy/save`);
      eq([await sigOf(String(c.draftVersionId)), (await draftsOf(String(c.id))).length], [x.sig1, 1], `${what}: สำเนา = v1`);
      eq((await cabinsOf(x.d)).map((r) => r.code), ["N6", "X1"], `${what}: ร่างต้นทางได้เนื้อ save`);
    };
    const a = await mk("1"); eq(a.sig1.length, 4, "ตัวควบคุม: v1 4 เตียง");
    const o1 = await withPause(/INSERT INTO "VesselBerth" \(/, copy(a.f, "QR6C1"), () => svc("d", "saveDraft", OA(), saveIn(a.d, a.rev, idem(), a.p)));
    INFO.push(`R-6(1): hit ${o1.hit} · save จบระหว่างหยุด ${o1.duringEarly}`); ok(o1.hit, "ตัวควบคุม: copy ไม่ถึง INSERT VesselBerth");
    await check(a, o1.res, o1.dur ?? {}, "(1)");
    const b = await mk("2");
    const o2 = await withPause(/INSERT INTO "VesselBerth" \(/, () => svc("d", "saveDraft", OA(), saveIn(b.d, b.rev, idem(), b.p)), copy(b.f, "QR6C2"));
    INFO.push(`R-6(2): hit ${o2.hit} · copy จบระหว่างหยุด ${o2.duringEarly}`); ok(o2.hit, "ตัวควบคุม: save ไม่ถึง INSERT VesselBerth");
    await check(b, o2.dur ?? {}, o2.res, "(2)");
    const c = await mk("3");
    const [cr, sr] = await Promise.all([copy(c.f, "QR6C3")(), svc("d", "saveDraft", OA(), saveIn(c.d, c.rev, idem(), c.p))]);
    await check(c, cr, sr, "(3)");
  });
  await st("R-7", "มติรอบ 3 ข้อ 1 + 5 · ARCHIVED ∥ saveDraft: (1) saveDraft หยุดที่ bump revision (ถือ Vessel FOR SHARE) แล้วเก็บเรือ ⇒ การเก็บรอ (ไม่จบระหว่างหยุด) · save ok (revision +1 เนื้อใหม่) + เก็บ ok · (2) เก็บเรือหยุดที่ UPDATE Vessel (ถือ FOR UPDATE) แล้ว saveDraft ⇒ เก็บ ok + save VESSEL_ARCHIVED ร่างไม่เปลี่ยน · (3) แข่งจริง ⇒ ผลสอดคล้องสถานะ", async () => {
    needFx(); needFn("d", "saveDraft"); needFn("v", "setVesselStatus");
    const mk = async (k: string) => { const f = await fresh(`QR7${k}`, SMALL()); const vid = f.v1.versionId; const p = await payloadOf(vid); const c0 = p.cabins[0]; if (c0) c0.code = "A7"; return { f, vid, p, rev: await curRev(vid), fp: await fpVer(vid) }; };
    const arch = (f: Fx) => async () => svc("v", "setVesselStatus", OA(), { unitId: uA, vesselId: f.vessel, status: "ARCHIVED", expectedUpdatedAt: await uaOf("Vessel", f.vessel) });
    const state = async (x: Awaited<ReturnType<typeof mk>>) => [(await q<{ s: string }>(`SELECT status AS s FROM "Vessel" WHERE id = $1`, [x.f.vessel]))[0]?.s, await curRev(x.vid), (await cabinsOf(x.vid)).map((c) => c.code)];
    const a = await mk("1");
    const o1 = await withPause(/UPDATE "VesselDeckPlanVersion" SET/, () => svc("d", "saveDraft", OA(), saveIn(a.vid, a.rev, idem(), a.p)), arch(a.f));
    INFO.push(`R-7(1): hit ${o1.hit} · เก็บจบระหว่างหยุด ${o1.duringEarly} · save ${tagOf(o1.res)} · archive ${tagOf(o1.dur)}`);
    ok(o1.hit, "ตัวควบคุม: save ไม่ถึง bump"); ok(!o1.duringEarly, "เก็บเรือไม่รอ saveDraft (saveDraft ต้องถือ Vessel FOR SHARE · MJ-3)");
    eq([tagOf(o1.res), tagOf(o1.dur), ...(await state(a))], ["ok", "ok", "ARCHIVED", a.rev + 1, ["A7"]], "(1)");
    const b = await mk("2");
    const o2 = await withPause(/UPDATE "Vessel" SET/, arch(b.f), () => svc("d", "saveDraft", OA(), saveIn(b.vid, b.rev, idem(), b.p)));
    INFO.push(`R-7(2): hit ${o2.hit} · save จบระหว่างหยุด ${o2.duringEarly} · archive ${tagOf(o2.res)} · save ${tagOf(o2.dur)}`);
    ok(o2.hit, "ตัวควบคุม: เก็บเรือไม่ถึง UPDATE Vessel");
    eq([tagOf(o2.res), tagOf(o2.dur), await fpVer(b.vid)], ["ok", "VESSEL_ARCHIVED", b.fp], "(2)");
    const c = await mk("3");
    const [sv, ar] = await Promise.all([svc("d", "saveDraft", OA(), saveIn(c.vid, c.rev, idem(), c.p)), arch(c.f)()]);
    INFO.push(`R-7(3): save ${tagOf(sv)} · archive ${tagOf(ar)}`);
    eq(tagOf(ar), "ok", "(3) เก็บเรือ");
    if (sv.ok === true) eq(await state(c), ["ARCHIVED", c.rev + 1, ["A7"]], "(3) save ชนะ");
    else eq([tagOf(sv), await fpVer(c.vid)], ["VESSEL_ARCHIVED", c.fp], "(3) เก็บชนะ");
  });
  groupLine("R");

  // ═══════════════ T แยกร้าน/หน่วย ═══════════════
  section("T", "แยกร้าน/หน่วย: ทุก id ของร้าน A จากร้าน B ⇒ NOT_FOUND (ไม่มีแถวของ A เปลี่ยน) · ข้ามหน่วยในร้านเดียว");
  await st("T-1", "เจ้าของ B (หน่วย uB) เรียกทุกฟังก์ชันด้วย id ของร้าน A (เรือ · เวอร์ชัน · ประเภท · โปรไฟล์) ⇒ NOT_FOUND ทุกตัว · ลายนิ้วมือแถว Vessel* ของร้าน A ไม่เปลี่ยน · ไม่มีเรือใหม่ในร้าน B", async () => {
    needFx(); const rv = fx(RV), sv = fx(SV), dv = fx(DV);
    const fpA = await fpTenant(tA); const nB0 = await n1(`SELECT count(*)::int AS n FROM "Vessel" WHERE "tenantId" = $1`, [tB]);
    const ck = rv.v1.cabins.M1?.cabinKey ?? "", sid = sv.v1.versionId, ua = "2026-01-01T00:00:00.000Z";
    const calls: ["v" | "d", string, Rec][] = [
      ["v", "getVessel", { vesselId: rv.vessel }], ["v", "updateVessel", { vesselId: rv.vessel, expectedUpdatedAt: ua, maxGuests: 30 }], ["v", "setVesselStatus", { vesselId: rv.vessel, status: "ARCHIVED", expectedUpdatedAt: ua }],
      ["v", "copyVessel", { sourceVesselId: rv.vessel, code: "QSTEAL", name: { th: "x", en: "x" } }], ["v", "updateCabinType", { cabinTypeId: TY.S, expectedUpdatedAt: ua, sortOrder: 9 }],
      ["v", "setCabinTypeStatus", { cabinTypeId: TY.S, status: "ARCHIVED", expectedUpdatedAt: ua }], ["v", "updateCabinProfile", { vesselId: rv.vessel, cabinKey: ck, photoFileIds: [], features: { sizeSqm: 1 }, ensuite: true, internalNote: null, expectedUpdatedAt: ua }],
      ["d", "loadDeckPlanVM", { vesselId: rv.vessel }], ["d", "openDraft", { vesselId: dv.vessel }], ["d", "saveDraft", { versionId: sid, expectedRevision: 0, idempotencyKey: idem(), plan: await payloadOf(sid) }],
      ["d", "applyTemplate", { versionId: sid, expectedRevision: 0, idempotencyKey: idem(), template: 6, cabinTypeId: TY.S }], ["d", "discardDraft", { versionId: sid, expectedRevision: 0 }],
      ["d", "publishVersion", { versionId: sid, expectedRevision: 0, idempotencyKey: idem(), effectiveFrom: "2027-03-01", pin: [] }],
    ];
    const bad: string[] = [];
    for (const [m, n, inp] of calls) { const r = await svc(m, n, OB(), { unitId: uB, ...inp }); if (r.ok !== false || r.code !== "NOT_FOUND") bad.push(`${n} ⇒ ${fmt(r).slice(0, 80)}`); }
    eq(bad, [], "ผล");
    eq([await fpTenant(tA), await n1(`SELECT count(*)::int AS n FROM "Vessel" WHERE "tenantId" = $1`, [tB])], [fpA, nB0], "ไม่มีอะไรเปลี่ยน");
  });
  await st("T-2", "ข้ามหน่วยในร้านเดียว: เจ้าของ A ส่ง unitId = uA2 กับ id ของหน่วย uA (เรือ · เวอร์ชัน · ประเภท) ⇒ NOT_FOUND · ประเภทของหน่วย uA2 ใช้ในร่างหน่วย uA ⇒ PLAN_INVALID CABIN_TYPE_UNKNOWN · ตัวควบคุม: หน่วยถูก ⇒ ok", async () => {
    needFx(); const rv = fx(RV), sv = fx(SV);
    failR(await svc("v", "getVessel", OA(), { unitId: uA2, vesselId: rv.vessel }), "NOT_FOUND", "get");
    failR(await svc("d", "publishVersion", OA(), { unitId: uA2, versionId: sv.v1.versionId, expectedRevision: 0, idempotencyKey: idem(), effectiveFrom: "2027-03-01", pin: [] }), "NOT_FOUND", "publish");
    failR(await svc("v", "updateCabinType", OA(), { unitId: uA2, cabinTypeId: TY.S, expectedUpdatedAt: await uaOf("VesselCabinType", TY.S ?? ""), sortOrder: 3 }), "NOT_FOUND", "type");
    const vid = sv.v1.versionId; const r0 = await curRev(vid); const p = await payloadOf(vid); const c = p.cabins[0]; if (c) c.cabinTypeId = TY.U2;
    const r = failR(await svc("d", "saveDraft", OA(), saveIn(vid, r0, idem(), p)), "PLAN_INVALID", "ประเภทหน่วยอื่น");
    ok(issueCodes(r).includes("CABIN_TYPE_UNKNOWN"), `issues ${issueCodes(r).join(",")}`);
    okR(await svc("v", "getVessel", OA(), { unitId: uA, vesselId: rv.vessel }), "หน่วยถูก");
  });
  groupLine("T");

  // ═══════════════ E sweep ═══════════════
  section("E", "ร้านรอลบ (G5) หลังมีคอลัมน์ใหม่");
  const SWEEP_NOW = new Date("2000-02-15T00:00:00Z"), SWEEP_REQ = "2000-01-01T00:00:00Z", SWEEP_CUT = "2000-01-16T00:00:00Z";
  await st("E-1", "ร้าน PENDING_DELETE ที่มีเรือ (PUBLISHED + ร่าง + โปรไฟล์) ⇒ sweepPendingDeletes(now=2000-02-15) ลบหมดทุกตาราง Vessel* (ร้านอื่นไม่เข้าเกณฑ์)", async () => {
    needDb(); needSetup();
    eq(await n1(`SELECT count(*)::int AS n FROM "Tenant" WHERE status = 'PENDING_DELETE' AND "deleteRequestedAt" < $1 AND id <> $2`, [SWEEP_CUT, tP]), 0, "ร้านอื่นที่เข้าเกณฑ์ (ห้ามรันต่อ)");
    const c = await pool.connect();
    try { await c.query("BEGIN"); const tyP = typeRow(tP, uP, null, "S"); await insertRow(c, "VesselCabinType", tyP); await mkVessel(c, tP, uP, "QPD", SMALL(), { S: String(tyP.id) }, { pub1: "2027-01-01", s2: SMALL() }); await c.query("COMMIT"); }
    catch (e) { await c.query("ROLLBACK").catch(() => undefined); throw e; } finally { c.release(); }
    await pool.query(`UPDATE "Tenant" SET status = 'PENDING_DELETE', "deleteRequestedAt" = $2 WHERE id = $1`, [tP, SWEEP_REQ]);
    const n = Number(await (fnOf(PDPAI.mod, "sweepPendingDeletes", "platform/pdpa") as (d: Date, g: number) => Promise<number>)(SWEEP_NOW, 30));
    ok(n >= 1, `sweep คืน ${n}`);
    const left: string[] = []; for (const t of TABLES) if ((await n1(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = $1`, [tP])) > 0) left.push(t);
    eq([left, await n1(`SELECT count(*)::int AS n FROM "Tenant" WHERE id = $1`, [tP])], [[], 0], "เหลือ");
    tenantIds.splice(tenantIds.indexOf(tP), 1);
  });
  groupLine("E");

  // ═══════════════ L ผลไม่มีข้อความดิบ (รอบตรวจซ้ำ · รวมผลของทุกข้อก่อนหน้า) ═══════════════
  section("L", "ผลของทุกฟังก์ชันที่ชุดนี้เรียก (รวมผลพลาด message/details) ไม่มีข้อความดิบของฐาน · ชื่อ constraint/index · ข้อความตัวกัน VESSEL_PLAN_*/VESSEL_CABIN_TYPE_* · tenantId");
  await st("L-1", "สแกนผลทั้งหมดที่ svc เก็บ (ok และไม่ ok): ไม่มี tenantId ของร้านชุดตรวจ · violates/duplicate key/SQLSTATE/constraint · ชื่อ *_key/*_fkey/*_check/*_idx · VESSEL_PLAN_*/VESSEL_CABIN_TYPE_* · Prisma/P20xx/QC_FAULT", () => {
    ok(ALL_RESULTS.length >= 50, `เก็บผลได้น้อยผิดปกติ (${ALL_RESULTS.length})`);
    const pats: [string, RegExp][] = [["tenantId", new RegExp(`${tA}|${tB}`)], ["ข้อความฐาน", /violates|duplicate key|SQLSTATE|constraint|relation "|syntax error/i], ["ชื่อ index/constraint", /[A-Za-z]_(key|fkey|check|idx|pkey)\b/],
      ["ข้อความตัวกัน", /VESSEL_(PLAN|CABIN_TYPE)_[A-Z_]+/], ["Prisma", /prisma|\bP20\d\d\b|QC_FAULT|Invalid `/i]];
    const bad: string[] = [];
    for (const [n, r] of ALL_RESULTS) { const s = JSON.stringify(r); for (const [tag, re] of pats) { const m = re.exec(s); if (m) { bad.push(`${n} (${tag}: …${s.slice(Math.max(0, m.index - 30), m.index + 40)}…)`); break; } } }
    eq([...new Set(bad)].slice(0, 8), [], `ผลที่รั่ว (จาก ${ALL_RESULTS.length} ผล)`);
  });
  groupLine("L");

  // ═══════════════ Z ปิดท้าย ═══════════════
  section("Z", "ปิดท้าย: เครือข่าย · MV-AE ไม่ถูกแตะ (MJ-9) · จำนวนเตียงของเวอร์ชันที่เผยแพร่ · ลบร้านชั่วคราว");
  await st("Z-1", "[net] ทั้งชุดไม่มีการยิงเครือข่ายออก (กับดักว่าง)", () => { eq(NET, [], "การยิงที่กับดักจด"); });
  await st("Z-2", "MJ-9: MV-AE v3 ยังเป็นร่าง (v2 PUBLISHED) · ลายนิ้วมือแถว Vessel* ของร้าน seed เท่ากับตอนเริ่มชุด", async () => {
    needDb(); ok(SEED_FP, "ไม่มีลายนิ้วมือเริ่มต้น (P0-4)");
    const s = await q<{ id: string; status: string }>(`SELECT id, status FROM "VesselDeckPlanVersion" WHERE id = ANY($1::text[]) ORDER BY id`, [[SEED_V2, SEED_V3]]);
    eq(s.map((r) => r.status), ["PUBLISHED", "DRAFT"], "สถานะ v2/v3");
    eq(await fpTenant(SEED_TENANT), SEED_FP, "ลายนิ้วมือร้าน seed");
  });
  await st("Z-3", "[db] ทุกเวอร์ชันที่ไม่ใช่ร่างของร้านชั่วคราว: berthCount/sellableBerthCount = จำนวนเตียงจริง · ทุกเรือมีร่างไม่เกิน 1", async () => {
    needDb();
    eq((await q(`SELECT v.id FROM "VesselDeckPlanVersion" v WHERE v."tenantId" = ANY($1::text[]) AND v.status <> 'DRAFT' AND (v."berthCount" IS DISTINCT FROM (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = v.id) OR v."sellableBerthCount" IS DISTINCT FROM (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = v.id AND b.sellable))`, [tenantIds])).length, 0, "จำนวนไม่ตรง");
    eq((await q(`SELECT "vesselId" FROM "VesselDeckPlanVersion" WHERE "tenantId" = ANY($1::text[]) AND status = 'DRAFT' GROUP BY "vesselId" HAVING count(*) > 1`, [tenantIds])).length, 0, "ร่างซ้อน");
  });
  await st("Z-4", "[db] ลบร้านชั่วคราว (ทางหนี GUC) ⇒ ไม่เหลือร้าน/แถว Vessel*/ผู้ใช้ของชุด", async () => {
    const ids = [...tenantIds];
    const how = await cleanupPlans(ids); await cleanupTenants(ids); await cleanupUsers();
    eq(await n1(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]), 0, "ร้านค้าง");
    if (DBOK) { for (const t of TABLES) eq(await n1(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [ids]), 0, `${t} ค้าง`); ok(how === "GUC" || how === "", `ล้างผังด้วยทางสำรอง ${how}`); }
    eq(await n1(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]), 0, "ผู้ใช้ค้าง");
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
console.log(`\n===== QC TRIPS L1.2 a1 · เรือ/ประเภท/โปรไฟล์ · ร่าง · เผยแพร่ (ไม่มีรอบ) · migration l12 =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
