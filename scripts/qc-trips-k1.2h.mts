// QC — TRIPS K1.2 รอบแก้ "ข้อพบนักล่า" (h) — /root/trips-runs/hunt-k12/report.md ข้อ 1 2 5 6 (ข้อ 3 4 = ข้อความจอ ตรวจด้วยชุดจอ)
// ผู้สร้างเขียนก่อนแก้ (แดงก่อน) ตามคำตัดสินผู้คุม 19 ธ.ค. 2569
//   H-1 (ข้อ 1 ก) รับเงินพร้อมกัน N=6 บนออเดอร์เดียว ⇒ สำเร็จ 1 พอดี ที่เหลือ STATE_CONFLICT · audit ticket.order.markPaid 1 แถว · outbox ticket.order.paid 1 แถว (หน่วยไม่ผูก POS + หน่วยผูก POS: บิล 1 ใบ)
//   H-2 (ข้อ 1 ข) รับเงิน 4 + ยกเลิก 1 พร้อมกัน × R รอบ ⇒ จบ CANCELLED: คำตอบ PAID ≤ 1 = จำนวน audit markPaid · audit markPaid (ถ้ามี) เขียนก่อน audit ยกเลิก และยกเลิกบันทึก wasPaid:true
//                                                 จบ PAID: ยกเลิกแพ้ (ok:false) · คำตอบ PAID = 1 = audit markPaid · ผู้แพ้ทุกรายได้ STATE_CONFLICT
//   H-3 (ข้อ 1 ค) รับเงินบนออเดอร์ที่ยกเลิกแล้ว ⇒ STATE_CONFLICT ไม่มี audit markPaid
//   H-4 (ข้อ 2) เช็กอินตั๋วของงานที่ยกเลิก / รอบที่ยกเลิก ⇒ EVENT_CANCELLED (ข้อความไทย "งานนี้ยกเลิกแล้ว") · entries ไม่เพิ่ม สถานะตั๋วคงเดิม · ตัวควบคุมบวก: งานปกติเช็กอินได้
//   H-5 (ข้อ 5) createEventAs แบบรอบเวลา startAt อดีต ⇒ VALIDATION PAST_SLOT ไม่สร้างอีเวนต์ · อนาคต ⇒ ได้
//   H-6 (ข้อ 6) ความจุ 0 ⇒ VALIDATION (createSessions · setSessionCapacity) · 1 ได้ · null (ไม่จำกัด) ได้
// 🔴 ร้านชั่วคราว slug `trips-k12h-*` ลบใน finally · exit FAIL ⇒ 1 · เขียวครบ ⇒ 0
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.2h.mts
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-k1.2h";
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
pg.types.setTypeParser(1114, (s: string) => new Date(`${s.replace(" ", "T")}Z`));

type Res = "PASS" | "FAIL" | "SKIP";
type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 500); } catch { return String(v); } };
const ok = (c: unknown, why: string): void => { if (!c) throw new AssertFail(why); };
const eq = (a: unknown, e: unknown, what: string): void => { if (!isDeepStrictEqual(a, e)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(e)}`); };
const ONLY = (process.env.K12_ONLY ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${why}` : ""}`);
};
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  if (ONLY.length && !id.startsWith("PC-") && !ONLY.some((p) => id === p || id.startsWith(`${p}-`))) { record(id, name, "SKIP", "K12_ONLY"); return; }
  try { await fn(); record(id, name, "PASS", ""); }
  catch (e) { record(id, name, "FAIL", e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`); }
};
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `k12h_${p}_${Date.now().toString(36)}${hex(3)}`;
const SLUG = "trips-k12h-", EMAIL_PREFIX = "trips-k12h-";
const addMin = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
const DAY = 86_400_000;

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 30 });
const q = async <T extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = []) => (await pool.query<T>(sql, params)).rows;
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

let exitCode = 1;
const appMods: Rec[] = [];
try {
  try { const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id); if (stale.length) await cleanupTenants(stale); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }
  const DBI = await tryImport("@/lib/core/db"); if (DBI.mod) appMods.push(DBI.mod);
  const SVC = await tryImport("@/lib/modules/ticket/service");
  const FAC = await tryImport("@/lib/modules/ticket");
  const SYS = await tryImport("@/lib/modules/system/service");
  const SET = await tryImport("@/lib/core/settings");
  const svcFn = (n: string): AnyFn => { const f = SVC.mod?.[n] ?? FAC.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`ticket ไม่มี ${n}`); return f as AnyFn; };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return asRec(r) ?? { ok: "VOID", v: fmt(r) }; } catch (e) { if (e instanceof AssertFail) throw e; return { ok: "THROW", e: errMsg(e) }; } };
  const svc = (n: string, ...a: unknown[]) => call(svcFn(n), ...a);
  const reasonOf = (r: Rec) => String(r.reason ?? asRec(r.details)?.reason ?? "");

  console.log("\n── PC: ตัวควบคุมบวก ──");
  await st("PC-1", "ฐานต่อได้ · seed · โมดูล ticket/service + facade + system โหลดได้", async () => {
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug = 'andaman-dive'`))[0]?.n, 1, "seed");
    ok(SVC.mod && FAC.mod && SYS.mod, `${SVC.err} ${FAC.err} ${SYS.err}`);
  });

  const tA = rid("tA"); const uA = rid("uA"), uPos = rid("uPos"), uSh = rid("uSh"), uOD = rid("uOD"); let posS = "";
  let setupErr = ""; const U: Record<string, string> = {};
  try {
    await insertRow("Tenant", { id: tA, name: "ทดสอบ K1.2h", slug: `${SLUG}${STAMP}`, updatedAt: new Date() }); tenantIds.push(tA);
    for (const [id, tag] of [[uA, "a"], [uPos, "pos"], [uSh, "sh"], [uOD, "od"]] as const) await insertRow("BusinessUnit", { id, tenantId: tA, type: "TICKET", name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: "{}", updatedAt: new Date() });
    for (const tag of ["oa", "ob"]) {
      const id = rid(`u${tag}`); U[tag] = id;
      await insertRow("User", { id, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() });
      await insertRow("Membership", { id: rid(`mb${tag}`), userId: id, tenantId: tA, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: "{}", acceptedAt: new Date(), updatedAt: new Date() });
    }
    const sys = SYS.mod ?? {};
    const posA = String(asRec(await (sys.createSystem as AnyFn)(tA, "POS", "POS ตั๋ว K12H"))?.id ?? "");
    await (sys.linkUnit as AnyFn)(tA, posA, uPos);
    // ระบบ POS บังคับกะ (แบบชุด a3-0) — ไม่มีกะ OPEN ⇒ createSale ล้ม SHIFT_REQUIRED
    posS = String(asRec(await (sys.createSystem as AnyFn)(tA, "POS", "POS บังคับกะ K12H"))?.id ?? "");
    await pool.query(`UPDATE "AppSystem" SET settings = $2::jsonb WHERE id = $1`, [posS, JSON.stringify({ pos: { shift: { required: { otherSources: true } } } })]);
    await (sys.linkUnit as AnyFn)(tA, posS, uSh);
    ok(posA, "ระบบ POS");
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => ok(!setupErr, setupErr);
  const C = (unitId: string) => ({ tenantId: tA, unitId });
  const as = (u = "oa") => ({ tenantId: tA, actorUserId: U[u] });
  const START = new Date(Math.ceil((Date.now() + 30 * DAY) / 3_600_000) * 3_600_000);
  type Ev = { id: string; types: string[]; s: string };
  const mkEvent = async (unitId: string, name: string, quota = 50, price = 10_000): Promise<Ev> => {
    const ctx = C(unitId);
    const ev = asRec(await svcFn("createEvent")(ctx, { name, startAt: START, endAt: addMin(START, 120) })) ?? {};
    const tid = String((asRec(await svcFn("addTicketType")(ctx, String(ev.id), { name, priceSatang: price, quota })) ?? {}).id);
    await svcFn("publishEvent")(ctx, String(ev.id));
    const s = (await q<{ id: string }>(`SELECT id FROM "TicketSession" WHERE "eventId" = $1 ORDER BY "startsAt", id LIMIT 1`, [String(ev.id)]))[0]?.id ?? "";
    return { id: String(ev.id), types: [tid], s };
  };
  const order = async (unitId: string, ev: Ev, qty = 1, extra: Rec = {}) => {
    const r = await svc("createOrder", C(unitId), { eventId: ev.id, buyerName: "ผู้ซื้อ K12H", lines: [{ ticketTypeId: ev.types[0], qty }], ...extra });
    ok(r.ok === true, `สร้างออเดอร์ ${fmt(r)}`); return String(r.orderId);
  };
  const pay = (unitId: string, orderId: string, u = "oa") => svc("markPaidAs", as(u), { unitId, orderId });
  const cancel = (unitId: string, orderId: string, u = "ob") => svc("cancelOrderAs", as(u), { unitId, orderId });
  const ordSt = async (id: string) => (await q<{ status: string }>(`SELECT status::text AS status FROM "TicketOrder" WHERE id = $1`, [id]))[0]?.status;
  const auditsOf = async (action: string, orderId: string) => q<{ createdAt: Date; after: Rec }>(`SELECT "createdAt", after FROM "AuditLog" WHERE "tenantId" = $1 AND action = $2 AND "targetId" = $3 ORDER BY "createdAt", id`, [tA, action, orderId]);
  const outboxPaid = async (orderId: string) => (await q<{ n: number }>(`SELECT count(*)::int n FROM "OutboxEvent" WHERE "tenantId" = $1 AND type = 'ticket.order.paid' AND payload->>'orderId' = $2`, [tA, orderId]))[0].n;
  const bills = async (orderId: string) => q<{ status: string }>(`SELECT status::text AS status FROM "PosSale" WHERE "tenantId" = $1 AND "idempotencyKey" = $2`, [tA, `ticket-sale-${orderId}`]);
  const tally = (rs: Rec[]) => rs.map((r) => (r.ok === true ? "PAID" : r.ok === false ? String(r.code) : `?${fmt(r).slice(0, 80)}`));

  // ═══════════════ H-1..3 ข้อ 1 markPaidAs แข่ง ═══════════════
  console.log("\n── H: ข้อ 1 รับเงินแข่ง (เงิน/audit) ──");
  for (const [id, unit, label] of [["H-1", uA, "ไม่ผูก POS"], ["H-1b", uPos, "ผูก POS"]] as const) {
    await st(id, `(ก) ${label}: markPaidAs พร้อมกัน 6 ราย ⇒ สำเร็จ 1 · ที่เหลือ STATE_CONFLICT · audit markPaid 1 · outbox paid 1${unit === uPos ? " · บิล PAID 1 ใบ" : ""}`, async () => {
      needSetup(); const ev = await mkEvent(unit, `H1 ${label}`); const oid = await order(unit, ev, 2);
      const rs = await Promise.all(Array.from({ length: 6 }, (_, i) => pay(unit, oid, i % 2 ? "ob" : "oa")));
      const t = tally(rs);
      eq([t.filter((x) => x === "PAID").length, t.filter((x) => x === "STATE_CONFLICT").length], [1, 5], `คำตอบ ${fmt(t)}`);
      eq([await ordSt(oid), (await auditsOf("ticket.order.markPaid", oid)).length, await outboxPaid(oid)], ["PAID", 1, 1], "ออเดอร์/audit/outbox");
      if (unit === uPos) eq((await bills(oid)).map((b) => b.status), ["PAID"], "บิล");
    });
  }
  await st("H-2", "(ข) รับเงิน 4 + ยกเลิก 1 พร้อมกัน × 8 รอบ ⇒ CANCELLED: PAID ≤ 1 = audit markPaid · markPaid ก่อนยกเลิก + wasPaid:true · PAID: ยกเลิกแพ้ · PAID 1 = audit 1 · ผู้แพ้ STATE_CONFLICT", async () => {
    needSetup(); const ev = await mkEvent(uA, "H2", 200); const bad: string[] = []; const seen: string[] = [];
    for (let round = 0; round < 8; round++) {
      const oid = await order(uA, ev, 1);
      // ยกเลิกเริ่มช้าลงทีละรอบ (0–280 มิลลิวินาที) ให้เกิดทั้งทาง "ยกเลิกชนะ" และ "รับเงินชนะ"
      const lateCancel = async () => { await new Promise((r) => setTimeout(r, round * 40)); return cancel(uA, oid, "ob"); };
      const jobs: Promise<Rec>[] = [pay(uA, oid, "oa"), pay(uA, oid, "ob"), lateCancel(), pay(uA, oid, "oa"), pay(uA, oid, "ob")];
      const rs = await Promise.all(jobs); const payRs = [rs[0], rs[1], rs[3], rs[4]], cn = rs[2];
      const t = tally(payRs); const final = await ordSt(oid);
      const mp = await auditsOf("ticket.order.markPaid", oid), ca = await auditsOf("ticket.order.cancel", oid);
      const paidN = t.filter((x) => x === "PAID").length;
      seen.push(`${final}/${paidN}/${cn.ok === true ? "C" : String(cn.code)}`);
      const bad1 = (w: string) => bad.push(`รอบ ${round} ${w} · pay ${fmt(t)} · cancel ${fmt(cn).slice(0, 120)} · markPaid ${mp.length} · cancelAudit ${fmt(ca.map((a) => a.after))}`);
      if (t.some((x) => x !== "PAID" && x !== "STATE_CONFLICT")) bad1("ผู้รับเงินได้รหัสอื่น");
      if (paidN !== mp.length) bad1("คำตอบ PAID ≠ audit markPaid");
      if (paidN > 1 || mp.length > 1) bad1("PAID/audit > 1");
      if (await outboxPaid(oid) > 1) bad1("outbox paid > 1");
      if (final === "CANCELLED") {
        if (cn.ok !== true || ca.length !== 1) bad1("จบ CANCELLED แต่ยกเลิกไม่สำเร็จ/ไม่มี audit ยกเลิก");
        else if (mp.length === 1) {
          if (mp[0].createdAt.getTime() > ca[0].createdAt.getTime()) bad1("audit markPaid เขียนหลัง audit ยกเลิก");
          if (asRec(ca[0].after)?.wasPaid !== true) bad1("มี audit markPaid แต่ยกเลิกบันทึก wasPaid ≠ true");
        }
      } else if (final === "PAID") {
        if (cn.ok === true) bad1("จบ PAID แต่ยกเลิกตอบสำเร็จ");
        if (paidN !== 1) bad1("จบ PAID แต่คำตอบ PAID ≠ 1");
      } else bad1(`สถานะจบ ${final}`);
    }
    console.log(`     ℹ️ H-2 ผลแต่ละรอบ (สถานะจบ/จำนวน PAID/ยกเลิก): ${seen.join(" · ")}`);
    ok(seen.some((x) => /^[A-Z]+\/1\//.test(x)), "ต้องมีอย่างน้อย 1 รอบที่ได้คำตอบ PAID จริง");
    eq(bad, [], "ทุกรอบ");
  });
  await st("H-3", "(ค) ออเดอร์ยกเลิกแล้ว ⇒ markPaidAs STATE_CONFLICT · ไม่มี audit markPaid · ไม่มี outbox paid", async () => {
    needSetup(); const ev = await mkEvent(uA, "H3"); const oid = await order(uA, ev, 1);
    ok((await cancel(uA, oid)).ok === true, "ยกเลิก");
    const r = await pay(uA, oid);
    eq([r.ok, r.code, await ordSt(oid), (await auditsOf("ticket.order.markPaid", oid)).length, await outboxPaid(oid)], [false, "STATE_CONFLICT", "CANCELLED", 0, 0], "ผล");
  });

  // ═══════════════ H-4 ข้อ 2 เช็กอินงาน/รอบที่ยกเลิก ═══════════════
  await st("H-7", "ผู้กด A: POS ล้ม (ไม่มีกะ) ⇒ ถอยสถานะแล้วค้างก่อนอ่านผล · ผู้กด B: เปิดกะแล้วรับเงินสำเร็จ ⇒ B PAID · A STATE_CONFLICT · audit markPaid 1 แถวของ B · บิล PAID 1", async () => {
    needSetup(); ok(posS, "POS บังคับกะ"); const ev = await mkEvent(uSh, "H7"); const oid = await order(uSh, ev, 1);
    // ตัวขวาง: ล็อก TicketAdmission (ACCESS EXCLUSIVE) — ทางรับเงินแตะตารางนี้ครั้งแรกที่ resolvePaymentOutcome ⇒ A/B ค้าง "หลังถอย/หลังรับเงิน ก่อนตัดสิน"
    const bc = new pg.Client({ connectionString: process.env.DATABASE_URL }); await bc.connect(); let released = false; let shiftId = null as string | null;
    const release = async () => { if (released) return; released = true; await bc.query("COMMIT").catch(() => undefined); await bc.end().catch(() => undefined); };
    try {
      await bc.query("BEGIN"); await bc.query(`LOCK TABLE "TicketAdmission" IN ACCESS EXCLUSIVE MODE`);
      const bpid = Number((await bc.query<{ p: number }>("SELECT pg_backend_pid() AS p")).rows[0].p);
      const waiters = async (n: number) => { const t0 = Date.now(); let w: number[] = []; while (Date.now() - t0 < 20_000) { w = (await q<{ pid: number }>(`SELECT pid FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND $1 = ANY(pg_blocking_pids(pid))`, [bpid])).map((x) => x.pid); if (w.length >= n) break; await new Promise((r) => setTimeout(r, 30)); } return w.length; };
      const pa = pay(uSh, oid, "oa"); ok((await waiters(1)) >= 1, "A ไม่ค้างที่ตัวขวาง");
      eq(await ordSt(oid), "PENDING", "A ถอยสถานะแล้ว");
      shiftId = await insertRow("PosShift", { id: rid("sh"), tenantId: tA, unitId: uSh, systemId: posS, deviceId: `qcdev${hex(4)}`, shiftNo: Math.floor(Math.random() * 1e6), status: "OPEN", openedByUserId: U.oa, floatSatang: 0, updatedAt: new Date() });
      const pb = pay(uSh, oid, "ob"); ok((await waiters(2)) >= 2, "B ไม่ค้างที่ตัวขวาง");
      await release(); const [ra, rb] = await Promise.all([pa, pb]);
      const mp = await auditsOf("ticket.order.markPaid", oid);
      const actor = (await q<{ actorId: string }>(`SELECT "actorId" FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'ticket.order.markPaid' AND "targetId" = $2`, [tA, oid])).map((x) => x.actorId);
      eq([tally([ra])[0], tally([rb])[0], await ordSt(oid), mp.length, actor, (await bills(oid)).map((b) => b.status)], ["STATE_CONFLICT", "PAID", "PAID", 1, [U.ob], ["PAID"]], "ผล");
    } finally { await release(); }
  });

  console.log("\n── H-4: ข้อ 2 เช็กอินงานที่ยกเลิก ──");
  await st("H-4", "เช็กอินตั๋วของงานที่ยกเลิก / รอบที่ยกเลิก ⇒ EVENT_CANCELLED (ไทย \"งานนี้ยกเลิกแล้ว\") · entries ไม่เพิ่ม · สถานะตั๋วคง VALID · ตัวควบคุมบวก: งานปกติเช็กอินได้", async () => {
    needSetup();
    const codeOf = async (oid: string) => (await q<{ code: string; id: string }>(`SELECT code, id FROM "TicketAdmission" WHERE "orderId" = $1 ORDER BY id LIMIT 1`, [oid]))[0];
    const admSt = async (id: string) => (await q<{ status: string; entries: number }>(`SELECT status::text AS status, entries FROM "TicketAdmission" WHERE id = $1`, [id]))[0];
    const ck = (code: string) => svc("checkInAs", as(), { unitId: uA, code });
    // ตัวควบคุมบวก
    const e0 = await mkEvent(uA, "H4 ปกติ"); const a0 = await codeOf(await order(uA, e0, 1, { markPaid: true }));
    const r0 = await ck(a0.code); ok(r0.ok === true, `งานปกติเช็กอินได้ ${fmt(r0)}`);
    // งานยกเลิก
    const e1 = await mkEvent(uA, "H4 งานยกเลิก"); const a1 = await codeOf(await order(uA, e1, 1, { markPaid: true }));
    await svcFn("setEventStatus")(C(uA), e1.id, "CANCELLED");
    const r1 = await ck(a1.code); const s1 = await admSt(a1.id);
    // รอบยกเลิก (ทางจอยกเลิกรอบที่มียอดไม่ได้ — ตั้งด้วย SQL แทนข้อมูลเก่า/ทางอื่น)
    const e2 = await mkEvent(uA, "H4 รอบยกเลิก"); const a2 = await codeOf(await order(uA, e2, 1, { markPaid: true }));
    await pool.query(`UPDATE "TicketSession" SET status = 'CANCELLED' WHERE id = $1`, [e2.s]);
    const r2 = await ck(a2.code); const s2 = await admSt(a2.id);
    const legacy = asRec(await svcFn("checkIn")(C(uA), a1.code)) ?? {};
    eq([[r1.ok, r1.code], [r2.ok, r2.code], [legacy.ok, legacy.code]], [[false, "EVENT_CANCELLED"], [false, "EVENT_CANCELLED"], [false, "EVENT_CANCELLED"]], "รหัส");
    ok(String(r1.reason ?? "").includes("งานนี้ยกเลิกแล้ว"), `ข้อความไทย ${fmt(r1.reason)}`);
    eq([s1, s2, await admSt(a1.id)], [{ status: "VALID", entries: 0 }, { status: "VALID", entries: 0 }, { status: "VALID", entries: 0 }], "ไม่นับเช็กอิน");
  });

  await st("H-4b", "งานที่ยกเลิก: ตั๋วเช็กอินแล้ว ⇒ EVENT_CANCELLED (ก่อน ALREADY) · ตั๋วออเดอร์ยังไม่จ่าย ⇒ EVENT_CANCELLED (ก่อน UNPAID) · ตั๋ว VOID ⇒ VOID (ก่อน EVENT_CANCELLED) · ตั๋วแบบไม่ระบุวัน ⇒ EVENT_CANCELLED ไม่พัง · ไม่แตะ entries", async () => {
    needSetup(); const ev = await mkEvent(uA, "H4b");
    const admOf = async (oid: string) => (await q<{ id: string; code: string }>(`SELECT id, code FROM "TicketAdmission" WHERE "orderId" = $1 ORDER BY id LIMIT 1`, [oid]))[0];
    const done = await admOf(await order(uA, ev, 1, { markPaid: true })); ok((await svc("checkInAs", as(), { unitId: uA, code: done.code })).ok === true, "เช็กอินก่อนยกเลิก");
    const unpaid = await admOf(await order(uA, ev, 1));
    const vo = await order(uA, ev, 1); const voidA = await admOf(vo); ok((await cancel(uA, vo)).ok === true, "ยกเลิกออเดอร์");
    const odA = await admOf(await order(uA, ev, 1, { markPaid: true }));
    await pool.query(`UPDATE "TicketAdmission" SET "validFrom" = now() - interval '1 day', "validTo" = now() + interval '5 day', "maxEntries" = 3 WHERE id = $1`, [odA.id]);
    await svcFn("setEventStatus")(C(uA), ev.id, "CANCELLED");
    await pool.query(`UPDATE "TicketEvent" SET "saleMode" = 'OPEN_DATED' WHERE id = $1`, [ev.id]); // ตั๋วแบบไม่ระบุวันของงานที่ยกเลิก
    const before = await q(`SELECT id, status::text s, entries FROM "TicketAdmission" WHERE "eventId" = $1 ORDER BY id`, [ev.id]);
    const got: unknown[] = [];
    for (const a of [done, unpaid, voidA, odA]) { const r = await svc("checkInAs", as(), { unitId: uA, code: a.code }); got.push(r.ok === true ? "OK" : r.code); }
    eq(got, ["EVENT_CANCELLED", "EVENT_CANCELLED", "VOID", "EVENT_CANCELLED"], "ลำดับด่าน");
    eq(await q(`SELECT id, status::text s, entries FROM "TicketAdmission" WHERE "eventId" = $1 ORDER BY id`, [ev.id]), before, "ไม่แตะตั๋ว");
  });

  // ═══════════════ H-5 ข้อ 5 createEventAs รอบแรกอดีต ═══════════════
  console.log("\n── H-5/H-6: ข้อ 5 ข้อ 6 ──");
  await st("H-5", "createEventAs แบบรอบเวลา startAt อดีต ⇒ VALIDATION PAST_SLOT ไม่สร้างอีเวนต์ · startAt อนาคต ⇒ ได้", async () => {
    needSetup(); const n0 = (await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketEvent" WHERE "tenantId" = $1`, [tA]))[0].n;
    const past = await svc("createEventAs", as(), { unitId: uA, name: "H5 อดีต", startAt: addMin(new Date(), -60).toISOString() });
    const n1 = (await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketEvent" WHERE "tenantId" = $1`, [tA]))[0].n;
    const fut = await svc("createEventAs", as(), { unitId: uA, name: "H5 อนาคต", startAt: addMin(new Date(), 24 * 60).toISOString() });
    eq([past.ok, past.code, reasonOf(past), n1 - n0, fut.ok], [false, "VALIDATION", "PAST_SLOT", 0, true], "ผล");
  });
  await st("H-5b", "PAST_SLOT ไม่โดนแบบไม่ระบุวัน: createEventAs OPEN_DATED startAt อดีต endAt อนาคต ⇒ ได้ (เดิม) · แบบรอบเวลา startAt = now ⇒ PAST_SLOT (ขอบ <=)", async () => {
    needSetup();
    const w = asRec(await (SET.mod?.setSettings as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U.oa }, { tenantId: tA }, [{ key: "ticket.sell.openDatedEnabled", scope: "UNIT", scopeId: uOD, value: true }], { ackLegalWarn: true })) ?? {};
    ok(w.ok === true, `เปิดสวิตช์ ${fmt(w)}`);
    const od = await svc("createEventAs", as(), { unitId: uOD, name: "H5b OD", saleMode: "OPEN_DATED", startAt: addMin(new Date(), -3 * 1440).toISOString(), endAt: addMin(new Date(), 30 * 1440).toISOString() });
    const edge = await svc("createEventAs", as(), { unitId: uA, name: "H5b ขอบ", startAt: new Date().toISOString() });
    eq([od.ok, [edge.ok, edge.code, reasonOf(edge)]], [true, [false, "VALIDATION", "PAST_SLOT"]], "ผล");
  });

  // ═══════════════ H-6 ข้อ 6 ความจุ 0 ═══════════════
  // ข้อ 6 ค้างคำตัดสินผู้คุม: qc-trips-k1.2a2 R-4 ตรึง "createSessions capacity 0 ⇒ สำเร็จ" — แก้ข้อ 6 ถอยกลับแล้ว · ข้อนี้รันเมื่อ K12H_CAP_MIN=1 (หลังอนุมัติ ORACLE-EDIT R-4)
  if (!process.env.K12H_CAP_MIN) record("H-6", "ความจุ 0 ⇒ VALIDATION", "SKIP", "รอผู้คุม: a2 R-4 ตรึง capacity 0 ใช้ได้ (ORACLE-EDIT)");
  else await st("H-6", "ความจุ 0 ⇒ VALIDATION (createSessions · setSessionCapacity) ไม่เขียน · 1 ได้ · null ได้", async () => {
    needSetup(); const ev = await mkEvent(uA, "H6");
    const slot = (h: number) => [{ startsAt: addMin(START, 2 * DAY / 60_000 + h * 60).toISOString() }];
    const c0 = await svc("createSessions", as(), { unitId: uA, eventId: ev.id, mode: "SLOTS", slots: slot(1), capacity: 0 });
    const k0 = await svc("setSessionCapacity", as(), { unitId: uA, sessionId: ev.s, capacity: 0 });
    const capNow = (await q<{ capacity: number | null }>(`SELECT capacity FROM "TicketSession" WHERE id = $1`, [ev.s]))[0].capacity;
    const nSess = (await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketSession" WHERE "eventId" = $1`, [ev.id]))[0].n;
    const c1 = await svc("createSessions", as(), { unitId: uA, eventId: ev.id, mode: "SLOTS", slots: slot(2), capacity: 1 });
    const cn = await svc("createSessions", as(), { unitId: uA, eventId: ev.id, mode: "SLOTS", slots: slot(3), capacity: null });
    const k1 = await svc("setSessionCapacity", as(), { unitId: uA, sessionId: ev.s, capacity: 1 });
    eq([[c0.ok, c0.code], [k0.ok, k0.code], capNow, nSess, c1.ok, cn.ok, k1.ok], [[false, "VALIDATION"], [false, "VALIDATION"], null, 1, true, true, true], "ผล");
  });

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : 0;
} catch (e) { record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e)); exitCode = 1; }
finally {
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
console.log(`\n===== QC TRIPS K1.2 h · ข้อพบนักล่า =====\nผ่าน ${by("PASS").length}/${cks.length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, failed: by("FAIL"), skipped: by("SKIP") })}`);
process.exit(exitCode);
