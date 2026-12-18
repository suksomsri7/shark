// QC — TRIPS K1.2 รอบ a2 (เต็ม) · ด่านผู้กระทำ + สิทธิ์ในบริการ · คำสั่งรอบ/ความจุ/โควตา · ตัวห่อ …As · audit · หนี้จาก a1 · ซ่อนหน้าสาธารณะ
// oracle ของผู้เขียนข้อสอบรอบ 0 — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ผู้คุมตัดสิน · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// สัญญา: ledger/trips-briefs/K1.2-current.md §8.1 (a2: §8.1.1–§8.1.3 §8.1.5 §8.1.6) + มติผู้คุมรอบ 3–5 · reviews/K1.2-brief-review.md "รอบ a2" (A2-M1..M4 · MINOR 1–10)
//
// ═══ สัญญาชื่อ (SN) ═══
// SN-1 facade `@/lib/modules/ticket` ส่งออก: ticketUnitGate · createSessions · updateSession · setSessionStatus · setSessionCapacity · setTypeQuota · setTypeDefaultQuota · setChannelQuotaAs
//      createOrderAs · updateTicketTypeAs ส่งออกจาก facade หรือ `ticket/service` (ข้อสอบหาได้ทั้งสองที่)
// SN-2 ctx ของคำสั่งใหม่/ตัวห่อ = { tenantId, actorUserId } · input มี unitId · ผล {ok:true,…} | {ok:false, code, reason?, details?} · ไม่ throw ต่อผู้เรียก
// SN-3 ticketUnitGate(ctx, {unitId}) ⇒ {tenantId, unitId, actorUserId, member, can(action), canAny(...)} | {ok:false, code:"NOT_FOUND"} (หรือ null) เมื่อไม่ผ่าน
// SN-4 สิทธิ์: รอบ = ticket.session.edit · ความจุ/setTypeQuota/setTypeDefaultQuota/setChannelQuotaAs = ticket.quota.edit · updateTicketTypeAs = ticket.type.create · createOrderAs = ticket.order.create
//      ไม่ผ่าน ⇒ {ok:false, code:"FORBIDDEN", details:{action}} ไม่เขียน ไม่ audit · ร้านอื่น/หน่วยไม่ใช่ TICKET/ไม่มี unitAccess ⇒ NOT_FOUND
// SN-5 audit (AuditLog ในธุรกรรมเดียว · actorType USER · actorId = actorUserId · tenantId/unitId ของร้าน): ticket.session.create (1 แถวต่อชุด after {eventId, created, skippedExisting, skippedCancelled, first, last})
//      ticket.session.update · ticket.session.status · ticket.session.capacity · ticket.quota.type · ticket.quota.typeDefault (after {applyTo, sessions}) · ticket.quota.channel · ticket.type.update
//      syncSingleSessionTx เขียน ticket.session.status เมื่อเปลี่ยนสถานะรอบ · setEventStatus/updateEvent รับ actorUserId? (อาร์กิวเมนต์ที่ 4 · ไม่มี ⇒ SYSTEM actorId null)
// SN-6 รหัส/รายละเอียด §8.1.2: VALIDATION reason ∈ INVALID TOO_MANY PAST_SLOT END_BEFORE_START CUTOFF_AFTER_START SESSION_CANCELLED MODE_OPEN_DATED TOO_MANY_SESSIONS TYPE_NOT_IN_EVENT USE_SET_TYPE_DEFAULT_QUOTA
//      EVENT_CLOSED · SESSION_DUPLICATE {sessionId, startsAt, status} · SESSION_HAS_ORDERS {sold, held, reserved} · CAPACITY_BELOW_SOLD {sold, held, reserved} · QUOTA_BELOW_SOLD {rows:[{sessionId, startsAt, ticketTypeId, group, sold, held}], total} · BUSY
// SN-7 createSessions ผล {ok, created:[{sessionId, startsAt}], skippedExisting:[…], skippedCancelled:[…]} · setTypeDefaultQuota ผล {ok, applied}
// SN-8 createOrderAs ไม่สำเร็จ ⇒ {ok:false, reason, code ∈ SOLD_OUT INSUFFICIENT_ALLOTMENT EVENT_CLOSED EVENT_NOT_FOUND TYPE_NOT_FOUND TYPE_INACTIVE SESSION_REQUIRED BUSY FORBIDDEN, details {ticketTypeId, group, left}}
//      createOrder เดิมคืนรูปเดิมทุกไบต์ · updateEvent(เวลา) บนอีเวนต์รอบเดียวที่ยอด > 0 ⇒ throw Error("SESSION_HAS_ORDERS")
// SN-9 si บนอีเวนต์ไม่ PUBLISHED หรือ archived ⇒ SLOT_CLOSED details.reason "EVENT_NOT_PUBLISHED" (ENDED/CANCELLED คง "EVENT_CLOSED")
//
// ═══ OC ═══
// OC-1 ฟิกซ์เจอร์รอบจำนวนมากแทรกด้วย SQL (รอบ + แถว (type,"*") ยอด 0) · ตัวตรวจสมดุล I-1/I-1c อิสระคัดจาก qc-trips-k1.2a1 (OC-1/OC-2 ของชุดนั้น)
// OC-2 ข้อ "ทั้งสองลำดับ" บังคับลำดับด้วยคิวล็อกแถวเดียวกัน (ผู้รอตัวแรกได้ก่อน · tuple lock ของ PostgreSQL) — พิสูจน์ผู้รอด้วย pg_locks ทุกขั้น
// OC-3 K11 ตั้งที่ชั้น PRODUCT ด้วย setSettings ก่อน createSessions · ฐาน = Σ quota (type,"*") ของรอบใหม่เมื่อ capacity null
// OC-4 ด่าน gate ของ STAFF ใช้ Membership.permissions แบบ rbac.evaluate (คีย์ action = true)
// OC-5 PAST_SLOT ทดสอบด้วยเวลาจริง (now) — ฟิกซ์เจอร์ใช้เวลาอนาคต +30 วัน
//
// 🔴 ร้านชั่วคราว slug `trips-k12a2-*` ลบใน finally · ยังไม่มีโค้ด a2 = NOTBUILT · PC = ตัวควบคุมบวก · exit FAIL ⇒ 1 · NOTBUILT ⇒ 2 · เขียวครบ ⇒ 0
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.2a2.mts
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-k1.2a2";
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
const rid = (p: string) => `k12a2_${p}_${Date.now().toString(36)}${hex(3)}`;
const ikey = () => `qck12a2${hex(6)}`;
const SLUG = "trips-k12a2-", EMAIL_PREFIX = "trips-k12a2-";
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
try {
  try { const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id); if (stale.length) await cleanupTenants(stale); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }
  const DBI = await tryImport("@/lib/core/db"); if (DBI.mod) appMods.push(DBI.mod);
  const SVC = await tryImport("@/lib/modules/ticket/service");
  const FAC = await tryImport("@/lib/modules/ticket");
  const SET = await tryImport("@/lib/core/settings");
  const prisma = DBI.mod?.prisma;
  const svcFn = (n: string): AnyFn => { const f = SVC.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`ticket/service ไม่มี ${n}`); return f as AnyFn; };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return asRec(r) ?? { ok: "VOID", v: fmt(r) }; } catch (e) { if (e instanceof AssertFail || e instanceof NotBuilt) throw e; return { ok: "THROW", e: errMsg(e), pg: pgCode(e) }; } };
  const svc = (n: string, ...a: unknown[]) => call(svcFn(n), ...a);
  const A2 = (n: string): AnyFn => { const f = FAC.mod?.[n] ?? SVC.mod?.[n]; if (typeof f !== "function") nb(`ยังไม่มี ${n} (facade/service)`); return f as AnyFn; };
  const a2 = (n: string, ...a: unknown[]) => call(A2(n), ...a);
  const needA2 = () => { A2("createSessions"); };
  const sellable = (): Rec => { const s = asRec(FAC.mod?.ticketSellable); if (!s) nb("ไม่มี ticketSellable"); return s as Rec; };
  const sm = async (m: string, ...a: unknown[]): Promise<Rec> => { try { return asRec(await (sellable()[m] as AnyFn).apply(sellable(), a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const codeR = (r: Rec, code: string, w: string) => ok(r.ok === false && r.code === code, `${w}: ต้อง ${code} ได้ ${fmt(r)}`);
  const reasonOf = (r: Rec) => String(r.reason ?? asRec(r.details)?.reason ?? "");
  const vr = (r: Rec, reason: string, w: string) => { codeR(r, "VALIDATION", w); eq(reasonOf(r), reason, `${w} reason`); };

  // ═══════════════ PC ═══════════════
  console.log("\n── PC: ตัวควบคุมบวก ──");
  await st("PC-1", "ฐานต่อได้ · seed · โมดูล ticket/service + facade โหลดได้", async () => { eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug = 'andaman-dive'`))[0]?.n, 1, "seed"); ok(SVC.mod && FAC.mod, `${SVC.err} ${FAC.err}`); });

  // ── ร้าน/ผู้ใช้ ──
  const tA = rid("tA"), tB = rid("tB"), uA = rid("uA"), uB = rid("uB"), uO = rid("uO"), uBk = rid("uBk"), uP = rid("uP"); let setupErr = "";
  const U: Record<string, string> = {};
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow("Tenant", { id, name: `ทดสอบ K1.2a2 ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, updatedAt: new Date() }); tenantIds.push(id); }
    for (const [id, t, type, tag] of [[uA, tA, "TICKET", "a"], [uB, tB, "TICKET", "b"], [uO, tA, "TICKET", "o"], [uBk, tA, "BOOKING", "bk"], [uP, tA, "TICKET", "p"]] as const)
      await insertRow("BusinessUnit", { id, tenantId: t, type, name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: "{}", updatedAt: new Date() });
    const all = { "ticket.session.edit": true, "ticket.quota.edit": true, "ticket.type.create": true, "ticket.order.create": true };
    for (const [tag, tenantId, role, access, perms] of [["oa", tA, "OWNER", ["*"], {}], ["ob", tB, "OWNER", ["*"], {}], ["none", tA, "STAFF", ["*"], {}], ["sess", tA, "STAFF", ["*"], { "ticket.session.edit": true }],
      ["quota", tA, "STAFF", ["*"], { "ticket.quota.edit": true }], ["type", tA, "STAFF", ["*"], { "ticket.type.create": true }], ["order", tA, "STAFF", ["*"], { "ticket.order.create": true }], ["other", tA, "STAFF", [uO], all],
      ["pay", tA, "STAFF", ["*"], { "ticket.order.create": true, "ticket.order.markPaid": true }]] as const) {
      const id = rid(`u${tag}`); U[tag] = id;
      await insertRow("User", { id, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() });
      await insertRow("Membership", { id: rid(`mb${tag}`), userId: id, tenantId, role, unitAccess: JSON.stringify(access), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    }
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านไม่สำเร็จ: ${setupErr}`); }
  const ctxA = { tenantId: tA, unitId: uA }, ctxP = { tenantId: tA, unitId: uP };
  const as = (u = "oa", t = tA) => ({ tenantId: t, actorUserId: U[u] });
  const T0 = new Date(Math.ceil((Date.now() + 2 * 3600_000) / 60_000) * 60_000);
  const START = new Date(Date.UTC(new Date(T0.getTime() + 30 * DAY).getUTCFullYear(), new Date(T0.getTime() + 30 * DAY).getUTCMonth(), new Date(T0.getTime() + 30 * DAY).getUTCDate(), 3, 0, 0));
  const mkEvent = async (ctx: Rec, name: string, types: { name: string; quota: number }[] = [], publish = true) => {
    const ev = asRec(await svcFn("createEvent")(ctx, { name, startAt: START, endAt: addMin(START, 120) })) ?? {};
    const ids: string[] = []; for (const t of types) ids.push(String((asRec(await svcFn("addTicketType")(ctx, String(ev.id), { name: t.name, priceSatang: 100, quota: t.quota })) ?? {}).id));
    if (publish) await svcFn("publishEvent")(ctx, String(ev.id));
    return { id: String(ev.id), types: ids, s: (await q<{ id: string }>(`SELECT id FROM "TicketSession" WHERE "eventId" = $1`, [ev.id]))[0]?.id ?? "" };
  };
  /** รอบแทรก SQL (+ แถว (type,"*") ยอด 0 ของทุกประเภท) */
  const addSessions = async (ev: { id: string; types: string[] }, ats: Date[], unitId = uA, status = "OPEN") => {
    if (!ats.length) return [] as string[];
    const ids = ats.map(() => rid("s"));
    await pool.query(`INSERT INTO "TicketSession" (id, "tenantId", "unitId", "eventId", "startsAt", "localDate", status, sold, held, reserved, version, "updatedAt")
      SELECT x.id, $1, $2, $3, x.at, ((x.at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Bangkok')::date, $6, 0, 0, 0, 0, now() FROM unnest($4::text[], $5::timestamp[]) AS x(id, at)`, [tA, unitId, ev.id, ids, ats, status]);
    for (const t of ev.types) await pool.query(`INSERT INTO "TicketChannelQuota" (id, "tenantId", "unitId", "sessionId", "ticketTypeId", channel, quota, sold, held, "updatedAt")
      SELECT 'q' || x || substr(md5($3), 1, 10), $1, $2, x, $3, '*', (SELECT quota FROM "TicketType" WHERE id = $3), 0, 0, now() FROM unnest($4::text[]) x`, [tA, unitId, t, ids]);
    return ids;
  };
  const order = (ctx: Rec, eventId: string, lines: [string, number][], extra: Rec = {}) => svc("createOrder", ctx, { eventId, buyerName: "ผู้ซื้อลับ K12A2", lines: lines.map(([ticketTypeId, qty]) => ({ ticketTypeId, qty })), ...extra });
  const audits = async (action: string, since: Date) => q<{ actorType: string; actorId: string | null; unitId: string | null; targetId: string | null; before: unknown; after: unknown }>(`SELECT "actorType"::text AS "actorType", "actorId", "unitId", "targetId", before, after FROM "AuditLog" WHERE "tenantId" = $1 AND action = $2 AND "createdAt" >= $3 ORDER BY "createdAt"`, [tA, action, since]);
  const auditCount = async (since: Date) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND action LIKE 'ticket.%' AND "createdAt" >= $2`, [tA, since]))[0].n;
  const sess = async (id: string) => (await q<Rec & { sold: number; held: number; status: string; capacity: number | null; startsAt: Date; cutoffAt: Date | null }>(`SELECT * FROM "TicketSession" WHERE id = $1`, [id]))[0];
  const star = async (s: string, t: string) => (await q<QRow>(`SELECT * FROM "TicketChannelQuota" WHERE "sessionId" = $1 AND "ticketTypeId" = $2 AND channel = '*'`, [s, t]))[0];
  const sctx = (o: { now?: Date; ch?: string } = {}) => ({ tenantId: tA, unitId: uA, channel: o.ch ?? "COUNTER", actor: { kind: "STAFF", userId: U.oa ?? "x" }, now: o.now ?? T0, locale: "th" });
  const line = (eventId: string, slotId: string, pax: [string, number][]) => ({ productKind: "TICKET", unitId: uA, productId: eventId, slotId, pax: pax.map(([paxTypeId, qty]) => ({ paxTypeId, qty })) });
  const holdOf = async (ctx: Rec, lines: Rec[]) => { const qq = await sm("quote", ctx, { lines }); const quoteId = String(asRec(qq.value)?.quoteId ?? ""); const h = await sm("hold", ctx, { quote: { lines }, quoteId, idempotencyKey: ikey() }); return { quoteId, h, holdId: String((asRec(h.value)?.holdIds as unknown[] | undefined)?.[0] ?? "") }; };
  const needSetup = () => ok(!setupErr, setupErr);

  await st("PC-2", "ตัวตรวจสมดุลอิสระจับตัวกลายพันธุ์ได้ (แถว * +1 · session +1) · ตัวตรวจผู้รอเห็นผู้รอจริง", async () => {
    needSetup(); const ev = await mkEvent(ctxA, "PC2", [{ name: "PC2", quota: 9 }]); ok((await order(ctxA, ev.id, [[ev.types[0], 2]])).ok === true, "ขาย");
    eq(await balance(ev.id), [], "ก่อน"); await pool.query(`UPDATE "TicketChannelQuota" SET sold = sold + 1 WHERE "sessionId" = $1`, [ev.s]);
    ok((await balance(ev.id)).length >= 2, "จับไม่ได้"); await pool.query(`UPDATE "TicketChannelQuota" SET sold = sold - 1 WHERE "sessionId" = $1`, [ev.s]);
    const b = await blocker(`SELECT 1 FROM "TicketSession" WHERE id = $1 FOR UPDATE`, [ev.s]); let w = { max: 0, direct: 0 };
    try { const p = order(ctxA, ev.id, [[ev.types[0], 1]]); w = await waitWaiters(b.pid, 1, 5000); await b.release(); await p; } finally { await b.release(); }
    ok(w.direct >= 1, "ไม่เห็นผู้รอ");
  });
  await st("PC-3", "ตัวควบคุมรูปผล createOrder เดิม (ก่อน a2): ล้มเพราะเต็ม ⇒ {ok,reason} สองคีย์ · ปิดการขาย ⇒ ข้อความเดิม (ใช้เทียบ H-4 หลัง a2)", async () => {
    needSetup(); const ev = await mkEvent(ctxA, "PC3", [{ name: "PC3", quota: 1 }]);
    eq(await order(ctxA, ev.id, [[ev.types[0], 2]]), { ok: false, reason: 'ตั๋ว "PC3" เต็มแล้ว' }, "เต็ม");
    await svcFn("setEventStatus")(ctxA, ev.id, "ENDED"); eq(await order(ctxA, ev.id, [[ev.types[0], 1]]), { ok: false, reason: CLOSED_TXT }, "ปิด");
  });
  groupLine("PC");

  // ═══════════════ G. ด่าน + สิทธิ์ + audit ═══════════════
  console.log("\n── G: ด่านผู้กระทำ · สิทธิ์ในบริการ · audit ──");
  const fx = async (name: string) => { const ev = await mkEvent(ctxA, name, [{ name, quota: 20 }]); return ev; };
  const cmds = (ev: { id: string; types: string[]; s: string }, unitId = uA): [string, string, Rec][] => [
    ["createSessions", "ticket.session.edit", { unitId, eventId: ev.id, mode: "SLOTS", slots: [{ startsAt: addMin(START, 7 * 1440).toISOString() }], capacity: null }],
    ["updateSession", "ticket.session.edit", { unitId, sessionId: ev.s, cutoffAt: addMin(START, -60).toISOString() }],
    ["setSessionStatus", "ticket.session.edit", { unitId, sessionId: ev.s, status: "CLOSED" }],
    ["setSessionCapacity", "ticket.quota.edit", { unitId, sessionId: ev.s, capacity: 50 }],
    ["setTypeQuota", "ticket.quota.edit", { unitId, ticketTypeId: ev.types[0], sessionIds: [ev.s], quota: 15 }],
    ["setTypeDefaultQuota", "ticket.quota.edit", { unitId, ticketTypeId: ev.types[0], quota: 15, applyTo: "NONE" }],
    ["setChannelQuotaAs", "ticket.quota.edit", { unitId, sessionId: ev.s, ticketTypeId: null, channel: "WEB", quota: 5 }],
    ["updateTicketTypeAs", "ticket.type.create", { unitId, ticketTypeId: ev.types[0], name: "ชื่อใหม่" }],
    ["createOrderAs", "ticket.order.create", { unitId, eventId: ev.id, buyerName: "ผู้ซื้อลับ K12A2", lines: [{ ticketTypeId: ev.types[0], qty: 1 }] }],
  ];
  const snapEv = async (ev: { id: string }) => JSON.stringify([await q(`SELECT id, status, capacity, "startsAt", "cutoffAt", sold, held FROM "TicketSession" WHERE "eventId" = $1 ORDER BY id`, [ev.id]), await q(`SELECT id, quota, name, sold FROM "TicketType" WHERE "eventId" = $1 ORDER BY id`, [ev.id]),
    await q(`SELECT q.id, q.quota, q.channel FROM "TicketChannelQuota" q JOIN "TicketSession" s ON s.id = q."sessionId" WHERE s."eventId" = $1 ORDER BY q.id`, [ev.id]), await q(`SELECT count(*)::int n FROM "TicketOrder" WHERE "eventId" = $1`, [ev.id])]);
  await st("G-1", "ไม่มีสิทธิ์ (STAFF ไม่มีคีย์) ⇒ ทุกคำสั่ง/ตัวห่อ 9 ตัว FORBIDDEN {action} ตรงคีย์ · ไม่เขียน · ไม่ audit", async () => {
    needSetup(); needA2(); const ev = await fx("G1"); const before = await snapEv(ev); const t0 = new Date();
    const bad: string[] = [];
    for (const [n, action, input] of cmds(ev)) { const r = await a2(n, as("none"), input); if (!(r.ok === false && r.code === "FORBIDDEN" && asRec(r.details)?.action === action)) bad.push(`${n}: ${fmt(r).slice(0, 100)}`); }
    eq(bad, [], "FORBIDDEN"); eq(await snapEv(ev), before, "เขียนฐาน"); eq(await auditCount(t0), 0, "audit");
  });
  await st("G-2", "แยกสิทธิ์: session.edit ทำได้เฉพาะคำสั่งรอบ · quota.edit เฉพาะความจุ/โควตา · type.create เฉพาะ updateTicketTypeAs · order.create เฉพาะ createOrderAs (ที่เหลือ FORBIDDEN)", async () => {
    needSetup(); needA2(); const bad: string[] = [];
    for (const who of ["sess", "quota", "type", "order"]) {
      const ev = await fx(`G2${who}`); const own = { sess: "ticket.session.edit", quota: "ticket.quota.edit", type: "ticket.type.create", order: "ticket.order.create" }[who];
      for (const [n, action, input] of cmds(ev)) { const r = await a2(n, as(who), input); const forb = r.ok === false && r.code === "FORBIDDEN";
        if (action === own ? forb : !forb) bad.push(`${who}/${n}: ${fmt(r).slice(0, 80)}`); }
    }
    eq(bad, [], "แยกสิทธิ์");
  });
  await st("G-3", "NOT_FOUND: ผู้ใช้ร้าน B บนหน่วยร้าน A · หน่วยไม่ใช่ TICKET · STAFF ไม่มี unitAccess หน่วยนี้ · อีเวนต์ของหน่วยอื่นที่ส่ง unitId หน่วยตัวเอง ⇒ NOT_FOUND ไม่แตะ · ticketUnitGate ตรงกัน", async () => {
    needSetup(); needA2(); const ev = await fx("G3"); const before = await snapEv(ev); const bad: string[] = [];
    const tries: [string, Rec, string][] = [["ร้านอื่น", as("ob", tB), uA], ["ไม่ใช่ TICKET", as("oa"), uBk], ["ไม่มี unitAccess", as("other"), uA], ["อีเวนต์หน่วยอื่น", as("other"), uO]];
    for (const [w, ctx, unitId] of tries) for (const [n, , input] of cmds(ev, unitId)) { const r = await a2(n, ctx, input); if (!(r.ok === false && r.code === "NOT_FOUND")) bad.push(`${w}/${n}: ${fmt(r).slice(0, 80)}`); }
    eq(bad, [], "NOT_FOUND"); eq(await snapEv(ev), before, "ไม่แตะ");
    const g = A2("ticketUnitGate"); const okG = asRec(await g(as("oa"), { unitId: uA })) ?? {};
    ok(typeof okG.can === "function" && okG.unitId === uA && okG.actorUserId === U.oa, `gate ผ่าน: ${fmt(Object.keys(okG))}`);
    for (const [ctx, unitId] of [[as("ob", tB), uA], [as("oa"), uBk], [as("other"), uA]] as const) { const r = await call(g, ctx, { unitId }); ok(r === null || r.ok === false || r.code === "NOT_FOUND" || r.ok === "VOID", `gate ต้องไม่ผ่าน ${fmt(r).slice(0, 80)}`); }
  });
  await st("G-4", "updateTicketTypeAs: ส่ง quota ⇒ VALIDATION USE_SET_TYPE_DEFAULT_QUOTA ไม่เขียน · ชื่อ/ราคา ⇒ สำเร็จ + audit ticket.type.update", async () => {
    needSetup(); needA2(); const ev = await fx("G4"); const t0 = new Date();
    vr(await a2("updateTicketTypeAs", as(), { unitId: uA, ticketTypeId: ev.types[0], quota: 99 }), "USE_SET_TYPE_DEFAULT_QUOTA", "quota");
    eq((await q<{ quota: number }>(`SELECT quota FROM "TicketType" WHERE id = $1`, [ev.types[0]]))[0].quota, 20, "ไม่เขียน");
    ok((await a2("updateTicketTypeAs", as(), { unitId: uA, ticketTypeId: ev.types[0], name: "G4 ใหม่", priceSatang: 250 })).ok === true, "แก้ชื่อ");
    eq((await q<{ name: string; p: number }>(`SELECT name, "priceSatang" AS p FROM "TicketType" WHERE id = $1`, [ev.types[0]]))[0], { name: "G4 ใหม่", p: 250 }, "ค่า");
    eq((await audits("ticket.type.update", t0)).length, 1, "audit");
  });
  await st("G-5", "audit ทุกคำสั่งสำเร็จ: 1 แถว/คำสั่ง · actorType USER · actorId · unitId · ticket.session.create after มี eventId/created/skippedExisting/skippedCancelled/first/last · ไม่มีชื่อผู้ซื้อในแถวใด", async () => {
    needSetup(); needA2(); const ev = await fx("G5"); ok((await order(ctxA, ev.id, [[ev.types[0], 1]])).ok === true, "ขาย"); const t0 = new Date();
    const want: [string, string][] = [];
    const run = async (n: string, action: string, input: Rec) => { const r = await a2(n, as(), input); ok(r.ok === true, `${n}: ${fmt(r)}`); want.push([n, action]); };
    await run("createSessions", "ticket.session.create", { unitId: uA, eventId: ev.id, mode: "SLOTS", slots: [{ startsAt: addMin(START, 2 * 1440).toISOString() }, { startsAt: addMin(START, 3 * 1440).toISOString() }], capacity: null });
    await run("updateSession", "ticket.session.update", { unitId: uA, sessionId: ev.s, cutoffAt: addMin(START, -30).toISOString() });
    await run("setSessionStatus", "ticket.session.status", { unitId: uA, sessionId: ev.s, status: "CLOSED" });
    await run("setSessionCapacity", "ticket.session.capacity", { unitId: uA, sessionId: ev.s, capacity: 40 });
    await run("setTypeQuota", "ticket.quota.type", { unitId: uA, ticketTypeId: ev.types[0], sessionIds: [ev.s], quota: 25 });
    await run("setTypeDefaultQuota", "ticket.quota.typeDefault", { unitId: uA, ticketTypeId: ev.types[0], quota: 22, applyTo: "FUTURE_OPEN" });
    await run("setChannelQuotaAs", "ticket.quota.channel", { unitId: uA, sessionId: ev.s, ticketTypeId: null, channel: "WEB", quota: 5 });
    const bad: string[] = [];
    for (const [n, action] of want) { const rs = await audits(action, t0); if (rs.length !== 1 || rs[0].actorType !== "USER" || rs[0].actorId !== U.oa || rs[0].unitId !== uA) bad.push(`${n}: ${fmt(rs).slice(0, 120)}`); }
    eq(bad, [], "audit");
    const sc = asRec((await audits("ticket.session.create", t0))[0]?.after) ?? {}; eq(["created", "eventId", "first", "last", "skippedCancelled", "skippedExisting"].every((k) => k in sc), true, `after ${fmt(sc)}`);
    eq((asRec((await audits("ticket.quota.typeDefault", t0))[0]?.after) ?? {}).applyTo, "FUTURE_OPEN", "typeDefault after");
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND "createdAt" >= $2 AND (before::text LIKE '%ผู้ซื้อลับ%' OR after::text LIKE '%ผู้ซื้อลับ%')`, [tA, t0]))[0].n, 0, "PII");
  });
  // ORACLE-EDIT (มติผู้คุม MINOR-5 · รอบแก้ a2 @49e4fa4ed): รอบ CANCELLED ไม่เปิดกลับ ⇒ เส้นเปิดกลับของการซิงก์ใช้ ENDED → PUBLISHED (เดิม CANCELLED → PUBLISHED คาด OPEN)
  await st("G-6", "syncSingleSessionTx เขียน audit ticket.session.status: setEventStatus(ENDED, actorUserId) ⇒ USER · ไม่มี actor ⇒ SYSTEM actorId null · เปิดกลับ (PUBLISHED) ⇒ after.status OPEN · updateEvent(เวลา) ไม่เปลี่ยนสถานะ ⇒ ไม่มีแถว status", async () => {
    needSetup(); needA2(); const ev = await fx("G6"); const t0 = new Date();
    await svcFn("setEventStatus")(ctxA, ev.id, "ENDED", U.oa); await svcFn("setEventStatus")(ctxA, ev.id, "PUBLISHED");
    const rs = await audits("ticket.session.status", t0);
    eq(rs.map((r) => [r.actorType, r.actorId, asRec(r.after)?.status]), [["USER", U.oa, "CLOSED"], ["SYSTEM", null, "OPEN"]], "แถว");
    const t1 = new Date(); await svcFn("updateEvent")(ctxA, ev.id, { startAt: addMin(START, 30) }); eq((await audits("ticket.session.status", t1)).length, 0, "updateEvent เวลา");
  });
  await st("G-7", "audit อยู่ในธุรกรรมเดียว: คำสั่งที่ล้ม (CAPACITY_BELOW_SOLD · QUOTA_BELOW_SOLD · SESSION_HAS_ORDERS · VALIDATION) ⇒ ไม่มีแถว audit", async () => {
    needSetup(); needA2(); const ev = await fx("G7"); ok((await order(ctxA, ev.id, [[ev.types[0], 5]])).ok === true, "ขาย 5"); const t0 = new Date();
    codeR(await a2("setSessionCapacity", as(), { unitId: uA, sessionId: ev.s, capacity: 3 }), "CAPACITY_BELOW_SOLD", "capacity");
    codeR(await a2("setTypeQuota", as(), { unitId: uA, ticketTypeId: ev.types[0], sessionIds: [ev.s], quota: 2 }), "QUOTA_BELOW_SOLD", "typeQuota");
    codeR(await a2("setSessionStatus", as(), { unitId: uA, sessionId: ev.s, status: "CANCELLED" }), "SESSION_HAS_ORDERS", "cancel");
    codeR(await a2("updateSession", as(), { unitId: uA, sessionId: ev.s, startsAt: addMin(START, 60).toISOString() }), "SESSION_HAS_ORDERS", "move");
    eq(await auditCount(t0), 0, "audit");
  });
  await st("G-8", "audit อยู่ในธุรกรรมเดียวจริง: ตัวกระตุ้นแบบเลื่อนตรวจ (DEFERRABLE INITIALLY DEFERRED) บน TicketSession ของรอบนี้ทำให้ commit ของธุรกรรมคำสั่งล้ม ⇒ ต้องไม่มีแถว audit เหลือ (audit นอกธุรกรรมจะ commit แยกและค้างอยู่) · ความจุไม่เปลี่ยน", async () => {
    needSetup(); needA2(); const ev = await fx("G8"); const fn = `_qc_k12a2_fail_${STAMP}`, tg = `_qc_k12a2_trg_${STAMP}`;
    await pool.query(`CREATE OR REPLACE FUNCTION "${fn}"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'QC_AUDIT_COMMIT_FAIL'; END $$`);
    await pool.query(`CREATE CONSTRAINT TRIGGER "${tg}" AFTER UPDATE ON "TicketSession" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW WHEN (NEW.id = '${ev.s.replace(/'/g, "")}') EXECUTE FUNCTION "${fn}"()`);
    let r: Rec = {};
    try { r = await a2("setSessionCapacity", as(), { unitId: uA, sessionId: ev.s, capacity: 77 }); }
    finally { await pool.query(`DROP TRIGGER IF EXISTS "${tg}" ON "TicketSession"`).catch(() => undefined); await pool.query(`DROP FUNCTION IF EXISTS "${fn}"()`).catch(() => undefined); }
    ok(r.ok !== true, `ต้องไม่สำเร็จ ${fmt(r)}`);
    eq([(await sess(ev.s)).capacity, (await q<{ n: number }>(`SELECT count(*)::int n FROM "AuditLog" WHERE "targetId" = $1`, [ev.s]))[0].n], [null, 0], "ย้อนทั้งหมด");
  });
  await st("G-9", "createOrderAs บนอีเวนต์ที่ไม่มี/ของหน่วยอื่น ⇒ NOT_FOUND (ผู้คุมรับ · ตาราง §8.1.2) ไม่เขียน", async () => {
    needSetup(); needA2(); const ev = await fx("G9"); const o = await mkEvent({ tenantId: tA, unitId: uO }, "G9o", [{ name: "G9o", quota: 5 }]);
    for (const eventId of ["ไม่มีจริง", o.id]) codeR(await a2("createOrderAs", as(), { unitId: uA, eventId, buyerName: "x", lines: [{ ticketTypeId: ev.types[0], qty: 1 }] }), "NOT_FOUND", eventId);
    eq((await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketOrder" WHERE "eventId" = ANY($1::text[])`, [[ev.id, o.id]]))[0].n, 0, "ไม่เขียน");
  });
  groupLine("G");

  // ═══════════════ S. คำสั่งรอบ ═══════════════
  console.log("\n── S: createSessions · updateSession · setSessionStatus · setSessionCapacity · updateEvent ──");
  await st("S-1", "createSessions ชุด 370 ช่อง (มีอยู่ 68 · เคยยกเลิก 2) ⇒ created 300 · skippedExisting 68 · skippedCancelled 2 · แถว (type,\"*\") ของรอบใหม่เฉพาะประเภท active · quota = TicketType.quota · ยอด 0 · audit 1 แถว (first/last) · รันซ้ำ ⇒ created 0", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "S1", [{ name: "S1a", quota: 30 }, { name: "S1b", quota: 7 }]); await svcFn("deactivateTicketType")(ctxA, ev.types[1]);
    const ats = Array.from({ length: 370 }, (_, i) => addMin(START, (i + 1) * 60));
    await addSessions(ev, ats.slice(0, 68)); await addSessions(ev, ats.slice(68, 70), uA, "CANCELLED");
    const t0 = new Date(); const slots = ats.map((d) => ({ startsAt: d.toISOString() }));
    const r = await a2("createSessions", as(), { unitId: uA, eventId: ev.id, mode: "SLOTS", slots, capacity: null }); ok(r.ok === true, fmt(r));
    eq([asArr(r.created).length, asArr(r.skippedExisting).length, asArr(r.skippedCancelled).length], [300, 68, 2], "ผล");
    const news = asArr(r.created).map((x) => String(x.sessionId));
    eq((await q<{ n: number; bad: number }>(`SELECT count(*)::int n, count(*) FILTER (WHERE quota <> 30 OR sold <> 0 OR held <> 0)::int bad FROM "TicketChannelQuota" WHERE "sessionId" = ANY($1::text[]) AND channel = '*' AND "ticketTypeId" = $2`, [news, ev.types[0]]))[0], { n: 300, bad: 0 }, "แถว active");
    eq((await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketChannelQuota" WHERE "sessionId" = ANY($1::text[]) AND "ticketTypeId" = $2`, [news, ev.types[1]]))[0].n, 0, "ประเภท inactive ไม่สร้าง");
    const au = await audits("ticket.session.create", t0); eq(au.length, 1, "audit 1 แถว"); eq([asArr(asRec(au[0].after)?.created).length || asRec(au[0].after)?.created], [300], "audit created");
    const r2 = await a2("createSessions", as(), { unitId: uA, eventId: ev.id, mode: "SLOTS", slots, capacity: null }); eq([asArr(r2.created).length, asArr(r2.skippedExisting).length + asArr(r2.skippedCancelled).length], [0, 370], "รันซ้ำ");
    eq(await balance(ev.id), [], "สมดุล");
  });
  await st("S-2", "ปฏิเสธทั้งคำขอ: 501 ช่อง ⇒ VALIDATION TOO_MANY {n:501} · มีช่องในอดีต 1 ช่อง ⇒ PAST_SLOT · RULE ที่แตกได้ > 500 ⇒ TOO_MANY · ไม่สร้างอะไร", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "S2", [{ name: "S2", quota: 5 }]); const n0 = (await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketSession" WHERE "eventId" = $1`, [ev.id]))[0].n;
    const r1 = await a2("createSessions", as(), { unitId: uA, eventId: ev.id, mode: "SLOTS", slots: Array.from({ length: 501 }, (_, i) => ({ startsAt: addMin(START, (i + 1) * 30).toISOString() })), capacity: null }); vr(r1, "TOO_MANY", "501"); eq(asRec(r1.details)?.n, 501, "n");
    vr(await a2("createSessions", as(), { unitId: uA, eventId: ev.id, mode: "SLOTS", slots: [{ startsAt: addMin(START, 60).toISOString() }, { startsAt: new Date(Date.now() - 3600_000).toISOString() }], capacity: null }), "PAST_SLOT", "อดีต");
    vr(await a2("createSessions", as(), { unitId: uA, eventId: ev.id, mode: "RULE", from: thaiDate(addMin(START, 1440)), to: thaiDate(addMin(START, 1440 * 60)), weekdays: [1, 2, 3, 4, 5, 6, 7], times: ["08:00", "09:00", "10:00", "11:00", "12:00", "13:00", "14:00", "15:00", "16:00"], durationMin: 60, capacity: null }), "TOO_MANY", "RULE");
    eq((await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketSession" WHERE "eventId" = $1`, [ev.id]))[0].n, n0, "ไม่สร้าง");
  });
  await st("S-3", "RULE: from–to วันไทย รวมปลาย · weekdays (จันทร์=1) · times เวลาไทย ⇒ ช่องตรงตามคำนวณ (startsAt = วันไทย+เวลา −7 ชม.) · durationMin ⇒ endsAt", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "S3", [{ name: "S3", quota: 5 }]); const from = thaiDate(addMin(START, 2 * 1440)), to = thaiDate(addMin(START, 9 * 1440));
    const r = await a2("createSessions", as(), { unitId: uA, eventId: ev.id, mode: "RULE", from, to, weekdays: [1, 3], times: ["09:30", "14:00"], durationMin: 90, capacity: 50 }); ok(r.ok === true, fmt(r));
    const want: string[] = []; for (let d = new Date(`${from}T00:00:00Z`); d <= new Date(`${to}T00:00:00Z`); d = new Date(d.getTime() + DAY)) { const wd = d.getUTCDay() === 0 ? 7 : d.getUTCDay(); if (wd === 1 || wd === 3) for (const t of ["09:30", "14:00"]) want.push(new Date(`${d.toISOString().slice(0, 10)}T${t}:00+07:00`).toISOString()); }
    eq(asArr(r.created).map((x) => new Date(String(x.startsAt)).toISOString()).sort(), want.sort(), "ช่อง");
    const s = await sess(String(asArr(r.created)[0].sessionId)); eq([(s.endsAt as Date).getTime() - s.startsAt.getTime(), s.capacity, s.status], [90 * 60_000, 50, "OPEN"], "รอบ");
  });
  await st("S-4", "K11 (OC-3): WEB 25% · COUNTER 10% · capacity 120 ⇒ (null,WEB) 30 · (null,COUNTER) 12 · capacity null ⇒ ฐาน Σ quota (type,\"*\") (40+60=100 ⇒ 25/10) · กลุ่ม null ไม่สร้างแถว", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "S4", [{ name: "S4a", quota: 40 }, { name: "S4b", quota: 60 }]);
    const w = asRec(await (SET.mod?.setSettings as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U.oa }, { tenantId: tA }, [{ key: "ticket.channel.quotaPct", scope: "PRODUCT", scopeId: ev.id, value: { WEB: 25, COUNTER: 10, AGENT_PORTAL: null, OTA: null } }], { ackLegalWarn: true })) ?? {}; ok(w.ok === true, `ตั้ง K11 ${fmt(w)}`);
    const r1 = await a2("createSessions", as(), { unitId: uA, eventId: ev.id, mode: "SLOTS", slots: [{ startsAt: addMin(START, 1440).toISOString() }], capacity: 120 });
    const r2 = await a2("createSessions", as(), { unitId: uA, eventId: ev.id, mode: "SLOTS", slots: [{ startsAt: addMin(START, 2880).toISOString() }], capacity: null }); ok(r1.ok === true && r2.ok === true, fmt([r1, r2]));
    const g = async (sid: string) => Object.fromEntries((await q<{ channel: string; quota: number }>(`SELECT channel, quota FROM "TicketChannelQuota" WHERE "sessionId" = $1 AND "ticketTypeId" IS NULL ORDER BY channel`, [sid])).map((x) => [x.channel, x.quota]));
    eq([await g(String(asArr(r1.created)[0].sessionId)), await g(String(asArr(r2.created)[0].sessionId))], [{ COUNTER: 12, WEB: 30 }, { COUNTER: 10, WEB: 25 }], "แถวกลุ่ม");
  });
  await st("S-5", "MINOR-7: รอบใหม่ที่ startsAt = TicketEvent.startAt (รอบเริ่มต้นเดิมถูกเลื่อน) + ตั๋วเดิม sessionId NULL ⇒ แถว (type,\"*\") และยอดรอบ = I-1 (ไม่ใช่ 0) · สำเนาตรง", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "S5", [{ name: "S5", quota: 20 }]); await addSessions(ev, [addMin(START, 1440)]);
    await pool.query(`UPDATE "TicketSession" SET "startsAt" = $2, "localDate" = $3 WHERE id = $1`, [ev.s, addMin(START, 300), thaiDate(addMin(START, 300))]);
    const o = await insertRow("TicketOrder", { id: rid("o"), tenantId: tA, unitId: uA, eventId: ev.id, orderNo: `TO-S5-${hex(3)}`, buyerName: "เดิม", status: "PAID", totalSatang: 300, channel: "STAFF", updatedAt: new Date() });
    for (let i = 0; i < 3; i++) await insertRow("TicketAdmission", { id: rid("a"), tenantId: tA, unitId: uA, eventId: ev.id, orderId: o, ticketTypeId: ev.types[0], code: `TK-S5${hex(4)}`, priceSatang: 100, status: "VALID", updatedAt: new Date() });
    await pool.query(`UPDATE "TicketType" SET sold = sold + 3 WHERE id = $1`, [ev.types[0]]);
    const r = await a2("createSessions", as(), { unitId: uA, eventId: ev.id, mode: "SLOTS", slots: [{ startsAt: START.toISOString() }], capacity: null }); ok(r.ok === true, fmt(r));
    const sid = String(asArr(r.created)[0]?.sessionId); eq([(await star(sid, ev.types[0]))?.sold, (await sess(sid)).sold], [3, 3], "ยอด = I-1"); eq(await balance(ev.id), [], "สมดุล");
  });
  await st("S-6", "อีเวนต์ปิด/โหมด: ENDED ⇒ createSessions EVENT_CLOSED · archived ⇒ EVENT_CLOSED · saleMode OPEN_DATED (ORACLE-EDIT a3) ⇒ createSessions FORBIDDEN OPEN_DATED_NOT_ENABLED · updateSession cutoff นอกช่วง CUTOFF_OUTSIDE_WINDOW / ในช่วงผ่าน / endsAt null VALIDATION", async () => {
    needSetup(); needA2(); const sl = { mode: "SLOTS", slots: [{ startsAt: addMin(START, 1440).toISOString() }], capacity: null };
    const e1 = await mkEvent(ctxA, "S6a", []); await svcFn("setEventStatus")(ctxA, e1.id, "ENDED"); codeR(await a2("createSessions", as(), { unitId: uA, eventId: e1.id, ...sl }), "EVENT_CLOSED", "ENDED");
    const e2 = await mkEvent(ctxA, "S6b", []); await svcFn("archiveEvent")(ctxA, e2.id); codeR(await a2("createSessions", as(), { unitId: uA, eventId: e2.id, ...sl }), "EVENT_CLOSED", "archived");
    const e3 = await mkEvent(ctxA, "S6c", []); await pool.query(`UPDATE "TicketEvent" SET "saleMode" = 'OPEN_DATED' WHERE id = $1`, [e3.id]);
    // ORACLE-EDIT (ผู้เขียนข้อสอบ 19 ธ.ค. 2569 · ใบ K1.2 §8.2.6 "ORACLE-EDIT ที่คาด" · a3-1 ลงแล้ว): เดิม MODE_OPEN_DATED "จน a3-1" ⇒
    //   createSessions SLOTS บนอีเวนต์ OPEN_DATED (หน่วย uA สวิตช์ค่าเริ่มปิด) ⇒ FORBIDDEN reason OPEN_DATED_NOT_ENABLED · updateSession ไม่อ่านสวิตช์ (QA3-5):
    //   cutoffAt นอก (startsAt, endsAt] (START−10) ⇒ CUTOFF_OUTSIDE_WINDOW · ใน (START+60 · endsAt = START+120 ของรอบเริ่มต้น) ⇒ ผ่าน · endsAt null ⇒ VALIDATION (MINOR-7)
    const cs = await a2("createSessions", as(), { unitId: uA, eventId: e3.id, ...sl }); ok(cs.ok === false && cs.code === "FORBIDDEN" && (cs.reason ?? asRec(cs.details)?.reason) === "OPEN_DATED_NOT_ENABLED", `สร้าง: ต้อง FORBIDDEN OPEN_DATED_NOT_ENABLED ได้ ${fmt(cs)}`);
    vr(await a2("updateSession", as(), { unitId: uA, sessionId: e3.s, cutoffAt: addMin(START, -10).toISOString() }), "CUTOFF_OUTSIDE_WINDOW", "แก้ cutoff นอกช่วง");
    ok((await a2("updateSession", as(), { unitId: uA, sessionId: e3.s, cutoffAt: addMin(START, 60).toISOString() })).ok === true, "แก้ cutoff ในช่วง");
    codeR(await a2("updateSession", as(), { unitId: uA, sessionId: e3.s, endsAt: null }), "VALIDATION", "endsAt null");
  });
  await st("S-7", "updateSession: ชนรอบเดิม ⇒ SESSION_DUPLICATE {sessionId, startsAt, status} ของรอบเดิม · ยอด > 0 แก้เวลา ⇒ SESSION_HAS_ORDERS {sold,held,reserved} แต่แก้ cutoffAt ได้ · อดีต ⇒ PAST_SLOT · endsAt ≤ startsAt ⇒ END_BEFORE_START · cutoffAt > startsAt ⇒ CUTOFF_AFTER_START · รอบ CANCELLED ⇒ SESSION_CANCELLED", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "S7", [{ name: "S7", quota: 20 }]); const [s2, s3] = await addSessions(ev, [addMin(START, 1440), addMin(START, 2880)]);
    const d = await a2("updateSession", as(), { unitId: uA, sessionId: s2, startsAt: addMin(START, 2880).toISOString() }); codeR(d, "SESSION_DUPLICATE", "ชน");
    eq([asRec(d.details)?.sessionId, new Date(String(asRec(d.details)?.startsAt)).toISOString(), asRec(d.details)?.status], [s3, addMin(START, 2880).toISOString(), "OPEN"], "details");
    ok((await order(ctxA, ev.id, [[ev.types[0], 2]], { sessionId: s2 })).ok === true, "ขาย s2");
    const h = await a2("updateSession", as(), { unitId: uA, sessionId: s2, startsAt: addMin(START, 4000).toISOString() }); codeR(h, "SESSION_HAS_ORDERS", "มีคนซื้อ"); eq(asRec(h.details), { sold: 2, held: 0, reserved: 0 }, "details");
    ok((await a2("updateSession", as(), { unitId: uA, sessionId: s2, cutoffAt: addMin(START, 1440 - 30).toISOString() })).ok === true, "แก้ cutoff ได้");
    vr(await a2("updateSession", as(), { unitId: uA, sessionId: s3, startsAt: new Date(Date.now() - 3600_000).toISOString() }), "PAST_SLOT", "อดีต");
    vr(await a2("updateSession", as(), { unitId: uA, sessionId: s3, endsAt: addMin(START, 2870).toISOString() }), "END_BEFORE_START", "จบก่อนเริ่ม");
    vr(await a2("updateSession", as(), { unitId: uA, sessionId: s3, cutoffAt: addMin(START, 2890).toISOString() }), "CUTOFF_AFTER_START", "cutoff");
    await pool.query(`UPDATE "TicketSession" SET status = 'CANCELLED' WHERE id = $1`, [s3]); vr(await a2("updateSession", as(), { unitId: uA, sessionId: s3, cutoffAt: addMin(START, 2800).toISOString() }), "SESSION_CANCELLED", "ยกเลิกแล้ว");
  });
  await st("S-8", "updateSession รอบเริ่มต้นของอีเวนต์รอบเดียว ⇒ TicketEvent.startAt/endAt ตามในธุรกรรมเดียว (QA2-5) · อีเวนต์หลายรอบ ⇒ ไม่แตะ TicketEvent", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "S8", [{ name: "S8", quota: 5 }]); const ns = addMin(START, 600), ne = addMin(START, 700);
    ok((await a2("updateSession", as(), { unitId: uA, sessionId: ev.s, startsAt: ns.toISOString(), endsAt: ne.toISOString() })).ok === true, "แก้");
    const e = (await q<{ s: Date; e: Date }>(`SELECT "startAt" s, "endAt" e FROM "TicketEvent" WHERE id = $1`, [ev.id]))[0]; eq([e.s.toISOString(), e.e.toISOString(), (await sess(ev.s)).localDate], [ns.toISOString(), ne.toISOString(), thaiDate(ns)], "ซิงก์");
    const [s2] = await addSessions(ev, [addMin(START, 5000)]); ok((await a2("updateSession", as(), { unitId: uA, sessionId: s2, startsAt: addMin(START, 5100).toISOString() })).ok === true, "แก้รอบสอง");
    eq((await q<{ s: Date }>(`SELECT "startAt" s FROM "TicketEvent" WHERE id = $1`, [ev.id]))[0].s.toISOString(), ns.toISOString(), "หลายรอบไม่แตะ");
  });
  await st("S-9", "updateEvent(เวลา) อีเวนต์รอบเดียวที่มีคนซื้อ ⇒ throw Error(\"SESSION_HAS_ORDERS\") ไม่แก้อะไร (ปิด M-4) · แก้ชื่ออย่างเดียวยังได้ · ยอด 0 แก้เวลาได้", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "S9", [{ name: "S9", quota: 5 }]); ok((await order(ctxA, ev.id, [[ev.types[0], 1]])).ok === true, "ขาย");
    const r = await svc("updateEvent", ctxA, ev.id, { startAt: addMin(START, 60) }); eq([r.ok, r.e], ["THROW", "SESSION_HAS_ORDERS"], "ห้าม");
    eq([(await q<{ s: Date }>(`SELECT "startAt" s FROM "TicketEvent" WHERE id = $1`, [ev.id]))[0].s.toISOString(), (await sess(ev.s)).startsAt.toISOString()], [START.toISOString(), START.toISOString()], "ไม่เปลี่ยน");
    ok((await svc("updateEvent", ctxA, ev.id, { name: "S9 ใหม่" })).ok !== "THROW", "แก้ชื่อ");
    const e2 = await mkEvent(ctxA, "S9b", [{ name: "S9b", quota: 5 }]); ok((await svc("updateEvent", ctxA, e2.id, { startAt: addMin(START, 60) })).ok !== "THROW", "ยอด 0");
  });
  await st("S-10", "setSessionStatus: OPEN→CLOSED→OPEN ได้ · CANCELLED เมื่อยอด > 0 ⇒ SESSION_HAS_ORDERS · ยอด 0 ⇒ CANCELLED · CANCELLED ปลายทาง (กลับไม่ได้) · OPEN บนอีเวนต์ ENDED ⇒ EVENT_CLOSED", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "S10", [{ name: "S10", quota: 9 }]); const [s2] = await addSessions(ev, [addMin(START, 1440)]);
    for (const x of ["CLOSED", "OPEN"]) { ok((await a2("setSessionStatus", as(), { unitId: uA, sessionId: s2, status: x })).ok === true, x); eq((await sess(s2)).status, x, x); }
    ok((await order(ctxA, ev.id, [[ev.types[0], 1]], { sessionId: ev.s })).ok === true, "ขายรอบแรก"); codeR(await a2("setSessionStatus", as(), { unitId: uA, sessionId: ev.s, status: "CANCELLED" }), "SESSION_HAS_ORDERS", "มียอด");
    ok((await a2("setSessionStatus", as(), { unitId: uA, sessionId: s2, status: "CANCELLED" })).ok === true, "ยกเลิก");
    const back = await a2("setSessionStatus", as(), { unitId: uA, sessionId: s2, status: "OPEN" }); ok(back.ok === false, `ยกเลิกต้องปลายทาง ${fmt(back)}`); eq((await sess(s2)).status, "CANCELLED", "คงยกเลิก");
    const e2 = await mkEvent(ctxA, "S10b", [{ name: "S10b", quota: 9 }]); const [t2] = await addSessions(e2, [addMin(START, 1440)], uA, "CLOSED"); await pool.query(`UPDATE "TicketEvent" SET status = 'ENDED' WHERE id = $1`, [e2.id]);
    codeR(await a2("setSessionStatus", as(), { unitId: uA, sessionId: t2, status: "OPEN" }), "EVENT_CLOSED", "อีเวนต์ปิด");
  });
  await st("S-11", "setSessionCapacity: ต่ำกว่า sold+held+reserved ⇒ CAPACITY_BELOW_SOLD {sold, held, reserved} ตัวเลขจริง ไม่เขียน · เท่าพอดีได้ · null ได้", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "S11", [{ name: "S11", quota: 9 }]); ok((await order(ctxA, ev.id, [[ev.types[0], 3]])).ok === true, "ขาย");
    ok((await holdOf(sctx(), [line(ev.id, ev.s, [[ev.types[0], 2]])])).h.ok === true, "ถือ 2"); await pool.query(`UPDATE "TicketSession" SET reserved = 1 WHERE id = $1`, [ev.s]);
    const r = await a2("setSessionCapacity", as(), { unitId: uA, sessionId: ev.s, capacity: 5 }); codeR(r, "CAPACITY_BELOW_SOLD", "ต่ำ"); eq(asRec(r.details), { sold: 3, held: 2, reserved: 1 }, "details"); eq((await sess(ev.s)).capacity, null, "ไม่เขียน");
    ok((await a2("setSessionCapacity", as(), { unitId: uA, sessionId: ev.s, capacity: 6 })).ok === true, "พอดี"); ok((await a2("setSessionCapacity", as(), { unitId: uA, sessionId: ev.s, capacity: null })).ok === true, "null"); eq((await sess(ev.s)).capacity, null, "null");
  });
  groupLine("S");

  // ═══════════════ Q. โควตา ═══════════════
  console.log("\n── Q: setTypeQuota · setTypeDefaultQuota · updateTicketType{quota} ──");
  await st("Q-1", "setTypeQuota ทั้งหมดหรือไม่ทำ: 3 รอบ (รอบหนึ่งขาย 5) quota 3 ⇒ QUOTA_BELOW_SOLD {rows:[{sessionId,startsAt,ticketTypeId,group:null|\"*\",sold:5,held:0}], total:1} ไม่เขียนเลย · quota 6 ⇒ ทั้ง 3 รอบ · สร้างแถวที่ขาด · สำเนาตรง", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "Q1", [{ name: "Q1", quota: 9 }]); const [s2, s3] = await addSessions(ev, [addMin(START, 1440), addMin(START, 2880)]);
    await pool.query(`DELETE FROM "TicketChannelQuota" WHERE "sessionId" = $1`, [s3]); ok((await order(ctxA, ev.id, [[ev.types[0], 5]], { sessionId: s2 })).ok === true, "ขาย s2");
    const r = await a2("setTypeQuota", as(), { unitId: uA, ticketTypeId: ev.types[0], sessionIds: [ev.s, s2, s3], quota: 3 }); codeR(r, "QUOTA_BELOW_SOLD", "ต่ำ");
    const d = asRec(r.details) ?? {}; eq([asArr(d.rows).map((x) => [x.sessionId, x.ticketTypeId, x.sold, x.held]), d.total], [[[s2, ev.types[0], 5, 0]], 1], "details");
    eq([(await star(ev.s, ev.types[0])).quota, (await star(s2, ev.types[0])).quota, await star(s3, ev.types[0])], [9, 9, undefined], "ไม่เขียนเลย (รวมไม่สร้างแถว)");
    ok((await a2("setTypeQuota", as(), { unitId: uA, ticketTypeId: ev.types[0], sessionIds: [ev.s, s2, s3], quota: 6 })).ok === true, "6");
    eq([(await star(ev.s, ev.types[0])).quota, (await star(s2, ev.types[0])).quota, (await star(s3, ev.types[0]))?.quota], [6, 6, 6], "ทั้งชุด"); eq(await balance(ev.id), [], "สมดุล");
    codeR(await a2("setTypeQuota", as(), { unitId: uA, ticketTypeId: ev.types[0], sessionIds: [(await mkEvent(ctxA, "Q1o", [])).s], quota: 6 }), "NOT_FOUND", "รอบอีเวนต์อื่น");
  });
  await st("Q-2", "setTypeDefaultQuota NONE ⇒ เปลี่ยน TicketType.quota อย่างเดียว · FUTURE_OPEN ⇒ แถวของรอบไม่ยกเลิกที่ยังไม่เริ่ม (รวม CLOSED อนาคต) · ไม่แตะรอบที่เริ่มแล้ว/ยกเลิก · applied ตรง · ต่ำกว่าที่ขาย ⇒ QUOTA_BELOW_SOLD ไม่เขียนเลย (รวม TicketType.quota)", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "Q2", [{ name: "Q2", quota: 10 }]);
    const [past] = await addSessions(ev, [new Date(Date.now() - 2 * 3600_000)]); const [closed] = await addSessions(ev, [addMin(START, 1440)], uA, "CLOSED"); const [canc] = await addSessions(ev, [addMin(START, 2880)], uA, "CANCELLED"); const [open2] = await addSessions(ev, [addMin(START, 4320)]);
    ok((await a2("setTypeDefaultQuota", as(), { unitId: uA, ticketTypeId: ev.types[0], quota: 12, applyTo: "NONE" })).ok === true, "NONE");
    eq([(await q<{ quota: number }>(`SELECT quota FROM "TicketType" WHERE id = $1`, [ev.types[0]]))[0].quota, (await star(ev.s, ev.types[0])).quota], [12, 10], "NONE");
    const r = await a2("setTypeDefaultQuota", as(), { unitId: uA, ticketTypeId: ev.types[0], quota: 15, applyTo: "FUTURE_OPEN" }); ok(r.ok === true, fmt(r)); eq(r.applied, 3, "applied");
    eq(await Promise.all([ev.s, closed, open2, past, canc].map(async (x) => (await star(x, ev.types[0])).quota)), [15, 15, 15, 10, 10], "แถว");
    ok((await order(ctxA, ev.id, [[ev.types[0], 4]], { sessionId: open2 })).ok === true, "ขาย 4");
    const f = await a2("setTypeDefaultQuota", as(), { unitId: uA, ticketTypeId: ev.types[0], quota: 3, applyTo: "FUTURE_OPEN" }); codeR(f, "QUOTA_BELOW_SOLD", "ต่ำ");
    eq([(await q<{ quota: number }>(`SELECT quota FROM "TicketType" WHERE id = $1`, [ev.types[0]]))[0].quota, (await star(ev.s, ev.types[0])).quota], [15, 15], "ไม่เขียนเลย");
  });
  await st("Q-3", "setTypeDefaultQuota FUTURE_OPEN > 500 รอบ ⇒ VALIDATION TOO_MANY_SESSIONS {n:501, max:500} ไม่เขียน · 500 พอดีได้ (applied 500)", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "Q3", [{ name: "Q3", quota: 10 }]);
    await addSessions(ev, Array.from({ length: 499 }, (_, i) => addMin(START, (i + 1) * 30)));
    ok((await a2("setTypeDefaultQuota", as(), { unitId: uA, ticketTypeId: ev.types[0], quota: 11, applyTo: "FUTURE_OPEN" })).applied === 500, "500");
    await addSessions(ev, [addMin(START, 600 * 30)]);
    const r = await a2("setTypeDefaultQuota", as(), { unitId: uA, ticketTypeId: ev.types[0], quota: 12, applyTo: "FUTURE_OPEN" }); vr(r, "TOO_MANY_SESSIONS", "501"); eq([asRec(r.details)?.n, asRec(r.details)?.max], [501, 500], "details");
    eq((await q<{ quota: number }>(`SELECT quota FROM "TicketType" WHERE id = $1`, [ev.types[0]]))[0].quota, 11, "ไม่เขียน");
  });
  await st("Q-4", "updateTicketType{quota} เดิม: ผลเดิม (ทับทุกรอบไม่มีเงื่อนไข · ต่ำกว่าที่ขายได้) + ขอ E (ตัวขวางถือ E FOR NO KEY UPDATE ⇒ รอจริง · ปล่อยแล้วสำเร็จ) · สำเนาตรง", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "Q4", [{ name: "Q4", quota: 10 }]); await addSessions(ev, [addMin(START, 1440)]); ok((await order(ctxA, ev.id, [[ev.types[0], 4]])).ok !== "THROW", "ขาย");
    const b = await blocker(`SELECT 1 FROM "TicketEvent" WHERE id = $1 FOR NO KEY UPDATE`, [ev.id]); let w = { max: 0, direct: 0 }; let r: Rec = {};
    try { const p = svc("updateTicketType", ctxA, ev.types[0], { quota: 2 }); w = await waitWaiters(b.pid, 1, 6000); await b.release(); r = await withTimer(p, 30_000, "Q-4"); } finally { await b.release(); }
    ok(w.direct >= 1, "updateTicketType ไม่ขอ E"); ok(r.ok !== "THROW", fmt(r));
    eq((await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketChannelQuota" q JOIN "TicketSession" s ON s.id = q."sessionId" WHERE s."eventId" = $1 AND q.channel = '*' AND q.quota <> 2`, [ev.id]))[0].n, 0, "ทับทุกรอบ"); eq(await balance(ev.id), [], "สมดุล");
  });
  await st("Q-5", "ensureStarRowsManyTx = ผล ensureStarRowsTx ต่อรอบ: setTypeQuota บน 3 รอบที่ไม่มีแถว (มีตั๋วเดิมในรอบเริ่มต้น + hold ค้างรอบหนึ่ง) ⇒ แถว = I-1 · session = Σ · สำเนา = Σ(sold+held)", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "Q5", [{ name: "Q5", quota: 20 }]); const [s2, s3] = await addSessions(ev, [addMin(START, 1440), addMin(START, 2880)]);
    ok((await order(ctxA, ev.id, [[ev.types[0], 3]], { sessionId: ev.s })).ok === true, "ขายรอบเริ่มต้น"); // ORACLE-FIX r1: อีเวนต์ 3 รอบต้องส่ง sessionId (§8.1.3 · H-4) ok((await holdOf(sctx(), [line(ev.id, s2, [[ev.types[0], 2]])])).h.ok === true, "ถือ s2");
    const ty2 = await insertRow("TicketType", { id: rid("ty"), tenantId: tA, unitId: uA, eventId: ev.id, name: "Q5b", priceSatang: 100, quota: 9, sold: 0, sortOrder: 1, active: true, updatedAt: new Date() });
    const o = await insertRow("TicketOrder", { id: rid("o"), tenantId: tA, unitId: uA, eventId: ev.id, orderNo: `TO-Q5-${hex(3)}`, buyerName: "เดิม", status: "PAID", totalSatang: 0, channel: "STAFF", sessionId: ev.s, updatedAt: new Date() });
    for (let i = 0; i < 2; i++) await insertRow("TicketAdmission", { id: rid("a"), tenantId: tA, unitId: uA, eventId: ev.id, orderId: o, ticketTypeId: ty2, code: `TK-Q5${hex(4)}`, priceSatang: 0, status: "VALID", sessionId: ev.s, updatedAt: new Date() });
    ok((await a2("setTypeQuota", as(), { unitId: uA, ticketTypeId: ty2, sessionIds: [ev.s, s2, s3], quota: 9 })).ok === true, "setTypeQuota");
    eq([(await star(ev.s, ty2))?.sold, (await star(s2, ty2))?.sold, (await star(s3, ty2))?.sold], [2, 0, 0], "แถวใหม่"); eq(await balance(ev.id), [], "สมดุล (session/สำเนา)");
  });
  groupLine("Q");

  // ═══════════════ H. หนี้ a1 · เส้นเดิม · หน้าสาธารณะ ═══════════════
  console.log("\n── H: ด่าน si · reserveInTx · createOrderAs · createOrder เดิม · เลือกรอบ · หน้าสาธารณะ ──");
  await st("H-1", "si บนอีเวนต์ DRAFT / archived ⇒ hold · reserveInTx SLOT_CLOSED EVENT_NOT_PUBLISHED · ENDED คง EVENT_CLOSED · createOrder เดิมบน DRAFT ยังขายได้", async () => {
    needSetup(); needA2(); const d = await mkEvent(ctxA, "H1d", [{ name: "H1d", quota: 9 }], false); const a = await mkEvent(ctxA, "H1a", [{ name: "H1a", quota: 9 }]); await svcFn("archiveEvent")(ctxA, a.id);
    const e = await mkEvent(ctxA, "H1e", [{ name: "H1e", quota: 9 }]);
    for (const [ev, w] of [[d, "DRAFT"], [a, "archived"]] as const) { const h = await holdOf(sctx(), [line(ev.id, ev.s, [[ev.types[0], 1]])]); codeR(h.h, "SLOT_CLOSED", w); eq(asRec(h.h.details)?.reason, "EVENT_NOT_PUBLISHED", `${w} reason`); }
    await svcFn("setEventStatus")(ctxA, e.id, "ENDED"); const h3 = await holdOf(sctx(), [line(e.id, e.s, [[e.types[0], 1]])]); codeR(h3.h, "SLOT_CLOSED", "ENDED"); eq(asRec(h3.h.details)?.reason, "EVENT_CLOSED", "ENDED reason");
    ok((await order(ctxA, d.id, [[d.types[0], 1]])).ok === true, "createOrder บน DRAFT");
  });
  await st("H-2", "reserveInTx CONVERT ctx COUNTER บน hold LIFF ⇒ ล็อกแถวกลุ่ม WEB จริง (pg_locks: probe ระหว่างธุรกรรม = LOCKED) · rows ไม่ครบ (ขาดแถว WEB) ⇒ VALIDATION rows", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "H2", [{ name: "H2", quota: 9 }]);
    const web = await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uA, sessionId: ev.s, ticketTypeId: null, channel: "WEB", quota: 9, sold: 0, held: 0 });
    const h = await holdOf(sctx({ ch: "LIFF" }), [line(ev.id, ev.s, [[ev.types[0], 2]])]); ok(h.h.ok === true, fmt(h.h));
    const rows = asArr(await (sellable().capacityRowsOf as AnyFn).call(sellable(), sctx({ ch: "LIFF" }), { holdId: h.holdId })); ok(rows.some((r) => r.id === web), `rows ${fmt(rows)}`);
    const db = asRec((DBI.mod?.tenantDb as AnyFn)(ctxA)) ?? {}; let pr = ""; let res: Rec = {};
    await (db.$transaction as AnyFn).call(db, async (tx: unknown) => { res = asRec(await (sellable().reserveInTx as AnyFn).call(sellable(), tx, sctx({ ch: "COUNTER" }), rows, { op: "CONVERT", qtyPublic: 2, qtyAllot: 0, pax: [{ paxTypeId: ev.types[0], qty: 2 }] })) ?? {}; pr = await probe("TicketChannelQuota", web); }, { timeout: 30_000 });
    ok(res.ok === true, fmt(res)); eq(pr, "LOCKED", "แถว WEB ต้องถูกล็อก");
    let res2: Rec = {}; await (db.$transaction as AnyFn).call(db, async (tx: unknown) => { res2 = asRec(await (sellable().reserveInTx as AnyFn).call(sellable(), tx, sctx({ ch: "COUNTER" }), rows.filter((r) => r.id !== web).concat([{ layer: "1b", table: "TicketChannelQuota", id: rid("ghost"), sortKey: "z" }]), { op: "CONVERT", qtyPublic: 2, qtyAllot: 0, pax: [{ paxTypeId: ev.types[0], qty: 2 }] })) ?? {}; }, { timeout: 30_000 });
    codeR(res2, "VALIDATION", "rows ไม่ครบ");
  });
  await st("H-3", "createOrderAs: หน้าร้านไม่พอ (2 บรรทัด · บรรทัดสองล้ม) ⇒ code INSUFFICIENT_ALLOTMENT details {ticketTypeId, group:\"COUNTER\", left} ค่าก่อนเขียน · ความจุรอบ ⇒ {group:null, left} · สำเร็จรูปเดิม", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "H3", [{ name: "H3a", quota: 20 }, { name: "H3b", quota: 20 }]);
    await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uA, sessionId: ev.s, ticketTypeId: null, channel: "COUNTER", quota: 4, sold: 0, held: 0 });
    const inp = (lines: [string, number][]) => ({ unitId: uA, eventId: ev.id, buyerName: "ผู้ซื้อลับ K12A2", lines: lines.map(([ticketTypeId, qty]) => ({ ticketTypeId, qty })) });
    const r = await a2("createOrderAs", as("order"), inp([[ev.types[0], 2], [ev.types[1], 3]])); codeR(r, "INSUFFICIENT_ALLOTMENT", "หน้าร้าน"); eq(asRec(r.details), { ticketTypeId: ev.types[0], group: "COUNTER", left: 4 }, "details (ก่อนเขียน · ชั้นรวมใช้บรรทัดแรก)");
    await pool.query(`DELETE FROM "TicketChannelQuota" WHERE "sessionId" = $1 AND channel = 'COUNTER'`, [ev.s]); await pool.query(`UPDATE "TicketSession" SET capacity = 3 WHERE id = $1`, [ev.s]);
    const c = await a2("createOrderAs", as("order"), inp([[ev.types[0], 4]])); ok(c.ok === false, fmt(c)); eq([asRec(c.details)?.group, asRec(c.details)?.left], [null, 3], "ความจุ");
    const s = await a2("createOrderAs", as("order"), inp([[ev.types[0], 1]])); eq(Object.keys(s), ["ok", "orderId", "orderNo", "publicToken", "admissionCount", "totalSatang"], "รูปสำเร็จ");
  });
  await st("H-4", "createOrder เดิมรูปผลทุกไบต์ (เทียบ PC-3): ล้มเพราะเต็ม/หน้าร้าน/ความจุ ⇒ {ok,reason} สองคีย์ (ไม่มี code/details) · ปิดการขาย/กรุณาเลือกรอบ ⇒ ข้อความเดิม", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "H4", [{ name: "H4", quota: 2 }]);
    eq(await order(ctxA, ev.id, [[ev.types[0], 3]]), { ok: false, reason: 'ตั๋ว "H4" เต็มแล้ว' }, "เต็ม");
    await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uA, sessionId: ev.s, ticketTypeId: null, channel: "COUNTER", quota: 0, sold: 0, held: 0 }); eq(await order(ctxA, ev.id, [[ev.types[0], 1]]), { ok: false, reason: 'ตั๋ว "H4" เต็มแล้ว' }, "หน้าร้าน");
    await addSessions(ev, [addMin(START, 1440)]); eq(await order(ctxA, ev.id, [[ev.types[0], 1]]), { ok: false, reason: "กรุณาเลือกรอบ" }, "หลายรอบ");
  });
  await st("H-5", "A2-M3: createOrder ไม่ส่งรอบบนอีเวนต์ 2 รอบ (ยกเลิก 1) ⇒ ซื้อจริงสำเร็จบนรอบที่เหลือ · ยกเลิกทั้ง 2 ⇒ \"อีเวนต์นี้ปิดการขายแล้ว\"", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "H5", [{ name: "H5", quota: 9 }]); const [s2] = await addSessions(ev, [addMin(START, 1440)]);
    await pool.query(`UPDATE "TicketSession" SET status = 'CANCELLED' WHERE id = $1`, [ev.s]);
    const r = await order(ctxA, ev.id, [[ev.types[0], 2]]); ok(r.ok === true, fmt(r)); eq((await q<{ s: string }>(`SELECT "sessionId" s FROM "TicketOrder" WHERE id = $1`, [r.orderId]))[0].s, s2, "รอบที่เหลือ");
    const e2 = await mkEvent(ctxA, "H5b", [{ name: "H5b", quota: 9 }]); const [t2] = await addSessions(e2, [addMin(START, 1440)]); await pool.query(`UPDATE "TicketSession" SET status = 'CANCELLED' WHERE id = ANY($1::text[])`, [[e2.s, t2]]);
    eq(await order(ctxA, e2.id, [[e2.types[0], 1]]), { ok: false, reason: CLOSED_TXT }, "ยกเลิกทั้งคู่");
  });
  await st("H-6", "หน้าสาธารณะ: อีเวนต์ 2 รอบไม่ยกเลิก ⇒ ซ่อน (listPublicEvents + getPublicEvent null) · 2 รอบยกเลิก 1 ⇒ แสดง · OPEN_DATED ⇒ ซ่อน · 120 อีเวนต์ (30 ถูกซ่อน เริ่มก่อน) ⇒ ได้ 90 (กรองก่อน take)", async () => {
    needSetup(); needA2(); const ids: string[] = []; const hide = new Set<string>();
    for (let i = 0; i < 120; i++) { const e = asRec(await svcFn("createEvent")(ctxP, { name: `H6-${i}`, startAt: addMin(START, i) })) ?? {}; await svcFn("publishEvent")(ctxP, String(e.id)); ids.push(String(e.id)); }
    for (const id of ids.slice(0, 30)) { await pool.query(`INSERT INTO "TicketSession" (id, "tenantId", "unitId", "eventId", "startsAt", "localDate", status, sold, held, reserved, version, "updatedAt") VALUES ($1, $2, $3, $4, $5, $6, 'OPEN', 0, 0, 0, 0, now())`, [rid("s"), tA, uP, id, addMin(START, 9000), thaiDate(addMin(START, 9000))]); hide.add(id); }
    const shown = asArr(await svcFn("listPublicEvents")(tA, uP)).map((e) => String(e.id)); eq([shown.length, shown.filter((x) => hide.has(x)).length], [90, 0], "กรองก่อน take");
    ok((await svcFn("getPublicEvent")(tA, uP, ids[0])) === null, "getPublicEvent ซ่อน");
    await pool.query(`UPDATE "TicketSession" SET status = 'CANCELLED' WHERE "eventId" = $1 AND "startsAt" = $2`, [ids[1], addMin(START, 9000)]); ok((await svcFn("getPublicEvent")(tA, uP, ids[1])) !== null, "ยกเลิก 1 ⇒ แสดง");
    await pool.query(`UPDATE "TicketEvent" SET "saleMode" = 'OPEN_DATED' WHERE id = $1`, [ids[50]]); ok((await svcFn("getPublicEvent")(tA, uP, ids[50])) === null, "OPEN_DATED ซ่อน");
  });
  await st("H-7", "syncSingleSessionTx: อีเวนต์ 2 รอบยกเลิก 1 ⇒ setEventStatus(ENDED) ซิงก์รอบที่เหลือเป็น CLOSED ไม่แตะรอบ CANCELLED · ไม่ยกเลิก > 1 ⇒ ไม่ซิงก์", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "H7", [{ name: "H7", quota: 9 }]); const [s2] = await addSessions(ev, [addMin(START, 1440)], uA, "CANCELLED");
    await svcFn("setEventStatus")(ctxA, ev.id, "ENDED"); eq([(await sess(ev.s)).status, (await sess(s2)).status], ["CLOSED", "CANCELLED"], "ซิงก์");
    const e2 = await mkEvent(ctxA, "H7b", [{ name: "H7b", quota: 9 }]); const [t2] = await addSessions(e2, [addMin(START, 1440)]); await svcFn("setEventStatus")(ctxA, e2.id, "ENDED");
    eq([(await sess(e2.s)).status, (await sess(t2)).status], ["OPEN", "OPEN"], "หลายรอบไม่ซิงก์");
  });
  await st("H-8", "ด่าน sellable เหตุระดับอีเวนต์มาก่อนสถานะรอบ: อีเวนต์ ENDED/CANCELLED ⇒ SLOT_CLOSED EVENT_CLOSED · DRAFT/archived ⇒ SLOT_CLOSED EVENT_NOT_PUBLISHED (ทุกสถานะรอบ OPEN/CLOSED/CANCELLED) · PUBLISHED × CLOSED/CANCELLED ⇒ SLOT_CLOSED ไม่มี reason ระดับอีเวนต์ · PUBLISHED × OPEN ⇒ ถือได้", async () => {
    needSetup(); needA2(); const got: string[] = [], want: string[] = [];
    for (const evSt of ["PUBLISHED", "ENDED", "CANCELLED", "DRAFT", "ARCHIVED"]) {
      const ev = await mkEvent(ctxA, `H8${evSt}`, [{ name: `H8${evSt}`, quota: 30 }]); const [sc, sx] = await addSessions(ev, [addMin(START, 1440), addMin(START, 2880)]);
      const qs: Record<string, string> = {}; for (const s of [ev.s, sc, sx]) qs[s] = String(asRec((await sm("quote", sctx(), { lines: [line(ev.id, s, [[ev.types[0], 1]])] })).value)?.quoteId ?? "");
      await pool.query(`UPDATE "TicketSession" SET status = CASE id WHEN $2 THEN 'CLOSED' WHEN $3 THEN 'CANCELLED' ELSE status END WHERE "eventId" = $1`, [ev.id, sc, sx]);
      if (evSt === "ARCHIVED") await pool.query(`UPDATE "TicketEvent" SET "archivedAt" = now() WHERE id = $1`, [ev.id]); else await pool.query(`UPDATE "TicketEvent" SET status = $2::"TicketEventStatus" WHERE id = $1`, [ev.id, evSt]);
      for (const [s, sst] of [[ev.s, "OPEN"], [sc, "CLOSED"], [sx, "CANCELLED"]] as const) {
        const h = await sm("hold", sctx(), { quote: { lines: [line(ev.id, s, [[ev.types[0], 1]])] }, quoteId: qs[s], idempotencyKey: ikey() });
        const rsn = String(asRec(h.details)?.reason ?? "-"); got.push(`${evSt}×${sst}=${h.ok === true ? "OK" : `${h.code}/${/^EVENT_/.test(rsn) ? rsn : "-"}`}`);
        const ev2 = evSt === "ENDED" || evSt === "CANCELLED" ? "SLOT_CLOSED/EVENT_CLOSED" : evSt === "DRAFT" || evSt === "ARCHIVED" ? "SLOT_CLOSED/EVENT_NOT_PUBLISHED" : sst === "OPEN" ? "OK" : "SLOT_CLOSED/-";
        want.push(`${evSt}×${sst}=${ev2}`);
      }
    }
    eq(got, want, "ตาราง");
  });
  groupLine("H");

  // ═══════════════ X. ผู้รอล็อกจริง ═══════════════
  console.log("\n── X: ผู้รอล็อกจริง (pg_locks) · ไม่มี 40P01 ──");
  await st("X-1", "ผู้รอ 4: createSessions ∥ addTicketType (ทั้งคู่รอ E จริงที่ตัวขวาง) ⇒ ทั้งคู่สำเร็จ · ทุกรอบ (รวมรอบใหม่) มีแถว (type,\"*\") ของประเภทใหม่ · ไม่มี 40P01", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "X1", [{ name: "X1", quota: 9 }]);
    const b = await blocker(`SELECT 1 FROM "TicketEvent" WHERE id = $1 FOR NO KEY UPDATE`, [ev.id]); let rs: Rec[] = []; let w = { max: 0, direct: 0 };
    try { const ps = [a2("createSessions", as(), { unitId: uA, eventId: ev.id, mode: "SLOTS", slots: [{ startsAt: addMin(START, 1440).toISOString() }, { startsAt: addMin(START, 2880).toISOString() }], capacity: null }), svc("addTicketType", ctxA, ev.id, { name: "X1new", priceSatang: 1, quota: 4 })];
      w = await waitWaiters(b.pid, 2, 8000); await b.release(); rs = await withTimer(Promise.all(ps), 60_000, "X-1"); } finally { await b.release(); }
    ok(w.max >= 2, `ผู้รอ ${fmt(w)}`); ok(rs[0].ok === true && rs[1].ok !== "THROW" && !rs.some(isDeadlock), fmt(rs));
    eq((await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketSession" s WHERE s."eventId" = $1 AND NOT EXISTS (SELECT 1 FROM "TicketChannelQuota" q WHERE q."sessionId" = s.id AND q."ticketTypeId" = $2 AND q.channel = '*')`, [ev.id, rs[1].id]))[0].n, 0, "แถวครบทุกรอบ");
  });
  await st("X-2", "ผู้รอ 5: createSessions ∥ setTypeDefaultQuota(FUTURE_OPEN) และ ∥ updateTicketType{quota} ทั้งสองลำดับ (คิวที่ E · OC-2) ⇒ รอบใหม่ quota = ค่าสุดท้ายเสมอ", async () => {
    needSetup(); needA2(); const out: number[] = [];
    for (const [i, kind, createFirst] of [[0, "default", true], [1, "default", false], [2, "legacy", true], [3, "legacy", false]] as const) {
      const ev = await mkEvent(ctxA, `X2r${i}`, [{ name: `X2r${i}`, quota: 10 }]);
      const b = await blocker(`SELECT 1 FROM "TicketEvent" WHERE id = $1 FOR NO KEY UPDATE`, [ev.id]); let rs: Rec[] = []; let w1 = { max: 0, direct: 0 }, w2 = { max: 0, direct: 0 };
      const cs = () => a2("createSessions", as(), { unitId: uA, eventId: ev.id, mode: "SLOTS", slots: [{ startsAt: addMin(START, 1440 * (i + 1)).toISOString() }], capacity: null });
      const qq = () => (kind === "default" ? a2("setTypeDefaultQuota", as(), { unitId: uA, ticketTypeId: ev.types[0], quota: 17, applyTo: "FUTURE_OPEN" }) : svc("updateTicketType", ctxA, ev.types[0], { quota: 17 }));
      try { const p1 = createFirst ? cs() : qq(); w1 = await waitWaiters(b.pid, 1, 8000); const p2 = createFirst ? qq() : cs(); w2 = await waitWaiters(b.pid, 2, 8000); await b.release(); rs = await withTimer(Promise.all([p1, p2]), 60_000, "X-2"); } finally { await b.release(); }
      ok(w1.direct >= 1 && w2.max >= 2, `รอบ ${i} ผู้รอ ${fmt([w1, w2])}`); ok(!rs.some((r) => r.ok === "THROW" || isDeadlock(r) || r.ok === false), `รอบ ${i}: ${fmt(rs)}`);
      const created = asArr((createFirst ? rs[0] : rs[1]).created)[0]?.sessionId; out.push((await star(String(created), ev.types[0]))?.quota ?? -1);
    }
    eq(out, [17, 17, 17, 17], "ค่าสุดท้าย");
  });
  await st("X-3", "ผู้รอ 7: ลดความจุ ∥ ขายที่รอ 1a ทั้งสองลำดับ — ขายค้างหลัง 1a (ตัวขวาง TicketType) แล้ว setSessionCapacity รอ ⇒ ขายก่อน แล้วความจุตรวจยอดใหม่ · setSessionCapacity เข้าคิว 1a ก่อน ⇒ ขายเห็นความจุใหม่ (เต็ม) · ไม่มี 40P01 · สมดุล", async () => {
    needSetup(); needA2();
    const e1 = await mkEvent(ctxA, "X3a", [{ name: "X3a", quota: 9 }]); ok((await order(ctxA, e1.id, [[e1.types[0], 2]])).ok === true, "ขาย 2");
    const b1 = await blocker(`SELECT 1 FROM "TicketType" WHERE id = $1 FOR UPDATE`, [e1.types[0]]); let r1: Rec[] = []; let w = { max: 0, direct: 0 };
    try { const ps = order(ctxA, e1.id, [[e1.types[0], 1]]); await waitWaiters(b1.pid, 1, 8000); const pc = a2("setSessionCapacity", as(), { unitId: uA, sessionId: e1.s, capacity: 2 }); w = await waitWaiters(b1.pid, 2, 8000); await b1.release(); r1 = await withTimer(Promise.all([ps, pc]), 60_000, "X-3a"); } finally { await b1.release(); }
    ok(w.max >= 2, `ผู้รอ ${fmt(w)}`); ok(r1[0].ok === true, fmt(r1[0])); codeR(r1[1], "CAPACITY_BELOW_SOLD", "ขายก่อน"); eq(asRec(r1[1].details)?.sold, 3, "ยอดใหม่");
    const e2 = await mkEvent(ctxA, "X3b", [{ name: "X3b", quota: 9 }]); ok((await order(ctxA, e2.id, [[e2.types[0], 2]])).ok === true, "ขาย 2");
    const b2 = await blocker(`SELECT 1 FROM "TicketSession" WHERE id = $1 FOR UPDATE`, [e2.s]); let r2: Rec[] = []; let w2 = { max: 0, direct: 0 };
    try { const pc = a2("setSessionCapacity", as(), { unitId: uA, sessionId: e2.s, capacity: 2 }); await waitWaiters(b2.pid, 1, 8000); const ps = order(ctxA, e2.id, [[e2.types[0], 1]]); w2 = await waitWaiters(b2.pid, 2, 8000); await b2.release(); r2 = await withTimer(Promise.all([pc, ps]), 60_000, "X-3b"); } finally { await b2.release(); }
    ok(w2.max >= 2, `ผู้รอ ${fmt(w2)}`); ok(r2[0].ok === true, fmt(r2[0])); eq(r2[1], { ok: false, reason: 'ตั๋ว "X3b" เต็มแล้ว' }, "ความจุก่อน ⇒ ขายไม่ได้");
    eq([...(await balance(e1.id)), ...(await balance(e2.id))], [], "สมดุล");
  });
  await st("X-4", "ผู้รอ 8: ยกเลิกรอบ ∥ hold ทั้งสองลำดับ — hold ค้างหลัง 1a ⇒ hold สำเร็จ แล้วยกเลิกได้ SESSION_HAS_ORDERS · setSessionStatus(CANCELLED) เข้าคิวก่อน ⇒ ยกเลิกสำเร็จ แล้ว hold SLOT_CLOSED · ไม่มี 40P01", async () => {
    needSetup(); needA2();
    const e1 = await mkEvent(ctxA, "X4a", [{ name: "X4a", quota: 9 }]); const [s1] = await addSessions(e1, [addMin(START, 1440)]); const L1 = [line(e1.id, s1, [[e1.types[0], 1]])]; const qq1 = String(asRec((await sm("quote", sctx(), { lines: L1 })).value)?.quoteId);
    const b1 = await blocker(`SELECT 1 FROM "TicketType" WHERE id = $1 FOR UPDATE`, [e1.types[0]]); let r1: Rec[] = []; let w = { max: 0, direct: 0 };
    try { const ph = sm("hold", sctx(), { quote: { lines: L1 }, quoteId: qq1, idempotencyKey: ikey() }); await waitWaiters(b1.pid, 1, 8000); const pc = a2("setSessionStatus", as(), { unitId: uA, sessionId: s1, status: "CANCELLED" }); w = await waitWaiters(b1.pid, 2, 8000); await b1.release(); r1 = await withTimer(Promise.all([ph, pc]), 60_000, "X-4a"); } finally { await b1.release(); }
    ok(w.max >= 2, `ผู้รอ ${fmt(w)}`); ok(r1[0].ok === true, fmt(r1[0])); codeR(r1[1], "SESSION_HAS_ORDERS", "hold ก่อน");
    const e2 = await mkEvent(ctxA, "X4b", [{ name: "X4b", quota: 9 }]); const [s2] = await addSessions(e2, [addMin(START, 1440)]); const L2 = [line(e2.id, s2, [[e2.types[0], 1]])]; const qq2 = String(asRec((await sm("quote", sctx(), { lines: L2 })).value)?.quoteId);
    const b2 = await blocker(`SELECT 1 FROM "TicketSession" WHERE id = $1 FOR UPDATE`, [s2]); let r2: Rec[] = []; let w2 = { max: 0, direct: 0 };
    try { const pc = a2("setSessionStatus", as(), { unitId: uA, sessionId: s2, status: "CANCELLED" }); await waitWaiters(b2.pid, 1, 8000); const ph = sm("hold", sctx(), { quote: { lines: L2 }, quoteId: qq2, idempotencyKey: ikey() }); w2 = await waitWaiters(b2.pid, 2, 8000); await b2.release(); r2 = await withTimer(Promise.all([pc, ph]), 60_000, "X-4b"); } finally { await b2.release(); }
    ok(w2.max >= 2, `ผู้รอ ${fmt(w2)}`); ok(r2[0].ok === true, fmt(r2[0])); codeR(r2[1], "SLOT_CLOSED", "ยกเลิกก่อน");
    eq([...(await balance(e1.id)), ...(await balance(e2.id))], [], "สมดุล");
  });
  await st("X-5", "ผู้รอ 13: ขายประเภทเดียวบนรอบ S1 ∥ S2 (ทั้งคู่รอ 1b′ ที่ตัวขวาง TicketType) ⇒ สำเร็จทั้งคู่ · สำเนา = Σ · setTypeQuota(ชุด S1) ∥ si confirm บนรอบ S0 นอกชุด (ทั้งคู่รอ TicketType) ⇒ ไม่มี 40P01", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "X5", [{ name: "X5", quota: 9 }]); const [s1, s2] = await addSessions(ev, [addMin(START, 1440), addMin(START, 2880)]);
    const b = await blocker(`SELECT 1 FROM "TicketType" WHERE id = $1 FOR UPDATE`, [ev.types[0]]); let rs: Rec[] = []; let w = { max: 0, direct: 0 };
    try { const ps = [order(ctxA, ev.id, [[ev.types[0], 1]], { sessionId: s1 }), order(ctxA, ev.id, [[ev.types[0], 2]], { sessionId: s2 })]; w = await waitWaiters(b.pid, 2, 8000); await b.release(); rs = await withTimer(Promise.all(ps), 60_000, "X-5a"); } finally { await b.release(); }
    ok(w.max >= 2 && rs.every((r) => r.ok === true), fmt([w, rs])); eq(await balance(ev.id), [], "สำเนา = Σ");
    const h = await holdOf(sctx(), [line(ev.id, ev.s, [[ev.types[0], 1]])]); ok(h.h.ok === true, fmt(h.h));
    const b2 = await blocker(`SELECT 1 FROM "TicketType" WHERE id = $1 FOR UPDATE`, [ev.types[0]]); let r2: Rec[] = []; let w2 = { max: 0, direct: 0 };
    try { const ps = [a2("setTypeQuota", as(), { unitId: uA, ticketTypeId: ev.types[0], sessionIds: [s1], quota: 8 }), sm("confirm", sctx(), { holdIds: [h.holdId], idempotencyKey: ikey(), quoteId: h.quoteId, booker: { name: "ผู้จอง" }, pay: { method: "PAY_NOW" } })]; w2 = await waitWaiters(b2.pid, 2, 8000); await b2.release(); r2 = await withTimer(Promise.all(ps), 60_000, "X-5b"); } finally { await b2.release(); }
    ok(w2.max >= 2, `ผู้รอ ${fmt(w2)}`); ok(r2.every((r) => r.ok === true) && !r2.some(isDeadlock), fmt(r2)); eq(await balance(ev.id), [], "สมดุล");
  });
  await st("X-6", "createSessions ถือ E ไม่ล็อก 1a รอบเดิม: ตัวขวางถือ E (แทน createSessions ที่ค้างหลัง E) ⇒ createOrder บนรอบเดิมไม่รอ (สำเร็จใน 6 วิ) · createSessions เองรอ E จริง (ตัวควบคุม)", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "X6", [{ name: "X6", quota: 9 }]);
    const b = await blocker(`SELECT 1 FROM "TicketEvent" WHERE id = $1 FOR NO KEY UPDATE`, [ev.id]); let r: Rec = {}; let w = { max: 0, direct: 0 }; let pc: Promise<Rec> | null = null;
    try { r = await withTimer(order(ctxA, ev.id, [[ev.types[0], 1]]), 6000, "createOrder ถูก E ขวาง"); pc = a2("createSessions", as(), { unitId: uA, eventId: ev.id, mode: "SLOTS", slots: [{ startsAt: addMin(START, 1440).toISOString() }], capacity: null }); w = await waitWaiters(b.pid, 1, 6000); } finally { await b.release(); }
    ok(r.ok === true, fmt(r)); ok(w.direct >= 1, "createSessions ไม่ขอ E"); ok((await (pc as Promise<Rec>)).ok === true, "createSessions หลังปล่อย");
  });
  await st("X-7", "updateSession ∥ createOrder ทั้งสองลำดับ: ขายค้างหลัง 1a ⇒ updateSession(เวลา) รอแล้วได้ SESSION_HAS_ORDERS · updateSession เข้าคิว 1a ก่อน ⇒ เลื่อนสำเร็จ แล้วขายสำเร็จบนรอบที่เลื่อน · ไม่มี 40P01", async () => {
    needSetup(); needA2();
    const e1 = await mkEvent(ctxA, "X7a", [{ name: "X7a", quota: 9 }]); const [s1] = await addSessions(e1, [addMin(START, 1440)]);
    const b1 = await blocker(`SELECT 1 FROM "TicketType" WHERE id = $1 FOR UPDATE`, [e1.types[0]]); let r1: Rec[] = []; let w = { max: 0, direct: 0 };
    try { const ps = order(ctxA, e1.id, [[e1.types[0], 1]], { sessionId: s1 }); await waitWaiters(b1.pid, 1, 8000); const pu = a2("updateSession", as(), { unitId: uA, sessionId: s1, startsAt: addMin(START, 1500).toISOString() }); w = await waitWaiters(b1.pid, 2, 8000); await b1.release(); r1 = await withTimer(Promise.all([ps, pu]), 60_000, "X-7a"); } finally { await b1.release(); }
    ok(w.max >= 2 && r1[0].ok === true, fmt([w, r1[0]])); codeR(r1[1], "SESSION_HAS_ORDERS", "ขายก่อน");
    const e2 = await mkEvent(ctxA, "X7b", [{ name: "X7b", quota: 9 }]); const [s2] = await addSessions(e2, [addMin(START, 1440)]);
    const b2 = await blocker(`SELECT 1 FROM "TicketSession" WHERE id = $1 FOR UPDATE`, [s2]); let r2: Rec[] = []; let w2 = { max: 0, direct: 0 };
    try { const pu = a2("updateSession", as(), { unitId: uA, sessionId: s2, startsAt: addMin(START, 1500).toISOString() }); await waitWaiters(b2.pid, 1, 8000); const ps = order(ctxA, e2.id, [[e2.types[0], 1]], { sessionId: s2 }); w2 = await waitWaiters(b2.pid, 2, 8000); await b2.release(); r2 = await withTimer(Promise.all([pu, ps]), 60_000, "X-7b"); } finally { await b2.release(); }
    ok(w2.max >= 2 && r2.every((r) => r.ok === true), fmt([w2, r2])); eq((await sess(s2)).startsAt.toISOString(), addMin(START, 1500).toISOString(), "เลื่อนแล้ว");
  });
  await st("X-8", "setTypeDefaultQuota(FUTURE_OPEN · 500 รอบ) ∥ ขายบนรอบในชุด (ตัวขวางที่รอบกลางชุด · ผู้รอจริงทั้งคู่) ⇒ applied 500 · ผู้ขายสำเร็จหลังปล่อยหรือ BUSY · ไม่มี 40P01 · สมดุล", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "X8", [{ name: "X8", quota: 10 }]); const ss = await addSessions(ev, Array.from({ length: 499 }, (_, i) => addMin(START, (i + 1) * 30)));
    const mid = [...ss].sort()[250];
    const b = await blocker(`SELECT 1 FROM "TicketSession" WHERE id = $1 FOR UPDATE`, [mid]); let rs: Rec[] = []; let w = { max: 0, direct: 0 };
    try { const pq = a2("setTypeDefaultQuota", as(), { unitId: uA, ticketTypeId: ev.types[0], quota: 14, applyTo: "FUTURE_OPEN" }); await waitWaiters(b.pid, 1, 8000); const ps = order(ctxA, ev.id, [[ev.types[0], 2]], { sessionId: mid }); w = await waitWaiters(b.pid, 2, 8000); await b.release(); rs = await withTimer(Promise.all([pq, ps]), 120_000, "X-8"); } finally { await b.release(); }
    ok(w.max >= 2, `ผู้รอ ${fmt(w)}`); ok(!rs.some(isDeadlock), fmt(rs)); eq(rs[0].applied, 500, "applied");
    ok(rs[1].ok === true || /BUSY/.test(fmt(rs[1])), `ผู้ขาย ${fmt(rs[1])}`); eq(await balance(ev.id), [], "สมดุล");
  });
  await st("X-9", "updateEvent(เวลา) ∥ createOrder อีเวนต์รอบเดียว: ขายค้างหลัง 1a ⇒ updateEvent รอ (ถือ E) แล้ว throw SESSION_HAS_ORDERS · เวลาไม่เปลี่ยน · ไม่มี 40P01", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "X9", [{ name: "X9", quota: 9 }]);
    const b = await blocker(`SELECT 1 FROM "TicketType" WHERE id = $1 FOR UPDATE`, [ev.types[0]]); let rs: Rec[] = []; let w = { max: 0, direct: 0 }; let pe = "";
    try { const ps = order(ctxA, ev.id, [[ev.types[0], 1]]); await waitWaiters(b.pid, 1, 8000); const pu = svc("updateEvent", ctxA, ev.id, { startAt: addMin(START, 60) }); w = await waitWaiters(b.pid, 2, 8000); pe = await probe("TicketEvent", ev.id, "FOR UPDATE"); await b.release(); rs = await withTimer(Promise.all([ps, pu]), 60_000, "X-9"); } finally { await b.release(); }
    ok(w.max >= 2 && pe === "LOCKED", `ผู้รอ/E ${fmt([w, pe])}`); ok(rs[0].ok === true, fmt(rs[0])); eq([rs[1].ok, rs[1].e], ["THROW", "SESSION_HAS_ORDERS"], "updateEvent");
    eq((await q<{ s: Date }>(`SELECT "startAt" s FROM "TicketEvent" WHERE id = $1`, [ev.id]))[0].s.toISOString(), START.toISOString(), "ไม่เปลี่ยน");
  });
  await st("X-10", "setTypeQuota (ล็อก TicketType ทุกครั้ง) ∥ ขายหลายประเภทบนรอบเดียว (ตัวขวางที่รอบ · ผู้รอ ≥ 4) ⇒ ไม่มี 40P01 · ทุกคำสั่งสำเร็จ · quota ใหม่ · สมดุล", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "X10", [{ name: "X10a", quota: 20 }, { name: "X10b", quota: 20 }]);
    const b = await blocker(`SELECT 1 FROM "TicketSession" WHERE id = $1 FOR UPDATE`, [ev.s]); let rs: Rec[] = []; let w = { max: 0, direct: 0 };
    try { const ps = [a2("setTypeQuota", as(), { unitId: uA, ticketTypeId: ev.types[0], sessionIds: [ev.s], quota: 15 }), order(ctxA, ev.id, [[ev.types[0], 1]]), order(ctxA, ev.id, [[ev.types[1], 2]]), order(ctxA, ev.id, [[ev.types[0], 1], [ev.types[1], 1]]), a2("setTypeQuota", as(), { unitId: uA, ticketTypeId: ev.types[1], sessionIds: [ev.s], quota: 16 })];
      w = await waitWaiters(b.pid, 4, 8000); await b.release(); rs = await withTimer(Promise.all(ps), 60_000, "X-10"); } finally { await b.release(); }
    ok(w.max >= 4, `ผู้รอ ${fmt(w)}`); eq(rs.filter((r) => r.ok !== true).map(fmt), [], "ผล");
    eq([(await star(ev.s, ev.types[0])).quota, (await star(ev.s, ev.types[1])).quota], [15, 16], "quota"); eq(await balance(ev.id), [], "สมดุล");
  });
  await st("X-11", "คำสั่ง a2 รอชั้น 1a เกิน 5 วิ (ตัวขวางถือรอบ ~6.5 วิ · ผู้รอจริง) ⇒ setSessionCapacity · setTypeQuota · updateSession(cutoff) · setSessionStatus คืน {ok:false, code:\"BUSY\"} ไม่ throw ดิบ · ไม่เขียน · ไม่ audit", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "X11", [{ name: "X11", quota: 20 }]); const before = await snapEv(ev); const t0 = new Date();
    const b = await blocker(`SELECT 1 FROM "TicketSession" WHERE id = $1 FOR UPDATE`, [ev.s]); let rs: Rec[] = []; let w = { max: 0, direct: 0 };
    try { const ps = [a2("setSessionCapacity", as(), { unitId: uA, sessionId: ev.s, capacity: 50 }), a2("setTypeQuota", as(), { unitId: uA, ticketTypeId: ev.types[0], sessionIds: [ev.s], quota: 9 }),
        a2("updateSession", as(), { unitId: uA, sessionId: ev.s, cutoffAt: addMin(START, -20).toISOString() }), a2("setSessionStatus", as(), { unitId: uA, sessionId: ev.s, status: "CLOSED" })];
      w = await waitWaiters(b.pid, 1, 4000); rs = await withTimer(Promise.all(ps), 40_000, "X-11"); } finally { await b.release("ROLLBACK"); }
    ok(w.direct >= 1, `ผู้รอ ${fmt(w)}`); eq(rs.map((r) => r.code), ["BUSY", "BUSY", "BUSY", "BUSY"], `BUSY ${fmt(rs)}`);
    eq(await snapEv(ev), before, "ไม่เขียน"); eq(await auditCount(t0), 0, "audit");
  });
  groupLine("X");

  // ═══════════════ R. รอบแก้ของผู้สร้าง @49e4fa4ed (MINOR-1..5 · MINOR-10) — ข้อสอบอิสระ ═══════════════
  console.log("\n── R: รอบแก้ (เปิดกลับ · markPaid · K11 ฐาน 0 · createOrderAs zod/BUSY/ย้อนทั้งธุรกรรม · updateEvent ชนรอบยกเลิก · หน้าสาธารณะ) ──");
  const setSt = (sessionId: string, status: string, u = "oa") => a2("setSessionStatus", as(u), { unitId: uA, sessionId, status });
  const evSt = (id: string, status: string, actor?: string) => svcFn("setEventStatus")(ctxA, id, status, actor);
  type QFn = (sql: string, params: unknown[]) => Promise<Rec[]>;
  const poolQ: QFn = (sql, params) => q(sql, params);
  /** ภาพรวมทุกที่ที่การขายเขียน: รอบ · แถวโควตา · สำเนา · ออเดอร์ · ตั๋วรายใบ · เลข TO (SellCounter) · บิล POS · audit */
  const snapW = async (eventId: string, qf: QFn = poolQ) => JSON.stringify([
    await qf(`SELECT id, status, sold, held, reserved FROM "TicketSession" WHERE "eventId" = $1 ORDER BY id`, [eventId]),
    await qf(`SELECT q.id, q."ticketTypeId", q.channel, q.quota, q.sold, q.held FROM "TicketChannelQuota" q WHERE q."sessionId" IN (SELECT id FROM "TicketSession" WHERE "eventId" = $1) ORDER BY q.id`, [eventId]),
    await qf(`SELECT id, sold, active FROM "TicketType" WHERE "eventId" = $1 ORDER BY id`, [eventId]),
    await qf(`SELECT count(*)::int n FROM "TicketOrder" WHERE "eventId" = $1`, [eventId]),
    await qf(`SELECT count(*)::int n FROM "TicketAdmission" WHERE "eventId" = $1`, [eventId]),
    await qf(`SELECT series, period, seq FROM "SellCounter" WHERE $1::text IS NOT NULL AND "tenantId" = $2 AND "series" = $3 ORDER BY period`, [eventId, tA, `TO:${uA}`]),
    await qf(`SELECT count(*)::int n FROM "PosSale" WHERE "tenantId" = $2 AND $1::text IS NOT NULL`, [eventId, tA]),
    await qf(`SELECT count(*)::int n FROM "AuditLog" WHERE "tenantId" = $2 AND action LIKE 'ticket.%' AND $1::text IS NOT NULL`, [eventId, tA]),
  ]);
  /** ตัวควบคุมบวก: แกนเดียวกันผ่าน createOrder เดิมบน client ที่ไม่มี $transaction (แกนไม่เปิด savepoint) ⇒ ภาพในธุรกรรมต่างจากก่อน = มีการเขียนบางส่วนจริงก่อนจุดล้ม · แล้วย้อนทิ้ง */
  const partialInTx = async (eventId: string, input: Rec): Promise<{ r: string; inside: string }> => {
    const pr = prisma as { $transaction: (fn: (tx: Rec) => Promise<unknown>) => Promise<unknown> }; let out = { r: "", inside: "" };
    await pr.$transaction(async (tx) => {
      // Prisma 7 + adapter-pg: $transaction ซ้อนใน tx = SAVEPOINT (แกนย้อนเองที่จุดล้ม) ⇒ ซ่อน $transaction ให้แกนเขียนตรงลง tx ของเรา เพื่อเห็นการเขียนก่อนจุดล้ม
      const bare = new Proxy(tx, { has: (t, p) => p !== "$transaction" && p in t, get: (t, p) => (p === "$transaction" ? undefined : Reflect.get(t, p)) });
      const r = await svcFn("createOrder")(ctxA, input, bare);
      const qf: QFn = (sql, params) => (tx.$queryRawUnsafe as (s: string, ...p: unknown[]) => Promise<Rec[]>)(sql, ...params);
      out = { r: fmt(r), inside: await snapW(eventId, qf) }; throw new Error("QC_PARTIAL_ROLLBACK");
    }).catch((e) => { if (errMsg(e) !== "QC_PARTIAL_ROLLBACK") throw e; });
    return out;
  };
  const asIn = (eventId: string, lines: [string, number][], extra: Rec = {}) => ({ unitId: uA, eventId, buyerName: "ผู้ซื้อลับ K12A2", lines: lines.map(([ticketTypeId, qty]) => ({ ticketTypeId, qty })), ...extra });

  await st("R-1", "MINOR-5 เปิดกลับ: ร้านปิดรอบเอง → ENDED → PUBLISHED ⇒ คง CLOSED · ร้านยกเลิกรอบ → DRAFT → PUBLISHED ⇒ คง CANCELLED · อีเวนต์ CANCELLED (ซิงก์) → PUBLISHED ⇒ คง CANCELLED + ขายไม่ได้ (createOrder/createOrderAs/hold) · ร้านปิดแล้วเปิดเอง → ENDED → PUBLISHED ⇒ OPEN · CLOSED ไม่มี audit ⇒ OPEN · audit ซิงก์ after {status, eventId, via:\"event\"} before {status}", async () => {
    needSetup(); needA2(); const got: Rec = {};
    // (ก) ร้านปิดเอง
    const a = await fx("R1a"); ok((await setSt(a.s, "CLOSED")).ok === true, "ร้านปิด"); await evSt(a.id, "ENDED", U.oa); await evSt(a.id, "PUBLISHED"); got.shopClosed = (await sess(a.s)).status;
    // (ข) ร้านยกเลิกเอง (ยอด 0)
    const b = await fx("R1b"); ok((await setSt(b.s, "CANCELLED")).ok === true, "ร้านยกเลิก"); await evSt(b.id, "DRAFT"); await evSt(b.id, "PUBLISHED"); got.shopCancelled = (await sess(b.s)).status;
    // (ค) อีเวนต์ CANCELLED ซิงก์ → PUBLISHED
    const c = await fx("R1c"); await evSt(c.id, "CANCELLED", U.oa); eq((await sess(c.s)).status, "CANCELLED", "ซิงก์ยกเลิก"); await evSt(c.id, "PUBLISHED"); got.eventCancelled = (await sess(c.s)).status;
    const ord = await order(ctxA, c.id, [[c.types[0], 1]]); const oas = await a2("createOrderAs", as(), asIn(c.id, [[c.types[0], 1]]));
    const hq = await sm("quote", sctx(), { lines: [line(c.id, c.s, [[c.types[0], 1]])] }); const hh = await sm("hold", sctx(), { quote: { lines: [line(c.id, c.s, [[c.types[0], 1]])] }, quoteId: String(asRec(hq.value)?.quoteId ?? ""), idempotencyKey: ikey() });
    got.cSell = [ord.ok, oas.ok === false ? oas.code : oas.ok, hh.ok === true ? "OK" : hh.code, (await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketOrder" WHERE "eventId" = $1`, [c.id]))[0].n];
    // (ง) ร้านปิดแล้วเปิดเอง
    const d = await fx("R1d"); ok((await setSt(d.s, "CLOSED")).ok === true && (await setSt(d.s, "OPEN")).ok === true, "ปิด/เปิดเอง"); const td = new Date();
    await evSt(d.id, "ENDED", U.oa); eq((await sess(d.s)).status, "CLOSED", "ENDED ซิงก์ปิด"); await evSt(d.id, "PUBLISHED"); got.shopReopened = (await sess(d.s)).status;
    const ad = (await audits("ticket.session.status", td)).filter((r) => r.targetId === d.s).map((r) => [r.actorType, r.actorId, r.after, r.before]);
    eq(ad, [["USER", U.oa, { status: "CLOSED", eventId: d.id, via: "event" }, { status: "OPEN" }], ["SYSTEM", null, { status: "OPEN", eventId: d.id, via: "event" }, { status: "CLOSED" }]], "audit ซิงก์ (ง)");
    // (จ) CLOSED โดยไม่มี audit (ข้อมูลก่อน a2)
    const e = await fx("R1e"); await pool.query(`UPDATE "TicketSession" SET status = 'CLOSED' WHERE id = $1`, [e.s]); await evSt(e.id, "PUBLISHED"); got.noAudit = (await sess(e.s)).status;
    eq(got, { shopClosed: "CLOSED", shopCancelled: "CANCELLED", eventCancelled: "CANCELLED", cSell: [false, "EVENT_CLOSED", "SLOT_CLOSED", 0], shopReopened: "OPEN", noAudit: "OPEN" }, "ตาราง");
    ok(asRec(ord) && ord.reason === CLOSED_TXT, `createOrder เดิมต้องข้อความปิด ${fmt(ord)}`);
  });
  await st("R-2", "MINOR-5 หลายรอบ: อีเวนต์ 2 รอบ (ยกเลิก 1) ⇒ ENDED → PUBLISHED เปิดเฉพาะรอบที่การซิงก์ปิด · รอบยกเลิกคงเดิม · อีเวนต์ 3 รอบ (ร้านปิด 1 · ยกเลิก 1) ⇒ ร้านปิด (ผ่านคำสั่ง) แล้ว ENDED → PUBLISHED รอบที่ร้านปิดคง CLOSED · อีเวนต์ 2 รอบไม่ยกเลิก (ไม่ซิงก์) รอบร้านปิดคง CLOSED", async () => {
    needSetup(); needA2();
    const a = await fx("R2a"); const [ax] = await addSessions(a, [addMin(START, 1440)], uA, "CANCELLED");
    await evSt(a.id, "ENDED"); const mid = [(await sess(a.s)).status, (await sess(ax)).status]; await evSt(a.id, "PUBLISHED");
    eq([mid, [(await sess(a.s)).status, (await sess(ax)).status]], [["CLOSED", "CANCELLED"], ["OPEN", "CANCELLED"]], "ซิงก์ปิด ⇒ เปิดกลับ");
    const b = await fx("R2b"); const [bx] = await addSessions(b, [addMin(START, 1440)], uA, "CANCELLED");
    ok((await setSt(b.s, "CLOSED")).ok === true, "ร้านปิด"); await evSt(b.id, "ENDED"); await evSt(b.id, "PUBLISHED");
    eq([(await sess(b.s)).status, (await sess(bx)).status], ["CLOSED", "CANCELLED"], "ร้านปิดคงปิด (อีเวนต์ซิงก์ได้)");
    const c = await fx("R2c"); const [c2] = await addSessions(c, [addMin(START, 1440)]);
    ok((await setSt(c2, "CLOSED")).ok === true, "ร้านปิดรอบสอง"); await evSt(c.id, "ENDED"); await evSt(c.id, "PUBLISHED");
    eq([(await sess(c.s)).status, (await sess(c2)).status], ["OPEN", "CLOSED"], "หลายรอบไม่ซิงก์");
  });
  await st("R-3", "MINOR-3 createOrderAs markPaid: มีแค่ ticket.order.create ⇒ FORBIDDEN {action:\"ticket.order.markPaid\"} ไม่เขียน (รอบ/แถว/สำเนา/ออเดอร์/ตั๋ว/เลข TO/POS/audit คงเดิม) · มีทั้งสอง ⇒ PAID · OWNER ⇒ PAID · ไม่ส่ง markPaid ⇒ PENDING", async () => {
    needSetup(); needA2(); const ev = await fx("R3"); const before = await snapW(ev.id);
    const f = await a2("createOrderAs", as("order"), asIn(ev.id, [[ev.types[0], 2]], { markPaid: true }));
    // ORACLE-EDIT (K1.2 a3-0 §8.2.1 · มติรอบ 6 QA3-1 · มีเงื่อนไข): เมื่อมี sellAtCounterAs แล้ว createOrderAs{markPaid:true} ⇒ VALIDATION USE_SELL_AT_COUNTER (ไม่มีทาง PAID ไม่ลงบิล)
    //   ไม่มีสิทธิ์รับเงิน ⇒ FORBIDDEN หรือ USE_SELL_AT_COUNTER ก็ได้ (ใบไม่ระบุลำดับ) · ทุกกรณีไม่เขียน · ไม่ส่ง markPaid ⇒ PENDING เหมือนเดิม
    const A30 = typeof (FAC.mod?.sellAtCounterAs ?? SVC.mod?.sellAtCounterAs) === "function";
    if (A30) ok(f.ok === false && (f.code === "FORBIDDEN" || String(f.reason ?? asRec(f.details)?.reason) === "USE_SELL_AT_COUNTER"), `ปฏิเสธ ${fmt(f)}`);
    else ok(f.ok === false && f.code === "FORBIDDEN" && asRec(f.details)?.action === "ticket.order.markPaid", `FORBIDDEN ${fmt(f)}`);
    eq(await snapW(ev.id), before, "ไม่เขียน");
    if (A30) { for (const u of ["pay", "oa"]) vr(await a2("createOrderAs", as(u), asIn(ev.id, [[ev.types[0], 1]], { markPaid: true })), "USE_SELL_AT_COUNTER", u); eq(await snapW(ev.id), before, "USE_SELL_AT_COUNTER ไม่เขียน"); }
    const st3: string[] = [];
    for (const [u, mp] of (A30 ? [["order", undefined]] : [["pay", true], ["oa", true], ["order", undefined]]) as [string, boolean | undefined][]) {
      const r = await a2("createOrderAs", as(u), asIn(ev.id, [[ev.types[0], 1]], mp === undefined ? {} : { markPaid: mp })); ok(r.ok === true, `${u} ${fmt(r)}`);
      const o = (await q<{ status: string; paid: boolean }>(`SELECT status::text AS status, "paidAt" IS NOT NULL AS paid FROM "TicketOrder" WHERE id = $1`, [r.orderId]))[0]; st3.push(`${u}:${o.status}/${o.paid}`);
    }
    eq(st3, A30 ? ["order:PENDING/false"] : ["pay:PAID/true", "oa:PAID/true", "order:PENDING/false"], "สถานะ"); eq(await balance(ev.id), [], "สมดุล");
  });
  await st("R-4", "MINOR (K11 ฐาน 0): capacity null + ไม่มีโควตาประเภท (ไม่มีประเภท · ประเภท quota 0) ⇒ ไม่สร้างแถวเพดานกลุ่ม · capacity 0 ⇒ ไม่สร้าง · ตัวควบคุม ฐาน 20 ⇒ WEB 25% = 5 · AGENT_PORTAL 10% = 2 (floor)", async () => {
    needSetup(); needA2(); const out: Rec = {};
    const k11 = async (evId: string) => { const w = asRec(await (SET.mod?.setSettings as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U.oa }, { tenantId: tA }, [{ key: "ticket.channel.quotaPct", scope: "PRODUCT", scopeId: evId, value: { WEB: 25, COUNTER: null, AGENT_PORTAL: 10, OTA: null } }], { ackLegalWarn: true })) ?? {}; ok(w.ok === true, `K11 ${fmt(w)}`); };
    const grp = async (sid: string) => Object.fromEntries((await q<{ channel: string; quota: number }>(`SELECT channel, quota FROM "TicketChannelQuota" WHERE "sessionId" = $1 AND "ticketTypeId" IS NULL ORDER BY channel`, [sid])).map((x) => [x.channel, x.quota]));
    for (const [tag, types, cap] of [["noType", [], null], ["zero", [{ name: "R4z", quota: 0 }], null], ["cap0", [{ name: "R4c", quota: 20 }], 0], ["ctl", [{ name: "R4", quota: 20 }], null]] as const) {
      const ev = await mkEvent(ctxA, `R4${tag}`, [...types]); await k11(ev.id);
      const r = await a2("createSessions", as(), { unitId: uA, eventId: ev.id, mode: "SLOTS", slots: [{ startsAt: addMin(START, 1440).toISOString() }], capacity: cap }); ok(r.ok === true, `${tag} ${fmt(r)}`);
      out[tag] = await grp(String(asArr(r.created)[0]?.sessionId));
    }
    eq(out, { noType: {}, zero: {}, cap0: {}, ctl: { AGENT_PORTAL: 2, WEB: 5 } }, "แถวเพดานกลุ่ม");
  });
  await st("R-5", "MINOR-1 createOrderAs zod strict: ผิดรูป ⇒ VALIDATION {fields} ไม่ throw ไม่เขียน (lines ว่าง · qty 0/101/1.5 · buyerName ว่าง/121 ตัว · lines 51 · คีย์เกิน · ส่ง channel) · ขอบ qty 100/buyerName 120/lines 50 ผ่านรูป", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxA, "R5", [{ name: "R5", quota: 5000 }]); const t = ev.types[0]; const before = await snapW(ev.id);
    const base = asIn(ev.id, [[t, 1]]); const L = (n: number, qty = 1) => Array.from({ length: n }, () => ({ ticketTypeId: t, qty }));
    const cases: [string, Rec, string][] = [["lines ว่าง", { ...base, lines: [] }, "lines"], ["qty 0", { ...base, lines: L(1, 0) }, "lines.0.qty"], ["qty 101", { ...base, lines: L(1, 101) }, "lines.0.qty"], ["qty 1.5", { ...base, lines: L(1, 1.5) }, "lines.0.qty"],
      ["buyerName ว่าง", { ...base, buyerName: "   " }, "buyerName"], ["buyerName 121", { ...base, buyerName: "ก".repeat(121) }, "buyerName"], ["lines 51", { ...base, lines: L(51) }, "lines"], ["คีย์เกิน", { ...base, foo: 1 }, "(root)"],
      ["channel", { ...base, channel: "ONLINE" }, "(root)"], ["channel STAFF", { ...base, channel: "STAFF" }, "(root)"], ["ไม่มี lines", { unitId: uA, eventId: ev.id, buyerName: "x" }, "lines"], ["บรรทัดคีย์เกิน", { ...base, lines: [{ ticketTypeId: t, qty: 1, priceSatang: 1 }] }, "lines.0"]];
    const bad: string[] = [];
    for (const [w, inp, field] of cases) { const r = await a2("createOrderAs", as(), inp); const fs = asRec(r.details)?.fields;
      if (!(r.ok === false && r.code === "VALIDATION" && Array.isArray(fs) && fs.includes(field))) bad.push(`${w}: ${fmt(r).slice(0, 120)}`); }
    eq(bad, [], "VALIDATION"); eq(await snapW(ev.id), before, "ไม่เขียน");
    const edge = await a2("createOrderAs", as(), { ...base, buyerName: "ข".repeat(120), lines: [...L(49), { ticketTypeId: t, qty: 100 }] }); ok(edge.ok === true, `ขอบ ${fmt(edge)}`); eq(edge.admissionCount, 149, "ขอบ จำนวน");
  });
  await st("R-6", "MINOR-2 createOrderAs รอล็อกรอบเกิน 5 วิ (ตัวขวางถือ 1a · ผู้รอจริง pg_locks) ⇒ BUSY ขณะตัวขวางยังถือ (≥ 4.5 วิ) · ไม่มีออเดอร์ · ตัวนับ/เลข TO/audit คงเดิม · ปล่อยแล้วขายได้", async () => {
    needSetup(); needA2(); const ev = await fx("R6"); const before = await snapW(ev.id);
    const b = await blocker(`SELECT 1 FROM "TicketSession" WHERE id = $1 FOR UPDATE`, [ev.s]); let r: Rec = {}; let w = { max: 0, direct: 0 }; let ms = 0; let heldAtResult = false;
    try { const t0 = Date.now(); const p = a2("createOrderAs", as(), asIn(ev.id, [[ev.types[0], 2]])); w = await waitWaiters(b.pid, 1, 4000);
      r = await withTimer(p, 20_000, "R-6"); ms = Date.now() - t0; heldAtResult = (await probe("TicketSession", ev.s)) === "LOCKED"; } finally { await b.release("ROLLBACK"); }
    ok(w.direct >= 1, `ผู้รอ ${fmt(w)}`); eq([r.ok, r.code], [false, "BUSY"], `BUSY ${fmt(r)}`); ok(ms >= 4500 && heldAtResult, `ต้องหมดเวลาเองขณะตัวขวางถือ (${ms} ms · ถือ ${heldAtResult})`);
    eq(await snapW(ev.id), before, "ไม่เขียน"); ok((await a2("createOrderAs", as(), asIn(ev.id, [[ev.types[0], 2]]))).ok === true, "ปล่อยแล้วขายได้");
  });
  await st("R-7", "MINOR-2 ล้มกลางแกนใน createOrderAs ⇒ ย้อนทั้งธุรกรรม: เต็มที่บรรทัดสอง (รอบ/บรรทัดแรกถูกตัดไปแล้ว) · อีเวนต์ไม่มีรอบ (สร้างรอบเริ่มต้นแล้วเต็ม) · รอบ CLOSED (สร้างแถว (type,\"*\") แล้วปิด) · ประเภทปิด (สร้างแถวแล้ว TYPE_INACTIVE) · ตั๋วรายใบล้ม (ตัวกระตุ้น · หลังเลข TO + ออเดอร์) ⇒ ไม่มีออเดอร์/ตั๋ว/ตัวนับ/สำเนา/เลข TO/POS/audit · ตัวควบคุมบวก: แกนเดียวกันบน client ไม่มี $transaction (ไม่มี savepoint) เขียนบางส่วนจริงก่อนจุดล้ม", async () => {
    needSetup(); needA2(); const res: string[] = [], partial: string[] = [];
    const scen: [string, () => Promise<{ id: string; lines: [string, number][] }>, string][] = [
      ["เต็มบรรทัดสอง", async () => { const ev = await mkEvent(ctxA, "R7a", [{ name: "R7a1", quota: 20 }, { name: "R7a2", quota: 1 }]); return { id: ev.id, lines: [[ev.types[0], 2], [ev.types[1], 3]] }; }, "SOLD_OUT"],
      ["ไม่มีรอบ", async () => { const ev = await mkEvent(ctxA, "R7b", [{ name: "R7b", quota: 2 }]); await pool.query(`DELETE FROM "TicketChannelQuota" WHERE "sessionId" = $1`, [ev.s]); await pool.query(`DELETE FROM "TicketSession" WHERE id = $1`, [ev.s]); return { id: ev.id, lines: [[ev.types[0], 3]] }; }, "SOLD_OUT"],
      ["รอบ CLOSED", async () => { const ev = await mkEvent(ctxA, "R7c", [{ name: "R7c", quota: 9 }]); await pool.query(`DELETE FROM "TicketChannelQuota" WHERE "sessionId" = $1`, [ev.s]); await pool.query(`UPDATE "TicketSession" SET status = 'CLOSED' WHERE id = $1`, [ev.s]); return { id: ev.id, lines: [[ev.types[0], 1]] }; }, "EVENT_CLOSED"],
      ["ประเภทปิด", async () => { const ev = await mkEvent(ctxA, "R7d", [{ name: "R7d", quota: 9 }]); await pool.query(`DELETE FROM "TicketChannelQuota" WHERE "sessionId" = $1`, [ev.s]); await pool.query(`UPDATE "TicketType" SET active = false WHERE id = $1`, [ev.types[0]]); return { id: ev.id, lines: [[ev.types[0], 1]] }; }, "TYPE_INACTIVE"],
    ];
    for (const [w, mk, code] of scen) {
      const x = await mk(); const before = await snapW(x.id);
      const pc = await partialInTx(x.id, { eventId: x.id, buyerName: "ผู้ซื้อลับ K12A2", lines: x.lines.map(([ticketTypeId, qty]) => ({ ticketTypeId, qty })) });
      eq(await snapW(x.id), before, `${w}: ตัวควบคุมย้อนแล้ว`); if (pc.inside === before) partial.push(`${w}: ไม่มีการเขียนบางส่วน (${pc.r.slice(0, 80)})`);
      const r = await a2("createOrderAs", as(), asIn(x.id, x.lines)); const after = await snapW(x.id);
      res.push(`${w}=${r.ok === false ? r.code : fmt(r).slice(0, 60)}/${after === before ? "ย้อน" : `ค้าง ${after.slice(0, 200)}`}`);
      if (r.ok !== false || r.code !== code || after !== before) res.push(`  ↳ ต้อง ${code}/ย้อน`);
    }
    // ตั๋วรายใบล้มหลังเลข TO + ออเดอร์ (ข้อผิดพลาดดิบ ⇒ throw หรือ ok:false ก็ได้ · ต้องย้อนทั้งหมด)
    const ev = await mkEvent(ctxA, "R7e", [{ name: "R7e", quota: 9 }]); ok((await order(ctxA, ev.id, [[ev.types[0], 1]])).ok === true, "เลข TO ตั้งต้น");
    const fn = `_qc_k12a2_adm_${STAMP}`, tg = `_qc_k12a2_admtrg_${STAMP}`; const before = await snapW(ev.id); let r: Rec = {};
    await pool.query(`CREATE OR REPLACE FUNCTION "${fn}"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'QC_ADMISSION_FAIL'; END $$`);
    await pool.query(`CREATE TRIGGER "${tg}" BEFORE INSERT ON "TicketAdmission" FOR EACH ROW WHEN (NEW."eventId" = '${ev.id.replace(/'/g, "")}') EXECUTE FUNCTION "${fn}"()`);
    try { r = await a2("createOrderAs", as(), asIn(ev.id, [[ev.types[0], 2]])); }
    finally { await pool.query(`DROP TRIGGER IF EXISTS "${tg}" ON "TicketAdmission"`).catch(() => undefined); await pool.query(`DROP FUNCTION IF EXISTS "${fn}"()`).catch(() => undefined); }
    ok(r.ok !== true, `ตั๋วรายใบล้มต้องไม่สำเร็จ ${fmt(r)}`); const after = await snapW(ev.id); if (after !== before) res.push(`ตั๋วรายใบล้ม: ค้าง ${after.slice(0, 300)}`);
    eq(partial, [], "ตัวควบคุมบวก (ฉากต้องมีการเขียนก่อนจุดล้ม)"); eq(res.filter((x) => x.startsWith("  ↳") || x.includes("ค้าง")), [], `ย้อน ${res.join(" | ")}`);
    eq(await balance(ev.id), [], "สมดุล");
  });
  await st("R-8", "createOrderAs สำเร็จ = createOrder เดิม (ช่องทาง STAFF) ทุกช่องที่เทียบได้: รูปผล · ออเดอร์ (status/total/channel/buyer/phone/note/paidAt/รอบ) · ตั๋วรายใบ (ประเภท/ราคา) · ตัวนับรอบ/แถว */COUNTER · สำเนา · เลข TO ต่อเนื่อง · markPaid (สิทธิ์ครบ) ⇒ PAID ทั้งคู่", async () => {
    needSetup(); needA2(); const T = [{ name: "R8a", quota: 30 }, { name: "R8b", quota: 30 }];
    const shape = async (orderId: unknown, ev: { id: string; s: string; types: string[] }) => {
      const o = (await q<Rec>(`SELECT status::text AS status, "totalSatang", channel::text AS channel, "buyerName", "buyerPhone", note, "paidAt" IS NOT NULL AS paid, "sessionId" = $2 AS "defaultSession", "orderNo" FROM "TicketOrder" WHERE id = $1`, [orderId, ev.s]))[0];
      const adm = (await q<{ t: string; p: number; st: string }>(`SELECT "ticketTypeId" t, "priceSatang" p, status::text st FROM "TicketAdmission" WHERE "orderId" = $1`, [orderId])).map((a) => [ev.types.indexOf(a.t), a.p, a.st]).sort((x, y) => fmt(x).localeCompare(fmt(y)));
      const rows = (await q<Rec>(`SELECT "ticketTypeId" t, channel, quota, sold, held FROM "TicketChannelQuota" WHERE "sessionId" = $1`, [ev.s])).map((x) => [x.t === null ? -1 : ev.types.indexOf(String(x.t)), x.channel, x.quota, x.sold, x.held]).sort((x, y) => fmt(x).localeCompare(fmt(y)));
      const s = await sess(ev.s); const tyRows = await q<{ id: string; sold: number }>(`SELECT id, sold FROM "TicketType" WHERE "eventId" = $1`, [ev.id]); const ty = ev.types.map((id) => tyRows.find((x) => x.id === id)?.sold);
      const { orderNo, ...rest } = o; return { o: rest, no: String(orderNo), adm, rows, s: [s.sold, s.held, s.status], ty };
    };
    const out: Rec[] = [];
    // ORACLE-EDIT (K1.2 a3-0 · มีเงื่อนไข): เมื่อมี sellAtCounterAs แล้ว createOrderAs{markPaid:true} ถูกปิด (USE_SELL_AT_COUNTER) ⇒ เทียบเฉพาะ PENDING
    const A30r8 = typeof (FAC.mod?.sellAtCounterAs ?? SVC.mod?.sellAtCounterAs) === "function";
    for (const paid of A30r8 ? [false] : [false, true]) {
      const e1 = await mkEvent(ctxA, `R8x${paid}`, T), e2 = await mkEvent(ctxA, `R8y${paid}`, T);
      for (const e of [e1, e2]) await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uA, sessionId: e.s, ticketTypeId: null, channel: "COUNTER", quota: 25, sold: 0, held: 0 });
      const lines: [string, number][][] = [[[e1.types[0], 2], [e1.types[1], 3]], [[e2.types[0], 2], [e2.types[1], 3]]];
      const extra = { buyerPhone: "0811111111", note: "หมายเหตุ R8", ...(paid ? { markPaid: true } : {}) };
      const ra = await a2("createOrderAs", as(paid ? "pay" : "order"), asIn(e1.id, lines[0], extra));
      const rb = await svc("createOrder", ctxA, { eventId: e2.id, buyerName: "ผู้ซื้อลับ K12A2", lines: lines[1].map(([ticketTypeId, qty]) => ({ ticketTypeId, qty })), ...extra });
      ok(ra.ok === true && rb.ok === true, fmt([ra, rb])); eq(Object.keys(ra), Object.keys(rb), "รูปผล"); eq([ra.admissionCount, ra.totalSatang], [rb.admissionCount, rb.totalSatang], "ตัวเลขผล");
      const a = await shape(ra.orderId, e1), b = await shape(rb.orderId, e2);
      eq({ ...a, no: undefined }, { ...b, no: undefined }, `ทุกช่อง (paid ${paid})`); eq(a.o.status, paid ? "PAID" : "PENDING", "สถานะ");
      const m1 = /^TO-(\d{6})-(\d{4,})$/.exec(a.no), m2 = /^TO-(\d{6})-(\d{4,})$/.exec(b.no); ok(m1 && m2 && m1[1] === m2[1] && Number(m2[2]) === Number(m1[2]) + 1, `เลข TO ต่อเนื่อง ${a.no} ${b.no}`);
      eq([await balance(e1.id), await balance(e2.id)], [[], []], "สมดุล"); out.push(a);
    }
    ok(out.length === (A30r8 ? 1 : 2), "ชุดที่เทียบ");
  });
  await st("R-9", "MINOR-4 updateEvent(เวลา) ชนรอบ CANCELLED ของอีเวนต์ ⇒ throw Error(\"SESSION_DUPLICATE\") ไม่ใช่ 23505 · เวลาอีเวนต์/รอบไม่เปลี่ยน · ไม่มี audit · เวลาว่างยังแก้ได้", async () => {
    needSetup(); needA2(); const ev = await fx("R9"); const at = addMin(START, 90); await addSessions(ev, [at], uA, "CANCELLED"); const t0 = new Date();
    const r = await svc("updateEvent", ctxA, ev.id, { startAt: at, endAt: addMin(at, 120) }, U.oa); eq([r.ok, r.e, r.pg === "23505"], ["THROW", "SESSION_DUPLICATE", false], `ชน ${fmt(r)}`);
    eq([(await q<{ s: Date }>(`SELECT "startAt" s FROM "TicketEvent" WHERE id = $1`, [ev.id]))[0].s.toISOString(), (await sess(ev.s)).startsAt.toISOString()], [START.toISOString(), START.toISOString()], "ไม่เปลี่ยน");
    eq(await auditCount(t0), 0, "audit"); ok((await svc("updateEvent", ctxA, ev.id, { startAt: addMin(START, 45) })).ok !== "THROW", "เวลาว่าง");
    eq((await sess(ev.s)).startsAt.toISOString(), addMin(START, 45).toISOString(), "ซิงก์รอบ");
  });
  await st("R-10", "MINOR-10 หน้าสาธารณะ: อีเวนต์รอบเดียวที่รอบถูกยกเลิก (setSessionStatus) ⇒ ซ่อน (listPublicEvents + getPublicEvent null) · ตัวควบคุม: ก่อนยกเลิกแสดง · อีเวนต์ไม่มีรอบเลย (ข้อมูลเก่า) แสดง", async () => {
    needSetup(); needA2(); const ev = await mkEvent(ctxP, "R10", [{ name: "R10", quota: 5 }]); const old = await mkEvent(ctxP, "R10old", [{ name: "R10o", quota: 5 }]);
    await pool.query(`DELETE FROM "TicketChannelQuota" WHERE "sessionId" = $1`, [old.s]); await pool.query(`DELETE FROM "TicketSession" WHERE id = $1`, [old.s]);
    const shown = async () => { const l = asArr(await svcFn("listPublicEvents")(tA, uP)).map((e) => String(e.id)); return [l.includes(ev.id), (await svcFn("getPublicEvent")(tA, uP, ev.id)) !== null, l.includes(old.id), (await svcFn("getPublicEvent")(tA, uP, old.id)) !== null]; };
    const b4 = await shown(); ok((await a2("setSessionStatus", as(), { unitId: uP, sessionId: ev.s, status: "CANCELLED" })).ok === true, "ยกเลิกรอบ");
    eq([b4, await shown()], [[true, true, true, true], [false, false, true, true]], "แสดง/ซ่อน");
  });
  groupLine("R");

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : cks.some((c) => c.res === "NOTBUILT") ? 2 : 0;
} catch (e) { record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e)); exitCode = 1; }
finally {
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS K1.2 a2 · ด่าน/สิทธิ์ · คำสั่งรอบ/โควตา · audit · หนี้ a1 =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
