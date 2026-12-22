// QC — TRIPS K1.3 รอบ c2 (เต็ม · เงิน/สิทธิ์) = ทางส่งสลิปของลูกค้าไม่ล็อกอิน «platform/ticket-buy.ts» submitTicketSlip + loadTicketSlip + loadTicketNames · รหัสลูกค้าของสลิป · ตัวอ่านฝั่งร้าน «ticket/slip-review.ts»
// ผู้สร้างเขียนก่อนสร้าง (ใบ /root/trips-runs/briefs-1222/l4-k13c2.md) · สัญญา K1.3c-review.md J-1 §4 · มติ OQ286 · บันทึก ledger/wo-notes/trips-K1.3c2.md
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.3c2.mts · เลือกข้อ: … with-gate-lock.sh env K13_ONLY=U,Q-1 pnpm exec tsx …
//
// กลุ่ม: PC ตัวควบคุมบวก · M ตารางรหัส · U ทางส่งสลิป · L ตัวอ่านสถานะของลูกค้า · Q ตัวอ่านฝั่งร้าน · E หนี้ b1 (ราคา 0 · ชื่ออังกฤษ) · I ตัวนับ
// NOTBUILT: ฟิกซ์เจอร์รันจริงก่อน แล้ว 🚧 เมื่อยังไม่มีฟังก์ชันของรอบนี้
//
// ═══ ตัวกลายพันธุ์ที่ชุดนี้ต้องจับ ═══
// MU-1 ถอดถังสลิป ⇒ U-1 · MU-2 อ่านไฟล์ก่อนถัง ⇒ U-1 U-2 · MU-3 ไม่ผูกร้าน/หน่วยในซองคุกกี้ (AAD) + หาออเดอร์ ⇒ U-3 · MU-4 รับ deps จาก input ⇒ U-4 · MU-5 ไม่กรอง qrPayload ⇒ U-11
// MU-6 สลิป REJECTED ตอบ ok ⇒ U-10 · MU-7 canSubmit ขาดเงื่อนไขใดหนึ่ง ⇒ L-1 · MU-8 ตัวอ่านร้านไม่ตรวจสิทธิ์/ไม่ผูกร้าน/หน่วย ⇒ Q-1 Q-2 Q-3 · MU-9 เบอร์เต็ม ⇒ Q-1 · MU-10 ขั้นต่ำนับราคา 0 ⇒ E-1 · MU-11 ไม่ส่ง slipReceived ⇒ U-7
//
// 🔴 ร้านชั่วคราว slug `trips-k13c2-*` ลบใน finally · IP ทดสอบ 198.18.x.y · ไม่อัปไฟล์จริง (opts.deps.put จำลอง)
import { createHash, randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-k1.3c2";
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
const rid = (p: string) => `k13c2_${p}_${Date.now().toString(36)}${hex(3)}`;
const ikey = () => `qck13c2${hex(6)}`;
const SLUG = "trips-k13c2-", EMAIL_PREFIX = "trips-k13c2-";
const addMin = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
const DAY = 86_400_000;
const ymd = (d: Date) => new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
const sha256Bytes = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const keysOf = (o: unknown) => Object.keys(asRec(o) ?? {}).sort();
const keysEq = (o: unknown, want: string[], what: string) => eq(keysOf(o), [...want].sort(), `ชุดคีย์ ${what}`);
const usedIps = new Set<string>();
const newIp = (): string => { for (;;) { const ip = `198.18.${1 + Math.floor(Math.random() * 254)}.${1 + Math.floor(Math.random() * 254)}`; if (!usedIps.has(ip)) { usedIps.add(ip); return ip; } } };

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 20 });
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

// ── ข้อคงที่ I-1/I-1c (สำเนาจาก qc-trips-k1.3a1 · นิยามเดียวกัน) ──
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

// ── คุกกี้: โถจำลองเบราว์เซอร์ ──
type Cookie = { name: string; value: string; maxAgeSec: number; path: string; httpOnly: boolean; sameSite: string; secure: boolean };
class Jar {
  m = new Map<string, string>();
  obj(): Record<string, string> { return Object.fromEntries(this.m); }
  apply(r: Rec): Rec { for (const c of asArr(r.setCookies)) { const name = String(c.name); if (typeof c.maxAgeSec === "number" && c.maxAgeSec <= 0) this.m.delete(name); else this.m.set(name, String(c.value)); } return r; }
  clone(): Jar { const j = new Jar(); for (const [k, v] of this.m) j.m.set(k, v); return j; }
}
const cookiesOf = (r: Rec, name: string): Cookie[] => asArr(r.setCookies).filter((c) => c.name === name) as unknown as Cookie[];
const body = (r: Rec): Rec => { const { setCookies: _x, ...rest } = r; return rest; };
const FAIL_KEYS = new Set(["ok", "code", "setCookies", "fields", "totalSatang", "retryAfterSec", "reason"]);
const failShapeOk = (r: Rec, what: string) => { ok(r.ok === false, `${what}: ต้องพลาด ${fmt(r)}`); const extra = Object.keys(r).filter((k) => !FAIL_KEYS.has(k)); eq(extra, [], `${what}: คีย์เกินในผลพลาด`); ok(Array.isArray(r.setCookies), `${what}: ไม่มี setCookies`); };
let exitCode = 1;
const appMods: Rec[] = [];
const touchedEvents: string[] = [];
let runStart: Date = new Date();
const savedSecret = process.env.SESSION_SECRET;
try {
  try { const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id); if (stale.length) await cleanupTenants(stale); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }
  runStart = (await q<{ n: Date }>(`SELECT now() AS n`))[0].n;
  const DBI = await tryImport("@/lib/core/db"); if (DBI.mod) appMods.push(DBI.mod);
  const SVC = await tryImport("@/lib/modules/ticket/service");
  const FAC = await tryImport("@/lib/modules/ticket");
  const SET = await tryImport("@/lib/core/settings");
  const SF = await tryImport("@/lib/core/storefront");
  const TB = await tryImport("@/lib/platform/ticket-buy");
  const CORE = await tryImport("@/lib/platform/ticket-buy-core");
  const prisma = asRec(DBI.mod?.prisma);
  const svcFn = (n: string): AnyFn => { const f = SVC.mod?.[n] ?? FAC.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`ticket ไม่มี ${n}`); return f as AnyFn; };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { const r = await f(...a); return asRec(r) ?? { ok: "VOID", v: fmt(r) }; } catch (e) { if (e instanceof AssertFail || e instanceof NotBuilt) throw e; return { ok: "THROW", e: errMsg(e) }; } };
  const sellable = (): Rec => { const s = asRec(FAC.mod?.ticketSellable); if (!s) throw new AssertFail("ไม่มี ticketSellable"); return s; };
  const sm = async (m: string, ...a: unknown[]): Promise<Rec> => { try { return asRec(await (sellable()[m] as AnyFn).apply(sellable(), a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const builtWhy = (): string => {
    const miss = ["submitTicketSlip", "loadTicketSlip", "loadTicketNames"].filter((n) => typeof TB.mod?.[n] !== "function").concat(["listTicketSlipQueue", "ticketSlipFlags", "listTicketSlipUnapplied"].filter((n) => typeof FAC.mod?.[n] !== "function"));
    return miss.length ? `ไม่มี ${miss.join(" ")} ${TB.err}` : "";
  };
  const needBuilt = () => { const w = builtWhy(); if (w) throw new NotBuilt(w); };
  const CK = () => { const c = asRec(CORE.mod?.TICKET_COOKIES) ?? {}; return { dev: String(c.device), hold: String(c.hold), ord: String(c.order) }; };
  const tb = (n: string, input: unknown, opts?: unknown): Promise<Rec> => { if (typeof TB.mod?.[n] !== "function") throw new NotBuilt(n); return call(TB.mod[n] as AnyFn, input, ...(opts ? [opts] : [])); };

  console.log("\n── PC: ตัวควบคุมบวก ──");
  await st("PC-1", "ฐานต่อได้ · seed · โมดูล ticket/service + facade + settings + storefront โหลดได้", async () => {
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug = 'andaman-dive'`))[0]?.n, 1, "seed");
    ok(SVC.mod && FAC.mod && SET.mod && SF.mod && prisma, `${SVC.err} ${FAC.err} ${SET.err} ${SF.err} ${DBI.err}`);
    console.log(`     ℹ️ สถานะของใหม่: ${builtWhy() || "สร้างแล้ว"}`);
  });
  // ── ร้าน/หน่วย/ผู้ใช้ ──
  const tA = rid("tA"), tB = rid("tB");
  const uA = rid("uA"), uOff = rid("uOff"), uW = rid("uW"), uN1 = rid("uN1"), uN6 = rid("uN6"), uBk = rid("uBk"), uB = rid("uB");
  const tSlugA = `${SLUG}${STAMP}`, tSlugB = `${SLUG}b-${STAMP}`;
  const uSlug: Record<string, string> = {};
  let setupErr = ""; const U: Record<string, string> = {};
  try {
    await insertRow("Tenant", { id: tA, name: "ทดสอบ K1.3c2", slug: tSlugA, updatedAt: new Date() }); tenantIds.push(tA);
    await insertRow("Tenant", { id: tB, name: "ทดสอบ K1.3c2 ร้าน B", slug: tSlugB, updatedAt: new Date() }); tenantIds.push(tB);
    for (const [id, tag, t, type] of [[uA, "a", tA, "TICKET"], [uOff, "off", tA, "TICKET"], [uW, "w", tA, "TICKET"], [uN1, "n1", tA, "TICKET"], [uN6, "n6", tA, "TICKET"], [uBk, "bk", tA, "BOOKING"], [uB, "b", tB, "TICKET"]] as const) {
      uSlug[id] = `u${tag}-${STAMP}`;
      await insertRow("BusinessUnit", { id, tenantId: t, type, name: `หน่วย ${tag}`, slug: uSlug[id], settings: "{}", updatedAt: new Date() });
    }
    for (const [tag, t] of [["oa", tA], ["ob", tB]] as const) {
      const id = rid(`u${tag}`); U[tag] = id;
      await insertRow("User", { id, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() });
      await insertRow("Membership", { id: rid(`mb${tag}`), userId: id, tenantId: t, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: "{}", acceptedAt: new Date(), updatedAt: new Date() });
    }
    await insertRow("PaymentProfile", { id: rid("pp"), tenantId: tA, promptpayId: "0812345678", displayName: "ร้านทดสอบ K13c2", updatedAt: new Date() });
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านไม่สำเร็จ: ${setupErr}`); }
  const needSetup = () => ok(!setupErr, setupErr);
  const tenantOf = (unitId: string) => (unitId === uB ? tB : tA);
  const tSlugOf = (unitId: string) => (unitId === uB ? tSlugB : tSlugA);
  const C = (unitId = uA) => ({ tenantId: tenantOf(unitId), unitId });
  const START = new Date(Math.ceil((Date.now() + 30 * DAY) / 3_600_000) * 3_600_000);
  type Ev = { id: string; name: string; types: string[]; s: string; unitId: string };
  const mkEvent = async (name: string, o: { unitId?: string; quota?: number; price?: number } = {}): Promise<Ev> => {
    const unitId = o.unitId ?? uA; const ctx = C(unitId); const nm = `${name} ${STAMP}`;
    const ev = asRec(await svcFn("createEvent")(ctx, { name: nm, startAt: START, endAt: addMin(START, 120) })) ?? {}; const id = String(ev.id);
    const types = [String((asRec(await svcFn("addTicketType")(ctx, id, { name: `${nm} ปกติ`, priceSatang: o.price ?? 35_000, quota: o.quota ?? 50 })) ?? {}).id)];
    await svcFn("publishEvent")(ctx, id);
    const s = (await q<{ id: string }>(`SELECT id FROM "TicketSession" WHERE "eventId" = $1 ORDER BY "startsAt", id LIMIT 1`, [id]))[0]?.id ?? "";
    touchedEvents.push(id);
    return { id, name: nm, types, s, unitId };
  };
  const setActor = (u = "oa") => ({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U[u] });
  const setSwitch = async (scope: "UNIT" | "PRODUCT", scopeId: string, value: boolean, tenantId = tA): Promise<void> => {
    const r = asRec(await (SET.mod?.setSettings as AnyFn)(setActor(tenantId === tB ? "ob" : "oa"), { tenantId }, [{ key: "ticket.sell.onlineEnabled", scope, scopeId, value }], { ackLegalWarn: true })) ?? {};
    ok(r.ok === true, `ตั้งสวิตช์ ${fmt(r)}`);
  };
  try { if (!setupErr) { for (const u of [uA, uW, uN1, uN6]) await setSwitch("UNIT", u, true); await setSwitch("UNIT", uB, true, tB); } } catch (e) { setupErr = `สวิตช์: ${errMsg(e)}`; console.log(`  ⚠️ ${setupErr}`); }
  const BUYER = "สมชาย ทดสอบลับ", PHONE = "0812345678";
  const holdsOf = async (sid: string) => q<{ id: string; status: string; capKeyHash: string; releasedReason: string | null; idempotencyKey: string; channel: string; orderId: string | null; expiresAt: Date }>(`SELECT id, status, "capKeyHash", "releasedReason", "idempotencyKey", channel, "orderId", "expiresAt" FROM "TicketHold" WHERE "sessionId" = $1 ORDER BY "createdAt", id`, [sid]);
  const ordersOf = async (sid: string) => q<{ id: string; status: string; code: string | null; holdId: string | null }>(`SELECT id, status::text AS status, code, "holdId" FROM "TicketOrder" WHERE "sessionId" = $1 ORDER BY "createdAt", id`, [sid]);
  const star = async (sid: string, t: string) => (await q<{ sold: number; held: number }>(`SELECT sold, held FROM "TicketChannelQuota" WHERE "sessionId" = $1 AND "ticketTypeId" = $2 AND channel = '*'`, [sid, t]))[0];
  const bal = async (ev: Ev) => eq(await balance(ev.id), [], "I-1/I-1c");
  const later = (sec = 2) => ({ now: new Date(Date.now() + sec * 1000) });
  const path = (unitId: string) => `/s/${tSlugOf(unitId)}/${uSlug[unitId]}/ticket`;
  const inp = (unitId: string, jar: Jar, ip: string, extra: Rec = {}) => ({ tenantSlug: tSlugOf(unitId), unitSlug: uSlug[unitId], ip, cookies: jar.obj(), ...extra });
  // ── เส้นลูกค้าผ่าน platform ──
  const shop = async (jar: Jar, ip: string, unitId = uA, opts?: Rec) => jar.apply(await tb("loadTicketShop", inp(unitId, jar, ip), opts));
  const refOf = async (ev: Ev, jar: Jar, ip: string): Promise<string> => { const r = await shop(jar, ip, ev.unitId); ok(r.ok === true, `shop ${fmt(r)}`); const e = asArr(r.events).find((x) => x.name === ev.name); ok(e, `ไม่พบอีเวนต์ ${ev.name} ในรายการ`); return String(e?.ref); };
  const pick = async (jar: Jar, ip: string, unitId: string, eventRef: string, opts?: Rec) => jar.apply(await tb("loadTicketPick", inp(unitId, jar, ip, { eventRef, from: ymd(START) }), opts));
  type Held = { r: Rec; ref: string; p: Rec; sRef: string; d: string; tRef: string };
  const hold = async (ev: Ev, jar: Jar, ip: string, qty = 1, o: { ref?: string; nonce?: unknown; now?: Rec; p?: string } = {}): Promise<Held> => {
    const ref = o.ref ?? (await refOf(ev, jar, ip));
    const p = await pick(jar, ip, ev.unitId, ref); ok(p.ok === true, `pick ${fmt(p)}`);
    const s = asArr(p.sessions).find((x) => x.startsAt === START.toISOString()) ?? asArr(p.sessions)[0]; ok(s, `ไม่มีรอบ ${fmt(p.sessions)}`);
    const tRef = String(asArr(p.types)[0]?.ref);
    const form = { e: ref, d: String(s.localDate), s: String(s.ref), p: o.p ?? `${tRef}:${qty}`, nonce: "nonce" in o ? o.nonce : p.nonce };
    const r = jar.apply(await tb("startTicketHold", inp(ev.unitId, jar, ip, { form }), o.now ?? later()));
    return { r, ref, p, sRef: String(s.ref), d: String(s.localDate), tRef };
  };
  const checkout = async (unitId: string, jar: Jar, ip: string, opts?: Rec) => jar.apply(await tb("loadTicketCheckout", inp(unitId, jar, ip), opts));
  const confirm = async (unitId: string, jar: Jar, ip: string, o: { phone?: string; seen?: string; nonce?: unknown; now?: Rec; apply?: boolean; name?: string } = {}) => {
    const c = await checkout(unitId, jar, ip); ok(c.ok === true, `checkout ${fmt(c)}`);
    const form = { name: o.name ?? "", phone: o.phone ?? PHONE, nonce: "nonce" in o ? o.nonce : c.nonce, seen: o.seen ?? String(asRec(c.vm)?.totalSatang) };
    const r = await tb("confirmTicketHold", inp(unitId, jar, ip, { form }), o.now ?? later());
    if (o.apply !== false) jar.apply(r);
    return { r, c, form };
  };
  const order = (unitId: string, jar: Jar, ip: string, code: string) => tb("loadTicketOrder", inp(unitId, jar, ip, { code }));
  /** ลูกค้าครบเส้น: ถือ → ยืนยัน ⇒ code */
  const buy = async (ev: Ev, jar = new Jar(), ip = newIp(), qty = 1) => {
    const h = await hold(ev, jar, ip, qty); ok(h.r.ok === true, `hold ${fmt(h.r)}`);
    const c = await confirm(ev.unitId, jar, ip); ok(c.r.ok === true, `confirm ${fmt(c.r)}`);
    return { jar, ip, code: String(c.r.code), h, c };
  };

  // ═══════════════ ตัวช่วยของรอบ c2 ═══════════════
  try { if (!setupErr) for (const [tag, role, units, perms] of [["rv", "STAFF", [uA], { "payments.slip.review": true }], ["mk", "STAFF", [uA], { "ticket.order.markPaid": true }], ["no", "STAFF", [uA], { "ticket.checkin.scan": true }], ["ow", "STAFF", [uN1], { "payments.slip.review": true, "ticket.*": true }], ["na", "OWNER", ["*"], {}]] as [string, string, string[], Rec][]) {
    const id = rid(`u${tag}`); U[tag] = id;
    await insertRow("User", { id, email: `${EMAIL_PREFIX}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid(`mb${tag}`), userId: id, tenantId: tA, role, unitAccess: JSON.stringify(units), permissions: JSON.stringify(perms), acceptedAt: tag === "na" ? null : new Date(), updatedAt: new Date() });
  } } catch (e) { setupErr = `ผู้ใช้: ${errMsg(e)}`; console.log(`  ⚠️ ${setupErr}`); }
  const slipOn = async (unitId = uA, v = true) => { const t = tenantOf(unitId); const r = asRec(await (SET.mod?.setSettings as AnyFn)(setActor(t === tB ? "ob" : "oa"), { tenantId: t }, [{ key: "ticket.sell.slipEnabled", scope: "UNIT", scopeId: unitId, value: v }], { ackLegalWarn: true })) ?? {}; ok(r.ok === true, `ตั้ง slipEnabled ${fmt(r)}`); };
  const SV = await tryImport("@/lib/payment/slip-verify");
  const OC = await tryImport("@/lib/outbox-consumers");
  const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const png = (n = 96): Uint8Array => Uint8Array.from(Buffer.concat([PNG_SIG, randomBytes(n)]));
  let reads = 0; const puts: string[] = [];
  /** ไฟล์แบบ File ของ FormData · นับทุกครั้งที่มีคนอ่านไบต์ */
  const fileOf = (data: Uint8Array = png(), o: { type?: string; size?: number; boom?: boolean } = {}) => ({ size: o.size ?? data.length, type: o.type ?? "image/png", name: "slip.png", arrayBuffer: async () => { reads++; if (o.boom) throw new Error("อ่านไม่ได้"); return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength); } });
  const sOpts = (extra: Rec = {}, deps: Rec = {}) => ({ ...extra, deps: { put: async (p: string) => { puts.push(p); }, del: async () => 200, ...deps } });
  const send = (unitId: string, jar: Jar, ip: string, code: unknown, file: unknown = fileOf(), extra: Rec = {}, opts: Rec = sOpts()) => tb("submitTicketSlip", inp(unitId, jar, ip, { code, file, ...extra }), opts);
  const state = (unitId: string, jar: Jar, code: unknown, ip = newIp()) => tb("loadTicketSlip", inp(unitId, jar, ip, { code }), sOpts());
  type SlipRow = { id: string; tenantId: string; unitId: string; status: string; expectedSatang: number; checks: Rec; createdAt: Date };
  const slipsOf = async (orderId: string) => q<SlipRow>(`SELECT * FROM "PaymentSlip" WHERE "refId" = $1 ORDER BY "createdAt", id`, [orderId]);
  const slipCount = async () => (await q<{ n: number }>(`SELECT count(*)::int n FROM "PaymentSlip" WHERE "tenantId" = ANY($1::text[])`, [[tA, tB]]))[0].n;
  const oidOf = async (code: string) => (await q<{ id: string; holdId: string; status: string }>(`SELECT id, "holdId", status::text AS status FROM "TicketOrder" WHERE COALESCE(code, "orderNo") = $1 AND "tenantId" = ANY($2::text[])`, [code, [tA, tB]]))[0];
  const bought = async (tag: string, o: { unitId?: string; qty?: number; price?: number } = {}) => { const ev = await mkEvent(tag, { unitId: o.unitId, price: o.price }); const b = await buy(ev, new Jar(), newIp(), o.qty ?? 1); const row = await oidOf(b.code); return { ev, jar: b.jar, ip: newIp(), code: b.code, orderId: row.id, holdId: row.holdId }; };
  const mkSlip = (o: { orderId: string; status: string; unitId?: string; expected?: number; amount?: number | null; at?: Date; partial?: boolean; reviewReason?: string | null }) => insertRow("PaymentSlip", { id: rid("slip"), tenantId: tenantOf(o.unitId ?? uA), unitId: o.unitId ?? uA, domain: "TICKET", refType: "TICKET_ORDER", refId: o.orderId, fileId: rid("file"), imageHash: hex(32), transRef: hex(10).toUpperCase(), expectedSatang: o.expected ?? 35_000, amountSatang: o.amount === undefined ? 35_000 : o.amount, payerName: "ผู้โอน น.", reviewReason: o.reviewReason ?? null, checks: { idempotencyKey: `qck13c2-${hex(8)}`, items: {}, ...(o.status === "APPROVED" ? { decided: { decision: o.partial ? "APPROVE_PARTIAL" : "APPROVE", amountSatang: o.amount ?? 35_000, ...(o.partial ? { partial: true } : {}) } } : {}) }, status: o.status, createdAt: o.at ?? new Date() });
  const decide = (slipId: string, input: Rec, u = "oa") => call(SV.mod?.decideSlip as AnyFn, { userId: U[u] }, { tenantId: tA }, slipId, input);
  const deliver = async (slipId: string) => { const f = asRec(OC.mod?.consumers)?.["payment.slip.approved"] as AnyFn; return call(f, { id: rid("evt"), tenantId: tA, type: "payment.slip.approved", payload: { slipId }, systemId: null, unitId: uA }); };
  const rd = (n: string, u: string, input: unknown, tenantId = tA): Promise<Rec> => { const f = FAC.mod?.[n]; if (typeof f !== "function") throw new NotBuilt(n); return call(f as AnyFn, { tenantId, actorUserId: U[u] }, input); };
  const failOf = (r: unknown): Rec => { try { return asRec((CORE.mod?.ticketBuyFailOf as AnyFn)(r)) ?? { v: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  FAIL_KEYS.add("slipReceived");
  const FULL = PHONE;
  try { if (!setupErr) for (const u of [uA, uN1, uB]) await slipOn(u); } catch (e) { setupErr = `สวิตช์สลิป: ${errMsg(e)}`; console.log(`  ⚠️ ${setupErr}`); }

  await st("PC-2", "ลูกค้าซื้อครบเส้นผ่าน platform ⇒ ออเดอร์ PENDING · ไฟล์จำลองนับการอ่านได้ · รับผู้ใช้ 7 บทบาท", async () => {
    needSetup(); const o = await bought("PC2"); const n = reads; await fileOf().arrayBuffer(); eq([(await oidOf(o.code)).status, reads - n, Object.keys(U).length], ["PENDING", 1, 7], "ผล"); await bal(o.ev);
  });
  groupLine("PC");

  // ═══════════════ M ตารางรหัส ═══════════════
  console.log("\n── M: รหัสลูกค้าของสลิป ──");
  await st("M-1", "ticketBuyFailOf แยก SLIP_LIMIT · SLIP_PENDING · fields file · slipReceived · สวิตช์ปิด/ไม่มีที่เก็บ ⇒ UNAVAILABLE · ไม่มีเหตุ ⇒ ตารางเดิม · ไม่ส่ง details ต่อ", () => {
    needBuilt(); const x = { secretId: "LEAK0001" };
    const got = [{ code: "STATE_CONFLICT", details: { reason: "SLIP_LIMIT", ...x } }, { code: "STATE_CONFLICT", details: { status: "PENDING", reason: "SLIP_PENDING", ...x } }, { code: "STATE_CONFLICT", details: { status: "CANCELLED", slipReceived: true, ...x } }, { code: "STATE_CONFLICT", details: { status: "CANCELLED", slipReceived: false } }, { code: "STATE_CONFLICT", details: { status: "PAID", reason: "อื่น" } },
      { code: "VALIDATION", details: { fields: ["file"], ...x } }, { code: "FORBIDDEN", details: { reason: "SLIP_NOT_ENABLED" } }, { code: "FORBIDDEN" }, { code: "STORAGE_NOT_CONFIGURED" }, { code: "UNKNOWN", details: { reason: "SLIP_LIMIT" } }].map((r) => failOf({ ok: false, ...r }));
    eq(got, [{ ok: false, code: "SLIP_LIMIT" }, { ok: false, code: "SLIP_PENDING" }, { ok: false, code: "STATE_CHANGED", slipReceived: true }, { ok: false, code: "STATE_CHANGED" }, { ok: false, code: "STATE_CHANGED" }, { ok: false, code: "INVALID", fields: ["file"] }, { ok: false, code: "UNAVAILABLE" }, { ok: false, code: "NOT_FOUND" }, { ok: false, code: "UNAVAILABLE" }, { ok: false, code: "BUSY" }], "ตาราง");
    eq([...((CORE.mod?.TICKET_SLIP_ERROR_CODES as string[] | undefined) ?? [])].sort(), ["SLIP_CONTACT_SHOP", "SLIP_LIMIT", "SLIP_PENDING"], "รหัสเพิ่ม"); eq((CORE.mod?.TICKET_BUY_ERROR_CODES as string[]).length, 19, "รายการเดิมไม่เปลี่ยน");
  });
  groupLine("M");

  // ═══════════════ U ทางส่งสลิป ═══════════════
  console.log("\n── U: submitTicketSlip (platform) ──");
  await st("U-1", "ถัง 10/ชม./IP/ร้าน มาก่อนอ่านไฟล์: 10 ครั้งแรกผ่านถัง (รวมไม่มีออเดอร์) · ครั้งที่ 11 ของออเดอร์จริง ⇒ RATE_LIMITED LIMIT ไม่อ่านไฟล์ ไม่อัป ไม่มีแถว · IP อื่น/ร้านอื่น IP เดิมไม่ติด (MU-1 MU-2)", async () => {
    needSetup(); const o = await bought("U1"); const now = new Date(); const ip = newIp(); needBuilt();
    const first: unknown[] = []; for (let i = 0; i < 10; i++) first.push((await send(uA, new Jar(), ip, "ไม่มี", fileOf(), {}, sOpts({ now }))).code); eq(first, Array(10).fill("NOT_FOUND"), "10 ครั้งแรก");
    const r0 = reads, p0 = puts.length; const x = await send(uA, o.jar, ip, o.code, fileOf(), {}, sOpts({ now })); failShapeOk(x, "ครั้งที่ 11");
    eq([x.code, x.reason, Number(x.retryAfterSec) >= 1 && Number(x.retryAfterSec) <= 3600, reads - r0, puts.length - p0, (await slipsOf(o.orderId)).length], ["RATE_LIMITED", "LIMIT", true, 0, 0, 0], "เกินถัง");
    const other = await send(uB, new Jar(), ip, "ไม่มี", fileOf(), {}, sOpts({ now })), y = await send(uA, o.jar, newIp(), o.code, fileOf(), {}, sOpts({ now })); eq([other.code, y.ok, reads - r0, puts.length - p0], ["NOT_FOUND", true, 1, 1], `ร้านอื่น/IP อื่น ${fmt(y)}`);
    const at = async (min: number, unitId = uA) => (await send(unitId, new Jar(), ip, "ไม่มี", fileOf(), {}, sOpts({ now: new Date(now.getTime() + min * 60_000) }))).code; eq([await at(0, uN1), await at(59), await at(61)], ["RATE_LIMITED", "RATE_LIMITED", "NOT_FOUND"], "หน่วยอื่นร้านเดียวกันใช้ถังเดียวกัน · หน้าต่าง 60 นาที");
  });
  await st("U-2", "ตัวจำกัดล่ม ⇒ LIMITER_DOWN · อ่าน IP ไม่ได้ ⇒ NO_CLIENT · ทั้งคู่ไม่อ่านไฟล์ ไม่มีแถว (ปิดไว้ก่อน · MU-2)", async () => {
    needSetup(); const o = await bought("U2"); needBuilt(); const r0 = reads, p0 = puts.length;
    const a = await send(uA, o.jar, newIp(), o.code, fileOf(), {}, sOpts({}, { query: async () => { throw new Error("db down"); } })), b = await send(uA, o.jar, "ไม่ใช่ไอพี", o.code);
    eq([a.code, a.reason, b.code, b.reason, reads - r0, puts.length - p0, (await slipsOf(o.orderId)).length], ["RATE_LIMITED", "LIMITER_DOWN", "RATE_LIMITED", "NO_CLIENT", 0, 0, 0], "ผล");
  });
  await st("U-3", "ไม่มีคุกกี้ · คุกกี้หน่วย/ร้านอื่น · คุกกี้ถูกแก้ · code ของคนอื่น · code มั่ว ⇒ NOT_FOUND เหมือนกันทุกไบต์ (ส่ง+อ่านสถานะ) ไม่อ่านไฟล์ ไม่มีแถว (MU-3)", async () => {
    needSetup(); const v = await bought("U3v"), w = await bought("U3w"), b = await bought("U3b", { unitId: uB }); needBuilt();
    const dev = String(v.jar.m.get(CK().dev)), ord = String(v.jar.m.get(CK().ord)); const jarOf = (o?: string) => { const j = new Jar(); j.m.set(CK().dev, dev); if (o !== undefined) j.m.set(CK().ord, o); return j; };
    const mid = Math.floor(ord.length / 2); const forged = `${ord.slice(0, mid)}${ord[mid] === "A" ? "B" : "A"}${ord.slice(mid + 1)}`;
    const cases: [string, Jar, unknown][] = [[uA, jarOf(), v.code], [uN1, jarOf(ord), v.code], [uB, jarOf(ord), v.code], [uA, jarOf(String(b.jar.m.get(CK().ord))), b.code], [uA, jarOf(forged), v.code], [uA, jarOf(ord), w.code], [uA, jarOf(ord), "TK-ไม่มีจริง"], [uA, jarOf(ord), null], [uA, jarOf(ord), { code: v.code }]];
    const r0 = reads, n = await slipCount(); const a: Rec[] = [], s: Rec[] = []; for (const [u, j, c] of cases) { j.m.delete("x"); a.push(body(await send(u, j, newIp(), c))); s.push(body(await state(u, j, c))); }
    const nf = { ok: false, code: "NOT_FOUND" }; eq([a, s, reads - r0, (await slipCount()) - n], [cases.map(() => nf), cases.map(() => nf), 0, 0], "ผล");
    const j = jarOf(ord); eq((await send(uA, j, newIp(), v.code)).ok, true, "ตัวควบคุมบวก: คุกกี้ถูก ⇒ ส่งได้");
  });
  await st("U-4", "ค่าที่ส่งเกินมาใน input (deps · opts · tenantId/unitId/shopId · amount · expectedSatang · status · domain · token) ถูกทิ้ง: ใช้ที่เก็บของเซิร์ฟเวอร์ · ยอดคาด = ยอดออเดอร์ · แถวอยู่ร้าน/หน่วยเดิม (MU-4)", async () => {
    needSetup(); const o = await bought("U4", { qty: 2 }); needBuilt(); let evil = 0; const trap = async () => { evil++; return 200; }; const p0 = puts.length;
    const f = { ...fileOf(), deps: { put: trap, del: trap }, expectedSatang: 1 }; const r = await send(uA, o.jar, o.ip, o.code, f, { deps: { put: trap, del: trap, query: trap, policy: { maxAgeHours: 9999, autoApprove: true } }, opts: { deps: { put: trap } }, tenantId: tB, unitId: uB, shopId: tB, amount: 1, amountSatang: 1, expectedSatang: 1, status: "APPROVED", domain: "HOTEL", token: "x".repeat(20) });
    const rows = await slipsOf(o.orderId); eq([r.ok, evil, puts.length - p0, rows.map((s) => [s.tenantId, s.unitId, s.expectedSatang, s.status])], [true, 0, 1, [[tA, uA, 70_000, "NEEDS_REVIEW"]]], `ผล ${fmt(r)}`);
  });
  await st("U-5", "ไฟล์เสีย ⇒ INVALID [file]: ไม่มี · สตริง · GIF/PDF · ว่าง · เกิน 5 MB · บอกขนาดเท็จ · ไบต์หัวไม่ใช่รูป · อ่านแล้วโยน · ชนิด/ขนาดผิด ⇒ ไม่อ่านไบต์ · ไม่มีการอัป/แถว · 5 MB พอดีรับ", async () => {
    needSetup(); const o = await bought("U5"); needBuilt(); const MB5 = 5 * 1024 * 1024; const p0 = puts.length; const r0 = reads;
    const cheap = [undefined, "slip.png", [], fileOf(png(), { type: "image/gif" }), fileOf(png(), { type: "application/pdf" }), fileOf(png(), { size: 0 }), fileOf(png(), { size: MB5 + 1 }), fileOf(png(), { size: Number.NaN })];
    const got: unknown[] = []; for (const f of cheap) { const r = await tb("submitTicketSlip", inp(uA, o.jar, newIp(), { code: o.code, file: f }), sOpts()); failShapeOk(r, "ไฟล์เสีย"); got.push([r.code, r.fields]); } eq([got, reads - r0], [cheap.map(() => ["INVALID", ["file"]]), 0], "ไม่อ่านไบต์");
    const deep = [fileOf(png(MB5), { size: 100 }), fileOf(Uint8Array.from(randomBytes(64))), fileOf(png(), { boom: true }), fileOf(png(), { type: "image/jpeg" })]; const g2: unknown[] = []; for (const f of deep) { const r = await send(uA, o.jar, newIp(), o.code, f); g2.push([r.code, r.fields]); }
    eq([g2, puts.length - p0, (await slipsOf(o.orderId)).length], [deep.map(() => ["INVALID", ["file"]]), 0, 0], "หลังอ่าน"); const y = await send(uA, o.jar, newIp(), o.code, fileOf(png(MB5 - 8))); eq([y.ok, puts.length - p0], [true, 1], `5 MB พอดี ${fmt(y)}`);
  });
  await st("U-6", "ส่งได้ (File จริง) ⇒ {ok, slip{status, at}, setCookies} เท่านั้น · รอตรวจอยู่ส่งซ้ำ ⇒ ใบเดิม แถวเดียว + existing true (รูปใหม่ไม่ถูกเก็บ) · ยกเลิกขณะรอ ⇒ SLIP_PENDING ออเดอร์คง · ร้านปฏิเสธแล้ว ⇒ ยกเลิกได้ · ผลไม่มี id ภายใน/token", async () => {
    needSetup(); const o = await bought("U6"); needBuilt(); const a = await send(uA, o.jar, o.ip, o.code, new File([png() as BlobPart], "s.png", { type: "image/png" })); keysEq(a, ["ok", "slip", "setCookies"], "ผล"); keysEq(a.slip, ["status", "at"], "slip");
    const b = await send(uA, o.jar, o.ip, o.code); keysEq(b, ["ok", "slip", "existing", "setCookies"], "ส่งซ้ำ"); eq(b.existing, true, "ธงใบเดิม"); const rows = await slipsOf(o.orderId); eq([asRec(a.slip)?.status, a.slip, rows.length], ["NEEDS_REVIEW", b.slip, 1], "ส่งซ้ำ");
    const c = await tb("cancelTicketOrder", inp(uA, o.jar, o.ip, { code: o.code })); failShapeOk(c, "ยกเลิก"); eq([c.code, (await oidOf(o.code)).status], ["SLIP_PENDING", "PENDING"], "ขณะรอ");
    const s = await state(uA, o.jar, o.code); const j = JSON.stringify([body(a), body(b), body(c), body(s)]); const file = (await q<{ f: string }>(`SELECT "fileId" f FROM "PaymentSlip" WHERE id = $1`, [rows[0].id]))[0].f;
    eq([tA, uA, o.ev.id, o.orderId, o.holdId, rows[0].id, file, FULL, "http", "private:"].filter((x) => j.includes(x)), [], "หลุด");
    eq((await decide(rows[0].id, { decision: "REJECT", reason: "ภาพไม่ชัด" })).ok, true, "ปฏิเสธ"); const d = await tb("cancelTicketOrder", inp(uA, o.jar, o.ip, { code: o.code })); eq([d.ok, (await oidOf(o.code)).status], [true, "CANCELLED"], "หลังปฏิเสธ"); await bal(o.ev);
  });
  await st("U-7", "ออเดอร์ถูกยกเลิกระหว่างอัป (ก หมดเวลา · ข ลูกค้ากดยกเลิก) ⇒ STATE_CHANGED + slipReceived true (ไม่ใช่ ok) · ส่งหลังยกเลิก ⇒ STATE_CHANGED ไม่มี slipReceived (MU-11)", async () => {
    needSetup(); const a = await bought("U7a"), b = await bought("U7b"); needBuilt(); let c: Rec = {}; const prisma0 = DBI.mod?.prisma;
    const ra = await send(uA, a.jar, a.ip, a.code, fileOf(), {}, sOpts({}, { put: async () => { await pool.query(`UPDATE "TicketHold" SET "expiresAt" = now() - interval '2 seconds' WHERE id = $1`, [a.holdId]); await (FAC.mod?.expireHolds as AnyFn)(prisma0, new Date()); } }));
    const rb = await send(uA, b.jar, b.ip, b.code, fileOf(), {}, sOpts({}, { put: async () => { c = await tb("cancelTicketOrder", inp(uA, b.jar, newIp(), { code: b.code })); } })); const r2 = await send(uA, b.jar, b.ip, b.code);
    failShapeOk(ra, "ก"); eq([c.ok, body(ra), body(rb), body(r2)], [true, { ok: false, code: "STATE_CHANGED", slipReceived: true }, { ok: false, code: "STATE_CHANGED", slipReceived: true }, { ok: false, code: "STATE_CHANGED" }], "ผล"); await bal(a.ev); await bal(b.ev);
  });
  await st("U-8", "สวิตช์สลิปปิด ⇒ UNAVAILABLE ไม่อัป ไม่มีแถว · loadTicketSlip enabled false canSubmit false · เปิดออเดอร์ยังได้", async () => {
    needSetup(); await slipOn(uN1, false); const o = await bought("U8", { unitId: uN1 }); needBuilt(); const p0 = puts.length; try {
      const r = await send(uN1, o.jar, o.ip, o.code), s = await state(uN1, o.jar, o.code); failShapeOk(r, "ปิด"); eq([r.code, puts.length - p0, (await slipsOf(o.orderId)).length, body(s), (await order(uN1, o.jar, o.ip, o.code)).ok], ["UNAVAILABLE", 0, 0, { ok: true, enabled: false, canSubmit: false, remaining: 5, slip: null }, true], "ผล");
    } finally { await slipOn(uN1); }
  });
  await st("U-9", "ครบ 5 สลิป (ปฏิเสธทั้งหมด) ⇒ SLIP_LIMIT ไม่อัป ไม่มีแถวที่ 6 · canSubmit false · ใบที่ 5 ยังส่งได้", async () => {
    needSetup(); const o = await bought("U9"); needBuilt(); for (let i = 0; i < 4; i++) await mkSlip({ orderId: o.orderId, status: "REJECTED", at: new Date(Date.now() - 60_000 + i) }); eq((await state(uA, o.jar, o.code)).canSubmit, true, "4 ใบ");
    ok((await send(uA, o.jar, o.ip, o.code)).ok === true, "ใบที่ 5"); await decide((await slipsOf(o.orderId)).at(-1)!.id, { decision: "REJECT", reason: "ภาพไม่ชัด" }); const p0 = puts.length; const r = await send(uA, o.jar, o.ip, o.code); failShapeOk(r, "ครบ");
    const s = await state(uA, o.jar, o.code); eq([r.code, puts.length - p0, (await slipsOf(o.orderId)).length, s.enabled, s.canSubmit, asRec(s.slip)?.status], ["SLIP_LIMIT", 0, 5, true, false, "REJECTED"], "ผล");
  });
  await st("U-10", "สลิปที่ระบบตีซ้ำทันที ⇒ ok:false SLIP_CONTACT_SHOP (ไม่ใช่ ok) · ส่งใหม่ด้วยรูปอื่นได้ · ร้านอนุมัติแล้ว (ยอดขาด) ส่งใบใหม่ ⇒ SLIP_CONTACT_SHOP ไม่บอกว่ารับใบใหม่ (MU-6)", async () => {
    needSetup(); const a = await bought("U10a"), b = await bought("U10b"); needBuilt(); const img = png(); ok((await send(uA, a.jar, a.ip, a.code, fileOf(img))).ok === true, "ใบแรก");
    const r = await send(uA, b.jar, b.ip, b.code, fileOf(img)); failShapeOk(r, "ซ้ำ"); const s = await state(uA, b.jar, b.code); eq([body(r), (await slipsOf(b.orderId)).map((x) => x.status), s.canSubmit, asRec(s.slip)?.status], [{ ok: false, code: "SLIP_CONTACT_SHOP" }, ["REJECTED"], true, "REJECTED"], "ซ้ำ");
    eq((await send(uA, b.jar, b.ip, b.code)).ok, true, "รูปใหม่"); const sid = (await slipsOf(a.orderId))[0].id; eq((await decide(sid, { decision: "APPROVE_PARTIAL", amountSatang: 10_000, reason: "โอนขาด", transRef: hex(8) })).ok, true, "อนุมัติบางส่วน"); const p0 = puts.length;
    const t = await send(uA, a.jar, a.ip, a.code); eq([body(t), puts.length - p0, (await slipsOf(a.orderId)).length], [{ ok: false, code: "SLIP_CONTACT_SHOP" }, 0, 1], "หลังอนุมัติบางส่วน");
  });
  await st("U-11", "qrPayload: ยาวเกิน/ไม่ใช่สตริง ⇒ ทิ้ง (สลิปยังเข้าคิวตรวจ ไม่ตอบว่าไฟล์เสีย) · ความยาวปกติ ⇒ ส่งต่อ (MU-5)", async () => {
    needSetup(); const os = [await bought("U11a"), await bought("U11b"), await bought("U11c")]; needBuilt(); const got: unknown[] = []; const inner = `000600000101030040216${hex(8).toUpperCase()}`; const good = `00${String(inner.length).padStart(2, "0")}${inner}`;
    for (const [i, qr] of ["9".repeat(4097), { a: 1 }, good].entries()) { const r = await send(uA, os[i].jar, os[i].ip, os[i].code, fileOf(), { qrPayload: qr }); got.push([r.ok, (await slipsOf(os[i].orderId))[0]?.checks.qr]); } eq(got, [[true, "NONE"], [true, "NONE"], [true, "PARSED"]], "ผล");
  });
  await st("U-12", "ยิงพร้อมกัน 6: รูปใหม่ ⇒ แถวเดียว · รูปที่ระบบตีซ้ำทุกใบ ⇒ ไม่เกิน 5 แถว ไม่มี ok ปลอม · หลังครบ ⇒ SLIP_LIMIT", async () => {
    needSetup(); const a = await bought("U12a"), b = await bought("U12b"); needBuilt(); const img = png();
    const ra = await Promise.all(Array.from({ length: 6 }, (_, i) => send(uA, a.jar, a.ip, a.code, fileOf(i ? png() : img)))); const ro = await slipsOf(a.orderId); eq([ra.map((r) => r.ok), ro.length], [Array(6).fill(true), 1], `รูปใหม่ ${fmt(ra.map(body))}`); eq(ra.filter((r) => r.existing !== true).length, 1, "ใบที่ถูกเก็บจริงมีใบเดียว ที่เหลือบอกว่าเป็นใบเดิม");
    const dup = png(); await pool.query(`UPDATE "PaymentSlip" SET "imageHash" = $2 WHERE id = $1`, [ro[0].id, sha256Bytes(dup)]);
    const rb = await Promise.all(Array.from({ length: 6 }, () => send(uA, b.jar, b.ip, b.code, fileOf(dup)))); const rows = await slipsOf(b.orderId);
    ok(rb.every((r) => r.ok === false && ["SLIP_CONTACT_SHOP", "SLIP_LIMIT", "BUSY"].includes(String(r.code))), `คำตอบ ${fmt(rb.map(body))}`); ok(rows.length >= 1 && rows.length <= 5 && rows.every((s) => s.status === "REJECTED"), `แถว ${rows.length}`);
    for (let i = rows.length; i < 5; i++) await send(uA, b.jar, newIp(), b.code, fileOf(dup)); const z = await Promise.all(Array.from({ length: 6 }, () => send(uA, b.jar, newIp(), b.code, fileOf(dup)))); eq([z.map((r) => r.code), (await slipsOf(b.orderId)).length], [Array(6).fill("SLIP_LIMIT"), 5], "ครบแล้ว");
  });
  groupLine("U");

  // ═══════════════ L ตัวอ่านสถานะ ═══════════════
  console.log("\n── L: loadTicketSlip ──");
  await st("L-1", "canSubmit ตารางความจริง: สถานะออเดอร์ × สวิตช์ × สลิปล่าสุด (ไม่มี/5 สถานะ) × ครบเพดาน — จริงเฉพาะ PENDING ∧ เปิด ∧ (ไม่มี|REJECTED) ∧ < 5 · ทุกแถวเทียบผลส่งจริง (canSubmit ⇔ ส่งได้และมีแถวเพิ่ม) · ยอด 0 ⇒ ส่งไม่ได้ · ชุดคีย์เคร่ง (MU-7)", async () => {
    needSetup(); const o = await bought("L1"); needBuilt(); const bad: string[] = []; let n = 0, yes = 0;
    /** ส่งจริงแล้วเทียบ canSubmit · ลบแถวที่เพิ่ม */
    const tryReal = async (x: { jar: Jar; code: string; orderId: string }, s: Rec): Promise<string> => { const b = (await slipsOf(x.orderId)).map((y) => y.id); const r = await send(uA, x.jar, newIp(), x.code); const add = (await slipsOf(x.orderId)).filter((y) => !b.includes(y.id)); if (add.length) await pool.query(`DELETE FROM "PaymentSlip" WHERE id = ANY($1::text[])`, [add.map((y) => y.id)]); return (s.canSubmit === true) === (r.ok === true && add.length === 1) ? "" : `can=${fmt(s.canSubmit)} ส่งจริง ${fmt(body(r))} แถวเพิ่ม ${add.length}`; };
    try { for (const on of [true, false]) { await slipOn(uA, on); for (const last of [null, "REJECTED", "PENDING", "NEEDS_REVIEW", "APPROVED", "AUTO_APPROVED", "FULL"] as const) {
      const cnt = last === null ? 0 : last === "FULL" ? 5 : 2; const real = last === "FULL" ? "REJECTED" : last; for (let i = 0; i < cnt; i++) await mkSlip({ orderId: o.orderId, status: i === cnt - 1 ? String(real) : "REJECTED", at: new Date(Date.now() - 60_000 + i * 1000), amount: 1 }); // ยอด 1 สต. ⇒ ใบ AUTO_APPROVED ไม่ลงเงินตอนส่งจริง
      for (const status of ["PENDING", "PAID", "CANCELLED"]) {
        await pool.query(`UPDATE "TicketOrder" SET status = $2::"TicketOrderStatus" WHERE id = $1`, [o.orderId, status]); const r = await state(uA, o.jar, o.code); n++; const want = status === "PENDING" && on && (last === null || last === "REJECTED"); if (want) yes++;
        keysEq(r, ["ok", "enabled", "canSubmit", "remaining", "slip", "setCookies"], "ผล"); if (r.slip !== null) keysEq(r.slip, ["status", "at"], "slip"); if (r.canSubmit !== want || r.enabled !== on || (asRec(r.slip)?.status ?? null) !== real) bad.push(`${status}/${on}/${last} ⇒ ${fmt(body(r))}`);
        const t = await tryReal(o, r); if (t) bad.push(`${status}/${on}/${last} ${t}`);
      }
      await pool.query(`DELETE FROM "PaymentSlip" WHERE "refId" = $1`, [o.orderId]);
    } } } finally { await slipOn(uA, true); await pool.query(`UPDATE "TicketOrder" SET status = 'PENDING' WHERE id = $1`, [o.orderId]); }
    eq([bad, n, yes], [[], 42, 2], "ตาราง"); await bal(o.ev);
    const z = await bought("L1z"); await pool.query(`UPDATE "TicketOrder" SET "totalSatang" = 0 WHERE id = $1`, [z.orderId]); const sz = await state(uA, z.jar, z.code); eq([sz.canSubmit, await tryReal(z, sz), (await send(uA, z.jar, z.ip, z.code)).code], [false, "", "NO_PAYMENT_NEEDED"], "ยอด 0");
  });
  await st("L-2", "ออเดอร์ต้นทาง STAFF (hold ที่พนักงานถือ) ⇒ NOT_FOUND ทั้งอ่านสถานะและส่ง · ไม่มีแถว", async () => {
    needSetup(); const o = await bought("L2"); needBuilt(); await pool.query(`UPDATE "TicketHold" SET "idempotencyKey" = 'st:' || id WHERE id = $1`, [o.holdId]); eq([body(await state(uA, o.jar, o.code)), body(await send(uA, o.jar, o.ip, o.code)), (await slipsOf(o.orderId)).length], [{ ok: false, code: "NOT_FOUND" }, { ok: false, code: "NOT_FOUND" }, 0], "ผล");
  });
  await st("L-3", "ที่เก็บไฟล์ยังไม่ตั้ง ⇒ enabled/canSubmit false และส่งจริงได้ UNAVAILABLE · ตั้งครบ ⇒ ทั้งคู่ true (ตัวตรวจเดียวกับทางส่ง · r1 m8)", async () => {
    needSetup(); const o = await bought("L3"); needBuilt(); const K = ["SHARK_BUNNY_ZONE", "SHARK_BUNNY_KEY", "SHARK_BUNNY_CDN"]; const old = K.map((k) => process.env[k]); const get = async () => { const s = await tb("loadTicketSlip", inp(uA, o.jar, newIp(), { code: o.code })); return [s.enabled, s.canSubmit]; };
    let off: unknown, sent: Rec = {}, on: unknown; try { for (const k of K) delete process.env[k]; off = await get(); sent = await tb("submitTicketSlip", inp(uA, o.jar, o.ip, { code: o.code, file: fileOf() })); for (const k of K) process.env[k] = "qc-ไม่ใช้จริง"; on = await get(); } finally { K.forEach((k, i) => { if (old[i] === undefined) delete process.env[k]; else process.env[k] = old[i]; }); }
    eq([off, sent.code, (await slipsOf(o.orderId)).length, on], [[false, false], "UNAVAILABLE", 0, [true, true]], "ผล");
  });
  groupLine("L");

  // ═══════════════ Q ตัวอ่านฝั่งร้าน ═══════════════
  console.log("\n── Q: คิวสลิป/ธง/เงินไม่ลงออเดอร์ (ฝั่งร้าน) ──");
  await st("Q-1", "คิว: ชุดคีย์ · เลขออเดอร์ ยอดคาด ยอดสลิป เหตุ เวลา เบอร์ปิดบัง สถานะออเดอร์ · เก่าสุดก่อน · เฉพาะรอตรวจของหน่วยนี้ · สลิปที่ไม่พบออเดอร์ยังเห็น · ไม่มีเบอร์เต็ม/ชื่อ (MU-8 MU-9)", async () => {
    needSetup(); const a = await bought("Q1a"), b = await bought("Q1b"), o1 = await bought("Q1n", { unitId: uN1 }), ob = await bought("Q1s", { unitId: uB }); needBuilt(); const t0 = Date.now() - 7_200_000;
    const s1 = await mkSlip({ orderId: a.orderId, status: "NEEDS_REVIEW", at: new Date(t0), reviewReason: "UNVERIFIED,AMOUNT_SHORT", amount: 20_000 }), s2 = await mkSlip({ orderId: b.orderId, status: "PENDING", at: new Date(t0 + 1000), amount: null }), s3 = await mkSlip({ orderId: rid("gone"), status: "NEEDS_REVIEW", at: new Date(t0 + 2000) });
    const x = [await mkSlip({ orderId: a.orderId, status: "REJECTED", at: new Date(t0) }), await mkSlip({ orderId: a.orderId, status: "APPROVED", at: new Date(t0) }), await mkSlip({ orderId: o1.orderId, unitId: uN1, status: "NEEDS_REVIEW", at: new Date(t0) }), await mkSlip({ orderId: ob.orderId, unitId: uB, status: "NEEDS_REVIEW", at: new Date(t0) })];
    const cross = await mkSlip({ orderId: o1.orderId, status: "NEEDS_REVIEW", at: new Date(t0 + 3000) }); // แถวหน่วย A ที่ชี้ออเดอร์หน่วยอื่น ⇒ เห็นสลิป แต่ไม่ดึงข้อมูลออเดอร์ข้ามหน่วย
    const r = await rd("listTicketSlipQueue", "oa", { unitId: uA }); ok(r.ok === true, fmt(r)); const it = asArr(r.items); const ids = it.map((i) => String(i.slipId)); eq([ids.slice(0, 4), ids.filter((i) => x.includes(i)), Number(r.total) >= 4, r.hasMore], [[s1, s2, s3, cross], [], true, false], "ลำดับ/ขอบเขต");
    keysEq(it[0], ["slipId", "orderId", "orderCode", "expectedSatang", "amountSatang", "reasons", "status", "at", "phoneMasked", "orderStatus", "holdExpiresAt"], "แถว");
    eq([it[0].orderCode, it[0].expectedSatang, it[0].amountSatang, it[0].reasons, it[0].at, it[0].orderStatus, /^•+5678$/.test(String(it[0].phoneMasked)), Number.isFinite(Date.parse(String(it[0].holdExpiresAt)))], [a.code, 35_000, 20_000, ["UNVERIFIED", "AMOUNT_SHORT"], new Date(t0).toISOString(), "PENDING", true, true], "ค่า");
    eq([it[1].amountSatang, [it[2], it[3]].map((i) => [i.orderCode, i.orderStatus, i.phoneMasked, i.holdExpiresAt])], [null, [[null, null, null, null], [null, null, null, null]]], "ไม่พบออเดอร์ในหน่วย"); const j = JSON.stringify(r); eq([FULL, BUYER, "ผู้โอน", o1.code].filter((v) => j.includes(v)), [], "หลุด");
    await pool.query(`DELETE FROM "PaymentSlip" WHERE id = ANY($1::text[])`, [[s1, s2, s3, cross, ...x]]);
  });
  await st("Q-2", "สิทธิ์: คิว/เงินไม่ลง ต้อง payments.slip.review · ธงเห็นได้ด้วยสิทธิ์ออเดอร์หรือสลิป · พนักงานไม่มีสิทธิ์ ⇒ FORBIDDEN · หน่วยที่เข้าไม่ได้/ร้านอื่น/ยังไม่ตอบรับ/หน่วยไม่ใช่ตั๋ว ⇒ NOT_FOUND (MU-8)", async () => {
    needSetup(); needBuilt(); const c = async (n: string, u: string, unitId = uA, t = tA) => { const r = await rd(n, u, n === "ticketSlipFlags" ? { unitId, orderIds: ["x"] } : { unitId }, t); return r.ok === true ? "ok" : String(r.code); }; const got: Rec = {};
    for (const n of ["listTicketSlipQueue", "ticketSlipFlags", "listTicketSlipUnapplied"]) got[n] = [await c(n, "oa"), await c(n, "rv"), await c(n, "mk"), await c(n, "no"), await c(n, "ow"), await c(n, "na"), await c(n, "ob"), await c(n, "ob", uA, tB), await c(n, "oa", uB), await c(n, "oa", uBk), await c(n, "ow", uN1)];
    const NF = "NOT_FOUND"; const money = ["ok", "ok", "FORBIDDEN", "FORBIDDEN", NF, NF, NF, NF, NF, NF, "ok"]; eq(got, { listTicketSlipQueue: money, ticketSlipFlags: ["ok", "ok", "ok", "FORBIDDEN", NF, NF, NF, NF, NF, NF, "ok"], listTicketSlipUnapplied: money }, "ตาราง [เจ้าของ ตรวจสลิป รับเงิน อื่น นอกหน่วย ไม่ตอบรับ ร้านอื่น ร้านอื่น(ctxตัวเอง) หน่วยร้านอื่น BOOKING ในหน่วย]");
    eq([(await rd("listTicketSlipQueue", "oa", { unitId: uA, tenantId: tB })).code, (await rd("ticketSlipFlags", "oa", { unitId: uA, orderIds: Array(201).fill("x") })).code, (await rd("listTicketSlipQueue", "oa", null)).code], ["VALIDATION", "VALIDATION", NF], "อินพุต");
  });
  await st("Q-3", "ธง: คืนเฉพาะออเดอร์ที่ถามและมีสลิปรอตรวจในหน่วยนี้ · ปฏิเสธ/อนุมัติแล้ว/ไม่มีสลิป/ออเดอร์หน่วยอื่น ⇒ ไม่อยู่ (MU-8)", async () => {
    needSetup(); const a = await bought("Q3a"), b = await bought("Q3b"), c = await bought("Q3c"), n = await bought("Q3n", { unitId: uN1 }), d = await bought("Q3d"); needBuilt();
    await mkSlip({ orderId: a.orderId, status: "REJECTED", at: new Date(Date.now() - 5000) }); await mkSlip({ orderId: a.orderId, status: "NEEDS_REVIEW" }); await mkSlip({ orderId: b.orderId, status: "REJECTED" }); await mkSlip({ orderId: c.orderId, status: "APPROVED" }); await mkSlip({ orderId: n.orderId, unitId: uN1, status: "PENDING" }); await mkSlip({ orderId: d.orderId, status: "PENDING" });
    const r = await rd("ticketSlipFlags", "mk", { unitId: uA, orderIds: [a, b, c, n].map((x) => x.orderId) }); eq(r, { ok: true, waiting: [a.orderId] }, "ผล"); eq(await rd("ticketSlipFlags", "mk", { unitId: uA, orderIds: [] }), { ok: true, waiting: [] }, "ว่าง");
  });
  await st("Q-4", "เงินไม่ลงออเดอร์: ยอดขาด · ยกเลิกแล้ว · จ่ายซ้ำ (ผ่าน consumer จริง) · อนุมัติแล้วรอคิว ⇒ NOT_APPLIED · ลงเงินแล้ว/จ่ายแล้วร้านยกเลิกทีหลัง ⇒ ไม่อยู่ · ใหม่สุดก่อน · ไม่ข้ามหน่วย", async () => {
    needSetup(); const mk = async (t: string) => bought(`Q4${t}`); const sh = await mk("sh"), ca = await mk("ca"), du = await mk("du"), wa = await mk("wa"), pa = await mk("pa"), pc = await mk("pc"), pf = await mk("pf"), on = await bought("Q4n", { unitId: uN1 }); needBuilt();
    const as = { tenantId: tA, actorUserId: U.oa }; const t0 = Date.now() + 60_000; const S = (o: { orderId: string }, i: number, x: Rec = {}) => mkSlip({ orderId: o.orderId, status: "APPROVED", at: new Date(t0 + i * 1000), ...x });
    const sSh = await S(sh, 1, { amount: 10_000, partial: true }); await deliver(sSh); const cx = await call(svcFn("cancelOrderAs"), as, { unitId: uA, orderId: ca.orderId }); ok(cx.ok === true, fmt(cx)); const sCa = await S(ca, 2); await deliver(sCa);
    const mp = await call(svcFn("markPaidAs"), as, { unitId: uA, orderId: du.orderId }); ok(mp.ok === true, fmt(mp)); const sDu = await S(du, 3); await deliver(sDu); const sWa = await S(wa, 4); const sPa = await S(pa, 5); await deliver(sPa); const sPc = await S(pc, 6); await deliver(sPc); const c2 = await call(svcFn("cancelOrderAs"), as, { unitId: uA, orderId: pc.orderId }); ok(c2.ok === true, fmt(c2));
    const sPf = await S(pf, 7); await insertRow("OutboxEvent", { id: rid("ev"), tenantId: tA, unitId: uA, type: "ticket.order.paidAfterCancel", idempotencyKey: `ticket.order.paidAfterCancel#${sPf}#PAY_FAILED`, payload: { orderId: pf.orderId, unitId: uA, slipId: sPf, reason: "PAY_FAILED", amountSatang: 35_000 }, status: "DONE" }); await S(on, 8, { unitId: uN1 });
    const get = async () => asArr((await rd("listTicketSlipUnapplied", "rv", { unitId: uA })).items).filter((i) => [sSh, sCa, sDu, sWa, sPa, sPc, sPf].includes(String(i.slipId)) || i.orderId === on.orderId);
    const it = await get(); eq(it.map((i) => [i.slipId, i.reason, i.orderStatus, i.approvedSatang, i.totalSatang]), [[sPf, "PAY_FAILED", "PENDING", 35_000, 35_000], [sWa, "NOT_APPLIED", "PENDING", 35_000, 35_000], [sDu, "DUPLICATE_PAYMENT", "PAID", 35_000, 35_000], [sCa, "ORDER_CANCELLED", "CANCELLED", 35_000, 35_000], [sSh, "AMOUNT_SHORT", "PENDING", 10_000, 35_000]], "รายการ");
    keysEq(it[0], ["slipId", "orderId", "orderCode", "reason", "approvedSatang", "totalSatang", "at", "phoneMasked", "orderStatus"], "แถว"); ok(!JSON.stringify(it).includes(FULL), "เบอร์เต็ม");
    const m2 = await call(svcFn("markPaidAs"), as, { unitId: uA, orderId: pf.orderId }); ok(m2.ok === true, fmt(m2)); ok(!(await get()).some((i) => i.slipId === sPf), "ร้านกดรับเงินแล้ว ⇒ PAY_FAILED หายจากรายการ");
  });
  await st("Q-5", "เกิน 200 แถว: คืน 200 + total 201 + hasMore ทั้งคิว (เก่าสุดอยู่) และเงินไม่ลง (ใหม่สุดอยู่) · 200 พอดี ⇒ hasMore false", async () => {
    needSetup(); needBuilt(); const t0 = Date.now() - 9_000_000;
    for (const [status, fn] of [["NEEDS_REVIEW", "listTicketSlipQueue"], ["APPROVED", "listTicketSlipUnapplied"]] as const) {
      const id = await mkSlip({ orderId: rid("gone"), unitId: uN6, status, at: new Date(t0) }); await pool.query(`INSERT INTO "PaymentSlip" SELECT (jsonb_populate_record(p, jsonb_build_object('id', p.id || '-' || g, 'imageHash', p.id || g, 'transRef', p.id || g, 'createdAt', to_char(p."createdAt" + make_interval(secs => g), 'YYYY-MM-DD"T"HH24:MI:SS.MS'), 'checks', p.checks || jsonb_build_object('idempotencyKey', p.id || g)))).* FROM "PaymentSlip" p, generate_series(1, 200) g WHERE p.id = $1`, [id]);
      const edge = status === "APPROVED" ? `${id}-200` : id; const a = await rd(fn, "oa", { unitId: uN6 }); await pool.query(`DELETE FROM "PaymentSlip" WHERE id = $1`, [`${id}-100`]); const b = await rd(fn, "oa", { unitId: uN6 });
      eq([asArr(a.items).length, a.total, a.hasMore, asArr(a.items)[0]?.slipId, asArr(b.items).length, b.total, b.hasMore], [200, 201, true, edge, 200, 200, false], fn);
    }
    await pool.query(`DELETE FROM "PaymentSlip" WHERE "unitId" = $1`, [uN6]);
  });
  await st("Q-6", "เงินไม่ลง (ขอบ): ไม่พบออเดอร์ ⇒ ยังแสดง · ออเดอร์ยกเลิกแล้วแต่คิวยังไม่ทำ (ไม่มี event) ⇒ NOT_APPLIED · มีทั้ง PAY_FAILED และเหตุหลัก ⇒ ใช้เหตุหลัก", async () => {
    needSetup(); const c = await bought("Q6c"), b = await bought("Q6b"); needBuilt(); for (const o of [c, b]) { const x = await call(svcFn("cancelOrderAs"), { tenantId: tA, actorUserId: U.oa }, { unitId: uA, orderId: o.orderId }); ok(x.ok === true, fmt(x)); } const t0 = Date.now() + 120_000;
    const s1 = await mkSlip({ orderId: rid("gone"), status: "APPROVED", at: new Date(t0 + 3000) }), s2 = await mkSlip({ orderId: c.orderId, status: "APPROVED", at: new Date(t0 + 2000) }), s3 = await mkSlip({ orderId: b.orderId, status: "APPROVED", at: new Date(t0 + 1000) });
    for (const [sfx, reason] of [["#PAY_FAILED", "PAY_FAILED"], ["", "ORDER_CANCELLED"]]) await insertRow("OutboxEvent", { id: rid("ev"), tenantId: tA, unitId: uA, type: "ticket.order.paidAfterCancel", idempotencyKey: `ticket.order.paidAfterCancel#${s3}${sfx}`, payload: { orderId: b.orderId, unitId: uA, slipId: s3, reason, amountSatang: 35_000 }, status: "DONE" });
    const it = asArr((await rd("listTicketSlipUnapplied", "oa", { unitId: uA })).items).filter((i) => [s1, s2, s3].includes(String(i.slipId))); eq(it.map((i) => [i.slipId, i.reason, i.orderStatus, i.orderCode, i.totalSatang]), [[s1, "NOT_APPLIED", null, null, null], [s2, "NOT_APPLIED", "CANCELLED", c.code, 35_000], [s3, "ORDER_CANCELLED", "CANCELLED", b.code, 35_000]], "ผล");
  });
  groupLine("Q");

  // ═══════════════ E หนี้ b1 ═══════════════
  console.log("\n── E: หนี้ b1 ──");
  await st("E-1", "ราคาขั้นต่ำของการ์ดงานไม่นับประเภทราคา 0 (0 + 35,000 ⇒ 35,000) · มีแต่ราคา 0 ⇒ 0 (MU-10)", async () => {
    needSetup(); const ev = await mkEvent("E1"), free = await mkEvent("E1 ฟรี", { price: 0 }); await svcFn("addTicketType")(C(), ev.id, { name: "เด็กเล็ก", priceSatang: 0, quota: 5 }); const r = await shop(new Jar(), newIp()); const at = (n: string) => asArr(r.events).find((e) => e.name === n)?.minPriceSatang; needBuilt(); eq([at(ev.name), at(free.name)], [35_000, 0], "ขั้นต่ำ");
  });
  await st("E-2", "loadTicketNames: จาก tk_hold (หน้ายืนยัน) และจาก code (หน้าออเดอร์) ⇒ {eventNameEn, types[{typeName, nameEn}]} · ไม่มีคุกกี้/code ของคนอื่น ⇒ HOLD_EXPIRED/NOT_FOUND · ไม่มี id · ชุดคีย์เดิมของ checkout/order ไม่เปลี่ยน", async () => {
    needSetup(); const ev = await mkEvent("E2"); await pool.query(`UPDATE "TicketEvent" SET "nameEn" = 'Sunset Show' WHERE id = $1`, [ev.id]); await pool.query(`UPDATE "TicketType" SET "nameEn" = 'Adult' WHERE id = $1`, [ev.types[0]]); const jar = new Jar(), ip = newIp(); await hold(ev, jar, ip, 1); needBuilt();
    const want = { ok: true, eventNameEn: "Sunset Show", types: [{ typeName: `${ev.name} ปกติ`, nameEn: "Adult" }] }; const a = await tb("loadTicketNames", inp(uA, jar, ip)); const c = await confirm(uA, jar, ip); const b = await tb("loadTicketNames", inp(uA, jar, ip, { code: c.r.code }));
    const x = await tb("loadTicketNames", inp(uA, new Jar(), ip)), y = await tb("loadTicketNames", inp(uA, new Jar(), ip, { code: c.r.code })); eq([body(a), body(b), body(x), body(y)], [want, want, { ok: false, code: "HOLD_EXPIRED" }, { ok: false, code: "NOT_FOUND" }], "ผล");
    const names = (g: Rec) => call(FAC.mod?.publicNamesOf as AnyFn, g, { eventId: ev.id }); eq([(await names(C())).ok, await names(C(uB)), await names(C(uN1))], [true, { ok: false, code: "NOT_FOUND" }, { ok: false, code: "NOT_FOUND" }], "eventId ของร้าน/หน่วยอื่น");
  });
  await st("E-3", "ชื่อประเภทที่ปิดขาย: ไม่ได้ซื้อ ⇒ ไม่คืน (ทั้ง tk_hold และออเดอร์) · ซื้อ/ถือไว้แล้วถูกปิดภายหลัง ⇒ ยังคืน (r1 m1)", async () => {
    needSetup(); const ev = await mkEvent("E3"); const other = String((asRec(await svcFn("addTicketType")(C(), ev.id, { name: "สปอนเซอร์ลับ", priceSatang: 100, quota: 5 })) ?? {}).id); await pool.query(`UPDATE "TicketType" SET "nameEn" = CASE WHEN id = $1 THEN 'Adult' ELSE 'Secret sponsor' END WHERE "eventId" = $2`, [ev.types[0], ev.id]); const jar = new Jar(), ip = newIp(); await hold(ev, jar, ip, 1); needBuilt();
    const get = async (x: Rec = {}) => asArr((await tb("loadTicketNames", inp(uA, jar, ip, x))).types).map((t) => t.nameEn); const open = await get(); await pool.query(`UPDATE "TicketType" SET active = false WHERE id = $1`, [other]); const h1 = await get(); await pool.query(`UPDATE "TicketType" SET active = false WHERE id = $1`, [ev.types[0]]); const h2 = await get(); await pool.query(`UPDATE "TicketType" SET active = true WHERE id = $1`, [ev.types[0]]);
    const c = await confirm(uA, jar, ip); ok(c.r.ok === true, fmt(c.r)); const o1 = await get({ code: c.r.code }); await pool.query(`UPDATE "TicketType" SET active = false WHERE id = $1`, [ev.types[0]]); const o2 = await get({ code: c.r.code }); eq([open, h1, h2, o1, o2], [["Adult", "Secret sponsor"], ["Adult"], ["Adult"], ["Adult"], ["Adult"]], "ผล [เปิดหมด · ถือ+ปิดที่ไม่ซื้อ · ถือ+ปิดทั้งคู่ · ออเดอร์ · ออเดอร์+ปิดทั้งคู่]");
  });
  groupLine("E");

  console.log("\n── I: ข้อคงที่ตัวนับ ──");
  await st("I-1", "I-1/I-1c ตรงทุกอีเวนต์ของชุด", async () => {
    needSetup(); const bad: string[] = [];
    for (const e of touchedEvents) { const b = await balance(e); if (b.length && !(b.length === 1 && b[0].startsWith("ไม่มีแถว"))) bad.push(`${e.slice(-6)}: ${b.join(" ")}`); }
    eq(bad, [], "ทุกอีเวนต์");
  });

  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : cks.some((c) => c.res === "NOTBUILT") ? 2 : 0;
} catch (e) { record("FATAL", "ชุดตรวจล้มกลางทาง", "FAIL", errMsg(e)); exitCode = 1; }
finally {
  process.env.SESSION_SECRET = savedSecret;
  try { await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE 'ticket:%' AND "createdAt" >= $1`, [runStart]); } catch (e) { console.log(`  ⚠️ ลบถัง: ${errMsg(e)}`); }
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const left = (await q<{ n: number }>(`SELECT count(*)::int n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]))[0].n; if (left) console.log(`  ⚠️ ร้านค้าง ${left}`); } catch { /* */ }
  try { for (const m of appMods) { const p = asRec(m.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
console.log(`\n===== QC TRIPS K1.3 c2 · ทางส่งสลิปของลูกค้า + ตัวอ่านสำหรับจอ =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} (${by("FAIL").join(" ") || "-"}) · ข้าม ${by("SKIP").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP") })}`);
process.exit(exitCode);
