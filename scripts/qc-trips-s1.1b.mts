// QC — TRIPS S1.1 รอบ b · จอทะเบียนผู้ให้บริการ (b1) + แผงผู้ให้บริการและต้นทุนในตัวแก้สินค้า (b2) บนเบราว์เซอร์จริง — ชุดของผู้สร้าง (LEAN §9(ข) · ≤ 36 ข้อ — รอบแก้ r1 เพิ่ม R-5 P-4 P-5 C-8..C-11 S-8..S-10)
// ใบ ledger/trips-briefs/S1.1.md §3 §4 §7 แถว b · §8 · OQ281 (ช่องติดต่อเห็นเฉพาะผู้มีสิทธิ์แก้) · OQ283 · หนี้จาก a2: m1 (ตัวอย่างไม่มีราคาปกติ ⇒ ข้อความ) · m3 (ข้อผิดดิบห้ามถึงผู้ใช้)
// กลุ่ม: F ฟิกซ์เจอร์ (ร้านชั่วคราว 2 ร้าน + ผู้ให้บริการผ่านบริการจริง) · R ทะเบียน · P สินค้า · C ต้นทุน · S สิทธิ์/แยกร้าน · L ภาษา/ล้น/คีย์ดิบ · E ปิดท้าย
// 🔴 ค่าที่คาดของตัวอย่าง "ขาย · ทุน · ร้านได้" มาจาก getSupplierCosts (บริการจริง) — ชุดนี้ไม่คิดสูตรเงินเอง · ตัวเลขทุนที่ตั้งไว้ (777731 / 12.34%) ใช้ grep หาในหน้า/RSC/ผล action ของผู้ไม่มี trips.cost.view
// 🔴 ร้านชั่วคราว slug `trips-s11b-*` ลบใน finally + กวาดค้างตอนเริ่ม · ไม่ยิงเครือข่ายออก (นอกจาก --base 127.0.0.1)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-s1.1b.mts --base http://127.0.0.1:3243 [--shots <dir>] [--ids R-1,C-2]
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-s1.1b";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Pg = any;
const cks: { id: string; ok: boolean; skip?: boolean }[] = [];
class AssertFail extends Error {}
class SkipErr extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown) => { try { return String(JSON.stringify(v)).slice(0, 400); } catch { return String(v); } };
const ok = (c: unknown, why: string) => { if (!c) throw new AssertFail(why); };
const eq = (a: unknown, b: unknown, what: string) => { if (!isDeepStrictEqual(a, b)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(b)}`); };
const R = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const A = (v: unknown): Rec[] => (Array.isArray(v) ? (v as Rec[]) : []);
const hex = (n = 4) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `s11bqc${p}${hex(5)}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ONLY_IDS = (() => { const i = process.argv.indexOf("--ids"); return i > 0 ? String(process.argv[i + 1] ?? "").split(",").filter(Boolean) : []; })();
const st = async (id: string, name: string, fn: () => unknown) => {
  if (ONLY_IDS.length && !ONLY_IDS.includes(id)) { cks.push({ id, ok: true, skip: true }); return; }
  try { await fn(); cks.push({ id, ok: true }); console.log(`  ✅ [${id}] ${name}`); }
  catch (e) {
    if (e instanceof SkipErr) { cks.push({ id, ok: true, skip: true }); console.log(`  ⏭️  [${id}] ${name} — ข้าม: ${e.message}`); return; }
    cks.push({ id, ok: false }); console.log(`  ❌ [${id}] ${name} — ${e instanceof AssertFail ? e.message : `throw: ${errMsg(e)} ${e instanceof Error ? String(e.stack).split("\n").slice(1, 3).join(" | ") : ""}`}`);
  }
};
const argOf = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? String(process.argv[i + 1] ?? "") : ""; };
const BASE = argOf("--base").replace(/\/$/, "");
if (BASE && !/^http:\/\/127\.0\.0\.1:\d+$/.test(BASE)) { console.error(`🔴 ${LABEL}: --base ต้องเป็น http://127.0.0.1:<port>`); process.exit(2); }
const SHOTS = argOf("--shots");
const SHOTS_R1 = process.argv.includes("--shots-r1"); // ถ่ายเฉพาะสถานะที่รอบแก้ r1 เปลี่ยน (390 · ไทย+อังกฤษ)
const sha256hex = (s: string) => createHash("sha256").update(s).digest("hex");
const THAI = /[\u0E01-\u0E3A\u0E40-\u0E5B]/; // อักษรไทย (ไม่นับ ฿ U+0E3F ซึ่งเป็นสัญลักษณ์สกุลเงิน)
// ตัวเลขทุนที่ตั้งไว้ใน PV (ต้องไม่โผล่ให้ผู้ไม่มี trips.cost.view): NET เด็ก 7,777.31 · ร้านได้ผู้ใหญ่ 12.34% (ทุน = 876,600 จากบริการ)
const COST_TOKENS = ["777731", "7,777.31", "7777.31", "12.34", "876600", "8,766"];
const ADULT = 1_000_000, CHILD = 700_000;

let BR: Pg = null;
let exit = 1;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 6 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await pool.query<T>(sql, p)).rows;
const n1 = async (sql: string, p: unknown[] = []) => Number(R((await q(sql, p))[0]).n ?? -1);
const SLUG = "trips-s11b-", EMAIL = "trips-s11b-";
const tenantIds: string[] = [];
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string) => { if (!colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [t])); return colCache.get(t) ?? []; };
async function ins(c: pg.Pool | pg.ClientBase, table: string, vals: Rec): Promise<string> {
  const c0 = await cols(table); if (!c0.length) throw new AssertFail(`ไม่มีตาราง ${table}`);
  const v: Rec = { ...vals }; if (!("id" in v) && c0.some((x) => x.column_name === "id")) v.id = rid("id");
  const ty = new Map(c0.map((x) => [x.column_name, x.data_type] as [string, string])); const k = Object.keys(v);
  await c.query(`INSERT INTO "${table}" (${k.map((x) => `"${x}"`).join(",")}) VALUES (${k.map((_, i) => `$${i + 1}`).join(",")})`,
    k.map((x) => { const y = v[x]; const t = ty.get(x) ?? ""; if (/json/.test(t) && y !== null && typeof y !== "string") return JSON.stringify(y); return y; }));
  return String(v.id ?? "");
}
async function cleanup() {
  const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
  const tids = [...new Set([...tenantIds, ...stale])];
  if (tids.length) {
    for (const t of ["TripDeparture", "TripSupplierCost", "TripPrice", "TripPaxType", "TripOption", "TripProduct", "TripSupplier"]) await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]).catch(() => undefined);
    const tables = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
    let pending = tables;
    for (let i = 0; i < 14 && pending.length; i++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
    if (pending.length) console.log(`  ⚠️ ลบไม่หมด ${pending.join(", ")}`);
    await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]).catch((e: unknown) => console.log(`  ⚠️ ลบร้าน: ${errMsg(e)}`));
  }
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Session", "Membership"]) await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]).catch(() => undefined); await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]).catch(() => undefined); }
  tenantIds.length = 0;
}

try {
  await cleanup();
  const SUP = R(await import("@/lib/modules/supplier")), SET = R(await import("@/lib/core/settings"));
  const scall = async (name: string, ...a: unknown[]): Promise<Rec> => { const f = SUP[name]; if (typeof f !== "function") throw new AssertFail(`facade supplier ไม่มี ${name}`); try { return R(await (f as AnyFn)(...a)); } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const okR = (r: Rec, what: string) => { if (r.ok !== true) throw new AssertFail(`${what}: ${fmt(r)}`); return r; };
  const until = async <T,>(fn: () => Promise<T>, pred: (v: T) => boolean, what: string, ms = 20_000): Promise<T> => { const t0 = Date.now(); let v = await fn(); while (!pred(v) && Date.now() - t0 < ms) { await sleep(300); v = await fn(); } if (!pred(v)) throw new AssertFail(`${what}: ${fmt(v)}`); return v; };

  // ═══════════════ F ฟิกซ์เจอร์ ═══════════════
  type Prod = { id: string; opt: string; adult: string; child: string; currency: string };
  type World = { tA: string; uA: string; slug: string; tB: string; uB: string; slugB: string; U: Record<string, string>; S: Record<string, string>; dep: string; codeA: string; emailA: string; phoneA: string; P: Record<string, Prod>; uA2: string; slug2: string };
  let W: World | null = null; let worldErr = "";
  const buildWorld = async (): Promise<World> => {
    const uA2 = rid("uA2"), slug2 = `${SLUG}u2-${STAMP}`; const tA = rid("tA"), uA = rid("uA"), tB = rid("tB"), uB = rid("uB"), slug = `${SLUG}u-${STAMP}`, slugB = `${SLUG}b-${STAMP}`;
    await ins(pool, "Tenant", { id: tA, name: "อันดามันทัวร์ (QC S1.1b)", slug: `${SLUG}${STAMP}`, updatedAt: new Date() }); tenantIds.push(tA);
    await ins(pool, "Tenant", { id: tB, name: "ร้าน B (QC S1.1b)", slug: `${SLUG}${STAMP}-b`, updatedAt: new Date() }); tenantIds.push(tB);
    await ins(pool, "BusinessUnit", { id: uA, tenantId: tA, type: "TRIPS", name: "ทัวร์", slug, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    await ins(pool, "BusinessUnit", { id: uB, tenantId: tB, type: "TRIPS", name: "ทัวร์ B", slug: slugB, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    await ins(pool, "BusinessUnit", { id: uA2, tenantId: tA, type: "TRIPS", name: "ทัวร์ 2", slug: slug2, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    const U: Record<string, string> = {};
    const mkUser = async (tag: string, t: string, u: string, role: string, perms: Rec) => { const id = rid(`u${tag}`); await ins(pool, "User", { id, email: `${EMAIL}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() }); await ins(pool, "Membership", { id: rid("mb"), userId: id, tenantId: t, role, unitAccess: JSON.stringify(role === "OWNER" ? ["*"] : [u]), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() }); U[tag] = id; };
    const allButCost = Object.fromEntries(["trips.product.view", "trips.product.edit", "trips.product.publish", "trips.supplier.view", "trips.supplier.edit", "trips.price.edit", "trips.departure.view", "trips.departure.edit", "trips.booking.view", "trips.report.view", "trips.settings.edit"].map((k) => [k, true]));
    await mkUser("own", tA, uA, "OWNER", {});
    await mkUser("nocost", tA, uA, "STAFF", allButCost); // §8 ข้อ 3: สิทธิ์ทริปเกือบทั้งหมด ไม่ติ๊กต้นทุน
    await mkUser("cview", tA, uA, "STAFF", { "trips.product.view": true, "trips.supplier.view": true, "trips.cost.view": true });
    await mkUser("cedit", tA, uA, "STAFF", { "trips.product.view": true, "trips.supplier.view": true, "trips.cost.edit": true });
    await mkUser("sview", tA, uA, "STAFF", { "trips.product.view": true, "trips.supplier.view": true });
    await mkUser("pview", tA, uA, "STAFF", { "trips.product.view": true }); // ไม่มีสิทธิ์ทะเบียน
    await mkUser("pedit", tA, uA, "STAFF", { "trips.product.view": true, "trips.product.edit": true }); // สร้างสินค้าได้ แต่ไม่มีสิทธิ์ทะเบียน
    await mkUser("ownB", tB, uB, "OWNER", {});
    // r1: ดาวรวม · ระดับจริงจากหน้าจัดการพนักงาน (VIEW/USE) · ผู้จัดการ/ผู้แก้ต้นทุนของหน่วยอื่นในร้านเดียวกัน
    const LV = R(await import("@/lib/staff/levels")); const lvl = (l: string) => R((LV.permissionsForLevel as AnyFn)("trips", l, {}));
    await mkUser("star", tA, uA, "STAFF", { "trips.*": true }); await mkUser("lvView", tA, uA, "STAFF", lvl("VIEW")); await mkUser("lvUse", tA, uA, "STAFF", lvl("USE"));
    await mkUser("mgr2", tA, uA2, "MANAGER", {}); await mkUser("cedit2", tA, uA2, "STAFF", { "trips.cost.edit": true, "trips.product.view": true, "trips.product.edit": true, "trips.supplier.edit": true });
    const setS = SET.setSettings as AnyFn;
    for (const [t, u, who] of [[tA, uA, "own"], [tB, uB, "ownB"]] as const) {
      const sr = R(await setS({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U[who] }, { tenantId: t }, [{ key: "trips.general.currencies", scope: "UNIT", scopeId: u, value: ["THB", "USD"] }, { key: "trips.sell.departureHorizonDays", scope: "UNIT", scopeId: u, value: 365 }], { ackLegalWarn: true }));
      if (sr.ok !== true) throw new Error(`setSettings: ${fmt(sr)}`);
    }
    const OA = { tenantId: tA, actorUserId: U.own };
    const codeA = `AQ-${hex(2).toUpperCase()}`, emailA = `aqua-${hex(3)}@example.com`, phoneA = `08${String(Date.now()).slice(-8)}`;
    const S: Record<string, string> = {};
    S.A = String(okR(await scall("createSupplier", OA, { unitId: uA, name: "อควาเรียมอันดามัน", code: codeA, payeeType: "TH_JURISTIC", contact: { email: emailA, phone: phoneA, person: "คุณสมชาย" }, defaultChannel: "EMAIL", paymentTerms: { timing: "AFTER_TRAVEL", days: 15 }, vatRegistered: true, note: "ส่งรายชื่อก่อน 17:00" }), "createSupplier A").id);
    S.B = String(okR(await scall("createSupplier", OA, { unitId: uA, name: "Similan Blue Liveaboard", code: `SB-${hex(2).toUpperCase()}`, payeeType: "FOREIGN", defaultChannel: "LINE" }), "createSupplier B").id);
    S.X = String(okR(await scall("createSupplier", OA, { unitId: uA, name: "เรือเก่าเลิกขาย", payeeType: "TH_PERSON" }), "createSupplier X").id);
    const P: Record<string, Prod> = {};
    const mkProd = async (key: string, th: string, en: string, o: { sup?: string | null; currency?: string; type?: string; retail?: boolean } = {}) => {
      const id = rid("prd"), opt = rid("opt"), adult = rid("pt"), child = rid("pt"), currency = o.currency ?? "THB";
      await ins(pool, "TripProduct", { id, tenantId: tA, unitId: uA, slug: `s11b-${hex(5)}`, productType: o.type ?? "TOUR", sourceKind: o.sup ? "SUPPLIER" : "OWN", supplierId: o.sup ?? null, status: "DRAFT", title: JSON.stringify({ th, en }), body: "{}", currency, deepDive: false, crossBorder: false, updatedAt: new Date() });
      await ins(pool, "TripOption", { id: opt, tenantId: tA, unitId: uA, productId: id, name: JSON.stringify({ th: o.type === "LIVEABOARD" ? "4 วัน 3 คืน" : "รอบเช้า", en: o.type === "LIVEABOARD" ? "4D3N" : "Morning" }), durationMin: o.type === "LIVEABOARD" ? null : 240, nights: o.type === "LIVEABOARD" ? 3 : null, sortOrder: 1, active: true, updatedAt: new Date() });
      for (const [pid, code, th2, en2, so] of [[adult, "ADULT", "ผู้ใหญ่", "Adult", 0], [child, "CHILD", "เด็ก", "Child", 1]] as const)
        await ins(pool, "TripPaxType", { id: pid, tenantId: tA, unitId: uA, productId: id, code, label: JSON.stringify({ th: th2, en: en2 }), countsCapacity: true, active: true, sortOrder: so, updatedAt: new Date() });
      if (o.retail !== false) for (const [pid, amt] of [[adult, currency === "USD" ? 110_000 : ADULT], [child, currency === "USD" ? 90_000 : CHILD]] as const)
        await ins(pool, "TripPrice", { id: rid("pr"), tenantId: tA, unitId: uA, productId: id, optionId: null, paxTypeId: pid, cabinTypeId: null, seasonId: null, departureId: null, currency, amountMinor: amt, weekdayMask: null, priority: 0, updatedAt: new Date() });
      P[key] = { id, opt, adult, child, currency };
    };
    await mkProd("C", "บัตรอควาเรียม (ตั้งต้นทุนบนจอ)", "Aquarium ticket (UI costs)", { sup: S.A });
    await mkProd("V", "บัตรอควาเรียม ครอบครัว", "Aquarium family ticket", { sup: S.A });
    await mkProd("U", "Similan Blue 4D3N", "Similan Blue 4D3N", { sup: S.B, currency: "USD", type: "LIVEABOARD" });
    await mkProd("O", "ดำน้ำเกาะราชา (ของร้าน)", "Racha dive (own)");
    await mkProd("X", "ทริปเรือเก่า", "Old boat trip", { sup: S.X });
    await mkProd("D", "บัตรล่องแก่ง (ค่าขอบ)", "Rafting ticket (edge values)", { sup: S.A });
    await mkProd("N", "ทริปเปลี่ยนสกุล", "Currency change trip", { sup: S.B, currency: "USD", type: "LIVEABOARD", retail: false });
    await mkProd("R", "เกาะไผ่ (ภาพต้นแบบต้นทุนรอบ T1.7)", "Phi Phi (T1.7 reference)");
    // รอบของสินค้า R — ใช้ถ่ายจอต้นทุนรอบ T1.7 (CostEditor) เป็น "จอต้นแบบ" ของตารางต้นทุน (ใบ §7) เท่านั้น
    const dep = rid("dep"), dDate = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10), startsAt = new Date(`${dDate}T01:00:00Z`);
    await ins(pool, "TripDeparture", { id: dep, tenantId: tA, unitId: uA, productId: P.R!.id, optionId: P.R!.opt, localDate: dDate, startsAt, endsAt: new Date(startsAt.getTime() + 4 * 3_600_000), status: "OPEN", capacity: 20, sold: 0, held: 0, reserved: 0, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    await ins(pool, "TripDeparture", { id: rid("dep"), tenantId: tA, unitId: uA, productId: P.D!.id, optionId: P.D!.opt, localDate: dDate, startsAt, endsAt: new Date(startsAt.getTime() + 4 * 3_600_000), status: "OPEN", capacity: 20, sold: 0, held: 0, reserved: 0, cutoffAt: startsAt, version: 0, updatedAt: new Date() }); // ตารางราคาของตัวแก้คิด "ราคาวันนี้" จากรอบ (C-9)
    const setC = async (p: Prod, rows: Rec[]) => { const g = okR(await scall("getSupplierCosts", OA, { unitId: uA, productId: p.id }), "getSupplierCosts"); okR(await scall("setSupplierCosts", OA, { unitId: uA, productId: p.id, expectedKey: g.key, rows }), "setSupplierCosts"); };
    await setC(P.V!, [{ paxTypeId: P.V!.adult, mode: "PCT_OF_RETAIL", pctToShopBp: 1234 }, { paxTypeId: P.V!.child, mode: "NET", valueMinor: 777_731 }]);
    await setC(P.U!, [{ mode: "NET", valueMinor: 80_000 }]);
    await setC(P.N!, [{ mode: "NET", valueMinor: 80_000 }, { paxTypeId: P.N!.child, mode: "PCT_OF_RETAIL", pctToShopBp: 2000 }]);
    await pool.query(`UPDATE "TripProduct" SET currency = 'THB' WHERE id = $1`, [P.N!.id]); // = ผลของ updateProduct ตอนยังไม่มีราคา (หนี้ a2: ยังไม่ล็อกสกุล)
    await setC(P.X!, [{ mode: "NET", valueMinor: 50_000 }]);
    okR(await scall("archiveSupplier", OA, { unitId: uA, supplierId: S.X }), "archive X");
    return { tA, uA, slug, tB, uB, slugB, U, S, dep, codeA, emailA, phoneA, P, uA2, slug2 };
  };
  const world = (): World => { if (!W) throw new AssertFail(`ฟิกซ์เจอร์ไม่สำเร็จ: ${worldErr || "ยังไม่สร้าง"}`); return W; };
  const needB = () => { if (!BASE) throw new SkipErr("ไม่มี --base"); return world(); };
  const OAc = (w: World) => ({ tenantId: w.tA, actorUserId: w.U.own });
  const view = async (w: World, p: Prod) => okR(await scall("getSupplierCosts", OAc(w), { unitId: w.uA, productId: p.id }), "getSupplierCosts");

  console.log("\n── F: ฟิกซ์เจอร์ ──");
  if (BASE) { try { W = await buildWorld(); } catch (e) { worldErr = errMsg(e); } }
  await st("F-1", "ฟิกซ์เจอร์: ผู้ให้บริการ 3 ราย (X เก็บแล้ว) ผ่าน createSupplier · สินค้า 5 ตัว · oracle getSupplierCosts ของ PV: ผู้ใหญ่ร้านได้ 12.34% ⇒ ขาย 1,000,000 ทุน 876,600 ร้านได้ 123,400 · เด็ก NET 777,731 ⇒ ร้านได้ −77,731 (ขาดทุน)", async () => {
    const w = needB(); const v = await view(w, w.P.V!);
    const ex = (pax: string) => { const row = A(v.rows).find((r) => r.paxTypeId === pax); const e = A(v.examples).find((x) => x.rowId === R(row).id); return [R(e).retailUnitMinor, R(e).costUnitMinor, R(e).shopGetsUnitMinor]; };
    eq([ex(w.P.V!.adult), ex(w.P.V!.child)], [[ADULT, 876_600, 123_400], [CHILD, 777_731, -77_731]], "ตัวอย่าง PV");
    eq(await n1(`SELECT count(*)::int n FROM "TripSupplier" WHERE "tenantId" = $1 AND status = 'ARCHIVED'`, [w.tA]), 1, "X เก็บแล้ว");
  });

  // ═══════════════ เบราว์เซอร์ ═══════════════
  const sess = async (k: string, loc = "th") => {
    const w = world(); const token = `s11bqc${randomBytes(24).toString("base64url")}`;
    await ins(pool, "Session", { id: rid("se"), userId: w.U[k], tokenHash: sha256hex(token), userAgent: "s11bqc", idleExpiresAt: new Date(Date.now() + 2 * 3_600_000), expiresAt: new Date(Date.now() + 2 * 3_600_000) });
    return `shark_session=${token}; shark_tenant=${k === "ownB" ? w.tB : w.tA}; LOCALE=${loc}`;
  };
  const exe = (() => { const d = join(process.env.HOME ?? "/root", ".cache/ms-playwright"); try { return readdirSync(d).filter((x) => x.startsWith("chromium-")).map((x) => join(d, x, "chrome-linux/chrome")).find((p) => existsSync(p)) ?? "/usr/bin/chromium-browser"; } catch { return "/usr/bin/chromium-browser"; } })();
  const browser = async () => (BR ??= await (createRequire(import.meta.url)("/tmp/pef/node_modules/playwright-core") as { chromium: { launch(o: object): Promise<unknown> } }).chromium.launch({ executablePath: exe, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] }));
  const page = async (o: { w?: number; cookie: string }): Promise<Pg> => {
    const b: Pg = await browser(); const c = await b.newContext({ viewport: { width: o.w ?? 1440, height: 1000 }, deviceScaleFactor: 1 });
    await c.addCookies(o.cookie.split("; ").map((kv: string) => { const [name, ...v] = kv.split("="); return { name, value: v.join("="), domain: "127.0.0.1", path: "/" }; }));
    const p = await c.newPage(); p.setDefaultTimeout(30_000); return p;
  };
  const tid = (k: string) => `[data-testid="${k}"]`;
  const txt = async (p: Pg, sel: string) => String(await p.locator(sel).first().innerText()).replace(/\s+/g, " ");
  const count = async (p: Pg, sel: string) => Number(await p.locator(sel).count());
  const attr = async (p: Pg, sel: string, a: string) => (await p.locator(sel).first().getAttribute(a)) as string | null;
  const overflowOf = async (p: Pg) => p.evaluate(() => { const W = document.documentElement.clientWidth; return [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > W + 1 && getComputedStyle(e).position !== "fixed" && !e.closest("[class*='overflow-x-auto'],[class*='overflow-auto']"); }).length; });
  const mainText = async (p: Pg) => String(await p.locator("main").first().innerText().catch(async () => p.locator("body").innerText()));
  const LIST = (w: World, s = w.slug) => `/app/u/${s}/trips/products/suppliers`;
  const PP = (w: World, id: string, s = w.slug) => `/app/u/${s}/trips/products?p=${id}`;
  const openEditor = async (p: Pg, w: World, prod: Prod) => { await p.goto(`${BASE}${PP(w, prod.id)}`, { waitUntil: "networkidle" }); await p.waitForSelector(tid("trips-product-editor")); await sleep(400); };
  const withPage = async (o: { w?: number; who?: string; loc?: string }, fn: (p: Pg) => Promise<void>) => {
    const p = await page({ w: o.w, cookie: await sess(o.who ?? "own", o.loc ?? "th") });
    const logs: string[] = []; p.on("pageerror", (e: Error) => logs.push(`pageerror: ${errMsg(e)}`));
    try { await fn(p); } finally { if (logs.length) console.log(`     ↳ ${logs.slice(0, 4).join(" | ")}`); await p.context().close(); }
  };
  type Cap = { url: string; headers: Record<string, string>; body: string };
  const capture = (p: Pg): Cap[] => { const out: Cap[] = []; p.on("request", (r: Pg) => { const h = r.headers() as Record<string, string>; if (h["next-action"]) out.push({ url: r.url(), headers: h, body: String(r.postData() ?? "") }); }); return out; };
  const replay = async (c: Cap, cookie: string, args: unknown[]): Promise<string> => {
    const h: Record<string, string> = { cookie }; for (const k of ["next-action", "next-router-state-tree", "content-type", "accept"]) if (c.headers[k]) h[k] = c.headers[k] as string;
    const r = await fetch(c.url, { method: "POST", headers: h, body: JSON.stringify(args) }); return `${r.status} ${(await r.text()).slice(0, 6000)}`;
  };
  const argsOf = (c: Cap): unknown[] => { const v = JSON.parse(c.body); if (!Array.isArray(v)) throw new AssertFail(`อินพุต action ไม่ใช่ array: ${c.body.slice(0, 100)}`); return v; };
  const capOf = (caps: Cap[], pred: (a: Rec) => boolean, what: string): Cap => { const c = caps.find((x) => { try { return pred(R(argsOf(x)[1])); } catch { return false; } }); if (!c) throw new AssertFail(`ไม่พบคำขอ action ${what} (${caps.length} คำขอ)`); return c; };
  /** ค่าที่ action ทุกตัว + HTML + RSC ของหน้าที่ผู้ใช้คนนี้ได้ (ใช้ grep ตัวเลขทุน) */
  const grab = async (who: string, urls: string[]): Promise<string> => {
    const p = await page({ cookie: await sess(who) }); const bodies: string[] = [];
    p.on("response", async (r: Pg) => { try { const ct = String(r.headers()["content-type"] ?? ""); if (/html|x-component|text|json/.test(ct)) bodies.push(await r.text()); } catch { /* */ } });
    try {
      for (const u of urls) { await p.goto(`${BASE}${u}`, { waitUntil: "networkidle" }); await sleep(1500); bodies.push(String(await p.content())); }
      const ck = await sess(who); for (const u of urls) { bodies.push(await (await fetch(`${BASE}${u}`, { headers: { cookie: ck } })).text()); bodies.push(await (await fetch(`${BASE}${u}`, { headers: { cookie: ck, RSC: "1" } })).text()); }
    } finally { await p.context().close(); }
    return bodies.join("\n");
  };
  /** รหัส server action จาก manifest ของ build ที่เสิร์ฟอยู่ (.next ของทรีนี้) — ใช้ยิงตรงโดยไม่ต้องจับคำขอ */
  const actionId = (name: string): string => { const man = R(JSON.parse(readFileSync(join(ROOT, ".next/server/server-reference-manifest.json"), "utf8")).node); const id = Object.entries(man).find(([, v]) => R(v).exportedName === name && String(R(v).filename).endsWith("actions/trips-suppliers.ts"))?.[0]; if (!id) throw new AssertFail(`ไม่พบ action ${name} ใน manifest`); return id; };
  const cookieOf = new Map<string, string>();
  const act = async (who: string, name: string, args: unknown[], pageSlug = world().slug): Promise<string> => {
    if (!cookieOf.has(who)) cookieOf.set(who, await sess(who));
    const r = await fetch(`${BASE}/app/u/${pageSlug}/trips/products`, { method: "POST", redirect: "manual", headers: { cookie: cookieOf.get(who) ?? "", "next-action": actionId(name), "content-type": "text/plain;charset=UTF-8", accept: "text/x-component" }, body: JSON.stringify(args) });
    const t = await r.text(); return `${r.status} ${t.split("\n").find((l) => /^1:/.test(l)) ?? t.slice(0, 200)}`;
  };
  const hits = (s: string, toks: string[]) => toks.filter((t) => s.includes(t));
  const dbCosts = async (p: Prod) => q<Rec>(`SELECT "paxTypeId" pax, "optionId" opt, mode, "valueMinor" v, "valueBp" bp, "travelFrom"::text f, "travelTo"::text t FROM "TripSupplierCost" WHERE "productId" = $1 ORDER BY "paxTypeId" NULLS FIRST, "travelFrom" NULLS FIRST`, [p.id]);
  /** ตัวอย่างบนจอ (data-retail/cost/shop ต่อ rowId) เทียบ examples ของ getSupplierCosts */
  const screenExamples = async (p: Pg) => p.evaluate(() => [...document.querySelectorAll("[data-testid^='trips-scost-row-']")].filter((li) => /^trips-scost-row-\d+$/.test(li.getAttribute("data-testid") ?? "")).map((li) => { const e = li.querySelector("[data-testid^='trips-scost-example-']"); return { rowId: li.getAttribute("data-row-id"), state: e?.getAttribute("data-state"), retail: e?.getAttribute("data-retail"), cost: e?.getAttribute("data-cost"), shop: e?.getAttribute("data-shop") }; }));
  const svcExamples = (v: Rec) => A(v.examples).map((e) => ({ rowId: e.rowId, retail: e.retailUnitMinor === null ? "" : String(e.retailUnitMinor), cost: e.costUnitMinor === null ? "" : String(e.costUnitMinor), shop: e.shopGetsUnitMinor === null ? "" : String(e.shopGetsUnitMinor) }));
  const sameExamples = async (p: Pg, v: Rec, what: string) => {
    const scr = (await screenExamples(p)).map((x: Rec) => ({ rowId: x.rowId, retail: x.retail, cost: x.cost, shop: x.shop })); const svc = svcExamples(v);
    eq(scr.length, A(v.rows).length, `${what} จำนวนแถว`);
    for (const s of svc) eq(scr.find((x: Rec) => x.rowId === s.rowId), s, `${what} ตัวอย่างแถว ${s.rowId}`);
  };

  // ═══════════════ ภาพจริง (--shots · ไม่แก้ข้อมูล) ═══════════════
  if (SHOTS && BASE && W) {
    const w = W; console.log(`\n── ภาพจริง → ${SHOTS} ──`); mkdirSync(SHOTS, { recursive: true });
    const shot = async (name: string, url: string, o: { who?: string; loc?: string; widths?: number[]; wait?: string; el?: string; act?: (p: Pg) => Promise<void> } = {}) => {
      for (const width of o.widths ?? [390, 1024, 1440]) {
        const p = await page({ w: width, cookie: await sess(o.who ?? "own", o.loc ?? "th") });
        try { await p.goto(`${BASE}${url}`, { waitUntil: "networkidle" }); if (o.wait) await p.waitForSelector(tid(o.wait)); await sleep(400); if (o.act) { await o.act(p); await sleep(500); } const over = await overflowOf(p); await p.screenshot({ path: join(SHOTS, `${name}-${width}.png`), fullPage: true }); if (o.el) await p.locator(tid(o.el)).first().screenshot({ path: join(SHOTS, `${name}-${width}-el.png`) }); console.log(`  📷 ${name}-${width}${over ? ` ⚠️ ล้นแนวนอน ${over}` : ""}`); }
        catch (e) { console.log(`  ⚠️ ${name}-${width}: ${errMsg(e)}`); } finally { await p.context().close(); }
      }
    };
    if (!SHOTS_R1) await shot("ref-t17-costs", `/app/u/${w.slug}/trips/departures/${w.dep}/costs`, { widths: [390, 1440], wait: "trips-cost-editor", el: "trips-cost-editor", act: async (p) => { await p.click(tid("trips-cost-add")).catch(() => undefined); } });
    for (const loc of ["th", "en"]) {
      const L1 = loc === "th" ? "r1-" : "r1-en-", W3 = [390];
      await shot(`${L1}row-errors`, PP(w, w.P.D!.id), { loc, widths: W3, wait: "trips-scost", el: "trips-scost", act: async (p) => { await p.click(tid("trips-scost-add")); await p.fill(tid("trips-scost-value-0"), "12,34"); await p.click(tid("trips-scost-save")); await p.waitForSelector(tid("trips-scost-row-error-0")); } });
      await shot(`${L1}currency`, PP(w, w.P.N!.id), { loc, widths: W3, wait: "trips-scost", el: "trips-scost" }); await shot(`${L1}currency-view`, PP(w, w.P.N!.id), { loc, who: "cview", widths: W3, wait: "trips-scost", el: "trips-scost" });
      await shot(`${L1}archive-dialog`, `${LIST(w)}/${w.S.A}`, { loc, widths: W3, act: async (p) => { await p.click(tid("trips-supplier-archive")); await p.waitForSelector(tid("trips-supplier-archive-dialog")); } });
      await shot(`${L1}form-dirty`, `${LIST(w)}/${w.S.A}`, { loc, widths: W3, act: async (p) => { await p.fill(tid("trips-supplier-code"), "AQ-NEW"); } });
      const child = R((await q(`SELECT * FROM "TripPrice" WHERE "productId" = $1 AND "paxTypeId" = $2`, [w.P.V!.id, w.P.V!.child]))[0]); await pool.query(`DELETE FROM "TripPrice" WHERE id = $1`, [child.id]);
      await shot(`${L1}child-price`, PP(w, w.P.V!.id), { loc, widths: W3, wait: "trips-scost", el: "trips-scost" }); await ins(pool, "TripPrice", child);
      await shot(`${L1}cost-badstate`, PP(w, w.P.V!.id), { loc, widths: W3, wait: "trips-scost", el: "trips-scost", act: async (p) => { await pool.query(`UPDATE "TripProduct" SET status = 'ARCHIVED' WHERE id = $1`, [w.P.V!.id]); await p.fill(tid("trips-scost-value-0"), "5"); await p.click(tid("trips-scost-save")); await p.waitForSelector(tid("trips-scost-error")); } });
      await shot(`${L1}cost-product-archived`, PP(w, w.P.V!.id), { loc, widths: W3, wait: "trips-scost", el: "trips-scost" }); await pool.query(`UPDATE "TripProduct" SET status = 'DRAFT' WHERE id = $1`, [w.P.V!.id]);
      if (SHOTS_R1) continue;
      const L = loc === "th" ? "" : "en-";
      await shot(`${L}b1-01-list`, LIST(w), { loc }); await shot(`${L}b1-02-list-archived`, `${LIST(w)}?f=archived`, { loc });
      await shot(`${L}b1-03-form-add`, `${LIST(w)}/new`, { loc }); await shot(`${L}b1-04-form-edit`, `${LIST(w)}/${w.S.A}`, { loc });
      await shot(`${L}b1-05-list-viewonly`, LIST(w), { loc, who: "sview" }); await shot(`${L}b1-06-form-viewonly`, `${LIST(w)}/${w.S.A}`, { loc, who: "sview" });
      await shot(`${L}b1-07-form-archived`, `${LIST(w)}/${w.S.X}`, { loc }); await shot(`${L}b1-08-notfound`, `${LIST(w)}/nope-${hex(3)}`, { loc });
      await shot(`${L}b1-09-form-errors`, `${LIST(w)}/new`, { loc, act: async (p) => { await p.fill(tid("trips-supplier-code"), "ab"); await p.fill(tid("trips-supplier-email"), "x@"); await p.click(tid("trips-supplier-save")); } });
      await shot(`${L}b2-01-create-dialog`, `/app/u/${w.slug}/trips/products`, { loc, act: async (p) => { await p.click(tid("trips-product-add")); await p.selectOption(tid("trips-product-create-source"), "SUPPLIER"); await p.waitForSelector(tid("trips-product-create-supplier")); } });
      await shot(`${L}b2-02-costs-edit`, PP(w, w.P.V!.id), { loc, wait: "trips-scost", el: "trips-supplier-panel", act: async (p) => { await p.locator(tid("trips-supplier-panel")).scrollIntoViewIfNeeded(); } });
      await shot(`${L}b2-03-costs-viewonly`, PP(w, w.P.V!.id), { loc, who: "cview", wait: "trips-scost", el: "trips-supplier-panel" });
      await shot(`${L}b2-04-nocost`, PP(w, w.P.V!.id), { loc, who: "nocost", wait: "trips-supplier-panel" });
      await shot(`${L}b2-05-usd`, PP(w, w.P.U!.id), { loc, wait: "trips-scost" });
      await shot(`${L}b2-06-archived-supplier`, PP(w, w.P.X!.id), { loc, wait: "trips-scost" });
      await shot(`${L}b2-07-own-draft`, PP(w, w.P.O!.id), { loc, wait: "trips-supplier-panel" });
      await shot(`${L}b2-08-row-error`, PP(w, w.P.V!.id), { loc, wait: "trips-scost", act: async (p) => { await p.click(tid("trips-scost-add")); const i = (await count(p, "li[data-testid^='trips-scost-row-']")) - 1; await p.selectOption(tid(`trips-scost-mode-${i}`), "PCT_OF_RETAIL"); await p.fill(tid(`trips-scost-value-${i}`), "12.345"); await p.click(tid("trips-scost-save")); await p.waitForSelector(tid(`trips-scost-row-error-${i}`)); } });
    }
  }

  // ═══════════════ R ทะเบียน (b1) ═══════════════
  console.log("\n── R: ทะเบียนผู้ให้บริการ ──");
  let newSup = "";
  await st("R-1", "รายการ (เจ้าของ): แถบย่อยสินค้ามี \"ผู้ให้บริการ\" ที่ active · การ์ด 3 ราย · ตัวกรองใช้งาน 2 / เก็บแล้ว 1 · ค้นหารหัส AQ- เหลือ 1 · มีปุ่มเพิ่ม · การ์ด A แสดงฐานะ \"ร้านซื้อมาขายไป\" + มีข้อมูลติดต่อ", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await p.goto(`${BASE}${LIST(w)}`, { waitUntil: "networkidle" });
      ok((await txt(p, `${tid("trips-products-subnav")} [aria-current="page"], ${tid("trips-products-subnav")} [aria-current="true"]`)).includes("ผู้ให้บริการ"), "แถบย่อย active");
      eq(await count(p, tid("trips-supplier-card")), 3, "การ์ด"); ok(await count(p, tid("trips-supplier-add")), "ปุ่มเพิ่ม");
      const a = `${tid("trips-supplier-card")}[data-supplier="${w.S.A}"]`;
      ok((await txt(p, a)).includes("ร้านซื้อมาขายไป") && (await txt(p, `${a} ${tid("trips-supplier-hascontact")}`)).includes("มีแล้ว"), "การ์ด A");
      await p.goto(`${BASE}${LIST(w)}?f=active`, { waitUntil: "networkidle" }); eq(await count(p, tid("trips-supplier-card")), 2, "ใช้งาน");
      await p.goto(`${BASE}${LIST(w)}?f=archived`, { waitUntil: "networkidle" }); eq(await count(p, tid("trips-supplier-card")), 1, "เก็บแล้ว");
      await p.goto(`${BASE}${LIST(w)}?q=${encodeURIComponent(w.codeA)}`, { waitUntil: "networkidle" }); eq(await count(p, tid("trips-supplier-card")), 1, "ค้นหา");
    });
  });
  await st("R-2", "ฟอร์มเพิ่ม: ตรวจบนจอก่อนส่ง (รหัสตัวเล็ก · อีเมลผิด ⇒ ข้อความที่ช่อง ไม่ส่งคำขอ) → กรอกครบ + ฐานะ \"ตัวแทน\" (มีป้ายตรวจกับนักบัญชี) + เงื่อนไขจ่าย มัดจำ 12.5% → บันทึก ⇒ ไปหน้า [id] · ฐาน: sellerRole SHOP_AGENT · contact · paymentTerms.depositBp 1250 · payeeType TH_PERSON", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      const caps = capture(p);
      await p.goto(`${BASE}${LIST(w)}/new`, { waitUntil: "networkidle" });
      await p.fill(tid("trips-supplier-name"), "ไกด์อิสระ สมหญิง"); await p.fill(tid("trips-supplier-code"), "gd-1"); await p.fill(tid("trips-supplier-email"), "x@"); await p.click(tid("trips-supplier-save")); await sleep(500);
      ok(await count(p, tid("trips-supplier-err-code")) && await count(p, tid("trips-supplier-err-email")), "ข้อความที่ช่อง"); eq(caps.filter((c) => c.body.includes("ไกด์อิสระ")).length, 0, "ไม่ส่งคำขอเมื่อผิดรูป");
      await p.fill(tid("trips-supplier-code"), `GD-${hex(2).toUpperCase()}`); await p.fill(tid("trips-supplier-email"), "somying@example.com"); await p.fill(tid("trips-supplier-phone"), "0899999999");
      await p.selectOption(tid("trips-supplier-payee"), "TH_PERSON"); await p.click(tid("trips-supplier-role-SHOP_AGENT")); ok(await count(p, tid("trips-supplier-role-warn")), "ป้ายตัวแทน"); eq(caps.filter((c) => c.body.includes("ไกด์อิสระ")).length, 0, "ยังไม่ส่งก่อนกดบันทึก");
      await p.check(tid("trips-supplier-terms-on")); await p.selectOption(tid("trips-supplier-timing"), "PREPAY"); await p.fill(tid("trips-supplier-days"), "7"); await p.fill(tid("trips-supplier-deposit"), "12.5");
      await p.click(tid("trips-supplier-save")); await p.waitForURL((u: URL) => /\/suppliers\/[^/?]+$/.test(u.pathname) && !u.pathname.endsWith("/new"), { timeout: 20_000 });
      eq(caps.filter((c) => c.body.includes("ไกด์อิสระ")).length, 1, "ตัวควบคุมบวก: ครบรูปแล้วส่งคำขอ 1 ครั้ง (ตัวจับคำขอใช้ได้)");
      newSup = decodeURIComponent(String(p.url()).split("/").pop() ?? "");
    });
    const r = R((await q(`SELECT "sellerRole", "payeeType", contact, "paymentTerms" pt, "tenantId" FROM "TripSupplier" WHERE id = $1`, [newSup]))[0]);
    eq([r.tenantId, r.sellerRole, r.payeeType, R(r.contact).email, R(r.pt).depositBp, R(r.pt).days, R(r.pt).timing], [w.tA, "SHOP_AGENT", "TH_PERSON", "somying@example.com", 1250, 7, "PREPAY"], "แถวในฐาน");
  });
  await st("R-3", "ฟอร์มแก้: เปลี่ยนชื่อ → \"บันทึกแล้ว\" + ฐานเปลี่ยน · มีคนแก้ก่อน (updateSupplier จากบริการระหว่างเปิดฟอร์ม) แล้วกดบันทึก ⇒ ข้อผิด STATE_CONFLICT + ปุ่มโหลดใหม่ · ฐานไม่ถูกทับ · รหัสชนกับ A ⇒ CODE_TAKEN", async () => {
    const w = needB(); ok(newSup, "ไม่มีผู้ให้บริการจาก R-2");
    await withPage({}, async (p) => {
      await p.goto(`${BASE}${LIST(w)}/${newSup}`, { waitUntil: "networkidle" });
      await p.fill(tid("trips-supplier-name"), "ไกด์อิสระ สมหญิง (แก้)"); await p.click(tid("trips-supplier-save")); await p.waitForSelector(tid("trips-supplier-saved"));
      eq(R((await q(`SELECT name FROM "TripSupplier" WHERE id = $1`, [newSup]))[0]).name, "ไกด์อิสระ สมหญิง (แก้)", "ชื่อในฐาน");
      await sleep(800);
      const g = okR(await scall("getSupplier", OAc(w), { unitId: w.uA, supplierId: newSup }), "getSupplier");
      okR(await scall("updateSupplier", OAc(w), { unitId: w.uA, supplierId: newSup, expectedUpdatedAt: R(g.supplier).updatedAt, name: "แก้จากที่อื่น" }), "updateSupplier");
      await p.fill(tid("trips-supplier-name"), "ทับของคนอื่น"); await p.click(tid("trips-supplier-save")); await p.waitForSelector(`${tid("trips-supplier-error")}[data-code="STATE_CONFLICT"]`);
      ok(await count(p, tid("trips-supplier-reload")), "ปุ่มโหลดใหม่"); eq(R((await q(`SELECT name FROM "TripSupplier" WHERE id = $1`, [newSup]))[0]).name, "แก้จากที่อื่น", "ไม่ทับ");
      await p.goto(`${BASE}${LIST(w)}/${newSup}`, { waitUntil: "networkidle" }); await p.fill(tid("trips-supplier-code"), w.codeA); await p.click(tid("trips-supplier-save"));
      await p.waitForSelector(`${tid("trips-supplier-error")}[data-code="CODE_TAKEN"]`); ok(!(await txt(p, tid("trips-supplier-error"))).includes("CODE_TAKEN"), "ไม่มีรหัสดิบบนจอ");
    });
  });
  await st("R-4", "เก็บ/คืนจากรายการ: กล่องยืนยันบอกผลกระทบ → เก็บ ⇒ ฐาน ARCHIVED + การ์ดย้ายไป \"เก็บแล้ว\" · คืน ⇒ ACTIVE · ผู้ให้บริการที่เก็บแล้วไม่อยู่ในตัวเลือกผูกสินค้า", async () => {
    const w = needB(); ok(newSup, "ไม่มีผู้ให้บริการจาก R-2");
    await withPage({}, async (p) => {
      await p.goto(`${BASE}${LIST(w)}?f=active`, { waitUntil: "networkidle" });
      await p.click(`${tid("trips-supplier-card")}[data-supplier="${newSup}"] ${tid("trips-supplier-archive")}`); await p.waitForSelector(tid("trips-supplier-archive-dialog"));
      ok((await txt(p, tid("trips-supplier-archive-dialog"))).includes("นำกลับมาใช้ได้ทุกเมื่อ"), "ข้อความกล่อง");
      await p.click(tid("trips-supplier-archive-confirm"));
      await until(async () => R((await q(`SELECT status FROM "TripSupplier" WHERE id = $1`, [newSup]))[0]).status, (s) => s === "ARCHIVED", "เก็บ");
      await p.goto(`${BASE}${LIST(w)}?f=archived`, { waitUntil: "networkidle" }); ok(await count(p, `${tid("trips-supplier-card")}[data-supplier="${newSup}"]`), "อยู่ในเก็บแล้ว");
      await p.goto(`${BASE}${PP(w, w.P.O!.id)}`, { waitUntil: "networkidle" }); await p.waitForSelector(tid("trips-supplier-change")); await p.click(tid("trips-supplier-change")); await p.waitForSelector(tid("trips-supplier-pick"));
      const opts = await p.locator(`${tid("trips-supplier-pick")} option`).evaluateAll((xs: HTMLOptionElement[]) => xs.map((x) => x.value));
      ok(!opts.includes(newSup) && !opts.includes(w.S.X) && opts.includes(w.S.A), `ตัวเลือก ${fmt(opts)}`);
      await p.goto(`${BASE}${LIST(w)}?f=archived`, { waitUntil: "networkidle" }); await p.click(`${tid("trips-supplier-card")}[data-supplier="${newSup}"] ${tid("trips-supplier-restore")}`);
      await until(async () => R((await q(`SELECT status FROM "TripSupplier" WHERE id = $1`, [newSup]))[0]).status, (s) => s === "ACTIVE", "คืน");
    });
  });

  await st("R-5", "r1 m2 m3 ฟอร์ม: ชน → กดโหลดใหม่ ⇒ กล่องข้อผิดหาย + ช่องเป็นค่าล่าสุด · มีช่องแก้ค้าง ⇒ ปุ่มเก็บกดไม่ได้ (ข้อความบอก) ช่องไม่หาย · บันทึกแล้วช่องปิดจนข้อมูลใหม่มา (พิมพ์แล้วไม่หาย) · ไม่มีช่องค้าง ⇒ เก็บต้องผ่านกล่องยืนยัน", async () => {
    const w = needB(); const id = w.S.B ?? ""; const status = async () => R((await q(`SELECT status FROM "TripSupplier" WHERE id = $1`, [id]))[0]).status;
    await withPage({}, async (p) => {
      await p.goto(`${BASE}${LIST(w)}/${id}`, { waitUntil: "networkidle" });
      const g = okR(await scall("getSupplier", OAc(w), { unitId: w.uA, supplierId: id }), "getSupplier");
      okR(await scall("updateSupplier", OAc(w), { unitId: w.uA, supplierId: id, expectedUpdatedAt: R(g.supplier).updatedAt, note: "จากอีกคน" }), "updateSupplier");
      await p.fill(tid("trips-supplier-note"), "ของฉัน"); await p.click(tid("trips-supplier-save")); await p.waitForSelector(tid("trips-supplier-reload")); await p.click(tid("trips-supplier-reload"));
      await until(async () => count(p, tid("trips-supplier-error")), (n) => n === 0, "กล่องข้อผิดหาย"); await until(async () => String(await p.locator(tid("trips-supplier-note")).inputValue()), (v) => v === "จากอีกคน", "ช่องเป็นค่าล่าสุด");
      await p.fill(tid("trips-supplier-note"), "ยังไม่บันทึก"); ok(await p.locator(tid("trips-supplier-archive")).isDisabled(), "มีช่องค้าง ⇒ ปุ่มเก็บปิด"); ok(await count(p, tid("trips-supplier-dirty")), "ข้อความบอก"); eq(await status(), "ACTIVE", "ยังไม่ถูกเก็บ");
      await p.route("**/*", async (r: Pg) => { const h = r.request().headers(); if (h["rsc"] && !h["next-action"]) await sleep(1500); await r.continue(); });
      await p.click(tid("trips-supplier-save")); await p.waitForSelector(tid("trips-supplier-saved")); ok(await p.locator(tid("trips-supplier-note")).isDisabled(), "ช่องปิดระหว่างรอข้อมูลใหม่");
      await p.fill(tid("trips-supplier-note"), "พิมพ์ต่อ"); await sleep(2500); eq(String(await p.locator(tid("trips-supplier-note")).inputValue()), "พิมพ์ต่อ", "ที่พิมพ์ต่อไม่หาย"); await p.unroute("**/*");
      await p.fill(tid("trips-supplier-note"), "ยังไม่บันทึก"); await p.click(tid("trips-supplier-archive")); await p.waitForSelector(tid("trips-supplier-archive-dialog")); eq(await status(), "ACTIVE", "กล่องยืนยันก่อน");
      await p.click(tid("trips-supplier-archive-confirm")); await p.waitForSelector(tid("trips-supplier-restore")); eq(await status(), "ARCHIVED", "เก็บหลังยืนยัน");
      await until(async () => p.locator(tid("trips-supplier-restore")).isEnabled(), (x) => x === true, "ปุ่มคืนพร้อม"); await p.click(tid("trips-supplier-restore")); await until(status, (s) => s === "ACTIVE", "คืน");
    });
  });

  // ═══════════════ P สินค้า (b2) ═══════════════
  console.log("\n── P: สินค้าของผู้ให้บริการ ──");
  await st("P-1", "กล่องสร้างสินค้า: \"ของผู้ให้บริการ\" → เลือก A → สร้าง ⇒ ฐาน sourceKind SUPPLIER + supplierId A · \"ของร้าน\" (ค่าเริ่ม) ⇒ OWN supplierId null", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      for (const src of ["SUPPLIER", "OWN"] as const) {
        const slug = `s11b-ui-${src.toLowerCase()}-${hex(3)}`;
        await p.goto(`${BASE}/app/u/${w.slug}/trips/products`, { waitUntil: "networkidle" }); await p.click(tid("trips-product-add"));
        if (src === "SUPPLIER") { await p.selectOption(tid("trips-product-create-source"), "SUPPLIER"); await p.waitForSelector(tid("trips-product-create-supplier")); await p.selectOption(tid("trips-product-create-supplier"), w.S.A); }
        await p.fill(tid("trips-product-create-th"), `สินค้า ${src}`); await p.fill(tid("trips-product-create-slug"), slug); await p.click(tid("trips-product-create-submit"));
        const r = await until(async () => R((await q(`SELECT "sourceKind" s, "supplierId" sup FROM "TripProduct" WHERE "tenantId" = $1 AND slug = $2`, [w.tA, slug]))[0]), (x) => !!x.s, "สร้างสินค้า");
        eq([r.s, r.sup], src === "SUPPLIER" ? ["SUPPLIER", w.S.A] : ["OWN", null], `แถว ${src}`);
      }
    });
  });
  await st("P-2", "ตัวแก้สินค้าของผู้ให้บริการ: ป้าย \"ยังเปิดขายไม่ได้ (รอระบบส่งคำขอจอง)\" ที่หัว + ในแผง · ปุ่มเผยแพร่ทำไม่ได้ · ชื่อผู้ให้บริการเป็นลิงก์ไปหน้าทะเบียน · สินค้าของร้าน (ร่าง) มีแผง \"ที่มาของสินค้า\" ไม่มีป้าย", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openEditor(p, w, w.P.V!); await p.waitForSelector(tid("trips-supplier-panel"));
      ok((await txt(p, tid("trips-product-supplier-notonsale"))).includes("ยังเปิดขายไม่ได้ (รอระบบส่งคำขอจอง)"), "ป้ายหัว"); ok(await count(p, tid("trips-supplier-notonsale")), "ป้ายแผง");
      const pub = p.locator(tid("trips-product-publish")); ok(!(await pub.count()) || (await pub.isDisabled()), "เผยแพร่ต้องกดไม่ได้");
      eq(await p.locator(`${tid("trips-supplier-panel-name")} a`).getAttribute("href"), `/app/u/${w.slug}/trips/products/suppliers/${w.S.A}`, "ลิงก์");
      await openEditor(p, w, w.P.O!); await p.waitForSelector(tid("trips-supplier-panel")); eq(await attr(p, tid("trips-supplier-panel"), "data-source"), "OWN", "แผง OWN"); eq(await count(p, tid("trips-product-supplier-notonsale")), 0, "OWN ไม่มีป้าย");
    });
  });
  await st("P-3", "ผูก/ปลดบนแผง: OWN → \"เปลี่ยนเป็นของผู้ให้บริการ\" เลือก B ⇒ ฐาน SUPPLIER/B · \"เปลี่ยนเป็นของร้าน\" ⇒ OWN/null · สินค้ามีต้นทุนผู้ให้บริการเดิม (PV) กดเปลี่ยนเป็นของร้าน ⇒ ข้อผิด SUPPLIER_HAS_COSTS เป็นข้อความ (ไม่มีรหัสดิบ) · ฐานไม่เปลี่ยน", async () => {
    const w = needB(); const row = async (id: string) => { const r = R((await q(`SELECT "sourceKind" s, "supplierId" sup FROM "TripProduct" WHERE id = $1`, [id]))[0]); return [r.s, r.sup]; };
    await withPage({}, async (p) => {
      await openEditor(p, w, w.P.O!); await p.waitForSelector(tid("trips-supplier-change")); await p.click(tid("trips-supplier-change")); await p.waitForSelector(tid("trips-supplier-pick"));
      await p.selectOption(tid("trips-supplier-pick"), w.S.B); await p.click(tid("trips-supplier-pick-confirm"));
      await until(() => row(w.P.O!.id), (r) => r[0] === "SUPPLIER" && r[1] === w.S.B, "ผูก");
      await p.waitForSelector(tid("trips-supplier-unlink")); await p.click(tid("trips-supplier-unlink")); await until(() => row(w.P.O!.id), (r) => r[0] === "OWN" && r[1] === null, "ปลด");
      await openEditor(p, w, w.P.V!); await p.waitForSelector(tid("trips-supplier-unlink")); await p.click(tid("trips-supplier-unlink"));
      await p.waitForSelector(`${tid("trips-supplier-panel-error")}[data-code="SUPPLIER_HAS_COSTS"]`); ok(!(await txt(p, tid("trips-supplier-panel-error"))).includes("SUPPLIER_HAS_COSTS"), "รหัสดิบ");
      eq(await row(w.P.V!.id), ["SUPPLIER", w.S.A], "PV ไม่เปลี่ยน");
    });
  });

  await st("P-4", "r1 m7: โหลดรายชื่อผู้ให้บริการล้ม (ตัดเครือข่าย) ⇒ \"โหลด…ไม่สำเร็จ\" ไม่ใช่ \"ไม่มีสิทธิ์\" · กดลองใหม่ได้รายชื่อ · ผู้ไม่มีสิทธิ์ทะเบียนยังเห็น \"ไม่มีสิทธิ์\" (ตัวควบคุม)", async () => {
    const w = needB(); const isAct = (r: Pg, f: string) => r.request().headers()["next-action"] === actionId(f);
    await withPage({}, async (p) => {
      await p.goto(`${BASE}/app/u/${w.slug}/trips/products`, { waitUntil: "networkidle" }); await p.click(tid("trips-product-add"));
      await p.route("**/*", async (r: Pg) => (isAct(r, "listActiveSuppliersAction") ? r.abort() : r.continue()));
      await p.selectOption(tid("trips-product-create-source"), "SUPPLIER"); await p.waitForSelector(tid("trips-product-create-nosupplier")); const m = await txt(p, tid("trips-product-create-nosupplier")); ok(m.includes("ไม่สำเร็จ") && !m.includes("ไม่มีสิทธิ์"), `ข้อความ ${m}`);
      await p.unroute("**/*"); await p.click(tid("trips-product-create-supplier-retry")); await p.waitForSelector(tid("trips-product-create-supplier"));
    });
    await withPage({ who: "pedit" }, async (p) => { await p.goto(`${BASE}/app/u/${w.slug}/trips/products`, { waitUntil: "networkidle" }); await p.click(tid("trips-product-add")); await p.selectOption(tid("trips-product-create-source"), "SUPPLIER"); await p.waitForSelector(tid("trips-product-create-nosupplier")); ok((await txt(p, tid("trips-product-create-nosupplier"))).includes("ไม่มีสิทธิ์"), "ผู้ไม่มีสิทธิ์"); eq(await count(p, tid("trips-product-create-supplier-retry")), 0, "ไม่มีปุ่มลองใหม่"); });
  });
  await st("P-5", "r1 m8 ปุ่มเผยแพร่ของสินค้าผู้ให้บริการปิดตั้งแต่ก่อนแผงตอบ (หน่วงคำตอบแผง 4 วินาที) · ป้ายยังเปิดขายไม่ได้ขึ้นแล้ว", async () => {
    const w = needB(); const isAct = (r: Pg, f: string) => r.request().headers()["next-action"] === actionId(f);
    await withPage({}, async (p) => {
      let held = 0; await p.route("**/*", async (r: Pg) => { if (isAct(r, "loadProductSupplierAction")) { held++; await sleep(4000); } await r.continue(); });
      await p.goto(`${BASE}${PP(w, w.P.V!.id)}`, { waitUntil: "domcontentloaded" }); await p.waitForSelector(tid("trips-product-publish")); await until(async () => held, (n) => n > 0, "แผงเริ่มโหลด");
      eq(await count(p, tid("trips-supplier-panel")), 0, "แผงยังไม่ตอบ"); ok(await p.locator(tid("trips-product-publish")).isDisabled(), "ปุ่มเผยแพร่ปิดก่อนแผงตอบ"); ok(await count(p, tid("trips-product-supplier-notonsale")), "ป้ายที่หัว"); await p.waitForSelector(tid("trips-supplier-panel"));
    });
  });

  // ═══════════════ C ต้นทุน (b2) ═══════════════
  console.log("\n── C: ตารางต้นทุน ──");
  await st("C-1", "บันทึก NET บนจอ (PC): เพิ่มแถว เด็ก · ราคาทุน \"7,777.31\" → บันทึก ⇒ ฐาน valueMinor 777731 (เด็ก) · ตัวอย่างบนจอ (data-retail/cost/shop) = examples ของ getSupplierCosts ทุกแถว · ขาดทุน ⇒ data-state loss + คำว่า \"ขาดทุน\"", async () => {
    const w = needB(); const P = w.P.C!;
    await withPage({}, async (p) => {
      await openEditor(p, w, P); await p.waitForSelector(tid("trips-scost")); ok(await count(p, tid("trips-scost-empty")), "ว่าง");
      ok((await txt(p, tid("trips-scost-estimate"))).includes("ประมาณการ — ตรวจกับนักบัญชีของร้าน"), "ป้ายประมาณการ");
      await p.click(tid("trips-scost-add")); await p.selectOption(tid("trips-scost-pax-0"), P.child); await p.fill(tid("trips-scost-value-0"), "7,777.31"); eq(await attr(p, tid("trips-scost-example-0"), "data-state"), "pending", "ก่อนบันทึก: ไม่คิดตัวอย่างเอง");
      await p.click(tid("trips-scost-save")); await p.waitForSelector(tid("trips-scost-saved"));
      eq((await dbCosts(P)).map((r) => [r.pax, r.mode, r.v, r.bp]), [[P.child, "NET", 777_731, null]], "ฐาน");
      await sameExamples(p, await view(w, P), "หลังบันทึก NET"); eq(await attr(p, tid("trips-scost-example-0"), "data-state"), "loss", "ขาดทุน"); ok((await txt(p, tid("trips-scost-example-0"))).includes("ขาดทุน"), "คำว่าขาดทุน");
    });
  });
  await st("C-2", "บันทึก % บนจอ (PC): เพิ่มแถว ผู้ใหญ่ · ร้านได้ \"12.34%\" → ฐาน valueBp 8766 (= 10000 − 1234 · แปลงด้วยสตริง) · get คืน pctToShopBp 1234 · ช่องแสดงกลับ \"12.34\" · ตัวอย่างบนจอ = getSupplierCosts (ขาย ฿10,000 · ทุน ฿8,766 · ร้านได้ ฿1,234)", async () => {
    const w = needB(); const P = w.P.C!;
    await withPage({}, async (p) => {
      await openEditor(p, w, P); await p.waitForSelector(tid("trips-scost")); const i = await count(p, "li[data-testid^='trips-scost-row-']");
      await p.click(tid("trips-scost-add")); await p.selectOption(tid(`trips-scost-pax-${i}`), P.adult); await p.selectOption(tid(`trips-scost-mode-${i}`), "PCT_OF_RETAIL"); await p.fill(tid(`trips-scost-value-${i}`), "12.34%");
      await p.click(tid("trips-scost-save")); await p.waitForSelector(tid("trips-scost-saved"));
      const db = (await dbCosts(P)).find((r) => r.pax === P.adult); eq([R(db).mode, R(db).bp, R(db).v], ["PCT_OF_RETAIL", 8766, null], "ฐาน");
      const v = await view(w, P); eq(R(A(v.rows).find((r) => r.paxTypeId === P.adult)).pctToShopBp, 1234, "get");
      await sameExamples(p, v, "หลังบันทึก %");
      const k = (await screenExamples(p)).findIndex((x: Rec) => x.rowId === R(A(v.rows).find((r) => r.paxTypeId === P.adult)).id);
      eq(String(await p.locator(tid(`trips-scost-value-${k}`)).inputValue()), "12.34", "ช่องแสดงกลับ");
      const t0 = await txt(p, tid(`trips-scost-example-${k}`)); ok(t0.includes("฿10,000") && t0.includes("฿8,766") && t0.includes("฿1,234"), `ข้อความตัวอย่าง ${t0}`);
    });
  });
  await st("C-3", "ค่าผิดรูปแจ้งที่แถว (ไม่ส่งคำขอ): % \"12.345\" · % \"100.01\" · NET \"abc\" · ช่วงวันถึงก่อนเริ่ม ⇒ แถวนั้น data-invalid + ข้อความที่แถว · ฐานไม่เปลี่ยน · แถวซ้ำมิติเดียวกัน (ไม่มีช่วง) ⇒ บริการตอบ COST_OVERLAP ชี้แถวที่ชน", async () => {
    const w = needB(); const P = w.P.C!; const before = await dbCosts(P);
    await withPage({}, async (p) => {
      const caps = capture(p); await openEditor(p, w, P); await p.waitForSelector(tid("trips-scost")); const i = await count(p, "li[data-testid^='trips-scost-row-']"); const saves = () => caps.filter((c) => c.body.includes("expectedKey")).length; const n0 = saves();
      await p.click(tid("trips-scost-add"));
      for (const [mode, val, from, to] of [["PCT_OF_RETAIL", "12.345", "", ""], ["PCT_OF_RETAIL", "100.01", "", ""], ["NET", "abc", "", ""], ["NET", "100", "2027-03-10", "2027-03-01"]] as const) {
        await p.selectOption(tid(`trips-scost-mode-${i}`), mode); await p.fill(tid(`trips-scost-value-${i}`), val); await p.fill(tid(`trips-scost-from-${i}`), from); await p.fill(tid(`trips-scost-to-${i}`), to);
        await p.click(tid("trips-scost-save")); await p.waitForSelector(`${tid(`trips-scost-row-${i}`)}[data-invalid="1"]`); ok(await count(p, tid(`trips-scost-row-error-${i}`)), `ข้อความแถว ${val}`);
      }
      eq(saves(), n0, "ไม่ส่งคำขอ"); eq(await dbCosts(P), before, "ฐานไม่เปลี่ยน");
      await p.selectOption(tid(`trips-scost-pax-${i}`), P.child); await p.selectOption(tid(`trips-scost-mode-${i}`), "NET"); await p.fill(tid(`trips-scost-value-${i}`), "100"); await p.fill(tid(`trips-scost-from-${i}`), ""); await p.fill(tid(`trips-scost-to-${i}`), "");
      await p.click(tid("trips-scost-save")); await p.waitForSelector(`${tid("trips-scost")} li[data-invalid="1"]`);
      const bad = await p.locator(`${tid("trips-scost")} li[data-invalid="1"]`).getAttribute("data-testid"); ok(/^trips-scost-row-\d+$/.test(String(bad)), `แถวที่ชี้ ${bad}`);
      ok((await txt(p, `${tid("trips-scost")} li[data-invalid="1"]`)).includes("ซ้อน"), "ข้อความซ้อน"); eq(await dbCosts(P), before, "ฐานไม่เปลี่ยน (ซ้อน)");
    });
  });
  await st("C-4", "กุญแจชนกัน: เปิดตารางไว้ → มีคนบันทึกต้นทุนชุดใหม่จากบริการ → กดบันทึกบนจอ ⇒ กล่อง \"มีคนแก้ต้นทุน…โหลดใหม่\" (STATE_CONFLICT) · ฐานเป็นชุดของอีกคน · กดโหลดใหม่ ⇒ ตารางแสดงชุดล่าสุด กล่องหาย", async () => {
    const w = needB(); const P = w.P.C!;
    await withPage({}, async (p) => {
      await openEditor(p, w, P); await p.waitForSelector(tid("trips-scost"));
      const g = await view(w, P); const rows = A(g.rows).map((r) => ({ optionId: r.optionId, paxTypeId: r.paxTypeId, mode: r.mode, valueMinor: r.valueMinor, pctToShopBp: r.pctToShopBp, travelFrom: r.travelFrom, travelTo: r.travelTo }));
      okR(await scall("setSupplierCosts", OAc(w), { unitId: w.uA, productId: P.id, expectedKey: g.key, rows: [...rows, { mode: "NET", valueMinor: 12_300, travelFrom: "2027-01-01", travelTo: "2027-01-31" }] }), "อีกคนบันทึก");
      const snap = await dbCosts(P); const i = await count(p, "li[data-testid^='trips-scost-row-']");
      await p.click(tid("trips-scost-add")); await p.fill(tid(`trips-scost-value-${i}`), "50"); await p.click(tid("trips-scost-save")); await p.waitForSelector(tid("trips-scost-conflict"));
      eq(await dbCosts(P), snap, "ฐานเป็นชุดของอีกคน"); await p.click(tid("trips-scost-reload")); await until(async () => count(p, tid("trips-scost-conflict")), (n) => n === 0, "กล่องหาย");
      eq(await count(p, "li[data-testid^='trips-scost-row-']"), snap.length, "แถวชุดล่าสุด");
    });
  });
  await st("C-5", "สกุล USD (สินค้าเรือของผู้ให้บริการต่างชาติ): หัวตาราง (USD) · ตัวอย่างใช้ $ และตรง getSupplierCosts (ขาย $1,100 · ทุน $800 · ร้านได้ $300)", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openEditor(p, w, w.P.U!); await p.waitForSelector(tid("trips-scost")); eq(await attr(p, tid("trips-scost"), "data-currency"), "USD", "สกุล");
      await sameExamples(p, await view(w, w.P.U!), "USD"); const t0 = await txt(p, tid("trips-scost-example-0")); ok(t0.includes("$1,100") && t0.includes("$800") && t0.includes("$300"), `ตัวอย่าง ${t0}`);
    });
  });
  await st("C-6", "ผู้ให้บริการถูกเก็บ (PX): ป้าย \"ถูกเก็บแล้ว — ล้างได้อย่างเดียว\" · ไม่มีช่องแก้/ปุ่มเพิ่ม/บันทึก · กด \"ล้างต้นทุนทั้งหมด\" ⇒ ฐานไม่มีแถวของ PX", async () => {
    const w = needB();
    await withPage({}, async (p) => {
      await openEditor(p, w, w.P.X!); await p.waitForSelector(tid("trips-scost-archived")); eq([await count(p, tid("trips-scost-add")), await count(p, tid("trips-scost-save")), await count(p, `${tid("trips-scost")} input`)], [0, 0, 0], "แก้ไม่ได้");
      await p.click(tid("trips-scost-clear")); await until(async () => (await dbCosts(w.P.X!)).length, (n) => n === 0, "ล้าง");
    });
  });
  await st("C-7", "m1 (หนี้ a2): แถวต้นทุนที่ไม่มีราคาปกติให้เทียบ (ฐานลบราคาเด็กของ PV ชั่วคราว) ⇒ ตัวอย่างบอก \"ยังไม่ได้ตั้งราคาขายของประเภทนี้โดยตรง\" แทนการเว้นว่าง · ค่า cost ยังมาจากบริการ (data-cost = costUnitMinor)", async () => {
    const w = needB(); const P = w.P.V!;
    const pr = R((await q(`SELECT * FROM "TripPrice" WHERE "productId" = $1 AND "paxTypeId" = $2`, [P.id, P.child]))[0]);
    await pool.query(`DELETE FROM "TripPrice" WHERE id = $1`, [pr.id]);
    try {
      await withPage({}, async (p) => {
        await openEditor(p, w, P); await p.waitForSelector(tid("trips-scost")); const v = await view(w, P); await sameExamples(p, v, "ไม่มีราคาเด็ก");
        const row = A(v.rows).find((r) => r.paxTypeId === P.child); const k = (await screenExamples(p)).findIndex((x: Rec) => x.rowId === R(row).id);
        eq(await attr(p, tid(`trips-scost-example-${k}`), "data-state"), "noretail", "สถานะ"); ok((await txt(p, tid(`trips-scost-example-${k}`))).includes("ยังไม่ได้ตั้งราคาขายของประเภทนี้โดยตรง"), "ข้อความ");
      });
    } finally { await ins(pool, "TripPrice", pr); }
  });

  await st("C-8", "r1 M1 ค่าขอบของช่อง (กดบันทึกจริง): ผิดรูป ⇒ แจ้งที่แถว ไม่ส่งคำขอ ฐานไม่เปลี่ยน — NET 12,34 · 1,5 · 1 2 · 10 000 · 0,123 · 1,2345 · $5 · ฿100 · 100. · -1 · 1e2 / % 1 2 · 1%2 · %12 · 12,5 · 100.01 · -1 | รับ — NET 1,234.50 · 10,000,000 · 0 / % 12.34% · 100 · 0", async () => {
    const w = needB(); const P = w.P.D!; const wrong: string[] = [];
    await withPage({}, async (p) => {
      const caps = capture(p); const sent = () => caps.filter((c) => c.body.includes("expectedKey")).length; await openEditor(p, w, P); await p.waitForSelector(tid("trips-scost")); await p.click(tid("trips-scost-add"));
      const table: [string, string, number | null][] = [
        ...["12,34", "1,5", "1 2", "10 000", "0,123", "1,2345", "$5", "฿100", "100.", "-1", "1e2"].map((v): [string, string, null] => ["NET", v, null]), ["NET", "1,234.50", 123_450], ["NET", "10,000,000", 1_000_000_000], ["NET", "0", 0],
        ...["1 2", "1%2", "%12", "12,5", "100.01", "-1"].map((v): [string, string, null] => ["PCT_OF_RETAIL", v, null]), ["PCT_OF_RETAIL", "12.34%", 8766], ["PCT_OF_RETAIL", "100", 0], ["PCT_OF_RETAIL", "0", 10_000],
      ];
      for (const [mode, text, want] of table) {
        await p.selectOption(tid("trips-scost-mode-0"), mode); await p.fill(tid("trips-scost-value-0"), text); const before = await dbCosts(P), n0 = sent(); await p.click(tid("trips-scost-save"));
        await p.waitForSelector(`${tid("trips-scost-saved")}, ${tid("trips-scost-row-error-0")}`); const errored = (await count(p, tid("trips-scost-row-error-0"))) > 0; const db = await dbCosts(P);
        if (want === null) { if (!errored || sent() !== n0 || !isDeepStrictEqual(db, before)) wrong.push(`${mode} "${text}" ควรผิดรูป แต่ฐาน=${fmt(db.map((r) => r.v ?? r.bp))}`); }
        else if (errored || db.length !== 1 || (mode === "NET" ? db[0]?.v : db[0]?.bp) !== want) wrong.push(`${mode} "${text}" ต้องได้ ${want} แต่ฐาน=${fmt(db.map((r) => r.v ?? r.bp))}`);
      }
    });
    eq(wrong, [], "ตารางค่าขอบ");
  });
  await st("C-9", "r1 M2 ราคาเด็กมาจากค่าเริ่ม 70% ของผู้ใหญ่ (ไม่มีแถวราคาเด็ก): ตารางราคาในหน้าเดียวกันแสดง ฿7,000 \"70% ของผู้ใหญ่\" ⇒ แผงต้นทุนต้องไม่บอกว่า \"ไม่มีราคาขาย\" แต่บอกว่ายังไม่ได้ตั้งโดยตรง (ทั้งแถว NET และ %)", async () => {
    const w = needB(); const P = w.P.D!; await pool.query(`DELETE FROM "TripPrice" WHERE "productId" = $1 AND "paxTypeId" = $2`, [P.id, P.child]);
    const g = await view(w, P); okR(await scall("setSupplierCosts", OAc(w), { unitId: w.uA, productId: P.id, expectedKey: g.key, rows: [{ paxTypeId: P.child, mode: "NET", valueMinor: 500_000 }, { paxTypeId: P.child, optionId: P.opt, mode: "PCT_OF_RETAIL", pctToShopBp: 2000 }] }), "ตั้งต้นทุน");
    await withPage({}, async (p) => {
      await openEditor(p, w, P); await p.waitForSelector(tid("trips-scost")); const tbl = (await p.locator("table tr").allInnerTexts()).map((x: string) => x.replace(/\s+/g, " ")).find((x: string) => x.includes("เด็ก") && x.includes("70%")) ?? "";
      ok(tbl.includes("฿7,000"), `ตัวควบคุม: ตารางราคาแสดงราคาเด็กจาก 70% — ${tbl || (await p.locator("table tr").allInnerTexts()).join(" / ").replace(/\s+/g, " ").slice(0, 600)}`);
      const ex = (await p.locator("[data-testid^='trips-scost-example-']").allInnerTexts()) as string[]; eq(ex.length, 2, "สองแถว"); for (const x of ex) ok(!x.includes("ไม่มีราคาขาย") && x.includes("ยังไม่ได้ตั้งราคาขายของประเภทนี้โดยตรง"), `ขัดกับตารางราคา: ${x}`);
    });
  });
  await st("C-10", "r1 m1 แถวค้างสกุลเก่า (บันทึกเป็น USD 800 แล้วสินค้าเปลี่ยนเป็น THB): เตือนพร้อมสกุล/ค่าจริง · ช่องค่าว่าง · กดบันทึกเฉย ๆ ⇒ แจ้งที่แถว ไม่ส่ง ฐานยังเป็น USD · ผู้ดูเห็น \"800 USD\" ไม่ใช่ THB · กรอกใหม่ครบ ⇒ ฐานเป็น THB ค่าใหม่", async () => {
    const w = needB(); const P = w.P.N!; const cur = async () => (await q(`SELECT currency c, "valueMinor" v, "valueBp" bp FROM "TripSupplierCost" WHERE "productId" = $1 ORDER BY mode`, [P.id])).map((r) => [r.c, r.v, r.bp]);
    await withPage({ who: "cview" }, async (p) => { await openEditor(p, w, P); await p.waitForSelector(tid("trips-scost")); const s = await txt(p, tid("trips-scost")); ok(s.includes("800 USD") && !s.includes("800 THB"), `ผู้ดู: ${s.slice(0, 400)}`); });
    await withPage({}, async (p) => {
      await openEditor(p, w, P); await p.waitForSelector(tid("trips-scost")); eq(await count(p, "[data-testid^='trips-scost-currency-']"), 2, "คำเตือนทุกแถว"); eq([await p.locator(tid("trips-scost-value-0")).inputValue(), await p.locator(tid("trips-scost-value-1")).inputValue()], ["", ""], "ช่องค่าว่าง");
      await p.click(tid("trips-scost-save")); await p.waitForSelector(tid("trips-scost-row-error-0")); eq(await cur(), [["USD", 80_000, null], ["USD", null, 8000]], "ฐานไม่เปลี่ยน");
      for (const i of [0, 1]) await p.fill(tid(`trips-scost-value-${i}`), (await p.locator(tid(`trips-scost-mode-${i}`)).inputValue()) === "NET" ? "25,000" : "20");
      await p.click(tid("trips-scost-save")); await p.waitForSelector(tid("trips-scost-saved")); eq(await cur(), [["THB", 2_500_000, null], ["THB", null, 8000]], "ฐานหลังกรอกใหม่"); eq(await count(p, "[data-testid^='trips-scost-currency-']"), 0, "คำเตือนหาย");
    });
  });
  await st("C-11", "r1 m4 m5: หน้าเปลี่ยน (เพิ่มตัวเลือกแล้วรีเฟรช) ⇒ ช่องเลือกในตารางมีของใหม่ แถวที่แก้ค้างไม่หาย · คนอื่นเปลี่ยนชุดระหว่างแก้ค้าง + รีเฟรช ⇒ กล่องโหลดใหม่ แถวยังอยู่ บันทึกทับไม่ได้ · สินค้าถูกเก็บระหว่างเปิด ⇒ ข้อความของต้นทุน + ปุ่มโหลดใหม่ ⇒ แก้ไม่ได้", async () => {
    const w = needB(); const P = w.P.D!; const TR = R(await import("@/lib/modules/trips")); const refresh = (p: Pg) => p.evaluate(() => (window as unknown as { next: { router: { refresh(): void } } }).next.router.refresh());
    await withPage({}, async (p) => {
      await openEditor(p, w, P); await p.waitForSelector(tid("trips-scost")); const n = await count(p, "li[data-testid^='trips-scost-row-']"); await p.click(tid("trips-scost-add")); await p.fill(tid(`trips-scost-value-${n}`), "321.5");
      okR(R(await (TR.createOption as AnyFn)(OAc(w), { unitId: w.uA, productId: P.id, name: { th: "รอบบ่ายใหม่", en: "New afternoon" }, durationMin: 60 })), "createOption"); await refresh(p);
      await until(async () => (await p.locator(`${tid(`trips-scost-option-${n}`)} option`).allInnerTexts()) as string[], (xs) => xs.includes("รอบบ่ายใหม่"), "ตัวเลือกใหม่ในตาราง"); eq(await p.locator(tid(`trips-scost-value-${n}`)).inputValue(), "321.5", "แถวค้างยังอยู่");
      const g = await view(w, P); okR(await scall("setSupplierCosts", OAc(w), { unitId: w.uA, productId: P.id, expectedKey: g.key, rows: [{ mode: "NET", valueMinor: 11_100 }] }), "อีกคนบันทึก"); okR(R(await (TR.createOption as AnyFn)(OAc(w), { unitId: w.uA, productId: P.id, name: { th: "รอบค่ำ", en: "Evening" }, durationMin: 60 })), "createOption 2"); await refresh(p);
      await p.waitForSelector(tid("trips-scost-conflict")); eq(await p.locator(tid(`trips-scost-value-${n}`)).inputValue(), "321.5", "แถวค้างยังอยู่ (ชุดเปลี่ยน)"); ok(await p.locator(tid("trips-scost-save")).isDisabled(), "บันทึกทับไม่ได้");
      await p.click(tid("trips-scost-reload")); await until(async () => count(p, "li[data-testid^='trips-scost-row-']"), (x) => x === 1, "ชุดล่าสุด"); eq(await count(p, tid("trips-scost-conflict")), 0, "กล่องหาย");
      const before = await dbCosts(P); await pool.query(`UPDATE "TripProduct" SET status = 'ARCHIVED' WHERE id = $1`, [P.id]); await p.fill(tid("trips-scost-value-0"), "5"); await p.click(tid("trips-scost-save")); await p.waitForSelector(tid("trips-scost-error"));
      const m = await txt(p, tid("trips-scost-error")); ok(m.includes("ต้นทุน") && !m.includes("เปลี่ยนผู้ให้บริการ"), `ข้อความ ${m}`); eq(await dbCosts(P), before, "ฐานไม่เปลี่ยน");
      await p.click(tid("trips-scost-reload")); await p.waitForSelector(tid("trips-scost-product-archived")); eq([await count(p, `${tid("trips-scost")} input`), await count(p, tid("trips-scost-save"))], [0, 0], "สินค้าเก็บแล้วแก้ไม่ได้");
    });
  });

  // ═══════════════ S สิทธิ์ · แยกร้าน ═══════════════
  console.log("\n── S: สิทธิ์ 3 ระดับ · ข้อมูลติดต่อ · แยกร้าน ──");
  let ownCaps: Cap[] = [];
  await st("S-1", "ไม่มี trips.cost.view (สิทธิ์ทริปอื่นครบ): หน้าแก้ PV เห็นแผงผู้ให้บริการ แต่ไม่มีตาราง/ตัวอย่างต้นทุน · HTML ดิบ + RSC + ผล server action ทุกคำขอ ⇒ ไม่มีตัวเลขทุนที่ตั้งไว้สักตัว · ตัวควบคุมบวก: เจ้าของบนหน้าเดียวกันเจอตัวเลขเหล่านี้", async () => {
    const w = needB();
    await withPage({ who: "nocost" }, async (p) => { await openEditor(p, w, w.P.V!); await p.waitForSelector(tid("trips-supplier-panel")); eq(await count(p, tid("trips-scost")), 0, "ไม่มีตาราง"); ok(await count(p, tid("trips-supplier-notonsale")), "แผงยังอยู่"); });
    const own = await grab("own", [PP(w, w.P.V!.id)]), nc = await grab("nocost", [PP(w, w.P.V!.id)]);
    ok(hits(own, COST_TOKENS).length >= 2, `ตัวควบคุมบวก: เจ้าของเจอ ${fmt(hits(own, COST_TOKENS))}`); eq(hits(nc, COST_TOKENS), [], "ผู้ไม่มีสิทธิ์เห็นตัวเลขทุน");
  });
  await st("S-2", "ยิง action ตรง (จับคำขอจริงของเจ้าของแล้วยิงซ้ำด้วย session อื่น): ไม่มีสิทธิ์ต้นทุน → loadProductSupplierAction ไม่มีตัวเลข/คีย์ costs · setSupplierCostsAction ⇒ FORBIDDEN · ดูอย่างเดียว (cview) setSupplierCostsAction ⇒ FORBIDDEN · ฐานไม่เปลี่ยน · ตัวควบคุมบวก: เจ้าของยิงแบบเดียวกัน (ชุดเดิม) ได้ ok", async () => {
    const w = needB(); const P = w.P.V!;
    await withPage({}, async (p) => {
      ownCaps = capture(p); await openEditor(p, w, P); await p.waitForSelector(tid("trips-scost"));
      await p.fill(tid("trips-scost-value-0"), String(await p.locator(tid("trips-scost-value-0")).inputValue())); await p.click(tid("trips-scost-save")); await p.waitForSelector(tid("trips-scost-saved"));
    });
    const load = capOf(ownCaps, (a) => a.productId === P.id && !("expectedKey" in a), "load"), save = capOf(ownCaps, (a) => "expectedKey" in a, "setSupplierCosts");
    const before = await dbCosts(P); const key = String((await view(w, P)).key); const sa = argsOf(save); const body = [sa[0], { ...R(sa[1]), expectedKey: key, rows: [{ mode: "NET", valueMinor: 1 }] }];
    const ldNc = await replay(load, await sess("nocost"), argsOf(load)); ok(/"ok":true/.test(ldNc) && !/"costs"/.test(ldNc), `load ของ nocost: ${ldNc.slice(0, 200)}`); eq(hits(ldNc, COST_TOKENS), [], "ตัวเลขใน load");
    for (const who of ["nocost", "cview"]) { const r = await replay(save, await sess(who), body); ok(/"code":"FORBIDDEN"/.test(r), `${who}: ${r.slice(0, 200)}`); eq(hits(r, COST_TOKENS), [], `${who} ตัวเลขในข้อผิด`); }
    eq(await dbCosts(P), before, "ฐานไม่เปลี่ยน");
    const ownR = await replay(save, await sess("own"), [sa[0], { ...R(sa[1]), expectedKey: key }]); ok(/"ok":true/.test(ownR), `ตัวควบคุมบวก: ${ownR.slice(0, 200)}`);
  });
  await st("S-3", "ดูอย่างเดียว (trips.cost.view): ตารางแสดงค่า (ร้านได้ 12.34% · ทุน 7777.31) + ตัวอย่างตรงบริการ · ป้าย \"ดูได้อย่างเดียว\" · ไม่มีช่องกรอก/ปุ่มเพิ่ม/บันทึก/ลบ · cost.edit ไม่มี view (cedit) แก้ได้ (data-can-edit 1)", async () => {
    const w = needB(); const P = w.P.V!;
    await withPage({ who: "cview" }, async (p) => {
      await openEditor(p, w, P); await p.waitForSelector(tid("trips-scost")); ok(await count(p, tid("trips-scost-readonly")), "ป้าย"); eq(await attr(p, tid("trips-scost"), "data-can-edit"), "0", "can-edit");
      eq([await count(p, `${tid("trips-scost")} input`), await count(p, `${tid("trips-scost")} select`), await count(p, tid("trips-scost-add")), await count(p, tid("trips-scost-save")), await count(p, "[data-testid^='trips-scost-remove-']")], [0, 0, 0, 0, 0], "ไม่มีตัวแก้");
      const t0 = await txt(p, tid("trips-scost")); ok(t0.includes("12.34%") && t0.includes("7777.31"), `ค่า ${t0.slice(0, 200)}`); await sameExamples(p, await view(w, P), "cview");
    });
    await withPage({ who: "cedit" }, async (p) => { await openEditor(p, w, P); await p.waitForSelector(tid("trips-scost")); eq(await attr(p, tid("trips-scost"), "data-can-edit"), "1", "cedit แก้ได้"); });
  });
  await st("S-4", "OQ281 ข้อมูลติดต่อ: ผู้มีแค่ trips.supplier.view เห็นชื่อ/รหัส/สถานะ ไม่มีปุ่มเพิ่ม/เก็บ · หน้า [id] เป็นแบบดูอย่างเดียว · HTML + RSC ของรายการและหน้า [id] ไม่มีอีเมล/เบอร์/หมายเหตุของ A · /new ⇒ หน้าไม่มีสิทธิ์ · ตัวควบคุมบวก: เจ้าของเจออีเมล/เบอร์", async () => {
    const w = needB(); const toks = [w.emailA, w.phoneA, "ส่งรายชื่อก่อน 17:00", "คุณสมชาย"];
    await withPage({ who: "sview" }, async (p) => {
      await p.goto(`${BASE}${LIST(w)}`, { waitUntil: "networkidle" }); eq(await attr(p, tid("trips-suppliers"), "data-can-edit"), "0", "can-edit");
      eq([await count(p, tid("trips-supplier-add")), await count(p, tid("trips-supplier-archive")), await count(p, tid("trips-supplier-hascontact"))], [0, 0, 0], "ไม่มีปุ่ม/ธงติดต่อ");
      await p.goto(`${BASE}${LIST(w)}/${w.S.A}`, { waitUntil: "networkidle" }); eq(await attr(p, tid("trips-supplier-form"), "data-mode"), "view", "โหมดดู"); ok(await count(p, tid("trips-supplier-viewonly")), "ป้ายดูอย่างเดียว");
      await p.goto(`${BASE}${LIST(w)}/new`, { waitUntil: "networkidle" }); eq(await count(p, tid("trips-supplier-form")), 0, "/new ต้องไม่มีฟอร์ม");
    });
    const urls = [LIST(w), `${LIST(w)}/${w.S.A}`]; const own = await grab("own", urls), sv = await grab("sview", urls);
    ok(hits(own, [w.emailA, w.phoneA]).length === 2, "ตัวควบคุมบวก"); eq(hits(sv, toks), [], "ผู้ดูเห็นข้อมูลติดต่อ");
    // r1 m6: คีย์ที่ OQ281 ไม่ให้ (จับเฉพาะ "คีย์: ค่าข้อมูล" — ไม่นับคีย์ข้อความ hasContact)
    const extra = (s: string) => ["payeeType", "sellerRole", "defaultChannel", "vatRegistered", "hasContact"].filter((k) => new RegExp(`${k}\\\\?":(true|false|null|\\\\?"[A-Z_]+\\\\?")`).test(s));
    eq(extra(own).length, 5, `ตัวควบคุมบวก: เจ้าของเจอคีย์ ${fmt(extra(own))}`); eq(extra(sv), [], "ผู้ดูได้คีย์เกิน ชื่อ/รหัส/สถานะ");
  });
  await st("S-5", "ไม่มีสิทธิ์ทะเบียน (มีแค่ trips.product.view): หน้ารายการ ⇒ หน้าไม่มีสิทธิ์ (ไม่มีการ์ด) · ตัวแก้สินค้า PV ไม่มีตารางต้นทุน และไม่มีปุ่มผูก/ปลด", async () => {
    const w = needB();
    await withPage({ who: "pview" }, async (p) => {
      await p.goto(`${BASE}${LIST(w)}`, { waitUntil: "networkidle" }); eq(await count(p, tid("trips-supplier-card")), 0, "การ์ด"); eq(await count(p, tid("trips-suppliers")), 0, "รายการ");
      await openEditor(p, w, w.P.V!); await sleep(1200); eq([await count(p, tid("trips-scost")), await count(p, tid("trips-supplier-change")), await count(p, tid("trips-supplier-unlink"))], [0, 0, 0], "แผง");
    });
  });
  await st("S-6", "ข้ามร้าน: เจ้าของร้าน B เปิด /suppliers/<id ของ A> ใต้หน่วยของ B ⇒ หน้าไม่พบ (ไม่มีชื่อ A) · ยิง action ของ A (เก็บผู้ให้บริการ · โหลดแผง · บันทึกต้นทุน) ด้วย session B + slug B ⇒ NOT_FOUND/ไม่สำเร็จ · ไม่มีตัวเลขทุน · ฐาน A ไม่เปลี่ยน", async () => {
    const w = needB(); ok(ownCaps.length, "ไม่มีคำขอที่จับจาก S-2");
    await withPage({ who: "ownB" }, async (p) => {
      await p.goto(`${BASE}${LIST(w, w.slugB)}/${w.S.A}`, { waitUntil: "networkidle" }); ok(await count(p, tid("trips-supplier-notfound")), "หน้าไม่พบ"); ok(!(await p.content()).includes("อควาเรียมอันดามัน"), "ชื่อ A รั่ว");
    });
    let stCap: Cap | undefined;
    await withPage({}, async (p) => { const caps = capture(p); await p.goto(`${BASE}${LIST(w)}?f=archived`, { waitUntil: "networkidle" }); await p.click(`${tid("trips-supplier-card")}[data-supplier="${w.S.X}"] ${tid("trips-supplier-restore")}`); await until(async () => caps.filter((c) => c.body.includes('"to":"ACTIVE"')).length, (n) => n > 0, "จับคำขอคืน"); stCap = capOf(caps, (a) => a.to === "ACTIVE", "คืน"); });
    await until(async () => R((await q(`SELECT status FROM "TripSupplier" WHERE id = $1`, [w.S.X]))[0]).status, (s) => s === "ACTIVE", "คืน X (ตัวควบคุม)");
    const ckB = await sess("ownB");
    const r1 = await replay(stCap!, ckB, [w.slugB, { supplierId: w.S.X, to: "ARCHIVED" }]); ok(/"code":"NOT_FOUND"/.test(r1), `เก็บข้ามร้าน: ${r1.slice(0, 200)}`);
    eq(R((await q(`SELECT status FROM "TripSupplier" WHERE id = $1`, [w.S.X]))[0]).status, "ACTIVE", "X ไม่ถูกเก็บโดยร้าน B");
    const load = capOf(ownCaps, (a) => a.productId === w.P.V!.id && !("expectedKey" in a), "load"), save = capOf(ownCaps, (a) => "expectedKey" in a, "save");
    const r2 = await replay(load, ckB, [w.slugB, { productId: w.P.V!.id }]); ok(/"code":"NOT_FOUND"/.test(r2) && !/"ok":true/.test(r2), `โหลดข้ามร้าน: ${r2.slice(0, 200)}`); eq(hits(r2, COST_TOKENS), [], "ตัวเลข");
    const before = await dbCosts(w.P.V!); const r3 = await replay(save, ckB, [w.slugB, { productId: w.P.V!.id, expectedKey: String((await view(w, w.P.V!)).key), rows: [] }]);
    ok(/"code":"NOT_FOUND"/.test(r3), `บันทึกข้ามร้าน: ${r3.slice(0, 200)}`); eq(await dbCosts(w.P.V!), before, "ฐานไม่เปลี่ยน");
  });
  await st("S-7", "m3: action ทุกตัวใน actions/trips-suppliers.ts ครอบด้วย safe() (throw ⇒ UNKNOWN ข้อความกลาง) · ไม่มี e.message ส่งกลับ · ข้อผิดบนจอใช้ข้อความตามรหัสใน trips.json (ไม่ใช้ message ดิบจากบริการ)", async () => {
    const src = readFileSync(join(ROOT, "src/lib/actions/trips-suppliers.ts"), "utf8");
    const fns = [...src.matchAll(/export async function (\w+)\(/g)].map((m) => m[1]); ok(fns.length >= 7, `action ${fmt(fns)}`);
    for (const f of fns) { const body = src.slice(src.indexOf(`export async function ${f}(`)).split(/\nexport async function /)[0] ?? ""; ok(/return safe\(/.test(body), `${f} ไม่ครอบ safe`); }
    ok(!/e\.message|err\.message|\.stack/.test(src.replace(/\/\/.*$/gm, "")), "มี e.message");
    const parts = readFileSync(join(ROOT, "src/components/trips/SupplierParts.tsx"), "utf8"); ok(/trips\.suppliers\.err/.test(parts) && !/fail\.message/.test(parts), "ข้อความตามรหัส");
  });

  const LEAK = (w: World) => [...COST_TOKENS, w.emailA, w.phoneA];
  const world0 = async (w: World) => JSON.stringify([await dbCosts(w.P.V!), await q(`SELECT id, name, status, "updatedAt" FROM "TripSupplier" WHERE "tenantId" = $1 ORDER BY id`, [w.tA]), await q(`SELECT id, "sourceKind", "supplierId", status FROM "TripProduct" WHERE "tenantId" = $1 ORDER BY id`, [w.tA])]);
  await st("S-8", "r1 เมทริกซ์ยิงตรง action 7 ตัว × 9 บทบาทในหน่วย (รวม trips.* · ระดับดู/ใช้งานจริง) = รหัสที่คาดทุกช่อง · trips.* และระดับ VIEW/USE ไม่ได้ต้นทุน · ผู้ไม่มีสิทธิ์ต้นทุนไม่ได้ตัวเลข · ฐานไม่เปลี่ยน", async () => {
    const w = needB(); const V = w.P.V!, X = w.S.A ?? "", bad: string[] = [], s0 = await world0(w);
    const calls: [string, unknown[]][] = [["loadProductSupplierAction", [{ productId: V.id }]], ["setSupplierCostsAction", [{ productId: V.id, expectedKey: "ผิด", rows: [{ mode: "NET", valueMinor: 1 }] }]], ["setProductSupplierAction", [{ productId: V.id, sourceKind: "SUPPLIER", supplierId: w.S.A }]], ["listActiveSuppliersAction", []], ["createSupplierAction", [{ name: "" }]], ["updateSupplierAction", [{ supplierId: X, expectedUpdatedAt: "2020-01-01T00:00:00.000Z", name: "x" }]], ["setSupplierStatusAction", [{ supplierId: X, to: "ACTIVE" }]]];
    const F = "FORBIDDEN", ED = ["INVALID_INPUT", "STATE_CONFLICT", "ok"], NO = [F, F, F];
    const want: Record<string, string[]> = {
      own: ["ok:edit", "STATE_CONFLICT", "ok", "ok", ...ED], nocost: ["ok:none", F, "ok", "ok", ...ED], cview: ["ok:view", F, F, "ok", ...NO], cedit: ["ok:edit", "STATE_CONFLICT", F, "ok", ...NO],
      sview: ["ok:none", F, F, "ok", ...NO], pview: ["ok:none", F, F, F, ...NO], star: ["ok:none", F, "ok", "ok", ...ED], lvView: ["ok:none", F, F, "ok", ...NO], lvUse: ["ok:none", F, "ok", "ok", ...ED],
    };
    for (const [who, exp] of Object.entries(want)) for (const [i, [name, args]] of calls.entries()) {
      const r = await act(who, name, [w.slug, ...args]); const acc = /"costAccess":"(\w+)"/.exec(r)?.[1]; const got = /"ok":true/.test(r) ? `ok${acc ? `:${acc}` : ""}` : (/"code":"(\w+)"/.exec(r)?.[1] ?? r.slice(0, 80));
      if (got !== exp[i]) bad.push(`${who}/${name}: ${got} ≠ ${exp[i]}`); if (/^(ok:none|FORBIDDEN)$/.test(got) && (hits(r, LEAK(w)).length || /"costs":/.test(r))) bad.push(`${who}/${name} รั่ว`);
      if (i === 0 && /edit|view/.test(acc ?? "") && !hits(r, COST_TOKENS).length) bad.push(`${who} ตัวควบคุมบวก: ไม่เจอตัวเลข`);
    }
    eq(bad, [], "เมทริกซ์"); eq(await world0(w), s0, "ฐานไม่เปลี่ยน");
  });
  await st("S-9", "r1 ข้ามหน่วยในร้านเดียวกัน: ผู้จัดการ/ผู้แก้ต้นทุนของหน่วย 2 ยิงด้วย slug หน่วย 2 + สินค้าของหน่วย 1 (โหลด · บันทึกต้นทุน · ผูกผู้ให้บริการ · แอบส่ง unitId หน่วย 1) ⇒ NOT_FOUND ไม่มีตัวเลข · ยิง slug หน่วย 1 หรือเปิดหน้าหน่วย 1 ⇒ 404 · ฐานไม่เปลี่ยน", async () => {
    const w = needB(); const V = w.P.V!, key = String((await view(w, V)).key), s0 = await world0(w);
    for (const who of ["mgr2", "cedit2", "own"]) for (const [name, a] of [["loadProductSupplierAction", { productId: V.id }], ["loadProductSupplierAction", { productId: V.id, unitId: w.uA }], ["setSupplierCostsAction", { productId: V.id, expectedKey: key, rows: [], unitId: w.uA }], ["setProductSupplierAction", { productId: w.P.O!.id, sourceKind: "SUPPLIER", supplierId: w.S.B, unitId: w.uA }]] as const) { const r = await act(who, name, [w.slug2, a], w.slug2); ok(/"code":"NOT_FOUND"/.test(r), `${who}/${name}: ${r.slice(0, 160)}`); eq(hits(r, LEAK(w)), [], `${who}/${name} ตัวเลข`); }
    for (const who of ["mgr2", "cedit2"]) { const r = await act(who, "loadProductSupplierAction", [w.slug, { productId: V.id }]); ok(r.startsWith("404") && !hits(r, LEAK(w)).length, `${who} slug หน่วย 1: ${r.slice(0, 120)}`); const h = await fetch(`${BASE}${PP(w, V.id)}`, { redirect: "manual", headers: { cookie: await sess(who) } }); eq([h.status, hits(await h.text(), LEAK(w))], [404, []], `${who} หน้าหน่วย 1`); }
    eq(await world0(w), s0, "ฐานไม่เปลี่ยน");
  });
  await st("S-10", "r1 m3 ข้อผิดฐานจริง: ส่งอักขระ null ให้บริการ throw (ตัวควบคุม: เรียกบริการตรงแล้ว throw จริง) ⇒ action ตอบ UNKNOWN ข้อความกลาง ไม่มีข้อความ Prisma/Postgres", async () => {
    const w = needB(); const bad = { name: "ก\u0000ข", payeeType: "FOREIGN" }; const direct = await scall("createSupplier", OAc(w), { ...bad, unitId: w.uA }); eq(direct.ok, "THROW", `ตัวควบคุม: ${fmt(direct)}`);
    for (const [name, a] of [["createSupplierAction", bad], ["loadProductSupplierAction", { productId: "a\u0000" }]] as const) { const r = await act("own", name, [w.slug, a]); ok(/"code":"UNKNOWN"/.test(r), `${name}: ${r.slice(0, 200)}`); ok(!/prisma|postgres|invalid byte|0x00|22021|TripSupplier/i.test(r), `${name} ข้อความดิบ: ${r.slice(0, 300)}`); }
  });

  // ═══════════════ L ภาษา · ล้น · คีย์ดิบ ═══════════════
  console.log("\n── L: สองภาษา · 390/1024/1440 · คีย์ดิบ ──");
  await st("L-1", "ข้อความ trips.suppliers ไทย/อังกฤษ คีย์ตรงกันทุกตัว · อังกฤษไม่มีอักษรไทย · คีย์ที่จอใช้ (t(\"…\")) มีครบทั้งสองภาษา", async () => {
    const th = R(JSON.parse(readFileSync(join(ROOT, "src/messages/th/trips.json"), "utf8")).suppliers), en = R(JSON.parse(readFileSync(join(ROOT, "src/messages/en/trips.json"), "utf8")).suppliers);
    const keys = (o: Rec, p = ""): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v as Rec, `${p}${k}.`) : [`${p}${k}`])).sort();
    eq(keys(en), keys(th), "คีย์"); ok(!THAI.test(JSON.stringify(en)), "อังกฤษมีอักษรไทย");
    const kset = new Set(keys(th));
    let created = 0;
    for (const f of ["ProductsScreen", "ProductsScreenEditor"]) for (const m of readFileSync(join(ROOT, `src/components/trips/${f}.tsx`), "utf8").matchAll(/\bt\("suppliers\.([a-zA-Z.]+)"/g)) { if (m[1]?.startsWith("create.")) created++; ok(kset.has(m[1] ?? ""), `${f}: ไม่มีคีย์ suppliers.${m[1]}`); }
    ok(created >= 6, `ตัวควบคุมบวก: เจอคีย์ suppliers.create.* ${created}`);
    for (const f of ["SupplierForm", "SupplierList", "SupplierProductPanel", "SupplierParts"]) {
      const s = readFileSync(join(ROOT, `src/components/trips/${f}.tsx`), "utf8");
      for (const m of s.matchAll(/\bt\("([a-zA-Z.]+)"/g)) { const k = m[1] ?? ""; if (!kset.has(k) && !kset.has(`err.${k}`)) throw new AssertFail(`${f}: ไม่มีคีย์ ${k}`); }
    }
  });
  await st("L-2", "อังกฤษ: รายการ + ฟอร์ม + แผงต้นทุน (เจ้าของ) และแผงของผู้ไม่มีสิทธิ์ต้นทุน — ไม่มีอักษรไทยในส่วนของจอนี้ (ยกเว้นชื่อที่ร้านตั้ง) · มีข้อความอังกฤษหลัก", async () => {
    const w = needB(); const strip = (s: string) => s.replace(/อควาเรียมอันดามัน|เรือเก่าเลิกขาย|ไกด์อิสระ[^\n]*|แก้จากที่อื่น|ทับของคนอื่น|บัตรอควาเรียม[^\n]*|ทริปเรือเก่า|ดำน้ำเกาะราชา[^\n]*|สินค้า (OWN|SUPPLIER)|คุณสมชาย|ส่งรายชื่อก่อน 17:00/g, "");
    await withPage({ loc: "en" }, async (p) => {
      await p.goto(`${BASE}${LIST(w)}`, { waitUntil: "networkidle" }); const a = strip(await txt(p, tid("trips-suppliers"))); ok(a.includes("Suppliers") && !THAI.test(a), `รายการ: ${a.match(/.{0,30}[฀-๿].{0,30}/)?.[0]}`);
      await p.goto(`${BASE}${LIST(w)}/${w.S.A}`, { waitUntil: "networkidle" }); const b = strip(await txt(p, tid("trips-supplier-form"))); ok(b.includes("selling role") && !THAI.test(b), `ฟอร์ม: ${b.match(/.{0,30}[฀-๿].{0,30}/)?.[0]}`);
      await openEditor(p, w, w.P.V!); await p.waitForSelector(tid("trips-scost")); const c = strip(await txt(p, tid("trips-supplier-panel"))); ok(c.includes("Supplier costs") && c.includes("Shop keeps") && !THAI.test(c), `แผง: ${c.match(/.{0,30}[฀-๿].{0,30}/)?.[0]}`);
    });
    await withPage({ loc: "en", who: "nocost" }, async (p) => { await openEditor(p, w, w.P.V!); await p.waitForSelector(tid("trips-supplier-panel")); eq(await count(p, tid("trips-scost")), 0, "ไม่มีตาราง"); const d = strip(await txt(p, tid("trips-supplier-panel"))); ok(d.includes("Not on sale yet") && !THAI.test(d), `แผงผู้ไม่มีสิทธิ์: ${d}`); });
  });
  await st("L-3", "ไม่ล้นแนวนอน 390/1024/1440 (ไทย+อังกฤษ): รายการ · ฟอร์มแก้ · ฟอร์มดูอย่างเดียว · ตัวแก้สินค้าที่มีตารางต้นทุน (แก้ได้/ดูอย่างเดียว) · และไม่มีคีย์ข้อความดิบ (trips.suppliers. / suppliers.) หรือรหัสข้อผิดดิบในข้อความบนจอ", async () => {
    const w = needB(); const bad: string[] = [];
    for (const loc of ["th", "en"]) for (const width of [390, 1024, 1440]) for (const [name, url, who, wait] of [["list", LIST(w), "own", "trips-suppliers"], ["form", `${LIST(w)}/${w.S.A}`, "own", "trips-supplier-form"], ["formView", `${LIST(w)}/${w.S.A}`, "sview", "trips-supplier-form"], ["costs", PP(w, w.P.V!.id), "own", "trips-scost"], ["costsView", PP(w, w.P.V!.id), "cview", "trips-scost"]] as const) {
      await withPage({ w: width, who, loc }, async (p) => {
        await p.goto(`${BASE}${url}`, { waitUntil: "networkidle" }); await p.waitForSelector(tid(wait)); await sleep(300);
        const o = await overflowOf(p); if (o) bad.push(`${loc}/${width}/${name} ล้น ${o}`);
        const t0 = await mainText(p); const m = t0.match(/\b(trips\.suppliers\.|suppliers\.(cost|panel|form|list|err)\.)\S*|\b(INVALID_INPUT|STATE_CONFLICT|SUPPLIER_HAS_COSTS|COST_OVERLAP|PCT_OF_RETAIL|SHOP_PRINCIPAL|SHOP_AGENT|TH_JURISTIC)\b/);
        if (m) bad.push(`${loc}/${width}/${name} ดิบ ${m[0]}`);
      });
    }
    eq(bad, [], "ล้น/คีย์ดิบ");
  });

  // ═══════════════ E ปิดท้าย ═══════════════
  console.log("\n── E: ปิดท้าย ──");
  await st("E-1", "ลบร้านชั่วคราว ⇒ ไม่เหลือร้าน/ผู้ให้บริการ/สินค้า/ผู้ใช้ของชุด", async () => {
    if (!W) throw new SkipErr("ไม่ได้สร้างฟิกซ์เจอร์"); const t = W.tA;
    if (BR) { await BR.close().catch(() => undefined); BR = null; }
    await cleanup();
    eq([await n1(`SELECT count(*)::int n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]), await n1(`SELECT count(*)::int n FROM "TripSupplier" WHERE "tenantId" = $1`, [t]), await n1(`SELECT count(*)::int n FROM "TripProduct" WHERE "tenantId" = $1`, [t]), await n1(`SELECT count(*)::int n FROM "User" WHERE email LIKE $1`, [`${EMAIL}%`])], [0, 0, 0, 0], "ค้าง");
  });
  exit = cks.some((c) => !c.ok) ? 1 : 0;
} catch (e) {
  console.log(`  💥 ${errMsg(e)} ${e instanceof Error ? String(e.stack).split("\n").slice(1, 5).join(" | ") : ""}`);
  cks.push({ id: "FATAL", ok: false });
} finally {
  if (BR) await BR.close().catch(() => undefined);
  try { await cleanup(); const left = (await q(`SELECT 1 FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).length; console.log(`  🧹 ล้างข้อมูลชุดนี้แล้ว (ร้านค้าง ${left})`); } catch (e) { console.log(`  ⚠️ ล้าง: ${errMsg(e)}`); }
  try { const m = R(await import("@/lib/core/db")); const p = R(m.prisma); if (typeof p.$disconnect === "function") await (p.$disconnect as AnyFn).call(p); } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const passed = cks.filter((c) => c.ok && !c.skip).length, failed = cks.filter((c) => !c.ok).map((c) => c.id), skipped = cks.filter((c) => c.skip).map((c) => c.id);
console.log(`\n${LABEL}: ${passed}/${cks.length} ผ่าน${skipped.length ? ` · ข้าม ${skipped.join(", ")}` : ""}${failed.length ? ` · แดง ${failed.join(", ")}` : ""}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed, skipped })}`);
process.exit(exit || (failed.length ? 1 : 0));
