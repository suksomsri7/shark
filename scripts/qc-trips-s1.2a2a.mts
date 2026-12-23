// QC — TRIPS S1.2 รอบ a2a (เต็ม · เงิน/ที่นั่ง) = สร้างการจองสินค้าผู้ให้บริการ: PENDING + คำขอ + ก้อนทุน · เวลา · X31 · ธงขายต่อช่องทาง · ตัวอ่านไม่รั่วทุน
// oracle ของผู้เขียนข้อสอบรอบ 0 (เขียนก่อนมีโค้ด) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes ⇒ ผู้คุมตัดสิน ORACLE-EDIT)
// สัญญา: ledger/trips-briefs/S1.2-current.md (รอบ a2a) · ที่มา S1.2.md ร่าง 2 §2 §2.1 §4.2 §6 · S1.2-review.md B1 M2 M3 M5 M11 · เงื่อนไขก่อนเปิด a2a ของผู้ตรวจโค้ด a1
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-s1.2a2a.mts
//
// กลุ่ม: PC ตัวควบคุม · W เวลา (บริสุทธิ์) · G ธง/ด่าน · B สร้าง · C ทุน · X ผู้ขายเปลี่ยนแทรก · P เพดาน X31 · T เวลาบนฐาน+ตัวกวาด · H แก้การจอง · S สแกนลึกตัวอ่าน · O ร้านเอง +0 · I ข้อคงที่ · F โครงสร้าง
// 🔴 NOTBUILT ตามธงต่อชิ้น: SALE (trips/supplier-sale.ts มี supplierSaleGrant) · WIN/PAY (capacity-core มี supplierWindowOf / supplierPayUntilOf) · CHG (booking.ts มีรหัส SUPPLIER_CHANGE_NOT_READY)
//    · CUT (public-booking.ts ตัด 'supplier' ใน SQL) · PDPA (platform/pdpa.ts รู้จัก responseTokenHash) · EDGE (fitness มีเส้น trips→supplier) — ธงเท็จ ⇒ 🚧 เสมอ · ฟิกซ์เจอร์ล้ม = FAIL เสมอ
// 🔴 ร้านชั่วคราว slug `trips-s12a2a-*` ลบใน finally + กวาดค้างตอนเริ่ม · ไม่แตะ seed · ไม่รัน migration · ไม่ยิงเครือข่าย (กับดัก fetch/dns)
// งบ SQL ของร้านเอง (O-3 O-4) วัดจากโค้ด d2c85b0ef บนฐาน QC เลน 3 · เพดานของสินค้าผู้ให้บริการ (O-5) มาจากโค้ดอ้างอิง (+5)
//
// ═══ ตัวกลายพันธุ์ที่ต้องจับ (พิสูจน์กับโค้ดอ้างอิงนอก repo แล้ว · ผู้คุมพิสูจน์ซ้ำหลังสร้าง) ═══
//  MU-1 รับ true/รูปธงธรรมดา ⇒ G-2 G-4 G-5 · MU-2 ธงไม่ผูกช่องทาง/ผู้กระทำ ⇒ G-5 · MU-3 ยืนยันไม่ต้องมีธง ⇒ G-6 B-11 · MU-4 ลิงก์เอเจนซี่ใช้ธงได้ ⇒ G-7 · MU-5 ถือหลายวันหน้าร้านใช้ธงได้ ⇒ G-7
//  MU-6 ไม่เทียบผู้ขายใต้ล็อก ⇒ X-1 X-2 X-3 X-4 · MU-7 คงข้อยกเว้นตะกร้าแรก ⇒ P-2 · MU-8 X31 ไม่นับ SUPPLIER_REQUEST ⇒ P-3 · MU-9 หนีบเว็บที่เวลาออก ⇒ W-2 W-3 T-1
//  MU-10 ไม่ตรวจ 120 นาทีตอนยืนยัน ⇒ T-2 · MU-25 ไม่ตรวจตอนถือ ⇒ T-2 · MU-11 พนักงานข้ามผู้ให้บริการ ⇒ B-2 · MU-12 ทุนไม่ส่ง paxTypeId ⇒ C-1 · MU-13 ไม่รู้ทุนเขียน 0 ⇒ C-3 · MU-14 MISSING ไม่เขียนก้อน ⇒ C-3 I-2
//  MU-15 ที่ถือไม่เลื่อนเวลา ⇒ B-1 T-3 · MU-16 แก้การจองได้ (ก้อนหาย) ⇒ H-2 H-3 · MU-17 SQL ตัดแค่ supplier ไม่ตัด costSatang ⇒ S-2 · MU-18 ร้านเองมีคำสั่งเพิ่ม 1 ⇒ O-3 O-4
//  MU-19 ธงเปิดทุกชนิดสินค้า ⇒ G-9 · MU-20 การจองไร้แถวคำขอ ⇒ B-1 I-2 · MU-21 ผู้ให้บริการที่เก็บแล้วยังขายได้ ⇒ G-10 · MU-22 ทุนลง audit ⇒ S-9 · MU-23 ส่งออก PDPA มีแฮช token ⇒ S-10 · MU-24 หน้าจองส่งธงก่อนเวลา ⇒ F-2
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import dnsDefault from "node:dns";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-s1.2a2a";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
process.env.SESSION_SECRET = randomBytes(32).toString("hex"); // กุญแจสุ่มของรอบนี้ (ไม่อ่าน/ไม่เขียน .env)
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;
pg.types.setTypeParser(1082, (s: string) => s);

// ═══ ตัวนับ SQL จริง (ก่อน import @/lib/core/db · แบบ qc-trips-l1.4a3) ═══
let sqlOn = false, sqlN = 0;
const qcPrisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }), log: [{ emit: "event", level: "query" }], transactionOptions: { timeout: 60_000, maxWait: 20_000 } });
(qcPrisma as unknown as { $on: (e: string, cb: (ev: { query: string }) => void) => void }).$on("query", (ev) => { if (sqlOn && !/^\s*(BEGIN|COMMIT|ROLLBACK|DEALLOCATE|SET|SAVEPOINT|RELEASE)\b/i.test(ev.query)) sqlN++; });
(globalThis as unknown as { prisma?: unknown }).prisma = qcPrisma;
const countSql = async (f: () => Promise<unknown>): Promise<number> => { sqlN = 0; sqlOn = true; try { await f(); } finally { sqlOn = false; } return sqlN; };

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
type Res = "PASS" | "FAIL" | "SKIP" | "NOTBUILT";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
class FixFail extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v, (_k, x) => (typeof x === "bigint" ? `${x}n` : x)) ?? String(v)).slice(0, 400); } catch { return String(v); } };
const ok = (c: unknown, why: string): void => { if (!c) throw new AssertFail(why); };
const eq = (a: unknown, e: unknown, what: string): void => { if (!isDeepStrictEqual(a, e)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(e)}`); };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const R = (v: unknown): Rec => asRec(v) ?? {};
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const num = (v: unknown) => Number(v ?? NaN);
const hex = (n = 6) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `s12a2a${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-s12a2a-", EMAIL_PREFIX = "trips-s12a2a-", IDN_MARK = "QC-S12A2A";
const pgCode = (e: unknown): string => String(R(e).code ?? "");
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
const UNHANDLED: string[] = [];
process.on("unhandledRejection", (e) => { UNHANDLED.push(`unhandledRejection: ${errMsg(e)}`); });
const fixt = async <T,>(what: string, f: () => Promise<T>): Promise<T> => { try { return await f(); } catch (e) { if (e instanceof FixFail) throw e; throw new FixFail(`ฟิกซ์เจอร์ ${what}: ${errMsg(e)}`); } };
const PREPASS: string[] = [];
/** built = ธงของชิ้นที่ข้อนี้ทดสอบ (undefined = ข้อเขียวทั้งก่อน/หลัง) */
const runCk = async (id: string, name: string, fn: () => unknown | Promise<unknown>, built?: () => boolean) => {
  const u0 = UNHANDLED.length; const nb = built !== undefined && !built();
  try {
    await fn(); await new Promise((r) => setImmediate(r));
    if (UNHANDLED.length > u0) throw new AssertFail(`เกิด ${UNHANDLED.slice(u0).join(" · ")}`);
    if (nb) { PREPASS.push(id); record(id, name, "NOTBUILT", "ผลบนฐานตรงแล้ว — นับเมื่อมีโค้ด"); return; }
    record(id, name, "PASS", "");
  } catch (e) {
    const why = e instanceof AssertFail || e instanceof NotBuilt || e instanceof FixFail ? e.message : `throw: ${errMsg(e)}`;
    record(id, name, e instanceof FixFail ? "FAIL" : e instanceof NotBuilt || nb ? "NOTBUILT" : "FAIL", why);
  }
};
const st = (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn);
const section = (g: string, title: string) => console.log(`\n── ${g}: ${title} ──`);
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.replace(/-\d+$/, "") === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length} · ยังไม่สร้าง ${m.filter((c) => c.res === "NOTBUILT").length}`); };
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const withTimeout = async <T,>(p: Promise<T>, ms: number, what: string): Promise<T> => {
  let t: NodeJS.Timeout | undefined;
  try { return await Promise.race([p, new Promise<T>((_, rej) => { t = setTimeout(() => rej(new AssertFail(`${what}: เกิน ${ms / 1000} วิ (ค้าง?)`)), ms); })]); } finally { if (t) clearTimeout(t); }
};

// ═══ กับดักเครือข่าย ═══
const NET: string[] = [];
const ALLOW = new Set<string>(["localhost", "127.0.0.1", "::1"]);
for (const k of ["DATABASE_URL", "DIRECT_URL"]) { try { const h = new URL(String(process.env[k] ?? "")).hostname.toLowerCase(); if (h) ALLOW.add(h); } catch { /* */ } }
{
  const G = globalThis as unknown as Rec;
  G.fetch = async (input: unknown) => { NET.push(`fetch:${String(R(input).url ?? input).slice(0, 80)}`); throw new Error("qc-trap: fetch ถูกบล็อก"); };
  const D = dnsDefault as unknown as Rec; const origLookup = D.lookup as AnyFn;
  D.lookup = function (this: unknown, host: unknown, ...rest: unknown[]) {
    if (typeof host === "string" && ALLOW.has(host.toLowerCase())) return origLookup.call(this, host, ...rest);
    NET.push(`dns.lookup:${String(host)}`); const cb = rest[rest.length - 1];
    if (typeof cb === "function") process.nextTick(() => (cb as AnyFn)(Object.assign(new Error("qc-trap ENOTFOUND"), { code: "ENOTFOUND" })));
    return undefined;
  };
}

// ═══ pg ═══
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 12 });
const q = async <X extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = []) => (await pool.query<X>(sql, params)).rows;
const n1 = async (sql: string, params: unknown[] = []): Promise<number> => Number((await q<{ n: number }>(sql, params))[0]?.n ?? -1);
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (table: string, fresh = false) => {
  if (fresh || !colCache.has(table) || (colCache.get(table) ?? []).length === 0) colCache.set(table, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [table]));
  return colCache.get(table) ?? [];
};
const conDef = async (table: string, name: string): Promise<{ def: string; valid: boolean } | null> => (await q<{ def: string; valid: boolean }>(
  `SELECT pg_get_constraintdef(c.oid) AS def, c.convalidated AS valid FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace WHERE n.nspname = current_schema() AND t.relname = $1 AND c.conname = $2`, [table, name]))[0] ?? null;
const literalsOf = (def: string) => [...def.matchAll(/'((?:[^']|'')*)'::/g)].map((m) => m[1]);
type IxRow = { name: string; uniq: boolean; cols: string[]; nnd: boolean };
const ixOf = async (table: string) => q<IxRow>(`SELECT i.relname AS name, ix.indisunique AS uniq, ix.indnullsnotdistinct AS nnd,
  ARRAY(SELECT a.attname::text FROM unnest(ix.indkey) WITH ORDINALITY k(n, o) JOIN pg_attribute a ON a.attrelid = ix.indrelid AND a.attnum = k.n ORDER BY k.o) AS cols
  FROM pg_index ix JOIN pg_class i ON i.oid = ix.indexrelid JOIN pg_class t ON t.oid = ix.indrelid JOIN pg_namespace n ON n.oid = t.relnamespace WHERE n.nspname = current_schema() AND t.relname = $1`, [table]);
async function insertRow(c: pg.Pool | pg.ClientBase, table: string, row: Rec): Promise<string> {
  const cs = await cols(table); if (cs.length === 0) throw new AssertFail(`ไม่มีตาราง ${table}`);
  const names = new Set(cs.map((x) => x.column_name)); const v: Rec = {};
  for (const [k, x] of Object.entries(row)) if (names.has(k)) v[k] = x;
  for (const col of cs) {
    if (col.column_name in v || col.is_nullable === "YES" || col.column_default !== null) continue;
    const t = col.data_type;
    if (col.column_name === "id") { v.id = rid("id"); continue; }
    if (t === "text" || t.startsWith("character")) { const d = await conDef(table, `${table}_${col.column_name}_check`); v[col.column_name] = (d && literalsOf(d.def)[0]) || `qc${hex(3)}`; continue; }
    v[col.column_name] = ["integer", "bigint", "numeric", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const ty = new Map(cs.map((x) => [x.column_name, x.data_type] as [string, string])); const keys = Object.keys(v);
  await c.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`,
    keys.map((k) => { const x = v[k]; const t = ty.get(k); if ((t === "jsonb" || t === "json") && x !== null && typeof x !== "string") return JSON.stringify(x); return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}
// ── สองการเชื่อมต่อจริง (ผู้รอล็อกยืนยันด้วย pg_blocking_pids · ไม่พึ่งเวลา) ──
const newClient = async (): Promise<pg.Client> => { const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect(); await c.query("SET lock_timeout = '25s'"); await c.query("SET statement_timeout = '60s'"); return c; };
const pidOf = async (c: pg.ClientBase) => Number((await c.query("SELECT pg_backend_pid() AS p")).rows[0]?.p);
const waitersOf = async (pid: number) => n1(`WITH RECURSIVE w(p) AS (SELECT $1::int UNION SELECT a.pid FROM pg_stat_activity a JOIN w ON w.p = ANY(pg_blocking_pids(a.pid)) WHERE a.wait_event_type = 'Lock') SELECT (count(*) - 1)::int AS n FROM w`, [pid]);
const waitBlocked = async (pid: number, want = 1, ms = 20_000): Promise<number> => { let b = 0; const t0 = Date.now(); while (Date.now() - t0 < ms && b < want) { await sleep(50); b = await waitersOf(pid); } return b; };
const blocker = async (sqls: [string, unknown[]][]) => { const c = await newClient(); await c.query("BEGIN"); for (const [s, p] of sqls) await c.query(s, p); return c; };
const mustWait = async (c: pg.Client, n: number) => { const w = await waitBlocked(await pidOf(c), n); if (w < n) throw new AssertFail(`ตัวขวางมีผู้รอ ${w} < ${n} (คำสั่งไม่ได้รอล็อกจริง)`); };
const release = async (c: pg.Client, how = "COMMIT") => { await c.query(how).catch(() => undefined); await c.end().catch(() => undefined); };

// ═══ ล้าง ═══
const tenantIds: string[] = [];
let tenantTables: string[] | null = null;
async function cleanupTenants(tids: string[]): Promise<void> {
  if (!tids.length) return;
  if (!tenantTables) tenantTables = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
  let pending = [...tenantTables];
  for (let pass = 0; pass < 14 && pending.length; pass++) {
    const next: string[] = [];
    for (const t of pending) {
      const c = await pool.connect();
      try { await c.query("BEGIN"); await c.query("SET LOCAL shark.ledger_purge = 'on'"); await c.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); await c.query("COMMIT"); }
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
  try {
    const au = (await q<{ id: string }>(`SELECT u.id FROM "AgentUser" u LEFT JOIN "AgentIdentity" i ON i.id = u."identityId" WHERE u."displayName" LIKE $1 OR i."displayName" LIKE $1`, [`${IDN_MARK}%`])).map((r) => r.id);
    if (au.length) { for (const t of ["AgentSession", "AgentLogin", "AgentLoginCode"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "agentUserId" = ANY($1::text[])`, [au]); } catch { /* */ } } await pool.query(`DELETE FROM "AgentUser" WHERE id = ANY($1::text[])`, [au]); }
    await pool.query(`DELETE FROM "AgentIdentity" WHERE "displayName" LIKE $1`, [`${IDN_MARK}%`]);
  } catch (e) { console.log(`  ⚠️ ลบตัวตนเอเจนซี่: ${errMsg(e)}`); }
}

// ═══ ไฟล์ src ═══
const walk = (d: string, out: string[] = []): string[] => { for (const n of readdirSync(d)) { const p = join(d, n); const s = statSync(p); if (s.isDirectory()) walk(p, out); else if (/\.(ts|tsx)$/.test(n)) out.push(p); } return out; };
const srcOf = (rel: string) => { try { return readFileSync(join(ROOT, rel), "utf8"); } catch { return ""; } };

// ═══ main ═══
const NOW = new Date("2027-04-01T03:00:00.000Z"); // 10:00 เวลาร้าน · รอบทั้งหมดอยู่ พ.ค. 2027 (เว้นกลุ่ม T)
const MIN = 60_000, HOUR = 3_600_000;
const plus = (ms: number, b = NOW) => new Date(b.getTime() + ms);
const ADULT = 100_000, CHILD = 80_000;
const pad = (n: number, w: number) => String(n).padStart(w, "0");
/** งบ SQL ของเส้นจองสินค้าร้านเอง — วัดจากโค้ดก่อนมีรอบนี้ (d2c85b0ef) · รอบ a2a ต้องเท่าเดิมทุกตัว */
const OWN_SQL = { holdPublic: 48, confirmPublic: 71, bookNow: 86, placeHold: 17 };
let exitCode = 1;
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupGlobal();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const TRI = await tryImport("@/lib/modules/trips"), PROD = await tryImport("@/lib/modules/trips/products"), CORE = await tryImport("@/lib/modules/trips/capacity-core");
  const SALE = await tryImport("@/lib/modules/trips/supplier-sale"), PUBB = await tryImport("@/lib/modules/trips/public-booking"), BOOKP = await tryImport("@/lib/platform/trips-book");
  const CLS = await tryImport("@/lib/modules/trips/close-screens"), LINKS = await tryImport("@/lib/modules/trips/agency-link"), APR = await tryImport("@/lib/modules/trips/agency-portal-read"), PDPA = await tryImport("@/lib/platform/pdpa");
  const AGI = await tryImport("@/lib/modules/agency"), AGSI = await tryImport("@/lib/modules/agency/agent-side"), DBI = await tryImport("@/lib/core/db"), SETI = await tryImport("@/lib/core/settings");
  const TR = TRI.mod;
  // ── ธง "สร้างแล้ว" ต่อชิ้น (เท็จ ⇒ 🚧 ไม่ใช่ FAIL) ──
  const F = {
    SALE: typeof SALE.mod?.supplierSaleGrant === "function",
    WIN: typeof CORE.mod?.supplierWindowOf === "function",
    PAY: typeof CORE.mod?.supplierPayUntilOf === "function",
    CHG: srcOf("src/lib/modules/trips/booking.ts").includes("SUPPLIER_CHANGE_NOT_READY"),
    CUT: /'supplier'/.test(srcOf("src/lib/modules/trips/public-booking.ts")),
    PDPA: srcOf("src/lib/platform/pdpa.ts").includes("responseTokenHash"),
    EDGE: srcOf("scripts/fitness.mts").includes('"trips→supplier"'),
  };
  console.log(`  ℹ️ สถานะ a2a: ${Object.entries(F).map(([k, v]) => `${k} ${v}`).join(" · ")}${F.SALE ? "" : ` (${SALE.err.slice(0, 80)})`}`);
  const on = (flag: () => boolean) => (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, flag);
  const sS = on(() => F.SALE), sW = on(() => F.WIN), sP = on(() => F.PAY), sC = on(() => F.CHG), sR = on(() => F.CUT && F.SALE), sD = on(() => F.PDPA), sE = on(() => F.EDGE && F.SALE);

  type Ctx = { tenantId: string; actorUserId: string };
  const call = async (f: unknown, name: string, ...a: unknown[]): Promise<Rec> => {
    if (typeof f !== "function") throw new NotBuilt(`ไม่มี ${name}`);
    try { return asRec(await (f as AnyFn)(...a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e), code: String(R(e).code ?? ""), details: R(e).details }; }
  };
  const tr = (n: string, ...a: unknown[]) => call(TR?.[n], `trips.${n}`, ...a);
  const okR = (r: Rec, what: string): Rec => { if (r.ok !== true) throw new AssertFail(`${what}: ได้ ${fmt(r)}`); return r; };
  const failR = (r: Rec, code: string | readonly string[], what: string, reason?: string): Rec => {
    const cs: readonly string[] = typeof code === "string" ? [code] : code;
    if (r.ok !== false || !cs.includes(String(r.code)) || (reason !== undefined && R(r.details).reason !== reason)) throw new AssertFail(`${what}: ได้ ${fmt(r)} ต้อง ${cs.join("|")}${reason ? ` ${reason}` : ""}`);
    return r;
  };
  /** ธงจริงของช่องทาง (ออกโดยเซิร์ฟเวอร์เท่านั้น) */
  const grant = (ch: "WEB" | "COUNTER"): unknown => { const f = SALE.mod?.supplierSaleGrant; if (typeof f !== "function") throw new NotBuilt("supplierSaleGrant"); return (f as AnyFn)(ch); };
  const W = () => ({ supplierSale: grant("WEB") }), C = () => ({ supplierSale: grant("COUNTER") });

  // ── ร้าน/หน่วย/ผู้ใช้ ──
  const tA = rid("tA"), tB = rid("tB"), uA = rid("uA"), uB = rid("uB");
  const slugA = `${SLUG}${STAMP}-a`;
  let setupErr = ""; const U: Record<string, string> = {};
  const mkUser = async (tag: string, t: string, role: string, unitAccess: string[], perms: Rec) => {
    const uid = rid(`u${tag}`);
    await insertRow(pool, "User", { id: uid, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ S1.2a2a ${tag}`, updatedAt: new Date() });
    await insertRow(pool, "Membership", { id: rid("mb"), userId: uid, tenantId: t, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    U[tag] = uid;
  };
  const setS = async (t: string, who: string, changes: Rec[]) => {
    const f = SETI.mod?.setSettings; if (typeof f !== "function") throw new Error(`settings ไม่มี setSettings (${SETI.err.slice(0, 60)})`);
    for (let i = 0; i < changes.length; i += 15) { const r = R(await (f as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U[who] }, { tenantId: t }, changes.slice(i, i + 15), { ackLegalWarn: true })); if (r.ok !== true) throw new Error(`setSettings: ${fmt(r)}`); }
  };
  const unitSet = (u: string, key: string, value: unknown): Rec => ({ key, scope: "UNIT", scopeId: u, value });
  const prodSet = (p: string, key: string, value: unknown): Rec => ({ key, scope: "PRODUCT", scopeId: p, value });
  const baseSettings = (u: string): Rec[] => [
    unitSet(u, "trips.sell.departureHorizonDays", 365), unitSet(u, "trips.tax.vatRegistered", { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 }), unitSet(u, "trips.pay.depositPct", 30),
    unitSet(u, "trips.pay.depositBase", "TRIP_ONLY"), unitSet(u, "trips.pay.balanceDueDaysBefore", 20), unitSet(u, "trips.pay.overdueAction", "AUTO_RELEASE"), unitSet(u, "trips.pay.overdueGraceHours", 0),
    unitSet(u, "trips.sell.holdMinutes", 15), unitSet(u, "trips.public.bookingEnabled", true), unitSet(u, "trips.sell.cutoff", { daysBefore: 0, atMin: 1439 }),
  ];
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow(pool, "Tenant", { id, name: `ทดสอบ S1.2a2a ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, updatedAt: new Date() }); tenantIds.push(id); }
    for (const [id, t, tag] of [[uA, tA, "a"], [uB, tB, "b"]] as const)
      await insertRow(pool, "BusinessUnit", { id, tenantId: t, type: "TRIPS", name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    await mkUser("oa", tA, "OWNER", ["*"], {}); await mkUser("ob", tB, "OWNER", ["*"], {});
    // พนักงานที่เห็นการจอง/ปิดทริป/รายงานลิงก์ แต่ไม่มีสิทธิ์ต้นทุน (trips.cost.view)
    await mkUser("st", tA, "STAFF", [uA], Object.fromEntries(["trips.booking.view", "trips.booking.create", "trips.booking.edit", "trips.booking.approve", "trips.booking.cancel", "trips.payment.record", "trips.payment.view", "trips.trip.close", "trips.departure.view", "trips.departure.status", "trips.refund.request", "trips.refund.approve", "trips.report.view", "agency.link.manage", "agency.account.view", "trips.product.view"].map((k) => [k, true])));
    await setS(tA, "oa", baseSettings(uA)); await setS(tB, "ob", baseSettings(uB));
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => { if (setupErr) throw new FixFail(`ตั้งร้านชั่วคราวไม่ได้: ${setupErr}`); };
  const cx = (tag: string): Ctx => ({ tenantId: tag === "ob" ? tB : tA, actorUserId: U[tag] ?? "" });

  // ── ฟิกซ์เจอร์ตรงฐาน ──
  const mkSup = async (o: { status?: string; contact?: Rec | null; channel?: string | null; t?: string } = {}): Promise<string> => fixt("ผู้ให้บริการ", async () => {
    const t = o.t ?? tA; const name = `อควาเรียมอันดามัน ${hex(2)}`;
    const pid = await insertRow(pool, "Party", { id: rid("pty"), tenantId: t, kind: "COMPANY", name, updatedAt: new Date() });
    return insertRow(pool, "TripSupplier", { id: rid("sup"), tenantId: t, name, partyId: pid, payeeType: "TH_JURISTIC", status: o.status ?? "ACTIVE", vatRegistered: true, sellerRole: "SHOP_PRINCIPAL", defaultChannel: o.channel ?? null, contact: o.contact === undefined ? JSON.stringify({ email: `ops-${hex(3)}@example.test` }) : o.contact === null ? null : JSON.stringify(o.contact), updatedAt: new Date() });
  });
  type Prod = { id: string; opt: string; adult: string; child: string; t: string; u: string; sup: string | null };
  const mkProd = async (o: { t?: string; u?: string; sup?: string | null; status?: string; type?: string; currency?: string } = {}): Promise<Prod> => fixt("สินค้าทัวร์", async () => {
    const t = o.t ?? tA, u = o.u ?? uA, id = rid("prd"), opt = rid("opt"), adult = rid("pt"), child = rid("pt"), sup = o.sup ?? null;
    await insertRow(pool, "TripProduct", { id, tenantId: t, unitId: u, slug: `s12-${hex(5)}`, productType: o.type ?? "TOUR", sourceKind: sup ? "SUPPLIER" : "OWN", supplierId: sup, status: o.status ?? "ACTIVE",
      title: JSON.stringify({ th: "สิมิลันเดย์ทริป", en: "Similan Day Trip" }), body: "{}", currency: o.currency ?? "THB", deepDive: false, crossBorder: false, publishedAt: new Date(), updatedAt: new Date() });
    await insertRow(pool, "TripOption", { id: opt, tenantId: t, unitId: u, productId: id, name: JSON.stringify({ th: "ครึ่งวัน", en: "Half day" }), durationMin: 240, nights: null, sortOrder: 1, active: true, updatedAt: new Date() });
    for (const [pid, code, so, th, en] of [[adult, "ADULT", 0, "ผู้ใหญ่", "Adult"], [child, "CHILD", 1, "เด็ก", "Child"]] as const)
      await insertRow(pool, "TripPaxType", { id: pid, tenantId: t, unitId: u, productId: id, code, label: JSON.stringify({ th, en }), countsCapacity: true, active: true, sortOrder: so, updatedAt: new Date() });
    for (const [pid, amt] of [[adult, ADULT], [child, CHILD]] as const)
      await insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: t, unitId: u, productId: id, optionId: null, paxTypeId: pid, cabinTypeId: null, seasonId: null, departureId: null, currency: o.currency ?? "THB", amountMinor: amt, weekdayMask: null, priority: 0, updatedAt: new Date() });
    return { id, opt, adult, child, t, u, sup };
  });
  const supProd = async (o: { status?: string; type?: string; currency?: string; supStatus?: string; contact?: Rec | null; channel?: string | null } = {}) => mkProd({ sup: await mkSup({ status: o.supStatus, ...(o.contact !== undefined ? { contact: o.contact } : {}), channel: o.channel }), status: o.status, type: o.type, currency: o.currency });
  const mkCost = async (p: Prod, o: { pax?: string | null; net?: number; costBp?: number }) => fixt("แถวต้นทุน", () => insertRow(pool, "TripSupplierCost", { id: rid("sc"), tenantId: p.t, unitId: p.u, supplierId: p.sup, productId: p.id, optionId: null, paxTypeId: o.pax ?? null, mode: o.net !== undefined ? "NET" : "PCT_OF_RETAIL", valueMinor: o.net ?? null, valueBp: o.net !== undefined ? null : (o.costBp ?? null), currency: "THB", travelFrom: null, travelTo: null, updatedAt: new Date() }));
  let dN = 0, hm = 0;
  const mkDep = async (p: Prod, o: { capacity?: number; startsAt?: Date } = {}): Promise<string> => fixt("รอบนับที่นั่ง", async () => {
    const date = `2027-05-${pad(5 + (dN++ % 24), 2)}`; const startsAt = o.startsAt ?? new Date(new Date(`${date}T01:00:00Z`).getTime() + (hm++ % 300) * MIN); const id = rid("dep");
    await insertRow(pool, "TripDeparture", { id, tenantId: p.t, unitId: p.u, productId: p.id, optionId: p.opt, localDate: plus(7 * HOUR, startsAt).toISOString().slice(0, 10), startsAt, endsAt: plus(4 * HOUR, startsAt), status: "OPEN", capacity: o.capacity ?? 20, sold: 0, held: 0, reserved: 0, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    return id;
  });
  const flip = async (c: pg.Pool | pg.ClientBase, productId: string, sup: string | null) => { await c.query(`UPDATE "TripProduct" SET "sourceKind" = $2, "supplierId" = $3 WHERE id = $1`, [productId, sup ? "SUPPLIER" : "OWN", sup]); };
  const depCounters = async (id: string) => { const d = (await q<Rec>(`SELECT sold, held FROM "TripDeparture" WHERE id = $1`, [id]))[0] ?? {}; return [num(d.sold), num(d.held)]; };
  const nT = async (table: string, t = tA) => n1(`SELECT count(*)::int AS n FROM "${table}" WHERE "tenantId" = $1`, [t]);
  const bkRow = async (id: unknown) => (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [String(id)]))[0] ?? {};
  const reqsOf = async (bookingId: unknown) => q<Rec>(`SELECT * FROM "TripSupplierRequest" WHERE "bookingId" = $1`, [String(bookingId)]);
  const holdOf = async (bookingId: unknown) => (await q<Rec>(`SELECT * FROM "TripHold" WHERE "bookingId" = $1`, [String(bookingId)]))[0] ?? {};
  const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : String(d));

  // ── ทางขายจริง ──
  const SC = (o: { tenant?: string; unit?: string; ch?: string; actor?: Rec; now?: Date } = {}): Rec => ({ tenantId: o.tenant ?? tA, unitId: o.unit ?? uA, channel: o.ch ?? "COUNTER", actor: o.actor ?? { kind: "STAFF", userId: U.oa ?? "x" }, now: o.now ?? NOW, locale: "th" });
  const PUB = (now = NOW, ch = "WEB"): Rec => SC({ ch, now, actor: { kind: "PUBLIC", clientKey: `ck${hex()}` } });
  type L = { p: Prod; dep: string; a?: number; c?: number; extra?: Rec };
  const line = (x: L): Rec => ({ productKind: "TRIP", unitId: x.p.u, productId: x.p.id, slotId: x.dep, optionId: x.p.opt, pax: [...((x.a ?? 2) ? [{ paxTypeId: x.p.adult, qty: x.a ?? 2 }] : []), ...(x.c ? [{ paxTypeId: x.p.child, qty: x.c }] : [])], extras: [], ...(x.extra ?? {}) });
  let bkN = 0;
  const booker = () => { bkN++; return { name: `ลูกค้าทดสอบ S12 ${bkN}`, phone: `08${String(20_000_000 + bkN * 7_919 + Number.parseInt(hex(2), 16)).slice(-8)}`, email: `cust${bkN}@example.test` }; };
  const qv = async (ctx: Rec, lines: Rec[], o: Rec = {}) => R(okR(await tr("quoteTrips", ctx, { lines, ...o }, {}), "quoteTrips").value);
  type Held = { ctx: Rec; ls: Rec[]; q0: Rec; token: string | null; r: Rec; at: Rec };
  const holdT = async (ctx: Rec, ls: Rec[], opts: unknown = {}, o: { input?: Rec; at?: Rec } = {}): Promise<Held> => {
    const at = o.at ?? {}; const q0 = await qv(ctx, ls, at); const token = R(ctx.actor).kind === "PUBLIC" ? `bt${hex(16)}` : null;
    return { ctx, ls, q0, token, at, r: await tr("holdTrips", ctx, { quote: { lines: ls, ...at }, quoteId: q0.quoteId, quoteExpiresAt: q0.expiresAt, idempotencyKey: `h${hex(6)}`, ...(token ? { basketToken: token } : {}), ...(o.input ?? {}) }, opts) };
  };
  const confirmBody = (h: Held, o: { key?: string; booker?: Rec; input?: Rec } = {}): Rec => ({ basketId: R(h.r.value).basketId, holdIds: R(h.r.value).holdIds, ...(h.token ? { basketToken: h.token } : {}), idempotencyKey: o.key ?? `c${hex(6)}`, quoteId: h.q0.quoteId, quote: { lines: h.ls, ...h.at }, booker: o.booker ?? booker(), pay: { method: "PAY_NOW" }, ...(o.input ?? {}) });
  const confirmT = (h: Held, opts: unknown = {}, o: { key?: string; booker?: Rec; now?: Date; input?: Rec } = {}) => tr("confirmTrips", o.now ? { ...h.ctx, now: o.now } : h.ctx, confirmBody(h, o), opts);
  const bookNow = async (ctx: Rec, ls: Rec[], pay: "PAY_LATER" | "PAY_NOW", opts: unknown = {}, o: { key?: string; input?: Rec; q0?: Rec } = {}) => {
    const v = o.q0 ?? (await qv(ctx, ls)); return tr("bookTripsNow", ctx, { quote: { lines: ls }, quoteId: v.quoteId, quoteExpiresAt: v.expiresAt, idempotencyKey: o.key ?? `n${hex(6)}`, booker: booker(), pay: { method: pay }, ...(o.input ?? {}) }, opts);
  };
  const ref0 = (r: Rec, what: string) => asArr(okR(r, what).value)[0] ?? {};
  /** คำขอจากลูกค้าเว็บครบเส้น (ถือ → ยืนยัน) */
  const webRequest = async (x: L, o: { now?: Date; booker?: Rec } = {}) => { const h = await holdT(PUB(o.now), [line(x)], W()); okR(h.r, "holdTrips (WEB + ธง)"); const r = ref0(await confirmT(h, W(), { booker: o.booker }), "confirmTrips (WEB + ธง)"); return { h, ref: r, id: String(r.bookingId) }; };
  type Cnt = [number, number, number, number];
  const counts = async (): Promise<Cnt> => [await nT("TripHold"), await nT("TripBooking"), await nT("TripSupplierRequest"), await nT("SellBasket")];
  const noWrite = async (dep: string, n0: Cnt, what: string) => eq([await depCounters(dep), await counts()], [[0, 0], n0], `${what}: มีการเขียน`);
  const sweep = (now: Date) => tr("runExpireHolds", now, { tenantIds: [tA] });

  // ── เอเจนซี่ (แบบ qc-trips-s1.1a1) ──
  const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
  let AGT: { acc: string; userId: string; link: string } | null = null; let agErr = "";
  const agentFx = async (): Promise<{ acc: string; userId: string; link: string }> => {
    if (AGT) return AGT; if (agErr) throw new FixFail(agErr);
    try {
      const ag = (n: string) => { const f = AGI.mod?.[n]; if (typeof f !== "function") throw new Error(`agency ไม่มี ${n} (${AGI.err.slice(0, 60)})`); return f as AnyFn; };
      const rt = R(await ag("ensureAgentTiers")({ tenantId: tA, actorUserId: U.oa })); if (rt.ok !== true) throw new Error(`ensureAgentTiers ${fmt(rt)}`);
      const tier = String(asArr(rt.tiers).find((x) => x.code === "B")?.id ?? "");
      const idn = rid("idn");
      await insertRow(pool, "AgentIdentity", { id: idn, displayName: `${IDN_MARK} ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE", updatedAt: new Date() });
      const acc = rid("acc");
      await insertRow(pool, "AgentAccount", { id: acc, tenantId: tA, identityId: idn, kind: "AGENT", code: `QS${hex(2)}`.toUpperCase(), status: "ACTIVE", tierId: tier || null, partyId: rid("party"), unitIds: [uA], legalName: `${IDN_MARK} บจก.`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false, approvedAt: new Date(), updatedAt: new Date() });
      await insertRow(pool, "AgentBalance", { agentAccountId: acc, tenantId: tA, updatedAt: new Date() });
      await setS(tA, "oa", [{ key: "agency.money.paymentMethod", scope: "AGENT", scopeId: acc, value: "CREDIT" }, { key: "agency.money.creditLimit", scope: "AGENT", scopeId: acc, value: 2_000_000_000 }, { key: "agency.money.overLimitAction", scope: "AGENT", scopeId: acc, value: "BLOCK_NEW" }]);
      const userId = rid("agu");
      await insertRow(pool, "AgentUser", { id: userId, identityId: idn, displayName: `${IDN_MARK} own`, role: "OWNER", status: "ACTIVE", updatedAt: new Date() });
      await insertRow(pool, "AgentLogin", { id: rid("lg"), agentUserId: userId, kind: "EMAIL", providerId: "email", subject: `${EMAIL_PREFIX}ag-${STAMP}@example.test`, verifiedAt: new Date() });
      await insertRow(pool, "AgentAccountMember", { id: rid("mem"), tenantId: tA, agentAccountId: acc, agentUserId: userId, role: "OWNER", active: true, addedByAgentUserId: userId, updatedAt: new Date() });
      const link = rid("lnk");
      await insertRow(pool, "AgentLink", { id: link, tenantId: tA, agentAccountId: acc, code: Array.from(randomBytes(22)).map((b) => AL[b % AL.length]).join(""), salesUserId: userId, productKind: null, productId: null, unitId: uA, showBrand: true, discountBp: null, active: true, expiresAt: null, revokedAt: null, version: 0, updatedAt: new Date() });
      await ag("installAgencyPricingPort")();
      AGT = { acc, userId, link }; return AGT;
    } catch (e) { agErr = `ฟิกซ์เจอร์เอเจนซี่: ${errMsg(e)}`; throw new FixFail(agErr); }
  };
  const agFn = (n: string) => AGSI.mod?.[n];
  const agHold = async (dep: string, qty = 2, opts: Rec = {}) => { const a = await agentFx(); return call(agFn("placeAgentHold"), "placeAgentHold", { agentUserId: a.userId }, { departureId: dep, qty, idempotencyKey: `ah${hex(6)}` }, { now: NOW, ...opts }); };
  const rawAgentHold = async (p: Prod, dep: string, qty: number): Promise<string> => fixt("hold เอเจนซี่ตรงฐาน", async () => {
    const a = await agentFx(); const id = rid("h");
    await insertRow(pool, "TripHold", { id, tenantId: p.t, unitId: p.u, departureId: dep, bookingId: null, channel: "AGENT_PORTAL", agentAccountId: a.acc, allotmentId: null, qtyPublic: qty, qtyAllot: 0, unitIds: [], purpose: "AGENT_HOLD", capKeyHash: hex(32), requestHash: hex(32), idempotencyKey: `ag:${a.acc}:qc${hex(6)}`, status: "ACTIVE", expiresAt: plus(3 * HOUR), updatedAt: new Date() });
    await pool.query(`UPDATE "TripDeparture" SET held = held + $2 WHERE id = $1`, [dep, qty]); return id;
  });
  const agConfirm = async (p: Prod, holdId: string, qty: number): Promise<Rec> => {
    const a = await agentFx(); const once = (remit: number) => call(agFn("confirmAgentBooking"), "confirmAgentBooking", { agentUserId: a.userId }, { holdId, pax: [{ paxTypeId: p.adult, qty }], booker: { name: "Jonas Weber", phone: "+66812345678" }, agentRef: `PTD-${hex(2)}`, expectedRemitSatang: remit, idempotencyKey: `cf${hex(6)}` }, { now: NOW });
    const com = Math.round(0.15 * qty * ADULT); const r0 = await once(qty * ADULT - com + Math.round(0.03 * com)); if (r0.ok === true || String(r0.code) !== "PRICE_CHANGED") return r0;
    const remit = num(R(r0.details).remitSatang); return Number.isFinite(remit) ? once(remit) : once(qty * ADULT - com);
  };

  // ── ก้อนทุนที่ฉีดตรงฐาน (ทดสอบตัวอ่านก่อนมีตัวเขียน) + ตัวสแกนลึก ──
  const LEAK = { n: 7_654_321, s: `LEAK-${hex(6)}` };
  const inject = async (bookingId: string) => {
    const s = R((await bkRow(bookingId)).policySnapshot); const lines = asArr(s.lines).map((l) => (l.kind === "SEAT" ? { ...l, costSatang: LEAK.n } : l));
    const seat = asArr(s.lines).filter((l) => l.kind === "SEAT");
    const supplier = { v: 1, supplierId: LEAK.s, payeeType: "TH_JURISTIC", sellerRole: "SHOP_PRINCIPAL", vatRegistered: true, costsKey: LEAK.s, costStatus: "COMPLETE", unknown: [], costs: seat.map((l) => ({ itemRef: l.itemRef, qty: l.qty, rowId: LEAK.s, mode: "NET", valueMinor: LEAK.n, pctToShopBp: null, baseRetailUnitMinor: LEAK.n, costUnitMinor: LEAK.n, currency: "THB", travelDate: "2027-05-05", costsKey: LEAK.s })) };
    await pool.query(`UPDATE "TripBooking" SET "policySnapshot" = $2::jsonb WHERE id = $1`, [bookingId, JSON.stringify({ ...s, lines, supplier })]); return bookingId;
  };
  const BAD_KEY = /^(supplier|costSatang|costsKey|costUnitMinor|costStatus|pctToShopBp|baseRetailUnitMinor)$/;
  /** หาคีย์ทุน/ค่าหลอกในผลทั้งก้อน (รวมข้อความ JSON/CSV) ⇒ เส้นทางที่รั่ว */
  const leaks = (v: unknown, extra: readonly string[] = []): string[] => {
    const out: string[] = []; const seen = new Set<object>(); const marks = [LEAK.s, String(LEAK.n), ...extra];
    const go = (x: unknown, path: string): void => {
      if (out.length > 8) return;
      if (typeof x === "string" || typeof x === "number" || typeof x === "bigint") { const s = String(x); if (marks.some((m) => s.includes(m))) out.push(`${path}=${s.slice(0, 40)}`); return; }
      if (x === null || typeof x !== "object" || seen.has(x)) return; seen.add(x);
      if (x instanceof Date) return;
      for (const [k, y] of x instanceof Map ? [...x.entries()].map(([a, b]) => [String(a), b] as const) : Object.entries(x)) { if (BAD_KEY.test(k)) out.push(`${path}.${k}`); go(y, `${path}.${k}`); }
    };
    go(v, "$"); return out;
  };
  const clean = (r: Rec, what: string, extra: readonly string[] = []) => { if (r.ok !== true) throw new AssertFail(`${what}: เรียกไม่สำเร็จ (สแกนไม่ได้ผล) ${fmt(r)}`); eq(leaks(r, extra), [], `${what}: ทุนรั่ว`); };

  // ═══════════════ PC ═══════════════
  section("PC", "ตัวควบคุม (เขียวตั้งแต่รอบ 0)");
  await st("PC-1", "ฐานมี migration a1 (TripSupplierRequest 32 คอลัมน์) · โมดูลที่ข้อสอบใช้โหลดได้ · ร้านชั่วคราวตั้งได้", async () => {
    needSetup(); eq((await cols("TripSupplierRequest")).length, 32, "คอลัมน์"); ok(TR && PROD.mod && CORE.mod && PUBB.mod && BOOKP.mod && CLS.mod && LINKS.mod && APR.mod && PDPA.mod && AGI.mod && AGSI.mod && DBI.mod && SETI.mod, [TRI, PROD, CORE, PUBB, BOOKP, CLS, LINKS, APR, PDPA, AGI, AGSI, DBI, SETI].map((x) => x.err).join(" ").slice(0, 300));
  });
  await st("PC-2", "ทางขายสินค้าร้านเองใช้ได้: เว็บ ถือ→ยืนยัน ⇒ HOLD · หน้าร้าน PAY_LATER ⇒ CONFIRMED · ไม่มีแถวคำขอ", async () => {
    needSetup(); const p = await mkProd(); const d = await mkDep(p); const h = await holdT(PUB(), [line({ p, dep: d })]); okR(h.r, "hold"); const a = ref0(await confirmT(h), "confirm"); const b = ref0(await bookNow(SC(), [line({ p, dep: d })], "PAY_LATER"), "bookNow");
    eq([a.status, b.status], ["HOLD", "CONFIRMED"], "สถานะ"); eq(await nT("TripSupplierRequest"), 0, "คำขอ");
  });
  await st("PC-3", "ตัวสแกนลึกจับได้จริง: แถวดิบที่ฉีดก้อนทุน ⇒ พบ · ข้อความ JSON/CSV ที่มีค่าหลอก ⇒ พบ · แถวร้านเอง ⇒ ไม่พบ", async () => {
    needSetup(); const p = await mkProd(); const id = String(ref0(await bookNow(SC(), [line({ p, dep: await mkDep(p) })], "PAY_LATER"), "จอง").bookingId); eq(leaks(await bkRow(id)), [], "ก่อนฉีด");
    await inject(id); const f = leaks(await bkRow(id)); ok(f.some((x) => x.endsWith(".supplier")) && f.some((x) => x.endsWith(".costSatang")), `สแกนไม่เจอ ${fmt(f)}`); ok(leaks({ csv: `a,${LEAK.n}` }).length === 1, "ข้อความ");
  });
  await st("PC-4", "ตัวนับ SQL เห็นคำสั่งของแอป (ถือที่ 1 ครั้ง > 5 คำสั่ง) · ไม่นับเมื่อปิด", async () => {
    needSetup(); const p = await mkProd(); const d = await mkDep(p); const n = await countSql(async () => { okR((await holdT(PUB(), [line({ p, dep: d })])).r, "hold"); }); ok(n > 5, `นับได้ ${n}`); const before = sqlN; await q("SELECT 1"); okR((await holdT(PUB(), [line({ p, dep: d })])).r, "hold"); eq(sqlN, before, "ปิดแล้วยังนับ");
  });
  groupLine("PC");

  // ═══════════════ W เวลา (บริสุทธิ์) ═══════════════
  section("W", "supplierWindowOf · supplierPayUntilOf (capacity-core · บริสุทธิ์)");
  const win = (o: Rec): unknown => { const f = CORE.mod?.supplierWindowOf; if (typeof f !== "function") throw new NotBuilt("supplierWindowOf"); const r = (f as AnyFn)({ public: true, now: NOW, startsAt: plus(240 * HOUR), respondHours: 24, decisionHours: 12, autoCancel: false, ...o }); return r === null ? null : [(num((R(r).respondBy as Date).getTime()) - NOW.getTime()) / MIN, (num((R(r).holdUntil as Date).getTime()) - NOW.getTime()) / MIN]; };
  await sW("W-1", "ปกติ (ออกอีก 10 วัน · 24+12 ชม.): ตอบได้ถึง +24 ชม. · ที่ถือถึง +36 ชม. · ยกเลิกเองเมื่อหมดเวลา ⇒ ที่ถือ = เวลาตอบ", () => { eq(win({}), [1440, 2160], "ปกติ"); eq(win({ autoCancel: true }), [1440, 1440], "autoCancel"); });
  await sW("W-2", "ลูกค้าเว็บ: หนีบที่ 60 นาทีก่อนออก — ออกอีก 30 ชม. ⇒ [24 · 29] ชม. · ออกอีก 10 ชม. ⇒ [9 · 9] ชม.", () => { eq(win({ startsAt: plus(30 * HOUR) }), [1440, 1740], "30 ชม."); eq(win({ startsAt: plus(10 * HOUR) }), [540, 540], "10 ชม."); });
  await sW("W-3", "ลูกค้าเว็บ: เหลือ 120 นาทีพอดี ⇒ รับ (ตอบได้ถึง +60 นาที) · น้อยกว่าแม้ 1 มิลลิวินาที ⇒ null", () => { eq(win({ startsAt: plus(120 * MIN) }), [60, 60], "120"); eq(win({ startsAt: plus(120 * MIN - 1) }), null, "119.99"); });
  await sW("W-4", "พนักงาน: ไม่มีขั้นต่ำ 120 นาที หนีบที่เวลาออกพอดี · รอบเริ่มแล้ว/พอดีเวลา ⇒ null", () => { eq(win({ public: false, startsAt: plus(30 * MIN) }), [30, 30], "30 นาที"); eq(win({ public: false, startsAt: NOW }), null, "ออกแล้ว"); eq(win({ public: false, startsAt: plus(30 * HOUR) }), [1440, 1800], "30 ชม."); });
  await sW("W-5", "ค่าตั้งเสีย (0 · ลบ · เศษ · NaN) หรือเวลาเสีย ⇒ null ไม่ใช่เวลาผิด", () => { for (const o of [{ respondHours: 0 }, { respondHours: -1 }, { decisionHours: 1.5 }, { respondHours: Number.NaN }, { startsAt: new Date(Number.NaN) }]) eq(win(o), null, fmt(o)); });
  await sP("W-6", "เวลาจ่าย = min(ตอนยืนยัน + payHours, เวลาออก) · ออกแล้ว/ค่าเสีย ⇒ null", () => {
    const f = CORE.mod?.supplierPayUntilOf; if (typeof f !== "function") throw new NotBuilt("supplierPayUntilOf"); const pay = (h: number, s: number) => { const r = (f as AnyFn)({ now: NOW, startsAt: plus(s * HOUR), payHours: h }); return r === null ? null : ((r as Date).getTime() - NOW.getTime()) / HOUR; };
    eq([pay(24, 100), pay(24, 5), pay(24, 0), pay(0, 100)], [24, 5, null, null], "ค่า");
  });
  groupLine("W");

  // ═══════════════ G ด่าน/ธง ═══════════════
  section("G", "ธงขายต่อช่องทาง · ทุกช่องที่ไม่มีธงจริงยังปิด");
  await st("G-1", "ไม่มีธง: หน้าร้าน (ถือ · จองทันที 2 วิธีจ่าย · placeHold) ⇒ SLOT_CLOSED SUPPLIER_NOT_WIRED · เว็บ ⇒ NOT_FOUND ไม่มี details · ไม่เขียนอะไร", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const ls = [line({ p, dep: d })]; const n0 = await counts();
    failR((await holdT(SC(), ls)).r, "SLOT_CLOSED", "hold หน้าร้าน", "SUPPLIER_NOT_WIRED"); for (const m of ["PAY_LATER", "PAY_NOW"] as const) failR(await bookNow(SC(), ls, m), "SLOT_CLOSED", m, "SUPPLIER_NOT_WIRED");
    failR(await tr("placeHold", SC(), { departureId: d, qty: 1, idempotencyKey: `ph${hex(6)}` }), "SLOT_CLOSED", "placeHold"); const w = failR((await holdT(PUB(), ls)).r, "NOT_FOUND", "เว็บ"); eq(w.details, undefined, "details เว็บ"); await noWrite(d, n0, "ไม่มีธง");
  });
  const FORGED: [string, unknown][] = [["true", true], ["\"true\"", "true"], ["1", 1], ["{}", {}], ["รูปธง (kind/channel)", { kind: "trips.supplierSale.v1", channel: "WEB" }], ["ชื่อช่อง", "WEB"], ["COUNTER", { channel: "COUNTER" }]];
  await st("G-2", "ธงปลอมใน opts (true · สตริง · ก้อนหน้าตาเหมือน) ทั้งเว็บและหน้าร้าน ⇒ ปิดรูปเดิมทุกตัว · ไม่เขียนอะไร", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const ls = [line({ p, dep: d })]; const n0 = await counts();
    for (const [n, f] of FORGED) { failR((await holdT(PUB(), ls, { supplierSale: f })).r, "NOT_FOUND", `เว็บ ${n}`); failR((await holdT(SC(), ls, { supplierSale: f })).r, "SLOT_CLOSED", `หน้าร้าน ${n}`); failR(await bookNow(SC(), ls, "PAY_LATER", { supplierSale: f }), "SLOT_CLOSED", `จองทันที ${n}`); }
    await noWrite(d, n0, "ธงปลอม");
  });
  await st("G-3", "ธงในคำขอ (อินพุต · ในใบเสนอ · ในบรรทัด) ⇒ VALIDATION · ธงใน ctx ⇒ ไม่มีผล (ปิดรูปเดิม)", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const ls = [line({ p, dep: d })]; const n0 = await counts();
    failR((await holdT(PUB(), ls, {}, { input: { supplierSale: true } })).r, "VALIDATION", "hold"); failR(await bookNow(SC(), ls, "PAY_LATER", {}, { input: { supplierSale: true } }), "VALIDATION", "bookNow"); const q0 = await qv(SC(), ls);
    failR(await bookNow(SC(), [{ ...ls[0], supplierSale: true }], "PAY_LATER", {}, { q0 }), "VALIDATION", "บรรทัด"); const c = await bookNow({ ...SC(), supplierSale: true }, ls, "PAY_LATER", {}, { q0 }); ok(c.ok === false, `ctx ${fmt(c)}`); await noWrite(d, n0, "ธงในคำขอ");
  });
  await sS("G-4", "สำเนาธงจริง (JSON · structuredClone · spread) ⇒ ไม่ใช่ธง — ปิดรูปเดิม · ธงแช่แข็ง ไม่มีชื่อช่องให้แก้", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const ls = [line({ p, dep: d })]; const n0 = await counts(); const g = grant("WEB") as object;
    for (const [n, f] of [["JSON", JSON.parse(JSON.stringify(g))], ["clone", structuredClone(g)], ["spread", { ...g }]] as const) failR((await holdT(PUB(), ls, { supplierSale: f })).r, "NOT_FOUND", n);
    ok(Object.isFrozen(g), "ธงแก้ได้"); await noWrite(d, n0, "สำเนาธง");
  });
  await sS("G-5", "ธงผูกช่องทาง + ผู้กระทำ: ธง WEB ใช้ได้เฉพาะลูกค้าบน WEB · ธง COUNTER เฉพาะพนักงานบน COUNTER · LIFF/EMBED/CHAT_AI/IMPORT/AGENT_* ⇒ ปิด · ออกธงให้ช่องอื่นไม่ได้", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const ls = [line({ p, dep: d })]; const n0 = await counts();
    for (const ch of ["LIFF", "EMBED", "CHAT_AI"]) { failR((await holdT(PUB(NOW, ch), ls, W())).r, "NOT_FOUND", `ลูกค้า ${ch}`); }
    failR((await holdT(PUB(), ls, C())).r, "NOT_FOUND", "เว็บ + ธง COUNTER"); failR((await holdT(SC(), ls, W())).r, "SLOT_CLOSED", "หน้าร้าน + ธง WEB"); failR(await bookNow(SC(), ls, "PAY_LATER", W()), "SLOT_CLOSED", "จองทันที + ธง WEB");
    for (const ch of ["IMPORT", "WEB"]) { const r = await bookNow(SC({ ch }), ls, "PAY_LATER", C()); ok(r.ok === false, `พนักงาน ${ch}: ${fmt(r)}`); }
    for (const ch of ["IMPORT", "LIFF", "EMBED", "CHAT_AI", "AGENT_PORTAL", "AGENT_LINK", "AGENT_API", "", undefined]) { let g: unknown = null; try { g = (SALE.mod?.supplierSaleGrant as AnyFn)(ch); } catch { /* ปฏิเสธ = ถูก */ } if (g) for (const ctx of [PUB(), SC(), PUB(NOW, String(ch))]) { const r = (await holdT(ctx, ls, { supplierSale: g })).r; ok(r.ok === false, `ธงช่อง ${String(ch)} ใช้ได้`); } }
    await noWrite(d, n0, "ช่องอื่น");
  });
  await sS("G-6", "ถือด้วยธงแล้วยืนยันโดยไม่มีธง ⇒ ปิด (NOT_FOUND เว็บ · SLOT_CLOSED หน้าร้าน) ไม่มีการจอง/คำขอ — ธงต้องมีทั้งสองขั้น", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const a = await holdT(PUB(), [line({ p, dep: d })], W()); okR(a.r, "ถือ"); const b = await holdT(SC(), [line({ p, dep: d })], C()); okR(b.r, "ถือหน้าร้าน"); const n0 = await counts();
    failR(await confirmT(a, {}), "NOT_FOUND", "เว็บ"); failR(await confirmT(b, {}), "SLOT_CLOSED", "หน้าร้าน"); failR(await confirmT(a, { supplierSale: true }), "NOT_FOUND", "เว็บธงปลอม"); eq(await counts(), n0, "มีการเขียน"); okR(await confirmT(a, W()), "ยืนยันด้วยธงหลังพลาด");
  });
  await sS("G-7", "ทางที่ยังกันแม้ถือธงอยู่: ถือหลายวันหน้าร้าน (SHOP_CONFIRM) · ลิงก์เอเจนซี่ (attribution) · tripSellable.hold/reserveInTx ธงปลอม · รายการรอ · ย้ายที่ ⇒ ปฏิเสธ ไม่เขียน", async () => {
    needSetup(); const a = await agentFx(); const p = await supProd(); const d = await mkDep(p); const ls = [line({ p, dep: d })]; const n0 = await counts(); const no = (r: Rec, w: string) => { ok(r.ok === false || (r.ok === "THROW" && r.code !== ""), `${w}: ${fmt(r)}`); };
    no((await holdT(SC(), ls, C(), { input: { holdPurpose: "SHOP_CONFIRM" } })).r, "ถือหลายวัน"); no((await holdT(PUB(), ls, W(), { at: { attribution: { linkId: a.link } } })).r, "ลิงก์เอเจนซี่");
    const q0 = await qv(PUB(), ls); const sell = R(TR?.tripSellable); no(await call(sell.hold, "tripSellable.hold", PUB(), { quote: { lines: ls }, quoteId: q0.quoteId, quoteExpiresAt: q0.expiresAt, idempotencyKey: `h${hex(6)}`, basketToken: `bt${hex(16)}` }, W()), "tripSellable.hold");
    const pol = okR(await tr("loadCapacityPolicies", SC(), { departureIds: [d] }), "policies").value; const db = (DBI.mod?.tenantDb as AnyFn)({ tenantId: tA, unitId: uA }) as { $transaction: AnyFn };
    for (const f of [true, { kind: "trips.supplierSale.v1", channel: "COUNTER" }]) no(await call(async () => db.$transaction(async (tx: unknown) => (TR?.reserveInTx as AnyFn)(tx, SC(), [{ layer: "1a", table: "TripDeparture", id: d, sortKey: d }], { op: "HOLD", qtyPublic: 1, qtyAllot: 0, policies: pol, supplierSale: f })), "reserveInTx"), "reserveInTx ธงปลอม");
    no(await tr("placeHold", SC(), { departureId: d, qty: 1, idempotencyKey: `ph${hex(6)}` }, C()), "placeHold"); no(await tr("joinWaitlist", SC(), { departureId: d, qty: 1, partyId: "x", idempotencyKey: `jw${hex(6)}` }), "รายการรอ"); await noWrite(d, n0, "ทางที่ยังกัน");
  });
  await st("G-8", "เอเจนซี่ (พอร์ทัล/API ใช้แกนเดียวกัน): placeAgentHold · confirmAgentBooking บนสินค้าผู้ให้บริการ ⇒ ok:false · ไม่มีการจอง (ส่งธงปลอมใน opts ก็ไม่มีผล)", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); await agentFx(); const nb = await nT("TripBooking"); failR(await agHold(d, 2, { supplierSale: true }), ["NOT_FOUND", "SLOT_CLOSED"], "placeAgentHold"); eq(await depCounters(d), [0, 0], "ตัวนับ");
    const h = await rawAgentHold(p, await mkDep(p), 2); const r = await agConfirm(p, h, 2); ok(r.ok === false && r.code !== "PRICE_CHANGED", `ยืนยัน ${fmt(r)}`); eq(await nT("TripBooking"), nb, "มีการจอง");
  });
  await sS("G-9", "ธงเปิดเฉพาะเดย์ทริปสกุลบาท: ATTRACTION · LIVEABOARD บาท/USD ⇒ ปฏิเสธ ไม่เขียน (Q9 · ฐานบังคับทัวร์เป็นบาทอยู่แล้ว)", async () => {
    needSetup(); for (const o of [{ type: "ATTRACTION" }, { type: "LIVEABOARD" }, { type: "LIVEABOARD", currency: "USD" }]) { const p = await supProd(o); const d = await mkDep(p); const n0 = await counts(); const ls = [line({ p, dep: d })]; const q0 = await tr("quoteTrips", SC(), { lines: ls }, {}); const v = q0.ok === true ? R(q0.value) : { quoteId: hex(32), expiresAt: plus(HOUR).toISOString() }; const r = await bookNow(SC(), ls, "PAY_LATER", C(), { q0: v }); ok(r.ok === false, `${fmt(o)}: ${fmt(r)}`); await noWrite(d, n0, fmt(o)); }
  });
  await sS("G-10", "ผู้ให้บริการถูกเก็บ ⇒ คำขอใหม่ถูกปฏิเสธ: พนักงาน SLOT_CLOSED SUPPLIER_ARCHIVED · เว็บยืนยัน NOT_FOUND ไม่มีเหตุ · ไม่มีการจอง", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const h = await holdT(PUB(), [line({ p, dep: d })], W()); okR(h.r, "ถือ"); await pool.query(`UPDATE "TripSupplier" SET status = 'ARCHIVED' WHERE id = $1`, [p.sup]); const nb = await nT("TripBooking");
    failR(await bookNow(SC(), [line({ p, dep: d })], "PAY_LATER", C()), "SLOT_CLOSED", "พนักงาน", "SUPPLIER_ARCHIVED"); const w = failR(await confirmT(h, W()), "NOT_FOUND", "เว็บ"); eq(w.details, undefined, "details เว็บ"); eq([await nT("TripBooking"), await nT("TripSupplierRequest")], [nb, await nT("TripSupplierRequest")], "การจอง");
  });
  groupLine("G");

  // ═══════════════ B สร้าง ═══════════════
  section("B", "สร้างการจอง PENDING + คำขอ + ที่ถือ ในธุรกรรมเดียว");
  await sS("B-1", "เว็บ: ยืนยัน ⇒ PENDING · ยอดรับ 0 · คำขอ 1 แถว DRAFT (version 0 · round 1 · ตอบ +24 ชม. · payHours 24) · ที่ถือ SUPPLIER_REQUEST ถึง +36 ชม. · held 3 sold 0", async () => {
    needSetup(); const p = await supProd(); await mkCost(p, { net: 60_000 }); const d = await mkDep(p); const x = await webRequest({ p, dep: d, a: 2, c: 1 }); const b = await bkRow(x.id), rq = await reqsOf(x.id), h = await holdOf(x.id);
    eq([x.ref.status, b.status, b.channel, b.payMethod, num(b.paidSatang), num(b.version)], ["PENDING", "PENDING", "WEB", "PAY_NOW", 0, 0], "การจอง"); eq(rq.length, 1, "จำนวนคำขอ"); const r = rq[0] ?? {};
    eq([r.tenantId, r.unitId, r.supplierId, r.status, num(r.version), num(r.round), num(r.payHours), iso(r.respondBy), r.idempotencyKey], [tA, uA, p.sup, "DRAFT", 0, 1, 24, plus(24 * HOUR).toISOString(), `sr:${x.id}`], "คำขอ");
    eq([h.purpose, h.status, iso(h.expiresAt), num(h.qtyPublic)], ["SUPPLIER_REQUEST", "ACTIVE", plus(36 * HOUR).toISOString(), 3], "ที่ถือ"); eq(await depCounters(d), [0, 3], "ตัวนับ"); eq((await q(`SELECT status FROM "SellBasket" WHERE id = $1`, [b.basketId]))[0]?.status, "CHECKED_OUT", "ตะกร้า");
    ok(/^[0-9a-f]{64}$/.test(String(r.responseTokenHash)), "แฮช token");
  });
  await sS("B-2", "พนักงาน (PAY_NOW และ PAY_LATER) ⇒ PENDING เสมอ ไม่ข้ามผู้ให้บริการ · payMethod เก็บตามที่เลือก · คำขอ 1 แถว · ไม่ขาย (sold 0)", async () => {
    needSetup(); const p = await supProd({ status: "DRAFT" }); const d = await mkDep(p);
    for (const m of ["PAY_NOW", "PAY_LATER"] as const) { const r = ref0(await bookNow(SC(), [line({ p, dep: d })], m, C()), m); const b = await bkRow(r.bookingId); eq([r.status, b.status, b.payMethod, b.channel, (await reqsOf(r.bookingId)).length, (await holdOf(r.bookingId)).purpose], ["PENDING", "PENDING", m, "COUNTER", 1, "SUPPLIER_REQUEST"], m); }
    eq(await depCounters(d), [0, 4], "ตัวนับ"); const h = await holdT(SC(), [line({ p, dep: d, a: 1 })], C()); okR(h.r, "ถือ"); eq(ref0(await confirmT(h, C()), "ถือ→ยืนยันหน้าร้าน").status, "PENDING", "ทางตะกร้า");
  });
  await sS("B-3", "ร้านตั้ง SHOP_CONFIRMS ⇒ ยังถามผู้ให้บริการทางเดียว (ที่ถือ SUPPLIER_REQUEST ไม่ใช่ SHOP_CONFIRM · NQ7)", async () => {
    needSetup(); const p = await supProd(); await setS(tA, "oa", [prodSet(p.id, "trips.sell.confirmMode", "SHOP_CONFIRMS")]); const x = await webRequest({ p, dep: await mkDep(p) }); eq([(await bkRow(x.id)).status, (await holdOf(x.id)).purpose, (await reqsOf(x.id)).length], ["PENDING", "SUPPLIER_REQUEST", 1], "ผล");
  });
  await sS("B-4", "ยืนยันซ้ำคีย์เดิม ⇒ การจองเดิม คำขอ 1 แถว · เนื้อหาต่าง ⇒ IDEMPOTENCY_CONFLICT · จองทันทีซ้ำก็เช่นกัน", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const h = await holdT(PUB(), [line({ p, dep: d })], W()); okR(h.r, "ถือ"); const who = booker(); const key = `c${hex(6)}`; const a = ref0(await confirmT(h, W(), { key, booker: who }), "ครั้งแรก"), b = ref0(await confirmT(h, W(), { key, booker: who }), "ซ้ำ");
    eq([b.bookingId, b.status, (await reqsOf(a.bookingId)).length], [a.bookingId, "PENDING", 1], "ซ้ำ"); failR(await confirmT(h, W(), { key, booker: booker() }), "IDEMPOTENCY_CONFLICT", "เนื้อหาต่าง");
    const k2 = `n${hex(6)}`; const ls = [line({ p, dep: d })]; const q0 = await qv(SC(), ls); const who2 = booker(); const n1a = ref0(await bookNow(SC(), ls, "PAY_LATER", C(), { key: k2, q0, input: { booker: who2 } }), "จองทันที"); const n1b = ref0(await bookNow(SC(), ls, "PAY_LATER", C(), { key: k2, q0, input: { booker: who2 } }), "จองทันทีซ้ำ"); eq(n1b.bookingId, n1a.bookingId, "จองทันที"); eq(await depCounters(d), [0, 4], "ตัวนับ");
  });
  await sS("B-5", "ยืนยันตะกร้าเดียวกันพร้อมกัน 2 คำขอ (ล็อกจริง) ⇒ การจองเดียว คำขอเดียว ไม่มี throw", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const h = await holdT(PUB(), [line({ p, dep: d })], W()); okR(h.r, "ถือ"); const who = booker(), key = `c${hex(6)}`; const b = await blocker([[`SELECT id FROM "SellBasket" WHERE id = $1 FOR UPDATE`, [R(h.r.value).basketId]]]); let rs: Rec[] = [];
    try { const ps = [confirmT(h, W(), { key, booker: who }), confirmT(h, W(), { key, booker: who })]; await mustWait(b, 2); await release(b); rs = await withTimeout(Promise.all(ps), 40_000, "สองคำขอ"); } finally { await release(b); }
    const ids = new Set(rs.map((r) => ref0(r, "ผล").bookingId)); eq(ids.size, 1, "การจอง"); eq((await reqsOf([...ids][0])).length, 1, "คำขอ"); eq(await depCounters(d), [0, 2], "ตัวนับ");
  });
  await sS("B-6", "ตะกร้าผสม (ร้านเอง + ผู้ให้บริการ) ⇒ ของร้านเองสถานะเดิม (CONFIRMED ไม่มีคำขอ ไม่มีก้อนทุน) · ของผู้ให้บริการ PENDING + คำขอ 1", async () => {
    needSetup(); const o = await mkProd(), s = await supProd(); const d1 = await mkDep(o), d2 = await mkDep(s); const rs = asArr(okR(await bookNow(SC(), [line({ p: o, dep: d1 }), line({ p: s, dep: d2 })], "PAY_LATER", C()), "ผสม").value); eq(rs.map((r) => r.status), ["CONFIRMED", "PENDING"], "สถานะ");
    eq([(await reqsOf(rs[0]?.bookingId)).length, (await reqsOf(rs[1]?.bookingId)).length], [0, 1], "คำขอ"); eq(leaks((await bkRow(rs[0]?.bookingId)).policySnapshot), [], "ก้อนทุนในของร้านเอง"); eq([await depCounters(d1), await depCounters(d2)], [[2, 0], [0, 2]], "ตัวนับ");
  });
  await sS("B-7", "requestSnapshot ที่ผู้ให้บริการเห็น: รหัสจองจริง · ชื่อทริป/ตัวเลือก/ประเภทคน 2 ภาษา · วันเวลา · จำนวน · รายการเสริม · จุดรับ — ไม่มีชื่อ/เบอร์/อีเมล/ราคา/ทุน", async () => {
    needSetup(); const p = await supProd(); await mkCost(p, { net: 61_237 }); const d = await mkDep(p); const ex = rid("ex"), zn = rid("zn");
    await fixt("เสริม/โซน", async () => { await insertRow(pool, "TripExtra", { id: ex, tenantId: tA, unitId: uA, productId: p.id, kind: "EQUIPMENT", basis: "PER_BOOKING", mandatory: false, priceMinor: 50_000, currency: "THB", taxKind: "VAT7", name: JSON.stringify({ th: "กล้องใต้น้ำ", en: "Camera" }), active: true, updatedAt: new Date() }); await insertRow(pool, "TripPickupZone", { id: zn, tenantId: tA, unitId: uA, name: "เขาหลัก", nameEn: "Khao Lak", pickupOffsetMin: 60, surchargeSatang: 0, sortOrder: 1, kind: "ZONE", windowMin: 15, active: true, basis: "PER_BOOKING", updatedAt: new Date() }); });
    const who = booker(); const x = await webRequest({ p, dep: d, a: 2, c: 1, extra: { extras: [{ extraId: ex, qty: 2 }], pickupZoneId: zn } }, { booker: who }); const s = R((await reqsOf(x.id))[0]?.requestSnapshot); const dr = (await q<Rec>(`SELECT "startsAt", "endsAt", "localDate" FROM "TripDeparture" WHERE id = $1`, [d]))[0] ?? {};
    eq(s, { v: 1, bookingCode: x.ref.code, title: { th: "สิมิลันเดย์ทริป", en: "Similan Day Trip" }, option: { th: "ครึ่งวัน", en: "Half day" }, localDate: String(dr.localDate), startsAt: iso(dr.startsAt), endsAt: iso(dr.endsAt), tz: "Asia/Bangkok", pax: [{ code: "ADULT", labelTh: "ผู้ใหญ่", labelEn: "Adult", qty: 2 }, { code: "CHILD", labelTh: "เด็ก", labelEn: "Child", qty: 1 }], seats: 3, extras: [{ labelTh: "กล้องใต้น้ำ", labelEn: "Camera", qty: 2 }], pickupZone: { th: "เขาหลัก", en: "Khao Lak" } }, "ก้อน");
    const t = JSON.stringify(s); for (const z of [who.name, who.phone, who.email, "61237", String(ADULT)]) ok(!t.includes(z), `มี ${z}`);
  });
  await sS("B-8", "ช่องทางคำขอจากผู้ให้บริการ: ตั้ง LINE ⇒ LINE · ตั้ง EMAIL ⇒ EMAIL · ไม่ตั้งแต่มีอีเมล ⇒ EMAIL · ไม่มีช่องติดต่อ/ตั้ง PEER (ยังไม่มี) ⇒ LINK", async () => {
    needSetup(); const got: string[] = []; for (const o of [{ channel: "LINE" }, { channel: "EMAIL" }, {}, { contact: null }, { channel: "PEER", contact: null }]) { const p = await supProd(o); const r = ref0(await bookNow(SC(), [line({ p, dep: await mkDep(p), a: 1 })], "PAY_LATER", C()), fmt(o)); got.push(String((await reqsOf(r.bookingId))[0]?.channel)); } eq(got, ["LINE", "EMAIL", "EMAIL", "LINK", "LINK"], "ช่อง");
  });
  await sS("B-9", "ไม่มีทางรับเงินบน PENDING: พนักงานรับเงิน ⇒ STATE_CONFLICT PENDING_APPROVAL · QR ของลูกค้า ⇒ ok:false · รับเงินช้า ⇒ ok:false · TripMoneyEvent 0", async () => {
    needSetup(); const p = await supProd(); const x = await webRequest({ p, dep: await mkDep(p) }); failR(await tr("recordTripPayment", SC(), { bookingId: x.id, amountSatang: 200_000, tender: "CASH", idempotencyKey: `pay${hex(6)}` }), "STATE_CONFLICT", "รับเงิน", "PENDING_APPROVAL");
    const qr = await tr("tripPaymentIntent", PUB(), { publicToken: x.ref.publicToken }); ok(qr.ok === false, `QR ${fmt(qr)}`); const la = await tr("acceptLatePayment", cx("oa"), { unitId: uA, bookingId: x.id, expectedVersion: 0, amountSatang: 200_000, tender: "TRANSFER", reference: `S12 ${hex(3)}`, idempotencyKey: `lt${hex(8)}` }, { now: NOW }); ok(la.ok === false, `รับช้า ${fmt(la)}`);
    eq([await n1(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "bookingId" = $1`, [x.id]), num((await bkRow(x.id)).paidSatang)], [0, 0], "เงิน");
  });
  await sS("B-10", "ค่าตั้งต่อสินค้า (ตอบ 6 · ตัดสิน 2 · จ่าย 48) ลงแถวจริง · แก้ค่าตั้งทีหลังไม่ย้อนแถวเดิม · ยกเลิกเองเมื่อหมดเวลา ⇒ ที่ถือ = เวลาตอบ", async () => {
    needSetup(); const p = await supProd(); await setS(tA, "oa", [prodSet(p.id, "trips.supplier.respondHours", 6), prodSet(p.id, "trips.supplier.shopDecisionHours", 2), prodSet(p.id, "trips.supplier.payHours", 48)]); const x = await webRequest({ p, dep: await mkDep(p) }); await setS(tA, "oa", [prodSet(p.id, "trips.supplier.payHours", 5), prodSet(p.id, "trips.supplier.autoCancelOnTimeout", true)]);
    const r = (await reqsOf(x.id))[0] ?? {}; eq([iso(r.respondBy), num(r.payHours), iso((await holdOf(x.id)).expiresAt)], [plus(6 * HOUR).toISOString(), 48, plus(8 * HOUR).toISOString()], "แถวเดิม"); const y = await webRequest({ p, dep: await mkDep(p) }); eq([num((await reqsOf(y.id))[0]?.payHours), iso((await holdOf(y.id)).expiresAt)], [5, plus(6 * HOUR).toISOString()], "แถวใหม่");
  });
  await sS("B-11", "ทางประกอบ (prepareTripConfirm → finalizeTripsInTx): ก้อนที่เตรียมด้วยธง ⇒ PENDING + คำขอ · ก้อนที่เตรียมโดยไม่มีธง ⇒ ปิด (ธงผนึกในก้อน ไม่ใช่ค่าที่ผู้เรียกบอกซ้ำ)", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const db = (DBI.mod?.tenantDb as AnyFn)({ tenantId: tA, unitId: uA }) as { $transaction: AnyFn };
    const go = async (opts: unknown, more: Rec = {}) => { const h = await holdT(SC(), [line({ p, dep: d, a: 1 })], C()); okR(h.r, "ถือ"); const pr = await tr("prepareTripConfirm", h.ctx, confirmBody(h), opts); if (pr.ok !== true) return pr; return call(async () => db.$transaction(async (tx: unknown) => (TR?.finalizeTripsInTx as AnyFn)(tx, h.ctx, [], { prepared: R(pr.value).prepared, basketId: R(h.r.value).basketId, ...more })), "finalizeTripsInTx"); };
    const a = okR(await go(C()), "มีธง"); const ref = asArr(R(a.value).bookings)[0] ?? {}; eq([ref.status, (await reqsOf(ref.bookingId)).length], ["PENDING", 1], "ผล"); const nb = await nT("TripBooking"); const b = await go({}, { supplierSale: true }); ok(b.ok === false || (b.ok === "THROW" && b.code === "SLOT_CLOSED"), `ไม่มีธง ${fmt(b)}`); eq(await nT("TripBooking"), nb, "การจอง");
  });
  await sS("B-12", "ที่ถือหน้าร้านหมดเวลาแล้วยืนยันแบบถือใหม่ (REHOLD) ⇒ PENDING + คำขอ 1 · ที่ถือใหม่ SUPPLIER_REQUEST · ตัวนับไม่ซ้ำ", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const h = await holdT(SC(), [line({ p, dep: d })], C()); okR(h.r, "ถือ"); const t = plus(20 * MIN); await sweep(t); eq(await depCounters(d), [0, 0], "หลังกวาด"); const r = ref0(await confirmT(h, C(), { now: t, input: { onExpired: "REHOLD" } }), "REHOLD"); eq([r.status, (await reqsOf(r.bookingId)).length, (await holdOf(r.bookingId)).purpose, await depCounters(d)], ["PENDING", 1, "SUPPLIER_REQUEST", [0, 2]], "ผล");
  });
  groupLine("B");

  // ═══════════════ C ทุน ═══════════════
  section("C", "ก้อนทุนใน snapshot (จดตอนสร้างการจอง)");
  const costOf = async (p: Prod, x: Omit<L, "p" | "dep"> = {}, pay: "PAY_LATER" | "PAY_NOW" = "PAY_LATER") => { const r = ref0(await bookNow(SC(), [line({ p, dep: await mkDep(p), ...x })], pay, C()), "จอง"); const s = R((await bkRow(r.bookingId)).policySnapshot); const by = Object.fromEntries(asArr(s.lines).filter((l) => l.kind === "SEAT").map((l) => [String(l.paxTypeCode), "costSatang" in l ? num(l.costSatang) : "ไม่มีคีย์"])); return { s, sup: R(s.supplier), by, id: String(r.bookingId) }; };
  await sS("C-1", "ทุนต่อประเภทคนถูกแถว (ผู้ใหญ่ ฿600 · เด็ก ฿450 · แถวทั้งสินค้า ฿999): 2+1 ⇒ 120000 / 45000 สตางค์ · COMPLETE · ก้อนผูก paxTypeId ไม่ตกไปแถวทั้งสินค้า", async () => {
    needSetup(); const p = await supProd(); await mkCost(p, { pax: p.adult, net: 60_000 }); await mkCost(p, { pax: p.child, net: 45_000 }); await mkCost(p, { net: 99_900 }); const x = await costOf(p, { a: 2, c: 1 }); eq(x.by, { ADULT: 120_000, CHILD: 45_000 }, "ต่อบรรทัด");
    eq([x.sup.v, x.sup.supplierId, x.sup.payeeType, x.sup.sellerRole, x.sup.vatRegistered, x.sup.costStatus, asArr(x.sup.unknown).length], [1, p.sup, "TH_JURISTIC", "SHOP_PRINCIPAL", true, "COMPLETE", 0], "ก้อน"); eq(asArr(x.sup.costs).map((c) => [num(c.costUnitMinor), num(c.qty)]).sort(), [[45_000, 1], [60_000, 2]], "costs"); ok(typeof x.sup.costsKey === "string" && x.sup.costsKey !== "", "costsKey");
  });
  await sS("C-2", "คิดเป็น % ของราคาขายปลีก: ทุน 55% ⇒ ผู้ใหญ่ 2 = 110000 · เด็ก 1 = 44000 · ฐานจดในก้อน", async () => {
    needSetup(); const p = await supProd(); await mkCost(p, { costBp: 5_500 }); const x = await costOf(p, { a: 2, c: 1 }); eq(x.by, { ADULT: 110_000, CHILD: 44_000 }, "ต่อบรรทัด"); eq(asArr(x.sup.costs).map((c) => num(c.baseRetailUnitMinor)).sort(), [ADULT, CHILD].sort(), "ฐาน");
  });
  await sS("C-3", "ไม่รู้ทุน ≠ 0: รู้เฉพาะผู้ใหญ่ ⇒ PARTIAL เด็กไม่มีคีย์ · ไม่มีแถวเลย ⇒ MISSING ก้อนยังอยู่ ไม่มีคีย์ทุกบรรทัด · ทุน 0 จริง ⇒ 0 และ COMPLETE · ขายได้ทุกแบบ", async () => {
    needSetup(); const a = await supProd(); await mkCost(a, { pax: a.adult, net: 60_000 }); const x = await costOf(a, { a: 1, c: 1 }); eq([x.by, x.sup.costStatus, asArr(R(x.sup).unknown ?? []).length], [{ ADULT: 60_000, CHILD: "ไม่มีคีย์" }, "PARTIAL", 1], "PARTIAL");
    const b = await supProd(); const y = await costOf(b, { a: 1, c: 1 }); eq([y.by, y.sup.costStatus, y.sup.supplierId], [{ ADULT: "ไม่มีคีย์", CHILD: "ไม่มีคีย์" }, "MISSING", b.sup], "MISSING"); const z = await supProd(); await mkCost(z, { net: 0 }); const w = await costOf(z, { a: 1 }); eq([w.by, w.sup.costStatus], [{ ADULT: 0 }, "COMPLETE"], "ศูนย์จริง");
  });
  await sS("C-4", "ส่วนอื่นของ snapshot ไม่ขยับ: ตัดก้อน supplier/costSatang ออก = ผลของ buildTripBookingSnapshot ทุกคีย์ · ยอดของการจองไม่เปลี่ยน", async () => {
    needSetup(); const p = await supProd(); await mkCost(p, { net: 60_000 }); const d = await mkDep(p); const ls = [line({ p, dep: d })]; const q0 = await qv(SC(), ls); const id = String(ref0(await bookNow(SC(), ls, "PAY_LATER", C(), { q0 }), "จอง").bookingId); const { supplier, booker: _b, ...s } = R((await bkRow(id)).policySnapshot); ok(supplier, "ไม่มีก้อน");
    const ql = asArr(q0.lines)[0] ?? {}; const base = R(okR(await tr("buildTripBookingSnapshot", SC(), ls[0], { quotedFingerprint: ql.fingerprint, policyAt: ql.policyAt }, {}), "build").value); eq({ ...s, lines: asArr(s.lines).map(({ costSatang: _c, ...l }) => l) }, JSON.parse(JSON.stringify(base)), "snapshot"); eq(num((await bkRow(id)).grossSatang), 2 * ADULT, "ยอด");
  });
  // เพิ่มหลังสร้าง (มติผู้คุม 23 ธ.ค.): ทางขายจริงสร้างบรรทัดไร้ paxTypeId ไม่ได้ ⇒ เรียกตัวเตรียมตรงด้วยฐานปลอม (ไม่แตะฐานจริง)
  await sS("C-5", "บรรทัดที่นั่งไม่มี/ว่าง paxTypeId ⇒ SNAPSHOT_INVALID ก่อนคิดทุน (ไม่ตกไปแถวทุนทั้งสินค้าเงียบ ๆ) · ตัวควบคุม: มีค่า ⇒ ผ่าน", async () => {
    const f = SALE.mod?.prepareSupplierSaleLine; if (typeof f !== "function") throw new NotBuilt("prepareSupplierSaleLine");
    const go = async (more: Rec[]) => {
      let n = 0; const db = { $queryRaw: async () => [[{ supplierId: "s", payeeType: "TH_JURISTIC", sellerRole: "SHOP_PRINCIPAL", vatRegistered: null, status: "ACTIVE" }], [], [{ title: { th: "ก", en: "A" }, endsAt: plus(HOUR), optionName: null, defaultChannel: null, hasEmail: false, zoneName: null, zoneNameEn: null, paxLabels: { p1: { th: "ผู้ใหญ่" } }, extraNames: null }]][n++] ?? [] };
      const lines = more.map((m, i) => ({ kind: "SEAT", itemRef: `seat:${i}`, qty: 1, paxTypeCode: "ADULT", priceTrace: [], ...m }));
      const r = R(await (f as AnyFn)(db, { tenantId: "t", unitId: "u", productId: "p", departureId: "d", optionId: null, supplierId: "s", pickupZoneId: null, inTime: true, payHours: 24, seats: lines.length, snapshot: { currency: "THB", travel: { localDate: "2027-05-05", startsAt: iso(NOW), tz: "Asia/Bangkok" }, lines } }));
      return [r.ok === true ? "OK" : r.reason, n];
    };
    eq([await go([{ paxTypeId: "p1" }]), (await go([{}]))[0], (await go([{ paxTypeId: "" }]))[0], (await go([{ paxTypeId: null }]))[0], (await go([{ paxTypeId: "p1" }, {}]))[0]], [["OK", 3], "SNAPSHOT_INVALID", "SNAPSHOT_INVALID", "SNAPSHOT_INVALID", "SNAPSHOT_INVALID"], "ผล");
  });
  groupLine("C");

  // ═══════════════ X แข่งกับการเปลี่ยนผู้ขาย (M5) ═══════════════
  section("X", "ผู้ขายของสินค้าเปลี่ยนแทรก ⇒ ไม่เกิดการจองไร้คำขอ/คำขอผิดคน");
  const raceFlip = async (from: string | null, to: string | null) => {
    const p = await mkProd({ sup: from, status: "DRAFT" }); const d = await mkDep(p); const ls = [line({ p, dep: d })]; const q0 = await qv(SC(), ls); const n0 = await counts(); const b = await newClient(); let r: Rec = {};
    try { await b.query("BEGIN"); await flip(b, p.id, to); const pr = bookNow(SC(), ls, "PAY_LATER", C(), { q0 }); await mustWait(b, 1); await release(b); r = await withTimeout(pr, 40_000, "bookTripsNow"); } finally { await release(b); }
    return { r, d, n0 };
  };
  await sS("X-1", "เตรียมตอนเป็นของร้าน → ใต้ล็อกกลายเป็นของผู้ให้บริการ (รอล็อกจริง) ⇒ STATE_CONFLICT PRODUCT_SOURCE_CHANGED · ไม่มีการจอง CONFIRMED ไร้คำขอ", async () => { needSetup(); const x = await raceFlip(null, await mkSup()); failR(x.r, "STATE_CONFLICT", "ผล", "PRODUCT_SOURCE_CHANGED"); await noWrite(x.d, x.n0, "แข่ง"); });
  await sS("X-2", "ผู้ให้บริการ ก → ข ระหว่างทาง ⇒ STATE_CONFLICT PRODUCT_SOURCE_CHANGED (คำขอไม่ไปผิดคน/ทุนไม่ผิดราย)", async () => { needSetup(); const x = await raceFlip(await mkSup(), await mkSup()); failR(x.r, "STATE_CONFLICT", "ผล", "PRODUCT_SOURCE_CHANGED"); await noWrite(x.d, x.n0, "แข่ง"); });
  await sS("X-3", "ผู้ให้บริการ → ของร้าน ระหว่างทาง ⇒ STATE_CONFLICT PRODUCT_SOURCE_CHANGED (ไม่ส่งคำขอของสินค้าร้านเอง)", async () => { needSetup(); const x = await raceFlip(await mkSup(), null); failR(x.r, "STATE_CONFLICT", "ผล", "PRODUCT_SOURCE_CHANGED"); await noWrite(x.d, x.n0, "แข่ง"); });
  await sS("X-4", "ทางตะกร้า: ถือแล้วผู้ให้บริการเปลี่ยน (ตรงฐาน) ระหว่างเตรียม → ธุรกรรม (finalizeTripsInTx) ⇒ STATE_CONFLICT · ไม่มีการจอง", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const h = await holdT(PUB(), [line({ p, dep: d })], W()); okR(h.r, "ถือ"); const pr = okR(await tr("prepareTripConfirm", h.ctx, confirmBody(h), W()), "เตรียม"); await flip(pool, p.id, await mkSup()); const nb = await nT("TripBooking"); const db = (DBI.mod?.tenantDb as AnyFn)({ tenantId: tA, unitId: uA }) as { $transaction: AnyFn };
    const r = await call(async () => db.$transaction(async (tx: unknown) => (TR?.finalizeTripsInTx as AnyFn)(tx, h.ctx, [], { prepared: R(pr.value).prepared, basketId: R(h.r.value).basketId })), "finalize"); eq([r.code, R(r.details).reason], ["STATE_CONFLICT", "PRODUCT_SOURCE_CHANGED"], "ผล"); eq([await nT("TripBooking"), (await holdOf(rid("x"))).id], [nb, undefined], "การจอง");
  });
  await sS("X-5", "assertProductSellableInTx คืนผู้ขายที่อ่านใต้ล็อก (sourceKind · supplierId) · ไม่มีธงยัง throw SUPPLIER_NOT_WIRED", async () => {
    needSetup(); const s = await supProd(), o = await mkProd(); const db = (DBI.mod?.tenantDb as AnyFn)({ tenantId: tA, unitId: uA }) as { $transaction: AnyFn }; const go = (id: string, opts: unknown) => call(async () => db.$transaction(async (tx: unknown) => (PROD.mod?.assertProductSellableInTx as AnyFn)(tx, { tenantId: tA, unitId: uA, productId: id }, opts)), "assert");
    const a = await go(o.id, { forSale: true }), b = await go(s.id, undefined), c = await go(s.id, { forSale: true }); eq([a.sourceKind, a.supplierId, b.sourceKind, b.supplierId, c.code], ["OWN", null, "SUPPLIER", s.sup, "SUPPLIER_NOT_WIRED"], "ผล");
  });
  groupLine("X");

  // ═══════════════ P เพดานที่นั่งถือไม่จ่าย X31 ═══════════════
  section("P", "X31 (50% · รอบ 10 ที่ = เพดาน 5): นับที่รอผู้ให้บริการ · ไม่มีข้อยกเว้นตะกร้าแรก (NQ1)");
  const hold = async (p: Prod, dep: string, a: number, opts: unknown = W()) => (await holdT(PUB(), [line({ p, dep, a })], opts)).r;
  await st("P-1", "ตัวควบคุมของร้านเอง: ตะกร้าแรก 6 ที่ ⇒ ได้ (ข้อยกเว้นเดิมคงอยู่) · ตะกร้าที่สอง 2 ⇒ HOLD_LIMIT PUBLIC_UNPAID_SHARE พร้อมเวลาลองใหม่", async () => { needSetup(); const p = await mkProd(); const d = await mkDep(p, { capacity: 10 }); okR(await hold(p, d, 6, {}), "แรก"); const r = failR(await hold(p, d, 2, {}), "HOLD_LIMIT", "สอง", "PUBLIC_UNPAID_SHARE"); ok(num(R(r.details).retryAfterSec) >= 1, "retryAfterSec"); });
  await sS("P-2", "คำขอแรกเกินเพดาน (6) ⇒ HOLD_LIMIT PUBLIC_UNPAID_SHARE ไม่มีเวลาลองใหม่ (ถือเป็นวัน) · ไม่เขียน · 5 ที่พอดีเพดาน ⇒ ได้", async () => { needSetup(); const p = await supProd(); const d = await mkDep(p, { capacity: 10 }); const n0 = await counts(); const r = failR(await hold(p, d, 6), "HOLD_LIMIT", "แรก 6", "PUBLIC_UNPAID_SHARE"); ok(!("retryAfterSec" in R(r.details)), `บอกเวลา ${fmt(r.details)}`); await noWrite(d, n0, "เกิน"); okR(await hold(p, d, 5), "5"); });
  await sS("P-3", "3+3+3 จากคนละเครื่อง (ยืนยันแล้วทุกใบ): คนแรกได้ · คนที่สองเกิน (3+3 > 5) ⇒ HOLD_LIMIT · คนที่สาม 2 ที่ ⇒ ได้ (รวม 5) · อีก 1 ⇒ HOLD_LIMIT", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p, { capacity: 10 }); await webRequest({ p, dep: d, a: 3 }); failR(await hold(p, d, 3), "HOLD_LIMIT", "คนที่สอง", "PUBLIC_UNPAID_SHARE"); await webRequest({ p, dep: d, a: 2 }); failR(await hold(p, d, 1), "HOLD_LIMIT", "อีก 1", "PUBLIC_UNPAID_SHARE"); eq(await depCounters(d), [0, 5], "ตัวนับ");
  });
  await sS("P-4", "สองธุรกรรมพร้อมกัน 3 ∥ 3 (รอล็อกรอบจริงทั้งคู่) ⇒ ได้คนเดียว อีกคน HOLD_LIMIT · held 3", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p, { capacity: 10 }); const b = await blocker([[`SELECT id FROM "TripDeparture" WHERE id = $1 FOR UPDATE`, [d]]]); let rs: Rec[] = []; try { const ps = [hold(p, d, 3), hold(p, d, 3)]; await mustWait(b, 2); await release(b); rs = await withTimeout(Promise.all(ps), 40_000, "สองคน"); } finally { await release(b); }
    eq(rs.map((r) => (r.ok === true ? "OK" : String(r.code))).sort(), ["HOLD_LIMIT", "OK"], "ผล"); eq(await depCounters(d), [0, 3], "ตัวนับ");
  });
  await sS("P-5", "พนักงานไม่ติดเพดาน (8 จาก 10) และไม่ถูกนับกับลูกค้าเว็บ · ตะกร้าเดียวสองบรรทัด 3+3 ⇒ นับรวม เกิน", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p, { capacity: 20 }); okR(await bookNow(SC(), [line({ p, dep: d, a: 8 })], "PAY_LATER", C()), "พนักงาน"); okR(await hold(p, d, 10), "ลูกค้า 10 = เพดาน 10"); const d2 = await mkDep(p, { capacity: 10 }); failR((await holdT(PUB(), [line({ p, dep: d2, a: 3 }), line({ p, dep: d2, a: 3 })], W())).r, "HOLD_LIMIT", "สองบรรทัด", "PUBLIC_UNPAID_SHARE");
  });
  await sS("P-6", "เพดานต่อเบอร์ X10 (3) นับคำขอที่รออยู่: เบอร์เดียว 3 คำขอคนละรอบ ⇒ ได้ · คำขอที่ 4 ⇒ HOLD_LIMIT ไม่มีการจองเพิ่ม", async () => {
    needSetup(); const p = await supProd(); const who = booker(); for (let i = 0; i < 3; i++) await webRequest({ p, dep: await mkDep(p) }, { booker: who }); const h = await holdT(PUB(), [line({ p, dep: await mkDep(p) })], W()); okR(h.r, "ถือที่ 4"); const nb = await nT("TripBooking"); failR(await confirmT(h, W(), { booker: who }), "HOLD_LIMIT", "คำขอที่ 4"); eq(await nT("TripBooking"), nb, "การจอง");
  });
  groupLine("P");

  // ═══════════════ T เวลาบนฐาน ═══════════════
  section("T", "เวลาบนเส้นจริง + ตัวกวาดเดิม");
  await sS("T-1", "ออกอีก 10 ชม.: เว็บ ⇒ ตอบได้/ที่ถือถึง 60 นาทีก่อนออก · พนักงาน ⇒ ถึงเวลาออก", async () => { needSetup(); const p = await supProd(); const s = plus(10 * HOUR); const d = await mkDep(p, { startsAt: s }); const x = await webRequest({ p, dep: d }); const lim = plus(-HOUR, s).toISOString(); eq([iso((await reqsOf(x.id))[0]?.respondBy), iso((await holdOf(x.id)).expiresAt)], [lim, lim], "เว็บ"); const r = ref0(await bookNow(SC(), [line({ p, dep: d })], "PAY_NOW", C()), "พนักงาน"); eq([iso((await reqsOf(r.bookingId))[0]?.respondBy), iso((await holdOf(r.bookingId)).expiresAt)], [s.toISOString(), s.toISOString()], "พนักงาน"); });
  await sS("T-2", "เว็บเหลือ < 120 นาที ⇒ CUTOFF_PASSED SUPPLIER_TOO_LATE ตั้งแต่ถือ (ไม่เขียน) · ถือทันแต่ยืนยันเมื่อเหลือ 119 นาที ⇒ ปฏิเสธเช่นกัน · พนักงานเหลือ 30 นาทีได้", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p, { startsAt: plus(119 * MIN) }); const n0 = await counts(); failR((await holdT(PUB(), [line({ p, dep: d })], W())).r, "CUTOFF_PASSED", "ถือ", "SUPPLIER_TOO_LATE"); await noWrite(d, n0, "ถือ"); const d2 = await mkDep(p, { startsAt: plus(124 * MIN) }); const h = await holdT(PUB(), [line({ p, dep: d2 })], W()); okR(h.r, "ถือที่ 124 นาที"); const nb = await nT("TripBooking"); failR(await confirmT(h, W(), { now: plus(5 * MIN) }), "CUTOFF_PASSED", "ยืนยันที่ 119 นาที", "SUPPLIER_TOO_LATE"); eq(await nT("TripBooking"), nb, "การจอง");
    const d3 = await mkDep(p, { startsAt: plus(30 * MIN) }); eq(ref0(await bookNow(SC(), [line({ p, dep: d3 })], "PAY_NOW", C()), "พนักงาน 30 นาที").status, "PENDING", "พนักงาน");
  });
  await sS("T-3", "ตัวกวาดเดิม: หลัง 16 นาที (เวลาถือปกติ) · ณ เวลาตอบ (+24 ชม.) · 1 วิก่อนครบ +36 ชม. ⇒ ไม่กวาด ยัง PENDING · ครบ +36 ชม. ⇒ EXPIRED คืนที่นั่ง (ปิดแถวคำขอ = a2b)", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const x = await webRequest({ p, dep: d }); for (const t of [16 * MIN, 24 * HOUR, 36 * HOUR - 1_000]) { const s = await sweep(plus(t)); ok(s.ok !== "THROW" && !asArr(s.failed).length, `กวาด ${fmt(s)}`); eq([(await bkRow(x.id)).status, await depCounters(d)], ["PENDING", [0, 2]], `ที่ +${t / MIN} นาที`); }
    await sweep(plus(36 * HOUR)); eq([(await bkRow(x.id)).status, (await holdOf(x.id)).status, await depCounters(d)], ["EXPIRED", "EXPIRED", [0, 0]], "ครบเวลา"); console.log(`      ℹ️ สถานะคำขอหลังหมดเวลา = ${String((await reqsOf(x.id))[0]?.status)} (a2b ต้องเป็น EXPIRED)`);
  });
  groupLine("T");

  // ═══════════════ H เปลี่ยนการจอง ═══════════════
  section("H", "แก้คน/เลื่อนวันของการจองที่มีก้อนผู้ให้บริการ");
  const change = async (id: string, l: Rec) => { const v = await qv(SC(), [l]); return tr("changeTripBooking", SC(), { bookingId: id, expectedVersion: num((await bkRow(id)).version), line: l, quoteId: v.quoteId, quoteExpiresAt: v.expiresAt, idempotencyKey: `mv${hex(6)}` }, {}); };
  await st("H-1", "ตัวควบคุม: การจองร้านเอง CONFIRMED เพิ่มคนได้ (2 → 3)", async () => { needSetup(); const p = await mkProd(); const d = await mkDep(p); const id = String(ref0(await bookNow(SC(), [line({ p, dep: d })], "PAY_LATER"), "จอง").bookingId); okR(await change(id, line({ p, dep: d, a: 3 })), "change"); eq(await depCounters(d), [3, 0], "ตัวนับ"); });
  await sC("H-2", "การจองที่ขายแล้วและมีก้อน supplier: เพิ่มคน · เลื่อนวัน ⇒ STATE_CONFLICT SUPPLIER_CHANGE_NOT_READY · แถว/ก้อนทุน/ตัวนับไม่ขยับ (วันนี้ก้อนหายเงียบ)", async () => {
    needSetup(); const p = await mkProd(); const d = await mkDep(p), d2 = await mkDep(p); const id = await inject(String(ref0(await bookNow(SC(), [line({ p, dep: d })], "PAY_LATER"), "จอง").bookingId)); const b0 = await bkRow(id);
    for (const l of [line({ p, dep: d, a: 3 }), line({ p, dep: d2 })]) failR(await change(id, l), "STATE_CONFLICT", "change", "SUPPLIER_CHANGE_NOT_READY"); eq(await bkRow(id), b0, "แถว"); eq([await depCounters(d), await depCounters(d2)], [[2, 0], [0, 0]], "ตัวนับ");
  });
  await sS("H-3", "การจอง PENDING จริงที่มีคำขอ: changeTripBooking ⇒ SUPPLIER_CHANGE_NOT_READY (เหตุเดียวทุกสถานะ)", async () => { needSetup(); const p = await supProd(); const d = await mkDep(p); const x = await webRequest({ p, dep: d }); failR(await change(x.id, line({ p, dep: d, a: 3 })), "STATE_CONFLICT", "change", "SUPPLIER_CHANGE_NOT_READY"); });
  groupLine("H");

  // ═══════════════ S สแกนลึก ═══════════════
  section("S", "ก้อนทุนไม่หลุดจากตัวอ่านใด (ฉีดก้อนทุนจริงลงแถว · ผู้อ่านไม่มีสิทธิ์ต้นทุน)");
  type Inj = { id: string; token: string; dep: string; p: Prod; status: string };
  const injected = async (pay: "PAY_LATER" | "PAY_NOW", o: { startsAt?: Date } = {}): Promise<Inj> => { const p = await mkProd(); const dep = await mkDep(p, o); const r = ref0(await bookNow(SC(), [line({ p, dep, a: 2, c: 1 })], pay), "จอง"); await inject(String(r.bookingId)); return { id: String(r.bookingId), token: String(r.publicToken), dep, p, status: String(r.status) }; };
  const ck = () => `pc_${hex(20)}`;
  await st("S-1", "booking.ts: getTripBooking · listTripBookings · ผลยืนยันซ้ำ (refsOfBasket) · ยกเลิกแบบดูยอด", async () => {
    needSetup(); const x = await injected("PAY_LATER"); const st0 = SC({ actor: { kind: "STAFF", userId: U.st } }); clean(await tr("getTripBooking", st0, { bookingId: x.id }), "getTripBooking"); clean(await tr("listTripBookings", st0, { departureId: x.dep }), "listTripBookings");
    const p = await mkProd(); const d = await mkDep(p); const h = await holdT(PUB(), [line({ p, dep: d })]); okR(h.r, "ถือ"); const who = booker(), key = `c${hex(6)}`; const a = ref0(await confirmT(h, {}, { key, booker: who }), "ยืนยัน"); await inject(String(a.bookingId)); clean(await confirmT(h, {}, { key, booker: who }), "ยืนยันซ้ำ"); clean(await tr("cancelTripBooking", st0, { bookingId: x.id, mode: "QUOTE", reason: "ขอดูยอด", reasonKind: "CUSTOMER", idempotencyKey: `cq${hex(6)}` }, { refund: { canRequest: true, canDecide: true } }), "ยกเลิก QUOTE");
  });
  await sR("S-2", "findBookReservation (public-booking): ก้อนที่ส่งข้ามโมดูลไม่มี supplier/costSatang ตั้งแต่ SQL · คีย์อื่นครบเท่าเดิม · การจองร้านเองไบต์เท่าเดิม", async () => {
    needSetup(); const x = await injected("PAY_NOW"); const f = PUBB.mod?.findBookReservation as AnyFn; const hash = createHash("sha256").update(x.token).digest("hex"); const r = R(await f({ tenantId: tA, unitIds: [uA] }, hash)); eq(leaks(r), [], "รั่ว"); const { supplier: _s, booker: _b, ...raw } = R((await bkRow(x.id)).policySnapshot); eq(r.policySnapshot, { ...raw, lines: asArr(raw.lines).map(({ costSatang: _c, ...l }) => l) }, "คีย์อื่น");
    const p = await mkProd(); const o = ref0(await bookNow(SC(), [line({ p, dep: await mkDep(p) })], "PAY_NOW"), "ร้านเอง"); const { booker: _b2, ...own } = R((await bkRow(o.bookingId)).policySnapshot); const g = R(await f({ tenantId: tA, unitIds: [uA] }, createHash("sha256").update(String(o.publicToken)).digest("hex"))); eq(JSON.stringify(g.policySnapshot), JSON.stringify(own), "ร้านเอง");
  });
  await st("S-3", "หน้าการจองของฉัน (openBookReservation): HOLD ยังไม่จ่าย และ CONFIRMED", async () => {
    needSetup(); for (const pay of ["PAY_NOW", "PAY_LATER"] as const) { const x = await injected(pay); clean(await call(BOOKP.mod?.openBookReservation, "openBookReservation", { shop: slugA, token: x.token, lang: "th", acceptLanguage: "th", clientKey: ck() }, { now: plus(MIN) }), `หน้า ${x.status}`); }
  });
  await st("S-4", "จอร้าน (พนักงานไม่มีสิทธิ์ต้นทุน): รายการจอง · ลิ้นชัก · เอกสารเงิน · เงินสดรายวัน · ใบรายชื่อ · รายงานรอบ", async () => {
    needSetup(); const x = await injected("PAY_NOW"); okR(await tr("recordTripPayment", SC(), { bookingId: x.id, amountSatang: 280_000, tender: "CASH", idempotencyKey: `pay${hex(6)}` }), "รับเงิน (มีเอกสาร/เงินสด)"); const c = cx("st"), o = { now: plus(MIN) }; for (const [n, i] of [["loadBookingListVM", { unitId: uA }], ["loadBookingDetailVM", { unitId: uA, bookingId: x.id }], ["loadBookingDocsVM", { unitId: uA }], ["loadManifestVM", { unitId: uA, departureId: x.dep }], ["loadCashDayVM", { unitId: uA, businessDate: "2027-04-01" }], ["loadTripReportVM", { unitId: uA, from: "2027-05-01", to: "2027-05-31" }]] as const) { const r = await tr(n, c, i, o); if (r.ok !== true && ["FORBIDDEN", "VALIDATION", "INVALID_INPUT"].includes(String(r.code))) { const r2 = await tr(n, cx("oa"), i, o); console.log(`      ℹ️ ${n}: พนักงาน ${String(r.code)} → สแกนด้วยเจ้าของ ${String(r2.ok)}`); clean(r2, `${n} (เจ้าของ)`); } else if (n === "loadTripReportVM") { okR(r, n); eq(leaks(r).filter((k) => !/\.costSatang$/.test(k)), [], `${n} (costSatang ของรายงาน = ทุนรอบเดิมของร้าน · ตรวจเฉพาะค่าหลอก)`); } else clean(r, n); }
  });
  await st("S-5", "ปิดทริป: loadCloseScreenVM · previewTripClose · closeTrip (ผลและ audit)", async () => {
    needSetup(); const x = await injected("PAY_LATER", { startsAt: plus(5 * HOUR) }); const o = { now: plus(30 * HOUR) }; clean(await call(CLS.mod?.loadCloseScreenVM, "loadCloseScreenVM", cx("st"), { unitId: uA, departureId: x.dep }, o), "loadCloseScreenVM"); const pv = await tr("previewTripClose", cx("st"), { unitId: uA, departureId: x.dep }, o); clean(pv, "previewTripClose");
    const r = await tr("closeTrip", cx("oa"), { unitId: uA, departureId: x.dep, planHash: R(pv.value).planHash, idempotencyKey: `qcclose${hex(6)}`, confirmNoShow: true }, o); eq(leaks(r), [], "closeTrip"); console.log(`      ℹ️ closeTrip ok=${String(r.ok)} ${r.ok === true ? "" : fmt(r)}`);
  });
  await st("S-6", "ร้านยกเลิกรอบ: cancelDepartureWithBookings + ลิ้นชัก (bookingCancelChoiceOf)", async () => {
    needSetup(); const x = await injected("PAY_LATER"); const v = num((await q(`SELECT version FROM "TripDeparture" WHERE id = $1`, [x.dep]))[0]?.version); const r = await tr("cancelDepartureWithBookings", cx("oa"), { unitId: uA, departureId: x.dep, expectedVersion: v, kind: "EXTERNAL", reason: "คลื่นลมแรงเกินเกณฑ์ปลอดภัย", confirmBookings: 1, idempotencyKey: `dc${hex(8)}` }, { now: plus(MIN) }); if (r.ok !== true) throw new FixFail(`ยกเลิกรอบ ${fmt(r)}`); clean(r, "ยกเลิกรอบ"); const d = await tr("loadBookingDetailVM", cx("oa"), { unitId: uA, bookingId: x.id }, { now: plus(2 * MIN) }); clean(d, "ลิ้นชักหลังยกเลิกรอบ");
  });
  await st("S-7", "ผลลิงก์เอเจนซี่: linkResults · exportLinkResultsCsv (ร้าน) · agentLinkResultsOf (พอร์ทัล) — การจองผ่านลิงก์ที่มีก้อนทุน", async () => {
    needSetup(); const a = await agentFx(); const x = await injected("PAY_LATER"); await pool.query(`UPDATE "TripBooking" SET "linkId" = $2, "agentUserId" = $3 WHERE id = $1`, [x.id, a.link, a.userId]); const qx = { from: "2027-05-01", to: "2027-05-31" }; const lr = await call(LINKS.mod?.linkResults, "linkResults", cx("oa"), { agentAccountId: a.acc, ...qx }); clean(lr, "linkResults"); ok(asArr(lr.rows).length > 0, "ไม่มีแถว (สแกนเปล่า)");
    clean(await call(LINKS.mod?.exportLinkResultsCsv, "csv", cx("oa"), { agentAccountId: a.acc, ...qx }), "CSV"); const ar = await call(LINKS.mod?.agentLinkResultsOf, "agentLinkResultsOf", { tenantId: tA, agentAccountId: a.acc, salesUserId: null, ...qx }); clean(ar, "agentLinkResultsOf"); ok(asArr(ar.rows).length > 0, "พอร์ทัลไม่มีแถว");
  });
  await st("S-8", "การจองเอเจนซี่ที่มีก้อนทุน (ฉีด): รายการ/รายละเอียดพอร์ทัล · ยกเลิกแบบดูยอด (agency-cancel)", async () => {
    needSetup(); const a = await agentFx(); const p = await mkProd(); const h = await rawAgentHold(p, await mkDep(p), 2); const r = okR(await agConfirm(p, h, 2), "ยืนยันเอเจนซี่"); const id = await inject(String(r.bookingId)); const code = String((await bkRow(id)).code); const base = { tenantId: tA, agentAccountId: a.acc, agentUserId: null, now: plus(MIN) };
    const l = await (APR.mod?.agentBookingsOf as AnyFn)({ ...base, status: "ALL", from: null, to: "2027-06-30", q: null, cursor: null, limit: 20 }); ok(asArr(R(l).rows).length > 0, "ไม่มีแถว"); eq(leaks(l), [], "รายการ"); const one = await (APR.mod?.agentBookingOf as AnyFn)({ ...base, code }); ok(one, "ไม่พบ"); eq(leaks(one), [], "รายละเอียด");
    clean(await tr("cancelAgencyBooking", SC(), { bookingId: id, mode: "QUOTE", reasonKind: "CUSTOMER", reason: "ขอยอดก่อนยกเลิก" }), "cancelAgencyBooking QUOTE");
  });
  await sS("S-9", "เส้นจริงของรอบนี้: ผลถือ/ยืนยัน/ยืนยันซ้ำ · หน้าของฉันตอนรอ · audit และ outbox ของร้านทั้งหมด ⇒ ไม่มีคีย์ทุน/ชื่อผู้ให้บริการ/แฮช token", async () => {
    needSetup(); const p = await supProd(); await mkCost(p, { net: 61_237 }); const d = await mkDep(p); const x = await webRequest({ p, dep: d }); const hash = String((await reqsOf(x.id))[0]?.responseTokenHash); const mk = ["61237", "122474", hash, String(p.sup)];
    eq(leaks([x.h.r, x.ref], mk), [], "ผลบริการ"); const pg0 = await call(BOOKP.mod?.openBookReservation, "openBookReservation", { shop: slugA, token: x.ref.publicToken, lang: "th", acceptLanguage: "th", clientKey: ck() }, { now: plus(MIN) }); eq(leaks(pg0, mk), [], "หน้าของฉัน"); ok(pg0.ok !== true || R(pg0.vm).pay === null, `มีทางจ่าย ${fmt(pg0)}`);
    clean(await tr("loadBookingDetailVM", cx("oa"), { unitId: uA, bookingId: x.id }, { now: plus(MIN) }), "ลิ้นชัก", mk.slice(0, 3)); eq(leaks(await q(`SELECT action, before, after FROM "AuditLog" WHERE "tenantId" = $1`, [tA]), mk.slice(0, 3)), [], "audit"); eq(leaks(await q(`SELECT type, payload FROM "OutboxEvent" WHERE "tenantId" = $1`, [tA]), mk.slice(0, 3)), [], "outbox");
  });
  await sD("S-10", "ส่งออก PDPA ของเจ้าของ: มีแถวคำขอ (ข้อมูลร้านครบ) แต่ไม่มี responseTokenHash", async () => {
    needSetup(); const id = rid("tsr"), b = rid("tb"), h = hex(32); await insertRow(pool, "TripSupplierRequest", { id, tenantId: tB, unitId: uB, bookingId: b, supplierId: "sup", channel: "LINK", status: "DRAFT", responseTokenHash: h, respondBy: plus(HOUR), requestSnapshot: "{}", idempotencyKey: `sr:${b}`, updatedAt: new Date() }); const s = await (PDPA.mod?.exportTenantData as AnyFn)(tB); const t = String(s); ok(t.includes(id), "แถวคำขอหายจากไฟล์ส่งออก"); ok(!t.includes(h) && !t.includes("responseTokenHash"), "มีแฮช token");
  });
  groupLine("S");

  // ═══════════════ O สินค้าร้านเอง +0 ═══════════════
  section("O", "สินค้าของร้านเองเหมือนเดิมทุกไบต์ · คำสั่ง SQL +0");
  const ownSnap = async (opts: unknown) => { const p = await mkProd(); const d = await mkDep(p); const ls = [line({ p, dep: d, a: 2, c: 1 })]; const q0 = await qv(SC(), ls); const id = String(ref0(await bookNow(SC(), ls, "PAY_LATER", opts, { q0 }), "จอง").bookingId); const { booker: _b, ...s } = R((await bkRow(id)).policySnapshot); const ql = asArr(q0.lines)[0] ?? {}; const base = R(okR(await tr("buildTripBookingSnapshot", SC(), ls[0], { quotedFingerprint: ql.fingerprint, policyAt: ql.policyAt }, {}), "build").value); eq(s, JSON.parse(JSON.stringify(base)), "snapshot"); eq(leaks(s), [], "คีย์ทุน"); return Object.keys(s).sort(); };
  const KEYS = ["at", "cancelLadder", "cancelMinimumLadder", "changeDateFee", "commission", "currency", "deckPlanVersionId", "flags", "fx", "lines", "nameChangeFree", "paymentSchedule", "policy", "productKind", "promo", "providers", "quote", "refs", "refundCredit", "refundForm", "shopCancelRefundBpByReason", "tax", "totals", "travel", "v", "warnings"];
  await st("O-1", "snapshot ของร้านเอง = ผลตัวสร้าง snapshot ทุกคีย์ (26 คีย์เดิม) ไม่มีก้อนเพิ่ม", async () => { needSetup(); eq(await ownSnap({}), KEYS, "ชุดคีย์"); });
  await sS("O-2", "ส่งธงมาด้วยบนสินค้าร้านเอง ⇒ ผลเดิมทุกอย่าง (CONFIRMED/HOLD · snapshot เดิม · ไม่มีคำขอ)", async () => { needSetup(); const n = await nT("TripSupplierRequest"); eq(await ownSnap(C()), KEYS, "ชุดคีย์"); const p = await mkProd(); const h = await holdT(PUB(), [line({ p, dep: await mkDep(p) })], W()); okR(h.r, "ถือ"); eq(ref0(await confirmT(h, W()), "ยืนยัน").status, "HOLD", "สถานะ"); eq(await nT("TripSupplierRequest"), n, "คำขอ"); });
  const measure = async (p: Prod, opts: { web?: unknown; ctr?: unknown }) => {
    const d = await mkDep(p, { capacity: 40 }); const ls = [line({ p, dep: d, a: 2, c: 1 })]; const ctx = PUB(); const q0 = await qv(ctx, ls); const token = `bt${hex(16)}`; let hr: Rec = {}, cr: Rec = {}, nr: Rec = {}, pr: Rec = {};
    const holdPublic = await countSql(async () => { hr = await tr("holdTrips", ctx, { quote: { lines: ls }, quoteId: q0.quoteId, quoteExpiresAt: q0.expiresAt, idempotencyKey: `h${hex(6)}`, basketToken: token }, opts.web ?? {}); }); okR(hr, "hold");
    const confirmPublic = await countSql(async () => { cr = await confirmT({ ctx, ls, q0, token, r: hr, at: {} }, opts.web ?? {}); }); okR(cr, "confirm"); const q1 = await qv(SC(), ls); const bookNowN = await countSql(async () => { nr = await bookNow(SC(), ls, "PAY_LATER", opts.ctr ?? {}, { q0: q1 }); }); okR(nr, "bookNow");
    const placeHold = p.sup ? 0 : await countSql(async () => { pr = await tr("placeHold", SC(), { departureId: d, qty: 1, idempotencyKey: `ph${hex(6)}` }); okR(pr, "placeHold"); }); return { holdPublic, confirmPublic, bookNow: bookNowN, placeHold };
  };
  await st("O-3", `งบ SQL สินค้าร้านเอง (ไม่มีธง) = ฐานเดิมพอดี ${fmt(OWN_SQL)}`, async () => { needSetup(); const p = await mkProd(); await measure(p, {}); const m = await measure(p, {}); console.log(`      ℹ️ วัดได้ ${fmt(m)}`); eq(m, OWN_SQL, "คำสั่ง"); });
  await sS("O-4", "งบ SQL สินค้าร้านเองเมื่อผู้เรียกส่งธง (รูปที่จะเป็นหลังเปิดขาย) = ฐานเดิมพอดี (+0)", async () => { needSetup(); const p = await mkProd(); const o = { web: grant("WEB"), ctr: grant("COUNTER") }; const w = { web: { supplierSale: o.web }, ctr: { supplierSale: o.ctr } }; await measure(p, w); eq(await measure(p, w), OWN_SQL, "คำสั่ง"); });
  await sS("O-5", "งบ SQL สินค้าผู้ให้บริการ: ถือ +0 · ยืนยัน/จองทันที ไม่เกินฐาน + 6 (ทุน 2 · ข้อมูลคำขอ 1–2 · ที่ถือ 1 · แถวคำขอ 1)", async () => { needSetup(); const p = await supProd(); await mkCost(p, { net: 60_000 }); const w = { web: { supplierSale: grant("WEB") }, ctr: { supplierSale: grant("COUNTER") } }; await measure(p, w); const m = await measure(p, w); console.log(`      ℹ️ วัดได้ ${fmt(m)}`); ok(m.holdPublic <= OWN_SQL.holdPublic && m.confirmPublic <= OWN_SQL.confirmPublic + 6 && m.bookNow <= OWN_SQL.bookNow + 6, fmt(m)); });
  groupLine("O");

  // ═══════════════ I แยกร้าน + ข้อคงที่ ═══════════════
  section("I", "แยกร้าน/หน่วย · ข้อคงที่ท้ายชุด");
  await sS("I-1", "ร้านอื่น: ร้าน ข ถือธงจริงแต่ขายสินค้าของร้าน ก ⇒ NOT_FOUND ไม่เขียนทั้งสองร้าน · ผู้ให้บริการของร้านอื่นผูกในสินค้า (ข้อมูลเสีย) ⇒ ไม่ขาย ไม่มีคำขอ", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const n0 = await counts(); const l = line({ p, dep: d }); const v = await qv(SC(), [l]); const r = await bookNow(SC({ tenant: tB, unit: uB, actor: { kind: "STAFF", userId: U.ob } }), [{ ...l, unitId: uB }], "PAY_LATER", C(), { q0: v }); failR(r, "NOT_FOUND", "ข้ามร้าน"); await noWrite(d, n0, "ข้ามร้าน");
    const bad = await mkProd({ sup: await mkSup({ t: tB }) }); const d2 = await mkDep(bad); const n1a = await counts(); const x = await bookNow(SC(), [line({ p: bad, dep: d2 })], "PAY_LATER", C()); ok(x.ok === false, `ผู้ให้บริการร้านอื่น ${fmt(x)}`); await noWrite(d2, n1a, "ผู้ให้บริการร้านอื่น");
  });
  await sS("I-2", "ข้อคงที่ทั้งชุด: การจองสินค้าผู้ให้บริการทุกใบมีคำขอ 1 แถวและก้อน supplier · คำขอทุกแถวมีการจองจริงและผู้ให้บริการตรงก้อน · held ของทุกรอบ = Σ ที่ถือ ACTIVE", async () => {
    needSetup(); eq(await n1(`SELECT count(*)::int AS n FROM "TripBooking" b JOIN "TripProduct" p ON p.id = b."productId" WHERE b."tenantId" = $1 AND p."sourceKind" = 'SUPPLIER' AND ((SELECT count(*) FROM "TripSupplierRequest" r WHERE r."bookingId" = b.id) <> 1 OR b."policySnapshot"->'supplier' IS NULL)`, [tA]), 0, "การจองไร้คำขอ");
    eq(await n1(`SELECT count(*)::int AS n FROM "TripSupplierRequest" r LEFT JOIN "TripBooking" b ON b.id = r."bookingId" AND b."tenantId" = r."tenantId" WHERE r."tenantId" = $1 AND (b.id IS NULL OR b."policySnapshot"->'supplier'->>'supplierId' IS DISTINCT FROM r."supplierId")`, [tA]), 0, "คำขอกำพร้า/ผิดคน");
    eq(await n1(`SELECT count(*)::int AS n FROM "TripDeparture" d WHERE d."tenantId" = $1 AND d.held <> (SELECT COALESCE(sum(h."qtyPublic" + h."qtyAllot"), 0) FROM "TripHold" h WHERE h."departureId" = d.id AND h.status = 'ACTIVE')`, [tA]), 0, "held"); ok((await nT("TripSupplierRequest")) >= 15, "คำขอน้อยผิดปกติ");
  });
  groupLine("I");

  // ═══════════════ F โครงสร้าง ═══════════════
  section("F", "โครงสร้าง (grep)");
  const srcFiles = () => walk(join(ROOT, "src")).map((f) => ({ rel: relative(ROOT, f).replace(/\\/g, "/"), src: readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "") }));
  await sE("F-1", "fitness: มีเส้น trips→supplier · ไม่มี supplier→trips · ไฟล์ trips ที่ import โมดูล supplier มีเฉพาะ trips/supplier-*.ts · ผู้เรียก supplierCostRowsForSale นอกโมดูล supplier = ไฟล์เดียว", () => {
    const f = srcOf("scripts/fitness.mts"); ok(/"trips→supplier"/.test(f) && !/"supplier→trips"/.test(f), "เส้น"); const fs = srcFiles().filter((x) => x.rel.startsWith("src/lib/modules/trips/")); const imp = fs.filter((x) => /["'](@\/lib\/modules\/supplier|\.\.\/supplier)["'/]/.test(x.src)).map((x) => x.rel); eq(imp.filter((x) => !/\/trips\/supplier-[\w-]+\.ts$/.test(x)), [], "ไฟล์นอกรายการ"); ok(imp.length >= 1, "ไม่มีผู้ใช้");
    eq(srcFiles().filter((x) => !x.rel.startsWith("src/lib/modules/supplier/") && /\bsupplierCostRowsForSale\(/.test(x.src)).length, 1, "ผู้เรียกตัวอ่านทุน");
  });
  await sS("F-2", "ยังไม่มีใครเปิดขาย: ไม่มีไฟล์ใดใน src/ ออกธง (supplierSaleGrant นอกไฟล์นิยาม) · facade trips/index.ts และ public.ts ไม่ส่งออกตัวออกธง · server action ไม่เอ่ยถึงธง", () => {
    const bad = srcFiles().filter((x) => x.rel !== "src/lib/modules/trips/supplier-sale.ts" && /\bsupplierSaleGrant\b/.test(x.src)).map((x) => x.rel); eq(bad, [], "ผู้ออกธง"); eq(srcFiles().filter((x) => /supplierSale\b/.test(x.src) && !/^src\/lib\/modules\/trips\/(booking|capacity|capacity-core|capacity-service|products|supplier-sale)\.ts$/.test(x.rel)).map((x) => x.rel), [], "ผู้เอ่ยถึงธง");
  });
  await st("F-3", "ด่านเดิมยังอยู่ครบ: publishProduct ปฏิเสธ SUPPLIER · รับเงินช้าส่ง forSale อย่างเดียว · joinWaitlist/offerNext กรอง · โควตาเอเจนซี่ 3 จุด · ชุดนี้ไม่มี migration ใหม่ของคำขอ", () => {
    const s = (f: string) => srcOf(`src/lib/modules/${f}`); ok(/row\?\.sourceKind === "SUPPLIER"\) return fail/.test(s("trips/products.ts")), "publish"); ok(/opts\?\.forSale && p\.sourceKind === "SUPPLIER"/.test(s("trips/products.ts")), "ด่านกลาง"); const lp = s("trips/late-payment.ts").split("\n").find((l) => /await assertProductSellableInTx\(/.test(l)) ?? ""; ok(/\{ forSale: true \}/.test(lp), "late-payment");
    ok((s("trips/capacity.ts").match(/"sourceKind" (=|<>) '(SUPPLIER|OWN)'/g) ?? []).length >= 2, "รายการรอ"); eq((s("agency/allotment.ts").match(/await supplierProductInTx\(/g) ?? []).length, 3, "โควตา");
  });
  groupLine("F");

  if (NET.length) record("E-NET", "ไม่มีเครือข่ายออก", "FAIL", NET.slice(0, 5).join(" · "));
  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : cks.some((c) => c.res === "NOTBUILT") ? 2 : 0;
} catch (e) {
  console.log(`\n💥 ${LABEL} ล้มกลางทาง: ${errMsg(e)}`);
  exitCode = 1;
} finally {
  try { await cleanupTenants(tenantIds); await cleanupGlobal(); for (const t of tenantIds) await pool.query(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, [`%${t}%`]); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  const left = await n1(`SELECT ((SELECT count(*) FROM "Tenant" WHERE slug LIKE $1) + (SELECT count(*) FROM "TripSupplierRequest" WHERE "tenantId" LIKE 's12a2a%'))::int AS n`, [`${SLUG}%`]).catch(() => -1);
  console.log(`  🧹 ร้านชั่วคราว/คำขอเหลือ ${left}`);
  try { await qcPrisma.$disconnect(); } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, { pass: number; total: number; notBuilt: number }> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const x = (groupsOut[g] ??= { pass: 0, total: 0, notBuilt: 0 }); x.total++; if (c.res === "PASS") x.pass++; if (c.res === "NOTBUILT") x.notBuilt++; }
console.log(`\n${LABEL}: ผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ล้ม ${by("FAIL").length}${PREPASS.length ? ` · ผลตรงแล้วแต่รอโค้ด ${PREPASS.join(",")}` : ""}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), prepass: PREPASS, groups: groupsOut })}`);
process.exit(exitCode);
