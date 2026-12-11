// QC — TRIPS A2.1 รอบ b (ชุดสั้นของผู้สร้าง ≤ 25 ข้อ) · จอมือถือพอร์ทัลเอเจนซี่: สรุป · ที่ว่าง+3 ตัวเลข · จองแทนลูกค้า · ผลลิงก์ · แถบล่าง
// ใบ: ledger/trips-briefs/A2.1b-current.md (§2 กติกา · §5 เกณฑ์รับ) + A2.1.md §2 §4 §5 §6 · ภาพ ledger/design-trips/04-agent-mobile.*
// ป้าย: [code] อ่านซอร์ส/ข้อความ · [http] ยิงเซิร์ฟเวอร์ QC (--base http://127.0.0.1:<port> · ไม่มี ⇒ SKIP ไม่นับ)
// 🔴 ฐาน QC เท่านั้น (loadTripsQcEnv) · ร้าน slug `trips-a21b-*` · ตัวตน/ผู้ใช้ `a21bqc*` · ลบใน finally (และกวาดค้างตอนเริ่ม) · ไม่มีอีเมลจริง
// ส่งออก buildPortalFixture/dropPortalFixture ให้เครื่องมือถ่ายภาพของผู้สร้างใช้ฟิกซ์เจอร์เดียวกัน (ไฟล์นี้รัน main เฉพาะเมื่อถูกเรียกตรง)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a2.1b.mts [--base http://127.0.0.1:3244] [--app-url <url>]
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { randomBytes } from "node:crypto";
import { request as httpRequest } from "node:http";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-a2.1b";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => Promise<unknown>;
const R = (v: unknown): Rec => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const A = (v: unknown): Rec[] => (Array.isArray(v) ? v.map(R) : []);
const hex = (n = 6) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const SLUG = "trips-a21b-";
const MARK = "a21bqc";
const EMAIL_PREFIX = "trips-a21b-";
const rid = (p: string) => `a21bqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const HOUR = 3_600_000, DAY = 86_400_000;
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 300); } catch { return String(v); } };
const num = (v: unknown): number => (typeof v === "bigint" ? Number(v) : typeof v === "number" ? v : typeof v === "string" && /^-?\d+$/.test(v) ? Number(v) : NaN);
export const ymdBkk = (ms: number) => new Date(ms + 7 * HOUR).toISOString().slice(0, 10);
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);

// ═══════════════ ฐาน ═══════════════
let pool: pg.Pool;
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await pool.query<T>(sql, p)).rows;
type Col = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, Col[]>();
async function ins(table: string, vals: Rec): Promise<string> {
  let cs = colCache.get(table);
  if (!cs) { cs = await q<Col>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [table]); colCache.set(table, cs); }
  const v: Rec = { ...vals };
  const names = new Set(cs.map((c) => c.column_name));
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
    // ตัวตนของฟิกซ์เจอร์ = ตัวตนของผู้ใช้ที่ล็อกอินด้วยอีเมล trips-a21b-* (ชื่อแสดงเป็นชื่อจริงเพื่อภาพจริง) หรือชื่อขึ้นต้น a21bqc
    const idns = (await q<{ id: string }>(`SELECT DISTINCT u."identityId" AS id FROM "AgentUser" u JOIN "AgentLogin" l ON l."agentUserId" = u.id WHERE l.subject LIKE $1
      UNION SELECT id FROM "AgentIdentity" WHERE "displayName" LIKE $2`, [`${EMAIL_PREFIX}%`, `${MARK}%`])).map((r) => r.id);
    const au = (await q<{ id: string }>(`SELECT id FROM "AgentUser" WHERE "identityId" = ANY($1::text[])`, [idns])).map((r) => r.id);
    if (au.length) for (const t of ["AgentLogin", "AgentSession"]) await pool.query(`DELETE FROM "${t}" WHERE "agentUserId" = ANY($1::text[])`, [au]);
    await pool.query(`DELETE FROM "AgentLogin" WHERE subject LIKE $1`, [`${EMAIL_PREFIX}%`]);
    if (au.length) await pool.query(`DELETE FROM "AgentUser" WHERE id = ANY($1::text[])`, [au]);
    await pool.query(`DELETE FROM "AgentIdentity" WHERE id = ANY($1::text[])`, [idns]);
  } catch (e) { console.log(`  ⚠️ ลบตัวตนเอเจนซี่: ${errMsg(e)}`); }
}

// ═══════════════ ฟิกซ์เจอร์ (ร้าน A + B · ราชา/พีพี/ต้องขอก่อน/ราคาเน็ต · เอเจนซี่ PTD ระดับ B 15% · CREDIT 30,000,000 ใช้ 8,630,000) ═══════════════
export type PortalFixture = {
  SA: string; SB: string; tA: string; tB: string; uA: string;
  prod: Record<string, { id: string; pt: Record<string, string>; title: string }>;
  dep: Record<string, string>; dates: Record<string, string>;
  tok: Record<string, string>; acc: Record<string, string>;
  cookieName: string; appOrigin: string; appHost: string;
  holdId: string; bookings: string[];
};
/** ค่าตั้งเอเจนซี่ของบัญชีร้าน A (วงเงิน/วิธีจ่าย) — ให้ข้อสอบเบราว์เซอร์และเครื่องมือถ่ายภาพสลับสถานะได้ (ผ่าน setSettings ของเจ้าของร้าน) */
let setAgentA: ((key: string, value: unknown) => Promise<void>) | null = null;
export async function setAgencyA(key: "agency.money.creditLimit" | "agency.money.paymentMethod", value: unknown): Promise<void> {
  if (!setAgentA) throw new Error("ยังไม่มีฟิกซ์เจอร์");
  await setAgentA(key, value);
}
let FX_TENANTS: string[] = [];
export async function buildPortalFixture(): Promise<PortalFixture> {
  loadTripsQcEnv(LABEL);
  if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) process.env.SESSION_SECRET = `qc-a21b-session-${"s".repeat(40)}`;
  if (!process.env.INTEGRATIONS_CREDENTIALS_KEY || process.env.INTEGRATIONS_CREDENTIALS_KEY.trim().length < 32) process.env.INTEGRATIONS_CREDENTIALS_KEY = `qc-a21b-${"k".repeat(40)}`;
  process.env.RESEND_API_KEY = "";
  pg.defaults.parseInputDatesAsUTC = true;
  pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
  const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
  if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
  await cleanupUsers();
  const ENVM = R(await import("@/lib/env" as string));
  const appUrl = new URL(String(R(ENVM.env).APP_URL));
  const S = R(await import("@/lib/core/settings" as string));
  const AG = R(await import("@/lib/modules/agency" as string));
  const AU = R(await import("@/lib/platform/agent-auth" as string));
  const fx: PortalFixture = { SA: `${SLUG}${STAMP}-a`, SB: `${SLUG}${STAMP}-b`, tA: rid("ta"), tB: rid("tb"), uA: rid("ua"), prod: {}, dep: {}, dates: {}, tok: {}, acc: {}, cookieName: String((AU.agentCookieName as () => string)()), appOrigin: appUrl.origin, appHost: appUrl.host, holdId: "", bookings: [] };
  const uB = rid("ub");
  FX_TENANTS = [fx.tA, fx.tB];
  const unitOf: Record<string, string> = { [fx.tA]: fx.uA, [fx.tB]: uB };
  const owners: Record<string, string> = {};
  for (const [t, k, slug, name] of [[fx.tA, "a", fx.SA, "อันดามันไดฟ์"], [fx.tB, "b", fx.SB, "พีพีทัวร์"]] as const) {
    await ins("Tenant", { id: t, name, slug, status: "ACTIVE" });
    await ins("BusinessUnit", { id: unitOf[t], tenantId: t, type: "TRIPS", status: "ACTIVE", name: `ทริป ${k}`, slug: `${SLUG}u${k}-${STAMP}`, settings: { timezone: "Asia/Bangkok" } });
    const u = rid("usr");
    await ins("User", { id: u, email: `${EMAIL_PREFIX}${k}-${STAMP}@qc.invalid`, name: `เจ้าของ ${k}` });
    await ins("Membership", { id: rid("mb"), userId: u, tenantId: t, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify({}), acceptedAt: new Date() });
    owners[t] = u;
  }
  const actorOf = (t: string) => ({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: owners[t] });
  const setV = async (t: string, changes: Rec[]) => {
    for (let i = 0; i < changes.length; i += 15) { const r = R(await (S.setSettings as AnyFn)(actorOf(t), { tenantId: t }, changes.slice(i, i + 15), { ackLegalWarn: true })); if (r.ok !== true) throw new Error(`setSettings ${fmt(r)}`); }
  };
  for (const t of [fx.tA, fx.tB]) {
    const u = unitOf[t];
    const park = R(R(await (S.resolveSetting as AnyFn)({ tenantId: t }, "trips.parkFee.table", { unitId: u })).value);
    await setV(t, [{ key: "trips.parkFee.table", scope: "UNIT", scopeId: u, value: { ...park, shopRates: [{ label: "เกาะราชา", adultSatang: 60_000, childSatang: 30_000, diverSatang: null, effectiveFrom: "2026-01-01" }] } }]);
  }
  const mkProd = async (k: string, t: string, title: { th: string; en: string }, adult: number, park: boolean) => {
    const u = unitOf[t], id = rid(`p${k}`), opt = rid(`o${k}`);
    await ins("TripProduct", { id, tenantId: t, unitId: u, slug: `a21bqc-${k}-${STAMP}`.toLowerCase(), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title, body: {}, currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z") });
    await ins("TripOption", { id: opt, tenantId: t, unitId: u, productId: id, name: { th: "ร่วมกลุ่ม", en: "Join-in" }, durationMin: 480, sortOrder: 1, active: true });
    const pt: Record<string, string> = {};
    const LBL: Record<string, [string, string, number | null, number | null]> = { ADULT: ["ผู้ใหญ่", "Adult", 12, null], CHILD: ["เด็ก", "Child", 4, 11], INFANT: ["ทารก", "Infant", 0, 3] };
    for (const [i, code] of ["ADULT", "CHILD", "INFANT"].entries()) pt[code] = await ins("TripPaxType", { id: rid(`pt${code}`), tenantId: t, unitId: u, productId: id, code, label: { th: LBL[code][0], en: LBL[code][1] }, ageMin: LBL[code][2], ageMax: LBL[code][3], countsCapacity: code !== "INFANT", active: true, sortOrder: i });
    if (park) await ins("TripExtra", { id: rid("xpark"), tenantId: t, unitId: u, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: 60_000, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", name: { th: "ค่าอุทยาน", en: "Park fee" }, paxPrices: { ADULT: 60_000, CHILD: 30_000 }, active: true, sortOrder: 0 });
    for (const [code, amt] of [["ADULT", adult], ["CHILD", Math.round(adult * 0.7)], ["INFANT", 0]] as const) await ins("TripPrice", { id: rid("pr"), tenantId: t, unitId: u, productId: id, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amt, weekdayMask: null, priority: 0 });
    fx.prod[k] = { id, pt, title: title.th };
    return { id, opt, u, t };
  };
  const P: Record<string, { id: string; opt: string; u: string; t: string }> = {};
  P.R = await mkProd("R", fx.tA, { th: "เกาะราชาใหญ่ เดย์ทริป", en: "Racha Yai day trip" }, 350_000, true);
  P.P = await mkProd("P", fx.tA, { th: "เกาะพีพี + เกาะไข่ สปีดโบ๊ต", en: "Phi Phi + Khai by speedboat" }, 290_000, false);
  P.Q = await mkProd("Q", fx.tA, { th: "ดำน้ำลึก 3 ไดฟ์ เกาะราชาน้อย", en: "3 dives at Racha Noi" }, 430_000, false);
  P.N = await mkProd("N", fx.tA, { th: "ล่องเรือเกาะเฮ ราคาเน็ต", en: "Coral Island cruise (net price)" }, 250_000, false);
  P.B = await mkProd("B", fx.tB, { th: "พีพีซันเซ็ต (ร้าน B)", en: "Phi Phi sunset (shop B)" }, 300_000, false);
  await setV(fx.tA, [{ key: "agency.quota.requestFirst", scope: "PRODUCT", scopeId: P.Q.id, value: true }]);
  // รอบ: วันนี้+2 … +8 (ราชา · พีพี · ต้องขอก่อน · เน็ต) · ราชา +3 เต็ม · ร้าน B +2
  let seq = 0;
  const mkDep = async (k: string, date: string, o: { capacity?: number; sold?: number } = {}) => {
    const p = P[k]; const startsAt = new Date(BKK(date, "08:00").getTime() + (seq++ % 50) * 60_000); const id = rid("d");
    await ins("TripDeparture", { id, tenantId: p.t, unitId: p.u, productId: p.id, optionId: p.opt, scheduleId: null, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 8 * HOUR), status: "OPEN", capacity: o.capacity ?? 24, sold: o.sold ?? 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0 });
    return id;
  };
  const today = ymdBkk(Date.now());
  for (let i = 2; i <= 8; i++) {
    const d = ymdBkk(Date.now() + i * DAY); fx.dates[`d${i}`] = d;
    fx.dep[`R${i}`] = await mkDep("R", d, i === 3 ? { capacity: 6, sold: 6 } : i === 5 ? { capacity: 12, sold: 9 } : {});
    fx.dep[`P${i}`] = await mkDep("P", d);
    if (i % 2 === 0) fx.dep[`Q${i}`] = await mkDep("Q", d);
    fx.dep[`N${i}`] = await mkDep("N", d);
  }
  fx.dates.today = today;
  fx.dep.R2b = await mkDep("R", fx.dates.d2, { capacity: 4 }); // รอบที่สองของวันเดียวกัน (ที่นั่งน้อย)
  fx.dep.B2 = await mkDep("B", fx.dates.d2);
  // ระดับ B (15%) + บัญชีเอเจนซี่
  const tier: Record<string, string> = {};
  for (const t of [fx.tA, fx.tB]) { const r = R(await (AG.ensureAgentTiers as AnyFn)({ tenantId: t, actorUserId: owners[t] })); if (r.ok !== true) throw new Error(`ensureAgentTiers ${fmt(r)}`); tier[t] = String(A(r.tiers).find((x) => x.code === "B")?.id ?? ""); }
  const AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
  const idn = rid("idn");
  await ins("AgentIdentity", { id: idn, displayName: "ภูเก็ตทราเวลเดสก์", publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE" });
  const mkAcc = async (k: string, t: string, balance: number) => {
    const acc = rid(`acc${k}`);
    await ins("AgentAccount", { id: acc, tenantId: t, identityId: idn, kind: "AGENT", code: `Q${k}${hex(2)}`.toUpperCase().slice(0, 20), status: "ACTIVE", tierId: tier[t] || null, partyId: rid("party"), unitIds: [unitOf[t]], legalName: `${MARK} บจก. ภูเก็ตทราเวลเดสก์`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false, approvedAt: new Date() });
    await ins("AgentBalance", { agentAccountId: acc, tenantId: t });
    if (balance) {
      await ins("AgentLedgerEntry", { tenantId: t, agentAccountId: acc, unitId: null, seq: 1, kind: "ADJUSTMENT", amountSatang: balance, approvalId: "apfx", reasonCode: "OTHER", reason: "ยอดยกมา (ฟิกซ์เจอร์)", idempotencyKey: `fx:${hex()}`, actorId: "qc" });
      await q(`UPDATE "AgentBalance" SET "balanceSatang" = $2, "lastSeq" = 1 WHERE "agentAccountId" = $1`, [acc, balance]);
    }
    fx.acc[k] = acc;
    return acc;
  };
  await mkAcc("A", fx.tA, 8_630_000);
  await mkAcc("B", fx.tB, 0);
  const credit = (acc: string, lim: number) => [{ key: "agency.money.paymentMethod", scope: "AGENT", scopeId: acc, value: "CREDIT" }, { key: "agency.money.creditLimit", scope: "AGENT", scopeId: acc, value: lim }, { key: "agency.money.overLimitAction", scope: "AGENT", scopeId: acc, value: "BLOCK_NEW" }];
  await setV(fx.tA, credit(fx.acc.A, 30_000_000));
  setAgentA = async (key, value) => setV(fx.tA, [{ key, scope: "AGENT", scopeId: fx.acc.A, value }]);
  await setV(fx.tB, credit(fx.acc.B, 15_000_000));
  // บัตรราคาเน็ตของสินค้า N (จองผ่านพอร์ทัลไม่ได้ · D1)
  const card = await ins("AgentRateCard", { id: rid("card"), tenantId: fx.tA, ownerKind: "AGENT", tierId: null, agentAccountId: fx.acc.A, name: `qc ${hex(2)}`, status: "ACTIVE", validFrom: "2026-01-01", validTo: null, version: 1, priority: 0 });
  await ins("AgentRate", { id: rid("rate"), tenantId: fx.tA, rateCardId: card, productKind: "TRIP", productId: P.N.id, optionId: null, paxTypeId: null, cabinTypeId: null, currency: "THB", priority: 0, active: true, mode: "NET", valueBp: null, valueMinor: 200_000 });
  // ผู้ใช้: เจ้าของ (สมาชิกทั้งสองร้าน) · ฝ่ายขาย · ฝ่ายบัญชี
  const mails: { to: string; code: string }[] = [];
  const deps = { sendAgentMail: async (m: unknown) => { const r = R(m); mails.push({ to: String(r.to ?? ""), code: typeof r.code === "string" ? r.code : "" }); }, rateLimit: async () => ({ ok: true, count: 1 }) };
  const meta = () => ({ clientKey: `qc-${hex(6)}`, ip: `10.${randomBytes(1)[0]}.${randomBytes(1)[0]}.${randomBytes(1)[0]}`, userAgent: "qca21b", deps });
  const names: Record<string, string> = { own: "นภัสรา ใจดี", sal: "ณัฐ ขายเก่ง", acct: "กานต์ บัญชี" };
  for (const [tag, role] of [["own", "OWNER"], ["sal", "SALES"], ["acct", "ACCOUNTING"]] as const) {
    const userId = rid("agu"); const email = `${EMAIL_PREFIX}${tag}-${STAMP}@example.test`.toLowerCase();
    await ins("AgentUser", { id: userId, identityId: idn, displayName: `${names[tag]}`, role, status: "ACTIVE" });
    await ins("AgentLogin", { id: rid("lg"), agentUserId: userId, kind: "EMAIL", providerId: "email", subject: email, verifiedAt: new Date() });
    for (const t of tag === "own" ? [fx.tA, fx.tB] : [fx.tA]) await ins("AgentAccountMember", { id: rid("mem"), tenantId: t, agentAccountId: t === fx.tA ? fx.acc.A : fx.acc.B, agentUserId: userId, role, active: true, addedByAgentUserId: userId });
    const r1 = R(await (AU.requestAgentLoginCode as AnyFn)({ email }, meta())); if (r1.ok !== true) throw new Error(`ขอรหัส ${fmt(r1)}`);
    const code = [...mails].reverse().find((m) => m.to === email)?.code;
    const r2 = R(await (AU.verifyAgentLoginCode as AnyFn)({ email, codeId: r1.codeId, code }, meta())); if (r2.ok !== true) throw new Error(`ยืนยันรหัส ${fmt(r2)}`);
    fx.tok[tag] = String(r2.token);
  }
  await (AG.installAgencyPricingPort as AnyFn)();
  // ข้อมูลหน้าแรก: จอง 2 รายการ (เจ้าของ + ฝ่ายขาย) · ถือที่ 1 รายการ · คำขอ 1 รายการ (ผ่านบริการพอร์ทัล — ทางเดียวกับจอ)
  const fk = () => randomBytes(24).toString("base64url").replace(/[^A-Za-z0-9]/g, "x").slice(0, 22);
  const BOOKER = { name: "Jonas Weber", phone: "+49151000220" };
  const pb = async (tag: string, dep: string, qty: number) => {
    const qv = R(await (AU.portalQuote as AnyFn)(fx.tok[tag], { shopSlug: fx.SA, departureId: dep, pax: [{ paxTypeId: fx.prod.R.pt.ADULT, qty }] }));
    if (qv.ok !== true) throw new Error(`portalQuote ${fmt(qv)}`);
    const b = R(await (AU.portalBook as AnyFn)(fx.tok[tag], { shopSlug: fx.SA, departureId: dep, pax: [{ paxTypeId: fx.prod.R.pt.ADULT, qty }], booker: BOOKER, agentRef: "PTD-2291", expectedRemitSatang: qv.expectedRemitSatang, formKey: fk() }));
    if (b.ok !== true) throw new Error(`portalBook ${fmt(b)}`);
    fx.bookings.push(String(b.bookingId));
  };
  await pb("own", fx.dep.R4, 6);
  await pb("sal", fx.dep.R2, 2);
  const h = R(await (AU.portalHold as AnyFn)(fx.tok.own, { shopSlug: fx.SA, departureId: fx.dep.P4, qty: 2, formKey: fk() }));
  if (h.ok !== true) throw new Error(`portalHold ${fmt(h)}`);
  fx.holdId = String(h.holdId);
  const rq = R(await (AU.portalHold as AnyFn)(fx.tok.own, { shopSlug: fx.SA, departureId: fx.dep.Q6, qty: 3, formKey: fk() }));
  if (rq.ok !== true) throw new Error(`portalHold (ต้องขอก่อน) ${fmt(rq)}`);
  // ลิงก์ขายของบัญชี (ร้านสร้างให้)
  try {
    const LK = R(await import("@/lib/modules/agency/links" as string));
    const lk = R(await (LK.createAgentLink as AnyFn)({ tenantId: fx.tA, actorUserId: owners[fx.tA] }, { agentAccountId: fx.acc.A, showBrand: true, idempotencyKey: `qcA21b${hex(6)}` }, { now: new Date() }));
    const linkId = String(R(lk.link).id ?? "");
    if (!linkId) throw new Error(`createAgentLink ${fmt(lk)}`);
    // การจองผ่านลิงก์ 1 รายการ (หน้าจองสาธารณะผ่านบริการ · แบบ qc-trips-a2.1a linkBook) — ให้จอ ง มีตัวเลข
    const TR = R(await import("@/lib/modules/trips" as string));
    const PUB = R(await import("@/lib/platform/trips-public" as string));
    await ins("PaymentProfile", { id: rid("pp"), tenantId: fx.tA, promptpayId: "0812345678", displayName: "อันดามันไดฟ์" });
    await setV(fx.tA, [{ key: "trips.public.bookingEnabled", scope: "UNIT", scopeId: fx.uA, value: true }]);
    const ckey = String((PUB.bookClientKey as (ip: string) => string)(`100.72.${randomBytes(1)[0]}.${randomBytes(1)[0]}`));
    const pctx = { tenantId: fx.tA, unitId: fx.uA, channel: "WEB", actor: { kind: "PUBLIC", clientKey: ckey }, now: new Date(), locale: "th" };
    const quote = { lines: [{ productKind: "TRIP", unitId: fx.uA, productId: P.R.id, slotId: fx.dep.R6, optionId: P.R.opt, pax: [{ paxTypeId: fx.prod.R.pt.ADULT, qty: 2 }], extras: [] }], attribution: { linkId } };
    const qt = R(R(await (TR.quoteTrips as AnyFn)(pctx, quote)).value);
    const basketToken = randomBytes(24).toString("base64url");
    const hh = R(R(await (TR.holdTrips as AnyFn)(pctx, { quote, quoteId: qt.quoteId, quoteExpiresAt: qt.expiresAt, idempotencyKey: `qcA21bh${hex(6)}`, basketToken })).value);
    const cf = R(await (TR.confirmTrips as AnyFn)(pctx, { holdIds: hh.holdIds, basketId: hh.basketId, basketToken, quote, quoteId: qt.quoteId, idempotencyKey: `qcA21bc${hex(6)}`, booker: { name: "ผู้จอง ลิงก์", phone: `06${String(Date.now()).slice(-8)}` }, pay: { method: "PAY_NOW" } }));
    const bid = String(A(cf.value)[0]?.bookingId ?? "");
    if (!bid) throw new Error(`confirmTrips ${fmt(cf)}`);
    await (TR.recordTripPayment as AnyFn)({ tenantId: fx.tA, unitId: fx.uA, channel: "COUNTER", actor: { kind: "STAFF", userId: owners[fx.tA] }, now: new Date(), locale: "th" }, { bookingId: bid, amountSatang: 820_000, tender: "PROMPTPAY", reference: `QCA21B${hex(3)}`, idempotencyKey: `qcA21bp${hex(6)}` });
  } catch (e) { console.log(`  ⚠️ ลิงก์ขาย/การจองผ่านลิงก์: ${errMsg(e)}`); }
  return fx;
}
export async function dropPortalFixture(): Promise<void> {
  if (!pool) return;
  try { await cleanupTenants(FX_TENANTS); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup users: ${errMsg(e)}`); }
  try { const dbm = R(await import("@/lib/core/db" as string)); const p = R(dbm.prisma); if (typeof p.$disconnect === "function") await (p.$disconnect as () => Promise<void>)(); } catch { /* */ }
  await pool?.end().catch(() => undefined);
}

// ═══════════════ main (รันตรงเท่านั้น) ═══════════════
const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) await main();

async function main() {
  const argv = process.argv.slice(2);
  const argOf = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
  const BASE_URL = (argOf("--base") ?? process.env.QC_BASE_URL ?? "").replace(/\/+$/, "");
  loadTripsQcEnv(LABEL);
  if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI`); process.exit(4); }
  if (BASE_URL && new URL(BASE_URL).port === "3215") { console.error("🔴 :3215 คือ server ของ CRM"); process.exit(2); }
  type Res = "PASS" | "FAIL" | "SKIP";
  const cks: { id: string; res: Res; why: string }[] = [];
  class AssertFail extends Error {}
  class Skip extends Error {}
  const ok = (c: unknown, why: string): void => { if (!c) throw new AssertFail(why); };
  const eq = (a: unknown, e: unknown, what: string): void => { if (!isDeepStrictEqual(a, e)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(e)}`); };
  const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
    let res: Res = "PASS", why = "";
    try { await fn(); } catch (e) { res = e instanceof Skip ? "SKIP" : "FAIL"; why = e instanceof AssertFail || e instanceof Skip ? e.message : `throw: ${errMsg(e)}`; }
    cks.push({ id, res, why });
    console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${why ? ` — ${res === "SKIP" ? "SKIP: " : ""}${why}` : ""}`);
  };
  const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
  const walk = (dir: string, out: string[] = []): string[] => {
    const abs = join(ROOT, dir);
    if (!existsSync(abs)) return out;
    for (const e of readdirSync(abs)) { const p = join(abs, e); if (statSync(p).isDirectory()) walk(relative(ROOT, p), out); else if (/\.(tsx?|css|json)$/.test(e)) out.push(relative(ROOT, p).split("\\").join("/")); }
    return out;
  };
  const APP = "src/app/agent";
  const PAGES = ["[shop]/page.tsx", "[shop]/book/page.tsx", "[shop]/book/[departureId]/page.tsx", "[shop]/links/page.tsx"].map((p) => `${APP}/${p}`);
  const UI = ["portal-home.tsx", "portal-todo.tsx", "portal-avail.tsx", "portal-book.tsx", "portal-price.tsx", "portal-links.tsx", "portal-nav.tsx", "portal-states.tsx", "portal-fail.ts"].map((p) => `${APP}/_ui/${p}`);
  const NEW_ACTIONS = ["agentPortalQuoteAction", "agentPortalBookAction", "agentPortalConfirmAction", "agentPortalHoldAction", "agentPortalReleaseAction", "agentPortalCancelRequestAction"];
  const flat = (o: unknown, pre = ""): Record<string, string> => { const out: Record<string, string> = {}; for (const [k, v] of Object.entries(R(o))) { const key = pre ? `${pre}.${k}` : k; if (typeof v === "string") out[key] = v; else Object.assign(out, flat(v, key)); } return out; };
  const TH = flat(JSON.parse(read("src/messages/th/agent.json") || "{}")), EN = flat(JSON.parse(read("src/messages/en/agent.json") || "{}"));
  let exitCode = 1;
  try {
    console.log(`\n===== ${LABEL} · ${new Date().toISOString()} · base=${BASE_URL || "(ไม่มี — [http] = SKIP)"} =====`);
    // ═══════════════ C. ซอร์ส ═══════════════
    console.log("\n── C: ซอร์ส/ข้อความ ──");
    await st("C-1", "[code] จอครบ: หน้าแรก(ก) · จอง(ข) · จองแทนลูกค้า(ค) · ผลลิงก์(ง) = agentPage + metadata · ทุกหน้าผ่าน requireAgentShop · action ใหม่ 6 ตัว = agentAction · หน้าเดิม 'เร็ว ๆ นี้' ถูกแทน", () => {
      eq([...PAGES, ...UI].filter((f) => !existsSync(join(ROOT, f))), [], "ไฟล์ขาด");
      eq(PAGES.filter((f) => !/export\s+default\s+agentPage\(/.test(strip(read(f))) || !/export const metadata/.test(read(f)) || !/requireAgentShop\(slug\)/.test(read(f))), [], "หน้าไม่ผ่านโครง");
      const a = strip(read(`${APP}/actions.ts`));
      eq(NEW_ACTIONS.filter((n) => !new RegExp(`export const ${n} = agentAction\\(`).test(a)), [], "action ไม่ใช่ agentAction");
      ok(!existsSync(join(ROOT, `${APP}/_ui/shop-home.tsx`)), "shop-home ยังอยู่");
    });
    await st("C-2", "[code] จอไม่คำนวณเงิน: grep [+-*/]\\s*\\w*Satang ใน src/components/agent + src/app/agent = 0 · ไม่มี .reduce/Math.* บนช่อง *Satang · ทุกยอดเงินผ่าน baht() (formatBaht เดิมของแอป)", () => {
      const files = [...walk("src/components/agent"), ...walk(APP)].filter((f) => /\.tsx?$/.test(f));
      const bad: string[] = [];
      for (const f of files) {
        const s = strip(read(f));
        for (const m of s.matchAll(/[+\-*/]\s*\w*Satang\b/g)) bad.push(`${f}: ${m[0]}`); // เกณฑ์ของใบ §9
        for (const m of s.matchAll(/[+\-*/%]=?\s*\(?\s*[\w.?!]*Satang\b/g)) bad.push(`${f}: ${m[0]}`); // เข้มกว่า: มีชื่อวัตถุนำหน้า (n.remitSatang)
        for (const m of s.matchAll(/(?:\+=|-=)\s*[\w.]*Satang|\.reduce\([^)]*Satang/g)) bad.push(`${f}: ${m[0]}`);
      }
      eq(bad, [], "คำนวณเงินในจอ");
      ok(/from "@\/lib\/ui\/money"/.test(read("src/components/agent/portal-format.ts")), "ไม่ได้ใช้ตัวช่วยเงินเดิม");
      // ตัวควบคุมบวก: บรรทัดคำนวณจริงต้องถูกจับ
      ok(/[+\-*/]\s*\w*Satang\b/.test("const x = remitSatang - commissionSatang;") && /[+\-*/%]=?\s*\(?\s*[\w.?!]*Satang\b/.test("const x = a.remitSatang - b.commissionSatang;") && !/[+\-*/%]=?\s*\(?\s*[\w.?!]*Satang\b/.test("baht(n.remitSatang, true)"), "ตัวควบคุม regex");
    });
    await st("C-3", "[code] ชั้นความปลอดภัย: withAgentToken(req, (t) => portalX(t, …)) ทุกจุด · ไม่เรียกชื่อเดิม 7 ตัว · ไม่มี id บัญชี/ร้าน/ผู้ใช้ในจอ · action ไม่ส่ง now/deps/meta/scope/channel · คีย์ฟอร์มสุ่มที่เซิร์ฟเวอร์ (crypto.getRandomValues ในหน้า) · ไม่มีลิงก์ /app · ไม่มี URL ภายนอก", () => {
      const files = walk(APP).filter((x) => /\.tsx?$/.test(x));
      const bad: string[] = [];
      for (const f of files) {
        const s = strip(read(f));
        for (const m of s.matchAll(/withAgentToken\(([^\n]{0,60})/g)) if (!/^req, \(t\) => \w+\(t\b/.test(m[1] ?? "")) bad.push(`${f}: withAgentToken(${(m[1] ?? "").slice(0, 40)}`);
        if (/\b(agentAvailability|placeAgentHold|releaseAgentHold|cancelAgentRequest|listMyHolds|confirmAgentBooking|myMoney)\b/.test(s)) bad.push(`${f}: ชื่อเดิม`);
        if (f !== `${APP}/actions.ts` && /agentUserId|identityId|tenantId|agentAccountId/.test(s)) bad.push(`${f}: id ภายใน`);
        if (/["'`]\/app(\/|["'`])/.test(s)) bad.push(`${f}: ลิงก์ /app`);
        if (/["'`(]\s*(https?:)?\/\/[a-z0-9]/i.test(s)) bad.push(`${f}: URL ภายนอก`);
      }
      const a = strip(read(`${APP}/actions.ts`));
      const blk = a.slice(a.indexOf("export const agentPortalQuoteAction"));
      if (/\b(now|deps|meta|scope|channel)\s*:/.test(blk)) bad.push("actions: ส่ง now/deps/meta/scope/channel");
      if (!/FORM_KEY_RE = \/\^\[A-Za-z0-9_-\]\{22\}\$\//.test(a)) bad.push("actions: ไม่ตรวจรูปคีย์ฟอร์ม");
      if (!/getRandomValues/.test(read(`${APP}/_lib/portal.ts`)) || !/newFormKey\(\)/.test(read(`${APP}/[shop]/book/[departureId]/page.tsx`))) bad.push("คีย์ฟอร์มไม่ได้สุ่มที่เซิร์ฟเวอร์");
      eq(bad, [], "ผิด");
    });
    await st("C-4", "[code] ข้อความ th/en ของ portal ครบคู่ ไม่ว่าง ตัวแปรตรง · ทุก t(\"…\") คงที่ในไฟล์ใหม่มีคีย์จริง · ปลายทางของคีย์แบบแปรผัน (err.* จาก failKey · book.block.* · st.*) มีครบ", async () => {
      const pk = (o: Record<string, string>) => Object.keys(o).filter((k) => k.startsWith("portal."));
      eq([pk(TH).filter((k) => !(k in EN)), pk(EN).filter((k) => !(k in TH))], [[], []], "คีย์ไม่คู่");
      eq(pk(TH).filter((k) => !TH[k].trim() || !EN[k].trim()), [], "ว่าง");
      const ph = (s: string) => [...new Set([...s.matchAll(/\{(\w+)/g)].map((m) => m[1]))].sort();
      eq(pk(TH).filter((k) => !isDeepStrictEqual(ph(TH[k]), ph(EN[k]))), [], "ตัวแปรไม่ตรง");
      const bad: string[] = [];
      for (const f of [...UI, ...PAGES].filter((x) => x.endsWith(".tsx"))) {
        const s = strip(read(f));
        const nss = [...s.matchAll(/(?:useTranslations|getTranslations)\(\s*"([\w.]+)"\s*\)/g)].map((m) => m[1]);
        for (const m of s.matchAll(/\b(?:t|tr)\(\s*"([\w.]+)"/g)) if (!nss.some((ns) => `${ns}.${m[1]}`.replace(/^agent\./, "") in TH)) bad.push(`${f}: ${m[1]}`);
      }
      eq(bad, [], "คีย์ไม่มี");
      const FM = R(await import(pathToFileURL(join(ROOT, `${APP}/_ui/portal-fail.ts`)).href));
      const failKey = FM.failKey as (r: Rec) => string;
      const keys = new Set<string>();
      for (const code of ["NOT_FOUND", "FORBIDDEN", "VALIDATION", "BAD_STATE", "CREDIT_LIMIT", "WALLET_INSUFFICIENT", "OVERDUE", "AGENT_SUSPENDED", "PRICE_CHANGED", "HOLD_EXPIRED", "SLOT_CLOSED", "AGENT_STOP_SELL", "REQUIRES_APPROVAL", "QUOTA", "HOLD_LIMIT", "CURRENCY_NOT_ALLOWED", "BELOW_MIN_SELL_PRICE", "MARKUP_OVER_CAP", "RATE_LIMITED", "IDEMPOTENCY_CONFLICT", "BUSY", "SOLD_OUT", "CUTOFF", "WRONG_HOST", "UNAVAILABLE", "NETWORK", "WHATEVER"])
        for (const reason of [undefined, "NET_NOT_YET", "SHOP_COLLECTS_A18", "AGENCY_NOT_ENABLED", "PRICE_INVALID", "SESSION"]) keys.add(`portal.err.${failKey({ ok: false, code, reason })}`);
      for (const b of ["NET_NOT_YET", "SHOP_COLLECTS_A18", "AGENCY_NOT_ENABLED", "PRICE_INVALID", "OTHER"]) keys.add(`portal.book.block.${b}`);
      for (const s of ["CONFIRMED", "PAID", "PART_PAID", "HOLD", "TRAVELLED", "NO_SHOW", "OTHER"]) { keys.add(`portal.home.st.${s}`); keys.add(`portal.links.st.${s}`); }
      eq([...keys].filter((k) => !(k in TH) || !(k in EN)), [], "ปลายทางคีย์แปรผันขาด");
      eq(["CREDIT_LIMIT", "PRICE_CHANGED", "SOLD_OUT", "QUOTA", "HOLD_EXPIRED", "AGENT_SUSPENDED", "OVERDUE", "SLOT_CLOSED", "IDEMPOTENCY_CONFLICT"].filter((c) => failKey({ ok: false, code: c }) === "OTHER"), [], "รหัส §5 ตกเป็นข้อความกลาง");
      // ทางถือห่อรหัส trips เป็น BAD_STATE + reason (agencyFailOfTrips) ⇒ ต้องได้ข้อความเดียวกับรหัสตรง
      eq(["SOLD_OUT", "QUOTA", "HOLD_LIMIT", "CUTOFF_PASSED", "REQUIRES_APPROVAL"].map((r) => failKey({ ok: false, code: "BAD_STATE", reason: r })), ["SOLD_OUT", "QUOTA", "HOLD_LIMIT", "CLOSED", "REQUIRES_APPROVAL"], "BAD_STATE + reason");
    });
    await st("C-5", "[code] มือถือใช้นิ้วโป้ง: แถบล่าง 4 ปุ่ม (สรุป · จอง · การจอง[ปิด] · บัญชี → /agent/me) ยึดขอบล่าง · ปุ่มหลักของฟอร์มจองอยู่ในแถบล่าง .bb · เป้ากด ≥ 44 px (ตัวนับ/ปุ่มย้อนกลับ/แถบล่าง)", () => {
      const nav = strip(read(`${APP}/_ui/portal-nav.tsx`));
      // ORACLE-EDIT A2.2b (มติ Q2 · แท็บการจองเปิดแล้ว): เมื่อมีจอการจองของ A2.2 b ⇒ แท็บ "การจอง" ต้องเป็นลิงก์ /bookings (ไม่ใช่ปุ่มปิด) · ก่อนนั้นคงตรึงเดิม
      const a22b = existsSync(join(ROOT, `${APP}/[shop]/bookings/[code]/page.tsx`));
      ok((nav.match(/<li>/g) ?? []).length === 4 && /href="\/agent\/me"/.test(nav) && (a22b ? /href=\{`\/agent\/\$\{p\.shop\}\/bookings`\}/.test(nav) && !/aria-disabled="true"/.test(nav) : /className="dis" aria-disabled="true"/.test(nav)), "แถบล่าง");
      ok(/className="bb"/.test(read(`${APP}/_ui/portal-book.tsx`)), "ปุ่มหลักไม่อยู่ล่าง");
      const css = read("src/components/agent/agent.css");
      ok(/\.agp \.tabs \{ position: fixed;[^}]*bottom: 0/.test(css) && /\.agp \.bb \{ position: fixed;[^}]*bottom: 0/.test(css), "ไม่ยึดขอบล่าง");
      ok(/\.agp \.cnt button \{ width: 44px; height: 44px/.test(css) && /\.agp \.mh \.bk \{ width: 44px; height: 44px/.test(css) && /min-height: 60px/.test(css), "เป้ากดเล็ก");
    });

    // ═══════════════ H. เซิร์ฟเวอร์ ═══════════════
    console.log("\n── H: เซิร์ฟเวอร์ QC ──");
    let fx: PortalFixture | null = null;
    let fxErr = "";
    if (BASE_URL) { try { fx = await buildPortalFixture(); } catch (e) { fxErr = errMsg(e); console.log(`  ⚠️ ฟิกซ์เจอร์: ${fxErr}`); } }
    const AU = R(await import("@/lib/platform/agent-auth" as string));
    const need = (): PortalFixture => { if (!BASE_URL) throw new Skip("ต้องมี --base"); ok(fx, `ไม่มีฟิกซ์เจอร์ (${fxErr})`); return fx as PortalFixture; };
    const HTTP_ORIGIN = () => (argOf("--app-url") ? new URL(String(argOf("--app-url"))).origin : fx?.appOrigin ?? "");
    const HTTP_HOST = () => (argOf("--app-url") ? new URL(String(argOf("--app-url"))).host : fx?.appHost ?? "");
    type HRes = { status: number; body: string; location: string };
    const hreq = async (method: string, path: string, o: { tag?: string; body?: string; headers?: Record<string, string>; locale?: string } = {}): Promise<HRes> => {
      const b = new URL(BASE_URL);
      const headers: Record<string, string> = { host: HTTP_HOST(), "user-agent": "Mozilla/5.0 qc-a21b", "x-real-ip": `2001:db8:${hex(2)}::${(randomBytes(1)[0] % 250) + 1}`, ...(o.headers ?? {}) };
      if (method !== "GET") headers.origin = HTTP_ORIGIN();
      const ck = [o.tag && fx ? `${fx.cookieName}=${fx.tok[o.tag]}` : "", o.locale ? `LOCALE=${o.locale}` : ""].filter(Boolean);
      if (ck.length) headers.cookie = ck.join("; ");
      if (o.body !== undefined) headers["content-length"] = String(Buffer.byteLength(o.body));
      return await new Promise<HRes>((resolve, reject) => {
        const rq = httpRequest({ host: b.hostname, port: b.port || 80, path, method, headers, timeout: 120_000 }, (res) => { const cs: Buffer[] = []; res.on("data", (c: Buffer) => cs.push(c)); res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(cs).toString("utf8"), location: String(res.headers.location ?? "") })); });
        rq.on("error", reject); rq.on("timeout", () => rq.destroy(new Error("timeout")));
        if (o.body !== undefined) rq.write(o.body);
        rq.end();
      });
    };
    let ids: Map<string, string> | null = null;
    const actionId = (name: string): string => {
      if (!ids) { ids = new Map(); try { const m = JSON.parse(read(".next/server/server-reference-manifest.json")) as { node?: Record<string, { filename?: string; exportedName?: string }> }; for (const [id, v] of Object.entries(m.node ?? {})) if (/(^|\/)app\/agent\//.test(String(v.filename ?? ""))) ids.set(String(v.exportedName), id); } catch { /* */ } }
      const id = ids.get(name); if (!id) throw new AssertFail(`ไม่มี action ${name} ใน manifest (build ก่อน)`); return id;
    };
    const act = async (name: string, tag: string, input: Rec, path = "/agent"): Promise<Rec> => {
      const r = await hreq("POST", path, { tag, body: JSON.stringify([input]), headers: { "next-action": actionId(name), "content-type": "text/plain;charset=UTF-8", accept: "text/x-component" } });
      for (const line of r.body.split("\n")) { const m = /^1:(\{.*\})\s*$/.exec(line); if (m) { try { return JSON.parse(m[1]) as Rec; } catch { /* */ } } }
      return { ok: "NONE", status: r.status, body: r.body.slice(0, 200) };
    };
    const page = (path: string, tag = "own", locale?: string) => hreq("GET", path, { tag, locale });
    const formatBaht = R(await import("@/lib/ui/money" as string)).formatBaht as (s: number, o?: { decimals?: boolean }) => string;
    const text = (html: string) => html.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/\s+/g, " ");
    const fk = () => randomBytes(24).toString("base64url").replace(/[^A-Za-z0-9]/g, "x").slice(0, 22);
    // ประเภทผู้เดินทางจากบริการ (portalAvailability.paxTypes — ทางเดียวกับจอ) · ไม่อ่าน id จากฐาน
    const PT: Record<string, { adult: string; child: string; infant: string }> = {};
    if (fx) {
      for (const [k, slug] of [["R", fx.SA], ["P", fx.SA], ["B", fx.SB]] as const) {
        const av = R(await (AU.portalAvailability as AnyFn)(fx.tok.own, { shopSlug: slug, productId: fx.prod[k].id, from: fx.dates.d2, to: fx.dates.d2, date: fx.dates.d2 }));
        const by = (th: string) => String(A(av.paxTypes).find((x) => R(x.label).th === th)?.paxTypeId ?? "");
        PT[k] = { adult: by("ผู้ใหญ่"), child: by("เด็ก"), infant: by("ทารก") };
      }
    }
    const adult = (qty: number, k = "R") => [{ paxTypeId: PT[k]?.adult ?? "", qty }];
    const BOOKER = { name: "Jonas Weber", phone: "+49151000220" };
    const svc = async (fn: string, tag: string, input: Rec) => R(await (AU[fn] as AnyFn)(fx!.tok[tag], { shopSlug: fx!.SA, ...input }));
    const bookingsOf = async (acc: string) => num((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "agentAccountId" = $1`, [acc]))[0]?.n);

    await st("H-1", "[http] ก สรุป (เจ้าของ): ยอดขาย/คอมฯ สองบรรทัด/ยอดต้องส่งร้าน/วงเงิน บนจอ = portalHome ทุกตัว · ต้องทำ 2 รายการ · เดินทางเร็ว ๆ นี้มีรหัสการจอง · ไม่มีชื่อลูกค้า · แถบล่าง 4 ปุ่ม · noindex", async () => {
      const f = need();
      const h = await svc("portalHome", "own", {}); ok(h.ok === true, `portalHome ${fmt(h)}`);
      const r = await page(`/agent/${f.SA}`); eq(r.status, 200, "สถานะ");
      const tx = text(r.body);
      const m = R(h.money);
      for (const v of [R(h.sales).saleSatang, R(h.commission).nettedSatang, R(h.commission).linkSatang, m.creditLeftSatang, m.balanceSatang, m.creditLimitSatang]) ok(tx.includes(formatBaht(num(v))), `ไม่พบ ${formatBaht(num(v))} บนจอ`);
      ok(tx.includes(`${num(R(h.sales).bookings)} การจอง`) && /ต้องทำ/.test(tx) && /ถือที่ไว้ 2 ที่/.test(tx) && /ขอที่ 3 ที่/.test(tx), "ต้องทำ/ยอดการจอง");
      for (const u of A(h.upcoming)) ok(tx.includes(String(u.code)), `ไม่พบรหัส ${String(u.code)}`);
      ok(!/Jonas|Weber|\+4915/.test(r.body), "มีข้อมูลลูกค้า");
      ok(/<nav class="tabs"/.test(r.body) && /noindex/.test(r.body) && /no-referrer/.test(r.body), "แถบล่าง/meta");
    });
    await st("H-2", "[http] ก ตามบทบาท: ฝ่ายขาย = ยอดของตัวเอง + 'จองต่อได้อีก' (ไม่มี 'ใช้วงเงิน') · ฝ่ายบัญชี = ไม่มี 'ต้องทำ' + ข้อความดูอย่างเดียว · ปีนี้ (?period=YEAR) ใช้ portalHome YEAR", async () => {
      const f = need();
      const hs = await svc("portalHome", "sal", {}); const rs = text((await page(`/agent/${f.SA}`, "sal")).body);
      ok(rs.includes(formatBaht(num(R(hs.sales).saleSatang))) && /จองต่อได้อีก/.test(rs) && !/ใช้วงเงิน/.test(rs) && /นับเฉพาะ/.test(rs), "ฝ่ายขาย");
      const rab = (await page(`/agent/${f.SA}`, "acct")).body, ra = text(rab);
      ok(!/id="todo-h"|id="up-h"/.test(rab) && !/ถือที่ไว้/.test(ra) && /ฝ่ายบัญชีดูยอดขายและวงเงินได้/.test(ra) && /ใช้วงเงิน/.test(ra), "ฝ่ายบัญชี");
      const hy = await svc("portalHome", "own", { period: "YEAR" }); const ry = text((await page(`/agent/${f.SA}?period=YEAR`)).body);
      ok(ry.includes(formatBaht(num(R(hy.sales).saleSatang))) && /aria-current="page"[^>]*>ปีนี้/.test((await page(`/agent/${f.SA}?period=YEAR`)).body), "ปีนี้");
    });
    await st("H-3", "[http] ข แค็ตตาล็อก + ที่ว่าง: สินค้าของร้านนี้เท่านั้น · 3 ตัวเลขต่อผู้ใหญ่บนจอ = perAdult ของ portalAvailability · รอบเต็ม/ต้องขอก่อน/ราคาเน็ตแสดงเหตุ ไม่แสดง 0 · ไม่มีแท็บ Liveaboard/ตั๋ว", async () => {
      const f = need();
      const c = text((await page(`/agent/${f.SA}/book`)).body);
      ok(c.includes(f.prod.R.title) && c.includes(f.prod.Q.title) && !c.includes("ร้าน B") && !/Liveaboard/.test(c), "แค็ตตาล็อก");
      const av = await svc("portalAvailability", "own", { productId: f.prod.R.id, from: f.dates.today, to: ymdBkk(Date.now() + 13 * DAY), date: f.dates.d2 });
      const s = A(av.items).find((x) => x.slotId === f.dep.R2); const n = R(s?.perAdult); ok(n.bookable === true, `perAdult ${fmt(n)}`);
      const r = text((await page(`/agent/${f.SA}/book?p=${f.prod.R.id}&d=${f.dates.d2}`)).body);
      for (const v of [n.collectFromCustomerSatang, n.remitToShopSatang, n.agentEarnsSatang]) ok(r.includes(formatBaht(num(v))), `ไม่พบ ${formatBaht(num(v))}`);
      ok(/ฉันได้ 15%/.test(r) && /ต่อผู้ใหญ่ 1 คน/.test(r), "ป้าย");
      const times = [...new Set([...r.matchAll(/ออก (\d\d:\d\d)/g)].map((m) => m[1]))];
      ok(times.length >= 2, `หลายรอบในวันเดียวต้องแยกด้วยเวลาออก: ${fmt(times)}`);
      eq(A(av.items).filter((x) => x.localDate === f.dates.d2).map((x) => x.startTime).sort(), [...times].sort(), "เวลาออกบนจอ = startTime ของบริการ");
      ok(/เต็ม/.test(text((await page(`/agent/${f.SA}/book?p=${f.prod.R.id}&d=${f.dates.d3}`)).body)), "รอบเต็ม");
      ok(/ต้องขอก่อน/.test(text((await page(`/agent/${f.SA}/book?p=${f.prod.Q.id}&d=${f.dates.d4}`)).body)), "ต้องขอก่อน");
      const rn = text((await page(`/agent/${f.SA}/book?p=${f.prod.N.id}&d=${f.dates.d2}`)).body);
      ok(/ยังจองผ่านพอร์ทัลไม่ได้ — ติดต่อร้าน/.test(rn) && !/฿0(?![\d,.])/.test(rn), "ราคาเน็ต");
    });
    const KEY = () => randomBytes(24).toString("base64url").replace(/[^A-Za-z0-9]/g, "x").slice(0, 22);
    await st("H-4", "[http] ค ฟอร์มจอง: คีย์ฟอร์มอยู่ใน URL — เปิดครั้งแรก (ไม่มี k) ⇒ redirect ไป ?k=<22 ตัวสุ่มที่เซิร์ฟเวอร์> ใหม่ทุกครั้ง · k ผิดรูป ⇒ ออกคีย์ใหม่ · หน้าใช้คีย์จาก URL · ประเภทผู้เดินทางของบริการ · รอบเต็ม ⇒ 'จองรอบนี้ไม่ได้แล้ว' · รอบไม่อยู่ในที่ว่างของบัญชี ⇒ 404 (ก่อน redirect)", async () => {
      const f = need();
      const p = `/agent/${f.SA}/book/${f.dep.R2}?p=${f.prod.R.id}&d=${f.dates.d2}`;
      const kOf = (loc: string) => /[?&]k=([A-Za-z0-9_-]{22})(?:&|$)/.exec(loc)?.[1] ?? "";
      const a = await page(p), b = await page(p), bad = await page(`${p}&k=short`);
      eq([a.status, b.status, bad.status].map((x) => x >= 300 && x < 400), [true, true, true], `redirect ${a.status} ${b.status} ${bad.status}`);
      const ka = kOf(a.location), kb = kOf(b.location); ok(ka && kb && ka !== kb && kOf(bad.location), `คีย์ฟอร์ม ${a.location} ${b.location}`);
      const r = await page(`${p}&k=${ka}`); eq(r.status, 200, "หน้าพร้อมคีย์");
      ok(r.body.includes(`formKey\\":\\"${ka}`) || r.body.includes(`formKey":"${ka}`), "หน้าไม่ได้ใช้คีย์จาก URL");
      const ta = text(r.body);
      ok(/ผู้ใหญ่/.test(ta) && /เด็ก/.test(ta) && /อายุ 4–11 ปี/.test(ta) && /ยืนยันเลย/.test(ta) && /ยืนยันการจอง/.test(ta), "ฟอร์มใช้ประเภทผู้เดินทางของบริการ");
      const full = text((await page(`/agent/${f.SA}/book/${f.dep.R3}?p=${f.prod.R.id}&d=${f.dates.d3}&k=${KEY()}`)).body);
      ok(/จองรอบนี้ไม่ได้แล้ว/.test(full) && /เลือกวันหรือรอบอื่น/.test(full), "รอบเต็ม");
      eq((await page(`/agent/${f.SA}/book/${f.dep.R2}?p=${f.prod.R.id}&d=${f.dates.d3}`)).status, 404, "วันไม่ตรงรอบ");
    });
    let booked = "";
    await st("H-5", "[http] จองครบวง (action): ใบเสนอราคาของ action = portalQuote · จอง ⇒ CONFIRMED · ยอดส่งร้านบนผล = expectedRemit = TripBooking.netToShop = Σ แถวสมุดของการจอง · วงเงินเหลือบนผล = portalHome หลังจอง", async () => {
      const f = need();
      const path = `/agent/${f.SA}/book/${f.dep.R6}`;
      const sq = await svc("portalQuote", "own", { departureId: f.dep.R6, pax: adult(2) });
      const aq = await act("agentPortalQuoteAction", "own", { shop: f.SA, departureId: f.dep.R6, pax: adult(2) }, path);
      ok(aq.ok === true, `quote action ${fmt(aq)}`);
      for (const k of ["collectFromCustomerSatang", "remitToShopSatang", "agentEarnsSatang", "commissionSatang", "whtSatang", "passThroughSatang", "creditLeftSatang", "creditLeftAfterSatang"]) eq(R(aq.numbers)[k], R(sq.numbers)[k], `ช่อง ${k}`);
      const b = await act("agentPortalBookAction", "own", { shop: f.SA, departureId: f.dep.R6, pax: adult(2), booker: BOOKER, agentRef: "PTD-2291", expectedRemitSatang: aq.expectedRemitSatang, formKey: fk() }, path);
      ok(b.ok === true && b.status === "CONFIRMED" && typeof b.code === "string", `book ${fmt(b)}`);
      booked = String(b.code);
      const row = (await q<Rec>(`SELECT id, "netToShopSatang", channel FROM "TripBooking" WHERE code = $1 AND "tenantId" = $2`, [b.code, f.tA]))[0];
      const led = num((await q<{ s: number }>(`SELECT COALESCE(sum("amountSatang"),0)::bigint AS s FROM "AgentLedgerEntry" WHERE "bookingId" = $1`, [row?.id]))[0]?.s);
      eq([b.remitSatang, num(row?.netToShopSatang), led, row?.channel], [aq.expectedRemitSatang, aq.expectedRemitSatang, aq.expectedRemitSatang, "AGENT_PORTAL"], "ส่งร้าน = ฐาน = สมุด");
      eq(b.creditLeftSatang, R(R(await svc("portalHome", "own", {})).money).creditLeftSatang, "วงเงินเหลือ");
      ok(!("bookingId" in b) && !("holdId" in b), "ผลมี id ภายใน");
    });
    await st("H-6", "[http] กดยืนยันซ้ำ/ดับเบิลคลิก/ย้อนกลับแล้วกดใหม่: คีย์ฟอร์มเดียวกัน 6 คำขอพร้อมกัน + ส่งซ้ำหลังสำเร็จ ⇒ การจองเดียว รหัสเดียว (duplicated) · คีย์เดียวกันแต่จำนวนคนต่าง ⇒ ไม่จองเพิ่ม", async () => {
      const f = need();
      const before = await bookingsOf(f.acc.A);
      const path = `/agent/${f.SA}/book/${f.dep.R7}`;
      const aq = await act("agentPortalQuoteAction", "own", { shop: f.SA, departureId: f.dep.R7, pax: adult(2) }, path);
      const key = fk();
      const inp = { shop: f.SA, departureId: f.dep.R7, pax: adult(2), booker: BOOKER, expectedRemitSatang: aq.expectedRemitSatang, formKey: key };
      const rs = await Promise.all(Array.from({ length: 6 }, () => act("agentPortalBookAction", "own", inp, path)));
      const again = await act("agentPortalBookAction", "own", inp, path);
      const codes = [...new Set([...rs, again].filter((r) => r.ok === true).map((r) => String(r.code)))];
      eq([codes.length, again.ok, again.duplicated], [1, true, true], `ผล ${fmt([...rs, again].map((r) => [r.ok, r.code ?? r.reason]))}`);
      const diff = await act("agentPortalBookAction", "own", { ...inp, pax: adult(3) }, path);
      ok(diff.ok !== true, `จำนวนต่างด้วยคีย์เดิมต้องไม่จอง ${fmt(diff)}`);
      eq(await bookingsOf(f.acc.A), before + 1, "จำนวนการจอง");
    });
    await st("H-7", "[http] ราคาเปลี่ยนระหว่างกรอก: ดูราคา → ร้านตั้งราคาเฉพาะรอบ → ยืนยันด้วยยอดเดิม ⇒ PRICE_CHANGED + ใบเสนอราคาใหม่ (ไม่จอง · ที่ยังถือ) → ยืนยันอีกครั้งด้วยยอดใหม่ ⇒ CONFIRMED ยอด = ใบใหม่ · การจองเดียว", async () => {
      const f = need();
      const before = await bookingsOf(f.acc.A);
      const path = `/agent/${f.SA}/book/${f.dep.R8}`;
      const old = await act("agentPortalQuoteAction", "own", { shop: f.SA, departureId: f.dep.R8, pax: adult(2) }, path);
      await ins("TripPrice", { id: rid("prd"), tenantId: f.tA, unitId: f.uA, productId: f.prod.R.id, optionId: null, paxTypeId: PT.R.adult, cabinTypeId: null, seasonId: null, departureId: f.dep.R8, currency: "THB", amountMinor: 385_000, weekdayMask: null, priority: 0 });
      const key = fk();
      const inp = { shop: f.SA, departureId: f.dep.R8, pax: adult(2), booker: BOOKER, expectedRemitSatang: old.expectedRemitSatang, formKey: key };
      const r1 = await act("agentPortalBookAction", "own", inp, path);
      ok(r1.ok === false && r1.code === "PRICE_CHANGED" && typeof r1.holdId === "string" && R(r1.quote).ok === true, `ต้อง PRICE_CHANGED + hold + ใบใหม่ ${fmt(r1)}`);
      const nq = R(r1.quote); ok(nq.expectedRemitSatang !== old.expectedRemitSatang, "ใบใหม่ไม่เปลี่ยน");
      eq(await bookingsOf(f.acc.A), before, "จองไปแล้วทั้งที่ราคาเปลี่ยน");
      const r2 = await act("agentPortalConfirmAction", "own", { shop: f.SA, holdId: r1.holdId, pax: adult(2), booker: BOOKER, expectedRemitSatang: nq.expectedRemitSatang, formKey: key }, path);
      ok(r2.ok === true && r2.status === "CONFIRMED" && r2.remitSatang === nq.expectedRemitSatang, `ยืนยันด้วยราคาใหม่ ${fmt(r2)}`);
      eq(await bookingsOf(f.acc.A), before + 1, "การจองเดียว");
    });
    await st("H-8", "[http] หมดที่ / ถือ: ถือเกินที่ว่าง ⇒ ผลล้มรหัสที่จอแปลได้ (ไม่ใช่ข้อความกลาง) ไม่มี hold · ถือ 2 ที่ ⇒ HELD + เวลาหมด · คีย์เดิมซ้ำ = hold เดิม · ปล่อยที่ ⇒ ok · ต้องขอก่อน ⇒ REQUESTED", async () => {
      const f = need();
      const FM = R(await import(pathToFileURL(join(ROOT, `${APP}/_ui/portal-fail.ts`)).href));
      const holds = async () => num((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripHold" WHERE "agentAccountId" = $1 AND status = 'ACTIVE'`, [f.acc.A]))[0]?.n);
      const h0 = await holds();
      const over = await act("agentPortalHoldAction", "own", { shop: f.SA, departureId: f.dep.R2b, qty: 5, formKey: fk() });
      ok(over.ok === false && ["SOLD_OUT", "QUOTA"].includes((FM.failKey as (r: Rec) => string)(over)), `เกินที่ว่างต้องได้ข้อความ "ที่ไม่พอ/โควตาไม่พอ" ${fmt(over)}`);
      eq(await holds(), h0, "มี hold ค้างจากคำขอที่ล้ม");
      const key = fk();
      const h1 = await act("agentPortalHoldAction", "own", { shop: f.SA, departureId: f.dep.R2b, qty: 2, formKey: key });
      const h2 = await act("agentPortalHoldAction", "own", { shop: f.SA, departureId: f.dep.R2b, qty: 2, formKey: key });
      ok(h1.ok === true && h1.status === "HELD" && typeof h1.expiresAt === "string" && h2.holdId === h1.holdId, `ถือ ${fmt([h1, h2])}`);
      eq(await holds(), h0 + 1, "ถือซ้ำ");
      ok((await act("agentPortalReleaseAction", "own", { shop: f.SA, holdId: h1.holdId })).ok === true, "ปล่อย");
      const rq = await act("agentPortalHoldAction", "own", { shop: f.SA, departureId: f.dep.Q8, qty: 1, formKey: fk() });
      ok(rq.ok === true && rq.requested === true, `ต้องขอก่อน ${fmt(rq)}`);
    });
    await st("H-9", "[http] ฝ่ายบัญชีจองไม่ได้: หน้า ค แสดงเหตุ + ปุ่ม 'บทบาทของคุณจองไม่ได้' · action จอง/ถือ ⇒ FORBIDDEN ไม่มีการจอง/hold · ดูราคาได้ (canSell=false)", async () => {
      const f = need();
      const before = await bookingsOf(f.acc.A);
      const pg0 = text((await page(`/agent/${f.SA}/book/${f.dep.R2}?p=${f.prod.R.id}&d=${f.dates.d2}&k=${KEY()}`, "acct")).body);
      ok(/บทบาทฝ่ายบัญชีดูราคาได้ แต่จองไม่ได้/.test(pg0) && /บทบาทของคุณจองไม่ได้/.test(pg0), "จอ");
      const aq = await act("agentPortalQuoteAction", "acct", { shop: f.SA, departureId: f.dep.R2, pax: adult(1) });
      ok(aq.ok === true && aq.canSell === false, `ดูราคา ${fmt(aq)}`);
      const b = await act("agentPortalBookAction", "acct", { shop: f.SA, departureId: f.dep.R2, pax: adult(1), booker: BOOKER, expectedRemitSatang: aq.expectedRemitSatang, formKey: fk() });
      const h = await act("agentPortalHoldAction", "acct", { shop: f.SA, departureId: f.dep.R2, qty: 1, formKey: fk() });
      eq([b.code, h.code], ["FORBIDDEN", "FORBIDDEN"], "บทบาท");
      eq(await bookingsOf(f.acc.A), before, "มีการจอง");
    });
    await st("H-10", "[http] ข้ามร้านผ่าน URL/POST: ผู้ใช้สมาชิกสองร้าน · หน้า /agent/<A>/book/<รอบของ B> = 404 · action ด้วย shop=A + รอบ/hold ของ B ⇒ NOT_FOUND · ร้านที่ไม่ใช่สมาชิก ⇒ 404/NOT_FOUND · ตัวบวก: ร้าน B ด้วย shop=B ใช้ได้", async () => {
      const f = need();
      eq((await page(`/agent/${f.SA}/book/${f.dep.B2}?p=${f.prod.B.id}&d=${f.dates.d2}`)).status, 404, "หน้า ค ข้ามร้าน");
      eq((await page(`/agent/${f.SA}/book?p=${f.prod.B.id}`)).status, 404, "หน้า ข ข้ามร้าน");
      const pb = adult(1, "B");
      const x1 = await act("agentPortalQuoteAction", "own", { shop: f.SA, departureId: f.dep.B2, pax: pb });
      const x2 = await act("agentPortalHoldAction", "own", { shop: f.SA, departureId: f.dep.B2, qty: 1, formKey: fk() });
      const hB = await act("agentPortalHoldAction", "own", { shop: f.SB, departureId: f.dep.B2, qty: 1, formKey: fk() });
      ok(hB.ok === true, `ตัวบวกร้าน B ${fmt(hB)}`);
      const x3 = await act("agentPortalReleaseAction", "own", { shop: f.SA, holdId: hB.holdId });
      const x4 = await act("agentPortalBookAction", "own", { shop: f.SA, departureId: f.dep.B2, pax: pb, booker: BOOKER, expectedRemitSatang: 1, formKey: fk() });
      eq([x1.code, x2.code, x3.code, x4.code], ["NOT_FOUND", "NOT_FOUND", "NOT_FOUND", "NOT_FOUND"], "ข้ามร้าน");
      eq((await act("agentPortalHoldAction", "sal", { shop: f.SB, departureId: f.dep.B2, qty: 1, formKey: fk() })).code, "NOT_FOUND", "ไม่ใช่สมาชิกร้าน B");
      eq((await page(`/agent/${f.SB}`, "sal")).status, 404, "หน้าร้านที่ไม่ใช่สมาชิก");
      ok((await act("agentPortalReleaseAction", "own", { shop: f.SB, holdId: hB.holdId })).ok === true, "ปล่อยตัวบวก");
    });
    await st("H-11", "[http] action ไม่รับค่าควบคุมจากลูกข่าย: ใส่ now/deps/scope/channel/agentAccountId ในคำขอ ⇒ ถูกตัดทิ้ง (การจองช่องทาง AGENT_PORTAL ของบัญชีตัวเอง) · คีย์ฟอร์มผิดรูป/ยอดติดลบ/ไม่มีชื่อลูกค้า ⇒ VALIDATION ไม่มี hold", async () => {
      const f = need();
      const holds0 = num((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripHold" WHERE "agentAccountId" = $1`, [f.acc.A]))[0]?.n);
      for (const bad of [{ formKey: "short" }, { expectedRemitSatang: -1 }, { booker: { name: " " } }]) {
        const r = await act("agentPortalBookAction", "own", { shop: f.SA, departureId: f.dep.P6, pax: adult(1, "P"), booker: BOOKER, expectedRemitSatang: 1, formKey: fk(), ...bad });
        eq(r.code, "VALIDATION", `อินพุตเสีย ${fmt(bad)}`);
      }
      eq(num((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripHold" WHERE "agentAccountId" = $1`, [f.acc.A]))[0]?.n), holds0, "มี hold จากอินพุตเสีย");
      const aq = await act("agentPortalQuoteAction", "own", { shop: f.SA, departureId: f.dep.P6, pax: adult(1, "P") });
      const b = await act("agentPortalBookAction", "own", { shop: f.SA, departureId: f.dep.P6, pax: adult(1, "P"), booker: BOOKER, expectedRemitSatang: aq.expectedRemitSatang, formKey: fk(), now: "2020-01-01T00:00:00Z", deps: {}, scope: { tenantId: f.tB }, channel: "WEB", agentAccountId: f.acc.B });
      ok(b.ok === true, `จอง ${fmt(b)}`);
      const row = (await q<Rec>(`SELECT channel, "agentAccountId" FROM "TripBooking" WHERE code = $1 AND "tenantId" = $2`, [b.code, f.tA]))[0];
      eq([row?.channel, row?.agentAccountId], ["AGENT_PORTAL", f.acc.A], "ช่องทาง/บัญชี");
    });
    await st("H-12", "[http] บัญชีถูกระงับระหว่างใช้งาน: หน้าถัดไป (สรุป/จอง/ค) = 404 'เปิดหน้านี้ไม่ได้' · action จอง ⇒ NOT_FOUND · ส่งคำขอเดิมที่สำเร็จแล้วซ้ำ ⇒ ผลเดิม (D5) · คืนสถานะแล้วกลับมาใช้ได้", async () => {
      const f = need();
      const path = `/agent/${f.SA}/book/${f.dep.P8}`;
      const aq = await act("agentPortalQuoteAction", "own", { shop: f.SA, departureId: f.dep.P8, pax: adult(1, "P") }, path);
      const inp = { shop: f.SA, departureId: f.dep.P8, pax: adult(1, "P"), booker: BOOKER, expectedRemitSatang: aq.expectedRemitSatang, formKey: fk() };
      const b0 = await act("agentPortalBookAction", "own", inp, path); ok(b0.ok === true, `ก่อนระงับ ${fmt(b0)}`);
      await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED' WHERE id = $1`, [f.acc.A]);
      try {
        const sts = [await page(`/agent/${f.SA}`), await page(`/agent/${f.SA}/book`), await page(`${path}?p=${f.prod.P.id}&d=${f.dates.d8}`)];
        eq(sts.map((r) => r.status), [404, 404, 404], "หน้า");
        ok(/เปิดหน้านี้ไม่ได้/.test(sts[0].body), "จอไม่พบเดียวกับ A1.2b"); // not-found ของ A1.2b (สตรีมใน payload)
        eq((await act("agentPortalBookAction", "own", { ...inp, formKey: fk() }, path)).code, "NOT_FOUND", "จองใหม่");
        const rep = await act("agentPortalBookAction", "own", inp, path);
        eq([rep.ok, rep.code, rep.duplicated], [true, b0.code, true], "ผลเดิม");
      } finally { await q(`UPDATE "AgentAccount" SET status = 'ACTIVE' WHERE id = $1`, [f.acc.A]); }
      eq((await page(`/agent/${f.SA}`)).status, 200, "คืนสถานะ");
    });
    await st("H-13", "[http] ง ผลลิงก์ของฉัน: ตัวเลขบนจอ = portalLinkResults · ไม่มีสวิตช์ตั้งค่าลิงก์ · ไม่มีชื่อลูกค้า · ช่วง 90 วันข้างหน้าใช้ได้", async () => {
      const f = need();
      const lr = await svc("portalLinkResults", "own", { from: ymdBkk(Date.now() - 30 * DAY), to: f.dates.today }); ok(lr.ok === true, `portalLinkResults ${fmt(lr)}`);
      const r = await page(`/agent/${f.SA}/links`); eq(r.status, 200, "สถานะ"); const tx = text(r.body);
      ok(/ลิงก์ขายของฉัน/.test(tx), "หัวจอ");
      for (const l of A(lr.links)) ok(tx.includes(String(l.code)) && tx.includes(`${num(l.views)} ครั้ง`) && tx.includes(formatBaht(num(l.dueSatang), { decimals: true })), `ลิงก์ ${String(l.code)}`);
      ok(A(lr.links).length >= 1, "ฟิกซ์เจอร์ไม่มีลิงก์");
      ok(!/type="checkbox"|role="switch"/.test(r.body) && !/Jonas|Weber/.test(r.body), "สวิตช์/ชื่อลูกค้า");
      eq((await page(`/agent/${f.SA}/links?r=next`)).status, 200, "ช่วงถัดไป");
    });
    await st("H-14", "[http] อังกฤษครบ: คุกกี้ LOCALE=en ⇒ ก/ข/ค/ง เป็นอังกฤษ (ไม่มีข้อความไทยของพอร์ทัล) · ไม่มีลิงก์ไป /app ในทุกหน้า", async () => {
      const f = need();
      const paths = [`/agent/${f.SA}`, `/agent/${f.SA}/book`, `/agent/${f.SA}/book?p=${f.prod.R.id}&d=${f.dates.d2}`, `/agent/${f.SA}/book/${f.dep.R2}?p=${f.prod.R.id}&d=${f.dates.d2}&k=${KEY()}`, `/agent/${f.SA}/links`];
      const expect = ["Summary", "Book for a customer", "I earn 15%", "Confirm booking", "My sales links"];
      const thaiPortal = Object.entries(TH).filter(([k]) => k.startsWith("portal.") && !/\{/.test(TH[k]) && TH[k].length >= 12).map(([, v]) => v);
      for (const [i, p] of paths.entries()) {
        const r = await page(p, "own", "en"); eq(r.status, 200, `สถานะ ${p}`);
        const tx = text(r.body);
        ok(tx.includes(expect[i]), `${p}: ไม่พบ "${expect[i]}"`);
        const leak = thaiPortal.filter((s) => tx.includes(s)); eq(leak.slice(0, 3), [], `${p}: ข้อความไทยรั่ว`);
        ok(!/href="\/app(\/|")/.test(r.body), `${p}: ลิงก์ /app`);
      }
    });

    // ═══════════════ W. เดินผ่านจอจริงบนเบราว์เซอร์ ═══════════════
    console.log("\n── W: เบราว์เซอร์ (จอจริง) ──");
    const PW = "/root/smilewatchshop-ops/tools/node_modules/playwright-core/index.js", CHROME = "/root/.cache/ms-playwright/chromium-1140/chrome-linux/chrome";
    type PPage = {
      goto: (u: string, o?: unknown) => Promise<unknown>; goBack: (o?: unknown) => Promise<unknown>; goForward: (o?: unknown) => Promise<unknown>;
      waitForSelector: (s: string, o?: unknown) => Promise<unknown>; waitForTimeout: (n: number) => Promise<void>; waitForFunction: (f: string, a?: unknown, o?: unknown) => Promise<unknown>;
      locator: (s: string) => { nth: (i: number) => { click: () => Promise<void>; fill: (v: string) => Promise<void>; dblclick: () => Promise<void>; isDisabled: () => Promise<boolean>; textContent: () => Promise<string | null> }; first: () => { click: () => Promise<void>; fill: (v: string) => Promise<void>; dblclick: () => Promise<void>; isDisabled: () => Promise<boolean>; textContent: () => Promise<string | null> }; count: () => Promise<number> };
      evaluate: (f: string) => Promise<unknown>; close: () => Promise<void>;
    };
    let browser: Rec | null = null, proxy: import("node:http").Server | null = null;
    const PROXY_PORT = 3296;
    const openPage = async (tag: string, locale = "th"): Promise<PPage> => {
      const f = need();
      if (!existsSync(PW) || !existsSync(CHROME)) throw new Skip("ไม่มี playwright-core/chromium ในเครื่อง");
      if (!browser) {
        const http = await import("node:http");
        const b = new URL(BASE_URL);
        proxy = http.createServer((ri, ro) => {
          const h: Record<string, unknown> = { ...ri.headers, host: HTTP_HOST(), "x-real-ip": `2001:db8:${hex(2)}::${(randomBytes(1)[0] % 250) + 1}` };
          delete h["accept-encoding"];
          if (h.origin) h.origin = HTTP_ORIGIN();
          const o = http.request({ host: b.hostname, port: b.port || 80, path: ri.url, method: ri.method, headers: h as Record<string, string> }, (rs) => {
            const hh = { ...rs.headers };
            if (typeof hh.location === "string") hh.location = hh.location.replace(HTTP_ORIGIN(), `http://127.0.0.1:${PROXY_PORT}`);
            ro.writeHead(rs.statusCode ?? 502, hh); rs.pipe(ro);
          });
          o.on("error", () => { ro.writeHead(502); ro.end(); });
          ri.pipe(o);
        });
        await new Promise<void>((r) => proxy!.listen(PROXY_PORT, "127.0.0.1", r));
        const pw = R(await import(PW));
        browser = R(await (R(pw.chromium ?? R(pw.default).chromium).launch as (o: unknown) => Promise<unknown>)({ executablePath: CHROME }));
      }
      const ctx = R(await (browser.newContext as (o: unknown) => Promise<unknown>)({ viewport: { width: 390, height: 844 }, locale: "th-TH" }));
      const url = `http://127.0.0.1:${PROXY_PORT}`;
      await (ctx.addCookies as (c: unknown) => Promise<void>)([{ name: "LOCALE", value: locale, url }, { name: f.cookieName, value: f.tok[tag], url }]);
      return (await (ctx.newPage as () => Promise<unknown>)()) as PPage;
    };
    const browse = (p: PPage, path: string) => p.goto(`http://127.0.0.1:${PROXY_PORT}${path}`, { waitUntil: "networkidle" });
    const formPath = (k: string, dep: string, d: string) => `/agent/${fx!.SA}/book/${fx!.dep[dep]}?p=${fx!.prod[k].id}&d=${d}`;
    /** รอให้ใบสรุปราคาบนจอแสดงยอดส่งร้านตามที่คาด (ราคาสดคิดใหม่หลังเปลี่ยนจำนวนคน) */
    const waitRemit = (p: PPage, txt: string) => p.waitForFunction(`[...document.querySelectorAll(".ln.tt .v")].some((e) => e.textContent.trim() === ${JSON.stringify(txt)})`, undefined, { timeout: 30_000 });
    const lineVal = async (p: PPage, label: string) => String(await p.evaluate(`[...document.querySelectorAll(".ln")].find((e) => e.querySelector(".k")?.textContent.trim() === ${JSON.stringify(label)})?.querySelector(".v")?.textContent.trim() ?? ""`));
    const money2 = (v: unknown) => formatBaht(num(v), { decimals: true });
    const countB = async () => bookingsOf(fx!.acc.A);
    let INFO_W7 = "";
    /** รอผลของการกดยืนยัน: สำเร็จ (.stbox) — ผลล้มบนจอ ⇒ โยนพร้อมข้อความที่จอแสดง */
    const waitDone = async (p: PPage) => {
      await p.waitForSelector(".stbox h1, .note.dg, section.chg", { timeout: 60_000 });
      const okd = await p.evaluate(`!!document.querySelector(".stbox h1")`);
      if (!okd) throw new AssertFail(`จอแสดงผลล้ม: ${String(await p.evaluate(`[...document.querySelectorAll(".note.dg, section.chg, .errl")].map((e) => e.textContent).join(" | ")`)).slice(0, 200)}`);
    };
    // ORACLE-EDIT A2.2b (มติ Q2): จองสำเร็จแบบไม่มีคำเตือน/ไม่ซ้ำ ⇒ หน้าผลพาไป /bookings/<รหัส> (router.replace) · มีคำเตือนหรือซ้ำ ⇒ คงหน้าผล
    //   waitBooked รอปลายทางใดก็ได้โดยไม่พึ่งจังหวะจับหน้าผล · คืนรหัส + ทางที่ไป · ผลล้ม ⇒ โยนแบบ waitDone
    const A22B = existsSync(join(ROOT, `${APP}/[shop]/bookings/[code]/page.tsx`));
    const waitBooked = async (p: PPage): Promise<{ code: string; via: "detail" | "result" }> => {
      for (let i = 0; i < 400; i++) {
        const path = String(await p.evaluate("location.pathname"));
        const m = /\/bookings\/([^/?#]+)$/.exec(path);
        if (m) {
          const code = decodeURIComponent(m[1]);
          for (let j = 0; j < 100 && !String(await p.evaluate("document.body.innerText")).includes(code); j++) await p.waitForTimeout(200);
          return { code, via: "detail" };
        }
        if (await p.evaluate(`!!document.querySelector(".stbox h1")`)) {
          const code = String(await p.evaluate(`[...document.querySelectorAll(".ln")].find((e) => e.querySelector(".k")?.textContent.trim() === "รหัสการจอง")?.querySelector(".v")?.textContent.trim() ?? ""`));
          return { code, via: "result" };
        }
        await p.waitForTimeout(150); // กล่องราคาเปลี่ยนรอบก่อนอาจค้างระหว่างรอ ⇒ ไม่ตัดสินผลล้มกลางทาง
      }
      throw new AssertFail(`รอผลการจองเกิน 60 วินาที (ไม่ไปรายละเอียด/ไม่มีหน้าผล): ${String(await p.evaluate(`[...document.querySelectorAll(".note.dg, section.chg, .errl")].map((e) => e.textContent).join(" | ")`)).slice(0, 200)}`);
    };
    /** ยอดเงินบนจอปัจจุบัน (หน้าผลหรือรายละเอียด) ตรงจำนวนสตางค์ (มี/ไม่มีทศนิยม) */
    const shownMoney = async (p: PPage, satang: unknown) => { const tx = String(await p.evaluate("document.body.innerText")); return tx.includes(money2(satang)) || tx.includes(formatBaht(num(satang))); };

    await st("W-1", "[browser] จองครบวงบนจอ: เลือกผู้ใหญ่ 2 + เด็ก 1 (ประเภทจากบริการ) → ใบสรุปราคาบนจอ (เก็บลูกค้า/ส่งร้าน/ฉันได้/หลังจองเหลือ) = portalQuote → กรอกชื่อ → ดับเบิลคลิกยืนยัน ⇒ จองสำเร็จ 1 รายการ · ส่งร้าน = TripBooking.netToShop = Σ สมุด · ย้อนกลับ-ไปหน้าเดิมแล้วกดใหม่ ⇒ ผลเดิม ไม่จองซ้ำ", async () => {
      const f = need();
      const pax = [{ paxTypeId: PT.R.adult, qty: 2 }, { paxTypeId: PT.R.child, qty: 1 }];
      const sq = await svc("portalQuote", "own", { departureId: f.dep.R6, pax }); ok(sq.ok === true, `portalQuote ${fmt(sq)}`);
      const n = R(sq.numbers);
      const p = await openPage("own");
      try {
        // เข้าทางจริง: หน้าที่ว่าง → แตะการ์ดรอบ (ประวัติของ router มีหน้าก่อนหน้าให้ย้อนกลับ)
        await browse(p, `/agent/${f.SA}/book?p=${f.prod.R.id}&d=${f.dates.d6}`);
        await p.evaluate(`document.querySelector('a.mcd[href*="${f.dep.R6}"]').click()`);
        await p.waitForSelector(".ln.tt", { timeout: 30_000 });
        await p.evaluate(`document.querySelectorAll(".stp")[0].querySelectorAll(".cnt button")[1].click()`);
        await p.waitForTimeout(150);
        await p.evaluate(`document.querySelectorAll(".stp")[1].querySelectorAll(".cnt button")[1].click()`);
        await waitRemit(p, money2(n.remitToShopSatang));
        eq([await lineVal(p, "เก็บจากลูกค้า"), await lineVal(p, "ส่งร้าน"), await lineVal(p, "ฉันได้"), await lineVal(p, "หลังจองเหลือ")],
          [money2(n.collectFromCustomerSatang), money2(n.remitToShopSatang), money2(n.agentEarnsSatang), money2(n.creditLeftAfterSatang)], "ตัวเลขบนจอ = portalQuote");
        await p.locator(".fld2 input").first().fill("Jonas Weber");
        const before = await countB();
        const formUrl = String(await p.evaluate("location.href")); // ORACLE-EDIT A2.2b: ฟอร์มเดิม (คีย์ ?k= เดิม) สำหรับส่งซ้ำ
        await p.locator(".bb .inbtn").first().dblclick();
        const r1 = await waitBooked(p); const code = r1.code;
        // ดับเบิลคลิก: คำขอที่สองได้ "ผลเดิม" ⇒ คงหน้าผลได้ (มติ: ซ้ำ ⇒ คงหน้าผล) — ปลายทางไหนก็ได้ แต่ต้องเป็นการจองเดียว (ตรวจล่าง)
        ok(code, `ผล ${fmt(r1)}`);
        const row = (await q<Rec>(`SELECT id, "netToShopSatang" FROM "TripBooking" WHERE code = $1 AND "tenantId" = $2`, [code, f.tA]))[0];
        const led = num((await q<{ s: number }>(`SELECT COALESCE(sum("amountSatang"),0)::bigint AS s FROM "AgentLedgerEntry" WHERE "bookingId" = $1`, [row?.id]))[0]?.s);
        eq([num(row?.netToShopSatang), led, await shownMoney(p, n.remitToShopSatang)], [num(n.remitToShopSatang), num(n.remitToShopSatang), true], "ส่งร้าน = ฐาน = สมุด = จอ");
        eq(await countB(), before + 1, "ดับเบิลคลิกจองซ้ำ");
        // ORACLE-EDIT A2.2b: หน้าผลถูกแทนด้วยรายละเอียด (router.replace) ⇒ ย้อนกลับไปไม่ถึงฟอร์มเดิม · เปิดฟอร์มเดิมด้วย URL ที่มีคีย์เดิม แล้วส่งข้อมูลเดิมซ้ำ ⇒ ต้องได้ผลเดิม ไม่จองซ้ำ
        await p.goto(formUrl, { waitUntil: "networkidle" });
        await p.waitForSelector(".ln.tt", { timeout: 30_000 });
        await p.evaluate(`document.querySelectorAll(".stp")[0].querySelectorAll(".cnt button")[1].click()`);
        await p.waitForTimeout(150);
        await p.evaluate(`document.querySelectorAll(".stp")[1].querySelectorAll(".cnt button")[1].click()`);
        await waitRemit(p, money2(n.remitToShopSatang));
        await p.locator(".fld2 input").first().fill("Jonas Weber");
        await p.locator(".bb .inbtn").first().click();
        const r2 = await waitBooked(p);
        const again = String(await p.evaluate("document.querySelector('.agp').textContent"));
        ok(r2.via === "result" && r2.code === code && again.includes(code) && /ไม่ได้จองซ้ำ/.test(again), `ส่งซ้ำด้วยคีย์เดิมต้องได้ผลเดิม (คงหน้าผล): ${fmt(r2)} ${again.slice(0, 200)}`);
        eq(await countB(), before + 1, "ย้อนกลับแล้วจองซ้ำ");
      } finally { await p.close(); }
    });
    await st("W-2", "[browser] ราคาเปลี่ยนระหว่างกรอก: เปิดฟอร์ม (ใบสรุปราคาเดิม) → ร้านตั้งราคาใหม่ → กดยืนยัน ⇒ กล่อง 'ราคาเปลี่ยน' แสดงราคาใหม่ = portalQuote ใหม่ · ไม่มีการจอง → 'ยืนยันด้วยราคาใหม่' ⇒ สำเร็จ ยอดส่งร้าน = ราคาใหม่ · การจองเดียว", async () => {
      const f = need();
      const pax = adult(1, "P");
      const p = await openPage("own");
      try {
        await browse(p, formPath("P", "P5", f.dates.d5));
        const old = await svc("portalQuote", "own", { departureId: f.dep.P5, pax });
        await waitRemit(p, money2(R(old.numbers).remitToShopSatang));
        await ins("TripPrice", { id: rid("prd"), tenantId: f.tA, unitId: f.uA, productId: f.prod.P.id, optionId: null, paxTypeId: PT.P.adult, cabinTypeId: null, seasonId: null, departureId: f.dep.P5, currency: "THB", amountMinor: 320_000, weekdayMask: null, priority: 0 });
        const nq = await svc("portalQuote", "own", { departureId: f.dep.P5, pax }); const nn = R(nq.numbers);
        ok(nn.remitToShopSatang !== R(old.numbers).remitToShopSatang, "ราคาไม่เปลี่ยน");
        await p.locator(".fld2 input").first().fill("Jonas Weber");
        const before = await countB();
        await p.locator(".bb .inbtn").first().click();
        await p.waitForSelector("section.chg", { timeout: 60_000 });
        eq(await countB(), before, "จองไปทั้งที่ราคาเปลี่ยน");
        await waitRemit(p, money2(nn.remitToShopSatang));
        eq(String(await p.evaluate(`document.querySelector(".bb .inbtn").textContent.trim()`)), "ยืนยันด้วยราคาใหม่", "ปุ่ม");
        await p.locator(".bb .inbtn").first().click();
        const rb = await waitBooked(p); // ORACLE-EDIT A2.2b: ไปหน้ารายละเอียด (หรือคงหน้าผลถ้ามีคำเตือน)
        const row = (await q<Rec>(`SELECT "netToShopSatang" FROM "TripBooking" WHERE code = $1 AND "tenantId" = $2`, [rb.code, f.tA]))[0];
        eq([await shownMoney(p, nn.remitToShopSatang), num(row?.netToShopSatang)], [true, num(nn.remitToShopSatang)], "ยอดส่งร้าน (จอ · ฐาน) = ราคาใหม่");
        eq(await countB(), before + 1, "การจองเดียว");
      } finally { await p.close(); }
    });
    await st("W-3", "[browser] วงเงินไม่พอ: ร้านลดวงเงินจนเหลือ ฿1,000 → ใบสรุปราคาบนจอเตือน 'วงเงินไม่พอ' · กดยืนยัน ⇒ ข้อความวงเงินไม่พอ + ที่ยังถือ + ปุ่มปล่อยที่ · ไม่มีการจอง · กดปล่อยที่ ⇒ ไม่มีที่ค้าง", async () => {
      const f = need();
      const home = R(R(await svc("portalHome", "own", {})).money);
      const lim = num(home.creditLimitSatang), left = num(home.creditLeftSatang);
      await setAgencyA("agency.money.creditLimit", lim - left + 100_000);
      const holds = async () => num((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripHold" WHERE "agentAccountId" = $1 AND status = 'ACTIVE'`, [f.acc.A]))[0]?.n);
      const p = await openPage("own");
      try {
        await browse(p, formPath("P", "P6", f.dates.d6));
        await p.waitForSelector(".ln.tt", { timeout: 30_000 });
        await p.waitForFunction(`document.querySelector('.agp').textContent.includes("หลังจองจะเกินวงเงินที่เหลือ")`, undefined, { timeout: 30_000 });
        await p.locator(".fld2 input").first().fill("Jonas Weber");
        const b0 = await countB(), h0 = await holds();
        await p.locator(".bb .inbtn").first().click();
        await p.waitForFunction(`document.querySelector('.agp').textContent.includes("วงเงินไม่พอสำหรับการจองนี้ — ชำระยอดค้าง")`, undefined, { timeout: 60_000 });
        ok(/ปล่อยที่แล้วเริ่มใหม่/.test(String(await p.evaluate("document.querySelector('.agp').textContent"))), "ไม่มีปุ่มปล่อยที่");
        eq([await countB(), await holds()], [b0, h0 + 1], "ไม่จอง · ที่ยังถือ");
        await p.evaluate(`[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "ปล่อยที่แล้วเริ่มใหม่").click()`);
        await p.waitForFunction(`!document.querySelector('.agp').textContent.includes("ปล่อยที่แล้วเริ่มใหม่")`, undefined, { timeout: 60_000 });
        eq(await holds(), h0, "ปล่อยที่");
      } finally { await p.close(); await setAgencyA("agency.money.creditLimit", lim); }
    });
    await st("W-4", "[browser] ฝ่ายบัญชีบนจอ: ฟอร์มแสดงราคาได้ แต่ปุ่มยืนยันกดไม่ได้ + เหตุ · ไม่มีการจอง", async () => {
      const f = need();
      const p = await openPage("acct");
      try {
        await browse(p, formPath("R", "R5", f.dates.d5));
        await p.waitForSelector(".ln.tt", { timeout: 30_000 });
        ok(await p.locator(".bb .inbtn").first().isDisabled(), "ปุ่มกดได้");
        const tx = String(await p.evaluate("document.querySelector('.agp').textContent"));
        ok(/บทบาทของคุณจองไม่ได้/.test(tx) && /บทบาทฝ่ายบัญชีดูราคาได้/.test(tx), "เหตุ");
      } finally { await p.close(); }
    });
    // ═══ รอบแก้เดียว (ผู้ตรวจ + นักล่า) ═══
    const setPrice = (k: string, dep: string, amount: number, priority: number) => ins("TripPrice", { id: rid("prd"), tenantId: fx!.tA, unitId: fx!.uA, productId: fx!.prod[k].id, optionId: null, paxTypeId: PT[k].adult, cabinTypeId: null, seasonId: null, departureId: fx!.dep[dep], currency: "THB", amountMinor: amount, weekdayMask: null, priority });
    const screenNums = async (p: PPage) => [await lineVal(p, "เก็บจากลูกค้า"), await lineVal(p, "ส่งร้าน"), await lineVal(p, "ฉันได้"), await lineVal(p, "วงเงินเหลือตอนนี้"), await lineVal(p, "หลังจองเหลือ")];
    const svcNums = (n: Rec) => [money2(n.collectFromCustomerSatang), money2(n.remitToShopSatang), money2(n.agentEarnsSatang), money2(n.creditLeftSatang), money2(n.creditLeftAfterSatang)];
    const clickBtn = (p: PPage, label: string) => p.evaluate(`[...document.querySelectorAll("button")].find((b) => b.textContent.trim() === ${JSON.stringify(label)}).click()`);
    const bodyText = async (p: PPage) => String(await p.evaluate("document.querySelector('.agp').textContent"));
    await st("W-5", "[browser] (ก) ราคาเปลี่ยน → 'ยืนยันด้วยราคาใหม่' → วงเงินไม่พอ ⇒ ตัวเลขบนจอทุกบรรทัด (รวมวงเงินเหลือ/หลังจอง) = portalQuote สดล่าสุด ไม่ถอยกลับใบแรก · ไม่มีการจอง", async () => {
      const f = need();
      const pax = adult(1, "P");
      const home = R(R(await svc("portalHome", "own", {})).money);
      const lim = num(home.creditLimitSatang);
      const p = await openPage("own");
      try {
        await browse(p, formPath("P", "P2", f.dates.d2));
        const q0 = R(R(await svc("portalQuote", "own", { departureId: f.dep.P2, pax })).numbers);
        await waitRemit(p, money2(q0.remitToShopSatang));
        await setPrice("P", "P2", 330_000, 0);
        await p.locator(".fld2 input").first().fill("Jonas Weber");
        const b0 = await countB();
        await p.locator(".bb .inbtn").first().click();
        await p.waitForSelector("section.chg", { timeout: 60_000 });
        await setAgencyA("agency.money.creditLimit", lim - num(home.creditLeftSatang) + 100_000);
        await clickBtn(p, "ยืนยันด้วยราคาใหม่");
        await p.waitForFunction(`document.querySelector('.agp').textContent.includes("วงเงินไม่พอสำหรับการจองนี้ — ")`, undefined, { timeout: 60_000 });
        const fresh = R(R(await svc("portalQuote", "own", { departureId: f.dep.P2, pax })).numbers);
        eq(await screenNums(p), svcNums(fresh), "ตัวเลขบนจอ = ใบเสนอสดล่าสุด");
        ok(!(await p.evaluate(`!!document.querySelector("section.chg")`)), "ยังแสดงกล่องราคาเปลี่ยนของรอบก่อน");
        eq(await countB(), b0, "มีการจอง");
        await clickBtn(p, "ปล่อยที่แล้วเริ่มใหม่").catch(() => undefined);
        await p.waitForTimeout(1500);
      } finally { await p.close(); await setAgencyA("agency.money.creditLimit", lim); }
    });
    await st("W-6", "[browser] (ข) ราคาเปลี่ยนสองครั้งติดกัน ⇒ จอเห็นราคาล่าสุดทุกครั้ง (ไม่วน) แล้วจองได้ · ยอดส่งร้านในฐาน = ราคาล่าสุด · การจองเดียว", async () => {
      const f = need();
      const pax = adult(1, "P");
      const p = await openPage("own");
      try {
        await browse(p, formPath("P", "P3", f.dates.d3));
        const q0 = R(R(await svc("portalQuote", "own", { departureId: f.dep.P3, pax })).numbers);
        await waitRemit(p, money2(q0.remitToShopSatang));
        await p.locator(".fld2 input").first().fill("Jonas Weber");
        const b0 = await countB();
        await setPrice("P", "P3", 310_000, 0);
        await p.locator(".bb .inbtn").first().click();
        await p.waitForSelector("section.chg", { timeout: 60_000 });
        await q(`UPDATE "TripPrice" SET "amountMinor" = 340000, "updatedAt" = now() WHERE "departureId" = $1`, [f.dep.P3]); // ร้านเปลี่ยนราคาอีกครั้ง
        await clickBtn(p, "ยืนยันด้วยราคาใหม่");
        const q2 = R(R(await svc("portalQuote", "own", { departureId: f.dep.P3, pax })).numbers);
        await waitRemit(p, money2(q2.remitToShopSatang));
        await p.waitForSelector("section.chg", { timeout: 60_000 });
        await clickBtn(p, "ยืนยันด้วยราคาใหม่");
        // ORACLE-EDIT A2.2b: รอปลายทาง (รายละเอียด/หน้าผล) แทนการรอ .stbox — กล่องราคาเปลี่ยนรอบก่อนอาจยังค้างระหว่างรอ จึงไม่ใช้ waitDone
        let code = "";
        for (let i = 0; i < 400 && !code; i++) { const m = /\/bookings\/([^/?#]+)$/.exec(String(await p.evaluate("location.pathname"))); if (m) code = decodeURIComponent(m[1]); else if (await p.evaluate(`!!document.querySelector(".stbox h1")`)) code = String(await p.evaluate(`[...document.querySelectorAll(".ln")].find((e) => e.querySelector(".k")?.textContent.trim() === "รหัสการจอง")?.querySelector(".v")?.textContent.trim() ?? ""`)); else await p.waitForTimeout(150); }
        ok(code, "ไม่มีผลการจอง");
        const row = (await q<Rec>(`SELECT "netToShopSatang" FROM "TripBooking" WHERE code = $1 AND "tenantId" = $2`, [code, f.tA]))[0];
        eq([num(row?.netToShopSatang), await countB()], [num(q2.remitToShopSatang), b0 + 1], "ราคาล่าสุด · การจองเดียว");
      } finally { await p.close(); }
    });
    await st("W-7", "[browser] (ค) กดยืนยันแล้วรีเฟรชระหว่างรอ (URL มีคีย์ฟอร์ม) แล้วกรอกเดิมกดอีก ⇒ การจองเดียว · จอแสดงผลการจองเดิม (ไม่ได้จองซ้ำ) · คีย์ใน URL เท่าเดิมหลังรีเฟรช", async () => {
      const f = need();
      const p = await openPage("own");
      try {
        await browse(p, formPath("R", "R8", f.dates.d8));
        const url0 = String(await p.evaluate("location.href"));
        ok(/[?&]k=[A-Za-z0-9_-]{22}/.test(url0), `URL ไม่มีคีย์ ${url0}`);
        await p.waitForSelector(".ln.tt", { timeout: 30_000 });
        await p.locator(".fld2 input").first().fill("Jonas Weber");
        await p.waitForTimeout(800);
        const b0 = await countB();
        await p.locator(".bb .inbtn").first().click();
        await p.waitForTimeout(150);
        await p.goto(url0, { waitUntil: "networkidle" });
        eq(String(await p.evaluate("location.href")), url0, "รีเฟรชแล้วคีย์เปลี่ยน");
        await p.waitForTimeout(4000);
        await p.waitForSelector(".ln.tt", { timeout: 30_000 });
        await p.locator(".fld2 input").first().fill("Jonas Weber");
        await p.waitForTimeout(800);
        await p.locator(".bb .inbtn").first().click();
        await waitBooked(p); // ORACLE-EDIT A2.2b
        const tx = await bodyText(p);
        eq(await countB(), b0 + 1, "การจองเดียว");
        const firstWent = (await countB()) === b0 + 1 && /ไม่ได้จองซ้ำ/.test(tx);
        INFO_W7 = firstWent ? "คำขอแรกถึงเซิร์ฟเวอร์ ⇒ จอแสดงผลเดิม (duplicated)" : "คำขอแรกไม่ถึงเซิร์ฟเวอร์ (ถูกยกเลิกตอนรีเฟรช) ⇒ จองครั้งเดียวจากการกดหลัง";
      } finally { await p.close(); }
    });
    await st("W-8", "[browser] (ง) หลังจองสำเร็จ แตะรอบเดิมจากหน้าที่ว่าง ⇒ ฟอร์มใหม่ (คีย์ใหม่ · ไม่ใช่หน้าผล) จองเพิ่มได้ (ตั้งใจ) · ปุ่ม 'จองรายการใหม่' ⇒ คีย์ใหม่", async () => {
      const f = need();
      const p = await openPage("own");
      try {
        await browse(p, formPath("P", "P4", f.dates.d4));
        const url0 = String(await p.evaluate("location.href"));
        await p.waitForSelector(".ln.tt", { timeout: 30_000 });
        await p.locator(".fld2 input").first().fill("Jonas Weber");
        await p.waitForTimeout(800);
        await p.locator(".bb .inbtn").first().click();
        const rb = await waitBooked(p);
        // ORACLE-EDIT A2.2b: สำเร็จไม่มีคำเตือน ⇒ อยู่หน้ารายละเอียด (ไม่มีปุ่ม "จองรายการใหม่") ⇒ เปิดฟอร์มรอบเดิมใหม่จากลิงก์ ⇒ ต้องได้คีย์ใหม่
        if (rb.via === "result") await clickBtn(p, "จองรายการใหม่"); else await browse(p, formPath("P", "P4", f.dates.d4));
        await p.waitForSelector(".ln.tt", { timeout: 30_000 });
        const url1 = String(await p.evaluate("location.href"));
        await browse(p, `/agent/${f.SA}/book?p=${f.prod.P.id}&d=${f.dates.d4}`);
        await p.evaluate(`document.querySelector('a.mcd[href*="${f.dep.P4}"]').click()`);
        await p.waitForSelector(".ln.tt", { timeout: 30_000 });
        const url2 = String(await p.evaluate("location.href"));
        const kOf = (u: string) => /[?&]k=([A-Za-z0-9_-]{22})/.exec(u)?.[1] ?? "";
        ok(kOf(url0) && kOf(url1) && kOf(url2) && new Set([kOf(url0), kOf(url1), kOf(url2)]).size === 3, `คีย์ต้องใหม่ ${[url0, url1, url2].map(kOf)}`);
        ok(!(await p.evaluate(`!!document.querySelector(".stbox")`)), "ได้หน้าผลเดิมแทนฟอร์มใหม่");
      } finally { await p.close(); }
    });
    await st("W-9", "[browser] (จ) บัญชีกระเป๋าเงิน: หน้าสรุปเป็นการ์ด 'เงินในกระเป๋า' · ไม่มี 'ยอดต้องส่งร้าน'/แถบวงเงิน/ยอดติดลบ · ฟอร์มใช้คำว่ากระเป๋า (ไม่ใช่วงเงิน)", async () => {
      const f = need();
      await setAgencyA("agency.money.paymentMethod", "WALLET");
      const p = await openPage("own");
      try {
        await browse(p, `/agent/${f.SA}`);
        const tx = await bodyText(p);
        const sect = String(await p.evaluate(`document.querySelector("section.mcd")?.textContent ?? ""`));
        ok(/เงินในกระเป๋า/.test(sect) && !/ยอดต้องส่งร้าน/.test(tx) && !/ใช้วงเงิน/.test(tx) && !/จ่ายยอดค้าง/.test(tx) && !(await p.evaluate(`!!document.querySelector("meter")`)), `หน้าสรุป: ${sect.slice(0, 300)}`);
        // ยอดกระเป๋าติดลบ (บริการ) ⇒ ต้องมีข้อความให้เติมเงิน ไม่ใช่ตัวเลขลอย ๆ
        if (/[−-]฿/.test(sect)) ok(/เติมเงิน/.test(sect), `กระเป๋าติดลบไม่มีทางไปต่อ: ${sect.slice(0, 200)}`);
        await browse(p, formPath("P", "P5", f.dates.d5));
        await p.waitForSelector(".ln.tt", { timeout: 30_000 });
        await p.waitForTimeout(1000);
        const fx2 = await bodyText(p);
        ok(/เงินในกระเป๋า/.test(fx2) && !/วงเงิน/.test(fx2), `ฟอร์ม: ${fx2.slice(0, 300)}`);
      } finally { await p.close(); await setAgencyA("agency.money.paymentMethod", "CREDIT"); }
    });
    await st("W-10", "[browser] (ฉ) PAY_NOW: จองบนจอ ⇒ 'รอร้านรับยอดส่ง' · หน้าสรุป 'ต้องทำ' แสดงเป็นรอโอน (ไม่มีปุ่มปล่อยที่ในแถวนั้น) · ฟอร์มไม่ใช้คำว่าวงเงิน", async () => {
      const f = need();
      await setAgencyA("agency.money.paymentMethod", "PAY_NOW");
      const p = await openPage("own");
      try {
        await browse(p, formPath("P", "P6", f.dates.d6));
        await p.waitForSelector(".ln.tt", { timeout: 30_000 });
        await p.waitForTimeout(1000);
        ok(!/วงเงิน/.test(await bodyText(p)), "ฟอร์มยังใช้คำว่าวงเงิน");
        await p.locator(".fld2 input").first().fill("Jonas Weber");
        await p.locator(".bb .inbtn").first().click();
        const rb = await waitBooked(p); // ORACLE-EDIT A2.2b: HOLD มีรหัส ⇒ ไปรายละเอียด
        const brow = (await q<Rec>(`SELECT status, "payMethod" FROM "TripBooking" WHERE code = $1 AND "tenantId" = $2`, [rb.code, f.tA]))[0];
        ok(/รอร้านรับยอดส่ง/.test(String(await p.evaluate("document.body.innerText"))) && brow?.status === "HOLD" && brow?.payMethod === "PAY_NOW", `ผล PAY_NOW ${fmt(brow)}`);
        await browse(p, `/agent/${f.SA}`);
        const rows = JSON.parse(String(await p.evaluate(`JSON.stringify([...document.querySelectorAll(".todo")].map((e) => ({ t: e.textContent, b: e.querySelectorAll("button").length })))`))) as { t: string; b: number }[];
        const pay = rows.filter((r) => /รอร้านรับยอดส่ง/.test(r.t));
        ok(pay.length >= 1 && pay.every((r) => r.b === 0 && /โอนให้ร้านภายใน/.test(r.t)), `แถวรอโอน ${fmt(rows)}`);
      } finally { await p.close(); await setAgencyA("agency.money.paymentMethod", "CREDIT"); }
    });
    await st("W-11", "[browser] (ช) เปลี่ยนจำนวนคนแล้วกดยืนยันทันที ⇒ ปุ่มปิดจนราคาของจำนวนใหม่มา · ไม่มีกล่อง 'ราคาเปลี่ยน' ปลอม · จองได้ยอดของจำนวนใหม่", async () => {
      const f = need();
      const p = await openPage("own");
      try {
        await browse(p, formPath("P", "P7", f.dates.d7));
        await p.waitForSelector(".ln.tt", { timeout: 30_000 });
        await p.locator(".fld2 input").first().fill("Jonas Weber");
        await p.waitForTimeout(800);
        await p.evaluate(`document.querySelectorAll(".stp")[0].querySelectorAll(".cnt button")[1].click(); document.querySelector(".bb .inbtn").click()`);
        const disabledNow = await p.evaluate(`document.querySelector(".bb .inbtn").disabled`);
        const q2 = R(R(await svc("portalQuote", "own", { departureId: f.dep.P7, pax: adult(2, "P") })).numbers);
        await waitRemit(p, money2(q2.remitToShopSatang));
        await p.waitForTimeout(500);
        ok(disabledNow === true && !(await p.evaluate(`!!document.querySelector("section.chg")`)) && !/ร้านเปลี่ยนราคา/.test(await bodyText(p)), "ปุ่มไม่ล็อก/มีกล่องราคาเปลี่ยนปลอม");
        await p.locator(".bb .inbtn").first().click();
        const rb = await waitBooked(p); // ORACLE-EDIT A2.2b
        const row = (await q<Rec>(`SELECT "netToShopSatang" FROM "TripBooking" WHERE code = $1 AND "tenantId" = $2`, [rb.code, f.tA]))[0];
        eq([await shownMoney(p, q2.remitToShopSatang), num(row?.netToShopSatang)], [true, num(q2.remitToShopSatang)], "ยอดของจำนวนใหม่ (จอ · ฐาน)");
      } finally { await p.close(); }
    });
    await st("W-12", "[browser] ORACLE-ADD A2.2b: จองสำเร็จแบบมีคำเตือนวงเงิน (WARN_ONLY · วงเงินเหลือน้อย) ⇒ คงหน้าผล · เห็นคำเตือน + วงเงินเหลือ (ติดลบ ตรงบริการ) + ปุ่ม 'ดูการจอง' ไปรายละเอียดของรหัสนั้น · ส่งซ้ำด้วยคีย์เดิม ⇒ คงหน้าผล ข้อความผลเดิม ไม่จองซ้ำ + 'ดูการจอง' รหัสเดิม", async () => {
      const f = need(); const setA = setAgencyA as unknown as (k: string, v: unknown) => Promise<void>;
      const home = R(R(await svc("portalHome", "own", {})).money); const lim = num(home.creditLimitSatang), left = num(home.creditLeftSatang);
      await setA("agency.money.overLimitAction", "WARN_ONLY"); await setAgencyA("agency.money.creditLimit", lim - left + 100_000);
      const p = await openPage("own");
      try {
        await browse(p, formPath("P", "P8", f.dates.d8)); await p.waitForSelector(".ln.tt", { timeout: 30_000 });
        await p.locator(".fld2 input").first().fill("Jonas Weber"); await p.waitForTimeout(800);
        const formUrl = String(await p.evaluate("location.href")); const b0 = await countB();
        await p.locator(".bb .inbtn").first().click();
        const r1 = await waitBooked(p); const tx = String(await p.evaluate("document.querySelector('.agp').textContent"));
        const row = (await q<Rec>(`SELECT id, "netToShopSatang" FROM "TripBooking" WHERE code = $1 AND "tenantId" = $2`, [r1.code, f.tA]))[0];
        const after = R(R(await svc("portalHome", "own", {})).money).creditLeftSatang;
        const href = String(await p.evaluate(`[...document.querySelectorAll("a")].find((a) => a.textContent.trim() === "ดูการจอง")?.getAttribute("href") ?? ""`));
        eq([r1.via, /ใช้วงเงินเกินกำหนด/.test(tx), await shownMoney(p, after), num(after) < 0, decodeURIComponent(href.split("/bookings/")[1] ?? ""), !!row, await countB()], ["result", true, true, true, r1.code, true, b0 + 1], "คำเตือนวงเงิน");
        await p.goto(formUrl, { waitUntil: "networkidle" }); await p.waitForSelector(".ln.tt", { timeout: 30_000 });
        await p.locator(".fld2 input").first().fill("Jonas Weber"); await p.waitForTimeout(800);
        await p.locator(".bb .inbtn").first().click();
        const r2 = await waitBooked(p); const tx2 = String(await p.evaluate("document.querySelector('.agp').textContent"));
        const href2 = String(await p.evaluate(`[...document.querySelectorAll("a")].find((a) => a.textContent.trim() === "ดูการจอง")?.getAttribute("href") ?? ""`));
        eq([r2.via, r2.code, /ไม่ได้จองซ้ำ/.test(tx2), decodeURIComponent(href2.split("/bookings/")[1] ?? ""), await countB()], ["result", r1.code, true, r1.code, b0 + 1], "ส่งซ้ำ");
        await browse(p, href); ok(String(await p.evaluate("document.body.innerText")).includes(r1.code), "ปุ่มดูการจองไม่ไปรายละเอียดของรหัสนั้น");
      } finally { await p.close(); await setA("agency.money.overLimitAction", "BLOCK_NEW"); await setAgencyA("agency.money.creditLimit", 30_000_000); }
    });
    if (INFO_W7) console.log(`  ℹ️ W-7: ${INFO_W7}`);
    // ตัวแปรถูกตั้งในฟังก์ชันซ้อน — TS แคบชนิดเป็น null ที่นี่ จึงอ่านผ่านชนิดเต็ม
    const bw = browser as Rec | null, px = proxy as import("node:http").Server | null;
    if (bw) await (bw.close as () => Promise<void>)().catch(() => undefined);
    px?.close();

    exitCode = cks.some((c) => c.res === "FAIL") ? 1 : 0;
  } catch (e) {
    cks.push({ id: "FATAL", res: "FAIL", why: errMsg(e) }); console.log(`  ❌ [FATAL] ${errMsg(e)}`); exitCode = 1;
  } finally {
    await dropPortalFixture();
  }
  const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
  console.log(`\n===== QC TRIPS A2.1 รอบ b · จอมือถือพอร์ทัลเอเจนซี่ =====\nผ่าน ${by("PASS").length}/${cks.length} · พัง ${by("FAIL").length} · ข้าม ${by("SKIP").length}${BASE_URL ? "" : " (ไม่มี --base — [http] ไม่นับ)"}`);
  console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, base: BASE_URL || null, total: cks.length, passed: by("PASS").length, failed: by("FAIL"), skipped: by("SKIP") })}`);
  process.exit(exitCode);
}
