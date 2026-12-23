// QC — TRIPS S1.1 รอบ a1 (เต็ม) · ทะเบียนผู้ให้บริการ · สินค้าภายนอก (setProductSupplier) · ด่านกันขายสินค้าผู้ให้บริการทุกทาง · migration เพิ่มอย่างเดียว · สิทธิ์ · แยกร้าน · audit · ยิงพร้อมกัน
// oracle ของผู้เขียนข้อสอบรอบ 0 (19 ธ.ค. 2569 · ฐาน wip/trips-s1.1 · เขียนก่อนมีโค้ด) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// ที่มา: ledger/trips-briefs/S1.1-current.md (ใบสรุปรอบ a1 · ชนะเมื่อขัด) · S1.1.md §2.1 §2.2 §2.4 §4 §5 · OQ281 (ค่าแนะนำ Q1–Q9) · สมมุติฐานสัญญา ledger/wo-notes/trips-S1.1a1-oracle.md
// กลุ่ม: PC ตัวควบคุม (เขียวตั้งแต่รอบ 0) · M migration · R ทะเบียน · P สินค้าภายนอก · G ด่านกันขาย · S สิทธิ์ · T แยกร้าน · A audit · X ยิงพร้อมกัน · F โครงสร้าง (grep)
// 🔴 "ยังไม่สร้าง" (NOTBUILT): ข้อสัญญาใหม่ทุกข้อขึ้นกับธงของชิ้นที่ข้อนั้นทดสอบ — MIG (คอลัมน์ TripSupplier.sellerRole) · SUP (facade supplier มี createSupplier) ·
//    SPS (facade trips มี setProductSupplier) · GATE (products.ts มีรหัส SUPPLIER_NOT_WIRED) — ธงเท็จ ⇒ NOTBUILT ไม่ว่าผลเป็นอย่างไร · ธงจริง ⇒ PASS/FAIL ตามจริง
//    ฟิกซ์เจอร์ล้ม = FAIL เสมอ (FixFail) ⇒ รอบ 0 ที่ไม่มี FAIL = ฟิกซ์เจอร์/ทางขายจริงวิ่งบนฐาน · ข้อ "เขียวทั้งก่อน/หลัง" (G-10 G-11 P-12 PC-*) ใช้ st ธรรมดา
// 🔴 ร้านชั่วคราว slug `trips-s11a1-*` + ตัวตนเอเจนซี่ `QC-S11A1*` ลบใน finally + กวาดค้างตอนเริ่ม · ไม่แตะ seed ร่วม · ไม่ยิงเครือข่ายออก · exit FAIL ⇒ 1 · NOTBUILT ⇒ 2 · เขียวครบ ⇒ 0
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-s1.1a1.mts
//
// ═══ ผู้เรียก assertProductSellableInTx ใน src/ (ไล่ 19 ธ.ค. @6b953d3dd · PC-7 ตรึงรายการ · F-4 ตรึงการจัดชั้น) ═══
//   ขาย/ถือ (ต้องส่ง forSale): trips/booking.ts:461 lockProductsInTx (holdTrips · confirmTrips · bookTripsNow · สาธารณะ/ลิงก์ · agency-booking.ts:249 ยืนยันเอเจนซี่)
//                              trips/capacity.ts:1006 productGateInTx (placeHold หน้าร้าน · placeAgentHold เอเจนซี่) · trips/late-payment.ts:176 sellableOf (รับเงินช้า → ถือซ้ำ)
//   ไม่ใช่ทางขาย (ห้ามส่ง):    trips/departures.ts:272 sellableOptionInTx (สร้าง/แก้รอบ) · trips/prices.ts:270 setPrice · trips/prices.ts:400 savePriceRule
//
// ═══ ตัวกลายพันธุ์ที่ชุดตั้งใจจับ (ใช้พิสูจน์กัดภายหลัง · ชื่อ ⇒ ข้อที่ต้องแดง) ═══
//   MU-1  ลบ forSale ที่ booking.ts lockProductsInTx                ⇒ G-2 G-3 G-4 G-6 G-8 F-4
//   MU-2  ลบ forSale ที่ capacity.ts productGateInTx               ⇒ G-5 G-7 F-4
//   MU-3  ลบ forSale ที่ late-payment.ts sellableOf                ⇒ G-9 F-4
//   MU-4  ส่ง forSale ที่ departures.ts / prices.ts                 ⇒ G-10 G-11 F-4
//   MU-5  ถอดด่าน SUPPLIER ใน publishProduct                         ⇒ G-12
//   MU-6  setProductSupplier ไม่ตรวจผู้ให้บริการ ARCHIVED             ⇒ P-9 X-1
//   MU-7  setProductSupplier ไม่ตรวจ vesselId                         ⇒ P-6
//   MU-8  setProductSupplier ไม่ตรวจการจอง / แถวต้นทุน                ⇒ P-7 P-8
//   MU-9  คำสั่งเขียนทะเบียนตรวจสิทธิ์ view แทน edit                   ⇒ S-2
//   MU-10 getSupplier/updateSupplier ไม่กรอง tenantId                ⇒ T-1 T-5
//   MU-11 createSupplier ส่งเบอร์/อีเมลเข้า party.findOrCreate         ⇒ R-3
//   MU-12 audit ใส่ contact ทั้งก้อน                                   ⇒ A-2
//   MU-13 setProductSupplier อ่านผู้ให้บริการโดยไม่ FOR SHARE          ⇒ X-1
//   MU-14 archiveSupplier ไม่ FOR UPDATE                              ⇒ X-2
//   MU-15 ไม่แปลง P2002 เป็น CODE_TAKEN                                ⇒ R-5 X-3
//   MU-16 ลบ CHECK TripProduct_supplier_check จาก migration           ⇒ M-3 M-4 M-5
// ORACLE-EDIT S1.1 a1 r1 (ผู้คุม 19 ธ.ค. · รอบแก้จากผู้ตรวจโค้ดอิสระ): + R-13 R-14 P-13 P-14 G-13 G-14 G-15 X-5 X-6 · A-2 เพิ่ม paymentTerms.note
//   MU-17 joinWaitlistTx ไม่ตรวจ sourceKind ⇒ G-13 · MU-18 offerNextInTx ไม่กรอง SUPPLIER ⇒ G-14 · MU-19 setProductSupplier ไม่นับ hold ACTIVE ⇒ P-13
//   MU-20 getSupplier/listSuppliers คืน contact ให้ผู้มีแค่ view ⇒ R-13 · MU-21 productCounts/supplierNameOf ไม่กรอง tenantId ⇒ R-14 P-14
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import dnsDefault from "node:dns";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-s1.1a1";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;
pg.types.setTypeParser(1082, (s: string) => s);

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
const rid = (p: string) => `s11a1${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-s11a1-", EMAIL_PREFIX = "trips-s11a1-", IDN_MARK = "QC-S11A1";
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
/** บรรทัดที่เรียก assertProductSellableInTx( จริง (ไม่ใช่ import/export/นิยาม/คอมเมนต์) */
const sellableCalls = (): { file: string; line: string }[] => {
  const out: { file: string; line: string }[] = [];
  for (const f of walk(join(ROOT, "src"))) {
    const rel = relative(ROOT, f).replace(/\\/g, "/");
    for (const l of readFileSync(f, "utf8").split("\n")) {
      const t = l.trim();
      if (!t.includes("assertProductSellableInTx(") || t.startsWith("//") || t.startsWith("*") || t.startsWith("/*") || /export async function assertProductSellableInTx/.test(t)) continue;
      out.push({ file: rel, line: t });
    }
  }
  return out;
};
const SALE_FILES = ["src/lib/modules/trips/booking.ts", "src/lib/modules/trips/capacity.ts", "src/lib/modules/trips/late-payment.ts"];
const NONSALE_FILES = ["src/lib/modules/trips/departures.ts", "src/lib/modules/trips/prices.ts"];

// ═══ main ═══
const NOW = new Date("2027-04-01T03:00:00.000Z"); // 10:00 BKK · รอบทั้งหมดอยู่ พ.ค. 2027
const MIN = 60_000, HOUR = 3_600_000;
const at = (ms: number) => new Date(NOW.getTime() + ms);
const ADULT = 100_000;
const pad = (n: number, w: number) => String(n).padStart(w, "0");
let exitCode = 1;
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupGlobal();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const TRI = await tryImport("@/lib/modules/trips"), SUPI = await tryImport("@/lib/modules/supplier");
  const AGI = await tryImport("@/lib/modules/agency"), AGSI = await tryImport("@/lib/modules/agency/agent-side");
  const DBI = await tryImport("@/lib/core/db"), SETI = await tryImport("@/lib/core/settings");
  const TR = TRI.mod, SUP = SUPI.mod;
  // ── ธง "สร้างแล้ว" ต่อชิ้น ──
  const MIG = (await cols("TripSupplier")).some((c) => c.column_name === "sellerRole");
  const SUPB = typeof SUP?.createSupplier === "function";
  const SPS = typeof TR?.setProductSupplier === "function";
  const GATE = srcOf("src/lib/modules/trips/products.ts").includes("SUPPLIER_NOT_WIRED");
  console.log(`  ℹ️ สถานะ a1: MIG ${MIG} · SUP ${SUPB} (${SUPI.err.slice(0, 60)}) · SPS ${SPS} · GATE ${GATE}`);
  const st2 = (flag: () => boolean) => (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, flag);
  const stM = st2(() => MIG), stR = st2(() => SUPB), stP = st2(() => SPS), stG = st2(() => GATE), stA = st2(() => SUPB && SPS);

  type Ctx = { tenantId: string; actorUserId: string };
  const call = async (f: unknown, name: string, ...a: unknown[]): Promise<Rec> => {
    if (typeof f !== "function") throw new NotBuilt(`ไม่มี ${name}`);
    try { return asRec(await (f as AnyFn)(...a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e), code: pgCode(e) }; }
  };
  const tr = (n: string, ...a: unknown[]) => call(TR?.[n], `trips.${n}`, ...a);
  const sp = (n: string, ...a: unknown[]) => call(SUP?.[n], `supplier.${n}`, ...a);
  const okR = (r: Rec, what: string): Rec => { if (r.ok !== true) throw new AssertFail(`${what}: ได้ ${fmt(r)}`); return r; };
  const failR = (r: Rec, code: string | readonly string[], what: string): Rec => {
    const cs: readonly string[] = typeof code === "string" ? [code] : code;
    if (r.ok !== false || !cs.includes(String(r.code))) throw new AssertFail(`${what}: ได้ ${fmt(r)} ต้อง ${cs.join("|")}`);
    return r;
  };
  const noThrow = (r: Rec, what: string) => { if (r.ok === "THROW" || /40P01|deadlock/i.test(fmt(r))) throw new AssertFail(`${what}: ${fmt(r)}`); };

  // ── ร้าน/หน่วย/ผู้ใช้ ──
  const tA = rid("tA"), tB = rid("tB"), uA = rid("uA"), uA2 = rid("uA2"), uB = rid("uB");
  let setupErr = ""; const U: Record<string, string> = {};
  const mkUser = async (tag: string, t: string, role: string, unitAccess: string[], perms: Rec) => {
    const uid = rid(`u${tag}`);
    await insertRow(pool, "User", { id: uid, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ S1.1a1 ${tag}`, updatedAt: new Date() });
    await insertRow(pool, "Membership", { id: rid("mb"), userId: uid, tenantId: t, role, unitAccess: JSON.stringify(unitAccess), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    U[tag] = uid;
  };
  const setS = async (t: string, who: string, changes: Rec[]) => {
    const f = SETI.mod?.setSettings; if (typeof f !== "function") throw new Error(`settings ไม่มี setSettings (${SETI.err.slice(0, 60)})`);
    for (let i = 0; i < changes.length; i += 15) { const r = R(await (f as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U[who] }, { tenantId: t }, changes.slice(i, i + 15), { ackLegalWarn: true })); if (r.ok !== true) throw new Error(`setSettings: ${fmt(r)}`); }
  };
  const unitSet = (u: string, key: string, value: unknown): Rec => ({ key, scope: "UNIT", scopeId: u, value });
  const baseSettings = (u: string): Rec[] => [
    unitSet(u, "trips.sell.departureHorizonDays", 365), unitSet(u, "trips.tax.vatRegistered", { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 }), unitSet(u, "trips.pay.depositPct", 30),
    unitSet(u, "trips.pay.depositBase", "TRIP_ONLY"), unitSet(u, "trips.pay.balanceDueDaysBefore", 20), unitSet(u, "trips.pay.overdueAction", "AUTO_RELEASE"), unitSet(u, "trips.pay.overdueGraceHours", 0),
    unitSet(u, "trips.sell.holdMinutes", 15), unitSet(u, "trips.public.bookingEnabled", true),
  ];
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow(pool, "Tenant", { id, name: `ทดสอบ S1.1a1 ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, updatedAt: new Date() }); tenantIds.push(id); }
    for (const [id, t, tag] of [[uA, tA, "a"], [uA2, tA, "a2"], [uB, tB, "b"]] as const)
      await insertRow(pool, "BusinessUnit", { id, tenantId: t, type: "TRIPS", name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    await mkUser("oa", tA, "OWNER", ["*"], {});
    await mkUser("ob", tB, "OWNER", ["*"], {});
    await mkUser("none", tA, "STAFF", [uA], {});
    await mkUser("view", tA, "STAFF", [uA], { "trips.supplier.view": true });
    await mkUser("edit", tA, "STAFF", [uA], { "trips.supplier.edit": true });
    await mkUser("prod", tA, "STAFF", [uA], { "trips.product.edit": true, "trips.product.view": true });
    await mkUser("mgr", tA, "MANAGER", [uA], {});
    await mkUser("mgr2", tA, "MANAGER", [uA2], {});
    await setS(tA, "oa", baseSettings(uA)); await setS(tB, "ob", baseSettings(uB));
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => { if (setupErr) throw new FixFail(`ตั้งร้านชั่วคราวไม่ได้: ${setupErr}`); };
  const cx = (tag: string): Ctx => ({ tenantId: tag === "ob" ? tB : tA, actorUserId: U[tag] ?? "" });
  const OA = () => cx("oa"), OB = () => cx("ob");

  // ── ฟิกซ์เจอร์ตรงฐาน: ผู้ให้บริการ · สินค้าทัวร์ · รอบนับที่นั่ง ──
  const rawSupplier = async (t = tA, o: { status?: string; name?: string } = {}): Promise<string> => fixt("ผู้ให้บริการตรงฐาน", async () => {
    const pid = await insertRow(pool, "Party", { id: rid("pty"), tenantId: t, kind: "COMPANY", name: o.name ?? `อควาเรียมอันดามัน ${hex(2)}`, updatedAt: new Date() });
    return insertRow(pool, "TripSupplier", { id: rid("sup"), tenantId: t, name: o.name ?? `อควาเรียมอันดามัน ${hex(2)}`, partyId: pid, payeeType: "TH_JURISTIC", status: o.status ?? "ACTIVE", updatedAt: new Date() });
  });
  type Prod = { id: string; opt: string; adult: string; child: string; t: string; u: string };
  const mkProd = async (o: { t?: string; u?: string; source?: "OWN" | "SUPPLIER"; supplierId?: string | null; status?: string; type?: string } = {}): Promise<Prod> => fixt("สินค้าทัวร์ตรงฐาน", async () => {
    const t = o.t ?? tA, u = o.u ?? uA, id = rid("prd"), opt = rid("opt"), adult = rid("pt"), child = rid("pt");
    await insertRow(pool, "TripProduct", { id, tenantId: t, unitId: u, slug: `s11-${hex(5)}`, productType: o.type ?? "TOUR", sourceKind: o.source ?? "OWN", supplierId: o.source === "SUPPLIER" ? (o.supplierId ?? null) : null, status: o.status ?? "DRAFT",
      title: JSON.stringify({ th: "ทัวร์ทดสอบ S1.1", en: "QC S1.1" }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, publishedAt: o.status === "ACTIVE" ? new Date() : null, updatedAt: new Date() });
    await insertRow(pool, "TripOption", { id: opt, tenantId: t, unitId: u, productId: id, name: JSON.stringify({ th: "ครึ่งวัน" }), durationMin: 240, nights: null, sortOrder: 1, active: true, updatedAt: new Date() });
    for (const [pid, code, so] of [[adult, "ADULT", 0], [child, "CHILD", 1]] as const)
      await insertRow(pool, "TripPaxType", { id: pid, tenantId: t, unitId: u, productId: id, code, label: JSON.stringify({ th: code, en: code }), countsCapacity: true, active: true, sortOrder: so, updatedAt: new Date() });
    for (const [pid, amt] of [[adult, ADULT], [child, 80_000]] as const)
      await insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: t, unitId: u, productId: id, optionId: null, paxTypeId: pid, cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amt, weekdayMask: null, priority: 0, updatedAt: new Date() });
    return { id, opt, adult, child, t, u };
  });
  let dN = 0, hm = 0;
  const nextDate = () => `2027-05-${pad(5 + (dN++ % 24), 2)}`;
  const mkDep = async (p: Prod, o: { capacity?: number } = {}): Promise<string> => fixt("รอบนับที่นั่ง", async () => {
    const date = nextDate(); const startsAt = new Date(new Date(`${date}T01:00:00Z`).getTime() + (hm++ % 300) * MIN); const id = rid("dep");
    await insertRow(pool, "TripDeparture", { id, tenantId: p.t, unitId: p.u, productId: p.id, optionId: p.opt, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 4 * HOUR), status: "OPEN", capacity: o.capacity ?? 20, sold: 0, held: 0, reserved: 0, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    return id;
  });
  const flipToSupplier = async (productId: string, supplierId: string) => { await pool.query(`UPDATE "TripProduct" SET "sourceKind" = 'SUPPLIER', "supplierId" = $2 WHERE id = $1`, [productId, supplierId]); };
  const prodRow = async (id: string) => (await q<Rec>(`SELECT id, "sourceKind", "supplierId", status, "vesselId", "updatedAt" FROM "TripProduct" WHERE id = $1`, [id]))[0] ?? {};
  const supRow = async (id: string) => (await q<Rec>(`SELECT * FROM "TripSupplier" WHERE id = $1`, [id]))[0] ?? {};
  const depCounters = async (id: string) => { const d = (await q<Rec>(`SELECT sold, held FROM "TripDeparture" WHERE id = $1`, [id]))[0] ?? {}; return [num(d.sold), num(d.held)]; };
  const nT = async (table: string, t = tA) => n1(`SELECT count(*)::int AS n FROM "${table}" WHERE "tenantId" = $1`, [t]);
  const auditsOf = async (targetId: string) => q<Rec>(`SELECT action, "targetType", "tenantId", before, after FROM "AuditLog" WHERE "targetId" = $1 ORDER BY "createdAt", id`, [targetId]);

  // ── ทางขายจริง (SellCtx) ──
  const SC = (o: { tenant?: string; unit?: string; ch?: string; actor?: Rec; now?: Date } = {}): Rec => ({ tenantId: o.tenant ?? tA, unitId: o.unit ?? uA, channel: o.ch ?? "COUNTER", actor: o.actor ?? { kind: "STAFF", userId: U.oa ?? "x" }, now: o.now ?? NOW, locale: "th" });
  const PUB = (): Rec => SC({ ch: "WEB", actor: { kind: "PUBLIC", clientKey: `ck${hex()}` } });
  const btok = () => `bt${hex(16)}`; // ตะกร้าสาธารณะต้องมี basketToken (booking.ts:638)
  const line = (p: Prod, dep: string, a = 2): Rec => ({ productKind: "TRIP", unitId: p.u, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.adult, qty: a }], extras: [] });
  let bkN = 0;
  const booker = () => { bkN++; return { name: `ลูกค้าทดสอบ S11 ${bkN}`, phone: `08${String(20_000_000 + bkN * 7_919 + Number.parseInt(hex(2), 16)).slice(-8)}` }; };
  const quote = (ctx: Rec, lines: Rec[]) => tr("quoteTrips", ctx, { lines }, {});
  const qv = async (ctx: Rec, lines: Rec[]) => R(okR(await quote(ctx, lines), "quoteTrips").value);
  const holdT = async (ctx: Rec, lines: Rec[], q0?: Rec) => { const v = q0 ?? (await qv(ctx, lines)); const pub = R(ctx.actor).kind === "PUBLIC"; return tr("holdTrips", ctx, { quote: { lines }, quoteId: v.quoteId, quoteExpiresAt: v.expiresAt, idempotencyKey: `h${hex(6)}`, ...(pub ? { basketToken: btok() } : {}) }, {}); };
  const bookNow = async (ctx: Rec, lines: Rec[], pay: "PAY_LATER" | "PAY_NOW" = "PAY_LATER", q0?: Rec) => { const v = q0 ?? (await qv(ctx, lines)); return tr("bookTripsNow", ctx, { quote: { lines }, quoteId: v.quoteId, quoteExpiresAt: v.expiresAt, idempotencyKey: `n${hex(6)}`, booker: booker(), pay: { method: pay } }, {}); };
  const confirmT = async (ctx: Rec, lines: Rec[], h: Rec, q0: Rec) => tr("confirmTrips", ctx, { basketId: R(h.value).basketId, holdIds: R(h.value).holdIds, idempotencyKey: `c${hex(6)}`, quoteId: q0.quoteId, quote: { lines }, booker: booker(), pay: { method: "PAY_LATER" } }, {});
  const placeHold = (ctx: Rec, dep: string, qty = 2) => tr("placeHold", ctx, { departureId: dep, qty, idempotencyKey: `ph${hex(6)}` });
  const sweep = (now: Date) => tr("runExpireHolds", now, { tenantIds: [tA] });
  /** การจอง PAY_NOW ที่หมดเวลา (สำหรับรับเงินช้า) */
  const expiredBooking = async (p: Prod): Promise<{ id: string; payable: number }> => fixt("การจองหมดเวลา (bookTripsNow PAY_NOW → กวาด)", async () => {
    const dep = await mkDep(p); const r = okR(await bookNow(SC(), [line(p, dep)], "PAY_NOW"), "bookTripsNow PAY_NOW");
    const id = String(asArr(r.value)[0]?.bookingId ?? "");
    const sw = await sweep(at(30 * MIN)); if (sw.ok === "THROW" || asArr(sw.failed).length) throw new Error(`กวาด: ${fmt(sw)}`);
    const b = (await q<Rec>(`SELECT status, "policySnapshot" FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};
    if (b.status !== "EXPIRED") throw new Error(`การจองไม่หมดเวลา: ${String(b.status)}`);
    return { id, payable: num(R(R(b.policySnapshot).totals).payableSatang) };
  });
  const lateIn = async (b: { id: string; payable: number }): Promise<Rec> => ({ unitId: uA, bookingId: b.id, expectedVersion: num((await q<Rec>(`SELECT version FROM "TripBooking" WHERE id = $1`, [b.id]))[0]?.version), amountSatang: b.payable, tender: "TRANSFER", reference: `S11 ${hex(3)}`, idempotencyKey: `lt${hex(8)}` });
  const accept = async (b: { id: string; payable: number }) => tr("acceptLatePayment", OA(), await lateIn(b), { now: at(2 * HOUR) });

  // ── เอเจนซี่ (แบบ qc-trips-a2.2a) ──
  const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
  let AGT: { acc: string; userId: string } | null = null; let agErr = "";
  const agentFx = async (): Promise<{ acc: string; userId: string }> => {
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
      await ag("installAgencyPricingPort")();
      AGT = { acc, userId }; return AGT;
    } catch (e) { agErr = `ฟิกซ์เจอร์เอเจนซี่: ${errMsg(e)}`; throw new FixFail(agErr); }
  };
  const agFn = (n: string) => AGSI.mod?.[n];
  const agHold = async (dep: string, qty = 2) => { const a = await agentFx(); return call(agFn("placeAgentHold"), "placeAgentHold", { agentUserId: a.userId }, { departureId: dep, qty, idempotencyKey: `ah${hex(6)}` }, { now: NOW }); };
  /** hold เอเจนซี่ตรงฐาน (แบบ a2.2a fxHold) */
  const rawAgentHold = async (dep: string, qty: number): Promise<string> => fixt("hold เอเจนซี่ตรงฐาน", async () => {
    const a = await agentFx(); const d = (await q<Rec>(`SELECT "tenantId", "unitId" FROM "TripDeparture" WHERE id = $1`, [dep]))[0] ?? {}; const id = rid("h");
    await insertRow(pool, "TripHold", { id, tenantId: d.tenantId, unitId: d.unitId, departureId: dep, bookingId: null, channel: "AGENT_PORTAL", agentAccountId: a.acc, allotmentId: null, qtyPublic: qty, qtyAllot: 0, unitIds: [], purpose: "AGENT_HOLD",
      capKeyHash: hex(32), requestHash: hex(32), idempotencyKey: `ag:${a.acc}:qc${hex(6)}`, status: "ACTIVE", expiresAt: at(3 * HOUR), updatedAt: new Date() });
    await pool.query(`UPDATE "TripDeparture" SET held = held + $2 WHERE id = $1`, [dep, qty]);
    return id;
  });
  /** ยืนยันการจองเอเจนซี่ (ครั้งแรก PRICE_CHANGED บอกยอดส่งร้าน → ยิงซ้ำด้วยยอดนั้น) */
  const agConfirm = async (p: Prod, holdId: string, qty: number): Promise<Rec> => {
    const a = await agentFx(); const f = agFn("confirmAgentBooking");
    const once = (remit: number) => call(f, "confirmAgentBooking", { agentUserId: a.userId }, { holdId, pax: [{ paxTypeId: p.adult, qty }], booker: { name: "Jonas Weber", phone: "+66812345678" }, agentRef: `PTD-${hex(2)}`, expectedRemitSatang: remit, idempotencyKey: `cf${hex(6)}` }, { now: NOW });
    // ยอดส่งร้านตามสูตรของ qc-trips-a2.2a:127 (ระดับ B คอมฯ 15% · หัก ณ ที่จ่าย 3% ของคอมฯ · ไม่มีค่าอุทยาน) — ถ้าแกนบอกยอดใน details ใช้ยอดนั้นก่อน
    const com = Math.round(0.15 * qty * ADULT); const guess = qty * ADULT - com + Math.round(0.03 * com);
    const r0 = await once(guess); if (r0.ok === true || String(r0.code) !== "PRICE_CHANGED") return r0;
    const remit = num(R(r0.details).remitSatang);
    return Number.isFinite(remit) ? once(remit) : once(qty * ADULT - com);
  };

  // ── ทะเบียน ──
  const NEWSUP = (o: Rec = {}): Rec => ({ unitId: uA, name: `ผู้ให้บริการ ${hex(3)}`, payeeType: "TH_JURISTIC", ...o });
  const createS = (o: Rec = {}, ctx: Ctx = OA()) => sp("createSupplier", ctx, NEWSUP(o));
  const createOk = async (o: Rec = {}, ctx: Ctx = OA()): Promise<string> => String(okR(await createS(o, ctx), "createSupplier").id ?? "");
  const getS = (id: string, ctx: Ctx = OA(), unitId = uA) => sp("getSupplier", ctx, { unitId, supplierId: id });
  const updatedAtOf = async (id: string) => { const r = await getS(id); return String(R(okR(r, "getSupplier").supplier).updatedAt ?? ""); };
  const setPS = (productId: string, sourceKind: "OWN" | "SUPPLIER", supplierId: string | null, ctx: Ctx = OA()) => tr("setProductSupplier", ctx, { unitId: uA, productId, sourceKind, supplierId });

  // ═══════════════ PC ═══════════════
  section("PC", "ตัวควบคุม (เขียวตั้งแต่รอบ 0)");
  await st("PC-1", "ฐานต่อได้ · seed · ตาราง TripSupplier* (A1.1) มี · โมดูล trips/agency/agent-side/core/db/settings โหลดได้ · ไม่มีเครือข่ายออก", async () => {
    eq(await n1(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug = 'andaman-dive'`), 1, "seed");
    for (const t of ["TripSupplier", "TripSupplierCost", "TripSupplierRequest", "TripSupplierPayable"]) ok((await cols(t)).length > 0, `ไม่มีตาราง ${t}`);
    ok(TR && AGI.mod && AGSI.mod && DBI.mod && SETI.mod, `${TRI.err} ${AGI.err} ${AGSI.err} ${DBI.err} ${SETI.err}`);
    needSetup();
  });
  await st("PC-2", "ทางขายหน้าร้านของสินค้าร้านเอง (OWN · DRAFT): quote → holdTrips → confirmTrips · bookTripsNow · placeHold ⇒ สำเร็จ · ตัวนับขยับ", async () => {
    needSetup(); const p = await mkProd(); const d1 = await mkDep(p), d2 = await mkDep(p), d3 = await mkDep(p);
    const ls = [line(p, d1)]; const q0 = await qv(SC(), ls); const h = okR(await holdT(SC(), ls, q0), "holdTrips");
    okR(await confirmT(SC(), ls, h, await qv(SC(), ls)), "confirmTrips");
    okR(await bookNow(SC(), [line(p, d2)]), "bookTripsNow"); okR(await placeHold(SC(), d3), "placeHold");
    eq([await depCounters(d1), await depCounters(d2), await depCounters(d3)], [[2, 0], [2, 0], [0, 2]], "ตัวนับ");
  });
  await st("PC-3", "ทางสาธารณะของสินค้าร้านเอง (ACTIVE): holdTrips (PUBLIC · WEB) ⇒ สำเร็จ", async () => {
    needSetup(); const p = await mkProd({ status: "ACTIVE" }); const d = await mkDep(p); okR(await holdT(PUB(), [line(p, d)]), "holdTrips PUBLIC");
  });
  await st("PC-4", "ทางเอเจนซี่ของสินค้าร้านเอง (ACTIVE): placeAgentHold ⇒ สำเร็จ · hold ตรงฐาน → confirmAgentBooking ⇒ ได้การจอง", async () => {
    needSetup(); const p = await mkProd({ status: "ACTIVE" }); const d = await mkDep(p);
    okR(await agHold(d), "placeAgentHold");
    const h = await rawAgentHold(await mkDep(p), 2); const r = okR(await agConfirm(p, h, 2), "confirmAgentBooking"); ok(typeof r.bookingId === "string", `ไม่มี bookingId ${fmt(r)}`);
  });
  await st("PC-5", "รับเงินช้าของสินค้าร้านเอง: การจองหมดเวลา → acceptLatePayment ⇒ REVIVED", async () => {
    needSetup(); const p = await mkProd(); const b = await expiredBooking(p); const r = okR(await accept(b), "acceptLatePayment"); eq(R(r.value).outcome, "REVIVED", "ผล");
  });
  await st("PC-6", "ปรับเทียบตัวตรวจผู้รอล็อก: ตัวขวาง FOR UPDATE แถว TripProduct ⇒ updateProduct รอจริง (pg_blocking_pids) · ปล่อยแล้วสำเร็จ", async () => {
    needSetup(); const p = await mkProd(); const b = await blocker([[`SELECT id FROM "TripProduct" WHERE id = $1 FOR UPDATE`, [p.id]]]);
    let r: Rec = {};
    try { const pr = tr("updateProduct", OA(), { unitId: uA, productId: p.id, title: { th: "ชื่อใหม่ PC6" } }); await mustWait(b, 1); await release(b); r = await withTimeout(pr, 30_000, "updateProduct"); } finally { await release(b); }
    okR(r, "updateProduct หลังปล่อย");
  });
  await st("PC-7", "ผู้เรียก assertProductSellableInTx ใน src/ = รายการที่ไล่ไว้หัวไฟล์ (ไม่มีทางขายใหม่ที่ยังไม่จัดชั้น)", async () => {
    const files = [...new Set(sellableCalls().map((c) => c.file))].sort();
    eq(files, [...SALE_FILES, ...NONSALE_FILES].sort(), "ไฟล์ที่เรียก");
    eq(sellableCalls().filter((c) => c.file.endsWith("prices.ts")).length, 2, "prices.ts เรียก 2 ที่");
  });
  groupLine("PC");

  // ═══════════════ M migration ═══════════════
  section("M", "migration trips_s11_supplier (เพิ่มอย่างเดียว)");
  await stM("M-1", "TripSupplier + contact jsonb? · note text? · vatRegistered boolean? · sellerRole text NOT NULL DEFAULT 'SHOP_PRINCIPAL'", async () => {
    const cs = await cols("TripSupplier", true); const c = (n: string) => cs.find((x) => x.column_name === n);
    eq([c("contact")?.data_type, c("contact")?.is_nullable], ["jsonb", "YES"], "contact"); eq([c("note")?.data_type, c("note")?.is_nullable], ["text", "YES"], "note");
    eq([c("vatRegistered")?.data_type, c("vatRegistered")?.is_nullable], ["boolean", "YES"], "vatRegistered");
    eq([c("sellerRole")?.data_type, c("sellerRole")?.is_nullable], ["text", "NO"], "sellerRole"); ok(/SHOP_PRINCIPAL/.test(String(c("sellerRole")?.column_default)), `default ${String(c("sellerRole")?.column_default)}`);
  });
  await stM("M-2", "CHECK TripSupplier_sellerRole_check = {SHOP_PRINCIPAL, SHOP_AGENT} · แถวไม่ใส่ sellerRole ได้ SHOP_PRINCIPAL · ค่าอื่น ⇒ 23514", async () => {
    const d = await conDef("TripSupplier", "TripSupplier_sellerRole_check"); ok(d, "ไม่มี CHECK"); eq(literalsOf(d?.def ?? "").sort(), ["SHOP_AGENT", "SHOP_PRINCIPAL"], "ชุดค่า");
    const s = await rawSupplier(); eq((await supRow(s)).sellerRole, "SHOP_PRINCIPAL", "ค่าเริ่ม");
    let code = ""; try { await pool.query(`UPDATE "TripSupplier" SET "sellerRole" = 'RESELLER' WHERE id = $1`, [s]); } catch (e) { code = pgCode(e); } eq(code, "23514", "ค่าผิด");
  });
  await stM("M-3", "CHECK TripProduct_supplier_check มีและ VALID (แถวเดิมทุกแถวผ่าน · ไม่ใช้ NOT VALID)", async () => {
    const d = await conDef("TripProduct", "TripProduct_supplier_check"); ok(d, "ไม่มี CHECK"); ok(d?.valid === true, "NOT VALID");
    ok(/sourceKind/.test(d?.def ?? "") && /supplierId/.test(d?.def ?? ""), `นิยาม ${d?.def}`);
    eq(await n1(`SELECT count(*)::int AS n FROM "TripProduct" WHERE NOT (("sourceKind" = 'OWN' AND "supplierId" IS NULL) OR ("sourceKind" = 'SUPPLIER' AND "supplierId" IS NOT NULL))`), 0, "แถวผิดในฐาน");
  });
  await stM("M-4", "ระดับฐาน: SUPPLIER ไม่มี supplierId ⇒ 23514 (TripProduct_supplier_check)", async () => {
    const p = await mkProd(); let e1: unknown = null;
    try { await pool.query(`UPDATE "TripProduct" SET "sourceKind" = 'SUPPLIER' WHERE id = $1`, [p.id]); } catch (e) { e1 = e; }
    eq([pgCode(e1), String(R(e1).constraint ?? "")], ["23514", "TripProduct_supplier_check"], "ผล");
  });
  await stM("M-5", "ระดับฐาน: OWN แต่มี supplierId ⇒ 23514 · SUPPLIER+supplierId ⇒ ผ่าน", async () => {
    const p = await mkProd(); const s = await rawSupplier(); let e1: unknown = null;
    try { await pool.query(`UPDATE "TripProduct" SET "supplierId" = $2 WHERE id = $1`, [p.id, s]); } catch (e) { e1 = e; }
    eq([pgCode(e1), String(R(e1).constraint ?? "")], ["23514", "TripProduct_supplier_check"], "OWN+supplierId");
    await flipToSupplier(p.id, s); eq((await prodRow(p.id)).sourceKind, "SUPPLIER", "SUPPLIER+supplierId");
  });
  await stM("M-6", "ดัชนี TripProduct(tenantId, supplierId)", async () => {
    ok((await ixOf("TripProduct")).some((x) => isDeepStrictEqual(x.cols, ["tenantId", "supplierId"])), "ไม่มีดัชนี");
  });
  await stM("M-7", "ของเดิมไม่หาย: TripSupplierCost_dims_key (NND) · CHECK เดิม 4 ตัวของ TripSupplier/Cost · TripSupplier_tenantId_code_key · Request/Payable คอลัมน์เท่าเดิม", async () => {
    const ix = (await ixOf("TripSupplierCost")).find((x) => x.name === "TripSupplierCost_dims_key"); ok(ix?.uniq && ix.nnd, `dims_key ${fmt(ix)}`);
    for (const [t, n] of [["TripSupplier", "TripSupplier_payeeType_check"], ["TripSupplier", "TripSupplier_status_check"], ["TripSupplier", "TripSupplier_defaultChannel_check"], ["TripSupplierCost", "TripSupplierCost_value_check"]]) ok(await conDef(t, n), `หาย ${n}`);
    ok((await ixOf("TripSupplier")).some((x) => x.name === "TripSupplier_tenantId_code_key" && x.uniq), "code key");
    eq((await cols("TripSupplierRequest", true)).length, 32, "คอลัมน์ Request"); /* ORACLE-EDIT S1.2 a1 (อนุมัติ · M12 ผู้ตรวจใบ · migration trips_s12_supplier_request): 18 → 32 */ eq((await cols("TripSupplierPayable", true)).length, 14, "คอลัมน์ Payable");
  });
  groupLine("M");

  // ═══════════════ R ทะเบียน ═══════════════
  section("R", "ทะเบียนผู้ให้บริการ (supplier/suppliers.ts)");
  await stR("R-1", "createSupplier ขั้นต่ำ {unitId, name, payeeType} ⇒ {ok, id} · แถว ACTIVE · sellerRole SHOP_PRINCIPAL · partyId ชี้ Party ของร้าน", async () => {
    needSetup(); const id = await createOk({ name: "อควาเรียมอันดามัน R1" }); const r = await supRow(id);
    eq([r.tenantId, r.name, r.status, r.sellerRole, r.payeeType], [tA, "อควาเรียมอันดามัน R1", "ACTIVE", "SHOP_PRINCIPAL", "TH_JURISTIC"], "แถว");
    eq(await n1(`SELECT count(*)::int AS n FROM "Party" WHERE id = $1 AND "tenantId" = $2`, [r.partyId, tA]), 1, "Party");
  });
  await stR("R-2", "createSupplier ครบช่อง (code · contact · defaultChannel LINE · paymentTerms · vatRegistered · sellerRole SHOP_AGENT · note) ⇒ เก็บตรง · getSupplier คืนครบ + productCount 0", async () => {
    needSetup(); const code = `SUP-${hex(2).toUpperCase()}`;
    const inp = { code, contact: { email: "ops@example.invalid", phone: "0812345678", lineId: "@aquarium", person: "คุณเอ" }, defaultChannel: "LINE", paymentTerms: { timing: "AFTER_TRAVEL", days: 15, depositBp: 3000, note: "โอนทุกสิ้นเดือน" }, vatRegistered: true, sellerRole: "SHOP_AGENT", note: "ผู้ให้บริการนำร่อง" };
    const id = await createOk(inp); const r = await supRow(id);
    eq([r.code, r.contact, r.defaultChannel, r.paymentTerms, r.vatRegistered, r.sellerRole, r.note], [code, inp.contact, "LINE", inp.paymentTerms, true, "SHOP_AGENT", inp.note], "แถว");
    const g = R(okR(await getS(id), "getSupplier").supplier); eq([g.id, g.code, g.sellerRole, g.productCount], [id, code, "SHOP_AGENT", 0], "getSupplier");
  });
  await stR("R-3", "Party ชื่ออย่างเดียว: contact มีเบอร์/อีเมล แต่ Party.phone/email/taxId = null · kind COMPANY (TH_JURISTIC) / PERSON (TH_PERSON)", async () => {
    needSetup(); const c = { email: `p${hex(3)}@example.invalid`, phone: "0899999999" };
    const a = await createOk({ contact: c }); const b = await createOk({ payeeType: "TH_PERSON", contact: c });
    const pa = (await q<Rec>(`SELECT p.kind::text AS kind, p.phone, p.email, p."taxId" FROM "Party" p JOIN "TripSupplier" s ON s."partyId" = p.id WHERE s.id = ANY($1::text[]) ORDER BY s."payeeType"`, [[a, b]]));
    eq(pa.map((x) => [x.kind, x.phone, x.email, x.taxId]), [["COMPANY", null, null, null], ["PERSON", null, null, null]], "Party");
  });
  await stR("R-4", "ข้อมูลผิด ⇒ INVALID_INPUT ไม่เขียนแถว: ชื่อว่าง/121 ตัว · code ผิดรูป · payeeType ผิด · defaultChannel PEER · paymentTerms days 366 / depositBp 10001 / timing ผิด · sellerRole ผิด · คีย์แปลก (strict)", async () => {
    needSetup(); const n0 = await nT("TripSupplier"); const bad: string[] = [];
    const cases: [string, Rec][] = [["ชื่อว่าง", { name: "  " }], ["ชื่อยาว", { name: "ก".repeat(121) }], ["code", { code: "ab" }], ["code2", { code: "TOO-LONG-CODE-XXXXXXXXXX" }], ["payee", { payeeType: "COMPANY" }],
      ["PEER", { defaultChannel: "PEER" }], ["days", { paymentTerms: { timing: "PREPAY", days: 366 } }], ["bp", { paymentTerms: { timing: "PREPAY", days: 0, depositBp: 10_001 } }], ["timing", { paymentTerms: { timing: "LATER", days: 1 } }],
      ["role", { sellerRole: "RESELLER" }], ["แปลก", { hack: 1 }], ["status", { status: "ARCHIVED" }]];
    for (const [w, o] of cases) { const r = await createS(o); if (!(r.ok === false && r.code === "INVALID_INPUT")) bad.push(`${w}:${fmt(r)}`); }
    eq(bad, [], "ไม่ได้ INVALID_INPUT"); eq(await nT("TripSupplier"), n0, "มีแถวเพิ่ม");
  });
  await stR("R-5", "code ซ้ำในร้านเดียว ⇒ CODE_TAKEN (ไม่ throw) · code เดียวกันในร้าน B ⇒ สร้างได้", async () => {
    needSetup(); const code = `DUP-${hex(2).toUpperCase()}`; await createOk({ code });
    failR(await createS({ code }), "CODE_TAKEN", "ซ้ำ"); okR(await createS({ unitId: uB, code }, OB()), "ร้าน B");
  });
  await stR("R-6", "ชื่อซ้ำ (code ต่างหรือไม่มี) ⇒ สร้างได้สองแถว (ไม่บังคับชื่อไม่ซ้ำ · OC-3)", async () => {
    needSetup(); const name = `ชื่อซ้ำ ${hex(2)}`; await createOk({ name }); await createOk({ name });
    eq(await n1(`SELECT count(*)::int AS n FROM "TripSupplier" WHERE "tenantId" = $1 AND name = $2`, [tA, name]), 2, "สองแถว");
  });
  await stR("R-7", "updateSupplier(expectedUpdatedAt) แก้ช่องได้ · ค่าเก่า ⇒ STATE_CONFLICT ไม่เขียน · แก้ code ชน ⇒ CODE_TAKEN", async () => {
    needSetup(); const id = await createOk(); const u0 = await updatedAtOf(id);
    okR(await sp("updateSupplier", OA(), { unitId: uA, supplierId: id, expectedUpdatedAt: u0, name: "ชื่อใหม่ R7", defaultChannel: "EMAIL" }), "update");
    eq([(await supRow(id)).name, (await supRow(id)).defaultChannel], ["ชื่อใหม่ R7", "EMAIL"], "หลังแก้");
    failR(await sp("updateSupplier", OA(), { unitId: uA, supplierId: id, expectedUpdatedAt: u0, name: "ชนะไม่ได้" }), "STATE_CONFLICT", "ค่าเก่า"); eq((await supRow(id)).name, "ชื่อใหม่ R7", "ไม่เขียน");
    const code = `CC-${hex(2).toUpperCase()}`; await createOk({ code });
    failR(await sp("updateSupplier", OA(), { unitId: uA, supplierId: id, expectedUpdatedAt: await updatedAtOf(id), code }), "CODE_TAKEN", "code ชน");
  });
  await stR("R-8", "archiveSupplier ⇒ ARCHIVED (สินค้าที่ผูกอยู่ไม่ถูกแตะ) · archive ซ้ำ ⇒ ok ไม่เขียน audit ซ้ำ (OC-4)", async () => {
    needSetup(); const id = await createOk(); const p = await mkProd({ source: "SUPPLIER", supplierId: id });
    const r = okR(await sp("archiveSupplier", OA(), { unitId: uA, supplierId: id }), "archive"); eq([r.status, (await supRow(id)).status], ["ARCHIVED", "ARCHIVED"], "สถานะ");
    eq([(await prodRow(p.id)).sourceKind, (await prodRow(p.id)).supplierId], ["SUPPLIER", id], "สินค้าคงเดิม");
    const n0 = (await auditsOf(id)).length; okR(await sp("archiveSupplier", OA(), { unitId: uA, supplierId: id }), "archive ซ้ำ"); eq((await auditsOf(id)).length, n0, "audit ซ้ำ");
  });
  await stR("R-9", "restoreSupplier ⇒ ACTIVE", async () => {
    needSetup(); const id = await createOk(); okR(await sp("archiveSupplier", OA(), { unitId: uA, supplierId: id }), "archive");
    const r = okR(await sp("restoreSupplier", OA(), { unitId: uA, supplierId: id }), "restore"); eq([r.status, (await supRow(id)).status], ["ACTIVE", "ACTIVE"], "สถานะ");
  });
  await stR("R-10", "listSuppliers: กรอง status · q ค้นชื่อ/รหัส · ไม่มีของร้านอื่น · items มี id name code status productCount", async () => {
    needSetup(); const tag = `L${hex(2)}`; const a = await createOk({ name: `ค้นหา ${tag} หนึ่ง` }); const b = await createOk({ name: `ค้นหา ${tag} สอง` });
    okR(await sp("archiveSupplier", OA(), { unitId: uA, supplierId: b }), "archive");
    const act = asArr(okR(await sp("listSuppliers", OA(), { unitId: uA, q: tag, status: "ACTIVE" }), "list").items); eq(act.map((x) => x.id), [a], "ACTIVE");
    const all = asArr(okR(await sp("listSuppliers", OA(), { unitId: uA, q: tag }), "list").items); eq(all.map((x) => String(x.id)).sort(), [a, b].sort(), "ทั้งหมด");
    for (const k of ["id", "name", "code", "status", "productCount"]) ok(k in (all[0] ?? {}), `items ไม่มี ${k}`);
  });
  await stR("R-11", "getSupplier.productCount = จำนวน TripProduct ที่ผูก (ทุกหน่วยของร้าน)", async () => {
    needSetup(); const id = await createOk(); await mkProd({ source: "SUPPLIER", supplierId: id }); await mkProd({ source: "SUPPLIER", supplierId: id, u: uA2 });
    eq(R(okR(await getS(id), "get").supplier).productCount, 2, "productCount");
  });
  await stR("R-12", "ไม่มีคำสั่งลบผู้ให้บริการบน facade (deleteSupplier/removeSupplier ไม่มี)", async () => {
    ok(SUPB, "ยังไม่มี facade"); ok(typeof SUP?.deleteSupplier !== "function" && typeof SUP?.removeSupplier !== "function", "มีคำสั่งลบ");
  });
  // ORACLE-EDIT S1.1 a1 r1 (ฉ): ช่องติดต่อ/เงื่อนไขจ่าย/หมายเหตุ เฉพาะผู้มี trips.supplier.edit · ผู้มีแค่ view ได้ธง hasContact
  await stR("R-13", "getSupplier/listSuppliers: ผู้มีแค่ view ไม่มีคีย์ contact/paymentTerms/note (มี hasContact · vatRegistered · sellerRole · payeeType) · ผู้มี edit ได้ครบตรงที่บันทึก", async () => {
    needSetup(); const tag = `V${hex(2)}`; const inp = { name: `ปิดบัง ${tag}`, contact: { email: "v@example.invalid", phone: "0811111111" }, paymentTerms: { timing: "PREPAY", days: 3, note: "โทร 0811111111" }, note: "หมายเหตุลับ", vatRegistered: false };
    const id = await createOk(inp);
    const gv = R(okR(await getS(id, cx("view")), "get view").supplier); const lv = asArr(okR(await sp("listSuppliers", cx("view"), { unitId: uA, q: tag }), "list view").items)[0] ?? {};
    for (const [w, o] of [["get", gv], ["list", lv]] as const) { for (const k of ["contact", "paymentTerms", "note"]) ok(!(k in o), `${w} view มี ${k}`); eq([o.hasContact, o.vatRegistered, o.sellerRole, o.payeeType], [true, false, "SHOP_PRINCIPAL", "TH_JURISTIC"], `${w} view`); }
    ok(!JSON.stringify([gv, lv]).includes("0811111111"), "เบอร์หลุดถึงผู้มีแค่ view");
    const ge = R(okR(await getS(id, cx("edit")), "get edit").supplier); eq([ge.contact, ge.paymentTerms, ge.note], [inp.contact, inp.paymentTerms, inp.note], "edit ได้ครบ");
  });
  // ORACLE-EDIT S1.1 a1 r1 (ซ): productCount ไม่นับแถวร้านอื่นที่ supplierId ชี้ข้ามร้าน (สร้างตรงฐาน)
  await stR("R-14", "productCount: สินค้าของร้าน B ที่ supplierId ชี้ผู้ให้บริการร้าน A (ตรงฐาน) ⇒ ไม่นับ · listSuppliers เพดาน 500 คืนธง truncated (false เมื่อไม่ชน)", async () => {
    needSetup(); const id = await createOk(); await mkProd({ t: tB, u: uB, source: "SUPPLIER", supplierId: id });
    eq(R(okR(await getS(id), "get").supplier).productCount, 0, "productCount ข้ามร้าน");
    eq(okR(await sp("listSuppliers", OA(), { unitId: uA, q: "ไม่มีชื่อนี้แน่นอน" }), "list").truncated, false, "truncated");
  });
  groupLine("R");

  // ═══════════════ P สินค้าภายนอก ═══════════════
  section("P", "สินค้าภายนอก (createProduct SUPPLIER · setProductSupplier)");
  const createP = (o: Rec, ctx: Ctx = OA()) => tr("createProduct", ctx, { unitId: uA, productType: "TOUR", slug: `s11p-${hex(4)}`, title: { th: "สินค้าผู้ให้บริการ" }, ...o });
  await stP("P-1", "createProduct {sourceKind SUPPLIER, supplierId} ⇒ ok · แถว SUPPLIER + supplierId · getProduct มี supplierId + supplierName", async () => {
    needSetup(); const s = await createOk({ name: "อควาเรียมอันดามัน P1" }); const r = okR(await createP({ sourceKind: "SUPPLIER", supplierId: s }), "createProduct"); const id = String(r.id);
    eq([(await prodRow(id)).sourceKind, (await prodRow(id)).supplierId], ["SUPPLIER", s], "แถว");
    const d = R(okR(await tr("getProduct", OA(), { unitId: uA, productId: id }), "getProduct").product); eq([d.sourceKind, d.supplierId, d.supplierName], ["SUPPLIER", s, "อควาเรียมอันดามัน P1"], "DTO");
    const o = R(okR(await tr("getProduct", OA(), { unitId: uA, productId: String(okR(await createP({}), "OWN").id) }), "getProduct OWN").product); eq([o.sourceKind, o.supplierId ?? null], ["OWN", null], "DTO OWN");
  });
  await stP("P-2", "createProduct: SUPPLIER ไม่มี supplierId ⇒ INVALID_INPUT · OWN + supplierId ⇒ INVALID_INPUT · ไม่เขียนแถว", async () => {
    needSetup(); const s = await createOk(); const n0 = await nT("TripProduct");
    failR(await createP({ sourceKind: "SUPPLIER" }), "INVALID_INPUT", "ไม่มี supplierId"); failR(await createP({ sourceKind: "OWN", supplierId: s }), "INVALID_INPUT", "OWN+supplierId");
    eq(await nT("TripProduct"), n0, "แถวเพิ่ม");
  });
  await stP("P-3", "createProduct: ผู้ให้บริการ ARCHIVED ⇒ SUPPLIER_ARCHIVED · ของร้าน B ⇒ NOT_FOUND · id ปลอม ⇒ NOT_FOUND", async () => {
    needSetup(); const s = await rawSupplier(tA, { status: "ARCHIVED" }); const sb = await rawSupplier(tB);
    failR(await createP({ sourceKind: "SUPPLIER", supplierId: s }), "SUPPLIER_ARCHIVED", "ARCHIVED");
    failR(await createP({ sourceKind: "SUPPLIER", supplierId: sb }), "NOT_FOUND", "ร้าน B"); failR(await createP({ sourceKind: "SUPPLIER", supplierId: rid("nx") }), "NOT_FOUND", "ปลอม");
  });
  await stP("P-4", "setProductSupplier: OWN→SUPPLIER · เปลี่ยนผู้ให้บริการ · SUPPLIER→OWN (null) ⇒ ok · แถวตามนั้นทุกขั้น", async () => {
    needSetup(); const p = await mkProd(); const s1 = await rawSupplier(), s2 = await rawSupplier(); const st0: unknown[] = [];
    for (const [k, s] of [["SUPPLIER", s1], ["SUPPLIER", s2], ["OWN", null]] as const) { okR(await setPS(p.id, k, s), `${k} ${s}`); const r = await prodRow(p.id); st0.push([r.sourceKind, r.supplierId]); }
    eq(st0, [["SUPPLIER", s1], ["SUPPLIER", s2], ["OWN", null]], "ลำดับ");
  });
  await stP("P-5", "setProductSupplier: สินค้าไม่ใช่ DRAFT (ACTIVE · ARCHIVED) ⇒ BAD_STATE ไม่เขียน", async () => {
    needSetup(); const s = await rawSupplier();
    for (const status of ["ACTIVE", "ARCHIVED"]) { const p = await mkProd({ status }); failR(await setPS(p.id, "SUPPLIER", s), "BAD_STATE", status); eq((await prodRow(p.id)).sourceKind, "OWN", `${status} ไม่เขียน`); }
  });
  await stP("P-6", "setProductSupplier: สินค้ามี vesselId ⇒ BAD_STATE (คู่ของ liveaboard/trips.ts:148)", async () => {
    needSetup(); const s = await rawSupplier(); const p = await mkProd({ type: "LIVEABOARD" });
    await pool.query(`UPDATE "TripProduct" SET "vesselId" = $2 WHERE id = $1`, [p.id, rid("ves")]);
    failR(await setPS(p.id, "SUPPLIER", s), "BAD_STATE", "มีเรือ"); eq((await prodRow(p.id)).sourceKind, "OWN", "ไม่เขียน");
  });
  await stP("P-7", "setProductSupplier: สินค้ามีการจอง (สถานะใดก็ได้ รวม EXPIRED) ⇒ PRODUCT_HAS_BOOKINGS", async () => {
    needSetup(); const s = await rawSupplier(); const p = await mkProd(); await expiredBooking(p);
    failR(await setPS(p.id, "SUPPLIER", s), "PRODUCT_HAS_BOOKINGS", "มีการจอง"); eq((await prodRow(p.id)).sourceKind, "OWN", "ไม่เขียน");
  });
  await stP("P-8", "setProductSupplier: มีแถว TripSupplierCost ของคู่เดิม ⇒ SUPPLIER_HAS_COSTS ทั้งเปลี่ยนผู้ให้บริการและปลดเป็น OWN", async () => {
    needSetup(); const s1 = await rawSupplier(), s2 = await rawSupplier(); const p = await mkProd({ source: "SUPPLIER", supplierId: s1 });
    await insertRow(pool, "TripSupplierCost", { id: rid("sc"), tenantId: tA, unitId: uA, supplierId: s1, productId: p.id, mode: "NET", valueMinor: 50_000, currency: "THB", updatedAt: new Date() });
    failR(await setPS(p.id, "SUPPLIER", s2), "SUPPLIER_HAS_COSTS", "เปลี่ยน"); failR(await setPS(p.id, "OWN", null), "SUPPLIER_HAS_COSTS", "ปลด");
    eq((await prodRow(p.id)).supplierId, s1, "ไม่เขียน");
  });
  await stP("P-9", "setProductSupplier: ผู้ให้บริการ ARCHIVED ⇒ SUPPLIER_ARCHIVED · ของร้าน B ⇒ NOT_FOUND", async () => {
    needSetup(); const p = await mkProd(); failR(await setPS(p.id, "SUPPLIER", await rawSupplier(tA, { status: "ARCHIVED" })), "SUPPLIER_ARCHIVED", "ARCHIVED");
    failR(await setPS(p.id, "SUPPLIER", await rawSupplier(tB)), "NOT_FOUND", "ร้าน B"); eq((await prodRow(p.id)).sourceKind, "OWN", "ไม่เขียน");
  });
  await stP("P-10", "setProductSupplier: อินพุตไม่คู่ (SUPPLIER+null · OWN+id) ⇒ INVALID_INPUT · ค่าเดิม ⇒ ok ไม่เขียน (updatedAt/audit คงเดิม)", async () => {
    needSetup(); const s = await rawSupplier(); const p = await mkProd({ source: "SUPPLIER", supplierId: s });
    failR(await setPS(p.id, "SUPPLIER", null), "INVALID_INPUT", "SUPPLIER+null"); failR(await setPS(p.id, "OWN", s), "INVALID_INPUT", "OWN+id");
    const u0 = String((await prodRow(p.id)).updatedAt); const a0 = (await auditsOf(p.id)).length;
    okR(await setPS(p.id, "SUPPLIER", s), "ค่าเดิม"); eq([String((await prodRow(p.id)).updatedAt), (await auditsOf(p.id)).length], [u0, a0], "ไม่เขียน");
  });
  await stP("P-11", "setProductSupplier: สินค้า/หน่วยของร้านอื่น ⇒ NOT_FOUND", async () => {
    needSetup(); const s = await rawSupplier(); const pb = await mkProd({ t: tB, u: uB });
    failR(await setPS(pb.id, "SUPPLIER", s), "NOT_FOUND", "สินค้าร้าน B"); eq((await prodRow(pb.id)).sourceKind, "OWN", "ไม่เขียน");
  });
  await st("P-12", "ถอยหลังไม่ได้: setProductVessel บนสินค้า SUPPLIER ยังถูกกัน BAD_STATE (L1.3 · เขียวทั้งก่อน/หลัง)", async () => {
    needSetup(); const s = await rawSupplier(); const p = await mkProd({ type: "LIVEABOARD", source: "SUPPLIER", supplierId: s });
    failR(await tr("setProductVessel", OA(), { unitId: uA, productId: p.id, vesselId: null }), "BAD_STATE", "ผูกเรือ (vesselId null ⇒ ถึงด่าน sourceKind :148)"); eq((await prodRow(p.id)).vesselId, null, "ไม่เขียน");
  });
  // ORACLE-EDIT S1.1 a1 r1 (ช): ที่ถือ ACTIVE ที่ไม่ผูกการจอง นับเป็นการจอง
  await stP("P-13", "setProductSupplier: รอบของสินค้ามี hold ACTIVE ไม่ผูกการจอง (placeHold หน้าร้าน) ⇒ PRODUCT_HAS_BOOKINGS ไม่เขียน", async () => {
    needSetup(); const s = await rawSupplier(); const p = await mkProd(); const d = await mkDep(p); okR(await placeHold(SC(), d), "placeHold");
    failR(await setPS(p.id, "SUPPLIER", s), "PRODUCT_HAS_BOOKINGS", "มี hold"); eq((await prodRow(p.id)).sourceKind, "OWN", "ไม่เขียน");
  });
  // ORACLE-EDIT S1.1 a1 r1 (ซ): supplierNameOf กรองร้าน · r1 ข้อ 5 ค่าเดิมขณะผู้ให้บริการถูกเก็บ ⇒ ok
  await stP("P-14", "getProduct ร้าน B ของสินค้าที่ supplierId ชี้ผู้ให้บริการร้าน A (ตรงฐาน) ⇒ supplierName null · ขอค่าเดิม (SUPPLIER S) ขณะ S ถูกเก็บ ⇒ ok ไม่เขียน", async () => {
    needSetup(); const sa = await rawSupplier(tA, { name: "ชื่อร้านเอห้ามหลุด" }); const pb = await mkProd({ t: tB, u: uB, source: "SUPPLIER", supplierId: sa });
    const d = R(okR(await tr("getProduct", OB(), { unitId: uB, productId: pb.id }), "getProduct B").product); eq([d.supplierId, d.supplierName], [sa, null], "DTO");
    const s = await rawSupplier(); const p = await mkProd({ source: "SUPPLIER", supplierId: s }); await pool.query(`UPDATE "TripSupplier" SET status = 'ARCHIVED' WHERE id = $1`, [s]);
    const u0 = String((await prodRow(p.id)).updatedAt); okR(await setPS(p.id, "SUPPLIER", s), "ค่าเดิม"); eq(String((await prodRow(p.id)).updatedAt), u0, "ไม่เขียน");
  });
  groupLine("P");

  // ═══════════════ G ด่านกันขาย ═══════════════
  section("G", "ด่านกันขายสินค้าผู้ให้บริการทุกทาง (จน S1.2) · ร้านยังตั้งรอบ/ราคาได้");
  const supProd = async (o: { status?: string } = {}) => mkProd({ source: "SUPPLIER", supplierId: await rawSupplier(), status: o.status });
  const noWrite = async (dep: string, what: string, n0: [number, number, number]) => eq([await depCounters(dep), await nT("TripHold"), await nT("TripBooking")], [[0, 0], n0[1], n0[2]], `${what}: มีการเขียน`);
  const counts = async (): Promise<[number, number, number]> => [0, await nT("TripHold"), await nT("TripBooking")];
  await st("G-1", "quoteTrips (STAFF) บนสินค้าผู้ให้บริการ ⇒ ไม่ throw · ไม่เขียนอะไร (ใบไม่กันการคิดราคา · OC-5)", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const n0 = await counts(); noThrow(await quote(SC(), [line(p, d)]), "quote"); await noWrite(d, "quote", n0);
  });
  await stG("G-2", "holdTrips (STAFF · COUNTER · DRAFT) ⇒ SLOT_CLOSED · ไม่มี hold/ตะกร้า/ตัวนับ", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const n0 = await counts(); failR(await holdT(SC(), [line(p, d)]), "SLOT_CLOSED", "holdTrips"); await noWrite(d, "holdTrips", n0);
  });
  await stG("G-3", "bookTripsNow (STAFF · PAY_LATER และ PAY_NOW) ⇒ SLOT_CLOSED · ไม่มีการจอง", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const n0 = await counts();
    failR(await bookNow(SC(), [line(p, d)], "PAY_LATER"), "SLOT_CLOSED", "PAY_LATER"); failR(await bookNow(SC(), [line(p, d)], "PAY_NOW"), "SLOT_CLOSED", "PAY_NOW"); await noWrite(d, "bookTripsNow", n0);
  });
  await stG("G-4", "confirmTrips: hold ทำตอนเป็นของร้าน → สินค้ากลายเป็นของผู้ให้บริการ → ยืนยัน ⇒ SLOT_CLOSED · ไม่มีการจอง (ด่านอยู่ที่ยืนยันด้วย ไม่ใช่แค่ตอนถือ)", async () => {
    needSetup(); const p = await mkProd(); const d = await mkDep(p); const ls = [line(p, d)]; const q0 = await qv(SC(), ls); const h = okR(await holdT(SC(), ls, q0), "holdTrips");
    await flipToSupplier(p.id, await rawSupplier()); const nb = await nT("TripBooking");
    failR(await confirmT(SC(), ls, h, q0), "SLOT_CLOSED", "confirmTrips"); eq(await nT("TripBooking"), nb, "มีการจอง");
  });
  await stG("G-5", "placeHold หน้าร้าน (capacity · STAFF) ⇒ SLOT_CLOSED · ตัวนับไม่ขยับ", async () => {
    needSetup(); const p = await supProd(); const d = await mkDep(p); const n0 = await counts(); failR(await placeHold(SC(), d), "SLOT_CLOSED", "placeHold"); await noWrite(d, "placeHold", n0);
  });
  await stG("G-6", "ทางสาธารณะ/ลิงก์ขาย (PUBLIC · WEB · สินค้า ACTIVE ตรงฐาน) holdTrips ⇒ NOT_FOUND (ข้อความเดียวกับไม่มีจริง) · ไม่เขียน", async () => {
    needSetup(); const p = await supProd({ status: "ACTIVE" }); const d = await mkDep(p); const n0 = await counts();
    failR(await holdT(PUB(), [line(p, d)]), "NOT_FOUND", "holdTrips PUBLIC"); await noWrite(d, "สาธารณะ", n0);
  });
  await stG("G-7", "พอร์ทัลเอเจนซี่ placeAgentHold (สินค้า ACTIVE) ⇒ ok:false (NOT_FOUND|SLOT_CLOSED) · ตัวนับไม่ขยับ", async () => {
    needSetup(); const p = await supProd({ status: "ACTIVE" }); const d = await mkDep(p); await agentFx(); const n0 = await counts();
    failR(await agHold(d), ["NOT_FOUND", "SLOT_CLOSED"], "placeAgentHold"); await noWrite(d, "placeAgentHold", n0);
  });
  await stG("G-8", "เอเจนซี่ยืนยัน confirmAgentBooking บน hold ของสินค้าผู้ให้บริการ ⇒ ok:false ไม่ใช่ PRICE_CHANGED · ไม่มีการจอง", async () => {
    needSetup(); const p = await supProd({ status: "ACTIVE" }); const d = await mkDep(p); const h = await rawAgentHold(d, 2); const nb = await nT("TripBooking");
    const r = await agConfirm(p, h, 2); ok(r.ok === false && r.code !== "PRICE_CHANGED", `ผล ${fmt(r)}`); eq(await nT("TripBooking"), nb, "มีการจอง");
  });
  await stG("G-9", "รับเงินช้า: การจองหมดเวลา → สินค้ากลายเป็นของผู้ให้บริการ → acceptLatePayment ⇒ REFUND เหตุ NOT_SELLABLE (ไม่ถือที่ซ้ำ) · quoteLatePayment ทำนายเหมือนกัน", async () => {
    needSetup(); const p = await mkProd(); const b = await expiredBooking(p); await flipToSupplier(p.id, await rawSupplier());
    const qr = okR(await tr("quoteLatePayment", OA(), { unitId: uA, bookingId: b.id, amountSatang: b.payable }, { now: at(2 * HOUR) }), "quoteLatePayment");
    eq([R(R(qr.value).predicted).outcome, R(R(qr.value).predicted).reason], ["REFUND", "NOT_SELLABLE"], "ทำนาย");
    const r = R(okR(await accept(b), "acceptLatePayment").value); eq([r.outcome, r.reason], ["REFUND", "NOT_SELLABLE"], "ผล");
  });
  await st("G-10", "ตัวควบคุม: ร้านสร้างรอบของสินค้าผู้ให้บริการได้ (createDeparture ⇒ ok · เขียวทั้งก่อน/หลัง)", async () => {
    needSetup(); const p = await supProd(); okR(await tr("createDeparture", OA(), { unitId: uA, productId: p.id, optionId: p.opt, localDate: "2027-06-10", departTimeMin: 480, capacity: 12 }, { now: NOW }), "createDeparture");
  });
  await st("G-11", "ตัวควบคุม: ร้านตั้งราคาสินค้าผู้ให้บริการได้ (setPrice ⇒ ok · เขียวทั้งก่อน/หลัง)", async () => {
    needSetup(); const p = await supProd();
    okR(await tr("setPrice", SC(), { productId: p.id, optionId: p.opt, paxTypeId: p.child, seasonId: null, departureId: null, cabinTypeId: null, currency: "THB", amountMinor: 90_000 }), "setPrice");
  });
  await stG("G-12", "publishProduct สินค้าผู้ให้บริการ (ครบเนื้อหา) ⇒ BAD_STATE คงเป็น DRAFT · สินค้าร้านเองเนื้อหาเดียวกัน ⇒ ACTIVE (ตัวควบคุม)", async () => {
    needSetup(); const p = await supProd(); const o = await mkProd();
    failR(await tr("publishProduct", OA(), { unitId: uA, productId: p.id }), "BAD_STATE", "SUPPLIER"); eq((await prodRow(p.id)).status, "DRAFT", "ไม่เขียน");
    okR(await tr("publishProduct", OA(), { unitId: uA, productId: o.id }), "OWN"); eq((await prodRow(o.id)).status, "ACTIVE", "OWN");
  });
  // ORACLE-EDIT S1.1 a1 r1 (ก)(จ): รายการรอ + ย้ายรอบ บนสินค้าผู้ให้บริการ · ตัวควบคุม OWN ในข้อเดียวกัน
  const partyRow = async () => fixt("Party ลูกค้า", () => insertRow(pool, "Party", { id: rid("pty"), tenantId: tA, kind: "PERSON", name: `ลูกค้ารอ ${hex(2)}`, updatedAt: new Date() }));
  const fullDep = async (p: Prod) => { const d = await mkDep(p, { capacity: 2 }); await pool.query(`UPDATE "TripDeparture" SET sold = 2 WHERE id = $1`, [d]); return d; };
  const joinW = async (d: string) => tr("joinWaitlist", SC(), { departureId: d, qty: 1, partyId: await partyRow(), idempotencyKey: `jw${hex(6)}` });
  await stG("G-13", "joinWaitlist (STAFF) บนรอบเต็มของสินค้าผู้ให้บริการ ⇒ SLOT_CLOSED ไม่มีแถวรายการรอ · ตัวควบคุม: สินค้าร้านเอง ⇒ ok", async () => {
    needSetup(); const p = await supProd(); const d = await fullDep(p); const n0 = await nT("TripWaitlist");
    failR(await joinW(d), "SLOT_CLOSED", "SUPPLIER"); eq(await nT("TripWaitlist"), n0, "แถวรายการรอ");
    const o = await mkProd(); okR(await joinW(await fullDep(o)), "OWN");
  });
  await stG("G-14", "ฝากชื่อตอนยังเป็นของร้าน → พลิกเป็นผู้ให้บริการ (ตรงฐาน) → เพิ่มความจุ → offerWaitlist ⇒ ไม่เสนอ (ไม่มี hold · ตัวนับไม่ขยับ · ยัง WAITING) · ตัวควบคุม OWN ⇒ เสนอ 1", async () => {
    needSetup(); const run = async (flip: boolean) => {
      const p = await mkProd(); const d = await fullDep(p); const w = String(R(okR(await joinW(d), "join").value).waitlistId);
      if (flip) await flipToSupplier(p.id, await rawSupplier());
      await pool.query(`UPDATE "TripDeparture" SET capacity = 4 WHERE id = $1`, [d]); const h0 = await nT("TripHold");
      const r = R(okR(await tr("offerWaitlist", SC(), { departureId: d }), "offerWaitlist").value);
      const st0 = String((await q<Rec>(`SELECT status FROM "TripWaitlist" WHERE id = $1`, [w]))[0]?.status);
      return [Array.isArray(r.offered) ? r.offered.length : -1, await depCounters(d), (await nT("TripHold")) - h0, st0];
    };
    eq(await run(true), [0, [2, 0], 0, "WAITING"], "SUPPLIER"); eq(await run(false), [1, [2, 1], 1, "OFFERED"], "OWN (ตัวควบคุม)");
  });
  await stG("G-15", "moveSold ไปรอบของสินค้าที่กลายเป็นของผู้ให้บริการ (ตรงฐาน) ⇒ SLOT_CLOSED · ตัวนับทั้งสองรอบไม่ขยับ", async () => {
    needSetup(); const p = await mkProd(); const d1 = await mkDep(p), d2 = await mkDep(p); await pool.query(`UPDATE "TripDeparture" SET sold = 2 WHERE id = $1`, [d1]);
    await flipToSupplier(p.id, await rawSupplier());
    failR(await tr("moveSold", SC(), { fromDepartureId: d1, toDepartureId: d2, qty: 1 }), "SLOT_CLOSED", "moveSold"); eq([await depCounters(d1), await depCounters(d2)], [[2, 0], [0, 0]], "ตัวนับ");
  });
  groupLine("G");

  // ═══════════════ S สิทธิ์ ═══════════════
  section("S", "สิทธิ์ trips.supplier.view / .edit · setProductSupplier = trips.product.edit");
  const sid = async () => createOk();
  const allSup = async (ctx: Ctx, id: string): Promise<Record<string, Rec>> => ({
    list: await sp("listSuppliers", ctx, { unitId: uA }), get: await getS(id, ctx), create: await createS({}, ctx),
    update: await sp("updateSupplier", ctx, { unitId: uA, supplierId: id, expectedUpdatedAt: await updatedAtOf(id), name: "แก้โดยผู้ไม่มีสิทธิ์" }),
    archive: await sp("archiveSupplier", ctx, { unitId: uA, supplierId: id }), restore: await sp("restoreSupplier", ctx, { unitId: uA, supplierId: id }),
  });
  const codesOf = (m: Record<string, Rec>) => Object.fromEntries(Object.entries(m).map(([k, r]) => [k, r.ok === true ? "OK" : String(r.code)]));
  await stR("S-1", "ไม่มีสิทธิ์ใด (STAFF หน่วยนี้) ⇒ FORBIDDEN ทั้ง 6 คำสั่ง · แถวไม่เปลี่ยน", async () => {
    needSetup(); const id = await sid(); const before = await supRow(id);
    eq(codesOf(await allSup(cx("none"), id)), { list: "FORBIDDEN", get: "FORBIDDEN", create: "FORBIDDEN", update: "FORBIDDEN", archive: "FORBIDDEN", restore: "FORBIDDEN" }, "ผล");
    eq(await supRow(id), before, "แถว");
  });
  await stR("S-2", "ดูอย่างเดียว (trips.supplier.view) ⇒ list/get ได้ · create/update/archive/restore FORBIDDEN", async () => {
    needSetup(); const id = await sid();
    eq(codesOf(await allSup(cx("view"), id)), { list: "OK", get: "OK", create: "FORBIDDEN", update: "FORBIDDEN", archive: "FORBIDDEN", restore: "FORBIDDEN" }, "ผล");
  });
  await stR("S-3", "แก้ได้ (trips.supplier.edit อย่างเดียว) ⇒ ทุกคำสั่งได้ (edit ⇒ ดูได้)", async () => {
    needSetup(); const id = await sid();
    eq(codesOf(await allSup(cx("edit"), id)), { list: "OK", get: "OK", create: "OK", update: "OK", archive: "OK", restore: "OK" }, "ผล");
  });
  await stR("S-4", "MANAGER ของหน่วยนี้ ⇒ ได้โดยไม่ต้องติ๊ก · MANAGER ของหน่วยอื่น (เรียกด้วย unitId หน่วยนี้) ⇒ NOT_FOUND", async () => {
    needSetup(); const id = await sid(); okR(await createS({}, cx("mgr")), "mgr create"); okR(await getS(id, cx("mgr")), "mgr get");
    failR(await getS(id, cx("mgr2")), "NOT_FOUND", "mgr หน่วยอื่น"); failR(await createS({}, cx("mgr2")), "NOT_FOUND", "mgr หน่วยอื่น create");
  });
  await stP("S-5", "setProductSupplier ต้อง trips.product.edit: ผู้มี supplier.edit อย่างเดียว ⇒ FORBIDDEN · ผู้มี product.edit ⇒ ok", async () => {
    needSetup(); const s = await rawSupplier(); const p = await mkProd();
    failR(await setPS(p.id, "SUPPLIER", s, cx("edit")), "FORBIDDEN", "supplier.edit"); okR(await setPS(p.id, "SUPPLIER", s, cx("prod")), "product.edit");
  });
  await stR("S-6", "permissions.ts มีคีย์ trips.supplier.view + trips.supplier.edit ในกลุ่ม module trips (ไม่ใช่กลุ่มอื่น)", async () => {
    const src = srcOf("src/lib/core/permissions.ts"); const i = src.indexOf(`module: "trips"`); const j = src.indexOf("module:", i + 10);
    const blk = src.slice(i, j < 0 ? undefined : j); ok(/"trips\.supplier\.view"\s*:/.test(blk) && /"trips\.supplier\.edit"\s*:/.test(blk), "ไม่มีคีย์ในกลุ่ม trips");
  });
  groupLine("S");

  // ═══════════════ T แยกร้าน ═══════════════
  section("T", "แยกร้าน");
  await stR("T-1", "เจ้าของร้าน B เรียก get/update/archive/restore ด้วย id ของร้าน A (unitId ร้าน B) ⇒ NOT_FOUND · แถวไม่เปลี่ยน", async () => {
    needSetup(); const id = await sid(); const before = await supRow(id); const bad: string[] = [];
    for (const [n, inp] of [["getSupplier", {}], ["updateSupplier", { expectedUpdatedAt: String(before.updatedAt instanceof Date ? before.updatedAt.toISOString() : before.updatedAt), name: "ข้ามร้าน" }], ["archiveSupplier", {}], ["restoreSupplier", {}]] as const) {
      const r = await sp(n, OB(), { unitId: uB, supplierId: id, ...inp }); if (!(r.ok === false && r.code === "NOT_FOUND")) bad.push(`${n}:${fmt(r)}`);
    }
    eq(bad, [], "ผล"); eq(await supRow(id), before, "แถว");
  });
  await stR("T-2", "ปลอม tenantId: ctx {tenantId ร้าน A, actorUserId เจ้าของร้าน B} ⇒ NOT_FOUND ทุกคำสั่ง (ไม่ใช่สมาชิก) · ไม่มีแถวใหม่", async () => {
    needSetup(); const id = await sid(); const n0 = await nT("TripSupplier"); const fake = { tenantId: tA, actorUserId: U.ob };
    eq(codesOf(await allSup(fake, id)), { list: "NOT_FOUND", get: "NOT_FOUND", create: "NOT_FOUND", update: "NOT_FOUND", archive: "NOT_FOUND", restore: "NOT_FOUND" }, "ผล");
    eq(await nT("TripSupplier"), n0, "แถว");
  });
  await stR("T-3", "unitId ของร้าน B ใน ctx ร้าน A ⇒ NOT_FOUND (create/list)", async () => {
    needSetup(); failR(await createS({ unitId: uB }), "NOT_FOUND", "create"); failR(await sp("listSuppliers", OA(), { unitId: uB }), "NOT_FOUND", "list");
  });
  await stR("T-4", "listSuppliers ร้าน B ไม่เห็นของร้าน A (ชื่อเดียวกัน)", async () => {
    needSetup(); const name = `แยกร้าน ${hex(3)}`; const a = await createOk({ name }); const b = String(okR(await createS({ unitId: uB, name }, OB()), "B").id);
    eq(asArr(okR(await sp("listSuppliers", OB(), { unitId: uB, q: name }), "list B").items).map((x) => x.id), [b], "B เห็น"); ok(a !== b, "id");
  });
  await stP("T-5", "createProduct/setProductSupplier ของร้าน B อ้างผู้ให้บริการร้าน A ⇒ NOT_FOUND", async () => {
    needSetup(); const sa = await createOk(); const pb = await mkProd({ t: tB, u: uB });
    failR(await tr("setProductSupplier", OB(), { unitId: uB, productId: pb.id, sourceKind: "SUPPLIER", supplierId: sa }), "NOT_FOUND", "set");
    failR(await tr("createProduct", OB(), { unitId: uB, productType: "TOUR", slug: `s11t-${hex(4)}`, title: { th: "x" }, sourceKind: "SUPPLIER", supplierId: sa }), "NOT_FOUND", "create");
  });
  groupLine("T");

  // ═══════════════ A audit ═══════════════
  section("A", "audit ของทุกคำสั่งเขียน (ธุรกรรมเดียว · ไม่มีข้อมูลติดต่อ)");
  const PII = ["0812345678", "ops-a@example.invalid", "@line-a", "คุณติดต่อ"];
  await stA("A-1", "ทุกคำสั่งเขียนมี audit 1 แถวของร้าน: trips.supplier.create/update/archive/restore (targetType TripSupplier) · trips.product.create (SUPPLIER) · trips.product.setSupplier (TripProduct)", async () => {
    needSetup(); const id = await createOk({ contact: { email: PII[1], phone: PII[0], lineId: PII[2], person: PII[3] } });
    okR(await sp("updateSupplier", OA(), { unitId: uA, supplierId: id, expectedUpdatedAt: await updatedAtOf(id), note: "แก้" }), "update");
    okR(await sp("archiveSupplier", OA(), { unitId: uA, supplierId: id }), "archive"); okR(await sp("restoreSupplier", OA(), { unitId: uA, supplierId: id }), "restore");
    eq((await auditsOf(id)).map((a) => [a.action, a.targetType, a.tenantId]), [["trips.supplier.create", "TripSupplier", tA], ["trips.supplier.update", "TripSupplier", tA], ["trips.supplier.archive", "TripSupplier", tA], ["trips.supplier.restore", "TripSupplier", tA]], "ทะเบียน");
    const pid = String(okR(await createP({ sourceKind: "SUPPLIER", supplierId: id }), "createProduct").id); eq((await auditsOf(pid)).map((a) => a.action), ["trips.product.create"], "createProduct");
    const p2 = await mkProd(); okR(await setPS(p2.id, "SUPPLIER", id), "set"); eq((await auditsOf(p2.id)).map((a) => [a.action, a.targetType]), [["trips.product.setSupplier", "TripProduct"]], "setProductSupplier");
  });
  await stR("A-2", "audit ของทะเบียนไม่มีเบอร์/อีเมล/LINE/ชื่อผู้ติดต่อ (ทั้ง before และ after) · รวม paymentTerms.note (ORACLE-EDIT r1)", async () => {
    needSetup(); const id = await createOk({ contact: { email: PII[1], phone: PII[0], lineId: PII[2], person: PII[3] } });
    okR(await sp("updateSupplier", OA(), { unitId: uA, supplierId: id, expectedUpdatedAt: await updatedAtOf(id), contact: { email: PII[1], phone: PII[0], lineId: PII[2], person: PII[3] }, note: "n" }), "update");
    // ORACLE-EDIT S1.1 a1 r1 (ง): paymentTerms.note มีเบอร์ ⇒ ไม่ลง audit (ทั้งตอนสร้างและแก้)
    okR(await sp("updateSupplier", OA(), { unitId: uA, supplierId: id, expectedUpdatedAt: await updatedAtOf(id), paymentTerms: { timing: "PREPAY", days: 1, note: `โทร ${PII[0]}` } }), "update terms");
    const id2 = await createOk({ paymentTerms: { timing: "ON_CONFIRM", days: 0, note: `ติดต่อ ${PII[3]}` } }); ok((await auditsOf(id2)).length === 1, "audit create");
    { const js2 = JSON.stringify(await auditsOf(id2)); eq(PII.filter((x) => js2.includes(x)), [], "PII ใน audit (create terms.note)"); }
    const js = JSON.stringify(await auditsOf(id)); ok((await auditsOf(id)).length >= 2, "ไม่มี audit"); eq(PII.filter((x) => js.includes(x)), [], "PII ใน audit");
  });
  await stA("A-3", "คำสั่งที่ล้ม (INVALID_INPUT · FORBIDDEN · STATE_CONFLICT · SUPPLIER_ARCHIVED) ไม่เขียน audit", async () => {
    needSetup(); const id = await createOk(); const p = await mkProd(); const a0 = await nT("AuditLog");
    await createS({ name: "" }); await createS({}, cx("view"));
    await sp("updateSupplier", OA(), { unitId: uA, supplierId: id, expectedUpdatedAt: "2020-01-01T00:00:00.000Z", note: "x" });
    await setPS(p.id, "SUPPLIER", await rawSupplier(tA, { status: "ARCHIVED" }));
    eq(await nT("AuditLog"), a0, "audit เพิ่ม");
  });
  groupLine("A");

  // ═══════════════ X ยิงพร้อมกัน ═══════════════
  section("X", "ยิงพร้อมกัน (สองการเชื่อมต่อจริง · ยืนยันผู้รอด้วย pg_blocking_pids)");
  await stP("X-1", "เก็บผู้ให้บริการกำลังค้างใน tx (FOR UPDATE + ARCHIVED ยังไม่ commit) ∥ setProductSupplier ⇒ setProductSupplier รอจริง · commit แล้วได้ SUPPLIER_ARCHIVED · สินค้าไม่เปลี่ยน", async () => {
    needSetup(); const s = await rawSupplier(); const p = await mkProd();
    const b = await blocker([[`SELECT id FROM "TripSupplier" WHERE id = $1 FOR UPDATE`, [s]], [`UPDATE "TripSupplier" SET status = 'ARCHIVED' WHERE id = $1`, [s]]]);
    let r: Rec = {};
    try { const pr = setPS(p.id, "SUPPLIER", s); await mustWait(b, 1); await release(b); r = await withTimeout(pr, 30_000, "setProductSupplier"); } finally { await release(b); }
    failR(r, "SUPPLIER_ARCHIVED", "หลัง commit"); eq((await prodRow(p.id)).sourceKind, "OWN", "สินค้า");
  });
  await stR("X-2", "archiveSupplier ล็อกแถวผู้ให้บริการแบบ FOR UPDATE: ตัวขวางถือ FOR SHARE (แบบ setProductSupplier) ⇒ archive รอจริง · ปล่อยแล้ว ARCHIVED", async () => {
    needSetup(); const s = await createOk(); const b = await blocker([[`SELECT id FROM "TripSupplier" WHERE id = $1 FOR SHARE`, [s]]]);
    let r: Rec = {};
    try { const pr = sp("archiveSupplier", OA(), { unitId: uA, supplierId: s }); await mustWait(b, 1); await release(b); r = await withTimeout(pr, 30_000, "archiveSupplier"); } finally { await release(b); }
    okR(r, "archive"); eq((await supRow(s)).status, "ARCHIVED", "สถานะ");
  });
  await stR("X-3", "createSupplier code เดียวกันพร้อมกัน 4 คำขอ ⇒ ok 1 · CODE_TAKEN 3 · ไม่มี throw · แถว 1", async () => {
    needSetup(); const code = `RACE-${hex(2).toUpperCase()}`;
    const rs = await Promise.all([0, 1, 2, 3].map(() => createS({ code })));
    eq(rs.map((r) => (r.ok === true ? "OK" : String(r.code))).sort(), ["CODE_TAKEN", "CODE_TAKEN", "CODE_TAKEN", "OK"], "ผล");
    eq(await n1(`SELECT count(*)::int AS n FROM "TripSupplier" WHERE "tenantId" = $1 AND code = $2`, [tA, code]), 1, "แถว");
  });
  await stP("X-4", "setProductSupplier สองผู้ให้บริการพร้อมกันบนสินค้าเดียว ⇒ ไม่มี throw/40P01 · ค่าท้ายเป็นของคนใดคนหนึ่ง · audit = จำนวนที่เปลี่ยนจริง", async () => {
    needSetup(); const s1 = await rawSupplier(), s2 = await rawSupplier(); const p = await mkProd();
    const b = await blocker([[`SELECT id FROM "TripProduct" WHERE id = $1 FOR UPDATE`, [p.id]]]); let rs: Rec[] = [];
    try { const pa = setPS(p.id, "SUPPLIER", s1), pb = setPS(p.id, "SUPPLIER", s2); await mustWait(b, 2); await release(b); rs = await withTimeout(Promise.all([pa, pb]), 30_000, "สองคำขอ"); } finally { await release(b); }
    for (const r of rs) noThrow(r, "ผล"); const fin = await prodRow(p.id); ok([s1, s2].includes(String(fin.supplierId)), `ค่าท้าย ${fmt(fin)}`);
    eq((await auditsOf(p.id)).filter((a) => a.action === "trips.product.setSupplier").length, rs.filter((r) => r.ok === true).length, "audit");
  });
  // ORACLE-EDIT S1.1 a1 r1 (ข)(ค)
  await stP("X-5", "เก็บผู้ให้บริการค้างใน tx (FOR UPDATE + ARCHIVED ยังไม่ commit) ∥ createProduct(SUPPLIER) ⇒ createProduct รอจริง · commit แล้วได้ SUPPLIER_ARCHIVED · ไม่มีสินค้าเกิด", async () => {
    needSetup(); const s = await rawSupplier(); const slug = `s11x5-${hex(4)}`;
    const b = await blocker([[`SELECT id FROM "TripSupplier" WHERE id = $1 FOR UPDATE`, [s]], [`UPDATE "TripSupplier" SET status = 'ARCHIVED' WHERE id = $1`, [s]]]);
    let r: Rec = {};
    try { const pr = createP({ sourceKind: "SUPPLIER", supplierId: s, slug }); await mustWait(b, 1); await release(b); r = await withTimeout(pr, 30_000, "createProduct"); } finally { await release(b); }
    failR(r, "SUPPLIER_ARCHIVED", "หลัง commit"); eq(await n1(`SELECT count(*)::int AS n FROM "TripProduct" WHERE "tenantId" = $1 AND slug = $2`, [tA, slug]), 0, "สินค้า");
  });
  await stR("X-6", "updateSupplier สองคำขอพร้อมกันด้วย expectedUpdatedAt เดียวกัน ⇒ ok 1 + STATE_CONFLICT 1 · ชื่อท้าย = ของผู้ชนะ · audit update 1", async () => {
    needSetup(); const id = await createOk(); const u0 = await updatedAtOf(id);
    const b = await blocker([[`SELECT id FROM "TripSupplier" WHERE id = $1 FOR UPDATE`, [id]]]); let rs: Rec[] = [];
    try { const ps = ["ชนะ ก", "ชนะ ข"].map((name) => sp("updateSupplier", OA(), { unitId: uA, supplierId: id, expectedUpdatedAt: u0, name })); await mustWait(b, 2); await release(b); rs = await withTimeout(Promise.all(ps), 30_000, "สองคำขอ"); } finally { await release(b); }
    eq(rs.map((r) => (r.ok === true ? "OK" : String(r.code))).sort(), ["OK", "STATE_CONFLICT"], "ผล");
    eq((await supRow(id)).name, ["ชนะ ก", "ชนะ ข"][rs.findIndex((r) => r.ok === true)], "ชื่อท้าย"); eq((await auditsOf(id)).filter((a) => a.action === "trips.supplier.update").length, 1, "audit");
  });
  groupLine("X");

  // ═══════════════ F โครงสร้าง ═══════════════
  section("F", "โครงสร้าง (grep)");
  await stR("F-1", "src/lib/modules/supplier/** ไม่ import โมดูล trips (CC :106) — ทั้ง @/lib/modules/trips และ ../trips", async () => {
    const bad: string[] = [];
    for (const f of walk(join(ROOT, "src/lib/modules/supplier"))) { const s = readFileSync(f, "utf8"); if (/from\s+["'](@\/lib\/modules\/trips|\.\.\/trips)[/"']|import\(\s*["'](@\/lib\/modules\/trips|\.\.\/trips)/.test(s)) bad.push(relative(ROOT, f)); }
    eq(bad, [], "import trips");
  });
  await stR("F-2", "ORACLE-EDIT ของผู้สร้าง (อนุมัติล่วงหน้า): fitness ALLOWED_EDGES มี supplier→party · qc-trips-a1.1 TABLES.TripSupplier มี 4 คอลัมน์ใหม่", async () => {
    ok(/"supplier→party"/.test(srcOf("scripts/fitness.mts")), "fitness ไม่มี supplier→party");
    const line0 = srcOf("scripts/qc-trips-a1.1.mts").split("\n").find((l) => /^\s*TripSupplier:\s*\{/.test(l)) ?? "";
    for (const c of ["contact:", "note:", "vatRegistered:", "sellerRole:"]) ok(line0.includes(c), `a1.1 ไม่มี ${c}`);
  });
  await stG("F-3", "products.ts: assertProductSellableInTx รับ opts.forSale · SELECT อ่าน sourceKind · ProductSellableCode มี SUPPLIER_NOT_WIRED", async () => {
    const s = srcOf("src/lib/modules/trips/products.ts"); const i = s.indexOf("export async function assertProductSellableInTx"); const body = s.slice(i, s.indexOf("\n}\n", i));
    ok(/forSale/.test(body) && /"sourceKind"/.test(body), "ไม่มี forSale/sourceKind ในตัวด่าน"); ok(/ProductSellableCode\s*=[^;]*SUPPLIER_NOT_WIRED/.test(s), "รหัส");
  });
  await stG("F-4", "จัดชั้นผู้เรียก: ทางขาย (booking · capacity · late-payment) ส่ง forSale ทุกจุด · departures/prices ไม่ส่ง", async () => {
    const calls = sellableCalls(); const bad: string[] = [];
    for (const c of calls) { const sale = SALE_FILES.includes(c.file); if (sale !== /forSale/.test(c.line)) bad.push(`${c.file}: ${c.line.slice(0, 90)}`); }
    eq(bad, [], "จัดชั้นผิด"); ok(calls.length >= 6, `ผู้เรียก ${calls.length}`);
  });
  groupLine("F");

  if (NET.length) record("E-NET", "ไม่มีเครือข่ายออก", "FAIL", NET.slice(0, 5).join(" · "));
  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : cks.some((c) => c.res === "NOTBUILT") ? 2 : 0;
} catch (e) {
  console.log(`\n💥 ${LABEL} ล้มกลางทาง: ${errMsg(e)}`);
  exitCode = 1;
} finally {
  try { await cleanupTenants(tenantIds); await cleanupGlobal(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  const left = await n1(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]).catch(() => -1);
  console.log(`  🧹 ร้านชั่วคราวเหลือ ${left}`);
  try { const db = (globalThis as unknown as { prisma?: { $disconnect?: () => Promise<void> } }).prisma; await db?.$disconnect?.(); } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, { pass: number; total: number; notBuilt: number }> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const x = (groupsOut[g] ??= { pass: 0, total: 0, notBuilt: 0 }); x.total++; if (c.res === "PASS") x.pass++; if (c.res === "NOTBUILT") x.notBuilt++; }
console.log(`\n${LABEL}: ผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ล้ม ${by("FAIL").length}${PREPASS.length ? ` · ผลตรงแล้วแต่รอโค้ด ${PREPASS.join(",")}` : ""}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), prepass: PREPASS, groups: groupsOut })}`);
process.exit(exitCode);
