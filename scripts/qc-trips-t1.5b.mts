// QC — TRIPS T1.5 รอบ b · จอเช็กอินไกด์/พนักงาน (ออฟไลน์) · ลิงก์ทีมงานสาธารณะ · จอปิดทริป/หลังปิด · การ์ดรอปิดทริป · กล่องส่งให้ไกด์ — ชุดของผู้สร้าง (ระดับเบา)
// ใบ: ledger/trips-briefs/T1.5.md (+ มติผู้คุม รอบ 1–6) · ภาพ ledger/design-trips/12b-* · บริการรอบ a1/a2 (ไม่แก้ตรรกะ)
// กลุ่ม: C ซอร์ส/ทะเบียน · V ตัวอ่านของจอ (ฐาน QC · ร้านชั่วคราว) · B เซิร์ฟเวอร์จริง (--base http://127.0.0.1:3243): หน้า · สิทธิ์ · ยิง action ตรง · ลิงก์ทีมงาน · ออฟไลน์ · ปิดทริป · ล้น/คีย์ดิบ
// 🔴 ร้านชั่วคราว slug `trips-t15b-*` (ลบใน finally + กวาดค้างตอนเริ่ม) · นาฬิกาจริง (เซิร์ฟเวอร์ใช้นาฬิกาจริง) — รอบทดสอบอยู่ช่วงชั่วโมงรอบตอนนี้
// R7 (มติผู้คุม รอบ 7 · รอบแก้เดียว): R7-1 เงินรั่วถึงผู้ไม่มี trips.booking.view (ฟิกซ์เจอร์มีค่าคอมฯ เอเจนซี่ + เก็บแทนของคนไม่มาจริง · VM/action/HTML+RSC · ตัวควบคุมเจ้าของ) ·
//   R7-2 คิวที่ยังไม่ส่งเมื่อ 401/410 · R7-3 คนเดินทางหลังปิด (ที่นั่ง vs สแกน) · R7-4 ติ๊กล้างเมื่อ planHash เปลี่ยน · R7-5 หลังปิดรายชื่อว่าง · R7-7 แยกข้อผิดพลาด ·
//   R7-8 แลกโทเค็นซ้ำได้/หลายลิงก์ · R7-9 Origin/เพดานไบต์/ชื่อย่อคำเดียว
// 🔴 --shots ⇒ ภาพคู่ MOCKUP|RENDER ลง scratchpad/t1.5b/pairs-r2/ (ไม่ใช่ข้อสอบ)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-t1.5b.mts --base http://127.0.0.1:3243 [--shots]
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { PRODUCT_RACHA } from "./trips-fixture.mjs";

const LABEL = "qc-trips-t1.5b";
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
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown) => { try { return String(JSON.stringify(v)).slice(0, 360); } catch { return String(v); } };
const ok = (c: unknown, why: string) => { if (!c) throw new AssertFail(why); };
const eq = (a: unknown, b: unknown, what: string) => { if (!isDeepStrictEqual(a, b)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(b)}`); };
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const R = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const A = (v: unknown): Rec[] => (Array.isArray(v) ? v.map(R) : []);
const hex = (n = 4) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `t15bqc${p}${hex(5)}`;
const st = async (id: string, name: string, fn: () => unknown) => {
  try { await fn(); cks.push({ id, ok: true }); console.log(`  ✅ [${id}] ${name}`); }
  catch (e) {
    if (e instanceof SkipErr) { cks.push({ id, ok: true, skip: true }); console.log(`  ⏭️  [${id}] ${name} — ข้าม: ${e.message}`); return; }
    cks.push({ id, ok: false }); console.log(`  ❌ [${id}] ${name} — ${e instanceof AssertFail ? e.message : `throw: ${errMsg(e)} ${e instanceof Error ? String(e.stack).split("\n").slice(1, 4).join(" | ") : ""}`}`);
  }
};
const argOf = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? String(process.argv[i + 1] ?? "") : ""; };
const BASE = argOf("--base").replace(/\/$/, "");
const SHOTS = process.argv.includes("--shots");
if (BASE && !/^http:\/\/127\.0\.0\.1:\d+$/.test(BASE)) { console.error(`🔴 ${LABEL}: --base ต้องเป็น http://127.0.0.1:<port>`); process.exit(2); }
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const walk = (rel: string, out: string[] = []): string[] => { const abs = join(ROOT, rel); if (!existsSync(abs)) return out; for (const n of readdirSync(abs)) { const p = join(rel, n); if (statSync(join(ROOT, p)).isDirectory()) walk(p, out); else out.push(p); } return out; };

// ═══════════════ C: ซอร์ส/ทะเบียน ═══════════════
console.log(`\n===== ${LABEL} · ${new Date().toISOString()} =====\n── C: ซอร์ส/ทะเบียน ──`);
const M = "src/lib/modules/trips/";
const NEW_FILES = [
  M + "close-screens.ts", M + "close-actions.ts", M + "ops-actions.ts",
  "src/app/app/u/[unitSlug]/trips/departures/[departureId]/close/page.tsx", "src/app/app/u/[unitSlug]/trips/departures/[departureId]/ops/page.tsx",
  "src/app/crew/[shop]/page.tsx", "src/app/crew/[shop]/api/route.ts",
  ...["CloseParts", "CloseScreen", "ClosedView", "AwaitingCard", "CrewLinkDialog"].map((n) => `src/components/trips/close/${n}.tsx`),
  ...["OpsScreen", "OpsParts", "OpsCamera", "OpsStaff", "CrewApp"].map((n) => `src/components/trips/ops/${n}.tsx`), "src/components/trips/ops/ops-store.ts",
];
await st("C-1", "server action ทุกตัว: \"use server\" · requireUnit + assertCan (F6) · unitId จาก slug · คีย์อ่อนไหว close=trips.trip.close · fix=trips.booking.fix · ลิงก์=trips.ops.share · เช็กอิน/ยกเลิก=trips.ops.checkin", () => {
  const ca = read(M + "close-actions.ts"), oa = read(M + "ops-actions.ts");
  for (const [f, s] of [["close-actions", ca], ["ops-actions", oa]] as const) {
    ok(/^"use server";/.test(s), `${f} ไม่มี use server`);
    ok(/requireUnit\(/.test(s) && /assertCan\(/.test(s), `${f} ด่าน`);
    ok(!/input\.unitId|body\.unitId|b\.unitId/.test(stripComments(s)), `${f} รับ unitId จากผู้เรียก`);
    ok(!/\bnow\s*:/.test(stripComments(s)), `${f} รับเวลา`);
  }
  const fnBody = (s: string, n: string) => { const i = s.indexOf(`export async function ${n}(`); return i < 0 ? "" : s.slice(i, s.indexOf("\n}\n", i)); };
  for (const [n, k] of [["previewCloseAction", "trips.trip.close"], ["closeTripAction", "trips.trip.close"], ["closeLateBookingAction", "trips.trip.close"], ["confirmNoShowFixAction", "trips.booking.fix"]] as const) ok(fnBody(ca, n).includes(`"${k}"`), `${n} ⇒ ${k}`);
  for (const [n, k] of [["issueCrewLinkAction", "P_SHARE"], ["revokeCrewLinkAction", "P_SHARE"], ["listCrewLinksAction", "P_SHARE"], ["submitOpsCheckinsAction", "P_CHECKIN"], ["undoOpsCheckinAction", "P_CHECKIN"], ["submitOpsReportAction", "P_CHECKIN"]] as const) ok(new RegExp(`enter\\(unitSlug, input, \\[${k}\\]\\)`).test(fnBody(oa, n)), `${n} ⇒ ${k}`);
  ok(/issueCrewLink\(staffCtx\(e\), \{ departureId: e\.body\.departureId, role: "GUIDE" \}\)/.test(oa), "ออกลิงก์ได้เฉพาะไกด์ (คนขับรอบ c)");
});
await st("C-2", "i18n ไทย+อังกฤษ ops/close/closed/crew คีย์ตรงกัน · ไม่มีชื่อโดเมนแพลตฟอร์มตายตัวในไฟล์ใหม่ · ไม่มีคำว่า token/planHash/eventKey ในข้อความผู้ใช้", () => {
  const th = JSON.parse(read("src/messages/th/trips.json")), en = JSON.parse(read("src/messages/en/trips.json"));
  const keys = (o: Rec, p = ""): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v as Rec, `${p}${k}.`) : [`${p}${k}`])).sort();
  for (const k of ["ops", "close", "closed", "crew"]) eq(keys(R(th[k])), keys(R(en[k])), `คีย์ ${k}`);
  ok(keys(R(th.ops)).length > 150 && keys(R(th.close)).length > 100, "คีย์น้อย");
  const vals = (o: Rec): string[] => Object.values(o).flatMap((v) => (v && typeof v === "object" ? vals(v as Rec) : [String(v)]));
  eq(["ops", "close", "closed", "crew"].flatMap((k) => [...vals(R(th[k])), ...vals(R(en[k]))]).filter((s) => /token|planHash|eventKey|idempot|undefined/i.test(s)), [], "ศัพท์เทคนิค");
  const src = NEW_FILES.map(read).join("\n");
  eq(src.match(/shark\.in\.th|https?:\/\/[a-z0-9.-]+\.(com|th|app|io)\b/gi) ?? [], [], "โดเมนตายตัว");
  eq(NEW_FILES.filter((f) => !read(f)), [], "ไฟล์หาย");
});
await st("C-3", "ลิงก์ทีมงาน: ไม่มี route [token] · route ส่ง no-store/noindex/no-referrer · ลบคุกกี้เมื่อ 401/410 · zxing โหลดแบบ dynamic เท่านั้น · ไฟล์ crew* ไม่เรียกบริการปิดทริป · หน้า /crew ไม่อ่านฐาน", () => {
  eq(walk("src/app").filter((d) => /crew/i.test(d) && /\[(token|t|code|key)\]/i.test(d)), [], "route ที่มีโทเค็นใน path");
  const rt = read("src/app/crew/[shop]/api/route.ts");
  ok(/"Cache-Control": "no-store"/.test(rt) && /"X-Robots-Tag": "noindex, nofollow"/.test(rt) && /"Referrer-Policy": "no-referrer"/.test(rt), "หัวคำตอบ");
  ok(/f\.code === "UNAUTHORIZED" \|\| f\.code === "LINK_GONE"/.test(rt) && /expires: new Date\(0\)/.test(rt), "ลบคุกกี้");
  ok(/bookRequestFromHeaders\(/.test(rt) && /CREW_COOKIE_PREFIX/.test(rt), "clientKey/คุกกี้ต่อลิงก์");
  const pg0 = read("src/app/crew/[shop]/page.tsx");
  ok(/index: false/.test(pg0) && /referrer: "no-referrer"/.test(pg0) && !/@\/lib\/core\/db|prisma|cookies\(/.test(stripComments(pg0)), "หน้า /crew");
  eq(walk("src").filter((f) => /\.(ts|tsx)$/.test(f) && /from ["']@zxing\/browser["']/.test(read(f))), [], "zxing import แบบ static");
  eq(walk("src").filter((f) => /crew/i.test(f) && /\.(ts|tsx)$/.test(f) && /\b(previewTripClose|closeTrip|confirmNoShowFix|closeLateBooking)\b/.test(stripComments(read(f)))), [], "ไฟล์ crew เรียกบริการปิด");
  ok(!/sessionStorage|localStorage\.setItem\([^)]*token/i.test(read("src/components/trips/ops/CrewApp.tsx")) && /history\.replaceState/.test(read("src/components/trips/ops/CrewApp.tsx")), "โทเค็นถูกเก็บ/ไม่ลบจากแถบที่อยู่");
});
await st("C-4", "ชั้นจอไม่คิดเงินเอง (ไม่เรียก earnedOf/revenueOfSnapshot/emitMoney ในไฟล์จอ) · ไม่แก้ close.ts/close-core.ts/jobs.ts/ops*.ts/crew.ts · ไม่มี migration ใหม่ของรอบ b", () => {
  const ui = NEW_FILES.filter((f) => f.endsWith(".tsx")).map(read).join("\n");
  eq(ui.match(/\b(earnedOf|revenueOfSnapshot|emitMoney|snapshotTotalsOf|receiptVatSatang)\b/g) ?? [], [], "ตรรกะเงินในจอ");
  ok(!/\bearnedOf\b|\bemitMoney\b/.test(read(M + "close-screens.ts")), "ตัวอ่านคิดคอมฯ เอง");
  const dirs = readdirSync(join(ROOT, "prisma/migrations")).filter((d) => d > "20270207010000_trips_t15b");
  ok(dirs.every((d) => !/t15b|t1\.5b|trips_t15c/.test(d)) , `migration ใหม่ ${dirs.join(",")}`);
});

// ═══════════════ ฐาน QC ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 6 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await pool.query<T>(sql, p)).rows;
const SLUG = "trips-t15b-";
const IDN_QC = "T15B-QC เอเจนซี่";
const EMAIL = "trips-t15b-";
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
async function insertRow(table: string, vals: Rec): Promise<string> {
  if (!colCache.has(table)) colCache.set(table, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [table]));
  const c0 = colCache.get(table)!;
  const v: Rec = { ...vals }; const names = new Set(c0.map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of c0) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    v[c.column_name] = t === "text" ? `qc${hex(4)}` : ["integer", "bigint", "numeric", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  await q(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}
const tenantIds: string[] = [];
async function cleanup() {
  const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
  const tids = [...new Set([...tenantIds, ...stale])];
  if (tids.length) {
    try { for (const t of tids) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`trips:%${t}%`]); } catch { /* */ }
    const tables = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
    let pending = tables;
    for (let i = 0; i < 12 && pending.length; i++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
    if (pending.length) console.log(`  ⚠️ ลบไม่หมด: ${pending.join(", ")}`);
    await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]);
  }
  await pool.query(`DELETE FROM "AgentIdentity" WHERE "displayName" LIKE $1 AND id NOT IN (SELECT "identityId" FROM "AgentAccount" WHERE "identityId" IS NOT NULL)`, [`${IDN_QC}%`]).catch(() => undefined);
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Membership", "Session"]) await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]).catch(() => undefined); await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); }
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let BR: any = null;
let exit = 1;
const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
try {
  await cleanup();
  console.log("\n── V: ตัวอ่านของจอ (ร้านชั่วคราว) ──");
  const TRI = (await import("@/lib/modules/trips")) as unknown as Rec;
  const SCR = (await import("@/lib/modules/trips/close-screens")) as unknown as Rec;
  const SETI = (await import("@/lib/core/settings")) as unknown as Rec;
  const T = (n: string) => { const f = TRI[n]; if (typeof f !== "function") throw new AssertFail(`facade ไม่มี ${n}`); return f as AnyFn; };
  const tA = rid("ta"), tB = rid("tb");
  const uA = rid("ua"), uA2 = rid("uz"), uB = rid("ub");
  const UT: Record<string, string> = { [uA]: tA, [uA2]: tA, [uB]: tB };
  const USR: Record<string, string> = {};
  const SLUGS: Record<string, string> = { [tA]: `${SLUG}${STAMP}-a`, [tB]: `${SLUG}${STAMP}-b` };
  const USLUG: Record<string, string> = { [uA]: `${SLUG}ua-${STAMP}`, [uA2]: `${SLUG}uz-${STAMP}`, [uB]: `${SLUG}ub-${STAMP}` };
  for (const [t, n] of [[tA, "อันดามันไดฟ์ ทดสอบ"], [tB, "ร้านอื่น ทดสอบ"]] as const) { await insertRow("Tenant", { id: t, name: n, slug: SLUGS[t], status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(t); }
  for (const u of Object.keys(UT)) await insertRow("BusinessUnit", { id: u, tenantId: UT[u], type: "TRIPS", status: "ACTIVE", name: `ทัวร์ภูเก็ต ${u.slice(-4)}`, slug: USLUG[u], settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
  const mkUser = async (tenant: string, k: string, role: string, perms: Rec = {}) => {
    const id = rid(`us${k}`); USR[k] = id;
    await insertRow("User", { id, email: `${EMAIL}${k}-${STAMP}@qc.invalid`, name: `นิดา ${k}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: id, tenantId: tenant, role, unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
  };
  await mkUser(tA, "own", "OWNER");
  await mkUser(tA, "ro", "STAFF", { "trips.departure.view": true, "trips.booking.view": true, "trips.ops.checkin": true }); // ดูอย่างเดียวของปิดทริป · เช็กอินได้
  await mkUser(tA, "vw", "STAFF", { "trips.departure.view": true }); // ไม่มีสิทธิ์เงิน/เช็กอิน/แชร์
  await mkUser(tA, "cl", "STAFF", { "trips.departure.view": true, "trips.trip.close": true }); // R7-1: ปิดทริปได้ แต่ไม่มี trips.booking.view
  await mkUser(tB, "own2", "OWNER");
  for (const t of [tA, tB]) await insertRow("PaymentProfile", { id: rid("pp"), tenantId: t, promptpayId: "0812345678", displayName: `ร้าน T15b ${STAMP}`, updatedAt: new Date() });
  const actorOf = (userId: string) => ({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId });
  const PARK_ADULT = PRODUCT_RACHA.parkAdultSatang, PARK_CHILD = PRODUCT_RACHA.parkChildSatang;
  for (const u of Object.keys(UT)) {
    const t = UT[u] as string;
    const park = R(R(await (SETI.resolveSetting as AnyFn)({ tenantId: t }, "trips.parkFee.table", { unitId: u })).value);
    const r = R(await (SETI.setSettings as AnyFn)(actorOf(USR[t === tA ? "own" : "own2"] as string), { tenantId: t }, [
      { key: "trips.tax.vatRegistered", scope: "UNIT", scopeId: u, value: { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 } },
      { key: "trips.parkFee.table", scope: "UNIT", scopeId: u, value: { ...park, shopRates: [{ label: "เกาะราชา", adultSatang: PARK_ADULT, childSatang: PARK_CHILD, diverSatang: null, effectiveFrom: "2026-11-01" }] } },
      { key: "trips.pay.depositPct", scope: "UNIT", scopeId: u, value: 100 },
      { key: "trips.ops.autoCloseHoursAfterEnd", scope: "UNIT", scopeId: u, value: u === uA2 ? 12 : null },
      { key: "trips.ops.noShowFixHours", scope: "UNIT", scopeId: u, value: 48 },
    ], { ackLegalWarn: true }));
    ok(r.ok === true, `setSettings ${fmt(r)}`);
  }
  type Prod = { id: string; opt: string; unit: string; tenant: string; pt: Record<string, string> };
  const PRD: Record<string, Prod> = {};
  const mkProd = async (k: string, unitId: string) => {
    const tenantId = UT[unitId] as string;
    const id = rid(`p${k}`), opt = rid(`o${k}`);
    await insertRow("TripProduct", { id, tenantId, unitId, slug: `t15bqc-${k}-${STAMP}`.toLowerCase(), productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: "เกาะราชาใหญ่ เดย์ทริป", en: "Racha Yai Day Trip" }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2026-10-01T00:00:00Z"), updatedAt: new Date() });
    await insertRow("TripOption", { id: opt, tenantId, unitId, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม", en: "Join-in" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    const pt: Record<string, string> = {};
    for (const [i, code] of ["ADULT", "CHILD"].entries()) pt[code] = await insertRow("TripPaxType", { id: rid(`pt${code}`), tenantId, unitId, productId: id, code, label: JSON.stringify(code === "ADULT" ? { th: "ผู้ใหญ่", en: "adult" } : { th: "เด็ก", en: "child" }), ageMin: code === "CHILD" ? 4 : 12, ageMax: code === "CHILD" ? 11 : null, countsTowardCapacity: true, sortOrder: i, active: true, updatedAt: new Date() });
    await insertRow("TripExtra", { id: rid("xpark"), tenantId, unitId, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: PARK_ADULT, paxPrices: { ADULT: PARK_ADULT, CHILD: PARK_CHILD }, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), active: true, sortOrder: 0, updatedAt: new Date() });
    for (const [code, amt] of [["ADULT", PRODUCT_RACHA.adultSatang], ["CHILD", PRODUCT_RACHA.childSatang]] as const) await insertRow("TripPrice", { id: rid("pr"), tenantId, unitId, productId: id, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amt, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PRD[k] = { id, opt, unit: unitId, tenant: tenantId, pt };
  };
  await mkProd("A", uA); await mkProd("Z", uA2); await mkProd("B", uB);
  type Dep = { id: string; unit: string; prod: string; startsAt: Date; endsAt: Date; localDate: string };
  const bkkYmd = (d: Date) => new Date(d.getTime() + 7 * HOUR).toISOString().slice(0, 10);
  const mkDep = async (k: string, startsAt: Date, hours = 8): Promise<Dep> => {
    const p = PRD[k] as Prod; const id = rid("d"); const endsAt = new Date(startsAt.getTime() + hours * HOUR); const localDate = bkkYmd(startsAt);
    await insertRow("TripDeparture", { id, tenantId: p.tenant, unitId: p.unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate, startsAt, endsAt, status: "OPEN", capacity: 30, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    return { id, unit: p.unit, prod: k, startsAt, endsAt, localDate };
  };
  const now0 = Date.now();
  const roundMin = (ms: number) => new Date(Math.floor(ms / MIN) * MIN);
  const D1 = await mkDep("A", roundMin(now0 - 10 * HOUR)); // จบแล้ว 2 ชม. · สแกนบางส่วน
  const D2 = await mkDep("A", roundMin(now0 - 11 * HOUR)); // จบแล้ว · ไม่สแกน
  const D3 = await mkDep("A", roundMin(now0 + 5 * HOUR)); // ยังไม่ออก (ลิงก์ไกด์ · หน้าเช็กอิน)
  const DZ = await mkDep("Z", roundMin(now0 - 20 * HOUR)); // หน่วยที่สอง · ปิดเอง 12 ชม.
  const DB = await mkDep("B", roundMin(now0 - 10 * HOUR)); // ร้านอื่น
  const staffCtx = (u: string, unit: string, now: Date) => ({ tenantId: UT[unit], unitId: unit, channel: "COUNTER", actor: { kind: "STAFF", userId: USR[u] }, now, locale: "th" });
  const ownerOf = (unit: string) => (UT[unit] === tA ? "own" : "own2");
  let phoneN = 0;
  const book = async (d: Dep, adults: number, child = 0, name = `ผู้จอง ${hex(2)}`): Promise<string> => {
    const p = PRD[d.prod] as Prod; const now = new Date(d.startsAt.getTime() - 2 * DAY);
    const ctx = staffCtx(ownerOf(d.unit), d.unit, now);
    const lines = [{ productKind: "TRIP", unitId: p.unit, productId: p.id, slotId: d.id, optionId: p.opt, pax: [{ paxTypeId: p.pt.ADULT, qty: adults }, ...(child ? [{ paxTypeId: p.pt.CHILD, qty: child }] : [])], extras: [] }];
    const qt = R(await T("quoteTrips")(ctx, { lines })); ok(qt.ok === true, `quote ${fmt(qt)}`);
    phoneN++;
    const r = R(await T("bookTripsNow")(ctx, { quote: { lines }, quoteId: R(qt.value).quoteId, quoteExpiresAt: R(qt.value).expiresAt, idempotencyKey: `qcT15b${hex(6)}`, booker: { name, phone: `0640${String(phoneN).padStart(6, "0")}` }, pay: { method: "PAY_LATER" } }));
    ok(r.ok === true, `book ${fmt(r)}`);
    return String(A(r.value)[0]?.bookingId ?? "");
  };
  const payableOf = async (id: string) => Number(R(R((await q<Rec>(`SELECT "policySnapshot" FROM "TripBooking" WHERE id = $1`, [id]))[0]?.policySnapshot).totals).payableSatang ?? 0);
  const pay = async (id: string, amount: number, now: Date) => {
    const b = (await q<Rec>(`SELECT "unitId" FROM "TripBooking" WHERE id = $1`, [id]))[0]!;
    const r = R(await T("recordTripPayment")(staffCtx(ownerOf(String(b.unitId)), String(b.unitId), now), { bookingId: id, amountSatang: amount, tender: "PROMPTPAY", reference: `QCT15B${hex(3)}`, idempotencyKey: `qcT15bpay${hex(6)}` }));
    ok(r.ok === true, `pay ${fmt(r)}`);
  };
  const checkin = async (d: Dep, id: string, n: number) => {
    const r = R(await T("recordCheckinEvents")(staffCtx(ownerOf(d.unit), d.unit, new Date()), { departureId: d.id, events: [{ bookingId: id, kind: "CHECKIN", paxCount: n, deviceId: "qc-dev", epoch: 0, eventKey: `qc:${hex(8)}` }] }));
    ok(r.ok === true && A(R(r.value).results)[0]?.result === "APPLIED", `checkin ${fmt(r)}`);
  };
  // D1: Sarah จ่ายครบ 2 ผู้ใหญ่ (มา 2) · Jonas ยังไม่จ่าย 3 คน (มา 2 ⇒ ค้างหลังเดินทาง) · วิทยา จ่ายครบ 1 (ไม่มา)
  const b1 = await book(D1, 2, 0, "Sarah Lee"); await pay(b1, await payableOf(b1), new Date(D1.startsAt.getTime() - DAY));
  const b2 = await book(D1, 2, 1, "Jonas Weber");
  const b3 = await book(D1, 1, 0, "วิทยา พรหมมา"); await pay(b3, await payableOf(b3), new Date(D1.startsAt.getTime() - DAY));
  await checkin(D1, b1, 2); await checkin(D1, b2, 2);
  const b4 = await book(D2, 2, 0, "ภัทรา สายใจ"); await pay(b4, await payableOf(b4), new Date(D2.startsAt.getTime() - DAY));
  const b5 = await book(D3, 4, 0, "สมชาย ใจดี"); const b6 = await book(D3, 2, 1, "Chen Yu"); await pay(b6, await payableOf(b6), new Date(D3.startsAt.getTime() - DAY)); const b7 = await book(D3, 1, 0, "Mia Klein");
  const bz = await book(DZ, 2, 0, "หน่วยสอง"); await pay(bz, await payableOf(bz), new Date(DZ.startsAt.getTime() - DAY));
  const bB = await book(DB, 2, 0, "ร้านอื่น"); void bB;
  // R7-1 ฟิกซ์เจอร์เงินจริง: DM = รอบจบแล้ว · m1 จ่ายครบ มา 2 + ค่าคอมฯ เอเจนซี่ (NETTED 700 บาท · ได้สิทธิ์ตอนปิด) · m2 จ่ายครบ (รวมค่าอุทยาน = เก็บแทน) ไม่มา
  const DM = await mkDep("A", roundMin(now0 - 10 * HOUR - 5 * MIN));
  const m1 = await book(DM, 2, 0, "ปกรณ์ ทองดี"); await pay(m1, await payableOf(m1), new Date(DM.startsAt.getTime() - DAY));
  const m2 = await book(DM, 1, 0, "ลลิตา ศรีสุข"); await pay(m2, await payableOf(m2), new Date(DM.startsAt.getTime() - DAY));
  await checkin(DM, m1, 2);
  const ACC_M = rid("acc"), IDN_M = rid("idn");
  await insertRow("AgentIdentity", { id: IDN_M, displayName: `${IDN_QC} ${STAMP}`, publicCode: `AG-${Array.from(randomBytes(6)).map((x) => "23456789ABCDEFGHJKMNPQRSTVWXYZ"[x % 30]).join("")}`, status: "ACTIVE", updatedAt: new Date() });
  await insertRow("AgentAccount", { id: ACC_M, tenantId: tA, identityId: IDN_M, kind: "AGENT", code: `QM${hex(3)}`.toUpperCase(), status: "ACTIVE", partyId: rid("party"), legalName: "บจก. เอเจนซี่ ทดสอบ T15b", payeeType: "TH_JURISTIC", country: "TH", approvedAt: new Date(), updatedAt: new Date() });
  await q(`UPDATE "TripBooking" SET "agentAccountId" = $2 WHERE id = $1`, [m1, ACC_M]);
  await insertRow("AgentCommission", { id: rid("cm"), tenantId: tA, agentAccountId: ACC_M, bookingKind: "TRIP", bookingId: m1, bookingUnitId: uA, baseSatang: 700_000, rateBp: 1_000, commissionSatang: 70_000, vatSatang: 0, whtMode: "NONE", whtRateBp: 0, whtSatang: 0, clawbackSatang: 0, currency: "THB", status: "PENDING", settleMode: "NETTED", updatedAt: new Date() });
  const ctx = (k: string, tenant = tA) => ({ tenantId: tenant, actorUserId: USR[k] as string });
  const S = (n: string) => SCR[n] as AnyFn;

  await st("V-1", "loadCloseScreenVM: เจ้าของ ⇒ ตัวอย่าง (planHash · 2 เดินทาง 1 ไม่มา · ยอดค้าง Jonas) + ชื่อผู้จอง · ผู้ไม่มี trips.trip.close ⇒ previewError FORBIDDEN (ดูอย่างเดียว) · ไม่มี booking.view ⇒ ยอด null · หน่วยอื่น/ร้านอื่น ⇒ NOT_FOUND", async () => {
    const o = R(await S("loadCloseScreenVM")(ctx("own"), { unitId: uA, departureId: D1.id })); ok(o.ok === true, fmt(o));
    const vm = R(o.vm), pv = R(vm.preview);
    ok(/^[0-9a-f]{64}$/.test(String(pv.planHash)), "planHash");
    eq([R(pv.counts).travelled, R(pv.counts).noShow], [2, 1], "ผล");
    const f = new Map(A(vm.bookings).map((b) => [b.bookingId, b]));
    eq([f.get(b1)?.booker, f.get(b3)?.booker], ["Sarah Lee", "วิทยา พรหมมา"], "ชื่อผู้จอง");
    ok(Number(A(pv.bookings).find((b) => b.bookingId === b2)?.outstandingSatang) > 0, "ยอดค้าง Jonas");
    const ro = R(R(await S("loadCloseScreenVM")(ctx("ro"), { unitId: uA, departureId: D1.id })).vm);
    eq([ro.preview, R(ro.previewError).code, R(ro.caps).canClose], [null, "FORBIDDEN", false], "ดูอย่างเดียว");
    const vw = R(R(await S("loadCloseScreenVM")(ctx("vw"), { unitId: uA, departureId: D1.id })).vm);
    eq(A(vw.bookings).map((b) => b.outstandingSatang).filter((x) => x !== null), [], "ไม่มีสิทธิ์เงิน ⇒ null");
    eq([R(await S("loadCloseScreenVM")(ctx("own"), { unitId: uA, departureId: DZ.id })).code, R(await S("loadCloseScreenVM")(ctx("own"), { unitId: uA, departureId: DB.id })).code, R(await S("loadCloseScreenVM")(ctx("own2", tB), { unitId: uA, departureId: D1.id })).code], ["NOT_FOUND", "NOT_FOUND", "NOT_FOUND"], "ข้ามหน่วย/ร้าน");
  });
  await st("V-2", "loadAwaitingCardVM: D1 สแกนไม่ครบ (PARTIAL_SCAN · zero 1) · D2 ไม่สแกน · หน่วยที่สองมีเวลา 'ระบบจะปิดเอง' · ไม่มีสิทธิ์ดูรอบ ⇒ ไม่ผ่าน", async () => {
    const o = R(await S("loadAwaitingCardVM")(ctx("own"), { unitId: uA })); ok(o.ok === true, fmt(o));
    const rows = A(R(o.vm).open); const r1 = rows.find((r) => r.departureId === D1.id), r2 = rows.find((r) => r.departureId === D2.id);
    ok(r1 && (r1.reasons as string[]).includes("PARTIAL_SCAN") && r1.zeroBookings === 1 && r1.scanned === true && r1.checkedPax === 4, `D1 ${fmt(r1)}`);
    ok(r2 && (r2.reasons as string[]).includes("UNSCANNED") && r2.scanned === false && r2.autoCloseAt === null, `D2 ${fmt(r2)}`);
    const z = A(R(R(await S("loadAwaitingCardVM")(ctx("own"), { unitId: uA2 })).vm).open).find((r) => r.departureId === DZ.id);
    ok(z && z.autoCloseAt !== null, `ปิดเอง ${fmt(z)}`);
    eq(R(await S("loadAwaitingCardVM")(ctx("own2", tB), { unitId: uA })).ok, false, "ร้านอื่น");
  });
  await st("V-3", "loadCrewLinksVM: ชื่อผู้ออก · เวลาหมดอายุถ้าออกใหม่ (จบรอบ + 24 ชม.) · ไม่มี trips.ops.share ⇒ ไม่ผ่าน · ไม่มีโทเค็น/แฮชในผล", async () => {
    const iss = R(await T("issueCrewLink")(staffCtx("own", uA, new Date()), { departureId: D3.id, role: "GUIDE" })); ok(iss.ok === true, fmt(iss));
    const o = R(await S("loadCrewLinksVM")(ctx("own"), { unitId: uA, departureId: D3.id })); ok(o.ok === true, fmt(o));
    const vm = R(o.vm); const l = A(vm.links)[0];
    eq([l?.createdBy, l?.state, vm.crewLinkHours], ["นิดา own", "ACTIVE", 24], "แถว");
    ok(vm.expiresIfNew !== null, "หมดอายุถ้าออกใหม่");
    const s = JSON.stringify(vm); ok(!s.includes(String(R(iss.value).token)) && !/tokenHash/.test(s), "โทเค็นหลุด");
    eq(R(await S("loadCrewLinksVM")(ctx("ro"), { unitId: uA, departureId: D3.id })).code, "FORBIDDEN", "ไม่มีสิทธิ์แชร์");
  });

  // ═══ B: เซิร์ฟเวอร์จริง ═══
  console.log("\n── B: เซิร์ฟเวอร์จริง (--base) ──");
  const skipNoBase = () => { if (!BASE) throw new SkipErr("ไม่มี --base"); };
  const sess = async (k: string, tenant = tA, locale = "th") => {
    const token = `t15bqc${randomBytes(24).toString("base64url")}`;
    await q(`INSERT INTO "Session" (id, "userId", "tokenHash", "userAgent", "idleExpiresAt", "expiresAt") VALUES ($1, $2, $3, 't15bqc', now() + interval '2 hours', now() + interval '2 hours')`, [rid("se"), USR[k], createHash("sha256").update(token).digest("hex")]);
    return `shark_session=${token}; shark_tenant=${tenant}; LOCALE=${locale}`;
  };
  let ipN = 0;
  const ip = () => { ipN++; return `100.88.${(ipN >> 8) & 255}.${ipN & 255}`; };
  const get = async (path: string, cookie: string) => { const r = await fetch(`${BASE}${path}`, { headers: { cookie, "x-real-ip": ip() }, redirect: "manual" }); return { s: r.status, b: await r.text(), h: r.headers }; };
  const page = (unit: string, rest: string) => `/app/u/${USLUG[unit]}/trips/departures${rest}`;
  const nf = (r: { s: number; b: string }, testid: string) => (r.s === 404 || r.s === 307 || /NEXT_HTTP_ERROR_FALLBACK;404|name="next-error" content="not-found"/.test(r.b)) && !r.b.includes(`data-testid="${testid}"`);
  const browser = async () => (BR ??= await ((await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string)) as { default: { launch(o: object): Promise<unknown> } }).default.launch({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--user-data-dir=/tmp/chr-t15b-qcb-${process.pid}`] }));
  const tid = (k: string) => `[data-testid="${k}"]`;
  const open = async (k: string | null, path: string, width = 1440, locale = "th") => {
    const b = await browser(); const c = await b.createBrowserContext(); const p = await c.newPage();
    await p.setViewport({ width, height: width < 500 ? 844 : 1000, deviceScaleFactor: 1, isMobile: width < 500, hasTouch: width < 500 });
    await p.setExtraHTTPHeaders({ "x-real-ip": ip() });
    if (k) { const ck = (await sess(k, UT[uA] === tA && k === "own2" ? tB : tA, locale)).split("; ").map((kv: string) => { const [name, ...v] = kv.split("="); return { name, value: v.join("="), domain: "127.0.0.1", path: "/" }; }); await p.setCookie(...ck); }
    else await p.setCookie({ name: "LOCALE", value: locale, domain: "127.0.0.1", path: "/" });
    await p.goto(`${BASE}${path}`, { waitUntil: "networkidle2", timeout: 120_000 });
    return { p, c, close: () => c.close() };
  };
  const waitFor = async (p: Any, sel: string, ms = 60_000) => { await p.waitForSelector(sel, { timeout: ms }); };
  const attr = (p: Any, sel: string, a: string) => p.evaluate((s: string, x: string) => document.querySelector(s)?.getAttribute(x) ?? null, sel, a);
  const click = async (p: Any, sel: string) => {
    try { await waitFor(p, sel, 30_000); } catch (e) { const txt = await p.evaluate(() => document.body.innerText.replace(/\s+/g, " ").slice(0, 400)).catch(() => ""); throw new AssertFail(`ไม่พบ ${sel} · หน้า: ${txt}`); }
    await p.$eval(sel, (e: Element) => e.scrollIntoView({ block: "center" }));
    await p.click(sel);
  };
  const waitAttr = async (p: Any, sel: string, a: string, want: (v: string | null) => boolean, ms = 60_000) => { const t0 = Date.now(); let v: string | null = null; while (Date.now() - t0 < ms) { v = await attr(p, sel, a); if (want(v)) return v; await sleep(250); } throw new AssertFail(`รอ ${sel}[${a}] ได้ ${v}`); };
  const lintPage = async (p: Any) => p.evaluate(() => {
    const over = [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > window.innerWidth + 1 && getComputedStyle(e).position !== "fixed"; }).slice(0, 5).map((e) => `${e.tagName}.${String((e as HTMLElement).className).slice(0, 40)}`);
    const raw = (document.body.innerText.match(/\b(ops|close|closed|crew|manifest|departures)\.[a-z][A-Za-z]+(\.[A-Za-z]+)*/g) ?? []).slice(0, 5);
    return { over, raw };
  });
  const bk = async (id: string) => (await q<Rec>(`SELECT status, "checkedInPax", "accountingState" FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};

  await st("B-1", "หน้า /close · /ops · /departures · /manifest: เจ้าของเห็นครบ (ปุ่มส่งให้ไกด์ · ปิดทริป · การ์ดรอปิด) · ดูอย่างเดียว (ไม่มี trips.trip.close) ⇒ data-readonly + ไม่มีปุ่มยืนยัน · ไม่มี trips.ops.share ⇒ ไม่มีปุ่มส่ง · รอบของหน่วยอื่น/ร้านอื่น ⇒ ไม่พบ", async () => {
    skipNoBase();
    const co = await sess("own"), cr = await sess("ro"), cv = await sess("vw");
    const c1 = await get(page(uA, `/${D1.id}/close`), co);
    ok(c1.s === 200 && /data-testid="trips-close"/.test(c1.b) && /data-plan-hash="[0-9a-f]{64}"/.test(c1.b) && /trips-close-submit/.test(c1.b), `close เจ้าของ ${c1.s}`);
    const c2 = await get(page(uA, `/${D1.id}/close`), cr);
    ok(c2.s === 200 && /data-readonly="true"/.test(c2.b) && /trips-close-readonly/.test(c2.b) && !/trips-close-submit/.test(c2.b) && !/data-plan-hash/.test(c2.b), "ดูอย่างเดียว");
    ok(nf(await get(page(uA, `/${DZ.id}/close`), co), "trips-close") && nf(await get(page(uA, `/${DB.id}/close`), co), "trips-close") && nf(await get(page(uA, `/${D1.id}/ops`), await sess("own2", tB)), "trips-ops"), "ข้ามหน่วย/ร้าน");
    const o1 = await get(page(uA, `/${D3.id}/ops`), co); ok(o1.s === 200 && /data-testid="trips-ops"/.test(o1.b) && /data-actor="staff"/.test(o1.b), "ops");
    const dp = await get(page(uA, ""), co); ok(/data-testid="trips-close-waiting"/.test(dp.b) && new RegExp(`data-reason="partial" data-departure="${D1.id}"`).test(dp.b), "การ์ดรอปิด");
    const mf = await get(page(uA, `/${D3.id}/manifest`), co); ok(/data-testid="trips-mf-send"/.test(mf.b) && /data-testid="trips-mf-close"/.test(mf.b), "ปุ่มในใบรายชื่อ");
    const mv = await get(page(uA, `/${D3.id}/manifest`), cv); ok(mv.s === 200 && !/data-testid="trips-mf-send"/.test(mv.b) && !/data-testid="trips-mf-close"/.test(mv.b), "ไม่มีสิทธิ์ ⇒ ไม่มีปุ่ม");
  });

  // server action ids จาก manifest ของ build
  const actionIds = (): Record<string, string> => {
    const f = join(ROOT, ".next/server/server-reference-manifest.json"); if (!existsSync(f)) return {};
    const m = R(R(JSON.parse(readFileSync(f, "utf8"))).node); const out: Record<string, string> = {};
    for (const [id, v] of Object.entries(m)) { const e = R(v); if (/trips\/(close|ops)-actions\.ts$/.test(String(e.filename ?? ""))) out[String(e.exportedName)] = id; }
    return out;
  };
  const callAction = async (name: string, cookie: string, args: unknown[], path: string) => {
    const id = actionIds()[name]; if (!id) throw new AssertFail(`ไม่พบ action ${name} ใน manifest`);
    const r = await fetch(`${BASE}${path}`, { method: "POST", headers: { origin: BASE, "next-action": id, "content-type": "text/plain;charset=UTF-8", accept: "text/x-component", cookie, "x-real-ip": ip() }, body: JSON.stringify(args) });
    return { s: r.status, b: await r.text() };
  };
  await st("B-2", "ยิง server action ตรง: ไม่มี trips.trip.close ⇒ closeTripAction FORBIDDEN · ไม่มี trips.booking.fix ⇒ confirmNoShowFixAction FORBIDDEN · ไม่มี trips.ops.share ⇒ issueCrewLinkAction FORBIDDEN · ไม่มี trips.ops.checkin ⇒ submitOpsCheckinsAction FORBIDDEN · ร้านอื่นใช้ slug ร้านนี้ไม่ได้ · ฐานไม่เปลี่ยน", async () => {
    skipNoBase();
    const cr = await sess("ro"), cv = await sess("vw"), c2 = await sess("own2", tB);
    const before = (await q<Rec>(`SELECT count(*)::int AS n FROM "TripDepartureClose" WHERE "tenantId" = $1`, [tA]))[0]?.n;
    const hash = String(R(R(R(await S("loadCloseScreenVM")(ctx("own"), { unitId: uA, departureId: D1.id })).vm).preview).planHash);
    const forb = (r: { s: number; b: string }) => /"code":"FORBIDDEN"/.test(r.b);
    const pos = await callAction("previewCloseAction", await sess("own"), [USLUG[uA], { departureId: D1.id }], page(uA, `/${D1.id}/close`));
    ok(/"planHash":"[0-9a-f]{64}"/.test(pos.b), `ตัวควบคุม: เจ้าของเรียกได้ ${pos.s} ${pos.b.slice(0, 120)}`);
    const cp = page(uA, `/${D1.id}/close`), op = page(uA, `/${D3.id}/ops`), mp = page(uA, `/${D3.id}/manifest`);
    ok(forb(await callAction("closeTripAction", cr, [USLUG[uA], { departureId: D1.id, planHash: hash, idempotencyKey: `qcclose${hex(6)}`, confirmNoShow: true }], cp)), "close ไม่มีสิทธิ์");
    ok(forb(await callAction("confirmNoShowFixAction", cr, [USLUG[uA], { bookingId: b3, idempotencyKey: `qcfix${hex(6)}` }], cp)), "fix ไม่มีสิทธิ์");
    ok(forb(await callAction("issueCrewLinkAction", cr, [USLUG[uA], { departureId: D3.id }], mp)), "share ไม่มีสิทธิ์");
    ok(forb(await callAction("submitOpsCheckinsAction", cv, [USLUG[uA], { departureId: D3.id, events: [{ eventKey: `qc:${hex(8)}`, bookingId: b5, paxCount: 1, deviceId: "qc", epoch: 0 }] }], op)), "checkin ไม่มีสิทธิ์");
    const x = await callAction("closeTripAction", c2, [USLUG[uA], { departureId: D1.id, planHash: hash, idempotencyKey: `qcclose${hex(6)}`, confirmNoShow: true }], cp);
    ok(!/"ok":true/.test(x.b), `ร้านอื่น ${x.s}`);
    eq((await q<Rec>(`SELECT count(*)::int AS n FROM "TripDepartureClose" WHERE "tenantId" = $1`, [tA]))[0]?.n, before, "ไม่มีแถวปิด");
    eq([(await bk(b5)).checkedInPax, (await q<Rec>(`SELECT count(*)::int AS n FROM "TripCrewLink" WHERE "tenantId" = $1`, [tA]))[0]?.n], [0, 1], "ไม่มีเช็กอิน/ลิงก์ใหม่");
  });

  let crewUrl = "";
  await st("B-3", "ใบรายชื่อ → ส่งให้ไกด์: สร้างลิงก์ (ลิงก์มี # · origin ของหน้า · QR) · รายการลิงก์ + ชื่อผู้ออก · เพิกถอนผ่านกล่องยืนยัน ⇒ แถว revoked", async () => {
    skipNoBase();
    const { p, close } = await open("own", page(uA, `/${D3.id}/manifest`), 1440);
    try {
      await click(p, tid("trips-mf-send")); await waitFor(p, tid("trips-crew-dialog"));
      await waitFor(p, `${tid("trips-crew-link-row")}`);
      await click(p, tid("trips-crew-create")); await waitFor(p, tid("trips-crew-url"));
      crewUrl = String(await p.$eval(tid("trips-crew-url"), (e: Element) => e.textContent));
      ok(crewUrl.startsWith(`${BASE}/crew/${SLUGS[tA]}#k=`) && (await p.$(tid("trips-crew-qr"))), `url ${crewUrl.slice(0, 60)}`);
      await p.waitForFunction((s: string) => document.querySelectorAll(s).length >= 2, { timeout: 30_000 }, tid("trips-crew-link-row"));
      ok(/นิดา own/.test(await p.$eval(tid("trips-crew-links"), (e: Element) => e.textContent)), "ชื่อผู้ออก");
      // เพิกถอนแถวเก่า (ที่ออกใน V-3)
      const rows = await p.$$(tid("trips-crew-revoke")); ok(rows.length >= 2, "ปุ่มเพิกถอน");
      await rows[rows.length - 1].click(); await click(p, tid("trips-crew-revoke-confirm"));
      await p.waitForFunction((s: string) => document.querySelectorAll(s).length >= 1, { timeout: 30_000 }, `${tid("trips-crew-link-row")}[data-state="revoked"]`);
      eq((await q<Rec>(`SELECT count(*)::int AS n FROM "TripCrewLink" WHERE "tenantId" = $1 AND "revokedAt" IS NOT NULL`, [tA]))[0]?.n, 1, "เพิกถอน 1");
    } finally { await close(); }
  });

  await st("B-4", "หน้าลิงก์ไกด์ (390 · ไม่มีบัญชี): แลก # เป็นคุกกี้แล้วลบ # ออกจากแถบที่อยู่ · หัว no-store/noindex/no-referrer · รายชื่อไม่มีเบอร์/ยอดเงิน · แตะชื่อ → เช็กอิน 4 คน ⇒ ฐาน checkedInPax 4 · ไม่มีปุ่มยกเลิกเช็กอิน (มี 'แจ้งร้าน')", async () => {
    skipNoBase(); ok(crewUrl, "ไม่มีลิงก์จาก B-3");
    const { p, close } = await open(null, crewUrl.slice(BASE.length), 390);
    const apiHeaders: Record<string, string>[] = [];
    p.on("response", (r: Any) => { if (/\/crew\/[^/]+\/api/.test(r.url())) apiHeaders.push(r.headers()); });
    try {
      await waitFor(p, tid("trips-ops-count"));
      const href = await p.evaluate(() => location.href); ok(!href.includes("#") && !href.includes("k=") && /\?c=[0-9a-f]{12}$/.test(href), `url ${href}`);
      const html = await p.content();
      ok(/name="robots" content="noindex/.test(html) && /name="referrer" content="no-referrer"/.test(html), "meta");
      ok(!/฿|0640\d{6}|Sarah Lee|สมชาย ใจดี/.test(await p.evaluate(() => document.body.innerText)), "ข้อมูลเกินที่อนุญาต");
      await click(p, tid("trips-ops-list-open")); await waitFor(p, `${tid("trips-ops-row")}`);
      ok(/สมชาย ใ\./.test(await p.evaluate(() => document.body.innerText)), "ชื่อย่อ");
      const code5 = String((await q<Rec>(`SELECT code FROM "TripBooking" WHERE id = $1`, [b5]))[0]?.code);
      await click(p, `${tid("trips-ops-row")}[data-booking="${code5}"] ${tid("trips-ops-checkin")}`);
      await waitFor(p, tid("trips-ops-booking")); await click(p, tid("trips-ops-confirm"));
      await waitAttr(p, tid("trips-ops-toast"), "data-kind", (v) => v === "applied");
      eq((await bk(b5)).checkedInPax, 4, "ฐาน");
      await click(p, `${tid("trips-ops-row")}[data-booking="${code5}"] ${tid("trips-ops-checkin")}`);
      await waitFor(p, tid("trips-ops-ask-shop")); ok(!(await p.$(tid("trips-ops-undo"))), "ลิงก์มีปุ่มยกเลิก");
      // Referrer-Policy ของคำตอบถูก proxy ทับเป็น strict-origin-when-cross-origin (ไม่แตะ proxy) — หน้าใช้ meta no-referrer (ตรวจข้างบน) · โทเค็นอยู่ใน # ไม่ถูกส่งใน Referer อยู่แล้ว
      const h = apiHeaders.find((x) => x["cache-control"]); ok(h && /no-store/.test(h["cache-control"] ?? "") && /noindex/.test(h["x-robots-tag"] ?? ""), `หัว api ${fmt(h)}`);
      const l = await lintPage(p); eq([l.over, l.raw], [[], []], "ล้น/คีย์ดิบ");
    } finally { await close(); }
  });

  await st("B-5", "ออฟไลน์จริง (ลิงก์ไกด์ · 390): ปิดเครือข่ายในเบราว์เซอร์ → แตะเช็กอิน ⇒ 'บันทึกในเครื่องแล้ว' + แถบไม่มีสัญญาณ รอส่ง 1 + ฐานยังไม่เปลี่ยน → เปิดเครือข่าย ⇒ ส่งเอง · ฐาน checkedInPax 3 · คิวว่าง", async () => {
    skipNoBase(); ok(crewUrl, "ไม่มีลิงก์");
    const { p, close } = await open(null, crewUrl.slice(BASE.length), 390);
    try {
      await waitFor(p, tid("trips-ops-count"));
      await click(p, tid("trips-ops-list-open")); await waitFor(p, tid("trips-ops-row"));
      await p.setOfflineMode(true); await p.evaluate(() => window.dispatchEvent(new Event("offline")));
      const code6 = String((await q<Rec>(`SELECT code FROM "TripBooking" WHERE id = $1`, [b6]))[0]?.code);
      await click(p, `${tid("trips-ops-row")}[data-booking="${code6}"] ${tid("trips-ops-checkin")}`);
      await waitFor(p, tid("trips-ops-booking")); await click(p, tid("trips-ops-confirm"));
      await waitAttr(p, tid("trips-ops-toast"), "data-kind", (v) => v === "queued");
      eq([await attr(p, tid("trips-ops-net"), "data-state"), await attr(p, tid("trips-ops-net"), "data-queued")], ["offline", "1"], "แถบ");
      ok(await p.$(`${tid("trips-ops-row")}[data-booking="${code6}"] ${tid("trips-ops-tag-queued")}`), "ป้ายรอส่ง");
      eq((await bk(b6)).checkedInPax, 0, "ฐานยังไม่เปลี่ยน");
      await p.setOfflineMode(false); await p.evaluate(() => window.dispatchEvent(new Event("online")));
      await waitAttr(p, tid("trips-ops-net"), "data-queued", (v) => v === "0");
      eq([(await bk(b6)).checkedInPax, await attr(p, tid("trips-ops-net"), "data-state")], [3, "online"], "ส่งแล้ว");
    } finally { await close(); }
  });

  await st("B-6", "ลิงก์: ผิดรอบ (การจองของรอบอื่น ⇒ REJECTED NOT_THIS_TRIP) · ร้านอื่นใช้โทเค็นนี้ ⇒ 401 INVALID · เพิกถอน ⇒ หน้า REVOKED + 410 + ลบคุกกี้ · หมดอายุ ⇒ หน้า EXPIRED · จำกัดอัตรา ⇒ 429", async () => {
    skipNoBase(); ok(crewUrl, "ไม่มีลิงก์");
    const token = crewUrl.split("#k=")[1] as string;
    const api = async (shop: string, body: Rec, cookie = "", sel = "", ipv = ip()) => { const r = await fetch(`${BASE}/crew/${shop}/api${sel ? `?c=${sel}` : ""}`, { method: "POST", headers: { "content-type": "application/json", cookie, "x-real-ip": ipv }, body: JSON.stringify(body) }); return { s: r.status, j: R(await r.json().catch(() => ({}))), setCookie: r.headers.get("set-cookie") ?? "" }; };
    const red = await api(SLUGS[tA] as string, { op: "redeem", token }); ok(red.s === 200 && red.j.ok === true, fmt(red));
    const ck = red.setCookie.split(";")[0] as string; const sel = String(red.j.sel);
    ok(/Path=\/crew\//.test(red.setCookie) && /HttpOnly/i.test(red.setCookie) && /Secure/i.test(red.setCookie), `คุกกี้ ${red.setCookie.slice(0, 120)}`);
    const wr = await api(SLUGS[tA] as string, { op: "checkin", events: [{ eventKey: `qc:${hex(8)}`, bookingId: b1, paxCount: 1, deviceId: "qcdev", epoch: 0 }] }, ck, sel);
    eq([wr.s, A(wr.j.results)[0]?.result, A(wr.j.results)[0]?.reason], [200, "REJECTED", "NOT_THIS_TRIP"], "ผิดรอบ");
    const other = await api(SLUGS[tB] as string, { op: "redeem", token }); eq([other.s, other.j.reason], [401, "INVALID"], "ร้านอื่น");
    const linkId = String((await q<Rec>(`SELECT id FROM "TripCrewLink" WHERE "tenantId" = $1 AND "revokedAt" IS NULL ORDER BY "createdAt" DESC LIMIT 1`, [tA]))[0]?.id);
    const exp = await (async () => { const r = R(await T("issueCrewLink")(staffCtx("own", uA, new Date()), { departureId: D3.id, role: "GUIDE" })); return String(R(r.value).url); })();
    // เพิกถอน
    ok(R(await T("revokeCrewLink")(staffCtx("own", uA, new Date()), { crewLinkId: linkId })).ok === true, "revoke");
    const gone = await api(SLUGS[tA] as string, { op: "roster" }, ck, sel); eq([gone.s, gone.j.reason], [410, "REVOKED"], "410");
    ok(/Expires=Thu, 01 Jan 1970/i.test(gone.setCookie), `ลบคุกกี้ ${gone.setCookie.slice(0, 80)}`);
    { const { p, close } = await open(null, crewUrl.slice(BASE.length), 390); try { await waitFor(p, tid("trips-ops-denied")); eq(await attr(p, tid("trips-ops-denied"), "data-code"), "REVOKED", "หน้า"); } finally { await close(); } }
    // หมดอายุ
    await q(`UPDATE "TripCrewLink" SET "expiresAt" = now() - interval '1 minute' WHERE "tenantId" = $1 AND "revokedAt" IS NULL`, [tA]);
    { const { p, close } = await open(null, exp, 390); try { await waitFor(p, tid("trips-ops-denied")); eq(await attr(p, tid("trips-ops-denied"), "data-code"), "EXPIRED", "หน้าหมดอายุ"); } finally { await close(); } }
    // จำกัดอัตรา (เครื่องเดียว)
    const one = ip(); let s429 = 0;
    for (let i = 0; i < 70 && !s429; i++) { const r = await api(SLUGS[tA] as string, { op: "redeem", token: "x".repeat(43) }, "", "", one); if (r.s === 429) s429 = i + 1; }
    ok(s429 > 0 && s429 <= 100, `429 ที่ครั้ง ${s429}`);
  });

  await st("B-7", "หน้าเช็กอินพนักงาน (390): แตะชื่อ → เช็กอิน ⇒ ฐาน · แตะอีกครั้ง (ครบ) ⇒ ยกเลิกเช็กอิน (ออนไลน์) ⇒ ฐานลด + epoch+1 · ผู้ไม่มี trips.ops.checkin ⇒ ปุ่มเช็กอินกดไม่ได้", async () => {
    skipNoBase();
    const code7 = String((await q<Rec>(`SELECT code FROM "TripBooking" WHERE id = $1`, [b7]))[0]?.code);
    { const { p, close } = await open("own", page(uA, `/${D3.id}/ops`), 390);
      try {
        await click(p, tid("trips-ops-list-open"));
        await click(p, `${tid("trips-ops-row")}[data-booking="${code7}"] ${tid("trips-ops-checkin")}`);
        await click(p, tid("trips-ops-confirm")); await waitAttr(p, tid("trips-ops-toast"), "data-kind", (v) => v === "applied");
        eq((await bk(b7)).checkedInPax, 1, "เช็กอิน");
        await click(p, `${tid("trips-ops-row")}[data-booking="${code7}"] ${tid("trips-ops-checkin")}`);
        await click(p, tid("trips-ops-undo")); await waitAttr(p, tid("trips-ops-toast"), "data-kind", (v) => v === "undone");
        const r = (await q<Rec>(`SELECT "checkedInPax", "checkinEpoch" FROM "TripBooking" WHERE id = $1`, [b7]))[0]; eq([r?.checkedInPax, r?.checkinEpoch], [0, 1], "ยกเลิก");
        const l = await lintPage(p); eq([l.over, l.raw], [[], []], "ล้น/คีย์ดิบ");
      } finally { await close(); } }
    { const { p, close } = await open("vw", page(uA, `/${D3.id}/ops`), 390);
      try { await click(p, tid("trips-ops-list-open")); await waitFor(p, tid("trips-ops-checkin")); ok(await p.$eval(`${tid("trips-ops-row")}[data-booking="${code7}"] ${tid("trips-ops-checkin")}`, (e: Element) => (e as HTMLButtonElement).disabled), "ปุ่มกดได้"); } finally { await close(); } }
  });

  await st("B-8", "ปิดทริปบนหน้าจอ (1440): ดูตัวอย่าง → ข้อมูลเปลี่ยน (รับเงิน Jonas) → ยืนยัน ⇒ PLAN_CHANGED ไม่มีแถวปิด → ดูตัวอย่างใหม่ → ติ๊ก 'ไม่มา' → ยืนยัน ⇒ หน้าหลังปิด · ฐาน: Sarah/Jonas TRAVELLED · วิทยา NO_SHOW · ปุ่มยืนยันกดไม่ได้จนติ๊ก", async () => {
    skipNoBase();
    const { p, close } = await open("own", page(uA, `/${D1.id}/close`), 1440);
    try {
      await waitFor(p, tid("trips-close-submit"));
      ok(await p.$eval(tid("trips-close-submit"), (e: Element) => (e as HTMLButtonElement).disabled), "ยังไม่ติ๊กแต่กดได้");
      await pay(b2, 100_000, new Date());
      await click(p, `${tid("trips-close-confirm-noshow")} input`); await click(p, tid("trips-close-submit"));
      await waitAttr(p, tid("trips-close-error"), "data-code", (v) => v === "PLAN_CHANGED");
      eq((await q<Rec>(`SELECT count(*)::int AS n FROM "TripDepartureClose" WHERE "departureId" = $1`, [D1.id]))[0]?.n, 0, "ไม่มีแถวปิด");
      const h0 = await attr(p, tid("trips-close"), "data-plan-hash");
      await click(p, tid("trips-close-refresh")); await waitAttr(p, tid("trips-close"), "data-plan-hash", (v) => !!v && v !== h0);
      const box = await attr(p, tid("trips-close-confirm-noshow"), "data-checked"); if (box !== "true") await click(p, `${tid("trips-close-confirm-noshow")} input`);
      await click(p, tid("trips-close-submit"));
      await waitFor(p, tid("trips-closed"), 90_000);
      eq([(await bk(b1)).status, (await bk(b2)).status, (await bk(b3)).status], ["TRAVELLED", "TRAVELLED", "NO_SHOW"], "สถานะ");
      ok(await p.$(tid("trips-closed-noshow")) && await p.$(tid("trips-closed-due")) && await p.$(tid("trips-closed-badge")), "หลังปิด");
      const l = await lintPage(p); eq([l.over, l.raw], [[], []], "ล้น/คีย์ดิบ");
    } finally { await close(); }
  });

  await st("B-9", "หลังปิด: ไกด์ส่งเช็กอินช้า (LATE_AFTER_CLOSE) ⇒ การ์ดเช็กอินมาช้า (บนสุด) + การ์ดรอปิด 'ปิดแล้ว · มีเรื่องต้องดู' · แก้ไม่มา → กล่องยืนยัน → วิทยา TRAVELLED · ผู้ไม่มี trips.booking.fix ไม่เห็นปุ่มแก้", async () => {
    skipNoBase();
    const iss = R(await T("issueCrewLink")(staffCtx("own", uA, new Date()), { departureId: D1.id, role: "GUIDE" })); ok(iss.ok === true, fmt(iss));
    const CREW = (await import("@/lib/platform/trips-crew")) as unknown as Rec;
    const PUB = (await import("@/lib/platform/trips-public")) as unknown as Rec;
    const ck = String((PUB.bookClientKey as AnyFn)("100.99.1.1"));
    const rd = R(await (CREW.redeemCrewLink as AnyFn)({ shop: SLUGS[tA], token: R(iss.value).token, clientKey: ck })); ok(rd.ok === true, fmt(rd));
    const lr = R(await (CREW.submitCrewCheckins as AnyFn)({ shop: SLUGS[tA], session: R(rd.cookie).value, clientKey: ck, events: [{ eventKey: `qc:${hex(8)}`, bookingId: b3, paxCount: 1, deviceId: "qcdev", epoch: 0, deviceAt: new Date(D1.startsAt.getTime() + 5 * MIN).toISOString() }] }));
    eq(A(lr.results)[0]?.result, "LATE_AFTER_CLOSE", "late");
    const dp = await get(page(uA, ""), await sess("own")); ok(/data-testid="trips-close-attention"/.test(dp.b) && /trips-close-late-checkin/.test(dp.b), "การ์ดรอปิด");
    const cr = await get(page(uA, `/${D1.id}/close`), await sess("ro")); ok(/trips-closed-late-checkin/.test(cr.b) && !/data-testid="trips-closed-fix"/.test(cr.b), "ไม่มีสิทธิ์แก้");
    const { p, close } = await open("own", page(uA, `/${D1.id}/close`), 390);
    try {
      await waitFor(p, tid("trips-closed-late-checkin"));
      await click(p, `${tid("trips-closed-late-checkin")} ${tid("trips-closed-fix")}`); await click(p, tid("trips-closed-fix-confirm"));
      for (let i = 0; i < 60 && (await bk(b3)).status !== "TRAVELLED"; i++) await sleep(500);
      eq((await bk(b3)).status, "TRAVELLED", "แก้ไม่มา");
      await p.waitForFunction((s: string) => !document.querySelector(s), { timeout: 30_000 }, tid("trips-closed-fix-dialog"));
      const l = await lintPage(p); eq([l.over, l.raw], [[], []], "ล้น/คีย์ดิบ 390");
    } finally { await close(); }
  });

  await st("B-10", "ไม่มีคีย์ดิบ/ไม่ล้น ทั้ง 390 และ 1440 · ไทย/อังกฤษ: /departures (การ์ดรอปิด) · /close D2 (ตัวเลือก 'ทุกคนเดินทาง') · /ops D3 · /manifest D3 + กล่องส่ง", async () => {
    skipNoBase();
    const bad: string[] = [];
    for (const loc of ["th", "en"]) for (const w of [390, 1440]) for (const [path, sel] of [[page(uA, ""), "trips-close-waiting"], [page(uA, `/${D2.id}/close`), "trips-close-all-travelled"], [page(uA, `/${D3.id}/ops`), "trips-ops-count"], [page(uA, `/${D3.id}/manifest`), "trips-mf-send"]] as const) {
      const { p, close } = await open("own", path, w, loc);
      try {
        await waitFor(p, tid(sel));
        if (sel === "trips-mf-send") { await click(p, tid(sel)); await waitFor(p, tid("trips-crew-dialog")); await sleep(500); }
        const l = await lintPage(p); if (l.over.length || l.raw.length) bad.push(`${loc}/${w}${path}: ${fmt(l)}`);
        if (loc === "en") {
          const root = sel === "trips-mf-send" ? "trips-crew-dialog" : sel === "trips-close-all-travelled" ? "trips-close" : sel === "trips-ops-count" ? "trips-ops" : sel;
          const txt: string = await p.evaluate((s: string) => (document.querySelector(s) as HTMLElement | null)?.innerText ?? "", tid(root));
          const th = (txt.match(/[ก-๙][ก-๙ .]{3,}/g) ?? []).filter((x) => !/เกาะราชา|ร่วมกลุ่ม|ทดสอบ|ภัทรา|วิทยา|สมชาย|นิดา|ผู้จอง|อันดามัน|หน่วย|ทัวร์ภูเก็ต/.test(x));
          if (!txt) bad.push(`${loc}/${w}${path}: ไม่มีราก ${root}`);
          if (th.length) bad.push(`${loc}/${w}${path}: ไทยในจออังกฤษ ${fmt(th.slice(0, 4))}`);
        }
      } finally { await close(); }
    }
    eq(bad, [], "หน้า");
  });

  // ═══ R7: มติผู้คุม รอบ 7 (รอบแก้เดียว) ═══
  console.log("\n── R7: มติผู้คุม รอบ 7 ──");
  const CREW = (await import("@/lib/platform/trips-crew")) as unknown as Rec;
  const PREFIX = String(CREW.CREW_COOKIE_PREFIX);
  const SHOP_A = SLUGS[tA] as string;
  const codeOf = async (id: string) => String((await q<Rec>(`SELECT code FROM "TripBooking" WHERE id = $1`, [id]))[0]?.code);
  // ลิงก์คนขับ: บริการยังออกไม่ได้ (รอบ c) ⇒ ฟิกซ์เจอร์ SQL ที่ประกาศ: ออกลิงก์ไกด์แล้วเปลี่ยน role เป็น DRIVER
  const issue = async (d: Dep, role = "GUIDE") => {
    const r = R(await T("issueCrewLink")(staffCtx("own", d.unit, new Date()), { departureId: d.id, role: "GUIDE" })); ok(r.ok === true, `issue ${fmt(r)}`);
    const token = String(R(r.value).token);
    if (role === "DRIVER") await q(`UPDATE "TripCrewLink" SET role = 'DRIVER' WHERE "tokenHash" = $1`, [createHash("sha256").update(token).digest("hex")]);
    return { url: String(R(r.value).url), token };
  };
  const crewApi = async (body: Rec, o: { cookie?: string; sel?: string; origin?: string; shop?: string } = {}) => {
    const r = await fetch(`${BASE}/crew/${o.shop ?? SHOP_A}/api${o.sel ? `?c=${o.sel}` : ""}`, { method: "POST", headers: { "content-type": "application/json", "x-real-ip": ip(), ...(o.cookie ? { cookie: o.cookie } : {}), ...(o.origin ? { origin: o.origin } : {}) }, body: JSON.stringify(body) });
    return { s: r.status, j: R(await r.json().catch(() => ({}))), setCookie: r.headers.get("set-cookie") ?? "" };
  };
  /** หน้าแบบตั้งค่าก่อนเปิด (ดักคำขอ/คุกกี้) */
  const openPrep = async (path: string, width: number, prep?: (p: Any) => Promise<void>, locale = "th") => {
    const b = await browser(); const c = await b.createBrowserContext(); const p = await c.newPage();
    await p.setViewport({ width, height: width < 500 ? 844 : 1000, deviceScaleFactor: 1, isMobile: width < 500, hasTouch: width < 500 });
    await p.setExtraHTTPHeaders({ "x-real-ip": ip() });
    await p.setCookie({ name: "LOCALE", value: locale, domain: "127.0.0.1", path: "/" });
    if (prep) await prep(p);
    await p.goto(`${BASE}${path}`, { waitUntil: "networkidle2", timeout: 120_000 });
    return { p, c, close: () => c.close() };
  };
  const idbState = async (p: Any): Promise<{ name: string; queue: number; roster: number }[]> => p.evaluate(`(async () => { const out = []; for (const d of await indexedDB.databases()) { if (!d.name || !d.name.startsWith("shark-trips-ops:")) continue; const db = await new Promise((ok, bad) => { const r = indexedDB.open(d.name); r.onsuccess = () => ok(r.result); r.onerror = () => bad(r.error); }); const cnt = (s) => db.objectStoreNames.contains(s) ? new Promise((ok) => { const r = db.transaction(s).objectStore(s).count(); r.onsuccess = () => ok(r.result); r.onerror = () => ok(-1); }) : Promise.resolve(-1); out.push({ name: d.name, queue: await cnt("queue"), roster: await cnt("roster") }); db.close(); } return out; })()`);
  const queueOffline = async (p: Any, bookingId: string) => {
    await waitFor(p, tid("trips-ops-count")); await click(p, tid("trips-ops-list-open")); await waitFor(p, tid("trips-ops-row"));
    await p.setOfflineMode(true); await p.evaluate(() => window.dispatchEvent(new Event("offline")));
    await click(p, `${tid("trips-ops-row")}[data-booking="${await codeOf(bookingId)}"] ${tid("trips-ops-checkin")}`);
    await waitFor(p, tid("trips-ops-booking")); await click(p, tid("trips-ops-confirm"));
    await waitAttr(p, tid("trips-ops-toast"), "data-kind", (v) => v === "queued");
  };
  /** ออกจากหน้าเดิมขณะออฟไลน์ (หน้าเดิมจะไม่ส่งคิวเองตอนกลับมาออนไลน์) แล้วเปิดที่อยู่เดิมใหม่แบบออนไลน์ */
  const reloadOnline = async (p: Any) => { const u = String(p.url()); await p.goto("about:blank"); await p.setOfflineMode(false); await p.goto(u, { waitUntil: "networkidle2", timeout: 120_000 }); };
  const moneyKey = /(noShowPassThroughSatang|earnedSatang)\\?"\s*:\s*\d/;

  await st("R7-1", "มติ 1 (MAJOR · MJ-1): ผู้มี trips.trip.close แต่ไม่มี trips.booking.view — ฟิกซ์เจอร์มีค่าคอมฯ เอเจนซี่ (NETTED 70,000) + เก็บแทนของคนไม่มาจริง ⇒ VM · ผล previewCloseAction · HTML/RSC ของหน้า ไม่มี noShowPassThroughSatang/earnedSatang (null) · openDue=false · paidAt=null · ตัวควบคุมบวก: เจ้าของเห็นตัวเลข", async () => {
    const own = R(await S("loadCloseScreenVM")(ctx("own"), { unitId: uA, departureId: DM.id })); ok(own.ok === true, fmt(own));
    const opv = R(R(own.vm).preview); const ob = new Map(A(opv.bookings).map((b) => [b.bookingId, b]));
    const ptOwn = Number(ob.get(m2)?.noShowPassThroughSatang), commOwn = A(ob.get(m1)?.commissions).find((c) => c.status === "EARN");
    ok(ptOwn > 0 && commOwn && Number(commOwn.earnedSatang) === 70_000, `ตัวควบคุมบวก (ฟิกซ์เจอร์ต้องมีเงิน): pt ${ptOwn} comm ${fmt(commOwn)}`);
    // บริการรับเงินของพนักงานไม่ใส่ receivedAt ⇒ ฟิกซ์เจอร์ SQL ที่ประกาศ: ใส่ receivedAt ให้แถวรับเงินของ m1 เพื่อให้ paidAt มีค่าจริง (ตัวควบคุมบวก)
    await q(`UPDATE "TripMoneyEvent" SET "receivedAt" = "createdAt" WHERE "bookingId" = ANY($1::text[]) AND kind = 'RECEIVED'`, [[m1, m2]]);
    const own2 = R(R(await S("loadCloseScreenVM")(ctx("own"), { unitId: uA, departureId: DM.id })).vm);
    ok(A(own2.bookings).some((b) => b.paidAt !== null), "ตัวควบคุม paidAt");
    const cl = R(await S("loadCloseScreenVM")(ctx("cl"), { unitId: uA, departureId: DM.id })); ok(cl.ok === true, fmt(cl));
    const vm = R(cl.vm), pv = R(vm.preview);
    eq([R(vm.caps).canClose, R(vm.caps).canViewMoney, typeof pv.planHash], [true, false, "string"], "สิทธิ์/ได้ตัวอย่าง");
    eq(A(pv.bookings).map((b) => b.noShowPassThroughSatang).filter((x) => x !== null), [], "noShowPassThroughSatang");
    eq(A(pv.bookings).flatMap((b) => A(b.commissions).map((c) => c.earnedSatang)).filter((x) => x !== null), [], "earnedSatang");
    ok(A(pv.bookings).flatMap((b) => A(b.commissions)).length >= 1, "แถวคอมฯ ยังอยู่ (สถานะ)");
    eq([A(vm.bookings).filter((b) => b.openDue !== false).length, A(vm.bookings).filter((b) => b.paidAt !== null).length], [0, 0], "openDue/paidAt");
    ok(!moneyKey.test(JSON.stringify(vm)), "VM มีตัวเลขเงิน");
    if (!BASE) return;
    const cp = page(uA, `/${DM.id}/close`);
    const aCl = await callAction("previewCloseAction", await sess("cl"), [USLUG[uA], { departureId: DM.id }], cp);
    const aOwn = await callAction("previewCloseAction", await sess("own"), [USLUG[uA], { departureId: DM.id }], cp);
    ok(/"planHash":"[0-9a-f]{64}"/.test(aCl.b) && !moneyKey.test(aCl.b) && !/"paidAt":\{/.test(aCl.b), `ผล action รั่ว ${aCl.s} ${(aCl.b.match(moneyKey) ?? [""])[0]}`);
    ok(moneyKey.test(aOwn.b) && /"earnedSatang":70000/.test(aOwn.b), "ตัวควบคุมบวก action เจ้าของ");
    const hCl = await get(cp, await sess("cl")), hOwn = await get(cp, await sess("own"));
    ok(hCl.s === 200 && /data-plan-hash="[0-9a-f]{64}"/.test(hCl.b) && !moneyKey.test(hCl.b) && !/trips-close-passthrough|trips-close-commission/.test(hCl.b), `HTML รั่ว ${(hCl.b.match(moneyKey) ?? [""])[0]}`);
    ok(moneyKey.test(hOwn.b) && /trips-close-passthrough/.test(hOwn.b) && /trips-close-commission/.test(hOwn.b), "ตัวควบคุมบวก HTML เจ้าของ");
    const rsc = async (k: string) => { const r = await fetch(`${BASE}${cp}`, { headers: { cookie: await sess(k), RSC: "1", "x-real-ip": ip() } }); return r.text(); };
    const rCl = await rsc("cl"), rOwn = await rsc("own");
    ok(rCl.length > 200 && !moneyKey.test(rCl), `RSC รั่ว ${(rCl.match(moneyKey) ?? [""])[0]}`);
    ok(moneyKey.test(rOwn), "ตัวควบคุมบวก RSC เจ้าของ");
  });

  // D4: รอบจบแล้ว ไม่มีสแกน 3 คน (R7-4 ติ๊ก → R7-3 ปิดแบบทุกคนเดินทาง)
  const D4 = await mkDep("A", roundMin(now0 - 12 * HOUR));
  const b8 = await book(D4, 3, 0, "กิตติ พานทอง");
  await st("R7-4", "มติ 4: ติ๊ก 'ยืนยันไม่มา' แล้วข้อมูลเปลี่ยน (รับเงิน) → ดูตัวอย่างใหม่ ⇒ planHash ใหม่ + ติ๊กถูกล้าง · ปุ่มยืนยันกดไม่ได้อีกจนติ๊กใหม่", async () => {
    skipNoBase();
    const { p, close } = await open("own", page(uA, `/${D4.id}/close`), 1440);
    try {
      await waitFor(p, tid("trips-close-confirm-noshow"));
      await click(p, `${tid("trips-close-confirm-noshow")} input`);
      await waitAttr(p, tid("trips-close-confirm-noshow"), "data-checked", (v) => v === "true");
      const h0 = await attr(p, tid("trips-close"), "data-plan-hash");
      await pay(b8, 100_000, new Date());
      await click(p, tid("trips-close-refresh")); await waitAttr(p, tid("trips-close"), "data-plan-hash", (v) => !!v && v !== h0);
      eq(await attr(p, tid("trips-close-confirm-noshow"), "data-checked"), "false", "ติ๊กถูกล้าง");
      ok(await p.$eval(tid("trips-close-submit"), (e: Element) => (e as HTMLButtonElement).disabled), "ปุ่มยืนยันกดได้ทั้งที่ยังไม่ติ๊กใหม่");
    } finally { await close(); }
  });

  await st("R7-3", "มติ 3 (MAJOR · MJ-3): ปิดแบบทุกคนเดินทาง (ไม่มีสแกน) ⇒ สรุปหลังปิดนับคนจากที่นั่ง = 3 (ตรงจอตัวอย่าง · ไม่ใช่ 0) basis SEATS · รอบที่มีสแกน (D1) ⇒ ตามสแกน basis SCAN · หน้า data-pax/data-basis", async () => {
    const pre = R(R(R(await S("loadCloseScreenVM")(ctx("own"), { unitId: uA, departureId: D4.id, allTravelled: true })).vm).preview);
    const pvPax = A(pre.bookings).filter((b) => b.outcome === "TRAVELLED").reduce((s2, b) => s2 + (pre.allTravelled ? Number(b.seats) : Number(b.checkedInPax)), 0);
    eq(pvPax, 3, "จอตัวอย่าง");
    const c = R(await T("closeTrip")(ctx("own"), { unitId: uA, departureId: D4.id, planHash: pre.planHash, idempotencyKey: `qcr73${hex(6)}`, allTravelled: true })); ok(c.ok === true, fmt(c));
    const cs = R(R(R(await S("loadCloseScreenVM")(ctx("own"), { unitId: uA, departureId: D4.id })).vm).closed);
    eq([cs.travelledBookings, cs.travelledPax, cs.paxBasis], [1, pvPax, "SEATS"], "หลังปิด D4");
    const c1 = R(await S("loadCloseScreenVM")(ctx("own"), { unitId: uA, departureId: D1.id })); const v1 = R(c1.vm);
    const scanSum = A(v1.bookings).filter((b) => b.status === "TRAVELLED").reduce((s2, b) => s2 + Number(b.checkedInPax), 0);
    eq([R(v1.closed).paxBasis, R(v1.closed).travelledPax], ["SCAN", scanSum], "D1 ตามสแกน");
    if (!BASE) return;
    const h = await get(page(uA, `/${D4.id}/close`), await sess("own"));
    ok(/data-testid="trips-closed-stats" data-pax="3" data-basis="seats"/.test(h.b), "หน้า D4");
    const h1 = await get(page(uA, `/${D1.id}/close`), await sess("own"));
    ok(new RegExp(`data-testid="trips-closed-stats" data-pax="${scanSum}" data-basis="scan"`).test(h1.b) && /นับตามสแกน/.test(h1.b), "หน้า D1 ระบุนับตามสแกน");
  });

  await st("R7-2", "มติ 2 (MAJOR · MJ-2): คิวยังไม่ส่ง + คุกกี้หาย (401 INVALID) ⇒ เก็บคิว (IndexedDB ยังมี 1) + ข้อความเปิดลิงก์เต็ม + รายชื่อ + ลบเองได้ · ลิงก์ถูกเพิกถอน (410) ⇒ ลบฐาน แต่จอบอก 'มีเช็กอิน 1 รายการที่ยังไม่ถึงร้าน — แจ้งร้าน' พร้อมชื่อย่อ", async () => {
    skipNoBase();
    const L1 = await issue(D3);
    { const { p, close } = await open(null, L1.url, 390);
      try {
        await queueOffline(p, b7);
        const sel = String(new URL(await p.evaluate(() => location.href)).searchParams.get("c"));
        await p.deleteCookie({ name: `${PREFIX}${sel}`, domain: "127.0.0.1", path: `/crew/${SHOP_A}` });
        await reloadOnline(p);
        await waitFor(p, tid("trips-ops-kept-queue"));
        eq([await attr(p, tid("trips-ops-denied"), "data-code"), await attr(p, tid("trips-ops-kept-queue"), "data-n")], ["INVALID", "1"], "เก็บคิว");
        ok(/Mia K\./.test(await p.$eval(tid("trips-ops-kept-queue"), (e: Element) => (e as HTMLElement).innerText)), "รายชื่อย่อ");
        eq((await idbState(p)).reduce((a, d) => a + Math.max(0, d.queue), 0), 1, "คิวในเครื่องยังอยู่");
        await click(p, tid("trips-ops-kept-drop")); await p.waitForFunction((s2: string) => !document.querySelector(s2), { timeout: 15_000 }, tid("trips-ops-kept-queue"));
        eq((await idbState(p)).reduce((a, d) => a + Math.max(0, d.queue), 0), 0, "ลบเองได้");
      } finally { await close(); } }
    const L2 = await issue(D3);
    { const { p, close } = await open(null, L2.url, 390);
      try {
        await queueOffline(p, b7);
        const lid = String((await q<Rec>(`SELECT id FROM "TripCrewLink" WHERE "tenantId" = $1 AND "revokedAt" IS NULL ORDER BY "createdAt" DESC LIMIT 1`, [tA]))[0]?.id);
        ok(R(await T("revokeCrewLink")(staffCtx("own", uA, new Date()), { crewLinkId: lid })).ok === true, "revoke");
        await reloadOnline(p);
        await waitFor(p, tid("trips-ops-lost-queue"));
        eq([await attr(p, tid("trips-ops-denied"), "data-code"), await attr(p, tid("trips-ops-lost-queue"), "data-n")], ["REVOKED", "1"], "แจ้งร้าน");
        ok(/Mia K\./.test(await p.$eval(tid("trips-ops-lost-queue"), (e: Element) => (e as HTMLElement).innerText)), "รายชื่อย่อก่อนลบ");
        eq((await idbState(p)).filter((d) => d.queue > 0 || d.roster > 0), [], "ฐานถูกลบ");
      } finally { await close(); } }
  });

  // D6: รอบจบแล้ว · ไกด์เก็บคิวออฟไลน์ แล้วร้านปิด
  const D6 = await mkDep("A", roundMin(now0 - 10 * HOUR - 10 * MIN));
  const b9 = await book(D6, 2, 0, "ปรีดา วงศ์ดี");
  await st("R7-5", "มติ 5: ไกด์เปิดรอบที่ร้านปิดแล้ว (รายชื่อว่าง) ⇒ 'ร้านปิดทริปแล้ว' ไม่ใช่ '0 จาก 0' · คิวไม่ว่างตอนร้านปิด ⇒ รายชื่อในเครื่องไม่ถูกทับด้วยรายชื่อว่าง (ชื่อในคิวส่งหลังปิดยังอ่านได้ · roster ในเครื่องยังมี)", async () => {
    skipNoBase();
    const L = await issue(D1);
    { const { p, close } = await open(null, L.url, 390);
      try {
        await waitFor(p, tid("trips-ops-closed-summary"));
        eq(await attr(p, tid("trips-ops-closed-summary"), "data-empty"), "true", "รายชื่อว่าง");
        const txt: string = await p.evaluate(() => document.body.innerText);
        ok(!/(^|\D)0\s*จาก\s*0(\D|$)/.test(txt) && /ร้านปิดทริปแล้ว/.test(txt), `ข้อความ ${txt.slice(0, 160)}`);
      } finally { await close(); } }
    const L6 = await issue(D6);
    { const { p, close } = await open(null, L6.url, 390);
      try {
        await queueOffline(p, b9);
        const pre = R(R(R(await S("loadCloseScreenVM")(ctx("own"), { unitId: uA, departureId: D6.id, allTravelled: true })).vm).preview);
        const c = R(await T("closeTrip")(ctx("own"), { unitId: uA, departureId: D6.id, planHash: pre.planHash, idempotencyKey: `qcr75${hex(6)}`, allTravelled: true })); ok(c.ok === true, fmt(c));
        await reloadOnline(p);
        await waitFor(p, tid("trips-ops-late-queue"));
        ok(/ปรีดา ว\./.test(await p.$eval(tid("trips-ops-late-queue"), (e: Element) => (e as HTMLElement).innerText)), "ชื่อในคิวหลังปิด");
        const st0 = await idbState(p); ok(st0.some((d) => d.queue === 1 && d.roster >= 1), `ในเครื่อง ${fmt(st0)}`);
      } finally { await close(); } }
  });

  await st("R7-7", "มติ 7: ลิงก์คนขับ ⇒ หน้าเฉพาะ (DRIVER) · เซิร์ฟเวอร์ 500 ตอนโหลด ⇒ ข้อความผิดพลาด (แถบ error) ไม่ใช่ 'ไม่มีสัญญาณ' · ส่งคิวได้ 400 ทั้งก้อน ⇒ หยุดลองซ้ำ (data-halt) + คิวคงอยู่ + ไม่ยิงซ้ำเมื่อ online", async () => {
    skipNoBase();
    const Ld = await issue(D3, "DRIVER");
    { const { p, close } = await open(null, Ld.url, 390); try { await waitFor(p, tid("trips-ops-denied")); eq(await attr(p, tid("trips-ops-denied"), "data-code"), "DRIVER", "คนขับ"); } finally { await close(); } }
    const L5 = await issue(D3);
    { const { p, close } = await openPrep(L5.url, 390, async (pp) => {
        await pp.setRequestInterception(true);
        pp.on("request", (r: Any) => { if (/\/crew\/[^/]+\/api/.test(r.url()) && /"op":"roster"/.test(r.postData() ?? "")) void r.respond({ status: 500, contentType: "text/html", body: "<html>err</html>" }); else void r.continue(); });
      });
      try {
        await waitFor(p, tid("trips-ops-error"));
        eq(await attr(p, tid("trips-ops-net"), "data-state"), "error", "แถบผิดพลาด");
        ok(!(await p.$(tid("trips-ops-no-cache"))), "ขึ้นว่าไม่มีสัญญาณ");
      } finally { await close(); } }
    const L6b = await issue(D3);
    let fail400 = false, sent = 0;
    { const { p, close } = await openPrep(L6b.url, 390, async (pp) => {
        await pp.setRequestInterception(true);
        pp.on("request", (r: Any) => { if (/\/crew\/[^/]+\/api/.test(r.url()) && /"op":"checkin"/.test(r.postData() ?? "")) { sent++; if (fail400) { void r.respond({ status: 400, contentType: "application/json", body: JSON.stringify({ ok: false, code: "VALIDATION", reason: null }) }); return; } } void r.continue(); });
      });
      try {
        await waitFor(p, tid("trips-ops-count")); await click(p, tid("trips-ops-list-open")); await waitFor(p, tid("trips-ops-row"));
        fail400 = true;
        await click(p, `${tid("trips-ops-row")}[data-booking="${await codeOf(b7)}"] ${tid("trips-ops-checkin")}`);
        await waitFor(p, tid("trips-ops-booking")); await click(p, tid("trips-ops-confirm"));
        await waitAttr(p, tid("trips-ops-sync-error"), "data-halt", (v) => v === "true");
        const n0 = sent;
        await p.evaluate(() => window.dispatchEvent(new Event("online"))); await sleep(1500);
        eq([sent, await attr(p, tid("trips-ops-net"), "data-queued")], [n0, "1"], "ไม่ลองซ้ำเอง · คิวคงอยู่");
      } finally { await close(); } }
  });

  await st("R7-8", "มติ 8: หลายลิงก์ร้านเดียวกันไม่มี ?c= ⇒ 401 MULTI_LINK + หน้า 'เปิดจากลิงก์เต็มของร้าน' (ตัวควบคุม: มี ?c= ⇒ 200) · แลกครั้งแรกเน็ตหลุด ⇒ ไม่ยิงรายชื่อด้วยคุกกี้เดี่ยวของรอบอื่น · โทเค็นไม่อยู่ใน storage/URL · กดลองอีกครั้ง ⇒ แลกสำเร็จโดยไม่เปิดลิงก์ใหม่", async () => {
    skipNoBase();
    const La = await issue(D3), Lb = await issue(D3);
    const ra = await crewApi({ op: "redeem", token: La.token }), rb = await crewApi({ op: "redeem", token: Lb.token });
    ok(ra.s === 200 && rb.s === 200, "redeem 2 ลิงก์");
    const cka = ra.setCookie.split(";")[0] as string, ckb = rb.setCookie.split(";")[0] as string;
    const both = `${cka}; ${ckb}`;
    const m = await crewApi({ op: "roster" }, { cookie: both }); eq([m.s, m.j.reason], [401, "MULTI_LINK"], "ไม่มี ?c=");
    const pc = await crewApi({ op: "roster" }, { cookie: both, sel: String(ra.j.sel) }); eq([pc.s, pc.j.ok], [200, true], "ตัวควบคุม ?c=");
    { const { p, close } = await openPrep(`/crew/${SHOP_A}`, 390, async (pp) => {
        for (const kv of [cka, ckb]) { const [name, ...v] = kv.split("="); await pp.setCookie({ name, value: v.join("="), domain: "127.0.0.1", path: `/crew/${SHOP_A}`, httpOnly: true, secure: true }); }
      });
      try { await waitFor(p, tid("trips-ops-denied")); eq(await attr(p, tid("trips-ops-denied"), "data-code"), "MULTI", "หน้า MULTI"); } finally { await close(); } }
    // แลกไม่สำเร็จ (เน็ตหลุด) + มีคุกกี้เดี่ยวของลิงก์อื่น
    const Lc = await issue(D3);
    let abortRedeem = true; const log: string[] = [];
    { const { p, close } = await openPrep(Lc.url, 390, async (pp) => {
        const [name, ...v] = cka.split("="); await pp.setCookie({ name, value: v.join("="), domain: "127.0.0.1", path: `/crew/${SHOP_A}`, httpOnly: true, secure: true });
        await pp.setRequestInterception(true);
        pp.on("request", (r: Any) => {
          if (/\/crew\/[^/]+\/api/.test(r.url())) { const op = /"op":"(\w+)"/.exec(r.postData() ?? "")?.[1] ?? "?"; log.push(`${op}${abortRedeem && op === "redeem" ? ":abort" : ""}`); if (abortRedeem && op === "redeem") { void r.abort("internetdisconnected"); return; } }
          void r.continue();
        });
      });
      try {
        await waitFor(p, tid("trips-ops-no-cache"));
        eq(log.filter((x) => x.startsWith("roster")), [], "ยิงรายชื่อระหว่างยังแลกไม่สำเร็จ");
        const leak = await p.evaluate((tk: string) => [location.href.includes(tk), JSON.stringify({ ...localStorage }).includes(tk), JSON.stringify({ ...sessionStorage }).includes(tk)], Lc.token);
        eq(leak, [false, false, false], "โทเค็นใน URL/storage");
        abortRedeem = false;
        await click(p, `${tid("trips-ops-no-cache")} button`);
        await waitFor(p, tid("trips-ops-count"));
        ok(/\?c=[0-9a-f]{12}$/.test(await p.evaluate(() => location.href)), "แลกสำเร็จ");
        const iRed = log.indexOf("redeem"), iRos = log.findIndex((x) => x === "roster");
        ok(iRed >= 0 && iRos > iRed, `ลำดับ ${fmt(log)}`);
      } finally { await close(); } }
  });

  await st("R7-9", "มติ 9: route ปฏิเสธ Origin ต่างที่ (403) · Origin ตรง ⇒ ผ่านด่าน (ตัวควบคุม 401 โทเค็นผิด) · ตัวคำขอเกินเพดาน (ไม่มี content-length · สตรีม) ⇒ 413 · ชื่อคำเดียวยาว ⇒ ≤12 ตัว + '…' (ตัวช่วย + รายชื่อจริง)", async () => {
    const OC = (await import("@/lib/modules/trips/ops-core")) as unknown as Rec;
    const sn = OC.shortNameOf as (x: string) => string | null;
    eq([sn("Christopherson"), sn("สมชาย ใจดี"), sn("Mia"), sn("Supercalifragilisticexpialidocious")], ["Christophers…", "สมชาย ใ.", "Mia", "Supercalifra…"], "ชื่อย่อ");
    const b10 = await book(D3, 1, 0, "Christopherson");
    const ro = R(await (CREW.loadStaffCheckinRoster as AnyFn)(staffCtx("own", uA, new Date()), { departureId: D3.id })); ok(ro.ok === true, fmt(ro));
    eq(A(R(ro.vm).rows).find((r) => r.bookingId === b10)?.bookerShort, "Christophers…", "รายชื่อจริง");
    if (!BASE) return;
    const bad = await crewApi({ op: "redeem", token: "x".repeat(43) }, { origin: "http://evil.invalid" }); eq([bad.s, bad.j.reason], [403, "CROSS_ORIGIN"], "Origin ต่างที่");
    const good = await crewApi({ op: "redeem", token: "x".repeat(43) }, { origin: BASE }); eq(good.s, 401, "Origin ตรง");
    const big = "x".repeat(70 * 1024);
    const stream = new ReadableStream({ start(c) { const enc = new TextEncoder(); for (let i = 0; i < 10; i++) c.enqueue(enc.encode(i === 0 ? `{"op":"roster","pad":"${big.slice(0, 7 * 1024)}` : big.slice(0, 7 * 1024))); c.enqueue(enc.encode(`"}`)); c.close(); } });
    const r1 = await fetch(`${BASE}/crew/${SHOP_A}/api`, { method: "POST", headers: { "content-type": "application/json", "x-real-ip": ip() }, body: stream, duplex: "half" } as RequestInit);
    eq(r1.status, 413, "สตรีมเกินเพดาน");
    const r2 = await fetch(`${BASE}/crew/${SHOP_A}/api`, { method: "POST", headers: { "content-type": "application/json", "x-real-ip": ip() }, body: JSON.stringify({ op: "roster", pad: big }) });
    eq(r2.status, 413, "content-length เกินเพดาน");
  });

  // ═══ ภาพคู่ MOCKUP | RENDER (--shots) ═══
  if (SHOTS && BASE) {
    console.log("\n── ภาพคู่ (--shots) ──");
    const OUT = join(ROOT, "scratchpad/t1.5b/pairs-r2"); mkdirSync(OUT, { recursive: true });
    const MOCK = join(ROOT, "ledger/design-trips");
    const mockShot = async (file: string, width: number, sel: string, idx: number) => {
      const b = await browser(); const c = await b.createBrowserContext(); const p = await c.newPage();
      await p.setViewport({ width, height: 900, deviceScaleFactor: 1 }); await p.goto(`file://${join(MOCK, file)}`, { waitUntil: "load" });
      const els = await p.$$(sel); const el = els[idx]; const buf = el ? await el.screenshot({ type: "png" }) : null; await c.close(); return buf as Buffer | null;
    };
    const renderShot = async (k: string | null, path: string, width: number, loc: string, prep?: (p: Any) => Promise<void>) => {
      const { p, close } = await open(k, path, width, loc);
      try { if (prep) await prep(p); await sleep(400); return (await p.screenshot({ type: "png", fullPage: true })) as Buffer; } finally { await close(); }
    };
    const pair = async (name: string, mock: Buffer | null, render: Buffer | Promise<Buffer>) => {
      try { render = await render; } catch (e) { console.log(`  ⚠️ ภาพ ${name}: ${errMsg(e)}`); return; }
      const html = `<html><body style="margin:0;display:flex;gap:16px;align-items:flex-start;background:#ddd;font:14px sans-serif"><div><b>MOCKUP</b><br><img src="data:image/png;base64,${mock ? mock.toString("base64") : ""}"></div><div><b>RENDER</b><br><img src="data:image/png;base64,${render.toString("base64")}"></div></body></html>`;
      const b = await browser(); const c = await b.createBrowserContext(); const p = await c.newPage(); await p.setViewport({ width: 1600, height: 900 });
      await p.setContent(html, { waitUntil: "load" }); await p.screenshot({ path: join(OUT, `${name}.png`), fullPage: true }); await c.close();
      console.log(`  🖼  ${name}.png`);
    };
    // ร้านใหม่สำหรับภาพ: รอบ D3 (ก1 ก2 ก5) · D2 (ฉาก 7 E5) · D1 (ฉาก 8) · /departures (ฉาก 6) · manifest (ฉาก 9)
    const iss = R(await T("issueCrewLink")(staffCtx("own", uA, new Date()), { departureId: D3.id, role: "GUIDE" }));
    const link = String(R(iss.value).url);
    for (const loc of ["th", "en"]) {
      await pair(`g1-home-390-${loc}`, await mockShot("12b-guide-mobile.html", 390, ".gp", 0), renderShot(null, link, 390, loc, async (p) => { await waitFor(p, tid("trips-ops-count")); }));
      await pair(`g2-list-390-${loc}`, await mockShot("12b-guide-mobile.html", 390, ".gp", 1), renderShot(null, link, 390, loc, async (p) => { await waitFor(p, tid("trips-ops-count")); await click(p, tid("trips-ops-list-open")); await waitFor(p, tid("trips-ops-row")); await p.setOfflineMode(true); await p.evaluate(() => window.dispatchEvent(new Event("offline"))); }));
      await pair(`g4-sheet-390-${loc}`, await mockShot("12b-guide-mobile.html", 390, ".gp", 8), renderShot(null, link, 390, loc, async (p) => { await waitFor(p, tid("trips-ops-count")); await click(p, tid("trips-ops-list-open")); await waitFor(p, tid("trips-ops-row")); const bt = await p.$$(tid("trips-ops-checkin")); for (const x of bt) { if (!(await x.evaluate((e: Element) => (e as HTMLButtonElement).disabled))) { await x.click(); break; } } await waitFor(p, tid("trips-ops-booking")); }));
      await pair(`g4b-undo-390-${loc}`, await mockShot("12b-guide-mobile.html", 390, ".gp", 9), renderShot("own", page(uA, `/${D3.id}/ops`), 390, loc, async (p) => { await click(p, tid("trips-ops-list-open")); const code5 = String((await q<Rec>(`SELECT code FROM "TripBooking" WHERE id = $1`, [b5]))[0]?.code); await click(p, `${tid("trips-ops-row")}[data-booking="${code5}"] ${tid("trips-ops-checkin")}`); await waitFor(p, tid("trips-ops-undo")); }));
      await pair(`g5-finish-390-${loc}`, await mockShot("12b-guide-mobile.html", 390, ".gp", 11), renderShot(null, link, 390, loc, async (p) => { await waitFor(p, tid("trips-ops-count")); await click(p, tid("trips-ops-finish")); await waitFor(p, tid("trips-ops-finish-screen")); }));
      await pair(`g3-camera-390-${loc}`, await mockShot("12b-guide-mobile.html", 390, ".gp", 2), renderShot(null, link, 390, loc, async (p) => { await waitFor(p, tid("trips-ops-count")); await click(p, tid("trips-ops-scan")); await sleep(1500); }));
      for (const w of [1440, 390]) {
        await pair(`s6-waiting-${w}-${loc}`, await mockShot("12b-trip-close.html", w, ".app", 0), renderShot("own", page(uA, ""), w, loc, async (p) => { await waitFor(p, tid("trips-close-waiting")); }));
        await pair(`s7-preview-${w}-${loc}`, await mockShot("12b-trip-close.html", w, ".app", 1), renderShot("own", page(uA, `/${D2.id}/close`), w, loc, async (p) => { await waitFor(p, tid("trips-close-kpis")); }));
        await pair(`s8-closed-${w}-${loc}`, await mockShot("12b-trip-close.html", w, ".app", 2), renderShot("own", page(uA, `/${D1.id}/close`), w, loc, async (p) => { await waitFor(p, tid("trips-closed")); }));
        await pair(`s9-send-${w}-${loc}`, await mockShot("12b-trip-close.html", w, ".app", 3), renderShot("own", page(uA, `/${D3.id}/manifest`), w, loc, async (p) => { await click(p, tid("trips-mf-send")); await waitFor(p, tid("trips-crew-link-row")); await click(p, tid("trips-crew-create")); await waitFor(p, tid("trips-crew-url")); }));
      }
      await pair(`e9-readonly-1440-${loc}`, await mockShot("12b-states.html", 1440, ".mini", 8), renderShot("ro", page(uA, `/${D2.id}/close`), 1440, loc, async (p) => { await waitFor(p, tid("trips-close-readonly")); }));
    }
    // รอบ 2 (มติรอบ 7): ฉากที่เปลี่ยน — คิวค้างเมื่อคุกกี้หาย · คิวที่ลบเมื่อเพิกถอน · ลิงก์คนขับ · toast บนจอ · สรุปหลังปิดแบบนับที่นั่ง · กล่องแก้ไม่มา
    {
      const k1 = await issue(D3);
      await pair("r7-kept-390-th", await mockShot("12b-states.html", 390, ".gp", 1), renderShot(null, k1.url, 390, "th", async (p) => { await queueOffline(p, b7); const sel = String(new URL(String(p.url())).searchParams.get("c")); await p.deleteCookie({ name: `${PREFIX}${sel}`, domain: "127.0.0.1", path: `/crew/${SHOP_A}` }); await reloadOnline(p); await waitFor(p, tid("trips-ops-kept-queue")); }));
      const k2 = await issue(D3);
      await pair("r7-lost-390-th", await mockShot("12b-states.html", 390, ".gp", 1), renderShot(null, k2.url, 390, "th", async (p) => { await queueOffline(p, b7); const lid = String((await q<Rec>(`SELECT id FROM "TripCrewLink" WHERE "tenantId" = $1 AND "revokedAt" IS NULL ORDER BY "createdAt" DESC LIMIT 1`, [tA]))[0]?.id); await T("revokeCrewLink")(staffCtx("own", uA, new Date()), { crewLinkId: lid }); await reloadOnline(p); await waitFor(p, tid("trips-ops-lost-queue")); }));
      const kd = await issue(D3, "DRIVER");
      await pair("r7-driver-390-th", await mockShot("12b-states.html", 390, ".gp", 1), renderShot(null, kd.url, 390, "th", async (p) => { await waitFor(p, tid("trips-ops-denied")); }));
      const kt = await issue(D3);
      await pair("r7-toast-390-th", await mockShot("12b-guide-mobile.html", 390, ".gp", 1), renderShot(null, kt.url, 390, "th", async (p) => { await waitFor(p, tid("trips-ops-count")); await click(p, tid("trips-ops-list-open")); await waitFor(p, tid("trips-ops-row")); const b10c = String((await q<Rec>(`SELECT b.code FROM "TripBooking" b WHERE b."departureId" = $1 AND b."checkedInPax" = 0 AND b.status IN ('CONFIRMED','PART_PAID','PAID') ORDER BY b.code LIMIT 1`, [D3.id]))[0]?.code); await click(p, `${tid("trips-ops-row")}[data-booking="${b10c}"] ${tid("trips-ops-checkin")}`); await waitFor(p, tid("trips-ops-booking")); await click(p, tid("trips-ops-confirm")); await waitFor(p, tid("trips-ops-toast")); }));
      for (const loc of ["th", "en"]) await pair(`r7-s8-seats-1440-${loc}`, await mockShot("12b-trip-close.html", 1440, ".app", 2), renderShot("own", page(uA, `/${D4.id}/close`), 1440, loc, async (p) => { await waitFor(p, tid("trips-closed-stats")); }));
      await pair("r7-s8-scan-390-th", await mockShot("12b-trip-close.html", 390, ".app", 2), renderShot("own", page(uA, `/${D1.id}/close`), 390, "th", async (p) => { await waitFor(p, tid("trips-closed-stats")); }));
      await pair("r7-g5b-empty-390-th", await mockShot("12b-guide-mobile.html", 390, ".gp", 12), renderShot(null, (await issue(D1)).url, 390, "th", async (p) => { await waitFor(p, tid("trips-ops-closed-summary")); }));
      await pair("r7-g5b-queue-390-th", await mockShot("12b-guide-mobile.html", 390, ".gp", 12), renderShot(null, (await issue(D6)).url, 390, "th", async (p) => { await waitFor(p, tid("trips-ops-closed")); }));
    }
    // ก5b หลังร้านปิด (ลิงก์ของรอบ D1 ที่ปิดแล้ว)
    const iss1 = R(await T("issueCrewLink")(staffCtx("own", uA, new Date()), { departureId: D1.id, role: "GUIDE" }));
    await pair(`g5b-closed-390-th`, await mockShot("12b-guide-mobile.html", 390, ".gp", 12), renderShot(null, String(R(iss1.value).url), 390, "th", async (p) => { await waitFor(p, tid("trips-ops-closed")); }));
    // G1/G2 หมดอายุ/เพิกถอน (ภาพสถานะ)
    await q(`UPDATE "TripCrewLink" SET "revokedAt" = now() WHERE "tenantId" = $1 AND "revokedAt" IS NULL`, [tA]);
    await pair(`g2-revoked-390-th`, await mockShot("12b-states.html", 390, ".gp", 1), renderShot(null, link, 390, "th", async (p) => { await waitFor(p, tid("trips-ops-denied")); }));
  }
  exit = 0;
} catch (e) {
  cks.push({ id: "FATAL", ok: false });
  console.log(`  ❌ [FATAL] ${errMsg(e)} ${e instanceof Error ? String(e.stack).split("\n").slice(1, 5).join(" | ") : ""}`);
} finally {
  try { await BR?.close(); } catch { /* */ }
  try { await cleanup(); console.log("  🧹 ลบร้านชั่วคราวแล้ว"); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  await pool.end().catch(() => undefined);
}
const failed = cks.filter((c) => !c.ok).map((c) => c.id);
const skipped = cks.filter((c) => c.skip).map((c) => c.id);
console.log(`\nผล: ผ่าน ${cks.length - failed.length - skipped.length}/${cks.length}${skipped.length ? ` · ข้าม ${skipped.length}` : ""}${failed.length ? ` · ไม่ผ่าน ${failed.join(", ")}` : ""}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ label: LABEL, total: cks.length, passed: cks.length - failed.length - skipped.length, skipped, failed })}`);
process.exit(failed.length ? 1 : exit);
