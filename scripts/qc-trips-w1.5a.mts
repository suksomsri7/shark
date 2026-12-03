// QC — TRIPS W1.5a · หน้าจองสาธารณะ /book/[shop]: ความเร็วส่วนเอกสาร (เลิกส่งข้อความแอป) + <html lang> ตามหน้า + เข้าถึงง่าย (AA) ฝั่งเซิร์ฟเวอร์
// oracle ของผู้เขียนข้อสอบอิสระ W1.5a รอบ 0 (2 ธ.ค. 2569 · เขียนจากใบ ledger/trips-briefs/W1.5.md ร่างรอบ 1 + มติผู้คุมรอบ 1 — ก่อนผู้สร้างแตะโค้ด) — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม)
//
// ป้ายระดับในชื่อข้อ: [pure] ฟังก์ชันบริสุทธิ์ · [code] อ่านซอร์ส/git · [proxy] เรียก proxy() ของ src/proxy.ts ตรง (NextRequest จริง · ไม่ต้องมีเซิร์ฟเวอร์)
//                     [db] ตัวโหลดหน้าจริงบนร้านชั่วคราว + ตัวนับ SQL · [http] ยิง HTTP ไปเซิร์ฟเวอร์ QC (--base · ไม่มี ⇒ SKIP ระบุชัด) + แยก DOM ด้วย DOMParser ของ chromium (ไม่รันสคริปต์ของหน้า)
// กลุ่ม: PC ตัวควบคุม · S ขอบเขต/ซอร์ส (A6 A7 A8 A9 + สัญญา §2.1) · P bookAccentOf (§2.2) · PX proxy (§3.3) · V6 คำสั่ง SQL · H หน้าเว็บจริง (A1–A5 A7 A10 V4 V7 V8 + หัวปลอม)
// ผลต่อข้อ: PASS · FAIL (ข้อสอบเห็นงานแล้วแต่ผิด หรือของเดิมพัง) · NOTBUILT (ยังไม่มีงานของใบ — หลักฐานตามข้อ) · SKIP (ต้องมี --base)
//   ⚠️ NOTBUILT นับเป็นไม่ผ่าน (exit 1) — เกณฑ์รับ §4.1 = ทุกข้อ PASS เมื่อรันพร้อม --base
//
// 🔴 สัญญาที่ข้อสอบตรึง (ใบไม่ได้ระบุตรงตัว — ผู้เขียนข้อสอบเลือก · แย้งได้ทาง wo-notes):
//   · bookAccentOf ส่งออกจาก @/components/book/BookShell (named) · ช่องสีปัดเศษ Math.round หรือ Math.floor ก็ได้ (ข้อสอบยอมทั้งสอง) · k เริ่ม 1.00 แล้ว 0.95 … 0.20
//     accent-soft = สีแบรนด์ 8% บนขาว (ช่องละ 255 + 0.08·(c − 255) · ปัดหรือไม่ปัดก็ได้) · ink ≥ 4.5 กับ #fafafa และ soft · line ≥ 3 กับ #ffffff และ #fafafa
//   · V4 คีย์ตัวแทน = `"pos":{"register":` และ `"trips":{"bk":` (ดิบหรือหนีอักขระใน RSC payload) · ตัวควบคุมบวก = หน้า `/` (นอก /book) ต้องยังมี
//   · V8 ตัดก่อนเทียบ (normV8): buildId · ชื่อไฟล์ใต้ static/(chunks|css|media) (คงจำนวน/ลำดับ — เพิ่ม/ลด <script>/<link> ยังจับได้) · nonce="…" · หัว date/etag/set-cookie/x-nextjs-*/content-length
//     ค่าตั้งต้น = ledger/trips-probes/w1.5/v8-baseline.json (บันทึกด้วย --record-v8 บน build ก่อนมีงาน · ไม่มีข้อมูลบุคคล/ความลับ — เก็บ sha256 + ขนาด + หัว) · HTML ดิบเก็บที่ scratchpad/w1.5/baseline/v8/
//   · A10 "ลำดับเดียวกัน" = ลำดับของ data-testid ที่มีทั้งในหน้า c/ และ my/ (ใน <main>) เท่ากัน และ book-shop อยู่ในลำดับนั้น
//   · V6 นับคำสั่งของหน้า = openBookShop (P1) / openBookProduct + quoteBookSelection ตามที่หน้าเรียกจริง (P2–P4) บนร้านชั่วคราว นาฬิกาตรึง 2027-03-01 10:00 (เวลาร้าน) · ตรึงจากรอบ 0
// 🔴 ร้านชั่วคราว slug `trips-w15a-*` · ผู้ใช้ `trips-w15a-*@shark.local` · ลบใน finally + กวาดค้างตอนเริ่ม · session ที่ mint ให้เจ้าของร้าน seed (V8 หน้า /app) ลบใน finally
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-w1.5a.mts [--base http://127.0.0.1:3242] [--record-v8]
//   (ห้าม timeout ครอบ · ห้าม kill กลางคัน · ห้ามรันพร้อมข้อสอบ TRIPS อื่น) · --record-v8 = เขียนค่าตั้งต้น V8 (ผู้เขียนข้อสอบ/ผู้คุมเท่านั้น · ก่อนมีงาน)
// ผลรอบ 0 (ก่อนมีงาน · build ba79a0e4d · 2 ธ.ค.): --base ⇒ ผ่าน 17/33 (PC 5/5 · S-1 S-2 S-3 S-6 · V6 ×4 · H-3 H-6 H-8 H-9) · NOTBUILT 16 (S-4 S-5 S-7 S-8 P-1..3 PX-1..3 H-1 H-2 H-4 H-5 H-7 H-10) · FAIL 0
//   ไม่มี --base ⇒ ผ่าน 12 · NOTBUILT 10 · SKIP 11 · FAIL 0 · ตัวควบคุมบวกของ S P PX: ทำให้เขียวครบด้วยงานอ้างอิงของผู้เขียนข้อสอบในทรีชั่วคราว (ไม่ commit) — ข้อ H ใช้ตัวควบคุมในตัวข้อ
// ORACLE W1.5a รอบ 2 (3 ธ.ค. 2569 · หลังผู้สร้าง r2 659ce14bc · มติผู้คุมรอบ 3 G1–G4 + รอบ 4):
//   + H-12 (G1 ก้อนรอบเต็มอยู่ใน/หลังเป้า #book-select · DOM + เบราว์เซอร์ 390 ปิด JS) · H-13 (G3 ป้ายขั้นปัจจุบันไม่ถูกตัดที่ 320 th/en) · H-14 (G4 หัวบน path ที่ matcher ข้าม = หนี้ W15-PX-MATCHER)
//   + H-15 (G2 = หนี้ W15-G2-FRAGMENT · KNOWNRED) · PC-5 (ตัวควบคุมตัวตัด V8 รุ่น 2: แถว provider ลบ/แก้ ⇒ จับได้) · H-10 รัดหนี้ W15-NF-SHELL (เฉพาะอาการโครง 404 ล้วน) · S-1 ตัวควบคุมของตัวตัดสินขอบเขต
//   หนี้ที่ระบุชื่อ (KNOWNRED · ไม่นับไม่ผ่าน): W15-NF-SHELL (H-10) · W15-PX-MATCHER (H-14) · W15-G2-FRAGMENT (H-15)
// ORACLE W1.5a รอบ 3 (3 ธ.ค. 2569 · มติผู้คุมรอบ 5): ตัวตัด V8 รุ่น 3 — ตัดเฉพาะ "วันนี้" ของหน้า /app (ป้ายวัน CalendarDayNav ทั้งก้อน + ค่าของคีย์ todayStr · วันที่ไทย ณ เวลายิง)
//   rehash ค่าตั้งต้นจาก HTML ดิบรอบ 0 (วันนี้ = วันที่ไทยของ base.at) · PC-6 ตัวควบคุม: เลื่อนวันนี้ ⇒ เท่า · วันอื่นไม่ถูกตัด · แก้ตัวอักษรอื่น 1 ตัว ⇒ ต่าง
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { AsyncLocalStorage } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import * as FX from "./trips-fixture.mjs";
import { fromMainMerge } from "./trips-main-merge.mjs";
import { W15A_FILES, W15_ORACLE, w15ControlOk } from "./trips-lane-w15.mjs";

const LABEL = "qc-trips-w1.5a";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
const argv = process.argv.slice(2);
const argOf = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const BASE_URL = (argOf("--base") ?? "").replace(/\/+$/, "");
const RECORD_V8 = argv.includes("--record-v8");
if (BASE_URL && new URL(BASE_URL).port === "3215") { console.error("🔴 :3215 คือ server ของ CRM"); process.exit(2); }
if (RECORD_V8 && !BASE_URL) { console.error("🔴 --record-v8 ต้องมี --base"); process.exit(2); }

// ═══════════════ ตัวนับคำสั่ง SQL จริง (ก่อน import @/lib/core/db · แบบ qc-trips-w1.4) ═══════════════
let sqlLog: string[] = [];
let counting = false;
const qcPrisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }), log: [{ emit: "event", level: "query" }] });
(qcPrisma as unknown as { $on: (e: string, cb: (ev: { query: string }) => void) => void }).$on("query", (ev) => { if (counting) sqlLog.push(ev.query); });
(globalThis as unknown as { prisma?: unknown }).prisma = qcPrisma;
const realSql = () => sqlLog.filter((x) => !/^\s*(BEGIN|COMMIT|ROLLBACK|DEALLOCATE|SET|SAVEPOINT|RELEASE)\b/i.test(x));
const measure = async <T,>(f: () => Promise<T>): Promise<{ n: number; r: T }> => { await f(); sqlLog = []; counting = true; try { const r = await f(); return { n: realSql().length, r }; } finally { counting = false; } };

// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "SKIP" | "NOTBUILT" | "KNOWNRED";
type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
class NotBuilt extends Error {}
class Skip extends Error {}
/** ORACLE-EDIT W1.5a รอบ 1 (มติ R1): แดงที่รับเป็นหนี้ที่ระบุชื่อ — ข้อยังรัน · ไม่นับเป็นไม่ผ่าน (exit) แต่แสดงทุกครั้ง · ถ้าอาการเปลี่ยนจากที่ระบุ ⇒ FAIL/NOTBUILT ตามปกติ */
class KnownRed extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 300); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
/** ยังไม่มีงานของใบ (หลักฐานตามข้อ) */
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
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const rid = (p: string) => `w15aqc_${p}_${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
const SLUG = "trips-w15a-";
const EMAIL_PREFIX = "trips-w15a-";
const DAY = 86_400_000;
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const ymdBkk = (ms: number) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);

// ═══════════════ สเปก (ใบ §2.1 · §2.5 · §3.3 · §3.4) ═══════════════
const BK = "src/components/book/";
/** [ไฟล์, ลบได้สูงสุด, เพิ่มได้สูงสุด] — ใบ §2.1 (ต้องเท่ากับ W15A_FILES ของ scripts/trips-lane-w15.mts) */
const SCOPE: [string, number, number][] = [
  ["src/proxy.ts", 3, 22], ["src/app/layout.tsx", 3, 12], [BK + "BookShell.tsx", 2, 32], [BK + "BookIndex.tsx", 1, 1], [BK + "BookProduct.tsx", 9, 11] /* ORACLE-EDIT W1.5a รอบ 2 · มติรอบ 4 งบ G1 (ผู้สร้าง r2 ตามที่ใช้จริง) */, [BK + "BookFull.tsx", 1, 1],
  [BK + "BookCheckout.tsx", 7, 8] /* ใบ :40 −1/+1 + :44,49,53,57,63,68 "−5/+6" — 6 บรรทัดที่ระบุ + ค่าคงที่ id 1 บรรทัด ⇒ −6/+7 · ผู้เขียนข้อสอบใช้ −7/+8 (รวม :40) — แจ้งผู้คุม */, [BK + "BookCalendar.tsx", 6, 6] /* ORACLE-EDIT W1.5a รอบ 1 · มติ R2: +4/−4 เพิ่ม (:131,138) */, [BK + "BookFlowParts.tsx", 4, 4] /* ใบ −3/+4 แต่ต้องแก้ 4 บรรทัด (text-xs ×2 · ลายเซ็น BookError · กล่องรับ id) — แจ้งผู้คุม */, [BK + "BookSelect.tsx", 3, 9] /* ORACLE-EDIT W1.5a รอบ 2 · มติรอบ 4 งบ G1 */,
];
const ORACLE_FILES = [...W15_ORACLE];
const FORBIDDEN: RegExp[] = [/^prisma\//, /^src\/lib\/core\//, /^src\/lib\/branding\//, /^src\/lib\/modules\/trips\//, /^src\/lib\/platform\/trips-(book|self)[\w-]*\.ts$/, /^src\/app\/book\/.*actions\.ts$/,
  /^next\.config\./, /^src\/app\/globals\.css$/, /^src\/i18n\//, /^package\.json$/, /^pnpm-lock\.yaml$/, /^src\/messages\//, /^src\/components\/book\/Book(Reservation|Self|Prices)\.tsx$/,
  /^scripts\/(seed-trips[\w.-]*|trips-fixture\.mts|qc-trips-[\w.]+\.mts)$/];
const HDR = "x-shark-book-locale";
const V8_FILE = "ledger/trips-probes/w1.5/v8-baseline.json";
const V8_RAW_DIR = "scratchpad/w1.5/baseline/v8";
/** V6 ค่าตรึงรอบ 0 (ร้านชั่วคราวของข้อสอบนี้ · นาฬิกาตรึง) — null = ยังไม่ตรึง (ข้อแดงพร้อมค่าที่วัดได้) */
const V6_PIN: Record<string, number | null> = { P1: 4, P2: 161, P3: 161, P4: 177 }; // รอบ 0 (2 ธ.ค. 2569 · build ba79a0e4d) — วัด 2 รอบได้เท่ากัน
const NOW_V6 = new Date("2027-03-01T03:00:00.000Z");
const V6_DATE = "2027-03-20";
const R = FX.PRODUCT_RACHA;
const AD = R.adultSatang, CH = R.childSatang, PA = R.parkAdultSatang, PC_ = R.parkChildSatang;

// ═══════════════ ตัวช่วยบริสุทธิ์ของข้อสอบ ═══════════════
const hexRgb = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lin = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const lumOf = (c: number[]) => 0.2126 * lin(c[0]!) + 0.7152 * lin(c[1]!) + 0.0722 * lin(c[2]!);
const contrast = (a: number[], b: number[]) => { const x = lumOf(a), y = lumOf(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const toHex = (c: number[]) => "#" + c.map((v) => v.toString(16).padStart(2, "0")).join("");
const KS = [1, ...Array.from({ length: 16 }, (_, i) => +(0.95 - i * 0.05).toFixed(2))]; // 1.00, 0.95 … 0.20
/** ค่าคาดของ bookAccentOf ตามใบ §2.2 — ทุกแบบปัดเศษที่ยอมรับ (Set ของคำตอบที่ถูก) */
function expectAccent(hex: string | null): { ink: Set<string | null>; line: Set<string | null> } {
  if (hex === null) return { ink: new Set([null]), line: new Set([null]) };
  const c = hexRgb(hex.toLowerCase()); const ink = new Set<string | null>(), line = new Set<string | null>();
  // ยอม: ปัด Math.round/Math.floor · k ทศนิยมตรง หรือ k ที่คิดสะสมแบบลอยตัว (เช่น 1 − 7×0.05 = 0.6499…) · พื้นทินท์ปัดหรือไม่ปัด
  for (const rnd of [Math.round, Math.floor]) for (const eps of [0, -1e-9]) for (const softRnd of [(x: number) => x, Math.round]) {
    const soft = c.map((v) => softRnd(255 + 0.08 * (v - 255)));
    const pick = (need: number, bgs: number[][]) => { for (const k of KS) { const d = c.map((v) => rnd(v * k + (k < 1 ? eps : 0))); if (bgs.every((b) => contrast(d, b) >= need)) return toHex(d); } return "var(--color-ink)"; };
    ink.add(pick(4.5, [[250, 250, 250], soft])); line.add(pick(3, [[255, 255, 255], [250, 250, 250]]));
  }
  return { ink, line };
}
/** V4: ข้อความแอปใน HTML (ดิบหรือหนีอักขระใน RSC payload) */
const APP_MSG = [{ name: "pos.register", re: /\\*"pos\\*":\s*\{\s*\\*"register\\*":/ }, { name: "trips.bk", re: /\\*"trips\\*":\s*\{\s*\\*"bk\\*":/ }];
const appMsgIn = (html: string) => APP_MSG.filter((m) => m.re.test(html)).map((m) => m.name);
const htmlLang = (html: string): string | null => /<html\b[^>]*\slang="([^"]*)"/i.exec(html)?.[1] ?? null;
/** V8: ตัดค่าที่เปลี่ยนต่อ build/ต่อคำขอ */
/** ตัวตัดรุ่น 1 (รอบ 0) — ใช้ยืนยันว่า HTML ดิบคือชุดเดียวกับค่าตั้งต้นก่อน rehash เท่านั้น */
function normV8Legacy(html: string, buildId: string | null): string {
  let s = html;
  if (buildId) s = s.split(buildId).join("<BUILD>");
  return s.replace(/(static\/(?:chunks|css|media)\/)[^"'\s\\)?]+/g, "$1<F>").replace(/\snonce="[^"]*"/g, ' nonce="<N>"');
}
// ORACLE-EDIT W1.5a รอบ 3 (มติผู้คุมรอบ 5 · ตัวตัดรุ่น 3): หน้า /app แสดง "วันนี้" (ป้ายวันของ CalendarDayNav + prop todayStr) ⇒ ค่าตั้งต้นผูกวันที่
//   ตัดเฉพาะข้อความของ "วันนี้" ณ เวลาที่ยิง (เวลาไทย) — ป้ายวันต้องตรงทั้งก้อน ">ป้าย<" และ todayStr ต้องเป็นค่าของคีย์ todayStr เท่านั้น · วันที่อื่น/ที่อื่นไม่ตัด · ใช้เฉพาะหน้าใน V8_TODAY_PAGES
const V8_TODAY_PAGES = new Set(["app"]);
const bkkYmd = (ms: number) => new Date(ms + 7 * 3_600_000).toISOString().slice(0, 10);
const addYmd = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
/** ป้ายวันแบบเดียวกับ dayLabel ของ src/components/calendar/CalendarDayNav.tsx (th-TH · weekday long · day numeric · month short · year numeric · Asia/Bangkok) */
const thDayLabel = (ymd: string) => new Date(`${ymd}T12:00:00+07:00`).toLocaleDateString("th-TH", { weekday: "long", day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Bangkok" });
const todayKeyRe = (ymd: string) => new RegExp(`(\\\\*"todayStr\\\\*":\\\\*")${ymd}(\\\\*")`, "g");
function cutToday(html: string, ymd: string): string {
  return html.split(`>${thDayLabel(ymd)}<`).join(">[TODAY-LABEL]<").replace(todayKeyRe(ymd), "$1[TODAY]$2");
}
const todayHits = (html: string, ymd: string) => ({ label: html.split(`>${thDayLabel(ymd)}<`).length - 1, key: [...html.matchAll(todayKeyRe(ymd))].length });
function normV8(html: string, buildId: string | null, today: string | null = null): string {
  let s = today ? cutToday(html, today) : html;
  if (buildId) s = s.split(buildId).join("<BUILD>");
  s = s.replace(/(static\/(?:chunks|css|media)\/)[^"'\s\\)?]+/g, "$1<F>");
  s = s.replace(/\snonce="[^"]*"/g, ' nonce="<N>"');
  // ORACLE-EDIT W1.5a รอบ 1 (ตัวตัดรุ่น 2): RSC payload ถูกตัดเป็นก้อน <script>self.__next_f.push([1,"…"])</script> ตามจังหวะสตรีม (ต่อคำขอ) และแถวที่ resolve ช้าเร็วสลับลำดับได้
  //   ⇒ ดึงทุกก้อนออก ต่อกัน แยกเป็นแถว (\n) เรียง แล้วต่อท้ายเอกสาร — เนื้อหาทุกแถวยังต้องเท่ากันทุกไบต์ · โครง HTML ที่เหลือต้องเท่ากันทุกไบต์
  const parts: string[] = [];
  s = s.replace(/<script[^>]*>self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)<\/script>/g, (_m, p1: string) => { parts.push(p1); return ""; });
  if (parts.length) s += `<!--RSC:v2-->${parts.join("").split("\\n").sort().join("\\n")}`;
  return s;
}
const V8_NORM = 3;
/** วันนี้ของหน้า (เฉพาะหน้าใน V8_TODAY_PAGES) — ค่าตั้งต้น: p.today (บันทึกตอน rehash จากเวลาบันทึก base.at) */
const v8TodayOf = (p: Rec) => (V8_TODAY_PAGES.has(String(p.name)) ? (p.today as string | undefined) ?? null : null);
const V8_DROP_HDR = /^(date|etag|set-cookie|content-length|x-nextjs-[\w-]+|keep-alive|connection|transfer-encoding)$/i;
// ORACLE-EDIT W1.5a รอบ 1: ค่าในหัวตอบ (Link preload) ตัดชื่อไฟล์ static แบบเดียวกับ HTML (มติ R4 — CSS ของ Tailwind เปลี่ยน hash เมื่อมีคลาสใหม่) · จำนวน/ลำดับคงเดิม
const normHdr = (v: string) => v.replace(/(static\/(?:chunks|css|media)\/)[^"'\s\\)?<>;,]+/g, "$1<F>"); // ไม่จับ "<" ⇒ ตัดซ้ำได้ผลเดิม
const hdrList = (h: Headers | string[]) => (Array.isArray(h) ? h.map((x) => { const i = x.indexOf(": "); return [x.slice(0, i), x.slice(i + 2)] as [string, string]; }) : [...h.entries()]).filter(([k]) => !V8_DROP_HDR.test(k)).map(([k, v]) => `${k.toLowerCase()}: ${normHdr(v)}`).sort();

// ORACLE-EDIT W1.5a รอบ 1: --rehash-v8 = คิด sha256 ของค่าตั้งต้น V8 ใหม่ด้วยตัวตัดรุ่นปัจจุบัน จาก HTML ดิบที่บันทึกรอบ 0 (V8_RAW_DIR · build ก่อนมีงาน) — ไม่ยิงเซิร์ฟเวอร์ · ไม่แตะฐาน
if (argv.includes("--rehash-v8")) {
  const base = JSON.parse(read(V8_FILE)) as { norm?: number; pages: Rec[] } & Rec;
  for (const p of base.pages) {
    const raw = read(join(V8_RAW_DIR, `${String(p.name)}.html`)); if (!raw) { console.error(`🔴 ไม่มี HTML ดิบ ${V8_RAW_DIR}/${String(p.name)}.html`); process.exit(2); }
    if (Buffer.byteLength(raw) !== p.bytes) { console.error(`🔴 ${String(p.name)}: HTML ดิบ ${Buffer.byteLength(raw)} ไบต์ ≠ ค่าตั้งต้น ${String(p.bytes)}`); process.exit(2); }
    if (sha(normV8Legacy(raw, (p.buildId as string | null) ?? null)) !== (p.sha256_r0 ?? p.sha256)) { console.error(`🔴 ${String(p.name)}: HTML ดิบไม่ใช่ชุดเดียวกับค่าตั้งต้น (sha รุ่น 1 ไม่ตรง)`); process.exit(2); }
    p.sha256_r0 = p.sha256_r0 ?? p.sha256; p.headers = hdrList(p.headers as string[]);
    // รุ่น 3 (ORACLE-EDIT W1.5a รอบ 3): วันนี้ของ HTML ดิบ = วันที่ไทยของเวลาบันทึก base.at · ต้องพบป้ายวัน 1 + todayStr 1 พอดี
    if (V8_TODAY_PAGES.has(String(p.name))) { const t = bkkYmd(Date.parse(String(base.at))); const h = todayHits(raw, t); if (h.label !== 1 || h.key !== 1) { console.error(`🔴 ${String(p.name)}: HTML ดิบรอบ 0 ไม่มี "วันนี้" ${t} ครบ (ป้าย ${h.label} · todayStr ${h.key})`); process.exit(2); } p.today = t; }
    p.sha256 = sha(normV8(raw, (p.buildId as string | null) ?? null, v8TodayOf(p)));
  }
  base.norm = V8_NORM; base.rehash = `${new Date().toISOString()} · ตัวตัดรุ่น ${V8_NORM} (ORACLE-EDIT W1.5a รอบ 1/3 · จาก HTML ดิบรอบ 0 ชุดเดิม — ตรวจ sha รุ่น 1 ตรงก่อน${V8_NORM >= 3 ? " · รุ่น 3 ตัด \"วันนี้\" ของหน้า /app ตามมติรอบ 5" : ""})`;
  writeFileSync(join(ROOT, V8_FILE), JSON.stringify(base, null, 1)); console.log(`✅ rehash ${base.pages.length} หน้า → ${V8_FILE}`); process.exit(0);
}

// ═══════════════ ฐาน · ร้านชั่วคราว ═══════════════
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
const nextIp = () => { ipN++; const ip = `100.69.${(ipN >> 8) & 255}.${ipN & 255}`; ipsUsed.push(ip); return ip; };

// ═══════════════ HTTP + DOMParser (chromium · ไม่รันสคริปต์ของหน้า) ═══════════════
type Got = { status: number; html: string; headers: Headers; location: string | null };
const get = async (path: string, h: Record<string, string> = {}): Promise<Got> => {
  const r = await fetch(`${BASE_URL}${path}`, { headers: { "x-forwarded-for": nextIp(), ...h }, redirect: "manual", signal: AbortSignal.timeout(90_000) });
  return { status: r.status, html: await r.text(), headers: r.headers, location: r.headers.get("location") };
};
/** ORACLE-EDIT W1.5a รอบ 1: ส่งเฉพาะหัวที่ระบุ (fetch ของ Node เติม accept-language: * เอง ⇒ "ไม่มีหัว" ของ A1 ไม่จริง · bookLocaleOf("*") = en) */
const rawGet = async (path: string, h: Record<string, string>): Promise<Got> => {
  const http = await import("node:http");
  return new Promise<Got>((resolve, reject) => {
    const req = http.request(`${BASE_URL}${path}`, { method: "GET", headers: h, timeout: 90_000 }, (res) => {
      const chunks: Buffer[] = []; res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () => { const hd = new Headers(); for (const [k, v] of Object.entries(res.headers)) if (v !== undefined) hd.set(k, Array.isArray(v) ? v.join(", ") : v); resolve({ status: res.statusCode ?? 0, html: Buffer.concat(chunks).toString("utf8"), headers: hd, location: hd.get("location") }); });
    });
    req.on("error", reject); req.on("timeout", () => req.destroy(new Error("timeout"))); req.end();
  });
};
type Dom = { evaluate<R>(f: string, ...a: unknown[]): Promise<R> };
/** หน้าเบราว์เซอร์จริงสำหรับวัดผัง (ORACLE W1.5a รอบ 2 · G1 G3) — ปิด JS ของหน้า (evaluate ของ CDP ยังใช้ได้) */
type LayPage = Dom & { setJavaScriptEnabled(v: boolean): Promise<void>; setViewport(v: object): Promise<void>; setExtraHTTPHeaders(h: Record<string, string>): Promise<void>; goto(u: string, o?: object): Promise<unknown>; close(): Promise<void> };
let domPage: Dom | null = null;
let browserClose: (() => Promise<void>) | null = null;
let browserNewPage: (() => Promise<LayPage>) | null = null;
const profile = `/tmp/chr-qc-w15a-${process.pid}`;
async function dom(): Promise<Dom> {
  if (domPage) return domPage;
  const pptr = (await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string)) as { default: { launch(o: object): Promise<{ newPage(): Promise<LayPage>; close(): Promise<void> }> } };
  const b = await pptr.default.launch({ executablePath: "/usr/bin/chromium-browser", args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=${profile}`] });
  browserClose = () => b.close();
  browserNewPage = () => b.newPage();
  domPage = await b.newPage();
  return domPage;
}
/** เปิด path บนเบราว์เซอร์จริง (ปิด JS · ความกว้าง w · IP ของเครื่องทดสอบ) ⇒ คืนหน้า (ผู้เรียกปิด) */
async function layoutPage(path: string, w: number, h = 844): Promise<LayPage> {
  await dom(); const p = await browserNewPage!();
  await p.setJavaScriptEnabled(false); await p.setViewport({ width: w, height: h, deviceScaleFactor: 1 }); await p.setExtraHTTPHeaders({ "x-forwarded-for": nextIp() });
  await p.goto(`${BASE_URL}${path}`, { waitUntil: "load", timeout: 90_000 });
  return p;
}
/** แยก HTML ใน DOMParser แล้วคืนข้อเท็จจริงด้าน A2–A5 A7 A10 (ไม่รันสคริปต์ของหน้า) */
type Facts = { lang: string | null; title: string; h1: number; skips: string[]; mains: number; navNoLabel: number; imgNoAlt: number; unlabeled: string[]; dupIds: string[]; tabPos: number;
  invalidNoDesc: string[]; alertIds: string[]; getForms: { action: string; inSelect: boolean }[]; testids: string[]; calLinks: string[]; plus: { action: string; q: [string, string][] } | null;
  hold: { action: string; fields: [string, string][] } | null; checkout: { fields: [string, string][] } | null };
async function facts(html: string): Promise<Facts> {
  const p = await dom();
  return p.evaluate<Facts>(String.raw`((html) => {
    const d = new DOMParser().parseFromString(html, "text/html");
    const hs = [...d.querySelectorAll("body h1,body h2,body h3,body h4,body h5,body h6")].map((h) => Number(h.tagName[1]));
    const skips = []; for (let i = 1; i < hs.length; i++) if (hs[i] > hs[i - 1] + 1) skips.push("h" + hs[i - 1] + "→h" + hs[i]); if (hs.length && hs[0] !== 1) skips.push("แรก=h" + hs[0]);
    const ctl = [...d.querySelectorAll("input:not([type=hidden]):not([type=submit]):not([type=button]),select,textarea")];
    const named = (el) => (el.getAttribute("aria-label") || "").trim() || (el.getAttribute("aria-labelledby") || "").trim() || el.closest("label") || (el.id && d.querySelector('label[for="' + el.id + '"]'));
    const ids = [...d.querySelectorAll("[id]")].map((e) => e.id); const dup = [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))];
    const alertIds = [...d.querySelectorAll('[role="alert"][id]')].map((e) => e.id);
    const invalidNoDesc = [...d.querySelectorAll('[aria-invalid="true"]')].filter((el) => !(el.getAttribute("aria-describedby") || "").split(/\s+/).some((x) => x && alertIds.includes(x))).map((el) => el.getAttribute("name") || el.tagName);
    const sel = d.getElementById("book-select");
    const getForms = [...d.querySelectorAll("form")].filter((f) => (f.getAttribute("method") || "").toLowerCase() === "get").map((f) => ({ action: f.getAttribute("action") || "", inSelect: !!(sel && sel.contains(f)) }));
    const plusBtn = sel ? [...sel.querySelectorAll('form[method="get" i] button')].find((b) => !b.hasAttribute("disabled") && b.textContent.trim() === "+") : null;
    const fieldsOf = (f) => [...f.querySelectorAll("input,select,textarea,button[name]")].filter((e) => e.name && !(["checkbox", "radio"].includes(e.type) && !e.hasAttribute("checked")) && e.tagName !== "BUTTON").map((e) => [e.name, e.getAttribute("value") || ""]);
    const plus = plusBtn ? { action: plusBtn.form.getAttribute("action") || "", q: fieldsOf(plusBtn.form) } : null;
    const holdBtn = d.querySelector('[data-testid="book-continue"]'); const holdForm = holdBtn && (holdBtn.form || holdBtn.closest("form"));
    const coBtn = d.querySelector('[data-testid="book-booker-name"]'); const coForm = coBtn && coBtn.closest("form");
    const main = d.querySelector("main") || d.body;
    return { lang: d.documentElement.getAttribute("lang"), title: (d.querySelector("head title") || { textContent: "" }).textContent.trim(), h1: d.querySelectorAll("body h1").length, skips,
      mains: d.querySelectorAll("main").length, navNoLabel: [...d.querySelectorAll("nav")].filter((n) => !(n.getAttribute("aria-label") || n.getAttribute("aria-labelledby") || "").trim()).length,
      imgNoAlt: [...d.querySelectorAll("img")].filter((i) => !i.hasAttribute("alt")).length, unlabeled: ctl.filter((c) => !named(c)).map((c) => c.getAttribute("name") || c.tagName), dupIds: dup,
      tabPos: [...d.querySelectorAll("[tabindex]")].filter((e) => Number(e.getAttribute("tabindex")) > 0).length, invalidNoDesc, alertIds, getForms,
      testids: [...main.querySelectorAll("[data-testid]")].map((e) => e.getAttribute("data-testid")), calLinks: [...d.querySelectorAll('a[data-testid^="book-day-"][href]')].map((a) => a.getAttribute("href")),
      plus, hold: holdForm ? { action: holdForm.getAttribute("action") || "", fields: fieldsOf(holdForm) } : null, checkout: coForm ? { fields: fieldsOf(coForm) } : null };
  })(${JSON.stringify(html)})`);
}
/** ส่งฟอร์ม server action แบบปิด JS (multipart · Origin = เซิร์ฟเวอร์) */
async function postForm(path: string, fields: [string, string][], ip: string): Promise<Got> {
  const fd = new FormData(); for (const [k, v] of fields) fd.append(k, v);
  const r = await fetch(`${BASE_URL}${path}`, { method: "POST", body: fd, headers: { "x-forwarded-for": ip, origin: BASE_URL, "accept-language": "th" }, redirect: "manual", signal: AbortSignal.timeout(90_000) });
  return { status: r.status, html: await r.text(), headers: r.headers, location: r.headers.get("location") };
}

let exitCode = 1;
let V8_RECORDED = false;
try {
  try { const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id); if (stale.length) await cleanupTenants(stale); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }
  const PUBI = await tryImport("@/lib/platform/trips-public");
  const PCI = await tryImport("@/lib/platform/trips-public-core");
  const BSI = await tryImport("@/lib/platform/trips-book");
  const SETI = await tryImport("@/lib/core/settings");
  const SHELL = await tryImport("@/components/book/BookShell");
  const pfn = (m: { mod: Rec | null; err: string }, n: string): AnyFn => { const f = m.mod?.[n]; if (typeof f !== "function") throw new AssertFail(`ไม่มี ${n} (${m.err.slice(0, 100)})`); return f as AnyFn; };
  const bookClientKey = (ip: string) => pfn(PUBI, "bookClientKey")(ip) as string;

  // ── ร้านชั่วคราว: หน่วย TRIPS 1 · สินค้า V (V6 · รอบปี 2027) + H (หน้าเว็บ · รอบ วันนี้+40/+41 เวลาร้าน) · เปิดจองออนไลน์ + ช่องติดต่อ ──
  const tA = rid("t"), uA = rid("u"), owner = rid("uo"), SA = `${SLUG}${STAMP}`;
  const PRD: Record<string, { id: string; slug: string; opt: string; pt: Record<string, string> }> = {};
  const D_H1 = ymdBkk(Date.now() + 40 * DAY), D_H2 = ymdBkk(Date.now() + 41 * DAY).slice(0, 7) === D_H1.slice(0, 7) ? ymdBkk(Date.now() + 41 * DAY) : ymdBkk(Date.now() + 39 * DAY); // สองวันในเดือนเดียวกัน
  let setupErr = "";
  const mkProd = async (key: string) => {
    const id = rid(`p${key}`), opt = rid(`o${key}`), slug = `w15aqc-${key.toLowerCase()}-${STAMP}`;
    await insertRow("TripProduct", { id, tenantId: tA, unitId: uA, slug, productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: `${R.name} ${key}`, en: `Racha test ${key}` }), body: JSON.stringify({ summary: { th: `สรุป ${key}`, en: `Summary ${key}` } }), currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2026-01-01T00:00:00Z"), updatedAt: new Date() });
    await insertRow("TripOption", { id: opt, tenantId: tA, unitId: uA, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม", en: "Join-in" }), durationMin: 510, sortOrder: 1, active: true, updatedAt: new Date() });
    const pt: Record<string, string> = {};
    for (const [i, code] of ["ADULT", "CHILD", "INFANT"].entries()) pt[code] = await insertRow("TripPaxType", { id: rid(`pt${code}`), tenantId: tA, unitId: uA, productId: id, code, label: JSON.stringify({ th: code === "ADULT" ? "ผู้ใหญ่" : code === "CHILD" ? "เด็ก" : "ทารก", en: code === "ADULT" ? "Adult" : code === "CHILD" ? "Child" : "Infant" }), ageMin: code === "CHILD" ? R.childAge.min : code === "ADULT" ? 12 : null, ageMax: code === "CHILD" ? R.childAge.max : code === "INFANT" ? 3 : null, countsCapacity: code !== "INFANT", active: true, sortOrder: i, updatedAt: new Date() });
    await insertRow("TripExtra", { id: rid("xpark"), tenantId: tA, unitId: uA, productId: id, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: PA, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), paxPrices: JSON.stringify({ ADULT: PA, CHILD: PC_ }), active: true, sortOrder: 0, updatedAt: new Date() });
    for (const [code, amount] of [["ADULT", AD], ["CHILD", CH], ["INFANT", 0]] as const) await insertRow("TripPrice", { id: rid("pr"), tenantId: tA, unitId: uA, productId: id, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amount, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PRD[key] = { id, slug, opt, pt };
  };
  const mkDep = async (key: string, date: string, hm = "08:00", sold = 0) => {
    const p = PRD[key]!; const startsAt = BKK(date, hm);
    return insertRow("TripDeparture", { id: rid("d"), tenantId: tA, unitId: uA, productId: p.id, optionId: p.opt, scheduleId: null, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 8.5 * 3_600_000), status: "OPEN", capacity: 30, sold, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
  };
  /** ORACLE W1.5a รอบ 2 (H-12 · G1): รอบของ H อีกเดือน (วันนี้+75 · ต่างเดือนจาก D_H1 เสมอ) เหลือ 5 ที่ ⇒ ขอ 8 ที่ + e=SOLD_OUT = ก้อนรอบเต็ม + แผงเลือกบนหน้าเดียวกัน */
  const D_G = ymdBkk(Date.now() + 75 * DAY);
  try {
    await insertRow("Tenant", { id: tA, name: "ทดสอบ W1.5a", slug: SA, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(tA);
    await insertRow("BusinessUnit", { id: uA, tenantId: tA, type: "TRIPS", status: "ACTIVE", name: "หน่วยทดสอบ", slug: `${SLUG}u-${STAMP}`, settings: JSON.stringify({}), updatedAt: new Date() });
    await insertRow("User", { id: owner, email: `${EMAIL_PREFIX}o-${STAMP}@shark.local`, name: "ผู้ทดสอบ", updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: owner, tenantId: tA, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: "{}", acceptedAt: new Date(), updatedAt: new Date() });
    await insertRow("PaymentProfile", { id: rid("pp"), tenantId: tA, promptpayId: "0812345678", displayName: `ร้าน W15a ${STAMP}`, updatedAt: new Date() });
    await mkProd("V"); await mkDep("V", V6_DATE); await mkDep("V", V6_DATE, "13:00"); await mkDep("V", "2027-03-21");
    await mkProd("H"); await mkDep("H", D_H1); await mkDep("H", D_H2); await mkDep("H", D_G, "08:00", 25);
    const r = asRec(await pfn(SETI, "setSettings")({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: owner }, { tenantId: tA }, [
      { key: "trips.public.bookingEnabled", scope: "UNIT", scopeId: uA, value: true },
      { key: "trips.public.shopContact", scope: "UNIT", scopeId: uA, value: { phone: "076-000-515", line: "@w15aqc", address: "15 ถนนทดสอบ ภูเก็ต" } }], { ackLegalWarn: true })) ?? {};
    if (r.ok !== true) throw new Error(`setSettings: ${fmt(r)}`);
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needFx = () => ok(!setupErr && PRD.V && PRD.H, `ไม่มีร้านทดสอบ (${setupErr || "ยังไม่ตั้ง"})`);
  const openShop = (query: Rec, now?: Date) => pfn(PUBI, "openBookShop")({ shop: SA, query, acceptLanguage: "th", clientKey: bookClientKey(nextIp()) }, now ? { now } : undefined) as Promise<Rec>;
  const openProduct = (slug: string, query: Rec, now?: Date) => pfn(PUBI, "openBookProduct")({ shop: SA, productSlug: slug, query, acceptLanguage: "th", clientKey: bookClientKey(nextIp()), countView: false }, now ? { now } : undefined) as Promise<Rec>;

  // ═══════════════ PC ตัวควบคุม ═══════════════
  console.log("\n── PC: ตัวควบคุม ──");
  await st("PC-0", "[pure] ตัวช่วยของข้อสอบ: contrast ขาว/ดำ = 21 · #1d4ed8 บน #fafafa ≥ 4.5 (ค่าปริยายไม่เปลี่ยน) · ตัวจับข้อความแอปจับได้ทั้งดิบ/หนีอักขระ และไม่จับ book.json · <html lang> อ่านได้ · normV8 ตัด buildId/ชื่อไฟล์/nonce แต่จับ <script> ที่เพิ่ม", () => {
    eq(Math.round(contrast([255, 255, 255], [0, 0, 0])), 21, "contrast");
    const e = expectAccent("#1d4ed8"); eq([[...e.ink], [...e.line]], [["#1d4ed8"], ["#1d4ed8"]], "ค่าปริยาย");
    eq(appMsgIn(String.raw`self.__next_f.push([1,"{\"pos\":{\"register\":{\"a\":1}},\"trips\":{\"bk\":{}}}"])`), ["pos.register", "trips.bk"], "หนีอักขระ");
    eq(appMsgIn(`{"pos": {"register": 1}}`), ["pos.register"], "ดิบ");
    eq(appMsgIn(read("src/messages/th/book.json") + read("src/messages/en/book.json")), [], "book.json ต้องไม่ถูกจับ");
    eq(htmlLang(`<!DOCTYPE html><html lang="en" class="x">`), "en", "lang");
    const a = `<script src="/_next/static/chunks/abc123.js" nonce="r1"></script>B1`, b = `<script src="/_next/static/chunks/zz9.js" nonce="r2"></script>B2`;
    eq(normV8(a, "B1"), normV8(b, "B2"), "normV8 ตัดค่าที่เปลี่ยนต่อ build"); ok(normV8(a, "B1") !== normV8(a + `<script src="/_next/static/chunks/q.js"></script>`, "B1"), "normV8 ต้องจับ <script> ที่เพิ่ม");
    eq(KS.length, 17, "k 1.00 … 0.20");
    eq(normV8(`<p>x</p><script>self.__next_f.push([1,"a:1\\nb:2"])</script><script>self.__next_f.push([1,"\\nc:3\\n"])</script>`, null), normV8(`<p>x</p><script>self.__next_f.push([1,"c:3\\na:1\\n"])</script><script>self.__next_f.push([1,"b:2\\n"])</script>`, null), "normV8 รุ่น 2: ก้อน/ลำดับแถว RSC");
    ok(normV8(`<script>self.__next_f.push([1,"a:1\\n"])</script>`, null) !== normV8(`<script>self.__next_f.push([1,"a:2\\n"])</script>`, null), "normV8 รุ่น 2 ต้องจับเนื้อหาแถวที่ต่าง");
    eq(hdrList(["link: </_next/static/css/abc.css>; rel=preload, </_next/static/media/x-s.p.woff2>; rel=preload"]), hdrList(["link: </_next/static/css/zzz9.css>; rel=preload, </_next/static/media/y-s.p.woff2>; rel=preload"]), "normHdr ตัดชื่อไฟล์"); ok(!isDeepStrictEqual(hdrList(["link: </_next/static/css/a.css>; rel=preload"]), hdrList(["link: </_next/static/css/a.css>; rel=preload, </_next/static/css/b.css>; rel=preload"])), "normHdr ต้องจับ preload ที่เพิ่ม"); eq(hdrList(hdrList(["link: </_next/static/media/q.woff2>; rel=preload"])), hdrList(["link: </_next/static/media/q.woff2>; rel=preload"]), "normHdr ตัดซ้ำได้ผลเดิม");
  });
  await st("PC-1", "[code] ขอบเขต: BASE = merge-base(HEAD, session/trips) มีจริง · ตารางตัวช่วยเลน = SCOPE ของข้อนี้ · ตัวควบคุมของตัวช่วยเลนผ่าน · fromMainMerge ไม่รับไฟล์ของใบ", () => {
    ok(git(["merge-base", "HEAD", "session/trips"]).trim(), "ไม่มี BASE");
    eq(W15A_FILES.map(([f, d, a]) => `${f}|${d}|${a}`).sort(), SCOPE.map(([f, d, a]) => `${f}|${d}|${a}`).sort(), "ตารางตัวช่วยเลน W1.5");
    ok(w15ControlOk(ROOT), "ตัวควบคุมของตัวช่วยเลน W1.5 ไม่ผ่าน");
    eq([fromMainMerge(ROOT, BK + "BookSelect.tsx"), fromMainMerge(ROOT, BK + "BookShell.tsx")], [false, false], "fromMainMerge"); // proxy.ts ตรงกับ main ตอนนี้ (true) — แก้ฝั่ง TRIPS แล้วต่างจาก main ⇒ นับ (trips-main-merge)
  });
  await st("PC-2", "[db] ร้านชั่วคราวเปิดได้: openBookShop ok (2 สินค้า) · openBookProduct V (นาฬิกาตรึง · d=2027-03-20) ok มีวันที่เลือก + ปุ่มจองเปิด · H (นาฬิกาจริง) ok — ตัวควบคุมของ V6/H", async () => {
    needFx();
    const s = await openShop({}, NOW_V6); ok(s.ok === true, `openBookShop: ${fmt(s)}`); eq((asRec(s.vm)?.products as unknown[] | undefined)?.length, 2, "จำนวนสินค้า");
    const v = await openProduct(PRD.V!.slug, { m: "2027-03", d: V6_DATE }, NOW_V6); ok(v.ok === true, `openBookProduct V: ${fmt(v)}`);
    const vm = asRec(v.vm); ok(asRec(vm?.selected)?.date === V6_DATE, `selected: ${fmt(vm?.selected)}`); ok(asRec(vm?.cta)?.enabled === true, `cta: ${fmt(vm?.cta)}`);
    const h = await openProduct(PRD.H!.slug, { m: D_H1.slice(0, 7), d: D_H1 }); ok(h.ok === true, `openBookProduct H: ${fmt(h)}`);
  });
  await st("PC-3", "[proxy] เรียก proxy() ของ src/proxy.ts ได้: /app/x ⇒ X-Frame-Options DENY · /f/x ⇒ ไม่มี X-Frame-Options · หัว x-shark-surface = app (ตัวควบคุมของ PX)", async () => {
    const px = await proxyOf("src/proxy.ts");
    const a = await px("/app/x"), f = await px("/f/x");
    eq([a.get("x-frame-options"), f.get("x-frame-options"), a.get("x-shark-surface")], ["DENY", null, "app"], "หัว");
  });
  await st("PC-4", "[http] เซิร์ฟเวอร์ตอบ · หน้า / (นอก /book) มีข้อความแอป pos/trips (ตัวควบคุมบวกของ V4) · <html lang> ไม่มีคุกกี้ = th · คุกกี้ LOCALE=en ⇒ en (หน้านอก /book ตามคุกกี้ · A1) · หน้าร้านชั่วคราว 200", async () => {
    needBase(); needFx();
    const h = await get("/"), he = await get("/", { cookie: "LOCALE=en" });
    eq([h.status, appMsgIn(h.html), htmlLang(h.html), htmlLang(he.html)], [200, ["pos.register", "trips.bk"], "th", "en"], "หน้า /");
    eq((await get(`/book/${SA}`)).status, 200, "หน้าร้านชั่วคราว");
  });
  // ORACLE W1.5a รอบ 2 · มติรอบ 3 G4 (ผู้ตรวจ minor 3): ตัวควบคุมของตัวตัด V8 รุ่น 2 บน HTML ดิบรอบ 0 จริง (ไม่ต้องมีเซิร์ฟเวอร์)
  await st("PC-5", "[code] ตัวควบคุม V8 ตัวตัดรุ่น 2 (HTML ดิบรอบ 0 ของหน้านอก /book ที่มีแถว provider ข้อความแอป ≥ 3 หน้า): ดิบเดิม ⇒ sha เท่าค่าตั้งต้น · ตัดก้อน RSC ใหม่กลางแถว + สลับลำดับแถว ⇒ sha เท่าเดิม (ต้องไม่แดงเพราะจังหวะสตรีม) · ลบแถว provider ⇒ ต่าง · แก้ค่าในแถว provider (locale th→en) ⇒ ต่าง · ลบตัวอักษรแรกของแถว provider ⇒ ต่าง", () => {
    const base = asRec(JSON.parse(read(V8_FILE) || "null")); ok(base && Array.isArray(base.pages) && base.norm === V8_NORM, `ค่าตั้งต้น ${V8_FILE} ไม่ใช่รุ่น ${V8_NORM}`);
    const RSC = /<script[^>]*>self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)<\/script>/g;
    const payloadOf = (html: string) => [...html.matchAll(RSC)].map((m) => m[1]!).join("");
    /** ใส่ payload กลับเป็น n ก้อน ณ ตำแหน่งก้อนแรก (ตัดเฉพาะจุดที่ไม่ผ่ากลาง escape) */
    const rebuild = (html: string, payload: string, n: number) => {
      const cuts: number[] = []; for (let k = 1; k < n; k++) { let i = Math.floor((payload.length * k) / n); for (;;) { let b = 0; while (i - 1 - b >= 0 && payload[i - 1 - b] === "\\") b++; if (b % 2 === 0) break; i++; } cuts.push(i); }
      const pieces = [0, ...cuts, payload.length].slice(1).map((e, j, a) => payload.slice(j === 0 ? 0 : a[j - 1], e));
      let first = true; return html.replace(RSC, () => { if (!first) return ""; first = false; return pieces.map((x) => `<script>self.__next_f.push([1,"${x}"])</script>`).join(""); });
    };
    const PROV = '\\"messages\\":{';
    const bad: string[] = []; let tested = 0;
    for (const p of base!.pages as Rec[]) {
      const raw = read(join(V8_RAW_DIR, `${String(p.name)}.html`)); if (!raw) { bad.push(`${String(p.name)} ไม่มี HTML ดิบ ${V8_RAW_DIR}`); continue; }
      const bid = (p.buildId as string | null) ?? null; const td = v8TodayOf(p); const n0 = sha(normV8(raw, bid, td)); // รุ่น 3: วันนี้ของหน้า /app
      if (n0 !== p.sha256) { bad.push(`${String(p.name)} ดิบเดิม sha ≠ ค่าตั้งต้น`); continue; }
      const rows = payloadOf(raw).split("\\n"); const pi = rows.findIndex((r) => r.includes(PROV)); if (pi < 0 || pi === rows.length - 1) continue; tested++;
      const shuffled = [...rows.slice(0, -1).reverse(), rows[rows.length - 1]!].join("\\n"); // แถวสุดท้ายคงท้าย (ทุกแถวอื่นมี \\n ตามหลัง ⇒ escape ไม่ขาด)
      if (sha(normV8(rebuild(raw, shuffled, 7), bid, td)) !== n0) bad.push(`${String(p.name)} ตัดก้อนใหม่/สลับแถว ⇒ sha เปลี่ยน (ตัวตัดหลวมไม่พอ)`);
      const without = rows.filter((_, i) => i !== pi).join("\\n");
      const changed = rows.map((r, i) => (i === pi ? (r.includes('\\"locale\\":\\"th\\"') ? r.replace('\\"locale\\":\\"th\\"', '\\"locale\\":\\"en\\"') : r.replace('\\"locale\\":\\"en\\"', '\\"locale\\":\\"th\\"')) : r)).join("\\n");
      const shaved = rows.map((r, i) => (i === pi ? r.slice(1) : r)).join("\\n");
      if (changed === rows.join("\\n")) bad.push(`${String(p.name)} แถว provider ไม่มี locale (ตัวควบคุมสร้างไม่ได้)`);
      for (const [what, pl] of [["ลบแถว provider", without], ["แก้ locale ในแถว provider", changed], ["ลบ 1 ตัวอักษรแรกของแถว provider", shaved]] as const) if (sha(normV8(rebuild(raw, pl, 3), bid, td)) === n0) bad.push(`${String(p.name)} ${what} ⇒ sha เท่าเดิม (ตัวตัดจับไม่ได้)`);
    }
    ok(tested >= 3, `หน้าที่มีแถว provider ใน HTML ดิบ ${tested} (ต้อง ≥ 3)`);
    ok(bad.length === 0, bad.slice(0, 4).join(" · "));
  });
  // ORACLE W1.5a รอบ 3 · มติผู้คุมรอบ 5 (H-9 ผูกวันที่): ตัวควบคุมของตัวตัด V8 รุ่น 3 บน HTML ดิบรอบ 0 ของหน้า /app (ไม่ต้องมีเซิร์ฟเวอร์)
  await st("PC-6", "[code] ตัวควบคุม V8 ตัวตัดรุ่น 3 (ตัด \"วันนี้\" ของ /app): ดิบรอบ 0 มีป้ายวัน 1 + todayStr 1 ของวันบันทึก ⇒ sha เท่าค่าตั้งต้น · ย้ายวันนี้ไป +1/+30 วัน (ทั้งป้ายและ todayStr) ⇒ sha เท่าเดิม · วันที่ที่ไม่ใช่วันนี้ไม่ถูกตัด (ตัดด้วยวันอื่น ⇒ ต่าง · ป้าย/คีย์อื่น/ค่า date อื่นคงอยู่) · แก้ตัวอักษรอื่น 1 ตัว (ตัวอย่าง ≥ 150 ตำแหน่ง + ขอบป้าย/คีย์/ในป้าย/ในค่า todayStr) ⇒ ต่างทุกตำแหน่ง", () => {
    const base = asRec(JSON.parse(read(V8_FILE) || "null")); ok(base && Array.isArray(base.pages) && base.norm === V8_NORM, `ค่าตั้งต้น ${V8_FILE} ไม่ใช่รุ่น ${V8_NORM}`);
    const p = (base!.pages as Rec[]).find((x) => x.name === "app"); ok(p, "ค่าตั้งต้นไม่มีหน้า app");
    const t0 = v8TodayOf(p!); ok(typeof t0 === "string" && /^\d{4}-\d{2}-\d{2}$/.test(t0), `ค่าตั้งต้นหน้า app ไม่มี today (${String(t0)})`);
    eq(t0, bkkYmd(Date.parse(String(base!.at))), "today ของค่าตั้งต้น = วันที่ไทยของเวลาบันทึก");
    const raw = read(join(V8_RAW_DIR, "app.html")); ok(raw, `ไม่มี HTML ดิบ ${V8_RAW_DIR}/app.html`);
    const bid = (p!.buildId as string | null) ?? null; const n0 = sha(normV8(raw, bid, t0!));
    eq(todayHits(raw, t0!), { label: 1, key: 1 }, "ดิบรอบ 0: ป้ายวัน/todayStr ของวันบันทึก");
    eq(n0, p!.sha256, "ดิบรอบ 0 ⇒ sha เท่าค่าตั้งต้น");
    eq(thDayLabel("2026-12-02"), "วันพุธที่ 2 ธ.ค. 2569", "ป้ายวันแบบ CalendarDayNav (ตัวควบคุมรูปแบบ)");
    const moveTo = (html: string, from: string, to: string) => html.split(`>${thDayLabel(from)}<`).join(`>${thDayLabel(to)}<`).replace(todayKeyRe(from), `$1${to}$2`);
    const bad: string[] = [];
    // (1) วันนี้เลื่อน ⇒ เท่าเดิม
    for (const n of [1, 30]) { const t = addYmd(t0!, n); const m = moveTo(raw, t0!, t); if (m === raw) bad.push(`+${n}: สร้างหน้าวันอื่นไม่ได้`); if (sha(normV8(m, bid, t)) !== n0) bad.push(`วันนี้ +${n} (${t}) ⇒ sha ต่าง (ตัวตัดไม่พอ)`); }
    // (2) วันที่ที่ไม่ใช่วันนี้ห้ามถูกตัด
    const t1 = addYmd(t0!, 1);
    if (sha(normV8(raw, bid, t1)) === n0) bad.push(`ตัดด้วยวันอื่น (${t1}) ⇒ sha เท่า (ตัดวันที่ที่ไม่ใช่วันนี้)`);
    { const o = normV8(raw, bid, t1); if (!o.includes(`>${thDayLabel(t0!)}<`) || todayHits(o, t0!).key !== 1) bad.push("ตัดด้วยวันอื่น ⇒ ป้าย/todayStr ของวันบันทึกหายไป"); }
    { const s = `<b>${thDayLabel(t1)}</b><i>x ${thDayLabel(t0!)}</i><script>self.__next_f.push([1,"{\\"todayStr\\":\\"${t1}\\",\\"date\\":\\"${t0}\\",\\"d\\":\\"${t0}\\"}\\n"])</script>`;
      const o = normV8(s, null, t0!);
      if (!o.includes(`>${thDayLabel(t1)}<`) || !o.includes(`\\"todayStr\\":\\"${t1}\\"`) || !o.includes(`\\"date\\":\\"${t0}\\"`) || !o.includes(`x ${thDayLabel(t0!)}`) || o.includes("[TODAY")) bad.push(`สังเคราะห์: ตัดของที่ไม่ใช่วันนี้/ไม่ใช่ทั้งก้อน (${o.slice(0, 160)})`); }
    // (3) แก้ตัวอักษรอื่น 1 ตัว ⇒ ต่าง (เว้นช่วงที่ตัวตัดรุ่น 1–2 ตัดอยู่แล้ว ±2: buildId · ชื่อไฟล์ static · nonce)
    const mask = new Uint8Array(raw.length); const cover = (a: number, b: number) => { for (let i = Math.max(0, a - 2); i < Math.min(raw.length, b + 2); i++) mask[i] = 1; };
    if (bid) for (let i = raw.indexOf(bid); i >= 0; i = raw.indexOf(bid, i + 1)) cover(i, i + bid.length);
    for (const m of raw.matchAll(/static\/(?:chunks|css|media)\/[^"'\s\\)?]+/g)) cover(m.index!, m.index! + m[0].length);
    for (const m of raw.matchAll(/\snonce="[^"]*"/g)) cover(m.index!, m.index! + m[0].length);
    const li = raw.indexOf(`>${thDayLabel(t0!)}<`), lab = thDayLabel(t0!), ki = raw.search(todayKeyRe(t0!)); ok(li >= 0 && ki >= 0, "หาตำแหน่งป้าย/คีย์ไม่พบ");
    const kv = raw.indexOf(t0!, ki);
    const pos = new Set<number>([li, li + 1, li + lab.length, li + lab.length + 1, li + 1 + lab.length + 1, li - 1, li + 3, li + lab.length - 1, ki, ki + 3, kv - 1, kv, kv + 9, kv + 10, kv + 11]);
    const step = Math.floor(raw.length / 160); for (let i = 7; i < raw.length; i += step) pos.add(i);
    let tried = 0;
    for (const i of pos) {
      if (i < 0 || i >= raw.length || mask[i]) continue; const c = raw.charCodeAt(i); if (c >= 0xd800 && c <= 0xdfff) continue;
      const ch = raw[i]!; const m = raw.slice(0, i) + (ch === "x" ? "y" : "x") + raw.slice(i + 1); tried++;
      if (sha(normV8(m, bid, t0!)) === n0) bad.push(`แก้ตำแหน่ง ${i} (${JSON.stringify(raw.slice(Math.max(0, i - 12), i + 12))}) ⇒ sha เท่าเดิม`);
    }
    ok(tried >= 150, `ตำแหน่งที่ลอง ${tried} (ต้อง ≥ 150)`);
    ok(bad.length === 0, bad.slice(0, 4).join(" · "));
  });
  groupLine("PC");

  // ═══════════════ S ขอบเขต · ซอร์ส ═══════════════
  console.log("\n── S: ขอบเขต · ซอร์ส ──");
  const BASE = git(["merge-base", "HEAD", "session/trips"]).trim();
  const lit = (p: string) => `:(literal)${p}`;
  const sameAsSession = (f: string) => git(["diff", "--name-only", "session/trips", "--", lit(f)]).trim() === "" && git(["ls-files", "--others", "--exclude-standard", "--", lit(f)]).trim() === "";
  const changedVsBase = (): string[] => [...new Set([...git(["diff", "--name-only", BASE]).split("\n"), ...git(["ls-files", "--others", "--exclude-standard"]).split("\n")].filter(Boolean))]
    .filter((f) => !f.startsWith("scratchpad/") && !f.startsWith("ledger/") && !ORACLE_FILES.includes(f) && !sameAsSession(f) && !fromMainMerge(ROOT, f));
  const numstat = (f: string) => { const l = git(["diff", "--numstat", BASE, "--", lit(f)]).trim(); const [a, d] = l ? l.split("\t").map(Number) : [0, 0]; return { a: a ?? 0, d: d ?? 0 }; };
  const atBase = (f: string) => git(["show", `${BASE}:${f}`]);
  const src = (f: string) => stripComments(read(f));
  const bookFiles = () => [...walk("src/components/book"), ...walk("src/app/book")];
  await st("S-1", "[code] ขอบเขต §2.1 เทียบ BASE (ไม่นับ scratchpad/ ledger/ ไฟล์ผู้เขียนข้อสอบ · ไฟล์ที่ตรง session/trips · ที่มาจาก main): แตะเฉพาะ 10 ไฟล์ของตาราง (proxy.ts layout.tsx Book*.tsx) ตามงบ −/+ · ไม่มีไฟล์ใหม่ใน src/", () => {
    ok(BASE, "ไม่มี BASE"); const allowed = new Set(SCOPE.map(([f]) => f));
    const verdict = (ch: string[], ns: (f: string) => { a: number; d: number }) => ({ out: ch.filter((f) => !allowed.has(f)),
      over: SCOPE.filter(([f]) => ch.includes(f)).map(([f, md, ma]) => ({ f, ...ns(f), md, ma })).filter((x) => x.d > x.md || x.a > x.ma).map((x) => `${x.f} +${x.a}/−${x.d} (ได้ +${x.ma}/−${x.md})`) });
    // ORACLE W1.5a รอบ 2 — ตัวควบคุม: ไฟล์นอกตาราง (บริการหน้าจอง · ไฟล์ของ b) ⇒ นอกขอบเขต · BookSelect +10/−3 (เกินงบใหม่ +9/−3 ของมติรอบ 4 หนึ่งบรรทัด) ⇒ เกินงบ · ในงบ ⇒ ไม่ติด
    const c = verdict(["src/lib/platform/trips-public.ts", BK + "BookLive.tsx", BK + "BookSelect.tsx", BK + "BookIndex.tsx"], (f) => (f.endsWith("BookSelect.tsx") ? { a: 10, d: 3 } : { a: 1, d: 1 }));
    eq([c.out, c.over.length, c.over[0]?.startsWith(BK + "BookSelect.tsx")], [["src/lib/platform/trips-public.ts", BK + "BookLive.tsx"], 1, true], "ตัวควบคุมของตัวตัดสินขอบเขต");
    const v = verdict(changedVsBase(), numstat);
    ok(v.out.length === 0, `แตะนอกขอบเขต: ${v.out.slice(0, 8).join(", ")}`);
    ok(v.over.length === 0, `เกินงบ: ${v.over.join(" · ")}`);
  });
  await st("S-2", "[code] §2.5 ห้ามแตะ: prisma core branding modules/trips trips-book*/self* actions.ts next.config globals.css i18n package/lockfile messages BookReservation/Self/Prices ข้อสอบ/seed/fixture เดิม · layout.tsx: ฟอนต์/metadata/viewport (บรรทัด 1–30) เท่า BASE ทุกตัวอักษร · ตัวควบคุม: ตัวจับรู้จักไฟล์ต้องห้าม", () => {
    const hit = (f: string) => FORBIDDEN.some((r) => r.test(f));
    eq([hit("src/lib/platform/trips-book-core.ts"), hit("src/i18n/request.ts"), hit("scripts/qc-trips-w1.4.mts"), hit("src/proxy.ts"), hit(BK + "BookShell.tsx")], [true, true, true, false, false], "ตัวควบคุมตัวจับ");
    const bad = changedVsBase().filter(hit); ok(bad.length === 0, `แตะไฟล์ต้องห้าม: ${bad.slice(0, 6).join(", ")}`);
    const head = (s: string) => { const i = s.indexOf("export default"); return i < 0 ? s : s.slice(0, i).replace(/^import [^\n]*\n/gm, ""); };
    const now = read("src/app/layout.tsx"), was = atBase("src/app/layout.tsx"); ok(was, "อ่าน layout ที่ BASE ไม่ได้");
    const pick = (s: string) => [/const appSans[\s\S]*?\}\);/, /export const metadata[\s\S]*?\n\};/, /export const viewport[\s\S]*?\n\};/].map((r) => r.exec(head(s))?.[0] ?? "");
    eq(pick(now), pick(was), "ฟอนต์/metadata/viewport ของ root layout");
  });
  const NAV_RE = [/from\s+["']next\/link["']/, /\brouter\.push\(/, /\brouter\.replace\(/];
  await st("S-3", "[code] A9: src/components/book/** + src/app/book/** ไม่มี next/link · router.push( · router.replace( (ตัวควบคุม: ตัวจับจับตัวอย่างได้)", () => {
    eq(NAV_RE.map((r) => r.test(`import Link from "next/link"; router.push("/x"); router.replace("/y")`)), [true, true, true], "ตัวควบคุม");
    const hit = bookFiles().filter((f) => NAV_RE.some((r) => r.test(src(f)))); ok(hit.length === 0, `พบใน: ${hit.join(", ")}`);
  });
  const A6_RE = [/(?<![\w:-])(?:[\w-]+(?:\[[^\]]*\])?:)*text-xs\b/g, /(?<![\w:-])(?:[\w-]+(?:\[[^\]]*\])?:)*text-\[1[0-3](?:\.\d+)?px\]/g, /(?<![\w-])((?:[\w-]+(?:\[[^\]]*\])?:)*)(text|border)-\[color:var\(--color-accent\)\]/g];
  const a6Hits = (s: string): string[] => { const out: string[] = []; for (const re of A6_RE) for (const m of s.matchAll(re)) { if (/(^|:)hover:/.test(m[0]) || /^hover:/.test(m[0])) continue; out.push(m[0]); } return out; };
  await st("S-4", "[code] A6: src/components/book/** ไม่มี text-xs / text-[10–13px] · ไม่มี text-/border-[color:var(--color-accent)] ตรง (ยกเว้น hover:) — ต้องผ่าน --book-accent-ink / --book-accent-line (ตัวควบคุม: จับ data-[selected=true]:border-… และไม่จับ hover:/bg-/accent-fg)", () => {
    eq(a6Hits(`a text-xs b md:text-xs text-[12px] text-[color:var(--color-accent)] hover:border-[color:var(--color-accent)] data-[selected=true]:border-[color:var(--color-accent)] bg-[color:var(--color-accent)] text-[color:var(--color-accent-fg)] text-sm text-[14px]`),
      ["text-xs", "md:text-xs", "text-[12px]", "text-[color:var(--color-accent)]", "data-[selected=true]:border-[color:var(--color-accent)]"], "ตัวควบคุม");
    const hit = walk("src/components/book").flatMap((f) => a6Hits(src(f)).map((x) => `${f.replace(BK, "")}:${x}`));
    built(hit.length === 0, `ยังพบ ${hit.length} จุด: ${hit.slice(0, 6).join(" · ")}`);
    const ink = walk("src/components/book").filter((f) => /--book-accent-ink/.test(read(f))), line = walk("src/components/book").filter((f) => /--book-accent-line/.test(read(f)));
    ok(ink.length >= 2 && line.length >= 2, `ต้องใช้ตัวแปรใหม่ (ink ${ink.length} ไฟล์ · line ${line.length} ไฟล์)`);
  });
  await st("S-5", "[code] A7: แผงเลือก (BookSelect.tsx) ฟอร์ม GET ไปที่ path ที่ลงท้าย #book-select · ฟอร์มถือที่ (action={data.holdAction}) ไม่แตะ · id=\"book-select\" เดิม", () => {
    const s = src(BK + "BookSelect.tsx"); ok(/id="book-select"/.test(s) && /action=\{data\.holdAction\}/.test(s), "id/ฟอร์มถือที่เดิมหาย");
    const m = /const path = ([^\n;]+)/.exec(s); ok(m, "หา const path ไม่เจอ");
    built(/#book-select/.test(m![1]!), `path = ${m![1]!.slice(0, 80)} (ยังไม่มี #book-select)`);
    // ORACLE-EDIT W1.5a รอบ 2 · มติรอบ 4 งบ G1: ยอมบรรทัดที่ลบ/แก้ได้ 3 แบบ (const path · ลายเซ็น BookSelectPanel · <section data-testid="book-select" id=…>) — บรรทัดอื่นยังแดง (ตัวควบคุม)
    const S5_OK = [/^-\s*const path =/, /^-\s*export function BookSelectPanel\(/, /^-\s*<section data-testid="book-select" id=/];
    const s5Bad = (ls: string[]) => ls.filter((l) => !S5_OK.some((r) => r.test(l)));
    eq(s5Bad([`-  const path = bookHref(x);`, `-export function BookSelectPanel({ data }) {`, `-    <section data-testid="book-select" id="book-select" className="x">`, `-    <form action={data.holdAction}>`, `-  const t = bookT(locale);`]).length, 2, "ตัวควบคุม S-5 (บรรทัดฟอร์มถือที่/บรรทัดอื่นที่ถูกลบต้องติด)");
    const removed = git(["diff", "-U0", BASE, "--", lit(BK + "BookSelect.tsx")]).split("\n").filter((l) => /^-[^-]/.test(l)); ok(s5Bad(removed).length === 0, `ลบบรรทัดอื่น: ${s5Bad(removed).slice(0, 2).join(" | ")}`);
  });
  await st("S-6", "[code] A8: ไม่มีหน้าใต้ src/app/book ตั้ง referrer no-referrer (ตัวควบคุม: ตัวจับจับตัวอย่าง)", () => {
    const re = /referrer\s*:\s*["'`]no-referrer["'`]/; ok(re.test(`export const metadata = { referrer: "no-referrer" }`), "ตัวควบคุม");
    const hit = walk("src/app/book").filter((f) => re.test(src(f))); ok(hit.length === 0, `พบ: ${hit.join(", ")}`);
  });
  await st("S-7", "[code] สัญญา §2.1/§3.4 ของคอมโพเนนต์: BookShell มี data-book-shell + <style> scroll-padding ตรงตัว (ข้อความลูก ไม่ใช่ dangerouslySetInnerHTML) + โลโก้ width/height 40 decoding async · BookProduct มี data-book-bottombar · BookError รับ id · BookCheckout ใช้ BOOK_CHECKOUT_ERR_ID กับกล่องผิดพลาดและ aria-describedby", () => {
    const shell = read(BK + "BookShell.tsx"), prod = read(BK + "BookProduct.tsx"), parts = read(BK + "BookFlowParts.tsx"), co = read(BK + "BookCheckout.tsx");
    const STYLE = `html:has([data-book-bottombar]){scroll-padding-bottom:7rem}@media(min-width:1280px){html:has([data-book-bottombar]){scroll-padding-bottom:0}}`;
    const miss = [!/data-book-shell/.test(shell) && "data-book-shell", !shell.includes(STYLE) && "<style> scroll-padding", !/width=\{40\}/.test(shell) && "โลโก้ width", !/height=\{40\}/.test(shell) && "โลโก้ height", !/decoding="async"/.test(shell) && "decoding",
      !/data-book-bottombar/.test(prod) && "data-book-bottombar", !/BOOK_CHECKOUT_ERR_ID/.test(co) && "BOOK_CHECKOUT_ERR_ID", !/aria-describedby/.test(co) && "aria-describedby"].filter(Boolean);
    built(miss.length === 0, `ยังไม่มี: ${miss.join(" · ")}`);
    ok(!bookFiles().some((f) => /dangerouslySetInnerHTML/.test(src(f))), "มี dangerouslySetInnerHTML ใต้ book");
    // ORACLE-EDIT W1.5a รอบ 1: ข้อความลูกเป็นสตริงตรงตัว หรือชื่อค่าคงที่ที่ประกาศในไฟล์เป็นสตริงเท่ากับ STYLE ทุกตัวอักษร (เดิม [^}]+ จับรูปสตริงตรงตัวที่มี } ไม่ได้)
    const styleOf = (text: string): string | undefined => { const sm = /<style[^>]*>\s*\{\s*(?:"([^"]*)"|'([^']*)'|`([^`$]*)`|([A-Za-z_$][\w$]*))\s*\}\s*<\/style>/.exec(text); if (!sm) return undefined;
      return sm[1] ?? sm[2] ?? sm[3] ?? (sm[4] ? new RegExp(`const\\s+${sm[4]}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|\`([^\`$]*)\`)\\s*;`).exec(text)?.slice(1).find((x) => x !== undefined) : undefined); };
    eq([styleOf(`<style>{"a{b}"}</style>`), styleOf(`const S = "a{b}";\n<style>{S}</style>`), styleOf(`<style dangerouslySetInnerHTML={{ __html: "a{b}" }} />`), styleOf(`const S = x + "y";\n<style>{S}</style>`)], ["a{b}", "a{b}", undefined, undefined], "ตัวควบคุมตัวอ่าน <style>");
    eq(styleOf(stripComments(shell)), STYLE, "<style> ต้องเป็นข้อความลูก (สตริงหรือค่าคงที่สตริง) เท่ากับสัญญา");
    ok(/function BookError\([^)]*\bid\b/.test(parts.replace(/\s+/g, " ")), "BookError ไม่รับ id");
  });
  await st("S-8", "[code] §3.3 ซอร์ส: proxy อ่าน searchParams.getAll(\"lang\") + bookLocaleOf จาก trips-public-core + ลบ/ตั้งหัว x-shark-book-locale · layout อ่านหัวด้วย headers() · ไม่มี import ที่หนัก (prisma/@/lib/core/db) ใน proxy", () => {
    const px = src("src/proxy.ts"), lay = src("src/app/layout.tsx");
    built(px.includes(HDR) && lay.includes(HDR), `ยังไม่มีหัว ${HDR} (proxy ${px.includes(HDR)} · layout ${lay.includes(HDR)})`);
    ok(/getAll\(\s*["']lang["']\s*\)/.test(px), "proxy ไม่ใช้ getAll(\"lang\")");
    ok(/import\s*\{[^}]*\bbookLocaleOf\b[^}]*\}\s*from\s*["']@\/lib\/platform\/trips-public-core["']/.test(px), "proxy ไม่ import bookLocaleOf จาก trips-public-core");
    ok(/\.delete\(\s*["']x-shark-book-locale["']\s*\)/.test(px), "proxy ไม่ลบหัวขาเข้า");
    ok(!/@\/lib\/core\/db|@prisma|trips-public["']/.test(px), "proxy import ของหนัก");
    ok(/from\s+["']next\/headers["']/.test(lay) && /\bheaders\(\)/.test(lay), "layout ไม่อ่าน headers()");
  });
  groupLine("S");

  // ═══════════════ P bookAccentOf (§2.2) ═══════════════
  console.log("\n── P: bookAccentOf ──");
  const accentFn = () => { const f = SHELL.mod?.bookAccentOf; built(typeof f === "function", `ยังไม่ส่งออก bookAccentOf จาก BookShell (${SHELL.err.slice(0, 80) || "ไม่มีชื่อนี้"})`); return f as (h: string | null) => { ink: string | null; line: string | null }; };
  const seedBrand = (await q<{ c: string | null }>(`SELECT "brandColor" AS c FROM "TenantBranding" WHERE "tenantId" = $1`, [FX.SHOP_DIVE.tenant.id]).catch(() => []))[0]?.c ?? null;
  const checkAccent = (f: (h: string | null) => { ink: string | null; line: string | null }, hex: string | null) => {
    const r = f(hex); const e = expectAccent(hex);
    ok(e.ink.has(r?.ink ?? null) && e.line.has(r?.line ?? null), `bookAccentOf(${hex}) = ${fmt(r)} ต้องเป็น ink ∈ ${fmt([...e.ink])} · line ∈ ${fmt([...e.line])}`);
    return r;
  };
  await st("P-1", `[pure] ไม่มีสี ⇒ { ink: null, line: null } · ค่าปริยาย #1d4ed8 และสีร้าน seed (${seedBrand ?? "ไม่มี"}) ไม่เปลี่ยน`, () => {
    const f = accentFn(); eq(f(null), { ink: null, line: null }, "null");
    eq(checkAccent(f, "#1d4ed8"), { ink: "#1d4ed8", line: "#1d4ed8" }, "ค่าปริยาย");
    if (seedBrand) { const r = checkAccent(f, seedBrand); eq(r, { ink: seedBrand.toLowerCase(), line: seedBrand.toLowerCase() }, "สีร้าน seed ต้องไม่เปลี่ยน"); }
  });
  await st("P-2", "[pure] #facc15 (เหลือง) ⇒ เฉดเดิมที่เข้มขึ้น: ink ≥ 4.5 กับ #fafafa และพื้นทินท์ 8% · line ≥ 3 กับ #ffffff และ #fafafa · เป็น k แรกที่ผ่าน · ตัวเล็ก #rrggbb · ตัวใหญ่ให้ผลเดียวกัน", () => {
    const f = accentFn(); const r = checkAccent(f, "#facc15");
    for (const v of [r.ink, r.line]) ok(typeof v === "string" && /^#[0-9a-f]{6}$/.test(v), `รูป ${v}`);
    ok(r.ink !== "#facc15" && r.line !== "#facc15", "เหลืองต้องถูกทำให้เข้มขึ้น");
    eq(f("#FACC15"), r, "ตัวใหญ่");
  });
  await st("P-3", "[pure] สี 16 ตัวอย่าง (สว่าง/กลาง/เข้ม · ขาว/ดำ/เทา) ⇒ ตามสูตร §2.2 ทุกตัว · ผลเป็น #rrggbb หรือ var(--color-ink)", () => {
    const f = accentFn();
    for (const h of ["#ffffff", "#000000", "#777777", "#ff0000", "#00ff00", "#0000ff", "#ffff00", "#00ffff", "#ff00ff", "#f97316", "#22c55e", "#0ea5e9", "#a855f7", "#e11d48", "#14b8a6", "#d4d4d4"]) {
      const r = checkAccent(f, h); for (const v of [r.ink, r.line]) ok(v === "var(--color-ink)" || /^#[0-9a-f]{6}$/.test(String(v)), `${h} ⇒ ${v}`);
    }
  });
  groupLine("P");

  // ═══════════════ PX proxy (§3.3) ═══════════════
  console.log("\n── PX: proxy ──");
  // proxy ของ BASE (สำเนาชั่วคราวใน scratchpad · import ได้เพราะ node_modules ของทรี) — ใช้เทียบหัวเดิม "ทุกทางออก"
  const baseProxyPath = join("scratchpad", "w1.5", `proxy-base-${STAMP}.ts`);
  mkdirSync(join(ROOT, "scratchpad", "w1.5"), { recursive: true }); writeFileSync(join(ROOT, baseProxyPath), atBase("src/proxy.ts"));
  type PxOpt = { lang?: string[]; al?: string; forged?: string; host?: string; prod?: boolean };
  async function proxyOf(rel: string) {
    const m = (await import(join(ROOT, rel))) as { proxy: (r: unknown) => Response | Promise<Response> };
    const { NextRequest } = (await import("next/server")) as { NextRequest: new (u: string, i?: object) => unknown };
    return async (path: string, o: PxOpt = {}) => {
      const u = new URL(`http://${o.host ?? "localhost"}:3242${path}`); for (const l of o.lang ?? []) u.searchParams.append("lang", l);
      const h: Record<string, string> = { host: `${o.host ?? "localhost"}:3242` }; if (o.al) h["accept-language"] = o.al; if (o.forged) h[HDR] = o.forged; if (o.prod) h["user-agent"] = "Mozilla/5.0";
      const prev = process.env.VERCEL_ENV; if (o.prod) process.env.VERCEL_ENV = "production";
      try { return (await m.proxy(new NextRequest(u.toString(), { headers: h }))).headers; } finally { if (o.prod) { if (prev === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = prev; } }
    };
  }
  const reqHdr = (h: Headers) => ({ override: (h.get("x-middleware-override-headers") ?? "").split(",").filter(Boolean), value: h.get(`x-middleware-request-${HDR}`) });
  const builtPx = () => built(read("src/proxy.ts").includes(HDR), `src/proxy.ts ยังไม่มี ${HDR}`);
  await st("PX-1", "[proxy] /book ⇒ ตั้งหัวคำขอ x-shark-book-locale ตาม bookLocaleOf: ?lang=en ⇒ en · ไม่มี lang + Accept-Language en-US ⇒ en · ไม่มีหัว ⇒ th · lang=en&lang=th ⇒ ตาม Accept-Language · lang=EN / xx ⇒ ตาม Accept-Language · ทั้ง /book /book/s /book/s/t/x /book/s/c/x /book/s/my/x", async () => {
    builtPx(); const px = await proxyOf("src/proxy.ts");
    const cases: [string, PxOpt, string][] = [["/book/s", { lang: ["en"] }, "en"], ["/book/s/t/x", { al: "en-US,en;q=0.9" }, "en"], ["/book/s/t/x", {}, "th"], ["/book/s", { lang: ["en", "th"], al: "en-US" }, "en"], ["/book/s", { lang: ["en", "th"], al: "th" }, "th"],
      ["/book/s", { lang: ["EN"], al: "th-TH" }, "th"], ["/book/s", { lang: ["xx"], al: "en" }, "en"], ["/book", { lang: ["en"] }, "en"], ["/book/s/c/x", { lang: ["en"] }, "en"], ["/book/s/my/x", { al: "en" }, "en"], ["/book/s/t/x", { lang: ["th"], al: "en" }, "th"]];
    const bad: string[] = [];
    for (const [p, o, exp] of cases) { const r = reqHdr(await px(p, o)); const want = pfn(PCI, "bookLocaleOf")((o.lang ?? []).length === 1 ? o.lang![0] : null, o.al ?? null); if (want !== exp) bad.push(`ค่าคาดผิด ${p} ${fmt(o)}`); if (r.value !== exp || !r.override.includes(HDR)) bad.push(`${p} ${fmt(o)} ⇒ ${fmt(r)} ต้อง ${exp}`); }
    ok(bad.length === 0, bad.slice(0, 4).join(" · "));
  });
  await st("PX-2", "[proxy] หัวปลอมขาเข้า: /app/x + x-shark-book-locale: en ⇒ ถูกลบ (มี override แต่ไม่มีหัวนี้) · /book/s?lang=th + หัวปลอม en ⇒ th · ทาง backoffice / custom host / rewrite /use-app (VERCEL_ENV=production) ก็ลบ · /bookx ไม่ใช่ /book", async () => {
    builtPx(); const px = await proxyOf("src/proxy.ts");
    const strip: [string, PxOpt][] = [["/app/x", { forged: "en" }], ["/app/x", { forged: "en", host: "backoffice.shark.in.th" }], ["/app/x", { forged: "en", host: "shop.example.com" }], ["/app/x", { forged: "en", prod: true }], ["/bookx", { forged: "en" }], ["/", { forged: "th" }]];
    const bad: string[] = [];
    // ลบหัว = override ถูกตั้ง (รายชื่อหัวที่ส่งต่อทั้งชุด) แต่ไม่มีชื่อหัวนี้ และไม่มีค่า
    for (const [p, o] of strip) { const r = reqHdr(await px(p, o)); if (r.value !== null || r.override.length === 0 || r.override.includes(HDR)) bad.push(`${p} ${o.host ?? ""}${o.prod ? " prod" : ""} ⇒ ${fmt(r)}`); }
    const b = reqHdr(await px("/book/s", { lang: ["th"], forged: "en" })); if (b.value !== "th") bad.push(`/book?lang=th + ปลอม en ⇒ ${b.value}`);
    const bb = reqHdr(await px("/book/s", { lang: ["th"], forged: "en", host: "backoffice.shark.in.th" })); if (bb.value !== "th") bad.push(`backoffice /book ⇒ ${bb.value}`);
    ok(bad.length === 0, bad.slice(0, 4).join(" · "));
  });
  await st("PX-3", "[proxy] ทางที่ไม่ใช่ /book และไม่มีหัวขาเข้า ⇒ หัวตอบเท่า proxy ของ BASE ทุกตัว (ไม่มี x-middleware-override/request เพิ่ม) · ทาง /book ⇒ หัวตอบเท่า BASE เมื่อไม่นับ x-middleware-override-headers / x-middleware-request-* — ครบทุกทางออก (ปกติ · backoffice · custom host · rewrite /use-app · /f · /doc)", async () => {
    builtPx(); const now = await proxyOf("src/proxy.ts"), was = await proxyOf(baseProxyPath);
    const list = (h: Headers, dropReq: boolean) => [...h.entries()].filter(([k]) => !dropReq || !(k === "x-middleware-override-headers" || k.startsWith("x-middleware-request-"))).map(([k, v]) => `${k}: ${v}`).sort();
    const paths: [string, PxOpt][] = [["/", {}], ["/app/x", {}], ["/f/abc", {}], ["/doc/abc", {}], ["/app/x", { host: "backoffice.shark.in.th" }], ["/app/x", { host: "shop.example.com" }], ["/app/x", { prod: true }], ["/b/slug", {}], ["/bookx", {}]];
    const bad: string[] = [];
    for (const [p, o] of paths) { const a = list(await now(p, o), false), b = list(await was(p, o), false); if (!isDeepStrictEqual(a, b)) bad.push(`${p} ${o.host ?? ""}${o.prod ? " prod" : ""}: ${fmt(a.filter((x) => !b.includes(x)))} / ขาด ${fmt(b.filter((x) => !a.includes(x)))}`); }
    for (const [p, o] of [["/book/s", { lang: ["en"] }], ["/book/s/t/x", { host: "backoffice.shark.in.th" }], ["/book/s", { host: "shop.example.com" }], ["/book/s", { prod: true }]] as [string, PxOpt][]) {
      const a = list(await now(p, o), true), b = list(await was(p, o), true); if (!isDeepStrictEqual(a, b)) bad.push(`${p} ${o.host ?? ""}: ${fmt(a.filter((x) => !b.includes(x)))} / ขาด ${fmt(b.filter((x) => !a.includes(x)))}`);
    }
    ok(bad.length === 0, bad.slice(0, 3).join(" · "));
  });
  groupLine("PX");

  // ═══════════════ V6 คำสั่ง SQL ═══════════════
  console.log("\n── V6: คำสั่ง SQL ของหน้า ──");
  const V6_MEASURED: Record<string, number> = {};
  /** จำลองสิ่งที่หน้าเรียก: P1 openBookShop · P2–P4 openBookProduct + quoteBookSelection (ตามเงื่อนไขของ t/[productSlug]/page.tsx) */
  const pageSql = async (id: string): Promise<number> => {
    const ck = bookClientKey(nextIp());
    if (id === "P1") return (await measure(() => pfn(PUBI, "openBookShop")({ shop: SA, query: { lang: "th" }, acceptLanguage: "th", clientKey: ck }, { now: NOW_V6 }) as Promise<Rec>)).n;
    const query: Rec = id === "P2" ? { lang: "th" } : { lang: "th", m: V6_DATE.slice(0, 7), d: V6_DATE };
    const sel: Rec = id === "P4" ? { "n.ADULT": "2", "n.CHILD": "1" } : {};
    const run = async () => {
      const r = (await pfn(PUBI, "openBookProduct")({ shop: SA, productSlug: PRD.V!.slug, query: { ...query, ...sel }, acceptLanguage: "th", clientKey: ck, countView: false }, { now: NOW_V6 })) as Rec;
      const vm = asRec(r.vm); const slots = (asRec(vm?.selected)?.slots as Rec[] | undefined) ?? []; const chosen = slots.find((s) => s.selected === true && s.selectable === true);
      if (r.ok === true && asRec(vm?.cta)?.enabled === true && chosen) {
        const base = { lang: "th", m: vm?.month, d: asRec(vm?.selected)?.date, ...(chosen.token ? { t: chosen.token } : {}) };
        await pfn(BSI, "quoteBookSelection")({ shop: SA, productSlug: PRD.V!.slug, query: { ...base, ...sel }, acceptLanguage: "th", clientKey: ck }, { now: NOW_V6 });
      }
      return r;
    };
    return (await measure(run)).n;
  };
  for (const id of ["P1", "P2", "P3", "P4"]) {
    await st(`V6-${id.slice(1)}`, `[db] V6 ${id}: คำสั่ง SQL ของหน้า (ร้านชั่วคราว · นาฬิกาตรึง) ไม่เพิ่มจากค่าตรึงรอบ 0 (${V6_PIN[id] ?? "ยังไม่ตรึง"})`, async () => {
      needFx(); const n = await pageSql(id); V6_MEASURED[id] = n;
      ok(V6_PIN[id] !== null, `ยังไม่ตรึง — วัดได้ ${n}`); ok(n <= V6_PIN[id]!, `${n} > ${V6_PIN[id]}`);
    });
  }
  console.log(`  ℹ️ V6 วัดได้: ${fmt(V6_MEASURED)}`);
  groupLine("V6");

  // ═══════════════ H หน้าเว็บจริง (--base) ═══════════════
  console.log("\n── H: หน้าเว็บจริง ──");
  const P = (lang: string | null, extra = "") => { const t = `/book/${SA}/t/${PRD.H?.slug}`; const l = lang ? `lang=${lang}` : ""; const m = `m=${D_H1.slice(0, 7)}&d=${D_H1}`;
    return { P1: `/book/${SA}${l ? `?${l}` : ""}${extra}`, P2: `${t}${l ? `?${l}` : ""}${extra}`, P3: `${t}?${[l, m].filter(Boolean).join("&")}${extra}`, P4: `${t}?${[l, m, "n.ADULT=2&n.CHILD=1"].filter(Boolean).join("&")}${extra}`, P6: `/book/${SA}/t/nope-${STAMP}${l ? `?${l}` : ""}${extra}` }; };
  // ถือที่แบบปิด JS (V7) ⇒ หน้ายืนยัน c/ · ยืนยันแบบปิด JS ⇒ หน้าการจอง my/ (ใช้ใน A1 A4 A10 V4)
  const flow: { checkout: string | null; my: string | null; err: string } = { checkout: null, my: null, err: "" };
  const holdSeen: { status: number; location: string; action: string }[] = [];
  /** ถือที่แบบปิด JS จากฟอร์มบน P4 (เครื่องละ IP) ⇒ path ของหน้ายืนยัน */
  const holdNoJs = async (ip: string): Promise<string> => {
    const p4 = await fetch(`${BASE_URL}${P("th").P4}`, { headers: { "x-forwarded-for": ip } }); const f = await facts(await p4.text());
    if (!f.hold) throw new Error("ไม่มีฟอร์มถือที่บน P4");
    await new Promise((r) => setTimeout(r, 2_500)); // ORACLE-EDIT W1.5a รอบ 1: nonce ของฟอร์มต้องอายุ ≥ BOOK_FORM_MIN_SEC (ไม่งั้น e=TOO_FAST) — แบบ visual-trips w1.2-flow
    const h = await postForm(P("th").P4, f.hold.fields, ip); if (!h.location || !/\/c\//.test(h.location)) throw new Error(`ถือที่: HTTP ${h.status} → ${h.location}`);
    holdSeen.push({ status: h.status, location: h.location, action: f.hold.action }); // ORACLE W1.5a รอบ 2 (H-15 · หนี้ G2)
    const u = new URL(h.location, BASE_URL); return u.pathname + u.search;
  };
  if (BASE_URL && !setupErr) {
    try {
      flow.checkout = await holdNoJs(nextIp()); // ถือค้างไว้ (หน้า c/ ของ A1 A4 A10 V4) — ลบพร้อมร้านชั่วคราว
      const ip = nextIp(); const c2 = await holdNoJs(ip);
      const co = await fetch(`${BASE_URL}${c2}`, { headers: { "x-forwarded-for": ip } }); const cf = await facts(await co.text());
      if (!cf.checkout) throw new Error("ไม่มีฟอร์มยืนยัน");
      await new Promise((r) => setTimeout(r, 2_500)); // W1.5a รอบ 1: กัน TOO_FAST
      const fields = cf.checkout.fields.filter(([k]) => !["name", "phone", "email", "accept"].includes(k)).concat([["name", "ทดสอบ ยืนยัน"], ["phone", "0890001515"], ["accept", "on"]]);
      const c = await postForm(c2, fields, ip); if (!c.location || !/\/my\//.test(c.location)) throw new Error(`ยืนยัน: HTTP ${c.status} → ${c.location}`);
      flow.my = new URL(c.location, BASE_URL).pathname;
    } catch (e) { flow.err = errMsg(e); console.log(`  ⚠️ ทางถือ/ยืนยันแบบปิด JS: ${flow.err}`); }
  }
  const needFlow = (k: "checkout" | "my") => { const v = flow[k]; ok(v, `ทางถือ/ยืนยันแบบปิด JS ไม่สำเร็จ (${flow.err || "ไม่ได้รัน"})`); return v!; };
  const coPath = (lang: string | null, extra = "") => { const u = new URL(needFlow("checkout"), "http://x"); u.searchParams.delete("lang"); if (lang) u.searchParams.set("lang", lang); return u.pathname + u.search + extra; };
  const myPath = (lang: string | null) => `${needFlow("my")}${lang ? `?lang=${lang}` : ""}`;
  /** เส้นทางทุกชนิดใต้ /book (ใบ A1): P1–P4 P6 + c/ + my/ (+ หน้าถูกจำกัด แยก) */
  const routesOf = (lang: string | null): [string, string][] => [...Object.entries(P(lang)).filter(([n]) => n !== "P6"), ["c", coPath(lang)], ["my", myPath(lang)]]; // P6 (404) แยกไป H-10
  const H1_BUILT = async () => { const g = await get(P("en").P1); built(htmlLang(g.html) === "en", `<html lang> ของ /book?lang=en = ${htmlLang(g.html)} (ยังตามคุกกี้)`); };
  await st("H-1", "[http] A1: <html lang> = ภาษาของหน้า ทุกเส้นทาง /book (P1–P4 c/ my/ · P6 ดู H-10): ?lang=en ⇒ en · Accept-Language en-US ⇒ en · ไม่มีหัว ⇒ th · lang=en&lang=th ⇒ ตาม Accept-Language · lang=EN/xx ⇒ ตาม Accept-Language · หน้าถูกจำกัด (ไม่รู้ IP) ตาม Accept-Language · เท่า lang ของกล่อง book-shell", async () => {
    needBase(); needFx(); await H1_BUILT();
    const cases: [string | null, string, Record<string, string>, string][] = [["en", "", {}, "en"], [null, "", { "accept-language": "en-US,en;q=0.9" }, "en"], [null, "", {}, "th"], ["th", "", { "accept-language": "en" }, "th"],
      ["en", "&lang=th", { "accept-language": "en-US" }, "en"], ["en", "&lang=th", { "accept-language": "th" }, "th"], ["EN", "", { "accept-language": "th" }, "th"], ["xx", "", { "accept-language": "en" }, "en"]];
    const bad: string[] = [];
    for (const [lang, extra, h, exp] of cases) for (const [name, path] of lang === null ? routesOf(null) : Object.entries(P(lang, extra)).filter(([n]) => n !== "P6").concat([["c", coPath(lang, extra)], ["my", `${myPath(lang)}${extra}`]])) {
      const g = await rawGet(path, { "x-forwarded-for": nextIp(), ...h }); const shell = /data-testid="book-shell"[^>]*\slang="([^"]+)"|\slang="([^"]+)"[^>]*data-testid="book-shell"/.exec(g.html); const sl = shell ? shell[1] ?? shell[2] : null;
      if (htmlLang(g.html) !== exp || (sl !== null && sl !== exp)) bad.push(`${name} lang=${lang}${extra} ${fmt(h)} ⇒ html ${htmlLang(g.html)} shell ${sl} (HTTP ${g.status}) ต้อง ${exp}`);
    }
    for (const [h, exp] of [[{}, "th"], [{ "accept-language": "en" }, "en"]] as [Record<string, string>, string][]) { const html = (await rawGet(P(null).P1, h)).html; if (!/data-testid="book-rate-limited"/.test(html)) bad.push(`ไม่มี IP ⇒ ไม่ใช่หน้าถูกจำกัด (ตัวควบคุม)`); else if (htmlLang(html) !== exp) bad.push(`ถูกจำกัด ${fmt(h)} ⇒ ${htmlLang(html)} ต้อง ${exp}`); }
    ok(bad.length === 0, `${bad.length} กรณี: ${bad.slice(0, 4).join(" · ")}`);
  });
  await st("H-2", "[http] หัวปลอม x-shark-book-locale (§3.3 ข้อ 3): / และ /login ส่งหัว en (ไม่มีคุกกี้) ⇒ <html lang=\"th\"> เหมือนไม่ส่ง · /book?lang=th + หัว en ⇒ th · หน้าร้านอังกฤษ + หัว th ⇒ en", async () => {
    needBase(); needFx(); await H1_BUILT();
    const r = [await get("/", { [HDR]: "en" }), await get("/login", { [HDR]: "en" }), await get(P("th").P1, { [HDR]: "en" }), await get(P("en").P3, { [HDR]: "th" })];
    eq(r.map((g) => htmlLang(g.html)), ["th", htmlLang((await get("/login")).html), "th", "en"], "lang");
  });
  const allFacts = async (lang: string): Promise<[string, Got, Facts][]> => { const out: [string, Got, Facts][] = []; for (const [n, p] of routesOf(lang)) { const g = await get(p); out.push([n, g, await facts(g.html)]); } return out; };
  await st("H-3", "[http] A2 A3 A5 ทุกเส้นทาง /book (P1–P4 c/ my/) th/en: <title> ไม่ว่าง · <h1> หนึ่งเดียว · ไม่มีหัวข้อข้ามระดับ · <main> หนึ่งเดียว · <nav> ทุกตัวมี aria-label · <img> ทุกตัวมี alt" + " · สถานะ 200", async () => {
    needBase(); needFx(); const bad: string[] = [];
    for (const lang of ["th", "en"]) for (const [n, g, f] of await allFacts(lang)) {
      if (g.status !== 200) bad.push(`${n}.${lang} HTTP ${g.status}`);
      if (!f.title) bad.push(`${n}.${lang} title ว่าง`); if (f.h1 !== 1) bad.push(`${n}.${lang} h1×${f.h1}`); if (f.skips.length) bad.push(`${n}.${lang} ข้ามระดับ ${f.skips.join(",")}`);
      if (f.mains !== 1) bad.push(`${n}.${lang} main×${f.mains}`); if (f.navNoLabel) bad.push(`${n}.${lang} nav ไม่มีป้าย ${f.navNoLabel}`); if (f.imgNoAlt) bad.push(`${n}.${lang} img ไม่มี alt ${f.imgNoAlt}`);
    }
    ok(bad.length === 0, bad.slice(0, 6).join(" · "));
  });
  await st("H-4", "[http] A4: ช่องกรอกที่ไม่ใช่ hidden มีป้าย · id ไม่ซ้ำ · ไม่มี tabindex > 0 (ทุกเส้นทาง) · หน้ายืนยันที่มีผิดพลาด (e=INVALID&f=name,phone) ⇒ ช่อง aria-invalid=\"true\" ทุกช่องมี aria-describedby ชี้ id ของกล่อง role=alert (G13)", async () => {
    needBase(); needFx(); const bad: string[] = [];
    for (const lang of ["th", "en"]) for (const [n, , f] of await allFacts(lang)) { if (f.unlabeled.length) bad.push(`${n}.${lang} ไม่มีป้าย ${f.unlabeled.join(",")}`); if (f.dupIds.length) bad.push(`${n}.${lang} id ซ้ำ ${f.dupIds.join(",")}`); if (f.tabPos) bad.push(`${n}.${lang} tabindex>0 ×${f.tabPos}`); }
    ok(bad.length === 0, bad.slice(0, 6).join(" · "));
    const e = await facts((await get(coPath("th", "&e=INVALID&f=name,phone"))).html);
    ok(e.alertIds.length > 0 || /role="alert"/.test((await get(coPath("th", "&e=INVALID&f=name,phone"))).html), "หน้ายืนยันไม่มีกล่อง role=alert (ตัวควบคุม)");
    built(e.invalidNoDesc.length === 0, `ช่อง aria-invalid ที่ไม่ชี้กล่องผิดพลาด: ${e.invalidNoDesc.join(", ")} (กล่องที่มี id: ${e.alertIds.join(",") || "ไม่มี"})`);
  });
  await st("H-5", "[http] A7: P4 ฟอร์ม GET ใน #book-select ทุกตัว action ลงท้าย #book-select · ฟอร์มถือที่ยังเป็น server action (ไม่ใช่ GET)", async () => {
    needBase(); needFx(); const f = await facts((await get(P("th").P4)).html);
    const inSel = f.getForms.filter((x) => x.inSelect); ok(inSel.length >= 2, `ฟอร์ม GET ในแผงเลือก ${inSel.length} (ตัวควบคุม ≥ 2)`); ok(f.hold && !/^\/book\//.test(f.hold.action), `ฟอร์มถือที่: ${fmt(f.hold?.action)}`);
    const badF = inSel.filter((x) => !x.action.endsWith("#book-select")); built(badF.length === 0, `${badF.length}/${inSel.length} ฟอร์มยังไม่ลงท้าย #book-select (${badF[0]?.action ?? ""})`);
  });
  await st("H-6", "[http] A10: ช่องคุยกับร้าน book-shop อยู่ในหน้า c/ และ my/ · ลำดับของ data-testid ที่มีทั้งสองหน้า (ใน <main>) เท่ากัน (th/en)", async () => {
    needBase(); needFx(); const bad: string[] = [];
    for (const lang of ["th", "en"]) {
      const c = await facts((await get(coPath(lang))).html), m = await facts((await get(myPath(lang))).html);
      if (!c.testids.includes("book-shop") || !m.testids.includes("book-shop")) { bad.push(`${lang} ไม่มี book-shop (c ${c.testids.includes("book-shop")} · my ${m.testids.includes("book-shop")})`); continue; }
      const common = c.testids.filter((t, i, a) => m.testids.includes(t) && a.indexOf(t) === i); const mo = m.testids.filter((t, i, a) => common.includes(t) && a.indexOf(t) === i);
      if (!isDeepStrictEqual(common, mo)) bad.push(`${lang} ลำดับต่าง: c ${common.join(">")} · my ${mo.join(">")}`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("H-7", "[http] V4: HTML ของทุกเส้นทาง /book (P1–P4 c/ my/ · th/en · P6 ดู H-10) ไม่มีข้อความแอป pos.json/trips.json · <html lang> ตาม A1 · รายงานขนาดดิบ/gzip", async () => {
    needBase(); needFx(); const bad: string[] = [], sizes: string[] = [];
    for (const lang of ["th", "en"]) for (const [n, p] of routesOf(lang)) { const g = await get(p); const m = appMsgIn(g.html); if (m.length) bad.push(`${n}.${lang} ${m.join("+")}`); if (htmlLang(g.html) !== lang) bad.push(`${n}.${lang} lang ${htmlLang(g.html)}`); sizes.push(`${n}.${lang} ${Math.round(Buffer.byteLength(g.html) / 1024)}KB`); }
    console.log(`  ℹ️ V4 ขนาด HTML ดิบ: ${sizes.join(" · ")}`);
    built(bad.length === 0, `${bad.length}: ${bad.slice(0, 5).join(" · ")}`);
  });
  await st("H-8", "[http] V7 ปิด JS: P1–P4 = 200 · ลิงก์วันในปฏิทิน ⇒ 200 มีแผงเลือก · ปุ่ม + (ฟอร์ม GET) ⇒ 200 จำนวนผู้ใหญ่ +1 · ถือที่ (POST server action ไม่มี JS) ⇒ 303 ไป c/ ⇒ 200 · ยืนยัน ⇒ my/ 200", async () => {
    needBase(); needFx(); const bad: string[] = [];
    for (const [n, p] of Object.entries(P("th")).filter(([n]) => n !== "P6")) { const s = (await get(p)).status; if (s !== 200) bad.push(`${n} ${s}`); }
    const f3 = await facts((await get(P("th").P3)).html); const day = f3.calLinks.find((h) => h.includes(`d=${D_H2}`)); if (!day) bad.push(`ไม่มีลิงก์วัน ${D_H2}`); else { const g = await get(day); if (g.status !== 200 || !/data-testid="book-select"/.test(g.html)) bad.push(`ลิงก์วัน ⇒ ${g.status}`); }
    const f4 = await facts((await get(P("th").P4)).html);
    if (!f4.plus) bad.push("ไม่มีปุ่ม +"); else { const u = new URL(f4.plus.action, BASE_URL); u.hash = ""; u.search = new URLSearchParams(f4.plus.q).toString(); const g = await get(u.pathname + u.search); if (g.status !== 200 || !u.searchParams.get("n.ADULT") || !/data-testid="book-select"/.test(g.html)) bad.push(`ปุ่ม + ⇒ ${g.status} ${u.search.slice(0, 60)}`); }
    if (!flow.checkout) bad.push(`ถือที่: ${flow.err}`); else if ((await get(flow.checkout)).status !== 200) bad.push("หน้ายืนยันไม่ใช่ 200");
    if (!flow.my) bad.push(`ยืนยัน: ${flow.err}`); else if ((await get(flow.my)).status !== 200) bad.push("หน้าการจองไม่ใช่ 200");
    ok(bad.length === 0, bad.join(" · "));
  });

  // ── V8 หน้านอก /book: บันทึก (--record-v8) หรือเทียบ ──
  const v8Pages = async (): Promise<{ name: string; path: string; cookie: string }[]> => {
    const owner0 = FX.SHOP_DIVE.users[0]!; const u = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email = $1`, [owner0.email]))[0];
    ok(u, "ไม่พบเจ้าของร้าน seed — รัน seed ก่อน");
    const token = "w15a" + randomBytes(24).toString("hex"); const sid = rid("s"); const ttl = new Date(Date.now() + 3_600_000);
    const hash = (await import("@/lib/core/hash")) as { sha256: (s: string) => string };
    await insertRow("Session", { id: sid, userId: u!.id, tokenHash: hash.sha256(token), userAgent: "qc-trips-w1.5a", idleExpiresAt: ttl, expiresAt: ttl, createdAt: new Date(), updatedAt: new Date() }); sessionIds.push(sid);
    const app = `shark_session=${token}; shark_tenant=${FX.SHOP_DIVE.tenant.id}`;
    return [{ name: "home", path: "/", cookie: "" }, { name: "home-en", path: "/", cookie: "LOCALE=en" }, { name: "login", path: "/login", cookie: "" }, { name: "app", path: "/app", cookie: app },
      { name: "app-branding", path: "/app/settings/branding", cookie: app }, { name: "app-branding-en", path: "/app/settings/branding", cookie: `${app}; LOCALE=en` }, { name: "portal", path: `/b/${FX.SHOP_DIVE.tenant.slug}`, cookie: "" }];
  };
  const buildIdOf = (html: string) => /"buildId":"([^"]+)"|\\"b\\":\\"([^\\"]+)\\"|"b":"([^"]+)"/.exec(html)?.slice(1).find(Boolean) ?? null;
  const v8Snap = async (pg0: { name: string; path: string; cookie: string }) => {
    // ORACLE-EDIT W1.5a รอบ 3 (ตัวตัดรุ่น 3): วันนี้ = วันที่ไทย ณ เวลายิง (ก่อน/หลังคำขอต้องเป็นวันเดียวกัน — ข้ามเที่ยงคืนระหว่างยิง ⇒ ยิงใหม่ 1 ครั้ง) · เฉพาะหน้าใน V8_TODAY_PAGES
    let g = null as Awaited<ReturnType<typeof get>> | null, today: string | null = null;
    for (let k = 0; k < 2; k++) { const a0 = bkkYmd(Date.now()); g = await get(pg0.path, pg0.cookie ? { cookie: pg0.cookie } : {}); const a1 = bkkYmd(Date.now()); today = a1; if (a0 === a1) break; }
    const td = V8_TODAY_PAGES.has(pg0.name) ? today : null; const bid = buildIdOf(g!.html); const norm = normV8(g!.html, bid, td);
    return { name: pg0.name, path: pg0.path, status: g!.status, location: g!.location, bytes: Buffer.byteLength(g!.html), sha256: sha(norm), headers: hdrList(g!.headers), appMessages: appMsgIn(g!.html), lang: htmlLang(g!.html), norm, raw: g!.html, buildId: bid, ...(td ? { today: td, todayHits: todayHits(g!.html, td) } : {}) };
  };
  if (RECORD_V8) {
    await st("H-9", "[http] V8 บันทึกค่าตั้งต้น (--record-v8): หน้านอก /book 7 หน้า ยิง 2 รอบต้องได้ normV8 เท่ากัน (ตัวกรองค่าต่อคำขอพอ) ⇒ เขียน " + V8_FILE, async () => {
      needBase(); const pages = await v8Pages(); const rows: Rec[] = []; const diff: string[] = [];
      mkdirSync(join(ROOT, V8_RAW_DIR), { recursive: true });
      for (const p of pages) { const a = await v8Snap(p), b = await v8Snap(p); if (a.sha256 !== b.sha256) diff.push(p.name); if (!isDeepStrictEqual(a.headers, b.headers)) diff.push(`${p.name}(หัว)`);
        writeFileSync(join(ROOT, V8_RAW_DIR, `${p.name}.html`), a.raw); writeFileSync(join(ROOT, V8_RAW_DIR, `${p.name}.norm.html`), a.norm); writeFileSync(join(ROOT, V8_RAW_DIR, `${p.name}.b.norm.html`), b.norm);
        const { norm: _n, raw: _r, ...keep } = a; rows.push(keep); }
      ok(diff.length === 0, `2 รอบต่างกัน: ${diff.join(", ")} (ดู ${V8_RAW_DIR}/*.norm.html)`);
      mkdirSync(join(ROOT, dirname(V8_FILE)), { recursive: true });
      writeFileSync(join(ROOT, V8_FILE), JSON.stringify({ norm: V8_NORM, note: "W1.5a V8 baseline — normV8 ของ scripts/qc-trips-w1.5a.mts (ตัด buildId · ชื่อไฟล์ static/(chunks|css|media) · nonce) · หัวตัด date/etag/set-cookie/content-length/x-nextjs-*", git: git(["rev-parse", "--short", "HEAD"]).trim(), at: new Date().toISOString(), pages: rows }, null, 1));
      V8_RECORDED = true;
    });
  } else {
    await st("H-9", "[http] V8: HTML ของหน้านอก /book (/ th/en · /login · /app + /app/settings/branding ล็อกอินเจ้าของร้าน seed th/en · /b/<slug>) เท่าค่าตั้งต้นทุกไบต์หลัง normV8 + หัวตอบเท่าเดิม (ชื่อ+ค่า) + สถานะ/Location เดิม · ไม่มี x-middleware-* ในหัวตอบ", async () => {
      needBase(); const base = asRec(JSON.parse(read(V8_FILE) || "null")); ok(base && Array.isArray(base.pages), `ไม่มีค่าตั้งต้น ${V8_FILE}`); ok(base!.norm === V8_NORM, `ค่าตั้งต้นยังเป็นตัวตัดรุ่น ${String(base!.norm ?? 1)} (ต้อง ${V8_NORM} · --rehash-v8 จาก HTML ดิบรอบ 0)`);
      const pages = await v8Pages(); const bad: string[] = [];
      for (const p of pages) { const b = (base!.pages as Rec[]).find((x) => x.name === p.name); if (!b) { bad.push(`${p.name} ไม่มีในค่าตั้งต้น`); continue; } const a = await v8Snap(p);
        if (a.status !== b.status || a.location !== b.location) bad.push(`${p.name} สถานะ ${a.status} ${a.location} ≠ ${b.status} ${b.location}`);
        if (a.sha256 !== b.sha256) bad.push(`${p.name} HTML ต่าง (${a.bytes} ไบต์ · เดิม ${b.bytes})${"todayHits" in a ? ` · วันนี้ ${String(a.today)} ป้าย ${a.todayHits!.label} todayStr ${a.todayHits!.key}` : ""}`);
        const bh = hdrList(b.headers as string[]); // W1.5a รอบ 1: ค่าตั้งต้นเก็บดิบ ⇒ ตัดแบบเดียวกันตอนเทียบ
        if (!isDeepStrictEqual(a.headers, bh)) bad.push(`${p.name} หัวต่าง: เพิ่ม ${fmt(a.headers.filter((x) => !bh.includes(x)))} ขาด ${fmt(bh.filter((x) => !a.headers.includes(x)))}`);
        if (a.headers.some((x) => x.startsWith("x-middleware-"))) bad.push(`${p.name} มี x-middleware-*`);
        if (a.sha256 !== b.sha256) { mkdirSync(join(ROOT, "scratchpad/w1.5/v8-now"), { recursive: true }); writeFileSync(join(ROOT, "scratchpad/w1.5/v8-now", `${p.name}.norm.html`), a.norm); } }
      ok(bad.length === 0, bad.slice(0, 4).join(" · "));
    });
  }
  // ORACLE W1.5a รอบ 2 · มติรอบ 3 G4 (ผู้ตรวจ minor 2): รัดเงื่อนไขหนี้ W15-NF-SHELL — รับเฉพาะ "อาการของโครง 404" ครบทุกหน้า (404 · โครง __next_error__ · ไม่มี lang · body ว่าง: ไม่มี book-not-found · h1 0 · main 0 · ไม่มีข้อความแอป)
  //   ข้อความแอปรั่ว · สถานะไม่ใช่ 404 · lang ผิดค่า (ไม่ใช่ว่าง) · มีเนื้อหาบางส่วน · บางหน้าเป็นโครงบางหน้าไม่ใช่ ⇒ FAIL
  type NfRow = { path: string; status: number; shell: boolean; lang: string | null; want: string; nf: boolean; h1: number; mains: number; app: string[] };
  const nfVerdict = (rows: NfRow[]): { res: "PASS" | "KNOWNRED" | "FAIL"; why: string } => {
    const clean = (r: NfRow) => r.status === 404 && !r.shell && r.lang === r.want && r.nf && r.h1 === 1 && r.mains === 1 && r.app.length === 0;
    const shellOnly = (r: NfRow) => r.status === 404 && r.shell && r.lang === null && !r.nf && r.h1 === 0 && r.mains === 0 && r.app.length === 0;
    const desc = (r: NfRow) => `${r.path.replace(/^\/book\//, "")} HTTP ${r.status}${r.shell ? " โครง" : ""} lang=${r.lang} nf=${r.nf} h1×${r.h1} main×${r.mains}${r.app.length ? ` ข้อความแอป ${r.app.join("+")}` : ""}`;
    if (rows.length && rows.every(clean)) return { res: "PASS", why: "" };
    if (rows.length && rows.every(shellOnly)) return { res: "KNOWNRED", why: `หนี้ W15-NF-SHELL (มติ R1 · รัดตามมติรอบ 3 G4): โครง __next_error__ ${rows.length}/${rows.length} หน้า อาการโครงอย่างเดียว · ${desc(rows[0]!)}` };
    return { res: "FAIL", why: rows.filter((r) => !clean(r)).map(desc).slice(0, 4).join(" · ") };
  };
  await st("H-10", "[http] P6 หน้าไม่พบ (สินค้าไม่มี · ร้านไม่มี) th/en: 404 · <html lang> ตาม A1 (?lang=en ⇒ en · ไม่มี ⇒ th) · เนื้อหาเรนเดอร์ฝั่งเซิร์ฟเวอร์ (book-not-found · <h1> 1 · <main> 1 · ใช้ได้เมื่อปิด JS) · ไม่มีข้อความแอป (V4) — หนี้ W15-NF-SHELL รับเฉพาะอาการโครง 404 ล้วน (ตัวควบคุม: ข้อความแอปรั่ว/สถานะ 200/lang ผิด/โครงไม่ครบ ⇒ FAIL)", async () => {
    // ตัวควบคุมของตัวตัดสิน (บริสุทธิ์)
    const S0: NfRow = { path: "/book/x", status: 404, shell: true, lang: null, want: "th", nf: false, h1: 0, mains: 0, app: [] }, OK0: NfRow = { ...S0, shell: false, lang: "th", nf: true, h1: 1, mains: 1 };
    eq([nfVerdict([S0, S0, S0, S0]).res, nfVerdict([OK0, OK0]).res, nfVerdict([S0, S0, { ...S0, app: ["pos.register"] }, S0]).res, nfVerdict([S0, { ...S0, status: 200 }]).res, nfVerdict([S0, { ...S0, lang: "th" }]).res,
      nfVerdict([S0, OK0]).res, nfVerdict([S0, { ...S0, h1: 1 }]).res, nfVerdict([{ ...OK0, app: ["trips.bk"] }]).res, nfVerdict([]).res], ["KNOWNRED", "PASS", "FAIL", "FAIL", "FAIL", "FAIL", "FAIL", "FAIL", "FAIL"], "ตัวควบคุมของตัวตัดสินหนี้ W15-NF-SHELL");
    needBase(); needFx(); const rows: NfRow[] = [];
    for (const lang of ["th", "en"]) for (const path of [P(lang).P6, `/book/${SLUG}nope-${STAMP}?lang=${lang}`]) {
      const g = await get(path); const f = await facts(g.html);
      rows.push({ path, status: g.status, shell: /<html[^>]*id="__next_error__"/.test(g.html), lang: f.lang, want: lang, nf: /data-testid="book-not-found"/.test(g.html.replace(/<script[\s\S]*?<\/script>/g, "")), h1: f.h1, mains: f.mains, app: appMsgIn(g.html) });
    }
    // รอบ 0 (ก่อนงาน): ทุกหน้า 404 ใต้ /book ได้โครง <html id="__next_error__"> (ไม่มี lang · body ว่าง · เนื้อหามาจาก RSC ฝั่งลูกค้า) — หน้า 404 นอก /book เรนเดอร์ปกติ · มติ R1: พฤติกรรมของ Next 16.2.11 (H-11)
    const v = nfVerdict(rows); if (v.res === "KNOWNRED") throw new KnownRed(v.why); ok(v.res === "PASS", v.why);
  });
  await st("H-11", "[http] หลักฐานของหนี้ W15-NF-SHELL (มติ R1): หน้า dynamic นอก /book ที่เรียก notFound() (/b/<slug> ของร้านที่ไม่มีพอร์ทัล) ก็ได้โครง __next_error__ 404 เหมือนกัน · ตัวควบคุม: URL ที่ไม่มี route (/zz-nope-…) ได้หน้า 404 ปกติที่มี <html lang>", async () => {
    needBase();
    const dyn = await get(`/b/${FX.SHOP_DIVE.tenant.slug}`), none = await get(`/zz-nope-${STAMP}`);
    eq([dyn.status, /<html[^>]*id="__next_error__"/.test(dyn.html), none.status, /<html[^>]*id="__next_error__"/.test(none.html), htmlLang(none.html) !== null], [404, true, 404, false, true], "404 dynamic vs ไม่มี route");
  });
  // ═══════════════ ORACLE W1.5a รอบ 2 (มติผู้คุมรอบ 3 G1 G3 G4 · รอบ 4 G2) ═══════════════
  /** G1: ลำดับเอกสารของก้อนรอบเต็มเทียบเป้า #book-select (mut = ย้าย id กลับไปที่แผงเลือก = โครงก่อนแก้ 659ce14bc^) */
  const g1Of = async (html: string, mut: boolean) => (await dom()).evaluate<{ targets: number; full: boolean; panel: boolean; where: string; t: string | null }>(String.raw`((html, mut) => {
    const d = new DOMParser().parseFromString(html, "text/html");
    if (mut) { const t0 = d.getElementById("book-select"), p0 = d.querySelector('[data-testid="book-select"]'); if (t0 && p0 && t0 !== p0) { t0.removeAttribute("id"); p0.id = "book-select"; } }
    const ts = d.querySelectorAll('[id="book-select"]'), full = d.querySelector('[data-testid="book-full"]'), panel = d.querySelector('[data-testid="book-select"]'), t = ts[0];
    const where = !t || !full ? "none" : t === full || t.contains(full) ? "inside" : (t.compareDocumentPosition(full) & Node.DOCUMENT_POSITION_FOLLOWING) ? "after" : "before";
    const tok = d.querySelector('[data-testid="book-select"] input[name="t"]') || d.querySelector('input[name="t"]');
    return { targets: ts.length, full: !!full, panel: !!panel, where, t: tok ? tok.getAttribute("value") : null };
  })(${JSON.stringify(html)}, ${mut ? "true" : "false"})`);
  await st("H-12", "[http] G1 (มติรอบ 3): หน้าสินค้าสภาพ SOLD_OUT (ขอ 8 ที่ · รอบเหลือ 5 · e=SOLD_OUT · t ของรอบ) th/en ที่มาด้วย #book-select: มีก้อน book-full + แผงเลือก · เป้า #book-select มีตัวเดียว · ก้อน book-full อยู่ใน/หลังเป้าตามลำดับเอกสาร · เบราว์เซอร์จริง 390 ปิด JS โหลด …#book-select ⇒ ก้อนไม่ถูกเลื่อนผ่าน (ตัวควบคุม: โครงก่อนแก้ — สังเคราะห์ + ย้าย id ของหน้าจริงกลับไปที่แผงเลือก + เลื่อนไปแผงเลือกในเบราว์เซอร์ ⇒ ต้องแดง)", async () => {
    const pre = `<main><section data-testid="book-full" role="status"></section><div>cal</div><section data-testid="book-select" id="book-select"></section></main>`;
    const post = `<main><div id="book-select"><section data-testid="book-full"></section><div>cal</div><section data-testid="book-select"></section></div></main>`;
    eq([(await g1Of(pre, false)).where, (await g1Of(post, false)).where, (await g1Of(post, true)).where], ["before", "inside", "before"], "ตัวควบคุมสังเคราะห์ (ก่อนแก้ ⇒ before)");
    needBase(); needFx(); const bad: string[] = [];
    for (const lang of ["th", "en"]) {
      const q0 = `/book/${SA}/t/${PRD.H!.slug}?lang=${lang}&m=${D_G.slice(0, 7)}&d=${D_G}`;
      const t = (await g1Of((await get(q0)).html, false)).t; if (!t) { bad.push(`${lang}: ไม่มี token รอบ ${D_G} (fixture)`); continue; }
      const path = `${q0}&t=${encodeURIComponent(t)}&n.ADULT=8&e=SOLD_OUT`; // รูปเดียวกับ bookSelectHref(…, "SOLD_OUT") ที่ถือที่ไม่สำเร็จส่งกลับ
      const g = await get(path); const r = await g1Of(g.html, false), m = await g1Of(g.html, true);
      if (g.status !== 200 || !r.full || !r.panel) { bad.push(`${lang}: สภาพไม่ถึง (HTTP ${g.status} · book-full ${r.full} · แผงเลือก ${r.panel}) — fixture`); continue; }
      if (r.targets !== 1) bad.push(`${lang}: เป้า #book-select ×${r.targets}`);
      if (r.where !== "inside" && r.where !== "after") bad.push(`${lang}: book-full อยู่ ${r.where} เป้า #book-select`);
      if (m.where !== "before") bad.push(`${lang}: ตัวควบคุมโครงก่อนแก้ (id กลับไปที่แผงเลือก) ได้ ${m.where} ต้อง before`);
      const pg = await layoutPage(`${path}#book-select`, 390);
      try {
        const y = await pg.evaluate<{ full: number | null; tgt: number | null; sy: number; max: number; ctl: number | null }>(String.raw`(() => { const f = document.querySelector('[data-testid="book-full"]'), t = document.getElementById("book-select"), top = (e) => e ? Math.round(e.getBoundingClientRect().top) : null;
          const out = { full: top(f), tgt: top(t), sy: Math.round(scrollY), max: Math.round(document.documentElement.scrollHeight - innerHeight) };
          const p = document.querySelector('[data-testid="book-select"]'); if (p) p.scrollIntoView(); out.ctl = top(f); return out; })()`);
        if (y.tgt === null || (Math.abs(y.tgt) > 2 && y.sy < y.max - 2)) bad.push(`${lang} 390: fragment ไม่ทำงาน (เป้า top ${y.tgt} · scrollY ${y.sy}/${y.max}) — ตัวควบคุม`);
        if (y.full === null || y.full < -1) bad.push(`${lang} 390 ปิด JS …#book-select: book-full top ${y.full} (ถูกเลื่อนผ่าน · ลูกค้าไม่เห็นเหตุ)`);
        if (y.ctl === null || y.ctl >= -1) bad.push(`${lang} 390 ตัวควบคุม: เลื่อนไปแผงเลือก (เป้าก่อนแก้) ⇒ book-full top ${y.ctl} ต้อง < 0`);
      } finally { await pg.close(); }
    }
    ok(bad.length === 0, bad.slice(0, 4).join(" · "));
  });
  /** G3: ป้ายขั้นตอนบนเบราว์เซอร์จริง (force = บังคับตัดขั้นปัจจุบันด้วย CSS — ตัวควบคุม) */
  const STEP_CUT_CLS = /(^|\s)(truncate|text-ellipsis|text-clip|line-clamp-\d+|overflow-hidden|whitespace-nowrap)(\s|$)/;
  type StepRow = { cur: boolean; text: string; cls: string; sw: number; cw: number; to: string; ox: string };
  const stepsAt = (pg: LayPage, force: boolean) => pg.evaluate<StepRow[]>(String.raw`((force) => {
    if (force) { const st = document.createElement("style"); st.textContent = '[data-testid="book-steps"] li[aria-current="step"] > span:last-child{overflow:hidden!important;text-overflow:ellipsis!important;white-space:nowrap!important;overflow-wrap:normal!important}'; document.head.appendChild(st); }
    return [...document.querySelectorAll('[data-testid="book-steps"] li')].map((li) => { const s = li.querySelector(":scope > span:last-child"), cs = getComputedStyle(s);
      return { cur: li.getAttribute("aria-current") === "step", text: s.textContent, cls: s.className, sw: s.scrollWidth, cw: s.clientWidth, to: cs.textOverflow, ox: cs.overflowX }; });
  })(${force ? "true" : "false"})`);
  const stepCut = (r: StepRow): string | null => STEP_CUT_CLS.test(r.cls) ? `คลาสตัด "${r.cls}"` : r.to === "ellipsis" ? "text-overflow:ellipsis" : r.sw > r.cw + 1 ? `${r.ox === "visible" ? "ล้นกล่อง" : "ถูกตัด"} ${r.sw}>${r.cw}` : null;
  await st("H-13", "[http] G3 (มติรอบ 3): ป้ายขั้นตอนขั้นปัจจุบัน (li[aria-current=step]) ไม่ถูกตัด/ไม่ล้น ที่จอ 320 บนเบราว์เซอร์จริง (ปิด JS) — หน้า c/ และ my/ th/en · ไม่มีคลาส truncate/ellipsis/line-clamp/overflow-hidden/nowrap · ขั้นอื่นตัดได้ (ตัวควบคุม: คลาสก่อนแก้ \"truncate …\" ⇒ จับได้ · บังคับตัดด้วย CSS ⇒ ป้ายอังกฤษของ c/ ยาวเกินคอลัมน์จริงที่ 320)", async () => {
    eq([stepCut({ cur: true, text: "Your details", cls: "truncate text-sm font-semibold", sw: 60, cw: 60, to: "clip", ox: "hidden" }) !== null, stepCut({ cur: true, text: "x", cls: "text-sm break-words font-semibold", sw: 60, cw: 60, to: "clip", ox: "visible" })], [true, null], "ตัวควบคุมตัวจับ (คลาสก่อนแก้ 659ce14bc^)");
    needBase(); needFx(); const bad: string[] = []; let ctlLong = 0; const seen: string[] = [];
    for (const lang of ["th", "en"]) for (const [name, path] of [["c", coPath(lang)], ["my", myPath(lang)]] as [string, string][]) {
      const pg = await layoutPage(path, 320);
      try {
        const rows = await stepsAt(pg, false); const cur = rows.filter((r) => r.cur);
        if (rows.length !== 4 || cur.length !== 1) { bad.push(`${name}.${lang}: ขั้น ${rows.length} · ปัจจุบัน ${cur.length} (ตัวควบคุมหน้า)`); continue; }
        const why = stepCut(cur[0]!); seen.push(`${name}.${lang} "${cur[0]!.text}" ${cur[0]!.sw}/${cur[0]!.cw}`); if (why) bad.push(`${name}.${lang} ขั้นปัจจุบัน "${cur[0]!.text}" ${why}`);
        const forced = (await stepsAt(pg, true)).find((r) => r.cur)!; if (lang === "en" && name === "c" && forced.sw > forced.cw + 1) ctlLong++;
      } finally { await pg.close(); }
    }
    console.log(`  ℹ️ G3 ขั้นปัจจุบันที่ 320 (scrollWidth/clientWidth): ${seen.join(" · ")}`);
    if (!bad.some((x) => /ตัวควบคุมหน้า/.test(x))) ok(ctlLong === 1, `ตัวควบคุม: บังคับตัดแล้วป้าย en ของ c/ ไม่ยาวเกินคอลัมน์ที่ 320 (ข้อนี้พิสูจน์อะไรไม่ได้)`);
    ok(bad.length === 0, bad.slice(0, 4).join(" · "));
  });
  await st("H-14", "[http] G4 (มติรอบ 3 · ใบ §3.3 ข้อ 3): path ที่ matcher ของ proxy ข้าม (ลงท้าย .png) + หัว x-shark-book-locale ที่ลูกค้าส่งเอง ⇒ ถึง layout ได้ (หนี้ที่รับ W15-PX-MATCHER · KNOWNRED) แต่กระทบเฉพาะคำขอนั้น: คำขอถัดไปไม่มีหัว ⇒ th · path ที่ proxy ผ่าน (/zz-nope ไม่มี .png · /) + หัวเดียวกัน ⇒ th (ถูกลบ) · ตัวควบคุม: matcher ข้าม .png จริง และไม่ข้าม /book · /zz-nope", async () => {
    const pm = (await import(join(ROOT, "src/proxy.ts"))) as { config?: { matcher?: string[] } }; const mt = pm.config?.matcher ?? [];
    const hit = (u: string) => mt.some((m) => new RegExp(`^${m}$`).test(u));
    eq([mt.length > 0, hit(`/zz-nope-${STAMP}.png`), hit(`/zz-nope-${STAMP}`), hit("/book/s/t/x"), hit("/")], [true, false, true, true, true], "ตัวควบคุม matcher ของ proxy");
    needBase();
    const png = `/zz-nope-${STAMP}.png`, plain = `/zz-nope-${STAMP}`;
    const before = await rawGet(png, {}), forged = await rawGet(png, { [HDR]: "en" }), after = await rawGet(png, {}), plainF = await rawGet(plain, { [HDR]: "en" }), homeF = await rawGet("/", { [HDR]: "en" }), home = await rawGet("/", {});
    const L = (g: Got) => `${g.status}/${htmlLang(g.html)}`;
    const seen = `png ไม่มีหัว ${L(before)} · png+หัว en ${L(forged)} · png ถัดไป ${L(after)} · /zz-nope+หัว ${L(plainF)} · /+หัว ${L(homeF)} · / ${L(home)}`;
    eq([before.status, htmlLang(before.html)], [404, "th"], `ตัวควบคุม: png ไม่มีหัว (${seen})`);
    eq([htmlLang(after.html), htmlLang(plainF.html), htmlLang(homeF.html), htmlLang(home.html)], ["th", "th", "th", "th"], `ต้องกระทบเฉพาะคำขอของผู้ส่ง และ path ที่ proxy ผ่านต้องถูกลบหัว (${seen})`);
    if (htmlLang(forged.html) === "en") throw new KnownRed(`หนี้ W15-PX-MATCHER (มติรอบ 3 G4 · ใบ §3.3 ข้อ 3): หัวที่ลูกค้าส่งถึง layout บน path ที่ matcher ข้าม · กระทบเฉพาะคำขอนั้น — ${seen}`);
    ok(htmlLang(forged.html) === "th", `png+หัว en ⇒ ${L(forged)} (ไม่ใช่ th/en — ผิดคาด) · ${seen}`);
  });
  await st("H-15", "[http] G2 (มติรอบ 4 · หนี้ที่รับ W15-G2-FRAGMENT): ปิด JS — ฟอร์ม GET ของแผงเลือกพาเอกสารไป …#book-select · ฟอร์มถือที่ไม่มี fragment ของตัวเอง · 303 ไปหน้ายืนยันไม่มี fragment ⇒ เบราว์เซอร์ติด #book-select ไปกับ URL ของหน้ายืนยัน (KNOWNRED ตราบที่ยังเป็นแบบนี้ · Location/action มี fragment ของตัวเอง ⇒ ผ่าน)", async () => {
    needBase(); needFx(); ok(holdSeen.length > 0, `ไม่มีการถือที่แบบปิด JS (${flow.err || "ไม่ได้รัน"})`);
    const f4 = await facts((await get(P("th").P4)).html); const inSel = f4.getForms.filter((x) => x.inSelect); ok(inSel.length >= 2 && f4.hold, `แผงเลือก/ฟอร์มถือที่ไม่ครบ (ตัวควบคุม · GET ${inSel.length})`);
    const h = holdSeen[0]!; ok(h.status === 303 && /\/c\//.test(h.location), `ถือที่: HTTP ${h.status} → ${h.location}`);
    const docFrag = inSel.every((x) => x.action.endsWith("#book-select")), locFrag = h.location.includes("#"), actFrag = (f4.hold?.action ?? "").includes("#");
    if (docFrag && !locFrag && !actFrag) throw new KnownRed(`หนี้ W15-G2-FRAGMENT (มติรอบ 4): GET ⇒ …#book-select · action ถือที่ "${(f4.hold?.action ?? "").slice(0, 40)}" · 303 Location ${h.location.replace(/\?.*/, "?…")} ไม่มี fragment ⇒ หน้ายืนยันได้ #book-select ติดไป`);
  });
  groupLine("H");
  exitCode = cks.some((c) => c.res !== "PASS" && c.res !== "SKIP" && c.res !== "KNOWNRED") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { const PUB = (await import("@/lib/platform/trips-public")) as { bookClientKey: (ip: string) => string | null }; const ks = [...new Set(ipsUsed.map((ip) => PUB.bookClientKey(ip)).filter(Boolean))] as string[];
    for (let i = 0; i < ks.length; i += 200) await pool.query(`DELETE FROM "ChatRateBucket" WHERE key = ANY($1::text[])`, [ks.slice(i, i + 200).flatMap((k) => [`trips:book:none:${k}`, `trips:token:none:${k}`])]); } catch (e) { console.log(`  ⚠️ cleanup ถังของเครื่อง: ${errMsg(e)}`); }
  try { if (sessionIds.length) await pool.query(`DELETE FROM "Session" WHERE id = ANY($1::text[])`, [sessionIds]); } catch (e) { console.log(`  ⚠️ cleanup session: ${errMsg(e)}`); }
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try {
    const left = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]))[0]?.n ?? -1;
    const leftU = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]))[0]?.n ?? -1;
    const leftS = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Session" WHERE "userAgent" = 'qc-trips-w1.5a'`))[0]?.n ?? -1;
    console.log(`  🧹 หลังลบ: ร้านชั่วคราวค้าง ${left} · ผู้ใช้ชั่วคราวค้าง ${leftU} · session ค้าง ${leftS}`);
  } catch (e) { console.log(`  ⚠️ ตรวจของค้าง: ${errMsg(e)}`); }
  try { const { rmSync } = await import("node:fs"); rmSync(join(ROOT, "scratchpad", "w1.5", `proxy-base-${STAMP}.ts`), { force: true }); } catch { /* */ }
  try { const bc = browserClose as (() => Promise<void>) | null; await bc?.(); } catch { /* */ }
  try { const { rmSync } = await import("node:fs"); for (const d of [profile, `/tmp/snap-private-tmp/snap.chromium${profile}`]) rmSync(d, { recursive: true, force: true }); } catch { /* */ }
  try { const dbm = await tryImport("@/lib/core/db"); const p = asRec(dbm.mod?.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } catch { /* */ }
  try { await qcPrisma.$disconnect(); } catch { /* */ }
  await pool.end().catch(() => undefined);
}

const by = (r: Res) => cks.filter((c) => c.res === r).map((c) => c.id);
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-\d+$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
console.log(`\n===== QC TRIPS W1.5a · หน้าจอง: ความเร็วส่วนเอกสาร + <html lang> + AA ฝั่งเซิร์ฟเวอร์ =====\nผ่าน ${by("PASS").length}/${cks.length} · ยังไม่สร้าง ${by("NOTBUILT").length} · ไม่ผ่าน ${by("FAIL").length} · ข้าม ${by("SKIP").length} · หนี้ (KNOWNRED) ${by("KNOWNRED").join(" ") || "ไม่มี"}${BASE_URL ? "" : " (ไม่มี --base)"}${V8_RECORDED ? ` · บันทึก ${V8_FILE} แล้ว` : ""}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, base: BASE_URL || null, total: cks.length, passed: by("PASS").length, notBuilt: by("NOTBUILT"), failed: by("FAIL"), skipped: by("SKIP"), knownRed: by("KNOWNRED"), groups: groupsOut })}`);
process.exit(exitCode);
