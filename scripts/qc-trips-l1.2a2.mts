// QC — TRIPS L1.2 รอบ a2 · ผลกระทบ (previewImpact) · เผยแพร่ที่มีรอบให้ย้าย · ตรึง (B-1) · repointDepartures · retireVersion · หนี้ M4 (MJ-6) · OQ14 setResourceActive
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนมีโค้ด) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// ที่มา: ledger/trips-briefs/L1.2a2-current.md (ชนะ) · L1.2.md §2.3–2.4 §4 §6 §8 + มติรอบ 1–3 · reviews/L1.2-brief-review.md (B-1 · MJ-1…MJ-8 · MN-4…MN-7 · "สิ่งที่ผู้เขียนข้อสอบต้องครอบเพิ่ม")
// รอบ r1 (มติผู้คุม รอบ 4 · L1.2a2-current.md §9): ตัด DEFERRED (>300 ⇒ publish ปฏิเสธ REPOINT_TOO_MANY {total,max}) · repointDepartures remaining · retireVersion reopened (Z-8) · ตรึง INTEGRITY ไม่ปิดแถว + warnings
// รอบ r5 (รอบแก้จอ b7b2e0b1f · vessel.ts 2 จุด): +CT-2 updateCabinType รหัสซ้ำสองทิศ · +PD-5 pinnedDepartures.stillImpacted = true เมื่อไม่มีเวอร์ชันเป้าหมายของวันนั้น
// รอบ r4 (บริการเสริม 4c3cdbe0f · wip/trips-l1.2b): +PD-1…4 getVessel.pinnedDepartures · +WB-1…2 willBlock = แถวที่ตรึงปิดจริง · INTEGRITY [] · +CT-1 createCabinType รหัสซ้ำข้ามขอบเขต
//       SN-A11 getVessel.pinnedDepartures[{departureId localDate startsAt status versionId fromVersionId reason blockedUnitCount stillImpacted}] · SN-A12 previewImpact/details.report departures[].willBlock[{tripUnitId cabinCode berthCode}] (ไม่เก็บใน impactReport)
// รอบ r3 (หลังรอบแก้เดียว ca24a8002): +X-10 ล็อกชุดรอบเริ่มใหม่ 1 ครั้งแล้วสำเร็จ · +X-11 ชุดโตทุกครั้ง ⇒ BUSY ไม่เขียน · +X-12 retire เริ่มใหม่ · +Z-9 เปิดคืนเฉพาะรอบที่ยังอยู่ผังเดิม (MINOR-2) · +Z-10 retire ขณะมีเวอร์ชันรอใช้ซ้อน (MINOR-3)
// รอบ r2 (ตรวจซ้ำหลังโค้ด ac2443ef2): R-7 payload departureId · X-2 นับผู้รอทั้งสาย · Z-7 รหัสชัด · +R-10 BLOCKED_KEPT · +P-11 preview > 300 · +X-9 อ่านซ้ำหลังรอล็อก · +S-4 รายงานที่เก็บไม่มีเลขจอง · +K-6 ลิ้นชักไม่เสนอปลายทาง
// กลุ่ม: PC ตัวควบคุม (เขียวตั้งแต่ก่อนสร้าง) · I ผลกระทบ · R ย้ายรอบ (§4.3 ทุกแถว) · P ตรึง B-1 + IMPACT_* + เกิน 300 (ข้อ 3.7) · Z เลิกใช้ · N ข้อคงที่เสีย (MJ-5)
//        X พร้อมกัน (สองการเชื่อมต่อจริง) · K M4 แบบ MJ-6 · T แยกร้าน/หน่วย/สิทธิ์/SYSTEM · V เวลา 300 × 24 · S ข้อมูลบุคคล/สิทธิ์ดูเลขจอง · G setResourceActive · C ค่าที่ a1 ทิ้ง null · E ปิดท้าย
// ของที่ยังไม่มี ⇒ "ยังไม่สร้าง" (NOTBUILT): ข้อของ a2 (st2) ทุกข้อแดงแบบยังไม่สร้างจนกว่า deckplan.ts ส่งออก previewImpact (A2 = สร้างแล้ว ⇒ ของที่ขาด/ผิด = FAIL)
// 🔴 ไม่แตะเรือ seed ร่วม (MV-AE · ร้าน tripsqc-tenant-dive · MJ-9) — ทุกอย่างอยู่บนร้าน/เรือชั่วคราว slug `trips-l12a2-*` ลบใน finally (Vessel* ผ่านทางหนี GUC)
// 🔴 ข้อคงที่ §4 ของใบ (count(SOLD)=sold · HELD=held · ALLOTTED=reserved · capacity=ไม่ BLOCKED · berthId อยู่ในเวอร์ชันที่ชี้ · การจอง/snapshot ไม่เปลี่ยน · ไม่มีบรรทัดจองชี้แถวที่ลบ)
//    ตรวจด้วยตัวช่วยตัวเดียว `invOk()` หลังทุกการย้าย/ตรึง/เลิกใช้
// 🔴 ตัวถือที่ในข้อสอบ = STAND-IN(L1.4): รันคำสั่ง CC §D.2 ตรงตัว (ล็อก 1a TripDeparture → 1c TripUnit (departureId, sortKey, id) → UPDATE HELD + held+1) ผ่านการเชื่อมต่อจริง
//    ตัวกวาด/ยกเลิกรอบในกลุ่ม X = STAND-IN เช่นกัน (ทางจริงของ T0.4/T1.6 ยังไม่แตะ TripUnit — หนี้ MJ-5 ส่ง L1.3/L1.4) · L1.4 ORACLE-EDIT ให้เรียกของจริงแล้วต้องเขียวโดยไม่แก้บริการ L1.2
// 🔴 แถว TripUnit ของฟิกซ์เจอร์สร้างด้วย `unitsForVersion` ของ deckplan-core.ts (MJ-8 · ตัวเดียวกับ L1.3) — ไม่มี ⇒ ข้อที่ต้องใช้ = ยังไม่สร้าง
//    ข้อควบคุม PC-3/PC-4 ใช้ตัวอ้างอิงของชุด (refUnits) เพื่อพิสูจน์ว่าตัวสร้างฟิกซ์เจอร์ + ตัวตรวจข้อคงที่ทำงาน (ไม่ใช่สัญญาของผู้สร้าง)
// 🔴 ไม่ยิงเครือข่ายออก · ไม่อ่าน .env (loadTripsQcEnv ผ่าน qc-trips.sh) · ไม่แตะ _prisma_migrations
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.2a2.mts
//
// ═══════════════ สัญญาชื่อ a2 (SN-A*) — ต่อจาก SN-1…SN-11 ของ qc-trips-l1.2a1 (รูปบริการ/ด่าน/รหัสเดิมทั้งหมด) · OC-n = ใบไม่ชัด ผู้เขียนข้อสอบเลือก ═══════════════
// SN-A1 ที่อยู่: deckplan.ts ส่งออก previewImpact · publishVersion (ขยาย) · repointDepartures · repointDeparturesSystem · retireVersion
//       deckplan-core.ts (บริสุทธิ์) ส่งออก unitsForVersion · REPOINT_MAX = 300 · VESSEL_ERROR_CODES เพิ่ม IMPACT_UNRESOLVED IMPACT_CHANGED REPOINT_TOO_MANY VERSION_STILL_CURRENT RETIRE_BLOCKED
//       vessel.ts: getVessel.staleDepartureCount เป็นตัวเลข · resources.ts: setResourceActive (เท่านั้น) รู้จักเรือ
// SN-A2 unitsForVersion(rows: PlanRows) — PlanRows = รูปที่ readPlanRows คืน {decks[], cabins[{id deckId cabinKey code cabinTypeId bedType sellPerBerth sortOrder layout}],
//       berths[{id cabinId berthKey code sortOrder sortKey bedKind sellable}]} ⇒ Array<{id, berthId, cabinId, sortKey, status:"FREE"|"BLOCKED"}>
//       หนึ่งแถวต่อเตียง · sortKey = VesselBerth.sortKey · cabinId = berth.cabinId · sellable ⇒ FREE · ไม่ sellable ⇒ BLOCKED · id ไม่ว่าง ไม่ซ้ำ (cuid/สุ่มได้) · ไม่แก้อินพุต · ไม่แตะฐาน
//       (ผู้เรียกเติม tenantId unitId departureId · capacity = จำนวน FREE)
// SN-A3 previewImpact(ctx, {unitId, versionId, effectiveFrom}, opts?{now}) สิทธิ์ "ดู" (SN-8 ของ a1) ⇒ {ok:true, report: ImpactReport, impactToken: string(64 hex)}
//       อ่านไม่ล็อก (ไม่รอล็อกแถวรอบ/เตียง) ไม่เขียน · เวอร์ชันไม่ใช่ร่าง ⇒ NOT_DRAFT (OC-1)
// SN-A4 ImpactReport = {fromVersionIds[], toVersionId, effectiveFrom, computedAt, before:{departures, bookings}, after:{departures, bookings},
//         departures:[{departureId, localDate, action:"REPOINT"|"PIN", reason:null|"IMPACT"|"INTEGRITY"|"SHOP", affected[], blockedUnitIds[]}], warnings[{code,…}]}
//       affected[] = {tripUnitId, berthKey, cabinCode, status, kind, changed[], bookingId?, bookingNo?, holdId?, allotmentId?} — kind = แถว diff ของเตียงนั้น (REMOVED|STRUCT_CHANGED|UNCHANGED)
//       MJ-1: ทุกแถวไม่ว่างของเคบินที่มีแถว diff ≠ UNCHANGED อยู่ใน affected และ changed มี "cabinBerths" (OC-2) · เปลี่ยนรหัสเคบินที่มีคนจอง ⇒ warnings[].code "CABIN_CODE_CHANGED" (OC-3)
//       ในตัวอย่าง (preview) action = "PIN" เมื่อ affected ไม่ว่าง หรือ reason INTEGRITY · ไม่งั้น "REPOINT" · blockedUnitIds = [] จนเผยแพร่จริง
//       before = รอบอนาคตไม่ CANCELLED ที่ localDate < effectiveFrom · after = รอบที่ต้องย้าย (§4.1 + MJ-2) · bookings = จำนวน TripBooking ต่างกันที่มี TripBookingItem active บนรอบชุดนั้น (OC-4)
//       ไม่มีชื่อ/เบอร์ · bookingId/bookingNo (= TripBooking.code) มีเฉพาะผู้มี trips.booking.view (MN-7 · ทั้ง preview และ details ของผลพลาด)
// SN-A5 publishVersion (ขยาย a1): {…, impactToken?, pin?:[{departureId}]} ⇒ {ok, versionId, version, effectiveFrom, repointed: string[], pinned: string[], replayed}  (ไม่มีฟิลด์ deferred · มติรอบ 4 ข้อ 1)
//       ไม่ส่ง REPOINT_NOT_READY อีก · รอบกระทบไม่อยู่ใน pin ⇒ IMPACT_UNRESOLVED {details.report} · impactToken ส่งมาแต่ไม่ตรงสถานะใต้ล็อก ⇒ IMPACT_CHANGED {details.report}
//       pin ไม่ว่างแต่ไม่ส่ง impactToken ⇒ INVALID_INPUT · pin ที่ไม่อยู่ในชุดต้องย้ายของเรือนี้ ⇒ INVALID_INPUT (MN-6) · ไม่มีอะไรเขียนเมื่อผลพลาด
//       ตรึง (B-1): ในธุรกรรมเดียวกัน แถว FREE ของเตียงกระทบ (REMOVED/STRUCT_CHANGED + ทุกเตียงของเคบินกระทบ) ⇒ BLOCKED · capacity −k · id จดใน impactReport.departures[].blockedUnitIds
//       ตรึงเหตุ INTEGRITY (มติรอบ 4 ข้อ 4): ไม่ปิดแถวใด · blockedUnitIds = [] · impactReport.warnings มีรายการที่อ้าง departureId ของรอบนั้น + audit
//       รอบต้องย้าย > 300 (มติรอบ 4 ข้อ 1 · แทนข้อ 3.7): ปฏิเสธทั้งคำขอ REPOINT_TOO_MANY details {total, max:300} · ไม่เผยแพร่ ไม่แตะรอบใด · audit trips.deckplan.repoint ต่อรอบที่ย้าย
// SN-A6 repointDepartures(ctx, {unitId, vesselId, departureIds?}, opts?) สิทธิ์ vessel.publish ⇒ {ok, repointed: string[], skipped:[{departureId, reason:"IMPACT"|"INTEGRITY"|"OTHER_VESSEL"}], remaining: number}
//       ไม่ระบุ id = รอบค้างของเรือ (§4.1 เทียบ E(localDate)) ที่ไม่อยู่ในรายการตรึง · ทีละ ≤ 300 เรียง (localDate, id) · remaining = รอบค้างที่ยังไม่ได้ทำครั้งนี้ (มติรอบ 4 ข้อ 2)
//       ระบุ id = ย้ายได้แม้อยู่ในรายการตรึง ถ้าไม่กระทบแล้ว
//       ระบุ id > 300 ⇒ REPOINT_TOO_MANY {details.total} · รันซ้ำ = ไม่แตะรอบที่ชี้ถูกแล้ว · แถวที่ปิดไว้ด้วย B-1 (blockedUnitIds): REMOVED ⇒ DELETE · ยังมีและ sellable ⇒ FREE
//       repointDeparturesSystem({tenantId, unitId}, {vesselId, departureIds?}, opts?) = ทาง SYSTEM ของ L1.3 (systemGate) ผลรูปเดียวกัน · หน่วยไม่ใช่ของร้าน ⇒ {ok:false, code NOT_FOUND} (OC-6)
// SN-A7 retireVersion(ctx, {unitId, versionId, idempotencyKey}, opts?) สิทธิ์ vessel.publish ⇒ {ok, versionId, repointedBack: string[], reopened: [{departureId, unitIds[]}], replayed}
//       V = E(วันนี้) ⇒ VERSION_STILL_CURRENT · ผลกระทบตอนย้ายกลับ/ไม่มี E' ⇒ RETIRE_BLOCKED {details} · เรียกซ้ำบน RETIRED ⇒ ok replayed:true ไม่เขียน · ไม่เขียน revision/lastIdem* (MJ-4)
//       มติรอบ 4 ข้อ 3: รอบในรายการตรึงของ V.impactReport ที่ยังชี้ผังเดิม — แถวใน blockedUnitIds ที่ยัง BLOCKED + hold/bookingItem/allotment ว่าง + เตียงขายได้ในผังที่รอบชี้ ⇒ FREE · capacity เพิ่ม (คำสั่งชุด)
// SN-A8 §4.3: UNCHANGED/STRUCT ⇒ UPDATE แถวเดิม (id เดิม · berthId cabinId sortKey ของผังใหม่ · version+1) · FREE sellable→ไม่ ⇒ BLOCKED · BLOCKED ไม่→sellable ⇒ FREE (MN-5 รับ)
//       REMOVED ว่าง ⇒ DELETE · ADDED ⇒ INSERT FREE/BLOCKED · capacity = ไม่ BLOCKED · สถานะด้วย departureStatusAfterCountersSql setFull:true (MN-4) · TripDeparture.version+1
//       สถานะเปลี่ยน ⇒ outbox trips.departure.status_changed · คำสั่งแบบชุด: เผยแพร่ 300 รอบใช้ SQL ≤ 120 คำสั่ง (รวม audit/outbox · OC-7)
// SN-A9 MJ-6: cancel-departure.ts ปฏิเสธการย้ายการจองที่มีบรรทัด tripUnitId ไม่ว่าง หรือ kind BERTH/CABIN ⇒ {ok:false, code:"VALIDATION", reason "MOVE_TARGET_INVALID"} (รูปเดิมของไฟล์)
// SN-A10 checklist.repointReady (loadDeckPlanVM ของร่างที่ตั้ง effectiveFrom): true = ไม่มีรอบกระทบ · false = มี · null = ร่างยังไม่ตั้งวัน (OC-8)
//       getVessel.staleDepartureCount = จำนวนรอบที่ deckPlanVersionId ≠ E(localDate) (รวมตรึง/เลื่อน) · setResourceActive(false) บน BOAT ที่ผูกเรือ ACTIVE ⇒ RESOURCE_IN_USE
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
import * as FX from "./trips-fixture.mjs";

const LABEL = "qc-trips-l1.2a2";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;

// ═══════════════ ตัวนับ SQL จริง (ก่อน import @/lib/core/db · แบบ qc-trips-t1.6b) ═══════════════
let sqlCount = 0, counting = false, logging = false; const sqlLog: string[] = [];
const qcPrisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }), log: [{ emit: "event", level: "query" }] });
(qcPrisma as unknown as { $on: (e: string, cb: (ev: { query: string }) => void) => void }).$on("query", (ev) => { if (logging) sqlLog.push(ev.query); if (counting && !/^\s*(BEGIN|COMMIT|ROLLBACK|DEALLOCATE|SET|SAVEPOINT|RELEASE)\b/i.test(ev.query)) sqlCount++; });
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
const rid = (p: string) => `l12b${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-l12a2-";
const EMAIL_PREFIX = "trips-l12a2-";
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
/** โหมดตรวจฟิกซ์เจอร์ของผู้เขียนข้อสอบ (--fixture-probe): ใช้ refUnits แทน unitsForVersion เพื่อให้ฟิกซ์เจอร์เดินถึงบริการ — ไม่ใช่ผลรับของ · จบด้วย exit 1 เสมอ */
const FIXTURE_PROBE = process.argv.includes("--fixture-probe");
let A2 = false; // deckplan.ts ส่งออก previewImpact ⇒ a2 เริ่มสร้างแล้ว (ของที่ขาด/ผิด = FAIL)
const runCk = async (id: string, name: string, fn: () => unknown | Promise<unknown>, a2: boolean) => {
  const u0 = UNHANDLED.length;
  try {
    await fn();
    await new Promise((r) => setImmediate(r));
    if (UNHANDLED.length > u0) throw new AssertFail(`เกิด ${UNHANDLED.slice(u0).join(" · ")}`);
    record(id, name, "PASS", "");
  } catch (e) {
    const why = e instanceof AssertFail || e instanceof NotBuilt ? e.message : `throw: ${errMsg(e)}`;
    record(id, name, e instanceof NotBuilt || (a2 && !A2) ? "NOTBUILT" : "FAIL", why);
  }
};
/** ข้อควบคุม/ของเดิม — ต้องเขียวตั้งแต่ก่อนสร้าง */
const st = (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, false);
/** ข้อของ a2 — ก่อนสร้าง (A2 = false) ทุกความล้ม = ยังไม่สร้าง · หลังสร้าง = FAIL */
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
const F_DPL = `${TM}liveaboard/deckplan.ts`, F_DCORE = `${TM}liveaboard/deckplan-core.ts`;
const TABLES = ["Vessel", "VesselCabinType", "VesselDeckPlanVersion", "VesselDeck", "VesselCabinProfile", "VesselCabin", "VesselBerth"] as const;
const DEL_ORDER = ["VesselBerth", "VesselCabin", "VesselDeck", "VesselDeckPlanVersion", "VesselCabinProfile", "VesselCabinType", "Vessel"] as const;
const PERM_EDIT = "trips.vessel.edit", PERM_PUB = "trips.vessel.publish", PERM_BKV = "trips.booking.view";
const SEED_TENANT = "tripsqc-tenant-dive", SEED_V2 = "tripsqc-deckplan-v2", SEED_V3 = "tripsqc-deckplan-v3";
const LOCK = "23001!";
const EFF = "2027-05-01";
const PII_NAME = "สมหญิง ทดสอบส่วนตัว", PII_PHONE = "0812345678";
const NEW_CODES = ["IMPACT_UNRESOLVED", "IMPACT_CHANGED", "REPOINT_TOO_MANY", "VERSION_STILL_CURRENT", "RETIRE_BLOCKED"];
const pad = (n: number, w: number) => String(n).padStart(w, "0");
const sk = (d: number, c: number, b: number) => `${pad(d, 3)}|${pad(c, 4)}|${pad(b, 2)}`;
type BS = [string, string, boolean?];
type CabinSpec = { code: string; deck: number; type: string; bedType: string; sell: boolean; berths: BS[] };
const BUNK: BS[] = [["ล่าง", "BUNK_LOWER"], ["บน", "BUNK_UPPER"]];
const TWN: BS[] = [["1", "SINGLE"], ["2", "SINGLE"]];
const cD = (code: string): CabinSpec => ({ code, deck: 1, type: "D", bedType: "TWIN_OR_DOUBLE", sell: false, berths: TWN });
const cS = (code: string, berths: BS[] = BUNK): CabinSpec => ({ code, deck: 2, type: "S", bedType: "BUNK", sell: true, berths });
/** ผังฐานของชุด: 7 เคบิน 14 เตียง ขายได้ 13 (X1/บน ไม่ขาย) */
const BASE: CabinSpec[] = [cD("D1"), cD("D2"), cD("D3"), cS("S1"), cS("S2"), cS("S3"), cS("X1", [["ล่าง", "BUNK_LOWER"], ["บน", "BUNK_UPPER", false]])];
const SM = (codes: string[]): CabinSpec[] => codes.map((c) => cS(c));
const BIG24: CabinSpec[] = Array.from({ length: 12 }, (_, i) => cS(`S${i + 1}`));

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
const holdPool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 20 });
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
const codeX = (e: unknown): string => {
  const c = pgCode(e); if (!c) return `ERR(${errMsg(e).slice(0, 60)})`;
  if (/VESSEL_PLAN_LOCKED/.test(errMsg(e))) return `${c}!`;
  if (/VESSEL_/.test(errMsg(e))) return `${c}V`;
  return c;
};
const GUC_ON = "SET LOCAL shark.ledger_purge = 'on'";
const pubSql = (versionId: string, eff: string) => `UPDATE "VesselDeckPlanVersion" SET status = 'PUBLISHED', "publishedAt" = now(), "effectiveFrom" = '${eff}',
  "berthCount" = (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = '${versionId}'), "sellableBerthCount" = (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = '${versionId}' AND b.sellable) WHERE id = '${versionId}'`;
const newClient = async (): Promise<pg.Client> => { const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect(); await c.query("SET lock_timeout = '20s'"); await c.query("SET statement_timeout = '60s'"); return c; };
const pidOf = async (c: pg.ClientBase) => Number((await c.query("SELECT pg_backend_pid() AS p")).rows[0]?.p);
const blockedBy = async (pid: number) => n1(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))`, [pid]);
/** ผู้รอล็อกทั้งสาย (ปิดทรานซิทีฟ): ผู้รอแถวรายที่ 2+ ถูกขวางโดย "ผู้รอคนแรก" (tuple lock) ไม่ใช่ตัวขวาง — r2: ตามคำอ้างผู้สร้าง X-2 (จริง) */
const waitersOf = async (pid: number) => n1(`WITH RECURSIVE w(p) AS (SELECT $1::int UNION SELECT a.pid FROM pg_stat_activity a JOIN w ON w.p = ANY(pg_blocking_pids(a.pid)) WHERE a.wait_event_type = 'Lock') SELECT (count(*) - 1)::int AS n FROM w`, [pid]);
const waitBlocked = async (pid: number, want = 1, ms = 8000): Promise<number> => { let b = 0; for (let i = 0; i < ms / 100 && b < want; i++) { await sleep(100); b = await waitersOf(pid); } return b; };

// ═══════════════ ร้านชั่วคราว · ล้าง ═══════════════
const tenantIds: string[] = [];
async function cleanupPlans(tids: string[]): Promise<string> {
  if (!tids.length || !(await tableExists("Vessel"))) return "";
  const viaTx = async (pre: string[]) => {
    const c = await pool.connect();
    try {
      await c.query("BEGIN"); await c.query("SET LOCAL lock_timeout = '20s'"); for (const s of pre) await c.query(s);
      for (const t of DEL_ORDER) await c.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]);
      await c.query("COMMIT"); return true;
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

// ═══════════════ main ═══════════════
let exitCode = 1;
const appMods: Rec[] = [];
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const DBOK = await tableExists("Vessel") && await tableExists("TripUnit");
  const SPEC = { ves: "@/lib/modules/trips/liveaboard/vessel", dpl: "@/lib/modules/trips/liveaboard/deckplan", dcore: "@/lib/modules/trips/liveaboard/deckplan-core",
    db: "@/lib/core/db", res: "@/lib/modules/trips/resources", trips: "@/lib/modules/trips", set: "@/lib/core/settings" };
  const VESI = await tryImport(SPEC.ves), DPLI = await tryImport(SPEC.dpl), DCOREI = await tryImport(SPEC.dcore);
  const DBI = await tryImport(SPEC.db), RESI = await tryImport(SPEC.res), TRI = await tryImport(SPEC.trips), SETI = await tryImport(SPEC.set);
  for (const m of [DBI.mod]) if (m) appMods.push(m);
  const VES = VESI.mod, DPL = DPLI.mod, DCORE = DCOREI.mod;
  A2 = typeof DPL?.previewImpact === "function";
  const UFV = typeof DCORE?.unitsForVersion === "function" ? (DCORE.unitsForVersion as AnyFn) : null;
  console.log(`  ℹ️ สถานะ a2: previewImpact ${A2 ? "มี" : "ไม่มี"} · unitsForVersion ${UFV ? "มี" : "ไม่มี"} · repointDepartures ${typeof DPL?.repointDepartures === "function" ? "มี" : "ไม่มี"} · retireVersion ${typeof DPL?.retireVersion === "function" ? "มี" : "ไม่มี"} · ตาราง ${DBOK ? "มี" : "ไม่มี"}`);
  const nb = (what: string): never => { if (A2) throw new AssertFail(`ไม่มี ${what}`); throw new NotBuilt(what); };
  const needDb = () => { if (!DBOK) throw new AssertFail("ไม่มีตาราง Vessel/TripUnit (ฐาน L1.1)"); };

  type Ctx = { tenantId: string; actorUserId: string };
  const ALL_RESULTS: [string, Rec][] = [];
  const modFn = (mod: Rec | null, name: string, where: string): AnyFn => { const f = mod?.[name]; if (typeof f !== "function") nb(`${where} → ${name}`); return f as AnyFn; };
  /** เรียกบริการ deckplan/vessel — throw = FAIL (SN-2 ไม่ throw ผลพลาดธุรกิจ) */
  const call = async (f: AnyFn, name: string, args: unknown[]): Promise<Rec> => {
    let r: unknown;
    try { r = await f(...args); } catch (e) { throw new AssertFail(`${name} throw: ${errMsg(e)}`); }
    const o = asRec(r); if (!o || typeof o.ok !== "boolean") throw new AssertFail(`${name} คืนรูปไม่ใช่ {ok}: ${fmt(r)}`);
    ALL_RESULTS.push([name, o]);
    return o;
  };
  const dpl = (name: string, ctx: Ctx, input: Rec, opts?: Rec) => call(modFn(DPL, name, F_DPL), name, opts ? [ctx, input, opts] : [ctx, input]);
  const ves = (name: string, ctx: Ctx, input: Rec) => call(modFn(VES, name, "vessel.ts"), name, [ctx, input]);
  const okR = (r: Rec, what: string): Rec => { if (r.ok !== true) throw new AssertFail(`${what}: ได้ ${fmt(r)}`); return r; };
  const failR = (r: Rec, code: string | readonly string[], what: string): Rec => { const cs: readonly string[] = typeof code === "string" ? [code] : code; if (r.ok !== false || !cs.includes(String(r.code))) throw new AssertFail(`${what}: ได้ ${fmt(r)} ต้อง ${cs.join("|")}`); return r; };
  const idem = () => `qc-${hex(10)}`;
  const nowD = () => new Date();

  // ── ร้าน/ผู้ใช้ชั่วคราว ──
  const tA = rid("tA"), tB = rid("tB"), uA = rid("uA"), uA2 = rid("uA2"), uB = rid("uB");
  let setupErr = "";
  const U: Record<string, string> = {};
  const mkUser = async (tag: string, t: string, role: string, unitAccess: string[], perms: Rec) => {
    const uid = rid(`u${tag}`);
    await insertRow(pool, "User", { id: uid, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ L1.2a2 ${tag}` });
    await insertRow(pool, "Membership", { id: rid("mb"), userId: uid, tenantId: t, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(perms), acceptedAt: nowD() });
    U[tag] = uid;
  };
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow(pool, "Tenant", { id, name: `ทดสอบ L1.2a2 ${tag}`, slug: `${SLUG}${STAMP}-${tag}` }); tenantIds.push(id); }
    for (const [id, t, tag] of [[uA, tA, "a"], [uA2, tA, "a2"], [uB, tB, "b"]] as const) await insertRow(pool, "BusinessUnit", { id, tenantId: t, type: "TRIPS", name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}` });
    await mkUser("oa", tA, "OWNER", ["*"], {});
    await mkUser("ob", tB, "OWNER", ["*"], {});
    await mkUser("none", tA, "STAFF", [uA], {});
    await mkUser("edit", tA, "STAFF", [uA], { [PERM_EDIT]: true });
    await mkUser("pub", tA, "STAFF", [uA], { [PERM_PUB]: true });
    await mkUser("pubbk", tA, "STAFF", [uA], { [PERM_PUB]: true, [PERM_BKV]: true });
    await mkUser("prod", tA, "STAFF", [uA], { "trips.product.view": true });
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => { needDb(); if (setupErr) throw new AssertFail(`ตั้งร้านชั่วคราวไม่ได้: ${setupErr}`); };
  const cx = (tag: string): Ctx => ({ tenantId: tag === "ob" ? tB : tA, actorUserId: U[tag] ?? "" });
  const OA = () => cx("oa");

  // ═══════════════ ฟิกซ์เจอร์ผัง ═══════════════
  type BRow = { id: string; berthKey: string; sortKey: string; cabinId: string; sellable: boolean; code: string };
  type P = { versionId: string; cab: Record<string, { id: string; cabinKey: string; code: string }>; b: Record<string, BRow> };
  type Ves = { t: string; u: string; vessel: string; v1: P; v2: P | null; types: Record<string, string> };
  type Mut = { op: "rm"; path: string } | { op: "rmCabin"; code: string } | { op: "add"; cabin: string; code: string; kind: string; sellable: boolean }
    | { op: "setB"; path: string; set: { sellable?: boolean; bedKind?: string } } | { op: "setC"; code: string; set: { sellPerBerth?: boolean; code?: string; cabinTypeId?: string; bedType?: string } }
    | { op: "addCabin"; code: string; berths: BS[] };
  const rm = (path: string): Mut => ({ op: "rm", path });
  const add = (cabin: string, code: string, kind: string, sellable = true): Mut => ({ op: "add", cabin, code, kind, sellable });
  const setB = (path: string, set: { sellable?: boolean; bedKind?: string }): Mut => ({ op: "setB", path, set });
  const setC = (code: string, set: { sellPerBerth?: boolean; code?: string; cabinTypeId?: string; bedType?: string }): Mut => ({ op: "setC", code, set });

  /** อ่านผังของเวอร์ชันเป็นแผนที่ "รหัสเคบิน/รหัสเตียง" */
  const planOf = async (versionId: string): Promise<P> => {
    const cabs = await q<{ id: string; cabinKey: string; code: string }>(`SELECT id, "cabinKey", code FROM "VesselCabin" WHERE "versionId" = $1`, [versionId]);
    const byId = new Map(cabs.map((c) => [c.id, c] as [string, (typeof cabs)[number]]));
    const bs = await q<{ id: string; berthKey: string; sortKey: string; cabinId: string; sellable: boolean; code: string }>(`SELECT id, "berthKey", "sortKey", "cabinId", sellable, code FROM "VesselBerth" WHERE "versionId" = $1`, [versionId]);
    const p: P = { versionId, cab: {}, b: {} };
    for (const c of cabs) p.cab[c.code] = c;
    for (const b of bs) p.b[`${byId.get(b.cabinId)?.code ?? "?"}/${b.code}`] = b;
    return p;
  };
  /** PlanRows (รูปของ readPlanRows) สำหรับ unitsForVersion */
  const rowsOf = async (versionId: string): Promise<Rec> => ({
    decks: await q(`SELECT id, name, "sortOrder", canvas, areas, "backgroundFileId" FROM "VesselDeck" WHERE "versionId" = $1 ORDER BY "sortOrder", id`, [versionId]),
    cabins: await q(`SELECT id, "deckId", "cabinKey", code, "cabinTypeId", "bedType", "sellPerBerth", "sortOrder", layout FROM "VesselCabin" WHERE "versionId" = $1 ORDER BY "deckId", "sortOrder", id`, [versionId]),
    berths: await q(`SELECT id, "cabinId", "berthKey", code, "sortOrder", "sortKey", "bedKind", sellable FROM "VesselBerth" WHERE "versionId" = $1 ORDER BY "sortKey", id`, [versionId]),
  });
  async function mkPlanRows(c: Qy, t: string, u: string, vesselId: string, versionId: string, specs: CabinSpec[], types: Record<string, string>): Promise<void> {
    const deckIds = new Map<number, string>();
    for (const d of [...new Set(specs.map((s) => s.deck))].sort((a, b) => a - b)) {
      const id = rid("dk");
      await insertRow(c, "VesselDeck", { id, tenantId: t, unitId: u, versionId, name: { th: `ดาดฟ้า ${d}`, en: `Deck ${d}` }, sortOrder: d, canvas: { mode: "GRID", cols: 12, rows: 4 }, areas: [], updatedAt: nowD() });
      deckIds.set(d, id);
    }
    const perDeck = new Map<number, number>();
    for (const s of specs) {
      const ck = rid("ck");
      await insertRow(c, "VesselCabinProfile", { id: rid("pf"), tenantId: t, unitId: u, vesselId, cabinKey: ck, photoFileIds: [], features: { sizeSqm: 12 }, ensuite: true, updatedAt: nowD() });
      const cs = perDeck.get(s.deck) ?? 0; perDeck.set(s.deck, cs + 1);
      const cid = rid("cb");
      await insertRow(c, "VesselCabin", { id: cid, tenantId: t, unitId: u, versionId, vesselId, deckId: deckIds.get(s.deck) ?? "", cabinKey: ck, code: s.code, cabinTypeId: types[s.type] ?? "", bedType: s.bedType, sellPerBerth: s.sell, layout: { x: cs * 2, y: s.deck, w: 2, h: 1 }, sortOrder: cs, updatedAt: nowD() });
      for (const [i, [bc, kind, sell]] of s.berths.entries())
        await insertRow(c, "VesselBerth", { id: rid("bt"), tenantId: t, unitId: u, versionId, cabinId: cid, berthKey: rid("bk"), code: bc, sortOrder: i, sortKey: sk(s.deck, cs, i), bedKind: kind, sellable: sell !== false, updatedAt: nowD() });
    }
  }
  const colList = async (table: string) => (await cols(table)).map((x) => x.column_name);
  /** คัดลอกลูกผังทั้งชุด (id ใหม่ = id เดิม + suf · กุญแจ/sortKey ตามเดิม) */
  async function copyPlan(c: Qy, from: string, to: string, suf: string): Promise<void> {
    const remap: Record<string, Record<string, string>> = {
      VesselDeck: { id: `x.id || '${suf}'`, versionId: `'${to}'` },
      VesselCabin: { id: `x.id || '${suf}'`, versionId: `'${to}'`, deckId: `x."deckId" || '${suf}'` },
      VesselBerth: { id: `x.id || '${suf}'`, versionId: `'${to}'`, cabinId: `x."cabinId" || '${suf}'` },
    };
    for (const t of ["VesselDeck", "VesselCabin", "VesselBerth"]) {
      const cl = await colList(t); const m = remap[t] ?? {};
      await c.query(`INSERT INTO "${t}" (${cl.map((k) => `"${k}"`).join(", ")}) SELECT ${cl.map((k) => m[k] ?? `x."${k}"`).join(", ")} FROM "${t}" x WHERE x."versionId" = $1`, [from]);
    }
  }
  async function applyMut(c: Qy, ves: { t: string; u: string }, versionId: string, m: Mut): Promise<void> {
    const cab = async (code: string) => (await c.query(`SELECT c.id, c."sortOrder" so, d."sortOrder" dso FROM "VesselCabin" c JOIN "VesselDeck" d ON d.id = c."deckId" WHERE c."versionId" = $1 AND c.code = $2`, [versionId, code])).rows[0] as { id: string; so: number; dso: number } | undefined;
    const berth = async (path: string) => { const [cc, bc] = path.split("/"); const cb = await cab(cc ?? ""); if (!cb) throw new AssertFail(`ไม่มีเคบิน ${cc}`); return (await c.query(`SELECT id FROM "VesselBerth" WHERE "cabinId" = $1 AND code = $2`, [cb.id, bc])).rows[0]?.id as string; };
    if (m.op === "rm") { await c.query(`DELETE FROM "VesselBerth" WHERE id = $1`, [await berth(m.path)]); return; }
    if (m.op === "rmCabin") { const cb = await cab(m.code); if (!cb) throw new AssertFail(`ไม่มีเคบิน ${m.code}`); await c.query(`DELETE FROM "VesselBerth" WHERE "cabinId" = $1`, [cb.id]); await c.query(`DELETE FROM "VesselCabin" WHERE id = $1`, [cb.id]); return; }
    if (m.op === "add") {
      const cb = await cab(m.cabin); if (!cb) throw new AssertFail(`ไม่มีเคบิน ${m.cabin}`);
      const n = Number((await c.query(`SELECT coalesce(max("sortOrder"), -1) + 1 AS n FROM "VesselBerth" WHERE "cabinId" = $1`, [cb.id])).rows[0]?.n ?? 0);
      await insertRow(c, "VesselBerth", { id: rid("bt"), tenantId: ves.t, unitId: ves.u, versionId, cabinId: cb.id, berthKey: rid("bk"), code: m.code, sortOrder: n, sortKey: sk(cb.dso, cb.so, n), bedKind: m.kind, sellable: m.sellable, updatedAt: nowD() });
      return;
    }
    if (m.op === "addCabin") {
      const any = (await c.query(`SELECT c."deckId", c."vesselId", c."cabinTypeId", d."sortOrder" dso FROM "VesselCabin" c JOIN "VesselDeck" d ON d.id = c."deckId" WHERE c."versionId" = $1 AND c."bedType" = 'BUNK' LIMIT 1`, [versionId])).rows[0] as Rec;
      const so = Number((await c.query(`SELECT coalesce(max("sortOrder"), -1) + 1 AS n FROM "VesselCabin" WHERE "deckId" = $1`, [any.deckId])).rows[0]?.n ?? 0);
      const ck = rid("ck"), cid = rid("cb");
      await insertRow(c, "VesselCabinProfile", { id: rid("pf"), tenantId: ves.t, unitId: ves.u, vesselId: any.vesselId, cabinKey: ck, photoFileIds: [], features: {}, ensuite: true, updatedAt: nowD() });
      await insertRow(c, "VesselCabin", { id: cid, tenantId: ves.t, unitId: ves.u, versionId, vesselId: any.vesselId, deckId: any.deckId, cabinKey: ck, code: m.code, cabinTypeId: any.cabinTypeId, bedType: "BUNK", sellPerBerth: true, layout: { x: so * 2, y: 2, w: 2, h: 1 }, sortOrder: so, updatedAt: nowD() });
      for (const [i, [bc, kind, sell]] of m.berths.entries()) await insertRow(c, "VesselBerth", { id: rid("bt"), tenantId: ves.t, unitId: ves.u, versionId, cabinId: cid, berthKey: rid("bk"), code: bc, sortOrder: i, sortKey: sk(Number(any.dso), so, i), bedKind: kind, sellable: sell !== false, updatedAt: nowD() });
      return;
    }
    if (m.op === "setB") { const id = await berth(m.path); for (const [k, v] of Object.entries(m.set)) await c.query(`UPDATE "VesselBerth" SET "${k}" = $2 WHERE id = $1`, [id, v]); return; }
    const cb = await cab(m.code); if (!cb) throw new AssertFail(`ไม่มีเคบิน ${m.code}`);
    for (const [k, v] of Object.entries(m.set)) await c.query(`UPDATE "VesselCabin" SET "${k}" = $2 WHERE id = $1`, [cb.id, v]);
  }
  /** เรือชั่วคราว: v1 PUBLISHED (eff1) · v2 (ถ้ามี muts) = สำเนา v1 + การเปลี่ยน · ร่าง (ค่าเริ่ม) หรือ PUBLISHED (pub2) */
  async function mkVes(code: string, o: { t?: string; u?: string; spec?: CabinSpec[]; muts?: Mut[]; eff1?: string; eff2?: string | null; pub2?: boolean; maxGuests?: number; resourceId?: string; status?: string } = {}): Promise<Ves> {
    const t = o.t ?? tA, u = o.u ?? uA;
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      const vessel = rid("ves");
      await insertRow(c, "Vessel", { id: vessel, tenantId: t, unitId: u, code: `${code}${hex(2).toUpperCase()}`.slice(0, 12), name: { th: `เรือทดสอบ ${code}`, en: `QC ${code}` }, status: o.status ?? "ACTIVE", maxGuests: o.maxGuests ?? 40, photoFileIds: [], resourceId: o.resourceId ?? null, updatedAt: nowD() });
      const types: Record<string, string> = {};
      for (const k of ["S", "D", "S2"]) { const id = rid("typ"); await insertRow(c, "VesselCabinType", { id, tenantId: t, unitId: u, vesselId: vessel, code: k, name: { th: k, en: k }, basePriceMinor: 100_000, currency: "THB", photoFileIds: [], sortOrder: 0, status: "ACTIVE", updatedAt: nowD() }); types[k] = id; }
      const v1 = rid("ver");
      await insertRow(c, "VesselDeckPlanVersion", { id: v1, tenantId: t, unitId: u, vesselId: vessel, version: 1, status: "DRAFT", updatedAt: nowD() });
      await mkPlanRows(c, t, u, vessel, v1, o.spec ?? BASE, types);
      await c.query(pubSql(v1, o.eff1 ?? "2027-01-01"));
      let v2: string | null = null;
      if (o.muts) {
        v2 = rid("ver");
        await insertRow(c, "VesselDeckPlanVersion", { id: v2, tenantId: t, unitId: u, vesselId: vessel, version: 2, status: "DRAFT", basedOnVersionId: v1, effectiveFrom: o.eff2 === undefined ? EFF : o.eff2, updatedAt: nowD() });
        await copyPlan(c, v1, v2, `v2${hex(2)}`);
        for (const m of o.muts) await applyMut(c, { t, u }, v2, m);
        if (o.pub2) await c.query(pubSql(v2, o.eff2 ?? EFF));
      }
      await c.query("COMMIT");
      return { t, u, vessel, v1: await planOf(v1), v2: v2 ? await planOf(v2) : null, types };
    } catch (e) { await c.query("ROLLBACK").catch(() => undefined); throw e; } finally { c.release(); }
  }
  const v2of = (v: Ves): P => { if (!v.v2) throw new AssertFail("ฟิกซ์เจอร์ไม่มี v2"); return v.v2; };
  /** ร่างเพิ่ม (version n) = สำเนาของเวอร์ชันที่ระบุ + การเปลี่ยน */
  async function mkDraft(v: Ves, from: string, version: number, eff: string | null, muts: Mut[], pub?: string): Promise<P> {
    const id = rid("ver");
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      await insertRow(c, "VesselDeckPlanVersion", { id, tenantId: v.t, unitId: v.u, vesselId: v.vessel, version, status: "DRAFT", basedOnVersionId: from, effectiveFrom: eff, updatedAt: nowD() });
      await copyPlan(c, from, id, `v${version}${hex(2)}`);
      for (const m of muts) await applyMut(c, v, id, m);
      if (pub) await c.query(pubSql(id, pub));
      await c.query("COMMIT");
    } catch (e) { await c.query("ROLLBACK").catch(() => undefined); throw e; } finally { c.release(); }
    return planOf(id);
  }

  // ── TripUnit ผ่าน unitsForVersion (MJ-8) · refUnits = ตัวอ้างอิงของชุด (ข้อควบคุมเท่านั้น) ──
  type URow = { id: string; berthId: string; cabinId: string; sortKey: string; status: string };
  const refUnits = (rows: Rec): URow[] => asArr(rows.berths).map((b) => ({ id: rid("tu"), berthId: String(b.id), cabinId: String(b.cabinId), sortKey: String(b.sortKey), status: b.sellable ? "FREE" : "BLOCKED" }));
  const unitsOf = (rows: Rec, ctl: boolean): URow[] => {
    if (ctl || FIXTURE_PROBE) return refUnits(rows);
    if (!UFV) nb(`${F_DCORE} → unitsForVersion (MJ-8)`);
    let out: unknown;
    try { out = (UFV as AnyFn)(rows); } catch (e) { throw new AssertFail(`unitsForVersion throw: ${errMsg(e)}`); }
    const a = asArr(out);
    if (!Array.isArray(out) || a.some((x) => typeof x.id !== "string" || !x.id || typeof x.berthId !== "string" || typeof x.cabinId !== "string" || typeof x.sortKey !== "string" || !["FREE", "BLOCKED"].includes(String(x.status))))
      throw new AssertFail(`unitsForVersion คืนรูปผิด (SN-A2): ${fmt(out).slice(0, 160)}`);
    return a.map((x) => ({ id: String(x.id), berthId: String(x.berthId), cabinId: String(x.cabinId), sortKey: String(x.sortKey), status: String(x.status) }));
  };
  type Dep = { id: string; date: string; units: Record<string, string>; bookings: Record<string, { id: string; code: string; itemIds: string[] }>; holds: Record<string, string>; allots: Record<string, string> };
  /** รอบ + TripUnit · st: path → "SOLD[:กลุ่ม]" | "HELD" | "ALLOTTED" | "BLOCKED" | "FREE" — แถวจอง/ถือ/โควตาเป็นแถวจริง (MJ-8) · ตัวนับตรงจำนวนแถว */
  async function mkDep(v: Ves, o: { date: string; ver?: P; status?: string; st?: Record<string, string>; startsAt?: Date; ctl?: boolean; tag?: string } = { date: "2027-05-10" }): Promise<Dep> {
    const ver = o.ver ?? v.v1;
    const rows = await rowsOf(ver.versionId);
    const us = unitsOf(rows, o.ctl === true);
    const pathOf = new Map(Object.entries(ver.b).map(([p, b]) => [b.id, p] as [string, string]));
    const id = rid("dep");
    const dep: Dep = { id, date: o.date, units: {}, bookings: {}, holds: {}, allots: {} };
    const startsAt = o.startsAt ?? new Date(`${o.date}T01:00:00Z`);
    const unitRows = us.map((x) => ({ ...x, holdId: null as string | null, bookingItemId: null as string | null, allotmentId: null as string | null }));
    for (const x of unitRows) dep.units[pathOf.get(x.berthId) ?? x.berthId] = x.id;
    const productId = rid("prd");
    for (const [path, want] of Object.entries(o.st ?? {})) {
      const x = unitRows.find((r) => pathOf.get(r.berthId) === path); if (!x) throw new AssertFail(`ฟิกซ์เจอร์: ไม่มีเตียง ${path}`);
      const [kind, grp] = want.split(":");
      if (kind === "SOLD") {
        const g = grp ?? path;
        let bk = dep.bookings[g];
        if (!bk) {
          bk = { id: rid("bk"), code: `QB${hex(4).toUpperCase()}`, itemIds: [] }; dep.bookings[g] = bk;
          await insertRow(pool, "TripBooking", { id: bk.id, tenantId: v.t, unitId: v.u, code: bk.code, publicTokenHash: hex(16), status: "CONFIRMED", productId, departureId: id, travelDate: o.date, channel: "COUNTER", collectMode: "SHOP", payMethod: "PAY_LATER", contactRoute: "DIRECT", currency: "THB", accountingState: "NONE", policySnapshot: { booker: { name: PII_NAME, phone: PII_PHONE }, deckPlanVersionId: ver.versionId }, updatedAt: nowD() });
          await insertRow(pool, "TripPassenger", { id: rid("px"), tenantId: v.t, unitId: v.u, bookingId: bk.id, fullName: PII_NAME, updatedAt: nowD() }).catch(() => undefined);
        }
        const itemId = rid("bi");
        await insertRow(pool, "TripBookingItem", { id: itemId, tenantId: v.t, unitId: v.u, bookingId: bk.id, departureId: id, kind: "BERTH", tripUnitId: x.id, qty: 1, unitPriceMinor: 0, amountMinor: 0, amountSatang: 0, vatSatang: 0, taxKind: "NONE", priceSource: "QC", active: true, updatedAt: nowD() });
        bk.itemIds.push(itemId); x.status = "SOLD"; x.bookingItemId = itemId;
      } else if (kind === "HELD") {
        const hid = rid("hd");
        await insertRow(pool, "TripHold", { id: hid, tenantId: v.t, unitId: v.u, departureId: id, channel: "COUNTER", qtyPublic: 1, unitIds: [x.id], purpose: "SHOP_CONFIRM", capKeyHash: hex(8), requestHash: hex(8), idempotencyKey: `qc-${hex(8)}`, status: "ACTIVE", expiresAt: new Date("2027-12-31T00:00:00Z"), updatedAt: nowD() });
        dep.holds[path] = hid; x.status = "HELD"; x.holdId = hid;
      } else if (kind === "ALLOTTED") {
        const g = grp ?? "a";
        let al = dep.allots[g];
        if (!al) { al = rid("al"); dep.allots[g] = al; await insertRow(pool, "AgentAllotment", { id: al, tenantId: v.t, agentAccountId: rid("ag"), productKind: "TRIP", slotId: id, unitId: v.u, productId, slotDate: o.date, qty: 10, releaseAt: new Date("2027-12-01T00:00:00Z"), updatedAt: nowD() }); }
        x.status = "ALLOTTED"; x.allotmentId = al;
      } else if (kind === "BLOCKED" || kind === "FREE") x.status = kind;
      else throw new AssertFail(`ฟิกซ์เจอร์: สถานะ ${want}`);
    }
    const cnt = (s: string) => unitRows.filter((x) => x.status === s).length;
    const cap = unitRows.filter((x) => x.status !== "BLOCKED").length;
    await insertRow(pool, "TripDeparture", { id, tenantId: v.t, unitId: v.u, productId, localDate: o.date, startsAt, endsAt: new Date(startsAt.getTime() + 3 * 86_400_000), status: o.status ?? "OPEN", capacity: cap, sold: cnt("SOLD"), held: cnt("HELD"), reserved: cnt("ALLOTTED"), vesselId: v.vessel, deckPlanVersionId: ver.versionId, updatedAt: nowD() });
    await insertUnits(v, id, unitRows);
    return dep;
  }
  async function insertUnits(v: { t: string; u: string }, depId: string | string[], rows: (URow & { holdId?: string | null; bookingItemId?: string | null; allotmentId?: string | null; dep?: string })[]): Promise<void> {
    const depOfRow = (r: (typeof rows)[number]) => r.dep ?? (Array.isArray(depId) ? "" : depId);
    await pool.query(`INSERT INTO "TripUnit" (id, "tenantId", "unitId", "departureId", "berthId", "cabinId", "sortKey", status, "holdId", "bookingItemId", "allotmentId", version, "updatedAt")
      SELECT x.id, $1, $2, x.d, x.b, x.c, x.s, x.st, x.h, x.bi, x.al, 0, now() FROM unnest($3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::text[], $10::text[], $11::text[]) AS x(id, d, b, c, s, st, h, bi, al)`,
      [v.t, v.u, rows.map((r) => r.id), rows.map(depOfRow), rows.map((r) => r.berthId), rows.map((r) => r.cabinId), rows.map((r) => r.sortKey), rows.map((r) => r.status), rows.map((r) => r.holdId ?? null), rows.map((r) => r.bookingItemId ?? null), rows.map((r) => r.allotmentId ?? null)]);
  }
  /** รอบจำนวนมาก ไม่มีการจอง (ทุกแถว FREE/BLOCKED ตาม unitsForVersion) · คำสั่งแบบชุด */
  async function mkDepsBulk(v: Ves, dates: string[], ver?: P): Promise<string[]> {
    const p = ver ?? v.v1; const rows = await rowsOf(p.versionId);
    const ids = dates.map(() => rid("dep"));
    const all: (URow & { dep: string })[] = [];
    let cap = 0;
    for (const id of ids) { const us = unitsOf(rows, false); cap = us.filter((x) => x.status !== "BLOCKED").length; for (const x of us) all.push({ ...x, dep: id }); }
    await pool.query(`INSERT INTO "TripDeparture" (id, "tenantId", "unitId", "productId", "localDate", "startsAt", "endsAt", status, capacity, sold, held, reserved, "vesselId", "deckPlanVersionId", version, "updatedAt")
      SELECT x.id, $1, $2, $3 || x.id, x.d::date, (x.d || 'T01:00:00Z')::timestamp, (x.d || 'T01:00:00Z')::timestamp + interval '3 days', 'OPEN', $4, 0, 0, 0, $5, $6, 0, now() FROM unnest($7::text[], $8::text[]) AS x(id, d)`,
      [v.t, v.u, rid("prd"), cap, v.vessel, p.versionId, ids, dates]);
    for (let i = 0; i < all.length; i += 5000) await insertUnits(v, ids, all.slice(i, i + 5000));
    return ids;
  }

  // ── ข้อคงที่ §4 ของใบ (ตัวช่วยตัวเดียว) ──
  type Snap = { h: string; deps: string[] };
  const snapOf = async (depIds: string[]): Promise<Snap> => ({ deps: depIds, h: (await q<{ h: string }>(`SELECT md5(
      coalesce((SELECT string_agg(row_to_json(i)::text, '|' ORDER BY i.id) FROM "TripBookingItem" i WHERE i."departureId" = ANY($1::text[])), '') ||
      coalesce((SELECT string_agg(b.id || b.status || b."policySnapshot"::text || b."departureId", '|' ORDER BY b.id) FROM "TripBooking" b WHERE b."departureId" = ANY($1::text[])), '')) AS h`, [depIds]))[0]?.h ?? "" });
  const invProblems = async (depIds: string[], snap?: Snap): Promise<string[]> => {
    const bad: string[] = [];
    const rows = await q<Rec>(`SELECT d.id, d.sold, d.held, d.reserved, d.capacity, d."deckPlanVersionId" AS v,
        count(u.id) FILTER (WHERE u.status = 'SOLD')::int AS s, count(u.id) FILTER (WHERE u.status = 'HELD')::int AS h, count(u.id) FILTER (WHERE u.status = 'ALLOTTED')::int AS a,
        count(u.id) FILTER (WHERE u.status <> 'BLOCKED')::int AS nb, count(u.id) FILTER (WHERE u.id IS NOT NULL AND b.id IS NULL)::int AS orphan,
        count(u.id) FILTER (WHERE b.id IS NOT NULL AND (b."cabinId" <> u."cabinId" OR b."sortKey" <> u."sortKey"))::int AS mism
      FROM "TripDeparture" d LEFT JOIN "TripUnit" u ON u."departureId" = d.id LEFT JOIN "VesselBerth" b ON b.id = u."berthId" AND b."versionId" = d."deckPlanVersionId"
      WHERE d.id = ANY($1::text[]) GROUP BY d.id`, [depIds]);
    if (rows.length !== depIds.length) bad.push(`พบรอบ ${rows.length}/${depIds.length}`);
    for (const r of rows) {
      const id = String(r.id).slice(-6);
      if (r.s !== r.sold) bad.push(`${id}: SOLD ${r.s} ≠ sold ${r.sold}`);
      if (r.h !== r.held) bad.push(`${id}: HELD ${r.h} ≠ held ${r.held}`);
      if (r.a !== r.reserved) bad.push(`${id}: ALLOTTED ${r.a} ≠ reserved ${r.reserved}`);
      if (r.nb !== r.capacity) bad.push(`${id}: ไม่ BLOCKED ${r.nb} ≠ capacity ${r.capacity}`);
      if (Number(r.orphan) > 0) bad.push(`${id}: แถวเตียงไม่อยู่ในเวอร์ชันที่ชี้ ${r.orphan}`);
      if (Number(r.mism) > 0) bad.push(`${id}: cabinId/sortKey ไม่ตรงเตียงของผัง ${r.mism}`);
    }
    const dangling = await n1(`SELECT count(*)::int AS n FROM "TripBookingItem" i WHERE i."departureId" = ANY($1::text[]) AND i."tripUnitId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "TripUnit" u WHERE u.id = i."tripUnitId")`, [depIds]);
    if (dangling) bad.push(`บรรทัดจองชี้แถว TripUnit ที่ถูกลบ ${dangling}`);
    const backref = await n1(`SELECT count(*)::int AS n FROM "TripUnit" u WHERE u."departureId" = ANY($1::text[]) AND u."bookingItemId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "TripBookingItem" i WHERE i.id = u."bookingItemId" AND i."tripUnitId" = u.id)`, [depIds]);
    if (backref) bad.push(`แถว SOLD ชี้บรรทัดจองที่ไม่ชี้กลับ ${backref}`);
    if (snap) { const now = await snapOf(snap.deps); if (now.h !== snap.h) bad.push("TripBookingItem/การจอง/snapshot เปลี่ยน"); }
    return bad;
  };
  const invOk = async (depIds: string[], snap?: Snap, what = "ข้อคงที่ §4") => { const b = await invProblems(depIds, snap); if (b.length) throw new AssertFail(`${what}: ${b.slice(0, 6).join(" · ")}`); };
  type URowDb = { id: string; k: string; status: string; version: number; berthId: string; cabinId: string; sortKey: string; holdId: string | null; bookingItemId: string | null; allotmentId: string | null };
  const unitsByKey = async (depId: string): Promise<Map<string, URowDb>> => new Map((await q<URowDb>(`SELECT u.id, b."berthKey" AS k, u.status, u.version, u."berthId", u."cabinId", u."sortKey", u."holdId", u."bookingItemId", u."allotmentId" FROM "TripUnit" u JOIN "VesselBerth" b ON b.id = u."berthId" WHERE u."departureId" = $1`, [depId])).map((r) => [r.k, r] as [string, URowDb]));
  const depRow = async (id: string) => (await q<Rec>(`SELECT id, status, capacity, sold, held, reserved, version, "deckPlanVersionId" AS v FROM "TripDeparture" WHERE id = $1`, [id]))[0] ?? {};
  const dpvOf = async (ids: string[]) => (await q<{ id: string; v: string }>(`SELECT id, "deckPlanVersionId" AS v FROM "TripDeparture" WHERE id = ANY($1::text[])`, [ids])).reduce<Record<string, string>>((m, r) => { m[r.id] = r.v; return m; }, {});
  const fpDeps = async (ids: string[]) => (await q<{ h: string }>(`SELECT md5(coalesce((SELECT string_agg(row_to_json(d)::text, '|' ORDER BY d.id) FROM "TripDeparture" d WHERE d.id = ANY($1::text[])), '') ||
      coalesce((SELECT string_agg(row_to_json(u)::text, '|' ORDER BY u.id) FROM "TripUnit" u WHERE u."departureId" = ANY($1::text[])), '')) AS h`, [ids]))[0]?.h ?? "";
  const verRow = async (id: string) => (await q<Rec>(`SELECT id, status, "effectiveFrom"::text AS eff, "retiredAt", "impactReport" AS rep, revision, "lastIdemKey" AS k, "updatedAt"::text AS ua FROM "VesselDeckPlanVersion" WHERE id = $1`, [id]))[0] ?? {};
  const revOf = async (id: string) => Number((await verRow(id)).revision ?? 0);
  const audits = async (t: string, action: string) => q<Rec>(`SELECT "targetId", after FROM "AuditLog" WHERE "tenantId" = $1 AND action = $2`, [t, action]);

  // ── STAND-IN(L1.4) ตัวถือที่ / ตัวกวาด / ยกเลิกรอบ: CC §D.2 ตรงตัว ผ่านการเชื่อมต่อจริง ──
  /** STAND-IN(L1.4): ล็อก 1a TripDeparture → หาแถวของ berthKey ในเวอร์ชันที่รอบชี้ → 1c TripUnit (departureId, sortKey, id) FOR UPDATE → HELD + held+1 · TripHold จริง */
  async function standInHold(depId: string, berthKey: string, o: { client?: pg.ClientBase; sleepMs?: number; keepOpen?: boolean } = {}): Promise<string> {
    const cl = o.client ?? await holdPool.connect();
    try {
      await cl.query("BEGIN"); await cl.query("SET LOCAL lock_timeout = '25s'");
      const d = (await cl.query(`SELECT id, "tenantId" t, "unitId" u, "deckPlanVersionId" v FROM "TripDeparture" WHERE id = $1 FOR UPDATE`, [depId])).rows[0] as Rec | undefined;
      if (!d) { await cl.query("ROLLBACK"); return "NOT_FOUND"; }
      const u = (await cl.query(`SELECT u.id FROM "TripUnit" u JOIN "VesselBerth" b ON b.id = u."berthId" WHERE u."departureId" = $1 AND b."berthKey" = $2 AND b."versionId" = $3`, [depId, berthKey, d.v])).rows[0] as Rec | undefined;
      if (!u) { await cl.query("ROLLBACK"); return "BERTH_TAKEN"; }
      const lk = (await cl.query(`SELECT id, status FROM "TripUnit" WHERE "departureId" = $1 AND id = $2 ORDER BY "departureId", "sortKey", id FOR UPDATE`, [depId, u.id])).rows[0] as Rec | undefined;
      if (!lk || lk.status !== "FREE") { await cl.query("ROLLBACK"); return "BERTH_TAKEN"; }
      if (o.sleepMs) await cl.query(`SELECT pg_sleep($1)`, [o.sleepMs / 1000]);
      const hid = rid("hd");
      await cl.query(`INSERT INTO "TripHold" (id, "tenantId", "unitId", "departureId", channel, "qtyPublic", "qtyAllot", "unitIds", purpose, "capKeyHash", "requestHash", "idempotencyKey", status, "expiresAt", "updatedAt")
        VALUES ($1, $2, $3, $4, 'COUNTER', 1, 0, $5::text[], 'SHOP_CONFIRM', 'qc', 'qc', $6, 'ACTIVE', '2027-12-31', now())`, [hid, d.t, d.u, depId, [String(u.id)], `qc-sih-${hex(8)}`]);
      await cl.query(`UPDATE "TripUnit" SET status = 'HELD', "holdId" = $2, version = version + 1, "updatedAt" = now() WHERE id = $1 AND status = 'FREE'`, [u.id, hid]);
      const up = await cl.query(`UPDATE "TripDeparture" SET held = held + 1, version = version + 1 WHERE id = $1 AND sold + held + reserved + 1 <= capacity`, [depId]);
      if (up.rowCount === 0) { await cl.query("ROLLBACK"); return "SOLD_OUT"; }
      if (o.keepOpen) return "OPEN";
      await cl.query("COMMIT"); return "OK";
    } catch (e) { await cl.query("ROLLBACK").catch(() => undefined); return codeX(e); }
    finally { if (!o.client) (cl as pg.PoolClient).release(); }
  }
  /** STAND-IN(L1.4) ตัวกวาด: 1a → 1c แถว HELD ของรอบ → FREE + held−n · TripHold EXPIRED */
  async function standInSweep(depId: string, sleepMs = 0): Promise<string> {
    const cl = await holdPool.connect();
    try {
      await cl.query("BEGIN"); await cl.query("SET LOCAL lock_timeout = '25s'");
      await cl.query(`SELECT id FROM "TripDeparture" WHERE id = $1 FOR UPDATE`, [depId]);
      const us = (await cl.query(`SELECT id, "holdId" FROM "TripUnit" WHERE "departureId" = $1 AND status = 'HELD' ORDER BY "departureId", "sortKey", id FOR UPDATE`, [depId])).rows as Rec[];
      if (sleepMs) await cl.query(`SELECT pg_sleep($1)`, [sleepMs / 1000]);
      if (us.length) {
        await cl.query(`UPDATE "TripUnit" SET status = 'FREE', "holdId" = NULL, version = version + 1, "updatedAt" = now() WHERE id = ANY($1::text[])`, [us.map((x) => x.id)]);
        await cl.query(`UPDATE "TripHold" SET status = 'EXPIRED' WHERE id = ANY($1::text[])`, [us.map((x) => x.holdId)]);
        await cl.query(`UPDATE "TripDeparture" SET held = held - $2, version = version + 1 WHERE id = $1`, [depId, us.length]);
      }
      await cl.query("COMMIT"); return "OK";
    } catch (e) { await cl.query("ROLLBACK").catch(() => undefined); return codeX(e); } finally { cl.release(); }
  }
  /** STAND-IN(T1.6) ยกเลิกรอบ: 1a → CANCELLED */
  async function standInCancel(depId: string, sleepMs = 0): Promise<string> {
    const cl = await holdPool.connect();
    try {
      await cl.query("BEGIN"); await cl.query("SET LOCAL lock_timeout = '25s'");
      await cl.query(`SELECT id FROM "TripDeparture" WHERE id = $1 FOR UPDATE`, [depId]);
      if (sleepMs) await cl.query(`SELECT pg_sleep($1)`, [sleepMs / 1000]);
      await cl.query(`UPDATE "TripDeparture" SET status = 'CANCELLED', "cancelledAt" = now(), version = version + 1 WHERE id = $1`, [depId]);
      await cl.query("COMMIT"); return "OK";
    } catch (e) { await cl.query("ROLLBACK").catch(() => undefined); return codeX(e); } finally { cl.release(); }
  }
  /** ฟิกซ์เจอร์ "แขกถูกย้ายออก" (แทน L1.7): แถว SOLD → FREE · บรรทัดจองปลด tripUnitId + active=false · sold−1 */
  async function unsell(depId: string, unitId: string): Promise<void> {
    await pool.query(`UPDATE "TripBookingItem" SET "tripUnitId" = NULL, active = false WHERE "tripUnitId" = $1`, [unitId]);
    await pool.query(`UPDATE "TripUnit" SET status = 'FREE', "bookingItemId" = NULL WHERE id = $1`, [unitId]);
    await pool.query(`UPDATE "TripDeparture" SET sold = sold - 1 WHERE id = $1`, [depId]);
  }

  // ── ตัวช่วยผล ──
  const repOf = (r: Rec): Rec => R(r.report ?? R(r.details).report);
  const depsOf = (rep: Rec): Rec[] => asArr(rep.departures);
  const entryOf = (rep: Rec, depId: string): Rec => depsOf(rep).find((d) => d.departureId === depId) ?? {};
  const affOf = (rep: Rec, depId: string): Rec[] => asArr(entryOf(rep, depId).affected);
  const affIds = (rep: Rec, depId: string) => sorted(affOf(rep, depId).map((a) => String(a.tripUnitId)));
  const countOf = (x: unknown): number => (Array.isArray(x) ? x.length : Number(x ?? NaN));
  const preview = (versionId: string, eff = EFF, ctx = OA(), opts?: Rec, unitId = uA) => dpl("previewImpact", ctx, { unitId, versionId, effectiveFrom: eff }, opts);
  const publish = async (versionId: string, o: { eff?: string; pin?: string[]; token?: string | null; ctx?: Ctx; opts?: Rec; key?: string; unitId?: string } = {}) =>
    dpl("publishVersion", o.ctx ?? OA(), { unitId: o.unitId ?? uA, versionId, expectedRevision: await revOf(versionId), idempotencyKey: o.key ?? idem(), effectiveFrom: o.eff ?? EFF, pin: (o.pin ?? []).map((d) => ({ departureId: d })), ...(o.token ? { impactToken: o.token } : {}) }, o.opts);
  const tokenOf = async (versionId: string, eff = EFF, opts?: Rec): Promise<string> => { const r = okR(await preview(versionId, eff, OA(), opts), "previewImpact"); ok(typeof r.impactToken === "string" && /^[0-9a-f]{64}$/.test(String(r.impactToken)), `impactToken ไม่ใช่ sha256 hex: ${fmt(r.impactToken)}`); return String(r.impactToken); };
  const repoint = (vesselId: string, ids?: string[], ctx = OA(), opts?: Rec) => dpl("repointDepartures", ctx, { unitId: uA, vesselId, ...(ids ? { departureIds: ids } : {}) }, opts);
  const retire = (versionId: string, ctx = OA(), opts?: Rec) => dpl("retireVersion", ctx, { unitId: uA, versionId, idempotencyKey: idem() }, opts);

  // ═══════════════ PC ตัวควบคุม (เขียวตั้งแต่ก่อนสร้าง) ═══════════════
  section("PC", "ตัวควบคุม: ฐาน · สองการเชื่อมต่อ · ตัวสร้างฟิกซ์เจอร์ + ตัวตรวจข้อคงที่ (refUnits) · STAND-IN ถือที่ · ของเดิม a1 · ตัวกัน MJ-4 · seed");
  await st("PC-1", "ฐานเลนมีตาราง Vessel*/TripUnit/TripHold/TripBookingItem/AgentAllotment/TripDepartureClose · ร้าน/ผู้ใช้ชั่วคราวตั้งได้", async () => {
    needSetup();
    for (const t of ["TripUnit", "TripHold", "TripBookingItem", "AgentAllotment", "TripDepartureClose", "TripBooking"]) ok(await tableExists(t), `ไม่มีตาราง ${t}`);
  });
  await st("PC-2", "สองการเชื่อมต่อจริง: A ถือ TripDeparture FOR UPDATE ⇒ B (UPDATE แถวเดียวกัน) รอ · pg_blocking_pids เห็น A · A COMMIT ⇒ B ผ่าน (ตัวควบคุมกลุ่ม X)", async () => {
    needSetup();
    const v = await mkVes("PC2", { spec: SM(["S1"]) }); const d = await mkDep(v, { date: "2027-05-10", ctl: true });
    const a = await newClient(), b = await newClient();
    try {
      await a.query("BEGIN"); await a.query(`SELECT id FROM "TripDeparture" WHERE id = $1 FOR UPDATE`, [d.id]);
      await b.query("BEGIN");
      let done = false; const pB = b.query(`UPDATE "TripDeparture" SET version = version WHERE id = $1`, [d.id]).then(() => { done = true; return ""; }, (e) => { done = true; return codeX(e); });
      ok((await waitBlocked(await pidOf(a))) === 1 && !done, "B ไม่รอ");
      await a.query("COMMIT"); eq(await pB, "", "B หลัง A commit"); await b.query("ROLLBACK");
    } finally { await a.end().catch(() => undefined); await b.end().catch(() => undefined); }
  });
  let PC3: { v: Ves; d: Dep } | null = null;
  await st("PC-3", "ตัวสร้างฟิกซ์เจอร์ (refUnits ของชุด) + ตัวตรวจข้อคงที่: รอบที่มี SOLD/HELD/ALLOTTED/BLOCKED/FREE ⇒ invOk เขียว · แถวจอง/ถือ/โควตาเป็นแถวจริงที่ id ตรง (MJ-8)", async () => {
    needSetup();
    const v = await mkVes("PC3", { muts: [rm("S3/ล่าง")] });
    const d = await mkDep(v, { date: "2027-05-10", ctl: true, st: { "D1/1": "SOLD:b", "D1/2": "SOLD:b", "S1/ล่าง": "HELD", "S2/ล่าง": "ALLOTTED", "S2/บน": "ALLOTTED", "S3/บน": "BLOCKED" } });
    await invOk([d.id]);
    const r = await depRow(d.id); eq([r.sold, r.held, r.reserved, r.capacity], [2, 1, 2, 12], "ตัวนับ (14 เตียง − X1/บน − S3/บน BLOCKED)");
    eq(await n1(`SELECT count(*)::int AS n FROM "TripUnit" u JOIN "TripBookingItem" i ON i.id = u."bookingItemId" AND i."tripUnitId" = u.id JOIN "TripBooking" b ON b.id = i."bookingId" WHERE u."departureId" = $1`, [d.id]), 2, "SOLD ↔ บรรทัดจอง ↔ การจอง");
    eq(await n1(`SELECT count(*)::int AS n FROM "TripUnit" u JOIN "TripHold" h ON h.id = u."holdId" AND u.id = ANY(h."unitIds") WHERE u."departureId" = $1`, [d.id]), 1, "HELD ↔ TripHold");
    eq(await n1(`SELECT count(*)::int AS n FROM "TripUnit" u JOIN "AgentAllotment" a ON a.id = u."allotmentId" WHERE u."departureId" = $1`, [d.id]), 2, "ALLOTTED ↔ AgentAllotment");
    PC3 = { v, d };
  });
  await st("PC-4", "ตัวตรวจข้อคงที่จับได้จริง (positive control): sold+1 · berthId ของเวอร์ชันอื่น · cabinId ผิด · ลบแถวที่บรรทัดจองชี้ · แก้บรรทัดจอง ⇒ แต่ละอย่างถูกรายงาน (ROLLBACK)", async () => {
    needSetup(); if (!PC3) throw new AssertFail("PC-3 ไม่สำเร็จ"); const { v, d } = PC3;
    const snap = await snapOf([d.id]);
    const tamper = async (sql: string[], needle: RegExp) => {
      const c = await pool.connect(); let probs: string[] = [];
      try { await c.query("BEGIN"); for (const s of sql) await c.query(s); await c.query("COMMIT"); probs = await invProblems([d.id], snap); }
      finally { c.release(); }
      return { probs, hit: probs.some((p) => needle.test(p)) };
    };
    const restore: string[] = [];
    const u1 = d.units["D2/1"] ?? "", sold1 = d.units["D1/1"] ?? "", b3 = v2of(v).b["S1/ล่าง"]?.id ?? "";
    const origB = (await q<{ b: string; c: string }>(`SELECT "berthId" b, "cabinId" c FROM "TripUnit" WHERE id = $1`, [u1]))[0];
    const res: boolean[] = [];
    res.push((await tamper([`UPDATE "TripDeparture" SET sold = sold + 1 WHERE id = '${d.id}'`], /SOLD/)).hit); restore.push(`UPDATE "TripDeparture" SET sold = sold - 1 WHERE id = '${d.id}'`);
    for (const s of restore.splice(0)) await pool.query(s);
    res.push((await tamper([`UPDATE "TripUnit" SET "berthId" = '${b3}' WHERE id = '${u1}'`], /ไม่อยู่ในเวอร์ชัน/)).hit); await pool.query(`UPDATE "TripUnit" SET "berthId" = $2 WHERE id = $1`, [u1, origB?.b]);
    res.push((await tamper([`UPDATE "TripUnit" SET "cabinId" = 'x' WHERE id = '${u1}'`], /cabinId/)).hit); await pool.query(`UPDATE "TripUnit" SET "cabinId" = $2 WHERE id = $1`, [u1, origB?.c]);
    const urow = (await q<Rec>(`SELECT * FROM "TripUnit" WHERE id = $1`, [sold1]))[0] ?? {};
    res.push((await tamper([`DELETE FROM "TripUnit" WHERE id = '${sold1}'`, `UPDATE "TripDeparture" SET sold = sold - 1, capacity = capacity - 1 WHERE id = '${d.id}'`], /ถูกลบ/)).hit);
    await insertRow(pool, "TripUnit", urow); await pool.query(`UPDATE "TripDeparture" SET sold = sold + 1, capacity = capacity + 1 WHERE id = $1`, [d.id]);
    res.push((await tamper([`UPDATE "TripBookingItem" SET qty = 2 WHERE "tripUnitId" = '${sold1}'`], /เปลี่ยน/)).hit); await pool.query(`UPDATE "TripBookingItem" SET qty = 1 WHERE "tripUnitId" = $1`, [sold1]);
    eq(res, [true, true, true, true, true], "จับได้ (sold · เวอร์ชัน · cabinId · ลบแถว · บรรทัดจอง)");
    await invOk([d.id], snap, "หลังคืนค่า");
  });
  await st("PC-5", "STAND-IN(L1.4) ตัวถือที่ (CC §D.2 ผ่านการเชื่อมต่อจริง): ถือเตียง FREE ⇒ OK (HELD + held+1 + TripHold จริง · ข้อคงที่เขียว) · ถือซ้ำเตียงเดิม ⇒ BERTH_TAKEN · berthKey ที่ไม่อยู่ในผังที่รอบชี้ ⇒ BERTH_TAKEN", async () => {
    needSetup(); if (!PC3) throw new AssertFail("PC-3 ไม่สำเร็จ"); const { v, d } = PC3;
    const k = v.v1.b["D3/1"]?.berthKey ?? "";
    eq([await standInHold(d.id, k), await standInHold(d.id, k), await standInHold(d.id, rid("nokey"))], ["OK", "BERTH_TAKEN", "BERTH_TAKEN"], "ผล");
    await invOk([d.id]);
    eq(await n1(`SELECT count(*)::int AS n FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [d.id]), 2, "TripHold (ฟิกซ์เจอร์ 1 + STAND-IN 1)");
  });
  let PC6: Ves | null = null; let PC6dep: Dep | null = null;
  await st("PC-6", "ของเดิม a1 ยังทำงาน: เผยแพร่ร่างที่ไม่มีรอบให้ย้าย ⇒ ok · pin ไม่ว่างเมื่อไม่มีรอบ ⇒ INVALID_INPUT · มีรอบให้ย้าย: a2 ยังไม่สร้าง ⇒ REPOINT_NOT_READY (วันนี้) / สร้างแล้ว ⇒ ไม่ใช่ REPOINT_NOT_READY (ROLLBACK ไม่ได้ ⇒ ใช้เรือแยก)", async () => {
    needSetup();
    const free = await mkVes("PC6A", { spec: SM(["S1"]), muts: [add("S1", "x", "EXTRA", false)] });
    failR(await publish(v2of(free).versionId, { pin: [rid("dep")], token: "0".repeat(64) }), "INVALID_INPUT", "pin เมื่อไม่มีรอบ");
    okR(await publish(v2of(free).versionId), "เผยแพร่ไม่มีรอบ");
    const v = await mkVes("PC6B", { spec: SM(["S1"]), muts: [add("S1", "x", "EXTRA", false)] }); PC6 = v;
    PC6dep = await mkDep(v, { date: "2027-05-10", ctl: true });
    const r = await publish(v2of(v).versionId);
    if (!A2) { failR(r, "REPOINT_NOT_READY", "a1 วันนี้"); eq((await depRow(PC6dep.id)).v, v.v1.versionId, "รอบไม่ถูกแตะ"); }
    else ok(!(r.ok === false && r.code === "REPOINT_NOT_READY"), `a2 สร้างแล้วแต่ยังตอบ REPOINT_NOT_READY: ${fmt(r)}`);
  });
  const fx0 = (): Ves => { if (!PC6) throw new AssertFail("ฟิกซ์เจอร์ PC-6 ไม่สำเร็จ"); return PC6; };
  await st("PC-7", "ตัวกัน MJ-4 (ของเดิม · ตรึงพฤติกรรม): UPDATE revision / lastIdemKey บนเวอร์ชัน PUBLISHED ⇒ 23001 VESSEL_PLAN_LOCKED (ROLLBACK)", async () => {
    needSetup(); const v = await mkVes("PC7", { spec: SM(["S1"]) });
    const res: string[] = [];
    for (const s of [`UPDATE "VesselDeckPlanVersion" SET revision = revision + 1 WHERE id = '${v.v1.versionId}'`, `UPDATE "VesselDeckPlanVersion" SET "lastIdemKey" = 'x' WHERE id = '${v.v1.versionId}'`]) {
      const c = await pool.connect();
      try { await c.query("BEGIN"); await c.query(s); res.push(""); } catch (e) { res.push(codeX(e)); } finally { await c.query("ROLLBACK").catch(() => undefined); c.release(); }
    }
    eq(res, [LOCK, LOCK], "ผล");
  });
  let SEED_FP = "";
  const fpSeed = async (): Promise<string> => {
    const parts: string[] = [];
    for (const t of [...TABLES, "TripUnit", "TripDeparture"]) parts.push((await q<{ h: string | null }>(`SELECT md5(string_agg(row_to_json(x)::text, '|' ORDER BY x.id)) AS h FROM "${t}" x WHERE x."tenantId" = $1`, [SEED_TENANT]))[0]?.h ?? "-");
    return parts.join(",");
  };
  await st("PC-8", "seed MV-AE ก่อนเริ่ม: v2 PUBLISHED · v3 DRAFT · เก็บลายนิ้วมือ Vessel*/TripUnit/TripDeparture ของร้าน seed ไว้เทียบท้ายชุด (MJ-9)", async () => {
    needDb();
    const s = await q<{ status: string }>(`SELECT status FROM "VesselDeckPlanVersion" WHERE id = ANY($1::text[]) ORDER BY id`, [[SEED_V2, SEED_V3]]);
    eq(s.map((r) => r.status), ["PUBLISHED", "DRAFT"], "สถานะ v2/v3");
    SEED_FP = await fpSeed();
  });
  groupLine("PC");

  // ═══════════════ สัญญา unitsForVersion (MJ-8) ═══════════════
  section("U", "unitsForVersion (SN-A2 · ฟังก์ชันบริสุทธิ์ของ deckplan-core · ตัวเดียวกับ L1.3)");
  await st2("U-1", "unitsForVersion(PlanRows ของ BASE): 14 แถว (หนึ่งต่อเตียง) · berthId/cabinId/sortKey ตรงเตียง · sellable ⇒ FREE · X1/บน (ไม่ขาย) ⇒ BLOCKED · id ไม่ว่าง ไม่ซ้ำ · อินพุตไม่ถูกแก้ · เรียกสองครั้งได้ id ต่างกันแต่โครงเดียวกัน", async () => {
    needSetup(); const v = await mkVes("U1", {});
    const rows = await rowsOf(v.v1.versionId); const before = JSON.stringify(rows);
    const a = unitsOf(rows, false), b = unitsOf(rows, false);
    eq(JSON.stringify(rows), before, "อินพุตไม่ถูกแก้");
    eq(a.length, 14, "จำนวนแถว");
    eq(new Set(a.map((x) => x.id)).size, 14, "id ไม่ซ้ำ");
    const byB = new Map(Object.values(v.v1.b).map((x) => [x.id, x] as [string, BRow]));
    const bad = a.filter((x) => { const br = byB.get(x.berthId); return !br || br.cabinId !== x.cabinId || br.sortKey !== x.sortKey || x.status !== (br.sellable ? "FREE" : "BLOCKED"); });
    eq(bad.map((x) => x.berthId), [], "แถวไม่ตรงเตียง");
    eq(a.find((x) => x.berthId === v.v1.b["X1/บน"]?.id)?.status, "BLOCKED", "X1/บน");
    eq(sorted(a.map((x) => `${x.berthId}|${x.status}`)), sorted(b.map((x) => `${x.berthId}|${x.status}`)), "โครงเดียวกันทุกครั้ง");
  });
  await st2("U-2", "deckplan-core ยังบริสุทธิ์ (ไม่ import ฐาน/prisma/โมดูลแอป) · ส่งออก REPOINT_MAX = 300 · VESSEL_ERROR_CODES มีรหัสใหม่ 5 ตัว (IMPACT_UNRESOLVED IMPACT_CHANGED REPOINT_TOO_MANY VERSION_STILL_CURRENT RETIRE_BLOCKED)", () => {
    const src = read(F_DCORE);
    ok(!/from\s+["'](@\/lib\/core\/db|@prisma\/client|pg)["']/.test(src), "deckplan-core import ฐาน");
    if (DCORE?.REPOINT_MAX === undefined) nb("deckplan-core → REPOINT_MAX");
    eq(DCORE?.REPOINT_MAX, 300, "REPOINT_MAX");
    const codes = strs(DCORE?.VESSEL_ERROR_CODES);
    eq(NEW_CODES.filter((c) => !codes.includes(c)), [], "รหัสที่ขาด");
  });
  groupLine("U");

  // ═══════════════ I ผลกระทบ (previewImpact) ═══════════════
  section("I", "ผลกระทบ: REMOVED/STRUCT × FREE/BLOCKED/HELD/SOLD/ALLOTTED · ระดับเคบิน (MJ-1) · CLOSED/เริ่มแล้ว/CANCELLED/ปิดทริป (MJ-2) · สรุป before/after · token · อ่านไม่ล็อก");
  let IV: Ves | null = null; const ID: Record<string, Dep> = {}; let IREP: Rec | null = null; let IERR = "";
  try {
    if (DBOK && !setupErr) {
      IV = await mkVes("IV", { muts: [rm("S3/ล่าง"), setB("S1/บน", { bedKind: "BUNK_LOWER" }), setB("D2/1", { bedKind: "DOUBLE_HALF" }), setB("D2/2", { bedKind: "DOUBLE_HALF" }), setC("D3", { sellPerBerth: true }), setC("S2", { bedType: "MIXED" }), setB("D1/2", { sellable: false })] });
      IV.types.S2 && await pool.query(`UPDATE "VesselCabin" SET "cabinTypeId" = $2 WHERE "versionId" = $1 AND code = 'X1'`, [v2of(IV).versionId, IV.types.S2]);
    }
  } catch (e) { IERR = errMsg(e); }
  const needIV = (): Ves => { needSetup(); if (!IV) throw new AssertFail(`ฟิกซ์เจอร์ IV: ${IERR}`); return IV; };
  const iDeps = async () => {
    const v = needIV();
    if (!ID.sold) {
      ID.sold = await mkDep(v, { date: "2027-05-10", st: { "S3/ล่าง": "SOLD" } });
      ID.held = await mkDep(v, { date: "2027-05-11", st: { "S3/ล่าง": "HELD" } });
      ID.allot = await mkDep(v, { date: "2027-05-12", st: { "S3/ล่าง": "ALLOTTED" } });
      ID.free = await mkDep(v, { date: "2027-05-13" });
      ID.blocked = await mkDep(v, { date: "2027-05-14", st: { "S3/ล่าง": "BLOCKED" } });
      ID.struct = await mkDep(v, { date: "2027-05-15", st: { "S1/บน": "SOLD", "D2/1": "SOLD:d2", "D3/1": "SOLD", "X1/ล่าง": "SOLD", "S2/ล่าง": "HELD", "D1/2": "ALLOTTED" } });
      ID.structFree = await mkDep(v, { date: "2027-05-16", st: { "X1/ล่าง": "BLOCKED" } });
    }
    return ID;
  };
  const iRep = async (): Promise<Rec> => {
    if (IREP) return IREP;
    const v = needIV(); await iDeps();
    const r = okR(await preview(v2of(v).versionId), "previewImpact");
    IREP = repOf(r); return IREP;
  };
  await st2("I-1", "REMOVED × สถานะ: SOLD ⇒ affected {kind REMOVED, status SOLD, bookingId, bookingNo = TripBooking.code} · HELD ⇒ holdId · ALLOTTED ⇒ allotmentId · FREE/BLOCKED ⇒ ไม่กระทบ (action REPOINT · affected ว่าง)", async () => {
    const rep = await iRep(); const v = needIV(); const d = await iDeps();
    const one = (dep: Dep) => affOf(rep, dep.id).find((a) => a.tripUnitId === dep.units["S3/ล่าง"]) ?? {};
    const s = one(d.sold!), h = one(d.held!), a = one(d.allot!);
    eq([s.kind, s.status, s.bookingId, s.bookingNo, s.berthKey, s.cabinCode], ["REMOVED", "SOLD", d.sold!.bookings["S3/ล่าง"]?.id, d.sold!.bookings["S3/ล่าง"]?.code, v.v1.b["S3/ล่าง"]?.berthKey, "S3"], "SOLD");
    eq([h.kind, h.status, h.holdId], ["REMOVED", "HELD", d.held!.holds["S3/ล่าง"]], "HELD");
    eq([a.kind, a.status, a.allotmentId], ["REMOVED", "ALLOTTED", d.allot!.allots.a], "ALLOTTED");
    for (const [n, dep] of [["FREE", d.free!], ["BLOCKED", d.blocked!]] as const) eq([entryOf(rep, dep.id).action, affOf(rep, dep.id).length], ["REPOINT", 0], n);
    for (const dep of [d.sold!, d.held!, d.allot!]) eq(entryOf(rep, dep.id).action, "PIN", "รอบกระทบ ⇒ action PIN (ต้องตรึง)");
  });
  await st2("I-2", "STRUCT_CHANGED: changed[] ครบคอลัมน์ — bedKind (S1/บน · D2/1) · sellPerBerth (D3/1) · cabinTypeId (X1/ล่าง) · bedType (S2/ล่าง HELD) · sellable (D1/2 ALLOTTED) · ทุกตัว kind STRUCT_CHANGED · รอบที่มีแต่แถว FREE/BLOCKED บนเตียง STRUCT ⇒ ไม่กระทบ", async () => {
    const rep = await iRep(); const d = await iDeps(); const dep = d.struct!;
    const ch = (p: string) => { const a = affOf(rep, dep.id).find((x) => x.tripUnitId === dep.units[p]) ?? {}; return [String(a.kind), strs(a.changed).filter((c) => c !== "cabinBerths").sort()]; };
    eq([ch("S1/บน"), ch("D2/1"), ch("D3/1"), ch("X1/ล่าง"), ch("S2/ล่าง"), ch("D1/2")],
      [["STRUCT_CHANGED", ["bedKind"]], ["STRUCT_CHANGED", ["bedKind"]], ["STRUCT_CHANGED", ["sellPerBerth"]], ["STRUCT_CHANGED", ["cabinTypeId"]], ["STRUCT_CHANGED", ["bedType"]], ["STRUCT_CHANGED", ["sellable"]]], "changed");
    eq([entryOf(rep, d.structFree!.id).action, affOf(rep, d.structFree!.id).length], ["REPOINT", 0], "FREE/BLOCKED บนเตียง STRUCT");
  });
  await st2("I-3", "MJ-1 ระดับเคบิน: เพิ่มเตียงในเคบินขายเหมา (D1 SOLD 2) · ลบเตียง FREE ข้าง S1/ล่าง ที่ SOLD · เคบิน ALLOTTED (S2) ได้เตียงเพิ่ม ⇒ ทุกแถวไม่ว่างของเคบินนั้นอยู่ใน affected และ changed มี \"cabinBerths\" · เคบินไม่เปลี่ยน (D3 SOLD) ไม่อยู่ · เปลี่ยนรหัสเคบินที่มีคนจอง (D2→D2B) ⇒ warnings CABIN_CODE_CHANGED ไม่ใช่ affected", async () => {
    needSetup();
    const v = await mkVes("I3", { muts: [add("D1", "x", "EXTRA"), rm("S1/บน"), add("S2", "x", "EXTRA"), setC("D2", { code: "D2B" })] });
    const d = await mkDep(v, { date: "2027-05-10", st: { "D1/1": "SOLD:d1", "D1/2": "SOLD:d1", "S1/ล่าง": "SOLD", "S2/ล่าง": "ALLOTTED", "S2/บน": "ALLOTTED", "D2/1": "SOLD:d2", "D2/2": "SOLD:d2", "D3/1": "SOLD" } });
    const rep = repOf(okR(await preview(v2of(v).versionId), "previewImpact"));
    eq(affIds(rep, d.id), sorted(["D1/1", "D1/2", "S1/ล่าง", "S2/ล่าง", "S2/บน"].map((p) => d.units[p] ?? "")), "affected");
    eq(affOf(rep, d.id).filter((a) => !strs(a.changed).includes("cabinBerths")).map((a) => a.tripUnitId), [], "changed ไม่มี cabinBerths");
    ok(asArr(rep.warnings).some((w) => w.code === "CABIN_CODE_CHANGED"), `warnings ไม่มี CABIN_CODE_CHANGED: ${fmt(rep.warnings)}`);
  });
  const IC: Record<string, Dep> = {};
  const IC_NOW = new Date("2027-05-01T05:00:00Z");
  await st2("I-4", "MJ-2 (now 2027-05-01 12:00 BKK · eff 2027-05-01): รอบ OPEN และ CLOSED (ปิดรับ) อนาคตอยู่ใน departures · ไม่อยู่: เริ่มแล้ว (05-01 08:00) · CANCELLED · ปิดทริปแล้ว (TripDepartureClose) · deckPlanVersionId null · ก่อนวันเริ่มใช้ (เริ่มไปแล้วตาม now ⇒ before.departures 0)", async () => {
    needSetup();
    const v = await mkVes("IC", { muts: [rm("S3/ล่าง")] });
    IC.open = await mkDep(v, { date: "2027-05-10", st: { "S3/ล่าง": "SOLD" } });
    IC.closed = await mkDep(v, { date: "2027-05-12", status: "CLOSED", st: { "S3/ล่าง": "SOLD" } });
    IC.cancel = await mkDep(v, { date: "2027-05-14", status: "CANCELLED" });
    IC.trip = await mkDep(v, { date: "2027-05-16", status: "CLOSED" });
    await insertRow(pool, "TripDepartureClose", { id: rid("dcl"), tenantId: v.t, unitId: v.u, departureId: IC.trip.id, closedAt: nowD(), closedByKind: "STAFF", planHash: `qc${hex(4)}`, noShowFixUntil: new Date("2027-06-01T00:00:00Z") });
    IC.started = await mkDep(v, { date: "2027-05-01", startsAt: new Date("2027-05-01T01:00:00Z") });
    IC.before = await mkDep(v, { date: "2027-04-20" });
    const nul = rid("dep"); await insertRow(pool, "TripDeparture", { id: nul, tenantId: v.t, unitId: v.u, productId: rid("prd"), localDate: "2027-05-18", startsAt: new Date("2027-05-18T01:00:00Z"), endsAt: new Date("2027-05-20T01:00:00Z"), status: "OPEN", capacity: 10, vesselId: v.vessel, updatedAt: nowD() });
    const rep = repOf(okR(await preview(v2of(v).versionId, EFF, OA(), { now: IC_NOW }), "previewImpact"));
    eq(sorted(depsOf(rep).map((x) => String(x.departureId))), sorted([IC.open.id, IC.closed.id]), "departures");
    eq(entryOf(rep, IC.closed.id).action, "PIN", "CLOSED กระทบ ⇒ PIN");
    eq(R(rep.before).departures, 0, "before.departures (รอบ 04-20 เริ่มแล้ว · ไม่นับ)");
  });
  await st2("I-5", "สรุป before/after แบบข้อความ 09:13: 14 รอบก่อน 1 พ.ค. รวม 31 การจอง · 9 รอบตั้งแต่ 1 พ.ค. ไม่มีการจอง ⇒ before {14, 31} · after {9, 0} · fromVersionIds มี v1 · toVersionId = ร่าง · effectiveFrom ตรง", async () => {
    needSetup();
    const v = await mkVes("I5", { muts: [add("X1", "x", "EXTRA", false)] });
    const paths = ["D1/1", "D2/1", "D3/1", "S1/ล่าง"];
    for (let i = 0; i < 14; i++) { const n = i < 3 ? 3 : 2; const st: Record<string, string> = {}; for (let k = 0; k < n; k++) st[paths[k] ?? ""] = "SOLD"; await mkDep(v, { date: `2027-03-${pad(i + 1, 2)}`, st }); }
    for (let i = 0; i < 9; i++) await mkDep(v, { date: `2027-05-${pad(i + 2, 2)}` });
    const rep = repOf(okR(await preview(v2of(v).versionId), "previewImpact"));
    eq([R(rep.before).departures, R(rep.before).bookings, R(rep.after).departures, R(rep.after).bookings], [14, 31, 9, 0], "before/after");
    eq([strs(rep.fromVersionIds).includes(v.v1.versionId), rep.toVersionId, rep.effectiveFrom], [true, v2of(v).versionId, EFF], "หัวรายงาน");
  });
  await st2("I-6", "previewImpact อ่านไม่ล็อก ไม่เขียน: อีกการเชื่อมต่อถือ TripDeparture + TripUnit ของรอบ FOR UPDATE ⇒ preview จบใน 5 วิ · ลายนิ้วมือรอบ/แถวเตียง/เวอร์ชันไม่เปลี่ยน", async () => {
    const v = needIV(); const d = await iDeps(); const ids = Object.values(d).map((x) => x.id);
    const fp0 = await fpDeps(ids), ver0 = fmt(await verRow(v2of(v).versionId));
    const a = await newClient();
    try {
      await a.query("BEGIN"); await a.query(`SELECT id FROM "TripDeparture" WHERE id = ANY($1::text[]) ORDER BY id FOR UPDATE`, [ids]); await a.query(`SELECT id FROM "TripUnit" WHERE "departureId" = ANY($1::text[]) ORDER BY "departureId", "sortKey", id FOR UPDATE`, [ids]);
      okR(await withTimeout(preview(v2of(v).versionId), 5000, "previewImpact ขณะรอบถูกล็อก"), "preview");
    } finally { await a.query("ROLLBACK").catch(() => undefined); await a.end().catch(() => undefined); }
    eq([await fpDeps(ids), fmt(await verRow(v2of(v).versionId))], [fp0, ver0], "ไม่เขียน");
  });
  await st2("I-7", "impactToken: sha256 hex · สถานะเดิม ⇒ token เดิม · แถว FREE บนเตียง REMOVED กลายเป็น HELD ⇒ token เปลี่ยน · คืนค่า ⇒ token กลับเป็นค่าเดิม", async () => {
    const v = needIV(); const d = await iDeps(); const vid = v2of(v).versionId;
    const t1 = await tokenOf(vid), t2 = await tokenOf(vid);
    const u = d.free!.units["S3/ล่าง"] ?? "";
    await pool.query(`UPDATE "TripUnit" SET status = 'HELD' WHERE id = $1`, [u]); await pool.query(`UPDATE "TripDeparture" SET held = held + 1 WHERE id = $1`, [d.free!.id]);
    const t3 = await tokenOf(vid);
    await pool.query(`UPDATE "TripUnit" SET status = 'FREE' WHERE id = $1`, [u]); await pool.query(`UPDATE "TripDeparture" SET held = held - 1 WHERE id = $1`, [d.free!.id]);
    const t4 = await tokenOf(vid);
    eq([t1 === t2, t1 !== t3, t4 === t1], [true, true, true], "token");
  });
  await st2("I-8", "ด่าน previewImpact: zod strict (คีย์เกิน ⇒ INVALID_INPUT) · วันผิดรูป ⇒ INVALID_INPUT · เวอร์ชันที่เผยแพร่แล้ว ⇒ NOT_DRAFT (OC-1) · id เวอร์ชันไม่มี ⇒ NOT_FOUND", async () => {
    const v = needIV();
    failR(await dpl("previewImpact", OA(), { unitId: uA, versionId: v2of(v).versionId, effectiveFrom: EFF, x: 1 }), "INVALID_INPUT", "คีย์เกิน");
    failR(await preview(v2of(v).versionId, "2027-02-30"), "INVALID_INPUT", "วันผิด");
    failR(await preview(v.v1.versionId), "NOT_DRAFT", "เผยแพร่แล้ว");
    failR(await preview(rid("ver")), "NOT_FOUND", "ไม่มี");
  });
  groupLine("I");

  // ═══════════════ R ย้ายรอบ (§4.3 ทุกแถว) ═══════════════
  section("R", "ย้ายรอบ: UNCHANGED (ทุกสถานะ · id เดิม) · STRUCT FREE/BLOCKED · REMOVED ว่าง ⇒ DELETE · ADDED ⇒ INSERT · capacity + FULL↔OPEN · audit/outbox · replay");
  let RV: Ves | null = null; let RD: Dep | null = null; let RPUB: Rec | null = null; let RBEFORE = new Map<string, URowDb>(); let RSNAP: Snap | null = null; let RDEP0: Rec = {};
  let RD2: Dep | null = null;
  await st2("R-1", "เผยแพร่ที่มีรอบให้ย้าย (ไม่กระทบ): ok · repointed = รอบนั้น (+ รอบว่าง) · pinned [] · ไม่มีฟิลด์ deferred · รอบชี้ v2 · TripDeparture.version +1 · ข้อคงที่ §4 ทุกรอบ", async () => {
    needSetup();
    RV = await mkVes("RV", { muts: [rm("S3/บน"), setB("X1/บน", { sellable: true }), setB("S2/บน", { sellable: false }), add("D3", "x", "EXTRA"), add("S1", "x2", "EXTRA", false)] });
    RD = await mkDep(RV, { date: "2027-05-10", st: { "D1/1": "SOLD:b", "D1/2": "SOLD:b", "D2/1": "HELD", "D2/2": "ALLOTTED" } });
    RD2 = await mkDep(RV, { date: "2027-05-11" });
    RBEFORE = await unitsByKey(RD.id); RSNAP = await snapOf([RD.id, RD2.id]); RDEP0 = await depRow(RD.id);
    RPUB = okR(await publish(v2of(RV).versionId, { token: await tokenOf(v2of(RV).versionId) }), "publish");
    eq([sorted(strs(RPUB.repointed)), strs(RPUB.pinned), "deferred" in RPUB], [sorted([RD.id, RD2.id]), [], false], "ผล");
    eq(Object.values(await dpvOf([RD.id, RD2.id])), [v2of(RV).versionId, v2of(RV).versionId], "ชี้ v2");
    eq(Number((await depRow(RD.id)).version), Number(RDEP0.version) + 1, "version รอบ");
    await invOk([RD.id, RD2.id], RSNAP);
  });
  await st2("R-2", "UNCHANGED ทุกสถานะ (SOLD D1 · HELD D2/1 · ALLOTTED D2/2 · FREE): id เดิม · สถานะ/holdId/bookingItemId/allotmentId เดิม · berthId/cabinId = เตียงของ v2 ที่ berthKey เดียวกัน · sortKey = VesselBerth.sortKey ของ v2 · version +1", async () => {
    if (!RV || !RD || !RPUB) throw new AssertFail("R-1 ไม่สำเร็จ");
    const after = await unitsByKey(RD.id); const p2 = v2of(RV);
    const bad: string[] = [];
    for (const path of ["D1/1", "D1/2", "D2/1", "D2/2", "S1/ล่าง", "D3/1"]) {
      const k = RV.v1.b[path]?.berthKey ?? ""; const a = RBEFORE.get(k), b = after.get(k), nb2 = p2.b[path];
      if (!a || !b || !nb2) { bad.push(`${path}: หาย`); continue; }
      if (a.id !== b.id || a.status !== b.status || a.holdId !== b.holdId || a.bookingItemId !== b.bookingItemId || a.allotmentId !== b.allotmentId) bad.push(`${path}: แถว/สถานะเปลี่ยน`);
      if (b.berthId !== nb2.id || b.cabinId !== nb2.cabinId || b.sortKey !== nb2.sortKey) bad.push(`${path}: ไม่ชี้เตียง v2`);
      if (b.version !== a.version + 1) bad.push(`${path}: version ${a.version}→${b.version}`);
    }
    eq(bad, [], "UNCHANGED");
  });
  await st2("R-3", "STRUCT FREE sellable จริง→เท็จ (S2/บน) ⇒ BLOCKED · STRUCT BLOCKED เท็จ→จริง (X1/บน) ⇒ FREE (MN-5) · REMOVED FREE (S3/บน) ⇒ DELETE · ADDED sellable (D3/x) ⇒ FREE แถวใหม่ · ADDED ไม่ขาย (S1/x2) ⇒ BLOCKED แถวใหม่ (sortKey ของ v2)", async () => {
    if (!RV || !RD || !RPUB) throw new AssertFail("R-1 ไม่สำเร็จ");
    const after = await unitsByKey(RD.id); const p2 = v2of(RV);
    const st = (path: string, p: P) => after.get(p.b[path]?.berthKey ?? "")?.status ?? "ไม่มี";
    eq([st("S2/บน", RV.v1), st("X1/บน", RV.v1), st("S3/บน", RV.v1), st("D3/x", p2), st("S1/x2", p2)], ["BLOCKED", "FREE", "ไม่มี", "FREE", "BLOCKED"], "สถานะ");
    eq(await n1(`SELECT count(*)::int AS n FROM "TripUnit" WHERE id = $1`, [RBEFORE.get(RV.v1.b["S3/บน"]?.berthKey ?? "")?.id ?? ""]), 0, "แถว REMOVED ถูกลบ");
    eq(after.get(p2.b["D3/x"]?.berthKey ?? "")?.sortKey, p2.b["D3/x"]?.sortKey, "sortKey แถวใหม่");
    eq((await q(`SELECT 1 FROM "TripUnit" WHERE "departureId" = $1`, [RD.id])).length, 15, "จำนวนแถว (14 − 1 + 2)");
  });
  await st2("R-4", "capacity = แถวไม่ BLOCKED (13) · sold/held/reserved เดิม · รอบว่าง RD2 ก็ถูกย้ายครบแบบเดียวกัน", async () => {
    if (!RV || !RD || !RD2 || !RPUB) throw new AssertFail("R-1 ไม่สำเร็จ");
    const r = await depRow(RD.id), r2 = await depRow(RD2.id);
    eq([r.capacity, r.sold, r.held, r.reserved, r2.capacity], [13, 2, 1, 1, 13], "ตัวนับ");
  });
  await st2("R-5", "audit trips.deckplan.repoint ต่อรอบที่ย้าย (targetId = รอบ หรือ after มี id) · audit trips.deckplan.publish 1 · outbox trips.deckplan.published 1 ตัว payload ⊆ {vesselId versionId effectiveFrom unitId} (MN-15)", async () => {
    if (!RV || !RD || !RD2 || !RPUB) throw new AssertFail("R-1 ไม่สำเร็จ");
    const au = await audits(RV.t, "trips.deckplan.repoint");
    const hit = (id: string) => au.some((a) => a.targetId === id || JSON.stringify(a.after ?? "").includes(id));
    eq([hit(RD.id), hit(RD2.id)], [true, true], "audit repoint");
    const ob = await q<{ payload: Rec }>(`SELECT payload FROM "OutboxEvent" WHERE type = 'trips.deckplan.published' AND payload->>'versionId' = $1`, [v2of(RV).versionId]);
    eq(ob.length, 1, "outbox");
    eq(Object.keys(R(ob[0]?.payload)).filter((k) => !["vesselId", "versionId", "effectiveFrom", "unitId"].includes(k)), [], "payload เกิน");
  });
  await st2("R-6", "เผยแพร่ซ้ำด้วยคีย์เดิม (เน็ตหลุด) ⇒ replayed:true ไม่ย้ายซ้ำ (TripDeparture.version ไม่เพิ่ม · แถวเตียงไม่เปลี่ยน)", async () => {
    if (!RV || !RD || !RPUB) throw new AssertFail("R-1 ไม่สำเร็จ");
    const key = idem(); const v = await mkVes("R6", { spec: SM(["S1"]), muts: [add("S1", "x", "EXTRA")] }); const d = await mkDep(v, { date: "2027-05-10" });
    const body = { unitId: uA, versionId: v2of(v).versionId, expectedRevision: await revOf(v2of(v).versionId), idempotencyKey: key, effectiveFrom: EFF, pin: [] };
    okR(await dpl("publishVersion", OA(), body), "ครั้งแรก");
    const fp = await fpDeps([d.id]);
    const r2 = okR(await dpl("publishVersion", OA(), body), "ครั้งที่สอง");
    eq([r2.replayed, await fpDeps([d.id])], [true, fp], "replay");
  });
  await st2("R-7", "สถานะ FULL ↔ OPEN (MN-4 · ตัวช่วยเดิม setFull:true): รอบ FULL (ขาย 4/4) + v2 เพิ่มเคบิน ⇒ capacity 6 OPEN + outbox trips.departure.status_changed (payload.departureId · รูปเดิม emitDeparture) · รอบ OPEN (ขาย 4 · ว่าง 1) + v2 ลบเคบินว่าง ⇒ capacity 4 FULL", async () => {
    needSetup();
    const a = await mkVes("R7A", { spec: SM(["S1", "S2"]), muts: [{ op: "addCabin", code: "S3", berths: BUNK }] });
    const da = await mkDep(a, { date: "2027-05-10", status: "FULL", st: { "S1/ล่าง": "SOLD:x", "S1/บน": "SOLD:x", "S2/ล่าง": "SOLD:y", "S2/บน": "SOLD:y" } });
    const b = await mkVes("R7B", { spec: [...SM(["S1", "S2"]), cS("S4", [["ล่าง", "BUNK_LOWER"]])], muts: [{ op: "rmCabin", code: "S4" }] });
    const db = await mkDep(b, { date: "2027-05-10", st: { "S1/ล่าง": "SOLD:x", "S1/บน": "SOLD:x", "S2/ล่าง": "SOLD:y", "S2/บน": "SOLD:y" } });
    okR(await publish(v2of(a).versionId), "publish A"); okR(await publish(v2of(b).versionId), "publish B");
    const ra = await depRow(da.id), rb = await depRow(db.id);
    eq([ra.capacity, ra.status, rb.capacity, rb.status], [6, "OPEN", 4, "FULL"], "capacity/สถานะ");
    ok((await q(`SELECT 1 FROM "OutboxEvent" WHERE type = 'trips.departure.status_changed' AND payload->>'departureId' = ANY($1::text[])`, [[da.id, db.id]])).length >= 2, "ไม่มี status_changed");
    await invOk([da.id, db.id]);
  });
  await st2("R-8", "repointDepartures รันซ้ำได้: รอบที่ชี้ถูกแล้ว ⇒ repointed [] · ไม่แตะ (TripDeparture.version/แถวเตียงไม่เปลี่ยน)", async () => {
    if (!RV || !RD || !RD2) throw new AssertFail("R-1 ไม่สำเร็จ");
    const fp = await fpDeps([RD.id, RD2.id]);
    const r = okR(await repoint(RV.vessel), "repoint");
    eq([strs(r.repointed), await fpDeps([RD.id, RD2.id])], [[], fp], "ไม่แตะ");
  });
  await st2("R-9", "รอบค้าง (v2 เผยแพร่ตรงฐานโดยไม่ย้าย = แบบ L1.3 สร้างรอบก่อน) ⇒ repointDepartures() ย้ายเฉพาะรอบ localDate ≥ eff ไป E(localDate) · รอบก่อน eff คงที่ v1 · ข้อคงที่", async () => {
    needSetup();
    const v = await mkVes("R9", { muts: [add("X1", "x", "EXTRA")], pub2: true });
    const before = await mkDep(v, { date: "2027-04-20", st: { "D1/1": "SOLD" } }), after = await mkDep(v, { date: "2027-05-20", st: { "D1/1": "SOLD" } });
    const snap = await snapOf([before.id, after.id]);
    const r = okR(await repoint(v.vessel), "repoint");
    eq([strs(r.repointed), await dpvOf([before.id, after.id])], [[after.id], { [before.id]: v.v1.versionId, [after.id]: v2of(v).versionId }], "ผล");
    await invOk([before.id, after.id], snap);
  });
  await st2("R-10", "r2 กติกา BLOCKED ตอนย้าย (wo-notes ข้อ 6): X1/บน BLOCKED (เตียงเดิมขายไม่ได้ → ขายได้) ⇒ FREE · S1/ล่าง ร้านปิดเอง (เตียงเดิมขายได้ · STRUCT bedKind) ⇒ คง BLOCKED + impactReport.warnings BLOCKED_KEPT · D1/1 ร้านปิดเอง (UNCHANGED) ⇒ คง BLOCKED · capacity ตาม · ข้อคงที่", async () => {
    needSetup();
    const v = await mkVes("R10", { muts: [setB("X1/บน", { sellable: true }), setB("S1/ล่าง", { bedKind: "BUNK_UPPER" })] });
    const d = await mkDep(v, { date: "2027-05-10", st: { "S1/ล่าง": "BLOCKED", "D1/1": "BLOCKED" } });
    okR(await publish(v2of(v).versionId), "publish");
    const u = await unitsByKey(d.id); const k = (p: string) => v.v1.b[p]?.berthKey ?? "";
    eq([u.get(k("X1/บน"))?.status, u.get(k("S1/ล่าง"))?.status, u.get(k("D1/1"))?.status, Number((await depRow(d.id)).capacity)], ["FREE", "BLOCKED", "BLOCKED", 12], "สถานะ/capacity (14 − 2 ร้านปิด)");
    ok(JSON.stringify(R((await verRow(v2of(v).versionId)).rep).warnings ?? []).includes("BLOCKED_KEPT"), "ไม่มีคำเตือน BLOCKED_KEPT");
    await invOk([d.id]);
  });
  groupLine("R");

  // ═══════════════ P ตรึง (B-1) · IMPACT_* · เกิน 300 ═══════════════
  section("P", "ตรึง = ปิดขายเตียงกระทบ (B-1) · IMPACT_UNRESOLVED · IMPACT_CHANGED · pin/token (MN-6) · เกิน 300 (ข้อ 3.7) · REPOINT_TOO_MANY");
  let PV: Ves | null = null; const PD: Record<string, Dep> = {}; let PERR = "";
  try { if (DBOK && !setupErr) PV = await mkVes("PV", { muts: [rm("S3/ล่าง")] }); } catch (e) { PERR = errMsg(e); }
  const needPV = async () => {
    needSetup(); if (!PV) throw new AssertFail(`ฟิกซ์เจอร์ PV: ${PERR}`);
    if (!PD.imp) { PD.imp = await mkDep(PV, { date: "2027-05-10", st: { "S3/ล่าง": "SOLD", "D1/1": "SOLD:o" } }); PD.ok1 = await mkDep(PV, { date: "2027-05-12" }); PD.ok2 = await mkDep(PV, { date: "2027-05-14" }); }
    return { v: PV, d: PD };
  };
  const pAll = () => [PD.imp?.id ?? "", PD.ok1?.id ?? "", PD.ok2?.id ?? ""];
  await st2("P-1", "รอบกระทบไม่อยู่ใน pin ⇒ IMPACT_UNRESOLVED details.report (มีรอบกระทบ action PIN) · ไม่เขียนอะไร (เวอร์ชันยังร่าง · รอบ/แถวเตียงเดิม)", async () => {
    const { v, d } = await needPV(); const fp = await fpDeps(pAll());
    const r = failR(await publish(v2of(v).versionId, { token: await tokenOf(v2of(v).versionId) }), "IMPACT_UNRESOLVED", "ไม่ตรึง");
    eq(entryOf(repOf(r), d.imp!.id).action, "PIN", "report");
    eq([(await verRow(v2of(v).versionId)).status, await fpDeps(pAll())], ["DRAFT", fp], "ไม่เขียน");
  });
  await st2("P-2", "IMPACT_CHANGED: token จาก preview → มีคนถือเตียง REMOVED ของรอบอื่น (ok1) → เผยแพร่ด้วย token เก่า + pin [imp] ⇒ IMPACT_CHANGED details.report (เห็น ok1 กระทบ) · ไม่เขียน · คืนค่าแล้ว token ใหม่", async () => {
    const { v, d } = await needPV(); const vid = v2of(v).versionId; const tok = await tokenOf(vid);
    eq(await standInHold(d.ok1!.id, v.v1.b["S3/ล่าง"]?.berthKey ?? ""), "OK", "STAND-IN ถือ");
    const fp = await fpDeps(pAll());
    const r = failR(await publish(vid, { pin: [d.imp!.id], token: tok }), "IMPACT_CHANGED", "token เก่า");
    eq([entryOf(repOf(r), d.ok1!.id).action, await fpDeps(pAll()), (await verRow(vid)).status], ["PIN", fp, "DRAFT"], "report/ไม่เขียน");
    eq(await standInSweep(d.ok1!.id), "OK", "STAND-IN กวาดคืน");
  });
  await st2("P-3", "MN-6: pin ไม่ว่างแต่ไม่ส่ง impactToken ⇒ INVALID_INPUT · pin รอบของเรือลำอื่น ⇒ INVALID_INPUT · pin รอบก่อนวันเริ่มใช้ ⇒ INVALID_INPUT · ไม่เขียน", async () => {
    const { v, d } = await needPV(); const vid = v2of(v).versionId; const tok = await tokenOf(vid);
    const other = await mkDep(fx0(), { date: "2027-05-10", ctl: true }); const early = await mkDep(v, { date: "2027-04-10" });
    failR(await publish(vid, { pin: [d.imp!.id] }), "INVALID_INPUT", "ไม่มี token");
    failR(await publish(vid, { pin: [d.imp!.id, other.id], token: tok }), "INVALID_INPUT", "รอบลำอื่น");
    failR(await publish(vid, { pin: [d.imp!.id, early.id], token: await tokenOf(vid) }), "INVALID_INPUT", "รอบก่อน eff");
    eq((await verRow(vid)).status, "DRAFT", "ยังร่าง");
  });
  let PPUB: Rec | null = null; let PSNAP: Snap | null = null; let PCAP0 = 0;
  await st2("P-4", "B-1 ตรึง imp: เผยแพร่ ok · imp ยังชี้ v1 · แถว FREE ของเคบินกระทบ (S3/บน) ⇒ BLOCKED · SOLD (S3/ล่าง · D1/1) ไม่ถูกแตะ · capacity −1 · impactReport (แช่แข็ง) departures[imp] action PIN + blockedUnitIds = [S3/บน] · ok1/ok2 ย้าย (S3/ล่าง FREE ⇒ DELETE) · pinned [imp] · ข้อคงที่", async () => {
    const { v, d } = await needPV(); const vid = v2of(v).versionId;
    PSNAP = await snapOf(pAll()); PCAP0 = Number((await depRow(d.imp!.id)).capacity);
    const before = await unitsByKey(d.imp!.id);
    PPUB = okR(await publish(vid, { pin: [d.imp!.id], token: await tokenOf(vid) }), "publish");
    eq([strs(PPUB.pinned), sorted(strs(PPUB.repointed))], [[d.imp!.id], sorted([d.ok1!.id, d.ok2!.id])], "ผล");
    const after = await unitsByKey(d.imp!.id); const k = (p: string) => v.v1.b[p]?.berthKey ?? "";
    eq([(await depRow(d.imp!.id)).v, after.get(k("S3/บน"))?.status, after.get(k("S3/ล่าง"))?.status, after.get(k("D1/1"))?.status, Number((await depRow(d.imp!.id)).capacity)], [v.v1.versionId, "BLOCKED", "SOLD", "SOLD", PCAP0 - 1], "รอบตรึง");
    eq([after.get(k("S3/ล่าง"))?.version, after.get(k("D1/1"))?.version], [before.get(k("S3/ล่าง"))?.version, before.get(k("D1/1"))?.version], "แถวที่มีคนไม่ถูกแตะ");
    const e = entryOf(R((await verRow(vid)).rep), d.imp!.id);
    eq([e.action, strs(e.blockedUnitIds)], ["PIN", [d.imp!.units["S3/บน"] ?? ""]], "impactReport");
    eq(await n1(`SELECT count(*)::int AS n FROM "TripUnit" WHERE id = ANY($1::text[])`, [[d.ok1!.units["S3/ล่าง"], d.ok2!.units["S3/ล่าง"]]]), 0, "REMOVED ของรอบที่ย้ายถูกลบ");
    await invOk(pAll(), PSNAP);
  });
  await st2("P-5", "รอบตรึงขายเตียงที่ปิดไม่ได้: STAND-IN ถือ S3/บน ⇒ BERTH_TAKEN · ตัวควบคุม: ถือ D2/1 (ไม่กระทบ) ⇒ OK · ข้อคงที่", async () => {
    const { v, d } = await needPV(); if (!PPUB) throw new AssertFail("P-4 ไม่สำเร็จ");
    eq([await standInHold(d.imp!.id, v.v1.b["S3/บน"]?.berthKey ?? ""), await standInHold(d.imp!.id, v.v1.b["D2/1"]?.berthKey ?? "")], ["BERTH_TAKEN", "OK"], "ผล");
    await invOk([d.imp!.id]);
  });
  await st2("P-6", "repointDepartures() (ไม่ระบุ id) ขณะ imp ยังกระทบ+ตรึง ⇒ ไม่แตะ imp · ระบุ [imp] ⇒ skipped {imp, IMPACT} ไม่แตะ", async () => {
    const { v, d } = await needPV(); if (!PPUB) throw new AssertFail("P-4 ไม่สำเร็จ");
    const fp = await fpDeps([d.imp!.id]);
    const r1 = okR(await repoint(v.vessel), "ไม่ระบุ");
    ok(!strs(r1.repointed).includes(d.imp!.id), "ย้ายรอบตรึง");
    eq(r1.remaining, 0, "remaining (รอบตรึงไม่นับเป็นค้างที่ต้องทำ)");
    const r2 = okR(await repoint(v.vessel, [d.imp!.id]), "ระบุ");
    eq([strs(r2.repointed), asArr(r2.skipped).map((s) => [s.departureId, s.reason]), await fpDeps([d.imp!.id])], [[], [[d.imp!.id, "IMPACT"]], fp], "ผล");
  });
  await st2("P-7", "แขกถูกย้ายออก (ฟิกซ์เจอร์แทน L1.7) ⇒ repointDepartures([imp]) ย้ายได้: S3/ล่าง (REMOVED) ⇒ DELETE · S3/บน ที่ B-1 ปิดไว้ (ยังอยู่ใน v2 · ขายได้) ⇒ FREE · capacity = ไม่ BLOCKED · รันซ้ำ ⇒ repointed [] · ข้อคงที่", async () => {
    const { v, d } = await needPV(); if (!PPUB) throw new AssertFail("P-4 ไม่สำเร็จ");
    await unsell(d.imp!.id, d.imp!.units["S3/ล่าง"] ?? ""); const snap = await snapOf([d.imp!.id]);
    const r = okR(await repoint(v.vessel, [d.imp!.id]), "repoint");
    eq(strs(r.repointed), [d.imp!.id], "repointed");
    const after = await unitsByKey(d.imp!.id);
    eq([(await depRow(d.imp!.id)).v, after.has(v.v1.b["S3/ล่าง"]?.berthKey ?? ""), after.get(v.v1.b["S3/บน"]?.berthKey ?? "")?.status], [v2of(v).versionId, false, "FREE"], "หลังย้าย");
    await invOk([d.imp!.id], snap);
    eq(strs(okR(await repoint(v.vessel, [d.imp!.id]), "ซ้ำ").repointed), [], "รันซ้ำ");
  });
  await st2("P-8", "ตรึงรอบที่ไม่กระทบได้ (ร้านเลือก · MN-6): pin [ok] ⇒ ชี้ v1 ต่อ · แถว FREE ของเตียง REMOVED ⇒ BLOCKED (B-1) · action PIN reason SHOP", async () => {
    needSetup();
    const v = await mkVes("P8", { muts: [rm("S3/ล่าง")] }); const d = await mkDep(v, { date: "2027-05-10" });
    const r = okR(await publish(v2of(v).versionId, { pin: [d.id], token: await tokenOf(v2of(v).versionId) }), "publish");
    eq([strs(r.pinned), (await depRow(d.id)).v, (await unitsByKey(d.id)).get(v.v1.b["S3/ล่าง"]?.berthKey ?? "")?.status], [[d.id], v.v1.versionId, "BLOCKED"], "ผล");
    eq(entryOf(R((await verRow(v2of(v).versionId)).rep), d.id).reason, "SHOP", "reason");
    await invOk([d.id]);
  });
  let PDV: Ves | null = null; let PDIDS: string[] = [];
  await st2("P-9", "มติรอบ 4 ข้อ 1: รอบต้องย้าย 301 รอบ (> 300) ⇒ publishVersion ปฏิเสธทั้งคำขอ REPOINT_TOO_MANY details {total 301, max 300} · ข้อความไทยบอกให้เลือกวันเริ่มใช้ที่ช้ากว่า · เวอร์ชันยังร่าง · ทุกรอบ/แถวเตียงไม่เปลี่ยน · ไม่มี outbox/audit เผยแพร่", async () => {
    needSetup();
    const v = await mkVes("PD", { spec: SM(["S1", "S2"]), muts: [{ op: "rmCabin", code: "S2" }] }); PDV = v;
    const dates = Array.from({ length: 301 }, (_, i) => new Date(Date.UTC(2027, 4, 2) + Math.floor(i / 3) * 86_400_000).toISOString().slice(0, 10));
    PDIDS = await mkDepsBulk(v, dates);
    const vid = v2of(v).versionId; const fp = await fpDeps(PDIDS), v0 = fmt(await verRow(vid));
    const r = failR(await publish(vid, { token: await tokenOf(vid) }), "REPOINT_TOO_MANY", "301 รอบ");
    eq([R(r.details).total, R(r.details).max], [301, 300], "details");
    ok(/วันเริ่มใช้/.test(String(r.message ?? "")), `ข้อความไม่บอกทางออก (วันเริ่มใช้ที่ช้ากว่า): ${fmt(r.message)}`);
    eq([fmt(await verRow(vid)), await fpDeps(PDIDS)], [v0, fp], "ไม่เขียน");
    eq([(await q(`SELECT 1 FROM "OutboxEvent" WHERE type = 'trips.deckplan.published' AND payload->>'versionId' = $1`, [vid])).length, (await audits(v.t, "trips.deckplan.publish")).filter((x) => x.targetId === vid).length], [0, 0], "outbox/audit");
  });
  await st2("P-11", "r2: previewImpact เมื่อรอบต้องย้าย 301 รอบ ⇒ ok (ดูได้) + report.warnings REPOINT_TOO_MANY {total 301, max 300} · ไม่เขียน — ส่วน publish ปฏิเสธ (P-9)", async () => {
    if (!PDV || PDIDS.length !== 301) throw new AssertFail("P-9 ไม่สำเร็จ");
    const fp = await fpDeps(PDIDS);
    const rep = repOf(okR(await preview(v2of(PDV).versionId), "preview"));
    const w = asArr(rep.warnings).find((x) => x.code === "REPOINT_TOO_MANY") ?? {};
    eq([w.total ?? R(w.details).total, w.max ?? R(w.details).max, await fpDeps(PDIDS)], [301, 300, fp], "คำเตือน/ไม่เขียน");
  });
  await st2("P-10", "repointDepartures: ระบุ 301 id ⇒ REPOINT_TOO_MANY (ไม่แตะ) · v2 เผยแพร่ตรงฐาน (301 รอบค้าง) ⇒ ไม่ระบุ id ครั้งแรก repointed 300 แรกเรียง (localDate, id) · remaining 1 · ครั้งที่สอง repointed 1 · remaining 0 · แถว S2 ⇒ DELETE · capacity 2 · ข้อคงที่ทุกรอบ", async () => {
    if (!PDV || PDIDS.length !== 301) throw new AssertFail("P-9 ไม่สำเร็จ");
    const fp = await fpDeps(PDIDS);
    failR(await repoint(PDV.vessel, PDIDS), "REPOINT_TOO_MANY", "301 id");
    eq(await fpDeps(PDIDS), fp, "ไม่แตะ");
    await pool.query(pubSql(v2of(PDV).versionId, EFF));
    const order = (await q<{ id: string }>(`SELECT id FROM "TripDeparture" WHERE id = ANY($1::text[]) ORDER BY "localDate", id`, [PDIDS])).map((x) => x.id);
    const r1 = okR(await repoint(PDV.vessel), "ครั้งแรก");
    eq([sorted(strs(r1.repointed)), r1.remaining], [sorted(order.slice(0, 300)), 1], "ครั้งแรก");
    const r2 = okR(await repoint(PDV.vessel), "ครั้งที่สอง");
    eq([strs(r2.repointed), r2.remaining], [order.slice(300), 0], "ครั้งที่สอง");
    eq([...new Set(Object.values(await dpvOf(PDIDS)))], [v2of(PDV).versionId], "ทุกรอบชี้ v2");
    eq(await n1(`SELECT count(*)::int AS n FROM "TripDeparture" WHERE id = ANY($1::text[]) AND capacity <> 2`, [PDIDS]), 0, "capacity");
    await invOk(PDIDS);
  });
  groupLine("P");

  // ═══════════════ N ข้อคงที่เสีย (MJ-5) ═══════════════
  section("N", "รอบผิดข้อคงที่ = ผลกระทบเหตุ INTEGRITY · ไม่ abort ทั้งธุรกรรม · รอบชี้เวอร์ชันลำอื่น ⇒ skipped OTHER_VESSEL");
  let NV: Ves | null = null; const ND: Record<string, Dep> = {};
  await st2("N-1", "preview: รอบ sold ≠ count(SOLD) · รอบที่มีแถว berthId นอกเวอร์ชันที่ชี้ · รอบชี้เวอร์ชันของเรือลำอื่น ⇒ action PIN reason INTEGRITY · รอบปกติ ⇒ REPOINT", async () => {
    needSetup();
    const v = await mkVes("NV", { muts: [rm("S3/บน")] }); NV = v;
    ND.good = await mkDep(v, { date: "2027-05-10" }); ND.count = await mkDep(v, { date: "2027-05-11" }); ND.berth = await mkDep(v, { date: "2027-05-12" }); ND.other = await mkDep(v, { date: "2027-05-13" });
    await pool.query(`UPDATE "TripDeparture" SET sold = 1 WHERE id = $1`, [ND.count.id]);
    await pool.query(`UPDATE "TripUnit" SET "berthId" = $2 WHERE id = $1`, [ND.berth.units["D1/1"], v2of(v).b["D1/1"]?.id]);
    await pool.query(`UPDATE "TripDeparture" SET "deckPlanVersionId" = $2 WHERE id = $1`, [ND.other.id, fx0().v1.versionId]);
    const rep = repOf(okR(await preview(v2of(v).versionId), "previewImpact"));
    eq([ND.good, ND.count, ND.berth, ND.other].map((d) => [entryOf(rep, d.id).action, entryOf(rep, d.id).reason ?? null]), [["REPOINT", null], ["PIN", "INTEGRITY"], ["PIN", "INTEGRITY"], ["PIN", "INTEGRITY"]], "action/reason");
  });
  await st2("N-2", "เผยแพร่ไม่ตรึงรอบ INTEGRITY ⇒ IMPACT_UNRESOLVED · ตรึงทั้ง 3 ⇒ ok (ทั้งเรือไม่ติด) · รอบปกติย้าย · 3 รอบไม่ถูกแตะเลย (ไม่ปิดแถว) · impactReport: reason INTEGRITY · blockedUnitIds [] · warnings อ้างทั้ง 3 รอบ (มติรอบ 4 ข้อ 4)", async () => {
    if (!NV) throw new AssertFail("N-1 ไม่สำเร็จ"); const vid = v2of(NV).versionId; const bad3 = [ND.count!.id, ND.berth!.id, ND.other!.id];
    failR(await publish(vid, { token: await tokenOf(vid) }), "IMPACT_UNRESOLVED", "ไม่ตรึง");
    const fp = await fpDeps(bad3);
    const r = okR(await publish(vid, { pin: bad3, token: await tokenOf(vid) }), "ตรึง 3");
    eq([strs(r.repointed), await dpvOf(bad3), await fpDeps(bad3)], [[ND.good!.id], { [ND.count!.id]: NV.v1.versionId, [ND.berth!.id]: NV.v1.versionId, [ND.other!.id]: fx0().v1.versionId }, fp], "ผล (ไม่ปิดแถวใด)");
    const rep = R((await verRow(vid)).rep);
    eq(bad3.map((id) => [entryOf(rep, id).reason, strs(entryOf(rep, id).blockedUnitIds)]), bad3.map(() => ["INTEGRITY", []]), "มติรอบ 4 ข้อ 4: blockedUnitIds []");
    const ws = JSON.stringify(rep.warnings ?? []); eq(bad3.filter((id) => !ws.includes(id)), [], "warnings ระบุรอบ INTEGRITY");
    await invOk([ND.good!.id]);
  });
  await st2("N-3", "repointDepartures: [other] ⇒ skipped OTHER_VESSEL + มี audit ที่อ้างรอบนั้น · [count] ⇒ skipped INTEGRITY · ไม่แตะทั้งคู่", async () => {
    if (!NV) throw new AssertFail("N-1 ไม่สำเร็จ");
    const fp = await fpDeps([ND.other!.id, ND.count!.id]); const a0 = await n1(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND ("targetId" = $2 OR after::text LIKE '%' || $2 || '%')`, [tA, ND.other!.id]);
    const r = okR(await repoint(NV.vessel, [ND.other!.id, ND.count!.id]), "repoint");
    eq(sorted(asArr(r.skipped).map((s) => `${String(s.departureId)}:${String(s.reason)}`)), sorted([`${ND.other!.id}:OTHER_VESSEL`, `${ND.count!.id}:INTEGRITY`]), "skipped");
    ok((await n1(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND ("targetId" = $2 OR after::text LIKE '%' || $2 || '%')`, [tA, ND.other!.id])) > a0, "ไม่มี audit OTHER_VESSEL");
    eq(await fpDeps([ND.other!.id, ND.count!.id]), fp, "ไม่แตะ");
  });
  groupLine("N");

  // ═══════════════ Z เลิกใช้ ═══════════════
  section("Z", "retireVersion: VERSION_STILL_CURRENT · RETIRE_BLOCKED · อู่เลื่อน (ย้ายกลับ · XH-5 · ออกเวอร์ชันใหม่) · เรียกซ้ำ (MJ-4) · เวอร์ชันเก่าไม่มีรอบ");
  let ZV: Ves | null = null; const ZD: Record<string, Dep> = {};
  await st2("Z-1", "VERSION_STILL_CURRENT: now 2027-02-01 ⇒ เลิกใช้ v1 (ผังของวันนี้) ⇒ ปฏิเสธ · now 2027-05-02 ⇒ เลิกใช้ v2 ⇒ ปฏิเสธ · ไม่เขียน", async () => {
    needSetup();
    const v = await mkVes("ZV", { muts: [{ op: "addCabin", code: "S9", berths: BUNK }], pub2: true }); ZV = v;
    ZD.may10 = await mkDep(v, { date: "2027-05-10", ver: v2of(v) }); ZD.may12 = await mkDep(v, { date: "2027-05-12", ver: v2of(v), st: { "S9/ล่าง": "SOLD" } }); ZD.apr = await mkDep(v, { date: "2027-04-20" });
    const v0 = fmt(await verRow(v.v1.versionId)), w0 = fmt(await verRow(v2of(v).versionId));
    failR(await retire(v.v1.versionId, OA(), { now: new Date("2027-02-01T05:00:00Z") }), "VERSION_STILL_CURRENT", "v1");
    failR(await retire(v2of(v).versionId, OA(), { now: new Date("2027-05-02T05:00:00Z") }), "VERSION_STILL_CURRENT", "v2");
    eq([fmt(await verRow(v.v1.versionId)), fmt(await verRow(v2of(v).versionId))], [v0, w0], "ไม่เขียน");
  });
  await st2("Z-2", "RETIRE_BLOCKED: รอบ 12 พ.ค. ขาย S9/ล่าง (มีเฉพาะ v2) ⇒ ย้ายกลับ v1 กระทบ ⇒ RETIRE_BLOCKED · v2 ยัง PUBLISHED · ทุกรอบไม่ถูกแตะ", async () => {
    if (!ZV) throw new AssertFail("Z-1 ไม่สำเร็จ"); const ids = Object.values(ZD).map((d) => d.id); const fp = await fpDeps(ids);
    failR(await retire(v2of(ZV).versionId), "RETIRE_BLOCKED", "มีผลกระทบ");
    eq([(await verRow(v2of(ZV).versionId)).status, await fpDeps(ids)], ["PUBLISHED", fp], "ไม่เขียน");
  });
  await st2("Z-3", "อู่เลื่อน: แขกถูกย้ายออก ⇒ retireVersion(v2) ok · repointedBack = [10 พ.ค. · 12 พ.ค.] ชี้ v1 · แถว S9 ⇒ DELETE · v2 RETIRED + retiredAt · รอบ เม.ย. ไม่ถูกแตะ · ข้อคงที่", async () => {
    if (!ZV) throw new AssertFail("Z-1 ไม่สำเร็จ");
    await unsell(ZD.may12!.id, ZD.may12!.units["S9/ล่าง"] ?? ""); const ids = [ZD.may10!.id, ZD.may12!.id]; const snap = await snapOf(ids); const fpA = await fpDeps([ZD.apr!.id]);
    const r = okR(await retire(v2of(ZV).versionId), "retire");
    eq([sorted(strs(r.repointedBack)), r.reopened], [sorted(ids), []], "repointedBack · reopened [] (ไม่มีรอบตรึง)");
    const vr = await verRow(v2of(ZV).versionId);
    eq([Object.values(await dpvOf(ids)), vr.status, vr.retiredAt !== null, await fpDeps([ZD.apr!.id])], [[ZV.v1.versionId, ZV.v1.versionId], "RETIRED", true, fpA], "ผล");
    eq(await n1(`SELECT count(*)::int AS n FROM "TripUnit" WHERE "departureId" = ANY($1::text[]) AND "cabinId" = $2`, [ids, v2of(ZV).cab.S9?.id]), 0, "แถว S9");
    await invOk([...ids, ZD.apr!.id], snap);
  });
  await st2("Z-4", "เรียกซ้ำบน RETIRED (คีย์ใหม่) ⇒ ok replayed:true · ไม่เขียน · revision/lastIdemKey ของเวอร์ชันไม่เปลี่ยน (MJ-4)", async () => {
    if (!ZV) throw new AssertFail("Z-1 ไม่สำเร็จ"); const v0 = fmt(await verRow(v2of(ZV).versionId));
    const r = okR(await retire(v2of(ZV).versionId), "ซ้ำ");
    eq([r.replayed, fmt(await verRow(v2of(ZV).versionId))], [true, v0], "replay");
  });
  await st2("Z-5", "หลังอู่เลื่อน: ร่าง v3 วันเริ่มใช้ 2027-06-01 (หลัง v1 · ไม่นับ v2 RETIRED · XH-3) ⇒ เผยแพร่ ok · รอบ มิ.ย. ย้ายไป v3 · รอบ พ.ค. คง v1", async () => {
    if (!ZV) throw new AssertFail("Z-1 ไม่สำเร็จ");
    const jun = await mkDep(ZV, { date: "2027-06-10" });
    const v3 = await mkDraft(ZV, ZV.v1.versionId, 3, "2027-06-01", [add("X1", "x", "EXTRA")]);
    const r = okR(await publish(v3.versionId, { eff: "2027-06-01" }), "publish v3");
    eq([strs(r.repointed), await dpvOf([jun.id, ZD.may10!.id])], [[jun.id], { [jun.id]: v3.versionId, [ZD.may10!.id]: ZV.v1.versionId }], "ผล");
  });
  await st2("Z-6", "เลิกใช้เวอร์ชันเก่าที่ถูกแทนแล้ว (now 2027-03-01 · v1 eff 01-01 · v2 eff 02-01 ⇒ E(วันนี้)=v2) ไม่มีรอบอนาคตชี้ v1 ⇒ ok repointedBack [] · v1 RETIRED", async () => {
    needSetup();
    const v = await mkVes("Z6", { spec: SM(["S1"]), muts: [add("S1", "x", "EXTRA")], eff2: "2027-02-01", pub2: true });
    const r = okR(await retire(v.v1.versionId, OA(), { now: new Date("2027-03-01T05:00:00Z") }), "retire v1");
    eq([strs(r.repointedBack), (await verRow(v.v1.versionId)).status], [[], "RETIRED"], "ผล");
  });
  await st2("Z-7", "เลิกใช้ร่าง ⇒ INVALID_INPUT|NOT_DRAFT ไม่เขียน · ด่าน zod strict ⇒ INVALID_INPUT", async () => {
    needSetup(); const v = await mkVes("Z7", { spec: SM(["S1"]), muts: [] }); const v0 = fmt(await verRow(v2of(v).versionId));
    failR(await retire(v2of(v).versionId), ["INVALID_INPUT", "NOT_DRAFT"], "เลิกใช้ร่าง (r2: รหัสต้องชัด · ผู้สร้างใช้ INVALID_INPUT)");
    failR(await dpl("retireVersion", OA(), { unitId: uA, versionId: v.v1.versionId, idempotencyKey: idem(), x: 1 }), "INVALID_INPUT", "คีย์เกิน");
    eq(fmt(await verRow(v2of(v).versionId)), v0, "ไม่เขียน");
  });
  await st2("Z-8", "มติรอบ 4 ข้อ 3: เผยแพร่ v2 ตรึงรอบ pin (ปิด S3/บน · S2/บน) → ภายหลัง S2/บน ไม่ว่างแล้ว (ฟิกซ์เจอร์: HELD + TripHold) → retireVersion(v2) ⇒ ok · reopened = [{pin, [S3/บน]}] · S3/บน FREE · capacity +1 · S2/บน คง HELD · รอบที่ย้ายไป v2 กลับ v1 · ข้อคงที่ทุกรอบ", async () => {
    needSetup();
    const v = await mkVes("Z8", { muts: [rm("S3/ล่าง"), rm("S2/ล่าง")] }); const vid = v2of(v).versionId;
    const pin = await mkDep(v, { date: "2027-05-10", st: { "S3/ล่าง": "SOLD", "S2/ล่าง": "SOLD" } }); const mv = await mkDep(v, { date: "2027-05-12" });
    okR(await publish(vid, { pin: [pin.id], token: await tokenOf(vid) }), "publish ตรึง");
    eq(sorted(strs(entryOf(R((await verRow(vid)).rep), pin.id).blockedUnitIds)), sorted([pin.units["S3/บน"] ?? "", pin.units["S2/บน"] ?? ""]), "ฟิกซ์เจอร์: blockedUnitIds");
    const s2 = pin.units["S2/บน"] ?? "", hid = rid("hd");
    await insertRow(pool, "TripHold", { id: hid, tenantId: v.t, unitId: v.u, departureId: pin.id, channel: "COUNTER", qtyPublic: 1, unitIds: [s2], purpose: "SHOP_CONFIRM", capKeyHash: "qc", requestHash: "qc", idempotencyKey: `qc-${hex(8)}`, status: "ACTIVE", expiresAt: new Date("2027-12-31T00:00:00Z"), updatedAt: nowD() });
    await pool.query(`UPDATE "TripUnit" SET status = 'HELD', "holdId" = $2 WHERE id = $1`, [s2, hid]); await pool.query(`UPDATE "TripDeparture" SET held = held + 1, capacity = capacity + 1 WHERE id = $1`, [pin.id]);
    await invOk([pin.id, mv.id], undefined, "ฟิกซ์เจอร์ก่อนเลิกใช้");
    const cap0 = Number((await depRow(pin.id)).capacity); const snap = await snapOf([pin.id, mv.id]);
    const r = okR(await retire(vid), "retire v2");
    eq([strs(r.repointedBack), asArr(r.reopened).map((x) => [x.departureId, strs(x.unitIds)])], [[mv.id], [[pin.id, [pin.units["S3/บน"] ?? ""]]]], "ผล");
    const u = await unitsByKey(pin.id); const k = (p: string) => v.v1.b[p]?.berthKey ?? "";
    eq([u.get(k("S3/บน"))?.status, u.get(k("S2/บน"))?.status, Number((await depRow(pin.id)).capacity), (await depRow(pin.id)).v, (await depRow(mv.id)).v], ["FREE", "HELD", cap0 + 1, v.v1.versionId, v.v1.versionId], "หลังเลิกใช้");
    await invOk([pin.id, mv.id], snap);
  });
  await st2("Z-9", "r3 MINOR-2 เปิดคืนเฉพาะรอบที่ยังอยู่ผังเดิม: W ตรึง D (ปิด R = S3/บน) → แขกออก → repointDepartures([D]) ย้ายไป W (R เปิดคืน FREE) → ร้านปิด R เอง (STAND-IN · BLOCKED + capacity −1) → เผยแพร่ X (เริ่ม 05-05 · S3/บน เปลี่ยน bedKind · ไม่กระทบ) ⇒ D ชี้ X · R คง BLOCKED + impactReport ของ X มี BLOCKED_KEPT · ข้อคงที่", async () => {
    needSetup();
    const v = await mkVes("Z9", { muts: [rm("S3/ล่าง")] }); const w = v2of(v);
    const d = await mkDep(v, { date: "2027-05-10", st: { "S3/ล่าง": "SOLD" } }); const R0 = d.units["S3/บน"] ?? "";
    okR(await publish(w.versionId, { pin: [d.id], token: await tokenOf(w.versionId) }), "publish W ตรึง D");
    eq(strs(entryOf(R((await verRow(w.versionId)).rep), d.id).blockedUnitIds), [R0], "ฟิกซ์เจอร์: W ปิด R");
    await unsell(d.id, d.units["S3/ล่าง"] ?? "");
    eq(strs(okR(await repoint(v.vessel, [d.id]), "repoint D").repointed), [d.id], "D ย้ายไป W");
    eq([(await depRow(d.id)).v, (await q<{ s: string }>(`SELECT status AS s FROM "TripUnit" WHERE id = $1`, [R0]))[0]?.s], [w.versionId, "FREE"], "R เปิดคืนตอนย้าย");
    await pool.query(`UPDATE "TripUnit" SET status = 'BLOCKED' WHERE id = $1`, [R0]); await pool.query(`UPDATE "TripDeparture" SET capacity = capacity - 1 WHERE id = $1`, [d.id]);
    await invOk([d.id], undefined, "ฟิกซ์เจอร์ร้านปิด R");
    const x = await mkDraft(v, w.versionId, 3, "2027-05-05", [setB("S3/บน", { bedKind: "BUNK_LOWER" })]);
    const r = okR(await publish(x.versionId, { eff: "2027-05-05" }), "publish X");
    eq([strs(r.repointed), (await depRow(d.id)).v, (await q<{ s: string }>(`SELECT status AS s FROM "TripUnit" WHERE id = $1`, [R0]))[0]?.s], [[d.id], x.versionId, "BLOCKED"], "R คง BLOCKED (ไม่เปิดขายเงียบ)");
    ok(JSON.stringify(R((await verRow(x.versionId)).rep).warnings ?? []).includes("BLOCKED_KEPT"), "ไม่มีคำเตือน BLOCKED_KEPT");
    await invOk([d.id]);
  });
  await st2("Z-10", "r3 MINOR-3 เลิกใช้ขณะมีเวอร์ชันรอใช้ซ้อน: V (เริ่ม 05-01 · ลบ S3/ล่าง + S2/ล่าง) ตรึง D (ปิด R = S3/บน · R2 = S2/บน) → W (เริ่ม 05-05 · จาก v1 ลบ S3/ล่าง เท่านั้น) กระทบเคบิน S3 ของ D ⇒ ตรึง D → retireVersion(V) ⇒ ok · reopened = [{D, [R2]}] · R คง BLOCKED (E' = W ยังกระทบ) · R2 FREE · capacity +1 · D ยังชี้ v1 · ข้อคงที่", async () => {
    needSetup();
    const v = await mkVes("Z10", { muts: [rm("S3/ล่าง"), rm("S2/ล่าง")] }); const vv = v2of(v);
    const d = await mkDep(v, { date: "2027-05-10", st: { "S3/ล่าง": "SOLD", "S2/ล่าง": "SOLD" } }); const R1 = d.units["S3/บน"] ?? "", R2 = d.units["S2/บน"] ?? "";
    okR(await publish(vv.versionId, { pin: [d.id], token: await tokenOf(vv.versionId) }), "publish V ตรึง D");
    eq(sorted(strs(entryOf(R((await verRow(vv.versionId)).rep), d.id).blockedUnitIds)), sorted([R1, R2]), "ฟิกซ์เจอร์: V ปิด R R2");
    const w = await mkDraft(v, v.v1.versionId, 3, "2027-05-05", [rm("S3/ล่าง")]);
    okR(await publish(w.versionId, { eff: "2027-05-05", pin: [d.id], token: await tokenOf(w.versionId, "2027-05-05") }), "publish W ตรึง D");
    const cap0 = Number((await depRow(d.id)).capacity); const snap = await snapOf([d.id]);
    const r = okR(await retire(vv.versionId), "retire V");
    const st = async (id: string) => (await q<{ s: string }>(`SELECT status AS s FROM "TripUnit" WHERE id = $1`, [id]))[0]?.s;
    eq([asArr(r.reopened).map((x) => [x.departureId, sorted(strs(x.unitIds))]), await st(R1), await st(R2), Number((await depRow(d.id)).capacity), (await depRow(d.id)).v], [[[d.id, [R2]]], "BLOCKED", "FREE", cap0 + 1, v.v1.versionId], "ผล");
    await invOk([d.id], snap);
  });
  groupLine("Z");

  // ═══════════════ X พร้อมกัน (สองการเชื่อมต่อจริง) ═══════════════
  section("X", "พร้อมกัน: ถือ∥เผยแพร่ · 50 ถือ∥เผยแพร่ · เผยแพร่∥ยกเลิก∥กวาด · repoint∥repoint · retire∥publish · เผยแพร่∥สร้างรอบแบบ L1.3 · ไม่มี 40P01");
  const DEAD: string[] = [];
  const noDead = (codes: string[], what: string) => { const d = codes.filter((c) => c.startsWith("40P01")); DEAD.push(...d); eq(d, [], `${what}: 40P01`); };
  const notBusy = (r: Rec, what: string) => { if (r.ok === false && r.code === "BUSY") throw new AssertFail(`${what}: BUSY (deadlock/serialization)`); };
  await st2("X-1", "ถือก่อน (STAND-IN ค้าง 1a+1c · ยังไม่ commit · เตียง REMOVED) ∥ เผยแพร่ด้วย token เดิม ⇒ เผยแพร่รอ (pg_blocking_pids) · ถือ commit ⇒ เผยแพร่เห็นใต้ล็อก ⇒ IMPACT_CHANGED · ไม่เขียน", async () => {
    needSetup();
    const v = await mkVes("X1", { muts: [rm("S3/ล่าง")] }); const d = await mkDep(v, { date: "2027-05-10" }); const vid = v2of(v).versionId; const tok = await tokenOf(vid);
    const c = await newClient();
    try {
      eq(await standInHold(d.id, v.v1.b["S3/ล่าง"]?.berthKey ?? "", { client: c, keepOpen: true }), "OPEN", "ถือค้าง");
      const pP = publish(vid, { token: tok });
      ok((await waitBlocked(await pidOf(c))) >= 1, "เผยแพร่ไม่รอล็อก 1a/1c");
      await c.query("COMMIT");
      const r = await withTimeout(pP, 30_000, "publish");
      failR(r, "IMPACT_CHANGED", "หลังถือ commit"); eq((await verRow(vid)).status, "DRAFT", "ยังร่าง");
    } finally { await c.query("ROLLBACK").catch(() => undefined); await c.end().catch(() => undefined); }
    await invOk([d.id]);
  });
  await st2("X-2", "เผยแพร่ได้ล็อก 1a ก่อน (ตัวขวางถือรอบ → เผยแพร่เข้าคิว → ถือ 2 คำขอเข้าคิวตามหลัง → ปล่อย) ⇒ ถือเห็นผังใหม่: เตียง ADDED ⇒ OK · เตียง REMOVED ⇒ BERTH_TAKEN · ไม่มี 40P01 · ข้อคงที่", async () => {
    needSetup();
    const v = await mkVes("X2", { muts: [rm("S3/ล่าง"), add("S1", "x", "EXTRA")] }); const d = await mkDep(v, { date: "2027-05-10" }); const vid = v2of(v).versionId;
    const blk = await newClient(); let res: string[] = []; let r: Rec = {};
    try {
      await blk.query("BEGIN"); await blk.query(`SELECT id FROM "TripDeparture" WHERE id = $1 FOR UPDATE`, [d.id]); const bp = await pidOf(blk);
      const pP = publish(vid);
      ok((await waitBlocked(bp, 1)) >= 1, "เผยแพร่ไม่เข้าคิว");
      const pH = Promise.all([standInHold(d.id, v2of(v).b["S1/x"]?.berthKey ?? ""), standInHold(d.id, v.v1.b["S3/ล่าง"]?.berthKey ?? "")]);
      ok((await waitBlocked(bp, 3)) >= 3, "ถือไม่เข้าคิว (นับผู้รอทั้งสาย)");
      await blk.query("COMMIT");
      r = await withTimeout(pP, 30_000, "publish"); res = await withTimeout(pH, 30_000, "ถือ");
    } finally { await blk.query("ROLLBACK").catch(() => undefined); await blk.end().catch(() => undefined); }
    okR(r, "publish"); eq(res, ["OK", "BERTH_TAKEN"], "ถือหลังเผยแพร่"); noDead(res, "X-2");
    await invOk([d.id]);
  });
  await st2("X-3", "เผยแพร่ ∥ STAND-IN ถือ 50 คำขอ (5 รอบ × 10 · berthKey ซ้ำกันได้ · รวมเตียง REMOVED/ADDED) ⇒ ไม่ขายเกิน (ถือสำเร็จ = แถว HELD · ไม่มีเตียงถูกถือสองครั้ง) · ไม่มี 40P01/BUSY · เผยแพร่ ok หรือ IMPACT_CHANGED · ข้อคงที่ทุกรอบ", async () => {
    needSetup();
    const v = await mkVes("X3", { muts: [rm("S3/ล่าง"), add("S1", "x", "EXTRA")] }); const vid = v2of(v).versionId;
    const deps: Dep[] = []; for (let i = 0; i < 5; i++) deps.push(await mkDep(v, { date: `2027-05-${pad(10 + i, 2)}` }));
    const keys = ["D1/1", "D1/2", "D2/1", "S1/ล่าง", "S3/ล่าง", "S2/บน"].map((p) => v.v1.b[p]?.berthKey ?? "").concat([v2of(v).b["S1/x"]?.berthKey ?? ""]);
    const tok = await tokenOf(vid);
    const jobs: Promise<string>[] = [];
    const pP = publish(vid, { token: tok });
    for (let i = 0; i < 50; i++) jobs.push(standInHold(deps[i % 5]?.id ?? "", keys[i % keys.length] ?? "", { sleepMs: i % 7 === 0 ? 50 : 0 }));
    const res = await withTimeout(Promise.all(jobs), 60_000, "ถือ 50");
    const r = await withTimeout(pP, 60_000, "publish");
    notBusy(r, "publish"); ok(r.ok === true || r.code === "IMPACT_CHANGED", `publish: ${fmt(r)}`); noDead(res, "ถือ");
    const okN = res.filter((x) => x === "OK").length;
    eq(okN, await n1(`SELECT count(*)::int AS n FROM "TripUnit" WHERE "departureId" = ANY($1::text[]) AND status = 'HELD'`, [deps.map((d) => d.id)]), "ถือสำเร็จ = แถว HELD");
    eq(await n1(`SELECT count(*)::int AS n FROM (SELECT u.id FROM "TripHold" h JOIN "TripUnit" u ON u.id = ANY(h."unitIds") WHERE h."departureId" = ANY($1::text[]) AND h.status = 'ACTIVE' GROUP BY u.id HAVING count(*) > 1) x`, [deps.map((d) => d.id)]), 0, "เตียงถูกถือซ้ำ");
    INFO.push(`X-3: publish ${r.ok === true ? "ok" : String(r.code)} · ถือสำเร็จ ${okN}/50 · ${[...new Set(res)].join(",")}`);
    await invOk(deps.map((d) => d.id));
  });
  await st2("X-4", "เผยแพร่ ∥ STAND-IN ยกเลิกรอบ (T1.6 · ล็อก 1a + pg_sleep) ∥ STAND-IN ตัวกวาด (ล็อก 1a→1c) ⇒ ไม่มี 40P01/BUSY · รอบที่ยกเลิก: ถูกย้ายก่อนยกเลิก หรือยกเลิกแล้วไม่ถูกย้าย · ข้อคงที่ทุกรอบ", async () => {
    needSetup();
    const v = await mkVes("X4", { muts: [rm("S3/บน")] }); const vid = v2of(v).versionId;
    const dc = await mkDep(v, { date: "2027-05-10" }), ds = await mkDep(v, { date: "2027-05-11", st: { "D1/1": "HELD" } }), dn = await mkDep(v, { date: "2027-05-12" });
    const [a, b, r] = await withTimeout(Promise.all([standInCancel(dc.id, 400), standInSweep(ds.id, 400), (async () => { await sleep(100); return publish(vid); })()]), 60_000, "แข่ง");
    noDead([a, b], "stand-in"); notBusy(r, "publish"); okR(r, "publish");
    const row = await depRow(dc.id);
    ok(row.status === "CANCELLED" && (row.v === v.v1.versionId || row.v === vid), `รอบยกเลิก ${fmt(row)}`);
    eq([(await depRow(ds.id)).held, (await depRow(dn.id)).v], [0, vid], "กวาด/ย้าย");
    await invOk([dc.id, ds.id, dn.id]);
  });
  await st2("X-5", "repointDepartures ∥ repointDepartures (รอบค้าง 6 รอบ) ⇒ ทุกรอบชี้ v2 · แต่ละรอบถูกย้ายครั้งเดียว (TripDeparture.version +1 พอดี · repointed สองฝั่งไม่ซ้อน) · ไม่มี BUSY", async () => {
    needSetup();
    const v = await mkVes("X5", { muts: [add("X1", "x", "EXTRA")], pub2: true });
    const ids: string[] = []; for (let i = 0; i < 6; i++) ids.push((await mkDep(v, { date: `2027-05-${pad(10 + i, 2)}`, st: { "D1/1": "SOLD" } })).id);
    const v0 = await q<{ id: string; version: number }>(`SELECT id, version FROM "TripDeparture" WHERE id = ANY($1::text[])`, [ids]);
    const [r1, r2] = await withTimeout(Promise.all([repoint(v.vessel), repoint(v.vessel)]), 60_000, "repoint ∥ repoint");
    notBusy(r1, "r1"); notBusy(r2, "r2"); okR(r1, "r1"); okR(r2, "r2");
    const a = strs(r1.repointed), b = strs(r2.repointed);
    eq([sorted([...a, ...b]), a.filter((x) => b.includes(x))], [sorted(ids), []], "ย้ายครั้งเดียว");
    const v1r = await q<{ id: string; version: number }>(`SELECT id, version FROM "TripDeparture" WHERE id = ANY($1::text[])`, [ids]);
    eq(v1r.filter((x) => x.version !== (v0.find((y) => y.id === x.id)?.version ?? -9) + 1).map((x) => x.id), [], "version +1");
    await invOk(ids);
  });
  await st2("X-6", "retireVersion(v2) ∥ publishVersion(v3 eff 06-01) (ปล่อยพร้อมกันหลังตัวขวางถือ Vessel FOR UPDATE) ⇒ ทั้งคู่ ok · รอบ พ.ค. ชี้ v1 · รอบ มิ.ย. ชี้ v3 (E(localDate) ถูกหลังทั้งคู่) · ไม่มี BUSY", async () => {
    needSetup();
    const v = await mkVes("X6", { spec: SM(["S1"]), muts: [add("S1", "x", "EXTRA")], pub2: true });
    const may = await mkDep(v, { date: "2027-05-10", ver: v2of(v) }), jun = await mkDep(v, { date: "2027-06-10", ver: v2of(v) });
    const v3 = await mkDraft(v, v.v1.versionId, 3, "2027-06-01", [add("S1", "y", "EXTRA", false)]);
    const blk = await newClient();
    try {
      await blk.query("BEGIN"); await blk.query(`SELECT id FROM "Vessel" WHERE id = $1 FOR UPDATE`, [v.vessel]);
      const pR = retire(v2of(v).versionId), pP = publish(v3.versionId, { eff: "2027-06-01" });
      await waitBlocked(await pidOf(blk), 2, 5000);
      await blk.query("COMMIT");
      const [r1, r2] = await withTimeout(Promise.all([pR, pP]), 60_000, "retire ∥ publish");
      notBusy(r1, "retire"); notBusy(r2, "publish"); okR(r1, "retire"); okR(r2, "publish");
    } finally { await blk.query("ROLLBACK").catch(() => undefined); await blk.end().catch(() => undefined); }
    eq(await dpvOf([may.id, jun.id]), { [may.id]: v.v1.versionId, [jun.id]: v3.versionId }, "E(localDate)");
    await invOk([may.id, jun.id]);
  });
  await st2("X-7", "สร้างรอบแบบ L1.3 (ถือ Vessel FOR SHARE · คำนวณ E · INSERT รอบ + unitsForVersion · ยังไม่ commit) ∥ เผยแพร่ v2 ⇒ เผยแพร่รอ · L1.3 commit ⇒ เผยแพร่เห็นรอบใหม่และย้ายไป v2 (ไม่มีรอบค้าง)", async () => {
    needSetup();
    const v = await mkVes("X7", { spec: SM(["S1"]), muts: [add("S1", "x", "EXTRA")] }); const vid = v2of(v).versionId;
    const units = unitsOf(await rowsOf(v.v1.versionId), false);
    const c = await newClient(); const depId = rid("dep");
    try {
      await c.query("BEGIN"); await c.query(`SELECT id FROM "Vessel" WHERE id = $1 FOR SHARE`, [v.vessel]);
      const e = (await c.query(`SELECT id FROM "VesselDeckPlanVersion" WHERE "vesselId" = $1 AND status = 'PUBLISHED' AND "effectiveFrom" <= '2027-05-20' ORDER BY "effectiveFrom" DESC LIMIT 1`, [v.vessel])).rows[0]?.id as string;
      await c.query(`INSERT INTO "TripDeparture" (id, "tenantId", "unitId", "productId", "localDate", "startsAt", "endsAt", status, capacity, "vesselId", "deckPlanVersionId", "updatedAt") VALUES ($1, $2, $3, $4, '2027-05-20', '2027-05-20T01:00:00Z', '2027-05-22T01:00:00Z', 'OPEN', $5, $6, $7, now())`,
        [depId, v.t, v.u, rid("prd"), units.filter((x) => x.status !== "BLOCKED").length, v.vessel, e]);
      await c.query(`INSERT INTO "TripUnit" (id, "tenantId", "unitId", "departureId", "berthId", "cabinId", "sortKey", status, version, "updatedAt") SELECT x.id, $1, $2, $3, x.b, x.c, x.s, x.st, 0, now() FROM unnest($4::text[], $5::text[], $6::text[], $7::text[], $8::text[]) AS x(id, b, c, s, st)`,
        [v.t, v.u, depId, units.map((x) => x.id), units.map((x) => x.berthId), units.map((x) => x.cabinId), units.map((x) => x.sortKey), units.map((x) => x.status)]);
      const pP = publish(vid);
      ok((await waitBlocked(await pidOf(c))) >= 1, "เผยแพร่ไม่รอ Vessel");
      await c.query("COMMIT");
      okR(await withTimeout(pP, 30_000, "publish"), "publish");
    } finally { await c.query("ROLLBACK").catch(() => undefined); await c.end().catch(() => undefined); }
    eq((await depRow(depId)).v, vid, "รอบใหม่ชี้ v2");
    await invOk([depId]);
  });
  await st2("X-9", "r2 อ่านซ้ำหลังรอล็อก: ตัวขวางถือรอบ C (1a) → เผยแพร่เข้าคิว → ระหว่างรอ: มีรอบใหม่ N (INSERT ตรงฐาน) + C ถูกยกเลิก → ปล่อย ⇒ ไม่มี 40P01 · ผล ok (A,N ชี้ v2 · C CANCELLED ไม่ถูกย้าย) หรือ BUSY (ไม่เขียนอะไร) · ข้อคงที่", async () => {
    needSetup();
    const v = await mkVes("X9", { muts: [add("X1", "x", "EXTRA")] }); const vid = v2of(v).versionId;
    const a = await mkDep(v, { date: "2027-05-10" }), c = await mkDep(v, { date: "2027-05-12" });
    const blk = await newClient(); let r: Rec = {}; let n: Dep | null = null;
    try {
      await blk.query("BEGIN"); await blk.query(`SELECT id FROM "TripDeparture" WHERE id = $1 FOR UPDATE`, [c.id]);
      const pP = publish(vid);
      ok((await waitBlocked(await pidOf(blk), 1)) >= 1, "เผยแพร่ไม่รอ 1a");
      n = await mkDep(v, { date: "2027-05-14" });
      await blk.query(`UPDATE "TripDeparture" SET status = 'CANCELLED', "cancelledAt" = now(), version = version + 1 WHERE id = $1`, [c.id]);
      await blk.query("COMMIT");
      r = await withTimeout(pP, 30_000, "publish");
    } catch (e) { await blk.query("ROLLBACK").catch(() => undefined); throw e; } finally { await blk.end().catch(() => undefined); }
    if (!n) throw new AssertFail("ฟิกซ์เจอร์ N");
    ok(!(r.ok === false && String(r.code) !== "BUSY"), `publish: ${fmt(r)}`);
    const dv = await dpvOf([a.id, c.id, n.id]);
    if (r.ok === true) eq([dv[a.id], dv[n.id], dv[c.id], (await depRow(c.id)).status], [vid, vid, v.v1.versionId, "CANCELLED"], "ผลหลังอ่านซ้ำ");
    else eq([dv[a.id], dv[n.id], (await verRow(vid)).status], [v.v1.versionId, v.v1.versionId, "DRAFT"], "BUSY ไม่เขียน");
    INFO.push(`X-9: publish ${r.ok === true ? "ok" : String(r.code)}`);
    await invOk([a.id, c.id, n.id]);
  });
  // ── r3: ทางลองใหม่ของการล็อกชุดรอบ (lockDepartureSet + vtxLockRetry) — นับการล็อก 1a ชุดรอบจาก Prisma query log ──
  const lockSetCount = () => sqlLog.filter((x) => /FROM "TripDeparture"[\s\S]*ORDER BY "id" FOR UPDATE/.test(x)).length;
  /** ตัวขวาง: BEGIN + ล็อกรอบ FOR UPDATE (การเชื่อมต่อจริง) */
  const holdDep = async (depId: string) => { const c = await newClient(); await c.query("BEGIN"); await c.query(`SELECT id FROM "TripDeparture" WHERE id = $1 FOR UPDATE`, [depId]); return c; };
  await st2("X-10", "r3 ชุดรอบโตระหว่างรอล็อก 1a (เริ่มใหม่ 1 ครั้งแล้วสำเร็จ): ตัวขวางถือรอบ C → publish รอ → commit รอบใหม่ N (เข้าเกณฑ์) → ปล่อย ⇒ ok · ล็อกชุดรอบ ≥ 2 ครั้ง (เริ่มใหม่จริง) · A C N ชี้ v2 ครบ (ไม่มีรอบย้ายครึ่งเดียว) · ไม่มี 40P01/BUSY · ข้อคงที่", async () => {
    needSetup();
    const v = await mkVes("X10", { muts: [add("X1", "x", "EXTRA")] }); const vid = v2of(v).versionId;
    const a = await mkDep(v, { date: "2027-05-10" }), c = await mkDep(v, { date: "2027-05-12" });
    const b1 = await holdDep(c.id); let r: Rec = {}; let n: Dep | null = null;
    sqlLog.length = 0; logging = true;
    try {
      const pP = publish(vid);
      ok((await waitBlocked(await pidOf(b1), 1)) >= 1, "publish ไม่รอล็อก C");
      n = await mkDep(v, { date: "2027-05-14" });
      await b1.query("COMMIT");
      r = await withTimeout(pP, 30_000, "publish");
    } finally { logging = false; await b1.query("ROLLBACK").catch(() => undefined); await b1.end().catch(() => undefined); }
    if (!n) throw new AssertFail("ฟิกซ์เจอร์ N");
    INFO.push(`X-10: publish ${r.ok === true ? "ok" : String(r.code)} · ล็อกชุดรอบ ${lockSetCount()} ครั้ง`);
    okR(r, "publish");
    ok(lockSetCount() >= 2, `ไม่เกิดการเริ่มใหม่ (ล็อกชุดรอบ ${lockSetCount()} ครั้ง)`);
    eq([sorted(strs(r.repointed)), Object.values(await dpvOf([a.id, c.id, n.id]))], [sorted([a.id, c.id, n.id]), [vid, vid, vid]], "ทุกรอบชี้ v2");
    await invOk([a.id, c.id, n.id]);
  });
  await st2("X-11", "r3 ชุดรอบโตทุกครั้ง (3 ครั้ง): ตัวขวางต่อทอด b1(C) → b2(N1) → b3(N2) → b4(N3) — ทุกครั้งที่ publish ล็อกครบแล้วอ่านซ้ำจะเจอรอบใหม่ที่ยังไม่ได้ล็อก ⇒ BUSY · ไม่เขียนอะไร (เวอร์ชันยังร่าง · ทุกรอบ/แถวเดิม · ไม่มี audit/outbox) · ไม่มี 40P01", async () => {
    needSetup();
    const v = await mkVes("X11", { muts: [add("X1", "x", "EXTRA")] }); const vid = v2of(v).versionId;
    const a = await mkDep(v, { date: "2027-05-10" }), c = await mkDep(v, { date: "2027-05-12" });
    const cs: pg.Client[] = []; const ns: Dep[] = []; let r: Rec = {};
    sqlLog.length = 0; logging = true;
    try {
      cs.push(await holdDep(c.id));
      const pP = publish(vid);
      for (let i = 0; i < 3; i++) {
        const cur = cs[cs.length - 1] as pg.Client;
        ok((await waitBlocked(await pidOf(cur), 1)) >= 1, `ครั้งที่ ${i + 1}: publish ไม่รอล็อก`);
        const nd = await mkDep(v, { date: `2027-05-${pad(14 + i, 2)}` }); ns.push(nd);
        cs.push(await holdDep(nd.id));
        await cur.query("COMMIT");
      }
      const last = cs[cs.length - 1] as pg.Client;
      r = await withTimeout(Promise.race([pP, (async () => { await waitBlocked(await pidOf(last), 1, 4000); return null; })()]).then(async (x) => { await last.query("COMMIT"); return x ?? pP; }), 30_000, "publish");
    } finally { logging = false; for (const c2 of cs) { await c2.query("ROLLBACK").catch(() => undefined); await c2.end().catch(() => undefined); } }
    const all = [a.id, c.id, ...ns.map((x) => x.id)];
    INFO.push(`X-11: publish ${r.ok === true ? "ok" : String(r.code)} · ล็อกชุดรอบ ${lockSetCount()} ครั้ง`);
    failR(r, "BUSY", "ชุดโตทุกครั้ง");
    eq([(await verRow(vid)).status, [...new Set(Object.values(await dpvOf(all)))], (await audits(v.t, "trips.deckplan.repoint")).filter((x) => all.includes(String(x.targetId))).length], ["DRAFT", [v.v1.versionId], 0], "ไม่เขียน");
    eq(await q(`SELECT 1 FROM "OutboxEvent" WHERE type = 'trips.deckplan.published' AND payload->>'versionId' = $1`, [vid]), [], "outbox");
    await invOk(all);
  });
  await st2("X-12", "r3 retireVersion ชุดโตระหว่างรอล็อก: v2 เผยแพร่ (A C ชี้ v2) · ตัวขวางถือ C → retire(v2) รอ → commit รอบใหม่ N ชี้ v2 → ปล่อย ⇒ ok · repointedBack = A C N · ล็อกชุดรอบ ≥ 2 ครั้ง · v2 RETIRED · ไม่มีรอบชี้ v2 · ข้อคงที่", async () => {
    needSetup();
    const v = await mkVes("X12", { muts: [add("X1", "x", "EXTRA")], pub2: true }); const vid = v2of(v).versionId;
    const a = await mkDep(v, { date: "2027-05-10", ver: v2of(v) }), c = await mkDep(v, { date: "2027-05-12", ver: v2of(v) });
    const b1 = await holdDep(c.id); let r: Rec = {}; let n: Dep | null = null;
    sqlLog.length = 0; logging = true;
    try {
      const pR = retire(vid);
      ok((await waitBlocked(await pidOf(b1), 1)) >= 1, "retire ไม่รอล็อก C");
      n = await mkDep(v, { date: "2027-05-14", ver: v2of(v) });
      await b1.query("COMMIT");
      r = await withTimeout(pR, 30_000, "retire");
    } finally { logging = false; await b1.query("ROLLBACK").catch(() => undefined); await b1.end().catch(() => undefined); }
    if (!n) throw new AssertFail("ฟิกซ์เจอร์ N");
    INFO.push(`X-12: retire ${r.ok === true ? "ok" : String(r.code)} · ล็อกชุดรอบ ${lockSetCount()} ครั้ง`);
    okR(r, "retire");
    ok(lockSetCount() >= 2, `ไม่เกิดการเริ่มใหม่ (ล็อกชุดรอบ ${lockSetCount()} ครั้ง)`);
    eq([sorted(strs(r.repointedBack)), Object.values(await dpvOf([a.id, c.id, n.id])), (await verRow(vid)).status], [sorted([a.id, c.id, n.id]), [v.v1.versionId, v.v1.versionId, v.v1.versionId], "RETIRED"], "ผล");
    await invOk([a.id, c.id, n.id]);
  });
  await st2("X-8", "รวมกลุ่ม X: ไม่มี 40P01 จาก STAND-IN ทุกตัว · ℹ️ ตัวนับ deadlocks ของฐาน (ข้อมูล)", async () => {
    eq(DEAD, [], "40P01");
    INFO.push(`X-8: pg_stat_database.deadlocks = ${await n1(`SELECT deadlocks::int AS n FROM pg_stat_database WHERE datname = current_database()`)}`);
    if (!A2) nb("กลุ่ม X ยังไม่มีบริการให้แข่ง");
  });
  groupLine("X");

  // ═══════════════ V เวลา 300 × 24 (MJ-7) ═══════════════
  section("V", "เผยแพร่ที่ย้าย 300 รอบ × 24 เตียง ≤ 20 วิ · คำสั่งแบบชุด (นับ SQL)");
  let VV: Ves | null = null; let VIDS: string[] = []; let VMS = -1; let VSQL = -1;
  await st2("V-1", "300 รอบ × 24 เตียง (ไม่มีการจอง · v2: เพิ่มเตียงเสริมไม่ขาย + ปิดขาย 1 เตียง) ⇒ เผยแพร่ ok ≤ 20 วิ · repointed 300 · capacity 23 ทุกรอบ · ข้อคงที่ทุกรอบ", async () => {
    needSetup();
    VV = await mkVes("VV", { spec: BIG24, maxGuests: 40, muts: [add("S1", "x", "EXTRA", false), setB("S2/บน", { sellable: false })] });
    VIDS = await mkDepsBulk(VV, Array.from({ length: 300 }, (_, i) => new Date(Date.UTC(2027, 4, 2) + Math.floor(i / 2) * 86_400_000).toISOString().slice(0, 10)));
    eq(await n1(`SELECT count(*)::int AS n FROM "TripUnit" WHERE "departureId" = ANY($1::text[])`, [VIDS]), 7200, "ฟิกซ์เจอร์ 7200 แถว");
    const tok = await tokenOf(v2of(VV).versionId);
    sqlCount = 0; counting = true; const t0 = Date.now();
    let r: Rec;
    try { r = await publish(v2of(VV).versionId, { token: tok }); } finally { VMS = Date.now() - t0; counting = false; VSQL = sqlCount; }
    INFO.push(`V-1: เผยแพร่ 300×24 ใช้ ${VMS} ms · SQL ${VSQL} คำสั่ง`);
    okR(r, "publish");
    ok(VMS <= 20_000, `ใช้ ${VMS} ms > 20 วิ`);
    eq([strs(r.repointed).length, await n1(`SELECT count(*)::int AS n FROM "TripDeparture" WHERE id = ANY($1::text[]) AND capacity <> 23`, [VIDS])], [300, 0], "ผล");
    await invOk(VIDS);
  });
  await st2("V-2", "MJ-7 คำสั่งแบบชุด: SQL ของการเผยแพร่ 300 รอบ (นับจาก Prisma query log · ไม่นับ BEGIN/COMMIT/SET) ≤ 120 คำสั่ง (ไม่วนต่อแถว/ต่อรอบ — audit/outbox ต่อรอบต้องเป็นชุดด้วย · OC-7)", () => {
    if (VSQL < 0) throw new AssertFail("V-1 ไม่ได้วัด");
    ok(VSQL > 0, "ตัวนับ SQL ไม่ทำงาน (บริการไม่ได้ใช้ globalThis.prisma ของชุด?)");
    ok(VSQL <= 120, `SQL ${VSQL} คำสั่ง > 120`);
  });
  groupLine("V");

  // ═══════════════ T แยกร้าน/หน่วย/สิทธิ์/SYSTEM ═══════════════
  section("T", "แยกร้าน · ข้ามหน่วย · สิทธิ์ vessel.publish · ทาง SYSTEM");
  let TV: Ves | null = null; let TD: Dep | null = null;
  await st2("T-1", "เจ้าของร้าน B เรียก previewImpact/publishVersion/repointDepartures/retireVersion ด้วย id ของร้าน A (unitId uB) ⇒ NOT_FOUND ทุกตัว · รอบ/เวอร์ชันของ A ไม่เปลี่ยน", async () => {
    needSetup();
    TV = await mkVes("TV", { muts: [add("X1", "x", "EXTRA")] }); TD = await mkDep(TV, { date: "2027-05-10" });
    const fp = await fpDeps([TD.id]), v0 = fmt(await verRow(v2of(TV).versionId)), w0 = fmt(await verRow(TV.v1.versionId));
    const ob = cx("ob");
    const res = [
      await dpl("previewImpact", ob, { unitId: uB, versionId: v2of(TV).versionId, effectiveFrom: EFF }),
      await dpl("publishVersion", ob, { unitId: uB, versionId: v2of(TV).versionId, expectedRevision: 0, idempotencyKey: idem(), effectiveFrom: EFF, pin: [] }),
      await dpl("repointDepartures", ob, { unitId: uB, vesselId: TV.vessel }),
      await dpl("repointDepartures", ob, { unitId: uB, vesselId: TV.vessel, departureIds: [TD.id] }),
      await dpl("retireVersion", ob, { unitId: uB, versionId: TV.v1.versionId, idempotencyKey: idem() }),
    ];
    eq(res.map((r) => `${String(r.ok)}:${String(r.code)}`), Array(5).fill("false:NOT_FOUND"), "ผล");
    eq([await fpDeps([TD.id]), fmt(await verRow(v2of(TV).versionId)), fmt(await verRow(TV.v1.versionId))], [fp, v0, w0], "ไม่เปลี่ยน");
  });
  await st2("T-2", "ข้ามหน่วยในร้านเดียว: เจ้าของ A ส่ง unitId uA2 กับเรือ/เวอร์ชันของ uA ⇒ NOT_FOUND (preview · repoint · retire)", async () => {
    if (!TV) throw new AssertFail("T-1 ไม่สำเร็จ");
    const res = [await preview(v2of(TV).versionId, EFF, OA(), undefined, uA2), await dpl("repointDepartures", OA(), { unitId: uA2, vesselId: TV.vessel }), await dpl("retireVersion", OA(), { unitId: uA2, versionId: TV.v1.versionId, idempotencyKey: idem() })];
    eq(res.map((r) => String(r.code)), ["NOT_FOUND", "NOT_FOUND", "NOT_FOUND"], "ผล");
  });
  await st2("T-3", "สิทธิ์: STAFF ไม่มีคีย์ ⇒ preview FORBIDDEN · มีแค่ vessel.edit ⇒ publish/repoint/retire FORBIDDEN · product.view ⇒ preview ok (สิทธิ์ดู) · vessel.publish ⇒ repoint ok", async () => {
    if (!TV || !TD) throw new AssertFail("T-1 ไม่สำเร็จ");
    failR(await preview(v2of(TV).versionId, EFF, cx("none")), "FORBIDDEN", "none preview");
    const e = cx("edit");
    failR(await publish(v2of(TV).versionId, { ctx: e }), "FORBIDDEN", "edit publish");
    failR(await repoint(TV.vessel, undefined, e), "FORBIDDEN", "edit repoint");
    failR(await retire(TV.v1.versionId, e), "FORBIDDEN", "edit retire");
    okR(await preview(v2of(TV).versionId, EFF, cx("prod")), "prod preview");
    okR(await repoint(TV.vessel, undefined, cx("pub")), "pub repoint");
  });
  await st2("T-4", "ทาง SYSTEM (L1.3 เรียกหลังสร้างรอบ · systemGate): repointDeparturesSystem({tenantId A, unitId uA}, {vesselId}) ย้ายรอบค้าง · tenantId B + unitId uA ⇒ NOT_FOUND ไม่แตะ", async () => {
    needSetup();
    const f = modFn(DPL, "repointDeparturesSystem", F_DPL);
    const v = await mkVes("T4", { spec: SM(["S1"]), muts: [add("S1", "x", "EXTRA")], pub2: true }); const d = await mkDep(v, { date: "2027-05-10" });
    const fp = await fpDeps([d.id]);
    failR(await call(f, "repointDeparturesSystem", [{ tenantId: tB, unitId: uA }, { vesselId: v.vessel }]), "NOT_FOUND", "ร้านอื่น");
    eq(await fpDeps([d.id]), fp, "ไม่แตะ");
    const r = okR(await call(f, "repointDeparturesSystem", [{ tenantId: tA, unitId: uA }, { vesselId: v.vessel }]), "SYSTEM");
    eq([strs(r.repointed), (await depRow(d.id)).v], [[d.id], v2of(v).versionId], "ผล");
    await invOk([d.id]);
  });
  groupLine("T");

  // ═══════════════ S ข้อมูลบุคคล · ตัดเลขจองตามสิทธิ์ (MN-7) ═══════════════
  section("S", "รายงานไม่มีชื่อ/เบอร์ · bookingId/bookingNo เฉพาะผู้มี trips.booking.view · ผลไม่มีข้อความดิบ/tenantId");
  let SV: Ves | null = null; let SD: Dep | null = null;
  await st2("S-1", "preview · IMPACT_UNRESOLVED.details · impactReport ที่เก็บ (หลังตรึง) ไม่มีชื่อ/เบอร์ผู้จอง/ผู้โดยสาร · ไม่มี tenantId · ไม่มีข้อความดิบของฐาน", async () => {
    needSetup();
    SV = await mkVes("SV", { muts: [rm("S3/ล่าง")] }); SD = await mkDep(SV, { date: "2027-05-10", st: { "S3/ล่าง": "SOLD" } });
    const vid = v2of(SV).versionId;
    const a = okR(await preview(vid), "preview"); const b = failR(await publish(vid, { token: await tokenOf(vid) }), "IMPACT_UNRESOLVED", "ไม่ตรึง");
    okR(await publish(vid, { pin: [SD.id], token: await tokenOf(vid) }), "ตรึง");
    const stored = (await verRow(vid)).rep;
    const bad: string[] = [];
    for (const [n, x] of [["preview", a], ["details", b], ["stored", stored]] as const) { const s = JSON.stringify(x); for (const re of [new RegExp(PII_NAME), new RegExp(PII_PHONE), new RegExp(`${tA}|${tB}`), /violates|SQLSTATE|duplicate key|VESSEL_PLAN_/]) if (re.test(s)) bad.push(`${n}:${re.source.slice(0, 20)}`); }
    eq(bad, [], "รั่ว");
  });
  await st2("S-2", "MN-7: ผู้มี vessel.publish อย่างเดียว ⇒ affected ไม่มี bookingId/bookingNo (preview และ IMPACT_UNRESOLVED.details) · ผู้มี vessel.publish + booking.view ⇒ เห็น bookingNo = TripBooking.code", async () => {
    needSetup();
    const v = await mkVes("S2", { muts: [rm("S3/ล่าง")] }); const d = await mkDep(v, { date: "2027-05-10", st: { "S3/ล่าง": "SOLD" } }); const vid = v2of(v).versionId;
    const pub = repOf(okR(await preview(vid, EFF, cx("pub")), "pub preview"));
    const pubErr = repOf(failR(await publish(vid, { ctx: cx("pub"), token: await tokenOf(vid) }), "IMPACT_UNRESOLVED", "pub publish"));
    const bk = repOf(okR(await preview(vid, EFF, cx("pubbk")), "pubbk preview"));
    const has = (rep: Rec) => affOf(rep, d.id).map((a) => [a.bookingId ?? null, a.bookingNo ?? null]);
    eq([has(pub), has(pubErr), has(bk)], [[[null, null]], [[null, null]], [[d.bookings["S3/ล่าง"]?.id, d.bookings["S3/ล่าง"]?.code]]], "ตัดตามสิทธิ์");
  });
  await st2("S-4", "r2: impactReport ที่เก็บบนเวอร์ชัน (หลังตรึงรอบที่มีการจอง) ไม่มี bookingId/bookingNo เลย (ผู้ดูภายหลังไม่ผ่านด่านสิทธิ์จอง) · ไม่มีเลขจองของฟิกซ์เจอร์", async () => {
    if (!SV || !SD) throw new AssertFail("S-1 ไม่สำเร็จ");
    const s = JSON.stringify((await verRow(v2of(SV).versionId)).rep ?? null);
    ok(s !== "null" && s.includes(SD.id), "ไม่มี impactReport ของรอบตรึง");
    eq([/"bookingId"|"bookingNo"/.test(s), s.includes(SD.bookings["S3/ล่าง"]?.code ?? "§"), s.includes(SD.bookings["S3/ล่าง"]?.id ?? "§")], [false, false, false], "เลขจองในรายงานที่เก็บ");
  });
  await st2("S-3", "ผลของทุกฟังก์ชัน a2 ที่ชุดนี้เรียก (ok และไม่ ok) ไม่มี tenantId · ข้อความดิบของฐาน/ชื่อ constraint · ข้อความตัวกัน VESSEL_*", () => {
    const names = new Set(["previewImpact", "publishVersion", "repointDepartures", "repointDeparturesSystem", "retireVersion"]);
    const rs = ALL_RESULTS.filter(([n]) => names.has(n)); if (!A2) nb("ยังไม่มีผลของบริการ a2");
    ok(rs.length >= 30, `เก็บผลได้น้อย (${rs.length})`);
    const pats = [new RegExp(`${tA}|${tB}`), /violates|duplicate key|SQLSTATE|constraint|relation "/i, /[A-Za-z]_(key|fkey|check|idx|pkey)\b/, /VESSEL_(PLAN|CABIN_TYPE)_[A-Z_]+/, /prisma|\bP20\d\d\b/i];
    const bad: string[] = []; for (const [n, r] of rs) { const s = JSON.stringify(r); for (const re of pats) if (re.test(s)) { bad.push(`${n}:${re.source.slice(0, 16)}`); break; } }
    eq([...new Set(bad)].slice(0, 6), [], "รั่ว");
  });
  groupLine("S");

  // ═══════════════ C ค่าที่ a1 ทิ้ง null ═══════════════
  section("C", "checklist.repointReady · getVessel.staleDepartureCount");
  await st2("C-1", "loadDeckPlanVM(ร่าง eff 2027-05-01): มีรอบกระทบ ⇒ checklist.repointReady = false · เรือที่รอบไม่กระทบ ⇒ true (OC-8)", async () => {
    needSetup();
    const a = await mkVes("C1A", { muts: [rm("S3/ล่าง")] }); await mkDep(a, { date: "2027-05-10", st: { "S3/ล่าง": "SOLD" } });
    const b = await mkVes("C1B", { muts: [add("X1", "x", "EXTRA")] }); await mkDep(b, { date: "2027-05-10" });
    const ra = okR(await dpl("loadDeckPlanVM", OA(), { unitId: uA, vesselId: a.vessel, versionId: v2of(a).versionId }), "VM A");
    const rb = okR(await dpl("loadDeckPlanVM", OA(), { unitId: uA, vesselId: b.vessel, versionId: v2of(b).versionId }), "VM B");
    eq([R(ra.checklist).repointReady, R(rb.checklist).repointReady], [false, true], "repointReady");
  });
  await st2("C-2", "getVessel.staleDepartureCount = จำนวนรอบที่ deckPlanVersionId ≠ E(localDate) (รวมรอบตรึง): v2 เผยแพร่ตรงฐาน · 2 รอบหลังวันเริ่มใช้ค้าง v1 · 1 รอบก่อนวันเริ่มใช้ไม่นับ ⇒ 2", async () => {
    needSetup();
    const v = await mkVes("C2", { spec: SM(["S1"]), muts: [add("S1", "x", "EXTRA")], pub2: true }); await mkDep(v, { date: "2027-05-10" }); await mkDep(v, { date: "2027-05-11" }); await mkDep(v, { date: "2027-04-11" });
    const r = okR(await ves("getVessel", OA(), { unitId: uA, vesselId: v.vessel }), "getVessel");
    eq(r.staleDepartureCount, 2, "staleDepartureCount");
  });
  groupLine("C");

  // ═══════════════ r4: pinnedDepartures · willBlock · createCabinType ═══════════════
  section("PD", "r4 getVessel.pinnedDepartures · previewImpact willBlock · createCabinType ซ้ำข้ามขอบเขต");
  let PDX: { v: Ves; d: Record<string, Dep> } | null = null;
  const pinnedOf = async (vesselId: string, ctx = OA(), unitId = uA) => ves("getVessel", ctx, { unitId, vesselId });
  const pdIds = (r: Rec) => sorted(asArr(r.pinnedDepartures).map((x) => String(x.departureId)));
  const pdOne = (r: Rec, id: string) => asArr(r.pinnedDepartures).find((x) => x.departureId === id) ?? {};
  await st2("PD-1", "หลังเผยแพร่ v2 ตรึง D1 (กระทบ) D2 (ร้านเลือก) D3 D4 · D5 ย้ายปกติ ⇒ pinnedDepartures = D1–D4 · D1 {reason IMPACT · versionId v2 · fromVersionId v1 · blockedUnitCount 1 · stillImpacted true} · D2 {SHOP · stillImpacted false} · D3 ยกเลิก / D4 ปิดทริป ⇒ หายจากรายการ", async () => {
    needSetup();
    const v = await mkVes("PDX", { muts: [rm("S3/ล่าง")] }); const vid = v2of(v).versionId;
    const d: Record<string, Dep> = {};
    d.d1 = await mkDep(v, { date: "2027-05-10", st: { "S3/ล่าง": "SOLD" } });
    for (const [k, day] of [["d2", 11], ["d3", 12], ["d4", 13], ["d5", 14]] as const) d[k] = await mkDep(v, { date: `2027-05-${day}` });
    PDX = { v, d };
    okR(await publish(vid, { pin: [d.d1!.id, d.d2!.id, d.d3!.id, d.d4!.id], token: await tokenOf(vid) }), "publish ตรึง 4");
    const r = okR(await pinnedOf(v.vessel), "getVessel");
    eq(pdIds(r), sorted([d.d1!.id, d.d2!.id, d.d3!.id, d.d4!.id]), "รายการตรึง");
    const a = pdOne(r, d.d1!.id), b = pdOne(r, d.d2!.id);
    eq([a.reason, a.versionId, a.fromVersionId, a.blockedUnitCount, a.stillImpacted, b.reason, b.stillImpacted], ["IMPACT", vid, v.v1.versionId, 1, true, "SHOP", false], "ฟิลด์");
    await pool.query(`UPDATE "TripDeparture" SET status = 'CANCELLED', "cancelledAt" = now() WHERE id = $1`, [d.d3!.id]);
    await insertRow(pool, "TripDepartureClose", { id: rid("dcl"), tenantId: v.t, unitId: v.u, departureId: d.d4!.id, closedAt: nowD(), closedByKind: "STAFF", planHash: `qc${hex(4)}`, noShowFixUntil: new Date("2027-06-01T00:00:00Z") });
    eq(pdIds(okR(await pinnedOf(v.vessel), "getVessel 2")), sorted([d.d1!.id, d.d2!.id]), "ยกเลิก/ปิดทริปหาย");
  });
  await st2("PD-2", "แขกออกจาก D1 ⇒ stillImpacted false · repointDepartures([D1, D2]) สำเร็จจริง ⇒ ทั้งคู่ชี้ v2 และหายจาก pinnedDepartures · ข้อคงที่", async () => {
    if (!PDX) throw new AssertFail("PD-1 ไม่สำเร็จ"); const { v, d } = PDX;
    await unsell(d.d1!.id, d.d1!.units["S3/ล่าง"] ?? "");
    eq(pdOne(okR(await pinnedOf(v.vessel), "getVessel"), d.d1!.id).stillImpacted, false, "stillImpacted หลังปลด");
    eq(sorted(strs(okR(await repoint(v.vessel, [d.d1!.id, d.d2!.id]), "repoint").repointed)), sorted([d.d1!.id, d.d2!.id]), "ย้ายจริง");
    eq([pdIds(okR(await pinnedOf(v.vessel), "getVessel 2")), Object.values(await dpvOf([d.d1!.id, d.d2!.id]))], [[], [v2of(v).versionId, v2of(v).versionId]], "หายจากรายการ");
    await invOk([d.d1!.id, d.d2!.id]);
  });
  await st2("PD-3", "pinnedDepartures ไม่มีเลขจอง/bookingId/ชื่อ/เบอร์ (รอบตรึงที่มีการจองจริง) · ไม่มี tenantId", async () => {
    needSetup();
    const v = await mkVes("PD3", { muts: [rm("S3/ล่าง")] }); const vid = v2of(v).versionId; const d = await mkDep(v, { date: "2027-05-10", st: { "S3/ล่าง": "SOLD" } });
    okR(await publish(vid, { pin: [d.id], token: await tokenOf(vid) }), "publish");
    const sj = JSON.stringify(okR(await pinnedOf(v.vessel), "getVessel").pinnedDepartures ?? null); const bk = d.bookings["S3/ล่าง"];
    ok(sj.includes(d.id), "ไม่มีรอบตรึงในรายการ");
    eq([/bookingNo|bookingId/.test(sj), sj.includes(bk?.code ?? "§"), sj.includes(bk?.id ?? "§"), sj.includes(PII_NAME), sj.includes(PII_PHONE), sj.includes(tA)], [false, false, false, false, false, false], "รั่ว");
  });
  await st2("PD-4", "แยกร้าน/หน่วย/สิทธิ์: เจ้าของร้าน B (uB) · เจ้าของ A ผ่าน uA2 ⇒ NOT_FOUND · STAFF ไม่มีสิทธิ์ ⇒ FORBIDDEN · product.view (สิทธิ์ดู) ⇒ เห็นรายการเดียวกับเจ้าของ", async () => {
    if (!PDX) throw new AssertFail("PD-1 ไม่สำเร็จ"); const { v } = PDX;
    const v2 = await mkVes("PD4", { muts: [rm("S3/ล่าง")] }); const d = await mkDep(v2, { date: "2027-05-10", st: { "S3/ล่าง": "SOLD" } });
    okR(await publish(v2of(v2).versionId, { pin: [d.id], token: await tokenOf(v2of(v2).versionId) }), "publish");
    eq([String((await pinnedOf(v2.vessel, cx("ob"), uB)).code), String((await pinnedOf(v2.vessel, OA(), uA2)).code), String((await pinnedOf(v2.vessel, cx("none"))).code)], ["NOT_FOUND", "NOT_FOUND", "FORBIDDEN"], "ด่าน");
    eq(pdIds(okR(await pinnedOf(v2.vessel, cx("prod")), "prod")), [d.id], "สิทธิ์ดู");
    void v;
  });
  await st2("WB-1", "willBlock = แถวที่ publish ปิดจริง: D (SOLD S3/ล่าง + S2/ล่าง · v2 ลบสองเตียงนั้น) และ E (ว่าง · ร้านเลือกตรึง) ⇒ preview willBlock (tripUnitId + cabinCode + berthCode) ต่อรอบ = blockedUnitIds หลังเผยแพร่ด้วย pin · impactReport ที่เก็บไม่มี willBlock", async () => {
    needSetup();
    const v = await mkVes("WB1", { muts: [rm("S3/ล่าง"), rm("S2/ล่าง")] }); const vid = v2of(v).versionId;
    const d = await mkDep(v, { date: "2027-05-10", st: { "S3/ล่าง": "SOLD", "S2/ล่าง": "SOLD" } }), e = await mkDep(v, { date: "2027-05-11" });
    const pr = okR(await preview(vid), "preview"); const rep = repOf(pr);
    const wb = (id: string) => asArr(entryOf(rep, id).willBlock);
    ok(wb(d.id).every((x) => typeof x.cabinCode === "string" && typeof x.berthCode === "string"), `willBlock ไม่มี cabinCode/berthCode: ${fmt(wb(d.id))}`);
    eq(sorted(wb(d.id).map((x) => String(x.tripUnitId))), sorted([d.units["S3/บน"] ?? "", d.units["S2/บน"] ?? ""]), "willBlock D (ตามกติกา B-1)");
    okR(await publish(vid, { pin: [d.id, e.id], token: String(pr.impactToken) }), "publish");
    const st = R((await verRow(vid)).rep);
    for (const id of [d.id, e.id]) eq(sorted(strs(entryOf(st, id).blockedUnitIds)), sorted(wb(id).map((x) => String(x.tripUnitId))), `willBlock = blockedUnitIds (${id === d.id ? "D" : "E"})`);
    ok(!JSON.stringify(st).includes("willBlock"), "impactReport ที่เก็บมี willBlock");
    await invOk([d.id, e.id]);
  });
  await st2("WB-2", "รอบ INTEGRITY (sold ≠ count SOLD) ⇒ willBlock [] ทั้งใน preview และ IMPACT_UNRESOLVED.details.report · รอบกระทบปกติใน details.report มี willBlock ไม่ว่าง", async () => {
    needSetup();
    const v = await mkVes("WB2", { muts: [rm("S3/ล่าง")] }); const vid = v2of(v).versionId;
    const bad = await mkDep(v, { date: "2027-05-10" }), imp = await mkDep(v, { date: "2027-05-11", st: { "S3/ล่าง": "SOLD" } });
    await pool.query(`UPDATE "TripDeparture" SET sold = 1 WHERE id = $1`, [bad.id]);
    const p = repOf(okR(await preview(vid), "preview")); const dr = repOf(failR(await publish(vid, { token: await tokenOf(vid) }), "IMPACT_UNRESOLVED", "ไม่ตรึง"));
    eq([entryOf(p, bad.id).reason, asArr(entryOf(p, bad.id).willBlock).length, asArr(entryOf(dr, bad.id).willBlock).length, asArr(entryOf(dr, imp.id).willBlock).map((x) => x.tripUnitId)], ["INTEGRITY", 0, 0, [imp.units["S3/บน"]]], "willBlock");
  });
  await st2("CT-1", "createCabinType รหัสซ้ำข้ามขอบเขตทั้งสองทิศ: ใช้ร่วม QA → เฉพาะเรือ QA ⇒ DUPLICATE_CODE · เฉพาะเรือ QB → ใช้ร่วม QB ⇒ DUPLICATE_CODE · ไม่มีแถวใหม่ · ตัวควบคุม: เฉพาะเรือ QC ได้", async () => {
    needSetup(); const v = await mkVes("CT1", { spec: SM(["S1"]) });
    const nt = (code: string, vesselId: string | null): Rec => ({ unitId: uA, vesselId, code, name: { th: `ประเภท ${code}`, en: `Type ${code}` }, photoFileIds: [], sortOrder: 1 });
    const qa = `Q${hex(1).toUpperCase()}`.slice(0, 3), qb = `R${hex(1).toUpperCase()}`.slice(0, 3);
    okR(await ves("createCabinType", OA(), nt(qa, null)), "ใช้ร่วม");
    okR(await ves("createCabinType", OA(), nt(qb, v.vessel)), "เฉพาะเรือ");
    const n0 = await n1(`SELECT count(*)::int AS n FROM "VesselCabinType" WHERE "unitId" = $1 AND code = ANY($2::text[])`, [uA, [qa, qb]]);
    failR(await ves("createCabinType", OA(), nt(qa, v.vessel)), "DUPLICATE_CODE", "เฉพาะเรือซ้ำรหัสใช้ร่วม");
    failR(await ves("createCabinType", OA(), nt(qb, null)), "DUPLICATE_CODE", "ใช้ร่วมซ้ำรหัสเฉพาะเรือ");
    eq(await n1(`SELECT count(*)::int AS n FROM "VesselCabinType" WHERE "unitId" = $1 AND code = ANY($2::text[])`, [uA, [qa, qb]]), n0, "ไม่มีแถวใหม่");
    okR(await ves("createCabinType", OA(), nt("QCC", v.vessel)), "ตัวควบคุม");
  });
  await st2("CT-2", "r5 updateCabinType รหัสซ้ำสองทิศ: เฉพาะเรือ A (รหัส X) เปลี่ยนเป็นใช้ร่วม (vesselId null) ขณะเรือ B มีเฉพาะเรือรหัส X ⇒ DUPLICATE_CODE ไม่เขียน · แก้ชื่อ/ราคาแถวเดิมโดยไม่เปลี่ยนรหัส ⇒ ok (ไม่ชนตัวเอง) · ทิศเดิม: เฉพาะเรือเปลี่ยนรหัสไปชนใช้ร่วม ⇒ DUPLICATE_CODE", async () => {
    needSetup(); const a = await mkVes("CT2A", { spec: SM(["S1"]) }), b = await mkVes("CT2B", { spec: SM(["S1"]) });
    const nt = (code: string, vesselId: string | null): Rec => ({ unitId: uA, vesselId, code, name: { th: `ประเภท ${code}`, en: `Type ${code}` }, photoFileIds: [], sortOrder: 1 });
    const x = `X${hex(1).toUpperCase()}`, sh = `Y${hex(1).toUpperCase()}`;
    const ia = String(okR(await ves("createCabinType", OA(), nt(x, a.vessel)), "A").id); okR(await ves("createCabinType", OA(), nt(x, b.vessel)), "B (เฉพาะเรือคนละลำ รหัสเดียวกัน)");
    okR(await ves("createCabinType", OA(), nt(sh, null)), "ใช้ร่วม");
    const ua = async (id: string) => (await q<{ u: string }>(`SELECT to_char("updatedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS u FROM "VesselCabinType" WHERE id = $1`, [id]))[0]?.u ?? "";
    const row = async (id: string) => fmt((await q(`SELECT "vesselId", code, name, "basePriceMinor" FROM "VesselCabinType" WHERE id = $1`, [id]))[0]);
    const r0 = await row(ia);
    failR(await ves("updateCabinType", OA(), { unitId: uA, cabinTypeId: ia, expectedUpdatedAt: await ua(ia), vesselId: null }), "DUPLICATE_CODE", "เป็นใช้ร่วมชนเฉพาะเรือ B");
    eq(await row(ia), r0, "ไม่เขียน");
    okR(await ves("updateCabinType", OA(), { unitId: uA, cabinTypeId: ia, expectedUpdatedAt: await ua(ia), name: { th: "ชื่อใหม่", en: "New" }, basePriceMinor: 123_400 }), "แก้ชื่อ/ราคา (ไม่ชนตัวเอง)");
    const r1 = await row(ia);
    failR(await ves("updateCabinType", OA(), { unitId: uA, cabinTypeId: ia, expectedUpdatedAt: await ua(ia), code: sh }), "DUPLICATE_CODE", "ทิศเดิม: เฉพาะเรือชนใช้ร่วม");
    eq(await row(ia), r1, "ไม่เขียน (ทิศเดิม)");
  });
  await st2("PD-5", "r5 stillImpacted เมื่อไม่มีเวอร์ชันเป้าหมายของวันนั้น: v1 PUBLISHED เริ่ม 06-01 · D (05-10) ชี้ v1 · v2 (เริ่ม 06-10) บันทึกตรึง D ใน impactReport (ฟิกซ์เจอร์ · E(05-10) ไม่มี) ⇒ D อยู่ใน pinnedDepartures stillImpacted true · ตัวควบคุม: D2 (06-20 · ตรึงเหมือนกัน · v2 = สำเนา v1 ไม่กระทบ) ⇒ false", async () => {
    needSetup();
    const v = await mkVes("PD5", { spec: SM(["S1"]), eff1: "2027-06-01" });
    const d = await mkDep(v, { date: "2027-05-10" }), d2 = await mkDep(v, { date: "2027-06-20" });
    const entry = (id: string, date: string) => ({ departureId: id, localDate: date, fromVersionId: v.v1.versionId, action: "PIN", reason: "SHOP", affected: [], blockedUnitIds: [] });
    const v2 = await mkDraft(v, v.v1.versionId, 2, "2027-06-10", []);
    await pool.query(`UPDATE "VesselDeckPlanVersion" SET "impactReport" = $2::jsonb WHERE id = $1`, [v2.versionId, JSON.stringify({ departures: [entry(d.id, d.date), entry(d2.id, d2.date)], warnings: [] })]);
    await pool.query(pubSql(v2.versionId, "2027-06-10"));
    const r = okR(await pinnedOf(v.vessel), "getVessel");
    eq([pdOne(r, d.id).stillImpacted, pdOne(r, d2.id).stillImpacted], [true, false], "stillImpacted (ไม่มีเป้าหมาย · ตัวควบคุม)");
  });
  groupLine("PD");

  // ═══════════════ G setResourceActive (OQ14) ═══════════════
  section("G", "setResourceActive(false) บน BOAT ที่ผูกเรือ ACTIVE ⇒ RESOURCE_IN_USE");
  const mkRes = async (kind = "BOAT") => { const id = rid("res"); await insertRow(pool, "TripResource", { id, tenantId: tA, unitId: uA, kind, name: `QC ${kind}`, active: true, updatedAt: nowD() }); return id; };
  const setAct = async (resourceId: string, active: boolean) => { const f = RESI.mod?.setResourceActive; if (typeof f !== "function") throw new AssertFail("resources.ts ไม่มี setResourceActive"); return call(f as AnyFn, "setResourceActive", [OA(), { unitId: uA, resourceId, active }]); };
  await st("G-1", "ตัวควบคุม: BOAT ที่ไม่ผูกเรือ ⇒ ปิดใช้ได้ (ok · active false) · VAN ⇒ ได้", async () => {
    needSetup(); const a = await mkRes(), b = await mkRes("VAN");
    okR(await setAct(a, false), "BOAT"); okR(await setAct(b, false), "VAN");
    eq(await n1(`SELECT count(*)::int AS n FROM "TripResource" WHERE id = ANY($1::text[]) AND active`, [[a, b]]), 0, "ปิดแล้ว");
  });
  await st2("G-2", "BOAT ผูกเรือ ACTIVE ⇒ RESOURCE_IN_USE · ทรัพยากรยัง active", async () => {
    needSetup(); const r = await mkRes(); await mkVes("G2", { spec: SM(["S1"]), resourceId: r });
    failR(await setAct(r, false), "RESOURCE_IN_USE", "ผูกเรือ");
    eq(await n1(`SELECT count(*)::int AS n FROM "TripResource" WHERE id = $1 AND active`, [r]), 1, "ยัง active");
  });
  await st2("G-3", "BOAT ผูกเรือ ARCHIVED ⇒ ปิดใช้ได้ (ok)", async () => {
    needSetup(); const r = await mkRes(); await mkVes("G3", { spec: SM(["S1"]), resourceId: r, status: "ARCHIVED" });
    okR(await setAct(r, false), "เรือ ARCHIVED");
    if (!A2) nb("คู่กับ G-2");
  });
  groupLine("G");

  // ═══════════════ K หนี้ M4 แบบ MJ-6 ═══════════════
  section("K", "การจองที่ถือเตียง (tripUnitId / BERTH / CABIN) บนรอบที่ร้านยกเลิก ⇒ ย้ายวันไม่ได้ (MOVE_TARGET_INVALID) · ทัวร์ธรรมดาเดิมทุกประการ · snapshot ไม่เปลี่ยน");
  const TR = TRI.mod;
  const NOW0 = new Date("2027-03-01T03:00:00.000Z"), NOW_C = new Date("2027-04-15T05:00:00.000Z"), NOW_M = new Date("2027-04-15T06:00:00.000Z");
  const RACHA = (FX as unknown as Rec).PRODUCT_RACHA as Rec;
  type KShop = { t: string; u: string; owner: string; prod: { id: string; opt: string; adult: string } };
  let KS: KShop | null = null; let KERR = "";
  const tfn = (name: string): AnyFn => { const f = TR?.[name]; if (typeof f !== "function") throw new AssertFail(`facade trips ไม่มี ${name} (${TRI.err.slice(0, 80)})`); return f as AnyFn; };
  const tcall = async (name: string, ...a: unknown[]): Promise<Rec> => { try { return asRec(await tfn(name)(...a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  try {
    if (DBOK && !setupErr && TR) {
      const t = rid("tK"), u = rid("uK"); await insertRow(pool, "Tenant", { id: t, name: "ทดสอบ L1.2a2 K", slug: `${SLUG}${STAMP}-k`, updatedAt: nowD() }); tenantIds.push(t);
      await insertRow(pool, "BusinessUnit", { id: u, tenantId: t, type: "TRIPS", name: "หน่วย K", slug: `${SLUG}k-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: nowD() });
      await mkUser("ok", t, "OWNER", ["*"], {});
      const setS = SETI.mod?.setSettings as AnyFn | undefined; if (typeof setS !== "function") throw new Error(`settings ไม่มี setSettings (${SETI.err.slice(0, 60)})`);
      const sr = R(await setS({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U.ok }, { tenantId: t }, [{ key: "trips.tax.vatRegistered", scope: "UNIT", scopeId: u, value: { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 } }, { key: "trips.pay.depositPct", scope: "UNIT", scopeId: u, value: 30 }, { key: "trips.pay.balanceDueDaysBefore", scope: "UNIT", scopeId: u, value: 20 }], { ackLegalWarn: true }));
      if (sr.ok !== true) throw new Error(`setSettings: ${fmt(sr)}`);
      const pid = rid("pK"), opt = rid("oK");
      await insertRow(pool, "TripProduct", { id: pid, tenantId: t, unitId: u, slug: `l12a2k-${STAMP}`.toLowerCase(), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: "ทดสอบ K", en: "Test K" }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, updatedAt: nowD() });
      await insertRow(pool, "TripOption", { id: opt, tenantId: t, unitId: u, productId: pid, name: JSON.stringify({ th: "ร่วมกลุ่ม", en: "Join-in" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: nowD() });
      const pt: Record<string, string> = {};
      for (const [i, code] of ["ADULT", "CHILD", "INFANT"].entries()) { const id = rid(`pt${code}`); await insertRow(pool, "TripPaxType", { id, tenantId: t, unitId: u, productId: pid, code, label: JSON.stringify({ th: code, en: code }), countsCapacity: code !== "INFANT", active: true, sortOrder: i, updatedAt: nowD() }); pt[code] = id; }
      for (const [code, amount] of [["ADULT", Number(RACHA.adultSatang)], ["INFANT", 0]] as const) await insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: t, unitId: u, productId: pid, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amount, weekdayMask: null, priority: 0, updatedAt: nowD() });
      KS = { t, u, owner: "ok", prod: { id: pid, opt, adult: pt.ADULT ?? "" } };
    } else KERR = TR ? "ฐาน/ร้านไม่พร้อม" : `ไม่มีโมดูล trips (${TRI.err.slice(0, 80)})`;
  } catch (e) { KERR = errMsg(e); console.log(`  ⚠️ ฟิกซ์เจอร์ K: ${KERR}`); }
  const needK = (): KShop => { needSetup(); if (!KS) throw new AssertFail(`ฟิกซ์เจอร์ K: ${KERR}`); return KS; };
  let kseq = 0;
  const kDep = async (s: KShop, date: string) => { const id = rid("dK"); const startsAt = new Date(new Date(`${date}T08:00:00+07:00`).getTime() + (kseq++) * 60_000);
    await insertRow(pool, "TripDeparture", { id, tenantId: s.t, unitId: s.u, productId: s.prod.id, optionId: s.prod.opt, scheduleId: null, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 8 * 3_600_000), status: "OPEN", capacity: 30, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: nowD() }); return id; };
  const kBook = async (s: KShop, dep: string): Promise<string> => {
    const ctx = { tenantId: s.t, unitId: s.u, channel: "COUNTER", actor: { kind: "STAFF", userId: U[s.owner] ?? "" }, now: NOW0, locale: "th" };
    const lines = [{ productKind: "TRIP", unitId: s.u, productId: s.prod.id, slotId: dep, optionId: s.prod.opt, pax: [{ paxTypeId: s.prod.adult, qty: 1 }], extras: [] }];
    const qt = await tcall("quoteTrips", ctx, { lines }, {}); if (qt.ok !== true) throw new AssertFail(`quoteTrips: ${fmt(qt)}`); const qv = R(qt.value);
    const r = await tcall("bookTripsNow", ctx, { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `n${hex(6)}`, booker: { name: "ลูกค้าทดสอบ K", phone: `08${String(10_000_000 + kseq * 7919).slice(-8)}` }, pay: { method: "PAY_LATER" } }, {});
    if (r.ok !== true) throw new AssertFail(`bookTripsNow: ${fmt(r)}`); return String(asArr(r.value)[0]?.bookingId ?? "");
  };
  const kCancel = async (s: KShop, dep: string) => { const v = Number((await depRow(dep)).version); const r = await tcall("cancelDepartureWithBookings", { tenantId: s.t, actorUserId: U[s.owner] ?? "" }, { unitId: s.u, departureId: dep, expectedVersion: v, kind: "EXTERNAL", reason: "คลื่นลมแรง ประกาศเตือนภัย", confirmBookings: 1, idempotencyKey: `cd${hex(6)}` }, { now: NOW_C }); if (r.ok !== true) throw new AssertFail(`ยกเลิกรอบ: ${fmt(r)}`); };
  const kMove = async (s: KShop, bookingId: string, target: string) => { const ver = Number((await q<{ v: number }>(`SELECT version AS v FROM "TripBooking" WHERE id = $1`, [bookingId]))[0]?.v ?? 0);
    return tcall("resolveCancelledBooking", { tenantId: s.t, actorUserId: U[s.owner] ?? "" }, { unitId: s.u, bookingId, expectedVersion: ver, choice: "MOVE", targetDepartureId: target, consent: { channel: "PHONE", at: new Date(NOW_M.getTime() - 600_000).toISOString(), note: "ลูกค้ายินยอมย้ายวันทางโทรศัพท์ ทดสอบ a2" }, idempotencyKey: `mv${hex(6)}` }, { now: NOW_M }); };
  const tags = (r: Rec): string[] => [String(r.code ?? ""), String(R(r.details).reason ?? ""), String(r.reason ?? "")];
  const bookingFp = async (id: string) => (await q<{ h: string }>(`SELECT md5(b."policySnapshot"::text || b."departureId" || coalesce((SELECT string_agg(row_to_json(i)::text, '|' ORDER BY i.id) FROM "TripBookingItem" i WHERE i."bookingId" = b.id), '')) AS h FROM "TripBooking" b WHERE b.id = $1`, [id]))[0]?.h ?? "";
  /** การจองทัวร์บนรอบ D (ขายจริงผ่าน bookTripsNow) → ฟิกซ์เจอร์: รอบเป็น Liveaboard (vessel + ผัง) · snapshot.deckPlanVersionId = ผังตอนขาย · เพิ่มบรรทัด BERTH/tripUnitId ตามที่ระบุ */
  const kSetup = async (o: { berth?: "BERTH" | "CABIN" | "UNIT" | null; ves?: Ves | null; dates?: [string, string] }) => {
    const s = needK(); const [d1, d2] = [await kDep(s, o.dates?.[0] ?? "2027-04-20"), await kDep(s, o.dates?.[1] ?? "2027-04-21")];
    const b = await kBook(s, d1);
    if (o.ves) {
      await pool.query(`UPDATE "TripDeparture" SET "vesselId" = $2, "deckPlanVersionId" = $3 WHERE id = ANY($1::text[])`, [[d1, d2], o.ves.vessel, o.ves.v1.versionId]);
      await pool.query(`UPDATE "TripBooking" SET "policySnapshot" = jsonb_set("policySnapshot", '{deckPlanVersionId}', to_jsonb($2::text)) WHERE id = $1`, [b, o.ves.v1.versionId]);
    }
    if (o.berth) await insertRow(pool, "TripBookingItem", { id: rid("bi"), tenantId: s.t, unitId: s.u, bookingId: b, departureId: d1, kind: o.berth === "UNIT" ? "SEAT" : o.berth, tripUnitId: o.berth === "CABIN" ? null : rid("tu"), qty: o.berth === "UNIT" ? 0 : 1, unitPriceMinor: 0, amountMinor: 0, amountSatang: 0, vatSatang: 0, taxKind: "NONE", priceSource: "QC", active: true, updatedAt: nowD() });
    await kCancel(s, d1);
    return { s, d1, d2, b };
  };
  await st("K-1", "ตัวควบคุม: การจองทัวร์ธรรมดา (ไม่มีเตียง) บนรอบที่ร้านยกเลิก ⇒ ย้ายวันไป D2 ได้ (ok · พฤติกรรมเดิม T1.6)", async () => {
    const { s, d2, b } = await kSetup({});
    const r = await kMove(s, b, d2); ok(r.ok === true, `ย้าย: ${fmt(r)}`);
    eq((await q<{ d: string }>(`SELECT "departureId" AS d FROM "TripBooking" WHERE id = $1`, [b]))[0]?.d, d2, "ย้ายแล้ว");
  });
  const kVes = async () => { needSetup(); if (!KS) throw new AssertFail(`ฟิกซ์เจอร์ K: ${KERR}`); return mkVes("KV", { t: KS.t, u: KS.u, spec: SM(["S1"]) }); };
  await st2("K-2", "MJ-6: การจองที่มีบรรทัด BERTH (tripUnitId) บนรอบ Liveaboard ผังเดียวกัน (v1 ทั้งสองรอบ · snapshot v1) ⇒ MOVE_TARGET_INVALID · การจอง/บรรทัด/snapshot ไม่เปลี่ยน", async () => {
    const v = await kVes(); const { s, d2, b } = await kSetup({ berth: "BERTH", ves: v });
    const fp = await bookingFp(b);
    const r = await kMove(s, b, d2);
    ok(r.ok !== true && tags(r).includes("MOVE_TARGET_INVALID"), `ได้ ${fmt(r)}`);
    eq(await bookingFp(b), fp, "ไม่เปลี่ยน");
  });
  await st2("K-3", "MJ-6: บรรทัด kind CABIN (ไม่มี tripUnitId) ⇒ MOVE_TARGET_INVALID · บรรทัด SEAT ที่มี tripUnitId ⇒ MOVE_TARGET_INVALID", async () => {
    const v = await kVes();
    const a = await kSetup({ berth: "CABIN", ves: v, dates: ["2027-04-22", "2027-04-23"] }); const r1 = await kMove(a.s, a.b, a.d2);
    const c = await kSetup({ berth: "UNIT", ves: v, dates: ["2027-04-24", "2027-04-25"] }); const r2 = await kMove(c.s, c.b, c.d2);
    eq([tags(r1).includes("MOVE_TARGET_INVALID"), tags(r2).includes("MOVE_TARGET_INVALID")], [true, true], `ผล ${fmt([r1, r2]).slice(0, 200)}`);
  });
  await st2("K-4", "MJ-6 กรณีหลังเผยแพร่: สองรอบถูกย้ายไป v2 แล้ว (snapshot v1) · การจองถือเตียง ⇒ ยังย้ายไม่ได้ (MOVE_TARGET_INVALID) · snapshot.deckPlanVersionId ยัง v1", async () => {
    needSetup(); if (!KS) throw new AssertFail(`ฟิกซ์เจอร์ K: ${KERR}`);
    const v = await mkVes("KV4", { t: KS.t, u: KS.u, spec: SM(["S1"]), muts: [add("S1", "x", "EXTRA")], pub2: true });
    const { s, d1, d2, b } = await kSetup({ berth: "BERTH", ves: v, dates: ["2027-05-20", "2027-05-21"] });
    await pool.query(`UPDATE "TripDeparture" SET "deckPlanVersionId" = $2 WHERE id = ANY($1::text[])`, [[d1, d2], v2of(v).versionId]);
    const r = await kMove(s, b, d2);
    ok(r.ok !== true && tags(r).includes("MOVE_TARGET_INVALID"), `ได้ ${fmt(r)}`);
    eq((await q<{ v: string }>(`SELECT "policySnapshot"->>'deckPlanVersionId' AS v FROM "TripBooking" WHERE id = $1`, [b]))[0]?.v, v.v1.versionId, "snapshot");
  });
  await st2("K-6", "r2 MJ-6 ทางเสนอ: bookingCancelChoiceOf (ลิ้นชัก) — การจองที่ถือเตียง ⇒ move.targets [] + noWindow true · การจองทัวร์ธรรมดาบนรอบที่ร้านยกเลิก ⇒ targets มีรอบปลายทาง (เหมือนเดิม) · ไม่เขียน", async () => {
    const v = await kVes();
    const plain = await kSetup({ dates: ["2027-04-26", "2027-04-27"] }), berth = await kSetup({ berth: "BERTH", ves: v, dates: ["2027-04-28", "2027-04-29"] });
    const f = (await tryImport("@/lib/modules/trips/cancel-departure")).mod?.bookingCancelChoiceOf; if (typeof f !== "function") throw new AssertFail("cancel-departure ไม่มี bookingCancelChoiceOf");
    const db = R(DBI.mod).prisma; if (!db) throw new AssertFail("ไม่มี prisma");
    const vm = async (x: { s: KShop; b: string }) => { const b = (await q<Rec>(`SELECT id, "departureId", version, "paidSatang", "refundedSatang", "collectMode", "agentAccountId" FROM "TripBooking" WHERE id = $1`, [x.b]))[0] ?? {};
      return R(R(await (f as AnyFn)(db, { tenantId: x.s.t, unitId: x.s.u, actorUserId: U[x.s.owner], can: () => true }, b, NOW_M, { refund: true, close: true, approve: true, execute: true })).move); };
    const fp = await bookingFp(berth.b);
    const mp = await vm(plain), mb = await vm(berth);
    ok(asArr(mp.targets).some((t) => t.id === plain.d2), `ทัวร์ธรรมดาไม่เห็นปลายทาง: ${fmt(mp)}`);
    eq([asArr(mb.targets).length, mb.noWindow], [0, true], "การจองที่ถือเตียง");
    eq(await bookingFp(berth.b), fp, "ไม่เขียน");
  });
  await st("K-5", "ℹ️ scope: snapshot.ts / cancel-departure-core.ts ไม่ต่างจาก merge-base · cancel-departure.ts แตะเฉพาะช่วง MJ-6", () => scopeInfo("K-5", () => {
    const base = git(["merge-base", "HEAD", "session/trips"]).trim();
    const ch = git(["diff", "--name-only", base, "--", `${TM}snapshot.ts`, `${TM}cancel-departure-core.ts`]).split("\n").filter(Boolean);
    if (ch.length) throw new Error(ch.join(", "));
  }));
  groupLine("K");

  // ═══════════════ E ปิดท้าย ═══════════════
  section("E", "ปิดท้าย: เครือข่าย · MV-AE ไม่ถูกแตะ (MJ-9) · ลบร้านชั่วคราว");
  await st("E-1", "[net] ทั้งชุดไม่มีการยิงเครือข่ายออก", () => { eq(NET, [], "กับดัก"); });
  await st("E-2", "MJ-9: MV-AE v2 PUBLISHED · v3 DRAFT · ลายนิ้วมือ Vessel*/TripUnit/TripDeparture ของร้าน seed เท่ากับตอนเริ่ม", async () => {
    needDb(); ok(SEED_FP, "ไม่มีลายนิ้วมือเริ่มต้น (PC-8)");
    const s = await q<{ status: string }>(`SELECT status FROM "VesselDeckPlanVersion" WHERE id = ANY($1::text[]) ORDER BY id`, [[SEED_V2, SEED_V3]]);
    eq([s.map((r) => r.status), await fpSeed()], [["PUBLISHED", "DRAFT"], SEED_FP], "seed");
  });
  await st("E-3", "[db] ลบร้านชั่วคราว (ทางหนี GUC) ⇒ ไม่เหลือร้าน/Vessel*/TripUnit/TripDeparture/ผู้ใช้ของชุด", async () => {
    const ids = [...tenantIds];
    const how = await cleanupPlans(ids); await cleanupTenants(ids); await cleanupUsers();
    eq(await n1(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]), 0, "ร้านค้าง");
    if (DBOK) { for (const t of [...TABLES, "TripUnit", "TripDeparture", "TripBooking", "TripHold"]) eq(await n1(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [ids]), 0, `${t} ค้าง`); ok(how === "GUC" || how === "", `ล้างผังด้วยทางสำรอง ${how}`); }
    eq(await n1(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]), 0, "ผู้ใช้ค้าง");
    tenantIds.length = 0;
  });
  groupLine("E");

  exitCode = cks.some((c) => c.res === "FAIL") || FIXTURE_PROBE ? 1 : 0;
  if (FIXTURE_PROBE) console.log("\n🔴 โหมดตรวจฟิกซ์เจอร์ (--fixture-probe) — ใช้ refUnits แทน unitsForVersion · ไม่ใช่ผลรับของ · exit 1");
} catch (e) {
  record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { if (tenantIds.length) await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ ลบร้านชั่วคราว: ${errMsg(e)}`); }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await qcPrisma.$disconnect().catch(() => undefined);
  await holdPool.end().catch(() => undefined);
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
if (INFO.length) console.log(`\nข้อมูล:\n${INFO.map((x) => `  · ${x}`).join("\n")}`);
console.log(`\n===== QC TRIPS L1.2 a2 · ผลกระทบ · ย้ายรอบ · ตรึง · เลิกใช้ · M4 · OQ14 =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
