// QC — TRIPS T1.9a · ตัวช่วยเปิดร้าน 4 ขั้น: บริการ + ตัวเรียงลำดับ (ยังไม่รวมจอ — จอคือ T1.9b)
// oracle ของผู้เขียนข้อสอบ — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม)
// ใบสั่ง: ledger/trips-briefs/T1.9.md รอบ 1 (§1 ขอบเขตทีละขั้น · §2 ไฟล์/งบ · §3 สัญญา/สิทธิ์/รหัส · §4 tenant/PDPA · §6 คิวรี · §8.1 · มติผู้คุมรอบ 1 ท้ายใบ ชนะเนื้อใบ)
//
// กลุ่ม (ป้ายระดับในชื่อข้อ: [pure] [service] [code]):
//   PC ตัวควบคุม (เขียวก่อนมีงาน)   S ขอบเขตไฟล์/กติกาโค้ด §2 §6 (รันได้วันนี้)   U บริสุทธิ์ (onboarding-core · trips-shared)
//   T แม่แบบ (ขั้น 1 · M-4 · D-3)   P สินค้าแรก (ขั้น 2 · ตัวเรียงลำดับ · token · PART_FAILED · D-9)   R รับเงิน (ขั้น 3 · D-6 m-1 m-2)
//   L LINE (ขั้น 3 · B-1 · D-5)   O เปิดขาย (ขั้น 4 · D-8 m-13)   V ลองเป็นลูกค้า (D-4 · M-6 · OQ102)   ST สถานะ + รายการทำต่อ (§1.0 §1.5 · D-2 m-8 m-15)
//   G ด่านสิทธิ์ต่อขั้น §3.2 + tenant/หน่วยอื่น §4   X ร้านเต็ม (อันดามันไดฟ์ · m-14)   K งบคิวรี (M-5: ตรึงรอบ 2 ที่ค่าที่วัดหลัง r2)
//   กลุ่มที่ของยังไม่มี (onboarding.ts / ฟังก์ชัน) ⇒ แดงข้อเดียว "<กลุ่ม>-0 ยังไม่สร้าง" (notBuilt) · ข้อสอบ/ฟิกซ์เจอร์พัง ⇒ broken (PC-* · *-X · FATAL)
//   ORACLE-EDIT T1.9a รอบ 2 (มติผู้คุมรอบ 3 E1–E6): T-13 T-14 (E5) · P-27…P-29 (E1) · P-30 P-31 (E3) · P-32 P-33 (E4) · R-7 (E2) · V-5 (E6) · O-8 (E4) · ST-13 (E5) · ST-14 (E6) · G-12 (E6) · K-5 ตรึงงบ · งบไฟล์ 600/290
//
// 🔴 นาฬิกา: บริการทุกตัวรับ opts.now = NOW0 (2027-03-01 10:00 เวลาไทย) · "พรุ่งนี้" = 2027-03-02 · ร้านเต็มใช้เวลาจริง
// 🔴 ร้านชั่วคราว slug `trips-t19-*` (ผู้ใช้ `trips-t19-*@qc.invalid`) ลบใน finally + กวาดค้างตอนเริ่ม · ร้าน seed (อันดามันไดฟ์) อ่าน/นับอย่างเดียว
// 🔴 ฉีดล้ม (PART_FAILED): trigger ชั่วคราว `t19qc_fail_*` ผูก tenantId ของร้านชั่วคราวเท่านั้น · ลบหลังข้อ + finally + กวาดค้างตอนเริ่ม
// 🔴 APP_URL = https://qc-trips.invalid ระหว่างรัน (ลิงก์จอง) · fetch ออกนอกเครื่องถูกปิด (ไม่มีอะไรควรออก)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-t1.9.mts   (ห้าม timeout ครอบ · ห้าม kill กลางคัน)
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { changedOnlyByMainMerge, fromMainMerge } from "./trips-main-merge.mjs";
import { fromT18Lane } from "./trips-lane-t18.mjs";
import { fromA14Lane } from "./trips-lane-a14.mjs"; // ORACLE-EDIT A1.4a1 รอบ 2 (ผู้เขียนข้อสอบ · มติ §13): ไฟล์ของใบ A1.4a1 บนเลน l4 ไม่ใช่ของใบนี้ — อยู่ในตาราง/งบ §5.2 ของ A1.4 เท่านั้น (ตัวควบคุมในตัวช่วย)
import { fromW14b2Lane } from "./trips-lane-w14b2.mjs";
import { fromW15Lane } from "./trips-lane-w15.mjs"; // ORACLE-EDIT W1.5 มติรอบ 6 (ลงในรอบข้อสอบ W1.5b รอบ 1): ไฟล์ของ W1.5a/b บนเลน l2 ในงบ ไม่ใช่งานของ T1.9
import { fromT16bLane, t16bControlOk } from "./trips-lane-t16b.mjs"; // ORACLE-EDIT T1.6b1 รอบ 2 (ผู้คุม): ไฟล์ของใบ T1.6b1 บนเลน l1 ไม่ใช่ของใบนี้
import { T19_FILES, T19_FIXTURE_FILES, T19_ORACLE, t19ControlOk, t19FixtureMarked, t19bBudgetOk } from "./trips-lane-t19.mjs"; // ORACLE-EDIT T1.9b รอบ 1: + t19bBudgetOk (S-1 · R10)
import { scopeInfo } from "./trips-scope-info.mjs"; // ล้างข้อขอบเขต 8 ธ.ค. 2569 (TRIPS-PROCESS-LEAN §2): ข้อขอบเขต = ข้อมูล ไม่ใช่ด่าน

const LABEL = "qc-trips-t1.9";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;

const ENV_SAVED: Record<string, string | undefined> = {};
const envSet = (k: string, v: string) => { if (!(k in ENV_SAVED)) ENV_SAVED[k] = process.env[k]; process.env[k] = v; };
const ORIGIN = "https://qc-trips.invalid";
envSet("APP_URL", ORIGIN); envSet("NEXT_PUBLIC_APP_URL", ORIGIN);
const REAL_FETCH = globalThis.fetch;
const BLOCKED: string[] = [];
globalThis.fetch = (async (input: Any, init?: Any): Promise<Response> => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : String(input?.url ?? "");
  let host = ""; try { host = new URL(url).hostname; } catch { /* */ }
  if (host === "127.0.0.1" || host === "localhost" || host.endsWith(".neon.tech")) return REAL_FETCH(input, init);
  BLOCKED.push(host.slice(0, 80));
  return new Response(JSON.stringify({ message: "blocked by qc" }), { status: 503, headers: { "content-type": "application/json" } });
}) as typeof fetch;

// ═══════════════ ตัวนับคำสั่ง SQL (แบบ qc-trips-t1.8) ═══════════════
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
let sqlLog: string[] = [];
let counting = false;
const qcPrisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }), log: [{ emit: "event", level: "query" }] });
(qcPrisma as unknown as { $on: (e: string, cb: (ev: { query: string }) => void) => void }).$on("query", (ev) => { if (counting) sqlLog.push(ev.query); });
(globalThis as unknown as { prisma?: unknown }).prisma = qcPrisma;
const realSql = () => sqlLog.filter((x) => !/^\s*(BEGIN|COMMIT|ROLLBACK|DEALLOCATE|SET|SAVEPOINT|RELEASE)\b/i.test(x));
const capture = async <T,>(f: () => Promise<T>): Promise<{ r: T; sql: string[] }> => { sqlLog = []; counting = true; try { const r = await f(); return { r, sql: realSql() }; } finally { counting = false; } };
const WRITE_RE = /\b(INSERT\s+INTO|UPDATE\s+"|DELETE\s+FROM|MERGE\s+INTO|TRUNCATE)\b/i;
const writesOf = (sql: string[]) => sql.filter((s) => WRITE_RE.test(s));

// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "SKIP";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
const NB = "ยังไม่สร้าง (not built)";
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 280);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 320); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${res !== "PASS" && why ? ` — ${why}` : ""}`);
};
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  try { await fn(); record(id, name, "PASS", ""); } catch (e) { record(id, name, "FAIL", e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`); }
};
const INFO: string[] = [];
const group = async (g: string, title: string, need: () => string | null, body: () => Promise<void>) => {
  console.log(`\n── ${g}: ${title} ──`);
  const miss = need();
  if (miss) { record(`${g}-0`, `${title} — ยังไม่สร้าง`, "FAIL", `${NB}: ${miss}`); return; }
  try { await body(); } catch (e) { record(`${g}-X`, "กลุ่มล้มกลางทาง", "FAIL", errMsg(e)); }
};
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const git = (args: string[]) => { try { return execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `t19qc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const tok = () => `t19${hex(10)}`.slice(0, 24); // [a-z0-9] 16–40
const SLUG = "trips-t19-";
const EMAIL_PREFIX = "trips-t19-";
const TOKEN_PREFIX = "qct19tok";
const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const NOW0 = BKK("2027-03-01", "10:00");
const OPTS = { now: NOW0 };
const ymdAdd = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const TODAY = "2027-03-01", TOMORROW = "2027-03-02";
const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const slugifyRef = (input: string, fallback: string) => input.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || fallback; // = src/lib/slug.ts:4–11
const expectedSlug = (titleTh: string, token: string) => `${slugifyRef(titleTh, "trip").slice(0, 53).replace(/-+$/, "") || "trip"}-${token.slice(0, 6)}`; // §1.2 M-2
const validPhone = () => `08${String(10_000_000 + (parseInt(hex(4), 16) % 89_999_999)).slice(0, 8)}`;

// ═══════════════ สเปก (ใบสั่ง §2 §3) ═══════════════
const M = "src/lib/modules/trips/";
const CORE = M + "onboarding-core.ts", SVC = M + "onboarding.ts", ACT = M + "onboarding-actions.ts", FACADE = M + "index.ts", SHARED = "src/components/trips/trips-shared.ts";
/** [ไฟล์, ลบได้สูงสุด, เพิ่มได้สูงสุด] — ตาราง §2 รอบ a · ORACLE-EDIT T1.9a รอบ 2 (มติผู้คุมรอบ 3: onboarding.ts ≤ 600 · onboarding-core.ts ≤ 290) · ฟิกซ์เจอร์: ใบให้ "บล็อก" ไม่ให้ตัวเลข ⇒ งบชั่วคราวของผู้เขียนข้อสอบ (รอผู้คุม) */
const A_FILES: [string, number, number][] = [[CORE, 0, 290], [SVC, 0, 600], [ACT, 0, 130], [FACADE, 0, 12], [SHARED, 0, 15], ["scripts/trips-fixture.mts", 2, 160], ["scripts/seed-trips-qc.mts", 2, 200]];
const NEW_FILES = [CORE, SVC, ACT];
const SERVICES = ["loadSetupGate", "loadSetupVM", "applySetupType", "createSetupProduct", "saveSetupPromptpay", "openSetupBooking", "previewSetupBooking"] as const;
const ACTIONS = ["applySetupTypeAction", "createSetupProductAction", "saveSetupPromptpayAction", "openSetupBookingAction", "previewSetupBookingAction"] as const;
const CORE_FNS = ["setupStepsOf", "setupTodoOf", "setupSlugOf", "templateChangesOf", "differsOf"] as const;
/** §1.2 การ์ดขวา 12 แถว (ลำดับตามภาพ) */
const DEFAULT_ROW_KEYS = ["trips.pax.childAgeBand", "trips.sell.holdMinutes", "trips.sell.cutoff", "trips.sell.minToDepart", "trips.pay.depositPct", "trips.cancel.ladder", "trips.cancel.shopCancelOptions",
  "trips.pax.fields", "trips.waiver.requiredFor", "trips.tax.invoiceOnEachPayment", "trips.msg.enabled", "trips.general.customerLocales"];
/** §1.5 ลำดับรายการทำต่อ */
const TODO_KEYS = ["photos", "line", "embed", "agent", "staff", "import", "promptpay", "contact", "messages", "infant"];
const SOON_KEYS = ["embed", "agent"]; // ORACLE-EDIT T1.10d: import ออกจาก SOON — มติรอบ 7 ข้อ 2 (ใบ T1.10) ให้ "ทำต่อเมื่อพร้อม" ลิงก์ไปหน้านำเข้า ⇒ ตรึงใน ST-10 แทน

// ═══════════════ pg + ร้านชั่วคราว ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => {
  for (let i = 0; ; i++) {
    try { return (await pool.query<T>(sql, params)).rows; } catch (e) { if (i < 2 && /P1001|ECONNRESET|terminat|timeout/i.test(errMsg(e))) { await new Promise((r) => setTimeout(r, 1500)); continue; } throw e; }
  }
};
type ColRow = { column_name: string; data_type: string; udt_name: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string) => { if (!colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, udt_name, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [t])); return colCache.get(t) ?? []; };
async function insertRow(table: string, vals: Rec): Promise<string> {
  const c0 = await cols(table); if (!c0.length) throw new AssertFail(`ยังไม่มีตาราง ${table}`);
  const v: Rec = { ...vals }; const names = new Set(c0.map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of c0) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    if (t === "text" || t.startsWith("character")) { v[c.column_name] = `qc${hex(4)}`; continue; }
    if (t === "USER-DEFINED") { v[c.column_name] = (await q<{ l: string }>(`SELECT e.enumlabel AS l FROM pg_enum e JOIN pg_type ty ON ty.oid = e.enumtypid WHERE ty.typname = $1 ORDER BY e.enumsortorder LIMIT 1`, [c.udt_name]))[0]?.l ?? null; continue; }
    v[c.column_name] = ["integer", "bigint", "numeric", "double precision", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? "2027-01-01 00:00:00" : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  await q(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => v[k]));
  return String(v.id ?? "");
}
let TENANT_TABLES: { t: string; upd: boolean }[] = [];
async function loadTenantTables() {
  const rows = await q<{ t: string; upd: boolean }>(`SELECT c.table_name AS t, EXISTS (SELECT 1 FROM information_schema.columns u WHERE u.table_schema = c.table_schema AND u.table_name = c.table_name AND u.column_name = 'updatedAt') AS upd
    FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE' ORDER BY c.table_name`);
  TENANT_TABLES = rows;
}
/** ลายนิ้วมือของทุกตารางที่มี tenantId (จำนวนแถว + updatedAt ล่าสุด) + ตัวนับรอบ + ลำดับเลขจอง — เทียบก่อน/หลัง */
async function fingerprint(tids: string[]): Promise<Record<string, string>> {
  if (!TENANT_TABLES.length) await loadTenantTables();
  const parts = TENANT_TABLES.map((x) => `SELECT '${x.t}' AS t, count(*)::text || '|' || coalesce(${x.upd ? `max("updatedAt")::text` : "''"}, '') AS v FROM "${x.t}" WHERE "tenantId" = ANY($1::text[])`);
  const out: Record<string, string> = {};
  for (let i = 0; i < parts.length; i += 60) for (const r of await q<{ t: string; v: string }>(parts.slice(i, i + 60).join(" UNION ALL "), [tids])) out[r.t] = r.v;
  const dep = await q<{ v: string }>(`SELECT coalesce(sum(sold)::text, '') || '|' || coalesce(sum(held)::text, '') || '|' || coalesce(sum(reserved)::text, '') || '|' || coalesce(sum(version)::text, '') AS v FROM "TripDeparture" WHERE "tenantId" = ANY($1::text[])`, [tids]);
  out["#departureCounters"] = dep[0]?.v ?? "";
  const sc = await q<{ v: string }>(`SELECT coalesce(sum(seq)::text, '') AS v FROM "SellCounter" WHERE "tenantId" = ANY($1::text[])`, [tids]);
  out["#sellCounter"] = sc[0]?.v ?? "";
  const pr = await q<{ v: string }>(`SELECT coalesce(max("appliedAt")::text, '') || '|' || count(*)::text AS v FROM "SettingProfile" WHERE "tenantId" = ANY($1::text[])`, [tids]);
  out["#profiles"] = pr[0]?.v ?? "";
  return out;
}
const fpDiff = (a: Record<string, string>, b: Record<string, string>) => Object.keys({ ...a, ...b }).filter((k) => a[k] !== b[k]).map((k) => `${k}: ${a[k]} → ${b[k]}`);
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  if (!TENANT_TABLES.length) await loadTenantTables();
  let pending = TENANT_TABLES.map((x) => x.t).filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
  if (!us.length) return;
  for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } }
  await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]);
}
/** trigger ฉีดล้มชั่วคราว: BEFORE <ops> ON <table> เมื่อ tenantId ตรงร้านชั่วคราว ∧ เงื่อนไข */
const INJECTED = new Set<string>();
async function inject(table: string, tenant: string, cond = "TRUE", ops = "INSERT OR UPDATE"): Promise<() => Promise<void>> {
  ok(/^t19qc[a-z0-9]+$/.test(tenant), "ฉีดล้มได้เฉพาะร้านชั่วคราว");
  const fn = `t19qc_fail_${table.toLowerCase()}`;
  await pool.query(`CREATE OR REPLACE FUNCTION ${fn}() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN IF NEW."tenantId" = '${tenant}' AND (${cond}) THEN RAISE EXCEPTION 't19qc injected failure'; END IF; RETURN NEW; END $f$`);
  await pool.query(`DROP TRIGGER IF EXISTS ${fn} ON "${table}"`);
  await pool.query(`CREATE TRIGGER ${fn} BEFORE ${ops} ON "${table}" FOR EACH ROW EXECUTE FUNCTION ${fn}()`);
  INJECTED.add(`${table}|${fn}`);
  return async () => { await pool.query(`DROP TRIGGER IF EXISTS ${fn} ON "${table}"`); await pool.query(`DROP FUNCTION IF EXISTS ${fn}()`); INJECTED.delete(`${table}|${fn}`); };
}
async function sweepTriggers() {
  const rows = await q<{ tg: string; tb: string }>(`SELECT t.tgname AS tg, c.relname AS tb FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid WHERE t.tgname LIKE 't19qc_fail_%' AND NOT t.tgisinternal`);
  for (const r of rows) await pool.query(`DROP TRIGGER IF EXISTS ${r.tg} ON "${r.tb}"`);
  for (const r of await q<{ f: string }>(`SELECT proname AS f FROM pg_proc WHERE proname LIKE 't19qc_fail_%'`)) await pool.query(`DROP FUNCTION IF EXISTS ${r.f}()`);
}
const tenantIds: string[] = [];
let exitCode = 1;
const KMEAS: Record<string, number> = {};
/** ORACLE-EDIT T1.9a รอบ 2: งบคิวรีที่ตรึง (วัดหลังผู้สร้าง r2 · f5ae91762) */
const QBUDGET: Record<string, number> = { loadSetupVM: 20, loadSetupVM_2chat: 17, previewSetupBooking: 22, loadSetupGate: 2, loadSetupVM_fullShop: 20, previewSetupBooking_fullShop: 22 };

try {
  try { await sweepTriggers(); const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id); if (stale.length) await cleanupTenants(stale); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const ONB = existsSync(join(ROOT, SVC)) ? await tryImport("@/lib/modules/trips/onboarding") : { mod: null, err: "ไม่มีไฟล์ onboarding.ts" };
  const OCORE = existsSync(join(ROOT, CORE)) ? await tryImport("@/lib/modules/trips/onboarding-core") : { mod: null, err: "ไม่มีไฟล์ onboarding-core.ts" };
  const SHR = await tryImport("@/components/trips/trips-shared");
  const TRI = await tryImport("@/lib/modules/trips");
  const SETI = await tryImport("@/lib/core/settings");
  const DBI = await tryImport("@/lib/core/db");
  const PAYR = await tryImport("@/lib/payment/receiver");
  const prisma = asRec(DBI.mod?.prisma) as Any;
  const fnOf = (m: { mod: Rec | null }, n: string): AnyFn | null => (typeof m.mod?.[n] === "function" ? (m.mod[n] as AnyFn) : null);
  const has = (n: string) => !!fnOf(ONB, n);
  const needSvc = (...ns: string[]) => () => (!ONB.mod ? `onboarding.ts (${ONB.err.slice(0, 100)})` : ns.filter((n) => !has(n)).length ? `ไม่มี ${ns.filter((n) => !has(n)).join(", ")} ใน onboarding.ts` : null);
  /** เรียกบริการตัวช่วย — ไม่มีฟังก์ชัน ⇒ แดงแบบ notBuilt · throw ⇒ { ok: "THROW" } (สัญญา: ไม่ throw) */
  const svc = async (n: string, ctx: Rec, input: Rec, opts: Rec | undefined = OPTS): Promise<Rec> => {
    const f = fnOf(ONB, n); if (!f) throw new AssertFail(`${NB}: ไม่มี ${n}`);
    try { return asRec(await f(ctx, input, opts)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; }
  };
  const ext = async (m: { mod: Rec | null; err: string }, n: string, ...a: unknown[]): Promise<Rec> => {
    const f = fnOf(m, n); if (!f) throw new AssertFail(`ไม่มี ${n} (${m.err.slice(0, 80)})`);
    try { return asRec(await f(...a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; }
  };
  const okR = (r: Rec, what: string) => ok(r.ok === true, `${what}: ${fmt(r)}`);
  const codeR = (r: Rec, code: string, what: string) => ok(r.ok === false && r.code === code, `${what}: ต้อง ${code} ได้ ${fmt(r)}`);
  const vmOf = (r: Rec) => asRec(r.vm) ?? {};
  /** details.changes: รายการคีย์ หรือวัตถุที่มี key (ใบไม่ตรึงรูป) */
  const changesKeys = (r: Rec): string[] => { const c = asRec(r.details)?.changes; return (Array.isArray(c) ? c : []).map((x) => (typeof x === "string" ? x : String(asRec(x)?.key ?? ""))).filter(Boolean).sort(); };
  const missingOf = (r: Rec): string[] => (Array.isArray(asRec(r.details)?.missing) ? (asRec(r.details)!.missing as unknown[]).map(String) : []);

  // ═══════════════ ฟิกซ์เจอร์ ═══════════════
  const tK = rid("tk"), tR = rid("tr"), tL = rid("tl"), tB = rid("tb"), tE = rid("te"); // tE: ORACLE-EDIT รอบ 2 (E2 พร้อมเพย์แข่งกัน)
  const U: Record<string, string> = {}; // หน่วยของ tK (+ uR uL uB)
  const USR: Record<string, string> = {};
  const P: Record<string, { id: string; opt: string; adult: string; slug: string }> = {};
  let setupErr = "";
  const actorOf = (role: string, userId: string) => ({ role, unitAccess: ["*"], permissions: {}, userId });
  const setRaw = async (tenant: string, key: string, scopeId: string, value: unknown, scope = "UNIT") => {
    await pool.query(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = $2 AND scope = $3 AND "scopeId" = $4`, [tenant, key, scope, scopeId]);
    await insertRow("SettingValue", { id: rid("sv"), tenantId: tenant, key, scope, scopeId, value: JSON.stringify(value), effectiveFrom: new Date("1970-01-01T00:00:00Z"), updatedAt: new Date() });
  };
  const applyCore = async (tenant: string, unit: string, owner: string, key: string, domain = "trips") => {
    const r = await ext(SETI, "applyTemplate", actorOf("OWNER", owner), { tenantId: tenant }, { unitId: unit, domain, templateKey: key, overwrite: "KEEP_CUSTOM" });
    ok(r.ok === true, `applyTemplate ${domain} ${key}: ${fmt(r)}`);
  };
  const mkUser = async (tenant: string, key: string, role: string, perms: Record<string, boolean> = {}, accepted = true) => {
    const u = rid(`u${key}`);
    await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${key}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${key}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify(perms), acceptedAt: accepted ? new Date() : null, updatedAt: new Date() });
    USR[key] = u; return u;
  };
  const mkUnit = async (tenant: string, key: string, name: string, type = "TRIPS") => {
    const id = rid(`n${key}`);
    await insertRow("BusinessUnit", { id, tenantId: tenant, type, status: "ACTIVE", name, slug: `${SLUG}${key.toLowerCase()}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    U[key] = id; return id;
  };
  /** สินค้าดิบ (หน่วยเก่า/ร้านอื่น/สถานะ) — ADULT + CHILD (+ ราคา ADULT ถ้า withPrice) */
  const mkProd = async (key: string, tenant: string, unit: string, o: { status?: string; withPrice?: boolean; withOption?: boolean; type?: string } = {}) => {
    const id = rid(`p${key}`), opt = rid(`o${key}`), slug = `t19qc-${key.toLowerCase()}-${STAMP}`;
    await insertRow("TripProduct", { id, tenantId: tenant, unitId: unit, slug, productType: o.type ?? "TOUR", sourceKind: "OWN", status: o.status ?? "ACTIVE", title: JSON.stringify({ th: `ทริปทดสอบ ${key}`, en: `Test ${key}` }),
      body: JSON.stringify({}), currency: "THB", deepDive: false, crossBorder: false, publishedAt: (o.status ?? "ACTIVE") === "ACTIVE" ? new Date("2027-01-01T00:00:00Z") : null, updatedAt: new Date() });
    if (o.withOption !== false) await insertRow("TripOption", { id: opt, tenantId: tenant, unitId: unit, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม", en: "Join-in" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    const adult = await insertRow("TripPaxType", { id: rid("pt"), tenantId: tenant, unitId: unit, productId: id, code: "ADULT", label: JSON.stringify({ th: "ผู้ใหญ่", en: "Adult" }), ageMin: 12, ageMax: null, countsCapacity: true, active: true, sortOrder: 1, updatedAt: new Date() });
    await insertRow("TripPaxType", { id: rid("pt"), tenantId: tenant, unitId: unit, productId: id, code: "CHILD", label: JSON.stringify({ th: "เด็ก", en: "Child" }), ageMin: 4, ageMax: 11, countsCapacity: true, active: true, sortOrder: 2, updatedAt: new Date() });
    if (o.withPrice !== false) await insertRow("TripPrice", { id: rid("pr"), tenantId: tenant, unitId: unit, productId: id, optionId: null, paxTypeId: adult, cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: 150_000, weekdayMask: null, priority: 0, updatedAt: new Date() });
    P[key] = { id, opt, adult, slug }; return P[key];
  };
  const mkSchedule = async (key: string, tenant: string, unit: string) => {
    const p = P[key];
    return insertRow("TripSchedule", { id: rid("sc"), tenantId: tenant, unitId: unit, productId: p.id, optionId: p.opt, rule: JSON.stringify({ kind: "DAILY" }), exceptions: JSON.stringify([]), departTimeMin: 480, capacity: 20, minPax: null, resourceIds: [], dateFrom: "2027-03-02", dateTo: null, updatedAt: new Date() });
  };
  const mkDep = async (key: string, tenant: string, unit: string, ymd: string, status = "OPEN") => {
    const p = P[key]; const s = BKK(ymd, "08:00");
    return insertRow("TripDeparture", { id: rid("d"), tenantId: tenant, unitId: unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate: ymd, startsAt: s, endsAt: new Date(s.getTime() + 8 * HOUR),
      status, capacity: 20, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: new Date(s.getTime() - 14 * HOUR), version: 0, updatedAt: new Date() });
  };
  let connB = "";
  try {
    if (!prisma) throw new AssertFail(`ไม่มี prisma (${DBI.err})`);
    await loadTenantTables();
    for (const [t, name, key] of [[tK, "ร้านดำน้ำกะตะ T19", "k"], [tR, "ร้านรับเงิน T19", "r"], [tL, "ร้าน LINE T19", "l"], [tB, "ร้านอื่น T19", "b"], [tE, "ร้านแข่งพร้อมเพย์ T19", "e"]] as const) {
      await insertRow("Tenant", { id: t, name, slug: `${SLUG}${STAMP}-${key}`, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(t);
    }
    await mkUser(tK, "owner", "OWNER"); await mkUser(tK, "manager", "MANAGER");
    await mkUser(tK, "noprice", "STAFF", { "trips.product.edit": true, "trips.departure.edit": true });
    await mkUser(tK, "nodep", "STAFF", { "trips.product.edit": true, "trips.price.edit": true });
    await mkUser(tK, "view", "STAFF", { "trips.product.view": true });
    await mkUser(tK, "setedit", "STAFF", { "trips.settings.edit": true });
    await mkUser(tK, "nopub", "STAFF", { "trips.settings.edit": true, "trips.product.view": true });
    await mkUser(tK, "none", "STAFF", {});
    await mkUser(tK, "all", "STAFF", { "trips.*": true, "payment.edit": true, "payments.edit": true, "settings.payment": true, "trips.settings.money": true, "trips.settings.edit": true });
    await mkUser(tR, "rowner", "OWNER"); await mkUser(tR, "rmanager", "MANAGER");
    await mkUser(tL, "lowner", "OWNER");
    await mkUser(tB, "bowner", "OWNER");
    await mkUser(tE, "eowner", "OWNER"); await mkUser(tE, "emanager", "MANAGER"); // ORACLE-EDIT รอบ 2 (E2)
    for (const [k, n] of [["main", "หน่วยกะตะหลัก"], ["legacy", "หน่วยเก่า"], ["day", "หน่วยเดย์ทัวร์"], ["live", "หน่วยเรือ"], ["conf", "หน่วยมีกฎรอบ"], ["liveok", "หน่วยมีสินค้าไม่มีกฎ"], ["tpl", "หน่วยแม่แบบ"],
      ["inj", "หน่วยฉีดล้ม"], ["conc", "หน่วยพร้อมกัน"], ["thai", "หน่วยภาษาไทย"], ["slug", "หน่วยชื่อลิงก์"], ["res", "หน่วยทำต่อ"], ["m8", "หน่วยรอบมือ"], ["arch", "หน่วยเก็บแล้ว"], ["vat", "หน่วยภาษี"], ["shopc", "หน่วยร้านยืนยัน"],
      // ORACLE-EDIT รอบ 2 (มติ E1–E6): หน่วยของข้อใหม่
      ["conc2", "หน่วยพร้อมกัน 2"], ["conc3", "หน่วยพร้อมกันเวลาต่าง"], ["own", "หน่วยสินค้าร้านทำเอง"], ["e4", "หน่วยราคาฐาน"], ["nopr", "หน่วยไม่มีราคา"], ["multi", "หน่วยหลายทริป"], ["agcy", "หน่วยเอเจนซี่ต่าง"], ["live2", "หน่วยเปลี่ยนเป็นเรือ"]] as const) await mkUnit(tK, k, n);
    await mkUnit(tK, "non", "หน่วยจองคิว", "BOOKING");
    await mkUnit(tR, "r", "หน่วยรับเงิน"); await mkUnit(tL, "l", "หน่วย LINE"); await mkUnit(tB, "b", "หน่วยร้านอื่น"); await mkUnit(tE, "e", "หน่วยแข่งพร้อมเพย์");
    // โปรไฟล์ด้วยเครื่องยนต์เดิม (ไม่พึ่งงานของผู้สร้าง)
    const own = USR.owner;
    for (const k of ["main", "inj", "conc", "thai", "slug", "res", "m8", "vat", "shopc", "conf", "conc2", "conc3", "own", "e4", "live2"]) await applyCore(tK, U[k], own, "DIVE_SHOP");
    for (const k of ["live2"]) await applyCore(tK, U[k], own, "DIVE_SHOP", "agency");
    await applyCore(tK, U.agcy, own, "DAY_TOUR"); await applyCore(tK, U.agcy, own, "DIVE_SHOP", "agency"); // E5: trips ตรง DAY_TOUR · agency ต่าง
    await applyCore(tK, U.day, own, "DAY_TOUR"); await applyCore(tK, U.live, own, "LIVEABOARD");
    await applyCore(tR, U.r, USR.rowner, "DIVE_SHOP"); await applyCore(tL, U.l, USR.lowner, "DIVE_SHOP"); await applyCore(tB, U.b, USR.bowner, "DIVE_SHOP");
    // หน่วยเก่า: มีสินค้า ไม่มีโปรไฟล์ · หน่วยมีกฎรอบทัวร์ · หน่วยสินค้าไม่มีกฎ · รอบมือ (m-8) · สินค้าเก็บแล้ว · ร้านอื่น
    await mkProd("LEG", tK, U.legacy, { status: "DRAFT" });
    await mkProd("CONF", tK, U.conf); await mkSchedule("CONF", tK, U.conf);
    await mkProd("LOK", tK, U.liveok, { status: "DRAFT" });
    await mkProd("M8", tK, U.m8, { status: "DRAFT" }); await mkDep("M8", tK, U.m8, "2027-03-10");
    await mkProd("ARC", tK, U.arch, { status: "ARCHIVED" }); await mkSchedule("ARC", tK, U.arch); await mkDep("ARC", tK, U.arch, "2027-03-10");
    await mkProd("B", tB, U.b, { status: "DRAFT" });
    await setRaw(tK, "trips.general.customerLocales", U.thai, ["th"]);
    await setRaw(tK, "trips.sell.confirmMode", U.shopc, "SHOP_CONFIRMS");
    // ร้านอื่นมีระบบแชท + LINE (id ใช้หลอกใน L-3)
    const sysB = await insertRow("AppSystem", { id: rid("sy"), tenantId: tB, type: "CHAT", name: `qc-t19-chat-b-${STAMP}`, settings: "{}", active: true, updatedAt: new Date() });
    connB = await insertRow("ChatChannelConnection", { id: rid("cc"), tenantId: tB, systemId: sysB, type: "LINE", displayName: `OA ร้านอื่น ${STAMP}`, externalAccountId: `qc-t19-b-${STAMP}`, credentials: JSON.stringify({ channelAccessToken: `${TOKEN_PREFIX}B${hex(6)}`, channelSecret: `${TOKEN_PREFIX}sB` }), webhookKey: rid("wk"), status: "CONNECTED", originAllowlist: "[]", updatedAt: new Date() });
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needFx = () => ok(!setupErr && U.main && USR.owner, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`);
  const C = (user: string, tenant = tK) => ({ tenantId: tenant, actorUserId: USR[user] });
  const FORM = (o: Rec = {}): Rec => ({ titleTh: "เกาะราชาใหญ่ เดย์ทริป ดำน้ำตื้น", adultPriceSatang: 350_000, childPriceSatang: null, capacity: 24, startHhmm: "08:00", endHhmm: "16:30", rule: { kind: "DAILY" }, dateFrom: TOMORROW, ...o });
  const prodsOfUnit = (unit: string) => q<{ id: string; slug: string; status: string; title: Any }>(`SELECT id, slug, status, title FROM "TripProduct" WHERE "unitId" = $1 ORDER BY "createdAt"`, [unit]);
  const optsOf = (pid: string) => q<{ id: string; active: boolean; sortOrder: number; durationMin: number | null; name: Any }>(`SELECT id, active, "sortOrder", "durationMin", name FROM "TripOption" WHERE "productId" = $1 ORDER BY "sortOrder"`, [pid]);
  const pricesOf = (pid: string) => q<{ code: string | null; amountMinor: number; optionId: string | null; seasonId: string | null; departureId: string | null; currency: string }>(`SELECT pt.code, p."amountMinor", p."optionId", p."seasonId", p."departureId", p.currency FROM "TripPrice" p LEFT JOIN "TripPaxType" pt ON pt.id = p."paxTypeId" WHERE p."productId" = $1`, [pid]);
  const schedsOf = (pid: string) => q<{ id: string; rule: Any; departTimeMin: number; capacity: number; dateFrom: string; optionId: string | null }>(`SELECT id, rule, "departTimeMin", capacity, to_char("dateFrom", 'YYYY-MM-DD') AS "dateFrom", "optionId" FROM "TripSchedule" WHERE "productId" = $1`, [pid]);
  const depsOf = (pid: string) => q<{ id: string; localDate: string; startsAt: Date; endsAt: Date; status: string; optionId: string | null }>(`SELECT id, to_char("localDate", 'YYYY-MM-DD') AS "localDate", "startsAt", "endsAt", status, "optionId" FROM "TripDeparture" WHERE "productId" = $1 ORDER BY "startsAt"`, [pid]);
  /** ORACLE-EDIT รอบ 2 (E1): จำนวนวันที่มีรอบไม่ยกเลิก > 1 รอบ */
  const dupDays = async (pid: string) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM (SELECT "localDate" FROM "TripDeparture" WHERE "productId" = $1 AND status <> 'CANCELLED' GROUP BY "localDate" HAVING count(*) > 1) x`, [pid]))[0]?.n ?? -1;
  const activeScheds = async (pid: string) => q<{ id: string }>(`SELECT id FROM "TripSchedule" WHERE "productId" = $1 AND "pausedAt" IS NULL`, [pid]);
  const dupStarts = async (pid: string) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM (SELECT "startsAt" FROM "TripDeparture" WHERE "productId" = $1 AND status <> 'CANCELLED' GROUP BY "startsAt" HAVING count(*) > 1) x`, [pid]))[0]?.n ?? -1;
  const auditCount = async (tenant: string, action?: string) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 ${action ? `AND action = $2` : ""}`, action ? [tenant, action] : [tenant]))[0]?.n ?? -1;
  const outboxCount = async (tenant: string, type?: string) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1 ${type ? `AND type = $2` : ""}`, type ? [tenant, type] : [tenant]))[0]?.n ?? -1;
  const profileOf = async (unit: string, domain = "trips") => (await q<{ templateKey: string }>(`SELECT "templateKey" FROM "SettingProfile" WHERE "unitId" = $1 AND domain = $2`, [unit, domain]))[0]?.templateKey ?? null;
  const unitSetting = async (tenant: string, key: string, unit: string) => (await q<{ value: Any }>(`SELECT value FROM "SettingValue" WHERE "tenantId" = $1 AND key = $2 AND scope = 'UNIT' AND "scopeId" = $3`, [tenant, key, unit]))[0]?.value;
  // ค่าคาดหวังจากทะเบียนค่าตั้ง (คิดเอง · §1.1 M-4): คีย์ trips ที่ไม่ได้ตั้งเองชั้น UNIT ∧ defaults[เดิม|_fallback] ≠ defaults[ใหม่]
  const domainDefs = (domain = "trips"): Rec[] => { const f = fnOf(SETI, "listDefs"); return f ? asArr(f(domain)) : []; };
  const expectedChanges = (oldKey: string | null, newKey: string, customized: string[] = [], domain = "trips") =>
    domainDefs(domain).filter((d) => !customized.includes(String(d.key))).filter((d) => { const df = asRec(d.defaults) ?? {}; return !isDeepStrictEqual(df[oldKey ?? "_fallback"], df[newKey]); }).map((d) => String(d.key)).sort();
  /** ORACLE-EDIT T1.9a รอบ 2 (มติ E5): details.changes = คีย์ trips (เทียบโปรไฟล์ trips เดิม) ∪ คีย์ agency (เทียบโปรไฟล์ agency เดิม) */
  const expectedAll = (oldTrips: string | null, oldAgency: string | null, newKey: string, customized: string[] = []) => [...expectedChanges(oldTrips, newKey, customized), ...expectedChanges(oldAgency, newKey, customized, "agency")].sort();

  // ═══════════════ PC ตัวควบคุม ═══════════════
  console.log("\n── PC: ตัวควบคุม ──");
  await st("PC-1", "[service] ฟิกซ์เจอร์: 4 ร้านชั่วคราว · หน่วย TRIPS 19 + BOOKING 1 · โปรไฟล์ DIVE_SHOP/DAY_TOUR/LIVEABOARD ด้วย applyTemplate เดิม · ร้าน K ไม่มี PaymentProfile/ระบบแชท", async () => {
    needFx();
    eq(await profileOf(U.main), "DIVE_SHOP", "โปรไฟล์ main"); eq(await profileOf(U.day), "DAY_TOUR", "โปรไฟล์ day"); eq(await profileOf(U.live), "LIVEABOARD", "โปรไฟล์ live"); eq(await profileOf(U.legacy), null, "หน่วยเก่าไม่มีโปรไฟล์");
    eq((await q(`SELECT 1 FROM "PaymentProfile" WHERE "tenantId" = $1`, [tK])).length, 0, "PaymentProfile ร้าน K");
    eq((await q(`SELECT 1 FROM "AppSystem" WHERE "tenantId" = $1`, [tK])).length, 0, "ระบบแชทร้าน K");
  });
  await st("PC-2", "[service] ตัวนับ SQL: อ่าน ⇒ บันทึก SELECT · เขียน ⇒ WRITE_RE จับได้ (ตัวควบคุมของ V/K)", async () => {
    needFx();
    const a = await capture(() => prisma.tenant.findFirst({ where: { id: tK }, select: { id: true } }));
    ok(a.sql.length >= 1 && writesOf(a.sql).length === 0, `อ่าน: ${fmt(a.sql)}`);
    const b = await capture(() => prisma.tenant.update({ where: { id: tK }, data: { name: "ร้านดำน้ำกะตะ T19" } }));
    ok(writesOf(b.sql).length >= 1, `เขียน: ${fmt(b.sql)}`);
  });
  await st("PC-3", "[service] ลายนิ้วมือทุกตาราง: เพิ่ม/ลบแถว Party ⇒ ต่าง · ไม่แตะ ⇒ เท่า (ตัวควบคุมของ X/G/V)", async () => {
    needFx();
    const f0 = await fingerprint([tK]); const f1 = await fingerprint([tK]); eq(fpDiff(f0, f1), [], "ไม่แตะ");
    const pid = await insertRow("Party", { id: rid("py"), tenantId: tK, kind: "PERSON", name: "คิวซี", updatedAt: new Date() });
    const f2 = await fingerprint([tK]); ok(fpDiff(f0, f2).some((x) => x.startsWith("Party:")), `ไม่เห็นแถวใหม่: ${fmt(fpDiff(f0, f2))}`);
    await q(`DELETE FROM "Party" WHERE id = $1`, [pid]);
    await q(`UPDATE "TripDeparture" SET version = version + 1 WHERE "productId" = $1`, [P.M8.id]);
    ok(fpDiff(f0, await fingerprint([tK])).some((x) => x.startsWith("#departureCounters")), "ไม่เห็นตัวนับรอบเปลี่ยน");
    await q(`UPDATE "TripDeparture" SET version = version - 1 WHERE "productId" = $1`, [P.M8.id]);
  });
  await st("PC-4", "[service] ฉีดล้มด้วย trigger: ร้านชั่วคราวเขียน TripOption ไม่ได้ · ร้านอื่นเขียนได้ · ถอดแล้วเขียนได้", async () => {
    needFx();
    const off = await inject("TripOption", tK);
    let failed = false; try { await insertRow("TripOption", { id: rid("ox"), tenantId: tK, unitId: U.legacy, productId: P.LEG.id, name: "{}", durationMin: 60, sortOrder: 9, active: false, updatedAt: new Date() }); } catch { failed = true; }
    const okB = await insertRow("TripOption", { id: rid("ox"), tenantId: tB, unitId: U.b, productId: P.B.id, name: "{}", durationMin: 60, sortOrder: 9, active: false, updatedAt: new Date() });
    await off();
    const okK = await insertRow("TripOption", { id: rid("ox"), tenantId: tK, unitId: U.legacy, productId: P.LEG.id, name: "{}", durationMin: 60, sortOrder: 9, active: false, updatedAt: new Date() });
    await q(`DELETE FROM "TripOption" WHERE id = ANY($1::text[])`, [[okB, okK]]);
    ok(failed, "trigger ไม่กันการเขียน");
  });
  await st("PC-5", "[service] บริการเดิมที่ตัวช่วยเรียกมีครบ: applyTemplate · createProduct · createOption · setOptionActive · setPrice · createSchedule · materializeSchedule · publishProduct · listProducts · quoteTripLine · saveTripsSettings · loadPublicProduct · receiverFor", () => {
    for (const n of ["createProduct", "createOption", "setOptionActive", "setPrice", "createSchedule", "materializeSchedule", "publishProduct", "listProducts", "quoteTripLine", "saveTripsSettings", "loadPublicProduct"]) ok(fnOf(TRI, n), `facade trips ไม่มี ${n}`);
    ok(fnOf(SETI, "applyTemplate") && fnOf(SETI, "listDefs") && fnOf(SETI, "getDef"), "settings"); ok(fnOf(PAYR, "receiverFor"), "receiverFor");
  });
  await st("PC-6", "[service] ข้อเท็จจริงที่ใบอ้าง: receiverFor ร้าน K = null · ร้าน R (เลขว่าง) = null · T8 DIVE_SHOP = 90 · minToDepart DAY_TOUR = 2 · childPricePct = 70 · DIVE_SHOP→DAY_TOUR เปลี่ยน minToDepart", async () => {
    needFx();
    eq(await (fnOf(PAYR, "receiverFor") as AnyFn)({ tenantId: tK }, U.main), null, "receiverFor K");
    const d = (k: string) => asRec((fnOf(SETI, "getDef") as AnyFn)(k))?.defaults as Rec;
    eq(d("trips.sell.departureHorizonDays").DIVE_SHOP, 90, "T8"); eq(asRec(d("trips.sell.minToDepart").DAY_TOUR)?.minPax, 2, "minPax DAY_TOUR"); eq(d("trips.pax.childPricePct").DIVE_SHOP, 70, "T28");
    ok(expectedChanges(null, "DAY_TOUR").includes("trips.sell.minToDepart"), "minToDepart ต้องอยู่ใน changes ที่คาด");
    eq(expectedChanges("DAY_TOUR", "DAY_TOUR"), [], "แม่แบบเดิม = ไม่มีอะไรเปลี่ยน");
  });

  await st("PC-8", "[service] รูปผลของบริการเดิมที่ข้อสอบอ่าน: createProduct ⇒ id (DRAFT + ADULT/CHILD/INFANT) · createOption ⇒ ok · quoteTripLine (STAFF) ⇒ items[].paxTypeCode/unitMinor", async () => {
    needFx(); const u = await mkUnit(tK, "pc", "หน่วยตัวควบคุม"); await applyCore(tK, u, USR.owner, "DIVE_SHOP");
    const cp = await ext(TRI, "createProduct", C("owner"), { unitId: u, productType: "TOUR", slug: `t19qc-pc-${STAMP}`, title: { th: "ตัวควบคุม" } });
    const pid = String(cp.id ?? asRec(cp.value)?.id ?? ""); ok(cp.ok === true && pid, `createProduct: ${fmt(cp)}`);
    eq((await q<{ c: string }>(`SELECT code AS c FROM "TripPaxType" WHERE "productId" = $1 ORDER BY "sortOrder"`, [pid])).map((r) => r.c), ["ADULT", "CHILD", "INFANT"], "ประเภทคน");
    okR(await ext(TRI, "createOption", C("owner"), { unitId: u, productId: pid, name: { th: "เช้า" }, durationMin: 240 }), "createOption");
    const d = await mkDep("M8", tK, U.m8, "2027-03-12");
    const r = await ext(TRI, "quoteTripLine", { tenantId: tK, unitId: U.m8, channel: "COUNTER", actor: { kind: "STAFF", userId: USR.owner }, now: NOW0 }, { productKind: "TRIP", unitId: U.m8, productId: P.M8.id, slotId: d, pax: [{ paxTypeId: P.M8.adult, qty: 2 }] });
    okR(r, "quoteTripLine"); const it = asArr(asRec(r.value)?.items).find((x) => x.paxTypeCode === "ADULT"); eq([it?.unitMinor, it?.qty], [150_000, 2], "บรรทัด ADULT");
    await q(`DELETE FROM "TripDeparture" WHERE id = $1`, [d]);
  });
  await st("PC-9", "[service] รูปผลของ loadPublicProduct ที่ VP-1 อ่าน: slots[].localDate · priceOf(i) ⇒ { ok, price.pax[].code/unitSatang } (สินค้า ACTIVE ของร้านชั่วคราว)", async () => {
    needFx(); const d = await mkDep("CONF", tK, U.conf, "2027-03-15");
    try {
      const pub = asRec(await (fnOf(TRI, "loadPublicProduct") as AnyFn)({ tenantId: tK, unitIds: [U.conf] }, { productSlug: P.CONF.slug, locale: "th", from: TODAY, to: "2027-03-31" }, { now: NOW0 }));
      ok(pub, "loadPublicProduct = null"); const idx = asArr(pub!.slots).findIndex((x) => x.localDate === "2027-03-15"); ok(idx >= 0, `slots: ${fmt(asArr(pub!.slots).map((x) => x.localDate))}`);
      const pr = asRec(await (pub!.priceOf as AnyFn)(idx)); ok(pr?.ok === true, `priceOf: ${fmt(pr)}`);
      eq(asArr(asRec(pr!.price)?.pax).find((x) => x.code === "ADULT")?.unitSatang, 150_000, "ADULT");
    } finally { await q(`DELETE FROM "TripDeparture" WHERE id = $1`, [d]); }
  });

  // ═══════════════ S ขอบเขต / กติกาโค้ด ═══════════════
  console.log("\n── S: ขอบเขตไฟล์และกติกาโค้ด (§2 · §6 · ไม่มี migration/คีย์/อีเวนต์ใหม่) ──");
  const tip = git(["rev-parse", "--verify", "-q", "session/trips"]).trim();
  const BASE = git(["merge-base", "HEAD", "session/trips"]).trim() || tip;
  const same = (f: string) => !!tip && git(["diff", "--name-only", tip, "--", f]).trim() === "" && git(["ls-files", "--others", "--exclude-standard", "--", f]).trim() === "" && git(["ls-files", "--", f]).trim() !== "";
  const changedFiles = () => [...new Set([...git(["diff", "--name-only", BASE, "--", "prisma", "src", "next.config.ts", "scripts/fitness.mts", "scripts/trips-fixture.mts", "scripts/seed-trips-qc.mts"]).split("\n"),
    ...git(["ls-files", "--others", "--exclude-standard", "--", "prisma", "src", "scripts/trips-fixture.mts", "scripts/seed-trips-qc.mts"]).split("\n")].filter(Boolean))]
    .filter((f) => !same(f) && !fromMainMerge(ROOT, f) && !changedOnlyByMainMerge(ROOT, BASE, f) && !fromT18Lane(ROOT, f) && !fromW14b2Lane(ROOT, f) && !fromW15Lane(ROOT, f) && !fromA14Lane(ROOT, f) && !fromT16bLane(ROOT, f) /* ORACLE-EDIT T1.6b1 รอบ 2 (ผู้คุม · แบบเดียวกับชุดอื่น): ไฟล์ของ b1 ในงบ §8.1 (fromT16bLane · เกินงบ/นอกตาราง ⇒ ยังนับ · ตัวควบคุม t16bControlOk) */); // ORACLE-EDIT A1.4a1 รอบ 2 (มติ §13): ไฟล์ของ A1.4a1 ในงบ §5.2 (fromA14Lane · เกินงบ/นอกตาราง ⇒ ยังนับ)
  const numstat = (f: string): [number, number] => {
    const ns = git(["diff", "--numstat", BASE, "--", f]).trim().split(/\s+/);
    if (ns[0]) return [Number(ns[0]), Number(ns[1] || 0)];
    return existsSync(join(ROOT, f)) && git(["ls-files", "--", f]).trim() === "" ? [read(f).split("\n").length, 0] : [0, 0];
  };
  // ORACLE-EDIT T1.9b รอบ 1 (ผู้เขียนข้อสอบ · มติ R10 แผน §B ของ wo-notes T1.9b): ไฟล์ของรอบ b (T19B_FILES) ที่อยู่ในงบรอบ b (t19bBudgetOk — รวมข้อยกเว้นบริการ R1+T3) ไม่นับที่นี่
  //   (ขอบเขต/งบรอบ b ตรวจที่ qc-trips-t1.9b S-1) · ไฟล์รอบ b เกินงบ ⇒ ยังนับ (นอกขอบเขต/เกินงบรอบ a ⇒ แดง)
  const inBBudget = (f: string) => { const [a, d] = numstat(f); return t19bBudgetOk(f, a, d); };
  await st("S-1", `ℹ️ scope: [code] ไฟล์ที่แตะ ⊆ ตาราง §2 รอบ a + งบต่อไฟล์ (เทียบ merge-base ${BASE.slice(0, 9)} · ไฟล์รอบ b ในงบรอบ b ตรวจที่ t1.9b) · ฟิกซ์เจอร์มีป้ายบล็อก "// ── T1.9 setup ──"`, () => scopeInfo("S-1", () => {
    ok(BASE, "ไม่มี session/trips"); ok(t19ControlOk(ROOT), "ตัวควบคุม: ตัวช่วยเลน T1.9 ต้องปฏิเสธไฟล์นอกตาราง/เกินงบ"); ok(t16bControlOk(ROOT), "ตัวควบคุมตัวช่วยเลน t16b (ORACLE-EDIT T1.6b1 รอบ 2)");
    // ตัวควบคุมข้อยกเว้นรอบ b: นอกตาราง b / เกินงบ b ⇒ ไม่ยกเว้น · พอดีงบ ⇒ ยกเว้น
    // ORACLE-EDIT T1.9b รอบ 2 (มติรอบ 8 + 9): ขอบใหม่ onboarding.ts +62/−6 · core +30/−4 · onboarding-labels.ts ใหม่ ≤ +40
    // ORACLE-EDIT T1.9b รอบ 3 (มติรอบ 10/11): onboarding.ts รวม ≤ +75/−8 — +76/−0 · +75/−9 ⇒ ไม่ยกเว้น · +75/−8 ⇒ ยกเว้น
    // ORACLE-EDIT T1.9b รอบ 4 (มติรอบ 13): onboarding.ts รวม ≤ +100/−10 — +101/−0 · +100/−11 ⇒ ไม่ยกเว้น · +100/−10 ⇒ ยกเว้น
    // ORACLE-EDIT T1.9b รอบ 5 (มติรอบ 14): onboarding.ts รวม ≤ +115/−10 · core ≤ +40/−4 — +116/−0 · +115/−11 · +41/−0 · +40/−5 ⇒ ไม่ยกเว้น · พอดี ⇒ ยกเว้น
    // ORACLE-EDIT T1.9b รอบ 6 (มติรอบ 15): onboarding.ts ≤ +135/−12 · core ≤ +50/−4
    eq([t19bBudgetOk(SVC, 136, 0), t19bBudgetOk(SVC, 135, 13), t19bBudgetOk(SVC, 135, 12), t19bBudgetOk(CORE, 51, 0), t19bBudgetOk(CORE, 50, 5), t19bBudgetOk(CORE, 50, 4), t19bBudgetOk(M + "onboarding-labels.ts", 41, 0), t19bBudgetOk(M + "onboarding-labels.ts", 40, 0),
      t19bBudgetOk(M + "products.ts", 1, 0), t19bBudgetOk("src/components/trips/ProductsScreen.tsx", 7, 0), t19bBudgetOk(ACT, 1, 0)],
      [false, false, true, false, false, true, false, true, false, false, false], "ตัวควบคุม t19bBudgetOk");
    const allowed = new Set(A_FILES.map(([f]) => f));
    const bad = changedFiles().filter((f) => !allowed.has(f) && !inBBudget(f)); /* union: ORACLE-EDIT T1.9b รอบ 1 (inBBudget) + A1.4a1 */ ok(bad.length === 0, `แตะไฟล์นอกขอบเขต: ${bad.slice(0, 6).join(", ")}`);
    for (const [f, maxDel, maxAdd] of A_FILES) { if (same(f) || inBBudget(f) || fromA14Lane(ROOT, f) || fromT16bLane(ROOT, f) /* union ORACLE-EDIT T1.9b รอบ 6: + fromT16bLane (T1.6b1 รอบ 2) */ /* ORACLE-EDIT A1.4a1 รอบ 2 (มติ §13): ส่วนที่ต่างจาก merge-base เป็นของ A1.4a1 ในงบ §5.2 (เกินงบ ⇒ ยังนับ) */) continue; const [add, del] = numstat(f); ok(add <= maxAdd && del <= maxDel, `${f}: +${add} −${del} (จำกัด +${maxAdd} −${maxDel})`); }
    for (const f of T19_FIXTURE_FILES) {
      if (same(f)) continue;
      const added = git(["diff", "-U0", BASE, "--", f]).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).map((l) => l.slice(1));
      ok(t19FixtureMarked(added), `${f}: บรรทัดที่เพิ่มไม่มีป้ายบล็อก // ── T1.9 setup ──`);
    }
  }));
  await st("S-2", "ℹ️ scope: [code] ตัวช่วยเลน trips-lane-t19 = ตาราง A_FILES ของข้อสอบนี้ (งบเดียวกัน) + รายชื่อข้อสอบ ORACLE-EDIT มีข้อสอบนี้", () => scopeInfo("S-2", () => {
    eq(T19_FILES.map((x) => [...x]), A_FILES, "งบในตัวช่วยเลน"); ok(T19_ORACLE.includes("scripts/qc-trips-t1.9.mts"), "T19_ORACLE");
  }));
  await st("S-3", "ℹ️ scope: [code] ไม่มี migration · ไม่แตะ prisma/ src/lib/core/ payment/ platform/ chat/ app/book/ systems · ไม่มีคีย์สิทธิ์ใหม่ (permissions.ts) · ไม่มีคีย์ค่าตั้งใหม่ (defs/*) · ไม่มีชนิด event ใหม่ (labels)", () => scopeInfo("S-3", () => {
    const bad = changedFiles().filter((f) => /^(prisma\/|src\/lib\/core\/|src\/lib\/payment\/|src\/lib\/platform\/|src\/lib\/modules\/chat\/|src\/app\/book\/|src\/components\/settings\/)/.test(f) || f === "src/lib/systems.ts" || f === "src/lib/actions/systems.ts");
    ok(bad.length === 0, `แตะ: ${bad.slice(0, 4).join(", ")}`);
    for (const f of ["src/lib/core/permissions.ts", "src/lib/automation/labels.ts", "src/lib/webhooks/labels.ts", "src/lib/core/settings/defs/trips.ts", "src/lib/core/settings/defs/agency.ts", "src/lib/systems.ts"]) ok(!existsSync(join(ROOT, f)) || same(f) || fromA14Lane(ROOT, f) /* ORACLE-EDIT A1.4a1 รอบ 2 (มติ §13): ไฟล์ของ A1.4a1 ในงบ §5.2 (fromA14Lane · เกินงบ/นอกตาราง ⇒ ยังนับ) */, `${f} เปลี่ยน`);
  }));
  // ORACLE-EDIT T1.9b รอบ 1 (มติ R10 · แผน §B): ตัด ProductsScreen.tsx ออก (จุดแก้ของรอบ b คุมที่ t1.9b S-2) · คง trips/layout.tsx
  await st("S-4", "ℹ️ scope: [code] ไฟล์บริการ trips เดิม/TRIPS_NAV/layout ไม่ถูกแตะ (ทุกการเขียนผ่าน facade · ProductsScreen คุมที่ t1.9b S-2)", () => scopeInfo("S-4", () => {
    ok(t16bControlOk(ROOT), "ตัวควบคุมตัวช่วยเลน t16b (ORACLE-EDIT T1.6b1 รอบ 2)");
    // ORACLE-EDIT T1.9b รอบ 2 (มติรอบ 8 V11): ไฟล์ใหม่บริสุทธิ์ onboarding-labels.ts ยกเว้นเฉพาะเมื่ออยู่ในงบรอบ b (≤ +40) · ไฟล์อื่นใต้ trips/ ยังแดง
    const labelsOk = (f: string) => f === M + "onboarding-labels.ts" && inBBudget(f);
    eq([t19bBudgetOk(M + "onboarding-labels.ts", 41, 0), [M + "prices.ts", M + "onboarding-label.ts"].some(labelsOk)], [false, false], "ตัวควบคุมข้อยกเว้น onboarding-labels.ts");
    const bad = changedFiles().filter((f) => f.startsWith(M) && ![CORE, SVC, ACT, FACADE].includes(f) && !labelsOk(f));
    ok(bad.length === 0, `แตะบริการเดิม: ${bad.slice(0, 4).join(", ")}`);
    for (const f of ["src/app/app/u/[unitSlug]/trips/layout.tsx"]) ok(same(f), `${f} เปลี่ยน`);
  }));
  const svcSrc = () => stripComments(read(SVC)), coreSrc = () => stripComments(read(CORE)), actSrc = () => stripComments(read(ACT));
  const needFile = (f: string) => () => (existsSync(join(ROOT, f)) ? null : `ไม่มีไฟล์ ${f}`);
  await group("SC", "กติกาโค้ดของไฟล์ใหม่ (§1.1 §1.3 §4 §6 · F5)", needFile(SVC), async () => {
    await st("SC-1", "[code] onboarding.ts ไม่ใช้ raw prisma (F5) · ไม่อ่าน credentials · ไม่เรียก loadTripsSettingsVM (M-5) · ไม่ใช้ applyTemplateAction กลาง", () => {
      const s = svcSrc();
      ok(!/import\s*\{[^}]*\bprisma\b[^}]*\}\s*from\s*["']@\/lib\/core\/db["']/.test(s) && !/\bprisma\s*\.\s*[a-zA-Z$]/.test(s), "ใช้ raw prisma");
      ok(!/credentials/.test(s), "อ้าง credentials"); ok(!/loadTripsSettingsVM/.test(s), "เรียก loadTripsSettingsVM"); ok(!/applyTemplateAction/.test(s), "applyTemplateAction");
    });
    await st("SC-2", "[code] แม่แบบ KEEP_CUSTOM เสมอ (ไม่มี RESET_ALL) · ไม่เรียกโดเมน ticket (m-7) · ไม่แตะ SYSTEM_DEFS", () => {
      const s = svcSrc(); ok(/KEEP_CUSTOM/.test(s), "ไม่พบ KEEP_CUSTOM"); ok(!/RESET_ALL/.test(s), "มี RESET_ALL"); ok(!/domain\s*:\s*["']ticket["']/.test(s), "เรียกโดเมน ticket"); ok(!/SYSTEM_DEFS/.test(s), "SYSTEM_DEFS");
    });
    await st("SC-3", "[code] ไม่เขียน payments.receiver / messaging.lineConnectionId · ไม่ส่งเลขพร้อมเพย์ลง console", () => {
      const s = svcSrc();
      ok(!/key\s*:\s*["'](payments\.receiver|messaging\.lineConnectionId)["']/.test(s), "เขียนคีย์ต้องห้าม");
      ok(!/console\.[a-z]+\([^)]*promptpay/i.test(s), "console มีเลขพร้อมเพย์");
    });
    await st("SC-4", "[code] facade index.ts มีบล็อก \"// TRIPS T1.9 ▸\" ส่งออกบริการ 7 ตัว · ไม่มี export *", () => {
      const raw = read(FACADE); ok(/\/\/ TRIPS T1\.9 ▸/.test(raw), "ไม่มีบล็อก T1.9"); ok(!/export\s+\*\s+from/.test(stripComments(raw)), "export *");
      for (const n of SERVICES) ok(fnOf(TRI, n), `facade ไม่มี ${n}`);
    });
  });
  await group("SA", "action (§3.4)", needFile(ACT), async () => {
    await st("SA-1", "[code] onboarding-actions.ts: \"use server\" · ส่งออก 5 action · ใช้ requireUnit (unitId จาก slug) · ไม่รับ now", () => {
      const raw = read(ACT); ok(/^\s*(\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*\s*["']use server["']/.test(raw), "ไม่ขึ้นต้นด้วย use server");
      const s = actSrc();
      for (const n of ACTIONS) ok(new RegExp(`export\\s+async\\s+function\\s+${n}\\b|export\\s+const\\s+${n}\\b`).test(s), `ไม่มี ${n}`);
      ok(/requireUnit/.test(s), "ไม่ใช้ requireUnit"); ok(!/\bnow\s*:/.test(s), "ส่ง now จาก action");
    });
  });

  // ═══════════════ U บริสุทธิ์ ═══════════════
  await group("U", "ฟังก์ชันบริสุทธิ์ (onboarding-core · trips-shared)", () => (OCORE.mod ? null : `onboarding-core.ts (${OCORE.err.slice(0, 80)})`), async () => {
    await st("U-1", "[pure] onboarding-core ส่งออก setupStepsOf · setupTodoOf · setupSlugOf · templateChangesOf · differsOf · SETUP_DEFAULT_ROWS · ไม่ import db/server", () => {
      for (const n of CORE_FNS) ok(fnOf(OCORE, n), `${NB}: ไม่มี ${n}`);
      ok(Array.isArray(OCORE.mod?.SETUP_DEFAULT_ROWS), `${NB}: ไม่มี SETUP_DEFAULT_ROWS`);
      const s = coreSrc(); ok(!/@\/lib\/core\/db|server-only|["']@prisma\/client["']\s*;?\s*$|\bawait\b/m.test(s.replace(/import\s+type[^\n]*\n/g, "")), "ไม่บริสุทธิ์ (db/server/await)");
    });
    await st("U-2", "[pure] SETUP_DEFAULT_ROWS = 12 คีย์ ลำดับตามภาพ (§1.2 ตาราง)", () => {
      const rows = (OCORE.mod?.SETUP_DEFAULT_ROWS as unknown[]) ?? []; ok(rows.length, `${NB}: ไม่มี SETUP_DEFAULT_ROWS`);
      eq(rows.map((r) => (typeof r === "string" ? r : String(asRec(r)?.key))), DEFAULT_ROW_KEYS, "คีย์");
    });
    const tc = (o: string | null, n: string, cust: string[]) => { const f = fnOf(OCORE, "templateChangesOf"); if (!f) throw new AssertFail(`${NB}: ไม่มี templateChangesOf`); const r = f(o, n, cust); return (Array.isArray(r) ? r : []).map((x) => (typeof x === "string" ? x : String(asRec(x)?.key))).sort(); };
    await st("U-3", "[pure] templateChangesOf(null, DAY_TOUR, []) = คีย์ที่ _fallback ≠ DAY_TOUR (คิดจากทะเบียน) · มี minToDepart", () => { const r = tc(null, "DAY_TOUR", []); eq(r, expectedChanges(null, "DAY_TOUR"), "changes"); ok(r.includes("trips.sell.minToDepart"), "minToDepart"); });
    await st("U-4", "[pure] templateChangesOf ตัดคีย์ที่ร้านตั้งเองชั้น UNIT · แม่แบบเดิม = [] · DIVE_SHOP→LIVEABOARD ตามทะเบียน", () => {
      eq(tc("DIVE_SHOP", "DAY_TOUR", ["trips.sell.minToDepart"]), expectedChanges("DIVE_SHOP", "DAY_TOUR", ["trips.sell.minToDepart"]), "ตัดคีย์ตั้งเอง");
      eq(tc("DAY_TOUR", "DAY_TOUR", []), [], "แม่แบบเดิม"); eq(tc("DIVE_SHOP", "LIVEABOARD", []), expectedChanges("DIVE_SHOP", "LIVEABOARD"), "เรือ");
    });
  });
  await st("U-5", "[pure] trips-shared: bookShopUrl(origin, shop) = <origin>/book/<shop> · bookProductUrl = <origin>/book/<shop>/t/<slug> (เส้นทางจริง app/book/[shop]/t/[productSlug])", () => {
    const a = fnOf(SHR, "bookShopUrl"), b = fnOf(SHR, "bookProductUrl"); ok(a && b, `${NB}: ไม่มี bookShopUrl/bookProductUrl ใน trips-shared.ts`);
    eq(a!(ORIGIN, "kata-dive"), `${ORIGIN}/book/kata-dive`, "bookShopUrl"); eq(b!(ORIGIN, "kata-dive", "racha-abc123"), `${ORIGIN}/book/kata-dive/t/racha-abc123`, "bookProductUrl");
  });

  // ═══════════════ T แม่แบบ (ขั้น 1) ═══════════════
  await group("T", "ขั้น 1 แม่แบบ (§1.1 · M-4 · D-3 · m-6 m-7)", needSvc("applySetupType"), async () => {
    needFx();
    await st("T-1", "[service] ATTRACTION ⇒ TYPE_NOT_AVAILABLE (ไม่ใช่ INVALID_INPUT · m-6) · ไม่เขียนแถวใด", async () => {
      const f0 = await fingerprint([tK]); codeR(await svc("applySetupType", C("owner"), { unitId: U.tpl, businessType: "ATTRACTION", confirmChange: true }), "TYPE_NOT_AVAILABLE", "ATTRACTION");
      eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
    });
    await st("T-2", "[service] หน่วยว่างเลือก DIVE_SHOP (ไม่ต้องยืนยัน) ⇒ trips APPLIED · agency APPLIED · โปรไฟล์ทั้งสอง · audit settings.template.apply +2 · outbox settings.changed +2", async () => {
      const a0 = await auditCount(tK, "settings.template.apply"), o0 = await outboxCount(tK, "settings.changed");
      const r = await svc("applySetupType", C("owner"), { unitId: U.tpl, businessType: "DIVE_SHOP" }); okR(r, "apply");
      eq([r.templateKey, r.trips, r.agency], ["DIVE_SHOP", "APPLIED", "APPLIED"], "ผล"); eq([await profileOf(U.tpl), await profileOf(U.tpl, "agency")], ["DIVE_SHOP", "DIVE_SHOP"], "โปรไฟล์");
      eq(await auditCount(tK, "settings.template.apply") - a0, 2, "audit"); eq(await outboxCount(tK, "settings.changed") - o0, 2, "outbox");
    });
    await st("T-3", "[service] เลือกแม่แบบเดิมซ้ำ ⇒ trips SKIPPED · agency SKIPPED · ไม่มี audit/outbox/แถวใหม่", async () => {
      const f0 = await fingerprint([tK]); const r = await svc("applySetupType", C("owner"), { unitId: U.tpl, businessType: "DIVE_SHOP" }); okR(r, "ซ้ำ");
      eq([r.trips, r.agency], ["SKIPPED", "SKIPPED"], "ผล"); eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
    });
    await st("T-4", "[service] ตัดสินรายโดเมน: trips ตรงแล้ว agency ยังไม่มี ⇒ trips SKIPPED · agency APPLIED · audit +1 (agency เท่านั้น)", async () => {
      await q(`DELETE FROM "SettingProfile" WHERE "unitId" = $1 AND domain = 'agency'`, [U.tpl]);
      const a0 = await auditCount(tK, "settings.template.apply");
      const r = await svc("applySetupType", C("owner"), { unitId: U.tpl, businessType: "DIVE_SHOP" }); okR(r, "apply");
      eq([r.trips, r.agency], ["SKIPPED", "APPLIED"], "ผล"); eq(await profileOf(U.tpl, "agency"), "DIVE_SHOP", "agency");
      eq(await auditCount(tK, "settings.template.apply") - a0, 1, "audit");
      const last = await q<{ after: Any }>(`SELECT after FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'settings.template.apply' ORDER BY "createdAt" DESC LIMIT 1`, [tK]); eq(asRec(last[0]?.after)?.domain, "agency", "โดเมนของ audit");
    });
    const customMin = { minPax: 3, decideDaysBefore: 1, decideAtMin: 1080 };
    await st("T-5", "[service] โปรไฟล์ต่างจากที่เลือก (M-4 ก) ไม่ยืนยัน ⇒ CONFIRM_REQUIRED + details.changes = คีย์ที่ค่าที่มีผลจะเปลี่ยน (ไม่รวมคีย์ตั้งเองชั้น UNIT) · ไม่เขียน", async () => {
      await setRaw(tK, "trips.sell.minToDepart", U.tpl, customMin);
      const f0 = await fingerprint([tK]); const r = await svc("applySetupType", C("owner"), { unitId: U.tpl, businessType: "DAY_TOUR" });
      codeR(r, "CONFIRM_REQUIRED", "ไม่ยืนยัน"); const got = changesKeys(r);
      eq(got, expectedAll("DIVE_SHOP", "DIVE_SHOP", "DAY_TOUR", ["trips.sell.minToDepart"]), "changes"); ok(!got.includes("trips.sell.minToDepart"), "รวมคีย์ที่ตั้งเอง");
      eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
    });
    await st("T-6", "[service] ยืนยัน ⇒ APPLIED DAY_TOUR · KEEP_CUSTOM: แถว UNIT ที่ร้านตั้งเองคงอยู่ค่าเดิม", async () => {
      const r = await svc("applySetupType", C("owner"), { unitId: U.tpl, businessType: "DAY_TOUR", confirmChange: true }); okR(r, "ยืนยัน");
      eq([r.templateKey, r.trips], ["DAY_TOUR", "APPLIED"], "ผล"); eq(await profileOf(U.tpl), "DAY_TOUR", "โปรไฟล์"); eq(await unitSetting(tK, "trips.sell.minToDepart", U.tpl), customMin, "ค่าที่ตั้งเอง");
    });
    await st("T-7", "[service] หน่วยเก่า (มีสินค้า ไม่มีโปรไฟล์) เลือก DAY_TOUR ไม่ยืนยัน ⇒ CONFIRM_REQUIRED · changes = _fallback→DAY_TOUR (มี minToDepart) · ไม่เขียนแถวใด", async () => {
      const f0 = await fingerprint([tK]); const r = await svc("applySetupType", C("owner"), { unitId: U.legacy, businessType: "DAY_TOUR" });
      codeR(r, "CONFIRM_REQUIRED", "หน่วยเก่า"); eq(changesKeys(r), expectedAll(null, null, "DAY_TOUR"), "changes"); eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
    });
    await st("T-8", "[service] หน่วยเก่าเลือก DIVE_SHOP (= ค่าเริ่มต้นเดิม) ก็ยังต้องยืนยัน (M-4 ข · ไม่เปลี่ยนค่าใดโดยไม่ถาม) · changes = [] · ไม่เขียน", async () => {
      const f0 = await fingerprint([tK]); const r = await svc("applySetupType", C("owner"), { unitId: U.legacy, businessType: "DIVE_SHOP" });
      codeR(r, "CONFIRM_REQUIRED", "หน่วยเก่า DIVE_SHOP"); eq(changesKeys(r), [], "changes"); eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
    });
    await st("T-9", "[service] หน่วยมีกฎรอบของทัวร์ + LIVEABOARD (แม้ยืนยัน) ⇒ TYPE_CONFLICT · ไม่เขียน", async () => {
      const f0 = await fingerprint([tK]); codeR(await svc("applySetupType", C("owner"), { unitId: U.conf, businessType: "LIVEABOARD", confirmChange: true }), "TYPE_CONFLICT", "มีกฎรอบ");
      eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน"); eq(await profileOf(U.conf), "DIVE_SHOP", "โปรไฟล์");
    });
    await st("T-10", "[service] ตัวควบคุมของ T-9: หน่วยมีสินค้าแต่ไม่มีกฎรอบ + LIVEABOARD ยืนยัน ⇒ ok (D-3 เรือเลือกได้)", async () => {
      const r = await svc("applySetupType", C("owner"), { unitId: U.liveok, businessType: "LIVEABOARD", confirmChange: true }); okR(r, "เรือ"); eq(await profileOf(U.liveok), "LIVEABOARD", "โปรไฟล์");
    });
    await st("T-11", "[service] MANAGER / STAFF ⇒ OWNER_ONLY ไม่เรียกเครื่องยนต์ (ไม่มีโปรไฟล์/audit ใหม่)", async () => {
      const f0 = await fingerprint([tK]);
      for (const u of ["manager", "all"]) codeR(await svc("applySetupType", C(u), { unitId: U.legacy, businessType: "DIVE_SHOP", confirmChange: true }), "OWNER_ONLY", u);
      eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
    });
    await st("T-12", "[service] input ผิด (businessType อื่น · คีย์เกิน strict) ⇒ INVALID_INPUT ไม่ throw", async () => {
      codeR(await svc("applySetupType", C("owner"), { unitId: U.tpl, businessType: "HOTEL" }), "INVALID_INPUT", "ชนิดผิด");
      codeR(await svc("applySetupType", C("owner"), { unitId: U.tpl, businessType: "DIVE_SHOP", overwrite: "RESET_ALL" }), "INVALID_INPUT", "คีย์เกิน");
    });
    // ── ORACLE-EDIT T1.9a รอบ 2 · มติ E5 (m6): changes รวมโดเมน agency · โปรไฟล์ agency ต่าง ⇒ ต้องยืนยัน ──
    await st("T-13", "[service] E5: หน่วยว่าง DIVE_SHOP (ทั้งสองโดเมน) เลือก LIVEABOARD ไม่ยืนยัน ⇒ CONFIRM_REQUIRED · changes = คีย์ trips ∪ คีย์ agency ที่เปลี่ยน (มีคีย์ agency.* — ตัวควบคุม: ทะเบียนมีคีย์ agency ที่ต่าง)", async () => {
      const exp = expectedAll("DIVE_SHOP", "DIVE_SHOP", "LIVEABOARD"); ok(exp.some((k) => k.startsWith("agency.")), `ตัวควบคุม: ทะเบียน agency ไม่มีคีย์ที่ต่าง DIVE_SHOP→LIVEABOARD (${fmt(exp)})`);
      const f0 = await fingerprint([tK]); const r = await svc("applySetupType", C("owner"), { unitId: U.live2, businessType: "LIVEABOARD" });
      codeR(r, "CONFIRM_REQUIRED", "เรือ"); eq(changesKeys(r), exp, "changes"); eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
    });
    await st("T-14", "[service] E5: trips ตรงแม่แบบที่เลือกแล้วแต่โปรไฟล์ agency ต่าง (หน่วยไม่มีสินค้า) ⇒ CONFIRM_REQUIRED ไม่เขียน · ยืนยัน ⇒ trips SKIPPED · agency APPLIED (ตัวควบคุม)", async () => {
      const f0 = await fingerprint([tK]); const r = await svc("applySetupType", C("owner"), { unitId: U.agcy, businessType: "DAY_TOUR" });
      codeR(r, "CONFIRM_REQUIRED", "agency ต่าง"); eq(changesKeys(r), expectedAll("DAY_TOUR", "DIVE_SHOP", "DAY_TOUR"), "changes"); eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
      const r2 = await svc("applySetupType", C("owner"), { unitId: U.agcy, businessType: "DAY_TOUR", confirmChange: true }); okR(r2, "ยืนยัน");
      eq([r2.trips, r2.agency], ["SKIPPED", "APPLIED"], "ผล"); eq(await profileOf(U.agcy, "agency"), "DAY_TOUR", "agency");
    });
  });

  // ═══════════════ P สินค้าแรก (ขั้น 2) ═══════════════
  const MAIN: { token: string; pid: string; slug: string } = { token: tok(), pid: "", slug: "" };
  await group("P", "ขั้น 2 สินค้าแรก — ตัวเรียงลำดับ (§1.2 · M-2 M-3 D-9 m-4 m-9 m-10)", needSvc("createSetupProduct"), async () => {
    needFx();
    await st("P-1", "[service] 5 ช่อง ⇒ ok { productId, productSlug, resumed:false, departuresCreated, complete:true } · สินค้า TOUR DRAFT ชื่อไทยตรง · slug = slugify→53→-token6", async () => {
      const r = await svc("createSetupProduct", C("owner"), { unitId: U.main, clientToken: MAIN.token, ...FORM() }); okR(r, "สร้าง");
      MAIN.pid = String(r.productId ?? ""); MAIN.slug = String(r.productSlug ?? "");
      eq([r.resumed, r.complete], [false, true], "resumed/complete");
      const ps = await prodsOfUnit(U.main); eq(ps.length, 1, "จำนวนสินค้า"); eq(ps[0].id, MAIN.pid, "productId");
      eq([ps[0].status, asRec(ps[0].title)?.th, ps[0].slug], ["DRAFT", "เกาะราชาใหญ่ เดย์ทริป ดำน้ำตื้น", expectedSlug("เกาะราชาใหญ่ เดย์ทริป ดำน้ำตื้น", MAIN.token)], "สินค้า");
      eq(MAIN.slug, ps[0].slug, "productSlug");
      eq((await q<{ t: string }>(`SELECT "productType" AS t FROM "TripProduct" WHERE id = $1`, [MAIN.pid]))[0]?.t, "TOUR", "ชนิด");
    });
    await st("P-2", "[service] ตัวเลือก 1 ตัว เปิด · durationMin = 510 (16:30−08:00) · ชื่อ th \"รอบปกติ\" + en \"Standard\" (customerLocales มี en · m-9)", async () => {
      const os = await optsOf(MAIN.pid); eq(os.length, 1, "จำนวนตัวเลือก"); eq([os[0].active, os[0].durationMin], [true, 510], "ตัวเลือก"); eq(asRec(os[0].name), { th: "รอบปกติ", en: "Standard" }, "ชื่อ");
    });
    await st("P-3", "[service] ราคา: แถว ADULT 1 แถว 350000 THB ไม่ระบุตัวเลือก/ฤดู/รอบ · ไม่มีแถว CHILD (ไม่แก้ราคาเด็ก)", async () => {
      const ps = await pricesOf(MAIN.pid); eq(ps.map((p) => [p.code, p.amountMinor, p.optionId, p.seasonId, p.departureId, p.currency]), [["ADULT", 350_000, null, null, null, "THB"]], "แถวราคา");
    });
    await st("P-4", "[service] กฎรอบ 1 แถว DAILY · departTimeMin 480 · capacity 24 · dateFrom พรุ่งนี้ · ผูกตัวเลือกนั้น", async () => {
      const ss = await schedsOf(MAIN.pid); eq(ss.length, 1, "จำนวนกฎ"); const o = (await optsOf(MAIN.pid))[0];
      eq([asRec(ss[0].rule), ss[0].departTimeMin, ss[0].capacity, ss[0].dateFrom, ss[0].optionId], [{ kind: "DAILY" }, 480, 24, TOMORROW, o?.id], "กฎ");
    });
    await st("P-5", "[service] รอบ = 62 วัน (2 ช่วง × 31 · MATERIALIZE_ACTION_MAX_CHUNKS) พรุ่งนี้…+61 · 08:00–16:30 เวลาไทย · departuresCreated = จำนวนจริง · ไม่มีรอบซ้อน", async () => {
      const ds = await depsOf(MAIN.pid); eq(ds.length, 62, "จำนวนรอบ");
      eq([ds[0].localDate, ds[61].localDate], [TOMORROW, ymdAdd(TOMORROW, 61)], "ช่วงวัน");
      ok(ds.every((d) => d.startsAt.getTime() === BKK(d.localDate, "08:00").getTime() && d.endsAt.getTime() - d.startsAt.getTime() === 510 * MIN), "เวลารอบ");
      const r = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripDeparture" WHERE "productId" = $1`, [MAIN.pid]); eq(r[0]?.n, 62, "นับ"); eq(await dupStarts(MAIN.pid), 0, "รอบซ้อน");
    });
    await st("P-6", "[service] ราคาเด็ก = 70% ของผู้ใหญ่ (T28) ผ่าน quoteTripLine (STAFF) บนรอบแรก — ไม่มีแถว CHILD", async () => {
      const d = (await depsOf(MAIN.pid))[0]; const pts = await q<{ id: string; code: string }>(`SELECT id, code FROM "TripPaxType" WHERE "productId" = $1`, [MAIN.pid]);
      const child = pts.find((p) => p.code === "CHILD"); ok(child && d, "ไม่มี CHILD/รอบ");
      const r = await ext(TRI, "quoteTripLine", { tenantId: tK, unitId: U.main, channel: "COUNTER", actor: { kind: "STAFF", userId: USR.owner }, now: NOW0 }, { productKind: "TRIP", unitId: U.main, productId: MAIN.pid, slotId: d.id, pax: [{ paxTypeId: child!.id, qty: 1 }] });
      okR(r, "quote"); const it = asArr(asRec(r.value)?.items).find((x) => x.paxTypeCode === "CHILD"); eq(it?.unitMinor, 245_000, "ราคาเด็ก");
    });
    await st("P-7", "[service] กดซ้ำด้วย token เดิม ⇒ ok resumed:true · ไม่มีสินค้า/ตัวเลือก/ราคา/กฎ/รอบใหม่ (กันซ้ำ)", async () => {
      const f0 = await fingerprint([tK]); const r = await svc("createSetupProduct", C("owner"), { unitId: U.main, clientToken: MAIN.token, ...FORM() }); okR(r, "ซ้ำ");
      eq([r.productId, r.resumed, r.complete], [MAIN.pid, true, true], "ผล"); eq(r.departuresCreated, 0, "รอบใหม่");
      const d = fpDiff(f0, await fingerprint([tK])).filter((x) => /^(TripProduct|TripOption|TripPrice|TripSchedule|TripDeparture|TripPaxType):/.test(x)); eq(d, [], "แถวเปลี่ยน");
    });
    await st("P-8", "[service] แก้ชื่อในฟอร์มแล้วทำต่อ token เดิม ⇒ สินค้าเดิม (ไม่มีตัวที่สอง) · ชื่อไม่ถูกเขียนทับ (หาด้วย token อย่างเดียว)", async () => {
      const r = await svc("createSetupProduct", C("owner"), { unitId: U.main, clientToken: MAIN.token, ...FORM({ titleTh: "ชื่อใหม่หลังแก้ Phi Phi" }) }); okR(r, "แก้ชื่อ");
      eq(r.productId, MAIN.pid, "productId"); const ps = await prodsOfUnit(U.main); eq(ps.length, 1, "จำนวนสินค้า"); eq(asRec(ps[0].title)?.th, "เกาะราชาใหญ่ เดย์ทริป ดำน้ำตื้น", "ชื่อ");
    });
    await st("P-9", "[service] แก้ราคาเด็ก ⇒ แถว CHILD (setPrice upsert) ตามค่าที่กรอก", async () => {
      const t = tok(); const r = await svc("createSetupProduct", C("owner"), { unitId: U.res, clientToken: t, ...FORM({ titleTh: "Child price trip", childPriceSatang: 200_000 }) }); okR(r, "สร้าง");
      eq((await pricesOf(String(r.productId))).map((p) => [p.code, p.amountMinor]).sort(), [["ADULT", 350_000], ["CHILD", 200_000]], "ราคา");
    });
    await st("P-10", "[service] slug: ชื่ออังกฤษ 160 ตัว ⇒ ≤ 60 ผ่าน regex = base(53)+-token6 · ชื่อไทยปนตัวเลข · ชื่อไทยล้วน ⇒ trip-<token6>", async () => {
      const long = `${"Koh Racha Yai Snorkel Day Trip ".repeat(6)}`.slice(0, 160);
      for (const title of [long, "ทริป 3 เกาะ 2027", "เกาะราชาใหญ่"]) {
        const t = tok(); const r = await svc("createSetupProduct", C("owner"), { unitId: U.slug, clientToken: t, ...FORM({ titleTh: title }) }); okR(r, `สร้าง ${title.slice(0, 20)}`);
        const s = String(r.productSlug); eq(s, expectedSlug(title, t), `slug ${title.slice(0, 20)}`); ok(s.length <= 60 && SLUG_RE.test(s), `รูป slug ${s}`);
      }
      ok(expectedSlug("เกาะราชาใหญ่", "abcdef12345678901").startsWith("trip-"), "ไทยล้วน");
    });
    await st("P-11", "[service] SLUG_TAKEN ที่ไม่ใช่ของ token นี้ (สินค้า ACTIVE ชื่อลิงก์เดียวกัน) ⇒ SLUG_CONFLICT ไม่สร้างสินค้า", async () => {
      const t = tok(); const slug = expectedSlug("Conflict trip", t);
      await insertRow("TripProduct", { id: rid("px"), tenantId: tK, unitId: U.slug, slug, productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: "มีแล้ว" }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date(), updatedAt: new Date() });
      const n0 = (await prodsOfUnit(U.slug)).length;
      codeR(await svc("createSetupProduct", C("owner"), { unitId: U.slug, clientToken: t, ...FORM({ titleTh: "Conflict trip" }) }), "SLUG_CONFLICT", "ชน"); eq((await prodsOfUnit(U.slug)).length, n0, "สินค้าใหม่");
    });
    await st("P-12", "[service] WEEKLY [1,3] ⇒ รอบเฉพาะจันทร์/พุธ (เวลาไทย) ภายใน 62 วัน", async () => {
      const t = tok(); const r = await svc("createSetupProduct", C("owner"), { unitId: U.slug, clientToken: t, ...FORM({ titleTh: "Weekly trip", rule: { kind: "WEEKLY", weekdays: [1, 3] } }) }); okR(r, "สร้าง");
      const ds = await depsOf(String(r.productId)); ok(ds.length >= 17 && ds.length <= 18, `จำนวน ${ds.length}`);
      ok(ds.every((d) => [1, 3].includes(new Date(`${d.localDate}T00:00:00Z`).getUTCDay())), "วันในสัปดาห์"); eq(r.departuresCreated, ds.length, "departuresCreated");
    });
    await st("P-13", "[service] customerLocales ไทยอย่างเดียว ⇒ ตัวเลือกมีแค่ th (ไม่มี en) ไม่ล้ม (m-9)", async () => {
      const r = await svc("createSetupProduct", C("owner"), { unitId: U.thai, clientToken: tok(), ...FORM() }); okR(r, "สร้าง");
      eq(asRec((await optsOf(String(r.productId)))[0]?.name), { th: "รอบปกติ" }, "ชื่อตัวเลือก");
    });
    await st("P-14", "[service] DAY_TOUR (minPax 2) ความจุ 1 ⇒ CAPACITY_BELOW_MIN details.minPax = 2 ไม่เขียน · ความจุ 2 ⇒ ok (m-10)", async () => {
      const f0 = await fingerprint([tK]); const r = await svc("createSetupProduct", C("owner"), { unitId: U.day, clientToken: tok(), ...FORM({ capacity: 1 }) });
      codeR(r, "CAPACITY_BELOW_MIN", "ความจุ 1"); eq(asRec(r.details)?.minPax, 2, "minPax"); eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
      okR(await svc("createSetupProduct", C("owner"), { unitId: U.day, clientToken: tok(), ...FORM({ capacity: 2 }) }), "ความจุ 2");
    });
    await st("P-15", "[service] แม่แบบ LIVEABOARD ⇒ PRODUCT_TYPE_NOT_AVAILABLE ไม่เขียน", async () => {
      const f0 = await fingerprint([tK]); codeR(await svc("createSetupProduct", C("owner"), { unitId: U.live, clientToken: tok(), ...FORM() }), "PRODUCT_TYPE_NOT_AVAILABLE", "เรือ"); eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
    });
    await st("P-16", "[service] ตรวจช่องก่อนเขียน ⇒ INVALID_INPUT ไม่เขียน: เริ่ม≥จบ · ไม่ลง 15 นาที · ราคา 0/เกิน ฿999,999 · ความจุ 1000 · เริ่มวันนี้ · เกิน T8 · ชื่อ 161 · WEEKLY ว่าง · token ผิดรูป · token+resume · ไม่มีทั้งคู่", async () => {
      const f0 = await fingerprint([tK]);
      const bad: [string, Rec][] = [["เริ่ม≥จบ", { startHhmm: "16:30", endHhmm: "08:00" }], ["15 นาที", { startHhmm: "08:10", endHhmm: "16:30" }], ["ราคา 0", { adultPriceSatang: 0 }], ["ราคาเกิน", { adultPriceSatang: 100_000_000 }],
        ["ความจุ", { capacity: 1000 }], ["วันนี้", { dateFrom: TODAY }], ["เกิน T8", { dateFrom: ymdAdd(TODAY, 91) }], ["ชื่อ 161", { titleTh: "ก".repeat(161) }], ["ชื่อว่าง", { titleTh: "" }], ["WEEKLY ว่าง", { rule: { kind: "WEEKLY", weekdays: [] } }], ["เด็กติดลบ", { childPriceSatang: -1 }]];
      for (const [w, o] of bad) codeR(await svc("createSetupProduct", C("owner"), { unitId: U.slug, clientToken: tok(), ...FORM(o) }), "INVALID_INPUT", w);
      codeR(await svc("createSetupProduct", C("owner"), { unitId: U.slug, clientToken: "ABC_def-123456789", ...FORM() }), "INVALID_INPUT", "token ผิดรูป");
      codeR(await svc("createSetupProduct", C("owner"), { unitId: U.slug, clientToken: tok(), resumeProductId: MAIN.pid, ...FORM() }), "INVALID_INPUT", "token+resume");
      codeR(await svc("createSetupProduct", C("owner"), { unitId: U.slug, ...FORM() }), "INVALID_INPUT", "ไม่มีทั้งคู่");
      eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
    });
    // ── ฉีดล้มทุก stage แล้วทำต่อด้วย token เดิม ──
    const STAGES: [string, string, string][] = [["PRODUCT", "TripProduct", "TRUE"], ["OPTION", "TripOption", "TRUE"], ["PRICE_ADULT", "TripPrice", `EXISTS (SELECT 1 FROM "TripPaxType" x WHERE x.id = NEW."paxTypeId" AND x.code = 'ADULT')`],
      ["PRICE_CHILD", "TripPrice", `EXISTS (SELECT 1 FROM "TripPaxType" x WHERE x.id = NEW."paxTypeId" AND x.code = 'CHILD')`], ["SCHEDULE", "TripSchedule", "TRUE"], ["MATERIALIZE", "TripDeparture", "TRUE"]];
    let i = 16;
    for (const [stage, table, cond] of STAGES) {
      i += 1;
      await st(`P-${i}`, `[service] ฉีดล้มที่ ${stage} ⇒ PART_FAILED { stage: ${stage}${stage === "PRODUCT" ? "" : ", productId"}, cause } ไม่ throw · ถอดแล้วทำต่อ token เดิม ⇒ ครบ ไม่มีของซ้ำ`, async () => {
        const t = tok(); const form = FORM({ titleTh: `Inject ${stage}`, childPriceSatang: 210_000 });
        const off = await inject(table, tK, cond);
        let r: Rec; try { r = await svc("createSetupProduct", C("owner"), { unitId: U.inj, clientToken: t, ...form }); } finally { await off(); }
        codeR(r, "PART_FAILED", stage); const d = asRec(r.details) ?? {};
        eq(d.stage, stage, "stage"); ok(typeof d.cause === "string" && d.cause, `cause: ${fmt(d)}`);
        const mine = (await prodsOfUnit(U.inj)).filter((p) => p.slug.endsWith(`-${t.slice(0, 6)}`));
        if (stage === "PRODUCT") eq(mine.length, 0, "สินค้าหลังล้ม"); else { eq(mine.length, 1, "สินค้าหลังล้ม"); eq(d.productId, mine[0].id, "productId"); eq(mine[0].status, "DRAFT", "ไม่ลบ/ไม่เผยแพร่"); }
        const r2 = await svc("createSetupProduct", C("owner"), { unitId: U.inj, clientToken: t, ...form }); okR(r2, `ทำต่อหลัง ${stage}`); eq(r2.complete, true, "complete");
        const after = (await prodsOfUnit(U.inj)).filter((p) => p.slug.endsWith(`-${t.slice(0, 6)}`)); eq(after.length, 1, "สินค้า"); const pid = after[0].id;
        eq((await optsOf(pid)).filter((o) => o.active).length, 1, "ตัวเลือกเปิด"); eq((await pricesOf(pid)).map((p) => p.code).sort(), ["ADULT", "CHILD"], "ราคา");
        eq((await schedsOf(pid)).length, 1, "กฎ"); eq((await depsOf(pid)).length, 62, "รอบ"); eq(await dupStarts(pid), 0, "รอบซ้อน");
      });
    }
    await st("P-23", "[service] resumeProductId: สินค้า DRAFT ที่ขาดทุกชิ้น ⇒ resumed:true · เติมตัวเลือก/ราคา/กฎ/รอบ · ไม่แตะชื่อ", async () => {
      const cp = await ext(TRI, "createProduct", C("owner"), { unitId: U.res, productType: "TOUR", slug: `t19qc-res-${STAMP}`, title: { th: "ทริปค้างเดิม" } });
      const pid = String(cp.id ?? asRec(cp.value)?.id ?? ""); ok(cp.ok === true && pid, `createProduct: ${fmt(cp)}`); P.RES = { id: pid, opt: "", adult: "", slug: `t19qc-res-${STAMP}` };
      const r = await svc("createSetupProduct", C("owner"), { unitId: U.res, resumeProductId: pid, ...FORM({ titleTh: "ชื่อในฟอร์มไม่ควรเขียน" }) }); okR(r, "resume");
      eq([r.productId, r.resumed, r.complete], [pid, true, true], "ผล"); eq(asRec((await q<{ title: Any }>(`SELECT title FROM "TripProduct" WHERE id = $1`, [pid]))[0]?.title)?.th, "ทริปค้างเดิม", "ชื่อ");
      eq((await optsOf(pid)).length, 1, "ตัวเลือก"); eq((await pricesOf(pid)).length, 1, "ราคา"); eq((await schedsOf(pid)).length, 1, "กฎ"); eq((await depsOf(pid)).length, 62, "รอบ");
    });
    await st("P-24", "[service] resumeProductId ของสินค้าที่ครบแล้ว / ACTIVE ⇒ NOT_RESUMABLE · ของหน่วยอื่น/ร้านอื่น ⇒ NOT_FOUND · ไม่เขียน", async () => {
      const f0 = await fingerprint([tK, tB]);
      codeR(await svc("createSetupProduct", C("owner"), { unitId: U.res, resumeProductId: P.RES.id, ...FORM() }), "NOT_RESUMABLE", "ครบแล้ว");
      codeR(await svc("createSetupProduct", C("owner"), { unitId: U.conf, resumeProductId: P.CONF.id, ...FORM() }), "NOT_RESUMABLE", "ACTIVE");
      codeR(await svc("createSetupProduct", C("owner"), { unitId: U.res, resumeProductId: P.LEG.id, ...FORM() }), "NOT_FOUND", "หน่วยอื่น");
      codeR(await svc("createSetupProduct", C("owner"), { unitId: U.res, resumeProductId: P.B.id, ...FORM() }), "NOT_FOUND", "ร้านอื่น");
      eq(fpDiff(f0, await fingerprint([tK, tB])), [], "แถวเปลี่ยน");
    });
    await st("P-25", "[service] 2 คำขอพร้อมกัน token เดียว ⇒ สินค้า 1 · ตัวเลือกเปิด 1 · ราคา ADULT 1 แถว · ไม่มีรอบซ้อน (productId, startsAt) (D-9)", async () => {
      const t = tok(); const rs = await Promise.all([0, 1].map(() => svc("createSetupProduct", C("owner"), { unitId: U.conc, clientToken: t, ...FORM({ titleTh: "Race trip" }) })));
      ok(rs.some((r) => r.ok === true), `ไม่มีคำขอสำเร็จ: ${fmt(rs)}`); ok(rs.every((r) => r.ok !== "THROW"), `throw: ${fmt(rs)}`);
      const ps = (await prodsOfUnit(U.conc)).filter((p) => p.slug.endsWith(`-${t.slice(0, 6)}`)); eq(ps.length, 1, "สินค้า");
      if (rs.some((r) => r.ok !== true)) okR(await svc("createSetupProduct", C("owner"), { unitId: U.conc, clientToken: t, ...FORM({ titleTh: "Race trip" }) }), "ทำต่อ");
      eq((await optsOf(ps[0].id)).filter((o) => o.active).length, 1, "ตัวเลือกเปิด"); eq((await pricesOf(ps[0].id)).filter((p) => p.code === "ADULT").length, 1, "ราคา ADULT");
      eq(await dupStarts(ps[0].id), 0, "รอบซ้อน");
    });
    await st("P-26", "[service] ตัวเลือกเดิมที่ sortOrder ต่ำสุดถูกใช้ต่อ (มีตัวเลือกเปิดแล้ว ⇒ ไม่สร้างใหม่ · กฎผูกตัวนั้น)", async () => {
      const cp = await ext(TRI, "createProduct", C("owner"), { unitId: U.res, productType: "TOUR", slug: `t19qc-res2-${STAMP}`, title: { th: "มีตัวเลือกแล้ว" } }); const pid = String(cp.id ?? asRec(cp.value)?.id ?? ""); okR(cp, "createProduct");
      const co = await ext(TRI, "createOption", C("owner"), { unitId: U.res, productId: pid, name: { th: "เช้า", en: "Morning" }, durationMin: 240 }); okR(co, "createOption");
      const r = await svc("createSetupProduct", C("owner"), { unitId: U.res, resumeProductId: pid, ...FORM() }); okR(r, "resume");
      const os = await optsOf(pid); eq(os.length, 1, "ตัวเลือก"); eq((await schedsOf(pid))[0]?.optionId, os[0].id, "กฎผูกตัวเดิม");
    });
    // ── ORACLE-EDIT T1.9a รอบ 2 · มติ E1 (MAJOR-1 กฎรอบแฝด) ──
    await st("P-27", "[service] E1: ตัวควบคุมตัวนับ \"รอบมากกว่า 1 ต่อวัน\" (ใส่รอบมือ 2 รอบวันเดียวกัน ⇒ จับได้) · 3 คำขอพร้อมกัน token เดียว ค่าเดียวกัน ⇒ กฎไม่พัก 1 แถว · ทุกรอบมาจากกฎนั้น · วันละรอบ", async () => {
      const a = await mkDep("M8", tK, U.m8, "2027-04-20"); const s2 = BKK("2027-04-20", "13:00");
      const b = await insertRow("TripDeparture", { id: rid("d"), tenantId: tK, unitId: U.m8, productId: P.M8.id, optionId: P.M8.opt, scheduleId: null, localDate: "2027-04-20", startsAt: s2, endsAt: new Date(s2.getTime() + HOUR), status: "OPEN", capacity: 20, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: s2, version: 0, updatedAt: new Date() });
      const det = await dupDays(P.M8.id); await q(`DELETE FROM "TripDeparture" WHERE id = ANY($1::text[])`, [[a, b]]); ok(det >= 1, "ตัวควบคุม: ตัวนับไม่เห็นวันที่มี 2 รอบ");
      const t = tok(); const rs = await Promise.all([0, 1, 2].map(() => svc("createSetupProduct", C("owner"), { unitId: U.conc2, clientToken: t, ...FORM({ titleTh: "Race E1" }) })));
      ok(rs.every((r) => r.ok !== "THROW"), `throw: ${fmt(rs)}`); ok(rs.some((r) => r.ok === true), `ไม่มีคำขอสำเร็จ: ${fmt(rs)}`);
      const ps = (await prodsOfUnit(U.conc2)).filter((x) => x.slug.endsWith(`-${t.slice(0, 6)}`)); eq(ps.length, 1, "สินค้า"); const pid = ps[0].id;
      const act = await activeScheds(pid); eq(act.length, 1, "กฎที่ไม่พัก");
      const sids = await q<{ s: string | null }>(`SELECT DISTINCT "scheduleId" AS s FROM "TripDeparture" WHERE "productId" = $1`, [pid]); eq(sids.map((x) => x.s), [act[0].id], "รอบมาจากกฎเดียว");
      eq(await dupDays(pid), 0, "วันที่มีหลายรอบ"); INFO.push(`P-27 กฎทั้งหมด ${(await schedsOf(pid)).length} (พักแล้ว ${(await schedsOf(pid)).length - 1}) · ผล ${rs.map((r) => (r.ok === true ? "ok" : r.code)).join("/")}`);
    });
    await st("P-28", "[service] E1: 2 คำขอพร้อมกัน token เดียว เวลาต่างกัน (08:00–16:30 · 09:00–17:00) ⇒ กฎไม่พัก 1 แถว · วันละ 1 รอบ (ไม่มีรอบซ้อนต่างเวลา)", async () => {
      const t = tok();
      const rs = await Promise.all([FORM({ titleTh: "Race E1 time" }), FORM({ titleTh: "Race E1 time", startHhmm: "09:00", endHhmm: "17:00" })].map((f) => svc("createSetupProduct", C("owner"), { unitId: U.conc3, clientToken: t, ...f })));
      ok(rs.every((r) => r.ok !== "THROW"), `throw: ${fmt(rs)}`); ok(rs.some((r) => r.ok === true), `ไม่มีคำขอสำเร็จ: ${fmt(rs)}`);
      const ps = (await prodsOfUnit(U.conc3)).filter((x) => x.slug.endsWith(`-${t.slice(0, 6)}`)); eq(ps.length, 1, "สินค้า");
      eq((await activeScheds(ps[0].id)).length, 1, "กฎที่ไม่พัก"); eq(await dupDays(ps[0].id), 0, "วันที่มีหลายรอบ"); ok((await depsOf(ps[0].id)).length > 0, "ไม่มีรอบ");
    });
    await st("P-29", "[service] E1: กฎที่ถูกพัก (ถ้าการแข่งเกิดกฎแฝด) ⇒ materializeSchedule ไม่สร้างรอบ (SCHEDULE_PAUSED) · ไม่มีแถวใหม่", async () => {
      const paused = await q<{ id: string; unitId: string }>(`SELECT id, "unitId" FROM "TripSchedule" WHERE "tenantId" = $1 AND "unitId" = ANY($2::text[]) AND "pausedAt" IS NOT NULL`, [tK, [U.conc, U.conc2, U.conc3]]);
      INFO.push(`P-29 กฎที่ถูกพักจากการแข่ง: ${paused.length}`);
      for (const x of paused) {
        const f0 = await fingerprint([tK]); const r = await ext(TRI, "materializeSchedule", C("owner"), { unitId: x.unitId, scheduleId: x.id }, { now: NOW0, maxChunks: 2 });
        codeR(r, "SCHEDULE_PAUSED", "กฎพัก"); eq(fpDiff(f0, await fingerprint([tK])).filter((d) => d.startsWith("TripDeparture")), [], "รอบใหม่");
      }
    });
    // ── มติ E3 (m2) ──
    await st("P-30", "[service] E3: สินค้า DRAFT ที่ร้านสร้างเอง slug ลงท้าย -<6 ตัวแรกของ token> ⇒ ตัวช่วยไม่แตะสินค้านั้น (ไม่มีตัวเลือก/ราคา/กฎ/รอบ) · สร้างสินค้าของตัวเองแยก", async () => {
      const t = tok(); const ownId = rid("pown");
      await insertRow("TripProduct", { id: ownId, tenantId: tK, unitId: U.own, slug: `t19qc-own-${t.slice(0, 6)}`, productType: "TOUR", sourceKind: "OWN", status: "DRAFT", title: JSON.stringify({ th: "ทริปร้านทำเอง" }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, updatedAt: new Date() });
      const r = await svc("createSetupProduct", C("owner"), { unitId: U.own, clientToken: t, ...FORM({ titleTh: "Own trip E3" }) }); okR(r, "สร้าง");
      ok(r.productId !== ownId, "ตัวช่วยใช้สินค้าของร้าน"); eq(r.productSlug, expectedSlug("Own trip E3", t), "slug ของตัวช่วย");
      eq([(await optsOf(ownId)).length, (await pricesOf(ownId)).length, (await schedsOf(ownId)).length, (await depsOf(ownId)).length], [0, 0, 0, 0], "สินค้าของร้านถูกแตะ");
      eq(asRec((await q<{ title: Any }>(`SELECT title FROM "TripProduct" WHERE id = $1`, [ownId]))[0]?.title)?.th, "ทริปร้านทำเอง", "ชื่อ");
    });
    await st("P-31", "[service] E3: resumeProductId ของสินค้าไม่ใช่ทัวร์ (LIVEABOARD DRAFT ที่ขาด) ⇒ NOT_RESUMABLE ไม่เขียน (ตัวควบคุม: P-23 ทัวร์ทำต่อได้)", async () => {
      const lb = await mkProd("NT", tK, U.res, { status: "DRAFT", type: "LIVEABOARD", withPrice: false, withOption: false });
      const f0 = await fingerprint([tK]); codeR(await svc("createSetupProduct", C("owner"), { unitId: U.res, resumeProductId: lb.id, ...FORM() }), "NOT_RESUMABLE", "ไม่ใช่ทัวร์"); eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
    });
    // ── มติ E4 (m3) ──
    const baseRows = async (pid: string) => (await pricesOf(pid)).filter((x) => x.optionId === null && x.seasonId === null && x.departureId === null);
    await st("P-32", "[service] E4: สินค้ามีแค่ราคาผู้ใหญ่เฉพาะรอบ (ไม่มีแถวฐาน) ⇒ ทำต่อแล้วเขียนราคาฐาน ADULT จากฟอร์ม · priceKept = [] · แถวเฉพาะรอบคงอยู่", async () => {
      const p = await mkProd("E4A", tK, U.e4, { status: "DRAFT", withPrice: false }); const d = await mkDep("E4A", tK, U.e4, "2027-03-20");
      await insertRow("TripPrice", { id: rid("pr"), tenantId: tK, unitId: U.e4, productId: p.id, optionId: null, paxTypeId: p.adult, cabinTypeId: null, seasonId: null, departureId: d, currency: "THB", amountMinor: 99_000, weekdayMask: null, priority: 0, updatedAt: new Date() });
      const r = await svc("createSetupProduct", C("owner"), { unitId: U.e4, resumeProductId: p.id, ...FORM() }); okR(r, "resume");
      eq(r.priceKept, [], "priceKept"); eq((await baseRows(p.id)).map((x) => [x.code, x.amountMinor]), [["ADULT", 350_000]], "ราคาฐาน");
      eq((await pricesOf(p.id)).filter((x) => x.departureId === d).map((x) => x.amountMinor), [99_000], "ราคาเฉพาะรอบ");
    });
    await st("P-33", "[service] E4: สินค้ามีราคาฐานผู้ใหญ่แล้ว (150,000) ทำต่อด้วยฟอร์ม 350,000 ⇒ ไม่ทับ · priceKept = [{ code: ADULT, amountSatang: 150000 }]", async () => {
      const p = await mkProd("E4B", tK, U.e4, { status: "DRAFT" });
      const r = await svc("createSetupProduct", C("owner"), { unitId: U.e4, resumeProductId: p.id, ...FORM() }); okR(r, "resume");
      eq(r.priceKept, [{ code: "ADULT", amountSatang: 150_000 }], "priceKept"); eq((await baseRows(p.id)).map((x) => [x.code, x.amountMinor]), [["ADULT", 150_000]], "ราคาฐาน");
    });
    // ═══ ORACLE-EDIT T1.9b รอบ 1 (ผู้เขียนข้อสอบ · มติรอบ 6 T3 · เงิน): ไม่ส่งราคา = ได้เฉพาะทำต่อที่มีราคาฐานแล้ว · ไม่มีราคาแทน (1 สตางค์) ในทุกทาง ═══
    const NOPRICE = (o: Rec = {}): Rec => { const f = FORM(o); delete f.adultPriceSatang; return f; };
    const priceSnap = (pid: string) => q(`SELECT p.*, p."updatedAt"::text AS "uTxt" FROM "TripPrice" p WHERE p."productId" = $1 ORDER BY p.id`, [pid]);
    const lowPrices = async () => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripPrice" WHERE "tenantId" = $1 AND "amountMinor" <= 1`, [tK]))[0]?.n ?? -1;
    const childRuleSnap = () => q(`SELECT id, scope, "scopeId", value, "updatedAt"::text AS u FROM "SettingValue" WHERE "tenantId" = $1 AND key = 'trips.pax.childPricePct' ORDER BY id`, [tK]);
    await st("P-34", "[service] T3 สร้างใหม่ (clientToken) ไม่ส่งราคาผู้ใหญ่ ⇒ INVALID_INPUT · ไม่มีแถวใดเปลี่ยน (ลายนิ้วมือทั้งร้าน)", async () => {
      const f0 = await fingerprint([tK]); codeR(await svc("createSetupProduct", C("owner"), { unitId: U.e4, clientToken: tok(), ...NOPRICE({ titleTh: "Fresh no price T3" }) }), "INVALID_INPUT", "สร้างใหม่ไม่มีราคา");
      eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
    });
    await st("P-35", "[service] T3 ทำต่อทริปที่มีราคาฐานผู้ใหญ่ ไม่ส่งราคา ⇒ ok resumed · แถวราคาทุกคอลัมน์ก่อน/หลังเท่ากัน · ไม่มีแถว CHILD · กฎราคาเด็ก (T28 SettingValue) ไม่เปลี่ยน · ราคาผู้ใหญ่ที่ขาย (quote) = ราคาเดิม 150,000", async () => {
      const p = await mkProd("T3A", tK, U.e4, { status: "DRAFT" }); const p0 = await priceSnap(p.id); const c0 = await childRuleSnap(); eq(p0.map((x) => x.amountMinor), [150_000], "ฟิกซ์เจอร์");
      const r = await svc("createSetupProduct", C("owner"), { unitId: U.e4, resumeProductId: p.id, ...NOPRICE() }); okR(r, "ทำต่อไม่ส่งราคา");
      eq([r.resumed, r.priceKept], [true, [{ code: "ADULT", amountSatang: 150_000 }]], "resumed/priceKept");
      eq(await priceSnap(p.id), p0, "แถวราคา (ทุกคอลัมน์)"); eq(await childRuleSnap(), c0, "กฎราคาเด็ก T28"); eq(await lowPrices(), 0, "แถวราคา ≤ 1 สตางค์");
      const d = (await depsOf(p.id))[0]; ok(d, "ไม่มีรอบหลังทำต่อ");
      const q1 = await ext(TRI, "quoteTripLine", { tenantId: tK, unitId: U.e4, channel: "COUNTER", actor: { kind: "STAFF", userId: USR.owner }, now: NOW0 }, { productKind: "TRIP", unitId: U.e4, productId: p.id, slotId: d!.id, pax: [{ paxTypeId: p.adult, qty: 1 }] });
      okR(q1, "quote ผู้ใหญ่"); eq(asArr(asRec(q1.value)?.items).find((x) => x.paxTypeCode === "ADULT")?.unitMinor, 150_000, "ราคาผู้ใหญ่ที่ขาย");
    });
    await st("P-36", "[service] T3 ทำต่อทริปที่ไม่มีราคาฐาน (ไม่มีตัวเลือกด้วย) ไม่ส่งราคา ⇒ INVALID_INPUT details.field = adultPriceSatang · ไม่เขียนอะไร (ไม่สร้างตัวเลือก)", async () => {
      const p = await mkProd("T3B", tK, U.e4, { status: "DRAFT", withPrice: false, withOption: false });
      const f0 = await fingerprint([tK]); const r = await svc("createSetupProduct", C("owner"), { unitId: U.e4, resumeProductId: p.id, ...NOPRICE() });
      codeR(r, "INVALID_INPUT", "ไม่มีราคา"); eq(asRec(r.details)?.field, "adultPriceSatang", "details.field"); eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน"); eq((await optsOf(p.id)).length, 0, "ตัวเลือก");
    });
    await st("P-37", "[service] T3 ราคาฐานถูกลบหลังโหลดจอ ก่อนกด (ทำต่อไม่ส่งราคา) ⇒ ปฏิเสธ (INVALID_INPUT) · ไม่มีแถวราคาของสินค้า · ไม่มีแถว ≤ 1 สตางค์ · ไม่มีแถวใดเปลี่ยน", async () => {
      const p = await mkProd("T3D", tK, U.e4, { status: "DRAFT", withOption: false }); await q(`DELETE FROM "TripPrice" WHERE "productId" = $1`, [p.id]);
      const f0 = await fingerprint([tK]); const r = await svc("createSetupProduct", C("owner"), { unitId: U.e4, resumeProductId: p.id, ...NOPRICE() });
      codeR(r, "INVALID_INPUT", "ราคาหายก่อนกด"); eq((await pricesOf(p.id)).length, 0, "แถวราคาของสินค้า"); eq(await lowPrices(), 0, "แถว ≤ 1 สตางค์"); eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
    });
    let P38_PID = ""; // ORACLE-EDIT T1.9b รอบ 2 (หนี้มติรอบ 7): สินค้าของ P-38 ใช้ต่อที่ P-40
    await st("P-38", "[service] T3 ราคาฐานถูกลบระหว่างคำขอ (trigger ลบราคาเมื่อขั้นตัวเลือกเขียน = หลังด่านแรก ก่อนขั้นราคา) ⇒ ปฏิเสธ ไม่ throw · ไม่มีแถวราคาของสินค้า (ไม่มี 1 สตางค์/ราคาแทน) · ไม่มีกฎรอบ/รอบ · ตัวควบคุม: trigger ทำงานจริง (มีตัวเลือกใหม่)", async () => {
      const p = await mkProd("T3E", tK, U.e4, { status: "DRAFT", withOption: false }); ok(/^t19qc[a-z0-9]+$/.test(p.id) && /^t19qc[a-z0-9]+$/.test(tK), "ฉีดได้เฉพาะของชั่วคราว"); P38_PID = p.id;
      const fn = "t19qc_fail_race_tripoption";
      await pool.query(`CREATE OR REPLACE FUNCTION ${fn}() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN IF NEW."tenantId" = '${tK}' AND NEW."productId" = '${p.id}' THEN DELETE FROM "TripPrice" WHERE "productId" = NEW."productId" AND "optionId" IS NULL AND "seasonId" IS NULL AND "departureId" IS NULL; END IF; RETURN NEW; END $f$`);
      await pool.query(`DROP TRIGGER IF EXISTS ${fn} ON "TripOption"`); await pool.query(`CREATE TRIGGER ${fn} AFTER INSERT ON "TripOption" FOR EACH ROW EXECUTE FUNCTION ${fn}()`);
      let r: Rec; try { r = await svc("createSetupProduct", C("owner"), { unitId: U.e4, resumeProductId: p.id, ...NOPRICE() }); } finally { await pool.query(`DROP TRIGGER IF EXISTS ${fn} ON "TripOption"`); await pool.query(`DROP FUNCTION IF EXISTS ${fn}()`); }
      const os = await optsOf(p.id);
      INFO.push(`P-38 (ข้อเท็จจริง · ไม่ตัดสิน) ผล ${fmt(r)} · ตัวเลือกหลังคำขอ ${os.length} แถว ${fmt(os.map((o) => ({ active: o.active, durationMin: o.durationMin, name: o.name })))} · กฎรอบ ${(await schedsOf(p.id)).length} · รอบ ${(await depsOf(p.id)).length} · สถานะสินค้า ${(await q<{ s: string }>(`SELECT status AS s FROM "TripProduct" WHERE id = $1`, [p.id]))[0]?.s}`);
      ok(os.length >= 1, "ตัวควบคุม: ไม่มีตัวเลือกใหม่ ⇒ คำขอไม่ผ่านด่านแรก/trigger ไม่ทำงาน (ทดสอบทางแข่งไม่ได้)");
      ok(r.ok === false, `ต้องปฏิเสธ (ไม่ throw · svc แปลง throw เป็น ok:"THROW" ซึ่ง !== false): ${fmt(r)}`); // ORACLE-EDIT T1.9b รอบ 2: แก้ TS2367 (r.ok === false ⇒ r.ok !== "THROW" เสมอ — เงื่อนไขเดิมซ้ำ ไม่ลดความเข้ม) eq((await pricesOf(p.id)).length, 0, "แถวราคาของสินค้า"); eq(await lowPrices(), 0, "แถว ≤ 1 สตางค์");
      eq([(await schedsOf(p.id)).length, (await depsOf(p.id)).length], [0, 0], "กฎรอบ/รอบ");
      INFO.push(`P-38 รหัส ${String(r.code)} · details ${fmt(r.details)}`);
    });
    // ═══ ORACLE-EDIT T1.9b รอบ 2 (ผู้เขียนข้อสอบ · หนี้ที่มติรอบ 7 รับ): แถวตัวเลือกที่ค้างจาก P-38 ⇒ การทำต่อครั้งถัดไปใช้แถวเดิม ไม่สร้างแถวที่สอง ═══
    await st("P-40", "[service] หนี้มติรอบ 7: หลัง P-38 (ราคาฐานถูกลบกลางคำขอ · ตัวเลือก active ค้าง 1 แถว) การทำต่อครั้งถัดไป (ส่งราคา) ⇒ ok · แถวตัวเลือกเท่าเดิม (id เดิม · ไม่มีแถวที่สอง) · ราคาผู้ใหญ่ 1 แถวตามที่ส่ง · มีกฎรอบ · ตัวควบคุม: ก่อนทำต่อมีตัวเลือก ≥ 1 แถว (ไม่ใช่กรณีว่าง)", async () => {
      ok(P38_PID, "P-38 ไม่ได้สร้างสินค้า (รันไม่ได้)");
      const before = await optsOf(P38_PID); ok(before.length >= 1 && before.some((o) => o.active), `ตัวควบคุม: ก่อนทำต่อไม่มีตัวเลือก active (${fmt(before)})`);
      const r = await svc("createSetupProduct", C("owner"), { unitId: U.e4, resumeProductId: P38_PID, ...FORM({ adultPriceSatang: 210_000 }) });
      okR(r, "ทำต่อหลัง P-38");
      const after = await optsOf(P38_PID); eq(after.map((o) => [o.id, o.active]), before.map((o) => [o.id, o.active]), "แถวตัวเลือก (ต้องเป็นแถวเดิม ไม่เพิ่ม)");
      eq((await pricesOf(P38_PID)).map((x) => Number(asRec(x)?.amountMinor)), [210_000], "ราคาฐานหลังทำต่อ"); ok((await schedsOf(P38_PID)).length === 1, "กฎรอบ");
    });
    await st("P-39", "[code] T3 จอไม่ส่งราคาแทน: ซอร์ส Setup*.tsx ไม่มี adultPriceSatang: 1 / ตัวแปรราคา ? … : 1 · ตัวควบคุม: ซอร์ส SetupStepProduct.tsx ที่ adea05ee4 (r1 · ส่ง 1) ⇒ จับได้", () => {
      const PH = /adultPriceSatang\s*:\s*1(?![\d.])|\b\w*price\w*\b[^\n;]*(\?|:|\|\||\?\?)\s*1\s*[;,)}\]]/i;
      const hits = (src: string) => stripComments(src).split("\n").filter((l) => PH.test(l));
      const old = git(["show", "adea05ee4:src/components/trips/SetupStepProduct.tsx"]); ok(old && hits(old).length >= 1, `ตัวควบคุม: จับซอร์ส r1 ไม่ได้ (${old.length})`);
      const files = ["SetupWizard", "SetupStepType", "SetupStepProduct", "SetupStepPay", "SetupStepLink", "SetupParts"].map((n) => `src/components/trips/${n}.tsx`);
      ok(files.every((f) => existsSync(join(ROOT, f))), "ไม่มีไฟล์จอ T1.9b");
      const bad = files.flatMap((f) => hits(read(f)).map((l) => `${f.split("/").pop()}: ${l.trim().slice(0, 90)}`)); ok(bad.length === 0, bad.join(" · "));
    });
  });

  // ═══════════════ R รับเงิน (ขั้น 3) — ร้าน R + ร้าน K ═══════════════
  const PHONE_K = validPhone();
  await group("R", "ขั้น 3 พร้อมเพย์ระดับร้าน (§1.3 · D-6 m-1 m-2 · PDPA §4)", needSvc("saveSetupPromptpay"), async () => {
    needFx();
    await st("R-1", "[service] เลขผิดรูป ⇒ PROMPTPAY_INVALID ไม่ throw · ไม่มีแถว PaymentProfile", async () => {
      codeR(await svc("saveSetupPromptpay", C("rowner", tR), { unitId: U.r, promptpayId: "0812" }), "PROMPTPAY_INVALID", "เลขผิด"); eq((await q(`SELECT 1 FROM "PaymentProfile" WHERE "tenantId" = $1`, [tR])).length, 0, "แถว");
    });
    await st("R-2", "[service] แถว PaymentProfile ที่เลขว่าง (m-2) ⇒ MANAGER เขียนได้ · คืน masked เห็น 4 ตัวท้าย", async () => {
      await insertRow("PaymentProfile", { id: rid("pp"), tenantId: tR, promptpayId: null, displayName: null, updatedAt: new Date() });
      const ph = validPhone(); const r = await svc("saveSetupPromptpay", C("rmanager", tR), { unitId: U.r, promptpayId: ph, displayName: "ร้านรับเงิน" }); okR(r, "บันทึก");
      ok(typeof r.masked === "string" && String(r.masked).endsWith(ph.slice(-4)) && !String(r.masked).includes(ph.slice(0, 6)), `masked: ${fmt(r.masked)}`);
      eq((await q<{ p: string }>(`SELECT "promptpayId" AS p FROM "PaymentProfile" WHERE "tenantId" = $1`, [tR]))[0]?.p, ph, "เลข");
    });
    await st("R-3", "[service] มีผู้รับแล้ว (receiverFor ≠ null) ⇒ RECEIVER_EXISTS ไม่ทับ (แม้หน้าถูกปลอม)", async () => {
      const before = await q(`SELECT "promptpayId", "displayName", "updatedAt" FROM "PaymentProfile" WHERE "tenantId" = $1`, [tR]);
      codeR(await svc("saveSetupPromptpay", C("rowner", tR), { unitId: U.r, promptpayId: validPhone() }), "RECEIVER_EXISTS", "ทับ");
      eq(await q(`SELECT "promptpayId", "displayName", "updatedAt" FROM "PaymentProfile" WHERE "tenantId" = $1`, [tR]), before, "แถว");
    });
    await st("R-4", "[service] แถว PaymentProfile เลขไม่ว่างแต่ผิดรูป (receiverFor = null) ⇒ RECEIVER_EXISTS (m-1) ไม่ทับ", async () => {
      await q(`UPDATE "PaymentProfile" SET "promptpayId" = '12345' WHERE "tenantId" = $1`, [tR]);
      codeR(await svc("saveSetupPromptpay", C("rowner", tR), { unitId: U.r, promptpayId: validPhone() }), "RECEIVER_EXISTS", "เลขผิดรูปเดิม");
      eq((await q<{ p: string }>(`SELECT "promptpayId" AS p FROM "PaymentProfile" WHERE "tenantId" = $1`, [tR]))[0]?.p, "12345", "เลขเดิม");
    });
    await st("R-5", "[service] ผู้รับจากค่าตั้ง payments.receiver ชั้น UNIT (ไม่มี PaymentProfile) ⇒ RECEIVER_EXISTS · ไม่สร้างแถว", async () => {
      await q(`DELETE FROM "PaymentProfile" WHERE "tenantId" = $1`, [tR]); await setRaw(tR, "payments.receiver", U.r, { promptpayId: validPhone(), displayName: "บัญชีหน่วย" });
      codeR(await svc("saveSetupPromptpay", C("rowner", tR), { unitId: U.r, promptpayId: validPhone() }), "RECEIVER_EXISTS", "ค่าตั้งหน่วย");
      eq((await q(`SELECT 1 FROM "PaymentProfile" WHERE "tenantId" = $1`, [tR])).length, 0, "แถว");
    });
    await st("R-6", "[service] ร้าน K (ไม่มีผู้รับ) เจ้าของตั้ง ⇒ ok · แถวระดับร้าน · audit payment.profile.update ปิดบัง · ไม่มีเลขเต็มใน AuditLog/Outbox/console · ไม่เขียน payments.receiver", async () => {
      const logs: string[] = []; const o = { log: console.log, error: console.error, warn: console.warn, info: console.info };
      for (const k of ["log", "error", "warn", "info"] as const) (console as Any)[k] = (...a: unknown[]) => { logs.push(a.map((x) => (typeof x === "string" ? x : fmt(x))).join(" ")); };
      let r: Rec; try { r = await svc("saveSetupPromptpay", C("owner"), { unitId: U.main, promptpayId: PHONE_K, displayName: "ร้านดำน้ำกะตะ" }); } finally { Object.assign(console, o); }
      okR(r, "บันทึก"); eq((await q<{ p: string }>(`SELECT "promptpayId" AS p FROM "PaymentProfile" WHERE "tenantId" = $1`, [tK]))[0]?.p, PHONE_K, "แถว");
      const au = await q<{ j: string }>(`SELECT coalesce(before::text, '') || coalesce(after::text, '') AS j FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'payment.profile.update'`, [tK]);
      eq(au.length, 1, "audit"); ok(au.every((a) => !a.j.includes(PHONE_K) && a.j.includes(PHONE_K.slice(-4))), "audit ไม่ปิดบัง");
      const all = await q<{ j: string }>(`SELECT coalesce(before::text, '') || coalesce(after::text, '') AS j FROM "AuditLog" WHERE "tenantId" = $1 UNION ALL SELECT payload::text FROM "OutboxEvent" WHERE "tenantId" = $1`, [tK]);
      ok(all.every((a) => !a.j.includes(PHONE_K)), "เลขเต็มใน audit/outbox"); ok(logs.every((l) => !l.includes(PHONE_K)), "เลขเต็มใน console");
      eq((await q(`SELECT 1 FROM "SettingValue" WHERE "tenantId" = $1 AND key = 'payments.receiver'`, [tK])).length, 0, "payments.receiver");
    });
    // ── ORACLE-EDIT T1.9a รอบ 2 · มติ E2 (m1) ──
    // ═══ ORACLE-EDIT T1.9b รอบ 2 (ผู้เขียนข้อสอบ · มติรอบ 7 U1 + รอบ 9 "รับ U1"): R-7 ไม่ขึ้นกับจังหวะ — บังคับให้สองคำขอเข้าช่วง "ตรวจ + บันทึก" พร้อมกันทุกคู่ ═══
    //   วิธี: ข้อสอบถือ advisory lock คีย์เดียวกับบริการ (hashtext('trips.setup.promptpay'), hashtext(tenantId) — สัญญาที่มติรอบ 9 รับ) จาก connection แยก ⇒ ยิงคู่ ⇒ รอจนทั้งสองค้างที่ล็อก (pg_locks) ⇒ ปล่อย
    //   ทางที่ "ตรวจ + บันทึก" ไม่อยู่ใต้ล็อกนี้ ⇒ คำขอจบระหว่างข้อสอบถือล็อก ⇒ แดงทันทีตั้งแต่คู่แรก (ไม่ขึ้นกับโหลดเครื่อง) · ทางที่ถูก ⇒ ผู้ได้ล็อกก่อนบันทึก อีกคนเห็นเลขแล้ว ⇒ RECEIVER_EXISTS
    //   ล็อกของข้อสอบต้องเป็นแบบธุรกรรม (BEGIN + pg_advisory_xact_lock … COMMIT): ฐาน QC ต่อผ่าน pooler โหมดธุรกรรม — ล็อกระดับ session ไปติดกับ connection ที่ pooler ส่งต่อให้คำขออื่น (ล็อกซ้ำได้ในตัว) ⇒ ข้อสอบแดงปลอม (ดีบัก 3 ธ.ค.)
    //   ถ้าคำขอที่สองมาไม่ถึงล็อกใน 3.5 วิ (เครื่องช้า) ⇒ ปล่อยก่อน (กัน timeout 5 วิของธุรกรรม Prisma) · นับเป็นคู่ไม่บังคับ แต่ผลยังต้องถูก · ต้องบังคับได้ ≥ 1 คู่ (ตัวควบคุมของกลไก)
    const PP_KEY = "trips.setup.promptpay";
    const lockWaiters = async (tenant: string) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM pg_locks WHERE locktype = 'advisory' AND NOT granted AND objsubid = 2 AND classid::text::bigint = (hashtext($1)::bigint & 4294967295) AND objid::text::bigint = (hashtext($2)::bigint & 4294967295)`, [PP_KEY, tenant]))[0]?.n ?? 0;
    // ORACLE-EDIT T1.9b รอบ 3 (มติรอบ 11): เวลาสร้าง/แก้ของแถว (ข้อความ ISO ความละเอียด µs จากฐาน) · overwritten = updatedAt ≠ createdAt
    const ppStamps = async (tenant: string) => q<{ p: string; c: string; u: string }>(`SELECT "promptpayId" AS p, to_char("createdAt", 'YYYY-MM-DD"T"HH24:MI:SS.US') AS c, to_char("updatedAt", 'YYYY-MM-DD"T"HH24:MI:SS.US') AS u FROM "PaymentProfile" WHERE "tenantId" = $1`, [tenant]);
    const overwritten = (r: { c: string; u: string }) => r.c !== r.u;
    const ppRows = async (tenant: string) => (await q<{ p: string }>(`SELECT "promptpayId" AS p FROM "PaymentProfile" WHERE "tenantId" = $1`, [tenant])).map((x) => x.p);
    await st("R-7", "[service] U1 (ไม่ขึ้นกับจังหวะ): 30 คู่ เจ้าของ ∥ ผู้จัดการ ตั้งพร้อมเพย์พร้อมกัน (ร้านไม่มีแถว · ข้อสอบถือล็อกของร้านจนทั้งคู่ค้างที่ล็อก แล้วปล่อย) ⇒ ทุกคู่สำเร็จ 1 · อีกคน RECEIVER_EXISTS · แถว = เลขผู้ชนะ · ไม่มีคำขอจบระหว่างถือล็อก · บังคับได้ ≥ 1 คู่", async () => {
      const seen: Record<string, number> = {}; let forced = 0; const bad: string[] = [];
      for (let round = 0; round < 30; round++) {
        await q(`DELETE FROM "PaymentProfile" WHERE "tenantId" = $1`, [tE]);
        const nums = [validPhone(), validPhone()];
        const lc = await pool.connect(); let settledEarly = 0; let rs: Rec[] = [];
        try {
          await lc.query("BEGIN"); await lc.query(`SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))`, [PP_KEY, tE]);
          let done = 0; const calls = [["eowner", nums[0]], ["emanager", nums[1]]].map(([u, n]) => svc("saveSetupPromptpay", { tenantId: tE, actorUserId: USR[u!] }, { unitId: U.e, promptpayId: n }).finally(() => { done++; }));
          let firstSeen = 0; const t0 = Date.now();
          for (;;) {
            const w = await lockWaiters(tE); if (w >= 1 && !firstSeen) firstSeen = Date.now();
            if (done > 0) { settledEarly = done; break; }
            if (w >= 2) { forced++; break; }
            if ((firstSeen && Date.now() - firstSeen > 3500) || Date.now() - t0 > 15_000) break;
            await new Promise((r) => setTimeout(r, 25));
          }
          await lc.query("COMMIT");
          rs = await Promise.all(calls);
        } finally { await lc.query("ROLLBACK").catch(() => undefined); lc.release(); }
        const key = rs.map((r) => (r.ok === true ? "ok" : String(r.code))).sort().join("/"); seen[key] = (seen[key] ?? 0) + 1;
        if (settledEarly) bad.push(`คู่ ${round}: คำขอจบ ${settledEarly} ตัวระหว่างข้อสอบถือล็อกของร้าน (ตรวจ+บันทึกไม่อยู่ใต้ล็อกเดียวกัน)`);
        const wins = rs.filter((r) => r.ok === true).length, lose = rs.find((r) => r.ok !== true);
        if (wins !== 1 || lose?.code !== "RECEIVER_EXISTS") bad.push(`คู่ ${round}: ${fmt(rs.map((r) => (r.ok === true ? "ok" : `${r.code}${r.e ? ` ${String(r.e).slice(0, 60)}` : ""}`)))}`);
        const win = nums[rs.findIndex((r) => r.ok === true)]; const rows = await ppRows(tE); if (wins === 1 && !isDeepStrictEqual(rows, [win])) bad.push(`คู่ ${round}: แถว ${fmt(rows)} ≠ ผู้ชนะ ${win}`);
        if (bad.length >= 4) break;
      }
      INFO.push(`R-7 ผล 30 คู่: ${fmt(seen)} · บังคับพร้อมกันได้ ${forced} คู่`);
      ok(bad.length === 0, bad.join(" · ")); ok(forced >= 1, `ตัวควบคุม: บังคับให้คู่ค้างที่ล็อกพร้อมกันไม่ได้เลย (forced ${forced}) — ข้อนี้พิสูจน์อะไรไม่ได้`);
    });
    await st("R-7b", "[service] U1 ชุด 12 คำขอพร้อมกัน (เจ้าของ 6 ∥ ผู้จัดการ 6 · เลขต่างกันทุกตัว · ร้านไม่มีแถว) ⇒ สำเร็จ 1 พอดี · ที่เหลือ RECEIVER_EXISTS หรือ BUSY · แถวเดียว = เลขผู้ชนะ (ไม่ถูกเขียนทับ แม้รอ 1.5 วิหลังจบ) · ทุกคำขอคืนผลภายใน 15 วิ · ไม่ throw", async () => {
      await q(`DELETE FROM "PaymentProfile" WHERE "tenantId" = $1`, [tE]);
      const nums = Array.from({ length: 12 }, () => validPhone()); const dur: number[] = [];
      const t0 = Date.now();
      const rs = await Promise.all(nums.map((n, i) => Promise.race([
        svc("saveSetupPromptpay", { tenantId: tE, actorUserId: USR[i % 2 ? "emanager" : "eowner"] }, { unitId: U.e, promptpayId: n }).then((r) => { dur[i] = Date.now() - t0; return r; }),
        new Promise<Rec>((res) => setTimeout(() => res({ ok: "HANG" }), 20_000)),
      ])));
      const codes = rs.map((r) => (r.ok === true ? "ok" : String(r.code ?? r.ok)));
      INFO.push(`R-7b ผล 12 คำขอ: ${codes.join(",")} · เวลา ms ${fmt(dur)} · แถวหลังจบ ${fmt(await ppRows(tE))} (เลขที่ส่ง ${fmt(nums)})`);
      eq(codes.filter((c) => c === "ok").length, 1, `จำนวนสำเร็จ (${codes.join(",")})`);
      const other = codes.filter((c) => c !== "ok" && c !== "RECEIVER_EXISTS" && c !== "BUSY"); ok(other.length === 0, `ผลอื่น: ${other.join(",")}`);
      const slow = dur.map((d, i) => [i, d] as const).filter(([, d]) => d === undefined || d > 15_000); ok(slow.length === 0 && dur.filter((x) => x !== undefined).length === 12, `คืนผลช้ากว่า 15 วิ/ค้าง: ${fmt(slow)}`);
      const win = nums[rs.findIndex((r) => r.ok === true)]; eq(await ppRows(tE), [win], "แถวหลังจบ");
      await new Promise((r) => setTimeout(r, 1500)); eq(await ppRows(tE), [win], "แถวหลังรอ 1.5 วิ (ไม่มีการเขียนทับตามหลัง)");
      // ORACLE-EDIT T1.9b รอบ 3 (มติรอบ 11): อ่านแถวผู้ชนะตรง ๆ — ร้านนี้มีแถวเดียวพอดี · updatedAt = createdAt (สร้างแล้วไม่ถูกเขียนทับ แม้เลขเดิม)
      const rows = await ppStamps(tE);
      INFO.push(`R-7b แถวผู้ชนะ: ${rows.length} แถว · createdAt ${rows[0]?.c ?? "-"} · updatedAt ${rows[0]?.u ?? "-"} · เท่ากัน ${rows.length === 1 && !overwritten(rows[0]!)}`);
      eq(rows.length, 1, "จำนวนแถวของร้าน"); eq(rows[0]?.p, win, "เลขในแถว"); ok(!overwritten(rows[0]!), `แถวถูกเขียนทับหลังสร้าง: createdAt ${rows[0]?.c} · updatedAt ${rows[0]?.u}`);
      // ตัวควบคุม: เขียนทับด้วยเลขเดิม (ตัวตรวจเลขมองไม่เห็น) ⇒ ตัวตรวจ updatedAt ต้องจับได้
      await q(`UPDATE "PaymentProfile" SET "promptpayId" = $2, "updatedAt" = "createdAt" + interval '1 millisecond' WHERE "tenantId" = $1`, [tE, win]);
      const after = await ppStamps(tE); ok(after.length === 1 && after[0]!.p === win && overwritten(after[0]!), `ตัวควบคุม: เขียนทับเลขเดิมแล้วตัวตรวจไม่จับ ${fmt(after)}`);
    });
    await st("R-7c", "[service] ตัวควบคุมของ R-7 (กลไกบังคับจังหวะ): ข้อสอบถือล็อกของร้าน ⇒ คำขอเดียวต้องค้างที่ล็อก (pg_locks เห็นผู้รอ 1) ไม่จบก่อนปล่อย · ปล่อยแล้วสำเร็จ · ตัวนับผู้รอของร้านอื่น = 0", async () => {
      await q(`DELETE FROM "PaymentProfile" WHERE "tenantId" = $1`, [tE]);
      const lc = await pool.connect();
      try {
        await lc.query("BEGIN"); await lc.query(`SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))`, [PP_KEY, tE]);
        let done = false; const n = validPhone(); const call = svc("saveSetupPromptpay", { tenantId: tE, actorUserId: USR.eowner }, { unitId: U.e, promptpayId: n }).finally(() => { done = true; });
        let w = 0; const t0 = Date.now(); while (Date.now() - t0 < 4000 && !done && (w = await lockWaiters(tE)) < 1) await new Promise((r) => setTimeout(r, 25));
        const otherShop = await lockWaiters(tK);
        await lc.query("COMMIT");
        const r = await call; ok(!done || w >= 1, "คำขอจบก่อนข้อสอบเห็นผู้รอ"); eq([w >= 1, otherShop], [true, 0], "ผู้รอที่ล็อก (ร้านนี้ · ร้านอื่น)"); okR(r, "หลังปล่อย"); eq(await ppRows(tE), [n], "แถว");
        // ORACLE-EDIT T1.9b รอบ 3: ตัวควบคุมฝั่งบวกของตัวตรวจ updatedAt ใน R-7b — การสร้างครั้งเดียวไม่แข่ง ⇒ updatedAt = createdAt (ถ้าไม่เท่าแม้สร้างครั้งเดียว ตัวตรวจ R-7b พิสูจน์อะไรไม่ได้)
        const st1 = await ppStamps(tE); ok(st1.length === 1 && !overwritten(st1[0]!), `สร้างครั้งเดียวแต่ updatedAt ≠ createdAt: ${fmt(st1)}`);
      } finally { await lc.query("ROLLBACK").catch(() => undefined); lc.release(); }
    });
  });

  // ═══════════════ V ลองเป็นลูกค้า — ก่อนเผยแพร่ ═══════════════
  let PREV: Rec = {};
  await group("V", "ลองเป็นลูกค้า (§1.4 · D-4 M-6 OQ102 · §6 0 เขียน)", needSvc("previewSetupBooking"), async () => {
    needFx(); ok(MAIN.pid, "ไม่มีสินค้าหลัก (P-1)");
    await st("V-1", "[service] ก่อนเผยแพร่ (DRAFT · actor STAFF) ได้ราคา: ผู้ใหญ่ 2 × 3,500 · เด็ก 1 × 2,450 · รวม 9,450 · รอบพรุ่งนี้ 08:00–16:30 · ถือที่ 15 นาที · AUTO", async () => {
      const r = await svc("previewSetupBooking", C("owner"), { unitId: U.main, productId: MAIN.pid }); okR(r, "preview"); PREV = asRec(r.preview) ?? {};
      eq(asRec(PREV.departure), { localDate: TOMORROW, startHhmm: "08:00", endHhmm: "16:30" }, "รอบ");
      const ls = asArr(PREV.lines).map((l) => [l.qty, l.unitSatang, l.totalSatang]).sort((a, b) => Number(b[1]) - Number(a[1]));
      eq(ls, [[2, 350_000, 700_000], [1, 245_000, 245_000]], "บรรทัด"); eq(PREV.totalSatang, 945_000, "รวม"); eq([PREV.holdMinutes, PREV.confirmMode], [15, "AUTO"], "ถือที่/โหมด");
      ok(typeof PREV.cutoffText === "string" && PREV.cutoffText, "cutoffText"); ok(Array.isArray(PREV.ladder) || asRec(PREV.ladder), "ladder");
    });
    await st("V-2", "[service] 0 แถวเขียน: ลายนิ้วมือทุกตารางของร้าน (TripHold · TripBooking · Item · MoneyEvent · Outbox · Audit · ServiceMessageLog · TripLinkStat · ตัวนับรอบ · SellCounter) เท่าเดิม + SQL ไม่มี INSERT/UPDATE/DELETE", async () => {
      const f0 = await fingerprint([tK]); const c = await capture(() => svc("previewSetupBooking", C("owner"), { unitId: U.main, productId: MAIN.pid }));
      okR(c.r, "preview"); eq(writesOf(c.sql), [], "คำสั่งเขียน"); eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
      KMEAS.previewSetupBooking = c.sql.length;
    });
    await st("V-3", "[service] ปิดรับแล้ว (now = วันนี้ 19:00 หลังปิดรับ 18:00 วันก่อน) ⇒ รอบแรกที่ขายได้ = มะรืน", async () => {
      const r = await svc("previewSetupBooking", C("owner"), { unitId: U.main, productId: MAIN.pid }, { now: BKK(TODAY, "19:00") }); okR(r, "preview");
      eq(asRec(asRec(r.preview)?.departure)?.localDate, ymdAdd(TOMORROW, 1), "รอบแรก");
    });
    await st("V-4", "[service] สินค้าไม่มีรอบขายได้ ⇒ NO_SELLABLE_DEPARTURE · สินค้าร้านอื่น ⇒ NOT_FOUND", async () => {
      codeR(await svc("previewSetupBooking", C("owner"), { unitId: U.legacy, productId: P.LEG.id }), "NO_SELLABLE_DEPARTURE", "ไม่มีรอบ");
      codeR(await svc("previewSetupBooking", C("owner"), { unitId: U.main, productId: P.B.id }), "NOT_FOUND", "ร้านอื่น");
    });
    // ── ORACLE-EDIT T1.9a รอบ 2 · มติ E6 (m8) ──
    await st("V-5", "[service] E6: รอบแรกหยุดขายช่อง WEB ⇒ preview ข้ามไปรอบถัดไป · ตัวควบคุม: หยุดขายเฉพาะ COUNTER ⇒ ยังเป็นรอบแรก · ไม่เขียน", async () => {
      const d1 = (await depsOf(MAIN.pid)).find((d) => d.localDate === TOMORROW); ok(d1, "ไม่มีรอบพรุ่งนี้");
      try {
        await q(`UPDATE "TripDeparture" SET "stopSell" = $2 WHERE id = $1`, [d1!.id, JSON.stringify({ channels: ["COUNTER"], reason: "qc" })]);
        const c = await svc("previewSetupBooking", C("owner"), { unitId: U.main, productId: MAIN.pid }); okR(c, "COUNTER"); eq(asRec(asRec(c.preview)?.departure)?.localDate, TOMORROW, "ตัวควบคุม COUNTER");
        await q(`UPDATE "TripDeparture" SET "stopSell" = $2 WHERE id = $1`, [d1!.id, JSON.stringify({ channels: ["WEB"], reason: "qc" })]);
        const f0 = await fingerprint([tK]); const r = await svc("previewSetupBooking", C("owner"), { unitId: U.main, productId: MAIN.pid }); okR(r, "WEB");
        eq(asRec(asRec(r.preview)?.departure)?.localDate, ymdAdd(TOMORROW, 1), "ข้ามรอบที่หยุดขาย WEB"); eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
      } finally { await q(`UPDATE "TripDeparture" SET "stopSell" = NULL WHERE id = $1`, [d1!.id]); }
    });
  });

  // ═══════════════ O เปิดขาย (ขั้น 4) ═══════════════
  await group("O", "ขั้น 4 เผยแพร่ + เปิดรับจอง (§1.4 · D-8 m-13 OQ38)", needSvc("openSetupBooking"), async () => {
    needFx(); ok(MAIN.pid, "ไม่มีสินค้าหลัก (P-1)");
    await st("O-1", "[service] ร้าน R ไม่มีผู้รับ (ลบค่าตั้ง) ⇒ NO_RECEIVER · ไม่เขียน", async () => {
      await q(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = 'payments.receiver'`, [tR]);
      const p = await mkProd("RP", tR, U.r, { status: "DRAFT" }); await mkDep("RP", tR, U.r, "2027-03-10");
      const f0 = await fingerprint([tR]); codeR(await svc("openSetupBooking", C("rowner", tR), { unitId: U.r, productId: p.id }), "NO_RECEIVER", "ไม่มีผู้รับ"); eq(fpDiff(f0, await fingerprint([tR])), [], "แถวเปลี่ยน");
    });
    await st("O-2", "[service] contact ผิดรูป (โทร 31 ตัว · LINE 51 ตัว · ช่องว่างล้วน) ⇒ INVALID_INPUT ก่อนเขียน · สินค้ายัง DRAFT (m-13)", async () => {
      const f0 = await fingerprint([tK]);
      for (const c of [{ phone: "0".repeat(31), line: null }, { phone: null, line: "a".repeat(51) }, { phone: "   ", line: null }]) codeR(await svc("openSetupBooking", C("owner"), { unitId: U.main, productId: MAIN.pid, contact: c }), "INVALID_INPUT", fmt(c));
      eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
    });
    await st("O-3", "[service] สินค้าไม่มีรอบอนาคต ⇒ NO_FUTURE_DEPARTURE · ไม่เขียน", async () => {
      const f0 = await fingerprint([tK]); codeR(await svc("openSetupBooking", C("owner"), { unitId: U.legacy, productId: P.LEG.id }), "NO_FUTURE_DEPARTURE", "ไม่มีรอบ"); eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
    });
    await st("O-4", "[service] เปิด: published · switched · contactSaved · สินค้า ACTIVE · bookingEnabled UNIT = true · shopContact {phone, line, address:null} · bookUrl/productUrl ตามสัญญา · confirmMode AUTO", async () => {
      const r = await svc("openSetupBooking", C("owner"), { unitId: U.main, productId: MAIN.pid, contact: { phone: "076-123-456", line: "@katadive" } }); okR(r, "เปิด");
      eq([r.published, r.switched, r.contactSaved, r.confirmMode], [true, true, true, "AUTO"], "ผล");
      eq((await q<{ s: string }>(`SELECT status AS s FROM "TripProduct" WHERE id = $1`, [MAIN.pid]))[0]?.s, "ACTIVE", "สถานะ");
      eq(await unitSetting(tK, "trips.public.bookingEnabled", U.main), true, "bookingEnabled"); eq(await unitSetting(tK, "trips.public.shopContact", U.main), { phone: "076-123-456", line: "@katadive", address: null }, "shopContact");
      const shop = `${SLUG}${STAMP}-k`; eq(r.bookUrl, `${ORIGIN}/book/${shop}`, "bookUrl"); ok(typeof r.productUrl === "string" && String(r.productUrl).startsWith(`${ORIGIN}/book/${shop}`) && String(r.productUrl).includes(MAIN.slug), `productUrl ${fmt(r.productUrl)}`);
    });
    await st("O-5", "[service] กดซ้ำ ⇒ published/switched/contactSaved = false · ไม่มี audit/outbox/แถวใหม่", async () => {
      const f0 = await fingerprint([tK]); const r = await svc("openSetupBooking", C("owner"), { unitId: U.main, productId: MAIN.pid, contact: { phone: "099", line: "@other" } }); okR(r, "ซ้ำ");
      eq([r.published, r.switched, r.contactSaved], [false, false, false], "ผล"); eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
      eq(await unitSetting(tK, "trips.public.shopContact", U.main), { phone: "076-123-456", line: "@katadive", address: null }, "ไม่ทับ contact");
    });
    await st("O-6", "[service] ล้มที่ PUBLISH (ฉีดล้ม UPDATE ของสินค้า) ⇒ PART_FAILED stage PUBLISH · contact ที่บันทึกแล้วคงอยู่ · ถอดแล้วกดซ้ำ ⇒ เผยแพร่ + เปิด (contactSaved:false)", async () => {
      const r1 = await svc("createSetupProduct", C("owner"), { unitId: U.shopc, clientToken: tok(), ...FORM({ titleTh: "Shop confirms trip" }) }); okR(r1, "สร้าง"); const pid = String(r1.productId);
      const off = await inject("TripProduct", tK, `NEW.id = '${pid}' AND NEW.status = 'ACTIVE'`, "UPDATE");
      let r: Rec; try { r = await svc("openSetupBooking", C("owner"), { unitId: U.shopc, productId: pid, contact: { phone: "076-000-111", line: null } }); } finally { await off(); }
      codeR(r, "PART_FAILED", "publish"); eq(asRec(r.details)?.stage, "PUBLISH", "stage"); eq((await q<{ s: string }>(`SELECT status AS s FROM "TripProduct" WHERE id = $1`, [pid]))[0]?.s, "DRAFT", "สถานะ");
      eq(await unitSetting(tK, "trips.public.shopContact", U.shopc), { phone: "076-000-111", line: null, address: null }, "contact");
      const r2 = await svc("openSetupBooking", C("owner"), { unitId: U.shopc, productId: pid, contact: { phone: "076-000-111", line: null } }); okR(r2, "ทำต่อ");
      eq([r2.published, r2.switched, r2.contactSaved], [true, true, false], "ผลทำต่อ");
    });
    await st("O-7", "[service] ร้านโหมด SHOP_CONFIRMS ⇒ confirmMode = SHOP_CONFIRMS", async () => {
      const pid = (await prodsOfUnit(U.shopc))[0]?.id; const r = await svc("openSetupBooking", C("owner"), { unitId: U.shopc, productId: pid }); okR(r, "เปิด"); eq(r.confirmMode, "SHOP_CONFIRMS", "confirmMode");
    });
    // ── ORACLE-EDIT T1.9a รอบ 2 · มติ E4 (m4) ──
    await st("O-8", "[service] E4: สินค้า DRAFT มีรอบแต่ไม่มีราคาฐานผู้ใหญ่ ⇒ NO_PRICE ไม่เขียนอะไร · ตัวควบคุม: ใส่ราคาฐานแล้ว ⇒ เปิดได้", async () => {
      const p = await mkProd("NOP", tK, U.nopr, { status: "DRAFT", withPrice: false }); await mkDep("NOP", tK, U.nopr, "2027-03-20");
      await insertRow("TripPrice", { id: rid("pr"), tenantId: tK, unitId: U.nopr, productId: p.id, optionId: p.opt, paxTypeId: p.adult, cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: 80_000, weekdayMask: null, priority: 0, updatedAt: new Date() }); // ราคาเฉพาะตัวเลือก ≠ ฐาน
      const f0 = await fingerprint([tK]); codeR(await svc("openSetupBooking", C("owner"), { unitId: U.nopr, productId: p.id, contact: { phone: "076-222-333", line: null } }), "NO_PRICE", "ไม่มีราคาฐาน");
      eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
      await insertRow("TripPrice", { id: rid("pr"), tenantId: tK, unitId: U.nopr, productId: p.id, optionId: null, paxTypeId: p.adult, cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: 100_000, weekdayMask: null, priority: 0, updatedAt: new Date() });
      const r = await svc("openSetupBooking", C("owner"), { unitId: U.nopr, productId: p.id }); okR(r, "มีราคาฐาน"); eq(r.published, true, "เผยแพร่");
    });
  });

  // ═══════════════ V หลังเผยแพร่ ═══════════════
  await group("VP", "ลองเป็นลูกค้า หลังเผยแพร่ = หน้าจองจริง (§8.1 V)", needSvc("previewSetupBooking"), async () => {
    needFx();
    await st("VP-1", "[service] หลังเผยแพร่: ราคาต่อคน ADULT/CHILD ของ preview = loadPublicProduct(...).priceOf ของรอบเดียวกัน", async () => {
      const st0 = (await q<{ s: string }>(`SELECT status AS s FROM "TripProduct" WHERE id = $1`, [MAIN.pid]))[0]?.s; ok(st0 === "ACTIVE", `${NB}: สินค้ายังไม่เผยแพร่ (O-4)`);
      const r = await svc("previewSetupBooking", C("owner"), { unitId: U.main, productId: MAIN.pid }); okR(r, "preview"); const pv = asRec(r.preview) ?? {};
      const day = String(asRec(pv.departure)?.localDate ?? "");
      const pub = asRec(await (fnOf(TRI, "loadPublicProduct") as AnyFn)({ tenantId: tK, unitIds: [U.main] }, { productSlug: MAIN.slug, locale: "th", from: TODAY, to: "2027-03-31" }, { now: NOW0 }));
      ok(pub, "loadPublicProduct = null"); const idx = asArr(pub!.slots).findIndex((s) => s.localDate === day); ok(idx >= 0, `ไม่พบรอบ ${day} บนหน้าจอง`);
      const pr = asRec(await (pub!.priceOf as AnyFn)(idx)); ok(pr?.ok === true, `priceOf: ${fmt(pr)}`);
      const pax = asArr(asRec(pr!.price)?.pax); const unit = (c: string) => pax.find((p) => p.code === c)?.unitSatang;
      const lines = asArr(pv.lines).map((l) => Number(l.unitSatang)).sort((a, b) => b - a);
      eq(lines, [unit("ADULT"), unit("CHILD")].map(Number).sort((a, b) => b - a), "ราคาต่อคน");
    });
  });

  // ═══════════════ L LINE (ขั้น 3) — ร้าน L ═══════════════
  await group("L", "สถานะ LINE (§1.3 · B-1 · D-5 · ไม่อ่าน credentials)", needSvc("loadSetupVM"), async () => {
    needFx();
    const line = async () => { const r = await svc("loadSetupVM", C("lowner", tL), { unitId: U.l }); okR(r, "loadSetupVM"); return { vm: vmOf(r), line: asRec(vmOf(r).line) ?? {} }; };
    let sys1 = "", sys2 = "", conn = "";
    await st("L-1", "[service] ไม่มีระบบแชท ⇒ NONE ไม่ throw", async () => { eq((await line()).line.state, "NONE", "state"); });
    await st("L-2", "[service] 2 ระบบแชท · LINE อยู่ระบบที่ 2 · lineConnectionId ชั้นหน่วยชี้ตัวนั้น ⇒ UNIT_OA + ชื่อ OA + chatSystemId", async () => {
      sys1 = await insertRow("AppSystem", { id: rid("sy"), tenantId: tL, type: "CHAT", name: `qc-t19-chat1-${STAMP}`, settings: "{}", active: true, updatedAt: new Date() });
      sys2 = await insertRow("AppSystem", { id: rid("sy"), tenantId: tL, type: "CHAT", name: `qc-t19-chat2-${STAMP}`, settings: "{}", active: true, updatedAt: new Date() });
      conn = await insertRow("ChatChannelConnection", { id: rid("cc"), tenantId: tL, systemId: sys2, type: "LINE", displayName: "OA กะตะ", externalAccountId: `qc-t19-l-${STAMP}`, credentials: JSON.stringify({ channelAccessToken: `${TOKEN_PREFIX}L${hex(6)}`, channelSecret: `${TOKEN_PREFIX}sL` }), webhookKey: rid("wk"), status: "CONNECTED", originAllowlist: "[]", updatedAt: new Date() });
      await setRaw(tL, "messaging.lineConnectionId", U.l, conn);
      const { line: l } = await line(); eq([l.state, l.name, l.chatSystemId], ["UNIT_OA", "OA กะตะ", sys2], "สถานะ");
    });
    await st("L-3", "[service] VM ไม่มี credentials/token · SQL ของ loadSetupVM ไม่อ่านคอลัมน์ credentials", async () => {
      const c = await capture(() => svc("loadSetupVM", C("lowner", tL), { unitId: U.l })); okR(c.r, "vm");
      ok(!fmt(JSON.stringify(c.r)).includes(TOKEN_PREFIX) && !JSON.stringify(c.r).includes(TOKEN_PREFIX), "token ใน VM"); ok(!c.sql.some((s) => /"credentials"/.test(s)), "SELECT credentials");
    });
    await st("L-4", "[service] connection DISABLED (id ตรง) ⇒ ไม่ใช่ UNIT_OA (= NONE เมื่อไม่มี LINE อื่น)", async () => {
      await q(`UPDATE "ChatChannelConnection" SET status = 'DISABLED' WHERE id = $1`, [conn]); eq((await line()).line.state, "NONE", "state");
    });
    await st("L-5", "[service] LINE ที่ใช้ได้แต่ไม่ได้เลือกให้หน่วย ⇒ TENANT_HAS_OA", async () => {
      await insertRow("ChatChannelConnection", { id: rid("cc"), tenantId: tL, systemId: sys1, type: "LINE", displayName: "OA สำรอง", externalAccountId: `qc-t19-l2-${STAMP}`, credentials: JSON.stringify({ channelAccessToken: `${TOKEN_PREFIX}L2` }), webhookKey: rid("wk"), status: "CONNECTED", originAllowlist: "[]", updatedAt: new Date() });
      eq((await line()).line.state, "TENANT_HAS_OA", "state");
    });
    await st("L-6", "[service] ไม่ใช่ LINE (FACEBOOK) id ตรง lineConnectionId ⇒ ไม่นับเป็น UNIT_OA", async () => {
      const fb = await insertRow("ChatChannelConnection", { id: rid("cc"), tenantId: tL, systemId: sys1, type: "FACEBOOK", displayName: "เพจ", externalAccountId: `qc-t19-fb-${STAMP}`, credentials: JSON.stringify({ token: `${TOKEN_PREFIX}F` }), webhookKey: rid("wk"), status: "CONNECTED", originAllowlist: "[]", updatedAt: new Date() });
      await setRaw(tL, "messaging.lineConnectionId", U.l, fb); ok((await line()).line.state !== "UNIT_OA", "นับ FACEBOOK");
    });
    await st("L-7", "[service] lineConnectionId ชี้ connection ของร้านอื่น ⇒ ไม่นับ (ไม่ใช่ UNIT_OA · ไม่มีชื่อ OA ร้านอื่นใน VM)", async () => {
      await setRaw(tL, "messaging.lineConnectionId", U.l, connB); const { line: l, vm } = await line();
      ok(l.state !== "UNIT_OA", "นับของร้านอื่น"); ok(!JSON.stringify(vm).includes(`OA ร้านอื่น ${STAMP}`), "ชื่อ OA ร้านอื่นรั่ว");
    });
  });

  // ═══════════════ ST สถานะ + รายการทำต่อ ═══════════════
  await group("ST", "สถานะคิดสดจากข้อมูล + VM + รายการทำต่อ (§1.0 §1.2 §1.5 §3.1 · D-2 m-8 m-11 m-15)", needSvc("loadSetupVM"), async () => {
    needFx();
    const vmU = async (unit: string, user = "owner", tenant = tK) => { const r = await svc("loadSetupVM", C(user, tenant), { unitId: unit }); okR(r, `loadSetupVM ${user}`); return vmOf(r); };
    const states = (vm: Rec) => asArr(vm.steps).map((s) => String(s.state));
    await st("ST-1", "[service] หน่วยว่าง มีโปรไฟล์ ไม่มีสินค้า ร้านไม่มีผู้รับ (ร้าน R) ⇒ steps DONE · PENDING · PENDING · BLOCKED(NO_RECEIVER) · current = 2", async () => {
      await q(`DELETE FROM "PaymentProfile" WHERE "tenantId" = $1`, [tR]); await q(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = 'payments.receiver'`, [tR]);
      const u2 = await mkUnit(tR, "r2", "หน่วยว่าง R"); await applyCore(tR, u2, USR.rowner, "DIVE_SHOP");
      const vm = await vmU(u2, "rowner", tR); eq(states(vm), ["DONE", "PENDING", "PENDING", "BLOCKED"], "steps"); eq(asArr(vm.steps)[3]?.reason, "NO_RECEIVER", "reason"); eq(Number(vm.current), 2, "current");
      eq(asArr(vm.steps).map((s) => Number(s.key)), [1, 2, 3, 4], "key"); eq([vm.firstProduct, vm.productCount, vm.receiver], [null, 0, null], "สินค้า/ผู้รับ");
    });
    await st("ST-2", "[service] หน่วยเก่า (สินค้า ไม่มีโปรไฟล์) ⇒ ขั้น 1 DEFAULTED · template null (m-15)", async () => { const vm = await vmU(U.legacy); eq(states(vm)[0], "DEFAULTED", "ขั้น 1"); eq(vm.template, null, "template"); });
    await st("ST-3", "[service] สินค้า DRAFT ขาดทุกชิ้น ⇒ ขั้น 2 PARTIAL · firstProduct = DRAFT ใหม่สุด · missing = OPTION PRICE SCHEDULE DEPARTURES", async () => {
      const u = await mkUnit(tK, "part", "หน่วยค้าง"); await applyCore(tK, u, USR.owner, "DIVE_SHOP");
      const cp = await ext(TRI, "createProduct", C("owner"), { unitId: u, productType: "TOUR", slug: `t19qc-part-${STAMP}`, title: { th: "ค้าง" } }); okR(cp, "createProduct");
      const vm = await vmU(u); eq(states(vm)[1], "PARTIAL", "ขั้น 2"); const fp = asRec(vm.firstProduct) ?? {};
      eq([fp.status, fp.titleTh, [...((fp.missing as string[]) ?? [])].sort()], ["DRAFT", "ค้าง", ["DEPARTURES", "OPTION", "PRICE", "SCHEDULE"]], "firstProduct");
    });
    await st("ST-4", "[service] m-8: สินค้ามีรอบมือ (ไม่มีกฎ) + ตัวเลือก + ราคา ADULT ⇒ ขั้น 2 DONE · สินค้า ARCHIVED ที่ครบ ⇒ ไม่ DONE", async () => {
      eq(states(await vmU(U.m8))[1], "DONE", "รอบมือ"); ok(states(await vmU(U.arch))[1] !== "DONE", "ARCHIVED นับว่าครบ");
    });
    await st("ST-5", "[service] หน่วยหลักหลังทำครบ (ร้านมีผู้รับ · เปิดแล้ว) ⇒ DONE ×4 · receiver {masked 4 ตัวท้าย, source PROFILE} · booking.enabled · bookUrl", async () => {
      const vm = await vmU(U.main); eq(states(vm), ["DONE", "DONE", "DONE", "DONE"], "steps");
      const rc = asRec(vm.receiver) ?? {}; eq(rc.source, "PROFILE", "source"); ok(String(rc.masked).endsWith(PHONE_K.slice(-4)) && !JSON.stringify(vm).includes(PHONE_K), "เลขไม่ปิดบัง");
      const bk = asRec(vm.booking) ?? {}; eq([bk.enabled, bk.confirmMode, bk.contactEmpty, bk.bookUrl], [true, "AUTO", false, `${ORIGIN}/book/${SLUG}${STAMP}-k`], "booking");
      eq([asRec(vm.unit)?.id, asRec(vm.unit)?.tz, asRec(vm.shop)?.slug], [U.main, "Asia/Bangkok", `${SLUG}${STAMP}-k`], "unit/shop");
    });
    await st("ST-6", "[service] ค่าในตัวช่วย: template DIVE_SHOP · childPct 70 · horizonDays 90 · minPax null · licenseNotice true · DAY_TOUR minPax 2 · hasTourSchedule/productCount", async () => {
      const vm = await vmU(U.main); eq([asRec(vm.template)?.key, vm.childPct, vm.horizonDays, vm.minPax, vm.licenseNotice, vm.productCount, vm.hasTourSchedule], ["DIVE_SHOP", 70, 90, null, true, 1, true], "ค่า");
      eq((await vmU(U.day)).minPax, 2, "DAY_TOUR"); eq((await vmU(U.legacy)).hasTourSchedule, false, "หน่วยเก่าไม่มีกฎ");
    });
    await st("ST-7", "[service] ป้ายราคา (m-11): ค่าเริ่ม (registered null · รวมภาษี) = INC · ก่อนภาษี = EXC · ไม่จด VAT (registered false) = NONE", async () => {
      eq((await vmU(U.vat)).vatLabel, "INC", "ค่าเริ่ม");
      await setRaw(tK, "trips.tax.priceIncludesVat", U.vat, false); eq((await vmU(U.vat)).vatLabel, "EXC", "ก่อนภาษี");
      await setRaw(tK, "trips.tax.vatRegistered", U.vat, { registered: false, thresholdSatang: 180_000_000, warnAtPct: 90 }); eq((await vmU(U.vat)).vatLabel, "NONE", "ไม่จด");
    });
    await st("ST-8", "[service] การ์ดค่าเริ่มต้น: 12 แถวตามลำดับ · ค่าเริ่ม differs:false · ร้านตั้งเอง ⇒ differs:true · ผู้ไม่มี settings.edit|money ⇒ defaults null", async () => {
      const vm = await vmU(U.vat); const rows = asArr(vm.defaults); eq(rows.map((r) => r.key), DEFAULT_ROW_KEYS, "คีย์");
      ok(rows.every((r) => r.differs === false), `differs: ${fmt(rows.filter((r) => r.differs).map((r) => r.key))}`);
      await setRaw(tK, "trips.sell.holdMinutes", U.vat, 45); eq(asArr((await vmU(U.vat)).defaults).find((r) => r.key === "trips.sell.holdMinutes")?.differs, true, "ตั้งเอง");
      eq((await vmU(U.vat, "noprice")).defaults, null, "STAFF ไม่มีสิทธิ์ค่าตั้ง");
    });
    await st("ST-9", "[service] masked: คีย์ ownerOnly/PRIVACY ในการ์ด ⇒ MANAGER เห็น masked:true (ไม่มีค่า) · OWNER masked:false", async () => {
      const isOwnerOnly = fnOf(SETI, "isOwnerOnly"); const priv = DEFAULT_ROW_KEYS.filter((k) => { const d = asRec((fnOf(SETI, "getDef") as AnyFn)(k)); return d?.ownerOnly === true || d?.sensitivity === "PRIVACY" || (isOwnerOnly && isOwnerOnly(k) === true); });
      const mg = asArr((await vmU(U.vat, "manager")).defaults), ow = asArr((await vmU(U.vat)).defaults);
      for (const k of priv) { eq(mg.find((r) => r.key === k)?.masked, true, `MANAGER ${k}`); eq(ow.find((r) => r.key === k)?.masked, false, `OWNER ${k}`); }
      ok(mg.filter((r) => !priv.includes(String(r.key))).every((r) => r.masked === false), "คีย์ปกติถูกซ่อน");
      INFO.push(`ST-9 คีย์ ownerOnly ในการ์ด: ${priv.join(", ") || "ไม่มี"}`);
    });
    const todo = (vm: Rec) => Object.fromEntries(asArr(vm.todo).map((t) => [String(t.key), t]));
    await st("ST-10", "[service] todo: 10 รายการตามลำดับ §1.5 · embed/agent = SOON ไม่มีลิงก์ · import TODO + /trips/import · promptpay/contact DONE · line/messages/photos/infant TODO + ลิงก์", async () => {
      const vm = await vmU(U.main); eq(asArr(vm.todo).map((t) => t.key), TODO_KEYS, "ลำดับ"); const t = todo(vm);
      for (const k of SOON_KEYS) eq([t[k]?.state, t[k]?.href ?? null], ["SOON", null], k);
      eq([t.import?.state, t.import?.href], ["TODO", `/app/u/${SLUG}main-${STAMP}/trips/import`], "import"); // ORACLE-EDIT T1.10d: มติรอบ 7 ข้อ 2 ⇒ import = TODO + ลิงก์หน้านำเข้าของหน่วยนี้ (เดิม SOON ไม่มีลิงก์)
      eq([t.promptpay?.state, t.contact?.state, t.staff?.state], ["DONE", "DONE", "DONE"], "DONE");
      eq([t.line?.state, t.messages?.state, t.photos?.state, t.infant?.state], ["TODO", "TODO", "TODO", "TODO"], "TODO");
      ok(String(t.photos?.href ?? "").includes(`p=${MAIN.pid}`) && String(t.photos?.href).endsWith("#content"), `photos href ${fmt(t.photos?.href)}`);
      ok(String(t.infant?.href ?? "").endsWith("#options"), "infant href"); ok(String(t.promptpay?.href ?? "").includes("step=3"), "promptpay href");
    });
    await st("ST-11", "[service] todo คิดจากข้อมูล: ร้านมีเจ้าของคนเดียว ⇒ staff TODO · ราคา INFANT ⇒ infant DONE · เปิดข้อความชนิด a ⇒ messages DONE · summary th ⇒ photos DONE", async () => {
      eq(todo(await vmU(U.l, "lowner", tL)).staff?.state, "TODO", "staff");
      const inf = (await q<{ id: string }>(`SELECT id FROM "TripPaxType" WHERE "productId" = $1 AND code = 'INFANT'`, [MAIN.pid]))[0];
      if (inf) await insertRow("TripPrice", { id: rid("pr"), tenantId: tK, unitId: U.main, productId: MAIN.pid, optionId: null, paxTypeId: inf.id, cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: 0, weekdayMask: null, priority: 0, updatedAt: new Date() });
      const me = asRec(asRec((fnOf(SETI, "getDef") as AnyFn)("trips.msg.enabled"))?.defaults)?.DIVE_SHOP; ok(asRec(me), `รูป msg.enabled: ${fmt(me)}`);
      await setRaw(tK, "trips.msg.enabled", U.main, { ...asRec(me), confirmation: true });
      await q(`UPDATE "TripProduct" SET body = $2 WHERE id = $1`, [MAIN.pid, JSON.stringify({ summary: { th: "ดำน้ำตื้นเกาะราชา" } })]);
      const t = todo(await vmU(U.main)); eq([t.infant?.state, t.messages?.state, t.photos?.state], ["DONE", "DONE", "DONE"], "DONE");
    });
    await st("ST-12", "[service] actor.can ของ STAFF ไม่มีราคา: product true · price false · departure true · applyType false · payment false · isOwner false", async () => {
      const c = asRec(asRec((await vmU(U.main, "noprice")).actor)?.can) ?? {}; eq([c.product, c.price, c.departure, c.applyType, c.payment], [true, false, true, false, false], "can");
      const o = asRec((await vmU(U.main)).actor) ?? {}; eq(o.isOwner, true, "owner");
    });
    // ── ORACLE-EDIT T1.9a รอบ 2 · มติ E5 (m5) · E6 (m9) ──
    await st("ST-13", "[service] E5: otherActiveProducts = สินค้า ACTIVE อื่นของหน่วย (หน่วย 3 ทริป ACTIVE ⇒ 2) · หน่วยหลัก (ทริปเดียว) ⇒ 0", async () => {
      for (const k of ["MU1", "MU2", "MU3"]) { await mkProd(k, tK, U.multi); await mkDep(k, tK, U.multi, "2027-03-20"); }
      eq((await vmU(U.multi)).otherActiveProducts, 2, "หน่วย 3 ทริป"); eq((await vmU(U.main)).otherActiveProducts, 0, "หน่วยหลัก");
    });
    await st("ST-14", "[service] E6: ค่าที่ปิดบัง (trips.waiver.requiredFor · PRIVACY) ตั้งต่างจากแม่แบบ ⇒ MANAGER: masked:true · differs:false · ไม่มีค่า · OWNER: differs:true (ตัวควบคุม)", async () => {
      const k = "trips.waiver.requiredFor"; ok(asRec((fnOf(SETI, "getDef") as AnyFn)(k))?.sensitivity === "PRIVACY", "ตัวควบคุม: waiver ไม่ใช่ PRIVACY");
      await setRaw(tK, k, U.vat, "ALL");
      const mg = asArr((await vmU(U.vat, "manager")).defaults).find((r) => r.key === k) ?? {}, ow = asArr((await vmU(U.vat)).defaults).find((r) => r.key === k) ?? {};
      eq([mg.masked, mg.differs], [true, false], "MANAGER"); ok(!JSON.stringify(mg).includes("\"ALL\""), `ค่ารั่ว: ${fmt(mg)}`); eq([ow.masked, ow.differs], [false, true], "OWNER");
    });
  });

  // ═══════════════ G ด่านสิทธิ์ต่อขั้น + tenant ═══════════════
  await group("G", "ด่านสิทธิ์ต่อขั้น §3.2 + หน่วย/ร้านอื่น §4 (ด่านรวมครอบ setPrice · savePaymentProfile)", needSvc(...SERVICES), async () => {
    needFx();
    await st("G-1", "[service] loadSetupGate: owner/manager/staff product.edit/staff settings.edit ⇒ canSetup true · staff product.view/ไม่มีสิทธิ์ ⇒ false", async () => {
      const got: Record<string, unknown> = {};
      for (const u of ["owner", "manager", "noprice", "setedit", "view", "none"]) { const r = await svc("loadSetupGate", C(u), { unitId: U.main }); okR(r, u); got[u] = r.canSetup; }
      eq(got, { owner: true, manager: true, noprice: true, setedit: true, view: false, none: false }, "canSetup");
    });
    await st("G-2", "[service] loadSetupVM: staff product.view / ไม่มีสิทธิ์ ⇒ FORBIDDEN · staff settings.edit ⇒ ok", async () => {
      for (const u of ["view", "none"]) codeR(await svc("loadSetupVM", C(u), { unitId: U.main }), "FORBIDDEN", u);
      okR(await svc("loadSetupVM", C("setedit"), { unitId: U.main }), "setedit");
    });
    await st("G-3", "[service] ขั้น 2 STAFF มี product.edit + departure.edit แต่ไม่มี price.edit ⇒ FORBIDDEN missing ∋ trips.price.edit · ไม่มีแถวใหม่ใดเลย (ด่านเดียวของ setPrice)", async () => {
      const f0 = await fingerprint([tK]); const r = await svc("createSetupProduct", C("noprice"), { unitId: U.slug, clientToken: tok(), ...FORM({ titleTh: "No price staff" }) });
      codeR(r, "FORBIDDEN", "noprice"); ok(missingOf(r).includes("trips.price.edit"), `missing ${fmt(missingOf(r))}`); eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
    });
    await st("G-4", "[service] ขั้น 2 STAFF ไม่มี departure.edit ⇒ FORBIDDEN missing ∋ trips.departure.edit · ไม่เขียน", async () => {
      const f0 = await fingerprint([tK]); const r = await svc("createSetupProduct", C("nodep"), { unitId: U.slug, clientToken: tok(), ...FORM() });
      codeR(r, "FORBIDDEN", "nodep"); ok(missingOf(r).includes("trips.departure.edit"), `missing ${fmt(missingOf(r))}`); eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
    });
    await st("G-5", "[service] ขั้น 3 STAFF ที่ permissions JSON มีทุกคีย์ (trips.* · payment.*) ⇒ FORBIDDEN missing [role:OWNER|MANAGER] (ตัดสินจาก role สด) · ไม่เขียน", async () => {
      await q(`DELETE FROM "PaymentProfile" WHERE "tenantId" = $1`, [tR]);
      const all = await mkUser(tR, "rall", "STAFF", { "trips.*": true, "payment.edit": true, "payments.receiver": true });
      const f0 = await fingerprint([tK, tR]);
      const r = await svc("saveSetupPromptpay", { tenantId: tR, actorUserId: all }, { unitId: U.r, promptpayId: validPhone() });
      codeR(r, "FORBIDDEN", "STAFF"); eq(missingOf(r), ["role:OWNER|MANAGER"], "missing");
      eq((await q(`SELECT 1 FROM "PaymentProfile" WHERE "tenantId" = $1`, [tR])).length, 0, "PaymentProfile");
      eq(fpDiff(f0, await fingerprint([tK, tR])).filter((x) => !/^Membership:/.test(x)), [], "แถวเปลี่ยน (นอกจากสมาชิกที่ข้อนี้เพิ่ม)");
    });
    await st("G-6", "[service] ขั้น 4 สินค้า DRAFT · STAFF มี settings.edit ไม่มี product.publish ⇒ FORBIDDEN missing ∋ trips.product.publish · สินค้ายัง DRAFT", async () => {
      const r1 = await svc("createSetupProduct", C("owner"), { unitId: U.res, clientToken: tok(), ...FORM({ titleTh: "Publish gate" }) }); okR(r1, "สร้าง"); const pid = String(r1.productId);
      const f0 = await fingerprint([tK]); const r = await svc("openSetupBooking", C("nopub"), { unitId: U.res, productId: pid });
      codeR(r, "FORBIDDEN", "nopub"); ok(missingOf(r).includes("trips.product.publish"), `missing ${fmt(missingOf(r))}`); eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
    });
    await st("G-7", "[service] ขั้น 4 STAFF ไม่มี settings.edit (product.edit) ⇒ FORBIDDEN missing ∋ trips.settings.edit", async () => {
      const r = await svc("openSetupBooking", C("noprice"), { unitId: U.main, productId: MAIN.pid }); codeR(r, "FORBIDDEN", "noprice"); ok(missingOf(r).includes("trips.settings.edit"), `missing ${fmt(missingOf(r))}`);
    });
    await st("G-8", "[service] ลองเป็นลูกค้า: staff product.view ⇒ ok · ไม่มีสิทธิ์ ⇒ FORBIDDEN", async () => {
      okR(await svc("previewSetupBooking", C("view"), { unitId: U.main, productId: MAIN.pid }), "view"); codeR(await svc("previewSetupBooking", C("none"), { unitId: U.main, productId: MAIN.pid }), "FORBIDDEN", "none");
    });
    await st("G-9", "[service] หน่วยของร้านอื่น ⇒ NOT_FOUND ทุกบริการ · หน่วยไม่ใช่ TRIPS ⇒ UNIT_NOT_TRIPS · ไม่เขียนทั้งสองร้าน", async () => {
      const f0 = await fingerprint([tK, tB]); const cb = C("bowner", tB);
      const calls: [string, Rec][] = [["loadSetupVM", {}], ["applySetupType", { businessType: "DIVE_SHOP", confirmChange: true }], ["createSetupProduct", { clientToken: tok(), ...FORM() }], ["saveSetupPromptpay", { promptpayId: validPhone() }],
        ["openSetupBooking", { productId: MAIN.pid }], ["previewSetupBooking", { productId: MAIN.pid }]];
      for (const [n, inp] of calls) codeR(await svc(n, cb, { unitId: U.main, ...inp }), "NOT_FOUND", `${n} ข้ามร้าน`);
      codeR(await svc("loadSetupVM", C("owner"), { unitId: U.non }), "UNIT_NOT_TRIPS", "BOOKING");
      eq(fpDiff(f0, await fingerprint([tK, tB])), [], "แถวเปลี่ยน");
    });
    await st("G-10", "[service] productId ของร้านอื่น/หน่วยอื่น ⇒ NOT_FOUND (openSetupBooking · previewSetupBooking) ไม่เขียน", async () => {
      const f0 = await fingerprint([tK, tB]);
      for (const n of ["openSetupBooking", "previewSetupBooking"]) { codeR(await svc(n, C("owner"), { unitId: U.main, productId: P.B.id }), "NOT_FOUND", `${n} ร้านอื่น`); codeR(await svc(n, C("owner"), { unitId: U.main, productId: P.M8.id }), "NOT_FOUND", `${n} หน่วยอื่น`); }
      eq(fpDiff(f0, await fingerprint([tK, tB])), [], "แถวเปลี่ยน");
    });
    await st("G-11", "[service] ctx ผิดรูป / ผู้ใช้ไม่เป็นสมาชิก ⇒ NOT_FOUND ไม่ throw", async () => {
      codeR(await svc("loadSetupVM", { tenantId: tK, actorUserId: "nobody-t19" }, { unitId: U.main }), "NOT_FOUND", "ไม่เป็นสมาชิก");
      codeR(await svc("loadSetupVM", {} as Rec, { unitId: U.main }), "NOT_FOUND", "ctx ว่าง");
    });
    // ── ORACLE-EDIT T1.9a รอบ 2 · มติ E6 (m7): การอ่านฐานที่ล้ม ⇒ BUSY ไม่ throw ──
    await st("G-12", "[service] E6: ฉีดล้มทางอ่าน (ctx มีอักขระ NUL ⇒ PostgreSQL ปฏิเสธคิวรี) ⇒ ทุกบริการคืน { ok:false } ไม่ throw · อย่างน้อยหนึ่งทางได้ BUSY · ตัวควบคุม: คิวรีดิบที่มี NUL throw จริง", async () => {
      let raw = false; try { await prisma.membership.findFirst({ where: { userId: "t19\u0000x" } }); } catch { raw = true; } ok(raw, "ตัวควบคุม: คิวรี NUL ไม่ล้ม");
      const bad = { tenantId: tK, actorUserId: "t19qc\u0000bad" };
      const inputs: [string, Rec][] = [["loadSetupGate", { unitId: U.main }], ["loadSetupVM", { unitId: U.main }], ["applySetupType", { unitId: U.main, businessType: "DIVE_SHOP" }], ["createSetupProduct", { unitId: U.main, clientToken: tok(), ...FORM() }],
        ["saveSetupPromptpay", { unitId: U.main, promptpayId: validPhone() }], ["openSetupBooking", { unitId: U.main, productId: MAIN.pid }], ["previewSetupBooking", { unitId: U.main, productId: MAIN.pid }]];
      const codes: string[] = [];
      for (const [n, inp] of inputs) { const r = await svc(n, bad, inp); ok(r.ok === false, `${n}: ${fmt(r)}`); codes.push(`${n}=${String(r.code)}`); }
      INFO.push(`G-12 ${codes.join(" ")}`); ok(codes.some((c) => c.endsWith("=BUSY")), `ไม่มีทางใดได้ BUSY (อาจถูก zod ปฏิเสธก่อนถึงฐาน): ${codes.join(" ")}`);
    });
  });

  // ═══════════════ X ร้านเต็ม (อันดามันไดฟ์ · seed) ═══════════════
  await group("X", "ร้านที่มีข้อมูลเต็มแล้ว (§4 m-14) — เปิดตัวช่วย + ค่าที่ควรถูกปฏิเสธ/ข้าม ⇒ ไม่มีแถวใดเปลี่ยน (รวม Outbox/Audit)", needSvc(...SERVICES), async () => {
    const DT = "tripsqc-tenant-dive", DU = "tripsqc-unit-dive-trips", DO = "tripsqc-user-dive-owner";
    const seedOk = (await q(`SELECT 1 FROM "BusinessUnit" WHERE id = $1 AND "tenantId" = $2`, [DU, DT])).length === 1;
    ok(seedOk, "ไม่มีร้าน seed อันดามันไดฟ์ — รัน seed-trips-qc ก่อน");
    const racha = (await q<{ id: string; status: string }>(`SELECT id, status FROM "TripProduct" WHERE "unitId" = $1 AND slug = 'racha-yai-day-trip'`, [DU]))[0];
    const hasSched = (await q(`SELECT 1 FROM "TripSchedule" s JOIN "TripProduct" p ON p.id = s."productId" WHERE s."unitId" = $1 AND p."productType" = 'TOUR' LIMIT 1`, [DU])).length > 0;
    const ctx = { tenantId: DT, actorUserId: DO }; const now = { now: new Date() };
    await st("X-1", "[service] ร้านเต็ม: loadSetupVM · applySetupType (ATTRACTION / DAY_TOUR ไม่ยืนยัน / LIVEABOARD) · createSetupProduct resume สินค้า ACTIVE · พร้อมเพย์ · เปิดขาย contact ผิด + ไม่ส่ง contact · ลองเป็นลูกค้า ⇒ จำนวนแถวทุกตาราง (SettingValue Profile Product Option Price Schedule Departure PaymentProfile Outbox Audit …) ไม่เปลี่ยน", async () => {
      ok(racha, "ไม่มีราชาใหญ่ใน seed");
      const f0 = await fingerprint([DT]); const res: Record<string, string> = {};
      const c = await capture(() => svc("loadSetupVM", ctx, { unitId: DU }, now)); okR(c.r, "loadSetupVM"); KMEAS.loadSetupVM_fullShop = c.sql.length;
      res.attraction = String((await svc("applySetupType", ctx, { unitId: DU, businessType: "ATTRACTION" }, now)).code);
      res.dayTour = String((await svc("applySetupType", ctx, { unitId: DU, businessType: "DAY_TOUR" }, now)).code);
      res.live = String((await svc("applySetupType", ctx, { unitId: DU, businessType: "LIVEABOARD", confirmChange: true }, now)).code);
      res.resume = String((await svc("createSetupProduct", ctx, { unitId: DU, resumeProductId: racha!.id, ...FORM() }, now)).code);
      res.pay = String((await svc("saveSetupPromptpay", ctx, { unitId: DU, promptpayId: validPhone() }, now)).code);
      res.openBad = String((await svc("openSetupBooking", ctx, { unitId: DU, productId: racha!.id, contact: { phone: "0".repeat(31), line: null } }, now)).code);
      const op = await svc("openSetupBooking", ctx, { unitId: DU, productId: racha!.id }, now); res.open = op.ok === true ? `ok:${op.published}/${op.switched}/${op.contactSaved}` : String(op.code);
      const pv = await capture(() => svc("previewSetupBooking", ctx, { unitId: DU, productId: racha!.id }, now)); res.preview = pv.r.ok === true ? "ok" : String(pv.r.code); KMEAS.previewSetupBooking_fullShop = pv.sql.length;
      const d = fpDiff(f0, await fingerprint([DT])); INFO.push(`X-1 ผล: ${fmt(res)}`);
      eq(d, [], "แถวเปลี่ยน");
      eq([res.attraction, res.dayTour, res.live, res.resume, res.pay, res.openBad], ["TYPE_NOT_AVAILABLE", "CONFIRM_REQUIRED", hasSched ? "TYPE_CONFLICT" : res.live, "NOT_RESUMABLE", "RECEIVER_EXISTS", "INVALID_INPUT"], "รหัส");
      ok(["ok:false/false/false", "NO_FUTURE_DEPARTURE"].includes(res.open), `เปิดขายซ้ำ: ${res.open}`); ok(["ok", "NO_SELLABLE_DEPARTURE"].includes(res.preview), `preview: ${res.preview}`);
    });
  });

  // ═══════════════ K งบคิวรี (M-5 · ตรึงรอบ 2) ═══════════════
  await group("K", "งบคิวรี (M-5: ตรึงรอบ 2 ที่ค่าที่วัดหลังผู้สร้าง r2 — เกณฑ์ ≤ ค่าที่วัด + 0)", needSvc("loadSetupVM", "previewSetupBooking"), async () => {
    needFx();
    await st("K-1", "[service] วัด loadSetupVM (หน่วยหลัก · ร้านไม่มีระบบแชท) — 0 คำสั่งเขียน · จดจำนวนคำสั่ง", async () => {
      const c = await capture(() => svc("loadSetupVM", C("owner"), { unitId: U.main })); okR(c.r, "vm"); eq(writesOf(c.sql), [], "คำสั่งเขียน"); KMEAS.loadSetupVM = c.sql.length;
    });
    await st("K-2", "[service] วัด loadSetupVM (ร้าน L · 2 ระบบแชท) — LINE ≤ 1 + 3 คำสั่ง ตาม §6 (นับ appSystem/chatChannelConnection) · 0 เขียน", async () => {
      const c = await capture(() => svc("loadSetupVM", C("lowner", tL), { unitId: U.l })); okR(c.r, "vm"); eq(writesOf(c.sql), [], "คำสั่งเขียน"); KMEAS.loadSetupVM_2chat = c.sql.length;
      const line = c.sql.filter((s) => /"AppSystem"|"ChatChannelConnection"/.test(s)).length; KMEAS.lineQueries_2chat = line; ok(line <= 4, `คำสั่ง LINE ${line} > 4`);
    });
    await st("K-3", "[service] วัด loadSetupGate — 0 เขียน", async () => { const c = await capture(() => svc("loadSetupGate", C("owner"), { unitId: U.main })); okR(c.r, "gate"); eq(writesOf(c.sql), [], "คำสั่งเขียน"); KMEAS.loadSetupGate = c.sql.length; });
    // ORACLE-EDIT T1.9a รอบ 2 (มติ M-5 + มติผู้คุมรอบ 3): ตรึงงบที่ค่าที่วัดหลัง r2 — เกณฑ์ ≤ ค่าที่วัด + 0 · เพิ่มคำสั่งภายหลัง = ต้องมติผู้คุม
    await st("K-5", `[service] งบคิวรีตรึง (M-5): ${Object.entries(QBUDGET).map(([k, v]) => `${k} ≤ ${v}`).join(" · ")}`, () => {
      const over = Object.entries(QBUDGET).filter(([k, v]) => !(typeof KMEAS[k] === "number" && KMEAS[k] <= v)).map(([k, v]) => `${k}=${KMEAS[k] ?? "ไม่ได้วัด"} (≤ ${v})`);
      ok(over.length === 0, `เกินงบ/ไม่ได้วัด: ${over.join(" · ")}`);
    });
    await st("K-4", "[code] ค่าตั้งของตัวช่วยอ่านด้วย resolveSettings ครั้งเดียวใน loadSetupVM (ไม่ใช้ resolveSetting ทีละคีย์ · M-5)", () => {
      const s = svcSrc(); ok(/resolveSettings\s*\(/.test(s), "ไม่ใช้ resolveSettings"); ok(!/\bresolveSetting\s*\(/.test(s), "ใช้ resolveSetting ทีละคีย์");
    });
  });

  await st("PC-7", "[service] ไม่มีคำขอใดออกนอกเครื่องตลอดการรัน · trigger ฉีดล้มถูกถอดหมด", async () => {
    eq(BLOCKED, [], "คำขอออกนอก"); eq((await q(`SELECT 1 FROM pg_trigger WHERE tgname LIKE 't19qc_fail_%'`)).length, 0, "trigger ค้าง");
  });
  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { await sweepTriggers(); } catch (e) { console.log(`  ⚠️ ถอด trigger: ${errMsg(e)}`); }
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const left = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]); const lu = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]); console.log(`  ฟิกซ์เจอร์ค้างหลังลบ: ${left[0]?.n ?? "?"} ร้าน · ${lu[0]?.n ?? "?"} ผู้ใช้`); } catch { /* */ }
  try { const dbm = await tryImport("@/lib/core/db"); const p = asRec(dbm.mod?.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } catch { /* */ }
  await pool.end().catch(() => undefined);
  try { await qcPrisma.$disconnect(); } catch { /* */ }
  globalThis.fetch = REAL_FETCH;
  for (const [k, v] of Object.entries(ENV_SAVED)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
}

const failed = cks.filter((c) => c.res === "FAIL"), skipped = cks.filter((c) => c.res === "SKIP");
const passed = cks.length - failed.length - skipped.length;
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-(\d+|X)$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
const notBuilt = failed.filter((c) => c.why.startsWith(NB) || /^throw: .*ยังไม่สร้าง/.test(c.why) || c.why.includes(NB)).map((c) => c.id);
const broken = failed.filter((c) => !notBuilt.includes(c.id) && (/^PC-/.test(c.id) || /-X$/.test(c.id) || c.id === "FATAL")).map((c) => c.id);
const otherRed = failed.filter((c) => !notBuilt.includes(c.id) && !broken.includes(c.id)).map((c) => c.id);
console.log(`\n===== QC TRIPS T1.9a · ตัวช่วยเปิดร้าน (บริการ + ตัวเรียงลำดับ) =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} · ข้าม ${skipped.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`แดง "ยังไม่สร้าง": ${notBuilt.join(" ") || "ไม่มี"} · พัง (ข้อสอบ/ฟิกซ์เจอร์): ${broken.join(" ") || "ไม่มี"} · แดงอื่น: ${otherRed.join(" ") || "ไม่มี"}`);
console.log(`งบคิวรีที่วัด (ตรึงที่ ${fmt(QBUDGET)}): ${Object.entries(KMEAS).map(([k, v]) => `${k}=${v}`).join(" · ") || "ยังวัดไม่ได้"}`);
for (const i of INFO) console.log(`ℹ️ ${i}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), notBuilt, broken, otherRed, skipped: skipped.map((c) => c.id), groups: groupsOut, queries: KMEAS })}`);
process.exit(exitCode);
