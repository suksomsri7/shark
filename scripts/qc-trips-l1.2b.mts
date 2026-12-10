// QC — TRIPS L1.2 รอบ b (b1 จอเรือ · ประเภทเคบิน · กล่องเผยแพร่ · ประวัติเวอร์ชัน + b2 ตัวสร้างผัง) (ภาพ 09 · 09b · ใบ ledger/trips-briefs/L1.2b-current.md) — ชุดสั้นของผู้สร้าง (ระดับเบา · ≤ 30 ข้อ)
// กลุ่ม: P ซอร์ส/บริสุทธิ์ · S ตัวประกอบ VM + บริการ (ฐาน QC · ร้านชั่วคราว) · B เซิร์ฟเวอร์จริง (--base) บนหน้าเว็บจริง
// 🔴 ร้านชั่วคราว slug `trips-l12b-*` ลบใน finally (รวมกรณีล้มกลางทาง) + กวาดค้างตอนเริ่ม · ไม่แตะร้าน seed · ไม่ยิงเครือข่ายออก
// 🔴 ฟิกซ์เจอร์ SQL ตรง (ประกาศ): ร้าน/หน่วย/ผู้ใช้/สมาชิกภาพ/Session · ทริป + แถวเตียง (unitsForVersion ของบริการ) + การจอง/ถือ/โควตา (แบบชุด a2) — เรือ/ประเภท/ผังทำผ่านบริการทั้งหมด
// --shots <dir>: ถ่ายภาพจริงทุกฉากของ b1 + b2 (390/1024/1440 · ไทย + อังกฤษบางฉาก) ก่อนข้อ B ที่แก้ข้อมูล
// b2: ข้อ P-5 (ผังฝั่งเครื่อง) · B-11…B-17 (ลากเคบิน → บันทึกอัตโนมัติ → โหลดใหม่ · STALE สองแท็บ · แม่แบบ · ข้อผิดตรวจผัง · undo/redo · โหมดรายการ/อ่านอย่างเดียว · เก็บตก b1)
// LEAN §2: ไม่มีข้อตรวจขอบเขตไฟล์ฝังในชุด (P-3 เดิมลบแล้ว · ผู้คุมตรวจขอบเขตเอง)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.2b.mts [--base http://127.0.0.1:3242] [--shots <dir>]
import { readFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-l1.2b";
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
const rid = (p: string) => `l12bqc${p}${hex(5)}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ONLY_IDS = (() => { const i = process.argv.indexOf("--ids"); return i > 0 ? String(process.argv[i + 1] ?? "").split(",").filter(Boolean) : []; })(); // ดีบัก: รันเฉพาะข้อ (ข้ออื่น = ข้าม)
const st = async (id: string, name: string, fn: () => unknown) => {
  if (ONLY_IDS.length && !ONLY_IDS.includes(id)) { cks.push({ id, ok: true, skip: true }); return; }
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
const ONLY = argOf("--only"); // ถ่ายเฉพาะฉากที่ชื่อขึ้นต้นตามนี้ (ใช้ดีบัก)
const sha256hex = (s: string) => createHash("sha256").update(s).digest("hex");
const keysOf = (o: unknown, p = ""): string[] => Object.entries(R(o)).flatMap(([k, v]) => (v && typeof v === "object" ? keysOf(v, `${p}${k}.`) : [`${p}${k}`]));

const FILES = {
  va: "src/lib/modules/trips/liveaboard/vessel-actions.ts",
  da: "src/lib/modules/trips/liveaboard/deckplan-actions.ts",
};

// ═══════════════ P · ซอร์ส + บริสุทธิ์ ═══════════════
console.log(`\n===== ${LABEL} · ${new Date().toISOString()} =====\n── P: ซอร์ส + บริสุทธิ์ ──`);
const TRI = (await import("@/lib/modules/trips")) as unknown as Rec;
await st("P-1", "i18n: trips.vessels ไทย/อังกฤษคีย์ตรงกัน · ทุกรหัสผิดของบริการ (VESSEL_ERROR_CODES 29 ตัว) มีหัวข้อ + ทางไปต่อทั้งสองภาษา · ข้อผิดตรวจผัง 7 ชนิด · ไม่มีคำ PUBLISHED/DRAFT/RETIRED บนจอไทย", () => {
  const th = R(JSON.parse(read("src/messages/th/trips.json")).vessels), en = R(JSON.parse(read("src/messages/en/trips.json")).vessels);
  eq(keysOf(th).sort(), keysOf(en).sort(), "คีย์ th/en");
  const codes = TRI.VESSEL_ERROR_CODES as string[];
  eq(codes.length, 29, "จำนวนรหัสของบริการ");
  const miss = codes.filter((c) => [th, en].some((m) => !(typeof R(R(m.err)[c]).title === "string" && typeof R(R(m.err)[c]).next === "string" && String(R(R(m.err)[c]).title).length > 3)));
  eq(miss, [], "รหัสที่ไม่มีข้อความ");
  const iss = ["DUP_CABIN_CODE", "CABIN_NO_BERTHS", "DOUBLE_SELL_PER_BERTH", "BED_KIND_MISMATCH", "OVER_MAX_GUESTS", "CABIN_TYPE_ARCHIVED", "NO_SELLABLE_BERTH"].filter((c) => !R(th.issue)[c] || !R(en.issue)[c]);
  eq(iss, [], "ข้อผิดตรวจผัง");
  const thText = keysOf(th).map((k) => String(k.split(".").reduce<unknown>((o, x) => R(o)[x], th))).join("\n");
  ok(!/PUBLISHED|DRAFT|RETIRED/.test(thText), "ข้อความไทยมีคำ PUBLISHED/DRAFT/RETIRED");
  ok(/เกิน 300/.test(String(R(th.publish).tooMany)) && /เตียงที่เปลี่ยนของทริปนี้จะถูกปิดขายจนกว่าจะย้ายทริป/.test(String(R(th.publish).pinBody)) && /ข้อมูลทริปนี้ไม่ตรงกับผัง — ติดต่อผู้ดูแล/.test(String(R(th.publish).integrity)), "ถ้อยคำตามมติข้อ 2–3");
});
await st("P-2", "server action: \"use server\" · ส่งออกเฉพาะ async function · ทุกตัวผ่าน requireUnit + assertCan ชั้นแรก (ctxOf · แก้ = trips.vessel.edit · เผยแพร่/ย้าย/เลิกใช้ = trips.vessel.publish) และใส่ unitId ของหน้า · ไม่รับ now/opts/tenantId/actorUserId/unitId จากลูกข่าย (mn-9) · import บริการแบบสัมพัทธ์ (ไม่ผ่าน facade · S-8)", () => {
  for (const f of [FILES.va, FILES.da]) {
    const s = read(f);
    ok(/^"use server";/.test(s), `${f} ไม่มี use server`);
    const exp = [...s.matchAll(/^export\s+(async\s+function|function|const|let|class|type)\s+(\w+)/gm)].map((m) => m[1]);
    ok(exp.length >= 7 && exp.every((k) => k === "async function"), `${f} ส่งออก ${fmt(exp)}`);
    const n = (s.match(/^export async function/gm) ?? []).length;
    eq((s.match(/const \{ ctx, unitId, allowed \} = await ctxOf\(unitSlug, "(view|edit|publish)"\);\n  if \(!allowed\) return FORBIDDEN;/g) ?? []).length, n, `${f} ทุกตัวผ่าน ctxOf + assertCan ก่อนเรียกบริการ`);
    ok(/assertCan\(m, \{ module: "trips", action, unitId: unit\.id \}\)/.test(s), `${f} ไม่มี assertCan`);
    ok(/publishVersionAction[^]*?ctxOf\(unitSlug, "publish"\)/.test(s) || !s.includes("publishVersionAction"), `${f} เผยแพร่ต้องตรวจสิทธิ์เผยแพร่`);
    eq((s.match(/, unitId \}\);/g) ?? []).length, n, `${f} ทุกตัวใส่ unitId ของหน้า (ทับท้าย)`);
    const picked = [...s.matchAll(/pick\(input, \[([^\]]*)\]/g)].map((m) => m[1]).join(",") + [...s.matchAll(/const \w+_FIELDS = \[([^\]]*)\]/g)].map((m) => m[1]).join(",");
    ok(!/"(now|opts|tenantId|actorUserId|unitId)"/.test(picked), `${f} รับคีย์ต้องห้าม: ${picked}`);
    // b2 เก็บตก (6): ไฟล์ในโมดูล trips import บริการแบบสัมพัทธ์ (แบบ product-actions) — ห้าม "@/lib/modules/trips" (ข้อ S-8 ของ t0.1 / G-1 ของ a1.1)
    ok(/from "\.\/(vessel|deckplan)";/.test(s) && !/@\/lib\/modules\/trips["/]/.test(s), `${f} ต้อง import บริการแบบสัมพัทธ์ ไม่ผ่าน facade`);
  }
});
const DPP = (await import("@/components/trips/DeckPlanParts")) as unknown as Rec;
const DPUB = (await import("@/components/trips/DeckPlanPublish")) as unknown as Rec;
const VM = (await import("@/app/app/u/[unitSlug]/trips/products/vessels/_vm")) as unknown as Rec;
await st("P-4", "บริสุทธิ์: ป้ายเวอร์ชัน (ใช้อยู่วันนี้ = วันเริ่มล่าสุด ≤ วันนี้ · หลังวันนี้ = รอเริ่ม · ก่อนหน้า = ใช้ก่อนหน้า · ร่าง · เลิกใช้) · อ่านรายงานผลกระทบ (เกิน 300 = REPOINT_TOO_MANY {total}) · ช่วงรหัสเตียง", () => {
  const vv = VM.versionsVM as AnyFn;
  const V = (id: string, version: number, status: string, effectiveFrom: string | null) => ({ id, version, status, effectiveFrom, basedOnVersionId: null, berthCount: 10, sellableBerthCount: 10, publishedAt: null, revision: 1 });
  const out = A(vv([V("a", 1, "RETIRED", "2026-01-01"), V("b", 2, "PUBLISHED", "2026-02-01"), V("c", 3, "PUBLISHED", "2026-12-10"), V("d", 4, "PUBLISHED", "2027-05-01"), V("e", 5, "DRAFT", null)], "2026-12-10"));
  eq(out.map((x) => [x.version, x.label]), [[5, "draft"], [4, "pending"], [3, "inUse"], [2, "past"], [1, "retired"]], "ป้าย");
  const im = R((DPUB.impactOf as AnyFn)({ before: { departures: 6, bookings: 41 }, after: { departures: 12, bookings: 3 }, departures: [{ departureId: "d1", localDate: "2027-02-07", fromVersionId: "v1", action: "PIN", reason: "IMPACT", affected: [{ berthKey: "k", cabinCode: "C8", status: "SOLD", kind: "REMOVED", changed: [], bookingNo: "TR-1" }] }], warnings: [{ code: "REPOINT_TOO_MANY", total: 348, max: 300 }] }, "tok"));
  eq([R(im.before).bookings, A(im.entries).length, R(A(im.entries)[0]).action, A(R(A(im.entries)[0]).affected)[0]?.bookingNo, im.tooMany, im.token], [41, 1, "PIN", "TR-1", 348, "tok"], "รายงาน");
  const cr = DPP.codeRange as AnyFn;
  eq([cr(["1", "2"]), cr(["2", "1", "3"]), cr(["1", "3"]), cr(["1"])], ["1–2", "1–3", "1 3", "1"], "ช่วงรหัส");
});

const DOC = (await import("@/components/trips/DeckPlanDoc")) as unknown as Rec;
await st("P-5", "ผังฝั่งเครื่อง (b2): VM → เอกสาร → อินพุต saveDraft (แถวเดิม id+กุญแจ · แถวใหม่ tempId ไม่มีกุญแจ · ลำดับ GRID ตามตำแหน่ง) · จับคู่แถวใหม่หลังบันทึก (ดาดฟ้า/รหัสเคบิน/รหัสเตียง) · วางทับ/นอกตาราง = ไม่ได้ · รหัสซ้ำ = ไม่ยิงคำขอ", () => {
  const vm = {
    decks: [{ id: "d1", name: { th: "หลัก", en: "Main" }, sortOrder: 0, canvas: { mode: "GRID", cols: 4, rows: 1 }, areas: [], backgroundFileId: null }],
    cabins: [{ id: "c1", deckId: "d1", cabinKey: "k1", code: "C1", cabinTypeId: "t", bedType: "TWIN", sellPerBerth: false, sortOrder: 0, layout: { x: 2, y: 0, w: 2, h: 1 } }],
    berths: [{ id: "b1", cabinId: "c1", berthKey: "bk1", sortKey: "000|0000|00", code: "1", sortOrder: 0, bedKind: "SINGLE", sellable: true }],
  };
  const doc0 = R((DOC.docOf as AnyFn)(vm));
  const add = R((DOC.addCabin as AnyFn)(doc0, "d1", "t"));
  const doc1 = R(add.doc);
  const nc = A(doc1.cabins).find((c) => c.ref === add.ref)!;
  eq([nc.code, R(nc.layout).x, R(nc.layout).y, A(doc1.berths).filter((b) => b.cabin === add.ref).length], ["C2", 0, 0, 2], "เคบินใหม่ในช่องว่างแรก");
  const pl = R((DOC.payloadOf as AnyFn)(doc1));
  const pc = A(pl.cabins);
  eq(pc.map((c) => [c.code, c.sortOrder, "id" in c, "cabinKey" in c, "tempId" in c]), [["C2", 0, false, false, true], ["C1", 1, true, true, false]], "อินพุต saveDraft");
  ok(A(pl.berths).filter((b) => "tempId" in b).every((b) => !("berthKey" in b) && !("sortKey" in b)), "เตียงใหม่ต้องไม่มีกุญแจ");
  const after = { ...vm, cabins: [...vm.cabins, { id: "c2", deckId: "d1", cabinKey: "k2", code: "C2", cabinTypeId: "t", bedType: "TWIN_OR_DOUBLE", sellPerBerth: false, sortOrder: 0, layout: { x: 0, y: 0, w: 2, h: 1 } }], berths: [...vm.berths, { id: "b2", cabinId: "c2", berthKey: "bk2", sortKey: "s", code: "1", sortOrder: 0, bedKind: "SINGLE", sellable: true }, { id: "b3", cabinId: "c2", berthKey: "bk3", sortKey: "s", code: "2", sortOrder: 1, bedKind: "SINGLE", sellable: true }] };
  const m = (DOC.refMapOf as AnyFn)(doc1, after) as Map<string, Rec>;
  const mapped = R((DOC.applyRefMap as AnyFn)(doc1, m));
  eq([A(mapped.cabins).map((c) => [c.ref, c.cabinKey]).sort(), A(mapped.berths).map((b) => b.berthKey).sort()], [[["c1", "k1"], ["c2", "k2"]], ["bk1", "bk2", "bk3"]], "จับคู่แถวใหม่");
  const fitsF = DOC.fits as AnyFn;
  eq([fitsF(mapped, "d1", { x: 1, y: 0, w: 2, h: 1 }, "c1"), fitsF(mapped, "d1", { x: 3, y: 0, w: 2, h: 1 }, "c1"), fitsF(mapped, "d1", { x: 0, y: 1, w: 2, h: 1 }, "c1")], [false, false, true], "วางทับ/นอกตาราง/แถวถัดไป");
  const dup = R((DOC.patchCabin as AnyFn)(mapped, "c2", { code: "C1" }));
  eq(A((DOC.localBlocks as AnyFn)(dup)).map((b) => [b.kind, b.code]), [["codeDup", "C1"]], "รหัสซ้ำ");
});

// ═══════════════ ฟิกซ์เจอร์ ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await pool.query<T>(sql, p)).rows;
const SLUG = "trips-l12b-", EMAIL = "trips-l12b-";
const tenantIds: string[] = [];
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string) => { if (!colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [t])); return colCache.get(t)!; };
const conDef = async (table: string, name: string): Promise<string | null> => (await q<{ def: string }>(`SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace WHERE n.nspname = current_schema() AND t.relname = $1 AND c.conname = $2`, [table, name]))[0]?.def ?? null;
async function ins(table: string, vals: Rec): Promise<string> {
  const c0 = await cols(table); const names = new Set(c0.map((c) => c.column_name)); const v: Rec = {};
  for (const [k, x] of Object.entries(vals)) if (names.has(k)) v[k] = x;
  for (const c of c0) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (t === "text" || t.startsWith("character")) { const d = await conDef(table, `${table}_${c.column_name}_check`); v[c.column_name] = (d && [...d.matchAll(/'((?:[^']|'')*)'::/g)].map((m) => m[1])[0]) || `qc${hex(3)}`; continue; }
    v[c.column_name] = ["integer", "bigint", "numeric", "double precision", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? {} : t.startsWith("timestamp") ? new Date() : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const k = Object.keys(v);
  await pool.query(`INSERT INTO "${table}" (${k.map((x) => `"${x}"`).join(",")}) VALUES (${k.map((_, i) => `$${i + 1}`).join(",")})`, k.map((x) => { const y = v[x]; const json = /json/.test(c0.find((c) => c.column_name === x)?.data_type ?? ""); return y !== null && typeof y === "object" && !(y instanceof Date) && (json || !Array.isArray(y)) ? JSON.stringify(y) : y; }));
  return String(v.id ?? "");
}
async function cleanup() {
  const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
  const orphan = (await q<{ t: string }>(`SELECT DISTINCT "tenantId" AS t FROM "Vessel" WHERE "tenantId" LIKE 'l12bqcta%'`)).map((r) => r.t);
  const tids = [...new Set([...tenantIds, ...stale, ...orphan])];
  if (tids.length) {
    // ผังที่เผยแพร่แล้วมีตัวกันลบ ⇒ ลบในธุรกรรมที่เปิด shark.ledger_purge (แบบชุด a2)
    const c = await pool.connect();
    try {
      await c.query("BEGIN"); await c.query("SET LOCAL shark.ledger_purge = 'on'"); await c.query("SET LOCAL lock_timeout = '20s'");
      for (const t of ["TripUnit", "TripBookingItem", "TripHold", "TripBooking", "AgentAllotment", "TripDeparture", "VesselBerth", "VesselCabin", "VesselDeck", "VesselDeckPlanVersion", "VesselCabinProfile", "VesselCabinType", "Vessel"]) await c.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]);
      await c.query("COMMIT");
    } catch (e) { await c.query("ROLLBACK").catch(() => undefined); console.log(`  ⚠️ ล้างผัง: ${errMsg(e)}`); } finally { c.release(); }
    const tables = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
    let pending = tables;
    for (let i = 0; i < 14 && pending.length; i++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
    if (pending.length) console.log(`  ⚠️ ลบไม่หมด: ${pending.join(", ")}`);
    await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]).catch((e: unknown) => console.log(`  ⚠️ ลบร้าน: ${errMsg(e)}`));
  }
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Membership", "Session"]) await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]).catch(() => undefined); await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]).catch(() => undefined); }
}

let exit = 1;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let BR: any = null;
try {
  await cleanup();
  console.log("\n── S: VM + บริการ (ร้านชั่วคราว) ──");
  const fn = (m: Rec, n: string) => { const f = m[n]; if (typeof f !== "function") throw new AssertFail(`ไม่มี ${n}`); return f as AnyFn; };
  const call = async (n: string, c: Rec, input: Rec): Promise<Rec> => R(await fn(TRI, n)(c, input));
  const must = async (n: string, c: Rec, input: Rec): Promise<Rec> => { const r = await call(n, c, input); if (r.ok !== true) throw new AssertFail(`${n} ${fmt(r)}`); return r; };
  const ymd = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  const today = ymd(new Date());
  const addD = (s: string, n: number) => new Date(Date.parse(`${s}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  const idem = (t: string) => `l12bqc-${t}-${hex(8)}`;

  const tA = rid("ta"), U1 = rid("u1"), U2 = rid("u2"), SA = `${SLUG}${STAMP}`;
  await ins("Tenant", { id: tA, name: "อันดามันไดฟ์", slug: SA, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(tA);
  await ins("BusinessUnit", { id: U1, tenantId: tA, type: "TRIPS", status: "ACTIVE", name: "อันดามันไดฟ์", slug: `${SLUG}u1-${STAMP}`, settings: { timezone: "Asia/Bangkok" }, updatedAt: new Date() });
  await ins("BusinessUnit", { id: U2, tenantId: tA, type: "TRIPS", status: "ACTIVE", name: "ร้านใหม่", slug: `${SLUG}u2-${STAMP}`, settings: { timezone: "Asia/Bangkok" }, updatedAt: new Date() });
  const USR: Record<string, string> = {};
  const mkUser = async (k: string, role: string, perms: Rec, name: string) => {
    const id = rid(`us${k}`); USR[k] = id;
    await ins("User", { id, email: `${EMAIL}${k}-${STAMP}@qc.invalid`, name, updatedAt: new Date() });
    await ins("Membership", { id: rid("mb"), userId: id, tenantId: tA, role, unitAccess: ["*"], permissions: perms, acceptedAt: new Date(), updatedAt: new Date() });
  };
  await mkUser("own", "OWNER", {}, "สมชาย");
  await mkUser("vw", "STAFF", { "trips.product.view": true }, "ผู้ดู");
  const own = { tenantId: tA, actorUserId: USR.own! }, vw = { tenantId: tA, actorUserId: USR.vw! };

  // ── ประเภท (บริการ) ──
  const typ = async (vesselId: string | null, code: string, th: string, en: string, price: number | null, sort: number, desc?: [string, string]) =>
    String((await must("createCabinType", own, { unitId: U1, vesselId, code, name: { th, en }, ...(desc ? { description: { th: desc[0], en: desc[1] } } : {}), basePriceMinor: price, sortOrder: sort })).id);
  const DLX = await typ(null, "DLX", "ดีลักซ์", "Deluxe", 3_290_000, 1, ["เตียงคู่หรือเตียงเดี่ยว 2 · ห้องน้ำในตัว", "Double or twin · en-suite"]);
  const STD = await typ(null, "STD", "สแตนดาร์ด", "Standard", 2_790_000, 2, ["เตียงสองชั้น · ขายแยกเตียงได้", "Bunk · sold per berth"]);
  const DRM = await typ(null, "DRM", "ห้องรวม 4 เตียง", "4-berth dorm", 1_990_000, 9);
  const drmRow = A((await must("listCabinTypes", own, { unitId: U1 })).items).find((x) => x.id === DRM)!;
  await must("setCabinTypeStatus", own, { unitId: U1, cabinTypeId: DRM, status: "ARCHIVED", expectedUpdatedAt: drmRow.updatedAt });

  // ── เรือ (บริการ) ──
  type Ves = { id: string; v1: string; v2: string | null; code: string };
  const vmOf = async (vesselId: string, versionId: string) => must("loadDeckPlanVM", own, { unitId: U1, vesselId, versionId });
  const payloadOf = DPP.planPayloadOf as (vm: Rec) => { decks: Rec[]; cabins: Rec[]; berths: Rec[] };
  const editDraft = async (vesselId: string, versionId: string, edit: (p: { decks: Rec[]; cabins: Rec[]; berths: Rec[] }) => void, extra: Rec = {}) => {
    const vm = await vmOf(vesselId, versionId);
    const p = payloadOf(vm); edit(p);
    return must("saveDraft", own, { unitId: U1, versionId, expectedRevision: R(vm.version).revision, idempotencyKey: idem("save"), plan: p, ...extra });
  };
  const publish = async (versionId: string, eff: string, o: Rec = {}) => { const vm = R((await q(`SELECT revision FROM "VesselDeckPlanVersion" WHERE id = $1`, [versionId]))[0]); return must("publishVersion", own, { unitId: U1, versionId, expectedRevision: Number(vm.revision), idempotencyKey: idem("pub"), effectiveFrom: eff, ...o }); };
  const mkVessel = async (code: string, th: string, en: string, o: { max: number; lic?: number; ton?: number; len?: number; port?: string; cabins?: 6 | 8 | 10 | 12; type?: string; dlx4?: boolean; resource?: Rec }): Promise<Ves> => {
    const c = await must("createVessel", own, { unitId: U1, code, name: { th, en }, maxGuests: o.max, ...(o.lic ? { licenceCapacity: o.lic } : {}), ...(o.ton ? { grossTonnage: o.ton } : {}), ...(o.len ? { lengthM: o.len } : {}), ...(o.port ? { homePort: o.port } : {}), ...(o.resource ? { resource: o.resource } : {}) });
    const id = String(c.id), v1 = String(c.draftVersionId);
    if (!o.cabins) return { id, v1, v2: null, code };
    await must("applyTemplate", own, { unitId: U1, versionId: v1, expectedRevision: 0, idempotencyKey: idem("tpl"), template: o.cabins, cabinTypeId: o.type ?? STD });
    if (o.dlx4) await editDraft(id, v1, (p) => { for (const cb of p.cabins) if (["C1", "C2", "C3", "C4"].includes(String(cb.code))) cb.cabinTypeId = DLX; });
    await publish(v1, today);
    return { id, v1, v2: null, code };
  };
  const openDraft = async (v: Ves) => { v.v2 = String((await must("openDraft", own, { unitId: U1, vesselId: v.id })).versionId); return v.v2; };

  // ── ทริป + แถวเตียง (SQL · แบบ a2 · unitsForVersion ของบริการ) ──
  const UFV = fn(TRI, "unitsForVersion");
  type Dep = { id: string; bookingNo: string | null };
  const planRows = async (versionId: string) => ({
    decks: [],
    cabins: await q(`SELECT id, "deckId", "cabinKey", code, "cabinTypeId", "bedType", "sellPerBerth", "sortOrder" FROM "VesselCabin" WHERE "versionId" = $1`, [versionId]),
    berths: await q(`SELECT b.id, b."cabinId", b."berthKey", b.code, b."sortOrder", b."sortKey", b."bedKind", b.sellable, c.code AS cc FROM "VesselBerth" b JOIN "VesselCabin" c ON c.id = b."cabinId" WHERE b."versionId" = $1`, [versionId]),
  });
  async function mkDep(v: Ves, versionId: string, date: string, stMap: Record<string, string> = {}): Promise<Dep> {
    const rows = await planRows(versionId);
    const us = A(UFV(rows)).map((x) => ({ id: String(x.id), berthId: String(x.berthId), cabinId: String(x.cabinId), sortKey: String(x.sortKey), status: String(x.status), holdId: null as string | null, bookingItemId: null as string | null, allotmentId: null as string | null }));
    const path = new Map(A(rows.berths).map((b) => [String(b.id), `${b.cc}/${b.code}`]));
    const id = rid("dep"); const productId = rid("prd");
    let bookingNo: string | null = null; let bkId: string | null = null;
    for (const [p0, want] of Object.entries(stMap)) {
      const x = us.find((u) => path.get(u.berthId) === p0); if (!x) throw new AssertFail(`ฟิกซ์เจอร์: ไม่มีเตียง ${p0}`);
      if (want === "SOLD") {
        if (!bkId) { bkId = rid("bk"); bookingNo = `TR-2570-${String(Math.floor(Math.random() * 9000) + 1000)}`; await ins("TripBooking", { id: bkId, tenantId: tA, unitId: U1, code: bookingNo, publicTokenHash: hex(16), status: "CONFIRMED", productId, departureId: id, travelDate: date, channel: "COUNTER", collectMode: "SHOP", payMethod: "PAY_LATER", contactRoute: "DIRECT", currency: "THB", accountingState: "NONE", policySnapshot: { booker: { name: "QC" } }, updatedAt: new Date() }); }
        const itemId = rid("bi");
        await ins("TripBookingItem", { id: itemId, tenantId: tA, unitId: U1, bookingId: bkId, departureId: id, kind: "BERTH", tripUnitId: x.id, qty: 1, unitPriceMinor: 0, amountMinor: 0, amountSatang: 0, vatSatang: 0, taxKind: "NONE", priceSource: "QC", active: true, updatedAt: new Date() });
        x.status = "SOLD"; x.bookingItemId = itemId;
      } else if (want === "HELD") {
        const hid = rid("hd");
        await ins("TripHold", { id: hid, tenantId: tA, unitId: U1, departureId: id, channel: "COUNTER", qtyPublic: 1, unitIds: [x.id], purpose: "SHOP_CONFIRM", capKeyHash: hex(8), requestHash: hex(8), idempotencyKey: `qc-${hex(8)}`, status: "ACTIVE", expiresAt: new Date(Date.now() + 2 * 86_400_000), updatedAt: new Date() });
        x.status = "HELD"; x.holdId = hid;
      } else if (want === "ALLOTTED") {
        const al = rid("al");
        await ins("AgentAllotment", { id: al, tenantId: tA, agentAccountId: rid("ag"), productKind: "TRIP", slotId: id, unitId: U1, productId, slotDate: date, qty: 10, releaseAt: new Date(Date.now() + 30 * 86_400_000), updatedAt: new Date() });
        x.status = "ALLOTTED"; x.allotmentId = al;
      }
    }
    const cnt = (s: string) => us.filter((x) => x.status === s).length;
    const startsAt = new Date(`${date}T01:00:00Z`);
    await ins("TripDeparture", { id, tenantId: tA, unitId: U1, productId, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 3 * 86_400_000), status: "OPEN", capacity: us.filter((x) => x.status !== "BLOCKED").length, sold: cnt("SOLD"), held: cnt("HELD"), reserved: cnt("ALLOTTED"), vesselId: v.id, deckPlanVersionId: versionId, updatedAt: new Date() });
    await pool.query(`INSERT INTO "TripUnit" (id, "tenantId", "unitId", "departureId", "berthId", "cabinId", "sortKey", status, "holdId", "bookingItemId", "allotmentId", version, "updatedAt")
      SELECT x.id, $1, $2, $3, x.b, x.c, x.s, x.st, x.h, x.bi, x.al, 0, now() FROM unnest($4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::text[], $10::text[], $11::text[]) AS x(id, b, c, s, st, h, bi, al)`,
      [tA, U1, id, us.map((r) => r.id), us.map((r) => r.berthId), us.map((r) => r.cabinId), us.map((r) => r.sortKey), us.map((r) => r.status), us.map((r) => r.holdId), us.map((r) => r.bookingItemId), us.map((r) => r.allotmentId)]);
    return { id, bookingNo };
  }
  async function mkDepsBulk(v: Ves, versionId: string, dates: string[]): Promise<void> {
    const rows = await planRows(versionId);
    const ids = dates.map(() => rid("dep"));
    const per = A(UFV(rows)).length;
    await pool.query(`INSERT INTO "TripDeparture" (id, "tenantId", "unitId", "productId", "localDate", "startsAt", "endsAt", status, capacity, sold, held, reserved, "vesselId", "deckPlanVersionId", version, "updatedAt")
      SELECT x.id, $1, $2, $3, x.d::date, (x.d || 'T01:00:00Z')::timestamp, (x.d || 'T01:00:00Z')::timestamp + interval '3 days', 'OPEN', $4, 0, 0, 0, $5, $6, 0, now() FROM unnest($7::text[], $8::text[]) AS x(id, d)`, [tA, U1, rid("prd"), per, v.id, versionId, ids, dates]);
    const all: Rec[] = ids.flatMap((d) => A(UFV(rows)).map((x) => ({ ...x, d })));
    await pool.query(`INSERT INTO "TripUnit" (id, "tenantId", "unitId", "departureId", "berthId", "cabinId", "sortKey", status, version, "updatedAt")
      SELECT x.id, $1, $2, x.d, x.b, x.c, x.s, x.st, 0, now() FROM unnest($3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[]) AS x(id, d, b, c, s, st)`,
      [tA, U1, all.map((r) => String(r.id)), all.map((r) => String(r.d)), all.map((r) => String(r.berthId)), all.map((r) => String(r.cabinId)), all.map((r) => String(r.sortKey)), all.map((r) => String(r.status))]);
  }

  // ── ผังร่างของแต่ละแบบ ──
  const addCabins = (codes: string[], typeId: string, at: (i: number) => { x: number; y: number }) => (p: { decks: Rec[]; cabins: Rec[]; berths: Rec[] }) => {
    const deckId = String(p.decks[0]!.id);
    codes.forEach((code, i) => {
      const tmp = `qc-${code}`;
      p.cabins.push({ tempId: tmp, deckId, code, cabinTypeId: typeId, bedType: "TWIN_OR_DOUBLE", sellPerBerth: false, sortOrder: 50 + i, layout: { ...at(i), w: 2, h: 1 } });
      for (let b = 0; b < 2; b++) p.berths.push({ tempId: `${tmp}-b${b}`, cabinId: tmp, code: String(b + 1), sortOrder: b, bedKind: "SINGLE", sellable: true });
    });
    const d0 = p.decks[0]!; const cv = R(d0.canvas); d0.canvas = { ...cv, rows: Math.max(Number(cv.rows), 1 + Math.max(...codes.map((_, i) => at(i).y))) };
  };
  const ttEdit = (p: { decks: Rec[]; cabins: Rec[]; berths: Rec[] }) => {
    const c8 = p.cabins.find((c) => c.code === "C8")!; p.cabins = p.cabins.filter((c) => c !== c8); p.berths = p.berths.filter((b) => b.cabinId !== c8.id);
    const c3 = p.cabins.find((c) => c.code === "C3")!; c3.bedType = "DOUBLE"; for (const b of p.berths.filter((x) => x.cabinId === c3.id)) b.bedKind = "DOUBLE_HALF";
  };
  const EFF_AE = addD(today, 142), EFF_TT = addD(today, 53);
  const DEP = { ae: [] as Dep[], tt: {} as Record<string, Dep> };

  // MV อันดามัน เอ็กซ์พลอเรอร์: v1 ใช้อยู่ (10 เคบิน · D1–D4 ดีลักซ์) · ร่าง v2 เพิ่ม 2 เคบินมาสเตอร์ · ทริปก่อน/หลังวันเริ่มร่าง
  const resAE = await ins("TripResource", { id: rid("rs"), tenantId: tA, unitId: U1, kind: "BOAT", name: "MV อันดามัน เอ็กซ์พลอเรอร์", active: true, updatedAt: new Date() });
  await ins("TripResource", { id: rid("rs"), tenantId: tA, unitId: U1, kind: "BOAT", name: "เรือเร็ว 2", active: false, updatedAt: new Date() });
  await ins("TripResource", { id: rid("rs"), tenantId: tA, unitId: U1, kind: "BOAT", name: "เรือหางยาว", active: true, updatedAt: new Date() });
  const AE = await mkVessel("MV-AE", "MV อันดามัน เอ็กซ์พลอเรอร์", "MV Andaman Explorer", { max: 24, lic: 26, ton: 180, len: 32.5, port: "ท่าเรือทับละมุ พังงา", cabins: 10, dlx4: true, resource: { mode: "LINK", resourceId: resAE } });
  const MST = await typ(AE.id, "MST", "มาสเตอร์", "Master", 3_890_000, 0, ["เตียงคู่ · วิวหัวเรือ", "Double · bow view"]);
  await openDraft(AE);
  await editDraft(AE.id, AE.v2!, addCabins(["M1", "M2"], MST, (i) => ({ x: 8 + i * 2, y: 1 })), { effectiveFrom: EFF_AE, note: "เพิ่มมาสเตอร์ 2 ห้อง หลังขึ้นคาน" });
  for (const [i, d] of [3, 17, 31].entries()) DEP.ae.push(await mkDep(AE, AE.v1, addD(today, d), { [`C${5 + i}/1`]: "SOLD", [`C${5 + i}/2`]: "SOLD" }));
  for (const d of [150, 164]) DEP.ae.push(await mkDep(AE, AE.v1, addD(EFF_AE, d - 142)));
  // MV ทะเลใต้ (และสำเนาต่อขนาดจอ): v1 8 เคบิน · ร่าง v2 C8 หาย + C3 เป็นเตียงคู่ · 3 ทริปกระทบ (ขาย C8 · ถือ C3 · โควตา C8) + 3 ทริปย้ายได้ + 2 ทริปก่อนวันเริ่ม
  const mkTT = async (code: string, th: string) => {
    const v = await mkVessel(code, th, `${code} Thale Tai`, { max: 16, cabins: 8 });
    await openDraft(v);
    await editDraft(v.id, v.v2!, ttEdit, { effectiveFrom: EFF_TT, note: "C8 เป็นห้องเก็บอุปกรณ์ · C3 เปลี่ยนเป็นเตียงคู่" });
    const deps: Record<string, Dep> = {};
    deps.b1 = await mkDep(v, v.v1, addD(today, 6), { "C1/1": "SOLD", "C1/2": "SOLD" });
    deps.b2 = await mkDep(v, v.v1, addD(today, 20), { "C2/1": "SOLD" });
    deps.sold = await mkDep(v, v.v1, addD(EFF_TT, 6), { "C8/1": "SOLD", "C8/2": "SOLD", "C1/1": "SOLD" });
    deps.held = await mkDep(v, v.v1, addD(EFF_TT, 20), { "C3/1": "HELD" });
    deps.allot = await mkDep(v, v.v1, addD(EFF_TT, 34), { "C8/1": "ALLOTTED" });
    for (const d of [13, 27, 41]) deps[`f${d}`] = await mkDep(v, v.v1, addD(EFF_TT, d));
    return { v, deps };
  };
  const TT = await mkTT("MV-TT", "MV ทะเลใต้");
  DEP.tt = TT.deps;
  // MV ซีสตาร์: เก็บแล้ว + ร่างค้าง · MV ลันตา ควีน: เรือใหม่ ผังว่าง
  const SS = await mkVessel("MV-SS", "MV ซีสตาร์", "MV Sea Star", { max: 12, cabins: 6 });
  await openDraft(SS);
  const ssRow = R((await q(`SELECT to_char("updatedAt", 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS ua FROM "Vessel" WHERE id = $1`, [SS.id]))[0]);
  await must("setVesselStatus", own, { unitId: U1, vesselId: SS.id, status: "ARCHIVED", expectedUpdatedAt: ssRow.ua });
  const LQ = await mkVessel("MV-LQ", "MV ลันตา ควีน", "MV Lanta Queen", { max: 16 });
  const unitSlugOf = async (u: string) => String((await q<{ slug: string }>(`SELECT slug FROM "BusinessUnit" WHERE id = $1`, [u]))[0]!.slug);
  const S1 = await unitSlugOf(U1), S2 = await unitSlugOf(U2);
  const pg0 = { ctx: own, unitId: U1, unitSlug: S1, today, canEdit: true, canPublish: true, canResourceEdit: true };

  await st("S-1", "ตัวประกอบหน้า: loadVesselCards = 4 ลำ (3 ใช้งาน + 1 เก็บแล้ว) · MV-AE ใช้อยู่ v1 (20 เตียง) + ร่าง v2 (24 เตียง · วันเริ่มตามร่าง) · ผูก เรือ/รถ/ไกด์ · ทริปค้าง 0 · loadBoatOptions: ผูกแล้วบอกลำที่ผูก · ปิดใช้ = active false", async () => {
    const cards = A(await fn(VM, "loadVesselCards")(pg0));
    eq(cards.map((c) => [c.code, c.status]).sort(), [["MV-AE", "ACTIVE"], ["MV-LQ", "ACTIVE"], ["MV-SS", "ARCHIVED"], ["MV-TT", "ACTIVE"]], "เรือ");
    const ae = cards.find((c) => c.code === "MV-AE")!;
    eq(A(ae.versions).map((x) => [x.version, x.label, x.berths, x.eff]), [[2, "draft", 24, EFF_AE], [1, "inUse", 20, today]], "เวอร์ชัน MV-AE");
    eq([ae.resourceId, ae.stale], [resAE, 0], "ผูก/ค้าง");
    const boats = A(await fn(VM, "loadBoatOptions")(pg0, cards));
    eq(boats.map((b) => [b.name, b.active, R(b.takenBy).code ?? null]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))), [["MV อันดามัน เอ็กซ์พลอเรอร์", true, "MV-AE"], ["เรือหางยาว", true, null], ["เรือเร็ว 2", false, null]].sort((a, b) => String(a[0]).localeCompare(String(b[0]))), "ตัวเลือกผูก");
  });
  await st("S-2", "ผังส่งกลับจาก VM (planPayloadOf) — saveDraft รับทั้งผังเดิมทุกแถว + วันเริ่ม/บันทึกสั้น: revision +1 · id/กุญแจ/จำนวนแถวไม่เปลี่ยน · ไม่มีข้อผิดบันทึก (ทางเดียวกับกล่องเผยแพร่)", async () => {
    const before = await vmOf(AE.id, AE.v2!);
    const r = await must("saveDraft", own, { unitId: U1, versionId: AE.v2, expectedRevision: R(before.version).revision, idempotencyKey: idem("rt"), plan: payloadOf(before), effectiveFrom: EFF_AE, note: "เพิ่มมาสเตอร์ 2 ห้อง หลังขึ้นคาน" });
    const after = await vmOf(AE.id, AE.v2!);
    eq([r.revision, A(after.berths).map((b) => b.berthKey).sort(), A(after.cabins).length, R(after.version).note], [Number(R(before.version).revision) + 1, A(before.berths).map((b) => b.berthKey).sort(), A(before.cabins).length, "เพิ่มมาสเตอร์ 2 ห้อง หลังขึ้นคาน"], "หลังบันทึก");
  });
  await st("S-3", "การใช้ประเภทในผัง (loadTypeUsage): DLX = MV-AE 4 เคบินในผังใช้อยู่ + ร่าง · STD = MV-AE 6 + MV-TT 8 + MV-SS (เก็บแล้ว) · MST = เฉพาะร่าง MV-AE 2 เคบิน (M1 M2)", async () => {
    const cards = A(await fn(VM, "loadVesselCards")(pg0));
    const u = R(await fn(VM, "loadTypeUsage")(pg0, cards));
    const plans = (id: string) => A(R(u[id]).plans).map((x) => [x.code, x.n]).sort();
    eq(plans(DLX), [["MV-AE", 4]], "DLX");
    eq(plans(STD), [["MV-AE", 6], ["MV-SS", 6], ["MV-TT", 8]], "STD");
    eq([plans(MST), A(R(u[MST]).drafts).map((x) => [x.code, x.n, x.codes])], [[], [["MV-AE", 2, ["M1", "M2"]]]], "MST");
  });
  await st("S-4", "สิทธิ์ (บริการตัดสิน · จอซ่อนตาม VM): ผู้ดู (trips.product.view) อ่านรายการ/ผังได้ · VM canEdit=false canPublish=false · สร้างเรือ/เผยแพร่/ย้ายทริป/เลิกใช้ ⇒ FORBIDDEN · ทุกรหัสที่ได้มีข้อความ", async () => {
    const l = await call("listVessels", vw, { unitId: U1 }); ok(l.ok === true, fmt(l));
    const v = await call("loadDeckPlanVM", vw, { unitId: U1, vesselId: AE.id }); eq([v.ok, v.canEdit, v.canPublish], [true, false, false], "VM ผู้ดู");
    const rs = [await call("createVessel", vw, { unitId: U1, code: "MV-X", name: { th: "x", en: "x" }, maxGuests: 2 }), await call("publishVersion", vw, { unitId: U1, versionId: AE.v2, expectedRevision: 0, idempotencyKey: idem("x"), effectiveFrom: EFF_AE }), await call("repointDepartures", vw, { unitId: U1, vesselId: AE.id }), await call("retireVersion", vw, { unitId: U1, versionId: AE.v1, idempotencyKey: idem("x") })];
    eq(rs.map((r) => r.code), ["FORBIDDEN", "FORBIDDEN", "FORBIDDEN", "FORBIDDEN"], "ผลผู้ดู");
  });

  // ── b2: เรือสำหรับตัวสร้างผัง (ไม่ปนกับฉาก/ข้อ b1) — ทุกลำแม่แบบ 8 เคบิน (STD) เผยแพร่ v1 + ร่าง v2 (คัดลอก) · NW = เรือใหม่ผังว่าง ──
  const mkDraft8 = async (code: string, th: string) => { const v = await mkVessel(code, th, `${code} QC`, { max: 16, cabins: 8 }); await openDraft(v); return v; };
  const DR = await mkDraft8("MV-DR", "MV ลากวาง"), ST = await mkDraft8("MV-ST", "MV สองแท็บ"), SH = await mkDraft8("MV-SH", "MV ภาพฉาก"), IS = await mkDraft8("MV-IS", "MV ข้อผิด");
  await editDraft(IS.id, IS.v2!, (p) => {
    const by = (c: string) => p.cabins.find((x) => x.code === c)!;
    p.berths = p.berths.filter((b) => b.cabinId !== by("C2").id);
    const c3 = by("C3"); c3.bedType = "DOUBLE"; c3.sellPerBerth = true; for (const b of p.berths.filter((x) => x.cabinId === c3.id)) b.bedKind = "DOUBLE_HALF";
    by("C4").cabinTypeId = DRM;
  });
  const NW = await mkVessel("MV-NW", "MV เรือใหม่", "MV New Boat", { max: 16 });
  // รอบแก้ b: ลบ→undo · ออกด้วยลิงก์ในแอป · ลากค้างข้ามจังหวะบันทึก · ทิ้งร่างขณะบันทึก
  const TC = await mkDraft8("MV-TC", "MV นิ้วลาก");
  const UN = await mkDraft8("MV-UN", "MV ย้อนลบ"), NV = await mkDraft8("MV-NV", "MV ออกหน้า"), DG = await mkDraft8("MV-DG", "MV ลากค้าง"), DC = await mkDraft8("MV-DC", "MV ทิ้งร่าง");
  const revOf = async (versionId: string) => R((await q(`SELECT revision, "lastIdemKey" k FROM "VesselDeckPlanVersion" WHERE id = $1`, [versionId]))[0]);
  const untilRev = async (versionId: string, gt: number, ms = 25_000) => { const t0 = Date.now(); for (;;) { const r = Number((await revOf(versionId)).revision); if (r > gt) return r; if (Date.now() - t0 > ms) throw new AssertFail(`รอบันทึกอัตโนมัติเกิน ${ms} ms (revision ยัง ${r})`); await sleep(250); } };
  const layOf = async (versionId: string, code: string) => R(R((await q(`SELECT layout FROM "VesselCabin" WHERE "versionId" = $1 AND code = $2`, [versionId, code]))[0]).layout);

  // ═══════════════ B · เซิร์ฟเวอร์จริง ═══════════════
  console.log("\n── B: เซิร์ฟเวอร์จริง (--base) ──");
  const skipNoBase = () => { if (!BASE) throw new SkipErr("ไม่มี --base"); };
  const sess = async (k: string, loc = "th") => {
    const token = `l12bqc${randomBytes(24).toString("base64url")}`;
    await ins("Session", { id: rid("se"), userId: USR[k], tokenHash: sha256hex(token), userAgent: "l12bqc", idleExpiresAt: new Date(Date.now() + 2 * 3_600_000), expiresAt: new Date(Date.now() + 2 * 3_600_000) });
    return `shark_session=${token}; shark_tenant=${tA}; LOCALE=${loc}`;
  };
  const exe = (() => { const d = join(process.env.HOME ?? "/root", ".cache/ms-playwright"); try { return readdirSync(d).filter((x) => x.startsWith("chromium-")).map((x) => join(d, x, "chrome-linux/chrome")).find((p) => existsSync(p)) ?? "/usr/bin/chromium-browser"; } catch { return "/usr/bin/chromium-browser"; } })();
  const browser = async () => (BR ??= await (createRequire(import.meta.url)("/tmp/pef/node_modules/playwright-core") as { chromium: { launch(o: object): Promise<unknown> } }).chromium.launch({ executablePath: exe, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] }));
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const page = async (o: { w?: number; cookie: string; touch?: boolean }): Promise<any> => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const b: any = await browser(); const c = await b.newContext({ viewport: { width: o.w ?? 1440, height: 1000 }, deviceScaleFactor: 1, ...(o.touch ? { hasTouch: true, isMobile: false } : {}) });
    await c.addCookies(o.cookie.split("; ").map((kv: string) => { const [name, ...v] = kv.split("="); return { name, value: v.join("="), domain: "127.0.0.1", path: "/" }; }));
    const p = await c.newPage(); p.setDefaultTimeout(60_000); return p;
  };
  const tid = (k: string) => `[data-testid="${k}"]`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const txt = async (p: any, sel: string) => String(await p.locator(sel).first().innerText()).replace(/\s+/g, " ");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const overflowOf = async (p: any) => p.evaluate(() => { const W = document.documentElement.clientWidth; return [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > W + 1 && getComputedStyle(e).position !== "fixed" && !e.closest("[class*='overflow-x-auto'],[class*='overflow-auto']"); }).length; });
  const VP = (s: string) => `/app/u/${s}/trips/products/vessels`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cab = (p: any, code: string) => p.locator(`${tid("trips-builder-cabin")}[data-cabin="${code}"]`).first();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dragCabin = async (p: any, code: string, dx: number, dy: number) => {
    const b = R(await cab(p, code).boundingBox()); const cw = Number(await p.locator(tid("trips-builder-canvas")).first().getAttribute("data-cell-w"));
    const x0 = Number(b.x) + 18, y0 = Number(b.y) + 18;
    await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move(x0 + (dx * cw) / 2, y0 + dy * 40, { steps: 4 }); await p.mouse.move(x0 + dx * cw, y0 + dy * 80, { steps: 6 }); await p.mouse.up();
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const builderSaved = async (p: any) => p.waitForSelector(`${tid("trips-builder")}[data-status="saved"]`, { timeout: 30_000 });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const card = (p: any, code: string) => p.locator(`${tid("trips-vessel-card")}:has-text("${code}")`).first();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const openPublish = async (p: any, date?: string) => { await p.click(tid("trips-deckplan-publish")); await p.waitForSelector(tid("trips-deckplan-publish-dialog")); if (date) await p.fill(tid("trips-deckplan-publish-eff"), date); await p.waitForSelector(`${tid("trips-deckplan-publish-summary")}, ${tid("trips-deckplan-publish-toomany")}`); await sleep(400); };

  // ═══════════════ ภาพจริง (--shots) ═══════════════
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Act = (p: any) => Promise<void>; // eslint-disable-line @typescript-eslint/no-explicit-any
  let shot: (name: string, url: string, o?: { cookie?: string; act?: Act; widths?: number[]; mobileAct?: boolean }) => Promise<void> = async () => undefined;
  const co = { th: "", en: "" };
  let cv = "";
  if (SHOTS && BASE) {
    console.log(`\n── ภาพจริง → ${SHOTS} ──`);
    mkdirSync(SHOTS, { recursive: true });
    co.th = await sess("own"); co.en = await sess("own", "en"); cv = await sess("vw");
    shot = async (name: string, url: string, o: { cookie?: string; act?: Act; widths?: number[]; mobileAct?: boolean } = {}) => {
      if (ONLY && !name.startsWith(ONLY)) return;
      for (const w of o.widths ?? [1440, 1024, 390]) {
        const p = await page({ w, cookie: o.cookie ?? co.th });
        const logs: string[] = [];
        p.on("console", (m: { type(): string; text(): string }) => { if (m.type() === "error" || m.type() === "warning") logs.push(`${m.type()}: ${m.text().slice(0, 200)}`); });
        p.on("pageerror", (e: Error) => logs.push(`pageerror: ${errMsg(e)}`));
        p.on("response", (r: { status(): number; url(): string }) => { if (r.status() >= 400) logs.push(`http ${r.status()} ${r.url().slice(0, 120)}`); });
        try {
          await p.goto(`${BASE}${url}`, { waitUntil: "networkidle" }); await sleep(300);
          if (o.act && (w > 640 || o.mobileAct)) { await o.act(p); await sleep(500); }
          const over = await overflowOf(p);
          await p.screenshot({ path: join(SHOTS, `${name}-${w}.png`), fullPage: !(o.act && w > 640 && (await p.locator('[role="dialog"]').count())) });
          console.log(`  📷 ${name}-${w}${over ? ` ⚠️ ล้นแนวนอน ${over}` : ""}`);
        } catch (e) { console.log(`  ⚠️ ${name}-${w}: ${errMsg(e)}`); } finally { if (logs.length) console.log(`     ↳ ${logs.slice(0, 6).join(" | ")}`); await p.context().close(); }
      }
    };
  }
  if (SHOTS && BASE) {
    await shot("b1-01-empty", VP(S2));
    await shot("b1-02-list", VP(S1));
    await shot("b1-02-list-en", VP(S1), { cookie: co.en, widths: [1440, 390] });
    await shot("b1-03-add", `${VP(S1)}/new`, { act: async (p) => { await p.fill(tid("trips-vessel-code"), "MV-AE"); await p.fill(tid("trips-vessel-maxguests"), "24"); await p.fill(tid("trips-vessel-name-th"), "MV อันดามัน เอ็กซ์พลอเรอร์"); await p.fill(tid("trips-vessel-name-en"), "MV Andaman Explorer"); await p.click(tid("trips-vessel-save")); await p.waitForSelector(tid("trips-vessel-code-error")); } });
    await shot("b1-04-edit", `${VP(S1)}/${AE.id}`, { act: async (p) => { await p.fill(tid("trips-vessel-maxguests"), "18"); } });
    await shot("b1-05-archive-inuse", VP(S1), { act: async (p) => { await card(p, "MV-TT").locator(tid("trips-vessel-more")).click(); await p.click(tid("trips-vessel-archive")); await p.click(tid("trips-vessel-archive-confirm")); await p.waitForSelector(tid("trips-vessel-archive-inuse")); } });
    await shot("b1-06-archive-confirm", VP(S1), { act: async (p) => { await card(p, "MV-LQ").locator(tid("trips-vessel-more")).click(); await p.click(tid("trips-vessel-archive")); await p.waitForSelector(tid("trips-vessel-archive-dialog")); } });
    await shot("b9-07-copy", VP(S1), { act: async (p) => { await card(p, "MV-AE").locator(tid("trips-vessel-more")).click(); await p.click(tid("trips-vessel-copy")); await p.waitForSelector(tid("trips-vessel-copy-dialog")); } });
    await shot("b2-01-types", `${VP(S1)}/cabin-types`);
    await shot("b2-02-type-edit", `${VP(S1)}/cabin-types/${STD}`);
    await shot("b2-03-type-add-dup", `${VP(S1)}/cabin-types/new`, { act: async (p) => { await p.fill(tid("trips-cabintype-code"), "STD"); await p.fill(tid("trips-cabintype-name-th"), "สแตนดาร์ดวิวทะเล"); await p.fill(tid("trips-cabintype-name-en"), "Standard Sea View"); await p.fill(tid("trips-cabintype-price"), "29900"); await p.click(tid("trips-cabintype-save")); await p.waitForSelector(tid("trips-cabintype-code-error")); } });
    await shot("b2-04-type-retire", `${VP(S1)}/cabin-types`, { act: async (p) => { await p.locator(`${tid("trips-cabintype-row")}[data-type="${MST}"] ${tid("trips-cabintype-retire")}`).click(); await p.waitForSelector(tid("trips-cabintype-retire-dialog")); } });
    await shot("b6-01-publish", `${VP(S1)}/${AE.id}/plan`, { act: async (p) => openPublish(p) });
    await shot("b6-02-publish-impact", `${VP(S1)}/${TT.v.id}/plan`, { act: async (p) => { await openPublish(p); const pins = p.locator(tid("trips-deckplan-pin")); await pins.nth(0).check(); await pins.nth(1).check(); } });
    await shot("b6-02-publish-impact-en", `${VP(S1)}/${TT.v.id}/plan`, { cookie: co.en, widths: [1440], act: async (p) => { await openPublish(p); } });
    await shot("b8-02-readonly", `${VP(S1)}/${AE.id}/plan`, { cookie: cv });
    await shot("b8-05-viewing", `${VP(S1)}/${AE.id}/plan?v=${AE.v1}`);
    await shot("b8-06-archived", `${VP(S1)}/${SS.id}/plan`);
    await shot("b8-00-empty-plan", `${VP(S1)}/${LQ.id}/plan`, { widths: [1440, 390] });
    // ── b2 ตัวสร้างผัง ──
    await shot("b2-10-draw", `${VP(S1)}/${AE.id}/plan`, { act: async (p) => { await cab(p, "M1").click(); } });
    await shot("b2-10-draw-en", `${VP(S1)}/${AE.id}/plan`, { cookie: co.en, widths: [1440], act: async (p) => { await cab(p, "M1").click(); } });
    await shot("b2-11-list", `${VP(S1)}/${AE.id}/plan`, { act: async (p) => { await p.click(tid("trips-builder-mode-list")); await p.locator(`${tid("trips-builder-list-row")}[data-cabin="M1"]`).click(); } });
    await shot("b2-12-template", `${VP(S1)}/${LQ.id}/plan`);
    await shot("b2-13-deck-area", `${VP(S1)}/${SH.id}/plan`, { act: async (p) => { await p.click(tid("trips-builder-palette-area")); await p.waitForSelector(tid("trips-builder-area-panel")); await p.fill(tid("trips-builder-area-name"), "ลานดำน้ำ"); await p.fill(tid("trips-builder-area-name-en"), "Dive deck"); await sleep(400); await builderSaved(p); } });
    await shot("b2-13b-deck-panel", `${VP(S1)}/${SH.id}/plan`, { widths: [1440, 1024] });
    await shot("b2-14-stale", `${VP(S1)}/${SH.id}/plan`, { act: async (p) => { await editDraft(SH.id, SH.v2!, (x) => { x.decks[0]!.name = { th: "ดาดฟ้าหลัก (สมหญิง)", en: "Main deck" }; }); await cab(p, "C8").click(); await p.keyboard.press("ArrowDown"); await p.waitForSelector(tid("trips-builder-stale"), { timeout: 30_000 }); } });
    await shot("b2-16-notfound", `${VP(S1)}/vsl_doesnotexist000/plan`);
    await shot("b2-15-issues", `${VP(S1)}/${IS.id}/plan`, { act: async (p) => { await cab(p, "C5").click(); await p.fill(tid("trips-builder-code"), "C1"); await p.waitForSelector(tid("trips-builder-blocked")); } });
  }
  // เรือเพิ่มสำหรับฉาก/ข้อ B (ไม่ปนกับฉากหลัก): สำเนาทะเลใต้ต่อขนาดจอ · เกิน 300 · เลิกใช้ไม่ได้
  const TTX: Record<string, Awaited<ReturnType<typeof mkTT>>> = {};
  for (const k of ["1440", "1024", "B"]) TTX[k] = await mkTT(`MV-T${k === "B" ? "B" : k.slice(0, 2)}`, `MV ทะเลใต้ ${k === "B" ? "ข" : k}`);
  const BIG = await mkVessel("MV-BIG", "MV บิ๊กบลู", "MV Big Blue", { max: 16, cabins: 6 });
  await openDraft(BIG);
  await editDraft(BIG.id, BIG.v2!, addCabins(["C7"], STD, () => ({ x: 0, y: 1 })), { effectiveFrom: addD(today, 2) });
  await mkDepsBulk(BIG, BIG.v1, Array.from({ length: 348 }, (_, i) => addD(today, 3 + i)));
  const RB = await mkVessel("MV-RB", "MV รีฟบลู", "MV Reef Blue", { max: 18, cabins: 8 });
  await openDraft(RB);
  await editDraft(RB.id, RB.v2!, addCabins(["C9"], STD, () => ({ x: 4, y: 1 })));
  await publish(RB.v2!, addD(today, 30));
  const rbDep = await mkDep(RB, RB.v2!, addD(today, 44), { "C9/1": "SOLD", "C9/2": "SOLD" });

  if (SHOTS && BASE) {
    await shot("b6-03-publish-toomany", `${VP(S1)}/${BIG.id}/plan`, { act: async (p) => openPublish(p) });
    for (const w of [1440, 1024]) await shot("b8-04-published", `${VP(S1)}/${TTX[String(w)]!.v.id}/plan`, { widths: [w], act: async (p) => { await openPublish(p); const pins = p.locator(tid("trips-deckplan-pin")); for (let i = 0; i < (await pins.count()); i++) await pins.nth(i).check(); await p.click(tid("trips-deckplan-publish-submit")); await p.waitForSelector(tid("trips-deckplan-published")); await p.waitForSelector(tid("trips-deckplan-publish"), { state: "detached", timeout: 60_000 }); await sleep(800); } });
    await shot("b7-04-history", `${VP(S1)}/${TTX["1440"]!.v.id}/plan`);
    await shot("b7-06-retire-blocked", `${VP(S1)}/${RB.id}/plan`, { act: async (p) => { await p.locator(`${tid("trips-deckplan-version")}[data-ver="2"] ${tid("trips-deckplan-retire")}`).click(); await p.click(tid("trips-deckplan-retire-confirm")); await p.waitForSelector(tid("trips-deckplan-retire-blocked")); } });
  }
  await st("B-1", "หน้า \"เรือของร้าน\" (ไทย 1440): แถบย่อย สินค้า·เรือ·ประเภทเคบิน (เรือ = ปัจจุบัน) · ตัวกรองนับ ใช้งาน/เก็บแล้ว/ทั้งหมด · การ์ด MV-AE: ใช้อยู่ เวอร์ชัน 1 · 20 เตียง + ร่างเวอร์ชัน 2 · ผูกแล้ว · MV-SS ป้าย \"เก็บแล้ว\" + \"นำกลับมาใช้\" · ?f=archived เหลือ 1 การ์ด · หน่วยว่าง = 3 ขั้นเริ่มต้น", async () => {
    skipNoBase();
    const p = await page({ cookie: await sess("own") });
    try {
      await p.goto(`${BASE}${VP(S1)}`, { waitUntil: "networkidle" });
      eq(await p.locator(`${tid("trips-products-sub-vessels")}[aria-current="page"]`).count(), 1, "แถบย่อย");
      const ae = await txt(p, `${tid("trips-vessel-card")}:has-text("MV-AE")`);
      ok(/ผังที่ใช้อยู่ เวอร์ชัน 1 · 20 เตียง/.test(ae) && /ร่าง เวอร์ชัน 2 · เริ่ม/.test(ae) && /เรือ\/รถ\/ไกด์ ผูกแล้ว/.test(ae), `การ์ด MV-AE: ${ae}`);
      const ss = await txt(p, `${tid("trips-vessel-card")}:has-text("MV-SS")`);
      ok(/เก็บแล้ว/.test(ss) && /นำกลับมาใช้/.test(ss) && /ดูผังเดิม/.test(ss), `การ์ด MV-SS: ${ss}`);
      ok(/ใช้งาน \d+/.test(await txt(p, tid("trips-vessel-filter-active"))), "ตัวกรอง");
      await p.goto(`${BASE}${VP(S1)}?f=archived`, { waitUntil: "networkidle" });
      eq(await p.locator(tid("trips-vessel-card")).count(), 1, "ตัวกรองเก็บแล้ว");
      await p.goto(`${BASE}${VP(S2)}`, { waitUntil: "networkidle" });
      ok(/ยังไม่มีเรือ/.test(await txt(p, tid("trips-vessels-empty"))) && /3 · เผยแพร่ผัง/.test(await txt(p, tid("trips-vessels-empty"))), "หน้าว่าง");
    } finally { await p.context().close(); }
  });
  await st("B-2", "390 = ดูอย่างเดียวทั้งหมวด: หน้าเรือ/ข้อมูลเรือ/ประเภท/ผัง — ไม่มีปุ่มเพิ่ม/แก้/เก็บ/คัดลอก/เผยแพร่/ย้ายทริปที่มองเห็น · มีแถบ \"บนมือถือดูได้อย่างเดียว\" · ไม่ล้นแนวนอน · 1024 ยังเห็นปุ่มเผยแพร่", async () => {
    skipNoBase();
    const ck = await sess("own");
    for (const url of [VP(S1), `${VP(S1)}/${AE.id}`, `${VP(S1)}/cabin-types`, `${VP(S1)}/${TT.v.id}/plan`]) {
      const p = await page({ w: 390, cookie: ck });
      try {
        await p.goto(`${BASE}${url}`, { waitUntil: "networkidle" });
        const vis = async (k: string) => { const l = p.locator(tid(k)); let n = 0; for (let i = 0; i < (await l.count()); i++) if (await l.nth(i).isVisible()) n++; return n; };
        const bad: string[] = [];
        for (const k of ["trips-vessel-add", "trips-vessel-edit", "trips-vessel-more", "trips-vessel-save", "trips-cabintype-add", "trips-cabintype-edit", "trips-cabintype-retire", "trips-deckplan-publish", "trips-deckplan-copy", "trips-deckplan-retire", "trips-deckplan-move-all", "trips-deckplan-open-draft"]) if (await vis(k)) bad.push(k);
        eq(bad, [], `${url} ปุ่มแก้ที่เห็นบน 390`);
        ok(await p.locator(tid("trips-vessel-mobile-note")).first().isVisible(), `${url} ไม่มีแถบดูอย่างเดียว`);
        eq(await overflowOf(p), 0, `${url} ล้นแนวนอน`);
      } finally { await p.context().close(); }
    }
    const p = await page({ w: 1024, cookie: ck });
    try { await p.goto(`${BASE}${VP(S1)}/${TT.v.id}/plan`, { waitUntil: "networkidle" }); ok(await p.locator(tid("trips-deckplan-publish")).isVisible(), "1024 ไม่เห็นปุ่มเผยแพร่"); } finally { await p.context().close(); }
  });
  await st("B-3", "เพิ่มเรือบนหน้าเว็บ: รหัสซ้ำ (MV-AE) ⇒ ข้อความ \"รหัสนี้มีอยู่แล้ว\" ใต้ช่องรหัส ไม่มีแถวใหม่ · รหัสใหม่ + ผูกเรือหางยาว ⇒ ไปหน้าผังของเรือใหม่ · ฐาน: เรือ ACTIVE + ร่าง v1 + resourceId · ตัวเลือก \"เรือเร็ว 2\"/ลำที่ผูกแล้ว บอกเหตุผล", async () => {
    skipNoBase();
    const p = await page({ cookie: await sess("own") });
    try {
      await p.goto(`${BASE}${VP(S1)}/new`, { waitUntil: "networkidle" });
      ok(/"เรือเร็ว 2" \(ปิดใช้อยู่\)/.test(await txt(p, tid("trips-vessel-link-unavailable"))) && /ผูกกับเรือ MV-AE แล้ว/.test(await txt(p, tid("trips-vessel-link-unavailable"))), "เหตุผลตัวเลือก");
      const n0 = (await q(`SELECT 1 FROM "Vessel" WHERE "unitId" = $1`, [U1])).length;
      await p.fill(tid("trips-vessel-code"), "MV-AE"); await p.fill(tid("trips-vessel-maxguests"), "20"); await p.fill(tid("trips-vessel-name-th"), "เรือทดสอบ"); await p.fill(tid("trips-vessel-name-en"), "QC boat");
      await p.click(tid("trips-vessel-save")); await p.waitForSelector(tid("trips-vessel-code-error"));
      ok(/รหัสนี้มีอยู่แล้ว/.test(await txt(p, tid("trips-vessel-code-error"))), "ข้อความรหัสซ้ำ");
      eq((await q(`SELECT 1 FROM "Vessel" WHERE "unitId" = $1`, [U1])).length, n0, "ไม่มีแถวใหม่");
      await p.fill(tid("trips-vessel-code"), "MV-QC");
      await p.selectOption(tid("trips-vessel-link-boat"), { label: "เรือหางยาว" });
      await p.click(tid("trips-vessel-save")); await p.waitForURL(/\/vessels\/[^/]+\/plan/);
      const row = R((await q(`SELECT v.id, v.status, v."resourceId", r.name, (SELECT count(*)::int FROM "VesselDeckPlanVersion" d WHERE d."vesselId" = v.id AND d.status = 'DRAFT') AS drafts FROM "Vessel" v LEFT JOIN "TripResource" r ON r.id = v."resourceId" WHERE v."unitId" = $1 AND v.code = 'MV-QC'`, [U1]))[0]);
      eq([row.status, row.name, row.drafts], ["ACTIVE", "เรือหางยาว", 1], "ฐาน");
      ok(p.url().includes(String(row.id)), "ไปหน้าผังของเรือใหม่");
    } finally { await p.context().close(); }
  });
  await st("B-4", "เก็บเรือที่ยังมีทริป (ทะเลใต้ ข) ⇒ กล่อง \"เก็บเรือ … ยังไม่ได้\" + จำนวนทริปจริง 8 + ทางไปต่อ · เรือยัง ACTIVE · เก็บ MV-LQ (ไม่มีทริป) ⇒ ป้ายเก็บแล้ว · นำกลับมาใช้ ⇒ ACTIVE", async () => {
    skipNoBase();
    const p = await page({ cookie: await sess("own") });
    try {
      await p.goto(`${BASE}${VP(S1)}`, { waitUntil: "networkidle" });
      await card(p, "MV-TB").locator(tid("trips-vessel-more")).click(); await p.click(tid("trips-vessel-archive")); await p.click(tid("trips-vessel-archive-confirm"));
      await p.waitForSelector(tid("trips-vessel-archive-inuse"));
      const t0 = await txt(p, tid("trips-vessel-archive-inuse"));
      ok(/ยังมี 8 ทริปที่จะออกด้วยเรือลำนี้/.test(t0) && /ทางไปต่อ/.test(t0), `กล่อง: ${t0}`);
      eq(R((await q(`SELECT status FROM "Vessel" WHERE id = $1`, [TTX.B!.v.id]))[0]).status, "ACTIVE", "ยังใช้งาน");
      await p.goto(`${BASE}${VP(S1)}`, { waitUntil: "networkidle" });
      await card(p, "MV-LQ").locator(tid("trips-vessel-more")).click(); await p.click(tid("trips-vessel-archive")); await p.click(tid("trips-vessel-archive-confirm"));
      await p.waitForSelector(tid("trips-vessel-toast"));
      await p.waitForSelector(`${tid("trips-vessel-card")}[data-vessel="${LQ.id}"][data-status="ARCHIVED"]`);
      eq(R((await q(`SELECT status FROM "Vessel" WHERE id = $1`, [LQ.id]))[0]).status, "ARCHIVED", "เก็บแล้ว");
      await p.locator(`${tid("trips-vessel-card")}[data-vessel="${LQ.id}"] ${tid("trips-vessel-restore")}`).click();
      await p.waitForSelector(`${tid("trips-vessel-card")}[data-vessel="${LQ.id}"][data-status="ACTIVE"]`);
      eq(R((await q(`SELECT status FROM "Vessel" WHERE id = $1`, [LQ.id]))[0]).status, "ACTIVE", "นำกลับ");
    } finally { await p.context().close(); }
  });
  await st("B-5", "เผยแพร่ไม่มีผลกระทบ (MV-AE v2): สรุป ก่อน 3 ทริป (3 การจอง) / ตั้งแต่ 2 ทริป · ตรวจผ่าน · กดเผยแพร่ ⇒ แถบ \"เผยแพร่เวอร์ชัน 2 แล้ว\" + toast · หน้าไปที่เวอร์ชัน 2 (ไม่มีร่าง → ปุ่มเปิดร่างใหม่) แถบผลยังอยู่ · ฐาน: v2 PUBLISHED วันเริ่มตามที่เลือก · 2 ทริปหลังวันเริ่มชี้ v2 · 3 ทริปก่อนยังชี้ v1", async () => {
    skipNoBase();
    const p = await page({ cookie: await sess("own") });
    try {
      await p.goto(`${BASE}${VP(S1)}/${AE.id}/plan`, { waitUntil: "networkidle" });
      await openPublish(p);
      const s0 = await txt(p, tid("trips-deckplan-publish-summary"));
      ok(/3 ทริป/.test(s0) && /3 การจอง/.test(s0) && /2 ทริป/.test(s0), `สรุป: ${s0}`);
      ok(/ไม่มีการจองที่กระทบ/.test(await txt(p, tid("trips-deckplan-publish-checks"))), "ตรวจ");
      await p.click(tid("trips-deckplan-publish-submit")); await p.waitForSelector(tid("trips-deckplan-published"));
      ok(/เผยแพร่เวอร์ชัน 2 แล้ว/.test(await txt(p, tid("trips-deckplan-published"))) && (await p.locator(tid("trips-vessel-toast")).count()) === 1, "แถบผล");
      await p.waitForSelector(tid("trips-deckplan-publish"), { state: "detached", timeout: 60_000 }); // หน้าโหลดใหม่ (ไม่มีร่างแล้ว) · แถบผลยังอยู่
      ok(new URL(p.url()).searchParams.get("v") === AE.v2 && (await p.locator(tid("trips-deckplan-published")).count()) === 1 && (await p.locator(tid("trips-deckplan-open-draft")).count()) === 1, `หลังเผยแพร่ ${p.url()}`);
      eq(R((await q(`SELECT status, to_char("effectiveFrom",'YYYY-MM-DD') e, note FROM "VesselDeckPlanVersion" WHERE id = $1`, [AE.v2]))[0]), { status: "PUBLISHED", e: EFF_AE, note: "เพิ่มมาสเตอร์ 2 ห้อง หลังขึ้นคาน" }, "เวอร์ชัน");
      const dv = await q<{ id: string; v: string }>(`SELECT id, "deckPlanVersionId" v FROM "TripDeparture" WHERE id = ANY($1::text[])`, [DEP.ae.map((d) => d.id)]);
      const m = new Map(dv.map((r) => [r.id, r.v]));
      eq(DEP.ae.map((d) => m.get(d.id) === AE.v2), [false, false, false, true, true], "ทริปชี้เวอร์ชัน");
    } finally { await p.context().close(); }
  });
  await st("B-6", "เผยแพร่มีการจองกระทบ (ทะเลใต้ ข): 3 ทริปต้องเลือก · เลขจองแสดง · เตียงที่จะปิดขายต่อทริป (willBlock) · ติ๊ก 2/3 ปุ่มปิด \"ติ๊กแล้ว 2 จาก 3 ทริป\" · ครบ 3 ⇒ เผยแพร่ ⇒ รายการ \"ทริปที่ตรึงไว้ผังเดิม\" 3 แถว (ถาวร · โหลดใหม่ยังอยู่) · ฐาน: 3 ทริปตรึงยังชี้ v1 · แถว FREE ของเตียงกระทบปิด (BLOCKED) · 3 ทริปที่เหลือย้ายไป v2 · ทริปขาย C8 ปุ่มย้ายปิด + เหตุผล", async () => {
    skipNoBase();
    const X = TTX.B!;
    const p = await page({ cookie: await sess("own") });
    try {
      await p.goto(`${BASE}${VP(S1)}/${X.v.id}/plan`, { waitUntil: "networkidle" });
      await openPublish(p);
      const trips = p.locator(tid("trips-deckplan-impact-trip"));
      eq(await trips.count(), 3, "ทริปต้องเลือก");
      ok(String(await p.locator(tid("trips-deckplan-publish-dialog")).innerText()).includes(String(X.deps.sold!.bookingNo)), "เลขจอง");
      const wb = (await p.locator(tid("trips-deckplan-willblock")).allInnerTexts()).join(" | ");
      ok(/เตียงที่จะปิดขาย: C3 เตียง 1–2/.test(wb), `เตียงที่จะปิดขายต่อทริป (willBlock): ${wb}`);
      const pins = p.locator(tid("trips-deckplan-pin"));
      await pins.nth(0).check(); await pins.nth(1).check();
      ok(await p.locator(tid("trips-deckplan-publish-submit")).isDisabled(), "ปุ่มต้องปิด 2/3");
      ok(/ติ๊กแล้ว 2 จาก 3 ทริป/.test(await txt(p, tid("trips-deckplan-publish-ticked"))), "ข้อความติ๊ก");
      await pins.nth(2).check();
      await p.click(tid("trips-deckplan-publish-submit")); await p.waitForSelector(tid("trips-deckplan-pinned"));
      eq(await p.locator(tid("trips-deckplan-pinned-row")).count(), 3, "รายการตรึง");
      const pinned = [X.deps.sold!.id, X.deps.held!.id, X.deps.allot!.id], free = [X.deps.f13!.id, X.deps.f27!.id, X.deps.f41!.id];
      const dv = new Map((await q<{ id: string; v: string }>(`SELECT id, "deckPlanVersionId" v FROM "TripDeparture" WHERE id = ANY($1::text[])`, [[...pinned, ...free]])).map((r) => [r.id, r.v]));
      eq([pinned.map((id) => dv.get(id) === X.v.v1), free.map((id) => dv.get(id) === X.v.v2)], [[true, true, true], [true, true, true]], "ชี้เวอร์ชัน");
      const blk = Number(R((await q(`SELECT count(*)::int n FROM "TripUnit" u JOIN "VesselBerth" b ON b.id = u."berthId" JOIN "VesselCabin" c ON c.id = b."cabinId" WHERE u."departureId" = $1 AND c.code = 'C3' AND u.status = 'BLOCKED'`, [X.deps.sold!.id]))[0]).n);
      eq(blk, 2, "ทริปขาย C8: เตียงว่าง C3 ถูกปิด");
      // b2 เก็บตก (1): รายการตรึงถาวรจาก getVessel().pinnedDepartures — โหลดหน้าใหม่ยังอยู่ · ยังกระทบ ⇒ ปุ่มย้ายปิด + เหตุผล
      await p.reload({ waitUntil: "networkidle" });
      eq(await p.locator(tid("trips-deckplan-pinned-row")).count(), 3, "รายการตรึงหลังโหลดใหม่");
      const soldRow = p.locator(`${tid("trips-deckplan-pinned-row")}[data-dep="${X.deps.sold!.id}"]`);
      ok((await soldRow.locator(tid("trips-deckplan-pinned-move")).isDisabled()) && /ยังย้ายไม่ได้/.test(await soldRow.innerText()), "ทริปขาย C8: ปุ่มย้ายปิด + เหตุผล");
    } finally { await p.context().close(); }
  });
  await st("B-7", "เกิน 300 ทริป (มติข้อ 2): กล่องเผยแพร่ MV-BIG แสดง \"ทริปที่ต้องย้ายมี 348 ทริป เกิน 300\" + ทางไปต่อ · ปุ่มเผยแพร่ปิด · ไม่มีคำ \"รอย้าย\"", async () => {
    skipNoBase();
    const p = await page({ cookie: await sess("own") });
    try {
      await p.goto(`${BASE}${VP(S1)}/${BIG.id}/plan`, { waitUntil: "networkidle" });
      await openPublish(p);
      const t0 = await txt(p, tid("trips-deckplan-publish-toomany"));
      ok(/ทริปที่ต้องย้ายมี 348 ทริป เกิน 300/.test(t0) && /เลือกวันเริ่มใช้ที่ช้ากว่านี้/.test(t0), t0);
      ok(await p.locator(tid("trips-deckplan-publish-submit")).isDisabled(), "ปุ่มต้องปิด");
      ok(!/รอย้าย/.test(await txt(p, tid("trips-deckplan-publish-dialog"))), "มีคำรอย้าย");
    } finally { await p.context().close(); }
  });
  await st("B-8", "เลิกใช้เวอร์ชันที่ย้อนกลับไม่ได้ (MV-RB v2 · มีจอง C9): กล่องบอก \"1 ทริปกลับไปเวอร์ชันก่อนหน้าไม่ได้\" + เลขจอง + ทางไปต่อ + ปุ่มเปิดการจอง · ฐาน v2 ยัง PUBLISHED · เวอร์ชันที่ใช้วันนี้ ปุ่มเลิกใช้ปิด + เหตุผล", async () => {
    skipNoBase();
    const p = await page({ cookie: await sess("own") });
    try {
      await p.goto(`${BASE}${VP(S1)}/${RB.id}/plan`, { waitUntil: "networkidle" });
      ok(await p.locator(`${tid("trips-deckplan-version")}[data-ver="1"] ${tid("trips-deckplan-retire")}`).isDisabled(), "ใช้อยู่วันนี้ต้องปิด");
      ok(/เลิกใช้ไม่ได้ — เป็นผังที่ใช้วันนี้/.test(await txt(p, `${tid("trips-deckplan-version")}[data-ver="1"]`)), "เหตุผล");
      await p.locator(`${tid("trips-deckplan-version")}[data-ver="2"] ${tid("trips-deckplan-retire")}`).click(); await p.click(tid("trips-deckplan-retire-confirm"));
      await p.waitForSelector(tid("trips-deckplan-retire-blocked"));
      const t0 = await txt(p, tid("trips-deckplan-retire-blocked"));
      ok(/1 ทริปกลับไปเวอร์ชันก่อนหน้าไม่ได้/.test(t0) && t0.includes(String(rbDep.bookingNo)) && /ทางไปต่อ/.test(t0) && /เปิดการจอง/.test(t0), t0);
      eq(R((await q(`SELECT status FROM "VesselDeckPlanVersion" WHERE id = $1`, [RB.v2]))[0]).status, "PUBLISHED", "ยังเผยแพร่");
    } finally { await p.context().close(); }
  });
  await st("B-9", "ข้อความผิดใกล้ปุ่มที่กด: ประเภทรหัสซ้ำ (STD ใช้ร่วม) ⇒ ใต้ช่องรหัส \"มีประเภทรหัส STD ที่ใช้ร่วมทุกเรืออยู่แล้ว — ตั้งรหัสอื่น\" (รหัสเสนอ ≤ 4 ตัว) · ประเภทใช้ร่วมที่มีเคบินอ้าง ⇒ ตัวเลือกเฉพาะเรือปิด + เหตุผล · เลิกใช้ MST ⇒ เตือนร่างที่จะเผยแพร่ไม่ได้", async () => {
    skipNoBase();
    const p = await page({ cookie: await sess("own") });
    try {
      await p.goto(`${BASE}${VP(S1)}/cabin-types/new`, { waitUntil: "networkidle" });
      await p.fill(tid("trips-cabintype-code"), "STD"); await p.fill(tid("trips-cabintype-name-th"), "ทดสอบ"); await p.fill(tid("trips-cabintype-name-en"), "Test");
      await p.click(tid("trips-cabintype-save")); await p.waitForSelector(tid("trips-cabintype-code-error"));
      const t0 = await txt(p, tid("trips-cabintype-code-error"));
      ok(/มีประเภทรหัส STD ที่ใช้ร่วมทุกเรืออยู่แล้ว — ตั้งรหัสอื่น เช่น [A-Z0-9]{1,4}$/.test(t0), t0);
      await p.goto(`${BASE}${VP(S1)}/cabin-types/${STD}`, { waitUntil: "networkidle" });
      ok(await p.locator(`${tid("trips-cabintype-own")} input`).isDisabled() && /เปลี่ยนจาก "ใช้ร่วม" เป็น "เฉพาะเรือ" ไม่ได้/.test(await txt(p, tid("trips-cabintype-locked"))), "ล็อกย้ายเรือ");
      await p.goto(`${BASE}${VP(S1)}/cabin-types`, { waitUntil: "networkidle" });
      await p.locator(`${tid("trips-cabintype-row")}[data-type="${DLX}"] ${tid("trips-cabintype-retire")}`).click();
      await p.waitForSelector(tid("trips-cabintype-retire-dialog"));
      const t1 = await txt(p, tid("trips-cabintype-retire-dialog"));
      ok(/ผังที่ใช้อยู่ไม่เปลี่ยน/.test(t1) && /MV อันดามัน เอ็กซ์พลอเรอร์ เวอร์ชัน 1/.test(t1), t1);
    } finally { await p.context().close(); }
  });
  await st("B-10", "ภาษาอังกฤษ + ดูอย่างเดียว: หน้าเรือ (en) \"Vessels\" · \"Open deck plan\" · ไม่มีอักษรไทยในป้ายของหมวดนี้ (ยกเว้นชื่อเรือ) · ผู้ดู: หน้าผัง data-can-edit=0 · แถบ \"ดูได้อย่างเดียว\" · ไม่มีปุ่มเผยแพร่/คัดลอก/เลิกใช้", async () => {
    skipNoBase();
    const p = await page({ cookie: await sess("own", "en") });
    try {
      await p.goto(`${BASE}${VP(S1)}`, { waitUntil: "networkidle" });
      const t0 = await txt(p, tid("trips-vessels"));
      ok(/Vessels/.test(t0) && /Open deck plan/.test(t0) && /Plan in use/.test(t0), t0.slice(0, 200));
      const thai = t0.replace(/MV [ก-๙ ]+|เรือหางยาว|อันดามันไดฟ์|ทะเลใต้[ ก-๙0-9]*/g, "").match(/[ก-๙]+/g);
      eq(thai, null, "อักษรไทยหลงในจออังกฤษ");
    } finally { await p.context().close(); }
    const v = await page({ cookie: await sess("vw") });
    try {
      await v.goto(`${BASE}${VP(S1)}/${TT.v.id}/plan`, { waitUntil: "networkidle" });
      eq(await v.locator(`${tid("trips-deckplan")}[data-can-edit="0"][data-can-publish="0"]`).count(), 1, "VM ผู้ดู");
      ok(/ดูได้อย่างเดียว/.test(await txt(v, tid("trips-deckplan-readonly"))), "แถบดูอย่างเดียว");
      eq([await v.locator(tid("trips-deckplan-publish")).count(), await v.locator(tid("trips-deckplan-copy")).count(), await v.locator(tid("trips-deckplan-retire")).count()], [0, 0, 0], "ปุ่ม");
    } finally { await v.context().close(); }
  });

  // ═══════════════ b2 · ตัวสร้างผัง (เบราว์เซอร์) ═══════════════
  await st("B-11", "ลากเคบินบนผัง (MV-DR ร่าง · 1440): C8 ลากไปขวา 4 ช่อง ⇒ บันทึกร่างอัตโนมัติ (revision +1 · คีย์กันซ้ำใหม่) ⇒ ฐาน layout x=6 · โหลดหน้าใหม่ยังอยู่ · ลากทับเคบินอื่น ⇒ เด้งกลับ ไม่บันทึก", async () => {
    skipNoBase();
    const p = await page({ cookie: await sess("own") });
    try {
      await p.goto(`${BASE}${VP(S1)}/${DR.id}/plan`, { waitUntil: "networkidle" });
      eq(await p.locator(`${tid("trips-builder")}[data-editable="1"][data-mode="draw"]`).count(), 1, "ตัวสร้างผังแก้ได้");
      eq(await p.locator(tid("trips-builder-cabin")).count(), 8, "เคบินบนผัง");
      const r0 = await revOf(DR.v2!);
      eq([R(await layOf(DR.v2!, "C8")).x, R(await layOf(DR.v2!, "C8")).y], [2, 1], "ตำแหน่งเดิม");
      await dragCabin(p, "C8", 4, 0);
      const r1 = await untilRev(DR.v2!, Number(r0.revision));
      await builderSaved(p);
      const lay = await layOf(DR.v2!, "C8");
      const k1 = (await revOf(DR.v2!)).k;
      eq([lay.x, lay.y, r1, k1 !== r0.k], [6, 1, Number(r0.revision) + 1, true], "ฐานหลังลาก");
      ok(/บันทึกร่างอัตโนมัติ/.test(await txt(p, tid("trips-builder-save-state"))), "สถานะบันทึก");
      await dragCabin(p, "C7", 0, -1); // ทับ C1
      await sleep(2000);
      eq([Number((await revOf(DR.v2!)).revision), R(await layOf(DR.v2!, "C7")).y], [r1, 1], "ลากทับ = ไม่บันทึก");
      await p.reload({ waitUntil: "networkidle" });
      eq(await cab(p, "C8").getAttribute("data-x"), "6", "โหลดใหม่ยังอยู่");
    } finally { await p.context().close(); }
  });
  await st("B-15", "แป้นพิมพ์ + undo/redo ฝั่งเครื่อง (MV-DR): ลูกศรซ้ายย้าย C8 (x 6→5) บันทึกอัตโนมัติ · Ctrl+Z ⇒ x=6 และบันทึก · Ctrl+Shift+Z ⇒ x=5 อีกครั้ง · ปุ่มย้อน/ทำซ้ำเปิดปิดตามประวัติ", async () => {
    skipNoBase();
    const p = await page({ cookie: await sess("own") });
    try {
      await p.goto(`${BASE}${VP(S1)}/${DR.id}/plan`, { waitUntil: "networkidle" });
      ok(await p.locator(tid("trips-builder-undo")).isDisabled(), "เริ่มต้นย้อนไม่ได้");
      const rb = Number((await revOf(DR.v2!)).revision);
      await cab(p, "C8").click(); await p.keyboard.press("ArrowLeft"); // x 6 → 5 (แป้นพิมพ์)
      const r0 = await untilRev(DR.v2!, rb);
      await builderSaved(p);
      eq(R(await layOf(DR.v2!, "C8")).x, 5, "ลูกศรซ้าย x=5");
      let r = r0;
      await p.keyboard.press("Control+z");
      r = await untilRev(DR.v2!, r0);
      eq(R(await layOf(DR.v2!, "C8")).x, 6, "ย้อนแล้ว x=6");
      await p.keyboard.press("Control+Shift+z");
      await untilRev(DR.v2!, r);
      eq(R(await layOf(DR.v2!, "C8")).x, 5, "ทำซ้ำ x=5");
      ok(await p.locator(tid("trips-builder-redo")).isDisabled(), "ทำซ้ำหมดแล้ว");
      await p.keyboard.press("Control+z"); await untilRev(DR.v2!, r + 1);
      await builderSaved(p);
      eq(R(await layOf(DR.v2!, "C8")).x, 6, "กลับ x=6");
    } finally { await p.context().close(); }
  });
  await st("B-12", "STALE สองแท็บ (MV-ST): แท็บ ก ลาก C8 (บันทึก) · แท็บ ข (เปิดค้างไว้ revision เก่า) ลาก C7 ⇒ แถบ \"มีคนบันทึกร่างนี้…ก่อนคุณ\" + รายการที่ยังไม่บันทึก + \"โหลดฉบับล่าสุด\" · หยุดบันทึก (ไม่มีบันทึกทับ: C7 ในฐานไม่เปลี่ยน · C8 ของ ก อยู่) · ปุ่มเผยแพร่ปิด · โหลดฉบับล่าสุด ⇒ เห็นงานของ ก", async () => {
    skipNoBase();
    const ck = await sess("own");
    const a = await page({ cookie: ck }), b = await page({ cookie: ck });
    try {
      await a.goto(`${BASE}${VP(S1)}/${ST.id}/plan`, { waitUntil: "networkidle" });
      await b.goto(`${BASE}${VP(S1)}/${ST.id}/plan`, { waitUntil: "networkidle" });
      const r0 = Number((await revOf(ST.v2!)).revision);
      await dragCabin(a, "C8", 4, 0);
      const r1 = await untilRev(ST.v2!, r0);
      await dragCabin(b, "C7", 6, 0);
      await b.waitForSelector(tid("trips-builder-stale"), { timeout: 30_000 });
      const t0 = await txt(b, tid("trips-builder-stale"));
      ok(/มีคนบันทึกร่างนี้จากอีกเครื่องก่อนคุณ/.test(t0) && /ย้าย C7/.test(t0) && /โหลดฉบับล่าสุด/.test(t0), t0);
      await sleep(1500);
      eq([Number((await revOf(ST.v2!)).revision), R(await layOf(ST.v2!, "C7")).x, R(await layOf(ST.v2!, "C8")).x], [r1, 0, 6], "ไม่มีบันทึกทับ");
      ok(await b.locator(tid("trips-deckplan-publish")).isDisabled(), "เผยแพร่ต้องปิดระหว่าง STALE");
      await b.click(tid("trips-builder-reload")); await b.waitForLoadState("networkidle");
      eq([await b.locator(tid("trips-builder-stale")).count(), await cab(b, "C8").getAttribute("data-x")], [0, "6"], "หลังโหลดฉบับล่าสุด");
    } finally { await a.context().close(); await b.context().close(); }
  });
  await st("B-13", "เรือใหม่ผังว่าง (MV-NW แขกสูงสุด 16): แม่แบบ 6/8/10/12 · 10 และ 12 บอก \"เกินแขกสูงสุด 16 คน\" ล่วงหน้า · ใช้แม่แบบ 8 ⇒ applyTemplate · ผังมี 8 เคบิน C1–C8 · ฐาน 8 เคบิน 16 เตียง revision 1", async () => {
    skipNoBase();
    const p = await page({ cookie: await sess("own") });
    try {
      await p.goto(`${BASE}${VP(S1)}/${NW.id}/plan`, { waitUntil: "networkidle" });
      eq(await p.locator(tid("trips-builder-tpl")).count(), 4, "แม่แบบ");
      const over = async (n: number) => /เกินแขกสูงสุด 16 คน — ใช้ได้/.test(await txt(p, `${tid("trips-builder-tpl")}[data-n="${n}"]`));
      eq([await over(6), await over(8), await over(10), await over(12)], [false, false, true, true], "เตือนเกินแขกสูงสุด");
      await p.click(`${tid("trips-builder-tpl")}[data-n="8"]`);
      await p.click(tid("trips-builder-tpl-apply"));
      await p.waitForSelector(tid("trips-builder-canvas"));
      eq(await p.locator(tid("trips-builder-cabin")).count(), 8, "เคบินบนผัง");
      const row = R((await q(`SELECT v.revision, (SELECT count(*)::int FROM "VesselCabin" c WHERE c."versionId" = v.id) nc, (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = v.id) nb FROM "VesselDeckPlanVersion" v WHERE v."vesselId" = $1 AND v.status = 'DRAFT'`, [NW.id]))[0]);
      eq([row.revision, row.nc, row.nb], [1, 8, 16], "ฐาน");
    } finally { await p.context().close(); }
  });
  await st("B-14", "ข้อผิดตรวจผัง (MV-IS): ข้อที่บริการตอบ (เคบินไม่มีเตียง · เตียงคู่ขายแยกเตียง · ประเภทเลิกใช้แล้ว) = \"เผยแพร่ไม่ได้\" + เลขบนเคบิน · ตั้งรหัสซ้ำ (C5 → C1) = \"บันทึกไม่ได้\" + แถบแดง · ไม่ยิงบันทึก (revision เดิม) · แก้กลับ ⇒ บันทึกต่อเอง", async () => {
    skipNoBase();
    const p = await page({ cookie: await sess("own") });
    try {
      await p.goto(`${BASE}${VP(S1)}/${IS.id}/plan`, { waitUntil: "networkidle" });
      const lv = async () => Object.fromEntries(await p.locator(tid("trips-builder-issue")).evaluateAll((es: Element[]) => es.map((e) => [e.getAttribute("data-code"), e.getAttribute("data-level")])));
      const l0 = R(await lv());
      eq([l0.CABIN_NO_BERTHS, l0.DOUBLE_SELL_PER_BERTH, l0.CABIN_TYPE_ARCHIVED], ["publish", "publish", "publish"], `ข้อเผยแพร่ไม่ได้ ${fmt(l0)}`);
      ok((await cab(p, "C2").getAttribute("data-issues")) !== "" && (await cab(p, "C4").getAttribute("data-issues")) !== "", "เลขบนเคบิน");
      const r0 = Number((await revOf(IS.v2!)).revision);
      await cab(p, "C5").click(); await p.fill(tid("trips-builder-code"), "C1");
      await p.waitForSelector(tid("trips-builder-blocked"));
      ok(/ร่างยังไม่ได้บันทึก — รหัสเคบินซ้ำ/.test(await txt(p, tid("trips-builder-blocked"))), "แถบบันทึกไม่ได้");
      eq(R(await lv()).DUP_CABIN_CODE, "save", "รหัสซ้ำ = บันทึกไม่ได้");
      await sleep(2500);
      eq(Number((await revOf(IS.v2!)).revision), r0, "ไม่ยิงบันทึกระหว่างรหัสซ้ำ");
      await p.fill(tid("trips-builder-code"), "C5");
      await builderSaved(p);
      eq(await p.locator(tid("trips-builder-blocked")).count(), 0, "แถบหาย");
    } finally { await p.context().close(); }
  });
  await st("B-16", "โหมดรายการเคบิน + แผง (MV-DR): สลับ \"รายการเคบิน\" · เพิ่มเคบินในดาดฟ้าหลัก ⇒ C9 (2 เตียง) บันทึกอัตโนมัติ · แผงเคบินเพิ่มเตียงเป็น 3 + ปิดขายเตียง 3 ⇒ ฐาน · ดูเวอร์ชันที่ใช้อยู่ ⇒ ผังล็อกทั้งหมด (ไม่มีแถบลากวาง/ที่จับ) + \"ไปที่ร่าง\"", async () => {
    skipNoBase();
    const p = await page({ cookie: await sess("own") });
    try {
      await p.goto(`${BASE}${VP(S1)}/${DR.id}/plan`, { waitUntil: "networkidle" });
      await p.click(tid("trips-builder-mode-list"));
      eq(await p.locator(tid("trips-builder-list-row")).count(), 8, "แถวเคบิน");
      const r0 = Number((await revOf(DR.v2!)).revision);
      await p.click(tid("trips-builder-list-add-deck"));
      await untilRev(DR.v2!, r0);
      await p.waitForSelector(`${tid("trips-builder-list-row")}[data-cabin="C9"]`);
      await p.waitForSelector(tid("trips-builder-cabin-panel"));
      const r1 = Number((await revOf(DR.v2!)).revision);
      await p.click(tid("trips-builder-berth-plus"));
      await untilRev(DR.v2!, r1);
      await builderSaved(p);
      await p.locator(tid("trips-builder-berth-sellable")).nth(2).click();
      await untilRev(DR.v2!, r1 + 1);
      await builderSaved(p);
      const bs = await q(`SELECT b.code, b.sellable FROM "VesselBerth" b JOIN "VesselCabin" c ON c.id = b."cabinId" WHERE c."versionId" = $1 AND c.code = 'C9' ORDER BY b."sortOrder"`, [DR.v2!]);
      eq(bs.map((b) => [b.code, b.sellable]), [["1", true], ["2", true], ["3", false]], "เตียง C9");
      await p.goto(`${BASE}${VP(S1)}/${DR.id}/plan?v=${DR.v1}`, { waitUntil: "networkidle" });
      eq([await p.locator(`${tid("trips-builder")}[data-editable="0"]`).count(), await p.locator(tid("trips-builder-palette-cabin")).count(), await p.locator(tid("trips-builder-resize")).count()], [1, 0, 0], "ดูเวอร์ชันที่ใช้อยู่ = ล็อก");
      await cab(p, "C1").click();
      eq([await p.locator(tid("trips-builder-code")).count(), await p.locator(tid("trips-deckplan-go-draft")).count()], [0, 1], "แผงอ่านอย่างเดียว + ไปที่ร่าง");
    } finally { await p.context().close(); }
  });
  await st("B-17", "เก็บตก b1: เรือที่เก็บแล้ว (MV-SS) ไม่มีปุ่ม \"เลิกใช้\"/ย้ายทริป · ตารางประเภทเคบินที่ 1024 ไม่ล้น (ไม่ต้องเลื่อนแนวนอน) · ช่องวันเริ่มใช้แสดงวันแบบไทยเต็ม (พ.ศ.) ในช่อง", async () => {
    skipNoBase();
    const ck = await sess("own");
    const p = await page({ cookie: ck });
    try {
      await p.goto(`${BASE}${VP(S1)}/${SS.id}/plan`, { waitUntil: "networkidle" });
      eq([await p.locator(tid("trips-deckplan-retire")).count(), await p.locator(tid("trips-deckplan-move-all")).count()], [0, 0], "เรือเก็บแล้ว");
      await p.goto(`${BASE}${VP(S1)}/${ST.id}/plan`, { waitUntil: "networkidle" });
      await p.click(tid("trips-deckplan-publish")); await p.waitForSelector(tid("trips-deckplan-publish-dialog"));
      await p.fill(tid("trips-deckplan-publish-eff"), addD(today, 40));
      const et = await txt(p, tid("trips-deckplan-publish-eff-text"));
      ok(/25\d\d/.test(et) && /[ก-๙]/.test(et), `วันไทย: ${et}`);
    } finally { await p.context().close(); }
    const w = await page({ w: 1024, cookie: ck });
    try {
      await w.goto(`${BASE}${VP(S1)}/cabin-types`, { waitUntil: "networkidle" });
      const sc = R(await w.locator(tid("trips-cabintypes-table")).evaluate((e: Element) => ({ sw: e.parentElement!.scrollWidth, cw: e.parentElement!.clientWidth })));
      ok(Number(sc.sw) <= Number(sc.cw) + 1, `ตารางล้น ${fmt(sc)}`);
      ok(await w.locator(tid("trips-cabintype-retire")).first().isVisible(), "ปุ่มเลิกใช้เห็นที่ 1024");
    } finally { await w.context().close(); }
  });

  // ═══════════════ รอบแก้ b (ผู้ตรวจโค้ด: B1 · M1 · m1 · m4) ═══════════════
  await st("B-18", "ลบเคบิน → บันทึกแล้ว → Ctrl+Z (MV-UN): ย้อนข้ามการลบที่บันทึกแล้วไม่ได้ (ปุ่มย้อนปิด + คำอธิบาย) · ไม่ติด \"บันทึกไม่สำเร็จ\" · แก้ต่อ (C7 ไปขวา 1) บันทึกได้ · โหลดใหม่ตรงกับฐาน", async () => {
    skipNoBase();
    const p = await page({ cookie: await sess("own") });
    try {
      await p.goto(`${BASE}${VP(S1)}/${UN.id}/plan`, { waitUntil: "networkidle" });
      const r0 = Number((await revOf(UN.v2!)).revision);
      await cab(p, "C8").click(); await p.click(tid("trips-builder-delete"));
      const r1 = await untilRev(UN.v2!, r0); await builderSaved(p);
      await p.keyboard.press("Control+z"); await sleep(2500);
      const st0 = await p.locator(tid("trips-builder")).getAttribute("data-status");
      ok(st0 !== "failed" && st0 !== "stale" && (await p.locator(tid("trips-builder-stale")).count()) === 0 && (await p.locator(tid("trips-builder-error")).count()) === 0, `สถานะหลัง Ctrl+Z: ${st0}`);
      ok((await p.locator(tid("trips-builder-undo")).isDisabled()) && (await p.locator(tid("trips-builder-undo-cut")).count()) === 1, "ย้อนปิด + คำอธิบาย");
      eq([Number((await revOf(UN.v2!)).revision), (await q(`SELECT 1 FROM "VesselCabin" WHERE "versionId" = $1 AND code = 'C8'`, [UN.v2!])).length], [r1, 0], "ฐานไม่เปลี่ยน · C8 ถูกลบ");
      await cab(p, "C7").click(); await p.keyboard.press("ArrowRight");
      await untilRev(UN.v2!, r1); await builderSaved(p);
      eq(R(await layOf(UN.v2!, "C7")).x, 1, "แก้ต่อบันทึกได้");
      await p.reload({ waitUntil: "networkidle" });
      eq([await cab(p, "C7").getAttribute("data-x"), await p.locator(`${tid("trips-builder-cabin")}[data-cabin="C8"]`).count()], ["1", 0], "โหลดใหม่ตรง");
    } finally { await p.context().close(); }
  });
  await st("B-19", "ออกจากหน้าด้วยเมนูข้างทันทีหลังแก้ (MV-NV): ลาก C8 แล้วคลิก \"หน้าหลัก\" ในเมนูข้างก่อนพ้นช่วงหน่วง ⇒ บันทึกก่อนออก · กลับมาที่ผัง งานอยู่ (C8 x=6)", async () => {
    skipNoBase();
    const p = await page({ cookie: await sess("own") });
    try {
      await p.goto(`${BASE}${VP(S1)}/${NV.id}/plan`, { waitUntil: "networkidle" });
      const r0 = Number((await revOf(NV.v2!)).revision);
      const home = p.getByRole("link", { name: "หน้าหลัก", exact: true }).first();
      ok(await home.isVisible(), "เมนูข้างแสดงบนหน้านี้");
      await dragCabin(p, "C8", 4, 0);
      await home.click();
      await p.waitForURL((u: URL) => !u.pathname.endsWith("/plan"), { timeout: 30_000 });
      await untilRev(NV.v2!, r0, 5_000);
      eq(R(await layOf(NV.v2!, "C8")).x, 6, "บันทึกก่อนออก");
      await p.goto(`${BASE}${VP(S1)}/${NV.id}/plan`, { waitUntil: "networkidle" });
      eq(await cab(p, "C8").getAttribute("data-x"), "6", "กลับมางานอยู่");
    } finally { await p.context().close(); }
  });
  await st("B-20", "ลากเคบินใหม่ค้างข้ามจังหวะบันทึก (MV-DG): เพิ่มเคบินจากแถบซ้าย (C9 · ยังเป็นแถวชั่วคราว) แล้วจับลากค้างไว้จนบันทึกเสร็จ (แถวได้ id จริง) แล้วปล่อยไปขวา 2 ช่อง ⇒ วางได้ + บันทึก (ฐาน C9 x=6)", async () => {
    skipNoBase();
    const p = await page({ cookie: await sess("own") });
    try {
      await p.goto(`${BASE}${VP(S1)}/${DG.id}/plan`, { waitUntil: "networkidle" });
      const r0 = Number((await revOf(DG.v2!)).revision);
      await p.locator(tid("trips-builder-palette-cabin")).filter({ hasText: "STD" }).first().click();
      await p.waitForSelector(`${tid("trips-builder-cabin")}[data-cabin="C9"]`);
      eq(await cab(p, "C9").getAttribute("data-x"), "4", "C9 ช่องว่างแรก");
      const b = R(await cab(p, "C9").boundingBox()); const cw = Number(await p.locator(tid("trips-builder-canvas")).getAttribute("data-cell-w"));
      const x0 = Number(b.x) + 18, y0 = Number(b.y) + 18;
      await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move(x0 + cw / 2, y0, { steps: 3 });
      const r1 = await untilRev(DG.v2!, r0); // บันทึกการเพิ่ม C9 เสร็จระหว่างลากค้าง
      await sleep(1200);
      await p.mouse.move(x0 + 2 * cw, y0, { steps: 5 }); await p.mouse.up();
      await untilRev(DG.v2!, r1); await builderSaved(p);
      eq(R(await layOf(DG.v2!, "C9")).x, 6, "วางได้หลังได้ id จริง");
    } finally { await p.context().close(); }
  });
  await st("B-21", "ทิ้งร่างขณะบันทึก (MV-DC): ลาก C8 แล้วกดทิ้งร่าง + ยืนยันระหว่างบันทึก ⇒ รอคำขอบันทึกให้จบแล้วทิ้งด้วย revision ล่าสุด ⇒ สำเร็จ (ไม่ STALE) · ฐานไม่มีร่าง · หน้าแสดง \"เปิดร่างใหม่\"", async () => {
    skipNoBase();
    const p = await page({ cookie: await sess("own") });
    try {
      await p.goto(`${BASE}${VP(S1)}/${DC.id}/plan`, { waitUntil: "networkidle" });
      await dragCabin(p, "C8", 4, 0);
      await p.click(tid("trips-deckplan-discard"));
      await p.waitForSelector(`${tid("trips-builder")}[data-status="saving"]`, { timeout: 5_000 }).catch(() => undefined);
      await p.click(tid("trips-deckplan-discard-confirm"));
      await p.waitForSelector(tid("trips-deckplan-open-draft"), { timeout: 30_000 });
      eq((await q(`SELECT 1 FROM "VesselDeckPlanVersion" WHERE "vesselId" = $1 AND status = 'DRAFT'`, [DC.id])).length, 0, "ไม่มีร่างแล้ว");
      eq(await p.locator(tid("trips-vessel-error")).count(), 0, "ไม่มีข้อความผิด");
    } finally { await p.context().close(); }
  });

  // ═══════════════ รอบแก้หลังนักล่า (H1 · M2) ═══════════════
  await st("B-22", "แท็บเล็ตสัมผัส (hasTouch · CDP touch · 1024 · MV-TC): ลาก C8 ลง 1 แถวด้วยนิ้ว ⇒ ย้ายจริง + บันทึก (y=2) · แตะเลือกแล้วลากมุมปรับขนาดลง 1 แถว ⇒ สูง 2 + บันทึก · ไม่มี pointercancel", async () => {
    skipNoBase();
    const p = await page({ w: 1024, cookie: await sess("own"), touch: true });
    try {
      await p.goto(`${BASE}${VP(S1)}/${TC.id}/plan`, { waitUntil: "networkidle" });
      await p.evaluate("(() => { window.__pc = 0; window.__ev = []; for (const t of ['pointerdown','pointermove','pointerup','pointercancel']) document.addEventListener(t, (e) => { if (t === 'pointercancel') window.__pc++; window.__ev.push(t[7] + (e.target.closest && e.target.closest('[data-testid=trips-builder-cabin]') ? 'c' : '')); }, true); })()");
      const evs = async () => String((await p.evaluate("window.__ev.join('')")) ?? "").replace(/(m+)/g, (m: string) => `m${m.length}`);
      const cdp = await p.context().newCDPSession(p);
      const swipe = async (x: number, y: number, dx: number, dy: number) => {
        await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }); await sleep(120);
        for (let i = 1; i <= 12; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x + (dx * i) / 12, y: y + (dy * i) / 12 }] }); await sleep(20); }
        await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); await sleep(300);
      };
      await cab(p, "C8").evaluate((e: HTMLElement) => e.scrollIntoView({ block: "center" })); await sleep(300);
      const r0 = Number((await revOf(TC.v2!)).revision);
      const b = R(await cab(p, "C8").boundingBox());
      await swipe(Number(b.x) + 18, Number(b.y) + 18, 0, 80);
      const r1 = await untilRev(TC.v2!, r0).catch(async (e: unknown) => { throw new AssertFail(`${errMsg(e)} · events ${await evs()}`); }); await builderSaved(p);
      eq([R(await layOf(TC.v2!, "C8")).x, R(await layOf(TC.v2!, "C8")).y], [2, 2], "ลากลงด้วยนิ้ว");
      await cab(p, "C8").evaluate((e: HTMLElement) => e.scrollIntoView({ block: "center" })); await sleep(300); // หลังย้ายลง เคบินเลยขอบจอ (สัมผัสนอกจอไม่ได้)
      const b2 = R(await cab(p, "C8").boundingBox());
      await swipe(Number(b2.x) + 18, Number(b2.y) + 18, 0, 0); // แตะเลือก
      await p.waitForSelector(tid("trips-builder-resize"));
      const h = R(await p.locator(tid("trips-builder-resize")).boundingBox());
      await swipe(Number(h.x) + Number(h.width) / 2, Number(h.y) + Number(h.height) / 2, 0, 80);
      await untilRev(TC.v2!, r1); await builderSaved(p);
      eq(R(await layOf(TC.v2!, "C8")).h, 2, "ปรับความสูงด้วยนิ้ว");
      eq(await p.evaluate("window.__pc"), 0, "pointercancel");
    } finally { await p.context().close(); }
  });
  await st("B-23", "ไม่พบเรือ (M2): id มั่ว · เรือของหน่วยอื่น · ประเภทมั่ว ⇒ หน้า \"ไม่พบเรือนี้\" ในกรอบแอป (แถบทัวร์ยังอยู่) + ปุ่มกลับรายการเรือ · สถานะและเนื้อหาเหมือนกันทุกกรณี · อังกฤษ \"Vessel not found\"", async () => {
    skipNoBase();
    const ck = await sess("own");
    const p = await page({ cookie: ck });
    try {
      const look = async (url: string) => { const r = await p.goto(`${BASE}${url}`, { waitUntil: "networkidle" }); await p.waitForSelector(tid("trips-vessel-notfound")); return [r?.status(), await txt(p, tid("trips-vessel-notfound")), await p.locator(tid("trips-vessel-notfound-back")).getAttribute("href")]; };
      const a = await look(`${VP(S1)}/vsl_doesnotexist000/plan`);
      const o = await look(`${VP(S2)}/${AE.id}/plan`);
      const c = await look(`${VP(S1)}/cabin-types/vct_doesnotexist000`);
      ok(/ไม่พบเรือนี้/.test(String(a[1])) && String(a[2]).endsWith(`${VP(S1)}`), fmt(a));
      eq([o[0], o[1]], [a[0], a[1]], "ของหน่วยอื่น = ไม่มีจริง");
      eq(c[1], a[1], "ประเภทมั่ว");
      ok((await p.locator('a[href$="/trips/products"]').count()) > 0, "อยู่ในกรอบแอป (แถบทัวร์)");
    } finally { await p.context().close(); }
    const e = await page({ cookie: await sess("own", "en") });
    try { await e.goto(`${BASE}${VP(S1)}/vsl_doesnotexist000/plan`, { waitUntil: "networkidle" }); ok(/Vessel not found/.test(await txt(e, tid("trips-vessel-notfound"))), "อังกฤษ"); } finally { await e.context().close(); }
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
