// QC — TRIPS S1.2 รอบ a2b (เต็ม · เงิน/ที่นั่ง) = วงจรชีวิตของการจองที่รอผู้ให้บริการ: ตอบ · ร้านบันทึกแทน · รอบใหม่ · ปิดคำขอทุกทางที่การจองหลุด · เลื่อนงวด · กันแก้เวลารอบ · แข่งกันทุกคู่
// oracle ของผู้เขียนข้อสอบรอบ 0 (เขียนก่อนมีโค้ด) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes ⇒ ผู้คุมตัดสิน ORACLE-EDIT)
// สัญญา: ledger/trips-briefs/S1.2-current.md (รอบ a2b) · ที่มา S1.2.md ร่าง 2 §2 §2.2 §3 · S1.2-review.md M1 M3 M4 M6 M8 M11 §4 · มติผู้ตรวจโค้ด a2a (m1 m4 m5 + ข้อตรึง 3 ข้อ + G-7)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-s1.2a2b.mts
//
// กลุ่ม: PC ตัวควบคุม · R ตอบทางลิงก์ · V ร้านบันทึกแทน · N ส่งรอบใหม่ · D เลื่อนงวด · K ปิดคำขอทุกทาง · U เส้นเดิมที่ต้องปฏิเสธ · M เวลาออกแทรก (m1) · P เงินหลังยืนยัน = ร้านเอง · X แข่งกัน · L ลำดับล็อก · O ร้านเอง +0 · T ข้อตรึงของ a2a · I ข้อคงที่ · F โครงสร้าง
// 🔴 NOTBUILT ตามธงต่อชิ้น: RSP REC RSN (trips/supplier-booking.ts) · CLO (มีผู้เรียก closeRequestsInTx ใน trips) · USE TIM OPN (รหัสปฏิเสธใน booking.ts / departures.ts) — ธงเท็จ ⇒ 🚧 เสมอ · ฟิกซ์เจอร์ล้ม = FAIL เสมอ
// 🔴 ร้านชั่วคราว slug `trips-s12a2b-*` ลบใน finally + กวาดค้างตอนเริ่ม · ไม่แตะ seed · ไม่รัน migration · ไม่ยิงเครือข่าย (กับดัก fetch/dns)
// 🔴 งานหมดเวลาตอบ (a3) ยังไม่มี ⇒ ชุดนี้จำลองด้วย casRequestInTx(SYSTEM → EXPIRED) ในธุรกรรมของตัวเอง (แตะ 2g อย่างเดียวแบบที่ a3 จะทำ)
// 🔴 การแข่งกันบังคับลำดับด้วยตัวขวางล็อก (ผู้รอยืนยันด้วย pg_blocking_pids) ทั้งสองลำดับ + รอบสุ่มจังหวะที่นับ deadlock ของฐาน
//
// ═══ ตัวกลายพันธุ์ที่ต้องจับ (พิสูจน์กับโค้ดอ้างอิงนอก repo แล้ว 36 ตัว · ผู้คุมพิสูจน์ซ้ำหลังสร้าง) ═══
//  MU-1 เวลาจ่ายจากค่าตั้งสด ⇒ R-2 · MU-2 จ่ายทีหลังไปรอจ่าย ⇒ R-3 D-2 · MU-3 ยอดตอนจอง 0 ไปรอจ่าย ⇒ R-4 · MU-4 ไม่เลื่อนงวด ⇒ D-1 D-2 · MU-5 เลื่อนเฉพาะ HOLD ⇒ D-2 · MU-6 ทับทุกงวด (ไม่ใช่ GREATEST) ⇒ D-2
//  MU-7 ลิงก์ไม่มีเส้นตาย ⇒ R-7 · MU-8 เหตุปฏิเสธไม่ชัด ⇒ R-5 · MU-9 กดซ้ำไม่คืนผลเดิม ⇒ R-10 V-5 X-4 · MU-10 กลับคำถือเป็นผลเดิม ⇒ R-10 X-3 · MU-11 ร้านแทนไม่ตรวจสิทธิ์ ⇒ V-4 · MU-12 ล็อกการจองก่อนรอบ ⇒ L-1
//  MU-13 กวาดไม่ปิดคำขอ ⇒ K-2 K-3 K-7 X-1 X-10 · MU-14 ยกเลิกไม่ปิด ⇒ K-1 K-4 X-2 · MU-15 ยกเลิกรอบปิดเฉพาะที่ยังไม่จ่าย ⇒ K-6 · MU-16 โอนคืนไม่ปิด ⇒ K-5 · MU-17 ร้านเองมีคำสั่งเพิ่ม ⇒ O-1 · MU-18 ปุ่มปฏิเสธเดิมใช้ได้ ⇒ U-1
//  MU-19 กันเวลาเฉพาะ PENDING ⇒ U-4 X-12 · MU-20 ไม่เทียบเวลาออก (m1) ⇒ M-1 · MU-21 รอบใหม่ไม่ต่ออายุ ⇒ N-1 X-7 · MU-22 รอบใหม่บนที่ถือหมด ⇒ N-3 · MU-23 ย้ายรอบไม่กัน / MU-24 ยังเสนอย้าย ⇒ U-2 · MU-25 ชื่อผู้ตอบลง audit ⇒ R-13
//  MU-26 ปิดคำขอก่อนล็อกรอบ ⇒ L-4 · MU-27 ล็อกคำขอก่อนรอบ ⇒ L-1 L-3 · MU-28 ยืนยันบนที่ถือหมดเวลา ⇒ R-12 · MU-29 ออกธงใน src / MU-32 เส้นตอบหลุด facade ⇒ F-1 · MU-30 ปฏิเสธบันทึกเป็นยกเลิก ⇒ R-5 · MU-31 ด่านเวลาโดนร้านเอง ⇒ M-2
//  MU-33 รอบใหม่ใช้เวลาจ่ายเดิม ⇒ N-1 · MU-34 ยืนยันแล้วไม่เปลี่ยนเวลาที่ถือ ⇒ R-1 X-10 · MU-35 ปฏิเสธไม่ส่ง event ⇒ R-5 · MU-36 ไม่บังคับหลักฐาน ⇒ V-3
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

const LABEL = "qc-trips-s1.2a2b";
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
const rid = (p: string) => `s12a2b${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-s12a2b-", EMAIL_PREFIX = "trips-s12a2b-", IDN_MARK = "QC-S12A2B";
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
const pad = (n: number, w: number) => String(n).padStart(w, "0");/** งบ SQL ของสินค้าร้านเองบนเส้นที่ a2b แตะ — วัดจากโค้ด 54c478fcb (ก่อนมีรอบนี้) บนฐาน QC เลน 3 · รอบ a2b ต้องเท่าเดิมทุกตัว (+0) */
const OWN_SQL = { confirmPublic: 71, bookNow: 86, cancelHold: 23, approve: 18, reject: 22, sweep: 11, cancelDeparture: 28, updateDeparture: 9, refundExecute: 32, pay: 27 };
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
  const SB = await tryImport("@/lib/modules/trips/supplier-booking"), SUP = await tryImport("@/lib/modules/supplier");
  // ── ธง "สร้างแล้ว" ต่อชิ้น (เท็จ ⇒ 🚧 ไม่ใช่ FAIL) ──
  const tripsSrc = walk(join(ROOT, "src/lib/modules/trips")).map((f) => ({ rel: relative(ROOT, f).replace(/\\/g, "/"), src: readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "") }));
  const F = {
    RSP: typeof SB.mod?.respondSupplierRequestByLink === "function",
    REC: typeof SB.mod?.recordSupplierAnswer === "function",
    RSN: typeof SB.mod?.resendSupplierRequest === "function",
    CLO: tripsSrc.some((x) => /\bcloseRequestsInTx\(/.test(x.src)),
    USE: srcOf("src/lib/modules/trips/booking.ts").includes("SUPPLIER_REQUEST_USE_RESPOND"),
    TIM: srcOf("src/lib/modules/trips/booking.ts").includes("DEPARTURE_TIME_CHANGED"),
    OPN: srcOf("src/lib/modules/trips/departures.ts").includes("SUPPLIER_REQUEST_OPEN"),
  };
  console.log(`  ℹ️ สถานะ a2b: ${Object.entries(F).map(([k, v]) => `${k} ${v}`).join(" · ")}`);
  const on = (...ks: (keyof typeof F)[]) => (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, () => ks.every((k) => F[k]));
  const sR = on("RSP"), sV = on("REC"), sN = on("RSN", "RSP", "REC"), sC = on("CLO"), sCR = on("CLO", "RSP"), sCV = on("CLO", "RSP", "REC"), sU = on("USE"), sT = on("TIM"), sO = on("OPN"), sOR = on("OPN", "RSP", "CLO"), sAll = on("RSP", "REC", "RSN", "CLO", "USE", "TIM", "OPN");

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
    await insertRow(pool, "User", { id: uid, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ S1.2a2b ${tag}`, updatedAt: new Date() });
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
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow(pool, "Tenant", { id, name: `ทดสอบ S1.2a2b ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, updatedAt: new Date() }); tenantIds.push(id); }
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

  // ── ผู้ตอบ / งานจำลอง ──
  const WHO = `กัปตันเอก ${hex(4)}`, EVID = `โทรคุยกับคุณเอก ${hex(4)} 10:05 น.`, REFNO = `AQ-${hex(3)}`;
  const tdb = (t = tA, u = uA) => (DBI.mod?.tenantDb as AnyFn)({ tenantId: t, unitId: u }) as { $transaction: AnyFn };
  const reqOf = async (id: string) => (await reqsOf(id))[0] ?? {};
  type AO = { now?: Date; v?: number; name?: unknown; reason?: unknown; note?: unknown; reference?: unknown; t?: string; u?: string; who?: string; req?: string };
  const ansInput = (answer: unknown, v: number, o: AO, note?: string): Rec => ({ answer, name: "name" in o ? o.name : WHO, expectedVersion: v, ...(answer === "DECLINE" ? { reason: "reason" in o ? o.reason : "FULL" } : "reason" in o ? { reason: o.reason } : {}), ...(o.reference !== undefined ? { reference: o.reference } : {}), ...("note" in o ? (o.note === undefined ? {} : { note: o.note }) : note ? { note } : {}) });
  /** ผู้ถือลิงก์กด (a4 ตรวจ token แล้วจึงเรียก) — ค่าเริ่ม ณ +1 ชม. ด้วยรุ่นที่หน้าเห็น */
  const link = async (id: string, answer: unknown, o: AO = {}) => { const r = await reqOf(id); return call(SB.mod?.respondSupplierRequestByLink, "respondSupplierRequestByLink", { tenantId: o.t ?? tA, unitId: o.u ?? uA, requestId: o.req ?? r.id }, ansInput(answer, o.v ?? num(r.version), o), { now: o.now ?? plus(HOUR) }); };
  /** ร้านบันทึกแทน (สิทธิ์ตรวจในบริการจาก membership) */
  const byStaff = async (id: string, answer: unknown, o: AO = {}) => { const r = await reqOf(id); return call(SB.mod?.recordSupplierAnswer, "recordSupplierAnswer", o.who ? cx(o.who) : { tenantId: o.t ?? tA, actorUserId: U.oa }, { unitId: o.u ?? uA, requestId: o.req ?? r.id, ...ansInput(answer, o.v ?? num(r.version), o, EVID) }, { now: o.now ?? plus(HOUR) }); };
  const resend = async (id: string, o: AO = {}) => { const r = await reqOf(id); return call(SB.mod?.resendSupplierRequest, "resendSupplierRequest", o.who ? cx(o.who) : { tenantId: o.t ?? tA, actorUserId: U.oa }, { unitId: o.u ?? uA, requestId: o.req ?? r.id, expectedVersion: o.v ?? num(r.version) }, { now: o.now ?? plus(25 * HOUR) }); };
  /** งานหมดเวลาตอบของ a3 (จำลอง): 2g แถวเดียวในธุรกรรมของตัวเอง */
  const timeoutJob = async (id: string, now: Date) => { const r = await reqOf(id); return call(async () => ({ ok: true, value: await tdb().$transaction(async (tx: unknown) => (SUP.mod?.casRequestInTx as AnyFn)(tx, { tenantId: tA, unitId: uA }, { requestId: r.id, actor: "SYSTEM", to: "EXPIRED", expectedVersion: num(r.version), now })) }), "casRequestInTx"); };
  const expireReq = async (id: string, now = plus(24 * HOUR)) => { const x = await timeoutJob(id, now); if (x.ok !== true) throw new FixFail(`งานหมดเวลาจำลอง ${fmt(x)}`); };
  const code = (r: Rec) => (r.ok === true ? "OK" : `${String(r.code ?? r.e)}${R(r.details).reason ? `/${String(R(r.details).reason)}` : ""}`);
  /** ภาพรวมของการจอง: [การจอง, ที่ถือ, จุดประสงค์, คำขอ, cancelNotice] */
  const S5 = async (id: string) => { const b = await bkRow(id), h = await holdOf(id), r = await reqOf(id); return [b.status, h.status, h.purpose, r.status, r.cancelNotice ?? null]; };
  const events = async (id: string, type: string) => n1(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1 AND type = $2 AND payload->>'bookingId' = $3`, [tA, type, id]);
  const dues = async (id: string) => q<Rec>(`SELECT seq, kind, "amountSatang", "vatableSatang", "passThroughSatang", "paidSatang", status, "dueAt" FROM "TripPaymentDue" WHERE "bookingId" = $1 ORDER BY seq`, [id]);
  const money = async (id: string) => [await n1(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "bookingId" = $1`, [id]), await n1(`SELECT count(*)::int AS n FROM "TripRefundRequest" WHERE "bookingId" = $1`, [id])];
  const shopCancel = (id: string, o: { now?: Date; key?: string } = {}) => tr("cancelTripBooking", SC({ now: o.now ?? plus(2 * HOUR) }), { bookingId: id, mode: "EXECUTE", reason: "ลูกค้าโทรมาขอยกเลิก", reasonKind: "CUSTOMER", idempotencyKey: o.key ?? `cx${hex(6)}` });
  const selfCancel = async (x: { id: string; ref: Rec }, now: Date) => { const token = String(x.ref.publicToken); return tr("cancelTripBooking", PUB(now), { bookingId: x.id, mode: "EXECUTE", reason: "ลูกค้ายกเลิกเองผ่านลิงก์การจอง", reasonKind: "CUSTOMER", idempotencyKey: `sc${hex(8)}` }, { publicSelf: { bookingId: x.id, tokenHash: createHash("sha256").update(token).digest("hex"), expectedVersion: num((await bkRow(x.id)).version) } }); };
  const depV = async (d: string) => num((await q(`SELECT version FROM "TripDeparture" WHERE id = $1`, [d]))[0]?.version);
  const cancelDep = async (d: string, sold: number, now = plus(2 * HOUR), v?: number) => tr("cancelDepartureWithBookings", cx("oa"), { unitId: uA, departureId: d, expectedVersion: v ?? (await depV(d)), kind: "EXTERNAL", reason: "คลื่นลมแรงเกินเกณฑ์ปลอดภัย", confirmBookings: sold, idempotencyKey: `dc${hex(8)}` }, { now });
  const moveTime = (d: string, min = 700, now = plus(HOUR)) => tr("updateDeparture", cx("oa"), { unitId: uA, departureId: d, departTimeMin: min, confirm: true }, { now });
  const pay = (id: string, amount: number, now: Date, more: Rec = {}) => tr("recordTripPayment", SC({ now }), { bookingId: id, amountSatang: amount, tender: "CASH", idempotencyKey: `pay${hex(6)}`, ...more });
  const staffReq = async (p: Prod, dep: string, m: "PAY_LATER" | "PAY_NOW", a = 2) => String(ref0(await bookNow(SC(), [line({ p, dep, a })], m, C()), `จองหน้าร้าน ${m}`).bookingId);
  /** การจองเว็บที่ผู้ให้บริการยืนยันแล้ว ณ +1 ชม. ⇒ HOLD จ่ายได้ถึง +25 ชม. */
  const confirmed = async (p: Prod, d: string, a = 2) => { const x = await webRequest({ p, dep: d, a }); okR(await link(x.id, "CONFIRM"), "ผู้ให้บริการยืนยัน"); return x; };
  const refundAll = async (id: string, now: Date) => { const c0 = okR(await shopCancel(id, { now }), "ยื่นยกเลิก"); const rid0 = String(R(c0.value).requestId); if (R(c0.value).status === "QUOTED") okR(await tr("decideTripRefund", SC({ now }), { requestId: rid0, decision: "APPROVE", idempotencyKey: `d${hex(6)}` }), "อนุมัติ"); return rid0; };
  const execRefund = (rq: string, now: Date) => tr("executeTripRefund", SC({ now }), { requestId: rq, idempotencyKey: `x${hex(6)}`, bankTender: "TRANSFER", reference: `RF${hex(4)}` });
  try { if (!setupErr) await setS(tA, "oa", [unitSet(uA, "payments.receiver", { promptpayId: "0812345678", displayName: "ร้านทดสอบ S1.2a2b" }), unitSet(uA, "trips.cancel.autoApproveUpTo", 100_000_000)]); } catch (e) { setupErr = `ค่าตั้งเพิ่ม: ${errMsg(e)}`; }
  try { if (!setupErr) { const base = Object.fromEntries(["trips.booking.view", "trips.booking.create", "trips.booking.edit", "trips.booking.cancel", "trips.payment.record", "trips.departure.view"].map((k) => [k, true])); await mkUser("noapr", tA, "STAFF", [uA], base); await mkUser("apr", tA, "STAFF", [uA], { "trips.booking.approve": true }); await mkUser("other", tA, "STAFF", [rid("ux")], { "trips.booking.approve": true }); } } catch (e) { setupErr = `ผู้ใช้เพิ่ม: ${errMsg(e)}`; }

  // ═══════════════ PC ═══════════════
  section("PC", "ตัวควบคุม (เขียวตั้งแต่รอบ 0)");
  await st("PC-1", "โมดูลที่ข้อสอบใช้โหลดได้ · ร้านชั่วคราวตั้งได้ · ฐานมีคอลัมน์ครบ (ไม่ต้องมี migration ในรอบนี้)", async () => { needSetup(); eq((await cols("TripSupplierRequest")).length, 32, "คอลัมน์"); ok(TR && SALE.mod && SUP.mod && DBI.mod && SETI.mod && PUBB.mod && BOOKP.mod, [TRI, SALE, SUP, DBI, SETI, PUBB, BOOKP].map((x) => x.err).join(" ").slice(0, 300)); });
  await st("PC-2", "ฐาน a2a ใช้ได้: คำขอเว็บ ⇒ PENDING · ที่ถือ SUPPLIER_REQUEST · คำขอ DRAFT · มีก้อน supplier", async () => { needSetup(); const p = await supProd(); const x = await webRequest({ p, dep: await mkDep(p) }); eq(await S5(x.id), ["PENDING", "ACTIVE", "SUPPLIER_REQUEST", "DRAFT", null], "สถานะ"); ok(R(R((await bkRow(x.id)).policySnapshot).supplier).supplierId === p.sup, "ก้อน"); });
  await st("PC-3", "เส้นเดิมของร้านเองยังทำงาน: SHOP_CONFIRMS ⇒ PENDING → อนุมัติ ⇒ HOLD · ปฏิเสธ ⇒ CANCELLED (ตัวเทียบของกลุ่ม U)", async () => {
    needSetup(); const p = await mkProd(); const d = await mkDep(p); await setS(tA, "oa", [prodSet(p.id, "trips.sell.confirmMode", "SHOP_CONFIRMS")]); const go = async (decision: string) => { const h = await holdT(PUB(), [line({ p, dep: d })]); okR(h.r, "ถือ"); const id = String(ref0(await confirmT(h), "ยืนยัน").bookingId); return R(okR(await tr("approveTripBooking", SC(), { bookingId: id, expectedVersion: 0, decision, reason: "ทดสอบ" }), decision).value).status; }; eq([await go("APPROVE"), await go("REJECT")], ["HOLD", "CANCELLED"], "ผล");
  });
  await st("PC-4", "ตัวนับ SQL เห็นคำสั่งของแอป · งานหมดเวลาจำลองเปลี่ยนแถวคำขอได้โดยการจองไม่ขยับ", async () => { needSetup(); const p = await supProd(); const x = await webRequest({ p, dep: await mkDep(p) }); const n = await countSql(async () => { await tr("getTripBooking", SC(), { bookingId: x.id }); }); ok(n >= 1, `นับได้ ${n}`); await expireReq(x.id); eq((await S5(x.id)).slice(0, 4), ["PENDING", "ACTIVE", "SUPPLIER_REQUEST", "EXPIRED"], "หลังงาน"); });
  groupLine("PC");

  // ═══════════════ R ตอบทางลิงก์ ═══════════════
  section("R", "ผู้ให้บริการตอบ ⇒ ผลต่อการจอง/ที่ถือ/งวดในธุรกรรมเดียว");
  await sR("R-1", "ยืนยัน (เว็บ ต้องจ่ายมัดจำ) ⇒ PENDING→HOLD · ที่ถือ PAYMENT หมด ณ ตอนยืนยัน + 24 ชม. · held เท่าเดิม · คำขอ CONFIRMED version+1 · ยังไม่มีเงิน/event confirmed · ผลที่คืนครบ", async () => {
    needSetup(); const p = await supProd(); await mkCost(p, { net: 60_000 }); const d = await mkDep(p); const x = await webRequest({ p, dep: d, a: 2, c: 1 }); const s0 = JSON.stringify((await bkRow(x.id)).policySnapshot); const r = okR(await link(x.id, "CONFIRM", { reference: REFNO }), "ยืนยัน"); const until = plus(25 * HOUR).toISOString();
    eq(await S5(x.id), ["HOLD", "ACTIVE", "PAYMENT", "CONFIRMED", null], "สถานะ"); eq([iso((await holdOf(x.id)).expiresAt), await depCounters(d), num((await bkRow(x.id)).version), JSON.stringify((await bkRow(x.id)).policySnapshot) === s0], [until, [0, 3], 1, true], "ที่ถือ/ตัวนับ/รุ่น/snapshot");
    const q0 = await reqOf(x.id); eq([q0.respondedVia, q0.respondedById, q0.respondedName, q0.confirmationRef, iso(q0.respondedAt), num(q0.version), q0.declineReason], ["LINK", null, WHO, REFNO, plus(HOUR).toISOString(), 1, null], "คำขอ"); eq([await money(x.id), await events(x.id, "trips.booking.confirmed")], [[0, 0], 0], "เงิน/event");
    const v = R(r.value); eq([v.requestId, v.bookingId, v.requestStatus, v.requestVersion, v.bookingStatus, v.payUntil, v.replayed], [q0.id, x.id, "CONFIRMED", 1, "HOLD", until, false], "ผล");
  });
  await sR("R-2", "เวลาจ่ายจากแถวคำขอ (payHours ตอนส่ง) ไม่ใช่ค่าตั้งสด · หนีบที่เวลาออก", async () => {
    needSetup(); const p = await supProd(); await setS(tA, "oa", [prodSet(p.id, "trips.supplier.payHours", 48)]); const x = await webRequest({ p, dep: await mkDep(p) }); await setS(tA, "oa", [prodSet(p.id, "trips.supplier.payHours", 3)]); okR(await link(x.id, "CONFIRM"), "ยืนยัน"); eq(iso((await holdOf(x.id)).expiresAt), plus(49 * HOUR).toISOString(), "48 ชม."); const s = plus(10 * HOUR); const p2 = await supProd(); const y = await webRequest({ p: p2, dep: await mkDep(p2, { startsAt: s }) }); okR(await link(y.id, "CONFIRM"), "ยืนยัน 10 ชม."); eq(iso((await holdOf(y.id)).expiresAt), s.toISOString(), "หนีบเวลาออก");
  });
  await sR("R-3", "พนักงานเลือกจ่ายทีหลัง (PAY_LATER) แล้วผู้ให้บริการยืนยัน ⇒ CONFIRMED แม้ยอดตอนจอง > 0 · ที่นั่งขายแล้ว · event confirmed 1 · payUntil เป็น null หรือเวลา", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const id = await staffReq(p, d, "PAY_LATER"); okR(await link(id, "CONFIRM"), "ยืนยัน"); const s = await S5(id); eq([s[0], s[1], s[3], await depCounters(d), await events(id, "trips.booking.confirmed")], ["CONFIRMED", "CONVERTED", "CONFIRMED", [2, 0], 1], "ผล"); ok((await dues(id)).length > 0, "ไม่มีงวด");
  });
  await sR("R-4", "ยอดตอนจอง = 0 (มัดจำ 0% · จ่ายก่อนเดินทาง) ⇒ ยืนยันแล้ว CONFIRMED ขายแล้ว — เท่าการจองร้านเองแบบเดียวกัน", async () => {
    needSetup(); const o = await mkProd(), p = await supProd(); await setS(tA, "oa", [prodSet(o.id, "trips.pay.depositPct", 0), prodSet(p.id, "trips.pay.depositPct", 0)]); const h = await holdT(PUB(), [line({ p: o, dep: await mkDep(o) })]); okR(h.r, "ถือ"); const c0 = ref0(await confirmT(h), "ร้านเอง"); if (c0.status !== "CONFIRMED") throw new FixFail(`ร้านเอง ${String(c0.status)}`); const d = await mkDep(p); const x = await webRequest({ p, dep: d }); okR(await link(x.id, "CONFIRM"), "ยืนยัน"); eq([(await bkRow(x.id)).status, await depCounters(d)], ["CONFIRMED", [2, 0]], "ผล");
  });
  await sR("R-5", "ปฏิเสธ (เต็ม) ⇒ การจอง CANCELLED เหตุ SUPPLIER_DECLINED ทันที · ที่ถือปล่อย ที่นั่งคืน · คำขอ DECLINED + เหตุ · ไม่มีคำขอคืนเงิน/แถวเงิน · event cancelled 1 · cancelNotice ว่าง", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const x = await webRequest({ p, dep: d }); const r = okR(await link(x.id, "DECLINE", { reason: "FULL", note: "เรือเต็มแล้ว" }), "ปฏิเสธ"); eq(await S5(x.id), ["CANCELLED", "RELEASED", "SUPPLIER_REQUEST", "DECLINED", null], "สถานะ"); const b = await bkRow(x.id), q0 = await reqOf(x.id);
    eq([b.cancelReason, await depCounters(d), await money(x.id), await events(x.id, "trips.booking.cancelled"), q0.declineReason, q0.responseNote, num(q0.version)], ["SUPPLIER_DECLINED", [0, 0], [0, 0], 1, "FULL", "เรือเต็มแล้ว", 1], "ผล"); eq([R(r.value).bookingStatus, R(r.value).payUntil], ["CANCELLED", null], "ผลที่คืน");
  });
  await sR("R-6", "ปฏิเสธการจองที่ใช้โค้ดส่วนลด ⇒ สิทธิ์โค้ดคืนครั้งเดียว (usedCount กลับ) · ยืนยัน ⇒ สิทธิ์ยังใช้อยู่", async () => {
    needSetup(); const p = await supProd(); const pc = `QA${hex(3)}`.toUpperCase(); const rule = await insertRow(pool, "TripPriceRule", { id: rid("ru"), tenantId: tA, unitId: uA, productId: p.id, kind: "PROMO_CODE", code: pc, params: JSON.stringify({ kind: "PROMO_CODE", code: pc, discountBp: 1_000, maxUses: 10 }), priority: 0, active: true, usedCount: 0, updatedAt: new Date() }); const used = async () => num((await q(`SELECT "usedCount" FROM "TripPriceRule" WHERE id = $1`, [rule]))[0]?.usedCount);
    const go = async () => String(ref0(await bookNow(SC(), [line({ p, dep: await mkDep(p), extra: { promoCode: pc } })], "PAY_NOW", C()), "จอง").bookingId); const a = await go(), b = await go(); eq(await used(), 2, "ใช้ 2"); okR(await link(a, "DECLINE"), "ปฏิเสธ"); okR(await link(b, "CONFIRM"), "ยืนยัน"); eq(await used(), 1, "หลังตอบ"); await link(a, "DECLINE"); eq(await used(), 1, "ปฏิเสธซ้ำคืนซ้ำ");
  });
  await sR("R-7", "เส้นตายของลิงก์: 1 วินาทีก่อน respondBy ⇒ ได้ · ตรง respondBy ⇒ REQUEST_EXPIRED แม้งานหมดเวลายังไม่รัน (คำขอยัง DRAFT) · งานรันแล้ว ⇒ REQUEST_EXPIRED · การจองยัง PENDING ไม่เขียนอะไร", async () => {
    needSetup(); const p = await supProd(); const a = await webRequest({ p, dep: await mkDep(p) }), b = await webRequest({ p, dep: await mkDep(p) }); failR(await link(b.id, "CONFIRM", { now: plus(24 * HOUR) }), "REQUEST_EXPIRED", "ตรงเวลา"); failR(await link(b.id, "DECLINE", { now: plus(24 * HOUR) }), "REQUEST_EXPIRED", "ปฏิเสธตรงเวลา"); eq(await S5(b.id), ["PENDING", "ACTIVE", "SUPPLIER_REQUEST", "DRAFT", null], "ไม่เขียน"); await expireReq(b.id); failR(await link(b.id, "CONFIRM", { now: plus(24 * HOUR + MIN) }), "REQUEST_EXPIRED", "หลังงาน"); eq((await S5(b.id))[0], "PENDING", "การจองรอร้านตัดสิน"); okR(await link(a.id, "CONFIRM", { now: plus(24 * HOUR - 1_000) }), "1 วิก่อน");
  });
  await sR("R-8", "สินค้าถูกเก็บ · รอบปิดรับจอง · ผู้ให้บริการถูกเก็บ ระหว่างรอ ⇒ ยังยืนยันได้ (NQ4 — เส้นตอบไม่ล็อก/ไม่ตรวจสินค้า)", async () => {
    needSetup(); for (const [w, sql, by] of [["สินค้า", `UPDATE "TripProduct" SET status = 'ARCHIVED' WHERE id = $1`, "p"], ["รอบ", `UPDATE "TripDeparture" SET status = 'CLOSED' WHERE id = $1`, "d"], ["ผู้ให้บริการ", `UPDATE "TripSupplier" SET status = 'ARCHIVED' WHERE id = $1`, "s"]] as const) { const p = await supProd(); const d = await mkDep(p); const x = await webRequest({ p, dep: d }); await pool.query(sql, [by === "p" ? p.id : by === "d" ? d : p.sup]); okR(await link(x.id, "CONFIRM"), w); eq((await bkRow(x.id)).status, "HOLD", w); }
  });
  await sR("R-9", "อินพุตผิด ⇒ INVALID ไม่เขียน: ไม่มีชื่อ · ชื่อยาวเกิน · ปฏิเสธไม่มีเหตุ/เหตุนอกรายการ · ยืนยันพร้อมเหตุปฏิเสธ · คำตอบอื่น · ไม่มีรุ่น", async () => {
    needSetup(); const p = await supProd(); const x = await webRequest({ p, dep: await mkDep(p) }); for (const [w, a, o] of [["ไม่มีชื่อ", "CONFIRM", { name: "  " }], ["ชื่อยาว", "CONFIRM", { name: "ก".repeat(81) }], ["ไม่มีเหตุ", "DECLINE", { reason: undefined }], ["เหตุนอกรายการ", "DECLINE", { reason: "BECAUSE" }], ["ยืนยัน+เหตุ", "CONFIRM", { reason: "FULL" }], ["คำตอบอื่น", "MAYBE", {}], ["รุ่นเสีย", "CONFIRM", { v: Number.NaN }]] as [string, string, AO][]) failR(await link(x.id, a, o), "INVALID", w);
    eq(await S5(x.id), ["PENDING", "ACTIVE", "SUPPLIER_REQUEST", "DRAFT", null], "ไม่เขียน"); eq(num((await reqOf(x.id)).version), 0, "รุ่น");
  });
  await sR("R-10", "กดซ้ำ: คำตอบเดิม ⇒ ผลเดิม replayed:true ไม่เขียน/ไม่มี event ซ้ำ · คำตอบตรงข้าม ⇒ ALREADY_ANSWERED {current} ทั้งสองทิศ", async () => {
    needSetup(); const p = await supProd(); const a = await webRequest({ p, dep: await mkDep(p) }), b = await webRequest({ p, dep: await mkDep(p) }); okR(await link(a.id, "CONFIRM"), "ยืนยัน"); okR(await link(b.id, "DECLINE"), "ปฏิเสธ"); const snap = async () => [await bkRow(a.id), await reqOf(a.id), await holdOf(a.id), await bkRow(b.id), await reqOf(b.id), await nT("OutboxEvent"), await nT("AuditLog")]; const s0 = await snap();
    for (const v of [0, 1]) { const r1 = okR(await link(a.id, "CONFIRM", { v, now: plus(2 * HOUR) }), `ซ้ำ v${v}`), r2 = okR(await link(b.id, "DECLINE", { v, now: plus(2 * HOUR) }), `ปฏิเสธซ้ำ v${v}`); eq([R(r1.value).replayed, R(r1.value).requestStatus, R(r2.value).replayed, R(r2.value).requestStatus], [true, "CONFIRMED", true, "DECLINED"], "ผลซ้ำ"); }
    eq(R(failR(await link(a.id, "DECLINE"), "ALREADY_ANSWERED", "กลับคำ 1").details).current, "CONFIRMED", "current"); eq(R(failR(await link(b.id, "CONFIRM"), "ALREADY_ANSWERED", "กลับคำ 2").details).current, "DECLINED", "current"); eq(await snap(), s0, "มีการเขียน");
  });
  await sR("R-11", "หน้าเก่า: ร้านออกลิงก์ใหม่ (version ขยับ) แล้วกดด้วยรุ่นเดิม ⇒ STATE_CONFLICT ทั้งก้อน rollback (การจองยัง PENDING ที่ถือยัง SUPPLIER_REQUEST) · เปิดอ่าน/ส่งสำเร็จไม่ขยับรุ่น ⇒ กดได้", async () => {
    needSetup(); const p = await supProd(); const x = await webRequest({ p, dep: await mkDep(p) }); const id = (await reqOf(x.id)).id; const ref = { tenantId: tA, unitId: uA }; const S = SUP.mod ?? {}; const db = tdb(); await (S.rotateRequestToken as AnyFn)(db, ref, { requestId: id, expectedVersion: 0, now: plus(MIN) }); failR(await link(x.id, "CONFIRM", { v: 0 }), "STATE_CONFLICT", "รุ่นเก่า"); eq(await S5(x.id), ["PENDING", "ACTIVE", "SUPPLIER_REQUEST", "DRAFT", null], "rollback"); eq(iso((await holdOf(x.id)).expiresAt), plus(36 * HOUR).toISOString(), "เวลาที่ถือ");
    await (S.recordRequestSendResult as AnyFn)(db, ref, { requestId: id, round: 1, tokenSeq: 2, ok: true, now: plus(MIN) }); await (S.markRequestViewed as AnyFn)(db, ref, { requestId: id, now: plus(MIN) }); eq((await reqOf(x.id)).status, "VIEWED", "เปิดอ่าน"); okR(await link(x.id, "CONFIRM", { v: 1 }), "รุ่นที่หน้าเห็น");
  });
  await sR("R-12", "ที่ถือหมดแล้วแต่ตัวกวาดยังไม่รัน ⇒ ยืนยันไม่ได้ REQUEST_CLOSED (ร้าน/ลิงก์) ไม่เขียน · การจองจบแล้ว ⇒ REQUEST_CLOSED/REQUEST_EXPIRED", async () => {
    needSetup(); const p = await supProd(); const x = await webRequest({ p, dep: await mkDep(p) }); const s0 = [await bkRow(x.id), await reqOf(x.id), await holdOf(x.id)]; failR(await byStaff(x.id, "CONFIRM", { now: plus(36 * HOUR) }), "REQUEST_CLOSED", "ร้าน ณ หมดเวลา"); failR(await link(x.id, "CONFIRM", { now: plus(36 * HOUR) }), ["REQUEST_CLOSED", "REQUEST_EXPIRED"], "ลิงก์"); eq([await bkRow(x.id), await reqOf(x.id), await holdOf(x.id)], s0, "มีการเขียน"); await sweep(plus(36 * HOUR)); failR(await byStaff(x.id, "CONFIRM", { now: plus(36 * HOUR) }), "REQUEST_CLOSED", "หลังกวาด"); eq((await bkRow(x.id)).status, "EXPIRED", "ไม่ฟื้น");
  });
  await sR("R-13", "audit 1 แถวต่อคำตอบ: ผู้กระทำ SYSTEM + by SUPPLIER · ไม่มีชื่อผู้ตอบ/หมายเหตุ/เลขอ้างอิงใน audit และ outbox", async () => {
    needSetup(); const p = await supProd(); const x = await webRequest({ p, dep: await mkDep(p) }); okR(await link(x.id, "CONFIRM", { reference: REFNO, note: EVID }), "ยืนยัน"); const a = await q<Rec>(`SELECT "actorType", "actorId", "targetType", after FROM "AuditLog" WHERE "tenantId" = $1 AND "targetId" = $2 AND action = 'trips.supplier.respond'`, [tA, x.id]); eq(a.length, 1, "จำนวน"); eq([a[0]?.actorType, a[0]?.actorId, a[0]?.targetType, R(a[0]?.after).by, R(a[0]?.after).answer, R(a[0]?.after).status], ["SYSTEM", null, "TripBooking", "SUPPLIER", "CONFIRM", "HOLD"], "แถว");
    const all = JSON.stringify([await q(`SELECT before, after FROM "AuditLog" WHERE "tenantId" = $1`, [tA]), await q(`SELECT payload FROM "OutboxEvent" WHERE "tenantId" = $1`, [tA])]); for (const s of [WHO, EVID, REFNO]) ok(!all.includes(s), `หลุด ${s}`);
  });
  await sR("R-14", "แยกร้าน/หน่วย: คำขอร้าน ก ผ่านหน่วย/ร้านอื่น · id ไม่มีจริง ⇒ NOT_FOUND รูปเดียวกัน ไม่เขียน", async () => {
    needSetup(); const p = await supProd(); const x = await webRequest({ p, dep: await mkDep(p) }); const a = failR(await link(x.id, "CONFIRM", { t: tB, u: uB }), "NOT_FOUND", "ร้านอื่น"), b = failR(await link(x.id, "CONFIRM", { u: uB }), "NOT_FOUND", "หน่วยอื่น"), c0 = failR(await link(x.id, "CONFIRM", { req: rid("tsr") }), "NOT_FOUND", "ไม่มีจริง"); eq([a.details, b.details], [c0.details, c0.details], "รูป"); eq((await S5(x.id))[0], "PENDING", "ไม่เขียน");
  });
  groupLine("R");

  // ═══════════════ V ร้านบันทึกแทน ═══════════════
  section("V", "ร้านบันทึกคำตอบแทน (หลังโทร/แชต)");
  await sV("V-1", "ยืนยันแทน ⇒ ผลเท่าลิงก์ (HOLD · PAYMENT · +24 ชม.) · คำขอจด respondedVia STAFF + ผู้บันทึก + หลักฐาน · audit USER ผู้บันทึก ไม่มีข้อความหลักฐาน", async () => {
    needSetup(); const p = await supProd(); const x = await webRequest({ p, dep: await mkDep(p) }); okR(await byStaff(x.id, "CONFIRM", { who: "apr", reference: REFNO }), "บันทึกแทน"); eq([await S5(x.id), iso((await holdOf(x.id)).expiresAt)], [["HOLD", "ACTIVE", "PAYMENT", "CONFIRMED", null], plus(25 * HOUR).toISOString()], "ผล"); const r = await reqOf(x.id); eq([r.respondedVia, r.respondedById, r.respondedName, r.responseNote, r.confirmationRef], ["STAFF", U.apr, WHO, EVID, REFNO], "คำขอ");
    const a = await q<Rec>(`SELECT "actorType", "actorId", after FROM "AuditLog" WHERE "targetId" = $1 AND action = 'trips.supplier.respond'`, [x.id]); eq([a.length, a[0]?.actorType, a[0]?.actorId, R(a[0]?.after).by], [1, "USER", U.apr, "STAFF"], "audit"); ok(!JSON.stringify(a).includes(EVID), "หลักฐานหลุด audit");
  });
  await sV("V-2", "หมดเวลาตอบแล้ว (EXPIRED หรือเลย respondBy ที่งานยังไม่รัน) ร้านยังยืนยัน/ปฏิเสธแทนได้จนที่ถือหมด", async () => {
    needSetup(); const p = await supProd(); const a = await webRequest({ p, dep: await mkDep(p) }), b = await webRequest({ p, dep: await mkDep(p) }), c0 = await webRequest({ p, dep: await mkDep(p) }); await expireReq(a.id); await expireReq(b.id); const now = plus(30 * HOUR); okR(await byStaff(a.id, "CONFIRM", { now }), "EXPIRED→ยืนยัน"); okR(await byStaff(b.id, "DECLINE", { now }), "EXPIRED→ปฏิเสธ"); okR(await byStaff(c0.id, "CONFIRM", { now }), "DRAFT เลยเวลา"); eq([(await S5(a.id))[0], (await S5(b.id))[0], (await S5(c0.id))[0], iso((await holdOf(a.id)).expiresAt)], ["HOLD", "CANCELLED", "HOLD", plus(54 * HOUR).toISOString()], "ผล");
  });
  await sV("V-3", "หลักฐานบังคับ: ไม่มี/ว่าง/ยาวเกิน 300 ⇒ INVALID ไม่เขียน", async () => { needSetup(); const p = await supProd(); const x = await webRequest({ p, dep: await mkDep(p) }); for (const note of [undefined, "", "   ", "ก".repeat(301)]) failR(await byStaff(x.id, "CONFIRM", { note }), "INVALID", fmt(note).slice(0, 12)); eq(await S5(x.id), ["PENDING", "ACTIVE", "SUPPLIER_REQUEST", "DRAFT", null], "ไม่เขียน"); });
  await sV("V-4", "สิทธิ์: ไม่มี trips.booking.approve ⇒ FORBIDDEN · พนักงานหน่วยอื่น/ร้านอื่น/ไม่ใช่สมาชิก ⇒ NOT_FOUND · ไม่เขียนอะไร · มีแค่ approve ⇒ ได้", async () => {
    needSetup(); const p = await supProd(); const x = await webRequest({ p, dep: await mkDep(p) }); const r = await reqOf(x.id); failR(await byStaff(x.id, "CONFIRM", { who: "noapr" }), "FORBIDDEN", "ไม่มีสิทธิ์"); failR(await byStaff(x.id, "CONFIRM", { who: "other" }), "NOT_FOUND", "หน่วยอื่น"); const raw = (c: unknown, u = uA) => call(SB.mod?.recordSupplierAnswer, "recordSupplierAnswer", c, { unitId: u, requestId: r.id, answer: "CONFIRM", name: WHO, note: EVID, expectedVersion: 0 }, { now: plus(HOUR) });
    failR(await raw(cx("ob"), uB), "NOT_FOUND", "ร้าน ข หน่วยตัวเอง"); failR(await raw(cx("ob")), "NOT_FOUND", "ร้าน ข หน่วยร้าน ก"); failR(await raw({ tenantId: tA, actorUserId: U.ob }), "NOT_FOUND", "ไม่ใช่สมาชิก"); eq([(await S5(x.id))[0], (await reqOf(x.id)).version], ["PENDING", 0], "ไม่เขียน"); okR(await byStaff(x.id, "DECLINE", { who: "apr" }), "มีสิทธิ์");
  });
  await sV("V-5", "ร้านบันทึกซ้ำคำตอบเดิม ⇒ replayed · ลิงก์ตอบแล้วร้านบันทึกตรงข้าม ⇒ ALREADY_ANSWERED {current} · ร้านตอบแล้วลิงก์กดตรงข้าม ⇒ ALREADY_ANSWERED · ไม่เขียนซ้ำ", async () => {
    needSetup(); const p = await supProd(); const a = await webRequest({ p, dep: await mkDep(p) }), b = await webRequest({ p, dep: await mkDep(p) }); okR(await byStaff(a.id, "CONFIRM"), "ครั้งแรก"); okR(await link(b.id, "CONFIRM"), "ลิงก์"); const s0 = [await bkRow(a.id), await reqOf(a.id), await bkRow(b.id), await reqOf(b.id)]; eq(R(okR(await byStaff(a.id, "CONFIRM", { v: 0 }), "ซ้ำ").value).replayed, true, "replayed"); eq(R(failR(await byStaff(b.id, "DECLINE"), "ALREADY_ANSWERED", "ร้านกลับคำลิงก์").details).current, "CONFIRMED", "current"); failR(await link(a.id, "DECLINE"), "ALREADY_ANSWERED", "ลิงก์กลับคำร้าน"); eq([await bkRow(a.id), await reqOf(a.id), await bkRow(b.id), await reqOf(b.id)], s0, "มีการเขียน");
  });
  groupLine("V");

  // ═══════════════ N รอบใหม่ ═══════════════
  section("N", "ส่งคำขออีกรอบ (EXPIRED → DRAFT · ต่ออายุที่ถือในธุรกรรมเดียวกัน)");
  await sN("N-1", "หมดเวลาแล้วร้านส่งรอบใหม่ ณ +25 ชม. ⇒ round 2 DRAFT · ตอบได้ถึง +49 ชม. · ที่ถือถึง +61 ชม. · payHours = ค่าตั้งปัจจุบัน · ลิงก์เดิม (tokenSeq/แฮชเดิม) · การจองยัง PENDING · ตอบรอบใหม่ได้", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const x = await webRequest({ p, dep: d }); const h0 = (await reqOf(x.id)).responseTokenHash; await setS(tA, "oa", [prodSet(p.id, "trips.supplier.payHours", 6)]); await expireReq(x.id); const r = okR(await resend(x.id, { who: "apr" }), "รอบใหม่"); const q0 = await reqOf(x.id);
    eq([q0.status, num(q0.round), num(q0.version), iso(q0.respondBy), num(q0.payHours), q0.responseTokenHash === h0, num(q0.tokenSeq), q0.expiredAt], ["DRAFT", 2, 2, plus(49 * HOUR).toISOString(), 6, true, 1, null], "คำขอ"); eq([iso((await holdOf(x.id)).expiresAt), (await S5(x.id)).slice(0, 3), await depCounters(d)], [plus(61 * HOUR).toISOString(), ["PENDING", "ACTIVE", "SUPPLIER_REQUEST"], [0, 2]], "ที่ถือ"); eq([R(r.value).round, R(r.value).requestVersion, R(r.value).respondBy, R(r.value).holdUntil], [2, 2, plus(49 * HOUR).toISOString(), plus(61 * HOUR).toISOString()], "ผล");
    eq(await n1(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "targetId" = $1 AND action = 'trips.supplier.resend' AND "actorId" = $2`, [x.id, U.apr]), 1, "audit"); await sweep(plus(37 * HOUR)); eq((await bkRow(x.id)).status, "PENDING", "ตัวกวาด ณ เวลาเดิม"); okR(await link(x.id, "CONFIRM", { now: plus(48 * HOUR) }), "ตอบรอบสอง"); eq(iso((await holdOf(x.id)).expiresAt), plus(54 * HOUR).toISOString(), "จ่าย 6 ชม.");
  });
  await sN("N-2", "ไม่เกิน 5 รอบ: รอบที่ 5 หมดเวลาแล้วส่งอีก ⇒ ROUND_LIMIT · ที่ถือไม่ถูกต่ออายุ", async () => {
    needSetup(); const p = await supProd(); const x = await webRequest({ p, dep: await mkDep(p) }); let t = 24 * HOUR; for (let i = 2; i <= 5; i++) { await expireReq(x.id, plus(t)); eq(R(okR(await resend(x.id, { now: plus(t) }), `รอบ ${i}`).value).round, i, "รอบ"); t += 24 * HOUR; } await expireReq(x.id, plus(t)); const h0 = await holdOf(x.id), r0 = await reqOf(x.id); failR(await resend(x.id, { now: plus(t) }), "ROUND_LIMIT", "รอบ 6"); eq([await holdOf(x.id), await reqOf(x.id)], [h0, r0], "rollback");
  });
  await sN("N-3", "ปฏิเสธและไม่เขียน: ยังไม่หมดเวลา (DRAFT) ⇒ STATE_CONFLICT · ยืนยันแล้ว ⇒ ALREADY_ANSWERED · ที่ถือหมด ⇒ REQUEST_CLOSED · เว็บเหลือ < 120 นาที ⇒ SUPPLIER_TOO_LATE · รุ่นเก่า ⇒ STATE_CONFLICT", async () => {
    needSetup(); const p = await supProd(); const same = async (id: string, f: () => Promise<Rec>, c0: string, w: string) => { const s0 = [await bkRow(id), await reqOf(id), await holdOf(id)]; failR(await f(), c0, w); eq([await bkRow(id), await reqOf(id), await holdOf(id)], s0, `${w}: มีการเขียน`); };
    const a = await webRequest({ p, dep: await mkDep(p) }); await same(a.id, () => resend(a.id, { now: plus(HOUR) }), "STATE_CONFLICT", "ยังไม่หมดเวลา"); const b = await confirmed(p, await mkDep(p)); await same(b.id, () => resend(b.id, { now: plus(2 * HOUR) }), "ALREADY_ANSWERED", "ยืนยันแล้ว"); await expireReq(a.id); await same(a.id, () => resend(a.id, { now: plus(36 * HOUR) }), "REQUEST_CLOSED", "ที่ถือหมด"); await same(a.id, () => resend(a.id, { v: 0 }), "STATE_CONFLICT", "รุ่นเก่า");
    const c0 = await webRequest({ p, dep: await mkDep(p, { startsAt: plus(27 * HOUR) }) }); await expireReq(c0.id); await same(c0.id, () => resend(c0.id, { now: plus(25 * HOUR + MIN) }), "SUPPLIER_TOO_LATE", "เหลือ 119 นาที");
  });
  await sN("N-4", "สิทธิ์/แยกร้าน: ไม่มี approve ⇒ FORBIDDEN · หน่วยอื่น/ร้านอื่น ⇒ NOT_FOUND", async () => { needSetup(); const p = await supProd(); const x = await webRequest({ p, dep: await mkDep(p) }); await expireReq(x.id); failR(await resend(x.id, { who: "noapr" }), "FORBIDDEN", "สิทธิ์"); failR(await resend(x.id, { who: "other" }), "NOT_FOUND", "หน่วยอื่น"); failR(await call(SB.mod?.resendSupplierRequest, "resend", cx("ob"), { unitId: uB, requestId: (await reqOf(x.id)).id, expectedVersion: 1 }, { now: plus(25 * HOUR) }), "NOT_FOUND", "ร้าน ข"); eq((await reqOf(x.id)).status, "EXPIRED", "ไม่เขียน"); });
  groupLine("N");

  // ═══════════════ D งวด ═══════════════
  section("D", "เลื่อนงวด (M1): dueAt = max(เดิม, เวลาจ่าย) ทุกงวดที่เปิด · ยอดไม่เปลี่ยนสักสตางค์");
  const APR22 = new Date("2027-04-22T01:00:00Z"); // งวดที่เหลือครบ 20 วันก่อน = 2 เม.ย. (ก่อนหมดเวลาจ่ายมัดจำเมื่อยืนยันช้า)
  const strip = (r: Rec[]) => r.map(({ dueAt: _d, ...x }) => x);
  const checkDues = async (id: string, before: Rec[], until: Date, w: string) => { const a = await dues(id); eq(strip(a), strip(before), `${w}: ยอด/จำนวนงวด`); eq(a.map((x) => iso(x.dueAt)), before.map((x) => new Date(Math.max((x.dueAt as Date).getTime(), until.getTime())).toISOString()), `${w}: dueAt`); };
  await sR("D-1", "เส้น HOLD: ยืนยัน ณ +23 ชม. (จ่ายได้ถึง +47 ชม.) ขณะงวดที่เหลือครบ +38 ชม. ⇒ ทุกงวดเลื่อนเป็น +47 ชม. · จ่ายมัดจำแล้ว ณ +40 ชม. ไม่ขึ้นเลยกำหนด · +48 ชม. จึงเลยกำหนด (ตัวเทียบร้านเองเลยกำหนด ณ +40)", async () => {
    needSetup(); const o = await mkProd(), p = await supProd(); const own = String(ref0(await bookNow(SC(), [line({ p: o, dep: await mkDep(o, { startsAt: APR22 }) })], "PAY_NOW"), "ร้านเอง").bookingId); const od = await dues(own); if (od.length !== 2 || (od[1]?.dueAt as Date).getTime() >= plus(47 * HOUR).getTime()) throw new FixFail(`งวดร้านเอง ${fmt(od)}`); okR(await pay(own, num(od[0]?.amountSatang), plus(MIN)), "มัดจำร้านเอง");
    const x = await webRequest({ p, dep: await mkDep(p, { startsAt: APR22 }) }); const b0 = await dues(x.id); const s0 = JSON.stringify((await bkRow(x.id)).policySnapshot); okR(await link(x.id, "CONFIRM", { now: plus(23 * HOUR) }), "ยืนยัน"); await checkDues(x.id, b0, plus(47 * HOUR), "HOLD"); ok(JSON.stringify((await bkRow(x.id)).policySnapshot) === s0, "snapshot ถูกแก้"); okR(await pay(x.id, num(b0[0]?.amountSatang), plus(30 * HOUR)), "จ่ายมัดจำ");
    const stat = async (id: string) => (await dues(id)).map((y) => y.status); await tr("runPaymentDue", plus(40 * HOUR), { tenantIds: [tA] }); eq([await stat(own), await stat(x.id)], [["PAID", "OVERDUE"], ["PAID", "OPEN"]], "+40 ชม."); await tr("runPaymentDue", plus(48 * HOUR), { tenantIds: [tA] }); eq(await stat(x.id), ["PAID", "OVERDUE"], "+48 ชม.");
  });
  await sR("D-2", "เส้น CONFIRMED (จ่ายทีหลัง): งวดมัดจำที่ครบตั้งแต่ตอนจองเลื่อนเป็นเวลาจ่ายใหม่ ⇒ ไม่เลยกำหนด/ยกเลิกเองทันที · งวดที่ครบหลังเวลาจ่ายอยู่แล้วไม่ขยับ", async () => {
    needSetup(); const p = await supProd(); const id = await staffReq(p, await mkDep(p), "PAY_LATER"); const b0 = await dues(id); ok(b0.length === 2 && (b0[1]?.dueAt as Date).getTime() > plus(47 * HOUR).getTime(), `ฟิกซ์เจอร์งวด ${fmt(b0)}`); okR(await link(id, "CONFIRM", { now: plus(23 * HOUR) }), "ยืนยัน"); eq((await bkRow(id)).status, "CONFIRMED", "สถานะ"); await checkDues(id, b0, plus(47 * HOUR), "CONFIRMED"); await tr("runPaymentDue", plus(24 * HOUR), { tenantIds: [tA] }); eq([(await dues(id)).map((y) => y.status), await money(id)], [["OPEN", "OPEN"], [0, 0]], "หลังงานงวด");
  });
  await sR("D-3", "ปฏิเสธ ⇒ ไม่แตะงวด · ยืนยันที่แพ้ (รุ่นเก่า) ⇒ งวดไม่ขยับ", async () => { needSetup(); const p = await supProd(); const x = await webRequest({ p, dep: await mkDep(p) }), y = await webRequest({ p, dep: await mkDep(p) }); const a = await dues(x.id), b = await dues(y.id); okR(await link(x.id, "DECLINE"), "ปฏิเสธ"); failR(await link(y.id, "CONFIRM", { v: 7 }), "STATE_CONFLICT", "รุ่นผิด"); eq([await dues(x.id), await dues(y.id)], [a, b], "งวด"); });
  groupLine("D");

  // ═══════════════ K ปิดคำขอทุกทาง ═══════════════
  section("K", "การจองหลุดทางใดก็ตาม ⇒ คำขอปิดในธุรกรรมเดียวกัน · ยืนยันแล้วหลุด ⇒ CANCELLED + cancelNotice PENDING");
  await sC("K-1", "ร้านยกเลิกการจองที่รอ (คำขอ DRAFT/EXPIRED) ⇒ CANCELLED ทั้งคู่ · ไม่มี cancelNotice (ผู้ให้บริการยังไม่เคยกันที่) · ที่นั่งคืน", async () => { needSetup(); const p = await supProd(); const d = await mkDep(p); const a = await webRequest({ p, dep: d }), b = await webRequest({ p, dep: d }); await expireReq(b.id); for (const x of [a, b]) { okR(await shopCancel(x.id), "ยกเลิก"); eq(await S5(x.id), ["CANCELLED", "RELEASED", "SUPPLIER_REQUEST", "CANCELLED", null], "สถานะ"); } eq([await depCounters(d), await money(a.id), (await reqOf(a.id)).declineReason], [[0, 0], [0, 0], null], "ผล"); });
  await sC("K-2", "ที่ถือหมดโดยไม่มีใครตอบ (ตัวกวาด) ⇒ การจอง EXPIRED · คำขอ EXPIRED (ทั้งที่ยัง DRAFT และที่งานหมดเวลาปิดไปแล้ว) · ยกเลิกเองเมื่อหมดเวลา (autoCancel) จบที่เวลาตอบ", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const a = await webRequest({ p, dep: d }), b = await webRequest({ p, dep: d }); await expireReq(b.id); const vb = num((await reqOf(b.id)).version); const pa = await supProd(); await setS(tA, "oa", [prodSet(pa.id, "trips.supplier.autoCancelOnTimeout", true)]); const c0 = await webRequest({ p: pa, dep: await mkDep(pa) }); await sweep(plus(24 * HOUR)); eq([await S5(c0.id), (await S5(a.id))[0]], [["EXPIRED", "EXPIRED", "SUPPLIER_REQUEST", "EXPIRED", null], "PENDING"], "autoCancel");
    await sweep(plus(36 * HOUR)); for (const x of [a, b]) eq(await S5(x.id), ["EXPIRED", "EXPIRED", "SUPPLIER_REQUEST", "EXPIRED", null], "กวาด"); eq([await depCounters(d), num((await reqOf(b.id)).version)], [[0, 0], vb], "ตัวนับ/แถวที่ปิดแล้วไม่ถูกแตะ");
  });
  await sCR("K-3", "ยืนยันแล้วลูกค้าไม่จ่ายในเวลา ⇒ ตัวกวาดปิดการจอง EXPIRED · คำขอ CANCELLED + cancelNotice PENDING · ที่นั่งคืน · 1 วิก่อนครบไม่กวาด · เงินโอนมาช้า ⇒ REFUND เสมอ ไม่ฟื้น", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const x = await confirmed(p, d); await sweep(plus(25 * HOUR - 1_000)); eq((await bkRow(x.id)).status, "HOLD", "ก่อนครบ"); await sweep(plus(25 * HOUR)); eq(await S5(x.id), ["EXPIRED", "EXPIRED", "PAYMENT", "CANCELLED", "PENDING"], "ครบเวลา"); const r = await reqOf(x.id); eq([await depCounters(d), num(r.version), iso(r.cancelledAt), r.respondedName], [[0, 0], 2, plus(25 * HOUR).toISOString(), WHO], "ผล");
    const la = okR(await tr("acceptLatePayment", cx("oa"), { unitId: uA, bookingId: x.id, expectedVersion: num((await bkRow(x.id)).version), amountSatang: 60_000, tender: "TRANSFER", reference: `LT ${hex(3)}`, idempotencyKey: `lt${hex(8)}` }, { now: plus(26 * HOUR) }), "รับเงินช้า"); eq([R(la.value).outcome, await S5(x.id), await depCounters(d)], ["REFUND", ["EXPIRED", "EXPIRED", "PAYMENT", "CANCELLED", "PENDING"], [0, 0]], "ไม่ฟื้น");
  });
  await sCR("K-4", "ยืนยันแล้ว (ยังไม่จ่าย) ร้านยกเลิก · ลูกค้ายกเลิกเองผ่านลิงก์ ⇒ การจอง CANCELLED · คำขอ CANCELLED + cancelNotice PENDING · ไม่มีคำขอคืนเงิน", async () => { needSetup(); const p = await supProd(); const d = await mkDep(p); const a = await confirmed(p, d), b = await confirmed(p, d); okR(await shopCancel(a.id), "ร้าน"); okR(await selfCancel(b, plus(2 * HOUR)), "ลูกค้า"); for (const x of [a, b]) eq([await S5(x.id), await money(x.id)], [["CANCELLED", "RELEASED", "PAYMENT", "CANCELLED", "PENDING"], [0, 0]], "ผล"); eq(await depCounters(d), [0, 0], "ตัวนับ"); });
  await sCR("K-5", "จ่ายแล้วยกเลิก: ยื่น/อนุมัติคืนเงินยังไม่ปิดคำขอ (การจองยังอยู่) · โอนคืนเสร็จ (DONE) ⇒ การจอง CANCELLED + คำขอ CANCELLED + cancelNotice PENDING ในธุรกรรมเดียวกัน", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const x = await confirmed(p, d); okR(await pay(x.id, 200_000, plus(2 * HOUR)), "จ่ายเต็ม"); eq((await S5(x.id)).slice(0, 4), ["PAID", "CONVERTED", "PAYMENT", "CONFIRMED"], "จ่ายแล้ว"); const rq = await refundAll(x.id, plus(3 * HOUR)); eq((await S5(x.id)).slice(3), ["CONFIRMED", null], "ก่อนโอนคืน"); okR(await execRefund(rq, plus(4 * HOUR)), "โอนคืน"); eq([(await bkRow(x.id)).status, (await reqOf(x.id)).status, (await reqOf(x.id)).cancelNotice, await depCounters(d)], ["CANCELLED", "CANCELLED", "PENDING", [0, 0]], "ผล");
  });
  await sCV("K-6", "ร้านยกเลิกรอบที่มีครบทุกสถานะ (รอ · หมดเวลาตอบ · ยืนยันรอจ่าย · ขายแล้วยังไม่จ่าย · จ่ายแล้ว) ⇒ คำขอทุกใบ CANCELLED ในธุรกรรมเดียว · แจ้งผู้ให้บริการเฉพาะที่เคยยืนยัน · ปิดการจองที่เหลือทีหลังไม่แตะคำขอซ้ำ", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const w = await staffReq(p, d, "PAY_NOW", 1), e = await staffReq(p, d, "PAY_NOW", 1), h = await staffReq(p, d, "PAY_NOW", 1), s = await staffReq(p, d, "PAY_LATER", 1), g = await staffReq(p, d, "PAY_NOW", 1); await expireReq(e); for (const id of [h, s, g]) okR(await link(id, "CONFIRM"), "ยืนยัน"); okR(await pay(g, 100_000, plus(HOUR)), "จ่าย"); okR(await cancelDep(d, 2), "ยกเลิกรอบ");
    const got = []; for (const id of [w, e, h, s, g]) { const z = await S5(id); got.push([z[0], z[3], z[4]]); } eq(got, [["CANCELLED", "CANCELLED", null], ["CANCELLED", "CANCELLED", null], ["CANCELLED", "CANCELLED", "PENDING"], ["CONFIRMED", "CANCELLED", "PENDING"], ["PAID", "CANCELLED", "PENDING"]], "สถานะ"); const v0 = num((await reqOf(s)).version); okR(await tr("resolveCancelledBooking", cx("oa"), { unitId: uA, bookingId: s, expectedVersion: num((await bkRow(s)).version), choice: "NO_MONEY", idempotencyKey: `nm${hex(8)}` }, { now: plus(3 * HOUR) }), "ปิดไม่มีเงิน"); eq([(await bkRow(s)).status, num((await reqOf(s)).version)], ["CANCELLED", v0], "แตะซ้ำ");
  });
  await sC("K-7", "ตัวกวาดชุดเดียวหลายรอบ (ผู้ให้บริการ 3 + ร้านเอง 2 คละกัน) ⇒ คำขอปิดครบ · ของร้านเอง EXPIRED ตามเดิม · กวาดซ้ำไม่มีผล", async () => {
    needSetup(); const p = await supProd(), o = await mkProd(); const ids: string[] = []; for (let i = 0; i < 3; i++) ids.push((await webRequest({ p, dep: await mkDep(p) })).id); const own: string[] = []; for (let i = 0; i < 2; i++) { const h = await holdT(PUB(), [line({ p: o, dep: await mkDep(o) })]); okR(h.r, "ถือ"); own.push(String(ref0(await confirmT(h), "ร้านเอง").bookingId)); } const s = await sweep(plus(36 * HOUR)); ok(s.ok !== "THROW" && !asArr(s.failed).length, `กวาด ${fmt(s)}`); const snap = async () => [await Promise.all(ids.map((i) => reqOf(i))), await Promise.all(own.map(async (i) => (await bkRow(i)).status))]; const a = await snap(); eq([(a[0] as Rec[]).map((r) => r.status), a[1]], [["EXPIRED", "EXPIRED", "EXPIRED"], ["EXPIRED", "EXPIRED"]], "ผล"); await sweep(plus(37 * HOUR)); eq(await snap(), a, "กวาดซ้ำ");
  });
  await sCR("K-8", "ปิดทริปแล้ว (TRAVELLED) ⇒ คำขอคง CONFIRMED ไม่มีการแจ้งยกเลิก", async () => { needSetup(); const p = await supProd(); const d = await mkDep(p, { startsAt: plus(5 * HOUR) }); const id = await staffReq(p, d, "PAY_LATER"); okR(await link(id, "CONFIRM"), "ยืนยัน"); okR(await pay(id, 200_000, plus(2 * HOUR)), "จ่าย"); const o = { now: plus(30 * HOUR) }; const pv = okR(await tr("previewTripClose", cx("oa"), { unitId: uA, departureId: d }, o), "preview"); okR(await tr("closeTrip", cx("oa"), { unitId: uA, departureId: d, planHash: R(pv.value).planHash, idempotencyKey: `cl${hex(8)}`, confirmNoShow: true }, o), "ปิดทริป"); ok(["TRAVELLED", "NO_SHOW"].includes(String((await bkRow(id)).status)), "สถานะ"); eq([(await reqOf(id)).status, (await reqOf(id)).cancelNotice], ["CONFIRMED", null], "คำขอ"); });
  groupLine("K");

  // ═══════════════ U เส้นเดิมที่ต้องปฏิเสธ ═══════════════
  section("U", "ปุ่ม/เส้นเดิมบนการจองที่มีคำขอ");
  await sU("U-1", "อนุมัติ/ปฏิเสธแบบเดิม (approveTripBooking) ⇒ STATE_CONFLICT SUPPLIER_REQUEST_USE_RESPOND ทั้งสองปุ่ม ทั้งตอนรอและหลังหมดเวลาตอบ · ไม่เขียนอะไร", async () => { needSetup(); const p = await supProd(); const x = await webRequest({ p, dep: await mkDep(p) }); const go = async () => { const s0 = [await bkRow(x.id), await reqOf(x.id), await holdOf(x.id)]; for (const decision of ["APPROVE", "REJECT"]) failR(await tr("approveTripBooking", SC(), { bookingId: x.id, expectedVersion: 0, decision, reason: "ทดสอบ" }), "STATE_CONFLICT", decision, "SUPPLIER_REQUEST_USE_RESPOND"); eq([await bkRow(x.id), await reqOf(x.id), await holdOf(x.id)], s0, "มีการเขียน"); }; await go(); await expireReq(x.id); await go(); });
  await sCR("U-2", "ร้านยกเลิกรอบ: ไม่เสนอย้ายวัน (cancelOptions ไม่มี MOVE_DATE) · ย้าย (MOVE) ⇒ STATE_CONFLICT SUPPLIER_CHANGE_NOT_READY ทั้งที่รอบมี/ไม่มีตัวเลือกย้าย · การจอง/รอบปลายทางไม่ขยับ · ร้านเองยังเสนอย้าย", async () => {
    needSetup(); const p = await supProd(), o = await mkProd(); const t0 = new Date("2027-05-10T01:00:00Z"), t1 = new Date("2027-05-12T01:00:00Z"); const d = await mkDep(p, { startsAt: t0 }), d2 = await mkDep(p, { startsAt: t1 }), od = await mkDep(o, { startsAt: t0 }); const id = await staffReq(p, d, "PAY_LATER"); okR(await link(id, "CONFIRM"), "ยืนยัน"); const od2 = await mkDep(o, { startsAt: t1 }); const oid = String(ref0(await bookNow(SC(), [line({ p: o, dep: od })], "PAY_LATER"), "ร้านเอง").bookingId); okR(await cancelDep(d, 1), "ยกเลิกรอบ"); okR(await cancelDep(od, 1), "ยกเลิกรอบร้านเอง");
    const opt = async (x: string) => (await q(`SELECT "cancelOptions" AS o FROM "TripDeparture" WHERE id = $1`, [x]))[0]?.o; eq([await opt(d), await opt(od)], [["REFUND_100"], ["MOVE_DATE", "REFUND_100"]], "ตัวเลือก"); const mv = async (id: string, d2: string) => tr("resolveCancelledBooking", cx("oa"), { unitId: uA, bookingId: id, expectedVersion: num((await bkRow(id)).version), choice: "MOVE", targetDepartureId: d2, consent: { channel: "PHONE", at: plus(2 * HOUR + 5 * MIN).toISOString(), note: "ลูกค้าตกลงย้ายวัน" }, idempotencyKey: `mv${hex(8)}` }, { now: plus(3 * HOUR) });
    okR(await mv(oid, od2), "ตัวเทียบร้านเองย้ายได้"); const b0 = await bkRow(id); failR(await mv(id, d2), "STATE_CONFLICT", "ย้าย", "SUPPLIER_CHANGE_NOT_READY"); await pool.query(`UPDATE "TripDeparture" SET "cancelOptions" = '["MOVE_DATE","REFUND_100"]'::jsonb WHERE id = $1`, [d]); failR(await mv(id, d2), "STATE_CONFLICT", "เข็มขัด", "SUPPLIER_CHANGE_NOT_READY"); eq([await bkRow(id), await depCounters(d2)], [b0, [0, 0]], "ไม่ขยับ");
  });
  await sO("U-3", "เปลี่ยนเวลาออก/ความยาวขณะมีคำขอเปิด (รอ · หมดเวลาตอบ) ⇒ SUPPLIER_REQUEST_OPEN ไม่เขียน (แม้ confirm: true) · แก้ขั้นต่ำอย่างเดียว ⇒ ได้ · ปิดการจองแล้ว ⇒ เปลี่ยนได้ · ร้านเองที่มีคนถือ ⇒ ได้ตามเดิม", async () => {
    needSetup(); const p = await supProd(), o = await mkProd(); const d = await mkDep(p); const x = await webRequest({ p, dep: d }); const row = async () => (await q<Rec>(`SELECT "startsAt", "endsAt", version FROM "TripDeparture" WHERE id = $1`, [d]))[0]; const r0 = await row(); failR(await moveTime(d), "SUPPLIER_REQUEST_OPEN", "รอ"); failR(await tr("updateDeparture", cx("oa"), { unitId: uA, departureId: d, durationMin: 500, confirm: true }, { now: plus(HOUR) }), "SUPPLIER_REQUEST_OPEN", "ความยาว"); await expireReq(x.id); failR(await moveTime(d), "SUPPLIER_REQUEST_OPEN", "หมดเวลาตอบ"); eq(await row(), r0, "ไม่เขียน");
    okR(await tr("updateDeparture", cx("oa"), { unitId: uA, departureId: d, minPax: 2 }, { now: plus(HOUR) }), "ขั้นต่ำ"); okR(await shopCancel(x.id), "ยกเลิก"); okR(await moveTime(d), "หลังปิด"); const od = await mkDep(o); okR((await holdT(PUB(), [line({ p: o, dep: od })])).r, "ถือร้านเอง"); okR(await moveTime(od), "ร้านเอง");
  });
  await sOR("U-4", "ผู้ให้บริการยืนยันแล้วแต่ลูกค้ายังไม่จ่าย (HOLD) ⇒ เปลี่ยนเวลาไม่ได้ SUPPLIER_REQUEST_OPEN · จ่ายแล้ว ⇒ ใช้กติกาเดิม (confirm: true ได้)", async () => { needSetup(); const p = await supProd(); const d = await mkDep(p); const x = await confirmed(p, d); failR(await moveTime(d, 700, plus(2 * HOUR)), "SUPPLIER_REQUEST_OPEN", "รอจ่าย"); okR(await pay(x.id, 200_000, plus(2 * HOUR)), "จ่าย"); okR(await moveTime(d, 700, plus(3 * HOUR)), "จ่ายแล้ว"); });
  await sR("U-5", "แก้คน/เลื่อนวันหลังยืนยัน ⇒ SUPPLIER_CHANGE_NOT_READY ตามเดิม (a2a) · ก้อนทุนยังอยู่", async () => { needSetup(); const p = await supProd(); await mkCost(p, { net: 60_000 }); const d = await mkDep(p); const id = await staffReq(p, d, "PAY_LATER"); okR(await link(id, "CONFIRM"), "ยืนยัน"); const l = line({ p, dep: d, a: 3 }); const v = await qv(SC(), [l]); failR(await tr("changeTripBooking", SC(), { bookingId: id, expectedVersion: num((await bkRow(id)).version), line: l, quoteId: v.quoteId, quoteExpiresAt: v.expiresAt, idempotencyKey: `mv${hex(6)}` }, {}), "STATE_CONFLICT", "change", "SUPPLIER_CHANGE_NOT_READY"); eq(R(R((await bkRow(id)).policySnapshot).supplier).costStatus, "COMPLETE", "ก้อนทุน"); });
  groupLine("U");

  // ═══════════════ M เวลาออกแทรกหลังเตรียม (m1) ═══════════════
  section("M", "เวลาออกของรอบเปลี่ยนหลังเตรียม ก่อนธุรกรรมยืนยัน");
  const shifted = async (p: Prod, d: string, opts: unknown) => { const h = await holdT(PUB(), [line({ p, dep: d })], opts); okR(h.r, "ถือ"); const b = await blocker([[`SELECT id FROM "SellBasket" WHERE id = $1 FOR UPDATE`, [R(h.r.value).basketId]]]); let r: Rec = {}; const nb = await nT("TripBooking"), nr = await nT("TripSupplierRequest"); try { const pc = confirmT(h, opts); await mustWait(b, 1); okR(await moveTime(d, 14 * 60, NOW), "updateDeparture"); await release(b); r = await withTimeout(pc, 40_000, "confirm"); } finally { await release(b); } return { r, wrote: [(await nT("TripBooking")) - nb, (await nT("TripSupplierRequest")) - nr], h }; };
  await sT("M-1", "สินค้าผู้ให้บริการ: ร้านเลื่อนเวลาออกจริงขณะลูกค้ากดยืนยัน ⇒ STATE_CONFLICT DEPARTURE_TIME_CHANGED · ไม่มีการจอง/คำขอ (ก่อนแก้: คำขอยาวเกินเวลาออกจริง) · ที่ถือเดิมยังเป็น PAYMENT", async () => { needSetup(); const p = await supProd(); const d = await mkDep(p, { startsAt: plus(13 * HOUR) }); const x = await shifted(p, d, W()); failR(x.r, "STATE_CONFLICT", "ผล", "DEPARTURE_TIME_CHANGED"); eq(x.wrote, [0, 0], "การเขียน"); eq((await q(`SELECT purpose, status, "bookingId" FROM "TripHold" WHERE id = ANY($1::text[])`, [R(x.h.r.value).holdIds]))[0], { purpose: "PAYMENT", status: "ACTIVE", bookingId: null }, "ที่ถือ"); });
  await st("M-2", "ร้านเอง: เลื่อนเวลาแทรก ⇒ ผลเดิม (จองได้ · ไม่มีด่านใหม่)", async () => { needSetup(); const p = await mkProd(); const x = await shifted(p, await mkDep(p, { startsAt: plus(13 * HOUR) }), {}); eq([ref0(x.r, "ยืนยัน").status, x.wrote], ["HOLD", [1, 0]], "ผล"); });
  await sT("M-3", "เวลาไม่เปลี่ยนแต่รอบถูกแก้อย่างอื่นแทรก (ขั้นต่ำ) ⇒ ยังจองได้ (ด่านเทียบเฉพาะเวลาออก)", async () => { needSetup(); const p = await supProd(); const d = await mkDep(p); const h = await holdT(PUB(), [line({ p, dep: d })], W()); okR(h.r, "ถือ"); const b = await blocker([[`SELECT id FROM "SellBasket" WHERE id = $1 FOR UPDATE`, [R(h.r.value).basketId]]]); let r: Rec = {}; try { const pc = confirmT(h, W()); await mustWait(b, 1); okR(await tr("updateDeparture", cx("oa"), { unitId: uA, departureId: d, minPax: 2 }, { now: NOW }), "ขั้นต่ำ"); await release(b); r = await withTimeout(pc, 40_000, "confirm"); } finally { await release(b); } eq(ref0(r, "ยืนยัน").status, "PENDING", "ผล"); });
  groupLine("M");

  // ═══════════════ P เงินหลังยืนยัน ═══════════════
  section("P", "หลังผู้ให้บริการยืนยัน: เส้นจ่าย/คืน/ปิดทริปเดิม ผลเท่าการจองร้านเองทุกสตางค์");
  const BCOL = ["status", "currency", "grossSatang", "discountSatang", "agentDiscountSatang", "passThroughSatang", "vatSatang", "commissionSatang", "netToShopSatang", "paidSatang", "refundedSatang", "accountingState", "collectMode"];
  const ledger = async (id: string) => ({ b: ((r: Rec) => BCOL.map((k) => r[k]))(await bkRow(id)), dues: strip(await dues(id)), ev: await q(`SELECT kind, "amountSatang", "vatSatang", "passThroughSatang", tender, "postingStatus" FROM "TripMoneyEvent" WHERE "bookingId" = $1 ORDER BY "createdAt", "amountSatang", id`, [id]), rq: await q(`SELECT status, "reasonKind", "amountSatang" FROM "TripRefundRequest" WHERE "bookingId" = $1 ORDER BY "createdAt"`, [id]) });
  const twin = async (dep: { startsAt?: Date }, flow: (x: { id: string; ref: Rec; p: Prod; d: string }) => Promise<unknown>) => { const out: unknown[] = []; for (const sup of [false, true]) { const p = sup ? await supProd() : await mkProd(); if (sup) await mkCost(p, { costBp: 5_500 }); const d = await mkDep(p, dep); const l = { p, dep: d, a: 2, c: 1 }; let x: { id: string; ref: Rec }; if (sup) { x = await webRequest(l); okR(await link(x.id, "CONFIRM", { now: plus(MIN) }), "ยืนยัน"); } else { const h = await holdT(PUB(), [line(l)]); okR(h.r, "ถือ"); const r = ref0(await confirmT(h), "ยืนยัน"); x = { id: String(r.bookingId), ref: r }; } out.push(await flow({ ...x, p, d })); } eq(out[1], out[0], "ผู้ให้บริการ ≠ ร้านเอง"); return out[0]; };
  const T5 = new Date("2027-05-20T01:00:00Z");
  await sR("P-1", "QR · รับมัดจำ · รับส่วนที่เหลือ · สรุปเงิน/เอกสาร: ยอด งวด VAT สถานะ เท่ากันทุกช่อง (2 ผู้ใหญ่ 1 เด็ก = ฿2,800)", async () => {
    needSetup(); const v = R(await twin({ startsAt: T5 }, async (x) => { const t = plus(5 * MIN); const qr = R(okR(await tr("tripPaymentIntent", PUB(t), { publicToken: x.ref.publicToken }), "QR").value); const a0 = await ledger(x.id); const p1 = okR(await pay(x.id, num(qr.amountSatang), t), "มัดจำ"); const a1 = await ledger(x.id); const rest = num(R(p1.value).outstandingSatang); okR(await pay(x.id, rest, plus(10 * MIN), { tender: "TRANSFER", reference: `TR${hex(5)}` }), "ที่เหลือ"); const a2 = await ledger(x.id); const s = R(okR(await tr("tripMoneySummary", SC({ now: t }), { bookingId: x.id }), "สรุป").value); return { qr: [num(qr.amountSatang), num(qr.seq)], a0, a1, a2, rest, doc: s.document, vat: s.vat, sum: [s.payableSatang, s.paidSatang, s.outstandingSatang], c: await depCounters(x.d) }; })); eq([v.qr, v.sum, v.c], [[84_000, 1], [280_000, 280_000, 0], [3, 0]], "ค่าที่คาด");
  });
  await sR("P-2", "สลิปที่อนุมัติแล้ว (SYSTEM): รับเงินได้ ยอดเท่ากัน · หน้าการจองของลูกค้าเปิดได้เป็นหน้าจ่าย มี QR ยอดเดียวกัน", async () => {
    needSetup(); await twin({ startsAt: T5 }, async (x) => { const pg0 = await call(BOOKP.mod?.openBookReservation, "openBookReservation", { shop: slugA, token: x.ref.publicToken, lang: "th", acceptLanguage: "th", clientKey: `pc_${hex(20)}` }, { now: plus(2 * MIN) }); const vm = R(pg0.vm ?? pg0.value ?? pg0); ok(vm.state === "PAY" && num(R(vm.pay).amountSatang) === 84_000, `หน้าจ่าย ${fmt({ state: vm.state, pay: R(vm.pay).amountSatang ?? vm.pay, ok: pg0.ok })}`); const du = (await q(`SELECT id, "amountSatang" FROM "TripPaymentDue" WHERE "bookingId" = $1 ORDER BY seq`, [x.id]))[0] ?? {}; const slip = await insertRow(pool, "PaymentSlip", { id: rid("slip"), tenantId: tA, unitId: uA, domain: "TRIPS", refType: "TRIP_DUE", refId: String(du.id), fileId: rid("f"), imageHash: hex(16), amountSatang: num(du.amountSatang), status: "APPROVED", updatedAt: new Date() }); okR(await tr("recordTripPayment", { ...SC({ now: plus(5 * MIN), actor: { kind: "SYSTEM", job: "slip" } }) }, { bookingId: x.id, amountSatang: num(du.amountSatang), tender: "TRANSFER", slipId: slip, idempotencyKey: `sl${hex(6)}` }), "สลิป"); return { ok: pg0.ok, state: vm.state, pay: R(vm.pay).amountSatang ?? null, l: await ledger(x.id) }; });
  });
  await sR("P-3", "ยกเลิกหลังจ่าย: ยอดคืน/เก็บ/แถวเงิน/งวด เท่ากัน · การจอง CANCELLED ทั้งคู่", async () => { needSetup(); await twin({ startsAt: T5 }, async (x) => { okR(await pay(x.id, 84_000, plus(5 * MIN)), "มัดจำ"); const rq = await refundAll(x.id, plus(HOUR)); okR(await execRefund(rq, plus(2 * HOUR)), "โอนคืน"); return [await ledger(x.id), await depCounters(x.d)]; }); });
  await sR("P-4", "ปิดทริป: ผลปิด/สถานะ/รับรู้รายได้เท่ากัน", async () => { needSetup(); await twin({ startsAt: plus(5 * HOUR) }, async (x) => { okR(await pay(x.id, 280_000, plus(5 * MIN)), "จ่ายเต็ม"); const o = { now: plus(30 * HOUR) }; const pv = okR(await tr("previewTripClose", cx("oa"), { unitId: uA, departureId: x.d }, o), "preview"); const r = okR(await tr("closeTrip", cx("oa"), { unitId: uA, departureId: x.d, planHash: R(pv.value).planHash, idempotencyKey: `cl${hex(8)}`, confirmNoShow: true }, o), "ปิด"); return [await ledger(x.id), R(r.value).bookings ?? null].slice(0, 1); }); });
  await sR("P-5", "เงินเข้าก่อนยืนยันไม่ได้ทุกทาง (PENDING_APPROVAL) · จ่ายหลังหมดเวลาจ่ายแต่ตัวกวาดยังไม่รัน ⇒ HOLD_EXPIRED ไม่มีแถวเงิน · QR ⇒ ปิด", async () => { needSetup(); const p = await supProd(); const x = await webRequest({ p, dep: await mkDep(p) }); failR(await pay(x.id, 60_000, plus(MIN)), "STATE_CONFLICT", "ก่อนยืนยัน", "PENDING_APPROVAL"); okR(await link(x.id, "CONFIRM"), "ยืนยัน"); failR(await pay(x.id, 60_000, plus(25 * HOUR)), "HOLD_EXPIRED", "เลยเวลา"); failR(await tr("tripPaymentIntent", PUB(plus(25 * HOUR)), { publicToken: x.ref.publicToken }), "HOLD_EXPIRED", "QR"); eq([await money(x.id), num((await bkRow(x.id)).paidSatang)], [[0, 0], 0], "เงิน"); okR(await pay(x.id, 60_000, plus(25 * HOUR - 1_000)), "1 วิก่อนครบ"); });
  groupLine("P");

  // ═══════════════ X แข่งกัน ═══════════════
  section("X", "แข่งกันทุกคู่ · สองธุรกรรมจริง ทั้งสองลำดับ ⇒ ผลเดียว ไม่มีสถานะขัดกัน");
  const depHeld = async (d: string) => { const c0 = await depCounters(d); const h = await n1(`SELECT COALESCE(sum("qtyPublic" + "qtyAllot"), 0)::int AS n FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [d]); const s = await n1(`SELECT COALESCE(sum((SELECT COALESCE(sum(i.qty), 0) FROM "TripBookingItem" i WHERE i."bookingId" = b.id AND i.kind = 'SEAT' AND i.active)), 0)::int AS n FROM "TripBooking" b WHERE b."departureId" = $1 AND b.status IN ('CONFIRMED','PART_PAID','PAID','TRAVELLED','NO_SHOW')`, [d]); eq(c0, [s, h], "ตัวนับ ≠ แถวจริง"); };
  /** คู่ที่อยู่ร่วมกันได้ของ (การจอง, คำขอ) */
  const FIT: Record<string, string[]> = { PENDING: ["DRAFT", "SENT", "VIEWED", "EXPIRED"], HOLD: ["CONFIRMED"], CONFIRMED: ["CONFIRMED"], PART_PAID: ["CONFIRMED"], PAID: ["CONFIRMED"], TRAVELLED: ["CONFIRMED"], NO_SHOW: ["CONFIRMED"], EXPIRED: ["EXPIRED", "CANCELLED"], CANCELLED: ["CANCELLED", "DECLINED"] };
  const fits = async (id: string, w: string) => { const s = await S5(id); const dep = (await q(`SELECT d.status FROM "TripDeparture" d JOIN "TripBooking" b ON b."departureId" = d.id WHERE b.id = $1`, [id]))[0]?.status; ok((FIT[String(s[0])] ?? []).includes(String(s[3])) || (dep === "CANCELLED" && s[3] === "CANCELLED"), `${w}: สถานะขัดกัน ${fmt(s)}`); const live = ["PENDING", "HOLD"].includes(String(s[0])); ok(live === (s[1] === "ACTIVE"), `${w}: ที่ถือขัดกับการจอง ${fmt(s)}`); return s; };
  /** ปล่อยสองคำสั่งให้รอแถวเดียวกันตามลำดับที่กำหนด (ผู้มาก่อนได้ล็อกก่อน) */
  const race = async (on1: [string, unknown[]], first: () => Promise<Rec>, second: () => Promise<Rec>): Promise<[Rec, Rec]> => { const b = await blocker([on1]); try { const p1 = first(); await mustWait(b, 1); let done = false; const p2 = second().finally(() => { done = true; }); for (let i = 0; i < 80 && !done && (await waitersOf(await pidOf(b))) < 2; i++) await sleep(50); await release(b); return await withTimeout(Promise.all([p1, p2]), 60_000, "แข่ง"); } finally { await release(b); } };
  const onDep = (d: string): [string, unknown[]] => [`SELECT id FROM "TripDeparture" WHERE id = $1 FOR UPDATE`, [d]];
  type RX = { id: string; d: string; p: Prod; ref: Rec };
  /** รันคู่ทั้งสองลำดับ ⇒ [ลำดับ AB, ลำดับ BA] แต่ละอัน [ผล A, ผล B, S5] */
  const pair = async (mk: () => Promise<RX>, A: (x: RX) => () => Promise<Rec>, B: (x: RX) => () => Promise<Rec>, lockReq = false) => { const out: { a: string; b: string; s: unknown[]; x: RX }[] = []; for (const ab of [true, false]) { const x = await mk(); const on1: [string, unknown[]] = lockReq ? [`SELECT id FROM "TripSupplierRequest" WHERE "bookingId" = $1 FOR UPDATE`, [x.id]] : onDep(x.d); const fa = A(x), fb = B(x); const [r1, r2] = ab ? await race(on1, fa, fb) : await race(on1, fb, fa); const [ra, rb] = ab ? [r1, r2] : [r2, r1]; for (const r of [ra, rb]) ok((r.ok !== "THROW" || r.code !== "") && r.code !== "BUSY", `พลาดดิบ/BUSY ${fmt(r)}`); const s = await fits(x.id, ab ? "A ก่อน" : "B ก่อน"); await depHeld(x.d); out.push({ a: code(ra), b: code(rb), s, x }); } return out; };
  const fresh = async (o: { auto?: boolean } = {}): Promise<RX> => { const p = await supProd(); if (o.auto) await setS(tA, "oa", [prodSet(p.id, "trips.supplier.autoCancelOnTimeout", true)]); const d = await mkDep(p); const x = await webRequest({ p, dep: d }); return { id: x.id, d, p, ref: x.ref }; };
  const sweepR = (now: Date) => async () => { const s = await sweep(now); return s.ok === "THROW" ? s : ({ ok: true, value: s } as Rec); };
  await sCR("X-1", "ยืนยัน ∥ ตัวกวาด (ที่ถือหมดพอดี): กวาดก่อน ⇒ EXPIRED ทั้งคู่ ผู้ให้บริการได้ REQUEST_CLOSED/EXPIRED · ยืนยันก่อน ⇒ HOLD กวาดไม่แตะ", async () => { needSetup(); const [ab, ba] = await pair(() => fresh({ auto: true }), (x) => () => link(x.id, "CONFIRM", { v: 0, now: plus(24 * HOUR - 1_000) }), () => sweepR(plus(24 * HOUR))); eq([ab.a, ab.s], ["OK", ["HOLD", "ACTIVE", "PAYMENT", "CONFIRMED", null]], "ยืนยันก่อน"); ok(["REQUEST_CLOSED", "REQUEST_EXPIRED"].includes(ba.a), `กวาดก่อน ${ba.a}`); eq(ba.s, ["EXPIRED", "EXPIRED", "SUPPLIER_REQUEST", "EXPIRED", null], "กวาดก่อน"); });
  await sCR("X-2", "ยืนยัน ∥ ร้านยกเลิกการจอง: ยกเลิกก่อน ⇒ ผู้ให้บริการได้ REQUEST_CLOSED · ยืนยันก่อน ⇒ ผู้ยกเลิกได้ STATE_CONFLICT แล้วโหลดใหม่ยกเลิกได้ ⇒ cancelNotice", async () => { needSetup(); const [ab, ba] = await pair(() => fresh(), (x) => () => link(x.id, "CONFIRM", { v: 0 }), (x) => () => shopCancel(x.id)); eq([ab.a, ab.b.split("/")[0], ab.s[0]], ["OK", "STATE_CONFLICT", "HOLD"], "ยืนยันก่อน"); eq([ba.a, ba.b, ba.s], ["REQUEST_CLOSED", "OK", ["CANCELLED", "RELEASED", "SUPPLIER_REQUEST", "CANCELLED", null]], "ยกเลิกก่อน"); okR(await shopCancel(ab.x.id), "ยกเลิกใหม่"); eq((await S5(ab.x.id)).slice(3), ["CANCELLED", "PENDING"], "แจ้ง"); });
  await sR("X-3", "ยืนยัน ∥ ปฏิเสธ (สองคนถือลิงก์เดียว) ⇒ คนแรกชนะ คนหลังเห็น ALREADY_ANSWERED · ที่นั่ง/เงินตามผู้ชนะ", async () => { needSetup(); const [ab, ba] = await pair(() => fresh(), (x) => () => link(x.id, "CONFIRM", { v: 0 }), (x) => () => link(x.id, "DECLINE", { v: 0 })); eq([ab.a, ab.b, ab.s[0]], ["OK", "ALREADY_ANSWERED", "HOLD"], "ยืนยันก่อน"); eq([ba.a, ba.b, ba.s[0]], ["ALREADY_ANSWERED", "OK", "CANCELLED"], "ปฏิเสธก่อน"); });
  await sR("X-4", "ยืนยัน ×2 พร้อมกัน ⇒ ทั้งคู่ OK (คนหลัง replayed) · version ขยับครั้งเดียว · audit 1 · จ่ายทีหลัง: event confirmed 1", async () => { needSetup(); const p = await supProd(); const d = await mkDep(p); const id = await staffReq(p, d, "PAY_LATER"); const f = () => link(id, "CONFIRM", { v: 0 }); const [a, b] = await race(onDep(d), f, f); eq([R(okR(a, "แรก").value).replayed, R(okR(b, "หลัง").value).replayed], [false, true], "ผล"); eq([num((await reqOf(id)).version), num((await bkRow(id)).version), await events(id, "trips.booking.confirmed"), await n1(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "targetId" = $1 AND action = 'trips.supplier.respond'`, [id])], [1, 1, 1, 1], "ครั้งเดียว"); await fits(id, "คู่"); await depHeld(d); });
  await sV("X-5", "ลิงก์ยืนยัน ∥ ร้านบันทึกปฏิเสธแทน ⇒ ผลเดียว อีกฝั่ง ALREADY_ANSWERED ทั้งสองลำดับ", async () => { needSetup(); const [ab, ba] = await pair(() => fresh(), (x) => () => link(x.id, "CONFIRM", { v: 0 }), (x) => () => byStaff(x.id, "DECLINE", { v: 0 })); eq([ab.a, ab.b, ab.s[0], ba.a, ba.b, ba.s[0]], ["OK", "ALREADY_ANSWERED", "HOLD", "ALREADY_ANSWERED", "OK", "CANCELLED"], "ผล"); });
  await sR("X-6", "ยืนยัน ∥ งานหมดเวลาตอบ (แตะแถวคำขออย่างเดียว · รอที่ 2g จริง) ⇒ CAS ตัดสิน: งานชนะ ⇒ ยืนยัน rollback ทั้งก้อน การจองคง PENDING ที่ถือ/งวดเดิม · ยืนยันชนะ ⇒ งานไม่มีผล", async () => { needSetup(); const [ab, ba] = await pair(() => fresh(), (x) => () => link(x.id, "CONFIRM", { v: 0, now: plus(24 * HOUR - 1_000) }), (x) => () => timeoutJob(x.id, plus(24 * HOUR)), true); eq([ab.a, ab.b, ab.s.slice(0, 4)], ["OK", "ALREADY_ANSWERED", ["HOLD", "ACTIVE", "PAYMENT", "CONFIRMED"]], "ยืนยันก่อน"); ok(["REQUEST_EXPIRED", "STATE_CONFLICT"].includes(ba.a), `งานก่อน ${ba.a}`); eq([ba.b, ba.s, iso((await holdOf(ba.x.id)).expiresAt), num((await bkRow(ba.x.id)).version)], ["OK", ["PENDING", "ACTIVE", "SUPPLIER_REQUEST", "EXPIRED", null], plus(36 * HOUR).toISOString(), 0], "rollback"); });
  await sN("X-7", "ส่งรอบใหม่ ∥ ตัวกวาด (ณ ที่ถือหมดพอดี) ⇒ ต่ออายุก่อน = รอบใหม่ กวาดไม่แตะ · กวาดก่อน = REQUEST_CLOSED ไม่มีรอบใหม่", async () => { needSetup(); const mk = async () => { const x = await fresh(); await expireReq(x.id); return x; }; const [ab, ba] = await pair(mk, (x) => () => resend(x.id, { v: 1, now: plus(36 * HOUR - 1_000) }), () => sweepR(plus(36 * HOUR))); eq([ab.a, ab.s, num((await reqOf(ab.x.id)).round)], ["OK", ["PENDING", "ACTIVE", "SUPPLIER_REQUEST", "DRAFT", null], 2], "ต่ออายุก่อน"); eq([ba.a, ba.s, num((await reqOf(ba.x.id)).round)], ["REQUEST_CLOSED", ["EXPIRED", "EXPIRED", "SUPPLIER_REQUEST", "EXPIRED", null], 1], "กวาดก่อน"); });
  await sN("X-8", "หมดเวลาตอบแล้ว: ร้านยืนยันแทน ∥ ส่งรอบใหม่ (คนละพนักงาน) ⇒ ผลเดียว", async () => { needSetup(); const mk = async () => { const x = await fresh(); await expireReq(x.id); return x; }; const [ab, ba] = await pair(mk, (x) => () => byStaff(x.id, "CONFIRM", { v: 1, now: plus(25 * HOUR) }), (x) => () => resend(x.id, { v: 1, who: "apr" })); eq([ab.a, ab.b, ab.s[0]], ["OK", "ALREADY_ANSWERED", "HOLD"], "ยืนยันก่อน"); eq([ba.a, ba.b, ba.s.slice(0, 4)], ["STATE_CONFLICT", "OK", ["PENDING", "ACTIVE", "SUPPLIER_REQUEST", "DRAFT"]], "รอบใหม่ก่อน"); });
  await sCR("X-9", "ร้านยกเลิกรอบ ∥ ยืนยัน · ปฏิเสธ ⇒ จบที่ยกเลิกเสมอ · ยืนยันก่อน ⇒ คำขอ CANCELLED + แจ้ง · ยกเลิกก่อน ⇒ REQUEST_CLOSED · ปฏิเสธก่อน ⇒ DECLINED คงเหตุ", async () => { needSetup(); const cd = (x: RX) => { const v = depV(x.d); return async () => cancelDep(x.d, 0, plus(2 * HOUR), await v); }; const [ab, ba] = await pair(() => fresh(), (x) => () => link(x.id, "CONFIRM", { v: 0 }), cd); eq([ab.a, ab.b, ab.s.slice(0, 1).concat(ab.s.slice(3))], ["OK", "OK", ["CANCELLED", "CANCELLED", "PENDING"]], "ยืนยันก่อน"); eq([ba.a, ba.b, ba.s.slice(3)], ["REQUEST_CLOSED", "OK", ["CANCELLED", null]], "ยกเลิกก่อน"); const x = await fresh(); const [d1] = await race(onDep(x.d), () => link(x.id, "DECLINE", { v: 0 }), async () => cancelDep(x.d, 0, plus(2 * HOUR), num((await q(`SELECT version FROM "TripDeparture" WHERE id = $1`, [x.d]))[0]?.version))); okR(d1, "ปฏิเสธก่อน"); eq([(await fits(x.id, "ปฏิเสธ"))[3], (await reqOf(x.id)).declineReason], ["DECLINED", "FULL"], "คงเหตุ"); });
  await sCR("X-10", "หลังยืนยัน: รับเงิน ∥ ตัวกวาด (หมดเวลาจ่ายพอดี) ⇒ จ่ายชนะ = PART_PAID/PAID คำขอคง CONFIRMED · กวาดชนะ = EXPIRED คำขอ CANCELLED + แจ้ง · เงินไม่ถูกบันทึก", async () => { needSetup(); const mk = async (): Promise<RX> => { const p = await supProd(); const d = await mkDep(p); const x = await confirmed(p, d); return { id: x.id, d, p, ref: x.ref }; }; const [ab, ba] = await pair(mk, (x) => () => pay(x.id, 60_000, plus(25 * HOUR - 1_000)), () => sweepR(plus(25 * HOUR))); eq([ab.a, ab.s[0], ab.s[3], (await money(ab.x.id))[0]], ["OK", "PART_PAID", "CONFIRMED", 1], "จ่ายก่อน"); eq([ba.a, ba.s, (await money(ba.x.id))[0]], ["HOLD_EXPIRED", ["EXPIRED", "EXPIRED", "PAYMENT", "CANCELLED", "PENDING"], 0], "กวาดก่อน"); });
  await sR("X-11", "รับเงิน ∥ ยืนยัน ⇒ ไม่มีเงินเข้าก่อนยืนยัน: จ่ายที่อ่านตอน PENDING ⇒ PENDING_APPROVAL ไม่มีแถวเงิน · การจอง HOLD", async () => { needSetup(); for (let i = 0; i < 4; i++) { const x = await fresh(); const b = await blocker([onDep(x.d)]); let r: Rec[] = []; try { const p1 = link(x.id, "CONFIRM", { v: 0 }); await mustWait(b, 1); const p2 = pay(x.id, 60_000, plus(HOUR)); if (i % 2) await p2; await release(b); r = await withTimeout(Promise.all([p1, p2]), 60_000, "จ่าย∥ยืนยัน"); } finally { await release(b); } okR(r[0] ?? {}, "ยืนยัน"); const s = await fits(x.id, "จ่าย∥ยืนยัน"); const m = (await money(x.id))[0]; if (r[1]?.ok === true) eq([s[0], m], ["PART_PAID", 1], "จ่ายหลังยืนยัน"); else { eq(R(r[1]?.details).reason, "PENDING_APPROVAL", fmt(r[1])); eq([s[0], m], ["HOLD", 0], "ไม่มีเงิน"); } } });
  await sOR("X-12", "เปลี่ยนเวลาออก ∥ ยืนยัน/ปฏิเสธ: เปลี่ยนเวลาก่อน ⇒ ถูกปฏิเสธ (คำขอเปิด) ผู้ให้บริการตอบได้ · ปฏิเสธก่อน ⇒ เปลี่ยนเวลาได้", async () => { needSetup(); const [ab, ba] = await pair(() => fresh(), (x) => () => link(x.id, "CONFIRM", { v: 0 }), (x) => () => moveTime(x.d)); eq([ab.a, ab.b, ba.a, ba.b], ["OK", "SUPPLIER_REQUEST_OPEN", "OK", "SUPPLIER_REQUEST_OPEN"], "ยืนยัน"); const x = await fresh(); const [r1, r2] = await race(onDep(x.d), () => link(x.id, "DECLINE", { v: 0 }), () => moveTime(x.d)); eq([code(r1), code(r2)], ["OK", "OK"], "ปฏิเสธก่อน"); });
  await sR("X-13", "ยืนยัน ∥ ร้านออกลิงก์ใหม่ (2g) ⇒ ลิงก์ใหม่ก่อน = ยืนยัน rollback STATE_CONFLICT การจองคง PENDING · ยืนยันก่อน = ออกลิงก์ใหม่ไม่ได้หรือไม่มีผลต่อการจอง", async () => { needSetup(); const rot = (x: RX) => () => call(async () => ({ ok: true, value: await (SUP.mod?.rotateRequestToken as AnyFn)(tdb(), { tenantId: tA, unitId: uA }, { requestId: (await reqOf(x.id)).id, expectedVersion: 0, now: plus(HOUR) }) }), "rotate"); const [ab, ba] = await pair(() => fresh(), (x) => () => link(x.id, "CONFIRM", { v: 0 }), rot, true); eq([ab.a, ab.s[0]], ["OK", "HOLD"], "ยืนยันก่อน"); eq([ba.a, ba.b, ba.s.slice(0, 4)], ["STATE_CONFLICT", "OK", ["PENDING", "ACTIVE", "SUPPLIER_REQUEST", "DRAFT"]], "ลิงก์ใหม่ก่อน"); });
  await sCR("X-14", "ลูกค้ายกเลิกเอง ∥ ร้านยกเลิก ∥ ตัวกวาด บนการจองที่ยืนยันแล้ว ⇒ ปิดคำขอครั้งเดียว (version +1) · cancelNotice PENDING", async () => { needSetup(); for (const k of [0, 1, 2]) { const p = await supProd(); const d = await mkDep(p); const x = await confirmed(p, d); const v0 = num((await reqOf(x.id)).version); const fs = [() => selfCancel(x, plus(25 * HOUR - 1_000)), () => shopCancel(x.id, { now: plus(25 * HOUR - 1_000) }), sweepR(plus(25 * HOUR))]; const b = await blocker([onDep(d)]); let rs: Rec[] = []; try { const ps = [0, 1, 2].map((i) => fs[(i + k) % 3]()); await waitBlocked(await pidOf(b), 3, 6_000); await release(b); rs = await withTimeout(Promise.all(ps), 60_000, "สามฝ่าย"); } finally { await release(b); } for (const r of rs) ok(r.ok !== "THROW" && r.code !== "BUSY", fmt(r)); const s = await fits(x.id, "สามฝ่าย"); eq([s[3], s[4], num((await reqOf(x.id)).version) - v0], ["CANCELLED", "PENDING", 1], `ลำดับ ${k}`); await depHeld(d); } });
  await sCV("X-15", "จังหวะสุ่ม (คู่ละ 10 รอบ): ยืนยัน ∥ กวาด · ยืนยัน ∥ ยกเลิกรอบ · ยืนยัน ∥ ร้านยกเลิก · กวาดหลายรอบ ∥ ปฏิเสธ ⇒ deadlock ของฐาน +0 · สถานะไม่ขัดกันทุกแถว · ตัวนับตรง", async () => {
    needSetup(); const dl = async () => { await sleep(1_500); return n1(`SELECT deadlocks::int AS n FROM pg_stat_database WHERE datname = current_database()`); }; const a0 = await dl(); const T: Record<string, number> = {}; const p = await supProd(); await setS(tA, "oa", [prodSet(p.id, "trips.supplier.autoCancelOnTimeout", true)]); const t1 = plus(24 * HOUR - 1_000);
    const K: [string, (x: RX) => Promise<Rec>][] = [["กวาด", sweepR(plus(24 * HOUR))], ["ยกเลิกรอบ", (x) => cancelDep(x.d, 0, t1)], ["ร้านยกเลิก", (x) => shopCancel(x.id, { now: t1 })]]; for (const [k, f] of K) for (let i = 0; i < 10; i++) { const d = await mkDep(p); const w = await webRequest({ p, dep: d }); const x: RX = { id: w.id, d, p, ref: w.ref }; const lead = Math.floor(Math.random() * 60) - 30; const [ra, rb] = await withTimeout(Promise.all([(async () => { if (lead > 0) await sleep(lead); return link(x.id, "CONFIRM", { v: 0, now: t1 }); })(), (async () => { if (lead < 0) await sleep(-lead); return f(x); })()]), 60_000, k); for (const r of [ra, rb]) ok(r.ok !== "THROW" && r.code !== "BUSY", `${k} ${fmt(r)}`); const kk = `${k}:${code(ra)}∥${code(rb)}`; T[kk] = (T[kk] ?? 0) + 1; await fits(x.id, k); await depHeld(d); }
    for (let i = 0; i < 5; i++) { const xs: RX[] = []; for (let j = 0; j < 3; j++) { const d = await mkDep(p); const w = await webRequest({ p, dep: d }); xs.push({ id: w.id, d, p, ref: w.ref }); } await Promise.all([sweepR(plus(24 * HOUR))(), ...xs.map((x) => link(x.id, "DECLINE", { v: 0, now: t1 }))]); for (const x of xs) { await fits(x.id, "กวาดหลายรอบ"); await depHeld(x.d); } } console.log(`      ℹ️ ${JSON.stringify(T)}`); eq((await dl()) - a0, 0, "deadlock");
  });
  groupLine("X");

  // ═══════════════ L ลำดับล็อก ═══════════════
  section("L", "ลำดับล็อก: 1a (รอบ) ก่อนทุกชั้น · แถวคำขอ (2g) หลัง 1a เสมอ");
  /** แถวว่างให้ล็อกไหม (NOWAIT จากการเชื่อมต่ออื่น) */
  const free = async (table: string, where: string, v: string) => { const c = await newClient(); try { await c.query("BEGIN"); await c.query(`SELECT 1 FROM "${table}" WHERE "${where}" = $1 FOR UPDATE NOWAIT`, [v]); return true; } catch (e) { if (pgCode(e) === "55P03") return false; throw e; } finally { await release(c, "ROLLBACK"); } };
  const at1a = async (x: RX, f: () => Promise<Rec>, w: string) => { const b = await blocker([onDep(x.d)]); try { const p = f(); await mustWait(b, 1); eq([await free("TripHold", "bookingId", x.id), await free("TripBooking", "id", x.id), await free("TripSupplierRequest", "bookingId", x.id), await free("TripPaymentDue", "bookingId", x.id)], [true, true, true, true], `${w}: ถือล็อกชั้นหลังก่อน 1a`); await release(b); okR(await withTimeout(p, 40_000, w), w); } finally { await release(b); } };
  const at2g = async (x: RX, f: () => Promise<Rec>, w: string) => { const b = await blocker([[`SELECT id FROM "TripSupplierRequest" WHERE "bookingId" = $1 FOR UPDATE`, [x.id]]]); try { const p = f(); await mustWait(b, 1); eq(await free("TripDeparture", "id", x.d), false, `${w}: รอคำขอโดยไม่ถือ 1a`); await release(b); okR(await withTimeout(p, 40_000, w), w); } finally { await release(b); } };
  await sV("L-1", "ตอบ (ลิงก์ยืนยัน/ปฏิเสธ · ร้านบันทึกแทน) รออยู่ที่รอบ ⇒ ยังไม่ถือที่ถือ/การจอง/คำขอ/งวด", async () => { needSetup(); const a = await fresh(), b = await fresh(), c0 = await fresh(); await at1a(a, () => link(a.id, "CONFIRM"), "ยืนยัน"); await at1a(b, () => link(b.id, "DECLINE"), "ปฏิเสธ"); await at1a(c0, () => byStaff(c0.id, "CONFIRM"), "บันทึกแทน"); });
  await sN("L-2", "ส่งรอบใหม่ รออยู่ที่รอบ ⇒ ยังไม่ถือชั้นหลัง · รอที่คำขอ ⇒ ถือ 1a อยู่", async () => { needSetup(); const a = await fresh(), b = await fresh(); await expireReq(a.id); await expireReq(b.id); await at1a(a, () => resend(a.id), "รอบใหม่"); await at2g(b, () => resend(b.id), "รอบใหม่"); });
  await sR("L-3", "ตอบ รอที่คำขอ ⇒ ถือ 1a อยู่ (สลับลำดับ = 40P01 จริงตามผลผู้ตรวจใบ)", async () => { needSetup(); const a = await fresh(), b = await fresh(); await at2g(a, () => link(a.id, "CONFIRM"), "ยืนยัน"); await at2g(b, () => link(b.id, "DECLINE"), "ปฏิเสธ"); });
  await sCR("L-4", "เส้นปิดคำขอทุกเส้น (ร้านยกเลิก · ตัวกวาด · ร้านยกเลิกรอบ · โอนคืนเสร็จ) รอที่คำขอ ⇒ ถือ 1a อยู่", async () => { needSetup(); const a = await fresh(); await at2g(a, () => shopCancel(a.id), "ร้านยกเลิก"); const b = await fresh(); await at2g(b, () => cancelDep(b.d, 0), "ยกเลิกรอบ"); const p = await supProd(); const d = await mkDep(p); const x = await confirmed(p, d); okR(await pay(x.id, 200_000, plus(2 * HOUR)), "จ่าย"); const rq = await refundAll(x.id, plus(3 * HOUR)); await at2g({ id: x.id, d, p, ref: x.ref }, () => execRefund(rq, plus(4 * HOUR)), "โอนคืน"); const c0 = await fresh(); await at2g(c0, sweepR(plus(36 * HOUR)), "กวาด"); });
  groupLine("L");

  // ═══════════════ O ร้านเอง +0 ═══════════════
  section("O", "สินค้าของร้านเอง: คำสั่ง SQL +0 ทุกเส้นที่แตะ");
  const measureOwn = async () => {
    const p = await mkProd(), pc = await mkProd(); await setS(tA, "oa", [prodSet(pc.id, "trips.sell.confirmMode", "SHOP_CONFIRMS")]); const web = async (pp: Prod) => { const d = await mkDep(pp); const h = await holdT(PUB(), [line({ p: pp, dep: d, a: 2, c: 1 })]); okR(h.r, "ถือ"); return { d, h }; }; const out: Record<string, number> = {}; const m = async (k: string, f: () => Promise<Rec>) => { let r: Rec = {}; out[k] = await countSql(async () => { r = await f(); }); if (r.ok !== true) throw new AssertFail(`${k}: ${fmt(r)}`); return r; };
    const a = await web(p); const ra = await m("confirmPublic", () => confirmT(a.h)); const ida = String(ref0(ra, "a").bookingId); await m("cancelHold", () => shopCancel(ida)); const ls = [line({ p, dep: await mkDep(p), a: 2, c: 1 })]; const q1 = await qv(SC(), ls); await m("bookNow", () => bookNow(SC(), ls, "PAY_LATER", {}, { q0: q1 }));
    for (const [k, decision] of [["approve", "APPROVE"], ["reject", "REJECT"]] as const) { const x = await web(pc); const id = String(ref0(await confirmT(x.h), k).bookingId); await m(k, () => tr("approveTripBooking", SC(), { bookingId: id, expectedVersion: 0, decision, reason: "ทดสอบ" })); }
    await sweep(plus(60 * 24 * HOUR)); const s = await web(p); okR(await confirmT(s.h), "sweep"); await m("sweep", sweepR(plus(HOUR))); const cd = await web(p); okR(await confirmT(cd.h), "cd"); const v = await depV(cd.d); await m("cancelDeparture", () => cancelDep(cd.d, 0, plus(MIN), v)); const ud = await web(p); await m("updateDeparture", () => moveTime(ud.d));
    const pd = await web(p); const pid = String(ref0(await confirmT(pd.h), "pay").bookingId); await m("pay", () => pay(pid, 280_000, plus(MIN))); const rq = await refundAll(pid, plus(HOUR)); await m("refundExecute", () => execRefund(rq, plus(2 * HOUR))); return out;
  };
  const keyed = (o: Record<string, number>) => Object.fromEntries(Object.keys(OWN_SQL).map((k) => [k, o[k]]));
  await st("O-1", `งบ SQL ร้านเองทุกเส้นที่รอบนี้แตะ = ฐานเดิมพอดี ${fmt(OWN_SQL)}`, async () => { needSetup(); await measureOwn(); const m = keyed(await measureOwn()); console.log(`      ℹ️ วัดได้ ${fmt(m)}`); eq(m, OWN_SQL, "คำสั่ง"); });
  await sAll("O-2", "งบ SQL ของการจองผู้ให้บริการ: ตอบยืนยัน ≤ 32 · ปฏิเสธ ≤ 32 · รอบใหม่ ≤ 26 · เส้นปิดคำขอ ≤ ร้านเอง + 2", async () => {
    needSetup(); const m: Record<string, number> = {}; const c = async (k: string, f: () => Promise<Rec>) => { let r: Rec = {}; m[k] = await countSql(async () => { r = await f(); }); okR(r, k); }; const a = await fresh(), b = await fresh(), e = await fresh(), x = await fresh(), d = await fresh(); await expireReq(e.id); const ra = (await reqOf(a.id)).id, rb = (await reqOf(b.id)).id, re = (await reqOf(e.id)).id; await c("ยืนยัน", () => call(SB.mod?.respondSupplierRequestByLink, "l", { tenantId: tA, unitId: uA, requestId: ra }, ansInput("CONFIRM", 0, {}), { now: plus(HOUR) })); await c("ปฏิเสธ", () => call(SB.mod?.respondSupplierRequestByLink, "l", { tenantId: tA, unitId: uA, requestId: rb }, ansInput("DECLINE", 0, {}), { now: plus(HOUR) })); await c("รอบใหม่", () => call(SB.mod?.resendSupplierRequest, "s", cx("oa"), { unitId: uA, requestId: re, expectedVersion: 1 }, { now: plus(25 * HOUR) })); await c("ยกเลิก", () => shopCancel(x.id)); const v = await depV(d.d); await c("ยกเลิกรอบ", () => cancelDep(d.d, 0, plus(2 * HOUR), v)); console.log(`      ℹ️ วัดได้ ${fmt(m)}`); ok(m["ยืนยัน"] <= 32 && m["ปฏิเสธ"] <= 32 && m["รอบใหม่"] <= 26 && m["ยกเลิก"] <= OWN_SQL.cancelHold + 2 && m["ยกเลิกรอบ"] <= OWN_SQL.cancelDeparture + 2, fmt(m));
  });
  await st("O-3", "ร้านเอง: ยกเลิก/กวาด/ยกเลิกรอบ ⇒ snapshot ไบต์เดิม · ไม่มีแถวคำขอเกิด · ตัวเลือกยกเลิกรอบเดิม", async () => { needSetup(); const p = await mkProd(); const n0 = await nT("TripSupplierRequest"); const mk = async () => { const d = await mkDep(p); const id = String(ref0(await bookNow(SC(), [line({ p, dep: d })], "PAY_NOW"), "จอง").bookingId); return { id, d, s: JSON.stringify((await bkRow(id)).policySnapshot) }; }; const a = await mk(), b = await mk(), c0 = await mk(); okR(await shopCancel(a.id), "ยกเลิก"); okR(await cancelDep(c0.d, 0, plus(MIN)), "ยกเลิกรอบ"); await sweep(plus(HOUR)); eq([(await bkRow(a.id)).status, (await bkRow(b.id)).status, (await bkRow(c0.id)).status, await nT("TripSupplierRequest")], ["CANCELLED", "EXPIRED", "CANCELLED", n0], "ผล"); for (const x of [a, b, c0]) ok(JSON.stringify((await bkRow(x.id)).policySnapshot) === x.s, "snapshot"); eq((await q(`SELECT "cancelOptions" AS o FROM "TripDeparture" WHERE id = $1`, [c0.d]))[0]?.o, ["MOVE_DATE", "REFUND_100"], "ตัวเลือก"); });
  groupLine("O");

  // ═══════════════ T ข้อตรึงของ a2a (ผู้ตรวจโค้ด) ═══════════════
  section("T", "ข้อตรึงของ a2a ที่ชุดเดิมยังไม่มี (เขียวตั้งแต่รอบ 0)");
  await st("T-1", "แถวคำขอชน unique (มีแถวของการจองนี้อยู่ก่อน) ⇒ STATE_CONFLICT SUPPLIER_REQUEST_FAILED · ธุรกรรมของผู้เรียกยังใช้ได้ · ไม่มีการจองค้าง", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const h = await holdT(SC(), [line({ p, dep: d })], C()); okR(h.r, "ถือ"); const pr = okR(await tr("prepareTripConfirm", h.ctx, confirmBody(h), C()), "เตรียม"); const P0 = R(R(pr.value).prepared); const bid = String(asArr(P0.lines)[0]?.bookingId); const cid = await insertRow(pool, "TripSupplierRequest", { id: rid("tsr"), tenantId: tA, unitId: uA, bookingId: bid, supplierId: p.sup, channel: "LINK", status: "DRAFT", responseTokenHash: hex(32), respondBy: plus(HOUR), requestSnapshot: "{}", idempotencyKey: `other:${bid}`, updatedAt: new Date() }); let alive = 0;
    try { const r = await call(async () => tdb().$transaction(async (tx: unknown) => { try { return await (TR?.finalizeTripsInTx as AnyFn)(tx, h.ctx, [], { prepared: P0, basketId: R(h.r.value).basketId }); } catch (e) { alive = num(((await ((tx as Rec).$queryRawUnsafe as AnyFn).call(tx, "SELECT 1 AS x")) as Rec[])[0]?.x); throw e; } }), "finalize"); eq([r.code, R(r.details).reason, alive], ["STATE_CONFLICT", "SUPPLIER_REQUEST_FAILED", 1], "ผล"); eq(await n1(`SELECT count(*)::int AS n FROM "TripBooking" WHERE id = $1`, [bid]), 0, "การจอง"); eq((await q(`SELECT purpose, "bookingId" FROM "TripHold" WHERE id = ANY($1::text[])`, [R(h.r.value).holdIds]))[0], { purpose: "PAYMENT", bookingId: null }, "ที่ถือ"); } finally { await pool.query(`DELETE FROM "TripSupplierRequest" WHERE id = $1`, [cid]); }
  });
  const rule = (p: Prod, params: Rec) => insertRow(pool, "TripPriceRule", { id: rid("ru"), tenantId: tA, unitId: uA, productId: p.id, kind: params.kind, code: params.code ?? null, params: JSON.stringify(params), priority: 0, active: true, usedCount: 0, updatedAt: new Date() });
  for (const [k, mode] of ["ปกติ", "ราคาแก้มือ", "ที่นั่งฟรี", "โปรโมชัน"].entries()) await st(`T-${k + 2}`, `ยอดเท่าร้านเองทุกคอลัมน์/รายการ/งวด + ทุน 55.55% (เด็กเหมา ฿333.33 · ทารก 0): ${mode} + ทารก + รายการเสริม`, async () => {
    needSetup(); const one = async (sup: boolean) => { const p = sup ? await supProd() : await mkProd(); const inf = rid("pt"), ex = rid("ex"); await insertRow(pool, "TripPaxType", { id: inf, tenantId: tA, unitId: uA, productId: p.id, code: "INFANT", label: JSON.stringify({ th: "ทารก", en: "Infant" }), countsCapacity: false, active: true, sortOrder: 2, updatedAt: new Date() }); await insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: tA, unitId: uA, productId: p.id, paxTypeId: inf, currency: "THB", amountMinor: 0, priority: 0, updatedAt: new Date() }); await insertRow(pool, "TripExtra", { id: ex, tenantId: tA, unitId: uA, productId: p.id, kind: "EQUIPMENT", basis: "PER_BOOKING", mandatory: false, priceMinor: 50_000, currency: "THB", taxKind: "VAT7", name: JSON.stringify({ th: "กล้อง" }), active: true, updatedAt: new Date() });
      if (sup) { await mkCost(p, { costBp: 5_555 }); await mkCost(p, { pax: p.child, net: 33_333 }); } const pc = `QC${hex(3)}`.toUpperCase(); if (mode === "ที่นั่งฟรี") await rule(p, { kind: "FREE_LEADER", everyPaid: 5, freeQty: 1, paxTypeCode: "ADULT" }); if (mode === "โปรโมชัน") await rule(p, { kind: "PROMO_CODE", code: pc, discountBp: 1_000, maxUses: 10 }); const d = await mkDep(p, { startsAt: new Date("2027-05-21T01:00:00Z"), capacity: 40 });
      const l = line({ p, dep: d, a: mode === "ที่นั่งฟรี" ? 11 : 3, c: 2, extra: { extras: [{ extraId: ex, qty: 2 }], ...(mode === "โปรโมชัน" ? { promoCode: pc } : {}) } }); (l.pax as Rec[]).push({ paxTypeId: inf, qty: 1 }); const v = await qv(SC(), [l]); const inp = { quote: { lines: [l] }, quoteId: v.quoteId, quoteExpiresAt: v.expiresAt, idempotencyKey: `n${hex(6)}`, booker: booker(), pay: { method: "PAY_NOW" }, ...(mode === "ราคาแก้มือ" ? { priceOverrides: [{ itemRef: "seat:ADULT", unitMinor: 95_000, reason: "ลูกค้าประจำของร้านมานานมาก" }] } : {}) }; const op = { ...(sup ? C() : {}), canOverride: true }; let r = await tr("bookTripsNow", SC(), inp, op); if (r.ok !== true && r.code === "PRICE_CHANGED") { const nq = R(R(r.details).quote); r = await tr("bookTripsNow", SC(), { ...inp, quoteId: nq.quoteId, quoteExpiresAt: nq.expiresAt, idempotencyKey: `n${hex(6)}` }, op); }
      const id = String(ref0(r, `จอง sup=${sup}`).bookingId); const b = await bkRow(id); return { m: BCOL.slice(1).map((c) => b[c]), it: await q(`SELECT kind, qty, "unitPriceMinor", "amountMinor", "amountSatang", "vatSatang", commissionable, "passThrough", "taxKind", "priceSource" FROM "TripBookingItem" WHERE "bookingId" = $1 ORDER BY kind, "unitPriceMinor", qty, "amountSatang"`, [id]), du: await q(`SELECT seq, kind, "dueAt", "amountSatang", status FROM "TripPaymentDue" WHERE "bookingId" = $1 ORDER BY seq`, [id]), snap: R(b.policySnapshot), st: b.status }; };
    const o = await one(false), s = await one(true); eq([s.m, s.it, s.du], [o.m, o.it, o.du], "ยอด"); ok(s.du.length > 0 && s.it.length > 2, "ฟิกซ์เจอร์ว่าง"); eq(s.st, "PENDING", "สถานะ"); const want: Rec = { "seat:CHILD": 66_666, "seat:INFANT": 0, "seat:ADULT": (mode === "ที่นั่งฟรี" ? 9 : 3) * 55_550, "seat:ADULT:free": 2 * 55_550 }; const seats = asArr(s.snap.lines).filter((y) => y.kind === "SEAT"); ok(mode !== "ราคาแก้มือ" || seats.some((y) => y.itemRef === "seat:ADULT" && num(y.unitMinor) === 95_000), "ราคาแก้มือไม่มีผล"); ok(mode !== "โปรโมชัน" || num(s.m[1]) > 0, "ส่วนลดไม่มีผล"); ok(mode !== "ที่นั่งฟรี" || seats.some((y) => y.itemRef === "seat:ADULT:free"), "ไม่มีบรรทัดที่นั่งฟรี"); for (const y of seats) eq(y.costSatang, want[String(y.itemRef)], `ทุน ${String(y.itemRef)}`);
  });
  await st("T-6", "ผู้ขายของสินค้าเปลี่ยนขณะ confirmTrips รอล็อกตะกร้า (ก→ข · →ร้าน) ⇒ STATE_CONFLICT PRODUCT_SOURCE_CHANGED · เก็บสินค้า/เปลี่ยนชนิดแทรก ⇒ ปฏิเสธ · ไม่มีการจอง/คำขอ", async () => {
    needSetup(); const cases: [string, (c: pg.Client, p: Prod) => Promise<unknown>, string | undefined][] = [["ก→ข", async (c, p) => flip(c, p.id, await mkSup()), "PRODUCT_SOURCE_CHANGED"], ["→ร้าน", (c, p) => flip(c, p.id, null), "PRODUCT_SOURCE_CHANGED"], ["เก็บสินค้า", (c, p) => c.query(`UPDATE "TripProduct" SET status = 'ARCHIVED' WHERE id = $1`, [p.id]), undefined], ["ชนิด", (c, p) => c.query(`UPDATE "TripProduct" SET "productType" = 'ATTRACTION' WHERE id = $1`, [p.id]), undefined]];
    for (const [w, f, why] of cases) { const p = await supProd(); const d = await mkDep(p); const h = await holdT(PUB(), [line({ p, dep: d })], W()); okR(h.r, "ถือ"); const nb = [await nT("TripBooking"), await nT("TripSupplierRequest")]; const b = await blocker([[`SELECT id FROM "SellBasket" WHERE id = $1 FOR UPDATE`, [R(h.r.value).basketId]]]); let r: Rec = {}; try { const pc = confirmT(h, W()); await mustWait(b, 1); await f(b, p); await release(b); r = await withTimeout(pc, 40_000, w); } finally { await release(b); } ok(r.ok === false && r.code !== "BUSY" && (!why || (r.code === "STATE_CONFLICT" && R(r.details).reason === why)), `${w}: ${fmt(r)}`); eq([await nT("TripBooking"), await nT("TripSupplierRequest")], nb, w); }
  });
  await st("T-7", "G-7 แบบแน่น: ทางที่ยังกันแม้ถือธงจริง ต้องปฏิเสธด้วยเหตุ \"ของผู้ให้บริการ\" (ไม่ใช่อินพุตผิด) — คำขอเดียวกันบนสินค้าร้านเองต้องสำเร็จทุกเส้น", async () => {
    needSetup(); const a = await agentFx(); const party = String((await bkRow(ref0(await bookNow(SC(), [line(await (async () => { const o = await mkProd(); return { p: o, dep: await mkDep(o) }; })())], "PAY_LATER"), "ผู้จอง").bookingId)).bookerPartyId);
    const run = async (p: Prod) => { const d = await mkDep(p); const ls = [line({ p, dep: d, a: 1 })]; const out: Record<string, string> = {}; out["ลิงก์เอเจนซี่"] = code((await holdT(PUB(), ls, W(), { at: { attribution: { linkId: a.link } } })).r); const q0 = await qv(PUB(), ls); out["tripSellable.hold"] = code(await call(R(TR?.tripSellable).hold, "tripSellable.hold", PUB(), { quote: { lines: ls }, quoteId: q0.quoteId, quoteExpiresAt: q0.expiresAt, idempotencyKey: `h${hex(6)}`, basketToken: `bt${hex(16)}` }, W()));
      const pol = okR(await tr("loadCapacityPolicies", SC(), { departureIds: [d] }), "policies").value; for (const [n, f] of [["true", true], ["รูปธง", { channel: "COUNTER" }]] as const) { let r: Rec = {}; try { await tdb().$transaction(async (tx: unknown) => { r = await call(async () => (TR?.reserveInTx as AnyFn)(tx, SC(), [{ layer: "1a", table: "TripDeparture", id: d, sortKey: d }], { op: "HOLD", qtyPublic: 1, qtyAllot: 0, policies: pol, supplierSale: f }), "reserveInTx"); throw new Error("ย้อน"); }); } catch { /* ย้อนเสมอ */ } out[`reserveInTx ${n}`] = r.ok === true ? "OK" : code(r); }
      out.placeHold = code(await tr("placeHold", SC(), { departureId: d, qty: 1, idempotencyKey: `ph${hex(6)}` }, C())); const full = await mkDep(p, { capacity: 1 }); okR(await bookNow(SC(), [line({ p, dep: full, a: 1 })], "PAY_LATER", p.sup ? C() : {}), "เต็มรอบ"); out["รายการรอ"] = code(await tr("joinWaitlist", SC(), { departureId: full, qty: 1, partyId: party, idempotencyKey: `jw${hex(6)}` })); return out; };
    const o = await run(await mkProd()), s = await run(await supProd()); eq(Object.values(o), Object.keys(o).map(() => "OK"), `ร้านเองต้องได้ทุกเส้น ${fmt(o)}`); eq(s, { "ลิงก์เอเจนซี่": "NOT_FOUND", "tripSellable.hold": "NOT_FOUND", "reserveInTx true": "SLOT_CLOSED/SUPPLIER_NOT_WIRED", "reserveInTx รูปธง": "SLOT_CLOSED/SUPPLIER_NOT_WIRED", placeHold: "SLOT_CLOSED/SUPPLIER_NOT_WIRED", "รายการรอ": "SLOT_CLOSED/SUPPLIER_NOT_WIRED" }, "ผู้ให้บริการ");
  });
  groupLine("T");

  // ═══════════════ I ข้อคงที่ ═══════════════
  section("I", "ข้อคงที่ท้ายชุด (ทุกแถวที่ชุดนี้สร้าง)");
  await sAll("I-1", "ไม่เหลือคำขอเปิดของการจองที่จบแล้ว และไม่มีการจองที่เดินต่อโดยคำขอไม่ CONFIRMED (ยกเว้นรอบที่ร้านยกเลิก)", async () => { needSetup(); const bad = await q<Rec>(`SELECT b.id, b.status AS b, r.status AS r, r."cancelNotice" AS n, d.status AS d FROM "TripBooking" b JOIN "TripSupplierRequest" r ON r."bookingId" = b.id JOIN "TripDeparture" d ON d.id = b."departureId" WHERE b."tenantId" = $1`, [tA]); ok(bad.length >= 60, `แถวน้อยผิดปกติ ${bad.length}`); eq(bad.filter((x) => !((FIT[String(x.b)] ?? []).includes(String(x.r)) || (x.d === "CANCELLED" && x.r === "CANCELLED"))), [], "คู่ขัดกัน"); });
  await sAll("I-2", "cancelNotice มีเมื่อเคยยืนยันแล้วถูกปิดเท่านั้น · DECLINED มีเหตุ · ทุกการจองที่ไม่เคยขายไม่มีคำขอคืนเงิน/แถวเงิน (เว้นรับเงินช้า)", async () => { needSetup(); eq(await n1(`SELECT count(*)::int AS n FROM "TripSupplierRequest" WHERE "tenantId" = $1 AND ((status = 'CANCELLED' AND "respondedAt" IS NOT NULL) <> ("cancelNotice" = 'PENDING' AND "cancelNotice" IS NOT NULL))`, [tA]), 0, "cancelNotice"); eq(await n1(`SELECT count(*)::int AS n FROM "TripSupplierRequest" r JOIN "TripMoneyEvent" m ON m."bookingId" = r."bookingId" WHERE r."tenantId" = $1 AND r.status IN ('DRAFT','SENT','VIEWED','EXPIRED','DECLINED')`, [tA]), 0, "เงินบนคำขอที่ไม่เคยยืนยัน"); });
  await st("I-3", "ตัวนับที่นั่งทุกรอบ: held = Σ ที่ถือ ACTIVE · sold ≥ 0 · sold + held ≤ ความจุ", async () => { needSetup(); eq(await n1(`SELECT count(*)::int AS n FROM "TripDeparture" d WHERE d."tenantId" = $1 AND (d.held <> (SELECT COALESCE(sum(h."qtyPublic" + h."qtyAllot"), 0) FROM "TripHold" h WHERE h."departureId" = d.id AND h.status = 'ACTIVE') OR d.sold < 0 OR d.sold + d.held > d.capacity)`, [tA]), 0, "ตัวนับ"); });
  groupLine("I");

  // ═══════════════ F โครงสร้าง ═══════════════
  section("F", "โครงสร้าง (grep)");
  const srcFiles = () => walk(join(ROOT, "src")).map((f) => ({ rel: relative(ROOT, f).replace(/\\/g, "/"), src: readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "") }));
  await sAll("F-1", "ยังไม่มีช่องทางใดเรียกได้: ผู้ออกธงขายนอกไฟล์นิยาม = 0 · trips/index.ts และ public.ts ไม่ส่งออกเส้นตอบ/รอบใหม่ · src/app · components · actions · platform ไม่เรียก · ไม่มีหน้า /sp", () => { const fs = srcFiles(); eq(fs.filter((x) => x.rel !== "src/lib/modules/trips/supplier-sale.ts" && /\bsupplierSaleGrant\b/.test(x.src)).map((x) => x.rel), [], "ผู้ออกธง"); eq(fs.filter((x) => x.rel !== "src/lib/modules/trips/supplier-booking.ts" && /\b(respondSupplierRequestByLink|recordSupplierAnswer|resendSupplierRequest)\b/.test(x.src)).map((x) => x.rel), [], "ผู้เรียก"); eq(fs.filter((x) => x.rel.startsWith("src/app/sp/")).length, 0, "/sp"); });
  await sAll("F-2", "ไฟล์ trips ที่ import โมดูล supplier มีเฉพาะ supplier-*.ts · เส้นตอบไม่ล็อกสินค้า (ไม่เรียก lockProductsInTx/assertProductSellableInTx) · ไม่คิดเวลาเอง (ใช้ supplierPayUntilOf + supplierWindowFor)", () => { const imp = tripsSrc.filter((x) => /["'](@\/lib\/modules\/supplier|\.\.\/supplier)["'/]/.test(x.src)).map((x) => x.rel); eq(imp.filter((x) => !/\/trips\/supplier-[\w-]+\.ts$/.test(x)), [], "ผู้ import"); const s = tripsSrc.find((x) => x.rel.endsWith("/supplier-booking.ts"))?.src ?? ""; ok(!/lockProductsInTx|assertProductSellableInTx/.test(s), "ล็อกสินค้า"); ok(/supplierPayUntilOf\(/.test(s) && /supplierWindowFor\(/.test(s), "สูตรเวลา"); });
  await st("F-3", "ด่านถาวรยังอยู่: รับเงินช้าตรวจ forSale อย่างเดียว (สินค้าผู้ให้บริการ ⇒ REFUND) · publishProduct ปฏิเสธ SUPPLIER · ตัวกันของ a2a ใน changeImpl", () => { const s = (f: string) => srcOf(`src/lib/modules/${f}`); const lp = s("trips/late-payment.ts").split("\n").find((l) => /await assertProductSellableInTx\(/.test(l)) ?? ""; ok(/\{ forSale: true \}/.test(lp), "late-payment"); ok(/row\?\.sourceKind === "SUPPLIER"\) return fail/.test(s("trips/products.ts")), "publish"); ok(s("trips/booking.ts").includes("SUPPLIER_CHANGE_NOT_READY"), "change"); });
  groupLine("F");

  if (NET.length) record("E-NET", "ไม่มีเครือข่ายออก", "FAIL", NET.slice(0, 5).join(" · "));
  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : cks.some((c) => c.res === "NOTBUILT") ? 2 : 0;
} catch (e) {
  console.log(`\n💥 ${LABEL} ล้มกลางทาง: ${errMsg(e)}`);
  exitCode = 1;
} finally {
  try { await cleanupTenants(tenantIds); await cleanupGlobal(); for (const t of tenantIds) await pool.query(`DELETE FROM "ChatRateBucket" WHERE "key" LIKE $1`, [`%${t}%`]); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  const left = await n1(`SELECT ((SELECT count(*) FROM "Tenant" WHERE slug LIKE $1) + (SELECT count(*) FROM "TripSupplierRequest" WHERE "tenantId" LIKE 's12a2b%'))::int AS n`, [`${SLUG}%`]).catch(() => -1);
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
