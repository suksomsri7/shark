// QC — TRIPS S1.1 รอบ a2 (เต็ม · เงิน) · ต้นทุนของสินค้าผู้ให้บริการ (แทนทั้งชุด) · ตัวคิดล้วน resolveSupplierCost · ฐาน % supplierRetailBaseOf · สิทธิ์แคบ supplierCostAccessOf
// oracle ของผู้เขียนข้อสอบรอบ 0 (19 ธ.ค. 2569 · ฐาน wip/trips-s1.1a2 @ aba65d763 · เขียนก่อนมีโค้ด) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// ที่มา: ledger/trips-briefs/S1.1-current.md (ใบสรุปรอบ a2 · ชนะเมื่อขัด) · S1.1.md §2.3 §3 §10.1 · ผลตรวจใบ reviews/S1.1a2-brief-review.md · สัญญาที่ตรึง ledger/wo-notes/trips-S1.1a2-oracle.md
// ⚖️ ข้อที่ขึ้นกับค่าแนะนำที่รอผู้คุม (Q10 ฐาน % · Q11 ลำดับมิติ · Q12 แถวเปิดคู่แถวมีช่วง): K-9 K-10 K-13 K-19 K-20 C-8 C-10 — ผู้คุมเปลี่ยนค่า ⇒ ORACLE-EDIT เฉพาะข้อเหล่านี้
// กลุ่ม: PC ตัวควบคุม (เขียวตั้งแต่รอบ 0) · K ตัวคิด (golden) · C บริการต้นทุน · S สิทธิ์ · T แยกร้าน/หน่วย · A audit · X ยิงพร้อมกัน · F โครงสร้าง
// 🔴 NOTBUILT: ข้อสัญญาใหม่ขึ้นกับธง — RES (facade supplier มี resolveSupplierCost) · RB (มี supplierRetailBaseOf) · ACC (มี supplierCostAccessOf) · COST (มี getSupplierCosts + setSupplierCosts) ·
//    CORE (ไฟล์ supplier/costs-core.ts มีอยู่) — ธงเท็จ ⇒ NOTBUILT · ฟิกซ์เจอร์ล้ม = FAIL เสมอ · ข้อ st ธรรมดา (PC-* S-7 F-1) ต้องเขียวทั้งก่อน/หลัง
// 🔴 ร้านชั่วคราว slug `trips-s11a2-*` ลบใน finally + กวาดค้างตอนเริ่ม · ไม่แตะ seed ร่วม · ไม่ยิงเครือข่ายออก · exit FAIL ⇒ 1 · NOTBUILT ⇒ 2 · เขียวครบ ⇒ 0
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-s1.1a2.mts
// "ฟังก์ชันล้วน (นับคำสั่ง SQL = 0)" ตรึงแบบ: ผลซิงก์ไม่ใช่ thenable (ไม่มีทางรอผลฐาน) + costs-core ห้าม import db/prisma/trips (F-2) + ไม่แก้อินพุตที่ freeze (K-16)
//
// ═══ ตัวกลายพันธุ์ที่ชุดตั้งใจจับ (ชื่อ ⇒ ข้อที่ต้องแดง) ═══
//   MU-1  PCT ใช้ pctToShopBp เป็น bp ต้นทุนตรง ๆ (ลืม 10000 −)                 ⇒ K-2 K-5 C-2 C-18 C-19
//   MU-2  ปัดด้วย Math.floor / Math.trunc แทนครึ่งขึ้น                            ⇒ K-3 K-4 K-7
//   MU-3  ปัดด้วย Math.round บน float (เพี้ยนที่ค่าใหญ่) / ปัดครึ่งคู่ (banker's)     ⇒ K-3 K-6
//   MU-4  ลำดับมิติ ตัวเลือกก่อนคน                                                  ⇒ K-9
//   MU-5  ไม่ตกชั้นเมื่อแถวเจาะจงมีแต่ช่วงไม่ครอบ                                    ⇒ K-10
//   MU-6  travelTo แบบไม่รวมขอบ / travelFrom ไม่รวมขอบ                              ⇒ K-12 K-17
//   MU-7  แถวไม่มีช่วงชนะแถวมีช่วง                                                  ⇒ K-13
//   MU-8  ไม่กรองสกุล                                                               ⇒ K-14
//   MU-9  ไม่พบแถว ⇒ คืน 0 แทน null                                                 ⇒ K-11
//   MU-10 เทียบวันด้วย new Date(ymd) + getDate() เขตเวลาเครื่อง                       ⇒ K-18
//   MU-11 supplierRetailBaseOf เอารายการสุดท้ายของ trace / unitMinor                ⇒ K-19 K-20
//   MU-12 สิทธิ์ต้นทุนตัดสินด้วย evaluate("trips.cost.view") (trips.* ผ่าน)          ⇒ S-1 S-2
//   MU-13 ตรวจแถวก่อนด่านสิทธิ์                                                     ⇒ S-9
//   MU-14 ลบ-แล้ว-ใส่ คนละธุรกรรม / ไม่ rollback                                     ⇒ X-4
//   MU-15 ไม่ล็อก TripSupplier FOR SHARE                                            ⇒ X-3
//   MU-16 ไม่ตรวจ expectedKey                                                       ⇒ C-4 X-1
//   MU-17 ผู้ให้บริการ ARCHIVED ปฏิเสธชุดว่างด้วย                                    ⇒ C-16
//   MU-18 ไม่ตรวจซ้อนช่วง (ปล่อยฐานโยน 23505 → CODE_TAKEN/THROW)                    ⇒ C-8 C-9
//   MU-19 audit ใส่แถว/ยอดเงิน                                                       ⇒ A-1
//   MU-20 ไม่กรอง unitId ตอนอ่านสินค้า/แถว                                           ⇒ T-2
//   MU-21 DTO คืน valueBp (bp ต้นทุน) แทน pctToShopBp                                ⇒ C-2
//   MU-22 ไม่อ่าน supplierId ซ้ำหลังล็อกสินค้า                                        ⇒ X-5
//   MU-23 สกุลแถวใช้ค่าเริ่มฐาน THB แทนสกุลสินค้า                                    ⇒ C-13
//   MU-14 archiveSupplier ไม่ FOR UPDATE                              ⇒ X-2
//   MU-15 ไม่แปลง P2002 เป็น CODE_TAKEN                                ⇒ R-5 X-3
//   MU-16 ลบ CHECK TripProduct_supplier_check จาก migration           ⇒ M-3 M-4 M-5
// ORACLE-EDIT S1.1 a1 r1 (ผู้คุม 19 ธ.ค. · รอบแก้จากผู้ตรวจโค้ดอิสระ): + R-13 R-14 P-13 P-14 G-13 G-14 G-15 X-5 X-6 · A-2 เพิ่ม paymentTerms.note
//   MU-17 joinWaitlistTx ไม่ตรวจ sourceKind ⇒ G-13 · MU-18 offerNextInTx ไม่กรอง SUPPLIER ⇒ G-14 · MU-19 setProductSupplier ไม่นับ hold ACTIVE ⇒ P-13
//   MU-20 getSupplier/listSuppliers คืน contact ให้ผู้มีแค่ view ⇒ R-13 · MU-21 productCounts/supplierNameOf ไม่กรอง tenantId ⇒ R-14 P-14
// ORACLE-EDIT S1.1a2 r1 (ผู้คุม 20 ธ.ค. · ผลผู้ตรวจโค้ดอิสระ /root/trips-runs/reviews-S1.1a2-code.md · เพิ่มข้ออย่างเดียว): + K-21 (m2/G3) · C-21 (M1/G1) · C-22 (G6) · C-23 (G7) · S-11 (G5) · F-3 ตัดคอมเมนต์ก่อนตรวจแบบ F-2
//   MU-24 เทียบ "เนื้อหาเท่าเดิม" ไม่รวมสกุล ⇒ C-21 · MU-25 ตัวอย่างไม่ดูสกุลของแถว ⇒ C-21 · MU-26 แถว PCT คิดไม่ได้แล้วตกมิติถัดไป ⇒ K-21
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import dnsDefault from "node:dns";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-s1.1a2";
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
const hex = (n = 6) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `s11a2${p}${Date.now().toString(36)}${hex(4)}`;
const SLUG = "trips-s11a2-", EMAIL_PREFIX = "trips-s11a2-", IDN_MARK = "QC-S11A2";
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
const NET_TRAP: string[] = [];
const ALLOW = new Set<string>(["localhost", "127.0.0.1", "::1"]);
for (const k of ["DATABASE_URL", "DIRECT_URL"]) { try { const h = new URL(String(process.env[k] ?? "")).hostname.toLowerCase(); if (h) ALLOW.add(h); } catch { /* */ } }
{
  const G = globalThis as unknown as Rec;
  G.fetch = async (input: unknown) => { NET_TRAP.push(`fetch:${String(R(input).url ?? input).slice(0, 80)}`); throw new Error("qc-trap: fetch ถูกบล็อก"); };
  const D = dnsDefault as unknown as Rec; const origLookup = D.lookup as AnyFn;
  D.lookup = function (this: unknown, host: unknown, ...rest: unknown[]) {
    if (typeof host === "string" && ALLOW.has(host.toLowerCase())) return origLookup.call(this, host, ...rest);
    NET_TRAP.push(`dns.lookup:${String(host)}`); const cb = rest[rest.length - 1];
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
const NOW = new Date("2027-04-01T03:00:00.000Z"); // 10:00 BKK · รอบทั้งหมดอยู่ พ.ค. 2027
const MIN = 60_000, HOUR = 3_600_000;
const ADULT = 100_000, CHILD = 80_000;
const pad = (n: number, w: number) => String(n).padStart(w, "0");
// ── ตัวเลขเฝ้า (ต้นทุนที่ต้องไม่รั่ว): NET 987,653 สตางค์ · ร้านได้ 37.21% ⇒ bp ต้นทุน 6279 · ตัวอย่างบนราคาผู้ใหญ่ 100,000 ⇒ ทุน 62,790 ร้านได้ 37,210 ──
const S_NET = 987_653, S_PCT = 3721;
const SENT_NUM = new Set([987_653, 3721, 6279, 62_790, 37_210]);
const SENT_RE = /\b987653\b|9,876\.53|\b3721\b|\b6279\b|\b62790\b|\b37210\b|37\.21|62\.79|627\.90|372\.10/;
const leaks = (v: unknown, path = "$", out: string[] = [], depth = 0): string[] => {
  if (depth > 30 || out.length > 10) return out;
  if (typeof v === "number" && SENT_NUM.has(v)) out.push(`${path}=${v}`);
  else if (typeof v === "string" && SENT_RE.test(v)) out.push(`${path}="${v.slice(0, 60)}"`);
  else if (Array.isArray(v)) v.forEach((x, i) => leaks(x, `${path}[${i}]`, out, depth + 1));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v as Rec)) leaks(x, `${path}.${k}`, out, depth + 1);
  return out;
};
let exitCode = 1;
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupGlobal();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const TRI = await tryImport("@/lib/modules/trips"), SUPI = await tryImport("@/lib/modules/supplier"), RCI = await tryImport("@/lib/modules/trips/report-core");
  const DBI = await tryImport("@/lib/core/db"), SETI = await tryImport("@/lib/core/settings");
  const TR = TRI.mod, SUP = SUPI.mod;
  const COSTS_CORE = srcOf("src/lib/modules/supplier/costs-core.ts");
  // ── ธง "สร้างแล้ว" ต่อชิ้น ──
  const RES = typeof SUP?.resolveSupplierCost === "function";
  const RB = typeof SUP?.supplierRetailBaseOf === "function";
  const ACC = typeof SUP?.supplierCostAccessOf === "function";
  const COST = typeof SUP?.getSupplierCosts === "function" && typeof SUP?.setSupplierCosts === "function";
  const CORE = COSTS_CORE.length > 0;
  console.log(`  ℹ️ สถานะ a2: RES ${RES} · RB ${RB} · ACC ${ACC} · COST ${COST} · CORE ${CORE} (${SUPI.err.slice(0, 60)})`);
  const st2 = (flag: () => boolean) => (id: string, name: string, fn: () => unknown | Promise<unknown>) => runCk(id, name, fn, flag);
  const stK = st2(() => RES), stB = st2(() => RB), stKB = st2(() => RES && RB), stS = st2(() => ACC), stC = st2(() => COST), stCR = st2(() => COST && RES), stF = st2(() => CORE && COST && RES && RB && ACC);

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

  // ── ตัวคิดล้วน ──
  type CRow = { id: string; optionId: string | null; paxTypeId: string | null; mode: string; valueMinor: number | null; pctToShopBp: number | null; currency: string; travelFrom: string | null; travelTo: string | null };
  let rN = 0;
  const cr = (o: Partial<CRow>): CRow => ({ id: `r${pad(++rN, 4)}`, optionId: null, paxTypeId: null, mode: "NET", valueMinor: null, pctToShopBp: null, currency: "THB", travelFrom: null, travelTo: null, ...o });
  const NET = (v: number, o: Partial<CRow> = {}) => cr({ mode: "NET", valueMinor: v, ...o });
  const PCT = (shopBp: number, o: Partial<CRow> = {}) => cr({ mode: "PCT_OF_RETAIL", pctToShopBp: shopBp, ...o });
  const QY = (o: Rec = {}): Rec => ({ optionId: "o1", paxTypeId: "pA", travelDate: "2027-05-10", retailUnitMinor: ADULT, currency: "THB", ...o });
  const resolve = (rows: unknown[], qy: Rec): unknown => {
    const f = SUP?.resolveSupplierCost; if (typeof f !== "function") throw new NotBuilt("ไม่มี supplier.resolveSupplierCost");
    try { return (f as AnyFn)(rows, qy); } catch (e) { throw new AssertFail(`resolveSupplierCost throw: ${errMsg(e)}`); }
  };
  const costOf = (rows: unknown[], qy: Rec): number | null => { const r = resolve(rows, qy); if (r === null) return null; const x = R(r); if (typeof x.costUnitMinor !== "number") throw new AssertFail(`ผลไม่มี costUnitMinor: ${fmt(r)}`); return x.costUnitMinor; };
  const rowIdOf = (rows: unknown[], qy: Rec): string | null => { const r = resolve(rows, qy); return r === null ? null : String(R(r).rowId); };
  const base = (trace: Rec[]): unknown => { const f = SUP?.supplierRetailBaseOf; if (typeof f !== "function") throw new NotBuilt("ไม่มี supplier.supplierRetailBaseOf"); return (f as AnyFn)(trace); };
  const T = (step: string, amountMinor: number, note?: string): Rec => ({ step, amountMinor, ...(note ? { note } : {}) });

  // ── ร้าน/หน่วย/ผู้ใช้ ──
  const tA = rid("tA"), tB = rid("tB"), uA = rid("uA"), uA2 = rid("uA2"), uB = rid("uB");
  let setupErr = ""; const U: Record<string, string> = {};
  const mkUser = async (tag: string, t: string, role: string, unitAccess: string[], perms: Rec) => {
    const uid = rid(`u${tag}`);
    await insertRow(pool, "User", { id: uid, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ S1.1a2 ${tag}`, updatedAt: new Date() });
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
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow(pool, "Tenant", { id, name: `ทดสอบ S1.1a2 ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, updatedAt: new Date() }); tenantIds.push(id); }
    for (const [id, t, tag] of [[uA, tA, "a"], [uA2, tA, "a2"], [uB, tB, "b"]] as const)
      await insertRow(pool, "BusinessUnit", { id, tenantId: t, type: "TRIPS", name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    await mkUser("oa", tA, "OWNER", ["*"], {});
    await mkUser("ob", tB, "OWNER", ["*"], {});
    await mkUser("none", tA, "STAFF", [uA], {});
    await mkUser("wild", tA, "STAFF", [uA], { "trips.*": true });
    await mkUser("cview", tA, "STAFF", [uA], { "trips.cost.view": true, "trips.product.view": true });
    await mkUser("cedit", tA, "STAFF", [uA], { "trips.cost.edit": true, "trips.product.view": true });
    await mkUser("supedit", tA, "STAFF", [uA], { "trips.supplier.edit": true, "trips.product.edit": true, "trips.product.view": true });
    await mkUser("mgr", tA, "MANAGER", [uA], {});
    await mkUser("mgr2", tA, "MANAGER", [uA2], {});
    await setS(tA, "oa", baseSettings(uA)); await setS(tB, "ob", baseSettings(uB));
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => { if (setupErr) throw new FixFail(`ตั้งร้านชั่วคราวไม่ได้: ${setupErr}`); };
  const cx = (tag: string): Ctx => ({ tenantId: tag === "ob" ? tB : tA, actorUserId: U[tag] ?? "" });
  const OA = () => cx("oa");

  // ── ฟิกซ์เจอร์ตรงฐาน ──
  const rawSupplier = async (t = tA, o: { status?: string } = {}): Promise<string> => fixt("ผู้ให้บริการตรงฐาน", async () => {
    const name = `อควาเรียมอันดามัน ${hex(2)}`;
    const pid = await insertRow(pool, "Party", { id: rid("pty"), tenantId: t, kind: "COMPANY", name, updatedAt: new Date() });
    return insertRow(pool, "TripSupplier", { id: rid("sup"), tenantId: t, name, partyId: pid, payeeType: "TH_JURISTIC", status: o.status ?? "ACTIVE", updatedAt: new Date() });
  });
  type Prod = { id: string; opt: string; opt2: string; adult: string; child: string; t: string; u: string; sup: string | null; cur: string };
  const mkProd = async (o: { t?: string; u?: string; source?: "OWN" | "SUPPLIER"; supplierId?: string; status?: string; usd?: boolean } = {}): Promise<Prod> => fixt("สินค้าตรงฐาน", async () => {
    const t = o.t ?? tA, u = o.u ?? uA, id = rid("prd"), opt = rid("opt"), opt2 = rid("opt"), adult = rid("pt"), child = rid("pt");
    const source = o.source ?? "SUPPLIER"; const cur = o.usd ? "USD" : "THB";
    const sup = source === "SUPPLIER" ? (o.supplierId ?? (await rawSupplier(t))) : null;
    await insertRow(pool, "TripProduct", { id, tenantId: t, unitId: u, slug: `s11b-${hex(5)}`, productType: o.usd ? "LIVEABOARD" : "TOUR", sourceKind: source, supplierId: sup, status: o.status ?? "DRAFT",
      title: JSON.stringify({ th: "ทัวร์ทดสอบ S1.1a2", en: "QC S1.1a2" }), body: "{}", currency: cur, deepDive: false, crossBorder: false, publishedAt: null, updatedAt: new Date() });
    for (const [oid, so] of [[opt, 1], [opt2, 2]] as const) await insertRow(pool, "TripOption", { id: oid, tenantId: t, unitId: u, productId: id, name: JSON.stringify({ th: `ตัวเลือก ${so}` }), durationMin: 240, nights: null, sortOrder: so, active: true, updatedAt: new Date() });
    for (const [pid, code, so] of [[adult, "ADULT", 0], [child, "CHILD", 1]] as const)
      await insertRow(pool, "TripPaxType", { id: pid, tenantId: t, unitId: u, productId: id, code, label: JSON.stringify({ th: code, en: code }), countsCapacity: true, active: true, sortOrder: so, updatedAt: new Date() });
    for (const [pid, amt] of [[adult, ADULT], [child, CHILD]] as const)
      await insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: t, unitId: u, productId: id, optionId: null, paxTypeId: pid, cabinTypeId: null, seasonId: null, departureId: null, currency: cur, amountMinor: amt, weekdayMask: null, priority: 0, updatedAt: new Date() });
    return { id, opt, opt2, adult, child, t, u, sup, cur };
  });
  let dN = 0, hm = 0;
  const mkDep = async (p: Prod): Promise<string> => fixt("รอบนับที่นั่ง", async () => {
    const date = `2027-05-${pad(5 + (dN++ % 24), 2)}`; const startsAt = new Date(new Date(`${date}T01:00:00Z`).getTime() + (hm++ % 300) * MIN); const id = rid("dep");
    await insertRow(pool, "TripDeparture", { id, tenantId: p.t, unitId: p.u, productId: p.id, optionId: p.opt, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 4 * HOUR), status: "OPEN", capacity: 20, sold: 0, held: 0, reserved: 0, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    return id;
  });
  const rawCost = async (p: Prod, o: Rec = {}, c: pg.Pool | pg.ClientBase = pool): Promise<string> => insertRow(c, "TripSupplierCost", { id: rid("sc"), tenantId: p.t, unitId: p.u, supplierId: p.sup, productId: p.id, optionId: null, paxTypeId: null, mode: "NET", valueMinor: 1000, valueBp: null, currency: p.cur, travelFrom: null, travelTo: null, updatedAt: new Date(), ...o });
  type DbCost = { id: string; supplierId: string; optionId: string | null; paxTypeId: string | null; mode: string; valueMinor: number | null; valueBp: number | null; currency: string; travelFrom: string | null; travelTo: string | null; tenantId: string; unitId: string };
  const dbCosts = async (p: Prod) => q<DbCost>(`SELECT id, "tenantId", "unitId", "supplierId", "optionId", "paxTypeId", mode, "valueMinor", "valueBp", currency, "travelFrom", "travelTo" FROM "TripSupplierCost" WHERE "productId" = $1 ORDER BY "paxTypeId" NULLS FIRST, "optionId" NULLS FIRST, "travelFrom" NULLS FIRST, id`, [p.id]);
  const auditsOf = async (targetId: string) => q<Rec>(`SELECT action, "targetType", "tenantId", "unitId", before, after FROM "AuditLog" WHERE "targetId" = $1 ORDER BY "createdAt", id`, [targetId]);
  const costAudits = async (p: Prod) => (await auditsOf(p.id)).filter((a) => /^trips\.supplier\.cost/.test(String(a.action)));

  // ── บริการ ──
  const getC = (p: Prod, ctx: Ctx = OA(), unitId = p.u) => sp("getSupplierCosts", ctx, { unitId, productId: p.id });
  const setC = (p: Prod, rows: unknown[], key: string, ctx: Ctx = OA(), unitId = p.u) => sp("setSupplierCosts", ctx, { unitId, productId: p.id, expectedKey: key, rows });
  const keyOf = async (p: Prod) => { const r = okR(await getC(p), "getSupplierCosts"); ok(typeof r.key === "string", `key ไม่ใช่สตริง ${fmt(r.key)}`); return String(r.key); };
  const setOk = async (p: Prod, rows: unknown[], ctx: Ctx = OA()) => okR(await setC(p, rows, await keyOf(p), ctx), "setSupplierCosts");
  const iNET = (v: unknown, o: Rec = {}): Rec => ({ mode: "NET", valueMinor: v, ...o });
  const iPCT = (bp: unknown, o: Rec = {}): Rec => ({ mode: "PCT_OF_RETAIL", pctToShopBp: bp, ...o });
  const dbSnap = async (p: Prod) => (await dbCosts(p)).map((r) => [r.id, r.mode, r.valueMinor, r.valueBp, r.paxTypeId, r.optionId, r.travelFrom, r.travelTo]);

  // ═══════════════ PC ═══════════════
  section("PC", "ตัวควบคุม (เขียวตั้งแต่รอบ 0)");
  await st("PC-1", "ฐาน · seed · ตาราง TripSupplierCost (A1.1) ครบคอลัมน์ · โมดูล trips/supplier/report-core/db/settings โหลดได้", async () => {
    eq(await n1(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug = 'andaman-dive'`), 1, "seed");
    const cs = (await cols("TripSupplierCost")).map((c) => c.column_name).sort();
    eq(cs, ["createdAt", "currency", "id", "mode", "optionId", "paxTypeId", "productId", "supplierId", "tenantId", "travelFrom", "travelTo", "unitId", "updatedAt", "valueBp", "valueMinor"].sort(), "คอลัมน์");
    ok(TR && SUP && RCI.mod && DBI.mod && SETI.mod, `${TRI.err} ${SUPI.err} ${RCI.err} ${DBI.err} ${SETI.err}`);
    needSetup();
  });
  await st("PC-2", "ดัชนี TripSupplierCost_dims_key (supplierId, productId, optionId, paxTypeId, travelFrom) NULLS NOT DISTINCT: แถวมิติ NULL ซ้ำ ⇒ 23505 · ต่าง travelFrom ⇒ ได้", async () => {
    needSetup(); const ix = (await ixOf("TripSupplierCost")).find((i) => i.name === "TripSupplierCost_dims_key");
    ok(ix && ix.uniq && ix.nnd, `ดัชนี ${fmt(ix)}`); eq(ix?.cols, ["supplierId", "productId", "optionId", "paxTypeId", "travelFrom"], "คอลัมน์ดัชนี");
    const p = await mkProd(); await rawCost(p);
    let code = ""; try { await rawCost(p, { valueMinor: 2000 }); } catch (e) { code = pgCode(e); } eq(code, "23505", "ซ้ำ NULL");
    await rawCost(p, { travelFrom: "2027-05-01", travelTo: "2027-05-31" }); eq((await dbCosts(p)).length, 2, "แถว");
  });
  await st("PC-3", "CHECK เดิมของ TripSupplierCost: mode · valueMinor ≥ 0 · valueBp 0–10000 · NET ต้องมี valueMinor · PCT ต้องมี valueBp · travelTo ≥ travelFrom ⇒ 23514", async () => {
    needSetup(); const p = await mkProd();
    const bad: Rec[] = [{ mode: "X" }, { valueMinor: -1 }, { mode: "PCT_OF_RETAIL", valueMinor: null, valueBp: 10_001 }, { mode: "PCT_OF_RETAIL", valueMinor: null, valueBp: -1 }, { valueMinor: null }, { mode: "PCT_OF_RETAIL", valueMinor: null, valueBp: null }, { travelFrom: "2027-05-10", travelTo: "2027-05-09" }];
    const got: string[] = []; for (const o of bad) { let c = "OK"; try { await rawCost(p, o); } catch (e) { c = pgCode(e); } got.push(c); }
    eq(got, bad.map(() => "23514"), "CHECK"); eq((await dbCosts(p)).length, 0, "ไม่มีแถว");
  });
  await st("PC-4", "golden รายงานรอบ (a2 ยังไม่ต่อ): สินค้า SUPPLIER ที่มีแถว TripSupplierCost ⇒ departureMoneySummary ยังเตือน SUPPLIER_COSTS_NOT_INCLUDED · costSatang 0 · noCosts true (ต้นทุนผู้ให้บริการไม่ถูกรวม)", async () => {
    needSetup(); const p = await mkProd(); await rawCost(p, { valueMinor: S_NET }); const d = await mkDep(p);
    const v = R(okR(await tr("departureMoneySummary", OA(), { unitId: uA, departureId: d }, { now: NOW }), "departureMoneySummary").value);
    ok(asArr(v.warnings).some((w) => w.code === "SUPPLIER_COSTS_NOT_INCLUDED"), `warnings ${fmt(v.warnings)}`);
    eq([v.costSatang, v.noCosts], [0, true], "ต้นทุนรอบ"); eq(leaks(v), [], "ตัวเลขต้นทุนผู้ให้บริการในสรุปเงิน");
  });
  await st("PC-5", "ด่านกันขายของ a1 คงเดิม: placeHold สินค้า SUPPLIER (มีต้นทุนแล้ว) ⇒ SLOT_CLOSED ไม่มี hold · publishProduct ⇒ BAD_STATE · สินค้า OWN placeHold ได้ (ตัวควบคุม)", async () => {
    needSetup(); const p = await mkProd(); await rawCost(p); const d = await mkDep(p);
    const SC = { tenantId: tA, unitId: uA, channel: "COUNTER", actor: { kind: "STAFF", userId: U.oa }, now: NOW, locale: "th" };
    failR(await tr("placeHold", SC, { departureId: d, qty: 2, idempotencyKey: `ph${hex(6)}` }), "SLOT_CLOSED", "placeHold SUPPLIER");
    eq(await n1(`SELECT count(*)::int AS n FROM "TripHold" WHERE "departureId" = $1`, [d]), 0, "hold");
    failR(await tr("publishProduct", OA(), { unitId: uA, productId: p.id }), "BAD_STATE", "publish");
    const o = await mkProd({ source: "OWN" }); const d2 = await mkDep(o); okR(await tr("placeHold", SC, { departureId: d2, qty: 2, idempotencyKey: `ph${hex(6)}` }), "placeHold OWN");
  });
  const A_ = (role: string, unitAccess: string[], keys: string[]) => ({ role, unitAccess, permissions: Object.fromEntries(keys.map((k) => [k, true])) });
  const ACC_TABLE: [ReturnType<typeof A_> | null, { view: boolean; edit: boolean }][] = [
    [null, { view: false, edit: false }], [A_("OWNER", [], []), { view: true, edit: true }], [A_("MANAGER", ["u1"], []), { view: true, edit: true }], [A_("MANAGER", ["u2"], []), { view: false, edit: false }],
    [A_("MANAGER", ["*"], []), { view: true, edit: true }], [A_("STAFF", ["u1"], ["trips.*"]), { view: false, edit: false }], [A_("STAFF", ["u1"], ["trips.cost.view"]), { view: true, edit: false }],
    [A_("STAFF", ["u1"], ["trips.cost.edit"]), { view: true, edit: true }], [A_("STAFF", ["u2"], ["trips.cost.edit"]), { view: false, edit: false }], [A_("STAFF", ["*"], ["trips.cost.view"]), { view: true, edit: false }],
    [A_("STAFF", ["u1"], ["trips.supplier.edit", "trips.product.edit"]), { view: false, edit: false }], [A_("STAFF", ["u1"], ["cost.view"]), { view: false, edit: false }],
  ];
  await st("PC-6", "ตัวอ้างอิง costAccessOf (trips/report-core · N9 แคบ) ให้ผลตามตาราง 12 แถว (ฐานของ S-1)", () => {
    const f = RCI.mod?.costAccessOf; ok(typeof f === "function", "ไม่มี costAccessOf");
    eq(ACC_TABLE.map(([m]) => (f as AnyFn)(m, "u1")), ACC_TABLE.map(([, e]) => e), "ตาราง");
  });
  await st("PC-7", "a1 คงเดิม: setProductSupplier(OWN) ขณะมีแถวต้นทุน ⇒ SUPPLIER_HAS_COSTS · ข้อความไม่มีตัวเลขต้นทุน · ไม่เขียน", async () => {
    needSetup(); const p = await mkProd(); await rawCost(p, { valueMinor: S_NET });
    const r = failR(await tr("setProductSupplier", cx("supedit"), { unitId: uA, productId: p.id, sourceKind: "OWN", supplierId: null }), "SUPPLIER_HAS_COSTS", "ปลด"); eq(leaks(r), [], "ข้อความ");
    eq((await q<Rec>(`SELECT "sourceKind" FROM "TripProduct" WHERE id = $1`, [p.id]))[0]?.sourceKind, "SUPPLIER", "สินค้า");
  });
  groupLine("PC");

  // ═══════════════ K ตัวคิด ═══════════════
  section("K", "resolveSupplierCost / supplierRetailBaseOf (บริสุทธิ์ · golden)");
  await stK("K-1", "NET: คืน valueMinor ตรง ๆ ไม่สนราคาปลีก (ปลีก 100,000 / 0 / 1) · ผล {costUnitMinor, rowId, mode:'NET'}", () => {
    const rows = [NET(45_000, { id: "rn" })];
    eq(R(resolve(rows, QY())), { costUnitMinor: 45_000, rowId: "rn", mode: "NET" }, "ผล");
    eq([costOf(rows, QY({ retailUnitMinor: 0 })), costOf(rows, QY({ retailUnitMinor: 1 }))], [45_000, 45_000], "ไม่สนปลีก");
  });
  await stK("K-2", "PCT 'ร้านได้ x%': ร้านได้ 20% บนปลีก 100,000 ⇒ ทุน 80,000 · ร้านได้ 37.21% ⇒ 62,790 · ผล mode PCT_OF_RETAIL", () => {
    eq(R(resolve([PCT(2000, { id: "rp" })], QY())), { costUnitMinor: 80_000, rowId: "rp", mode: "PCT_OF_RETAIL" }, "20%");
    eq(costOf([PCT(S_PCT)], QY()), 62_790, "37.21%");
  });
  await stK("K-3", "ปัดครึ่งขึ้นต่อหน่วยที่ขอบ .5 (ร้านได้ 50%): ปลีก 1→1 · 3→2 · 101→51 · 9,999→5,000 · 10,001→5,001 (ต่อหน่วย · ผู้เรียก × จำนวน: 101×3 คน = 153 ไม่ใช่ 152)", () => {
    const rows = [PCT(5000)];
    eq([1, 3, 101, 9_999, 10_001].map((x) => costOf(rows, QY({ retailUnitMinor: x }))), [1, 2, 51, 5_000, 5_001], "ปัด");
    eq((costOf(rows, QY({ retailUnitMinor: 101 })) ?? 0) * 3, 153, "×3");
  });
  await stK("K-4", "รอบขอบ .5 สองฝั่ง: bp ต้นทุน 3333 (ร้านได้ 66.67%) ปลีก 10,003→3,334 · 3→1 · 1→0 · bp ต้นทุน 1 (ร้านได้ 99.99%) ปลีก 4,999→0 · 5,000→1 · 15,000→2", () => {
    eq([10_003, 3, 1].map((x) => costOf([PCT(6667)], QY({ retailUnitMinor: x }))), [3_334, 1, 0], "3333");
    eq([4_999, 5_000, 15_000].map((x) => costOf([PCT(9999)], QY({ retailUnitMinor: x }))), [0, 1, 2], "1 bp");
  });
  await stK("K-5", "ขอบ %: ร้านได้ 100% ⇒ ทุน 0 · ร้านได้ 0% ⇒ ทุน = ปลีก · ร้านได้ 12.34% ปลีก 99,999 ⇒ 87,659 · ปลีก 0 ⇒ 0", () => {
    eq([costOf([PCT(10_000)], QY()), costOf([PCT(0)], QY()), costOf([PCT(1234)], QY({ retailUnitMinor: 99_999 })), costOf([PCT(2000)], QY({ retailUnitMinor: 0 }))], [0, ADULT, 87_659, 0], "ขอบ");
  });
  await stK("K-6", "ค่าใหญ่ไม่เพี้ยน (BigInt): ปลีก 2,147,483,647 ร้านได้ 50% ⇒ 1,073,741,824 · ปลีก 1,000,000,000 ร้านได้ 0.01% ⇒ 999,900,000 · ปลีก 2,147,483,647 ร้านได้ 33.33% ⇒ 1,431,727,347", () => {
    eq([costOf([PCT(5000)], QY({ retailUnitMinor: 2_147_483_647 })), costOf([PCT(1)], QY({ retailUnitMinor: 1_000_000_000 })), costOf([PCT(3333)], QY({ retailUnitMinor: 2_147_483_647 }))], [1_073_741_824, 999_900_000, 1_431_727_347], "ใหญ่");
  });
  await stK("K-7", "สกุล USD (หน่วยย่อย = เซนต์): แถว/คำถาม USD ปลีก 12,345 ร้านได้ 15% ⇒ 10,493 · NET USD 25,000 ⇒ 25,000", () => {
    eq([costOf([PCT(1500, { currency: "USD" })], QY({ currency: "USD", retailUnitMinor: 12_345 })), costOf([NET(25_000, { currency: "USD" })], QY({ currency: "USD" }))], [10_493, 25_000], "USD");
  });
  await stK("K-8", "หลายประเภทผู้เดินทาง: ADULT NET 500 · CHILD NET 300 ⇒ แยกตามคน · ประเภทอื่นที่ไม่มีแถว ⇒ null", () => {
    const rows = [NET(500, { paxTypeId: "pA" }), NET(300, { paxTypeId: "pC" })];
    eq([costOf(rows, QY()), costOf(rows, QY({ paxTypeId: "pC" })), costOf(rows, QY({ paxTypeId: "pX" }))], [500, 300, null], "คน");
  });
  await stK("K-9", "⚖️ Q11 ลำดับมิติตามราคาปลีก: คน+ตัวเลือก (4) → คน (3) → ตัวเลือก (2) → ทั้งสินค้า (1) · ตัวเลือกอื่น/คนอื่นตกตามลำดับ", () => {
    const g = NET(1), o = NET(2, { optionId: "o1" }), p = NET(3, { paxTypeId: "pA" }), op = NET(4, { optionId: "o1", paxTypeId: "pA" });
    eq([costOf([g, o, p, op], QY()), costOf([g, o, p], QY()), costOf([g, o], QY()), costOf([g], QY())], [4, 3, 2, 1], "ลด");
    eq([costOf([g, o, p, op], QY({ optionId: "o2" })), costOf([g, o, p, op], QY({ paxTypeId: "pB" })), costOf([g, o, p, op], QY({ optionId: "o2", paxTypeId: "pB" })), costOf([g, o, p, op], QY({ optionId: null }))], [3, 2, 1, 3], "ตก");
  });
  await stK("K-10", "ตกชั้น: แถวคน+ตัวเลือก มีช่วง 1–30 มิ.ย. (4) + แถวคนไม่มีช่วง (3) ⇒ 10 พ.ค. ได้ 3 · 15 มิ.ย. ได้ 4 · ถ้าไม่มีแถวคน ⇒ 10 พ.ค. ตกไปทั้งสินค้า (1)", () => {
    const op = NET(4, { optionId: "o1", paxTypeId: "pA", travelFrom: "2027-06-01", travelTo: "2027-06-30" }), p = NET(3, { paxTypeId: "pA" }), g = NET(1);
    eq([costOf([op, p], QY()), costOf([op, p], QY({ travelDate: "2027-06-15" })), costOf([op, g], QY()), costOf([op], QY())], [3, 4, 1, null], "ตก");
  });
  await stK("K-11", "ไม่มีแถวที่ใช้ได้ ⇒ null (ไม่ใช่ 0/undefined): ชุดว่าง · มีแต่ตัวเลือกอื่น · มีแต่ช่วงที่ไม่ครอบ", () => {
    const r = [resolve([], QY()), resolve([NET(5, { optionId: "o2" })], QY()), resolve([NET(5, { travelFrom: "2027-06-01", travelTo: "2027-06-02" })], QY())];
    ok(r.every((x) => x === null), `ได้ ${fmt(r)}`);
  });
  await stK("K-12", "ขอบช่วงรวมทั้งสองข้าง: 1–31 พ.ค. ⇒ 1 พ.ค. ✓ 31 พ.ค. ✓ 30 เม.ย. ✗ 1 มิ.ย. ✗ · แถววันเดียว (from = to) ตรงวันนั้นเท่านั้น", () => {
    const rows = [NET(7, { travelFrom: "2027-05-01", travelTo: "2027-05-31" })];
    eq(["2027-05-01", "2027-05-31", "2027-04-30", "2027-06-01"].map((d) => costOf(rows, QY({ travelDate: d }))), [7, 7, null, null], "ขอบ");
    const one = [NET(8, { travelFrom: "2027-05-10", travelTo: "2027-05-10" })];
    eq(["2027-05-09", "2027-05-10", "2027-05-11"].map((d) => costOf(one, QY({ travelDate: d }))), [null, 8, null], "วันเดียว");
  });
  await stK("K-13", "⚖️ Q12 แถวมีช่วงชนะแถวไม่มีช่วงในมิติเดียว: ปกติ 1 + พ.ค. 2 ⇒ 10 พ.ค. = 2 · 10 มิ.ย. = 1 · ช่วงเปิดท้าย (from 20 พ.ค.) 3 ⇒ 2030-01-01 = 3 · 19 พ.ค. = 1", () => {
    const open = NET(1), may = NET(2, { travelFrom: "2027-05-01", travelTo: "2027-05-31" });
    eq([costOf([open, may], QY()), costOf([may, open], QY({ travelDate: "2027-06-10" }))], [2, 1], "ช่วงปิด");
    const tail = NET(3, { travelFrom: "2027-05-20", travelTo: null });
    eq([costOf([open, tail], QY({ travelDate: "2030-01-01" })), costOf([open, tail], QY({ travelDate: "2027-05-19" }))], [3, 1], "ช่วงเปิดท้าย");
  });
  await stK("K-14", "กรองสกุล: แถว USD กับคำถาม THB ⇒ ข้าม (null) · THB ปกติ + USD มีช่วงในมิติเดียว ⇒ THB ได้ค่า THB", () => {
    eq([costOf([NET(5, { currency: "USD" })], QY()), costOf([NET(9), NET(5, { currency: "USD", travelFrom: "2027-05-01", travelTo: "2027-05-31" })], QY())], [null, 9], "สกุล");
  });
  await stK("K-15", "ผลไม่ขึ้นกับลำดับแถว + ตัดสินแน่นอนเมื่อฐานมีช่วงซ้อน: travelFrom ใหม่สุดชนะ · travelFrom เท่ากัน ⇒ id น้อยสุด (สลับ 6 แบบ ผลเดียว)", () => {
    const a = NET(1, { id: "zb", travelFrom: "2027-05-01", travelTo: "2027-05-31" }), b = NET(2, { id: "za", travelFrom: "2027-05-10", travelTo: "2027-05-20" }), c = NET(3, { id: "zc", travelFrom: "2027-05-10", travelTo: "2027-05-25" });
    const perms = [[a, b, c], [a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]];
    eq(perms.map((rs) => rowIdOf(rs, QY({ travelDate: "2027-05-15" }))), perms.map(() => "za"), "ซ้อน");
    eq(perms.map((rs) => rowIdOf(rs, QY({ travelDate: "2027-05-05" }))), perms.map(() => "zb"), "ครอบตัวเดียว");
  });
  await stK("K-16", "บริสุทธิ์: ผลซิงก์ไม่ใช่ thenable · อินพุต freeze ลึกไม่ throw ไม่ถูกแก้ · เรียกซ้ำผลเท่าเดิม", () => {
    const rows = [NET(500, { paxTypeId: "pA" }), PCT(2000)].map((r) => Object.freeze({ ...r })); Object.freeze(rows); const qy = Object.freeze(QY()); const before = JSON.stringify([rows, qy]);
    const r1 = resolve(rows, qy); ok(!(r1 && typeof (r1 as Rec).then === "function"), "ได้ Promise");
    eq(r1, resolve(rows, qy), "ซ้ำ"); eq(JSON.stringify([rows, qy]), before, "อินพุตถูกแก้");
  });
  await stK("K-17", "ปลายเดือน/ปีอธิกสุรทิน: แถว 29 ก.พ. 2028 วันเดียว ⇒ 2028-02-29 ✓ · 2028-03-01 ✗ · ช่วงข้ามปี 2027-12-31..2028-01-01 ครอบทั้งสองวัน", () => {
    const leap = [NET(9, { travelFrom: "2028-02-29", travelTo: "2028-02-29" })], ny = [NET(4, { travelFrom: "2027-12-31", travelTo: "2028-01-01" })];
    eq([costOf(leap, QY({ travelDate: "2028-02-29" })), costOf(leap, QY({ travelDate: "2028-03-01" })), costOf(ny, QY({ travelDate: "2027-12-31" })), costOf(ny, QY({ travelDate: "2028-01-01" })), costOf(ny, QY({ travelDate: "2028-01-02" }))], [9, null, 4, 4, null], "ปลายเดือน");
  });
  await stK("K-18", "วันเดินทาง = วันท้องถิ่นร้าน (YMD) ไม่ขึ้นกับเขตเวลาเครื่อง: TZ เครื่อง UTC / America/Los_Angeles / Pacific/Kiritimati ⇒ ผลเดียวกันที่ขอบ 1 เม.ย.", () => {
    const rows = [NET(11, { travelFrom: "2027-04-01", travelTo: "2027-04-30" })]; const old = process.env.TZ; const out: unknown[] = [];
    try { for (const tz of ["UTC", "America/Los_Angeles", "Pacific/Kiritimati"]) { process.env.TZ = tz; out.push([costOf(rows, QY({ travelDate: "2027-04-01" })), costOf(rows, QY({ travelDate: "2027-03-31" })), costOf(rows, QY({ travelDate: "2027-04-30" })), costOf(rows, QY({ travelDate: "2027-05-01" }))]); } }
    finally { if (old === undefined) delete process.env.TZ; else process.env.TZ = old; }
    eq(out, [[11, null, 11, null], [11, null, 11, null], [11, null, 11, null]], "เขตเวลา");
  });
  await stB("K-19", "⚖️ Q10 supplierRetailBaseOf: รายการสุดท้ายที่ step ∈ RETAIL/SEASON/DEPARTURE · RULE TIER CONTRACT PROMO MANUAL ไม่ลดฐาน · ที่นั่งฟรี (RULE 0) ฐานเต็ม · ไม่มี ⇒ null", () => {
    const cases: [Rec[], number | null][] = [
      [[T("RETAIL", 1000)], 1000], [[T("RETAIL", 1000), T("SEASON", 1200)], 1200], [[T("RETAIL", 1000), T("SEASON", 1200), T("DEPARTURE", 1500), T("RULE", 1350, "EARLY_BIRD"), T("TIER", 1300)], 1500],
      [[T("RETAIL", 1000), T("RULE", 900, "GROUP_TIER"), T("CONTRACT", 800), T("PROMO", 100, "PROMO_CODE"), T("MANUAL", 700, "OVERRIDE")], 1000], [[T("RETAIL", 1000), T("RULE", 0, "FREE_LEADER")], 1000],
      [[T("RETAIL", 700, "CHILD_PCT")], 700], [[], null], [[T("PROMO", 100)], null],
    ];
    eq(cases.map(([t]) => base(t)), cases.map(([, e]) => e), "ฐาน");
  });
  await stKB("K-20", "คุณสมบัติ: ต้นทุน % ไม่เปลี่ยนตามส่วนลดโปร/เอเจนซี่/กฎราคา — trace ต่างกันแค่ RULE/TIER/CONTRACT/PROMO/MANUAL ⇒ resolve(ฐาน) เท่ากันทุกแบบ (ร้านได้ 20% ปลีก 100,000 ⇒ 80,000)", () => {
    const head = [T("RETAIL", ADULT)];
    const tails: Rec[][] = [[], [T("RULE", 90_000, "EARLY_BIRD")], [T("TIER", 85_000)], [T("TIER", 85_000), T("CONTRACT", 70_000)], [T("PROMO", 5_000, "PROMO_CODE")], [T("RULE", 0, "FREE_LEADER")], [T("MANUAL", 50_000, "OVERRIDE")]];
    eq(tails.map((t) => costOf([PCT(2000)], QY({ retailUnitMinor: base([...head, ...t]) }))), tails.map(() => 80_000), "ต้นทุน");
  });
  // ORACLE-EDIT S1.1a2 r1
  await stK("K-21", "m2 ตรึง: แถว PCT (คน) ถูกเลือกแต่ราคาปลีกไม่ใช่จำนวนเต็ม (NaN · 1.5 · null) ⇒ null ไม่ throw ไม่ถอยไปแถว NET ทั้งสินค้า · ตัวควบคุม ปลีก 100,000 ⇒ 80,000", () => {
    const rows = [PCT(2000, { paxTypeId: "pA" }), NET(7)];
    eq([Number.NaN, 1.5, null].map((x) => resolve(rows, QY({ retailUnitMinor: x }))), [null, null, null], "คิดไม่ได้");
    eq(costOf(rows, QY()), 80_000, "ตัวควบคุม"); eq(costOf(rows, QY({ paxTypeId: "pX", retailUnitMinor: Number.NaN })), 7, "คนอื่น ⇒ NET ทั้งสินค้า");
  });
  groupLine("K");

  // ═══════════════ C บริการ ═══════════════
  section("C", "getSupplierCosts / setSupplierCosts (แทนทั้งชุด)");
  await stC("C-1", "get สินค้า SUPPLIER ที่ยังไม่มีต้นทุน: rows [] · key สตริง · currency THB · supplierId · canEdit true (OWNER) · options/paxTypes ของสินค้าครบ", async () => {
    needSetup(); const p = await mkProd(); const r = okR(await getC(p), "get");
    eq([asArr(r.rows).length, typeof r.key, r.currency, r.supplierId, r.canEdit], [0, "string", "THB", p.sup, true], "ผล");
    ok([p.opt, p.opt2].every((id) => asArr(r.options).some((o) => o.id === id)), `options ${fmt(r.options)}`);
    ok([p.adult, p.child].every((id) => asArr(r.paxTypes).some((o) => o.id === id)), `paxTypes ${fmt(r.paxTypes)}`);
  });
  await stC("C-2", "set NET + PCT ⇒ applied · ฐาน: valueBp = 10000 − pctToShopBp · currency สกุลสินค้า · supplierId/tenant/unit ถูก · วัน YMD · DTO คืน pctToShopBp ไม่มี valueBp", async () => {
    needSetup(); const p = await mkProd();
    const r = await setOk(p, [iNET(45_000, { paxTypeId: p.adult, optionId: p.opt }), iPCT(2000, { paxTypeId: p.child, travelFrom: "2027-05-01", travelTo: "2027-05-31" })]); eq(r.applied, true, "applied");
    const db = Object.fromEntries((await dbCosts(p)).map((x) => [String(x.paxTypeId), [x.optionId, x.mode, x.valueMinor, x.valueBp, x.currency, x.supplierId, x.tenantId, x.unitId, x.travelFrom, x.travelTo]]));
    eq([Object.keys(db).length, db[p.adult], db[p.child]], [2, [p.opt, "NET", 45_000, null, "THB", p.sup, tA, uA, null, null], [null, "PCT_OF_RETAIL", null, 8000, "THB", p.sup, tA, uA, "2027-05-01", "2027-05-31"]], "ฐาน");
    const g = okR(await getC(p), "get"); const rows = asArr(g.rows); eq(rows.length, 2, "rows");
    const pct = rows.find((x) => x.mode === "PCT_OF_RETAIL") ?? {}; eq([pct.pctToShopBp, pct.valueMinor ?? null, pct.travelFrom, pct.travelTo], [2000, null, "2027-05-01", "2027-05-31"], "DTO PCT");
    ok(rows.every((x) => !("valueBp" in x)), `DTO มี valueBp ${fmt(rows)}`);
  });
  await stC("C-3", "แทนทั้งชุด: ชุดที่สอง (1 แถว) ⇒ แถวเดิมหายหมด · เหลือเฉพาะชุดใหม่ · key เปลี่ยน · ไม่กระทบแถวของสินค้าอื่น", async () => {
    needSetup(); const p = await mkProd(), other = await mkProd(); await setOk(other, [iNET(5)]);
    await setOk(p, [iNET(1, { paxTypeId: p.adult }), iNET(2, { paxTypeId: p.child })]); const ids0 = (await dbCosts(p)).map((x) => x.id); const k0 = await keyOf(p);
    const r = await setOk(p, [iNET(1000)]); const db = await dbCosts(p);
    eq(db.map((x) => [x.paxTypeId, x.valueMinor]), [[null, 1000]], "ชุดใหม่"); ok(ids0.length === 2, "ชุดแรก");
    ok(r.key !== k0 && (await keyOf(p)) === r.key, "key"); eq((await dbCosts(other)).map((x) => x.valueMinor), [5], "สินค้าอื่น");
  });
  await stC("C-4", "expectedKey เก่า + เนื้อหาใหม่ ⇒ STATE_CONFLICT · ฐานไม่เปลี่ยน", async () => {
    needSetup(); const p = await mkProd(); const k0 = await keyOf(p); await setOk(p, [iNET(1)]); const s0 = await dbSnap(p);
    failR(await setC(p, [iNET(2)], k0), "STATE_CONFLICT", "key เก่า"); eq(await dbSnap(p), s0, "ฐาน");
  });
  await stC("C-5", "ส่งซ้ำเนื้อหาเดิมด้วย key เก่า (ลำดับแถวสลับ) ⇒ ok applied false · ไม่เขียน (id เดิม) · ไม่มี audit เพิ่ม", async () => {
    needSetup(); const p = await mkProd(); const k0 = await keyOf(p); const rows = [iNET(1, { paxTypeId: p.adult }), iPCT(2500, { paxTypeId: p.child })];
    okR(await setC(p, rows, k0), "ครั้งแรก"); const s0 = await dbSnap(p); const a0 = (await costAudits(p)).length;
    const r = okR(await setC(p, [...rows].reverse(), k0), "ส่งซ้ำ"); eq(r.applied, false, "applied"); eq(await dbSnap(p), s0, "ฐาน"); eq((await costAudits(p)).length, a0, "audit");
  });
  await stC("C-6", "ชุดว่าง ⇒ ลบทั้งหมด · get rows []", async () => {
    needSetup(); const p = await mkProd(); await setOk(p, [iNET(1), iNET(2, { paxTypeId: p.adult })]); await setOk(p, []);
    eq((await dbCosts(p)).length, 0, "ฐาน"); eq(asArr(okR(await getC(p), "get").rows).length, 0, "get");
  });
  await stC("C-7", "ตัวเลือก/ประเภทคนที่ไม่ใช่ของสินค้านี้ (สินค้าอื่นร้านเดียวกัน · id ปลอม) ⇒ NOT_FOUND · ไม่เขียน", async () => {
    needSetup(); const p = await mkProd(), o = await mkProd(); await setOk(p, [iNET(1)]); const s0 = await dbSnap(p);
    for (const row of [iNET(2, { optionId: o.opt }), iNET(2, { paxTypeId: o.adult }), iNET(2, { paxTypeId: rid("x") })]) failR(await setC(p, [row], await keyOf(p)), "NOT_FOUND", fmt(row));
    eq(await dbSnap(p), s0, "ฐาน");
  });
  await stC("C-8", "⚖️ Q12 ซ้อนช่วงในมิติเดียว (รวมขอบ) ⇒ COST_OVERLAP row = แถวหลัง · ติดกันได้ · ช่วงเดียวกันต่างคนได้ · ปกติ + มีช่วงได้", async () => {
    needSetup(); const p = await mkProd(); const A = p.adult;
    const r = failR(await setC(p, [iNET(1, { paxTypeId: A, travelFrom: "2027-05-01", travelTo: "2027-05-31" }), iNET(2, { paxTypeId: p.child }), iNET(3, { paxTypeId: A, travelFrom: "2027-05-31", travelTo: "2027-06-10" })], await keyOf(p)), "COST_OVERLAP", "ซ้อนขอบ");
    eq(r.row, 2, "row"); eq((await dbCosts(p)).length, 0, "ไม่เขียน");
    okR(await setC(p, [iNET(1, { paxTypeId: A, travelFrom: "2027-05-01", travelTo: "2027-05-31" }), iNET(3, { paxTypeId: A, travelFrom: "2027-06-01", travelTo: "2027-06-30" }), iNET(4, { paxTypeId: p.child, travelFrom: "2027-05-01", travelTo: "2027-05-31" }), iNET(5, { paxTypeId: A })], await keyOf(p)), "ติดกัน/ต่างคน/ปกติ+ช่วง");
    eq((await dbCosts(p)).length, 4, "4 แถว");
    failR(await setC(p, [iNET(1, { travelFrom: "2027-05-01" }), iNET(2, { travelFrom: "2027-07-01", travelTo: "2027-07-02" })], await keyOf(p)), "COST_OVERLAP", "ช่วงเปิดท้ายครอบช่วงหลัง");
  });
  await stC("C-9", "แถวปกติซ้ำในมิติเดียว / แถวมีช่วงซ้ำเป๊ะ ⇒ COST_OVERLAP (ไม่ใช่ CODE_TAKEN ไม่ throw ไม่ถึง 23505)", async () => {
    needSetup(); const p = await mkProd();
    for (const rows of [[iNET(1), iNET(2)], [iNET(1, { optionId: p.opt, paxTypeId: p.adult }), iPCT(100, { optionId: p.opt, paxTypeId: p.adult })], [iNET(1, { travelFrom: "2027-05-01", travelTo: "2027-05-02" }), iNET(1, { travelFrom: "2027-05-01", travelTo: "2027-05-02" })]]) {
      const r = await setC(p, rows, await keyOf(p)); noThrow(r, "ผล"); failR(r, "COST_OVERLAP", fmt(rows)); eq(r.row, 1, "row");
    }
    eq((await dbCosts(p)).length, 0, "ไม่เขียน");
  });
  await stC("C-10", "วันผิด ⇒ INVALID_INPUT {row}: travelTo < travelFrom · ⚖️ travelTo ไม่มี travelFrom · รูป 2027-5-1 · วันไม่มีจริง 2027-02-30 · Date object", async () => {
    needSetup(); const p = await mkProd();
    for (const o of [{ travelFrom: "2027-05-10", travelTo: "2027-05-09" }, { travelTo: "2027-05-09" }, { travelFrom: "2027-5-1" }, { travelFrom: "2027-02-30" }, { travelFrom: new Date("2027-05-01T00:00:00Z") }]) {
      const r = failR(await setC(p, [iNET(1, { paxTypeId: p.child }), iNET(1, o)], await keyOf(p)), "INVALID_INPUT", fmt(o)); eq(r.row, 1, `row ${fmt(o)}`);
    }
    eq((await dbCosts(p)).length, 0, "ไม่เขียน");
  });
  await stC("C-11", "ค่าผิด ⇒ INVALID_INPUT: NET −1 · NET 1,000,000,001 · NET 1.5 · NET '100' · PCT −1 · PCT 10001 · PCT 12.5 · NET+pctToShopBp · PCT ไม่มีค่า · mode แปลก · คีย์เกิน valueBp · ไม่เขียน", async () => {
    needSetup(); const p = await mkProd(); await setOk(p, [iNET(7)]); const s0 = await dbSnap(p);
    const bad: Rec[] = [iNET(-1), iNET(1_000_000_001), iNET(1.5), iNET("100"), iPCT(-1), iPCT(10_001), iPCT(12.5), iNET(1, { pctToShopBp: 100 }), { mode: "PCT_OF_RETAIL" }, { mode: "MARKUP", valueMinor: 1 }, iNET(1, { valueBp: 5000 })];
    const got: string[] = []; for (const b of bad) { const r = await setC(p, [b], await keyOf(p)); got.push(r.ok === false ? String(r.code) : fmt(r).slice(0, 60)); }
    eq(got, bad.map(() => "INVALID_INPUT"), "รหัส"); eq(await dbSnap(p), s0, "ฐาน");
    okR(await setC(p, [iNET(1_000_000_000)], await keyOf(p)), "NET เพดานพอดี");
  });
  await stC("C-12", "เพดาน 200 แถว: 201 ⇒ COST_ROWS_LIMIT · 200 แถว (ช่วงวันละวัน) ⇒ ได้ 200 แถวในฐาน", async () => {
    needSetup(); const p = await mkProd();
    const day = (i: number) => new Date(Date.UTC(2027, 0, 1) + i * 86_400_000).toISOString().slice(0, 10);
    const rows = (n: number) => Array.from({ length: n }, (_, i) => iNET(i + 1, { paxTypeId: p.adult, travelFrom: day(i), travelTo: day(i) }));
    failR(await setC(p, rows(201), await keyOf(p)), "COST_ROWS_LIMIT", "201"); eq((await dbCosts(p)).length, 0, "ไม่เขียน");
    okR(await setC(p, rows(200), await keyOf(p)), "200"); eq((await dbCosts(p)).length, 200, "200 แถว");
  });
  await stC("C-13", "สกุล: แถวส่ง USD บนสินค้า THB ⇒ CURRENCY_MISMATCH · ส่ง THB ตรง ⇒ ได้ · สินค้า Liveaboard USD แถวไม่ส่งสกุล ⇒ ฐานเก็บ USD (ไม่ใช่ค่าเริ่ม THB)", async () => {
    needSetup(); const p = await mkProd();
    failR(await setC(p, [iNET(1, { currency: "USD" })], await keyOf(p)), "CURRENCY_MISMATCH", "USD บน THB"); okR(await setC(p, [iNET(1, { currency: "THB" })], await keyOf(p)), "THB");
    const u = await mkProd({ usd: true }); await setOk(u, [iNET(25_000), iPCT(1500, { paxTypeId: u.adult })]);
    eq((await dbCosts(u)).map((x) => x.currency), ["USD", "USD"], "สกุลฐาน"); eq(okR(await getC(u), "get").currency, "USD", "get");
    failR(await setC(u, [iNET(1, { currency: "THB" })], await keyOf(u)), "CURRENCY_MISMATCH", "THB บน USD");
  });
  await stC("C-14", "สินค้าของร้านเอง (OWN) ⇒ get และ set BAD_STATE · ไม่มีแถว", async () => {
    needSetup(); const p = await mkProd({ source: "OWN" });
    failR(await getC(p), "BAD_STATE", "get"); failR(await setC(p, [iNET(1)], "x"), "BAD_STATE", "set"); eq((await dbCosts(p)).length, 0, "ฐาน");
  });
  await stC("C-15", "สินค้า SUPPLIER ที่ ARCHIVED ⇒ set BAD_STATE · id สินค้าปลอม ⇒ NOT_FOUND", async () => {
    needSetup(); const p = await mkProd({ status: "ARCHIVED" });
    failR(await setC(p, [iNET(1)], "x"), "BAD_STATE", "archived"); eq((await dbCosts(p)).length, 0, "ฐาน");
    failR(await sp("setSupplierCosts", OA(), { unitId: uA, productId: rid("nope"), expectedKey: "x", rows: [] }), "NOT_FOUND", "ปลอม");
  });
  await stC("C-16", "ผู้ให้บริการถูกเก็บ: ชุดไม่ว่าง ⇒ SUPPLIER_ARCHIVED (แถวเดิมคง) · get ยังได้ · ชุดว่าง ⇒ ได้ · แล้ว setProductSupplier(OWN) ปลดได้ (ไม่ติดทางตัน)", async () => {
    needSetup(); const p = await mkProd(); await setOk(p, [iNET(1)]); await pool.query(`UPDATE "TripSupplier" SET status = 'ARCHIVED' WHERE id = $1`, [p.sup]); const s0 = await dbSnap(p);
    failR(await setC(p, [iNET(2)], await keyOf(p)), "SUPPLIER_ARCHIVED", "ไม่ว่าง"); eq(await dbSnap(p), s0, "ฐาน");
    okR(await setC(p, [], await keyOf(p)), "ชุดว่าง"); eq((await dbCosts(p)).length, 0, "ลบแล้ว");
    okR(await tr("setProductSupplier", OA(), { unitId: uA, productId: p.id, sourceKind: "OWN", supplierId: null }), "ปลด");
  });
  await stC("C-17", "set ไม่แตะตารางอื่น: TripProduct.updatedAt/สถานะ · TripPrice · TripCost ของร้านคงเดิม", async () => {
    needSetup(); const p = await mkProd(); const snap = async () => [await q<Rec>(`SELECT status, "sourceKind", "supplierId", "updatedAt" FROM "TripProduct" WHERE id = $1`, [p.id]), await q<Rec>(`SELECT id, "amountMinor", "updatedAt" FROM "TripPrice" WHERE "productId" = $1 ORDER BY id`, [p.id]), await n1(`SELECT count(*)::int AS n FROM "TripCost" WHERE "tenantId" = $1`, [tA])];
    const s0 = fmt(await snap()); await setOk(p, [iNET(1), iPCT(2000, { paxTypeId: p.adult })]); eq(fmt(await snap()), s0, "ตารางอื่น");
  });
  await stCR("C-18", "round-trip: get().rows ป้อน resolveSupplierCost ได้ตรง ⇒ ADULT NET 45,000 · CHILD ร้านได้ 20% บนปลีก 80,000 ⇒ 64,000 · ตัวเลือกอื่นตกไปแถวคน", async () => {
    needSetup(); const p = await mkProd(); await setOk(p, [iNET(45_000, { paxTypeId: p.adult }), iPCT(2000, { paxTypeId: p.child }), iNET(1, { optionId: p.opt2 })]);
    const rows = asArr(okR(await getC(p), "get").rows); const qx = (o: Rec) => QY({ optionId: p.opt, ...o });
    eq([costOf(rows, qx({ paxTypeId: p.adult })), costOf(rows, qx({ paxTypeId: p.child, retailUnitMinor: CHILD })), costOf(rows, qx({ optionId: p.opt2, paxTypeId: p.adult }))], [45_000, 64_000, 45_000], "round-trip");
  });
  await stC("C-19", "ตัวอย่างของจอ b2 (ราคาปลีกพื้นฐาน): ADULT ร้านได้ 37.21% ⇒ {100,000 · 62,790 · 37,210} · CHILD NET 90,000 บนปลีก 80,000 ⇒ ร้านได้ −10,000 (กำไรติดลบได้) · แถวไม่ระบุคน ⇒ ใช้ปลีก ADULT", async () => {
    needSetup(); const p = await mkProd(); await setOk(p, [iPCT(S_PCT, { paxTypeId: p.adult }), iNET(90_000, { paxTypeId: p.child }), iNET(1000)]);
    const g = okR(await getC(p), "get"); const rows = asArr(g.rows); const ex = asArr(g.examples);
    const exOf = (pax: string | null) => { const id = rows.find((r) => (r.paxTypeId ?? null) === pax)?.id; const e = ex.find((x) => x.rowId === id) ?? {}; return [e.retailUnitMinor, e.costUnitMinor, e.shopGetsUnitMinor]; };
    eq([exOf(p.adult), exOf(p.child), exOf(null)], [[ADULT, 62_790, 37_210], [CHILD, 90_000, -10_000], [ADULT, 1000, 99_000]], "ตัวอย่าง");
  });
  await stC("C-20", "ค่าขอบที่ต้องรับ: NET 0 · ร้านได้ 0% (bp ต้นทุน 10000) · ร้านได้ 100% (bp ต้นทุน 0)", async () => {
    needSetup(); const p = await mkProd(); await setOk(p, [iNET(0), iPCT(0, { paxTypeId: p.adult }), iPCT(10_000, { paxTypeId: p.child })]);
    const byPax = Object.fromEntries((await dbCosts(p)).map((x) => [String(x.paxTypeId), [x.mode, x.valueMinor, x.valueBp]]));
    eq([byPax.null, byPax[p.adult], byPax[p.child]], [["NET", 0, null], ["PCT_OF_RETAIL", null, 10_000], ["PCT_OF_RETAIL", null, 0]], "ค่า");
  });
  // ORACLE-EDIT S1.1a2 r1
  await stC("C-21", "M1: สินค้า LIVEABOARD (ไม่มีราคา) ตั้งต้นทุน NET แล้วเปลี่ยนสกุล ⇒ ตัวอย่างของแถวสกุลเก่า cost/shopGets null · บันทึกเนื้อหาเดิม (ไม่ส่งสกุล) ⇒ applied true ฐานเป็นสกุลใหม่ · ตัวอย่างคิดได้", async () => {
    needSetup(); const p = await mkProd({ usd: true }); await pool.query(`DELETE FROM "TripPrice" WHERE "productId" = $1`, [p.id]);
    await setOk(p, [iNET(500_000)]); eq((await dbCosts(p)).map((x) => x.currency), ["USD"], "ฐานก่อน");
    const up = await tr("updateProduct", OA(), { unitId: uA, productId: p.id, currency: "THB" });
    if (up.ok !== true) await fixt("เปลี่ยนสกุลตรงฐาน", async () => { await pool.query(`UPDATE "TripProduct" SET currency = 'THB' WHERE id = $1`, [p.id]); });
    eq(String((await q<Rec>(`SELECT currency FROM "TripProduct" WHERE id = $1`, [p.id]))[0]?.currency), "THB", "สกุลสินค้า");
    await fixt("ราคาปลีก THB", () => insertRow(pool, "TripPrice", { id: rid("pr"), tenantId: p.t, unitId: p.u, productId: p.id, optionId: null, paxTypeId: p.adult, cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: ADULT, weekdayMask: null, priority: 0, updatedAt: new Date() }));
    const g0 = okR(await getC(p), "get ก่อน"); const e0 = asArr(g0.examples)[0] ?? {};
    eq([e0.retailUnitMinor, e0.costUnitMinor ?? null, e0.shopGetsUnitMinor ?? null], [ADULT, null, null], "ตัวอย่างแถวสกุลเก่า");
    const r = okR(await setC(p, [iNET(500_000)], String(g0.key)), "บันทึกซ้ำ"); eq(r.applied, true, "applied");
    eq((await dbCosts(p)).map((x) => [x.currency, x.valueMinor]), [["THB", 500_000]], "ฐานหลัง");
    const e1 = asArr(okR(await getC(p), "get หลัง").examples)[0] ?? {}; eq([e1.retailUnitMinor, e1.costUnitMinor, e1.shopGetsUnitMinor], [ADULT, 500_000, -400_000], "ตัวอย่างหลัง");
  });
  await stC("C-22", "G6: ผู้ให้บริการถูกเก็บ + ส่งชุดเดิมที่ไม่ว่างซ้ำ ⇒ SUPPLIER_ARCHIVED (ไม่ใช่ ok applied:false) · แถวคง · ไม่มี audit", async () => {
    needSetup(); const p = await mkProd(); await setOk(p, [iNET(11, { paxTypeId: p.adult })]); const s0 = await dbSnap(p); const a0 = (await costAudits(p)).length;
    await pool.query(`UPDATE "TripSupplier" SET status = 'ARCHIVED' WHERE id = $1`, [p.sup]);
    failR(await setC(p, [iNET(11, { paxTypeId: p.adult })], await keyOf(p)), "SUPPLIER_ARCHIVED", "ชุดเดิม"); eq(await dbSnap(p), s0, "ฐาน"); eq((await costAudits(p)).length, a0, "audit");
  });
  await stC("C-23", "G7 กุญแจ: key ที่ set applied:true คืน = key ของ get ถัดไป · applied:false key ไม่เปลี่ยน · เปลี่ยนผู้ให้บริการ (ชุดว่างทั้งคู่) ⇒ key เปลี่ยน · key ของผู้ให้บริการเดิมใช้ไม่ได้กับชุดใหม่", async () => {
    needSetup(); const p = await mkProd(); const k0 = await keyOf(p);
    const r1 = await setOk(p, [iNET(21)]); const k1 = await keyOf(p); eq(r1.key, k1, "set = get"); ok(k1 !== k0, "เปลี่ยน");
    const r2 = await setOk(p, [iNET(21)]); eq([r2.applied, r2.key, await keyOf(p)], [false, k1, k1], "ซ้ำ");
    await setOk(p, []); const kE = await keyOf(p); const s2 = await rawSupplier();
    okR(await tr("setProductSupplier", OA(), { unitId: uA, productId: p.id, sourceKind: "SUPPLIER", supplierId: s2 }), "เปลี่ยนผู้ให้บริการ");
    ok((await keyOf(p)) !== kE, "key หลังเปลี่ยนผู้ให้บริการ"); failR(await setC(p, [iNET(22)], kE), "STATE_CONFLICT", "key เก่า"); eq((await dbCosts(p)).length, 0, "ฐาน");
  });
  groupLine("C");

  // ═══════════════ S สิทธิ์ ═══════════════
  section("S", "สิทธิ์ต้นทุนแคบ");
  await stS("S-1", "supplierCostAccessOf ให้ผลเท่า costAccessOf ทุกแถวของตาราง 12 แถว (trips.* ไม่นับ · MANAGER/คีย์ต้องเข้าหน่วยได้)", () => {
    const f = SUP?.supplierCostAccessOf as AnyFn; eq(ACC_TABLE.map(([m]) => f(m, "u1")), ACC_TABLE.map(([, e]) => e), "ตาราง");
  });
  await stC("S-2", "STAFF trips.* (ไม่ติ๊กต้นทุน) ⇒ get FORBIDDEN · set FORBIDDEN (ไม่เขียน) · ข้อความไม่มีตัวเลข", async () => {
    needSetup(); const p = await mkProd(); await setOk(p, [iNET(S_NET)]); const s0 = await dbSnap(p);
    const g = failR(await getC(p, cx("wild")), "FORBIDDEN", "get"); const s = failR(await setC(p, [iNET(1)], "x", cx("wild")), "FORBIDDEN", "set");
    ok(!/\d/.test(String(g.message)) && !/\d/.test(String(s.message)), `ข้อความ ${g.message} / ${s.message}`); eq(await dbSnap(p), s0, "ฐาน");
  });
  await stC("S-3", "STAFF trips.cost.view ⇒ get ได้ canEdit false · set FORBIDDEN", async () => {
    needSetup(); const p = await mkProd(); await setOk(p, [iNET(1)]);
    eq(okR(await getC(p, cx("cview")), "get").canEdit, false, "canEdit"); failR(await setC(p, [iNET(2)], await keyOf(p), cx("cview")), "FORBIDDEN", "set");
  });
  await stC("S-4", "STAFF trips.cost.edit ⇒ get canEdit true · set ได้", async () => {
    needSetup(); const p = await mkProd(); eq(okR(await getC(p, cx("cedit")), "get").canEdit, true, "canEdit");
    okR(await setC(p, [iNET(3)], await keyOf(p), cx("cedit")), "set"); eq((await dbCosts(p)).map((x) => x.valueMinor), [3], "ฐาน");
  });
  await stC("S-5", "MANAGER หน่วยนั้น ⇒ get/set ได้ · MANAGER หน่วยอื่น (uA2) ⇒ NOT_FOUND ทั้งส่ง unitId uA และ uA2", async () => {
    needSetup(); const p = await mkProd(); okR(await setC(p, [iNET(4)], await keyOf(p), cx("mgr")), "mgr set");
    for (const u of [uA, uA2]) { failR(await getC(p, cx("mgr2"), u), "NOT_FOUND", `mgr2 get ${u === uA ? "uA" : "uA2"}`); failR(await setC(p, [], "x", cx("mgr2"), u), "NOT_FOUND", "mgr2 set"); }
    eq((await dbCosts(p)).map((x) => x.valueMinor), [4], "ฐาน");
  });
  await stC("S-6", "สิทธิ์ทะเบียน/สินค้าเต็มแต่ไม่มีต้นทุน (trips.supplier.edit + trips.product.edit) · STAFF ไม่มีสิทธิ์ ⇒ get/set FORBIDDEN", async () => {
    needSetup(); const p = await mkProd();
    for (const who of ["supedit", "none"]) { failR(await getC(p, cx(who)), "FORBIDDEN", `${who} get`); failR(await setC(p, [iNET(1)], "x", cx(who)), "FORBIDDEN", `${who} set`); }
  });
  await st("S-7", "ตัวอ่านเดิมไม่มีตัวเลขต้นทุน (สแกนลึก · แถวเฝ้าตรงฐาน): getProduct · listProducts · getSupplier · listSuppliers · departureMoneySummary ของ STAFF trips.* และ OWNER", async () => {
    needSetup(); const p = await mkProd(); await rawCost(p, { valueMinor: S_NET }); await rawCost(p, { mode: "PCT_OF_RETAIL", valueMinor: null, valueBp: 6279, paxTypeId: p.adult }); const d = await mkDep(p);
    const bad: string[] = [];
    for (const who of ["wild", "oa"]) {
      const c = cx(who);
      const rs: [string, Rec][] = [["getProduct", await tr("getProduct", c, { unitId: uA, productId: p.id })], ["listProducts", await tr("listProducts", c, { unitId: uA })], ["getSupplier", await call(SUP?.getSupplier, "getSupplier", c, { unitId: uA, supplierId: p.sup })],
        ["listSuppliers", await call(SUP?.listSuppliers, "listSuppliers", c, { unitId: uA })], ["departureMoneySummary", await tr("departureMoneySummary", c, { unitId: uA, departureId: d }, { now: NOW })]];
      for (const [n, r] of rs) { if (r.ok !== true) bad.push(`${who}.${n} ไม่ ok ${fmt(r).slice(0, 80)}`); for (const l of leaks(r)) bad.push(`${who}.${n} ${l}`); }
    }
    eq(bad, [], "รั่ว");
  });
  await stC("S-8", "คำตอบ FORBIDDEN ของ get/set (STAFF trips.* · cost.view สำหรับ set) ไม่สะท้อนตัวเลขที่ส่งมา/ที่เก็บ (สแกนลึก)", async () => {
    needSetup(); const p = await mkProd(); await setOk(p, [iNET(S_NET), iPCT(S_PCT, { paxTypeId: p.adult })]);
    const rs = [await getC(p, cx("wild")), await setC(p, [iNET(S_NET, { paxTypeId: p.child })], "x", cx("wild")), await setC(p, [iPCT(S_PCT, { paxTypeId: p.child })], await keyOf(p), cx("cview"))];
    for (const r of rs) failR(r, "FORBIDDEN", "ผล"); eq(rs.flatMap((r) => leaks(r)), [], "รั่ว");
  });
  await stC("S-9", "ด่านสิทธิ์มาก่อนตรวจแถว: ไม่มีสิทธิ์ + แถวผิด (NET −1 · ซ้อน · สกุลผิด · >200) ⇒ FORBIDDEN ไม่ใช่ INVALID_INPUT/COST_OVERLAP/CURRENCY_MISMATCH/COST_ROWS_LIMIT", async () => {
    needSetup(); const p = await mkProd();
    const bads: unknown[][] = [[iNET(-1)], [iNET(1), iNET(2)], [iNET(1, { currency: "USD" })], Array.from({ length: 201 }, (_, i) => iNET(i))];
    for (const who of ["wild", "cview"]) for (const b of bads) failR(await setC(p, b, "x", cx(who)), "FORBIDDEN", `${who} ${fmt(b).slice(0, 40)}`);
  });
  await stC("S-10", "ข้อผิดสำหรับผู้มีสิทธิ์แก้ (COST_OVERLAP · INVALID_INPUT · CURRENCY_MISMATCH) ไม่สะท้อนตัวเลขเงินที่ส่งมา", async () => {
    needSetup(); const p = await mkProd();
    const rs = [await setC(p, [iNET(S_NET), iNET(S_NET)], await keyOf(p)), await setC(p, [iPCT(S_PCT), iNET(-S_NET)], await keyOf(p)), await setC(p, [iNET(S_NET, { currency: "USD" })], await keyOf(p))];
    eq(rs.map((r) => String(r.code)), ["COST_OVERLAP", "INVALID_INPUT", "CURRENCY_MISMATCH"], "รหัส"); eq(rs.flatMap((r) => leaks(r)), [], "รั่ว");
  });
  // ORACLE-EDIT S1.1a2 r1
  await stC("S-11", "G5 ด่านจริง: STAFF trips.cost.edit ที่ unitAccess ไม่รวมหน่วย ⇒ NOT_FOUND · สมาชิกยังไม่ตอบรับ (acceptedAt null · OWNER) ⇒ NOT_FOUND · ไม่เขียน", async () => {
    needSetup(); const p = await mkProd(); await setOk(p, [iNET(31)]); const s0 = await dbSnap(p);
    await fixt("ผู้ใช้ G5", async () => { await mkUser("ceditu2", tA, "STAFF", [uA2], { "trips.cost.edit": true }); await mkUser("pend", tA, "OWNER", ["*"], {}); await pool.query(`UPDATE "Membership" SET "acceptedAt" = NULL WHERE "userId" = $1 AND "tenantId" = $2`, [U.pend, tA]); });
    for (const who of ["ceditu2", "pend"]) { failR(await getC(p, cx(who)), "NOT_FOUND", `${who} get`); failR(await setC(p, [iNET(1)], await keyOf(p), cx(who)), "NOT_FOUND", `${who} set`); }
    eq(await dbSnap(p), s0, "ฐาน");
  });
  groupLine("S");

  // ═══════════════ T แยกร้าน/หน่วย ═══════════════
  section("T", "แยกร้าน · แยกหน่วย");
  await stC("T-1", "OWNER ร้าน B: get/set สินค้าร้าน A (unitId uB และ uA) ⇒ NOT_FOUND · แถวร้าน A คงเดิม", async () => {
    needSetup(); const p = await mkProd(); await setOk(p, [iNET(1)]); const s0 = await dbSnap(p);
    for (const u of [uB, uA]) { failR(await getC(p, cx("ob"), u), "NOT_FOUND", "get"); failR(await setC(p, [], "x", cx("ob"), u), "NOT_FOUND", "set"); }
    eq(await dbSnap(p), s0, "ฐาน");
  });
  await stC("T-2", "OWNER ร้าน A ส่ง unitId uA2 กับสินค้าของ uA ⇒ NOT_FOUND ทั้ง get/set (กรอง unitId)", async () => {
    needSetup(); const p = await mkProd(); await setOk(p, [iNET(1)]); const s0 = await dbSnap(p);
    failR(await getC(p, OA(), uA2), "NOT_FOUND", "get"); failR(await setC(p, [], await keyOf(p), OA(), uA2), "NOT_FOUND", "set"); eq(await dbSnap(p), s0, "ฐาน");
  });
  await stC("T-3", "ตัวเลือก/ประเภทคนของสินค้าร้าน B ในชุดของร้าน A ⇒ NOT_FOUND", async () => {
    needSetup(); const p = await mkProd(); const b = await mkProd({ t: tB, u: uB });
    for (const row of [iNET(1, { optionId: b.opt }), iNET(1, { paxTypeId: b.adult })]) failR(await setC(p, [row], await keyOf(p)), "NOT_FOUND", fmt(row));
    eq((await dbCosts(p)).length, 0, "ฐาน");
  });
  await stC("T-4", "get คืนเฉพาะแถวของสินค้านี้ (สินค้าอื่นในหน่วยเดียวกัน · ร้าน B) · แถวร้าน B ไม่ถูกลบตอนแทนชุดของ A", async () => {
    needSetup(); const p = await mkProd(), o = await mkProd(), b = await mkProd({ t: tB, u: uB }); await rawCost(o, { valueMinor: 77 }); await rawCost(b, { valueMinor: 88 });
    await setOk(p, [iNET(1)]); eq(asArr(okR(await getC(p), "get").rows).map((r) => r.valueMinor), [1], "rows");
    eq([(await dbCosts(o)).length, (await dbCosts(b)).length], [1, 1], "ของคนอื่น");
  });
  groupLine("T");

  // ═══════════════ A audit ═══════════════
  section("A", "audit");
  await stC("A-1", "แทนชุดที่เปลี่ยนจริง ⇒ audit 1 แถว action trips.supplier.costs.set · targetType TripProduct · tenant/unit ถูก · before/after ไม่มีตัวเลขต้นทุน (สแกนลึก)", async () => {
    needSetup(); const p = await mkProd(); await setOk(p, [iNET(S_NET)]); await setOk(p, [iPCT(S_PCT, { paxTypeId: p.adult }), iNET(S_NET, { paxTypeId: p.child })]);
    const as = await costAudits(p); eq(as.map((a) => [a.action, a.targetType, a.tenantId, a.unitId]), [["trips.supplier.costs.set", "TripProduct", tA, uA], ["trips.supplier.costs.set", "TripProduct", tA, uA]], "audit");
    eq(as.flatMap((a) => leaks([a.before, a.after])), [], "ตัวเลขใน audit");
  });
  await stC("A-2", "ไม่มี audit เมื่อ: STATE_CONFLICT · INVALID_INPUT · FORBIDDEN · SUPPLIER_ARCHIVED · ส่งซ้ำเนื้อหาเดิม", async () => {
    needSetup(); const p = await mkProd(); const k0 = await keyOf(p); await setOk(p, [iNET(1)]); const a0 = (await costAudits(p)).length;
    await setC(p, [iNET(2)], k0); await setC(p, [iNET(-1)], await keyOf(p)); await setC(p, [iNET(2)], await keyOf(p), cx("wild")); okR(await setC(p, [iNET(1)], await keyOf(p)), "ซ้ำ");
    await pool.query(`UPDATE "TripSupplier" SET status = 'ARCHIVED' WHERE id = $1`, [p.sup]); await setC(p, [iNET(9)], await keyOf(p));
    eq((await costAudits(p)).length, a0, "audit");
  });
  groupLine("A");

  // ═══════════════ X ยิงพร้อมกัน ═══════════════
  section("X", "ยิงพร้อมกัน (สองการเชื่อมต่อจริง)");
  await stC("X-1", "ตัวขวางถือสินค้า FOR UPDATE · set สองชุดด้วย key เดียวกันรอจริง ⇒ ok 1 + STATE_CONFLICT 1 · ฐาน = ชุดของผู้ชนะทั้งชุด · audit 1", async () => {
    needSetup(); const p = await mkProd(); const k0 = await keyOf(p); const sets = [[iNET(1001), iNET(1002, { paxTypeId: p.adult })], [iNET(2001), iNET(2002, { paxTypeId: p.child })]];
    const b = await blocker([[`SELECT id FROM "TripProduct" WHERE id = $1 FOR UPDATE`, [p.id]]]); let rs: Rec[] = [];
    try { const ps = sets.map((s) => setC(p, s, k0)); await mustWait(b, 2); await release(b); rs = await withTimeout(Promise.all(ps), 30_000, "สองชุด"); } finally { await release(b); }
    rs.forEach((r) => noThrow(r, "ผล")); eq(rs.map((r) => (r.ok === true ? "OK" : String(r.code))).sort(), ["OK", "STATE_CONFLICT"], "ผล");
    const w = rs.findIndex((r) => r.ok === true); eq((await dbCosts(p)).map((x) => x.valueMinor).sort(), [w === 0 ? 1001 : 2001, w === 0 ? 1002 : 2002], "ทั้งชุด"); eq((await costAudits(p)).length, 1, "audit");
  });
  await stC("X-2", "set (ชุดไม่ว่าง) ∥ setProductSupplier(OWN) บนสินค้าเดียว (ตัวขวางถือสินค้า) ⇒ ไม่มีสถานะ 'OWN แต่มีแถวต้นทุน' · ผลสอดคล้อง · ไม่มี 40P01", async () => {
    needSetup(); const p = await mkProd(); const k0 = await keyOf(p);
    const b = await blocker([[`SELECT id FROM "TripProduct" WHERE id = $1 FOR UPDATE`, [p.id]]]); let rs: Rec[] = [];
    try { const ps = [setC(p, [iNET(5)], k0), tr("setProductSupplier", OA(), { unitId: uA, productId: p.id, sourceKind: "OWN", supplierId: null })]; await mustWait(b, 2); await release(b); rs = await withTimeout(Promise.all(ps), 30_000, "คู่"); } finally { await release(b); }
    rs.forEach((r) => noThrow(r, "ผล")); const kind = String((await q<Rec>(`SELECT "sourceKind" FROM "TripProduct" WHERE id = $1`, [p.id]))[0]?.sourceKind); const n = (await dbCosts(p)).length;
    ok(!(kind === "OWN" && n > 0), `OWN + แถว ${n}`);
    const pair = [rs[0].ok === true ? "OK" : String(rs[0].code), rs[1].ok === true ? "OK" : String(rs[1].code)];
    ok((pair[0] === "OK" && pair[1] === "SUPPLIER_HAS_COSTS" && kind === "SUPPLIER" && n === 1) || (pair[0] === "BAD_STATE" && pair[1] === "OK" && kind === "OWN" && n === 0), `ผลคู่ ${fmt(pair)} kind ${kind} n ${n}`);
  });
  await stC("X-3", "เก็บผู้ให้บริการค้างใน tx (FOR UPDATE + ARCHIVED ยังไม่ commit) ∥ set ชุดไม่ว่าง ⇒ set รอจริง (FOR SHARE) · commit แล้วได้ SUPPLIER_ARCHIVED · ไม่มีแถว", async () => {
    needSetup(); const p = await mkProd(); const k0 = await keyOf(p);
    const b = await blocker([[`SELECT id FROM "TripSupplier" WHERE id = $1 FOR UPDATE`, [p.sup]], [`UPDATE "TripSupplier" SET status = 'ARCHIVED' WHERE id = $1`, [p.sup]]]); let r: Rec = {};
    try { const pr = setC(p, [iNET(5)], k0); await mustWait(b, 1); await release(b); r = await withTimeout(pr, 30_000, "set"); } finally { await release(b); }
    failR(r, "SUPPLIER_ARCHIVED", "หลัง commit"); eq((await dbCosts(p)).length, 0, "ไม่มีแถว");
  });
  await stC("X-4", "อะตอม: ตัวขวางใส่แถวมิติชน (ยังไม่ commit) · set ชุดใหม่ต้องรอ → ตัวขวาง commit ⇒ set ล้มแบบไม่ throw · แถวเดิมครบ (ไม่ถูกลบครึ่งชุด) · ไม่มีแถวของชุดใหม่ · ไม่มี audit", async () => {
    needSetup(); const p = await mkProd(); await setOk(p, [iNET(111, { paxTypeId: p.adult }), iNET(112, { paxTypeId: p.child })]); const old = await dbSnap(p); const a0 = (await costAudits(p)).length; const k = await keyOf(p);
    const c = await newClient(); await c.query("BEGIN"); const bid = await rawCost(p, { valueMinor: 333 }, c); let r: Rec = {};
    try { const pr = setC(p, [iNET(222), iNET(223, { paxTypeId: p.adult })], k); await mustWait(c, 1); await release(c); r = await withTimeout(pr, 30_000, "set"); } finally { await release(c); }
    noThrow(r, "ผล"); ok(r.ok === false, `ต้องล้ม ได้ ${fmt(r)}`);
    const now = await dbSnap(p); eq(now.filter((x) => x[0] !== bid), old, "แถวเดิม"); ok(!now.some((x) => x[2] === 222 || x[2] === 223), "แถวชุดใหม่"); eq((await costAudits(p)).length, a0, "audit");
  });
  await stC("X-5", "set ∥ setProductSupplier เปลี่ยนเป็นผู้ให้บริการ S2 (ตัวขวางถือสินค้า) ⇒ ทุกแถวต้นทุนของสินค้า supplierId = ผู้ให้บริการปัจจุบันของสินค้า (อ่านซ้ำหลังล็อก)", async () => {
    needSetup(); const p = await mkProd(); const s2 = await rawSupplier(); const k0 = await keyOf(p);
    const b = await blocker([[`SELECT id FROM "TripProduct" WHERE id = $1 FOR UPDATE`, [p.id]]]); let rs: Rec[] = [];
    try { const ps = [tr("setProductSupplier", OA(), { unitId: uA, productId: p.id, sourceKind: "SUPPLIER", supplierId: s2 }), setC(p, [iNET(5)], k0)]; await mustWait(b, 2); await release(b); rs = await withTimeout(Promise.all(ps), 30_000, "คู่"); } finally { await release(b); }
    rs.forEach((r) => noThrow(r, "ผล")); const cur = String((await q<Rec>(`SELECT "supplierId" FROM "TripProduct" WHERE id = $1`, [p.id]))[0]?.supplierId);
    const bad = (await dbCosts(p)).filter((x) => x.supplierId !== cur); eq(bad.length, 0, `แถวผู้ให้บริการผิดราย ${fmt(bad)} (ผล ${fmt(rs.map((r) => r.code ?? r.ok))})`);
  });
  groupLine("X");

  // ═══════════════ F โครงสร้าง ═══════════════
  section("F", "โครงสร้าง (grep)");
  await st("F-1", "src/lib/modules/supplier/** ไม่ import โมดูล trips (CC :106) — ทั้ง @/lib/modules/trips และ ../trips", () => {
    const bad: string[] = [];
    for (const f of walk(join(ROOT, "src/lib/modules/supplier"))) { const s = readFileSync(f, "utf8"); if (/from\s+["'](@\/lib\/modules\/trips|\.\.\/trips)[/"']|import\(\s*["'](@\/lib\/modules\/trips|\.\.\/trips)/.test(s)) bad.push(relative(ROOT, f)); }
    eq(bad, [], "import trips");
  });
  await stF("F-2", "supplier/costs-core.ts บริสุทธิ์: ไม่ import db/prisma/rbac/settings/audit · ไม่มี $queryRaw/$transaction/tenantDb/await", () => {
    ok(COSTS_CORE.length > 0, "ไม่มี costs-core.ts");
    const imports = [...COSTS_CORE.matchAll(/from\s+["']([^"']+)["']|import\(\s*["']([^"']+)["']/g)].map((m) => m[1] ?? m[2]);
    const bad = imports.filter((s) => /@\/lib\/core\/(db|rbac|settings|audit)|@prisma\/client|^pg$|\/db$|node:/.test(s)); eq(bad, [], "import");
    ok(!/\$queryRaw|\$executeRaw|\$transaction|tenantDb|\bawait\b/.test(COSTS_CORE.replace(/\/\/.*$/gm, "")), "มีการเรียกฐาน/await");
  });
  await stF("F-3", "facade supplier ส่งออก getSupplierCosts · setSupplierCosts · resolveSupplierCost · supplierRetailBaseOf · supplierCostAccessOf (ไม่มี export *)", () => {
    const s = srcOf("src/lib/modules/supplier/index.ts").replace(/\/\/.*$/gm, ""); ok(!/export\s+\*/.test(s), "export *"); // ORACLE-EDIT S1.1a2 r1: ตัดคอมเมนต์ก่อนตรวจ (แบบ F-2)
    for (const n of ["getSupplierCosts", "setSupplierCosts", "resolveSupplierCost", "supplierRetailBaseOf", "supplierCostAccessOf"]) ok(typeof SUP?.[n] === "function", `ไม่มี ${n}`);
  });
  groupLine("F");

  if (NET_TRAP.length) record("E-NET", "ไม่มีเครือข่ายออก", "FAIL", NET_TRAP.slice(0, 5).join(" · "));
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
