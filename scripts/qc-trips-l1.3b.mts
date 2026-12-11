// QC — TRIPS L1.3 รอบ b · จอ Liveaboard บนเบราว์เซอร์จริง (ภาพ 09c B1–B8 · ใบ ledger/trips-briefs/L1.3.md §1 + "มติผู้คุมรอบ 4" Q1–Q8) — ชุดเบราว์เซอร์ (แบบ qc-trips-l1.2b)
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนมีโค้ด) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// กลุ่ม: F ฟิกซ์เจอร์ (ร้านชั่วคราว + รอบจริงผ่าน createDeparture) · B เซิร์ฟเวอร์จริง (--base) · E ปิดท้าย · ภาพจริงทุกฉาก (--shots <dir> · 360/1024/1440 · ไทย + อังกฤษ)
// ไม่มี --base ⇒ ข้อ B ข้ามทั้งหมด (ไม่สร้างฟิกซ์เจอร์) · --fixture-only = สร้าง/ตรวจ/ลบฟิกซ์เจอร์อย่างเดียว (ไม่เปิดเบราว์เซอร์)
// 🔴 ร้านชั่วคราว slug `trips-l13b-*` ลบใน finally + กวาดค้างตอนเริ่ม · ไม่แตะร้าน/เรือ seed (MV-AE ของ seed) · ไม่ยิงเครือข่ายออก (นอกจาก --base 127.0.0.1)
// 🔴 ค่าที่คาดของราคาเคบินบนจอ (B7) มาจากแกนจริง (loadPricingInput + cabinTypeId + resolveTripPrice) — ไม่คิดสูตรเอง · วันที่อิงวันนี้ตามเวลาไทย
// LEAN: ไม่มีข้อตรวจขอบเขตไฟล์/งบบรรทัด
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.3b.mts --base http://127.0.0.1:<port> [--shots <dir>] [--ids B-1,B-2]
//
// ═══════════════ สัญญา data-testid (SN-T) — ผู้สร้างทำตาม · ข้อความไทย/อังกฤษตามสเปก 09c §3 §4 ═══════════════
// ตัวแก้สินค้า (/trips/products?p=<id>) · เฉพาะ LIVEABOARD:
//   trips-editor-tab-vessel (แท็บแรกสุด · "เรือและเคบิน" / "Vessel & cabins") · trips-lvb (ราก · data-linked="1|0") · trips-lvb-notonsale (ป้าย "ยังเปิดขายไม่ได้ · รอระบบจองเตียง")
//   ตัวเลือกเรือ: trips-lvb-vessel-choice [data-vessel=<id>] (เรือ ACTIVE ของหน่วยเท่านั้น) · trips-lvb-vessel-link (ปุ่มผูกกับเรือที่เลือก) · trips-lvb-vessel-change · trips-lvb-vessel-unlink
//   ผูกแล้ว: trips-lvb-vessel-current [data-vessel] · trips-lvb-plan-current / trips-lvb-plan-next [data-version] · trips-lvb-warning [data-code] · trips-lvb-error [data-code] (ถูกปฏิเสธ · มีจำนวนทริป)
//   trips-lvb-draftonly ("ผูกได้เฉพาะสินค้าที่ยังเป็นฉบับร่าง") · trips-product-publish (เดิม) ต้องปิด/ซ่อนเมื่อผูกเรือ
//   ราคาเคบิน: trips-lvb-prices [data-currency] · trips-lvb-price-row [data-type=<cabinTypeId>] · trips-lvb-price-cell [data-type][data-pax=<paxTypeId>|ALL][data-state=set|inherit|none] (แก้ได้ ⇒ มี <input>)
//     trips-lvb-price-save (บันทึกช่องที่แก้) · trips-lvb-gaps [data-n = จำนวนประเภทเคบินที่มีช่องโหว่] · trips-lvb-price-apply · trips-lvb-apply-result [data-created][data-skipped]
//     trips-lvb-apply-hidden (Q7: ซ่อนปุ่มเมื่อสกุลสินค้า ≠ สกุลราคาประเภท + บรรทัดอธิบาย) · trips-lvb-fxmissing · trips-lvb-season [data-season=base|<seasonId>]
//   รายการเสริม (กล่องเดิม): trips-extra-basis (select) · trips-extra-mandatory (checkbox) — Q8: ติ๊ก "บังคับ" บน LIVEABOARD ⇒ ไม่มีตัวเลือก PER_BOAT_NIGHT
// รอบ (/trips/departures):
//   กล่องเพิ่มรอบ (trips-dep-create-dialog เดิม): trips-dep-create-product (select) · trips-dep-create-date (input date) · trips-dep-create-time (input time) · trips-dep-create-capacity (ล็อกเมื่อสินค้าผูกเรือ · "ตามผังเรือ")
//     trips-dep-create-plan [data-version][data-sellable] · trips-dep-create-noplan (วันไม่มีผัง ⇒ ข้อความ NO_DECKPLAN · ปุ่มส่งปิด) · trips-dep-create-boat (เรือล็อก "มาจากสินค้า") · trips-dep-create-submit
//     ล้มจากบริการ ⇒ [role="alert"] ในกล่อง (ข้อความตามรหัส §4)
//   กฎซ้ำ (trips-schedule-dialog เดิม): trips-schedule-materialize-<id> (เดิม) ⇒ trips-materialize-result [data-created][data-skipped] · trips-materialize-plan [data-version][data-n] · trips-materialize-skip [data-reason][data-n]
//   แผงรอบ (?view=trips&dep=<id> · trips-dep-panel เดิม): trips-dep-notonsale · trips-dep-plan [data-version][data-sellable][data-blocked] · trips-dep-capacity (เดิม · ปิด) + trips-dep-capacity-why
//     trips-dep-pricefrom [data-type] (ราคา "จาก" ต่อประเภท) · trips-dep-book (เดิม · ต้องไม่กดได้บนรอบเตียง)
//   ราคาเคบินของรอบ (B7): trips-dep-cabinprices [data-currency] · trips-dep-cabinprice-row [data-type] · trips-dep-cabinprice-cell [data-type][data-pax][data-source=RETAIL|SEASON|DEPARTURE|MISSING][data-minor]
//     trips-dep-cabinprice-fx (ไม่มีอัตรา) · Q5: trips-dep-price (เดิม) บนรอบผูกเรือเปิด trips-dep-cabinprice-dialog (ไม่ใช่ trips-price-dialog เดิม):
//     trips-dep-cabinprice-cabin (select · ต้องเลือกก่อนส่ง) · trips-dep-cabinprice-pax (select) · trips-dep-cabinprice-amount · trips-dep-cabinprice-save
// มือถือ 360 (Q1): ดู + แก้ราคาเคบิน + ใช้ราคาประเภท + ราคาเฉพาะรอบ ได้ · ผูกเรือ/สร้างรอบ/กฎซ้ำ/ค่าบังคับ ดูอย่างเดียว (ปุ่มไม่มีหรือปิด) · ไม่ล้นแนวนอนที่ 360 และ 1440
// OC-1 (เหมือนชุด svc): ผู้ดูอย่างเดียว (trips.product.view + trips.departure.view) — ตรวจเฉพาะ "ไม่มีปุ่มแก้" · มี/ไม่มีตัวเลขราคารอผู้คุม
import { existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-l1.3b";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Pg = any;
const cks: { id: string; ok: boolean; skip?: boolean }[] = [];
class AssertFail extends Error {}
class SkipErr extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown) => { try { return String(JSON.stringify(v)).slice(0, 400); } catch { return String(v); } };
const ok = (c: unknown, why: string) => { if (!c) throw new AssertFail(why); };
const eq = (a: unknown, b: unknown, what: string) => { if (!isDeepStrictEqual(a, b)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(b)}`); };
const R = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const A = (v: unknown): Rec[] => (Array.isArray(v) ? (v as Rec[]) : []);
const hex = (n = 4) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `l13bqc${p}${hex(5)}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ONLY_IDS = (() => { const i = process.argv.indexOf("--ids"); return i > 0 ? String(process.argv[i + 1] ?? "").split(",").filter(Boolean) : []; })();
const st = async (id: string, name: string, fn: () => unknown) => {
  if (ONLY_IDS.length && !ONLY_IDS.includes(id)) { cks.push({ id, ok: true, skip: true }); return; }
  try { await fn(); cks.push({ id, ok: true }); console.log(`  ✅ [${id}] ${name}`); }
  catch (e) {
    if (e instanceof SkipErr) { cks.push({ id, ok: true, skip: true }); console.log(`  ⏭️  [${id}] ${name} — ข้าม: ${e.message}`); return; }
    cks.push({ id, ok: false }); console.log(`  ❌ [${id}] ${name} — ${e instanceof AssertFail ? e.message : `throw: ${errMsg(e)} ${e instanceof Error ? String(e.stack).split("\n").slice(1, 3).join(" | ") : ""}`}`);
  }
};
const argOf = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? String(process.argv[i + 1] ?? "") : ""; };
const BASE = argOf("--base").replace(/\/$/, "");
if (BASE && !/^http:\/\/127\.0\.0\.1:\d+$/.test(BASE)) { console.error(`🔴 ${LABEL}: --base ต้องเป็น http://127.0.0.1:<port>`); process.exit(2); }
const SHOTS = argOf("--shots");
const FIXTURE_ONLY = process.argv.includes("--fixture-only");
const sha256hex = (s: string) => createHash("sha256").update(s).digest("hex");
const todayBkk = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const TODAY = todayBkk();
const addD = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
// ข้อความตามสเปก 09c §3 §4 (แก่นที่ต้องปรากฏ)
const MSG = {
  tabTh: "เรือและเคบิน", tabEn: "Vessel & cabins", notOnSaleTh: "ยังเปิดขายไม่ได้ · รอระบบจองเตียง", notOnSaleEn: "Not on sale yet · waiting for berth booking",
  draftOnly: "ผูกได้เฉพาะสินค้าที่ยังเป็นฉบับร่าง", noPrice: "ไม่มีราคา", noPlanTh: "ยังไม่มีผังเรือที่ใช้ได้ในวันเดินทางนี้", noPlanEn: "No deck plan applies on this date",
  archived: "เรือลำนี้ถูกเก็บแล้ว", noResource: "ยังไม่ได้ผูกกับรายการ เรือ/รถ/ไกด์", clash: "ติดทริปอื่นในช่วงเวลานี้", hasDeps: "สินค้านี้มีทริปที่ยังไม่ถึง",
  berthMode: "ความจุของทริปนี้มาจากผังเรือ", fxEur: "ยังไม่มีอัตราแลกเปลี่ยน EUR", capFromPlan: "ตามผังเรือ", fromProduct: "มาจากสินค้า",
};

let BR: Pg = null;
let exit = 1;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 6 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await pool.query<T>(sql, p)).rows;
const n1 = async (sql: string, p: unknown[] = []) => Number(R((await q(sql, p))[0]).n ?? -1);
const SLUG = "trips-l13b-", EMAIL = "trips-l13b-";
const tenantIds: string[] = [];
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string) => { if (!colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [t])); return colCache.get(t) ?? []; };
const conDef = async (table: string, name: string): Promise<string | null> => (await q<{ def: string }>(`SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace WHERE n.nspname = current_schema() AND t.relname = $1 AND c.conname = $2`, [table, name]))[0]?.def ?? null;
async function ins(c: pg.Pool | pg.ClientBase, table: string, vals: Rec): Promise<string> {
  const c0 = await cols(table); if (!c0.length) throw new AssertFail(`ไม่มีตาราง ${table}`);
  const v: Rec = { ...vals };
  for (const col of c0) {
    if (col.column_name in v || col.is_nullable === "YES" || col.column_default !== null) continue;
    const t = col.data_type;
    if (col.column_name === "id") { v.id = rid("id"); continue; }
    if (t === "text" || t.startsWith("character")) { const d = await conDef(table, `${table}_${col.column_name}_check`); v[col.column_name] = (d && [...d.matchAll(/'((?:[^']|'')*)'::/g)].map((m) => m[1])[0]) || `qc${hex(3)}`; continue; }
    v[col.column_name] = ["integer", "bigint", "numeric", "double precision", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? {} : t.startsWith("timestamp") ? new Date() : t === "date" ? TODAY : t === "ARRAY" ? [] : null;
  }
  const ty = new Map(c0.map((x) => [x.column_name, x.data_type] as [string, string])); const k = Object.keys(v);
  await c.query(`INSERT INTO "${table}" (${k.map((x) => `"${x}"`).join(",")}) VALUES (${k.map((_, i) => `$${i + 1}`).join(",")})`,
    k.map((x) => { const y = v[x]; const t = ty.get(x) ?? ""; if (/json/.test(t) && y !== null && typeof y !== "string") return JSON.stringify(y); return y !== null && typeof y === "object" && !(y instanceof Date) && !Array.isArray(y) ? JSON.stringify(y) : y; }));
  return String(v.id ?? "");
}
async function cleanup() {
  const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
  const tids = [...new Set([...tenantIds, ...stale])];
  if (tids.length) {
    const c = await pool.connect();
    try {
      await c.query("BEGIN"); await c.query("SET LOCAL shark.ledger_purge = 'on'"); await c.query("SET LOCAL lock_timeout = '20s'");
      for (const t of ["TripUnit", "TripResourceUse", "TripDeparture", "VesselBerth", "VesselCabin", "VesselDeck", "VesselDeckPlanVersion", "VesselCabinProfile", "VesselCabinType", "Vessel"]) await c.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]);
      await c.query("COMMIT");
    } catch (e) { await c.query("ROLLBACK").catch(() => undefined); console.log(`  ⚠️ ล้างผัง: ${errMsg(e)}`); } finally { c.release(); }
    const tables = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
    let pending = tables;
    for (let i = 0; i < 14 && pending.length; i++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
    if (pending.length) console.log(`  ⚠️ ลบไม่หมด ${pending.join(", ")}`);
    await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]).catch((e: unknown) => console.log(`  ⚠️ ลบร้าน: ${errMsg(e)}`));
  }
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Session", "Membership"]) await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]).catch(() => undefined); await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]).catch(() => undefined); }
  tenantIds.length = 0;
}

try {
  await cleanup();
  const TR = R(await import("@/lib/modules/trips")), PC = R(await import("@/lib/modules/trips/pricing-core")), PG = R(await import("@/lib/modules/trips/pricing")), SET = R(await import("@/lib/core/settings"));
  const tcall = async (name: string, ...a: unknown[]): Promise<Rec> => { const f = TR[name]; if (typeof f !== "function") throw new AssertFail(`facade trips ไม่มี ${name}`); try { return R(await (f as AnyFn)(...a)); } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const okR = (r: Rec, what: string) => { if (r.ok !== true) throw new AssertFail(`${what}: ${fmt(r)}`); return r; };
  const until = async <T,>(fn: () => Promise<T>, pred: (v: T) => boolean, what: string, ms = 20_000): Promise<T> => { const t0 = Date.now(); let v = await fn(); while (!pred(v) && Date.now() - t0 < ms) { await sleep(300); v = await fn(); } if (!pred(v)) throw new AssertFail(`${what}: ${fmt(v)}`); return v; };

  // ═══════════════ F ฟิกซ์เจอร์ ═══════════════
  type Ves = { id: string; code: string; resourceId: string | null };
  type Plan = { versionId: string; version: number; cabins: number; berths: number; sellable: number };
  type Prod = { id: string; opt: string; pt: Record<string, string>; currency: string };
  type World = {
    tA: string; uA: string; slug: string; U: Record<string, string>; season: string; ty: Record<string, string>;
    AE: Ves; LQ: Ves; SS: Ves; NR: Ves; BIG: Ves; SM: Ves; aeCur: Plan; aeNext: Plan; big: Plan; smV1: Plan; smV2: Plan;
    PL1: Prod; PNEW: Prod; PUSD: Prod; PEUR: Prod; PUNL: Prod; PACT: Prod; PNR: Prod; PARCH: Prod; PBIG: Prod; PSCH: Prod; PSM2: Prod; PTOUR: Prod;
    dep: Record<string, string>; sched: string; pr: Record<string, string>;
  };
  let W: World | null = null; let worldErr = "";
  const AE_CUR = addD(TODAY, -40), AE_NEXT = addD(TODAY, 140), SM_V1 = addD(TODAY, 5), SM_V2 = addD(TODAY, 30);
  const D = { d7: addD(TODAY, 7), d21: addD(TODAY, 21), dX: addD(TODAY, 35), dEur: addD(TODAY, 60), d150: addD(TODAY, 150), big: addD(TODAY, 12), tour: addD(TODAY, 9), smClash: addD(TODAY, 26), nr: addD(TODAY, 15) };
  const SCHED_DATES = [addD(TODAY, 2), addD(TODAY, 12), addD(TODAY, 19), D.smClash, addD(TODAY, 33), addD(TODAY, 40)]; // +2 ไม่มีผัง · +26 ชนรอบสินค้าอื่นบนเรือเดียวกัน
  const buildWorld = async (): Promise<World> => {
    const tA = rid("tA"), uA = rid("uA"), slug = `${SLUG}${STAMP}`;
    await ins(pool, "Tenant", { id: tA, name: "อันดามันไดฟ์ (QC L1.3b)", slug, updatedAt: new Date() }); tenantIds.push(tA);
    await ins(pool, "BusinessUnit", { id: uA, tenantId: tA, type: "TRIPS", name: "ทริปดำน้ำ", slug: `${SLUG}u-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    const U: Record<string, string> = {};
    const mkUser = async (tag: string, role: string, perms: Rec) => { const id = rid(`u${tag}`); await ins(pool, "User", { id, email: `${EMAIL}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() }); await ins(pool, "Membership", { id: rid("mb"), userId: id, tenantId: tA, role, unitAccess: JSON.stringify(role === "OWNER" ? ["*"] : [uA]), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() }); U[tag] = id; };
    await mkUser("own", "OWNER", {}); await mkUser("view", "STAFF", { "trips.product.view": true, "trips.departure.view": true });
    const setS = SET.setSettings as AnyFn;
    const sr = R(await setS({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U.own }, { tenantId: tA }, [
      { key: "trips.general.currencies", scope: "UNIT", scopeId: uA, value: ["THB", "USD", "EUR"] }, { key: "trips.fx.rates", scope: "UNIT", scopeId: uA, value: [{ currency: "USD", rateMicros: 35_500_000 }] },
      { key: "trips.sell.departureHorizonDays", scope: "UNIT", scopeId: uA, value: 365 }, { key: "trips.tax.vatRegistered", scope: "UNIT", scopeId: uA, value: { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 } }], { ackLegalWarn: true }));
    if (sr.ok !== true) throw new Error(`setSettings: ${fmt(sr)}`);
    const mkVessel = async (code: string, th: string, en: string, o: { resource?: boolean; status?: string } = {}): Promise<Ves> => {
      const resourceId = o.resource === false ? null : await ins(pool, "TripResource", { id: rid("res"), tenantId: tA, unitId: uA, kind: "BOAT", name: th, active: true, updatedAt: new Date() });
      const id = rid("ves"); await ins(pool, "Vessel", { id, tenantId: tA, unitId: uA, code, name: { th, en }, status: o.status ?? "ACTIVE", maxGuests: 70, photoFileIds: [], resourceId, updatedAt: new Date() }); return { id, code, resourceId };
    };
    const ty: Record<string, string> = {};
    const mkType = async (code: string, th: string, vesselId: string | null, base: number | null) => { const id = rid("ty"); await ins(pool, "VesselCabinType", { id, tenantId: tA, unitId: uA, vesselId, code, name: { th, en: th }, basePriceMinor: base, currency: base === null ? null : "THB", photoFileIds: [], sortOrder: Object.keys(ty).length, status: "ACTIVE", updatedAt: new Date() }); ty[code] = id; return id; };
    const mkPlan = async (v: Ves, version: number, specs: { code: string; type: string; berths: number; unsell?: number }[], eff: string | null): Promise<Plan> => {
      const c = await pool.connect();
      try {
        await c.query("BEGIN");
        const ver = rid("ver"); await ins(c, "VesselDeckPlanVersion", { id: ver, tenantId: tA, unitId: uA, vesselId: v.id, version, status: "DRAFT", updatedAt: new Date() });
        const deck = rid("dk"); await ins(c, "VesselDeck", { id: deck, tenantId: tA, unitId: uA, versionId: ver, name: { th: "ดาดฟ้าหลัก", en: "Main deck" }, sortOrder: 1, canvas: { mode: "GRID", cols: 40, rows: 8 }, areas: [], updatedAt: new Date() });
        let berths = 0, sellable = 0;
        for (const [i, s] of specs.entries()) {
          const ck = rid("ck"), cid = rid("cb");
          await ins(c, "VesselCabinProfile", { id: rid("pf"), tenantId: tA, unitId: uA, vesselId: v.id, cabinKey: ck, photoFileIds: [], features: {}, ensuite: true, updatedAt: new Date() });
          await ins(c, "VesselCabin", { id: cid, tenantId: tA, unitId: uA, versionId: ver, vesselId: v.id, deckId: deck, cabinKey: ck, code: s.code, cabinTypeId: s.type, bedType: "BUNK", sellPerBerth: true, layout: { x: (i * 2) % 40, y: Math.floor((i * 2) / 40), w: 2, h: 1 }, sortOrder: i, updatedAt: new Date() });
          for (let b = 0; b < s.berths; b++) { const sell = b >= (s.unsell ?? 0); await ins(c, "VesselBerth", { id: rid("bt"), tenantId: tA, unitId: uA, versionId: ver, cabinId: cid, berthKey: rid("bk"), code: String(b + 1), sortOrder: b, sortKey: `001|${String(i).padStart(4, "0")}|${String(b).padStart(2, "0")}`, bedKind: b % 2 ? "BUNK_UPPER" : "BUNK_LOWER", sellable: sell, updatedAt: new Date() }); berths++; if (sell) sellable++; }
        }
        if (eff) await c.query(`UPDATE "VesselDeckPlanVersion" SET status = 'PUBLISHED', "publishedAt" = now(), "effectiveFrom" = $2::date, "berthCount" = $3, "sellableBerthCount" = $4 WHERE id = $1`, [ver, eff, berths, sellable]);
        await c.query("COMMIT"); return { versionId: ver, version, cabins: specs.length, berths, sellable };
      } catch (e) { await c.query("ROLLBACK").catch(() => undefined); throw e; } finally { c.release(); }
    };
    const AE = await mkVessel(`AE${hex(1).toUpperCase()}`, "MV อันดามัน เอ็กซ์พลอเรอร์", "MV Andaman Explorer"), LQ = await mkVessel(`LQ${hex(1).toUpperCase()}`, "MV ลันตา ควีน", "MV Lanta Queen", { resource: false });
    const SS = await mkVessel(`SS${hex(1).toUpperCase()}`, "MV ซีสตาร์", "MV Sea Star", { status: "ARCHIVED" }), NR = await mkVessel(`NR${hex(1).toUpperCase()}`, "MV ไม่ผูกเรือ", "MV No Boat", { resource: false });
    const BIG = await mkVessel(`GR${hex(1).toUpperCase()}`, "MV ซิมิลัน แกรนด์", "MV Similan Grand"), SM = await mkVessel(`TS${hex(1).toUpperCase()}`, "MV ทะเลใต้", "MV Southern Sea");
    await mkType("MST", "มาสเตอร์", AE.id, 3_890_000); await mkType("DLX", "ดีลักซ์", null, 3_290_000); await mkType("STD", "สแตนดาร์ด", null, 2_790_000);
    const aeSpec = (extra: number) => [{ code: "M1", type: ty.MST ?? "", berths: 2 }, { code: "M2", type: ty.MST ?? "", berths: 2 }, ...["D1", "D2", "D3", "D4"].map((code) => ({ code, type: ty.DLX ?? "", berths: 2 })), ...Array.from({ length: 4 + extra }, (_, i) => ({ code: `S${i + 1}`, type: ty.STD ?? "", berths: 2, unsell: i === 3 ? 1 : 0 }))];
    const aeCur = await mkPlan(AE, 2, aeSpec(0), AE_CUR), aeNext = await mkPlan(AE, 3, aeSpec(2), AE_NEXT);
    await mkPlan(NR, 1, [{ code: "S1", type: ty.STD ?? "", berths: 2 }], AE_CUR); await mkPlan(SS, 1, [{ code: "S1", type: ty.STD ?? "", berths: 2 }], AE_CUR);
    const bigTypes: string[] = []; for (let i = 0; i < 6; i++) bigTypes.push(await mkType(`G${i}`, `ประเภท G${i}`, BIG.id, 2_000_000 + i * 100_000));
    const big = await mkPlan(BIG, 1, Array.from({ length: 30 }, (_, i) => ({ code: `C${i + 1}`, type: bigTypes[i % 6] ?? "", berths: i < 2 ? 3 : 2, unsell: i < 2 ? 1 : 0 })), AE_CUR);
    const smV1 = await mkPlan(SM, 1, [{ code: "S1", type: ty.STD ?? "", berths: 2 }, { code: "S2", type: ty.STD ?? "", berths: 2 }], SM_V1);
    const smV2 = await mkPlan(SM, 2, [{ code: "S1", type: ty.STD ?? "", berths: 2 }, { code: "S2", type: ty.STD ?? "", berths: 2 }, { code: "S3", type: ty.STD ?? "", berths: 2 }], SM_V2);
    const mkProd = async (th: string, en: string, o: { vesselId?: string | null; currency?: string; status?: string; type?: string } = {}): Promise<Prod> => {
      const id = rid("prd"), opt = rid("opt"), currency = o.currency ?? "THB";
      await ins(pool, "TripProduct", { id, tenantId: tA, unitId: uA, slug: `l13b-${hex(5)}`, productType: o.type ?? "LIVEABOARD", sourceKind: "OWN", status: o.status ?? "DRAFT", title: JSON.stringify({ th, en }), body: "{}", currency, deepDive: false, crossBorder: false, vesselId: o.vesselId ?? null, updatedAt: new Date() });
      await ins(pool, "TripOption", { id: opt, tenantId: tA, unitId: uA, productId: id, name: JSON.stringify({ th: o.type === "TOUR" ? "เรือรวม" : "ห้องพักบนเรือ", en: "Join" }), durationMin: o.type === "TOUR" ? 480 : null, nights: o.type === "TOUR" ? 0 : 3, sortOrder: 1, active: true, updatedAt: new Date() });
      const pt: Record<string, string> = {};
      for (const [i, [code, lth, len]] of ([["DIVER", "นักดำน้ำ", "Diver"], ["NONDIVER", "ไม่ดำน้ำ", "Non-diver"]] as const).entries()) { const x = rid("pt"); await ins(pool, "TripPaxType", { id: x, tenantId: tA, unitId: uA, productId: id, code, label: JSON.stringify({ th: lth, en: len }), countsCapacity: true, active: true, sortOrder: i, updatedAt: new Date() }); pt[code] = x; }
      return { id, opt, pt, currency };
    };
    const PL1 = await mkProd("สิมิลัน 4 วัน 3 คืน", "Similan 4D3N", { vesselId: AE.id }), PNEW = await mkProd("สิมิลัน (ยังไม่ตั้งราคา)", "Similan (no prices)", { vesselId: AE.id });
    const PUSD = await mkProd("Similan & Richelieu 5D4N", "Similan & Richelieu 5D4N", { vesselId: AE.id, currency: "USD" }), PEUR = await mkProd("Similan Euro", "Similan Euro", { vesselId: AE.id, currency: "EUR" });
    const PUNL = await mkProd("ลันตา–ห้วยเหลือ 3 วัน 2 คืน", "Lanta 3D2N"), PACT = await mkProd("ทริปที่เผยแพร่แล้ว", "Published trip", { status: "ACTIVE" });
    const PNR = await mkProd("ทริปเรือไม่ผูก", "No-boat trip", { vesselId: NR.id }), PARCH = await mkProd("ทริปเรือเก็บแล้ว", "Archived-vessel trip", { vesselId: SS.id });
    const PBIG = await mkProd("ซิมิลัน แกรนด์ 4 วัน", "Similan Grand 4D", { vesselId: BIG.id }), PSCH = await mkProd("ทะเลใต้ 4 วัน", "Southern Sea 4D", { vesselId: SM.id }), PSM2 = await mkProd("ทะเลใต้ เช่าเหมา", "Southern Sea charter", { vesselId: SM.id });
    const PTOUR = await mkProd("เกาะไผ่ เดย์ทริป", "Phi Phi day trip", { type: "TOUR" });
    const season = await ins(pool, "TripSeason", { id: rid("sea"), tenantId: tA, unitId: uA, name: "ไฮซีซั่น", dateStart: addD(TODAY, 18), dateEnd: addD(TODAY, 24), priority: 0, status: "ACTIVE", updatedAt: new Date() });
    const OA = { tenantId: tA, actorUserId: U.own };
    const create = async (p: Prod, date: string, o: { capacity?: number } = {}) => String(okR(await tcall("createDeparture", OA, { unitId: uA, productId: p.id, optionId: p.opt, localDate: date, departTimeMin: 480, ...(o.capacity ? { capacity: o.capacity } : {}) }, { now: new Date() }), `createDeparture ${date}`).id);
    const dep: Record<string, string> = {};
    dep.d7 = await create(PL1, D.d7); dep.d21 = await create(PL1, D.d21); dep.dX = await create(PL1, D.dX); dep.d150 = await create(PL1, D.d150); dep.eur = await create(PEUR, D.dEur);
    dep.big = await create(PBIG, D.big); dep.smClash = await create(PSM2, D.smClash); dep.tour = await create(PTOUR, D.tour, { capacity: 20 });
    const pr: Record<string, string> = {};
    const price = async (p: Prod, cabin: string, amount: number, o: { pax?: string; season?: string; dep?: string; currency?: string } = {}) => { const id = rid("pr"); await ins(pool, "TripPrice", { id, tenantId: tA, unitId: uA, productId: p.id, optionId: null, paxTypeId: o.pax ?? null, cabinTypeId: cabin, seasonId: o.season ?? null, departureId: o.dep ?? null, currency: o.currency ?? p.currency, amountMinor: amount, weekdayMask: null, priority: 0, updatedAt: new Date() }); return id; };
    // ราคาสิมิลันตามภาพ 09c §1
    pr.mst = await price(PL1, ty.MST ?? "", 3_890_000); pr.dlx = await price(PL1, ty.DLX ?? "", 3_290_000); pr.dlxNd = await price(PL1, ty.DLX ?? "", 2_890_000, { pax: PL1.pt.NONDIVER });
    pr.stdDv = await price(PL1, ty.STD ?? "", 2_790_000, { pax: PL1.pt.DIVER }); pr.stdNd = await price(PL1, ty.STD ?? "", 2_390_000, { pax: PL1.pt.NONDIVER });
    pr.mstSea = await price(PL1, ty.MST ?? "", 4_290_000, { season }); pr.dlxSea = await price(PL1, ty.DLX ?? "", 3_590_000, { season }); pr.stdDep = await price(PL1, ty.STD ?? "", 2_990_000, { pax: PL1.pt.DIVER, dep: dep.d21 });
    pr.usdMst = await price(PUSD, ty.MST ?? "", 110_000); pr.eurMst = await price(PEUR, ty.MST ?? "", 100_000);
    for (const [i, t] of bigTypes.entries()) await price(PBIG, t, 2_000_000 + i * 100_000);
    const sched = String(okR(await tcall("createSchedule", OA, { unitId: uA, productId: PSCH.id, optionId: PSCH.opt, rule: { kind: "DATES", dates: SCHED_DATES }, exceptions: [], departTimeMin: 480, capacity: smV1.sellable, dateFrom: SCHED_DATES[0], dateTo: SCHED_DATES[SCHED_DATES.length - 1] }, { now: new Date() }), "createSchedule").id);
    return { tA, uA, slug: `${SLUG}u-${STAMP}`, U, season, ty, AE, LQ, SS, NR, BIG, SM, aeCur, aeNext, big, smV1, smV2, PL1, PNEW, PUSD, PEUR, PUNL, PACT, PNR, PARCH, PBIG, PSCH, PSM2, PTOUR, dep, sched, pr };
  };
  const world = (): World => { if (!W) throw new AssertFail(`ฟิกซ์เจอร์ไม่สำเร็จ: ${worldErr || "ยังไม่สร้าง"}`); return W; };
  const needB = () => { if (!BASE) throw new SkipErr("ไม่มี --base"); return world(); };

  // ── oracle ราคาเคบินจากแกนจริง (แบบชุด svc) ──
  const coreCell = async (w: World, p: Prod, depId: string, cabin: string, pax: string, inject = false): Promise<{ minor: number | null; source: string }> => {
    const r = R(await (PG.loadPricingInput as AnyFn)({ tenantId: w.tA, unitId: w.uA, channel: "COUNTER", actor: { kind: "STAFF", userId: w.U.own }, now: new Date(), locale: "th" }, { productKind: "TRIP", unitId: w.uA, productId: p.id, slotId: depId, pax: [{ paxTypeId: pax, qty: 1 }] }));
    okR(r, "loadPricingInput"); const inp: Rec = { ...R(r.value), cabinTypeId: cabin };
    if (inject) { const pol = R(inp.policy); inp.policy = { ...pol, "trips.fx.rates": [...A(pol["trips.fx.rates"]), { currency: p.currency, rateMicros: 40_000_000 }] }; }
    const v = R((PC.resolveTripPrice as AnyFn)(inp));
    if (v.ok !== true) { if (R(v.details).reason === "PRICE_MISSING") return { minor: null, source: "MISSING" }; throw new AssertFail(`resolveTripPrice: ${fmt(v)}`); }
    const code = Object.entries(p.pt).find(([, id]) => id === pax)?.[0] ?? "?"; const it = A(R(v.value).items).find((x) => x.itemRef === `seat:${code}`);
    return { minor: Number(R(it).unitMinor), source: String(R(it).priceSource) };
  };

  console.log("\n── F: ฟิกซ์เจอร์ ──");
  if (BASE || FIXTURE_ONLY) {
    try { W = await buildWorld(); } catch (e) { worldErr = errMsg(e); }
  }
  await st("F-1", "ฟิกซ์เจอร์: ร้าน/หน่วย/ผู้ใช้ 2 · เรือ 6 (AE ผัง v2 ใช้อยู่ 10 เคบิน 20 เตียง ขายได้ 19 + v3 รอเริ่ม 12 เคบิน · LQ ไม่ผูกทรัพยากร ไม่มีผัง · SS เก็บแล้ว · เรือใหญ่ 30 เคบิน 62 เตียง ขายได้ 60) · สินค้า 12 · รอบจริง 8 (createDeparture) · กฎซ้ำ 1", async () => {
    if (!BASE && !FIXTURE_ONLY) throw new SkipErr("ไม่มี --base");
    const w = world();
    eq([w.aeCur.cabins, w.aeCur.berths, w.aeCur.sellable, w.aeNext.cabins, w.aeNext.berths, w.big.cabins, w.big.berths, w.big.sellable], [10, 20, 19, 12, 24, 30, 62, 60], "ผัง");
    const d = R((await q(`SELECT count(*)::int n, count(*) FILTER (WHERE "deckPlanVersionId" IS NOT NULL)::int b FROM "TripDeparture" WHERE "tenantId" = $1`, [w.tA]))[0]); eq([d.n, d.b], [8, 7], "รอบ (เตียง 7 · ทัวร์ 1)");
    eq(await n1(`SELECT count(*)::int n FROM "TripDeparture" WHERE id = $1 AND "deckPlanVersionId" = $2 AND capacity = 19`, [w.dep.d7, w.aeCur.versionId]), 1, "รอบ D7 ชี้ v2 · capacity 19");
    eq(await n1(`SELECT count(*)::int n FROM "TripDeparture" WHERE id = $1 AND "deckPlanVersionId" = $2`, [w.dep.d150, w.aeNext.versionId]), 1, "รอบ +150 ชี้ v3");
    eq(await n1(`SELECT count(*)::int n FROM "TripUnit" WHERE "departureId" = $1 AND status = 'BLOCKED'`, [w.dep.big]), 2, "เรือใหญ่ปิด 2");
  });
  await st("F-2", "oracle ราคาเคบิน = แกนจริง: รอบ +7 MST นักดำน้ำ 3,890,000 RETAIL · รอบ +21 (ฤดู) MST 4,290,000 SEASON · STD นักดำน้ำ 2,990,000 DEPARTURE · DLX ไม่ดำน้ำ (ฤดูมีแถวทุกคน) 3,590,000 SEASON", async () => {
    if (!BASE && !FIXTURE_ONLY) throw new SkipErr("ไม่มี --base");
    const w = world(); const P = w.PL1;
    eq([await coreCell(w, P, w.dep.d7 ?? "", w.ty.MST ?? "", P.pt.DIVER ?? ""), await coreCell(w, P, w.dep.d21 ?? "", w.ty.MST ?? "", P.pt.DIVER ?? ""), await coreCell(w, P, w.dep.d21 ?? "", w.ty.STD ?? "", P.pt.DIVER ?? ""), await coreCell(w, P, w.dep.d21 ?? "", w.ty.DLX ?? "", P.pt.NONDIVER ?? "")],
      [{ minor: 3_890_000, source: "RETAIL" }, { minor: 4_290_000, source: "SEASON" }, { minor: 2_990_000, source: "DEPARTURE" }, { minor: 3_590_000, source: "SEASON" }], "ช่อง");
  });
  if (FIXTURE_ONLY) { console.log("  ℹ️ --fixture-only: ไม่เปิดเบราว์เซอร์"); }

  // ═══════════════ เบราว์เซอร์ ═══════════════
  const sess = async (k: string, loc = "th") => {
    const w = world(); const token = `l13bqc${randomBytes(24).toString("base64url")}`;
    await ins(pool, "Session", { id: rid("se"), userId: w.U[k], tokenHash: sha256hex(token), userAgent: "l13bqc", idleExpiresAt: new Date(Date.now() + 2 * 3_600_000), expiresAt: new Date(Date.now() + 2 * 3_600_000) });
    return `shark_session=${token}; shark_tenant=${w.tA}; LOCALE=${loc}`;
  };
  const exe = (() => { const d = join(process.env.HOME ?? "/root", ".cache/ms-playwright"); try { return readdirSync(d).filter((x) => x.startsWith("chromium-")).map((x) => join(d, x, "chrome-linux/chrome")).find((p) => existsSync(p)) ?? "/usr/bin/chromium-browser"; } catch { return "/usr/bin/chromium-browser"; } })();
  const browser = async () => (BR ??= await (createRequire(import.meta.url)("/tmp/pef/node_modules/playwright-core") as { chromium: { launch(o: object): Promise<unknown> } }).chromium.launch({ executablePath: exe, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] }));
  const page = async (o: { w?: number; cookie: string }): Promise<Pg> => {
    const b: Pg = await browser(); const c = await b.newContext({ viewport: { width: o.w ?? 1440, height: 1000 }, deviceScaleFactor: 1 });
    await c.addCookies(o.cookie.split("; ").map((kv: string) => { const [name, ...v] = kv.split("="); return { name, value: v.join("="), domain: "127.0.0.1", path: "/" }; }));
    const p = await c.newPage(); p.setDefaultTimeout(45_000); return p;
  };
  const tid = (k: string) => `[data-testid="${k}"]`;
  const txt = async (p: Pg, sel: string) => String(await p.locator(sel).first().innerText()).replace(/\s+/g, " ");
  const count = async (p: Pg, sel: string) => Number(await p.locator(sel).count());
  const attr = async (p: Pg, sel: string, a: string) => (await p.locator(sel).first().getAttribute(a)) as string | null;
  const overflowOf = async (p: Pg) => p.evaluate(() => { const W = document.documentElement.clientWidth; return [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > W + 1 && getComputedStyle(e).position !== "fixed" && !e.closest("[class*='overflow-x-auto'],[class*='overflow-auto']"); }).length; });
  /** ปุ่ม/ช่อง "ทำไม่ได้" = ไม่มี หรือ มองไม่เห็น หรือ disabled/aria-disabled */
  const inert = async (p: Pg, sel: string) => { const l = p.locator(sel); const n = Number(await l.count()); for (let i = 0; i < n; i++) { const x = l.nth(i); if ((await x.isVisible()) && (await x.isEnabled()) && (await x.getAttribute("aria-disabled")) !== "true") return false; } return true; };
  const live = async (p: Pg, sel: string) => (await count(p, sel)) > 0 && !(await inert(p, sel));
  const PP = (w: World, productId: string) => `/app/u/${w.slug}/trips/products?p=${productId}`;
  const DP = (w: World, depId?: string) => `/app/u/${w.slug}/trips/departures?view=trips${depId ? `&dep=${depId}` : ""}`;
  const openEditor = async (p: Pg, w: World, prod: Prod) => { await p.goto(`${BASE}${PP(w, prod.id)}`, { waitUntil: "networkidle" }); await p.waitForSelector(tid("trips-product-editor")); await p.waitForSelector(tid("trips-lvb")); };
  const openPanel = async (p: Pg, w: World, depId: string) => { await p.goto(`${BASE}${DP(w, depId)}`, { waitUntil: "networkidle" }); await p.waitForSelector(tid("trips-dep-panel")); };
  const openCreate = async (p: Pg, w: World, prod: Prod, date: string) => {
    await p.goto(`${BASE}${DP(w)}`, { waitUntil: "networkidle" }); await p.click(tid("trips-dep-add")); await p.waitForSelector(tid("trips-dep-create-dialog"));
    await p.selectOption(tid("trips-dep-create-product"), prod.id); await p.fill(tid("trips-dep-create-date"), date); await p.fill(tid("trips-dep-create-time"), "08:00"); await sleep(500);
  };
  const withPage = async (o: { w?: number; who?: string; loc?: string }, fn: (p: Pg) => Promise<void>, shotName?: string) => {
    const p = await page({ w: o.w, cookie: await sess(o.who ?? "own", o.loc ?? "th") });
    const logs: string[] = []; p.on("pageerror", (e: Error) => logs.push(`pageerror: ${errMsg(e)}`));
    try { await fn(p); if (SHOTS && shotName) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `${shotName}-${o.w ?? 1440}.png`), fullPage: true }); } }
    finally { if (logs.length) console.log(`     ↳ ${logs.slice(0, 4).join(" | ")}`); await p.context().close(); }
  };
  const depsOf = async (productId: string) => q<Rec>(`SELECT id, "localDate"::text d, "deckPlanVersionId" v, capacity FROM "TripDeparture" WHERE "productId" = $1 AND status <> 'CANCELLED' ORDER BY "localDate"`, [productId]);

  // ═══════════════ ภาพจริง (--shots · ไม่แก้ข้อมูล · ก่อนข้อ B) ═══════════════
  if (SHOTS && BASE && W) {
    const w = W; console.log(`\n── ภาพจริง → ${SHOTS} ──`); mkdirSync(SHOTS, { recursive: true });
    const shot = async (name: string, url: string, o: { who?: string; loc?: string; widths?: number[]; act?: (p: Pg) => Promise<void> } = {}) => {
      for (const width of o.widths ?? [1440, 1024, 360]) {
        const p = await page({ w: width, cookie: await sess(o.who ?? "own", o.loc ?? "th") });
        try { await p.goto(`${BASE}${url}`, { waitUntil: "networkidle" }); await sleep(300); if (o.act) { await o.act(p); await sleep(400); } const over = await overflowOf(p); await p.screenshot({ path: join(SHOTS, `${name}-${width}.png`), fullPage: true }); console.log(`  📷 ${name}-${width}${over ? ` ⚠️ ล้นแนวนอน ${over}` : ""}`); }
        catch (e) { console.log(`  ⚠️ ${name}-${width}: ${errMsg(e)}`); } finally { await p.context().close(); }
      }
    };
    await shot("b1-01-choose", PP(w, w.PUNL.id)); await shot("b1-02-linked", PP(w, w.PL1.id)); await shot("b1-05-draftonly", PP(w, w.PACT.id)); await shot("b1-06-readonly", PP(w, w.PL1.id), { who: "view" });
    await shot("b2-01-empty-prices", PP(w, w.PNEW.id)); await shot("b2-04-season", PP(w, w.PL1.id), { act: async (p) => { await p.click(`${tid("trips-lvb-season")}[data-season="${w.season}"]`); } });
    await shot("b2-05-usd", PP(w, w.PUSD.id)); await shot("b2-05-eur-fx", PP(w, w.PEUR.id));
    await shot("b4-01-create", DP(w), { act: async (p) => { await p.click(tid("trips-dep-add")); await p.selectOption(tid("trips-dep-create-product"), w.PL1.id); await p.fill(tid("trips-dep-create-date"), addD(TODAY, 42)); await p.fill(tid("trips-dep-create-time"), "08:00"); } });
    await shot("b4-03-noplan", DP(w), { act: async (p) => { await p.click(tid("trips-dep-add")); await p.selectOption(tid("trips-dep-create-product"), w.PL1.id); await p.fill(tid("trips-dep-create-date"), addD(AE_CUR, -3)); await p.fill(tid("trips-dep-create-time"), "08:00"); } });
    await shot("b6-01-panel", DP(w, w.dep.d21)); await shot("b7-03-eur", DP(w, w.dep.eur)); await shot("b6b7-04-big", DP(w, w.dep.big));
    await shot("en-b1-linked", PP(w, w.PL1.id), { loc: "en", widths: [1440, 360] }); await shot("en-b6-panel", DP(w, w.dep.d21), { loc: "en", widths: [1440, 360] });
  }

  // ═══════════════ B เซิร์ฟเวอร์จริง ═══════════════
  console.log("\n── B: เซิร์ฟเวอร์จริง (--base) ──");
  await st("B-1", "B1 #1 สินค้าไม่ผูกเรือ (1440): แท็บ \"เรือและเคบิน\" เป็นแท็บแรก · ตัวเลือกเรือ = เรือ ACTIVE ของหน่วย 5 ลำ (ไม่มี MV ซีสตาร์ที่เก็บแล้ว) · AE แสดงผังใช้อยู่เวอร์ชัน 2 · LQ (ไม่มีผัง) เลือกได้", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openEditor(p, w, w.PUNL);
      const tabs = await p.locator('[data-testid^="trips-editor-tab-"]').evaluateAll((es: Element[]) => es.map((e) => e.getAttribute("data-testid")));
      eq([tabs[0], (await txt(p, tid("trips-editor-tab-vessel"))).includes(MSG.tabTh)], ["trips-editor-tab-vessel", true], "แท็บแรก");
      const ids = (await p.locator(tid("trips-lvb-vessel-choice")).evaluateAll((es: Element[]) => es.map((e) => e.getAttribute("data-vessel")))).map(String).sort();
      eq(ids, [w.AE.id, w.LQ.id, w.NR.id, w.BIG.id, w.SM.id].sort(), "เรือที่เลือกได้");
      ok((await txt(p, `${tid("trips-lvb-vessel-choice")}[data-vessel="${w.AE.id}"]`)).includes("2"), "AE ไม่บอกเวอร์ชันผังใช้อยู่");
      ok(await live(p, tid("trips-lvb-vessel-link")), "ปุ่มผูกต้องกดได้");
    }, "b1-01");
  });
  await st("B-2", "B1 ผูกเรือ (เขียนจริง): เลือก LQ → ผูก ⇒ ฐาน vesselId = LQ · คำเตือน NO_PUBLISHED_PLAN + VESSEL_NO_RESOURCE ขึ้นทันที · โหลดหน้าใหม่ยังเห็นคำเตือนเดิม (D6)", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openEditor(p, w, w.PUNL);
      await p.click(`${tid("trips-lvb-vessel-choice")}[data-vessel="${w.LQ.id}"]`); await p.click(tid("trips-lvb-vessel-link"));
      await until(async () => String(R((await q(`SELECT "vesselId" v FROM "TripProduct" WHERE id = $1`, [w.PUNL.id]))[0]).v), (v) => v === w.LQ.id, "vesselId ในฐาน");
      const codes = async () => (await p.locator(tid("trips-lvb-warning")).evaluateAll((es: Element[]) => es.map((e) => e.getAttribute("data-code")))).map(String).sort();
      await p.waitForSelector(tid("trips-lvb-warning")); eq(await codes(), ["NO_PUBLISHED_PLAN", "VESSEL_NO_RESOURCE"], "คำเตือนหลังผูก");
      await openEditor(p, w, w.PUNL); eq(await codes(), ["NO_PUBLISHED_PLAN", "VESSEL_NO_RESOURCE"], "คำเตือนหลังโหลดใหม่");
    }, "b1-03");
  });
  await st("B-3", "B1 #2 ผูกแล้ว (PL1): ป้าย \"ยังเปิดขายไม่ได้ · รอระบบจองเตียง\" · ปุ่มเผยแพร่กดไม่ได้ · ผังใช้อยู่ v2 / รอเริ่ม v3 · กล่องเรือ = AE", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openEditor(p, w, w.PL1);
      ok((await txt(p, tid("trips-lvb-notonsale"))).includes(MSG.notOnSaleTh), "ป้าย"); ok(await inert(p, tid("trips-product-publish")), "ปุ่มเผยแพร่ต้องกดไม่ได้");
      eq([await attr(p, tid("trips-lvb-vessel-current"), "data-vessel"), await attr(p, tid("trips-lvb-plan-current"), "data-version"), await attr(p, tid("trips-lvb-plan-next"), "data-version")], [w.AE.id, "2", "3"], "เรือ/ผัง");
    }, "b1-02");
  });
  await st("B-4", "B1 #4 เปลี่ยนเรือของสินค้าที่มีทริปอนาคต (PL1 → BIG) ⇒ ถูกปฏิเสธ PRODUCT_HAS_DEPARTURES · ข้อความ \"สินค้านี้มีทริปที่ยังไม่ถึง 4 รอบ\" · ฐานไม่เปลี่ยน", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openEditor(p, w, w.PL1); await p.click(tid("trips-lvb-vessel-change"));
      await p.click(`${tid("trips-lvb-vessel-choice")}[data-vessel="${w.BIG.id}"]`); await p.click(tid("trips-lvb-vessel-link"));
      await p.waitForSelector(tid("trips-lvb-error")); eq(await attr(p, tid("trips-lvb-error"), "data-code"), "PRODUCT_HAS_DEPARTURES", "รหัส");
      const t = await txt(p, tid("trips-lvb-error")); ok(t.includes(MSG.hasDeps) && /\b4\b/.test(t), `ข้อความ: ${t}`);
      eq(String(R((await q(`SELECT "vesselId" v FROM "TripProduct" WHERE id = $1`, [w.PL1.id]))[0]).v), w.AE.id, "ฐาน");
    }, "b1-04");
  });
  await st("B-5", "B1 #5 สินค้าที่เผยแพร่แล้ว (ACTIVE): \"ผูกได้เฉพาะสินค้าที่ยังเป็นฉบับร่าง\" · ปุ่มผูกกดไม่ได้", async () => {
    const w = needB();
    await withPage({}, async (p) => { await openEditor(p, w, w.PACT); ok((await txt(p, tid("trips-lvb-draftonly"))).includes(MSG.draftOnly), "ข้อความ"); ok(await inert(p, tid("trips-lvb-vessel-link")), "ปุ่มผูก"); }, "b1-05");
  });
  await st("B-6", "B1 #6 · B2 #7 ผู้ดูอย่างเดียว (ไม่มี trips.product.edit / trips.price.edit): ไม่มีปุ่มผูก/เปลี่ยน/ปลด · ไม่มีช่องกรอกราคา · ไม่มีปุ่มใช้ราคาประเภท · ตารางราคายังแสดง (แถวครบ 3 ประเภท)", async () => {
    const w = needB();
    await withPage({ who: "view" }, async (p) => {
      await openEditor(p, w, w.PL1);
      for (const k of ["trips-lvb-vessel-link", "trips-lvb-vessel-change", "trips-lvb-vessel-unlink", "trips-lvb-price-apply", "trips-lvb-price-save"]) ok(await inert(p, tid(k)), `${k} ต้องกดไม่ได้`);
      eq(await count(p, `${tid("trips-lvb-price-cell")} input:not([disabled]):not([readonly])`), 0, "ช่องกรอกราคา");
      eq(await count(p, tid("trips-lvb-price-row")), 3, "แถวราคา");
    }, "b1-06");
  });
  await st("B-7", "B2 #1 สินค้ายังไม่ตั้งราคา (PNEW): แถว = ประเภทในผังใช้อยู่+รอเริ่ม (MST DLX STD) · คอลัมน์ ทุกคน + นักดำน้ำ + ไม่ดำน้ำ · ทุกช่อง \"ไม่มีราคา\" · แถบช่องโหว่ data-n 3", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openEditor(p, w, w.PNEW);
      eq((await p.locator(tid("trips-lvb-price-row")).evaluateAll((es: Element[]) => es.map((e) => e.getAttribute("data-type")))).map(String).sort(), [w.ty.MST, w.ty.DLX, w.ty.STD].map(String).sort(), "แถว");
      eq((await p.locator(`${tid("trips-lvb-price-cell")}[data-type="${w.ty.MST}"]`).evaluateAll((es: Element[]) => es.map((e) => e.getAttribute("data-pax")))).map(String).sort(), ["ALL", w.PNEW.pt.DIVER, w.PNEW.pt.NONDIVER].map(String).sort(), "คอลัมน์");
      eq(await count(p, `${tid("trips-lvb-price-cell")}:not([data-state="none"])`), 0, "ทุกช่องไม่มีราคา");
      ok((await txt(p, tid("trips-lvb-price-cell"))).includes(MSG.noPrice), "ข้อความ ไม่มีราคา"); eq(await attr(p, tid("trips-lvb-gaps"), "data-n"), "3", "แถบช่องโหว่");
    }, "b2-01");
  });
  await st("B-8", "B2 #2 ใช้ราคาประเภท (เขียนจริง): เติม 3 · ข้าม 0 ⇒ ฐานมีแถวทุกคน 3 แถว (38,900 · 32,900 · 27,900) · แถบช่องโหว่หาย · กดซ้ำ ⇒ เติม 0 ข้าม 3 · แถวไม่เพิ่ม", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openEditor(p, w, w.PNEW); await p.click(tid("trips-lvb-price-apply")); await p.waitForSelector(tid("trips-lvb-apply-result"));
      eq([await attr(p, tid("trips-lvb-apply-result"), "data-created"), await attr(p, tid("trips-lvb-apply-result"), "data-skipped")], ["3", "0"], "ผลครั้งแรก");
      eq((await q(`SELECT "amountMinor" a FROM "TripPrice" WHERE "productId" = $1 AND "paxTypeId" IS NULL ORDER BY 1`, [w.PNEW.id])).map((r) => Number(r.a)), [2_790_000, 3_290_000, 3_890_000], "แถวในฐาน");
      await openEditor(p, w, w.PNEW); eq(await count(p, tid("trips-lvb-gaps")), 0, "แถบช่องโหว่ต้องหาย");
      await p.click(tid("trips-lvb-price-apply")); await p.waitForSelector(tid("trips-lvb-apply-result"));
      eq([await attr(p, tid("trips-lvb-apply-result"), "data-created"), await attr(p, tid("trips-lvb-apply-result"), "data-skipped")], ["0", "3"], "กดซ้ำ");
      eq(await n1(`SELECT count(*)::int n FROM "TripPrice" WHERE "productId" = $1`, [w.PNEW.id]), 3, "แถวไม่เพิ่ม");
    }, "b2-02");
  });
  await st("B-9", "B2 #3 แก้ช่อง (เขียนจริง): STD × ไม่ดำน้ำ ของ PL1 เป็น 24,900 → บันทึก ⇒ ฐาน 2,490,000 · ช่อง DLX × นักดำน้ำ = สืบทอดจากทุกคน (data-state inherit · \"32,900\")", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openEditor(p, w, w.PL1);
      eq([await attr(p, `${tid("trips-lvb-price-cell")}[data-type="${w.ty.DLX}"][data-pax="${w.PL1.pt.DIVER}"]`, "data-state")], ["inherit"], "ช่องสืบทอด");
      ok((await txt(p, `${tid("trips-lvb-price-cell")}[data-type="${w.ty.DLX}"][data-pax="${w.PL1.pt.DIVER}"]`)).includes("32,900"), "ค่าที่สืบทอด");
      await p.fill(`${tid("trips-lvb-price-cell")}[data-type="${w.ty.STD}"][data-pax="${w.PL1.pt.NONDIVER}"] input`, "24900");
      if (await count(p, tid("trips-lvb-price-save"))) await p.click(tid("trips-lvb-price-save")); else await p.keyboard.press("Enter");
      await until(async () => Number(R((await q(`SELECT "amountMinor" a FROM "TripPrice" WHERE id = $1`, [w.pr.stdNd]))[0]).a), (a) => a === 2_490_000, "ราคาในฐาน");
    }, "b2-03");
    await pool.query(`UPDATE "TripPrice" SET "amountMinor" = 2390000 WHERE id = $1`, [w.pr.stdNd]);
  });
  await st("B-10", "B2 #4 สลับฤดู \"ไฮซีซั่น\": ช่อง MST ทุกคน = 42,900 (set) · STD ทุกคน = \"ใช้ราคาฐาน\" (inherit) · กลับไปฐาน ⇒ MST 38,900", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openEditor(p, w, w.PL1); await p.click(`${tid("trips-lvb-season")}[data-season="${w.season}"]`); await sleep(400);
      const cell = (t: string, x: string) => `${tid("trips-lvb-price-cell")}[data-type="${t}"][data-pax="${x}"]`;
      eq([await attr(p, cell(w.ty.MST ?? "", "ALL"), "data-state"), (await txt(p, cell(w.ty.MST ?? "", "ALL"))).includes("42,900")], ["set", true], "MST ฤดู");
      eq(await attr(p, cell(w.ty.STD ?? "", w.PL1.pt.DIVER ?? ""), "data-state"), "inherit", "STD ใช้ราคาฐาน");
      await p.click(`${tid("trips-lvb-season")}[data-season="base"]`); await sleep(400); ok((await txt(p, cell(w.ty.MST ?? "", "ALL"))).includes("38,900"), "กลับฐาน");
    }, "b2-04");
  });
  await st("B-11", "B2 #5 + Q7: สินค้า USD (ราคาประเภทเป็นบาท) ⇒ ไม่มีปุ่มใช้ราคาประเภท + บรรทัดอธิบาย · ไม่มีแถบอัตรา (มีอัตรา USD) · สินค้า EUR ⇒ แถบ \"ยังไม่มีอัตราแลกเปลี่ยน EUR\"", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openEditor(p, w, w.PUSD); eq([await count(p, tid("trips-lvb-price-apply")), await count(p, tid("trips-lvb-apply-hidden")) > 0, await count(p, tid("trips-lvb-fxmissing")), await attr(p, tid("trips-lvb-prices"), "data-currency")], [0, true, 0, "USD"], "USD");
      await openEditor(p, w, w.PEUR); ok((await txt(p, tid("trips-lvb-fxmissing"))).includes(MSG.fxEur), "แถบ EUR");
    }, "b2-05");
  });
  await st("B-12", "Q8 ค่าบังคับบน LIVEABOARD: กล่องเพิ่มรายการเสริม — ติ๊ก \"บังคับ\" ⇒ ไม่มีตัวเลือก PER_BOAT_NIGHT · ไม่ติ๊ก ⇒ มี (ตัวควบคุม)", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openEditor(p, w, w.PUSD); await p.click(tid("trips-extra-add")); await p.waitForSelector(tid("trips-extra-basis"));
      const opts = async () => (await p.locator(`${tid("trips-extra-basis")} option`).evaluateAll((es: Element[]) => es.map((e) => (e as HTMLOptionElement).value))).map(String);
      ok((await opts()).includes("PER_BOAT_NIGHT"), "ไม่บังคับ ⇒ ต้องมีตัวเลือก ลำ·คืน (ตัวควบคุม)");
      await p.check(tid("trips-extra-mandatory")); await sleep(200); ok(!(await opts()).includes("PER_BOAT_NIGHT"), "บังคับ ⇒ ต้องซ่อน ลำ·คืน");
    }, "b3-q8");
  });
  await st("B-13", "B4 #1–2 กล่องเพิ่มรอบ (PL1): ช่องความจุล็อก \"ตามผังเรือ\" · สรุปผัง v2 ขายได้ 19 · เรือล็อก \"มาจากสินค้า\" · เลือกวันหลังผัง v3 เริ่ม ⇒ สรุปเปลี่ยนเป็น v3 ขายได้ 23", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openCreate(p, w, w.PL1, addD(TODAY, 42));
      ok(await inert(p, tid("trips-dep-create-capacity")), "ช่องความจุต้องล็อก"); ok((await txt(p, tid("trips-dep-create-dialog"))).includes(MSG.capFromPlan), "ตามผังเรือ");
      eq([await attr(p, tid("trips-dep-create-plan"), "data-version"), await attr(p, tid("trips-dep-create-plan"), "data-sellable")], ["2", "19"], "ผัง v2");
      ok((await txt(p, tid("trips-dep-create-boat"))).includes(MSG.fromProduct), "เรือมาจากสินค้า");
      await p.fill(tid("trips-dep-create-date"), addD(AE_NEXT, 20)); await p.fill(tid("trips-dep-create-time"), "08:00"); await sleep(500);
      eq([await attr(p, tid("trips-dep-create-plan"), "data-version"), await attr(p, tid("trips-dep-create-plan"), "data-sellable")], ["3", "23"], "ผัง v3");
    }, "b4-01");
  });
  await st("B-14", "B4 #3 วันก่อนผังใดเริ่ม ⇒ ข้อความ NO_DECKPLAN (ไทย) + ปุ่มส่งกดไม่ได้ · ไม่มีรอบใหม่", async () => {
    const w = needB(); const n0 = (await depsOf(w.PL1.id)).length;
    await withPage({}, async (p) => {
      await openCreate(p, w, w.PL1, addD(AE_CUR, -3));
      ok((await txt(p, tid("trips-dep-create-noplan"))).includes(MSG.noPlanTh), "ข้อความ"); ok(await inert(p, tid("trips-dep-create-submit")), "ปุ่มส่ง");
    }, "b4-03");
    eq((await depsOf(w.PL1.id)).length, n0, "ไม่มีรอบใหม่");
  });
  await st("B-15", "B4 สร้างรอบจริง (เขียน): วัน +42 ⇒ ฐานมีรอบใหม่ deckPlanVersionId = v2 · capacity = 19 (จากผัง ไม่ได้มาจากช่อง) · แถวเตียง 20", async () => {
    const w = needB(); const date = addD(TODAY, 42);
    await withPage({}, async (p) => { await openCreate(p, w, w.PL1, date); await p.click(tid("trips-dep-create-submit")); await p.waitForSelector(tid("trips-dep-create-dialog"), { state: "detached" }); });
    const d = await until(async () => (await depsOf(w.PL1.id)).find((x) => x.d === date), (x) => !!x, "รอบใหม่");
    eq([R(d).v, Number(R(d).capacity), await n1(`SELECT count(*)::int n FROM "TripUnit" WHERE "departureId" = $1`, [R(d).id])], [w.aeCur.versionId, 19, 20], "รอบ");
  });
  await st("B-16", "B4 #4 เรือติดทริปอื่น: PUSD วันเดียวกับรอบ PL1 (+35) ⇒ ข้อความ \"ติดทริปอื่นในช่วงเวลานี้\" · ไม่มีรอบของ PUSD", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openCreate(p, w, w.PUSD, D.dX); await p.click(tid("trips-dep-create-submit"));
      await p.waitForSelector(`${tid("trips-dep-create-dialog")} [role="alert"]`); ok((await txt(p, `${tid("trips-dep-create-dialog")} [role="alert"]`)).includes(MSG.clash), "ข้อความ");
    }, "b4-04");
    eq((await depsOf(w.PUSD.id)).length, 0, "ไม่มีรอบ");
  });
  await st("B-17", "B8 สถานะผิดจากบริการ (ไทย): เรือเก็บแล้ว ⇒ \"เรือลำนี้ถูกเก็บแล้ว\" · เรือไม่ผูกทรัพยากร ⇒ \"…ยังไม่ได้ผูกกับรายการ เรือ/รถ/ไกด์\" (ปรับคำ §4) · ไม่มีรอบ", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      for (const [prod, msg] of [[w.PARCH, MSG.archived], [w.PNR, MSG.noResource]] as const) {
        await openCreate(p, w, prod, D.nr);
        if (await count(p, `${tid("trips-dep-create-submit")}:not([disabled])`)) await p.click(tid("trips-dep-create-submit"));
        await p.waitForSelector(`${tid("trips-dep-create-dialog")} [role="alert"], ${tid("trips-dep-create-dialog")} [data-code]`);
        ok((await txt(p, tid("trips-dep-create-dialog"))).includes(msg), `${msg} ไม่ขึ้น`);
      }
    }, "b8-states");
    eq([(await depsOf(w.PARCH.id)).length, (await depsOf(w.PNR.id)).length], [0, 0], "ไม่มีรอบ");
  });
  await st("B-18", "B5 กฎซ้ำ (เขียน · กดสร้างรอบในกล่องกฎ): ผล สร้าง 4 · ข้าม 2 (NO_DECKPLAN 1 · RESOURCE_CLASH 1) · ผังที่ใช้ v1 ×2 · v2 ×2 = ฐาน", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await p.goto(`${BASE}${DP(w)}`, { waitUntil: "networkidle" }); await p.click(tid("trips-dep-schedules")); await p.waitForSelector(tid("trips-schedule-dialog"));
      await p.click(tid(`trips-schedule-materialize-${w.sched}`)); await p.waitForSelector(tid("trips-materialize-result"));
      eq([await attr(p, tid("trips-materialize-result"), "data-created"), await attr(p, tid("trips-materialize-result"), "data-skipped")], ["4", "2"], "สรุป");
      const pl = await p.locator(tid("trips-materialize-plan")).evaluateAll((es: Element[]) => es.map((e) => `${e.getAttribute("data-version")}×${e.getAttribute("data-n")}`).sort());
      const sk = await p.locator(tid("trips-materialize-skip")).evaluateAll((es: Element[]) => es.map((e) => `${e.getAttribute("data-reason")}×${e.getAttribute("data-n")}`).sort());
      eq([pl, sk], [["1×2", "2×2"], ["NO_DECKPLAN×1", "RESOURCE_CLASH×1"]], "ผังที่ใช้/เหตุข้าม");
    }, "b5-06");
    const ds = await depsOf(w.PSCH.id); eq(ds.map((x) => [x.d, x.v === w.smV1.versionId ? 1 : x.v === w.smV2.versionId ? 2 : 0]), [[SCHED_DATES[1], 1], [SCHED_DATES[2], 1], [SCHED_DATES[4], 2], [SCHED_DATES[5], 2]], "ฐาน");
  });
  await st("B-19", "B6 แผงรอบ PL1 (+21): ป้ายยังขายไม่ได้ · ผัง v2 ขายได้ 19 ปิด 1 · \"เปลี่ยนความจุ\" กดไม่ได้ + เหตุ \"ความจุของทริปนี้มาจากผังเรือ\" · ปุ่มจองกดไม่ได้ · ราคา \"จาก\" ครบ 3 ประเภท", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openPanel(p, w, w.dep.d21 ?? "");
      ok((await txt(p, tid("trips-dep-notonsale"))).includes(MSG.notOnSaleTh), "ป้าย");
      eq([await attr(p, tid("trips-dep-plan"), "data-version"), await attr(p, tid("trips-dep-plan"), "data-sellable"), await attr(p, tid("trips-dep-plan"), "data-blocked")], ["2", "19", "1"], "ผัง");
      ok(await inert(p, tid("trips-dep-capacity")), "เปลี่ยนความจุ"); ok((await txt(p, tid("trips-dep-capacity-why"))).includes(MSG.berthMode), "เหตุ"); ok(await inert(p, tid("trips-dep-book")), "ปุ่มจอง");
      eq((await p.locator(tid("trips-dep-pricefrom")).evaluateAll((es: Element[]) => es.map((e) => e.getAttribute("data-type")))).map(String).sort(), [w.ty.MST, w.ty.DLX, w.ty.STD].map(String).sort(), "ราคาจาก");
    }, "b6-01");
  });
  const b7cells = async (p: Pg) => (await p.locator(tid("trips-dep-cabinprice-cell")).evaluateAll((es: Element[]) => es.map((e) => [e.getAttribute("data-type"), e.getAttribute("data-pax"), e.getAttribute("data-source"), e.getAttribute("data-minor")]))) as (string | null)[][];
  const b7exp = async (w: World, prod: Prod, depId: string, types: string[], inject = false) => {
    const out: (string | null)[][] = [];
    for (const t of types) for (const x of [prod.pt.DIVER ?? "", prod.pt.NONDIVER ?? ""]) { const c = await coreCell(w, prod, depId, t, x, inject); out.push([t, x, c.source, c.minor === null ? null : String(c.minor)]); }
    return out.sort((a, b) => fmt(a).localeCompare(fmt(b)));
  };
  await st("B-20", "B7 ตารางราคาเคบินของรอบ +21 (อ่านอย่างเดียว): ทุกช่อง (ประเภท × ผู้เดินทาง) = แกนจริง (SEASON/DEPARTURE/RETAIL · data-minor) · ข้อความ MST 42,900", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openPanel(p, w, w.dep.d21 ?? ""); await p.waitForSelector(tid("trips-dep-cabinprices"));
      eq((await b7cells(p)).sort((a, b) => fmt(a).localeCompare(fmt(b))), await b7exp(w, w.PL1, w.dep.d21 ?? "", [w.ty.MST ?? "", w.ty.DLX ?? "", w.ty.STD ?? ""]), "ช่อง");
      ok((await txt(p, `${tid("trips-dep-cabinprice-row")}[data-type="${w.ty.MST}"]`)).includes("42,900"), "ข้อความ MST");
    }, "b7-02");
  });
  await st("B-21", "B7 #3 รอบสินค้า EUR ไม่มีอัตรา: แถบไม่มีอัตรา · MST ยังแสดงราคา EUR (data-minor 100000) · DLX/STD \"ไม่มีราคา — ขายไม่ได้\" (MISSING) — เทียบแกนจริงทุกช่อง", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openPanel(p, w, w.dep.eur ?? ""); await p.waitForSelector(tid("trips-dep-cabinprices"));
      ok(await count(p, tid("trips-dep-cabinprice-fx")) > 0, "แถบไม่มีอัตรา"); eq(await attr(p, tid("trips-dep-cabinprices"), "data-currency"), "EUR", "สกุล");
      eq((await b7cells(p)).sort((a, b) => fmt(a).localeCompare(fmt(b))), await b7exp(w, w.PEUR, w.dep.eur ?? "", [w.ty.MST ?? "", w.ty.DLX ?? "", w.ty.STD ?? ""], true), "ช่อง");
      ok((await txt(p, `${tid("trips-dep-cabinprice-row")}[data-type="${w.ty.DLX}"]`)).includes(MSG.noPrice), "ไม่มีราคา");
    }, "b7-03");
  });
  await st("B-22", "Q5 ราคาเฉพาะรอบบนรอบผูกเรือ (เขียน): ปุ่มตั้งราคาเปิดกล่อง B7 (ไม่ใช่กล่องเดิม) · ยังไม่เลือกเคบิน ⇒ ส่งไม่ได้ · เลือก DLX × นักดำน้ำ 30,900 ⇒ ฐานมีแถว cabinTypeId + departureId · ตารางเปลี่ยนเป็น DEPARTURE", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openPanel(p, w, w.dep.d7 ?? ""); await p.click(tid("trips-dep-price")); await p.waitForSelector(tid("trips-dep-cabinprice-dialog"));
      eq(await count(p, tid("trips-price-dialog")), 0, "กล่องเดิมต้องไม่เปิด");
      await p.fill(tid("trips-dep-cabinprice-amount"), "30900"); ok(await inert(p, tid("trips-dep-cabinprice-save")), "ยังไม่เลือกเคบินต้องส่งไม่ได้");
      await p.selectOption(tid("trips-dep-cabinprice-cabin"), w.ty.DLX ?? ""); await p.selectOption(tid("trips-dep-cabinprice-pax"), w.PL1.pt.DIVER ?? ""); await p.click(tid("trips-dep-cabinprice-save"));
      await until(async () => n1(`SELECT count(*)::int n FROM "TripPrice" WHERE "productId" = $1 AND "departureId" = $2 AND "cabinTypeId" = $3 AND "paxTypeId" = $4 AND "amountMinor" = 3090000`, [w.PL1.id, w.dep.d7, w.ty.DLX, w.PL1.pt.DIVER]), (n) => n === 1, "แถวในฐาน");
      await openPanel(p, w, w.dep.d7 ?? ""); eq(await attr(p, `${tid("trips-dep-cabinprice-cell")}[data-type="${w.ty.DLX}"][data-pax="${w.PL1.pt.DIVER}"]`, "data-source"), "DEPARTURE", "ตาราง");
    }, "b7-q5");
  });
  await st("B-23", "B6·B7 #4 เรือใหญ่: แผงผัง 30 เคบิน · ขายได้ 60 ปิด 2 · ตารางราคา 6 แถว (ต่อประเภท ไม่ใช่ต่อเคบิน) · ไม่ล้นแนวนอน 1440", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openPanel(p, w, w.dep.big ?? ""); await p.waitForSelector(tid("trips-dep-cabinprices"));
      eq([await attr(p, tid("trips-dep-plan"), "data-sellable"), await attr(p, tid("trips-dep-plan"), "data-blocked"), await count(p, tid("trips-dep-cabinprice-row"))], ["60", "2", 6], "เรือใหญ่"); eq(await overflowOf(p), 0, "ล้นแนวนอน");
    }, "b6b7-04");
  });
  await st("B-24", "รอบทัวร์ (ไม่ผูกเรือ) = ทางเดิม: แผงไม่มีผัง/ราคาเคบิน/ป้ายยังขายไม่ได้ · เปลี่ยนความจุกดได้ · กล่องราคาเฉพาะรอบเดิม (trips-price-dialog) · ตัวแก้สินค้าทัวร์ไม่มีแท็บเรือ", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openPanel(p, w, w.dep.tour ?? "");
      eq([await count(p, tid("trips-dep-plan")), await count(p, tid("trips-dep-cabinprices")), await count(p, tid("trips-dep-notonsale")), await live(p, tid("trips-dep-capacity"))], [0, 0, 0, true], "แผง");
      await p.click(tid("trips-dep-price")); await p.waitForSelector(tid("trips-price-dialog"));
      await p.goto(`${BASE}${PP(w, w.PTOUR.id)}`, { waitUntil: "networkidle" }); await p.waitForSelector(tid("trips-product-editor")); eq(await count(p, tid("trips-editor-tab-vessel")), 0, "แท็บเรือ");
    });
  });
  await st("B-25", "มือถือ 360 (Q1) ตัวแก้ PL1: ไม่ล้นแนวนอน · ปุ่มผูก/เปลี่ยน/ปลด และเพิ่มรายการเสริม กดไม่ได้ · ช่องราคาเคบินกรอกได้ · ป้ายยังขายไม่ได้แสดง", async () => {
    const w = needB();
    await withPage({ w: 360 }, async (p) => {
      await openEditor(p, w, w.PL1); eq(await overflowOf(p), 0, "ล้นแนวนอน 360");
      for (const k of ["trips-lvb-vessel-link", "trips-lvb-vessel-change", "trips-lvb-vessel-unlink", "trips-extra-add"]) ok(await inert(p, tid(k)), `${k} ต้องกดไม่ได้บนมือถือ`);
      ok((await count(p, `${tid("trips-lvb-price-cell")} input:not([disabled]):not([readonly])`)) > 0, "ช่องราคาต้องกรอกได้"); ok(await p.locator(tid("trips-lvb-notonsale")).isVisible(), "ป้าย");
    }, "m360-editor");
  });
  await st("B-26", "มือถือ 360 (Q1) รอบ: กล่องเพิ่มรอบของสินค้าผูกเรือ ส่งไม่ได้ (หรือไม่มีปุ่มเพิ่มรอบ) · กฎซ้ำ: ปุ่มสร้างรอบกดไม่ได้ · แผงรอบ: ตั้งราคาเฉพาะรอบได้ (B7) · ไม่ล้นแนวนอน", async () => {
    const w = needB();
    await withPage({ w: 360 }, async (p) => {
      await p.goto(`${BASE}${DP(w)}`, { waitUntil: "networkidle" });
      if (await live(p, tid("trips-dep-add"))) { await p.click(tid("trips-dep-add")); await p.waitForSelector(tid("trips-dep-create-dialog")); await p.selectOption(tid("trips-dep-create-product"), w.PL1.id); await p.fill(tid("trips-dep-create-date"), addD(TODAY, 49)); await p.fill(tid("trips-dep-create-time"), "08:00"); await sleep(400); ok(await inert(p, tid("trips-dep-create-submit")), "ส่งต้องไม่ได้บนมือถือ"); await p.keyboard.press("Escape"); }
      await p.goto(`${BASE}${DP(w)}`, { waitUntil: "networkidle" });
      if (await live(p, tid("trips-dep-schedules"))) { await p.click(tid("trips-dep-schedules")); await p.waitForSelector(tid("trips-schedule-dialog")); ok(await inert(p, tid(`trips-schedule-materialize-${w.sched}`)), "สร้างรอบจากกฎต้องไม่ได้บนมือถือ"); }
      await openPanel(p, w, w.dep.d150 ?? ""); eq(await overflowOf(p), 0, "ล้นแนวนอน 360 แผง"); ok(await live(p, tid("trips-dep-price")), "ตั้งราคาเฉพาะรอบต้องได้");
      await p.click(tid("trips-dep-price")); await p.waitForSelector(tid("trips-dep-cabinprice-dialog"));
    }, "m360-departures");
  });
  await st("B-27", "1440 ไม่ล้นแนวนอน: ตัวแก้ PL1 · ตัวแก้ PUNL · แผงรอบ PL1 · หน้า 1024 ตัวแก้ PL1", async () => {
    const w = needB();
    await withPage({}, async (p) => { await openEditor(p, w, w.PL1); eq(await overflowOf(p), 0, "PL1"); await openEditor(p, w, w.PUNL); eq(await overflowOf(p), 0, "PUNL"); await openPanel(p, w, w.dep.d21 ?? ""); eq(await overflowOf(p), 0, "แผง"); });
    await withPage({ w: 1024 }, async (p) => { await openEditor(p, w, w.PL1); eq(await overflowOf(p), 0, "1024"); });
  });
  await st("B-28", "อังกฤษ: แท็บ \"Vessel & cabins\" · ป้าย \"Not on sale yet · waiting for berth booking\" · วันไม่มีผัง \"No deck plan applies on this date\"", async () => {
    const w = needB();
    await withPage({ loc: "en" }, async (p) => {
      await openEditor(p, w, w.PL1); ok((await txt(p, tid("trips-editor-tab-vessel"))).includes(MSG.tabEn), "แท็บ"); ok((await txt(p, tid("trips-lvb-notonsale"))).includes(MSG.notOnSaleEn), "ป้าย");
      await openCreate(p, w, w.PL1, addD(AE_CUR, -3)); ok((await txt(p, tid("trips-dep-create-noplan"))).includes(MSG.noPlanEn), "ไม่มีผัง");
    }, "en-states");
  });

  // ═══════════════ E ปิดท้าย ═══════════════
  console.log("\n── E: ปิดท้าย ──");
  await st("E-1", "ลบร้านชั่วคราว ⇒ ไม่เหลือร้าน/เรือ/รอบ/ผู้ใช้ของชุด", async () => {
    if (!W) throw new SkipErr("ไม่ได้สร้างฟิกซ์เจอร์"); const t = W.tA;
    if (BR) { await BR.close().catch(() => undefined); BR = null; }
    await cleanup();
    eq([await n1(`SELECT count(*)::int n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]), await n1(`SELECT count(*)::int n FROM "Vessel" WHERE "tenantId" = $1`, [t]), await n1(`SELECT count(*)::int n FROM "TripDeparture" WHERE "tenantId" = $1`, [t]), await n1(`SELECT count(*)::int n FROM "User" WHERE email LIKE $1`, [`${EMAIL}%`])], [0, 0, 0, 0], "ค้าง");
  });
  exit = cks.some((c) => !c.ok) ? 1 : 0;
} catch (e) {
  console.log(`  💥 ${errMsg(e)} ${e instanceof Error ? String(e.stack).split("\n").slice(1, 5).join(" | ") : ""}`);
  cks.push({ id: "FATAL", ok: false });
} finally {
  if (BR) await BR.close().catch(() => undefined);
  try { await cleanup(); const left = (await q(`SELECT 1 FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).length; console.log(`  🧹 ล้างข้อมูลชุดนี้แล้ว (ร้านค้าง ${left})`); } catch (e) { console.log(`  ⚠️ ล้าง: ${errMsg(e)}`); }
  try { const m = R(await import("@/lib/core/db")); const p = R(m.prisma); if (typeof p.$disconnect === "function") await (p.$disconnect as AnyFn).call(p); } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const passed = cks.filter((c) => c.ok && !c.skip).length, failed = cks.filter((c) => !c.ok).map((c) => c.id), skipped = cks.filter((c) => c.skip).map((c) => c.id);
console.log(`\n${LABEL}: ${passed}/${cks.length} ผ่าน${skipped.length ? ` · ข้าม ${skipped.join(", ")}` : ""}${failed.length ? ` · แดง ${failed.join(", ")}` : ""}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed, skipped })}`);
process.exit(exit || (failed.length ? 1 : 0));
