// QC — TRIPS T1.4b รอบ b · จอแผนรถรับส่ง (ตัวแก้แผนรถของรอบ ?edit=runs + ใบคนขับต่อคัน ?run=<runId>) · ภาพ ledger/design-trips/12c-* — ชุดสั้นของผู้สร้าง (ระดับเบา · ≤ 25 ข้อ)
// กลุ่ม: P บริสุทธิ์/ซอร์ส · S บริการ (ฐาน QC · ร้านชั่วคราว) · B เซิร์ฟเวอร์จริง (--base) เดินเส้นบนหน้าเว็บ + ยิง server action ตรง
// 🔴 ร้านชั่วคราว slug `trips-t14bb-*` (ผู้ใช้ `trips-t14bb-*@qc.invalid`) ลบใน finally (รวมกรณีล้มกลางทาง) + กวาดค้างตอนเริ่ม · ไม่แตะร้าน seed · ไม่ยิงเครือข่ายออก
// 🔴 ฟิกซ์เจอร์ SQL ตรง (ประกาศ): ร้าน/หน่วย/ผู้ใช้/สินค้า/รถ/รอบ · ยกเลิกรอบ (status) · ปิดใช้รถ/ปลดรถจากรอบ (ฉาก L) · โคลนแถวการจอง 200 แถว (เพดาน cuts.bookings) · ย้ายเวลาออกของรอบ (INVALID_INPUT จากเซิร์ฟเวอร์)
//    การจอง/แผน/โซน/มอบรถ ผ่านบริการจริง (quoteTrips · bookTripsNow · createPickupZone · saveVehiclePlan · assignResource)
// --shots <dir>: ถ่ายภาพ RENDER ของทุกฉากในภาพ 12c × 390/1440 (ไทย · อังกฤษเฉพาะฉากหลัก) ก่อนล้างข้อมูล (ใช้ทำภาพคู่ MOCKUP | RENDER)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-t1.4bb.mts --base http://127.0.0.1:3244 [--shots <dir>]
import { readFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-t1.4bb";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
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
const rid = (p: string) => `t14bbqc${p}${hex(5)}`;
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
const flat = (o: unknown, p = ""): [string, unknown][] => Object.entries(R(o)).flatMap(([k, v]) => (v && typeof v === "object" ? flat(v, `${p}${k}.`) : [[`${p}${k}`, v] as [string, unknown]]));
/** วันตามเวลาไทย + n วัน (YYYY-MM-DD) */
const bkkYmd = (n = 0) => new Date(Date.now() + 7 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
const bkkHm = () => new Date(Date.now() + 7 * 3_600_000).toISOString().slice(11, 16);
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);

const FILES = {
  page: "src/app/app/u/[unitSlug]/trips/departures/[departureId]/manifest/page.tsx",
  editor: "src/components/trips/ManifestRunsEditor.tsx",
  parts: "src/components/trips/ManifestRunsParts.tsx",
  model: "src/components/trips/ManifestRunsModel.ts",
  sheet: "src/components/trips/ManifestRunSheet.tsx",
  screen: "src/components/trips/ManifestScreen.tsx",
  table: "src/components/trips/ManifestTable.tsx",
  mfActions: "src/lib/modules/trips/manifest-actions.ts",
  vpActions: "src/lib/modules/trips/vehicle-plan-actions.ts",
};

// ═══════════════ P · บริสุทธิ์ + ซอร์ส ═══════════════
console.log(`\n===== ${LABEL} · ${new Date().toISOString()} =====\n── P: ฟังก์ชันบริสุทธิ์ + ซอร์ส ──`);
await st("P-1", "i18n: คีย์ manifest.runs/sheet/group/kpi/note ไทย = อังกฤษ · ไม่มีค่าว่าง · อังกฤษไม่มีอักษรไทย · ทุกคีย์ที่ซอร์สของรอบ b เรียกมีจริง · ไฟล์ของรอบ b ไม่ฝังโดเมนแพลตฟอร์ม/ไม่มี any · client ไม่ import facade/ไฟล์บริการ (เรียกผ่าน \"use server\" เท่านั้น)", () => {
  const th = JSON.parse(read("src/messages/th/trips.json")), en = JSON.parse(read("src/messages/en/trips.json"));
  const ft = flat(R(th).manifest), fe = flat(R(en).manifest);
  eq(ft.map(([k]) => k).sort(), fe.map(([k]) => k).sort(), "คีย์ manifest th/en");
  const empty = [...ft, ...fe].filter(([, v]) => typeof v !== "string" || !String(v).trim()).map(([k]) => k);
  eq(empty, [], "ค่าว่าง");
  eq(fe.filter(([k, v]) => /^(runs|sheet)\./.test(k) && /[฀-๿]/.test(String(v))).map(([k]) => k), [], "อังกฤษมีอักษรไทย");
  const keys = new Set(ft.map(([k]) => k));
  const src = [FILES.editor, FILES.parts, FILES.sheet, FILES.screen, FILES.table].map(read).join("\n");
  const used = [...new Set([...src.matchAll(/\br\(\s*"([a-zA-Z.]+)"/g)].map((m) => m[1]!).concat([...src.matchAll(/t\(\s*"manifest\.([a-zA-Z.]+)"/g)].map((m) => m[1]!)))];
  eq(used.filter((k) => !keys.has(k)), [], "คีย์ที่ซอร์สเรียกแต่ไม่มีใน messages");
  const all = Object.values(FILES);
  const bad = all.filter((f) => !read(f) || /shark\.in\.th|lekaa\.ai|https?:\/\/[a-z0-9.-]+\.[a-z]{2,}/i.test(read(f)) || /:\s*any\b|\bas\s+any\b/.test(read(f)));
  eq(bad, [], "ไฟล์ที่ฝังโดเมน/มี any/ไม่มีไฟล์");
  const client = [FILES.editor, FILES.parts, FILES.sheet, FILES.screen, FILES.table];
  const imp = client.flatMap((f) => [...read(f).matchAll(/^import\s+(?!type\b)[^;]*?from\s*"([^"]+)"/gm)].map((m) => `${f}→${m[1]}`)).filter((x) => /"?@\/lib\/modules\/trips"?$|\/(vehicle-plan|manifest|resources|pickup)$|@\/lib\/core\/db|@prisma/.test(x));
  eq(imp, [], "client import ไฟล์บริการ/ฐาน");
});
await st("P-2", "ร่างฝั่งจอ (ManifestRunsModel): ย้ายเข้ารถแทรกตามเวลา · เติมค่าเสนอเฉพาะช่องว่าง (ไม่ทับที่แก้) · ตรวจช่อง (หลังเวลาออก/คืนก่อน/จุดว่าง/เบอร์ในหมายเหตุ) · path ของบริการ → ช่อง · สิ่งที่ลูกค้าได้รับเปลี่ยน (มาเอง ↔ ยังไม่จัด ไม่นับ)", async () => {
  const M = (await import("../src/components/trips/ManifestRunsModel")) as unknown as Rec;
  const f = (n: string) => M[n] as AnyFn;
  const vm = {
    version: 1, runs: [{ id: "r1", resourceId: "v1", vehicleName: "รถตู้ 1", seats: 10, driverName: null, endPlace: null, endTime: null, stops: [{ bookingId: "a", place: "A", note: null, time: "06:45" }, { bookingId: "b", place: "B", note: "ล็อบบี้", time: "07:25" }], people: 0, over: false, assigned: true, active: true }],
    self: [{ bookingId: "s", place: "ท่าเรือ", note: null, time: "08:00" }], unassigned: [{ bookingId: "m", code: "X", bookerName: null, seats: 2, hint: "ป่าตอง ซีวิว", zoneId: "z", createdAt: "2027-01-01T00:00:00Z" }, { bookingId: "n", code: "Y", bookerName: null, seats: 1, hint: null, zoneId: null, createdAt: "2027-01-01T00:00:00Z" }],
    defaults: { stops: [{ bookingId: "m", time: "07:10", place: "ป่าตอง ซีวิว", source: "ZONE" }, { bookingId: "n", time: null, place: "", source: "NONE" }], self: { time: "08:00", place: "ท่าเรือ" } },
    bookings: { a: { seats: 4 }, b: { seats: 3 }, s: { seats: 2 }, m: { seats: 2, hint: "ป่าตอง ซีวิว" }, n: { seats: 1, hint: null } },
  };
  const d0 = f("draftOf")(vm) as Rec;
  const mv = f("moveTo")(d0, "m", "r1", f("fillFor")(d0, vm, "m", "r1")) as Rec;
  const run = A(R(mv.draft).runs)[0]!;
  eq([A(run.stops).map((s) => [s.bookingId, s.time, s.place, s.proposed]), mv.pos], [[["a", "06:45", "A", false], ["m", "07:10", "ป่าตอง ซีวิว", true], ["b", "07:25", "B", false]], 2], "แทรกตามเวลา + ค่าเสนอ");
  const mv2 = f("moveTo")(R(mv.draft), "n", "r1", f("fillFor")(R(mv.draft), vm, "n", "r1")) as Rec;
  const edited = f("patchStop")(R(mv2.draft), "a", { time: "06:50" }) as Rec;
  const pf = f("proposeFill")(edited, vm) as Rec;
  eq(A(A(R(pf.draft).runs)[0]!.stops).map((s) => [s.bookingId, s.time]), [["a", "06:50"], ["m", "07:10"], ["b", "07:25"], ["n", ""]], "เติมไม่ทับที่แก้ · เวลาว่างท้าย");
  const errs = f("errorsOf")({ runs: [{ key: "r1", driverName: "", endPlace: "", endTime: "", active: true, stops: [{ bookingId: "a", time: "08:30", place: "A", note: "", proposed: false }, { bookingId: "b", time: "23:40", place: " ", note: "โทร 081-234-5678", proposed: false }] }], self: [{ bookingId: "s", time: "", place: "x", note: "", proposed: false }], none: [], staleCleared: false }, "08:00") as Map<string, Rec>;
  eq([...errs.entries()].map(([k, v]) => [k, v.k]).sort(), [["a.time", "runs.err.timeAfterDepart"], ["b.note", "runs.err.hasPhone"], ["b.place", "runs.err.placeRequired"], ["b.time", "runs.err.timePrevDay"], ["s.time", "runs.err.timeRequired"]], "ตรวจช่อง");
  eq([f("looksSensitive")("ล็อบบี้"), f("looksSensitive")("บ้านเลขที่ 12/4"), f("looksSensitive")("ห้อง 1203"), f("looksSensitive")("AA1234567")], [false, false, true, true], "หมายเหตุอ่อนไหว");
  eq([f("fieldOfPath")(R(mv.draft), "runs[0].stops[1].time"), f("fieldOfPath")(R(mv.draft), "self[0].place"), f("fieldOfPath")(R(mv.draft), "runs[0].resourceId")], ["m.time", "s.place", "r1.inactive"], "path → ช่อง");
  const toSelf = f("moveTo")(d0, "m", "self", f("fillFor")(d0, vm, "m", "self")) as Rec;
  const toRun = f("moveTo")(d0, "s", "r1", f("fillFor")(d0, vm, "s", "r1")) as Rec;
  eq([A(f("changedFactsOf")(d0, R(toSelf.draft))).length, A(f("changedFactsOf")(d0, R(toRun.draft))).map((x) => x.bookingId)], [0, ["s"]], "ลูกค้าได้รับเปลี่ยน");
});

await st("P-3", "มติรอบ 5 (ร่างฝั่งจอ): ข้อ 1 เอารถออกแล้วเพิ่มคืน ⇒ key/id เดิม (payload มี id · ไม่นับเป็นเพิ่ม/เอาออก) · ไม่มีในแผนเดิม ⇒ new-<id> · ข้อ 4 จัดรูปเวลาทั้งร่าง (730 ⇒ 07:30 · ไม่เปลี่ยน ⇒ ตัวเดิม) · ข้อ 3 เหตุตรง (เบอร์/อีเมล/ห้อง/เอกสาร) · ช่วงเวลา 07.30-08.00 ไม่ใช่เบอร์ · @ เดี่ยวไม่ใช่อีเมล · จุดรับที่มีรูปเบอร์ ⇒ แดง", async () => {
  const M = (await import("../src/components/trips/ManifestRunsModel")) as unknown as Rec;
  const f = (n: string) => M[n] as AnyFn;
  const vm = { version: 3, runs: [{ id: "r1", resourceId: "v1", vehicleName: "รถตู้ 1", seats: 10, driverName: "พี่ชัย", endPlace: "ท่าเรือ", endTime: "07:50", stops: [{ bookingId: "a", place: "A", note: null, time: "06:45" }], people: 4, over: false, assigned: true, active: true }], self: [], unassigned: [], defaults: { stops: [], self: { time: "08:00", place: "ท่าเรือ" } }, bookings: { a: { seats: 4 } } };
  const d0 = f("draftOf")(vm) as Rec;
  const van = { id: "v1", name: "รถตู้ 1", seats: 10, assigned: true }, set = { driverName: "พี่หนุ่ม", endPlace: "", endTime: "" };
  const back = f("addRun")(f("removeRun")(d0, "r1"), van, set, d0) as Rec;
  const r = A(back.runs)[0]!;
  eq([r.key, r.id, A(r.stops).length, r.driverName, back.none], ["r1", "r1", 0, "พี่หนุ่ม", ["a"]], "เพิ่มคืน = key/id เดิม · จุดว่าง · ค่าตั้งใหม่");
  eq(A(R(f("payloadOf")(back)).runs)[0]!.id, "r1", "payload ส่ง id เดิม");
  eq(A(f("changesOf")(d0, back)).map((c) => c.kind).filter((k) => k === "added" || k === "removed"), [], "ไม่นับเพิ่ม/เอาออก");
  const fresh = f("addRun")(f("removeRun")(d0, "r1"), van, set) as Rec;
  eq([A(fresh.runs)[0]!.key, A(fresh.runs)[0]!.id], ["new-v1", null], "ไม่มีแผนเดิม ⇒ new-");
  const raw = { ...d0, runs: [{ ...A(d0.runs)[0]!, endTime: "750", stops: [{ bookingId: "a", place: "A", note: "", time: "640", proposed: false }] }] };
  const n = f("normDraft")(raw) as Rec;
  eq([A(A(n.runs)[0]!.stops)[0]!.time, A(n.runs)[0]!.endTime, f("normDraft")(d0) === d0], ["06:40", "07:50", true], "จัดรูปเวลา");
  const so = f("sensitiveOf");
  eq(["รับ 07.30-08.00 หน้าล็อบบี้", "7:30-8:00", "@ล็อบบี้", "LINE @shark", "บ้านเลขที่ 12/4", "โทร 081-234-5678", "081.234.5678", "+66 81 234 5678", "ติดต่อ a@b.co", "ห้อง 1203", "AA1234567"].map((x) => so(x)), [null, null, null, null, null, "phone", "phone", "phone", "email", "room", "doc"], "เหตุ");
  const errs = f("errorsOf")({ runs: [{ key: "r1", driverName: "a@b.co", endPlace: "", endTime: "", active: true, stops: [{ bookingId: "a", time: "07:00", place: "โทร 0812345678", note: "รับ 07.30-08.00", proposed: false }, { bookingId: "b", time: "07:10", place: "Patong Room Inn", note: "ห้อง 12", proposed: false }] }], self: [], none: [], staleCleared: false }, "08:00") as Map<string, Rec>;
  eq([...errs.entries()].map(([k, v]) => [k, v.k]).sort(), [["a.place", "runs.err.hasPhonePlace"], ["b.note", "runs.err.hasRoom"], ["r1.driver", "runs.err.hasEmail"]], "ตรวจช่องตามเหตุ");
  const ed = read(FILES.editor), parts = read(FILES.parts);
  ok(/expectedVersion: base\b/.test(ed) && !/idem\.current = null/.test(ed) && /typeof c\.randomUUID === "function"/.test(ed) && /errOf=\{settingsErr\}/.test(ed) && !/errs=\{\{\}\}/.test(parts), "ซอร์ส: CAS ด้วย base · ไม่ล้างคีย์หลังสำเร็จ · ตัวสำรอง randomUUID · กล่องเพิ่มรถใช้ตัวตรวจ");
});

// ═══════════════ ฟิกซ์เจอร์ ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await pool.query<T>(sql, p)).rows;
const SLUG = "trips-t14bb-", EMAIL = "trips-t14bb-";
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
    const us = (await q<{ id: string }>(`SELECT id FROM "BusinessUnit" WHERE "tenantId" = ANY($1::text[])`, [tids])).map((r) => r.id);
    for (const t of [...tids, ...us]) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`trips:%:${t}:%`]).catch(() => undefined);
    let pending = tables;
    for (let i = 0; i < 14 && pending.length; i++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
    if (pending.length) console.log(`  ⚠️ ลบไม่หมด: ${pending.join(", ")}`);
    await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]).catch((e: unknown) => console.log(`  ⚠️ ลบร้าน: ${errMsg(e)}`));
  }
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Membership", "Session"]) await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]).catch(() => undefined); await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]).catch(() => undefined); }
}

let exit = 1;
let BR: Any = null;
try {
  await cleanup();
  console.log("\n── S: บริการ (ร้านชั่วคราว) ──");
  const TRI = (await import("@/lib/modules/trips")) as unknown as Rec;
  const SET = (await import("@/lib/core/settings")) as unknown as Rec;
  const fn = (n: string, m: Rec = TRI) => { const f = m[n]; if (typeof f !== "function") throw new AssertFail(`ไม่มี ${n}`); return f as AnyFn; };
  const call = async (n: string, ...a: unknown[]): Promise<Rec> => { try { return R(await fn(n)(...a)); } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };
  const tA = rid("ta"), tB = rid("tb"), U1 = rid("u1"), U2 = rid("u2"), UB = rid("ub");
  const SA = `${SLUG}${STAMP}`, SB = `${SLUG}${STAMP}-b`;
  await ins("Tenant", { id: tA, name: "อันดามันไดฟ์", slug: SA, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(tA);
  await ins("Tenant", { id: tB, name: "ร้านอื่น", slug: SB, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(tB);
  for (const [u, t, name] of [[U1, tA, "อันดามันไดฟ์"], [U2, tA, "ทัวร์กระบี่"], [UB, tB, "ทัวร์"]] as const) await ins("BusinessUnit", { id: u, tenantId: t, type: "TRIPS", status: "ACTIVE", name, slug: `${SLUG}${u.slice(-6)}-${STAMP}`, settings: { timezone: "Asia/Bangkok" }, updatedAt: new Date() });
  const unitSlug = async (u: string) => (await q<{ slug: string }>(`SELECT slug FROM "BusinessUnit" WHERE id = $1`, [u]))[0]!.slug;
  const USR: Record<string, string> = {};
  const P_VIEW = { "trips.departure.view": true, "trips.passenger.view": true };
  const P_EDIT = { ...P_VIEW, "trips.departure.edit": true };
  const mkUser = async (tenant: string, k: string, role: string, perms: Rec, unitAccess: string[], name: string) => {
    const id = rid(`us${k}`); USR[k] = id;
    await ins("User", { id, email: `${EMAIL}${k}-${STAMP}@qc.invalid`, name, updatedAt: new Date() });
    await ins("Membership", { id: rid("mb"), userId: id, tenantId: tenant, role, unitAccess, permissions: perms, acceptedAt: new Date(), updatedAt: new Date() });
  };
  await mkUser(tA, "own", "OWNER", {}, ["*"], "นภา ศรีสุข");
  await mkUser(tA, "ed", "STAFF", P_EDIT, [U1], "มะลิ");
  await mkUser(tA, "vw", "STAFF", P_VIEW, [U1], "ผู้ดู");
  await mkUser(tA, "nv", "STAFF", { "trips.departure.view": true }, [U1], "ดูรอบอย่างเดียว");
  await mkUser(tA, "a2", "STAFF", P_EDIT, [U2], "หน่วยอื่น");
  await mkUser(tB, "ob", "OWNER", {}, ["*"], "เจ้าของ B");
  const ctx = (k: string, t = tA) => ({ tenantId: t, actorUserId: USR[k]! });
  const setV = async (t: string, own: string, changes: Rec[]) => { const r = R(await fn("setSettings", SET)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: USR[own] }, { tenantId: t }, changes, { ackLegalWarn: true })); ok(r.ok === true, `setSettings ${fmt(r)}`); };
  type Prod = { id: string; opt: string; unit: string; tenant: string; adult: string; child: string };
  const PRD: Record<string, Prod> = {};
  const mkProd = async (k: string, t: string, u: string, th: string, en: string) => {
    const id = rid(`p${k}`), opt = rid(`o${k}`);
    await ins("TripProduct", { id, tenantId: t, unitId: u, slug: `${k}-${STAMP}`.toLowerCase(), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: { th, en }, body: {}, currency: "THB", deepDive: false, crossBorder: false, meetingPoint: { text: { th: "ท่าเรืออ่าวฉลอง", en: "Chalong Pier" } }, updatedAt: new Date() });
    await ins("TripOption", { id: opt, tenantId: t, unitId: u, productId: id, name: { th: "ร่วมกลุ่ม", en: "Join-in" }, durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    const adult = await ins("TripPaxType", { id: rid("pta"), tenantId: t, unitId: u, productId: id, code: "ADULT", label: { th: "ผู้ใหญ่", en: "Adult" }, countsCapacity: true, active: true, sortOrder: 0, updatedAt: new Date() });
    const child = await ins("TripPaxType", { id: rid("ptc"), tenantId: t, unitId: u, productId: id, code: "CHILD", label: { th: "เด็ก", en: "Child" }, countsCapacity: true, active: true, sortOrder: 1, updatedAt: new Date() });
    for (const [pt, amt] of [[adult, 150_000], [child, 100_000]] as const) await ins("TripPrice", { id: rid("pr"), tenantId: t, unitId: u, productId: id, optionId: null, paxTypeId: pt, cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amt, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PRD[k] = { id, opt, unit: u, tenant: t, adult, child };
  };
  await mkProd("PA", tA, U1, "เกาะราชาใหญ่ เดย์ทริป", "Racha Yai day trip");
  await mkProd("PP", tA, U1, "เกาะพีพี สปีดโบ๊ท", "Phi Phi speedboat");
  await mkProd("PB", tB, UB, "ทริปร้านอื่น", "Other shop trip");
  const VATREG = { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 };
  const PAXF = ["fullName", "nationality", "dob", "sex", "docType", "docNumber", "docExpiry", "phone", "birthPlace", "certLevel", "diveCount", "lastDiveAt", "finSize", "allergies", "pickupHotel"];
  const fields = Object.fromEntries(PAXF.map((k) => [k, k === "fullName" ? "REQUIRED" : k === "pickupHotel" ? "OPTIONAL" : "OFF"]));
  const us = (unit: string, key: string, value: unknown): Rec => ({ key, scope: "UNIT", scopeId: unit, value });
  const ps = (k: string, key: string, value: unknown): Rec => ({ key, scope: "PRODUCT", scopeId: PRD[k]!.id, value });
  await setV(tA, "own", [us(U1, "trips.tax.vatRegistered", VATREG), ps("PA", "trips.pax.fields", fields), ps("PA", "trips.waiver.requiredFor", "NONE"), ps("PP", "trips.waiver.requiredFor", "NONE")]);
  await setV(tB, "ob", [us(UB, "trips.tax.vatRegistered", VATREG), ps("PB", "trips.waiver.requiredFor", "NONE")]);
  const ZN: Record<string, string> = {};
  for (const [k, z] of Object.entries({ zin: { kind: "ZONE", name: { th: "ในเขต", en: "In zone" }, pickupOffsetMin: 75, windowMin: 50, surchargeSatang: 0 }, zout: { kind: "ZONE", name: { th: "นอกเขต", en: "Out zone" }, pickupOffsetMin: 105, windowMin: 25, surchargeSatang: 15_000 }, zself: { kind: "SELF", name: { th: "มาเอง", en: "Own way" }, pickupOffsetMin: 0, windowMin: 0, surchargeSatang: 0 } })) {
    const r = await call("createPickupZone", ctx("own"), { unitId: U1, areas: null, ...z }); ok(r.ok === true, `createPickupZone ${k}: ${fmt(r)}`); ZN[k] = String(r.id);
  }
  const VAN: Record<string, string> = {};
  for (const [k, name, seats] of [["v1", "รถตู้ 1", 10], ["v2", "รถตู้ 2", 10], ["v3", "รถตู้ 3", 12], ["v4", "รถตู้ 4", null]] as const) VAN[k] = await ins("TripResource", { id: rid(`r${k}`), tenantId: tA, unitId: U1, kind: "VAN", name, seats, active: true, updatedAt: new Date() });
  const mkDep = async (k: string, date: string, hm: string): Promise<string> => {
    const p = PRD[k]!; const startsAt = BKK(date, hm); const id = rid("d");
    await ins("TripDeparture", { id, tenantId: p.tenant, unitId: p.unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 8 * 3_600_000), status: "OPEN", capacity: 60, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    return id;
  };
  type Bk = { id: string; code: string; phone: string; name: string };
  const mkBooking = async (k: string, dep: string, name: string, adults: number, children: number, o: { zone?: string; hotel?: string } = {}): Promise<Bk> => {
    const p = PRD[k]!;
    const c = { tenantId: p.tenant, unitId: p.unit, channel: "COUNTER", actor: { kind: "STAFF", userId: USR[p.tenant === tB ? "ob" : "own"] }, now: new Date(), locale: "th" };
    const pax = [{ paxTypeId: p.adult, qty: adults }, ...(children ? [{ paxTypeId: p.child, qty: children }] : [])];
    const lines = [{ productKind: "TRIP", unitId: p.unit, productId: p.id, slotId: dep, optionId: p.opt, pax, extras: [], ...(o.zone ? { pickupZoneId: o.zone } : {}) }];
    const quote = R(await fn("quoteTrips")(c, { lines }, {}));
    ok(quote.ok === true, `quoteTrips ${fmt(quote)}`); const qv = R(quote.value);
    const phone = `08${String(10_000_000 + (Number.parseInt(hex(3), 16) % 89_999_999)).slice(-8)}`;
    const passengers = [...Array.from({ length: adults }, (_, i) => ({ name: `${name} ${i + 1}`, paxTypeId: p.adult })), ...Array.from({ length: children }, (_, i) => ({ name: `ลูก ${name} ${i + 1}`, paxTypeId: p.child }))];
    const r = R(await fn("bookTripsNow")(c, { quote: { lines }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `n${hex(6)}`, booker: { name, phone }, pay: { method: "PAY_LATER" }, passengers }, {}));
    ok(r.ok === true, `bookTripsNow ${name}: ${fmt(r)}`);
    const ref = A(r.value)[0] ?? {}; const id = String(ref.bookingId);
    if (o.hotel) await pool.query(`UPDATE "TripPassenger" SET answers = COALESCE(answers, '{}'::jsonb) || jsonb_build_object('v', 1, 'rev', 1, 'fields', jsonb_build_object('pickupHotel', $2::text)) WHERE id = (SELECT id FROM "TripPassenger" WHERE "bookingId" = $1 ORDER BY "createdAt", id LIMIT 1)`, [id, o.hotel]);
    return { id, code: String(ref.code), phone, name };
  };
  const save = async (who: string, dep: string, body: Rec, unit = U1) => call("saveVehiclePlan", ctx(who), { unitId: unit, departureId: dep, idempotencyKey: `k${hex(6)}`, ...body });
  const planVersion = async (dep: string) => Number((await q<{ v: number }>(`SELECT version AS v FROM "TripPickupPlan" WHERE "departureId" = $1`, [dep]))[0]?.v ?? 0);
  const runRows = async (dep: string) => q<{ id: string; resourceId: string; stops: Rec[]; driverName: string | null }>(`SELECT id, "resourceId", stops, "driverName" FROM "TripVehicleRun" WHERE "departureId" = $1 ORDER BY "createdAt", id`, [dep]);
  const S = (b: Bk, time: string, place: string, note: string | null = null) => ({ bookingId: b.id, place, note, time });

  // ── D1 ฉากหลัก (ตัวอย่าง ข ของใบ / ภาพ 12c §1) ──
  const DATE1 = bkkYmd(20);
  const D1 = await mkDep("PA", DATE1, "08:00");
  const B: Record<string, Bk> = {};
  B.som = await mkBooking("PA", D1, "สมชาย ใจดี", 4, 0, { zone: ZN.zin, hotel: "ป่าตอง เมอร์ลิน" });
  B.jon = await mkBooking("PA", D1, "Jonas Weber", 2, 0, { zone: ZN.zin, hotel: "กะรน ซี แซนด์" });
  B.pat = await mkBooking("PA", D1, "ภัทรา สายใจ", 2, 1, { zone: ZN.zin, hotel: "กะตะ บีช รีสอร์ต" });
  B.ann = await mkBooking("PA", D1, "Anna Schmidt", 2, 0, { zone: ZN.zout, hotel: "กมลา บีช โฮเทล" });
  B.sar = await mkBooking("PA", D1, "Sarah Lee", 2, 1, { zone: ZN.zin, hotel: "ฉลอง วิลล่า" });
  B.che = await mkBooking("PA", D1, "Chen Yu", 2, 0, { zone: ZN.zself });
  B.wit = await mkBooking("PA", D1, "วิทยา พรหมมา", 1, 0, { zone: ZN.zself });
  const s1 = await save("ed", D1, { expectedVersion: 0, runs: [
    { resourceId: VAN.v1, driverName: "พี่ชัย", endPlace: "ท่าเรืออ่าวฉลอง", endTime: "07:50", stops: [S(B.som, "06:45", "ป่าตอง เมอร์ลิน", "ล็อบบี้"), S(B.jon, "07:10", "กะรน ซี แซนด์", "หน้าโรงแรม"), S(B.pat, "07:25", "กะตะ บีช รีสอร์ต", "ล็อบบี้")] },
    { resourceId: VAN.v2, driverName: "พี่หนุ่ม", endPlace: "ท่าเรืออ่าวฉลอง", endTime: "07:50", stops: [S(B.ann, "06:15", "กมลา บีช โฮเทล", "ล็อบบี้"), S(B.sar, "07:35", "ฉลอง วิลล่า", "บ้านเลขที่ 12/4")] }],
    self: [S(B.che, "08:00", "ท่าเรืออ่าวฉลอง"), S(B.wit, "08:00", "ท่าเรืออ่าวฉลอง")] });
  ok(s1.ok === true, `แผน D1 ${fmt(s1)}`);
  await sleep(1100);
  B.mik = await mkBooking("PA", D1, "Mika Tanaka", 2, 0, { zone: ZN.zin, hotel: "ป่าตอง ซีวิว" });
  const RUNS1 = await runRows(D1); const RUN1 = RUNS1.find((x) => x.resourceId === VAN.v1)!.id, RUN2 = RUNS1.find((x) => x.resourceId === VAN.v2)!.id;
  // รอบชน (ฉาก G): พีพี เวลาเดียวกัน มีรถตู้ 3
  const D5 = await mkDep("PP", DATE1, "07:30");
  ok(R(await call("assignResource", ctx("own"), { unitId: U1, departureId: D5, resourceId: VAN.v3 })).ok === true, "มอบรถตู้ 3 ให้รอบพีพี");
  // D2 ยังไม่เคยจัด (ฉาก N) · D3 ยกเลิก (ฉาก K) · D6 รถปิดใช้/ปลดแล้ว (ฉาก L) · D7 การจองเกิน 200 · DB ร้านไม่มีรถ (ฉาก L ซ้าย)
  const D2 = await mkDep("PA", bkkYmd(21), "08:00");
  for (const [n, a, z, h] of [["Anna Schmidt", 2, ZN.zout, "กมลา บีช โฮเทล"], ["สมชาย ใจดี", 4, ZN.zin, "ป่าตอง เมอร์ลิน"], ["Chen Yu", 2, ZN.zself, ""]] as const) await mkBooking("PA", D2, n, a, 0, { zone: z, ...(h ? { hotel: h } : {}) });
  const D3 = await mkDep("PA", bkkYmd(22), "08:00");
  const b3 = await mkBooking("PA", D3, "Jonas Weber", 2, 0, { zone: ZN.zin, hotel: "กะรน ซี แซนด์" });
  ok((await save("ed", D3, { expectedVersion: 0, runs: [{ resourceId: VAN.v1, driverName: "พี่ชัย", stops: [S(b3, "07:10", "กะรน ซี แซนด์")] }], self: [] })).ok === true, "แผน D3");
  await q(`UPDATE "TripDeparture" SET status = 'CANCELLED' WHERE id = $1`, [D3]);
  const D6 = await mkDep("PA", bkkYmd(23), "08:00");
  const b6a = await mkBooking("PA", D6, "สมชาย ใจดี", 4, 0, { zone: ZN.zin, hotel: "ป่าตอง เมอร์ลิน" }), b6b = await mkBooking("PA", D6, "Anna Schmidt", 2, 0, { zone: ZN.zout, hotel: "กมลา บีช โฮเทล" });
  ok((await save("ed", D6, { expectedVersion: 0, runs: [{ resourceId: VAN.v4, stops: [S(b6a, "06:45", "ป่าตอง เมอร์ลิน")] }, { resourceId: VAN.v2, stops: [S(b6b, "06:15", "กมลา บีช โฮเทล")] }], self: [] })).ok === true, "แผน D6");
  const D7 = await mkDep("PA", bkkYmd(24), "08:00");
  const b7 = await mkBooking("PA", D7, "Sarah Lee", 2, 0, { zone: ZN.zin, hotel: "ฉลอง วิลล่า" });
  const DB = await mkDep("PB", DATE1, "08:00");
  const bB = await mkBooking("PB", DB, "ลูกค้าร้านอื่น", 2, 0);
  // D4 หลังข้อความเตือน (ฉาก J): รอบวันนี้ 23:50 — ข้อความเตือนของรอบวันนี้ออกไปแล้วตั้งแต่ 17:00 เมื่อวาน
  let canJ = bkkHm() < "22:30";
  let D4 = "", b4: Bk | null = null, whyJ = "เวลาไทยเลย 22:30 — สร้างรอบวันนี้ไม่ได้";
  if (canJ) {
    try {
      // จองล่วงหน้าตามปกติ แล้วย้ายรอบมาเป็นคืนนี้ 23:50 ด้วย SQL (ประกาศ) — เส้นจองปิดรับรอบวันนี้แล้ว
      D4 = await mkDep("PA", bkkYmd(30), "23:50");
      b4 = await mkBooking("PA", D4, "Jonas Weber", 2, 0, { zone: ZN.zin, hotel: "กะรน ซี แซนด์" });
      await mkBooking("PA", D4, "Mika Tanaka", 2, 0, { zone: ZN.zin, hotel: "ป่าตอง ซีวิว" });
      ok((await save("ed", D4, { expectedVersion: 0, runs: [{ resourceId: VAN.v3, driverName: "พี่เอก", stops: [S(b4, "22:30", "กะรน ซี แซนด์", "หน้าโรงแรม")] }], self: [] })).ok === true, "แผน D4");
      const st4 = BKK(bkkYmd(0), "23:50");
      await q(`UPDATE "TripDeparture" SET "localDate" = $2::date, "startsAt" = $3, "endsAt" = $4, "cutoffAt" = $3 WHERE id = $1`, [D4, bkkYmd(0), st4, new Date(st4.getTime() + 8 * 3_600_000)]);
      await q(`UPDATE "TripBooking" SET "travelDate" = $2::date WHERE "departureId" = $1`, [D4, bkkYmd(0)]).catch(() => undefined);
    } catch (e) { canJ = false; whyJ = `จองรอบวันนี้ไม่ได้ (${errMsg(e).slice(0, 120)})`; }
  }
  const dep = { tA, U1, D1 };
  void dep;

  await st("S-1", "recordManifestPrint + runId (ใบ §4): ผู้ดู (ดูรอบ ∧ ดูผู้เดินทาง) ⇒ 1 แถว trips.manifest.printed after = {departureId, purpose MANIFEST, passengers = ผู้เดินทางของรถคันนั้น 9, scope RUN, runId} · runId ของรอบอื่น/มั่ว ⇒ NOT_FOUND · ดูรอบอย่างเดียว/หน่วยอื่น/ร้านอื่น ⇒ ไม่ผ่าน · ไม่มี audit เพิ่มจากกรณีปฏิเสธ · ไม่มีชื่อ/เบอร์/โรงแรมใน audit", async () => {
    const n = async () => Number((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = ANY($1::text[]) AND action = 'trips.manifest.printed'`, [[tA, tB]]))[0]?.n ?? 0);
    const n0 = await n();
    const r = await call("recordManifestPrint", ctx("vw"), { unitId: U1, departureId: D1, runId: RUN1 });
    ok(r.ok === true && R(r.value).passengers === 9, `พิมพ์ ${fmt(r)}`);
    const run3 = (await runRows(D3))[0]!.id;
    const bad = [await call("recordManifestPrint", ctx("vw"), { unitId: U1, departureId: D1, runId: run3 }), await call("recordManifestPrint", ctx("vw"), { unitId: U1, departureId: D1, runId: "nope" }), await call("recordManifestPrint", ctx("nv"), { unitId: U1, departureId: D1, runId: RUN1 }), await call("recordManifestPrint", ctx("a2"), { unitId: U1, departureId: D1, runId: RUN1 }), await call("recordManifestPrint", ctx("ob", tB), { unitId: U1, departureId: D1, runId: RUN1 })];
    eq([bad[0]!.code, bad[1]!.code, bad[2]!.code], ["NOT_FOUND", "NOT_FOUND", "FORBIDDEN"], "ปฏิเสธ");
    ok(bad[3]!.ok !== true && bad[4]!.ok !== true, `หน่วยอื่น/ร้านอื่น ${fmt([bad[3], bad[4]])}`);
    eq(await n(), n0 + 1, "audit 1 แถว");
    const a = (await q<{ after: Rec; actorId: string }>(`SELECT after, "actorId" FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.manifest.printed' ORDER BY "createdAt" DESC LIMIT 1`, [tA]))[0]!;
    eq([a.actorId, a.after], [USR.vw, { departureId: D1, purpose: "MANIFEST", passengers: 9, scope: "RUN", runId: RUN1 }], "after");
    ok(!/สมชาย|Jonas|ภัทรา|เมอร์ลิน|08\d{8}/.test(JSON.stringify(a.after)), "audit มีข้อมูลบุคคล");
  });

  // ═══════════════ B · เซิร์ฟเวอร์จริง ═══════════════
  console.log("\n── B: เซิร์ฟเวอร์จริง (--base) ──");
  const skipNoBase = () => { if (!BASE) throw new SkipErr("ไม่มี --base"); };
  const sess = async (k: string, t = tA) => {
    const token = `t14bbqc${randomBytes(24).toString("base64url")}`;
    await ins("Session", { id: rid("se"), userId: USR[k], tokenHash: sha256hex(token), userAgent: "t14bbqc", idleExpiresAt: new Date(Date.now() + 2 * 3_600_000), expiresAt: new Date(Date.now() + 2 * 3_600_000) });
    return `shark_session=${token}; shark_tenant=${t}; LOCALE=th`;
  };
  const exe = (() => { const d = join(process.env.HOME ?? "/root", ".cache/ms-playwright"); try { return readdirSync(d).filter((x) => x.startsWith("chromium-")).map((x) => join(d, x, "chrome-linux/chrome")).find((p) => existsSync(p)) ?? "/usr/bin/chromium-browser"; } catch { return "/usr/bin/chromium-browser"; } })();
  const browser = async () => (BR ??= await (createRequire(import.meta.url)("/tmp/pef/node_modules/playwright-core") as { chromium: { launch(o: object): Promise<unknown> } }).chromium.launch({ executablePath: exe, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] }));
  let ipB = 0;
  const xff = () => { ipB++; return `100.74.${(ipB >> 8) & 255}.${ipB & 255}`; };
  const page = async (o: { w?: number; cookie?: string; locale?: string } = {}): Promise<Any> => {
    const b: Any = await browser(); const c = await b.newContext({ viewport: { width: o.w ?? 1440, height: 1000 }, deviceScaleFactor: 1, extraHTTPHeaders: { "x-forwarded-for": xff(), "accept-language": o.locale ?? "th" } });
    if (o.cookie) await c.addCookies(o.cookie.replace("LOCALE=th", `LOCALE=${o.locale ?? "th"}`).split("; ").map((kv: string) => { const [name, ...v] = kv.split("="); return { name, value: v.join("="), domain: "127.0.0.1", path: "/" }; }));
    const p = await c.newPage(); p.setDefaultTimeout(60_000);
    await p.addInitScript(() => { const w = window as unknown as { __printed: number; print: () => void }; w.__printed = 0; w.print = () => { w.__printed++; }; });
    return p;
  };
  const tid = (k: string) => `[data-testid="${k}"]`;
  const txt = async (p: Any, sel: string) => String(await p.locator(sel).first().innerText()).replace(/\s+/g, " ");
  const slug1 = await unitSlug(U1);
  const mfUrl = (d: string, qs = "") => `${BASE}/app/u/${slug1}/trips/departures/${encodeURIComponent(d)}/manifest${qs}`;
  const sEd = BASE ? await sess("ed") : "", sVw = BASE ? await sess("vw") : "", sA2 = BASE ? await sess("a2") : "", sOb = BASE ? await sess("ob", tB) : "", sOwn = BASE ? await sess("own") : "";
  const RAW = /\b(manifest|vehiclePlan|trips)\.[a-zA-Z]+\.[a-zA-Z.]+|\{[a-z]+\}/;
  const hygiene = async (p: Any, what: string) => {
    const body = String(await p.locator("body").innerText());
    const raw = RAW.exec(body);
    ok(!raw, `${what}: คีย์ดิบ/ตัวแปรค้าง "${raw?.[0]}"`);
    const over = await p.evaluate(() => { const W = document.documentElement.clientWidth; return [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > W + 1 && getComputedStyle(e).position !== "fixed"; }).map((e) => (e as HTMLElement).dataset.testid ?? e.tagName).slice(0, 5); });
    eq(over, [], `${what}: ล้นแนวนอน`);
  };
  let capSave: { id: string; body: string; ct: string } | null = null;

  await st("B-1", "เส้นหลัก (ผู้มีสิทธิ์แก้ · 1440): ใบรายชื่อ → ปุ่มจัดรถ (ลิงก์) → ตัวแก้ version 1 (รถ 2 คัน 9/10 5/10 · มาเอง 2 · ยังไม่จัด Mika + ป้ายจองหลังจัดรถ · แก้ล่าสุด…โดย มะลิ) → ใส่ Mika เข้ารถตู้ 2 (ค่าเสนอ 06:45 ป่าตอง ซีวิว · 7/10) → เติมตามโซน → แก้ Jonas 07:10→07:05 (เดิม 07:10) → บันทึก ⇒ \"บันทึกแผนรถแล้ว (ครั้งที่ 2)\" → โหลดใหม่ตรงฐาน", async () => {
    skipNoBase();
    const p = await page({ cookie: sEd });
    try {
      p.on("request", (rq: Any) => { const h = rq.headers(); const body = rq.postData() ?? ""; if (rq.method() === "POST" && h["next-action"] && /expectedVersion/.test(body) && !capSave) capSave = { id: h["next-action"], body, ct: h["content-type"] ?? "text/plain;charset=UTF-8" }; });
      await p.goto(mfUrl(D1), { waitUntil: "networkidle" });
      ok(/ส่งเวลารับ|จะส่งเวลารับ/.test(await txt(p, tid("trips-mf-reminder"))), "บรรทัดเวลาเตือน");
      ok((await txt(p, tid("trips-mf-unassigned-note"))).includes("1 รายการ (2 คน)"), "แถบการจองใหม่");
      ok((await txt(p, tid("trips-mf-group-self"))).includes("มาเอง"), "กลุ่มมาเอง");
      await p.click(tid("trips-mf-runs-edit")); await p.waitForSelector(tid("trips-runs-editor"));
      eq(await p.getAttribute(tid("trips-runs-editor"), "data-version"), "1", "version ที่โหลด");
      eq([await p.getAttribute(tid(`trips-runs-seats-${RUN1}`), "data-people"), await p.getAttribute(tid(`trips-runs-seats-${RUN2}`), "data-people")], ["9", "5"], "ที่นั่ง");
      ok((await txt(p, tid("trips-runs-last-saved"))).includes("มะลิ"), "แก้ล่าสุดโดย");
      ok((await txt(p, tid(`trips-runs-un-${B.mik!.id}`))).includes("จองเข้ามาหลังจัดรถครั้งล่าสุด"), "ป้ายจองหลังจัดรถ");
      await p.click(tid(`trips-runs-place-${B.mik!.id}`)); await p.waitForSelector(tid("trips-runs-move-dialog"));
      await p.check(tid(`trips-runs-dest-${RUN2}`));
      ok((await txt(p, tid("trips-runs-move-fill"))).includes("06:45"), "กล่องระบบจะเติมให้");
      eq(await p.getAttribute(tid(`trips-runs-dest-${RUN2}`), "data-after-people"), "7", "ที่นั่งหลังย้าย");
      await p.click(tid("trips-runs-move-confirm"));
      eq([await p.inputValue(tid(`trips-runs-stop-time-${B.mik!.id}`)), await p.inputValue(tid(`trips-runs-stop-place-${B.mik!.id}`)), await p.getAttribute(tid(`trips-runs-stop-${B.mik!.id}`), "data-proposed"), await p.getAttribute(tid(`trips-runs-seats-${RUN2}`), "data-people")], ["06:45", "ป่าตอง ซีวิว", "true", "7"], "แถวใหม่");
      await p.click(tid("trips-runs-propose")); await p.waitForSelector(tid("trips-runs-proposed-note"));
      await p.fill(tid(`trips-runs-stop-time-${B.jon!.id}`), "07:05");
      ok((await txt(p, tid(`trips-runs-stop-${B.jon!.id}`))).includes("เดิม 07:10"), "เดิม 07:10");
      ok((await txt(p, tid("trips-runs-savebar"))).includes("แก้ 2 จุด"), `แถบบันทึก ${await txt(p, tid("trips-runs-savebar"))}`);
      await p.click(tid("trips-runs-save")); await p.waitForSelector(tid("trips-runs-saved"));
      ok((await txt(p, tid("trips-runs-saved"))).includes("ครั้งที่ 2"), "แจ้งบันทึก");
      await p.waitForSelector(`${tid("trips-runs-editor")}[data-version="2"]`);
      await p.reload({ waitUntil: "networkidle" });
      eq([await p.getAttribute(tid("trips-runs-editor"), "data-version"), await p.inputValue(tid(`trips-runs-stop-time-${B.jon!.id}`)), await p.locator(`${tid(`trips-runs-run-${RUN2}`)} ${tid(`trips-runs-stop-${B.mik!.id}`)}`).count()], ["2", "07:05", 1], "โหลดใหม่");
      const rows = await runRows(D1);
      const st2 = (rid2: string) => A(rows.find((x) => x.id === rid2)?.stops).map((s) => `${s.time} ${s.place}`);
      eq([await planVersion(D1), st2(RUN1), st2(RUN2)], [2, ["06:45 ป่าตอง เมอร์ลิน", "07:05 กะรน ซี แซนด์", "07:25 กะตะ บีช รีสอร์ต"], ["06:15 กมลา บีช โฮเทล", "06:45 ป่าตอง ซีวิว", "07:35 ฉลอง วิลล่า"]], "ฐาน");
      await hygiene(p, "ตัวแก้ 1440");
    } finally { await p.context().close(); }
  });

  await st("B-2", "STALE สองแท็บ: แท็บ ก และ ข เปิดตัวแก้ version 2 · ก แก้หมายเหตุแล้วบันทึก (3) · ข แก้เวลาแล้วบันทึก ⇒ กล่อง \"มีคนอื่นแก้แผนรถนี้ก่อนคุณ\" + รายการที่ ข แก้ · ฐาน version 3 ไม่มีของ ข · โหลดแผนล่าสุด ⇒ ตัวแก้ version 3 ร่างล้าง", async () => {
    skipNoBase();
    const a = await page({ cookie: sEd }), b = await page({ cookie: sOwn });
    try {
      for (const p of [a, b]) { await p.goto(mfUrl(D1, "?edit=runs"), { waitUntil: "networkidle" }); eq(await p.getAttribute(tid("trips-runs-editor"), "data-version"), "2", "version"); }
      await a.fill(tid(`trips-runs-stop-note-${B.pat!.id}`), "หน้าล็อบบี้"); await a.click(tid("trips-runs-save")); await a.waitForSelector(`${tid("trips-runs-editor")}[data-version="3"]`);
      await b.fill(tid(`trips-runs-stop-time-${B.som!.id}`), "06:40"); await b.click(tid("trips-runs-save")); await b.waitForSelector(tid("trips-runs-stale"));
      ok((await txt(b, tid("trips-runs-stale"))).includes("06:45 → 06:40"), "รายการที่แก้");
      const rows = await runRows(D1);
      eq([await planVersion(D1), A(rows.find((x) => x.id === RUN1)?.stops).map((s) => s.time)[0], A(rows.find((x) => x.id === RUN1)?.stops).map((s) => s.note)[2]], [3, "06:45", "หน้าล็อบบี้"], "ฐาน");
      await b.click(tid("trips-runs-reload")); await b.waitForSelector(`${tid("trips-runs-editor")}[data-version="3"]`);
      eq(await b.inputValue(tid(`trips-runs-stop-time-${B.som!.id}`)), "06:45", "ร่างล้างหลังโหลด");
    } finally { await a.context().close(); await b.context().close(); }
  });

  await st("B-3", "INVALID_INPUT: ฝั่งจอ (เวลา 23:40 ⇒ \"ใส่เวลาเช้าวันเดินทาง\" · จุดรับว่าง ⇒ \"ใส่จุดรับ\" · เบอร์ในหมายเหตุ ⇒ ห้าม · ปุ่มบันทึกปิด \"แก้ 3 ช่อง…\") · ฝั่งเซิร์ฟเวอร์ (เวลาออกถูกเลื่อนเป็น 07:00 ระหว่างเปิดจอ · ใส่ 07:30) ⇒ แถบ data-code INVALID_INPUT + ข้อความเหตุผล + ช่องนั้น aria-invalid · ฐานไม่เปลี่ยน", async () => {
    skipNoBase();
    const p = await page({ cookie: sEd });
    try {
      await p.goto(mfUrl(D1, "?edit=runs"), { waitUntil: "networkidle" });
      await p.fill(tid(`trips-runs-stop-time-${B.jon!.id}`), "23:40");
      await p.fill(tid(`trips-runs-stop-place-${B.som!.id}`), "");
      await p.fill(tid(`trips-runs-stop-note-${B.pat!.id}`), "โทร 081 234 5678");
      const body = await txt(p, tid("trips-runs-editor"));
      ok(body.includes("ใส่เวลาเช้าวันเดินทาง") && body.includes("ใส่จุดรับ") && body.includes("ห้ามใส่เบอร์โทร"), "ข้อความช่อง");
      ok((await p.locator(tid("trips-runs-save")).isDisabled()) && (await txt(p, tid("trips-runs-savebar"))).includes("แก้ 3 ช่อง"), "ปุ่มบันทึกปิด");
      await p.click(tid("trips-runs-cancel"));
      const v0 = await planVersion(D1);
      await q(`UPDATE "TripDeparture" SET "startsAt" = $2 WHERE id = $1`, [D1, BKK(DATE1, "07:00")]);
      try {
        await p.fill(tid(`trips-runs-stop-time-${B.sar!.id}`), "07:30");
        await p.click(tid("trips-runs-save")); await p.waitForSelector(tid("trips-runs-error"));
        eq(await p.getAttribute(tid("trips-runs-error"), "data-code"), "INVALID_INPUT", "รหัส");
        ok((await txt(p, tid("trips-runs-error"))).includes("เวลารับต้องไม่หลังเวลาออก"), "ข้อความเหตุผล");
        // บริการชี้จุดแรกที่หลังเวลาออกใหม่ (07:00) ตามลำดับคำขอ — Jonas 07:05 (แก้ใน B-1) / ภัทรา 07:25 / Sarah 07:30 ⇒ ช่องนั้นช่องเดียว aria-invalid
        const pointed = await p.locator('[data-testid^="trips-runs-stop-time-"][aria-invalid="true"]').evaluateAll((es: Element[]) => es.map((e) => e.getAttribute("data-testid")));
        ok(pointed.length === 1 && [`trips-runs-stop-time-${B.jon!.id}`, `trips-runs-stop-time-${B.pat!.id}`, `trips-runs-stop-time-${B.sar!.id}`].includes(String(pointed[0])), `ช่องที่บริการชี้ ${fmt(pointed)}`);
      } finally { await q(`UPDATE "TripDeparture" SET "startsAt" = $2 WHERE id = $1`, [D1, BKK(DATE1, "08:00")]); }
      eq(await planVersion(D1), v0, "ฐานไม่เปลี่ยน");
    } finally { await p.context().close(); }
  });

  await st("B-4", "สิทธิ์บนหน้า: ผู้ดู (ไม่มีแก้รอบ) ⇒ ปุ่มจัดรถปิด + แถบ \"ดูได้อย่างเดียว…\" · เปิด ?edit=runs ตรง ⇒ ได้ใบรายชื่อ (ไม่มีตัวแก้) · ยังเปิดใบคนขับได้ · ผู้ใช้หน่วยอื่น/ร้านอื่น ⇒ ไม่เห็นรอบนี้ (ไม่มีตัวแก้/ใบรายชื่อ) · ตัวควบคุมบวก: ผู้มีสิทธิ์เห็นตัวแก้", async () => {
    skipNoBase();
    const p = await page({ cookie: sVw });
    try {
      await p.goto(mfUrl(D1), { waitUntil: "networkidle" });
      ok((await p.locator(tid("trips-mf-runs-edit")).isDisabled()) && (await p.locator(tid("trips-mf-runs-noperm")).count()) === 1, "ปุ่มปิด + แถบ");
      await p.goto(mfUrl(D1, "?edit=runs"), { waitUntil: "networkidle" });
      eq([await p.locator(tid("trips-runs-editor")).count(), await p.locator(tid("trips-mf")).count()], [0, 1], "ไม่มีตัวแก้");
      await p.click(tid(`trips-mf-run-print-${RUN1}`)); await p.waitForSelector(tid("trips-run-sheet"));
    } finally { await p.context().close(); }
    for (const [ck, who] of [[sA2, "หน่วยอื่น"], [sOb, "ร้านอื่น"]] as const) {
      const x = await page({ cookie: ck });
      try {
        const res = await x.goto(mfUrl(D1, "?edit=runs"), { waitUntil: "domcontentloaded" });
        eq([await x.locator(tid("trips-runs-editor")).count(), await x.locator(tid("trips-mf")).count(), await x.locator(tid("trips-run-sheet")).count()], [0, 0, 0], `${who} (${res?.status()})`);
        await x.goto(mfUrl(D1, `?run=${RUN1}`), { waitUntil: "domcontentloaded" });
        eq(await x.locator(tid("trips-run-sheet")).count(), 0, `${who} ใบคนขับ`);
      } finally { await x.context().close(); }
    }
    const c = await page({ cookie: sEd });
    try { await c.goto(mfUrl(D1, "?edit=runs"), { waitUntil: "networkidle" }); eq(await c.locator(tid("trips-runs-editor")).count(), 1, "ตัวควบคุม"); } finally { await c.context().close(); }
  });

  await st("B-5", "ยิง server action บันทึกแผนตรงทาง HTTP (ID + body จาก B-1): ผู้ดู ⇒ FORBIDDEN · ผู้ใช้หน่วยอื่น/ร้านอื่น ⇒ ไม่ผ่าน · ฐาน version ไม่ขยับ · ตัวควบคุมบวก: ผู้มีสิทธิ์ (คีย์ใหม่ + version ปัจจุบัน) ⇒ ok + version + 1 · บันทึกการพิมพ์ด้วย runId ของรอบอื่นทาง action ⇒ NOT_FOUND", async () => {
    skipNoBase();
    ok(capSave, "ไม่ได้ action ID (B-1 ไม่ผ่าน)");
    const c = capSave as unknown as { id: string; body: string; ct: string };
    const fire = async (cookie: string, body: string, path = mfUrl(D1, "?edit=runs"), id = c.id) => {
      const res = await fetch(path, { method: "POST", headers: { origin: BASE, "next-action": id, "content-type": c.ct, accept: "text/x-component", cookie, "x-forwarded-for": xff() }, body, redirect: "manual" });
      const t = await res.text();
      const rows = t.split("\n").map((l) => /^[0-9a-f]+:(\{.*\})$/.exec(l)?.[1]).filter((x): x is string => !!x).map((x) => { try { return JSON.parse(x) as Rec; } catch { return {}; } });
      return { status: res.status, result: rows.find((x) => "ok" in x) ?? null };
    };
    const v0 = await planVersion(D1);
    const bodyAt = (v: number) => c.body.replace(/"expectedVersion":\d+/, `"expectedVersion":${v}`).replace(/"idempotencyKey":"[^"]+"/, `"idempotencyKey":"qc-${hex(8)}"`);
    const vw = await fire(sVw, bodyAt(v0)), a2 = await fire(sA2, bodyAt(v0)), ob = await fire(sOb, bodyAt(v0));
    eq(R(vw.result).code, "FORBIDDEN", "ผู้ดู");
    ok(R(a2.result).ok !== true && R(ob.result).ok !== true, `หน่วยอื่น/ร้านอื่น ${fmt([a2.status, a2.result, ob.status, ob.result])}`);
    eq(await planVersion(D1), v0, "ฐานไม่ขยับ");
    const good = await fire(sEd, bodyAt(v0));
    ok(R(good.result).ok === true && R(good.result).version === v0 + 1, `ตัวควบคุม ${fmt(good)}`);
    eq(await planVersion(D1), v0 + 1, "ฐานขยับ");
  });

  await st("B-6", "ใบคนขับ (?run=รถตู้ 1 · ผู้ดู): หัว รถตู้ 1 · คนขับ พี่ชัย · ลำดับจุดตามแผน (เวลาเรียง) · ผู้จอง · คนตามประเภท · ปลายทาง ท่าเรืออ่าวฉลอง 07:50 · รวม 9 คน · ไม่มีเลขจอง/เบอร์/เงิน/ผู้จองของคันอื่น · กดพิมพ์ ⇒ บันทึก audit (scope RUN) ก่อน แล้วเปิดกล่องพิมพ์ · ท้ายใบ \"พิมพ์ … · ผู้ดู · แผนรถครั้งที่ n\"", async () => {
    skipNoBase();
    const p = await page({ cookie: sVw });
    try {
      await p.goto(mfUrl(D1, `?run=${RUN1}`), { waitUntil: "networkidle" });
      eq(await p.getAttribute(tid("trips-run-sheet"), "data-run-id"), RUN1, "run id");
      const sheet = await txt(p, tid("trips-run-sheet"));
      ok(sheet.includes("รถตู้ 1") && sheet.includes("พี่ชัย") && sheet.includes("ท่าเรืออ่าวฉลอง") && sheet.includes("07:50") && sheet.includes("รวม 9 คน"), `หัว/ปลายทาง ${sheet.slice(0, 200)}`);
      const stops = []; for (let i = 1; i <= 3; i++) stops.push(await txt(p, tid(`trips-run-sheet-stop-${i}`)));
      ok(/06:45.*ป่าตอง เมอร์ลิน.*ล็อบบี้.*สมชาย ใจดี.*4 ผู้ใหญ่/.test(stops[0]!) && /07:05.*กะรน ซี แซนด์.*Jonas Weber/.test(stops[1]!) && /07:25.*กะตะ บีช รีสอร์ต.*ภัทรา สายใจ.*2 ผู้ใหญ่ 1 เด็ก/.test(stops[2]!), `ลำดับ ${fmt(stops)}`);
      eq(await p.locator(tid("trips-run-sheet-stop-4")).count(), 0, "ไม่มีจุดเกิน");
      const leak = [...Object.values(B).flatMap((b) => [b.code, b.phone, b.phone.slice(-4)]), "Anna", "Mika", "Sarah", "฿", "บาท"].filter((x) => sheet.includes(x));
      eq(leak, [], "ข้อมูลต้องห้าม");
      const n0 = Number((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.manifest.printed' AND after->>'runId' = $2`, [tA, RUN1]))[0]?.n);
      await p.click(tid("trips-run-sheet-print"));
      await p.waitForFunction(() => (window as unknown as { __printed: number }).__printed > 0);
      eq(Number((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.manifest.printed' AND after->>'runId' = $2 AND after->>'scope' = 'RUN'`, [tA, RUN1]))[0]?.n), n0 + 1, "audit");
      ok(/พิมพ์ .* · ผู้ดู · แผนรถครั้งที่ \d/.test(await txt(p, tid("trips-run-sheet-printed"))), "ท้ายใบ");
      await hygiene(p, "ใบคนขับ 1440");
    } finally { await p.context().close(); }
  });

  await st("B-7", "สถานะ (ภาพ 12c F G K L N + เพดาน): เกินที่นั่ง (ย้าย Anna เข้ารถตู้ 1 ⇒ data-over + บรรทัดเกิน · บันทึกได้ + แจ้งเกิน) · รถติดรอบอื่น (เพิ่มรถตู้ 3 ⇒ RESOURCE_CLASH + รอบที่ชน · ฐานไม่เปลี่ยน) · รอบยกเลิก (ปุ่มปิด + แถบ · ?edit=runs ไม่มีตัวแก้) · รถปิดใช้ (ข้อความ + บันทึกปิด) / รถไม่ได้ผูกกับรอบ (เตือน) · ยังไม่เคยจัด (แถบ + เริ่มจัดรถ) · ร้านไม่มีรถ · การจองเกิน 200 ⇒ แถบ cuts", async () => {
    skipNoBase();
    const p = await page({ cookie: sOwn });
    try {
      await p.goto(mfUrl(D1, "?edit=runs"), { waitUntil: "networkidle" });
      const v0 = await planVersion(D1);
      // G: รถติดรอบอื่น
      await p.click(tid("trips-runs-add-btn")); await p.check(tid(`trips-runs-van-${VAN.v3}`)); await p.click(tid("trips-runs-add-confirm"));
      await p.click(tid(`trips-runs-move-${B.mik!.id}`)); await p.check(tid(`trips-runs-dest-new-${VAN.v3}`)); await p.click(tid("trips-runs-move-confirm"));
      await p.click(tid("trips-runs-save")); await p.waitForSelector(tid("trips-runs-error"));
      eq(await p.getAttribute(tid("trips-runs-error"), "data-code"), "RESOURCE_CLASH", "รหัสชน");
      ok((await txt(p, tid("trips-runs-error"))).includes("เกาะพีพี สปีดโบ๊ท") && (await txt(p, tid(`trips-runs-run-new-${VAN.v3}`))).includes("ติดรอบอื่น"), "รอบที่ชน");
      eq(await planVersion(D1), v0, "ไม่มีอะไรถูกบันทึก");
      await p.click(tid("trips-runs-cancel"));
      // F: เกินที่นั่ง
      await p.click(tid(`trips-runs-move-${B.ann!.id}`)); await p.check(tid(`trips-runs-dest-${RUN1}`)); await p.click(tid("trips-runs-move-confirm"));
      eq(await p.getAttribute(tid(`trips-runs-run-${RUN1}`), "data-over"), "true", "หัวคันแดง");
      ok((await txt(p, tid(`trips-runs-over-${RUN1}`))).includes("เกินที่นั่ง 1 คน"), "บรรทัดเกิน");
      await p.click(tid("trips-runs-save")); await p.waitForSelector(tid("trips-runs-saved"));
      ok((await p.getAttribute(tid("trips-runs-saved"), "data-over")) === "true" && (await txt(p, tid("trips-runs-saved"))).includes("11/10"), "แจ้งเกิน");
    } finally { await p.context().close(); }
    // K: รอบยกเลิก
    const k = await page({ cookie: sOwn });
    try {
      await k.goto(mfUrl(D3), { waitUntil: "networkidle" });
      ok((await k.locator(tid("trips-mf-runs-edit")).isDisabled()) && (await k.locator(tid("trips-mf-runs-locked")).count()) === 1, "ยกเลิก: ปุ่มปิด + แถบ");
      await k.goto(mfUrl(D3, "?edit=runs"), { waitUntil: "networkidle" });
      eq(await k.locator(tid("trips-runs-editor")).count(), 0, "ยกเลิก: ไม่มีตัวแก้");
      // L: รถปิดใช้ + ไม่ได้ผูก
      await q(`UPDATE "TripResource" SET active = false WHERE id = $1`, [VAN.v4]);
      await q(`UPDATE "TripResourceUse" SET active = false WHERE "departureId" = $1 AND "resourceId" = $2`, [D6, VAN.v2]);
      const runs6 = await runRows(D6); const r4 = runs6.find((x) => x.resourceId === VAN.v4)!.id, r2 = runs6.find((x) => x.resourceId === VAN.v2)!.id;
      await k.goto(mfUrl(D6, "?edit=runs"), { waitUntil: "networkidle" });
      ok((await k.locator(tid(`trips-runs-inactive-${r4}`)).count()) === 1 && (await k.locator(tid(`trips-runs-unlinked-${r2}`)).count()) === 1, "ปิดใช้/ไม่ได้ผูก");
      await k.fill(tid(`trips-runs-stop-note-${b6b.id}`), "ล็อบบี้");
      ok(await k.locator(tid("trips-runs-save")).isDisabled(), "ปิดใช้ ⇒ บันทึกไม่ได้");
      await k.click(tid(`trips-runs-run-remove-${r4}`));
      ok(!(await k.locator(tid("trips-runs-save")).isDisabled()), "เอาออกแล้วบันทึกได้");
      // N: ยังไม่เคยจัด
      await k.goto(mfUrl(D2), { waitUntil: "networkidle" });
      ok((await k.locator(tid("trips-mf-runs-empty")).count()) === 1 && (await k.locator(tid("trips-mf-unassigned-note")).count()) === 0, "ยังไม่เคยจัด");
      await k.click(tid("trips-mf-runs-start")); await k.waitForSelector(tid("trips-runs-editor"));
      eq([await k.getAttribute(tid("trips-runs-editor"), "data-version"), await k.locator('[data-testid^="trips-runs-un-"]').count()], ["0", 3], "ตัวแก้ version 0");
    } finally { await k.context().close(); }
    // ร้านไม่มีรถ (ร้าน B)
    const nb = await page({ cookie: sOb });
    try {
      await nb.goto(`${BASE}/app/u/${await unitSlug(UB)}/trips/departures/${DB}/manifest?edit=runs`, { waitUntil: "networkidle" });
      eq(await nb.locator(tid("trips-runs-no-vans")).count(), 1, "ร้านไม่มีรถ");
      void bB;
    } finally { await nb.context().close(); }
    // เพดาน 200: โคลนแถวการจอง
    try {
      await q(`INSERT INTO "TripBooking" SELECT * FROM jsonb_populate_recordset(NULL::"TripBooking", (SELECT jsonb_agg(to_jsonb(b) || jsonb_build_object('id', b.id || '-c' || g, 'code', b.code || '-' || g, 'publicTokenHash', md5(b.id || '-c' || g), 'basketId', NULL)) FROM "TripBooking" b, generate_series(1, 200) g WHERE b.id = $1))`, [b7.id]);
    } catch (e) { throw new AssertFail(`โคลนการจอง: ${errMsg(e)}`); }
    const cp = await page({ cookie: sOwn });
    try { await cp.goto(mfUrl(D7, "?edit=runs"), { waitUntil: "networkidle" }); ok((await txt(cp, tid("trips-runs-cut"))).includes("201"), "แถบเพดาน"); } finally { await cp.context().close(); }
  });

  await st("B-8", "หลังข้อความเตือนออกแล้ว (ฉาก J · รอบวันนี้): แถบ \"ส่งเวลารับให้ลูกค้าแล้ว\" ตั้งแต่เปิด · แก้เวลา Jonas แล้วบันทึก ⇒ กล่อง \"ต้องแจ้งลูกค้า 1 รายเอง\" (ลูกค้าได้รับ 22:30 → เวลาใหม่) · ใบรายชื่อขึ้นแถบส่งแล้ว", async () => {
    skipNoBase();
    if (!canJ || !b4) throw new SkipErr(whyJ);
    const p = await page({ cookie: sEd });
    try {
      await p.goto(mfUrl(D4), { waitUntil: "networkidle" });
      eq(await p.getAttribute(tid("trips-mf-reminder"), "data-started"), "true", "ใบรายชื่อ");
      await p.goto(mfUrl(D4, "?edit=runs"), { waitUntil: "networkidle" });
      eq(await p.getAttribute(tid("trips-runs-reminder"), "data-started"), "true", "ตัวแก้");
      await p.fill(tid(`trips-runs-stop-time-${b4.id}`), "22:15"); await p.click(tid("trips-runs-save"));
      await p.waitForSelector(tid("trips-runs-after-reminder"));
      ok(/22:30.*22:15/.test(await txt(p, tid(`trips-runs-after-row-${b4.id}`))), "แถวลูกค้า");
    } finally { await p.context().close(); }
  });

  await st("B-9", "ไม่มีคีย์ดิบ/ไม่ล้นแนวนอน: ใบรายชื่อ · ตัวแก้ · กล่องย้าย · ใบคนขับ ที่ 390 และ 1440 · ไทยและอังกฤษ · ปุ่ม/ช่องของตัวแก้ที่ 390 สูง ≥ 44 px · หน้าตอบ Cache-Control no-store", async () => {
    skipNoBase();
    for (const loc of ["th", "en"]) for (const w of [390, 1440]) {
      const p = await page({ cookie: sEd, w, locale: loc });
      try {
        await p.goto(mfUrl(D1), { waitUntil: "networkidle" }); await hygiene(p, `ใบรายชื่อ ${loc} ${w}`);
        await p.goto(mfUrl(D1, "?edit=runs"), { waitUntil: "networkidle" }); await hygiene(p, `ตัวแก้ ${loc} ${w}`);
        if (w === 390) {
          const small = await p.evaluate(() => [...document.querySelectorAll('[data-testid="trips-runs-editor"] button, [data-testid="trips-runs-editor"] input, [data-testid="trips-runs-editor"] a')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height < 43.5; }).map((e) => (e as HTMLElement).dataset.testid ?? e.tagName).slice(0, 5));
          eq(small, [], `${loc} 390 ปุ่มเล็ก`);
        }
        await p.click(tid(`trips-runs-move-${B.jon!.id}`)); await p.waitForSelector(tid("trips-runs-move-dialog")); await hygiene(p, `กล่องย้าย ${loc} ${w}`);
        await p.goto(mfUrl(D1, `?run=${RUN1}`), { waitUntil: "networkidle" }); await hygiene(p, `ใบคนขับ ${loc} ${w}`);
      } finally { await p.context().close(); }
    }
    for (const qs of ["", "?edit=runs", `?run=${RUN1}`]) {
      const res = await fetch(mfUrl(D1, qs), { headers: { cookie: sEd, "x-forwarded-for": xff() }, redirect: "manual" });
      ok(res.status === 200 && /no-store/.test(res.headers.get("cache-control") ?? ""), `${qs || "ใบรายชื่อ"}: ${res.status} ${res.headers.get("cache-control")}`);
    }
  });

  // ═══════════════ มติรอบ 5 (รอบแก้เดียว) ═══════════════
  await st("B-10", "มติ 5 ข้อ 1: เอารถตู้ 2 ออก → เพิ่มคืนคันเดิม (การ์ดใช้ id เดิม · ไม่ขึ้น \"ใหม่\") → ใส่ผู้จองกลับ 1 ราย → บันทึกครั้งเดียวสำเร็จ (ไม่ DUPLICATE_RUN) ⇒ ฐาน: รถตู้ 2 แถวเดียว id เดิม · จุด = ผู้จองที่ใส่กลับ · คนขับใหม่ · ที่เหลือยังไม่จัด · version + 1", async () => {
    skipNoBase();
    const r2 = (await runRows(D1)).find((x) => x.resourceId === VAN.v2);
    ok(r2 && r2.id === RUN2 && A(r2.stops).length >= 1, `แผนก่อน ${fmt(r2)}`);
    const s0 = A(r2!.stops)[0]!, others = A(r2!.stops).slice(1).map((s) => String(s.bookingId));
    const v0 = await planVersion(D1);
    const p = await page({ cookie: sEd });
    try {
      await p.goto(mfUrl(D1, "?edit=runs"), { waitUntil: "networkidle" });
      await p.click(tid(`trips-runs-run-remove-${RUN2}`));
      eq(await p.locator(tid(`trips-runs-run-${RUN2}`)).count(), 0, "เอาออกแล้ว");
      await p.click(tid("trips-runs-add-btn")); await p.check(tid(`trips-runs-van-${VAN.v2}`));
      await p.fill(tid("trips-runs-field-driver"), "พี่เก่ง");
      await p.click(tid("trips-runs-add-confirm"));
      eq([await p.locator(tid(`trips-runs-run-${RUN2}`)).count(), await p.locator(tid(`trips-runs-run-new-${VAN.v2}`)).count(), await p.locator(`${tid(`trips-runs-run-${RUN2}`)} [data-testid="trips-runs-run-settings-${RUN2}"]`).count()], [1, 0, 1], "การ์ด key เดิม");
      await p.click(tid(`trips-runs-place-${String(s0.bookingId)}`)); await p.check(tid(`trips-runs-dest-${RUN2}`)); await p.click(tid("trips-runs-move-confirm"));
      await p.fill(tid(`trips-runs-stop-time-${String(s0.bookingId)}`), String(s0.time));
      await p.fill(tid(`trips-runs-stop-place-${String(s0.bookingId)}`), String(s0.place));
      await p.click(tid("trips-runs-save")); await p.waitForSelector(`${tid("trips-runs-saved")}, ${tid("trips-runs-error")}`);
      eq(await p.locator(tid("trips-runs-error")).count(), 0, `ไม่มีข้อผิดพลาด ${await p.locator(tid("trips-runs-error")).count() ? await txt(p, tid("trips-runs-error")) : ""}`);
      await p.waitForSelector(`${tid("trips-runs-editor")}[data-version="${v0 + 1}"]`);
      const rows = (await runRows(D1)).filter((x) => x.resourceId === VAN.v2);
      eq([await planVersion(D1), rows.length, rows[0]?.id, A(rows[0]?.stops).map((s) => [s.bookingId, s.time, s.place]), rows[0]?.driverName], [v0 + 1, 1, RUN2, [[s0.bookingId, s0.time, s0.place]], "พี่เก่ง"], "ฐาน");
      const inRuns = new Set((await runRows(D1)).flatMap((x) => A(x.stops).map((s) => String(s.bookingId))));
      eq(others.filter((id) => inRuns.has(id)), [], "ที่เหลือยังไม่จัด");
    } finally { await p.context().close(); }
  });

  await st("B-11", "มติ 5 ข้อ 2 (บันทึกของตัวเอง): หน่วงการโหลดหน้าใหม่ (RSC) 4 วิ · บันทึกสำเร็จ ⇒ ปุ่มบันทึก/ยกเลิกปิด (data-awaiting) จนหน้าโหลด version ใหม่ตามทัน · ไม่มีกล่อง STALE · ร่างเริ่มจากแผนใหม่ · แก้ต่อแล้วบันทึกทันที ⇒ สำเร็จ version + 2 (ไม่มี STALE ปลอม)", async () => {
    skipNoBase();
    const p = await page({ cookie: sEd });
    let hold = false;
    try {
      await p.route("**/*", async (route: Any) => { const rq = route.request(); if (hold && rq.method() === "GET" && rq.headers()["rsc"]) await sleep(4000); await route.continue().catch(() => undefined); });
      await p.goto(mfUrl(D1, "?edit=runs"), { waitUntil: "networkidle" });
      const v0 = await planVersion(D1);
      eq(await p.getAttribute(tid("trips-runs-editor"), "data-version"), String(v0), "version");
      hold = true;
      await p.fill(tid(`trips-runs-stop-note-${B.som!.id}`), "รอหน้าล็อบบี้");
      await p.click(tid("trips-runs-save")); await p.waitForSelector(tid("trips-runs-saved"));
      eq([await p.getAttribute(tid("trips-runs-editor"), "data-awaiting"), await p.locator(tid("trips-runs-save")).isDisabled(), await p.locator(tid("trips-runs-cancel")).isDisabled()], ["true", true, true], "ปิดระหว่างรอ");
      await p.evaluate(() => (document.querySelector('[data-testid="trips-runs-save"]') as HTMLButtonElement | null)?.click());
      await p.waitForSelector(`${tid("trips-runs-editor")}[data-version="${v0 + 1}"]`, { timeout: 20_000 });
      hold = false;
      eq([await p.getAttribute(tid("trips-runs-editor"), "data-awaiting"), await p.locator(tid("trips-runs-stale")).count(), await p.inputValue(tid(`trips-runs-stop-note-${B.som!.id}`)), await planVersion(D1)], [null, 0, "รอหน้าล็อบบี้", v0 + 1], "หลังหน้าตามทัน");
      await p.fill(tid(`trips-runs-stop-note-${B.som!.id}`), "ล็อบบี้");
      await p.click(tid("trips-runs-save")); await p.waitForSelector(`${tid("trips-runs-editor")}[data-version="${v0 + 2}"]`);
      eq([await p.locator(tid("trips-runs-stale")).count(), await planVersion(D1), A((await runRows(D1)).find((x) => x.id === RUN1)?.stops).find((s) => s.bookingId === B.som!.id)?.note], [0, v0 + 2, "ล็อบบี้"], "บันทึกซ้ำทันที");
    } finally { await p.context().close(); }
  });

  await st("B-12", "มติ 5 ข้อ 2 + 5 (คนอื่นบันทึกขณะร่างถูกแก้): แท็บ ก (เจ้าของ) แก้หมายเหตุค้างไว้ · แท็บ ข บันทึกเวลาใหม่ · ก กด \"เพิ่มรถใหม่\" (หน้าโหลดใหม่) ⇒ กล่อง STALE ขึ้นเอง + บอกว่าโหลดแผนล่าสุดจะทิ้งร่าง · ร่างของ ก ยังอยู่ (ไม่ทับเงียบ) · ปิดกล่องแล้วบันทึก ⇒ STALE อีก · ฐานคงของ ข · โหลดแผนล่าสุด ⇒ ร่างจากแผนของ ข", async () => {
    skipNoBase();
    const a = await page({ cookie: sOwn }), b = await page({ cookie: sEd });
    try {
      const v0 = await planVersion(D1);
      for (const p of [a, b]) await p.goto(mfUrl(D1, "?edit=runs"), { waitUntil: "networkidle" });
      await a.fill(tid(`trips-runs-stop-note-${B.pat!.id}`), "ร่างของแท็บ ก");
      await b.fill(tid(`trips-runs-stop-time-${B.som!.id}`), "06:35"); await b.click(tid("trips-runs-save")); await b.waitForSelector(`${tid("trips-runs-editor")}[data-version="${v0 + 1}"]`);
      await a.click(tid("trips-runs-add-btn")); await a.click(tid("trips-runs-new-vehicle"));
      await a.fill(tid("trips-runs-new-vehicle-name"), "รถตู้ทดสอบ 9"); await a.fill(tid("trips-runs-new-vehicle-seats"), "10");
      await a.click(tid("trips-runs-new-vehicle-create"));
      await a.waitForSelector(tid("trips-runs-stale"), { timeout: 30_000 });
      const box = await txt(a, tid("trips-runs-stale"));
      ok(box.includes("ทิ้งร่าง") && box.includes("หมายเหตุ"), `ข้อความกล่อง ${box.slice(0, 300)}`);
      eq([await a.inputValue(tid(`trips-runs-stop-note-${B.pat!.id}`)), await a.getAttribute(tid("trips-runs-editor"), "data-version")], ["ร่างของแท็บ ก", String(v0)], "ร่างไม่ถูกทับ");
      await a.click(tid("trips-runs-stale-close"));
      await a.click(tid("trips-runs-save")); await a.waitForSelector(tid("trips-runs-stale"));
      const st1 = A((await runRows(D1)).find((x) => x.id === RUN1)?.stops);
      eq([await planVersion(D1), st1.find((s) => s.bookingId === B.som!.id)?.time, st1.find((s) => s.bookingId === B.pat!.id)?.note === "ร่างของแท็บ ก"], [v0 + 1, "06:35", false], "ฐานคงของ ข");
      await a.click(tid("trips-runs-reload")); await a.waitForSelector(`${tid("trips-runs-editor")}[data-version="${v0 + 1}"]`);
      eq([await a.inputValue(tid(`trips-runs-stop-time-${B.som!.id}`)), await a.inputValue(tid(`trips-runs-stop-note-${B.pat!.id}`)) === "ร่างของแท็บ ก", await a.locator(tid("trips-runs-save")).isDisabled()], ["06:35", false, true], "โหลดแผนล่าสุด");
    } finally { await a.context().close(); await b.context().close(); }
  });

  await st("B-13", "มติ 5 ข้อ 3 + 4 บนจอ: หมายเหตุ \"รับ 07.30-08.00\" / \"@ล็อบบี้\" ไม่แดง · อีเมล ⇒ ข้อความอีเมล · จุดรับมีเบอร์ ⇒ แดง \"รูปเบอร์โทร\" · กล่องเพิ่มรถตรวจช่อง (คนขับมีเบอร์/เวลาผิด ⇒ แดง + ปุ่มเพิ่มปิด) · พิมพ์เวลา 640 แล้วคลิกบันทึกครั้งเดียว ⇒ บันทึก 06:40", async () => {
    skipNoBase();
    const p = await page({ cookie: sEd });
    try {
      await p.goto(mfUrl(D1, "?edit=runs"), { waitUntil: "networkidle" });
      const note = tid(`trips-runs-stop-note-${B.som!.id}`), place = tid(`trips-runs-stop-place-${B.som!.id}`);
      const inv = async (sel: string) => p.getAttribute(sel, "aria-invalid");
      await p.fill(note, "รับ 07.30-08.00 หน้าล็อบบี้"); eq(await inv(note), null, "ช่วงเวลา");
      await p.fill(note, "@ล็อบบี้"); eq(await inv(note), null, "@ เดี่ยว");
      await p.fill(note, "ติดต่อ a@b.co"); eq(await inv(note), "true", "อีเมล");
      ok((await txt(p, tid(`trips-runs-stop-${B.som!.id}`))).includes("ห้ามใส่อีเมล"), "ข้อความอีเมล");
      await p.fill(note, "ล็อบบี้");
      await p.fill(place, "โทร 0812345678"); eq(await inv(place), "true", "จุดรับมีเบอร์");
      ok((await txt(p, tid(`trips-runs-stop-${B.som!.id}`))).includes("รูปเบอร์โทร"), "ข้อความจุดรับ");
      await p.click(tid("trips-runs-cancel"));
      await p.click(tid("trips-runs-add-btn")); await p.check(tid(`trips-runs-van-${VAN.v3}`));
      await p.fill(tid("trips-runs-field-driver"), "พี่ชัย 081 234 5678");
      eq([await p.getAttribute(tid("trips-runs-field-driver"), "aria-invalid"), await p.locator(tid("trips-runs-add-confirm")).isDisabled()], ["true", true], "กล่องเพิ่มรถ: คนขับ");
      await p.fill(tid("trips-runs-field-driver"), "พี่ชัย"); await p.fill(tid("trips-runs-field-endtime"), "25:00"); await p.locator(tid("trips-runs-field-driver")).focus();
      eq([await p.getAttribute(tid("trips-runs-field-endtime"), "aria-invalid"), await p.locator(tid("trips-runs-add-confirm")).isDisabled()], ["true", true], "กล่องเพิ่มรถ: เวลา");
      p.once("dialog", (d: Any) => d.accept()); await p.keyboard.press("Escape"); await p.waitForSelector(tid("trips-runs-add-dialog"), { state: "detached" });
      const v0 = await planVersion(D1);
      await p.fill(tid(`trips-runs-stop-time-${B.som!.id}`), "640");
      await p.click(tid("trips-runs-save"), { timeout: 8000 });
      await p.waitForSelector(`${tid("trips-runs-editor")}[data-version="${v0 + 1}"]`);
      eq(A((await runRows(D1)).find((x) => x.id === RUN1)?.stops).find((s) => s.bookingId === B.som!.id)?.time, "06:40", "ฐาน 06:40");
    } finally { await p.context().close(); }
  });

  // ═══════════════ ภาพ RENDER (--shots) ═══════════════
  if (SHOTS && BASE) {
    console.log(`\n── ภาพ RENDER → ${SHOTS} ──`);
    mkdirSync(SHOTS, { recursive: true });
    const shot = async (name: string, url: string, o: { w: number; cookie: string; locale?: string; act?: (p: Any) => Promise<void>; el?: string; full?: boolean }) => {
      const p = await page({ w: o.w, cookie: o.cookie, locale: o.locale });
      try {
        await p.goto(url, { waitUntil: "networkidle" }); await sleep(300);
        if (o.act) { await o.act(p); await sleep(400); }
        // เปลือกแอปเลื่อนในกล่องด้านใน ⇒ ขยายหน้าต่างให้สูงเท่าเนื้อหาก่อนถ่ายทั้งหน้า (กล่องโต้ตอบ/ฉากที่ไม่ขอทั้งหน้าใช้ความสูงเดิม)
        if (!o.el && o.full !== false) { const h = await p.evaluate(() => Math.max(...[...document.querySelectorAll("body, body *")].map((e) => e.scrollHeight))); await p.setViewportSize({ width: o.w, height: Math.min(Math.max(1000, h + 40), 14000) }); await sleep(300); }
        if (o.el) await p.locator(o.el).first().screenshot({ path: join(SHOTS, `${name}.png`) });
        else await p.screenshot({ path: join(SHOTS, `${name}.png`), fullPage: o.full !== false });
        console.log(`  📷 ${name}`);
      } catch (e) { console.log(`  ⚠️ ${name}: ${errMsg(e)}`); } finally { await p.context().close(); }
    };
    // ฉากหลักของภาพเริ่มจากแผนที่ยังมี Mika ยังไม่จัด ⇒ ตั้งรอบใหม่ (วันเดียวกันกับ D1 อีกสินค้าไม่ได้ — ใช้วันถัดไป) ด้วยข้อมูลชุดเดียวกัน
    const DS = await mkDep("PA", bkkYmd(25), "08:00");
    const C: Record<string, Bk> = {};
    for (const [k, n, a, ch, z, h] of [["som", "สมชาย ใจดี", 4, 0, ZN.zin, "ป่าตอง เมอร์ลิน"], ["jon", "Jonas Weber", 2, 0, ZN.zin, "กะรน ซี แซนด์"], ["pat", "ภัทรา สายใจ", 2, 1, ZN.zin, "กะตะ บีช รีสอร์ต"], ["ann", "Anna Schmidt", 2, 0, ZN.zout, "กมลา บีช โฮเทล"], ["sar", "Sarah Lee", 2, 1, ZN.zin, "ฉลอง วิลล่า"], ["che", "Chen Yu", 2, 0, ZN.zself, ""], ["wit", "วิทยา พรหมมา", 1, 0, ZN.zself, ""]] as const) C[k] = await mkBooking("PA", DS, n, a, ch, { zone: z, ...(h ? { hotel: h } : {}) });
    await q(`UPDATE "TripBooking" SET status = 'CANCELLED' WHERE id = $1`, [b6a.id]); // ฉาก I: จุดค้างของการจองที่ถูกยกเลิก (รถตู้ 4)
    ok((await save("ed", DS, { expectedVersion: 0, runs: [
      { resourceId: VAN.v1, driverName: "พี่ชัย", endPlace: "ท่าเรืออ่าวฉลอง", endTime: "07:50", stops: [S(C.som!, "06:45", "ป่าตอง เมอร์ลิน", "ล็อบบี้"), S(C.jon!, "07:10", "กะรน ซี แซนด์", "หน้าโรงแรม"), S(C.pat!, "07:25", "กะตะ บีช รีสอร์ต", "ล็อบบี้")] },
      { resourceId: VAN.v2, driverName: "พี่หนุ่ม", endPlace: "ท่าเรืออ่าวฉลอง", endTime: "07:50", stops: [S(C.ann!, "06:15", "กมลา บีช โฮเทล", "ล็อบบี้"), S(C.sar!, "07:35", "ฉลอง วิลล่า", "บ้านเลขที่ 12/4")] }],
      self: [S(C.che!, "08:00", "ท่าเรืออ่าวฉลอง"), S(C.wit!, "08:00", "ท่าเรืออ่าวฉลอง")] })).ok === true, "แผนภาพ");
    await sleep(1100);
    C.mik = await mkBooking("PA", DS, "Mika Tanaka", 2, 0, { zone: ZN.zin, hotel: "ป่าตอง ซีวิว" });
    const DSX = await mkDep("PP", bkkYmd(25), "07:30"); // ฉาก G: รถตู้ 3 ติดรอบพีพีวันเดียวกัน
    ok(R(await call("assignResource", ctx("own"), { unitId: U1, departureId: DSX, resourceId: VAN.v3 })).ok === true, "มอบรถตู้ 3 ให้รอบพีพี (ภาพ)");
    const RS = await runRows(DS); const R1 = RS.find((x) => x.resourceId === VAN.v1)!.id, R2 = RS.find((x) => x.resourceId === VAN.v2)!.id;
    const u = (d: string, qs = "") => mfUrl(d, qs);
    const placeMika = async (p: Any) => { await p.click(tid(`trips-runs-place-${C.mik!.id}`)); await p.check(tid(`trips-runs-dest-${R2}`)); };
    for (const w of [1440, 390]) {
      for (const loc of ["th", "en"]) {
        await shot(`A-manifest-${loc}-${w}`, u(DS), { w, cookie: sEd, locale: loc });
        await shot(`B-editor-${loc}-${w}`, u(DS, "?edit=runs"), { w, cookie: sEd, locale: loc, act: async (p) => { await p.fill(tid(`trips-runs-stop-time-${C.jon!.id}`), "07:05"); } });
        await shot(`P-sheet-${loc}-${w}`, u(DS, `?run=${R1}`), { w, cookie: sEd, locale: loc });
      }
      await shot(`C-move-${w}`, u(DS, "?edit=runs"), { w, cookie: sEd, full: false, act: placeMika });
      await shot(`D-add-${w}`, u(DS, "?edit=runs"), { w, cookie: sEd, full: false, act: async (p) => { await p.click(tid("trips-runs-add-btn")); await p.check(tid(`trips-runs-van-${VAN.v3}`)); } });
      await shot(`D-settings-${w}`, u(DS, "?edit=runs"), { w, cookie: sEd, full: false, act: async (p) => { await p.click(tid(`trips-runs-run-settings-${R1}`)); } });
      await shot(`E-after-move-${w}`, u(DS, "?edit=runs"), { w, cookie: sEd, act: async (p) => { await p.fill(tid(`trips-runs-stop-time-${C.jon!.id}`), "07:05"); await placeMika(p); await p.click(tid("trips-runs-move-confirm")); await p.click(tid("trips-runs-propose")); } });
      await shot(`F-over-${w}`, u(DS, "?edit=runs"), { w, cookie: sEd, el: tid(`trips-runs-run-${R1}`), act: async (p) => { await p.click(tid(`trips-runs-move-${C.ann!.id}`)); await p.check(tid(`trips-runs-dest-${R1}`)); await p.click(tid("trips-runs-move-confirm")); } });
      await shot(`G-clash-${w}`, u(DS, "?edit=runs"), { w, cookie: sEd, act: async (p) => { await p.click(tid("trips-runs-add-btn")); await p.check(tid(`trips-runs-van-${VAN.v3}`)); await p.click(tid("trips-runs-add-confirm")); await p.click(tid("trips-runs-save")); await p.waitForSelector(tid("trips-runs-error")); } });
      await shot(`IL-states-${w}`, u(D6, "?edit=runs"), { w, cookie: sOwn });
      if (canJ) await shot(`J-after-reminder-${w}`, u(D4, "?edit=runs"), { w, cookie: sEd, full: false, act: async (p) => { await p.fill(tid(`trips-runs-stop-time-${b4!.id}`), w === 390 ? "22:10" : "22:20"); await p.click(tid("trips-runs-save")); await p.waitForSelector(tid("trips-runs-after-reminder")); } });
      await shot(`K-cancelled-${w}`, u(D3), { w, cookie: sOwn });
      await shot(`L-no-vans-${w}`, `${BASE}/app/u/${await unitSlug(UB)}/trips/departures/${DB}/manifest?edit=runs`, { w, cookie: sOb });
      await shot(`M-noperm-${w}`, u(DS), { w, cookie: sVw });
      await shot(`N-never-${w}`, u(D2), { w, cookie: sOwn });
      await shot(`N-never-editor-${w}`, u(D2, "?edit=runs"), { w, cookie: sOwn });
      await shot(`O-invalid-${w}`, u(DS, "?edit=runs"), { w, cookie: sEd, act: async (p) => { await p.fill(tid(`trips-runs-stop-time-${C.jon!.id}`), "08:10"); await p.fill(tid(`trips-runs-stop-place-${C.jon!.id}`), ""); await p.fill(tid(`trips-runs-stop-time-${C.pat!.id}`), "23:40"); } });
      // มติรอบ 5: กล่องเพิ่มรถตรวจช่อง (ข้อ 4) · เหตุตรงของจุดรับ/หมายเหตุ (ข้อ 3)
      await shot(`D-add-invalid-${w}`, u(DS, "?edit=runs"), { w, cookie: sEd, full: false, act: async (p) => { await p.click(tid("trips-runs-add-btn")); await p.check(tid(`trips-runs-van-${VAN.v3}`)); await p.fill(tid("trips-runs-field-driver"), "พี่เอก 081 234 5678"); await p.fill(tid("trips-runs-field-endtime"), "25:00"); await p.locator(tid("trips-runs-field-driver")).focus(); } });
      await shot(`O-sensitive-${w}`, u(DS, "?edit=runs"), { w, cookie: sEd, el: tid(`trips-runs-run-${R1}`), act: async (p) => { await p.fill(tid(`trips-runs-stop-note-${C.som!.id}`), "รับ 07.30-08.00 @ล็อบบี้"); await p.fill(tid(`trips-runs-stop-place-${C.jon!.id}`), "โทร 0812345678"); await p.fill(tid(`trips-runs-stop-note-${C.pat!.id}`), "ติดต่อ a@b.co"); } });
      await shot(`Q-sheet-incomplete-${w}`, u(D6, `?run=${(await runRows(D6)).find((x) => x.resourceId === VAN.v2)!.id}`), { w, cookie: sOwn });
    }
    // ฉาก H (STALE): บันทึกแข่งจากบริการ แล้วกดบันทึกในจอ
    for (const w of [1440, 390]) await shot(`H-stale-${w}`, u(DS, "?edit=runs"), { w, cookie: sEd, full: false, act: async (p) => {
      await p.fill(tid(`trips-runs-stop-time-${C.jon!.id}`), "07:05");
      const v = await planVersion(DS); const rs = await runRows(DS);
      const r = await save("own", DS, { expectedVersion: v, runs: rs.map((x) => ({ id: x.id, resourceId: x.resourceId, driverName: x.driverName, endPlace: "ท่าเรืออ่าวฉลอง", endTime: "07:50", stops: A(x.stops).map((s) => ({ bookingId: s.bookingId, place: s.place, note: s.note ?? null, time: s.time })) })), self: [S(C.che!, "08:00", "ท่าเรืออ่าวฉลอง"), S(C.wit!, "08:00", "ท่าเรืออ่าวฉลอง")] });
      ok(r.ok === true, `บันทึกแข่ง ${fmt(r)}`);
      await p.click(tid("trips-runs-save")); await p.waitForSelector(tid("trips-runs-stale"));
    } });
  }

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
