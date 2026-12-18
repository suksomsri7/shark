// QC — TRIPS K1.2 รอบ a3-0 (เต็ม) · ตัวห่อ As ของเส้นเดิม · ทางเงินขายหน้าร้าน sellAtCounterAs · ด่านอีเวนต์ปิดของคำสั่งรอบ · VM pendingOrders · ทางเดิมคงรูป
// oracle ของผู้เขียนข้อสอบรอบ 0 — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ผู้คุมตัดสิน · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// สัญญา: ledger/trips-briefs/K1.2-current.md §8.2.0–§8.2.3 + มติผู้คุมรอบ 6–7 · reviews/K1.2-brief-review.md "รอบ a3 + b1" (A3-B1 · A3-M1 · A3-M2 · MINOR 1 2 6)
//
// ═══ สัญญาชื่อ (SN) ═══
// SN-1 ตัวห่อหาได้จาก facade `@/lib/modules/ticket` หรือ `ticket/service`: createEventAs updateEventAs setEventStatusAs archiveEventAs addTicketTypeAs updateTicketTypeAs
//      sellAtCounterAs markPaidAs cancelOrderAs checkInAs · ctx = {tenantId, actorUserId} · input มี unitId · ผล {ok:true,…} | {ok:false, code, reason?, details?} ไม่ throw
// SN-2 สิทธิ์: createEventAs/updateEventAs = ticket.event.create (+ ticket.type.create เมื่อ createEventAs มี types) · setEventStatusAs = ticket.event.setStatus · archiveEventAs = ticket.event.archive
//      addTicketTypeAs = ticket.type.create · updateTicketTypeAs{active:false} = ticket.type.delete · {active:true}/ช่องข้อมูล = ticket.type.create · sellAtCounterAs = ticket.order.create (+ paid:true ⇒ ticket.order.markPaid)
//      markPaidAs = ticket.order.markPaid · cancelOrderAs = ticket.order.cancel · checkInAs = ticket.checkin.scan · ไม่ผ่าน ⇒ FORBIDDEN {action} ไม่เขียน ไม่ audit · ข้ามร้าน/หน่วย/ไม่ใช่ TICKET/ไม่มี unitAccess ⇒ NOT_FOUND
// SN-3 วันเวลาใน input ของตัวห่อ = สตริง ISO (แบบคำสั่ง a2) · createEventAs ผล {ok:true, eventId, typeIds} · saleMode "OPEN_DATED" ⇒ VALIDATION reason MODE_OPEN_DATED
// SN-4 sellAtCounterAs input {unitId, eventId, sessionId?, requestId(uuid · บังคับ), buyerName, buyerPhone?, lines[{ticketTypeId, qty}], note?, paid, keepOnPayFail?}
//      สำเร็จ {ok:true, orderId, orderNo, admissionCount, totalSatang, paid, outcome:"PAID"|"RESERVED", saleStatus?}
//      PAYMENT_FAILED {reason, orderId, orderNo, orderCancelled} · PAYMENT_UNCERTAIN {orderId, orderNo, saleStatus} · STATE_CONFLICT {status, orderId?, saleStatus?} · CUTOFF_PASSED · EVENT_CLOSED · SOLD_OUT · INSUFFICIENT_ALLOTMENT
// SN-5 audit: ticket.order.create after {requestId, orderId, paidRequested} (ธุรกรรม A) · ticket.order.payFailed after {requestId, orderId, reason, orderCancelled} · ticket.order.markPaid · ticket.event.create/update/archive · ticket.type.create
// SN-6 กันซ้ำ: pg_advisory_xact_lock(hashtext('ticket-sell:' || tenantId || ':' || requestId)) ชั้น 0 (ใบ §8.2.2 ข้อ 2 ตรงตัว) · บิล POS คีย์ `ticket-sale-<orderId>` · outbox คีย์ `ticket.order.paid#<orderId>`
// SN-7 VM: loadTicketEventVM sessions[].pendingOrders · days[].pendingOrders = ออเดอร์ PENDING ไม่มี hold ACTIVE ของรอบ
//
// ═══ OC ═══
// OC-1 หน่วยผูก POS = ฟิกซ์เจอร์แบบ qc-ticket-money (system.createSystem("POS") + linkUnit) · ระบบบังคับกะ = AppSystem.settings {pos:{shift:{required:{otherSources:true}}}} · กะ = แถว PosShift OPEN ที่หน่วยตั๋ว (SQL)
// OC-2 "POS ล้มทั่วไป" = ตัวกระตุ้นฝั่งข้อสอบบน PosSale (BEFORE INSERT · เฉพาะหน่วยฟิกซ์เจอร์) RAISE · ไม่แตะโค้ด POS · reason ที่คาด = "ERROR" (ใบ §8.2.2 ข้อ 4)
// OC-3 PAYMENT_UNCERTAIN = ฉีดด้วยตัวกระตุ้น: PosSale INSERT ล้ม + กันการคืน PAID→PENDING ของ markPaid (svc MA5) บนหน่วยฟิกซ์เจอร์ ⇒ ออเดอร์ PAID ไม่มีบิล
// OC-4 จังหวะผู้รอ: ตัวกระตุ้นฝั่งข้อสอบเรียก pg_advisory_xact_lock(คีย์ของข้อสอบ) ที่ตัวขวางถือ ⇒ ผู้รอจริง (pg_locks advisory granted=false) · ปล่อยด้วยการปล่อยตัวขวาง · ไม่ใช้หน่วงเวลา
// OC-5 ฟิกซ์เจอร์ไม่มีบัญชี (ไม่ผูก ACCOUNT) — ข้อเงินตรวจที่บิล POS/การชำระ/outbox · สมุดบัญชีครอบโดย qc-ticket-money (เพื่อนบ้าน)
// OC-6 ยังไม่มี sellAtCounterAs ⇒ ข้อ a3-0 ทุกข้อ = NOTBUILT (รวมข้อที่ตรวจพฤติกรรมใหม่ของฟังก์ชันเดิม: createOrderAs markPaid/CUTOFF · ด่าน EVENT_CLOSED · updateTicketTypeAs ปิดประเภท · pendingOrders)
//      ข้อ L (ทางเดิม golden) และ PC รันได้เสมอ
//
// 🔴 ร้านชั่วคราว slug `trips-k12a30-*` ลบใน finally · ตัวกระตุ้น/ฟังก์ชันชั่วคราว `_qc_k12a30_*` ลบใน finally · exit FAIL ⇒ 1 · NOTBUILT ⇒ 2 · เขียวครบ ⇒ 0
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.2a3-0.mts
import { randomBytes, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { spawn } from "node:child_process";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-k1.2a3-0";
loadTripsQcEnv(LABEL);
// ── โหมดโปรเซสลูก (W-3 จำลองโปรเซสตาย): เรียก sellAtCounterAs หนึ่งครั้งแล้วจบ · ไม่รันข้อสอบ ──
if (process.env.K12A30_CHILD) {
  const { ctx, input } = JSON.parse(process.env.K12A30_CHILD) as { ctx: unknown; input: unknown };
  const S = (await import("@/lib/modules/ticket/service")) as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
  try { console.log(`CHILD_RESULT ${JSON.stringify(await S.sellAtCounterAs(ctx, input))}`); } catch (e) { console.log(`CHILD_THROW ${e instanceof Error ? e.message : String(e)}`); }
  process.exit(0);
}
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
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 400); } catch { return String(v); } };
const ok = (c: unknown, why: string): void => { if (!c) throw new AssertFail(why); };
const eq = (a: unknown, e: unknown, what: string): void => { if (!isDeepStrictEqual(a, e)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(e)}`); };
const nb = (what: string): never => { throw new NotBuilt(what); };
const ONLY = (process.env.K12_ONLY ?? "").split(",").map((x) => x.trim()).filter(Boolean); // ใช้เฉพาะรันตัวกลายพันธุ์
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
const rid = (p: string) => `k12a30_${p}_${Date.now().toString(36)}${hex(3)}`;
const ikey = () => `qck12a30${hex(6)}`;
const SLUG = "trips-k12a30-", EMAIL_PREFIX = "trips-k12a30-";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const addMin = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
const thaiDate = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
const DAY = 86_400_000;
const CLOSED_TXT = "อีเวนต์นี้ปิดการขายแล้ว";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 30 });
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

// ── ผู้รอล็อก ──
type Blocker = { pid: number; release: (how?: "COMMIT" | "ROLLBACK") => Promise<void> };
async function blocker(sql: string, params: unknown[]): Promise<Blocker> {
  const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect();
  await c.query("BEGIN"); await c.query(sql, params);
  const pid = Number((await c.query<{ p: number }>("SELECT pg_backend_pid() AS p")).rows[0].p); let done = false;
  return { pid, release: async (how = "COMMIT") => { if (done) return; done = true; await c.query(how).catch(() => undefined); await c.end().catch(() => undefined); } };
}
async function waitWaiters(bpid: number, n: number, ms = 8000): Promise<{ max: number; direct: number }> {
  const t0 = Date.now(); let max = 0, direct = 0;
  while (Date.now() - t0 < ms) {
    const r = (await q<{ n: number; d: number }>(`SELECT count(DISTINCT l.pid)::int AS n, count(DISTINCT l.pid) FILTER (WHERE $1 = ANY(pg_blocking_pids(l.pid)))::int AS d
      FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid WHERE NOT l.granted AND a.datname = current_database() AND l.pid <> pg_backend_pid()`, [bpid]))[0];
    max = Math.max(max, r.n); direct = Math.max(direct, r.d); if (r.n >= n && direct >= 1) break; await sleep(20);
  }
  return { max, direct };
}
async function probe(table: string, id: string, mode = "FOR UPDATE"): Promise<string> {
  const c = await pool.connect();
  try { await c.query("BEGIN"); await c.query(`SELECT 1 FROM "${table}" WHERE id = $1 ${mode} NOWAIT`, [id]); return "FREE"; }
  catch (e) { return pgCode(e) === "55P03" ? "LOCKED" : `ERR:${pgCode(e)}`; } finally { await c.query("ROLLBACK").catch(() => undefined); c.release(); }
}
const withTimer = async <T,>(p: Promise<T>, ms: number, what: string): Promise<T> => { let t: NodeJS.Timeout | undefined; try { return await Promise.race([p, new Promise<never>((_, rej) => { t = setTimeout(() => rej(new AssertFail(`${what}: ค้างเกิน ${ms / 1000} วิ`)), ms); })]); } finally { if (t) clearTimeout(t); } };
const isDeadlock = (r: Rec) => /40P01|deadlock/i.test(fmt(r));

// ── สูตรอิสระ I-1 / I-1c (คัดจาก qc-trips-k1.2a1 · OC-1) ──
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
  const bad: string[] = []; const copy = new Map<string, number>();
  for (const s of await q<{ id: string; sold: number; held: number; tenantId: string; unitId: string }>(`SELECT id, sold, held, "tenantId", "unitId" FROM "TicketSession" WHERE "eventId" = $1`, [eventId])) {
    let ss = 0, sh = 0;
    for (const r of await q<QRow>(`SELECT * FROM "TicketChannelQuota" WHERE "sessionId" = $1`, [s.id])) {
      if (r.channel !== "*" && !GROUPS.includes(r.channel)) { bad.push(`ชื่อดิบ ${r.channel}`); continue; }
      const x = (await q<{ sold: number; held: number }>(I1C_SQL, [s.tenantId, s.unitId, s.id, r.ticketTypeId, r.channel === "*" ? null : r.channel]))[0];
      if (r.sold !== x.sold || r.held !== x.held) bad.push(`${s.id.slice(-5)} ${r.ticketTypeId ? "t" : "all"}/${r.channel} ${r.sold}/${r.held} ≠ ${x.sold}/${x.held}`);
      if (r.channel === "*" && r.ticketTypeId) { ss += r.sold; sh += r.held; copy.set(r.ticketTypeId, (copy.get(r.ticketTypeId) ?? 0) + r.sold + r.held); }
    }
    if (s.sold !== ss || s.held !== sh) bad.push(`session ${s.id.slice(-5)} ${s.sold}/${s.held} ≠ Σ ${ss}/${sh}`);
  }
  for (const [t, n] of copy) { const v = (await q<{ sold: number }>(`SELECT sold FROM "TicketType" WHERE id = $1`, [t]))[0]?.sold; if (v !== n) bad.push(`สำเนา ${v} ≠ ${n}`); }
  return bad;
}

let exitCode = 1;
const appMods: Rec[] = [];
const dropSql: string[] = []; // ตัวกระตุ้น/ฟังก์ชันชั่วคราว — ลบใน finally เสมอ
try {
  try { const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id); if (stale.length) await cleanupTenants(stale); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }
  const DBI = await tryImport("@/lib/core/db"); if (DBI.mod) appMods.push(DBI.mod);
  const SVC = await tryImport("@/lib/modules/ticket/service");
  const FAC = await tryImport("@/lib/modules/ticket");
  const SET = await tryImport("@/lib/core/settings");
  const SYS = await tryImport("@/lib/modules/system/service");
  const svcFn = (n: string): AnyFn => { const f = SVC.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`ticket/service ไม่มี ${n}`); return f as AnyFn; };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return asRec(r) ?? { ok: "VOID", v: fmt(r) }; } catch (e) { if (e instanceof AssertFail || e instanceof NotBuilt) throw e; return { ok: "THROW", e: errMsg(e), pg: pgCode(e) }; } };
  const svc = (n: string, ...a: unknown[]) => call(svcFn(n), ...a);
  const A3 = (n: string): AnyFn => { const f = FAC.mod?.[n] ?? SVC.mod?.[n]; if (typeof f !== "function") nb(`ยังไม่มี ${n} (facade/service)`); return f as AnyFn; };
  const a3 = (n: string, ...a: unknown[]) => call(A3(n), ...a);
  const BUILT = typeof (FAC.mod?.sellAtCounterAs ?? SVC.mod?.sellAtCounterAs) === "function";
  const needA3 = () => { if (!BUILT) nb("ยังไม่มี sellAtCounterAs (รอบ a3-0)"); };
  const sellable = (): Rec => { const s = asRec(FAC.mod?.ticketSellable); if (!s) nb("ไม่มี ticketSellable"); return s as Rec; };
  const sm = async (m: string, ...a: unknown[]): Promise<Rec> => { try { return asRec(await (sellable()[m] as AnyFn).apply(sellable(), a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const codeR = (r: Rec, code: string, w: string) => ok(r.ok === false && r.code === code, `${w}: ต้อง ${code} ได้ ${fmt(r)}`);
  const reasonOf = (r: Rec) => String(r.reason ?? asRec(r.details)?.reason ?? "");
  const vr = (r: Rec, reason: string, w: string) => { codeR(r, "VALIDATION", w); eq(reasonOf(r), reason, `${w} reason`); };

  // ═══════════════ PC ═══════════════
  console.log("\n── PC: ตัวควบคุมบวก ──");
  await st("PC-1", "ฐานต่อได้ · seed · โมดูล ticket/service + facade + system/service + settings โหลดได้", async () => { eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug = 'andaman-dive'`))[0]?.n, 1, "seed"); ok(SVC.mod && FAC.mod && SYS.mod && SET.mod, `${SVC.err} ${FAC.err} ${SYS.err} ${SET.err}`); });

  // ── ร้าน/หน่วย/ผู้ใช้/POS ──
  const tA = rid("tA"), tB = rid("tB");
  const uA = rid("uA"), uO = rid("uO"), uBk = rid("uBk"), uPos = rid("uPos"), uSh = rid("uSh"), uPf = rid("uPf"), uU = rid("uU"), uX = rid("uX"), uV = rid("uV"), uB = rid("uB"), uW = rid("uW");
  let setupErr = ""; const U: Record<string, string> = {}; let posA = "", posS = "";
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow("Tenant", { id, name: `ทดสอบ K1.2a3-0 ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, updatedAt: new Date() }); tenantIds.push(id); }
    for (const [id, t, type, tag] of [[uA, tA, "TICKET", "a"], [uO, tA, "TICKET", "o"], [uBk, tA, "BOOKING", "bk"], [uPos, tA, "TICKET", "pos"], [uSh, tA, "TICKET", "sh"], [uPf, tA, "TICKET", "pf"], [uU, tA, "TICKET", "u"], [uX, tA, "TICKET", "x"], [uV, tA, "TICKET", "v"], [uB, tB, "TICKET", "b"], [uW, tA, "TICKET", "w"]] as const)
      await insertRow("BusinessUnit", { id, tenantId: t, type, name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: "{}", updatedAt: new Date() });
    const P = (...k: string[]) => Object.fromEntries(k.map((x) => [x, true]));
    const ALL = P("ticket.event.create", "ticket.event.setStatus", "ticket.event.archive", "ticket.type.create", "ticket.type.delete", "ticket.order.create", "ticket.order.markPaid", "ticket.order.cancel", "ticket.checkin.scan", "ticket.session.edit", "ticket.quota.edit");
    const users: [string, string, string, string[], Rec][] = [["oa", tA, "OWNER", ["*"], {}], ["ob", tB, "OWNER", ["*"], {}], ["none", tA, "STAFF", ["*"], {}],
      ["evc", tA, "STAFF", ["*"], P("ticket.event.create")], ["evct", tA, "STAFF", ["*"], P("ticket.event.create", "ticket.type.create")], ["evs", tA, "STAFF", ["*"], P("ticket.event.setStatus")],
      ["eva", tA, "STAFF", ["*"], P("ticket.event.archive")], ["tc", tA, "STAFF", ["*"], P("ticket.type.create")], ["td", tA, "STAFF", ["*"], P("ticket.type.delete")],
      ["oc", tA, "STAFF", ["*"], P("ticket.order.create")], ["mp", tA, "STAFF", ["*"], P("ticket.order.markPaid")], ["op", tA, "STAFF", ["*"], P("ticket.order.create", "ticket.order.markPaid")],
      ["cn", tA, "STAFF", ["*"], P("ticket.order.cancel")], ["ci", tA, "STAFF", ["*"], P("ticket.checkin.scan")], ["other", tA, "STAFF", [uO], ALL]];
    for (const [tag, tenantId, role, access, perms] of users) {
      const id = rid(`u${tag}`); U[tag] = id;
      await insertRow("User", { id, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() });
      await insertRow("Membership", { id: rid(`mb${tag}`), userId: id, tenantId, role, unitAccess: JSON.stringify(access), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    }
    const sys = SYS.mod ?? {};
    posA = String(asRec(await (sys.createSystem as AnyFn)(tA, "POS", "POS ตั๋ว K12A30"))?.id ?? "");
    for (const u of [uPos, uPf, uU, uX, uW]) await (sys.linkUnit as AnyFn)(tA, posA, u);
    posS = String(asRec(await (sys.createSystem as AnyFn)(tA, "POS", "POS บังคับกะ K12A30"))?.id ?? "");
    await pool.query(`UPDATE "AppSystem" SET settings = $2::jsonb WHERE id = $1`, [posS, JSON.stringify({ pos: { shift: { required: { otherSources: true } } } })]);
    await (sys.linkUnit as AnyFn)(tA, posS, uSh);
    ok(posA && posS, "ระบบ POS");
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => ok(!setupErr, setupErr);
  const C = (unitId: string) => ({ tenantId: tA, unitId });
  const ctxA = C(uA);
  const as = (u = "oa", t = tA) => ({ tenantId: t, actorUserId: U[u] });
  const T0 = new Date(Math.ceil((Date.now() + 2 * 3600_000) / 60_000) * 60_000);
  const START = new Date(Date.UTC(new Date(T0.getTime() + 30 * DAY).getUTCFullYear(), new Date(T0.getTime() + 30 * DAY).getUTCMonth(), new Date(T0.getTime() + 30 * DAY).getUTCDate(), 3, 0, 0));
  type Ev = { id: string; types: string[]; s: string };
  const mkEvent = async (ctx: Rec, name: string, types: { name: string; quota: number; price?: number }[] = [], publish = true, startAt = START): Promise<Ev> => {
    const ev = asRec(await svcFn("createEvent")(ctx, { name, startAt, endAt: addMin(startAt, 120) })) ?? {};
    const ids: string[] = []; for (const t of types) ids.push(String((asRec(await svcFn("addTicketType")(ctx, String(ev.id), { name: t.name, priceSatang: t.price ?? 10_000, quota: t.quota })) ?? {}).id));
    if (publish) await svcFn("publishEvent")(ctx, String(ev.id));
    return { id: String(ev.id), types: ids, s: (await q<{ id: string }>(`SELECT id FROM "TicketSession" WHERE "eventId" = $1`, [ev.id]))[0]?.id ?? "" };
  };
  const fx = (unitId: string, name: string, quota = 20, price = 10_000) => mkEvent(C(unitId), name, [{ name, quota, price }]);
  const BUYER = "ผู้ซื้อลับ K12A30";
  const order = (ctx: Rec, eventId: string, lines: [string, number][], extra: Rec = {}) => svc("createOrder", ctx, { eventId, buyerName: BUYER, lines: lines.map(([ticketTypeId, qty]) => ({ ticketTypeId, qty })), ...extra });
  const sellIn = (unitId: string, ev: Ev, qty: number, extra: Rec = {}): Rec => ({ unitId, eventId: ev.id, requestId: randomUUID(), buyerName: BUYER, lines: [{ ticketTypeId: ev.types[0], qty }], paid: true, ...extra });
  const sell = (u: string, input: Rec) => a3("sellAtCounterAs", as(u), input);
  /** OC-7 (มติผู้คุม MAJOR-1 ทาง ค′): คำขอ requestId เดิมที่ "ยังไม่จบ" อายุ ≤ 90 วิ ⇒ BUSY · ข้อที่จำลองคำขอค้าง/ตายแล้วส่งซ้ำ ทำให้คำขอเก่าด้วยการเลื่อน createdAt ของแถว AuditLog ทุกแถวของ requestId นี้ย้อน 100 วิ (ไม่มี migration ⇒ อายุมาจาก AuditLog) */
  const ageRequest = async (requestId: unknown) => { await pool.query(`UPDATE "AuditLog" SET "createdAt" = "createdAt" - interval '100 seconds' WHERE "tenantId" = $1 AND after->>'requestId' = $2`, [tA, String(requestId)]); };
  /** ส่งซ้ำจนไม่ได้ BUSY (BUSY = ลองใหม่ได้ · ไม่เขียน) · เพดาน 100 วิ */
  const replayUntil = async (u: string, input: Rec, ms = 100_000): Promise<Rec> => { const t0 = Date.now(); let r = await sell(u, input); while (r.code === "BUSY" && Date.now() - t0 < ms) { await sleep(2000); r = await sell(u, input); } return r; };
  const sess = async (id: string) => (await q<Rec & { sold: number; held: number; status: string; startsAt: Date }>(`SELECT * FROM "TicketSession" WHERE id = $1`, [id]))[0];
  const ord = async (id: unknown) => (await q<{ status: string; paid: boolean; totalSatang: number; orderNo: string; sessionId: string | null }>(`SELECT status::text AS status, "paidAt" IS NOT NULL AS paid, "totalSatang", "orderNo", "sessionId" FROM "TicketOrder" WHERE id = $1`, [id]))[0];
  const admSt = async (id: unknown) => (await q<{ s: string }>(`SELECT status::text s FROM "TicketAdmission" WHERE "orderId" = $1 ORDER BY id`, [id])).map((r) => r.s);
  const saleOf = async (id: unknown) => (await q<{ id: string; status: string; total: number; shiftId: string | null; source: string; sourceId: string | null }>(`SELECT id, status::text AS status, "grandTotalSatang" AS total, "shiftId", "sourceModule" AS source, "sourceId" FROM "PosSale" WHERE "tenantId" = $1 AND "idempotencyKey" = $2`, [tA, `ticket-sale-${String(id)}`]))[0] ?? null;
  const payOf = async (saleId: string) => (await q<{ type: string; amount: number }>(`SELECT type::text AS type, "amountSatang" AS amount FROM "PosPayment" WHERE "saleId" = $1 ORDER BY id`, [saleId])).map((p) => [p.type, p.amount]);
  const outboxN = async (id: unknown) => (await q<{ n: number }>(`SELECT count(*)::int n FROM "OutboxEvent" WHERE "tenantId" = $1 AND type = 'ticket.order.paid' AND "idempotencyKey" = $2`, [tA, `ticket.order.paid#${String(id)}`]))[0].n;
  const auditBy = async (action: string, requestId: string) => q<{ actorType: string; actorId: string | null; after: unknown }>(`SELECT "actorType"::text AS "actorType", "actorId", after FROM "AuditLog" WHERE "tenantId" = $1 AND action = $2 AND after->>'requestId' = $3 ORDER BY "createdAt", id`, [tA, action, requestId]);
  const audits = async (action: string, since: Date) => q<{ actorType: string; actorId: string | null; unitId: string | null; targetId: string | null; before: unknown; after: unknown }>(`SELECT "actorType"::text AS "actorType", "actorId", "unitId", "targetId", before, after FROM "AuditLog" WHERE "tenantId" = $1 AND action = $2 AND "createdAt" >= $3 ORDER BY "createdAt", id`, [tA, action, since]);
  const ordersOf = async (eventId: string) => (await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketOrder" WHERE "eventId" = $1`, [eventId]))[0].n;
  /** ภาพรวมของร้าน A: อีเวนต์/ประเภท/รอบ/แถว/ออเดอร์/ตั๋ว/บิล/การชำระ/outbox/audit/SellCounter */
  const snapT = async () => JSON.stringify(await q(`SELECT
      (SELECT md5(coalesce(string_agg(id || status || name || coalesce("archivedAt"::text, '-') || "startAt"::text, ',' ORDER BY id), '')) FROM "TicketEvent" WHERE "tenantId" = $1) ev,
      (SELECT md5(coalesce(string_agg(id || name || quota || sold || active || "priceSatang", ',' ORDER BY id), '')) FROM "TicketType" WHERE "tenantId" = $1) ty,
      (SELECT md5(coalesce(string_agg(id || status || sold || held || coalesce(capacity, -1) || "startsAt"::text || coalesce("cutoffAt"::text, '-'), ',' ORDER BY id), '')) FROM "TicketSession" WHERE "tenantId" = $1) se,
      (SELECT md5(coalesce(string_agg(id || channel || quota || sold || held, ',' ORDER BY id), '')) FROM "TicketChannelQuota" WHERE "tenantId" = $1) qu,
      (SELECT md5(coalesce(string_agg(id || status, ',' ORDER BY id), '')) FROM "TicketOrder" WHERE "tenantId" = $1) od,
      (SELECT md5(coalesce(string_agg(id || status, ',' ORDER BY id), '')) FROM "TicketAdmission" WHERE "tenantId" = $1) ad,
      (SELECT md5(coalesce(string_agg(id || status, ',' ORDER BY id), '')) FROM "PosSale" WHERE "tenantId" = $1) ps,
      (SELECT count(*) FROM "PosPayment" WHERE "tenantId" = $1) pp,
      (SELECT count(*) FROM "OutboxEvent" WHERE "tenantId" = $1) ob,
      (SELECT count(*) FROM "AuditLog" WHERE "tenantId" = $1) au,
      (SELECT md5(coalesce(string_agg(series || period || seq, ',' ORDER BY series, period), '')) FROM "SellCounter" WHERE "tenantId" = $1) sc`, [tA]));
  /** ตัวกระตุ้นชั่วคราวฝั่งข้อสอบ (OC-2/3/4) · คืนตัวลบ */
  const trig = async (tag: string, table: string, timing: string, when: string, body: string) => {
    const fn = `_qc_k12a30_f${tag}_${STAMP}`, tg = `_qc_k12a30_t${tag}_${STAMP}`;
    await pool.query(`CREATE OR REPLACE FUNCTION "${fn}"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN ${body}; RETURN NEW; END $$`);
    await pool.query(`CREATE TRIGGER "${tg}" ${timing} ON "${table}" FOR EACH ROW WHEN (${when}) EXECUTE FUNCTION "${fn}"()`);
    const drop = [`DROP TRIGGER IF EXISTS "${tg}" ON "${table}"`, `DROP FUNCTION IF EXISTS "${fn}"()`]; dropSql.push(...drop);
    return async () => { for (const s of drop) await pool.query(s).catch(() => undefined); };
  };
  const lit = (s: string) => `'${s.replace(/'/g, "")}'`;
  const advKey = () => 900_000_000 + Math.floor(Math.random() * 99_999_999);
  /** ผู้รอ advisory ที่ยังไม่ได้ (granted=false) ด้วยคีย์ใด ๆ · คืน pid ของผู้รอ */
  const advWaiters = async (n: number, ms = 8000, objid?: number): Promise<number[]> => {
    const t0 = Date.now(); let pids: number[] = [];
    while (Date.now() - t0 < ms) {
      pids = (await q<{ pid: number }>(`SELECT DISTINCT l.pid FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid WHERE l.locktype = 'advisory' AND NOT l.granted AND a.datname = current_database() AND ($1::bigint IS NULL OR l.objid = $1::bigint)`, [objid ?? null])).map((r) => r.pid);
      if (pids.length >= n) break; await sleep(20);
    }
    return pids;
  };
  /** ผู้รอล็อกแถว/ธุรกรรม (wait_event_type Lock) ที่ถูกขวางโดย pid นี้ */
  const blockedBy = async (pid: number, ms = 8000): Promise<number[]> => {
    const t0 = Date.now(); let r: number[] = [];
    while (Date.now() - t0 < ms) { r = (await q<{ pid: number }>(`SELECT pid FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND $1 = ANY(pg_blocking_pids(pid))`, [pid])).map((x) => x.pid); if (r.length) break; await sleep(20); }
    return r;
  };
  const advBlocker = async (key: number) => blocker(`SELECT pg_advisory_xact_lock($1::bigint)`, [key]);
  const openShift = async (unitId: string, systemId: string, status = "OPEN") => insertRow("PosShift", { id: rid("sh"), tenantId: tA, unitId, systemId, deviceId: `qcdev${hex(4)}`, shiftNo: Math.floor(Math.random() * 1e6), status, openedByUserId: U.oa ?? "x", floatSatang: 0, updatedAt: new Date(), ...(status === "OPEN" ? {} : { closedAt: new Date() }) });
  const setK = async (evId: string, key: string, value: unknown) => { const w = asRec(await (SET.mod?.setSettings as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U.oa }, { tenantId: tA }, [{ key, scope: "PRODUCT", scopeId: evId, value }], { ackLegalWarn: true })) ?? {}; ok(w.ok === true, `ตั้ง ${key} ${fmt(w)}`); };

  await st("PC-2", "ตัวตรวจสมดุลอิสระจับตัวกลายพันธุ์ได้ · ตัวตรวจผู้รอ advisory เห็นผู้รอจริง · ตัวกระตุ้นฝั่งข้อสอบทำให้ PosSale INSERT ล้มได้ (markPaid เดิมคืน PENDING + throw)", async () => {
    needSetup(); const ev = await fx(uPf, "PC2", 9); const o = await order(C(uPf), ev.id, [[ev.types[0], 2]]); ok(o.ok === true, "ขาย");
    eq(await balance(ev.id), [], "ก่อน"); await pool.query(`UPDATE "TicketChannelQuota" SET sold = sold + 1 WHERE "sessionId" = $1`, [ev.s]); ok((await balance(ev.id)).length >= 2, "จับไม่ได้"); await pool.query(`UPDATE "TicketChannelQuota" SET sold = sold - 1 WHERE "sessionId" = $1`, [ev.s]);
    const k = advKey(); const b = await advBlocker(k); let w: number[] = [];
    try { const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect(); const p = c.query(`SELECT pg_advisory_xact_lock($1::bigint)`, [k]); w = await advWaiters(1, 5000); await b.release(); await p; await c.end(); } finally { await b.release(); }
    ok(w.length >= 1, "ไม่เห็นผู้รอ advisory");
    const drop = await trig("pc2", "PosSale", "BEFORE INSERT", `NEW."unitId" = ${lit(uPf)}`, `RAISE EXCEPTION 'QC_POS_FAIL'`);
    let r: Rec = {}; try { r = await svc("markPaid", C(uPf), o.orderId); } finally { await drop(); }
    eq([r.ok, /QC_POS_FAIL/.test(String(r.e)), (await ord(o.orderId)).status, await saleOf(o.orderId)], ["THROW", true, "PENDING", null], "POS ล้ม ⇒ PENDING + throw (ทางเดิม)");
  });
  // งบคิวรีของ loadTicketEventVM บนโค้ดก่อน a3-0 (@163b5aec3) — วัดด้วยตัวดักคิวรีแบบ a2v V-9 · V-2 ต้องเท่ากันหลัง a3-0
  const BASE_EVENT_VM_QUERIES = 7; // วัดจริงที่ @163b5aec3 (PC-3)
  const countEventVM = async (unitId: string, eventId: string, sessionId?: string): Promise<{ n: number; vm: Rec }> => {
    const PC = await tryImport("@prisma/client"), PA = await tryImport("@prisma/adapter-pg");
    const cl = new (PC.mod?.PrismaClient as new (o: Rec) => Rec)({ adapter: new (PA.mod?.PrismaPg as new (o: Rec) => unknown)({ connectionString: process.env.DATABASE_URL }), log: [{ emit: "event", level: "query" }] });
    let n = 0; (cl.$on as AnyFn).call(cl, "query", () => { n++; });
    try { n = 0; const vm = await call(A3("loadTicketEventVM"), as(), { unitId, eventId, from: thaiDate(START), to: thaiDate(addMin(START, 6 * 1440)), ...(sessionId ? { sessionId } : {}) }, { now: T0, db: cl }); return { n, vm }; }
    finally { try { await (cl.$disconnect as AnyFn).call(cl); } catch { /* */ } }
  };
  await st("PC-3", "งบคิวรีฐาน loadTicketEventVM (โค้ดปัจจุบัน) วัดได้ > 0 · ค่าที่บันทึกในข้อสอบ = ค่าที่วัดก่อน a3-0", async () => {
    needSetup(); const ev = await fx(uV, "PC3", 9); const r = await countEventVM(uV, ev.id, ev.s); ok(r.vm.ok === true, `VM ${fmt(r.vm).slice(0, 200)}`);
    console.log(`     ℹ️ PC-3 คำสั่งของ loadTicketEventVM = ${r.n} (บันทึก ${BASE_EVENT_VM_QUERIES})`); ok(r.n > 0, "ไม่ได้ดักคิวรี");
    if (!BUILT) eq(r.n, BASE_EVENT_VM_QUERIES, "ค่าฐานที่บันทึก");
  });
  await st("PC-4", "ตัวควบคุมกะ (OC-1) บนทางเดิม: markPaid เดิมบนหน่วยผูก POS บังคับกะ ไม่มีกะ / มีแต่กะ CLOSED ⇒ throw SHIFT_REQUIRED · ออเดอร์คืน PENDING · ไม่มีบิล · มีกะ OPEN ที่หน่วยตั๋ว ⇒ PAID + บิลผูกกะ", async () => {
    needSetup(); const ev = await fx(uSh, "PC4"); const got: unknown[] = [];
    for (const kind of ["none", "closed", "open"]) {
      let sh = ""; if (kind !== "none") sh = await openShift(uSh, posS, kind === "open" ? "OPEN" : "CLOSED");
      const o = await order(C(uSh), ev.id, [[ev.types[0], 1]]); const r = await call(svcFn("markPaid"), C(uSh), o.orderId); const sale = await saleOf(o.orderId);
      got.push([kind, r.ok === "THROW" ? (/กะ/.test(String(r.e)) ? "SHIFT" : String(r.e).slice(0, 40)) : "OK", (await ord(o.orderId)).status, sale ? sale.shiftId === sh : null]);
      if (kind === "open") await pool.query(`UPDATE "PosShift" SET status = 'CLOSED', "closedAt" = now() WHERE id = $1`, [sh]);
    }
    eq(got, [["none", "SHIFT", "PENDING", null], ["closed", "SHIFT", "PENDING", null], ["open", "OK", "PAID", true]], "กะ");
  });
  await st("PC-5", "ตัวควบคุมการฉีด PAYMENT_UNCERTAIN (OC-3) บนทางเดิม: บิลล้ม + กันการคืน PENDING ⇒ markPaid เดิม throw · ออเดอร์ค้าง PAID ไม่มีบิล", async () => {
    needSetup(); const ev = await fx(uU, "PC5"); const o = await order(C(uU), ev.id, [[ev.types[0], 1]]);
    const d1 = await trig("pc5a", "PosSale", "BEFORE INSERT", `NEW."unitId" = ${lit(uU)}`, `RAISE EXCEPTION 'QC_POS_FAIL'`);
    const d2 = await trig("pc5b", "TicketOrder", "BEFORE UPDATE", `NEW."unitId" = ${lit(uU)} AND OLD.status::text = 'PAID' AND NEW.status::text = 'PENDING'`, `RAISE EXCEPTION 'QC_NO_REVERT'`);
    let r: Rec = {}; try { r = await call(svcFn("markPaid"), C(uU), o.orderId); } finally { await d1(); await d2(); }
    eq([r.ok, (await ord(o.orderId)).status, await saleOf(o.orderId)], ["THROW", "PAID", null], "PAID ไม่มีบิล");
  });
  await st("PC-6", "ตัวควบคุมจังหวะ X-1 บนทางเดิม: cancelOrder ค้างที่ advisory หลังล็อกแถวออเดอร์ (ผู้รอจริง) · markPaid claim รอแถวนั้น (pg_blocking_pids) · ปล่อย ⇒ ยกเลิกชนะ · markPaid ไม่ claim (ไม่มี outbox) · ไม่มี 40P01", async () => {
    needSetup(); const ev = await fx(uA, "PC6"); const o = await order(ctxA, ev.id, [[ev.types[0], 1]]); const K = advKey(); const b = await advBlocker(K);
    const drop = await trig("pc6", "TicketOrder", "BEFORE UPDATE", `NEW.id = ${lit(String(o.orderId))} AND NEW.status::text = 'CANCELLED'`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`);
    let cw: number[] = [], bw: number[] = []; let rs: Rec[] = [];
    try { const pc = call(svcFn("cancelOrder"), ctxA, o.orderId); cw = await advWaiters(1, 8000, K); const pm = call(svcFn("markPaid"), ctxA, o.orderId); bw = cw.length ? await blockedBy(cw[0]) : [];
      await b.release(); rs = await withTimer(Promise.all([pc, pm]), 30_000, "PC-6"); } finally { await b.release(); await drop(); }
    ok(cw.length >= 1 && bw.length >= 1, `ผู้รอ ${fmt([cw, bw])}`); ok(!rs.some((r) => isDeadlock(r)), "40P01");
    eq([rs.map((r) => r.ok), (await ord(o.orderId)).status, await outboxN(o.orderId)], [["VOID", "VOID"], "CANCELLED", 0], "ยกเลิกชนะ");
  });
  await st("PC-7", "ตัวควบคุมจังหวะ X-2 บนทางเดิม: markPaid claim แล้วบิลค้าง INSERT (ผู้รอจริง) · cancelOrder จบระหว่างนั้น · ปล่อย ⇒ MA7 void บิล · ออเดอร์ CANCELLED บิล VOIDED", async () => {
    needSetup(); const ev = await fx(uX, "PC7"); const o = await order(C(uX), ev.id, [[ev.types[0], 1]]); const K = advKey(); const b = await advBlocker(K);
    const drop = await trig("pc7", "PosSale", "BEFORE INSERT", `NEW."unitId" = ${lit(uX)}`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`);
    let w: number[] = []; let mid = ""; let rm: Rec = {};
    try { const pm = call(svcFn("markPaid"), C(uX), o.orderId); w = await advWaiters(1, 15000, K); mid = (await ord(o.orderId)).status;
      await withTimer(call(svcFn("cancelOrder"), C(uX), o.orderId), 30_000, "cancel ระหว่างบิลค้าง"); await b.release(); rm = await withTimer(pm, 30_000, "PC-7"); } finally { await b.release(); await drop(); }
    eq([w.length >= 1, mid, rm.ok, (await ord(o.orderId)).status, (await saleOf(o.orderId))?.status], [true, "PAID", "VOID", "CANCELLED", "VOIDED"], "MA7");
  });
  groupLine("PC");

  // ═══════════════ G. ตัวห่อเส้นเดิม: สิทธิ์ · ด่าน · ทั้งหมดหรือไม่ทำ · audit · ด่านอีเวนต์ปิด ═══════════════
  console.log("\n── G: ตัวห่อ As (สิทธิ์ · NOT_FOUND · createEventAs อะตอม · ปิดประเภท · ด่านอีเวนต์ปิด · USE_SELL_AT_COUNTER · CUTOFF) ──");
  /** ฟิกซ์เจอร์ต่อคำสั่ง: อีเวนต์ PUBLISHED 1 ประเภท + ออเดอร์ PENDING + ออเดอร์ PAID (ตั๋วสำหรับเช็กอิน) */
  const gfx = async (unitId: string, name: string) => {
    const ev = await fx(unitId, name, 20); const p = await order(C(unitId), ev.id, [[ev.types[0], 1]]); const d = await order(C(unitId), ev.id, [[ev.types[0], 1]], { markPaid: true });
    ok(p.ok === true && d.ok === true, `ฟิกซ์เจอร์ ${fmt([p, d])}`);
    const code = (await q<{ code: string }>(`SELECT code FROM "TicketAdmission" WHERE "orderId" = $1 LIMIT 1`, [d.orderId]))[0].code;
    return { ev, pending: String(p.orderId), paid: String(d.orderId), code };
  };
  type Cmd = [name: string, action: string, input: (f: Awaited<ReturnType<typeof gfx>>, unitId: string) => Rec, right: string, wrong: string];
  const CMDS: Cmd[] = [
    ["createEventAs", "ticket.event.create", (_f, unitId) => ({ unitId, name: "G ใหม่", saleMode: "SESSION", startAt: addMin(START, 1440).toISOString(), endAt: addMin(START, 1560).toISOString() }), "evc", "tc"],
    ["updateEventAs", "ticket.event.create", (f, unitId) => ({ unitId, eventId: f.ev.id, name: "G แก้ชื่อ" }), "evc", "evs"],
    ["setEventStatusAs", "ticket.event.setStatus", (f, unitId) => ({ unitId, eventId: f.ev.id, status: "ENDED" }), "evs", "evc"],
    ["archiveEventAs", "ticket.event.archive", (f, unitId) => ({ unitId, eventId: f.ev.id }), "eva", "evs"],
    ["addTicketTypeAs", "ticket.type.create", (f, unitId) => ({ unitId, eventId: f.ev.id, name: "G ประเภทใหม่", priceSatang: 5000, quota: 7 }), "tc", "td"],
    ["updateTicketTypeAs", "ticket.type.delete", (f, unitId) => ({ unitId, ticketTypeId: f.ev.types[0], active: false }), "td", "tc"],
    ["sellAtCounterAs", "ticket.order.create", (f, unitId) => ({ unitId, eventId: f.ev.id, requestId: randomUUID(), buyerName: BUYER, lines: [{ ticketTypeId: f.ev.types[0], qty: 1 }], paid: false }), "oc", "mp"],
    ["markPaidAs", "ticket.order.markPaid", (f, unitId) => ({ unitId, orderId: f.pending }), "mp", "oc"],
    ["cancelOrderAs", "ticket.order.cancel", (f, unitId) => ({ unitId, orderId: f.pending }), "cn", "mp"],
    ["checkInAs", "ticket.checkin.scan", (f, unitId) => ({ unitId, code: f.code }), "ci", "cn"],
  ];
  await st("G-1", "สิทธิ์ทุกตัวห่อ 10 ตัว: STAFF ไม่มีคีย์ และ STAFF ที่มีคีย์อื่น ⇒ FORBIDDEN {action} ตรงคีย์ · ไม่เขียนอะไรในร้าน · ไม่ audit · ผู้มีคีย์ของตัวเองเท่านั้น ⇒ สำเร็จ", async () => {
    needSetup(); needA3(); const f = await gfx(uA, "G1"); const before = await snapT(); const bad: string[] = [];
    for (const [n, action, inp, , wrong] of CMDS) for (const u of ["none", wrong]) {
      const r = await a3(n, as(u), inp(f, uA)); if (!(r.ok === false && r.code === "FORBIDDEN" && asRec(r.details)?.action === action)) bad.push(`${n}/${u}: ${fmt(r).slice(0, 100)}`);
    }
    eq(bad, [], "FORBIDDEN"); eq(await snapT(), before, "ไม่เขียน/ไม่ audit");
    for (const [n, , inp, right] of CMDS) { const g = await gfx(uA, `G1${n}`); const r = await a3(n, as(right), inp(g, uA)); if (r.ok !== true) bad.push(`${n}/${right}: ${fmt(r).slice(0, 120)}`); }
    eq(bad, [], "ผู้มีสิทธิ์ของตัวเอง");
  });
  await st("G-2", "NOT_FOUND ทุกตัวห่อ: ผู้ใช้ร้าน B บนหน่วยร้าน A · หน่วยไม่ใช่ TICKET · STAFF ไม่มี unitAccess · อ็อบเจกต์ (อีเวนต์/ออเดอร์/ประเภท/ตั๋ว) ของหน่วยอื่นที่ส่ง unitId หน่วยตัวเอง ⇒ NOT_FOUND ไม่เขียน", async () => {
    needSetup(); needA3(); const f = await gfx(uO, "G2o"); const before = await snapT(); const bad: string[] = [];
    for (const [w, ctx, unitId] of [["ร้านอื่น", as("ob", tB), uA], ["ไม่ใช่ TICKET", as("oa"), uBk], ["ไม่มี unitAccess", as("other"), uA], ["อ็อบเจกต์หน่วยอื่น", as("oa"), uA]] as const)
      for (const [n, , inp] of CMDS) {
        if (w === "อ็อบเจกต์หน่วยอื่น" && n === "createEventAs") continue; // ไม่มีอ็อบเจกต์อ้างอิง
        const r = await a3(n, ctx, inp(f, unitId)); if (!(r.ok === false && r.code === "NOT_FOUND")) bad.push(`${w}/${n}: ${fmt(r).slice(0, 100)}`);
      }
    eq(bad, [], "NOT_FOUND"); eq(await snapT(), before, "ไม่เขียน");
  });
  await st("G-3", "createEventAs ทั้งหมดหรือไม่ทำ: 3 ประเภท สำเร็จ ⇒ {eventId, typeIds×3} · อีเวนต์ + รอบเริ่มต้น 1 + แถว (type,\"*\") quota ตรง + audit ticket.event.create USER 1 แถว · ประเภทแถวที่ 2 ล้มกลางธุรกรรม (ตัวกระตุ้น) ⇒ ไม่มีอีเวนต์/รอบ/ประเภท/audit ค้าง · ผิดรูป ⇒ VALIDATION · OPEN_DATED (สวิตช์ปิด · ORACLE-EDIT a3) ⇒ FORBIDDEN OPEN_DATED_NOT_ENABLED · มี types แต่ไม่มี ticket.type.create ⇒ FORBIDDEN", async () => {
    needSetup(); needA3(); const t0 = new Date(); const nm = `G3-${hex(3)}`;
    const types = [{ name: "ผู้ใหญ่", priceSatang: 30000, quota: 40 }, { name: "เด็ก", priceSatang: 15000, quota: 20, sortOrder: 2 }, { name: "ผู้สูงอายุ", priceSatang: 10000, quota: 5 }];
    const base = { unitId: uA, name: nm, venue: "ลาน", saleMode: "SESSION", startAt: addMin(START, 2 * 1440).toISOString(), endAt: addMin(START, 2 * 1440 + 120).toISOString() };
    const r = await a3("createEventAs", as("evct"), { ...base, types }); ok(r.ok === true && typeof r.eventId === "string" && Array.isArray(r.typeIds) && (r.typeIds as unknown[]).length === 3, fmt(r));
    const evId = String(r.eventId); const ss = await q<{ id: string; startsAt: Date; status: string }>(`SELECT id, "startsAt", status FROM "TicketSession" WHERE "eventId" = $1`, [evId]);
    const ty = await q<{ id: string; name: string; quota: number; priceSatang: number }>(`SELECT id, name, quota, "priceSatang" FROM "TicketType" WHERE "eventId" = $1`, [evId]);
    eq([ss.length, ss[0]?.startsAt.toISOString(), ty.map((t) => [t.name, t.quota, t.priceSatang]).sort()], [1, base.startAt, types.map((t) => [t.name, t.quota, t.priceSatang]).sort()], "อีเวนต์/รอบ/ประเภท");
    eq((await q<{ t: string; quota: number }>(`SELECT "ticketTypeId" t, quota FROM "TicketChannelQuota" WHERE "sessionId" = $1 AND channel = '*'`, [ss[0]?.id])).map((x) => [x.t, x.quota]).sort(), ty.map((t) => [t.id, t.quota]).sort(), "แถว (type,*)");
    eq((await audits("ticket.event.create", t0)).map((a) => [a.actorType, a.actorId, a.targetId]), [["USER", U.evct, evId]], "audit");
    eq(await balance(evId), [], "สมดุล");
    // ล้มที่ประเภทที่ 2 (หลัง INSERT อีเวนต์ + รอบ + ประเภทแรก)
    const nm2 = `G3x-${hex(3)}`; const before = await snapT();
    const drop = await trig("g3", "TicketType", "BEFORE INSERT", `NEW.name = 'QC_FAIL_TYPE_G3'`, `RAISE EXCEPTION 'QC_TYPE_FAIL'`);
    let r2: Rec = {}; try { r2 = await a3("createEventAs", as("evct"), { ...base, name: nm2, types: [types[0], { name: "QC_FAIL_TYPE_G3", priceSatang: 100, quota: 1 }, types[2]] }); } finally { await drop(); }
    ok(r2.ok !== true, `ต้องไม่สำเร็จ ${fmt(r2)}`); eq([(await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketEvent" WHERE "tenantId" = $1 AND name = $2`, [tA, nm2]))[0].n, await snapT() === before], [0, true], "ไม่มีอะไรค้าง");
    const b2 = await snapT();
    // ORACLE-EDIT (ผู้เขียนข้อสอบ 19 ธ.ค. 2569 · K1.2 a3 SN-2 · มติผู้คุม OC-1..13): เดิมตรึง VALIDATION MODE_OPEN_DATED "จน a3-1" (ใบ §8.2.1) — a3-1 ลงแล้ว
    //   หน่วย uA ไม่ได้เปิดสวิตช์ ticket.sell.openDatedEnabled (ค่าเริ่ม false) ⇒ FORBIDDEN reason OPEN_DATED_NOT_ENABLED · ปฏิเสธไม่เขียน (snapT ท้ายข้อ) · เส้นสวิตช์เปิดอยู่ใน qc-trips-k1.2a3 O-3
    { const od = await a3("createEventAs", as("evct"), { ...base, saleMode: "OPEN_DATED" }); ok(od.ok === false && od.code === "FORBIDDEN" && (od.reason ?? asRec(od.details)?.reason) === "OPEN_DATED_NOT_ENABLED", `OPEN_DATED (สวิตช์ปิด): ต้อง FORBIDDEN OPEN_DATED_NOT_ENABLED ได้ ${fmt(od)}`); }
    codeR(await a3("createEventAs", as("evct"), { ...base, types: [{ name: "x", priceSatang: -1, quota: 1 }] }), "VALIDATION", "ราคาติดลบ");
    codeR(await a3("createEventAs", as("evct"), { ...base, foo: 1 }), "VALIDATION", "คีย์เกิน");
    const fb = await a3("createEventAs", as("evc"), { ...base, types }); ok(fb.ok === false && fb.code === "FORBIDDEN" && asRec(fb.details)?.action === "ticket.type.create", `ไม่มี type.create ${fmt(fb)}`);
    eq(await snapT(), b2, "ปฏิเสธไม่เขียน"); ok((await a3("createEventAs", as("evc"), { ...base, name: `${nm}-nt` })).ok === true, "evc ไม่มี types ได้");
  });
  await st("G-4", "audit ในธุรกรรมเดียว (ตัวกระตุ้นเลื่อนตรวจทำให้ commit ล้ม): createEventAs / archiveEventAs / addTicketTypeAs ⇒ ไม่มีแถว audit ค้าง และไม่มีการเปลี่ยนแปลง", async () => {
    needSetup(); needA3(); const f = await gfx(uA, "G4"); const before = await snapT(); const out: string[] = [];
    const deferred = async (tag: string, table: string, ev: string, when: string, run: () => Promise<Rec>) => {
      const fn = `_qc_k12a30_d${tag}_${STAMP}`, tg = `_qc_k12a30_dt${tag}_${STAMP}`;
      await pool.query(`CREATE OR REPLACE FUNCTION "${fn}"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'QC_COMMIT_FAIL'; END $$`);
      await pool.query(`CREATE CONSTRAINT TRIGGER "${tg}" AFTER ${ev} ON "${table}" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (${when}) EXECUTE FUNCTION "${fn}"()`);
      dropSql.push(`DROP TRIGGER IF EXISTS "${tg}" ON "${table}"`, `DROP FUNCTION IF EXISTS "${fn}"()`);
      let r: Rec = {}; try { r = await run(); } finally { await pool.query(`DROP TRIGGER IF EXISTS "${tg}" ON "${table}"`).catch(() => undefined); await pool.query(`DROP FUNCTION IF EXISTS "${fn}"()`).catch(() => undefined); }
      if (r.ok === true) out.push(`${tag}: สำเร็จทั้งที่ commit ล้ม`);
    };
    await deferred("ce", "TicketEvent", "INSERT", `NEW.name = 'QC_G4_EVENT'`, () => a3("createEventAs", as(), { unitId: uA, name: "QC_G4_EVENT", saleMode: "SESSION", startAt: addMin(START, 3 * 1440).toISOString() }));
    await deferred("ar", "TicketEvent", "UPDATE", `NEW.id = ${lit(f.ev.id)}`, () => a3("archiveEventAs", as(), { unitId: uA, eventId: f.ev.id }));
    await deferred("at", "TicketType", "INSERT", `NEW.name = 'QC_G4_TYPE'`, () => a3("addTicketTypeAs", as(), { unitId: uA, eventId: f.ev.id, name: "QC_G4_TYPE", priceSatang: 100, quota: 3 }));
    eq(out, [], "ผล"); eq(await snapT(), before, "ไม่มี audit/แถวค้าง");
  });
  await st("G-5", "MINOR-2 updateTicketTypeAs: active:false ต้อง ticket.type.delete (type.create ⇒ FORBIDDEN {action:\"ticket.type.delete\"}) · active:true ต้อง ticket.type.create (type.delete ⇒ FORBIDDEN) · ช่องข้อมูล (ชื่อ) ต้อง type.create · สำเร็จ ⇒ active ตามสั่ง", async () => {
    needSetup(); needA3(); const ev = await fx(uA, "G5"); const t = ev.types[0]; const act = async () => (await q<{ a: boolean }>(`SELECT active a FROM "TicketType" WHERE id = $1`, [t]))[0].a; const got: unknown[] = [];
    const r1 = await a3("updateTicketTypeAs", as("tc"), { unitId: uA, ticketTypeId: t, active: false }); got.push([r1.code, asRec(r1.details)?.action, await act()]);
    const r2 = await a3("updateTicketTypeAs", as("td"), { unitId: uA, ticketTypeId: t, active: false }); got.push([r2.ok, await act()]);
    const r3 = await a3("updateTicketTypeAs", as("td"), { unitId: uA, ticketTypeId: t, active: true }); got.push([r3.code, asRec(r3.details)?.action, await act()]);
    const r4 = await a3("updateTicketTypeAs", as("td"), { unitId: uA, ticketTypeId: t, name: "ชื่อใหม่" }); got.push([r4.code, asRec(r4.details)?.action]);
    const r5 = await a3("updateTicketTypeAs", as("tc"), { unitId: uA, ticketTypeId: t, active: true }); got.push([r5.ok, await act()]);
    eq(got, [["FORBIDDEN", "ticket.type.delete", true], [true, false], ["FORBIDDEN", "ticket.type.create", false], ["FORBIDDEN", "ticket.type.create"], [true, true]], "สิทธิ์ตามช่อง");
  });
  await st("G-6", "setEventStatusAs ⇒ audit ซิงก์รอบเป็น USER (MINOR-11): ENDED ⇒ ticket.session.status actorType USER actorId ผู้กระทำ after {status:CLOSED, via:event} · สถานะอีเวนต์เปลี่ยน · ผลเท่ากับ setEventStatus แกน", async () => {
    needSetup(); needA3(); const ev = await fx(uA, "G6"); const t0 = new Date();
    const r = await a3("setEventStatusAs", as("evs"), { unitId: uA, eventId: ev.id, status: "ENDED" }); ok(r.ok === true, fmt(r));
    eq((await audits("ticket.session.status", t0)).map((a) => [a.actorType, a.actorId, a.targetId, asRec(a.after)?.status, asRec(a.after)?.via]), [["USER", U.evs, ev.s, "CLOSED", "event"]], "audit ซิงก์");
    eq([(await q<{ s: string }>(`SELECT status::text s FROM "TicketEvent" WHERE id = $1`, [ev.id]))[0].s, (await sess(ev.s)).status], ["ENDED", "CLOSED"], "สถานะ");
    const e2 = await fx(uA, "G6b"); await svcFn("setEventStatus")(ctxA, e2.id, "ENDED", U.evs);
    eq([(await q<{ s: string }>(`SELECT status::text s FROM "TicketEvent" WHERE id = $1`, [e2.id]))[0].s, (await sess(e2.s)).status], ["ENDED", "CLOSED"], "เท่ากับแกน");
  });
  await st("G-7", "ด่านอีเวนต์ปิดของคำสั่งรอบ: อีเวนต์ ENDED / CANCELLED / เก็บถาวร ⇒ updateSession · setSessionCapacity · setTypeQuota · setChannelQuotaAs = EVENT_CLOSED ไม่เขียน ไม่ audit · setSessionStatus ไป CLOSED/CANCELLED ยังได้ · ตัวควบคุม PUBLISHED ⇒ สำเร็จทั้ง 4", async () => {
    needSetup(); needA3(); const bad: string[] = [];
    const cmds = (ev: Ev): [string, Rec][] => [["updateSession", { unitId: uA, sessionId: ev.s, cutoffAt: addMin(START, -60).toISOString() }], ["setSessionCapacity", { unitId: uA, sessionId: ev.s, capacity: 50 }],
      ["setTypeQuota", { unitId: uA, ticketTypeId: ev.types[0], sessionIds: [ev.s], quota: 15 }], ["setChannelQuotaAs", { unitId: uA, sessionId: ev.s, ticketTypeId: null, channel: "WEB", quota: 5 }]];
    for (const kind of ["ENDED", "CANCELLED", "ARCHIVED"]) {
      const ev = await fx(uA, `G7${kind}`);
      if (kind === "ARCHIVED") await pool.query(`UPDATE "TicketEvent" SET "archivedAt" = now() WHERE id = $1`, [ev.id]); else await pool.query(`UPDATE "TicketEvent" SET status = $2::"TicketEventStatus" WHERE id = $1`, [ev.id, kind]);
      const before = await snapT();
      for (const [n, inp] of cmds(ev)) { const r = await a3(n, as(), inp); if (!(r.ok === false && r.code === "EVENT_CLOSED")) bad.push(`${kind}/${n}: ${fmt(r).slice(0, 100)}`); }
      if (await snapT() !== before) bad.push(`${kind}: เขียน`);
      const sx = await a3("setSessionStatus", as(), { unitId: uA, sessionId: ev.s, status: kind === "CANCELLED" ? "CANCELLED" : "CLOSED" }); if (sx.ok !== true && !(kind === "CANCELLED" && (await sess(ev.s)).status === "CANCELLED")) bad.push(`${kind}/setSessionStatus: ${fmt(sx).slice(0, 100)}`);
    }
    const ctl = await fx(uA, "G7ctl"); for (const [n, inp] of cmds(ctl)) { const r = await a3(n, as(), inp); if (r.ok !== true) bad.push(`PUBLISHED/${n}: ${fmt(r).slice(0, 100)}`); }
    eq(bad, [], "ด่านอีเวนต์ปิด");
  });
  await st("G-8", "createOrderAs{markPaid:true} ⇒ VALIDATION reason USE_SELL_AT_COUNTER ไม่เขียน (ผู้มีสิทธิ์ครบ และ OWNER) · ไม่มีสิทธิ์รับเงิน ⇒ ปฏิเสธ (FORBIDDEN หรือ USE_SELL_AT_COUNTER) ไม่เขียน · markPaid:false ยังสำเร็จ", async () => {
    needSetup(); needA3(); const ev = await fx(uA, "G8"); const inp = (x: Rec = {}) => ({ unitId: uA, eventId: ev.id, buyerName: BUYER, lines: [{ ticketTypeId: ev.types[0], qty: 1 }], ...x }); const before = await snapT();
    for (const u of ["op", "oa"]) vr(await a3("createOrderAs", as(u), inp({ markPaid: true })), "USE_SELL_AT_COUNTER", u);
    const r = await a3("createOrderAs", as("oc"), inp({ markPaid: true })); ok(r.ok === false && (r.code === "FORBIDDEN" || reasonOf(r) === "USE_SELL_AT_COUNTER"), `oc ${fmt(r)}`);
    eq(await snapT(), before, "ไม่เขียน"); ok((await a3("createOrderAs", as("oc"), inp())).ok === true, "markPaid ไม่ส่ง");
  });
  await st("G-9", "CUTOFF (QA3-4): รอบ cutoffAt ผ่านแล้ว · K2 60 นาทีกับรอบที่เริ่มใน 30 นาที ⇒ createOrderAs และ sellAtCounterAs = CUTOFF_PASSED ไม่เขียน (ไม่มีออเดอร์/บิล/outbox/audit) · createOrder เดิมยังขายได้ · ก่อน cutoff ⇒ ขายได้", async () => {
    needSetup(); needA3(); const bad: string[] = [];
    const e1 = await fx(uPos, "G9a"); await pool.query(`UPDATE "TicketSession" SET "cutoffAt" = now() - interval '1 minute' WHERE id = $1`, [e1.s]);
    const soon = new Date(Math.ceil((Date.now() + 30 * 60_000) / 60_000) * 60_000); const e2 = await mkEvent(C(uPos), "G9b", [{ name: "G9b", quota: 20 }], true, soon); await setK(e2.id, "ticket.sell.cutoffMinutes", 60);
    for (const ev of [e1, e2]) {
      const before = await snapT();
      const r1 = await a3("createOrderAs", as("op"), { unitId: uPos, eventId: ev.id, buyerName: BUYER, lines: [{ ticketTypeId: ev.types[0], qty: 1 }] });
      const r2 = await sell("op", sellIn(uPos, ev, 1));
      if (r1.code !== "CUTOFF_PASSED" || r2.code !== "CUTOFF_PASSED") bad.push(`${ev.id.slice(-5)}: ${fmt([r1, r2]).slice(0, 200)}`);
      if (await snapT() !== before) bad.push("เขียน");
      if ((await order(C(uPos), ev.id, [[ev.types[0], 1]])).ok !== true) bad.push("createOrder เดิมต้องขายได้");
    }
    const e3 = await fx(uPos, "G9c"); await pool.query(`UPDATE "TicketSession" SET "cutoffAt" = now() + interval '1 day' WHERE id = $1`, [e3.s]);
    if ((await sell("op", sellIn(uPos, e3, 1))).ok !== true) bad.push("ก่อน cutoff ต้องขายได้");
    eq(bad, [], "CUTOFF");
  });
  await st("G-10", "ตัวห่อสำเร็จ = แกน: updateEventAs (ชื่อ/เวลา = updateEvent · audit ticket.event.update · SESSION_HAS_ORDERS / SESSION_DUPLICATE / NOT_FOUND เป็นรหัส) · archiveEventAs (archivedAt + audit ticket.event.archive) · addTicketTypeAs (= addTicketType: ประเภท + แถว (type,\"*\") ทุกรอบ + audit ticket.type.create) · checkInAs (รูปผล = checkIn ทุกไบต์ ยกเว้นข้อมูลตั๋ว · ล้มมี admission D10 · ORACLE-EDIT a3) · cancelOrderAs {wasPaid:false, saleVoided:false}", async () => {
    needSetup(); needA3(); const t0 = new Date();
    const e1 = await fx(uA, "G10a"); const r1 = await a3("updateEventAs", as("evc"), { unitId: uA, eventId: e1.id, name: "G10 ใหม่", startAt: addMin(START, 45).toISOString(), endAt: addMin(START, 165).toISOString() }); ok(r1.ok === true, fmt(r1));
    eq([(await q<{ n: string; s: Date }>(`SELECT name n, "startAt" s FROM "TicketEvent" WHERE id = $1`, [e1.id]))[0].n, (await sess(e1.s)).startsAt.toISOString()], ["G10 ใหม่", addMin(START, 45).toISOString()], "updateEventAs ซิงก์");
    eq((await audits("ticket.event.update", t0)).map((a) => [a.actorType, a.actorId, a.targetId]), [["USER", U.evc, e1.id]], "audit update");
    ok((await order(ctxA, e1.id, [[e1.types[0], 1]])).ok === true, "ขาย"); codeR(await a3("updateEventAs", as("evc"), { unitId: uA, eventId: e1.id, startAt: addMin(START, 90).toISOString() }), "SESSION_HAS_ORDERS", "มียอด");
    const e2 = await fx(uA, "G10b"); await pool.query(`INSERT INTO "TicketSession" (id, "tenantId", "unitId", "eventId", "startsAt", "localDate", status, sold, held, reserved, version, "updatedAt") VALUES ($1, $2, $3, $4, $5, $6, 'CANCELLED', 0, 0, 0, 0, now())`, [rid("s"), tA, uA, e2.id, addMin(START, 300), thaiDate(addMin(START, 300))]);
    codeR(await a3("updateEventAs", as("evc"), { unitId: uA, eventId: e2.id, startAt: addMin(START, 300).toISOString() }), "SESSION_DUPLICATE", "ชนรอบยกเลิก");
    codeR(await a3("updateEventAs", as("evc"), { unitId: uA, eventId: "ไม่มีจริง", name: "x" }), "NOT_FOUND", "ไม่มีอีเวนต์");
    const t1 = new Date(); ok((await a3("archiveEventAs", as("eva"), { unitId: uA, eventId: e2.id })).ok === true, "archive");
    eq([(await q<{ a: boolean }>(`SELECT "archivedAt" IS NOT NULL a FROM "TicketEvent" WHERE id = $1`, [e2.id]))[0].a, (await audits("ticket.event.archive", t1)).map((a) => [a.actorType, a.actorId, a.targetId])], [true, [["USER", U.eva, e2.id]]], "archive + audit");
    // addTicketTypeAs = addTicketType (อีเวนต์ 2 รอบ)
    const shape = async (ev: Ev, tid: string) => { const t = (await q<Rec>(`SELECT name, "priceSatang", quota, sold, active FROM "TicketType" WHERE id = $1`, [tid]))[0]; const rows = (await q<{ quota: number; sold: number }>(`SELECT q.quota, q.sold FROM "TicketChannelQuota" q JOIN "TicketSession" s ON s.id = q."sessionId" WHERE q."ticketTypeId" = $1 AND q.channel = '*' ORDER BY s."startsAt"`, [tid])).map((r) => [r.quota, r.sold]); return { t, rows, bal: await balance(ev.id) }; };
    const x1 = await fx(uA, "G10c"), x2 = await fx(uA, "G10d");
    for (const x of [x1, x2]) await pool.query(`INSERT INTO "TicketSession" (id, "tenantId", "unitId", "eventId", "startsAt", "localDate", status, sold, held, reserved, version, "updatedAt") VALUES ($1, $2, $3, $4, $5, $6, 'OPEN', 0, 0, 0, 0, now())`, [rid("s"), tA, uA, x.id, addMin(START, 1440), thaiDate(addMin(START, 1440))]);
    const t2 = new Date(); const ra = await a3("addTicketTypeAs", as("tc"), { unitId: uA, eventId: x1.id, name: "เพิ่ม", priceSatang: 4200, quota: 6 }); ok(ra.ok === true, fmt(ra));
    const newId = (await q<{ id: string }>(`SELECT id FROM "TicketType" WHERE "eventId" = $1 AND name = 'เพิ่ม'`, [x1.id]))[0]?.id; const rb = asRec(await svcFn("addTicketType")(C(uA), x2.id, { name: "เพิ่ม", priceSatang: 4200, quota: 6 })) ?? {};
    eq(await shape(x1, newId), await shape(x2, String(rb.id)), "= addTicketType"); eq((await audits("ticket.type.create", t2)).map((a) => [a.actorType, a.actorId]), [["USER", U.tc]], "audit type.create");
    // checkInAs = checkIn
    const g = await gfx(uA, "G10e"); const d2 = await order(ctxA, g.ev.id, [[g.ev.types[0], 1]], { markPaid: true }); const code2 = (await q<{ code: string }>(`SELECT code FROM "TicketAdmission" WHERE "orderId" = $1`, [d2.orderId]))[0].code;
    const ca = await a3("checkInAs", as("ci"), { unitId: uA, code: g.code }); const cb = await svc("checkIn", ctxA, code2);
    eq([Object.keys(ca), ca.ok], [Object.keys(cb), true], "รูปผลเช็กอิน"); const again = await a3("checkInAs", as("ci"), { unitId: uA, code: g.code }); const againB = await svc("checkIn", ctxA, code2); // ORACLE-EDIT (ผู้เขียนข้อสอบ 19 ธ.ค. 2569 · K1.2 a3-2 D10 · ใบ §8.2.5 · a3 SN-9): ผลล้มของ checkInAs ที่มีตั๋ว = คีย์ของ checkIn + admission {validFrom validTo entries maxEntries firstCheckedInAt}
    //   (เดิมตรึงคีย์ = checkIn ทุกตัว "จน a3-2") · รหัส/ข้อความ = checkIn ทุกไบต์
    eq([again.ok, again.code, /^ตั๋วนี้เช็คอินไปแล้ว/.test(String(again.reason)), Object.keys(again)], [againB.ok, againB.code, /^ตั๋วนี้เช็คอินไปแล้ว/.test(String(againB.reason)), [...Object.keys(againB), "admission"]], "เช็กอินซ้ำ");
    eq(Object.keys(asRec(again.admission) ?? {}).sort(), ["entries", "firstCheckedInAt", "maxEntries", "validFrom", "validTo"], "เช็กอินซ้ำ admission (D10)");
    const cx = await a3("cancelOrderAs", as("cn"), { unitId: uA, orderId: g.pending }); eq([cx.ok, cx.wasPaid, cx.saleVoided, (await ord(g.pending)).status], [true, false, false, "CANCELLED"], "cancelOrderAs");
    eq(await balance(g.ev.id), [], "สมดุล");
  });
  groupLine("G");

  // ═══════════════ P. ทางเงิน sellAtCounterAs / markPaidAs ═══════════════
  console.log("\n── P: ทางเงิน (ไม่ผูก POS · ผูก POS · กะ · POS ล้ม · ค้างจ่าย · PAYMENT_UNCERTAIN · ปฏิเสธก่อนแตะเงิน · สิทธิ์) ──");
  const PAID_KEYS = ["admissionCount", "ok", "orderId", "orderNo", "outcome", "paid", "totalSatang"];
  await st("P-1", "ไม่ผูก POS: paid:true ⇒ {ok, paid:true, outcome:\"PAID\"} · ออเดอร์ PAID · outbox ticket.order.paid 1 แถว · ไม่มีบิล · audit ticket.order.create {requestId, orderId, paidRequested:true} 1 แถว USER · สมดุล I-1/I-1c/สำเนา", async () => {
    needSetup(); needA3(); const ev = await fx(uA, "P1", 20, 12_000); const inp = sellIn(uA, ev, 2); const r = await sell("op", inp);
    ok(r.ok === true && r.paid === true && r.outcome === "PAID", fmt(r)); ok(PAID_KEYS.every((k) => k in r), `คีย์ ${fmt(Object.keys(r))}`); eq([r.admissionCount, r.totalSatang], [2, 24_000], "ตัวเลข");
    const o = await ord(r.orderId); eq([o.status, o.paid, o.orderNo, await outboxN(r.orderId), await saleOf(r.orderId)], ["PAID", true, r.orderNo, 1, null], "ออเดอร์/outbox/บิล");
    eq((await auditBy("ticket.order.create", String(inp.requestId))).map((a) => [a.actorType, a.actorId, asRec(a.after)?.orderId, asRec(a.after)?.paidRequested]), [["USER", U.op, r.orderId, true]], "audit create");
    eq([await balance(ev.id), (await sess(ev.s)).sold], [[], 2], "สมดุล");
  });
  await st("P-2", "ผูก POS ไม่บังคับกะ: ⇒ PAID · บิล ticket-sale-<id> PAID ยอด = totalSatang · ชำระ CASH เต็มยอด 1 แถว · sourceModule TICKET · outbox 1 · saleStatus \"PAID\" · ผูก POS บังคับกะ + มีกะ OPEN ที่หน่วยตั๋ว ⇒ PAID + บิลผูกกะนั้น", async () => {
    needSetup(); needA3(); const ev = await fx(uPos, "P2", 20, 15_000); const r = await sell("op", sellIn(uPos, ev, 3)); ok(r.ok === true && r.outcome === "PAID" && r.saleStatus === "PAID", fmt(r));
    const s = await saleOf(r.orderId); ok(s, "ไม่มีบิล"); eq([s?.status, s?.total, s?.source, s?.sourceId, await payOf(String(s?.id)), await outboxN(r.orderId), (await ord(r.orderId)).status], ["PAID", 45_000, "TICKET", r.orderId, [["CASH", 45_000]], 1, "PAID"], "บิล");
    const shift = await openShift(uSh, posS); const e2 = await fx(uSh, "P2s", 20, 5_000);
    try { const r2 = await sell("op", sellIn(uSh, e2, 1)); ok(r2.ok === true && r2.outcome === "PAID", fmt(r2)); eq([(await saleOf(r2.orderId))?.status, (await saleOf(r2.orderId))?.shiftId], ["PAID", shift], "บิลในกะ"); }
    finally { await pool.query(`UPDATE "PosShift" SET status = 'CLOSED', "closedAt" = now() WHERE id = $1`, [shift]); }
    eq([await balance(ev.id), await balance(e2.id)], [[], []], "สมดุล");
  });
  const failed = (r: Rec, reason: string, cancelled: boolean, w: string) => { codeR(r, "PAYMENT_FAILED", w); const d = asRec(r.details) ?? {}; eq([d.reason, d.orderCancelled, typeof d.orderId, typeof d.orderNo], [reason, cancelled, "string", "string"], `${w} details`); return String(d.orderId); };
  const zeroCounters = async (ev: Ev) => { const s = await sess(ev.s); const st0 = (await q<{ sold: number; held: number }>(`SELECT sold, held FROM "TicketChannelQuota" WHERE "sessionId" = $1 AND channel = '*'`, [ev.s])).map((x) => [x.sold, x.held]); const t = (await q<{ sold: number }>(`SELECT sold FROM "TicketType" WHERE id = $1`, [ev.types[0]]))[0].sold; return [s.sold, s.held, st0, t]; };
  await st("P-3", "POS ล้มทั่วไป (OC-2) ⇒ ยกเลิกชดเชย: PAYMENT_FAILED {reason:\"ERROR\", orderCancelled:true} · ออเดอร์ CANCELLED · ตั๋ว VOID ทุกใบ · ตัวนับ/สำเนากลับ 0 · I-1/I-1c สมดุล · ไม่มีบิล PAID · audit ticket.order.payFailed {requestId, orderId, reason, orderCancelled:true}", async () => {
    needSetup(); needA3(); const ev = await fx(uPf, "P3"); const inp = sellIn(uPf, ev, 2);
    const drop = await trig("p3", "PosSale", "BEFORE INSERT", `NEW."unitId" = ${lit(uPf)}`, `RAISE EXCEPTION 'QC_POS_FAIL'`);
    let r: Rec = {}; try { r = await sell("op", inp); } finally { await drop(); }
    const oid = failed(r, "ERROR", true, "POS ล้ม");
    eq([(await ord(oid)).status, await admSt(oid), await zeroCounters(ev), await balance(ev.id), await saleOf(oid)], ["CANCELLED", ["VOID", "VOID"], [0, 0, [[0, 0]], 0], [], null], "ยกเลิกชดเชย");
    eq((await auditBy("ticket.order.payFailed", String(inp.requestId))).map((a) => [asRec(a.after)?.orderId, asRec(a.after)?.reason, asRec(a.after)?.orderCancelled]), [[oid, "ERROR", true]], "audit payFailed");
  });
  await st("P-4", "A3-M2 ระบบ POS บังคับกะ ไม่มีกะ OPEN ที่หน่วยตั๋ว (ไม่มีเลย / มีแต่กะ CLOSED) ⇒ PAYMENT_FAILED reason SHIFT_REQUIRED + ยกเลิกชดเชย (CANCELLED · VOID · ตัวนับกลับ · ไม่มีบิล)", async () => {
    needSetup(); needA3(); const out: unknown[] = [];
    for (const closed of [false, true]) {
      const ev = await fx(uSh, `P4${closed}`); let sh = ""; if (closed) sh = await openShift(uSh, posS, "CLOSED");
      const r = await sell("op", sellIn(uSh, ev, 1)); const oid = failed(r, "SHIFT_REQUIRED", true, `กะ ${closed ? "ปิด" : "ไม่มี"}`);
      out.push([(await ord(oid)).status, await admSt(oid), await zeroCounters(ev), await balance(ev.id), await saleOf(oid)]); void sh;
    }
    eq(out, [["CANCELLED", ["VOID"], [0, 0, [[0, 0]], 0], [], null], ["CANCELLED", ["VOID"], [0, 0, [[0, 0]], 0], [], null]], "ยกเลิกชดเชย");
  });
  await st("P-5", "A3-M1 keepOnPayFail:true + รับเงินล้ม (SHIFT_REQUIRED) ⇒ PAYMENT_FAILED orderCancelled:false · ออเดอร์ PENDING · ตั๋ว VALID · ที่นั่งยังถูกตัด (รอบ/แถว/สำเนา) · VM sessions[].pendingOrders และ days[].pendingOrders +1", async () => {
    needSetup(); needA3(); const ev = await fx(uSh, "P5"); const vm0 = await call(A3("loadTicketEventVM"), as(), { unitId: uSh, eventId: ev.id, from: thaiDate(START), to: thaiDate(START) }, { now: T0 });
    const p0 = asArr(vm0.sessions).find((s) => s.id === ev.s)?.pendingOrders; const d0 = asArr(vm0.days).find((d) => d.localDate === thaiDate(START))?.pendingOrders;
    const r = await sell("op", sellIn(uSh, ev, 2, { keepOnPayFail: true })); const oid = failed(r, "SHIFT_REQUIRED", false, "ค้างจ่าย");
    eq([(await ord(oid)).status, await admSt(oid), await zeroCounters(ev), await balance(ev.id), await saleOf(oid)], ["PENDING", ["VALID", "VALID"], [2, 0, [[2, 0]], 2], [], null], "คงที่นั่ง");
    const vm1 = await call(A3("loadTicketEventVM"), as(), { unitId: uSh, eventId: ev.id, from: thaiDate(START), to: thaiDate(START) }, { now: T0 });
    eq([p0, d0, asArr(vm1.sessions).find((s) => s.id === ev.s)?.pendingOrders, asArr(vm1.days).find((d) => d.localDate === thaiDate(START))?.pendingOrders], [0, 0, 1, 1], "pendingOrders");
  });
  await st("P-6", "PAYMENT_UNCERTAIN (OC-3: ผูก POS · บิลล้ม · คืน PENDING ไม่ได้ ⇒ PAID ไม่มีบิล): sellAtCounterAs ⇒ {ok:false, code:\"PAYMENT_UNCERTAIN\", details {orderId, orderNo, saleStatus:null}} · **ไม่** ยกเลิก (ออเดอร์ PAID · ตั๋ว VALID · ที่นั่งคงตัด) · markPaidAs ใช้ตัวตัดสินเดียวกัน", async () => {
    needSetup(); needA3(); const ev = await fx(uU, "P6"); const pend = await order(C(uU), ev.id, [[ev.types[0], 1]]); ok(pend.ok === true, "ออเดอร์ค้าง");
    const d1 = await trig("p6a", "PosSale", "BEFORE INSERT", `NEW."unitId" = ${lit(uU)}`, `RAISE EXCEPTION 'QC_POS_FAIL'`);
    const d2 = await trig("p6b", "TicketOrder", "BEFORE UPDATE", `NEW."unitId" = ${lit(uU)} AND OLD.status::text = 'PAID' AND NEW.status::text = 'PENDING'`, `RAISE EXCEPTION 'QC_NO_REVERT'`);
    let r: Rec = {}, m: Rec = {}; try { r = await sell("op", sellIn(uU, ev, 2)); m = await a3("markPaidAs", as("mp"), { unitId: uU, orderId: pend.orderId }); } finally { await d1(); await d2(); }
    codeR(r, "PAYMENT_UNCERTAIN", "sellAtCounterAs"); const d = asRec(r.details) ?? {}; eq([typeof d.orderId, typeof d.orderNo, d.saleStatus ?? null], ["string", "string", null], "details");
    eq([(await ord(d.orderId)).status, await admSt(d.orderId), await saleOf(d.orderId)], ["PAID", ["VALID", "VALID"], null], "ไม่ยกเลิก");
    codeR(m, "PAYMENT_UNCERTAIN", "markPaidAs"); eq([(await ord(pend.orderId)).status, await admSt(pend.orderId)], ["PAID", ["VALID"]], "markPaidAs ไม่ยกเลิก");
    eq(await auditBy("ticket.order.payFailed", String(asRec(d)?.orderId ?? "")), [], "ไม่มี payFailed (ไม่ใช่ล้ม)");
  });
  await st("P-7", "markPaidAs: PENDING ⇒ PAID + บิล (ผูก POS) + audit ticket.order.markPaid USER · ซ้ำ (PAID) ⇒ STATE_CONFLICT {status:\"PAID\"} ไม่มีบิลที่สอง · ออเดอร์ CANCELLED ⇒ STATE_CONFLICT · อีเวนต์ CANCELLED (Q12) ⇒ EVENT_CLOSED ไม่รับเงิน · POS ล้ม ⇒ PAYMENT_FAILED ไม่มีบิล (การยกเลิกชดเชยของ markPaidAs ใบไม่ระบุ — ไม่ตรวจ)", async () => {
    needSetup(); needA3(); const ev = await fx(uPos, "P7"); const t0 = new Date(); const o1 = await order(C(uPos), ev.id, [[ev.types[0], 1]]);
    const r1 = await a3("markPaidAs", as("mp"), { unitId: uPos, orderId: o1.orderId }); ok(r1.ok === true, fmt(r1)); eq([(await ord(o1.orderId)).status, (await saleOf(o1.orderId))?.status], ["PAID", "PAID"], "รับเงิน");
    eq((await audits("ticket.order.markPaid", t0)).map((a) => [a.actorType, a.actorId, a.targetId]), [["USER", U.mp, o1.orderId]], "audit");
    const r2 = await a3("markPaidAs", as("mp"), { unitId: uPos, orderId: o1.orderId }); eq([r2.code, asRec(r2.details)?.status, (await q<{ n: number }>(`SELECT count(*)::int n FROM "PosSale" WHERE "sourceId" = $1`, [o1.orderId]))[0].n], ["STATE_CONFLICT", "PAID", 1], "ซ้ำ");
    const o2 = await order(C(uPos), ev.id, [[ev.types[0], 1]]); await svcFn("cancelOrder")(C(uPos), o2.orderId); const r3 = await a3("markPaidAs", as("mp"), { unitId: uPos, orderId: o2.orderId }); eq([r3.code, asRec(r3.details)?.status], ["STATE_CONFLICT", "CANCELLED"], "ยกเลิกแล้ว");
    const e2 = await fx(uPos, "P7b"); const o3 = await order(C(uPos), e2.id, [[e2.types[0], 1]]); await pool.query(`UPDATE "TicketEvent" SET status = 'CANCELLED' WHERE id = $1`, [e2.id]);
    const r4 = await a3("markPaidAs", as("mp"), { unitId: uPos, orderId: o3.orderId }); eq([r4.code, (await ord(o3.orderId)).status, await saleOf(o3.orderId)], ["EVENT_CLOSED", "PENDING", null], "Q12");
    const e3 = await fx(uPf, "P7c"); const o4 = await order(C(uPf), e3.id, [[e3.types[0], 1]]); const drop = await trig("p7", "PosSale", "BEFORE INSERT", `NEW."unitId" = ${lit(uPf)}`, `RAISE EXCEPTION 'QC_POS_FAIL'`);
    let r5: Rec = {}; try { r5 = await a3("markPaidAs", as("mp"), { unitId: uPf, orderId: o4.orderId }); } finally { await drop(); }
    console.log(`     ℹ️ P-7 markPaidAs POS ล้ม: ${fmt(r5).slice(0, 160)} · ออเดอร์ ${(await ord(o4.orderId)).status} (ใบไม่ระบุว่า markPaidAs ยกเลิกชดเชยหรือไม่ — ตรวจเฉพาะ "ไม่สำเร็จ + ไม่มีบิล")`);
    eq([r5.ok, r5.code, await saleOf(o4.orderId)], [false, "PAYMENT_FAILED", null], "POS ล้ม");
  });
  await st("P-8", "paid:false ⇒ {ok:true, paid:false, outcome:\"RESERVED\"} · ออเดอร์ PENDING · ไม่มีบิล/outbox · audit paidRequested:false · สิทธิ์: paid:true ไม่มี markPaid ⇒ FORBIDDEN {action:\"ticket.order.markPaid\"} · ไม่มี order.create ⇒ FORBIDDEN {action:\"ticket.order.create\"} · ไม่เขียน", async () => {
    needSetup(); needA3(); const ev = await fx(uPos, "P8"); const inp = sellIn(uPos, ev, 1, { paid: false }); const r = await sell("oc", inp);
    eq([r.ok, r.paid, r.outcome, (await ord(r.orderId)).status, await saleOf(r.orderId), await outboxN(r.orderId)], [true, false, "RESERVED", "PENDING", null, 0], "RESERVED");
    eq((await auditBy("ticket.order.create", String(inp.requestId))).map((a) => asRec(a.after)?.paidRequested), [false], "audit");
    const before = await snapT(); const f1 = await sell("oc", sellIn(uPos, ev, 1)); const f2 = await sell("mp", sellIn(uPos, ev, 1));
    eq([f1.code, asRec(f1.details)?.action, f2.code, asRec(f2.details)?.action], ["FORBIDDEN", "ticket.order.markPaid", "FORBIDDEN", "ticket.order.create"], "สิทธิ์"); eq(await snapT(), before, "ไม่เขียน");
  });
  await st("P-9", "ปฏิเสธก่อนแตะเงิน: ที่ไม่พอ (SOLD_OUT) · หน้าร้านไม่พอ (INSUFFICIENT_ALLOTMENT {group:\"COUNTER\", left}) · อีเวนต์ ENDED (EVENT_CLOSED) · requestId ไม่ใช่ uuid/ไม่มี · ส่ง channel ⇒ VALIDATION · ทุกกรณี: ไม่มีออเดอร์ บิล outbox audit (ไม่มี create/payFailed) ตัวนับคงเดิม", async () => {
    needSetup(); needA3(); const ev = await fx(uPos, "P9", 3); const e2 = await fx(uPos, "P9b", 20); await svcFn("setEventStatus")(C(uPos), e2.id, "ENDED");
    const e3 = await fx(uPos, "P9c", 20); await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uPos, sessionId: e3.s, ticketTypeId: null, channel: "COUNTER", quota: 2, sold: 0, held: 0 });
    const before = await snapT(); const got: unknown[] = [];
    got.push((await sell("op", sellIn(uPos, ev, 4))).code); const ia = await sell("op", sellIn(uPos, e3, 3)); got.push([ia.code, asRec(ia.details)?.group, asRec(ia.details)?.left]);
    got.push((await sell("op", sellIn(uPos, e2, 1))).code);
    for (const x of [{ requestId: "ไม่ใช่-uuid" }, { requestId: undefined }, { channel: "ONLINE" }]) { const r = await sell("op", { ...sellIn(uPos, ev, 1), ...x }); got.push(r.code); }
    eq(got, ["SOLD_OUT", ["INSUFFICIENT_ALLOTMENT", "COUNTER", 2], "EVENT_CLOSED", "VALIDATION", "VALIDATION", "VALIDATION"], "รหัส"); eq(await snapT(), before, "ไม่แตะอะไร");
  });
  groupLine("P");

  // ═══════════════ D. กันซ้ำด้วย requestId ═══════════════
  console.log("\n── D: กันซ้ำ requestId (พร้อมกัน 5 · ส่งซ้ำหลังจบ · กู้คำขอค้าง · requestId ใหม่) ──");
  await st("D-1", "requestId เดิม 5 คำขอพร้อมกัน (ตัวขวางถือ advisory ของคีย์ใบ §8.2.2 · ผู้รอจริง ≥ 5 ที่ pg_locks advisory granted=false) ⇒ ออเดอร์ 1 · บิล 1 · outbox 1 · audit create 1 · ผลจริงอย่างน้อย 1 ที่เหลือผลเดียวกันหรือ BUSY (ORACLE-EDIT ค′) · ส่งซ้ำหลังจบเท่ากันทุกไบต์ · ไม่มี 40P01", async () => {
    needSetup(); needA3(); const ev = await fx(uPos, "D1", 50, 7_000); const inp = sellIn(uPos, ev, 2);
    const key = Number((await q<{ k: number }>(`SELECT hashtext('ticket-sell:' || $1 || ':' || $2)::bigint AS k`, [tA, inp.requestId]))[0].k);
    const b = await advBlocker(key); let rs: Rec[] = []; let w: number[] = [];
    try { const ps = Array.from({ length: 5 }, () => sell("op", inp)); w = await advWaiters(5, 8000); await b.release(); rs = await withTimer(Promise.all(ps), 60_000, "D-1"); } finally { await b.release(); }
    ok(!rs.some((r) => isDeadlock(r)), "40P01");
    eq([await ordersOf(ev.id), (await q<{ n: number }>(`SELECT count(*)::int n FROM "PosSale" WHERE "tenantId" = $1 AND "sourceModule" = 'TICKET' AND "sourceId" IN (SELECT id FROM "TicketOrder" WHERE "eventId" = $2)`, [tA, ev.id]))[0].n], [1, 1], "ออเดอร์/บิลของอีเวนต์");
    ok(w.length >= 5, `ผู้รอ advisory ${w.length}/5 (คีย์ hashtext ตามใบ)`);
    // ORACLE-EDIT (มติผู้คุมหลังผลตรวจโค้ด a3-0 · MAJOR-1 ทาง ค′): ระหว่างคำขอแรกยังไม่จบ คำขอซ้ำได้ BUSY (ลองใหม่ได้) หรือผลเดียวกัน · อย่างน้อยหนึ่งคำขอได้ผลจริง · ส่งซ้ำหลังจบทุกตัวได้ผลเท่ากันทุกไบต์
    const real = rs.filter((r) => r.ok === true); ok(real.length >= 1 && real[0].outcome === "PAID", `ต้องมีผลจริง PAID ${fmt(rs).slice(0, 300)}`);
    for (const r of rs) if (!(isDeepStrictEqual(r, real[0]) || r.code === "BUSY")) throw new AssertFail(`ผลต้องเท่ากันหรือ BUSY: ${fmt(r)}`);
    for (let i = 0; i < 5; i++) eq(await sell("op", inp), real[0], "ส่งซ้ำหลังจบ");
    eq([await ordersOf(ev.id), (await q<{ n: number }>(`SELECT count(*)::int n FROM "PosSale" WHERE "tenantId" = $1 AND "sourceId" = $2`, [tA, real[0].orderId]))[0].n, await outboxN(real[0].orderId), (await auditBy("ticket.order.create", String(inp.requestId))).length], [1, 1, 1, 1], "หนึ่งเดียว");
    eq([await balance(ev.id), (await sess(ev.s)).sold], [[], 2], "สมดุล");
  });
  await st("D-2", "ส่งซ้ำหลังจบ (requestId เดิม) ⇒ ผลเดิมทุกไบต์ ไม่สร้างใหม่: PAID (ไม่มีบิลที่สอง) · ยกเลิกชดเชยแล้ว (PAYMENT_FAILED orderCancelled:true เดิม · ไม่ขายใหม่แม้กะเปิดแล้ว) · ค้างจ่าย keepOnPayFail (PAYMENT_FAILED เดิม · ยัง PENDING) · RESERVED (paid:false · ยัง PENDING ไม่ถูกยกเลิก)", async () => {
    needSetup(); needA3(); const bad: string[] = [];
    const replay = async (w: string, unitId: string, mk: (ev: Ev) => Rec, after?: () => Promise<unknown>) => {
      const ev = await fx(unitId, `D2${w}`); const inp = mk(ev); const r1 = await sell("op", inp); if (after) await after(); const snap = await snapT();
      const r2 = await sell("op", inp); if (!isDeepStrictEqual(r2, r1)) bad.push(`${w}: ${fmt([r1, r2]).slice(0, 220)}`);
      const n = await ordersOf(ev.id); if (n !== 1) bad.push(`${w}: ออเดอร์ ${n}`);
      if (await snapT() !== snap) bad.push(`${w}: ส่งซ้ำเขียนฐาน`);
      return { r1, ev };
    };
    const p = await replay("paid", uPos, (ev) => sellIn(uPos, ev, 1)); if (p.r1.outcome !== "PAID") bad.push(`paid r1 ${fmt(p.r1)}`);
    let sh = ""; const c = await replay("cancel", uSh, (ev) => sellIn(uSh, ev, 1), async () => { sh = await openShift(uSh, posS); });
    await pool.query(`UPDATE "PosShift" SET status = 'CLOSED', "closedAt" = now() WHERE id = $1`, [sh]); if (c.r1.code !== "PAYMENT_FAILED") bad.push(`cancel r1 ${fmt(c.r1)}`);
    const k = await replay("keep", uSh, (ev) => sellIn(uSh, ev, 1, { keepOnPayFail: true })); if ((await ord(asRec(k.r1.details)?.orderId)).status !== "PENDING") bad.push("keep: ต้องยัง PENDING");
    const rv = await replay("reserved", uPos, (ev) => sellIn(uPos, ev, 1, { paid: false })); if ((await ord(rv.r1.orderId)).status !== "PENDING") bad.push("reserved: ต้องยัง PENDING");
    eq(bad, [], "ส่งซ้ำ");
  });
  await st("D-3", "กู้คำขอค้าง (§8.2.2 ข้อ 7): ออเดอร์ PENDING + paidRequested + ไม่มีแถว payFailed (จำลองโปรเซสตายก่อนบันทึก) + กะเปิดแล้ว ⇒ ส่งซ้ำ requestId เดิม ⇒ รับเงินต่อบนออเดอร์เดิม = PAID บิล 1 ใบ · ไม่สร้างออเดอร์ใหม่ · requestId ใหม่ ⇒ ออเดอร์ใหม่ (ตั้งใจ)", async () => {
    needSetup(); needA3(); const ev = await fx(uSh, "D3"); const inp = sellIn(uSh, ev, 1, { keepOnPayFail: true }); const r1 = await sell("op", inp); const oid = failed(r1, "SHIFT_REQUIRED", false, "ค้าง");
    await pool.query(`DELETE FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'ticket.order.payFailed' AND after->>'requestId' = $2`, [tA, inp.requestId]);
    const sh = await openShift(uSh, posS); await ageRequest(inp.requestId);
    try {
      const r2 = await replayUntil("op", inp); ok(r2.ok === true && r2.outcome === "PAID" && r2.orderId === oid, `กู้ ${fmt(r2)}`);
      eq([await ordersOf(ev.id), (await ord(oid)).status, (await saleOf(oid))?.status], [1, "PAID", "PAID"], "ออเดอร์เดิม");
      const r3 = await sell("op", { ...inp, requestId: randomUUID() }); ok(r3.ok === true && r3.orderId !== oid, fmt(r3)); eq(await ordersOf(ev.id), 2, "requestId ใหม่");
    } finally { await pool.query(`UPDATE "PosShift" SET status = 'CLOSED', "closedAt" = now() WHERE id = $1`, [sh]); }
    eq(await balance(ev.id), [], "สมดุล");
  });
  groupLine("D");

  // ═══════════════ X. ผู้รอล็อกจริง ═══════════════
  console.log("\n── X: ผู้รอล็อกจริง (ยกเลิกชนรับเงินทั้งสองลำดับ · ขาย ∥ ยกเลิกอีเวนต์) · ไม่มี 40P01 ──");
  await st("X-1", "ยกเลิกถือแถวออเดอร์ก่อน ∥ รับเงินรอ claim: cancelOrderAs ค้างหลังล็อกแถวออเดอร์ (ตัวกระตุ้น+advisory · ผู้รอจริง) · sellAtCounterAs (requestId เดิมของออเดอร์ PENDING paidRequested ⇒ รับเงินต่อ §8.2.2 ข้อ 7) claim รอแถวที่ผู้ยกเลิกถือ (pg_stat_activity Lock · pg_blocking_pids) ⇒ STATE_CONFLICT {status:CANCELLED} · ไม่รายงาน paid · ไม่มีบิล PAID · ตั๋ว VOID · สมดุล", async () => {
    needSetup(); needA3(); const ev = await fx(uSh, "X1"); const inp = sellIn(uSh, ev, 1, { keepOnPayFail: true }); const oid = failed(await sell("op", inp), "SHIFT_REQUIRED", false, "ค้าง");
    await pool.query(`DELETE FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'ticket.order.payFailed' AND after->>'requestId' = $2`, [tA, inp.requestId]);
    const sh = await openShift(uSh, posS); await ageRequest(inp.requestId); const K = advKey(); const b = await advBlocker(K);
    const drop = await trig("x1", "TicketOrder", "BEFORE UPDATE", `NEW.id = ${lit(oid)} AND NEW.status::text = 'CANCELLED'`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`);
    let rc: Rec = {}, rs: Rec = {}; let cw: number[] = [], bw: number[] = [];
    try {
      const pc = a3("cancelOrderAs", as("cn"), { unitId: uSh, orderId: oid }); cw = await advWaiters(1, 8000, K);
      const ps = sell("op", inp); bw = cw.length ? await blockedBy(cw[0], 8000) : [];
      await b.release(); [rc, rs] = await withTimer(Promise.all([pc, ps]), 60_000, "X-1");
    } finally { await b.release(); await drop(); await pool.query(`UPDATE "PosShift" SET status = 'CLOSED', "closedAt" = now() WHERE id = $1`, [sh]); }
    ok(cw.length >= 1, "ผู้ยกเลิกไม่ได้ค้างที่ advisory"); ok(bw.length >= 1, "claim ไม่ได้รอแถวที่ผู้ยกเลิกถือ"); ok(![rc, rs].some((r) => isDeadlock(r)), "40P01");
    eq([rc.ok, rc.wasPaid], [true, false], `ยกเลิก ${fmt(rc)}`); eq([rs.ok, rs.code, asRec(rs.details)?.status, rs.paid ?? null], [false, "STATE_CONFLICT", "CANCELLED", null], `รับเงิน ${fmt(rs)}`);
    eq([(await ord(oid)).status, await admSt(oid), (await saleOf(oid))?.status ?? null, await balance(ev.id)], ["CANCELLED", ["VOID"], null, []], "ไม่มีบิล PAID ค้าง");
  });
  await st("X-2", "ลำดับกลับ (MA7): claim PAID แล้ว · บิลค้าง INSERT (ตัวกระตุ้น+advisory · ผู้รอจริง) · cancelOrderAs จบระหว่างนั้น {wasPaid:true} · ปล่อยบิล ⇒ markPaid void บิล ⇒ sellAtCounterAs = STATE_CONFLICT {status:CANCELLED, saleStatus:VOIDED} · บิล VOIDED · ไม่มีบิล PAID ค้าง · สมดุล", async () => {
    needSetup(); needA3(); const ev = await fx(uX, "X2"); const K = advKey(); const b = await advBlocker(K);
    const drop = await trig("x2", "PosSale", "BEFORE INSERT", `NEW."unitId" = ${lit(uX)}`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`);
    let rs: Rec = {}, rc: Rec = {}; let w: number[] = []; let oid = ""; let midStatus = "";
    try {
      const ps = sell("op", sellIn(uX, ev, 2)); w = await advWaiters(1, 15000, K);
      oid = (await q<{ id: string }>(`SELECT id FROM "TicketOrder" WHERE "eventId" = $1`, [ev.id]))[0]?.id ?? ""; midStatus = (await ord(oid))?.status ?? "";
      rc = await withTimer(a3("cancelOrderAs", as("cn"), { unitId: uX, orderId: oid }), 30_000, "ยกเลิกระหว่างบิลค้าง");
      await b.release(); rs = await withTimer(ps, 60_000, "X-2");
    } finally { await b.release(); await drop(); }
    ok(w.length >= 1, "บิลไม่ได้ค้างที่ advisory"); eq(midStatus, "PAID", "claim ก่อนบิล"); eq([rc.ok, rc.wasPaid], [true, true], `ยกเลิก ${fmt(rc)}`);
    eq([rs.ok, rs.code, asRec(rs.details)?.status, asRec(rs.details)?.saleStatus], [false, "STATE_CONFLICT", "CANCELLED", "VOIDED"], `รับเงิน ${fmt(rs)}`);
    eq([(await ord(oid)).status, await admSt(oid), (await saleOf(oid))?.status, await balance(ev.id)], ["CANCELLED", ["VOID", "VOID"], "VOIDED", []], "บิล void");
  });
  await st("X-3", "sellAtCounterAs ∥ setEventStatusAs(CANCELLED) ทั้งสองลำดับ (ตัวขวางถือ 1a · ผู้รอจริง 2): ขายเข้าคิวก่อน ⇒ ขายสำเร็จ PAID แล้วยกเลิกอีเวนต์ · ยกเลิกอีเวนต์เข้าคิวก่อน ⇒ EVENT_CLOSED ไม่มีออเดอร์/outbox · ไม่มี 40P01 · สมดุล", async () => {
    needSetup(); needA3(); const got: unknown[] = [];
    for (const saleFirst of [true, false]) {
      const ev = await fx(uA, `X3${saleFirst}`); const b = await blocker(`SELECT 1 FROM "TicketSession" WHERE id = $1 FOR UPDATE`, [ev.s]); let rs: Rec = {}, re: Rec = {}; let w1 = { max: 0, direct: 0 }, w2 = { max: 0, direct: 0 };
      try {
        const first = saleFirst ? sell("op", sellIn(uA, ev, 1)) : a3("setEventStatusAs", as("evs"), { unitId: uA, eventId: ev.id, status: "CANCELLED" }); w1 = await waitWaiters(b.pid, 1);
        const second = saleFirst ? a3("setEventStatusAs", as("evs"), { unitId: uA, eventId: ev.id, status: "CANCELLED" }) : sell("op", sellIn(uA, ev, 1)); w2 = await waitWaiters(b.pid, 2);
        await b.release(); const [x, y] = await withTimer(Promise.all([first, second]), 60_000, "X-3"); [rs, re] = saleFirst ? [x, y] : [y, x];
      } finally { await b.release(); }
      ok(w1.direct >= 1 && w2.max >= 2, `ผู้รอ ${fmt([w1, w2])}`); ok(![rs, re].some((r) => isDeadlock(r)), "40P01");
      got.push([saleFirst, rs.ok === true ? rs.outcome : rs.code, re.ok, await ordersOf(ev.id), await balance(ev.id)]);
    }
    eq(got, [[true, "PAID", true, 1, []], [false, "EVENT_CLOSED", true, 0, []]], "ทั้งสองลำดับ");
  });
  groupLine("X");

  // ═══════════════ L. ทางเดิมคงรูป (golden · รันได้ทั้งก่อน/หลัง a3-0) ═══════════════
  console.log("\n── L: ทางเดิม createOrder · markPaid · cancelOrder · checkIn ผลเท่าเดิม ──");
  await st("L-1", "createOrder เดิม: สำเร็จคีย์ {ok, orderId, orderNo, publicToken, admissionCount, totalSatang} · เต็ม ⇒ {ok:false, reason:'ตั๋ว \"…\" เต็มแล้ว'} สองคีย์ · ENDED ⇒ ข้อความปิดเดิม · markPaid:true บนหน่วยผูก POS ⇒ PAID ไม่มีบิล ไม่มี outbox (ช่องเดิม · หนี้ K1.6) · ไม่ตรวจ cutoff", async () => {
    needSetup(); const ev = await fx(uPos, "L1", 3); const r = await order(C(uPos), ev.id, [[ev.types[0], 1]]);
    eq(Object.keys(r), ["ok", "orderId", "orderNo", "publicToken", "admissionCount", "totalSatang"], "คีย์สำเร็จ");
    eq(await order(C(uPos), ev.id, [[ev.types[0], 9]]), { ok: false, reason: 'ตั๋ว "L1" เต็มแล้ว' }, "เต็ม");
    const p = await order(C(uPos), ev.id, [[ev.types[0], 1]], { markPaid: true }); eq([(await ord(p.orderId)).status, await saleOf(p.orderId), await outboxN(p.orderId)], ["PAID", null, 0], "markPaid:true เดิม");
    await pool.query(`UPDATE "TicketSession" SET "cutoffAt" = now() - interval '1 minute' WHERE id = $1`, [ev.s]); ok((await order(C(uPos), ev.id, [[ev.types[0], 1]])).ok === true, "ไม่ตรวจ cutoff");
    await svcFn("setEventStatus")(C(uPos), ev.id, "ENDED"); eq(await order(C(uPos), ev.id, [[ev.types[0], 1]]), { ok: false, reason: CLOSED_TXT }, "ปิด");
  });
  await st("L-2", "markPaid เดิม (หน่วยผูก POS): คืน undefined · PAID · บิล PAID CASH เต็มยอด · outbox 1 · เรียกซ้ำ ⇒ undefined ไม่มีบิล/outbox ที่สอง · cancelOrder เดิมบนออเดอร์ PAID ⇒ undefined · CANCELLED · บิล VOIDED · ตั๋ว VOID · ตัวนับกลับ · บนออเดอร์ PENDING ⇒ CANCELLED ไม่มีบิล", async () => {
    needSetup(); const ev = await fx(uPos, "L2", 20, 8_000); const o = await order(C(uPos), ev.id, [[ev.types[0], 2]]);
    const m1 = await call(svcFn("markPaid"), C(uPos), o.orderId); const m2 = await call(svcFn("markPaid"), C(uPos), o.orderId);
    const s = await saleOf(o.orderId); eq([m1, m2, (await ord(o.orderId)).status, s?.status, s?.total, await payOf(String(s?.id)), await outboxN(o.orderId), (await q<{ n: number }>(`SELECT count(*)::int n FROM "PosSale" WHERE "sourceId" = $1`, [o.orderId]))[0].n], [{ ok: "VOID", v: "undefined" }, { ok: "VOID", v: "undefined" }, "PAID", "PAID", 16_000, [["CASH", 16_000]], 1, 1], "markPaid");
    const c = await call(svcFn("cancelOrder"), C(uPos), o.orderId); eq([c, (await ord(o.orderId)).status, (await saleOf(o.orderId))?.status, await admSt(o.orderId), (await sess(ev.s)).sold, await balance(ev.id)], [{ ok: "VOID", v: "undefined" }, "CANCELLED", "VOIDED", ["VOID", "VOID"], 0, []], "cancelOrder PAID");
    const o2 = await order(C(uPos), ev.id, [[ev.types[0], 1]]); await svcFn("cancelOrder")(C(uPos), o2.orderId); eq([(await ord(o2.orderId)).status, await saleOf(o2.orderId)], ["CANCELLED", null], "cancelOrder PENDING");
  });
  await st("L-3", "checkIn เดิม: สำเร็จ {ok:true, admission{code,typeName,buyerName,eventName}} · ซ้ำ ⇒ code ALREADY · ไม่พบ ⇒ {ok:false, reason:'ไม่พบตั๋วรหัสนี้', code:'NOT_FOUND'} · ยังไม่จ่าย ⇒ UNPAID", async () => {
    needSetup(); const ev = await fx(uA, "L3"); const p = await order(ctxA, ev.id, [[ev.types[0], 1]], { markPaid: true }); const u = await order(ctxA, ev.id, [[ev.types[0], 1]]);
    const cp = (await q<{ code: string }>(`SELECT code FROM "TicketAdmission" WHERE "orderId" = $1`, [p.orderId]))[0].code, cu = (await q<{ code: string }>(`SELECT code FROM "TicketAdmission" WHERE "orderId" = $1`, [u.orderId]))[0].code;
    const r1 = await svc("checkIn", ctxA, cp); eq([r1.ok, Object.keys(asRec(r1.admission) ?? {})], [true, ["code", "typeName", "buyerName", "eventName"]], "สำเร็จ");
    eq([(await svc("checkIn", ctxA, cp)).code, await svc("checkIn", ctxA, "ZZZZZZZZ"), (await svc("checkIn", ctxA, cu)).code], ["ALREADY", { ok: false, reason: "ไม่พบตั๋วรหัสนี้", code: "NOT_FOUND" }, "UNPAID"], "เดิม");
  });
  groupLine("L");

  // ═══════════════ V. VM pendingOrders ═══════════════
  console.log("\n── V: VM ค้างจ่ายต่อรอบ (A3-M1) · งบคิวรีไม่เพิ่ม ──");
  await st("V-1", "pendingOrders ต่อรอบ/วัน = ออเดอร์ PENDING ไม่มี hold ACTIVE: รอบ 1 (PENDING 2 · PAID 1 · CANCELLED 1 · PENDING ผูก hold ACTIVE 1 · PENDING ผูก hold CONVERTED 1) ⇒ 3 · รอบ 2 วันถัดไป (PENDING 1) ⇒ 1 · รอบ 3 (ไม่มี) ⇒ 0 · days[] ตามวัน", async () => {
    needSetup(); needA3(); const ev = await fx(uV, "V1", 50); const cV = C(uV);
    const [s2, s3] = [rid("s"), rid("s")];
    for (const [id, at] of [[s2, addMin(START, 1440)], [s3, addMin(START, 2 * 1440)]] as const) await pool.query(`INSERT INTO "TicketSession" (id, "tenantId", "unitId", "eventId", "startsAt", "localDate", status, sold, held, reserved, version, "updatedAt") VALUES ($1, $2, $3, $4, $5, $6, 'OPEN', 0, 0, 0, 0, now())`, [id, tA, uV, ev.id, at, thaiDate(at)]);
    const mk = async (sessionId: string, extra: Rec = {}) => { const r = await order(cV, ev.id, [[ev.types[0], 1]], { sessionId, ...extra }); ok(r.ok === true, fmt(r)); return String(r.orderId); };
    await mk(ev.s); await mk(ev.s); await mk(ev.s, { markPaid: true }); const cx = await mk(ev.s); await svcFn("cancelOrder")(cV, cx);
    for (const hs of ["ACTIVE", "CONVERTED"]) { const oid = await mk(ev.s); const hid = rid("h"); await insertRow("TicketHold", { id: hid, tenantId: tA, unitId: uV, sessionId: ev.s, eventId: ev.id, status: hs, channel: "LIFF", lines: "[]", expiresAt: addMin(new Date(), 60), updatedAt: new Date() }); await pool.query(`UPDATE "TicketOrder" SET "holdId" = $2 WHERE id = $1`, [oid, hid]); }
    await mk(s2);
    const vm = await call(A3("loadTicketEventVM"), as(), { unitId: uV, eventId: ev.id, from: thaiDate(START), to: thaiDate(addMin(START, 2 * 1440)) }, { now: T0 }); ok(vm.ok === true, fmt(vm).slice(0, 200));
    const by = new Map(asArr(vm.sessions).map((s) => [String(s.id), s.pendingOrders])); const dy = new Map(asArr(vm.days).map((d) => [String(d.localDate), d.pendingOrders]));
    eq([by.get(ev.s), by.get(s2), by.get(s3), dy.get(thaiDate(START)), dy.get(thaiDate(addMin(START, 1440))), dy.get(thaiDate(addMin(START, 2 * 1440)))], [3, 1, 0, 3, 1, 0], "pendingOrders");
  });
  await st("V-2", "งบคิวรี loadTicketEventVM ไม่เพิ่มจากก่อน a3-0 (= ค่าฐาน PC-3 · ตัวดักคิวรี opts.db) · VM มี pendingOrders ทุกรอบเป็นจำนวนเต็ม", async () => {
    needSetup(); needA3(); const ev = await fx(uV, "V2", 9); const r = await countEventVM(uV, ev.id, ev.s); ok(r.vm.ok === true, fmt(r.vm).slice(0, 200));
    eq(r.n, BASE_EVENT_VM_QUERIES, "จำนวนคำสั่ง"); ok(asArr(r.vm.sessions).length > 0 && asArr(r.vm.sessions).every((s) => Number.isInteger(s.pendingOrders)), "pendingOrders");
  });
  groupLine("V");

  // ═══════════════ W. ตรวจซ้ำรอบผู้สร้าง @f42bef5c6 — จุดเบี่ยง (ชั้น 0 ถือตลอดคำขอ · audit นอกธุรกรรม) · แข่ง markPaidAs · ส่งซ้ำต่าง payload/ข้ามขอบเขต · outbox ═══════════════
  console.log("\n── W: ตรวจซ้ำ (ธุรกรรมกำกับถือการเชื่อมต่อ · BUSY · โปรเซสตาย · audit ล้ม · cancel∥markPaidAs · ส่งซ้ำต่าง payload · ข้ามร้าน/หน่วย · outbox) ──");
  const sellKey = async (requestId: string) => Number((await q<{ k: string }>(`SELECT hashtext('ticket-sell:' || $1 || ':' || $2)::bigint::text AS k`, [tA, requestId]))[0].k);
  /** pid ที่ถือ advisory ของคีย์นี้ (granted) · [] = ไม่มีใครถือ */
  const advHolders = async (key: number) => (await q<{ pid: number }>(`SELECT pid FROM pg_locks WHERE locktype = 'advisory' AND granted AND objid::bigint = ($1::bigint & 4294967295) AND classid::bigint = (($1::bigint >> 32) & 4294967295) AND database = (SELECT oid FROM pg_database WHERE datname = current_database())`, [key])).map((r) => r.pid);
  const waitUntil = async (f: () => Promise<boolean>, ms: number) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await f()) return true; await sleep(25); } return false; };
  const billsOf = async (orderId: unknown) => (await q<{ n: number }>(`SELECT count(*)::int n FROM "PosSale" WHERE "tenantId" = $1 AND "sourceId" = $2`, [tA, orderId]))[0].n;
  /** โปรเซสลูก (ไฟล์นี้ในโหมด K12A30_CHILD) เรียก sellAtCounterAs — ใช้จำลองโปรเซสตายด้วย SIGKILL */
  const childSell = (ctx: Rec, input: Rec) => {
    const ch = spawn(process.execPath, [...process.execArgv, process.argv[1] ?? ""], { env: { ...process.env, K12A30_CHILD: JSON.stringify({ ctx, input }) }, stdio: ["ignore", "pipe", "pipe"] });
    let out = ""; ch.stdout?.on("data", (b: Buffer) => { out += b.toString(); }); ch.stderr?.on("data", (b: Buffer) => { out += b.toString(); });
    const done = new Promise<number | null>((res) => ch.on("exit", (code) => res(code)));
    return { kill: () => ch.kill("SIGKILL"), done, out: () => out };
  };

  await st("W-1", "MAJOR-1 (มติ ค′): ขายพร้อมกัน 12 คำขอ requestId ต่างกัน บนหน่วยผูก POS ที่ POS จำลองช้า (บิลหน่วง 1 วิ/ใบ ที่ฐานข้อมูล) ⇒ ระหว่างนั้นตัวอ่าน VM ของแอปตอบใน 15 วิ (ไม่รอ pool) · ทุกคำขอ PAID (บิล 1) หรือ BUSY แบบมีรหัส · ไม่มี error ดิบ · BUSY ไม่ทิ้งออเดอร์ค้าง · รายงานการเชื่อมต่อที่ถือค้าง", async () => {
    needSetup(); needA3(); const ev = await fx(uW, "W1", 100, 3_000);
    const drop = await trig("w1", "PosSale", "BEFORE INSERT", `NEW."unitId" = ${lit(uW)}`, `PERFORM pg_sleep(1)`);
    const reqs = Array.from({ length: 12 }, () => sellIn(uW, ev, 1)); const keys = await Promise.all(reqs.map((r) => sellKey(String(r.requestId))));
    let rs: Rec[] = []; let info: Rec = {}; let vmOk: unknown = "ไม่ได้รัน";
    try {
      const ps = reqs.map((r) => sell("op", r));
      const sleeping = await waitUntil(async () => (await q<{ n: number }>(`SELECT count(*)::int n FROM pg_stat_activity WHERE datname = current_database() AND wait_event = 'PgSleep'`))[0].n >= 1, 25_000);
      const guards = (await Promise.all(keys.map((k) => advHolders(k)))).filter((x) => x.length > 0).length;
      const idleTx = (await q<{ n: number }>(`SELECT count(*)::int n FROM pg_stat_activity WHERE datname = current_database() AND state = 'idle in transaction'`))[0].n;
      const t0 = Date.now(); try { const vm = await withTimer(call(A3("loadTicketEventVM"), as(), { unitId: uW, eventId: ev.id, from: thaiDate(START), to: thaiDate(START) }, { now: T0 }), 15_000, "ตัวอ่าน VM ระหว่างขาย"); vmOk = vm.ok === true ? `ok ${Date.now() - t0} ms` : fmt(vm).slice(0, 120); } catch (e) { vmOk = errMsg(e); }
      info = { posReached: sleeping, guardsHoldingAdvisory: guards, idleInTx: idleTx, vm: vmOk };
      rs = await withTimer(Promise.all(ps), 200_000, "W-1");
    } finally { await drop(); }
    const kinds = rs.map((r) => (r.ok === true ? String(r.outcome) : String(r.code ?? r.ok)));
    console.log(`     ℹ️ W-1 ระหว่างขาย ${fmt(info)} · ผล ${fmt(kinds)}`);
    const busyState: string[] = []; const orphans: string[] = [];
    for (const [i, r] of rs.entries()) { if (r.code !== "BUSY") continue; const a = await auditBy("ticket.order.create", String(reqs[i].requestId)); const oid = asRec(a[0]?.after)?.orderId; const stt = oid ? (await ord(oid))?.status : "ไม่มีออเดอร์"; busyState.push(String(stt)); if (stt === "PENDING" || stt === "PAID") orphans.push(`${String(oid)}:${stt}`); }
    if (busyState.length) console.log(`     ℹ️ W-1 สถานะของคำขอ BUSY: ${fmt(busyState)}`);
    ok(String(vmOk).startsWith("ok"), `ตัวอ่าน VM รอ pool ระหว่างขาย: ${vmOk}`);
    eq(rs.filter((r) => !(r.ok === true && r.outcome === "PAID") && r.code !== "BUSY").map((r) => fmt(r).slice(0, 140)), [], "ทุกคำขอ PAID หรือ BUSY");
    const bad: string[] = []; for (const r of rs.filter((x) => x.ok === true)) { if ((await billsOf(r.orderId)) !== 1 || (await saleOf(r.orderId))?.status !== "PAID") bad.push(String(r.orderId)); }
    eq([bad, orphans], [[], []], "บิล 1 ใบ/ออเดอร์ PAID · BUSY ไม่ทิ้งออเดอร์ค้าง"); eq(await balance(ev.id), [], "สมดุล");
  });
  await st("W-9", "MAJOR-1 (มติ ค′): ระหว่าง POS จำลองค้าง (บิลรอ advisory ของข้อสอบ) คำขอนั้นต้องไม่ถือการเชื่อมต่อค้าง: ไม่มีแบ็กเอนด์ `idle in transaction` ที่ถือ advisory (ยกเว้นตัวขวางของข้อสอบ) · ไม่มีผู้ถือ advisory ของ requestId นี้ · ปล่อยแล้ว PAID บิล 1", async () => {
    needSetup(); needA3(); const ev = await fx(uW, "W9"); const inp = sellIn(uW, ev, 1); const key = await sellKey(String(inp.requestId)); const K = advKey(); const b = await advBlocker(K);
    const drop = await trig("w9", "PosSale", "BEFORE INSERT", `NEW."unitId" = ${lit(uW)}`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`);
    let r: Rec = {}; let idle: number[] = [], holders: number[] = [];
    try {
      const p = sell("op", inp); ok((await advWaiters(1, 15_000, K)).length >= 1, "บิลไม่ค้าง");
      idle = (await q<{ pid: number }>(`SELECT DISTINCT a.pid FROM pg_stat_activity a JOIN pg_locks l ON l.pid = a.pid AND l.locktype = 'advisory' AND l.granted WHERE a.datname = current_database() AND a.state = 'idle in transaction' AND a.pid <> $1`, [b.pid])).map((x) => x.pid);
      holders = await advHolders(key); await b.release(); r = await withTimer(p, 60_000, "W-9");
    } finally { await b.release(); await drop(); }
    eq([idle.length, holders.length], [0, 0], `การเชื่อมต่อที่คำขอถือค้างระหว่างรอ POS (idle in tx ${fmt(idle)} · ผู้ถือ advisory ${fmt(holders)})`);
    ok(r.ok === true && r.outcome === "PAID", fmt(r)); eq(await billsOf(r.orderId), 1, "บิล");
  });
  await st("W-2", "คำขอซ้ำ (requestId เดิม) ระหว่างคำขอแรกค้างรับเงิน ⇒ BUSY (ลองใหม่ได้) ขณะคำขอแรกยังค้าง · ไม่สร้างออเดอร์ซ้อน · ไม่รับเงิน/ไม่ยกเลิก · ปล่อย ⇒ คำขอแรก PAID · ส่งซ้ำ ⇒ ผลเดิม · บิล 1 (ใช้ได้ทั้งแบบ ถือ advisory ⇒ lock_timeout และแบบ ค′ ⇒ BUSY ทันที)", async () => {
    needSetup(); needA3(); const ev = await fx(uW, "W2"); const inp = sellIn(uW, ev, 1); const K = advKey(); const b = await advBlocker(K); const key = await sellKey(String(inp.requestId));
    const drop = await trig("w2", "PosSale", "BEFORE INSERT", `NEW."unitId" = ${lit(uW)}`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`);
    let r1: Rec = {}, r2: Rec = {}; let stillStuck = false, midOrders = -1, midStatus = ""; void key;
    try {
      const p1 = sell("op", inp); ok((await advWaiters(1, 15_000, K)).length >= 1, "คำขอแรกไม่ค้างที่บิล");
      r2 = await withTimer(sell("op", inp), 30_000, "คำขอซ้ำ"); stillStuck = (await advWaiters(1, 500, K)).length >= 1;
      midOrders = await ordersOf(ev.id); midStatus = (await q<{ s: string }>(`SELECT status::text s FROM "TicketOrder" WHERE "eventId" = $1`, [ev.id]))[0]?.s ?? "";
      await b.release(); r1 = await withTimer(p1, 60_000, "คำขอแรก");
    } finally { await b.release(); await drop(); }
    eq([r2.code, stillStuck, midOrders, midStatus], ["BUSY", true, 1, "PAID"], `คำขอซ้ำ ${fmt(r2)}`);
    ok(r1.ok === true && r1.outcome === "PAID", fmt(r1)); eq(await sell("op", inp), r1, "ส่งซ้ำผลเดิม"); eq([await ordersOf(ev.id), await billsOf(r1.orderId)], [1, 1], "หนึ่งเดียว");
  });
  await st("W-3", "โปรเซสตายกลางทาง (โปรเซสลูก SIGKILL): (ก) ตายหลัง claim ขณะบิลค้าง ⇒ advisory ของ requestId ปล่อย · ส่งซ้ำ ⇒ ตามสถานะจริง (PAID ไม่มีบิล = PAYMENT_UNCERTAIN · ไม่ยกเลิก) · ไม่มีบิลที่สอง (ข) ตายก่อน claim (claim ค้าง) ⇒ ล็อกปล่อย · ออเดอร์ยัง PENDING · ส่งซ้ำ ⇒ กู้รับเงินบนออเดอร์เดิม = PAID บิล 1", async () => {
    needSetup(); needA3(); const got: unknown[] = [];
    for (const stage of ["afterClaim", "beforeClaim"] as const) {
      const ev = await fx(uW, `W3${stage}`); const inp = sellIn(uW, ev, 1); const key = await sellKey(String(inp.requestId)); const K = advKey(); const b = await advBlocker(K);
      const drop = stage === "afterClaim"
        ? await trig("w3a", "PosSale", "BEFORE INSERT", `NEW."unitId" = ${lit(uW)}`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`)
        : await trig("w3b", "TicketOrder", "BEFORE UPDATE", `NEW."unitId" = ${lit(uW)} AND NEW.status::text = 'PAID'`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`);
      const ch = childSell(as("op"), inp); let released = false; let held = false; let stuckPids: number[] = [];
      try {
        stuckPids = await advWaiters(1, 60_000, K); held = (await advHolders(key)).length > 0;
        ch.kill(); await withTimer(ch.done, 15_000, "โปรเซสลูกไม่ตาย");
        released = await waitUntil(async () => (await advHolders(key)).length === 0, 15_000);
      } finally { await b.release(); await drop(); }
      await waitUntil(async () => (await q<{ n: number }>(`SELECT count(*)::int n FROM pg_stat_activity WHERE pid = ANY($1::int[])`, [stuckPids]))[0].n === 0, 15_000); // แบ็กเอนด์ของลูกจบ (ย้อน)
      const oid = (await q<{ id: string }>(`SELECT id FROM "TicketOrder" WHERE "eventId" = $1`, [ev.id]))[0]?.id; const st0 = (await ord(oid))?.status;
      await ageRequest(inp.requestId); const r = await replayUntil("op", inp); void held;
      got.push([stage, stuckPids.length >= 1, released, st0, r.ok === true ? r.outcome : r.code, (await ord(oid))?.status, await billsOf(oid), await ordersOf(ev.id)]);
    }
    eq(got, [["afterClaim", true, true, "PAID", "PAYMENT_UNCERTAIN", "PAID", 0, 1], ["beforeClaim", true, true, "PENDING", "PAID", "PAID", 1, 1]], "ตายกลางทาง");
  });
  await st("W-4", "จุดเบี่ยง 2 (audit หลังรับเงินอยู่นอกธุรกรรม): ธุรกรรม audit ล้ม (ตัวกระตุ้น) ⇒ markPaidAs ยังคืน PAID (ไม่ throw ทับเงินที่รับแล้ว) · sellAtCounterAs ล้มรับเงิน+ยกเลิกชดเชยแล้ว ⇒ ยังคืน PAYMENT_FAILED orderCancelled:true (ไม่ throw) · สถานะเงินถูก", async () => {
    needSetup(); needA3(); const got: unknown[] = [];
    const ev = await fx(uPos, "W4a"); const o = await order(C(uPos), ev.id, [[ev.types[0], 1]]);
    const d1 = await trig("w4a", "AuditLog", "BEFORE INSERT", `NEW."tenantId" = ${lit(tA)} AND NEW.action = 'ticket.order.markPaid'`, `RAISE EXCEPTION 'QC_AUDIT_FAIL'`);
    let r1: Rec = {}; try { r1 = await a3("markPaidAs", as("mp"), { unitId: uPos, orderId: o.orderId }); } finally { await d1(); }
    got.push(["markPaidAs", r1.ok === true ? r1.outcome : r1.ok === "THROW" ? `THROW ${String(r1.e).slice(0, 30)}` : r1.code, (await ord(o.orderId)).status, (await saleOf(o.orderId))?.status]);
    const e2 = await fx(uSh, "W4b"); const inp = sellIn(uSh, e2, 1);
    const d2 = await trig("w4b", "AuditLog", "BEFORE INSERT", `NEW."tenantId" = ${lit(tA)} AND NEW.action = 'ticket.order.payFailed'`, `RAISE EXCEPTION 'QC_AUDIT_FAIL'`);
    let r2: Rec = {}; try { r2 = await sell("op", inp); } finally { await d2(); }
    const oid2 = (await q<{ id: string }>(`SELECT id FROM "TicketOrder" WHERE "eventId" = $1`, [e2.id]))[0]?.id;
    got.push(["sellAtCounterAs", r2.ok === "THROW" ? `THROW ${String(r2.e).slice(0, 30)}` : `${r2.code}/${asRec(r2.details)?.orderCancelled}`, (await ord(oid2)).status, await saleOf(oid2)]);
    const r3 = await sell("op", inp); console.log(`     ℹ️ W-4 ส่งซ้ำหลัง audit payFailed หาย: ${fmt(r3).slice(0, 160)}`);
    eq(got, [["markPaidAs", "PAID", "PAID", "PAID"], ["sellAtCounterAs", "PAYMENT_FAILED/true", "CANCELLED", null]], "audit ล้มไม่ทับผลเงิน");
  });
  await st("W-5", "cancelOrderAs ∥ markPaidAs ทั้งสองลำดับ (ผู้รอจริง): ยกเลิกถือแถวก่อน ⇒ claim รอแถว ⇒ markPaidAs STATE_CONFLICT CANCELLED ไม่มีบิล · markPaidAs claim ก่อน + บิลค้าง ⇒ ยกเลิกจบระหว่างนั้น {wasPaid:true} ⇒ markPaidAs STATE_CONFLICT {CANCELLED, VOIDED} · ไม่มี 40P01 · สมดุล", async () => {
    needSetup(); needA3(); const got: unknown[] = [];
    { const ev = await fx(uW, "W5a"); const o = await order(C(uW), ev.id, [[ev.types[0], 1]]); const K = advKey(); const b = await advBlocker(K);
      const drop = await trig("w5a", "TicketOrder", "BEFORE UPDATE", `NEW.id = ${lit(String(o.orderId))} AND NEW.status::text = 'CANCELLED'`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`);
      let rc: Rec = {}, rm: Rec = {}; let cw: number[] = [], bw: number[] = [];
      try { const pc = a3("cancelOrderAs", as("cn"), { unitId: uW, orderId: o.orderId }); cw = await advWaiters(1, 4000, K); const pm = a3("markPaidAs", as("mp"), { unitId: uW, orderId: o.orderId }); bw = cw.length ? await blockedBy(cw[0], 3000) : [];
        await b.release(); [rc, rm] = await withTimer(Promise.all([pc, pm]), 60_000, "W-5a"); } finally { await b.release(); await drop(); }
      got.push(["cancelFirst", cw.length >= 1, bw.length >= 1, rc.ok, rm.code, asRec(rm.details)?.status, (await ord(o.orderId)).status, await billsOf(o.orderId), isDeadlock(rc) || isDeadlock(rm), await balance(ev.id)]); }
    { const ev = await fx(uW, "W5b"); const o = await order(C(uW), ev.id, [[ev.types[0], 1]]); const K = advKey(); const b = await advBlocker(K);
      const drop = await trig("w5b", "PosSale", "BEFORE INSERT", `NEW."unitId" = ${lit(uW)}`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`);
      let rc: Rec = {}, rm: Rec = {}; let w: number[] = [];
      try { const pm = a3("markPaidAs", as("mp"), { unitId: uW, orderId: o.orderId }); w = await advWaiters(1, 15_000, K); rc = await withTimer(a3("cancelOrderAs", as("cn"), { unitId: uW, orderId: o.orderId }), 30_000, "ยกเลิก");
        await b.release(); rm = await withTimer(pm, 60_000, "W-5b"); } finally { await b.release(); await drop(); }
      got.push(["paidFirst", w.length >= 1, true, rc.ok === true && rc.wasPaid === true, rm.code, `${asRec(rm.details)?.status}/${asRec(rm.details)?.saleStatus}`, (await ord(o.orderId)).status, (await saleOf(o.orderId))?.status, isDeadlock(rc) || isDeadlock(rm), await balance(ev.id)]); }
    eq(got, [["cancelFirst", true, true, true, "STATE_CONFLICT", "CANCELLED", "CANCELLED", 0, false, []], ["paidFirst", true, true, true, "STATE_CONFLICT", "CANCELLED/VOIDED", "CANCELLED", "VOIDED", false, []]], "ทั้งสองลำดับ");
  });
  await st("W-6", "MINOR (มติผู้คุม): ส่งซ้ำ requestId เดิมด้วย payload ต่าง (จำนวน · ประเภท · paid · ชื่อผู้ซื้อ) ⇒ ปฏิเสธ REQUEST_MISMATCH ไม่คืนผลออเดอร์เดิมเงียบ ๆ · ไม่เขียน · payload เดิม ⇒ ผลเดิม · requestId เดียวกันข้ามร้าน ⇒ ไม่ชนกัน (ขายได้ทั้งสองร้าน) · ข้ามหน่วยในร้านเดียวกัน ⇒ ไม่รั่วข้อมูลหน่วยอื่น (ขายได้ หรือปฏิเสธด้วยรหัส · ไม่เขียนในหน่วยอื่น)", async () => {
    needSetup(); needA3(); const ev = await mkEvent(C(uPos), "W6", [{ name: "W6a", quota: 20 }, { name: "W6b", quota: 20 }]); const inp = sellIn(uPos, ev, 1); const r1 = await sell("op", inp); ok(r1.ok === true, fmt(r1));
    const snap = await snapT(); const got: string[] = [];
    for (const x of [{ lines: [{ ticketTypeId: ev.types[0], qty: 5 }] }, { lines: [{ ticketTypeId: ev.types[1], qty: 1 }] }, { paid: false }, { buyerName: "คนอื่น" }]) {
      const r = await sell("op", { ...inp, ...x }); got.push(String(r.ok === true ? "ผลเดิม/ok" : r.code));
    }
    eq([got, await snapT() === snap, await ordersOf(ev.id)], [["REQUEST_MISMATCH", "REQUEST_MISMATCH", "REQUEST_MISMATCH", "REQUEST_MISMATCH"], true, 1], "payload ต่าง");
    eq(await sell("op", inp), r1, "payload เดิม ⇒ ผลเดิม");
    const rid0 = randomUUID(); const eA = await fx(uA, "W6x"), eO = await fx(uO, "W6y"), eB = await mkEvent({ tenantId: tB, unitId: uB }, "W6z", [{ name: "W6z", quota: 9 }]);
    const ra = await sell("op", { ...sellIn(uA, eA, 1), requestId: rid0 }); const rb = await a3("sellAtCounterAs", as("ob", tB), { ...sellIn(uB, eB, 1), requestId: rid0 });
    eq([ra.ok, rb.ok === true ? "ok" : fmt(rb).slice(0, 100), await ordersOf(eA.id), await ordersOf(eB.id)], [true, "ok", 1, 1], "ข้ามร้าน");
    const sA = await snapT(); const ro = await sell("oa", { ...sellIn(uO, eO, 1), requestId: rid0 });
    console.log(`     ℹ️ W-6 requestId เดิมข้ามหน่วยในร้านเดียว: ${fmt(ro).slice(0, 160)}`);
    if (ro.ok === true) { ok(ro.orderId !== ra.orderId && (await ordersOf(eO.id)) === 1, "ข้ามหน่วยต้องเป็นออเดอร์ของหน่วยตัวเอง"); }
    else { ok(typeof ro.code === "string" && !("orderId" in (asRec(ro.details) ?? {})) && (await snapT()) === sA, `ข้ามหน่วย: ปฏิเสธต้องไม่รั่ว/ไม่เขียน ${fmt(ro)}`); }
  });
  await st("W-7", "outbox ticket.order.paid: ขายสำเร็จ = 1 ต่อออเดอร์ (ไม่ผูก POS / ผูก POS) · บันทึก (ไม่ใช่ข้อแดง · OQ267): POS ล้มแล้วยกเลิกชดเชย ⇒ outbox ที่ยิงไปแล้วยังอยู่กี่แถว", async () => {
    needSetup(); needA3(); const e1 = await fx(uA, "W7a"), e2 = await fx(uPos, "W7b"), e3 = await fx(uPf, "W7c");
    const r1 = await sell("op", sellIn(uA, e1, 1)), r2 = await sell("op", sellIn(uPos, e2, 1));
    const drop = await trig("w7", "PosSale", "BEFORE INSERT", `NEW."unitId" = ${lit(uPf)}`, `RAISE EXCEPTION 'QC_POS_FAIL'`); let r3: Rec = {}; try { r3 = await sell("op", sellIn(uPf, e3, 1)); } finally { await drop(); }
    const oid3 = String(asRec(r3.details)?.orderId ?? "");
    console.log(`     ℹ️ W-7 OQ267: POS ล้ม + ยกเลิกชดเชย (${r3.code}/${asRec(r3.details)?.orderCancelled}) ⇒ outbox ticket.order.paid ของออเดอร์ที่ยกเลิก = ${await outboxN(oid3)} แถว (ยิงไปแล้ว · ไม่มีเหตุการณ์ยกเลิกตามหลังในใบนี้)`);
    eq([await outboxN(r1.orderId), await outboxN(r2.orderId)], [1, 1], "outbox ต่อการขายสำเร็จ");
  });
  await st("W-8", "MAJOR-2: รับเงินสำเร็จ (PAID + บิล) แล้วขั้นท้ายคำขอล้ม (ตัดการเชื่อมต่อที่ถือ advisory ของ requestId ระหว่างบิลค้าง · ถ้ามี) ⇒ ผู้เรียกได้ PAID หรือ BUSY (ลองใหม่ได้) ไม่ใช่ error ดิบ/ผลล้ม · ส่งซ้ำ requestId เดิม ⇒ PAID · บิล 1 ไม่มีบิลที่สอง", async () => {
    needSetup(); needA3(); const ev = await fx(uW, "W8"); const inp = sellIn(uW, ev, 1); const key = await sellKey(String(inp.requestId)); const K = advKey(); const b = await advBlocker(K);
    const drop = await trig("w8", "PosSale", "BEFORE INSERT", `NEW."unitId" = ${lit(uW)}`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`);
    let r1: Rec = {}; let killed: number[] = [];
    try {
      const p = sell("op", inp); ok((await advWaiters(1, 15_000, K)).length >= 1, "บิลไม่ค้าง");
      killed = await advHolders(key); for (const pid of killed) await pool.query(`SELECT pg_terminate_backend($1)`, [pid]);
      await b.release(); r1 = await withTimer(p, 60_000, "W-8");
    } finally { await b.release(); await drop(); }
    console.log(`     ℹ️ W-8 ตัดการเชื่อมต่อที่ถือ advisory ระหว่างรับเงิน ${killed.length} เส้น · ผลคำขอแรก ${fmt(r1).slice(0, 160)}`);
    const oid = (await q<{ id: string }>(`SELECT id FROM "TicketOrder" WHERE "eventId" = $1`, [ev.id]))[0]?.id;
    eq([(await ord(oid))?.status, (await saleOf(oid))?.status], ["PAID", "PAID"], "เงินเข้าจริง");
    ok((r1.ok === true && r1.outcome === "PAID") || r1.code === "BUSY", `ผลคำขอแรกต้อง PAID หรือ BUSY (ไม่ทับด้วย error/ผลล้ม): ${fmt(r1).slice(0, 200)}`);
    await ageRequest(inp.requestId); const r2 = await replayUntil("op", inp); ok(r2.ok === true && r2.outcome === "PAID" && r2.orderId === oid, `ส่งซ้ำ ${fmt(r2)}`);
    eq([await ordersOf(ev.id), await billsOf(oid)], [1, 1], "บิลเดียว");
  });
  await st("W-10", "MAJOR-3: ยกเลิกชดเชยต้อง onlyPending — sellAtCounterAs POS ล้ม (ไม่มีกะ) แล้วแคชเชียร์อีกคน markPaidAs (เปิดกะแล้ว) ทั้งสองลำดับ (ผู้รอจริง): (ก) markPaidAs สำเร็จก่อนขั้นยกเลิกชดเชย (ยกเลิกชดเชยรอ 1a ที่ตัวขวาง) ⇒ ออเดอร์ PAID · บิล PAID ไม่ถูก void · ตั๋ว VALID · ผลคำขอแรก = PAID (สถานะจริง) (ข) ยกเลิกชดเชยถือแถวก่อน ⇒ markPaidAs รอแล้วได้ STATE_CONFLICT · ออเดอร์ CANCELLED ไม่มีบิล · คำขอแรก PAYMENT_FAILED orderCancelled:true", async () => {
    needSetup(); needA3(); const got: unknown[] = [];
    { // (ก) markPaidAs แทรกก่อนยกเลิกชดเชย
      const ev = await fx(uSh, "W10a"); const K = advKey(); const b = await advBlocker(K); let bs: Blocker | null = null; let sh = "";
      const drop = await trig("w10a", "TicketOrder", "AFTER UPDATE", `NEW."unitId" = ${lit(uSh)} AND OLD.status::text = 'PAID' AND NEW.status::text = 'PENDING'`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`);
      let rs: Rec = {}, rm: Rec = {}; let w1: number[] = []; let w2 = { max: 0, direct: 0 }; let oid = "";
      try {
        const ps = sell("op", sellIn(uSh, ev, 1)); w1 = await advWaiters(1, 15_000, K); // markPaid คืน PAID→PENDING ค้างที่ตัวกระตุ้น
        oid = (await q<{ id: string }>(`SELECT id FROM "TicketOrder" WHERE "eventId" = $1`, [ev.id]))[0]?.id ?? "";
        bs = await blocker(`SELECT 1 FROM "TicketSession" WHERE id = $1 FOR UPDATE`, [ev.s]); await b.release();
        w2 = await waitWaiters(bs.pid, 1, 15_000); // ยกเลิกชดเชยรอ 1a
        sh = await openShift(uSh, posS); rm = await withTimer(a3("markPaidAs", as("mp"), { unitId: uSh, orderId: oid }), 30_000, "markPaidAs");
        await bs.release(); rs = await withTimer(ps, 60_000, "W-10a");
      } finally { await b.release(); if (bs) await bs.release(); await drop(); if (sh) await pool.query(`UPDATE "PosShift" SET status = 'CLOSED', "closedAt" = now() WHERE id = $1`, [sh]); }
      got.push(["markPaidFirst", w1.length >= 1, w2.direct >= 1, rm.ok === true ? rm.outcome : rm.code, rs.ok === true ? rs.outcome : `${rs.code}/${asRec(rs.details)?.orderCancelled}`, (await ord(oid))?.status, (await saleOf(oid))?.status, await admSt(oid), await balance(ev.id)]);
    }
    { // (ข) ยกเลิกชดเชยถือแถวก่อน ⇒ markPaidAs รอ
      const ev = await fx(uSh, "W10b"); const K = advKey(); const b = await advBlocker(K); let sh = "";
      const drop = await trig("w10b", "TicketOrder", "BEFORE UPDATE", `NEW."unitId" = ${lit(uSh)} AND NEW.status::text = 'CANCELLED'`, `PERFORM pg_advisory_xact_lock(${K}::bigint)`);
      let rs: Rec = {}, rm: Rec = {}; let cw: number[] = [], bw: number[] = []; let oid = "";
      try {
        const ps = sell("op", sellIn(uSh, ev, 1)); cw = await advWaiters(1, 15_000, K);
        oid = (await q<{ id: string }>(`SELECT id FROM "TicketOrder" WHERE "eventId" = $1`, [ev.id]))[0]?.id ?? "";
        sh = await openShift(uSh, posS); const pm = a3("markPaidAs", as("mp"), { unitId: uSh, orderId: oid }); bw = cw.length ? await blockedBy(cw[0], 3000) : [];
        await b.release(); [rs, rm] = await withTimer(Promise.all([ps, pm]), 60_000, "W-10b");
      } finally { await b.release(); await drop(); if (sh) await pool.query(`UPDATE "PosShift" SET status = 'CLOSED', "closedAt" = now() WHERE id = $1`, [sh]); }
      got.push(["cancelFirst", cw.length >= 1, bw.length >= 1, rm.ok === true ? rm.outcome : rm.code, rs.ok === true ? rs.outcome : `${rs.code}/${asRec(rs.details)?.orderCancelled}`, (await ord(oid))?.status, (await saleOf(oid))?.status ?? null, await admSt(oid), await balance(ev.id)]);
    }
    eq(got, [["markPaidFirst", true, true, "PAID", "PAID", "PAID", "PAID", ["VALID"], []], ["cancelFirst", true, true, "STATE_CONFLICT", "PAYMENT_FAILED/true", "CANCELLED", null, ["VOID"], []]], "ทั้งสองลำดับ");
  });
  await st("W-11", "MINOR (มติผู้คุม): updateEventAs endAt ≤ startAt (ส่งคู่ · ส่ง endAt อย่างเดียวที่ ≤ startAt เดิม · เท่ากัน) ⇒ VALIDATION ไม่เขียน · endAt > startAt ⇒ สำเร็จ", async () => {
    needSetup(); needA3(); const ev = await fx(uA, "W11"); const before = await snapT(); const got: unknown[] = [];
    for (const x of [{ startAt: addMin(START, 60).toISOString(), endAt: addMin(START, 30).toISOString() }, { endAt: addMin(START, -10).toISOString() }, { startAt: addMin(START, 60).toISOString(), endAt: addMin(START, 60).toISOString() }])
      got.push((await a3("updateEventAs", as("evc"), { unitId: uA, eventId: ev.id, ...x })).code);
    eq([got, await snapT() === before], [["VALIDATION", "VALIDATION", "VALIDATION"], true], "endAt ≤ startAt");
    ok((await a3("updateEventAs", as("evc"), { unitId: uA, eventId: ev.id, endAt: addMin(START, 200).toISOString() })).ok === true, "endAt ถูก");
  });
  groupLine("W");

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
console.log(`\n===== QC TRIPS K1.2 a3-0 · ตัวห่อ As · ทางเงินขายหน้าร้าน · ด่านอีเวนต์ปิด =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
