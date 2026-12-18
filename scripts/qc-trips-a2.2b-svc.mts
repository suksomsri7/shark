// QC — TRIPS A2.2 รอบ b · ส่วนเสริมบริการแบบอ่านอย่างเดียว (มติผู้คุมรอบ 4 · Q10: D1 D2 D3 D4 D5 D7 D12) — ข้อสอบรอบ 0 (เขียนก่อนสร้าง)
// oracle ของผู้เขียนข้อสอบ — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม/ผู้เขียนข้อสอบตามมติ)
// ใบ: ledger/trips-briefs/A2.2.md (มติรอบ 1–4 · รอบ 4 ชี้ขาดขอบเขต) · สเปกภาพ ledger/design-trips/04e-agent-bookings.md §2 §5
// ระดับเต็ม: ช่องใหม่ต้องผ่านตัวห่อ portal* เดิม · ไม่เพิ่มเส้นเขียน · ไม่เปลี่ยนกติกาการมองเห็น FULL/LIMITED/ฝ่ายบัญชี · ไม่มีช่องรั่วข้ามเอเจนซี่/ร้าน
//
// ═══════════════ สัญญาชื่อ (SN-B) — ช่องใหม่ (เพิ่มอย่างเดียว · ช่องเดิมของ a2.2a ทุกตัวคงค่าเดิม) ═══════════════
// SN-B1 (D1) `tz: string` (IANA ของหน่วยที่บัญชีรับ = เขตเวลาร้าน) ที่ระดับบนของผล portalBookings · portalBooking · portalAlerts
//        ค่าเริ่มช่วงวันของ portalBookings = วันนี้ "ตามเขตเวลาร้าน" −7 .. +60 (เลิกฝัง Asia/Bangkok)
// SN-B2 (D2) แถวรายการ (BookingRow): `bookedAt: string | null` = TripBooking.createdAt (ISO UTC) · แถวถือที่ (code null) = null
// SN-B3 (D3) portalBooking `lines[]{ paxType, qty, label:{th,en} }` · portalVoucher `voucher.guests[]{ paxType, qty, label:{th,en} }` — label = TripPaxType.label ของสินค้า
// SN-B4 (D4) `product.titles: {th, en}` ในแถวรายการ · portalBooking · ฟีด (ช่องรายการ `titles` ข้างช่อง `title`) — `product.title` / `title` เดิม (ไทย) คงอยู่ทุกไบต์ (OC-B1)
// SN-B5 (D5) portalBooking `fields: Record<PaxFieldKey, "OPTIONAL" | "REQUIRED">` ตามสเปกช่องของสินค้า (REQUIRED_CROSS_BORDER คิดตามสินค้าแล้ว) — ไม่มีช่อง OFF · ไม่มี `allergies` (ช่องสุขภาพ)
//        ฝ่ายบัญชี (passengers = null) ⇒ `fields` = null (OC-B2) · AgentPax มุมมอง FULL เพิ่ม `birthPlace` `lastDiveAt` (YYYY-MM-DD | null) · LIMITED ไม่มีสองช่องนี้
// SN-B6 (D7) portalBooking `departureCancelled: boolean` = มีแถว TripDepartureCancelOutcome ของการจองนี้บน "รอบปัจจุบัน" (ย้ายรอบแล้ว = false)
// SN-B7 (D12) แถวรายการ `payMethod: "CREDIT" | "WALLET" | "PAY_NOW" | null` (แถวถือที่ = null) — ไม่ใช่เงิน
// OC-B1 D4 เพิ่มช่อง `titles` แทนการเปลี่ยนชนิดของ `title` (ผู้คุมสั่ง "ผลเดิมของ a2.2a ไม่เปลี่ยน") · OC-B2 ฝ่ายบัญชีไม่ได้สเปกช่อง (ไม่มีฟอร์ม) · OC-B3 ช่อง allowlist ของ a2.2a (B-1 ROW_KEYS · DETAIL_KEYS · PAX_FULL · VOUCHER_KEYS · ALERT_KEYS) ต้อง ORACLE-EDIT ให้รับคีย์ใหม่ — ชุดนี้ตรวจค่าเดิมแทน
//
// กลุ่ม: PC ตัวควบคุม · T เขตเวลา (D1) · K แถวรายการ (D2 D12) · L ป้าย/ชื่อ th-en (D3 D4) · F สเปกช่อง + ช่อง FULL (D5) · D รอบถูกยกเลิก (D7) · X ไม่รั่วข้ามเอเจนซี่/ร้าน · O ค่าเดิมของ a2.2a ไม่เปลี่ยน
// ผล: ✅ · 🚧 ยังไม่สร้าง (นับไม่ผ่าน) · ❌ พัง · SKIP 0
// 🔴 ร้านชั่วคราว slug `trips-a22bs-*` · ตัวตน `a22bsqc*` · ลบใน finally + กวาดค้างตอนเริ่ม
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a2.2b-svc.mts
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { PRODUCT_RACHA } from "./trips-fixture.mjs";

const LABEL = "qc-trips-a2.2b-svc";
void join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI`); process.exit(4); }
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) process.env.SESSION_SECRET = `qc-a22bs-session-${"s".repeat(40)}`;
if (!process.env.INTEGRATIONS_CREDENTIALS_KEY || process.env.INTEGRATIONS_CREDENTIALS_KEY.trim().length < 32) process.env.INTEGRATIONS_CREDENTIALS_KEY = `qc-a22bs-${"k".repeat(40)}`;
process.env.RESEND_API_KEY = "";
pg.defaults.parseInputDatesAsUTC = true;
const RUN_START = new Date();

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
type Res = "PASS" | "FAIL" | "NOTBUILT";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 320); } catch { return String(v); } };
function ok(c: unknown, why: string): asserts c { if (!c) throw new AssertFail(why); }
const eq = (a: unknown, e: unknown, what: string): void => { if (!isDeepStrictEqual(a, e)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(e)}`); };
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  let res: Res = "PASS", why = "";
  try { await fn(); } catch (e) { res = e instanceof NotBuilt ? "NOTBUILT" : "FAIL"; why = e instanceof AssertFail || e instanceof NotBuilt ? e.message : `throw: ${errMsg(e)}`; }
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "🚧"} [${id}] ${name}${why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
const section = (g: string, t: string) => console.log(`\n── ${g}: ${t} ──`);
const R = (v: unknown): Rec => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const A = (v: unknown): Rec[] => (Array.isArray(v) ? v.map(R) : []);
const hex = (n = 6) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const SLUG = "trips-a22bs-", MARK = "a22bsqc", EMAIL_PREFIX = "trips-a22bs-";
const rid = (p: string) => `${MARK}${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const HOUR = 3_600_000, DAY = 86_400_000;
const num = (v: unknown): number => (typeof v === "bigint" ? Number(v) : typeof v === "number" ? v : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : NaN);
const ADULT = PRODUCT_RACHA.adultSatang, PARK = PRODUCT_RACHA.parkAdultSatang;
const remitOf = (n: number) => n * (ADULT + PARK) - Math.round(0.15 * n * ADULT) + Math.round(0.03 * Math.round(0.15 * n * ADULT));
const ymdIn = (tz: string, ms = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
const addDays = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const localAt = (ymd: string, tz: string, hh = 8): Date => { // เวลา hh:00 ท้องถิ่นของ tz วันที่ ymd → Date
  const guess = Date.parse(`${ymd}T${String(hh).padStart(2, "0")}:00:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(guess));
  const g = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asLocal = Date.UTC(g("year"), g("month") - 1, g("day"), g("hour"), g("minute"));
  return new Date(guess - (asLocal - guess));
};

// ═══════════════ ฐาน ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 12 });
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await pool.query<T>(sql, p)).rows;
type Col = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, Col[]>();
async function ins(table: string, vals: Rec): Promise<string> {
  let cs = colCache.get(table);
  if (!cs) { cs = await q<Col>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [table]); colCache.set(table, cs); }
  const v: Rec = { ...vals }; const names = new Set(cs.map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of cs) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    v[c.column_name] = t === "text" ? `qc${hex(4)}` : ["integer", "bigint", "numeric", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`,
    keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  try { await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE 'agency:%' AND key LIKE ANY($1::text[])`, [tids.map((t) => `%${t}%`)]); } catch { /* */ }
  try {
    const c = await pool.connect();
    try { await c.query("BEGIN"); await c.query(`SET LOCAL shark.ledger_purge = 'on'`); await c.query(`DELETE FROM "AgentLedgerEntry" WHERE "tenantId" = ANY($1::text[]) OR "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); await c.query("COMMIT"); }
    catch (e) { await c.query("ROLLBACK").catch(() => undefined); console.log(`  ⚠️ ลบสมุดทดสอบ: ${errMsg(e)}`); } finally { c.release(); }
  } catch { /* */ }
  try { await pool.query(`DELETE FROM "AgentBalance" WHERE "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); } catch { /* */ }
  let pending = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Membership", "Session"]) await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]).catch(() => undefined); await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]).catch(() => undefined); }
  try {
    const au = (await q<{ id: string }>(`SELECT u.id FROM "AgentUser" u LEFT JOIN "AgentIdentity" i ON i.id = u."identityId" WHERE u."displayName" LIKE $1 OR i."displayName" LIKE $1`, [`${MARK}%`])).map((r) => r.id);
    if (au.length) for (const t of ["AgentLogin", "AgentSession"]) await pool.query(`DELETE FROM "${t}" WHERE "agentUserId" = ANY($1::text[])`, [au]);
    await pool.query(`DELETE FROM "AgentLogin" WHERE subject LIKE $1`, [`${EMAIL_PREFIX}%`]);
    await pool.query(`DELETE FROM "AgentLoginCode" WHERE "createdAt" >= $1`, [RUN_START]);
    if (au.length) await pool.query(`DELETE FROM "AgentUser" WHERE id = ANY($1::text[])`, [au]);
    await pool.query(`DELETE FROM "AgentIdentity" WHERE "displayName" LIKE $1`, [`${MARK}%`]);
  } catch (e) { console.log(`  ⚠️ ลบตัวตนเอเจนซี่: ${errMsg(e)}`); }
}
const tenantIds: string[] = [];

let exitCode = 1;
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const imp = async (s: string): Promise<Rec> => { try { return R(await import(s)); } catch (e) { console.log(`  ⚠️ import ${s}: ${errMsg(e)}`); return {}; } };
  const AU = await imp("@/lib/platform/agent-auth"), AG = await imp("@/lib/modules/agency"), AS = await imp("@/lib/modules/agency/agent-side"), S = await imp("@/lib/core/settings"), PX = await imp("@/lib/modules/trips/passengers");
  const fn = (m: Rec, n: string): AnyFn => { const f = m[n]; if (typeof f !== "function") throw new AssertFail(`ไม่มี ${n}`); return f as AnyFn; };
  const call = async (f: AnyFn, ...a: unknown[]): Promise<Rec> => { try { return R(await f(...a)); } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };

  // ═══════════════ ฟิกซ์เจอร์: ร้าน A (Asia/Bangkok) · ร้าน C (เขตเวลาที่ "วันนี้" ต่างจากกรุงเทพตอนรัน) · ร้าน B (อีกร้าน) ═══════════════
  const BKK_TZ = "Asia/Bangkok";
  const FAR_TZ = ymdIn("Pacific/Pago_Pago") !== ymdIn(BKK_TZ) ? "Pacific/Pago_Pago" : "Pacific/Kiritimati";
  const tA = rid("ta"), tB = rid("tb"), tC = rid("tc"), uA = rid("ua"), uB = rid("ub"), uC = rid("uc");
  const SA = `${SLUG}${STAMP}-a`, SB = `${SLUG}${STAMP}-b`, SC = `${SLUG}${STAMP}-c`;
  const UNIT: Record<string, string> = { [tA]: uA, [tB]: uB, [tC]: uC };
  const TZ: Record<string, string> = { [tA]: BKK_TZ, [tB]: BKK_TZ, [tC]: FAR_TZ };
  const owner: Record<string, string> = {};
  type Prod = { id: string; opt: string; t: string; u: string; pt: Record<string, string> };
  const PRD: Record<string, Prod> = {};
  type Ag = { acc: string; idn: string; t: string; u: Record<string, { userId: string; memberId: string; email: string; token: string }> };
  const AGY: Record<string, Ag> = {};
  const B: Record<string, string> = {}, BC: Record<string, string> = {}, D: Record<string, string> = {};
  const PAXF = { fullName: "REQUIRED", nationality: "REQUIRED", dob: "REQUIRED", sex: "OFF", docType: "OFF", docNumber: "OFF", docExpiry: "OFF", phone: "OPTIONAL", birthPlace: "OPTIONAL", certLevel: "OFF", diveCount: "OFF", lastDiveAt: "OPTIONAL", finSize: "OFF", allergies: "REQUIRED", pickupHotel: "OPTIONAL" };
  const WANT_FIELDS = { fullName: "REQUIRED", nationality: "REQUIRED", dob: "REQUIRED", phone: "OPTIONAL", birthPlace: "OPTIONAL", lastDiveAt: "OPTIONAL", pickupHotel: "OPTIONAL" };
  let setupErr = "", seq = 0;
  const actorOf = (t: string) => ({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: owner[t] });
  const setV = async (t: string, ch: Rec[]) => { for (let i = 0; i < ch.length; i += 15) { const r = R(await fn(S, "setSettings")(actorOf(t), { tenantId: t }, ch.slice(i, i + 15), { ackLegalWarn: true })); ok(r.ok === true, `setSettings ${fmt(r)}`); } };
  const mails: { to: string; code: string }[] = [];
  const deps = { sendAgentMail: async (m: unknown) => { const r = R(m); mails.push({ to: String(r.to ?? ""), code: typeof r.code === "string" ? r.code : "" }); }, rateLimit: async () => ({ ok: true, count: 1 }) };
  const meta = () => ({ clientKey: `qc-${hex(6)}`, ip: `10.${randomBytes(1)[0]}.${randomBytes(1)[0]}.${randomBytes(1)[0]}`, userAgent: "qca22bs", deps });
  const staffCtx = (t: string): Rec => ({ tenantId: t, unitId: UNIT[t], channel: "COUNTER", actor: { kind: "STAFF", userId: owner[t] }, now: new Date(), locale: "th" });
  const LBL: Record<string, [string, string]> = { ADULT: ["ผู้ใหญ่ทดสอบ", "QC Adult"], CHILD: ["เด็กทดสอบ", "QC Child"], INFANT: ["ทารกทดสอบ", "QC Infant"] };
  const TITLE = (k: string) => ({ th: `ทริปทดสอบ ${k} ${STAMP}`, en: `QC trip ${k} ${STAMP}` });
  try {
    for (const [t, k, slug] of [[tA, "a", SA], [tB, "b", SB], [tC, "c", SC]] as const) {
      await ins("Tenant", { id: t, name: `ร้าน A22bs ${k} ${STAMP}`, slug, status: "ACTIVE" }); tenantIds.push(t);
      await ins("BusinessUnit", { id: UNIT[t], tenantId: t, type: "TRIPS", status: "ACTIVE", name: `หน่วย ${k}`, slug: `${SLUG}u${k}-${STAMP}`, settings: { timezone: TZ[t] } });
      const u = rid("usr"); await ins("User", { id: u, email: `${EMAIL_PREFIX}${k}-${STAMP}@qc.invalid`, name: `เจ้าของ ${k}` });
      await ins("Membership", { id: rid("mb"), userId: u, tenantId: t, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify({}), acceptedAt: new Date() }); owner[t] = u;
      const park = R(R(await fn(S, "resolveSetting")({ tenantId: t }, "trips.parkFee.table", { unitId: UNIT[t] })).value);
      await setV(t, [{ key: "trips.tax.vatRegistered", scope: "UNIT", scopeId: UNIT[t], value: { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 } },
        { key: "trips.parkFee.table", scope: "UNIT", scopeId: UNIT[t], value: { ...park, shopRates: [{ label: "เกาะราชา", adultSatang: PARK, childSatang: PRODUCT_RACHA.parkChildSatang, diverSatang: null, effectiveFrom: "2026-01-01" }] } },
        { key: "trips.pax.fields", scope: "UNIT", scopeId: UNIT[t], value: PAXF }, { key: "trips.pdpa.healthDataProducts", scope: "UNIT", scopeId: UNIT[t], value: true }]);
    }
    const mkProd = async (k: string, t: string) => {
      const u = UNIT[t], id = rid(`p${k}`), opt = rid(`o${k}`);
      await ins("TripProduct", { id, tenantId: t, unitId: u, slug: `${MARK}-${k}-${STAMP}`.toLowerCase(), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: TITLE(k), body: {}, currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z") });
      await ins("TripOption", { id: opt, tenantId: t, unitId: u, productId: id, name: { th: "ร่วมกลุ่ม", en: "Join-in" }, durationMin: 480, sortOrder: 1, active: true });
      const pt: Record<string, string> = {};
      for (const [i, code] of ["ADULT", "CHILD", "INFANT"].entries()) pt[code] = await ins("TripPaxType", { id: rid(`pt${code}`), tenantId: t, unitId: u, productId: id, code, label: { th: LBL[code][0], en: LBL[code][1] }, countsCapacity: code !== "INFANT", active: true, sortOrder: i });
      await ins("TripExtra", { id: rid("xp"), tenantId: t, unitId: u, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: PARK, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", name: { th: "ค่าอุทยาน", en: "Park fee" }, paxPrices: { ADULT: PARK, CHILD: PRODUCT_RACHA.parkChildSatang }, active: true, sortOrder: 0 });
      for (const [code, amt] of [["ADULT", ADULT], ["CHILD", PRODUCT_RACHA.childSatang], ["INFANT", 0]] as const) await ins("TripPrice", { id: rid("pr"), tenantId: t, unitId: u, productId: id, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amt, weekdayMask: null, priority: 0 });
      PRD[k] = { id, opt, t, u, pt };
    };
    await mkProd("A", tA); await mkProd("B", tB); await mkProd("C", tC);
    const tier: Record<string, string> = {};
    for (const t of [tA, tB, tC]) { const r = R(await fn(AG, "ensureAgentTiers")({ tenantId: t, actorUserId: owner[t] })); ok(r.ok === true, `tiers ${fmt(r)}`); tier[t] = String(A(r.tiers).find((x) => x.code === "B")?.id ?? ""); }
    const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
    const mkIdn = async (k: string) => { const idn = rid(`i${k}`); await ins("AgentIdentity", { id: idn, displayName: `${MARK} ${k} ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE" }); return idn; };
    const mkAcc = async (k: string, t: string, idn: string) => {
      const acc = rid(`acc${k}`);
      await ins("AgentAccount", { id: acc, tenantId: t, identityId: idn, kind: "AGENT", code: `Q${k}${hex(2)}`.toUpperCase().slice(0, 20), status: "ACTIVE", tierId: tier[t] || null, partyId: rid("party"), unitIds: [UNIT[t]], legalName: `${MARK} บจก. ${k}`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false, approvedAt: new Date() });
      await ins("AgentBalance", { agentAccountId: acc, tenantId: t });
      await setV(t, [{ key: "agency.money.paymentMethod", scope: "AGENT", scopeId: acc, value: "CREDIT" }, { key: "agency.money.creditLimit", scope: "AGENT", scopeId: acc, value: 2_000_000_000 }, { key: "agency.money.overLimitAction", scope: "AGENT", scopeId: acc, value: "BLOCK_NEW" }]);
      AGY[k] = { acc, idn, t, u: {} };
    };
    const idnK = await mkIdn("K"), idnY = await mkIdn("Y");
    await mkAcc("KA", tA, idnK); await mkAcc("KC", tC, idnK); await mkAcc("KB", tB, idnK); await mkAcc("KY", tA, idnY);
    const mkUser = async (k: string, tag: string, role: string, also: string[] = []) => {
      const a = AGY[k]; const userId = rid("agu"); const email = `${EMAIL_PREFIX}${k}-${tag}-${STAMP}@example.test`.toLowerCase();
      await ins("AgentUser", { id: userId, identityId: a.idn, displayName: `${MARK} ${k} ${tag}`, role, status: "ACTIVE" });
      await ins("AgentLogin", { id: rid("lg"), agentUserId: userId, kind: "EMAIL", providerId: "email", subject: email, verifiedAt: new Date() });
      for (const kk of [k, ...also]) { const memberId = rid("mem"); await ins("AgentAccountMember", { id: memberId, tenantId: AGY[kk].t, agentAccountId: AGY[kk].acc, agentUserId: userId, role, active: true, addedByAgentUserId: userId }); AGY[kk].u[tag] = { userId, memberId, email, token: "" }; }
      const r1 = R(await fn(AU, "requestAgentLoginCode")({ email }, meta())); ok(r1.ok === true, `ขอรหัส ${fmt(r1)}`);
      const code = [...mails].reverse().find((m) => m.to === email)?.code;
      const r2 = R(await fn(AU, "verifyAgentLoginCode")({ email, codeId: r1.codeId, code }, meta())); ok(r2.ok === true, `ยืนยัน ${fmt(r2)}`);
      for (const kk of [k, ...also]) AGY[kk].u[tag].token = String(r2.token);
    };
    await mkUser("KA", "own", "OWNER", ["KC", "KB"]); await mkUser("KA", "acct", "ACCOUNTING"); await mkUser("KY", "own", "OWNER");
    await fn(AG, "installAgencyPricingPort")();
    const mkDep = async (prod: string, date: string): Promise<string> => {
      const p = PRD[prod]; const startsAt = new Date(localAt(date, TZ[p.t], 8).getTime() + (seq++ % 50) * 60_000); const id = rid("d");
      await ins("TripDeparture", { id, tenantId: p.t, unitId: p.u, productId: p.id, optionId: p.opt, scheduleId: null, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 8 * HOUR), status: "OPEN", capacity: 100, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0 });
      return id;
    };
    const fxHold = async (dep: string, acc: string, qty: number): Promise<string> => {
      const d = (await q<Rec>(`SELECT * FROM "TripDeparture" WHERE id = $1`, [dep]))[0]; const id = rid("h");
      await ins("TripHold", { id, tenantId: d.tenantId, unitId: d.unitId, departureId: dep, bookingId: null, channel: "AGENT_PORTAL", agentAccountId: acc, allotmentId: null, qtyPublic: qty, qtyAllot: 0, unitIds: [], purpose: "AGENT_HOLD", capKeyHash: hex(32), requestHash: hex(32), idempotencyKey: `ag:${acc}:qc${hex(6)}`, status: "ACTIVE", expiresAt: new Date(Date.now() + 3 * HOUR) });
      await q(`UPDATE "TripDeparture" SET held = held + $2 WHERE id = $1`, [dep, qty]);
      return id;
    };
    const book = async (k: string, tag: string, dep: string, prod: string, qty: number, child = 0): Promise<string> => {
      const h = await fxHold(dep, AGY[k].acc, qty + child);
      const pax = [{ paxTypeId: PRD[prod].pt.ADULT, qty }, ...(child ? [{ paxTypeId: PRD[prod].pt.CHILD, qty: child }] : [])];
      // ยอดส่งร้านคำนวณจากใบเสนอของระบบ (ไม่ใช่สิ่งที่ข้อสอบนี้ตรวจ) — ผู้ใหญ่ล้วนใช้เลขคิดมือ
      let remit = remitOf(qty);
      if (child) { const qv = R(await fn(AU, "portalQuote")(AGY[k].u[tag].token, { shopSlug: k === "KA" ? SA : k === "KC" ? SC : k === "KB" ? SB : SA, departureId: dep, pax })); ok(qv.ok === true, `portalQuote ${fmt(qv)}`); remit = num(qv.expectedRemitSatang); }
      const r = R(await fn(AS, "confirmAgentBooking")({ agentUserId: AGY[k].u[tag].userId }, { holdId: h, pax, booker: { name: "Jonas Weber", phone: "+66812345678" }, agentRef: `PTD-${hex(2)}`, expectedRemitSatang: remit, idempotencyKey: `qcA22bs${hex(6)}` }, { now: new Date() }));
      ok(r.ok === true && typeof r.bookingId === "string", `ยืนยัน ${k}: ${fmt(r)}`); return String(r.bookingId);
    };
    const codeOf = async (id: string) => String((await q<Rec>(`SELECT code FROM "TripBooking" WHERE id = $1`, [id]))[0]?.code ?? "");
    const todayA = ymdIn(BKK_TZ), todayC = ymdIn(FAR_TZ);
    D.A1 = await mkDep("A", addDays(todayA, 20)); D.A2 = await mkDep("A", addDays(todayA, 21)); D.A3 = await mkDep("A", addDays(todayA, 22));
    D.B1 = await mkDep("B", addDays(todayA, 20)); D.C0 = await mkDep("C", addDays(todayC, 20));
    B.main = await book("KA", "own", D.A1, "A", 2, 1); B.dc = await book("KA", "own", D.A2, "A", 1); B.mv = await book("KA", "own", D.A3, "A", 1); B.y = await book("KY", "own", D.A1, "A", 1); B.b = await book("KB", "own", D.B1, "B", 1);
    // ร้าน C: การจองที่ย้ายไปวันขอบช่วงค่าเริ่มของเขตเวลาร้าน (in: วันนี้C−7 · วันนี้C+60 · out: วันนี้C−8 · วันนี้C+61)
    for (const [k, off] of [["cIn1", -7], ["cIn2", 60], ["cOut1", -8], ["cOut2", 61]] as const) {
      B[k] = await book("KC", "own", D.C0, "C", 1);
      const date = addDays(todayC, off); const dep = await mkDep("C", date);
      await q(`UPDATE "TripBooking" SET "departureId" = $2, "travelDate" = $3 WHERE id = $1`, [B[k], dep, date]);
      await q(`UPDATE "TripBookingItem" SET "departureId" = $2 WHERE "bookingId" = $1`, [B[k], dep]);
    }
    for (const k of Object.keys(B)) BC[k] = await codeOf(B[k]);
    // รอบถูกยกเลิก (dc: รอบปัจจุบัน PENDING) · ย้ายรอบ (mv: แถวผล MOVED บนรอบเดิม → ย้ายไป A1)
    await ins("TripDepartureCancelOutcome", { id: rid("oc"), tenantId: tA, unitId: uA, departureId: D.A2, bookingId: B.dc, choice: "PENDING", by: "SYSTEM_DEFAULT", consent: null, at: new Date(), createdAt: new Date() });
    await ins("TripDepartureCancelOutcome", { id: rid("oc"), tenantId: tA, unitId: uA, departureId: D.A3, bookingId: B.mv, choice: "MOVED", by: "STAFF", consent: { at: new Date().toISOString() }, at: new Date(), createdAt: new Date() });
    await q(`UPDATE "TripBooking" SET "departureId" = $2, "travelDate" = $3 WHERE id = $1`, [B.mv, D.A1, addDays(todayA, 20)]);
    await q(`UPDATE "TripBookingItem" SET "departureId" = $2 WHERE "bookingId" = $1`, [B.mv, D.A1]);
    // ผู้เดินทาง main: ช่องจากร้าน (ensurePassengerSlots) · [0] เอเจนซี่กรอกเอง (FULL) · [1] พนักงานกรอก (LIMITED)
    const r = R(await fn(PX, "ensurePassengerSlots")(staffCtx(tA), { bookingId: B.main })); ok(r.ok === true, `slots ${fmt(r)}`);
    const pax = (await q<{ id: string }>(`SELECT id FROM "TripPassenger" WHERE "bookingId" = $1 ORDER BY "createdAt", id`, [B.main])).map((x) => x.id);
    D.p0 = pax[0]; D.p1 = pax[1];
    const st1 = R(await fn(PX, "updateTripPassenger")(staffCtx(tA), { passengerId: D.p1, idempotencyKey: `qcA22bs${hex(6)}`, expectedRev: 0, fields: { fullName: "Staff Written", birthPlace: "Krabi", lastDiveAt: "2026-09-09" } })); ok(st1.ok === true, `STAFF ${fmt(st1)}`);
    await fxHold(D.A1, AGY.KA.acc, 1);
    await q(`UPDATE "TripBooking" SET "payMethod" = 'PAY_NOW', status = 'HOLD' WHERE id = $1`, [B.mv]);
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ฟิกซ์เจอร์: ${setupErr}`); }
  const needFx = () => ok(!setupErr && B.main, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`);
  const tok = (k: string, tag = "own") => { const u = AGY[k]?.u[tag]; ok(u?.token, `ไม่มี token ${k}:${tag}`); return u.token; };
  const SLUG_OF: Record<string, string> = { KA: SA, KY: SA, KC: SC, KB: SB };
  const OUT: { who: string; r: Rec }[] = [];
  const pin = async (f: string, k: string, input: Rec, tag = "own"): Promise<Rec> => { const r = await call(fn(AU, f), tok(k, tag), { shopSlug: SLUG_OF[k], ...input }); OUT.push({ who: k, r }); return r; };
  const walk = async (k: string, input: Rec, tag = "own"): Promise<{ items: Rec[]; first: Rec }> => {
    const items: Rec[] = []; let cursor: unknown = undefined; let first: Rec = {};
    for (let i = 0; i < 10; i++) { const r = await pin("portalBookings", k, { ...input, ...(cursor ? { cursor } : {}) }, tag); ok(r.ok === true, `portalBookings ${fmt(r)}`); if (!i) first = r; items.push(...A(r.items)); cursor = r.nextCursor; if (!cursor) break; }
    return { items, first };
  };
  const has = (o: Rec, k: string) => Object.prototype.hasOwnProperty.call(o, k);
  const need = (o: Rec, k: string, what: string) => { if (!has(o, k)) throw new NotBuilt(`${what} ยังไม่มีช่อง ${k}`); return o[k]; };
  const rangeA = () => { const t = ymdIn(BKK_TZ); return { from: addDays(t, 15), to: addDays(t, 30) }; };

  // ═══════════════ PC ═══════════════
  section("PC", "ตัวควบคุม (เขียวก่อนมีงาน)");
  await st("PC-1", "[db] ฟิกซ์เจอร์ครบ: ร้าน A/B (กรุงเทพ) · ร้าน C (เขตเวลาที่วันนี้ต่างจากกรุงเทพตอนรัน) · บัญชี KA/KC/KB ตัวตนเดียวกัน · KY · การจอง 9 + ขอบช่วงร้าน C 4 · ผู้เดินทาง FULL/LIMITED", () => {
    needFx(); ok(ymdIn(FAR_TZ) !== ymdIn(BKK_TZ), `${FAR_TZ} วันเดียวกับกรุงเทพ (ตัวควบคุมของ T-2 ใช้ไม่ได้)`);
    eq([Object.keys(B).length, !!D.p0, !!D.p1], [9, true, true], "จำนวน");
  });
  await st("PC-2", "[service] ตัวบวกของตัวห่อเดิม: portalBookings/portalBooking/portalAlerts ของ KA ok · พนักงานกรอก p1 ⇒ LIMITED · p0 แถวว่าง ⇒ FULL", async () => {
    needFx(); const b = await pin("portalBooking", "KA", { code: BC.main }); ok(b.ok === true, fmt(b));
    const ps = A(b.passengers); eq([ps.find((x) => x.passengerId === D.p0)?.view, ps.find((x) => x.passengerId === D.p1)?.view], ["FULL", "LIMITED"], "มุมมอง");
    ok((await pin("portalAlerts", "KA", {})).ok === true, "ฟีด"); ok((await pin("portalBookings", "KA", rangeA())).ok === true, "รายการ");
  });

  // ═══════════════ T. เขตเวลา (D1) ═══════════════
  section("T", "D1 เขตเวลาร้าน");
  await st("T-1", "[service] tz ระดับบนของผล = เขตเวลาของหน่วยร้าน: ร้าน C ⇒ เขตเวลาไกล (portalBookings · portalBooking · portalAlerts) · ร้าน A ⇒ Asia/Bangkok", async () => {
    needFx();
    const c = [await pin("portalBookings", "KC", {}), await pin("portalBooking", "KC", { code: BC.cIn1 }), await pin("portalAlerts", "KC", {})];
    const a = [await pin("portalBookings", "KA", rangeA()), await pin("portalBooking", "KA", { code: BC.main }), await pin("portalAlerts", "KA", {})];
    for (const r of [...c, ...a]) need(r, "tz", "ผล");
    eq([...c.map((r) => r.tz), ...a.map((r) => r.tz)], [FAR_TZ, FAR_TZ, FAR_TZ, BKK_TZ, BKK_TZ, BKK_TZ], "tz");
  });
  await st("T-2", "[service] ค่าเริ่มช่วงวันของ portalBookings (ไม่ส่ง from/to) คิดจากวันนี้ตามเขตเวลาร้าน C: มี วันนี้C−7 และ วันนี้C+60 · ไม่มี วันนี้C−8 และ วันนี้C+61 (ตัวควบคุม PC-1: วันนี้ร้าน C ≠ วันนี้กรุงเทพ)", async () => {
    needFx(); const { items, first } = await walk("KC", {}); need(first, "tz", "portalBookings");
    const codes = items.map((x) => String(x.code));
    eq([codes.includes(BC.cIn1), codes.includes(BC.cIn2), codes.includes(BC.cOut1), codes.includes(BC.cOut2)], [true, true, false, false], `ช่วงค่าเริ่ม (วันนี้C ${ymdIn(FAR_TZ)} · กรุงเทพ ${ymdIn(BKK_TZ)})`);
  });
  await st("PC-3", "[service] [ตัวควบคุมไม่ถดถอย] ค่าเริ่มช่วงวันของร้าน A (กรุงเทพ) ยังเหมือนเดิม: การจองวันนี้+20 อยู่ในรายการ (ไม่ถดถอย)", async () => {
    needFx(); const { items } = await walk("KA", {}); ok(items.some((x) => x.code === BC.main), "ไม่มีการจองวันนี้+20");
  });

  // ═══════════════ K. แถวรายการ (D2 D12) ═══════════════
  section("K", "D2 bookedAt · D12 payMethod ในแถวรายการ");
  await st("K-1", "[service] bookedAt ของแถวการจอง = TripBooking.createdAt (ISO) · แถวถือที่ (code null) ⇒ bookedAt null", async () => {
    needFx(); const { items } = await walk("KA", rangeA()); const row = items.find((x) => x.code === BC.main) ?? {}; need(row, "bookedAt", "แถวรายการ");
    const ca = (await q<{ c: Date }>(`SELECT "createdAt" AS c FROM "TripBooking" WHERE id = $1`, [B.main]))[0]?.c;
    const hold = items.find((x) => !x.code);
    ok(hold, "ไม่มีแถวถือที่ในรายการ (ฟิกซ์เจอร์)");
    // ORACLE-EDIT r1: เดิม `hold.bookedAt ?? "ไม่มีช่อง"` กลืน null ที่ถูก (OC-B2) — ตรวจว่ามีคีย์และค่าเป็น null
    eq([Date.parse(String(row.bookedAt)), ca?.getTime(), has(hold, "bookedAt") ? hold.bookedAt : "ไม่มีช่อง"], [ca?.getTime(), ca?.getTime(), null], "bookedAt");
  });
  await st("K-2", "[service] payMethod ของแถวการจอง = TripBooking.payMethod (main CREDIT · mv PAY_NOW) · แถวถือที่ ⇒ null · ค่าเป็นชื่อวิธี ไม่ใช่เงิน", async () => {
    needFx(); const { items } = await walk("KA", rangeA()); const m = items.find((x) => x.code === BC.main) ?? {}, v = items.find((x) => x.code === BC.mv) ?? {}, h = items.find((x) => !x.code);
    need(m, "payMethod", "แถวรายการ");
    ok(h, "ไม่มีแถวถือที่ในรายการ (ฟิกซ์เจอร์)");
    eq([m.payMethod, v.payMethod, has(h, "payMethod") ? h.payMethod : "ไม่มีช่อง"], ["CREDIT", "PAY_NOW", null], "payMethod"); // ORACLE-EDIT r1 (เหมือน K-1)
  });

  // ═══════════════ L. ป้าย/ชื่อ th-en (D3 D4) ═══════════════
  section("L", "D3 ป้ายประเภทผู้เดินทาง · D4 ชื่อทริปสองภาษา");
  await st("L-1", "[service] portalBooking lines[] มี label{th,en} = TripPaxType.label ของสินค้า (ผู้ใหญ่ 2 · เด็ก 1) · paxType/qty เดิมคงอยู่", async () => {
    needFx(); const b = await pin("portalBooking", "KA", { code: BC.main }); const ls = A(b.lines); ok(ls.length === 2, `lines ${fmt(ls)}`); need(ls[0], "label", "lines[]");
    const got = ls.map((l) => [l.paxType, num(l.qty), R(l.label).th, R(l.label).en]).sort((x, y) => String(x[0]).localeCompare(String(y[0])));
    eq(got, [["ADULT", 2, LBL.ADULT[0], LBL.ADULT[1]], ["CHILD", 1, LBL.CHILD[0], LBL.CHILD[1]]], "lines");
  });
  await st("L-2", "[service] portalVoucher guests[] มี label{th,en} ตรงประเภท · ไม่มีช่องเงิน", async () => {
    needFx(); const v = R((await pin("portalVoucher", "KA", { code: BC.main })).voucher); const gs = A(v.guests); ok(gs.length === 2, `guests ${fmt(gs)}`); need(gs[0], "label", "guests[]");
    eq(gs.map((g) => [g.paxType, R(g.label).th, R(g.label).en]).sort((x, y) => String(x[0]).localeCompare(String(y[0]))), [["ADULT", LBL.ADULT[0], LBL.ADULT[1]], ["CHILD", LBL.CHILD[0], LBL.CHILD[1]]], "guests");
  });
  await st("L-3", "[service] product.titles{th,en} ในแถวรายการและ portalBooking · ฟีด items[].titles — ตรงชื่อสินค้าสองภาษา · product.title / title เดิมยังเป็นไทย (OC-B1)", async () => {
    needFx(); const { items } = await walk("KA", rangeA()); const row = items.find((x) => x.code === BC.main) ?? {}; const b = await pin("portalBooking", "KA", { code: BC.main });
    need(R(row.product), "titles", "แถวรายการ product"); need(R(b.product), "titles", "portalBooking product");
    const T0 = TITLE("A");
    eq([R(row.product).titles, R(b.product).titles, R(row.product).title, R(b.product).title], [T0, T0, T0.th, T0.th], "ชื่อทริป");
    const al = A((await pin("portalAlerts", "KA", {})).items).find((x) => x.code === BC.dc); ok(al, "ฟีดไม่มี dc"); need(al, "titles", "ฟีด");
    eq([al.titles, al.title], [T0, T0.th], "ฟีด");
  });

  // ═══════════════ F. สเปกช่อง + ช่อง FULL (D5) ═══════════════
  section("F", "D5 fields · birthPlace/lastDiveAt เฉพาะ FULL");
  await st("F-1", "[service] portalBooking.fields = สเปกช่องของสินค้า ไม่มีช่อง OFF ไม่มีช่องสุขภาพ (allergies แม้ตั้ง REQUIRED) · ค่า ∈ {OPTIONAL, REQUIRED}", async () => {
    needFx(); const b = await pin("portalBooking", "KA", { code: BC.main }); const f = R(need(b, "fields", "portalBooking"));
    eq(f, WANT_FIELDS, "fields");
  });
  await st("F-2", "[service] ตัวบวก: ร้านเปลี่ยนสเปก (sex → OPTIONAL · phone → OFF) ⇒ fields ตามทันทีคำขอถัดไป (ไม่แคช) · คืนค่าเดิม", async () => {
    needFx(); need(await pin("portalBooking", "KA", { code: BC.main }), "fields", "portalBooking");
    try {
      await setV(tA, [{ key: "trips.pax.fields", scope: "UNIT", scopeId: uA, value: { ...PAXF, sex: "OPTIONAL", phone: "OFF" } }]);
      const f = R((await pin("portalBooking", "KA", { code: BC.main })).fields); eq([f.sex, has(f, "phone")], ["OPTIONAL", false], "fields หลังเปลี่ยน");
    } finally { await setV(tA, [{ key: "trips.pax.fields", scope: "UNIT", scopeId: uA, value: PAXF }]); }
  });
  await st("F-3", "[service] FULL: เอเจนซี่กรอก birthPlace + lastDiveAt ผ่านตัวห่อ ⇒ AgentPax FULL มี birthPlace 'Phuket' · lastDiveAt '2026-10-01' · LIMITED (พนักงานกรอก Krabi) ไม่มีสองช่องและไม่มีค่า Krabi/2026-09-09 ในผล", async () => {
    needFx();
    const p0 = await pin("portalBooking", "KA", { code: BC.main }); const row0 = A(p0.passengers).find((x) => x.passengerId === D.p0) ?? {};
    if (row0.birthPlace === undefined && !has(row0, "birthPlace")) throw new NotBuilt("AgentPax FULL ยังไม่มีช่อง birthPlace/lastDiveAt");
    if (row0.birthPlace !== "Phuket") { const s = await pin("portalPaxSave", "KA", { code: BC.main, passengerId: D.p0, expectedRev: num(row0.rev), idempotencyKey: `qcA22bs${hex(6)}`, fields: { fullName: "Agent Full", birthPlace: "Phuket", lastDiveAt: "2026-10-01" } }); ok(s.ok === true, `บันทึก ${fmt(s)}`); }
    const b = await pin("portalBooking", "KA", { code: BC.main }); const ps = A(b.passengers); const f0 = ps.find((x) => x.passengerId === D.p0) ?? {}, l1 = ps.find((x) => x.passengerId === D.p1) ?? {};
    eq([f0.view, f0.birthPlace, f0.lastDiveAt, l1.view, has(l1, "birthPlace"), has(l1, "lastDiveAt"), /Krabi|2026-09-09/.test(JSON.stringify(b))], ["FULL", "Phuket", "2026-10-01", "LIMITED", false, false, false], "ช่อง FULL");
  });
  await st("F-4", "[service] ฝ่ายบัญชี: passengers null · fields null (OC-B2) · ไม่มี Phuket/Krabi/วันดำน้ำในผลรายละเอียด/รายการ/วอเชอร์/ฟีด", async () => {
    needFx(); const b = await pin("portalBooking", "KA", { code: BC.main }, "acct"); need(await pin("portalBooking", "KA", { code: BC.main }), "fields", "portalBooking");
    const s = JSON.stringify([b, await walk("KA", rangeA(), "acct"), await pin("portalVoucher", "KA", { code: BC.main }, "acct"), await pin("portalAlerts", "KA", {}, "acct")]);
    eq([b.passengers ?? null, b.fields ?? null, /Phuket|Krabi|2026-10-01|2026-09-09/.test(s)], [null, null, false], "ฝ่ายบัญชี");
  });

  // ═══════════════ D. รอบถูกยกเลิก (D7) ═══════════════
  section("D", "D7 departureCancelled");
  await st("D-1", "[service] departureCancelled: dc (แถวผลบนรอบปัจจุบัน) = true · mv (แถวผล MOVED บนรอบเดิม · ย้ายแล้ว) = false · main = false", async () => {
    needFx(); const g = async (c: string) => need(await pin("portalBooking", "KA", { code: c }), "departureCancelled", "portalBooking");
    eq([await g(BC.dc), await g(BC.mv), await g(BC.main)], [true, false, false], "departureCancelled");
  });

  // ═══════════════ X. ไม่รั่วข้ามเอเจนซี่/ร้าน ═══════════════
  section("X", "ช่องใหม่ไม่รั่วข้ามเอเจนซี่/ร้าน");
  await st("X-1", "[service] KA ขอรหัสของ KY / ของร้าน B ผ่านร้าน A ⇒ NOT_FOUND เดิม (ไม่มี tz/fields/titles ของอีกฝ่าย) · รายการของ KA ไม่มีรหัส KY", async () => {
    needFx(); need(await pin("portalBooking", "KA", { code: BC.main }), "tz", "portalBooking");
    const y = await pin("portalBooking", "KA", { code: BC.y }); const gate = JSON.stringify(await call(fn(AU, "portalBooking"), "ag_garbage", { shopSlug: SA, code: BC.y }));
    eq([JSON.stringify(y) === gate, (await walk("KA", rangeA())).items.some((x) => x.code === BC.y)], [true, false], "ข้ามบัญชี");
  });
  // ORACLE-EDIT r1: รหัสการจองนับต่อร้าน (ซ้ำข้ามร้านได้ · ยืนยันในข้อนี้ด้วยฐาน) ⇒ ตรวจรั่วข้ามร้านด้วย "รหัสในผลต้องเป็นของบัญชีนั้นในร้านนั้น" + ชื่อสินค้า/tz แทนการหาสตริงรหัสของอีกร้าน
  await st("X-2", "[service] ผู้ใช้สมาชิกสามร้าน: ทุกรหัสในรายการ/ฟีดของร้าน A เป็นการจองของบัญชี KA ในร้าน A (ตามฐาน) และกลับกันสำหรับร้าน C · ไม่มี tz/ชื่อสินค้าของอีกร้าน", async () => {
    needFx(); need(await pin("portalBookings", "KC", {}), "tz", "portalBookings");
    const own = async (t: string, acc: string) => new Set((await q<{ code: string }>(`SELECT code FROM "TripBooking" WHERE "tenantId" = $1 AND "agentAccountId" = $2`, [t, acc])).map((x) => x.code));
    const aL = await walk("KA", rangeA()), cL = await walk("KC", {}); const aF = await pin("portalAlerts", "KA", {}), cF = await pin("portalAlerts", "KC", {});
    const codes = (xs: Rec[]) => xs.map((x) => x.code).filter((c): c is string => typeof c === "string");
    const aOwn = await own(tA, AGY.KA.acc), cOwn = await own(tC, AGY.KC.acc);
    const dup = [...cOwn].filter((c) => aOwn.has(c)).length; // ข้อมูล: รหัสซ้ำข้ามร้านจริงไหม
    const a = JSON.stringify([aL, aF]), c = JSON.stringify([cL, cF]);
    eq([codes([...aL.items, ...A(aF.items)]).filter((x) => !aOwn.has(x)), codes([...cL.items, ...A(cF.items)]).filter((x) => !cOwn.has(x)), a.includes(FAR_TZ), a.includes(TITLE("C").en), c.includes(TITLE("A").en), c.includes(BKK_TZ), a.includes(TITLE("B").en)],
      [[], [], false, false, false, false, false], `ข้ามร้าน (รหัสซ้ำข้ามร้าน A/C ในฟิกซ์เจอร์ ${dup})`);
  });
  await st("X-3", "[service] สแกนผลทุกครั้งในรัน: ไม่มี id ภายใน (tenant/บัญชี/การจอง/ผู้ใช้) · ไม่มีชื่อผู้จอง Jonas · ไม่มีค่าเงินในช่องใหม่ (bookedAt/payMethod/label/titles/fields/tz/departureCancelled)", () => {
    needFx(); if (!OUT.some(({ r }) => has(r, "tz"))) throw new NotBuilt("ยังไม่มีช่องใหม่ในผลให้สแกน");
    const ids = [tA, tB, tC, ...Object.values(AGY).map((a) => a.acc), ...Object.values(B), ...Object.values(AGY).flatMap((a) => Object.values(a.u).map((u) => u.userId))];
    const bad: string[] = [];
    for (const { r } of OUT) { const s = JSON.stringify(r); const hit = ids.filter((x) => s.includes(x)); if (hit.length) bad.push(`id ${hit[0]}`); if (/Jonas|Weber/.test(s)) bad.push("ชื่อผู้จอง"); }
    const NEWK = ["bookedAt", "payMethod", "label", "titles", "fields", "tz", "departureCancelled"];
    const scan = (v: unknown, inNew: boolean): void => { if (Array.isArray(v)) v.forEach((x) => scan(x, inNew)); else { const o = R(v); for (const [k, x] of Object.entries(o)) { const n = inNew || NEWK.includes(k); if (n && typeof x === "number") bad.push(`ตัวเลขในช่องใหม่ ${k}=${x}`); scan(x, n); } } };
    for (const { r } of OUT) scan(r, false);
    eq([...new Set(bad)].slice(0, 5), [], "รั่ว");
  });

  // ═══════════════ O. ค่าเดิมของ a2.2a ไม่เปลี่ยน ═══════════════
  section("O", "ช่องเดิมคงค่าเดิม (ตรวจค่า — allowlist คีย์ของ a2.2a ต้อง ORACLE-EDIT · OC-B3)");
  await st("O-1", "[service] ช่องเดิมของแถว/รายละเอียด/วอเชอร์/ฟีดคงค่า: code agentRef travelDate pax status namesMissing leadName · remitSatang = netToShopSatang · lines paxType/qty · voucher state VALID/qr · ฟีด kind/code · ร่วมกับช่องใหม่ (ไม่แทนที่)", async () => {
    needFx(); const b = await pin("portalBooking", "KA", { code: BC.main }); need(b, "tz", "portalBooking");
    const row = (await walk("KA", rangeA())).items.find((x) => x.code === BC.main) ?? {}; const dbb = (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [B.main]))[0] ?? {};
    const v = R((await pin("portalVoucher", "KA", { code: BC.main })).voucher); const al = A((await pin("portalAlerts", "KA", {})).items);
    eq([row.code, row.agentRef, row.travelDate, num(row.pax), row.status, typeof row.namesMissing, num(b.remitSatang), typeof R(row.product).title, v.state, typeof v.qr, al.some((x) => x.kind === "DEPARTURE_CANCELLED" && x.code === BC.dc)],
      [BC.main, dbb.agentRef, String(dbb.travelDate instanceof Date ? dbb.travelDate.toISOString().slice(0, 10) : dbb.travelDate).slice(0, 10), 3, "CONFIRMED", "boolean", num(dbb.netToShopSatang), "string", "VALID", "string", true], "ค่าเดิม");
  });
  await st("PC-4", "[code] [ตัวควบคุม] ไม่เพิ่มเส้นเขียน: agent-auth ไม่ส่งออกชื่อใหม่ที่ขึ้นต้น portal นอกชุดเดิมของ A2.1/A2.2 (portalClearLogo ฯลฯ ไม่มีในรอบนี้)", () => {
    const known = new Set(["portalHome", "portalCatalog", "portalAvailability", "portalQuote", "portalHold", "portalBook", "portalConfirm", "portalRelease", "portalCancelRequest", "portalLinkResults", "portalBookings", "portalBooking", "portalPaxPrepare", "portalPaxSave", "portalVoucher", "portalLogo", "portalSetLogo", "portalAlerts",
      // ORACLE-EDIT 18 ธ.ค. 2569 (A2.3a): ใบ A2.3 กำหนดตัวห่ออ่านใหม่ 7 ตัวของพอร์ทัลจอใหญ่ ⇒ ขยายชุดด้วย 7 ตัวนี้เท่านั้น · ตัวห่อ portal* อื่นนอกชุดยังแดง
      "portalDesk", "portalTable", "portalExport", "portalStatements", "portalStatement", "portalPay", "portalQuota"]);
    eq(Object.keys(AU).filter((k) => /^portal[A-Z]/.test(k) && typeof AU[k] === "function" && !known.has(k)), [], "ตัวห่อใหม่");
  });

  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  cks.push({ id: "FATAL", res: "FAIL", why: errMsg(e) }); console.log(`  ❌ FATAL ${errMsg(e)}`); exitCode = 1;
} finally {
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const dbm = R(await import("@/lib/core/db" as string)); const p = R(dbm.prisma); if (typeof p.$disconnect === "function") await (p.$disconnect as () => Promise<void>)(); } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groups: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groups[g] ?? "0/0").split("/").map(Number); groups[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS A2.2 รอบ b · ส่วนเสริมบริการ (D1 D2 D3 D4 D5 D7 D12) =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · พัง ${by("FAIL").length} · ข้าม 0`);
console.log(`ต่อกลุ่ม: ${Object.entries(groups).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: [...by("FAIL"), ...by("NOTBUILT")], broken: by("FAIL"), skipped: [], groups })}`);
process.exit(exitCode);
