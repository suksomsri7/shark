// QC — TRIPS OQ126 · เลขอ้างอิงโอนซ้ำในรอบปกติ (ขยายกฎ T1.6b2 V1) — ชุดสั้นระดับเต็ม (ไฟล์เงิน)
// มติเจ้าของ (OQ126 = ปฏิเสธทุกกรณี): พนักงาน (STAFF) บันทึกรับเงินกลุ่มโอน (PROMPTPAY/TRANSFER) ด้วยเลขอ้างอิงที่ใบรับ RECEIVED ใดของร้านเดียวกันใช้แล้ว
//   ⇒ IDEMPOTENCY_CONFLICT · details.reason REFERENCE_ALREADY_USED (เหมือน V1) ทุกรอบ · คีย์เดิม replay ได้ (ตรวจ prior ก่อน) · ต่างร้านใช้ได้ · เลขว่าง/ไม่มีเลข/เงินสด/บัตร ไม่ถูกกระทบ
//   ยิงพร้อมกัน ⇒ สำเร็จหนึ่ง ปฏิเสธหนึ่ง (ล็อกเลขอ้างอิงชั้นก่อน 0 ตัวเดียวกับ V1) · ปฏิเสธแล้วไม่มีการเขียน · รอบที่ร้านยกเลิกเหมือนเดิม
// กลุ่มข้อ: PC ตัวควบคุม · R กฎเลขอ้างอิง · RC ยิงพร้อมกัน · CX รอบที่ร้านยกเลิก · UI ข้อความกล่องรับเงิน
// 🔴 แถวทดสอบอยู่ใต้ร้านชั่วคราว slug `trips-oq126-*` (ผู้ใช้ `trips-oq126-*@shark.local`) — ลบใน finally + กวาดค้างตอนเริ่ม + ตรวจหลังลบ
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-oq126.mts   (ห้าม timeout ครอบ · ห้าม kill กลางคัน)
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import * as FX from "./trips-fixture.mjs";

const LABEL = "qc-trips-oq126";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
(globalThis as unknown as Record<string, unknown>).AsyncLocalStorage ??= (await import("node:async_hooks")).AsyncLocalStorage;

// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "SKIP";
type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 280);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 300); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${res !== "PASS" && why ? ` — ${why}` : ""}`);
};
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  try { await fn(); record(id, name, "PASS", ""); } catch (e) { record(id, name, "FAIL", e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`); }
};
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const num = (v: unknown): number => Number(v);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const rid = (p: string) => `oq126qc_${p}_${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const SLUG = "trips-oq126-";
const EMAIL_PREFIX = "trips-oq126-";
const MIN = 60_000, HOUR = 60 * MIN;
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const addMs = (d: Date | string, ms: number) => new Date(new Date(d).getTime() + ms);
const R = FX.PRODUCT_RACHA;
const ADULT = R.adultSatang, PARK = R.parkAdultSatang;
const NOW0 = new Date("2027-03-01T03:00:00.000Z"); // จอง/รับเงินรอบปกติ (10:00 เวลาร้าน)
const NOW_C = new Date("2027-04-15T05:00:00.000Z"); // ร้านยกเลิกรอบ CX
const AMT = 10_000;
const RC_ROUNDS = 5;
const MOD = "src/lib/modules/trips/";

// ═══════════════ pg ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 20 });
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => (await pool.query<T>(sql, params)).rows;
type ColRow = { column_name: string; data_type: string; udt_name: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (table: string) => {
  if (!colCache.has(table)) colCache.set(table, await q<ColRow>(`SELECT column_name, data_type, udt_name, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [table]));
  return colCache.get(table) ?? [];
};
const checkLits = async (table: string, col: string): Promise<string[]> => {
  const rows = await q<{ def: string }>(`SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace WHERE c.contype = 'c' AND n.nspname = current_schema() AND t.relname = $1`, [table]);
  for (const r of rows) if (r.def.includes(`"${col}"`) || new RegExp(`\\b${col}\\b`).test(r.def)) { const l = [...r.def.matchAll(/'((?:[^']|'')*)'::/g)].map((m) => m[1] ?? ""); if (l.length) return l; }
  return [];
};
async function insertRow(table: string, vals: Rec): Promise<string> {
  if ((await cols(table)).length === 0) throw new AssertFail(`ยังไม่มีตาราง ${table}`);
  const v: Rec = { ...vals };
  const names = new Set((await cols(table)).map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of await cols(table)) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    if (t === "text" || t.startsWith("character")) { const l = await checkLits(table, c.column_name); v[c.column_name] = l[0] ?? `qc${hex(4)}`; continue; }
    if (t === "USER-DEFINED") { v[c.column_name] = (await q<{ l: string }>(`SELECT e.enumlabel AS l FROM pg_enum e JOIN pg_type ty ON ty.oid = e.enumtypid WHERE ty.typname = $1 ORDER BY e.enumsortorder LIMIT 1`, [c.udt_name]))[0]?.l ?? null; continue; }
    v[c.column_name] = ["integer", "bigint", "numeric", "double precision", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? "2027-01-01 00:00:00" : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => v[k]));
  return String(v.id ?? "");
}

// ═══════════════ ร้านชั่วคราว + กวาด ═══════════════
async function tablesWithTenant(): Promise<string[]> {
  const rows = await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`);
  return rows.map((r) => r.t).filter((t) => t !== "Tenant");
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  let pending = await tablesWithTenant();
  for (let pass = 0; pass < 16 && pending.length; pass++) {
    const next: string[] = [];
    for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } }
    pending = next;
  }
  if (pending.length) console.log(`  ⚠️ cleanup: ลบไม่หมด ${pending.join(", ")}`);
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  try {
    const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
    if (!us.length) return;
    for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* ไม่มีคอลัมน์ */ } }
    await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]);
  } catch (e) { console.log(`  ⚠️ ลบ user: ${errMsg(e)}`); }
}
const tenantIds: string[] = [];
let cleanupReport = "ยังไม่ตรวจ";

let exitCode = 1;
try {
  try {
    const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
    if (stale.length) { console.log(`  🧹 กวาดร้านค้าง ${stale.length}`); await cleanupTenants(stale); }
    await cleanupUsers();
  } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const TRI = await tryImport("@/lib/modules/trips");
  const SETI = await tryImport("@/lib/core/settings");
  const TR = TRI.mod;
  const fn = (name: string): AnyFn => { const f = TR?.[name]; if (typeof f !== "function") throw new AssertFail(`facade trips ไม่มี ${name} (${TRI.err.slice(0, 120)})`); return f as AnyFn; };
  const call = async (name: string, ...a: unknown[]): Promise<Rec> => { try { return asRec(await fn(name)(...a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const V = (r: Rec, what: string): Rec => { ok(r.ok === true, `${what}: ${fmt(r)}`); return asRec(r.value) ?? r; };
  const tags = (r: Rec): string[] => [String(r.code ?? ""), String(asRec(r.details)?.reason ?? "")];
  const refUsed = (r: Rec) => r.ok === false && r.code === "IDEMPOTENCY_CONFLICT" && asRec(r.details)?.reason === "REFERENCE_ALREADY_USED";
  const S = (name: string): AnyFn => { const f = SETI.mod?.[name]; if (typeof f !== "function") throw new AssertFail(`settings ยังไม่มี ${name} (${SETI.err.slice(0, 80)})`); return f as AnyFn; };

  // ═══════════════ ตั้งร้าน ═══════════════
  type Shop = { tag: string; t: string; u: string; owner: string; prod: string };
  type Bk = { key: string; id: string; dep: string; shop: Shop };
  const U: Record<string, { userId: string; tenantId: string }> = {};
  const PRD: Record<string, { id: string; opt: string; unit: string; tenant: string; pt: Record<string, string> }> = {};
  const SH: Record<string, Shop> = {};
  const DEP: Record<string, string> = {};
  const BK: Record<string, Bk> = {};
  let seq = 0, bkN = 0;
  const VATREG = { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 };
  const unitSet = (unit: string, key: string, value: unknown): Rec => ({ key, scope: "UNIT", scopeId: unit, value });
  const mkUser = async (tag: string, tenantId: string) => {
    const id = rid(`u${tag}`), mb = rid(`mb${tag}`);
    await insertRow("User", { id, email: `${EMAIL_PREFIX}${tag.toLowerCase()}-${STAMP}@shark.local`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() });
    await insertRow("Membership", { id: mb, userId: id, tenantId, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify({}), acceptedAt: new Date(), updatedAt: new Date() });
    U[tag] = { userId: id, tenantId };
  };
  const setV = async (tenantId: string, who: string, changes: Rec[]) => {
    const r = asRec(await S("setSettings")({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U[who]?.userId }, { tenantId }, changes, { ackLegalWarn: true })) ?? {};
    ok(r.ok === true, `setSettings: ${fmt(r)}`);
  };
  const mkProd = async (key: string, tenantId: string, unitId: string) => {
    const id = rid(`p${key}`), o = rid(`o${key}`);
    await insertRow("TripProduct", { id, tenantId, unitId, slug: `oq126qc-${key}-${STAMP}`.toLowerCase().replace(/[^a-z0-9-]/g, ""), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `ทดสอบ ${key}`, en: `Test ${key}` }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, updatedAt: new Date() });
    await insertRow("TripOption", { id: o, tenantId, unitId, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม", en: "Join-in" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    const pt: Record<string, string> = {};
    for (const [i, code] of ["ADULT", "CHILD", "INFANT"].entries()) pt[code] = await insertRow("TripPaxType", { id: rid(`pt${code}`), tenantId, unitId, productId: id, code, label: JSON.stringify({ th: code, en: code }), countsCapacity: code !== "INFANT", active: true, sortOrder: i, updatedAt: new Date() });
    await insertRow("TripExtra", { id: rid("xpark"), tenantId, unitId, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: PARK, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE",
      name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), paxPrices: JSON.stringify({ ADULT: PARK, CHILD: R.parkChildSatang }), active: true, updatedAt: new Date() });
    for (const [code, amount] of [["ADULT", ADULT], ["INFANT", 0]] as const) await insertRow("TripPrice", { id: rid("pr"), tenantId, unitId, productId: id, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amount, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PRD[key] = { id, opt: o, unit: unitId, tenant: tenantId, pt };
  };
  const mkUnit = async (s: Pick<Shop, "t" | "owner">, tag: string): Promise<Shop> => {
    const lt = tag.toLowerCase(); const u = rid(`u${lt}`);
    await insertRow("BusinessUnit", { id: u, tenantId: s.t, type: "TRIPS", name: `หน่วย ${tag}`, slug: `${SLUG}${lt}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    await mkProd(`P${tag}`, s.t, u);
    await setV(s.t, s.owner, [unitSet(u, "trips.tax.vatRegistered", VATREG), unitSet(u, "trips.pay.depositPct", 30), unitSet(u, "trips.pay.balanceDueDaysBefore", 20)]);
    const sh: Shop = { tag, t: s.t, u, owner: s.owner, prod: `P${tag}` }; SH[tag] = sh; return sh;
  };
  const mkShop = async (tag: string): Promise<Shop> => {
    const t = rid(`t${tag.toLowerCase()}`);
    await insertRow("Tenant", { id: t, name: `ทดสอบ OQ126 ${tag}`, slug: `${SLUG}${STAMP}-${tag.toLowerCase()}`, updatedAt: new Date() }); tenantIds.push(t);
    await mkUser(`o${tag}`, t);
    return mkUnit({ t, owner: `o${tag}` }, tag);
  };
  const staff = (s: Shop, now: Date): Rec => ({ tenantId: s.t, unitId: s.u, channel: "COUNTER", actor: { kind: "STAFF", userId: String(U[s.owner]?.userId ?? "x") }, now, locale: "th" });
  const mkDep = async (key: string, s: Shop, date: string): Promise<string> => {
    const p = PRD[s.prod]; if (!p) throw new AssertFail(`ไม่มีสินค้า ${s.prod}`);
    const startsAt = new Date(BKK(date, "08:00").getTime() + (seq++ % 600) * MIN); const id = rid(`d${key}`.toLowerCase());
    await insertRow("TripDeparture", { id, tenantId: p.tenant, unitId: p.unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 8 * HOUR), status: "OPEN", capacity: 60, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    DEP[key] = id; return id;
  };
  const B = (k: string): Bk => { const b = BK[k]; if (!b) throw new AssertFail(`ไม่มีการจองฟิกซ์เจอร์ ${k}`); return b; };
  const mkBk = async (key: string, s: Shop, depKey: string): Promise<Bk> => {
    const p = PRD[s.prod] as NonNullable<(typeof PRD)[string]>; const dep = DEP[depKey] as string;
    const ctx = staff(s, NOW0); const lines = [{ productKind: "TRIP", unitId: s.u, productId: p.id, slotId: dep, optionId: p.opt, pax: [{ paxTypeId: p.pt.ADULT, qty: 1 }], extras: [] }];
    const quote = V(await call("quoteTrips", ctx, { lines }, {}), `quoteTrips ${key}`);
    bkN++; const phone = `08${String(10_000_000 + bkN * 7_919 + Number.parseInt(hex(2), 16)).slice(-8)}`;
    const r = await call("bookTripsNow", ctx, { quote: { lines }, quoteId: quote.quoteId, quoteExpiresAt: quote.expiresAt, idempotencyKey: `n${hex(6)}`, booker: { name: `ลูกค้าทดสอบ ${bkN}`, phone }, pay: { method: "PAY_LATER" } }, {});
    ok(r.ok === true, `bookTripsNow ${key}: ${fmt(r)}`); const ref = asArr(r.value)[0] ?? {};
    const b: Bk = { key, id: String(ref.bookingId), dep, shop: s }; BK[key] = b; return b;
  };
  const bk = async (id: string): Promise<Rec> => (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};
  let clock = 0;
  const payAt = () => addMs(NOW0, (++clock) * MIN);
  const pay = (b: Bk, o: { ref?: string | null; key?: string; tender?: string; amount?: number; now?: Date } = {}) =>
    call("recordTripPayment", staff(b.shop, o.now ?? payAt()), { bookingId: b.id, amountSatang: o.amount ?? AMT, tender: o.tender ?? "TRANSFER", idempotencyKey: o.key ?? `p${hex(6)}`, ...(o.ref === null ? {} : { reference: o.ref ?? `OQ${hex(5)}` }) });
  /** ภาพการเขียนของร้าน: ใบรับ · ยอดงวด · ยอดจ่าย/รุ่นการจอง · คำขอคืน · outbox · audit · hold */
  const snap = async (t: string): Promise<string> => JSON.stringify(await Promise.all([
    q(`SELECT id FROM "TripMoneyEvent" WHERE "tenantId" = $1 ORDER BY id`, [t]),
    q(`SELECT id, "paidSatang", status FROM "TripPaymentDue" WHERE "tenantId" = $1 ORDER BY id`, [t]),
    q(`SELECT id, "paidSatang", version, status FROM "TripBooking" WHERE "tenantId" = $1 ORDER BY id`, [t]),
    q(`SELECT id, status FROM "TripRefundRequest" WHERE "tenantId" = $1 ORDER BY id`, [t]),
    q(`SELECT count(*)::int AS n FROM "OutboxEvent" WHERE "tenantId" = $1`, [t]),
    q(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1`, [t]),
  ]));
  const refRows = async (t: string, ref: string) => num((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "tenantId" = $1 AND kind = 'RECEIVED' AND lower(trim(reference)) = lower(trim($2))`, [t, ref]))[0]?.n);

  let setupErr = "";
  try {
    const A = await mkShop("A"); const A2 = await mkUnit(A, "A2"); const X = await mkShop("X"); const C = await mkShop("C");
    await mkDep("A.D", A, "2027-04-20"); await mkDep("A2.D", A2, "2027-04-20"); await mkDep("X.D", X, "2027-04-20"); await mkDep("C.D", C, "2027-04-20");
    for (const k of ["a1", "a2", "a3", "a4", "a5", ...Array.from({ length: 2 * RC_ROUNDS }, (_, i) => `rc${i}`)]) await mkBk(k, A, "A.D");
    await mkBk("w1", A2, "A2.D"); await mkBk("x1", X, "X.D"); await mkBk("c1", C, "C.D"); await mkBk("c2", C, "C.D");
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้าน: ${setupErr}`); }
  const need = () => { if (setupErr) throw new AssertFail(`ตั้งร้านไม่สำเร็จ: ${setupErr}`); };
  const REF_A = `KBANK OQ126-${STAMP}`.toUpperCase();
  let keyA = "";

  // ═══════════════ PC ═══════════════
  console.log("\n── PC: ตัวควบคุม ──");
  await st("PC-1", "[บริการ] ตัวควบคุม: พนักงานรับโอนเลขอ้างอิงใหม่ A บน a1 ⇒ ok · ใบรับ RECEIVED 1 ใบ reference = A (หลัง trim) · paid +10,000", async () => {
    need(); keyA = `pa${hex(6)}`; const p0 = num((await bk(B("a1").id)).paidSatang);
    V(await pay(B("a1"), { ref: `  ${REF_A} `, key: keyA }), "รับเลข A");
    eq([await refRows(B("a1").shop.t, REF_A), num((await bk(B("a1").id)).paidSatang) - p0], [1, AMT], "ใบรับ/ยอด");
    eq((await q<{ reference: string }>(`SELECT reference FROM "TripMoneyEvent" WHERE "bookingId" = $1 AND kind = 'RECEIVED'`, [B("a1").id]))[0]?.reference, REF_A, "เก็บหลัง trim");
  });
  await st("PC-2", "[บริการ] ตัวควบคุม: เลขใหม่อีกเลขบน a1 (คีย์ใหม่) ⇒ ok — กฎไม่ปฏิเสธเลขที่ยังไม่เคยใช้", async () => {
    need(); V(await pay(B("a1")), "เลขใหม่");
  });

  // ═══════════════ R ═══════════════
  console.log("\n── R: เลขอ้างอิงซ้ำในรอบปกติ ──");
  const rejectNoWrite = async (b: Bk, o: Parameters<typeof pay>[1], what: string) => {
    const s0 = await snap(b.shop.t); const r = await pay(b, o);
    ok(refUsed(r), `${what}: ${fmt(tags(r))} ${fmt(r).slice(0, 120)} (ต้อง IDEMPOTENCY_CONFLICT REFERENCE_ALREADY_USED)`);
    eq(await snap(b.shop.t), s0, `${what}: มีการเขียน`);
  };
  await st("R-1", "[บริการ] ซ้ำในการจองเดียว: a1 เลข A คีย์ใหม่ ⇒ IDEMPOTENCY_CONFLICT REFERENCE_ALREADY_USED · ไม่มีการเขียน (ใบรับ/งวด/ยอด/รุ่น/คำขอคืน/outbox/audit)", async () => {
    need(); await rejectNoWrite(B("a1"), { ref: REF_A }, "a1 ซ้ำ");
  });
  await st("R-2", "[บริการ] ซ้ำข้ามการจองในร้าน: a2 เลข A ⇒ ปฏิเสธ ไม่มีการเขียน", async () => {
    need(); await rejectNoWrite(B("a2"), { ref: REF_A }, "a2");
  });
  await st("R-3", "[บริการ] ตัดช่องว่าง/ตัวพิมพ์ตาม V1 (lower(trim)): a3 เลข \"  a ตัวเล็ก  \" ⇒ ปฏิเสธ ไม่มีการเขียน", async () => {
    need(); await rejectNoWrite(B("a3"), { ref: `   ${REF_A.toLowerCase()}  ` }, "a3 ตัวพิมพ์/ช่องว่าง");
  });
  await st("R-4", "[บริการ] กลุ่มโอนทั้งกลุ่ม: PROMPTPAY เลข A (ใช้แล้วกับ TRANSFER) ⇒ ปฏิเสธ ไม่มีการเขียน", async () => {
    need(); await rejectNoWrite(B("a4"), { ref: REF_A, tender: "PROMPTPAY" }, "a4 PROMPTPAY");
  });
  await st("R-5", "[บริการ] หน่วยที่ 2 ของร้านเดียวกัน (w1) เลข A ⇒ ปฏิเสธ (นับทั้งร้านตาม V1) ไม่มีการเขียน", async () => {
    need(); await rejectNoWrite(B("w1"), { ref: REF_A }, "w1 หน่วยที่ 2");
  });
  await st("R-6", "[บริการ] ต่างร้าน: x1 (ร้าน X) เลข A ⇒ ok · ใบรับของร้าน X ที่มีเลข A = 1", async () => {
    need(); V(await pay(B("x1"), { ref: REF_A }), "ร้าน X"); eq(await refRows(B("x1").shop.t, REF_A), 1, "ใบรับร้าน X");
  });
  await st("R-7", "[บริการ] replay: คีย์เดิมของ PC-1 (เนื้อเดิม) ⇒ ok replayed true · ไม่มีการเขียน · ใบรับเลข A ของร้าน A ยัง 1", async () => {
    need(); const s0 = await snap(B("a1").shop.t);
    const r = await pay(B("a1"), { ref: REF_A, key: keyA }); const v = V(r, "replay");
    eq(v.replayed, true, "replayed"); eq(await snap(B("a1").shop.t), s0, "มีการเขียน"); eq(await refRows(B("a1").shop.t, REF_A), 1, "ใบรับเลข A");
  });
  await st("R-8", "[บริการ] ไม่มีเลข: TRANSFER ไม่ส่ง reference สองครั้ง (a5) ⇒ ok ทั้งสอง", async () => {
    need(); V(await pay(B("a5"), { ref: null }), "ครั้ง 1"); V(await pay(B("a5"), { ref: null }), "ครั้ง 2");
  });
  await st("R-9", "[บริการ] เงินสด/บัตรไม่ถูกกระทบ: CASH และ CARD ที่ส่งเลข A (a5) ⇒ ok", async () => {
    need(); V(await pay(B("a5"), { ref: REF_A, tender: "CASH" }), "CASH"); V(await pay(B("a5"), { ref: REF_A, tender: "CARD" }), "CARD");
  });
  await st("R-10", "[บริการ] เลขที่เคยใช้กับเงินสด (B ผ่าน CASH ก่อน) แล้วรับโอนเลข B ⇒ ปฏิเสธ (การนับ \"ใช้แล้ว\" = ใบรับ RECEIVED ใดก็ได้ของร้าน ตาม V1 ไม่เปลี่ยน)", async () => {
    need(); const refB = `CASHREF ${hex(3)}`; V(await pay(B("a5"), { ref: refB, tender: "CASH" }), "CASH เลข B");
    await rejectNoWrite(B("a2"), { ref: refB }, "โอนเลข B");
  });

  // ═══════════════ RC ═══════════════
  console.log("\n── RC: ยิงพร้อมกัน ──");
  await st("RC-1", `[บริการ · ยิงพร้อมกัน] สองคำขอ คนละคีย์ เลขเดียวกัน (ตัวพิมพ์/ช่องว่างต่าง) คนละการจอง (${RC_ROUNDS} รอบ) ⇒ สำเร็จ 1 · อีกตัว REFERENCE_ALREADY_USED · ใบรับที่มีเลขนั้นทั้งร้าน 1 ใบ`, async () => {
    need(); const bad: string[] = [];
    for (let i = 0; i < RC_ROUNDS; i++) {
      const ref = `RC OQ ${hex(4)}`; const x = B(`rc${2 * i}`), y = B(`rc${2 * i + 1}`); const now = payAt();
      const rs = await Promise.all([pay(x, { ref, now }), pay(y, { ref: `  ${ref.toLowerCase()} `, now })]);
      const okN = rs.filter((r) => r.ok === true).length; const loser = rs.find((r) => r.ok !== true); const cnt = await refRows(x.shop.t, ref);
      if (okN !== 1 || cnt !== 1 || !(loser && refUsed(loser))) bad.push(`รอบ ${i}: ok ${okN} ใบรับ ${cnt} แพ้ ${fmt(loser ? tags(loser) : null)}`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("RC-2", `[บริการ · ยิงพร้อมกัน] สองคำขอ คนละคีย์ เลขเดียวกัน บนการจองเดียว (${RC_ROUNDS} รอบ) ⇒ สำเร็จ 1 ปฏิเสธ 1 · ใบรับ 1`, async () => {
    need(); const bad: string[] = [];
    for (let i = 0; i < RC_ROUNDS; i++) {
      const ref = `RC2 OQ ${hex(4)}`; const x = B(`rc${i}`); const now = payAt();
      const rs = await Promise.all([pay(x, { ref, now }), pay(x, { ref, now })]);
      const okN = rs.filter((r) => r.ok === true).length; const loser = rs.find((r) => r.ok !== true); const cnt = await refRows(x.shop.t, ref);
      if (okN !== 1 || cnt !== 1 || !(loser && refUsed(loser))) bad.push(`รอบ ${i}: ok ${okN} ใบรับ ${cnt} แพ้ ${fmt(loser ? tags(loser) : null)}`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });

  // ═══════════════ CX ═══════════════
  console.log("\n── CX: รอบที่ร้านยกเลิก (V1 เดิม) ──");
  await st("CX-1", "[บริการ] รอบที่ร้านยกเลิก: c1 c2 จ่ายมัดจำ (c1 เลข C) → ร้านยกเลิกรอบ (EXTERNAL) · c2 โอนเลข C ⇒ REFERENCE_ALREADY_USED ไม่มีการเขียน · ตัวควบคุม: c2 เลขใหม่ ⇒ ok · c2 เงินสดไม่มีสลิป ⇒ STATE_CONFLICT DEPARTURE_CANCELLED_SLIP_ONLY (เหมือนเดิม)", async () => {
    need(); const refC = `SCB OQC ${hex(4)}`; const c1 = B("c1"), c2 = B("c2");
    V(await pay(c1, { ref: refC }), "มัดจำ c1"); V(await pay(c2), "มัดจำ c2");
    const dv = num((await q<{ version: number }>(`SELECT version FROM "TripDeparture" WHERE id = $1`, [c1.dep]))[0]?.version);
    V(await call("cancelDepartureWithBookings", { tenantId: c1.shop.t, actorUserId: U[c1.shop.owner]?.userId }, { unitId: c1.shop.u, departureId: c1.dep, expectedVersion: dv, kind: "EXTERNAL", reason: "คลื่นลมแรง ประกาศเตือนภัย", confirmBookings: 2, idempotencyKey: `cd${hex(6)}` }, { now: NOW_C }), "ยกเลิกรอบ");
    const t = addMs(NOW_C, 2 * HOUR);
    await rejectNoWrite(c2, { ref: refC, now: t }, "c2 เลข C หลังยกเลิก");
    const cash = await pay(c2, { ref: null, tender: "CASH", now: t }); eq(tags(cash), ["STATE_CONFLICT", "DEPARTURE_CANCELLED_SLIP_ONLY"], "เงินสดหลังยกเลิก");
    V(await pay(c2, { now: t }), "c2 เลขใหม่หลังยกเลิก");
  });

  // ═══════════════ UI / โค้ด ═══════════════
  console.log("\n── UI: ข้อความกล่องรับเงิน · กิ่งของกฎ ──");
  await st("UI-1", "[โค้ด] กล่องรับเงิน (BookingDialogs) แสดง depCancel.payRefUsed เมื่อ REFERENCE_ALREADY_USED ทุกรอบ (ไม่ผูก shopCancelled) · ข้อความ th/en ตรงมติ m1 (นับทั้งร้าน รวมเงินหลังหมดเวลา · ทำอะไรต่อ · en ไม่มีอักษรไทย)", () => {
    const d = stripComments(read("src/components/trips/BookingDialogs.tsx"));
    const line = d.split("\n").find((l) => l.includes("REFERENCE_ALREADY_USED")) ?? "";
    ok(/depCancel\.payRefUsed/.test(line) && !/shopCancelled/.test(line), `บรรทัด: ${line.trim().slice(0, 200)}`);
    const th = JSON.parse(read("src/messages/th/trips.json")) as Rec, en = JSON.parse(read("src/messages/en/trips.json")) as Rec;
    const tth = asRec(th.depCancel)?.payRefUsed, ten = asRec(en.depCancel)?.payRefUsed;
    // ORACLE-EDIT OQ126 ▸ มติผู้คุม m1: ตรึงข้อความตรงตัว (นับทั้งร้าน รวมเงินหลังหมดเวลา + ทำอะไรต่อ) ◂
    eq([tth, ten], ["เลขอ้างอิงนี้ถูกบันทึกในร้านแล้ว (รวมเงินที่รับหลังหมดเวลา) — ตรวจว่าเป็นการโอนครั้งเดียวกันหรือไม่", "This transfer reference is already recorded in this shop (including late payments) — check whether it is the same transfer"], "ข้อความ th/en");
    ok(!/[฀-๿]/.test(String(ten)), `en มีอักษรไทย ${fmt(ten)}`);
  });
  await st("UI-2", "[โค้ด] payTx: กฎอยู่หลังตรวจ prior และใต้ล็อกเลขอ้างอิงชั้นก่อน 0 (lockLateRefInTx ก่อน lockMoneyKey) · กิ่งรอบปกติผูก STAFF + กลุ่ม BANK (SYSTEM/เงินสด/บัตรไม่โดนในรอบปกติ) · late-payment.ts ไม่เรียก payTx", () => {
    const m = stripComments(read(MOD + "money.ts")); const a = m.indexOf("async function payTx("); const body = m.slice(a, m.indexOf("\nexport async function receiveInTx", a));
    const iLock = body.indexOf("lockLateRefInTx("), iKey = body.indexOf("lockMoneyKey("), iPrior = body.indexOf("receiptsByKey("), iRule = body.search(/if \(refRule && [^\n]*referenceUsedOf\(tx, g\.tenantId, v\.reference, false\)/);
    ok(a >= 0 && iLock >= 0 && iLock < iKey && iKey < iPrior && iPrior < iRule, `ลำดับ lock ${iLock} key ${iKey} prior ${iPrior} rule ${iRule}`);
    ok(/const refRule = shopCancelled \|\| \(c\.actor\.kind === "STAFF" && tenderGroupOf\(v\.tender\) === "BANK"\);/.test(body), "เงื่อนไข refRule");
    ok(!/payTx\(/.test(stripComments(read(MOD + "late-payment.ts"))), "late-payment.ts เรียก payTx");
  });

  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  console.error(`🔴 ${LABEL}: ${errMsg(e)}`);
  cks.push({ id: "CRASH", res: "FAIL", why: errMsg(e) });
  exitCode = 1;
} finally {
  try {
    await cleanupTenants(tenantIds); await cleanupUsers();
    const left: string[] = [];
    if (tenantIds.length) for (const t of await tablesWithTenant()) { const n = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tenantIds]))[0]?.n ?? 0; if (n) left.push(`${t}:${n}`); }
    const tn = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]))[0]?.n ?? 0, us = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]))[0]?.n ?? 0;
    cleanupReport = left.length || tn || us ? `ค้าง: ${[...left, tn ? `Tenant:${tn}` : "", us ? `User:${us}` : ""].filter(Boolean).join(" ")}` : "ok";
    console.log(`  🧹 ตรวจหลังลบ (${tenantIds.length} ร้าน): ${cleanupReport}`);
    if (cleanupReport !== "ok") exitCode = 1;
  } catch (e) { cleanupReport = `ตรวจไม่ได้: ${errMsg(e)}`; console.log(`  ⚠️ ${cleanupReport}`); }
  await pool.end().catch(() => undefined);
}
const passed = cks.filter((c) => c.res === "PASS").length;
const failed = cks.filter((c) => c.res === "FAIL");
const groups: Record<string, string> = {};
for (const g of [...new Set(cks.map((c) => c.id.replace(/-\d+$/, "")))]) { const m = cks.filter((c) => c.id.replace(/-\d+$/, "") === g); groups[g] = `${m.filter((c) => c.res === "PASS").length}/${m.length}`; }
console.log(`\n===== QC TRIPS OQ126 (เลขอ้างอิงโอนซ้ำ ทุกรอบ) =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} · หลังลบ: ${cleanupReport}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), groups, cleanup: cleanupReport })}`);
process.exit(exitCode);
