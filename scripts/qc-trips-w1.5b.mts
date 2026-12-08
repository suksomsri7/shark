// QC — TRIPS W1.5b · หน้าจองสาธารณะ /book/[shop]: ที่ว่างสด (ลายเซ็น + router.refresh) + เขตเวลาเครื่องลูกค้า + หนี้มติรอบ 7 (พหูพจน์ · เตือนจำนวนคนเกิน · ผังที่ 1440 ปิด JS)
// oracle ของผู้เขียนข้อสอบอิสระ W1.5b รอบ 0 (3 ธ.ค. 2569 · เขียนจากใบ ledger/trips-briefs/W1.5.md §1.3 §2.3 §3 §4.2 §4.3 + มติผู้คุมรอบ 1–7 — ก่อนผู้สร้าง b แตะโค้ด) — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม)
//
// ป้ายระดับ: [pure] ฟังก์ชันบริสุทธิ์ · [code] อ่านซอร์ส/git · [db] ตัวโหลดจริงบนร้านชั่วคราว + ตัวนับ SQL · [route] เรียก GET ของ route handler ตรง (NextRequest · ไม่ต้องมีเซิร์ฟเวอร์)
//            [http] ยิงเซิร์ฟเวอร์ QC (--base · ไม่มี ⇒ SKIP) + DOMParser/เบราว์เซอร์ chromium (puppeteer-core ของ /root/dive3d)
// กลุ่ม: PC ตัวควบคุม · S ขอบเขต/ซอร์ส (§2.3 §2.5 §4.3 กฎแทน) · F ฟังก์ชัน §3.1 · R HTTP §3.2 (route ตรง) · C ตัวเกาะ BookLive.tsx (กฎแทน §4.3 + §1.3 ข้อ 4–7 เท่าที่ตรวจจากซอร์สได้)
//        D หนี้มติรอบ 7 ข้อ 1 (บริสุทธิ์) · V6 คำสั่ง SQL ของหน้าไม่เพิ่ม · H หน้าเว็บจริง (endpoint · props ของตัวเกาะ · ปิด JS V7 · สด/หายบนเบราว์เซอร์ · เขตเวลา · หนี้ 1–3 · V8)
// ผลต่อข้อ: PASS · FAIL · NOTBUILT (ยังไม่มีงานของใบ) · SKIP (ต้องมี --base) — NOTBUILT นับเป็นไม่ผ่าน (exit 1) · เกณฑ์รับ §4.2 ข้อ 1 = ทุกข้อ PASS เมื่อรันพร้อม --base
//   ข้อหนี้ (D · H-6..8): งานยังไม่เริ่ม (ไม่มี BookLive.tsx / live/route.ts / loadBookLive) ⇒ NOTBUILT · เริ่มแล้วแต่ยังไม่แก้ ⇒ FAIL
//
// 🔴 สัญญาที่ข้อสอบตรึงเพิ่มจากใบ (ผู้เขียนข้อสอบเลือก · แย้งได้ทาง wo-notes · รายการเต็ม ledger/wo-notes/trips-W1.5b.md §ก):
//   · route handler อ่านหัวคำขอจากอาร์กิวเมนต์ request (ไม่ใช่ headers() ของ next/headers) และ query จาก URL ของ request ⇒ เรียก GET(new NextRequest(url), { params: Promise }) ตรงได้
//   · props ของตัวเกาะใน RSC payload มีคีย์ href · sig · departAtMs · goneHrefs (ใบ §2.3) · goneHrefs = { FULL, CLOSED, NOT_RUNNING, PAST } (NONE ใช้ PAST) · ค่าตามตาราง §1.3 ข้อ 6 จาก VM ที่แสดง
//   · หนี้ 2: กล่องเตือน data-testid="book-pax-over" ใน #book-select/แผงเลือก เมื่อจำนวนที่นั่งที่เลือก > ที่ว่างของรอบ (ข้อความมีตัวเลขที่ว่าง) · ≤ ที่ว่าง ⇒ ไม่มี
//   · หนี้ 1: bookT("en") ของทุกข้อความที่มีตัวแปรตามด้วย seats ⇒ ค่า 1 ไม่ได้ "1 seats" และค่า 2 ได้ "2 seats" (ICU ตามมติ) · หน้าอังกฤษจริงไม่มี "1 seats"
//   · หนี้ 3: 1440×900 ปิด JS ลง …e=SOLD_OUT#book-select ⇒ หัวก้อน book-full มองเห็น และแถวจำนวนคน book-pax-ADULT อยู่ในจอทั้งแถว
//   · V6 = ฟิกซ์เจอร์ V ชุดเดียวกับ qc-trips-w1.5a (ค่าตรึงรอบ 0 ของ a: P1 4 · P2 161 · P3 161 · P4 177) · endpoint ≤ 30 เขียน 1 (ChatRateBucket)
// 🔴 ร้านชั่วคราว slug `trips-w15b-*` (+ ร้าน B ของ "ร้านอื่น") · ผู้ใช้ `trips-w15b-*@shark.local` · ลบใน finally + กวาดค้างตอนเริ่ม · การถือที่ทั้งหมดอยู่ในร้านชั่วคราว (ร้าน seed ไม่ถูกถือ — ตรวจ ACTIVE ก่อน/หลัง)
// 🔁 ผู้เขียนข้อสอบรอบ 3 (4 ธ.ค. 2569 · มติรอบ 12/13 หลังผู้สร้าง r4 แยก BookLiveRefresh.tsx): S-1/ตารางเลน + BookLiveRefresh.tsx ≤ 40 · visual +40 · S-4 "use client" สองไฟล์ · C-2 next/navigation อยู่ใน BookLiveRefresh เท่านั้น (import() ไม่คงที่)
//   C-8 ตัวจำลองรู้จักโมดูลรีเฟรช (นับคำขอรีเฟรช + setState/โหลดโมดูลหลังถอด) · C-11 สัญญาของ BookLiveRefresh จริง · H-15 = หนี้ W15-V5-CHAIN (KNOWNRED · เกณฑ์เดิม · หนี้ห้ามโต) · H-16 chunk รีเฟรชไม่อยู่ในหน้าแรก + โหลดเมื่อจำเป็น + โฟกัส O3
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-w1.5b.mts [--base http://127.0.0.1:3242]
//   (ห้าม timeout ครอบ · ห้าม kill กลางคัน · ห้ามรันพร้อมข้อสอบ TRIPS อื่น) · ข้อ H-4 รอการถามสดจริง ≤ 80 วิ
// 🔁 ล้างข้อขอบเขต 8 ธ.ค. 2569: PC ตัวควบคุม V8 ไม่ต้องมีเซิร์ฟเวอร์ใช้ HTML สังเคราะห์ (ไม่ขึ้นกับอายุค่าตั้งต้น) · H-9 (--base) ยังเทียบค่าตั้งต้น — บันทึกใหม่เมื่อใบอื่นเพิ่มข้อความหน้านอก /book: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-w1.5a.mts --base http://127.0.0.1:<พอร์ตเซิร์ฟเวอร์ build ของฐาน> --record-v8
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHmac, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { AsyncLocalStorage } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import * as FX from "./trips-fixture.mjs";
import { fromMainMerge } from "./trips-main-merge.mjs";
import { W15A_FILES, W15B_FILES, W15_ORACLE, fromW15Lane, w15ControlOk } from "./trips-lane-w15.mjs";
import { V8_NORM, bkkYmd, hdrList, normV8, sha, v8TodayControls, v8TodayOf, V8_TODAY_PAGES, todayHits, v8SyntheticPage } from "./trips-w15-v8.mjs";
import { scopeInfo } from "./trips-scope-info.mjs"; // ล้างข้อขอบเขต 8 ธ.ค. 2569 (TRIPS-PROCESS-LEAN §2): ข้อขอบเขต = ข้อมูล ไม่ใช่ด่าน

const LABEL = "qc-trips-w1.5b";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
const argv = process.argv.slice(2);
const argOf = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const BASE_URL = (argOf("--base") ?? "").replace(/\/+$/, "");
if (BASE_URL && new URL(BASE_URL).port === "3215") { console.error("🔴 :3215 คือ server ของ CRM"); process.exit(2); }

// ═══════════════ ตัวนับคำสั่ง SQL จริง (ก่อน import @/lib/core/db · แบบ qc-trips-w1.5a) ═══════════════
let sqlLog: string[] = [];
let counting = false;
const qcPrisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }), log: [{ emit: "event", level: "query" }] });
(qcPrisma as unknown as { $on: (e: string, cb: (ev: { query: string }) => void) => void }).$on("query", (ev) => { if (counting) sqlLog.push(ev.query); });
(globalThis as unknown as { prisma?: unknown }).prisma = qcPrisma;
const realSql = () => sqlLog.filter((x) => !/^\s*(BEGIN|COMMIT|ROLLBACK|DEALLOCATE|SET|SAVEPOINT|RELEASE)\b/i.test(x));
/** นับคำสั่งของการเรียกครั้งที่ 2 (ครั้งแรกอุ่น) */
const measure = async <T,>(f: () => Promise<T>, warm = true): Promise<{ n: number; r: T; sql: string[] }> => { if (warm) await f(); sqlLog = []; counting = true; try { const r = await f(); return { n: realSql().length, r, sql: realSql() }; } finally { counting = false; } };
const isWriteSql = (x: string) => /^\s*(INSERT|UPDATE|DELETE|MERGE)\b/i.test(x) || (/^\s*WITH\b/i.test(x) && /\b(INSERT\s+INTO|UPDATE\s+"|DELETE\s+FROM)\b/i.test(x));

// ═══════════════ harness (แบบ qc-trips-w1.5a) ═══════════════
type Res = "PASS" | "FAIL" | "SKIP" | "NOTBUILT" | "KNOWNRED"; // KNOWNRED = หนี้ที่ผู้คุมตั้งชื่อ (แบบ qc-trips-w1.5a) · ไม่นับไม่ผ่าน · ยังวัดและรายงาน
type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
class Skip extends Error {}
class KnownRed extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 300); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const built = (cond: unknown, why: string): void => { if (!cond) throw new NotBuilt(why); };
const needBase = () => { if (!BASE_URL) throw new Skip("ต้องมี --base (เซิร์ฟเวอร์ QC)"); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  const icon = res === "PASS" ? "✅" : res === "FAIL" ? "❌" : res === "NOTBUILT" ? "🚧" : res === "KNOWNRED" ? "🟥" : "⏭️ ";
  console.log(`  ${icon} [${id}] ${name}${res !== "PASS" && why ? ` — ${res === "NOTBUILT" ? "ยังไม่สร้าง: " : res === "SKIP" ? "SKIP: " : ""}${why}` : ""}`);
};
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  try { await fn(); record(id, name, "PASS", ""); } catch (e) {
    record(id, name, e instanceof NotBuilt ? "NOTBUILT" : e instanceof Skip ? "SKIP" : e instanceof KnownRed ? "KNOWNRED" : "FAIL", e instanceof AssertFail || e instanceof NotBuilt || e instanceof Skip || e instanceof KnownRed ? e.message : `throw: ${errMsg(e)}`);
  }
};
const groupLine = (g: string) => { const m = cks.filter((c) => c.id.replace(/-\d+$/, "") === g); console.log(`  ── สรุป ${g}: ผ่าน ${m.filter((c) => c.res === "PASS").length}/${m.length}`); };
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const git = (args: string[]) => { try { return execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } };
const walk = (rel: string): string[] => {
  const abs = join(ROOT, rel); if (!existsSync(abs)) return [];
  const out: string[] = [];
  for (const n of readdirSync(abs)) { const p = join(rel, n); if (statSync(join(ROOT, p)).isDirectory()) out.push(...walk(p)); else if (/\.(ts|tsx|mts)$/.test(n)) out.push(p); }
  return out;
};
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const rid = (p: string) => `w15bqc_${p}_${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
const hex = (n: number) => randomBytes(n).toString("hex");
const SLUG = "trips-w15b-";
const EMAIL_PREFIX = "trips-w15b-";
const DAY = 86_400_000;
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const ymdBkk = (ms: number) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ═══════════════ สเปก (ใบ §2.3 · §2.5 · §3 · §4.3) ═══════════════
const BK = "src/components/book/";
const BK_T = "src/app/book/[shop]/t/[productSlug]/";
const LIVE_FILE = BK + "BookLive.tsx";
/** มติรอบ 12/13 (ผู้เขียนข้อสอบรอบ 3): ส่วนรีเฟรชของตัวเกาะ — useRouter().refresh() อยู่ที่นี่ · โหลดด้วย import() เมื่อต้องรีเฟรชเท่านั้น */
const REFRESH_FILE = BK + "BookLiveRefresh.tsx";
const ROUTE_FILE = BK_T + "live/route.ts";
const PAGE_FILE = BK_T + "page.tsx";
/** [ไฟล์, ลบได้สูงสุด, เพิ่มได้สูงสุด] — ใบ §2.3 + หนี้มติรอบ 7 (★ ชั่วคราว · ต้องเท่ากับ W15B_FILES ของ scripts/trips-lane-w15.mts — PC-1) */
const SCOPE_B: [string, number, number][] = [
  ["src/lib/platform/trips-public-core.ts", 0, 45], ["src/lib/platform/trips-public.ts", 8, 105] /* มติรอบ 9 · 10 · 14 */, [ROUTE_FILE, 0, 45], [PAGE_FILE, 2, 20] /* มติรอบ 10 */,
  [BK + "BookProduct.tsx", 3, 9], [LIVE_FILE, 0, 200] /* มติรอบ 10 · 14 (+30) */, ["src/messages/th/book.json", 2, 13] /* มติรอบ 9 */, ["src/messages/en/book.json", 10, 22],
  ["scripts/visual-trips.mts", 0, 40] /* มติรอบ 10 · 12 */, ["scripts/probe-trips-book.mts", 0, 80], [BK + "book-i18n.ts", 3, 25], [BK + "BookSelect.tsx", 8, 16] /* มติรอบ 14 R3 ปุ่มจอง +6 */,
  [BK + "BookLiveRefresh.tsx", 0, 50] /* มติรอบ 12 O1 (ผู้เขียนข้อสอบรอบ 3) · มติรอบ 14 +10 */,
];
/** commit ที่รับ W1.5a (มติรอบ 7 · e80acc5d0) — ฐานของ b จนกว่า a จะรวมเข้า session/trips */
const A_ACCEPTED = "e80acc5d0";
/** §2.5 ห้ามแตะ (a และ b) — messages/BookSelect/book-i18n/visual-trips/probe ได้รับในตาราง b ⇒ ไม่อยู่ในนี้ */
const FORBIDDEN: RegExp[] = [/^prisma\//, /^src\/lib\/core\//, /^src\/lib\/branding\//, /^src\/lib\/modules\/trips\//, /^src\/lib\/platform\/trips-(book|self)[\w-]*\.ts$/, /^src\/app\/book\/.*actions\.ts$/,
  /^next\.config\./, /^src\/app\/globals\.css$/, /^src\/i18n\//, /^package\.json$/, /^pnpm-lock\.yaml$/, /^src\/components\/book\/Book(Reservation|Self|Prices|Full)\.tsx$/, /^src\/proxy\.ts$/, /^src\/app\/layout\.tsx$/,
  /^scripts\/(seed-trips[\w.-]*|trips-fixture\.mts|qc-trips-[\w.]+\.mts)$/];
/** C-1: งบบรรทัดของ BookLive.tsx (มติรอบ 10 · = SCOPE_B) */
const LIVE_MAX_LINES = 200; // มติรอบ 14: +30
const LIVE_CONSTS: Record<string, number> = { BOOK_LIVE_POLL_SEC: 60, BOOK_LIVE_IDLE_POLLS: 30, BOOK_LIVE_ERROR_STOP: 3, BOOK_LIVE_REFRESH_GAP_SEC: 120, BOOK_LIVE_MISMATCH_STOP: 3, BOOK_LIVE_REVISIT_SEC: 15 };
const PICKS = ["OPEN", "LOW", "FULL", "CLOSED", "NOT_RUNNING", "PAST", "NONE"];
const LIVE_KEYS = ["live.updated", "live.changed", "live.refresh", "live.gone.FULL", "live.gone.CLOSED", "live.gone.NOT_RUNNING", "live.gone.PAST", "live.alternatives", "tz.device"];
const SIG_RE = /^[A-Za-z0-9_-]{22}$/;
const V6_PIN: Record<string, number> = { P1: 4, P2: 161, P3: 161, P4: 177 }; // ค่าตรึงรอบ 0 ของ qc-trips-w1.5a (ฟิกซ์เจอร์ V ชุดเดียวกัน · นาฬิกาตรึง)
const NOW_V6 = new Date("2027-03-01T03:00:00.000Z");
const V6_DATE = "2027-03-20";
const R = FX.PRODUCT_RACHA;
const AD = R.adultSatang, CH = R.childSatang, PA = R.parkAdultSatang, PC_ = R.parkChildSatang;
const V8_FILE = "ledger/trips-probes/w1.5/v8-baseline.json";
const V8_RAW_DIR = "scratchpad/w1.5/baseline/v8";
const msgOf = (lang: "th" | "en"): Rec => { try { return JSON.parse(read(`src/messages/${lang}/book.json`)) as Rec; } catch { return {}; } };
const keyAt = (o: Rec, k: string): unknown => k.split(".").reduce<unknown>((c, p) => asRec(c)?.[p], o);

// ═══════════════ ฐาน · ร้านชั่วคราว (แบบ qc-trips-w1.5a) ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => (await pool.query<T>(sql, params)).rows;
type ColRow = { column_name: string; data_type: string; udt_name: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string) => { if (!colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, udt_name, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [t])); return colCache.get(t) ?? []; };
async function insertRow(table: string, vals: Rec): Promise<string> {
  const c0 = await cols(table); if (!c0.length) throw new AssertFail(`ยังไม่มีตาราง ${table}`);
  const v: Rec = { ...vals }; const names = new Set(c0.map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of c0) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    const t = c.data_type;
    if (t === "USER-DEFINED") { v[c.column_name] = (await q<{ l: string }>(`SELECT e.enumlabel AS l FROM pg_enum e JOIN pg_type ty ON ty.oid = e.enumtypid WHERE ty.typname = $1 ORDER BY e.enumsortorder LIMIT 1`, [c.udt_name]))[0]?.l ?? null; continue; }
    v[c.column_name] = t === "text" || t.startsWith("character") ? `qc${randomBytes(3).toString("hex")}` : ["integer", "bigint", "numeric", "double precision", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => v[k]));
  return String(v.id ?? "");
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  try { for (const t of tids) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`trips:%:${t}:%`]); } catch { /* ถัง */ }
  try { const us = (await q<{ id: string }>(`SELECT id FROM "BusinessUnit" WHERE "tenantId" = ANY($1::text[])`, [tids])).map((r) => r.id); for (const u of us) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key LIKE $1`, [`trips:view:${u}:%`]); } catch { /* ถัง */ }
  let pending = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
  for (let pass = 0; pass < 14 && pending.length; pass++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
  try { await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]); } catch (e) { console.log(`  ⚠️ cleanup tenant: ${errMsg(e)}`); }
}
async function cleanupUsers() {
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`])).map((r) => r.id);
  if (!us.length) return;
  for (const t of ["Membership", "Session"]) { try { await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]); } catch { /* */ } }
  await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]);
}
const tenantIds: string[] = [];
const sessionIds: string[] = [];
const ipsUsed: string[] = [];
let ipN = 0;
const nextIp = () => { ipN++; const ip = `100.70.${(ipN >> 8) & 255}.${ipN & 255}`; ipsUsed.push(ip); return ip; };

// ═══════════════ HTTP + เบราว์เซอร์ ═══════════════
type Got = { status: number; html: string; headers: Headers; location: string | null };
const get = async (path: string, h: Record<string, string> = {}, method = "GET"): Promise<Got> => {
  const r = await fetch(`${BASE_URL}${path}`, { method, headers: { "x-forwarded-for": nextIp(), ...h }, redirect: "manual", signal: AbortSignal.timeout(90_000) });
  return { status: r.status, html: await r.text(), headers: r.headers, location: r.headers.get("location") };
};
type Pg = { evaluate<T>(f: string, ...a: unknown[]): Promise<T>; setJavaScriptEnabled(v: boolean): Promise<void>; setViewport(v: object): Promise<void>; setExtraHTTPHeaders(h: Record<string, string>): Promise<void>; goto(u: string, o?: object): Promise<unknown>; close(): Promise<void>;
  emulateTimezone(tz?: string): Promise<void>; emulateMediaFeatures(f: { name: string; value: string }[]): Promise<void>; on(ev: string, cb: (x: unknown) => void): void };
let browser: { newPage(): Promise<Pg>; close(): Promise<void>; createBrowserContext(): Promise<{ newPage(): Promise<Pg> }> } | null = null;
let domPage: Pg | null = null;
const profile = `/tmp/chr-qc-w15b-${process.pid}`;
async function newPage(): Promise<Pg> {
  if (!browser) {
    const pptr = (await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string)) as { default: { launch(o: object): Promise<NonNullable<typeof browser>> } };
    browser = await pptr.default.launch({ executablePath: "/usr/bin/chromium-browser", args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=${profile}`] });
  }
  return browser.newPage();
}
/** รอบ 1: หน้าในบริบทเบราว์เซอร์แยก — แท็บที่เปิดทีหลังในบริบทเดียวกันทำให้แท็บก่อนหน้า document.hidden (ยืนยันแล้ว 3 ธ.ค.) ⇒ สองแท็บที่ต้อง "มองเห็น" พร้อมกันต้องแยกบริบท */
async function newVisiblePage(): Promise<Pg> { await newPage().then((p) => p.close()); return (await browser!.createBrowserContext()).newPage(); }
async function dom(): Promise<Pg> { if (!domPage) domPage = await newPage(); return domPage; }
/** เปิดหน้าบนเบราว์เซอร์จริง · js = เปิด JS ของหน้า · tz = เขตเวลาเครื่อง · คืนหน้า + บันทึก console error/pageerror */
async function openPage(path: string, o: { w: number; h?: number; js: boolean; tz?: string; own?: boolean }): Promise<{ p: Pg; errs: string[]; lives: string[] }> {
  const p = o.own ? await newVisiblePage() : await newPage(); const errs: string[] = []; const lives: string[] = []; const t0 = Date.now();
  // รอบ 1: บันทึกคำขอ /live ที่หน้าทำจริง (วินาทีหลังเปิด · สถานะ · body) — ใช้ในข้อความเมื่อไม่ผ่าน
  p.on("response", (r) => { const x = r as { url(): string; status(): number; text(): Promise<string> }; if (/\/live(\?|$)/.test(new URL(x.url()).pathname + "?")) void x.text().then((b) => lives.push(`${Math.round((Date.now() - t0) / 1000)}s ${x.status()} ${b.slice(0, 90)}`), () => lives.push(`${Math.round((Date.now() - t0) / 1000)}s ${x.status()} ?`)); });
  p.on("console", (m) => { const x = m as { type(): string; text(): string }; if (x.type() === "error") errs.push(x.text().slice(0, 200)); });
  p.on("pageerror", (e) => errs.push(`pageerror ${errMsg(e)}`));
  await p.setJavaScriptEnabled(o.js); await p.setViewport({ width: o.w, height: o.h ?? 844, deviceScaleFactor: 1 }); await p.setExtraHTTPHeaders({ "x-forwarded-for": nextIp() });
  await p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  if (o.tz) await p.emulateTimezone(o.tz);
  await p.goto(`${BASE_URL}${path}`, { waitUntil: "networkidle0", timeout: 90_000 });
  return { p, errs, lives };
}
const HYDRATION_RE = /hydrat|did not match|Minified React error #(418|423|425)|server rendered/i;
/** ข้อเท็จจริงของ HTML (DOMParser · ไม่รันสคริปต์ของหน้า) */
type LiveDom = { lives: number; state: string | null; text: string; cls: string; afterCal: boolean; inBar: boolean; notes: number; noteRole: string | null; noteText: string; tzDevice: number; tzNote: string; body: string; select: boolean; paxOver: { n: number; text: string; inSelect: boolean }; slots: string[] };
async function liveDom(html: string): Promise<LiveDom> {
  return (await dom()).evaluate<LiveDom>(String.raw`((html) => {
    const d = new DOMParser().parseFromString(html, "text/html");
    const ls = d.querySelectorAll('[data-testid="book-live"]'), l = ls[0], cal = d.querySelector('[data-testid="book-cal"]');
    const n = d.querySelector('[data-testid="book-live-note"]');
    for (const x of d.querySelectorAll("script,style,template")) x.remove();
    const po = [...d.querySelectorAll('[data-testid="book-pax-over"]')], sel = d.querySelector('[data-testid="book-select"]');
    return { lives: ls.length, state: l ? l.getAttribute("data-state") : null, text: l ? l.textContent.trim() : "", cls: l ? l.getAttribute("class") || "" : "",
      afterCal: !!(l && cal && !cal.contains(l) && (cal.compareDocumentPosition(l) & Node.DOCUMENT_POSITION_FOLLOWING)), inBar: !!(l && l.closest("[data-book-bottombar]")),
      notes: d.querySelectorAll('[data-testid="book-live-note"]').length, noteRole: n ? n.getAttribute("role") : null, noteText: n ? n.textContent.trim() : "",
      tzDevice: d.querySelectorAll('[data-testid="book-tz-device"]').length, tzNote: (d.querySelector('[data-testid="book-tz-note"]') || { textContent: "" }).textContent.replace(/\s+/g, " ").trim(),
      body: d.body.textContent.replace(/\s+/g, " "), select: !!sel,
      paxOver: { n: po.length, text: po.map((x) => x.textContent.trim()).join(" | "), inSelect: po.length > 0 && po.every((x) => !!(sel && sel.contains(x)) || !!x.closest("#book-select")) },
      slots: [...d.querySelectorAll('[data-testid^="book-slot-"]')].map((s) => s.getAttribute("data-state")) };
  })(${JSON.stringify(html)})`);
}
/** ข้อความ RSC payload (ถอดหนีอักขระ) */
const rscOf = (html: string) => [...html.matchAll(/self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g)].map((m) => { try { return JSON.parse(`"${m[1]}"`) as string; } catch { return ""; } }).join("");
/** props ของตัวเกาะจาก RSC payload: href ของ /live · sig · departAtMs · goneHrefs */
function liveProps(html: string): { hrefs: string[]; sigs: string[]; departs: number[]; gone: Rec | null; goneN: number } {
  const t = rscOf(html);
  const hrefs = [...t.matchAll(/"href":"(\/book\/[^"]*\/live(?:\?[^"]*)?)"/g)].map((m) => { try { return JSON.parse(`"${m[1]}"`) as string; } catch { return m[1]!; } });
  const sigs = [...t.matchAll(/"sig":"([^"]*)"/g)].map((m) => m[1]!);
  const departs = [...t.matchAll(/"departAtMs":\$?n?(-?\d+)/g)].map((m) => Number(m[1]));
  let gone: Rec | null = null; const gi = t.indexOf('"goneHrefs":'); let goneN = 0; for (let i = t.indexOf('"goneHrefs":'); i >= 0; i = t.indexOf('"goneHrefs":', i + 1)) goneN++;
  if (gi >= 0) { let i = gi + '"goneHrefs":'.length; if (t[i] === "{") { let depth = 0, j = i; for (; j < t.length; j++) { if (t[j] === '"') { j++; while (j < t.length && t[j] !== '"') { if (t[j] === "\\") j++; j++; } continue; } if (t[j] === "{") depth++; else if (t[j] === "}") { depth--; if (depth === 0) break; } } try { gone = JSON.parse(t.slice(i, j + 1)) as Rec; } catch { gone = null; } } }
  return { hrefs, sigs, departs, gone, goneN };
}

/** ผู้เขียนข้อสอบ W1.5b รอบ 1 (รัดรูปตามที่ผู้สร้างจดใน wo-notes · มติรอบ 8/9): วัตถุ props ทั้งก้อนของตัวเกาะ (element ที่ props มี "href":"/book/…/live") จาก RSC payload */
function islandProps(html: string): Rec[] {
  const t = rscOf(html); const out: Rec[] = [];
  for (const m of t.matchAll(/null,\{"href":"\/book\/[^"]*\/live/g)) {
    const i = m.index! + "null,".length; let depth = 0, j = i;
    for (; j < t.length; j++) { if (t[j] === '"') { j++; while (j < t.length && t[j] !== '"') { if (t[j] === "\\") j++; j++; } continue; } if (t[j] === "{") depth++; else if (t[j] === "}") { depth--; if (depth === 0) break; } }
    try { const o = asRec(JSON.parse(t.slice(i, j + 1))); if (o) out.push(o); } catch { /* */ }
  }
  return out;
}
const GONE_KEYS = ["CLOSED", "FULL", "NOT_RUNNING", "PAST"];
/** รูป props ของตัวเกาะ: {href, sig, departAtMs, goneHrefs{FULL,CLOSED,NOT_RUNNING,PAST}, text{updated,changed,refresh,alternatives,gone{…4}}} — ค่าเป็นสตริง/ตัวเลขตามชนิด · ไม่มีคีย์อื่น ⇒ [] (ไม่ตรง ⇒ รายการที่ผิด) */
const islandShapeBad = (o: Rec): string[] => {
  const bad: string[] = []; const keys = (x: unknown) => Object.keys(asRec(x) ?? {}).sort();
  if (!isDeepStrictEqual(keys(o), ["departAtMs", "goneHrefs", "href", "sig", "text", "time"])) bad.push(`คีย์ ${fmt(keys(o))}`); // รอบ 5 (มติรอบ 15 T1 ทาง ข): + time (เวลาของรอบที่หน้าแสดง · ข้อความ live.switched)
  if (typeof o.time !== "string" || !/^\d{2}:\d{2}/.test(o.time)) bad.push(`time ${fmt(o.time)}`);
  if (typeof o.href !== "string" || typeof o.sig !== "string" || !(typeof o.departAtMs === "number" || o.departAtMs === null)) bad.push(`ชนิด href/sig/departAtMs ${fmt([typeof o.href, typeof o.sig, typeof o.departAtMs])}`);
  const g = asRec(o.goneHrefs); if (!isDeepStrictEqual(keys(g), GONE_KEYS) || !Object.values(g ?? {}).every((v) => typeof v === "string" && v.startsWith("/book/"))) bad.push(`goneHrefs ${fmt(g)}`);
  const tx = asRec(o.text); if (!isDeepStrictEqual(keys(tx), ["alternatives", "changed", "gone", "refresh", "switched", "updated", "was"]) || !isDeepStrictEqual(keys(tx?.gone), GONE_KEYS) || !isDeepStrictEqual(keys(tx?.was), [...GONE_KEYS, "CHANGED"].sort()) /* ORACLE-EDIT (ผู้คุม 8 ธ.ค. · มติ C-15): was มีสภาพกลาง CHANGED */ || ![tx?.alternatives, tx?.changed, tx?.refresh, tx?.updated, tx?.switched, ...Object.values(asRec(tx?.gone) ?? {}), ...Object.values(asRec(tx?.was) ?? {})].every((v) => typeof v === "string" && v.length > 0)) bad.push(`text ${fmt(tx).slice(0, 120)}`);
  return bad;
};

// ═══════════════ ผู้เขียนข้อสอบ W1.5b รอบ 2: ตัวจำลองตัวเกาะ (N4 N5 N6) ═══════════════
// แปลง BookLive.tsx (ซอร์สจริง หรือซอร์สกลายพันธุ์ของตัวควบคุม) ด้วย typescript.transpileModule แล้วรันกับ React/เราเตอร์/fetch/window/document จำลอง
//   นาฬิกาปลอม = เรียก callback ของ setInterval ทีละวินาที (ไม่รอจริง) · fetch ตอบตามตาราง หรือค้างไว้ให้ข้อสอบปล่อยเอง · นับ router.refresh()
//   ผู้เขียนข้อสอบรอบ 3 (มติรอบ 13 · ผู้สร้าง r4 แยก BookLiveRefresh.tsx): require("./BookLiveRefresh") คืนคอมโพเนนต์ปลอม (นับการโหลด) · หลังทุก commit ตัวจำลองทำ effect ของมันตามสัญญาของไฟล์จริง
//     (mount ด้วย n ≥ 1 หรือ n เปลี่ยน ⇒ refresh() 1 ครั้ง · ถอดลูก ⇒ เริ่มใหม่) — ตัวสัญญานี้ตรวจกับซอร์สจริงของ BookLiveRefresh.tsx ใน C-11
//     + "คำขอรีเฟรชหลังถอด" = setState หรือโหลดโมดูลรีเฟรชหลัง unmount (React ทิ้ง setState หลังถอดเงียบ ๆ ⇒ นับที่ต้นทางแทน)
type SimRes = { status: number; body: Rec };
type SimView = { state: string; note: string; btn: boolean; alt: string | null };
type Sim = { tick(n: number): Promise<void>; asks: () => number[]; refreshes: () => number; view: () => SimView; rerender(p: Rec): Promise<void>; unmount(): void; edit(): Promise<void>; activity(): void; resolveNext(r: SimRes): Promise<void>; pending: () => number;
  click(): Promise<void>; loads: () => number; postUnmount: () => { sets: number; loads: number };
  // ผู้เขียนข้อสอบรอบ 4 (มติรอบ 14 R1–R3): location/history จำลอง · ปุ่มถือที่ data-book-hold · เหตุการณ์ online/visibilitychange · submit
  hrefs: () => string[]; replaces: () => { url: string; refreshesBefore: number }[]; url: () => string; holds: () => (string | null)[]; online(): Promise<void>; setHidden(h: boolean): Promise<void>; submit(hasHold: boolean): { prevented: boolean; stopped: boolean } };
const simJs = (code: string): string => {
  const ts = createRequire(import.meta.url)("typescript") as { transpileModule(s: string, o: object): { outputText: string } };
  return ts.transpileModule(code, { compilerOptions: { module: 1 /* CommonJS */, target: 9 /* ES2022 */, jsx: 4 /* react-jsx */, esModuleInterop: true } }).outputText;
};
async function liveSim(js: string, core: Rec, props0: Rec, o: { respond?: (i: number) => SimRes; abortRejects?: boolean; url?: string } = {}): Promise<Sim> {
  const hooks: unknown[] = []; const effs: ({ deps?: unknown[]; cleanup?: () => void } | undefined)[] = []; let pend: (() => void)[] = []; let dirty = false; let hi = 0, ei = 0;
  const React = {
    useState(init: unknown) { const i = hi++; if (!(i in hooks)) hooks[i] = typeof init === "function" ? (init as () => unknown)() : init; const set = (v: unknown) => { if (!mounted) post.sets++; const nv = typeof v === "function" ? (v as (x: unknown) => unknown)(hooks[i]) : v; if (!Object.is(nv, hooks[i])) { hooks[i] = nv; dirty = true; } }; return [hooks[i], set]; },
    useRef(init: unknown) { const i = hi++; if (!(i in hooks)) hooks[i] = { current: init }; return hooks[i]; },
    useEffect(fn: () => unknown, deps?: unknown[]) { const i = ei++; const prev = effs[i]; const changed = !prev || !deps || !prev.deps || deps.length !== prev.deps.length || deps.some((d, k) => !Object.is(d, prev.deps![k]));
      if (changed) pend.push(() => { prev?.cleanup?.(); const c = fn(); effs[i] = { deps, cleanup: typeof c === "function" ? (c as () => void) : undefined }; }); else effs[i] = prev; },
  };
  const jsx = (type: unknown, props: Rec) => ({ type, props });
  let refreshes = 0, loads = 0, refN: number | null = null; const post = { sets: 0, loads: 0 }; let mounted = true;
  const FakeRefresh = function BookLiveRefresh() { return null; };
  /** effect ของ BookLiveRefresh.tsx (สัญญา: mount ด้วย n > 0 หรือ n เปลี่ยน ⇒ refresh() 1 ครั้ง) — เรียกหลังทุก commit */
  const refreshEffect = (o0: Rec) => { const pr = asRec(o0.props) ?? {}; const ch = (Array.isArray(pr.children) ? pr.children : [pr.children]) as unknown[];
    const el = ch.map(asRec).find((x) => x?.type === FakeRefresh); if (!el) { refN = null; return; } const n = Number(asRec(el.props)?.n);
    if (refN === null || n !== refN) { if (n > 0) refreshes++; refN = n; } };
  const router = { refresh: () => { refreshes++; }, push: () => { throw new Error("sim: push"); }, replace: () => { throw new Error("sim: replace"); } };
  let now = 0; const timers = new Map<number, () => void>(); let tid = 0;
  const lis = () => { const m = new Map<string, Set<(e: unknown) => void>>(); return { m, add: (n: string, f: (e: unknown) => void) => { if (!m.has(n)) m.set(n, new Set()); m.get(n)!.add(f); }, del: (n: string, f: (e: unknown) => void) => { m.get(n)?.delete(f); }, fire: (n: string, e: unknown) => { for (const f of [...(m.get(n) ?? [])]) f(e); } }; };
  const wl = lis(), dl = lis();
  const win = { setInterval: (f: () => void) => { timers.set(++tid, f); return tid; }, clearInterval: (id: number) => { timers.delete(id); }, addEventListener: wl.add, removeEventListener: wl.del };
  const holdAttrs: (string | null)[] = [null, null]; const holdEls = holdAttrs.map((_, i) => ({ setAttribute: (n: string, v: string) => { if (n === "aria-disabled") holdAttrs[i] = v; } }));
  const doc = { hidden: false, addEventListener: dl.add, removeEventListener: dl.del, querySelectorAll: (sel: string) => (sel === "[data-book-hold]" ? holdEls : []) };
  const loc = { href: o.url ?? "http://qc.local/book/s/t/p?m=2027-01&d=2027-01-10" }; const replaced: { url: string; refreshesBefore: number }[] = [];
  const hist = { replaceState: (_s: unknown, _t: unknown, u: unknown) => { const nu = new URL(String(u), loc.href).href; replaced.push({ url: nu, refreshesBefore: refreshes }); loc.href = nu; }, pushState: () => { throw new Error("sim: pushState"); } };
  class FakeEl { constructor(readonly inSel: boolean, readonly hasHold = false) {} closest(sel: string) { return sel === "#book-select" && this.inSel ? this : null; } querySelector(sel: string) { return sel === "[data-book-hold]" && this.hasHold ? holdEls[0] : null; } }
  const calls: number[] = []; const deferred: ((r: SimRes) => void)[] = [];
  const mk = (r: SimRes) => ({ status: r.status, ok: r.status >= 200 && r.status < 300, json: async () => r.body });
  const hrefs: string[] = [];
  const fetchF = (_href: string, init?: { signal?: AbortSignal }) => { calls.push(now); hrefs.push(String(_href)); const i = calls.length - 1;
    if (o.respond) return Promise.resolve(mk(o.respond(i)));
    return new Promise((res, rej) => { deferred.push((r) => res(mk(r))); if (o.abortRejects) init?.signal?.addEventListener("abort", () => rej(Object.assign(new Error("aborted"), { name: "AbortError" }))); }); };
  const mod: { exports: Rec } = { exports: {} };
  const req = (id: string): unknown => { if (id === "react") return React; if (id === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "frag" }; if (id === "next/navigation") return { useRouter: () => router }; if (id === "@/lib/platform/trips-public-core") return core;
    if (id === "./BookLiveRefresh") { loads++; if (!mounted) post.loads++; return { BookLiveRefresh: FakeRefresh }; } throw new Error(`sim: require ${id}`); };
  new Function("require", "module", "exports", "window", "document", "fetch", "Element", "location", "history", js)(req, mod, mod.exports, win, doc, fetchF, FakeEl, loc, hist);
  const Comp = mod.exports.BookLive; if (typeof Comp !== "function") throw new AssertFail("sim: ไม่มี BookLive");
  let props = props0; let out: Rec = {};
  const render = () => { for (let g = 0; g < 20; g++) { hi = 0; ei = 0; dirty = false; out = asRec((Comp as AnyFn)(props)) ?? {}; refreshEffect(out); const run = pend; pend = []; for (const f of run) f(); if (!dirty) return; } throw new Error("sim: render วน"); };
  const flush = async () => { for (let k = 0; k < 4; k++) await new Promise((r) => setImmediate(r)); if (mounted && dirty) render(); };
  render(); await flush();
  return {
    tick: async (n) => { for (let i = 0; i < n; i++) { now++; for (const f of [...timers.values()]) f(); await flush(); } },
    asks: () => [...calls], refreshes: () => refreshes,
    view: () => { const pr = asRec(out.props) ?? {}; const ch = (Array.isArray(pr.children) ? pr.children : [pr.children]) as unknown[]; const note = asRec(asRec(ch[0])?.props)?.children;
      return { state: String(pr["data-state"]), note: typeof note === "string" ? note : "", btn: !!ch[1], alt: (asRec(asRec(ch[2])?.props)?.href as string | undefined) ?? null }; },
    rerender: async (p) => { props = p; render(); await flush(); },
    unmount: () => { mounted = false; for (const e of effs) e?.cleanup?.(); },
    edit: async () => { dl.fire("input", { target: new FakeEl(true) }); await flush(); },
    activity: () => wl.fire("pointerdown", {}),
    resolveNext: async (r) => { const f = deferred.shift(); if (!f) throw new AssertFail("sim: ไม่มีคำขอค้าง"); f(r); await flush(); },
    pending: () => deferred.length,
    click: async () => { const pr = asRec(out.props) ?? {}; const ch = (Array.isArray(pr.children) ? pr.children : [pr.children]) as unknown[]; const f = asRec(asRec(ch[1])?.props)?.onClick; if (typeof f !== "function") throw new AssertFail("sim: ไม่มีปุ่ม"); (f as AnyFn)(); render(); await flush(); },
    loads: () => loads, postUnmount: () => ({ ...post }),
    hrefs: () => [...hrefs], replaces: () => replaced.map((x) => ({ ...x })), url: () => loc.href, holds: () => [...holdAttrs],
    online: async () => { wl.fire("online", {}); await flush(); },
    setHidden: async (h) => { doc.hidden = h; dl.fire("visibilitychange", {}); await flush(); },
    submit: (hasHold) => { const r = { prevented: false, stopped: false }; wl.fire("submit", { target: new FakeEl(false, hasHold), preventDefault: () => { r.prevented = true; }, stopPropagation: () => { r.stopped = true; } }); return r; },
  };
}
const SIM_TEXT = { updated: "U", changed: "C", refresh: "R", alternatives: "A", gone: { FULL: "gF", CLOSED: "gC", NOT_RUNNING: "gN", PAST: "gP" }, switched: "S{from}|{state}|{to}", was: { FULL: "wF", CLOSED: "wC", NOT_RUNNING: "wN", PAST: "wP", CHANGED: "wX" } };
const SIM_PROPS = { href: "/book/s/t/p/live?m=2027-01&d=2027-01-10", sig: "BASEBASEBASEBASEBASE00", time: "08:00", departAtMs: null, goneHrefs: { FULL: "/f", CLOSED: "/c", NOT_RUNNING: "/n", PAST: "/p" }, text: SIM_TEXT };
const R429 = (after = 1): SimRes => ({ status: 429, body: { v: 1, code: "RATE_LIMITED", retryAfterSec: after } });
const R200 = (sig: string, pick = "OPEN"): SimRes => ({ status: 200, body: { v: 1, sig, pick, next: 60 } });
const gapsOf = (xs: number[]) => xs.slice(1).map((x, i) => x - xs[i]!);
/** H-15 (มติรอบ 13): ตัวตัดสิน V5 — เกณฑ์ ≤ ค่าหลังรับ a + 6,144 B (ไม่เปลี่ยน) · หนี้ W15-V5-CHAIN รับเฉพาะ P1 ตัวควบคุมผ่าน + P3 ≤ เพดานหนี้ (ค่าที่วัดตอนตั้งหนี้ + 1,024 B) */
const V5_DEBT_OPEN = false; // W1.5c: หนี้ปิด (ก่อนหน้า true)
const V5_DEBT_MEASURED = 149_948; const V5_DEBT_CAP = V5_DEBT_MEASURED + 1_024;
const V5_CTL: Record<string, number> = { "P1.th": 128_304, "P3.th": 128_284, "P3.en": 128_284 }; // ค่าหลังรับ a ของตัวควบคุมตัวตัดสิน (ไฟล์จริงอ่านตอนรัน)
const v5Verdict = (got: Record<string, number>, base: Record<string, number>): { res: "PASS" | "KNOWNRED" | "FAIL"; why: string } => {
  const p1 = got["P1.th"] ?? NaN; if (!(p1 > 0 && Math.abs(p1 - (base["P1.th"] ?? NaN)) <= 6144)) return { res: "FAIL", why: `ตัวควบคุม P1.th ${p1} (ค่าตั้งต้น ${base["P1.th"]})` };
  const rows = ["P3.th", "P3.en"].map((k) => ({ k, js: got[k] ?? NaN, lim: (base[k] ?? NaN) + 6144 }));
  const zero = rows.filter((r) => !(r.js > 0)); if (zero.length) return { res: "FAIL", why: `วัดไม่ได้ ${fmt(zero)}` };
  const over = rows.filter((r) => r.js > r.lim); if (!over.length) return { res: "PASS", why: "" };
  const desc = over.map((r) => `${r.k}: JS ${r.js} B > ${r.lim - 6144} + 6144 = ${r.lim} (เพิ่ม ${r.js - r.lim + 6144} B · เกิน ${r.js - r.lim} B)`).join(" · ");
  // W1.5c รอบ 1 (ผู้เขียนข้อสอบ · คำสั่งผู้คุม): หนี้ W15-V5-CHAIN ปิดแล้ว ⇒ ไม่มีช่องผ่อน KNOWNRED อีก — เกินเพดานใดก็ FAIL
  if (V5_DEBT_OPEN && over.every((r) => r.js <= V5_DEBT_CAP)) return { res: "KNOWNRED", why: `หนี้ W15-V5-CHAIN (มติรอบ 13 · ต้นเหตุสาย import ฝั่งเซิร์ฟเวอร์ · ปิดใน W1.5c): ${desc} · เพดานหนี้ ${V5_DEBT_CAP}` };
  return { res: "FAIL", why: `${desc} — เกินเพดานหนี้ W15-V5-CHAIN ${V5_DEBT_CAP} (หนี้โต)` };
};

let exitCode = 1;
const holdIdsAll: string[] = [];
let seedActiveBefore = -1;
try {
  try { const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id); if (stale.length) await cleanupTenants(stale); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }
  try { seedActiveBefore = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripHold" WHERE "tenantId" = $1 AND status = 'ACTIVE'`, [FX.SHOP_DIVE.tenant.id]))[0]?.n ?? -1; } catch { /* */ }
  const PUBI = await tryImport("@/lib/platform/trips-public");
  const PCI = await tryImport("@/lib/platform/trips-public-core");
  const BSI = await tryImport("@/lib/platform/trips-book");
  const BCI = await tryImport("@/lib/platform/trips-book-core");
  const SETI = await tryImport("@/lib/core/settings");
  const TRI = await tryImport("@/lib/modules/trips");
  const I18N = await tryImport("@/components/book/book-i18n");
  const pfn = (m: { mod: Rec | null; err: string }, n: string): AnyFn => { const f = m.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`ไม่มี ${n} (${m.err.slice(0, 100)})`); return f as AnyFn; };
  /** ฟังก์ชันของใบ b — ไม่มี ⇒ NOTBUILT */
  const bfn = (m: { mod: Rec | null; err: string }, n: string): AnyFn => { const f = m.mod?.[n]; built(typeof f === "function", `ยังไม่มี ${n}`); return f as AnyFn; };
  const bookClientKey = (ip: string) => pfn(PUBI, "bookClientKey")(ip) as string;
  /** งาน b เริ่มแล้วหรือยัง (ข้อหนี้: ยังไม่เริ่ม ⇒ NOTBUILT · เริ่มแล้วยังไม่แก้ ⇒ FAIL) */
  const bStarted = existsSync(join(ROOT, LIVE_FILE)) || existsSync(join(ROOT, ROUTE_FILE)) || typeof PUBI.mod?.loadBookLive === "function";
  const debt = (fixed: boolean, why: string) => { if (!fixed) throw bStarted ? new AssertFail(why) : new NotBuilt(why); };
  const tcall = async (name: string, ...a: unknown[]): Promise<Rec> => { const f = TRI.mod?.[name]; if (typeof f !== "function") return { ok: "NOFN" }; try { return asRec(await (f as AnyFn)(...a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; } };

  // ── ร้านชั่วคราว A: หน่วย TRIPS · สินค้า L (สด · เดือน M) · V (V6 · ชุดเดียวกับ w1.5a) · X (ซ่อน) · T (เดือนกรกฎาคม · เขตเวลา DST) · Z (ไม่มีรอบ) · ร้าน B (สินค้าของร้านอื่น) ──
  const tA = rid("t"), uA = rid("u"), owner = rid("uo"), SA = `${SLUG}${STAMP}`;
  const tB = rid("tb"), uB = rid("ub"), SB = `${SLUG}b-${STAMP}`;
  const PRD: Record<string, { id: string; slug: string; opt: string; pt: Record<string, string>; tenantId: string; unitId: string }> = {};
  const DEP: Record<string, string> = {};
  const todayShop = ymdBkk(Date.now());
  const M = ymdBkk(Date.now() + 45 * DAY).slice(0, 7);
  const DL = (n: number) => `${M}-${String(n).padStart(2, "0")}`;
  /** รอบ 1: วันของรอบในเดือนปัจจุบัน (P2 ไม่มีพารามิเตอร์แสดงเดือนนี้ — ไม่มีรอบในเดือนนี้ ⇒ ไม่มี vm.selected ⇒ ไม่มีตัวเกาะ ตามใบ) · ข้ามเดือน ⇒ null (P2 ตรวจแบบไม่มีตัวเกาะ) */
  const DNOW = ((d) => (d.slice(0, 7) === todayShop.slice(0, 7) ? d : null))(ymdBkk(Date.now() + 2 * DAY));
  const DST_DATE = (() => { for (let k = 30; k < 400; k++) { const d = ymdBkk(Date.now() + k * DAY); if (d.slice(5, 7) === "07") return d; } return ymdBkk(Date.now() + 200 * DAY); })();
  let setupErr = "";
  const mkProd = async (key: string, tenantId = tA, unitId = uA, status = "ACTIVE") => {
    const id = rid(`p${key}`), opt = rid(`o${key}`), slug = `w15bqc-${key.toLowerCase()}-${STAMP}`;
    await insertRow("TripProduct", { id, tenantId, unitId, slug, productType: "TOUR", sourceKind: "OWN", status, title: JSON.stringify({ th: `${R.name} ${key}`, en: `Racha test ${key}` }), body: JSON.stringify({ summary: { th: `สรุป ${key}`, en: `Summary ${key}` } }), currency: "THB", deepDive: false, crossBorder: false, publishedAt: status === "ACTIVE" ? new Date("2026-01-01T00:00:00Z") : null, updatedAt: new Date() });
    await insertRow("TripOption", { id: opt, tenantId, unitId, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม", en: "Join-in" }), durationMin: 510, sortOrder: 1, active: true, updatedAt: new Date() });
    const pt: Record<string, string> = {};
    for (const [i, code] of ["ADULT", "CHILD", "INFANT"].entries()) pt[code] = await insertRow("TripPaxType", { id: rid(`pt${code}`), tenantId, unitId, productId: id, code, label: JSON.stringify({ th: code === "ADULT" ? "ผู้ใหญ่" : code === "CHILD" ? "เด็ก" : "ทารก", en: code === "ADULT" ? "Adult" : code === "CHILD" ? "Child" : "Infant" }), ageMin: code === "CHILD" ? R.childAge.min : code === "ADULT" ? 12 : null, ageMax: code === "CHILD" ? R.childAge.max : code === "INFANT" ? 3 : null, countsCapacity: code !== "INFANT", active: true, sortOrder: i, updatedAt: new Date() });
    await insertRow("TripExtra", { id: rid("xpark"), tenantId, unitId, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: PA, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), paxPrices: JSON.stringify({ ADULT: PA, CHILD: PC_ }), active: true, sortOrder: 0, updatedAt: new Date() });
    for (const [code, amount] of [["ADULT", AD], ["CHILD", CH], ["INFANT", 0]] as const) await insertRow("TripPrice", { id: rid("pr"), tenantId, unitId, productId: id, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amount, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PRD[key] = { id, slug, opt, pt, tenantId, unitId };
  };
  const mkDep = async (key: string, date: string, hm = "08:00", o: { sold?: number; capacity?: number; status?: string; opt?: string } = {}) => {
    const p = PRD[key]!; const startsAt = BKK(date, hm);
    return insertRow("TripDeparture", { id: rid("d"), tenantId: p.tenantId, unitId: p.unitId, productId: p.id, optionId: o.opt ?? p.opt, scheduleId: null, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 8.5 * 3_600_000), status: o.status ?? "OPEN", capacity: o.capacity ?? 30, sold: o.sold ?? 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: new Date(), ...(o.status === "CANCELLED" ? { cancelledAt: new Date(), cancelReason: "qc w1.5b" } : {}) });
  };
  try {
    await insertRow("Tenant", { id: tA, name: "ทดสอบ W1.5b", slug: SA, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(tA);
    await insertRow("BusinessUnit", { id: uA, tenantId: tA, type: "TRIPS", status: "ACTIVE", name: "หน่วยทดสอบ", slug: `${SLUG}u-${STAMP}`, settings: JSON.stringify({}), updatedAt: new Date() });
    await insertRow("User", { id: owner, email: `${EMAIL_PREFIX}o-${STAMP}@shark.local`, name: "ผู้ทดสอบ", updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: owner, tenantId: tA, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: "{}", acceptedAt: new Date(), updatedAt: new Date() });
    await insertRow("PaymentProfile", { id: rid("pp"), tenantId: tA, promptpayId: "0812345678", displayName: `ร้าน W15b ${STAMP}`, updatedAt: new Date() });
    await mkProd("V"); await mkDep("V", V6_DATE); await mkDep("V", V6_DATE, "13:00"); await mkDep("V", "2027-03-21");
    await mkProd("L");
    DEP.L10a = await mkDep("L", DL(10), "08:00", { capacity: 8 }); DEP.L10b = await mkDep("L", DL(10), "13:00", { capacity: 8 }); DEP.L11 = await mkDep("L", DL(11), "08:00", { capacity: 8 }); if (DNOW) DEP.Lnow = await mkDep("L", DNOW, "08:00", { capacity: 8 });
    DEP.L12 = await mkDep("L", DL(12), "08:00", { capacity: 8, status: "CANCELLED" }); DEP.L13 = await mkDep("L", DL(13), "08:00", { capacity: 8, status: "CLOSED" }); DEP.L15 = await mkDep("L", DL(15), "08:00", { capacity: 8, sold: 7 });
    DEP.L16a = await mkDep("L", DL(16), "08:00", { capacity: 8 }); DEP.L16b = await mkDep("L", DL(16), "13:00", { capacity: 8 }); // รอบ 1: H-4 D (ปิดรับรอบหนึ่ง วันยังมีรอบอื่นขายได้)
    await insertRow("TripExtra", { id: rid("xeq"), tenantId: tA, unitId: uA, productId: PRD.L!.id, kind: "EQUIPMENT", basis: "PER_BOOKING", mandatory: false, priceMinor: 50_000, currency: "THB", commissionable: false, discountable: false, passThrough: false, taxKind: "NONE", name: JSON.stringify({ th: "เช่าอุปกรณ์", en: "Gear rental" }), active: true, sortOrder: 1, updatedAt: new Date() }); // รอบ 1: ตัวเลือกเสริมที่ติ๊กได้ (H-4 C · ค่าที่ติ๊กคงอยู่)
    await mkProd("X", tA, uA, "DRAFT"); await mkDep("X", DL(10));
    await mkProd("T"); DEP.T = await mkDep("T", DST_DATE, "08:00", { capacity: 8 });
    await mkProd("Z");
    // รอบ 2 (N2 · N3): ตัวเลือกที่สองของสินค้า + รอบเวลาเดียวกันต่างตัวเลือก (unique คือ productId+optionId+startsAt) — ชื่อตัวเลือกที่แปลแล้วชนกัน ⇒ token ของคู่นั้น = null (slotTokensOfDay)
    const mkOpt = async (key: string, name: Rec) => { const p = PRD[key]!; return insertRow("TripOption", { id: rid(`o2${key}`), tenantId: p.tenantId, unitId: p.unitId, productId: p.id, name: JSON.stringify(name), durationMin: 510, sortOrder: 2, active: true, updatedAt: new Date() }); };
    await mkProd("N"); const oN = await mkOpt("N", { th: "ร่วมกลุ่มบ่าย", en: "Join-in" }); // N: ชื่อชนเฉพาะภาษาอังกฤษ (รอบ 13:00 สองตัวเลือก) · รอบ 08:00 ไม่ชน ⇒ หน้า en มีตัวเกาะ แต่ข้อเท็จจริง th ≠ en
    DEP.N08 = await mkDep("N", DL(10), "08:00"); DEP.N13a = await mkDep("N", DL(10), "13:00"); DEP.N13b = await mkDep("N", DL(10), "13:00", { opt: oN });
    await mkProd("G"); const oG = await mkOpt("G", { th: "ส่วนตัว", en: "Private" }); // G: ชื่อต่างกันทั้งสองภาษา (ไม่ชน) ⇒ th = en
    DEP.G08a = await mkDep("G", DL(10), "08:00"); DEP.G08b = await mkDep("G", DL(10), "08:00", { opt: oG });
    await mkProd("D"); const oD = await mkOpt("D", { th: "ร่วมกลุ่ม", en: "Join-in" }); // D: ชื่อซ้ำทั้งสองภาษา ⇒ รอบ 08:00 สองรอบไม่มี token · รอบ 13:00 มี (ตัวควบคุม)
    DEP.D08a = await mkDep("D", DL(10), "08:00"); DEP.D08b = await mkDep("D", DL(10), "08:00", { opt: oD }); DEP.D13 = await mkDep("D", DL(10), "13:00");
    const r = asRec(await pfn(SETI, "setSettings")({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: owner }, { tenantId: tA }, [
      { key: "trips.public.bookingEnabled", scope: "UNIT", scopeId: uA, value: true },
      { key: "trips.public.unpaidHoldMaxPct", scope: "UNIT", scopeId: uA, value: 100 },
      { key: "trips.public.shopContact", scope: "UNIT", scopeId: uA, value: { phone: "076-000-515", line: "@w15bqc", address: "15 ถนนทดสอบ ภูเก็ต" } }], { ackLegalWarn: true })) ?? {};
    if (r.ok !== true) throw new Error(`setSettings: ${fmt(r)}`);
    await insertRow("Tenant", { id: tB, name: "ร้านอื่น W1.5b", slug: SB, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(tB);
    await insertRow("BusinessUnit", { id: uB, tenantId: tB, type: "TRIPS", status: "ACTIVE", name: "หน่วยร้านอื่น", slug: `${SLUG}ub-${STAMP}`, settings: JSON.stringify({}), updatedAt: new Date() });
    await mkProd("B", tB, uB); await mkDep("B", DL(10));
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needFx = () => ok(!setupErr && PRD.L && PRD.V && PRD.T && PRD.B, `ไม่มีร้านทดสอบ (${setupErr || "ยังไม่ตั้ง"})`);
  const tok = (depId: string) => pfn(PUBI, "bookSlotToken")(tA, depId) as string;
  const openProduct = (slug: string, query: Rec, now?: Date) => pfn(PUBI, "openBookProduct")({ shop: SA, productSlug: slug, query, acceptLanguage: "th", clientKey: bookClientKey(nextIp()), countView: false }, now ? { now } : undefined) as Promise<Rec>;
  const live = (query: Rec, o: { shop?: string; slug?: string; ck?: string | null; now?: Date } = {}) => bfn(PUBI, "loadBookLive")({ shop: o.shop ?? SA, productSlug: o.slug ?? PRD.L?.slug, query, clientKey: o.ck === undefined ? bookClientKey(nextIp()) : o.ck }, o.now ? { now: o.now } : undefined) as Promise<Rec>;
  const refL = () => ({ tenantId: tA, productId: PRD.L!.id });
  /** ถือที่จริงผ่าน quoteTrips → holdTrips (PUBLIC · เครื่องละ clientKey) ⇒ holdIds */
  const holdSeats = async (depKey: string, qty: number): Promise<string[]> => {
    const p = PRD[depKey.startsWith("T") ? "T" : "L"]!;
    const ctx = { tenantId: tA, unitId: uA, channel: "WEB", actor: { kind: "PUBLIC", clientKey: `pc_${hex(20)}` }, now: new Date() };
    const line = { productKind: "TRIP", unitId: uA, productId: p.id, slotId: DEP[depKey], optionId: p.opt, pax: [{ paxTypeId: p.pt.ADULT, qty }] };
    const qt = await tcall("quoteTrips", ctx, { lines: [line] }); ok(qt.ok === true, `quoteTrips ${depKey}×${qty}: ${fmt(qt)}`);
    const qv = asRec(qt.value) ?? {};
    const h = await tcall("holdTrips", ctx, { quote: { lines: [line] }, quoteId: qv.quoteId, quoteExpiresAt: qv.expiresAt, idempotencyKey: `w15bq_${hex(6)}`, basketToken: randomBytes(32).toString("base64url") });
    ok(h.ok === true, `holdTrips ${depKey}×${qty}: ${fmt(h)}`);
    const ids = ((asRec(h.value)?.holdIds as unknown[]) ?? []).map(String); holdIdsAll.push(...ids); return ids;
  };
  /** รอบ 5: ถือที่ของรอบ L ใดก็ได้ (id) — แบบ holdSeats */
  const holdSeatsOn = async (depId: string, qty: number): Promise<string[]> => { const key = `x${depId}`; DEP[key] = depId; try { return await holdSeats(key, qty); } finally { delete DEP[key]; } };
  const releaseAll = async (ids: string[]) => {
    for (const holdId of ids) {
      const r = await tcall("releaseHold", { tenantId: tA, unitId: uA, channel: "COUNTER", actor: { kind: "STAFF", userId: owner }, now: new Date() }, { holdId, reason: "qc w1.5b" });
      ok(r.ok === true, `releaseHold: ${fmt(r)}`); const i = holdIdsAll.indexOf(holdId); if (i >= 0) holdIdsAll.splice(i, 1);
    }
  };
  const cellOf = (vm: Rec | null, date: string) => ((vm?.weeks as (Rec | null)[][] | undefined) ?? []).flat().find((c) => c?.date === date) ?? null;
  const slotsOf = (vm: Rec | null) => ((asRec(vm?.selected)?.slots as Rec[] | undefined) ?? []);

  // ═══════════════ PC ตัวควบคุม ═══════════════
  console.log("\n── PC: ตัวควบคุม ──");
  await st("PC-0", "[pure] ตัวช่วยของข้อสอบ: ตัวแยก props ของตัวเกาะจาก RSC payload (หนีอักขระ) อ่าน href/sig/departAtMs/goneHrefs ได้ · ตัวจับคำสั่งเขียน · ตัวจับ \"1 seats\" · HMAC ตามใบ (เทียบ createHmac ตรง)", () => {
    const payload = JSON.stringify(JSON.stringify(["$", "$L1", null, { href: "/book/s/t/p/live?m=2027-01&d=2027-01-10", sig: "abcdefghijABCDEFGHIJ_-", departAtMs: 1798000000000, goneHrefs: { FULL: "/book/s/t/p?m=2027-01&d=2027-01-10&e=SOLD_OUT", PAST: "/book/s/t/p?m=2027-01" } }])).slice(1, -1);
    const lp = liveProps(`<script>self.__next_f.push([1,"${payload}"])</script>`);
    eq([lp.hrefs, lp.sigs, lp.departs, asRec(lp.gone)?.FULL, lp.goneN], [["/book/s/t/p/live?m=2027-01&d=2027-01-10"], ["abcdefghijABCDEFGHIJ_-"], [1798000000000], "/book/s/t/p?m=2027-01&d=2027-01-10&e=SOLD_OUT", 1], "liveProps");
    eq([isWriteSql(`INSERT INTO "ChatRateBucket"`), isWriteSql(`WITH rb AS (INSERT INTO "ChatRateBucket" (x) VALUES (1) ON CONFLICT DO UPDATE SET x=1 RETURNING 1) SELECT 1`), isWriteSql(`SELECT "id" FROM "TripProduct"`), isWriteSql(`WITH a AS (SELECT 1) SELECT * FROM a`)], [true, true, false, false], "isWriteSql");
    eq([/\b1 seats\b/i.test("Only 1 seats left"), /\b1 seats\b/i.test("11 seats left"), /\b1 seats\b/i.test("1 seat left")], [true, false, false], "ตัวจับ 1 seats");
    const want = createHmac("sha256", "k".repeat(32)).update("trips.book.live.v1:t:p:F").digest("base64url").slice(0, 22); ok(SIG_RE.test(want), `HMAC ตัวอย่างไม่ตรงรูป ${want}`);
    // รอบ 1: ตัวแยก props ทั้งก้อน + ตัวตรวจรูป (ตัวควบคุม: รูปถูก ⇒ [] · ขาด/เกินคีย์ · gone ขาด PAST · text ไม่มี gone ⇒ จับได้)
    const gh = { FULL: "/book/s/t/p?e=SOLD_OUT", CLOSED: "/book/s/t/p?d=1", NOT_RUNNING: "/book/s/t/p?d=1", PAST: "/book/s/t/p?m=1" };
    const tx = { updated: "u", changed: "c", refresh: "r", alternatives: "a", gone: { FULL: "f", CLOSED: "c", NOT_RUNNING: "n", PAST: "p" }, switched: "s", was: { FULL: "wf", CLOSED: "wc", NOT_RUNNING: "wn", PAST: "wp", CHANGED: "wx" } }; // รอบ 5: + switched/was (มติรอบ 15)
    const good = { href: "/book/s/t/p/live?m=2027-01", sig: "abcdefghijABCDEFGHIJ_-", time: "08:00–16:30", departAtMs: 1798000000000, goneHrefs: gh, text: tx };
    const wrap = (o: object) => `<script>self.__next_f.push([1,"${JSON.stringify(`1a:["$","$L2",null,${JSON.stringify(o)}]`).slice(1, -1)}"])</script>`;
    const ip = islandProps(wrap(good)); eq([ip.length, ip[0] && islandShapeBad(ip[0])], [1, []], "islandProps รูปถูก");
    const badOnes = [{ ...good, extra: 1 }, { ...good, goneHrefs: { ...gh, PAST: undefined } }, { ...good, text: { ...tx, gone: undefined } }, (({ sig: _s, ...r }) => r)(good), (({ time: _t, ...r }) => r)(good), { ...good, text: { ...tx, was: { ...tx.was, FULL: undefined } } }].map((o) => islandShapeBad(islandProps(wrap(o))[0] ?? {}).length > 0);
    eq(badOnes, [true, true, true, true, true, true], "ตัวตรวจรูป props จับรูปผิด");
  });
  await st("PC-1", "ℹ️ scope: [code] ขอบเขต: ฐานของ b = A_ACCEPTED (บรรพบุรุษของ HEAD) หรือ merge-base(HEAD, session/trips) เมื่อ a รวมแล้ว · ตาราง W15B_FILES ของตัวช่วยเลน = SCOPE_B · ตัวควบคุมของตัวช่วยเลนผ่าน · ตัวช่วยเลนไม่รับไฟล์นอกตาราง/ไฟล์ §2.5", () => scopeInfo("PC-1", () => {
    ok(git(["rev-parse", "--verify", `${A_ACCEPTED}^{commit}`]).trim(), `ไม่มี ${A_ACCEPTED}`);
    ok(execOk(["merge-base", "--is-ancestor", A_ACCEPTED, "HEAD"]), `${A_ACCEPTED} ไม่ใช่บรรพบุรุษของ HEAD`);
    eq(W15B_FILES.map(([f, d, a]) => `${f}|${d}|${a}`).sort(), SCOPE_B.map(([f, d, a]) => `${f}|${d}|${a}`).sort(), "ตาราง W15B_FILES");
    ok(W15A_FILES.length === 10, "ตาราง W15A_FILES ถูกแก้");
    ok(w15ControlOk(ROOT), "ตัวควบคุมของตัวช่วยเลน W1.5 ไม่ผ่าน");
    eq([fromW15Lane(ROOT, "src/lib/platform/trips-book.ts"), fromW15Lane(ROOT, BK + "BookReservation.tsx"), fromW15Lane(ROOT, "src/app/globals.css"), fromW15Lane(ROOT, "scripts/qc-trips-w1.5b.mts")], [false, false, false, true], "fromW15Lane");
  }));
  await st("PC-2", "[db] ฟิกซ์เจอร์ทำได้ทุกสภาพบนโค้ดวันนี้ (openBookProduct · dayCellOf เดิม): วัน 10 OPEN 2 รอบ · 11 OPEN · 12 NOT_RUNNING · 13 CLOSED · 14 NONE · 15 LOW 1 ที่ · นาฬิกาหลังวัน 10 ⇒ PAST · ถือจริง 4 ที่ (holdTrips) ⇒ รอบ 08:00 เหลือ 4 LOW · ถือเพิ่ม 4 ⇒ รอบเต็ม/วันยัง OPEN (13:00) · ปล่อย (releaseHold) ⇒ กลับ OPEN 8 · สินค้าซ่อน/ของร้านอื่น ⇒ NOT_FOUND · token รอบ = bookSlotToken", async () => {
    needFx();
    const v = await openProduct(PRD.L!.slug, { m: M, d: DL(10) }); ok(v.ok === true, `openBookProduct: ${fmt(v)}`); const vm = asRec(v.vm);
    eq([10, 11, 12, 13, 14, 15].map((n) => cellOf(vm, DL(n))?.state), ["OPEN", "OPEN", "NOT_RUNNING", "CLOSED", "NONE", "LOW"], "สภาพวัน");
    eq(slotsOf(vm).map((s) => [s.state, s.left, s.token === tok(DEP.L10a!) || s.token === tok(DEP.L10b!)]), [["OPEN", 8, true], ["OPEN", 8, true]], "รอบวัน 10");
    const past = await openProduct(PRD.L!.slug, { m: M, d: DL(10) }, BKK(DL(11), "12:00")); eq(cellOf(asRec(past.vm), DL(10))?.state, "PAST", "นาฬิกาหลังวัน 10");
    const h1 = await holdSeats("L10a", 4);
    const a = asRec((await openProduct(PRD.L!.slug, { m: M, d: DL(10) })).vm); eq(slotsOf(a).map((s) => [s.state, s.left]), [["LOW", 4], ["OPEN", 8]], "ถือ 4");
    const h2 = await holdSeats("L10a", 4);
    const b = asRec((await openProduct(PRD.L!.slug, { m: M, d: DL(10) })).vm); eq([cellOf(b, DL(10))?.state, slotsOf(b).map((s) => s.state)], ["OPEN", ["FULL", "OPEN"]], "ถือ 8");
    await releaseAll([...h1, ...h2]);
    const c = asRec((await openProduct(PRD.L!.slug, { m: M, d: DL(10) })).vm); eq(slotsOf(c).map((s) => [s.state, s.left]), [["OPEN", 8], ["OPEN", 8]], "ปล่อยแล้ว");
    for (const [what, r] of [["ซ่อน", await openProduct(PRD.X!.slug, {})], ["ร้านอื่น", await openProduct(PRD.B!.slug, {})]] as const) eq([r.ok, r.code], [false, "NOT_FOUND"], what);
  });
  await st("PC-3", "[code] ตัวควบคุม V8 ตัวตัดรุ่น 4 (มติรอบ 6 หนี้ · ใช้ร่วม qc-trips-w1.5a PC-6): ตัวตัดรุ่น 4 บน HTML สังเคราะห์ (ไม่ขึ้นกับอายุค่าตั้งต้น) · ย้ายวันนี้ +1/+30/+60 (ข้ามเดือน/ปี) ⇒ เท่า · ปี/เดือนค้าง ⇒ ต่าง · ปี/เดือน/วันที่อื่นไม่ถูกตัด · แก้ตัวอักษรอื่น 1 ตัว ⇒ ต่าง", () => {
    // ล้างข้อขอบเขต 8 ธ.ค. 2569: หน้า /app สังเคราะห์ (trips-w15-v8 v8SyntheticPage) แทน HTML ดิบรอบ 0 + ค่าตั้งต้น — ไม่ขึ้นกับอายุค่าตั้งต้น (ค่าตั้งต้นใช้เฉพาะ H-9 ที่มี --base)
    ok(V8_NORM === 4, `ตัวตัดรุ่น ${V8_NORM} (ต้อง 4)`);
    const t0 = "2026-12-02"; const bid = "qcSynthBuildApp"; const raw = v8SyntheticPage({ name: "app", locale: "th", buildId: bid, today: t0 });
    eq(todayHits(raw, t0), { label: 1, key: 1, ym: 1 }, "หน้าสังเคราะห์มีวันนี้ครบ 1/1/1");
    const r = v8TodayControls(raw, bid, t0, sha(normV8(raw, bid, t0))); ok(r.bad.length === 0, r.bad.slice(0, 4).join(" · "));
    for (const [name, locale] of [["home", "th"], ["login", "th"], ["portal", "en"]] as const) { const rw = v8SyntheticPage({ name, locale, buildId: "qcSynthB9" }); if (sha(normV8(rw, "qcSynthB9", null)) !== sha(normV8(rw.split("qcSynthB9").join("qcSynthB8"), "qcSynthB8", null))) throw new AssertFail(`${name}: buildId อื่น ⇒ sha ต่าง (ตัวตัดไม่พอ)`); if (sha(normV8(rw, "qcSynthB9", null)) === sha(normV8(rw.replace("ย่อหน้า 7", "ย่อหน้า 8"), "qcSynthB9", null))) throw new AssertFail(`${name}: แก้เนื้อหา ⇒ sha เท่า`); }
  });
  await st("PC-4", "[http] เซิร์ฟเวอร์ตอบ: หน้าสินค้า L ของร้านชั่วคราว 200 มีปฏิทิน + รอบวัน 10 (ตัวควบคุมของ H)", async () => {
    needBase(); needFx();
    const g = await get(`/book/${SA}/t/${PRD.L!.slug}?m=${M}&d=${DL(10)}`); const f = await liveDom(g.html);
    eq([g.status, f.slots], [200, ["OPEN", "OPEN"]], "หน้า L");
  });
  groupLine("PC");

  // ═══════════════ S ขอบเขต · ซอร์ส ═══════════════
  console.log("\n── S: ขอบเขต · ซอร์ส ──");
  const BBASE = (() => { const mb = git(["merge-base", "HEAD", "session/trips"]).trim(); return execOk(["merge-base", "--is-ancestor", A_ACCEPTED, "session/trips"]) ? mb : execOk(["merge-base", "--is-ancestor", A_ACCEPTED, "HEAD"]) ? A_ACCEPTED : ""; })();
  const lit = (p: string) => `:(literal)${p}`;
  const sameAsSession = (f: string) => git(["diff", "--name-only", "session/trips", "--", lit(f)]).trim() === "" && git(["ls-files", "--others", "--exclude-standard", "--", lit(f)]).trim() === "";
  const ORACLE_B = new Set(W15_ORACLE.filter((f) => f !== "scripts/probe-trips-book.mts")); // โพรบอยู่ในตาราง b (−0/+80) ⇒ นับงบ
  const changedVsB = (): string[] => [...new Set([...git(["diff", "--name-only", BBASE]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard"]).split("\n")].filter(Boolean))]
    .filter((f) => !f.startsWith("scratchpad/") && !f.startsWith("ledger/") && !ORACLE_B.has(f) && !(sameAsSession(f) && !SCOPE_B.some(([x]) => x === f)) && !fromMainMerge(ROOT, f));
  const numstat = (f: string) => { const untracked = git(["ls-files", "--others", "--exclude-standard", "--", lit(f)]).trim(); if (untracked) return { a: read(f).split("\n").length - (read(f).endsWith("\n") ? 1 : 0), d: 0 }; const l = git(["diff", "--numstat", BBASE, "--", lit(f)]).trim(); const [a, d] = l ? l.split("\t").map(Number) : [0, 0]; return { a: a ?? 0, d: d ?? 0 }; };
  const src = (f: string) => stripComments(read(f));
  const verdict = (ch: string[], ns: (f: string) => { a: number; d: number }) => ({ out: ch.filter((f) => !SCOPE_B.some(([x]) => x === f)),
    over: SCOPE_B.filter(([f]) => ch.includes(f)).map(([f, md, ma]) => ({ f, ...ns(f), md, ma })).filter((x) => x.d > x.md || x.a > x.ma).map((x) => `${x.f} +${x.a}/−${x.d} (ได้ +${x.ma}/−${x.md})`) });
  await st("S-1", "[code] ขอบเขต §2.3 (+ หนี้มติรอบ 7 ★) เทียบฐานของ b (A_ACCEPTED จนกว่า a รวม · แล้ว merge-base) — ไฟล์ของ a ที่ยังไม่รวมไม่นับเป็นงาน b · แตะเฉพาะตาราง ตามงบ −/+ (ไฟล์ใหม่นับทั้งไฟล์) · ไม่มีไฟล์ใหม่นอกตาราง (ตัวควบคุม: นอกตาราง/เกินงบ ⇒ จับได้)", async () => {
    await scopeInfo("S-1", () => {
    ok(BBASE, "ไม่มีฐานของ b");
    const c1 = verdict(["src/lib/platform/trips-book.ts", "src/lib/platform/trips-public.ts"], () => ({ a: 106, d: 0 })) /* รอบ 2: งบ trips-public +90 (มติรอบ 10) · รอบ 4: +105 (มติรอบ 14) */, c2 = verdict([LIVE_FILE], () => ({ a: 150, d: 0 }));
    eq([c1.out, c1.over.length, c2.out, c2.over], [["src/lib/platform/trips-book.ts"], 1, [], []], "ตัวควบคุมตัวตัดสิน");
    // ผู้เขียนข้อสอบ W1.5b รอบ 1 (มติรอบ 9 งบ): ทุกแถวของ SCOPE_B — พอดีงบผ่าน · เกิน + หรือ − หนึ่งบรรทัดแดง
    const edge = SCOPE_B.map(([f, md, ma]) => [verdict([f], () => ({ a: ma, d: md })).over.length, verdict([f], () => ({ a: ma + 1, d: md })).over.length, verdict([f], () => ({ a: ma, d: md + 1 })).over.length]);
    eq(edge, SCOPE_B.map(() => [0, 1, 1]), "ตัวควบคุมขอบงบทุกแถว");
    const ch = changedVsB(); const v = verdict(ch, numstat);
    const aStill = W15A_FILES.map(([f]) => f).filter((f) => !SCOPE_B.some(([x]) => x === f) && ch.includes(f));
    // รอบ 4 (TRIPS-PROCESS-LEAN · เจ้าของอนุมัติ): งบบรรทัด/ขอบเขต = ข้อมูลพิมพ์ ไม่ใช่ด่าน (ตัวควบคุมตัวตัดสินข้างบนยังต้องผ่าน)
    console.log(`  ℹ️ S-1 (ข้อมูล · ไม่ใช่ด่าน): นอกตาราง ${fmt(v.out.slice(0, 8))}${aStill.length ? ` (ไฟล์ของ a ที่ b แตะ ${fmt(aStill)})` : ""} · เกินงบ ${fmt(v.over)} · ${SCOPE_B.filter(([f]) => ch.includes(f)).map(([f]) => { const n = numstat(f); return `${f.replace(/^.*\//, "")} +${n.a}/−${n.d}`; }).join(" · ")}`);
    });
    // ล้างข้อขอบเขต 8 ธ.ค. 2569: ส่วนที่ยังเป็นด่าน = สภาพปัจจุบัน (งาน b มีไฟล์อยู่จริง) ไม่ขึ้นกับ diff
    built(existsSync(join(ROOT, LIVE_FILE)) || existsSync(join(ROOT, ROUTE_FILE)), "ยังไม่มีงาน b (ไม่มี BookLive.tsx / live/route.ts)");
  });
  await st("S-2", "ℹ️ scope: [code] §2.5 ห้ามแตะ (a และ b) เทียบฐานของ b: prisma core branding modules/trips trips-book*/self* actions.ts next.config globals.css i18n package/lockfile BookReservation/Self/Prices/Full proxy.ts layout.tsx ข้อสอบ/seed/fixture เดิม (ตัวควบคุม: รูปแบบจับตัวอย่างได้)", () => scopeInfo("S-2", () => {
    eq(["prisma/schema/x.prisma", "src/lib/platform/trips-book.ts", "src/app/book/[shop]/actions.ts", "src/components/book/BookFull.tsx", "src/proxy.ts", "scripts/qc-trips-w1.4.mts", "src/components/book/BookLive.tsx"].map((f) => FORBIDDEN.some((re) => re.test(f))), [true, true, true, true, true, true, false], "ตัวควบคุมรูปแบบ");
    ok(BBASE, "ไม่มีฐานของ b");
    const hit = [...new Set([...git(["diff", "--name-only", BBASE]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard"]).split("\n")].filter(Boolean))].filter((f) => FORBIDDEN.some((re) => re.test(f)) && !ORACLE_B.has(f) && !sameAsSession(f) && !fromMainMerge(ROOT, f));
    ok(hit.length === 0, `แตะไฟล์ห้ามแตะ: ${fmt(hit)}`);
  }));
  await st("S-3", "[code] กฎแทน §4.3 (ทั้งโฟลเดอร์ book): ไม่มี next/link · router.push( · router.replace( · ไม่มี loading/error ใต้ src/app/book · route ใต้ src/app/book มีเฉพาะ path ตรงตัว " + ROUTE_FILE + " · fetch( / new Date( / Date.now( ในไฟล์ book อื่นนอก BookLive.tsx ไม่มีเพิ่ม (ตัวควบคุม: ตัวจับจับตัวอย่างได้)", async () => {
    const BAD = /from\s+["']next\/link["']|router\.(push|replace)\s*\(/;
    eq([BAD.test(`import Link from "next/link"`), BAD.test("router.push(x)"), BAD.test("router.refresh()")], [true, true, false], "ตัวควบคุม");
    const files = [...walk("src/components/book"), ...walk("src/app/book")];
    const bad = files.filter((f) => BAD.test(src(f)));
    const special = listAll("src/app/book").filter((f) => /\/(loading|error)\.(t|j)sx?$/.test(f));
    const routes = listAll("src/app/book").filter((f) => /\/route\.(t|j)sx?$/.test(f) && f !== ROUTE_FILE);
    ok(!bad.length && !special.length && !routes.length, `next/link/router.push|replace ${fmt(bad)} · loading/error ${fmt(special)} · route อื่น ${fmt(routes)}`);
    // ล้างข้อขอบเขต 8 ธ.ค. 2569: "นาฬิกา/fetch ใหม่เทียบฐานของ b" ขึ้นกับ diff ⇒ ข้อมูล (ส่วนบนยังเป็นด่าน)
    await scopeInfo("S-3", () => { const clock = files.filter((f) => f !== LIVE_FILE && /\bfetch\(|new Date\(|Date\.now\(/.test(src(f)) && !/new Date\(|Date\.now\(|fetch\(/.test(stripComments(git(["show", `${BBASE || A_ACCEPTED}:${f}`])))); ok(!clock.length, `นาฬิกา/fetch ใหม่ ${fmt(clock)}`); });
  });
  // ผู้เขียนข้อสอบรอบ 3 (มติรอบ 13): "use client" ได้เฉพาะ 2 ไฟล์ของตัวเกาะ (BookLive.tsx + BookLiveRefresh.tsx) — ไฟล์ book อื่นยังเป็นเซิร์ฟเวอร์ล้วน
  const CLIENT_OK = new Set([LIVE_FILE, REFRESH_FILE]);
  const ucBad = (files: string[], text: (f: string) => string) => files.filter((f) => !CLIENT_OK.has(f) && /^\s*["']use client["']/m.test(text(f)));
  await st("S-4", "[code] ไฟล์ book ทุกไฟล์ (รวม BookLive.tsx · BookLiveRefresh.tsx · route.ts): ไม่มี dangerouslySetInnerHTML · BookLive/BookLiveRefresh/route ไม่มี Satang · \"use client\" ได้เฉพาะ BookLive.tsx และ BookLiveRefresh.tsx (มติรอบ 13 · หน้าอื่นยังเป็นเซิร์ฟเวอร์ล้วน) (ตัวควบคุม: ไฟล์ book อื่นที่มี \"use client\" ⇒ จับได้ · สองไฟล์นี้ไม่จับ)", () => {
    const fake: Record<string, string> = { [LIVE_FILE]: '"use client";\n', [REFRESH_FILE]: '"use client";\n', [BK + "BookSelect.tsx"]: '"use client";\nexport const x = 1;', [BK + "BookLiveRefresh2.tsx"]: "  'use client'\n", [BK + "BookFull.tsx"]: "// use client\nexport const y = 1;" };
    eq(ucBad(Object.keys(fake), (f) => fake[f]!), [BK + "BookSelect.tsx", BK + "BookLiveRefresh2.tsx"], "ตัวควบคุม use client");
    const files = [...walk("src/components/book"), ...walk("src/app/book")];
    const dsi = files.filter((f) => /dangerouslySetInnerHTML/.test(src(f)));
    const sat = [LIVE_FILE, REFRESH_FILE, ROUTE_FILE].filter((f) => /Satang/.test(src(f)));
    const uc = ucBad(files, read);
    ok(!dsi.length && !sat.length && !uc.length, `dangerouslySetInnerHTML ${fmt(dsi)} · Satang ${fmt(sat)} · use client ${fmt(uc)}`);
  });
  // W1.5c รอบ 1 (ผู้เขียนข้อสอบ): ทางอ่านของหน้า /book ต้องไม่ลาก barrel ของ trips (สาย import ของหนี้ V5) — ใช้ได้เฉพาะ @/lib/modules/trips/public
  const BARREL_RE = /(?:from\s+|import\s*\(\s*|require\s*\(\s*)["']@\/lib\/modules\/trips["']/;
  await st("S-6", "[code] W1.5c: ไม่มีไฟล์ใต้ src/app/book/** · src/components/book/** · src/lib/platform/trips-{public,book,self}*.ts ที่ import barrel `@/lib/modules/trips` (แบบคงที่ · import() · require) — ใช้ได้เฉพาะ `@/lib/modules/trips/public` (ตัวควบคุม: ตัวจับจับทั้งสามรูป · ไม่จับ /public หรือ /public-catalog · ไม่จับคอมเมนต์)", () => {
    eq([BARREL_RE.test(`import { a } from "@/lib/modules/trips";`), BARREL_RE.test(`const m = await import("@/lib/modules/trips")`), BARREL_RE.test(`require('@/lib/modules/trips')`), BARREL_RE.test(`import { a } from "@/lib/modules/trips/public";`), BARREL_RE.test(`import x from "@/lib/modules/trips/public-catalog"`), BARREL_RE.test(stripComments(`// import { a } from "@/lib/modules/trips";`))],
      [true, true, true, false, false, false], "ตัวควบคุมตัวจับ barrel");
    const files = [...walk("src/app/book"), ...walk("src/components/book"), ...readdirSync(join(ROOT, "src/lib/platform")).filter((n) => /^trips-(public|book|self)[\w.-]*\.ts$/.test(n)).map((n) => `src/lib/platform/${n}`)];
    ok(files.length >= 10 && files.includes("src/lib/platform/trips-public.ts") && files.includes("src/lib/platform/trips-book.ts"), `ตัวควบคุม: รายการไฟล์ ${files.length}`);
    const hits = files.filter((f) => BARREL_RE.test(src(f))); ok(hits.length === 0, `import barrel: ${fmt(hits)}`);
  });
  await st("S-5", "[code] หนี้ 3 ถอนแล้ว (มติรอบ 9): BookFull.tsx ไม่ถูกแตะเทียบฐานของ b (และ A_ACCEPTED) · BookProduct คืนลำดับเดิมในซอร์ส: {vm.full ? <BookFull} → <BookCalendar → <BookLive → <BookSelectPanel … anchor={!vm.full} ภายใน BookSelectAnchor (แบบ W1.4a)", async () => {
    const f = BK + "BookFull.tsx"; ok(existsSync(join(ROOT, f)), "ไม่มี BookFull.tsx"); // ล้างข้อขอบเขต 8 ธ.ค. 2569: สภาพปัจจุบัน (ไฟล์ยังอยู่) = ด่าน · "ไม่ถูกแตะเทียบฐาน" = ข้อมูล
    await scopeInfo("S-5", () => { ok(BBASE, "ไม่มีฐานของ b"); eq([git(["diff", "--name-only", BBASE, "--", lit(f)]).trim(), git(["diff", "--name-only", A_ACCEPTED, "--", lit(f)]).trim(), git(["ls-files", "--", lit(f)]).trim()], ["", "", f], "BookFull.tsx"); });
    const p = src(BK + "BookProduct.tsx"); const i = ["<BookSelectAnchor", "<BookFull", "<BookCalendar", "<BookLive", "<BookSelectPanel", "</BookSelectAnchor>"].map((x) => p.indexOf(x));
    ok(i.every((x, k) => x >= 0 && (k === 0 || x > i[k - 1]!)) && /<BookSelectPanel[^>]*anchor=\{!vm\.full\}/.test(p), `ลำดับในซอร์ส ${fmt(i)}`);
  });
  groupLine("S");

  // ═══════════════ F ฟังก์ชัน §3.1 ═══════════════
  console.log("\n── F: ฟังก์ชัน §3.1 ──");
  await st("F-1", "[pure] ค่าคงที่ใน trips-public-core: BOOK_LIVE_POLL_SEC 60 · IDLE_POLLS 30 · ERROR_STOP 3 · REFRESH_GAP_SEC 120 · MISMATCH_STOP 3 · REVISIT_SEC 15", () => {
    const got = Object.fromEntries(Object.keys(LIVE_CONSTS).map((k) => [k, PCI.mod?.[k]]));
    built(Object.values(got).some((v) => v !== undefined), "ยังไม่มีค่าคงที่ BOOK_LIVE_*");
    eq(got, LIVE_CONSTS, "ค่าคงที่");
  });
  await st("F-2", "[pure] bookLiveHref(shop, slug, { m, d, t }) = /book/<shop>/t/<slug>/live?m=&d=[&t=] · เข้ารหัส path · ลำดับ m d t · t null ⇒ ไม่มี t · ผิดรูป (isBookMonth/isBookYmd/BOOK_SLOT_TOKEN_RE) ⇒ ตัดพารามิเตอร์นั้น · ไม่เหลือ ⇒ ไม่มี ? · รอบ 2 (N2): lang th/en ต่อท้าย · ภาษาอื่นตัดทิ้ง", () => {
    const f = bfn(PCI, "bookLiveHref");
    eq(f("andaman-dive", "racha", { m: "2027-01", d: "2027-01-10", t: "abcdefghijk2" }), "/book/andaman-dive/t/racha/live?m=2027-01&d=2027-01-10&t=abcdefghijk2", "ครบ");
    eq(f("andaman-dive", "racha", { m: "2027-01", d: "2027-01-10", t: null }), "/book/andaman-dive/t/racha/live?m=2027-01&d=2027-01-10", "ไม่มี t");
    eq(f("a b", "x/y", { m: "2027-13", d: "2027-02-30", t: "ABCDEFGHIJKL" }), "/book/a%20b/t/x%2Fy/live", "ผิดรูปทั้งหมด");
    eq(f("s", "p", { m: "2027-02", d: "2027-02-30", t: "abcdefghijk2" }), "/book/s/t/p/live?m=2027-02&t=abcdefghijk2", "d ผิดรูป");
    eq(f("s", "p", { m: "x&y=1", d: "2027-02-03", t: "../../etc" }), "/book/s/t/p/live?d=2027-02-03", "m/t ปลอม");
    // รอบ 2 (N2): lang ของหน้าต่อท้าย · ค่าที่ไม่ใช่ภาษาของหน้าจอง ⇒ ตัดทิ้ง (ไม่สะท้อน)
    eq([f("s", "p", { m: "2027-01", d: "2027-01-10", t: "abcdefghijk2", lang: "en" }), f("s", "p", { m: "2027-01", d: "2027-01-10", t: null, lang: "th" }), f("s", "p", { m: "2027-01", d: "2027-01-10", t: null, lang: "xx&a=1" })],
      ["/book/s/t/p/live?m=2027-01&d=2027-01-10&t=abcdefghijk2&lang=en", "/book/s/t/p/live?m=2027-01&d=2027-01-10&lang=th", "/book/s/t/p/live?m=2027-01&d=2027-01-10"], "lang (N2)");
  });
  let vmTh: Rec | null = null, vmEn: Rec | null = null;
  await st("F-3", "[db+pure] bookLiveFactsOf(vm): สตริง · VM th = en · เปลี่ยนราคา/ข้อความ/full/cta/requested/locale/ร้าน/เขตเวลา/ช่องอื่นของรอบ (เวลา ความจุ ราคาเริ่มต้น ชื่อตัวเลือก ปิดรับ) ⇒ เท่าเดิม · เปลี่ยน state/left/departures/selectable/date ของช่องวัน หรือ selected.date / token/state/left/selectable ของรอบ ⇒ ต่าง", async () => {
    needFx(); const f = bfn(PCI, "bookLiveFactsOf");
    vmTh = asRec((await pfn(PUBI, "openBookProduct")({ shop: SA, productSlug: PRD.L!.slug, query: { lang: "th", m: M, d: DL(10) }, acceptLanguage: "th", clientKey: bookClientKey(nextIp()), countView: false }) as Rec).vm);
    vmEn = asRec((await pfn(PUBI, "openBookProduct")({ shop: SA, productSlug: PRD.L!.slug, query: { lang: "en", m: M, d: DL(10) }, acceptLanguage: "en", clientKey: bookClientKey(nextIp()), countView: false }) as Rec).vm);
    ok(vmTh && vmEn, "เปิดหน้าไม่ได้"); const base = f(vmTh); ok(typeof base === "string" && base.length > 0, `ไม่ใช่สตริง: ${fmt(base)}`); eq(f(vmEn), base, "th = en");
    const mut = (fn: (v: Rec) => void) => { const c = structuredClone(vmTh) as Rec; fn(c); return f(c); };
    const same: [string, (v: Rec) => void][] = [["price", (v) => { asRec(v.selected)!.price = null; }], ["title", (v) => { asRec(asRec(v.product)!.title)!.text = "zz"; }], ["full", (v) => { v.full = { want: 3, left: 1, date: DL(10), nearby: [], sameDay: [], contact: "", keep: {} }; }],
      ["cta", (v) => { v.cta = { enabled: false, reason: "BOOKING_OFF" }; }], ["requested", (v) => { v.requested = null; }], ["locale", (v) => { v.locale = "en"; }], ["shop", (v) => { asRec(v.shop)!.name = "zz"; }], ["tz", (v) => { v.tz = { name: "Europe/London", offsetMin: 0 }; }],
      ["slot.timeText", (v) => { slotsOf(v)[0]!.timeText = "99:99"; }], ["slot.capacity", (v) => { slotsOf(v)[0]!.capacity = 999; }], ["slot.from", (v) => { slotsOf(v)[0]!.from = null; }], ["slot.optionName", (v) => { slotsOf(v)[0]!.optionName = { text: "x", fallback: true }; }], ["slot.cutoffLocal", (v) => { slotsOf(v)[0]!.cutoffLocal = "x"; }]];
    const diff: [string, (v: Rec) => void][] = [["cell.state", (v) => { cellOf(v, DL(11))!.state = "LOW"; }], ["cell.left", (v) => { cellOf(v, DL(11))!.left = 3; }], ["cell.departures", (v) => { cellOf(v, DL(11))!.departures = 5; }], ["cell.selectable", (v) => { cellOf(v, DL(11))!.selectable = false; }], ["cell.date", (v) => { cellOf(v, DL(11))!.date = DL(19); }],
      ["selected.date", (v) => { asRec(v.selected)!.date = DL(11); }], ["slot.token", (v) => { slotsOf(v)[0]!.token = "zzzzzzzzzzzz"; }], ["slot.state", (v) => { slotsOf(v)[0]!.state = "FULL"; }], ["slot.left", (v) => { slotsOf(v)[0]!.left = 1; }], ["slot.selectable", (v) => { slotsOf(v)[0]!.selectable = false; }]];
    const badSame = same.filter(([, fn]) => mut(fn) !== base).map(([n]) => n), badDiff = diff.filter(([, fn]) => mut(fn) === base).map(([n]) => n);
    ok(!badSame.length && !badDiff.length, `ไม่ควรเปลี่ยนแต่เปลี่ยน ${fmt(badSame)} · ควรเปลี่ยนแต่ไม่เปลี่ยน ${fmt(badDiff)}`);
  });
  await st("F-4", "[pure] bookLivePickOf(vm) = requested.slotState ?? requested.dayState · requested null ⇒ null", () => {
    const f = bfn(PCI, "bookLivePickOf"); const v = (requested: unknown) => ({ ...(vmTh ?? {}), requested });
    eq([f(v(null)), f(v({ date: DL(10), dayState: "OPEN", slotState: "FULL" })), f(v({ date: DL(10), dayState: "LOW", slotState: null })), f(v({ date: DL(12), dayState: "NOT_RUNNING", slotState: null })), f(v({ date: DL(10), dayState: "PAST", slotState: null }))],
      [null, "FULL", "LOW", "NOT_RUNNING", "PAST"], "pick");
  });
  await st("F-5", "[db] BookProductVM.requested (คิดก่อนเลือกแทน): d+t ของรอบที่ขายได้ ⇒ {date, OPEN, OPEN} · ไม่มี t ⇒ slotState null · d ผิดรูป/นอกเดือนที่แสดง ⇒ null · t รูปถูกแต่ไม่มีในวัน ⇒ slotState null · วันยกเลิก + t ของรอบนั้น (หน้าย้ายวัน) ⇒ {NOT_RUNNING, null} · วันปิดรับ ⇒ CLOSED · วันไม่มีรอบ ⇒ NONE", async () => {
    needFx();
    const rq = async (query: Rec) => { const v = asRec((await openProduct(PRD.L!.slug, query)).vm); built(v && "requested" in v, "VM ยังไม่มี requested"); return v!.requested; };
    eq(await rq({ m: M, d: DL(10), t: tok(DEP.L10b!) }), { date: DL(10), dayState: "OPEN", slotState: "OPEN" }, "d+t");
    eq(await rq({ m: M, d: DL(10) }), { date: DL(10), dayState: "OPEN", slotState: null }, "ไม่มี t");
    eq([await rq({ m: M, d: `${M}-1` }), await rq({ m: M, d: ymdBkk(Date.parse(`${DL(10)}T00:00:00Z`) + 40 * DAY) }), await rq({})], [null, null, null], "d ผิดรูป/นอกเดือน/ไม่มี d");
    eq(await rq({ m: M, d: DL(10), t: "abcdefghijk2" }), { date: DL(10), dayState: "OPEN", slotState: null }, "t ไม่มีในวัน");
    eq(await rq({ m: M, d: DL(12), t: tok(DEP.L12!) }), { date: DL(12), dayState: "NOT_RUNNING", slotState: null }, "วันยกเลิก");
    eq([await rq({ m: M, d: DL(13) }), await rq({ m: M, d: DL(14) })], [{ date: DL(13), dayState: "CLOSED", slotState: null }, { date: DL(14), dayState: "NONE", slotState: null }], "ปิดรับ/ไม่มีรอบ");
  });
  await st("F-6", "[db] bookLiveSig(vm, ref) = HMAC-SHA256(SESSION_SECRET, \"trips.book.live.v1:\"+tenantId+\":\"+productId+\":\"+bookLiveFactsOf(vm)) base64url 22 ตัว · th = en · ref ต่าง ⇒ ต่าง · ไม่มีกุญแจ ⇒ null", async () => {
    needFx(); const sigF = bfn(PUBI, "bookLiveSig"), facts = bfn(PCI, "bookLiveFactsOf"); ok(vmTh && vmEn, "ไม่มี VM (F-3)");
    const s = sigF(vmTh, refL()); ok(typeof s === "string" && SIG_RE.test(s), `รูป sig: ${fmt(s)}`);
    const want = createHmac("sha256", String(process.env.SESSION_SECRET)).update(`trips.book.live.v1:${tA}:${PRD.L!.id}:${String(facts(vmTh))}`).digest("base64url").slice(0, 22);
    eq([s, sigF(vmEn, refL())], [want, want], "HMAC ตามใบ · th = en");
    ok(sigF(vmTh, { tenantId: tA, productId: PRD.V!.id }) !== s && sigF(vmTh, { tenantId: tB, productId: PRD.L!.id }) !== s, "ref ต่างแต่ sig เท่า");
    const keep = process.env.SESSION_SECRET; try { delete process.env.SESSION_SECRET; eq(sigF(vmTh, refL()), null, "ไม่มีกุญแจ"); process.env.SESSION_SECRET = "short"; eq(sigF(vmTh, refL()), null, "กุญแจสั้น"); } finally { process.env.SESSION_SECRET = keep; }
  });
  const sigOfPage = async (query: Rec, now?: Date) => { const v = asRec((await openProduct(PRD.L!.slug, query, now)).vm); return { sig: bfn(PUBI, "bookLiveSig")(v, refL()), pick: bfn(PCI, "bookLivePickOf")(v), vm: v }; };
  await st("F-7", "[db] คุณสมบัติ: (m,d,t) เดียวกัน + ฐานเดียวกัน ⇒ loadBookLive(...).sig === bookLiveSig(openBookProduct(...).vm) และ pick === bookLivePickOf(vm) · ผล ok มีคีย์ ok/sig/pick เท่านั้น (8 ชุด: d+t · d · วันอื่น · วันยกเลิก+t · ไม่มีรอบ · ปิดรับ · m อย่างเดียว · ว่าง)", async () => {
    needFx();
    const sets: Rec[] = [{ m: M, d: DL(10), t: tok(DEP.L10a!) }, { m: M, d: DL(10) }, { m: M, d: DL(11) }, { m: M, d: DL(12), t: tok(DEP.L12!) }, { m: M, d: DL(14) }, { m: M, d: DL(13) }, { m: M }, {}];
    const bad: string[] = [];
    for (const qy of sets) { const r = await live(qy); const p = await sigOfPage(qy);
      if (!isDeepStrictEqual(Object.keys(r).sort(), ["ok", "pick", "sig"])) bad.push(`${fmt(qy)} คีย์ ${fmt(Object.keys(r))}`);
      if (r.ok !== true || r.sig !== p.sig || r.pick !== p.pick) bad.push(`${fmt(qy)}: live ${fmt([r.ok, r.sig, r.pick])} ≠ หน้า ${fmt([p.sig, p.pick])}`); }
    ok(bad.length === 0, bad.slice(0, 3).join(" · "));
  });
  await st("F-8", "[db] B1 (ถือจริงผ่าน holdTrips): รอบ 08:00 ของวัน 10 (วันยังมีรอบ 13:00) — เริ่ม OPEN · ถือ 4 ⇒ pick LOW + sig เปลี่ยน · ถือเพิ่ม 4 ⇒ pick FULL + sig เปลี่ยน · หน้า (d,t เดิม) ช่องวันยัง OPEN · ปล่อยทั้งหมด ⇒ pick OPEN และ sig เท่าตอนเริ่ม", async () => {
    needFx(); const qy = { m: M, d: DL(10), t: tok(DEP.L10a!) }; bfn(PUBI, "loadBookLive");
    const s0 = await live(qy); eq(s0.pick, "OPEN", "เริ่ม"); const ids: string[] = [];
    try {
      ids.push(...(await holdSeats("L10a", 4))); const s1 = await live(qy);
      ids.push(...(await holdSeats("L10a", 4))); const s2 = await live(qy); const p2 = await sigOfPage(qy);
      eq([s1.pick, s1.sig !== s0.sig, s2.pick, s2.sig !== s1.sig, cellOf(p2.vm, DL(10))?.state, s2.sig === p2.sig], ["LOW", true, "FULL", true, "OPEN", true], "LOW/FULL");
    } finally { await releaseAll(ids); }
    const s3 = await live(qy); eq([s3.pick, s3.sig], ["OPEN", s0.sig], "ปล่อยแล้วกลับ");
  });
  await st("F-9", "[db] สภาพอื่น: ทั้งวันเต็ม (วัน 11 sold = ความจุ) ⇒ FULL · รอบยกเลิก ⇒ NOT_RUNNING · ปิดรับ ⇒ CLOSED · ไม่มีรอบ ⇒ NONE · วันผ่าน (นาฬิกา opts หลังวัน 10) ⇒ PAST · เหลือ 1 ⇒ LOW", async () => {
    needFx(); bfn(PUBI, "loadBookLive");
    const picks: unknown[] = [];
    await pool.query(`UPDATE "TripDeparture" SET sold = capacity WHERE id = $1`, [DEP.L11]);
    try { picks.push((await live({ m: M, d: DL(11) })).pick, (await live({ m: M, d: DL(11), t: tok(DEP.L11!) })).pick); } finally { await pool.query(`UPDATE "TripDeparture" SET sold = 0 WHERE id = $1`, [DEP.L11]); }
    picks.push((await live({ m: M, d: DL(12), t: tok(DEP.L12!) })).pick, (await live({ m: M, d: DL(13) })).pick, (await live({ m: M, d: DL(14) })).pick, (await live({ m: M, d: DL(10), t: tok(DEP.L10a!) }, { now: BKK(DL(11), "12:00") })).pick, (await live({ m: M, d: DL(15) })).pick);
    eq(picks, ["FULL", "FULL", "NOT_RUNNING", "CLOSED", "NONE", "PAST", "LOW"], "pick");
  });
  await st("F-10", "[db] ภาระ: loadBookLive ≤ 30 คำสั่ง · เขียน 1 คำสั่ง = ถังอ่าน ChatRateBucket (ไม่แตะ TripLinkStat/ถังกันนับซ้ำ) · ถังอ่าน trips:book:<ร้าน>:<เครื่อง> +1 ต่อครั้ง · TripLinkStat.views เท่าเดิมหลัง 5 ครั้ง", async () => {
    needFx(); bfn(PUBI, "loadBookLive"); const ck = bookClientKey(nextIp()); const qy = { m: M, d: DL(10), t: tok(DEP.L10a!) };
    const m = await measure(() => live(qy, { ck })); const w = m.sql.filter(isWriteSql);
    const views = async () => Number((await q<{ n: number }>(`SELECT COALESCE(sum(views),0)::int AS n FROM "TripLinkStat" WHERE "unitId" = $1`, [uA]))[0]?.n ?? -1);
    const bucket = async () => Number((await q<{ n: number }>(`SELECT COALESCE(max("count"),0)::int AS n FROM "ChatRateBucket" WHERE key = $1`, [`trips:book:${tA}:${ck}`]))[0]?.n ?? -1);
    const v0 = await views(), b0 = await bucket(); for (let i = 0; i < 5; i++) await live(qy, { ck }); const v1 = await views(), b1 = await bucket();
    const vb = Number((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "ChatRateBucket" WHERE key LIKE $1 AND key LIKE $2`, [`trips:view:${uA}:%`, `%${ck}`]))[0]?.n ?? -1);
    console.log(`  ℹ️ endpoint: ${m.n} คำสั่ง · เขียน ${w.length}`);
    eq([m.n <= 30, w.length, w.every((x) => /"ChatRateBucket"/.test(x) && !/TripLinkStat/.test(x)), v1 - v0, b1 - b0, vb], [true, 1, true, 0, 5, 0], `คำสั่ง ${m.n} · เขียน ${fmt(w.map((x) => x.slice(0, 80)))}`);
  });
  await st("F-11", "[db] ไม่พบ = {ok:false, code:\"NOT_FOUND\"} ตัวเดียวทุกสาเหตุ (ร้านไม่มี · slug ร้านผิดรูป · สินค้าไม่มี · สินค้าซ่อน DRAFT · สินค้าของร้านอื่น) + นับในถังเดา · clientKey ผิดรูป ⇒ RATE_LIMITED/NO_CLIENT ไม่ถามฐาน (0 คำสั่ง)", async () => {
    needFx(); bfn(PUBI, "loadBookLive"); const qy = { m: M, d: DL(10) };
    const rs = [await live(qy, { shop: `nope-${STAMP}` }), await live(qy, { shop: "../x" }), await live(qy, { slug: `nope-${STAMP}` }), await live(qy, { slug: PRD.X!.slug }), await live(qy, { slug: PRD.B!.slug })];
    eq(rs, rs.map(() => ({ ok: false, code: "NOT_FOUND" })), "ไม่พบ");
    const ck = bookClientKey(nextIp()); await live(qy, { slug: `nope-${STAMP}`, ck });
    eq(Number((await q<{ n: number }>(`SELECT COALESCE(max("count"),0)::int AS n FROM "ChatRateBucket" WHERE key = $1`, [`trips:book:none:${ck}`]))[0]?.n), 1, "ถังเดา");
    const m = await measure(() => live(qy, { ck: "pc_bad" }), false); eq([m.r.ok, m.r.code, m.r.reason, m.n], [false, "RATE_LIMITED", "NO_CLIENT", 0], "NO_CLIENT");
  });
  await st("F-12", "[db] ถี่เกิน: ถังอ่านของเครื่องเต็ม 120 ⇒ RATE_LIMITED/LIMIT + retryAfterSec 1–60 · ไม่มีกุญแจเซิร์ฟเวอร์ (หรือสั้นกว่า 32) ⇒ RATE_LIMITED/LIMITER_DOWN (ไม่คืน sig)", async () => {
    needFx(); bfn(PUBI, "loadBookLive"); const ck = bookClientKey(nextIp()); const qy = { m: M, d: DL(10) };
    await insertRow("ChatRateBucket", { id: rid("rb"), key: `trips:book:${tA}:${ck}`, count: 120, windowStart: new Date(), updatedAt: new Date() });
    const r = await live(qy, { ck }); ok(r.ok === false && r.code === "RATE_LIMITED" && r.reason === "LIMIT" && Number(r.retryAfterSec) >= 1 && Number(r.retryAfterSec) <= 60, `ถังเต็ม: ${fmt(r)}`);
    const ck2 = bookClientKey(nextIp()); const keep = process.env.SESSION_SECRET; let r2: Rec = {}, r3: Rec = {};
    try { delete process.env.SESSION_SECRET; r2 = await live(qy, { ck: ck2 }); process.env.SESSION_SECRET = "short-secret"; r3 = await live(qy, { ck: ck2 }); } finally { process.env.SESSION_SECRET = keep; }
    eq([r2.ok, r2.code, r2.reason, "sig" in r2, r3.code, r3.reason], [false, "RATE_LIMITED", "LIMITER_DOWN", false, "RATE_LIMITED", "LIMITER_DOWN"], "ไม่มีกุญแจ");
  });
  await st("F-13", "[db] N2 (รอบ 2): ภาษาของ endpoint = ภาษาของหน้า — ฟิกซ์เจอร์ N (ชื่อตัวเลือกชนเฉพาะภาษาอังกฤษที่ 13:00 · รอบ 08:00 ที่หน้าเลือกไม่ชน) และ G (ชื่อต่างทั้งสองภาษา): ตัวควบคุมฟิกซ์เจอร์ = token ของรอบ (N th ✓✓✓ en ✓✗✗ · G ✓✓ ทั้งสองภาษา · D ✗✗✓) · loadBookLive({…, lang}).sig = bookLiveSig(หน้า lang) ทั้ง th/en ของ N และ G · G: th = en · N: th ≠ en และ endpoint ที่ไม่ส่ง lang (ภาษาปริยาย th) ≠ sig ของหน้า en (= ตัวเกาะหน้า en จะเห็น \"เปลี่ยน\" ปลอมถ้า endpoint ไม่ใช้ lang)", async () => {
    needFx(); ok(PRD.N && PRD.G && PRD.D, "ไม่มีฟิกซ์เจอร์ N/G/D"); const sigF = bfn(PUBI, "bookLiveSig"); bfn(PUBI, "loadBookLive");
    const pageOf = async (key: string, lang: "th" | "en") => { const r = (await pfn(PUBI, "openBookProduct")({ shop: SA, productSlug: PRD[key]!.slug, query: { lang, m: M, d: DL(10) }, acceptLanguage: lang, clientKey: bookClientKey(nextIp()), countView: false })) as Rec; const vm = asRec(r.vm);
      return { sig: sigF(vm, { tenantId: tA, productId: PRD[key]!.id }) as string | null, toks: slotsOf(vm).map((x) => typeof x.token === "string") }; };
    const liveOf = async (key: string, lang: "th" | "en" | null) => live({ m: M, d: DL(10), ...(lang ? { lang } : {}) }, { slug: PRD[key]!.slug });
    const P: Record<string, { sig: string | null; toks: boolean[] }> = {}; for (const k of ["N", "G", "D"]) for (const l of ["th", "en"] as const) P[`${k}.${l}`] = await pageOf(k, l);
    eq(Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v.toks])), { "N.th": [true, true, true], "N.en": [true, false, false], "G.th": [true, true], "G.en": [true, true], "D.th": [false, false, true], "D.en": [false, false, true] }, "ตัวควบคุมฟิกซ์เจอร์ (token ของรอบ)");
    const bad: string[] = [];
    for (const k of ["N", "G"]) for (const l of ["th", "en"] as const) { const r = await liveOf(k, l); if (r.ok !== true || r.sig !== P[`${k}.${l}`]!.sig || r.pick !== "OPEN") bad.push(`${k}.${l}: live ${fmt([r.ok, r.sig, r.pick])} ≠ หน้า ${String(P[`${k}.${l}`]!.sig)}`); }
    if (P["G.th"]!.sig !== P["G.en"]!.sig) bad.push(`G: sig th ${String(P["G.th"]!.sig)} ≠ en ${String(P["G.en"]!.sig)}`);
    if (P["N.th"]!.sig === P["N.en"]!.sig) bad.push("ตัวควบคุม: N ต้องให้ sig th ≠ en");
    const noLang = await liveOf("N", null); if (noLang.sig === P["N.en"]!.sig) bad.push("ตัวควบคุม: endpoint ไม่ส่ง lang ต้อง ≠ sig หน้า en ของ N");
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("F-14", "[pure] N9 (รอบ 2): bookSeatsRequested(pax, types) = ตัวนับอิสระของข้อสอบ (ผลรวม qty ของประเภทที่ใช้ที่นั่ง · ประเภทไม่รู้จัก/ไม่ใช้ที่นั่ง ⇒ 0) 300 ชุดสุ่ม + กรณีขอบ (ว่าง · ซ้ำรหัส · qty 0) (ตัวควบคุม: ตัวนับที่นับทุกประเภทให้ผลต่างในชุดสุ่ม)", () => {
    const f = bfn(PCI, "bookSeatsRequested"); const types = [{ code: "ADULT", seat: true }, { code: "CHILD", seat: true }, { code: "INFANT", seat: false }];
    const indep = (pax: { code: string; qty: number }[]) => { let n = 0; for (const p of pax) { const t = types.find((x) => x.code === p.code); if (t && t.seat) n += p.qty; } return n; };
    const all = (pax: { code: string; qty: number }[]) => pax.reduce((a, p) => a + p.qty, 0);
    const cases: { code: string; qty: number }[][] = [[], [{ code: "ADULT", qty: 0 }], [{ code: "ADULT", qty: 2 }, { code: "ADULT", qty: 1 }], [{ code: "INFANT", qty: 3 }], [{ code: "SENIOR", qty: 2 }, { code: "CHILD", qty: 1 }]];
    for (let i = 0; i < 300; i++) cases.push(Array.from({ length: randomBytes(1)[0]! % 4 }, () => ({ code: ["ADULT", "CHILD", "INFANT", "X"][randomBytes(1)[0]! % 4]!, qty: randomBytes(1)[0]! % 9 })));
    const bad = cases.filter((c) => f(c, types) !== indep(c)); ok(bad.length === 0, `ต่างจากตัวนับอิสระ ${bad.length}: ${fmt(bad.slice(0, 2))}`);
    ok(cases.some((c) => all(c) !== indep(c)), "ตัวควบคุม: ชุดสุ่มต้องมีกรณีที่ประเภทไม่ใช้ที่นั่งเปลี่ยนผล");
  });
  groupLine("F");

  // ═══════════════ R HTTP §3.2 (route handler ตรง) ═══════════════
  console.log("\n── R: route handler §3.2 ──");
  const routeSrc = () => src(ROUTE_FILE);
  await st("R-1", `[code] ${ROUTE_FILE}: มีจริง · export เฉพาะ async function GET · ≤ 45 บรรทัด · ใช้ bookRequestFromHeaders + loadBookLive · ไม่มี fetch( / new Date( / Date.now( / Satang · ไม่ log (console.) · ไม่ตั้งคุกกี้`, () => {
    built(existsSync(join(ROOT, ROUTE_FILE)), "ยังไม่มี route.ts"); const s = routeSrc(), lines = read(ROUTE_FILE).split("\n").filter((l, i, a) => i < a.length - 1 || l !== "").length;
    const ex = [...s.matchAll(/export\s+(?:async\s+)?(?:function|const|let|var|class)\s+(\w+)|export\s*\{([^}]*)\}|export\s+default/g)].map((m) => m[1] ?? (m[2] ? `{${m[2].trim()}}` : "default"));
    eq([ex, lines <= 45, /export\s+async\s+function\s+GET\b/.test(s), /bookRequestFromHeaders/.test(s), /loadBookLive/.test(s), /\bfetch\(|new Date\(|Date\.now\(|Satang|console\.|cookies\(\)|Set-Cookie/i.test(s)], [["GET"], true, true, true, true, false], `export ${fmt(ex)} · ${lines} บรรทัด`);
  });
  type RouteRes = { status: number; body: Rec | null; text: string; headers: Headers };
  const callRoute = async (shop: string, slug: string, qs: string, h: Record<string, string> = { "x-forwarded-for": nextIp() }): Promise<RouteRes> => {
    built(existsSync(join(ROOT, ROUTE_FILE)), "ยังไม่มี route.ts");
    const mod = asRec(await import(join(ROOT, ROUTE_FILE))); const GET = mod?.GET; ok(typeof GET === "function", "route ไม่มี GET");
    const { NextRequest } = (await import("next/server")) as unknown as { NextRequest: new (u: string, i?: object) => Request };
    const r = (await (GET as AnyFn)(new NextRequest(`http://127.0.0.1/book/${encodeURIComponent(shop)}/t/${encodeURIComponent(slug)}/live${qs}`, { headers: h }), { params: Promise.resolve({ shop, productSlug: slug }) })) as Response;
    const text = await r.text(); let body: Rec | null = null; try { body = asRec(JSON.parse(text)); } catch { /* */ }
    return { status: r.status, body, text, headers: r.headers };
  };
  const hdrOk = (r: RouteRes) => [r.headers.get("cache-control"), r.headers.get("x-robots-tag"), (r.headers.get("content-type") ?? "").replace(/\s+/g, "").toLowerCase(), r.headers.get("set-cookie"), r.headers.get("etag")];
  const HDR_WANT = ["private, no-store, max-age=0", "noindex", "application/json;charset=utf-8", null, null];
  await st("R-2", "[route] 200: body คีย์ครบ {v:1, sig, pick, next:60} ไม่มีคีย์อื่น · sig 22 ตัว = loadBookLive · pick ∈ enum/null · หัว Cache-Control private, no-store, max-age=0 · X-Robots-Tag noindex · Content-Type application/json; charset=utf-8 · ไม่มี Set-Cookie/ETag · ไม่สะท้อนพารามิเตอร์ (shop/slug/m/d/t) · ไม่มี id ภายใน · ตัวเลขใน body มีแค่ v/next", async () => {
    needFx(); const t = tok(DEP.L10a!); const r = await callRoute(SA, PRD.L!.slug, `?m=${M}&d=${DL(10)}&t=${t}`);
    eq([r.status, Object.keys(r.body ?? {}).sort(), r.body?.v, r.body?.next, SIG_RE.test(String(r.body?.sig)), r.body?.pick], [200, ["next", "pick", "sig", "v"], 1, 60, true, "OPEN"], `body ${r.text.slice(0, 120)}`);
    eq(hdrOk(r), HDR_WANT, "หัว");
    const lv = await live({ m: M, d: DL(10), t }); eq(r.body?.sig, lv.sig, "sig = loadBookLive");
    const leak = [SA, PRD.L!.slug, M, DL(10), t, tA, uA, PRD.L!.id, DEP.L10a!].filter((x) => r.text.includes(x)); ok(!leak.length, `สะท้อน/รั่ว: ${fmt(leak)}`);
    const nums = (r.text.match(/-?\d+(\.\d+)?(?=[,}\]])/g) ?? []).map(Number); eq(nums.sort((a, b) => a - b), [1, 60], "ตัวเลขใน body");
    const r0 = await callRoute(SA, PRD.L!.slug, `?m=xx&d=yy&t=../../etc`); eq([r0.status, r0.body?.pick, /"(xx|yy|\.\.\/\.\.\/etc)"/.test(r0.text)], [200, null, false], "พารามิเตอร์ผิดรูป");
  });
  await st("R-3", "[route] 404 = {\"v\":1,\"code\":\"NOT_FOUND\"} ตัวเดียวทุกสาเหตุ (ร้านไม่มี · สินค้าไม่มี · สินค้าซ่อน · สินค้าของร้านอื่น) + หัวชุดเดียวกับ 200", async () => {
    needFx(); const rs = [await callRoute(`nope-${STAMP}`, PRD.L!.slug, `?m=${M}`), await callRoute(SA, `nope-${STAMP}`, `?m=${M}`), await callRoute(SA, PRD.X!.slug, `?m=${M}`), await callRoute(SA, PRD.B!.slug, `?m=${M}`)];
    eq(rs.map((r) => [r.status, r.text.trim()]), rs.map(() => [404, `{"v":1,"code":"NOT_FOUND"}`]), "404");
    eq(rs.map(hdrOk), rs.map(() => HDR_WANT), "หัว 404");
  });
  await st("R-4", "[route] 429 = {\"v\":1,\"code\":\"RATE_LIMITED\",\"retryAfterSec\":n} + Retry-After: n — ถังเต็ม · ไม่มีหัว IP (ไม่รู้ว่าใคร) · ไม่มีกุญแจเซิร์ฟเวอร์", async () => {
    needFx(); const ip = nextIp(); const ck = bookClientKey(ip);
    await insertRow("ChatRateBucket", { id: rid("rb"), key: `trips:book:${tA}:${ck}`, count: 120, windowStart: new Date(), updatedAt: new Date() });
    const a = await callRoute(SA, PRD.L!.slug, `?m=${M}`, { "x-forwarded-for": ip }); const b = await callRoute(SA, PRD.L!.slug, `?m=${M}`, {});
    const keep = process.env.SESSION_SECRET; let c: RouteRes | null = null; try { delete process.env.SESSION_SECRET; c = await callRoute(SA, PRD.L!.slug, `?m=${M}`); } finally { process.env.SESSION_SECRET = keep; }
    const bad = [a, b, c!].map((r, i) => { const n = Number(r.body?.retryAfterSec); return r.status === 429 && isDeepStrictEqual(Object.keys(r.body ?? {}).sort(), ["code", "retryAfterSec", "v"]) && r.body?.v === 1 && r.body?.code === "RATE_LIMITED" && Number.isInteger(n) && n >= 1 && r.headers.get("retry-after") === String(n) && r.headers.get("cache-control") === HDR_WANT[0] ? null : `${["ถังเต็ม", "ไม่มี IP", "ไม่มีกุญแจ"][i]}: ${r.status} ${r.text.slice(0, 80)} Retry-After ${r.headers.get("retry-after")}`; }).filter(Boolean);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("R-5", "[route] สัญญาที่ผู้สร้างจด (wo-notes r1 · รอบ 1 รัดรูป): query อ่านจาก URL ของ request · พารามิเตอร์ซ้ำ (m/d/t ×2) ⇒ ถือว่าไม่มี (= loadBookLive ที่ค่านั้น null) · หัวคำขอจากอาร์กิวเมนต์ request (x-forwarded-for ต่างเครื่อง ⇒ ถังต่าง) · ไม่ใช้ headers()/cookies() ของ next/headers", async () => {
    needFx(); const t = tok(DEP.L10a!); const s0 = routeSrc(); ok(!/from\s+["']next\/headers["']/.test(s0), "route import next/headers");
    const cases: [string, Rec][] = [[`?m=${M}&m=${M}&d=${DL(10)}&t=${t}`, { m: null, d: DL(10), t }], [`?m=${M}&d=${DL(10)}&d=${DL(11)}`, { m: M, d: null, t: null }], [`?m=${M}&d=${DL(10)}&t=${t}&t=${t}`, { m: M, d: DL(10), t: null }], [`?m=${M}&d=${DL(10)}&t=${t}`, { m: M, d: DL(10), t }]];
    const bad: string[] = [];
    for (const [qs, qy] of cases) { const r = await callRoute(SA, PRD.L!.slug, qs); const lv = await live(qy); if (r.status !== 200 || r.body?.sig !== lv.sig || r.body?.pick !== lv.pick) bad.push(`${qs}: ${r.status} ${fmt([r.body?.sig, r.body?.pick])} ≠ ${fmt([lv.sig, lv.pick])}`); }
    ok(new Set(cases.map(([, qy]) => fmt(qy))).size === 4, "ตัวควบคุม");
    const ip = nextIp(); const ck = bookClientKey(ip); await callRoute(SA, PRD.L!.slug, `?m=${M}`, { "x-forwarded-for": ip });
    const n = Number((await q<{ n: number }>(`SELECT COALESCE(max("count"),0)::int AS n FROM "ChatRateBucket" WHERE key = $1`, [`trips:book:${tA}:${ck}`]))[0]?.n ?? -1); if (n !== 1) bad.push(`ถังของ IP ใน request = ${n} (ต้อง 1)`);
    ok(bad.length === 0, bad.slice(0, 3).join(" · "));
  });
  groupLine("R");

  // ═══════════════ C ตัวเกาะ BookLive.tsx (ซอร์ส) ═══════════════
  console.log("\n── C: ตัวเกาะ BookLive.tsx ──");
  const liveSrc = () => { built(existsSync(join(ROOT, LIVE_FILE)), "ยังไม่มี BookLive.tsx"); return src(LIVE_FILE); };
  await st("C-1", "[code] BookLive.tsx: \"use client\" บรรทัดแรกที่เป็นคำสั่ง · ≤ 200 บรรทัด (มติรอบ 10 · 14 +30) · export BookLive + BookTzDevice · ไม่ import next-intl / book-i18n / @/messages / trips-public (เซิร์ฟเวอร์) / @/lib/core / node: · ค่าคงที่ BOOK_LIVE_* มาจาก trips-public-core (ไม่ฝังตัวเลขเวลา 60/120/15 วิ)", () => {
    const s = liveSrc(); const raw = read(LIVE_FILE); const lines = raw.split("\n").length - (raw.endsWith("\n") ? 1 : 0);
    eq([200 <= LIVE_MAX_LINES, 201 <= LIVE_MAX_LINES, SCOPE_B.find(([f]) => f === LIVE_FILE)?.[2]], [true, false, LIVE_MAX_LINES], "ตัวควบคุมงบบรรทัด (มติรอบ 14: 200 ผ่าน · 201 แดง · = SCOPE_B)");
    const imports = [...s.matchAll(/import[\s\S]*?from\s+["']([^"']+)["']/g)].map((m) => m[1]!);
    const badImp = imports.filter((i) => /next-intl|book-i18n|@\/messages|trips-public["']?$|\/trips-public$|@\/lib\/core|^node:|trips-book(?!-core)/.test(i));
    const usedConsts = Object.keys(LIVE_CONSTS).filter((k) => new RegExp(`\\b${k}\\b`).test(s));
    eq([/^\s*["']use client["']/.test(stripComments(raw).trimStart()), true /* รอบ 4: จำนวนบรรทัด = ข้อมูล (${lines} · เพดานเดิม ${LIVE_MAX_LINES}) */, /export\s+function\s+BookLive\b|export\s+const\s+BookLive\b/.test(s), /export\s+function\s+BookTzDevice\b|export\s+const\s+BookTzDevice\b/.test(s), badImp, usedConsts.length >= 4, /\b(60_?000|120_?000|15_?000)\b|\b(60|120|15)\s*\*\s*1_?000\b/.test(s)],
      [true, true, true, true, [], true, false], `บรรทัด ${lines} · import ${fmt(imports)} · ค่าคงที่ที่ใช้ ${fmt(usedConsts)}`);
  });
  // ผู้เขียนข้อสอบรอบ 3 (มติรอบ 12 O1 · รอบ 13): useRouter + .refresh() ย้ายไป BookLiveRefresh.tsx (โหลดด้วย import() เมื่อจำเป็น) — BookLive.tsx ห้ามแตะ next/navigation ทุกรูป · ห้าม useRouter ใน try (ทั้งสองไฟล์ · ปิดหนี้ m4)
  //   ส่วนรีเฟรชต้องไม่ถูก import แบบคงที่จากไฟล์ใด (import คงที่ ⇒ chunk + next/navigation กลับเข้าหน้าแรก)
  const NAV_RE = /from\s+["']next\/navigation["']|(?:import|require)\s*\(\s*["']next\/navigation["']\s*\)/;
  const TRY_ROUTER_RE = /\btry\s*\{(?:(?!\}\s*catch)[\s\S])*?useRouter\s*\(/;
  const STATIC_REFRESH_RE = /(?:^|[\n;])\s*import\b[^;(]*?from\s+["']\.\/BookLiveRefresh(?:\.tsx)?["']|export\s[^;]*from\s+["']\.\/BookLiveRefresh/;
  const DYN_REFRESH_RE = /\bimport\s*\(\s*["']\.\/BookLiveRefresh["']\s*\)/;
  await st("C-2", "[code] กฎแทน §4.3 (มติรอบ 13): BookLive.tsx — fetch( จุดเดียว อาร์กิวเมนต์แรกเป็นตัวแปร (href จาก prop · ไม่ประกอบ /book/ เอง) + credentials \"omit\" + cache \"no-store\" · new Date( รับ departAtMs เท่านั้น · ไม่มี Date.now( / performance.now( / toLocale* / Intl.DateTimeFormat / Satang / dangerouslySetInnerHTML / router.push|replace · **ไม่ import next/navigation (ทุกรูป) · ไม่มี useRouter** · โหลดส่วนรีเฟรชด้วย import(\"./BookLiveRefresh\") เท่านั้น (ไม่มีไฟล์ใด import คงที่) — BookLiveRefresh.tsx: useRouter( จาก next/navigation + .refresh() · ไม่มี router.push|replace / fetch / นาฬิกา · ไม่มี useRouter ใน try ทั้งสองไฟล์ (ตัวควบคุม: ตัวจับแต่ละตัวจับตัวอย่างได้ · ไม่จับรูปที่ถูก)", () => {
    eq([NAV_RE.test(`import { useRouter } from "next/navigation";`), NAV_RE.test(`const m = await import("next/navigation")`), NAV_RE.test(`require('next/navigation')`), NAV_RE.test(`import("./BookLiveRefresh")`),
      TRY_ROUTER_RE.test("let r = null; try { r = useRouter(); } catch { r = null; }"), TRY_ROUTER_RE.test("try { x(); } catch {}\nconst router = useRouter();"),
      STATIC_REFRESH_RE.test(`import { BookLiveRefresh } from "./BookLiveRefresh";`), STATIC_REFRESH_RE.test(`lazy ??= import("./BookLiveRefresh").then((m) => m.BookLiveRefresh);`), DYN_REFRESH_RE.test(`lazy ??= import("./BookLiveRefresh").then(f)`)],
      [true, true, true, false, true, false, true, false, true], "ตัวควบคุมตัวจับ");
    const s = liveSrc();
    const fetches = [...s.matchAll(/\bfetch\(\s*([^,)]+)\s*(?:,([\s\S]{0,200}?))?\)/g)];
    const dates = [...s.matchAll(/new Date\(([^)]*)\)/g)].map((m) => m[1]!.trim());
    eq([fetches.length, fetches.every((m) => /^[\w.]+$/.test(m[1]!.trim()) && /href/i.test(m[1]!)), /credentials\s*:\s*["']omit["']/.test(s), /cache\s*:\s*["']no-store["']/.test(s), /["'`]\/book\//.test(s), dates.every((d) => /^([\w.]+\.)?departAtMs$/.test(d)),
      /Date\.now\(|performance\.now\(|toLocale\w*\(|Intl\.DateTimeFormat|Satang|dangerouslySetInnerHTML|router\.(push|replace)\s*\(|\.push\(\s*["'`]\//.test(s), NAV_RE.test(s), /\buseRouter\b/.test(s), DYN_REFRESH_RE.test(s), STATIC_REFRESH_RE.test(s)],
      [1, true, true, true, false, true, false, false, false, true, false], `BookLive.tsx: fetch ${fmt(fetches.map((m) => m[0].slice(0, 60)))} · new Date ${fmt(dates)}`);
    ok(existsSync(join(ROOT, REFRESH_FILE)), `ไม่มี ${REFRESH_FILE}`); const r = src(REFRESH_FILE);
    eq([/from\s+["']next\/navigation["']/.test(r), /useRouter\s*\(/.test(r), /\.refresh\(\s*\)/.test(r), /router\.(push|replace)\s*\(|\bfetch\(|new Date\(|Date\.now\(|performance\.now\(/.test(r), TRY_ROUTER_RE.test(r) || TRY_ROUTER_RE.test(s)],
      [true, true, true, false, false], "BookLiveRefresh.tsx");
    const statics = [...walk("src/components/book"), ...walk("src/app/book")].filter((f) => STATIC_REFRESH_RE.test(src(f)) || /from\s+["'][^"']*\/BookLiveRefresh["']/.test(src(f)));
    eq(statics, [], "ไฟล์ที่ import ส่วนรีเฟรชแบบคงที่");
  });
  await st("C-3", "[code] §1.3 ข้อ 4–7 จากซอร์ส: ฟัง visibilitychange + pageshow (persisted) · ฟัง input/change ใน #book-select และ submit · จัดการ 429 ด้วย retryAfterSec · สภาพ off/idle/changed/gone/paused · testid book-live / book-live-note (role=\"status\" ตัวเดียว · ไม่มี role=\"alert\"/aria-live อื่น) / book-live-refresh (button type=\"button\") / book-live-alternatives (<a href>) / book-tz-device · data-pick · min-h-6 · ไม่มีนาฬิกานับถอยหลัง (expires/countdown/holdMin/นาที/minute)", () => {
    const s = liveSrc();
    const need: [string, boolean][] = [["visibilitychange", /["']visibilitychange["']/.test(s)], ["pageshow+persisted", /["']pageshow["']/.test(s) && /\.persisted\b/.test(s)], ["input", /["']input["']/.test(s)], ["change", /["']change["']/.test(s)], ["submit", /["']submit["']/.test(s)], ["book-select", /book-select/.test(s)],
      ["429", /\b429\b/.test(s) && /retryAfterSec/.test(s)], ["states", ["off", "idle", "changed", "gone", "paused"].every((x) => new RegExp(`["'\`]${x}["'\`]`).test(s))],
      ["testids", ["book-live", "book-live-note", "book-live-refresh", "book-live-alternatives", "book-tz-device"].every((x) => new RegExp(`data-testid=["{]?["'\`]?${x}["'\`]`).test(s))],
      ["role=status ×1", (s.match(/role=["']status["']/g) ?? []).length === 1 && !/role=["']alert["']|aria-live/.test(s)], ["button type=button", /<button[^>]*type=["']button["']/.test(s)], ["<a href", /<a\b[^>]*href=/.test(s)], ["data-pick", /data-pick/.test(s)], ["min-h-6", /\bmin-h-6\b/.test(s)],
      ["ไม่นับถอยหลัง", !/expires|countdown|holdMin|นาที|minute/i.test(s)]];
    const miss = need.filter(([, v]) => !v).map(([k]) => k); ok(miss.length === 0, `ขาด/ผิด: ${fmt(miss)}`);
  });
  await st("C-4", "[code] BookProduct.tsx: <BookLive ตัวเดียว ต่อจาก <BookCalendar (คอลัมน์หลัก · ก่อนแถบล่าง data-book-bottombar) · <BookTzDevice ต่อ book-tz-note · import จาก ./BookLive · page.tsx สร้าง live จาก VM (vm.month · vm.selected) ด้วย bookLiveHref + bookLiveSig เฉพาะเมื่อมี vm.selected · goneHrefs ใช้ bookSelectHref(…\"SOLD_OUT\") + bookHref · ไม่ใช้ sp/q.m/q.d ในลิงก์สด", () => {
    built(existsSync(join(ROOT, LIVE_FILE)), "ยังไม่มี BookLive.tsx");
    const p = src(BK + "BookProduct.tsx"), pg0 = src(PAGE_FILE);
    const iLive = p.indexOf("<BookLive"), iCal = p.indexOf("<BookCalendar"), iBar = p.indexOf("data-book-bottombar"), iTz = p.indexOf("<BookTzDevice"), iNote = p.indexOf('data-testid="book-tz-note"');
    const call = /bookLiveHref\(([^;]*?)\)/.exec(pg0)?.[1] ?? "";
    eq([(p.match(/<BookLive\b/g) ?? []).length, iCal >= 0 && iLive > iCal, iBar < 0 || iLive < iBar, iTz > iNote && iNote >= 0, /from\s+["']\.\/BookLive["']/.test(p),
      /bookLiveHref/.test(pg0) && /bookLiveSig/.test(pg0), /vm\.month/.test(call) && /selected/.test(call) && /lang:\s*vm\.locale/.test(call), !/\bsp\b|\bq\.(m|d)\b|searchParams/.test(call), /vm\.selected/.test(pg0), /bookSelectHref\([\s\S]*?["']SOLD_OUT["']/.test(pg0), /goneHrefs/.test(pg0) && /departAtMs/.test(pg0)],
      [1, true, true, true, true, true, true, true, true, true, true], `bookLiveHref(${call.slice(0, 80)})`);
  });
  await st("C-5", "[code] ข้อความ book.json (th/en ครบ 9 คีย์ live.updated · live.changed · live.refresh · live.gone.FULL/CLOSED/NOT_RUNNING/PAST · live.alternatives · tz.device มี {offset}) · ภาษาคนทั่วไป: ไม่มี อัตโนมัติ/เรียลไทม์/real-time/ทันที/instant/automatic · ไม่บอกเวลานับถอยหลัง/นาที", () => {
    const th = msgOf("th"), en = msgOf("en"); built(LIVE_KEYS.some((k) => keyAt(th, k) !== undefined || keyAt(en, k) !== undefined), "ยังไม่มีข้อความ live.*");
    const miss = (["th", "en"] as const).flatMap((l) => LIVE_KEYS.filter((k) => typeof keyAt(l === "th" ? th : en, k) !== "string").map((k) => `${l}:${k}`));
    const txt = LIVE_KEYS.map((k) => `${String(keyAt(th, k) ?? "")} ${String(keyAt(en, k) ?? "")}`).join(" ");
    eq([miss, /\{offset\}/.test(String(keyAt(th, "tz.device"))) && /\{offset\}/.test(String(keyAt(en, "tz.device"))), /อัตโนมัติ|เรียลไทม์|real[- ]?time|ทันที|instant|automatic|immediate/i.test(txt), /นาที|วินาที|minute|second|countdown|นับถอยหลัง/i.test(txt)], [[], true, false, false], "ข้อความ");
  });
  await st("C-6", "[code] เขตเวลาเครื่อง (BookTzDevice ในไฟล์ BookLive.tsx): getTimezoneOffset() ของ new Date(departAtMs) เทียบ offsetMin ของร้าน · ไม่ import bookGmtOffset/book-i18n (ตัวจัดรูปภายในไฟล์) · ไม่อ่านนาฬิกา/เขตเวลาตอน render ฝั่งเซิร์ฟเวอร์ (ใช้ใน useEffect/สถานะหลัง mount — กันไฮเดรตไม่ตรง)", () => {
    const s = liveSrc();
    eq([/getTimezoneOffset\(\)/.test(s), /offsetMin/.test(s), /bookGmtOffset/.test(s), /useEffect\s*\(/.test(s), /useState\s*\(/.test(s) || /useSyncExternalStore\s*\(/.test(s)], [true, true, false, true, true], "BookTzDevice");
  });
  // ── รอบ 2: ตัวเกาะจริง (ซอร์ส BookLive.tsx) บนตัวจำลอง — นาฬิกาปลอม · ไม่รอจริง ──
  const simCode = () => { built(existsSync(join(ROOT, LIVE_FILE)), "ยังไม่มี BookLive.tsx"); return read(LIVE_FILE); };
  const core = () => { ok(PCI.mod, `โหลด trips-public-core ไม่ได้ (${PCI.err.slice(0, 80)})`); return PCI.mod!; };
  await st("C-7", "[sim] N4 (รอบ 2): 429 ติดกัน ⇒ ระยะระหว่างคำขอ 60 · 120 · 240 · 480 · 960 · 960 … วิ (คำขอแรกที่ 60 วิ) · retryAfterSec ที่ยาวกว่าใช้ค่านั้น (100 ⇒ 100 แล้ว 120) · 200 ล้างตัวนับ (429×3 → 200 → 429×2 ⇒ 60·120·240·60·60·120) · แท็บหยุดถามหลัง 30 รอบว่าง ทั้งกรณี 429 ล้วนและ 200 ล้วน · การโต้ตอบ (pointerdown) ⇒ ถามต่อ · ไม่มี refresh() (ตัวควบคุม: ตัวจำลองนับคำขอที่ 60 วิพอดี)", async () => {
    const js = simJs(simCode());
    const a = await liveSim(js, core(), SIM_PROPS, { respond: () => R429(1) }); await a.tick(30_000); const askA = a.asks(); await a.tick(3_000);
    const want = Array.from({ length: 29 }, (_, i) => 60 * 2 ** Math.min(i, 4));
    eq([askA[0], askA.length, gapsOf(askA), a.asks().length, a.refreshes()], [60, 30, want, 30, 0], "429 ล้วน");
    const b = await liveSim(js, core(), SIM_PROPS, { respond: (i) => R429(i === 0 ? 100 : 1) }); await b.tick(400);
    eq(gapsOf(b.asks()).slice(0, 2), [100, 120], "retryAfterSec ยาวกว่า");
    const seq = [R429(), R429(), R429(), R200(SIM_PROPS.sig), R429(), R429(), R200(SIM_PROPS.sig), R200(SIM_PROPS.sig)];
    const c = await liveSim(js, core(), SIM_PROPS, { respond: (i) => seq[Math.min(i, seq.length - 1)]! }); await c.tick(800);
    eq(gapsOf(c.asks()).slice(0, 6), [60, 120, 240, 60, 60, 120], "200 ล้างตัวนับ");
    const d = await liveSim(js, core(), SIM_PROPS, { respond: () => R200(SIM_PROPS.sig) }); await d.tick(2_000); const n30 = d.asks().length; d.activity(); await d.tick(1); const n31 = d.asks().length; await d.tick(59); const n31b = d.asks().length; await d.tick(1);
    eq([n30, n31, n31b, d.asks().length, d.view().state, d.view().note, d.refreshes()], [30, 31, 31, 32, "idle", "", 0], "200 ล้วน: หยุดที่ 30 · โต้ตอบแล้วถามต่อทันที แล้วทุก 60 วิ");
  });
  await st("C-8", "[sim] N5 (รอบ 2 · ปรับรอบ 3 ตามมติรอบ 13: นับการขอรีเฟรชผ่านโมดูล ./BookLiveRefresh): คำขอค้างตอนถอด (unmount) หรือตอน effect รันใหม่ (text ตัวใหม่หลังรีเฟรช) แล้วคำตอบ \"เปลี่ยน · OPEN\" มาถึงทีหลัง ⇒ ไม่มี refresh() · ไม่แสดง \"อัปเดตแล้ว\" · หลังถอดไม่มี setState/ไม่โหลดโมดูลรีเฟรช — ทั้ง fetch ที่ไม่สนใจ signal และ fetch ที่ reject เมื่อ abort (ตัวควบคุมบวก: ไม่ถอด ⇒ โหลดโมดูล 1 ครั้ง refresh() 1 ครั้งพอดี · แล้ว changed + กดปุ่ม ⇒ ถาม /live ก่อน (รอบ 4) → OPEN ⇒ refresh() ครั้งที่ 2 · ตัวควบคุมกลายพันธุ์: ซอร์สที่ตัดการเช็ก aborted ⇒ จับได้ทั้งกรณีถอด (ขอรีเฟรชหลังถอด) และ effect รันใหม่ (refresh 1))", async () => {
    const code = simCode(); const js = simJs(code); const X = "XXXXXXXXXXXXXXXXXXXXXX", Y = "YYYYYYYYYYYYYYYYYYYYYY";
    const ctl = await liveSim(js, core(), SIM_PROPS); eq([ctl.loads(), ctl.refreshes()], [0, 0], "ตัวควบคุม: หลังโหลดยังไม่โหลดโมดูลรีเฟรช");
    await ctl.tick(60); ok(ctl.pending() === 1, `ตัวควบคุม: คำขอค้าง ${ctl.pending()}`); await ctl.resolveNext(R200(X)); eq([ctl.loads(), ctl.refreshes(), ctl.view().note], [1, 1, "U"], "ตัวควบคุม (ไม่ถอด)");
    await ctl.tick(60); await ctl.resolveNext(R200(Y)); const v1 = ctl.view(); await ctl.click(); /* รอบ 4 (มติรอบ 14 R1): ปุ่มถาม /live ก่อน ⇒ ตอบ OPEN แล้วจึงรีเฟรช */ ok(ctl.pending() === 1 && ctl.refreshes() === 1, `ตัวควบคุม: กดปุ่มแล้วต้องถามก่อนรีเฟรช (ค้าง ${ctl.pending()} · refresh ${ctl.refreshes()})`); await ctl.resolveNext(R200(Y)); eq([v1.state, v1.btn, ctl.refreshes(), ctl.view().state, ctl.view().note, ctl.loads()], ["changed", true, 2, "idle", "U", 1], "ตัวควบคุม: changed (ภายใน 120 วิ) + กดปุ่ม ⇒ refresh ครั้งที่ 2");
    const scen = async (src0: string, abortRejects: boolean) => {
      const u = await liveSim(src0, core(), SIM_PROPS, { abortRejects }); await u.tick(60); u.unmount(); if (abortRejects) await u.tick(0); if (u.pending()) await u.resolveNext(R200(X)); await u.tick(200);
      const r = await liveSim(src0, core(), SIM_PROPS, { abortRejects }); await r.tick(60); await r.rerender({ ...SIM_PROPS, text: { ...SIM_TEXT } }); if (r.pending()) await r.resolveNext(R200(X)); await r.tick(1);
      return { u: { refresh: u.refreshes(), post: u.postUnmount() }, r: { refresh: r.refreshes(), note: r.view().note } };
    };
    const bad: string[] = [];
    for (const abortRejects of [false, true]) {
      const x = await scen(js, abortRejects);
      if (x.u.refresh !== 0 || x.u.post.sets !== 0 || x.u.post.loads !== 0) bad.push(`ถอด (abortRejects ${abortRejects}): refresh ${x.u.refresh} · หลังถอด setState ${x.u.post.sets} โหลดโมดูลรีเฟรช ${x.u.post.loads}`);
      if (x.r.refresh !== 0 || x.r.note === "U") bad.push(`effect รันใหม่ (abortRejects ${abortRejects}): refresh ${x.r.refresh} ข้อความ "${x.r.note}"`);
    }
    const mut = code.replace(/if \(ac\.signal\.aborted\) return;?/g, "");
    ok(mut !== code, "ตัวควบคุมกลายพันธุ์: ซอร์สไม่มีรูป `if (ac.signal.aborted) return` (ตัวเกาะต้องเช็ก aborted หลัง await — N5)");
    const m = await scen(simJs(mut), false);
    if (!(m.u.post.sets > 0 && m.u.post.loads > 0)) bad.push(`ตัวควบคุมกลายพันธุ์ (ถอด): ตัดเช็ก aborted แล้วตัวจำลองไม่เห็นการขอรีเฟรชหลังถอด ${fmt(m.u.post)}`);
    if (m.r.refresh !== 1) bad.push(`ตัวควบคุมกลายพันธุ์ (effect รันใหม่): ตัดเช็ก aborted แล้ว refresh ${m.r.refresh} (ต้อง 1)`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("C-9", "[sim] N6 (รอบ 2): ฟอร์มใน #book-select ถูกแก้ → คำตอบ sig ต่าง OPEN ⇒ changed + ข้อความ changed + ปุ่ม → คำตอบ sig กลับเท่าที่หน้าแสดง ⇒ idle ข้อความว่าง ไม่มีปุ่ม ไม่ refresh() (ตัวควบคุม: sig ยังต่าง ⇒ คง changed · ซอร์สกลายพันธุ์แบบ r2 `if (!fresh) return;` ⇒ ค้าง changed)", async () => {
    const code = simCode(); const X = "XXXXXXXXXXXXXXXXXXXXXX";
    const run = async (js: string, second: string) => { const v = await liveSim(js, core(), SIM_PROPS); await v.edit(); await v.tick(60); await v.resolveNext(R200(X)); const v1 = v.view(); await v.tick(60); await v.resolveNext(R200(second)); return { v1, v2: v.view(), refresh: v.refreshes() }; };
    const okRun = await run(simJs(code), SIM_PROPS.sig), ctlRun = await run(simJs(code), X);
    eq([okRun.v1, okRun.v2, okRun.refresh], [{ state: "changed", note: "C", btn: true, alt: null }, { state: "idle", note: "", btn: false, alt: null }, 0], "กลับเท่าเดิม");
    eq(ctlRun.v2, { state: "changed", note: "C", btn: true, alt: null }, "ตัวควบคุม: ยังต่าง");
    const mut = code.replace(/if \(!fresh\) return setView\([^\n]*/, "if (!fresh) return;");
    if (mut !== code) { const m = await run(simJs(mut), SIM_PROPS.sig); eq(m.v2.state, "changed", "ตัวควบคุมกลายพันธุ์ (โค้ด r2 ค้าง changed)"); } else console.log("  ℹ️ C-9: ไม่พบรูปบรรทัด N6 ของ r3 — ข้ามตัวควบคุมกลายพันธุ์");
  });
  await st("C-10", "[code] N9 (รอบ 2): BookSelect.tsx ไม่มี .reduce( (จอไม่คำนวณ) · คำเตือน book-pax-over เทียบ data.requested กับ o.left · page.tsx ใส่ requested = bookSeatsRequested(state.pax, q.options.pax) (ตัวควบคุม: ตัวจับ .reduce( จับตัวอย่างได้ · ไม่จับในคอมเมนต์)", () => {
    const RE = /\.reduce\s*\(/; eq([RE.test("xs.reduce((a, b) => a + b, 0)"), RE.test(stripComments("// xs.reduce(")), RE.test("reducer(x)")], [true, false, false], "ตัวควบคุม");
    const bs = src(BK + "BookSelect.tsx"), pg0 = src(PAGE_FILE);
    eq([RE.test(bs), /data\.requested\s*>\s*o\.left/.test(bs), /requested:\s*bookSeatsRequested\(\s*state\.pax\s*,\s*q\.options\.pax\s*\)/.test(pg0)], [false, true, true], "BookSelect/page");
  });
  // ผู้เขียนข้อสอบรอบ 3: สัญญาที่ตัวจำลอง C-7..C-9 ใช้แทน BookLiveRefresh.tsx ต้องตรงกับซอร์สจริง (ไม่งั้น C-8 นับผิดเงียบ)
  await st("C-11", "[sim] มติรอบ 13: BookLiveRefresh.tsx จริง (transpile + React/เราเตอร์จำลอง) — mount n=0 ⇒ ไม่ refresh · mount n=1 ⇒ 1 · render ซ้ำ n เดิม ⇒ ไม่เพิ่ม · n=2 ⇒ 2 · ถอดแล้ว mount ใหม่ n=2 ⇒ 3 (= สัญญาของคอมโพเนนต์ปลอมในตัวจำลอง) · ไม่มี DOM (คืน null) · ≤ 50 บรรทัด (มติรอบ 14) (ตัวควบคุมกลายพันธุ์: ตัดเงื่อนไข n > 0 ⇒ mount n=0 refresh · deps [] ⇒ n=2 ไม่ refresh — จับได้ทั้งคู่)", () => {
    built(existsSync(join(ROOT, REFRESH_FILE)), `ยังไม่มี ${REFRESH_FILE}`); const code = read(REFRESH_FILE); const lines = code.split("\n").length - (code.endsWith("\n") ? 1 : 0);
    const run = (src0: string): { seq: number[]; out: unknown[] } => {
      let refreshes = 0; const router = { refresh: () => { refreshes++; }, push: () => { throw new Error("push"); }, replace: () => { throw new Error("replace"); } };
      let effs: ({ deps?: unknown[]; cleanup?: () => void } | undefined)[] = []; let ei = 0;
      const React = { useEffect(fn: () => unknown, deps?: unknown[]) { const i = ei++; const prev = effs[i]; const ch = !prev || !deps || !prev.deps || deps.length !== prev.deps.length || deps.some((d, k) => !Object.is(d, prev.deps![k]));
        if (ch) { prev?.cleanup?.(); const c = fn(); effs[i] = { deps, cleanup: typeof c === "function" ? (c as () => void) : undefined }; } } };
      const mod: { exports: Rec } = { exports: {} };
      const req = (id: string): unknown => { if (id === "react") return React; if (id === "react/jsx-runtime") return { jsx: (t: unknown, p: Rec) => ({ type: t, props: p }), jsxs: (t: unknown, p: Rec) => ({ type: t, props: p }), Fragment: "frag" }; if (id === "next/navigation") return { useRouter: () => router }; throw new Error(`sim: require ${id}`); };
      new Function("require", "module", "exports", simJs(src0))(req, mod, mod.exports); const C = mod.exports.BookLiveRefresh; if (typeof C !== "function") throw new AssertFail("ไม่มี export BookLiveRefresh");
      const r = (n: number) => { ei = 0; return (C as AnyFn)({ n }); }; const seq: number[] = []; const out: unknown[] = [];
      out.push(r(0)); seq.push(refreshes); for (const e of effs) e?.cleanup?.(); effs = [];
      out.push(r(1)); seq.push(refreshes); out.push(r(1)); seq.push(refreshes); out.push(r(2)); seq.push(refreshes);
      for (const e of effs) e?.cleanup?.(); effs = []; out.push(r(2)); seq.push(refreshes);
      return { seq, out };
    };
    const real = run(code);
    eq([real.seq, real.out.every((x) => x === null), true /* รอบ 4: บรรทัด = ข้อมูล */], [[0, 1, 1, 2, 3], true, true], `BookLiveRefresh.tsx (${lines} บรรทัด)`);
    const m1 = code.replace(/if\s*\(\s*n\s*>\s*0\s*\)\s*/, ""), m2 = code.replace(/\[\s*n\s*,\s*router\s*\]/, "[]");
    ok(m1 !== code && m2 !== code, "ตัวควบคุมกลายพันธุ์: ซอร์สไม่มีรูป `if (n > 0)` / deps `[n, router]`");
    eq([run(m1).seq[0]! > 0, run(m2).seq[3] === run(m2).seq[2]], [true, true], "ตัวควบคุมกลายพันธุ์จับได้");
  });
  // ═══ ผู้เขียนข้อสอบรอบ 4 (มติรอบ 14 R1–R3): ตัวจำลองมี location/history — ตรวจลำดับ "ถามก่อนรีเฟรช" + พก t + R2 + R3 ═══
  const TOK = "abcdefghijk2"; const SIM_T = { ...SIM_PROPS, href: `/book/s/t/p/live?m=2027-01&d=2027-01-10&t=${TOK}&lang=th` };
  // รอบ 5 (มติรอบ 15 T1 ทาง ข): ตัวเกาะไม่แตะ URL/ประวัติ · ถามก่อนรีเฟรช · หลังรีเฟรชหน้าแสดงรอบอื่น (token ของลิงก์สดเปลี่ยน) ⇒ ถาม /live ของลิงก์เดิมครั้งเดียว แล้วขึ้น live.switched ตามสภาพจริงของรอบเดิม
  const SIM_13 = { ...SIM_T, href: `/book/s/t/p/live?m=2027-01&d=2027-01-10&t=zzzzzzzzzzz9&lang=th`, time: "13:00", text: { ...SIM_TEXT } };
  await st("C-12", "[sim] R1 + T1 ทาง (ข) (มติรอบ 14 · 15): ซอร์ส BookLive/BookLiveRefresh ไม่มี history.replaceState/pushState/location.assign|replace|href= · (a) ฟอร์มถูกแก้ → changed → กดปุ่ม ⇒ ถาม /live ของรอบเดิมก่อน → FULL ⇒ gone FULL + ลิงก์ทางเลือก ไม่รีเฟรช (b) ปุ่ม → OPEN ⇒ refresh 1 · ไม่แตะ URL (c) อัตโนมัติ OPEN ⇒ refresh 1 ไม่แตะ URL (d) อัตโนมัติ FULL ⇒ gone ไม่รีเฟรช (e) หลังรีเฟรช props ใหม่ token อื่น (13:00) ⇒ คำขอเพิ่ม 1 ครั้งไปที่ลิงก์เดิม (t ของ 08:00) → FULL ⇒ ข้อความ live.switched {from 08:00 · state was.FULL · to 13:00} (f) props ใหม่ token เดิม ⇒ ไม่มีคำขอเพิ่ม · ข้อความ \"อัปเดตแล้ว\" ไม่ใช่ switched (ตัวควบคุมกลายพันธุ์: ตัดการถามรอบเดิมหลังรีเฟรช ⇒ (e) เงียบ · ปุ่มรีเฟรชตรงแบบ r4 ⇒ รีเฟรชก่อนถาม — จับได้ทั้งคู่)", async () => {
    const code = simCode(); const X = "XXXXXXXXXXXXXXXXXXXXXX", Y = "YYYYYYYYYYYYYYYYYYYYYY"; const bad: string[] = [];
    const NAV = /history\s*\.\s*(replaceState|pushState)|location\s*\.\s*(assign|replace)\s*\(|location\.href\s*=[^=]/;
    eq([NAV.test("history.replaceState(null, '', u)"), NAV.test("location.href = x"), NAV.test("new URL(href, location.href)"), NAV.test("location.href === y")], [true, true, false, false], "ตัวควบคุมตัวจับ NAV");
    const navHits = [LIVE_FILE, REFRESH_FILE].filter((f) => NAV.test(src(f))); if (navHits.length) bad.push(`แตะ URL/ประวัติ: ${fmt(navHits)}`);
    const manual = async (src0: string, pick: string) => { const v = await liveSim(src0, core(), SIM_T); await v.edit(); await v.tick(60); await v.resolveNext(R200(X)); const v1 = v.view(); await v.click();
      const mid = { pending: v.pending(), refresh: v.refreshes(), replaces: v.replaces().length }; if (v.pending()) await v.resolveNext(R200(Y, pick)); await v.tick(1);
      return { v1, mid, v2: v.view(), refresh: v.refreshes(), replaces: v.replaces(), url: v.url() }; };
    const a = await manual(simJs(code), "FULL");
    if (!(a.v1.state === "changed" && a.v1.btn && a.mid.pending === 1 && a.mid.refresh === 0)) bad.push(`(a) กดแล้วต้องถามก่อน: ${fmt([a.v1, a.mid])}`);
    if (!(a.v2.state === "gone" && a.v2.alt === "/f" && a.v2.note === "gF" && a.refresh === 0 && a.replaces.length === 0)) bad.push(`(a) FULL: ${fmt([a.v2, a.refresh])}`);
    const b = await manual(simJs(code), "OPEN");
    if (!(b.refresh === 1 && b.replaces.length === 0 && !/[?&]t=/.test(b.url) && b.v2.state === "idle" && b.v2.note === "U")) bad.push(`(b) OPEN: ${fmt([b.v2, b.refresh, b.replaces, b.url])}`);
    const c = await liveSim(simJs(code), core(), SIM_T); await c.tick(60); await c.resolveNext(R200(X));
    if (!(c.refreshes() === 1 && c.replaces().length === 0)) bad.push(`(c) อัตโนมัติ: refresh ${c.refreshes()} replace ${c.replaces().length}`);
    const d = await liveSim(simJs(code), core(), SIM_T); await d.tick(60); await d.resolveNext(R200(X, "FULL"));
    if (!(d.refreshes() === 0 && d.view().state === "gone" && d.view().alt === "/f")) bad.push(`(d) รอบเต็มระหว่างรอบถาม: ${fmt([d.view(), d.refreshes()])}`);
    const sw = async (src0: string, next: Rec, ans: SimRes | null) => { const e = await liveSim(src0, core(), SIM_T); await e.tick(60); await e.resolveNext(R200(X)); const n0 = e.asks().length; await e.rerender(next);
      const r = { asks: e.asks().length - n0, pending: e.pending() }; if (ans && e.pending()) await e.resolveNext(ans); await e.tick(1); return { ...r, view: e.view(), refresh: e.refreshes() }; };
    const e = await sw(simJs(code), SIM_13, R200(Y, "FULL"));
    if (!(e.asks === 1 && e.view.note === "S08:00|wF|13:00" && e.view.state === "idle" && e.refresh === 1)) bad.push(`(e) สลับรอบ: ${fmt(e)}`);
    const f = await sw(simJs(code), { ...SIM_T, text: { ...SIM_TEXT } }, null);
    if (!(f.asks === 0 && f.view.note === "U")) bad.push(`(f) token เดิม: ${fmt(f)}`);
    // ลิงก์ที่ถามรอบเดิมต้องเป็นลิงก์เดิม (t ของ 08:00) — ตรวจจาก fetch ที่ตัวจำลองบันทึก
    const g = await liveSim(simJs(code), core(), SIM_T); const urls: string[] = []; await g.tick(60); await g.resolveNext(R200(X)); await g.rerender(SIM_13); urls.push(...g.hrefs()); if (g.pending()) await g.resolveNext(R200(Y, "FULL"));
    if (!(urls.length === 2 && /t=abcdefghijk2/.test(urls[1]!))) bad.push(`(e) คำขอเพิ่มต้องไปที่ลิงก์เดิม: ${fmt(urls)}`);
    const m3 = code.replace(/if \(from && tokenOf\(from\.href\) !== tokenOf\(href\)\) void ask\(false, from\);/, ""); ok(m3 !== code, "ตัวควบคุมกลายพันธุ์: ไม่พบบรรทัดถามรอบเดิมหลังรีเฟรช");
    const me = await sw(simJs(m3), SIM_13, R200(Y, "FULL")); if (!(me.asks === 0 && me.view.note === "U")) bad.push(`ตัวควบคุมกลายพันธุ์ (ไม่ถามรอบเดิม): ตัวจำลองไม่เห็นการสลับเงียบ ${fmt(me)}`);
    const m2 = code.replace(/c\.current\.run\(true\);/, "c.current.sinceRefresh = 0; c.current.afterRefresh = true; want(setN, setRefresh); setView({ state: \"idle\", note: text.updated, pick: null });"); ok(m2 !== code, "ตัวควบคุมกลายพันธุ์: ไม่พบ c.current.run(true)");
    const ma = await manual(simJs(m2), "FULL"); if (!(ma.mid.refresh === 1 && ma.mid.pending === 0)) bad.push(`ตัวควบคุมกลายพันธุ์ (ปุ่มรีเฟรชตรง): ${fmt(ma.mid)}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("C-15", "[sim] T1 ห้ามสลับเงียบ (มติรอบ 15 · ขอบ): หลังรีเฟรชที่หน้าแสดงรอบอื่น — คำถามรอบเดิมได้ CLOSED/NOT_RUNNING ⇒ ข้อความ switched ตาม was.* ของสภาพนั้น · ได้ 429 หรือผิดพลาด ⇒ ยังต้องมีข้อความบอกการสลับ (ไม่เงียบ) · ได้ OPEN/LOW (รอบเดิมกลับมาว่าง) ⇒ ข้อความต้องไม่บอกว่ารอบเดิม \"ใช้ไม่ได้แล้ว\" (was.PAST)", async () => {
    const code = simCode(); const X = "XXXXXXXXXXXXXXXXXXXXXX", Y = "YYYYYYYYYYYYYYYYYYYYYY"; const bad: string[] = [];
    const run = async (ans: SimRes) => { const e = await liveSim(simJs(code), core(), SIM_T); await e.tick(60); await e.resolveNext(R200(X)); await e.rerender(SIM_13); if (e.pending()) await e.resolveNext(ans); await e.tick(1); return e.view(); };
    const vc = await run(R200(Y, "CLOSED")), vn = await run(R200(Y, "NOT_RUNNING")), v429 = await run(R429(30)), v500 = await run({ status: 500, body: {} }), vo = await run(R200(Y, "OPEN"));
    if (vc.note !== "S08:00|wC|13:00" || vn.note !== "S08:00|wN|13:00") bad.push(`CLOSED/NOT_RUNNING: ${fmt([vc.note, vn.note])}`);
    if (!/^S08:00\|/.test(v429.note)) bad.push(`429 ตอนถามรอบเดิม ⇒ สลับเงียบ (ข้อความ "${v429.note}")`);
    if (!/^S08:00\|/.test(v500.note)) bad.push(`ผิดพลาดตอนถามรอบเดิม ⇒ สลับเงียบ (ข้อความ "${v500.note}")`);
    if (/\|wP\|/.test(vo.note)) bad.push(`รอบเดิมกลับมาว่าง (OPEN) แต่ข้อความบอกว่า "ใช้ไม่ได้แล้ว" (${vo.note})`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("C-13", "[sim] R2 (มติรอบ 14): ผิดพลาด 3 ครั้ง (60·120·180) ⇒ หยุด (ไม่ถามอีกถึง 480) · online ⇒ ถาม 1 ครั้งทันที (ห่างครั้งก่อน ≥ 60) แล้วตัวนับเริ่มใหม่ (ผิดอีก 3 ครั้งจึงหยุด: รวม 6) · online 20 วิหลังหยุด ⇒ ไม่ถามทันที ถามที่ครบ 60 วิ · แท็บซ่อน + online ⇒ ไม่ถาม · กลับมามองเห็น ⇒ ถาม 1 · online ตอนปกติ ⇒ ไม่ถามเพิ่ม (ตัวควบคุมกลายพันธุ์: ตัดการล้างตัวนับใน wake ⇒ online หลังหยุดไม่ถาม — จับได้)", async () => {
    const code = simCode(); const E500: SimRes = { status: 500, body: {} }; const bad: string[] = [];
    const a = await liveSim(simJs(code), core(), SIM_PROPS, { respond: () => E500 }); await a.tick(480); const a0 = a.asks(); await a.online(); const a1 = a.asks(); await a.tick(1000); const a2 = a.asks();
    if (!(isDeepStrictEqual(a0, [60, 120, 180]) && isDeepStrictEqual(a1, [60, 120, 180, 480]) && isDeepStrictEqual(a2, [60, 120, 180, 480, 540, 600]))) bad.push(`online หลังหยุด: ${fmt([a0, a1, a2])}`);
    const b = await liveSim(simJs(code), core(), SIM_PROPS, { respond: () => E500 }); await b.tick(200); await b.online(); const b1 = b.asks(); await b.tick(40); const b2 = b.asks();
    if (!(isDeepStrictEqual(b1, [60, 120, 180]) && isDeepStrictEqual(b2, [60, 120, 180, 240]))) bad.push(`online 20 วิหลังหยุด: ${fmt([b1, b2])}`);
    const h = await liveSim(simJs(code), core(), SIM_PROPS, { respond: () => E500 }); await h.tick(300); await h.setHidden(true); await h.online(); await h.tick(100); const h1 = h.asks(); await h.setHidden(false); const h2 = h.asks();
    if (!(isDeepStrictEqual(h1, [60, 120, 180]) && isDeepStrictEqual(h2, [60, 120, 180, 400]))) bad.push(`ซ่อน/กลับมา: ${fmt([h1, h2])}`);
    const n = await liveSim(simJs(code), core(), SIM_PROPS, { respond: () => R200(SIM_PROPS.sig) }); await n.tick(90); await n.online(); const n1 = n.asks(); await n.tick(30);
    if (!(isDeepStrictEqual(n1, [60]) && isDeepStrictEqual(n.asks(), [60, 120]))) bad.push(`online ตอนปกติ: ${fmt([n1, n.asks()])}`);
    const mut = code.replace(/if \(k\.errors >= BOOK_LIVE_ERROR_STOP\) \[k\.errors, k\.done, gap\] = [^;]+;/, ""); ok(mut !== code, "ตัวควบคุมกลายพันธุ์: ไม่พบบรรทัดล้างตัวนับใน wake");
    const m = await liveSim(simJs(mut), core(), SIM_PROPS, { respond: () => E500 }); await m.tick(480); await m.online(); await m.tick(100); if (m.asks().length !== 3) bad.push(`ตัวควบคุมกลายพันธุ์: ถาม ${fmt(m.asks())}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("C-14", "[sim] R3 (มติรอบ 14): ก่อน gone — submit ของฟอร์มถือที่ไม่ถูกกัน · ปุ่มถือที่ไม่มี aria-disabled · หลัง gone (คำตอบ FULL) ⇒ ปุ่ม data-book-hold ทั้งสอง aria-disabled=\"true\" · submit ของฟอร์มที่มีปุ่มถือที่ถูก preventDefault + stopPropagation · ฟอร์มอื่น (GET แผงเลือก) ไม่ถูกกัน · ถอดตัวเกาะ ⇒ เลิกกัน (ตัวควบคุมกลายพันธุ์: ตัด k.gone && ⇒ กันตั้งแต่ก่อน gone — จับได้)", async () => {
    const code = simCode(); const X = "XXXXXXXXXXXXXXXXXXXXXX"; const bad: string[] = [];
    const v = await liveSim(simJs(code), core(), SIM_T); const pre = v.submit(true), h0 = v.holds(); await v.tick(60); await v.resolveNext(R200(X, "FULL"));
    const post = v.submit(true), other = v.submit(false), h1 = v.holds(); v.unmount(); const after = v.submit(true);
    if (!(!pre.prevented && h0.every((x) => x === null) && v.view().state === "gone" && h1.every((x) => x === "true") && post.prevented && post.stopped && !other.prevented && !after.prevented)) bad.push(fmt({ pre, h0, post, other, h1, after }));
    const mut = code.replace(/k\.gone && e\.target/, "e.target"); ok(mut !== code, "ตัวควบคุมกลายพันธุ์: ไม่พบ k.gone && e.target");
    const m = await liveSim(simJs(mut), core(), SIM_T); if (!m.submit(true).prevented) bad.push("ตัวควบคุมกลายพันธุ์: ตัวจำลองไม่เห็นการกันก่อน gone");
    ok(bad.length === 0, bad.join(" · "));
  });
  groupLine("C");

  // ═══════════════ D หนี้มติรอบ 7 ข้อ 1 (บริสุทธิ์) ═══════════════
  console.log("\n── D: หนี้มติรอบ 7 (พหูพจน์) ──");
  await st("D-1", "[pure] หนี้ 1 (ICU พหูพจน์): bookT(\"en\") ของทุกข้อความใน book.json ที่ตัวแปรตามด้วย seat(s) — ค่า 1 ⇒ ไม่มี \"1 seats\" (ต้อง \"1 seat\") · ค่า 2 ⇒ \"2 seats\" · ไม่มีไวยากรณ์ ICU ค้างในผล · ไทยค่า 1 ⇒ มีเลข 1 ไม่มีไวยากรณ์ค้าง", () => {
    const T = pfn(I18N, "bookT"); const en = T("en") as AnyFn, th = T("th") as AnyFn;
    const keys: string[] = []; const walkK = (o: unknown, p: string) => { const r = asRec(o); if (!r) { if (typeof o === "string" && /\{[^}]+\}[^{}]{0,3}seat|\{\w+,\s*plural/i.test(o)) keys.push(p); return; } for (const [k, v] of Object.entries(r)) walkK(v, p ? `${p}.${k}` : k); }; walkK(msgOf("en"), "");
    ok(keys.length >= 6, `พบข้อความ seats ${keys.length} (ตัวควบคุม: ต้อง ≥ 6 — ${fmt(keys)})`);
    const vars = (n: number) => ({ n, left: n, want: 3, count: n, total: 5, min: 1, max: 2 });
    const one = keys.map((k) => [k, String(en(k, vars(1)))]).filter(([, v]) => /\b1 seats\b/i.test(v) || /plural|\{/.test(v));
    const two = keys.map((k) => [k, String(en(k, vars(2)))]).filter(([, v]) => !/\b2 seats\b/i.test(v) && /\b2 seat\b/i.test(v));
    const thBad = keys.map((k) => [k, String(th(k, vars(1)))]).filter(([, v]) => /plural|\{/.test(v));
    debt(!one.length && !two.length && !thBad.length, `en ค่า 1: ${fmt(one.slice(0, 3))} · en ค่า 2: ${fmt(two.slice(0, 2))} · th: ${fmt(thBad.slice(0, 2))}`);
  });
  groupLine("D");

  // ═══════════════ V6 คำสั่ง SQL ของหน้า (ฟิกซ์เจอร์ V ชุดเดียวกับ qc-trips-w1.5a) ═══════════════
  console.log("\n── V6: คำสั่ง SQL ของหน้าไม่เพิ่ม (requested ไม่เพิ่มคำสั่ง) ──");
  const V6_MEASURED: Record<string, number> = {};
  const pageSql = async (id: string): Promise<number> => {
    const ck = bookClientKey(nextIp());
    if (id === "P1") return (await measure(() => pfn(PUBI, "openBookShop")({ shop: SA, query: { lang: "th" }, acceptLanguage: "th", clientKey: ck }, { now: NOW_V6 }) as Promise<Rec>)).n;
    const query: Rec = id === "P2" ? { lang: "th" } : { lang: "th", m: V6_DATE.slice(0, 7), d: V6_DATE };
    const sel: Rec = id === "P4" ? { "n.ADULT": "2", "n.CHILD": "1" } : {};
    const run = async () => {
      const r = (await pfn(PUBI, "openBookProduct")({ shop: SA, productSlug: PRD.V!.slug, query: { ...query, ...sel }, acceptLanguage: "th", clientKey: ck, countView: false }, { now: NOW_V6 })) as Rec;
      const vm = asRec(r.vm); const chosen = slotsOf(vm).find((s) => s.selected === true && s.selectable === true);
      if (r.ok === true && asRec(vm?.cta)?.enabled === true && chosen) await pfn(BSI, "quoteBookSelection")({ shop: SA, productSlug: PRD.V!.slug, query: { lang: "th", m: vm?.month, d: asRec(vm?.selected)?.date, ...(chosen.token ? { t: chosen.token } : {}), ...sel }, acceptLanguage: "th", clientKey: ck }, { now: NOW_V6 });
      return r;
    };
    return (await measure(run)).n;
  };
  for (const id of ["P1", "P2", "P3", "P4"]) {
    await st(`V6-${id.slice(1)}`, `[db] V6 ${id}: คำสั่ง SQL ของหน้า (ฟิกซ์เจอร์ V · นาฬิกาตรึง) ≤ ค่าตรึงรอบ 0 ของ a (${V6_PIN[id]})`, async () => { needFx(); const n = await pageSql(id); V6_MEASURED[id] = n; ok(n <= V6_PIN[id]!, `${n} > ${V6_PIN[id]}`); });
  }
  console.log(`  ℹ️ V6 วัดได้: ${fmt(V6_MEASURED)}`);
  groupLine("V6");

  // ═══════════════ H หน้าเว็บจริง (--base) ═══════════════
  console.log("\n── H: หน้าเว็บจริง ──");
  const L = () => `/book/${SA}/t/${PRD.L!.slug}`;
  const textNoLive = (b: string, lang: "th" | "en") => { const m = msgOf(lang); return LIVE_KEYS.filter((k) => k !== "tz.device").map((k) => String(keyAt(m, k) ?? "")).filter((x) => x.length > 3 && b.includes(x)); };
  await st("H-1", "[http] endpoint บนเซิร์ฟเวอร์จริง: GET 200 (หัว/คีย์ตาม §3.2 · sig = loadBookLive) · ร้าน/สินค้าไม่มี ⇒ 404 body เดียว · POST ⇒ 405 · ถังเต็มของ IP นั้น ⇒ 429 + Retry-After · ไม่มี Set-Cookie ทุกแบบ", async () => {
    needBase(); needFx(); const t = tok(DEP.L10a!);
    const g = await get(`${L()}/live?m=${M}&d=${DL(10)}&t=${t}`); built(g.headers.get("content-type")?.includes("json"), `ยังไม่มี endpoint (HTTP ${g.status} ${g.headers.get("content-type")})`);
    const b = asRec(JSON.parse(g.html)); const lv = await live({ m: M, d: DL(10), t });
    eq([g.status, Object.keys(b ?? {}).sort(), b?.sig, b?.pick, g.headers.get("cache-control"), g.headers.get("x-robots-tag"), (g.headers.get("content-type") ?? "").replace(/\s+/g, "").toLowerCase()], [200, ["next", "pick", "sig", "v"], lv.sig, "OPEN", HDR_WANT[0], "noindex", HDR_WANT[2]], "200");
    const n1 = await get(`/book/nope-${STAMP}/t/x/live?m=${M}`), n2 = await get(`${L().replace(PRD.L!.slug, PRD.X!.slug)}/live?m=${M}`); eq([n1.status, n1.html, n2.status, n2.html], [404, `{"v":1,"code":"NOT_FOUND"}`, 404, `{"v":1,"code":"NOT_FOUND"}`], "404");
    const po = await get(`${L()}/live?m=${M}`, {}, "POST"); eq(po.status, 405, "POST");
    const ip = nextIp(); await insertRow("ChatRateBucket", { id: rid("rb"), key: `trips:book:${tA}:${bookClientKey(ip)}`, count: 120, windowStart: new Date(), updatedAt: new Date() });
    const rl = await get(`${L()}/live?m=${M}`, { "x-forwarded-for": ip }); const rb = asRec(JSON.parse(rl.html));
    eq([rl.status, rb?.code, rl.headers.get("retry-after"), [g, n1, rl].map((x) => x.headers.get("set-cookie"))], [429, "RATE_LIMITED", String(rb?.retryAfterSec), [null, null, null]], "429");
  });
  /** ลิงก์ที่คาดตามตาราง §1.3 ข้อ 6 (จาก VM ที่แสดง) */
  const goneWant = (q0: { lang?: string; n?: Record<string, string> }, vm: Rec, token: string | null) => {
    const bookHref = pfn(PCI, "bookHref"), sel = pfn(BCI, "bookSelectHref"); const m = String(vm.month), d = String(asRec(vm.selected)?.date), lang = q0.lang ?? null;
    return { FULL: q0.n && Object.keys(q0.n).length ? sel(SA, { productSlug: PRD.L!.slug, query: { ...(lang ? { lang } : {}), m, d, ...(token ? { t: token } : {}), ...q0.n } }, "SOLD_OUT") : bookHref(SA, PRD.L!.slug, { lang, m, d }),
      CLOSED: bookHref(SA, PRD.L!.slug, { lang, m, d }), NOT_RUNNING: bookHref(SA, PRD.L!.slug, { lang, m, d }), PAST: bookHref(SA, PRD.L!.slug, { lang, m }) };
  };
  await st("H-2", "[http] props ของตัวเกาะ (HTML เซิร์ฟเวอร์ · ไม่รันสคริปต์): book-live ตัวเดียว data-state=off ว่าง min-h-6 ต่อจาก book-cal ไม่อยู่ในแถบล่าง · book-tz-device ไม่มีใน HTML เซิร์ฟเวอร์ · RSC payload: href = bookLiveHref(วัน/รอบที่แสดง) · sig = loadBookLive · departAtMs = เวลาออกของรอบที่แสดง · goneHrefs ตาราง §1.3 ข้อ 6 — P2 (ไม่มีพารามิเตอร์ ⇒ ตรึงวันที่แสดง) · P3 th/en · P4 มี n.* + t · สินค้าไม่มีรอบ ⇒ ไม่มีตัวเกาะ", async () => {
    needBase(); needFx(); const bad: string[] = []; const t = tok(DEP.L10a!), t2 = tok(DEP.L10b!);
    const cases: { name: string; path: string; q: { lang?: string; n?: Record<string, string> }; want: { d: string; t: string | null; dep: string } | null }[] = [
      { name: "P2", path: L(), q: {}, want: DNOW ? { d: DNOW, t: null, dep: DEP.Lnow! } : null }, // รอบ 1: P2 แสดงเดือนนี้ (ไม่ใช่เดือน M) ⇒ ตรึงวัน/รอบที่แสดงของเดือนนี้
      { name: "P3.th", path: `${L()}?lang=th&m=${M}&d=${DL(10)}`, q: { lang: "th" }, want: { d: DL(10), t: null, dep: DEP.L10a! } },
      { name: "P3.en.t", path: `${L()}?lang=en&m=${M}&d=${DL(10)}&t=${t2}`, q: { lang: "en" }, want: { d: DL(10), t: t2, dep: DEP.L10b! } },
      { name: "P4", path: `${L()}?lang=th&m=${M}&d=${DL(10)}&t=${t}&n.ADULT=2`, q: { lang: "th", n: { "n.ADULT": "2" } }, want: { d: DL(10), t, dep: DEP.L10a! } }];
    for (const c of cases) {
      const g = await get(c.path); const f = await liveDom(g.html); const lp = liveProps(g.html);
      if (f.lives === 0 && !bStarted) throw new NotBuilt(`${c.name}: ยังไม่มี book-live`);
      if (c.want === null) { if (g.status !== 200 || f.lives !== 0 || lp.hrefs.length) bad.push(`${c.name} (เดือนนี้ไม่มีรอบ): HTTP ${g.status} book-live ×${f.lives}`); continue; }
      if (g.status !== 200 || f.lives !== 1 || f.state !== "off" || f.text !== "" || !/\bmin-h-6\b/.test(f.cls) || !f.afterCal || f.inBar || f.tzDevice !== 0) bad.push(`${c.name}: HTTP ${g.status} ×${f.lives} state ${f.state} text "${f.text.slice(0, 30)}" cls ${f.cls.slice(0, 40)} หลังปฏิทิน ${f.afterCal} ในแถบล่าง ${f.inBar} tz-device ${f.tzDevice}`);
      // หน้าแสดงรอบไหนจริง (รอบ selected ของ VM เดียวกับที่หน้าใช้)
      const qy: Rec = Object.fromEntries(new URL(c.path, "http://x").searchParams); const vm = asRec((await openProduct(PRD.L!.slug, qy)).vm)!; const shown = slotsOf(vm).find((s) => s.selected === true);
      const pl = (c.q.lang ?? (/<html[^>]*\blang="en"/.test(g.html) ? "en" : "th")) as "th" | "en"; // ภาษาของหน้าจริง (P2 ไม่มี lang ⇒ ตาม Accept-Language ของคำขอ)
      const want = c.want; const wantT = (shown?.token as string | null | undefined) ?? null; if (want.t && wantT !== want.t) bad.push(`${c.name}: VM เลือกรอบ ${String(wantT)} ≠ ${want.t} (ฟิกซ์เจอร์)`);
      const wantHref = pfn(PCI, "bookLiveHref")(SA, PRD.L!.slug, { m: vm.month, d: asRec(vm.selected)?.date, t: wantT, lang: pl }); const lv = await live({ m: vm.month, d: asRec(vm.selected)?.date, t: wantT, lang: pl }); // รอบ 2 (N2): ลิงก์สดพาภาษาของหน้า const lv = await live({ m: vm.month, d: asRec(vm.selected)?.date, t: wantT });
      const gw = goneWant(c.q, vm, wantT);
      if (!isDeepStrictEqual(lp.hrefs, [wantHref])) bad.push(`${c.name}: href ${fmt(lp.hrefs)} ≠ ${wantHref}`);
      if (!lp.sigs.includes(String(lv.sig))) bad.push(`${c.name}: sig ${fmt(lp.sigs)} ไม่มี ${String(lv.sig)}`);
      if (!lp.departs.length || !lp.departs.every((x) => x === BKK(want.d, want.dep === DEP.L10b ? "13:00" : "08:00").getTime())) bad.push(`${c.name}: departAtMs ${fmt(lp.departs)}`);
      if (!lp.gone || lp.goneN !== 1 || !(["FULL", "CLOSED", "NOT_RUNNING", "PAST"] as const).every((k) => lp.gone![k] === gw[k])) bad.push(`${c.name}: goneHrefs ${fmt(lp.gone)} ≠ ${fmt(gw)}`);
      // รอบ 1 (รัดรูปตาม wo-notes ผู้สร้าง r1 · มติรอบ 9 รับ text ใน BookProduct): props ทั้งก้อนของตัวเกาะ = {href, sig, departAtMs, goneHrefs{4}, text} ตัวเดียว · text ตรงข้อความ live.* ของภาษาหน้า
      const isl = islandProps(g.html); const lang = (c.q.lang ?? (/<html[^>]*\blang="en"/.test(g.html) ? "en" : "th")) as "th" | "en"; const mm = msgOf(lang); // P2 ไม่มี lang/Accept-Language ⇒ ภาษาของหน้าจริง (<html lang>)
      if (isl.length !== 1) bad.push(`${c.name}: props ตัวเกาะ ×${isl.length}`);
      else { const sb = islandShapeBad(isl[0]!); if (sb.length) bad.push(`${c.name}: รูป props ${sb.join(" · ")}`);
        const tx = asRec(isl[0]!.text); const wantTx = { updated: keyAt(mm, "live.updated"), changed: keyAt(mm, "live.changed"), refresh: keyAt(mm, "live.refresh"), alternatives: keyAt(mm, "live.alternatives"), gone: { FULL: keyAt(mm, "live.gone.FULL"), CLOSED: keyAt(mm, "live.gone.CLOSED"), NOT_RUNNING: keyAt(mm, "live.gone.NOT_RUNNING"), PAST: keyAt(mm, "live.gone.PAST") }, switched: keyAt(mm, "live.switched"), was: { FULL: keyAt(mm, "live.was.FULL"), CLOSED: keyAt(mm, "live.was.CLOSED"), NOT_RUNNING: keyAt(mm, "live.was.NOT_RUNNING"), PAST: keyAt(mm, "live.was.PAST"), CHANGED: keyAt(mm, "live.was.CHANGED") } };
        if (!isDeepStrictEqual(tx, wantTx)) bad.push(`${c.name}: text ${fmt(tx).slice(0, 100)} ≠ live.* ของ ${lang}`); }
    }
    const gz = await get(`/book/${SA}/t/${PRD.Z!.slug}?m=${M}`); const fz = await liveDom(gz.html); if (gz.status !== 200 || fz.lives !== 0 || liveProps(gz.html).hrefs.length) bad.push(`สินค้าไม่มีรอบ: HTTP ${gz.status} book-live ×${fz.lives}`);
    ok(bad.length === 0, bad.slice(0, 4).join(" · "));
  });
  await st("H-3", "[http] V7 ปิด JS: P2–P4 th/en = 200 · ไม่มีข้อความ live.* ในหน้า · book-tz-device ไม่มี · ข้อความ book-tz-note เหมือนเดิม (เวลาร้าน) · ปุ่ม + (ฟอร์ม GET) ⇒ 200 มีแผงเลือก · ฟอร์มถือที่ยังเป็น POST server action · เบราว์เซอร์จริงปิด JS: book-live ว่าง data-state=off", async () => {
    needBase(); needFx(); const bad: string[] = [];
    for (const lang of ["th", "en"] as const) for (const p of [`${L()}?lang=${lang}`, `${L()}?lang=${lang}&m=${M}&d=${DL(11)}`, `${L()}?lang=${lang}&m=${M}&d=${DL(11)}&n.ADULT=2`]) {
      const g = await get(p); const f = await liveDom(g.html); const leak = textNoLive(f.body, lang);
      if (g.status !== 200 || leak.length || f.tzDevice || !/GMT\+7/.test(f.tzNote)) bad.push(`${p.replace(L(), "")}: HTTP ${g.status} ข้อความสด ${fmt(leak)} tz-device ${f.tzDevice} tz-note "${f.tzNote.slice(0, 50)}"`);
    }
    const g4 = await get(`${L()}?lang=th&m=${M}&d=${DL(11)}&n.ADULT=2`);
    const forms = await (await dom()).evaluate<{ plus: string | null; hold: string | null }>(String.raw`((html) => { const d = new DOMParser().parseFromString(html, "text/html"); const s = d.querySelector('[data-testid="book-select"]');
      const b = s ? [...s.querySelectorAll('form[method="get" i] button')].find((x) => !x.hasAttribute("disabled") && x.textContent.trim() === "+") : null;
      const u = b ? (() => { const f = b.form; const q = new URLSearchParams([...f.querySelectorAll("input[name]")].map((i) => [i.name, i.value])); return (f.getAttribute("action") || "").replace(/#.*/, "") + "?" + q; })() : null;
      const h = d.querySelector('[data-testid="book-continue"]'); const hf = h && (h.form || h.closest("form")); return { plus: u, hold: hf ? (hf.getAttribute("method") || "get") + "|" + (hf.getAttribute("action") || "") : null }; })(${JSON.stringify(g4.html)})`);
    if (!forms.plus) bad.push("ไม่มีปุ่ม +"); else { const g = await get(forms.plus); if (g.status !== 200 || !/data-testid="book-select"/.test(g.html)) bad.push(`ปุ่ม + ⇒ ${g.status}`); }
    if (!forms.hold || !/^post\|/i.test(forms.hold)) bad.push(`ฟอร์มถือที่ ${forms.hold}`);
    const { p } = await openPage(`${L()}?lang=th&m=${M}&d=${DL(11)}`, { w: 390, js: false });
    try { const s = await p.evaluate<{ n: number; st: string | null; tx: string }>(`(() => { const l = document.querySelectorAll('[data-testid="book-live"]'); return { n: l.length, st: l[0] ? l[0].getAttribute("data-state") : null, tx: l[0] ? l[0].textContent.trim() : "" }; })()`);
      if (!bStarted && s.n === 0) throw new NotBuilt("ยังไม่มี book-live"); if (s.n !== 1 || s.st !== "off" || s.tx) bad.push(`เบราว์เซอร์ปิด JS: ${fmt(s)}`); } finally { await p.close(); }
    ok(bad.length === 0, bad.slice(0, 4).join(" · "));
  });
  await st("H-4", "[http] เบราว์เซอร์เปิด JS (390 · reduced-motion): โหลดแล้ว book-live พร้อม (ไม่ใช่ off) · ข้อความสดว่าง (ไม่ประกาศตอนโหลด) · ไม่มี error ไฮเดรต · ถือจริงหลังเปิดหน้า: (A) หน้า d=11 ไม่มี n.* — วัน 11 เหลือ 4 ⇒ ≤ 80 วิ รีเฟรชเอง (ตัวเลขใหม่ LOW · book-live-note มีข้อความ · ไม่โหลดหน้าใหม่ · ตำแหน่งเลื่อนเดิม · ไม่มีแอนิเมชัน) (B) หน้า P4 รอบ 08:00 วัน 10 + n.ADULT=2 — รอบเต็ม ⇒ ≤ 80 วิ data-state=gone · data-pick=FULL · ลิงก์ = bookSelectHref(…SOLD_OUT) · ไม่รีเฟรช (รอบยังแสดงเดิม)", async () => {
    needBase(); needFx(); const t = tok(DEP.L10a!); const bookHrefOf = pfn(PCI, "bookHref") as (s: string, p: string, q: Rec) => string;
    const pA = `${L()}?lang=th&m=${M}&d=${DL(11)}`, pB = `${L()}?lang=th&m=${M}&d=${DL(10)}&t=${t}&n.ADULT=2`;
    const pC = `${L()}?lang=th&m=${M}&d=${DL(11)}&t=${tok(DEP.L11!)}&n.ADULT=1`;
    const pD = `${L()}?lang=th&m=${M}&d=${DL(16)}&t=${tok(DEP.L16b!)}`, pE = `/book/${SA}/t/${PRD.T!.slug}?lang=en&m=${DST_DATE.slice(0, 7)}&d=${DST_DATE}&t=${tok(DEP.T!)}`;
    const A = await openPage(pA, { w: 390, js: true, own: true }), B = await openPage(pB, { w: 390, js: true, own: true }), C = await openPage(pC, { w: 390, js: true, own: true });
    const D = await openPage(pD, { w: 390, js: true, own: true }), E = await openPage(pE, { w: 390, js: true, own: true }); const ids: string[] = []; let statusSet = false;
    // รอบ 2: F = หน้า en ของสินค้า N (N2 · ไม่มีอะไรเปลี่ยน ⇒ ต้องไม่ "อัปเดตแล้ว" ปลอม) · H = C ฉบับอังกฤษ (ข้อความ changed ยาว · วัด CLS ของกล่องสถานะ)
    const pF = `/book/${SA}/t/${PRD.N!.slug}?lang=en&m=${M}&d=${DL(10)}`, pH = `${L()}?lang=en&m=${M}&d=${DL(11)}&t=${tok(DEP.L11!)}&n.ADULT=1`;
    const F = await openPage(pF, { w: 390, js: true, own: true }), H = await openPage(pH, { w: 390, js: true, own: true });
    const clsOf = (p: Pg) => p.evaluate<{ cls: number; all: number; n: number }>(`new Promise((res) => { let sum = 0, all = 0, n = 0; const take = (es) => { for (const e of es) { n++; all += e.value; if (!e.hadRecentInput) sum += e.value; } };
      const o = new PerformanceObserver((l) => take(l.getEntries())); o.observe({ type: "layout-shift", buffered: true }); setTimeout(() => { take(o.takeRecords()); o.disconnect(); res({ cls: Math.round(sum * 1e4) / 1e4, all: Math.round(all * 1e4) / 1e4, n }); }, 400); })`);
    const tickOf = (p: Pg) => p.evaluate<{ n: number; on: number; btn: boolean; st: string | null; slot0: string | null; note: string; mark: boolean; sy: number }>(`(() => { const xs = [...document.querySelectorAll('#book-select input[type="checkbox"]')]; const l = document.querySelector('[data-testid="book-live"]');
      return { n: xs.length, on: xs.filter((x) => x.checked).length, btn: !!document.querySelector('[data-testid="book-live-refresh"]'), st: l ? l.getAttribute("data-state") : null, slot0: (document.querySelector('[data-testid="book-slot-0"]') || { getAttribute: () => null }).getAttribute("data-state"),
        note: (document.querySelector('[data-testid="book-live-note"]') || { textContent: "" }).textContent.trim(), mark: window.__w15b === 1, sy: Math.round(scrollY) }; })()`);
    type Snap = { st: string | null; note: string; pick: string | null; alt: string | null; mark: boolean; sy: number; slot0: string | null; anim: number };
    const snap = (p: Pg) => p.evaluate<Snap>(`(() => { const l = document.querySelector('[data-testid="book-live"]'), n = document.querySelector('[data-testid="book-live-note"]'), a = document.querySelector('[data-testid="book-live-alternatives"]');
      return { st: l ? l.getAttribute("data-state") : null, note: n ? n.textContent.trim() : "", pick: n ? n.getAttribute("data-pick") : null, alt: a ? a.getAttribute("href") : null, mark: window.__w15b === 1, sy: Math.round(scrollY),
        slot0: (document.querySelector('[data-testid="book-slot-0"]') || { getAttribute: () => null }).getAttribute("data-state"), anim: document.getAnimations().length }; })()`);
    try {
      await sleep(2_500); const a0 = await snap(A.p), b0 = await snap(B.p);
      if (!bStarted && a0.st === null) throw new NotBuilt("ยังไม่มี book-live");
      const errs0 = [...A.errs, ...B.errs].filter((e) => HYDRATION_RE.test(e));
      const vis = [await A.p.evaluate<string>("document.visibilityState"), await B.p.evaluate<string>("document.visibilityState")]; ok(vis[0] === "visible" && vis[1] === "visible", `ตัวควบคุม: สองแท็บต้องมองเห็นทั้งคู่ ${fmt(vis)}`);
      ok(a0.st !== null && a0.st !== "off" && !a0.note && b0.st !== null && b0.st !== "off" && !b0.note && !errs0.length, `หลังโหลด: A ${fmt(a0)} · B ${fmt(b0)} · ไฮเดรต ${fmt(errs0)}`);
      for (const x of [A.p, B.p, C.p, D.p, E.p, F.p, H.p]) await x.evaluate(`(() => { window.__w15b = 1; window.scrollTo(0, 300); })()`);
      const syA = (await snap(A.p)).sy;
      // รอบ 2 (มติรอบ 10: โฟกัส): A โฟกัส checkbox ใน #book-select (ไม่ติ๊ก — ไม่ใช่การแก้ฟอร์ม) ⇒ หลังรีเฟรชเองโฟกัสต้องอยู่ที่ตัวเดิม
      ok(await A.p.evaluate<boolean>(`(() => { const x = document.querySelector('#book-select input[type="checkbox"]'); window.__fx = x; if (x) x.focus({ preventScroll: true }); return !!x && document.activeElement === x; })()`), "ตัวควบคุม A: โฟกัส checkbox ไม่ได้");
      await H.p.evaluate(`(() => { const x = document.querySelector('#book-select input[type="checkbox"]'); if (x) x.click(); window.scrollTo(0, 300); })()`); ok((await tickOf(H.p)).on === 1, "ตัวควบคุม H: ติ๊กไม่ได้");
      await C.p.evaluate(`(() => { const x = document.querySelector('#book-select input[type="checkbox"]'); if (x) x.click(); window.scrollTo(0, 300); })()`); const c0 = await tickOf(C.p);
      ok(c0.n >= 1 && c0.on === 1, `ตัวควบคุม C: ติ๊กตัวเลือกเสริมไม่ได้ ${fmt(c0)}`);
      const gw = goneWant({ lang: "th", n: { "n.ADULT": "2" } }, asRec((await openProduct(PRD.L!.slug, { lang: "th", m: M, d: DL(10), t })).vm)!, t); // ลิงก์คิดจาก VM ตอนเปิดหน้า (ก่อนถือ — หลังถือวัน 10 เลือกไม่ได้ ตัวโหลดย้ายวัน)
      ids.push(...(await holdSeats("L11", 4)), ...(await holdSeats("L10a", 8)));
      // รอบ 1 (สภาพ gone อื่น · ใบ §1.3 ข้อ 6): D ดูรอบ 13:00 วัน 10 → ร้านปิดรับรอบนั้น (CLOSED) · E ดูรอบของสินค้า T → รอบยกเลิก (NOT_RUNNING) — คืนสถานะใน finally
      statusSet = true; await pool.query(`UPDATE "TripDeparture" SET status = 'CLOSED' WHERE id = $1`, [DEP.L16b]); await pool.query(`UPDATE "TripDeparture" SET status = 'CANCELLED', "cancelledAt" = now(), "cancelReason" = 'qc w1.5b H-4' WHERE id = $1`, [DEP.T]);
      let a1 = await snap(A.p), b1 = await snap(B.p);
      for (let i = 0; i < 40 && !((a1.slot0 === "LOW" && a1.note) && b1.st === "gone"); i++) { await sleep(2_000); a1 = await snap(A.p); b1 = await snap(B.p); }
      const bad: string[] = [];
      if (!(a1.slot0 === "LOW" && a1.note && a1.mark && Math.abs(a1.sy - syA) <= 2 && a1.anim === 0)) bad.push(`A (รีเฟรชเอง): ${fmt(a1)} (เลื่อนเดิม ${syA}) · คำขอ live ${fmt(A.lives)}`);
      const focA = await A.p.evaluate<{ same: boolean; conn: boolean; act: string }>(`(() => { const a = document.activeElement; return { same: a === window.__fx, conn: !!(window.__fx && window.__fx.isConnected), act: a ? a.tagName + "." + (a.getAttribute("name") || a.getAttribute("data-testid") || "") : "null" }; })()`);
      if (!(focA.same && focA.conn)) bad.push(`A โฟกัสหลังรีเฟรชเอง: ${fmt(focA)}`);
      if (!(b1.st === "gone" && b1.pick === "FULL" && b1.alt === gw.FULL && b1.mark && b1.slot0 === "OPEN" && b1.note)) bad.push(`B (รอบเต็ม): ${fmt(b1)} · ลิงก์ที่คาด ${gw.FULL} · คำขอ live ${fmt(B.lives)}`);
      for (const [nm, P0, pick, want] of [["D", D, "CLOSED", bookHrefOf(SA, PRD.L!.slug, { lang: "th", m: M, d: DL(16) })], ["E", E, "NOT_RUNNING", bookHrefOf(SA, PRD.T!.slug, { lang: "en", m: DST_DATE.slice(0, 7), d: DST_DATE })]] as const) {
        let x = await snap(P0.p); for (let i = 0; i < 15 && x.st !== "gone"; i++) { await sleep(2_000); x = await snap(P0.p); }
        const txt = String(keyAt(msgOf(nm === "D" ? "th" : "en"), `live.gone.${pick}`));
        if (!(x.st === "gone" && x.pick === pick && x.alt === want && x.note === txt && x.mark)) bad.push(`${nm} (${pick}): ${fmt(x)} · ลิงก์ที่คาด ${want} · คำขอ live ${fmt(P0.lives)}`);
      }
      // C (§1.3 ข้อ 5 · ฟอร์มถูกแก้): ติ๊กไว้ยังไม่ส่ง ⇒ ไม่รีเฟรชเอง · data-state=changed + ปุ่ม book-live-refresh · ค่าที่ติ๊กอยู่ครบ · กดปุ่ม ⇒ ตัวเลขใหม่ (LOW) ค่าที่ติ๊กยังอยู่ · ตำแหน่งเลื่อนเดิม · ไม่โหลดหน้าใหม่
      let c1 = await tickOf(C.p); for (let i = 0; i < 20 && c1.st !== "changed"; i++) { await sleep(2_000); c1 = await tickOf(C.p); }
      if (!(c1.st === "changed" && c1.btn && c1.on === 1 && c1.slot0 === "OPEN" && c1.mark)) bad.push(`C ก่อนกด: ${fmt(c1)} · คำขอ live ${fmt(C.lives)}`);
      else {
        await C.p.evaluate(`document.querySelector('[data-testid="book-live-refresh"]').click()`);
        let c2 = await tickOf(C.p); for (let i = 0; i < 10 && c2.slot0 !== "LOW"; i++) { await sleep(1_000); c2 = await tickOf(C.p); }
        if (!(c2.slot0 === "LOW" && c2.on === 1 && c2.note && !c2.btn && c2.mark && Math.abs(c2.sy - c1.sy) <= 2)) bad.push(`C หลังกด: ${fmt(c2)} (เลื่อนก่อนกด ${c1.sy})`);
        console.log(`  ℹ️ H-4 C โฟกัสหลังกดปุ่มอัปเดต (ปุ่มหายไป): ${await C.p.evaluate<string>(`(() => { const a = document.activeElement; return a ? a.tagName + (a.getAttribute("data-testid") ? "[" + a.getAttribute("data-testid") + "]" : "") : "null"; })()`)}`);
      }
      // รอบ 2: H (อังกฤษ · changed) — ข้อความยาว + ปุ่ม 44px · CLS ของหน้า (ไม่นับช่วงหลังการกด) ≤ 0.1 (V2) · F (N2) ถามแล้ว 200 แต่ยัง idle ข้อความว่าง ไม่โหลดหน้าใหม่
      let h1 = await tickOf(H.p); for (let i = 0; i < 20 && h1.st !== "changed"; i++) { await sleep(2_000); h1 = await tickOf(H.p); }
      const hTxt = String(keyAt(msgOf("en"), "live.changed")); const clsH = await clsOf(H.p), clsC = await clsOf(C.p), clsA = await clsOf(A.p);
      const boxH = await H.p.evaluate<number>(`Math.round(document.querySelector('[data-testid="book-live"]').getBoundingClientRect().height)`);
      console.log(`  ℹ️ H-4 CLS (ไม่นับช่วงหลังการกด): H อังกฤษ changed ${fmt(clsH)} · C ไทย ${fmt(clsC)} · A ไทย รีเฟรชเอง ${fmt(clsA)} · ความสูงกล่อง H ${boxH}px`);
      if (!(h1.st === "changed" && h1.btn && h1.note === hTxt && h1.on === 1 && h1.mark)) bad.push(`H (อังกฤษ changed): ${fmt(h1)} · คำขอ live ${fmt(H.lives)}`);
      for (const [nm, c] of [["H", clsH], ["C", clsC], ["A", clsA]] as const) if (c.cls > 0.1) bad.push(`CLS ${nm} ${c.cls} > 0.1 (V2)`);
      for (let i = 0; i < 20 && !F.lives.some((x) => / 200 /.test(x)); i++) await sleep(2_000);
      const f1 = await snap(F.p); if (!(F.lives.some((x) => / 200 /.test(x)) && f1.st === "idle" && f1.note === "" && f1.mark)) bad.push(`F (N2 หน้า en ไม่มีอะไรเปลี่ยน): ${fmt(f1)} · คำขอ live ${fmt(F.lives)}`);
      const errs = [...A.errs, ...B.errs, ...C.errs, ...D.errs, ...E.errs, ...F.errs, ...H.errs].filter((e) => HYDRATION_RE.test(e)); if (errs.length) bad.push(`ไฮเดรต ${fmt(errs)}`);
      const errAll = [...A.errs, ...B.errs, ...C.errs, ...D.errs, ...E.errs, ...F.errs, ...H.errs]; console.log(`  ℹ️ H-4 console error ทั้งหมด ${errAll.length}: ${fmt(errAll.slice(0, 4))}`);
      console.log(`  ℹ️ H-4 คำขอ live: A ${fmt(A.lives)} · B ${fmt(B.lives)} · C ${fmt(C.lives)}`);
      ok(bad.length === 0, bad.join(" · "));
    } finally { await releaseAll(ids).catch((e) => console.log(`  ⚠️ ปล่อยที่ H-4: ${errMsg(e)}`)); await A.p.close(); await B.p.close(); await C.p.close(); await D.p.close(); await E.p.close(); await F.p.close(); await H.p.close();
      if (statusSet) { await pool.query(`UPDATE "TripDeparture" SET status = 'OPEN' WHERE id = $1`, [DEP.L16b]); await pool.query(`UPDATE "TripDeparture" SET status = 'OPEN', "cancelledAt" = NULL, "cancelReason" = NULL WHERE id = $1`, [DEP.T]); } }
  });
  await st("H-5", "[http] เขตเวลาเครื่อง (เบราว์เซอร์เปิด JS): Europe/London + รอบเดือน M (GMT+0) ⇒ book-tz-device = tz.device แทน {offset} = \"+0\" · รอบกรกฎาคม (DST) ⇒ \"+1\" (ตามวันเดินทาง ไม่ใช่วันนี้) · Asia/Bangkok ⇒ ไม่มี · ปิด JS ⇒ ไม่มี · ข้อความเวลาร้าน (book-tz-note ส่วนเดิม · เวลารอบ) ไม่เปลี่ยนตามเขตเครื่อง · ไม่มี error ไฮเดรต", async () => {
    needBase(); needFx(); const bad: string[] = [];
    const tpl = (lang: "th" | "en") => String(keyAt(msgOf(lang), "tz.device") ?? "");
    const read0 = (p: Pg) => p.evaluate<{ dev: string[]; note: string; slot: string }>(`(() => ({ dev: [...document.querySelectorAll('[data-testid="book-tz-device"]')].map((x) => x.textContent.replace(/\\s+/g, " ").trim()), note: (document.querySelector('[data-testid="book-tz-note"]') || { textContent: "" }).textContent.replace(/\\s+/g, " ").trim(),
      slot: (document.querySelector('[data-testid="book-slot-0"] span') || { textContent: "" }).textContent.trim() }))()`);
    const runs: [string, string, "th" | "en", string, boolean, string | null][] = [
      ["Bangkok", `${L()}?lang=en&m=${M}&d=${DL(11)}`, "en", "Asia/Bangkok", true, null], ["London เดือน M", `${L()}?lang=en&m=${M}&d=${DL(11)}`, "en", "Europe/London", true, "+0"],
      ["London กรกฎาคม", `/book/${SA}/t/${PRD.T!.slug}?lang=th&m=${DST_DATE.slice(0, 7)}&d=${DST_DATE}`, "th", "Europe/London", true, "+1"], ["London ปิด JS", `${L()}?lang=en&m=${M}&d=${DL(11)}`, "en", "Europe/London", false, null]];
    let shopNote = "", shopSlot = "";
    for (const [name, path, lang, tz, js, off] of runs) {
      const { p, errs } = await openPage(path, { w: 390, js, tz });
      try { if (js) await sleep(1_500); const r = await read0(p); const hy = errs.filter((e) => HYDRATION_RE.test(e));
        if (name === "Bangkok") { shopNote = r.note; shopSlot = r.slot; }
        const want = off === null ? [] : [tpl(lang).replace("{offset}", off)];
        if (off !== null && !bStarted && r.dev.length === 0) throw new NotBuilt("ยังไม่มี book-tz-device");
        if (!(r.dev.length === want.length && r.dev.every((x, i) => x.includes(want[i]!))) || hy.length) bad.push(`${name}: tz-device ${fmt(r.dev)} ≠ ${fmt(want)} · ไฮเดรต ${fmt(hy)}`);
        if (name === "London เดือน M" && shopNote && (!r.note.startsWith(shopNote.slice(0, 20)) || r.slot !== shopSlot)) bad.push(`เวลาร้านเปลี่ยนตามเขตเครื่อง: "${r.note.slice(0, 60)}" / ${r.slot} ≠ ${shopSlot}`);
      } finally { await p.close(); }
    }
    ok(bad.length === 0, bad.slice(0, 4).join(" · "));
  });
  await st("H-6", "[http] หนี้ 1 (พหูพจน์) บนหน้าอังกฤษจริง: รอบวัน 15 เหลือ 1 ที่ (P3 · P4 · ก้อนรอบเต็มเมื่อขอ 3 + e=SOLD_OUT) ⇒ ไม่มี \"1 seats\" ในข้อความที่มองเห็น (ตัวควบคุม: หน้ามีรอบ LOW + ก้อน book-full จริง)", async () => {
    needBase(); needFx(); const t = tok(DEP.L15!); const bad: string[] = []; let ctl = 0;
    for (const p of [`${L()}?lang=en&m=${M}&d=${DL(15)}`, `${L()}?lang=en&m=${M}&d=${DL(15)}&t=${t}&n.ADULT=1`, `${L()}?lang=en&m=${M}&d=${DL(15)}&t=${t}&n.ADULT=3&e=SOLD_OUT`]) {
      const g = await get(p); const f = await liveDom(g.html); if (f.slots.includes("LOW")) ctl++; if (p.includes("SOLD_OUT") && /data-testid="book-full"/.test(g.html)) ctl++;
      const hit = f.body.match(/.{0,30}\b1 seats\b.{0,20}/gi); if (hit) bad.push(`${p.replace(L(), "")}: ${fmt(hit.slice(0, 2))}`);
    }
    ok(ctl === 4, `ตัวควบคุม: รอบ LOW/ก้อนรอบเต็มไม่ครบ (${ctl}/4)`);
    debt(bad.length === 0, bad.join(" · "));
  });
  await st("H-7", "[http] หนี้ 2 (เตือนก่อนกดถือที่): P4 อังกฤษ/ไทย รอบเหลือ 1 + n.ADULT=3 (ไม่มี e) ⇒ data-testid=book-pax-over ในแผงเลือก ข้อความมีเลขที่ว่าง (1) · n.ADULT=1 ⇒ ไม่มี (ตัวควบคุม: แผงเลือกมีจริงทั้งสองกรณี)", async () => {
    needBase(); needFx(); const t = tok(DEP.L15!); const bad: string[] = [];
    for (const lang of ["en", "th"]) {
      const over = await liveDom((await get(`${L()}?lang=${lang}&m=${M}&d=${DL(15)}&t=${t}&n.ADULT=3`)).html), fine = await liveDom((await get(`${L()}?lang=${lang}&m=${M}&d=${DL(15)}&t=${t}&n.ADULT=1`)).html);
      ok(over.select && fine.select, `ตัวควบคุม ${lang}: ไม่มีแผงเลือก (${over.select}/${fine.select})`);
      if (!(over.paxOver.n === 1 && over.paxOver.inSelect && /\b1\b|๑/.test(over.paxOver.text)) || fine.paxOver.n !== 0) bad.push(`${lang}: เกิน ⇒ ${fmt(over.paxOver)} · ไม่เกิน ⇒ ×${fine.paxOver.n}`);
    }
    debt(bad.length === 0, bad.join(" · "));
  });
  await st("H-8", "[http] หนี้ 3 (ผังที่ 1440 ปิด JS): ลง …e=SOLD_OUT#book-select (ขอ 3 · เหลือ 1) ที่ 1440×900 ⇒ หัวก้อน book-full มองเห็น (top ≥ 0) และแถว book-pax-ADULT อยู่ในจอทั้งแถว (bottom ≤ 900) · th/en (ตัวควบคุม: 390×844 วัดได้จริง · เลื่อนลงสุดแล้วตัววัดบอกว่าไม่อยู่ในจอ)", async () => {
    needBase(); needFx(); const t = tok(DEP.L15!); const bad: string[] = []; let ctl = "";
    const measureP = (p: Pg) => p.evaluate<{ full: number | null; paxTop: number | null; paxBot: number | null; vh: number }>(`(() => { const r = (s) => { const e = document.querySelector(s); return e ? e.getBoundingClientRect() : null; }; const f = r('[data-testid="book-full"]'), x = r('[data-testid="book-pax-ADULT"]');
      return { full: f ? Math.round(f.top) : null, paxTop: x ? Math.round(x.top) : null, paxBot: x ? Math.round(x.bottom) : null, vh: innerHeight }; })()`);
    const vis = (m: { full: number | null; paxTop: number | null; paxBot: number | null; vh: number }) => m.full !== null && m.full >= -1 && m.paxTop !== null && m.paxTop >= 0 && m.paxBot !== null && m.paxBot <= m.vh;
    for (const lang of ["en", "th"]) {
      const path = `${L()}?lang=${lang}&m=${M}&d=${DL(15)}&t=${t}&n.ADULT=3&e=SOLD_OUT#book-select`;
      const s = await openPage(path, { w: 390, h: 844, js: false }); try { const m = await measureP(s.p); await s.p.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)"); const m2 = await measureP(s.p); if (m.full === null || m.full < -1 || m.paxTop === null || vis(m2)) ctl += `${lang} 390 ${fmt(m)} / ลงสุด ${fmt(m2)} `; } finally { await s.p.close(); }
      const w = await openPage(path, { w: 1440, h: 900, js: false }); try { const m = await measureP(w.p); if (!vis(m)) bad.push(`${lang} 1440: ${fmt(m)}`); } finally { await w.p.close(); }
    }
    ok(!ctl, `ตัวควบคุม: ${ctl}`);
    debt(bad.length === 0, bad.join(" · "));
  });
  await st("H-10", "[http] หนี้ 3 ถอนแล้ว (มติรอบ 9 · ลำดับแบบ W1.4a): หน้าที่มีก้อนรอบเต็ม (…n.ADULT=3&e=SOLD_OUT · th/en · ปิด JS) ลำดับ DOM = book-full → book-cal → book-live → book-select · หน้าไม่มีก้อน (ไม่มี e) = book-cal → book-live → book-select ไม่มี book-full (ตัวควบคุม: ตัววัดลำดับจับลำดับสลับได้)", async () => {
    needBase(); needFx(); const t = tok(DEP.L15!); const bad: string[] = [];
    const order = (html: string) => (async () => (await dom()).evaluate<string[]>(String.raw`((html) => { const d = new DOMParser().parseFromString(html, "text/html");
      const ids = ["book-full", "book-cal", "book-live", "book-select"]; const els = ids.map((x) => [x, d.querySelector('[data-testid="' + x + '"]')]).filter(([, e]) => e);
      els.sort((a, b) => (a[1].compareDocumentPosition(b[1]) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1)); return els.map(([x]) => x); })(${JSON.stringify(html)})`))();
    eq(await order(`<div data-testid="book-cal"></div><div data-testid="book-full"></div><div data-testid="book-select"></div>`), ["book-cal", "book-full", "book-select"], "ตัวควบคุมตัววัดลำดับ");
    for (const lang of ["th", "en"]) {
      const gf = await get(`${L()}?lang=${lang}&m=${M}&d=${DL(15)}&t=${t}&n.ADULT=3&e=SOLD_OUT`), gn = await get(`${L()}?lang=${lang}&m=${M}&d=${DL(15)}&t=${t}&n.ADULT=3`);
      const of = await order(gf.html), on = await order(gn.html);
      if (!isDeepStrictEqual(of, ["book-full", "book-cal", "book-live", "book-select"])) bad.push(`${lang} มีก้อน: ${fmt(of)}`);
      if (!isDeepStrictEqual(on, ["book-cal", "book-live", "book-select"])) bad.push(`${lang} ไม่มีก้อน: ${fmt(on)}`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  // ═══════════════ รอบ 2: N2 N3 N7 N9 บนเซิร์ฟเวอร์จริง + หน้า [page] ในโพรเซส (ขอบเขตคำขอของ Next แบบ qc-trips-w1.4) ═══════════════
  await st("H-11", "[http] N2 (รอบ 2): หน้า en/th ของสินค้า N (ชื่อตัวเลือกชนเฉพาะอังกฤษ) และ G (ชื่อต่าง) — ตัวเกาะ 1 ตัว · ลิงก์สดมี lang = ภาษาหน้า · GET ลิงก์นั้นบนเซิร์ฟเวอร์ ⇒ 200 sig = sig ของตัวเกาะ pick OPEN (ไม่มี \"เปลี่ยน\" ปลอม) · G th = en · ตัวควบคุม: N th ≠ en และลิงก์สดของหน้า en ที่ตัด lang (Accept-Language th) ⇒ sig ≠ ของหน้า en", async () => {
    needBase(); needFx(); ok(PRD.N && PRD.G, "ไม่มีฟิกซ์เจอร์ N/G"); const bad: string[] = []; const sigs: Record<string, string> = {}; let nEnHref = "";
    for (const [k, lang] of [["N", "en"], ["N", "th"], ["G", "en"], ["G", "th"]] as const) {
      const g = await get(`/book/${SA}/t/${PRD[k]!.slug}?lang=${lang}&m=${M}&d=${DL(10)}`); const isl = islandProps(g.html);
      if (g.status !== 200 || isl.length !== 1) { bad.push(`${k}.${lang}: HTTP ${g.status} ตัวเกาะ ×${isl.length}`); continue; }
      const href = String(isl[0]!.href); if (new URL(href, "http://x").searchParams.get("lang") !== lang) bad.push(`${k}.${lang}: ลิงก์สดไม่มี lang=${lang} (${href})`);
      const e = await get(href); let b: Rec | null = null; try { b = asRec(JSON.parse(e.html)); } catch { /* */ }
      if (e.status !== 200 || b?.sig !== isl[0]!.sig || b?.pick !== "OPEN") bad.push(`${k}.${lang}: endpoint ${e.status} ${fmt(b)} ≠ sig ตัวเกาะ ${String(isl[0]!.sig)}`);
      sigs[`${k}.${lang}`] = String(isl[0]!.sig); if (k === "N" && lang === "en") nEnHref = href;
    }
    if (sigs["G.th"] !== sigs["G.en"]) bad.push(`G: th ${sigs["G.th"]} ≠ en ${sigs["G.en"]}`);
    if (!sigs["N.th"] || sigs["N.th"] === sigs["N.en"]) bad.push("ตัวควบคุม: N ต้องให้ sig th ≠ en");
    if (nEnHref) { const u = new URL(nEnHref, "http://x"); u.searchParams.delete("lang"); const e = await get(u.pathname + u.search, { "accept-language": "th" }); const b = asRec(JSON.parse(e.html)); if (b?.sig === sigs["N.en"]) bad.push("ตัวควบคุม: endpoint ภาษา th ต้องให้ sig ≠ หน้า en ของ N"); }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("H-12", "[http] N3 (รอบ 2): สินค้า D วัน 10 — รอบที่หน้าเลือก (08:00) มีสองรอบชื่อซ้ำ ⇒ ไม่มี token ⇒ ไม่มีตัวเกาะ (ไม่มี book-live · ไม่มีลิงก์สดใน RSC) th/en · ตัวควบคุม: ขอรอบ 13:00 (t ของรอบที่ไม่ซ้ำ) ⇒ ตัวเกาะ 1 ตัว ลิงก์สดมี t ของรอบนั้น", async () => {
    needBase(); needFx(); ok(PRD.D, "ไม่มีฟิกซ์เจอร์ D"); const bad: string[] = []; const P = `/book/${SA}/t/${PRD.D!.slug}`; const t13 = tok(DEP.D13!);
    for (const lang of ["th", "en"]) {
      const g = await get(`${P}?lang=${lang}&m=${M}&d=${DL(10)}`); const f = await liveDom(g.html);
      if (g.status !== 200 || f.lives !== 0 || liveProps(g.html).hrefs.length || !f.slots.length) bad.push(`${lang} รอบซ้ำ: HTTP ${g.status} book-live ×${f.lives} ลิงก์สด ${fmt(liveProps(g.html).hrefs)} รอบ ${fmt(f.slots)}`);
      const c = await get(`${P}?lang=${lang}&m=${M}&d=${DL(10)}&t=${t13}`); const fc = await liveDom(c.html); const hc = liveProps(c.html).hrefs;
      if (fc.lives !== 1 || hc.length !== 1 || new URL(hc[0]!, "http://x").searchParams.get("t") !== t13) bad.push(`${lang} ตัวควบคุม 13:00: book-live ×${fc.lives} ลิงก์ ${fmt(hc)}`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  // หน้า [page] ในโพรเซส (รอบ 2): ได้ element <BookProduct …> ที่หน้าคืน ⇒ อ่าน props live/select ตรง (ลงทะเบียนตัวแก้ลิงก์ผู้แนะนำได้ — เซิร์ฟเวอร์ QC ไม่มีตัวแก้ ⇒ ทุกรหัส a ไม่ผูก)
  const nWork = asRec(await import("next/dist/server/app-render/work-async-storage.external.js" as string).catch(() => null));
  const nUnit = asRec(await import("next/dist/server/app-render/work-unit-async-storage.external.js" as string).catch(() => null));
  const nCookies = asRec(await import("next/dist/server/web/spec-extension/cookies.js" as string).catch(() => null));
  const pageEl = async (slug: string, sp: Record<string, string>): Promise<Rec> => {
    const PP = await tryImport("@/app/book/[shop]/t/[productSlug]/page"); const Page = PP.mod?.default; ok(typeof Page === "function", `โหลดหน้าสินค้าไม่ได้ (${PP.err.slice(0, 100)})`);
    const ws = asRec(nWork?.workAsyncStorage), us = asRec(nUnit?.workUnitAsyncStorage), RC = nCookies?.RequestCookies; ok(ws && us && typeof RC === "function", "หาขอบเขตคำขอของ Next ไม่ได้");
    const pathname = `/book/${SA}/t/${slug}`, search = `?${new URLSearchParams(sp)}`;
    const req = new Request(`http://qc.local${pathname}${search}`, { headers: { "x-real-ip": nextIp(), "accept-language": "th", "user-agent": "qc-w15b", "sec-purpose": "prefetch" } });
    const jar = new (RC as new (h: Headers) => unknown)(req.headers);
    const workStore = { route: "/book/[shop]/t/[productSlug]", page: "/book/[shop]/t/[productSlug]/page", forceStatic: false, dynamicShouldError: false, isStaticGeneration: false, fallbackRouteParams: null, incrementalCache: {}, pendingRevalidatedTags: [] };
    const unit = { type: "request", phase: "render", implicitTags: [], cookies: jar, mutableCookies: jar, userspaceMutableCookies: jar, headers: req.headers, draftMode: undefined, rootParams: {}, url: { pathname, search } };
    const el = await ((ws!.run as AnyFn).call(ws, workStore, () => (us!.run as AnyFn).call(us, unit, () => (Page as AnyFn)({ params: Promise.resolve({ shop: SA, productSlug: slug }), searchParams: Promise.resolve(sp) }))) as Promise<unknown>);
    return asRec(asRec(el)?.props) ?? {};
  };
  const CODE_A = `w15bqcA${STAMP}`.slice(0, 32);
  await st("H-13", "[page+http] N7 (รอบ 2): URL มีรหัสผู้แนะนำ a ที่ผูกได้ ⇒ goneHrefs ทั้ง 4 (FULL แบบมี n.* · FULL ไม่มี n.* · CLOSED · NOT_RUNNING · PAST) มี a=<รหัส> และพารามิเตอร์อื่นเท่ากับกรณีรหัสไม่ผูก (th + n.ADULT · en ไม่มี n.*) · ตัวควบคุม: รหัสไม่ผูก ⇒ ไม่มี a ทุกลิงก์ · เซิร์ฟเวอร์จริง (ไม่มีตัวแก้ลิงก์ในโค้ดจริง ⇒ a ไม่ผูก): ลิงก์ gone ไม่มี a และลิงก์ปฏิทินของหน้าเดียวกันก็ไม่มี (สอดคล้องกัน)", async () => {
    needFx(); const reg = pfn(PUBI, "registerBookLinkResolver"); const bad: string[] = []; const t = tok(DEP.L10a!);
    const strip = (h: unknown) => { const u = new URL(String(h), "http://x"); u.searchParams.delete("a"); return u.pathname + "?" + [...u.searchParams].map(([k, v]) => `${k}=${v}`).join("&"); };
    reg(async (x: unknown) => { const r = asRec(x); return r?.code === CODE_A && r?.tenantId === tA ? { active: true, linkId: "w15bqc_link", agentAccountId: "w15bqc_agent", productId: null } : null; });
    try {
      for (const [nm, sp] of [["th+n", { lang: "th", m: M, d: DL(10), t, "n.ADULT": "2" }], ["en", { lang: "en", m: M, d: DL(10) }]] as const) {
        const bound = asRec(asRec((await pageEl(PRD.L!.slug, { ...sp, a: CODE_A })).live)?.goneHrefs), loose = asRec(asRec((await pageEl(PRD.L!.slug, { ...sp, a: "zzunbound" })).live)?.goneHrefs);
        if (!bound || !loose) { bad.push(`${nm}: ไม่มี live.goneHrefs (${fmt(bound)})`); continue; }
        for (const k of GONE_KEYS) { const b = new URL(String(bound[k]), "http://x"), l = new URL(String(loose[k]), "http://x");
          if (b.searchParams.getAll("a").join() !== CODE_A || strip(bound[k]) !== strip(loose[k])) bad.push(`${nm}.${k}: ${String(bound[k])} (ไม่ผูก ${String(loose[k])})`);
          if (l.searchParams.has("a")) bad.push(`ตัวควบคุม ${nm}.${k}: รหัสไม่ผูกแต่มี a (${String(loose[k])})`); }
        if (nm === "th+n" && !/[?&]n\.ADULT=2/.test(String(bound.FULL))) bad.push(`ตัวควบคุม: FULL ของกรณีมี n.* ไม่ใช่ลิงก์ก้อนรอบเต็ม (${String(bound.FULL)})`);
        if (nm === "en" && /n\.ADULT|e=SOLD_OUT/.test(String(bound.FULL))) bad.push(`ตัวควบคุม: FULL ของกรณีไม่มี n.* (${String(bound.FULL)})`);
      }
    } finally { reg(null); }
    if (BASE_URL) { const g = await get(`${L()}?lang=th&a=${CODE_A}&m=${M}&d=${DL(10)}&t=${t}&n.ADULT=2`); const isl = islandProps(g.html); const gone = asRec(isl[0]?.goneHrefs);
      const calA = /href="\/book\/[^"]*[?&]a=/.test(g.html); const goneA = Object.values(gone ?? {}).filter((v) => /[?&]a=/.test(String(v))).length;
      console.log(`  ℹ️ H-13 เซิร์ฟเวอร์จริง: ลิงก์ gone ที่มี a ${goneA}/4 · ลิงก์อื่นของหน้ามี a ${calA} (เซิร์ฟเวอร์ไม่มีตัวแก้ลิงก์ ⇒ a ไม่ผูก)`);
      if (!gone || (goneA > 0) !== calA || (goneA !== 0 && goneA !== 4)) bad.push(`เซิร์ฟเวอร์จริง: gone มี a ${goneA}/4 · ลิงก์อื่นมี a ${calA}`); }
    ok(bad.length === 0, bad.slice(0, 4).join(" · "));
  });
  await st("H-14", "[page+http] N9 (รอบ 2): select.requested ของหน้า = ตัวนับอิสระจาก URL (ADULT/CHILD ใช้ที่นั่ง · INFANT ไม่ใช้) 4 ชุด · คำเตือน book-pax-over มี ⇔ requested > ที่ว่างของรอบ (วัน 15 เหลือ 1: 1 ผู้ใหญ่ ✗ · 1 ผู้ใหญ่ + 1 ทารก ✗ · 1 ผู้ใหญ่ + 1 เด็ก ✓ · 2 ผู้ใหญ่ ✓) th/en ปิด JS (HTML เซิร์ฟเวอร์) และเปิด JS (เบราว์เซอร์ หลังไฮเดรต) (ตัวควบคุม: แผงเลือกมีทุกกรณี · ไม่มีข้อผิดของการเลือก)", async () => {
    needFx(); const t = tok(DEP.L15!); const bad: string[] = [];
    const cases: [Record<string, string>, number][] = [[{ "n.ADULT": "1" }, 1], [{ "n.ADULT": "1", "n.INFANT": "1" }, 1], [{ "n.ADULT": "1", "n.CHILD": "1" }, 2], [{ "n.ADULT": "2" }, 2]];
    for (const [n, seats] of cases) { const sel = asRec((await pageEl(PRD.L!.slug, { lang: "th", m: M, d: DL(15), t, ...n })).select);
      if (!sel || sel.requested !== seats || sel.error !== null || asRec(sel.options)?.left !== 1) bad.push(`${fmt(n)}: requested ${fmt(sel?.requested)} ≠ ${seats} · error ${fmt(sel?.error)} · left ${fmt(asRec(sel?.options)?.left)}`); }
    if (BASE_URL) for (const lang of ["th", "en"]) for (const [n, seats] of cases) {
      const path = `${L()}?lang=${lang}&m=${M}&d=${DL(15)}&t=${t}&${new URLSearchParams(n)}`; const want = seats > 1 ? 1 : 0;
      const f = await liveDom((await get(path)).html); if (!f.select || f.paxOver.n !== want || (want && !f.paxOver.inSelect)) bad.push(`ปิด JS ${lang} ${fmt(n)}: แผง ${f.select} เตือน ×${f.paxOver.n} ต้อง ${want}`);
      if (lang === "en") { const { p, errs } = await openPage(path, { w: 390, js: true }); try { await sleep(1_500); const m = await p.evaluate<number>(`document.querySelectorAll('[data-testid="book-pax-over"]').length`); if (m !== want || errs.some((e) => HYDRATION_RE.test(e))) bad.push(`เปิด JS en ${fmt(n)}: เตือน ×${m} ต้อง ${want} · ${fmt(errs)}`); } finally { await p.close(); } }
    }
    ok(bad.length === 0, bad.slice(0, 4).join(" · "));
  });
  // ผู้เขียนข้อสอบรอบ 3 (มติรอบ 13): ต้นเหตุ V5 = สาย import ฝั่งเซิร์ฟเวอร์ของหน้า (barrel modules/trips → … → account-v2/Dash*) ⇒ ปิดใน W1.5c · ข้อนี้เป็นหนี้ W15-V5-CHAIN (KNOWNRED) — เกณฑ์ไม่เปลี่ยน (+6,144 B)
  //   รัดหนี้: KNOWNRED เฉพาะเมื่อ ตัวควบคุม P1 ผ่าน และ JS ของ P3 ไม่เกินค่าที่ผู้คุมวัดตอนตั้งหนี้ (ผู้สร้าง r4: 149,948 B ทั้ง th/en) + 1,024 B — โตกว่านั้น ⇒ FAIL (หนี้ห้ามโต) · อยู่ในเกณฑ์ ⇒ PASS จริง
  await st("H-15", "[http] V5 (รอบ 2 · ใบ §4.2 ข้อ 3 · มติรอบ 10 · หนี้ W15-V5-CHAIN มติรอบ 13): JS ที่โอน (บีบอัด · encodedDataLength · แคชเย็น บริบทเบราว์เซอร์ใหม่ต่อภาษา) ของหน้าสินค้า P3 ร้าน seed ≤ ค่าหลังรับ a (ledger/trips-probes/w1.5/after-a-r1.json · none) + 6 KB — th และ en (ตัวควบคุม: วัดได้ > 0 และหน้าร้าน P1 วัดด้วยตัวเดียวกันได้ค่าใกล้ค่าตั้งต้นของ P1 ±6 KB)", async () => {
    needBase(); const base = asRec(asRec(JSON.parse(read("ledger/trips-probes/w1.5/after-a-r1.json") || "null"))?.pages); ok(base, "ไม่มีค่าหลังรับ a");
    type Cdp = { send(m: string, p?: object): Promise<unknown>; on(e: string, cb: (x: Rec) => void): void };
    const jsOf = async (path: string): Promise<number> => {
      await newPage().then((p) => p.close()); const ctx = await browser!.createBrowserContext(); const p = (await ctx.newPage()) as unknown as Pg & { createCDPSession(): Promise<Cdp> };
      try { const cdp = await p.createCDPSession(); await cdp.send("Network.enable"); await cdp.send("Network.setCacheDisabled", { cacheDisabled: true }); const ty = new Map<string, string>(); let js = 0;
        cdp.on("Network.responseReceived", (e) => { ty.set(String(e.requestId), String(e.type)); }); cdp.on("Network.loadingFinished", (e) => { if (ty.get(String(e.requestId)) === "Script") js += Number(e.encodedDataLength ?? 0); });
        await p.setExtraHTTPHeaders({ "x-forwarded-for": nextIp() }); await p.goto(`${BASE_URL}${path}`, { waitUntil: "networkidle0", timeout: 90_000 }); await sleep(500); return js; } finally { await p.close(); }
    };
    eq([v5Verdict({ "P1.th": 128_304, "P3.th": 149_948, "P3.en": 149_948 }, V5_CTL).res, v5Verdict({ "P1.th": 128_304, "P3.th": 134_428, "P3.en": 134_000 }, V5_CTL).res, v5Verdict({ "P1.th": 128_304, "P3.th": 150_973, "P3.en": 149_948 }, V5_CTL).res,
      v5Verdict({ "P1.th": 128_304, "P3.th": 150_972, "P3.en": 150_972 }, V5_CTL).res, v5Verdict({ "P1.th": 140_000, "P3.th": 149_948, "P3.en": 149_948 }, V5_CTL).res, v5Verdict({ "P1.th": 128_304, "P3.th": 0, "P3.en": 130_000 }, V5_CTL).res],
      ["FAIL", "PASS", "FAIL", "FAIL", "FAIL", "FAIL"], "ตัวควบคุมตัวตัดสิน V5 (W1.5c: ไม่มีช่องผ่อนหนี้ — เกินเพดาน 134,428 ⇒ FAIL · พอดีเพดาน ⇒ PASS)");
    const bad: string[] = []; const got: Record<string, number> = {};
    const bytesOf = (k: string) => Number(asRec(asRec(asRec(base![k])?.none)?.bytes)?.script ?? NaN);
    const p1 = await jsOf(String(asRec(base!["P1.th"])?.path)); got["P1.th"] = p1; if (!(p1 > 0 && Math.abs(p1 - bytesOf("P1.th")) <= 6144)) bad.push(`ตัวควบคุม P1.th ${p1} (ค่าตั้งต้น ${bytesOf("P1.th")})`);
    for (const lang of ["th", "en"]) { const k = `P3.${lang}`; const js = await jsOf(String(asRec(base![k])?.path)); got[k] = js; const lim = bytesOf(k) + 6144; if (!(js > 0 && js <= lim)) bad.push(`${k}: JS ${js} B > ${bytesOf(k)} + 6144 = ${lim} (เพิ่ม ${js - bytesOf(k)} B)`); }
    console.log(`  ℹ️ H-15 JS ที่โอน (แคชเย็น): ${fmt(got)} · ค่าหลังรับ a: P1.th ${bytesOf("P1.th")} P3.th ${bytesOf("P3.th")} P3.en ${bytesOf("P3.en")}`);
    const v = v5Verdict(got, { "P1.th": bytesOf("P1.th"), "P3.th": bytesOf("P3.th"), "P3.en": bytesOf("P3.en") });
    if (v.res === "KNOWNRED") throw new KnownRed(v.why); ok(v.res === "PASS", v.why);
  });
  // ผู้เขียนข้อสอบรอบ 3 (มติรอบ 12 O1/O3 · รอบ 13): chunk ส่วนรีเฟรชไม่อยู่ในหน้าแรก · โหลดเมื่อจำเป็นเท่านั้น · กดปุ่มอัปเดตแล้วโฟกัสไปกล่องสถานะ
  await st("H-16", "[http] มติรอบ 12 O1/O3 (เบราว์เซอร์จริง 390 · บริบทแยกต่อหน้า): สคริปต์ของการโหลดแรกไม่มี chunk ส่วนรีเฟรช — (A) หน้า d=11 ไม่แก้ฟอร์ม · ถือ 4 ที่จริง ⇒ chunk ใหม่ (นอกชุดโหลดแรก · มี .refresh()) ถูกขอหลังคำตอบ live ที่ทำให้รีเฟรชเท่านั้น แล้วตามด้วยคำขอ RSC refresh · ตัวเลขใหม่ LOW ไม่โหลดหน้าใหม่ (C) ติ๊กตัวเลือก ⇒ changed: ยังไม่โหลด chunk · กด Enter ที่ปุ่มอัปเดต ⇒ chunk เดียวกันโหลดหลังกด → RSC refresh → LOW · ค่าที่ติ๊กอยู่ · โฟกัส = book-live-note (O3 · ไม่ตกไป body) (F) หน้า en ที่ไม่มีอะไรเปลี่ยน: ถามแล้ว 200 แต่ไม่โหลด chunk ใหม่/ไม่ RSC (ตัวควบคุม: ชุดโหลดแรกมีสคริปต์ /_next/static/chunks/ จริง · chunk ใหม่ไม่อยู่ในชุดโหลดแรกของทั้ง 3 หน้า (th/en))", async () => {
    needBase(); needFx();
    type Rq = { url(): string; resourceType(): string; headers(): Record<string, string> };
    type Rs = { url(): string; status(): number; request(): Rq; buffer(): Promise<Uint8Array>; headers(): Record<string, string> };
    type Ev = { t: number; url: string };
    type Pp = { p: Pg & { keyboard: { press(k: string): Promise<void> } }; t0: number; scripts: Ev[]; rsc: Ev[]; lives: (Ev & { status: number })[]; body: Map<string, { dec: number; enc: number; text: string }>; errs: string[] };
    const open = async (path: string): Promise<Pp> => {
      const p = (await newVisiblePage()) as Pp["p"]; const x: Pp = { p, t0: Date.now(), scripts: [], rsc: [], lives: [], body: new Map(), errs: [] }; const now = () => Date.now() - x.t0;
      p.on("request", (r) => { const q0 = r as Rq; const u = q0.url(); if (q0.resourceType() === "script") x.scripts.push({ t: now(), url: u.replace(/\?.*$/, "") }); if (q0.headers()["rsc"] === "1" || /[?&]_rsc=/.test(u)) x.rsc.push({ t: now(), url: u }); });
      p.on("response", (r) => { const y = r as Rs; const u = y.url(); const path0 = new URL(u).pathname; if (/\/live$/.test(path0)) x.lives.push({ t: now(), url: u, status: y.status() });
        if (y.request().resourceType() === "script") void y.buffer().then((b) => x.body.set(u.replace(/\?.*$/, ""), { dec: b.byteLength, enc: Number(y.headers()["content-length"] ?? NaN), text: Buffer.from(b).toString("utf8") }), () => undefined); });
      p.on("console", (m) => { const c = m as { type(): string; text(): string }; if (c.type() === "error") x.errs.push(c.text().slice(0, 200)); }); p.on("pageerror", (e) => x.errs.push(`pageerror ${errMsg(e)}`));
      await p.setJavaScriptEnabled(true); await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 }); await p.setExtraHTTPHeaders({ "x-forwarded-for": nextIp() }); await p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
      await p.goto(`${BASE_URL}${path}`, { waitUntil: "networkidle0", timeout: 90_000 }); return x;
    };
    const st0 = (p: Pg) => p.evaluate<{ st: string | null; slot0: string | null; note: string; on: number; btn: boolean; mark: boolean; sy: number; act: string; actConn: boolean }>(`(() => { const l = document.querySelector('[data-testid="book-live"]'); const a = document.activeElement;
      return { st: l ? l.getAttribute("data-state") : null, slot0: (document.querySelector('[data-testid="book-slot-0"]') || { getAttribute: () => null }).getAttribute("data-state"), note: (document.querySelector('[data-testid="book-live-note"]') || { textContent: "" }).textContent.trim(),
        on: [...document.querySelectorAll('#book-select input[type="checkbox"]')].filter((x) => x.checked).length, btn: !!document.querySelector('[data-testid="book-live-refresh"]'), mark: window.__w15b16 === 1, sy: Math.round(scrollY),
        act: a ? a.tagName + (a.getAttribute("data-testid") ? "[" + a.getAttribute("data-testid") + "]" : "") : "null", actConn: !!(a && a.isConnected) }; })()`);
    const pA = `${L()}?lang=th&m=${M}&d=${DL(11)}`, pC = `${L()}?lang=th&m=${M}&d=${DL(11)}&t=${tok(DEP.L11!)}&n.ADULT=1`, pF = `/book/${SA}/t/${PRD.N!.slug}?lang=en&m=${M}&d=${DL(10)}`;
    const A = await open(pA), C = await open(pC), F = await open(pF); const ids: string[] = []; const bad: string[] = [];
    try {
      await sleep(2_500);
      const first = (x: Pp) => new Set(x.scripts.map((e) => e.url)); const S0 = { A: first(A), C: first(C), F: first(F) }; const tLoad = { A: Date.now() - A.t0, C: Date.now() - C.t0, F: Date.now() - F.t0 };
      ok([S0.A, S0.C, S0.F].every((x) => [...x].filter((u) => /\/_next\/static\/chunks\//.test(u)).length >= 3), `ตัวควบคุม: ชุดโหลดแรกต้องมีสคริปต์ chunks ≥ 3 ${fmt([S0.A.size, S0.C.size, S0.F.size])}`);
      for (const x of [A.p, C.p, F.p]) await x.evaluate(`(() => { window.__w15b16 = 1; window.scrollTo(0, 300); })()`);
      await C.p.evaluate(`(() => { const x = document.querySelector('#book-select input[type="checkbox"]'); if (x) x.click(); window.scrollTo(0, 300); })()`); ok((await st0(C.p)).on === 1, "ตัวควบคุม C: ติ๊กไม่ได้");
      const syA = (await st0(A.p)).sy;
      ids.push(...(await holdSeats("L11", 4)));
      const newOf = (x: Pp, s0: Set<string>) => x.scripts.filter((e) => !s0.has(e.url));
      // A: รีเฟรชเอง
      let a1 = await st0(A.p); for (let i = 0; i < 45 && !(a1.slot0 === "LOW" && a1.note); i++) { await sleep(2_000); a1 = await st0(A.p); }
      const nA = newOf(A, S0.A), live200A = A.lives.filter((e) => e.status === 200), rA = A.rsc;
      const trig = live200A[0]?.t ?? Infinity;
      if (!(a1.slot0 === "LOW" && a1.note && a1.mark && Math.abs(a1.sy - syA) <= 2)) bad.push(`A ไม่รีเฟรชเอง: ${fmt(a1)} · live ${fmt(A.lives.map((e) => `${Math.round(e.t / 1000)}s ${e.status}`))}`);
      if (!nA.length) bad.push("A: ไม่มี chunk ใหม่ตอนรีเฟรช");
      if (nA.some((e) => e.t < trig)) bad.push(`A: chunk ใหม่ถูกขอก่อนคำตอบ live ที่ทำให้รีเฟรช (${fmt(nA.map((e) => Math.round(e.t)))} < ${Math.round(trig)} ms)`);
      if (!rA.length || !nA.length || rA[0]!.t < nA[0]!.t) bad.push(`A: ลำดับ chunk → RSC refresh ไม่ใช่ (chunk ${fmt(nA.map((e) => Math.round(e.t)))} · RSC ${fmt(rA.map((e) => Math.round(e.t)))})`);
      const refreshChunks = [...new Set(nA.map((e) => e.url))]; await sleep(500);
      const withRefresh = refreshChunks.filter((u) => /\.refresh\(\)/.test(A.body.get(u)?.text ?? ""));
      if (!withRefresh.length) bad.push(`A: chunk ใหม่ไม่มี .refresh() ${fmt(refreshChunks.map((u) => u.replace(/^.*\//, "")))}`);
      // C: changed ⇒ ยังไม่โหลด · กด Enter ⇒ โหลด → RSC → LOW · โฟกัสกล่องสถานะ
      let c1 = await st0(C.p); for (let i = 0; i < 20 && c1.st !== "changed"; i++) { await sleep(2_000); c1 = await st0(C.p); }
      const nC0 = newOf(C, S0.C);
      if (!(c1.st === "changed" && c1.btn && c1.on === 1 && c1.slot0 === "OPEN")) bad.push(`C ก่อนกด: ${fmt(c1)}`);
      if (nC0.length || C.rsc.length) bad.push(`C: changed แล้วโหลด chunk/RSC ก่อนกด ${fmt(nC0.map((e) => e.url.replace(/^.*\//, "")))} RSC ${C.rsc.length}`);
      const tPress = Date.now() - C.t0; await C.p.evaluate(`document.querySelector('[data-testid="book-live-refresh"]').focus()`); await C.p.keyboard.press("Enter");
      let c2 = await st0(C.p); for (let i = 0; i < 15 && c2.slot0 !== "LOW"; i++) { await sleep(1_000); c2 = await st0(C.p); }
      const nC = newOf(C, S0.C);
      if (!(c2.slot0 === "LOW" && c2.on === 1 && c2.note && !c2.btn && c2.mark && Math.abs(c2.sy - c1.sy) <= 2)) bad.push(`C หลังกด: ${fmt(c2)} (เลื่อนก่อนกด ${c1.sy})`);
      if (!(c2.act === "P[book-live-note]" && c2.actConn)) bad.push(`C โฟกัสหลังกด (O3): ${c2.act} (ต้อง P[book-live-note])`);
      if (!nC.length || nC.some((e) => e.t < tPress) || !isDeepStrictEqual([...new Set(nC.map((e) => e.url))].sort(), [...refreshChunks].sort())) bad.push(`C: chunk หลังกด ${fmt(nC.map((e) => `${e.url.replace(/^.*\//, "")}@${Math.round(e.t)}`))} (กดที่ ${tPress}) ≠ chunk ของ A ${fmt(refreshChunks.map((u) => u.replace(/^.*\//, "")))}`);
      if (!C.rsc.length || !nC.length || C.rsc[0]!.t < nC[0]!.t) bad.push(`C: ลำดับ chunk → RSC ไม่ใช่ ${fmt(C.rsc.map((e) => Math.round(e.t)))}`);
      // F: ไม่มีอะไรเปลี่ยน ⇒ ไม่โหลด
      for (let i = 0; i < 20 && !F.lives.some((e) => e.status === 200); i++) await sleep(2_000); await sleep(2_000);
      const f1 = await st0(F.p); const nF = newOf(F, S0.F);
      if (!(F.lives.some((e) => e.status === 200) && f1.st === "idle" && !f1.note && f1.mark && !nF.length && !F.rsc.length)) bad.push(`F (ไม่ต้องรีเฟรช): ${fmt(f1)} · chunk ใหม่ ${fmt(nF.map((e) => e.url.replace(/^.*\//, "")))} RSC ${F.rsc.length} · live ${fmt(F.lives.map((e) => e.status))}`);
      const inFirst = refreshChunks.filter((u) => S0.A.has(u) || S0.C.has(u) || S0.F.has(u)); if (inFirst.length) bad.push(`chunk ส่วนรีเฟรชอยู่ในชุดโหลดแรก ${fmt(inFirst)}`);
      const errs = [...A.errs, ...C.errs, ...F.errs]; if (errs.length) bad.push(`console error ${fmt(errs.slice(0, 3))}`);
      const jsFirst = (x: Pp, s0: Set<string>) => [...s0].reduce((n, u) => n + (x.body.get(u)?.dec ?? 0), 0);
      console.log(`  ℹ️ H-16 chunk ส่วนรีเฟรช: ${fmt(refreshChunks.map((u) => ({ f: u.replace(/^.*\//, ""), dec: A.body.get(u)?.dec, enc: A.body.get(u)?.enc })))} · A: live 200 แรก ${Math.round(trig)} ms → chunk ${fmt(nA.map((e) => Math.round(e.t)))} → RSC ${fmt(rA.map((e) => Math.round(e.t)))} · C: กด ${tPress} ms → chunk ${fmt(nC.map((e) => Math.round(e.t)))} → RSC ${fmt(C.rsc.map((e) => Math.round(e.t)))} · โฟกัส ${c2.act}`);
      console.log(`  ℹ️ H-16 ชุดโหลดแรก (สคริปต์ · ไบต์ถอดบีบอัด): A th ${S0.A.size} ไฟล์ ${jsFirst(A, S0.A)} B · C th ${S0.C.size} · F en ${S0.F.size} ไฟล์ ${jsFirst(F, S0.F)} B · โหลดเสร็จที่ ${fmt(tLoad)} ms`);
      ok(bad.length === 0, bad.join(" · "));
    } finally { await releaseAll(ids).catch((e) => console.log(`  ⚠️ ปล่อยที่ H-16: ${errMsg(e)}`)); for (const x of [A, C, F]) await x.p.close().catch(() => undefined); }
  });
  // ═══ ผู้เขียนข้อสอบรอบ 4 (มติรอบ 14): R1 ลำดับของนักล่า (t9) บน build จริง + R3 + R2 · ชั้นเซิร์ฟเวอร์ของ R1 ═══
  type Rq4 = { url(): string; method(): string; resourceType(): string; headers(): Record<string, string> };
  type Pp4 = { p: Pg & { keyboard: { press(k: string): Promise<void> }; screenshot(o: object): Promise<unknown>; goBack(o?: object): Promise<unknown>; url(): string; setRequestInterception(v: boolean): Promise<void> }; t0: number; lives: { t: number; url: string; status: number; body: string }[]; rsc: number[]; posts: string[]; errs: string[] };
  const open4 = async (path: string, o: { before?: string; intercept?: (r: { url(): string; respond(x: object): Promise<void>; continue(): Promise<void>; abort(e?: string): Promise<void> }) => boolean } = {}): Promise<Pp4> => {
    const p = (await newVisiblePage()) as Pp4["p"]; const x: Pp4 = { p, t0: Date.now(), lives: [], rsc: [], posts: [], errs: [] }; const now = () => Date.now() - x.t0;
    p.on("request", (r) => { const q0 = r as Rq4; const u = q0.url(); if (q0.headers()["rsc"] === "1" || /[?&]_rsc=/.test(u)) x.rsc.push(now()); if (q0.method() === "POST") x.posts.push(`${Math.round(now())} ${u.replace(/^https?:\/\/[^/]+/, "").slice(0, 80)}`); });
    p.on("response", (r) => { const y = r as { url(): string; status(): number; text(): Promise<string> }; if (/\/live$/.test(new URL(y.url()).pathname)) { const e = { t: now(), url: y.url(), status: y.status(), body: "" }; x.lives.push(e); void y.text().then((b) => { e.body = b.slice(0, 120); }, () => undefined); } });
    p.on("console", (m) => { const c = m as { type(): string; text(): string }; if (c.type() === "error") x.errs.push(c.text().slice(0, 200)); }); p.on("pageerror", (e) => x.errs.push(`pageerror ${errMsg(e)}`));
    if (o.intercept) { await p.setRequestInterception(true); p.on("request", (r) => { const rr = r as Parameters<NonNullable<typeof o.intercept>>[0]; if (!o.intercept!(rr)) void rr.continue().catch(() => undefined); }); }
    await p.setJavaScriptEnabled(true); await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 }); await p.setExtraHTTPHeaders({ "x-forwarded-for": nextIp() }); await p.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
    if (o.before) await p.goto(`${BASE_URL}${o.before}`, { waitUntil: "networkidle0", timeout: 90_000 });
    x.t0 = Date.now(); await p.goto(`${BASE_URL}${path}`, { waitUntil: "networkidle0", timeout: 90_000 }); return x;
  };
  type St4 = { st: string | null; note: string; pick: string | null; alt: string | null; btn: boolean; meta: string; panel: string; slots: string[]; cont: number; holdAria: (string | null)[]; ticked: number; pax: string; sy: number; act: string; url: string; mark: boolean; hist: number };
  const st4 = (p: Pg) => p.evaluate<St4>(`(() => { const q = (s) => document.querySelector(s), l = q('[data-testid="book-live"]'), n = q('[data-testid="book-live-note"]'), a = q('[data-testid="book-live-alternatives"]'), act = document.activeElement;
    const pax = q('[data-testid="book-pax-ADULT"]'); return { st: l ? l.getAttribute("data-state") : null, note: n ? n.textContent.trim() : "", pick: n ? n.getAttribute("data-pick") : null, alt: a ? a.getAttribute("href") : null, btn: !!q('[data-testid="book-live-refresh"]'),
      meta: (q('[data-testid="book-meta"] span') || { textContent: "" }).textContent.trim(), panel: (q('[data-testid="book-select"] h2, [data-testid="book-select"] h3') ? (q('[data-testid="book-select"]').textContent || "").replace(/\\s+/g, " ").slice(0, 80) : ""),
      slots: [...document.querySelectorAll('[data-testid^="book-slot-"]')].map((e) => e.getAttribute("data-testid") + ":" + e.getAttribute("data-state") + ":" + e.getAttribute("data-selected")), cont: document.querySelectorAll('[data-testid="book-continue"]').length,
      holdAria: [...document.querySelectorAll("[data-book-hold]")].map((b) => b.getAttribute("aria-disabled")), ticked: [...document.querySelectorAll('#book-select input[type="checkbox"]')].filter((x) => x.checked).length,
      pax: pax ? (pax.textContent || "").replace(/\\s+/g, " ").slice(0, 60) : "", sy: Math.round(scrollY), act: act ? act.tagName + (act.getAttribute("data-testid") ? "[" + act.getAttribute("data-testid") + "]" : act.getAttribute("name") ? "(" + act.getAttribute("name") + ")" : "") : "null",
      url: location.search, mark: window.__w15r4 === 1, hist: history.length }; })()`);
  const SHOTS4 = "/root/trips-runs/l2-w15b-r5/shots"; // รอบ 5: ภาพของรอบนี้
  const holdsOn = async (dep: string) => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [dep]))[0]?.n ?? -1;
  await st("H-17", "[http] R1 + R3 (มติรอบ 14 · ลำดับ t9 ของนักล่าบนเบราว์เซอร์จริง 390): วัน 10 สองรอบ (08:00 · 13:00) — (M) เปิดไม่มี t + n.ADULT=2 · ติ๊กของ → ร้านอื่นถือ 2 ⇒ changed + ปุ่ม → รอบ 08:00 เต็มก่อนกด → กดปุ่ม ⇒ gone FULL + ลิงก์ทางเลือก (= bookSelectHref SOLD_OUT ของรอบ 08:00) · หัว/แผง/ช่องรอบยังเป็น 08:00 (ไม่เป็น 13:00) · ไม่มี RSC refresh · ลิงก์สดทุกคำขอมี t ของ 08:00 · URL ไม่มี t ของ 13:00 · R3: ปุ่มถือที่ทุกปุ่ม aria-disabled=true · คลิก/Enter/แถบล่าง ⇒ ไม่มี POST · hold ของรอบไม่เพิ่ม (A) อัตโนมัติ ไม่แก้ฟอร์ม: ถือ 2 ⇒ รีเฟรชเองโดย URL ได้ t ของ 08:00 (replaceState) · โฟกัส/เลื่อนคง · แล้วรอบเต็มระหว่างรอบถาม ⇒ gone FULL ไม่รีเฟรช · ยัง 08:00 (K) ปุ่มตอนรอบยังว่าง ⇒ ถามแล้วรีเฟรช · URL ได้ t ของ 08:00 · ค่าที่ติ๊ก/จำนวนคน/ตำแหน่งเลื่อนคง · โฟกัสกล่องสถานะ · history.length เท่าเดิม · Back ครั้งเดียวกลับหน้าก่อน (Z ตัวควบคุม R3) หน้าไม่มี gone: คลิกปุ่มถือที่ ⇒ POST + hold 1 แถว · console error 0", async () => {
    needBase(); needFx(); const t08 = tok(DEP.L10a!), t13 = tok(DEP.L10b!); const { mkdirSync } = await import("node:fs"); mkdirSync(SHOTS4, { recursive: true });
    const base = `${L()}?lang=th&m=${M}&d=${DL(10)}`; const gw = goneWant({ lang: "th", n: { "n.ADULT": "2" } }, asRec((await openProduct(PRD.L!.slug, { lang: "th", m: M, d: DL(10), "n.ADULT": "2" })).vm)!, t08);
    const M0 = await open4(`${base}&n.ADULT=2`), K = await open4(`${base}&n.ADULT=2`, { before: `/book/${SA}?lang=th` }), A = await open4(base); const ids: string[] = []; const bad: string[] = []; const log: string[] = [];
    try {
      await sleep(2_500);
      for (const x of [M0, K, A]) await x.p.evaluate(`(() => { window.__w15r4 = 1; window.scrollTo(0, 300); })()`);
      const s0 = await st4(M0.p); ok(s0.meta.startsWith("08:00") && s0.slots[0]?.endsWith(":OPEN:true") && s0.cont >= 1 && !/[?&]t=/.test(s0.url), `ตัวควบคุม: เปิดแล้วต้องเป็นรอบ 08:00 ไม่มี t ใน URL ${fmt(s0)}`);
      for (const x of [M0, K]) await x.p.evaluate(`(() => { const c = document.querySelector('#book-select input[type="checkbox"]'); if (c) c.click(); window.scrollTo(0, 300); })()`);
      ok(await A.p.evaluate<boolean>(`(() => { const c = document.querySelector('#book-select input[type="checkbox"]'); window.__fx = c; if (c) c.focus({ preventScroll: true }); return !!c && document.activeElement === c; })()`), "ตัวควบคุม A: โฟกัส checkbox ไม่ได้");
      const k0 = await st4(K.p), a0 = await st4(A.p); ok(k0.ticked === 1 && (await st4(M0.p)).ticked === 1, "ตัวควบคุม: ติ๊กไม่ได้");
      ids.push(...(await holdSeats("L10a", 2))); log.push(`hold 2 @ ${Math.round((Date.now() - M0.t0) / 1000)}s`);
      // K: changed → กดตอนรอบยังว่าง
      let k1 = await st4(K.p); for (let i = 0; i < 45 && k1.st !== "changed"; i++) { await sleep(2_000); k1 = await st4(K.p); }
      if (!(k1.st === "changed" && k1.btn)) bad.push(`K ไม่ขึ้น changed: ${fmt(k1)}`);
      else {
        const rscK = K.rsc.length; await K.p.evaluate(`document.querySelector('[data-testid="book-live-refresh"]').focus()`); await K.p.keyboard.press("Enter");
        let k2 = await st4(K.p); for (let i = 0; i < 15 && !(K.rsc.length > rscK); i++) { await sleep(1_000); k2 = await st4(K.p); } await sleep(3_000); k2 = await st4(K.p); // รอบ 5: ไม่มี replaceState ⇒ รอคำขอ RSC แล้วให้ผลลงก่อนวัด
        log.push(`K: ${fmt({ url: k2.url, ticked: k2.ticked, pax: k2.pax, sy: [k1.sy, k2.sy], act: k2.act, hist: [k0.hist, k2.hist], slots: k2.slots })}`);
        if (!(K.rsc.length > rscK && k2.url === k1.url && new URLSearchParams(k2.url).get("n.ADULT") === "2" && k2.ticked === 1 && k2.pax === k1.pax && Math.abs(k2.sy - k1.sy) <= 2 && k2.act === "P[book-live-note]" && k2.hist === k0.hist && k2.mark && k2.meta.startsWith("08:00") && k2.st === "idle" && k2.note === String(keyAt(msgOf("th"), "live.updated"))))
          bad.push(`K หลังกด (รอบยังว่าง): ${fmt({ k1, k2, rsc: K.rsc })}`);
        await K.p.screenshot({ path: `${SHOTS4}/r1-K-after-update-open-th-390.png`, fullPage: true });
      }
      // A: รีเฟรชเองแล้ว URL มี t ของ 08:00
      let a1 = await st4(A.p); for (let i = 0; i < 15 && A.rsc.length < 1; i++) { await sleep(2_000); a1 = await st4(A.p); } await sleep(3_000); a1 = await st4(A.p); // รอบ 5: ไม่มี replaceState ⇒ รอคำขอ RSC แล้วให้ผลลงก่อนวัดเลื่อน/โฟกัส
      const focA = await A.p.evaluate<boolean>(`document.activeElement === window.__fx && !!(window.__fx && window.__fx.isConnected)`);
      log.push(`A หลังรีเฟรชเอง: ${fmt({ url: a1.url, meta: a1.meta, note: a1.note, sy: [a0.sy, a1.sy], focA, rsc: A.rsc.length, hist: [a0.hist, a1.hist] })}`);
      if (!(a1.url === a0.url && A.rsc.length >= 1 && a1.meta.startsWith("08:00") && Math.abs(a1.sy - a0.sy) <= 2 && focA && a1.mark && a1.hist === a0.hist && a1.note === String(keyAt(msgOf("th"), "live.updated")))) bad.push(`A รีเฟรชเอง: ${fmt({ a0, a1, focA })}`);
      // รอบ 08:00 เต็มก่อนกดของ M
      const m1 = await st4(M0.p); if (!(m1.st === "changed" && m1.btn && m1.ticked === 1)) bad.push(`M ก่อนเต็ม: ${fmt(m1)}`);
      const left = 8 - 2; ids.push(...(await holdSeats("L10a", left))); log.push(`hold ${left} (เต็ม) @ ${Math.round((Date.now() - M0.t0) / 1000)}s`);
      const rscM = M0.rsc.length, livesM = M0.lives.length; await M0.p.evaluate(`document.querySelector('[data-testid="book-live-refresh"]').click()`);
      let m2 = await st4(M0.p); for (let i = 0; i < 15 && m2.st !== "gone"; i++) { await sleep(1_000); m2 = await st4(M0.p); } await sleep(1_500); m2 = await st4(M0.p);
      await M0.p.screenshot({ path: `${SHOTS4}/r1-M-after-update-full-th-390.png`, fullPage: true });
      log.push(`M หลังกด: ${fmt({ st: m2.st, pick: m2.pick, note: m2.note, alt: m2.alt, meta: m2.meta, slots: m2.slots, panel: m2.panel, url: m2.url, aria: m2.holdAria, newLive: M0.lives.slice(livesM).map((e) => e.body) })}`);
      if (!(M0.lives.length > livesM && m2.st === "gone" && m2.pick === "FULL" && m2.alt === gw.FULL && m2.note === String(keyAt(msgOf("th"), "live.gone.FULL")) && M0.rsc.length === rscM && m2.meta.startsWith("08:00") && m2.slots[0] === "book-slot-0:OPEN:true" && m2.slots[1] === "book-slot-1:OPEN:false" && /08:00/.test(m2.panel) && !/13:00/.test(m2.panel) && m2.ticked === 1 && m2.mark && new URLSearchParams(m2.url).get("t") !== t13))
        bad.push(`M หลังกด (รอบเต็ม): ${fmt({ m2, rsc: [rscM, M0.rsc.length], gwFULL: gw.FULL })}`);
      const liveT = [...M0.lives, ...A.lives, ...K.lives].map((e) => new URL(e.url).searchParams.get("t")); if (!liveT.length || !liveT.every((x) => x === t08)) bad.push(`ลิงก์สดไม่ได้ระบุรอบ 08:00 ทุกครั้ง: ${fmt(liveT)}`);
      // R3 บน M
      if (!(m2.holdAria.length >= 1 && m2.holdAria.every((x) => x === "true"))) bad.push(`R3 aria-disabled: ${fmt(m2.holdAria)}`);
      const h0 = await holdsOn(DEP.L10a!), posts0 = M0.posts.length;
      await M0.p.evaluate(`document.querySelector('[data-testid="book-continue"]').click()`); await sleep(1_500);
      await M0.p.evaluate(`document.querySelector('[data-testid="book-continue"]').focus()`); await M0.p.keyboard.press("Enter"); await sleep(1_500);
      await M0.p.evaluate(`(() => { const f = document.querySelector('[data-testid="book-continue"]').form; if (f) f.requestSubmit(); })()`); await sleep(1_500);
      const nBottom = await M0.p.evaluate<number>(`(() => { const b = [...document.querySelectorAll("[data-book-hold]")].filter((x) => x.getAttribute("data-testid") !== "book-continue"); b.forEach((x) => x.click()); return b.length; })()`); await sleep(2_000);
      const m3 = await st4(M0.p); const h1 = await holdsOn(DEP.L10a!);
      log.push(`R3: ปุ่มแถบล่าง ${nBottom} · POST ${fmt(M0.posts.slice(posts0))} · hold ${h0}→${h1} · URL ${m3.url}`);
      if (M0.posts.length !== posts0 || h1 !== h0 || !m3.mark || m3.st !== "gone") bad.push(`R3 ส่งฟอร์มได้: POST ${fmt(M0.posts.slice(posts0))} hold ${h0}→${h1} ${fmt(m3)}`);
      // A: เต็มระหว่างรอบถาม ⇒ gone ไม่รีเฟรช
      const rscA = A.rsc.length; let a2 = await st4(A.p); for (let i = 0; i < 45 && a2.st !== "gone"; i++) { await sleep(2_000); a2 = await st4(A.p); }
      log.push(`A หลังเต็ม: ${fmt({ st: a2.st, pick: a2.pick, meta: a2.meta, slots: a2.slots, rsc: [rscA, A.rsc.length] })}`);
      if (!(a2.st === "gone" && a2.pick === "FULL" && A.rsc.length === rscA && a2.meta.startsWith("08:00") && a2.alt && a2.holdAria.every((x) => x === "true"))) bad.push(`A เต็มระหว่างรอบถาม: ${fmt(a2)}`);
      await A.p.screenshot({ path: `${SHOTS4}/r1-A-auto-gone-full-th-390.png`, fullPage: true });
      // ลิงก์ตรงของรอบที่เต็ม (มี t) บนเบราว์เซอร์ — ภาพให้ผู้คุม
      const D = await open4(`${base}&t=${t08}&n.ADULT=2`); try { await sleep(1_500); const d1 = await st4(D.p); log.push(`ลิงก์ตรง t=08:00 (เต็ม): ${fmt({ meta: d1.meta, slots: d1.slots, cont: d1.cont, live: d1.st })}`); await D.p.screenshot({ path: `${SHOTS4}/r1-direct-t-full-th-390.png`, fullPage: true });
        if (!(d1.meta.startsWith("08:00") && d1.slots[0] === "book-slot-0:FULL:true" && d1.slots[1] === "book-slot-1:OPEN:false" && d1.cont === 0 && d1.st === null)) bad.push(`ลิงก์ตรง t ของรอบเต็ม: ${fmt(d1)}`); } finally { await D.p.close(); }
      // ลิงก์ "ดูรอบและวันอื่น" ของ M (gone FULL) — หน้าปลายทางจริง (ภาพให้ผู้คุม) · ต้องมีก้อน W1.4 book-full (บันทึกสิ่งที่ลูกค้าเห็น)
      if (m2.alt) { const G = await open4(m2.alt); try { await sleep(1_500); const g1 = await st4(G.p); const gl = await G.p.evaluate<{ full: number; links: string[]; note: string }>(`(() => ({ full: document.querySelectorAll('[data-testid="book-full"]').length, links: [...document.querySelectorAll('[data-testid="book-full"] a')].map((a) => (a.textContent || "").trim().slice(0, 30) + " → " + (new URL(a.href).searchParams.get("t") || new URL(a.href).searchParams.get("d") || "")), note: ((document.querySelector('[data-testid="book-cta-note"]') || { textContent: "" }).textContent || "").trim() }))()`);
        log.push(`ปลายทางลิงก์ทางเลือก: ${fmt({ meta: g1.meta, slots: g1.slots, cont: g1.cont, ...gl })}`); await G.p.screenshot({ path: `${SHOTS4}/r1-M-gone-link-destination-th-390.png`, fullPage: true });
        const pick13 = await G.p.evaluate<boolean>(`[...document.querySelectorAll('[data-testid="book-slot-1"] a[href]')].some((a) => new URL(a.href).searchParams.get("t") === ${JSON.stringify(t13)})`); log.push(`ปลายทางมีลิงก์เลือกรอบ 13:00: ${pick13}`);
        if (gl.full !== 1 || !pick13) bad.push(`ปลายทางลิงก์ทางเลือก (T2: ต้องเลือกรอบ 13:00 ของวันเดียวกันได้): ${fmt({ g1, gl, pick13 })}`); } finally { await G.p.close(); } }
      // K: Back ครั้งเดียว ⇒ หน้าก่อนหน้า (ร้าน)
      await K.p.goBack({ waitUntil: "networkidle0", timeout: 60_000 }); const backUrl = K.p.url(); log.push(`K Back ⇒ ${backUrl.replace(BASE_URL, "")}`);
      if (!new URL(backUrl).pathname.endsWith(`/book/${SA}`)) bad.push(`Back ครั้งเดียวไม่กลับหน้าร้าน: ${backUrl}`);
      const errs = [...M0.errs, ...K.errs, ...A.errs]; if (errs.length) bad.push(`console error ${fmt(errs.slice(0, 3))}`);
    } finally { await releaseAll(ids).catch((e) => console.log(`  ⚠️ ปล่อยที่ H-17: ${errMsg(e)}`)); for (const x of [M0, K, A]) await x.p.close().catch(() => undefined); }
    // Z ตัวควบคุม R3: ไม่มี gone ⇒ ส่งฟอร์มถือที่ได้จริง
    const Z = await open4(`${L()}?lang=th&m=${M}&d=${DL(11)}&n.ADULT=1`); const zIds: string[] = [];
    try { await sleep(3_000); const z0 = await st4(Z.p); const hz0 = await holdsOn(DEP.L11!);
      await Promise.all([Z.p.evaluate(`document.querySelector('[data-testid="book-continue"]').click()`), sleep(6_000)]); const hz1 = await holdsOn(DEP.L11!);
      zIds.push(...(await q<{ id: string }>(`SELECT id FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [DEP.L11!])).map((r) => r.id)); holdIdsAll.push(...zIds);
      log.push(`Z (ตัวควบคุม): aria ${fmt(z0.holdAria)} · POST ${fmt(Z.posts)} · hold ${hz0}→${hz1} · ไป ${Z.p.url().replace(BASE_URL, "").slice(0, 60)}`);
      if (!(z0.holdAria.every((x) => x === null) && Z.posts.length >= 1 && hz1 === hz0 + 1)) bad.push(`Z ตัวควบคุม (ไม่มี gone ต้องส่งได้): ${fmt({ z0, posts: Z.posts, hz0, hz1 })}`);
    } finally { await releaseAll(zIds).catch((e) => console.log(`  ⚠️ ปล่อยที่ H-17 Z: ${errMsg(e)}`)); await Z.p.close().catch(() => undefined); }
    for (const l of log) console.log(`  ℹ️ H-17 ${l}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("H-18", "[http] R1 ชั้นเซิร์ฟเวอร์ (มติรอบ 14 · HTML ไม่รันสคริปต์): t ของรอบ 08:00 ที่เต็ม / ปิดรับ / ยกเลิก ⇒ หน้าแสดงรอบ 08:00 (หัว book-meta 08:00 · ช่อง 0 สภาพจริง FULL/CLOSED/NOT_RUNNING · ไม่มีช่องอื่นถูกเลือก) · ไม่มีฟอร์มถือที่ (book-continue) · book-cta ปิด · ไม่มีตัวเกาะ · ไม่มีช่อง 13:00 ที่เลือกอยู่ · ไม่มี t ⇒ รอบแรกที่ขายได้ (13:00 ถ้า 08:00 ใช้ไม่ได้ · 08:00 ถ้าว่าง — ตัวควบคุม) · ทั้งวันเต็ม ⇒ มี t กับไม่มี t ได้หน้าเดียวกัน (ก้อน W1.4 book-full · วันที่เลือก · ช่องรอบ) เหมือนพฤติกรรมเดิม · th/en", async () => {
    needBase(); needFx(); const t08 = tok(DEP.L10a!); ok(t08 !== tok(DEP.L10b!), "ตัวควบคุม: token 08:00 ≠ 13:00"); const bad: string[] = []; const info: string[] = [];
    type Sv = { meta: string; slots: string[]; cont: number; cta: string | null; live: number; full: number; sel: string; note: string };
    const sv = async (path: string) => (await dom()).evaluate<Sv>(String.raw`((html) => { const d = new DOMParser().parseFromString(html, "text/html"); const q = (s) => d.querySelector(s); const c = q('[data-testid="book-cta"]');
      return { meta: (q('[data-testid="book-meta"] span') || { textContent: "" }).textContent.trim(), slots: [...d.querySelectorAll('[data-testid^="book-slot-"]')].map((e) => e.getAttribute("data-state") + ":" + e.getAttribute("data-selected")), cont: d.querySelectorAll('[data-testid="book-continue"]').length,
        cta: c ? (c.hasAttribute("disabled") ? "disabled" : "on") : null, live: d.querySelectorAll('[data-testid="book-live"]').length, full: d.querySelectorAll('[data-testid="book-full"]').length, sel: (q('[data-testid="book-selected-date"]') || { textContent: "" }).textContent.trim(),
        note: ((q('[data-testid="book-cta-note"]') || q('[data-testid="book-closed"]') || { textContent: "" }).textContent || "").trim() }; })(${JSON.stringify((await get(path)).html)})`);
    const set = async (sql: string) => pool.query(sql, [DEP.L10a]);
    try {
      for (const lang of ["th", "en"] as const) {
        const b = `${L()}?lang=${lang}&m=${M}&d=${DL(10)}`;
        const open0 = await sv(`${b}&n.ADULT=2`), openT = await sv(`${b}&t=${t08}&n.ADULT=2`); if (!(open0.meta.startsWith("08:00") && openT.meta.startsWith("08:00") && open0.cont === 1 && openT.cont === 1 && openT.slots[0] === "OPEN:true")) bad.push(`${lang} ตัวควบคุม (ว่าง): ${fmt([open0, openT])}`);
        for (const [nm, sql, undo, want] of [["FULL", `UPDATE "TripDeparture" SET sold = capacity WHERE id = $1`, `UPDATE "TripDeparture" SET sold = 0 WHERE id = $1`, "FULL"], ["CLOSED", `UPDATE "TripDeparture" SET status = 'CLOSED' WHERE id = $1`, `UPDATE "TripDeparture" SET status = 'OPEN' WHERE id = $1`, "CLOSED"],
          ["NOT_RUNNING", `UPDATE "TripDeparture" SET status = 'CANCELLED', "cancelledAt" = now(), "cancelReason" = 'qc w1.5b H-18' WHERE id = $1`, `UPDATE "TripDeparture" SET status = 'OPEN', "cancelledAt" = NULL, "cancelReason" = NULL WHERE id = $1`, "NOT_RUNNING"]] as const) {
          await set(sql);
          try { const w = await sv(`${b}&t=${t08}&n.ADULT=2`), n0 = await sv(`${b}&n.ADULT=2`); info.push(`${lang} ${nm}: t ⇒ ${fmt(w)} · ไม่มี t ⇒ ${fmt({ meta: n0.meta, slots: n0.slots, cont: n0.cont })}`);
            // ช่องรอบมีป้าย "รอบที่เลือก" เฉพาะเมื่อมีรอบที่เลือกได้ > 1 (multi ของ BookProduct) ⇒ ตรวจที่หัว book-meta + สภาพของช่อง 0 + ไม่มีช่องอื่นถูกเลือก
            if (!(w.meta.startsWith("08:00") && w.slots[0] === `${want}:true` && w.slots[1] === "OPEN:false" && w.cont === 0 && w.cta === "disabled" && w.live === 0)) bad.push(`${lang} ${nm} มี t: ${fmt(w)}`);
            if (!(n0.meta.startsWith("13:00") && n0.slots[1]?.startsWith("OPEN:") && n0.cont === 1)) bad.push(`${lang} ${nm} ไม่มี t (ตัวควบคุม: รอบแรกที่ขายได้ = 13:00): ${fmt(n0)}`);
          } finally { await set(undo); }
        }
        // ทั้งวันเต็ม
        await pool.query(`UPDATE "TripDeparture" SET sold = capacity WHERE id = ANY($1::text[])`, [[DEP.L10a, DEP.L10b]]);
        try { const w = await sv(`${b}&t=${t08}&n.ADULT=2`), n0 = await sv(`${b}&n.ADULT=2`); info.push(`${lang} ทั้งวันเต็ม: t ⇒ ${fmt(w)} · ไม่มี t ⇒ ${fmt(n0)}`);
          if (!isDeepStrictEqual(w, n0) || w.full !== 1) bad.push(`${lang} ทั้งวันเต็ม: มี t ${fmt(w)} ≠ ไม่มี t ${fmt(n0)} (หรือไม่มีก้อน W1.4)`);
        } finally { await pool.query(`UPDATE "TripDeparture" SET sold = 0 WHERE id = ANY($1::text[])`, [[DEP.L10a, DEP.L10b]]); }
      }
    } finally { for (const l of info) console.log(`  ℹ️ H-18 ${l}`); }
    ok(bad.length === 0, bad.join(" · "));
  });
  // ผู้เขียนข้อสอบรอบ 4: ผลข้างเคียงของ R1 ชั้นเซิร์ฟเวอร์ที่ลูกค้าเห็น (ไม่อยู่ในข้อความมติ · ตรึงเป็นข้อบกพร่องให้ผู้คุมตัดสิน)
  // รอบ 5 (มติรอบ 15 T2): หน้าที่ปักรอบที่ขายไม่ได้ต้องพาไปรอบอื่นของวันเดียวกันได้ (ลิงก์ธรรมดา · ปิด JS ใช้ได้) + ข้อความใต้ปุ่มตามสภาพจริง (cta.pinned.*)
  await st("H-20", "[http] T2 (มติรอบ 15 · HTML ไม่รันสคริปต์ = ปิด JS): t ของรอบ 08:00 ที่ FULL / CLOSED / NOT_RUNNING ขณะรอบ 13:00 วันเดียวกันขายได้ — th/en: การ์ด 13:00 มีลิงก์ \"เลือกรอบนี้\" (slot.pick · aria-label = slot.choose มีเวลา) ไปที่ t ของ 13:00 · ข้อความใต้ปุ่มที่ปิด = cta.pinned.<สภาพ> {time 08:00 · next = cta.pinned.other} ไม่ใช่ cta.notYet · ตามลิงก์ ⇒ หัว 13:00 · การ์ด 13:00 เลือกอยู่ · มีแผงเลือก (+ n.ADULT=2 ⇒ มีปุ่มถือที่) (ตัวควบคุม: สินค้าไม่มีรอบ ⇒ ยังเป็น cta.notYet · ตัวจับลิงก์จับลิงก์ 08:00 ของหน้าที่เลือก 13:00 ได้)", async () => {
    needBase(); needFx(); const t08 = tok(DEP.L10a!), t13 = tok(DEP.L10b!); const bad: string[] = []; const info: string[] = [];
    type F20 = { meta: string; slots: string[]; links: { slot: string; t: string | null; text: string; label: string | null; href: string }[]; note: string; closed: string; select: number; cont: number };
    const facts = async (path: string) => (await dom()).evaluate<F20>(String.raw`((html) => { const d = new DOMParser().parseFromString(html, "text/html"); const q = (x) => d.querySelector(x);
      return { meta: (q('[data-testid="book-meta"] span') || { textContent: "" }).textContent.trim(), slots: [...d.querySelectorAll('[data-testid^="book-slot-"]')].map((e) => e.getAttribute("data-state") + ":" + e.getAttribute("data-selected")),
        links: [...d.querySelectorAll('[data-testid^="book-slot-"] a[href]')].map((a) => ({ slot: a.closest('[data-testid^="book-slot-"]').getAttribute("data-testid"), t: new URL(a.getAttribute("href"), "http://x").searchParams.get("t"), text: a.textContent.trim(), label: a.getAttribute("aria-label"), href: a.getAttribute("href") })),
        note: ((q('[data-testid="book-cta-note"]') || { textContent: "" }).textContent || "").trim(), closed: ((q('[data-testid="book-closed"]') || { textContent: "" }).textContent || "").trim(), select: d.querySelectorAll('[data-testid="book-select"]').length, cont: d.querySelectorAll('[data-testid="book-continue"]').length }; })(${JSON.stringify((await get(path)).html)})`);
    for (const lang of ["th", "en"] as const) {
      const mm = msgOf(lang); const b = `${L()}?lang=${lang}&m=${M}&d=${DL(10)}`;
      const c = await facts(`${b}&t=${t13}`); if (!c.links.some((x) => x.t === t08)) bad.push(`${lang} ตัวควบคุม: หน้าเลือก 13:00 ไม่มีลิงก์ไป 08:00 ${fmt(c.links)}`);
      const z = await facts(`/book/${SA}/t/${PRD.Z!.slug}?lang=${lang}&m=${M}`); if (z.note !== String(keyAt(mm, "cta.notYet"))) bad.push(`${lang} ตัวควบคุม: สินค้าไม่มีรอบไม่ใช่ cta.notYet "${z.note}"`);
      for (const [nm, sql, undo] of [["FULL", `UPDATE "TripDeparture" SET sold = capacity WHERE id = $1`, `UPDATE "TripDeparture" SET sold = 0 WHERE id = $1`], ["CLOSED", `UPDATE "TripDeparture" SET status = 'CLOSED' WHERE id = $1`, `UPDATE "TripDeparture" SET status = 'OPEN' WHERE id = $1`],
        ["NOT_RUNNING", `UPDATE "TripDeparture" SET status = 'CANCELLED', "cancelledAt" = now(), "cancelReason" = 'qc w1.5b H-20' WHERE id = $1`, `UPDATE "TripDeparture" SET status = 'OPEN', "cancelledAt" = NULL, "cancelReason" = NULL WHERE id = $1`]] as const) {
        await pool.query(sql, [DEP.L10a]);
        try {
          const f = await facts(`${b}&t=${t08}&n.ADULT=2`); const time = f.meta; const wantNote = String(keyAt(mm, `cta.pinned.${nm}`)).replace("{time}", time).replace("{next}", String(keyAt(mm, "cta.pinned.other")));
          const l13 = f.links.find((x) => x.slot === "book-slot-1" && x.t === t13);
          info.push(`${lang} ${nm}: ${fmt({ meta: f.meta, slots: f.slots, note: f.note, link: l13 ? { text: l13.text, label: l13.label } : null })}`);
          if (!(time.startsWith("08:00") && f.slots[0] === `${nm}:true` && l13 && l13.text === String(keyAt(mm, "slot.pick")) && l13.label === String(keyAt(mm, "slot.choose")).replace("{time}", f.slots.length ? (l13.label?.match(/\d{2}:\d{2}[–-]\d{2}:\d{2}/)?.[0] ?? "") : "") && /13:00/.test(l13.label ?? "") && f.note === wantNote && f.note !== String(keyAt(mm, "cta.notYet")) && f.cont === 0))
            bad.push(`${lang} ${nm}: ${fmt({ f, wantNote })}`);
          if (l13 && nm === "FULL" && lang === "th") { // ภาพให้ผู้คุม: เบราว์เซอร์จริง ปิด JS — หน้าที่ปักรอบเต็ม → กด "เลือกรอบนี้" → รอบ 13:00
            const { p } = await openPage(`${b}&t=${t08}&n.ADULT=2`, { w: 390, js: false }); try { const scr = p as unknown as { screenshot(o: object): Promise<unknown>; click(sel: string): Promise<void>; waitForNavigation(o: object): Promise<unknown> };
              await scr.screenshot({ path: `${SHOTS4}/t2-pinned-full-nojs-th-390.png`, fullPage: true });
              await Promise.all([scr.waitForNavigation({ waitUntil: "networkidle0", timeout: 60_000 }), scr.click('[data-testid="book-slot-1"] a[href]')]);
              const after = await p.evaluate<{ meta: string; sel: string | null; cont: number; url: string }>(`(() => ({ meta: (document.querySelector('[data-testid="book-meta"] span') || { textContent: "" }).textContent.trim(), sel: (document.querySelector('[data-testid="book-slot-1"]') || { getAttribute: () => null }).getAttribute("data-selected"), cont: document.querySelectorAll('[data-testid="book-select"]').length, url: location.search }))()`);
              info.push(`th FULL กดลิงก์ในเบราว์เซอร์ปิด JS: ${fmt(after)}`); await scr.screenshot({ path: `${SHOTS4}/t2-after-choose-1300-nojs-th-390.png`, fullPage: true });
              if (!(after.meta.startsWith("13:00") && after.sel === "true" && after.cont === 1)) bad.push(`th FULL กดลิงก์ (ปิด JS) ไม่ได้รอบ 13:00: ${fmt(after)}`); } finally { await p.close(); } }
          if (l13) { const g = await facts(l13.href), g2 = await facts(`${l13.href}&n.ADULT=2`);
            info.push(`${lang} ${nm} ตามลิงก์: ${fmt({ meta: g.meta, slots: g.slots, select: g.select, cont2: g2.cont })}`);
            if (!(g.meta.startsWith("13:00") && g.slots[1] === "OPEN:true" && g.select === 1 && g2.cont === 1)) bad.push(`${lang} ${nm} ตามลิงก์ 13:00 จองไม่ได้: ${fmt({ g, cont2: g2.cont })}`); }
        } finally { await pool.query(undo, [DEP.L10a]); }
      }
    }
    for (const l of info) console.log(`  ℹ️ H-20 ${l}`);
    ok(bad.length === 0, bad.join(" · "));
  });
  // รอบ 5 (มติรอบ 15 T1 ทาง ข): กรณีสลับรอบจากการแข่งจริง — คำตอบ /live (จริง) บอก OPEN แล้วรอบ 08:00 เปลี่ยนสภาพก่อนคำขอ RSC refresh ถึงเซิร์ฟเวอร์ (ดักคำขอ RSC ไว้ · เปลี่ยนสภาพในฐาน · แล้วปล่อย)
  await st("H-21", "[http] T1 สลับรอบต้องบอกชัด (มติรอบ 15 · เบราว์เซอร์จริง 390 · การแข่งจริง: คำตอบ /live จริง OPEN → ระหว่างคำขอ RSC refresh ที่ถูกหน่วงไว้ รอบ 08:00 กลายเป็น FULL / CLOSED / NOT_RUNNING → ปล่อยคำขอ) th/en ⇒ หน้าแสดง 13:00 (หัว · แผง) + book-live-note (role=status) = live.switched {from 08:00 · state = live.was.<สภาพ> · to 13:00} · คำขอ /live เพิ่ม 1 ครั้งไปที่ลิงก์ของ 08:00 · ปุ่มถือที่ใช้ได้กับ 13:00 (ไม่มี aria-disabled) · ตำแหน่งเลื่อนคง (ตัวควบคุม: รอบไม่เปลี่ยนสภาพ ⇒ หน้ายัง 08:00 · ข้อความ live.updated · ไม่มีคำขอ /live เพิ่ม)", async () => {
    needBase(); needFx(); const bad: string[] = []; const info: string[] = []; const { mkdirSync } = await import("node:fs"); mkdirSync(SHOTS4, { recursive: true });
    const cases = [["FULL", "th", 20], ["CLOSED", "th", 21], ["NOT_RUNNING", "th", 22], ["FULL", "en", 23], ["CLOSED", "en", 24], ["NOT_RUNNING", "en", 25], ["NONE", "th", 26]] as const;
    const deps: { a: string; b: string }[] = [];
    for (const [, , dd] of cases) deps.push({ a: await mkDep("L", DL(dd), "08:00", { capacity: 8 }), b: await mkDep("L", DL(dd), "13:00", { capacity: 8 }) });
    const gates = cases.map(() => { let open: () => void = () => undefined; const p = new Promise<void>((r) => { open = r; }); return { p, open, held: false }; });
    const pages: Pp4[] = []; const ids: string[] = [];
    try {
      for (const [k, [, lang, dd]] of cases.entries()) {
        const g = gates[k]!;
        pages.push(await open4(`${L()}?lang=${lang}&m=${M}&d=${DL(dd)}&n.ADULT=1`, { intercept: (r) => { const rq = r as unknown as Rq4; if (rq.headers()["rsc"] === "1" && rq.method() === "GET" && !g.held && /[?&]_rsc=/.test(rq.url())) { g.held = true; void g.p.then(() => r.continue().catch(() => undefined)); return true; } return false; } }));
      }
      await sleep(2_500); for (const x of pages) await x.p.evaluate(`(() => { window.__w15r4 = 1; window.scrollTo(0, 300); })()`);
      const s0 = await Promise.all(pages.map((x) => st4(x.p)));
      for (const d of deps) ids.push(...(await holdSeatsOn(d.a, 2)));
      // รอคำตอบ /live แรก (OPEN) แล้วคำขอ RSC ที่ถูกหน่วง
      for (let i = 0; i < 60 && !gates.every((g) => g.held); i++) await sleep(2_000);
      if (!gates.every((g) => g.held)) bad.push(`คำขอ RSC refresh ไม่มาครบ: ${fmt(gates.map((g) => g.held))}`);
      const liveBefore = pages.map((x) => x.lives.length);
      for (const [k, [st0x]] of cases.entries()) {
        const a = deps[k]!.a;
        if (st0x === "FULL") ids.push(...(await holdSeatsOn(a, 6)));
        else if (st0x === "CLOSED") await pool.query(`UPDATE "TripDeparture" SET status = 'CLOSED' WHERE id = $1`, [a]);
        else if (st0x === "NOT_RUNNING") await pool.query(`UPDATE "TripDeparture" SET status = 'CANCELLED', "cancelledAt" = now(), "cancelReason" = 'qc w1.5b H-21' WHERE id = $1`, [a]);
        gates[k]!.open();
      }
      await sleep(8_000);
      for (const [k, [stx, lang]] of cases.entries()) {
        const x = pages[k]!; const v = await st4(x.p); const mm = msgOf(lang); const extra = x.lives.slice(liveBefore[k]!);
        const role = await x.p.evaluate<string | null>(`(document.querySelector('[data-testid="book-live-note"]') || { getAttribute: () => null }).getAttribute("role")`);
        const t08 = tok(deps[k]!.a);
        info.push(`${stx} ${lang}: ${fmt({ meta: v.meta, note: v.note, slots: v.slots, aria: v.holdAria, cont: v.cont, sy: [s0[k]!.sy, v.sy], extra: extra.map((e) => `${new URL(e.url).searchParams.get("t") === t08 ? "t08" : "other"} ${e.status} ${e.body.slice(0, 40)}`) })}`);
        if (stx === "NONE") { if (!(v.meta.startsWith("08:00") && v.note === String(keyAt(mm, "live.updated")) && extra.length === 0 && Math.abs(v.sy - s0[k]!.sy) <= 2)) bad.push(`ตัวควบคุม (ไม่เปลี่ยนสภาพ): ${fmt({ v, extra: extra.length })}`); continue; }
        const from = s0[k]!.meta; const want = String(keyAt(mm, "live.switched")).replace("{from}", from).replace("{state}", String(keyAt(mm, `live.was.${stx}`))).replace("{to}", v.meta);
        if (!(v.meta.startsWith("13:00") && /13:00/.test(v.panel) && v.note === want && role === "status" && extra.length === 1 && new URL(extra[0]!.url).searchParams.get("t") === t08 && v.cont >= 1 && v.holdAria.every((a) => a === null) && Math.abs(v.sy - s0[k]!.sy) <= 2 && v.mark))
          bad.push(`${stx} ${lang}: ${fmt({ meta: v.meta, panel: v.panel.slice(0, 40), note: v.note, want, role, extra: extra.length, aria: v.holdAria, cont: v.cont, sy: v.sy })}`);
        if (k === 0) await x.p.screenshot({ path: `${SHOTS4}/t1-switched-full-th-390.png`, fullPage: true });
        if (k === 3) await x.p.screenshot({ path: `${SHOTS4}/t1-switched-full-en-390.png`, fullPage: true });
      }
      const errs = pages.flatMap((x) => x.errs); if (errs.length) bad.push(`console error ${fmt(errs.slice(0, 3))}`);
    } finally { for (const g of gates) g.open(); await releaseAll(ids).catch((e) => console.log(`  ⚠️ ปล่อยที่ H-21: ${errMsg(e)}`)); for (const x of pages) await x.p.close().catch(() => undefined); for (const l of info) console.log(`  ℹ️ H-21 ${l}`); }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("H-19", "[http] R2 (มติรอบ 14 · เบราว์เซอร์จริง · /live ถูกดักให้ตอบ 503): ผิดพลาด 3 ครั้ง (≈60·120·180 วิ) ⇒ หยุด (ไม่ถามต่อ 30 วิ) · แท็บซ่อน (visibility hidden) + online ⇒ ไม่ถาม · แท็บกลับมามองเห็น ⇒ ถาม 1 ครั้งทันที · ผิดอีก (ตัวนับเริ่มใหม่) · หยุดอีกครั้ง แล้ว online ⇒ ถาม 1 ครั้ง (ห่างครั้งก่อน ≥ 60 วิ) · console ไม่มี error ของหน้า (นอกจากคำขอ 503)", async () => {
    needBase(); needFx(); let fail = true;
    const P = await open4(`${L()}?lang=th&m=${M}&d=${DL(11)}`, { intercept: (r) => { if (fail && /\/live$/.test(new URL(r.url()).pathname)) { void r.respond({ status: 503, contentType: "application/json", body: "{}" }); return true; } return false; } });
    const asks = () => P.lives.map((e) => Math.round(e.t / 1000)); const bad: string[] = [];
    const setHidden = (h: boolean) => P.p.evaluate(`(() => { Object.defineProperty(document, "hidden", { configurable: true, get: () => ${h} }); Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "${h ? "hidden" : "visible"}" }); document.dispatchEvent(new Event("visibilitychange")); })()`);
    try {
      for (let i = 0; i < 120 && P.lives.length < 3; i++) await sleep(2_000); await sleep(65_000); const a0 = asks(); // หยุดแล้ว 65 วิ ⇒ ไม่มีคำขอเพิ่ม
      await setHidden(true); await P.p.evaluate(`window.dispatchEvent(new Event("online"))`); await sleep(3_000); const a1 = asks();
      await setHidden(false); await sleep(3_000); const a2 = asks();
      for (let i = 0; i < 100 && P.lives.length < 6; i++) await sleep(2_000); const a3 = asks();
      await sleep(30_000); await P.p.evaluate(`window.dispatchEvent(new Event("online"))`); await sleep(10_000); const a4 = asks(); // online 30 วิหลังหยุด ⇒ ยังไม่ถาม (ห่าง < 60)
      for (let i = 0; i < 20 && P.lives.length < 7; i++) await sleep(2_000); await sleep(5_000); const a5 = asks();
      console.log(`  ℹ️ H-19 คำขอ /live (วินาที): หยุดครั้งแรก ${fmt(a0)} · ซ่อน+online ${fmt(a1)} · กลับมามองเห็น ${fmt(a2)} · หยุดครั้งที่สอง ${fmt(a3)} · online 30 วิหลังหยุด (10 วิ) ${fmt(a4)} · ครบ 60 วิ ${fmt(a5)}`);
      const gaps = (xs: number[]) => xs.slice(1).map((x, i) => x - xs[i]!);
      if (!(a0.length === 3 && gaps(a0).every((g) => g >= 58 && g <= 66))) bad.push(`3 ครั้งแล้วหยุด: ${fmt(a0)}`);
      if (a1.length !== 3) bad.push(`ซ่อน+online ถาม: ${fmt(a1)}`);
      if (!(a2.length === 4 && a2[3]! - a0[2]! >= 60)) bad.push(`กลับมามองเห็น ⇒ 1 ครั้งทันที: ${fmt(a2)}`);
      if (!(a3.length === 6)) bad.push(`ตัวนับเริ่มใหม่ (ผิดอีก 3 จึงหยุด): ${fmt(a3)}`);
      if (a4.length !== 6) bad.push(`online เร็วกว่า 60 วิหลังครั้งก่อน ⇒ ต้องยังไม่ถาม: ${fmt(a4)}`);
      if (!(a5.length === 7 && a5[6]! - a3[5]! >= 59)) bad.push(`online ⇒ ถาม 1 ครั้งเมื่อครบ 60 วิ: ${fmt(a5)}`);
      const errs = P.errs.filter((e) => !/503|Failed to load resource/i.test(e)); if (errs.length) bad.push(`console ${fmt(errs)}`);
    } finally { fail = false; await P.p.close().catch(() => undefined); }
    ok(bad.length === 0, bad.join(" · "));
  });
  // ── V8 หน้านอก /book (ค่าตั้งต้น + ตัวตัดรุ่น 4 ของ trips-w15-v8 · แบบ qc-trips-w1.5a H-9) ──
  await st("H-9", "[http] V8: HTML ของหน้านอก /book 7 หน้า (/ th/en · /login · /app + /app/settings/branding ล็อกอินเจ้าของร้าน seed th/en · /b/<slug>) เท่าค่าตั้งต้น W1.5a ทุกไบต์หลัง normV8 รุ่น 4 + หัวตอบเท่าเดิม + สถานะเดิม · ไม่มี x-middleware-*", async () => {
    needBase(); const base = asRec(JSON.parse(read(V8_FILE) || "null")); ok(base && Array.isArray(base.pages) && base.norm === V8_NORM, `ค่าตั้งต้นไม่ใช่รุ่น ${V8_NORM}`);
    const owner0 = FX.SHOP_DIVE.users[0]!; const u = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email = $1`, [owner0.email]))[0]; ok(u, "ไม่พบเจ้าของร้าน seed");
    const token = "w15b" + randomBytes(24).toString("hex"); const sid = rid("s"); const ttl = new Date(Date.now() + 3_600_000);
    const hash = (await import("@/lib/core/hash")) as { sha256: (s: string) => string };
    await insertRow("Session", { id: sid, userId: u!.id, tokenHash: hash.sha256(token), userAgent: "qc-trips-w1.5b", idleExpiresAt: ttl, expiresAt: ttl, createdAt: new Date(), updatedAt: new Date() }); sessionIds.push(sid);
    const app = `shark_session=${token}; shark_tenant=${FX.SHOP_DIVE.tenant.id}`;
    const pages = [{ name: "home", path: "/", cookie: "" }, { name: "home-en", path: "/", cookie: "LOCALE=en" }, { name: "login", path: "/login", cookie: "" }, { name: "app", path: "/app", cookie: app },
      { name: "app-branding", path: "/app/settings/branding", cookie: app }, { name: "app-branding-en", path: "/app/settings/branding", cookie: `${app}; LOCALE=en` }, { name: "portal", path: `/b/${FX.SHOP_DIVE.tenant.slug}`, cookie: "" }];
    const buildIdOf = (html: string) => /"buildId":"([^"]+)"|\\"b\\":\\"([^\\"]+)\\"|"b":"([^"]+)"/.exec(html)?.slice(1).find(Boolean) ?? null;
    const bad: string[] = [];
    for (const pg0 of pages) {
      const b = (base!.pages as Rec[]).find((x) => x.name === pg0.name); if (!b) { bad.push(`${pg0.name} ไม่มีในค่าตั้งต้น`); continue; }
      let g: Got | null = null, today = ""; for (let k = 0; k < 2; k++) { const a0 = bkkYmd(Date.now()); g = await get(pg0.path, pg0.cookie ? { cookie: pg0.cookie } : {}); today = bkkYmd(Date.now()); if (a0 === today) break; }
      const td = V8_TODAY_PAGES.has(pg0.name) ? today : null; const s = sha(normV8(g!.html, buildIdOf(g!.html), td)); const hd = hdrList(g!.headers), bh = hdrList(b.headers as string[]);
      if (g!.status !== b.status || g!.location !== b.location) bad.push(`${pg0.name} สถานะ ${g!.status} ≠ ${String(b.status)}`);
      if (s !== b.sha256) bad.push(`${pg0.name} HTML ต่าง${td ? ` (วันนี้ ${td} ${fmt(todayHits(g!.html, td))})` : ""}`);
      if (!isDeepStrictEqual(hd, bh)) bad.push(`${pg0.name} หัวต่าง: เพิ่ม ${fmt(hd.filter((x) => !bh.includes(x)))} ขาด ${fmt(bh.filter((x) => !hd.includes(x)))}`);
      if (hd.some((x) => x.startsWith("x-middleware-"))) bad.push(`${pg0.name} มี x-middleware-*`);
    }
    ok(bad.length === 0, bad.slice(0, 4).join(" · "));
  });
  groupLine("H");
  exitCode = cks.some((c) => c.res !== "PASS" && c.res !== "SKIP" && c.res !== "KNOWNRED") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { if (holdIdsAll.length) console.log(`  ⚠️ hold ค้างก่อนลบร้าน ${holdIdsAll.length} (ลบไปพร้อมร้านชั่วคราว)`); } catch { /* */ }
  try { const PUB = (await import("@/lib/platform/trips-public")) as { bookClientKey: (ip: string) => string | null }; const ks = [...new Set(ipsUsed.map((ip) => PUB.bookClientKey(ip)).filter(Boolean))] as string[];
    for (let i = 0; i < ks.length; i += 200) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key = ANY($1::text[])`, [ks.slice(i, i + 200).flatMap((k) => [`trips:book:none:${k}`, `trips:token:none:${k}`])]); } catch (e) { console.log(`  ⚠️ cleanup ถังของเครื่อง: ${errMsg(e)}`); }
  try { if (sessionIds.length) await pool.query(`DELETE FROM "Session" WHERE id = ANY($1::text[])`, [sessionIds]); } catch (e) { console.log(`  ⚠️ cleanup session: ${errMsg(e)}`); }
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try {
    const left = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]))[0]?.n ?? -1;
    const leftU = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]))[0]?.n ?? -1;
    const leftS = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Session" WHERE "userAgent" = 'qc-trips-w1.5b'`))[0]?.n ?? -1;
    const seedHolds = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripHold" WHERE "tenantId" = $1 AND status = 'ACTIVE'`, [FX.SHOP_DIVE.tenant.id]))[0]?.n ?? -1;
    const tmpHolds = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripHold" h JOIN "Tenant" t ON t.id = h."tenantId" WHERE t.slug LIKE $1`, [`${SLUG}%`]))[0]?.n ?? -1;
    console.log(`  🧹 หลังลบ: ร้านชั่วคราวค้าง ${left} · ผู้ใช้ชั่วคราวค้าง ${leftU} · session ค้าง ${leftS} · hold ของร้านชั่วคราวค้าง ${tmpHolds} · hold ACTIVE ร้าน seed ก่อน ${seedActiveBefore} หลัง ${seedHolds}`);
  } catch (e) { console.log(`  ⚠️ ตรวจของค้าง: ${errMsg(e)}`); }
  try { await (browser as { close(): Promise<void> } | null)?.close(); } catch { /* */ } // TS2339: ตัวแปรถูกกำหนดในฟังก์ชัน ⇒ TS แคบเป็น null ตรงนี้ — ปิดเบราว์เซอร์จริงเหมือนเดิม
  try { const { rmSync } = await import("node:fs"); for (const d of [profile, `/tmp/snap-private-tmp/snap.chromium${profile}`]) rmSync(d, { recursive: true, force: true }); } catch { /* */ }
  try { const dbm = await tryImport("@/lib/core/db"); const p = asRec(dbm.mod?.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } catch { /* */ }
  try { await qcPrisma.$disconnect(); } catch { /* */ }
  await pool.end().catch(() => undefined);
}
function execOk(args: string[]): boolean { try { execFileSync("git", ["-C", ROOT, ...args], { stdio: "ignore" }); return true; } catch { return false; } }
function listAll(rel: string): string[] { const abs = join(ROOT, rel); if (!existsSync(abs)) return []; const out: string[] = []; for (const n of readdirSync(abs)) { const p = join(rel, n); if (statSync(join(ROOT, p)).isDirectory()) out.push(...listAll(p)); else out.push(p); } return out; }
const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS W1.5b · หน้าจอง: ที่ว่างสด + เขตเวลาเครื่อง + หนี้มติรอบ 7 =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} · ข้าม ${by("SKIP").length} · หนี้ (KNOWNRED) ${by("KNOWNRED").join(" ") || "ไม่มี"}${BASE_URL ? "" : " (ไม่มี --base)"}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, base: BASE_URL || null, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), knownRed: by("KNOWNRED"), groups: groupsOut })}`);
process.exit(exitCode);
