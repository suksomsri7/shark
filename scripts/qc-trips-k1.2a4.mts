// QC — TRIPS K1.2 รอบ a4 (เต็ม · เล็ก) = หยุดเขียนสำเนา `TicketType.sold` + ชั้น 1b′ `lockTypesTx` เป็น `FOR SHARE` ใน commit เดียว + ถอด setChannelQuota จาก facade
// oracle ของผู้เขียนข้อสอบรอบ 0 — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ผู้คุมตัดสิน · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// สัญญา: ledger/trips-briefs/K1.2-current.md §1 :20–:23 (ข้อบังคับข้อสอบการแข่ง) · §8.3 · reviews/K1.2-brief-review.md B-2 · MINOR-12 · K1.1-current.md มติ 2.10 (นิยามสำเนาเดิม)
//        CC TRIPS-CORE-CONTRACT.md :224 ข้อ 2 · :226 ข้อ 8 (ลำดับล็อก E → 1a → 1b → 1b′ → 2a → 2c → 2b) · OQ274 (เวลาเพิ่มประเภทบนอีเวนต์ ~1,200 รอบ)
// รายการ ORACLE-EDIT ชุดเดิม: ledger/wo-notes/trips-K1.2a4-oracle.md
//
// ═══ สัญญาที่ข้อสอบอ่าน (SN) ═══
// SN-1 หลัง a4 ไม่มีเส้นใดใน src/ เขียน "TicketType"."sold" อีก — ทุกทางเข้าหลัก (หน้าร้าน createOrder/createOrderAs/sellAtCounterAs/markPaid/markPaidAs/checkIn/checkInAs ·
//      ยกเลิก/คืน cancelOrder/cancelOrderAs · หน้าเว็บ sellable hold/confirm/cancel · ตัวกวาด expireHolds · คำสั่งรอบ/โควตา createSessions/setTypeQuota/setChannelQuotaAs/
//      setSessionCapacity/setSessionStatus/setTypeDefaultQuota/updateTicketType) ⇒ ค่า sold ของแถว TicketType เท่าก่อนการกระทำทุกไบต์ (ข้อสอบตั้งค่าเฝ้า 777)
// SN-2 ข้อคงที่ I-1/I-1c (ใบ §1 :23): แถว (type,"*") = I-1 · แถวกลุ่ม = I-1c · TicketSession.sold/held = Σ แถว (type,"*") — ไม่ตรวจสำเนาอีก
// SN-3 1b′ = `lockTypesTx` ล็อก FOR SHARE (เส้นขาย/ถือ/ยกเลิก/ตัวกวาด) · updateTicketType{quota} · setTypeDefaultQuota ยังถือ TicketType ด้วย FOR UPDATE (ตัวตรวจ KEY SHARE NOWAIT ⇒ 55P03)
// SN-4 ตัวอ่าน eventSummary · listPublicEvents · loadTicketEventVM · loadTicketListVM ไม่อ่านสำเนา (ผลเท่ากันเมื่อสำเนาเพี้ยน) · starTotalsTx อีเวนต์ไม่มีรอบ ⇒ I-1 (OC-3)
// SN-5 โครงสร้าง: `copyAddTx|copyResyncTx` ใน src/ = 0 · `ticket/index.ts` ไม่ส่งออก setChannelQuota (setChannelQuotaAs คงอยู่ · sessions.ts ยังส่งออก setChannelQuota ได้)
//
// ═══ OC — จุดที่ใบไม่ชัด · ทางที่เลือก · [ทางเลือกอื่น] ═══
// OC-1 "A ค้างหลังได้ล็อก 1b′": ใช้ตัวกระตุ้นชั่วคราว AFTER UPDATE บน TicketSession (คำสั่งตัวนับรอบใน applySaleTx = หลัง lockTypesTx ก่อน 2c/2b) เรียก
//      pg_advisory_xact_lock ที่ตัวขวางถือ ⇒ ค้างแน่นอนจนข้อสอบปล่อย (แทน pg_sleep ที่ใบเขียน — ตัดสินด้วยสถานะล็อกจริง ไม่ใช่เวลา) [อื่น: pg_sleep ในตัวกระตุ้น]
//      ลำดับ commit ที่สอง = A ล้มหลังได้ล็อก (sequence ให้ล้มครั้งแรก) · PC-4 พิสูจน์ว่า ณ จุดค้าง A ถือแถวรอบ + แถว TicketType แล้ว
// OC-2 ชนิดล็อกตรวจด้วยตัวตรวจ NOWAIT จากการเชื่อมต่ออื่น: FOR SHARE NOWAIT ผ่าน = ผู้ถือเป็น SHARE · FOR KEY SHARE NOWAIT ล้ม 55P03 = ผู้ถือมี FOR UPDATE
//      (KEY SHARE เข้ากันได้กับ NO KEY UPDATE ของ UPDATE ธรรมดา) — PC-3 ปรับเทียบทั้ง 5 กรณีบนฐานจริงก่อน
// OC-3 starTotalsTx บนอีเวนต์ไม่มีรอบ "ใช้ I-1": ticket_v2_i1 ต้องมีรอบ ⇒ ข้อสอบตีความ I-1 ไม่มีรอบ = sold: ตั๋วไม่ VOID ของออเดอร์ PENDING|PAID ที่ไม่ผูก hold ACTIVE ของประเภท · held 0 ·
//      quota = TicketType.quota [อื่น: คงอ่านสำเนาสำหรับข้อมูลเก่า — ขัด §8.3]
// OC-4 "เปลี่ยนรอบ" ยังไม่มีคำสั่ง (K1.4) ⇒ ทดสอบ sellable cancel choice MOVE_DATE (ปฏิเสธ FORBIDDEN MOVE_NOT_ENABLED) ไม่แตะสำเนา + คำสั่งรอบ/โควตาของ a2 แทน
// OC-5 deactivateTicketType เดิมเป็น UPDATE ธรรมดา (ไม่มี FOR UPDATE ให้ "คง") ⇒ ข้อสอบตรวจเฉพาะผู้รอจริง · ไม่มี 40P01 · ผล (ขายหลังปิด = "ประเภทตั๋วนี้ปิดขายแล้ว") ไม่ตรวจชนิดล็อก
// OC-6 T-1 วัดเวลา = รายงานอย่างเดียว (PASS เมื่อคำสั่งสำเร็จ · เวลาใน JSON_SUMMARY.timing) · ฟิกซ์เจอร์ 1,200 รอบ (SQL) + ประเภทเดิม 1 ตัวมีแถวทุกรอบ
// OC-7 ข้อที่พึ่งโค้ดใหม่บนโค้ดก่อน a4 ต้อง FAIL (ไม่ใช่ NOTBUILT): C-1–C-4 · C-6 · L-1 · L-2 · S-1 · ข้อที่ต้องเขียวทั้งก่อน/หลัง (กันถอย): C-5 · L-3 · L-4 · T-1
//
// 🔴 ร้านชั่วคราว slug `trips-k12a4-*` ลบใน finally · ตัวกระตุ้น/ฟังก์ชัน/sequence `_qc_k12a4_*` ลบใน finally · exit FAIL ⇒ 1 · NOTBUILT ⇒ 2 · เขียวครบ ⇒ 0
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.2a4.mts
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-k1.2a4";
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
pg.types.setTypeParser(1114, (s: string) => new Date(`${s.replace(" ", "T")}Z`));
pg.types.setTypeParser(1082, (s: string) => s);

type Res = "PASS" | "FAIL" | "SKIP" | "NOTBUILT";
type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 600); } catch { return String(v); } };
const ok = (c: unknown, why: string): void => { if (!c) throw new AssertFail(why); };
const eq = (a: unknown, e: unknown, what: string): void => { if (!isDeepStrictEqual(a, e)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(e)}`); };
const ONLY = (process.env.K12_ONLY ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  if (ONLY.length && !id.startsWith("PC-") && !ONLY.some((p) => id === p || id.startsWith(`${p}-`))) { record(id, name, "SKIP", "K12_ONLY"); return; }
  try { await fn(); record(id, name, "PASS", ""); }
  catch (e) { record(id, name, e instanceof NotBuilt ? "NOTBUILT" : "FAIL", e instanceof AssertFail || e instanceof NotBuilt ? e.message : `throw: ${errMsg(e)}`); }
};
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.replace(/-\d+$/, "") === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length} · ยังไม่สร้าง ${m.filter((c) => c.res === "NOTBUILT").length}`); };
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `k12a4_${p}_${Date.now().toString(36)}${hex(3)}`;
const ikey = () => `qck12a4${hex(6)}`;
const SLUG = "trips-k12a4-", EMAIL_PREFIX = "trips-k12a4-";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const addMin = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
const DAY = 86_400_000, TH = 7 * 3_600_000;
const thaiDate = (d: Date) => new Date(Math.floor((d.getTime() + TH) / DAY) * DAY).toISOString().slice(0, 10);
const SENT = 777; // ค่าเฝ้าสำเนา (SN-1)
const timing: Rec = {};

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 40 });
const q = async <T extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = []) => (await pool.query<T>(sql, params)).rows;
const pgCode = (e: unknown): string => String((asRec(e) ?? {}).code ?? "");
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string) => { if (!colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [t])); return colCache.get(t) ?? []; };
async function insertRow(table: string, vals: Rec): Promise<string> {
  const v: Rec = { ...vals }; const cs = await cols(table); const names = new Set(cs.map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of cs) { if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue; const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    v[c.column_name] = c.column_name.endsWith("At") || t.startsWith("timestamp") ? new Date() : t === "text" ? `qc${hex(4)}` : t === "integer" ? 0 : t === "boolean" ? false : t === "jsonb" ? "{}" : t === "date" ? "2027-03-01" : null; }
  const keys = Object.keys(v);
  await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  let pending = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  try { const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id); if (!us.length) return;
    for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } }
    await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); } catch (e) { console.log(`  ⚠️ ลบ user: ${errMsg(e)}`); }
}
const tenantIds: string[] = [];

// ── ผู้รอล็อก (แบบชุด a3) ──
type Blocker = { pid: number; release: (how?: "COMMIT" | "ROLLBACK") => Promise<void> };
async function blocker(sql: string, params: unknown[]): Promise<Blocker> {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
  await c.query("BEGIN"); await c.query(sql, params);
  const pid = Number((await c.query<{ p: number }>("SELECT pg_backend_pid() AS p")).rows[0].p); let done = false;
  return { pid, release: async (how = "COMMIT") => { if (done) return; done = true; await c.query(how).catch(() => undefined); await c.end().catch(() => undefined); } };
}
const withTimer = async <T,>(p: Promise<T>, ms: number, what: string): Promise<T> => { let t: NodeJS.Timeout | undefined; try { return await Promise.race([p, new Promise<never>((_, rej) => { t = setTimeout(() => rej(new AssertFail(`${what}: ค้างเกิน ${ms / 1000} วิ`)), ms); })]); } finally { if (t) clearTimeout(t); } };
const isDeadlock = (r: unknown) => /40P01|deadlock/i.test(fmt(r));
const advKey = () => 900_000_000 + Math.floor(Math.random() * 99_999_999);
const advBlocker = async (key: number) => blocker(`SELECT pg_advisory_xact_lock($1::bigint)`, [key]);
/** ผู้รอ advisory ของคีย์นี้ = ธุรกรรมที่ "ค้างหลังได้ล็อกแถวแล้ว" (ตัวกระตุ้นของข้อสอบ · OC-1) */
const advWaiters = async (n: number, ms: number, objid: number): Promise<number[]> => {
  const t0 = Date.now(); let pids: number[] = [];
  while (Date.now() - t0 < ms) {
    pids = (await q<{ pid: number }>(`SELECT DISTINCT l.pid FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid WHERE l.locktype = 'advisory' AND NOT l.granted AND a.datname = current_database() AND l.objid = $1::bigint`, [objid])).map((r) => r.pid);
    if (pids.length >= n) break; await sleep(20);
  }
  return pids;
};
/** ผู้รอล็อก (pg_stat_activity.wait_event_type = 'Lock') ที่ถูก pid นี้ขวาง — ข้อบังคับ §1 */
const blockedBy = async (pid: number, n = 1, ms = 10_000): Promise<number[]> => {
  const t0 = Date.now(); let r: number[] = [];
  while (Date.now() - t0 < ms) { r = (await q<{ pid: number }>(`SELECT pid FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND $1 = ANY(pg_blocking_pids(pid))`, [pid])).map((x) => x.pid); if (r.length >= n) break; await sleep(20); }
  return r;
};
/** ตัวตรวจชนิดล็อก (OC-2): FREE | LOCKED (55P03) | ERR */
async function probe(table: string, id: string, mode: string): Promise<string> {
  const c = await pool.connect();
  try { await c.query("BEGIN"); await c.query(`SELECT 1 FROM "${table}" WHERE id = $1 ${mode} NOWAIT`, [id]); return "FREE"; }
  catch (e) { return pgCode(e) === "55P03" ? "LOCKED" : `ERR:${pgCode(e)}`; }
  finally { await c.query("ROLLBACK").catch(() => undefined); c.release(); }
}

// ── สูตรอิสระ I-1 / I-1c + ตัวตรวจสมดุล (คัดจาก a3 · ไม่ตรวจสำเนา — SN-2) ──
const GROUPS = ["WEB", "COUNTER", "AGENT_PORTAL", "OTA"];
const QG_SQL = (x: string) => `(CASE WHEN ${x} IN ('WEB','LIFF','EMBED','CHAT_AI','API','ONLINE') THEN 'WEB' WHEN ${x} IN ('COUNTER','POS','STAFF') THEN 'COUNTER' WHEN ${x} IN ('AGENT_PORTAL','AGENT_LINK','AGENT_API') THEN 'AGENT_PORTAL' WHEN ${x} IN ('OTA','IMPORT') THEN 'OTA' END)`;
const I1C_SQL = `SELECT
  (SELECT count(*)::int FROM "TicketAdmission" a JOIN "TicketOrder" o ON o.id = a."orderId" AND o."tenantId" = a."tenantId" JOIN "TicketType" t ON t.id = a."ticketTypeId" AND t."tenantId" = a."tenantId"
     JOIN "TicketEvent" e ON e.id = t."eventId" AND e."tenantId" = t."tenantId" JOIN "TicketSession" s ON s.id = $3 AND s."tenantId" = $1 AND s."unitId" = $2 AND s."eventId" = t."eventId"
     LEFT JOIN "TicketSession" own ON own.id = a."sessionId" AND own."tenantId" = a."tenantId" AND own."eventId" = t."eventId" LEFT JOIN "TicketHold" oh ON oh.id = o."holdId" AND oh."tenantId" = o."tenantId"
    WHERE a."tenantId" = $1 AND ($4::text IS NULL OR a."ticketTypeId" = $4) AND a.status::text <> 'VOID' AND o.status::text IN ('PENDING','PAID') AND (oh.id IS NULL OR oh.status <> 'ACTIVE')
      AND (own.id = s.id OR (own.id IS NULL AND s."startsAt" = e."startAt"))
      AND ($5::text IS NULL OR (CASE WHEN oh.id IS NOT NULL THEN ${QG_SQL("oh.channel")} WHEN o.channel = 'ONLINE' THEN 'WEB' ELSE 'COUNTER' END) = $5)) AS sold,
  (SELECT COALESCE(sum((l ->> 'qty')::int), 0)::int FROM "TicketHold" h CROSS JOIN LATERAL jsonb_array_elements(h.lines) l
    WHERE h."tenantId" = $1 AND h."unitId" = $2 AND h."sessionId" = $3 AND h.status = 'ACTIVE' AND ($4::text IS NULL OR COALESCE(l ->> 'ticketTypeId', l ->> 'paxTypeId') = $4) AND ($5::text IS NULL OR ${QG_SQL("h.channel")} = $5)) AS held`;
type QRow = { id: string; sessionId: string; ticketTypeId: string | null; channel: string; quota: number; sold: number; held: number };
async function balance(eventId: string): Promise<string[]> {
  const bad: string[] = []; let rows = 0;
  for (const s of await q<{ id: string; sold: number; held: number; tenantId: string; unitId: string }>(`SELECT id, sold, held, "tenantId", "unitId" FROM "TicketSession" WHERE "eventId" = $1`, [eventId])) {
    let ss = 0, sh = 0;
    for (const r of await q<QRow>(`SELECT * FROM "TicketChannelQuota" WHERE "sessionId" = $1`, [s.id])) {
      rows++;
      if (r.channel !== "*" && !GROUPS.includes(r.channel)) { bad.push(`ชื่อดิบ ${r.channel}`); continue; }
      const x = (await q<{ sold: number; held: number }>(I1C_SQL, [s.tenantId, s.unitId, s.id, r.ticketTypeId, r.channel === "*" ? null : r.channel]))[0];
      if (r.sold !== x.sold || r.held !== x.held) bad.push(`${s.id.slice(-5)} ${r.ticketTypeId ? "t" : "all"}/${r.channel} ${r.sold}/${r.held} ≠ ${x.sold}/${x.held}`);
      if (r.channel === "*" && r.ticketTypeId) { ss += r.sold; sh += r.held; }
    }
    if (s.sold !== ss || s.held !== sh) bad.push(`session ${s.id.slice(-5)} ${s.sold}/${s.held} ≠ Σ ${ss}/${sh}`);
  }
  if (rows === 0) bad.push("ไม่มีแถวตัวนับให้ตรวจ (ฟิกซ์เจอร์ผิด)");
  return bad;
}
const copyOf = async (typeId: string) => Number((await q<{ sold: number }>(`SELECT sold FROM "TicketType" WHERE id = $1`, [typeId]))[0]?.sold);
const setCopy = async (typeIds: string[], v: number) => { await pool.query(`UPDATE "TicketType" SET sold = $2 WHERE id = ANY($1::text[])`, [typeIds, v]); };

// ── ไฟล์ src (S-1) ──
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const walk = (d: string, out: string[] = []): string[] => { for (const n of readdirSync(d)) { const p = join(d, n); const s = statSync(p); if (s.isDirectory()) walk(p, out); else if (/\.(ts|tsx|mts|js)$/.test(n)) out.push(p); } return out; };
const srcOf = (rel: string) => readFileSync(join(ROOT, rel), "utf8");
/** เนื้อฟังก์ชัน export async function <name> จนถึงบรรทัด "}" แรกที่ต้นบรรทัด */
const fnBody = (src: string, name: string): string => { const i = src.indexOf(`export async function ${name}(`); if (i < 0) return ""; const j = src.indexOf("\n}\n", i); return src.slice(i, j < 0 ? undefined : j); };

let exitCode = 1;
const appMods: Rec[] = [];
const dropSql: string[] = [];
try {
  try { const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id); if (stale.length) await cleanupTenants(stale); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }
  const DBI = await tryImport("@/lib/core/db"); if (DBI.mod) appMods.push(DBI.mod);
  const SVC = await tryImport("@/lib/modules/ticket/service");
  const FAC = await tryImport("@/lib/modules/ticket");
  const SES = await tryImport("@/lib/modules/ticket/sessions");
  const prisma = DBI.mod?.prisma;
  const svcFn = (n: string): AnyFn => { const f = SVC.mod?.[n] ?? FAC.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`ticket ไม่มี ${n}`); return f as AnyFn; };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return asRec(r) ?? { ok: "VOID", v: fmt(r) }; } catch (e) { if (e instanceof AssertFail || e instanceof NotBuilt) throw e; return { ok: "THROW", e: errMsg(e), pg: pgCode(e) }; } };
  const svc = (n: string, ...a: unknown[]) => call(svcFn(n), ...a);
  const sellable = (): Rec => { const s = asRec(FAC.mod?.ticketSellable); if (!s) throw new AssertFail("ไม่มี ticketSellable"); return s as Rec; };
  const sm = async (m: string, ...a: unknown[]): Promise<Rec> => { try { return asRec(await (sellable()[m] as AnyFn).apply(sellable(), a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const okR = (r: Rec, w: string) => { ok(r.ok === true, `${w}: ${fmt(r)}`); return r; };

  console.log("\n── PC: ตัวควบคุมบวก ──");
  await st("PC-1", "ฐานต่อได้ · seed · โมดูล ticket/service + facade + sessions + core/db โหลดได้", async () => {
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug = 'andaman-dive'`))[0]?.n, 1, "seed");
    ok(SVC.mod && FAC.mod && SES.mod && prisma, `${SVC.err} ${FAC.err} ${SES.err} ${DBI.err}`);
  });

  // ── ร้าน/หน่วย/ผู้ใช้ ──
  const tA = rid("tA"), uA = rid("uA"), uBig = rid("uBig");
  let setupErr = ""; const U: Record<string, string> = {};
  try {
    await insertRow("Tenant", { id: tA, name: "ทดสอบ K1.2a4", slug: `${SLUG}${STAMP}`, updatedAt: new Date() }); tenantIds.push(tA);
    for (const [id, tag] of [[uA, "a"], [uBig, "big"]] as const) await insertRow("BusinessUnit", { id, tenantId: tA, type: "TICKET", name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: "{}", updatedAt: new Date() });
    const id = rid("uoa"); U.oa = id;
    await insertRow("User", { id, email: `${EMAIL_PREFIX}oa-${STAMP}@shark.local`, name: "ผู้ทดสอบ oa", updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mboa"), userId: id, tenantId: tA, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify({}), acceptedAt: new Date(), updatedAt: new Date() });
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => ok(!setupErr, setupErr);
  const C = (unitId = uA) => ({ tenantId: tA, unitId });
  const as = () => ({ tenantId: tA, actorUserId: U.oa });
  const NOW = new Date();
  const T0 = new Date(Math.ceil((Date.now() + 2 * 3600_000) / 60_000) * 60_000);
  const D30 = new Date(T0.getTime() + 30 * DAY);
  const START = new Date(Date.UTC(D30.getUTCFullYear(), D30.getUTCMonth(), D30.getUTCDate(), 3, 0, 0));
  type Ev = { id: string; types: string[]; s: string; ss: string[] };
  const sessIds = async (eventId: string) => (await q<{ id: string }>(`SELECT id FROM "TicketSession" WHERE "eventId" = $1 ORDER BY "startsAt", id`, [eventId])).map((r) => r.id);
  /** อีเวนต์เส้นเดิม + รอบเพิ่ม (SQL · แถว (type,"*") quota = TicketType.quota ยอด 0) */
  const mkEvent = async (name: string, quota = 50, extra = 0, unitId = uA, nTypes = 1): Promise<Ev> => {
    const ctx = C(unitId);
    const ev = asRec(await svcFn("createEvent")(ctx, { name, startAt: START, endAt: addMin(START, 120) })) ?? {}; const id = String(ev.id);
    const types: string[] = []; for (let i = 0; i < nTypes; i++) types.push(String((asRec(await svcFn("addTicketType")(ctx, id, { name: `${name}${i ? i : ""}`, priceSatang: 10_000, quota })) ?? {}).id));
    if (extra > 0) {
      await pool.query(`INSERT INTO "TicketSession" (id, "tenantId", "unitId", "eventId", "startsAt", "endsAt", "localDate", status, sold, held, reserved, version, "createdAt", "updatedAt")
        SELECT $1 || g, $2, $3, $4, $5::timestamp + make_interval(hours => g), $5::timestamp + make_interval(hours => g, mins => 60),
               ((($5::timestamp + make_interval(hours => g)) AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Bangkok')::date, 'OPEN', 0, 0, 0, 0, now(), now()
          FROM generate_series(1, $6::int) g`, [rid("s"), tA, unitId, id, START, extra]);
      for (const t of types) await pool.query(`INSERT INTO "TicketChannelQuota" (id, "tenantId", "unitId", "sessionId", "ticketTypeId", channel, quota, sold, held, "createdAt", "updatedAt")
        SELECT 'q' || md5(s.id || $3), $1, $2, s.id, $3, '*', (SELECT quota FROM "TicketType" WHERE id = $3), 0, 0, now(), now() FROM "TicketSession" s
         WHERE s."eventId" = $4 AND NOT EXISTS (SELECT 1 FROM "TicketChannelQuota" x WHERE x."sessionId" = s.id AND x."ticketTypeId" = $3 AND x.channel = '*')`, [tA, unitId, t, id]);
    }
    await svcFn("publishEvent")(ctx, id);
    const ss = await sessIds(id); return { id, types, s: ss[0] ?? "", ss };
  };
  const BUYER = "ผู้ซื้อลับ K12A4";
  const order = (eventId: string, lines: [string, number][], extra: Rec = {}, unitId = uA) => svc("createOrder", C(unitId), { eventId, buyerName: BUYER, lines: lines.map(([ticketTypeId, qty]) => ({ ticketTypeId, qty })), ...extra });
  const sctx = (now: Date = T0, ch = "COUNTER") => ({ tenantId: tA, unitId: uA, channel: ch, actor: { kind: "STAFF", userId: U.oa ?? "x" }, now, locale: "th" });
  const line = (eventId: string, slotId: string, pax: [string, number][]) => ({ productKind: "TICKET", unitId: uA, productId: eventId, slotId, pax: pax.map(([paxTypeId, qty]) => ({ paxTypeId, qty })) });
  const holdOf = async (ctx: Rec, lines: Rec[]) => { const qq = await sm("quote", ctx, { lines }); const quoteId = String(asRec(qq.value)?.quoteId ?? ""); const h = await sm("hold", ctx, { quote: { lines }, quoteId, idempotencyKey: ikey() }); return { qq, quoteId, h, holdId: String((asRec(h.value)?.holdIds as unknown[] | undefined)?.[0] ?? "") }; };
  const confirmOf = (ctx: Rec, holdId: string, quoteId: string) => sm("confirm", ctx, { holdIds: [holdId], idempotencyKey: ikey(), quoteId, booker: { name: "ผู้จอง" }, pay: { method: "PAY_NOW" } });
  const expire = async (now: Date) => asRec(await (FAC.mod?.expireHolds as AnyFn)(prisma, now)) ?? {};
  const codesOf = async (orderId: unknown) => (await q<{ code: string }>(`SELECT code FROM "TicketAdmission" WHERE "orderId" = $1 ORDER BY id`, [String(orderId)])).map((r) => r.code);
  const star = async (sid: string, t: string) => (await q<{ id: string; quota: number; sold: number; held: number }>(`SELECT id, quota, sold, held FROM "TicketChannelQuota" WHERE "sessionId" = $1 AND "ticketTypeId" = $2 AND channel = '*'`, [sid, t]))[0];
  /** ตัวกระตุ้นชั่วคราวฝั่งข้อสอบ (OC-1) · คืนตัวลบ */
  const trig = async (tag: string, table: string, when: string, body: string) => {
    const fn = `_qc_k12a4_f${tag}_${STAMP}`, tg = `_qc_k12a4_t${tag}_${STAMP}`;
    await pool.query(`CREATE OR REPLACE FUNCTION "${fn}"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN ${body}; RETURN NEW; END $$`);
    await pool.query(`CREATE TRIGGER "${tg}" AFTER UPDATE ON "${table}" FOR EACH ROW WHEN (${when}) EXECUTE FUNCTION "${fn}"()`);
    const drop = [`DROP TRIGGER IF EXISTS "${tg}" ON "${table}"`, `DROP FUNCTION IF EXISTS "${fn}"()`]; dropSql.push(...drop);
    return async () => { for (const s of drop) await pool.query(s).catch(() => undefined); };
  };
  const seqOnce = async (tag: string) => { const n = `_qc_k12a4_q${tag}_${STAMP}`; await pool.query(`CREATE SEQUENCE "${n}"`); dropSql.push(`DROP SEQUENCE IF EXISTS "${n}"`); return n; };
  const lit = (s: string) => `'${s.replace(/'/g, "")}'`;
  /** ค้าง A หลังได้ล็อก 1b′: คำสั่งตัวนับรอบของ sid (sold/held เปลี่ยน) เรียก advisory K · abort ⇒ ล้มครั้งแรกหลังได้ล็อก */
  const stallSession = async (tag: string, sid: string, K: number, abort = false) => {
    const sq = abort ? await seqOnce(tag) : "";
    const body = abort ? `IF nextval('"${sq}"') = 1 THEN PERFORM pg_advisory_xact_lock(${K}::bigint); RAISE EXCEPTION 'QC_ABORT_A'; END IF` : `PERFORM pg_advisory_xact_lock(${K}::bigint)`;
    return trig(tag, "TicketSession", `NEW.id = ${lit(sid)} AND (NEW.sold <> OLD.sold OR NEW.held <> OLD.held)`, body);
  };
  /** เริ่ม A ภายใต้ตัวขวาง advisory แล้วรอจน A ค้าง · คืน pid ของ A */
  const startStalled = async (K: number, a: () => Promise<Rec>) => { const b = await advBlocker(K); const pa = a(); const wa = await advWaiters(1, 15_000, K); return { b, pa, aPid: wa[0] ?? 0 }; };

  await st("PC-2", "ตัวตรวจสมดุลอิสระ (ไม่ตรวจสำเนา) จับตัวกลายพันธุ์แถว/รอบได้ · ไม่สนสำเนาเพี้ยน · ผู้รอล็อกจริงเห็นใน pg_stat_activity", async () => {
    needSetup(); const ev = await mkEvent("PC2", 9); okR(await order(ev.id, [[ev.types[0], 2]]), "ขาย");
    eq(await balance(ev.id), [], "ก่อน"); await setCopy(ev.types, SENT); eq(await balance(ev.id), [], "สำเนาเพี้ยนไม่นับ");
    await pool.query(`UPDATE "TicketChannelQuota" SET sold = sold + 1 WHERE "sessionId" = $1`, [ev.s]); ok((await balance(ev.id)).length >= 2, "จับไม่ได้"); await pool.query(`UPDATE "TicketChannelQuota" SET sold = sold - 1 WHERE "sessionId" = $1`, [ev.s]);
    const b = await blocker(`SELECT 1 FROM "TicketSession" WHERE id = $1 FOR UPDATE`, [ev.s]); let w: number[] = [];
    try { const p = order(ev.id, [[ev.types[0], 1]]); w = await blockedBy(b.pid, 1, 8000); await b.release(); okR(await withTimer(p, 30_000, "PC-2"), "ขายหลังปล่อย"); } finally { await b.release(); }
    ok(w.length >= 1, "ไม่เห็นผู้รอ"); eq(await balance(ev.id), [], "หลัง");
  });
  await st("PC-3", "ปรับเทียบตัวตรวจชนิดล็อก (OC-2) บนแถว TicketType: SHARE ⇒ [FOR SHARE FREE · FOR UPDATE LOCKED] · UPDATE-lock ⇒ [FOR SHARE LOCKED · KEY SHARE LOCKED] · FOR UPDATE+UPDATE ⇒ KEY SHARE LOCKED · SHARE+UPDATE ⇒ KEY SHARE FREE · UPDATE ธรรมดา ⇒ KEY SHARE FREE", async () => {
    needSetup(); const ev = await mkEvent("PC3"); const t = ev.types[0]; const got: unknown[] = [];
    const cases: [string, string[], string][] = [
      ["share", [`SELECT 1 FROM "TicketType" WHERE id = $1 FOR SHARE`], "FOR SHARE|FOR UPDATE"],
      ["forupd", [`SELECT 1 FROM "TicketType" WHERE id = $1 FOR UPDATE`], "FOR SHARE|FOR KEY SHARE"],
      ["forupd+upd", [`SELECT 1 FROM "TicketType" WHERE id = $1 FOR UPDATE`, `UPDATE "TicketType" SET quota = quota WHERE id = $1`], "FOR KEY SHARE"],
      ["share+upd", [`SELECT 1 FROM "TicketType" WHERE id = $1 FOR SHARE`, `UPDATE "TicketType" SET quota = quota WHERE id = $1`], "FOR KEY SHARE"],
      ["upd", [`UPDATE "TicketType" SET quota = quota WHERE id = $1`], "FOR KEY SHARE"],
    ];
    for (const [tag, sqls, modes] of cases) {
      const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
      try { await c.query("BEGIN"); for (const s of sqls) await c.query(s, [t]); const r: string[] = []; for (const m of modes.split("|")) r.push(await probe("TicketType", t, m)); got.push([tag, ...r]); }
      finally { await c.query("ROLLBACK").catch(() => undefined); await c.end().catch(() => undefined); }
    }
    eq(got, [["share", "FREE", "LOCKED"], ["forupd", "LOCKED", "LOCKED"], ["forupd+upd", "LOCKED"], ["share+upd", "FREE"], ["upd", "FREE"]], "ปรับเทียบ");
  });
  await st("PC-4", "ปรับเทียบจุดค้าง (OC-1): createOrder ค้างที่คำสั่งตัวนับรอบ ⇒ ณ จุดค้าง แถวรอบ + แถว TicketType ถูกถือแล้ว (FOR UPDATE NOWAIT = LOCKED) · ปล่อยแล้วสำเร็จ · สมดุล", async () => {
    needSetup(); const ev = await mkEvent("PC4"); const K = advKey(); const drop = await stallSession("pc4", ev.s, K);
    let p: string[] = []; let r: Rec = {}; let pid = 0;
    let x = null as Awaited<ReturnType<typeof startStalled>> | null;
    try { x = await startStalled(K, () => order(ev.id, [[ev.types[0], 1]])); pid = x.aPid; p = [await probe("TicketSession", ev.s, "FOR UPDATE"), await probe("TicketType", ev.types[0], "FOR UPDATE")]; await x.b.release(); r = await withTimer(x.pa, 30_000, "PC-4"); }
    finally { if (x) await x.b.release(); await drop(); }
    ok(pid > 0, "A ไม่ค้างที่ตัวกระตุ้น"); eq(p, ["LOCKED", "LOCKED"], "ณ จุดค้าง"); okR(r, "ขาย"); eq(await balance(ev.id), [], "สมดุล");
  });
  groupLine("PC");

  // ═══════════════ C. สำเนาไม่เปลี่ยน + ตัวนับจริงถูก ═══════════════
  console.log("\n── C: สำเนา TicketType.sold ไม่ถูกเขียน (ค่าเฝ้า 777) · I-1 ถูกหลังทุกคำสั่ง ──");
  /** ทำทีละขั้น · ขั้นล้ม ⇒ AssertFail (คนละเรื่องกับสำเนา) · จดสำเนาหลังทุกขั้น · ท้ายสุดเทียบทุกขั้น = ค่าเฝ้า + สมดุล */
  const steps = async (ev: Ev, list: [string, () => Promise<unknown>][]) => {
    const seen: string[] = []; const bad: string[] = [];
    // ค่าเฝ้าใหม่ต่อขั้น (SENT + 10i) ⇒ ขั้นที่เขียนแล้วหักกลับเป็นศูนย์สุทธิก็ยังเห็น (เช่น cancel −n หลัง hold +n)
    let i = 0;
    for (const [w, f] of list) { const sv = SENT + 10 * i++; await setCopy(ev.types, sv); await f(); for (const t of ev.types) { const v = await copyOf(t); if (v !== sv) seen.push(`${w}:${sv}→${v}`); } }
    for (const b of await balance(ev.id)) bad.push(b);
    eq(bad, [], "I-1/I-1c/รอบ"); eq(seen, [], `สำเนาถูกเขียน (ต้องคงค่าเฝ้าของขั้น)`);
  };
  await st("C-1", "หน้าร้าน: createOrder (PENDING · markPaid) · createOrderAs · sellAtCounterAs (ค้างจ่าย/รับเงิน) · markPaid · markPaidAs · checkIn · checkInAs ⇒ สำเนาคงค่าเฝ้า · I-1 ถูก", async () => {
    needSetup(); const ev = await mkEvent("C1"); const t = ev.types[0]; await setCopy(ev.types, SENT);
    let o1 = "", o2 = "", o3 = "";
    await steps(ev, [
      ["createOrder", async () => { o1 = String(okR(await order(ev.id, [[t, 2]]), "createOrder").orderId); }],
      ["createOrder+paid", async () => { o2 = String(okR(await order(ev.id, [[t, 2]], { markPaid: true }), "createOrder paid").orderId); }],
      ["createOrderAs", async () => { o3 = String(okR(await svc("createOrderAs", as(), { unitId: uA, eventId: ev.id, buyerName: BUYER, lines: [{ ticketTypeId: t, qty: 1 }] }), "createOrderAs").orderId); }],
      ["sellAtCounterAs ค้างจ่าย", async () => { okR(await svc("sellAtCounterAs", as(), { unitId: uA, eventId: ev.id, requestId: randomUUID(), buyerName: BUYER, lines: [{ ticketTypeId: t, qty: 1 }], paid: false }), "sell"); }],
      ["sellAtCounterAs รับเงิน", async () => { okR(await svc("sellAtCounterAs", as(), { unitId: uA, eventId: ev.id, requestId: randomUUID(), buyerName: BUYER, lines: [{ ticketTypeId: t, qty: 1 }], paid: true }), "sell paid"); }],
      ["markPaid", async () => { const r = await svc("markPaid", C(), o1); ok(r.ok !== "THROW", `markPaid ${fmt(r)}`); }],
      ["markPaidAs", async () => { okR(await svc("markPaidAs", as(), { unitId: uA, orderId: o3 }), "markPaidAs"); }],
      ["checkIn", async () => { okR(await svc("checkIn", C(), (await codesOf(o2))[0], { userId: U.oa }), "checkIn"); }],
      ["checkInAs", async () => { okR(await svc("checkInAs", as(), { unitId: uA, code: (await codesOf(o2))[1] }), "checkInAs"); }],
    ]);
  });
  await st("C-2", "ยกเลิก/คืน: cancelOrder (ค้างจ่าย) · cancelOrder (จ่ายแล้ว = คืน) · cancelOrderAs (จ่ายแล้ว) · ยกเลิกซ้ำ ⇒ สำเนาคงค่าเฝ้า · I-1 ถูก · ตัวนับกลับ 0", async () => {
    needSetup(); const ev = await mkEvent("C2"); const t = ev.types[0];
    const a = String(okR(await order(ev.id, [[t, 2]]), "a").orderId), b = String(okR(await order(ev.id, [[t, 3]], { markPaid: true }), "b").orderId), c = String(okR(await order(ev.id, [[t, 1]], { markPaid: true }), "c").orderId);
    await setCopy(ev.types, SENT);
    await steps(ev, [
      ["cancelOrder ค้างจ่าย", async () => { const r = await svc("cancelOrder", C(), a); ok(r.ok !== "THROW", `cancel a ${fmt(r)}`); }],
      ["cancelOrder คืน", async () => { const r = await svc("cancelOrder", C(), b); ok(r.ok !== "THROW", `cancel b ${fmt(r)}`); }],
      ["cancelOrderAs คืน", async () => { okR(await svc("cancelOrderAs", as(), { unitId: uA, orderId: c }), "cancelOrderAs"); }],
      ["cancelOrder ซ้ำ", async () => { const r = await svc("cancelOrder", C(), b); ok(r.ok !== "THROW", `cancel ซ้ำ ${fmt(r)}`); }],
    ]);
    eq([(await star(ev.s, t)).sold, (await star(ev.s, t)).held], [0, 0], "ตัวนับกลับ 0");
  });
  await st("C-3", "หน้าเว็บ + ตัวกวาด: sellable hold (LIFF) · confirm · cancel (EXECUTE) · cancel MOVE_DATE (ปฏิเสธ · OC-4) · hold แล้วหมดเวลาด้วย expireHolds ⇒ สำเนาคงค่าเฝ้า · I-1 ถูก", async () => {
    needSetup(); const ev = await mkEvent("C3"); const t = ev.types[0]; await setCopy(ev.types, SENT);
    let h1 = { holdId: "", quoteId: "" }; let bk = "";
    await steps(ev, [
      ["hold LIFF", async () => { const h = await holdOf(sctx(T0, "LIFF"), [line(ev.id, ev.s, [[t, 2]])]); okR(h.h, "hold"); h1 = { holdId: h.holdId, quoteId: h.quoteId }; }],
      ["confirm", async () => { const c = okR(await confirmOf(sctx(addMin(T0, 1), "LIFF"), h1.holdId, h1.quoteId), "confirm"); bk = String(asArr(c.value)[0]?.bookingId ?? ""); }],
      ["cancel MOVE_DATE", async () => { const r = await sm("cancel", sctx(addMin(T0, 2), "LIFF"), { bookingId: bk, mode: "EXECUTE", reason: "x", choice: "MOVE_DATE", idempotencyKey: ikey() }); ok(r.ok === false && r.code === "FORBIDDEN", `MOVE_DATE ต้องปฏิเสธ ${fmt(r)}`); }],
      ["cancel EXECUTE", async () => { okR(await sm("cancel", sctx(addMin(T0, 2), "LIFF"), { bookingId: bk, mode: "EXECUTE", reason: "x", idempotencyKey: ikey() }), "cancel"); }],
      ["hold COUNTER", async () => { okR((await holdOf(sctx(T0, "COUNTER"), [line(ev.id, ev.s, [[t, 3]])])).h, "hold2"); }],
      ["expireHolds", async () => { const r = await expire(addMin(T0, 11)); ok(Number(r.expired ?? 0) >= 1, `กวาด ${fmt(r)}`); }],
    ]);
    eq((await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketHold" WHERE "sessionId" = $1 AND status = 'ACTIVE'`, [ev.s]))[0].n, 0, "ไม่มี hold ค้าง");
  });
  await st("C-4", "คำสั่งรอบ/โควตา + เส้นที่เดิม resync สำเนา: createSessions · setTypeQuota · setChannelQuotaAs · setSessionCapacity · setSessionStatus · setTypeDefaultQuota (NONE/FUTURE_OPEN) · updateTicketType{quota} · ขายบนรอบใหม่ · แถว (type,\"*\") หายแล้วสร้างใหม่ด้วยยอด I-1 ≠ 0 (setTypeQuota · ขาย) ⇒ สำเนาคงค่าเฝ้า · I-1 ถูก", async () => {
    needSetup(); const ev = await mkEvent("C4"); const t = ev.types[0]; okR(await order(ev.id, [[t, 2]]), "ขายตั้งต้น"); await setCopy(ev.types, SENT);
    let s1 = "";
    const dropStar = async (sid: string) => { await pool.query(`DELETE FROM "TicketChannelQuota" WHERE "sessionId" = $1 AND "ticketTypeId" = $2 AND channel = '*'`, [sid, t]); };
    const as2 = (n: string, inp: Rec) => svc(n, as(), { unitId: uA, ...inp });
    await steps(ev, [
      ["createSessions", async () => { const r = okR(await as2("createSessions", { eventId: ev.id, mode: "SLOTS", slots: [{ startsAt: addMin(START, 1440).toISOString() }], capacity: null }), "createSessions"); s1 = String(asArr(r.created)[0]?.sessionId ?? ""); ok(s1, "ไม่มีรอบใหม่"); }],
      ["setTypeQuota", async () => { okR(await as2("setTypeQuota", { ticketTypeId: t, sessionIds: [ev.s, s1], quota: 40 }), "setTypeQuota"); }],
      ["setChannelQuotaAs", async () => { okR(await as2("setChannelQuotaAs", { sessionId: s1, ticketTypeId: t, channel: "COUNTER", quota: 10 }), "setChannelQuotaAs"); }],
      ["setSessionCapacity", async () => { okR(await as2("setSessionCapacity", { sessionId: s1, capacity: 100 }), "capacity"); }],
      ["setSessionStatus", async () => { okR(await as2("setSessionStatus", { sessionId: s1, status: "CLOSED" }), "CLOSED"); okR(await as2("setSessionStatus", { sessionId: s1, status: "OPEN" }), "OPEN"); }],
      ["setTypeDefaultQuota", async () => { okR(await as2("setTypeDefaultQuota", { ticketTypeId: t, quota: 45, applyTo: "NONE" }), "NONE"); okR(await as2("setTypeDefaultQuota", { ticketTypeId: t, quota: 46, applyTo: "FUTURE_OPEN" }), "FUTURE_OPEN"); }],
      ["ขายรอบใหม่", async () => { okR(await order(ev.id, [[t, 1]], { sessionId: s1 }), "ขาย s1"); }],
      ["resync setTypeQuota", async () => { await dropStar(ev.s); okR(await as2("setTypeQuota", { ticketTypeId: t, sessionIds: [ev.s], quota: 41 }), "setTypeQuota หลังลบแถว"); eq((await star(ev.s, t))?.sold, 2, "แถวใหม่ = I-1"); }],
      ["resync ขาย", async () => { await dropStar(ev.s); okR(await order(ev.id, [[t, 1]], { sessionId: ev.s }), "ขายหลังลบแถว"); eq((await star(ev.s, t))?.sold, 3, "แถวใหม่ = I-1 + 1"); }],
      ["updateTicketType", async () => { const r = await svc("updateTicketType", C(), t, { quota: 42 }); ok(r.ok !== "THROW", `updateTicketType ${fmt(r)}`); }],
    ]);
  });
  await st("C-5", "ตัวอ่านไม่อ่านสำเนา (SN-4 · กันถอย): eventSummary · listPublicEvents · loadTicketEventVM (summary · sessions) · loadTicketListVM — ผลเท่ากันเมื่อสำเนา = Σ จริง และเมื่อสำเนา = 777 · eventSummary = Σ แถว (type,\"*\") ทุกรอบ", async () => {
    needSetup(); const ev = await mkEvent("C5", 30, 2); const pub = await mkEvent("C5p", 12); const t = ev.types[0];
    okR(await order(ev.id, [[t, 3]], { sessionId: ev.ss[0] }), "ขาย s0"); okR(await order(ev.id, [[t, 2]], { sessionId: ev.ss[2], markPaid: true }), "ขาย s2");
    okR((await holdOf(sctx(T0, "COUNTER"), [line(ev.id, ev.ss[1], [[t, 4]])])).h, "ถือ s1"); okR(await order(pub.id, [[pub.types[0], 5]]), "ขาย pub");
    const read = async () => {
      const sum = await svc("eventSummary", tA, uA, ev.id);
      const lp = asArr(await svcFn("listPublicEvents")(tA, uA)).find((e) => e.id === pub.id);
      const vm = await svc("loadTicketEventVM", as(), { unitId: uA, eventId: ev.id, from: thaiDate(START), to: thaiDate(addMin(START, 6 * 1440)) }, { now: NOW });
      const lv = asArr((await svc("loadTicketListVM", as(), { unitId: uA }, { now: NOW })).events).filter((e) => e.id === ev.id || e.id === pub.id).map((e) => [e.id, e.sold, e.held, e.stillForSale]);
      return { sum, lp: asArr(lp?.types).map((x) => x.remaining), vmSum: vm.summary, vmSess: asArr(vm.sessions).map((s) => [s.id, s.sold, s.held, s.left]), lv };
    };
    const truth = async (tid: string) => Number((await q<{ n: number }>(`SELECT coalesce(sum(sold + held), 0)::int n FROM "TicketChannelQuota" WHERE "ticketTypeId" = $1 AND channel = '*'`, [tid]))[0].n);
    await pool.query(`UPDATE "TicketType" SET sold = $2 WHERE id = $1`, [t, await truth(t)]); await pool.query(`UPDATE "TicketType" SET sold = $2 WHERE id = $1`, [pub.types[0], await truth(pub.types[0])]);
    const r1 = await read(); await setCopy([t, pub.types[0]], SENT); const r2 = await read();
    ok(r1.vmSum && r1.lv.length === 2, `อ่าน VM ไม่ได้ ${fmt(r1)}`); eq(r2, r1, "ผลตัวอ่านเมื่อสำเนาเพี้ยน");
    const sm1 = asRec(r1.sum) ?? {}; eq([sm1.quota, sm1.sold, sm1.remaining, r1.lp], [90, 9, 81, [7]], "eventSummary / listPublicEvents");
    eq(await balance(ev.id), [], "สมดุล");
  });
  await st("C-6", "อีเวนต์ไม่มีรอบ (ข้อมูลแทรกตรง · OC-3): eventSummary / listPublicEvents ใช้ I-1 (ตั๋วไม่ VOID ของออเดอร์ PENDING|PAID) ไม่ใช่สำเนา — สำเนาตรง ⇒ เท่าเดิม · สำเนาเพี้ยน 9 ⇒ sold 2 remaining 8", async () => {
    needSetup(); const ev = await insertRow("TicketEvent", { id: rid("e"), tenantId: tA, unitId: uA, name: "C6 ไม่มีรอบ", startAt: START, status: "PUBLISHED", updatedAt: new Date() });
    const ty = await insertRow("TicketType", { id: rid("ty"), tenantId: tA, unitId: uA, eventId: ev, name: "C6", priceSatang: 100, quota: 10, sold: 2, sortOrder: 0, active: true, updatedAt: new Date() });
    const o = await insertRow("TicketOrder", { id: rid("o"), tenantId: tA, unitId: uA, eventId: ev, orderNo: `TO-C6-${hex(3)}`, buyerName: "เดิม", status: "PAID", totalSatang: 300, channel: "STAFF", updatedAt: new Date() });
    const oc = await insertRow("TicketOrder", { id: rid("o"), tenantId: tA, unitId: uA, eventId: ev, orderNo: `TO-C6c-${hex(3)}`, buyerName: "เดิม", status: "CANCELLED", totalSatang: 100, channel: "STAFF", updatedAt: new Date() });
    for (const [oid, stt] of [[o, "VALID"], [o, "CHECKED_IN"], [o, "VOID"], [oc, "VOID"]] as const) await insertRow("TicketAdmission", { id: rid("a"), tenantId: tA, unitId: uA, eventId: ev, orderId: oid, ticketTypeId: ty, code: `TK-C6${hex(4)}`, priceSatang: 100, status: stt, updatedAt: new Date() });
    eq((await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketSession" WHERE "eventId" = $1`, [ev]))[0].n, 0, "ฟิกซ์เจอร์ไม่มีรอบ");
    const read = async () => { const s = await svc("eventSummary", tA, uA, ev); const lp = asArr(await svcFn("listPublicEvents")(tA, uA)).find((e) => e.id === ev); return [s.quota, s.sold, s.remaining, asArr(lp?.types).map((x) => x.remaining)]; };
    eq(await read(), [10, 2, 8, [8]], "สำเนาตรง (เท่าเดิม)");
    await setCopy([ty], 9); eq(await read(), [10, 2, 8, [8]], "สำเนาเพี้ยน ⇒ ต้องใช้ I-1");
    eq((await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketSession" WHERE "eventId" = $1`, [ev]))[0].n, 0, "ตัวอ่านไม่สร้างรอบ");
  });
  // ── รอบแก้ผู้ตรวจโค้ด a4 (ข้อ 2 ก–ค): ทางสำรองของ starTotalsTx (ไม่มีรอบเริ่มต้น + ประเภทไม่มีแถว (type,"*")) ──
  /** อีเวนต์ PUBLISHED + ประเภท quota 10 ไม่มีแถว (type,"*") + รอบเดียวที่ startsAt ≠ TicketEvent.startAt (ไม่มีรอบเริ่มต้น) */
  const mkFallback = async (tag: string) => {
    const ev = await insertRow("TicketEvent", { id: rid("e"), tenantId: tA, unitId: uA, name: `${tag} ไม่มีรอบเริ่มต้น`, startAt: START, status: "PUBLISHED", updatedAt: new Date() });
    const ty = await insertRow("TicketType", { id: rid("ty"), tenantId: tA, unitId: uA, eventId: ev, name: tag, priceSatang: 100, quota: 10, sold: 0, sortOrder: 0, active: true, updatedAt: new Date() });
    const ss = await insertRow("TicketSession", { id: rid("s"), tenantId: tA, unitId: uA, eventId: ev, startsAt: addMin(START, 1440), endsAt: addMin(START, 1500), localDate: thaiDate(addMin(START, 1440)), status: "OPEN", sold: 0, held: 0, reserved: 0, version: 0, updatedAt: new Date() });
    const ord = async (stt: string, adm: string[], unitId = uA) => { const o = await insertRow("TicketOrder", { id: rid("o"), tenantId: tA, unitId, eventId: ev, orderNo: `TO-${tag}-${hex(3)}`, buyerName: "เดิม", status: stt, totalSatang: 100 * adm.length, channel: "STAFF", updatedAt: new Date() });
      for (const a of adm) await insertRow("TicketAdmission", { id: rid("a"), tenantId: tA, unitId, eventId: ev, orderId: o, ticketTypeId: ty, sessionId: ss, code: `TK-${tag}${hex(4)}`, priceSatang: 100, status: a, updatedAt: new Date() }); return o; };
    const hold = async (qty: number, status = "ACTIVE", unitId = uA) => insertRow("TicketHold", { id: rid("h"), tenantId: tA, unitId, sessionId: ss, channel: "LIFF", lines: JSON.stringify([{ ticketTypeId: ty, qty }]), qty, purpose: "PAYMENT", capKeyHash: hex(8), requestHash: hex(8), idempotencyKey: ikey(), status, expiresAt: addMin(new Date(), 60), updatedAt: new Date() });
    eq((await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketChannelQuota" WHERE "ticketTypeId" = $1`, [ty]))[0].n, 0, "ฟิกซ์เจอร์ไม่มีแถว (type,\"*\")");
    return { ev, ty, ss, ord, hold };
  };
  const sumOf = async (ev: string) => { const s = await svc("eventSummary", tA, uA, ev); return [s.quota, s.sold, s.remaining]; };
  await st("C-7", "ทางสำรอง starTotalsTx (มีรอบแต่ไม่มีรอบเริ่มต้น · ประเภทไม่มีแถว (type,\"*\")): hold ACTIVE ถูกนับเป็น held — ขาย PAID 2 + ถือ 3 ⇒ eventSummary sold 5 remaining 5 (เดิม held 0 ⇒ remaining 8)", async () => {
    needSetup(); const f = await mkFallback("C7"); await f.ord("PAID", ["VALID", "VALID"]); await f.hold(3);
    eq(await sumOf(f.ev), [10, 5, 5], "[quota, sold+held, remaining]");
  });
  await st("C-8", "ทางสำรอง: ตั๋ว VALID ในออเดอร์ CANCELLED ไม่ถูกนับ (กัน mutant ตัดเงื่อนไข PENDING|PAID) · PENDING นับ · VOID ไม่นับ", async () => {
    needSetup(); const f = await mkFallback("C8"); await f.ord("CANCELLED", ["VALID", "VALID", "CHECKED_IN"]); await f.ord("PENDING", ["VALID", "VOID"]); await f.ord("PAID", ["CHECKED_IN"]);
    eq(await sumOf(f.ev), [10, 2, 8], "[quota, sold+held, remaining]");
  });
  await st("C-9", "ทางสำรอง: ตั๋ว/hold ของหน่วยอื่น และ hold ไม่ ACTIVE (EXPIRED/RELEASED/CONVERTED) ไม่ถูกนับ (กัน mutant ตัด unitId / ACTIVE) — ขาย PAID 1 ของหน่วยนี้ ⇒ sold 1 remaining 9", async () => {
    needSetup(); const f = await mkFallback("C9"); await f.ord("PAID", ["VALID"]);
    await f.ord("PAID", ["VALID", "VALID", "VALID"], uBig); await f.hold(4, "ACTIVE", uBig);
    for (const stt of ["EXPIRED", "RELEASED", "CONVERTED"]) await f.hold(1, stt);
    eq(await sumOf(f.ev), [10, 1, 9], "[quota, sold+held, remaining]");
  });
  groupLine("C");

  // ═══════════════ L. ล็อก 1b′ FOR SHARE · ผู้รอจริง · ไม่มี 40P01 ═══════════════
  console.log("\n── L: ชั้น 1b′ (FOR SHARE) · คำสั่งประเภทยังถือ FOR UPDATE · ผู้รอล็อกจริงทั้งสองลำดับ ──");
  await st("L-1", "ขายประเภทเดียวต่างรอบพร้อมกัน (2 การเชื่อมต่อจริง): A ค้างหลังได้ 1b′ (รอบ S1) ⇒ B (รอบ S2) ไม่ถูก A ขวาง (ไม่มี wait Lock) และจบก่อนปล่อย A · ลำดับ A commit / A ล้มหลังได้ล็อก · ไม่มี 40P01 · I-1 ถูก", async () => {
    needSetup(); const got: unknown[] = [];
    for (const variant of ["commit", "abort"] as const) {
      const ev = await mkEvent(`L1${variant}`, 50, 1); const [S1, S2] = ev.ss; const t = ev.types[0]; const K = advKey();
      const drop = await stallSession(`l1${variant}`, S1, K, variant === "abort");
      let wb: number[] = []; let early = false; let rs: Rec[] = []; let aPid = 0;
      let x = null as Awaited<ReturnType<typeof startStalled>> | null;
      try {
        x = await startStalled(K, () => order(ev.id, [[t, 1]], { sessionId: S1 })); aPid = x.aPid;
        let bDone = false; const pb = order(ev.id, [[t, 2]], { sessionId: S2 }).then((r) => { bDone = true; return r; });
        wb = await blockedBy(aPid, 1, 4000); const t0 = Date.now(); while (!bDone && Date.now() - t0 < 8000) await sleep(50); early = bDone;
        await x.b.release(); rs = await withTimer(Promise.all([x.pa, pb]), 30_000, "L-1");
      } finally { if (x) await x.b.release(); await drop(); }
      got.push([variant, aPid > 0, wb.length, early, rs[1]?.ok, rs.some(isDeadlock), variant === "commit" ? rs[0]?.ok : rs[0]?.ok !== true, await balance(ev.id)]);
    }
    eq(got, [["commit", true, 0, true, true, false, true, []], ["abort", true, 0, true, true, false, true, []]], "[ลำดับ, A ค้าง, B ถูก A ขวาง, B จบก่อนปล่อย, B สำเร็จ, 40P01, A, สมดุล]");
  });
  await st("L-2", "ชนิดล็อก 1b′ ของเส้นขาย/ถือ/ยกเลิก/ตัวกวาด (SN-3 · OC-2): ณ จุดค้างหลัง 1b′ ตัวตรวจอื่น FOR SHARE NOWAIT = FREE (SHARE) แต่ FOR UPDATE NOWAIT = LOCKED (ยังถือ) — createOrder · sellable hold · cancelOrder · expireHolds (รอบแก้ a4)", async () => {
    needSetup(); const got: unknown[] = [];
    for (const path of ["createOrder", "hold", "cancelOrder", "expire"] as const) {
      const ev = await mkEvent(`L2${path}`); const t = ev.types[0]; const pre = path === "cancelOrder" ? String(okR(await order(ev.id, [[t, 2]]), "ตั้งต้น").orderId) : "";
      if (path === "expire") okR((await holdOf(sctx(T0, "COUNTER"), [line(ev.id, ev.s, [[t, 1]])])).h, "hold ตั้งต้น (รอหมดเวลา)"); // รอบแก้ a4 (ข้อ 2 จ): expireSessionHoldsTx
      const K = advKey(); const drop = await stallSession(`l2${path}`, ev.s, K); let p: string[] = []; let r: Rec = {}; let aPid = 0;
      let x = null as Awaited<ReturnType<typeof startStalled>> | null;
      try {
        x = await startStalled(K, () => path === "createOrder" ? order(ev.id, [[t, 1]]) : path === "hold" ? holdOf(sctx(T0, "LIFF"), [line(ev.id, ev.s, [[t, 1]])]).then((h) => h.h) : path === "cancelOrder" ? svc("cancelOrder", C(), pre) : expire(addMin(T0, 11))); aPid = x.aPid;
        p = [await probe("TicketType", t, "FOR SHARE"), await probe("TicketType", t, "FOR UPDATE")];
        await x.b.release(); r = await withTimer(x.pa, 30_000, "L-2");
      } finally { if (x) await x.b.release(); await drop(); }
      got.push([path, aPid > 0, ...p, path === "expire" ? Number(r.expired ?? 0) >= 1 : r.ok !== "THROW" && r.ok !== false]);
    }
    eq(got, [["createOrder", true, "FREE", "LOCKED", true], ["hold", true, "FREE", "LOCKED", true], ["cancelOrder", true, "FREE", "LOCKED", true], ["expire", true, "FREE", "LOCKED", true]], "[เส้น, ค้าง, FOR SHARE, FOR UPDATE, สำเร็จ]");
  });
  await st("L-3", "updateTicketType{quota} (FOR UPDATE) ∥ ขาย (FOR SHARE) ทั้งสองลำดับ: ผู้มาทีหลังรอล็อกจริง (ถูกผู้ค้างขวาง) · updateTicketType ค้างอยู่ ⇒ KEY SHARE NOWAIT บน TicketType = LOCKED (คง FOR UPDATE) · ไม่มี 40P01 · quota ทุกรอบตาม · ขายสำเร็จ · I-1 ถูก", async () => {
    needSetup(); const got: unknown[] = [];
    for (const first of ["sale", "update"] as const) {
      const ev = await mkEvent(`L3${first}`, 50, 1); const t = ev.types[0]; const K = advKey(); const nq = first === "sale" ? 40 : 45;
      const drop = first === "sale" ? await stallSession("l3s", ev.ss[0], K)
        : await trig("l3u", "TicketChannelQuota", `NEW."ticketTypeId" = ${lit(t)} AND NEW.channel = '*' AND NEW.quota <> OLD.quota`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`);
      const doSale = () => order(ev.id, [[t, 1]], { sessionId: first === "sale" ? ev.ss[0] : ev.ss[1] });
      const doUpd = () => svc("updateTicketType", C(), t, { quota: nq });
      let wb: number[] = []; let pr = "-"; let rs: Rec[] = []; let aPid = 0;
      let x = null as Awaited<ReturnType<typeof startStalled>> | null;
      try {
        x = await startStalled(K, first === "sale" ? doSale : doUpd); aPid = x.aPid;
        if (first === "update") pr = await probe("TicketType", t, "FOR KEY SHARE");
        const pb = first === "sale" ? doUpd() : doSale(); wb = await blockedBy(aPid, 1, 4000);
        await x.b.release(); rs = await withTimer(Promise.all([x.pa, pb]), 30_000, "L-3");
      } finally { if (x) await x.b.release(); await drop(); }
      const sale = first === "sale" ? rs[0] : rs[1], upd = first === "sale" ? rs[1] : rs[0];
      const qs = (await q<{ quota: number }>(`SELECT quota FROM "TicketChannelQuota" WHERE "ticketTypeId" = $1 AND channel = '*' ORDER BY "sessionId"`, [t])).map((r) => r.quota);
      got.push([first, aPid > 0, wb.length >= 1, pr, rs.some(isDeadlock), sale?.ok, upd?.ok !== "THROW", qs, await balance(ev.id)]);
    }
    eq(got, [["sale", true, true, "-", false, true, true, [40, 40], []], ["update", true, true, "LOCKED", false, true, true, [45, 45], []]], "[ผู้มาก่อน, ค้าง, ผู้รอจริง, KEY SHARE, 40P01, ขาย, update, quota, สมดุล]");
  });
  await st("L-4", "deactivateTicketType ∥ ขาย และ setTypeDefaultQuota(NONE) ∥ ขาย ทั้งสองลำดับ: ผู้รอจริง · ไม่มี 40P01 · ปิดก่อน ⇒ ขาย \"ประเภทตั๋วนี้ปิดขายแล้ว\" · ขายก่อน ⇒ ขายสำเร็จแล้วปิด · setTypeDefaultQuota ค้าง ⇒ KEY SHARE NOWAIT = LOCKED (คง FOR UPDATE) · quota ตาม · I-1 ถูก", async () => {
    needSetup(); const got: unknown[] = [];
    for (const [cmd, first] of [["deact", "sale"], ["deact", "cmd"], ["tdq", "sale"], ["tdq", "cmd"]] as const) {
      const ev = await mkEvent(`L4${cmd}${first}`); const t = ev.types[0]; const K = advKey();
      const drop = first === "sale" ? await stallSession(`l4${cmd}`, ev.s, K)
        : cmd === "deact" ? await trig("l4d", "TicketType", `NEW.id = ${lit(t)} AND OLD.active AND NOT NEW.active`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`)
          : await trig("l4q", "TicketType", `NEW.id = ${lit(t)} AND NEW.quota <> OLD.quota`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`);
      const doSale = () => order(ev.id, [[t, 1]]);
      const doCmd = () => cmd === "deact" ? svc("deactivateTicketType", C(), t) : svc("setTypeDefaultQuota", as(), { unitId: uA, ticketTypeId: t, quota: 33, applyTo: "NONE" });
      let wb: number[] = []; let pr = "-"; let rs: Rec[] = []; let aPid = 0;
      let x = null as Awaited<ReturnType<typeof startStalled>> | null;
      try {
        x = await startStalled(K, first === "sale" ? doSale : doCmd); aPid = x.aPid;
        if (first === "cmd" && cmd === "tdq") pr = await probe("TicketType", t, "FOR KEY SHARE");
        const pb = first === "sale" ? doCmd() : doSale(); wb = await blockedBy(aPid, 1, 4000);
        await x.b.release(); rs = await withTimer(Promise.all([x.pa, pb]), 30_000, "L-4");
      } finally { if (x) await x.b.release(); await drop(); }
      const sale = first === "sale" ? rs[0] : rs[1], c = first === "sale" ? rs[1] : rs[0];
      const ty = (await q<{ active: boolean; quota: number }>(`SELECT active, quota FROM "TicketType" WHERE id = $1`, [t]))[0];
      const saleRes = sale?.ok === true ? "OK" : String(sale?.reason ?? fmt(sale));
      got.push([cmd, first, aPid > 0, wb.length >= 1, pr, rs.some(isDeadlock), c?.ok !== "THROW" && c?.ok !== false, saleRes, cmd === "deact" ? ty.active : ty.quota, await balance(ev.id)]);
    }
    eq(got, [
      ["deact", "sale", true, true, "-", false, true, "OK", false, []],
      ["deact", "cmd", true, true, "-", false, true, "ประเภทตั๋วนี้ปิดขายแล้ว", false, []],
      ["tdq", "sale", true, true, "-", false, true, "OK", 33, []],
      ["tdq", "cmd", true, true, "LOCKED", false, true, "OK", 33, []],
    ], "[คำสั่ง, ผู้มาก่อน, ค้าง, ผู้รอจริง, KEY SHARE, 40P01, คำสั่งสำเร็จ, ขาย, active/quota, สมดุล]");
  });
  groupLine("L");

  // ═══════════════ S. โครงสร้าง ═══════════════
  console.log("\n── S: โครงสร้างโค้ด ──");
  await st("S-1", "grep `copyAddTx|copyResyncTx` ใน src/ = 0 · ไม่มีการเขียน TicketType.sold แบบ inline (SQL SET \"sold\" · prisma ticketType.update*/upsert มี sold) · lockTypesTx ใช้ FOR SHARE (ไม่มี FOR UPDATE) · ticket/index.ts ไม่ส่งออก setChannelQuota (MINOR-12) · setChannelQuotaAs ยังส่งออก · sessions.setChannelQuota ยังมี (ชุด a1 import ตรง)", async () => {
    const hits = walk(join(ROOT, "src")).filter((f) => /copyAddTx|copyResyncTx/.test(readFileSync(f, "utf8"))).map((f) => f.slice(ROOT.length + 1));
    // รอบแก้ a4 (ข้อ 2 ง): การเขียนสำเนาแบบ inline — SQL UPDATE "TicketType" … SET … "sold" = · prisma ticketType.update*/upsert ที่มี sold ในอาร์กิวเมนต์
    const sqlW = /UPDATE\s+"TicketType"[^`;]*?\bSET\b[^`;]*?"?\bsold"?\s*=/;
    const prismaW = (src: string) => [...src.matchAll(/\.ticketType\.(?:update|updateMany|upsert)\s*\(([\s\S]*?)\)\s*;/g)].some((m) => /\bsold\b/.test(m[1]));
    eq([sqlW.test(`UPDATE "TicketType" t SET "sold" = c."n"`), sqlW.test(`UPDATE "TicketType" SET "quota" = 1`), prismaW(`await db.ticketType.update({ where: { id }, data: { sold: { increment: 1 } } });`), prismaW(`await db.ticketType.update({ where: { id }, data: { quota: 1 } });`)],
      [true, false, true, false], "ตัวควบคุมของ regex การเขียน inline");
    const inline = walk(join(ROOT, "src")).filter((f) => { const t = readFileSync(f, "utf8"); return sqlW.test(t) || prismaW(t); }).map((f) => f.slice(ROOT.length + 1));
    eq(inline, [], "ไฟล์ที่เขียน TicketType.sold แบบ inline");
    const lt = fnBody(srcOf("src/lib/modules/ticket/quota.ts"), "lockTypesTx");
    const idx = srcOf("src/lib/modules/ticket/index.ts").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    const facExports = /export\s*\{[^}]*\bsetChannelQuota\b(?!As)[^}]*\}/.test(idx);
    eq([hits, !!lt, /FOR SHARE/.test(lt), /FOR UPDATE/.test(lt), facExports, typeof FAC.mod?.setChannelQuota, typeof FAC.mod?.setChannelQuotaAs, typeof SES.mod?.setChannelQuota],
      [[], true, true, false, false, "undefined", "function", "function"], "[ไฟล์ที่ยังอ้าง copy*, มี lockTypesTx, FOR SHARE, FOR UPDATE, index ส่งออก setChannelQuota, facade.setChannelQuota, facade.setChannelQuotaAs, sessions.setChannelQuota]");
  });
  groupLine("S");

  // ═══════════════ T. วัดเวลา (รายงานอย่างเดียว · OQ274) ═══════════════
  console.log("\n── T: วัดเวลา addTicketTypeAs บนอีเวนต์ 1,200 รอบ (รายงาน ไม่ตัดสิน) ──");
  await st("T-1", "addTicketTypeAs บนอีเวนต์ 1,200 รอบ (ประเภทเดิม 1 ตัวมีแถวครบ) สำเร็จ · แถวใหม่ 1,200 แถว · เวลา (วินาที) ใน JSON_SUMMARY.timing", async () => {
    needSetup(); const N = 1200; const t0 = Date.now(); const ev = await mkEvent("T1", 20, N - 1, uBig); timing.fixtureSec = (Date.now() - t0) / 1000;
    eq(ev.ss.length, N, "จำนวนรอบ");
    const t1 = Date.now(); const r = await svc("addTicketTypeAs", as(), { unitId: uBig, eventId: ev.id, name: "T1 ใหม่", priceSatang: 5000, quota: 20 }); const sec = (Date.now() - t1) / 1000;
    timing.addTicketTypeAs = { sessions: N, seconds: sec, ok: r.ok }; console.log(`  ⏱  addTicketTypeAs ${N} รอบ = ${sec.toFixed(2)} วิ (ฟิกซ์เจอร์ ${Number(timing.fixtureSec).toFixed(1)} วิ)`);
    okR(r, "addTicketTypeAs");
    eq((await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketChannelQuota" WHERE "ticketTypeId" = $1 AND channel = '*'`, [String(r.ticketTypeId)]))[0].n, N, "แถวใหม่ทุกรอบ");
  });
  groupLine("T");

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : cks.some((c) => c.res === "NOTBUILT") ? 2 : 0;
} catch (e) { record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e)); exitCode = 1; }
finally {
  for (const s of dropSql) await pool.query(s).catch(() => undefined);
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS K1.2 a4 · หยุดสำเนา TicketType.sold + 1b′ FOR SHARE =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut, timing })}`);
process.exit(exitCode);
