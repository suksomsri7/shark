// QC — TRIPS K1.3 รอบ a1 (เต็ม) = ตั๋วซื้อออนไลน์ฝั่งบริการ: si เปิด PUBLIC (hold/confirm) หลังสวิตช์ · ticket/public-buy.ts · markPaid (tender + แปลง hold หลัง POS)
// oracle ของผู้เขียนข้อสอบรอบ 0 — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ผู้คุมตัดสิน · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบ)
// สัญญา: ledger/trips-briefs/K1.3-current.md (ร่าง 2) · K1.3.md §3.1–§3.5 §5 · OQ279 · ผู้ตรวจใบ B1–B3 M1–M9 m1–m5 · ตาราง OC: ledger/wo-notes/trips-K1.3a1-oracle.md
//
// กลุ่ม: PC ตัวควบคุมบวก · G golden (ต้องเขียวทั้งก่อน/หลัง a1 — กันถอย) · S สวิตช์ · P PUBLIC hold/confirm · O ตัวอ่าน/คำสั่งสาธารณะ · M เงิน/แปลง hold · I ข้อคงที่ตัวนับ (ท้ายทุกกลุ่ม)
// NOTBUILT: ข้อของใหม่ทั้งหมด (S P O M ที่ต้องมี needBuilt) ⇒ 🚧 เมื่อยังไม่มี `ticket/public-buy` หรือยังไม่ลงทะเบียน `ticket.sell.onlineEnabled` · หลังสร้างต้องเขียวทุกข้อ
//
// ═══ ตัวกลายพันธุ์ที่ชุดนี้ต้องจับ (ผู้คุมพิสูจน์กัดหลังสร้าง · ≥ 10) ═══
// MU-1  convert ก่อนบล็อก POS (B1)                                 ⇒ M-5 (hold ต้อง ACTIVE หลัง POS ล้ม) · G-8
// MU-2  tender จาก order.channel ONLINE / หรือค่าเริ่ม PROMPTPAY (B2) ⇒ G-2 G-3 G-4
// MU-3  capKey/storedKey ของ PUBLIC ไม่ผูก clientKey (B3)           ⇒ P-3 P-6
// MU-4  confirm ไม่ตรวจ capKey ก่อน replayConfirm (M1)              ⇒ P-10
// MU-5  PUBLIC ใช้ ctx.now (M3)                                     ⇒ P-9
// MU-6  ถือใหม่ไม่ปล่อยของเดิม / ปล่อยแต่ไม่คืน held (M4)           ⇒ P-5 + I
// MU-7  เติมชื่อว่างให้ STAFF ด้วย (M2)                              ⇒ G-6
// MU-8  intent ไม่ตรวจอีเวนต์/รอบปิด (M8)                            ⇒ O-8
// MU-9  ระยะเผื่อ 180 วิ → 0                                         ⇒ O-7
// MU-10 PROMPTPAY ไม่ส่ง shiftId:null (M9)                           ⇒ M-2
// MU-11 publicOrderOf คืน id ภายใน/เบอร์เต็ม                          ⇒ O-1
// MU-12 ผูก Party ตอน confirm (m3)                                   ⇒ P-14 M-11
// MU-13 ไม่ตรวจสวิตช์ชั้น PRODUCT                                    ⇒ S-3
// MU-14 convert ไม่มีเงื่อนไข EXISTS(order PAID)                      ⇒ M-9 (ผ่านเฉพาะเมื่อยกเลิกชนะ ⇒ วน 6 รอบ) · I
// MU-15 markPaidAs ส่ง PROMPTPAY ให้ออเดอร์ STAFF ช่องทาง WEB          ⇒ M-3
// MU-16 convert โยน error ออกจาก markPaid                             ⇒ M-10
//
// 🔴 ร้านชั่วคราว slug `trips-k13a1-*` ลบใน finally · ตัวกระตุ้น/ฟังก์ชัน `_qc_k13a1_*` ลบใน finally · exit FAIL ⇒ 1 · NOTBUILT ⇒ 2 · เขียวครบ ⇒ 0
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.3a1.mts
import { randomBytes, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-k1.3a1";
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
const ONLY = (process.env.K13_ONLY ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  if (ONLY.length && !id.startsWith("PC-") && !ONLY.some((p) => id === p || id.startsWith(`${p}-`))) { record(id, name, "SKIP", "K13_ONLY"); return; }
  try { await fn(); record(id, name, "PASS", ""); }
  catch (e) { record(id, name, e instanceof NotBuilt ? "NOTBUILT" : "FAIL", e instanceof AssertFail || e instanceof NotBuilt ? e.message : `throw: ${errMsg(e)}`); }
};
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.split("-")[0] === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length} · ยังไม่สร้าง ${m.filter((c) => c.res === "NOTBUILT").length}`); };
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `k13a1_${p}_${Date.now().toString(36)}${hex(3)}`;
const ikey = () => `qck13a1${hex(6)}`;
const SLUG = "trips-k13a1-", EMAIL_PREFIX = "trips-k13a1-";
const addMin = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
const DAY = 86_400_000;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ymd = (d: Date) => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 40 });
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
const dropSql: string[] = [];

// ── ข้อคงที่ I-1/I-1c (สำเนาจาก qc-trips-k1.2a4 :149–:175 · นิยามเดียวกัน) ──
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

let exitCode = 1;
const appMods: Rec[] = [];
const touchedEvents: string[] = [];
try {
  try { const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id); if (stale.length) await cleanupTenants(stale); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }
  const DBI = await tryImport("@/lib/core/db"); if (DBI.mod) appMods.push(DBI.mod);
  const SVC = await tryImport("@/lib/modules/ticket/service");
  const FAC = await tryImport("@/lib/modules/ticket");
  const SYS = await tryImport("@/lib/modules/system/service");
  const SET = await tryImport("@/lib/core/settings");
  const REG = await tryImport("@/lib/core/settings/registry");
  const PB = await tryImport("@/lib/modules/ticket/public-buy");
  const prisma = DBI.mod?.prisma;
  const svcFn = (n: string): AnyFn => { const f = SVC.mod?.[n] ?? FAC.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`ticket ไม่มี ${n}`); return f as AnyFn; };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return asRec(r) ?? { ok: "VOID", v: fmt(r) }; } catch (e) { if (e instanceof AssertFail || e instanceof NotBuilt) throw e; return { ok: "THROW", e: errMsg(e), code: String(asRec(e)?.code ?? "") }; } };
  const svc = (n: string, ...a: unknown[]) => call(svcFn(n), ...a);
  const sellable = (): Rec => { const s = asRec(FAC.mod?.ticketSellable); if (!s) throw new AssertFail("ไม่มี ticketSellable"); return s; };
  const sm = async (m: string, ...a: unknown[]): Promise<Rec> => { try { return asRec(await (sellable()[m] as AnyFn).apply(sellable(), a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const getDef = REG.mod?.getDef as AnyFn | undefined;
  const builtWhy = (): string => {
    if (!PB.mod) return `ไม่มี ticket/public-buy (${PB.err.slice(0, 80)})`;
    if (!getDef || !getDef("ticket.sell.onlineEnabled")) return "ยังไม่ลงทะเบียน ticket.sell.onlineEnabled";
    return "";
  };
  const needBuilt = () => { const w = builtWhy(); if (w) throw new NotBuilt(w); };
  const pb = (n: string, ...a: unknown[]): Promise<Rec> => { needBuilt(); const f = PB.mod?.[n] ?? FAC.mod?.[n]; if (typeof f !== "function") throw new NotBuilt(`public-buy ไม่มี ${n}`); return call(f as AnyFn, ...a); };

  console.log("\n── PC: ตัวควบคุมบวก ──");
  await st("PC-1", "ฐานต่อได้ · seed · โมดูล ticket/service + facade + system + settings + registry โหลดได้", async () => {
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug = 'andaman-dive'`))[0]?.n, 1, "seed");
    ok(SVC.mod && FAC.mod && SYS.mod && SET.mod && REG.mod && prisma, `${SVC.err} ${FAC.err} ${SYS.err} ${SET.err} ${REG.err} ${DBI.err}`);
    console.log(`     ℹ️ สถานะของใหม่: ${builtWhy() || "สร้างแล้ว"}`);
  });

  // ── ร้าน/หน่วย/ผู้ใช้ ──
  const tA = rid("tA"), tB = rid("tB");
  const uA = rid("uA"), uPos = rid("uPos"), uSh = rid("uSh"), uB = rid("uB");
  let posA = "", posS = "";
  let setupErr = ""; const U: Record<string, string> = {};
  try {
    await insertRow("Tenant", { id: tA, name: "ทดสอบ K1.3a1", slug: `${SLUG}${STAMP}`, updatedAt: new Date() }); tenantIds.push(tA);
    await insertRow("Tenant", { id: tB, name: "ทดสอบ K1.3a1 ร้าน B", slug: `${SLUG}b-${STAMP}`, updatedAt: new Date() }); tenantIds.push(tB);
    for (const [id, tag, t] of [[uA, "a", tA], [uPos, "pos", tA], [uSh, "sh", tA], [uB, "b", tB]] as const) await insertRow("BusinessUnit", { id, tenantId: t, type: "TICKET", name: `หน่วย ${tag}`, slug: `${SLUG}${tag}-${STAMP}`, settings: "{}", updatedAt: new Date() });
    for (const [tag, t] of [["oa", tA], ["ob", tB]] as const) {
      const id = rid(`u${tag}`); U[tag] = id;
      await insertRow("User", { id, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() });
      await insertRow("Membership", { id: rid(`mb${tag}`), userId: id, tenantId: t, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: "{}", acceptedAt: new Date(), updatedAt: new Date() });
    }
    await insertRow("PaymentProfile", { id: rid("pp"), tenantId: tA, promptpayId: "0812345678", displayName: "ร้านทดสอบ K13", updatedAt: new Date() });
    const sys = SYS.mod ?? {};
    posA = String(asRec(await (sys.createSystem as AnyFn)(tA, "POS", "POS ตั๋ว K13"))?.id ?? "");
    await (sys.linkUnit as AnyFn)(tA, posA, uPos);
    posS = String(asRec(await (sys.createSystem as AnyFn)(tA, "POS", "POS บังคับกะ K13"))?.id ?? "");
    await pool.query(`UPDATE "AppSystem" SET settings = $2::jsonb WHERE id = $1`, [posS, JSON.stringify({ pos: { shift: { required: { otherSources: true } } } })]);
    await (sys.linkUnit as AnyFn)(tA, posS, uSh);
    ok(posA && posS, "ระบบ POS");
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => ok(!setupErr, setupErr);
  const tenantOf = (unitId: string) => (unitId === uB ? tB : tA);
  const C = (unitId = uA) => ({ tenantId: tenantOf(unitId), unitId });
  const as = (u = "oa") => ({ tenantId: u === "ob" ? tB : tA, actorUserId: U[u] });
  const START = new Date(Math.ceil((Date.now() + 30 * DAY) / 3_600_000) * 3_600_000);
  type Ev = { id: string; types: string[]; s: string; unitId: string };
  const mkEvent = async (name: string, o: { unitId?: string; quota?: number; price?: number; nTypes?: number; extraSessions?: number } = {}): Promise<Ev> => {
    const unitId = o.unitId ?? uA; const ctx = C(unitId);
    const ev = asRec(await svcFn("createEvent")(ctx, { name, startAt: START, endAt: addMin(START, 120) })) ?? {}; const id = String(ev.id);
    const types: string[] = [];
    for (let i = 0; i < (o.nTypes ?? 1); i++) types.push(String((asRec(await svcFn("addTicketType")(ctx, id, { name: `${name} ${i}`, priceSatang: o.price ?? 35_000, quota: o.quota ?? 50 })) ?? {}).id));
    if ((o.extraSessions ?? 0) > 0) {
      await pool.query(`INSERT INTO "TicketSession" (id, "tenantId", "unitId", "eventId", "startsAt", "endsAt", "localDate", status, sold, held, reserved, version, "createdAt", "updatedAt")
        SELECT $1 || g, $2, $3, $4, $5::timestamp + make_interval(hours => g), $5::timestamp + make_interval(hours => g, mins => 60),
               ((($5::timestamp + make_interval(hours => g)) AT TIME ZONE 'UTC') AT TIME ZONE 'Asia/Bangkok')::date, 'OPEN', 0, 0, 0, 0, now(), now()
          FROM generate_series(1, $6::int) g`, [rid("s"), tenantOf(unitId), unitId, id, START, o.extraSessions]);
    }
    await svcFn("publishEvent")(ctx, id);
    const s = (await q<{ id: string }>(`SELECT id FROM "TicketSession" WHERE "eventId" = $1 ORDER BY "startsAt", id LIMIT 1`, [id]))[0]?.id ?? "";
    touchedEvents.push(id);
    return { id, types, s, unitId };
  };
  const setActor = () => ({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U.oa });
  const setSwitch = async (key: string, scope: "UNIT" | "PRODUCT", scopeId: string, value: boolean, tenantId = tA): Promise<Rec> =>
    asRec(await (SET.mod?.setSettings as AnyFn)(tenantId === tB ? { ...setActor(), userId: U.ob } : setActor(), { tenantId }, [{ key, scope, scopeId, value }], { ackLegalWarn: true })) ?? {};
  const onlineOn = async (unitId = uA, v = true) => { needBuilt(); const r = await setSwitch("ticket.sell.onlineEnabled", "UNIT", unitId, v, tenantOf(unitId)); ok(r.ok === true, `ตั้งสวิตช์ ${fmt(r)}`); };
  // ctx ของ si
  const sctx = (unitId = uA, ch = "COUNTER", now?: Date) => ({ tenantId: tenantOf(unitId), unitId, channel: ch, actor: { kind: "STAFF", userId: U.oa }, ...(now ? { now } : {}), locale: "th" });
  const pctx = (ck: string, unitId = uA, ch = "WEB", now?: Date) => ({ tenantId: tenantOf(unitId), unitId, channel: ch, actor: { kind: "PUBLIC", clientKey: ck }, ...(now ? { now } : {}), locale: "th" });
  const line = (ev: Ev, slotId: string, pax: [string, number][]) => ({ productKind: "TICKET", unitId: ev.unitId, productId: ev.id, slotId, pax: pax.map(([paxTypeId, qty]) => ({ paxTypeId, qty })) });
  const holdOf = async (ctx: Rec, ev: Ev, qty = 2, o: { key?: string; type?: string; slot?: string } = {}) => {
    const lines = [line(ev, o.slot ?? ev.s, [[o.type ?? ev.types[0], qty]])];
    const qq = await sm("quote", ctx, { lines }); const quoteId = String(asRec(qq.value)?.quoteId ?? "");
    const h = await sm("hold", ctx, { quote: { lines }, quoteId, idempotencyKey: o.key ?? ikey() });
    return { qq, quoteId, h, holdId: String((asRec(h.value)?.holdIds as unknown[] | undefined)?.[0] ?? ""), lines };
  };
  const BUYER = "สมชาย ทดสอบลับ", PHONE = "0812345678";
  const confirmOf = (ctx: Rec, holdId: string, quoteId: string, booker: Rec = { name: BUYER, phone: PHONE }, key = ikey()) =>
    sm("confirm", ctx, { holdIds: [holdId], idempotencyKey: key, quoteId, booker, pay: { method: "PAY_NOW" } });
  const refOf = (r: Rec) => asArr(r.value)[0] ?? {};
  /** ออเดอร์ sellable (STAFF หรือ PUBLIC) PENDING ผูก hold */
  const siOrder = async (ctx: Rec, ev: Ev, qty = 2) => {
    const h = await holdOf(ctx, ev, qty); ok(h.h.ok === true, `hold ${fmt(h.h)}`);
    const c = await confirmOf(ctx, h.holdId, h.quoteId); ok(c.ok === true, `confirm ${fmt(c)}`);
    return { holdId: h.holdId, orderId: String(refOf(c).bookingId), token: String(refOf(c).publicToken ?? "") };
  };
  const pubOrder = async (ev: Ev, qty = 2, ck = `ck-${hex(4)}`) => { await onlineOn(ev.unitId); return { ck, ...(await siOrder(pctx(ck, ev.unitId), ev, qty)) }; };
  const expire = async (now = new Date()) => asRec(await (FAC.mod?.expireHolds as AnyFn)(prisma, now)) ?? {};
  const expireHold = async (holdId: string) => { await pool.query(`UPDATE "TicketHold" SET "expiresAt" = now() - interval '2 seconds' WHERE id = $1`, [holdId]); };
  const holdRow = async (id: string) => (await q<{ status: string; releasedReason: string | null; expiresAt: Date; capKeyHash: string; idempotencyKey: string; orderId: string | null; channel: string }>(`SELECT status, "releasedReason", "expiresAt", "capKeyHash", "idempotencyKey", "orderId", channel FROM "TicketHold" WHERE id = $1`, [id]))[0];
  const ordRow = async (id: string) => (await q<{ status: string; buyerName: string; buyerPhone: string | null; partyId: string | null; channel: string; publicToken: string | null; publicTokenHash: string | null; totalSatang: number }>(`SELECT status::text AS status, "buyerName", "buyerPhone", "partyId", channel, "publicToken", "publicTokenHash", "totalSatang" FROM "TicketOrder" WHERE id = $1`, [id]))[0];
  const admSt = async (orderId: string) => (await q<{ status: string }>(`SELECT status::text AS status FROM "TicketAdmission" WHERE "orderId" = $1 ORDER BY id`, [orderId])).map((r) => r.status);
  const star = async (sid: string, t: string) => (await q<{ sold: number; held: number }>(`SELECT sold, held FROM "TicketChannelQuota" WHERE "sessionId" = $1 AND "ticketTypeId" = $2 AND channel = '*'`, [sid, t]))[0];
  const payTypes = async (orderId: string, tenantId = tA) => (await q<{ type: string; shiftId: string | null; status: string }>(`SELECT p.type::text AS type, s."shiftId", s.status::text AS status FROM "PosPayment" p JOIN "PosSale" s ON s.id = p."saleId" WHERE s."tenantId" = $1 AND s."idempotencyKey" = $2 ORDER BY p.id`, [tenantId, `ticket-sale-${orderId}`]));
  const markPaid = (unitId: string, orderId: string, out?: Rec, opts?: Rec) => call(svcFn("markPaid"), C(unitId), orderId, out, ...(opts ? [opts] : []));
  const markPaidAs = (unitId: string, orderId: string) => svc("markPaidAs", as(), { unitId, orderId });
  const bal = async (ev: Ev) => eq(await balance(ev.id), [], "I-1/I-1c");
  const trig = async (tag: string, table: string, when: string, body: string) => {
    const fn = `_qc_k13a1_f${tag}_${STAMP}`, tg = `_qc_k13a1_t${tag}_${STAMP}`;
    await pool.query(`CREATE OR REPLACE FUNCTION "${fn}"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN ${body}; RETURN NEW; END $$`);
    await pool.query(`CREATE TRIGGER "${tg}" BEFORE UPDATE ON "${table}" FOR EACH ROW WHEN (${when}) EXECUTE FUNCTION "${fn}"()`);
    const drop = [`DROP TRIGGER IF EXISTS "${tg}" ON "${table}"`, `DROP FUNCTION IF EXISTS "${fn}"()`]; dropSql.push(...drop);
    return async () => { for (const s of drop) await pool.query(s).catch(() => undefined); };
  };

  await st("PC-2", "STAFF hold+confirm ช่องทาง WEB ได้ออเดอร์ PENDING ผูก hold ACTIVE (เส้นที่ใบต่อยอด)", async () => {
    needSetup(); const ev = await mkEvent("PC2"); const o = await siOrder(sctx(uA, "WEB"), ev, 2);
    const h = await holdRow(o.holdId); eq([(await ordRow(o.orderId)).status, h.status, h.orderId], ["PENDING", "ACTIVE", o.orderId], "ออเดอร์/hold"); await bal(ev);
  });
  await st("PC-3", "ตัวกวาด: hold หมดเวลา ⇒ ออเดอร์ PENDING ยกเลิก + ตั๋ว VOID + held กลับ 0", async () => {
    needSetup(); const ev = await mkEvent("PC3"); const o = await siOrder(sctx(uA, "WEB"), ev, 2);
    await expireHold(o.holdId); await expire();
    eq([(await ordRow(o.orderId)).status, (await holdRow(o.holdId)).status, await admSt(o.orderId), await star(ev.s, ev.types[0])], ["CANCELLED", "EXPIRED", ["VOID", "VOID"], { sold: 0, held: 0 }], "ผล"); await bal(ev);
  });
  await st("PC-4", "หน่วยผูก POS (ไม่บังคับกะ): markPaid ออเดอร์ createOrder ⇒ บิล CASH 1 ใบ", async () => {
    needSetup(); const ev = await mkEvent("PC4", { unitId: uPos });
    const r = await svc("createOrder", C(uPos), { eventId: ev.id, buyerName: BUYER, lines: [{ ticketTypeId: ev.types[0], qty: 1 }] }); ok(r.ok === true, fmt(r));
    await markPaid(uPos, String(r.orderId)); eq((await payTypes(String(r.orderId))).map((x) => x.type), ["CASH"], "บิล");
  });
  await st("PC-5", "หน่วยบังคับกะไม่มีกะ: markPaid ⇒ โยน SHIFT_REQUIRED · ออเดอร์ถอยเป็น PENDING · ไม่มีบิล", async () => {
    needSetup(); const ev = await mkEvent("PC5", { unitId: uSh });
    const r = await svc("createOrder", C(uSh), { eventId: ev.id, buyerName: BUYER, lines: [{ ticketTypeId: ev.types[0], qty: 1 }] }); ok(r.ok === true, fmt(r));
    const m = await markPaid(uSh, String(r.orderId));
    eq([m.ok, m.code, (await ordRow(String(r.orderId))).status, (await payTypes(String(r.orderId))).length], ["THROW", "SHIFT_REQUIRED", "PENDING", 0], "ผล");
  });

  // ═══════════════ G golden — ต้องเขียวก่อนและหลัง a1 ═══════════════
  console.log("\n── G: golden (ขายหน้าร้าน/ทาง AI/STAFF เดิมทุกไบต์) ──");
  await st("G-1", "ขายหน้าร้าน sellAtCounterAs paid:true บนหน่วยผูก POS ⇒ PAID · บิล CASH 1 แถว (MU-2)", async () => {
    needSetup(); const ev = await mkEvent("G1", { unitId: uPos });
    const r = await svc("sellAtCounterAs", as(), { unitId: uPos, eventId: ev.id, requestId: randomUUID(), buyerName: BUYER, lines: [{ ticketTypeId: ev.types[0], qty: 2 }], paid: true });
    eq([r.ok, r.outcome], [true, "PAID"], `ขาย ${fmt(r)}`); eq((await payTypes(String(r.orderId))).map((x) => x.type), ["CASH"], "บิล"); await bal(ev);
  });
  await st("G-2", "ออเดอร์ createOrder ช่องทาง ONLINE (หน้าเดิม) ⇒ markPaid ⇒ บิล CASH (ห้ามตัดสินจาก order.channel · B2 · MU-2)", async () => {
    needSetup(); const ev = await mkEvent("G2", { unitId: uPos });
    const r = await svc("createOrder", C(uPos), { eventId: ev.id, buyerName: BUYER, buyerPhone: PHONE, lines: [{ ticketTypeId: ev.types[0], qty: 1 }], channel: "ONLINE" }); ok(r.ok === true, fmt(r));
    await markPaid(uPos, String(r.orderId)); eq((await payTypes(String(r.orderId))).map((x) => x.type), ["CASH"], "บิล");
  });
  await st("G-3", "STAFF ขายผ่าน si ทุกช่องทาง (12 ค่า) ⇒ markPaidAs ⇒ บิล CASH ทุกใบ (orderChannelOf ให้ ONLINE กับ AGENT/OTA/API/CHAT_AI · MU-2 MU-15)", async () => {
    needSetup(); const ev = await mkEvent("G3", { unitId: uPos, quota: 200 });
    const SELL = await tryImport("@/lib/core/sellable"); const chans = (SELL.mod?.SELL_CHANNELS as string[] | undefined) ?? [];
    eq(chans.length, 12, "SELL_CHANNELS");
    const got: string[] = [];
    for (const ch of chans) {
      const h = await holdOf(sctx(uPos, ch), ev, 1); if (h.h.ok !== true) { got.push(`${ch}:hold ${String(h.h.code)}`); continue; }
      const c = await confirmOf(sctx(uPos, ch), h.holdId, h.quoteId); if (c.ok !== true) { got.push(`${ch}:confirm ${String(c.code)}`); continue; }
      const oid = String(refOf(c).bookingId); const m = await markPaidAs(uPos, oid);
      got.push(`${ch}:${m.ok === true ? (await payTypes(oid)).map((x) => x.type).join("+") : `pay ${String(m.code)}`}`);
    }
    eq(got, chans.map((c) => `${c}:CASH`), "วิธีจ่ายต่อช่องทาง"); await bal(ev);
  });
  await st("G-4", "ทาง AI = markPaid(ctx, id) ไม่มี opts บนออเดอร์ STAFF ช่องทาง WEB ⇒ บิล CASH · ไม่ผูกกะ (ai/proposals.ts:1377)", async () => {
    needSetup(); const ev = await mkEvent("G4", { unitId: uPos }); const o = await siOrder(sctx(uPos, "WEB"), ev, 1);
    await call(svcFn("markPaid"), C(uPos), o.orderId);
    eq((await payTypes(o.orderId)).map((x) => [x.type, x.shiftId]), [["CASH", null]], "บิล");
  });
  await st("G-5", "STAFF hold ยังเคารพ ctx.now: expiresAt = ctx.now + K1 (10 นาที) (MU-5 กลับด้าน)", async () => {
    needSetup(); const ev = await mkEvent("G5"); const fake = addMin(new Date(), 7 * 24 * 60);
    const h = await holdOf(sctx(uA, "COUNTER", fake), ev, 1); ok(h.h.ok === true, fmt(h.h));
    const d = (await holdRow(h.holdId)).expiresAt.getTime() - addMin(fake, 10).getTime(); ok(Math.abs(d) < 5_000, `expiresAt ห่าง ctx.now+10 = ${d} ms`);
  });
  await st("G-6", "STAFF confirm ชื่อว่าง ⇒ VALIDATION (ไม่เติม \"ผู้ซื้อออนไลน์\" · MU-7)", async () => {
    needSetup(); const ev = await mkEvent("G6"); const h = await holdOf(sctx(), ev, 1);
    const c = await confirmOf(sctx(), h.holdId, h.quoteId, { name: "", phone: PHONE });
    eq([c.ok, c.code, (await holdRow(h.holdId)).orderId], [false, "VALIDATION", null], "ผล");
  });
  await st("G-7", "STAFF ส่งซ้ำคีย์เดิม ⇒ hold เดิม · คีย์ที่เก็บขึ้นต้น st: (คีย์ STAFF ไม่เปลี่ยน)", async () => {
    needSetup(); const ev = await mkEvent("G7"); const k = ikey();
    const a = await holdOf(sctx(), ev, 1, { key: k }); const b = await holdOf(sctx(), ev, 1, { key: k });
    eq([a.h.ok, b.h.ok, a.holdId === b.holdId, (await holdRow(a.holdId)).idempotencyKey.startsWith(`st:${U.oa}:`)], [true, true, true, true], "ผล"); await bal(ev);
  });
  await st("G-8", "B1 กันถอย: ออเดอร์ si (WEB) หน่วยบังคับกะไม่มีกะ ⇒ markPaid โยน · PENDING · hold ACTIVE (ไม่ CONVERTED) · held คง · ตัวกวาดยกเลิกได้ภายหลัง (MU-1)", async () => {
    needSetup(); const ev = await mkEvent("G8", { unitId: uSh }); const o = await siOrder(sctx(uSh, "WEB"), ev, 2);
    const m = await markPaid(uSh, o.orderId);
    eq([m.ok, (await ordRow(o.orderId)).status, (await holdRow(o.holdId)).status, await star(ev.s, ev.types[0])], ["THROW", "PENDING", "ACTIVE", { sold: 0, held: 2 }], "หลัง POS ล้ม");
    await expireHold(o.holdId); await expire();
    eq([(await ordRow(o.orderId)).status, (await holdRow(o.holdId)).status, await star(ev.s, ev.types[0])], ["CANCELLED", "EXPIRED", { sold: 0, held: 0 }], "หลังตัวกวาด"); await bal(ev);
  });
  await st("G-9", "ธง out.claimed: POS ล้มไม่มีบิล ⇒ claimed false (ถอยแล้ว) · หน่วยไม่ผูก POS ⇒ claimed true (H-7 ของ k1.2h)", async () => {
    needSetup(); const e1 = await mkEvent("G9a", { unitId: uSh }); const e2 = await mkEvent("G9b");
    const o1 = await siOrder(sctx(uSh, "WEB"), e1, 1), o2 = await siOrder(sctx(uA, "WEB"), e2, 1);
    const out1: Rec = { claimed: false }, out2: Rec = { claimed: false };
    await markPaid(uSh, o1.orderId, out1); await markPaid(uA, o2.orderId, out2);
    eq([out1.claimed, out2.claimed, (await ordRow(o2.orderId)).status], [false, true, "PAID"], "ธง");
  });
  await st("G-10", "PUBLIC ผ่านทางตะกร้า (reserveInTx · finalizeInTx) และ cancel ⇒ FORBIDDEN ทั้งก่อน/หลังเปิดสวิตช์", async () => {
    needSetup(); const ev = await mkEvent("G10"); const ctx = pctx(`ck-${hex(3)}`);
    const run = async () => [
      String((await sm("reserveInTx", null, ctx, [], { op: "HOLD", qtyAllot: 0 })).code),
      String((await sm("finalizeInTx", null, ctx, [], { quote: { lines: [] }, quoteId: "x", idempotencyKey: ikey(), basketId: "b1" })).code),
      String((await sm("cancel", ctx, { bookingId: "x", mode: "QUOTE", reason: "r", idempotencyKey: ikey() })).code),
    ];
    eq(await run(), ["FORBIDDEN", "FORBIDDEN", "FORBIDDEN"], "สวิตช์ปิด/ยังไม่สร้าง");
    if (!builtWhy()) { await onlineOn(uA); eq(await run(), ["FORBIDDEN", "FORBIDDEN", "FORBIDDEN"], "สวิตช์เปิด"); }
    void ev;
  });
  groupLine("G");

  // ═══════════════ S สวิตช์ ═══════════════
  console.log("\n── S: สวิตช์ ──");
  await st("S-1", "ลงทะเบียน ticket.sell.onlineEnabled (bool · ค่าเริ่ม false) และ ticket.sell.slipEnabled (bool · false)", async () => {
    needSetup(); needBuilt();
    // ORACLE-EDIT K1.3 a1 (ผู้คุมอนุมัติ 19 ธ.ค.): G-10 เปิดสวิตช์ uA ไปก่อนแล้ว ⇒ ตรวจค่าเริ่มบนหน่วย uSh (ไม่มีข้อใดเปิดก่อน S-1) · ค่าที่ตรวจเท่าเดิม
    const r = asRec(await (SET.mod?.resolveSettings as AnyFn)({ tenantId: tA }, ["ticket.sell.onlineEnabled", "ticket.sell.slipEnabled"], { unitId: uSh })) ?? {};
    eq([asRec(r["ticket.sell.onlineEnabled"])?.value, asRec(r["ticket.sell.slipEnabled"])?.value], [false, false], "ค่าเริ่ม");
    ok(getDef?.("ticket.sell.slipEnabled"), "slipEnabled");
  });
  await st("S-2", "สวิตช์ปิด (ค่าเริ่ม) ⇒ PUBLIC hold FORBIDDEN PUBLIC_NOT_ENABLED · ไม่มี hold · quote ยังได้", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("S2", { unitId: uPos });
    const h = await holdOf(pctx(`ck-${hex(3)}`, uPos), ev, 1);
    eq([h.qq.ok, h.h.ok, h.h.code, asRec(h.h.details)?.reason], [true, false, "FORBIDDEN", "PUBLIC_NOT_ENABLED"], "ผล");
    // ORACLE-EDIT K1.3 a1 (ผู้คุมอนุมัติ 19 ธ.ค.): G-3/G-4 สร้าง hold STAFF บน uPos ไว้ก่อน ⇒ นับเฉพาะรอบของอีเวนต์ S2 (sessionId = ev.s)
    eq((await q(`SELECT 1 FROM "TicketHold" WHERE "unitId" = $1 AND "sessionId" = $2`, [uPos, ev.s])).length, 0, "ไม่มี hold");
  });
  await st("S-3", "เปิดที่หน่วยแต่ปิดที่อีเวนต์ (PRODUCT) ⇒ FORBIDDEN · อีเวนต์อื่นของหน่วยเดียวกันถือได้ (MU-13)", async () => {
    needSetup(); await onlineOn(uA); const e1 = await mkEvent("S3 ปิด"), e2 = await mkEvent("S3 เปิด");
    const w = await setSwitch("ticket.sell.onlineEnabled", "PRODUCT", e1.id, false); ok(w.ok === true, `ตั้งชั้นอีเวนต์ ${fmt(w)}`);
    const a = await holdOf(pctx(`ck-${hex(3)}`), e1, 1), b = await holdOf(pctx(`ck-${hex(3)}`), e2, 1);
    eq([a.h.code, asRec(a.h.details)?.reason, b.h.ok], ["FORBIDDEN", "PUBLIC_NOT_ENABLED", true], "ผล"); await bal(e2);
  });
  await st("S-4", "PUBLIC ช่องทาง WEB/LIFF/EMBED ถือได้ · COUNTER/POS/AGENT_PORTAL/OTA/API ⇒ FORBIDDEN", async () => {
    needSetup(); await onlineOn(uA); const ev = await mkEvent("S4", { quota: 100 }); const got: string[] = [];
    for (const ch of ["WEB", "LIFF", "EMBED", "COUNTER", "POS", "AGENT_PORTAL", "OTA", "API"]) { const h = await holdOf(pctx(`ck-${hex(3)}`, uA, ch), ev, 1); got.push(`${ch}:${h.h.ok === true ? "OK" : String(h.h.code)}`); }
    eq(got, ["WEB:OK", "LIFF:OK", "EMBED:OK", "COUNTER:FORBIDDEN", "POS:FORBIDDEN", "AGENT_PORTAL:FORBIDDEN", "OTA:FORBIDDEN", "API:FORBIDDEN"], "ผล"); await bal(ev);
  });
  await st("S-5", "ปิดสวิตช์ระหว่างถือ ⇒ confirm FORBIDDEN · ไม่มีออเดอร์ · hold ยัง ACTIVE จนตัวกวาดปล่อย (held กลับ 0)", async () => {
    needSetup(); await onlineOn(uA); const ev = await mkEvent("S5"); const ck = `ck-${hex(3)}`;
    const h = await holdOf(pctx(ck), ev, 2); ok(h.h.ok === true, fmt(h.h));
    await onlineOn(uA, false);
    const c = await confirmOf(pctx(ck), h.holdId, h.quoteId);
    eq([c.ok, c.code, (await holdRow(h.holdId)).status, (await holdRow(h.holdId)).orderId], [false, "FORBIDDEN", "ACTIVE", null], "confirm");
    await expireHold(h.holdId); await expire(); eq(await star(ev.s, ev.types[0]), { sold: 0, held: 0 }, "หลังกวาด"); await bal(ev);
    await onlineOn(uA, true);
  });
  // ORACLE-EDIT K1.3 a1 r1 (ผู้คุมอนุมัติ · รอบแก้ข้อ 10): productId มีช่องว่างรอบ ⇒ buildQuote trim แล้วได้อีเวนต์จริง · สวิตช์ชั้น PRODUCT ต้องตัดสินด้วยอีเวนต์จริง
  await st("S-6", "productId เว้นวรรครอบ (\" id \") บนอีเวนต์ที่ปิดชั้น PRODUCT ⇒ FORBIDDEN PUBLIC_NOT_ENABLED · ไม่มี hold (เลี่ยงสวิตช์ไม่ได้)", async () => { // ORACLE-EDIT K1.3 a1 r1
    needSetup(); await onlineOn(uA); const ev = await mkEvent("S6 ปิด");
    const w = await setSwitch("ticket.sell.onlineEnabled", "PRODUCT", ev.id, false); ok(w.ok === true, `ตั้งชั้นอีเวนต์ ${fmt(w)}`);
    const lines = [{ ...line(ev, ev.s, [[ev.types[0], 1]]), productId: ` ${ev.id} ` }]; const ctx = pctx(`ck-${hex(3)}`);
    const qq = await sm("quote", ctx, { lines }); const h = await sm("hold", ctx, { quote: { lines }, quoteId: String(asRec(qq.value)?.quoteId ?? ""), idempotencyKey: ikey() });
    eq([h.ok, h.code, asRec(h.details)?.reason, (await q(`SELECT 1 FROM "TicketHold" WHERE "sessionId" = $1`, [ev.s])).length], [false, "FORBIDDEN", "PUBLIC_NOT_ENABLED", 0], "ผล");
  });
  groupLine("S");

  // ═══════════════ P PUBLIC hold/confirm ═══════════════
  console.log("\n── P: PUBLIC hold/confirm ──");
  await st("P-1", "PUBLIC hold ได้ · คีย์ที่เก็บขึ้นต้น pu: · capKeyHash ≠ ของ STAFF · ตัดกลุ่ม WEB", async () => {
    needSetup(); await onlineOn(uA); const ev = await mkEvent("P1"); const h = await holdOf(pctx("ck-p1"), ev, 2); ok(h.h.ok === true, fmt(h.h));
    const r = await holdRow(h.holdId); eq([r.idempotencyKey.startsWith("pu:"), r.channel, r.status], [true, "WEB", "ACTIVE"], "แถว hold"); await bal(ev);
  });
  await st("P-2", "PUBLIC ส่งซ้ำคีย์เดิม clientKey เดิม ⇒ hold เดิม · คีย์เดิม payload ต่าง ⇒ IDEMPOTENCY_CONFLICT", async () => {
    needSetup(); await onlineOn(uA); const ev = await mkEvent("P2"); const k = ikey(), ck = `ck-${hex(3)}`;
    const a = await holdOf(pctx(ck), ev, 1, { key: k }); const b = await holdOf(pctx(ck), ev, 1, { key: k }); const c = await holdOf(pctx(ck), ev, 3, { key: k });
    eq([a.h.ok, b.h.ok, a.holdId === b.holdId, c.h.code], [true, true, true, "IDEMPOTENCY_CONFLICT"], "ผล"); await bal(ev);
  });
  await st("P-3", "สองเครื่อง (clientKey ต่าง) ใช้คีย์เดียวกัน ⇒ 2 hold แยกกัน ไม่ชน (MU-3)", async () => {
    needSetup(); await onlineOn(uA); const ev = await mkEvent("P3"); const k = ikey();
    const a = await holdOf(pctx("ck-p3-a"), ev, 1, { key: k }), b = await holdOf(pctx("ck-p3-b"), ev, 1, { key: k });
    eq([a.h.ok, b.h.ok, a.holdId !== b.holdId, (await star(ev.s, ev.types[0])).held], [true, true, true, 2], "ผล"); await bal(ev);
  });
  await st("P-4", "ตั๋ว 21 ใบ ⇒ VALIDATION MAX_QTY ไม่มี hold · 20 ใบ ⇒ ได้", async () => {
    needSetup(); await onlineOn(uA); const ev = await mkEvent("P4", { quota: 100 });
    const a = await holdOf(pctx(`ck-${hex(3)}`), ev, 21), b = await holdOf(pctx(`ck-${hex(3)}`), ev, 20);
    eq([a.h.code, asRec(a.h.details)?.reason, b.h.ok, (await star(ev.s, ev.types[0])).held], ["VALIDATION", "MAX_QTY", true, 20], "ผล"); await bal(ev);
  });
  await st("P-5", "เครื่องเดิมถือใหม่รอบเดิม ⇒ ของเดิม RELEASED public.rehold · ACTIVE เหลือ 1 · held = ของใหม่ (MU-6)", async () => {
    needSetup(); await onlineOn(uA); const ev = await mkEvent("P5"); const ck = `ck-${hex(3)}`;
    const a = await holdOf(pctx(ck), ev, 3), b = await holdOf(pctx(ck), ev, 2);
    const ra = await holdRow(a.holdId);
    eq([b.h.ok, ra.status, ra.releasedReason, (await holdRow(b.holdId)).status, (await star(ev.s, ev.types[0])).held], [true, "RELEASED", "public.rehold", "ACTIVE", 2], "ผล"); await bal(ev);
  });
  await st("P-6", "สองเครื่องถือรอบเดียวกัน ⇒ ไม่เตะกัน (ACTIVE ทั้งคู่) (B3 · MU-3)", async () => {
    needSetup(); await onlineOn(uA); const ev = await mkEvent("P6");
    const a = await holdOf(pctx("ck-p6-a"), ev, 2), b = await holdOf(pctx("ck-p6-b"), ev, 2);
    eq([(await holdRow(a.holdId)).status, (await holdRow(b.holdId)).status, (await star(ev.s, ev.types[0])).held], ["ACTIVE", "ACTIVE", 4], "ผล"); await bal(ev);
  });
  await st("P-7", "ถือใหม่ต่างประเภท (ปล่อยของเดิมประเภทอื่น) ∥ ตัวกวาด × 6 ⇒ ไม่ 40P01 · ไม่ BUSY ค้าง · ตัวนับตรง (M4)", async () => {
    needSetup(); await onlineOn(uA); const ev = await mkEvent("P7", { nTypes: 2, quota: 100 }); const bad: string[] = [];
    for (let i = 0; i < 6; i++) {
      const ck = `ck-p7-${i}`; const a = await holdOf(pctx(ck), ev, 2, { type: ev.types[0] }); ok(a.h.ok === true, fmt(a.h));
      const other = await holdOf(pctx(`ck-p7x-${i}`), ev, 1, { type: ev.types[1] }); await expireHold(other.holdId);
      const [b] = await Promise.all([holdOf(pctx(ck), ev, 1, { type: ev.types[1] }), expire()]);
      if (b.h.ok !== true) bad.push(`รอบ ${i}: ${fmt(b.h).slice(0, 120)}`);
      if ((await holdRow(a.holdId)).status !== "RELEASED") bad.push(`รอบ ${i}: ของเดิม ${(await holdRow(a.holdId)).status}`);
    }
    eq(bad, [], "ทุกรอบ"); await bal(ev);
  });
  await st("P-8", "ของเดิมผูกออเดอร์แล้ว ⇒ ถือใหม่รอบเดิม HOLD_LIMIT · ออเดอร์เดิมไม่เปลี่ยน", async () => {
    needSetup(); const ev = await mkEvent("P8"); const o = await pubOrder(ev, 1);
    const b = await holdOf(pctx(o.ck), ev, 1);
    eq([b.h.ok, b.h.code, (await ordRow(o.orderId)).status, (await holdRow(o.holdId)).status], [false, "HOLD_LIMIT", "PENDING", "ACTIVE"], "ผล"); await bal(ev);
  });
  await st("P-9", "PUBLIC ส่ง ctx.now ปลอม (+7 วัน) ⇒ expiresAt จากเวลาเซิร์ฟเวอร์ (now+10 นาที ±5 วิ) (M3 · MU-5)", async () => {
    needSetup(); await onlineOn(uA); const ev = await mkEvent("P9"); const fake = addMin(new Date(), 7 * 24 * 60);
    const h = await holdOf(pctx(`ck-${hex(3)}`, uA, "WEB", fake), ev, 1); ok(h.h.ok === true, fmt(h.h));
    const d = (await holdRow(h.holdId)).expiresAt.getTime() - addMin(new Date(), 10).getTime(); ok(Math.abs(d) < 5_000, `expiresAt ห่างเวลาจริง+10 = ${d} ms`);
  });
  await st("P-10", "confirm hold ของคนอื่น ⇒ HOLD_NOT_FOUND ทั้งก่อนและหลังเจ้าของยืนยัน (ไม่ได้ผลซ้ำ/token) · PUBLIC ยืนยัน hold ของ STAFF ⇒ HOLD_NOT_FOUND (M1 · MU-4)", async () => {
    needSetup(); await onlineOn(uA); const ev = await mkEvent("P10");
    const h = await holdOf(pctx("ck-own"), ev, 1); ok(h.h.ok === true, fmt(h.h));
    const x1 = await confirmOf(pctx("ck-thief"), h.holdId, h.quoteId);
    const own = await confirmOf(pctx("ck-own"), h.holdId, h.quoteId); ok(own.ok === true, fmt(own));
    const x2 = await confirmOf(pctx("ck-thief"), h.holdId, h.quoteId);
    const sh = await holdOf(sctx(uA, "WEB"), ev, 1); const x3 = await confirmOf(pctx("ck-own"), sh.holdId, sh.quoteId);
    eq([x1.code, x2.ok, x2.code, x3.code, (await holdRow(sh.holdId)).orderId], ["HOLD_NOT_FOUND", false, "HOLD_NOT_FOUND", "HOLD_NOT_FOUND", null], "ผล");
  });
  await st("P-11", "ชื่อว่าง ⇒ ออเดอร์ชื่อ \"ผู้ซื้อออนไลน์\" · ไม่มีเบอร์ / เบอร์ 8 หลัก ⇒ VALIDATION booker.phone (M2)", async () => {
    needSetup(); await onlineOn(uA); const ev = await mkEvent("P11"); const ck = `ck-${hex(3)}`;
    const h1 = await holdOf(pctx(ck), ev, 1); const c1 = await confirmOf(pctx(ck), h1.holdId, h1.quoteId, { name: "", phone: "081-234-5678" }); ok(c1.ok === true, fmt(c1));
    const ck2 = `ck-${hex(3)}`; const h2 = await holdOf(pctx(ck2), ev, 1);
    const c2 = await confirmOf(pctx(ck2), h2.holdId, h2.quoteId, { name: "ก" }); const c3 = await confirmOf(pctx(ck2), h2.holdId, h2.quoteId, { name: "ก", phone: "08123456" });
    const fields = (r: Rec) => (asRec(r.details)?.fields as unknown[] | undefined) ?? [];
    eq([(await ordRow(String(refOf(c1).bookingId))).buyerName, c2.code, fields(c2).includes("booker.phone"), c3.code, fields(c3).includes("booker.phone")], ["ผู้ซื้อออนไลน์", "VALIDATION", true, "VALIDATION", true], "ผล");
  });
  await st("P-12", "PUBLIC ส่ง partyId / lineUserId ⇒ VALIDATION ไม่สร้างออเดอร์", async () => {
    needSetup(); await onlineOn(uA); const ev = await mkEvent("P12"); const ck = `ck-${hex(3)}`; const h = await holdOf(pctx(ck), ev, 1);
    const a = await confirmOf(pctx(ck), h.holdId, h.quoteId, { name: "ก", phone: PHONE, partyId: "p1" });
    const b = await confirmOf(pctx(ck), h.holdId, h.quoteId, { name: "ก", phone: PHONE, lineUserId: "U1" });
    eq([a.code, b.code, (await holdRow(h.holdId)).orderId], ["VALIDATION", "VALIDATION", null], "ผล");
  });
  await st("P-13", "ออเดอร์ PUBLIC: PENDING · channel ONLINE · publicToken null · hash = sha256(token) · token ยาว ≥ 22", async () => {
    needSetup(); const ev = await mkEvent("P13"); const o = await pubOrder(ev, 2); const r = await ordRow(o.orderId);
    const { createHash } = await import("node:crypto");
    eq([r.status, r.channel, r.publicToken, r.publicTokenHash === createHash("sha256").update(o.token).digest("hex"), o.token.length >= 22], ["PENDING", "ONLINE", null, true, true], "ผล"); await bal(ev);
  });
  await st("P-14", "ไม่ผูก Party ตอน confirm (partyId null แม้เบอร์ครบ) (m3 · MU-12)", async () => {
    needSetup(); const ev = await mkEvent("P14"); const o = await pubOrder(ev, 1); await sleep(300);
    eq((await ordRow(o.orderId)).partyId, null, "partyId");
  });
  await st("P-15", "confirm หลังหมดเวลา (เวลาจริง) ⇒ HOLD_EXPIRED · ไม่มีออเดอร์", async () => {
    needSetup(); await onlineOn(uA); const ev = await mkEvent("P15"); const ck = `ck-${hex(3)}`; const h = await holdOf(pctx(ck), ev, 1);
    await expireHold(h.holdId); const c = await confirmOf(pctx(ck), h.holdId, h.quoteId);
    eq([c.code, (await holdRow(h.holdId)).orderId], ["HOLD_EXPIRED", null], "ผล");
  });
  await st("P-16", "confirm ∥ ตัวกวาด ตอน hold หมดพอดี × 5 ⇒ ไม่มีสถานะครึ่ง: (PENDING + hold ACTIVE ผูกออเดอร์) หรือ (ไม่มีออเดอร์/ยกเลิก + hold EXPIRED + ตั๋ว VOID)", async () => {
    needSetup(); await onlineOn(uA); const ev = await mkEvent("P16"); const bad: string[] = []; const seen: string[] = [];
    for (let i = 0; i < 5; i++) {
      const ck = `ck-p16-${i}`; const h = await holdOf(pctx(ck), ev, 1);
      await pool.query(`UPDATE "TicketHold" SET "expiresAt" = now() + interval '600 milliseconds' WHERE id = $1`, [h.holdId]);
      await sleep(450 + i * 40);
      const [c] = await Promise.all([confirmOf(pctx(ck), h.holdId, h.quoteId), (async () => { await sleep(160); return expire(new Date(Date.now() + 1000)); })()]);
      await sleep(900); await expire(new Date(Date.now() + 1000));
      const hr = await holdRow(h.holdId); const oid = hr.orderId; const os = oid ? (await ordRow(oid)).status : "-"; const ad = oid ? await admSt(oid) : [];
      seen.push(`${c.ok === true ? "C" : String(c.code)}/${hr.status}/${os}`);
      const good = (os === "PENDING" && hr.status === "ACTIVE") || (os === "CANCELLED" && hr.status === "EXPIRED" && ad.every((x) => x === "VOID")) || (os === "-" && hr.status === "EXPIRED" && c.ok !== true);
      if (!good) bad.push(`รอบ ${i}: ${seen[i]} ตั๋ว ${fmt(ad)}`);
    }
    console.log(`     ℹ️ P-16: ${seen.join(" · ")}`); eq(bad, [], "ทุกรอบ"); await bal(ev);
  });
  await st("P-17", "PUBLIC 50 เครื่องถือพร้อมกันบนที่ว่าง 1 ⇒ สำเร็จ 1 · ที่เหลือ SOLD_OUT/ที่ว่างไม่พอ · held 1", async () => {
    needSetup(); await onlineOn(uA); const ev = await mkEvent("P17", { quota: 1 });
    const lines = [line(ev, ev.s, [[ev.types[0], 1]])]; const qq = await sm("quote", pctx("ck-q"), { lines }); const quoteId = String(asRec(qq.value)?.quoteId ?? "");
    const rs = await Promise.all(Array.from({ length: 50 }, (_, i) => sm("hold", pctx(`ck-p17-${i}`), { quote: { lines }, quoteId, idempotencyKey: ikey() })));
    const okN = rs.filter((r) => r.ok === true).length; const codes = [...new Set(rs.filter((r) => r.ok !== true).map((r) => String(r.code)))];
    eq([okN, (await star(ev.s, ev.types[0])).held], [1, 1], `ผล · รหัสผู้แพ้ ${fmt(codes)}`); ok(codes.every((c) => c === "SOLD_OUT" || c === "INSUFFICIENT_ALLOTMENT"), `รหัสผู้แพ้ ${fmt(codes)}`); await bal(ev);
  });
  await st("P-18", "PUBLIC ถือ ∥ ขายหน้าร้าน บนที่ว่างสุดท้าย 1 ใบ × 4 ⇒ สำเร็จรวม 1 ต่อรอบ · ไม่เกิน", async () => {
    needSetup(); await onlineOn(uA); const bad: string[] = [];
    for (let i = 0; i < 4; i++) {
      const ev = await mkEvent(`P18-${i}`, { quota: 1 });
      const [h, s] = await Promise.all([holdOf(pctx(`ck-p18-${i}`), ev, 1), svc("sellAtCounterAs", as(), { unitId: uA, eventId: ev.id, requestId: randomUUID(), buyerName: BUYER, lines: [{ ticketTypeId: ev.types[0], qty: 1 }], paid: false })]);
      const n = (h.h.ok === true ? 1 : 0) + (s.ok === true ? 1 : 0); const x = await star(ev.s, ev.types[0]);
      if (n !== 1 || x.sold + x.held !== 1) bad.push(`รอบ ${i}: hold ${String(h.h.ok === true || h.h.code)} ขาย ${String(s.ok === true || s.code)} ${fmt(x)}`);
      const b = await balance(ev.id); if (b.length) bad.push(...b);
    }
    eq(bad, [], "ทุกรอบ");
  });
  await st("P-19", "PUBLIC ถือตัดแถวกลุ่ม (null,WEB) ไม่แตะ (null,COUNTER)", async () => {
    needSetup(); await onlineOn(uA); const ev = await mkEvent("P19");
    for (const g of ["WEB", "COUNTER"]) await insertRow("TicketChannelQuota", { id: rid(`cq${g}`), tenantId: tA, unitId: uA, sessionId: ev.s, ticketTypeId: null, channel: g, quota: 30, sold: 0, held: 0, updatedAt: new Date() });
    const h = await holdOf(pctx(`ck-${hex(3)}`), ev, 3); ok(h.h.ok === true, fmt(h.h));
    const rows = await q<{ channel: string; held: number }>(`SELECT channel, held FROM "TicketChannelQuota" WHERE "sessionId" = $1 AND "ticketTypeId" IS NULL ORDER BY channel`, [ev.s]);
    eq(rows, [{ channel: "COUNTER", held: 0 }, { channel: "WEB", held: 3 }], "แถวกลุ่ม"); await bal(ev);
  });
  groupLine("P");

  // ═══════════════ O ตัวอ่าน/คำสั่งสาธารณะ ═══════════════
  console.log("\n── O: public-buy ──");
  const G = (unitId = uA) => ({ tenantId: tenantOf(unitId), unitId });
  await st("O-1", "publicOrderOf: ฟิลด์ตามสัญญา · ไม่มี id ภายใน/ชื่อเต็ม/เบอร์เต็ม · เบอร์ปิดบังลงท้าย 5678 · tickets ว่างเมื่อ PENDING · source WEB (MU-11)", async () => {
    needSetup(); const ev = await mkEvent("O1"); const o = await pubOrder(ev, 2);
    const r = await pb("publicOrderOf", G(), o.token); ok(r.ok === true, fmt(r)); const od = asRec(r.order) ?? {};
    for (const k of ["serverNow", "code", "status", "eventName", "session", "lines", "totalSatang", "holdExpiresAt", "phoneMasked", "policy", "tickets", "source"]) ok(k in od, `ไม่มี ${k}`);
    eq([od.status, od.totalSatang, asArr(od.tickets).length, od.source, String(od.phoneMasked).endsWith("5678"), String(od.phoneMasked).includes(PHONE)], ["PENDING", 70_000, 0, "WEB", true, false], "ค่า");
    const s = JSON.stringify(r); const leaks = [o.orderId, o.holdId, ev.id, ev.s, ev.types[0], tA, uA, BUYER, PHONE].filter((x) => s.includes(x));
    eq(leaks, [], "ค่าภายในหลุด");
  });
  await st("O-2", "publicOrderOf ทางสำรอง: ออเดอร์หน้าเดิม (createOrder ONLINE · publicToken ดิบ) หาได้", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("O2");
    const r = await svc("createOrder", C(), { eventId: ev.id, buyerName: BUYER, buyerPhone: PHONE, lines: [{ ticketTypeId: ev.types[0], qty: 1 }], channel: "ONLINE" }); ok(r.ok === true, fmt(r));
    const v = await pb("publicOrderOf", G(), String(r.publicToken)); eq([v.ok, asRec(v.order)?.status], [true, "PENDING"], "ผล");
  });
  await st("O-3", "publicOrderOf: token ร้าน A บนหน่วยร้าน B / หน่วยอื่นร้านเดียวกัน / token มั่ว ⇒ NOT_FOUND รูปเดียว", async () => {
    needSetup(); const ev = await mkEvent("O3"); const o = await pubOrder(ev, 1);
    const a = await pb("publicOrderOf", G(uB), o.token), b = await pb("publicOrderOf", G(uPos), o.token), c = await pb("publicOrderOf", G(), "x".repeat(32));
    eq([a.code, b.code, c.code, JSON.stringify(a) === JSON.stringify(c)], ["NOT_FOUND", "NOT_FOUND", "NOT_FOUND", true], "ผล");
  });
  await st("O-4", "หลังจ่าย (markPaidAs) ⇒ tickets = ตั๋วรายใบมี code · สถานะ PAID", async () => {
    needSetup(); const ev = await mkEvent("O4"); const o = await pubOrder(ev, 2); ok((await markPaidAs(uA, o.orderId)).ok === true, "รับเงิน");
    const v = await pb("publicOrderOf", G(), o.token); const t = asArr(asRec(v.order)?.tickets);
    const codes = (await q<{ code: string }>(`SELECT code FROM "TicketAdmission" WHERE "orderId" = $1 ORDER BY code`, [o.orderId])).map((x) => x.code);
    eq([asRec(v.order)?.status, t.map((x) => String(x.code)).sort()], ["PAID", codes], "ผล");
  });
  await st("O-5", "cancelReason: หมดเวลา ⇒ EXPIRED · ลูกค้ายกเลิกเอง ⇒ SELF · อีเวนต์ยกเลิก+หมดเวลา ⇒ EVENT_CANCELLED", async () => {
    needSetup(); const e1 = await mkEvent("O5a"), e2 = await mkEvent("O5b"), e3 = await mkEvent("O5c");
    const a = await pubOrder(e1, 1); await expireHold(a.holdId); await expire();
    const b = await pubOrder(e2, 1); ok((await pb("cancelPublicOrder", G(), { token: b.token })).ok === true, "ยกเลิกเอง");
    const c = await pubOrder(e3, 1); await svcFn("setEventStatus")(C(), e3.id, "CANCELLED"); await expireHold(c.holdId); await expire();
    const r = async (t: string) => asRec((await pb("publicOrderOf", G(), t)).order)?.cancelReason;
    eq([await r(a.token), await r(b.token), await r(c.token)], ["EXPIRED", "SELF", "EVENT_CANCELLED"], "เหตุ");
  });
  await st("O-6", "ticketPaymentIntent: ยอด = totalSatang · payBy = holdExpiresAt − 180 วิ · มี serverNow · svg ขึ้นต้น data:image/svg (m4)", async () => {
    needSetup(); const ev = await mkEvent("O6"); const o = await pubOrder(ev, 3);
    const r = await pb("ticketPaymentIntent", G(), o.token); ok(r.ok === true, fmt(r));
    const exp = (await holdRow(o.holdId)).expiresAt.getTime();
    eq([r.amountSatang, Date.parse(String(r.payBy)) === exp - 180_000, typeof r.serverNow === "string", String(r.svgDataUrl).startsWith("data:image/svg")], [105_000, true, true, true], "ผล");
  });
  await st("O-7", "ระยะเผื่อ: เหลือ 170 วิ ⇒ TOO_LATE · เหลือ 200 วิ ⇒ ได้ QR (MU-9)", async () => {
    needSetup(); const ev = await mkEvent("O7"); const o = await pubOrder(ev, 1);
    await pool.query(`UPDATE "TicketHold" SET "expiresAt" = now() + interval '200 seconds' WHERE id = $1`, [o.holdId]); const a = await pb("ticketPaymentIntent", G(), o.token);
    await pool.query(`UPDATE "TicketHold" SET "expiresAt" = now() + interval '170 seconds' WHERE id = $1`, [o.holdId]); const b = await pb("ticketPaymentIntent", G(), o.token);
    eq([a.ok, b.ok, b.code], [true, false, "TOO_LATE"], "ผล");
  });
  await st("O-8", "intent: อีเวนต์ CANCELLED ⇒ EVENT_CLOSED · รอบ CLOSED ⇒ EVENT_CLOSED (M8 · MU-8)", async () => {
    needSetup(); const e1 = await mkEvent("O8a"), e2 = await mkEvent("O8b"); const a = await pubOrder(e1, 1), b = await pubOrder(e2, 1);
    await svcFn("setEventStatus")(C(), e1.id, "CANCELLED"); await pool.query(`UPDATE "TicketSession" SET status = 'CLOSED' WHERE id = $1`, [e2.s]);
    eq([(await pb("ticketPaymentIntent", G(), a.token)).code, (await pb("ticketPaymentIntent", G(), b.token)).code], ["EVENT_CLOSED", "EVENT_CLOSED"], "ผล");
  });
  await st("O-9", "intent: ร้านไม่มีผู้รับพร้อมเพย์ (ร้าน B ไม่มีโปรไฟล์) ⇒ NO_RECEIVER · PAID ⇒ STATE_CONFLICT", async () => {
    needSetup(); const eb = await mkEvent("O9b", { unitId: uB }); const ob = await pubOrder(eb, 1);
    const ea = await mkEvent("O9a"); const oa = await pubOrder(ea, 1); ok((await markPaidAs(uA, oa.orderId)).ok === true, "รับเงิน");
    const x = await pb("ticketPaymentIntent", G(uB), ob.token), y = await pb("ticketPaymentIntent", G(), oa.token);
    eq([x.code, y.code], ["NO_RECEIVER", "STATE_CONFLICT"], "ผล");
  });
  await st("O-10", "publicEventsOf: อีเวนต์หลายรอบแสดง · DRAFT/เก็บถาวร/OPEN_DATED (สวิตช์ปิด) ไม่แสดง · ไม่มีอีเวนต์ร้านอื่น", async () => {
    needSetup(); needBuilt(); const multi = await mkEvent("O10 หลายรอบ", { extraSessions: 3 }); const arch = await mkEvent("O10 เก็บ"); const od = await mkEvent("O10 OD"); const draft = await mkEvent("O10 ร่าง");
    await pool.query(`UPDATE "TicketEvent" SET "archivedAt" = now() WHERE id = $1`, [arch.id]); await pool.query(`UPDATE "TicketEvent" SET "saleMode" = 'OPEN_DATED' WHERE id = $1`, [od.id]);
    await pool.query(`UPDATE "TicketEvent" SET status = 'DRAFT' WHERE id = $1`, [draft.id]); const evB = await mkEvent("O10 B", { unitId: uB });
    const r = await pb("publicEventsOf", G(), { from: ymd(new Date()), to: ymd(new Date(Date.now() + 60 * DAY)) }); ok(r.ok === true, fmt(r));
    const ids = asArr(r.events).map((e) => String(e.id));
    eq([ids.includes(multi.id), ids.includes(arch.id), ids.includes(od.id), ids.includes(draft.id), ids.includes(evB.id)], [true, false, false, false, false], "ผล");
  });
  await st("O-11", "releasePublicHold: เครื่องอื่น ⇒ HOLD_NOT_FOUND · เจ้าของ ⇒ RELEASED public.release + held กลับ · มีออเดอร์ ⇒ STATE_CONFLICT", async () => {
    needSetup(); await onlineOn(uA); const ev = await mkEvent("O11"); const h = await holdOf(pctx("ck-o11"), ev, 2);
    const a = await pb("releasePublicHold", G(), { holdId: h.holdId, clientKey: "ck-other" });
    const b = await pb("releasePublicHold", G(), { holdId: h.holdId, clientKey: "ck-o11" }); const hr = await holdRow(h.holdId);
    const o = await pubOrder(ev, 1); const c = await pb("releasePublicHold", G(), { holdId: o.holdId, clientKey: o.ck });
    eq([a.code, b.ok, hr.status, hr.releasedReason, c.code, (await star(ev.s, ev.types[0])).held], ["HOLD_NOT_FOUND", true, "RELEASED", "public.release", "STATE_CONFLICT", 1], "ผล"); await bal(ev);
  });
  await st("O-12", "cancelPublicOrder: PENDING ⇒ CANCELLED + ตั๋ว VOID + held 0 · PAID ⇒ STATE_CONFLICT · token มั่ว ⇒ NOT_FOUND", async () => {
    needSetup(); const ev = await mkEvent("O12"); const a = await pubOrder(ev, 2), b = await pubOrder(ev, 1, "ck-o12b");
    const ra = await pb("cancelPublicOrder", G(), { token: a.token }); ok((await markPaidAs(uA, b.orderId)).ok === true, "รับเงิน b");
    const rb = await pb("cancelPublicOrder", G(), { token: b.token }), rc = await pb("cancelPublicOrder", G(), { token: "y".repeat(32) });
    eq([ra.ok, (await ordRow(a.orderId)).status, await admSt(a.orderId), rb.code, (await ordRow(b.orderId)).status, rc.code], [true, "CANCELLED", ["VOID", "VOID"], "STATE_CONFLICT", "PAID", "NOT_FOUND"], "ผล"); await bal(ev);
  });
  // ORACLE-EDIT K1.3 a1 r1 (ผู้คุมอนุมัติ · รอบแก้ m-5 m-10 m-8)
  await st("O-13", "PAID แต่ hold ยัง ACTIVE (แปลงล้ม) ⇒ publicOrderOf.holdExpiresAt === null (m-5)", async () => { // ORACLE-EDIT K1.3 a1 r1
    needSetup(); needBuilt(); const ev = await mkEvent("O13"); const o = await pubOrder(ev, 1);
    const off = await trig("o13", "TicketHold", `NEW.status = 'CONVERTED' AND OLD.id = '${o.holdId}'`, `RAISE EXCEPTION 'qc_k13a1_block_convert'`);
    try { await markPaid(uA, o.orderId); } finally { await off(); }
    const v = await pb("publicOrderOf", G(), o.token);
    eq([(await ordRow(o.orderId)).status, (await holdRow(o.holdId)).status, asRec(v.order)?.status, asRec(v.order)?.holdExpiresAt], ["PAID", "ACTIVE", "PAID", null], "ผล");
  });
  await st("O-14", "cancelPublicOrder กับ token ของออเดอร์ STAFF ⇒ NOT_FOUND · ออเดอร์ยัง PENDING (m-10)", async () => { // ORACLE-EDIT K1.3 a1 r1
    needSetup(); needBuilt(); const ev = await mkEvent("O14"); const o = await siOrder(sctx(uA, "WEB"), ev, 1); ok(o.token.length > 0, "token");
    const r = await pb("cancelPublicOrder", G(), { token: o.token });
    eq([r.code, (await ordRow(o.orderId)).status], ["NOT_FOUND", "PENDING"], "ผล"); await bal(ev);
  });
  await st("O-15", "ออเดอร์ยอด 0 ⇒ ticketPaymentIntent NO_PAYMENT_NEEDED (m-8)", async () => { // ORACLE-EDIT K1.3 a1 r1
    needSetup(); const ev = await mkEvent("O15", { price: 0 }); const o = await pubOrder(ev, 1);
    eq((await pb("ticketPaymentIntent", G(), o.token)).code, "NO_PAYMENT_NEEDED", "ผล");
  });
  groupLine("O");

  // ═══════════════ M เงิน/แปลง hold ═══════════════
  console.log("\n── M: เงิน · แปลง hold ──");
  await st("M-1", "markPaid opts PROMPTPAY (หน่วยผูก POS ไม่บังคับกะ) ⇒ บิล PROMPTPAY · ไม่ผูกกะ", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("M1", { unitId: uPos }); const o = await pubOrder(ev, 1);
    await markPaid(uPos, o.orderId, undefined, { tender: "PROMPTPAY" });
    eq((await payTypes(o.orderId)).map((x) => [x.type, x.shiftId, x.status]), [["PROMPTPAY", null, "PAID"]], "บิล");
  });
  await st("M-2", "PROMPTPAY บนหน่วยบังคับกะที่ไม่มีกะ ⇒ สำเร็จ (shiftId:null ทางนอกกะเดิม · M9 · MU-10) · ออเดอร์ PAID · hold CONVERTED", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("M2", { unitId: uSh }); const o = await pubOrder(ev, 2);
    const m = await markPaid(uSh, o.orderId, undefined, { tender: "PROMPTPAY" });
    eq([m.ok === "THROW" ? m.code : "OK", (await ordRow(o.orderId)).status, (await payTypes(o.orderId)).map((x) => x.type), (await holdRow(o.holdId)).status], ["OK", "PAID", ["PROMPTPAY"], "CONVERTED"], "ผล"); await bal(ev);
  });
  await st("M-3", "markPaidAs: ออเดอร์ต้นทาง PUBLIC ⇒ PROMPTPAY · ออเดอร์ STAFF ช่องทาง WEB ⇒ CASH (MU-15)", async () => {
    needSetup(); const ev = await mkEvent("M3", { unitId: uPos }); const p = await pubOrder(ev, 1); const s = await siOrder(sctx(uPos, "WEB"), ev, 1);
    ok((await markPaidAs(uPos, p.orderId)).ok === true, "รับเงิน PUBLIC"); ok((await markPaidAs(uPos, s.orderId)).ok === true, "รับเงิน STAFF");
    eq([(await payTypes(p.orderId)).map((x) => x.type), (await payTypes(s.orderId)).map((x) => x.type)], [["PROMPTPAY"], ["CASH"]], "บิล");
  });
  await st("M-4", "แปลงทันที: รับเงินออเดอร์ PUBLIC (หน่วยไม่ผูก POS) ⇒ hold CONVERTED ทันที · (type,\"*\") held −2 sold +2", async () => {
    needSetup(); const ev = await mkEvent("M4"); const o = await pubOrder(ev, 2);
    eq(await star(ev.s, ev.types[0]), { sold: 0, held: 2 }, "ก่อน"); ok((await markPaidAs(uA, o.orderId)).ok === true, "รับเงิน");
    eq([(await holdRow(o.holdId)).status, await star(ev.s, ev.types[0])], ["CONVERTED", { sold: 2, held: 0 }], "หลัง"); await bal(ev);
  });
  await st("M-5", "B1: ออเดอร์ PUBLIC หน่วยบังคับกะ · markPaid ไม่ส่ง tender ⇒ POS โยน · PENDING · hold ACTIVE (ไม่ CONVERTED) · ตัวกวาดยกเลิกได้ (MU-1)", async () => {
    needSetup(); const ev = await mkEvent("M5", { unitId: uSh }); const o = await pubOrder(ev, 2);
    const m = await markPaid(uSh, o.orderId);
    eq([m.ok, (await ordRow(o.orderId)).status, (await holdRow(o.holdId)).status, await star(ev.s, ev.types[0])], ["THROW", "PENDING", "ACTIVE", { sold: 0, held: 2 }], "หลัง POS ล้ม");
    await expireHold(o.holdId); await expire();
    eq([(await ordRow(o.orderId)).status, (await holdRow(o.holdId)).status, await star(ev.s, ev.types[0])], ["CANCELLED", "EXPIRED", { sold: 0, held: 0 }], "หลังตัวกวาด"); await bal(ev);
  });
  await st("M-6", "markPaidAs ∥ markPaidAs × 4 บนออเดอร์ PUBLIC (หน่วยผูก POS) ⇒ PAID 1 · บิล 1 · outbox paid 1 · hold CONVERTED · ตัวนับตรง", async () => {
    needSetup(); const ev = await mkEvent("M6", { unitId: uPos }); const o = await pubOrder(ev, 2);
    const rs = await Promise.all(Array.from({ length: 4 }, () => markPaidAs(uPos, o.orderId)));
    const outbox = (await q<{ n: number }>(`SELECT count(*)::int n FROM "OutboxEvent" WHERE "tenantId" = $1 AND type = 'ticket.order.paid' AND payload->>'orderId' = $2`, [tA, o.orderId]))[0].n;
    eq([rs.filter((r) => r.ok === true).length, (await payTypes(o.orderId)).length, outbox, (await holdRow(o.holdId)).status, await star(ev.s, ev.types[0])], [1, 1, 1, "CONVERTED", { sold: 2, held: 0 }], "ผล"); await bal(ev);
  });
  await st("M-7", "markPaid ∥ ตัวกวาด (hold หมดแล้วยังไม่กวาด) × 6 ⇒ (PAID + CONVERTED) หรือ (CANCELLED + EXPIRED + ตั๋ว VOID) · ตัวนับตรงทุกรอบ", async () => {
    needSetup(); const ev = await mkEvent("M7", { quota: 100 }); const bad: string[] = []; const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      const o = await siOrder(sctx(uA, "WEB"), ev, 1); await expireHold(o.holdId);
      await Promise.all([(async () => { await sleep(i * 15); return markPaid(uA, o.orderId); })(), (async () => { await sleep((5 - i) * 15); return expire(); })()]);
      await expire();
      const os = (await ordRow(o.orderId)).status, hs = (await holdRow(o.holdId)).status, ad = await admSt(o.orderId); seen.push(`${os}/${hs}`);
      if (!((os === "PAID" && hs === "CONVERTED" && ad.every((x) => x === "VALID")) || (os === "CANCELLED" && hs === "EXPIRED" && ad.every((x) => x === "VOID")))) bad.push(`รอบ ${i}: ${os}/${hs} ${fmt(ad)}`);
    }
    console.log(`     ℹ️ M-7: ${seen.join(" · ")}`); eq(bad, [], "ทุกรอบ"); await bal(ev);
  });
  await st("M-8", "รับเงิน (แปลง) ∥ cancelOrderAs × 6 ⇒ ผลจบสอดคล้อง · PAID ⇒ hold CONVERTED · CANCELLED ⇒ ตั๋ว VOID + ไม่มี held/sold ค้าง (MU-14)", async () => {
    needSetup(); const ev = await mkEvent("M8", { quota: 100 }); const bad: string[] = [];
    for (let i = 0; i < 6; i++) {
      const o = await siOrder(sctx(uA, "WEB"), ev, 1);
      const [p, c] = await Promise.all([(async () => { await sleep(i * 12); return markPaidAs(uA, o.orderId); })(), (async () => { await sleep((5 - i) * 12); return svc("cancelOrderAs", as(), { unitId: uA, orderId: o.orderId }); })()]);
      const os = (await ordRow(o.orderId)).status, hs = (await holdRow(o.holdId)).status, ad = await admSt(o.orderId);
      if (os === "PAID" && hs !== "CONVERTED" && !builtWhy()) bad.push(`รอบ ${i}: PAID แต่ hold ${hs}`);
      if (os === "CANCELLED" && (!ad.every((x) => x === "VOID") || hs === "ACTIVE")) bad.push(`รอบ ${i}: CANCELLED hold ${hs} ${fmt(ad)}`);
      if (os === "PENDING") bad.push(`รอบ ${i}: ค้าง PENDING (pay ${fmt(p).slice(0, 80)} cancel ${fmt(c).slice(0, 80)})`);
      const b = await balance(ev.id); if (b.length) bad.push(`รอบ ${i}: ${b.join(" ")}`);
    }
    eq(bad, [], "ทุกรอบ");
  });
  await st("M-9", "แปลงล้ม (ตัวกระตุ้นขวาง CONVERTED) ⇒ markPaid ไม่โยน · ออเดอร์ PAID · hold ACTIVE · ตัวกวาดแปลงภายหลัง (MU-16)", async () => {
    needSetup(); needBuilt(); const ev = await mkEvent("M9"); const o = await pubOrder(ev, 1);
    const off = await trig("m9", "TicketHold", `NEW.status = 'CONVERTED' AND OLD.id = '${o.holdId}'`, `RAISE EXCEPTION 'qc_k13a1_block_convert'`);
    let m: Rec = {}; try { m = await markPaid(uA, o.orderId); } finally { await off(); }
    eq([m.ok === "THROW" ? `THROW ${String(m.e)}` : "OK", (await ordRow(o.orderId)).status, (await holdRow(o.holdId)).status], ["OK", "PAID", "ACTIVE"], "หลังแปลงล้ม");
    await expireHold(o.holdId); await expire();
    eq([(await holdRow(o.holdId)).status, await star(ev.s, ev.types[0])], ["CONVERTED", { sold: 1, held: 0 }], "หลังตัวกวาด"); await bal(ev);
  });
  await st("M-10", "ออเดอร์ PUBLIC: ผูก Party หลังรับเงินสำเร็จ (เบอร์ 10 หลัก) · ก่อนจ่าย null (m3 · MU-12)", async () => {
    needSetup(); const ev = await mkEvent("M10"); const o = await pubOrder(ev, 1); eq((await ordRow(o.orderId)).partyId, null, "ก่อนจ่าย");
    ok((await markPaidAs(uA, o.orderId)).ok === true, "รับเงิน"); let pid: string | null = null;
    for (let i = 0; i < 20 && !pid; i++) { pid = (await ordRow(o.orderId)).partyId; if (!pid) await sleep(150); }
    ok(pid, "partyId หลังจ่าย");
  });
  await st("M-11", "out.claimed บนออเดอร์ PUBLIC: รับเงินสำเร็จ ⇒ true · รอบสอง (PAID แล้ว) ⇒ false ไม่มีบิลเพิ่ม", async () => {
    needSetup(); const ev = await mkEvent("M11", { unitId: uPos }); const o = await pubOrder(ev, 1);
    const a: Rec = { claimed: false }, b: Rec = { claimed: false };
    await markPaid(uPos, o.orderId, a, { tender: "PROMPTPAY" }); await markPaid(uPos, o.orderId, b, { tender: "PROMPTPAY" });
    eq([a.claimed, b.claimed, (await payTypes(o.orderId)).length], [true, false, 1], "ผล");
  });
  // ORACLE-EDIT K1.3 a1 r1 (ผู้คุมอนุมัติ · รอบแก้ M-1 m-2 m-4 D-1)
  //   M-12 = ข้อ (ก) แบบพิสูจน์ลำดับตรง: ตัวกระตุ้น BEFORE INSERT บน PosSale ของออเดอร์นี้ RAISE ถ้า TicketOrder.partyId ยังว่าง
  //   (ตัวรับ CRM อ่าน partyId จากแถวตอนระบายคิวหลัง commit ของ createSale · crm-bridges/business.ts:51 — การตั้งระบบ CRM+ผู้ติดต่อเกิน ~40 บรรทัด)
  const insTrig = async (tag: string, oid: string, body: string) => {
    const fn = `_qc_k13a1_f${tag}_${STAMP}`, tg = `_qc_k13a1_t${tag}_${STAMP}`;
    await pool.query(`CREATE OR REPLACE FUNCTION "${fn}"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW."sourceId" = '${oid}' THEN ${body}; END IF; RETURN NEW; END $$`);
    await pool.query(`CREATE TRIGGER "${tg}" BEFORE INSERT ON "PosSale" FOR EACH ROW EXECUTE FUNCTION "${fn}"()`);
    const drop = [`DROP TRIGGER IF EXISTS "${tg}" ON "PosSale"`, `DROP FUNCTION IF EXISTS "${fn}"()`]; dropSql.push(...drop);
    return async () => { for (const x of drop) await pool.query(x).catch(() => undefined); };
  };
  await st("M-12", "หน่วยผูก POS: ตอน POS บันทึกบิล ออเดอร์ PUBLIC มี partyId แล้ว (ผูกหลัง claim ก่อน createSale · M-1) ⇒ markPaidAs สำเร็จ PROMPTPAY", async () => { // ORACLE-EDIT K1.3 a1 r1
    needSetup(); needBuilt(); const ev = await mkEvent("M12", { unitId: uPos }); const o = await pubOrder(ev, 1);
    const off = await insTrig("m12", o.orderId, `IF (SELECT "partyId" FROM "TicketOrder" WHERE id = NEW."sourceId") IS NULL THEN RAISE EXCEPTION 'qc_k13a1_party_late'; END IF`);
    let r: Rec = {}; try { r = await markPaidAs(uPos, o.orderId); } finally { await off(); }
    eq([r.ok, (await ordRow(o.orderId)).status, (await payTypes(o.orderId)).map((x) => x.type), (await ordRow(o.orderId)).partyId !== null], [true, "PAID", ["PROMPTPAY"], true], `ผล ${fmt(r).slice(0, 160)}`);
  });
  await st("M-13", "ยกเลิกแทรกระหว่าง claim กับบิล POS ⇒ CANCELLED + partyId ว่าง (ไม่ทิ้ง Party กับออเดอร์ที่ยกเลิก · m-2)", async () => { // ORACLE-EDIT K1.3 a1 r1
    needSetup(); needBuilt(); const ev = await mkEvent("M13", { unitId: uPos }); const o = await pubOrder(ev, 1);
    const off = await insTrig("m13", o.orderId, `PERFORM pg_sleep(3)`);
    try { await Promise.all([markPaid(uPos, o.orderId, undefined, { tender: "PROMPTPAY" }), (async () => { await sleep(1200); return svc("cancelOrderAs", as(), { unitId: uPos, orderId: o.orderId }); })()]); } finally { await off(); }
    const r = await ordRow(o.orderId);
    eq([r.status, r.partyId, (await payTypes(o.orderId)).map((x) => x.status).filter((x) => x !== "VOIDED")], ["CANCELLED", null, []], "ผล"); await bal(ev);
  });
  await st("M-14", "markPaid CASH หน่วยบังคับกะ ค้างที่ PosShift · ระหว่างนั้นตัวกวาดแปลง hold ⇒ POS ล้มแล้วไม่ถอยเป็น PENDING (ไม่เกิด PENDING+CONVERTED · m-4)", async () => { // ORACLE-EDIT K1.3 a1 r1
    needSetup(); const ev = await mkEvent("M14", { unitId: uSh }); const o = await siOrder(sctx(uSh, "WEB"), ev, 2);
    const cl = await pool.connect(); let m: Rec = {};
    try {
      await cl.query("BEGIN"); await cl.query(`LOCK TABLE "PosShift" IN EXCLUSIVE MODE`);
      const p = markPaid(uSh, o.orderId); await sleep(800);
      eq((await ordRow(o.orderId)).status, "PAID", "ระหว่างค้าง");
      await expireHold(o.holdId); await expire(); await cl.query("COMMIT"); m = await p;
    } finally { await cl.query("ROLLBACK").catch(() => undefined); cl.release(); }
    eq([m.ok, (await ordRow(o.orderId)).status, (await holdRow(o.holdId)).status, await star(ev.s, ev.types[0])], ["THROW", "PAID", "CONVERTED", { sold: 2, held: 0 }], "ผล"); await bal(ev);
  });
  await st("M-15", "D-1: PUBLIC confirm ⇒ hold ยืดเป็น confirm + 30 นาที · STAFF ไม่ยืด · ตัวกวาด +15 นาทีไม่ยกเลิก PUBLIC (STAFF ยกเลิก) · +31 นาทียกเลิก", async () => { // ORACLE-EDIT K1.3 a1 r1
    needSetup(); const ev = await mkEvent("M15", { quota: 20 }); const t0 = Date.now();
    const p = await pubOrder(ev, 1); const s = await siOrder(sctx(uA, "WEB"), ev, 1);
    const dp = (await holdRow(p.holdId)).expiresAt.getTime() - (t0 + 30 * 60_000), ds = (await holdRow(s.holdId)).expiresAt.getTime() - (t0 + 10 * 60_000);
    ok(dp > -1_000 && dp < 15_000 && ds > -1_000 && ds < 15_000, `expiresAt PUBLIC ห่าง +30 = ${dp} ms · STAFF ห่าง +10 = ${ds} ms`);
    await expire(new Date(Date.now() + 15 * 60_000));
    eq([(await ordRow(p.orderId)).status, (await holdRow(p.holdId)).status, (await ordRow(s.orderId)).status], ["PENDING", "ACTIVE", "CANCELLED"], "+15 นาที");
    await expire(new Date(Date.now() + 31 * 60_000));
    eq([(await ordRow(p.orderId)).status, (await holdRow(p.holdId)).status], ["CANCELLED", "EXPIRED"], "+31 นาที"); await bal(ev);
  });
  groupLine("M");

  console.log("\n── I: ข้อคงที่ตัวนับทุกอีเวนต์ที่ชุดนี้แตะ ──");
  await st("I-1", "I-1/I-1c ตรงทุกอีเวนต์ของชุด (หลังกวาดครั้งสุดท้าย)", async () => {
    needSetup(); await expire(); const bad: string[] = [];
    for (const e of touchedEvents) { const b = await balance(e); if (b.length && !(b.length === 1 && b[0].startsWith("ไม่มีแถว"))) bad.push(`${e.slice(-6)}: ${b.join(" ")}`); }
    eq(bad, [], "ทุกอีเวนต์");
  });

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : cks.some((c) => c.res === "NOTBUILT") ? 2 : 0;
} catch (e) { record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e)); exitCode = 1; }
finally {
  for (const s of dropSql) await pool.query(s).catch(() => undefined);
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const left = (await q<{ n: number }>(`SELECT count(*)::int n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]))[0].n; if (left) console.log(`  ⚠️ ร้านค้าง ${left}`); } catch { /* */ }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
console.log(`\n===== QC TRIPS K1.3 a1 · ตั๋วซื้อออนไลน์ฝั่งบริการ =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP") })}`);
process.exit(exitCode);
