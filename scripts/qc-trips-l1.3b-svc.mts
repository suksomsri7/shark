// QC — TRIPS L1.3 รอบ b · ตัวอ่านใหม่ของจอ Liveaboard (ช่องว่าง D1 D3–D8 ของ 09c §5) — loadLiveaboardProductVM · previewCabinPrices · loadDepartureBerthVM
// oracle ของผู้เขียนข้อสอบ (รอบ 0 · เขียนก่อนมีโค้ด) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// ที่มา: ledger/trips-briefs/L1.3.md §3.2 §3.4 + "มติผู้คุมรอบ 4" (Q2 ตัวอ่านอยู่ในโมดูล liveaboard · Q3 นิยามช่องโหว่ราคา = คู่ ประเภทเคบิน × ประเภทผู้เดินทางที่ขาย · "ทุกคน" ครอบทุกประเภท
//   · previewCabinPrices ใช้แกนคิดราคาตัวเดียวกับการขายจริง ห้ามคิดซ้ำเอง · fxMissing อ่านอย่างเดียว · ทุกตัวอ่านเคารพสิทธิ์ราคา) · ledger/design-trips/09c-liveaboard-trips.md §2 §5 (D1 D3–D8) §6
// กลุ่ม: PC ตัวควบคุม (เขียวก่อนมีโค้ด · ตรวจว่า oracle ราคา = แกนจริง) · V VM สินค้า (D5 D6 D7 D8 D4) · G ช่องโหว่ราคา (Q3) · P previewCabinPrices (D3 · เทียบผลแกนจริงทุกช่อง)
//        D ผัง/เตียงของรอบ (D1) · S สิทธิ์/แยกร้าน/แยกหน่วย · E ปิดท้าย
// ของที่ยังไม่มี ⇒ "ยังไม่สร้าง" (NOTBUILT): ข้อ st2 แดงแบบยังไม่สร้างจนกว่ามีตัวอ่านตัวใดตัวหนึ่ง (ค้นจาก facade trips + ทุกไฟล์ใน liveaboard/) — หลังนั้นผิด = FAIL
// 🔴 ค่าที่คาดของ previewCabinPrices มาจาก "แกนจริง" (loadPricingInput + cabinTypeId + resolveTripPrice ต่อช่อง · ผู้กระทำ STAFF · 1 คน) ไม่ได้คิดสูตรเอง — PC-2 ยึดตัวเลขตรงตัวไว้ด้วยว่า oracle ถูก
// 🔴 ไม่แตะเรือ seed ร่วม (MV-AE) · ร้าน/เรือ/สินค้าชั่วคราว slug `trips-l13bs-*` ลบใน finally (Vessel* ผ่านทางหนี GUC) · ไม่ยิงเครือข่าย · ไม่อ่าน .env · ไม่แตะ _prisma_migrations
// 🔴 วันที่ทุกตัวอิง "วันนี้" ตามเวลาไทย (ตัวอ่านใช้ opts.now หรือเวลาจริง — ส่ง now จริงทุกครั้ง) ⇒ ข้อสอบไม่หมดอายุ
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.3b-svc.mts
//   (ผู้เขียนข้อสอบ: `-- --ref <ตัวอ่านอ้างอิง.mjs นอกทรี>` + `--mut <กลายพันธุ์>` = พิสูจน์ว่าข้อกัด · ผู้สร้าง/ด่านไม่ใช้)
//
// ═══════════════ สัญญาชื่อ (SN) · OC-n = มติ/สเปกไม่ชัด ผู้เขียนข้อสอบเลือกค่าที่ปลอดภัยที่สุด (รายงานผู้คุมแล้ว) ═══════════════
// ทั้งสามฟังก์ชันอยู่ในโมดูล liveaboard (trip-prices.ts / trips.ts / ไฟล์ใหม่ใน liveaboard/ · Q2) และ facade trips/index.ts ส่งออกชื่อเดียวกัน
// ctx = {tenantId, actorUserId} (แบบ setProductVessel/applyCabinBasePrices) · opts?: {now?: Date} · ไม่ throw ผลธุรกิจ · ล้ม = {ok:false, code, message}
// ด่านร่วม: ร้าน/หน่วยอื่น/ไม่มีสิทธิ์เข้าหน่วย ⇒ NOT_FOUND · ไม่ใช่ TRIPS ⇒ UNIT_NOT_TRIPS · ไม่มีสิทธิ์ ⇒ FORBIDDEN · อินพุตผิด/คีย์เกิน ⇒ INVALID_INPUT (หรือ VALIDATION)
// ไม่เขียนฐานเลย (ไม่มี INSERT/UPDATE/DELETE · ไม่ถือล็อกเขียน) · ผลสำเร็จ = {ok:true, ...ฟิลด์} (รับห่อใน vm/value ได้)
// SN-1 loadLiveaboardProductVM(ctx, {unitId, productId}, opts?) ⇒ {ok:true,
//        product: {id, productType, status, currency, sourceKind, vesselId},
//        vessel: null | {id, code, status, hasResource: boolean, current: Ver|null, next: Ver|null},                      (D5 · ผังใช้อยู่ ณ วันนี้ไทย + ผังเผยแพร่ถัดไปที่ effectiveFrom > วันนี้)
//        cabinTypes: [{cabinTypeId, code, vesselId|null, status, basePriceMinor|null, currency|null, inCurrent:{cabins, berths}, inNext:{cabins, berths}}],   (D8 · ทุกประเภทที่มีเคบินในผัง current/next)
//        paxTypes: [{id, code, active}], priceGaps: [{cabinTypeId, paxTypeId}], fxMissing: boolean, warnings: [{code, n?}],    (D3 D4 D6)
//        vesselChoices: [{id, code, status, hasResource, current: Ver|null, next: Ver|null}] }                               (D7 · เรือ ACTIVE ของหน่วยนี้เท่านั้น)
//      Ver = {versionId, version, effectiveFrom: "YYYY-MM-DD", cabinCount, berthCount, sellableBerthCount} · DRAFT/RETIRED ไม่ใช่ current/next
//      warnings = รหัสชุดเดียวกับ setProductVessel: CABIN_PRICES_OTHER_VESSEL {n} · NO_PUBLISHED_PLAN · VESSEL_NO_RESOURCE (คิดจากฐานตอนอ่าน — D6)
//      สินค้าไม่ผูกเรือ ⇒ vessel null · priceGaps [] · vesselChoices มี · จำนวน SQL ไม่ขึ้นกับจำนวนเคบิน/ประเภท
// SN-2 priceGaps (Q3): คู่ (ประเภทเคบิน × ประเภทผู้เดินทาง active ของสินค้า) ที่ไม่มีแถว TripPrice ระดับฐาน (seasonId null · departureId null) ของเคบินนั้น ในสกุลของสินค้า
//      ที่ paxTypeId = ประเภทนั้น หรือ paxTypeId null ("ทุกคน" ครอบทุกประเภท) · แถวไม่ระบุเคบิน/ฤดู/รายรอบ/สกุลอื่น/ประเภทเคบินของเรือลำอื่น ไม่ครอบ
//      ประเภทเคบินที่พิจารณา = ประเภทที่มีเคบินในผัง current หรือ next (ฟิกซ์เจอร์ทำให้ตรงกับ "ผัง E ของรอบอนาคต" ด้วย · OC-3)
// SN-3 previewCabinPrices(ctx, {unitId, departureId}, opts?) ⇒ {ok:true, departureId, currency, fxMissing, deckPlanVersionId,
//        rows: [{cabinTypeId, cells: [{paxTypeId, unitMinor, priceSource, refId} | {paxTypeId, missing: true}]}]}
//      rows = ประเภทเคบินที่มีเคบินในผังของรอบ (deckPlanVersionId) · cells = ประเภทผู้เดินทาง active ของสินค้า · ค่าทุกช่อง = แกนจริง (loadPricingInput + resolveTripPrice ส่ง cabinTypeId · STAFF · 1 คน)
//      PRICE_MISSING ⇒ {missing:true} · สกุลไม่มีอัตรา ⇒ fxMissing true และยังส่งราคาในสกุลสินค้า (ภาพ B7 #3 · unitMinor ไม่ขึ้นกับอัตรา)
//      รอบไม่ผูกผัง ⇒ ok rows [] หรือ BAD_STATE (OC-4)
// SN-4 loadDepartureBerthVM(ctx, {unitId, departureIds: string[1..200]}, opts?) ⇒ {ok:true, items: [{departureId, vesselId, deckPlanVersionId, version,
//        berths: {total, sellable, blocked}, byType: [{cabinTypeId, cabins, berths, blocked}]}]}   (D1 · นับจาก TripUnit ของรอบ: total = แถว · blocked = BLOCKED · sellable = total − blocked)
//      รอบร้าน/หน่วยอื่น/ไม่มีจริง ⇒ ไม่อยู่ใน items (ไม่ล้มทั้งชุด) · รอบนับที่นั่ง ⇒ ไม่อยู่ หรือ deckPlanVersionId null + berths null (OC-4) · จำนวน SQL คงที่ต่อชุด
// OC-1 สิทธิ์ราคา: มติ "ไม่มีสิทธิ์ ⇒ ไม่ส่งตัวเลข" vs สเปก B2 #7 (ไม่มี trips.price.edit = ดูอย่างเดียว) vs ใบ §3.2 (preview: trips.departure.view หรือ trips.price.edit)
//      ⇒ ข้อสอบตรึงเฉพาะส่วนที่ไม่กำกวม: OWNER / trips.price.edit ⇒ มีตัวเลข · ผู้ใช้ที่ไม่มี trips.price.* trips.product.* trips.departure.* เลย (เช่น มีแค่ trips.vessel.*) ⇒ FORBIDDEN หรือผลไม่มีตัวเลขราคา
//      · trips.departure.view เรียก preview ได้ (ไม่ FORBIDDEN) · trips.product.view เรียก VM ได้ — มี/ไม่มีตัวเลขสำหรับสองกลุ่มนี้ รอผู้คุมตัดสิน (ไม่ตรวจ)
// OC-2 สินค้าไม่ใช่ LIVEABOARD ⇒ BAD_STATE หรือ ok + vessel null (ไม่ throw)
import { existsSync, readdirSync } from "node:fs";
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

const LABEL = "qc-trips-l1.3b-svc";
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
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 500); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const hex = (n = 6) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `l13bs${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-l13bs-";
const EMAIL_PREFIX = "trips-l13bs-";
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
    await fn(); await new Promise((r) => setImmediate(r));
    if (UNHANDLED.length > u0) throw new AssertFail(`เกิด ${UNHANDLED.slice(u0).join(" · ")}`);
    record(id, name, "PASS", "");
  } catch (e) {
    const why = e instanceof AssertFail || e instanceof NotBuilt ? e.message : `throw: ${errMsg(e)}`;
    record(id, name, e instanceof NotBuilt || (a && !BUILT) ? "NOTBUILT" : "FAIL", why);
  } finally { logging = false; }
};
const st = (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, false);
const st2 = (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, true);
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.replace(/-\d+$/, "") === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length} · ยังไม่สร้าง ${m.filter((c) => c.res === "NOTBUILT").length}`); };
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };

// ═══════════════ กับดักเครือข่าย ═══════════════
const NET: string[] = [];
const ALLOW = new Set<string>(["localhost", "127.0.0.1", "::1"]);
for (const k of ["DATABASE_URL", "DIRECT_URL"]) { try { const h = new URL(String(process.env[k] ?? "")).hostname.toLowerCase(); if (h) ALLOW.add(h); } catch { /* */ } }
{
  const G = globalThis as unknown as Rec;
  G.fetch = async (input: unknown) => { NET.push(`fetch:${String(asRec(input)?.url ?? input).slice(0, 80)}`); throw new Error("qc-trap: fetch ถูกบล็อก"); };
  const D = dnsDefault as unknown as Rec; const origLookup = D.lookup as AnyFn;
  D.lookup = function (this: unknown, host: unknown, ...rest: unknown[]) {
    if (typeof host === "string" && ALLOW.has(host.toLowerCase())) return origLookup.call(this, host, ...rest);
    NET.push(`dns.lookup:${String(host)}`); const cb = rest[rest.length - 1];
    if (typeof cb === "function") process.nextTick(() => (cb as AnyFn)(Object.assign(new Error("qc-trap ENOTFOUND"), { code: "ENOTFOUND" })));
    return undefined;
  };
}

// ═══════════════ วันที่ (อิงวันนี้ไทย) ═══════════════
const todayBkk = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const TODAY = todayBkk();
const addD = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const EFF_CUR = addD(TODAY, -60), EFF_NEXT = addD(TODAY, 90), EFF_OLD = addD(TODAY, -400);
const D1 = addD(TODAY, 14), DS = addD(TODAY, 21), DD = addD(TODAY, 28), DN = addD(TODAY, 100), DPAST = addD(TODAY, -5);
const SEASON_FROM = addD(TODAY, 19), SEASON_TO = addD(TODAY, 24);

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
type Qy = pg.Pool | pg.ClientBase;
const q = async <X extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = []) => (await pool.query<X>(sql, params)).rows;
const n1 = async (sql: string, params: unknown[] = []): Promise<number> => Number((await q<{ n: number }>(sql, params))[0]?.n ?? -1);
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (table: string) => { if (!colCache.has(table) || (colCache.get(table) ?? []).length === 0) colCache.set(table, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [table])); return colCache.get(table) ?? []; };
const tableExists = async (t: string) => (await q<{ r: string | null }>(`SELECT to_regclass($1)::text AS r`, [`"${t}"`]))[0]?.r != null;
const conDef = async (table: string, name: string): Promise<string | null> => (await q<{ def: string }>(`SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace WHERE n.nspname = current_schema() AND t.relname = $1 AND c.conname = $2`, [table, name]))[0]?.def ?? null;
const literalsOf = (def: string) => [...def.matchAll(/'((?:[^']|'')*)'::/g)].map((m) => m[1]);
async function insertRow(c: Qy, table: string, row: Rec): Promise<void> {
  const cs = await cols(table); if (cs.length === 0) throw new AssertFail(`ไม่มีตาราง ${table}`);
  const v: Rec = { ...row };
  for (const col of cs) {
    if (col.column_name in v || col.is_nullable === "YES" || col.column_default !== null) continue;
    const t = col.data_type;
    if (col.column_name === "id") { v.id = rid("id"); continue; }
    if (t === "text" || t.startsWith("character")) { const d = await conDef(table, `${table}_${col.column_name}_check`); v[col.column_name] = (d && literalsOf(d)[0]) || `qc${hex(3)}`; continue; }
    v[col.column_name] = ["integer", "bigint", "numeric", "double precision", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "date" ? TODAY : t === "ARRAY" ? [] : null;
  }
  const ty = new Map(cs.map((x) => [x.column_name, x.data_type] as [string, string])); const keys = Object.keys(v);
  await c.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`,
    keys.map((k) => { const x = v[k]; const t = ty.get(k); if ((t === "jsonb" || t === "json") && x !== null && typeof x !== "string") return JSON.stringify(x); return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
}
const GUC_ON = "SET LOCAL shark.ledger_purge = 'on'";
const DEL_ORDER = ["VesselBerth", "VesselCabin", "VesselDeck", "VesselDeckPlanVersion", "VesselCabinProfile", "VesselCabinType", "Vessel"] as const;

// ═══════════════ ล้าง ═══════════════
const tenantIds: string[] = [];
async function cleanupTenants(tids: string[]): Promise<void> {
  if (!tids.length) return;
  const c = await pool.connect();
  try { await c.query("BEGIN"); await c.query(GUC_ON); for (const t of DEL_ORDER) await c.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); await c.query("COMMIT"); }
  catch (e) { await c.query("ROLLBACK").catch(() => undefined); console.log(`  ⚠️ ล้างผัง: ${errMsg(e)}`); } finally { c.release(); }
  const tables = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
  let pending = [...tables];
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers(): Promise<void> {
  try { const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id); if (!us.length) return; for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } } await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); } catch (e) { console.log(`  ⚠️ ลบ user: ${errMsg(e)}`); }
}

// ═══════════════ main ═══════════════
let exitCode = 1;
const appMods: Rec[] = [];
try {
  try { const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id); if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); } await cleanupUsers(); } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }
  const TRI = await tryImport("@/lib/modules/trips"), PCI = await tryImport("@/lib/modules/trips/pricing-core"), PGI = await tryImport("@/lib/modules/trips/pricing"), PRI = await tryImport("@/lib/modules/trips/prices");
  const DBI = await tryImport("@/lib/core/db"), SETI = await tryImport("@/lib/core/settings"), DCOREI = await tryImport("@/lib/modules/trips/liveaboard/deckplan-core");
  if (DBI.mod) appMods.push(DBI.mod);
  const TR = TRI.mod, PC = PCI.mod, PG = PGI.mod, PRS = PRI.mod;
  // ตัวอ่านใหม่: facade ก่อน แล้วทุกไฟล์ใน liveaboard/ (Q2 · ชื่อไฟล์ไม่บังคับ)
  const LDIR = join(ROOT, "src/lib/modules/trips/liveaboard");
  const lvMods: Rec[] = [];
  for (const f of existsSync(LDIR) ? readdirSync(LDIR).filter((x) => x.endsWith(".ts") && !x.endsWith(".d.ts")) : []) { const m = await tryImport(`@/lib/modules/trips/liveaboard/${f.replace(/\.ts$/, "")}`); if (m.mod) lvMods.push(m.mod); }
  // ตัวควบคุมของผู้เขียนข้อสอบ: --ref <ไฟล์ .mjs นอกทรี> ⇒ ใช้ตัวอ่านอ้างอิงแทน (พิสูจน์ว่าข้อ st2 กัดจริง) · ปกติไม่ใช้
  const refAt = process.argv.indexOf("--ref"); let refFns: Rec | null = null;
  if (refAt > 0) { const m = R(await import(String(process.argv[refAt + 1]))); refFns = R((m.make as AnyFn)({ pool, loadPricingInput: PG?.loadPricingInput, resolveTripPrice: PC?.resolveTripPrice, resolveSettings: SETI.mod?.resolveSettings })); console.log(`  ⚠️ ใช้ตัวอ่านอ้างอิง ${String(process.argv[refAt + 1])} (--mut ${process.argv.includes("--mut") ? String(process.argv[process.argv.indexOf("--mut") + 1]) : "-"})`); }
  const findFn = (name: string): AnyFn | null => { if (refFns && typeof refFns[name] === "function") return refFns[name] as AnyFn; for (const m of [TR, ...lvMods]) { const f = m?.[name]; if (typeof f === "function") return f as AnyFn; } return null; };
  const READERS = ["loadLiveaboardProductVM", "previewCabinPrices", "loadDepartureBerthVM"] as const;
  BUILT = READERS.some((n) => findFn(n) !== null);
  console.log(`  ℹ️ สถานะ b: ${READERS.map((n) => `${n} ${findFn(n) ? "มี" : "ไม่มี"}${typeof TR?.[n] === "function" ? " (facade)" : ""}`).join(" · ")} · วันนี้ (ไทย) ${TODAY}`);
  const nb = (what: string): never => { if (BUILT) throw new AssertFail(`ไม่มี ${what}`); throw new NotBuilt(what); };
  const DBOK = (await tableExists("Vessel")) && (await tableExists("TripUnit")) && (await tableExists("TripPrice"));
  const needDb = () => { if (!DBOK) throw new AssertFail("ไม่มีตาราง Vessel/TripUnit/TripPrice"); };

  // ── ร้าน/หน่วย/ผู้ใช้/ค่าตั้ง ──
  const tA = rid("tA"), tB = rid("tB"), uA = rid("uA"), uA2 = rid("uA2"), uB = rid("uB"), uS = rid("uS");
  let setupErr = ""; const U: Record<string, string> = {};
  const nowD = () => new Date();
  const mkUser = async (tag: string, t: string, role: string, unitAccess: string[], perms: Rec) => { const uid = rid(`u${tag}`); await insertRow(pool, "User", { id: uid, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ L1.3b ${tag}`, updatedAt: nowD() }); await insertRow(pool, "Membership", { id: rid("mb"), userId: uid, tenantId: t, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(perms), acceptedAt: nowD(), updatedAt: nowD() }); U[tag] = uid; };
  const setS = async (t: string, who: string, changes: Rec[]) => { const f = SETI.mod?.setSettings; if (typeof f !== "function") throw new Error("settings ไม่มี setSettings"); const r = R(await (f as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U[who] }, { tenantId: t }, changes, { ackLegalWarn: true })); if (r.ok !== true) throw new Error(`setSettings: ${fmt(r)}`); };
  const FX_USD = { currency: "USD", rateMicros: 35_500_000 };
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow(pool, "Tenant", { id, name: `ทดสอบ L1.3b ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, updatedAt: nowD() }); tenantIds.push(id); }
    for (const [id, t, type, tag] of [[uA, tA, "TRIPS", "a"], [uA2, tA, "TRIPS", "a2"], [uB, tB, "TRIPS", "b"], [uS, tA, "SHOP", "s"]] as const)
      await insertRow(pool, "BusinessUnit", { id, tenantId: t, type, name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: nowD() });
    await mkUser("oa", tA, "OWNER", ["*"], {}); await mkUser("ob", tB, "OWNER", ["*"], {});
    await mkUser("none", tA, "STAFF", [uA], {});
    await mkUser("price", tA, "STAFF", [uA], { "trips.price.edit": true });
    await mkUser("pview", tA, "STAFF", [uA], { "trips.product.view": true });
    await mkUser("dview", tA, "STAFF", [uA], { "trips.departure.view": true });
    await mkUser("vonly", tA, "STAFF", [uA], { "trips.vessel.edit": true, "trips.vessel.publish": true });
    await mkUser("a2all", tA, "STAFF", [uA2], { "trips.*": true });
    await setS(tA, "oa", [{ key: "trips.general.currencies", scope: "UNIT", scopeId: uA, value: ["THB", "USD", "EUR"] }, { key: "trips.fx.rates", scope: "UNIT", scopeId: uA, value: [FX_USD] },
      { key: "trips.tax.vatRegistered", scope: "UNIT", scopeId: uA, value: { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 } }]);
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => { needDb(); if (setupErr) throw new AssertFail(`ตั้งร้านไม่ได้: ${setupErr}`); };
  type Ctx = { tenantId: string; actorUserId: string };
  const cx = (tag: string): Ctx => ({ tenantId: tag === "ob" ? tB : tA, actorUserId: U[tag] ?? "" });
  const OA = () => cx("oa");
  const SC = (u = uA, t = tA, who = "oa"): Rec => ({ tenantId: t, unitId: u, channel: "COUNTER", actor: { kind: "STAFF", userId: U[who] ?? "x" }, now: new Date(), locale: "th" });

  // ═══════════════ ฟิกซ์เจอร์ (SQL ดิบ) ═══════════════
  const mkRes = async (t = tA, u = uA) => { const id = rid("res"); await insertRow(pool, "TripResource", { id, tenantId: t, unitId: u, kind: "BOAT", name: "QC BOAT", active: true, updatedAt: nowD() }); return id; };
  let vesSeq = 0;
  const mkVessel = async (o: { t?: string; u?: string; resource?: boolean; status?: string } = {}) => {
    const t = o.t ?? tA, u = o.u ?? uA, id = rid("ves"); const resourceId = o.resource === false ? null : await mkRes(t, u);
    const code = `QB${(++vesSeq).toString(36).toUpperCase()}${hex(1).toUpperCase()}`.slice(0, 12);
    await insertRow(pool, "Vessel", { id, tenantId: t, unitId: u, code, name: { th: `เรือทดสอบ ${code}`, en: `QC ${code}` }, status: o.status ?? "ACTIVE", maxGuests: 80, photoFileIds: [], resourceId, updatedAt: nowD() });
    return { id, code, resourceId, t, u };
  };
  type VesF = Awaited<ReturnType<typeof mkVessel>>;
  let typeSeq = 0;
  const mkType = async (o: { vesselId?: string | null; code?: string; base?: number | null; currency?: string; status?: string; t?: string; u?: string } = {}) => {
    const id = rid("ty"); const code = o.code ?? `T${(++typeSeq).toString(36).toUpperCase().padStart(3, "0")}`;
    await insertRow(pool, "VesselCabinType", { id, tenantId: o.t ?? tA, unitId: o.u ?? uA, vesselId: o.vesselId ?? null, code, name: { th: code, en: code }, basePriceMinor: o.base === undefined ? 1_000_000 : o.base, currency: o.base === null ? null : o.currency ?? "THB", photoFileIds: [], sortOrder: typeSeq, status: o.status ?? "ACTIVE", updatedAt: nowD() });
    return id;
  };
  type CabSpec = { type: string; berths: number; unsell?: number };
  type Plan = { versionId: string; version: number; cabins: number; berths: number; sellable: number; eff: string | null; byType: Record<string, { cabins: number; berths: number; unsell: number }> };
  const pad = (n: number, w: number) => String(n).padStart(w, "0");
  /** เวอร์ชันผัง (1 ดาดฟ้า) · status PUBLISHED ⇒ effectiveFrom + berthCount/sellableBerthCount จากเตียงจริง · RETIRED = เผยแพร่แล้วเลิกใช้ */
  const mkPlan = async (v: VesF, version: number, specs: CabSpec[], status: "DRAFT" | "PUBLISHED" | "RETIRED", eff: string | null): Promise<Plan> => {
    const c = await pool.connect();
    try {
      await c.query("BEGIN");
      const ver = rid("ver"); await insertRow(c, "VesselDeckPlanVersion", { id: ver, tenantId: v.t, unitId: v.u, vesselId: v.id, version, status: "DRAFT", updatedAt: nowD() });
      const deck = rid("dk"); await insertRow(c, "VesselDeck", { id: deck, tenantId: v.t, unitId: v.u, versionId: ver, name: { th: "ดาดฟ้า", en: "Deck" }, sortOrder: 1, canvas: { mode: "GRID", cols: 40, rows: 8 }, areas: [], updatedAt: nowD() });
      const byType: Plan["byType"] = {}; let berths = 0, sellable = 0;
      for (const [i, s] of specs.entries()) {
        const ck = rid("ck"), cid = rid("cb");
        await insertRow(c, "VesselCabinProfile", { id: rid("pf"), tenantId: v.t, unitId: v.u, vesselId: v.id, cabinKey: ck, photoFileIds: [], features: {}, ensuite: true, updatedAt: nowD() });
        await insertRow(c, "VesselCabin", { id: cid, tenantId: v.t, unitId: v.u, versionId: ver, vesselId: v.id, deckId: deck, cabinKey: ck, code: `K${pad(i + 1, 2)}`, cabinTypeId: s.type, bedType: "BUNK", sellPerBerth: true, layout: { x: i % 40, y: Math.floor(i / 40), w: 1, h: 1 }, sortOrder: i, updatedAt: nowD() });
        for (let b = 0; b < s.berths; b++) {
          const sell = b >= (s.unsell ?? 0);
          await insertRow(c, "VesselBerth", { id: rid("bt"), tenantId: v.t, unitId: v.u, versionId: ver, cabinId: cid, berthKey: rid("bk"), code: `b${b}`, sortOrder: b, sortKey: `001|${pad(i, 4)}|${pad(b, 2)}`, bedKind: b % 2 ? "BUNK_UPPER" : "BUNK_LOWER", sellable: sell, updatedAt: nowD() });
          berths++; if (sell) sellable++;
        }
        const bt = byType[s.type] ?? { cabins: 0, berths: 0, unsell: 0 }; bt.cabins++; bt.berths += s.berths; bt.unsell += s.unsell ?? 0; byType[s.type] = bt;
      }
      if (status !== "DRAFT") await c.query(`UPDATE "VesselDeckPlanVersion" SET status = 'PUBLISHED', "publishedAt" = now(), "effectiveFrom" = $2::date, "berthCount" = $3, "sellableBerthCount" = $4 WHERE id = $1`, [ver, eff, berths, sellable]);
      if (status === "RETIRED") await c.query(`UPDATE "VesselDeckPlanVersion" SET status = 'RETIRED', "retiredAt" = now() WHERE id = $1`, [ver]);
      await c.query("COMMIT");
      return { versionId: ver, version, cabins: specs.length, berths, sellable, eff: status === "DRAFT" ? null : eff, byType };
    } catch (e) { await c.query("ROLLBACK").catch(() => undefined); throw e; } finally { c.release(); }
  };
  type Prod = { id: string; opt: string; pt: Record<string, string>; t: string; u: string; currency: string };
  const mkProd = async (o: { t?: string; u?: string; type?: string; vesselId?: string | null; currency?: string; status?: string; pax?: [string, boolean][] } = {}): Promise<Prod> => {
    const t = o.t ?? tA, u = o.u ?? uA, id = rid("prd"), opt = rid("opt"), currency = o.currency ?? "THB";
    await insertRow(pool, "TripProduct", { id, tenantId: t, unitId: u, slug: `l13bs-${hex(5)}`, productType: o.type ?? "LIVEABOARD", sourceKind: "OWN", status: o.status ?? "DRAFT", title: JSON.stringify({ th: "สิมิลัน 4 วัน 3 คืน (QC)", en: "Similan 4D3N (QC)" }), body: "{}", currency, deepDive: false, crossBorder: false, vesselId: o.vesselId ?? null, updatedAt: nowD() });
    await insertRow(pool, "TripOption", { id: opt, tenantId: t, unitId: u, productId: id, name: JSON.stringify({ th: "ห้องรวม" }), durationMin: null, nights: 3, sortOrder: 1, active: true, updatedAt: nowD() });
    const pt: Record<string, string> = {};
    for (const [i, [code, active]] of (o.pax ?? [["DIVER", true], ["NONDIVER", true]]).entries()) { const x = rid(`pt${code}`); await insertRow(pool, "TripPaxType", { id: x, tenantId: t, unitId: u, productId: id, code, label: JSON.stringify({ th: code === "DIVER" ? "นักดำน้ำ" : code === "NONDIVER" ? "ไม่ดำน้ำ" : code, en: code }), countsCapacity: true, active, sortOrder: i, updatedAt: nowD() }); pt[code] = x; }
    return { id, opt, pt, t, u, currency };
  };
  const mkPrice = async (p: Prod, o: { cabin: string | null; pax?: string | null; season?: string | null; dep?: string | null; amount: number; currency?: string }) => {
    const id = rid("pr");
    await insertRow(pool, "TripPrice", { id, tenantId: p.t, unitId: p.u, productId: p.id, optionId: null, paxTypeId: o.pax ?? null, cabinTypeId: o.cabin, seasonId: o.season ?? null, departureId: o.dep ?? null, currency: o.currency ?? p.currency, amountMinor: o.amount, weekdayMask: null, priority: 0, updatedAt: nowD() });
    return id;
  };
  const mkSeason = async (from: string, to: string, t = tA, u = uA) => { const id = rid("sea"); await insertRow(pool, "TripSeason", { id, tenantId: t, unitId: u, name: "ไฮซีซั่น (QC)", dateStart: from, dateEnd: to, priority: 0, status: "ACTIVE", updatedAt: nowD() }); return id; };
  /** รอบโหมดเตียง (ตรงฐาน · แถวเตียงทุกเตียง ขายไม่ได้ = BLOCKED แบบ unitsForVersion) หรือรอบนับที่นั่ง (plan null) */
  const mkDep = async (p: Prod, date: string, v: VesF | null, plan: Plan | null): Promise<string> => {
    const id = rid("dep"), startsAt = new Date(`${date}T01:00:00Z`);
    const bs = plan ? await q<{ id: string; cabinId: string; sortKey: string; sellable: boolean }>(`SELECT id, "cabinId", "sortKey", sellable FROM "VesselBerth" WHERE "versionId" = $1 ORDER BY "sortKey"`, [plan.versionId]) : [];
    await insertRow(pool, "TripDeparture", { id, tenantId: p.t, unitId: p.u, productId: p.id, optionId: p.opt, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 3 * 86_400_000), status: "OPEN", capacity: plan ? bs.filter((b) => b.sellable).length : 20, vesselId: plan && v ? v.id : null, deckPlanVersionId: plan?.versionId ?? null, cutoffAt: startsAt, updatedAt: nowD() });
    if (bs.length) await pool.query(`INSERT INTO "TripUnit" (id, "tenantId", "unitId", "departureId", "berthId", "cabinId", "sortKey", status, version, "updatedAt") SELECT x.id, $1, $2, $3, x.b, x.c, x.s, x.st, 0, now() FROM unnest($4::text[], $5::text[], $6::text[], $7::text[], $8::text[]) AS x(id, b, c, s, st)`,
      [p.t, p.u, id, bs.map(() => rid("tu")), bs.map((b) => b.id), bs.map((b) => b.cabinId), bs.map((b) => b.sortKey), bs.map((b) => (b.sellable ? "FREE" : "BLOCKED"))]);
    return id;
  };

  // ── ฟิกซ์เจอร์หลัก (สร้างครั้งเดียว) ──
  type World = {
    V1: VesF; V2: VesF; VNR: VesF; VNP: VesF; VAR: VesF; VA2: VesF; VB: VesF; VBIG: VesF; VSM: VesF;
    ty: Record<string, string>; cur: Plan; next: Plan; big: Plan; small: Plan; v2plan: Plan; vnrPlan: Plan;
    P1: Prod; PUSD: Prod; PEUR: Prod; PCH: Prod; PSEAT: Prod; PTOUR: Prod; PNR: Prod; PNP: Prod; PAR: Prod; PBIG: Prod; PSM: Prod; PA2: Prod; PB: Prod;
    season: string; pr: Record<string, string>; dep: Record<string, string>;
  };
  let W: World | null = null; let worldErr = "";
  const buildWorld = async (): Promise<World> => {
    const V1 = await mkVessel(), V2 = await mkVessel(), VNR = await mkVessel({ resource: false }), VNP = await mkVessel(), VAR = await mkVessel({ status: "ARCHIVED" });
    const VA2 = await mkVessel({ u: uA2 }), VB = await mkVessel({ t: tB, u: uB }), VBIG = await mkVessel(), VSM = await mkVessel();
    const ty: Record<string, string> = {};
    // ประเภท (ราคาประเภทตามภาพ 09c §1): MST DLX เฉพาะ V1 · STD ใช้ร่วม · FAM เฉพาะผัง next · OLDT เฉพาะผัง current · SEA (มีแต่ราคาฤดู/รายรอบ) · DRF เฉพาะผังร่าง · OTHV ของเรือ V2
    ty.MST = await mkType({ vesselId: V1.id, code: "MST", base: 3_890_000 }); ty.DLX = await mkType({ vesselId: V1.id, code: "DLX", base: 3_290_000 }); ty.STD = await mkType({ vesselId: null, code: "STD", base: 2_790_000 });
    ty.FAM = await mkType({ vesselId: V1.id, code: "FAM", base: 4_500_000 }); ty.OLDT = await mkType({ vesselId: V1.id, code: "OLDT", base: null }); ty.SEA = await mkType({ vesselId: V1.id, code: "SEA", base: 3_000_000 });
    ty.DRF = await mkType({ vesselId: V1.id, code: "DRF", base: 1_000_000 }); ty.OTHV = await mkType({ vesselId: V2.id, code: "OTHV", base: 2_000_000 });
    await mkPlan(V1, 1, [{ type: ty.MST, berths: 2 }], "RETIRED", EFF_OLD);
    const cur = await mkPlan(V1, 2, [{ type: ty.MST, berths: 2 }, { type: ty.DLX, berths: 2 }, { type: ty.DLX, berths: 2 }, { type: ty.STD, berths: 2 }, { type: ty.STD, berths: 2, unsell: 1 }, { type: ty.OLDT, berths: 2 }, { type: ty.SEA, berths: 2 }], "PUBLISHED", EFF_CUR);
    const next = await mkPlan(V1, 3, [{ type: ty.MST, berths: 2 }, { type: ty.DLX, berths: 2 }, { type: ty.DLX, berths: 2 }, { type: ty.STD, berths: 2 }, { type: ty.STD, berths: 2 }, { type: ty.STD, berths: 2 }, { type: ty.FAM, berths: 4 }, { type: ty.SEA, berths: 2 }], "PUBLISHED", EFF_NEXT);
    await mkPlan(V1, 4, [{ type: ty.DRF, berths: 2 }, { type: ty.MST, berths: 2 }], "DRAFT", null);
    const v2plan = await mkPlan(V2, 1, [{ type: ty.OTHV, berths: 2 }], "PUBLISHED", addD(TODAY, 30)); // D7: ผังเดียวเป็นผังอนาคต ⇒ current null · next มี
    const vnrPlan = await mkPlan(VNR, 1, [{ type: ty.STD, berths: 2 }], "PUBLISHED", EFF_CUR);
    await mkPlan(VNP, 1, [{ type: ty.STD, berths: 2 }], "DRAFT", null);
    await mkPlan(VAR, 1, [{ type: ty.STD, berths: 2 }], "PUBLISHED", EFF_CUR);
    // เรือใหญ่ (09c §1 MV ซิมิลัน แกรนด์): 30 เคบิน 62 เตียง ขายได้ 60 · 6 ประเภท (T1 T2 เตียงเสริมปิด)
    const bigTypes: string[] = []; for (let i = 0; i < 6; i++) bigTypes.push(await mkType({ vesselId: VBIG.id, code: `G${i}`, base: 2_000_000 + i * 100_000 }));
    const bigSpecs: CabSpec[] = []; for (let i = 0; i < 30; i++) bigSpecs.push({ type: bigTypes[i % 6] ?? "", berths: i < 2 ? 3 : 2, unsell: i < 2 ? 1 : 0 });
    const big = await mkPlan(VBIG, 1, bigSpecs, "PUBLISHED", EFF_CUR);
    const smTypes = [await mkType({ vesselId: VSM.id, code: "S0" }), await mkType({ vesselId: VSM.id, code: "S1" })];
    const small = await mkPlan(VSM, 1, [{ type: smTypes[0] ?? "", berths: 2 }, { type: smTypes[1] ?? "", berths: 2 }, { type: smTypes[0] ?? "", berths: 2 }], "PUBLISHED", EFF_CUR);
    ty.BIG0 = bigTypes[0] ?? ""; ty.SM0 = smTypes[0] ?? ""; ty.SM1 = smTypes[1] ?? "";
    const vbType = await mkType({ vesselId: VB.id, code: "BX", t: tB, u: uB }); const bPlan = await mkPlan(VB, 1, [{ type: vbType, berths: 2 }], "PUBLISHED", EFF_CUR);
    const va2Type = await mkType({ vesselId: VA2.id, code: "AX", u: uA2 }); const a2Plan = await mkPlan(VA2, 1, [{ type: va2Type, berths: 2 }], "PUBLISHED", EFF_CUR);

    const P1 = await mkProd({ vesselId: V1.id, pax: [["DIVER", true], ["NONDIVER", true], ["OLD", false]] });
    const PUSD = await mkProd({ vesselId: V1.id, currency: "USD" }), PEUR = await mkProd({ vesselId: V1.id, currency: "EUR" });
    const PCH = await mkProd({ vesselId: V1.id, pax: [["ADULT", true], ["CHILD", true]] });
    const PSEAT = await mkProd(), PTOUR = await mkProd({ type: "TOUR" });
    const PNR = await mkProd({ vesselId: VNR.id }), PNP = await mkProd({ vesselId: VNP.id }), PAR = await mkProd({ vesselId: VAR.id });
    const PBIG = await mkProd({ vesselId: VBIG.id }), PSM = await mkProd({ vesselId: VSM.id });
    const PA2 = await mkProd({ u: uA2, vesselId: VA2.id }), PB = await mkProd({ t: tB, u: uB, vesselId: VB.id });
    const season = await mkSeason(SEASON_FROM, SEASON_TO);
    const dep: Record<string, string> = {};
    dep.d1 = await mkDep(P1, D1, V1, cur); dep.ds = await mkDep(P1, DS, V1, cur); dep.dd = await mkDep(P1, DD, V1, cur); dep.dn = await mkDep(P1, DN, V1, next); dep.dpast = await mkDep(P1, DPAST, V1, cur);
    dep.usd = await mkDep(PUSD, D1, V1, cur); dep.eur = await mkDep(PEUR, D1, V1, cur); dep.ch = await mkDep(PCH, D1, V1, cur);
    dep.seat = await mkDep(PSEAT, D1, null, null); dep.big = await mkDep(PBIG, D1, VBIG, big); dep.sm = await mkDep(PSM, D1, VSM, small);
    dep.a2 = await mkDep(PA2, D1, VA2, a2Plan); dep.b = await mkDep(PB, D1, VB, bPlan); // รอบโหมดเตียงจริงของหน่วย/ร้านอื่น (ต้องถูกกรองด้วยหน่วย/ร้าน ไม่ใช่เพราะไม่มีผัง)
    const pr: Record<string, string> = {};
    const DV = P1.pt.DIVER ?? "", ND = P1.pt.NONDIVER ?? "";
    pr.mstAll = await mkPrice(P1, { cabin: ty.MST, amount: 3_890_000 }); pr.mstSeason = await mkPrice(P1, { cabin: ty.MST, season, amount: 4_290_000 });
    pr.dlxAll = await mkPrice(P1, { cabin: ty.DLX, amount: 3_290_000 }); pr.dlxNd = await mkPrice(P1, { cabin: ty.DLX, pax: ND, amount: 2_890_000 });
    pr.stdDv = await mkPrice(P1, { cabin: ty.STD, pax: DV, amount: 2_790_000 }); pr.stdNd = await mkPrice(P1, { cabin: ty.STD, pax: ND, amount: 2_390_000 }); pr.stdDep = await mkPrice(P1, { cabin: ty.STD, pax: DV, dep: dep.dd, amount: 2_990_000 });
    pr.famDv = await mkPrice(P1, { cabin: ty.FAM, pax: DV, amount: 4_500_000 });
    pr.seaSeason = await mkPrice(P1, { cabin: ty.SEA, season, amount: 3_000_000 }); pr.seaDep = await mkPrice(P1, { cabin: ty.SEA, dep: dep.dd, amount: 3_100_000 });
    pr.noCabin = await mkPrice(P1, { cabin: null, amount: 1_500_000 }); // แถวไม่ระบุเคบิน (M3: ไม่ใช้กับเคบิน · ไม่ครอบช่องโหว่)
    pr.othv = await mkPrice(P1, { cabin: ty.OTHV, amount: 2_000_000 }); // ประเภทของเรือลำอื่น ⇒ คำเตือน CABIN_PRICES_OTHER_VESSEL n=1
    pr.usdMst = await mkPrice(PUSD, { cabin: ty.MST, amount: 110_000 }); pr.usdDlxThb = await mkPrice(PUSD, { cabin: ty.DLX, amount: 3_290_000, currency: "THB" }); // แถวสกุลอื่นบนสินค้า USD
    pr.eurMst = await mkPrice(PEUR, { cabin: ty.MST, amount: 100_000 });
    pr.chMst = await mkPrice(PCH, { cabin: ty.MST, pax: PCH.pt.ADULT, amount: 3_890_000 });
    for (const [i, t] of bigTypes.entries()) await mkPrice(PBIG, { cabin: t, amount: 2_000_000 + i * 100_000 });
    for (const t of smTypes) await mkPrice(PSM, { cabin: t, amount: 2_000_000 });
    return { V1, V2, VNR, VNP, VAR, VA2, VB, VBIG, VSM, ty, cur, next, big, small, v2plan, vnrPlan, P1, PUSD, PEUR, PCH, PSEAT, PTOUR, PNR, PNP, PAR, PBIG, PSM, PA2, PB, season, pr, dep };
  };
  const world = (): World => { needSetup(); if (!W) throw new AssertFail(`ฟิกซ์เจอร์ไม่สำเร็จ: ${worldErr || "ยังไม่สร้าง"}`); return W; };

  // ── oracle: แกนคิดราคาจริง ต่อช่อง (loadPricingInput + cabinTypeId + resolveTripPrice · STAFF · 1 คน) ──
  const coreCell = async (p: Prod, depId: string, cabinTypeId: string, paxTypeId: string, o: { injectRate?: boolean } = {}): Promise<string> => {
    const lpi = PG?.loadPricingInput, rtp = PC?.resolveTripPrice; if (typeof lpi !== "function" || typeof rtp !== "function") throw new AssertFail("ไม่มี loadPricingInput/resolveTripPrice");
    const r = R(await (lpi as AnyFn)(SC(p.u, p.t), { productKind: "TRIP", unitId: p.u, productId: p.id, slotId: depId, pax: [{ paxTypeId, qty: 1 }] }));
    if (r.ok !== true) throw new AssertFail(`loadPricingInput: ${fmt(r)}`);
    const inp: Rec = { ...R(r.value), cabinTypeId };
    if (o.injectRate) { const pol = R(inp.policy); inp.policy = { ...pol, "trips.fx.rates": [...asArr(pol["trips.fx.rates"]), { currency: p.currency, rateMicros: 40_000_000 }] }; }
    const v = R((rtp as AnyFn)(inp));
    if (v.ok !== true) { if (R(v.details).reason === "PRICE_MISSING") return "MISSING"; throw new AssertFail(`resolveTripPrice: ${fmt(v)}`); }
    const code = Object.entries(p.pt).find(([, id]) => id === paxTypeId)?.[0] ?? "?";
    const it = asArr(R(v.value).items).find((x) => x.itemRef === `seat:${code}`); if (!it) throw new AssertFail(`ไม่มีบรรทัด seat:${code}`);
    const tr = asArr(it.priceTrace);
    return `${String(it.unitMinor)}:${String(it.priceSource)}:${String(tr[tr.length - 1]?.refId ?? "")}`;
  };
  const corePreview = async (p: Prod, depId: string, types: string[], o: { injectRate?: boolean } = {}): Promise<Record<string, string[]>> => {
    const out: Record<string, string[]> = {};
    const active = await q<{ id: string }>(`SELECT id FROM "TripPaxType" WHERE "productId" = $1 AND active ORDER BY id`, [p.id]);
    for (const t of types) { const cells: string[] = []; for (const pt of active) cells.push(`${pt.id}=${await coreCell(p, depId, t, pt.id, o)}`); out[t] = cells.sort(); }
    return out;
  };

  // ── เรียกตัวอ่าน ──
  const callR = async (name: (typeof READERS)[number], ctx: Ctx, input: Rec): Promise<Rec> => {
    const f = findFn(name); if (!f) nb(`${name} (SN)`);
    let r: unknown; try { r = await (f as AnyFn)(ctx, input, { now: new Date() }); } catch (e) { throw new AssertFail(`${name} throw: ${errMsg(e)}`); }
    const o = asRec(r); if (!o || typeof o.ok !== "boolean") throw new AssertFail(`${name} คืนรูปไม่ใช่ {ok}: ${fmt(r)}`); return o;
  };
  const body = (r: Rec): Rec => asRec(r.vm) ?? asRec(r.value) ?? asRec(r.preview) ?? r;
  const okB = (r: Rec, what: string): Rec => { if (r.ok !== true) throw new AssertFail(`${what}: ได้ ${fmt(r)}`); return body(r); };
  const failR = (r: Rec, codes: string[], what: string) => { if (r.ok !== false || !codes.includes(String(r.code))) throw new AssertFail(`${what}: ได้ ${fmt(r)} ต้อง ${codes.join("|")}`); };
  const vm = async (p: Prod, who = "oa", unitId = p.u) => okB(await callR("loadLiveaboardProductVM", cx(who), { unitId, productId: p.id }), "loadLiveaboardProductVM");
  const pv = async (depId: string, who = "oa", unitId = uA) => okB(await callR("previewCabinPrices", cx(who), { unitId, departureId: depId }), "previewCabinPrices");
  const bvm = async (ids: string[], who = "oa", unitId = uA) => okB(await callR("loadDepartureBerthVM", cx(who), { unitId, departureIds: ids }), "loadDepartureBerthVM");
  const verOf = (v: unknown) => { const x = asRec(v); return x ? [x.versionId, Number(x.version), String(x.effectiveFrom ?? "").slice(0, 10), Number(x.cabinCount), Number(x.berthCount), Number(x.sellableBerthCount)] : null; };
  const verExp = (p: Plan) => [p.versionId, p.version, p.eff, p.cabins, p.berths, p.sellable];
  const gapsOf = (b: Rec) => sorted(asArr(b.priceGaps).map((g) => `${String(g.cabinTypeId)}/${String(g.paxTypeId)}`));
  const cellsOf = (b: Rec): Record<string, string[]> => {
    const out: Record<string, string[]> = {};
    for (const r of asArr(b.rows)) out[String(r.cabinTypeId)] = asArr(r.cells).map((c) => `${String(c.paxTypeId)}=${c.missing === true ? "MISSING" : `${String(c.unitMinor)}:${String(c.priceSource)}:${String(c.refId)}`}`).sort();
    return out;
  };
  const typeRow = (b: Rec, id: string) => asArr(b.cabinTypes).find((t) => t.cabinTypeId === id);
  const counts = (t: Rec | undefined, k: "inCurrent" | "inNext") => { const x = R(t?.[k]); return [Number(x.cabins ?? 0), Number(x.berths ?? 0)]; };
  /** ตัวเลขราคา: คีย์ลงท้าย Minor/Satang/amount ที่เป็นตัวเลข (berthCount ฯลฯ ไม่นับ) */
  const priceNums = (v: unknown, path = "$"): string[] => {
    if (Array.isArray(v)) return v.flatMap((x, i) => priceNums(x, `${path}[${i}]`));
    const o = asRec(v); if (!o) return [];
    return Object.entries(o).flatMap(([k, x]) => (typeof x === "number" && /(minor|satang|amount)$/i.test(k) ? [`${path}.${k}`] : priceNums(x, `${path}.${k}`)));
  };
  const writesIn = (log: string[]) => log.filter((s) => /^\s*(INSERT|UPDATE|DELETE|MERGE)\b/i.test(s) || /\bFOR\s+(NO\s+KEY\s+)?UPDATE\b/i.test(s) || /pg_advisory_xact_lock\b/i.test(s));
  const sqlCount = async (fn: () => Promise<unknown>): Promise<{ n: number; log: string[] }> => { sqlLog.length = 0; logging = true; try { await fn(); } finally { logging = false; } return { n: sqlLog.length, log: [...sqlLog] }; };

  // ═══════════════ PC ตัวควบคุม ═══════════════
  section("PC", "ตัวควบคุม: ฟิกซ์เจอร์ · oracle ราคา = แกนจริง (ตัวเลขตรงตัว) · fx ขาดล้มจริงในแกน · M3 ไม่มีราคา");
  await st("PC-1", "ฐาน/โมดูล: ตาราง Vessel*/TripUnit/TripPrice · loadPricingInput resolveTripPrice setPrice มี · ร้าน 2 · หน่วย 3 · ผู้ใช้ 8 · ค่าตั้งสกุล THB USD EUR + อัตรา USD · ฟิกซ์เจอร์เรือ 9 ลำ/สินค้า 13/รอบ 13 สร้างได้", async () => {
    needSetup(); eq([typeof PG?.loadPricingInput, typeof PC?.resolveTripPrice, typeof PRS?.setPrice], ["function", "function", "function"], "ฟังก์ชันแกน");
    try { W = await buildWorld(); } catch (e) { worldErr = errMsg(e); throw new AssertFail(`ฟิกซ์เจอร์: ${worldErr}`); }
  });
  await st("PC-2", "oracle = แกนจริง และยึดตัวเลขตรงตัว (ภาพ 09c §1): รอบ D1 MST นักดำน้ำ 3,890,000 RETAIL (แถวทุกคน) · DLX ไม่ดำน้ำ 2,890,000 · รอบในฤดู MST 4,290,000 SEASON · รอบ DD STD นักดำน้ำ 2,990,000 DEPARTURE · ref = แถวที่ใช้", async () => {
    const w = world(); const DV = w.P1.pt.DIVER ?? "", ND = w.P1.pt.NONDIVER ?? "";
    eq([await coreCell(w.P1, w.dep.d1 ?? "", w.ty.MST ?? "", DV), await coreCell(w.P1, w.dep.d1 ?? "", w.ty.DLX ?? "", ND), await coreCell(w.P1, w.dep.ds ?? "", w.ty.MST ?? "", ND), await coreCell(w.P1, w.dep.dd ?? "", w.ty.STD ?? "", DV)],
      [`3890000:RETAIL:${w.pr.mstAll}`, `2890000:RETAIL:${w.pr.dlxNd}`, `4290000:SEASON:${w.pr.mstSeason}`, `2990000:DEPARTURE:${w.pr.stdDep}`], "ช่อง");
  });
  await st("PC-3", "fx จริง: สินค้า EUR ไม่มีอัตรา ⇒ แกนล้ม VALIDATION FX_RATE_MISSING (ฉาก B7 #3 เกิดจริง) · ใส่อัตราแทนในอินพุต ⇒ 100,000 EUR (unitMinor ไม่ขึ้นกับอัตรา) · สินค้า USD (มีอัตรา) 110,000", async () => {
    const w = world(); const lpi = PG?.loadPricingInput as AnyFn, rtp = PC?.resolveTripPrice as AnyFn; const DV = w.PEUR.pt.DIVER ?? "";
    const r = R(await lpi(SC(), { productKind: "TRIP", unitId: uA, productId: w.PEUR.id, slotId: w.dep.eur, pax: [{ paxTypeId: DV, qty: 1 }] })); ok(r.ok === true, `load: ${fmt(r)}`);
    const v = R(rtp({ ...R(r.value), cabinTypeId: w.ty.MST })); eq([v.ok, v.code, R(v.details).reason ?? v.message], [false, "VALIDATION", "FX_RATE_MISSING"], "ไม่มีอัตรา");
    eq(await coreCell(w.PEUR, w.dep.eur ?? "", w.ty.MST ?? "", DV, { injectRate: true }), `100000:RETAIL:${w.pr.eurMst}`, "ใส่อัตรา");
    eq(await coreCell(w.PUSD, w.dep.usd ?? "", w.ty.MST ?? "", w.PUSD.pt.DIVER ?? ""), `110000:RETAIL:${w.pr.usdMst}`, "USD");
  });
  await st("PC-4", "M3 จริงในแกน: OLDT (ไม่มีแถว) ⇒ PRICE_MISSING แม้มีแถวไม่ระบุเคบิน 1,500,000 · SEA นอกฤดู/รอบอื่น ⇒ PRICE_MISSING · แถว THB บนสินค้า USD (DLX) ⇒ PRICE_MISSING · CHILD ของ PCH ได้ราคาจากแกน (เด็ก %)", async () => {
    const w = world(); const DV = w.P1.pt.DIVER ?? "";
    eq([await coreCell(w.P1, w.dep.d1 ?? "", w.ty.OLDT ?? "", DV), await coreCell(w.P1, w.dep.d1 ?? "", w.ty.SEA ?? "", DV), await coreCell(w.PUSD, w.dep.usd ?? "", w.ty.DLX ?? "", w.PUSD.pt.DIVER ?? "")], ["MISSING", "MISSING", "MISSING"], "ไม่มีราคา");
    const ch = await coreCell(w.PCH, w.dep.ch ?? "", w.ty.MST ?? "", w.PCH.pt.CHILD ?? ""); ok(/^\d+:RETAIL:/.test(ch) && ch !== `3890000:RETAIL:${w.pr.chMst}`, `CHILD: ${ch}`); INFO.push(`PC-4 CHILD ของ PCH จากแกน = ${ch}`);
  });
  await st("PC-5", "ฟิกซ์เจอร์รอบ: D1 (ผัง cur) แถวเตียง 14 · BLOCKED 1 · capacity 13 · รอบ DN (ผัง next) 18 · BLOCKED 0 · เรือใหญ่ 62 · BLOCKED 2 · รอบนับที่นั่งไม่มีแถว", async () => {
    const w = world(); const c = async (id: string) => (await q<{ t: number; b: number }>(`SELECT count(*)::int t, count(*) FILTER (WHERE status = 'BLOCKED')::int b FROM "TripUnit" WHERE "departureId" = $1`, [id]))[0];
    eq([await c(w.dep.d1 ?? ""), await c(w.dep.dn ?? ""), await c(w.dep.big ?? ""), await c(w.dep.seat ?? "")], [{ t: 14, b: 1 }, { t: 18, b: 0 }, { t: 62, b: 2 }, { t: 0, b: 0 }], "แถว");
  });
  groupLine("PC");

  // ═══════════════ V VM สินค้า ═══════════════
  section("V", "loadLiveaboardProductVM (SN-1 · D5 D6 D7 D8 D4)");
  await st2("V-1", "D5: product {id productType status currency sourceKind vesselId} ตรงฐาน · vessel {id code status hasResource}", async () => {
    const w = world(); const b = await vm(w.P1); const p = R(b.product), v = R(b.vessel);
    eq([p.id, p.productType, p.status, p.currency, p.sourceKind, p.vesselId], [w.P1.id, "LIVEABOARD", "DRAFT", "THB", "OWN", w.V1.id], "product");
    eq([v.id, v.code, v.status, v.hasResource], [w.V1.id, w.V1.code, "ACTIVE", true], "vessel");
  });
  await st2("V-2", "ผังใช้อยู่/รอเริ่ม: current = v2 (เริ่ม −60 วัน · 7 เคบิน 14 เตียง ขายได้ 13) · next = v3 (+90 วัน · 8 เคบิน 18 เตียง) · v1 RETIRED และ v4 ร่าง ไม่ถูกเลือก", async () => {
    const w = world(); const v = R((await vm(w.P1)).vessel);
    eq([verOf(v.current), verOf(v.next)], [verExp(w.cur), verExp(w.next)], "current/next");
  });
  await st2("V-3", "D8 ประเภท → เคบิน/เตียงในผัง: MST 1/2 · 1/2 · DLX 2/4 · 2/4 · STD 2/4 · 3/6 · OLDT 1/2 · 0/0 · FAM 0/0 · 1/4 · SEA 1/2 · 1/2 · ประเภทของเรือลำอื่น (OTHV) ไม่อยู่ · DRF (ผังร่าง) ไม่มีเคบินนับ", async () => {
    const w = world(); const b = await vm(w.P1);
    const got = ["MST", "DLX", "STD", "OLDT", "FAM", "SEA"].map((k) => [k, ...counts(typeRow(b, w.ty[k] ?? ""), "inCurrent"), ...counts(typeRow(b, w.ty[k] ?? ""), "inNext"), typeRow(b, w.ty[k] ?? "") ? "มี" : "ไม่มี"]);
    eq(got, [["MST", 1, 2, 1, 2, "มี"], ["DLX", 2, 4, 2, 4, "มี"], ["STD", 2, 4, 3, 6, "มี"], ["OLDT", 1, 2, 0, 0, "มี"], ["FAM", 0, 0, 1, 4, "มี"], ["SEA", 1, 2, 1, 2, "มี"]], "ประเภท");
    eq([typeRow(b, w.ty.OTHV ?? "") ? "มี" : "ไม่มี", [...counts(typeRow(b, w.ty.DRF ?? ""), "inCurrent"), ...counts(typeRow(b, w.ty.DRF ?? ""), "inNext")]], ["ไม่มี", [0, 0, 0, 0]], "OTHV/DRF");
  });
  await st2("V-4", "ราคาประเภทสำหรับปุ่ม \"ใช้ราคาประเภท\" (B2 #1): MST basePriceMinor 3,890,000 THB · OLDT null · STD (ใช้ร่วม) vesselId null", async () => {
    const w = world(); const b = await vm(w.P1);
    eq([R(typeRow(b, w.ty.MST ?? "")).basePriceMinor, R(typeRow(b, w.ty.MST ?? "")).currency, R(typeRow(b, w.ty.OLDT ?? "")).basePriceMinor ?? null, R(typeRow(b, w.ty.STD ?? "")).vesselId ?? null], [3_890_000, "THB", null, null], "ราคาประเภท");
  });
  await st2("V-5", "paxTypes ของสินค้า: DIVER NONDIVER active · OLD (ปิด) active false หรือไม่อยู่", async () => {
    const w = world(); const ps = asArr((await vm(w.P1)).paxTypes);
    eq(sorted(ps.filter((x) => x.active !== false).map((x) => `${String(x.id)}:${String(x.code)}`)), sorted([`${w.P1.pt.DIVER}:DIVER`, `${w.P1.pt.NONDIVER}:NONDIVER`]), "active");
    ok(!ps.some((x) => x.id === w.P1.pt.OLD && x.active !== false), "OLD ต้องไม่ active");
  });
  await st2("V-6", "D6 คำเตือนจากฐาน: P1 = [CABIN_PRICES_OTHER_VESSEL n 1] เท่านั้น · เรือไม่ผูกทรัพยากร ⇒ VESSEL_NO_RESOURCE · เรือมีแต่ผังร่าง ⇒ NO_PUBLISHED_PLAN · ไม่มีคำเตือนอื่นปน", async () => {
    const w = world(); const ws = (b: Rec) => sorted(asArr(b.warnings).map((x) => `${String(x.code)}${x.n !== undefined && x.n !== null ? `:${String(x.n)}` : ""}`));
    eq([ws(await vm(w.P1)), ws(await vm(w.PNR)).map((x) => x.split(":")[0]), ws(await vm(w.PNP)).map((x) => x.split(":")[0])], [["CABIN_PRICES_OTHER_VESSEL:1"], ["VESSEL_NO_RESOURCE"], ["NO_PUBLISHED_PLAN"]], "คำเตือน");
  });
  await st2("V-7", "D7 ตัวเลือกเรือ: เรือ ACTIVE ของหน่วยนี้ทุกลำ (V1 V2 VNR VNP VBIG VSM) · ไม่มีเรือเก็บแล้ว/หน่วย A2/ร้าน B · V2 (ผังเดียวเป็นผังอนาคต) current null next = v1 ของ V2 · VNR hasResource false · VNP current null next null", async () => {
    const w = world(); const ch = asArr((await vm(w.P1)).vesselChoices); const by = (id: string) => ch.find((x) => x.id === id);
    eq(sorted(ch.map((x) => String(x.id))), sorted([w.V1.id, w.V2.id, w.VNR.id, w.VNP.id, w.VBIG.id, w.VSM.id]), "ชุดเรือ");
    eq([verOf(R(by(w.V2.id)).current), verOf(R(by(w.V2.id)).next), R(by(w.VNR.id)).hasResource, verOf(R(by(w.VNP.id)).current), verOf(R(by(w.VNP.id)).next), verOf(R(by(w.V1.id)).current)], [null, verExp(w.v2plan), false, null, null, verExp(w.cur)], "รายลำ");
  });
  await st2("V-8", "สินค้า Liveaboard ไม่ผูกเรือ (โหมดนับที่นั่ง): vessel null · priceGaps [] · ตัวเลือกเรือมี (ผูกได้) · ไม่ล้ม", async () => {
    const w = world(); const b = await vm(w.PSEAT); eq([b.vessel ?? null, gapsOf(b), asArr(b.vesselChoices).length > 0, R(b.product).vesselId ?? null], [null, [], true, null], "ไม่ผูกเรือ");
  });
  await st2("V-9", "OC-2 สินค้าทัวร์ ⇒ BAD_STATE หรือ ok + vessel null (ไม่ throw · ไม่มีตัวเลือกเรือที่ผูกได้ก็ได้) · เรือ ARCHIVED ที่ผูกอยู่ (B8 #1) ⇒ ok · vessel.status ARCHIVED", async () => {
    const w = world(); const r = await callR("loadLiveaboardProductVM", OA(), { unitId: uA, productId: w.PTOUR.id });
    ok((r.ok === false && r.code === "BAD_STATE") || (r.ok === true && (body(r).vessel ?? null) === null), `ทัวร์: ${fmt(r)}`);
    eq(R((await vm(w.PAR)).vessel).status, "ARCHIVED", "เรือเก็บแล้ว");
  });
  await st2("V-10", "D4 fxMissing (อ่านค่าตั้งจริง): THB false · USD (มีอัตรา) false · EUR (ไม่มีอัตรา) true · ตั้งอัตรา EUR แล้วอ่านใหม่ ⇒ false (ไม่แคช) · คืนค่าตั้ง", async () => {
    const w = world(); eq([(await vm(w.P1)).fxMissing, (await vm(w.PUSD)).fxMissing, (await vm(w.PEUR)).fxMissing], [false, false, true], "ก่อน");
    await setS(tA, "oa", [{ key: "trips.fx.rates", scope: "UNIT", scopeId: uA, value: [FX_USD, { currency: "EUR", rateMicros: 39_000_000 }] }]);
    try { eq((await vm(w.PEUR)).fxMissing, false, "หลังตั้งอัตรา EUR"); } finally { await setS(tA, "oa", [{ key: "trips.fx.rates", scope: "UNIT", scopeId: uA, value: [FX_USD] }]); }
  });
  await st2("V-11", "อ่านอย่างเดียว: ระหว่างเรียก VM ไม่มี INSERT/UPDATE/DELETE/FOR UPDATE/advisory lock ใน SQL ที่ออกจริง · ตัวควบคุม: ตัวนับ SQL เห็นคำสั่ง (> 0)", async () => {
    const w = world(); const s = await sqlCount(() => vm(w.P1)); ok(s.n > 0, "ตัวนับไม่เห็น SQL (ตัวควบคุม)"); eq(writesIn(s.log).map((x) => x.slice(0, 80)), [], "คำสั่งเขียน");
  });
  await st2("V-12", "จำนวน SQL ไม่ขึ้นกับขนาดเรือ: VM เรือใหญ่ (30 เคบิน 6 ประเภท) = เรือเล็ก (3 เคบิน 2 ประเภท)", async () => {
    const w = world(); await vm(w.PSM); const a = await sqlCount(() => vm(w.PSM)), b = await sqlCount(() => vm(w.PBIG)); INFO.push(`V-12 SQL เรือเล็ก ${a.n} · เรือใหญ่ ${b.n}`); ok(a.n > 0, "ตัวนับไม่เห็น SQL (ตัวควบคุม)");
    eq(b.n, a.n, "จำนวน SQL");
  });
  groupLine("V");

  // ═══════════════ G ช่องโหว่ราคา (Q3) ═══════════════
  section("G", "priceGaps = คู่ (ประเภทเคบิน × ประเภทผู้เดินทาง active) ที่ไม่มีราคาฐาน · \"ทุกคน\" ครอบทุกประเภท (มติรอบ 4 Q3 · SN-2)");
  const gp = (w: World, k: string, pax: string) => `${w.ty[k]}/${w.P1.pt[pax]}`;
  await st2("G-1", "ชุดเต็มของ P1 = {FAM×ไม่ดำน้ำ · OLDT×นักดำน้ำ · OLDT×ไม่ดำน้ำ · SEA×นักดำน้ำ · SEA×ไม่ดำน้ำ} พอดี", async () => {
    const w = world(); eq(gapsOf(await vm(w.P1)), sorted([gp(w, "FAM", "NONDIVER"), gp(w, "OLDT", "DIVER"), gp(w, "OLDT", "NONDIVER"), gp(w, "SEA", "DIVER"), gp(w, "SEA", "NONDIVER")]), "priceGaps");
  });
  await st2("G-2", "ช่อง \"ทุกคน\" ครอบทุกประเภท: MST (มีแค่แถวทุกคน) และ DLX (ทุกคน + ไม่ดำน้ำ) ไม่มีช่องโหว่", async () => {
    const w = world(); const g = gapsOf(await vm(w.P1)); eq(g.filter((x) => x.startsWith(`${w.ty.MST}/`) || x.startsWith(`${w.ty.DLX}/`)), [], "MST/DLX");
  });
  await st2("G-3", "กรณีนิยามเดิมนับผิด #1 — ไม่มีช่องทุกคนแต่ตั้งครบทุกประเภท (STD นักดำน้ำ + ไม่ดำน้ำ) ⇒ ไม่ใช่ช่องโหว่", async () => {
    const w = world(); eq(gapsOf(await vm(w.P1)).filter((x) => x.startsWith(`${w.ty.STD}/`)), [], "STD");
  });
  await st2("G-4", "กรณีนิยามเดิมนับผิด #2 — มีราคาฐานบางประเภท (FAM นักดำน้ำเท่านั้น) ⇒ ช่องโหว่เฉพาะ FAM×ไม่ดำน้ำ (ไม่ใช่ทั้งประเภท และไม่ใช่ศูนย์)", async () => {
    const w = world(); eq(gapsOf(await vm(w.P1)).filter((x) => x.startsWith(`${w.ty.FAM}/`)), [gp(w, "FAM", "NONDIVER")], "FAM");
  });
  await st2("G-5", "ราคาฤดู/รายรอบอย่างเดียวไม่ครอบ (SEA มีแถวฤดู + แถวรอบ DD ⇒ ช่องโหว่ทั้งสองประเภท) · แถวไม่ระบุเคบิน (1,500,000) ไม่ครอบ OLDT", async () => {
    const w = world(); const g = gapsOf(await vm(w.P1));
    eq([g.filter((x) => x.startsWith(`${w.ty.SEA}/`)), g.filter((x) => x.startsWith(`${w.ty.OLDT}/`))], [sorted([gp(w, "SEA", "DIVER"), gp(w, "SEA", "NONDIVER")]), sorted([gp(w, "OLDT", "DIVER"), gp(w, "OLDT", "NONDIVER")])], "SEA/OLDT");
  });
  await st2("G-6", "ประเภทผู้เดินทางที่ปิด (OLD) ไม่นับ · ประเภทเคบินของเรือลำอื่นที่มีแถวราคา (OTHV) / ผังร่าง (DRF) ไม่อยู่ในช่องโหว่", async () => {
    const w = world(); const g = gapsOf(await vm(w.P1));
    eq([g.some((x) => x.endsWith(`/${w.P1.pt.OLD}`)), g.some((x) => x.startsWith(`${w.ty.OTHV}/`)), g.some((x) => x.startsWith(`${w.ty.DRF}/`))], [false, false, false], "ไม่นับ");
  });
  await st2("G-7", "แถวสกุลอื่นไม่ครอบ: สินค้า USD มีแถว DLX ทุกคนเป็น THB ⇒ DLX×นักดำน้ำ/ไม่ดำน้ำ เป็นช่องโหว่ · MST (แถว USD) ไม่ใช่", async () => {
    const w = world(); const g = gapsOf(await vm(w.PUSD)); const pu = (k: string, pax: string) => `${w.ty[k]}/${w.PUSD.pt[pax]}`;
    eq([g.includes(pu("DLX", "DIVER")), g.includes(pu("DLX", "NONDIVER")), g.some((x) => x.startsWith(`${w.ty.MST}/`))], [true, true, false], "USD");
  });
  await st2("G-8", "คิดสดจากฐาน: setPrice แถวฐานทุกคนของ SEA ⇒ ช่องโหว่ SEA หายทั้งสอง · ลบแถวแล้ว ⇒ กลับมา (ไม่แคช)", async () => {
    const w = world(); const f = PRS?.setPrice as AnyFn;
    const r = R(await f({ tenantId: tA, unitId: uA, channel: "COUNTER", actor: { kind: "STAFF", userId: U.oa }, now: new Date(), locale: "th" }, { productId: w.P1.id, cabinTypeId: w.ty.SEA, currency: "THB", amountMinor: 3_000_000 })); ok(r.ok === true, `setPrice: ${fmt(r)}`);
    try { eq(gapsOf(await vm(w.P1)).filter((x) => x.startsWith(`${w.ty.SEA}/`)), [], "หลังตั้งราคา"); }
    finally { await pool.query(`DELETE FROM "TripPrice" WHERE "productId" = $1 AND "cabinTypeId" = $2 AND "seasonId" IS NULL AND "departureId" IS NULL`, [w.P1.id, w.ty.SEA]); }
    eq(gapsOf(await vm(w.P1)).filter((x) => x.startsWith(`${w.ty.SEA}/`)).length, 2, "หลังลบ");
  });
  groupLine("G");

  // ═══════════════ P previewCabinPrices ═══════════════
  section("P", "previewCabinPrices (SN-3 · D3) — ทุกช่องเทียบผลแกนจริง (loadPricingInput + resolveTripPrice ต่อช่อง)");
  const curTypes = (w: World) => ["MST", "DLX", "STD", "OLDT", "SEA"].map((k) => w.ty[k] ?? "");
  const nextTypes = (w: World) => ["MST", "DLX", "STD", "FAM", "SEA"].map((k) => w.ty[k] ?? "");
  await st2("P-1", "รอบ D1 (ผัง cur · ไม่ใช่ฤดู): ทุกช่อง = แกนจริง (ราคาฐาน · ทุกคน/ต่อประเภท) · currency THB · fxMissing false · deckPlanVersionId = cur · departureId ตรง", async () => {
    const w = world(); const b = await pv(w.dep.d1 ?? "");
    eq([b.departureId, b.currency, b.fxMissing, b.deckPlanVersionId], [w.dep.d1, "THB", false, w.cur.versionId], "หัว"); eq(cellsOf(b), await corePreview(w.P1, w.dep.d1 ?? "", curTypes(w)), "ช่อง");
  });
  await st2("P-2", "รอบในฤดู: ทุกช่อง = แกนจริง (MST SEASON 4,290,000 · SEA SEASON 3,000,000 · DLX/STD ใช้ฐาน)", async () => {
    const w = world(); const b = await pv(w.dep.ds ?? ""); const exp = await corePreview(w.P1, w.dep.ds ?? "", curTypes(w));
    eq(cellsOf(b), exp, "ช่อง"); ok((exp[w.ty.SEA ?? ""] ?? []).every((c) => c.includes(":SEASON:")), `oracle SEA ฤดู: ${fmt(exp[w.ty.SEA ?? ""])}`);
  });
  await st2("P-3", "รอบที่มีราคาเฉพาะรอบ: STD นักดำน้ำ DEPARTURE 2,990,000 · SEA DEPARTURE 3,100,000 — ทุกช่อง = แกนจริง", async () => {
    const w = world(); eq(cellsOf(await pv(w.dep.dd ?? "")), await corePreview(w.P1, w.dep.dd ?? "", curTypes(w)), "ช่อง");
  });
  await st2("P-4", "เคบินไม่มีราคา ⇒ {missing:true} (M3 · ไม่ใช้แถวไม่ระบุเคบิน 1,500,000): OLDT ทั้งสองประเภท · SEA นอกฤดู · ไม่มี unitMinor ในช่องที่ขาด", async () => {
    const w = world(); const b = await pv(w.dep.d1 ?? ""); const row = (k: string) => asArr(asArr(b.rows).find((r) => r.cabinTypeId === w.ty[k])?.cells);
    eq([row("OLDT").map((c) => [c.missing, c.unitMinor ?? null]), row("SEA").map((c) => [c.missing, c.unitMinor ?? null])], [[[true, null], [true, null]], [[true, null], [true, null]]], "ช่องขาด");
  });
  await st2("P-5", "แถว = ประเภทในผังของรอบ: รอบ DN (ผัง next) มี FAM (นักดำน้ำ 4,500,000 · ไม่ดำน้ำ missing) ไม่มี OLDT · รอบ D1 ไม่มี FAM · deckPlanVersionId = next", async () => {
    const w = world(); const bn = await pv(w.dep.dn ?? ""), b1 = await pv(w.dep.d1 ?? "");
    eq([sorted(Object.keys(cellsOf(bn))), sorted(Object.keys(cellsOf(b1))), bn.deckPlanVersionId], [sorted(nextTypes(w)), sorted(curTypes(w)), w.next.versionId], "แถว");
    eq(cellsOf(bn), await corePreview(w.P1, w.dep.dn ?? "", nextTypes(w)), "ช่อง");
  });
  await st2("P-6", "สินค้า USD (มีอัตรา): currency USD · fxMissing false · MST 110,000 · DLX (มีแต่แถว THB) missing — ทุกช่อง = แกนจริง", async () => {
    const w = world(); const b = await pv(w.dep.usd ?? ""); eq([b.currency, b.fxMissing], ["USD", false], "หัว"); eq(cellsOf(b), await corePreview(w.PUSD, w.dep.usd ?? "", curTypes(w)), "ช่อง");
  });
  await st2("P-7", "สินค้า EUR ไม่มีอัตรา (B7 #3): fxMissing true · ยังส่งราคา EUR (MST 100,000) = แกนจริงเมื่อมีอัตรา · ไม่ล้มทั้งตาราง", async () => {
    const w = world(); const b = await pv(w.dep.eur ?? ""); eq([b.currency, b.fxMissing], ["EUR", true], "หัว"); eq(cellsOf(b), await corePreview(w.PEUR, w.dep.eur ?? "", curTypes(w), { injectRate: true }), "ช่อง");
  });
  await st2("P-8", "ช่อง = ประเภทผู้เดินทาง active เท่านั้น (OLD ปิด ⇒ ไม่มีช่อง) · ทุกแถวมีครบสองประเภท", async () => {
    const w = world(); const b = await pv(w.dep.d1 ?? ""); const want = sorted([w.P1.pt.DIVER ?? "", w.P1.pt.NONDIVER ?? ""]);
    eq(asArr(b.rows).map((r) => sorted(asArr(r.cells).map((c) => String(c.paxTypeId)))), asArr(b.rows).map(() => want), "ช่องต่อแถว");
  });
  await st2("P-9", "ประเภทผู้เดินทาง ADULT/CHILD: ช่อง CHILD = แกนจริง (เด็ก % จาก ADULT ของเคบิน — ไม่คิดซ้ำเอง)", async () => {
    const w = world(); eq(cellsOf(await pv(w.dep.ch ?? "")), await corePreview(w.PCH, w.dep.ch ?? "", curTypes(w)), "ช่อง");
  });
  await st2("P-10", "คิดสด: แก้ราคาฐาน MST ทุกคนเป็น 3,990,000 ด้วย setPrice ⇒ preview รอบ D1 ตามทันที = แกนจริง · คืนค่าเดิม", async () => {
    const w = world(); const f = PRS?.setPrice as AnyFn; const sc = { tenantId: tA, unitId: uA, channel: "COUNTER", actor: { kind: "STAFF", userId: U.oa }, now: new Date(), locale: "th" };
    ok(R(await f(sc, { productId: w.P1.id, cabinTypeId: w.ty.MST, currency: "THB", amountMinor: 3_990_000 })).ok === true, "setPrice");
    try { const b = await pv(w.dep.d1 ?? ""); const c = cellsOf(b)[w.ty.MST ?? ""] ?? []; ok(c.every((x) => x.includes("=3990000:RETAIL:")), `MST: ${fmt(c)}`); eq(cellsOf(b), await corePreview(w.P1, w.dep.d1 ?? "", curTypes(w)), "ช่อง"); }
    finally { await pool.query(`UPDATE "TripPrice" SET "amountMinor" = 3890000 WHERE id = $1`, [w.pr.mstAll]); }
  });
  await st2("P-11", "อ่านอย่างเดียว: ไม่มี INSERT/UPDATE/DELETE/FOR UPDATE/advisory lock · แถวเตียง/ราคา/ตัวนับรอบไม่เปลี่ยน", async () => {
    const w = world(); const snap = async () => q(`SELECT (SELECT count(*)::int FROM "TripPrice" WHERE "tenantId" = $1) p, (SELECT string_agg(status, ',' ORDER BY id) FROM "TripUnit" WHERE "departureId" = $2) u, (SELECT row(capacity, sold, held, reserved, version)::text FROM "TripDeparture" WHERE id = $2) d`, [tA, w.dep.d1]);
    const s0 = await snap(); const s = await sqlCount(() => pv(w.dep.d1 ?? "")); ok(s.n > 0, "ตัวนับไม่เห็น SQL"); eq(writesIn(s.log).map((x) => x.slice(0, 80)), [], "คำสั่งเขียน"); eq(await snap(), s0, "ฐาน");
  });
  await st2("P-12", "OC-4 รอบนับที่นั่ง (สินค้าไม่ผูกเรือ) ⇒ ok rows [] หรือ BAD_STATE · ไม่ throw", async () => {
    const w = world(); const r = await callR("previewCabinPrices", OA(), { unitId: uA, departureId: w.dep.seat }); ok((r.ok === true && asArr(body(r).rows).length === 0) || (r.ok === false && r.code === "BAD_STATE"), `ได้ ${fmt(r)}`);
  });
  await st2("P-13", "เรือใหญ่ 6 ประเภท = แกนจริงทุกช่อง · จำนวน SQL ≤ เรือเล็ก 2 ประเภท + 2 (ใบ §3.2: โหลดอินพุตราคาครั้งเดียว ไม่โหลดต่อช่อง)", async () => {
    const w = world(); const types = await q<{ t: string }>(`SELECT DISTINCT "cabinTypeId" t FROM "VesselCabin" WHERE "versionId" = $1`, [w.big.versionId]);
    eq(cellsOf(await pv(w.dep.big ?? "")), await corePreview(w.PBIG, w.dep.big ?? "", types.map((x) => x.t)), "ช่อง");
    const a = await sqlCount(() => pv(w.dep.sm ?? "")), b = await sqlCount(() => pv(w.dep.big ?? "")); INFO.push(`P-13 SQL preview เรือเล็ก ${a.n} · เรือใหญ่ ${b.n}`); ok(b.n <= a.n + 2, `เรือใหญ่ ${b.n} > เรือเล็ก ${a.n} + 2`);
  });
  groupLine("P");

  // ═══════════════ D ผัง/เตียงของรอบ ═══════════════
  section("D", "loadDepartureBerthVM (SN-4 · D1)");
  const itemOf = (b: Rec, id: string) => asArr(b.items).find((x) => x.departureId === id);
  const bt = (it: Rec | undefined, typeId: string) => { const x = asArr(it?.byType).find((y) => y.cabinTypeId === typeId); return x ? [Number(x.cabins), Number(x.berths), Number(x.blocked)] : null; };
  await st2("D-1", "รอบ D1: vesselId deckPlanVersionId version(2) · เตียง ทั้งหมด 14 ขายได้ 13 ปิด 1 · ต่อประเภท MST 1/2/0 · DLX 2/4/0 · STD 2/4/1 · OLDT 1/2/0 · SEA 1/2/0", async () => {
    const w = world(); const it = R(itemOf(await bvm([w.dep.d1 ?? ""]), w.dep.d1 ?? "")); const be = R(it.berths);
    eq([it.vesselId, it.deckPlanVersionId, Number(it.version), Number(be.total), Number(be.sellable), Number(be.blocked)], [w.V1.id, w.cur.versionId, 2, 14, 13, 1], "หัว");
    eq(["MST", "DLX", "STD", "OLDT", "SEA"].map((k) => bt(it, w.ty[k] ?? "")), [[1, 2, 0], [2, 4, 0], [2, 4, 1], [1, 2, 0], [1, 2, 0]], "ต่อประเภท"); eq(asArr(it.byType).length, 5, "จำนวนประเภท");
  });
  await st2("D-2", "นับจาก TripUnit จริง (ไม่ใช่ตัวเลขของผัง): ปิดเตียง DLX 1 แถวตรงฐาน ⇒ ปิด 2 ขายได้ 12 · DLX 2/4/1 · คืนสถานะ", async () => {
    const w = world(); const u = (await q<{ id: string }>(`SELECT tu.id FROM "TripUnit" tu JOIN "VesselCabin" c ON c.id = tu."cabinId" WHERE tu."departureId" = $1 AND c."cabinTypeId" = $2 AND tu.status = 'FREE' ORDER BY tu.id LIMIT 1`, [w.dep.d1, w.ty.DLX]))[0]?.id;
    await pool.query(`UPDATE "TripUnit" SET status = 'BLOCKED' WHERE id = $1`, [u]);
    try { const it = R(itemOf(await bvm([w.dep.d1 ?? ""]), w.dep.d1 ?? "")); eq([Number(R(it.berths).blocked), Number(R(it.berths).sellable), bt(it, w.ty.DLX ?? "")], [2, 12, [2, 4, 1]], "หลังปิด"); }
    finally { await pool.query(`UPDATE "TripUnit" SET status = 'FREE' WHERE id = $1`, [u]); }
  });
  await st2("D-3", "รอบ DN ชี้ผัง next: version 3 · ทั้งหมด 18 ขายได้ 18 · FAM 1/4/0 · หลายรอบในคำขอเดียว ⇒ ได้ครบทุกรอบ (D1 DS DD DN)", async () => {
    const w = world(); const b = await bvm([w.dep.d1 ?? "", w.dep.ds ?? "", w.dep.dd ?? "", w.dep.dn ?? ""]); const it = R(itemOf(b, w.dep.dn ?? ""));
    eq([Number(it.version), it.deckPlanVersionId, Number(R(it.berths).total), Number(R(it.berths).sellable), bt(it, w.ty.FAM ?? "")], [3, w.next.versionId, 18, 18, [1, 4, 0]], "DN");
    eq(sorted(asArr(b.items).map((x) => String(x.departureId))), sorted([w.dep.d1 ?? "", w.dep.ds ?? "", w.dep.dd ?? "", w.dep.dn ?? ""]), "ครบ");
  });
  await st2("D-4", "เรือใหญ่ (09c §1 · B6·B7 #4): 62 เตียง ขายได้ 60 ปิด 2 · 6 ประเภท · ผลรวม byType = ทั้งหมด", async () => {
    const w = world(); const it = R(itemOf(await bvm([w.dep.big ?? ""]), w.dep.big ?? "")); const bs = asArr(it.byType);
    eq([Number(R(it.berths).total), Number(R(it.berths).sellable), Number(R(it.berths).blocked), bs.length, bs.reduce((s, x) => s + Number(x.berths), 0), bs.reduce((s, x) => s + Number(x.cabins), 0), bs.reduce((s, x) => s + Number(x.blocked), 0)], [62, 60, 2, 6, 62, 30, 2], "เรือใหญ่");
  });
  await st2("D-5", "รอบร้าน B / หน่วย A2 / ไม่มีจริง ไม่อยู่ในผล (ไม่ล้มทั้งชุด) · OC-4 รอบนับที่นั่ง ไม่อยู่ หรือ deckPlanVersionId null + berths null", async () => {
    const w = world(); const b = await bvm([w.dep.d1 ?? "", w.dep.b ?? "", w.dep.a2 ?? "", rid("nope"), w.dep.seat ?? ""]);
    const ids = asArr(b.items).map((x) => String(x.departureId)); eq(ids.filter((x) => x !== w.dep.seat), [w.dep.d1], "รอบที่ได้");
    const s = itemOf(b, w.dep.seat ?? ""); ok(!s || ((s.deckPlanVersionId ?? null) === null && (s.berths ?? null) === null), `รอบนับที่นั่ง: ${fmt(s)}`);
  });
  await st2("D-6", "จำนวน SQL คงที่ต่อชุด: 1 รอบ = 5 รอบ (D1 DS DD DN DPAST) · อ่านอย่างเดียว", async () => {
    const w = world(); const a = await sqlCount(() => bvm([w.dep.d1 ?? ""])), b = await sqlCount(() => bvm([w.dep.d1 ?? "", w.dep.ds ?? "", w.dep.dd ?? "", w.dep.dn ?? "", w.dep.dpast ?? ""]));
    INFO.push(`D-6 SQL 1 รอบ ${a.n} · 5 รอบ ${b.n}`); ok(a.n > 0, "ตัวนับไม่เห็น SQL (ตัวควบคุม)"); eq(b.n, a.n, "จำนวน SQL"); eq(writesIn(b.log).map((x) => x.slice(0, 80)), [], "คำสั่งเขียน");
  });
  await st2("D-7", "อินพุต: departureIds ว่าง/เกิน 200/คีย์เกิน ⇒ INVALID_INPUT หรือ VALIDATION (ไม่ throw)", async () => {
    const w = world(); for (const inp of [{ unitId: uA, departureIds: [] }, { unitId: uA, departureIds: Array.from({ length: 201 }, () => w.dep.d1) }, { unitId: uA, departureIds: [w.dep.d1], extra: 1 }]) failR(await callR("loadDepartureBerthVM", OA(), inp), ["INVALID_INPUT", "VALIDATION"], `อินพุต ${fmt(inp).slice(0, 60)}`);
  });
  groupLine("D");

  // ═══════════════ S สิทธิ์ / แยกร้าน / แยกหน่วย ═══════════════
  section("S", "สิทธิ์ราคา (OC-1) · ร้าน/หน่วยอื่น · อินพุต");
  const vmR = (who: string, p: Prod, unitId = p.u) => callR("loadLiveaboardProductVM", cx(who), { unitId, productId: p.id });
  const pvR = (who: string, depId: string, unitId = uA) => callR("previewCabinPrices", cx(who), { unitId, departureId: depId });
  const noNums = (r: Rec, what: string) => { if (r.ok === false) { failR(r, ["FORBIDDEN"], what); return; } eq(priceNums(body(r)), [], `${what} มีตัวเลขราคา`); };
  await st2("S-1", "ตัวควบคุมบวก: OWNER และผู้มี trips.price.edit ⇒ VM มี basePriceMinor · preview มี unitMinor (ตัวตรวจ \"ตัวเลขราคา\" เห็นจริง)", async () => {
    const w = world(); for (const who of ["oa", "price"]) { const a = priceNums(body(await vmR(who, w.P1))), b = priceNums(body(await pvR(who, w.dep.d1 ?? ""))); ok(a.length > 0 && b.length > 0, `${who}: VM ${a.length} · preview ${b.length}`); }
  });
  await st2("S-2", "ไม่มีสิทธิ์ราคา/สินค้า/รอบเลย (มีแค่ trips.vessel.* ซึ่งดูเรือได้) ⇒ VM/preview/ผังรอบ: FORBIDDEN หรือผลไม่มีตัวเลขราคาสักตัว", async () => {
    const w = world(); noNums(await vmR("vonly", w.P1), "VM"); noNums(await pvR("vonly", w.dep.d1 ?? ""), "preview");
    const r = await callR("loadDepartureBerthVM", cx("vonly"), { unitId: uA, departureIds: [w.dep.d1] }); noNums(r, "ผังรอบ");
  });
  await st2("S-3", "STAFF ไม่มีสิทธิ์ใดเลย ⇒ FORBIDDEN ทั้งสามตัวอ่าน", async () => {
    const w = world(); failR(await vmR("none", w.P1), ["FORBIDDEN"], "VM"); failR(await pvR("none", w.dep.d1 ?? ""), ["FORBIDDEN"], "preview");
    failR(await callR("loadDepartureBerthVM", cx("none"), { unitId: uA, departureIds: [w.dep.d1] }), ["FORBIDDEN"], "ผังรอบ");
  });
  await st2("S-4", "ใบ §3.2: trips.departure.view เรียก preview + ผังรอบได้ (ok) · trips.product.view เรียก VM ได้ (ok) — ตัวเลขของสองกลุ่มนี้รอผู้คุม (OC-1 · ไม่ตรวจ)", async () => {
    const w = world(); okB(await pvR("dview", w.dep.d1 ?? ""), "dview preview"); okB(await callR("loadDepartureBerthVM", cx("dview"), { unitId: uA, departureIds: [w.dep.d1] }), "dview ผังรอบ"); okB(await vmR("pview", w.P1), "pview VM");
  });
  await st2("S-5", "ร้าน B (OWNER) ส่งสินค้า/รอบของร้าน A ⇒ NOT_FOUND (ทั้ง unitId ของ B และของ A) · ไม่มีข้อมูล A รั่ว", async () => {
    const w = world();
    for (const u of [uB, uA]) { failR(await vmR("ob", w.P1, u), ["NOT_FOUND"], `VM unit ${u === uB ? "B" : "A"}`); failR(await pvR("ob", w.dep.d1 ?? "", u), ["NOT_FOUND"], `preview unit ${u === uB ? "B" : "A"}`); }
    const r = await callR("loadDepartureBerthVM", cx("ob"), { unitId: uB, departureIds: [w.dep.d1] }); ok(r.ok === false ? r.code === "NOT_FOUND" : asArr(body(r).items).length === 0, `ผังรอบ: ${fmt(r)}`);
  });
  await st2("S-6", "แยกหน่วย: ผู้ใช้หน่วย A2 (trips.*) เรียกหน่วย A ⇒ NOT_FOUND · เรียกหน่วย A2 ด้วยสินค้า/รอบของหน่วย A ⇒ NOT_FOUND · ของหน่วยตัวเอง ⇒ ok · VM ของ A2 ไม่มีเรือของหน่วย A ในตัวเลือก", async () => {
    const w = world(); failR(await vmR("a2all", w.P1, uA), ["NOT_FOUND"], "VM หน่วย A"); failR(await vmR("a2all", w.P1, uA2), ["NOT_FOUND"], "VM สินค้า A ผ่าน A2"); failR(await pvR("a2all", w.dep.d1 ?? "", uA2), ["NOT_FOUND"], "preview รอบ A ผ่าน A2");
    const b = okB(await vmR("a2all", w.PA2), "VM ของ A2"); eq(asArr(b.vesselChoices).map((x) => String(x.id)), [w.VA2.id], "ตัวเลือกเรือ A2");
  });
  await st2("S-7", "หน่วยไม่ใช่ TRIPS ⇒ UNIT_NOT_TRIPS หรือ NOT_FOUND · อินพุตขาด productId/departureId หรือคีย์เกิน ⇒ INVALID_INPUT|VALIDATION · ไม่ throw", async () => {
    const w = world();
    const r1 = await callR("loadLiveaboardProductVM", OA(), { unitId: uS, productId: w.P1.id }); failR(r1, ["UNIT_NOT_TRIPS", "NOT_FOUND"], "หน่วย SHOP");
    failR(await callR("loadLiveaboardProductVM", OA(), { unitId: uA }), ["INVALID_INPUT", "VALIDATION"], "VM ขาด productId");
    failR(await callR("previewCabinPrices", OA(), { unitId: uA, departureId: w.dep.d1, x: 1 }), ["INVALID_INPUT", "VALIDATION"], "preview คีย์เกิน");
  });
  groupLine("S");

  // ═══════════════ E ปิดท้าย ═══════════════
  section("E", "ปิดท้าย");
  await st("E-1", "[net] ไม่มีการยิงเครือข่ายออก", () => eq(NET, [], "กับดัก"));
  await st("E-2", "[db] ลบร้านชั่วคราว ⇒ ไม่เหลือร้าน/Vessel*/TripPrice/TripUnit/ผู้ใช้ของชุด", async () => {
    const ids = [...tenantIds]; await cleanupTenants(ids); await cleanupUsers();
    eq(await n1(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]), 0, "ร้านค้าง");
    for (const t of ["Vessel", "VesselCabinType", "VesselBerth", "TripPrice", "TripUnit", "TripDeparture", "TripProduct"]) eq(await n1(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [ids]), 0, `${t} ค้าง`);
    eq(await n1(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]), 0, "ผู้ใช้ค้าง"); tenantIds.length = 0;
  });
  groupLine("E");
  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : 0;
} catch (e) {
  record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e)); exitCode = 1;
} finally {
  try { if (tenantIds.length) await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ ลบร้านชั่วคราว: ${errMsg(e)}`); }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  try { await qcPrisma.$disconnect(); } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
if (INFO.length) console.log(`\nข้อมูล:\n${INFO.map((x) => `  · ${x}`).join("\n")}`);
console.log(`\n===== QC TRIPS L1.3 b · ตัวอ่านจอ Liveaboard (VM สินค้า · ช่องโหว่ราคา · previewCabinPrices · ผังรอบ) =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
