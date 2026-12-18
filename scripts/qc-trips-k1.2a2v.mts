// QC — TRIPS K1.2 รอบ a2v (เบา) · ตัวอ่านของจอ: loadTicketListVM · loadTicketEventVM (+ แผงรอบ) · listSessionOrders · previewTypeDefaultQuota · validityOf
// oracle ของผู้เขียนข้อสอบรอบ 0 — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ผู้คุมตัดสิน)
// สัญญา: ledger/trips-briefs/K1.2-current.md §8.1.4 §8.1.7 + มติผู้คุมรอบ 3 (Q1 Q10 Q11) · 4 (ที่ว่าง = sessionLeftTx) · 5 (A2-M4 · leftByGroup ครบ 4 กลุ่ม · งบคิวรีรวมวันที่ยกเลิก) · ภาพ ledger/design-trips/26-ticket-shop.md (B1–B5 B7)
//
// ═══ SN ═══
// SN-1 facade `@/lib/modules/ticket` (หรือ `ticket/screens` / `ticket/validity`) ส่งออก loadTicketListVM · loadTicketEventVM · listSessionOrders · previewTypeDefaultQuota · validityOf
// SN-2 ตัวอ่านรับ (ctx {tenantId, actorUserId}, input {unitId, …}, opts? {now?: Date, db?: PrismaClient}) · ผ่าน ticketUnitGate · ไม่เขียน ไม่ล็อก
//      สำเร็จ = {ok:true, …ฟิลด์ที่ระดับบนสุด} (OC-1) · ไม่ผ่านด่าน ⇒ {ok:false, code:"NOT_FOUND"} · ไม่มีสิทธิ์ ⇒ FORBIDDEN · ช่วงวัน > 62 ⇒ VALIDATION
// SN-3 loadTicketListVM ⇒ events[{id name nameEn saleMode status venue startAt endAt nextSession{id startsAt effectiveStatus}|null openSessions sold held stillForSale typeCount minPriceSatang}] · defaultTypesFromK3[{code labelTh ageFrom ageTo}] · openDatedEnabled · perms
// SN-4 loadTicketEventVM ⇒ event · canMarkPaid · summary{sold held stillForSale openSessions totalSessions paidRevenueSatang paidOrders checkedIn admissionsTotal} · range{from to prevFrom nextFrom}
//      days[{localDate n sold held cap closedByShop cancelled}] · sessions[{id startsAt endsAt localDate status effectiveStatus cutoffAt effectiveCutoff cutoffFromSetting capacity sold held reserved left leftByGroup orderCount}]
//      types[{id name nameEn description priceSatang quota active sortOrder validDays maxEntries soldAllSessions}] · k11 · k2Minutes · perms{canCreate canSessions canQuota canTypes canSell canMarkPaid canCheckin canSettings canSettingsMoney}
//      panel (เมื่อส่ง sessionId) {typeRows[{ticketTypeId quota sold held left}] · groupRows[{group quota sold held left hasRow k11Suggest}]×4 · leftForCounter{[type]:n} · canEditTime editTimeReason canCancel cancelReason cancelledAt}
// SN-5 listSessionOrders ⇒ {rows[{id orderNo code buyerName buyerPhone qty totalSatang status paidAt createdAt group canMarkPaid canCancel}], total, page} · ORDER BY createdAt DESC, id DESC
// SN-6 previewTypeDefaultQuota ⇒ {futureOpen, fail[{sessionId startsAt sold held}] ≤ 50, failTotal, tooMany} · validityOf({now, startsAt, endsAt, validDays}) ⇒ {validFrom, validTo, lastDay "YYYY-MM-DD"} | null
// ═══ OC ═══
// OC-1 ผลสำเร็จอาจไม่มี ok — ข้อสอบยอม {ok:true,…} หรือวัตถุที่ไม่มี ok:false · OC-2 ออราเคิลที่ว่าง = เรียก sessionLeftTx ของ quota.ts ตรง (มติรอบ 4) ต่อรอบ × (null + 4 กลุ่ม) ด้วยประเภท active
// OC-3 นับคำสั่ง = Prisma query event ของ client ที่ส่งใน opts.db · OC-4 "เปิดขาย" = รอบ OPEN และ now < effectiveCutoff และอีเวนต์ไม่ ENDED/CANCELLED (Q1)
// OC-5 cancelledAt ทดสอบด้วยแถว AuditLog ที่แทรกเอง (ไม่พึ่ง a2) · ถอยไป updatedAt เมื่อไม่มีแถว
//
// 🔴 ร้านชั่วคราว slug `trips-k12a2v-*` · ยังไม่มีตัวอ่าน = NOTBUILT · PC = ตัวควบคุม · exit FAIL 1 · NOTBUILT 2 · เขียว 0
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.2a2v.mts
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-k1.2a2v";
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
const record = (id: string, name: string, res: Res, why: string) => { cks.push({ id, res, why }); const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ "; console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`); };
const ONLY = (process.env.K12_ONLY ?? "").split(",").map((x) => x.trim()).filter(Boolean); // ใช้เฉพาะรันตัวกลายพันธุ์ (รันทางการไม่ตั้ง)
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => { if (ONLY.length && !id.startsWith("PC-") && !ONLY.includes(id)) { record(id, name, "SKIP", "K12_ONLY"); return; } try { await fn(); record(id, name, "PASS", ""); } catch (e) { record(id, name, e instanceof NotBuilt ? "NOTBUILT" : "FAIL", e instanceof AssertFail || e instanceof NotBuilt ? e.message : `throw: ${errMsg(e)}`); } };
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.replace(/-\d+$/, "") === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length} · ยังไม่สร้าง ${m.filter((c) => c.res === "NOTBUILT").length}`); };
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `k12v_${p}_${Date.now().toString(36)}${hex(3)}`;
const ikey = () => `qck12v${hex(6)}`;
const SLUG = "trips-k12a2v-", EMAIL_PREFIX = "trips-k12a2v-";
const addMin = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
const thaiDate = (d: Date) => new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
const TH = (ymd: string, hm = "00:00") => new Date(`${ymd}T${hm}:00+07:00`);
const DAY = 86_400_000;
const GROUPS = ["WEB", "COUNTER", "AGENT_PORTAL", "OTA"];
const keysOf = (o: unknown) => Object.keys(asRec(o) ?? {}).sort();

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 20 });
const q = async <T extends pg.QueryResultRow = pg.QueryResultRow>(sql: string, params: unknown[] = []) => (await pool.query<T>(sql, params)).rows;
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string) => { if (!colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [t])); return colCache.get(t) ?? []; };
async function insertRow(table: string, vals: Rec): Promise<string> {
  const v: Rec = { ...vals }; const cs = await cols(table); const names = new Set(cs.map((c) => c.column_name)); for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of cs) { if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue; const t = c.data_type; if (c.column_name === "id") { v.id = rid("id"); continue; }
    v[c.column_name] = c.column_name.endsWith("At") || t.startsWith("timestamp") ? new Date() : t === "text" ? `qc${hex(4)}` : t === "integer" ? 0 : t === "boolean" ? false : t === "jsonb" ? "{}" : null; }
  const keys = Object.keys(v); await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  let pending = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
}
async function cleanupUsers() { try { const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id); if (!us.length) return; for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } } await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); } catch { /* */ } }
const tenantIds: string[] = [];

let exitCode = 1;
const appMods: Rec[] = [];
try {
  try { const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id); if (stale.length) await cleanupTenants(stale); await cleanupUsers(); } catch { /* */ }
  const DBI = await tryImport("@/lib/core/db"); if (DBI.mod) appMods.push(DBI.mod);
  const SVC = await tryImport("@/lib/modules/ticket/service"), FAC = await tryImport("@/lib/modules/ticket"), QUO = await tryImport("@/lib/modules/ticket/quota");
  const SCR = await tryImport("@/lib/modules/ticket/screens"), VAL = await tryImport("@/lib/modules/ticket/validity"), SET = await tryImport("@/lib/core/settings");
  const prisma = DBI.mod?.prisma;
  const svcFn = (n: string): AnyFn => { const f = SVC.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`service ไม่มี ${n}`); return f as AnyFn; };
  const R = (n: string): AnyFn => { const f = FAC.mod?.[n] ?? SCR.mod?.[n] ?? VAL.mod?.[n]; if (typeof f !== "function") nb(`ยังไม่มี ${n}`); return f as AnyFn; };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { return asRec(await f(...a)) ?? { ok: "NULL" }; } catch (e) { if (e instanceof NotBuilt || e instanceof AssertFail) throw e; return { ok: "THROW", e: errMsg(e) }; } };
  const rd = async (n: string, ...a: unknown[]): Promise<Rec> => { const r = await call(R(n), ...a); ok(r.ok !== false && r.ok !== "THROW" && r.ok !== "NULL", `${n}: ${fmt(r)}`); return r; };
  const codeR = (r: Rec, code: string, w: string) => ok(r.ok === false && r.code === code, `${w}: ต้อง ${code} ได้ ${fmt(r)}`);
  const sellable = (): Rec => asRec(FAC.mod?.ticketSellable) ?? {};

  // ── ร้าน/ผู้ใช้ ──
  const tA = rid("tA"), tB = rid("tB"), uA = rid("uA"), uB = rid("uB"), uBig = rid("uBig"), uL = rid("uL"); let setupErr = ""; const U: Record<string, string> = {};
  try {
    for (const [id, tag] of [[tA, "a"], [tB, "b"]] as const) { await insertRow("Tenant", { id, name: `ทดสอบ K1.2a2v ${tag}`, slug: `${SLUG}${STAMP}-${tag}`, updatedAt: new Date() }); tenantIds.push(id); }
    for (const [id, t, tag] of [[uA, tA, "a"], [uB, tB, "b"], [uBig, tA, "big"], [uL, tA, "list"]] as const) await insertRow("BusinessUnit", { id, tenantId: t, type: "TICKET", name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: "{}", updatedAt: new Date() });
    for (const [tag, tenantId, role, perms] of [["oa", tA, "OWNER", {}], ["ob", tB, "OWNER", {}], ["none", tA, "STAFF", {}], ["order", tA, "STAFF", { "ticket.order.create": true }]] as const) {
      const id = rid(`u${tag}`); U[tag] = id; await insertRow("User", { id, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: tag, updatedAt: new Date() });
      await insertRow("Membership", { id: rid(`mb${tag}`), userId: id, tenantId, role, unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    }
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านไม่สำเร็จ: ${setupErr}`); }
  const ctxA = { tenantId: tA, unitId: uA }; const as = (u = "oa", t = tA) => ({ tenantId: t, actorUserId: U[u] });
  const NOW = new Date(Math.ceil(Date.now() / 60_000) * 60_000);
  const START = new Date(Date.UTC(new Date(NOW.getTime() + 3 * DAY).getUTCFullYear(), new Date(NOW.getTime() + 3 * DAY).getUTCMonth(), new Date(NOW.getTime() + 3 * DAY).getUTCDate(), 3, 0, 0));
  const mkEvent = async (ctx: Rec, name: string, types: { name: string; quota: number; price?: number }[], publish = true) => {
    const ev = asRec(await svcFn("createEvent")(ctx, { name, venue: "ลาน", startAt: START, endAt: addMin(START, 120) })) ?? {};
    const ids: string[] = []; for (const [i, t] of types.entries()) ids.push(String((asRec(await svcFn("addTicketType")(ctx, String(ev.id), { name: t.name, priceSatang: t.price ?? 100 * (i + 1), quota: t.quota, sortOrder: i })) ?? {}).id));
    if (publish) await svcFn("publishEvent")(ctx, String(ev.id));
    return { id: String(ev.id), types: ids, s: (await q<{ id: string }>(`SELECT id FROM "TicketSession" WHERE "eventId" = $1`, [ev.id]))[0]?.id ?? "" };
  };
  const addSessions = async (unitId: string, evId: string, types: string[], ats: Date[], o: { status?: string; capacity?: number | null; rows?: boolean } = {}) => {
    const ids = ats.map(() => rid("s"));
    await pool.query(`INSERT INTO "TicketSession" (id, "tenantId", "unitId", "eventId", "startsAt", "endsAt", "localDate", status, capacity, sold, held, reserved, version, "updatedAt")
      SELECT x.id, $1, $2, $3, x.at, x.at + interval '1 hour', ((x.at AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Bangkok')::date, $6, $7, 0, 0, 0, 0, now() FROM unnest($4::text[], $5::timestamp[]) AS x(id, at)`, [tA, unitId, evId, ids, ats, o.status ?? "OPEN", o.capacity ?? null]);
    if (o.rows !== false) for (const t of types) await pool.query(`INSERT INTO "TicketChannelQuota" (id, "tenantId", "unitId", "sessionId", "ticketTypeId", channel, quota, sold, held, "updatedAt")
      SELECT 'q' || x || substr(md5($3), 1, 10), $1, $2, x, $3, '*', (SELECT quota FROM "TicketType" WHERE id = $3), 0, 0, now() FROM unnest($4::text[]) x`, [tA, unitId, t, ids]);
    return ids;
  };
  const order = (ctx: Rec, eventId: string, lines: [string, number][], extra: Rec = {}) => call(svcFn("createOrder"), ctx, { eventId, buyerName: "ผู้ซื้อ", lines: lines.map(([ticketTypeId, qty]) => ({ ticketTypeId, qty })), ...extra });
  const sctx = (ch = "COUNTER") => ({ tenantId: tA, unitId: uA, channel: ch, actor: { kind: "STAFF", userId: U.oa ?? "x" }, now: NOW, locale: "th" });
  const line = (eventId: string, slotId: string, pax: [string, number][]) => ({ productKind: "TICKET", unitId: uA, productId: eventId, slotId, pax: pax.map(([paxTypeId, qty]) => ({ paxTypeId, qty })) });
  const hold = async (ch: string, eventId: string, slotId: string, pax: [string, number][]) => { const L = [line(eventId, slotId, pax)]; const s = sellable(); const qq = asRec(await (s.quote as AnyFn).call(s, sctx(ch), { lines: L })) ?? {}; const out: Rec = { ...(asRec(await (s.hold as AnyFn).call(s, sctx(ch), { quote: { lines: L }, quoteId: asRec(qq.value)?.quoteId, idempotencyKey: ikey() })) ?? {}) }; out._quoteId = asRec(qq.value)?.quoteId; return out; };
  /** ออราเคิลที่ว่าง (OC-2): sessionLeftTx ของ quota.ts ตรง */
  const oracle = async (eventId: string, unitId = uA) => {
    const g = { tenantId: tA, unitId }; const f = (n: string) => QUO.mod?.[n] as AnyFn;
    const ss = (await f("sessionsOfEventTx")(prisma, g, eventId)) as Rec[]; const rows = (await f("quotaRowsOfSessionsTx")(prisma, g, ss.map((s) => s.id))) as Rec[];
    const types = ((await f("typesOfEventTx")(prisma, g, eventId)) as Rec[]).filter((t) => t.active === true);
    const out = new Map<string, { left: number; byGroup: Record<string, number>; counter: Record<string, number> }>();
    for (const s of ss) { const tot = asRec(await f("sessionLeftTx")(prisma, g, s, rows, types, null)) ?? {}; const bg: Record<string, number> = {}; let counter: Record<string, number> = {};
      for (const gr of GROUPS) { const r = asRec(await f("sessionLeftTx")(prisma, g, s, rows, types, gr)) ?? {}; bg[gr] = Number(r.publicLeft); if (gr === "COUNTER") counter = (asRec(r.left) ?? {}) as Record<string, number>; }
      out.set(String(s.id), { left: Number(tot.publicLeft), byGroup: bg, counter }); }
    return out;
  };
  const snapAll = async () => JSON.stringify(await q(`SELECT (SELECT md5(coalesce(string_agg(id || sold || held || status || coalesce(capacity, -1) || "updatedAt", ',' ORDER BY id), '')) FROM "TicketSession" WHERE "tenantId" = $1) a,
    (SELECT md5(coalesce(string_agg(id || sold || held || quota, ',' ORDER BY id), '')) FROM "TicketChannelQuota" WHERE "tenantId" = $1) b, (SELECT md5(coalesce(string_agg(id || sold || quota, ',' ORDER BY id), '')) FROM "TicketType" WHERE "tenantId" = $1) c,
    (SELECT count(*) FROM "AuditLog" WHERE "tenantId" = $1) d, (SELECT count(*) FROM "TicketOrder" WHERE "tenantId" = $1) e`, [tA]));
  const A30 = typeof (FAC.mod?.sellAtCounterAs ?? SVC.mod?.sellAtCounterAs) === "function"; // K1.2 a3-0 สร้างแล้ว (ORACLE-EDIT มีเงื่อนไข V-2 V-4)
  // ORACLE-EDIT (ผู้เขียนข้อสอบ 19 ธ.ค. 2569 · K1.2 a3-1 SN-7 · ใบ §8.2.6 "แตะได้ sc … lastDay/validityPreview" · มีเงื่อนไข): เมื่อมีคีย์สวิตช์ OQ261 แล้ว (a3-1)
  //   รอบมีคีย์ lastDay และประเภทมีคีย์ validityPreview เพิ่ม (V-2 V-5) · ค่าตรวจใน qc-trips-k1.2a3 O-11
  const A31 = !!(SET.mod?.getDef as ((k: string) => unknown) | undefined)?.("ticket.sell.openDatedEnabled");
  const needR = () => { ok(!setupErr, setupErr); R("loadTicketEventVM"); };

  // ═══════════════ ฟิกซ์เจอร์หลัก ═══════════════
  let FX: { ev: { id: string; types: string[]; s: string }; s1: string; s2: string; s3: string; s4: string; s5: string; inactive: string } | null = null; let fxErr = "";
  try {
    if (!setupErr && FAC.mod) {
      const ev = await mkEvent(ctxA, "V", [{ name: "ผู้ใหญ่", quota: 20, price: 30000 }, { name: "เด็ก", quota: 10, price: 15000 }, { name: "ปิด", quota: 5, price: 100 }]);
      await svcFn("deactivateTicketType")(ctxA, ev.types[2]);
      const [s1] = await addSessions(uA, ev.id, ev.types, [addMin(START, 1440)], { capacity: 5 });
      const [s2] = await addSessions(uA, ev.id, ev.types, [addMin(START, 2880)], { rows: false });
      const [s3] = await addSessions(uA, ev.id, ev.types, [addMin(START, 1440 + 120)]);
      const [s4] = await addSessions(uA, ev.id, ev.types, [addMin(START, 4320)], { status: "CANCELLED" });
      const [s5] = await addSessions(uA, ev.id, ev.types, [addMin(START, 5760)], { status: "CLOSED" });
      for (const [s, t, g, quota] of [[s3, null, "WEB", 3], [s3, ev.types[0], "COUNTER", 2], [ev.s, null, "OTA", 1]] as const) await insertRow("TicketChannelQuota", { id: rid("q"), tenantId: tA, unitId: uA, sessionId: s, ticketTypeId: t, channel: g, quota, sold: 0, held: 0 });
      await pool.query(`UPDATE "TicketSession" SET "cutoffAt" = $2 WHERE id = $1`, [s1, addMin(START, 1440 - 30)]);
      const o1 = await order(ctxA, ev.id, [[ev.types[0], 2], [ev.types[1], 1]], { sessionId: ev.s }); const o2 = await order(ctxA, ev.id, [[ev.types[0], 1]], { sessionId: s3, channel: "ONLINE" });
      ok(o1.ok === true && o2.ok === true, fmt([o1, o2]));
      await svcFn("markPaid")(ctxA, o1.orderId);
      const code = (await q<{ code: string }>(`SELECT code FROM "TicketAdmission" WHERE "orderId" = $1 LIMIT 1`, [o1.orderId]))[0].code; await svcFn("checkIn")(ctxA, code);
      await pool.query(`UPDATE "TicketAdmission" SET entries = 1 WHERE id = (SELECT id FROM "TicketAdmission" WHERE "orderId" = $1 AND status = 'VALID' LIMIT 1)`, [o1.orderId]); // Q11: entries ≥ 1 นับเช็กอิน
      const h = await hold("LIFF", ev.id, s3, [[ev.types[1], 2]]); ok(h.ok === true, fmt(h));
      const w = asRec(await (SET.mod?.setSettings as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U.oa }, { tenantId: tA }, [{ key: "ticket.sell.cutoffMinutes", scope: "PRODUCT", scopeId: ev.id, value: 60 }, { key: "ticket.channel.quotaPct", scope: "PRODUCT", scopeId: ev.id, value: { WEB: 25, COUNTER: null, AGENT_PORTAL: 10, OTA: null } }], { ackLegalWarn: true })) ?? {};
      ok(w.ok === true, `ตั้ง K2/K11 ${fmt(w)}`);
      FX = { ev, s1, s2, s3, s4, s5, inactive: ev.types[2] };
    }
  } catch (e) { fxErr = errMsg(e); console.log(`  ⚠️ ฟิกซ์เจอร์: ${fxErr}`); }
  const fx = () => { ok(!fxErr && FX, `ฟิกซ์เจอร์ ${fxErr}`); return FX as NonNullable<typeof FX>; };

  // ═══════════════ PC ═══════════════
  console.log("\n── PC: ตัวควบคุม ──");
  await st("PC-1", "ฐาน/โมดูล ticket + quota (ออราเคิล sessionLeftTx) โหลดได้ · ฟิกซ์เจอร์ตั้งได้", () => { ok(SVC.mod && FAC.mod && QUO.mod, `${SVC.err} ${FAC.err} ${QUO.err}`); fx(); });
  await st("PC-2", "ออราเคิลจับความต่างได้: รอบ s3 (null,WEB) quota 3 ขาย ONLINE 1 + ถือ LIFF 2 ⇒ WEB 0 · COUNTER มากกว่า · รอบ s1 capacity 5 ⇒ รวม ≤ 5 · รอบยกเลิกยังคำนวณได้ (ตัวอ่านต้องไม่นับเปิดขาย)", async () => {
    const f = fx(); const o = await oracle(f.ev.id); const a = o.get(f.s3), b = o.get(f.s1); ok(a && b, "ไม่มีรอบ");
    eq([a?.byGroup.WEB, (a?.byGroup.COUNTER ?? 0) > (a?.byGroup.WEB ?? 0), (b?.left ?? 99) <= 5], [0, true, true], "ออราเคิล");
  });
  groupLine("PC");

  // ═══════════════ V. ตัวอ่าน ═══════════════
  console.log("\n── V: ตัวอ่านของจอ ──");
  const evVM = async (extra: Rec = {}, opts: Rec = { now: NOW }) => rd("loadTicketEventVM", as(), { unitId: uA, eventId: fx().ev.id, from: thaiDate(NOW), to: thaiDate(addMin(NOW, 13 * 1440)), ...extra }, opts);
  await st("V-1", "loadTicketEventVM: left = sessionLeftTx(null).publicLeft และ leftByGroup = sessionLeftTx(group).publicLeft ครบ 4 กลุ่ม ทุกรอบ (มีแถวช่องทาง/ไม่มี/ไม่มีแถว (type,\"*\")/ความจุ/hold ค้าง)", async () => {
    needR(); const f = fx(); const vm = await evVM(); const o = await oracle(f.ev.id); const bad: string[] = [];
    for (const s of asArr(vm.sessions)) { const x = o.get(String(s.id)); if (!x) { bad.push(`ไม่มีในออราเคิล ${s.id}`); continue; } if (s.left !== x.left) bad.push(`${String(s.id).slice(-5)} left ${s.left} ≠ ${x.left}`); if (!isDeepStrictEqual(asRec(s.leftByGroup), x.byGroup)) bad.push(`${String(s.id).slice(-5)} leftByGroup ${fmt(s.leftByGroup)} ≠ ${fmt(x.byGroup)}`); }
    eq(asArr(vm.sessions).length, 6, "จำนวนรอบในช่วง (รวมยกเลิก/ปิด)"); eq(bad, [], "ที่ว่าง");
  });
  await st("V-2", "รอบ: คีย์ครบ (SN-4) · effectiveCutoff = cutoffAt ?? startsAt − K2(60) · cutoffFromSetting · effectiveStatus CANCELLED/CLOSED/CUTOFF/OPEN (opts.now หลัง cutoff ⇒ CUTOFF) · sold/held/orderCount จริง", async () => {
    needR(); const f = fx(); const vm = await evVM(); const by = new Map(asArr(vm.sessions).map((s) => [String(s.id), s]));
    // ORACLE-EDIT (K1.2 a3-0 §8.2.1 A3-M1 · มีเงื่อนไข): เมื่อมี sellAtCounterAs แล้ว รอบมีคีย์ pendingOrders เพิ่ม
    eq(keysOf(by.get(f.ev.s)), ["capacity", "cutoffAt", "cutoffFromSetting", "effectiveCutoff", "effectiveStatus", "endsAt", "held", "id", ...(A31 ? ["lastDay"] : []), "left", "leftByGroup", "localDate", "orderCount", ...(A30 ? ["pendingOrders"] : []), "reserved", "sold", "startsAt", "status"], A31 ? "คีย์ (ORACLE-EDIT a3-1: +lastDay)" : "คีย์");
    const c = (id: string) => new Date(String(by.get(id)?.effectiveCutoff)).toISOString();
    eq([c(f.ev.s), by.get(f.ev.s)?.cutoffFromSetting, c(f.s1), by.get(f.s1)?.cutoffFromSetting], [addMin(START, -60).toISOString(), true, addMin(START, 1440 - 30).toISOString(), false], "cutoff");
    eq([f.s4, f.s5, f.ev.s].map((x) => by.get(x)?.effectiveStatus), ["CANCELLED", "CLOSED", "OPEN"], "สถานะ");
    eq([by.get(f.ev.s)?.sold, by.get(f.ev.s)?.orderCount, by.get(f.s3)?.sold, by.get(f.s3)?.held], [3, 1, 1, 2], "ยอด");
    const late = await evVM({}, { now: addMin(START, -30) }); eq(asArr(late.sessions).find((s) => s.id === f.ev.s)?.effectiveStatus, "CUTOFF", "CUTOFF");
  });
  await st("V-3", "summary (คำสั่งเดียว): sold/held/stillForSale (= Σ left รอบเปิดขาย Q1) · openSessions/totalSessions ไม่นับยกเลิก · paidRevenueSatang/paidOrders · checkedIn (Q11: CHECKED_IN หรือ entries ≥ 1) · admissionsTotal (VALID+CHECKED_IN)", async () => {
    needR(); const f = fx(); const vm = await evVM(); const sm = asRec(vm.summary) ?? {}; const o = await oracle(f.ev.id);
    const open = [f.ev.s, f.s1, f.s2, f.s3]; const still = open.reduce((a, x) => a + (o.get(x)?.left ?? 0), 0);
    const paid = (await q<{ n: number; s: number }>(`SELECT count(*)::int n, coalesce(sum("totalSatang"), 0)::int s FROM "TicketOrder" WHERE "eventId" = $1 AND status = 'PAID'`, [f.ev.id]))[0];
    eq(keysOf(sm), ["admissionsTotal", "checkedIn", "held", "openSessions", "paidOrders", "paidRevenueSatang", "sold", "stillForSale", "totalSessions"], "คีย์");
    eq([sm.sold, sm.held, sm.stillForSale, sm.openSessions, sm.totalSessions, sm.paidRevenueSatang, sm.paidOrders, sm.checkedIn, sm.admissionsTotal], [4, 2, still, 4, 5, paid.s, paid.n, 2, 4], "ค่า");
  });
  await st("V-4", "range ค่าเริ่ม 14 วัน (from=วันไทยของ now · to=+13) · prevFrom/nextFrom · days[] รวมต่อวัน {localDate n sold held cap closedByShop cancelled} · ช่วง 63 วัน ⇒ VALIDATION", async () => {
    needR(); const f = fx(); const vm = await rd("loadTicketEventVM", as(), { unitId: uA, eventId: f.ev.id }, { now: NOW }); const rg = asRec(vm.range) ?? {};
    eq([rg.from, rg.to, rg.prevFrom, rg.nextFrom], [thaiDate(NOW), thaiDate(addMin(NOW, 13 * 1440)), thaiDate(addMin(NOW, -14 * 1440)), thaiDate(addMin(NOW, 14 * 1440))], "range");
    const d1 = asArr(vm.days).find((d) => d.localDate === thaiDate(addMin(START, 1440))); eq(keysOf(d1), ["cancelled", "cap", "closedByShop", "held", "localDate", "n", ...(A30 ? ["pendingOrders"] : []), "sold"], "คีย์วัน"); // ORACLE-EDIT (a3-0 · มีเงื่อนไข) days[].pendingOrders eq([d1?.n, d1?.sold, d1?.held], [2, 1, 2], "วัน s1+s3");
    const o = await oracle(f.ev.id); const cap = [f.s1, f.s3].reduce((a, x) => a + (o.get(x)?.left ?? 0), 0) + 1 + 2; eq(d1?.cap, cap, "cap = Σ (ขาย + ถือ + ที่ว่าง) ของรอบไม่ยกเลิก (นิยามผู้สร้าง · ตรึง r1)");
    codeR(await call(R("loadTicketEventVM"), as(), { unitId: uA, eventId: f.ev.id, from: thaiDate(NOW), to: thaiDate(addMin(NOW, 62 * 1440)) }, { now: NOW }), "VALIDATION", "63 วัน");
  });
  await st("V-5", "types[] (active+inactive · เรียง sortOrder · soldAllSessions) · k11 {กลุ่ม:pct|null} · k2Minutes 60 · event · canMarkPaid · perms (OWNER ทั้งหมด true · STAFF order.create ⇒ canSell เท่านั้น)", async () => {
    needR(); const f = fx(); const vm = await evVM();
    eq(asArr(vm.types).map((t) => [t.id, t.active, t.soldAllSessions]), [[f.ev.types[0], true, 3], [f.ev.types[1], true, 1], [f.inactive, false, 0]], "types");
    eq(keysOf(asArr(vm.types)[0]), ["active", "description", "id", "maxEntries", "name", "nameEn", "priceSatang", "quota", "soldAllSessions", "sortOrder", "validDays", ...(A31 ? ["validityPreview"] : [])], A31 ? "คีย์ type (ORACLE-EDIT a3-1: +validityPreview)" : "คีย์ type");
    eq([vm.k11, vm.k2Minutes, vm.canMarkPaid], [{ WEB: 25, COUNTER: null, AGENT_PORTAL: 10, OTA: null }, 60, true], "k11/k2");
    const pk = ["canCancel", "canCheckin", "canCreate", "canMarkPaid", "canQuota", "canSell", "canSessions", "canSettings", "canSettingsMoney", "canTypes"].filter((k) => k !== "canCancel");
    eq(keysOf(vm.perms), pk, "คีย์ perms"); ok(pk.every((k) => asRec(vm.perms)?.[k] === true), `OWNER ${fmt(vm.perms)}`);
    const st2 = await rd("loadTicketEventVM", as("order"), { unitId: uA, eventId: f.ev.id }, { now: NOW }); eq(pk.filter((k) => asRec(st2.perms)?.[k] === true), ["canSell"], "STAFF order");
  });
  await st("V-6", "แผงรอบ (sessionId): typeRows · groupRows ×4 (มีแถว ⇒ ค่าแถว · ไม่มีแถว ⇒ i1c · hasRow · k11Suggest = floor(pct×ฐาน/100)) · leftForCounter = sessionLeftTx(COUNTER).left · canEditTime/canCancel false + เหตุ เมื่อมีคนซื้อ", async () => {
    needR(); const f = fx(); const vm = await evVM({ sessionId: f.s3 }); const p = asRec(vm.panel) ?? {}; const o = await oracle(f.ev.id);
    eq(keysOf(p), ["canCancel", "canEditTime", "cancelReason", "cancelledAt", "editTimeReason", "groupRows", "leftForCounter", "typeRows"], "คีย์แผง");
    const gr = new Map(asArr(p.groupRows).map((g) => [String(g.group), g])); eq([...gr.keys()].sort(), [...GROUPS].sort(), "4 กลุ่ม");
    const i1c = async (g: string) => (await q<{ sold: number; held: number }>(`SELECT sold, held FROM ticket_v2_i1c($1, $2, $3, NULL, $4)`, [tA, uA, f.s3, g]))[0];
    const web = gr.get("WEB"); eq([web?.hasRow, web?.quota, web?.sold, web?.held, web?.left], [true, 3, 1, 2, 0], "WEB มีแถว");
    for (const g of ["COUNTER", "AGENT_PORTAL", "OTA"]) { const x = gr.get(g); const c = await i1c(g); eq([x?.hasRow, x?.quota, x?.sold, x?.held, x?.left], [false, null, c.sold, c.held, null], `${g} ไม่มีแถว`); }
    const base = asArr(vm.types).filter((t) => t.active === true).reduce((a, t) => a + Number(t.quota), 0); eq([gr.get("WEB")?.k11Suggest, gr.get("AGENT_PORTAL")?.k11Suggest, gr.get("COUNTER")?.k11Suggest], [Math.floor((25 * base) / 100), Math.floor((10 * base) / 100), null], "k11Suggest");
    eq(asRec(p.leftForCounter), o.get(f.s3)?.counter, "leftForCounter");
    eq(asArr(p.typeRows).map((t) => t.ticketTypeId).sort(), [f.ev.types[0], f.ev.types[1]].sort(), "typeRows active"); eq([p.canEditTime, p.canCancel, typeof p.editTimeReason === "string" && !!p.editTimeReason], [false, false, true], "แก้/ยกเลิก");
  });
  await st("V-7", "cancelledAt (D4 · OC-5): รอบ CANCELLED มีแถว audit ticket.session.status after.status CANCELLED ⇒ = createdAt ของแถวล่าสุด · ไม่มีแถว ⇒ updatedAt · รอบไม่ยกเลิก ⇒ null", async () => {
    needR(); const f = fx(); const at = new Date(Math.max(Date.now(), ((await q<{ c: Date }>(`SELECT "createdAt" c FROM "TicketSession" WHERE id = $1`, [f.s4]))[0].c).getTime() + 1000)); // ORACLE-FIX r1 (ผู้คุม ทาง ก): แถว audit ลงเวลาหลังสร้างรอบ
    await insertRow("AuditLog", { id: rid("al"), tenantId: tA, unitId: uA, actorType: "USER", actorId: U.oa, action: "ticket.session.status", targetType: "TicketSession", targetId: f.s4, after: { sessionId: f.s4, status: "CANCELLED" }, createdAt: at });
    const p1 = asRec((await evVM({ sessionId: f.s4 })).panel) ?? {}; eq(new Date(String(p1.cancelledAt)).toISOString(), at.toISOString(), "จาก audit");
    const [s6] = await addSessions(uA, f.ev.id, f.ev.types, [addMin(START, 7000)], { status: "CANCELLED" }); const upd = (await q<{ u: Date }>(`SELECT "updatedAt" u FROM "TicketSession" WHERE id = $1`, [s6]))[0].u;
    eq(new Date(String((asRec((await evVM({ sessionId: s6, to: thaiDate(addMin(NOW, 20 * 1440)) })).panel) ?? {}).cancelledAt)).toISOString(), upd.toISOString(), "ถอย updatedAt");
    eq((asRec((await evVM({ sessionId: f.s3 })).panel) ?? {}).cancelledAt ?? null, null, "ไม่ยกเลิก");
  });
  await st("V-8", "loadTicketListVM: คีย์ครบ (SN-3) · ไม่นับรอบยกเลิก · openSessions (Q1) · stillForSale = Σ left รอบเปิดขาย (ออราเคิล) · nextSession · typeCount (active) · minPriceSatang · archived ไม่แสดง · defaultTypesFromK3 3 แถว · openDatedEnabled false", async () => {
    needR(); const f = fx(); const arch = await mkEvent(ctxA, "Vอาร์ไคฟ์", [{ name: "x", quota: 1 }]); await svcFn("archiveEvent")(ctxA, arch.id);
    const vm = await rd("loadTicketListVM", as(), { unitId: uA }, { now: NOW }); const e = asArr(vm.events).find((x) => x.id === f.ev.id); ok(e, "ไม่มีอีเวนต์");
    eq(keysOf(e), ["endAt", "held", "id", "minPriceSatang", "name", "nameEn", "nextSession", "openSessions", "saleMode", "sold", "startAt", "status", "stillForSale", "typeCount", "venue"], "คีย์");
    const o = await oracle(f.ev.id); const still = [f.ev.s, f.s1, f.s2, f.s3].reduce((a, x) => a + (o.get(x)?.left ?? 0), 0);
    eq([e?.openSessions, e?.sold, e?.held, e?.stillForSale, e?.typeCount, e?.minPriceSatang, asRec(e?.nextSession)?.id], [4, 4, 2, still, 2, 15000, f.ev.s], "ค่า");
    ok(!asArr(vm.events).some((x) => x.id === arch.id), "archived ต้องไม่แสดง"); eq([asArr(vm.defaultTypesFromK3).length, vm.openDatedEnabled], [3, false], "K3/openDated");
  });
  await st("V-9", "งบคิวรี (OC-3 · opts.db): loadTicketListVM ≤ 8 · loadTicketEventVM + แผง + cancelledAt ≤ 18 · จำนวนเท่ากันที่ 140 กับ 620 รอบ", async () => {
    needR(); const PC = await tryImport("@prisma/client"), PA = await tryImport("@prisma/adapter-pg");
    const cl = new (PC.mod?.PrismaClient as new (o: Rec) => Rec)({ adapter: new (PA.mod?.PrismaPg as new (o: Rec) => unknown)({ connectionString: process.env.DATABASE_URL }), log: [{ emit: "event", level: "query" }] });
    let n = 0; (cl.$on as AnyFn).call(cl, "query", () => { n++; });
    try {
      const counts: number[][] = [];
      for (const k of [140, 620]) {
        const cB = { tenantId: tA, unitId: uBig }; const ev = await mkEvent(cB, `Vbig${k}`, [{ name: "a", quota: 9 }, { name: "b", quota: 9 }]);
        const ss = await addSessions(uBig, ev.id, ev.types, Array.from({ length: k - 1 }, (_, i) => addMin(START, (i + 1) * 15)));
        await pool.query(`UPDATE "TicketSession" SET status = 'CANCELLED' WHERE id = $1`, [ss[0]]);
        n = 0; await rd("loadTicketListVM", as(), { unitId: uBig }, { now: NOW, db: cl }); const a = n;
        n = 0; await rd("loadTicketEventVM", as(), { unitId: uBig, eventId: ev.id, from: thaiDate(NOW), to: thaiDate(addMin(NOW, 13 * 1440)), sessionId: ss[0] }, { now: NOW, db: cl }); counts.push([a, n]);
        await pool.query(`UPDATE "TicketEvent" SET "archivedAt" = now() WHERE id = $1`, [ev.id]);
      }
      console.log(`     ℹ️ V-9 คำสั่ง: 140 รอบ ${fmt(counts[0])} · 620 รอบ ${fmt(counts[1])}`);
      ok(counts[0][0] > 0, "ไม่ได้ดักคิวรี (opts.db ไม่ถูกใช้)"); ok(counts[0][0] <= 8 && counts[0][1] <= 18, `งบ ${fmt(counts[0])}`); eq(counts[1], counts[0], "ไม่ขึ้นกับจำนวนรอบ");
    } finally { try { await (cl.$disconnect as AnyFn).call(cl); } catch { /* */ } }
  });
  await st("V-10", "listSessionOrders: เรียง createdAt DESC, id DESC (createdAt เท่ากัน) · แบ่งหน้าไม่ข้าม/ไม่ซ้ำ · total · qty · group (LIFF⇒WEB · STAFF⇒COUNTER · ONLINE⇒WEB) · canMarkPaid (PENDING ∧ สิทธิ์ ∧ อีเวนต์ไม่ยกเลิก) · pageSize > 50 ⇒ VALIDATION", async () => {
    needR(); const ev = await mkEvent(ctxA, "V10", [{ name: "V10", quota: 99 }]); const ids: string[] = [];
    for (let i = 0; i < 7; i++) { const r = await order(ctxA, ev.id, [[ev.types[0], 1 + (i % 2)]], i % 3 === 0 ? { channel: "ONLINE" } : {}); ids.push(String(r.orderId)); }
    const hb = await hold("LIFF", ev.id, ev.s, [[ev.types[0], 1]]); const s = sellable(); const cf = asRec(await (s.confirm as AnyFn).call(s, sctx("LIFF"), { holdIds: (asRec(hb.value)?.holdIds as unknown[]) ?? [], idempotencyKey: ikey(), quoteId: hb._quoteId, booker: { name: "x" }, pay: { method: "PAY_NOW" } })) ?? {};
    await pool.query(`UPDATE "TicketOrder" SET "createdAt" = '2027-01-01 00:00:00' WHERE "eventId" = $1`, [ev.id]); await svcFn("markPaid")(ctxA, ids[0]);
    const pages: Rec[][] = []; let total = -1;
    for (let p = 1; p <= 3; p++) { const r = await rd("listSessionOrders", as(), { unitId: uA, sessionId: ev.s, page: p, pageSize: 3 }); pages.push(asArr(r.rows)); total = Number(r.total); }
    const all = pages.flat(); const want = (await q<{ id: string }>(`SELECT id FROM "TicketOrder" WHERE "sessionId" = $1 ORDER BY "createdAt" DESC, id DESC`, [ev.s])).map((x) => x.id);
    eq([all.map((x) => x.id), total], [want, want.length], "ลำดับ/ครบ");
    const by = new Map(all.map((x) => [String(x.id), x])); eq([by.get(ids[1])?.group, by.get(ids[0])?.group, by.get(ids[1])?.qty, by.get(ids[0])?.canMarkPaid, by.get(ids[1])?.canMarkPaid], ["COUNTER", "WEB", 2, false, true], "ฟิลด์");
    ok(cf.ok === true, `confirm LIFF ${fmt(cf)}`); eq(by.get(String(asArr(cf.value)[0]?.bookingId))?.group, "WEB", "LIFF ⇒ WEB");
    codeR(await call(R("listSessionOrders"), as(), { unitId: uA, sessionId: ev.s, page: 1, pageSize: 51 }), "VALIDATION", "pageSize");
  });
  await st("V-11", "previewTypeDefaultQuota: ไม่เขียนฐาน · futureOpen = รอบไม่ยกเลิกที่ยังไม่เริ่ม (รวม CLOSED) · fail = รอบที่ sold+held > quota พร้อมตัวเลข · ตรงกับผลจริงของ setTypeDefaultQuota(FUTURE_OPEN) ถ้ามี · tooMany เมื่อ > 500", async () => {
    needR(); const f = fx(); const before = await snapAll();
    const p = await rd("previewTypeDefaultQuota", as(), { unitId: uA, ticketTypeId: f.ev.types[1], quota: 1 }, { now: NOW }); eq(await snapAll(), before, "เขียนฐาน");
    const fut = (await q<{ n: number }>(`SELECT count(*)::int n FROM "TicketSession" WHERE "eventId" = $1 AND status <> 'CANCELLED' AND "startsAt" > $2`, [f.ev.id, NOW]))[0].n;
    const fails = await q<{ id: string; sold: number; held: number }>(`SELECT s.id, q.sold, q.held FROM "TicketSession" s JOIN "TicketChannelQuota" q ON q."sessionId" = s.id AND q."ticketTypeId" = $2 AND q.channel = '*' WHERE s."eventId" = $1 AND s.status <> 'CANCELLED' AND s."startsAt" > $3 AND q.sold + q.held > 1 ORDER BY s."startsAt"`, [f.ev.id, f.ev.types[1], NOW]);
    eq([p.futureOpen, p.failTotal, asArr(p.fail).map((x) => [x.sessionId, x.sold, x.held]).sort(), p.tooMany], [fut, fails.length, fails.map((x) => [x.id, x.sold, x.held]).sort(), false], "ผล");
    const apply = FAC.mod?.setTypeDefaultQuota as AnyFn | undefined;
    if (typeof apply === "function") { const r = await call(apply, as(), { unitId: uA, ticketTypeId: f.ev.types[1], quota: 1, applyTo: "FUTURE_OPEN" }); ok(p.failTotal ? r.code === "QUOTA_BELOW_SOLD" && asRec(r.details)?.total === p.failTotal : r.applied === p.futureOpen, `เทียบผลจริง ${fmt(r)}`); }
    const big = await mkEvent({ tenantId: tA, unitId: uBig }, "V11big", [{ name: "x", quota: 3 }]); await addSessions(uBig, big.id, big.types, Array.from({ length: 501 }, (_, i) => addMin(START, (i + 1) * 20)));
    eq((await rd("previewTypeDefaultQuota", as(), { unitId: uBig, ticketTypeId: big.types[0], quota: 4 }, { now: NOW })).tooMany, true, "tooMany");
  });
  await st("V-12", "ตัวอ่านทุกตัวไม่เขียนฐาน (รอบ/แถว/ประเภท/ออเดอร์/audit คงเดิม)", async () => {
    needR(); const f = fx(); const before = await snapAll();
    await rd("loadTicketListVM", as(), { unitId: uA }, { now: NOW }); await evVM({ sessionId: f.s2 }); await evVM({ sessionId: f.s4 }); await rd("listSessionOrders", as(), { unitId: uA, sessionId: f.ev.s, page: 1, pageSize: 20 });
    eq(await snapAll(), before, "เขียนฐาน");
  });
  await st("V-13", "สิทธิ์/ข้ามร้าน: ผู้ใช้ร้าน B ⇒ NOT_FOUND ทุกตัวอ่าน · STAFF ไม่มีสิทธิ์ตั๋ว ⇒ listSessionOrders/previewTypeDefaultQuota FORBIDDEN", async () => {
    needR(); const f = fx();
    for (const [n, inp] of [["loadTicketListVM", { unitId: uA }], ["loadTicketEventVM", { unitId: uA, eventId: f.ev.id }], ["listSessionOrders", { unitId: uA, sessionId: f.ev.s, page: 1, pageSize: 20 }], ["previewTypeDefaultQuota", { unitId: uA, ticketTypeId: f.ev.types[0], quota: 5 }]] as const)
      codeR(await call(R(n), as("ob", tB), inp, { now: NOW }), "NOT_FOUND", `${n} ร้านอื่น`);
    codeR(await call(R("listSessionOrders"), as("none"), { unitId: uA, sessionId: f.ev.s, page: 1, pageSize: 20 }), "FORBIDDEN", "ออเดอร์");
    codeR(await call(R("previewTypeDefaultQuota"), as("none"), { unitId: uA, ticketTypeId: f.ev.types[0], quota: 5 }, { now: NOW }), "FORBIDDEN", "preview");
  });
  await st("V-14", "validityOf (D6 · สูตร §8.2): ซื้อก่อนช่วง ⇒ เริ่มวันแรกช่วง · ซื้อวันสุดท้าย 23:50 ไทย ⇒ ใช้ได้ถึงวันสุดท้าย · validDays null ⇒ ถึงวันสุดท้าย · ข้ามเดือน · endsAt 00:00 = ไม่รวมวันนั้น · ซื้อหลังช่วงจบ ⇒ null", () => {
    const v = R("validityOf"); const S = TH("2027-05-01"), E = TH("2027-05-11");
    const n = (x: unknown) => { const r = asRec(x); return r ? [new Date(String(r.validFrom)).toISOString(), new Date(String(r.validTo)).toISOString(), r.lastDay] : null; };
    eq(n(v({ now: TH("2027-04-25", "10:00"), startsAt: S, endsAt: E, validDays: 3 })), [TH("2027-05-01").toISOString(), TH("2027-05-04").toISOString(), "2027-05-03"], "ก่อนช่วง");
    eq(n(v({ now: TH("2027-05-10", "23:50"), startsAt: S, endsAt: E, validDays: 3 })), [TH("2027-05-10").toISOString(), TH("2027-05-11").toISOString(), "2027-05-10"], "23:50 วันสุดท้าย");
    eq(n(v({ now: TH("2027-05-05", "09:00"), startsAt: S, endsAt: E, validDays: null })), [TH("2027-05-05").toISOString(), TH("2027-05-11").toISOString(), "2027-05-10"], "null");
    eq(n(v({ now: TH("2027-05-30", "12:00"), startsAt: TH("2027-05-25"), endsAt: TH("2027-06-10"), validDays: 5 })), [TH("2027-05-30").toISOString(), TH("2027-06-04").toISOString(), "2027-06-03"], "ข้ามเดือน");
    eq(v({ now: TH("2027-05-11", "00:10"), startsAt: S, endsAt: E, validDays: 3 }), null, "หลังช่วง");
  });
  await st("V-15", "D12: loadSettingsForm(…, {domains:[\"ticket\"], unitType:\"TICKET\", scope:\"PRODUCT\", scopeId:eventId}) ไม่ null (ชั้นรายอีเวนต์ใช้ได้ใน b2)", async () => {
    needR(); const f = fx(); const fn = SET.mod?.loadSettingsForm as AnyFn; ok(typeof fn === "function", "ไม่มี loadSettingsForm");
    const r = await fn({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U.oa }, { tenantId: tA }, { unitId: uA, domains: ["ticket"], unitType: "TICKET", scope: "PRODUCT", scopeId: f.ev.id }); ok(r !== null && r !== undefined, "null");
  });
  await st("V-16", "cancelledAt ผ่านทางจริง: ยกเลิกรอบด้วย setSessionStatus ⇒ = createdAt ของแถว audit ที่คำสั่งเขียน · ยกเลิกอีเวนต์รอบเดียวด้วย setEventStatus(CANCELLED, actor) ⇒ = แถว audit ของ syncSingleSessionTx", async () => {
    needR(); const ss = FAC.mod?.setSessionStatus as AnyFn; if (typeof ss !== "function") nb("ยังไม่มี setSessionStatus (a2)");
    const ev = await mkEvent(ctxA, "V16", [{ name: "V16", quota: 5 }]); const [s2] = await addSessions(uA, ev.id, ev.types, [addMin(START, 1440)]);
    const r = asRec(await ss(as(), { unitId: uA, sessionId: s2, status: "CANCELLED" })) ?? {}; ok(r.ok === true, fmt(r));
    const a1 = (await q<{ c: Date }>(`SELECT "createdAt" c FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'ticket.session.status' AND "targetId" = $2 ORDER BY "createdAt" DESC LIMIT 1`, [tA, s2]))[0]?.c; ok(a1, "ไม่มีแถว audit");
    const p1 = asRec((await rd("loadTicketEventVM", as(), { unitId: uA, eventId: ev.id, sessionId: s2 }, { now: NOW })).panel) ?? {}; eq(new Date(String(p1.cancelledAt)).toISOString(), a1.toISOString(), "setSessionStatus");
    const e2 = await mkEvent(ctxA, "V16b", [{ name: "V16b", quota: 5 }]); await svcFn("setEventStatus")(ctxA, e2.id, "CANCELLED", U.oa);
    const a2r = (await q<{ c: Date }>(`SELECT "createdAt" c FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'ticket.session.status' AND "targetId" = $2 ORDER BY "createdAt" DESC LIMIT 1`, [tA, e2.s]))[0]?.c; ok(a2r, "ไม่มีแถว audit ของการซิงก์");
    const p2 = asRec((await rd("loadTicketEventVM", as(), { unitId: uA, eventId: e2.id, sessionId: e2.s }, { now: NOW })).panel) ?? {}; eq(new Date(String(p2.cancelledAt)).toISOString(), a2r.toISOString(), "setEventStatus ซิงก์");
  });
  await st("V-17", "อีเวนต์ > 200 รอบ: loadTicketListVM รวมทุกรอบไม่ตัดเงียบ (250 รอบ · ขายบนรอบท้ายสุด) ⇒ openSessions 250 · sold รวมรอบท้าย · stillForSale = Σ ออราเคิล", async () => {
    needR(); const cB = { tenantId: tA, unitId: uBig }; const ev = await mkEvent(cB, "V17", [{ name: "V17", quota: 4 }]); const ss = await addSessions(uBig, ev.id, ev.types, Array.from({ length: 249 }, (_, i) => addMin(START, (i + 1) * 10)));
    const last = ss[ss.length - 1]; ok((await order(cB, ev.id, [[ev.types[0], 3]], { sessionId: last })).ok === true, "ขายรอบท้าย");
    const vm = await rd("loadTicketListVM", as(), { unitId: uBig }, { now: NOW }); const e = asArr(vm.events).find((x) => x.id === ev.id); ok(e, "ไม่มีอีเวนต์");
    const o = await oracle(ev.id, uBig); const still = [...o.values()].reduce((a, x) => a + x.left, 0);
    console.log(`     ℹ️ V-17 พฤติกรรมจริง: openSessions ${e?.openSessions} · sold ${e?.sold} · stillForSale ${e?.stillForSale} (ออราเคิล ${still})`);
    eq([e?.openSessions, e?.sold, e?.stillForSale], [250, 3, still], "ไม่ตัดเงียบ");
  });
  await st("V-18", "MINOR-10 loadTicketListVM เพดาน 200: 200 อีเวนต์ ⇒ ครบ 200 · hasMore false · 201 อีเวนต์ ⇒ 200 รายการ (ล่าสุดก่อน · ตัวที่เริ่มเก่าสุดหลุด) · hasMore true · ไม่ซ้ำ", async () => {
    needR(); const ids: string[] = [];
    const add = async (i: number) => { const e = asRec(await svcFn("createEvent")({ tenantId: tA, unitId: uL }, { name: `V18-${i}`, startAt: addMin(START, i * 7) })) ?? {}; ids.push(String(e.id)); };
    for (let i = 1; i <= 200; i++) await add(i);
    const v1 = await rd("loadTicketListVM", as(), { unitId: uL }, { now: NOW }); const l1 = asArr(v1.events).map((e) => String(e.id));
    eq([v1.ok, l1.length, new Set(l1).size, v1.hasMore, l1.every((x) => ids.includes(x))], [true, 200, 200, false, true], "200");
    await add(0); const oldest = ids[ids.length - 1];
    const v2 = await rd("loadTicketListVM", as(), { unitId: uL }, { now: NOW }); const l2 = asArr(v2.events).map((e) => String(e.id));
    eq([v2.ok, l2.length, new Set(l2).size, v2.hasMore, l2.includes(oldest), l2[0] === ids[199]], [true, 200, 200, true, false, true], "201");
  });
  groupLine("V");

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : cks.some((c) => c.res === "NOTBUILT") ? 2 : 0;
} catch (e) { record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e)); exitCode = 1; }
finally {
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch { /* */ }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS K1.2 a2v · ตัวอ่านของจอ =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), groups: groupsOut })}`);
process.exit(exitCode);
