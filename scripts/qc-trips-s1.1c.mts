// QC — TRIPS S1.1 รอบ c · รอบแก้หลังนักล่าท้ายใบ (มติ /root/trips-runs/reviews-S1.1-hunt.md) — ชุดของผู้สร้าง · โครงร้านชั่วคราว/เบราว์เซอร์ยกจาก qc-trips-s1.1c
// กลุ่ม: F ฟิกซ์เจอร์ · C สกุลเงินของต้นทุน (M1) · Y ช่วงวันปี พ.ศ. (m4) · I นำเข้าการจอง (m1) · G เหตุผลของด่านกันขาย (m2) · Q โควตาเอเจนซี่ (m3) · H ผู้ถือ Party (m6) · B ป้ายบนจอ (m5 · เล็ก) · E ปิดท้าย
// ตัวกลายพันธุ์ที่ตั้งใจจับ: ถอดล็อกสกุลใน updateProduct ⇒ C-1 C-3 · บริการไม่เทียบสกุลระดับคำขอ ⇒ C-2 · action ไม่ส่งต่อ currency ⇒ C-5 · จอไม่ส่งสกุล ⇒ C-4 · จอไม่มีกล่องโหลดใหม่ ⇒ C-4
//   บริการไม่ตรวจเพดานปี ⇒ Y-1 · จอไม่ตรวจ ⇒ Y-2 · นำเข้าไม่ดู sourceKind ⇒ I-1 · ไม่แนบเหตุ/แนบให้ทุกคน ⇒ G-1/G-2 G-3 · ถอดด่านโควตา/แม่แบบ/งาน/การผูก ⇒ Q-1/Q-2/Q-3/Q-4 · ถอด FOR SHARE ⇒ Q-5 · ไม่นับ TripSupplier ⇒ H-1 · ถอดป้าย ⇒ B-1 B-2
// 🔴 ร้านชั่วคราว slug `trips-s11c-*` ลบใน finally + กวาดค้างตอนเริ่ม · ไม่ยิงเครือข่ายออก (นอกจาก --base 127.0.0.1) · ไม่มี --base ⇒ ข้ามข้อที่ใช้จอ
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-s1.1c.mts --base http://127.0.0.1:3243 [--shots <dir>] [--ids C-1,Q-2]
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-s1.1c";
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
const rid = (p: string) => `s11cqc${p}${hex(5)}`;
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
const sha256hex = (s: string) => createHash("sha256").update(s).digest("hex");
const THAI = /[\u0E01-\u0E3A\u0E40-\u0E5B]/; // อักษรไทย (ไม่นับ ฿ U+0E3F ซึ่งเป็นสัญลักษณ์สกุลเงิน)
// ตัวเลขทุนที่ตั้งไว้ใน PV (ต้องไม่โผล่ให้ผู้ไม่มี trips.cost.view): NET เด็ก 7,777.31 · ร้านได้ผู้ใหญ่ 12.34% (ทุน = 876,600 จากบริการ)
const COST_TOKENS = ["777731", "7,777.31", "7777.31", "12.34", "876600", "8,766"];
const ADULT = 1_000_000, CHILD = 700_000;

let BR: Pg = null;
let exit = 1;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await pool.query<T>(sql, p)).rows;
const n1 = async (sql: string, p: unknown[] = []) => Number(R((await q(sql, p))[0]).n ?? -1);
const SLUG = "trips-s11c-", EMAIL = "trips-s11c-";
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
    await ins(pool, "Tenant", { id: tA, name: "อันดามันทัวร์ (QC S1.1c)", slug: `${SLUG}${STAMP}`, updatedAt: new Date() }); tenantIds.push(tA);
    await ins(pool, "Tenant", { id: tB, name: "ร้าน B (QC S1.1c)", slug: `${SLUG}${STAMP}-b`, updatedAt: new Date() }); tenantIds.push(tB);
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
      await ins(pool, "TripProduct", { id, tenantId: tA, unitId: uA, slug: `s11c-${hex(5)}`, productType: o.type ?? "TOUR", sourceKind: o.sup ? "SUPPLIER" : "OWN", supplierId: o.sup ?? null, status: "DRAFT", title: JSON.stringify({ th, en }), body: "{}", currency, deepDive: false, crossBorder: false, updatedAt: new Date() });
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
  { try { W = await buildWorld(); } catch (e) { worldErr = errMsg(e); } }
  await st("F-1", "ฟิกซ์เจอร์: ผู้ให้บริการ 3 ราย (X เก็บแล้ว) ผ่าน createSupplier · สินค้า 5 ตัว · oracle getSupplierCosts ของ PV: ผู้ใหญ่ร้านได้ 12.34% ⇒ ขาย 1,000,000 ทุน 876,600 ร้านได้ 123,400 · เด็ก NET 777,731 ⇒ ร้านได้ −77,731 (ขาดทุน)", async () => {
    const w = needB(); const v = await view(w, w.P.V!);
    const ex = (pax: string) => { const row = A(v.rows).find((r) => r.paxTypeId === pax); const e = A(v.examples).find((x) => x.rowId === R(row).id); return [R(e).retailUnitMinor, R(e).costUnitMinor, R(e).shopGetsUnitMinor]; };
    eq([ex(w.P.V!.adult), ex(w.P.V!.child)], [[ADULT, 876_600, 123_400], [CHILD, 777_731, -77_731]], "ตัวอย่าง PV");
    eq(await n1(`SELECT count(*)::int n FROM "TripSupplier" WHERE "tenantId" = $1 AND status = 'ARCHIVED'`, [w.tA]), 1, "X เก็บแล้ว");
  });

  // ═══════════════ เบราว์เซอร์ ═══════════════
  const sess = async (k: string, loc = "th") => {
    const w = world(); const token = `s11cqc${randomBytes(24).toString("base64url")}`;
    await ins(pool, "Session", { id: rid("se"), userId: w.U[k], tokenHash: sha256hex(token), userAgent: "s11cqc", idleExpiresAt: new Date(Date.now() + 2 * 3_600_000), expiresAt: new Date(Date.now() + 2 * 3_600_000) });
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

  // ═══════════════ ตัวช่วยของรอบ c ═══════════════
  const TR = R(await import("@/lib/modules/trips")), AG = R(await import("@/lib/modules/agency")), AGS = R(await import("@/lib/modules/agency/agent-side").catch(() => ({})));
  const callF = async (f: unknown, n: string, ...a: unknown[]): Promise<Rec> => { if (typeof f !== "function") throw new AssertFail(`ไม่มี ${n}`); try { return R(await (f as AnyFn)(...a)); } catch (e) { return { ok: "THROW", e: errMsg(e), code: String(R(e).code ?? "") }; } };
  const tr = (n: string, ...a: unknown[]) => callF(TR[n], `trips.${n}`, ...a), ag = (n: string, ...a: unknown[]) => callF(AG[n], `agency.${n}`, ...a);
  const failR = (r: Rec, code: string, what: string): Rec => { if (r.ok !== false || r.code !== code) throw new AssertFail(`${what}: ได้ ${fmt(r)} ต้อง ${code}`); return r; };
  const DAY = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const NOT_WIRED = "SUPPLIER_NOT_WIRED", GATE_TH = /ผู้ให้บริการ/;
  type PgC = pg.Client;
  const client = async (): Promise<PgC> => { const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect(); return c; };
  const lockRow = async (table: string, id: string): Promise<{ c: PgC; pid: number }> => { const c = await client(); await c.query("BEGIN"); await c.query(`SELECT id FROM "${table}" WHERE id = $1 FOR UPDATE`, [id]); return { c, pid: Number((await c.query("SELECT pg_backend_pid() p")).rows[0]?.p) }; };
  const waiters = async (pid: number) => n1(`WITH RECURSIVE w(p) AS (SELECT $1::int UNION SELECT a.pid FROM pg_stat_activity a JOIN w ON w.p = ANY(pg_blocking_pids(a.pid)) WHERE a.wait_event_type = 'Lock') SELECT (count(*) - 1)::int AS n FROM w`, [pid]);
  const mustWait = async (b: { pid: number }, n: number, what: string) => { const t0 = Date.now(); let w = 0; while (Date.now() - t0 < 12_000) { w = await waiters(b.pid); if (w >= n) return; await sleep(60); } throw new AssertFail(`${what}: ผู้รอล็อก ${w} < ${n} (ไม่ได้รอแถวจริง)`); };
  const unlock = async (b: { c: PgC }) => { await b.c.query("COMMIT").catch(() => undefined); await b.c.end().catch(() => undefined); };
  /** สินค้าฉบับร่างผ่านบริการจริง (ไม่มีราคา ⇒ เปลี่ยนสกุลได้) */
  const newProd = async (w: World, o: { currency?: string; sup?: string | null; th?: string } = {}): Promise<string> =>
    String(okR(await tr("createProduct", OAc(w), { unitId: w.uA, productType: o.currency ? "LIVEABOARD" : "TOUR", slug: `s11c-${hex(5)}`, title: { th: o.th ?? `สินค้ารอบ c ${hex(2)}` }, ...(o.currency ? { currency: o.currency } : {}), ...(o.sup ? { sourceKind: "SUPPLIER", supplierId: o.sup } : {}) }), "createProduct").id);
  const setCur = (w: World, id: string, currency: string) => tr("updateProduct", OAc(w), { unitId: w.uA, productId: id, currency });
  const getC = async (w: World, id: string) => okR(await scall("getSupplierCosts", OAc(w), { unitId: w.uA, productId: id }), "getSupplierCosts");
  const setCosts = async (w: World, id: string, rows: Rec[], extra: Rec = {}, key?: string, opts?: Rec) => scall("setSupplierCosts", OAc(w), { unitId: w.uA, productId: id, expectedKey: key ?? (await getC(w, id)).key, rows, ...extra }, opts);
  const costDb = async (id: string) => (await q<Rec>(`SELECT "valueMinor" v, currency c, "travelFrom"::text f, "travelTo"::text t FROM "TripSupplierCost" WHERE "productId" = $1 ORDER BY "valueMinor", "travelFrom" NULLS FIRST`, [id])).map((r) => [r.v, r.c]);
  const curOf = async (id: string) => String(R((await q(`SELECT currency c FROM "TripProduct" WHERE id = $1`, [id]))[0]).c);
  const srcKind = async (id: string) => String(R((await q(`SELECT "sourceKind" s FROM "TripProduct" WHERE id = $1`, [id]))[0]).s);
  const flip = (id: string, sup: string) => pool.query(`UPDATE "TripProduct" SET "sourceKind" = 'SUPPLIER', "supplierId" = $2 WHERE id = $1`, [id, sup]);
  let depN = 0;
  /** สินค้าทัวร์ + รอบ (ตรงฐาน) — ขายได้จริงเมื่อเป็นของร้าน */
  const sellable = async (w: World, o: { sup?: string | null; status?: string; cap?: number } = {}): Promise<Prod & { dep: string }> => {
    const id = rid("prd"), opt = rid("opt"), adult = rid("pt"), child = rid("pt");
    await ins(pool, "TripProduct", { id, tenantId: w.tA, unitId: w.uA, slug: `s11c-${hex(5)}`, productType: "TOUR", sourceKind: o.sup ? "SUPPLIER" : "OWN", supplierId: o.sup ?? null, status: o.status ?? "DRAFT", title: JSON.stringify({ th: `ทัวร์ขาย ${hex(3)}`, en: "Sale tour" }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, updatedAt: new Date() });
    await ins(pool, "TripOption", { id: opt, tenantId: w.tA, unitId: w.uA, productId: id, name: JSON.stringify({ th: "ครึ่งวัน", en: "Half day" }), durationMin: 240, sortOrder: 1, active: true, updatedAt: new Date() });
    for (const [pid, code, amt, so] of [[adult, "ADULT", 100_000, 0], [child, "CHILD", 80_000, 1]] as const) {
      await ins(pool, "TripPaxType", { id: pid, tenantId: w.tA, unitId: w.uA, productId: id, code, label: JSON.stringify({ th: code, en: code }), countsCapacity: true, active: true, sortOrder: so, updatedAt: new Date() });
      await ins(pool, "TripPrice", { id: rid("pr"), tenantId: w.tA, unitId: w.uA, productId: id, paxTypeId: pid, currency: "THB", amountMinor: amt, priority: 0, updatedAt: new Date() });
    }
    return { id, opt, adult, child, currency: "THB", dep: await newDep(w, id, opt, o.cap) };
  };
  const newDep = async (w: World, id: string, opt: string, cap = 10): Promise<string> => { const dep = rid("dep"), d = DAY(40 + (depN++ % 20)), startsAt = new Date(new Date(`${d}T01:00:00Z`).getTime() + depN * 60_000); await ins(pool, "TripDeparture", { id: dep, tenantId: w.tA, unitId: w.uA, productId: id, optionId: opt, localDate: d, startsAt, endsAt: new Date(startsAt.getTime() + 4 * 3_600_000), status: "OPEN", capacity: cap, sold: 0, held: 0, reserved: 0, cutoffAt: startsAt, version: 0, updatedAt: new Date() }); return dep; };
  const SC = (w: World, actor: Rec = { kind: "STAFF", userId: w.U.own }, channel = "COUNTER"): Rec => ({ tenantId: w.tA, unitId: w.uA, channel, actor, now: new Date(), locale: "th" });
  const line = (w: World, p: Prod & { dep: string }): Rec => ({ productKind: "TRIP", unitId: w.uA, productId: p.id, slotId: p.dep, optionId: p.opt, pax: [{ paxTypeId: p.adult, qty: 2 }], extras: [] });
  const sell = async (ctx: Rec, w: World, p: Prod & { dep: string }, how: "hold" | "book"): Promise<Rec> => {
    const lines = [line(w, p)], v = R(okR(await tr("quoteTrips", ctx, { lines }, {}), "quoteTrips").value), pub = R(ctx.actor).kind === "PUBLIC";
    const base = { quote: { lines }, quoteId: v.quoteId, quoteExpiresAt: v.expiresAt, idempotencyKey: `s${hex(6)}` };
    return how === "hold" ? tr("holdTrips", ctx, { ...base, ...(pub ? { basketToken: `bt${hex(16)}` } : {}) }, {}) : tr("bookTripsNow", ctx, { ...base, booker: { name: "ลูกค้า ทดสอบ", phone: `08${String(Date.now()).slice(-8)}` }, pay: { method: "PAY_LATER" } }, {});
  };
  const depRow = async (id: string) => { const d = R((await q(`SELECT sold, held, reserved FROM "TripDeparture" WHERE id = $1`, [id]))[0]); return [d.sold, d.held, d.reserved]; };
  // ── เอเจนซี่ (แบบ qc-trips-s1.1a1) ──
  let AGT: { acc: string; userId: string } | null = null; const IDN = `QC-S11C-${STAMP}`;
  const agentFx = async (w: World): Promise<{ acc: string; userId: string }> => {
    if (AGT) return AGT;
    const rt = okR(await ag("ensureAgentTiers", OAc(w)), "ensureAgentTiers"); const tier = String(A(rt.tiers).find((x) => x.code === "B")?.id ?? "") || null;
    const idn = rid("idn"), acc = rid("acc"), userId = rid("agu"), AL = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
    await ins(pool, "AgentIdentity", { id: idn, displayName: IDN, publicCode: `AG-${Array.from(randomBytes(6)).map((b) => AL[b % AL.length]).join("")}`, status: "ACTIVE", updatedAt: new Date() });
    await ins(pool, "AgentAccount", { id: acc, tenantId: w.tA, identityId: idn, kind: "AGENT", code: `QC${hex(2)}`.toUpperCase(), status: "ACTIVE", tierId: tier, partyId: rid("party"), unitIds: [w.uA], legalName: `${IDN} บจก.`, payeeType: "TH_JURISTIC", country: "TH", vatRegistered: false, approvedAt: new Date(), updatedAt: new Date() });
    await ins(pool, "AgentBalance", { agentAccountId: acc, tenantId: w.tA, updatedAt: new Date() });
    await ins(pool, "AgentUser", { id: userId, identityId: idn, displayName: `${IDN} own`, role: "OWNER", status: "ACTIVE", updatedAt: new Date() });
    await ins(pool, "AgentAccountMember", { id: rid("mem"), tenantId: w.tA, agentAccountId: acc, agentUserId: userId, role: "OWNER", active: true, addedByAgentUserId: userId, updatedAt: new Date() });
    await (AG.installAgencyPricingPort as AnyFn)?.();
    AGT = { acc, userId }; return AGT;
  };
  const dropAgent = async () => {
    const ids = (await q<{ id: string }>(`SELECT id FROM "AgentIdentity" WHERE "displayName" LIKE 'QC-S11C-%'`)).map((r) => r.id); if (!ids.length) return;
    const us = (await q<{ id: string }>(`SELECT id FROM "AgentUser" WHERE "identityId" = ANY($1::text[])`, [ids])).map((r) => r.id); const accs = (await q<{ id: string }>(`SELECT id FROM "AgentAccount" WHERE "identityId" = ANY($1::text[])`, [ids])).map((r) => r.id);
    await pool.query(`DELETE FROM "AgentBalance" WHERE "agentAccountId" = ANY($1::text[])`, [accs]).catch(() => undefined);
    for (const t of ["AgentAccountMember", "AgentLogin", "AgentSession"]) await pool.query(`DELETE FROM "${t}" WHERE "agentUserId" = ANY($1::text[])`, [us]).catch(() => undefined);
    await pool.query(`DELETE FROM "AgentUser" WHERE id = ANY($1::text[])`, [us]).catch(() => undefined); await pool.query(`UPDATE "AgentAccount" SET "identityId" = NULL WHERE id = ANY($1::text[])`, [accs]).catch(() => undefined);
    await pool.query(`DELETE FROM "AgentIdentity" WHERE id = ANY($1::text[])`, [ids]).catch((e: unknown) => console.log(`  ⚠️ ตัวตนเอเจนซี่: ${errMsg(e)}`));
  };
  await dropAgent();
  const setAllot = (w: World, dep: string, acc: string, qty: number, expectedQty: number | null) => ag("setDepartureAllotment", OAc(w), { departureId: dep, agentAccountId: acc, qty, expectedQty });
  const setPS = (w: World, id: string, sup: string | null) => tr("setProductSupplier", OAc(w), { unitId: w.uA, productId: id, sourceKind: sup ? "SUPPLIER" : "OWN", supplierId: sup });
  const allotN = (dep: string) => n1(`SELECT count(*)::int n FROM "AgentAllotment" WHERE "slotId" = $1`, [dep]);

  // ═══════════════ C สกุลเงินของต้นทุน (M1) ═══════════════
  console.log("\n── C: สกุลเงินของต้นทุน (M1) ──");
  await st("C-1", "มีแถวทุน ⇒ updateProduct สกุลอื่น = CURRENCY_LOCKED (ข้อความบอกเรื่องราคาทุน) · สกุล/แถวเดิม · ตัวควบคุม: ล้างชุดแล้วเปลี่ยนได้ · แก้ชื่ออย่างเดียวยังได้ตอนมีทุน", async () => {
    const w = world(), id = await newProd(w, { currency: "USD", sup: w.S.B }); okR(await setCosts(w, id, [{ mode: "NET", valueMinor: 80_000 }]), "ตั้งทุน");
    const r = failR(await setCur(w, id, "THB"), "CURRENCY_LOCKED", "มีทุน"); ok(/ราคาทุน/.test(String(r.message)), `ข้อความ ${fmt(r.message)}`);
    eq([await curOf(id), await costDb(id)], ["USD", [[80_000, "USD"]]], "ฐานไม่เปลี่ยน");
    okR(await tr("updateProduct", OAc(w), { unitId: w.uA, productId: id, title: { th: "ชื่อใหม่" }, currency: "USD" }), "แก้ชื่อ+สกุลเดิม");
    okR(await setCosts(w, id, []), "ล้างชุด"); okR(await setCur(w, id, "THB"), "เปลี่ยนหลังล้าง"); eq(await curOf(id), "THB", "สกุลหลังล้าง");
    for (const [l, re] of [["th", /ราคาทุน/], ["en", /supplier costs/i]] as const) ok(re.test(String(R(R(JSON.parse(readFileSync(join(ROOT, `src/messages/${l}/trips.json`), "utf8"))).errors).CURRENCY_LOCKED)), `messages ${l}`);
  });
  await st("C-2", "บริการเทียบสกุลที่จอเห็น (ฟิลด์ currency ระดับคำขอ): ไม่ตรง ⇒ CURRENCY_MISMATCH ไม่เขียน ทั้งชุดมีแถว (แถวไม่บอกสกุล) และชุดว่าง (ล้าง) · ตรง ⇒ ได้ · ไม่ส่ง ⇒ พฤติกรรมเดิม", async () => {
    const w = world(), id = await newProd(w, { currency: "USD", sup: w.S.B }), row = { mode: "NET", valueMinor: 80_000 };
    failR(await setCosts(w, id, [row], { currency: "THB" }), "CURRENCY_MISMATCH", "มีแถว"); eq(await costDb(id), [], "ไม่เขียน");
    okR(await setCosts(w, id, [row], { currency: "USD" }), "ตรง"); failR(await setCosts(w, id, [], { currency: "THB" }), "CURRENCY_MISMATCH", "ชุดว่าง"); eq(await costDb(id), [[80_000, "USD"]], "แถวคงอยู่");
    okR(await setCosts(w, id, [], { currency: "USD" }), "ล้างสกุลตรง"); okR(await setCosts(w, id, [row]), "ไม่ส่งสกุล");
  });
  await st("C-3", "ยิงพร้อมกัน ×6 (สลับลำดับคิว · ตัวขวางถือแถวสินค้า · ผู้รอยืนยันด้วย pg_blocking_pids): ตั้งทุน \"800 USD\" ∥ เปลี่ยนสกุลเป็น THB ⇒ ไม่มีรอบไหนจบด้วยแถวที่สกุลไม่ใช่ USD หรือไม่ตรงสินค้า · ไม่ throw", async () => {
    const w = world(); const ends: string[] = [];
    for (let i = 0; i < 6; i++) {
      const id = await newProd(w, { currency: "USD", sup: w.S.B }), key = String((await getC(w, id)).key), b = await lockRow("TripProduct", id);
      const a = () => setCosts(w, id, [{ mode: "NET", valueMinor: 80_000, currency: "USD" }], {}, key), c = () => setCur(w, id, "THB"); let rs: Rec[] = [];
      try { const first = i % 2 ? c() : a(); await mustWait(b, 1, "คำสั่งแรก"); const second = i % 2 ? a() : c(); await mustWait(b, 2, "คำสั่งสอง"); await unlock(b); rs = await Promise.all([first, second]); } finally { await unlock(b); }
      ok(rs.every((r) => r.ok !== "THROW"), `รอบ ${i} throw ${fmt(rs)}`); const rows = await costDb(id), cur = await curOf(id);
      ok(rows.every((x) => x[1] === "USD") && (rows.length === 0 || cur === "USD"), `รอบ ${i}: แถว ${fmt(rows)} สินค้า ${cur}`); ends.push(rows.length ? "ทุน" : "สกุล");
    }
    ok(ends.includes("ทุน") && ends.includes("สกุล"), `ต้องเห็นทั้งสองผู้ชนะ: ${ends.join(",")}`);
  });
  await st("C-4", "[จอ] เปิดค้างชุดว่างสกุล USD → อีกฝ่ายเปลี่ยนเป็น THB → ใส่ 800 กดบันทึก ⇒ ไม่เขียน · ไม่มี \"บันทึกแล้ว\" · กล่องสกุลเปลี่ยน + ปุ่มโหลดใหม่ · ปุ่มบันทึกปิด · คำขอส่ง currency USD ทั้งระดับคำขอและทุกแถว · กดโหลดใหม่ ⇒ ป้าย THB แล้วบันทึก 800 THB ได้", async () => {
    const w = needB(), id = await newProd(w, { currency: "USD", sup: w.S.B, th: "จอเก่าสกุลเก่า" });
    await withPage({}, async (p) => {
      const caps = capture(p); await p.goto(`${BASE}${PP(w, id)}`, { waitUntil: "networkidle" }); await p.waitForSelector(tid("trips-scost")); await sleep(400);
      okR(await setCur(w, id, "THB"), "อีกฝ่ายเปลี่ยนสกุล");
      await p.click(tid("trips-scost-add")); ok(/\(USD\)/.test(await txt(p, tid("trips-scost-row-0"))), "จอยังเห็น USD"); await p.fill(tid("trips-scost-value-0"), "800"); await p.click(tid("trips-scost-save"));
      await until(async () => (await count(p, tid("trips-scost-saved"))) + (await count(p, tid("trips-scost-conflict"))) + (await count(p, tid("trips-scost-error"))), (n) => n > 0, "ไม่มีผลบนจอ");
      eq(await costDb(id), [], "ไม่เขียน"); eq(await count(p, tid("trips-scost-saved")), 0, "ไม่บอกว่าบันทึกแล้ว");
      eq([await count(p, tid("trips-scost-conflict")), await attr(p, tid("trips-scost-conflict"), "data-reason")], [1, "currency"], "กล่อง"); ok(/สกุลเงิน/.test(await txt(p, tid("trips-scost-conflict"))), "ข้อความ"); eq(await p.locator(tid("trips-scost-save")).isDisabled(), true, "ปุ่มบันทึก");
      const sent = R(argsOf(capOf(caps, (a) => Array.isArray(a.rows), "บันทึกต้นทุน"))[1]); eq([sent.currency, A(sent.rows).map((x) => x.currency)], ["USD", ["USD"]], "สกุลในคำขอ");
      await p.click(tid("trips-scost-reload")); await until(() => attr(p, tid("trips-scost"), "data-currency"), (v) => v === "THB", "สกุลหลังโหลดใหม่"); eq(await count(p, tid("trips-scost-conflict")), 0, "กล่องหาย");
      await p.click(tid("trips-scost-add")); await p.fill(tid("trips-scost-value-0"), "800"); await p.click(tid("trips-scost-save")); await p.waitForSelector(tid("trips-scost-saved")); eq(await costDb(id), [[80_000, "THB"]], "บันทึกใหม่");
    });
  });
  await st("C-5", "[action จริง] setSupplierCostsAction ส่งต่อ currency ระดับคำขอ: ชุดว่าง + สกุลเก่า ⇒ CURRENCY_MISMATCH แถวคง · สกุลตรง ⇒ ล้างได้", async () => {
    const w = needB(), id = await newProd(w, { currency: "USD", sup: w.S.B }); okR(await setCosts(w, id, [{ mode: "NET", valueMinor: 5_000 }]), "ตั้ง"); const key = String((await getC(w, id)).key);
    const a = await act("own", "setSupplierCostsAction", [w.slug, { productId: id, expectedKey: key, rows: [], currency: "THB" }]); ok(/"code":"CURRENCY_MISMATCH"/.test(a), a); eq(await costDb(id), [[5_000, "USD"]], "แถวคง");
    const b = await act("own", "setSupplierCostsAction", [w.slug, { productId: id, expectedKey: key, rows: [], currency: "USD" }]); ok(/"ok":true/.test(b), b); eq(await costDb(id), [], "ล้าง");
  });

  // ═══════════════ Y ช่วงวันปี พ.ศ. (m4) ═══════════════
  console.log("\n── Y: ช่วงวันปี พ.ศ. (m4) ──");
  await st("Y-1", "บริการ: ปีของวันเริ่ม/วันสิ้นสุดเกินปีปัจจุบัน + 10 ⇒ COST_YEAR_RANGE ชี้แถว ไม่เขียน · ขอบ +10 ได้ · ไม่ขึ้นกับเวลาเครื่อง (opts.now) · view บอกปีสูงสุดค่าเดียวกัน", async () => {
    const w = world(), id = await newProd(w, { sup: w.S.A }), now = new Date("2027-03-01T00:00:00Z"), put = async (rows: Rec[], at = now) => setCosts(w, id, rows, {}, undefined, { now: at }), N = (o: Rec) => ({ mode: "NET", valueMinor: 1_000, ...o });
    const r = failR(await put([N({}), N({ travelFrom: "2570-01-01", travelTo: "2570-01-31" })]), "COST_YEAR_RANGE", "พ.ศ. 2570"); eq(r.row, 1, "แถว"); ok(/ค\.ศ\./.test(String(r.message)), `ข้อความ ${fmt(r.message)}`);
    eq(failR(await put([N({ travelFrom: "2030-01-01", travelTo: "2573-01-01" })]), "COST_YEAR_RANGE", "วันสิ้นสุด").row, 0, "แถว"); failR(await put([N({ travelFrom: "2038-01-01" })]), "COST_YEAR_RANGE", "+11"); eq(await costDb(id), [], "ไม่เขียน");
    okR(await put([N({ travelFrom: "2037-01-01", travelTo: "2037-12-31" })]), "ขอบ +10"); okR(await put([N({ travelFrom: "2038-01-01" })], new Date("2028-01-02T00:00:00Z")), "ปีเลื่อนตามเวลาที่ให้");
    eq(okR(await scall("getSupplierCosts", OAc(w), { unitId: w.uA, productId: id }, { now }), "get").travelYearMax, 2037, "travelYearMax");
  });
  await st("Y-2", "[จอ] วันเริ่ม 2570-01-01 กดบันทึก ⇒ แถวนั้นขึ้นข้อความ \"ใช้ปี ค.ศ.\" ไม่ส่งคำขอ ไม่เขียน · แก้เป็นปี ค.ศ. แล้วบันทึกได้ (อังกฤษ: ข้อความไม่มีอักษรไทย)", async () => {
    const w = needB(), id = await newProd(w, { sup: w.S.A, th: "ปี พ.ศ." });
    await withPage({}, async (p) => {
      const caps = capture(p); await p.goto(`${BASE}${PP(w, id)}`, { waitUntil: "networkidle" }); await p.waitForSelector(tid("trips-scost"));
      await p.click(tid("trips-scost-add")); await p.fill(tid("trips-scost-value-0"), "10"); await p.click(tid("trips-scost-add")); await p.fill(tid("trips-scost-value-1"), "20"); await p.fill(tid("trips-scost-from-1"), "2570-01-01"); await p.click(tid("trips-scost-save"));
      await p.waitForSelector(tid("trips-scost-row-error-1")); ok(/ค\.ศ\./.test(await txt(p, tid("trips-scost-row-error-1"))), "ข้อความ"); eq([await count(p, tid("trips-scost-row-error-0")), caps.filter((c) => c.body.includes("expectedKey")).length, await costDb(id)], [0, 0, []], "ไม่ส่ง");
      await p.fill(tid("trips-scost-from-1"), DAY(60)); await p.click(tid("trips-scost-save")); await p.waitForSelector(tid("trips-scost-saved")); eq((await costDb(id)).length, 2, "บันทึก");
    });
    await withPage({ loc: "en" }, async (p) => { await p.goto(`${BASE}${PP(w, id)}`, { waitUntil: "networkidle" }); await p.waitForSelector(tid("trips-scost")); await p.fill(tid("trips-scost-from-1"), "2570-01-01"); await p.click(tid("trips-scost-save")); await p.waitForSelector(tid("trips-scost-row-error-1")); const t0 = await txt(p, tid("trips-scost-row-error-1")); ok(!THAI.test(t0) && /Buddhist/.test(t0), t0); });
  });

  // ═══════════════ I นำเข้าการจอง (m1) ═══════════════
  console.log("\n── I: นำเข้าการจอง (m1) ──");
  const importPv = async (w: World, prod: string, dep: string): Promise<Rec> => {
    const I = R(await import("@/lib/modules/trips/import")); const d = R((await q(`SELECT "localDate"::text d, to_char("startsAt" + interval '7 hours', 'HH24:MI') h FROM "TripDeparture" WHERE id = $1`, [dep]))[0]), slug = String(R((await q(`SELECT slug FROM "TripProduct" WHERE id = $1`, [prod]))[0]).slug);
    const csv = `﻿สินค้า,วันเดินทาง,เวลาออก,ชื่อผู้จอง,โทร,ผู้ใหญ่\n${slug},${String(d.d)},${String(d.h)},สมชาย ทดสอบ,0812345678,2\n`;
    const up = okR(await callF(I.uploadTripImport, "upload", OAc(w), { unitId: w.uA, kind: "BOOKINGS", fileName: "b.csv", data: new TextEncoder().encode(csv) }), "upload"); const g = await callF(I.getTripImport, "get", OAc(w), { unitId: w.uA, batchId: up.batchId });
    return okR(await callF(I.previewTripImport, "preview", OAc(w), { unitId: w.uA, batchId: up.batchId, mapping: g.proposal, options: { noPriorPayment: true } }), "preview");
  };
  await st("I-1", "ตรวจไฟล์นำเข้าการจองของสินค้าผู้ให้บริการ ⇒ mustFix 1 (SUPPLIER_NOT_WIRED ข้อความไทย/อังกฤษ) ตั้งแต่ขั้นตรวจ · ตัวควบคุม: สินค้าของร้านไฟล์รูปเดียวกัน ⇒ mustFix 0", async () => {
    const w = world(), s = await sellable(w, { sup: w.S.A }), o = await sellable(w);
    const a = await importPv(w, s.id, s.dep), is = A(R(A(a.rows)[0]).issues); eq([R(a.summary).mustFix, R(a.summary).create, is.filter((x) => x.severity === "MUST_FIX").map((x) => x.code)], [1, 0, [NOT_WIRED]], `ผู้ให้บริการ ${fmt(is)}`);
    const x = is.find((y) => y.code === NOT_WIRED) ?? {}; ok(/ผู้ให้บริการยังขายไม่ได้/.test(String(x.reason)) && !THAI.test(String(x.reasonEn)) && /supplier/i.test(String(x.reasonEn)), fmt(x));
    const b = await importPv(w, o.id, o.dep); eq([R(b.summary).mustFix, R(b.summary).create], [0, 1], `ของร้าน ${fmt(b)}`);
  });

  // ═══════════════ G เหตุผลของด่านกันขาย (m2 · ต่อจาก G-2/G-3 ของ a1) ═══════════════
  console.log("\n── G: เหตุผลของด่านกันขาย (m2) ──");
  await st("G-1", "พนักงาน: holdTrips · bookTripsNow · placeHold · joinWaitlist บนสินค้าผู้ให้บริการ ⇒ SLOT_CLOSED + details.reason SUPPLIER_NOT_WIRED + ข้อความบอกเรื่องผู้ให้บริการ · ตัวนับไม่ขยับ", async () => {
    const w = world(), p = await sellable(w, { sup: w.S.A }), out: [string, Rec][] = [["holdTrips", await sell(SC(w), w, p, "hold")], ["bookTripsNow", await sell(SC(w), w, p, "book")], ["placeHold", await tr("placeHold", SC(w), { departureId: p.dep, qty: 2, idempotencyKey: `ph${hex(6)}` })]];
    for (const [n, r] of out) { failR(r, "SLOT_CLOSED", n); eq(r.details, { reason: NOT_WIRED }, `${n} details`); ok(GATE_TH.test(String(r.messageTh)), `${n} ข้อความ ${fmt(r.messageTh)}`); }
    const full = await newDep(w, p.id, p.opt, 2); await pool.query(`UPDATE "TripDeparture" SET sold = 2 WHERE id = $1`, [full]); const pty = await ins(pool, "Party", { id: rid("pty"), tenantId: w.tA, kind: "PERSON", name: "ลูกค้ารอ", updatedAt: new Date() });
    eq(failR(await tr("joinWaitlist", SC(w), { departureId: full, qty: 1, partyId: pty, idempotencyKey: `jw${hex(6)}` }), "SLOT_CLOSED", "joinWaitlist").details, { reason: NOT_WIRED }, "joinWaitlist details");
    eq(await depRow(p.dep), [0, 0, 0], "ตัวนับ"); const bp = readFileSync(join(ROOT, "src/components/trips/BookingParts.tsx"), "utf8"); ok(/SUPPLIER_NOT_WIRED/.test(bp), "จอร้านไม่แปลเหตุนี้");
  });
  await st("G-2", "ตัวควบคุมบวก: ตัวเลือกปิด (สินค้าของร้าน) ⇒ พนักงานได้ SLOT_CLOSED แบบเดิม ไม่มีเหตุผู้ให้บริการ", async () => {
    const w = world(), p = await sellable(w), v = await tr("quoteTrips", SC(w), { lines: [line(w, p)] }, {}); okR(v, "quote"); await pool.query(`UPDATE "TripOption" SET active = false WHERE id = $1`, [p.opt]);
    const r = failR(await tr("placeHold", SC(w), { departureId: p.dep, qty: 1, idempotencyKey: `ph${hex(6)}` }), "SLOT_CLOSED", "placeHold"); eq(r.details ?? null, null, "details");
  });
  await st("G-3", "สาธารณะ (WEB) และเอเจนซี่ (พอร์ทัล) รูปคำตอบเดิม: NOT_FOUND ไม่มี details ไม่มีคำว่า SUPPLIER · ข้อความเท่ากับสินค้าที่ไม่มีจริง", async () => {
    const w = world(), p = await sellable(w, { sup: w.S.A, status: "ACTIVE" }); const pub = SC(w, { kind: "PUBLIC", clientKey: `ck${hex(5)}` }, "WEB");
    const r = failR(await sell(pub, w, p, "hold"), "NOT_FOUND", "PUBLIC"); eq(Object.keys(r).sort(), ["code", "messageTh", "ok", "retryable"], "รูปสาธารณะ");
    const a = await agentFx(w), h = await callF(AGS.placeAgentHold, "placeAgentHold", { agentUserId: a.userId }, { departureId: p.dep, qty: 1, idempotencyKey: `ah${hex(6)}` }), x = await callF(AGS.placeAgentHold, "placeAgentHold", { agentUserId: a.userId }, { departureId: rid("nope"), qty: 1, idempotencyKey: `ah${hex(6)}` });
    ok(h.ok === false && !/SUPPLIER/.test(JSON.stringify(h)), `เอเจนซี่ ${fmt(h)}`); eq(h, x, "เอเจนซี่เท่ากับรอบที่ไม่มีจริง"); eq(await depRow(p.dep), [0, 0, 0], "ตัวนับ");
  });

  // ═══════════════ Q โควตาเอเจนซี่ (m3) ═══════════════
  console.log("\n── Q: โควตาเอเจนซี่ (m3) ──");
  await st("Q-1", "setDepartureAllotment บนรอบของสินค้าผู้ให้บริการ ⇒ BAD_STATE เหตุ SUPPLIER_NOT_WIRED + ข้อความ · ไม่มีแถว/ตัวนับ · ของร้าน ⇒ ได้ · โควตาเดิมก่อนพลิก ⇒ ลดได้ เพิ่มไม่ได้", async () => {
    const w = world(), { acc } = await agentFx(w), s = await sellable(w, { sup: w.S.A }), o = await sellable(w);
    const r = failR(await setAllot(w, s.dep, acc, 4, null), "BAD_STATE", "ผู้ให้บริการ"); eq(r.reason, NOT_WIRED, "เหตุ"); ok(GATE_TH.test(String(r.message)), fmt(r.message)); eq([await allotN(s.dep), await depRow(s.dep)], [0, [0, 0, 0]], "ฐาน");
    okR(await setAllot(w, o.dep, acc, 4, null), "ของร้าน"); eq(await depRow(o.dep), [0, 0, 4], "ตัวนับของร้าน"); await flip(o.id, w.S.A!);
    failR(await setAllot(w, o.dep, acc, 5, 4), "BAD_STATE", "เพิ่ม"); okR(await setAllot(w, o.dep, acc, 1, 4), "ลด"); eq(await depRow(o.dep), [0, 0, 1], "ลดแล้ว");
  });
  await st("Q-2", "saveAllotmentBlock (เปิดใช้) บนสินค้าผู้ให้บริการ ⇒ BAD_STATE เหตุ SUPPLIER_NOT_WIRED ไม่มีแถว · ของร้าน ⇒ ได้ + สร้างโควตา · พลิกเป็นผู้ให้บริการแล้ว: งานสร้างจากแม่แบบไม่สร้างเพิ่ม · ปิดแม่แบบได้", async () => {
    const w = world(), { acc } = await agentFx(w), s = await sellable(w, { sup: w.S.A }), o = await sellable(w); const save = (id: string, x: Rec = {}) => ag("saveAllotmentBlock", OAc(w), { agentAccountId: acc, productId: id, qtyPerSlot: 2, active: true, ...x });
    const r = failR(await save(s.id), "BAD_STATE", "ผู้ให้บริการ"); eq([r.reason, await n1(`SELECT count(*)::int n FROM "AgentAllotmentBlock" WHERE "productId" = $1`, [s.id])], [NOT_WIRED, 0], "ฐาน");
    const near = await newDep(w, o.id, o.opt); await pool.query(`UPDATE "TripDeparture" SET "localDate" = $2, "startsAt" = $3, "endsAt" = $4, "cutoffAt" = $3 WHERE id = $1`, [near, DAY(20), new Date(`${DAY(20)}T02:00:00Z`), new Date(`${DAY(20)}T06:00:00Z`)]);
    const b = okR(await save(o.id), "ของร้าน"); ok(Number(R(b.applied).created) >= 1, `สร้างโควตา ${fmt(b)}`); const n0 = await n1(`SELECT count(*)::int n FROM "AgentAllotment" WHERE "productId" = $1`, [o.id]);
    await flip(o.id, w.S.A!); const late = await newDep(w, o.id, o.opt); const MB = R(await import("@/lib/modules/agency/allotment")).materializeBlockById as AnyFn; const m = R(await MB(w.tA, b.id, new Date(), { aheadDays: null, actor: { kind: "SYSTEM", job: "qc" } }));
    eq([m.created, m.failed, await allotN(late), await n1(`SELECT count(*)::int n FROM "AgentAllotment" WHERE "productId" = $1`, [o.id])], [0, [], 0, n0], "งานสร้าง");
    const cur = R((await q(`SELECT "updatedAt" u FROM "AgentAllotmentBlock" WHERE id = $1`, [b.id]))[0]); okR(await save(o.id, { id: b.id, active: false, expectedUpdatedAt: (cur.u as Date).toISOString() }), "ปิดแม่แบบ");
  });
  await st("Q-3", "setProductSupplier OWN→SUPPLIER ขณะมีโควตาเอเจนซี่ที่ยังไม่คืน ⇒ PRODUCT_HAS_BOOKINGS (ข้อความบอกเรื่องโควตา) ไม่เปลี่ยน · คืนโควตาแล้วผูกได้ · ปลดกลับเป็น OWN ไม่ถูกกัน", async () => {
    const w = world(), { acc } = await agentFx(w), o = await sellable(w), al = okR(await setAllot(w, o.dep, acc, 3, null), "ตั้งโควตา");
    const r = failR(await setPS(w, o.id, w.S.A!), "PRODUCT_HAS_BOOKINGS", "มีโควตา"); ok(/โควตา/.test(String(r.message)), fmt(r.message)); eq(await srcKind(o.id), "OWN", "ไม่เปลี่ยน");
    okR(await ag("releaseAllotmentNow", OAc(w), { allotmentId: al.allotmentId }), "คืน"); okR(await setPS(w, o.id, w.S.A!), "ผูกหลังคืน"); okR(await setPS(w, o.id, null), "ปลด");
    for (const [l, re] of [["th", /โควตา/], ["en", /agent seats/i]] as const) { const e = R(R(R(R(JSON.parse(readFileSync(join(ROOT, `src/messages/${l}/trips.json`), "utf8"))).suppliers).err).PRODUCT_HAS_BOOKINGS); ok(re.test(`${String(e.title)} ${String(e.next)}`), `messages ${l}`); }
  });
  await st("Q-4", "โควตาลดเหลือ 0 (ยังไม่กดคืน) ไม่ค้าง: setProductSupplier ผูกได้", async () => {
    const w = world(), { acc } = await agentFx(w), o = await sellable(w); okR(await setAllot(w, o.dep, acc, 3, null), "ตั้ง"); okR(await setAllot(w, o.dep, acc, 0, 3), "ลดเหลือ 0"); okR(await setPS(w, o.id, w.S.A!), "ผูก");
  });
  await st("Q-5", "ยิงพร้อมกัน ×4 (สลับลำดับ · ตัวขวางถือแถวสินค้า): ตั้งโควตา ∥ เปลี่ยนเป็นผู้ให้บริการ ⇒ ทั้งคู่รอแถวสินค้าจริง · สำเร็จแค่ฝ่ายเดียว · ไม่มีสินค้า SUPPLIER ที่มีโควตา", async () => {
    const w = world(), { acc } = await agentFx(w); const won: string[] = [];
    for (let i = 0; i < 4; i++) {
      const o = await sellable(w), b = await lockRow("TripProduct", o.id), a = () => setAllot(w, o.dep, acc, 2, null), c = () => setPS(w, o.id, w.S.A!); let rs: Rec[] = [];
      try { const f = i % 2 ? c() : a(); await mustWait(b, 1, "คำสั่งแรก"); const s = i % 2 ? a() : c(); await mustWait(b, 2, "คำสั่งสอง"); await unlock(b); rs = await Promise.all([f, s]); } finally { await unlock(b); }
      eq(rs.filter((r) => r.ok === true).length, 1, `รอบ ${i} ${fmt(rs)}`); const k = await srcKind(o.id), n = await allotN(o.dep); eq([k, n].join(":"), k === "SUPPLIER" ? "SUPPLIER:0" : "OWN:1", `รอบ ${i}`); won.push(k);
    }
    eq([...new Set(won)].sort(), ["OWN", "SUPPLIER"], "เห็นทั้งสองผู้ชนะ");
  });

  // ═══════════════ H ผู้ถือ Party (m6) ═══════════════
  console.log("\n── H: ผู้ถือ Party (m6) ──");
  await st("H-1", "countPartyHolders นับทะเบียนผู้ให้บริการของทริป: Party ของผู้ให้บริการ (ใช้งาน/เก็บแล้ว) ⇒ 1 · Party เปล่า ⇒ 0 · ถามด้วยร้านอื่น ⇒ 0", async () => {
    const w = world(), PT = R(await import("@/lib/modules/party")), prisma = R(await import("@/lib/core/db")).prisma; const cnt = async (t: string, p: string) => Number(await (PT.countPartyHolders as AnyFn)(t, p, {}, prisma));
    const pid = async (s: string) => String(R((await q(`SELECT "partyId" p FROM "TripSupplier" WHERE id = $1`, [s]))[0]).p); const bare = await ins(pool, "Party", { id: rid("pty"), tenantId: w.tA, kind: "COMPANY", name: "ไม่มีใครถือ", updatedAt: new Date() });
    eq([await cnt(w.tA, await pid(w.S.A!)), await cnt(w.tA, await pid(w.S.X!)), await cnt(w.tA, bare), await cnt(w.tB, await pid(w.S.A!))], [1, 1, 0, 0], "ผู้ถือ");
  });

  // ═══════════════ B ป้ายบนจอ (m5) + เล็ก ═══════════════
  console.log("\n── B: ป้ายบนจอ (m5) ──");
  const CAL = (w: World, v: string, extra = "") => `/app/u/${w.slug}/trips/departures?view=${v}${extra}`;
  await st("B-1", "[จอ] รายการสินค้า: สินค้าผู้ให้บริการมีป้าย \"ของผู้ให้บริการ · ยังขายไม่ได้\" · สินค้าของร้านไม่มี · อังกฤษไม่มีอักษรไทย · 390 ไม่ล้น", async () => {
    const w = needB();
    for (const [loc, re] of [["th", /ของผู้ให้บริการ · ยังขายไม่ได้/], ["en", /Supplier · not on sale yet/]] as const) await withPage({ loc, w: 390 }, async (p) => {
      await p.goto(`${BASE}/app/u/${w.slug}/trips/products`, { waitUntil: "networkidle" }); const b = `${tid(`trips-product-item-${w.P.V!.id}`)} ${tid("trips-product-supplier")}`; await p.waitForSelector(b); const t0 = await txt(p, b); ok(re.test(t0) && (loc === "th" || !THAI.test(t0)), t0);
      ok(await count(p, tid(`trips-product-item-${w.P.O!.id}`)), "มีสินค้าของร้านในรายการ"); eq([await count(p, `${tid(`trips-product-item-${w.P.O!.id}`)} ${tid("trips-product-supplier")}`), await overflowOf(p)], [0, 0], "ของร้าน/ล้น");
    });
  });
  await st("B-4", "[จอ] ป้ายอยู่ในกรอบของแถว/ช่อง ที่ 390/1024/1440 (รายการสินค้า + ชื่อสินค้าในตารางสัปดาห์ · ไทย+อังกฤษ)", async () => {
    const w = needB(); const bad: string[] = []; const d = String(R((await q(`SELECT "localDate"::text d FROM "TripDeparture" WHERE id = $1`, [w.dep]))[0]).d);
    const out = (p: Pg, sel: string, box: string) => p.evaluate(([a, c]: [string, string]) => { const xs = [...document.querySelectorAll(a)].filter((e) => e.getBoundingClientRect().width > 0); return [xs.length, xs.filter((e) => { const o = e.closest(c)?.getBoundingClientRect(), r = e.getBoundingClientRect(); return !o || r.right > o.right + 0.5 || r.left < o.left - 0.5; }).length]; }, [sel, box]) as Promise<[number, number]>;
    for (const loc of ["th", "en"]) for (const width of [390, 1024, 1440]) await withPage({ loc, w: width }, async (p) => {
      await p.goto(`${BASE}/app/u/${w.slug}/trips/products`, { waitUntil: "networkidle" }); await p.waitForSelector(tid("trips-product-supplier")); const a = await out(p, tid("trips-product-supplier"), "li"); if (!a[0] || a[1]) bad.push(`${loc}/${width}/รายการ ${a.join("/")}`);
      if (width >= 1024) { await p.goto(`${BASE}${CAL(w, "week", `&start=${d}`)}`, { waitUntil: "networkidle" }); const c = await out(p, `${tid("trips-cal-week")} ${tid("trips-cal-supplier")}`, "th"); if (!c[0] || c[1]) bad.push(`${loc}/${width}/สัปดาห์ ${c.join("/")}`); }
    });
    eq(bad, [], "ป้ายล้นกรอบ (จำนวนป้าย/ล้น)");
  });
  await st("B-2", "[จอ] ปฏิทินรอบ: สัปดาห์ (ตาราง 1440 · รายการ 390) · เดือน · ทริปหลายวัน — สินค้าผู้ให้บริการมีป้าย ของร้านไม่มี · ช่องรอบของผู้ให้บริการไม่ขึ้น \"เปิดขาย\"", async () => {
    const w = needB(); const d = String(R((await q(`SELECT "localDate"::text d FROM "TripDeparture" WHERE id = $1`, [w.dep]))[0]).d); const sup = tid("trips-cal-supplier"); const depD = String(R((await q(`SELECT id FROM "TripDeparture" WHERE "productId" = $1`, [w.P.D!.id]))[0]).id);
    await withPage({}, async (p) => {
      await p.goto(`${BASE}${CAL(w, "week", `&start=${d}`)}`, { waitUntil: "networkidle" }); await p.waitForSelector(tid(`trips-cal-row-${w.P.D!.id}`));
      eq([await count(p, `${tid(`trips-cal-row-${w.P.D!.id}`)} th ${sup}`), await count(p, `${tid(`trips-cal-row-${w.P.R!.id}`)} ${sup}`)], [1, 0], "ตารางสัปดาห์"); ok(/ยังขายไม่ได้/.test(await txt(p, `${tid(`trips-cal-row-${w.P.D!.id}`)} th ${sup}`)), "ข้อความ");
      const c = await txt(p, `${tid("trips-cal-week")} ${tid(`trips-cal-cell-${depD}`)}`), o = await txt(p, `${tid("trips-cal-week")} ${tid(`trips-cal-cell-${w.dep}`)}`); ok(!/เปิดขาย/.test(c.replace("ยังเปิดขายไม่ได้", "")) && /เปิดขาย/.test(o), `ช่อง ${c} | ${o}`);
      await p.goto(`${BASE}${CAL(w, "month", `&month=${d.slice(0, 7)}`)}`, { waitUntil: "networkidle" }); await p.waitForSelector(tid("trips-cal-month")); ok(await count(p, `${tid("trips-cal-month")} li ${sup}`), "เดือน");
      ok(/^\d+ 0\/20$/.test(await txt(p, `${tid("trips-cal-month")} ${tid(`trips-cal-cell-${depD}`)}`)), `ช่องเดือนไม่มีข้อความตัดขาด: ${await txt(p, `${tid("trips-cal-month")} ${tid(`trips-cal-cell-${depD}`)}`)}`); ok(/ยังขายไม่ได้/.test(String(await attr(p, `${tid("trips-cal-month")} ${tid(`trips-cal-cell-${depD}`)}`, "title"))), "คำอธิบายช่องเดือน");
      const long = rid("dep"), s0 = new Date(`${DAY(30)}T01:00:00Z`); await ins(pool, "TripDeparture", { id: long, tenantId: w.tA, unitId: w.uA, productId: w.P.U!.id, optionId: w.P.U!.opt, localDate: DAY(30), startsAt: s0, endsAt: new Date(s0.getTime() + 3 * 86_400_000), status: "OPEN", capacity: 12, sold: 0, held: 0, reserved: 0, cutoffAt: s0, version: 0, updatedAt: new Date() });
      await p.goto(`${BASE}${CAL(w, "trips")}`, { waitUntil: "networkidle" }); const tc = `${tid("trips-cal-trips")} ${tid(`trips-cal-cell-${long}`)}`; await p.waitForSelector(tc); eq(await count(p, `${tc} ${sup}`), 1, "ทริปหลายวัน"); ok(!/เปิดขาย/.test(await txt(p, tc)), "ทริปหลายวันไม่ขึ้นเปิดขาย");
    });
    await withPage({ w: 390 }, async (p) => { await p.goto(`${BASE}${CAL(w, "week", `&start=${d}`)}`, { waitUntil: "networkidle" }); const day = `${tid("trips-cal-daylist")} div:has(> ${tid(`trips-cal-cell-${depD}`)})`; await p.waitForSelector(day); eq([await count(p, `${day} ${sup}`), await count(p, `${tid("trips-cal-daylist")} div:has(> ${tid(`trips-cal-cell-${w.dep}`)}) > ${sup}`), await overflowOf(p)], [1, 0, 0], "รายการมือถือ"); });
  });
  await st("B-3", "อังกฤษนับหน่วยถูก: ผู้ให้บริการผูก 1 สินค้า ⇒ \"1 product\" · หลายสินค้า ⇒ \"N products\"", async () => {
    const w = needB();
    await withPage({ loc: "en" }, async (p) => { await p.goto(`${BASE}${LIST(w)}`, { waitUntil: "networkidle" }); const of = (id: string) => txt(p, `${tid("trips-supplier-card")}[data-supplier="${id}"] ${tid("trips-supplier-products")}`); const x = await of(w.S.X!), a = await of(w.S.A!); ok(/\b1 product$/.test(x) && /\b\d+ products$/.test(a), `${x} | ${a}`); });
  });

  // ═══════════════ ภาพ (--shots) ═══════════════
  if (SHOTS && BASE && W) {
    const w = W; mkdirSync(SHOTS, { recursive: true }); console.log(`\n── ภาพ → ${SHOTS} ──`); const d = String(R((await q(`SELECT "localDate"::text d FROM "TripDeparture" WHERE id = $1`, [w.dep]))[0]).d);
    const shot = async (name: string, url: string, loc: string, width: number, wait: string, o: { act?: (p: Pg) => Promise<void>; el?: string } = {}) => {
      const p = await page({ w: width, cookie: await sess("own", loc) }); try { await p.goto(`${BASE}${url}`, { waitUntil: "networkidle" }); await p.waitForSelector(tid(wait)); await sleep(400); if (o.act) { await o.act(p); await sleep(400); } const over = await overflowOf(p); await (o.el ? p.locator(tid(o.el)).first() : p).screenshot({ path: join(SHOTS, `${name}-${loc}-${width}.png`), ...(o.el ? {} : { fullPage: true }) }); console.log(`  📷 ${name}-${loc}-${width}${over ? ` ⚠️ ล้น ${over}` : ""}`); } catch (e) { console.log(`  ⚠️ ${name}-${loc}-${width}: ${errMsg(e)}`); } finally { await p.context().close(); }
    };
    for (const loc of ["th", "en"]) for (const width of [390, 1440]) {
      await shot("m5-products", `/app/u/${w.slug}/trips/products`, loc, width, "trips-product-supplier"); await shot("m5-week", CAL(w, "week", `&start=${d}`), loc, width, "trips-cal"); await shot("m5-month", CAL(w, "month", `&month=${d.slice(0, 7)}`), loc, width, "trips-cal-month"); await shot("m5-trips", CAL(w, "trips"), loc, width, "trips-cal");
      const id = await newProd(w, { currency: "USD", sup: w.S.B, th: "ทริปเปลี่ยนสกุล (ภาพ)" });
      await shot("m1-currency", PP(w, id), loc, width, "trips-scost", { el: "trips-supplier-panel", act: async (p) => { okR(await setCur(w, id, "THB"), "เปลี่ยน"); await p.click(tid("trips-scost-add")); await p.fill(tid("trips-scost-value-0"), "800"); await p.click(tid("trips-scost-save")); await p.waitForSelector(tid("trips-scost-conflict")); } });
      await shot("m4-year", PP(w, w.P.C!.id), loc, width, "trips-scost", { el: "trips-supplier-panel", act: async (p) => { await p.click(tid("trips-scost-add")); await p.fill(tid("trips-scost-value-0"), "100"); await p.fill(tid("trips-scost-from-0"), "2570-01-01"); await p.click(tid("trips-scost-save")); await p.waitForSelector(tid("trips-scost-row-error-0")); } });
      const lk = await newProd(w, { currency: "USD", sup: w.S.B, th: "ทริปล็อกสกุล (ภาพ)" }); okR(await setCosts(w, lk, [{ mode: "NET", valueMinor: 80_000 }]), "ทุน");
      void lk;
    }
  }
  await dropAgent();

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
