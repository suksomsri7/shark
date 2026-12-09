// QC — TRIPS A1.8 รอบ b · จอ "ลิงก์ขายของเอเจนซี่" + หน้าจองสาธารณะผ่านลิงก์ (ภาพ 04b · มติผู้คุม รอบ 5 D1–D11) — ชุดสั้นของผู้สร้าง (ระดับเบา · ≤ 25 ข้อ)
// กลุ่ม: P ฟังก์ชันบริสุทธิ์/ซอร์ส · S VM + บริการ (ฐาน QC · ร้านชั่วคราว) · B เซิร์ฟเวอร์จริง (--base) เดินเส้นบนหน้าเว็บ + จอร้าน + ยิง server action ตรง
// 🔴 ร้านชั่วคราว slug `trips-a18b-*` ลบใน finally (รวมกรณีล้มกลางทาง) + กวาดค้างตอนเริ่ม · ไม่แตะร้าน seed · ไม่ยิงเครือข่ายออก
// 🔴 ฟิกซ์เจอร์ SQL ตรง (ประกาศ): ลิงก์หมดอายุ (expiresAt อดีต) · บัญชีระงับ · การ์ด NET · สถานะ/เงินของการจองในการ์ดผล · ยอดเปิดดู TripLinkStat
// --shots <dir>: ถ่ายภาพ RENDER ของฉากหลัก/ฉากสถานะ/หน้าจอง (th/en · 1440/390) ก่อนล้างข้อมูล (ใช้ทำภาพคู่ MOCKUP | RENDER)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-a1.8b.mts [--base http://127.0.0.1:3244] [--shots <dir>]
import { readFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-a1.8b";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
const cks: { id: string; ok: boolean; skip?: boolean }[] = [];
class AssertFail extends Error {}
class SkipErr extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown) => { try { return String(JSON.stringify(v)).slice(0, 300); } catch { return String(v); } };
const ok = (c: unknown, why: string) => { if (!c) throw new AssertFail(why); };
const eq = (a: unknown, b: unknown, what: string) => { if (!isDeepStrictEqual(a, b)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(b)}`); };
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const R = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const A = (v: unknown): Rec[] => (Array.isArray(v) ? (v as Rec[]) : []);
const hex = (n = 4) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `a18bqc${p}${hex(5)}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const st = async (id: string, name: string, fn: () => unknown) => {
  try { await fn(); cks.push({ id, ok: true }); console.log(`  ✅ [${id}] ${name}`); }
  catch (e) {
    if (e instanceof SkipErr) { cks.push({ id, ok: true, skip: true }); console.log(`  ⏭️  [${id}] ${name} — ข้าม: ${e.message}`); return; }
    cks.push({ id, ok: false }); console.log(`  ❌ [${id}] ${name} — ${e instanceof AssertFail ? e.message : `throw: ${errMsg(e)} ${e instanceof Error ? String(e.stack).split("\n").slice(1, 4).join(" | ") : ""}`}`);
  }
};
const argOf = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? String(process.argv[i + 1] ?? "") : ""; };
const BASE = argOf("--base").replace(/\/$/, "");
if (BASE && !/^http:\/\/127\.0\.0\.1:\d+$/.test(BASE)) { console.error(`🔴 ${LABEL}: --base ต้องเป็น http://127.0.0.1:<port>`); process.exit(2); }
const SHOTS = argOf("--shots");
const sha256hex = (s: string) => createHash("sha256").update(s).digest("hex");

// ═══════════════ P · บริสุทธิ์ + ซอร์ส ═══════════════
console.log(`\n===== ${LABEL} · ${new Date().toISOString()} =====\n── P: ฟังก์ชันบริสุทธิ์ + ซอร์ส ──`);
const VMM = (await import("@/lib/modules/agency/links-vm")) as unknown as Rec;
await st("P-1", "สถานะที่คิดแล้ว REVOKED > SUSPENDED > EXPIRED > ACTIVE · ช่วงเดือน (ก่อน/นี้/หน้า ข้ามปี) · คำอธิบายใต้สถานะ (ยังไม่จ่าย · คืนเต็ม · เก็บ 50% · มัดจำ 30% · ไม่มาจ่ายครบ)", () => {
  const S = VMM.agentLinkStatusOf as AnyFn; const now = new Date("2026-12-09T05:00:00Z");
  const L = (o: Rec) => ({ active: true, revokedAt: null, expiresAt: null, ...o });
  eq([S(L({}), "ACTIVE", now), S(L({ active: false, revokedAt: now }), "SUSPENDED", now), S(L({ expiresAt: "2026-12-01T00:00:00Z" }), "SUSPENDED", now), S(L({ expiresAt: "2026-12-01T00:00:00Z" }), "ACTIVE", now), S(L({ expiresAt: "2027-01-01T00:00:00Z" }), "ACTIVE", now)], ["ACTIVE", "REVOKED", "SUSPENDED", "EXPIRED", "ACTIVE"], "สถานะ");
  const M = VMM.monthRangeOf as AnyFn;
  eq([M("2026-12-09", "prev"), M("2026-12-09", "this"), M("2026-12-09", "next")], [{ from: "2026-11-01", to: "2026-11-30" }, { from: "2026-12-01", to: "2026-12-31" }, { from: "2027-01-01", to: "2027-01-31" }], "ช่วง");
  const N = VMM.resultNoteOf as AnyFn; const b = { baseSatang: 665_000, effectiveCommissionSatang: 0 };
  eq([N({ ...b, status: "CANCELLED", receivedNonPtSatang: 0, refundedNonPtSatang: 0 }), N({ ...b, status: "CANCELLED", receivedNonPtSatang: 665_000, refundedNonPtSatang: 665_000 }), N({ ...b, status: "CANCELLED", receivedNonPtSatang: 665_000, refundedNonPtSatang: 332_500 }), N({ ...b, status: "CANCELLED", receivedNonPtSatang: 199_500, refundedNonPtSatang: 0 }), N({ ...b, status: "NO_SHOW", receivedNonPtSatang: 665_000, refundedNonPtSatang: 0 }), N({ ...b, status: "PAID", receivedNonPtSatang: 665_000, refundedNonPtSatang: 0 })],
    [{ kind: "UNPAID" }, { kind: "REFUND_FULL" }, { kind: "KEPT", pct: 50 }, { kind: "KEPT", pct: 30 }, { kind: "PAID_FULL" }, null], "คำอธิบาย");
});
await st("P-2", "i18n: agentLinks ไทย/อังกฤษคีย์ตรงกัน · book.json คีย์ใหม่ครบสองภาษา · ไม่มีบรรทัดจำนวน VAT (D4) · ไม่ฝังโดเมนแพลตฟอร์มในไฟล์ของรอบ b · ไม่มี any", () => {
  const keys = (o: unknown, p = ""): string[] => Object.entries(R(o)).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v, `${p}${k}.`) : [`${p}${k}`]));
  const th = JSON.parse(read("src/messages/th/trips.json")), en = JSON.parse(read("src/messages/en/trips.json"));
  eq(keys(th.agentLinks).sort(), keys(en.agentLinks).sort(), "agentLinks th/en");
  for (const l of ["th", "en"]) {
    const b = JSON.parse(read(`src/messages/${l}/book.json`));
    for (const k of ["agent.bar", "agent.seller", "summary.agentDiscount", "summary.agentDiscountAnon", "priceChanged.linkBody", "priceChanged.noCharge", "res.agent", "self.manage.linkNoChange"]) ok(typeof k.split(".").reduce<unknown>((o, x) => R(o)[x], b) === "string", `${l}/book.json ไม่มี ${k}`);
    ok(R(b.summary).vatAmount === undefined, "D4: ไม่ต้องมี summary.vatAmount");
    ok(R(R(JSON.parse(read(`src/messages/${l}/trips.json`)).bookings).filter).link, `${l} bookings.filter.link`);
  }
  const files = ["src/components/trips/AgentLinks.tsx", "src/components/trips/AgentLinksForm.tsx", "src/components/trips/AgentLinksResults.tsx", "src/components/trips/AgentLinksParts.tsx", "src/lib/modules/agency/links-vm.ts", "src/lib/modules/agency/link-actions.ts", "src/app/app/u/[unitSlug]/trips/agents/links/page.tsx"];
  const bad = files.filter((f) => !read(f) || /shark\.in\.th|lekaa\.ai|https?:\/\/[a-z0-9.-]+\.[a-z]{2,}/i.test(read(f)) || /:\s*any\b|\bas\s+any\b/.test(read(f)));
  eq(bad, [], "ไฟล์ที่ฝังโดเมน/มี any/ไม่มีไฟล์");
});
await st("P-3", "server action: ไฟล์ \"use server\" ส่งออกเฉพาะ async function · ทุกตัวผ่าน requireUnit (ร้าน/ผู้ใช้จาก session) · ไม่รับ tenantId/unitId/actorUserId จากฟอร์ม · บริการตรวจ agency.link.manage", () => {
  const s = read("src/lib/modules/agency/link-actions.ts");
  ok(/^"use server";/.test(s), "ไม่มี use server");
  const exp = [...s.matchAll(/^export\s+(async\s+function|function|const|let|type)\s+(\w+)/gm)].map((m) => [m[1], m[2]]);
  ok(exp.every(([k]) => k === "async function" || k === "type"), `ส่งออก ${fmt(exp)}`);
  eq((s.match(/await ctxOf\(unitSlug, (MANAGE|READ)\)/g) ?? []).length, 3, "ผ่าน requireUnit + assertCan"); eq((s.match(/if \(!allowed\) return \{ ok: false, code: "FORBIDDEN" \}/g) ?? []).length, 3, "FORBIDDEN ก่อนเรียกบริการ");
  ok(!/str\(i, "(tenantId|unitId|actorUserId)"\)/.test(s), "รับ tenantId/unitId/actor จากฟอร์ม");
  const L = read("src/lib/modules/agency/links.ts");
  ok(/if \(!g\.canManage\) stop\("FORBIDDEN"\)/.test(L) && (L.match(/if \(!g\.canManage\) stop\("FORBIDDEN"\)/g) ?? []).length >= 2, "บริการไม่ตรวจ canManage");
});

// ═══════════════ ฟิกซ์เจอร์ ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await pool.query<T>(sql, p)).rows;
const SLUG = "trips-a18b-", EMAIL = "trips-a18b-", IDN = "a18bqc";
const tenantIds: string[] = [];
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string) => { if (!colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [t])); return colCache.get(t)!; };
async function ins(table: string, vals: Rec): Promise<string> {
  const c0 = await cols(table); const names = new Set(c0.map((c) => c.column_name)); const v: Rec = {};
  for (const [k, x] of Object.entries(vals)) if (names.has(k)) v[k] = x;
  for (const c of c0) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    if (c.column_name === "id") v.id = rid("id"); else if (c.column_name === "updatedAt" || c.column_name === "createdAt") v[c.column_name] = new Date();
  }
  const k = Object.keys(v);
  await pool.query(`INSERT INTO "${table}" (${k.map((x) => `"${x}"`).join(",")}) VALUES (${k.map((_, i) => `$${i + 1}`).join(",")})`, k.map((x) => { const y = v[x]; const json = /json/.test(c0.find((c) => c.column_name === x)?.data_type ?? ""); return y !== null && typeof y === "object" && !(y instanceof Date) && (json || !Array.isArray(y)) ? JSON.stringify(y) : y; }));
  return String(v.id ?? "");
}
async function cleanup() {
  const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
  const tids = [...new Set([...tenantIds, ...stale])];
  if (tids.length) {
    const tables = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
    try { await pool.query(`DELETE FROM "AgentBalance" WHERE "agentAccountId" IN (SELECT id FROM "AgentAccount" WHERE "tenantId" = ANY($1::text[]))`, [tids]); } catch { /* */ }
    for (const t of tids) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`trips:%:${t}:%`]).catch(() => undefined);
    const us = (await q<{ id: string }>(`SELECT id FROM "BusinessUnit" WHERE "tenantId" = ANY($1::text[])`, [tids])).map((r) => r.id);
    for (const u of us) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`trips:%:${u}:%`]).catch(() => undefined);
    let pending = tables;
    for (let i = 0; i < 14 && pending.length; i++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
    if (pending.length) console.log(`  ⚠️ ลบไม่หมด: ${pending.join(", ")}`);
    await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]).catch((e: unknown) => console.log(`  ⚠️ ลบร้าน: ${errMsg(e)}`));
  }
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Membership", "Session"]) await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]).catch(() => undefined); await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]).catch(() => undefined); }
  await pool.query(`DELETE FROM "AgentUser" WHERE "identityId" IN (SELECT id FROM "AgentIdentity" WHERE "displayName" LIKE $1)`, [`${IDN}%`]).catch(() => undefined);
  await pool.query(`DELETE FROM "AgentIdentity" WHERE "displayName" LIKE $1`, [`${IDN}%`]).catch(() => undefined);
}

let exit = 1;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let BR: any = null;
try {
  await cleanup();
  console.log("\n── S: VM + บริการ (ร้านชั่วคราว) ──");
  const TRI = (await import("@/lib/modules/trips")) as unknown as Rec;
  const AG = (await import("@/lib/modules/agency")) as unknown as Rec;
  const SET = (await import("@/lib/core/settings")) as unknown as Rec;
  const PUB = (await import("@/lib/platform/trips-public")) as unknown as Rec;
  const BK = (await import("@/lib/platform/trips-book")) as unknown as Rec;
  const LK = (await import("@/lib/modules/agency/links")) as unknown as Rec;
  const fn = (m: Rec, n: string) => { const f = m[n]; if (typeof f !== "function") throw new AssertFail(`ไม่มี ${n}`); return f as AnyFn; };
  // ── ร้าน A: หน่วย U1 ทัวร์ภูเก็ต · U2 ทัวร์กระบี่ · ร้าน B ว่าง (ฉากสถานะว่าง) ──
  const tA = rid("ta"), tB = rid("tb"), U1 = rid("u1"), U2 = rid("u2"), UB = rid("ub");
  const SA = `${SLUG}${STAMP}`, SB = `${SLUG}${STAMP}-b`;
  await ins("Tenant", { id: tA, name: "อันดามันไดฟ์", slug: SA, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(tA);
  await ins("Tenant", { id: tB, name: "ร้านว่าง", slug: SB, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(tB);
  for (const [u, t, name] of [[U1, tA, "ทัวร์ภูเก็ต"], [U2, tA, "ทัวร์กระบี่"], [UB, tB, "ทัวร์"]] as const) await ins("BusinessUnit", { id: u, tenantId: t, type: "TRIPS", status: "ACTIVE", name, slug: `${SLUG}${u.slice(-6)}-${STAMP}`, settings: { timezone: "Asia/Bangkok" }, updatedAt: new Date() });
  const unitSlug = async (u: string) => (await q<{ slug: string }>(`SELECT slug FROM "BusinessUnit" WHERE id = $1`, [u]))[0]!.slug;
  const USR: Record<string, string> = {};
  const mkUser = async (tenant: string, k: string, role: string, perms: Rec, unitAccess: string[] = ["*"]) => {
    const id = rid(`us${k}`); USR[k] = id;
    await ins("User", { id, email: `${EMAIL}${k}-${STAMP}@qc.invalid`, name: { own: "นภา ศรีสุข", mgr: "วิชัย ทองดี", vw: "ผู้ดู", rs: "ผู้ดูแลหน่วย", ob: "เจ้าของ B" }[k] ?? k, updatedAt: new Date() });
    await ins("Membership", { id: rid("mb"), userId: id, tenantId: tenant, role, unitAccess, permissions: perms, acceptedAt: new Date(), updatedAt: new Date() });
  };
  const TP = { "trips.booking.view": true, "trips.product.view": true };
  await mkUser(tA, "own", "OWNER", {});
  await mkUser(tA, "mgr", "STAFF", { ...TP, "agency.link.manage": true, "agency.account.view": true });
  await mkUser(tA, "vw", "STAFF", { ...TP, "agency.account.view": true });
  await mkUser(tA, "rs", "STAFF", { ...TP, "agency.link.manage": true, "agency.account.view": true }, [U1]);
  await mkUser(tB, "ob", "OWNER", {});
  const ctx = (k: string, t = tA) => ({ tenantId: t, actorUserId: USR[k]! });
  const setV = async (t: string, own: string, changes: Rec[]) => { const r = R(await fn(SET, "setSettings")({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: USR[own] }, { tenantId: t }, changes, { ackLegalWarn: true })); ok(r.ok === true, `setSettings ${fmt(r)}`); };
  for (const [t, u] of [[tA, U1], [tA, U2], [tB, UB]] as const) {
    if (u !== U2) await ins("PaymentProfile", { id: rid("pp"), tenantId: t, promptpayId: "0812345678", displayName: "อันดามันไดฟ์", updatedAt: new Date() });
    const park = R(R(await fn(SET, "resolveSetting")({ tenantId: t }, "trips.parkFee.table", { unitId: u })).value);
    await setV(t, t === tA ? "own" : "ob", [{ key: "trips.tax.vatRegistered", scope: "UNIT", scopeId: u, value: { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 } }, { key: "trips.parkFee.table", scope: "UNIT", scopeId: u, value: { ...park, shopRates: [{ label: "เกาะราชา", adultSatang: 60_000, childSatang: 30_000, diverSatang: null, effectiveFrom: "2026-11-01" }] } }, { key: "trips.public.bookingEnabled", scope: "UNIT", scopeId: u, value: true }]);
  }
  type Prod = { id: string; opt: string; slug: string; unit: string; adult: string };
  const PRD: Record<string, Prod> = {};
  const mkProd = async (k: string, t: string, u: string, th: string, en: string, park: boolean) => {
    const id = rid(`p${k}`), opt = rid(`o${k}`), slug = `${k}-${STAMP}`.toLowerCase();
    await ins("TripProduct", { id, tenantId: t, unitId: u, slug, productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: { th, en }, body: {}, currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z"), updatedAt: new Date() });
    await ins("TripOption", { id: opt, tenantId: t, unitId: u, productId: id, name: { th: "ร่วมกลุ่ม", en: "Join-in" }, durationMin: 540, sortOrder: 1, active: true, updatedAt: new Date() });
    const pt: Record<string, string> = {};
    for (const [i, code, th2, en2, mn, mx] of [[0, "ADULT", "ผู้ใหญ่", "Adult", 12, null], [1, "CHILD", "เด็ก", "Child", 4, 11]] as const) pt[code] = await ins("TripPaxType", { id: rid(`pt${code}`), tenantId: t, unitId: u, productId: id, code, label: { th: th2, en: en2 }, ageMin: mn, ageMax: mx, countsCapacity: true, active: true, sortOrder: i, updatedAt: new Date() });
    if (park) await ins("TripExtra", { id: rid("xpark"), tenantId: t, unitId: u, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: 60_000, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", name: { th: "ค่าเข้าอุทยาน", en: "Park fee" }, paxPrices: { ADULT: 60_000, CHILD: 30_000 }, active: true, sortOrder: 0, updatedAt: new Date() });
    for (const [code, amt] of [["ADULT", 350_000], ["CHILD", 245_000]] as const) await ins("TripPrice", { id: rid("pr"), tenantId: t, unitId: u, productId: id, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amt, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PRD[k] = { id, opt, slug, unit: u, adult: pt.ADULT! };
  };
  await mkProd("raya", tA, U1, "เกาะราชาใหญ่ เดย์ทริป", "Racha Yai day trip", true);
  await mkProd("hin-daeng", tA, U1, "ดำน้ำลึกหินแดง หินม่วง", "Hin Daeng & Hin Muang dive", true);
  await mkProd("phiphi", tA, U2, "เกาะพีพี", "Phi Phi", true);
  await mkProd("b", tB, UB, "ทริป", "Trip", true);
  const TIER: Record<string, string> = {};
  for (const [t, own] of [[tA, "own"], [tB, "ob"]] as const) { const r = R(await fn(AG, "ensureAgentTiers")(ctx(own, t))); ok(r.ok === true, `ensureAgentTiers ${fmt(r)}`); for (const x of A(r.tiers)) TIER[`${t}:${String(x.code)}`] = String(x.id); }
  const ACC: Record<string, string> = {}; const IDT: Record<string, string> = {};
  const mkAcc = async (k: string, t: string, name: string, code: string, tier: string, unitIds: string[] = []) => {
    const identityId = rid(`i${k}`); IDT[k] = identityId;
    await ins("AgentIdentity", { id: identityId, displayName: `${IDN} ${k} ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => "23456789ABCDEFGHJKMNPQRSTVWXYZ"[b % 30]).join("")}`, status: "ACTIVE", updatedAt: new Date() });
    const id = rid(`acc${k}`);
    await ins("AgentAccount", { id, tenantId: t, identityId, kind: "AGENT", code, status: "ACTIVE", tierId: TIER[`${t}:${tier}`] ?? null, partyId: rid("party"), unitIds, legalName: name, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false, approvedAt: new Date(), updatedAt: new Date() });
    await ins("AgentBalance", { agentAccountId: id, tenantId: t, updatedAt: new Date() });
    ACC[k] = id; return id;
  };
  await mkAcc("PTD", tA, "ภูเก็ตทราเวลเดสก์", "PTD", "B");
  await mkAcc("BPT", tA, "Blue Planet Tours", "BPT", "C");
  await mkAcc("KTH", tA, "กะตะ ฮอลิเดย์", "KTH", "B");
  await mkAcc("SST", tA, "Sea Star Travel", "SST", "C");
  await mkAcc("BB", tB, "เอเจนซี่ร้าน B", "BBA", "B");
  const card = await ins("AgentRateCard", { id: rid("card"), tenantId: tA, ownerKind: "AGENT", tierId: null, agentAccountId: ACC.KTH, name: "net", status: "ACTIVE", validFrom: "2026-01-01", validTo: null, version: 1, priority: 0, updatedAt: new Date() });
  for (const p of ["raya", "hin-daeng"]) await ins("AgentRate", { id: rid("rate"), tenantId: tA, rateCardId: card, productKind: "TRIP", productId: PRD[p]!.id, optionId: null, paxTypeId: null, cabinTypeId: null, mode: "NET", valueBp: null, valueMinor: 280_000, currency: "THB", priority: 0, active: true, updatedAt: new Date() });
  const cap = (acc: string, en: boolean, pct: number) => ({ key: "agency.comm.discountFromCommission", scope: "AGENT", scopeId: acc, value: { enabled: en, capPct: pct } });
  await setV(tA, "own", [cap(ACC.PTD!, true, 5), cap(ACC.BPT!, true, 5), cap(ACC.SST!, true, 5), { key: "agency.comm.clawbackOnCancel", scope: "AGENT", scopeId: ACC.PTD, value: false }]); // ภาพ 04b: ร้านตั้ง A23 "ยกเลิกแล้วไม่ดึงค่าคอมฯ คืน"
  const agu = await ins("AgentUser", { id: rid("agu"), identityId: IDT.PTD, displayName: "คุณมาลี (ภูเก็ตทราเวลเดสก์)", role: "SALES", status: "ACTIVE", updatedAt: new Date() });
  await ins("AgentAccountMember", { id: rid("am"), tenantId: tA, agentAccountId: ACC.PTD, agentUserId: agu, role: "SALES", active: true, addedByAgentUserId: agu, updatedAt: new Date() });
  await fn(AG, "installAgencyPricingPort")();
  const create = (k: string, i: Rec, c = "own") => fn(LK, "createAgentLink")(ctx(c), { idempotencyKey: `qcA18b${hex(6)}`, ...i });
  const LNK: Record<string, Rec> = {};
  const mk = async (name: string, i: Rec) => { const r = R(await create(name, i)); ok(r.ok === true, `สร้าง ${name}: ${fmt(r)}`); LNK[name] = R(r.link); return R(r.link); };
  await mk("L1", { agentAccountId: ACC.PTD, productId: PRD.raya!.id, discountBp: 500, showBrand: true });
  await mk("L2", { agentAccountId: ACC.PTD, showBrand: false });
  await mk("L3", { agentAccountId: ACC.KTH, showBrand: true });
  await mk("L4", { agentAccountId: ACC.BPT, unitId: U1, discountBp: 300, showBrand: true });
  await mk("L5", { agentAccountId: ACC.SST, showBrand: false });
  await mk("L6", { agentAccountId: ACC.KTH, productId: PRD["hin-daeng"]!.id, showBrand: true });
  await mk("L7", { agentAccountId: ACC.BPT, productId: PRD.phiphi!.id, showBrand: true });
  await mk("L8", { agentAccountId: ACC.PTD, productId: PRD.raya!.id, discountBp: 500, showBrand: true }); // เพิกถอนกลางทาง (ข้อ B)
  await q(`UPDATE "AgentLink" SET "expiresAt" = now() - interval '9 days' WHERE id = $1`, [LNK.L4!.id]);
  { const r = R(await fn(LK, "revokeAgentLink")(ctx("own"), { linkId: LNK.L6!.id })); ok(r.ok === true, `เพิกถอน L6 ${fmt(r)}`); }
  // ── รอบ (อนาคตตามนาฬิกาจริง · เซิร์ฟเวอร์ --base ใช้นาฬิกาจริง) ──
  const ymdBkk = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  let depN = 0;
  const mkDep = async (k = "raya", days = 12) => {
    const p = PRD[k]!; const date = ymdBkk(new Date(Date.now() + (days + (++depN % 3)) * 86_400_000)); const startsAt = new Date(new Date(`${date}T08:00:00+07:00`).getTime() + depN * 60_000); const id = rid("d");
    await ins("TripDeparture", { id, tenantId: k === "b" ? tB : tA, unitId: p.unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 9 * 3_600_000), status: "OPEN", capacity: 40, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    return { id, date };
  };
  let ipN = 0;
  const ck = () => { ipN++; return String(fn(PUB, "bookClientKey")(`100.72.${(ipN >> 8) & 255}.${ipN & 255}`)); };
  const nonce = (purpose: "hold" | "confirm") => String(fn(BK, "issueBookFormNonce")({ now: new Date(Date.now() - 5_000), scope: { tenantId: tA, purpose } }));
  let phoneN = 0;
  const phone = () => `08${String(Number.parseInt(hex(2), 16) % 10_000).padStart(4, "0")}${String(++phoneN).padStart(4, "0")}`;
  /** เส้นจองสาธารณะจริง (ตัวโหลดของหน้า): สรุป → ถือ → หน้ายืนยัน → ยืนยัน */
  const flow = async (o: { a?: string; stop?: "summary" | "checkout"; between?: () => Promise<void> } = {}) => {
    const dep = await mkDep(); const t = String(fn(PUB, "bookSlotToken")(tA, dep.id)); const c = ck();
    const sq: Rec = { "n.ADULT": "2", ...(o.a ? { a: o.a } : {}) };
    const qs = R(await fn(BK, "quoteBookSelection")({ shop: SA, productSlug: PRD.raya!.slug, query: { d: dep.date, t, ...sq }, acceptLanguage: "th", clientKey: c }));
    ok(qs.ok === true, `สรุป ${fmt(qs)}`); const total = Number(R(qs.summary).totalSatang);
    if (o.stop === "summary") return { qs, total, dep };
    const h = R(await fn(BK, "startBookHold")({ shop: SA, productSlug: PRD.raya!.slug, form: { d: dep.date, t, ...sq, nonce: nonce("hold"), seen: String(total) }, acceptLanguage: "th", clientKey: c }));
    ok(h.ok === true, `ถือ ${fmt(h)}`);
    if (o.between) await o.between();
    const co = R(await fn(BK, "loadBookCheckout")({ shop: SA, basketToken: h.basketToken, sel: h.sel, lang: "th", acceptLanguage: "th", clientKey: c }));
    if (o.stop === "checkout") return { qs, total, dep, h, co };
    ok(co.ok === true, `หน้ายืนยัน ${fmt(co)}`);
    const cf = R(await fn(BK, "confirmBookHold")({ shop: SA, basketToken: h.basketToken, sel: h.sel, form: { name: "Anna Müller", phone: phone(), email: "", accept: "on", nonce: nonce("confirm"), seen: String(total) }, clientKey: c }));
    ok(cf.ok === true, `ยืนยัน ${fmt(cf)}`);
    const bid = String((await q<{ id: string }>(`SELECT id FROM "TripBooking" WHERE "publicTokenHash" = $1`, [sha256hex(String(cf.token))]))[0]?.id ?? "");
    return { qs, total, dep, h, co, cf, bid, token: String(cf.token) };
  };
  const lineKinds = (s: Rec) => A(s.lines).map((l) => [l.kind, Number(l.amountSatang), R(l.label).text ?? null]);

  await st("S-1", "VM ของจอ (เจ้าของ): D8 = ลิงก์ทั้งร้าน + ของหน่วยนี้/ทริปของหน่วยนี้ (ไม่มีลิงก์ทริปหน่วยกระบี่) · สถานะคิดแล้ว · URL = ต้นทางแอป + /book/<ร้าน>[/t/<ทริป>]?a=<รหัส> (หรือ null) · คอมฯ 15% / ราคาเน็ต · ข้อมูลฟอร์ม (เพดาน 5% · อายุ 365 วัน · พนักงานขายของเอเจนซี่) · canManage", async () => {
    await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED', "suspendedAt" = now() WHERE id = $1`, [ACC.SST]);
    const r = R(await fn(VMM, "loadAgentLinksVM")(ctx("own"), { unitId: U1 })); ok(r.ok === true, fmt(r));
    const vm = R(r.vm); const ls = A(vm.links); const by = (k: string) => ls.find((l) => l.id === LNK[k]!.id) ?? {};
    eq(["L1", "L2", "L3", "L4", "L5", "L6", "L7", "L8"].map((k) => ls.some((l) => l.id === LNK[k]!.id)), [true, true, true, true, true, true, false, true], "D8");
    eq(["L1", "L3", "L4", "L5", "L6"].map((k) => by(k).status), ["ACTIVE", "ACTIVE", "EXPIRED", "SUSPENDED", "REVOKED"], "สถานะ");
    const url = String(by("L1").url ?? "");
    ok(by("L1").url === null || url.endsWith(`/book/${SA}/t/${PRD.raya!.slug}?a=${String(LNK.L1!.code)}`), `URL ${url}`);
    ok(by("L2").url === null || String(by("L2").url).endsWith(`/book/${SA}?a=${String(LNK.L2!.code)}`), "URL ทั้งร้าน");
    eq([by("L1").ratePct, by("L1").net, by("L3").net, by("L1").discountPct, by("L2").discountPct, by("L1").createdBy], ["15", false, true, "5", null, "นภา ศรีสุข"], "บรรทัดเอเจนซี่");
    const ptd = A(vm.agents).find((a) => a.id === ACC.PTD) ?? {};
    eq([R(ptd.cap), ptd.expiryDays, A(ptd.sales).map((s) => s.name), vm.canManage, vm.unrestricted], [{ enabled: true, capPct: 5 }, 365, ["คุณมาลี (ภูเก็ตทราเวลเดสก์)"], true, true], "ข้อมูลฟอร์ม");
    await q(`UPDATE "AgentAccount" SET status = 'ACTIVE', "suspendedAt" = NULL WHERE id = $1`, [ACC.SST]);
  });
  await st("S-2", "สิทธิ์ของจอ: ผู้ดูอย่างเดียว (agency.account.view) canManage false และบริการสร้าง/เพิกถอน ⇒ FORBIDDEN ไม่มีแถวใหม่ · ผู้ถูกจำกัดหน่วย: scopeUnits [ทัวร์ภูเก็ต] · ลิงก์ทั้งร้าน ⇒ UNIT_REQUIRED · ไม่มีสิทธิ์ agency ⇒ FORBIDDEN · ร้านอื่นไม่เห็นลิงก์", async () => {
    const v = R(await fn(VMM, "loadAgentLinksVM")(ctx("vw"), { unitId: U1 })); ok(v.ok === true, fmt(v)); eq(R(v.vm).canManage, false, "canManage");
    const n0 = (await q(`SELECT 1 FROM "AgentLink" WHERE "tenantId" = $1`, [tA])).length;
    const c = R(await create("x", { agentAccountId: ACC.PTD, productId: PRD.raya!.id, showBrand: true }, "vw")); const rv = R(await fn(LK, "revokeAgentLink")(ctx("vw"), { linkId: LNK.L1!.id }));
    eq([c.code, rv.code, (await q(`SELECT 1 FROM "AgentLink" WHERE "tenantId" = $1`, [tA])).length, (await q<{ r: unknown }>(`SELECT "revokedAt" AS r FROM "AgentLink" WHERE id = $1`, [LNK.L1!.id]))[0]?.r ?? null], ["FORBIDDEN", "FORBIDDEN", n0, null], "ผู้ดู");
    const rs = R(await fn(VMM, "loadAgentLinksVM")(ctx("rs"), { unitId: U1 })); ok(rs.ok === true, fmt(rs));
    eq([R(rs.vm).unrestricted, R(rs.vm).scopeUnits], [false, ["ทัวร์ภูเก็ต"]], "ผู้ถูกจำกัดหน่วย");
    const shop = R(await create("x", { agentAccountId: ACC.PTD, showBrand: true }, "rs")); eq([shop.code, shop.reason], ["VALIDATION", "UNIT_REQUIRED"], "ลิงก์ทั้งร้าน");
    const u2 = R(await fn(VMM, "loadAgentLinksVM")(ctx("rs"), { unitId: U2 })); eq(u2.code, "NOT_FOUND", "หน่วยที่ไม่ได้ดูแล");
    const b = R(await fn(VMM, "loadAgentLinksVM")(ctx("ob", tB), { unitId: UB })); ok(b.ok === true, fmt(b)); eq(A(R(b.vm).links).length, 0, "ร้าน B");
    const x = R(await fn(VMM, "loadAgentLinksVM")(ctx("ob", tB), { unitId: U1 })); eq(x.code, "NOT_FOUND", "หน่วยร้านอื่น");
  });
  let F1: Rec = {};
  await st("S-3", "หน้าจอง §5 ข: สรุปผ่านลิงก์ 5% = บรรทัดผู้ใหญ่ 7,000.00 (ก่อนลด) · ค่าอุทยาน 1,200.00 · \"ส่วนลดจาก ภูเก็ตทราเวลเดสก์\" −350.00 · รวม 7,850.00 · หน้ายืนยัน/หน้าการจองบรรทัดเดียวกัน + แถบจากตะกร้า + link.agentName · ไม่มีอัตราคอมฯ ใน VM", async () => {
    F1 = await flow({ a: String(LNK.L1!.code) });
    const s = R(R(F1.qs).summary);
    eq([lineKinds(s), s.totalSatang], [[["SEAT", 700_000, "ผู้ใหญ่"], ["EXTRA", 120_000, "ค่าเข้าอุทยาน · ผู้ใหญ่"], ["AGENT_DISCOUNT", -35_000, "ภูเก็ตทราเวลเดสก์"]], 785_000], "สรุปหน้าทริป");
    const co = R(R(F1.co).vm); eq([lineKinds(R(co.summary)), co.agent], [lineKinds(s), { name: "ภูเก็ตทราเวลเดสก์" }], "หน้ายืนยัน");
    const res = R(await fn(BK, "openBookReservation")({ shop: SA, token: F1.token, lang: "th", acceptLanguage: "th", clientKey: ck() })); ok(res.ok === true, fmt(res));
    const rv = R(res.vm); eq([A(rv.lines).map((l) => [l.kind, Number(l.amountSatang)]), rv.totalSatang, rv.link], [[["SEAT", 700_000], ["EXTRA", 120_000], ["AGENT_DISCOUNT", -35_000]], 785_000, { agentName: "ภูเก็ตทราเวลเดสก์" }], "หน้าการจอง");
    const js = JSON.stringify([F1.qs, F1.co, res]); ok(!/commission|rateBp|"1500"|15%/i.test(js), "VM หน้าลูกค้ามีอัตราคอมฯ");
    const pg2 = R(await fn(PUB, "openBookProduct")({ shop: SA, productSlug: PRD.raya!.slug, query: { a: LNK.L1!.code }, clientKey: ck(), countView: false })); eq(pg2.agent, { name: "ภูเก็ตทราเวลเดสก์" }, "แถบหน้าทริป");
  });
  await st("S-4", "showBrand ปิด (L2 ทั้งร้าน): ป้าย \"ส่วนลดพิเศษ\" (label null · ไม่มีส่วนลดของ L2 ⇒ ไม่มีบรรทัด) · ไม่มีแถบ · ไม่มีชื่อเอเจนซี่ที่ใดใน VM ของหน้าทริป/หน้าร้าน/หน้ายืนยัน/หน้าการจอง · ลิงก์ราคาเน็ต (L3) · หมดอายุ (L4) · ระงับ (L5) · รหัสผิด ⇒ ไม่มีแถบ ราคาปกติ 8,200.00", async () => {
    await q(`UPDATE "AgentLink" SET "discountBp" = 500 WHERE id = $1`, [LNK.L2!.id]);
    const f = await flow({ a: String(LNK.L2!.code) });
    const s = R(R(f.qs).summary);
    eq([lineKinds(s), s.totalSatang], [[["SEAT", 700_000, "ผู้ใหญ่"], ["EXTRA", 120_000, "ค่าเข้าอุทยาน · ผู้ใหญ่"], ["AGENT_DISCOUNT", -35_000, null]], 785_000], "ส่วนลดพิเศษ");
    const res = R(await fn(BK, "openBookReservation")({ shop: SA, token: f.token, lang: "th", acceptLanguage: "th", clientKey: ck() }));
    const pg2 = R(await fn(PUB, "openBookProduct")({ shop: SA, productSlug: PRD.raya!.slug, query: { a: LNK.L2!.code }, clientKey: ck(), countView: false }));
    const sh = R(await fn(PUB, "openBookShop")({ shop: SA, query: { a: LNK.L2!.code }, clientKey: ck() }));
    eq([pg2.agent, sh.agent, R(R(f.co).vm).agent, R(res.vm).link], [null, null, null, { agentName: null }], "ไม่มีแถบ");
    ok(!JSON.stringify([f.qs, f.co, res, pg2, sh]).includes("ภูเก็ตทราเวลเดสก์"), "มีชื่อเอเจนซี่ใน VM");
    await q(`UPDATE "AgentAccount" SET status = 'SUSPENDED' WHERE id = $1`, [ACC.SST]);
    for (const [k, code] of [["L3", LNK.L3!.code], ["L4", LNK.L4!.code], ["L5", LNK.L5!.code], ["bad", "Zz" + String(LNK.L1!.code).slice(2)]] as const) {
      const x = await flow({ a: String(code), stop: "summary" }); const o = R(await fn(PUB, "openBookProduct")({ shop: SA, productSlug: PRD.raya!.slug, query: { a: code }, clientKey: ck(), countView: false }));
      eq([R(R(x.qs).summary).totalSatang, lineKinds(R(R(x.qs).summary)).some((l) => l[0] === "AGENT_DISCOUNT"), o.agent], [820_000, false, null], `ลิงก์ ${k}`);
    }
    await q(`UPDATE "AgentAccount" SET status = 'ACTIVE' WHERE id = $1`, [ACC.SST]);
  });
  await st("S-5", "ลิงก์เพิกถอนหลังถือ (L8): หน้ายืนยัน ⇒ PRICE_CHANGED reason LINK · ยอดตอนถือ 7,850.00 → ยอดใหม่ 8,200.00 · มีถือใหม่ · ไม่มีการจองใหม่", async () => {
    const before = Number((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "tenantId" = $1`, [tA]))[0]!.n);
    const x = await flow({ a: String(LNK.L8!.code), stop: "checkout", between: async () => { const r = R(await fn(LK, "revokeAgentLink")(ctx("own"), { linkId: LNK.L8!.id })); ok(r.ok === true, fmt(r)); } });
    const co = R(x.co);
    eq([co.ok, co.code, co.reason, co.heldTotalSatang, co.totalSatang, !!co.rehold], [false, "PRICE_CHANGED", "LINK", 785_000, 820_000, true], "ราคาเปลี่ยน");
    eq(Number((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripBooking" WHERE "tenantId" = $1`, [tA]))[0]!.n), before, "ไม่มีการจองใหม่");
  });
  // ── ฟิกซ์เจอร์การ์ดผล (SQL ตรง · ประกาศ): F1 จ่ายครบ · +2 การจองผ่าน L1 = เดินทางแล้ว / ยกเลิกคืน 50% · ยอดเปิดดู ──
  const F2 = await flow({ a: String(LNK.L1!.code) }); const F3 = await flow({ a: String(LNK.L1!.code) });
  const today = ymdBkk(new Date());
  const pay = async (bid: string, paid: number, refunded = 0) => {
    await ins("TripMoneyEvent", { id: rid("me"), tenantId: tA, unitId: U1, bookingId: bid, kind: "RECEIVED", amountSatang: paid, passThroughSatang: 120_000, vatSatang: 0, tender: "TRANSFER", postingStatus: "UNPOSTED", postingAttempts: 0, idempotencyKey: `qc:${hex(8)}`, createdAt: new Date(), updatedAt: new Date() });
    if (refunded) await ins("TripMoneyEvent", { id: rid("me"), tenantId: tA, unitId: U1, bookingId: bid, kind: "REFUNDED", amountSatang: refunded, passThroughSatang: 120_000, vatSatang: 0, tender: "TRANSFER", postingStatus: "UNPOSTED", postingAttempts: 0, idempotencyKey: `qc:${hex(8)}`, createdAt: new Date(), updatedAt: new Date() });
  };
  await q(`UPDATE "TripBooking" SET status = 'PAID', "paidSatang" = 785000 WHERE id = $1`, [F1.bid]); await pay(String(F1.bid), 785_000);
  await q(`UPDATE "TripBooking" SET status = 'TRAVELLED', "paidSatang" = 785000 WHERE id = $1`, [F2.bid]); await pay(String(F2.bid), 785_000);
  await q(`UPDATE "TripBooking" SET status = 'CANCELLED', "paidSatang" = 785000, "refundedSatang" = 452500 WHERE id = $1`, [F3.bid]); await pay(String(F3.bid), 785_000, 452_500);
  await ins("TripLinkStat", { id: rid("ls"), tenantId: tA, unitId: U1, day: today, channel: "WEB", linkId: LNK.L1!.id, agentAccountId: ACC.PTD, views: 214, updatedAt: new Date() });
  await ins("TripLinkStat", { id: rid("ls"), tenantId: tA, unitId: U1, day: today, channel: "WEB", linkId: LNK.L2!.id, agentAccountId: ACC.PTD, views: 57, updatedAt: new Date() });
  const rangeOf = (ymd: string): string => (ymd.slice(0, 7) === today.slice(0, 7) ? "this" : "next");
  await st("S-6", "การ์ดผล (เดือนของวันเดินทาง): ต่อลิงก์ L1 = เปิดดู 214 (D3 ตามวันที่เปิด) · ส่วนลด/ถึงกำหนด/รอเดินทาง ตรงกับ linkResults รอบ a ทุกสตางค์ · แถว: เดินทางแล้ว = ถึงกำหนด 700.00 · ยกเลิกคืน 50% = ถึงกำหนด + \"เก็บ 50%\" · จ่ายครบ = รอเดินทาง · ไม่มีชื่อลูกค้า", async () => {
    const dates = (await q<{ d: string }>(`SELECT "travelDate"::text AS d FROM "TripBooking" WHERE id = ANY($1::text[])`, [[F1.bid, F2.bid, F3.bid]])).map((x) => x.d);
    ok(new Set(dates.map((d) => d.slice(0, 7))).size === 1, `วันเดินทางคนละเดือน ${fmt(dates)} — รันใหม่วันอื่น`);
    const rr = rangeOf(dates[0]!);
    const r = R(await fn(VMM, "loadAgentLinksVM")(ctx("own"), { unitId: U1, agentId: ACC.PTD, linkId: LNK.L1!.id, range: rr })); ok(r.ok === true, fmt(r));
    const res = R(R(r.vm).results); const l1 = A(res.links)[0] ?? {};
    const base = R(await fn(TRI, "linkResults")(ctx("own"), { linkIds: [LNK.L1!.id], from: res.from, to: res.to })); const b1 = A(base.links)[0] ?? {};
    eq([l1.views, l1.bookings, l1.discountSatang, l1.dueSatang, l1.awaitingSatang], [rr === "this" ? 214 : 0, b1.bookings, b1.discountGivenSatang, b1.dueSatang, b1.awaitingSatang], "ต่อลิงก์ = linkResults");
    const row = (bid: unknown) => A(res.rows).find((x) => x.code === codeOf.get(String(bid))) ?? {};
    const codeOf = new Map((await q<{ id: string; code: string }>(`SELECT id, code FROM "TripBooking" WHERE id = ANY($1::text[])`, [[F1.bid, F2.bid, F3.bid]])).map((x) => [x.id, x.code]));
    eq([row(F2.bid).bucket, row(F2.bid).commissionSatang, row(F3.bid).bucket, R(row(F3.bid).note), row(F1.bid).bucket], ["DUE", 70_000, "DUE", { kind: "KEPT", pct: 50 }, "AWAITING"], "แถว");
    ok(!JSON.stringify(r).includes("Anna Müller"), "มีชื่อลูกค้า");
    const csv = R(await fn(VMM, "exportAgentLinkResultsCsv")(ctx("own"), { unitId: U1, agentId: ACC.PTD, range: rr })); ok(csv.ok === true && String(csv.csv).split("\r\n")[0] === "booking_code,travel_date,sale_satang,agent_discount_satang,effective_commission_satang,status,link_code", fmt(csv));
  });
  await st("S-7", "m-6: รายการจอง ช่อง \"link\" = การจองผ่านลิงก์ + ชื่อเอเจนซี่ (attributedAgentOf) · \"direct\" ไม่รวมลิงก์ · ทุกช่องทาง = direct + agent + link · รายงานช่องทาง: กลุ่ม LINK (movedFrom DIRECT) · ผลรวมทุกกลุ่ม = ยอดรวมเดิม", async () => {
    const L = async (channel: string) => R(R(await fn(TRI, "loadBookingListVM")(ctx("own"), { unitId: U1, when: "all", channel })).vm);
    const all = await L("all"), dir = await L("direct"), ag = await L("agent"), lk = await L("link");
    ok(A(lk.rows).length >= 4 && A(lk.rows).every((x) => R(x.link).agentName === "ภูเก็ตทราเวลเดสก์"), `link ${fmt(A(lk.rows).map((x) => x.link))}`);
    eq([A(dir.rows).filter((x) => x.link).length, Number(all.total), A(all.rows).filter((x) => x.link).length], [0, Number(dir.total) + Number(ag.total) + Number(lk.total), Number(lk.total)], "ตัวกรอง");
  });
  await st("S-8", "รายงานช่องทาง (ฐานวันเดินทาง วันนี้ถึง +30 วัน): กลุ่ม LINK มีเฉพาะเมื่อมีการจองผ่านลิงก์ · movedFrom [DIRECT] · Σ ยอดขาย/การจองของทุกกลุ่ม = ยอดรวมของรายงาน", async () => {
    const to = ymdBkk(new Date(Date.now() + 30 * 86_400_000));
    const r = R(await fn(TRI, "loadTripReportVM")(ctx("own"), { unitId: U1, tab: "channel", from: today, to })); ok(r.ok === true, fmt(r));
    const vm = R(r.vm); const gs = A(R(vm.channelsTab).groups); const link = gs.find((g) => g.group === "LINK") ?? {};
    eq([link.movedFrom, Number(link.bookings), Number(link.cancelledBookings)], [["DIRECT"], 2, 1], "กลุ่ม LINK (จ่ายแล้ว/เดินทางแล้ว/ยกเลิก)");
    const tot = R(vm.totals); eq([gs.reduce((s, g) => s + Number(g.salesSatang), 0), gs.reduce((s, g) => s + Number(g.bookings), 0)], [Number(tot.salesSatang), Number(tot.bookings)], "ผลรวมเท่าเดิม");
  });

  // ═══════════════ B · เซิร์ฟเวอร์จริง ═══════════════
  console.log("\n── B: เซิร์ฟเวอร์จริง (--base) ──");
  const skipNoBase = () => { if (!BASE) throw new SkipErr("ไม่มี --base"); };
  const sess = async (k: string, t = tA) => {
    const token = `a18bqc${randomBytes(24).toString("base64url")}`;
    await ins("Session", { id: rid("se"), userId: USR[k], tokenHash: sha256hex(token), userAgent: "a18bqc", idleExpiresAt: new Date(Date.now() + 2 * 3_600_000), expiresAt: new Date(Date.now() + 2 * 3_600_000) });
    return { token, cookie: `shark_session=${token}; shark_tenant=${t}; LOCALE=th` };
  };
  const exe = (() => { const d = join(process.env.HOME ?? "/root", ".cache/ms-playwright"); try { return readdirSync(d).filter((x) => x.startsWith("chromium-")).map((x) => join(d, x, "chrome-linux/chrome")).find((p) => existsSync(p)) ?? "/usr/bin/chromium-browser"; } catch { return "/usr/bin/chromium-browser"; } })();
  const browser = async () => (BR ??= await (createRequire(import.meta.url)("/tmp/pef/node_modules/playwright-core") as { chromium: { launch(o: object): Promise<unknown> } }).chromium.launch({ executablePath: exe, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] }));
  let ipB = 0;
  const xff = () => { ipB++; return `100.73.${(ipB >> 8) & 255}.${ipB & 255}`; };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const page = async (o: { w?: number; cookie?: string; locale?: string } = {}): Promise<any> => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const b: any = await browser(); const c = await b.newContext({ viewport: { width: o.w ?? 1440, height: 1000 }, deviceScaleFactor: 1, extraHTTPHeaders: { "x-forwarded-for": xff(), "accept-language": o.locale ?? "th" } });
    if (o.cookie) await c.addCookies(o.cookie.split("; ").map((kv: string) => { const [name, ...v] = kv.split("="); return { name, value: v.join("="), domain: "127.0.0.1", path: "/" }; }));
    const p = await c.newPage(); p.setDefaultTimeout(60_000); return p;
  };
  const tid = (k: string) => `[data-testid="${k}"]`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const txt = async (p: any, sel: string) => String(await p.locator(sel).first().innerText()).replace(/\s+/g, " ");
  const prodUrl = (a: string, dep: { id: string; date: string }, lang = "th") => `${BASE}/book/${SA}/t/${PRD.raya!.slug}?lang=${lang}&a=${encodeURIComponent(a)}&m=${dep.date.slice(0, 7)}&d=${dep.date}&t=${String(fn(PUB, "bookSlotToken")(tA, dep.id))}&n.ADULT=2`;
  const shopPath = `/app/u/${await unitSlug(U1)}/trips/agents/links`;
  // ═══════════════ ภาพ RENDER (--shots) ═══════════════
  if (SHOTS && BASE) {
    console.log(`\n── ภาพ RENDER → ${SHOTS} ──`);
    mkdirSync(SHOTS, { recursive: true });
    const so = await sess("own"); const sv = await sess("vw"); const sb = await sess("ob", tB); const sr = await sess("rs");
    const dates = (await q<{ d: string }>(`SELECT "travelDate"::text AS d FROM "TripBooking" WHERE id = $1`, [F1.bid]))[0]!.d;
    const q0 = `?ra=${ACC.PTD}&rr=${rangeOf(dates)}`;
    const shot = async (name: string, url: string, o: { w: number; cookie?: string; locale?: string; act?: (p: { click(s: string): Promise<void>; fill(s: string, v: string): Promise<void>; selectOption(s: string, v: string): Promise<void>; waitForSelector(s: string): Promise<void>; check(s: string): Promise<void>; locator(s: string): { first(): { click(): Promise<void> } } }) => Promise<void>; full?: boolean; el?: string }) => {
      const cookie = o.cookie?.replace("LOCALE=th", `LOCALE=${o.locale ?? "th"}`);
      const p = await page({ w: o.w, cookie, locale: o.locale });
      try {
        await p.goto(url, { waitUntil: "networkidle" }); await sleep(400);
        if (o.act) { await o.act(p); await sleep(500); }
        const over = await p.evaluate(() => { const W = document.documentElement.clientWidth; return [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > W + 1 && getComputedStyle(e).position !== "fixed"; }).length; });
        if (o.el) await p.locator(o.el).first().screenshot({ path: join(SHOTS, `${name}.png`) });
        else await p.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: o.full !== false });
        console.log(`  📷 ${name}${over ? ` ⚠️ ล้นแนวนอน ${over}` : ""}`);
      } catch (e) { console.log(`  ⚠️ ${name}: ${errMsg(e)}`); } finally { await p.context().close(); }
    };
    for (const loc of ["th", "en"]) for (const w of [1440, 390]) await shot(`main-${loc}-${w}`, `${BASE}${shopPath}${q0}`, { w, cookie: so.cookie, locale: loc });
    for (const w of [1440, 390]) {
      await shot(`st-empty-${w}`, `${BASE}/app/u/${await unitSlug(UB)}/trips/agents/links`, { w, cookie: sb.cookie });
      await shot(`st-form-${w}`, `${BASE}${shopPath}`, { w, cookie: so.cookie, full: false, act: async (p) => { await p.click(tid("trips-agent-links-create")); await p.selectOption(tid("trips-agent-link-form-agent"), ACC.PTD!); await p.check('input[name="al-scope"][value="PRODUCT"]'); await p.selectOption(tid("trips-agent-link-form-product"), PRD.raya!.id); await p.fill(tid("trips-agent-link-form-discount"), "5"); } });
      await shot(`st-overcap-${w}`, `${BASE}${shopPath}`, { w, cookie: so.cookie, full: false, act: async (p) => { await p.click(tid("trips-agent-links-create")); await p.selectOption(tid("trips-agent-link-form-agent"), ACC.PTD!); await p.fill(tid("trips-agent-link-form-discount"), "10"); await p.click(tid("trips-agent-link-form-submit")); await p.waitForSelector(tid("trips-agent-link-form-error")); } });
      await shot(`st-net-${w}`, `${BASE}${shopPath}`, { w, cookie: so.cookie, full: false, act: async (p) => { await p.click(tid("trips-agent-links-create")); await p.selectOption(tid("trips-agent-link-form-agent"), ACC.KTH!); } });
      await shot(`st-unitonly-${w}`, `${BASE}${shopPath}`, { w, cookie: sr.cookie, full: false, act: async (p) => { await p.click(tid("trips-agent-links-create")); } });
      await shot(`st-created-${w}`, `${BASE}${shopPath}`, { w, cookie: so.cookie, full: false, act: async (p) => { await p.click(tid("trips-agent-links-create")); await p.selectOption(tid("trips-agent-link-form-agent"), ACC.PTD!); await p.check('input[name="al-scope"][value="PRODUCT"]'); await p.selectOption(tid("trips-agent-link-form-product"), PRD.raya!.id); await p.fill(tid("trips-agent-link-form-discount"), "5"); await p.click(tid("trips-agent-link-form-submit")); await p.waitForSelector(tid("trips-agent-link-created")); } });
      await shot(`st-revoke-${w}`, `${BASE}${shopPath}`, { w, cookie: so.cookie, full: false, act: async (p) => { await p.locator(`[data-link="${LNK.L1!.id}"]:visible ${tid("trips-agent-link-revoke")}`).first().click(); await p.waitForSelector(tid("trips-agent-link-revoke-dialog")); } });
      await shot(`st-readonly-${w}`, `${BASE}${shopPath}${q0}`, { w, cookie: sv.cookie });
    }
    // หน้าจองสาธารณะ
    const dep = await mkDep();
    for (const w of [1440, 390]) {
      await shot(`book-product-${w}`, prodUrl(String(LNK.L1!.code), dep), { w });
      await shot(`book-product-anon-${w}`, prodUrl(String(LNK.L2!.code), dep), { w });
      await shot(`book-res-${w}`, `${BASE}/book/${SA}/my/${String(F1.token)}?lang=th`, { w });
    }
    for (const w of [1440, 390]) {
      const d2 = await mkDep(); const p = await page({ w });
      try {
        await p.goto(prodUrl(String(LNK.L1!.code), d2), { waitUntil: "networkidle" });
        await sleep(1500); await p.locator('form button[type="submit"]:visible').filter({ hasText: /ถือที่/ }).first().click(); await p.waitForURL(/\/c\//);
        await sleep(400); await p.screenshot({ path: join(SHOTS, `book-checkout-${w}.png`), fullPage: true }); console.log(`  📷 book-checkout-${w}`);
        const l = R(R(await create("Lx", { agentAccountId: ACC.PTD, productId: PRD.raya!.id, discountBp: 500, showBrand: true })).link);
        await p.goto(prodUrl(String(l.code), await mkDep()), { waitUntil: "networkidle" });
        await sleep(1500); await p.locator('form button[type="submit"]:visible').filter({ hasText: /ถือที่/ }).first().click(); await p.waitForURL(/\/c\//);
        await fn(LK, "revokeAgentLink")(ctx("own"), { linkId: l.id }); await p.reload({ waitUntil: "networkidle" }); await sleep(400);
        await p.screenshot({ path: join(SHOTS, `book-pricechanged-${w}.png`), fullPage: true }); console.log(`  📷 book-pricechanged-${w}`);
      } catch (e) { console.log(`  ⚠️ checkout ${w}: ${errMsg(e)}`); } finally { await p.context().close(); }
    }
    const sbk = `/app/u/${await unitSlug(U1)}/trips/bookings?when=all&ch=link`;
    for (const w of [1440, 390]) await shot(`bookings-link-${w}`, `${BASE}${sbk}`, { w, cookie: so.cookie });
  }
  await st("B-1", "เดินเส้นจองผ่านลิงก์บนหน้าเว็บจริง (ไทย): หน้าทริป ?a= เห็นแถบ \"จองผ่าน ภูเก็ตทราเวลเดสก์\" + ส่วนลด −฿350.00 + รวม ฿7,850.00 → กดถือที่ → หน้ายืนยันยอด ฿7,850.00 + แถบ → กรอกผู้จองแล้วยืนยัน → หน้าการจอง ฿7,850.00 + \"จองผ่าน …\" + \"เลื่อนวัน/เปลี่ยนจำนวนเองไม่ได้\" · การจองมี linkId + แถวคอมฯ PAYOUT", async () => {
    skipNoBase();
    const dep = await mkDep(); const p = await page();
    try {
      await p.goto(prodUrl(String(LNK.L1!.code), dep), { waitUntil: "domcontentloaded" });
      eq([await txt(p, tid("book-agent-name")), (await txt(p, tid("book-agent-discount"))).includes("−฿350.00"), (await txt(p, tid("book-agent-discount"))).includes("ส่วนลดจาก ภูเก็ตทราเวลเดสก์")], ["ภูเก็ตทราเวลเดสก์", true, true], "หน้าทริป");
      ok((await p.locator("text=฿7,850.00").count()) > 0, "หน้าทริปไม่มี ฿7,850.00");
      await sleep(1500); await p.locator('form button[type="submit"]:visible').filter({ hasText: /ถือที่/ }).first().click();
      await p.waitForURL(/\/c\//, { timeout: 60_000 });
      eq([await txt(p, tid("book-total")), await txt(p, tid("book-agent-name"))], ["฿7,850.00", "ภูเก็ตทราเวลเดสก์"], "หน้ายืนยัน");
      await p.fill(tid("book-booker-name"), "Anna Müller"); await p.fill(tid("book-booker-phone"), phone()); await p.check(tid("book-accept"));
      await sleep(1200); await p.click(tid("book-pay-submit")); await p.waitForURL(/\/my\//, { timeout: 60_000 });
      eq([await txt(p, tid("book-res-agent")), (await txt(p, tid("book-agent-discount"))).includes("−฿350.00"), (await p.locator(tid("book-res-link-nochange")).count()) > 0], ["จองผ่าน ภูเก็ตทราเวลเดสก์", true, true], "หน้าการจอง");
      ok((await p.locator("text=฿7,850.00").count()) > 0, "หน้าการจองไม่มี ฿7,850.00");
      const b = (await q<Rec>(`SELECT b."linkId", b."agentAccountId", b."agentDiscountSatang", (SELECT count(*)::int FROM "AgentCommission" c WHERE c."bookingId" = b.id AND c."settleMode" = 'PAYOUT') AS n FROM "TripBooking" b WHERE b."departureId" = $1`, [dep.id]))[0] ?? {};
      eq([b.linkId, b.agentAccountId, Number(b.agentDiscountSatang), b.n], [LNK.L1!.id, null, 35_000, 1], "การจอง");
    } finally { await p.context().close(); }
  });
  await st("B-2", "showBrand ปิด (L2): HTML ที่เซิร์ฟเวอร์ส่ง + RSC payload ของหน้าทริป/หน้าร้าน ไม่มีชื่อเอเจนซี่ (ไทย/อังกฤษ/รหัส) ที่ใดเลย · มี \"ส่วนลดพิเศษ\" · ไม่มีอัตรา/คำว่าคอมมิชชัน · ตัวควบคุม: L1 มีชื่อใน HTML", async () => {
    skipNoBase();
    const dep = await mkDep();
    const get = async (url: string, rsc = false) => { const r = await fetch(url, { headers: { "x-forwarded-for": xff(), "accept-language": "th", ...(rsc ? { RSC: "1" } : {}) }, redirect: "manual" }); return { s: r.status, b: await r.text() }; };
    const pages = [await get(prodUrl(String(LNK.L2!.code), dep)), await get(prodUrl(String(LNK.L2!.code), dep), true), await get(`${BASE}/book/${SA}?a=${String(LNK.L2!.code)}`), await get(`${BASE}/book/${SA}?a=${String(LNK.L2!.code)}`, true), await get(prodUrl(String(LNK.L2!.code), dep, "en"))];
    eq(pages.map((x) => x.s), [200, 200, 200, 200, 200], "สถานะ");
    const leak = pages.map((x) => /ภูเก็ตทราเวลเดสก์|PTD|book-agent-bar|commission|คอมมิชชัน|ค่าคอมฯ/.test(x.b));
    eq(leak, [false, false, false, false, false], "เผยชื่อ/คอมฯ");
    ok(pages[0]!.b.includes("ส่วนลดพิเศษ") && pages[4]!.b.includes("Special discount"), "ไม่มีส่วนลดพิเศษ");
    const ctl = await get(prodUrl(String(LNK.L1!.code), dep)); ok(ctl.b.includes("ภูเก็ตทราเวลเดสก์") && ctl.b.includes("book-agent-bar"), "ตัวควบคุม L1");
  });
  await st("B-3", "เพิกถอนลิงก์กลางทาง (หน้าเว็บจริง): ถือด้วยลิงก์ (7,850.00) → ร้านเพิกถอน → เปิดหน้ายืนยันใหม่ = \"ราคาเปลี่ยน\" + ย่อหน้าเหตุจากลิงก์ + ยอดตอนถือ ฿7,850.00 → ตอนนี้ ฿8,200.00 + ปุ่มถือใหม่ (ต้องกดยืนยันใหม่) · ไม่มีการจอง", async () => {
    skipNoBase();
    const l = R((R(await create("L9", { agentAccountId: ACC.PTD, productId: PRD.raya!.id, discountBp: 500, showBrand: true })).link)); LNK.L9 = l;
    const dep = await mkDep(); const p = await page();
    try {
      await p.goto(prodUrl(String(l.code), dep), { waitUntil: "domcontentloaded" });
      await sleep(1500); await p.locator('form button[type="submit"]:visible').filter({ hasText: /ถือที่/ }).first().click();
      await p.waitForURL(/\/c\//, { timeout: 60_000 });
      eq(await txt(p, tid("book-total")), "฿7,850.00", "ถือ");
      ok(R(await fn(LK, "revokeAgentLink")(ctx("own"), { linkId: l.id })).ok === true, "เพิกถอน");
      await p.reload({ waitUntil: "domcontentloaded" });
      const box = await txt(p, tid("book-price-changed"));
      ok((await p.locator(tid("book-price-changed-link")).count()) === 1 && /฿7,850\.00/.test(box) && /฿8,200\.00/.test(box) && (await p.locator(tid("book-rehold")).count()) === 1, `กล่อง ${box}`);
      eq((await q(`SELECT 1 FROM "TripBooking" WHERE "departureId" = $1`, [dep.id])).length, 0, "ไม่มีการจอง");
    } finally { await p.context().close(); }
  });
  let captured: { id: string; body: string; ct: string } | null = null;
  await st("B-4", "จอร้าน (ผู้จัดการ · หน้าเว็บจริง): สร้างลิงก์ทริป ส่วนลด 10% ⇒ ข้อผิดพลาดเกินเพดาน \"ไม่เกิน 5%\" ไม่มีแถวใหม่ · เลือกเอเจนซี่ราคาเน็ต ⇒ คำเตือนราคาเน็ต + ช่องส่วนลดปิด · 5% ⇒ \"สร้างลิงก์แล้ว\" + URL /book/<ร้าน>/t/<ทริป>?a=<22 ตัว> + แถวในฐาน · เพิกถอนผ่านกล่องยืนยัน ⇒ revokedAt + ป้าย \"เพิกถอนแล้ว\"", async () => {
    skipNoBase();
    const s = await sess("mgr"); const p = await page({ cookie: s.cookie });
    try {
      p.on("request", (r: { method(): string; headers(): Record<string, string>; postData(): string | null }) => { const h = r.headers(); if (r.method() === "POST" && h["next-action"] && !captured && /agentAccountId/.test(r.postData() ?? "")) captured = { id: h["next-action"], body: r.postData() ?? "", ct: h["content-type"] ?? "text/plain;charset=UTF-8" }; });
      await p.goto(`${BASE}${shopPath}`, { waitUntil: "networkidle" });
      ok((await p.locator(tid("trips-agent-links")).count()) === 1, "ไม่มีจอ");
      const n0 = (await q(`SELECT 1 FROM "AgentLink" WHERE "tenantId" = $1`, [tA])).length;
      await p.click(tid("trips-agent-links-create"));
      await p.selectOption(tid("trips-agent-link-form-agent"), ACC.KTH!);
      ok((await p.locator(tid("trips-agent-link-form-net-warning")).count()) === 1 && (await p.locator(tid("trips-agent-link-form-discount-off")).isDisabled()), "คำเตือนราคาเน็ต");
      await p.selectOption(tid("trips-agent-link-form-agent"), ACC.PTD!);
      await p.check('input[name="al-scope"][value="PRODUCT"]'); await p.selectOption(tid("trips-agent-link-form-product"), PRD.raya!.id);
      await p.fill(tid("trips-agent-link-form-discount"), "10"); await p.click(tid("trips-agent-link-form-submit"));
      await p.waitForSelector(tid("trips-agent-link-form-error"));
      ok(/ไม่เกิน 5%/.test(await txt(p, tid("trips-agent-link-form-error"))), "ข้อความเกินเพดาน");
      eq((await q(`SELECT 1 FROM "AgentLink" WHERE "tenantId" = $1`, [tA])).length, n0, "ไม่มีแถวใหม่");
      await p.fill(tid("trips-agent-link-form-discount"), "5"); await p.click(tid("trips-agent-link-form-submit"));
      await p.waitForSelector(tid("trips-agent-link-created"));
      const row = (await q<Rec>(`SELECT id, code, "discountBp", "productId", "unitId" FROM "AgentLink" WHERE "tenantId" = $1 ORDER BY "createdAt" DESC LIMIT 1`, [tA]))[0] ?? {};
      eq([row.discountBp, row.productId, row.unitId, /^[A-Za-z0-9]{22}$/.test(String(row.code))], [500, PRD.raya!.id, U1, true], "แถว");
      await p.waitForFunction((c: string) => document.querySelector('[data-testid="trips-agent-link-created"]')?.textContent?.includes(c), String(row.code));
      const box = (await txt(p, tid("trips-agent-link-created"))).replace(/\s+/g, "");
      ok(/\/book\//.test(box) ? box.includes(`/book/${SA}/t/${PRD.raya!.slug}?a=${String(row.code)}`) : box.includes(String(row.code)), `URL ในผล ${box.slice(0, 200)}`);
      await p.click("text=เสร็จ");
      await p.locator(`[data-testid="trips-agent-link-row"][data-link="${String(row.id)}"]:visible ${tid("trips-agent-link-revoke")}`).click();
      await p.click(tid("trips-agent-link-revoke-confirm"));
      await p.waitForSelector(`[data-testid="trips-agent-link-row"][data-link="${String(row.id)}"][data-status="REVOKED"]`, { state: "attached" });
      ok((await q(`SELECT 1 FROM "AgentLink" WHERE id = $1 AND "revokedAt" IS NOT NULL AND NOT active`, [row.id])).length === 1, "เพิกถอนในฐาน");
    } finally { await p.context().close(); }
  });
  await st("B-5", "ผู้ดูอย่างเดียว: หน้า 200 + ป้ายดูอย่างเดียว · ไม่มีปุ่มสร้าง/เพิกถอน · ยิง server action \"สร้างลิงก์\" (ID จากหน้าผู้จัดการ) ตรงทาง HTTP ด้วยคุกกี้ผู้ดู ⇒ FORBIDDEN · ไม่มีแถวใหม่", async () => {
    skipNoBase();
    const s = await sess("vw"); const p = await page({ cookie: s.cookie });
    try {
      await p.goto(`${BASE}${shopPath}`, { waitUntil: "networkidle" });
      eq([await p.locator(tid("trips-agent-links-readonly-badge")).count(), await p.locator(tid("trips-agent-links-create")).count(), await p.locator(tid("trips-agent-link-revoke")).count()], [1, 0, 0], "ปุ่ม");
    } finally { await p.context().close(); }
    ok(captured, "ไม่ได้ action ID (B-4 ไม่ผ่าน)");
    const c = captured as unknown as { id: string; body: string; ct: string };
    const n0 = (await q(`SELECT 1 FROM "AgentLink" WHERE "tenantId" = $1`, [tA])).length;
    const body = c.body.replace(/alink:[0-9a-f-]+/, `alink:${hex(8)}`);
    const res = await fetch(`${BASE}${shopPath}`, { method: "POST", headers: { origin: BASE, "next-action": c.id, "content-type": c.ct, accept: "text/x-component", cookie: s.cookie, "x-forwarded-for": xff() }, body });
    const t = await res.text();
    ok(/FORBIDDEN/.test(t), `ผล ${res.status} ${t.slice(0, 200)}`);
    eq((await q(`SELECT 1 FROM "AgentLink" WHERE "tenantId" = $1`, [tA])).length, n0, "ไม่มีแถวใหม่");
  });

  exit = cks.some((c) => !c.ok) ? 1 : 0;
} catch (e) {
  console.log(`  💥 ${errMsg(e)} ${e instanceof Error ? String(e.stack).split("\n").slice(1, 5).join(" | ") : ""}`);
  cks.push({ id: "FATAL", ok: false });
} finally {
  if (BR) await BR.close().catch(() => undefined);
  try { await cleanup(); const left = (await q(`SELECT 1 FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).length; console.log(`  🧹 ล้างข้อมูลชุดนี้แล้ว (ร้านค้าง ${left})`); } catch (e) { console.log(`  ⚠️ ล้างข้อมูล: ${errMsg(e)}`); }
  await pool.end().catch(() => undefined);
}
const passed = cks.filter((c) => c.ok && !c.skip).length, failed = cks.filter((c) => !c.ok).map((c) => c.id), skipped = cks.filter((c) => c.skip).map((c) => c.id);
console.log(`\n${LABEL}: ${passed}/${cks.length} ผ่าน${skipped.length ? ` · ข้าม ${skipped.join(", ")}` : ""}${failed.length ? ` · แดง ${failed.join(", ")}` : ""}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed, skipped })}`);
process.exit(exit || (failed.length ? 1 : 0));
