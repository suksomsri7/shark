// QC — TRIPS T1.4b รอบ a · บริการจัดรถของใบรายชื่อ: «TripPickupPlan» (แผนต่อรอบ = เป้า CAS) + คอลัมน์ใหม่ของ TripVehicleRun
//      + loadVehiclePlanVM · proposeStops · saveVehiclePlan (+ ใบคนขับต่อคัน) + ต่อ manifest.ts (กลุ่ม SELF · canEditRuns · run.end)
// oracle ของผู้เขียนข้อสอบ รอบ 0 — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้เขียนข้อสอบ/ผู้คุม)
// ใบสั่ง: ledger/trips-briefs/T1.4b.md (§2 แบบข้อมูล · §2.1 บริการ · §4 สิทธิ์/ใบคนขับ · §5 หน้าสัมผัส T1.5 · §6 ตัวอย่าง)
//   + มติผู้คุมรอบ 1 (ชนะตัวใบ · ข้อความมติรายข้อ MJ-1…MJ-9 + B-m1…B-m11 ใน ledger/trips-briefs/reviews/T1.4b-brief-review.md)
//   + มติผู้คุมรอบ 2 (รับ ledger/design-trips/12c-runs-editor.md §5 ทั้ง 7 รายการ: reminder · bookings · savedAt/savedByName + unassigned[].createdAt
//     · runs[].assigned/active · รายละเอียดรอบที่ชนของ RESOURCE_CLASH · proposeStops time:null + source · INVALID_INPUT มี path)
//   + หน้าสัมผัสของ T1.5 รอบ c: git show origin/wip/trips-t1.5:ledger/trips-briefs/T1.5.md :28 :68 :72–:73
//
// กลุ่ม (ป้าย: [pure] [service] [db] [code]):
//   PC ตัวควบคุม + positive control (เขียวก่อนมีงาน)   P0 ของเดิมไม่เปลี่ยน (เขียวก่อนมีงาน และต้องเขียวหลังมีงาน)
//   MG migration   SV บันทึกแผน   ST การจองค้าง   RS ทรัพยากร   CC ยิงพร้อมกัน   LD ตัวโหลด (สแนปช็อต)   RM ข้อความเตือน
//   PS proposeStops   VM ข้อมูลที่จอต้องการ (12c §5 + ใบรายชื่อ)   PM สิทธิ์/การแยก   PD ข้อมูลส่วนบุคคล   T5 หน้าสัมผัส T1.5c   SD seed (MJ-7)
//   กลุ่มที่ของยังไม่มี ⇒ แดงข้อเดียว "<กลุ่ม>-0 ยังไม่สร้าง" (notBuilt) · ข้อสอบ/ฟิกซ์เจอร์พัง ⇒ broken (PC-* · *-X · FATAL)
//
// ═══ "สัญญาชื่อ" (ใบ/มติไม่ได้ตรึง ⇒ ข้อสอบตรึงค่าที่สมเหตุผลที่สุด · ผู้คุมรับ/แก้) ═══
//   N-1 ทุกบริการ (ctx {tenantId, actorUserId}, input, opts?: { now?: Date }) ผ่าน facade `@/lib/modules/trips` · คืน {ok:true, …} / {ok:false, code, message?, reason?, path?}
//       ผลสำเร็จอ่านได้ทั้งแบบแบน ({ok, version, …}) หรือห่อ ({ok, value|vm: {…}}) · reason/path อยู่บนสุดหรือใน details ก็ได้ (ค่าตรึง ที่ตั้งไม่ตรึง)
//   N-2 รหัสผิดพลาด (VEHICLE_PLAN_ERRORS ⊇): INVALID_INPUT STALE BAD_STATE RESOURCE_KIND DUPLICATE_RUN RESOURCE_CLASH FORBIDDEN NOT_FOUND
//       reason ของ INVALID_INPUT: UNKNOWN_RUN RUN_RESOURCE_CHANGED (MJ-1) · UNKNOWN_BOOKING (MJ-2) · DUPLICATE_STOP (ใบ §2.1 + MINOR รถ∩มาเอง) · PICKUP_AFTER_DEPART (B-m7)
//       รถปิดใช้ ⇒ RESOURCE_KIND | RESOURCE_INACTIVE (รหัสเดิมของ checkResources) · รถหน่วย/ร้านอื่น ⇒ NOT_FOUND | INVALID_INPUT (ไม่บอกว่ามีอยู่)
//       idempotencyKey เดิม เนื้อต่าง ⇒ INVALID_INPUT (ใบ §2.1 ②) · path = "runs[i].stops[j].time" แบบนี้ (12c §5 ข้อ 9)
//   N-3 saveVehiclePlan ผล: { version, replayed, warnings: { SEAT_OVER: {runId, people, seats}[], DROPPED_STALE: n, AFTER_REMINDER?: {changed: n} } }
//       ไม่มีเตือน ⇒ SEAT_OVER [] · DROPPED_STALE 0 · AFTER_REMINDER ไม่มี/null · replay ⇒ warnings ว่างแบบเดียวกัน (B-m5)
//       RESOURCE_CLASH ⇒ { resourceId, clash: { localDate, productTitle, timeText } } (12c §5 ข้อ 6 · รูปเดียวกับที่ DepartureDialogs ใช้)
//   N-4 loadVehiclePlanVM vm ⊇ { version, plan:{version, savedAt: ISO|null, savedByName: string|null}, departure:{localDate, departTime "HH:MM", status},
//       vans:{id,name,seats,assigned}[], runs:{id,resourceId,vehicleName,seats,driverName,endPlace,endTime,stops,people,over,assigned,active}[], self: RunStop[],
//       unassigned:{bookingId,code,bookerName,seats,hint,zoneId,createdAt}[], stale:{runId|null, bookingId}[],
//       defaults:{ stops: Proposal[] (ทุกการจองใน M), self:{time, place} }, reminder:{windowFrom ISO, started}, bookings: Record<bookingId,{code,bookerName,seats,pax,zoneId,zoneLabel,hint}> }
//   N-5 proposeStops (pure): proposeStops({ departTime "HH:MM", meetingPoint: string|null, zones: PickupZoneDTO[] (รูปของ pickup-core), bookings: {bookingId, code, zoneId|null, hint|null}[] })
//       → Proposal[] = { bookingId, time: "HH:MM"|null, place: string, source: "ZONE"|"FIRST_ZONE"|"SELF"|"NONE" }[] เรียงเวลา → code (null ท้าย)
//       ไม่มีโซน/โซนไม่รู้จัก/ปิด ⇒ time null (B-m8 ชนะตัวใบ :27 "โซน ZONE แรก") · dayBefore ⇒ time null source ZONE (B-m7) · โซน SELF ⇒ source SELF เวลา MEET
//       defaults.self = { time: MEET ของโซน SELF แรก (ไม่มี ⇒ เวลาออก), place: meetingPoint สินค้า ?? ชื่อโซน SELF (MJ-6) }
//   N-6 ใบคนขับ (ใบ §4 · รอบ a "vehicle-plan.ts … ใบคนขับ"): loadDriverSheetVM(ctx, {unitId, departureId, runId}, opts) → vm { departure, run{vehicleName, driverName, endPlace, endTime},
//       stops:{time, place, note, bookerName, pax}[], version } · สิทธิ์ = สิทธิ์พิมพ์เดิม (departure.view ∧ passenger.view) · ไม่มี code/เบอร์/เอกสาร/เงิน/สุขภาพ ในก้อน (ไม่ใช่แค่ซ่อน)
//   N-7 audit trips.runs.saved: after ⊆ { departureId version runs stops self removedRuns droppedStale afterReminder } (ใบ §2.1 + ตัวนับ MJ-5) · ค่าเป็นจำนวน/id เท่านั้น
//   N-8 manifest VM (ORACLE-EDIT t1.4 คู่กัน): + reminder (บังคับ) + plan (ทางเลือก) · totals.pickup.selfPeople · กลุ่ม {kind "SELF", key "self"} ระหว่าง RUN กับ UNASSIGNED
//       · run.end = {place, time}|null · flags.canEditRuns = departure.view ∧ passenger.view ∧ departure.edit · ข้อความ manifest.group.self (th/en) · manifest.group.unassigned ไม่มี "มาเอง"
//   N-9 migration `prisma/migrations/20270208000000_trips_t14b/{migration.sql, down.sql}` (หลัง 20270207000000_trips_t15 ของ T1.5) · ตาราง "TripPickupPlan"
//       คอลัมน์ ⊇ id tenantId unitId departureId version selfStops lastIdemKey lastIdemHash updatedById updatedAt · UNIQUE (tenantId, departureId) · CHECK version >= 0
//       TripVehicleRun + driverName endPlace endTime (+ sortOrder ทางเลือก B-m1) + CHECK + UNIQUE (tenantId, departureId, resourceId)
//
// 🔴 นาฬิกา: บริการรับ opts.now = NOW0 (2027-03-01 10:00 ไทย) · หลังเวลาเตือน = AFTER_REM · ร้านชั่วคราว slug `trips-t14b-*` (ผู้ใช้ `trips-t14b-*@qc.invalid`) ลบใน finally + กวาดค้างตอนเริ่ม
// 🔴 MJ-7: ข้อสอบนี้ไม่แตะรอบ seed ร่วม · ฟิกซ์เจอร์ทั้งหมดอยู่บนร้านชั่วคราว (seed ของร้าน andaman-dive อ่านอย่างเดียวในกลุ่ม SD)
// 🔴 ตัวแทรก LD: ครอบ pg.Client.prototype.query ชั่วคราว (เฉพาะไคลเอนต์ของ Prisma — ไม่ใช่ pool ของข้อสอบ) ⇒ แทรกการบันทึกก่อนคำสั่ง SQL ลำดับที่ k ของตัวโหลด · ถอดใน finally
// 🔴 fetch ออกนอกเครื่องถูกปิด · ห้ามรันพร้อมข้อสอบ TRIPS อื่นบนฐานเดียวกัน
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-t1.4b.mts   (ห้าม timeout ครอบ · ห้าม kill กลางคัน)
// ผลที่ถูกต้องก่อนมีงาน T1.4b: PC + P0 เขียว · กลุ่มอื่นแดง "ยังไม่สร้าง" · พัง 0
// ── รอบตรวจซ้ำ (9 ธ.ค. · มติผู้คุมรอบ 3 + รอบ 4): ORACLE-EDIT PS-6 VM-3 SD-1 (ติดป้ายในข้อ) · เพิ่ม P0-6 · กลุ่ม ZB AR DR IA CL PX R4
//    ตัวดักรหัสผิดพลาดของ Prisma (SNIFF) สำหรับ CL/R4-6 · ฟิกซ์เจอร์เพิ่มอยู่เดือน มิ.ย. 2027 · seed ของใบนี้อ่านจาก trips-fixture SHOP_RUNS
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import * as FX from "./trips-fixture.mjs";

const LABEL = "qc-trips-t1.4b";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;

const REAL_FETCH = globalThis.fetch;
const BLOCKED: string[] = [];
globalThis.fetch = (async (input: Any, init?: Any): Promise<Response> => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : String(input?.url ?? "");
  let host = ""; try { host = new URL(url).hostname; } catch { /* */ }
  if (host === "127.0.0.1" || host === "localhost" || host.endsWith(".neon.tech")) return REAL_FETCH(input, init);
  BLOCKED.push(host.slice(0, 80));
  return new Response(JSON.stringify({ message: "blocked by qc" }), { status: 503, headers: { "content-type": "application/json" } });
}) as typeof fetch;

import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
const qcPrisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
(globalThis as unknown as { prisma?: unknown }).prisma = qcPrisma;

// ═══════════════ harness (แบบ qc-trips-t1.10a) ═══════════════
type Res = "PASS" | "FAIL" | "SKIP";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
const NB = "ยังไม่สร้าง (not built)";
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 280);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 360); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${res !== "PASS" && why ? ` — ${why}` : ""}`);
};
class Skip extends Error {}
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  try { await fn(); record(id, name, "PASS", ""); } catch (e) { if (e instanceof Skip) record(id, name, "SKIP", e.message); else record(id, name, "FAIL", e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`); }
};
const INFO: string[] = [];
const group = async (g: string, title: string, need: () => string | null | Promise<string | null>, body: () => Promise<void>) => {
  console.log(`\n── ${g}: ${title} ──`);
  let miss: string | null = null;
  try { miss = await need(); } catch (e) { miss = errMsg(e); }
  if (miss) { record(`${g}-0`, `${title} — ยังไม่สร้าง`, "FAIL", `${NB}: ${miss}`); return; }
  try { await body(); } catch (e) { record(`${g}-X`, "กลุ่มล้มกลางทาง", "FAIL", errMsg(e)); }
};
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const num = (v: unknown): number => Number(v);
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const stripSqlComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/--[^\n]*/g, "");
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `t14bqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-t14b-";
const EMAIL_PREFIX = "trips-t14b-";
const HOUR = 3_600_000;
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const NOW0 = BKK("2027-03-01", "10:00");
const keysDeep = (v: unknown, out = new Set<string>()): Set<string> => {
  if (Array.isArray(v)) for (const x of v) keysDeep(x, out);
  else { const r = asRec(v); if (r) for (const [k, x] of Object.entries(r)) { out.add(k); keysDeep(x, out); } }
  return out;
};
const flat = (o: unknown, p = ""): [string, unknown][] => { const r = asRec(o); return r ? Object.entries(r).flatMap(([k, v]) => (asRec(v) ? flat(v, `${p}${k}.`) : [[`${p}${k}`, v] as [string, unknown]])) : []; };

// ═══════════════ สเปก ═══════════════
const MOD = "src/lib/modules/trips/";
const SVC = MOD + "vehicle-plan.ts";
const CORE = MOD + "vehicle-plan-core.ts";
const MIG_NAME = "20270208000000_trips_t14b";
const MIG_DIR = `prisma/migrations/${MIG_NAME}`;
const T15_MIG = "20270207000000_trips_t15";
const FACADE = ["loadVehiclePlanVM", "saveVehiclePlan", "proposeStops", "VEHICLE_PLAN_ERRORS", "DRIVER_NAME_MAX"];
const ERR_CODES = ["INVALID_INPUT", "STALE", "BAD_STATE", "RESOURCE_KIND", "DUPLICATE_RUN", "RESOURCE_CLASH", "FORBIDDEN", "NOT_FOUND"];
const STOP_KEYS = ["bookingId", "note", "place", "time"];
const PLAN_COLS = ["id", "tenantId", "unitId", "departureId", "version", "selfStops", "lastIdemKey", "lastIdemHash", "updatedById", "updatedAt"];
const AUDIT_AFTER_OK = new Set(["departureId", "version", "runs", "stops", "self", "removedRuns", "droppedStale", "afterReminder"]);
const DEPART = "08:00";

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 12 });
const OWN_CLIENTS = new WeakSet<object>();
pool.on("connect", (c) => { OWN_CLIENTS.add(c); });
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => (await pool.query<T>(sql, params)).rows;
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const cols = async (table: string) => q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [table]);
const colCache = new Map<string, ColRow[]>();
const colsC = async (t: string) => { if (!colCache.has(t)) colCache.set(t, await cols(t)); return colCache.get(t) ?? []; };
const hasTable = async (t: string) => (await cols(t)).length > 0;
const checkLits = async (table: string, col: string): Promise<string[]> => {
  const rows = await q<{ def: string }>(`SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace WHERE c.contype = 'c' AND n.nspname = current_schema() AND t.relname = $1`, [table]);
  for (const r of rows) if (r.def.includes(`"${col}"`) || new RegExp(`\\b${col}\\b`).test(r.def)) { const l = [...r.def.matchAll(/'((?:[^']|'')*)'::/g)].map((m) => m[1] ?? ""); if (l.length) return l; }
  return [];
};
async function insertRow(table: string, vals: Rec): Promise<string> {
  const cs = await colsC(table);
  if (!cs.length) throw new AssertFail(`ไม่มีตาราง ${table}`);
  const v: Rec = { ...vals };
  const names = new Set(cs.map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of cs) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    if (t === "text" || t.startsWith("character")) { const l = await checkLits(table, c.column_name); v[c.column_name] = l[0] ?? `qc${hex(4)}`; continue; }
    v[c.column_name] = ["integer", "bigint", "numeric", "double precision", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? "2027-01-01 00:00:00" : t === "date" ? "2027-03-01" : null;
  }
  const keys = Object.keys(v);
  await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => v[k]));
  return String(v.id ?? "");
}
async function tablesWithTenant(): Promise<string[]> {
  const rows = await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`);
  return rows.map((r) => r.t).filter((t) => t !== "Tenant");
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  let pending = await tablesWithTenant();
  for (let pass = 0; pass < 14 && pending.length; pass++) {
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
    for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } }
    await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]);
  } catch (e) { console.log(`  ⚠️ ลบ user: ${errMsg(e)}`); }
}

// ═══════════════ ตัวแทรกระดับ pg (LD · MJ-4) ═══════════════
type Hook = { at: number; seen: number; fired: boolean; busy: boolean; fire: () => Promise<void>; done: Promise<void> | null };
let HOOK: Hook | null = null;
let HOOK_TICKS = 0;
const ORIG_QUERY = pg.Client.prototype.query;
// รอบตรวจซ้ำ (T5-7): ตัวดักรหัสผิดพลาดของคำสั่ง Prisma (ไม่ใช่ pool ของข้อสอบ) — เห็น 40P01 ที่บริการลองใหม่เงียบ ๆ ด้วย · ไม่เปลี่ยนผลของคำสั่ง
let SNIFF: string[] | null = null;
const sniffArgs = (a: unknown[]): unknown[] => {
  const i = a.findIndex((x) => typeof x === "function");
  if (!SNIFF || i < 0) return a;
  const cb = a[i] as AnyFn; const b = [...a];
  b[i] = function (this: unknown, err: unknown, ...rest: unknown[]) { if (err && SNIFF) SNIFF.push(String((err as { code?: string }).code ?? "ERR")); return cb.call(this, err, ...rest); };
  return b;
};
const sniffRes = <T,>(r: T): T => { if (SNIFF && r && typeof (r as { then?: unknown }).then === "function") (r as unknown as Promise<unknown>).then(undefined, (e: unknown) => { if (SNIFF) SNIFF.push(String((e as { code?: string })?.code ?? "ERR")); }); return r; };
(pg.Client.prototype as Any).query = function (this: object, ...a0: unknown[]) {
  const h = HOOK;
  if (OWN_CLIENTS.has(this)) return (ORIG_QUERY as Any).apply(this, a0);
  const a = sniffArgs(a0);
  if (!h || h.busy) return sniffRes((ORIG_QUERY as Any).apply(this, a));
  HOOK_TICKS++;
  h.seen++;
  if (h.fired || h.seen !== h.at) return (ORIG_QUERY as Any).apply(this, a);
  h.fired = true; h.busy = true;
  const p = h.fire().finally(() => { h.busy = false; });
  h.done = p.catch(() => undefined);
  // แทรกการบันทึกก่อนคำสั่งนี้ · รอไม่เกิน 4 วิ (ตัวโหลดที่ถือล็อกจะไม่ค้าง — การบันทึกจบหลังตัวโหลดแทน)
  const later = Promise.race([h.done, new Promise((r) => setTimeout(r, 4000))]);
  if (a.some((x) => typeof x === "function")) { void later.then(() => (ORIG_QUERY as Any).apply(this, a)); return undefined; } // แบบ callback (pg-pool.query) — ผลไปทาง callback
  return later.then(() => (ORIG_QUERY as Any).apply(this, a));
};

const tenantIds: string[] = [];
type Actor = { role: "OWNER" | "MANAGER" | "STAFF"; userId: string };
type Bk = { id: string; code: string; dep: string; unit: string; tenant: string; pax: string[]; people: number; phone: string; booker: string };
type StopIn = { bookingId: string; place: string; note: string | null; time: string };
type RunIn = { id?: string; resourceId: string; driverName?: string | null; endPlace?: string | null; endTime?: string | null; stops: StopIn[] };

let exitCode = 1;
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const TRI = await tryImport("@/lib/modules/trips");
  const TR = TRI.mod;
  const SET = (await tryImport("@/lib/core/settings")).mod;
  const BOX = (await tryImport("@/lib/core/integrations/secret-box")).mod;
  const MANI = (await tryImport("@/lib/modules/trips/manifest")).mod;
  const NCORE = (await tryImport("@/lib/modules/trips/notify-core")).mod;
  const PKC = (await tryImport("@/lib/modules/trips/pickup-core")).mod;
  const DBM = (await tryImport("@/lib/core/db")).mod;
  const needTrips = (): Rec => { if (!TR) throw new AssertFail(`ยังไม่มีโมดูล trips (${TRI.err.slice(0, 120)})`); return TR; };
  const has = (name: string) => typeof TR?.[name] === "function";
  const fn = (name: string): AnyFn => { const f = needTrips()[name]; if (typeof f !== "function") throw new AssertFail(`${NB}: facade trips ยังไม่มี ${name}`); return f as AnyFn; };
  const call = async (name: string, ...a: unknown[]): Promise<Rec> => { const f = fn(name); try { return asRec(await f(...a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const V = (r: Rec, what: string): Rec => { ok(r.ok === true, `${what}: ${fmt(r)}`); return asRec(r.value) ?? asRec(r.vm) ?? r; };
  const reasonOf = (r: Rec) => r.reason ?? asRec(r.details)?.reason ?? null;
  const pathOf = (r: Rec) => r.path ?? asRec(r.details)?.path ?? null;
  const rej = (r: Rec, codes: string | string[], what: string, reason?: string) => {
    const cs = Array.isArray(codes) ? codes : [codes];
    ok(r.ok === false && cs.includes(String(r.code)), `${what}: ต้อง ${cs.join("|")}${reason ? ` reason ${reason}` : ""} ได้ ${fmt(r)}`);
    if (reason) eq(reasonOf(r), reason, `${what}: reason`);
  };
  const seal = (obj: Rec, aad: string): string => { const f = BOX?.sealIntegrationSecret; if (typeof f !== "function") throw new AssertFail("ไม่มี sealIntegrationSecret"); return String((f as AnyFn)(obj, aad)); };
  const maskPhone = (p: string) => String((TR?.maskPhone as AnyFn | undefined)?.(p) ?? p);

  // ── ตัวบ่งชี้ที่ปลูก ──
  const UP = STAMP.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const MK = { hotel: `Zqxhotel${STAMP}`, note: `Zqxnote${STAMP}`, drv: `Zqxdrv${STAMP}`, end: `Zqxend${STAMP}`, booker: `ผู้จอง${STAMP}`, doc: `ZQ${UP}7731`, allergy: `zqxalg${STAMP}`, self: `Zqxself${STAMP}` };
  const hits = (text: string, ms: string[]) => ms.filter((m) => m && text.includes(m)).map((m) => m.slice(0, 14));

  // ═══════════════ ร้านชั่วคราว ═══════════════
  const tA = rid("ta"), tB = rid("tb");
  const uA = rid("ua"), uA2 = rid("ua2"), uB = rid("ub");
  const U: Record<string, Actor> = {};
  let setupErr = "";
  type Prod = { id: string; opt: string; unit: string; tenant: string; adult: string };
  const PRD: Record<string, Prod> = {};
  const ZN: Record<string, string> = {};
  const ZX: Record<string, string> = {}; // โซนของหน่วยอื่น/ร้านอื่น (รอบตรวจซ้ำ ZB-4)
  const RS: Record<string, string> = {};
  const BASE_P = ["trips.departure.view", "trips.passenger.view"];
  const ctxOf = (tag: string) => { const a = U[tag]; if (!a) throw new AssertFail(`ไม่มีผู้ใช้ ${tag} (${setupErr || "ยังไม่ตั้ง"})`); return { tenantId: tag === "ob" ? tB : tA, actorUserId: a.userId }; };
  const tenantOfUnit = (u: string) => (u === uB ? tB : tA);
  const staff = (unit: string, now: Date = NOW0): Rec => ({ tenantId: tenantOfUnit(unit), unitId: unit, channel: "COUNTER", actor: { kind: "STAFF", userId: String(U[unit === uB ? "ob" : "oa"]?.userId ?? "x") }, now, locale: "th" });
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow("Tenant", { id, name: `ทดสอบ T1.4b ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, updatedAt: new Date() }); tenantIds.push(id); }
    for (const [id, t, tag] of [[uA, tA, "a"], [uA2, tA, "a2"], [uB, tB, "b"]] as const)
      await insertRow("BusinessUnit", { id, tenantId: t, type: "TRIPS", name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    const mkUser = async (tag: string, tenantId: string, role: Actor["role"], unitAccess: string[], perms: string[]) => {
      const id = rid(`u${tag}`);
      await insertRow("User", { id, email: `${EMAIL_PREFIX}${tag}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() });
      await insertRow("Membership", { id: rid(`mb${tag}`), userId: id, tenantId, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(Object.fromEntries(perms.map((p) => [p, true]))), acceptedAt: new Date(), updatedAt: new Date() });
      U[tag] = { role, userId: id };
    };
    await mkUser("oa", tA, "OWNER", ["*"], []);
    await mkUser("ob", tB, "OWNER", ["*"], []);
    await mkUser("ed", tA, "STAFF", [uA], [...BASE_P, "trips.departure.edit"]);
    await mkUser("ve", tA, "STAFF", [uA], BASE_P);
    await mkUser("en", tA, "STAFF", [uA], ["trips.departure.view", "trips.departure.edit"]);
    await mkUser("none", tA, "STAFF", [uA], []);
    await mkUser("a2", tA, "STAFF", [uA2], [...BASE_P, "trips.departure.edit"]);
    const mkProd = async (key: string, tenantId: string, unitId: string) => {
      const id = rid(`p${key}`), o = rid(`o${key}`);
      await insertRow("TripProduct", { id, tenantId, unitId, slug: `t14bqc-${key}-${STAMP}`.toLowerCase().replace(/[^a-z0-9-]/g, ""), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทดสอบ ${key}`, en: `Test ${key}` }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, updatedAt: new Date() });
      await insertRow("TripOption", { id: o, tenantId, unitId, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม", en: "Join-in" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
      const adult = await insertRow("TripPaxType", { id: rid("pt"), tenantId, unitId, productId: id, code: "ADULT", label: JSON.stringify({ th: "ผู้ใหญ่", en: "Adult" }), countsCapacity: true, active: true, sortOrder: 0, updatedAt: new Date() });
      await insertRow("TripPrice", { id: rid("pr"), tenantId, unitId, productId: id, optionId: null, paxTypeId: adult, cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: 150_000, weekdayMask: null, priority: 0, updatedAt: new Date() });
      PRD[key] = { id, opt: o, unit: unitId, tenant: tenantId, adult };
    };
    await mkProd("PA", tA, uA); await mkProd("PX", tA, uA); await mkProd("PA2", tA, uA2); await mkProd("PB", tB, uB);
    await pool.query(`UPDATE "TripProduct" SET "meetingPoint" = $2::jsonb WHERE id = $1`, [PRD.PA.id, JSON.stringify({ text: { th: `ท่าเรือ QC ${STAMP}`, en: `QC Pier ${STAMP}` } })]);
    const S = (n: string): AnyFn => { const f = SET?.[n]; if (typeof f !== "function") throw new AssertFail(`settings ไม่มี ${n}`); return f as AnyFn; };
    const VATREG = { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 };
    const PAXF = ["fullName", "nationality", "dob", "sex", "docType", "docNumber", "docExpiry", "phone", "birthPlace", "certLevel", "diveCount", "lastDiveAt", "finSize", "allergies", "pickupHotel"];
    const fields = Object.fromEntries(PAXF.map((k) => [k, k === "fullName" ? "REQUIRED" : ["pickupHotel", "docType", "docNumber", "allergies", "nationality"].includes(k) ? "OPTIONAL" : "OFF"]));
    const us = (unit: string, key: string, value: unknown): Rec => ({ key, scope: "UNIT", scopeId: unit, value });
    const ps = (k: string, key: string, value: unknown): Rec => ({ key, scope: "PRODUCT", scopeId: PRD[k].id, value });
    for (const [tid, who, changes] of [[tA, "oa", [us(uA, "trips.tax.vatRegistered", VATREG), us(uA2, "trips.tax.vatRegistered", VATREG), ps("PA", "trips.pax.fields", fields), ps("PA", "trips.pdpa.healthDataProducts", true), ps("PA", "trips.waiver.requiredFor", "NONE"), ps("PX", "trips.waiver.requiredFor", "NONE"), ps("PA2", "trips.waiver.requiredFor", "NONE")]],
      [tB, "ob", [us(uB, "trips.tax.vatRegistered", VATREG), ps("PB", "trips.waiver.requiredFor", "NONE")]]] as const) {
      const r = asRec(await S("setSettings")({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U[who].userId }, { tenantId: tid }, changes, { ackLegalWarn: true })) ?? {};
      ok(r.ok === true, `setSettings: ${fmt(r)}`);
    }
    // โซน (ตัวอย่าง ข ของใบ: ในเขต 75/50 · นอกเขต 105/25 มีค่าบวก · มาเอง 0) ผ่านบริการ T1.1
    for (const [k, z] of Object.entries({ zin: { kind: "ZONE", name: { th: `ในเขต ${STAMP}`, en: "In zone" }, pickupOffsetMin: 75, windowMin: 50, surchargeSatang: 0 },
      zout: { kind: "ZONE", name: { th: `นอกเขต ${STAMP}`, en: "Out zone" }, pickupOffsetMin: 105, windowMin: 25, surchargeSatang: 15_000 },
      zself: { kind: "SELF", name: { th: `มาเอง ${STAMP}`, en: "Own way" }, pickupOffsetMin: 0, windowMin: 0, surchargeSatang: 0 } })) {
      const r = await call("createPickupZone", ctxOf("oa"), { unitId: uA, areas: null, ...z });
      ok(r.ok === true && typeof r.id === "string", `createPickupZone ${k}: ${fmt(r)}`); ZN[k] = String(r.id);
    }
    // ทรัพยากร (ปลูกตรง — บริการทรัพยากรของ T0.3 ไม่ใช่ของใบนี้)
    const res = async (key: string, unitId: string, kind: string, seats: number | null, active = true) => { RS[key] = await insertRow("TripResource", { id: rid(`r${key}`), tenantId: tenantOfUnit(unitId), unitId, kind, name: `${key} ${STAMP}`, seats, active, updatedAt: new Date() }); };
    for (let i = 1; i <= 14; i++) await res(`van${i}`, uA, "VAN", i === 3 ? 2 : i % 2 ? 10 : null);
    await res("oth1", uA, "OTHER", 4); await res("boat1", uA, "BOAT", 30); await res("guide1", uA, "GUIDE", null); await res("vanOff", uA, "VAN", 10, false);
    await res("vanU2", uA2, "VAN", 10); await res("vanB", uB, "VAN", 10);
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }

  const mkDep = async (key: string, date: string, hm = DEPART): Promise<string> => {
    const p = PRD[key]; if (!p) throw new AssertFail(`ไม่มีสินค้า ${key}`);
    const startsAt = BKK(date, hm); const id = rid("d");
    await insertRow("TripDeparture", { id, tenantId: p.tenant, unitId: p.unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 8 * HOUR),
      status: "OPEN", capacity: 60, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    return id;
  };
  const lineOf = (key: string, dep: string, n: number, zone?: string): Rec => { const p = PRD[key]; return { productKind: "TRIP", unitId: p.unit, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.adult, qty: n }], extras: [], ...(zone ? { pickupZoneId: zone } : {}) }; };
  let bkSeq = 0;
  const mkBooking = async (key: string, dep: string, n: number, o: { zone?: string; hotel?: string } = {}): Promise<Bk> => {
    const p = PRD[key]; const ctx = staff(p.unit);
    const lines = [lineOf(key, dep, n, o.zone)];
    const quote = V(await call("quoteTrips", ctx, { lines }, {}), "quoteTrips (T0.5)");
    const phone = `08${String(10_000_000 + (Number.parseInt(hex(3), 16) % 89_999_999)).slice(-8)}`;
    const booker = `${MK.booker} ${String.fromCharCode(0x0e01 + (bkSeq++ % 40))}`;
    const names = Array.from({ length: n }, (_, i) => `ผู้เดินทาง${i + 1} ${hex(2)}`);
    const r = await call("bookTripsNow", ctx, { quote: { lines }, quoteId: quote.quoteId, quoteExpiresAt: quote.expiresAt, idempotencyKey: `n${hex(6)}`, booker: { name: booker, phone }, pay: { method: "PAY_LATER" }, passengers: names.map((x) => ({ name: x, paxTypeId: p.adult })) }, {});
    ok(r.ok === true, `bookTripsNow (T0.6): ${fmt(r)}`);
    const ref = asArr(r.value)[0] ?? {}; const id = String(ref.bookingId);
    const pax = (await q<{ id: string }>(`SELECT id FROM "TripPassenger" WHERE "bookingId" = $1 ORDER BY "createdAt", id`, [id])).map((x) => x.id);
    if (o.hotel && pax[0]) await pool.query(`UPDATE "TripPassenger" SET answers = COALESCE(answers, '{}'::jsonb) || jsonb_build_object('v', COALESCE(answers->'v', '1'::jsonb), 'rev', COALESCE(answers->'rev', '1'::jsonb), 'fields', COALESCE(answers->'fields', '{}'::jsonb) || jsonb_build_object('pickupHotel', $2::text)) WHERE id = $1`, [pax[0], o.hotel]);
    return { id, code: String(ref.code), dep, unit: p.unit, tenant: p.tenant, pax, people: n, phone, booker };
  };
  const setStatus = (id: string, status: string) => pool.query(`UPDATE "TripBooking" SET status = $2 WHERE id = $1`, [id, status]);
  const plantSensitive = async (b: Bk) => { // เลขเอกสาร + สุขภาพของผู้เดินทางคนแรก (ต้องไม่โผล่ในใบคนขับ/ตัวแก้)
    const pid = b.pax[0]; if (!pid) return;
    const consent = { version: "trips.health-consent.v1", textHash: String(asRec(needTrips().HEALTH_CONSENT_V1)?.hash ?? ""), locale: "th", at: NOW0.toISOString(), via: "STAFF_RECORDED", signerRole: "SELF" };
    const answers = { v: 1, rev: 1, fields: { pickupHotel: MK.hotel }, health: { status: "PROVIDED", box: seal({ v: 1, allergies: MK.allergy, conditions: null }, `trips.pax.health.v1:${b.tenant}:${pid}`), consent } };
    await pool.query(`UPDATE "TripPassenger" SET "docType" = 'PASSPORT', "docLast4" = $2, "docNumberEnc" = $3, nationality = 'TH', answers = $4::jsonb WHERE id = $1`, [pid, MK.doc.slice(-4), seal({ v: 1, n: MK.doc }, `trips.pax.doc.v1:${b.tenant}:${pid}`), JSON.stringify(answers)]);
  };

  // ── ฟิกซ์เจอร์ (ทุกรอบ 08:00 ไทย · วันต่างกันเพื่อไม่ให้รถชนกันข้ามกลุ่ม) ──
  const D: Record<string, string> = {};
  const B: Record<string, Bk> = {};
  let plantErr = "";
  try {
    if (!setupErr && TR) {
      D.M = await mkDep("PA", "2027-04-10");
      B.m1 = await mkBooking("PA", D.M, 4, { zone: ZN.zin, hotel: MK.hotel });
      B.m2 = await mkBooking("PA", D.M, 2, { zone: ZN.zout });
      B.m3 = await mkBooking("PA", D.M, 3);
      B.m4 = await mkBooking("PA", D.M, 2);
      B.m5 = await mkBooking("PA", D.M, 1);
      B.mh = await mkBooking("PA", D.M, 1); B.mc = await mkBooking("PA", D.M, 1);
      await setStatus(B.mh.id, "HOLD"); await setStatus(B.mc.id, "CANCELLED");
      await plantSensitive(B.m1);
      D.S = await mkDep("PA", "2027-04-11"); for (const [k, n] of [["s1", 2], ["s2", 3], ["s3", 1]] as const) B[k] = await mkBooking("PA", D.S, n);
      D.T = await mkDep("PA", "2027-04-12"); D.T2 = await mkDep("PA", "2027-04-13"); for (const [k, n] of [["t1", 2], ["t2", 2], ["t3", 1], ["t4", 1], ["t5", 1]] as const) B[k] = await mkBooking("PA", D.T, n);
      B.t2x = await mkBooking("PA", D.T2, 1);
      D.R = await mkDep("PA", "2027-04-14"); D.RX = await mkDep("PX", "2027-04-14", "08:30"); B.r1 = await mkBooking("PA", D.R, 2);
      D.CA = await mkDep("PA", "2027-04-15"); B.ca1 = await mkBooking("PA", D.CA, 1);
      D.C1 = await mkDep("PA", "2027-04-16"); B.c1 = await mkBooking("PA", D.C1, 2); B.c2 = await mkBooking("PA", D.C1, 1);
      for (let i = 1; i <= 3; i++) { D[`K${i}`] = await mkDep("PA", `2027-04-${16 + i}`); B[`k${i}`] = await mkBooking("PA", D[`K${i}`], 1); }
      for (let i = 1; i <= 3; i++) { D[`X${i}`] = await mkDep("PA", `2027-04-${19 + i}`); D[`Y${i}`] = await mkDep("PX", `2027-04-${19 + i}`); B[`x${i}`] = await mkBooking("PA", D[`X${i}`], 1); }
      for (let i = 1; i <= 2; i++) { D[`MV${i}`] = await mkDep("PA", `2027-04-${22 + i * 2}`); D[`MT${i}`] = await mkDep("PA", `2027-04-${23 + i * 2}`); B[`mv${i}`] = await mkBooking("PA", D[`MV${i}`], 1); B[`mw${i}`] = await mkBooking("PA", D[`MV${i}`], 1); }
      D.L = await mkDep("PA", "2027-05-01"); B.l1 = await mkBooking("PA", D.L, 1);
      D.RM = await mkDep("PA", "2027-05-02"); for (const [k, n] of [["rm1", 2], ["rm2", 1], ["rm3", 1], ["rm4", 1]] as const) B[k] = await mkBooking("PA", D.RM, n);
      D.PD = await mkDep("PA", "2027-05-03"); for (const [k, n] of [["p1", 1], ["p2", 2], ["p3", 1], ["p4", 1]] as const) B[k] = await mkBooking("PA", D.PD, n);
      await plantSensitive(B.p4);
      D.A2 = await mkDep("PA2", "2027-04-10"); B.a2 = await mkBooking("PA2", D.A2, 1);
      D.BB = await mkDep("PB", "2027-04-10"); B.bb = await mkBooking("PB", D.BB, 1);
      D.CTL = await mkDep("PA", "2027-05-10"); D.CTL2 = await mkDep("PA", "2027-05-11"); D.CTLM = await mkDep("PA", "2027-05-12"); B.ctl = await mkBooking("PA", D.CTLM, 1); B.ctle = await mkBooking("PA", D.CTLM, 1);
      // ── รอบตรวจซ้ำ (มติรอบ 3): ฟิกซ์เจอร์ของกลุ่ม ZB AR DR IA CL PX (เดือน มิ.ย. — ไม่ชนรถของกลุ่มเดิม) ──
      D.ZP = await mkDep("PA", "2027-06-01");
      D.LG = await mkDep("PA", "2027-06-02");
      B.lgFree = await mkBooking("PA", D.LG, 1, { zone: ZN.zin, hotel: `${MK.hotel}-lg` }); B.lgPaid = await mkBooking("PA", D.LG, 1, { zone: ZN.zout }); B.lgNone = await mkBooking("PA", D.LG, 1);
      B.lgOldFree = await mkBooking("PA", D.LG, 1, { zone: ZN.zin }); B.lgOldPaid = await mkBooking("PA", D.LG, 1, { zone: ZN.zout });
      D.ZC1 = await mkDep("PA", "2027-06-03"); D.ZC2 = await mkDep("PA", "2027-06-04"); B.zc1 = await mkBooking("PA", D.ZC1, 1, { zone: ZN.zin });
      D.AR = await mkDep("PA", "2027-06-05"); for (let i = 1; i <= 9; i++) B[`ar${i}`] = await mkBooking("PA", D.AR, 1);
      D.DR = await mkDep("PA", "2027-06-06"); B.dr1 = await mkBooking("PA", D.DR, 1);
      D.IA = await mkDep("PA", "2027-06-07"); B.ia1 = await mkBooking("PA", D.IA, 1);
      D.CL = await mkDep("PA", "2027-06-08"); for (let i = 1; i <= 6; i++) B[`cl${i}`] = await mkBooking("PA", D.CL, 1);
      D.PX = await mkDep("PA", "2027-06-09"); for (let i = 1; i <= 4; i++) B[`px${i}`] = await mkBooking("PA", D.PX, 2);
      // ── มติผู้คุมรอบ 4 (ผลผู้ตรวจโค้ดอิสระ): MJ-A MJ-B m1 m4 m5 ──
      D.MA = await mkDep("PA", "2027-06-10"); B.ma1 = await mkBooking("PA", D.MA, 1);
      D.EB = await mkDep("PA", "2027-06-11"); B.eb1 = await mkBooking("PA", D.EB, 1, { hotel: `${MK.hotel}-eb` }); B.eb2 = await mkBooking("PA", D.EB, 1);
      D.EC = await mkDep("PA", "2027-06-12"); B.ec1 = await mkBooking("PA", D.EC, 1, { hotel: `${MK.hotel}-ec` });
      D.UA = await mkDep("PA", "2027-06-13"); B.ua1 = await mkBooking("PA", D.UA, 1);
      for (let i = 1; i <= 3; i++) { D[`DL${i}`] = await mkDep("PA", `2027-06-${13 + i}`); B[`dl${i}`] = await mkBooking("PA", D[`DL${i}`], 1, { hotel: `${MK.hotel}-dl${i}` }); B[`dlx${i}`] = await mkBooking("PA", D[`DL${i}`], 1); }
      D.LH = await mkDep("PA", "2027-06-17"); B.lh1 = await mkBooking("PA", D.LH, 1, { zone: ZN.zin, hotel: `${"กะตะ บีช รีสอร์ต ".repeat(9)}\nห้อง 1203\tตึก B` });
      // โซนของหน่วยอื่น/ร้านอื่น (ZB-4 · ไม่นับใน ZN ของ PC-1)
      for (const [k, tag, unitId] of [["a2", "oa", uA2], ["b", "ob", uB]] as const) {
        const r = await call("createPickupZone", ctxOf(tag), { unitId, areas: null, kind: "ZONE", name: { th: `โซนต่างหน่วย ${k} ${STAMP}`, en: "Foreign" }, pickupOffsetMin: 60, windowMin: 30, surchargeSatang: 0 });
        ok(r.ok === true && typeof r.id === "string", `createPickupZone ${k}: ${fmt(r)}`); ZX[k] = String(r.id);
      }
    }
  } catch (e) { plantErr = errMsg(e); console.log(`  ⚠️ ปลูกฟิกซ์เจอร์ไม่สำเร็จ: ${plantErr}`); }
  const needFx = () => { ok(!setupErr && !plantErr && D.M, `ฟิกซ์เจอร์ไม่พร้อม: ${setupErr || plantErr || "ไม่มีโมดูล trips"}`); };

  // ── ตัวช่วยบริการ T1.4b ──
  const stop = (b: Bk, time: string, place: string, note: string | null = null): StopIn => ({ bookingId: b.id, place, note, time });
  const curVer = async (dep: string): Promise<number> => num((await q<{ v: number }>(`SELECT version AS v FROM "TripPickupPlan" WHERE "departureId" = $1`, [dep]).catch(() => []))[0]?.v ?? 0);
  type SaveO = { ver?: number; key?: string; now?: Date; unit?: string; tag?: string };
  const save = async (dep: string, runs: RunIn[], self: StopIn[] = [], o: SaveO = {}) =>
    call("saveVehiclePlan", ctxOf(o.tag ?? "oa"), { unitId: o.unit ?? uA, departureId: dep, expectedVersion: o.ver ?? (await curVer(dep)), idempotencyKey: o.key ?? `k${hex(6)}`, runs, self }, { now: o.now ?? NOW0 });
  const saveOk = async (dep: string, runs: RunIn[], self: StopIn[] = [], o: SaveO = {}): Promise<Rec> => V(await save(dep, runs, self, o), "saveVehiclePlan");
  const load = async (dep: string, o: { tag?: string; unit?: string; now?: Date } = {}) => call("loadVehiclePlanVM", ctxOf(o.tag ?? "oa"), { unitId: o.unit ?? uA, departureId: dep }, { now: o.now ?? NOW0 });
  const vmOk = async (dep: string, o: { tag?: string; now?: Date } = {}): Promise<Rec> => V(await load(dep, o), "loadVehiclePlanVM");
  const manifest = async (dep: string, tag = "oa", view = "pickup") => V(await call("loadManifestVM", ctxOf(tag), { unitId: uA, departureId: dep, view }, { now: NOW0 }), "loadManifestVM");
  type RunRow = { id: string; resourceId: string; stops: unknown; driverName?: string | null; endPlace?: string | null; endTime?: string | null; createdAt: Date; updatedAt: Date; unitId: string; tenantId: string };
  const runsOf = async (dep: string) => q<RunRow>(`SELECT * FROM "TripVehicleRun" WHERE "departureId" = $1 ORDER BY "createdAt", id`, [dep]);
  const runOfRes = async (dep: string, resKey: string) => (await runsOf(dep)).find((r) => r.resourceId === RS[resKey]) ?? null;
  const planRow = async (dep: string) => (await q<Rec>(`SELECT * FROM "TripPickupPlan" WHERE "departureId" = $1`, [dep]))[0] ?? null;
  const usesOf = async (dep: string) => q<{ id: string; resourceId: string; active: boolean }>(`SELECT id, "resourceId", active FROM "TripResourceUse" WHERE "departureId" = $1 ORDER BY id`, [dep]);
  const auditsOf = async (action: string, target?: string) => q<{ id: string; after: Rec | null; actorId: string | null; targetType: string | null; targetId: string | null; unitId: string | null }>(
    `SELECT id, after, "actorId", "targetType", "targetId", "unitId" FROM "AuditLog" WHERE "tenantId" = ANY($1::text[]) AND action = $2 ${target ? `AND "targetId" = $3` : ""} ORDER BY "createdAt", id`, target ? [[tA, tB], action, target] : [[tA, tB], action]);
  const snap = async (dep: string) => JSON.stringify([await runsOf(dep), await planRow(dep), await usesOf(dep), (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1`, [tA]))[0]?.n]);
  const parseStops = (v: unknown) => (fn("parseRunStops") as (x: unknown) => Rec[])(v);
  const jsonOf = (v: unknown): unknown => (typeof v === "string" ? JSON.parse(v) : v);
  const warnEmpty = (w: Rec | null, what: string) => {
    const x = w ?? {};
    eq([asArr(x.SEAT_OVER).length, num(x.DROPPED_STALE ?? 0)], [0, 0], `${what}: warnings`);
    ok(x.AFTER_REMINDER === undefined || x.AFTER_REMINDER === null || num(asRec(x.AFTER_REMINDER)?.changed) === 0, `${what}: AFTER_REMINDER ต้องไม่มี ได้ ${fmt(x.AFTER_REMINDER)}`);
  };
  const svcBuilt = async (): Promise<string | null> => {
    if (!TR) return `ไม่มีโมดูล trips (${TRI.err.slice(0, 80)})`;
    const miss = ["loadVehiclePlanVM", "saveVehiclePlan"].filter((n) => !has(n));
    if (miss.length) return `facade ยังไม่มี ${miss.join(" ")}`;
    if (!(await hasTable("TripPickupPlan"))) return "ยังไม่มีตาราง TripPickupPlan";
    return null;
  };
  const needSvc = async (): Promise<string | null> => (await svcBuilt()) ?? (setupErr || plantErr ? `ฟิกซ์เจอร์ไม่พร้อม: ${setupErr || plantErr}` : null);
  const AFTER_REM = (ymd: string) => new Date(Date.parse(`${ymd}T00:00:00+07:00`) - 24 * HOUR + 17 * HOUR + 60_000); // วันก่อน 17:01 ไทย
  const REM_FROM = (ymd: string) => new Date(Date.parse(`${ymd}T00:00:00+07:00`) - 24 * HOUR + 17 * HOUR).toISOString(); // วันก่อน 17:00 ไทย

  // ═══════════════ PC. ตัวควบคุม + positive control ═══════════════
  console.log("\n── PC: ตัวควบคุม + positive control (เขียวก่อนมีงาน) ──");
  await st("PC-1", "[db] ฐาน qc-trips ต่อได้ · ร้านชั่วคราว 2 ร้าน 3 หน่วย ผู้ใช้ 7 สินค้า 4 โซน 3 ทรัพยากร 20 · การจอง ≥ 40 (ผ่านบริการ T0.5/T0.6)", async () => {
    needFx();
    eq([Object.keys(U).length, Object.keys(PRD).length, Object.keys(ZN).length, Object.keys(RS).length], [7, 4, 3, 20], "จำนวน");
    ok(Object.keys(B).length >= 40, `การจอง ${Object.keys(B).length}`);
    const st0 = await q<{ status: string; n: number }>(`SELECT status, count(*)::int AS n FROM "TripBooking" WHERE "departureId" = $1 GROUP BY status ORDER BY status`, [D.M]);
    eq(st0.map((x) => [x.status, x.n]), [["CANCELLED", 1], ["CONFIRMED", 5], ["HOLD", 1]], "สถานะการจองของรอบหลัก");
  });
  await st("PC-2", "[db] หลักฐาน B-m8: การจองโซนมีค่าบวก (นอกเขต) มี itemRef pickup:<zoneId> ใน policySnapshot.lines · การจองโซนฟรี (ในเขต) และไม่มีโซน ไม่มีร่องรอย · hint (pickupHotel) ปลูกแล้ว", async () => {
    needFx();
    const refs = async (b: Bk) => (await q<{ r: string }>(`SELECT l->>'itemRef' AS r FROM "TripBooking" b, jsonb_array_elements(COALESCE(b."policySnapshot"->'lines', '[]'::jsonb)) l WHERE b.id = $1`, [b.id])).map((x) => x.r).filter((x) => x?.startsWith("pickup:"));
    eq([await refs(B.m2), await refs(B.m1), await refs(B.m3)], [[`pickup:${ZN.zout}`], [], []], "itemRef pickup:");
    eq((await q<{ h: string }>(`SELECT answers->'fields'->>'pickupHotel' AS h FROM "TripPassenger" WHERE id = $1`, [B.m1.pax[0]]))[0]?.h, MK.hotel, "pickupHotel");
    const row = asArr((await manifest(D.M)).groups).flatMap((g) => asArr(g.rows)).find((r) => r.bookingId === B.m1.id);
    eq(asRec(row?.pickup)?.hint, MK.hotel, "ใบรายชื่อ T1.4a อ่าน hint ของ m1 ได้ (ค่าเสนอจุดรับใช้ค่านี้)");
  });
  await st("PC-3", "[pure] ตัวช่วยที่ใบนี้ต่อยอดมีจริง: parseRunStops (T1.4a) ปัดรายการผิดรูป · pickupWindowFor ในเขต 08:00 ⇒ 06:45 · นอกเขต ⇒ 06:15 · มาเอง ⇒ MEET 08:00 · ออก 01:00 ⇒ dayBefore · reminderWindow(2027-04-10) = 2027-04-09 17:00 ไทย", () => {
    eq(parseStops([{ bookingId: "b1", place: " ป่าตอง ", note: "", time: "06:45" }, { bookingId: "b2", place: "x", time: "7:5" }, "ขยะ"]), [{ bookingId: "b1", place: "ป่าตอง", note: null, time: "06:45" }], "parseRunStops");
    const pw = PKC?.pickupWindowFor as AnyFn; ok(typeof pw === "function", "ไม่มี pickupWindowFor");
    eq([asRec(pw({ kind: "ZONE", pickupOffsetMin: 75, windowMin: 50 }, 480))?.fromHm, asRec(pw({ kind: "ZONE", pickupOffsetMin: 105, windowMin: 25 }, 480))?.fromHm, asRec(pw({ kind: "SELF", pickupOffsetMin: 0, windowMin: 0 }, 480))?.atHm, asRec(pw({ kind: "ZONE", pickupOffsetMin: 75, windowMin: 50 }, 60))?.dayBefore],
      ["06:45", "06:15", "08:00", true], "pickupWindowFor");
    const rw = NCORE?.reminderWindow as AnyFn; ok(typeof rw === "function", "ไม่มี reminderWindow");
    eq((asRec(rw("2027-04-10", "Asia/Bangkok"))?.from as Date).toISOString(), REM_FROM("2027-04-10"), "reminderWindow.from");
  });
  await st("PC-4", "[service] ตัวควบคุมบริการเดิมที่ข้อ RS/CC/PD ใช้: assignResource (มอบ+ชน) · cancelDepartureWithBookings (รอบว่าง) · changeTripBooking (ย้ายรอบ) · ERASE ผู้เดินทาง (record → resolve DONE) — ล้มด้วยเหตุของใบนี้เท่านั้น", async () => {
    needFx();
    const a = await call("assignResource", ctxOf("oa"), { unitId: uA, departureId: D.CTL, resourceId: RS.van14 });
    ok(a.ok === true, `assignResource: ${fmt(a)}`);
    const clash = await call("assignResource", ctxOf("oa"), { unitId: uA, departureId: D.CTL2, resourceId: RS.van14 });
    ok(clash.ok === true || clash.code === "RESOURCE_CLASH", `assignResource วันอื่น: ${fmt(clash)}`);
    await call("unassignResource", ctxOf("oa"), { unitId: uA, departureId: D.CTL2, resourceId: RS.van14 });
    await call("unassignResource", ctxOf("oa"), { unitId: uA, departureId: D.CTL, resourceId: RS.van14 });
    const dv = num((await q<{ v: number }>(`SELECT version AS v FROM "TripDeparture" WHERE id = $1`, [D.CTL]))[0]?.v);
    const c = await call("cancelDepartureWithBookings", ctxOf("oa"), { unitId: uA, departureId: D.CTL, expectedVersion: dv, kind: "EXTERNAL", reason: "คลื่นลมแรง ประกาศเตือนภัย", confirmBookings: 0, idempotencyKey: `cd${hex(6)}` }, { now: NOW0 });
    ok(c.ok === true, `cancelDepartureWithBookings: ${fmt(c)}`);
    const ctx = staff(uA); const ln = lineOf("PA", D.CTL2, 1);
    const quote = V(await call("quoteTrips", ctx, { lines: [ln] }, {}), "quote ย้าย");
    const bv = num((await q<{ v: number }>(`SELECT version AS v FROM "TripBooking" WHERE id = $1`, [B.ctl.id]))[0]?.v);
    const m = await call("changeTripBooking", ctx, { bookingId: B.ctl.id, expectedVersion: bv, line: ln, quoteId: quote.quoteId, quoteExpiresAt: quote.expiresAt, idempotencyKey: `m${hex(6)}` }, {});
    ok(m.ok === true, `changeTripBooking: ${fmt(m)}`);
    eq((await q<{ d: string }>(`SELECT "departureId" AS d FROM "TripBooking" WHERE id = $1`, [B.ctl.id]))[0]?.d, D.CTL2, "ย้ายแถวเดิม (departureId เปลี่ยนบนแถวเดิม — MJ-2)");
    const rq = await call("recordPdpaRequest", staff(uA), { kind: "ERASE", passengerId: B.ctle.pax[0], receivedAt: "2027-03-01", idempotencyKey: `pq${hex(5)}` });
    ok(rq.ok === true, `recordPdpaRequest: ${fmt(rq)}`);
    const rs = await call("resolvePdpaRequest", staff(uA), { requestId: asRec(rq.value)?.requestId, expectedStatus: "RECEIVED", decision: "DONE" }, { del: async () => undefined });
    ok(rs.ok === true, `resolvePdpaRequest: ${fmt(rs)}`);
    const ans = (await q<{ a: Rec }>(`SELECT answers AS a FROM "TripPassenger" WHERE id = $1`, [B.ctle.pax[0]]))[0]?.a;
    ok(JSON.stringify(asRec(ans)?.purged ?? {}).includes("ALL"), `ผู้เดินทางต้องถูกลบ stage ALL: ${fmt(ans)}`);
  });
  await st("PC-5", "[db] ตัวแทรกระดับ pg จับคำสั่งของ Prisma ได้ (ไม่จับ pool ของข้อสอบ) — ไม่งั้นข้อ LD-1 พิสูจน์อะไรไม่ได้", async () => {
    needFx();
    const t0 = HOOK_TICKS; let fired = 0;
    HOOK = { at: 2, seen: 0, fired: false, busy: false, fire: async () => { fired++; }, done: null };
    try { await manifest(D.M); } finally { HOOK = null; }
    const own0 = HOOK_TICKS; HOOK = { at: 1_000_000, seen: 0, fired: false, busy: false, fire: async () => undefined, done: null };
    try { await q(`SELECT 1`); } finally { HOOK = null; }
    ok(own0 - t0 >= 2 && fired === 1, `ต้องเห็นคำสั่งของ Prisma ≥ 2 และแทรกได้ 1 ครั้ง: ticks ${own0 - t0} fired ${fired}`);
    eq(HOOK_TICKS, own0, "pool ของข้อสอบต้องไม่ถูกนับ");
  });
  await st("PC-6", "[pure] ตัวสแกนตัวบ่งชี้ของข้อสอบจับได้จริง · deep-equal แยก null/ไม่มีคีย์", () => {
    eq([hits(`x ${MK.hotel} y`, [MK.hotel]).length, hits("สะอาด", Object.values(MK)).length], [1, 0], "hits");
    ok(!isDeepStrictEqual({ a: 1, b: null }, { a: 1 }), "deep-equal");
  });
  await st("PC-7", "[code] สิทธิ์ที่ใบใช้อยู่ในทะเบียน (departure.view · passenger.view · departure.edit · pdpa.manage) · ใบนี้ไม่เพิ่มคีย์ใหม่ (OQ-B2) — ไม่มี trips.runs.* / trips.vehicle.*", () => {
    const perms = read("src/lib/core/permissions.ts");
    for (const k of ["trips.departure.view", "trips.passenger.view", "trips.departure.edit", "trips.pdpa.manage"]) ok(perms.includes(`"${k}"`), `ไม่มีสิทธิ์ ${k}`);
    ok(!/"trips\.(runs|vehicle|pickupPlan)\./.test(perms), "มีคีย์สิทธิ์ใหม่ (OQ-B2 ห้ามเพิ่ม)");
  });

  // ═══════════════ P0. ของเดิมไม่เปลี่ยน ═══════════════
  await group("P0", "ของเดิมไม่เปลี่ยน (รอบไม่มีแผน · แถวรถรูปเดิม · pickupFactsOf · ข้อความ T1.8)", () => (setupErr || plantErr ? `ฟิกซ์เจอร์ไม่พร้อม: ${setupErr || plantErr}` : !has("loadManifestVM") ? "ไม่มี loadManifestVM (T1.4a)" : null), async () => {
    const pickupBase = (t: Rec | null) => { const p = asRec(t?.pickup) ?? {}; const { selfPeople, ...rest } = p; ok(selfPeople === undefined || selfPeople === 0, `selfPeople ของรอบไม่มีแผน ต้อง 0 ได้ ${fmt(selfPeople)}`); return rest; };
    await st("P0-1", "[service] ใบรายชื่อของรอบที่ไม่มีแผน (รอบ C1): กลุ่มเดียว UNASSIGNED · totals.pickup ค่าเดิม (assigned 0 · vehicles 0 · unassigned 3 · stale 0) + selfPeople 0 ถ้ามี · ไม่มีกลุ่ม SELF/RUN", async () => {
      const vm = await manifest(D.C1);
      eq(asArr(vm.groups).map((g) => [g.kind, g.key, g.people]), [["UNASSIGNED", "unassigned", 3]], "กลุ่ม");
      eq(pickupBase(asRec(vm.totals)), { assignedPeople: 0, vehicles: 0, unassignedPeople: 3, staleStops: 0 }, "totals.pickup");
    });
    let oldRun = "";
    await st("P0-2", "[service] แถวรถรูปเดิม (ปลูกตรง · ไม่มีคอลัมน์ใหม่ · ไม่มีแถวแผน): ใบรายชื่อแสดงแบบ T1.4a — run.driverName null (แม้ driverEmployeeId มีค่า) · route · เวลา/จุดรับจาก stop · run.end null ถ้ามีคีย์", async () => {
      oldRun = await insertRow("TripVehicleRun", { id: rid("run"), tenantId: tA, unitId: uA, departureId: D.K3, resourceId: RS.van13, driverEmployeeId: "emp-ไม่มีจริง", updatedAt: new Date(), stops: JSON.stringify([{ bookingId: B.k3.id, place: "ป่าตอง QC", note: "ล็อบบี้", time: "06:50" }]) });
      const vm = await manifest(D.K3);
      const g = asArr(vm.groups);
      eq(g.map((x) => [x.kind, x.key, x.people]), [["RUN", `run:${oldRun}`, 1]], "กลุ่ม");
      const run = asRec(g[0]?.run) ?? {};
      eq([run.id, run.resourceId, run.vehicleName, run.vehicleSeats, run.driverName, run.route], [oldRun, RS.van13, `van13 ${STAMP}`, 10, null, ["ป่าตอง QC"]], "run");
      ok(!("end" in run) || run.end === null, `run.end ต้อง null: ${fmt(run.end)}`);
      const p = asRec(asArr(g[0]?.rows)[0]?.pickup) ?? {};
      eq([p.time, p.place, p.note], ["06:50", "ป่าตอง QC", "ล็อบบี้"], "pickup ของแถว");
      eq(pickupBase(asRec(vm.totals)), { assignedPeople: 1, vehicles: 1, unassignedPeople: 0, staleStops: 0 }, "totals.pickup");
    });
    await st("P0-3", "[service] pickupFactsOf (ตัวที่ T1.8 ใช้): รอบไม่มีรถ ⇒ แผนที่ว่าง · แถวรถรูปเดิม ⇒ {time, place} ของการจองในรถเท่านั้น", async () => {
      const pf = MANI?.pickupFactsOf as AnyFn; const tdb = DBM?.tenantDb as AnyFn; ok(typeof pf === "function" && typeof tdb === "function", "ไม่มี pickupFactsOf/tenantDb");
      const g = { db: tdb({ tenantId: tA, unitId: uA }), tenantId: tA, unitId: uA };
      const m0 = (await pf(g, D.C1)) as Map<string, unknown>; const m1 = (await pf(g, D.K3)) as Map<string, unknown>;
      eq([m0.size, [...m1.entries()]], [0, [[B.k3.id, { time: "06:50", place: "ป่าตอง QC" }]]], "pickupFactsOf");
    });
    await st("P0-4", "[pure] ข้อความ T1.8 ของการจองที่ไม่อยู่ในรถ: {เวลารับ} = \"ร้านจะแจ้งเวลารับ\" · {จุดนัด} = meetingPoint ของสินค้า (ตัวแปรเดิม · MJ-6)", () => {
      const tv = NCORE?.tripsMsgVars as AnyFn; ok(typeof tv === "function", "ไม่มี tripsMsgVars");
      const v = asRec(tv({ shopName: "ร้าน", code: "TR-1", productTitle: { th: "ทริป" }, meetingPoint: { text: { th: `ท่าเรือ QC ${STAMP}` } }, travelDate: "2027-04-10", tz: "Asia/Bangkok", link: "", pickup: undefined }, "th")) ?? {};
      eq([v["เวลารับ"], v["จุดนัด"]], ["ร้านจะแจ้งเวลารับ", `ท่าเรือ QC ${STAMP}`], "ตัวแปร");
    });
    await st("P0-5", "[db] ไม่มีแถวแผน/รถของรอบ seed ร่วม (ราชา ส. 14 พ.ย.) — MJ-7 ข้อ 1", async () => {
      const dep = (await q<{ d: string }>(`SELECT "departureId" AS d FROM "TripBooking" WHERE "tenantId" = $1 AND "unitId" = $2 AND "travelDate" = $3::date LIMIT 1`, [FX.SHOP_DIVE.tenant.id, FX.SHOP_DIVE.units.trips.id, FX.DEPARTURE_RACHA_1114.date]))[0]?.d;
      ok(dep, "ไม่มีรอบ seed");
      eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripVehicleRun" WHERE "departureId" = $1`, [dep]))[0]?.n, 0, "TripVehicleRun ของรอบ seed ร่วม");
      if (await hasTable("TripPickupPlan")) eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripPickupPlan" WHERE "departureId" = $1`, [dep]))[0]?.n, 0, "TripPickupPlan ของรอบ seed ร่วม");
    });
    // รอบตรวจซ้ำ (ผู้คุม 9 ธ.ค.): seed ของใบนี้ต้องไม่เพิ่มการจองในร้าน seed ร่วม — ชุด t1.3 (LV-1/5/6/7/8/9) ตรึงการจองของหน่วย TRIPS ของ andaman-dive = 3 ใบของ ส. 14 พ.ย. (T0.6)
    await st("P0-6", "[db] MJ-7 ต่อ: ร้าน seed ร่วม (andaman-dive · หน่วย TRIPS) มีการจอง 3 รายการเท่าเดิม ทั้งหมดอยู่วันเดินทาง ส. 14 พ.ย. (ค่าที่ชุด t1.3 คาด)", async () => {
      const T = FX.SHOP_DIVE.tenant.id, U0 = FX.SHOP_DIVE.units.trips.id;
      const rows = await q<{ d: string; n: number }>(`SELECT to_char("travelDate", 'YYYY-MM-DD') AS d, count(*)::int AS n FROM "TripBooking" WHERE "tenantId" = $1 AND "unitId" = $2 GROUP BY 1 ORDER BY 1`, [T, U0]);
      eq(rows.map((r) => [r.d, r.n]), [[FX.DEPARTURE_RACHA_1114.date, 3]], "การจองของหน่วย TRIPS ร้าน seed ร่วม (วัน · จำนวน)");
    });
  });

  // ═══════════════ MG. migration ═══════════════
  await group("MG", "migration (เพิ่มอย่างเดียว · ชื่อเรียงหลัง T1.5 · down.sql)", () => (existsSync(join(ROOT, MIG_DIR, "migration.sql")) ? null : `ยังไม่มี ${MIG_DIR}/migration.sql`), async () => {
    const sql = read(`${MIG_DIR}/migration.sql`), down = read(`${MIG_DIR}/down.sql`);
    await st("MG-1", `[code] โฟลเดอร์ ${MIG_NAME} เรียงหลัง ${T15_MIG} และหลังทุก migration ของ TRIPS ที่มีอยู่ · มีลงใน _prisma_migrations (ฐาน QC migrate แล้ว)`, async () => {
      const all = readdirSync(join(ROOT, "prisma/migrations")).filter((n) => /^\d{14}_/.test(n)).sort();
      ok(MIG_NAME > T15_MIG, "ชื่อต้องหลัง T1.5");
      const after = all.filter((n) => n > MIG_NAME && /trips/.test(n));
      ok(after.length === 0, `มี migration trips หลังใบนี้: ${after.join(", ")} (ผู้คุมตัดสินเรียงใหม่)`);
      eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "_prisma_migrations" WHERE migration_name = $1 AND finished_at IS NOT NULL AND rolled_back_at IS NULL`, [MIG_NAME]))[0]?.n, 1, "_prisma_migrations");
    });
    await st("MG-2", "[code] migration.sql เพิ่มอย่างเดียว: ไม่มี DROP / RENAME / ALTER COLUMN … TYPE / DELETE / UPDATE / TRUNCATE (นอกคอมเมนต์) · มี CREATE TABLE \"TripPickupPlan\" + ADD COLUMN ของ TripVehicleRun", () => {
      const s = stripSqlComments(sql);
      const bad = [/\bDROP\b/i, /\bRENAME\b/i, /ALTER\s+COLUMN[^;]*\bTYPE\b/i, /\bDELETE\s+FROM\b/i, /\bUPDATE\s+"/i, /\bTRUNCATE\b/i].filter((r) => r.test(s)).map(String);
      ok(bad.length === 0, `ไม่ใช่เพิ่มอย่างเดียว: ${bad.join(" ")}`);
      ok(/CREATE\s+TABLE\s+"TripPickupPlan"/i.test(s) && /ALTER\s+TABLE\s+"TripVehicleRun"[\s\S]*ADD\s+COLUMN/i.test(s), "ไม่มี CREATE TABLE TripPickupPlan / ADD COLUMN TripVehicleRun");
    });
    await st("MG-3", "[db] TripVehicleRun: คอลัมน์เดิมครบ + driverName/endPlace/endTime (text NULL) · sortOrder ถ้ามี = integer NOT NULL DEFAULT 0 (B-m1) · ไม่มีคอลัมน์อื่น", async () => {
      const cs = await cols("TripVehicleRun"); const by = new Map(cs.map((c) => [c.column_name, c]));
      for (const c of ["id", "tenantId", "unitId", "departureId", "resourceId", "driverEmployeeId", "stops", "createdAt", "updatedAt"]) ok(by.has(c), `คอลัมน์เดิมหาย ${c}`);
      for (const c of ["driverName", "endPlace", "endTime"]) eq([by.get(c)?.data_type, by.get(c)?.is_nullable], ["text", "YES"], c);
      const so = by.get("sortOrder"); if (so) eq([so.data_type, so.is_nullable, String(so.column_default)], ["integer", "NO", "0"], "sortOrder");
      const extra = cs.map((c) => c.column_name).filter((c) => !["id", "tenantId", "unitId", "departureId", "resourceId", "driverEmployeeId", "stops", "createdAt", "updatedAt", "driverName", "endPlace", "endTime", "sortOrder"].includes(c));
      eq(extra, [], "คอลัมน์เกิน");
    });
    await st("MG-4", `[db] ตาราง TripPickupPlan คอลัมน์ ⊇ ${PLAN_COLS.join(" ")} · version integer NOT NULL DEFAULT 0 · selfStops json/jsonb NOT NULL · UNIQUE (tenantId, departureId)`, async () => {
      const cs = await cols("TripPickupPlan"); const by = new Map(cs.map((c) => [c.column_name, c]));
      eq(PLAN_COLS.filter((c) => !by.has(c)), [], "คอลัมน์ที่ขาด");
      eq([by.get("version")?.data_type, by.get("version")?.is_nullable, String(by.get("version")?.column_default)], ["integer", "NO", "0"], "version");
      ok(["json", "jsonb"].includes(String(by.get("selfStops")?.data_type)) && by.get("selfStops")?.is_nullable === "NO", `selfStops: ${fmt(by.get("selfStops"))}`);
    });
    const tryIns = async (sqls: [string, unknown[]][]): Promise<string | null> => {
      const c = await pool.connect();
      try {
        await c.query("BEGIN");
        for (const [s, p] of sqls) await c.query(s, p);
        return null;
      } catch (e) { return String((e as { code?: string }).code ?? errMsg(e)); } finally { await c.query("ROLLBACK").catch(() => undefined); c.release(); }
    };
    const vrIns = (o: Rec): [string, unknown[]] => {
      const v: Rec = { id: rid("mg"), tenantId: tA, unitId: uA, departureId: D.M, resourceId: rid("res"), stops: "[]", createdAt: new Date(), updatedAt: new Date(), ...o };
      const k = Object.keys(v); return [`INSERT INTO "TripVehicleRun" (${k.map((x) => `"${x}"`).join(",")}) VALUES (${k.map((_, i) => `$${i + 1}`).join(",")})`, k.map((x) => v[x])];
    };
    await st("MG-5", "[db] CHECK ของ TripVehicleRun (ลองใน tx แล้วย้อน): driverName '' / 61 ตัว / มีขึ้นบรรทัด ⇒ 23514 · endPlace 121 ตัว ⇒ 23514 · endTime '25:00' / '7:5' ⇒ 23514 · ค่าดี (60 ตัว · 120 ตัว · '07:50') ผ่าน", async () => {
      needFx();
      eq(await tryIns([vrIns({ driverName: "ก".repeat(60), endPlace: "ท".repeat(120), endTime: "07:50" })]), null, "ค่าดี");
      for (const [o, w] of [[{ driverName: "" }, "driverName ว่าง"], [{ driverName: "ก".repeat(61) }, "driverName 61"], [{ driverName: "พี่\nชัย" }, "driverName ขึ้นบรรทัด"], [{ endPlace: "ท".repeat(121) }, "endPlace 121"], [{ endTime: "25:00" }, "endTime 25:00"], [{ endTime: "7:5" }, "endTime 7:5"]] as const)
        eq(await tryIns([vrIns(o)]), "23514", w);
    });
    await st("MG-6", "[db] UNIQUE (tenantId, departureId, resourceId) บน TripVehicleRun (B-m9) · UNIQUE (tenantId, departureId) + CHECK version >= 0 บน TripPickupPlan", async () => {
      needFx();
      const r = rid("res");
      eq(await tryIns([vrIns({ resourceId: r }), vrIns({ resourceId: r })]), "23505", "รถซ้ำในรอบ");
      eq(await tryIns([vrIns({ resourceId: r }), vrIns({ resourceId: r, departureId: D.S })]), null, "รถเดียวกันต่างรอบ");
      const pIns = (o: Rec): [string, unknown[]] => { const v: Rec = { id: rid("pp"), tenantId: tA, unitId: uA, departureId: D.C1, version: 0, selfStops: "[]", updatedById: U.oa.userId, updatedAt: new Date(), ...o }; const k = Object.keys(v); return [`INSERT INTO "TripPickupPlan" (${k.map((x) => `"${x}"`).join(",")}) VALUES (${k.map((_, i) => `$${i + 1}`).join(",")})`, k.map((x) => v[x])]; };
      eq(await tryIns([pIns({}), pIns({})]), "23505", "แผนซ้ำในรอบ");
      eq(await tryIns([pIns({ version: -1 })]), "23514", "version ติดลบ");
    });
    await st("MG-7", "[code] down.sql มี: DROP TABLE \"TripPickupPlan\" · DROP COLUMN driverName/endPlace/endTime · ดัชนี UNIQUE ใหม่ · ไม่ลบแถว _prisma_migrations เอง (อยู่ในคอมเมนต์เท่านั้น)", () => {
      ok(down, "ไม่มี down.sql"); const s = stripSqlComments(down);
      ok(/DROP\s+TABLE\s+(IF\s+EXISTS\s+)?"TripPickupPlan"/i.test(s), "ไม่ DROP TABLE TripPickupPlan");
      for (const c of ["driverName", "endPlace", "endTime"]) ok(new RegExp(`DROP\\s+COLUMN\\s+(IF\\s+EXISTS\\s+)?"${c}"`, "i").test(s), `ไม่ DROP COLUMN ${c}`);
      ok(/DROP\s+INDEX/i.test(s) || /DROP\s+CONSTRAINT/i.test(s), "ไม่ถอยดัชนี/ข้อจำกัด UNIQUE");
      ok(!/_prisma_migrations/.test(s), "down.sql แตะ _prisma_migrations นอกคอมเมนต์");
    });
    await st("MG-8", "[code] schema + ทะเบียนขอบเขต: prisma มี model TripPickupPlan + driverName/endPlace/endTime ใน TripVehicleRun · scope.ts มี TripPickupPlan: unit", () => {
      const schema = readdirSync(join(ROOT, "prisma/schema")).map((f) => read(`prisma/schema/${f}`)).join("\n");
      ok(/model\s+TripPickupPlan\s*\{/.test(schema), "ไม่มี model TripPickupPlan");
      const vr = /model\s+TripVehicleRun\s*\{([\s\S]*?)\n\}/.exec(schema)?.[1] ?? "";
      for (const c of ["driverName", "endPlace", "endTime"]) ok(new RegExp(`\\b${c}\\s+String\\?`).test(vr), `TripVehicleRun.${c} String?`);
      ok(/\bTripPickupPlan\s*:\s*unit\b/.test(read("src/lib/core/scope.ts")), "scope.ts ไม่มี TripPickupPlan: unit");
    });
  });

  // ═══════════════ SV. บันทึกแผน ═══════════════
  await group("SV", "บันทึกแผนทั้งก้อน (CAS · id คงเดิม · MJ-1 · คีย์กันซ้ำ · ตรวจอินพุต · audit)", needSvc, async () => {
    const dep = D.S;
    let run1 = "", run2 = "", v1 = 0;
    await st("SV-1", "[service] บันทึกครั้งแรก (expectedVersion 0 · ไม่มีแถวแผน): version 1 · replayed false · warnings ว่าง · รถ 2 คัน + มาเอง 1 · ทุกแถว parseRunStops(stops) deep-equal กับที่ส่ง · คอลัมน์ใหม่ถูกเขียน · แถวแผน version 1", async () => {
      eq(await curVer(dep), 0, "version ก่อน");
      const r = await saveOk(dep, [{ resourceId: RS.van1, driverName: "พี่ชัย", endPlace: "ท่าเรืออ่าวฉลอง", endTime: "07:50", stops: [stop(B.s1, "06:45", "ป่าตอง", "ล็อบบี้"), stop(B.s2, "07:10", "กะรน")] },
        { resourceId: RS.van2, stops: [] }], [stop(B.s3, "08:00", "ท่าเรืออ่าวฉลอง")], { ver: 0 });
      eq([r.version, r.replayed], [1, false], "ผล"); warnEmpty(asRec(r.warnings), "ครั้งแรก");
      const rows = await runsOf(dep); eq(rows.length, 2, "จำนวนแถว");
      const a = rows.find((x) => x.resourceId === RS.van1), b = rows.find((x) => x.resourceId === RS.van2);
      ok(a && b, "ไม่พบแถวของรถ"); run1 = String(a?.id); run2 = String(b?.id);
      eq(jsonOf(a?.stops), [{ bookingId: B.s1.id, place: "ป่าตอง", note: "ล็อบบี้", time: "06:45" }, { bookingId: B.s2.id, place: "กะรน", note: null, time: "07:10" }], "stops ที่เขียน");
      for (const x of rows) eq(parseStops(jsonOf(x.stops)), jsonOf(x.stops), "round-trip parseRunStops");
      eq([a?.driverName, a?.endPlace, a?.endTime, b?.driverName ?? null, b?.endPlace ?? null], ["พี่ชัย", "ท่าเรืออ่าวฉลอง", "07:50", null, null], "คอลัมน์ใหม่");
      const p = await planRow(dep); ok(p, "ไม่มีแถวแผน");
      eq([num(p?.version), jsonOf(p?.selfStops), p?.updatedById], [1, [{ bookingId: B.s3.id, place: "ท่าเรืออ่าวฉลอง", note: null, time: "08:00" }], U.oa.userId], "แถวแผน");
      v1 = 1;
    });
    await st("SV-2", "[service] บันทึกครั้งที่ 2: รถที่ส่ง id ⇒ UPDATE (id + createdAt เดิม · stops ใหม่) · คันใหม่ไม่มี id ⇒ INSERT · คันที่หายจาก payload ⇒ DELETE · version 2", async () => {
      ok(run1 && run2 && v1 === 1, "SV-1 ไม่ผ่าน");
      const before = await runsOf(dep); const c1 = before.find((x) => x.id === run1)?.createdAt;
      const r = await saveOk(dep, [{ id: run1, resourceId: RS.van1, driverName: "พี่หนุ่ม", stops: [stop(B.s2, "07:05", "กะรน ซี แซนด์")] }, { resourceId: RS.van3, stops: [stop(B.s1, "06:40", "ป่าตอง")] }], [stop(B.s3, "08:00", "ท่าเรืออ่าวฉลอง")], { ver: 1 });
      eq(r.version, 2, "version");
      const rows = await runsOf(dep);
      eq(rows.map((x) => x.resourceId).sort(), [RS.van1, RS.van3].sort(), "รถหลังบันทึก");
      const a = rows.find((x) => x.resourceId === RS.van1);
      eq([a?.id, a?.createdAt?.toISOString(), a?.driverName, a?.endPlace ?? null, jsonOf(a?.stops)], [run1, c1?.toISOString(), "พี่หนุ่ม", null, [{ bookingId: B.s2.id, place: "กะรน ซี แซนด์", note: null, time: "07:05" }]], "UPDATE แถวเดิม");
      ok(!rows.some((x) => x.id === run2), "คันที่หายต้องถูกลบ");
    });
    await st("SV-3", "[service] MJ-1: runs[].id ของรอบอื่นในหน่วยเดียวกัน / ของร้านอื่น / ไม่มีจริง ⇒ INVALID_INPUT UNKNOWN_RUN · แถวรอบอื่นไม่ถูกแตะ · ไม่มีอะไรถูกเขียน", async () => {
      const other = await saveOk(D.CA, [{ resourceId: RS.van4, stops: [stop(B.ca1, "07:00", "จุดเดิม")] }], [], { ver: await curVer(D.CA) });
      ok(other, "ตั้งรอบอื่น"); const otherRun = (await runsOf(D.CA))[0]; ok(otherRun, "ไม่มีรถรอบอื่น");
      const bRun = await insertRow("TripVehicleRun", { id: rid("run"), tenantId: tB, unitId: uB, departureId: D.BB, resourceId: RS.vanB, updatedAt: new Date(), stops: "[]" });
      const s0 = await snap(dep), o0 = JSON.stringify(await runsOf(D.CA));
      for (const [id, w] of [[otherRun?.id, "รอบอื่น"], [bRun, "ร้านอื่น"], ["ไม่มีจริง", "ไม่มีจริง"]] as const)
        rej(await save(dep, [{ id: String(id), resourceId: RS.van4, stops: [stop(B.s1, "06:40", "ป่าตอง")] }], [], { ver: 2 }), "INVALID_INPUT", w, "UNKNOWN_RUN");
      eq([await snap(dep), JSON.stringify(await runsOf(D.CA))], [s0, o0], "ไม่เขียน");
    });
    await st("SV-4", "[service] MJ-1: เปลี่ยน resourceId บน id เดิม ⇒ INVALID_INPUT RUN_RESOURCE_CHANGED · ไม่เขียน (จอทำเป็นลบคันเดิม + เพิ่มคันใหม่ ⇒ id ใหม่)", async () => {
      const s0 = await snap(dep);
      rej(await save(dep, [{ id: run1, resourceId: RS.van5, stops: [stop(B.s2, "07:05", "กะรน")] }], [], { ver: 2 }), "INVALID_INPUT", "เปลี่ยนรถบน id เดิม", "RUN_RESOURCE_CHANGED");
      eq(await snap(dep), s0, "ไม่เขียน");
    });
    await st("SV-5", "[service] CAS: expectedVersion เก่า (1) / ล้ำ (9) ⇒ STALE · ไม่เขียน · version คงที่", async () => {
      const s0 = await snap(dep);
      rej(await save(dep, [], [], { ver: 1 }), "STALE", "version เก่า"); rej(await save(dep, [], [], { ver: 9 }), "STALE", "version ล้ำ");
      eq([await snap(dep), await curVer(dep)], [s0, 2], "ไม่เขียน");
    });
    await st("SV-6", "[service] คีย์กันซ้ำ (B-m5): ส่งซ้ำ key+เนื้อเดิม ⇒ replayed true · version ปัจจุบัน · warnings ว่าง · ไม่เขียน/ไม่มี audit ใหม่ · key เดิมเนื้อต่าง ⇒ INVALID_INPUT · key ที่ไม่ใช่ตัวล่าสุด ⇒ ตรวจ CAS ตามปกติ (STALE)", async () => {
      const key = `kidem${hex(4)}`; const body: [RunIn[], StopIn[]] = [[{ id: run1, resourceId: RS.van1, driverName: "พี่หนุ่ม", stops: [stop(B.s2, "07:05", "กะรน ซี แซนด์")] }], [stop(B.s3, "08:00", "ท่าเรืออ่าวฉลอง"), stop(B.s1, "08:00", "ท่าเรืออ่าวฉลอง")]];
      const r1 = await saveOk(dep, ...body, { ver: 2, key }); eq([r1.version, r1.replayed], [3, false], "ครั้งแรก");
      const s0 = await snap(dep);
      const r2 = await saveOk(dep, ...body, { ver: 2, key }); eq([r2.version, r2.replayed], [3, true], "ส่งซ้ำ"); warnEmpty(asRec(r2.warnings), "replay");
      eq(await snap(dep), s0, "replay ไม่เขียน");
      rej(await save(dep, body[0], [stop(B.s3, "07:59", "ท่าเรืออ่าวฉลอง")], { ver: 2, key }), "INVALID_INPUT", "key เดิมเนื้อต่าง");
      const key2 = `kidem2${hex(4)}`; await saveOk(dep, ...body, { ver: 3, key: key2 });
      rej(await save(dep, ...body, { ver: 2, key }), "STALE", "key เก่าที่ไม่ใช่ตัวล่าสุด");
    });
    await st("SV-7", "[service] ตรวจอินพุตเข้ม (ตัวเขียน): อักขระควบคุม · เวลา 7:5/24:00 · place ว่าง/121 ตัว · note 121 ตัว · driverName ว่าง/61 ตัว/ขึ้นบรรทัด · endTime ผิดรูป · endPlace 121 · คีย์เกิน · รถ 51 คัน · จุด 61 จุด ⇒ INVALID_INPUT ไม่เขียน · path ชี้ช่อง (runs[0].stops[1].time)", async () => {
      const v = await curVer(dep); const s0 = await snap(dep);
      const base = (o: Partial<RunIn> = {}, st2: Partial<StopIn> = {}): RunIn[] => [{ resourceId: RS.van1, id: run1, ...o, stops: [stop(B.s2, "07:05", "กะรน"), { ...stop(B.s1, "06:40", "ป่าตอง"), ...st2 }] }];
      const cases: [RunIn[], string][] = [
        [base({}, { place: "ป่า\u0000ตอง" }), "place NUL"], [base({}, { place: "ป่า\nตอง" }), "place ขึ้นบรรทัด"], [base({}, { time: "7:5" }), "time 7:5"], [base({}, { time: "24:00" }), "time 24:00"],
        [base({}, { place: "   " }), "place ว่าง"], [base({}, { place: "ก".repeat(121) }), "place 121"], [base({}, { note: "ก".repeat(121) }), "note 121"], [base({}, { note: "a\u0007b" }), "note ควบคุม"],
        [base({ driverName: "" }), "driverName ว่าง"], [base({ driverName: "ก".repeat(61) }), "driverName 61"], [base({ driverName: "พี่\nชัย" }), "driverName ขึ้นบรรทัด"],
        [base({ endTime: "7:50" }), "endTime"], [base({ endPlace: "ท".repeat(121) }), "endPlace 121"], [[{ ...base()[0], extra: 1 } as RunIn], "คีย์เกินในรถ"],
        [Array.from({ length: 51 }, (_, i) => ({ resourceId: `r${i}`, stops: [] })), "รถ 51 คัน"],
        [[{ resourceId: RS.van1, id: run1, stops: Array.from({ length: 61 }, (_, i) => ({ bookingId: `x${i}`, place: "p", note: null, time: "06:00" })) }], "61 จุด"],
      ];
      for (const [runs, w] of cases) rej(await save(dep, runs, [], { ver: v }), "INVALID_INPUT", w);
      const r = await save(dep, base({}, { time: "6:4" }), [], { ver: v });
      rej(r, "INVALID_INPUT", "เวลาผิดรูป (path)"); eq(pathOf(r), "runs[0].stops[1].time", "path");
      eq(await snap(dep), s0, "ไม่เขียน");
    });
    await st("SV-8", "[service] B-m7: เวลารับหลังเวลาออก (08:01 · ออก 08:00) ⇒ INVALID_INPUT PICKUP_AFTER_DEPART · = เวลาออก (08:00) ผ่าน", async () => {
      const v = await curVer(dep);
      rej(await save(dep, [{ id: run1, resourceId: RS.van1, stops: [stop(B.s2, "08:01", "กะรน")] }], [], { ver: v }), "INVALID_INPUT", "08:01", "PICKUP_AFTER_DEPART");
      V(await save(dep, [{ id: run1, resourceId: RS.van1, stops: [stop(B.s2, "08:00", "กะรน")] }], [], { ver: v }), "08:00");
    });
    await st("SV-9", "[service] รถต้องเป็น VAN|OTHER active ของหน่วย: BOAT/GUIDE ⇒ RESOURCE_KIND · ปิดใช้ ⇒ RESOURCE_KIND|RESOURCE_INACTIVE · ไม่มีจริง ⇒ NOT_FOUND|INVALID_INPUT · OTHER ผ่าน · รถเดียวกันสองคันในแผน ⇒ DUPLICATE_RUN", async () => {
      const v = await curVer(dep); const s0 = await snap(dep);
      rej(await save(dep, [{ resourceId: RS.boat1, stops: [] }], [], { ver: v }), "RESOURCE_KIND", "BOAT");
      rej(await save(dep, [{ resourceId: RS.guide1, stops: [] }], [], { ver: v }), "RESOURCE_KIND", "GUIDE");
      rej(await save(dep, [{ resourceId: RS.vanOff, stops: [] }], [], { ver: v }), ["RESOURCE_KIND", "RESOURCE_INACTIVE"], "ปิดใช้");
      rej(await save(dep, [{ resourceId: "ไม่มีรถนี้", stops: [] }], [], { ver: v }), ["NOT_FOUND", "INVALID_INPUT"], "ไม่มีจริง");
      rej(await save(dep, [{ resourceId: RS.van6, stops: [] }, { resourceId: RS.van6, stops: [] }], [], { ver: v }), "DUPLICATE_RUN", "รถซ้ำ");
      eq(await snap(dep), s0, "ไม่เขียน");
      V(await save(dep, [{ id: run1, resourceId: RS.van1, stops: [stop(B.s2, "07:05", "กะรน")] }, { resourceId: RS.oth1, stops: [stop(B.s1, "06:40", "ป่าตอง")] }], [], { ver: v }), "OTHER");
    });
    await st("SV-10", "[service] ที่นั่งเกิน = เตือนไม่กัก: van3 (2 ที่) รับ 3 คน ⇒ บันทึกได้ + SEAT_OVER [{runId, people 3, seats 2}] · รถไม่ตั้งที่นั่ง (van2 · null) รับ 5 คน ⇒ ไม่เตือน", async () => {
      const v = await curVer(dep);
      const r = await saveOk(dep, [{ resourceId: RS.van3, stops: [stop(B.s2, "07:05", "กะรน")] }, { resourceId: RS.van2, stops: [stop(B.s1, "06:40", "ป่าตอง"), stop(B.s3, "06:50", "กะตะ")] }], [], { ver: v });
      const run3 = (await runOfRes(dep, "van3"))?.id;
      eq(asArr(asRec(r.warnings)?.SEAT_OVER), [{ runId: run3, people: 3, seats: 2 }], "SEAT_OVER");
      eq(num(asRec(r.warnings)?.DROPPED_STALE ?? 0), 0, "DROPPED_STALE");
    });
    await st("SV-11", "[service] audit 1 แถวต่อการบันทึก: trips.runs.saved · targetType TripDeparture · targetId รอบ · actorId ผู้บันทึก · after ⊆ สัญญา N-7 · version ตรงผล", async () => {
      const n0 = (await auditsOf("trips.runs.saved", dep)).length; const v = await curVer(dep);
      const r = await saveOk(dep, [{ id: (await runOfRes(dep, "van3"))?.id, resourceId: RS.van3, stops: [stop(B.s2, "07:05", "กะรน")] }], [stop(B.s1, "08:00", "ท่าเรือ")], { ver: v, tag: "ed" });
      const rows = await auditsOf("trips.runs.saved", dep); const a = rows[rows.length - 1];
      eq([rows.length, a?.targetType, a?.targetId, a?.actorId, a?.unitId, num(a?.after?.version), a?.after?.departureId], [n0 + 1, "TripDeparture", dep, U.ed.userId, uA, num(r.version), dep], "แถว audit");
      const extra = Object.keys(a?.after ?? {}).filter((k) => !AUDIT_AFTER_OK.has(k)); eq(extra, [], "คีย์ after นอกสัญญา");
    });
    await st("SV-12", "[service] แผนว่าง (runs [] self []) ⇒ ลบรถทุกคันของแผน · selfStops [] · version +1", async () => {
      const v = await curVer(dep); const r = await saveOk(dep, [], [], { ver: v });
      eq([r.version, (await runsOf(dep)).length, jsonOf((await planRow(dep))?.selfStops)], [v + 1, 0, []], "ว่าง");
    });
  });

  // ═══════════════ ST. การจองค้าง ═══════════════
  await group("ST", "การจองค้าง (MJ-2 · ซ้ำ · รถ∩มาเอง · ตัวโหลดแยกจุดค้าง)", needSvc, async () => {
    const dep = D.T;
    await st("ST-1", "[service] MJ-2: การจองที่ไม่อยู่ใน (ร้าน, หน่วย) — ไม่มีจริง / หน่วยอื่น / ร้านอื่น ⇒ INVALID_INPUT UNKNOWN_BOOKING (ทั้งในรถและมาเอง) · ไม่เขียน", async () => {
      const v = await curVer(dep); const s0 = await snap(dep);
      for (const [id, w] of [["ไม่มีการจองนี้", "ไม่มีจริง"], [B.a2.id, "หน่วยอื่น"], [B.bb.id, "ร้านอื่น"]] as const) {
        rej(await save(dep, [{ resourceId: RS.van7, stops: [{ bookingId: id, place: "x", note: null, time: "07:00" }] }], [], { ver: v }), "INVALID_INPUT", `${w} (รถ)`, "UNKNOWN_BOOKING");
        rej(await save(dep, [], [{ bookingId: id, place: "x", note: null, time: "08:00" }], { ver: v }), "INVALID_INPUT", `${w} (มาเอง)`, "UNKNOWN_BOOKING");
      }
      eq(await snap(dep), s0, "ไม่เขียน");
    });
    await st("ST-2", "[service] การจองอยู่ทั้งในรถและมาเอง ⇒ INVALID_INPUT DUPLICATE_STOP · ซ้ำสองคัน ⇒ DUPLICATE_STOP · ซ้ำในคันเดียว ⇒ DUPLICATE_STOP · ซ้ำในมาเอง ⇒ DUPLICATE_STOP · ไม่เขียน", async () => {
      const v = await curVer(dep); const s0 = await snap(dep);
      rej(await save(dep, [{ resourceId: RS.van7, stops: [stop(B.t1, "07:00", "a")] }], [stop(B.t1, "08:00", "b")], { ver: v }), "INVALID_INPUT", "รถ∩มาเอง", "DUPLICATE_STOP");
      rej(await save(dep, [{ resourceId: RS.van7, stops: [stop(B.t1, "07:00", "a")] }, { resourceId: RS.van8, stops: [stop(B.t1, "07:10", "a")] }], [], { ver: v }), "INVALID_INPUT", "สองคัน", "DUPLICATE_STOP");
      rej(await save(dep, [{ resourceId: RS.van7, stops: [stop(B.t1, "07:00", "a"), stop(B.t1, "07:10", "b")] }], [], { ver: v }), "INVALID_INPUT", "คันเดียว", "DUPLICATE_STOP");
      rej(await save(dep, [], [stop(B.t1, "08:00", "a"), stop(B.t1, "08:00", "b")], { ver: v }), "INVALID_INPUT", "มาเองซ้ำ", "DUPLICATE_STOP");
      eq(await snap(dep), s0, "ไม่เขียน");
    });
    let vmBefore: Rec = {};
    await st("ST-3", "[service] MJ-2: เปิดจอ (ตัวโหลด) → การจองถูกย้ายรอบ (แถวเดิม departureId เปลี่ยน) + ถูกยกเลิก + การจอง HOLD ⇒ บันทึกได้ · ทิ้ง 3 จุด DROPPED_STALE 3 · จุดอื่นถูกเขียน · จุดที่ทิ้งไม่อยู่ในฐาน", async () => {
      await saveOk(dep, [{ resourceId: RS.van7, stops: [stop(B.t1, "06:45", "ป่าตอง"), stop(B.t2, "07:00", "กะรน")] }], [stop(B.t3, "08:00", "ท่าเรือ")]);
      vmBefore = await vmOk(dep);
      await pool.query(`UPDATE "TripBooking" SET "departureId" = $2 WHERE id = $1`, [B.t2.id, D.T2]); await setStatus(B.t3.id, "CANCELLED"); await setStatus(B.t5.id, "HOLD");
      const run = (await runsOf(dep))[0];
      const r = await saveOk(dep, [{ id: run?.id, resourceId: RS.van7, stops: [stop(B.t1, "06:45", "ป่าตอง"), stop(B.t2, "07:00", "กะรน"), stop(B.t5, "07:10", "กะตะ")] }], [stop(B.t3, "08:00", "ท่าเรือ"), stop(B.t4, "08:00", "ท่าเรือ")], { ver: num(vmBefore.version) });
      eq(num(asRec(r.warnings)?.DROPPED_STALE), 3, "DROPPED_STALE");
      const after = await runsOf(dep);
      eq([jsonOf(after[0]?.stops), jsonOf((await planRow(dep))?.selfStops)], [[{ bookingId: B.t1.id, place: "ป่าตอง", note: null, time: "06:45" }], [{ bookingId: B.t4.id, place: "ท่าเรือ", note: null, time: "08:00" }]], "จุดที่เหลือ");
    });
    await st("ST-4", "[service] ตัวโหลดแยกจุดค้าง (MJ-2 ข้อท้าย): แถวที่ปลูกให้มีจุดของการจองยกเลิก (ในรถ + มาเอง) ⇒ ไม่อยู่ใน runs[].stops/self · อยู่ใน stale [{runId, bookingId}] / [{runId null, bookingId}] · บันทึกครั้งถัดไปด้วย stops ของตัวโหลดล้างจุดค้างให้", async () => {
      const run = (await runsOf(dep))[0]; ok(run, "ไม่มีรถ");
      await pool.query(`UPDATE "TripVehicleRun" SET stops = $2::jsonb WHERE id = $1`, [run.id, JSON.stringify([...(jsonOf(run.stops) as Rec[]), { bookingId: B.t3.id, place: "ค้างในรถ", note: null, time: "07:20" }])]);
      await pool.query(`UPDATE "TripPickupPlan" SET "selfStops" = $2::jsonb WHERE "departureId" = $1`, [dep, JSON.stringify([{ bookingId: B.t4.id, place: "ท่าเรือ", note: null, time: "08:00" }, { bookingId: B.t2.id, place: "ค้างมาเอง", note: null, time: "08:00" }])]);
      const vm = await vmOk(dep);
      const r0 = asArr(vm.runs).find((x) => x.id === run.id) ?? {};
      eq([asArr(r0.stops).map((s) => s.bookingId), asArr(vm.self).map((s) => s.bookingId)], [[B.t1.id], [B.t4.id]], "จุดใช้ได้");
      const stale = asArr(vm.stale).map((s) => [s.runId ?? null, s.bookingId]).sort((a, b) => String(a[1]).localeCompare(String(b[1])));
      eq(stale, [[run.id, B.t3.id], [null, B.t2.id]].sort((a, b) => String(a[1]).localeCompare(String(b[1]))), "stale");
      ok(!JSON.stringify(vm.runs).includes("ค้างในรถ") && !JSON.stringify(vm.self).includes("ค้างมาเอง"), "จุดค้างโผล่ใน runs/self");
      const r = await saveOk(dep, asArr(vm.runs).map((x) => ({ id: String(x.id), resourceId: String(x.resourceId), stops: asArr(x.stops) as unknown as StopIn[] })), asArr(vm.self) as unknown as StopIn[], { ver: num(vm.version) });
      eq(num(asRec(r.warnings)?.DROPPED_STALE ?? 0), 0, "ไม่มีจุดค้างใน payload");
      const flatStops = JSON.stringify([...(await runsOf(dep)).map((x) => x.stops), (await planRow(dep))?.selfStops]);
      ok(!flatStops.includes(B.t3.id) && !flatStops.includes(B.t2.id), "จุดค้างยังอยู่ในฐานหลังบันทึก");
    });
    await st("ST-5", "[service] การจองใหม่หลังจัดรถ ⇒ อยู่ใน unassigned ของตัวโหลด (มี createdAt) + กลุ่ม UNASSIGNED ของใบรายชื่อ (ไม่หายเงียบ)", async () => {
      const nb = await mkBooking("PA", dep, 2);
      const vm = await vmOk(dep); const u = asArr(vm.unassigned).find((x) => x.bookingId === nb.id);
      ok(u && typeof u.createdAt === "string" && !Number.isNaN(Date.parse(String(u.createdAt))), `unassigned ต้องมีการจองใหม่ + createdAt: ${fmt(u)}`);
      const m = await manifest(dep); const g = asArr(m.groups).find((x) => x.kind === "UNASSIGNED");
      ok(asArr(g?.rows).some((r) => r.bookingId === nb.id), "ใบรายชื่อไม่มีการจองใหม่ในกลุ่มยังไม่จัด");
    });
  });

  // ═══════════════ RS. ทรัพยากร ═══════════════
  await group("RS", "ทรัพยากร (มอบอัตโนมัติ · ชน · MJ-3 รอบยกเลิก · ลบรถไม่ปลด)", needSvc, async () => {
    const dep = D.R;
    await st("RS-1", "[service] รถที่ยังไม่ถูกมอบ ⇒ บันทึกมอบให้รอบ (TripResourceUse active 1) + audit trips.resource.assign ต่อคัน after {resourceId, useId, via \"RUNS\"} (B-m6) · บันทึกซ้ำไม่มอบซ้ำ/ไม่ audit ซ้ำ", async () => {
      await saveOk(dep, [{ resourceId: RS.van9, stops: [stop(B.r1, "07:00", "ป่าตอง")] }]);
      const u = (await usesOf(dep)).filter((x) => x.resourceId === RS.van9 && x.active); eq(u.length, 1, "แถวใช้ active");
      const a = (await auditsOf("trips.resource.assign", dep)).filter((x) => x.after?.resourceId === RS.van9);
      eq(a.map((x) => x.after), [{ resourceId: RS.van9, useId: u[0]?.id, via: "RUNS" }], "audit");
      await saveOk(dep, [{ id: (await runOfRes(dep, "van9"))?.id, resourceId: RS.van9, stops: [stop(B.r1, "06:55", "ป่าตอง")] }]);
      eq([(await usesOf(dep)).filter((x) => x.resourceId === RS.van9 && x.active).length, (await auditsOf("trips.resource.assign", dep)).length], [1, 1], "ไม่ซ้ำ");
    });
    await st("RS-2", "[service] รถที่ถูกมอบแล้วผ่านแผงรอบ (assignResource) ⇒ ไม่สร้างแถวใช้ใหม่ ไม่ audit assign เพิ่ม", async () => {
      ok((await call("assignResource", ctxOf("oa"), { unitId: uA, departureId: dep, resourceId: RS.van10 })).ok === true, "assignResource");
      const n0 = (await auditsOf("trips.resource.assign", dep)).length;
      await saveOk(dep, [{ id: (await runOfRes(dep, "van9"))?.id, resourceId: RS.van9, stops: [stop(B.r1, "06:55", "ป่าตอง")] }, { resourceId: RS.van10, stops: [] }]);
      eq([(await usesOf(dep)).filter((x) => x.resourceId === RS.van10 && x.active).length, (await auditsOf("trips.resource.assign", dep)).length], [1, n0], "ไม่มอบซ้ำ");
    });
    await st("RS-3", "[service] รถชนรอบอื่น (สินค้าอื่น เวลาทับ · กันชนข้ามสินค้า T0.3) ⇒ RESOURCE_CLASH + resourceId + clash {localDate, productTitle, timeText} (12c §5 ข้อ 6) · ไม่เขียนแผน/แถวใช้", async () => {
      ok((await call("assignResource", ctxOf("oa"), { unitId: uA, departureId: D.RX, resourceId: RS.van11 })).ok === true, "มอบ van11 ให้รอบ RX");
      const s0 = await snap(dep); const v = await curVer(dep);
      const r = await save(dep, [{ resourceId: RS.van11, stops: [stop(B.r1, "07:00", "ป่าตอง")] }], [], { ver: v });
      rej(r, "RESOURCE_CLASH", "ชน");
      const c = asRec(r.clash) ?? {};
      eq([r.resourceId, c.localDate, c.productTitle, typeof c.timeText === "string" && /\d{2}:\d{2}/.test(String(c.timeText))], [RS.van11, "2027-04-14", "ทดสอบ PX", true], "รายละเอียดรอบที่ชน");
      eq(await snap(dep), s0, "ไม่เขียน");
    });
    await st("RS-4", "[service] MJ-3: รอบ CANCELLED ⇒ BAD_STATE (ตรวจจากแถวที่ล็อก) · ไม่มี TripResourceUse active ใหม่บนรอบนั้น · ไม่เขียนแผน", async () => {
      await pool.query(`UPDATE "TripDeparture" SET status = 'CANCELLED' WHERE id = $1`, [D.CA]);
      const u0 = JSON.stringify(await usesOf(D.CA)); const v = await curVer(D.CA);
      rej(await save(D.CA, [{ resourceId: RS.van12, stops: [stop(B.ca1, "07:00", "x")] }], [], { ver: v }), "BAD_STATE", "รอบยกเลิก");
      eq([JSON.stringify(await usesOf(D.CA)), await curVer(D.CA)], [u0, v], "ไม่มอบ/ไม่เขียน");
    });
    await st("RS-5", "[service] B8: ลบรถออกจากแผน ⇒ แถวรถหาย แต่ TripResourceUse ของรถยัง active (ปลดที่แผงรอบเท่านั้น)", async () => {
      await saveOk(dep, [{ id: (await runOfRes(dep, "van9"))?.id, resourceId: RS.van9, stops: [stop(B.r1, "06:55", "ป่าตอง")] }]);
      eq([!!(await runOfRes(dep, "van10")), (await usesOf(dep)).filter((x) => x.resourceId === RS.van10 && x.active).length], [false, 1], "ไม่ปลด");
    });
  });

  // ═══════════════ CC. ยิงพร้อมกัน ═══════════════
  await group("CC", "ยิงพร้อมกัน (CAS · คีย์ · ∥ ยกเลิกรอบ · ∥ มอบรถ · ∥ ย้ายการจอง)", needSvc, async () => {
    const dl = (rs: Rec[]) => rs.filter((r) => r.ok === "THROW" || /40P01|deadlock|40001/i.test(JSON.stringify(r)));
    await st("CC-1", "[service] 20 คำขอบันทึกพร้อมกัน version เดียวกัน คีย์ต่างกัน ⇒ สำเร็จ 1 · ที่เหลือ STALE 19 · ไม่มี throw/40P01 · version +1 · audit +1", async () => {
      const dep = D.C1; const v = await curVer(dep); const a0 = (await auditsOf("trips.runs.saved", dep)).length;
      const rs = await Promise.all(Array.from({ length: 20 }, (_, i) => save(dep, [{ resourceId: RS.van12, driverName: `c${i}`, stops: [stop(B.c1, "07:00", "ป่าตอง")] }], [stop(B.c2, "08:00", "ท่าเรือ")], { ver: v })));
      eq(dl(rs), [], "throw/deadlock");
      eq([rs.filter((r) => r.ok === true).length, rs.filter((r) => r.ok === false && r.code === "STALE").length], [1, 19], "ผล");
      eq([await curVer(dep), (await auditsOf("trips.runs.saved", dep)).length, (await runsOf(dep)).length], [v + 1, a0 + 1, 1], "หลังจบ");
    });
    await st("CC-2", "[service] 20 คำขอพร้อมกัน key+เนื้อเดียวกัน ⇒ ทุกคำขอ ok · replayed false 1 · true 19 · version +1", async () => {
      const dep = D.C1; const v = await curVer(dep); const key = `kcc${hex(4)}`; const run = (await runsOf(dep))[0];
      const rs = await Promise.all(Array.from({ length: 20 }, () => save(dep, [{ id: run?.id, resourceId: RS.van12, driverName: "เดียวกัน", stops: [stop(B.c1, "07:05", "ป่าตอง")] }], [stop(B.c2, "08:00", "ท่าเรือ")], { ver: v, key })));
      eq(dl(rs), [], "throw/deadlock");
      const outs = rs.map((r) => (r.ok === true ? asRec(r.value) ?? r : null));
      eq([outs.filter((o) => o && o.replayed === false).length, outs.filter((o) => o && o.replayed === true).length, await curVer(dep)], [1, 19, v + 1], "ผล");
    });
    await st("CC-3", "[service] MJ-3: บันทึก (มอบรถใหม่) ∥ cancelDepartureWithBookings × 3 รอบ ⇒ ทุกคำขอจบ (ไม่มี throw/deadlock) · รอบที่จบเป็น CANCELLED ไม่มี TripResourceUse active", async () => {
      for (let i = 1; i <= 3; i++) {
        const dep = D[`K${i}`]; const dv = num((await q<{ v: number }>(`SELECT version AS v FROM "TripDeparture" WHERE id = $1`, [dep]))[0]?.v);
        const [s, c] = await Promise.all([save(dep, [{ resourceId: RS[`van${i}`], stops: [stop(B[`k${i}`], "07:00", "ป่าตอง")] }], [], { ver: await curVer(dep) }),
          call("cancelDepartureWithBookings", ctxOf("oa"), { unitId: uA, departureId: dep, expectedVersion: dv, kind: "EXTERNAL", reason: "คลื่นลมแรง ประกาศเตือนภัย", confirmBookings: 1, idempotencyKey: `cd${hex(6)}` }, { now: NOW0 })]);
        eq(dl([s, c]), [], `รอบ ${i}: throw/deadlock`);
        ok(s.ok === true || ["BAD_STATE", "STALE"].includes(String(s.code)), `รอบ ${i} save: ${fmt(s)}`);
        ok(c.ok === true || c.code === "STATE_CONFLICT", `รอบ ${i} cancel: ${fmt(c)}`);
        const stt = (await q<{ s: string }>(`SELECT status AS s FROM "TripDeparture" WHERE id = $1`, [dep]))[0]?.s;
        if (stt === "CANCELLED") eq((await usesOf(dep)).filter((u) => u.active).length, 0, `รอบ ${i}: แถวใช้ active บนรอบยกเลิก`);
      }
    });
    await st("CC-4", "[service] บันทึก (มอบรถ V ให้รอบ X) ∥ assignResource (V → รอบ Y เวลาทับ) × 3 ⇒ ทั้งคู่จบ · V active บนรอบเดียว · ฝ่ายแพ้ได้ RESOURCE_CLASH · แผนของฝ่ายแพ้ไม่ถูกเขียน", async () => {
      for (let i = 1; i <= 3; i++) {
        const X = D[`X${i}`], Y = D[`Y${i}`], van = RS[`van${i + 3}`]; const v = await curVer(X);
        const [s, a] = await Promise.all([save(X, [{ resourceId: van, stops: [stop(B[`x${i}`], "07:00", "ป่าตอง")] }], [], { ver: v }), call("assignResource", ctxOf("oa"), { unitId: uA, departureId: Y, resourceId: van })]);
        eq(dl([s, a]), [], `รอบ ${i}: throw/deadlock`);
        const onX = (await usesOf(X)).filter((u) => u.resourceId === van && u.active).length, onY = (await usesOf(Y)).filter((u) => u.resourceId === van && u.active).length;
        eq(onX + onY, 1, `รอบ ${i}: V active รวม`);
        if (s.ok === true) { eq([onX, a.code], [1, "RESOURCE_CLASH"], `รอบ ${i}: save ชนะ`); } else { rej(s, "RESOURCE_CLASH", `รอบ ${i}: save แพ้`); eq([onY, await curVer(X)], [1, v], `รอบ ${i}: แผนไม่ถูกเขียน`); }
      }
    });
    await st("CC-5", "[service] บันทึก ∥ changeTripBooking (ย้ายการจองในแผนไปรอบอื่น) × 2 ⇒ ทั้งคู่จบ · ย้ายสำเร็จ ⇒ ใบรายชื่อของรอบเดิมไม่มีการจองนั้นในกลุ่มรถ · ไม่มี throw/deadlock", async () => {
      for (let i = 1; i <= 2; i++) {
        const dep = D[`MV${i}`], to = D[`MT${i}`], b = B[`mv${i}`];
        const ctx = staff(uA); const ln = lineOf("PA", to, 1);
        const quote = V(await call("quoteTrips", ctx, { lines: [ln] }, {}), "quote");
        const bv = num((await q<{ v: number }>(`SELECT version AS v FROM "TripBooking" WHERE id = $1`, [b.id]))[0]?.v);
        const [s, m] = await Promise.all([save(dep, [{ resourceId: RS[`van${i + 6}`], stops: [stop(b, "07:00", "ป่าตอง"), stop(B[`mw${i}`], "07:10", "กะรน")] }], [], { ver: await curVer(dep) }),
          call("changeTripBooking", ctx, { bookingId: b.id, expectedVersion: bv, line: ln, quoteId: quote.quoteId, quoteExpiresAt: quote.expiresAt, idempotencyKey: `m${hex(6)}` }, {})]);
        eq(dl([s, m]), [], `รอบ ${i}: throw/deadlock`);
        ok(s.ok === true, `รอบ ${i} save: ${fmt(s)}`); ok(m.ok === true, `รอบ ${i} ย้าย: ${fmt(m)}`);
        const vm = await manifest(dep);
        ok(!asArr(vm.groups).filter((g) => g.kind === "RUN").some((g) => asArr(g.rows).some((r) => r.bookingId === b.id)), `รอบ ${i}: การจองที่ย้ายแล้วยังอยู่ในรถ`);
      }
    });
  });

  // ═══════════════ LD. ตัวโหลด ═══════════════
  await group("LD", "ตัวโหลดอ่านสแนปช็อตเดียว (MJ-4) · ไม่เขียนฐาน", needSvc, async () => {
    const dep = D.L;
    const saveTagged = async () => { const v = await curVer(dep); const run = (await runsOf(dep))[0]; return save(dep, [{ ...(run ? { id: run.id } : {}), resourceId: RS.van13, driverName: `d${v + 1}`, stops: [stop(B.l1, "07:00", "ป่าตอง")] }], [], { ver: v }); };
    const consistent = (vm: Rec, what: string) => { const d = asArr(vm.runs)[0]?.driverName; eq(d, `d${num(vm.version)}`, `${what}: driverName ของรถต้องมาจาก version เดียวกับ vm.version (${num(vm.version)})`); };
    await st("LD-1", "[service] แทรกการบันทึกก่อนคำสั่ง SQL ลำดับ k = 1..12 ของตัวโหลด (ตัวแทรกระดับ pg) ⇒ ทุก vm: รถ/มาเอง สอดคล้องกับ vm.version · vm.version เก่ากว่าฐาน ⇒ บันทึกด้วย vm นั้นได้ STALE · ต้องแทรกได้ ≥ 1 ครั้ง", async () => {
      V(await saveTagged(), "ตั้งต้น");
      let fired = 0;
      for (let k = 1; k <= 12; k++) {
        const h: Hook = { at: k, seen: 0, fired: false, busy: false, fire: async () => { fired++; const r = await saveTagged(); ok(r.ok === true, `บันทึกที่แทรก: ${fmt(r)}`); }, done: null };
        HOOK = h; let vm: Rec = {};
        try { vm = await vmOk(dep); } finally { HOOK = null; }
        await h.done;
        consistent(vm, `k=${k}`);
        if (num(vm.version) < (await curVer(dep))) rej(await save(dep, asArr(vm.runs).map((x) => ({ id: String(x.id), resourceId: String(x.resourceId), driverName: "lost", stops: asArr(x.stops) as unknown as StopIn[] })), [], { ver: num(vm.version) }), "STALE", `k=${k}: บันทึกด้วย vm เก่า`);
      }
      ok(fired >= 1, "ตัวแทรกไม่เคยทำงาน");
      INFO.push(`LD-1: แทรกได้ ${fired}/12 ตำแหน่ง`);
    });
    await st("LD-2", "[service] โหลด ∥ บันทึก 15 รอบ ⇒ ทุก vm สอดคล้อง (driverName = d<version>)", async () => {
      for (let i = 0; i < 15; i++) { const [l, s] = await Promise.all([load(dep), saveTagged()]); ok(s.ok === true || s.code === "STALE", fmt(s)); consistent(V(l, "load"), `รอบ ${i}`); }
    });
    await st("LD-3", "[service] ตัวโหลดไม่เขียนฐาน: แผน/รถ/แถวใช้/audit ก่อน-หลังโหลด 3 บทบาท × 2 ครั้ง เท่าเดิม · รอบไม่มีแผน ⇒ version 0 · plan.savedAt null · ไม่สร้างแถวแผน", async () => {
      const s0 = await snap(dep); for (const t of ["oa", "ed", "ve", "oa", "ed", "ve"]) await vmOk(dep, { tag: t }); eq(await snap(dep), s0, "ไม่เขียน");
      const vm = await vmOk(D.RM); const p = asRec(vm.plan) ?? {};
      eq([num(vm.version), num(p.version), p.savedAt ?? null, await planRow(D.RM)], [0, 0, null, null], "รอบไม่มีแผน");
    });
  });

  // ═══════════════ RM. ข้อความเตือน ═══════════════
  await group("RM", "ข้อความเตือนวันก่อนเดินทาง (MJ-5) + pickupFactsOf ไม่รวมผู้มาเอง (MJ-6)", needSvc, async () => {
    const dep = D.RM, ymd = "2027-05-02";
    await st("RM-1", "[service] vm.reminder = { windowFrom: วันก่อน 17:00 ไทย (ISO), started } · NOW0 ⇒ false · หลัง 17:00 ⇒ true · ใบรายชื่อมี reminder เดียวกัน (12c §5 ข้อ 1)", async () => {
      eq(asRec((await vmOk(dep)).reminder), { windowFrom: REM_FROM(ymd), started: false }, "ก่อน");
      eq(asRec((await vmOk(dep, { now: AFTER_REM(ymd) })).reminder), { windowFrom: REM_FROM(ymd), started: true }, "หลัง");
      eq(asRec((await manifest(dep)).reminder), { windowFrom: REM_FROM(ymd), started: false }, "ใบรายชื่อ");
    });
    await st("RM-2", "[service] บันทึกก่อนเวลาเตือน ⇒ ไม่มี AFTER_REMINDER · บันทึกหลังเวลาเตือน: แก้เวลา 1 การจอง + เพิ่ม 1 การจอง + ไม่แตะ 1 ⇒ AFTER_REMINDER {changed 2}", async () => {
      const r0 = await saveOk(dep, [{ resourceId: RS.van14, stops: [stop(B.rm1, "06:45", "ป่าตอง"), stop(B.rm2, "07:00", "กะรน")] }], [stop(B.rm4, "08:00", "ท่าเรือ")]);
      ok(asRec(r0.warnings)?.AFTER_REMINDER === undefined || asRec(r0.warnings)?.AFTER_REMINDER === null, `ก่อนเวลา: ${fmt(r0.warnings)}`);
      const run = (await runsOf(dep))[0];
      const r1 = await saveOk(dep, [{ id: run?.id, resourceId: RS.van14, stops: [stop(B.rm1, "06:45", "ป่าตอง"), stop(B.rm2, "06:55", "กะรน"), stop(B.rm3, "07:10", "กะตะ")] }], [stop(B.rm4, "08:00", "ท่าเรือ")], { now: AFTER_REM(ymd) });
      eq(asRec(asRec(r1.warnings)?.AFTER_REMINDER), { changed: 2 }, "AFTER_REMINDER");
    });
    await st("RM-3", "[service] MJ-6: pickupFactsOf ของรอบที่มีแผน = {time, place} ของการจองในรถเท่านั้น (ผลเท่าที่คำนวณจากแถวรถตรง) · ผู้มาเองไม่อยู่ในแผนที่ ⇒ ข้อความ T1.8 ของผู้มาเองยังเป็น \"ร้านจะแจ้งเวลารับ\" + meetingPoint", async () => {
      const pf = MANI?.pickupFactsOf as AnyFn; const tdb = DBM?.tenantDb as AnyFn;
      const m = (await pf({ db: tdb({ tenantId: tA, unitId: uA }), tenantId: tA, unitId: uA }, dep)) as Map<string, unknown>;
      const exp = new Map<string, unknown>(); for (const r of await runsOf(dep)) for (const s of parseStops(jsonOf(r.stops))) if (!exp.has(String(s.bookingId))) exp.set(String(s.bookingId), { time: s.time, place: s.place });
      eq([...m.entries()].sort(), [...exp.entries()].sort(), "pickupFactsOf = แถวรถ");
      ok(!m.has(B.rm4.id), "ผู้มาเองอยู่ใน pickupFactsOf (MJ-6 ห้าม)");
    });
  });

  // ═══════════════ PS. proposeStops ═══════════════
  await group("PS", "proposeStops (pure · ค่าเสนอจากโซน · time null + source · ข้ามวันไม่รับ)", () => (!TR ? "ไม่มีโมดูล trips" : !has("proposeStops") ? "facade ยังไม่มี proposeStops" : null), async () => {
    const Z = (id: string, kind: string, th: string, off: number, win: number, sort: number, active = true): Rec => ({ id, unitId: "u", kind, name: { th, en: null }, areas: null, pickupOffsetMin: off, windowMin: win, surchargeSatang: 0, basis: "PER_BOOKING", active, sortOrder: sort, corrupt: false });
    const zones = [Z("zin", "ZONE", "ในเขต", 75, 50, 0), Z("zout", "ZONE", "นอกเขต", 105, 25, 1), Z("zself", "SELF", "มาเอง จุดนัด", 0, 0, 2), Z("zoff", "ZONE", "ปิดแล้ว", 60, 30, 3, false)];
    const bk = (bookingId: string, code: string, zoneId: string | null, hint: string | null = null): Rec => ({ bookingId, code, zoneId, hint });
    const P = (input: Rec) => asArr(fn("proposeStops")(input));
    const by = (xs: Rec[]) => Object.fromEntries(xs.map((x) => [String(x.bookingId), [x.time, x.place, x.source]]));
    await st("PS-1", "[pure] โซนในเขต (ออก 08:00) ⇒ 06:45 ZONE · นอกเขต ⇒ 06:15 ZONE · place = hint ถ้ามี ไม่งั้นชื่อโซน · ไม่เลือกคัน (ไม่มี runId/resourceId)", () => {
      const out = P({ departTime: "08:00", meetingPoint: "ท่าเรือ", zones, bookings: [bk("b1", "TR-1", "zin", "กะตะ บีช รีสอร์ต"), bk("b2", "TR-2", "zout")] });
      eq(by(out), { b1: ["06:45", "กะตะ บีช รีสอร์ต", "ZONE"], b2: ["06:15", "นอกเขต", "ZONE"] }, "ค่าเสนอ");
      ok(![...keysDeep(out)].some((k) => /^(runId|resourceId|vanId|vehicle)/i.test(k)), "มีการเลือกคัน");
    });
    await st("PS-2", "[pure] B-m8: ไม่มีโซน / โซนไม่รู้จัก / โซนปิด ⇒ time null · source FIRST_ZONE|NONE · place = hint ถ้ามี", () => {
      const out = P({ departTime: "08:00", meetingPoint: null, zones, bookings: [bk("b1", "TR-1", null, "โรงแรม A"), bk("b2", "TR-2", "zunknown"), bk("b3", "TR-3", "zoff")] });
      for (const x of out) { eq(x.time, null, `${x.bookingId} time`); ok(["FIRST_ZONE", "NONE"].includes(String(x.source)), `${x.bookingId} source ${fmt(x.source)}`); }
      eq(out.find((x) => x.bookingId === "b1")?.place, "โรงแรม A", "place = hint");
    });
    await st("PS-3", "[pure] B-m7: เวลารับตกวันก่อน (ออก 01:00 · ในเขต 75 ⇒ 23:45 วันก่อน) ⇒ time null (ไม่ใช่เวลาที่ห่อ) · source ZONE", () => {
      const out = P({ departTime: "01:00", meetingPoint: null, zones, bookings: [bk("b1", "TR-1", "zin")] });
      eq([out[0]?.time, out[0]?.source], [null, "ZONE"], "ข้ามวัน");
    });
    await st("PS-4", "[pure] การจองที่เลือกโซนมาเอง ⇒ source SELF · time = MEET (08:00) · place = meetingPoint สินค้า ถ้ามี ไม่งั้นชื่อโซน SELF (MJ-6)", () => {
      eq(by(P({ departTime: "08:00", meetingPoint: "ท่าเรือ QC", zones, bookings: [bk("b1", "TR-1", "zself")] })), { b1: ["08:00", "ท่าเรือ QC", "SELF"] }, "มี meetingPoint");
      eq(by(P({ departTime: "08:00", meetingPoint: null, zones, bookings: [bk("b1", "TR-1", "zself")] })), { b1: ["08:00", "มาเอง จุดนัด", "SELF"] }, "ไม่มี meetingPoint");
    });
    await st("PS-5", "[pure] เรียงเวลา → code (null ท้าย) · ผลไม่ขึ้นกับลำดับอินพุต · ไม่แก้อินพุต · ทุกการจองได้ 1 รายการ", () => {
      const bs = [bk("b4", "TR-4", null), bk("b3", "TR-3", "zin"), bk("b2", "TR-2", "zout"), bk("b1", "TR-1", "zin")];
      const frozen = JSON.stringify(bs);
      const a = P({ departTime: "08:00", meetingPoint: null, zones, bookings: bs }), b = P({ departTime: "08:00", meetingPoint: null, zones, bookings: [...bs].reverse() });
      eq(a.map((x) => x.bookingId), ["b2", "b1", "b3", "b4"], "ลำดับ"); eq(a, b, "ไม่ขึ้นกับลำดับอินพุต"); eq(JSON.stringify(bs), frozen, "ไม่แก้อินพุต");
    });
    await st("PS-6", "[service] vm.defaults ใช้กติกาเดียวกัน: stops ครอบทุกการจองใน M (ไม่มี HOLD/CANCELLED) · m1 (โซนฟรีในเขต เก็บบนการจอง + hint) 06:45 ZONE hint · m2 (นอกเขต) 06:15 ZONE · m3 (ไม่มีโซน) null NONE · defaults.self = {08:00, meetingPoint สินค้า}", async () => {
      ok(!(await needSvc()), `${NB}: ${await needSvc()}`);
      const vm = await vmOk(D.M); const d = asRec(vm.defaults) ?? {}; const m = by(asArr(d.stops));
      eq(Object.keys(m).sort(), [B.m1.id, B.m2.id, B.m3.id, B.m4.id, B.m5.id].sort(), "ครอบ M");
      eq([m[B.m2.id]?.[0], m[B.m2.id]?.[2], m[B.m3.id]?.[0], m[B.m3.id]?.[2]], ["06:15", "ZONE", null, "NONE"], "m2/m3");
      // ORACLE-EDIT T1.4b (รอบตรวจซ้ำ · มติผู้คุมรอบ 3 ข้อ 2 "เก็บ pickupZoneId บนการจองทั้งโซนฟรีและมีค่าบวก"): รอบ 0 ตรึง m1 = [null, hint] เพราะตอนนั้นโซนฟรีไม่มีร่องรอยบนการจอง (B-m8)
      //   มติรอบ 3 ให้เส้นจองเก็บโซนที่เลือก ⇒ m1 (จองผ่าน bookTripsNow หลังมีคอลัมน์ โซนในเขต 75/50 ออก 08:00) ต้องได้ 06:45 ZONE (= ตัวอย่าง ก/ข ของใบ) · ไม่อ่อนลง:
      //   ค่าตรึงตรงตัวเหมือนเดิม (เวลา · place = hint · source) · กรณี "ไม่มีข้อมูลโซน ⇒ time null · NONE" ยังตรึงด้วย m3 ข้างบน + การจองเก่า (คอลัมน์ null ไม่มีร่องรอย) ใน ZB-6
      eq([m[B.m1.id]?.[0], m[B.m1.id]?.[1], m[B.m1.id]?.[2]], ["06:45", MK.hotel, "ZONE"], "m1 (โซนฟรีที่เก็บบนการจอง)");
      eq(asRec(d.self), { time: "08:00", place: `ท่าเรือ QC ${STAMP}` }, "defaults.self");
    });
  });

  // ═══════════════ VM. ข้อมูลที่จอต้องการ ═══════════════
  await group("VM", "ข้อมูลที่จอต้องการ (12c §5 ทั้ง 7 รายการ + ใบรายชื่อ)", needSvc, async () => {
    const dep = D.M;
    let vm0: Rec = {};
    await st("VM-1", "[service] รูป vm ⊇ สัญญา N-4 · departure {localDate 2027-04-10, departTime 08:00, status OPEN} · version 0 ก่อนมีแผน", async () => {
      vm0 = await vmOk(dep);
      const miss = ["version", "plan", "departure", "vans", "runs", "self", "unassigned", "stale", "defaults", "reminder", "bookings"].filter((k) => !(k in vm0)); eq(miss, [], "คีย์ที่ขาด");
      const d = asRec(vm0.departure) ?? {}; eq([d.localDate, d.departTime, d.status, num(vm0.version)], ["2027-04-10", "08:00", "OPEN", 0], "departure");
    });
    await st("VM-2", "[service] vans = VAN/OTHER active ของหน่วยนี้เท่านั้น (ไม่มี BOAT/GUIDE/ปิดใช้/หน่วยอื่น/ร้านอื่น) · {id, name, seats, assigned}", async () => {
      const ids = asArr(vm0.vans).map((v) => String(v.id));
      const exp = [...Array.from({ length: 14 }, (_, i) => RS[`van${i + 1}`]), RS.oth1];
      eq([...ids].sort(), [...exp].sort(), "รถ");
      const v1 = asArr(vm0.vans).find((v) => v.id === RS.van1) ?? {}; eq([v1.name, v1.seats, typeof v1.assigned], [`van1 ${STAMP}`, 10, "boolean"], "รูป");
    });
    await st("VM-3", "[service] bookings (12c §5 ข้อ 2+4) ครอบทุกการจองใน M เท่านั้น: {code, bookerName, seats, pax [{label, qty}], zoneId, zoneLabel, hint} · m2 zoneId = นอกเขต zoneLabel ชื่อโซน · m1 hint = pickupHotel · HOLD/CANCELLED ไม่อยู่", async () => {
      const bs = asRec(vm0.bookings) ?? {};
      eq(Object.keys(bs).sort(), [B.m1.id, B.m2.id, B.m3.id, B.m4.id, B.m5.id].sort(), "การจอง");
      const m2 = asRec(bs[B.m2.id]) ?? {}, m1 = asRec(bs[B.m1.id]) ?? {};
      // ORACLE-EDIT T1.4b (รอบตรวจซ้ำ · มติผู้คุมรอบ 3 ข้อ 2): รอบ 0 ตรึง m1.zoneId = null (โซนฟรีไม่มีร่องรอย) · มติให้เก็บโซนฟรีบนการจอง ⇒ m1.zoneId = โซนในเขต + zoneLabel ชื่อโซน
      //   ไม่อ่อนลง: ค่าตรงตัว · กรณีไม่มีโซน ⇒ zoneId null / zoneLabel null ยังตรึงด้วย m3
      const m3 = asRec(bs[B.m3.id]) ?? {};
      eq([m2.code, m2.seats, m2.zoneId, m2.zoneLabel, m1.hint, m1.seats, m1.zoneId ?? null, m1.zoneLabel ?? null, m3.zoneId ?? null, m3.zoneLabel ?? null], [B.m2.code, 2, ZN.zout, `นอกเขต ${STAMP}`, MK.hotel, 4, ZN.zin, `ในเขต ${STAMP}`, null, null], "ค่า");
      ok(String(m1.bookerName).startsWith(MK.booker) && asArr(m1.pax).some((p) => num(p.qty) === 4 && typeof p.label === "string"), `m1: ${fmt(m1)}`);
    });
    await st("VM-4", "[service] unassigned (ก่อนมีแผน) = ทุกการจองใน M · {bookingId, code, bookerName, seats, hint, zoneId, createdAt}", async () => {
      const u = asArr(vm0.unassigned);
      eq(u.map((x) => x.bookingId).sort(), [B.m1.id, B.m2.id, B.m3.id, B.m4.id, B.m5.id].sort(), "ครบ");
      for (const x of u) eq(["bookingId", "code", "bookerName", "seats", "hint", "zoneId", "createdAt"].filter((k) => !(k in x)), [], `คีย์ของ ${x.code}`);
    });
    await st("VM-5", "[service] หลังบันทึก: plan {version 1, savedAt ISO, savedByName ชื่อผู้บันทึก} · runs[] {id resourceId vehicleName seats driverName endPlace endTime stops people over assigned active} · people = Σ ที่นั่ง · over ตามที่นั่ง · self · unassigned เหลือเฉพาะที่ไม่ได้จัด", async () => {
      await saveOk(dep, [{ resourceId: RS.van3, driverName: MK.drv, endPlace: MK.end, endTime: "07:50", stops: [stop(B.m1, "06:45", MK.hotel, MK.note)] }, { resourceId: RS.van2, stops: [stop(B.m2, "06:15", "กมลา")] }],
        [stop(B.m4, "08:00", "ท่าเรือ"), stop(B.m5, "08:00", "ท่าเรือ")], { ver: 0, tag: "ed" });
      const vm = await vmOk(dep); const p = asRec(vm.plan) ?? {};
      eq([num(vm.version), num(p.version), typeof p.savedAt === "string", p.savedByName], [1, 1, true, `ผู้ทดสอบ ed`], "plan");
      const r3 = asArr(vm.runs).find((r) => r.resourceId === RS.van3) ?? {}, r2 = asArr(vm.runs).find((r) => r.resourceId === RS.van2) ?? {};
      eq([r3.vehicleName, r3.seats, r3.driverName, r3.endPlace, r3.endTime, r3.people, r3.over, r3.assigned, r3.active], [`van3 ${STAMP}`, 2, MK.drv, MK.end, "07:50", 4, true, true, true], "van3");
      eq([r2.seats, r2.people, r2.over], [null, 2, false], "van2 (ไม่ตั้งที่นั่ง ⇒ ไม่เกิน)");
      eq(asArr(r3.stops), [{ bookingId: B.m1.id, place: MK.hotel, note: MK.note, time: "06:45" }], "stops");
      eq([asArr(vm.self).map((s) => s.bookingId), asArr(vm.unassigned).map((u) => u.bookingId)], [[B.m4.id, B.m5.id], [B.m3.id]], "self/unassigned");
    });
    await st("VM-6", "[service] 12c §5 ข้อ 5: รถในแผนที่ถูกปลดจากรอบ ⇒ runs[].assigned false · ถูกปิดใช้ ⇒ runs[].active false (ยังอยู่ใน runs แม้ vans กรองออก)", async () => {
      ok((await call("unassignResource", ctxOf("oa"), { unitId: uA, departureId: dep, resourceId: RS.van2 })).ok === true, "unassignResource");
      await pool.query(`UPDATE "TripResource" SET active = false WHERE id = $1`, [RS.van3]);
      try {
        const vm = await vmOk(dep); const r = (k: string) => asArr(vm.runs).find((x) => x.resourceId === RS[k]) ?? {};
        eq([r("van2").assigned, r("van2").active, r("van3").active, asArr(vm.vans).some((v) => v.id === RS.van3)], [false, true, false, false], "assigned/active");
      } finally { await pool.query(`UPDATE "TripResource" SET active = true WHERE id = $1`, [RS.van3]); }
    });
    await st("VM-7", "[service] ใบรายชื่อ (N-8 · ใบ §2.1 bullet manifest.ts + B-m2): กลุ่ม RUN… → SELF {key self} → UNASSIGNED · totals.pickup.selfPeople 3 · run.driverName/end จากคอลัมน์ · flags.canEditRuns ตามสิทธิ์ (oa/ed true · ve false)", async () => {
      const vm = await manifest(dep);
      eq(asArr(vm.groups).map((g) => [g.kind, g.key, g.people]), [["RUN", `run:${(await runOfRes(dep, "van2"))?.id}`, 2], ["RUN", `run:${(await runOfRes(dep, "van3"))?.id}`, 4], ["SELF", "self", 3], ["UNASSIGNED", "unassigned", 3]], "กลุ่ม");
      const run3 = asRec(asArr(vm.groups)[1]?.run) ?? {};
      eq([run3.driverName, run3.end], [MK.drv, { place: MK.end, time: "07:50" }], "run.driverName/end");
      eq(num(asRec(asRec(vm.totals)?.pickup)?.selfPeople), 3, "selfPeople");
      eq([asRec((await manifest(dep, "oa")).flags)?.canEditRuns, asRec((await manifest(dep, "ed")).flags)?.canEditRuns, asRec((await manifest(dep, "ve")).flags)?.canEditRuns], [true, true, false], "canEditRuns");
    });
    await st("VM-8", "[code] ข้อความ (มติรอบ 2 ข้อ 7): manifest.group.self มีทั้ง th/en · manifest.group.unassigned (th) ไม่มีคำว่า \"มาเอง\" แล้ว · CSV ช่อง group ของผู้มาเอง = ข้อความ manifest.group.self", async () => {
      const th = Object.fromEntries(flat(JSON.parse(read("src/messages/th/trips.json") || "{}"))), en = Object.fromEntries(flat(JSON.parse(read("src/messages/en/trips.json") || "{}")));
      ok(typeof th["manifest.group.self"] === "string" && typeof en["manifest.group.self"] === "string", "ไม่มี manifest.group.self");
      ok(!String(th["manifest.group.unassigned"]).includes("มาเอง"), `manifest.group.unassigned ยังรวมมาเอง: ${fmt(th["manifest.group.unassigned"])}`);
      const ex = V(await call("exportManifestCsv", ctxOf("oa"), { unitId: uA, departureId: dep }, { now: NOW0 }), "exportManifestCsv");
      const csv = String(ex.csv ?? ""); ok(csv.includes(String(th["manifest.group.self"])), "CSV ไม่มีข้อความกลุ่มมาเอง"); ok(!/(^|,)SELF(,|\r)/m.test(csv), "CSV มีรหัสดิบ SELF");
    });
  });

  // ═══════════════ PM. สิทธิ์/การแยก ═══════════════
  await group("PM", "สิทธิ์/การแยกหน่วย-ร้าน (ใบ §4 · B-m10)", needSvc, async () => {
    const dep = D.M;
    await st("PM-1", "[service] ดูตัวแก้ = departure.view ∧ passenger.view: none/en (ขาด passenger.view) ⇒ FORBIDDEN · ve/ed/oa ⇒ ได้", async () => {
      for (const t of ["none", "en"]) rej(await load(dep, { tag: t }), "FORBIDDEN", t);
      for (const t of ["ve", "ed", "oa"]) await vmOk(dep, { tag: t });
    });
    await st("PM-2", "[service] บันทึก = + departure.edit (ตรวจในบริการ ไม่ใช่แค่ action · B-m10): ve (ไม่มี edit) / en (มี edit ไม่มี passenger.view) / none ⇒ FORBIDDEN · ไม่เขียน ไม่มี audit", async () => {
      const s0 = await snap(dep); const v = await curVer(dep);
      for (const t of ["ve", "en", "none"]) rej(await save(dep, [], [], { ver: v, tag: t }), "FORBIDDEN", t);
      eq(await snap(dep), s0, "ไม่เขียน");
    });
    await st("PM-3", "[service] ผู้ใช้ถูกจำกัดหน่วย (a2 = uA2): โหลด/บันทึกรอบของ uA ⇒ NOT_FOUND · รอบของ uA ผ่าน unitId uA2 ⇒ NOT_FOUND · บนหน่วยตน: รถของ uA ⇒ NOT_FOUND|INVALID_INPUT · การจองของ uA ⇒ INVALID_INPUT UNKNOWN_BOOKING · ไม่บอกว่ามีอยู่", async () => {
      rej(await load(dep, { tag: "a2" }), "NOT_FOUND", "a2 → uA"); rej(await save(dep, [], [], { tag: "a2", ver: await curVer(dep) }), "NOT_FOUND", "a2 save → uA");
      rej(await load(dep, { tag: "a2", unit: uA2 }), "NOT_FOUND", "รอบ uA ผ่าน uA2");
      const v = await curVer(D.A2);
      rej(await save(D.A2, [{ resourceId: RS.van1, stops: [stop(B.a2, "07:00", "x")] }], [], { tag: "a2", unit: uA2, ver: v }), ["NOT_FOUND", "INVALID_INPUT"], "รถหน่วยอื่น");
      rej(await save(D.A2, [{ resourceId: RS.vanU2, stops: [stop(B.m1, "07:00", "x")] }], [], { tag: "a2", unit: uA2, ver: v }), "INVALID_INPUT", "การจองหน่วยอื่น", "UNKNOWN_BOOKING");
      V(await save(D.A2, [{ resourceId: RS.vanU2, stops: [stop(B.a2, "07:00", "x")] }], [], { tag: "a2", unit: uA2, ver: v }), "หน่วยตนเอง");
    });
    await st("PM-4", "[service] ข้ามร้าน: เจ้าของร้าน B เปิด/บันทึกรอบของร้าน A ⇒ NOT_FOUND · เจ้าของร้าน A ใช้รถ/การจองของร้าน B ⇒ NOT_FOUND|INVALID_INPUT / UNKNOWN_BOOKING", async () => {
      rej(await call("loadVehiclePlanVM", ctxOf("ob"), { unitId: uA, departureId: dep }, { now: NOW0 }), "NOT_FOUND", "ob → uA");
      rej(await call("saveVehiclePlan", ctxOf("ob"), { unitId: uA, departureId: dep, expectedVersion: await curVer(dep), idempotencyKey: `k${hex(5)}`, runs: [], self: [] }, { now: NOW0 }), "NOT_FOUND", "ob save → uA");
      rej(await call("loadVehiclePlanVM", ctxOf("oa"), { unitId: uA, departureId: D.BB }, { now: NOW0 }), "NOT_FOUND", "รอบร้านอื่น");
      const v = await curVer(D.S);
      rej(await save(D.S, [{ resourceId: RS.vanB, stops: [] }], [], { ver: v }), ["NOT_FOUND", "INVALID_INPUT"], "รถร้านอื่น");
    });
    await st("PM-5", "[service] อินพุตเสีย: คีย์เกิน/ไม่มี departureId/expectedVersion ติดลบหรือไม่ใช่จำนวนเต็ม/idempotencyKey ว่าง ⇒ INVALID_INPUT · รอบไม่มีจริง ⇒ NOT_FOUND · ไม่ throw", async () => {
      const base = { unitId: uA, departureId: dep, expectedVersion: await curVer(dep), idempotencyKey: `k${hex(5)}`, runs: [], self: [] };
      for (const [inp, w] of [[{ ...base, extra: 1 }, "คีย์เกิน"], [{ ...base, departureId: undefined }, "ไม่มี departureId"], [{ ...base, expectedVersion: -1 }, "ติดลบ"], [{ ...base, expectedVersion: 1.5 }, "ไม่ใช่จำนวนเต็ม"], [{ ...base, idempotencyKey: "" }, "key ว่าง"]] as const)
        rej(await call("saveVehiclePlan", ctxOf("oa"), inp, { now: NOW0 }), "INVALID_INPUT", w);
      rej(await call("saveVehiclePlan", ctxOf("oa"), { ...base, departureId: "ไม่มีรอบนี้" }, { now: NOW0 }), "NOT_FOUND", "รอบไม่มีจริง");
      rej(await call("loadVehiclePlanVM", ctxOf("oa"), { unitId: uA, departureId: "ไม่มีรอบนี้" }, { now: NOW0 }), "NOT_FOUND", "โหลดรอบไม่มีจริง");
    });
  });

  // ═══════════════ PD. ข้อมูลส่วนบุคคล ═══════════════
  await group("PD", "ข้อมูลส่วนบุคคล (audit ไม่มีชื่อ/โรงแรม · MJ-8 ลบตาม PDPA · ใบคนขับ)", needSvc, async () => {
    const dep = D.PD;
    await st("PD-1", "[service] audit (trips.runs.saved + trips.resource.assign) และ OutboxEvent ของร้านทดสอบ ไม่มีชื่อโรงแรม/หมายเหตุ/ชื่อคนขับ/ปลายทาง/ชื่อผู้จอง ที่ปลูก · ค่าใน after ของ trips.runs.saved เป็นจำนวน/id/บูลีน", async () => {
      await saveOk(dep, [{ resourceId: RS.van11, driverName: MK.drv, endPlace: MK.end, endTime: "07:50", stops: [stop(B.p1, "06:45", MK.hotel, MK.note), stop(B.p2, "07:00", `${MK.hotel}-2`)] }, { resourceId: RS.oth1, stops: [stop(B.p4, "07:10", "ป่าตอง", MK.note)] }],
        [stop(B.p3, "08:00", MK.self, MK.note)]);
      const rows = [...(await auditsOf("trips.runs.saved")), ...(await auditsOf("trips.resource.assign"))];
      ok(rows.length >= 2, "ไม่มีแถว audit");
      const ob = await q<Rec>(`SELECT payload FROM "OutboxEvent" WHERE "tenantId" = $1`, [tA]).catch(() => []);
      const leak = hits(JSON.stringify([rows, ob]), [MK.hotel, MK.note, MK.drv, MK.end, MK.self, MK.booker]); eq(leak, [], "รั่ว");
      for (const a of await auditsOf("trips.runs.saved")) for (const [k, v] of Object.entries(a.after ?? {})) ok(v === null || typeof v === "number" || typeof v === "boolean" || (typeof v === "string" && (k === "departureId" || /^[a-z0-9_-]{1,64}$/i.test(v))) || (Array.isArray(v) && v.every((x) => typeof x === "string" || typeof x === "number")), `after.${k} ไม่ใช่จำนวน/id: ${fmt(v)}`);
    });
    const erase = async (pid: string) => {
      const rq = await call("recordPdpaRequest", staff(uA), { kind: "ERASE", passengerId: pid, receivedAt: "2027-03-01", idempotencyKey: `pq${hex(5)}` }); ok(rq.ok === true, `record: ${fmt(rq)}`);
      const rs = await call("resolvePdpaRequest", staff(uA), { requestId: asRec(rq.value)?.requestId, expectedStatus: "RECEIVED", decision: "DONE" }, { del: async () => undefined }); ok(rs.ok === true, `resolve: ${fmt(rs)}`);
    };
    await st("PD-2", "[service] MJ-8: ลบตาม PDPA ครบทุกคนของการจอง (p1 ในรถ · p3 มาเอง) ⇒ stop ของการจองนั้น place '—' note null (ไม่ลบ stop · bookingId/time คงเดิม) · การจองอื่นไม่ถูกแตะ · ลบไม่ครบคน (p2 ลบ 1 ใน 2) ⇒ ไม่แตะ", async () => {
      const before = await runsOf(dep);
      await erase(B.p1.pax[0]); await erase(B.p3.pax[0]); await erase(B.p2.pax[0]);
      const r = (await runsOf(dep)).find((x) => x.resourceId === RS.van11); const o = (await runsOf(dep)).find((x) => x.resourceId === RS.oth1);
      eq(jsonOf(r?.stops), [{ bookingId: B.p1.id, place: "—", note: null, time: "06:45" }, { bookingId: B.p2.id, place: `${MK.hotel}-2`, note: null, time: "07:00" }], "รถ");
      eq(jsonOf(o?.stops), jsonOf(before.find((x) => x.resourceId === RS.oth1)?.stops), "รถอื่นไม่ถูกแตะ");
      eq(jsonOf((await planRow(dep))?.selfStops), [{ bookingId: B.p3.id, place: "—", note: null, time: "08:00" }], "มาเอง");
      eq(parseStops(jsonOf(r?.stops)).length, 2, "stop ยังอ่านได้ด้วย parseRunStops");
    });
    let sheet: Rec = {};
    await st("PD-3", "[service] ใบคนขับ (N-6): loadDriverSheetVM ของรถ van11 ⇒ stops เรียงตามแผน {time, place, note, bookerName, pax} · run {vehicleName, driverName, endPlace, endTime} · ผู้มาเองไม่อยู่", async () => {
      ok(has("loadDriverSheetVM"), `${NB}: facade ยังไม่มี loadDriverSheetVM`);
      const run = (await runsOf(dep)).find((x) => x.resourceId === RS.van11);
      sheet = V(await call("loadDriverSheetVM", ctxOf("ve"), { unitId: uA, departureId: dep, runId: run?.id }, { now: NOW0 }), "loadDriverSheetVM");
      const rr = asRec(sheet.run) ?? {};
      eq([rr.vehicleName, rr.driverName, rr.endPlace, rr.endTime], [`van11 ${STAMP}`, MK.drv, MK.end, "07:50"], "run");
      eq(asArr(sheet.stops).map((s) => [s.time, s.place]), [["06:45", "—"], ["07:00", `${MK.hotel}-2`]], "stops");
      ok(!JSON.stringify(sheet).includes(MK.self), "ผู้มาเองโผล่ในใบคนขับ");
      rej(await call("loadDriverSheetVM", ctxOf("none"), { unitId: uA, departureId: dep, runId: run?.id }, { now: NOW0 }), "FORBIDDEN", "none");
      rej(await call("loadDriverSheetVM", ctxOf("oa"), { unitId: uA, departureId: D.S, runId: run?.id }, { now: NOW0 }), ["NOT_FOUND", "INVALID_INPUT"], "runId ของรอบอื่น");
    });
    await st("PD-4", "[service] ใบคนขับไม่มี (ทั้งก้อน ไม่ใช่แค่ซ่อน): เลขจอง · เบอร์ (เต็ม/ปิดบัง) · เอกสาร · สุขภาพ · เงิน — คีย์และค่า (p4 ปลูกเลขเอกสาร/ข้อมูลสุขภาพ/เบอร์)", async () => {
      ok(Object.keys(sheet).length > 0, "PD-3 ไม่ผ่าน");
      const run = (await runsOf(dep)).find((x) => x.resourceId === RS.oth1);
      const s2 = V(await call("loadDriverSheetVM", ctxOf("oa"), { unitId: uA, departureId: dep, runId: run?.id }, { now: NOW0 }), "รถ oth1");
      for (const s of [sheet, s2]) {
        const js = JSON.stringify(s);
        const badKeys = [...keysDeep(s)].filter((k) => /phone|code|doc|passport|health|allerg|condition|satang|amount|price|paid|outstanding|money|waiver|nationality|email/i.test(k)); eq(badKeys, [], "คีย์ต้องห้าม");
        eq(hits(js, [B.p1.code, B.p2.code, B.p4.code, B.p1.phone, B.p4.phone, maskPhone(B.p4.phone), MK.doc, MK.allergy]), [], "ค่ารั่ว");
      }
    });
    await st("PD-5", "[service] ตัวแก้ (loadVehiclePlanVM) ไม่มีเบอร์/เลขเอกสาร/สุขภาพ (คีย์และค่า) — ทุกบทบาท", async () => {
      for (const t of ["ve", "ed", "oa"]) for (const d of [dep, D.M]) {
        const vm = await vmOk(d, { tag: t });
        eq([...keysDeep(vm)].filter((k) => /phone|docNumber|docLast4|passport|health|allerg|condition|email/i.test(k)), [], `${t}: คีย์ต้องห้าม`);
        eq(hits(JSON.stringify(vm), [B.p4.phone, maskPhone(B.p4.phone), B.m1.phone, MK.doc, MK.allergy]), [], `${t}: ค่ารั่ว`);
      }
    });
  });

  // ═══════════════ T5. หน้าสัมผัสของ T1.5 รอบ c ═══════════════
  await group("T5", "หน้าสัมผัสของ T1.5 รอบ c (รูป stops · id คงที่ · driverName · facade · ลำดับล็อก)", needSvc, async () => {
    await st("T5-1", "[db] ทุกแถว TripVehicleRun ที่บริการเขียนในข้อสอบนี้: stops = อาร์เรย์ของ {bookingId, place, note, time} คีย์ครบตรงตัว · parseRunStops(stops) deep-equal (รูปตรึง T1.4.md :88 · T1.5.md :72)", async () => {
      const rows = await q<{ stops: unknown }>(`SELECT stops FROM "TripVehicleRun" WHERE "tenantId" = $1 AND "unitId" = $2`, [tA, uA]);
      ok(rows.length >= 5, `แถวน้อยเกิน ${rows.length}`);
      for (const r of rows) { const s = jsonOf(r.stops); if (!Array.isArray(s) || JSON.stringify(s).includes("ป่าตอง QC")) continue; for (const x of s) eq(Object.keys(asRec(x) ?? {}).sort(), STOP_KEYS, "คีย์ stop"); eq(parseStops(s), s, "round-trip"); }
    });
    await st("T5-2", "[service] runId คงที่ตลอดอายุแผน: บันทึก 3 ครั้ง (แก้คนขับ/เวลา/ลำดับ) ⇒ id เดิม · resourceId เดิม · ลบคันออก ⇒ แถวหาย (ไม่มี soft delete · T1.5c ถือว่าลิงก์ใช้ไม่ได้)", async () => {
      const dep = D.C1; const run = (await runsOf(dep))[0]; ok(run, "ไม่มีรถ");
      for (const [d, t] of [["ก", "07:00"], ["ข", "06:50"], ["ค", "06:40"]] as const) await saveOk(dep, [{ id: run.id, resourceId: run.resourceId, driverName: d, stops: [stop(B.c1, t, "ป่าตอง")] }], [stop(B.c2, "08:00", "ท่าเรือ")]);
      const after = await runsOf(dep); eq(after.map((x) => [x.id, x.resourceId, x.driverName]), [[run.id, run.resourceId, "ค"]], "id คงที่");
      await saveOk(dep, [], [stop(B.c2, "08:00", "ท่าเรือ"), stop(B.c1, "08:00", "ท่าเรือ")]);
      eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripVehicleRun" WHERE id = $1`, [run.id]))[0]?.n, 0, "แถวหาย");
    });
    await st("T5-3", "[db] ผู้มาเองอยู่ TripPickupPlan.selfStops เท่านั้น — ไม่มีแถว TripVehicleRun ใดมี bookingId ของผู้มาเองในรอบเดียวกัน (คนขับไม่เห็น)", async () => {
      const plans = await q<{ departureId: string; selfStops: unknown }>(`SELECT "departureId", "selfStops" FROM "TripPickupPlan" WHERE "tenantId" = $1`, [tA]);
      ok(plans.length >= 3, "แผนน้อยเกิน");
      for (const p of plans) { const ids = asArr(jsonOf(p.selfStops)).map((s) => String(s.bookingId)); const inRuns = JSON.stringify((await runsOf(p.departureId)).map((r) => r.stops)); eq(ids.filter((id) => inRuns.includes(id)), [], `รอบ ${p.departureId}`); }
    });
    await st("T5-4", "[service] facade (ใบ §5): loadVehiclePlanVM saveVehiclePlan proposeStops VEHICLE_PLAN_ERRORS DRIVER_NAME_MAX · DRIVER_NAME_MAX = 60 · VEHICLE_PLAN_ERRORS ⊇ รหัสใน N-2", () => {
      eq(FACADE.filter((n) => TR?.[n] === undefined), [], "ยังไม่ส่งออก");
      eq(TR?.DRIVER_NAME_MAX, 60, "DRIVER_NAME_MAX");
      const errs = TR?.VEHICLE_PLAN_ERRORS; ok(Array.isArray(errs), "VEHICLE_PLAN_ERRORS ต้องเป็นอาร์เรย์");
      eq(ERR_CODES.filter((c) => !(errs as string[]).includes(c)), [], "รหัสที่ขาด");
    });
    await st("T5-5", "[code] ลำดับล็อก (ใบ §2.1 + MJ-3 + B-m11): vehicle-plan.ts ขอ advisory 'trips.runs' ก่อน lockDeparture · ไม่ล็อก TripBooking (ไม่มี FOR UPDATE บน TripBooking) · มีไฟล์ pure vehicle-plan-core.ts", () => {
      const s = stripComments(read(SVC)); ok(s, `ไม่มี ${SVC}`);
      const ia = s.search(/pg_advisory_xact_lock\(\s*hashtext\(\s*'trips\.runs'\s*\)/), il = s.search(/lockDeparture\(/);
      ok(ia >= 0 && il > ia, `advisory trips.runs (${ia}) ต้องมาก่อน lockDeparture (${il})`);
      ok(!/"TripBooking"[^;`]*FOR\s+UPDATE/i.test(s), "ล็อก TripBooking (ใบห้าม)");
      ok(existsSync(join(ROOT, CORE)), `ไม่มี ${CORE} (pure ของใบ §1)`);
    });
    await st("T5-6", "[service] B9/B-m11: ถ้า TripDepartureClose (T1.5) อยู่ในฐาน ⇒ รอบที่ปิดทริปแล้วบันทึกแผนไม่ได้ (BAD_STATE) · ยังไม่มีตาราง ⇒ ข้าม", async () => {
      if (!(await hasTable("TripDepartureClose"))) throw new Skip("ยังไม่มีตาราง TripDepartureClose (T1.5 ยังไม่รวม)");
      await insertRow("TripDepartureClose", { id: rid("cl"), tenantId: tA, unitId: uA, departureId: D.R, closedAt: new Date(), closedByKind: "STAFF", closedById: U.oa.userId, planHash: "x", travelledCount: 0, noShowCount: 0, updatedAt: new Date() });
      rej(await save(D.R, [], [], { ver: await curVer(D.R) }), "BAD_STATE", "ปิดทริปแล้ว");
    });
  });

  // ═══════════════ SD. seed (MJ-7) ═══════════════
  await group("SD", "seed ตัวอย่าง ก ผ่านบริการ ลงรอบที่ไม่ใช่รอบ seed ร่วม (MJ-7)", async () => (await svcBuilt()) ?? null, async () => {
    // ORACLE-EDIT T1.4b (รอบตรวจซ้ำ · ผู้คุม 9 ธ.ค. + มติรอบ 4 "seed"): รอบ 0 ตรึงแผน seed ไว้ใน "ร้าน seed andaman-dive" · seed ของรอบ a เพิ่มการจองจริง 3 รายการลงหน่วย TRIPS
    //   ของร้าน seed ร่วม ⇒ ชุด t1.3 (LV-1/5/6/7/8/9) แดง · มติรอบ 4 ให้ย้ายไปร้าน seed แยก `SHOP_RUNS` (รูปแบบ SHOP_KATA) ⇒ ข้อนี้อ่านตำแหน่งจากค่าคงที่ที่ export ใน trips-fixture.mts:
    //   SHOP_RUNS.tenant.id (≠ andaman-dive) · SHOP_RUNS.units.trips.id (หน่วยทัวร์) · ค่าของแผน = SHOP_RUNS.runs ?? TRIPS_SEED_RUNS
    //   { date driverName endPlace endTime stop{place,note,time} self{bookings,place,time} }
    //   ไม่อ่อนลง: ยังต้องมีแผนผ่านบริการ (audit) · รถ 1 คันตามตัวอย่าง ก · ผู้มาเอง 2 · ร้านแยกจากร้าน seed ร่วม · การจองของร้าน seed ร่วมเท่าเดิมตรึงที่ P0-6
    await st("SD-1", "[db] seed ตัวอย่าง ก ในร้าน seed แยก SHOP_RUNS (tenant.id · units.trips.id จาก trips-fixture): แผนรถบนรอบวันตามค่าคงที่ · รถ 1 คัน คนขับ/ปลายทาง/เวลาจบตามค่าคงที่ · จุดรับตามค่าคงที่ · มาเอง 2 การจอง · audit trips.runs.saved (ผ่านบริการ)", async () => {
      const SR = asRec((FX as unknown as Rec).SHOP_RUNS) ?? {};
      const us0 = asRec(SR.units) ?? {}; const uList = Object.values(us0).map((x) => asRec(x)?.id).filter((x) => typeof x === "string");
      const T = asRec(SR.tenant)?.id, UU = asRec(us0.trips)?.id ?? (uList.length === 1 ? uList[0] : undefined); // units.trips หรือหน่วยเดียวของร้าน
      const R = asRec(SR.runs) ?? asRec((FX as unknown as Rec).TRIPS_SEED_RUNS) ?? {};
      ok(typeof T === "string" && typeof UU === "string" && typeof R.date === "string", `trips-fixture.mts ต้อง export SHOP_RUNS { tenant.id, units.trips.id } + ค่าแผน (SHOP_RUNS.runs หรือ TRIPS_SEED_RUNS) มี date: ได้ ${fmt({ tenant: T, unit: UU, date: R.date })}`);
      ok(T !== FX.SHOP_DIVE.tenant.id, "SHOP_RUNS ต้องเป็นร้านแยก ไม่ใช่ร้าน seed ร่วม andaman-dive (มติรอบ 4)");
      const unit = (await q<{ type: string }>(`SELECT type FROM "BusinessUnit" WHERE id = $1 AND "tenantId" = $2`, [UU, T]))[0];
      ok(unit?.type === "TRIPS", `หน่วย seed ${UU} ไม่ใช่หน่วย TRIPS ของร้าน ${T}: ${fmt(unit)}`);
      const plans = await q<{ departureId: string; selfStops: unknown; localDate: string }>(`SELECT p."departureId", p."selfStops", to_char(d."localDate", 'YYYY-MM-DD') AS "localDate" FROM "TripPickupPlan" p JOIN "TripDeparture" d ON d.id = p."departureId" WHERE p."tenantId" = $1 AND p."unitId" = $2`, [T, UU]);
      const p = plans.find((x) => x.localDate === R.date); ok(p, `ไม่มีแผนรถบนรอบ ${String(R.date)} ในร้าน/หน่วย seed: ${fmt(plans.map((x) => x.localDate))}`);
      ok(!(T === FX.SHOP_DIVE.tenant.id && p?.localDate === FX.DEPARTURE_RACHA_1114.date), "แผนอยู่บนรอบ seed ร่วม (MJ-7 ห้าม)");
      const runs = await runsOf(String(p?.departureId)); eq(runs.length, 1, "จำนวนรถในแผน seed");
      const r = runs[0]; const st0 = asRec(R.stop) ?? {}, sf = asRec(R.self) ?? {};
      eq([r?.driverName, r?.endPlace, r?.endTime], [R.driverName, R.endPlace, R.endTime], "รถตู้ 1 (คนขับ · ปลายทาง · เวลาจบ)");
      ok(asArr(jsonOf(r?.stops)).some((s) => s.time === st0.time && s.place === st0.place && s.note === st0.note), `จุดรับ: ${fmt(r?.stops)}`);
      const self = asArr(jsonOf(p?.selfStops)); eq([self.length, self.every((s) => s.time === sf.time && s.place === sf.place)], [2, true], "มาเอง");
      ok(num((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.runs.saved' AND "targetId" = $2`, [T, p?.departureId]))[0]?.n) >= 1, "ไม่มี audit (ไม่ได้ seed ผ่านบริการ)");
    });
  });

  // ═══════════════ รอบตรวจซ้ำ (มติผู้คุมรอบ 3) ═══════════════
  // ZB โซนรับบนการจอง (ข้อ 2) · AR AFTER_REMINDER (ข้อ 4) · DR DUPLICATE_RUN (ข้อ 3) · IA รถปิดใช้ภายหลัง (bullet) · CL ยิงชนกับคำขอที่ล็อกแถวรอบ (ข้อ 5) · PX PDPA ลบสองคนพร้อมกัน (MJ-8)
  const zoneCol = async (id: string) => (await q<{ z: string | null }>(`SELECT "pickupZoneId" AS z FROM "TripBooking" WHERE id = $1`, [id]))[0]?.z ?? null;
  const bookingIdOf = (r: Rec) => String(asArr(r.value)[0]?.bookingId ?? "");
  const pubCtx = (): Rec => ({ tenantId: tA, unitId: uA, channel: "WEB", actor: { kind: "PUBLIC", clientKey: `t14bqc_c${hex(4)}` }, now: NOW0, locale: "th" });
  const holdConfirm = async (ctx: Rec, lines: Rec[], confirmLines: Rec[] = lines, booker: Rec = { name: `${MK.booker} hc`, phone: `08${String(20_000_000 + (Number.parseInt(hex(3), 16) % 79_999_999)).slice(-8)}` }): Promise<Rec> => {
    const pub = asRec(ctx.actor)?.kind === "PUBLIC";
    const quote = V(await call("quoteTrips", ctx, { lines }, {}), "quoteTrips (hold)");
    const token = pub ? randomBytes(24).toString("base64url") : undefined;
    const h = V(await call("holdTrips", ctx, { quote: { lines }, quoteId: quote.quoteId, quoteExpiresAt: quote.expiresAt, idempotencyKey: `h${hex(6)}`, ...(token ? { basketToken: token } : {}) }, {}), "holdTrips");
    return call("confirmTrips", ctx, { basketId: h.basketId, holdIds: h.holdIds, idempotencyKey: `c${hex(6)}`, quoteId: quote.quoteId, quote: { lines: confirmLines }, booker, pay: { method: pub ? "PAY_NOW" : "PAY_LATER" }, ...(token ? { basketToken: token } : {}) }, {});
  };
  const bookNowLines = async (ctx: Rec, lines: Rec[], quoteLines: Rec[] = lines, booker: Rec = { name: `${MK.booker} bn`, phone: `08${String(30_000_000 + (Number.parseInt(hex(3), 16) % 69_999_999)).slice(-8)}` }): Promise<Rec> => {
    const quote = asRec((await call("quoteTrips", ctx, { lines: quoteLines }, {})).value) ?? {};
    return call("bookTripsNow", ctx, { quote: { lines }, quoteId: quote.quoteId, quoteExpiresAt: quote.expiresAt, idempotencyKey: `n${hex(6)}`, booker, pay: { method: "PAY_LATER" } }, {});
  };

  await group("ZB", "โซนรับบนการจอง (มติรอบ 3 ข้อ 2: เก็บ pickupZoneId ทั้งโซนฟรี/มีค่าบวก · ราคาเท่าเดิมทุกสตางค์ · โซนต้องเป็นของหน่วยนั้น)", async () => (setupErr || plantErr ? `ฟิกซ์เจอร์ไม่พร้อม: ${setupErr || plantErr}` : !(await cols("TripBooking")).some((c) => c.column_name === "pickupZoneId") ? "ยังไม่มีคอลัมน์ TripBooking.pickupZoneId" : null), async () => {
    await st("ZB-1", "[db] คอลัมน์ TripBooking.pickupZoneId text NULL · เส้นร้าน (bookTripsNow COUNTER) เขียนโซนที่เลือก: m1 โซนฟรีในเขต = zin · m2 โซนมีค่าบวก = zout · m3 ไม่เลือก = null", async () => {
      const c = (await cols("TripBooking")).find((x) => x.column_name === "pickupZoneId");
      eq([c?.data_type, c?.is_nullable], ["text", "YES"], "คอลัมน์");
      eq([await zoneCol(B.m1.id), await zoneCol(B.m2.id), await zoneCol(B.m3.id)], [ZN.zin, ZN.zout, null], "pickupZoneId");
    });
    await st("ZB-2", "[service] ทุกทางที่เลือกโซน: ร้าน ถือที่→ยืนยัน (STAFF hold→confirm · โซนฟรี) · ลูกค้า (PUBLIC WEB hold→confirm) โซนมีค่าบวก/โซนฟรี/มาเอง/ไม่เลือก ⇒ คอลัมน์ = โซนที่เลือก (null เมื่อไม่เลือก)", async () => {
      const dep = D.ZP; const out: unknown[] = []; const exp: unknown[] = [];
      for (const [ctx, zone, w] of [[staff(uA), ZN.zin, "STAFF hold→confirm ฟรี"], [pubCtx(), ZN.zout, "PUBLIC มีค่าบวก"], [pubCtx(), ZN.zin, "PUBLIC ฟรี"], [pubCtx(), ZN.zself, "PUBLIC มาเอง"], [pubCtx(), undefined, "PUBLIC ไม่เลือก"]] as const) {
        const r = await holdConfirm(ctx as Rec, [lineOf("PA", dep, 1, zone)]); ok(r.ok === true, `${w}: ${fmt(r)}`);
        out.push([w, await zoneCol(bookingIdOf(r))]); exp.push([w, zone ?? null]);
      }
      eq(out, exp, "pickupZoneId ต่อทาง");
    });
    await st("ZB-3", "[service] ราคา/ยอดเงิน/snapshot เท่าเดิมทุกสตางค์: การจองคู่ (ผู้จองเดียวกัน · รอบเดียวกัน · 2 คน) เลือกโซนฟรี vs ไม่เลือก ⇒ คอลัมน์เงินทุกตัว · บรรทัดการจอง · งวดชำระ · policySnapshot (นอก id/เลขจอง/เวลา/ลายนิ้วมือที่ผูกโซนมาแต่ T0.5) ตรงกัน — ต่างเฉพาะ pickupZoneId", async () => {
      const dep = D.ZP; const booker = { name: `${MK.booker} คู่`, phone: `08${String(40_000_000 + (Number.parseInt(hex(3), 16) % 59_999_999)).slice(-8)}` };
      const rf = await bookNowLines(staff(uA), [lineOf("PA", dep, 2, ZN.zin)], undefined, booker); ok(rf.ok === true, `โซนฟรี: ${fmt(rf)}`);
      const rn = await bookNowLines(staff(uA), [lineOf("PA", dep, 2)], undefined, booker); ok(rn.ok === true, `ไม่เลือก: ${fmt(rn)}`);
      const [f, n] = [bookingIdOf(rf), bookingIdOf(rn)];
      eq([await zoneCol(f), await zoneCol(n)], [ZN.zin, null], "คอลัมน์โซน");
      const IGN = new Set(["id", "code", "publicTokenHash", "basketId", "createdAt", "updatedAt", "pickupZoneId", "policySnapshot", "version", "bookingId"]);
      const strip = (r: Rec | undefined) => Object.fromEntries(Object.entries(r ?? {}).filter(([k]) => !IGN.has(k)).map(([k, v]) => [k, v instanceof Date ? v.toISOString() : v]));
      const rowOf = async (id: string) => strip((await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [id]))[0]);
      const diffKeys = (a: Rec, b: Rec) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => !isDeepStrictEqual(a[k], b[k]));
      const bf = await rowOf(f), bn = await rowOf(n);
      eq(diffKeys(bf, bn), [], `คอลัมน์ TripBooking ที่ต่าง (ได้ ${fmt(diffKeys(bf, bn).map((k) => [k, bf[k], bn[k]]))})`);
      ok(num(bf.grossSatang) === 300_000, `grossSatang ${fmt(bf.grossSatang)} ต้อง 300,000 (2 × 150,000 · ตัวควบคุมว่าเทียบการจองจริง)`);
      const itemsOf = async (id: string) => (await q<Rec>(`SELECT * FROM "TripBookingItem" WHERE "bookingId" = $1 ORDER BY kind, "paxTypeId", "amountSatang", id`, [id])).map(strip);
      eq(await itemsOf(f), await itemsOf(n), "บรรทัดการจอง (TripBookingItem)");
      if (await hasTable("TripPaymentDue")) { const dues = async (id: string) => (await q<Rec>(`SELECT * FROM "TripPaymentDue" WHERE "bookingId" = $1 ORDER BY seq, id`, [id]).catch(() => [])).map(strip); eq(await dues(f), await dues(n), "งวดชำระ (TripPaymentDue)"); }
      const sf = jsonOf((await q<{ s: unknown }>(`SELECT "policySnapshot" AS s FROM "TripBooking" WHERE id = $1`, [f]))[0]?.s), sn = jsonOf((await q<{ s: unknown }>(`SELECT "policySnapshot" AS s FROM "TripBooking" WHERE id = $1`, [n]))[0]?.s);
      const leafDiff = (a: unknown, b: unknown, p = ""): string[] => {
        const ra = asRec(a), rb = asRec(b);
        if (ra && rb) return [...new Set([...Object.keys(ra), ...Object.keys(rb)])].flatMap((k) => leafDiff(ra[k], rb[k], p ? `${p}.${k}` : k));
        if (Array.isArray(a) && Array.isArray(b) && a.length === b.length) return a.flatMap((x, i) => leafDiff(x, b[i], `${p}[${i}]`));
        return isDeepStrictEqual(a, b) ? [] : [p];
      };
      const SNAP_IGN = /(^|\.)(bookingId|code|quotedAt|pricedAt|policyAt|at|createdAt|fingerprint|quotedFingerprint|quoteId)$/;
      const sd = leafDiff(sf, sn).filter((x) => !SNAP_IGN.test(x));
      eq(sd, [], "policySnapshot ที่ต่าง (นอก id/เวลา/ลายนิ้วมือ)");
      INFO.push(`ZB-3: policySnapshot ต่างเฉพาะ ${fmt(leafDiff(sf, sn))}`);
    });
    await st("ZB-4", "[service] โซนต้องเป็นของหน่วย/ร้านนั้น: โซนหน่วยอื่น (uA2) / ร้านอื่น (B) / id มั่ว ⇒ quoteTrips ไม่ผ่าน · bookTripsNow (ใบเสนอราคาเดิมไม่มีโซน แต่บรรทัดใส่โซนแปลก) ไม่ผ่าน · hold→confirm ที่สลับบรรทัดเป็นโซนแปลก ไม่ผ่าน · ไม่มีการจองใดของร้านทดสอบที่ pickupZoneId ไม่ใช่โซนของ (ร้าน, หน่วย) ตัวเอง", async () => {
      const dep = D.ZP; const bad: string[] = [];
      for (const [z, w] of [[ZX.a2, "หน่วยอื่น"], [ZX.b, "ร้านอื่น"], [`zone-มั่ว-${hex(3)}`, "มั่ว"]] as const) {
        const qz = await call("quoteTrips", staff(uA), { lines: [lineOf("PA", dep, 1, z)] }, {}); if (qz.ok === true) bad.push(`quote ${w} ผ่าน`);
        const bn = await bookNowLines(staff(uA), [lineOf("PA", dep, 1, z)], [lineOf("PA", dep, 1)]); if (bn.ok === true) bad.push(`bookTripsNow ${w} ผ่าน (${await zoneCol(bookingIdOf(bn))})`);
        const hc = await holdConfirm(staff(uA), [lineOf("PA", dep, 1)], [lineOf("PA", dep, 1, z)]); if (hc.ok === true) bad.push(`confirm ${w} ผ่าน (${await zoneCol(bookingIdOf(hc))})`);
      }
      eq(bad, [], "ทางที่รับโซนแปลก");
      const leak = await q<{ id: string; z: string }>(`SELECT b.id, b."pickupZoneId" AS z FROM "TripBooking" b WHERE b."tenantId" = ANY($1::text[]) AND b."pickupZoneId" IS NOT NULL
        AND NOT EXISTS (SELECT 1 FROM "TripPickupZone" z WHERE z.id = b."pickupZoneId" AND z."tenantId" = b."tenantId" AND z."unitId" = b."unitId")`, [[tA, tB]]);
      eq(leak, [], "การจองที่เก็บโซนข้ามหน่วย/ร้าน");
      ok(num((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "tenantId" = $1 AND "pickupZoneId" IS NOT NULL`, [tA]))[0]?.n) >= 5, "ตัวควบคุม: ต้องมีการจองที่เก็บโซนของตัวเอง");
    });
    await st("ZB-5", "[service] changeTripBooking: ย้ายรอบพร้อมโซนเดิม ⇒ คอลัมน์คงเป็นโซนเดิม · เปลี่ยนโซน (ฟรี→มาเอง) ⇒ คอลัมน์ตามบรรทัดใหม่ · โซนร้านอื่น ⇒ ไม่ผ่าน คอลัมน์/version ไม่เปลี่ยน · [code] moveCancelledBookingInTx (ย้ายออกจากรอบที่ร้านยกเลิก) ไม่เขียนทับ pickupZoneId", async () => {
      const b = B.zc1; const ctx = staff(uA);
      const change = async (dep: string, zone?: string) => {
        const ln = lineOf("PA", dep, 1, zone); const quote = asRec((await call("quoteTrips", ctx, { lines: [ln] }, {})).value) ?? {};
        const bv = num((await q<{ v: number }>(`SELECT version AS v FROM "TripBooking" WHERE id = $1`, [b.id]))[0]?.v);
        return call("changeTripBooking", ctx, { bookingId: b.id, expectedVersion: bv, line: ln, quoteId: quote.quoteId, quoteExpiresAt: quote.expiresAt, idempotencyKey: `m${hex(6)}` }, {});
      };
      eq(await zoneCol(b.id), ZN.zin, "ก่อนย้าย");
      const m1 = await change(D.ZC2, ZN.zin); ok(m1.ok === true, `ย้ายรอบ: ${fmt(m1)}`);
      eq([(await q<{ d: string }>(`SELECT "departureId" AS d FROM "TripBooking" WHERE id = $1`, [b.id]))[0]?.d, await zoneCol(b.id)], [D.ZC2, ZN.zin], "ย้ายรอบ: โซนคงอยู่");
      const m2 = await change(D.ZC2, ZN.zself); ok(m2.ok === true, `เปลี่ยนโซน: ${fmt(m2)}`); eq(await zoneCol(b.id), ZN.zself, "เปลี่ยนโซน");
      const v0 = (await q<{ v: number }>(`SELECT version AS v FROM "TripBooking" WHERE id = $1`, [b.id]))[0]?.v;
      const m3 = await change(D.ZC2, ZX.b); ok(m3.ok !== true, `โซนร้านอื่นต้องไม่ผ่าน: ${fmt(m3)}`);
      eq([await zoneCol(b.id), (await q<{ v: number }>(`SELECT version AS v FROM "TripBooking" WHERE id = $1`, [b.id]))[0]?.v], [ZN.zself, v0], "หลังถูกปฏิเสธ");
      const src = stripComments(read(MOD + "booking.ts")); const i0 = src.indexOf("export async function moveCancelledBookingInTx"); ok(i0 >= 0, "ไม่พบ moveCancelledBookingInTx");
      const body = src.slice(i0, src.indexOf("\nexport ", i0 + 10) > 0 ? src.indexOf("\nexport ", i0 + 10) : undefined);
      ok(!/"pickupZoneId"\s*=/.test(body), "moveCancelledBookingInTx เขียน pickupZoneId (ต้องคงโซนเดิม)");
    });
    await st("ZB-6", "[service] ตัวโหลดตามมติ: จองโซนฟรีหลังมีคอลัมน์ ⇒ zoneId โซนฟรี · เวลาเสนอ 06:45 ZONE (ตัวอย่าง ก/ข) · โซนมีค่าบวก 06:15 · ไม่เลือก ⇒ null NONE · การจองเก่า (คอลัมน์ null) โซนฟรีไม่มีร่องรอย ⇒ zoneId null · time null · NONE · โซนมีค่าบวกมีร่องรอย pickup: ⇒ 06:15 ZONE", async () => {
      ok(!(await needSvc()), `${NB}: ${await needSvc()}`);
      await pool.query(`UPDATE "TripBooking" SET "pickupZoneId" = NULL WHERE id = ANY($1::text[])`, [[B.lgOldFree.id, B.lgOldPaid.id]]); // จำลองการจองก่อนมีคอลัมน์
      const vm = await vmOk(D.LG); const d = Object.fromEntries(asArr(asRec(vm.defaults)?.stops).map((x) => [String(x.bookingId), [x.time, x.source]]));
      const bz = (k: string) => asRec(asRec(vm.bookings)?.[B[k].id])?.zoneId ?? null;
      eq([d[B.lgFree.id], d[B.lgPaid.id], d[B.lgNone.id], d[B.lgOldFree.id], d[B.lgOldPaid.id]], [["06:45", "ZONE"], ["06:15", "ZONE"], [null, "NONE"], [null, "NONE"], ["06:15", "ZONE"]], "ค่าเสนอ");
      eq([bz("lgFree"), bz("lgPaid"), bz("lgNone"), bz("lgOldFree"), bz("lgOldPaid")], [ZN.zin, ZN.zout, null, null, ZN.zout], "bookings[].zoneId");
      eq(asArr(asRec(vm.defaults)?.stops).find((x) => x.bookingId === B.lgFree.id)?.place, `${MK.hotel}-lg`, "place = hint");
    });
    await st("ZB-7", "[code] เส้นราคาไม่ถูกแตะในใบนี้: pricing.ts / pricing-core.ts / booking-core.ts ไม่ต่างจากฐานรอบ a (93662b2e6) · ลายนิ้วมือราคาเดิมผูกโซนตั้งแต่ T0.5 (pricing-core priceFingerprint pickup) · ℹ️ เส้นเอเจนซี่ไม่มีช่องเลือกโซน", async () => {
      const { execFileSync } = await import("node:child_process");
      const d = execFileSync("git", ["diff", "--stat", "93662b2e6", "--", "src/lib/modules/trips/pricing.ts", "src/lib/modules/trips/pricing-core.ts", "src/lib/modules/trips/booking-core.ts"], { cwd: ROOT, encoding: "utf8" }).trim();
      eq(d, "", "ไฟล์ราคาถูกแก้");
      ok(/pickup:\s*input\.pickup\s*\?\s*input\.pickup\.zoneId/.test(read(MOD + "pricing-core.ts")), "ลายนิ้วมือราคาไม่ผูกโซน (ตัวควบคุมของ SNAP_IGN fingerprint ใน ZB-3)");
      const ab = read(MOD + "agency-booking.ts"); const ci = /const CONFIRM_IN = z\.strictObject\(\{([\s\S]*?)\}\);/.exec(ab)?.[1] ?? "";
      INFO.push(`ZB-7: เส้นเอเจนซี่ (agency-booking.ts CONFIRM_IN) ${/pickupZoneId/.test(ci) ? "รับ pickupZoneId" : "ไม่มีช่อง pickupZoneId ⇒ การจองเอเจนซี่ = null เสมอ"}`);
    });
  });

  await group("AR", "AFTER_REMINDER.changed (มติรอบ 3 ข้อ 4): เวลา/จุดรับเปลี่ยน · เพิ่มเข้ารถ · เอาออกจากแผน · รถ ↔ มาเอง", needSvc, async () => {
    const dep = D.AR, ymd = "2027-06-05", after = AFTER_REM(ymd);
    const s = (k: string, t: string, p: string) => stop(B[k], t, p);
    const m = { x: [s("ar1", "06:45", "A"), s("ar2", "07:00", "B"), s("ar3", "07:10", "C"), s("ar4", "07:20", "D"), s("ar8", "07:25", "F"), s("ar9", "07:40", "G")], y: [] as StopIn[], self: [s("ar5", "08:00", "ท่าเรือ"), s("ar6", "08:00", "ท่าเรือ")] };
    let idX = "", idY = "";
    const push = async (now: Date) => {
      const r = await saveOk(dep, [{ ...(idX ? { id: idX } : {}), resourceId: RS.van12, stops: m.x }, { ...(idY ? { id: idY } : {}), resourceId: RS.van13, stops: m.y }], m.self, { now });
      idX = String((await runOfRes(dep, "van12"))?.id ?? ""); idY = String((await runOfRes(dep, "van13"))?.id ?? "");
      return asRec(asRec(r.warnings)?.AFTER_REMINDER);
    };
    const changed = (w: Rec | null) => (w ? num(w.changed) : 0);
    let base = false;
    await st("AR-1", "[service] ตั้งต้นก่อนเวลาเตือน (รถ X 6 จุด · รถ Y ว่าง · มาเอง 2 · ar7 ยังไม่จัด) ⇒ ไม่มี AFTER_REMINDER", async () => { const w = await push(NOW0); ok(w === null, `ก่อนเวลา: ${fmt(w)}`); base = true; });
    const step = async (id: string, name: string, mut: () => void, exp: number) => st(id, name, async () => {
      ok(base, "AR-1 ไม่ผ่าน"); mut(); const w = await push(after);
      ok(w !== null || exp === 0, `ต้องมี AFTER_REMINDER: ${fmt(w)}`); eq(changed(w), exp, "AFTER_REMINDER.changed");
      const a = (await auditsOf("trips.runs.saved", dep)).at(-1); eq(a?.after?.afterReminder ?? 0, exp, "audit afterReminder");
    });
    await step("AR-2", "[service] หลังเวลาเตือน: เปลี่ยนเวลารับ 1 การจอง (ar1 06:45→06:50) ⇒ changed 1", () => { m.x[0] = s("ar1", "06:50", "A"); }, 1);
    await step("AR-3", "[service] เปลี่ยนจุดรับอย่างเดียว (ar2 B→B2 เวลาเดิม) ⇒ changed 1", () => { m.x[1] = s("ar2", "07:00", "B2"); }, 1);
    await step("AR-4", "[service] เพิ่มเข้ารถ (ar7 ที่ยังไม่จัด → รถ X) ⇒ changed 1", () => { m.x.push(s("ar7", "07:30", "H")); }, 1);
    await step("AR-5", "[service] เอาออกจากแผน (ar4 รถ X → ยังไม่จัด) ⇒ changed 1", () => { m.x = m.x.filter((x) => x.bookingId !== B.ar4.id); }, 1);
    await step("AR-6", "[service] ย้ายรถ → มาเอง (ar8) ⇒ changed 1", () => { m.x = m.x.filter((x) => x.bookingId !== B.ar8.id); m.self.push(s("ar8", "08:00", "ท่าเรือ")); }, 1);
    await step("AR-7", "[service] ย้ายมาเอง → รถ (ar5 → รถ Y 07:35) ⇒ changed 1", () => { m.self = m.self.filter((x) => x.bookingId !== B.ar5.id); m.y.push(s("ar5", "07:35", "E")); }, 1);
    await step("AR-8", "[service] ไม่นับ: มาเอง→มาเองเปลี่ยนจุดนัด (ar6) + ย้ายรถ X→Y เวลา/จุดเดิม (ar9) + บันทึกซ้ำเนื้อเดิมที่เหลือ ⇒ changed 0", () => { m.self = m.self.map((x) => (x.bookingId === B.ar6.id ? s("ar6", "08:00", "ท่าเรือ 2") : x)); m.x = m.x.filter((x) => x.bookingId !== B.ar9.id); m.y.push(s("ar9", "07:40", "G")); }, 0);
    await step("AR-9", "[service] หลายอย่างในการบันทึกเดียว: เวลา (ar3) + เพิ่ม (ar4 กลับเข้ารถ Y) + รถ→มาเอง (ar2) ⇒ changed 3", () => { m.x = m.x.map((x) => (x.bookingId === B.ar3.id ? s("ar3", "07:15", "C") : x)).filter((x) => x.bookingId !== B.ar2.id); m.y.push(s("ar4", "07:45", "D")); m.self.push(s("ar2", "08:00", "ท่าเรือ")); }, 3);
  });

  await group("DR", "รถที่มีแถวแล้วส่งโดยไม่ใส่ id (มติรอบ 3 ข้อ 3) ⇒ DUPLICATE_RUN", needSvc, async () => {
    await st("DR-1", "[service] บันทึก van14 ครั้งแรก (ไม่มี id) ได้ · ส่ง van14 อีกครั้งโดยไม่ใส่ id ⇒ DUPLICATE_RUN ไม่เขียน (ไม่ลบ-สร้างใหม่เงียบ · id เดิมคงอยู่) · ส่งพร้อม id ⇒ ได้ id เดิม", async () => {
      const dep = D.DR;
      await saveOk(dep, [{ resourceId: RS.van14, stops: [stop(B.dr1, "07:00", "ป่าตอง")] }]);
      const id0 = (await runsOf(dep))[0]?.id; ok(id0, "ไม่มีแถวรถ");
      const s0 = await snap(dep);
      rej(await save(dep, [{ resourceId: RS.van14, stops: [stop(B.dr1, "07:05", "ป่าตอง")] }]), "DUPLICATE_RUN", "ไม่ใส่ id");
      eq(await snap(dep), s0, "ไม่เขียน");
      await saveOk(dep, [{ id: id0, resourceId: RS.van14, stops: [stop(B.dr1, "07:05", "ป่าตอง")] }]);
      eq((await runsOf(dep)).map((x) => x.id), [id0], "id เดิม");
    });
  });

  await group("IA", "รถในแผนถูกปิดใช้ภายหลัง (มติรอบ 3 bullet) ⇒ ตัวโหลด runs[].active=false · บันทึกไม่ได้จนเอาออก", needSvc, async () => {
    await st("IA-1", "[service] รถ (ทรัพยากรใหม่ของกลุ่มนี้) อยู่ในแผนแล้วถูกปิดใช้ ⇒ vm.runs[].active false · ไม่อยู่ใน vans · บันทึกโดยคงรถไว้ (มี id) ⇒ RESOURCE_INACTIVE|RESOURCE_KIND ไม่เขียน · เอาออกแล้วบันทึกได้ แถวรถหาย", async () => {
      const dep = D.IA; const rIA = await insertRow("TripResource", { id: rid("ria"), tenantId: tA, unitId: uA, kind: "VAN", name: `vanIA ${STAMP}`, seats: 10, active: true, updatedAt: new Date() });
      await saveOk(dep, [{ resourceId: rIA, stops: [stop(B.ia1, "07:00", "ป่าตอง")] }]);
      const id0 = (await runsOf(dep))[0]?.id; ok(id0, "ไม่มีแถวรถ");
      await pool.query(`UPDATE "TripResource" SET active = false WHERE id = $1`, [rIA]);
      const vm = await vmOk(dep); const r = asArr(vm.runs).find((x) => x.id === id0) ?? {};
      eq([r.active, r.resourceId, asArr(vm.vans).some((v) => v.id === rIA)], [false, rIA, false], "vm");
      const s0 = await snap(dep);
      rej(await save(dep, asArr(vm.runs).map((x) => ({ id: String(x.id), resourceId: String(x.resourceId), stops: asArr(x.stops) as unknown as StopIn[] })), asArr(vm.self) as unknown as StopIn[], { ver: num(vm.version) }), ["RESOURCE_INACTIVE", "RESOURCE_KIND"], "คงรถปิดใช้");
      eq(await snap(dep), s0, "ไม่เขียน");
      await saveOk(dep, [], [], { ver: num(vm.version) });
      eq((await runsOf(dep)).length, 0, "เอาออกแล้วแถวหาย");
    });
  });

  await group("CL", "บันทึกแผนชนกับคำขอที่ล็อกแถวรอบ (มติรอบ 3 ข้อ 5 · คู่กับ T5-5): ทุกคำขอจบ · ไม่มี 40P01 แม้ที่ลองใหม่เงียบ", needSvc, async () => {
    await st("CL-0", "[db] ตัวควบคุม: ตัวดักรหัสผิดพลาดของคำสั่ง Prisma เห็นข้อผิดพลาดจริง (SELECT 1/0 ⇒ 22012) และไม่นับ pool ของข้อสอบ", async () => {
      SNIFF = [];
      try { await qcPrisma.$queryRawUnsafe("SELECT 1/0"); } catch { /* */ }
      try { await q("SELECT 1/0"); } catch { /* */ }
      const got = [...SNIFF]; SNIFF = null;
      eq(got, ["22012"], "รหัสที่ดักได้");
    });
    await st("CL-1", "[service] 5 รอบ × พร้อมกัน: บันทึกแผน ×2 (CAS ชนกันเอง) ∥ assignResource/unassignResource (ล็อกรอบ) ∥ bookTripsNow รอบเดียวกัน (ล็อกรอบ) ∥ ลบตาม PDPA ผู้เดินทางของการจองในแผน (advisory trips.runs) ⇒ ไม่มี throw · ไม่มี BUSY · ไม่มี 40P01/40001 ในคำสั่งใดของ Prisma · บันทึกสำเร็จ ≥ 1 ต่อรอบ", async () => {
      const dep = D.CL; const bad: string[] = []; const codes: string[] = [];
      for (let i = 1; i <= 5; i++) {
        const run = (await runsOf(dep)).find((x) => x.resourceId === RS.van1); const v = await curVer(dep);
        const stops = [1, 2, 3, 4, 5, 6].filter((k) => k >= i).map((k) => stop(B[`cl${k}`], `07:${String(k * 5).padStart(2, "0")}`, `จุด ${k}`));
        const body = (d: string): RunIn[] => [{ ...(run ? { id: run.id } : {}), resourceId: RS.van1, driverName: d, stops }];
        const rq = await call("recordPdpaRequest", staff(uA), { kind: "ERASE", passengerId: B[`cl${i}`].pax[0], receivedAt: "2027-03-01", idempotencyKey: `pq${hex(5)}` }); ok(rq.ok === true, `record: ${fmt(rq)}`);
        SNIFF = [];
        const rs = await Promise.all([
          save(dep, body(`a${i}`), [], { ver: v }), save(dep, body(`b${i}`), [], { ver: v }),
          call(i % 2 ? "assignResource" : "unassignResource", ctxOf("oa"), { unitId: uA, departureId: dep, resourceId: RS.van2 }),
          bookNowLines(staff(uA), [lineOf("PA", dep, 1)]),
          call("resolvePdpaRequest", staff(uA), { requestId: asRec(rq.value)?.requestId, expectedStatus: "RECEIVED", decision: "DONE" }, { del: async () => undefined }),
        ]);
        await new Promise((r) => setTimeout(r, 50)); codes.push(...SNIFF); SNIFF = null;
        for (const [j, r] of rs.entries()) if (r.ok === "THROW" || r.code === "BUSY" || /40P01|40001|deadlock/i.test(JSON.stringify(r))) bad.push(`รอบ ${i} คำขอ ${j}: ${fmt(r)}`);
        const saves = rs.slice(0, 2); if (!saves.some((r) => r.ok === true) || !saves.every((r) => r.ok === true || r.code === "STALE")) bad.push(`รอบ ${i} บันทึก: ${fmt(saves)}`);
        if (rs[4]?.ok !== true) bad.push(`รอบ ${i} PDPA: ${fmt(rs[4])}`);
      }
      INFO.push(`CL-1: รหัสผิดพลาดของ Prisma ระหว่างยิงชน ${fmt([...new Set(codes)])}`);
      eq([bad, codes.filter((c) => c === "40P01" || c === "40001")], [[], []], "ผลยิงชน");
    });
  });

  await group("PX", "ลบตาม PDPA สองคนของการจองเดียวพร้อมกัน (MJ-8 · หนี้ที่ผู้สร้างจด)", needSvc, async () => {
    await st("PX-1", "[service] 4 การจอง × 2 ผู้เดินทาง อยู่ในรถ (place/หมายเหตุปลูก) · ลบทั้งสองคนของแต่ละการจองพร้อมกัน (8 คำขอพร้อมกัน) ⇒ ผู้เดินทางถูกลบครบ (ตัวควบคุม) และ stop ของทุกการจองถูกล้าง place '—' note null (MJ-8 ไม่มีข้อยกเว้นเรื่องจังหวะ)", async () => {
      const dep = D.PX;
      await saveOk(dep, [{ resourceId: RS.van5, stops: [1, 2, 3, 4].map((i) => stop(B[`px${i}`], `07:0${i}`, `${MK.hotel}-px${i}`, MK.note)) }]);
      const reqs: Rec[] = [];
      for (let i = 1; i <= 4; i++) for (const pid of B[`px${i}`].pax) { const rq = await call("recordPdpaRequest", staff(uA), { kind: "ERASE", passengerId: pid, receivedAt: "2027-03-01", idempotencyKey: `pq${hex(5)}` }); ok(rq.ok === true, `record: ${fmt(rq)}`); reqs.push(asRec(rq.value) ?? {}); }
      const rs = await Promise.all(reqs.map((r) => call("resolvePdpaRequest", staff(uA), { requestId: r.requestId, expectedStatus: "RECEIVED", decision: "DONE" }, { del: async () => undefined })));
      eq(rs.filter((r) => r.ok !== true).map(fmt), [], "คำขอลบทุกคำขอสำเร็จ");
      const purged = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripPassenger" WHERE "bookingId" = ANY($1::text[]) AND (COALESCE(answers->'purged'->'stages', '[]'::jsonb) ? 'ALL')`, [[1, 2, 3, 4].map((i) => B[`px${i}`].id)]))[0]?.n;
      eq(purged, 8, "ตัวควบคุม: ผู้เดินทางถูกลบครบ 8 คน");
      const st0 = asArr(jsonOf((await runsOf(dep))[0]?.stops));
      const left = st0.filter((x) => x.place !== "—" || x.note !== null).map((x) => String(x.place));
      eq(left, [], `stop ที่ยังไม่ถูกล้าง (${left.length}/4)`);
    });
  });

  // ═══════════════ มติผู้คุมรอบ 4 (ผู้ตรวจโค้ดอิสระ · scratchpad/t1.4b/review-code-a.md) — โค้ดรอบ a แดงจนรอบแก้เสร็จ (ถูกแล้ว) ═══════════════
  await group("R4", "มติรอบ 4: MJ-A เพดาน 200 · MJ-B PDPA ขยับ version เสมอ · m1 ยิงชนเช็กอิน/ยกเลิก/PDPA · m3 C1/U+2028 · m4 ค่าเสนอบันทึกได้ · m5 ไม่มอบรถคืนเอง", needSvc, async () => {
    const eraseAll = async (b: Bk) => { for (const pid of b.pax) { const rq = await call("recordPdpaRequest", staff(uA), { kind: "ERASE", passengerId: pid, receivedAt: "2027-03-01", idempotencyKey: `pq${hex(5)}` }); ok(rq.ok === true, `record: ${fmt(rq)}`); const rs = await call("resolvePdpaRequest", staff(uA), { requestId: asRec(rq.value)?.requestId, expectedStatus: "RECEIVED", decision: "DONE" }, { del: async () => undefined }); ok(rs.ok === true, `resolve: ${fmt(rs)}`); } };
    await st("R4-1", "[service] MJ-A: รอบมีการจองใน M 206 รายการ · จุดรับของการจองลำดับท้าย (เลขจองหลัง 200 แรก) อยู่ในรถ ⇒ ตัวแก้: จุดอยู่ใน runs[].stops ไม่อยู่ใน stale · vm.cuts.bookings true · bookingsTotal 206 · ใบคนขับมีจุดนั้น · บันทึกกลับจาก vm ไม่ทิ้งจุด (DROPPED_STALE 0 · จุดยังอยู่ในฐาน)", async () => {
      const dep = D.MA, b = B.ma1;
      // ปลูกการจองโคลน 205 รายการ (สถานะ/รอบเดียวกัน · เลขจอง 'A…' เรียงก่อนเลขจองจริง) ด้วย SQL — ไม่ผ่านบริการจองเพื่อความเร็ว (ตัวอ่านดูแค่แถวการจอง)
      ok(b.code > "A9999", `เลขจองจริง ${b.code} ต้องเรียงหลัง 'A…'`);
      await pool.query(`INSERT INTO "TripBooking" SELECT (jsonb_populate_record(NULL::"TripBooking", to_jsonb(x) || jsonb_build_object('id', 't14bqcma' || g || $2::text, 'code', 'A' || lpad(g::text, 4, '0') || $2::text, 'publicTokenHash', 'qcma' || g || $2::text || x."publicTokenHash", 'basketId', NULL, 'pickupZoneId', NULL))).* FROM "TripBooking" x, generate_series(1, 205) g WHERE x.id = $1`, [b.id, hex(3)]);
      await saveOk(dep, [{ resourceId: RS.van6, stops: [stop(b, "07:00", "ป่าตอง")] }]);
      const vm = await vmOk(dep); const run = asArr(vm.runs)[0] ?? {};
      eq([asArr(run.stops).map((s) => s.bookingId), asArr(vm.stale).map((s) => s.bookingId), asRec(vm.cuts)?.bookings, vm.bookingsTotal], [[b.id], [], true, 206], "ตัวแก้");
      const sh = V(await call("loadDriverSheetVM", ctxOf("oa"), { unitId: uA, departureId: dep, runId: run.id }, { now: NOW0 }), "ใบคนขับ");
      eq(asArr(sh.stops).map((s) => [s.time, s.place]), [["07:00", "ป่าตอง"]], "ใบคนขับ");
      const r = await saveOk(dep, asArr(vm.runs).map((x) => ({ id: String(x.id), resourceId: String(x.resourceId), stops: asArr(x.stops) as unknown as StopIn[] })), asArr(vm.self) as unknown as StopIn[], { ver: num(vm.version) });
      eq([num(asRec(r.warnings)?.DROPPED_STALE ?? 0), asArr(jsonOf((await runsOf(dep))[0]?.stops)).map((s) => s.bookingId)], [0, [b.id]], "บันทึกกลับ");
    });
    await st("R4-2", "[service] MJ-B: ตัวแก้เปิดค้าง (การจอง eb1 ยังไม่จัด · hint ชื่อโรงแรม) → ลบ PDPA ผู้เดินทางครบ → บันทึกด้วย version ที่โหลดมาโดยใส่ eb1 พร้อมชื่อโรงแรม ⇒ STALE (ทั้งรอบที่มีแผนแล้ว และรอบที่ยังไม่มีแถวแผน) · โหลดใหม่ hint ของ eb1 null · ไม่มีชื่อโรงแรมในแถวรถ/แผน", async () => {
      await saveOk(D.EB, [{ resourceId: RS.van7, stops: [stop(B.eb2, "07:00", "ป่าตอง")] }]);
      const out: unknown[] = [];
      for (const [dep, b, other] of [[D.EB, B.eb1, B.eb2], [D.EC, B.ec1, null]] as const) {
        const vm = await vmOk(dep); const hint = asRec(asRec(vm.bookings)?.[b.id])?.hint; ok(typeof hint === "string" && hint.startsWith(MK.hotel), `hint ก่อนลบ: ${fmt(hint)}`);
        await eraseAll(b);
        const runs = asArr(vm.runs).map((x) => ({ id: String(x.id), resourceId: String(x.resourceId), stops: [...(asArr(x.stops) as unknown as StopIn[]), stop(b, "07:10", String(hint))] }));
        const r = await save(dep, runs.length ? runs : [{ resourceId: RS.van8, stops: [stop(b, "07:10", String(hint))] }], [], { ver: num(vm.version) });
        const vm2 = await vmOk(dep);
        const leak = JSON.stringify([await runsOf(dep), await planRow(dep)]).includes(String(hint));
        out.push([dep === D.EB ? "มีแผน" : "ไม่มีแผน", r.ok === false ? r.code : "OK", asRec(asRec(vm2.bookings)?.[b.id])?.hint ?? null, leak]); void other;
      }
      eq(out, [["มีแผน", "STALE", null, false], ["ไม่มีแผน", "STALE", null, false]], "[กรณี, ผลบันทึก, hint หลังโหลดใหม่, ชื่อโรงแรมอยู่ในฐาน]");
    });
    await st("R4-3", "[service] m3: อักขระควบคุม C1 (U+0085) / U+2028 / U+2029 ใน driverName · endPlace · place · note ⇒ INVALID_INPUT (ไม่ throw จากฐาน) · ไม่เขียน", async () => {
      const dep = D.S; const v = await curVer(dep); const s0 = await snap(dep); const bad: string[] = [];
      for (const ch of ["\u0085", "\u2028", "\u2029", "\u009f"]) for (const [w, run] of [["driverName", { resourceId: RS.van1, driverName: `พี่${ch}ชัย`, stops: [] }], ["endPlace", { resourceId: RS.van1, endPlace: `ท่า${ch}เรือ`, stops: [] }], ["place", { resourceId: RS.van1, stops: [stop(B.s1, "07:00", `ป่า${ch}ตอง`)] }], ["note", { resourceId: RS.van1, stops: [stop(B.s1, "07:00", "ป่าตอง", `ล็อบ${ch}บี้`)] }]] as const) {
      // ORACLE-EDIT T1.4b (ผู้คุม): cast ผ่าน unknown เท่านั้น (TS2352 readonly tuple) ไม่เปลี่ยนค่าคาด
        const r = await save(dep, [run as unknown as RunIn], [], { ver: v });
        if (!(r.ok === false && r.code === "INVALID_INPUT")) bad.push(`${w} U+${ch.charCodeAt(0).toString(16).padStart(4, "0")}: ${fmt(r).slice(0, 120)}`);
      }
      eq(bad, [], "ต้อง INVALID_INPUT"); eq(await snap(dep), s0, "ไม่เขียน");
    });
    await st("R4-4", "[pure+service] m4: hint ยาว 150+ ตัว + ขึ้นบรรทัด/แท็บ ⇒ proposeStops place ≤ 120 ตัว บรรทัดเดียว ไม่มีอักขระควบคุม · ตัวโหลดของรอบจริงเช่นกัน · บันทึกค่าเสนอทั้งชุด (เวลา/จุดของ defaults) ได้", async () => {
      const long = `${"กะตะ บีช รีสอร์ต ".repeat(9)}\nห้อง 1203\tตึก B`;
      const p = asArr(fn("proposeStops")({ departTime: "08:00", meetingPoint: null, zones: [{ id: "zin", unitId: "u", kind: "ZONE", name: { th: "ในเขต", en: null }, areas: null, pickupOffsetMin: 75, windowMin: 50, surchargeSatang: 0, basis: "PER_BOOKING", active: true, sortOrder: 0, corrupt: false }], bookings: [{ bookingId: "b1", code: "TR-1", zoneId: "zin", hint: long }] }))[0] ?? {};
      const okPlace = (x: unknown) => typeof x === "string" && x.length >= 1 && x.length <= 120 && !/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/.test(x);
      ok(okPlace(p.place), `proposeStops place: ${fmt(p.place)} (ยาว ${String(p.place ?? "").length})`);
      const vm = await vmOk(D.LH); const d = asArr(asRec(vm.defaults)?.stops).find((x) => x.bookingId === B.lh1.id) ?? {};
      ok(okPlace(d.place) && d.time === "06:45", `defaults ของ lh1: ${fmt(d)}`);
      const r = await save(D.LH, [{ resourceId: RS.van9, stops: [stop(B.lh1, String(d.time), String(d.place))] }], [], { ver: num(vm.version) });
      ok(r.ok === true, `บันทึกค่าเสนอ: ${fmt(r)}`);
    });
    await st("R4-5", "[service] m5: รถในแผนที่ผู้จัดการปลดจากรอบ (unassignResource) ⇒ ตัวโหลด runs[].assigned false · บันทึกแผน (คันเดิมส่ง id) ไม่มอบกลับ (ไม่มี TripResourceUse active · ไม่มี audit assign ใหม่) + คำเตือน RUN_VEHICLE_UNASSIGNED อ้าง runId · คันใหม่ไม่มี id ยังมอบตามเดิม", async () => {
      const dep = D.UA;
      await saveOk(dep, [{ resourceId: RS.van10, stops: [stop(B.ua1, "07:00", "ป่าตอง")] }]);
      const runId = (await runsOf(dep))[0]?.id; ok(runId, "ไม่มีรถ");
      ok((await call("unassignResource", ctxOf("oa"), { unitId: uA, departureId: dep, resourceId: RS.van10 })).ok === true, "unassignResource");
      const vm = await vmOk(dep); eq(asArr(vm.runs).find((x) => x.id === runId)?.assigned, false, "runs[].assigned");
      const a0 = (await auditsOf("trips.resource.assign", dep)).length;
      const r = await saveOk(dep, [{ id: runId, resourceId: RS.van10, stops: [stop(B.ua1, "07:05", "ป่าตอง")] }, { resourceId: RS.van11, stops: [] }], [], { ver: num(vm.version) });
      const act = (await usesOf(dep)).filter((u) => u.active).map((u) => u.resourceId);
      eq([act.includes(RS.van10), act.includes(RS.van11), (await auditsOf("trips.resource.assign", dep)).length - a0], [false, true, 1], "[คันเดิมถูกมอบกลับ, คันใหม่ถูกมอบ, audit assign ใหม่]");
      ok(JSON.stringify(asRec(r.warnings)?.RUN_VEHICLE_UNASSIGNED ?? null).includes(String(runId)), `คำเตือน RUN_VEHICLE_UNASSIGNED: ${fmt(r.warnings)}`);
    });
    await st("R4-6", "[service] m1: เช็กอิน (จำลองด้วย SQL ลำดับเดียวกับ T1.5: รอบ FOR SHARE → การจอง FOR UPDATE → ผู้เดินทาง FOR UPDATE) ∥ บันทึกแผน ∥ ลบ PDPA ผู้เดินทางของการจองในแผน (∥ ยกเลิกรอบในรอบที่ 3) × 3 รอบ ⇒ ทุกคำขอจบ · ไม่มี 40P01/40001 (ทั้งตัวจำลอง · ผลบริการ · คำสั่ง Prisma ที่ลองใหม่เงียบ) · ไม่มี BUSY/throw", async () => {
      const bad: string[] = []; const codes: string[] = [];
      for (let i = 1; i <= 3; i++) {
        const dep = D[`DL${i}`], b = B[`dl${i}`];
        await saveOk(dep, [{ resourceId: RS.van12, stops: [stop(b, "07:00", "ป่าตอง"), stop(B[`dlx${i}`], "07:10", "กะรน")] }]);
        const run = (await runsOf(dep))[0]; const v = await curVer(dep); const dv = num((await q<{ v: number }>(`SELECT version AS v FROM "TripDeparture" WHERE id = $1`, [dep]))[0]?.v);
        const rq = await call("recordPdpaRequest", staff(uA), { kind: "ERASE", passengerId: b.pax[0], receivedAt: "2027-03-01", idempotencyKey: `pq${hex(5)}` }); ok(rq.ok === true, `record: ${fmt(rq)}`);
        const c = await pool.connect(); let simErr = "";
        SNIFF = [];
        try {
          await c.query("BEGIN");
          await c.query(`SELECT id FROM "TripDeparture" WHERE id = $1 FOR SHARE`, [dep]);
          await c.query(`SELECT id FROM "TripBooking" WHERE id = $1 FOR UPDATE`, [b.id]);
          const later = (async () => { await new Promise((r) => setTimeout(r, 150)); return Promise.all([
            save(dep, [{ id: run?.id, resourceId: RS.van12, stops: [stop(b, "07:05", "ป่าตอง"), stop(B[`dlx${i}`], "07:10", "กะรน")] }], [], { ver: v }),
            call("resolvePdpaRequest", staff(uA), { requestId: asRec(rq.value)?.requestId, expectedStatus: "RECEIVED", decision: "DONE" }, { del: async () => undefined }),
            ...(i === 3 ? [call("cancelDepartureWithBookings", ctxOf("oa"), { unitId: uA, departureId: dep, expectedVersion: dv, kind: "EXTERNAL", reason: "คลื่นลมแรง ประกาศเตือนภัย", confirmBookings: 2, idempotencyKey: `cd${hex(6)}` }, { now: NOW0 })] : []),
          ]); })();
          await new Promise((r) => setTimeout(r, 900));
          try { await c.query(`SELECT id FROM "TripPassenger" WHERE "bookingId" = $1 FOR UPDATE`, [b.id]); await c.query(`SELECT pg_sleep(0.1)`); await c.query("COMMIT"); } catch (e) { simErr = String((e as { code?: string }).code ?? errMsg(e)); await c.query("ROLLBACK").catch(() => undefined); }
          const rs = await later;
          await new Promise((r) => setTimeout(r, 50));
          for (const [j, r] of rs.entries()) if (r.ok === "THROW" || r.code === "BUSY" || /40P01|40001|deadlock/i.test(JSON.stringify(r))) bad.push(`รอบ ${i} คำขอ ${j}: ${fmt(r).slice(0, 160)}`);
          if (!(rs[0]?.ok === true || ["STALE", "BAD_STATE"].includes(String(rs[0]?.code)))) bad.push(`รอบ ${i} บันทึก: ${fmt(rs[0]).slice(0, 160)}`);
          if (rs[1]?.ok !== true) bad.push(`รอบ ${i} PDPA: ${fmt(rs[1]).slice(0, 160)}`);
        } finally { c.release(); codes.push(...(SNIFF ?? [])); SNIFF = null; }
        if (simErr) bad.push(`รอบ ${i} ตัวจำลองเช็กอิน: ${simErr}`);
      }
      INFO.push(`R4-6: รหัสผิดพลาดของ Prisma ${fmt([...new Set(codes)])}`);
      eq([bad, codes.filter((x) => x === "40P01" || x === "40001")], [[], []], "ผลยิงชน");
    });
  });

  await st("PC-8", "[db] ปิดท้าย: ไม่มีคำขอออกนอกเครื่องตลอดการรัน · ตัวแทรก pg ถอดแล้ว", () => { eq(BLOCKED, [], "คำขอออกนอก"); eq(HOOK, null, "ตัวแทรกค้าง"); });
  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  HOOK = null;
  (pg.Client.prototype as Any).query = ORIG_QUERY;
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const left = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]); const lu = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]); console.log(`  ฟิกซ์เจอร์ค้างหลังล้าง: ร้าน ${left[0]?.n ?? "?"} · ผู้ใช้ ${lu[0]?.n ?? "?"}`); } catch { /* */ }
  try { const dbm = await tryImport("@/lib/core/db"); const p = asRec(dbm.mod?.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } catch { /* */ }
  await pool.end().catch(() => undefined);
  try { await qcPrisma.$disconnect(); } catch { /* */ }
  globalThis.fetch = REAL_FETCH;
}

const failed = cks.filter((c) => c.res === "FAIL"), skipped = cks.filter((c) => c.res === "SKIP");
const passed = cks.length - failed.length - skipped.length;
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-(\d+|X)$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
const notBuilt = failed.filter((c) => c.why.includes(NB)).map((c) => c.id);
const broken = failed.filter((c) => !notBuilt.includes(c.id) && (/^PC-/.test(c.id) || /^P0-/.test(c.id) || /-X$/.test(c.id) || c.id === "FATAL")).map((c) => c.id);
const otherRed = failed.filter((c) => !notBuilt.includes(c.id) && !broken.includes(c.id)).map((c) => c.id);
console.log(`\n===== QC TRIPS T1.4b รอบ a · แผนรถของรอบ (TripPickupPlan · บันทึกทั้งแผน · ตัวโหลด · ค่าเสนอ) =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} · ข้าม ${skipped.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`แดง "ยังไม่สร้าง": ${notBuilt.join(" ") || "ไม่มี"} · พัง (ข้อสอบ/ฟิกซ์เจอร์/ของเดิม): ${broken.join(" ") || "ไม่มี"} · แดงอื่น: ${otherRed.join(" ") || "ไม่มี"}`);
for (const i of INFO) console.log(`ℹ️ ${i}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), notBuilt, broken, otherRed, skipped: skipped.map((c) => c.id), groups: groupsOut })}`);
process.exit(exitCode);
