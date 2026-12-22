// QC — TRIPS S1.2 รอบ a1 (เต็ม · migration + เครื่องสถานะ + เงินต้นทุน) = คำขอจองไปผู้ให้บริการ: ชั้น supplier/** + ก้อนทุนใน snapshot (ยังไม่มีผู้เรียก)
// oracle ของผู้ตรวจใบ/ผู้เขียนข้อสอบรอบ 0 (เขียนก่อนมีโค้ด) — ผู้สร้างห้ามแก้ไฟล์นี้ (แย้ง = wo-notes ⇒ ผู้คุมตัดสิน ORACLE-EDIT)
// สัญญา: ledger/trips-briefs/S1.2-current.md §2 (ลายเซ็น/รหัส) · เหตุผล: ledger/trips-briefs/S1.2-review.md
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-s1.2a1.mts
//
// กลุ่ม: PC ตัวควบคุมบวก (เขียวตั้งแต่รอบ 0) · M migration · T ตารางเปลี่ยนสถานะ (บริสุทธิ์) · K token · I สร้าง · A ตอบ/CAS · V เส้น 2g อย่างเดียว ·
//        R รอบใหม่ · Z ปิดพร้อมการจอง · X แข่งกัน (สองการเชื่อมต่อ + ตัวขวาง + pg_blocking_pids) · C ทุน/snapshot · S ค่าตั้ง · F โครงสร้าง
// NOTBUILT: MIG (คอลัมน์ version ในฐาน) · REQ (facade มี casRequestInTx) · CORE (มี canTransitionRequest) · COST (มี supplierBookingCostsOf) · READ (มี supplierCostRowsForSale) · ATT (snapshot.ts มี attachSupplierCosts)
//   ข้อที่ต้องใช้ธงเท็จ ⇒ 🚧 เสมอ (ไม่ใช่ FAIL) · ชุดนี้ไม่รัน migration เอง · ข้อมูลทดสอบใช้ tenantId สุ่ม `s12a1_*` (ตารางไม่มี FK) ลบใน finally + กวาดค้าง
//
// ═══ ตัวกลายพันธุ์ที่ต้องจับ (ผู้คุมพิสูจน์กัดหลังสร้าง) ═══
//  MU-1 เส้นผู้ถือลิงก์ไม่ตรวจ respondBy ⇒ A-4 · MU-2 CAS ไม่ตรวจ version ⇒ A-5 X-5 · MU-3 VIEWED/ผลอีเมลขยับ version ⇒ V-1 V-3 X-4
//  MU-4 ผลอีเมลถอยสถานะ/ข้ามรอบ ⇒ V-3 V-4 V-5 · MU-5 ไม่กรอง unitId/tenantId ⇒ A-7 Z-4 C-8 · MU-6 ปิดคำขอ CONFIRMED ไม่ตั้ง cancelNotice / ปิด DECLINED ⇒ Z-1 Z-2
//  MU-7 closeRequestsInTx ไม่เรียง id ก่อนล็อก ⇒ X-6 X-6b · MU-8 null ⇒ 0 ⇒ C-3 C-4 · MU-9 ฐาน % = unitMinor ⇒ C-2 · MU-10 ปัดต่อบรรทัด ⇒ C-1
//  MU-11 ชนคีย์แล้วคืนแถวเดิมเงียบ ⇒ I-2 X-7 · MU-12 token ไม่รวม tenant/seq หรือเก็บ token ดิบ ⇒ K-1 K-2 I-1 · MU-13 snapshot ส่งฟิลด์เกิน ⇒ I-3
//  MU-14 STAFF ไม่บังคับหลักฐาน ⇒ A-6 · MU-15 รอบใหม่ไม่ล้าง viewedAt/sendError · เกิน 5 รอบ ⇒ R-1 R-3 · MU-16 ข้ามรอบเปิดได้จาก DRAFT ⇒ T-1 R-2
//
// ═══ ORACLE-EDIT r1 (มติผู้คุม 23 ธ.ค. 2569 · /root/trips-runs/reviews-S1.2a1-code.md "รอบแก้ r1") ═══
//  + กลุ่ม N 14 ข้อ (m1 m2 m3 m4 + ตัวกลายพันธุ์ที่รอด) · F-2 +3 ชื่อ
//  ปรับฟิกซ์เจอร์ให้ตรง CHECK ของ migration guards (m3): raw() เติม respondedAt/declineReason ตามสถานะ · M-3 ใส่สถานะคู่ของ cancelNotice/declineReason · ผู้เรียก recordRequestSendResult ส่ง tokenSeq (m1)
//  X-6 หลวม (ตัวกลายพันธุ์ไม่เรียง id อาจรอดตามจังหวะ) — X-6b คือตัวพิสูจน์ลำดับล็อก
import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-s1.2a1";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI`); process.exit(4); }
process.env.SESSION_SECRET = randomBytes(32).toString("hex"); // กุญแจสุ่มของรอบนี้ (ไม่อ่าน/ไม่เขียน .env)
pg.defaults.parseInputDatesAsUTC = true;
pg.types.setTypeParser(1114, (s: string) => new Date(`${s.replace(" ", "T")}Z`));

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
type Res = "PASS" | "FAIL" | "NOTBUILT";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 500); } catch { return String(v); } };
const ok = (c: unknown, why: string): void => { if (!c) throw new AssertFail(why); };
const eq = (a: unknown, e: unknown, what: string): void => { if (!isDeepStrictEqual(a, e)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(e)}`); };
const asRec = (v: unknown): Rec => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const hex = (n = 6) => randomBytes(n).toString("hex");
const TP = "s12a1_";
const tid = () => `${TP}${Date.now().toString(36)}${hex(4)}`;
const rid = (p: string) => `${p}_${hex(8)}`;
const NOW = new Date("2026-12-22T02:40:00.000Z");
const plus = (min: number) => new Date(NOW.getTime() + min * 60_000);
const UNHANDLED: string[] = [];
process.on("unhandledRejection", (e) => { UNHANDLED.push(errMsg(e)); });
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>, ...need: (() => string | null)[]) => {
  let res: Res = "PASS", why = "";
  const lack = need.map((f) => f()).filter(Boolean);
  if (lack.length) { res = "NOTBUILT"; why = lack.join(" · "); }
  else try { await fn(); } catch (e) { res = e instanceof NotBuilt ? "NOTBUILT" : "FAIL"; why = e instanceof AssertFail || e instanceof NotBuilt ? e.message : `throw: ${errMsg(e)}`; }
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "🚧"} [${id}] ${name}${why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : ""}${why}` : ""}`);
};
const section = (t: string) => console.log(`\n── ${t} ──`);

// ═══ ฐาน ═══
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
const q = async <X extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await pool.query<X>(sql, p)).rows;
const tenants: string[] = [];
const newRef = () => { const r = { tenantId: tid(), unitId: rid("u") }; tenants.push(r.tenantId); return r; };
type Ref = ReturnType<typeof newRef>;
const cleanup = async () => {
  for (const t of ["TripSupplierRequest", "TripSupplierCost", "TripSupplier", "TripProduct"]) await pool.query(`DELETE FROM "${t}" WHERE "tenantId" LIKE '${TP}%'`);
};
const colsOf = async (t: string) => q<{ c: string; t: string; n: string; d: string | null }>(`SELECT column_name c, data_type t, is_nullable n, column_default d FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [t]);
const rowOf = async (id: string) => (await q(`SELECT * FROM "TripSupplierRequest" WHERE id = $1`, [id]))[0] ?? {};
/** แถวดิบ (ไม่พึ่งบริการ) — ใช้ตั้งสถานะต้นทางของทุกคู่ */
const raw = async (ref: Ref, o: Rec = {}): Promise<string> => {
  const id = rid("tsr"), b = String(o.bookingId ?? rid("tb"));
  const by: Rec = o.status === "DECLINED" ? { respondedAt: NOW, declineReason: "FULL" } : o.status === "CONFIRMED" ? { respondedAt: NOW } : {}; // ORACLE-EDIT r1 (m3): แถวที่ฐานรับได้
  const x: Rec = { id, tenantId: ref.tenantId, unitId: ref.unitId, bookingId: b, supplierId: "sup", channel: "LINK", status: "DRAFT", responseTokenHash: hex(32), respondBy: plus(60), requestSnapshot: "{}", idempotencyKey: `sr:${b}`, createdAt: NOW, updatedAt: NOW, ...by, ...o };
  const k = Object.keys(x);
  await pool.query(`INSERT INTO "TripSupplierRequest" (${k.map((c) => `"${c}"`).join(",")}) VALUES (${k.map((_, i) => `$${i + 1}`).join(",")})`, Object.values(x));
  return String(x.id);
};

// ═══ โมดูล ═══
const load = async (spec: string): Promise<Rec> => { try { return (await import(spec)) as Rec; } catch (e) { console.log(`  (import ${spec}: ${errMsg(e)})`); return {}; } };
const SUP = await load("@/lib/modules/supplier");
const TRI = await load("@/lib/modules/trips/snapshot");
const DB = await load("@/lib/core/db");
const SET = await load("@/lib/core/settings");
const reqCols = new Set((await colsOf("TripSupplierRequest")).map((c) => c.c));
const has = (m: Rec, n: string) => typeof m[n] === "function";
const MIG = () => (reqCols.has("version") && reqCols.has("payHours") ? null : "migration trips_s12_supplier_request ยังไม่ลงฐานนี้");
const CORE = () => (has(SUP, "canTransitionRequest") ? null : "supplier/requests-core");
const REQ = () => (has(SUP, "casRequestInTx") ? null : "supplier/requests");
const COST = () => (has(SUP, "supplierBookingCostsOf") ? null : "supplierBookingCostsOf");
const READ = () => (has(SUP, "supplierCostRowsForSale") ? null : "supplierCostRowsForSale");
const ATT = () => (has(TRI, "attachSupplierCosts") ? null : "snapshot.attachSupplierCosts");
const fn = (m: Rec, n: string): AnyFn => { if (!has(m, n)) throw new NotBuilt(n); return m[n] as AnyFn; };
type Client = { $transaction: <T>(f: (tx: unknown) => Promise<T>) => Promise<T> };
const dbOf = (r: Ref) => (DB.tenantDb as AnyFn)({ tenantId: r.tenantId, unitId: r.unitId }) as Client;
const inTx = <T,>(r: Ref, f: (tx: unknown) => Promise<T>) => dbOf(r).$transaction(f);
/** ผลของบริการที่ปฏิเสธด้วย throw ⇒ รหัส · สำเร็จ ⇒ "OK" */
const codeOf = async (p: Promise<unknown>): Promise<string> => { try { await p; return "OK"; } catch (e) { const c = asRec(e).code; if (e instanceof Error && e.name === "SupplierRequestError" && typeof c === "string") return c; return `THROW:${errMsg(e)}`; } };
const RESP = { name: "คุณเอ (จองทริป)" };
const STAFF_RESP = { name: "คุณเอ", note: "โทรคุยกับคุณเอ 09:15", userId: "usr_1" };
const respOf = (actor: string, to: string): Rec | undefined => (to === "CONFIRMED" || to === "DECLINED" ? { ...(actor === "STAFF" ? STAFF_RESP : RESP), ...(to === "DECLINED" ? { reason: "FULL" } : {}) } : undefined);
const cas = (tx: unknown, r: Ref, id: string, to: string, o: Rec = {}) => {
  const actor = String(o.actor ?? "SUPPLIER_LINK");
  return fn(SUP, "casRequestInTx")(tx, r, { requestId: id, actor, to, expectedVersion: 0, now: NOW, response: respOf(actor, to), ...o }) as Promise<Rec>;
};
const SNAP = { v: 1, bookingCode: "TR-2612-0318", title: { th: "สิมิลันเดย์ทริป", en: "Similan Day Trip" }, option: null, localDate: "2026-12-26", startsAt: "2026-12-26T01:00:00.000Z", endsAt: "2026-12-26T10:00:00.000Z", tz: "Asia/Bangkok",
  pax: [{ code: "ADULT", labelTh: "ผู้ใหญ่", labelEn: "Adult", qty: 2 }, { code: "CHILD", labelTh: "เด็ก", labelEn: "Child", qty: 1 }], seats: 3, extras: [], pickupZone: { th: "เขาหลัก", en: "Khao Lak" } };
const insertIn = (b: string, o: Rec = {}) => ({ bookingId: b, supplierId: "sup_1", channel: "EMAIL", respondBy: plus(1440), payHours: 24, requestSnapshot: SNAP, now: NOW, ...o });
const STATUSES = ["DRAFT", "SENT", "VIEWED", "CONFIRMED", "DECLINED", "EXPIRED", "CANCELLED"];
const ACTORS = ["SUPPLIER_LINK", "STAFF", "SYSTEM"];
/** ใบ §2 (ร่าง 2): เส้นที่ทำได้ = 20 คู่ */
const LEGAL: Record<string, string[]> = {
  "DRAFT>SENT": ["STAFF", "SYSTEM"], "DRAFT>VIEWED": ["SUPPLIER_LINK"], "SENT>VIEWED": ["SUPPLIER_LINK"],
  ...Object.fromEntries(["DRAFT", "SENT", "VIEWED"].flatMap((f) => [[`${f}>CONFIRMED`, ["SUPPLIER_LINK", "STAFF"]], [`${f}>DECLINED`, ["SUPPLIER_LINK", "STAFF"]], [`${f}>EXPIRED`, ["SYSTEM"]], [`${f}>CANCELLED`, ["SYSTEM"]]])),
  "EXPIRED>CONFIRMED": ["STAFF"], "EXPIRED>DECLINED": ["STAFF"], "EXPIRED>DRAFT": ["STAFF"], "EXPIRED>CANCELLED": ["SYSTEM"], "CONFIRMED>CANCELLED": ["SYSTEM"],
};

// ═══ ตัวขวาง (การเชื่อมต่อแยก) ═══
const direct = async () => { const c = new pg.Client({ connectionString: process.env.DIRECT_URL }); await c.connect(); (c as unknown as { backendPid: number }).backendPid = Number((await c.query("SELECT pg_backend_pid() AS p")).rows[0].p); return c; }; // Neon proxy: processID ของ driver ไม่ใช่ pid จริง
/** ผู้รอที่ต้นเหตุสืบไปถึงตัวขวาง (นับผู้รอต่อคิวกันด้วย — คนที่สองรอล็อก tuple ของคนแรก ไม่ใช่ของตัวขวางตรง ๆ) */
const blockedBy = async (c: pg.Client): Promise<number> => {
  const rows = await q<{ pid: number; by: number[] }>(`SELECT pid, pg_blocking_pids(pid) AS by FROM pg_stat_activity WHERE wait_event_type = 'Lock'`);
  const hit = new Set<number>([Number((c as unknown as { backendPid: number }).backendPid)]); for (let n = -1; n !== hit.size; ) { n = hit.size; for (const r of rows) if (r.by.some((x) => hit.has(x))) hit.add(r.pid); } return hit.size - 1;
};
const mustWait = async (c: pg.Client, n: number) => { for (let i = 0; i < 100; i++) { if ((await blockedBy(c)) >= n) return; await sleep(50); } throw new AssertFail(`ไม่มีผู้รอล็อก ${n} ราย (ไม่ได้ล็อกแถวนี้จริง?)`); };
const race = async <T,>(sql: [string, unknown[]][], waiters: number, go: () => Promise<T>[], end: "COMMIT" | "ROLLBACK" = "COMMIT"): Promise<PromiseSettledResult<T>[]> => {
  const c = await direct();
  try { await c.query("BEGIN"); for (const [s, p] of sql) await c.query(s, p); const ps = go(); const all = Promise.allSettled(ps); try { await mustWait(c, waiters); } finally { await c.query(end); } return await all; } finally { await c.end(); }
};
const codeR = (r: PromiseSettledResult<unknown>): string => (r.status === "fulfilled" ? "OK" : String(asRec(r.reason).code ?? errMsg(r.reason)));

let exitCode = 1;
try {
  await cleanup();
  // ═══════════════ PC ═══════════════
  section("PC ตัวควบคุมบวก");
  await st("PC-1", "ตาราง TripSupplierRequest มีจริง · CHECK สถานะ 7 ค่า · ค่าเริ่ม DRAFT/0 · unique แฮช + (tenantId, idempotencyKey)", async () => {
    const r = newRef(); const id = await raw(r); const x = await rowOf(id); eq([x.status, x.attempts], ["DRAFT", 0], "ค่าเริ่ม");
    ok(await raw(r, { status: "NOPE" }).then(() => false, (e) => asRec(e).code === "23514"), "สถานะนอกชุดต้องชน CHECK");
    ok(await raw(r, { idempotencyKey: String(x.idempotencyKey) }).then(() => false, (e) => asRec(e).code === "23505"), "คีย์ sr:<booking> ซ้ำต้องชน unique");
  });
  await st("PC-2", "ตัวคิดทุนเดิม: 101 สต. ร้านได้ 50% ⇒ ต่อหน่วย 51 (ปัดครึ่งขึ้น) · ไม่มีแถว ⇒ null", () => {
    const f = fn(SUP, "resolveSupplierCost"); const Q = { optionId: null, paxTypeId: "p", travelDate: "2026-12-26", retailUnitMinor: 101, currency: "THB" };
    eq(asRec(f([{ id: "r", optionId: null, paxTypeId: null, mode: "PCT_OF_RETAIL", valueMinor: null, pctToShopBp: 5000, currency: "THB", travelFrom: null, travelTo: null }], Q)).costUnitMinor, 51, "51"); eq(f([], Q), null, "null");
  });
  await st("PC-3", "ตัวขวาง: UPDATE แถวเดียวกันรอจริง แล้วผ่านเมื่อปล่อย", async () => {
    const r = newRef(); const id = await raw(r);
    const o = await race([[`SELECT id FROM "TripSupplierRequest" WHERE id = $1 FOR UPDATE`, [id]]], 1, () => [pool.query(`UPDATE "TripSupplierRequest" SET attempts = 7 WHERE id = $1`, [id])]);
    eq([o[0].status, (await rowOf(id)).attempts], ["fulfilled", 7], "ผล");
  });
  await st("PC-4", "ด่านกันขายยังปิด: assertProductSellableInTx({forSale}) บนสินค้าผู้ให้บริการ ⇒ SUPPLIER_NOT_WIRED (a1 ห้ามถอด)", async () => {
    const r = newRef(); const P = await load("@/lib/modules/trips/products"); const p = await mkProduct(r, await mkSupplier(r));
    const e = await inTx(r, (tx) => fn(P, "assertProductSellableInTx")(tx, { ...r, productId: p }, { forSale: true }) as Promise<unknown>).then(() => "OK", (x) => String(asRec(x).code)); eq(e, "SUPPLIER_NOT_WIRED", "รหัส");
  });

  // ═══════════════ M ═══════════════
  section("M migration (เพิ่มอย่างเดียว)");
  const NEW: [string, string, string][] = [["version", "integer", "NO"], ["round", "integer", "NO"], ["tokenSeq", "integer", "NO"], ["payHours", "integer", "YES"], ...["lastSentAt", "viewedAt", "expiredAt", "cancelledAt"].map((c): [string, string, string] => [c, "timestamp without time zone", "YES"]),
    ...["sendError", "respondedVia", "respondedById", "respondedName", "responseNote", "cancelNotice"].map((c): [string, string, string] => [c, "text", "YES"])];
  await st("M-1", "14 คอลัมน์ใหม่ ชนิด/null ตรงใบ · คอลัมน์เดิม 18 ครบ", async () => {
    const c = await colsOf("TripSupplierRequest"); for (const [n, t, nul] of NEW) { const x = c.find((y) => y.c === n); eq([x?.t, x?.n], [t, nul], n); } eq(c.length, 32, "จำนวนคอลัมน์");
  }, MIG);
  await st("M-2", "แถวแบบเดิม (ไม่ส่งคอลัมน์ใหม่) ยังเขียนได้ ⇒ version 0 · round 1 · tokenSeq 1 · ที่เหลือ null", async () => {
    const x = await rowOf(await raw(newRef())); eq([x.version, x.round, x.tokenSeq, x.payHours, x.respondedVia, x.cancelNotice, x.sendError], [0, 1, 1, null, null, null, null], "ค่า");
  }, MIG);
  await st("M-3", "CHECK: round 1–5 · tokenSeq ≥ 1 · version ≥ 0 · payHours 1–168 · respondedVia · cancelNotice · declineReason (ขอบใน = ผ่าน · ขอบนอก = 23514)", async () => {
    const r = newRef(); const good: Rec[] = [{ round: 1 }, { round: 5 }, { tokenSeq: 9 }, { payHours: 1 }, { payHours: 168 }, { respondedVia: "LINK" }, { respondedVia: "STAFF" }, ...["PENDING", "SENT", "FAILED", "MANUAL", "NONE"].map((cancelNotice) => ({ status: "CANCELLED", cancelNotice })), ...["FULL", "NOT_RUNNING", "PRICE_CHANGED", "OTHER"].map((declineReason) => ({ status: "DECLINED", declineReason }))];
    for (const g of good) await raw(r, g);
    for (const b of [{ round: 0 }, { round: 6 }, { tokenSeq: 0 }, { version: -1 }, { payHours: 0 }, { payHours: 169 }, { respondedVia: "PHONE" }, { status: "CANCELLED", cancelNotice: "X" }, { status: "DECLINED", declineReason: "เต็ม" }] as Rec[]) eq(await raw(r, b).then(() => "OK", (e) => asRec(e).code), "23514", fmt(b));
  }, MIG);
  await st("M-4", "ดัชนี (tenantId, unitId, status, respondBy) · ดัชนีเดิม 4 ตัวและ NND ของต้นทุนอยู่ครบ", async () => {
    const d = (await q<{ d: string }>(`SELECT indexdef d FROM pg_indexes WHERE schemaname = current_schema() AND tablename IN ('TripSupplierRequest','TripSupplierCost')`)).map((x) => x.d).join("\n");
    ok(/\("tenantId", "unitId", status, "respondBy"\)/.test(d), "ดัชนีใหม่"); ok(/\(status, "respondBy"\)/.test(d) && /\("bookingId"\)/.test(d) && /UNIQUE.*\("responseTokenHash"\)/.test(d) && /UNIQUE.*\("tenantId", "idempotencyKey"\)/.test(d), "ดัชนีเดิม"); ok(/TripSupplierCost_dims_key.*NULLS NOT DISTINCT/.test(d), "NND");
  }, MIG);
  await st("M-5", "ไฟล์ migration: เพิ่มอย่างเดียว (ไม่มี DROP/UPDATE/DELETE/ALTER COLUMN) · แตะ TripSupplierRequest ตารางเดียว · มี lock_timeout · schema.prisma ครบ 14 ฟิลด์", () => {
    const dir = readdirSync(join(ROOT, "prisma/migrations")).find((d) => /_trips_s12_supplier_request$/.test(d)); if (!dir) throw new NotBuilt("migration trips_s12_supplier_request");
    const s = readFileSync(join(ROOT, "prisma/migrations", dir, "migration.sql"), "utf8").replace(/--.*$/gm, "");
    ok(!/\b(DROP|UPDATE|DELETE|TRUNCATE|ALTER COLUMN|RENAME)\b/i.test(s), "มีคำสั่งที่ไม่ใช่การเพิ่ม"); ok(/lock_timeout/.test(s), "ไม่มี lock_timeout");
    eq([...new Set([...s.matchAll(/ALTER TABLE "(\w+)"|\bON "(\w+)"/g)].map((m) => m[1] ?? m[2]))], ["TripSupplierRequest"], "ตาราง");
    const m = /model TripSupplierRequest \{[\s\S]*?\n\}/.exec(readFileSync(join(ROOT, "prisma/schema/supplier.prisma"), "utf8"))?.[0] ?? ""; for (const [n] of NEW) ok(new RegExp(`^\\s+${n}\\s`, "m").test(m), `schema ไม่มี ${n}`);
  });

  // ═══════════════ T ═══════════════
  section("T ตารางเปลี่ยนสถานะ (บริสุทธิ์)");
  await st("T-1", "49 คู่ × 3 ผู้กระทำ: ทำได้เฉพาะ 20 คู่ของใบ §2 และผู้กระทำที่ระบุ", () => {
    const f = fn(SUP, "canTransitionRequest"); const bad: string[] = []; for (const a of STATUSES) for (const b of STATUSES) for (const who of ACTORS) { const want = (LEGAL[`${a}>${b}`] ?? []).includes(who); if (f(a, b, who) !== want) bad.push(`${a}>${b}/${who}=${!want}`); }
    eq(bad, [], "คู่ที่ผิด"); eq(Object.keys(LEGAL).length, 20, "จำนวนคู่");
  }, CORE);
  await st("T-2", "สถานะ/ผู้กระทำไม่รู้จัก ⇒ false (ไม่ throw) · PUBLIC/AGENT ไม่ใช่ผู้กระทำของคำขอ", () => { const f = fn(SUP, "canTransitionRequest"); for (const x of [["", "SENT", "STAFF"], ["DRAFT", "X", "STAFF"], ["DRAFT", "CONFIRMED", "PUBLIC"], ["DRAFT", "CONFIRMED", "AGENT"], [null, null, null], ["__proto__", "SENT", "STAFF"]]) eq(f(...x), false, fmt(x)); }, CORE);

  // ═══════════════ K ═══════════════
  section("K token");
  const tok = (...a: unknown[]) => fn(SUP, "requestTokenOf")(...a);
  await st("K-1", "HMAC base64url 43 ตัว · คงที่ต่อ (ร้าน, คำขอ, รุ่น) · ต่างร้าน/คำขอ/รุ่น ⇒ ต่างค่า", () => {
    const a = tok("t1", "r1", 1); ok(typeof a === "string" && /^[A-Za-z0-9_-]{43}$/.test(a as string), `รูป ${fmt(a)}`); eq(tok("t1", "r1", 1), a, "คงที่");
    eq(new Set([a, tok("t2", "r1", 1), tok("t1", "r2", 1), tok("t1", "r1", 2), tok("t1", "r11", 1)]).size, 5, "ไม่ซ้ำ");
  }, REQ);
  await st("K-2", "ไม่มีกุญแจ/สั้นกว่า 32 ⇒ null (ไม่ throw ไม่ตกไปกุญแจว่าง) · กุญแจเปลี่ยน ⇒ ค่าเปลี่ยน", () => {
    const k = process.env.SESSION_SECRET as string; const a = tok("t", "r", 1); try { delete process.env.SESSION_SECRET; eq(tok("t", "r", 1), null, "ไม่มี"); process.env.SESSION_SECRET = "x".repeat(31); eq(tok("t", "r", 1), null, "สั้น"); process.env.SESSION_SECRET = "y".repeat(32); ok(tok("t", "r", 1) !== a, "กุญแจอื่น"); } finally { process.env.SESSION_SECRET = k; }
  }, REQ);

  // ═══════════════ I ═══════════════
  section("I สร้างคำขอ");
  const ins = (r: Ref, b: string, o: Rec = {}) => inTx(r, (tx) => fn(SUP, "insertRequestInTx")(tx, r, insertIn(b, o)) as Promise<Rec>);
  await st("I-1", "แถว: DRAFT v0 รอบ 1 · คีย์ sr:<booking> · respondBy/payHours ตามที่ส่ง · ฐานเก็บ sha256(token) ไม่มี token ดิบทุกคอลัมน์", async () => {
    const r = newRef(), b = rid("tb"); const o = await ins(r, b); const x = await rowOf(String(o.requestId)); const t = String(tok(r.tenantId, o.requestId, 1));
    eq([x.status, x.version, x.round, x.tokenSeq, x.bookingId, x.idempotencyKey, x.payHours, x.channel, x.tenantId, x.unitId], ["DRAFT", 0, 1, 1, b, `sr:${b}`, 24, "EMAIL", r.tenantId, r.unitId], "แถว");
    eq((x.respondBy as Date).toISOString(), plus(1440).toISOString(), "respondBy"); eq(x.responseTokenHash, createHash("sha256").update(t).digest("hex"), "แฮช"); ok(!JSON.stringify(x).includes(t), "token ดิบอยู่ในแถว"); ok(!JSON.stringify(o).includes(t), "token ดิบอยู่ในผล");
  }, MIG, REQ);
  await st("I-2", "การจองเดียวกันซ้ำ ⇒ DUPLICATE (throw) · แถวเดียว · ผู้เรียกที่จับแล้วใช้ tx ต่อได้ (ไม่ปล่อย 23505)", async () => {
    const r = newRef(), b = rid("tb"); await ins(r, b); const c = await inTx(r, async (tx) => { const k = await codeOf(fn(SUP, "insertRequestInTx")(tx, r, insertIn(b)) as Promise<unknown>); await (tx as { $queryRaw: AnyFn }).$queryRaw(Object.assign(["SELECT 1 AS x"], { raw: ["SELECT 1 AS x"] })); return k; });
    eq(c, "DUPLICATE", "รหัส"); eq((await q(`SELECT id FROM "TripSupplierRequest" WHERE "bookingId" = $1`, [b])).length, 1, "จำนวนแถว");
  }, MIG, REQ);
  await st("I-3", "requestSnapshot = รายการขาว: ฟิลด์เกิน (ชื่อ/เบอร์/อีเมล/ราคา/ทุน/ช่องทาง รวมที่ซ้อนใน pax extras title) ถูกทิ้ง", async () => {
    const leak = { booker: { name: "LEAK-NAME" }, phone: "LEAK-0812345678", email: "LEAK@x.co", totals: { payableSatang: 991001 }, supplier: { costs: ["LEAK-COST"] }, channel: "LEAK-WEB" };
    const s = { ...SNAP, ...leak, title: { ...SNAP.title, note: "LEAK-T" }, pax: SNAP.pax.map((p) => ({ ...p, unitMinor: 991001, name: "LEAK-P" })), extras: [{ labelTh: "ชุดดำน้ำ", labelEn: "Suit", qty: 1, amountSatang: 991001 }] };
    const r = newRef(); const x = await rowOf(String((await ins(r, rid("tb"), { requestSnapshot: s })).requestId)); const j = JSON.stringify(x.requestSnapshot); ok(!/LEAK|991001/.test(j), j);
    eq(x.requestSnapshot, { ...SNAP, extras: [{ labelTh: "ชุดดำน้ำ", labelEn: "Suit", qty: 1 }] }, "ก้อน");
  }, MIG, REQ);
  await st("I-4", "อินพุตผิด (respondBy ≤ now · snapshot ไม่ครบ/ไม่มีคน) ⇒ INVALID ไม่เขียน · ไม่มีกุญแจ ⇒ SERVER_KEY_MISSING", async () => {
    const r = newRef(); eq(await codeOf(ins(r, rid("tb"), { respondBy: NOW })), "INVALID", "respondBy"); eq(await codeOf(ins(r, rid("tb"), { requestSnapshot: { ...SNAP, pax: [] } })), "INVALID", "pax"); eq(await codeOf(ins(r, rid("tb"), { requestSnapshot: null })), "INVALID", "null");
    const k = process.env.SESSION_SECRET as string; try { delete process.env.SESSION_SECRET; eq(await codeOf(ins(r, rid("tb"))), "SERVER_KEY_MISSING", "กุญแจ"); } finally { process.env.SESSION_SECRET = k; } eq((await q(`SELECT id FROM "TripSupplierRequest" WHERE "tenantId" = $1`, [r.tenantId])).length, 0, "แถว");
  }, MIG, REQ);

  // ═══════════════ A ═══════════════
  section("A ตอบ/CAS (casRequestInTx)");
  await st("A-1", "ทุกคู่ × ผู้กระทำ × ปลายทาง CONFIRMED/DECLINED/EXPIRED/CANCELLED บนฐานจริง: สำเร็จเฉพาะเส้นของใบ · สำเร็จ ⇒ version+1 · ไม่สำเร็จ ⇒ แถวเดิมทุกบิต", async () => {
    const r = newRef(); const bad: string[] = [];
    for (const from of STATUSES) for (const to of ["CONFIRMED", "DECLINED", "EXPIRED", "CANCELLED"]) for (const actor of ACTORS) {
      const id = await raw(r, { status: from, respondBy: to === "EXPIRED" ? plus(-1) : plus(60) }); const a = await rowOf(id); const c = await codeOf(inTx(r, (tx) => cas(tx, r, id, to, { actor }))); const z = await rowOf(id); const want = (LEGAL[`${from}>${to}`] ?? []).includes(actor);
      if (want ? c !== "OK" || z.status !== to || z.version !== 1 : c === "OK" || c.startsWith("THROW") || !isDeepStrictEqual(a, z)) bad.push(`${from}>${to}/${actor}:${c}`);
    }
    eq(bad.slice(0, 8), [], "คู่ที่ผิด");
  }, MIG, REQ);
  await st("A-2", "ยืนยันโดยลิงก์: respondedAt=now · via LINK · ชื่อตัดช่องว่าง/อักขระควบคุม · อ้างอิง · ไม่มี respondedById · cancelNotice ว่าง · ผลมี from/version/bookingId", async () => {
    const r = newRef(), id = await raw(r, { status: "VIEWED" }); const o = await inTx(r, (tx) => cas(tx, r, id, "CONFIRMED", { response: { name: "  คุณเอ\u0000\nจองทริป‮ ", reference: " KT-99 " } })); const x = await rowOf(id);
    eq([x.status, (x.respondedAt as Date).toISOString(), x.respondedVia, x.respondedById, x.confirmationRef, x.declineReason, x.cancelNotice], ["CONFIRMED", NOW.toISOString(), "LINK", null, "KT-99", null, null], "แถว"); ok(!/[\u0000-\u001f‮]/.test(String(x.respondedName)) && String(x.respondedName).startsWith("คุณเอ"), fmt(x.respondedName));
    eq([o.requestId, o.bookingId, o.from, o.status, o.version, o.round], [id, x.bookingId, "VIEWED", "CONFIRMED", 1, 1], "ผล");
  }, MIG, REQ);
  await st("A-3", "ตอบแล้วกดซ้ำ (คำตอบเดิม · คำตอบตรงข้าม) ⇒ ALREADY_ANSWERED + details.current = สถานะจริง · แถวเดิม · ถูกยกเลิก ⇒ REQUEST_CLOSED", async () => {
    const r = newRef(), id = await raw(r); await inTx(r, (tx) => cas(tx, r, id, "CONFIRMED")); const a = await rowOf(id);
    for (const to of ["CONFIRMED", "DECLINED"]) for (const v of [0, 1]) { const e = await inTx(r, (tx) => cas(tx, r, id, to, { expectedVersion: v })).then(() => ({}), (x) => x); eq([asRec(e).code, asRec(asRec(e).details).current], ["ALREADY_ANSWERED", "CONFIRMED"], `${to}/v${v}`); } eq(await rowOf(id), a, "แถว");
    eq(await codeOf(inTx(r, async (tx) => cas(tx, r, await raw(r, { status: "CANCELLED" }), "CONFIRMED"))), "REQUEST_CLOSED", "ยกเลิกแล้ว");
  }, MIG, REQ);
  await st("A-4", "เวลา: ลิงก์ตอบได้เมื่อ now < respondBy เท่านั้น (เท่ากันพอดี = หมด) ⇒ REQUEST_EXPIRED · ร้านบันทึกแทนได้หลังเลยเวลา · SYSTEM หมดเวลาก่อนกำหนดไม่ได้", async () => {
    const r = newRef(); for (const [m, w] of [[0, "REQUEST_EXPIRED"], [-1, "REQUEST_EXPIRED"]] as const) for (const to of ["CONFIRMED", "DECLINED"]) { const id = await raw(r, { respondBy: plus(m) }); eq(await codeOf(inTx(r, (tx) => cas(tx, r, id, to))), w, `${m}/${to}`); }
    const ms = await raw(r, { respondBy: new Date(NOW.getTime() + 1) }); eq(await codeOf(inTx(r, (tx) => cas(tx, r, ms, "CONFIRMED"))), "OK", "เหลือ 1 มิลลิวินาที");
    const e = await raw(r, { status: "EXPIRED", respondBy: plus(-60) }); eq(await codeOf(inTx(r, (tx) => cas(tx, r, e, "CONFIRMED"))), "REQUEST_EXPIRED", "ลิงก์บน EXPIRED"); eq(await codeOf(inTx(r, (tx) => cas(tx, r, e, "CONFIRMED", { actor: "STAFF" }))), "OK", "ร้าน");
    const early = await raw(r); eq(await codeOf(inTx(r, (tx) => cas(tx, r, early, "EXPIRED", { actor: "SYSTEM" }))), "STATE_CONFLICT", "หมดเวลาก่อนกำหนด"); const due = await raw(r, { respondBy: NOW }); eq(await codeOf(inTx(r, (tx) => cas(tx, r, due, "EXPIRED", { actor: "SYSTEM" }))), "OK", "ครบกำหนด"); ok((await rowOf(due)).expiredAt, "expiredAt");
  }, MIG, REQ);
  await st("A-5", "รุ่นเก่า ⇒ STATE_CONFLICT ไม่เขียน (ลิงก์และร้าน)", async () => { const r = newRef(); for (const actor of ["SUPPLIER_LINK", "STAFF"]) { const id = await raw(r, { version: 3 }); eq(await codeOf(inTx(r, (tx) => cas(tx, r, id, "CONFIRMED", { actor, expectedVersion: 2 }))), "STATE_CONFLICT", actor); eq((await rowOf(id)).status, "DRAFT", "สถานะ"); eq(await codeOf(inTx(r, (tx) => cas(tx, r, id, "CONFIRMED", { actor, expectedVersion: 3 }))), "OK", `${actor} รุ่นตรง`); } }, MIG, REQ);
  await st("A-6", "ข้อมูลตอบ: ไม่มีชื่อ · ชื่อ 81 · อ้างอิง 61 · หมายเหตุ 301 · ปฏิเสธไม่มี/ผิดเหตุ · ร้านไม่มีหลักฐาน/ผู้บันทึก ⇒ INVALID · ร้านครบ ⇒ via STAFF + respondedById + responseNote", async () => {
    const r = newRef(); const T = async (to: string, actor: string, response: Rec) => codeOf(inTx(r, async (tx) => cas(tx, r, await raw(r), to, { actor, response })));
    for (const [to, a, p] of [["CONFIRMED", "SUPPLIER_LINK", {}], ["CONFIRMED", "SUPPLIER_LINK", { name: " \n " }], ["CONFIRMED", "SUPPLIER_LINK", { name: "ก".repeat(81) }], ["CONFIRMED", "SUPPLIER_LINK", { name: "a", reference: "r".repeat(61) }], ["DECLINED", "SUPPLIER_LINK", { name: "a", reason: "FULL", note: "n".repeat(301) }], ["DECLINED", "SUPPLIER_LINK", { name: "a" }], ["DECLINED", "SUPPLIER_LINK", { name: "a", reason: "เต็ม" }], ["CONFIRMED", "STAFF", { name: "a", userId: "u" }], ["CONFIRMED", "STAFF", { name: "a", note: "x" }]] as [string, string, Rec][]) eq(await T(to, a, p), "INVALID", fmt([to, a, p]));
    const id = await raw(r); await inTx(r, (tx) => cas(tx, r, id, "DECLINED", { actor: "STAFF" })); const x = await rowOf(id); eq([x.respondedVia, x.respondedById, x.responseNote, x.declineReason], ["STAFF", "usr_1", STAFF_RESP.note, "FULL"], "แถว");
  }, MIG, REQ);
  await st("A-7", "แยกร้าน/หน่วย: คำขอของร้านอื่นหรือหน่วยอื่นของร้านเดียวกัน ⇒ NOT_FOUND (รหัสเดียวกับไม่มีจริง) ทุกฟังก์ชันที่รับ requestId · แถวเดิม", async () => {
    const a = newRef(), b = newRef(); const id = await raw(a), ex = await raw(a, { status: "EXPIRED" }); const s0 = [await rowOf(id), await rowOf(ex)];
    for (const w of [b, { tenantId: a.tenantId, unitId: b.unitId }, { tenantId: b.tenantId, unitId: a.unitId }]) {
      eq(await codeOf(inTx(w, (tx) => cas(tx, w, id, "CONFIRMED"))), "NOT_FOUND", "cas"); eq(await codeOf(inTx(w, (tx) => fn(SUP, "reopenRequestInTx")(tx, w, { requestId: ex, expectedVersion: 0, respondBy: plus(60), payHours: 24, now: NOW }) as Promise<unknown>)), "NOT_FOUND", "reopen");
      eq(await codeOf(fn(SUP, "rotateRequestToken")(dbOf(w), w, { requestId: id, expectedVersion: 0, now: NOW }) as Promise<unknown>), "NOT_FOUND", "rotate"); eq(asRec(await fn(SUP, "markRequestViewed")(dbOf(w), w, { requestId: id, now: NOW })).changed, false, "viewed"); eq(asRec(await fn(SUP, "recordRequestSendResult")(dbOf(w), w, { requestId: id, round: 1, tokenSeq: 1, ok: true, now: NOW })).applied, false, "send");
    }
    eq([await rowOf(id), await rowOf(ex)], s0, "แถว"); eq(await codeOf(inTx(a, (tx) => cas(tx, a, rid("none"), "CONFIRMED"))), "NOT_FOUND", "ไม่มีจริง");
  }, MIG, REQ);
  await st("A-8", "ปลายทาง SENT/VIEWED/DRAFT ผ่าน casRequestInTx ไม่ได้ (มีทางเฉพาะ) ⇒ TRANSITION_NOT_ALLOWED", async () => { const r = newRef(); for (const to of ["SENT", "VIEWED", "DRAFT"]) eq(await codeOf(inTx(r, async (tx) => cas(tx, r, await raw(r), to, { actor: "STAFF" }))), "TRANSITION_NOT_ALLOWED", to); }, MIG, REQ);

  // ═══════════════ V ═══════════════
  section("V เส้นที่แตะเฉพาะ 2g (เปิดอ่าน · ผลส่ง · ออกลิงก์ใหม่) — ไม่ขยับ version เว้นออกลิงก์");
  const view = (r: Ref, id: string, at = NOW) => fn(SUP, "markRequestViewed")(dbOf(r), r, { requestId: id, now: at }) as Promise<Rec>;
  const send = (r: Ref, id: string, o: Rec) => fn(SUP, "recordRequestSendResult")(dbOf(r), r, { requestId: id, round: 1, tokenSeq: 1, ok: true, now: NOW, ...o }) as Promise<Rec>;
  await st("V-1", "เปิดอ่าน DRAFT/SENT ⇒ VIEWED + viewedAt · version คงเดิม · ซ้ำไม่เลื่อนเวลา · สถานะอื่นไม่เปลี่ยน", async () => {
    const r = newRef(); for (const s of ["DRAFT", "SENT"]) { const id = await raw(r, { status: s }); eq((await view(r, id)).changed, true, s); eq((await view(r, id, plus(5))).changed, false, "ซ้ำ"); const x = await rowOf(id); eq([x.status, x.version, (x.viewedAt as Date).toISOString()], ["VIEWED", 0, NOW.toISOString()], s); }
    for (const s of ["CONFIRMED", "DECLINED", "EXPIRED", "CANCELLED"]) { const id = await raw(r, { status: s }); eq((await view(r, id)).changed, false, s); eq((await rowOf(id)).status, s, "คง"); }
  }, MIG, REQ);
  await st("V-2", "เปิดหน้า (ได้ version) → แจ้งเปิดอ่าน → ผลอีเมลมา → กดยืนยันด้วย version ของหน้าเดิม ⇒ สำเร็จ", async () => { const r = newRef(), id = await raw(r); await view(r, id); await send(r, id, {}); eq(await codeOf(inTx(r, (tx) => cas(tx, r, id, "CONFIRMED", { expectedVersion: 0 }))), "OK", "ยืนยัน"); }, MIG, REQ);
  await st("V-3", "ผลส่งสำเร็จ: DRAFT→SENT · sentAt ครั้งแรก/lastSentAt ล่าสุด · attempts+1 · ล้าง sendError · VIEWED คง VIEWED · version คง", async () => {
    const r = newRef(), id = await raw(r, { sendError: "TIMEOUT" }); eq((await send(r, id, {})).applied, true, "ครั้งแรก"); await send(r, id, { now: plus(30) }); const x = await rowOf(id);
    eq([x.status, (x.sentAt as Date).toISOString(), (x.lastSentAt as Date).toISOString(), x.attempts, x.sendError, x.version], ["SENT", NOW.toISOString(), plus(30).toISOString(), 2, null, 0], "แถว"); const v = await raw(r, { status: "VIEWED" }); await send(r, v, {}); eq([(await rowOf(v)).status, !!(await rowOf(v)).sentAt], ["VIEWED", true], "VIEWED");
  }, MIG, REQ);
  await st("V-4", "ผลส่งล้ม ⇒ คง DRAFT + sendError · ห้ามมี sentAt · ไม่ขึ้น SENT", async () => { const r = newRef(), id = await raw(r); await send(r, id, { ok: false, error: "NO_PROVIDER" }); const x = await rowOf(id); eq([x.status, x.sendError, x.sentAt, x.attempts], ["DRAFT", "NO_PROVIDER", null, 1], "แถว"); }, MIG, REQ);
  await st("V-5", "ผลส่งมาหลังจบ/ของรอบเก่า ⇒ applied:false แถวเดิมทุกบิต", async () => { const r = newRef(); for (const s of ["CONFIRMED", "DECLINED", "EXPIRED", "CANCELLED"]) { const id = await raw(r, { status: s }); const a = await rowOf(id); eq((await send(r, id, {})).applied, false, s); eq(await rowOf(id), a, s); } const o = await raw(r, { round: 2 }); eq((await send(r, o, { round: 1 })).applied, false, "รอบเก่า"); eq((await rowOf(o)).status, "DRAFT", "คง"); }, MIG, REQ);
  await st("V-6", "ออกลิงก์ใหม่: tokenSeq+1 · แฮชใหม่ตรง token รุ่นใหม่ · version+1 (หน้าเก่าใช้ไม่ได้) · รุ่นไม่ตรง ⇒ STATE_CONFLICT · DECLINED/CANCELLED ⇒ REQUEST_CLOSED", async () => {
    const r = newRef(), id = await raw(r); const rot = (i: string, v: number) => fn(SUP, "rotateRequestToken")(dbOf(r), r, { requestId: i, expectedVersion: v, now: NOW }) as Promise<Rec>; const o = await rot(id, 0); const x = await rowOf(id);
    eq([o.tokenSeq, o.version, x.tokenSeq, x.version], [2, 1, 2, 1], "เลข"); eq(x.responseTokenHash, createHash("sha256").update(String(tok(r.tenantId, id, 2))).digest("hex"), "แฮช"); eq(await codeOf(rot(id, 0)), "STATE_CONFLICT", "รุ่นเก่า"); eq(await codeOf(inTx(r, (tx) => cas(tx, r, id, "CONFIRMED", { expectedVersion: 0 }))), "STATE_CONFLICT", "หน้าเก่า");
    for (const s of ["DECLINED", "CANCELLED"]) eq(await codeOf(rot(await raw(r, { status: s }), 0)), "REQUEST_CLOSED", s);
  }, MIG, REQ);

  // ═══════════════ R ═══════════════
  section("R รอบใหม่ (EXPIRED → DRAFT)");
  const reopen = (r: Ref, id: string, o: Rec = {}) => inTx(r, (tx) => fn(SUP, "reopenRequestInTx")(tx, r, { requestId: id, expectedVersion: 0, respondBy: plus(1440), payHours: 12, now: NOW, ...o }) as Promise<Rec>);
  await st("R-1", "round+1 · version+1 · respondBy/payHours ใหม่ · ล้าง viewedAt expiredAt sendError · attempts 0 · token รุ่นเดิม", async () => { const r = newRef(), id = await raw(r, { status: "EXPIRED", respondBy: plus(-1), viewedAt: plus(-9), expiredAt: plus(-1), sendError: "X", attempts: 3 }); const h = (await rowOf(id)).responseTokenHash; const o = await reopen(r, id); const x = await rowOf(id); eq([x.status, x.round, x.version, x.payHours, x.viewedAt, x.expiredAt, x.sendError, x.attempts, x.tokenSeq, x.responseTokenHash, (x.respondBy as Date).toISOString(), o.round, o.version], ["DRAFT", 2, 1, 12, null, null, null, 0, 1, h, plus(1440).toISOString(), 2, 1], "แถว"); }, MIG, REQ);
  await st("R-2", "เปิดรอบใหม่ได้จาก EXPIRED เท่านั้น · รุ่นไม่ตรง ⇒ STATE_CONFLICT · respondBy ≤ now ⇒ INVALID · แถวเดิม", async () => { const r = newRef(); for (const s of STATUSES.filter((x) => x !== "EXPIRED")) { const id = await raw(r, { status: s }); const a = await rowOf(id); const c = await codeOf(reopen(r, id)); ok(c !== "OK" && !c.startsWith("THROW"), `${s}: ${c}`); eq(await rowOf(id), a, s); } const e = await raw(r, { status: "EXPIRED" }); eq(await codeOf(reopen(r, e, { expectedVersion: 9 })), "STATE_CONFLICT", "รุ่น"); eq(await codeOf(reopen(r, e, { respondBy: NOW })), "INVALID", "เวลา"); }, MIG, REQ);
  await st("R-3", "รอบที่ 5 เปิดต่อไม่ได้ ⇒ ROUND_LIMIT (ไม่ใช่ 23514) · รอบ 4 → 5 ได้", async () => { const r = newRef(); eq(await codeOf(reopen(r, await raw(r, { status: "EXPIRED", round: 5 }))), "ROUND_LIMIT", "5"); eq((await reopen(r, await raw(r, { status: "EXPIRED", round: 4 }))).round, 5, "4"); }, MIG, REQ);

  // ═══════════════ Z ═══════════════
  section("Z ปิดคำขอพร้อมการจอง (closeRequestsInTx)");
  const close = (r: Ref, ids: string[], cause: string) => inTx(r, (tx) => fn(SUP, "closeRequestsInTx")(tx, r, { bookingIds: ids, cause, now: NOW }) as Promise<Rec[]>);
  for (const [id, cause, want] of [["Z-1", "EXPIRED", { DRAFT: "EXPIRED", SENT: "EXPIRED", VIEWED: "EXPIRED", CONFIRMED: "CANCELLED" }], ["Z-2", "CANCELLED", { DRAFT: "CANCELLED", SENT: "CANCELLED", VIEWED: "CANCELLED", EXPIRED: "CANCELLED", CONFIRMED: "CANCELLED" }]] as [string, string, Record<string, string>][])
    await st(id, `เหตุ ${cause}: 7 สถานะ ⇒ ${fmt(want)} · CONFIRMED เดิม ⇒ cancelNotice PENDING (อื่น null) · ที่เหลือแถวเดิม · ผลคืนเฉพาะแถวที่เปลี่ยนพร้อม from`, async () => {
      const r = newRef(); const rows = await Promise.all(STATUSES.map(async (s) => { const b = rid("tb"); const i = await raw(r, { status: s, bookingId: b }); return { s, b, i, a: await rowOf(i) }; })); const out = await close(r, rows.map((x) => x.b), cause);
      for (const x of rows) { const z = await rowOf(x.i); const w = want[x.s]; if (!w) { eq(z, x.a, `คง ${x.s}`); continue; } eq([z.status, z.version, z.cancelNotice, !!z.cancelledAt, !!z.expiredAt], [w, 1, x.s === "CONFIRMED" ? "PENDING" : null, w === "CANCELLED", w === "EXPIRED"], x.s); }
      eq(out.map((o) => `${o.requestId}:${o.from}>${o.to}`).sort(), rows.filter((x) => want[x.s]).map((x) => `${x.i}:${x.s}>${want[x.s]}`).sort(), "ผล"); eq(await close(r, rows.map((x) => x.b), cause), [], "ซ้ำ = ไม่ทำ");
    }, MIG, REQ);
  await st("Z-3", "ชุดว่าง/การจองที่ไม่มีคำขอ ⇒ [] · ชุดว่างไม่ส่งคำสั่ง SQL (สินค้าของร้านเอง +0)", async () => { const r = newRef(); eq(await close(r, [rid("x")], "EXPIRED"), [], "ไม่มีคำขอ"); let n = 0; const t = { $queryRaw: async () => { n++; return []; }, $executeRaw: async () => { n++; return 0; } }; eq(await fn(SUP, "closeRequestsInTx")(t, r, { bookingIds: [], cause: "EXPIRED", now: NOW }), [], "ว่าง"); eq(n, 0, "คำสั่ง"); }, MIG, REQ);
  await st("Z-4", "id การจองเดียวกันของร้านอื่น/หน่วยอื่นไม่ถูกปิด", async () => { const a = newRef(), b = newRef(); const bk = rid("tb"); const ia = await raw(a, { bookingId: bk }), ib = await raw(b, { bookingId: bk }), iu = await raw({ tenantId: b.tenantId, unitId: rid("u2") }, { bookingId: `${bk}z` }); await close(b, [bk, `${bk}z`], "CANCELLED"); eq([(await rowOf(ia)).status, (await rowOf(ib)).status, (await rowOf(iu)).status], ["DRAFT", "CANCELLED", "DRAFT"], "สถานะ"); }, MIG, REQ);

  // ═══════════════ X ═══════════════
  section("X แข่งกัน (จัดจังหวะด้วยตัวขวาง: ทุกฝ่ายรอล็อกแถวเดียวกันก่อนปล่อย)");
  const FU: (id: string) => [string, unknown[]][] = (id) => [[`SELECT id FROM "TripSupplierRequest" WHERE id = $1 FOR UPDATE`, [id]]];
  await st("X-1", "ยืนยัน ∥ ปฏิเสธ (ลิงก์เดียวกัน สองคน) ×6 ⇒ ชนะหนึ่ง · อีกฝั่ง ALREADY_ANSWERED · version 1", async () => { const r = newRef(); for (let i = 0; i < 6; i++) { const id = await raw(r); const o = await race(FU(id), 2, () => [inTx(r, (tx) => cas(tx, r, id, "CONFIRMED")), inTx(r, (tx) => cas(tx, r, id, "DECLINED"))]); const c = o.map(codeR); eq([...c].sort(), ["ALREADY_ANSWERED", "OK"], "คู่"); const x = await rowOf(id); eq([x.status, x.version, x.declineReason === null], [c[0] === "OK" ? "CONFIRMED" : "DECLINED", 1, c[0] === "OK"], "แถว"); } }, MIG, REQ);
  await st("X-2", "ยืนยัน ×4 พร้อมกัน (ลิงก์ ×2 · ร้าน ×2) ⇒ สำเร็จ 1", async () => { const r = newRef(), id = await raw(r); const o = await race(FU(id), 4, () => ["SUPPLIER_LINK", "STAFF", "SUPPLIER_LINK", "STAFF"].map((actor) => inTx(r, (tx) => cas(tx, r, id, "CONFIRMED", { actor })))); eq(o.map(codeR).sort(), ["ALREADY_ANSWERED", "ALREADY_ANSWERED", "ALREADY_ANSWERED", "OK"], "ผล"); }, MIG, REQ);
  await st("X-3", "หมดเวลา commit ขณะลิงก์รอล็อก ⇒ REQUEST_EXPIRED · ยกเลิกแทรก ⇒ REQUEST_CLOSED · ตัวขวาง rollback ⇒ ยืนยันสำเร็จ (ตัวควบคุม)", async () => {
    const r = newRef(); for (const [s, end, w] of [["EXPIRED", "COMMIT", "REQUEST_EXPIRED"], ["CANCELLED", "COMMIT", "REQUEST_CLOSED"], ["EXPIRED", "ROLLBACK", "OK"]] as const) { const id = await raw(r); const o = await race([[`UPDATE "TripSupplierRequest" SET status = $2, version = version + 1 WHERE id = $1`, [id, s]]], 1, () => [inTx(r, (tx) => cas(tx, r, id, "CONFIRMED"))], end); eq(codeR(o[0]), w, `${s}/${end}`); eq((await rowOf(id)).status, w === "OK" ? "CONFIRMED" : s, "แถว"); }
  }, MIG, REQ);
  await st("X-4", "เปิดอ่าน/ผลอีเมล ∥ ยืนยัน ×6 ⇒ ยืนยันสำเร็จเสมอ และสถานะจบเป็น CONFIRMED (ไม่ถอยเป็น VIEWED/SENT)", async () => { const r = newRef(); for (let i = 0; i < 6; i++) { const id = await raw(r); const o = await race<unknown>(FU(id), 3, () => [inTx(r, (tx) => cas(tx, r, id, "CONFIRMED")), view(r, id), send(r, id, {})]); eq([codeR(o[0]), codeR(o[1]), codeR(o[2]), (await rowOf(id)).status], ["OK", "OK", "OK", "CONFIRMED"], `รอบ ${i}`); } }, MIG, REQ);
  await st("X-5", "ร้านออกลิงก์ใหม่ commit ขณะลิงก์เก่ารอยืนยัน ⇒ ยืนยัน STATE_CONFLICT · คำขอยังเปิด", async () => { const r = newRef(), id = await raw(r); const o = await race([[`UPDATE "TripSupplierRequest" SET "tokenSeq" = 2, version = version + 1 WHERE id = $1`, [id]]], 1, () => [inTx(r, (tx) => cas(tx, r, id, "CONFIRMED"))]); eq([codeR(o[0]), (await rowOf(id)).status], ["STATE_CONFLICT", "DRAFT"], "ผล"); }, MIG, REQ);
  await st("X-6", "ปิดสองชุดซ้อนกัน ลำดับ bookingIds กลับกัน (แถว 24 · ×12 รอบ) ⇒ ไม่มี 40P01 · ทุกแถวถูกปิดครั้งเดียว", async () => {
    const r = newRef(); const errs: string[] = []; for (let k = 0; k < 12; k++) { const bs: string[] = [], ids: string[] = []; for (let i = 0; i < 24; i++) { const b = rid("tb"); bs.push(b); ids.push(await raw(r, { bookingId: b })); }
      const o = await Promise.allSettled([close(r, bs, "EXPIRED"), close(r, [...bs].reverse(), "EXPIRED"), close(r, bs, "EXPIRED")]); o.forEach((x) => { if (x.status === "rejected") errs.push(errMsg(x.reason)); }); eq(o.flatMap((x) => (x.status === "fulfilled" ? x.value : [])).length, 24, "แถวที่ปิด"); eq((await q(`SELECT DISTINCT status, version FROM "TripSupplierRequest" WHERE id = ANY($1)`, [ids])), [{ status: "EXPIRED", version: 1 }], "แถว"); } eq(errs, [], "error");
  }, MIG, REQ);
  await st("X-6b", "closeRequestsInTx ล็อกเรียง id จริง: ตัวขวางถือแถว id มากสุด ⇒ แถว id น้อยสุดถูกล็อกแล้วขณะรอ · ตัวขวางถือ id น้อยสุด ⇒ แถว id มากสุดยังไม่ถูกล็อก", async () => {
    const r = newRef(); const mk = async () => { const bs = Array.from({ length: 8 }, () => rid("tb")); const ids = bs.map((_, i) => `tsrz${hex(4)}`.concat(String(i))).sort(); for (let i = 7; i >= 0; i--) await raw(r, { id: ids[i], bookingId: bs[i] }); return { bs, ids }; };
    const locked = async (id: string) => (await q(`SELECT id FROM "TripSupplierRequest" WHERE id = $1 FOR UPDATE SKIP LOCKED`, [id])).length === 0;
    for (const [hold, probe, want] of [[7, 0, true], [0, 7, false]] as const) { const { bs, ids } = await mk(); const c = await direct(); try { await c.query("BEGIN"); await c.query(`SELECT id FROM "TripSupplierRequest" WHERE id = $1 FOR UPDATE`, [ids[hold]]); const p = close(r, [...bs].reverse(), "CANCELLED"); void p.catch(() => undefined); await mustWait(c, 1); const l = await locked(ids[probe]); await c.query("COMMIT"); await p; eq(l, want, `ถือ ${hold} ตรวจ ${probe}`); } finally { await c.end(); } }
  }, MIG, REQ);
  await st("X-7", "สร้างคำขอของการจองเดียวกันพร้อมกัน ×4 ⇒ สำเร็จ 1 · DUPLICATE 3 · แถวเดียว", async () => { const r = newRef(), b = rid("tb"); const o = await Promise.allSettled([1, 2, 3, 4].map(() => ins(r, b))); eq(o.map(codeR).sort(), ["DUPLICATE", "DUPLICATE", "DUPLICATE", "OK"], "ผล"); eq((await q(`SELECT id FROM "TripSupplierRequest" WHERE "bookingId" = $1`, [b])).length, 1, "แถว"); }, MIG, REQ);
  await st("X-8", "อะตอม: ธุรกรรมของผู้เรียก rollback หลัง cas/close/insert สำเร็จ ⇒ ไม่มีอะไรเหลือ", async () => { const r = newRef(), a = await raw(r), bk = rid("tb"), c = await raw(r, { bookingId: bk }); const s0 = [await rowOf(a), await rowOf(c)]; const nb = rid("tb"); await inTx(r, async (tx) => { await cas(tx, r, a, "CONFIRMED"); await fn(SUP, "closeRequestsInTx")(tx, r, { bookingIds: [bk], cause: "CANCELLED", now: NOW }); await fn(SUP, "insertRequestInTx")(tx, r, insertIn(nb)); throw new Error("rollback"); }).catch((e) => ok(errMsg(e) === "rollback", errMsg(e))); eq([await rowOf(a), await rowOf(c)], s0, "แถว"); eq((await q(`SELECT id FROM "TripSupplierRequest" WHERE "bookingId" = $1`, [nb])).length, 0, "แถวใหม่"); }, MIG, REQ);

  // ═══════════════ C ═══════════════
  section("C ต้นทุน + ก้อน snapshot (null ไม่เป็น 0)");
  const row = (o: Rec): Rec => ({ id: rid("c"), optionId: null, paxTypeId: null, mode: "NET", valueMinor: null, pctToShopBp: null, currency: "THB", travelFrom: null, travelTo: null, ...o });
  const sale = (rows: Rec[]): Rec => ({ supplierId: "sup_1", payeeType: "TH_JURISTIC", sellerRole: "SHOP_PRINCIPAL", vatRegistered: null, status: "ACTIVE", costsKey: "k".repeat(32), rows });
  const seat = (p: string, qty: number, retail: number, o: Rec = {}): Rec => ({ itemRef: `seat:${p}`, kind: "SEAT", paxTypeId: `pt_${p}`, qty, unitMinor: retail, priceTrace: [{ step: "RETAIL", amountMinor: retail }], ...o });
  const calc = (rows: Rec[], lines: Rec[], o: Rec = {}): Rec => asRec(fn(SUP, "supplierBookingCostsOf")(sale(rows), { optionId: null, travelDate: "2026-12-26", currency: "THB", lines, ...o }));
  await st("C-1", "NET 2×฿3,100 + 1×฿2,300 = ฿8,500 COMPLETE · % ปัดต่อหน่วยแล้วคูณ: 101×50%×3 = 153 (ไม่ใช่ 152)", () => {
    const a = calc([row({ paxTypeId: "pt_A", valueMinor: 310_000 }), row({ paxTypeId: "pt_C", valueMinor: 230_000 })], [seat("A", 2, 390_000), seat("C", 1, 290_000)]); eq([a.ok, a.costByItemRef, asRec(a.supplier).costStatus, asRec(a.supplier).unknown], [true, { "seat:A": 620_000, "seat:C": 230_000 }, "COMPLETE", []], "NET");
    eq(calc([row({ mode: "PCT_OF_RETAIL", pctToShopBp: 5000 })], [seat("A", 3, 101)]).costByItemRef, { "seat:A": 153 }, "153");
  }, COST);
  await st("C-2", "ฐาน % = RETAIL/SEASON/DEPARTURE ล่าสุด: กฎราคา/โปร/แก้มือ/ที่นั่งฟรี (unitMinor 0) ไม่ลดทุน", () => {
    for (const [n, unit, tail] of [["RULE", 80_000, { step: "RULE", amountMinor: 80_000 }], ["PROMO", 70_000, { step: "PROMO", amountMinor: 70_000 }], ["MANUAL", 1, { step: "MANUAL", amountMinor: 1 }], ["ฟรี", 0, { step: "RULE", amountMinor: 0 }]] as [string, number, Rec][]) eq(calc([row({ mode: "PCT_OF_RETAIL", pctToShopBp: 2000 })], [seat("A", 2, unit, { priceTrace: [{ step: "RETAIL", amountMinor: 90_000 }, { step: "SEASON", amountMinor: 100_000 }, tail] })]).costByItemRef, { "seat:A": 160_000 }, n);
  }, COST);
  await st("C-3", "ไม่รู้ทุน ⇒ ไม่มีคีย์ (ไม่ใช่ 0/null) · บางบรรทัด = PARTIAL · ทุกบรรทัด = MISSING · unknown = itemRef · ok:true (ยังขายได้)", () => {
    const p = calc([row({ paxTypeId: "pt_A", valueMinor: 5 })], [seat("A", 1, 10), seat("C", 1, 10)]); eq([p.ok, p.costByItemRef, asRec(p.supplier).costStatus, asRec(p.supplier).unknown], [true, { "seat:A": 5 }, "PARTIAL", ["seat:C"]], "PARTIAL");
    for (const rows of [[], [row({ valueMinor: 5, currency: "USD" })], [row({ valueMinor: 5, travelFrom: "2027-01-01", travelTo: "2027-01-31" })]]) { const m = calc(rows, [seat("A", 1, 10)]); eq([m.ok, m.costByItemRef, asRec(m.supplier).costStatus, asRec(m.supplier).costs, asRec(m.supplier).unknown], [true, {}, "MISSING", [], ["seat:A"]], "MISSING"); }
    eq(asRec(calc([row({ mode: "PCT_OF_RETAIL", pctToShopBp: 5000 })], [seat("A", 1, 10, { priceTrace: [{ step: "MANUAL", amountMinor: 10 }] })]).supplier).costStatus, "MISSING", "% ไม่มีฐาน");
  }, COST);
  await st("C-4", "ทุน 0 ที่ตั้งจริง (NET 0) ⇒ รู้ทุน = 0 · COMPLETE — ต่างจากไม่รู้", () => { const z = calc([row({ valueMinor: 0 })], [seat("A", 2, 10)]); eq([z.costByItemRef, asRec(z.supplier).costStatus], [{ "seat:A": 0 }, "COMPLETE"], "0"); }, COST);
  await st("C-5", "รายการเสริม/รับส่งไม่มีทุนและไม่นับเป็น unknown", () => { const z = calc([row({ valueMinor: 7 })], [seat("A", 1, 10), { itemRef: "extra:1", kind: "EXTRA", paxTypeId: null, qty: 2, priceTrace: [{ step: "RETAIL", amountMinor: 9 }] }, { itemRef: "pickup:1", kind: "PICKUP", paxTypeId: null, qty: 1, priceTrace: [] }]); eq([z.costByItemRef, asRec(z.supplier).costStatus, asRec(z.supplier).unknown], [{ "seat:A": 7 }, "COMPLETE", []], "ผล"); }, COST);
  await st("C-6", "ก้อนเก็บค่าครบไม่พึ่ง rowId: ฟิลด์ SupplierCostSnapshot ทั้ง 9 + itemRef qty · หัวก้อน supplierId payeeType sellerRole vatRegistered(null คง null) costsKey", () => { const c = row({ mode: "PCT_OF_RETAIL", pctToShopBp: 2500 }); const s = asRec(calc([c], [seat("A", 2, 1000)]).supplier); eq(s, { v: 1, supplierId: "sup_1", payeeType: "TH_JURISTIC", sellerRole: "SHOP_PRINCIPAL", vatRegistered: null, costsKey: "k".repeat(32), costStatus: "COMPLETE", unknown: [], costs: [{ itemRef: "seat:A", qty: 2, rowId: c.id, mode: "PCT_OF_RETAIL", valueMinor: null, pctToShopBp: 2500, baseRetailUnitMinor: 1000, costUnitMinor: 750, currency: "THB", travelDate: "2026-12-26", costsKey: "k".repeat(32) }] }, "ก้อน"); }, COST);
  await st("C-7", "ผลรวมเกิน int4 ⇒ {ok:false, code:COST_OVERFLOW} (ต่อบรรทัดและรวม) · ไม่แก้อินพุต", () => { eq([calc([row({ valueMinor: 1_000_000_000 })], [seat("A", 3, 1)]).ok, calc([row({ valueMinor: 1_000_000_000 })], [seat("A", 3, 1)]).code], [false, "COST_OVERFLOW"], "บรรทัด"); eq(calc([row({ valueMinor: 1_000_000_000 })], [seat("A", 2, 1), seat("B", 1, 1)]).code, "COST_OVERFLOW", "รวม"); const L = [seat("A", 1, 1)], c = JSON.stringify(L); calc([row({ valueMinor: 1 })], L); eq(JSON.stringify(L), c, "อินพุต"); }, COST);
  await st("C-8", "ตัวอ่าน supplierCostRowsForSale: หัวผู้ให้บริการ + แถว DTO + costsKey · รับ tx (เห็นแถวที่ยังไม่ commit) · สินค้าร้านเอง/ร้านอื่น/หน่วยอื่น ⇒ null · ไม่มีชื่อ/ติดต่อ/valueBp", async () => {
    const r = newRef(), o = newRef(); const s = await mkSupplier(r), p = await mkProduct(r, s), own = await mkProduct(r, null); const rd = fn(SUP, "supplierCostRowsForSale"); const get = (w: Rec, pid: string) => rd(dbOf(r), { ...w, productId: pid }) as Promise<Rec | null>;
    const e = asRec(await get(r, p)); eq([e.supplierId, e.payeeType, e.sellerRole, e.vatRegistered, e.status, e.rows], [s, "TH_PERSON", "SHOP_AGENT", true, "ACTIVE", []], "ไม่มีแถว");
    const n = await inTx(r, async (tx) => { await (tx as { tripSupplierCost: { create: AnyFn } }).tripSupplierCost.create({ data: { ...r, supplierId: s, productId: p, mode: "PCT_OF_RETAIL", valueBp: 7000, currency: "THB" } }); return asRec(await rd(tx, { ...r, productId: p })); });
    eq([(n.rows as Rec[]).length, (n.rows as Rec[])[0].pctToShopBp, "valueBp" in (n.rows as Rec[])[0]], [1, 3000, false], "ใน tx"); ok(n.costsKey !== e.costsKey && /^[0-9a-f]{32}$/.test(String(n.costsKey)), "costsKey"); ok(!/LEAK/.test(JSON.stringify(n)), "ข้อมูลติดต่อรั่ว");
    eq([await get(r, own), await get(o, p), await get({ tenantId: r.tenantId, unitId: o.unitId }, p)], [null, null, null], "null");
  }, READ);
  await st("C-9", "attachSupplierCosts: costSatang เฉพาะบรรทัดที่รู้ · บรรทัดไม่รู้/เสริมไม่มีคีย์ · ก้อน supplier · totals/งวด/คอมฯ/คีย์อื่นเดิมทุกบิต · ไม่แก้อินพุต", () => {
    const line = (ref: string, kind: string): Rec => ({ itemRef: ref, kind, label: ref, qty: 1, unitMinor: 100, grossMinor: 100, discountSatang: 0, agentDiscountSatang: 0, amountMinor: 100, amountSatang: 100, vatSatang: 7, commissionBp: 0, commissionable: false, discountable: true, passThrough: false, taxKind: "VAT7", priceSource: "RETAIL", priceTrace: [], usesCapacity: true, commissionSeatQty: 0 });
    const snap: Rec = { v: 1, productKind: "TRIP", lines: [line("seat:A", "SEAT"), line("seat:C", "SEAT"), line("extra:1", "EXTRA")], totals: { payableSatang: 300 }, paymentSchedule: [{ seq: 1 }], commission: null, policy: { trips: { values: {} } } }; const c = JSON.stringify(snap);
    const out = asRec(fn(TRI, "attachSupplierCosts")(snap, { v: 1, supplierId: "s", costStatus: "PARTIAL" }, { "seat:A": 0 })); const L = out.lines as Rec[]; eq(JSON.stringify(snap), c, "อินพุต"); eq(["costSatang" in L[0], L[0].costSatang, "costSatang" in L[1], "costSatang" in L[2]], [true, 0, false, false], "คีย์"); eq(out.supplier, { v: 1, supplierId: "s", costStatus: "PARTIAL" }, "ก้อน");
    const { supplier: _s, lines: l2, ...rest } = out; void _s; const { lines: l1, ...rest0 } = snap; eq(rest, rest0, "คีย์อื่น"); eq((l2 as Rec[]).map(({ costSatang: _c, ...x }) => { void _c; return x; }), l1, "บรรทัด");
  }, ATT);
  await st("C-10", "แก้ต้นทุนหลังจด ⇒ ก้อนเดิมไม่เปลี่ยน (ค่าอยู่ในก้อน ไม่อ้างแถว)", async () => { const r = newRef(); const s = await mkSupplier(r), p = await mkProduct(r, s); const cid = rid("c"); await pool.query(`INSERT INTO "TripSupplierCost" (id,"tenantId","unitId","supplierId","productId",mode,"valueMinor","updatedAt") VALUES ($1,$2,$3,$4,$5,'NET',500,now())`, [cid, r.tenantId, r.unitId, s, p]); const get = async () => asRec(fn(SUP, "supplierBookingCostsOf")(await fn(SUP, "supplierCostRowsForSale")(dbOf(r), { ...r, productId: p }), { optionId: null, travelDate: "2026-12-26", currency: "THB", lines: [seat("A", 2, 900)] })); const a = await get(); const j = JSON.stringify(a); await pool.query(`UPDATE "TripSupplierCost" SET "valueMinor" = 900 WHERE id = $1`, [cid]); const b = await get(); eq([JSON.stringify(a) === j, a.costByItemRef, b.costByItemRef], [true, { "seat:A": 1000 }, { "seat:A": 1800 }], "ทุน"); }, COST, READ);

  // ═══════════════ N (r1) ═══════════════
  section("N รอบแก้ r1 (มติผู้คุมต่อผลผู้ตรวจโค้ด)");
  const errOf = async (p: Promise<unknown>): Promise<Rec> => { try { await p; return { code: "OK", details: {} }; } catch (e) { return { code: asRec(e).code ?? errMsg(e), details: asRec(e).details, text: errMsg(e) }; } };
  const rotate = (r: Ref, id: string, v = 0) => fn(SUP, "rotateRequestToken")(dbOf(r), r, { requestId: id, expectedVersion: v, now: NOW }) as Promise<Rec>;
  await st("N-1", "m1: ผลส่งของลิงก์รุ่นเก่า (tokenSeq 1 หลังออกลิงก์ใหม่เป็น 2) ⇒ applied:false แถวเดิมทุกบิต · รุ่นปัจจุบัน ⇒ SENT · ไม่ส่ง tokenSeq ⇒ INVALID", async () => {
    const r = newRef(), id = await raw(r); await rotate(r, id); const a = await rowOf(id); eq((await send(r, id, { tokenSeq: 1 })).applied, false, "รุ่นเก่า"); eq((await send(r, id, { tokenSeq: 1, ok: false, error: "TIMEOUT" })).applied, false, "รุ่นเก่าล้ม"); eq(await rowOf(id), a, "แถว");
    eq((await send(r, id, { tokenSeq: 2 })).applied, true, "รุ่นใหม่"); eq((await rowOf(id)).status, "SENT", "สถานะ"); eq(await codeOf(send(r, id, { tokenSeq: undefined })), "INVALID", "ไม่ส่ง");
  }, MIG, REQ);
  await st("N-2", "m2: ออกลิงก์ใหม่แพ้การแข่ง (อ่านแล้ว แต่แถวเปลี่ยนก่อนเขียน): ถูกยกเลิก ⇒ REQUEST_CLOSED · ยืนยันแทรก ⇒ STATE_CONFLICT พร้อม current/version จริง · ตัวขวาง rollback ⇒ สำเร็จ", async () => {
    const r = newRef(); for (const [s, end, w] of [["CANCELLED", "COMMIT", ["REQUEST_CLOSED", "CANCELLED"]], ["CONFIRMED", "COMMIT", ["STATE_CONFLICT", "CONFIRMED"]], ["CONFIRMED", "ROLLBACK", ["OK", undefined]]] as const) { const id = await raw(r);
      const o = await race([[`UPDATE "TripSupplierRequest" SET status = $2, "respondedAt" = now(), version = version + 1 WHERE id = $1`, [id, s]]], 1, () => [errOf(rotate(r, id))], end); const e = o[0].status === "fulfilled" ? o[0].value : {}; eq([e.code, asRec(e.details).current], w, `${s}/${end}`); if (w[0] === "STATE_CONFLICT") eq(asRec(e.details).version, 1, "version"); eq((await rowOf(id)).tokenSeq, w[0] === "OK" ? 2 : 1, "tokenSeq"); }
  }, MIG, REQ);
  await st("N-3", "m4: ยืนยันที่ส่ง reason ว่าง/ช่องว่างล้วน = ไม่ส่ง ⇒ OK (declineReason null) · มีเหตุจริง/ผิดชนิด ⇒ INVALID · ปฏิเสธที่ reason ว่าง ⇒ INVALID", async () => {
    const r = newRef(); for (const [to, reason, w] of [["CONFIRMED", "", "OK"], ["CONFIRMED", " \n ", "OK"], ["CONFIRMED", null, "OK"], ["CONFIRMED", "FULL", "INVALID"], ["CONFIRMED", "x", "INVALID"], ["CONFIRMED", 5, "INVALID"], ["DECLINED", "", "INVALID"], ["DECLINED", " ", "INVALID"]] as const) { const id = await raw(r); eq(await codeOf(inTx(r, (tx) => cas(tx, r, id, to, { response: { ...RESP, reason } }))), w, fmt([to, reason])); if (w === "OK") eq((await rowOf(id)).declineReason, null, "เหตุ"); }
  }, MIG, REQ);
  const GUARD = () => (guards ? null : "migration trips_s12_supplier_request_guards ยังไม่ลงฐานนี้");
  const guards = (await q(`SELECT 1 FROM pg_indexes WHERE schemaname = current_schema() AND tablename = 'TripSupplierRequest' AND indexdef ~ 'UNIQUE.*\\("tenantId", "bookingId"\\)'`)).length === 1;
  await st("N-4", "m3: ฐานปฏิเสธแถวที่ขัดกันเอง (SQL ตรง · 23514): ปฏิเสธไม่มีเหตุ · มีเหตุแต่ไม่ได้ปฏิเสธ · ตอบแล้วไม่มีเวลา · cancelNotice นอก CANCELLED — คู่ที่ถูกเขียนได้", async () => {
    const r = newRef(); for (const b of [{ status: "DECLINED", declineReason: null }, ...STATUSES.filter((x) => x !== "DECLINED").map((status) => ({ status, declineReason: "FULL" })), { status: "DECLINED", respondedAt: null }, { status: "CONFIRMED", respondedAt: null }, ...STATUSES.filter((x) => x !== "CANCELLED").map((status) => ({ status, cancelNotice: "PENDING" }))] as Rec[]) eq(await raw(r, b).then(() => "OK", (e) => asRec(e).code), "23514", fmt(b));
    for (const g of [...STATUSES.map((status) => ({ status })), { status: "CANCELLED", cancelNotice: "PENDING", respondedAt: NOW }] as Rec[]) await raw(r, g);
  }, MIG, GUARD);
  await st("N-5", "m3: 1 การจอง = 1 แถวที่ฐาน: การจองเดิมคีย์อื่นชน 23505 · ร้านอื่นใช้ id เดียวกันได้ · insertRequestInTx เจอแถวเดิมที่คีย์ต่าง ⇒ DUPLICATE (tx ใช้ต่อได้)", async () => {
    const r = newRef(), b = rid("tb"); await raw(r, { bookingId: b, idempotencyKey: `old:${b}` }); eq(await raw(r, { bookingId: b, idempotencyKey: rid("k") }).then(() => "OK", (e) => asRec(e).code), "23505", "ซ้ำ"); await raw(newRef(), { bookingId: b });
    const c = await inTx(r, async (tx) => { const k = await codeOf(fn(SUP, "insertRequestInTx")(tx, r, insertIn(b)) as Promise<unknown>); await fn(SUP, "insertRequestInTx")(tx, r, insertIn(rid("tb"))); return k; }); eq(c, "DUPLICATE", "บริการ");
  }, MIG, REQ, GUARD);
  await st("N-6", "casRequestInTx CONFIRMED → CANCELLED (SYSTEM) ตั้ง cancelNotice PENDING + cancelledAt · จากสถานะอื่น ⇒ null", async () => {
    const r = newRef(); for (const [s, w] of [["CONFIRMED", "PENDING"], ["DRAFT", null], ["SENT", null], ["VIEWED", null], ["EXPIRED", null]] as const) { const id = await raw(r, { status: s }); await inTx(r, (tx) => cas(tx, r, id, "CANCELLED", { actor: "SYSTEM" })); const x = await rowOf(id); eq([x.status, x.cancelNotice, (x.cancelledAt as Date)?.toISOString()], ["CANCELLED", w, NOW.toISOString()], s); }
  }, MIG, REQ);
  await st("N-7", "sendError เก็บเฉพาะรหัส: ข้อความดิบที่มีอีเมล/ว่าง/ไม่ส่ง ⇒ SEND_FAILED · รหัสจริงคงเดิม", async () => {
    const r = newRef(); for (const [error, w] of [["550 mailbox a@b.co full", "SEND_FAILED"], ["", "SEND_FAILED"], [undefined, "SEND_FAILED"], ["NO_PROVIDER", "NO_PROVIDER"]] as const) { const id = await raw(r); await send(r, id, { ok: false, error }); eq((await rowOf(id)).sendError, w, fmt(error)); }
  }, MIG, REQ);
  await st("N-8", "ผู้ถือลิงก์ส่ง userId มาเอง ⇒ respondedById null · via LINK", async () => { const r = newRef(), id = await raw(r); await inTx(r, (tx) => cas(tx, r, id, "CONFIRMED", { response: { ...RESP, userId: "usr_fake" } })); const x = await rowOf(id); eq([x.respondedById, x.respondedVia], [null, "LINK"], "แถว"); }, MIG, REQ);
  await st("N-9", "ข้อผิดพลาดทุกรหัสของการตอบไม่มีชื่อ/หมายเหตุ/อ้างอิง/ผู้บันทึกใน message และ details", async () => {
    const r = newRef(); const response = { name: "LEAK-NAME", note: "LEAK-NOTE", reference: "LEAK-REF", userId: "LEAK-USER" }; const seen: string[] = [];
    for (const [o, i] of [[{ status: "CONFIRMED", respondedName: "LEAK-ROW", responseNote: "LEAK-ROW" }, {}], [{ status: "CANCELLED" }, {}], [{ status: "EXPIRED" }, { actor: "SUPPLIER_LINK" }], [{ version: 3 }, {}], [{}, { response: { ...response, reason: "LEAK" } }], [{}, { requestId: "none" }], [{}, { to: "EXPIRED" }]] as [Rec, Rec][]) { const id = await raw(r, o); const e = await errOf(inTx(r, (tx) => cas(tx, r, id, "CONFIRMED", { actor: "STAFF", response, ...i }))); seen.push(String(e.code)); ok(!/LEAK/.test(JSON.stringify(e)), fmt(e)); }
    eq(seen, ["ALREADY_ANSWERED", "REQUEST_CLOSED", "REQUEST_EXPIRED", "STATE_CONFLICT", "INVALID", "NOT_FOUND", "TRANSITION_NOT_ALLOWED"], "รหัส");
  }, MIG, REQ);
  await st("N-10", "สกุล USD ⇒ costByItemRef ว่าง (costSatang = สตางค์บาทเท่านั้น) แต่ supplier.costs มีค่าพร้อมสกุล · NET ไม่มีฐานปลีก = รู้ทุน (baseRetailUnitMinor null)", () => {
    const u = calc([row({ valueMinor: 500, currency: "USD" })], [seat("A", 2, 900)], { currency: "USD" }); eq([u.costByItemRef, asRec(u.supplier).costStatus, (asRec(u.supplier).costs as Rec[]).map((c) => [c.costUnitMinor, c.qty, c.currency])], [{}, "COMPLETE", [[500, 2, "USD"]]], "USD");
    const n = calc([row({ valueMinor: 500 })], [seat("A", 2, 900, { priceTrace: [{ step: "MANUAL", amountMinor: 900 }] })]); eq([n.costByItemRef, asRec(n.supplier).costStatus, (asRec(n.supplier).costs as Rec[])[0]?.baseRetailUnitMinor], [{ "seat:A": 1000 }, "COMPLETE", null], "NET");
  }, COST);
  await st("N-11", "ผู้ให้บริการถูกเก็บ ⇒ ตัวอ่านทุนคืน status ARCHIVED (ผู้เรียกต้องเห็นเพื่อปฏิเสธ · ไม่ใช่ null)", async () => { const r = newRef(), s = await mkSupplier(r), p = await mkProduct(r, s); await pool.query(`UPDATE "TripSupplier" SET status = 'ARCHIVED' WHERE id = $1`, [s]); eq(asRec(await fn(SUP, "supplierCostRowsForSale")(dbOf(r), { ...r, productId: p })).status, "ARCHIVED", "สถานะ"); }, READ);
  await st("N-12", "รอบใหม่: ส่ง channel ⇒ เปลี่ยน · ไม่ส่ง ⇒ คงเดิม · sentAt/lastSentAt คงเป็นประวัติ", async () => { const r = newRef(); for (const [o, w] of [[{ channel: "EMAIL" }, "EMAIL"], [{}, "LINK"]] as [Rec, string][]) { const id = await raw(r, { status: "EXPIRED", sentAt: plus(-90), lastSentAt: plus(-80) }); await reopen(r, id, o); const x = await rowOf(id); eq([x.channel, (x.sentAt as Date)?.toISOString(), (x.lastSentAt as Date)?.toISOString()], [w, plus(-90).toISOString(), plus(-80).toISOString()], fmt(o)); } }, MIG, REQ);
  await st("N-13", "ช่อง PEER (S1.5) ⇒ INVALID ทั้งสร้างและรอบใหม่ ไม่เขียน", async () => { const r = newRef(), b = rid("tb"); eq(await codeOf(ins(r, b, { channel: "PEER" })), "INVALID", "สร้าง"); eq((await q(`SELECT 1 FROM "TripSupplierRequest" WHERE "bookingId" = $1`, [b])).length, 0, "แถว"); const id = await raw(r, { status: "EXPIRED" }); const a = await rowOf(id); eq(await codeOf(reopen(r, id, { channel: "PEER" })), "INVALID", "รอบใหม่"); eq(await rowOf(id), a, "แถวเดิม"); }, MIG, REQ);
  await st("N-14", "ไฟล์ migration guards: ไม่มี DROP/UPDATE/DELETE/ALTER COLUMN · ตาราง TripSupplierRequest เท่านั้น · มี lock_timeout · มี down.sql · schema.prisma มี @@unique([tenantId, bookingId])", () => {
    const dir = readdirSync(join(ROOT, "prisma/migrations")).find((d) => /_trips_s12_supplier_request_guards$/.test(d)); if (!dir) throw new NotBuilt("migration guards"); const s = readFileSync(join(ROOT, "prisma/migrations", dir, "migration.sql"), "utf8").replace(/--.*$/gm, "");
    ok(!/\b(DROP|UPDATE|DELETE|TRUNCATE|ALTER COLUMN|RENAME)\b/i.test(s), "มีคำสั่งที่ไม่ใช่การเพิ่ม"); ok(/lock_timeout/.test(s), "lock_timeout"); ok(existsSync(join(ROOT, "prisma/migrations", dir, "down.sql")), "down.sql"); eq([...new Set([...s.matchAll(/ALTER TABLE "(\w+)"|\bON "(\w+)"/g)].map((m) => m[1] ?? m[2]))], ["TripSupplierRequest"], "ตาราง");
    ok(/model TripSupplierRequest \{[\s\S]*?@@unique\(\[tenantId, bookingId\]\)[\s\S]*?\n\}/.test(readFileSync(join(ROOT, "prisma/schema/supplier.prisma"), "utf8")), "schema");
  });

  // ═══════════════ S · F ═══════════════
  section("S ค่าตั้ง · F โครงสร้าง");
  await st("S-1", "trips.supplier.payHours: int 1–168 ค่าเริ่ม 24 (หน่วย · สินค้า) · X23 สามตัวเดิมไม่เปลี่ยน", () => {
    const g = fn(SET, "getDef"); const d = asRec(g("trips.supplier.payHours")); if (!d.key) throw new NotBuilt("trips.supplier.payHours"); eq(asRec(d.defaults)._fallback, 24, "ค่าเริ่ม"); const sc = d.schema as { safeParse: (v: unknown) => { success: boolean } }; eq([1, 168, 0, 169, 1.5, "24"].map((v) => sc.safeParse(v).success), [true, true, false, false, false, false], "ช่วง"); eq(d.chain, asRec(g("trips.supplier.respondHours")).chain, "ชั้น");
    eq(["respondHours", "shopDecisionHours", "autoCancelOnTimeout"].map((k) => asRec(asRec(g(`trips.supplier.${k}`)).defaults)._fallback), [24, 12, false], "X23");
  });
  const walk = (d: string): string[] => (existsSync(d) ? readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(p) ? [p] : []; }) : []);
  await st("F-1", "supplier/** ไม่ import trips · requests-core บริสุทธิ์ (ไม่มี db/prisma/env/await)", () => {
    const bad = walk(join(ROOT, "src/lib/modules/supplier")).filter((f) => /["'](@\/lib\/modules\/trips|\.\.\/trips)/.test(readFileSync(f, "utf8"))).map((f) => relative(ROOT, f)); eq(bad, [], "import trips");
    const s = join(ROOT, "src/lib/modules/supplier/requests-core.ts"); if (!existsSync(s)) throw new NotBuilt("requests-core.ts"); ok(!/core\/db|@prisma|process\.env|\$queryRaw|\bawait\b|node:/.test(readFileSync(s, "utf8").replace(/\/\/.*$/gm, "")), "ไม่บริสุทธิ์");
  });
  await st("F-2", "ฟังก์ชันภายใน (ตัวอ่านทุน · InTx · token) ไม่ถูกอ้างจาก src/app · src/components · src/lib/actions", () => {
    if (!has(SUP, "casRequestInTx")) throw new NotBuilt("requests"); const N = /\b(supplierCostRowsForSale|supplierBookingCostsOf|attachSupplierCosts|insertRequestInTx|casRequestInTx|closeRequestsInTx|reopenRequestInTx|requestTokenOf|markRequestViewed|recordRequestSendResult|rotateRequestToken)\b/;
    const bad = ["src/app", "src/components", "src/lib/actions"].flatMap((d) => walk(join(ROOT, d))).filter((f) => N.test(readFileSync(f, "utf8"))).map((f) => relative(ROOT, f)); eq(bad, [], "ผู้เรียก");
  });
  await st("F-3", "ด่านกันขายครบตามฐาน (a1 ห้ามถอด): products.ts forSale + publish · capacity.ts offerNext + joinWaitlist · allotment 3 จุด", () => {
    const s = (f: string) => readFileSync(join(ROOT, "src/lib/modules", f), "utf8"); ok(/opts\?\.forSale && p\.sourceKind === "SUPPLIER"/.test(s("trips/products.ts")) && /row\?\.sourceKind === "SUPPLIER"\) return fail/.test(s("trips/products.ts")), "products"); eq((s("trips/capacity.ts").match(/"sourceKind" (=|<>) '(SUPPLIER|OWN)'/g) ?? []).length >= 2, true, "capacity"); eq((s("agency/allotment.ts").match(/await supplierProductInTx\(/g) ?? []).length, 3, "allotment");
  });
  if (UNHANDLED.length) { cks.push({ id: "E-1", res: "FAIL", why: UNHANDLED.slice(0, 3).join(" · ") }); console.log(`  ❌ [E-1] unhandledRejection — ${UNHANDLED.slice(0, 3).join(" · ")}`); }
  exitCode = cks.some((c) => c.res === "FAIL") ? 1 : cks.some((c) => c.res === "NOTBUILT") ? 2 : 0;
} catch (e) {
  console.log(`\n💥 ${LABEL} ล้มกลางทาง: ${errMsg(e)}`); cks.push({ id: "E-0", res: "FAIL", why: errMsg(e) }); exitCode = 1;
} finally {
  try { await cleanup(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  const left = await q<{ n: number }>(`SELECT ((SELECT count(*) FROM "TripSupplierRequest" WHERE "tenantId" LIKE '${TP}%') + (SELECT count(*) FROM "TripSupplier" WHERE "tenantId" LIKE '${TP}%') + (SELECT count(*) FROM "TripSupplierCost" WHERE "tenantId" LIKE '${TP}%') + (SELECT count(*) FROM "TripProduct" WHERE "tenantId" LIKE '${TP}%'))::int AS n`).catch(() => [{ n: -1 }]);
  console.log(`\n  🧹 แถวทดสอบเหลือ ${left[0].n}`);
  try { await (DB.prisma as { $disconnect?: () => Promise<void> } | undefined)?.$disconnect?.(); } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
console.log(`\n${LABEL}: ผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ล้ม ${by("FAIL").length}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL") })}`);
process.exit(exitCode);

// ═══ ฟิกซ์เจอร์ทะเบียน (hoisted) ═══
async function mkSupplier(r: { tenantId: string; unitId: string }): Promise<string> {
  const id = rid("sup"); await pool.query(`INSERT INTO "TripSupplier" (id,"tenantId",name,"partyId","payeeType","sellerRole","vatRegistered",contact,"updatedAt") VALUES ($1,$2,'LEAK-ชื่อ','pty','TH_PERSON','SHOP_AGENT',true,'{"email":"LEAK@x.co"}',now())`, [id, r.tenantId]); return id;
}
async function mkProduct(r: { tenantId: string; unitId: string }, supplierId: string | null): Promise<string> {
  const id = rid("prd"); await pool.query(`INSERT INTO "TripProduct" (id,"tenantId","unitId","productType","sourceKind","supplierId",slug,status,title,body,currency,"updatedAt") VALUES ($1,$2,$3,'TOUR',$4,$5,$6,'DRAFT','{"th":"ท"}','{}','THB',now())`, [id, r.tenantId, r.unitId, supplierId ? "SUPPLIER" : "OWN", supplierId, id.replace(/_/g, "-")]); return id;
}
