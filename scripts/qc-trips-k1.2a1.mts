// QC — TRIPS K1.2 รอบ a1 · ตั๋วฝั่งร้าน: กลุ่มช่องทาง 4 กลุ่ม · setChannelQuota · ชั้นล็อก E · อ่านสถานะอีเวนต์ซ้ำ · SellCounter เส้นเดิม · dueAt = hold.expiresAt · migration ticket_k12
// oracle ของผู้เขียนข้อสอบรอบ 0 — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ผู้คุมตัดสิน · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// สัญญา: ledger/trips-briefs/K1.2-current.md ส่วน a1 (§2–§7 · ชี้ขาด) · reviews/K1.2-brief-review.md (B-1 · §9 "ผู้รอล็อกจริง" ข้อ 1 2 3 6 9 12 14 · M-1 M-2)
//
// ═══ สัญญาชื่อ (SN) ═══
// SN-1 migration: prisma/migrations/20270212000000_ticket_k12/{migration.sql,down.sql} · SET lock_timeout … RESET · ทุก CREATE/ADD COLUMN มี IF NOT EXISTS · ฟังก์ชัน CREATE OR REPLACE ·
//      ไม่มี CHECK/ADD CONSTRAINT บนตารางเดิม · ไม่มี CREATE TYPE / DROP ใน migration.sql · ทั้งไฟล์รัน 2 ครั้งติดกันได้
// SN-2 คอลัมน์: TicketEvent.saleMode text NOT NULL default 'SESSION' · TicketType.validDays integer NULL · TicketType.maxEntries integer NOT NULL default 1
// SN-3 ฟังก์ชัน: ticket_v2_qgroup(text) RETURNS text IMMUTABLE — WEB LIFF EMBED CHAT_AI API ONLINE→WEB · COUNTER POS STAFF→COUNTER · AGENT_PORTAL AGENT_LINK AGENT_API→AGENT_PORTAL · OTA IMPORT→OTA · อื่น NULL
//      ticket_v2_i1c(p_tenant, p_unit, p_session, p_type /*NULL = ทุกประเภท*/, p_group) RETURNS TABLE(sold int, held int) STABLE (นิยาม §2 :31–:33)
// SN-4 บล็อกนับใหม่ระหว่าง `-- BEGIN ticket_k12_recount` / `-- END ticket_k12_recount` (ไม่มี DDL/คุมธุรกรรม/ชื่อ schema) · ลบแถวช่องทางชื่อดิบ · UPDATE แถว channel <> '*' ด้วย i1c
// SN-5 down.sql: DROP FUNCTION 2 ตัว + DROP COLUMN 3 ตัว เท่านั้น
// SN-6 `src/lib/modules/ticket/quota.ts` ส่งออก QUOTA_GROUPS = ["WEB","COUNTER","AGENT_PORTAL","OTA"] · quotaChannelOf(ch) (= ticket_v2_qgroup ทุกค่า · ค่าไม่รู้จัก ⇒ null)
// SN-7 ticket/sessions ส่งออก setChannelQuota (facade ถอดใน a4 · MINOR-12)(ctx {tenantId, unitId}, {sessionId, ticketTypeId|null, channel: 4 กลุ่ม, quota: 0–1,000,000 | null})
//      ⇒ {ok:true, row: {id, sessionId, ticketTypeId, channel, quota, sold, held} | null} | {ok:false, code, reason?, details?} · ไม่ throw
//      รหัส: NOT_FOUND · VALIDATION (reason SESSION_CANCELLED | TYPE_NOT_IN_EVENT | fields) · QUOTA_BELOW_SOLD (details {sold, held}) · BUSY
// SN-8 ชั้น E = SELECT … FROM "TicketEvent" … FOR NO KEY UPDATE (setEventStatus · updateEvent(เวลา) · addTicketType) · เส้นขาย/ยกเลิก/ตัวกวาดไม่ขอ E
//      เส้นขายอ่านสถานะอีเวนต์ซ้ำหลัง 1a: createOrder ⇒ "อีเวนต์นี้ปิดการขายแล้ว" · si hold/confirm/reserveInTx ⇒ SLOT_CLOSED details.reason "EVENT_CLOSED"
// SN-9 เลขเส้นเดิม: SellCounter series "TO:" + unitId · period = YYMMDD ไทย · orderNo "TO-YYMMDD-NNNN" · เริ่มต่อจาก max ของวันนั้น
// SN-10 sellable confirm: dues[0].dueAt = hold.expiresAt (OQ257) · สิทธิ์ใหม่ ticket.session.edit · ticket.quota.edit
//
// ═══ ค่าที่ผู้เขียนข้อสอบเลือกเมื่อใบไม่ชัด (OC) ═══
// OC-1 ข้อสอบมีสูตร I-1 / I-1c อิสระของตัวเอง (SQL ในไฟล์นี้ · ตัวตรวจสมดุล) — ไม่ใช้ฟังก์ชันของผู้สร้างเป็น oracle · M-9 เทียบฟังก์ชันกับสูตรอิสระ
// OC-2 สมดุลหลังทุกคำสั่ง: แถว (type,"*") = I-1 · แถวกลุ่ม = I-1c · TicketSession.sold/held = Σ แถว (type,"*") · held = Σ qty hold ACTIVE
// OC-3 แถวช่องทางที่ข้อสอบสร้างก่อนมีการขายแทรกด้วย SQL ยอด 0 (คงที่อยู่แล้ว) · ระหว่างมีการขายใช้ setChannelQuota
// OC-4 ctx.channel AGENT_PORTAL/OTA/IMPORT กับผู้กระทำ STAFF = ทางทดสอบกลุ่มเอเจนซี่/เว็บภายนอก (ใบ §7 C)
// OC-5 ผล setChannelQuota เมื่อ VALIDATION: reason อยู่ที่ r.reason หรือ r.details.reason (ข้อสอบยอมทั้งสอง)
// OC-6 ข้อ X "ทั้งสองลำดับ commit": ลำดับที่บังคับไม่ได้ด้วยตัวขวาง ใช้การรอที่ชั้นถัดไป (TicketType / SellCounter / รอบ id สูงสุด) — ทุกข้อพิสูจน์ผู้รอด้วย pg_locks/pg_stat_activity ก่อนปล่อย
// OC-7 การนับใหม่ของบล็อกบนฐานเลน (M-11) commit จริง (บล็อกเดียวกับที่ migration รัน · idempotent)
//
// 🔴 ร้านชั่วคราว slug `trips-k12a1-*` ลบใน finally + กวาดค้างตอนเริ่ม · migration/down/บล็อกบนฟิกซ์เจอร์รันใน tx ที่ ROLLBACK (ยกเว้น M-11 · OC-7)
// 🔴 ไม่มีโค้ด a1 = NOTBUILT ("ยังไม่สร้าง") · PC = ตัวควบคุมบวก (เขียวตั้งแต่รอบ 0 และพิสูจน์ว่าตัวตรวจจับของผิดได้) · exit FAIL ⇒ 1 · NOTBUILT ⇒ 2 · เขียวครบ ⇒ 0
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.2a1.mts
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-k1.2a1";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
pg.types.setTypeParser(1114, (s: string) => new Date(`${s.replace(" ", "T")}Z`));
pg.types.setTypeParser(1082, (s: string) => s);

// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "SKIP" | "NOTBUILT";
type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 400); } catch { return String(v); } };
const ok = (c: unknown, why: string): void => { if (!c) throw new AssertFail(why); };
const eq = (a: unknown, e: unknown, what: string): void => { if (!isDeepStrictEqual(a, e)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(e)}`); };
const nb = (what: string): never => { throw new NotBuilt(what); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
// K12_ONLY = รายการคำนำหน้า id คั่นด้วยจุลภาค — ใช้เฉพาะรันตัวกลายพันธุ์ (รันทางการไม่ตั้ง ⇒ SKIP 0)
const ONLY = (process.env.K12_ONLY ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  if (ONLY.length && !id.startsWith("PC-") && !ONLY.some((p) => id === p || id.startsWith(`${p}-`) || (p.endsWith("-") && id.startsWith(p)))) { record(id, name, "SKIP", "K12_ONLY"); return; }
  try { await fn(); record(id, name, "PASS", ""); }
  catch (e) { record(id, name, e instanceof NotBuilt ? "NOTBUILT" : "FAIL", e instanceof AssertFail || e instanceof NotBuilt ? e.message : `throw: ${errMsg(e)}`); }
};
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.replace(/-\d+$/, "") === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length} · ยังไม่สร้าง ${m.filter((c) => c.res === "NOTBUILT").length}`); };
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripSql = (s: string) => s.replace(/--[^\n]*/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `k12qc_${p}_${Date.now().toString(36)}${hex(3)}`;
const ikey = () => `qck12${hex(6)}`;
const SLUG = "trips-k12a1-", EMAIL_PREFIX = "trips-k12a1-", CTL_PREFIX = "_qc_k12_ctl_", ISO_PREFIX = "_qc_k12_iso_";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const addMin = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
const thaiDate = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
const bkkDay = () => { const d = new Date(Date.now() + 7 * 3600_000); return `${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`; };

// ═══════════════ สเปก ═══════════════
const MIG_DIR = "prisma/migrations/20270212000000_ticket_k12";
const BL_BEGIN = "-- BEGIN ticket_k12_recount", BL_END = "-- END ticket_k12_recount";
const GROUPS = ["WEB", "COUNTER", "AGENT_PORTAL", "OTA"];
const QGROUP: Record<string, string | null> = { WEB: "WEB", LIFF: "WEB", EMBED: "WEB", CHAT_AI: "WEB", API: "WEB", ONLINE: "WEB", COUNTER: "COUNTER", POS: "COUNTER", STAFF: "COUNTER",
  AGENT_PORTAL: "AGENT_PORTAL", AGENT_LINK: "AGENT_PORTAL", AGENT_API: "AGENT_PORTAL", OTA: "OTA", IMPORT: "OTA", BOGUS: null };
const SOLD_OUT_TXT = (n: string) => `ตั๋ว "${n}" เต็มแล้ว`;
const CLOSED_TXT = "อีเวนต์นี้ปิดการขายแล้ว";

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 30 });
const q = async <T extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = []) => (await pool.query<T>(sql, params)).rows;
const pgCode = (e: unknown): string => String((asRec(e) ?? {}).code ?? "");
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string) => { if (!colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [t])); return colCache.get(t) ?? []; };
async function insertRow(table: string, vals: Rec): Promise<string> {
  const v: Rec = { ...vals }; const cs = await cols(table); const names = new Set(cs.map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of cs) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    v[c.column_name] = c.column_name.endsWith("At") || t.startsWith("timestamp") ? new Date() : t === "text" ? `qc${hex(4)}` : t === "integer" ? 0 : t === "boolean" ? false : t === "jsonb" ? "{}" : t === "date" ? "2027-03-01" : null;
  }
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
async function dropStale() {
  try { for (const r of await q<{ t: string }>(`SELECT tablename AS t FROM pg_tables WHERE schemaname = current_schema() AND tablename LIKE $1`, [`${CTL_PREFIX}%`])) await pool.query(`DROP TABLE IF EXISTS "${r.t}"`); } catch { /* */ }
  try { for (const r of await q<{ s: string }>(`SELECT nspname AS s FROM pg_namespace WHERE nspname LIKE $1`, [`${ISO_PREFIX}%`])) await pool.query(`DROP SCHEMA IF EXISTS "${r.s}" CASCADE`); } catch { /* */ }
}
const tenantIds: string[] = [];

// ── ผู้รอล็อก (ใบ §1 :22 · ผลตรวจ §9) ──
type Blocker = { pid: number; release: (how?: "COMMIT" | "ROLLBACK") => Promise<void>; c: pg.Client };
async function blocker(sql: string, params: unknown[]): Promise<Blocker> {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
  await c.query("BEGIN"); await c.query(sql, params);
  const pid = Number((await c.query<{ p: number }>("SELECT pg_backend_pid() AS p")).rows[0].p);
  let done = false;
  return { c, pid, release: async (how = "COMMIT") => { if (done) return; done = true; await c.query(how).catch(() => undefined); await c.end().catch(() => undefined); } };
}
/** โพล pg_locks.granted = false (ผู้รอจริง) · direct = ที่ถูก blocker ขวางตรง */
async function waitWaiters(bpid: number, n: number, ms = 8000): Promise<{ max: number; direct: number }> {
  const t0 = Date.now(); let max = 0, direct = 0;
  while (Date.now() - t0 < ms) {
    const r = (await q<{ n: number; d: number }>(`SELECT count(DISTINCT l.pid)::int AS n, count(DISTINCT l.pid) FILTER (WHERE $1 = ANY(pg_blocking_pids(l.pid)))::int AS d
      FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid WHERE NOT l.granted AND a.datname = current_database() AND l.pid <> pg_backend_pid()`, [bpid]))[0];
    max = Math.max(max, r.n); direct = Math.max(direct, r.d);
    if (r.n >= n && direct >= 1) break;
    await sleep(20);
  }
  return { max, direct };
}
/** รอจน pid ใดถูก pid นี้ขวาง (ใช้ตรวจว่าตัวที่สองรอตัวแรก) */
async function waitBlockedBy(pidFrom: () => number[], ms = 8000): Promise<number> {
  const t0 = Date.now(); let n = 0;
  while (Date.now() - t0 < ms) { const ps = pidFrom(); n = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database() AND cardinality(pg_blocking_pids(pid)) > 0 AND pg_blocking_pids(pid) && $1::int[]`, [ps]))[0].n; if (n >= 1) break; await sleep(20); }
  return n;
}
async function probe(table: string, id: string, mode = "FOR UPDATE"): Promise<string> {
  const c = await pool.connect();
  try { await c.query("BEGIN"); await c.query(`SELECT 1 FROM "${table}" WHERE id = $1 ${mode} NOWAIT`, [id]); return "FREE"; }
  catch (e) { return pgCode(e) === "55P03" ? "LOCKED" : `ERR:${pgCode(e)}`; }
  finally { await c.query("ROLLBACK").catch(() => undefined); c.release(); }
}
const withTimer = async <T,>(p: Promise<T>, ms: number, what: string): Promise<T> => { let t: NodeJS.Timeout | undefined; try { return await Promise.race([p, new Promise<never>((_, rej) => { t = setTimeout(() => rej(new AssertFail(`${what}: ค้างเกิน ${ms / 1000} วิ`)), ms); })]); } finally { if (t) clearTimeout(t); } };
const isDeadlock = (r: Rec) => /40P01|deadlock/i.test(fmt(r));

// ═══════════════ สูตรอิสระของข้อสอบ (OC-1) ═══════════════
const QG_SQL = (x: string) => `(CASE WHEN ${x} IN ('WEB','LIFF','EMBED','CHAT_AI','API','ONLINE') THEN 'WEB' WHEN ${x} IN ('COUNTER','POS','STAFF') THEN 'COUNTER' WHEN ${x} IN ('AGENT_PORTAL','AGENT_LINK','AGENT_API') THEN 'AGENT_PORTAL' WHEN ${x} IN ('OTA','IMPORT') THEN 'OTA' END)`;
/** I-1c อิสระ: $1 tenant $2 unit $3 session $4 type|null $5 group (group NULL ⇒ I-1 ของ (type,"*")) */
const I1C_SQL = `SELECT
  (SELECT count(*)::int FROM "TicketAdmission" a
     JOIN "TicketOrder" o ON o.id = a."orderId" AND o."tenantId" = a."tenantId"
     JOIN "TicketType" t ON t.id = a."ticketTypeId" AND t."tenantId" = a."tenantId"
     JOIN "TicketEvent" e ON e.id = t."eventId" AND e."tenantId" = t."tenantId"
     JOIN "TicketSession" s ON s.id = $3 AND s."tenantId" = $1 AND s."unitId" = $2 AND s."eventId" = t."eventId"
     LEFT JOIN "TicketSession" own ON own.id = a."sessionId" AND own."tenantId" = a."tenantId" AND own."eventId" = t."eventId"
     LEFT JOIN "TicketHold" oh ON oh.id = o."holdId" AND oh."tenantId" = o."tenantId"
    WHERE a."tenantId" = $1 AND ($4::text IS NULL OR a."ticketTypeId" = $4) AND a.status::text <> 'VOID' AND o.status::text IN ('PENDING','PAID')
      AND (oh.id IS NULL OR oh.status <> 'ACTIVE')
      AND (own.id = s.id OR (own.id IS NULL AND s."startsAt" = e."startAt"))
      AND ($5::text IS NULL OR (CASE WHEN oh.id IS NOT NULL THEN ${QG_SQL("oh.channel")} WHEN o.channel = 'ONLINE' THEN 'WEB' ELSE 'COUNTER' END) = $5)) AS sold,
  (SELECT COALESCE(sum((l ->> 'qty')::int), 0)::int FROM "TicketHold" h CROSS JOIN LATERAL jsonb_array_elements(h.lines) l
    WHERE h."tenantId" = $1 AND h."unitId" = $2 AND h."sessionId" = $3 AND h.status = 'ACTIVE'
      AND ($4::text IS NULL OR COALESCE(l ->> 'ticketTypeId', l ->> 'paxTypeId') = $4) AND ($5::text IS NULL OR ${QG_SQL("h.channel")} = $5)) AS held`;
type Row = { id: string; sessionId: string; ticketTypeId: string | null; channel: string; quota: number; sold: number; held: number; tenantId: string; unitId: string };
/** ตัวตรวจสมดุล (OC-2) ของทุกรอบของอีเวนต์ — คืนรายการที่ผิด */
async function balance(eventId: string, c: { query: pg.Pool["query"] } = pool): Promise<string[]> {
  const bad: string[] = [];
  const ss = (await c.query<{ id: string; sold: number; held: number; tenantId: string; unitId: string }>(`SELECT id, sold, held, "tenantId", "unitId" FROM "TicketSession" WHERE "eventId" = $1`, [eventId])).rows;
  const copy = new Map<string, number>();
  for (const s of ss) {
    const rows = (await c.query<Row>(`SELECT * FROM "TicketChannelQuota" WHERE "sessionId" = $1`, [s.id])).rows;
    let ss2 = 0, sh = 0;
    for (const r of rows) {
      if (r.sold < 0 || r.held < 0) bad.push(`ติดลบ ${r.channel}`);
      const g = r.channel === "*" ? null : r.channel;
      if (r.channel !== "*" && !GROUPS.includes(r.channel)) { bad.push(`แถวชื่อดิบ ${r.channel}`); continue; }
      const x = (await c.query<{ sold: number; held: number }>(I1C_SQL, [s.tenantId, s.unitId, s.id, r.ticketTypeId, g])).rows[0];
      if (r.sold !== x.sold || r.held !== x.held) bad.push(`${r.ticketTypeId ? "type" : "all"}/${r.channel} ${r.sold}/${r.held} ≠ ${x.sold}/${x.held}`);
      if (r.channel === "*" && r.ticketTypeId) { ss2 += r.sold; sh += r.held; copy.set(r.ticketTypeId, (copy.get(r.ticketTypeId) ?? 0) + r.sold + r.held); }
    }
    const hq = (await c.query<{ n: number }>(`SELECT coalesce(sum(qty),0)::int AS n FROM "TicketHold" WHERE "sessionId" = $1 AND status = 'ACTIVE'`, [s.id])).rows[0].n;
    if (s.sold !== ss2 || s.held !== sh || s.held !== hq) bad.push(`session ${s.sold}/${s.held} ≠ Σ ${ss2}/${sh} · hold ${hq}`);
  }
  return bad;
}

// ═══════════════ main ═══════════════
let exitCode = 1;
const appMods: Rec[] = [];
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers(); await dropStale();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }
  const BASE_SCHEMA = (await q<{ s: string }>(`SELECT current_schema() AS s`))[0].s;
  const DBI = await tryImport("@/lib/core/db"); if (DBI.mod) appMods.push(DBI.mod);
  const SVC = await tryImport("@/lib/modules/ticket/service");
  const FAC = await tryImport("@/lib/modules/ticket");
  const SESM = await tryImport("@/lib/modules/ticket/sessions"); // ORACLE-EDIT a4 (MINOR-12): setChannelQuota ถอดจาก facade
  const QUO = await tryImport("@/lib/modules/ticket/quota");
  const SELLC = await tryImport("@/lib/core/sellable");
  const prisma = DBI.mod?.prisma;
  const svcFn = (n: string): AnyFn => { const f = SVC.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`ticket/service ไม่มี ${n}`); return f as AnyFn; };
  const call = async (n: string, ...a: unknown[]): Promise<Rec> => { try { const r = await svcFn(n)(...a); return asRec(r) ?? { ok: "VOID" }; } catch (e) { if (e instanceof AssertFail) throw e; return { ok: "THROW", e: errMsg(e), pg: pgCode(e) }; } };
  const facFn = (n: string): AnyFn => { const f = FAC.mod?.[n]; if (typeof f !== "function") nb(`facade ticket ยังไม่ส่งออก ${n}`); return f as AnyFn; };
  const sellable = (): Rec => { const s = asRec(FAC.mod?.ticketSellable); if (!s) nb("ไม่มี ticketSellable"); return s as Rec; };
  const sm = async (m: string, ...a: unknown[]): Promise<Rec> => { try { return asRec(await (sellable()[m] as AnyFn).apply(sellable(), a)) ?? { ok: "NONE" }; } catch (e) { if (e instanceof NotBuilt) throw e; return { ok: "THROW", e: errMsg(e), pg: pgCode(e) }; } };
  const scq = async (ctx: Rec, input: Rec): Promise<Rec> => { const f = (SESM.mod?.setChannelQuota ?? FAC.mod?.setChannelQuota) as AnyFn; if (typeof f !== "function") nb("ticket/sessions ยังไม่ส่งออก setChannelQuota"); try { return asRec(await f(ctx, input)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const V = (r: Rec, w: string): unknown => { ok(r.ok === true, `${w}: ${fmt(r)}`); return r.value; };
  const codeR = (r: Rec, code: string | string[], w: string) => { const cs = Array.isArray(code) ? code : [code]; ok(r.ok === false && cs.includes(String(r.code)), `${w}: ต้อง ${cs.join("|")} ได้ ${fmt(r)}`); };
  const reasonOf = (r: Rec) => String(r.reason ?? asRec(r.details)?.reason ?? "");
  const inTx = async (tenantId: string, unitId: string, body: (tx: unknown) => Promise<unknown>): Promise<Rec> => {
    const db = asRec((DBI.mod?.tenantDb as AnyFn)({ tenantId, unitId })) ?? {};
    try { return asRec(await (db.$transaction as AnyFn).call(db, body, { timeout: 60_000, maxWait: 60_000 })) ?? { ok: true }; }
    catch (e) { const c = (e as { code?: unknown }).code; return typeof c === "string" && /^[A-Z_]+$/.test(c) ? { ok: false, code: c, thrown: true } : { ok: "THROW", e: errMsg(e), pg: String(c ?? "") }; }
  };
  const migSql = read(`${MIG_DIR}/migration.sql`), downSql = read(`${MIG_DIR}/down.sql`);
  const bi = migSql.indexOf(BL_BEGIN), ei = migSql.indexOf(BL_END);
  const BLOCK = bi >= 0 && ei > bi ? migSql.slice(bi + BL_BEGIN.length, ei) : "";
  const hasFn = async (n: string) => (await q(`SELECT 1 FROM pg_proc p JOIN pg_namespace s ON s.oid = p.pronamespace WHERE s.nspname = current_schema() AND p.proname = $1`, [n])).length > 0;
  const A1 = !!migSql && (await hasFn("ticket_v2_qgroup")) && (await hasFn("ticket_v2_i1c"));
  const needA1 = () => { if (!migSql) nb(`ยังไม่มี ${MIG_DIR}/migration.sql`); if (!A1) nb("migration ticket_k12 ยังไม่ลงฐานเลน (ไม่มี ticket_v2_qgroup/ticket_v2_i1c)"); };

  // ═══════════════ PC. ตัวควบคุมบวก ═══════════════
  console.log("\n── PC: ตัวควบคุม (เขียวตั้งแต่รอบ 0 · พิสูจน์ว่าตัวตรวจจับของผิดได้) ──");
  const CTL = `${CTL_PREFIX}${STAMP}`; let ctlErr = "";
  try { await pool.query(`CREATE TABLE "${CTL}" (id text PRIMARY KEY, v int NOT NULL DEFAULT 0)`); } catch (e) { ctlErr = errMsg(e); }
  const ctlRow = async () => { const id = rid("ctl"); await pool.query(`INSERT INTO "${CTL}" (id) VALUES ($1)`, [id]); return id; };
  await st("PC-1", "ฐาน qc-trips ต่อได้ · ร้าน seed อยู่ · โมดูล ticket/service + facade + sellable โหลดได้", async () => {
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug = 'andaman-dive'`))[0]?.n, 1, "seed");
    ok(SVC.mod && FAC.mod && SELLC.mod && !ctlErr, `${SVC.err} ${FAC.err} ${ctlErr}`);
  });
  await st("PC-2", "ตัวตรวจผู้รอ: ถือแถว แล้วอีกการเชื่อมต่อ UPDATE แถวเดียวกัน ⇒ pg_locks.granted = false เห็นจริง (direct ≥ 1) · ไม่ถือ ⇒ ไม่เห็น", async () => {
    ok(!ctlErr, ctlErr); const id = await ctlRow();
    const b = await blocker(`SELECT 1 FROM "${CTL}" WHERE id = $1 FOR UPDATE`, [id]); const c2 = await pool.connect(); let w = { max: 0, direct: 0 };
    try { await c2.query("BEGIN"); const p = c2.query(`UPDATE "${CTL}" SET v = v + 1 WHERE id = $1`, [id]); w = await waitWaiters(b.pid, 1, 5000); await b.release(); await p; await c2.query("COMMIT"); } finally { await b.release(); c2.release(); }
    ok(w.direct >= 1, `ไม่เห็นผู้รอ ${fmt(w)}`);
    const b2 = await blocker(`SELECT 1`, []); const w2 = await waitWaiters(b2.pid, 1, 300); await b2.release(); eq(w2.direct, 0, "ไม่มีผู้รอแต่เห็น");
  });
  await st("PC-3", "ตัวจับ 40P01: ล็อกสลับลำดับ ⇒ เห็น 40P01 · probe NOWAIT แยก FOR NO KEY UPDATE / FOR KEY SHARE ได้ (KEY SHARE เข้ากันกับ NO KEY UPDATE)", async () => {
    ok(!ctlErr, ctlErr); const r1 = await ctlRow(), r2 = await ctlRow();
    const a = await pool.connect(), b = await pool.connect(); const codes: string[] = [];
    try {
      await a.query("BEGIN"); await b.query("BEGIN");
      await a.query(`SELECT 1 FROM "${CTL}" WHERE id = $1 FOR UPDATE`, [r1]); await b.query(`SELECT 1 FROM "${CTL}" WHERE id = $1 FOR UPDATE`, [r2]);
      const pa = a.query(`SELECT 1 FROM "${CTL}" WHERE id = $1 FOR UPDATE`, [r2]).then(() => "ok", (e) => pgCode(e)); await sleep(100);
      const pb = b.query(`SELECT 1 FROM "${CTL}" WHERE id = $1 FOR UPDATE`, [r1]).then(() => "ok", (e) => pgCode(e));
      codes.push(...(await withTimer(Promise.all([pa, pb]), 20_000, "PC-3")));
    } finally { await a.query("ROLLBACK").catch(() => undefined); await b.query("ROLLBACK").catch(() => undefined); a.release(); b.release(); }
    ok(codes.includes("40P01"), `ไม่เห็น 40P01 ${codes}`);
    const r3 = await ctlRow(); const bk = await blocker(`SELECT 1 FROM "${CTL}" WHERE id = $1 FOR NO KEY UPDATE`, [r3]);
    try { eq([await probe(CTL, r3, "FOR KEY SHARE"), await probe(CTL, r3, "FOR UPDATE")], ["FREE", "LOCKED"], "probe"); } finally { await bk.release(); }
  });
  await st("PC-4", "schema ชั่วคราว (LIKE + search_path) ใช้ได้ · ROLLBACK ไม่เหลือ", async () => {
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect(); const sch = `${ISO_PREFIX}pc${hex(3)}`;
    try { await c.query("BEGIN"); await c.query(`CREATE SCHEMA "${sch}"`); await c.query(`CREATE TABLE "${sch}"."TicketEvent" (LIKE "${BASE_SCHEMA}"."TicketEvent" INCLUDING ALL)`); await c.query(`SET LOCAL search_path TO "${sch}", "${BASE_SCHEMA}"`);
      eq((await c.query(`SELECT count(*)::int AS n FROM "TicketEvent"`)).rows[0].n, 0, "ว่าง"); } finally { await c.query("ROLLBACK").catch(() => undefined); await c.end().catch(() => undefined); }
    eq((await q(`SELECT 1 FROM pg_namespace WHERE nspname = $1`, [sch])).length, 0, "เหลือ schema");
  });

  // ── ร้านชั่วคราว ──
  const tA = rid("tA"), tB = rid("tB"), uA = rid("uA"), uB = rid("uB"), uN = rid("uN"), uN2 = rid("uN2"); let setupErr = "", ownerA = "", ownerB = "";
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow("Tenant", { id, name: `ทดสอบ K1.2a1 ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, updatedAt: new Date() }); tenantIds.push(id); }
    for (const [id, t, tag] of [[uA, tA, "a"], [uB, tB, "b"], [uN, tA, "n"], [uN2, tA, "n2"]] as const) await insertRow("BusinessUnit", { id, tenantId: t, type: "TICKET", name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: "{}", updatedAt: new Date() });
    for (const [tag, tenantId] of [["oa", tA], ["ob", tB]] as const) {
      const id = rid(`u${tag}`);
      await insertRow("User", { id, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() });
      await insertRow("Membership", { id: rid(`mb${tag}`), userId: id, tenantId, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: "{}", acceptedAt: new Date(), updatedAt: new Date() });
      if (tag === "oa") ownerA = id; else ownerB = id;
    }
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านไม่สำเร็จ: ${setupErr}`); }
  await st("PC-5", "ตัวตรวจสมดุลอิสระ (OC-1/OC-2) จับตัวกลายพันธุ์ได้: อีเวนต์ที่ขายผ่านทางเดิมสมดุล ⇒ [] · แก้แถว (type,COUNTER) +1 / สำเนา +1 / held รอบ +1 ⇒ เจอทั้งสาม", async () => {
    ok(!setupErr, setupErr);
    const ev = asRec(await svcFn("createEvent")({ tenantId: tA, unitId: uA }, { name: "PC5", startAt: new Date(Date.now() + 40 * 86400_000) })) ?? {};
    const ty = String((asRec(await svcFn("addTicketType")({ tenantId: tA, unitId: uA }, String(ev.id), { name: "PC5", priceSatang: 100, quota: 9 })) ?? {}).id);
    const s = (await q<{ id: string }>(`SELECT id FROM "TicketSession" WHERE "eventId" = $1`, [ev.id]))[0].id;
    const cq = await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uA, sessionId: s, ticketTypeId: ty, channel: "COUNTER", quota: 9, sold: 0, held: 0 });
    const o = await call("createOrder", { tenantId: tA, unitId: uA }, { eventId: ev.id, buyerName: "ก", lines: [{ ticketTypeId: ty, qty: 2 }] }); ok(o.ok === true, fmt(o));
    eq(await balance(String(ev.id)), [], "ก่อนกลายพันธุ์");
    await pool.query(`UPDATE "TicketChannelQuota" SET sold = sold + 1 WHERE id = $1`, [cq]); await pool.query(`UPDATE "TicketSession" SET held = held + 1 WHERE id = $1`, [s]);
    const bad = await balance(String(ev.id));
    ok(bad.some((b) => b.includes("COUNTER")) && bad.some((b) => b.startsWith("session")), `จับไม่ครบ ${fmt(bad)}`);
  });
  groupLine("PC");

  const ctxA = { tenantId: tA, unitId: uA }, ctxB = { tenantId: tB, unitId: uB };
  const DAY = 86_400_000;
  const T0 = new Date(Math.ceil((Date.now() + 2 * 3600_000) / 60_000) * 60_000);
  const START = new Date(Date.UTC(new Date(T0.getTime() + 30 * DAY).getUTCFullYear(), new Date(T0.getTime() + 30 * DAY).getUTCMonth(), new Date(T0.getTime() + 30 * DAY).getUTCDate(), 3, 0, 0));
  const sctx = (o: { now?: Date; ch?: string; tenant?: string; unit?: string; user?: string } = {}) => ({ tenantId: o.tenant ?? tA, unitId: o.unit ?? uA, channel: o.ch ?? "COUNTER", actor: { kind: "STAFF", userId: o.user ?? (ownerA || "x") }, now: o.now ?? T0, locale: "th" });
  const line = (eventId: string, slotId: string, pax: [string, number][], unitId = uA) => ({ productKind: "TICKET", unitId, productId: eventId, slotId, pax: pax.map(([paxTypeId, qty]) => ({ paxTypeId, qty })) });
  const mkEvent = async (ctx: Rec, name: string, types: { name: string; quota: number; priceSatang?: number }[] = [], publish = true) => {
    const ev = asRec(await svcFn("createEvent")(ctx, { name, venue: "ลาน", startAt: START, endAt: addMin(START, 180) })) ?? {};
    const ids: string[] = []; for (const t of types) ids.push(String((asRec(await svcFn("addTicketType")(ctx, String(ev.id), { name: t.name, priceSatang: t.priceSatang ?? 100, quota: t.quota })) ?? {}).id));
    if (publish) await svcFn("publishEvent")(ctx, String(ev.id));
    const s = (await q<{ id: string }>(`SELECT id FROM "TicketSession" WHERE "eventId" = $1`, [ev.id]))[0]?.id ?? "";
    return { id: String(ev.id), types: ids, s };
  };
  const holdOf = async (ctx: Rec, lines: Rec[], key = ikey()) => { const qq = await sm("quote", ctx, { lines }); const quoteId = String(asRec(qq.value)?.quoteId ?? ""); const h = await sm("hold", ctx, { quote: { lines }, quoteId, idempotencyKey: key }); return { qq, quoteId, h, holdId: String((asRec(h.value)?.holdIds as unknown[] | undefined)?.[0] ?? "") }; };
  const confirmOf = async (ctx: Rec, holdId: string, quoteId: string) => sm("confirm", ctx, { holdIds: [holdId], idempotencyKey: ikey(), quoteId, booker: { name: "ผู้จอง" }, pay: { method: "PAY_NOW" } });
  const order = (ctx: Rec, eventId: string, lines: [string, number][], extra: Rec = {}) => call("createOrder", ctx, { eventId, buyerName: "ผู้ซื้อ", lines: lines.map(([ticketTypeId, qty]) => ({ ticketTypeId, qty })), ...extra });
  const row = async (s: string, type: string | null, ch: string) => (await q<Row>(`SELECT * FROM "TicketChannelQuota" WHERE "sessionId" = $1 AND "ticketTypeId" IS NOT DISTINCT FROM $2 AND channel = $3`, [s, type, ch]))[0];
  const holdSt = async (id: string) => (await q<{ s: string }>(`SELECT status AS s FROM "TicketHold" WHERE id = $1`, [id]))[0]?.s;
  const expire = async (now: Date) => asRec(await facFn("expireHolds")(prisma, now)) ?? {};
  const addRows = async (s: string, type: string, groups: string[], quota = 50) => { for (const g of groups) { await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uA, sessionId: s, ticketTypeId: type, channel: g, quota, sold: 0, held: 0 }); await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uA, sessionId: s, ticketTypeId: null, channel: g, quota: quota * 2, sold: 0, held: 0 }); } };
  let tick = 0; const nextBase = () => new Date(T0.getTime() + (++tick) * 3 * 3600_000);

  // ═══════════════ M. migration ticket_k12 ═══════════════
  console.log("\n── M: migration ticket_k12 · ฟังก์ชันกลุ่ม · I-1c · บล็อกนับใหม่ ──");
  await st("M-1", "migration.sql: lock_timeout SET/RESET · IF NOT EXISTS ทุก CREATE/ADD COLUMN · CREATE OR REPLACE FUNCTION · ไม่มี CHECK/ADD CONSTRAINT/CREATE TYPE/DROP · มีบล็อก BEGIN/END อย่างละครั้ง ไม่มี DDL ในบล็อก", () => {
    needA1(); const s = stripSql(migSql);
    ok(/SET\s+lock_timeout/i.test(s) && /RESET\s+lock_timeout/i.test(s), "lock_timeout");
    eq([/\bDROP\b/i, /\bCHECK\s*\(/i, /ADD\s+CONSTRAINT/i, /CREATE\s+TYPE/i, /CONCURRENTLY/i, /_prisma_migrations/].filter((r) => r.test(s)).map(String), [], "คำต้องห้าม");
    eq([...s.matchAll(/ADD\s+COLUMN\s+(?!IF\s+NOT\s+EXISTS)\S+/gi), ...s.matchAll(/CREATE\s+(?:UNIQUE\s+)?(?:TABLE|INDEX)\s+(?!IF\s+NOT\s+EXISTS)\S+/gi), ...s.matchAll(/CREATE\s+FUNCTION/gi)].map((m) => m[0]), [], "รันซ้ำไม่ได้");
    eq([migSql.split(BL_BEGIN).length - 1, migSql.split(BL_END).length - 1], [1, 1], "เครื่องหมายบล็อก");
    eq([/\b(CREATE|ALTER|DROP|TRUNCATE)\b/i, /^\s*(BEGIN|COMMIT|ROLLBACK)\s*;/im, /"?public"?\s*\.\s*"/i].filter((r) => r.test(stripSql(BLOCK))).map(String), [], "ในบล็อก");
  });
  await st("M-2", "คอลัมน์: TicketEvent.saleMode text NOT NULL default 'SESSION' · TicketType.validDays integer NULL · TicketType.maxEntries integer NOT NULL default 1", async () => {
    needA1(); const g = async (t: string, c: string) => (await cols(t)).find((x) => x.column_name === c);
    const a = await g("TicketEvent", "saleMode"), b = await g("TicketType", "validDays"), c = await g("TicketType", "maxEntries");
    eq([a?.data_type, a?.is_nullable, /'SESSION'/.test(a?.column_default ?? ""), b?.data_type, b?.is_nullable, c?.data_type, c?.is_nullable, (c?.column_default ?? "").replace(/::\w+/, "")], ["text", "NO", true, "integer", "YES", "integer", "NO", "1"], "คอลัมน์");
  });
  await st("M-3", "ticket_v2_qgroup IMMUTABLE ตรงตาราง 14 ค่า + ค่าไม่รู้จัก ⇒ NULL · ticket_v2_i1c STABLE คืน (sold, held)", async () => {
    needA1();
    eq((await q<{ v: string }>(`SELECT provolatile AS v FROM pg_proc WHERE proname = 'ticket_v2_qgroup'`))[0]?.v, "i", "qgroup volatility");
    eq((await q<{ v: string }>(`SELECT provolatile AS v FROM pg_proc WHERE proname = 'ticket_v2_i1c'`))[0]?.v, "s", "i1c volatility");
    const got: Record<string, string | null> = {}; for (const k of Object.keys(QGROUP)) got[k] = (await q<{ g: string | null }>(`SELECT ticket_v2_qgroup($1) AS g`, [k]))[0].g;
    eq(got, QGROUP, "qgroup");
  });
  await st("M-4", "quota.ts: QUOTA_GROUPS = 4 กลุ่ม · quotaChannelOf ตรง ticket_v2_qgroup ทุกค่าของ SELL_CHANNELS (12) + STAFF/ONLINE + ค่าไม่รู้จัก", async () => {
    needA1(); const qc = QUO.mod?.quotaChannelOf; if (typeof qc !== "function") nb("quota.ts ยังไม่ส่งออก quotaChannelOf");
    eq(QUO.mod?.QUOTA_GROUPS, GROUPS, "QUOTA_GROUPS");
    const chs = [...((SELLC.mod?.SELL_CHANNELS as string[]) ?? []), "STAFF", "ONLINE", "BOGUS"]; eq(chs.length, 15, "จำนวน SELL_CHANNELS");
    const bad: string[] = []; for (const c of chs) { const sq = (await q<{ g: string | null }>(`SELECT ticket_v2_qgroup($1) AS g`, [c]))[0].g; const ts = (qc as AnyFn)(c) ?? null; if (sq !== ts || ts !== (QGROUP[c] ?? null)) bad.push(`${c}: sql ${sq} ts ${ts}`); }
    eq(bad, [], "ไม่ตรง");
  });
  await st("M-5", "migration.sql ทั้งไฟล์รัน 2 ครั้งติดกันบนฐานเลนที่ลงแล้ว ไม่ error (tx ROLLBACK)", async () => {
    needA1(); const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect(); let n = 0;
    try { await c.query("BEGIN"); await c.query(migSql); n = 1; await c.query(migSql); n = 2; } catch (e) { throw new AssertFail(`ครั้งที่ ${n + 1} ล้ม ${pgCode(e)} ${errMsg(e)}`); } finally { await c.query("ROLLBACK").catch(() => undefined); await c.end().catch(() => undefined); }
  });
  await st("M-6", "down.sql DROP เฉพาะฟังก์ชัน 2 + คอลัมน์ 3 · apply→down→apply ได้ (tx ROLLBACK) · หลังถอยหายครบ · ข้อมูลรอบ/แถว/hold/ออเดอร์ของ K1.1 และผล ticket_v2_i1 ไม่เปลี่ยน · หลังลงซ้ำกลับครบ", async () => {
    needA1(); ok(downSql, "ไม่มี down.sql"); const d = stripSql(downSql);
    eq([...d.matchAll(/DROP\s+TABLE/gi)].length, 0, "down.sql ห้าม DROP TABLE");
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
    const state = async () => [(await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM pg_proc WHERE proname IN ('ticket_v2_qgroup','ticket_v2_i1c')`)).rows[0].n,
      (await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM information_schema.columns WHERE table_schema = current_schema() AND ((table_name = 'TicketEvent' AND column_name = 'saleMode') OR (table_name = 'TicketType' AND column_name IN ('validDays','maxEntries')))`)).rows[0].n,
      (await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM pg_proc WHERE proname = 'ticket_v2_i1'`)).rows[0].n];
    const k11 = async () => JSON.stringify([(await c.query(`SELECT (SELECT count(*) FROM "TicketSession")::int a, (SELECT count(*) FROM "TicketChannelQuota")::int b, (SELECT count(*) FROM "TicketHold")::int c, (SELECT md5(coalesce(string_agg(id || sold || held, ',' ORDER BY id), '')) FROM "TicketChannelQuota") d, (SELECT md5(coalesce(string_agg(id || coalesce("sessionId", '-'), ',' ORDER BY id), '')) FROM "TicketOrder") e`)).rows[0],
      (await c.query(`SELECT i.sold, i.held FROM "TicketChannelQuota" q CROSS JOIN LATERAL ticket_v2_i1(q."tenantId", q."unitId", q."sessionId", q."ticketTypeId") i WHERE q.channel = '*' AND q."ticketTypeId" IS NOT NULL ORDER BY q.id LIMIT 20`)).rows]);
    try { await c.query("BEGIN"); eq(await state(), [2, 3, 1], "ก่อน"); const before = await k11(); await c.query(downSql.split("\n").filter((l) => !/_prisma_migrations/.test(l)).join("\n")); eq(await state(), [0, 0, 1], "หลังถอย (ticket_v2_i1 ของ K1.1 ต้องอยู่)"); eq(await k11(), before, "ข้อมูล/ฟังก์ชัน K1.1 หลังถอย"); await c.query(migSql); eq(await state(), [2, 3, 1], "หลังลงซ้ำ"); }
    finally { await c.query("ROLLBACK").catch(() => undefined); await c.end().catch(() => undefined); colCache.clear(); }
  });
  await st("M-7", "prisma migrate diff (ฐาน → schema): ไม่มีคำสั่งแตะ TicketEvent/TicketType นอก DROP INDEX/CONSTRAINT ที่จดใน ticket.prisma", async () => {
    needA1(); const hdr = read("prisma/schema/ticket.prisma");
    const r = spawnSync(join(ROOT, "node_modules/.bin/prisma"), ["migrate", "diff", "--from-config-datasource", "prisma.config.ts", "--to-schema", "prisma/schema", "--script"], { cwd: ROOT, env: { ...process.env, CHECKPOINT_DISABLE: "1" }, encoding: "utf8", timeout: 600_000, maxBuffer: 64 << 20 });
    ok(r.status === 0, `diff ล้ม ${r.status} ${(r.stderr ?? "").slice(-200)}`);
    const stm = stripSql(r.stdout ?? "").split(";").map((x) => x.trim().replace(/\s+/g, " ")).filter((x) => /"Ticket\w*"/.test(x));
    eq(stm.filter((x) => { const m = /^DROP INDEX "(\w+)"$/.exec(x) ?? /^ALTER TABLE "\w+" DROP CONSTRAINT "(\w+)"$/.exec(x); return !(m && hdr.includes(m[1])); }).map((x) => x.slice(0, 120)), [], "drift");
  });
  // ── ฟิกซ์เจอร์บล็อกนับใหม่ (schema ชั่วคราว) ──
  type Iso = { err: string; s1?: string; s2?: string; empty?: string; fnBad?: string[]; rows?: Row[] };
  const ISO: Iso = { err: "" };
  const LEG = ["TicketEvent", "TicketType", "TicketOrder", "TicketAdmission", "TicketSession", "TicketChannelQuota", "TicketHold", "TicketBatch", "TicketScan"];
  const isoRun = async (body: (c: pg.Client) => Promise<void>) => {
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect(); const sch = `${ISO_PREFIX}${STAMP}${hex(2)}`;
    try { await c.query("BEGIN"); await c.query(`CREATE SCHEMA "${sch}"`); for (const t of LEG) await c.query(`CREATE TABLE "${sch}"."${t}" (LIKE "${BASE_SCHEMA}"."${t}" INCLUDING ALL)`); await c.query(`SET LOCAL search_path TO "${sch}", "${BASE_SCHEMA}"`); await body(c); }
    finally { await c.query("ROLLBACK").catch(() => undefined); await c.end().catch(() => undefined); }
  };
  const isoIns = async (c: pg.Client, table: string, vals: Rec) => {
    const cs = (await c.query<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [table])).rows;
    const v: Rec = {}; const names = new Set(cs.map((x) => x.column_name)); for (const [k, x] of Object.entries(vals)) if (names.has(k)) v[k] = x;
    for (const col of cs) { if (col.column_name in v || col.is_nullable === "YES" || col.column_default !== null) continue; const t = col.data_type; v[col.column_name] = col.column_name.endsWith("At") || t.startsWith("timestamp") ? new Date() : t === "text" ? `qc${hex(3)}` : t === "integer" ? 0 : t === "boolean" ? false : t === "jsonb" ? "{}" : null; }
    const keys = Object.keys(v); await c.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => v[k]));
  };
  if (A1 && BLOCK.trim()) {
    try {
      await isoRun(async (c) => { try { await c.query(BLOCK); ISO.empty = String((await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM "TicketChannelQuota"`)).rows[0].n); } catch (e) { ISO.empty = `ERR ${errMsg(e)}`; } });
      await isoRun(async (c) => {
        const T = "isoT", U = "isoU", E = "iso_e", TY = "iso_t", TY2 = "iso_t2", S = "iso_s";
        await isoIns(c, "TicketEvent", { id: E, tenantId: T, unitId: U, name: "iso", startAt: new Date("2027-05-01T03:00:00Z"), status: "PUBLISHED" });
        for (const t of [TY, TY2]) await isoIns(c, "TicketType", { id: t, tenantId: T, unitId: U, eventId: E, name: t, priceSatang: 100, quota: 50, sold: 0, sortOrder: 0, active: true });
        await isoIns(c, "TicketSession", { id: S, tenantId: T, unitId: U, eventId: E, startsAt: new Date("2027-05-01T03:00:00Z"), localDate: "2027-05-01", status: "OPEN", sold: 0, held: 0, reserved: 0, version: 0 });
        let n = 0;
        const ord = async (ch: string, status: string, k: number, typ: string, holdId: string | null = null) => { const id = `iso_o${++n}`; await isoIns(c, "TicketOrder", { id, tenantId: T, unitId: U, eventId: E, orderNo: `TO-ISO-${n}`, buyerName: "x", status, totalSatang: 0, channel: ch, sessionId: S, holdId }); for (let i = 0; i < k; i++) await isoIns(c, "TicketAdmission", { id: `${id}_a${i}`, tenantId: T, unitId: U, eventId: E, orderId: id, ticketTypeId: typ, code: `TK-ISO${n}${i}`, priceSatang: 100, status: "VALID", sessionId: S }); };
        const hold = async (id: string, ch: string, status: string, typ: string, qty: number) => isoIns(c, "TicketHold", { id, tenantId: T, unitId: U, sessionId: S, channel: ch, lines: JSON.stringify([{ ticketTypeId: typ, paxTypeId: typ, qty }]), qty, purpose: "PAYMENT", capKeyHash: "a".repeat(64), requestHash: "b".repeat(64), idempotencyKey: `st:iso:${id}`, status, expiresAt: new Date("2030-01-01T00:00:00Z") });
        await ord("STAFF", "PAID", 2, TY); await ord("ONLINE", "PENDING", 3, TY); await ord("STAFF", "CANCELLED", 1, TY);
        await hold("iso_h1", "LIFF", "ACTIVE", TY, 2);                      // ถือก่อน deploy ด้วยชื่อดิบ ⇒ กลุ่ม WEB
        await hold("iso_h2", "AGENT_LINK", "CONVERTED", TY2, 1); await ord("STAFF", "PAID", 1, TY2, "iso_h2"); // ออเดอร์ sellable กลุ่ม AGENT_PORTAL (hold แปลงแล้ว)
        await hold("iso_h3", "POS", "ACTIVE", TY2, 4); await ord("STAFF", "PENDING", 4, TY2, "iso_h3");          // ออเดอร์ที่ hold ยัง ACTIVE ⇒ held ไม่ใช่ sold
        await hold("iso_h4", "IMPORT", "ACTIVE", TY, 1);
        let qn = 0; const qrow = (typ: string | null, ch: string, sold = 0, held = 0) => isoIns(c, "TicketChannelQuota", { id: `iso_q${++qn}`, tenantId: T, unitId: U, sessionId: S, ticketTypeId: typ, channel: ch, quota: 99, sold, held });
        await qrow(TY, "*", 5, 3); await qrow(TY2, "*", 1, 4);
        for (const g of GROUPS) { await qrow(TY, g); await qrow(null, g); await qrow(TY2, g); }   // แถวกลุ่มแทรกด้วย SQL ยอด 0 (ข้อมูลไม่คงที่)
        await qrow(TY, "LIFF", 7, 7); await qrow(null, "POS", 1, 0);                                   // แถวชื่อช่องทางดิบ
        await c.query("SAVEPOINT b1");
        try { await c.query(BLOCK); } catch (e) { ISO.err = `บล็อกล้ม ${pgCode(e)} ${errMsg(e)}`; await c.query("ROLLBACK TO SAVEPOINT b1"); return; }
        const snap = async () => JSON.stringify((await c.query(`SELECT * FROM "TicketChannelQuota" ORDER BY id`)).rows);
        ISO.s1 = await snap(); ISO.rows = (await c.query<Row>(`SELECT * FROM "TicketChannelQuota" ORDER BY id`)).rows;
        const bad: string[] = [];
        for (const typ of [TY, TY2, null]) for (const g of GROUPS) {
          const f = (await c.query<{ sold: number; held: number }>(`SELECT sold, held FROM ticket_v2_i1c($1,$2,$3,$4,$5)`, [T, U, S, typ, g])).rows[0];
          const x = (await c.query<{ sold: number; held: number }>(I1C_SQL, [T, U, S, typ, g])).rows[0];
          if (f.sold !== x.sold || f.held !== x.held) bad.push(`${typ ?? "all"}/${g} fn ${f.sold}/${f.held} อิสระ ${x.sold}/${x.held}`);
        }
        ISO.fnBad = bad;
        await c.query(BLOCK); ISO.s2 = await snap();
      });
    } catch (e) { ISO.err = ISO.err || errMsg(e); }
  }
  const needIso = () => { needA1(); if (!BLOCK.trim()) nb("ยังไม่มีบล็อก ticket_k12_recount"); ok(!ISO.err, ISO.err); ok(ISO.s1, "ไม่มีผล"); };
  const isoRow = (t: string | null, ch: string) => ISO.rows?.find((r) => r.ticketTypeId === t && r.channel === ch);
  await st("M-8", "บล็อกนับใหม่บนฟิกซ์เจอร์: ฐานว่าง ⇒ ไม่ทำอะไร · แถวชื่อดิบ (LIFF · POS) ถูกลบ · แถวกลุ่มยอด 0 ถูกแก้เป็น I-1c (hold LIFF ก่อน deploy ⇒ WEB held 2 · IMPORT ⇒ OTA · POS ACTIVE ⇒ COUNTER held 4 ไม่นับ sold · AGENT_LINK แปลงแล้ว ⇒ AGENT_PORTAL sold 1) · แถว * ไม่ถูกแตะ", () => {
    needIso(); eq(ISO.empty, "0", "ฐานว่าง");
    eq([isoRow("iso_t", "LIFF"), isoRow(null, "POS")], [undefined, undefined], "แถวชื่อดิบต้องถูกลบ");
    const v = (t: string | null, g: string) => { const r = isoRow(t, g); return r ? [r.sold, r.held] : null; };
    eq({ tWEB: v("iso_t", "WEB"), aWEB: v(null, "WEB"), tCOUNTER: v("iso_t", "COUNTER"), aCOUNTER: v(null, "COUNTER"), t2COUNTER: v("iso_t2", "COUNTER"), t2AG: v("iso_t2", "AGENT_PORTAL"), aAG: v(null, "AGENT_PORTAL"), tOTA: v("iso_t", "OTA"), aOTA: v(null, "OTA"), tStar: v("iso_t", "*") },
      { tWEB: [3, 2], aWEB: [3, 2], tCOUNTER: [2, 0], aCOUNTER: [2, 4], t2COUNTER: [0, 4], t2AG: [1, 0], aAG: [1, 0], tOTA: [0, 1], aOTA: [0, 1], tStar: [5, 3] }, "ยอดหลังนับใหม่");
  });
  await st("M-9", "ticket_v2_i1c (ฟังก์ชันผู้สร้าง) = สูตรอิสระของข้อสอบ ทุก (ประเภท|ทุกประเภท) × 4 กลุ่ม บนฟิกซ์เจอร์เดียวกัน", () => { needIso(); eq(ISO.fnBad, [], "ไม่ตรง"); });
  await st("M-10", "รันบล็อกซ้ำ ⇒ ทุกแถวทุกคอลัมน์เท่าครั้งแรก", () => { needIso(); ok(ISO.s1 === ISO.s2, "ผลต่าง"); });
  await st("M-11", "ผู้รอล็อก 14: รัน migration.sql ขณะอีกการเชื่อมต่อถือล็อกแถวบน TicketType ⇒ รอจริง แล้วล้มด้วย lock_timeout (55P03) สะอาด · ปล่อยแล้วรันซ้ำผ่าน (tx ROLLBACK)", async () => {
    needA1(); const tid = (await q<{ id: string }>(`SELECT id FROM "TicketType" LIMIT 1`))[0]?.id; ok(tid, "ไม่มีแถว TicketType");
    const b = await blocker(`SELECT 1 FROM "TicketType" WHERE id = $1 FOR SHARE`, [tid]);
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect(); let code = ""; let w = { max: 0, direct: 0 };
    try { await c.query("BEGIN"); const p = c.query(migSql).then(() => "ok", (e) => pgCode(e)); w = await waitWaiters(b.pid, 1, 4500); code = await withTimer(p, 30_000, "M-11"); }
    finally { await c.query("ROLLBACK").catch(() => undefined); await b.release(); }
    ok(w.direct >= 1, `migration ไม่รอจริง ${fmt(w)}`); eq(code, "55P03", "ต้องล้มด้วย lock_timeout");
    try { await c.query("BEGIN"); await c.query(migSql); } catch (e) { throw new AssertFail(`รันซ้ำหลังปล่อยล้ม ${errMsg(e)}`); } finally { await c.query("ROLLBACK").catch(() => undefined); await c.end().catch(() => undefined); }
  });
  await st("M-12", "ข้อมูลก่อน deploy บนฐานเลน (OC-7): hold ACTIVE ช่องทาง LIFF + แถว (type,LIFF) ชื่อดิบ + แถว (null,WEB)/(type,COUNTER) ที่แทรกยอด 0 ขณะมีออเดอร์เดิม ⇒ รันบล็อก (commit) ⇒ สมดุล · ตัวกวาดปล่อยไม่ติดลบ failed [] · cancelOrder ออเดอร์เดิมผ่าน (แก้ R2-8)", async () => {
    needA1(); ok(BLOCK.trim(), "ไม่มีบล็อก");
    const ev = await mkEvent(ctxA, "M12", [{ name: "M12", quota: 20 }]); const base = nextBase();
    const o = await order(ctxA, ev.id, [[ev.types[0], 2]]); ok(o.ok === true, fmt(o));
    const h = await holdOf(sctx({ now: base, ch: "LIFF" }), [line(ev.id, ev.s, [[ev.types[0], 2]])]); ok(h.h.ok === true, fmt(h.h));
    await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uA, sessionId: ev.s, ticketTypeId: ev.types[0], channel: "LIFF", quota: 9, sold: 0, held: 0 });
    await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uA, sessionId: ev.s, ticketTypeId: null, channel: "WEB", quota: 9, sold: 0, held: 0 });
    await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uA, sessionId: ev.s, ticketTypeId: ev.types[0], channel: "COUNTER", quota: 9, sold: 0, held: 0 });
    ok((await balance(ev.id)).length > 0, "ฟิกซ์เจอร์ต้องไม่สมดุลก่อนนับใหม่ (ตัวควบคุม)");
    await pool.query(BLOCK);
    eq(await balance(ev.id), [], "หลังนับใหม่");
    const r = await expire(addMin(base, 11)); eq([await holdSt(h.holdId), r.failed], ["EXPIRED", []], "ตัวกวาด");
    const c = await call("cancelOrder", ctxA, o.orderId); ok(c.ok !== "THROW", `cancelOrder: ${fmt(c)}`);
    eq(await balance(ev.id), [], "หลังปล่อย/ยกเลิก");
    eq([(await row(ev.s, null, "WEB"))?.held, (await row(ev.s, ev.types[0], "COUNTER"))?.sold], [0, 0], "กลับ 0");
  });
  groupLine("M");

  // ═══════════════ C. กลุ่มช่องทางทุกเส้น ═══════════════
  console.log("\n── C: กลุ่มช่องทาง — ถือ/ขาย/ยืนยัน/ปล่อย/กวาด/ยกเลิก/markPaid ทุกกลุ่ม · ที่ว่างที่โชว์ = ที่ตัดจริง ──");
  const needC = () => { needA1(); if (typeof (SESM.mod?.setChannelQuota ?? FAC.mod?.setChannelQuota) !== "function") nb("ไม่มี setChannelQuota"); };
  /** วงจรครบของช่องทางหนึ่ง: ถือ → ยืนยัน → (ยกเลิกเดิม | markPaid+กวาด+ยกเลิก | ปล่อย) · ตรวจสมดุลทุกขั้น · คืน log */
  const cycle = async (ch: string, group: string, end: "CANCEL" | "PAID_EXPIRE" | "RELEASE" | "EXPIRE") => {
    const ev = await mkEvent(ctxA, `C-${ch}-${end}`, [{ name: `C${ch}`, quota: 30 }]); const base = nextBase();
    await addRows(ev.s, ev.types[0], GROUPS);
    const bad: string[] = []; const chk = async (w: string) => { for (const b of await balance(ev.id)) bad.push(`${w}: ${b}`); };
    const L = [line(ev.id, ev.s, [[ev.types[0], 3]])];
    const h = await holdOf(sctx({ now: base, ch }), L); ok(h.h.ok === true, `${ch} hold: ${fmt(h.h)}`); await chk("ถือ");
    const touched = GROUPS.filter((g) => g !== group);
    eq([(await row(ev.s, ev.types[0], group))?.held, (await row(ev.s, null, group))?.held], [3, 3], `${ch} ตัดแถวกลุ่ม ${group}`);
    for (const g of touched) eq([(await row(ev.s, ev.types[0], g))?.held, (await row(ev.s, null, g))?.held], [0, 0], `${ch} ห้ามแตะกลุ่ม ${g}`);
    if (end === "RELEASE") { ok((await sm("cancel", sctx({ now: addMin(base, 1), ch }), { bookingId: "x", mode: "EXECUTE", reason: "x", idempotencyKey: ikey() })).ok !== "THROW", "cancel ผิดรูปไม่ throw"); await expire(addMin(base, 11)); await chk("ปล่อย"); }
    else if (end === "EXPIRE") { await expire(addMin(base, 11)); await chk("กวาด"); }
    else {
      const b = asArr(V(await confirmOf(sctx({ now: addMin(base, 1), ch }), h.holdId, h.quoteId), `${ch} confirm`))[0] ?? {}; await chk("ยืนยัน");
      if (end === "CANCEL") { const r = await call("cancelOrder", ctxA, b.bookingId); ok(r.ok !== "THROW", `cancelOrder: ${fmt(r)}`); await chk("ยกเลิกเส้นเดิม"); }
      else { const m = await call("markPaid", ctxA, b.bookingId); ok(m.ok !== "THROW", fmt(m)); await chk("markPaid"); const r = asRec(await expire(addMin(base, 11))) ?? {}; eq(r.failed, [], "กวาด failed"); await chk("แปลง"); eq((await row(ev.s, null, group))?.sold, 3, "แปลงแล้ว sold"); const c = await call("cancelOrder", ctxA, b.bookingId); ok(c.ok !== "THROW", `cancelOrder PAID: ${fmt(c)}`); await chk("ยกเลิก PAID"); }
    }
    eq(bad, [], `${ch} สมดุล`);
    for (const g of GROUPS) eq([(await row(ev.s, ev.types[0], g))?.sold, (await row(ev.s, ev.types[0], g))?.held, (await row(ev.s, null, g))?.sold, (await row(ev.s, null, g))?.held], [0, 0, 0, 0], `${ch} ยอดกลุ่ม ${g} ต้องกลับ 0`);
  };
  await st("C-1", "LIFF ⇒ กลุ่ม WEB: ถือ → ยืนยัน → ยกเลิกด้วย cancelOrder เดิม ⇒ ตัดเฉพาะแถว WEB · กลับ 0 · สมดุลทุกขั้น", async () => { needC(); await cycle("LIFF", "WEB", "CANCEL"); });
  await st("C-2", "EMBED ⇒ WEB: ถือแล้วหมดเวลา (ตัวกวาด) ⇒ กลับ 0", async () => { needC(); await cycle("EMBED", "WEB", "EXPIRE"); });
  await st("C-3", "POS ⇒ COUNTER: ถือ → ยืนยัน → markPaid → ตัวกวาดแปลง → cancelOrder ออเดอร์ PAID ⇒ กลับ 0", async () => { needC(); await cycle("POS", "COUNTER", "PAID_EXPIRE"); });
  await st("C-4", "AGENT_PORTAL (STAFF · OC-4) ⇒ กลุ่ม AGENT_PORTAL: ถือ → ยืนยัน → ยกเลิกด้วย cancelOrder เดิม ⇒ (null,AGENT_PORTAL) กลับ 0 (M-1)", async () => { needC(); await cycle("AGENT_PORTAL", "AGENT_PORTAL", "CANCEL"); });
  await st("C-5", "AGENT_LINK ⇒ AGENT_PORTAL · markPaid หลังหมดเวลา ⇒ แปลง แล้วยกเลิก ⇒ ไม่ค้าง", async () => { needC(); await cycle("AGENT_LINK", "AGENT_PORTAL", "PAID_EXPIRE"); });
  await st("C-6", "OTA / IMPORT ⇒ กลุ่ม OTA: ถือ → ยืนยัน → ยกเลิก (OTA) · ถือแล้วกวาด (IMPORT) ⇒ ไม่ค้าง", async () => { needC(); await cycle("OTA", "OTA", "CANCEL"); await cycle("IMPORT", "OTA", "EXPIRE"); });
  await st("C-7", "เส้นเดิม: createOrder STAFF ⇒ COUNTER · ONLINE ⇒ WEB · ยกเลิกคืนกลุ่มเดิม · สมดุล", async () => {
    needC(); const ev = await mkEvent(ctxA, "C7", [{ name: "C7", quota: 30 }]); await addRows(ev.s, ev.types[0], GROUPS);
    const a = await order(ctxA, ev.id, [[ev.types[0], 2]]), b = await order(ctxA, ev.id, [[ev.types[0], 3]], { channel: "ONLINE" }); ok(a.ok === true && b.ok === true, fmt([a, b]));
    eq([(await row(ev.s, null, "COUNTER"))?.sold, (await row(ev.s, null, "WEB"))?.sold], [2, 3], "ตัด"); eq(await balance(ev.id), [], "สมดุล");
    await call("cancelOrder", ctxA, a.orderId); await call("cancelOrder", ctxA, b.orderId);
    eq([(await row(ev.s, null, "COUNTER"))?.sold, (await row(ev.s, null, "WEB"))?.sold], [0, 0], "คืน"); eq(await balance(ev.id), [], "สมดุลหลังยกเลิก");
  });
  await st("C-8", "ที่ว่างที่โชว์ = ที่ตัดจริง: (null,WEB) quota 3 ⇒ quote/availability/sellView ด้วย LIFF โชว์ 3 · COUNTER โชว์มากกว่า · ถือ LIFF 3 ได้ · ใบที่ 4 ⇒ INSUFFICIENT_ALLOTMENT · capacityRowsOf(LIFF) คืนแถวกลุ่ม WEB", async () => {
    needC(); const ev = await mkEvent(ctxA, "C8", [{ name: "C8", quota: 20 }]); const base = nextBase(); const ymd = thaiDate(START);
    const wq = await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uA, sessionId: ev.s, ticketTypeId: null, channel: "WEB", quota: 3, sold: 0, held: 0 });
    const L = [line(ev.id, ev.s, [[ev.types[0], 1]])];
    const liff = sctx({ now: base, ch: "LIFF" }), ctr = sctx({ now: base, ch: "COUNTER" });
    const qv = asRec(V(await sm("quote", liff, { lines: L }), "quote LIFF")) ?? {};
    eq([asRec(asArr(qv.lines)[0]?.available)?.publicLeft, asArr(V(await sm("availability", liff, { productId: ev.id, from: ymd, to: ymd }), "av LIFF"))[0]?.publicLeft, asArr(asRec(await facFn("sellView")(liff, ev.id, ymd, ymd))?.sessions)[0]?.publicLeft], [3, 3, 3], "LIFF โชว์ 3");
    eq(asArr(V(await sm("availability", ctr, { productId: ev.id, from: ymd, to: ymd }), "av COUNTER"))[0]?.publicLeft, 20, "COUNTER โชว์ 20");
    const rows = asArr(await (sellable().capacityRowsOf as AnyFn).call(sellable(), liff, L[0])); ok(rows.some((r) => r.id === wq), `capacityRowsOf LIFF ไม่มีแถว WEB ${fmt(rows)}`); // ORACLE-FIX r1 (ผู้คุม): หน้าสัมผัส Sellable รับบรรทัดเดียว (L[0])
    ok((await holdOf(liff, [line(ev.id, ev.s, [[ev.types[0], 3]])])).h.ok === true, "ถือ 3");
    codeR((await holdOf(liff, L)).h, "INSUFFICIENT_ALLOTMENT", "ใบที่ 4");
    ok((await holdOf(sctx({ now: base, ch: "POS" }), L)).h.ok === true, "หน้าร้านยังขายได้");
    eq(await balance(ev.id), [], "สมดุล");
  });
  await st("C-9", "reserveInTx + finalizeInTx ด้วย ctx LIFF ⇒ ตัดแถว WEB (ไม่ใช่ LIFF/COUNTER) · สมดุล", async () => {
    needC(); const ev = await mkEvent(ctxA, "C9", [{ name: "C9", quota: 20 }]); const base = nextBase(); await addRows(ev.s, ev.types[0], GROUPS);
    const liff = sctx({ now: base, ch: "LIFF" }); const L = line(ev.id, ev.s, [[ev.types[0], 2]]);
    const qq = asRec((await sm("quote", liff, { lines: [L] })).value) ?? {}; const rows = asArr(await (sellable().capacityRowsOf as AnyFn).call(sellable(), liff, L));
    const r = await inTx(tA, uA, async (tx) => { const x = asRec(await (sellable().reserveInTx as AnyFn).call(sellable(), tx, liff, rows, { op: "HOLD", qtyPublic: 2, qtyAllot: 0, pax: [{ paxTypeId: ev.types[0], qty: 2 }] })) ?? {}; if (x.ok !== true) return x; return (sellable().finalizeInTx as AnyFn).call(sellable(), tx, liff, [x.value], { quote: { lines: [L] }, quoteId: qq.quoteId, idempotencyKey: ikey(), basketId: rid("bk") }); });
    ok(r.ok === true, fmt(r)); eq([(await row(ev.s, null, "WEB"))?.held, (await row(ev.s, null, "COUNTER"))?.held], [2, 0], "แถวที่ตัด"); eq(await balance(ev.id), [], "สมดุล");
  });
  await st("C-10", "แถวกลุ่มถูกสร้าง/ลบระหว่างมี hold (setChannelQuota) ⇒ ปล่อยไม่ล้ม (ไม่มี STATE_CONFLICT) · สร้างใหม่นับ I-1c · กลับ 0", async () => {
    needC(); const ev = await mkEvent(ctxA, "C10", [{ name: "C10", quota: 20 }]); const base = nextBase();
    const h = await holdOf(sctx({ now: base, ch: "LIFF" }), [line(ev.id, ev.s, [[ev.types[0], 2]])]); ok(h.h.ok === true, fmt(h.h));
    const a = await scq(ctxA, { sessionId: ev.s, ticketTypeId: null, channel: "WEB", quota: 10 }); ok(a.ok === true, fmt(a)); eq([asRec(a.row)?.held, asRec(a.row)?.sold], [2, 0], "สร้างระหว่างถือ");
    ok((await scq(ctxA, { sessionId: ev.s, ticketTypeId: null, channel: "WEB", quota: null })).ok === true, "ลบ"); eq(await row(ev.s, null, "WEB"), undefined, "ลบแล้ว");
    ok((await scq(ctxA, { sessionId: ev.s, ticketTypeId: null, channel: "WEB", quota: 10 })).ok === true, "สร้างใหม่"); eq((await row(ev.s, null, "WEB"))?.held, 2, "นับใหม่");
    const r = await expire(addMin(base, 11)); eq(r.failed, [], "failed"); eq((await row(ev.s, null, "WEB"))?.held, 0, "กลับ 0"); eq(await balance(ev.id), [], "สมดุล");
  });
  await st("C-11", "หน้าสัมผัส capacityRowsOf รับบรรทัดเดียว: ส่งอาร์เรย์ของบรรทัด (ยาว 1 หรือ 2) ⇒ ต้องไม่ได้ผลเงียบ ๆ (throw) — ไม่คืนแถวราวกับถูกต้อง ไม่คืน [] เงียบ", async () => {
    needC(); const ev = await mkEvent(ctxA, "C11", [{ name: "C11", quota: 9 }]); const L = line(ev.id, ev.s, [[ev.types[0], 1]]); const out: string[] = [];
    for (const arg of [[L], [L, L]]) { try { const r = await (sellable().capacityRowsOf as AnyFn).call(sellable(), sctx({ ch: "LIFF" }), arg); out.push(`คืน ${fmt(r).slice(0, 80)}`); } catch { out.push("throw"); } }
    eq(out, ["throw", "throw"], "อาร์เรย์ต้องถูกปฏิเสธ");
  });
  // ORACLE-EDIT K1.3 a1 (ผู้คุมอนุมัติ 19 ธ.ค.): markPaid แปลง hold ทันทีตั้งแต่ K1.3 a1 (ใบ K1.3 §3.4 B1) ⇒ ยกเลิกออเดอร์ PAID คืนตัวนับทางตั๋ว (UNSELL) · hold คง CONVERTED · ข้อยืนยันตัวนับ/สมดุลเดิมทุกตัว
  await st("C-12", "M-1 จุดเดิม quota.ts :408/:416: ออเดอร์ sellable กลุ่ม OTA ยืนยันแล้ว markPaid (markPaid แปลง hold ทันทีตั้งแต่ K1.3 a1) แล้ว cancelOrder เดิมทันที (ไม่ผ่านตัวกวาด) ⇒ hold CONVERTED · แถว OTA ทั้ง (type,OTA)/(null,OTA) กลับ 0 · COUNTER/WEB ไม่ถูกแตะ · สมดุล", async () => {
    needC(); const ev = await mkEvent(ctxA, "C12", [{ name: "C12", quota: 20 }]); const base = nextBase(); await addRows(ev.s, ev.types[0], GROUPS);
    const h = await holdOf(sctx({ now: base, ch: "OTA" }), [line(ev.id, ev.s, [[ev.types[0], 3]])]); ok(h.h.ok === true, fmt(h.h));
    const b = asArr(V(await confirmOf(sctx({ now: addMin(base, 1), ch: "OTA" }), h.holdId, h.quoteId), "confirm"))[0] ?? {};
    ok((await call("markPaid", ctxA, b.bookingId)).ok !== "THROW", "markPaid");
    const c = await call("cancelOrder", ctxA, b.bookingId); ok(c.ok !== "THROW", `cancelOrder: ${fmt(c)}`);
    eq(await holdSt(h.holdId), "CONVERTED", "hold"); // ORACLE-EDIT K1.3 a1: RELEASED → CONVERTED
    for (const g of GROUPS) eq([(await row(ev.s, ev.types[0], g))?.sold, (await row(ev.s, ev.types[0], g))?.held, (await row(ev.s, null, g))?.sold, (await row(ev.s, null, g))?.held], [0, 0, 0, 0], `กลุ่ม ${g}`);
    eq(await balance(ev.id), [], "สมดุล");
  });
  groupLine("C");

  // ═══════════════ Q. setChannelQuota ═══════════════
  console.log("\n── Q: setChannelQuota ──");
  await st("Q-1", "สร้างขณะมีออเดอร์เดิม (STAFF · ONLINE) + ออเดอร์ sellable (AGENT_PORTAL) + hold ACTIVE (LIFF) ⇒ ยอดทุกกลุ่ม = I-1c · รูปผล row {id, sessionId, ticketTypeId, channel, quota, sold, held}", async () => {
    needC(); const ev = await mkEvent(ctxA, "Q1", [{ name: "Q1", quota: 40 }]); const base = nextBase();
    ok((await order(ctxA, ev.id, [[ev.types[0], 2]])).ok === true && (await order(ctxA, ev.id, [[ev.types[0], 3]], { channel: "ONLINE" })).ok === true, "เส้นเดิม");
    const ag = await holdOf(sctx({ now: base, ch: "AGENT_PORTAL" }), [line(ev.id, ev.s, [[ev.types[0], 1]])]); ok((await confirmOf(sctx({ now: base, ch: "AGENT_PORTAL" }), ag.holdId, ag.quoteId)).ok === true, "sellable");
    ok((await holdOf(sctx({ now: base, ch: "LIFF" }), [line(ev.id, ev.s, [[ev.types[0], 4]])])).h.ok === true, "hold LIFF");
    const got: Rec = {};
    for (const g of GROUPS) for (const t of [ev.types[0], null]) { const r = await scq(ctxA, { sessionId: ev.s, ticketTypeId: t, channel: g, quota: 100 }); ok(r.ok === true, `${g}: ${fmt(r)}`); got[`${t ? "t" : "a"}${g}`] = [asRec(r.row)?.sold, asRec(r.row)?.held]; }
    eq(Object.keys(asRec((await scq(ctxA, { sessionId: ev.s, ticketTypeId: null, channel: "WEB", quota: 101 })).row) ?? {}).sort(), ["channel", "held", "id", "quota", "sessionId", "sold", "ticketTypeId"], "รูป row");
    eq(got, { tWEB: [3, 4], aWEB: [3, 4], tCOUNTER: [2, 0], aCOUNTER: [2, 0], tAGENT_PORTAL: [0, 1], aAGENT_PORTAL: [0, 1], tOTA: [0, 0], aOTA: [0, 0] }, "ยอด"); // AGENT_PORTAL: ออเดอร์ PENDING ผูก hold ACTIVE ⇒ held
    eq(await balance(ev.id), [], "สมดุล");
  });
  await st("Q-2", "quota null ⇒ ลบแถว (row null) · ปรับ quota แถวเดิม ⇒ UPDATE · ต่ำกว่าที่ขาย+ถือ ⇒ QUOTA_BELOW_SOLD {sold, held} ไม่เขียน (ทั้งแถวเดิมและแถวใหม่)", async () => {
    needC(); const ev = await mkEvent(ctxA, "Q2", [{ name: "Q2", quota: 40 }]);
    ok((await order(ctxA, ev.id, [[ev.types[0], 4]])).ok === true, "ขาย 4");
    const a = await scq(ctxA, { sessionId: ev.s, ticketTypeId: ev.types[0], channel: "COUNTER", quota: 3 }); codeR(a, "QUOTA_BELOW_SOLD", "สร้างต่ำกว่า"); eq(asRec(a.details) ?? {}, { sold: 4, held: 0 }, "details"); eq(await row(ev.s, ev.types[0], "COUNTER"), undefined, "ไม่ INSERT");
    ok((await scq(ctxA, { sessionId: ev.s, ticketTypeId: ev.types[0], channel: "COUNTER", quota: 10 })).ok === true, "สร้าง");
    const b = await scq(ctxA, { sessionId: ev.s, ticketTypeId: ev.types[0], channel: "COUNTER", quota: 2 }); codeR(b, "QUOTA_BELOW_SOLD", "ลดต่ำกว่า"); eq((await row(ev.s, ev.types[0], "COUNTER"))?.quota, 10, "ไม่เขียน");
    const c = await scq(ctxA, { sessionId: ev.s, ticketTypeId: ev.types[0], channel: "COUNTER", quota: 4 }); eq([c.ok, asRec(c.row)?.quota, asRec(c.row)?.sold], [true, 4, 4], "เท่าที่ขายได้");
    const d = await scq(ctxA, { sessionId: ev.s, ticketTypeId: ev.types[0], channel: "COUNTER", quota: null }); eq([d.ok, d.row], [true, null], "ลบ"); eq(await row(ev.s, ev.types[0], "COUNTER"), undefined, "หายจริง");
  });
  await st("Q-3", "แยกร้าน/ปฏิเสธ: ctx ร้าน B กับรอบร้าน A ⇒ NOT_FOUND ไม่แตะ · รอบไม่มีจริง ⇒ NOT_FOUND · ประเภทคนละอีเวนต์ ⇒ VALIDATION TYPE_NOT_IN_EVENT · รอบ CANCELLED ⇒ VALIDATION SESSION_CANCELLED · ช่องทางดิบ (LIFF) / quota −1 / 1,000,001 / คีย์เกิน ⇒ VALIDATION", async () => {
    needC(); const ev = await mkEvent(ctxA, "Q3", [{ name: "Q3", quota: 10 }]); const other = await mkEvent(ctxA, "Q3o", [{ name: "Q3o", quota: 10 }]);
    codeR(await scq(ctxB, { sessionId: ev.s, ticketTypeId: null, channel: "WEB", quota: 5 }), "NOT_FOUND", "ข้ามร้าน"); eq(await row(ev.s, null, "WEB"), undefined, "ไม่แตะ");
    codeR(await scq(ctxA, { sessionId: "ไม่มีจริง", ticketTypeId: null, channel: "WEB", quota: 5 }), "NOT_FOUND", "ไม่มีรอบ");
    const t = await scq(ctxA, { sessionId: ev.s, ticketTypeId: other.types[0], channel: "WEB", quota: 5 }); codeR(t, "VALIDATION", "คนละอีเวนต์"); eq(reasonOf(t), "TYPE_NOT_IN_EVENT", "reason");
    for (const bad of [{ channel: "LIFF", quota: 5 }, { channel: "WEB", quota: -1 }, { channel: "WEB", quota: 1_000_001 }, { channel: "WEB", quota: 5, extra: 1 }]) codeR(await scq(ctxA, { sessionId: ev.s, ticketTypeId: null, ...bad }), "VALIDATION", fmt(bad));
    await pool.query(`UPDATE "TicketSession" SET status = 'CANCELLED' WHERE id = $1`, [other.s]);
    const c = await scq(ctxA, { sessionId: other.s, ticketTypeId: null, channel: "WEB", quota: 5 }); codeR(c, "VALIDATION", "รอบยกเลิก"); eq(reasonOf(c), "SESSION_CANCELLED", "reason");
  });
  await st("Q-4", "สร้างแถว (type,\"*\") ที่ขาดให้ (อีเวนต์รูปเก่า · ออเดอร์เดิม) แล้วสำเนา TicketType.sold = Σ (sold+held) (B-2)", async () => {
    needC();
    const ev = await insertRow("TicketEvent", { id: rid("ev"), tenantId: tA, unitId: uA, name: "Q4", startAt: START, status: "PUBLISHED", updatedAt: new Date() });
    const ty = await insertRow("TicketType", { id: rid("ty"), tenantId: tA, unitId: uA, eventId: ev, name: "Q4", priceSatang: 100, quota: 9, sold: 0, sortOrder: 0, active: true, updatedAt: new Date() });
    const s = await insertRow("TicketSession", { id: rid("s"), tenantId: tA, unitId: uA, eventId: ev, startsAt: START, localDate: thaiDate(START), status: "OPEN", sold: 3, held: 0, reserved: 0, version: 0, updatedAt: new Date() });
    const o = await insertRow("TicketOrder", { id: rid("o"), tenantId: tA, unitId: uA, eventId: ev, orderNo: `TO-Q4-${hex(3)}`, buyerName: "เดิม", status: "PAID", totalSatang: 300, channel: "STAFF", sessionId: s, updatedAt: new Date() });
    for (let i = 0; i < 3; i++) await insertRow("TicketAdmission", { id: rid("a"), tenantId: tA, unitId: uA, eventId: ev, orderId: o, ticketTypeId: ty, code: `TK-Q4${hex(4)}`, priceSatang: 100, status: "VALID", sessionId: s, updatedAt: new Date() });
    const r = await scq(ctxA, { sessionId: s, ticketTypeId: ty, channel: "COUNTER", quota: 5 }); ok(r.ok === true, fmt(r));
    eq([(await row(s, ty, "*"))?.sold, (await row(s, ty, "COUNTER"))?.sold, (await q<{ sold: number }>(`SELECT sold FROM "TicketType" WHERE id = $1`, [ty]))[0].sold], [3, 3, 0], "แถว */กลุ่ม/สำเนาไม่เขียน (a4)");
    eq(await balance(ev), [], "สมดุล");
  });
  /** ผู้รอล็อก 6: ตัวขวางถือ TicketType ⇒ การถือ (ช่องทาง ch) ค้างหลัง 1a · setChannelQuota รอ 1a จริง ⇒ ปล่อย ⇒ แถว = I-1c (รวม hold นั้น) แล้วจบด้วย end */
  const q5 = async (ch: string, group: string, end: "EXPIRE" | "CANCEL" | "PAID_EXPIRE") => {
    const ev = await mkEvent(ctxA, `Q5${ch}`, [{ name: `Q5${ch}`, quota: 20 }]); const base = nextBase(); const L = [line(ev.id, ev.s, [[ev.types[0], 2]])];
    const ctx = sctx({ now: base, ch }); const qq = asRec((await sm("quote", ctx, { lines: L })).value) ?? {};
    const b = await blocker(`SELECT 1 FROM "TicketType" WHERE id = $1 FOR UPDATE`, [ev.types[0]]); let w1 = { max: 0, direct: 0 }, w2 = { max: 0, direct: 0 }; let hr: Rec = {}, sr: Rec = {};
    try {
      const ph = sm("hold", ctx, { quote: { lines: L }, quoteId: qq.quoteId, idempotencyKey: ikey() });
      w1 = await waitWaiters(b.pid, 1, 8000); const pS = await probe("TicketSession", ev.s);
      const ps = scq(ctxA, { sessionId: ev.s, ticketTypeId: null, channel: group, quota: 50 });
      w2 = await waitWaiters(b.pid, 2, 8000); await b.release(); [hr, sr] = await withTimer(Promise.all([ph, ps]), 60_000, "Q5");
      eq(pS, "LOCKED", `${ch}: การถือต้องถือรอบ (1a) ขณะรอ`);
    } finally { await b.release(); }
    ok(w1.direct >= 1 && w2.max >= 2, `${ch}: ผู้รอไม่จริง ${fmt([w1, w2])}`);
    ok(hr.ok === true && sr.ok === true, `${ch}: ${fmt([hr, sr])}`); eq(asRec(sr.row)?.held, 2, `${ch}: แถวใหม่ต้องนับ hold ที่ commit ก่อน`);
    const holdId = String((asRec(hr.value)?.holdIds as unknown[])[0]);
    if (end === "EXPIRE") eq((await expire(addMin(base, 11))).failed, [], "กวาด");
    else { const bk = asArr(V(await confirmOf(sctx({ now: addMin(base, 1), ch }), holdId, String(qq.quoteId)), "confirm"))[0] ?? {};
      if (end === "PAID_EXPIRE") { await call("markPaid", ctxA, bk.bookingId); eq((await expire(addMin(base, 11))).failed, [], "แปลง"); }
      const c = await call("cancelOrder", ctxA, bk.bookingId); ok(c.ok !== "THROW", `${ch} cancelOrder: ${fmt(c)}`); }
    eq([(await row(ev.s, null, group))?.sold, (await row(ev.s, null, group))?.held], [0, 0], `${ch}: กลับ 0`); eq(await balance(ev.id), [], `${ch} สมดุล`);
  };
  await st("Q-5", "ผู้รอล็อก 6 (LIFF): setChannelQuota(WEB) รอ 1a ขณะถือค้าง ⇒ แถวนับ hold · หมดเวลา ⇒ 0 · ไม่มี STATE_CONFLICT", async () => { needC(); await q5("LIFF", "WEB", "EXPIRE"); });
  await st("Q-6", "ผู้รอล็อก 6 (POS): … ⇒ ยืนยัน → cancelOrder เดิม ⇒ 0", async () => { needC(); await q5("POS", "COUNTER", "CANCEL"); });
  await st("Q-7", "ผู้รอล็อก 6 (AGENT_PORTAL): … ⇒ ยืนยัน → markPaid หลังหมดเวลา → ตัวกวาดแปลง → cancelOrder ⇒ 0", async () => { needC(); await q5("AGENT_PORTAL", "AGENT_PORTAL", "PAID_EXPIRE"); });
  await st("Q-8", "ลำดับกลับ: setChannelQuota (ปรับแถวเดิม) ถือรอบค้างรอแถว 1b ⇒ การถือรอ 1a จริง ⇒ setChannelQuota commit ก่อน ⇒ การถือเห็น quota ใหม่ (quota 1 ⇒ ถือ 2 ได้ INSUFFICIENT_ALLOTMENT)", async () => {
    needC(); const ev = await mkEvent(ctxA, "Q8", [{ name: "Q8", quota: 20 }]); const base = nextBase();
    ok((await scq(ctxA, { sessionId: ev.s, ticketTypeId: null, channel: "WEB", quota: 10 })).ok === true, "แถวตั้งต้น");
    const rid0 = (await row(ev.s, null, "WEB"))?.id as string; const L = [line(ev.id, ev.s, [[ev.types[0], 2]])]; const ctx = sctx({ now: base, ch: "LIFF" }); const qq = asRec((await sm("quote", ctx, { lines: L })).value) ?? {};
    const b = await blocker(`SELECT 1 FROM "TicketChannelQuota" WHERE id = $1 FOR UPDATE`, [rid0]); let w1 = { max: 0, direct: 0 }, w2 = { max: 0, direct: 0 }; let sr: Rec = {}, hr: Rec = {};
    try {
      const ps = scq(ctxA, { sessionId: ev.s, ticketTypeId: null, channel: "WEB", quota: 1 }); w1 = await waitWaiters(b.pid, 1, 8000);
      const ph = sm("hold", ctx, { quote: { lines: L }, quoteId: qq.quoteId, idempotencyKey: ikey() }); w2 = await waitWaiters(b.pid, 2, 8000);
      await b.release(); [sr, hr] = await withTimer(Promise.all([ps, ph]), 60_000, "Q8");
    } finally { await b.release(); }
    ok(w1.direct >= 1 && w2.max >= 2, `ผู้รอ ${fmt([w1, w2])}`); ok(sr.ok === true, fmt(sr)); codeR(hr, "INSUFFICIENT_ALLOTMENT", "การถือหลังลดเพดาน"); eq(await balance(ev.id), [], "สมดุล");
  });
  groupLine("Q");

  // ═══════════════ E. ชั้น E · อ่านสถานะอีเวนต์ซ้ำ ═══════════════
  console.log("\n── E: ชั้น E (FOR NO KEY UPDATE) · อ่านสถานะอีเวนต์ซ้ำหลัง 1a · ไม่มี 40P01 ──");
  /** อีเวนต์ 3 รอบ: รอบเริ่มต้น (tks_… id สูงสุด) + 2 รอบแทรก SQL (k12qc_… id ต่ำกว่า) · แถว (type,"*") ทุกรอบ */
  const mk3 = async (name: string) => {
    const ev = await mkEvent(ctxA, name, [{ name, quota: 20 }]);
    const extra: string[] = [];
    for (const d of [1, 2]) { const at = addMin(START, d * 1440); const s = await insertRow("TicketSession", { id: rid("s"), tenantId: tA, unitId: uA, eventId: ev.id, startsAt: at, localDate: thaiDate(at), status: "OPEN", sold: 0, held: 0, reserved: 0, version: 0, updatedAt: new Date() }); await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uA, sessionId: s, ticketTypeId: ev.types[0], channel: "*", quota: 20, sold: 0, held: 0 }); extra.push(s); }
    const all = [ev.s, ...extra].sort(); ok(all[2] === ev.s, `รอบเริ่มต้นต้อง id สูงสุด ${fmt(all)}`);
    return { ...ev, extra };
  };
  await st("E-1", "ผู้รอล็อก 1 (B-1): createOrder ค้างหลัง 1a+1b (ตัวขวางที่ TicketType) ∥ setEventStatus(CANCELLED) ได้ E แล้วรอ 1a ⇒ E ถือแบบ NO KEY UPDATE (KEY SHARE ผ่าน · UPDATE ไม่ผ่าน) · ขาย commit ก่อน (INSERT ลูกไม่ชน E) แล้วยกเลิก · ไม่มี 40P01", async () => {
    needA1(); const ev = await mkEvent(ctxA, "E1", [{ name: "E1", quota: 20 }]);
    const b = await blocker(`SELECT 1 FROM "TicketType" WHERE id = $1 FOR UPDATE`, [ev.types[0]]); let co: Rec = {}, se: Rec = {}; let w = { max: 0, direct: 0 }; let pe: string[] = [];
    try {
      const pc = order(ctxA, ev.id, [[ev.types[0], 2]]); w = await waitWaiters(b.pid, 1, 8000);
      const ps = call("setEventStatus", ctxA, ev.id, "CANCELLED");
      const t0 = Date.now(); while (Date.now() - t0 < 8000 && (await probe("TicketEvent", ev.id, "FOR UPDATE")) !== "LOCKED") await sleep(20);
      const w2 = await waitWaiters(b.pid, 2, 8000);
      pe = [await probe("TicketEvent", ev.id, "FOR KEY SHARE"), await probe("TicketEvent", ev.id, "FOR UPDATE"), String(w2.max >= 2)];
      await b.release(); [co, se] = await withTimer(Promise.all([pc, ps]), 60_000, "E-1");
    } finally { await b.release(); }
    ok(w.direct >= 1, "createOrder ไม่รอ"); eq(pe, ["FREE", "LOCKED", "true"], "E = NO KEY UPDATE + setEventStatus รอ 1a จริง");
    ok(co.ok === true, `createOrder: ${fmt(co)}`); ok(se.ok !== "THROW" && !isDeadlock(se), `setEventStatus: ${fmt(se)}`);
    eq([(await q<{ s: string }>(`SELECT status::text AS s FROM "TicketEvent" WHERE id = $1`, [ev.id]))[0].s, (await q<{ s: string }>(`SELECT status AS s FROM "TicketSession" WHERE id = $1`, [ev.s]))[0].s], ["CANCELLED", "CANCELLED"], "ยกเลิกแล้ว");
    eq(await balance(ev.id), [], "สมดุล");
  });
  await st("E-2", "ผู้รอล็อก 2: setEventStatus(CANCELLED) ถือ E + 1a สองรอบแรก ค้างที่รอบเริ่มต้น (ตัวขวาง) ∥ createOrder · si hold · si confirm · reserveInTx บนรอบแรก รอ 1a จริง ⇒ ทั้งหมดปิดการขาย (\"อีเวนต์นี้ปิดการขายแล้ว\" / SLOT_CLOSED EVENT_CLOSED) · ตัวนับไม่ขยับ", async () => {
    needA1(); const ev = await mk3("E2"); const S1 = ev.extra.sort()[0]; const base = nextBase(); const L = [line(ev.id, S1, [[ev.types[0], 1]])];
    const pre = await holdOf(sctx({ now: base }), L); ok(pre.h.ok === true, `hold ก่อน: ${fmt(pre.h)}`);
    const qq = asRec((await sm("quote", sctx({ now: base }), { lines: L })).value) ?? {}; const rows = asArr(await (sellable().capacityRowsOf as AnyFn).call(sellable(), sctx({ now: base }), L[0]));
    const snap = JSON.stringify(await q(`SELECT sold, held FROM "TicketSession" WHERE "eventId" = $1 ORDER BY id`, [ev.id]));
    const b = await blocker(`SELECT 1 FROM "TicketSession" WHERE id = $1 FOR UPDATE`, [ev.s]); let rs: Rec[] = []; let w = { max: 0, direct: 0 };
    try {
      const ps = call("setEventStatus", ctxA, ev.id, "CANCELLED"); const w0 = await waitWaiters(b.pid, 1, 8000); ok(w0.direct >= 1, "setEventStatus ไม่รอรอบเริ่มต้น");
      eq(await probe("TicketSession", S1), "LOCKED", "setEventStatus ต้องถือรอบแรกแล้ว");
      const pp = [order(ctxA, ev.id, [[ev.types[0], 1]], { sessionId: S1 }), sm("hold", sctx({ now: base }), { quote: { lines: L }, quoteId: qq.quoteId, idempotencyKey: ikey() }), confirmOf(sctx({ now: addMin(base, 1) }), pre.holdId, pre.quoteId),
        inTx(tA, uA, async (tx) => (sellable().reserveInTx as AnyFn).call(sellable(), tx, sctx({ now: base }), rows, { op: "HOLD", qtyPublic: 1, qtyAllot: 0, pax: [{ paxTypeId: ev.types[0], qty: 1 }] }))];
      w = await waitWaiters(b.pid, 5, 10000); await b.release(); rs = await withTimer(Promise.all([ps, ...pp]), 60_000, "E-2");
    } finally { await b.release(); }
    ok(w.max >= 5, `ผู้รอไม่ครบ 5 ${fmt(w)}`); eq(rs.filter(isDeadlock).length, 0, "40P01");
    eq(rs[1], { ok: false, reason: CLOSED_TXT }, "createOrder");
    for (const [i, n] of [[2, "hold"], [3, "confirm"], [4, "reserveInTx"]] as const) { codeR(rs[i], "SLOT_CLOSED", n); eq(asRec(rs[i].details)?.reason, "EVENT_CLOSED", `${n} reason`); }
    eq(JSON.stringify(await q(`SELECT sold, held FROM "TicketSession" WHERE "eventId" = $1 ORDER BY id`, [ev.id])), snap, "ตัวนับ"); eq(await balance(ev.id), [], "สมดุล");
  });
  await st("E-3", "ผู้รอล็อก 3: si confirm ค้างหลัง 2a (ตัวขวางที่ SellCounter) ∥ addTicketType ได้ E แล้วรอ 1a จริง ⇒ ทั้งคู่สำเร็จ · ไม่มี 40P01 · ประเภทใหม่มีแถว (type,\"*\")", async () => {
    needA1(); const ev = await mkEvent(ctxA, "E3", [{ name: "E3", quota: 20 }]); const base = nextBase(); const L = [line(ev.id, ev.s, [[ev.types[0], 1]])];
    const first = await holdOf(sctx({ now: base }), L); ok((await confirmOf(sctx({ now: base }), first.holdId, first.quoteId)).ok === true, "confirm แรก (สร้างแถวเลข)");
    const h = await holdOf(sctx({ now: base }), L); ok(h.h.ok === true, fmt(h.h));
    const b = await blocker(`SELECT 1 FROM "SellCounter" WHERE "tenantId" = $1 AND series = 'TK' FOR UPDATE`, [tA]); let rs: Rec[] = []; let w = { max: 0, direct: 0 }; let pe = "";
    try {
      const pc = confirmOf(sctx({ now: addMin(base, 1) }), h.holdId, h.quoteId); const w0 = await waitWaiters(b.pid, 1, 8000); ok(w0.direct >= 1, "confirm ไม่รอ SellCounter");
      const pa = call("addTicketType", ctxA, ev.id, { name: "E3new", priceSatang: 100, quota: 5 }); w = await waitWaiters(b.pid, 2, 8000); pe = await probe("TicketEvent", ev.id, "FOR UPDATE");
      await b.release(); rs = await withTimer(Promise.all([pc, pa]), 60_000, "E-3");
    } finally { await b.release(); }
    ok(w.max >= 2, `addTicketType ไม่รอ ${fmt(w)}`); eq(pe, "LOCKED", "addTicketType ต้องถือ E ขณะรอ");
    ok(rs[0].ok === true && rs[1].ok !== "THROW" && !rs.some(isDeadlock), fmt(rs));
    eq((await q(`SELECT 1 FROM "TicketChannelQuota" WHERE "sessionId" = $1 AND "ticketTypeId" = $2 AND channel = '*'`, [ev.s, rs[1].id])).length, 1, "แถวประเภทใหม่"); eq(await balance(ev.id), [], "สมดุล");
  });
  await st("E-4", "ผู้รอล็อก 3 (updateEvent เวลา): si confirm ค้างหลัง 2a ∥ updateEvent(startAt) ได้ E รอ 1a จริง ⇒ ทั้งคู่สำเร็จ · ไม่มี 40P01 · รอบเริ่มต้นเวลาใหม่ (ORACLE-EDIT K1.2a2: หลัง a2 updateEvent ⇒ SESSION_HAS_ORDERS ไม่เปลี่ยนเวลา)", async () => {
    needA1(); const ev = await mkEvent(ctxA, "E4", [{ name: "E4", quota: 20 }]); const base = nextBase(); const L = [line(ev.id, ev.s, [[ev.types[0], 1]])];
    const first = await holdOf(sctx({ now: base }), L); await confirmOf(sctx({ now: base }), first.holdId, first.quoteId);
    const h = await holdOf(sctx({ now: base }), L);
    const b = await blocker(`SELECT 1 FROM "SellCounter" WHERE "tenantId" = $1 AND series = 'TK' FOR UPDATE`, [tA]); let rs: Rec[] = []; let w = { max: 0, direct: 0 }; const ns = addMin(START, 90);
    try { const pc = confirmOf(sctx({ now: addMin(base, 1) }), h.holdId, h.quoteId); await waitWaiters(b.pid, 1, 8000); const pu = call("updateEvent", ctxA, ev.id, { startAt: ns }); w = await waitWaiters(b.pid, 2, 8000); await b.release(); rs = await withTimer(Promise.all([pc, pu]), 60_000, "E-4"); }
    finally { await b.release(); }
    ok(w.max >= 2, `updateEvent ไม่รอ ${fmt(w)}`);
    // ORACLE-EDIT K1.2a2 (เปลี่ยนตามเจตนา · ใบ §8.1.3 มติรอบ 5 ปิด M-4): เมื่อมีโค้ด a2 (facade ส่งออก createSessions) updateEvent(เวลา) บนอีเวนต์รอบเดียวที่มีคนซื้อ/ถือ ⇒ throw SESSION_HAS_ORDERS ไม่เปลี่ยนเวลา · ก่อน a2 = พฤติกรรม a1 เดิม
    const A2ON = typeof FAC.mod?.createSessions === "function";
    if (A2ON) { ok(rs[0].ok === true && !rs.some(isDeadlock), fmt(rs)); eq([rs[1].ok, rs[1].e], ["THROW", "SESSION_HAS_ORDERS"], "ORACLE-EDIT K1.2a2: updateEvent"); eq(((await q<{ t: Date }>(`SELECT "startsAt" AS t FROM "TicketSession" WHERE id = $1`, [ev.s]))[0].t).toISOString(), START.toISOString(), "ORACLE-EDIT K1.2a2: เวลาไม่เปลี่ยน"); }
    else { ok(rs[0].ok === true && rs[1].ok !== "THROW" && !rs.some(isDeadlock), fmt(rs));
    eq(((await q<{ t: Date }>(`SELECT "startsAt" AS t FROM "TicketSession" WHERE id = $1`, [ev.s]))[0].t).toISOString(), ns.toISOString(), "เวลาใหม่"); }
  });
  await st("E-5", "เส้นขายไม่ขอ E: ตัวขวางถือ E (FOR NO KEY UPDATE) ⇒ createOrder · si hold · si confirm สำเร็จโดยไม่รอ · ตัวขวาง FOR UPDATE (แบบที่ห้าม) ⇒ createOrder รอ (ตัวควบคุมว่า INSERT ลูกขอ KEY SHARE จริง)", async () => {
    needA1(); const ev = await mkEvent(ctxA, "E5", [{ name: "E5", quota: 20 }]); const base = nextBase(); const L = [line(ev.id, ev.s, [[ev.types[0], 1]])];
    const h = await holdOf(sctx({ now: base }), L);
    const b = await blocker(`SELECT 1 FROM "TicketEvent" WHERE id = $1 FOR NO KEY UPDATE`, [ev.id]); let rs: Rec[] = [];
    try { rs = await withTimer(Promise.all([order(ctxA, ev.id, [[ev.types[0], 1]]), holdOf(sctx({ now: base }), L).then((x) => x.h), confirmOf(sctx({ now: addMin(base, 1) }), h.holdId, h.quoteId)]), 6000, "เส้นขายถูก E ขวาง"); }
    finally { await b.release(); }
    ok(rs.every((r) => r.ok === true), fmt(rs));
    const b2 = await blocker(`SELECT 1 FROM "TicketEvent" WHERE id = $1 FOR UPDATE`, [ev.id]); let w = { max: 0, direct: 0 }; let r2: Rec = {};
    try { const p = order(ctxA, ev.id, [[ev.types[0], 1]]); w = await waitWaiters(b2.pid, 1, 6000); await b2.release(); r2 = await p; } finally { await b2.release(); }
    ok(w.direct >= 1 && r2.ok === true, `ตัวควบคุม: ${fmt([w, r2])}`); eq(await balance(ev.id), [], "สมดุล");
  });
  await st("E-6", "ผู้รอล็อก 12: ตัวกวาด ∥ cancelOrder (ออเดอร์ตั๋ว 2 รอบ) ∥ setEventStatus(ENDED) บนอีเวนต์ 3 รอบ (ตัวขวางที่รอบแรก) ⇒ ผู้รอ ≥ 2 · ไม่มี 40P01 · สมดุล", async () => {
    needA1(); const ev = await mk3("E6"); const [S1, S2] = ev.extra.sort(); const base = nextBase();
    const o = await order(ctxA, ev.id, [[ev.types[0], 1]], { sessionId: S1 }); ok(o.ok === true, fmt(o));
    await insertRow("TicketAdmission", { id: rid("a"), tenantId: tA, unitId: uA, eventId: ev.id, orderId: o.orderId, ticketTypeId: ev.types[0], code: `TK-E6${hex(4)}`, priceSatang: 100, status: "VALID", sessionId: S2, updatedAt: new Date() });
    await pool.query(`UPDATE "TicketChannelQuota" SET sold = sold + 1 WHERE "sessionId" = $1 AND channel = '*'`, [S2]); await pool.query(`UPDATE "TicketSession" SET sold = sold + 1 WHERE id = $1`, [S2]); await pool.query(`UPDATE "TicketType" SET sold = sold + 1 WHERE id = $1`, [ev.types[0]]);
    const h = await holdOf(sctx({ now: base }), [line(ev.id, S2, [[ev.types[0], 2]])]); ok(h.h.ok === true, fmt(h.h)); eq(await balance(ev.id), [], "ตั้งต้นสมดุล");
    const b = await blocker(`SELECT 1 FROM "TicketSession" WHERE id = $1 FOR UPDATE`, [S1]); let rs: Rec[] = []; let w = { max: 0, direct: 0 };
    try {
      const ps = [expire(addMin(base, 11)).then((r) => r, (e) => ({ ok: "THROW", e: errMsg(e) })), call("cancelOrder", ctxA, o.orderId), call("setEventStatus", ctxA, ev.id, "ENDED")];
      w = await waitWaiters(b.pid, 2, 8000); await b.release(); rs = await withTimer(Promise.all(ps), 60_000, "E-6");
    } finally { await b.release(); }
    ok(w.max >= 2, `ผู้รอ ${fmt(w)}`); eq(rs.filter((r) => isDeadlock(r) || r.ok === "THROW").map(fmt), [], "40P01/throw"); eq(asRec(rs[0])?.failed, [], "ตัวกวาด failed");
    eq(await balance(ev.id), [], "สมดุล");
  });
  await st("E-7", "withEventLock รอ E เกิน 5 วิ (ตัวขวางถือแถวอีเวนต์ FOR UPDATE ~6.5 วิ · ผู้รอจริง) ⇒ setEventStatus/updateEvent(เวลา)/addTicketType โยน Error(\"BUSY\") ไม่ใช่ข้อผิดพลาดดิบ (55P03/P20xx) · ไม่เขียนอะไร", async () => {
    needA1(); const ev = await mkEvent(ctxA, "E7", [{ name: "E7", quota: 5 }]);
    const b = await blocker(`SELECT 1 FROM "TicketEvent" WHERE id = $1 FOR UPDATE`, [ev.id]); let rs: Rec[] = []; let w = { max: 0, direct: 0 };
    try { const ps = [call("setEventStatus", ctxA, ev.id, "CANCELLED"), call("updateEvent", ctxA, ev.id, { startAt: addMin(START, 30) }), call("addTicketType", ctxA, ev.id, { name: "E7x", priceSatang: 1, quota: 1 })]; w = await waitWaiters(b.pid, 3, 4000); rs = await withTimer(Promise.all(ps), 30_000, "E-7"); }
    finally { await b.release("ROLLBACK"); }
    ok(w.max >= 3, `ผู้รอ ${fmt(w)}`); eq(rs.map((r) => [r.ok, r.e]), [["THROW", "BUSY"], ["THROW", "BUSY"], ["THROW", "BUSY"]], "BUSY");
    eq([(await q<{ s: string }>(`SELECT status::text AS s FROM "TicketEvent" WHERE id = $1`, [ev.id]))[0].s, (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TicketType" WHERE "eventId" = $1`, [ev.id]))[0].n], ["PUBLISHED", 1], "ไม่เขียน");
  });
  await st("E-8", "EVENT_NOT_FOUND: setEventStatus/updateEvent(เวลา)/addTicketType บนอีเวนต์ไม่มีจริง หรืออีเวนต์ร้านอื่น ⇒ Error(\"EVENT_NOT_FOUND\") · อีเวนต์ร้านอื่นไม่ถูกแตะ", async () => {
    needA1(); const ev = await mkEvent(ctxA, "E8", [{ name: "E8", quota: 5 }]);
    const rs = [await call("setEventStatus", ctxA, "ไม่มีจริง", "ENDED"), await call("updateEvent", ctxA, "ไม่มีจริง", { startAt: START }), await call("addTicketType", ctxA, "ไม่มีจริง", { name: "x", priceSatang: 1, quota: 1 }),
      await call("setEventStatus", ctxB, ev.id, "CANCELLED"), await call("updateEvent", ctxB, ev.id, { startAt: addMin(START, 60) }), await call("addTicketType", ctxB, ev.id, { name: "x", priceSatang: 1, quota: 1 })];
    eq(rs.map((r) => r.e), Array(6).fill("EVENT_NOT_FOUND"), "ข้อผิดพลาด");
    eq([(await q<{ s: string }>(`SELECT status::text AS s FROM "TicketEvent" WHERE id = $1`, [ev.id]))[0].s, ((await q<{ t: Date }>(`SELECT "startAt" AS t FROM "TicketEvent" WHERE id = $1`, [ev.id]))[0].t).toISOString(), (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TicketType" WHERE "eventId" = $1`, [ev.id]))[0].n], ["PUBLISHED", START.toISOString(), 1], "ร้าน A ไม่ถูกแตะ");
  });
  groupLine("E");

  // ═══════════════ SR. จุดเบี่ยง ensureStarRowsTx: ตั้ง session = Σ แถว (type,"*") ตอนสร้างแถว (ตรวจซ้ำ r1) ═══════════════
  console.log("\n── SR: สร้างแถว (type,\"*\") ตอนขาย · ยอดรอบ ──");
  /** อีเวนต์ที่มีรอบ + ประเภทแทรก SQL (ไม่มีแถว *) + ออเดอร์เดิม PAID k ใบต่อประเภท (sessionId = รอบ) */
  const typesNoRow = async (ev: { id: string; s: string }, ks: number[], tag: string) => {
    const out: string[] = [];
    for (const [i, k] of ks.entries()) {
      const ty = await insertRow("TicketType", { id: rid("ty"), tenantId: tA, unitId: uA, eventId: ev.id, name: `${tag}${i}`, priceSatang: 100, quota: 30, sold: 0, sortOrder: i, active: true, updatedAt: new Date() });
      if (k > 0) { const o = await insertRow("TicketOrder", { id: rid("o"), tenantId: tA, unitId: uA, eventId: ev.id, orderNo: `TO-SR-${hex(4)}`, buyerName: "เดิม", status: "PAID", totalSatang: 100 * k, channel: "STAFF", sessionId: ev.s, updatedAt: new Date() });
        for (let j = 0; j < k; j++) await insertRow("TicketAdmission", { id: rid("a"), tenantId: tA, unitId: uA, eventId: ev.id, orderId: o, ticketTypeId: ty, code: `TK-SR${hex(5)}`, priceSatang: 100, status: "VALID", sessionId: ev.s, updatedAt: new Date() }); }
      out.push(ty);
    }
    return out;
  };
  await st("SR-1", "(ก) ยิงพร้อมกัน 8 คำขอ 4 ประเภทบนรอบเดียวที่ยังไม่มีแถว (type,\"*\") (ออเดอร์เดิม 1–4 ใบต่อประเภท · ตัวขวางที่รอบ · ผู้รอจริง) ⇒ ทุกแถว = I-1 · session.sold = Σ · ไม่มียอดของธุรกรรมอื่นถูกทับ · สำเนาตรง", async () => {
    needA1(); const ev = await mkEvent(ctxA, "SR1"); const tys = await typesNoRow(ev, [1, 2, 3, 4], "SR1");
    const b = await blocker(`SELECT 1 FROM "TicketSession" WHERE id = $1 FOR UPDATE`, [ev.s]); let rs: Rec[] = []; let w = { max: 0, direct: 0 };
    try { const ps = Array.from({ length: 8 }, (_, i) => order(ctxA, ev.id, [[tys[i % 4], 1]])); w = await waitWaiters(b.pid, 6, 1500); await b.release(); rs = await withTimer(Promise.all(ps), 60_000, "SR-1"); }
    finally { await b.release(); }
    ok(w.direct >= 1 && w.max >= 4, `ผู้รอ ${fmt(w)}`); eq(rs.filter((r) => r.ok !== true).map(fmt), [], "ล้ม");
    eq(await Promise.all(tys.map(async (t) => (await row(ev.s, t, "*"))?.sold)), [3, 4, 5, 6], "แถว * = เดิม + 2");
    eq((await q<{ s: number }>(`SELECT sold AS s FROM "TicketSession" WHERE id = $1`, [ev.s]))[0].s, 18, "session.sold"); eq(await balance(ev.id), [], "สมดุล");
  });
  await st("SR-2", "(ข) รอบที่มี hold ACTIVE ของประเภท A (2 ที่) แล้วขายประเภท B ที่ยังไม่มีแถว ⇒ session.held ยัง 2 (ไม่หาย) · sold ถูก · สมดุล", async () => {
    needA1(); const ev = await mkEvent(ctxA, "SR2", [{ name: "SR2A", quota: 9 }]); const base = nextBase(); const [tb] = await typesNoRow(ev, [2], "SR2B");
    ok((await holdOf(sctx({ now: base }), [line(ev.id, ev.s, [[ev.types[0], 2]])])).h.ok === true, "hold A");
    ok((await order(ctxA, ev.id, [[tb, 1]])).ok === true, "ขาย B");
    eq((await q<{ sold: number; held: number }>(`SELECT sold, held FROM "TicketSession" WHERE id = $1`, [ev.s]))[0], { sold: 3, held: 2 }, "session"); eq(await balance(ev.id), [], "สมดุล");
  });
  await st("SR-3", "(ค) ยอดรอบเพี้ยน (session.sold +5 ตรงฐาน) แล้วสร้างแถวประเภทใหม่ตอนขาย ⇒ ต้องไม่กลบเงียบ: ปฏิเสธ (STATE_CONFLICT/throw · ยอดไม่เปลี่ยน) หรือ ซ่อมพร้อมร่องรอย (OpsEvent ของร้านจาก ticket.*) — รายงานพฤติกรรมจริง", async () => {
    needA1(); const ev = await mkEvent(ctxA, "SR3", [{ name: "SR3A", quota: 9 }]);
    ok((await order(ctxA, ev.id, [[ev.types[0], 2]])).ok === true, "ขาย A"); await pool.query(`UPDATE "TicketSession" SET sold = sold + 5 WHERE id = $1`, [ev.s]);
    const [tb] = await typesNoRow(ev, [0], "SR3B"); const t0 = new Date(Date.now() - 1000);
    const r = await order(ctxA, ev.id, [[tb, 1]]);
    const after = (await q<{ s: number }>(`SELECT sold AS s FROM "TicketSession" WHERE id = $1`, [ev.s]))[0].s;
    const ops = await q<{ level: string; source: string; message: string }>(`SELECT level::text AS level, source, message FROM "OpsEvent" WHERE "tenantId" = $1 AND "createdAt" >= $2 AND source LIKE 'ticket%'`, [tA, t0]);
    console.log(`     ℹ️ SR-3 พฤติกรรมจริง: createOrder=${fmt(r).slice(0, 80)} · session.sold 7(เพี้ยน) ⇒ ${after} · OpsEvent ${ops.length} ${fmt(ops).slice(0, 120)}`);
    const rejected = r.ok !== true && after === 7, traced = r.ok === true && ops.length > 0;
    ok(rejected || traced, `กลบเงียบ: ขาย ${r.ok} · session.sold 7 ⇒ ${after} · ไม่มี OpsEvent`);
  });
  groupLine("SR");

  // ═══════════════ N. เลขออเดอร์เส้นเดิม (SellCounter) ═══════════════
  console.log("\n── N: เลขออเดอร์เส้นเดิม SellCounter ──");
  const day = bkkDay(); const pre = `TO-${day}-`;
  await st("N-1", "ต่อจากเลขเดิมของวัน: มี TO-<วันนี้>-0007 อยู่ก่อน ⇒ ออเดอร์ถัดไป 0008 · รูปเดิม · แถว SellCounter series TO:<unitId> period <YYMMDD>", async () => {
    needA1(); const cN = { tenantId: tA, unitId: uN }; const ev = await mkEvent(cN, "N1", [{ name: "N1", quota: 50 }]);
    await insertRow("TicketOrder", { id: rid("o"), tenantId: tA, unitId: uN, eventId: ev.id, orderNo: `${pre}0007`, buyerName: "เดิม", status: "CANCELLED", totalSatang: 0, channel: "STAFF", sessionId: ev.s, updatedAt: new Date() });
    const r = await order(cN, ev.id, [[ev.types[0], 1]]); ok(r.ok === true, fmt(r)); eq(r.orderNo, `${pre}0008`, "เลข");
    eq((await q<{ seq: number }>(`SELECT seq FROM "SellCounter" WHERE "tenantId" = $1 AND series = $2 AND period = $3`, [tA, `TO:${uN}`, day]))[0]?.seq, 8, "SellCounter");
    const r2 = await order(cN, ev.id, [[ev.types[0], 1]]); eq(r2.orderNo, `${pre}0009`, "ถัดไป");
  });
  await st("N-2", "ผู้รอล็อก 9: createOrder 20 คำขอพร้อมกันข้าม 2 อีเวนต์หน่วยเดียว รอแถว SellCounter เดียว (ตัวขวาง · ผู้รอจริง) ⇒ สำเร็จ 20 · ไม่ซ้ำ · ต่อเนื่อง · รูปเดิม", async () => {
    needA1(); const cN = { tenantId: tA, unitId: uN }; const e1 = await mkEvent(cN, "N2a", [{ name: "N2a", quota: 50 }]), e2 = await mkEvent(cN, "N2b", [{ name: "N2b", quota: 50 }]);
    ok((await order(cN, e1.id, [[e1.types[0], 1]])).ok === true, "ตั้งแถวเลข");
    const b = await blocker(`SELECT 1 FROM "SellCounter" WHERE "tenantId" = $1 AND series = $2 AND period = $3 FOR UPDATE`, [tA, `TO:${uN}`, day]); let rs: Rec[] = []; let w = { max: 0, direct: 0 };
    try { const ps = Array.from({ length: 20 }, (_, i) => order(cN, i % 2 ? e2.id : e1.id, [[i % 2 ? e2.types[0] : e1.types[0], 1]])); w = await waitWaiters(b.pid, 2, 1500); await b.release(); rs = await withTimer(Promise.all(ps), 120_000, "N-2"); }
    finally { await b.release(); }
    console.log(`     ℹ️ N-2 ผู้รอสูงสุด ${w.max}`); ok(w.direct >= 1 && w.max >= 2, `ผู้รอ ${fmt(w)}`);
    eq(rs.filter((r) => r.ok !== true).map(fmt).slice(0, 2), [], "ล้ม");
    const nos = rs.map((r) => String(r.orderNo)); ok(nos.every((n) => new RegExp(`^${pre}\\d{4}$`).test(n)), `รูป ${nos[0]}`);
    const ns = nos.map((n) => Number(n.slice(-4))).sort((a, b) => a - b); eq([new Set(nos).size, ns[19] - ns[0]], [20, 19], "ไม่ซ้ำ/ต่อเนื่อง");
  });
  await st("N-3", "แข่ง INSERT แรกของวัน (หน่วยใหม่ · มี 0007 อยู่ก่อน): อีกธุรกรรม INSERT แถวเลขค้าง ⇒ createOrder รอดัชนี unique จริง · อีกฝั่ง ROLLBACK ⇒ ได้ 0008 · อีกฝั่ง COMMIT (ได้ 0009) ⇒ ได้ 0010", async () => {
    needA1(); const cN = { tenantId: tA, unitId: uN2 }; const ev = await mkEvent(cN, "N3", [{ name: "N3", quota: 50 }]);
    await insertRow("TicketOrder", { id: rid("o"), tenantId: tA, unitId: uN2, eventId: ev.id, orderNo: `${pre}0007`, buyerName: "เดิม", status: "CANCELLED", totalSatang: 0, channel: "STAFF", sessionId: ev.s, updatedAt: new Date() });
    const out: string[] = [];
    for (const [how, seq] of [["ROLLBACK", 8], ["COMMIT", 9]] as const) { // ROLLBACK: อีกฝั่งถอย ⇒ ตัวเรา INSERT เอง seed = max+1 = 0008 · COMMIT: อีกฝั่งได้ 0009 ⇒ ตัวเราเข้า DO UPDATE ⇒ 0010
      await pool.query(`DELETE FROM "SellCounter" WHERE "tenantId" = $1 AND series = $2`, [tA, `TO:${uN2}`]);
      const b = await blocker(`INSERT INTO "SellCounter" (id, "tenantId", series, period, seq, "updatedAt") VALUES ($1, $2, $3, $4, $5, now())`, [rid("sc"), tA, `TO:${uN2}`, day, seq]); let r: Rec = {}; let w = { max: 0, direct: 0 };
      try { const p = order(cN, ev.id, [[ev.types[0], 1]]); w = await waitWaiters(b.pid, 1, 8000); await b.release(how); r = await withTimer(p, 30_000, "N-3"); } finally { await b.release(how); }
      ok(w.direct >= 1, `${how}: ไม่รอดัชนี unique ${fmt(w)}`); ok(r.ok === true, `${how}: ${fmt(r)}`); out.push(String(r.orderNo));
    }
    eq(out, [`${pre}0008`, `${pre}0010`], "เลข");
  });
  /** หน่วยใหม่ + อีเวนต์ + ออเดอร์แรก (สร้างแถว SellCounter) แล้วตั้ง seq = 5 + แทรก TO-<วันนี้>-0006 ตรงฐาน (จำลองโค้ดเก่า max+1 ช่วง deploy) */
  const takenSetup = async (tag: string) => {
    const u = rid(`u${tag}`); await insertRow("BusinessUnit", { id: u, tenantId: tA, type: "TICKET", name: `หน่วย ${tag}`, slug: `${SLUG}${tag.toLowerCase()}-${STAMP}`, settings: "{}", updatedAt: new Date() });
    const c = { tenantId: tA, unitId: u }; const ev = await mkEvent(c, tag, [{ name: tag, quota: 50 }]);
    const first = await order(c, ev.id, [[ev.types[0], 1]]); ok(first.ok === true, `ออเดอร์แรก ${fmt(first)}`); eq(first.orderNo, `${pre}0001`, "เลขแรก");
    await pool.query(`UPDATE "SellCounter" SET seq = 5 WHERE "tenantId" = $1 AND series = $2 AND period = $3`, [tA, `TO:${u}`, day]);
    await insertRow("TicketOrder", { id: rid("o"), tenantId: tA, unitId: u, eventId: ev.id, orderNo: `${pre}0006`, buyerName: "โค้ดเก่า", status: "CANCELLED", totalSatang: 0, channel: "STAFF", sessionId: ev.s, updatedAt: new Date() });
    return { c, ev, u };
  };
  const seqOf = async (u: string) => (await q<{ seq: number }>(`SELECT seq FROM "SellCounter" WHERE "tenantId" = $1 AND series = $2 AND period = $3`, [tA, `TO:${u}`, day]))[0]?.seq;
  await st("N-4", "ทางซ่อมเลข TO (MAJOR-2): ตัวนับของวัน = 5 แต่มี TO-<วันนี้>-0006 อยู่แล้ว (โค้ดเก่าออก max+1) ⇒ createOrder ถัดไปสำเร็จได้ 0007 · ครั้งถัดไป 0008 · ไม่มี P2002 · ตัวนับ = 8", async () => {
    needA1(); const x = await takenSetup("N4");
    const r1 = await order(x.c, x.ev.id, [[x.ev.types[0], 1]]), r2 = await order(x.c, x.ev.id, [[x.ev.types[0], 1]]);
    eq([r1.ok, r1.orderNo, r2.ok, r2.orderNo, await seqOf(x.u)], [true, `${pre}0007`, true, `${pre}0008`, 8], `ผล ${fmt([r1, r2]).slice(0, 200)}`);
  });
  await st("N-5", "ทางซ่อมเลข TO ภายใต้การแข่ง: ตั้งเหมือน N-4 แล้วยิง createOrder พร้อมกัน 5 คำขอ ⇒ สำเร็จครบ · เลขไม่ซ้ำ ต่อเนื่อง 0007–0011 · ตัวนับ = 11", async () => {
    needA1(); const x = await takenSetup("N5");
    const rs = await withTimer(Promise.all(Array.from({ length: 5 }, () => order(x.c, x.ev.id, [[x.ev.types[0], 1]]))), 60_000, "N-5");
    eq(rs.filter((r) => r.ok !== true).map(fmt).slice(0, 2), [], "ล้ม");
    eq([rs.map((r) => String(r.orderNo)).sort(), await seqOf(x.u)], [["0007", "0008", "0009", "0010", "0011"].map((n) => `${pre}${n}`), 11], "เลข");
  });
  await st("N-6", "ทางปกติ (ไม่ชน) ไม่สแกนออเดอร์ของวัน: คิวรีที่ createOrder ส่ง (ดักด้วย Prisma query event ของ client ที่ส่งเข้า createOrder) ไม่มี max(/LIKE/ORDER BY บน \"TicketOrder\" · ตัวควบคุม: ทางที่ชน (เลขถูกใช้แล้ว) ต้องเห็นคิวรี max บน TicketOrder", async () => {
    needA1();
    const PC = await tryImport("@prisma/client"), PA = await tryImport("@prisma/adapter-pg");
    const Ctor = PC.mod?.PrismaClient as (new (o: Rec) => Rec) | undefined, Ad = PA.mod?.PrismaPg as (new (o: Rec) => unknown) | undefined; ok(Ctor && Ad, "โหลด PrismaClient/PrismaPg ไม่ได้");
    const logs: string[] = []; const cl = new (Ctor as new (o: Rec) => Rec)({ adapter: new (Ad as new (o: Rec) => unknown)({ connectionString: process.env.DATABASE_URL }), log: [{ emit: "event", level: "query" }] });
    (cl.$on as AnyFn).call(cl, "query", (e: { query: string }) => { logs.push(e.query); });
    try {
      const u = rid("uN6"); await insertRow("BusinessUnit", { id: u, tenantId: tA, type: "TICKET", name: "หน่วย N6", slug: `${SLUG}n6-${STAMP}`, settings: "{}", updatedAt: new Date() });
      const c = { tenantId: tA, unitId: u }; const ev = await mkEvent(c, "N6", [{ name: "N6", quota: 50 }]);
      ok((await order(c, ev.id, [[ev.types[0], 1]])).ok === true, "ออเดอร์แรก (สร้างตัวนับ)");
      const scan = (xs: string[]) => xs.filter((x) => /"TicketOrder"/.test(x) && /\bmax\s*\(|\bLIKE\b|ORDER BY[^;]*"orderNo"/i.test(x));
      logs.length = 0; const r = await call("createOrder", c, { eventId: ev.id, buyerName: "ปกติ", lines: [{ ticketTypeId: ev.types[0], qty: 1 }] }, cl); ok(r.ok === true, fmt(r));
      const normal = [...logs]; ok(normal.length > 0, "ไม่ได้ดักคิวรีเลย (client ไม่ถูกใช้)");
      console.log(`     ℹ️ N-6 ทางปกติ: คิวรี ${normal.length} คำสั่ง · สแกนออเดอร์ ${scan(normal).length}`);
      eq(scan(normal).map((x) => x.replace(/\s+/g, " ").slice(0, 100)), [], "ทางปกติสแกนออเดอร์");
      await insertRow("TicketOrder", { id: rid("o"), tenantId: tA, unitId: u, eventId: ev.id, orderNo: `${pre}0003`, buyerName: "โค้ดเก่า", status: "CANCELLED", totalSatang: 0, channel: "STAFF", sessionId: ev.s, updatedAt: new Date() });
      logs.length = 0; const r2 = await call("createOrder", c, { eventId: ev.id, buyerName: "ชน", lines: [{ ticketTypeId: ev.types[0], qty: 1 }] }, cl); ok(r2.ok === true, fmt(r2));
      ok(scan([...logs]).length >= 1, "ตัวควบคุม: ทางที่ชนต้องเห็นคิวรี max บน TicketOrder (ตัวดักใช้ได้จริง)");
    } finally { try { await (cl.$disconnect as AnyFn).call(cl); } catch { /* */ } }
  });
  groupLine("N");

  // ═══════════════ X. 50 คำขอ ═══════════════
  console.log("\n── X: 50 คำขอบนรอบ capacity + (type,\"*\") + (null,COUNTER) ──");
  await st("X-1", "createOrder 25 + si hold (COUNTER) 25 พร้อมกันบนรอบที่ capacity · (type,\"*\") · (null,COUNTER) เหลือ 1 (ตัวขวางที่รอบ · ผู้รอจริง) ⇒ สำเร็จ 1 · ไม่มี 40P01 · I-1/I-1c/สำเนาสมดุล", async () => {
    needA1(); const ev = await mkEvent(ctxA, "X1", [{ name: "X1", quota: 30 }]); const base = nextBase();
    ok((await order(ctxA, ev.id, [[ev.types[0], 5]])).ok === true, "ขายตั้งต้น 5");
    await pool.query(`UPDATE "TicketSession" SET capacity = 8 WHERE id = $1`, [ev.s]);
    ok((await scq(ctxA, { sessionId: ev.s, ticketTypeId: null, channel: "COUNTER", quota: 6 })).ok === true, "แถว COUNTER");
    const L = [line(ev.id, ev.s, [[ev.types[0], 1]])]; const qq = asRec((await sm("quote", sctx({ now: base }), { lines: L })).value) ?? {};
    const b = await blocker(`SELECT 1 FROM "TicketSession" WHERE id = $1 FOR UPDATE`, [ev.s]); let rs: Rec[] = []; let w = { max: 0, direct: 0 };
    try { const ps = [...Array.from({ length: 25 }, () => order(ctxA, ev.id, [[ev.types[0], 1]])), ...Array.from({ length: 25 }, () => sm("hold", sctx({ now: base }), { quote: { lines: L }, quoteId: qq.quoteId, idempotencyKey: ikey() }))]; w = await waitWaiters(b.pid, 8, 1500); await b.release(); rs = await withTimer(Promise.all(ps), 180_000, "X-1"); }
    finally { await b.release(); }
    console.log(`     ℹ️ X-1 ผู้รอสูงสุด ${w.max}`); ok(w.direct >= 1 && w.max >= 5, `ผู้รอ ${fmt(w)}`);
    eq(rs.filter(isDeadlock).length, 0, "40P01");
    eq([rs.filter((r) => r.ok === true).length, rs.filter((r) => (r.ok === false && typeof r.reason === "string" && /เต็มแล้ว/.test(String(r.reason))) || (r.ok === false && ["SOLD_OUT", "INSUFFICIENT_ALLOTMENT"].includes(String(r.code)))).length], [1, 49], `ผล (อื่น ${fmt(rs.find((r) => r.ok !== true && r.ok !== false))})`);
    eq(await balance(ev.id), [], "สมดุล"); const r = await row(ev.s, null, "COUNTER"); eq((r?.sold ?? 0) + (r?.held ?? 0), 6, "COUNTER เต็มพอดี");
  });
  groupLine("X");

  // ═══════════════ D · R ═══════════════
  console.log("\n── D · R: dueAt · สิทธิ์ · สำเนาหลังทุกคำสั่ง ──");
  await st("D-1", "OQ257: confirm ภายหลังการถือ ⇒ dues[0].dueAt = hold.expiresAt (ไม่ใช่ now ของ confirm + K1)", async () => {
    needA1(); const ev = await mkEvent(ctxA, "D1", [{ name: "D1", quota: 9 }]); const base = nextBase();
    const h = await holdOf(sctx({ now: base }), [line(ev.id, ev.s, [[ev.types[0], 1]])]); const exp = (await q<{ e: Date }>(`SELECT "expiresAt" AS e FROM "TicketHold" WHERE id = $1`, [h.holdId]))[0].e;
    const b = asArr(V(await confirmOf(sctx({ now: addMin(base, 4) }), h.holdId, h.quoteId), "confirm"))[0] ?? {};
    eq([asArr(b.dues)[0]?.dueAt, exp.toISOString()], [addMin(base, 10).toISOString(), addMin(base, 10).toISOString()], "dueAt");
  });
  await st("R-1", "สิทธิ์ใหม่ในหมวด ticket: ticket.session.edit (สร้าง/แก้/ปิดรอบ) · ticket.quota.edit (แก้ความจุและโควตาตั๋ว)", () => {
    needA1(); const blk = /module:\s*"ticket"[\s\S]*?actions:\s*\{([\s\S]*?)\}/.exec(read("src/lib/core/permissions.ts"))?.[1] ?? "";
    eq([/"ticket\.session\.edit"\s*:\s*"สร้าง\/แก้\/ปิดรอบ"/.test(blk), /"ticket\.quota\.edit"\s*:\s*"แก้ความจุและโควตาตั๋ว"/.test(blk)], [true, true], "สิทธิ์");
  });
  await st("R-2", "สำเนา TicketType.sold ไม่ถูกเขียนหลังทุกคำสั่ง (K1.2 a4) · สมดุล I-1 (ขาย · ถือ · ยืนยัน · ปล่อย · กวาด · ยกเลิก · markPaid · setChannelQuota) ในทุกกลุ่ม (LIFF · POS · AGENT_PORTAL · OTA · STAFF · ONLINE)", async () => {
    needC(); const ev = await mkEvent(ctxA, "R2", [{ name: "R2", quota: 60 }]); const base = nextBase(); const bad: string[] = []; const C0 = (await q<{ sold: number }>(`SELECT sold FROM "TicketType" WHERE id = $1`, [ev.types[0]]))[0].sold;
    const chk = async (w: string) => { for (const b of await balance(ev.id)) bad.push(`${w}: ${b}`); const r = await row(ev.s, ev.types[0], "*"); const t = (await q<{ sold: number }>(`SELECT sold FROM "TicketType" WHERE id = $1`, [ev.types[0]]))[0].sold; void r; if (t !== C0) bad.push(`${w}: สำเนาถูกเขียน ${t}`); };
    for (const g of GROUPS) { await scq(ctxA, { sessionId: ev.s, ticketTypeId: null, channel: g, quota: 50 }); await chk(`scq ${g}`); }
    const o1 = await order(ctxA, ev.id, [[ev.types[0], 2]]); await chk("STAFF"); const o2 = await order(ctxA, ev.id, [[ev.types[0], 1]], { channel: "ONLINE" }); await chk("ONLINE");
    const hs: { holdId: string; quoteId: string; ch: string }[] = [];
    for (const ch of ["LIFF", "POS", "AGENT_PORTAL", "OTA"]) { const h = await holdOf(sctx({ now: base, ch }), [line(ev.id, ev.s, [[ev.types[0], 2]])]); ok(h.h.ok === true, `${ch}: ${fmt(h.h)}`); hs.push({ holdId: h.holdId, quoteId: h.quoteId, ch }); await chk(`ถือ ${ch}`); }
    const bA = asArr(V(await confirmOf(sctx({ now: addMin(base, 1), ch: "AGENT_PORTAL" }), hs[2].holdId, hs[2].quoteId), "confirm"))[0] ?? {}; await chk("ยืนยัน AGENT_PORTAL");
    const bO = asArr(V(await confirmOf(sctx({ now: addMin(base, 1), ch: "OTA" }), hs[3].holdId, hs[3].quoteId), "confirm"))[0] ?? {}; await chk("ยืนยัน OTA");
    await call("markPaid", ctxA, bA.bookingId); await chk("markPaid");
    await sm("cancel", sctx({ now: addMin(base, 2), ch: "OTA" }), { bookingId: bO.bookingId, mode: "EXECUTE", reason: "x", idempotencyKey: ikey() }); await chk("si cancel");
    await expire(addMin(base, 11)); await chk("กวาด (แปลง+หมดเวลา)");
    await call("cancelOrder", ctxA, bA.bookingId); await chk("cancelOrder PAID"); await call("cancelOrder", ctxA, o1.orderId); await call("cancelOrder", ctxA, o2.orderId); await chk("cancelOrder เดิม");
    eq(bad, [], "ไม่สมดุล");
    eq((await q<{ s: number }>(`SELECT coalesce(sum(sold + held), 0)::int AS s FROM "TicketChannelQuota" WHERE "sessionId" = $1`, [ev.s]))[0].s, 0, "จบที่ 0 ทุกแถว");
  });
  groupLine("R");

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : cks.some((c) => c.res === "NOTBUILT") ? 2 : 0;
} catch (e) {
  record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e)); exitCode = 1;
} finally {
  try { await cleanupTenants(tenantIds); await cleanupUsers(); await dropStale(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS K1.2 a1 · กลุ่มช่องทาง · setChannelQuota · ชั้น E · SellCounter · ticket_k12 =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
