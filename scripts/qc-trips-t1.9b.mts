// QC — TRIPS T1.9b · ตัวช่วยเปิดร้าน 4 ขั้น: จอ + ทางเข้า + ข้อความ + ทะเบียนปุ่ม (นับ T1.9) — บริการ T1.9a รวมแล้ว (session/trips)
// oracle ของผู้เขียนข้อสอบอิสระ รอบ 0 (3 ธ.ค. 2569 · เขียนจากใบ ledger/trips-briefs/T1.9.md §2 §3.4–3.5 §5 §7 §8.2 §8.3 §13 + มติผู้คุมรอบ 1–4 (P1–P11 ชนะเนื้อใบ) + ภาพ 14ข
//   — ก่อนมีจอ · ไม่ได้อ่านโค้ดจอของผู้สร้าง) — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม)
//
// ป้ายระดับในชื่อข้อ: [code] อ่านโค้ด/ข้อความ/git · [page] เรนเดอร์หน้า (server component) ในขอบเขตคำขอของ Next ด้วย session จริง · [render] เรนเดอร์คอมโพเนนต์ด้วย VM จริง
//                     [action] server action ในขอบเขตคำขอ · [db] นับแถว/ลายนิ้วมือ · [pure]
// กลุ่ม: PC ตัวควบคุม · S ขอบเขต/งบ/กติกาโค้ด (§2) · SC กติกาโค้ดของไฟล์จอใหม่ · TX ข้อความ trips.setup.* (§5 · P11) · UI หน้า /trips/setup ทุกขั้น (§3.5 §7 §13 · P1–P9)
//        EN ทางเข้าในหน้าสินค้าว่าง (M-1 · §13ช) · NV เมนูหน่วย + redirect /trips (D-11) · AC ด่านสิทธิ์ชั้น action (§3.2) · PV ลองเป็นลูกค้า (P4 P9 · OQ102)
//        ER ข้อความผิดพลาด (P8) · IV ทะเบียนปุ่ม (S-12 ของ t1.1)
//   กลุ่มที่ของยังไม่มี ⇒ แดงข้อเดียว "<กลุ่ม>-0 ยังไม่สร้าง" (notBuilt) · ข้อสอบ/ฟิกซ์เจอร์พัง ⇒ broken (PC-* · *-X · FATAL)
//
// 🔴 สัญญาที่ข้อสอบตรึง (ใบไม่ได้ระบุ — ผู้เขียนข้อสอบเลือก · ผู้คุมตัดสินผ่าน ledger/wo-notes/trips-T1.9b.md):
//   · หน้า setup/page.tsx = หน้าบาง (แบบหน้า trips อื่น): requireUnit → loadSetupVM → คอมโพเนนต์ client · ไม่เรียก next-intl/server · ไม่มี async server component ซ้อน (ข้อสอบเรนเดอร์ด้วย renderToStaticMarkup)
//     ไม่มีสิทธิ์ ⇒ TripsForbidden (หรือ notFound) · ?step= อ่านจาก searchParams
//   · SetupParts.tsx ส่งออก (named) SetupPreviewCard({ preview: SetupPreviewVM }) — การ์ด "ลูกค้าจะเห็นแบบนี้" ห่อด้วย data-testid="trips-setup-preview" (PV-3/PV-4 · P4 P9)
//   · SetupParts.tsx ส่งออก (named) hook useSetupErrText() ⇒ (out: { code: string; details?: unknown }) => string (แบบ useBkFailText ของ BookingParts) (ER · P8)
//   · testid แบบมีตัวแปร: trips-setup-default-<คีย์ค่าตั้งเต็ม เช่น trips.sell.cutoff> (ตามภาพ 14ข) · trips-setup-type-change-<คีย์ค่าตั้งเต็ม> · trips-setup-step-<1..4> · trips-setup-todo-<key ของ §1.5>
//   · ค่าบูลีนใน data-* เป็น "true"/"false" · data-state ของขั้น = SetupVM.steps[].state ตรงตัว · data-state ของรายการทำต่อ = DONE/TODO/SOON
//   · ข้อความใหม่ตาม P11 ที่ใบไม่ให้ชื่อคีย์ ⇒ ข้อสอบหาจากเนื้อความใต้ trips.setup.* (ไม่ตรึงชื่อคีย์)
// 🔴 นาฬิกา: หน้า/action ใช้นาฬิกาเครื่อง ⇒ ฟิกซ์เจอร์ใช้วันจริง (รอบอนาคต = วันนี้ (เวลาไทย) + 3…5 วัน) · ข้อที่เรียกบริการตรงก็ใช้นาฬิกาจริง
// 🔴 ร้านชั่วคราว slug `trips-t19b-*` (ผู้ใช้ `trips-t19b-*@qc.invalid`) ลบใน finally + กวาดค้างตอนเริ่ม · ไม่พึ่ง/ไม่แตะร้าน seed · ไม่มีการเขียนจากข้อสอบนอกร้านชั่วคราว
// 🔴 APP_URL = https://qc-trips.invalid ระหว่างรัน · fetch ออกนอกเครื่องถูกปิด
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-t1.9b.mts   (ห้าม timeout ครอบ · ห้าม kill กลางคัน)
// ORACLE-EDIT รอบ 2 (ผู้เขียนข้อสอบ · 3 ธ.ค. 2569 · มติรอบ 7–9): งบรอบ 8+9 (B_FILES · S-1 S-4 · onboarding-labels.ts) · UI-12 ตาม V9 · testid trips-setup-open-product (V2) · ส่วน R2: U2-1 W1-1 V6-1 W2-1 W3-1 V1-1…V1-4 V2-1 V3-1 V4-1 V5-1 V7-1 V8-1 V10-1 V11-1 V12-1…V12-3 · ฟิกซ์เจอร์ + 13 หน่วย
// ORACLE-EDIT รอบ 4 (ผู้เขียนข้อสอบ · 4 ธ.ค. 2569 · มติรอบ 12–13): งบใหม่ (B_FILES · S-1 S-4) · กลุ่ม X1a–X1f (กุญแจกันซ้ำเทียบเนื้อหา · ลำดับนักล่า · พร้อมกัน · 0 รอบ) · X4 (ชี้ช่อง) · XV (X3 X5 X6 X7) · ร้านชั่วคราว tX · เครื่องเรนเดอร์สด (กดปุ่มจริง)
// ORACLE-EDIT รอบ 5 (ผู้เขียนข้อสอบ · 4 ธ.ค. 2569 · มติรอบ 14): งบ core ≤ +40/−4 · onboarding.ts ≤ +115/−10 (B_FILES · S-1 S-4) · X1f ใหม่ตาม Y1 (ปฏิเสธก่อนเขียน · ตัวตรวจ ⇔ ตัวสร้างรอบ 28 ชุด · จอชี้ช่องวันเริ่ม) · หน่วยทิ้ง x1g · XV-5 แถบพับสองสถานะต่างกันจากข้อความต้นทาง (Y3)
// ORACLE-EDIT รอบ 6 (ผู้เขียนข้อสอบ · 4 ธ.ค. 2569 · มติรอบ 15): รวมฐาน e81a24918 (T1.6b1) · งบ onboarding.ts +135/−12 · core +50/−4 · จอ +45 (ต่อไฟล์ + ผลรวมส่วนเพิ่ม r9 ≤ 45) · ข้อความ +8 · X1f-3 ผู้ใหญ่ "1,234" นอกช่อง · X1f reason Z4 · X1g จอ fromWeekday · กลุ่ม Z (Z-0 Z1-1 Z1-2 Z2-1 Z2-2th/en Z2-3 Z3-1 Z4-1 Z5-th/en) · หน่วย x1h x2s x2h x2r x3 · ร้าน Z5 สองร้าน
// ORACLE-EDIT รอบ 7 (ผู้เขียนข้อสอบ · 4 ธ.ค. 2569 · มติรอบ 16): รวมฐาน 38e5ef681 (A1.4a2) · งบจอ +6 · ข้อความ +2 · Z1-1 ป้ายใต้ช่องทุก breakpoint · Z3b tokenDoneNotSaved (Z3-1 · Z-0 · ตัวควบคุม Z2-2 X1f-3)
// ผลที่ถูกต้องก่อนมีจอ: PC เขียว · S-1 S-3 S-4 เขียว (ขอบเขต: ยังไม่มีการแตะ + ตัวควบคุมพิสูจน์ว่าแดงได้) · AC PV-1 เขียว (ชั้น action ของ T1.9a ที่จอเรียก — ข้อถดถอย) · ที่เหลือ notBuilt
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { changedOnlyByMainMerge, fromMainMerge } from "./trips-main-merge.mjs";
import { fromT18Lane } from "./trips-lane-t18.mjs";
import { fromW14b2Lane } from "./trips-lane-w14b2.mjs";
import { T19B_FILES, T19_ORACLE, t19ControlOk, t19bBudgetOk } from "./trips-lane-t19.mjs";
import { scopeInfo } from "./trips-scope-info.mjs"; // ล้างข้อขอบเขต 8 ธ.ค. 2569 (TRIPS-PROCESS-LEAN §2): ข้อขอบเขต = ข้อมูล ไม่ใช่ด่าน

const LABEL = "qc-trips-t1.9b";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;
// ตั้งก่อนโหลดโมดูลใดของ next/@ (แบบ qc-trips-w1.4b2:47 · t1.7a2:40) — ตั้งทีหลัง ⇒ "Invariant: AsyncLocalStorage accessed in runtime where it is not available" (ผลรันรอบ 0 ครั้งแรก: PC-2 PC-3 พัง)
(globalThis as unknown as Record<string, unknown>).AsyncLocalStorage ??= (await import("node:async_hooks")).AsyncLocalStorage;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;

const ENV_SAVED: Record<string, string | undefined> = {};
const envSet = (k: string, v: string) => { if (!(k in ENV_SAVED)) ENV_SAVED[k] = process.env[k]; process.env[k] = v; };
const ORIGIN = "https://qc-trips.invalid";
envSet("APP_URL", ORIGIN); envSet("NEXT_PUBLIC_APP_URL", ORIGIN);
const REAL_FETCH = globalThis.fetch;
const BLOCKED: string[] = [];
globalThis.fetch = (async (input: Any, init?: Any): Promise<Response> => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : String(input?.url ?? "");
  let host = ""; try { host = new URL(url).hostname; } catch { /* */ }
  if (host === "127.0.0.1" || host === "localhost" || host.endsWith(".neon.tech")) return REAL_FETCH(input, init);
  BLOCKED.push(host.slice(0, 80));
  return new Response(JSON.stringify({ message: "blocked by qc" }), { status: 503, headers: { "content-type": "application/json" } });
}) as typeof fetch;

// ═══════════════ ตัวนับคำสั่ง SQL (แบบ qc-trips-t1.9) ═══════════════
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
let sqlLog: string[] = [];
let counting = false;
const qcPrisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }), log: [{ emit: "event", level: "query" }] });
(qcPrisma as unknown as { $on: (e: string, cb: (ev: { query: string }) => void) => void }).$on("query", (ev) => { if (counting) sqlLog.push(ev.query); });
(globalThis as unknown as { prisma?: unknown }).prisma = qcPrisma;
const realSql = () => sqlLog.filter((x) => !/^\s*(BEGIN|COMMIT|ROLLBACK|DEALLOCATE|SET|SAVEPOINT|RELEASE)\b/i.test(x));
const capture = async <T,>(f: () => Promise<T>): Promise<{ r: T; sql: string[] }> => { sqlLog = []; counting = true; try { const r = await f(); return { r, sql: realSql() }; } finally { counting = false; } };
const WRITE_RE = /\b(INSERT\s+INTO|UPDATE\s+"|DELETE\s+FROM|MERGE\s+INTO|TRUNCATE)\b/i;
const writesOf = (sql: string[]) => sql.filter((s) => WRITE_RE.test(s));

// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "SKIP";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
const NB = "ยังไม่สร้าง (not built)";
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 280);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 320); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${res !== "PASS" && why ? ` — ${why}` : ""}`);
};
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  try { await fn(); record(id, name, "PASS", ""); } catch (e) { record(id, name, "FAIL", e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`); }
};
const INFO: string[] = [];
const group = async (g: string, title: string, need: () => string | null, body: () => Promise<void>) => {
  console.log(`\n── ${g}: ${title} ──`);
  let miss: string | null = null;
  try { miss = need(); } catch (e) { miss = `ตรวจของไม่ได้: ${errMsg(e)}`; }
  if (miss) { record(`${g}-0`, `${title} — ยังไม่สร้าง`, "FAIL", `${NB}: ${miss}`); return; }
  try { await body(); } catch (e) { record(`${g}-X`, "กลุ่มล้มกลางทาง", "FAIL", errMsg(e)); }
};
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const git = (args: string[]) => { try { return execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 * 1024 * 1024 }); } catch { return ""; } };
const lit = (p: string) => `:(literal)${p}`;
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `t19bqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-t19b-";
const EMAIL_PREFIX = "trips-t19b-";
const HOUR = 3_600_000, DAY = 86_400_000;
const THAI = /[\u0E00-\u0E7F]/;
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const ymdBkk = (d: Date) => new Date(d.getTime() + 7 * HOUR).toISOString().slice(0, 10);
const RNOW = new Date();
const TODAY = ymdBkk(RNOW);
const ymdAdd = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const TOMORROW = ymdAdd(TODAY, 1);

// ═══════════════ สเปก (ใบสั่ง §2 รอบ b · §3.5 · §5) ═══════════════
const C = "src/components/trips/";
const A = "src/app/app/u/[unitSlug]/";
const PAGE = A + "trips/setup/page.tsx", TRIPS_INDEX = A + "trips/page.tsx", UNIT_PAGE = A + "page.tsx", PROD_PAGE = A + "trips/products/page.tsx";
const PS = C + "ProductsScreen.tsx", WIZ = C + "SetupWizard.tsx", PARTS = C + "SetupParts.tsx";
const STEP_FILES = [C + "SetupStepType.tsx", C + "SetupStepProduct.tsx", C + "SetupStepPay.tsx", C + "SetupStepLink.tsx"];
const NEW_UI = [PAGE, WIZ, ...STEP_FILES, PARTS];
const MSG_TH = "src/messages/th/trips.json", MSG_EN = "src/messages/en/trips.json", INV = "scripts/trips-ui-inventory.json", VIS = "scripts/visual-trips.mts";
const SVC_CORE = "src/lib/modules/trips/onboarding-core.ts", SVC_MAIN = "src/lib/modules/trips/onboarding.ts"; // ORACLE-EDIT รอบ 1 (R1 + T3)
const SVC_LABELS = "src/lib/modules/trips/onboarding-labels.ts"; // ORACLE-EDIT รอบ 2 (มติรอบ 8 V11: ไฟล์ใหม่บริสุทธิ์ 1 ไฟล์ ≤ +40)
/** [ไฟล์, ลบได้สูงสุด, เพิ่มได้สูงสุด] — ตาราง §2 รอบ b (ไฟล์ใหม่ = [ไฟล์, 0, บรรทัดสูงสุด]) · visual-trips −2 · ทะเบียนปุ่ม 0/600 = งบชั่วคราวของผู้เขียนข้อสอบ (ใบไม่ให้ตัวเลข · รอผู้คุม) */
const B_FILES: [string, number, number][] = [
  // ORACLE-EDIT รอบ 2 (มติรอบ 8 งบใหม่): หน้า ≤ +80 · จอ ≤ +260 ต่อไฟล์ · Parts ≤ +230 · ข้อความ ≤ +275
  // ORACLE-EDIT รอบ 4 (มติรอบ 12): จอ Setup*.tsx ≤ +300 ต่อไฟล์ · SetupParts ≤ +270 · ข้อความ ≤ +290 ต่อไฟล์
  // ORACLE-EDIT รอบ 6 (มติรอบ 15): จอตัวช่วย +45 บนเพดานเดิม (ต่อไฟล์ 345 · Parts 315 · หน้า 125) + ผลรวมส่วนเพิ่มของ r9 (เทียบ commit มติรอบ 15) ≤ 45 (S-1) · ข้อความ +8 ต่อไฟล์ (≤ +298)
  // ORACLE-EDIT รอบ 7 (มติรอบ 16): จอ +6 (ต่อไฟล์ 351 · Parts 321 · หน้า 131 · ผลรวมส่วนเพิ่มตั้งแต่มติรอบ 15 ≤ 51) · ข้อความ +2 (≤ +300)
  [PAGE, 0, 131], [TRIPS_INDEX, 2, 10], [UNIT_PAGE, 0, 1], [PROD_PAGE, 0, 6], [PS, 0, 6], [WIZ, 0, 351],
  [STEP_FILES[0], 0, 351], [STEP_FILES[1], 0, 351], [STEP_FILES[2], 0, 351], [STEP_FILES[3], 0, 351], [PARTS, 0, 321],
  [MSG_TH, 0, 300], [MSG_EN, 0, 300], [INV, 0, 600], [VIS, 2, 50], // ORACLE-EDIT รอบ 1: ข้อความ ≤ +260/−0 (มติรอบ 6 T1) · รอบ 2: ≤ +275 (มติรอบ 8) · รอบ 4: ≤ +290 (มติรอบ 12)
  // ORACLE-EDIT รอบ 1: ข้อยกเว้นบริการรอบ b (มติรอบ 5 R1 + รอบ 6 T3 · รวมทั้งรอบ) · รอบ 2: core ≤ +30/−4 (มติรอบ 8) · onboarding.ts ≤ +62/−6 (มติรอบ 9 W2) · onboarding-labels.ts ใหม่ ≤ +40 (V11)
  [SVC_CORE, 4, 50], [SVC_MAIN, 12, 135], [SVC_LABELS, 0, 40], // ORACLE-EDIT รอบ 6: มติรอบ 15 (core ≤ +50/−4 · onboarding.ts ≤ +135/−12) · ORACLE-EDIT รอบ 5: มติรอบ 14 (core ≤ +40/−4 · onboarding.ts ≤ +115/−10) · ORACLE-EDIT รอบ 3: onboarding.ts รวม ≤ +75/−8 (มติรอบ 10/11) · รอบ 4: ≤ +100/−10 (มติรอบ 13)
];
/** ไฟล์ของผู้เขียนข้อสอบ/ผู้คุม (ไม่นับเป็นการแตะของ builder) */
const ORACLE_FILES = new Set<string>([...T19_ORACLE, "scripts/qc-trips-t1.9b.mts", "scripts/trips-lane-t19.mts"]);
/** §3.5 testid ตายตัว */
const TESTIDS_FIXED = ["trips-setup", "trips-setup-skip", "trips-setup-steps", "trips-setup-type-confirm", "trips-setup-owner-only", "trips-setup-form",
  "trips-setup-f-title", "trips-setup-f-adult", "trips-setup-f-child", "trips-setup-f-capacity", "trips-setup-f-start", "trips-setup-f-end", "trips-setup-f-rule", "trips-setup-f-from",
  "trips-setup-photos", "trips-setup-import", "trips-setup-defaults", "trips-setup-license", "trips-setup-next", "trips-setup-back", "trips-setup-partial", "trips-setup-resume",
  "trips-setup-pending-product", "trips-setup-has-products", "trips-setup-missing-perm", "trips-setup-receiver", "trips-setup-promptpay", "trips-setup-line", "trips-setup-link",
  "trips-setup-copy", "trips-setup-qr", "trips-setup-open", "trips-setup-contact", "trips-setup-preview-btn", "trips-setup-preview", "trips-setup-todo", "trips-setup-done",
  "trips-setup-open-product"]; // ORACLE-EDIT รอบ 2 (มติรอบ 8 V2): ชื่อทริปที่จะถูกเปิดขาย
/** §3.5 testid แบบมีตัวแปร (ลงท้ายด้วยค่า) */
const TESTID_PATTERNS = ["trips-setup-step-", "trips-setup-type-", "trips-setup-type-change-", "trips-setup-f-weekday-", "trips-setup-default-", "trips-setup-todo-"];
const PRODUCT_SETUP_ID = "trips-product-setup";
const TYPES = ["DIVE_SHOP", "DAY_TOUR", "LIVEABOARD", "ATTRACTION"];
const TODO_KEYS = ["photos", "line", "embed", "agent", "staff", "import", "promptpay", "contact", "messages", "infant"];
const DEFAULT_ROW_KEYS = ["trips.pax.childAgeBand", "trips.sell.holdMinutes", "trips.sell.cutoff", "trips.sell.minToDepart", "trips.pay.depositPct", "trips.cancel.ladder", "trips.cancel.shopCancelOptions",
  "trips.pax.fields", "trips.waiver.requiredFor", "trips.tax.invoiceOnEachPayment", "trips.msg.enabled", "trips.general.customerLocales"];
const PART_STAGES = ["PRODUCT", "OPTION", "PRICE_ADULT", "PRICE_CHILD", "SCHEDULE", "MATERIALIZE", "CONTACT", "PUBLISH", "BOOKING_SWITCH"];
/** §5 + P11: คำต้องห้ามในข้อความของใบนี้ */
const FORBIDDEN_WORDS = /อัตโนมัติ|automatic|การันตี|guarantee|การจองทดสอบ|ทดสอบการจอง|test[- ]booking|\/b\/|LIFF|คืนเงินภายใน|refund(?:ed)? within|วันทำการ|business days/i;
/** §5 คีย์ที่ต้องมี (ใต้ trips.setup) — "a|b" = รูปใดรูปหนึ่ง (ใบให้ทั้งค่าและคีย์ย่อยกับชื่อเดียวกัน · JSON ทำไม่ได้ — ดู wo-notes) */
const REQ_KEYS = [
  "title", "chip", "skip", "step.1", "step.2", "step.3", "step.4", "step.of",
  "type.selected", "type.soon", "type.change", "type.default", "type.ownerOnly", "type.confirm", "type.confirmTitle", "type.keepProduct", "type.conflict", "liveaboard.later",
  "product.title", "product.fill5", "f.title", "f.adult", "f.adultInc", "f.adultEx", "f.child", "f.childPct", "f.capacity", "f.time", "f.days", "f.daily", "f.weekly", "f.from", "f.horizon",
  "created", "defaults.title", "defaults.editable", "defaults.default", "defaults.differs", "defaults.hidden", "defaults.msgOff", "license.title", "license.body",
  "next.2", "next.3", "next.4", "next.done", "back", "skipStep", "partial.title", "partial.done", "partial.missing", "resume", "hasProducts", "addNew", "missingPerm",
  "pay.title", "pay.direct", "pay.allSystems", "pay.exists", "pay.number", "pay.name", "pay.save", "line.unit", "line.tenant", "line.none", "line.note", "line.open",
  "link.title", "link.copy", "link.copied", "link.open", "link.allUnits", "link.slugHint", "open.btn", "open.noReceiver", "open.noDeparture", "open.noPerm", "open.done", "open.doneConfirm",
  "contact.title", "contact.phone", "contact.line", "contact.public", "preview.btn", "preview.title", "preview.note", "preview.real", "preview.shopConfirms", "preview.none",
  "next3.card", "next4.card", "after.card", "todo.title", "todo.soon", ...TODO_KEYS.map((k) => `todo.${k}`), ...PART_STAGES.map((s) => `part.${s}`),
];
/** คีย์ที่ใบให้เป็นทั้งค่าและมีคีย์ย่อย: ฐาน → คีย์ย่อย */
const REQ_WITH_SUB: [string, string[]][] = [["photos", ["hint", "first"]], ["import", ["hint"]], ["pending", []], ...TYPES.map((k) => [`type.${k}`, ["hint"]] as [string, string[]])];

// ═══════════════ pg + ร้านชั่วคราว ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => {
  for (let i = 0; ; i++) {
    try { return (await pool.query<T>(sql, params)).rows; } catch (e) { if (i < 2 && /P1001|ECONNRESET|terminat|timeout/i.test(errMsg(e))) { await new Promise((r) => setTimeout(r, 1500)); continue; } throw e; }
  }
};
type ColRow = { column_name: string; data_type: string; udt_name: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string) => { if (!colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, udt_name, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [t])); return colCache.get(t) ?? []; };
async function insertRow(table: string, vals: Rec): Promise<string> {
  const c0 = await cols(table); if (!c0.length) throw new AssertFail(`ยังไม่มีตาราง ${table}`);
  const v: Rec = { ...vals }; const names = new Set(c0.map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of c0) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    if (t === "text" || t.startsWith("character")) { v[c.column_name] = `qc${hex(4)}`; continue; }
    if (t === "USER-DEFINED") { v[c.column_name] = (await q<{ l: string }>(`SELECT e.enumlabel AS l FROM pg_enum e JOIN pg_type ty ON ty.oid = e.enumtypid WHERE ty.typname = $1 ORDER BY e.enumsortorder LIMIT 1`, [c.udt_name]))[0]?.l ?? null; continue; }
    v[c.column_name] = ["integer", "bigint", "numeric", "double precision", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? "2027-01-01 00:00:00" : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  await q(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => v[k]));
  return String(v.id ?? "");
}
let TENANT_TABLES: { t: string; upd: boolean }[] = [];
async function loadTenantTables() {
  TENANT_TABLES = await q<{ t: string; upd: boolean }>(`SELECT c.table_name AS t, EXISTS (SELECT 1 FROM information_schema.columns u WHERE u.table_schema = c.table_schema AND u.table_name = c.table_name AND u.column_name = 'updatedAt') AS upd
    FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema
    WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE' ORDER BY c.table_name`);
}
/** ลายนิ้วมือของทุกตารางที่มี tenantId (จำนวนแถว + updatedAt ล่าสุด) + ตัวนับรอบ + ลำดับเลขจอง (แบบ qc-trips-t1.9) */
async function fingerprint(tids: string[]): Promise<Record<string, string>> {
  if (!TENANT_TABLES.length) await loadTenantTables();
  const parts = TENANT_TABLES.map((x) => `SELECT '${x.t}' AS t, count(*)::text || '|' || coalesce(${x.upd ? `max("updatedAt")::text` : "''"}, '') AS v FROM "${x.t}" WHERE "tenantId" = ANY($1::text[])`);
  const out: Record<string, string> = {};
  for (let i = 0; i < parts.length; i += 60) for (const r of await q<{ t: string; v: string }>(parts.slice(i, i + 60).join(" UNION ALL "), [tids])) out[r.t] = r.v;
  const dep = await q<{ v: string }>(`SELECT coalesce(sum(sold)::text, '') || '|' || coalesce(sum(held)::text, '') || '|' || coalesce(sum(reserved)::text, '') || '|' || coalesce(sum(version)::text, '') AS v FROM "TripDeparture" WHERE "tenantId" = ANY($1::text[])`, [tids]);
  out["#departureCounters"] = dep[0]?.v ?? "";
  try { const sc = await q<{ v: string }>(`SELECT coalesce(sum(seq)::text, '') AS v FROM "SellCounter" WHERE "tenantId" = ANY($1::text[])`, [tids]); out["#sellCounter"] = sc[0]?.v ?? ""; } catch { /* ไม่มีตาราง */ }
  return out;
}
const fpDiff = (a: Record<string, string>, b: Record<string, string>) => Object.keys({ ...a, ...b }).filter((k) => a[k] !== b[k] && k !== "Session").map((k) => `${k}: ${a[k]} → ${b[k]}`);
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
  if (!TENANT_TABLES.length) await loadTenantTables();
  let pending = TENANT_TABLES.map((x) => x.t).filter((t) => t !== "Tenant");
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
let exitCode = 1;

// ═══════════════ ข้อความ (messages) ═══════════════
const flat = (o: unknown, pre = "", out: Record<string, string> = {}): Record<string, string> => { const r = asRec(o); if (!r) return out; for (const [k, v] of Object.entries(r)) { if (typeof v === "string") out[pre + k] = v; else flat(v, `${pre}${k}.`, out); } return out; };
const json = (rel: string): Rec => asRec((() => { try { return JSON.parse(read(rel)); } catch { return null; } })()) ?? {};
const TH = json(MSG_TH), EN = json(MSG_EN);
const FTH = flat(TH), FEN = flat(EN);
const COMMON_TH = json("src/messages/th/common.json"), COMMON_EN = json("src/messages/en/common.json");
const hasSetupMsgs = () => Object.keys(FTH).some((k) => k.startsWith("setup."));
/** ค่าของคีย์ฐาน: รับ "base" เป็นค่า หรือ base.label|title|text|name|cta (ใบให้ทั้งค่าและคีย์ย่อยชื่อเดียวกัน) */
const baseKeyOf = (f: Record<string, string>, base: string): string | null => [base, `${base}.label`, `${base}.title`, `${base}.text`, `${base}.name`, `${base}.cta`].find((k) => typeof f[k] === "string") ?? null;
const subKeyOf = (f: Record<string, string>, base: string, sub: string): string | null => {
  const last = base.split(".").pop() ?? base; const parent = base.slice(0, base.length - last.length);
  return [`${base}.${sub}`, `${base}${sub[0]!.toUpperCase()}${sub.slice(1)}`, `${parent}${sub}.${last}`].find((k) => typeof f[k] === "string") ?? null;
};
const tpl = (lang: "th" | "en", k: string, vars: Rec = {}) => String((lang === "th" ? FTH : FEN)[k] ?? `∅${k}`).replace(/\{(\w+)\}/g, (m, v: string) => (v in vars ? String(vars[v]) : m));
const head = (s: string) => s.split("{")[0]?.trim() ?? "";
/** คีย์ใต้ setup.* ที่ค่าไทยมีวลีนี้ (P11 ไม่ให้ชื่อคีย์) */
const keysByPhrase = (re: RegExp, pre = "setup."): string[] => Object.keys(FTH).filter((k) => k.startsWith(pre) && re.test(FTH[k] ?? ""));

// ═══════════════ HTML ═══════════════
const unent = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/&nbsp;|\u00a0/g, " ").replace(/\s+/g, " ").trim();
const decode = (s: string) => s.replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const byTestid = (html: string, id: string): string => {
  const i = html.indexOf(`data-testid="${id}"`); if (i < 0) return "";
  const st0 = html.lastIndexOf("<", i); const tag = /^<(\w+)/.exec(html.slice(st0))?.[1] ?? "div";
  if (/^(input|img|br|hr|meta|link)$/.test(tag)) return html.slice(st0, html.indexOf(">", i) + 1);
  let depth = 0; const re = new RegExp(`<(/?)${tag}\\b[^>]*?(/?)>`, "g"); re.lastIndex = st0;
  for (let m = re.exec(html); m; m = re.exec(html)) { if (m[2]) continue; depth += m[1] ? -1 : 1; if (depth === 0) return html.slice(st0, m.index + m[0].length); }
  return html.slice(st0);
};
const has = (html: string, id: string) => html.includes(`data-testid="${id}"`);
const attrOf = (frag: string, name: string): string | null => { const m = new RegExp(`^<\\w+\\b[^>]*\\s${name}="([^"]*)"`).exec(frag); return m ? decode(m[1] ?? "") : null; };
/** ปุ่ม/ลิงก์ถูกปิด: ตัวรากมี disabled/aria-disabled="true" · หรือรากไม่ใช่ปุ่มแต่ปุ่มข้างในทุกตัวถูกปิด (≥ 1 ตัว) */
const isDisabled = (frag: string): boolean => {
  if (/^<\w+\b[^>]*\s(disabled(=""|\s|>|\/)|aria-disabled="true")/.test(frag)) return true;
  if (/^<(button|a)\b/.test(frag)) return false;
  const bs = [...frag.matchAll(/<button\b[^>]*>/g)].map((m) => m[0]);
  return bs.length > 0 && bs.every((b) => /\s(disabled(=""|\s|>|\/)|aria-disabled="true")/.test(b));
};
const hrefsOf = (frag: string): string[] => [...frag.matchAll(/<a\b[^>]*\shref="([^"]*)"/g)].map((m) => decode(m[1] ?? ""));
const inputsIn = (frag: string): string[] => [...frag.matchAll(/<(input|textarea|select)\b[^>]*>/g)].map((m) => m[0]).filter((x) => !/type="hidden"/.test(x));
const testidsWithPrefix = (html: string, pre: string): string[] => [...html.matchAll(new RegExp(`data-testid="(${pre.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[^"]*)"`, "g"))].map((m) => m[1] ?? "");

// ═══════════════ ซอร์สจอ ═══════════════
const walk = (dir: string): string[] => { const abs = join(ROOT, dir); if (!existsSync(abs)) return []; const out: string[] = []; for (const n of readdirSync(abs)) { const p = join(dir, n); if (statSync(join(ROOT, p)).isDirectory()) out.push(...walk(p)); else if (/\.(tsx?|mts)$/.test(n)) out.push(p); } return out; };
const uiSrc = () => [...walk("src/components/trips"), ...walk("src/app/app/u/[unitSlug]/trips")].map((f) => read(f)).join("\n");
const testidInSrc = (src: string, id: string) => new RegExp(`data-testid=\\{?["'\`]${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["'\`]`).test(src) || src.includes(`"${id}"`) || src.includes(`'${id}'`);
const patternInSrc = (src: string, p: string) => src.includes(`\`${p}\${`) || src.includes(`"${p}" +`) || src.includes(`'${p}' +`) || new RegExp(`["'\`]${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[A-Za-z0-9_.]`).test(src);

try {
  try { const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id); if (stale.length) await cleanupTenants(stale); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const ONB = await tryImport("@/lib/modules/trips/onboarding");
  const OCORE = await tryImport("@/lib/modules/trips/onboarding-core");
  const OACT = await tryImport("@/lib/modules/trips/onboarding-actions");
  const SETI = await tryImport("@/lib/core/settings");
  const DBI = await tryImport("@/lib/core/db");
  const PERM = await tryImport("@/lib/core/permissions");
  const ENVM = await tryImport("@/lib/env");
  const HASH = await tryImport("@/lib/core/hash");
  const prisma = asRec(DBI.mod?.prisma) as Any;
  const fnOf = (m: { mod: Rec | null }, n: string): AnyFn | null => (typeof m.mod?.[n] === "function" ? (m.mod[n] as AnyFn) : null);
  const svc = async (n: string, ctx: Rec, input: Rec, opts?: Rec): Promise<Rec> => {
    const f = fnOf(ONB, n); if (!f) throw new AssertFail(`ไม่มีบริการ ${n} (${ONB.err.slice(0, 80)})`);
    try { return asRec(await f(ctx, input, opts)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; }
  };
  const SETUP_CODES: string[] = Array.isArray(OCORE.mod?.SETUP_ERROR_CODES) ? (OCORE.mod!.SETUP_ERROR_CODES as string[]) : [];

  // ── ฟิกซ์เจอร์ ──
  const tK = rid("tk"), tR = rid("tr");
  const SHOP_SLUG: Record<string, string> = { [tK]: `${SLUG}${STAMP}-k`, [tR]: `${SLUG}${STAMP}-r` };
  const SHOP_NAME: Record<string, string> = { [tK]: "ร้านดำน้ำกะตะ ทดสอบ", [tR]: "ร้านมีบัญชี ทดสอบ" };
  const U: Record<string, { id: string; slug: string; tenant: string; name: string }> = {};
  const USR: Record<string, { id: string; tenant: string; role: string; perms: Rec }> = {};
  const PROD: Record<string, { id: string; opt: string; adult: string; slug: string; title: string }> = {};
  const USER_DATA: string[] = []; // ข้อมูลผู้ใช้ (ชื่อร้าน/หน่วย/ทริป/บัญชี) — ตัดออกก่อนตรวจอักษรไทยในจอภาษาอังกฤษ
  let setupErr = "";
  const MSG_A: string[] = Array.isArray((await tryImport("@/lib/modules/trips/notify-core")).mod?.TRIPS_MSG_KINDS_A) ? [...((await tryImport("@/lib/modules/trips/notify-core")).mod!.TRIPS_MSG_KINDS_A as string[])] : []; // ORACLE-EDIT รอบ 2 (W3)
  let MSG_OUTSIDE = "";
  const actorOf = (role: string, userId: string) => ({ role, unitAccess: ["*"], permissions: {}, userId });
  const applyCore = async (tenant: string, unit: string, owner: string, key: string, domain = "trips") => {
    const f = fnOf(SETI, "applyTemplate"); ok(f, "ไม่มี applyTemplate");
    const r = asRec(await (f as AnyFn)(actorOf("OWNER", owner), { tenantId: tenant }, { unitId: unit, domain, templateKey: key, overwrite: "KEEP_CUSTOM" })) ?? {};
    ok(r.ok === true, `applyTemplate ${domain} ${key}: ${fmt(r)}`);
  };
  const mkUser = async (tenant: string, key: string, role: string, perms: Rec = {}) => {
    const u = rid(`u${key}`);
    await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${key}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${key}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    USR[key] = { id: u, tenant, role, perms }; USER_DATA.push(`ผู้ทดสอบ ${key}`); return u;
  };
  const mkUnit = async (tenant: string, key: string, name: string) => {
    const id = rid(`n${key}`), slug = `${SLUG}${key.toLowerCase()}-${STAMP}`;
    await insertRow("BusinessUnit", { id, tenantId: tenant, type: "TRIPS", status: "ACTIVE", name, slug, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    U[key] = { id, slug, tenant, name }; USER_DATA.push(name); return id;
  };
  const mkProd = async (key: string, unitKey: string, o: { status?: string; withPrice?: boolean; created?: Date; title?: Rec } = {}) => { // ORACLE-EDIT รอบ 2: + title (W2 ทริปไม่มีชื่อไทย)
    const u = U[unitKey]!; const id = rid(`p${key}`), opt = rid(`o${key}`), slug = `t19bqc-${key.toLowerCase()}-${STAMP}`, title = `ทริปทดสอบ ${key}`;
    const status = o.status ?? "ACTIVE";
    await insertRow("TripProduct", { id, tenantId: u.tenant, unitId: u.id, slug, productType: "TOUR", sourceKind: "OWN", status, title: JSON.stringify(o.title ?? { th: title, en: `Test ${key}` }),
      body: JSON.stringify({}), currency: "THB", deepDive: false, crossBorder: false, publishedAt: status === "ACTIVE" ? new Date(RNOW.getTime() - 30 * DAY) : null, createdAt: o.created ?? new Date(), updatedAt: new Date() });
    await insertRow("TripOption", { id: opt, tenantId: u.tenant, unitId: u.id, productId: id, name: JSON.stringify({ th: "รอบปกติ", en: "Standard" }), durationMin: 510, sortOrder: 1, active: true, updatedAt: new Date() });
    const adult = await insertRow("TripPaxType", { id: rid("pt"), tenantId: u.tenant, unitId: u.id, productId: id, code: "ADULT", label: JSON.stringify({ th: "ผู้ใหญ่", en: "Adult" }), ageMin: 12, ageMax: null, countsCapacity: true, active: true, sortOrder: 1, updatedAt: new Date() });
    await insertRow("TripPaxType", { id: rid("pt"), tenantId: u.tenant, unitId: u.id, productId: id, code: "CHILD", label: JSON.stringify({ th: "เด็ก", en: "Child" }), ageMin: 4, ageMax: 11, countsCapacity: true, active: true, sortOrder: 2, updatedAt: new Date() });
    if (o.withPrice !== false) await insertRow("TripPrice", { id: rid("pr"), tenantId: u.tenant, unitId: u.id, productId: id, optionId: null, paxTypeId: adult, cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: 350_000, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PROD[key] = { id, opt, adult, slug, title }; USER_DATA.push(title); return PROD[key]!;
  };
  const mkSchedule = async (key: string, unitKey: string) => {
    const p = PROD[key]!, u = U[unitKey]!;
    return insertRow("TripSchedule", { id: rid("sc"), tenantId: u.tenant, unitId: u.id, productId: p.id, optionId: p.opt, rule: JSON.stringify({ kind: "DAILY" }), exceptions: JSON.stringify([]), departTimeMin: 480, capacity: 20, minPax: null, resourceIds: [], dateFrom: TOMORROW, dateTo: null, updatedAt: new Date() });
  };
  const mkDep = async (key: string, unitKey: string, ymd: string) => {
    const p = PROD[key]!, u = U[unitKey]!; const s = BKK(ymd, "08:00");
    return insertRow("TripDeparture", { id: rid("d"), tenantId: u.tenant, unitId: u.id, productId: p.id, optionId: p.opt, scheduleId: null, localDate: ymd, startsAt: s, endsAt: new Date(s.getTime() + 510 * 60_000),
      status: "OPEN", capacity: 20, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: new Date(s.getTime() - 14 * HOUR), version: 0, updatedAt: new Date() });
  };
  try {
    if (!prisma) throw new AssertFail(`ไม่มี prisma (${DBI.err})`);
    await loadTenantTables();
    for (const t of [tK, tR]) { await insertRow("Tenant", { id: t, name: SHOP_NAME[t], slug: SHOP_SLUG[t], status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(t); USER_DATA.push(SHOP_NAME[t]!); }
    await mkUser(tK, "owner", "OWNER"); await mkUser(tK, "manager", "MANAGER");
    await mkUser(tK, "noprice", "STAFF", { "trips.product.view": true, "trips.product.edit": true, "trips.departure.edit": true });
    await mkUser(tK, "view", "STAFF", { "trips.product.view": true });
    await mkUser(tK, "none", "STAFF", {});
    await mkUser(tR, "rowner", "OWNER");
    // ร้าน K (ไม่มีผู้รับเงิน · ไม่มีระบบแชท): empty = ว่าง ไม่มีโปรไฟล์ · main = DIVE_SHOP ว่าง · pend = ทริปค้าง (ไม่มีกฎ/รอบ) · full = ทริปครบ ACTIVE · arch = มีแต่ ARCHIVED · prev = DRAFT ครบ + รอบอนาคต (ลองเป็นลูกค้า)
    for (const [k, n] of [["empty", "หน่วยว่าง กะตะ"], ["main", "หน่วยกะตะ"], ["pend", "หน่วยทริปค้าง"], ["full", "หน่วยมีทริป"], ["arch", "หน่วยเก็บแล้ว"], ["prev", "หน่วยลองเป็นลูกค้า"]] as const) await mkUnit(tK, k, n);
    // ร้าน R (มีพร้อมเพย์ระดับร้าน): rmain = ว่าง · other = DRAFT ครบ (เก่า) + ACTIVE อื่นไม่มีราคา ⇒ otherActiveProducts 1 · rone = DRAFT ครบตัวเดียว ⇒ 0
    for (const [k, n] of [["rmain", "หน่วยมีบัญชี"], ["other", "หน่วยหลายทริป"], ["rone", "หน่วยทริปเดียว"]] as const) await mkUnit(tR, k, n);
    for (const k of ["main", "pend", "full", "prev"]) await applyCore(tK, U[k]!.id, USR.owner!.id, "DIVE_SHOP");
    for (const k of ["rmain", "other", "rone"]) await applyCore(tR, U[k]!.id, USR.rowner!.id, "DIVE_SHOP");
    await mkProd("PEND", "pend", { status: "DRAFT" });
    await mkProd("FULL", "full"); await mkSchedule("FULL", "full"); await mkDep("FULL", "full", ymdAdd(TODAY, 4));
    await mkProd("ARC", "arch", { status: "ARCHIVED" });
    await mkProd("PREV", "prev", { status: "DRAFT" }); for (const n of [3, 4, 5]) await mkDep("PREV", "prev", ymdAdd(TODAY, n));
    await mkProd("OTH1", "other", { status: "DRAFT", created: new Date(RNOW.getTime() - 2 * DAY) }); for (const n of [3, 4]) await mkDep("OTH1", "other", ymdAdd(TODAY, n));
    await mkProd("OTH2", "other", { status: "ACTIVE", withPrice: false, created: new Date(RNOW.getTime() - DAY) });
    await mkProd("RONE", "rone", { status: "DRAFT" }); await mkDep("RONE", "rone", ymdAdd(TODAY, 3));
    await insertRow("PaymentProfile", { id: rid("pp"), tenantId: tR, promptpayId: "0812345678", displayName: "บัญชีร้าน ทดสอบ", updatedAt: new Date() }); USER_DATA.push("บัญชีร้าน ทดสอบ");
    // ORACLE-EDIT รอบ 1 (มติรอบ 6 T3 · ข้อค้นพบ 4): t3 = DIVE_SHOP · ทริปค้างมีราคาฐาน (T3P) + ทริปค้างไม่มีราคา (T3N) · t3c = DIVE_SHOP + ราคาเด็กตั้งต้น (T28) = null ชั้นหน่วย · ทริปค้างมีราคา (T3C)
    for (const [k, n] of [["t3", "หน่วยทำต่อราคา"], ["t3c", "หน่วยไม่มีราคาเด็กตั้งต้น"]] as const) { await mkUnit(tK, k, n); await applyCore(tK, U[k]!.id, USR.owner!.id, "DIVE_SHOP"); }
    await mkProd("T3P", "t3", { status: "DRAFT" }); await mkProd("T3N", "t3", { status: "DRAFT", withPrice: false }); await mkProd("T3C", "t3c", { status: "DRAFT" });
    await pool.query(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = 'trips.pax.childPricePct' AND scope = 'UNIT' AND "scopeId" = $2`, [tK, U.t3c!.id]);
    await insertRow("SettingValue", { id: rid("sv"), tenantId: tK, key: "trips.pax.childPricePct", scope: "UNIT", scopeId: U.t3c!.id, value: "null", effectiveFrom: new Date("1970-01-01T00:00:00Z"), updatedAt: new Date() });
    // ═══ ORACLE-EDIT รอบ 2 (ผู้เขียนข้อสอบ · มติรอบ 7 U2 · รอบ 8 V1–V12 · รอบ 9 W1–W3 · V9): หน่วยของข้อใหม่ ═══
    //   ร้าน K: v1 (ว่าง ไม่มีโปรไฟล์ · V1 ขั้น 1→2) · u2pd/u2nd/u2pn/u2nn (U2 W1: มีราคา/ไม่มีราคา × มี/ไม่มีราคาเด็กตั้งต้น) · v5 (มีกฎรอบ ไม่มีราคา) · w2 (ทริปไม่มีชื่อไทย) · w2t (มีชื่อไทย)
    //           lb (แม่แบบ LIVEABOARD) · w3a (msg: เปิดเฉพาะชนิดนอกชุด A) · w3b (confirmation + ชนิดนอกชุด A)
    //   ร้าน R: rdone (ร้านครบ: ACTIVE + เปิดจองออนไลน์ ⇒ หน้าเสร็จ · V9) · rsc (ทริปร่างครบ + ร้านยืนยันเอง · V1 ขั้น 4 · V2)
    const svSet = async (tenant: string, unit: string, key: string, value: unknown) => {
      await pool.query(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = $2 AND scope = 'UNIT' AND "scopeId" = $3`, [tenant, key, unit]);
      await insertRow("SettingValue", { id: rid("sv"), tenantId: tenant, key, scope: "UNIT", scopeId: unit, value: JSON.stringify(value), effectiveFrom: new Date("1970-01-01T00:00:00Z"), updatedAt: new Date() });
    };
    await mkUnit(tK, "v1", "หน่วยตรึงขั้น");
    for (const [k, n, tpl0] of [["u2pd", "หน่วยมีราคามีเด็ก", "DIVE_SHOP"], ["u2nd", "หน่วยไม่มีราคามีเด็ก", "DIVE_SHOP"], ["u2pn", "หน่วยมีราคาไม่มีเด็ก", "DIVE_SHOP"], ["u2nn", "หน่วยไม่มีราคาไม่มีเด็ก", "DIVE_SHOP"], ["v5", "หน่วยมีกฎรอบ", "DIVE_SHOP"],
      ["w2", "หน่วยไม่มีชื่อไทย", "DIVE_SHOP"], ["w2t", "หน่วยมีชื่อไทย", "DIVE_SHOP"], ["lb", "หน่วยเรือ", "LIVEABOARD"], ["w3a", "หน่วยข้อความนอกชุด", "DIVE_SHOP"], ["w3b", "หน่วยข้อความในชุด", "DIVE_SHOP"]] as const) { await mkUnit(tK, k, n); await applyCore(tK, U[k]!.id, USR.owner!.id, tpl0); }
    for (const k of ["u2pn", "u2nn"]) await svSet(tK, U[k]!.id, "trips.pax.childPricePct", null);
    await mkProd("U2PD", "u2pd", { status: "DRAFT" }); await mkProd("U2ND", "u2nd", { status: "DRAFT", withPrice: false }); await mkProd("U2PN", "u2pn", { status: "DRAFT" }); await mkProd("U2NN", "u2nn", { status: "DRAFT", withPrice: false });
    await mkProd("V5", "v5", { status: "DRAFT", withPrice: false }); await mkSchedule("V5", "v5");
    await mkProd("W2N", "w2", { status: "DRAFT", title: { en: "English only W2" } }); USER_DATA.push("English only W2");
    await mkProd("W2T", "w2t", { status: "DRAFT", title: { th: "ชื่อเดิม W2T", en: "Old W2T" } }); USER_DATA.push("ชื่อเดิม W2T");
    const msgDef = asRec((fnOf(SETI, "getDef") as AnyFn | null)?.("trips.msg.enabled")); const msgBase = asRec(asRec(msgDef?.defaults)?.DIVE_SHOP) ?? asRec(asRec(msgDef?.defaults)?._fallback) ?? {};
    const allOff = Object.fromEntries(Object.keys(msgBase).map((k) => [k, false]));
    MSG_OUTSIDE = Object.keys(msgBase).find((k) => !MSG_A.includes(k)) ?? "";
    await svSet(tK, U.w3a!.id, "trips.msg.enabled", { ...allOff, [MSG_OUTSIDE]: true });
    await svSet(tK, U.w3b!.id, "trips.msg.enabled", { ...allOff, confirmation: true, [MSG_OUTSIDE]: true });
    for (const [k, n] of [["rdone", "หน่วยร้านครบ"], ["rsc", "หน่วยร้านยืนยันเอง"]] as const) { await mkUnit(tR, k, n); await applyCore(tR, U[k]!.id, USR.rowner!.id, "DIVE_SHOP"); }
    await mkProd("RDONE", "rdone"); await mkSchedule("RDONE", "rdone"); await mkDep("RDONE", "rdone", ymdAdd(TODAY, 4)); await svSet(tR, U.rdone!.id, "trips.public.bookingEnabled", true);
    await mkProd("RSC", "rsc", { status: "DRAFT" }); await mkDep("RSC", "rsc", ymdAdd(TODAY, 4)); await svSet(tR, U.rsc!.id, "trips.sell.confirmMode", "SHOP_CONFIRMS");
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needFx = () => ok(!setupErr && U.main && USR.owner, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`);
  const CTX = (user: string) => ({ tenantId: USR[user]!.tenant, actorUserId: USR[user]!.id });
  const vmOf = async (user: string, unitKey: string): Promise<Rec> => { const r = await svc("loadSetupVM", CTX(user), { unitId: U[unitKey]!.id }); ok(r.ok === true, `loadSetupVM ${unitKey} (${user}): ${fmt(r)}`); return asRec(r.vm) ?? {}; };

  // ── เครื่องเรนเดอร์ / ขอบเขตคำขอของ Next (แบบ qc-trips-w1.4b2) ──
  const req = createRequire(import.meta.url);
  let renderErr = "";
  const RX = (() => { try { return { intl: req("next-intl") as Rec, arc: req("next/dist/shared/lib/app-router-context.shared-runtime.js") as Rec, hcc: req("next/dist/shared/lib/hooks-client-context.shared-runtime.js") as Rec, react: req("react") as Rec, rds: req("react-dom/server") as Rec }; } catch (e) { renderErr = errMsg(e); return null; } })();
  const wrap = (el: unknown, locale: "th" | "en", path = "/", search = ""): string => {
    const ce = RX?.react.createElement as AnyFn; const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
    const messages = { ...(locale === "th" ? COMMON_TH : COMMON_EN), trips: locale === "th" ? TH : EN };
    const intl = ce(RX?.intl.NextIntlClientProvider, { locale, messages, timeZone: "Asia/Bangkok", onError: () => undefined }, el);
    const sp = ce(asRec(RX?.hcc.SearchParamsContext)?.Provider, { value: new URLSearchParams(search) }, ce(asRec(RX?.hcc.PathnameContext)?.Provider, { value: path }, intl));
    return String((RX?.rds.renderToStaticMarkup as AnyFn)(ce(asRec(RX?.arc.AppRouterContext)?.Provider, { value: router }, sp)));
  };
  const render = (comp: unknown, props: Rec, locale: "th" | "en" = "th"): string => {
    ok(RX, `เรนเดอร์ไม่ได้ (${renderErr})`); ok(typeof comp === "function", "ไม่มีคอมโพเนนต์");
    return wrap((RX?.react.createElement as AnyFn)(comp, props), locale);
  };
  const nWork = (await tryImport("next/dist/server/app-render/work-async-storage.external.js")).mod;
  const nUnit = (await tryImport("next/dist/server/app-render/work-unit-async-storage.external.js")).mod;
  const nCookies = (await tryImport("next/dist/server/web/spec-extension/cookies.js")).mod;
  const SESSION_COOKIE = asRec(ENVM.mod)?.secureCookies === false ? "shark_session" : "__Host-shark_session";
  const cookieOf: Record<string, string> = {};
  const sessionCookie = async (user: string): Promise<string> => {
    needFx();
    if (!cookieOf[user]) {
      const token = `t19bqc${randomBytes(24).toString("hex")}`; const sha = HASH.mod?.sha256 as AnyFn | undefined; ok(typeof sha === "function", "ไม่มี sha256");
      await insertRow("Session", { id: rid("ss"), userId: USR[user]!.id, tokenHash: String((sha as AnyFn)(token)), idleExpiresAt: new Date(Date.now() + DAY), expiresAt: new Date(Date.now() + DAY), createdAt: new Date() });
      cookieOf[user] = `${SESSION_COOKIE}=${token}; shark_tenant=${USR[user]!.tenant}`;
    }
    return cookieOf[user] as string;
  };
  const inRequest = async (path: string, search: string, phase: "action" | "render", hdrs: Record<string, string>, g: () => unknown): Promise<unknown> => {
    ok(asRec(nWork?.workAsyncStorage) && asRec(nUnit?.workUnitAsyncStorage) && typeof nCookies?.RequestCookies === "function", "ตั้งขอบเขตคำขอของ Next ไม่ได้ (โมดูลภายในของ next หาย)");
    const reqq = new Request(`http://qc.local${path}${search}`, { headers: { "user-agent": "qc-t19b", ...hdrs } });
    const jar = new (nCookies?.RequestCookies as new (h: Headers) => unknown)(reqq.headers);
    const workStore = { route: path, page: `${path}/page`, forceStatic: false, dynamicShouldError: false, isStaticGeneration: false, fallbackRouteParams: null, incrementalCache: {}, pendingRevalidatedTags: [] };
    const unitStore = { type: "request", phase, implicitTags: [], cookies: jar, mutableCookies: jar, userspaceMutableCookies: jar, headers: reqq.headers, draftMode: undefined, rootParams: {}, url: { pathname: path, search } };
    const run = (s: Rec | null, store: unknown, h: () => unknown) => (s?.run as (st1: unknown, h1: () => unknown) => unknown).call(s, store, h);
    return run(asRec(nWork?.workAsyncStorage), workStore, () => run(asRec(nUnit?.workUnitAsyncStorage), unitStore, g));
  };
  const runAction = async (name: string, user: string, unitKey: string, input: Rec): Promise<Rec> => {
    const f = fnOf(OACT, name); ok(f, `ไม่มี action ${name} (${OACT.err.slice(0, 80)})`);
    const cookie = await sessionCookie(user); const u = U[unitKey]!;
    try { return asRec(await inRequest(`/app/u/${u.slug}/trips/setup`, "", "action", { cookie }, () => (f as AnyFn)(u.slug, input))) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e), digest: String(asRec(e)?.digest ?? "") }; }
  };
  type PageOut = { html: string; err: string; digest: string };
  const PAGES: Record<string, { mod: Rec | null; err: string }> = {};
  const pageMod = async (rel: string) => { if (!PAGES[rel]) PAGES[rel] = existsSync(join(ROOT, rel)) ? await tryImport(`@/${rel.slice(4).replace(/\.tsx$/, "")}`) : { mod: null, err: `ไม่มีไฟล์ ${rel}` }; return PAGES[rel]!; };
  const RENDERED: { tag: string; html: string; locale: "th" | "en" }[] = [];
  const TF = await tryImport("@/components/trips/TripsForbidden");
  /** ORACLE-EDIT T1.9b-harness (11 ธ.ค. 2569 · แบบ resolveAsyncEls ของ qc-trips-t1.6): T1.10d (6de8d3208 · r2 64c9b969a) ส่ง <ImportEntry> (async server component · getTranslations)
   *  เป็น prop importEntry ของ ProductsScreen — RSC จริงรอได้ แต่ renderToStaticMarkup (sync) ของตัวช่วยไม่ได้ ⇒ "A component suspended while responding to synchronous input"
   *  แก้ค่า async server component ในต้นไม้ (รวม element ใน props) ก่อนเรนเดอร์ ภายในคำขอเดียวกัน · next-intl/server นอก RSC ⇒ เครื่องหมาย data-qc-async-server · ข้อผิดอื่นโยนต่อ (PC-7 ตรวจ) */
  const resolveAsyncEls = async (node: unknown, depth = 0): Promise<unknown> => {
    const Rc = RX?.react; if (!Rc || depth > 60) return node;
    if (Array.isArray(node)) return Promise.all(node.map((n) => resolveAsyncEls(n, depth + 1)));
    if (!(Rc.isValidElement as AnyFn)(node)) return node;
    const e = node as { type: unknown; props: Rec };
    if (typeof e.type === "function" && (e.type as AnyFn).constructor?.name === "AsyncFunction") {
      try { return await resolveAsyncEls(await (e.type as AnyFn)(e.props ?? {}), depth + 1); }
      catch (x) { if (!/not supported in Client Components/.test(errMsg(x))) throw x; return (Rc.createElement as AnyFn)("span", { "data-qc-async-server": String((e.type as AnyFn).name || "anonymous") }); }
    }
    let changed = false; const np: Rec = {};
    for (const [k, v] of Object.entries(e.props ?? {})) if (Array.isArray(v) || (Rc.isValidElement as AnyFn)(v)) { np[k] = await resolveAsyncEls(v, depth + 1); changed = true; }
    return changed ? (Rc.cloneElement as AnyFn)(node, np) : node;
  };
  const renderPage = async (rel: string, sub: string, user: string, unitKey: string, sp: Record<string, string> = {}, locale: "th" | "en" = "th"): Promise<PageOut> => {
    const PG = await pageMod(rel); ok(typeof PG.mod?.default === "function", `${NB}: โหลดหน้า ${rel} ไม่ได้ (${PG.err.slice(0, 100)})`); ok(RX, `เรนเดอร์ไม่ได้ (${renderErr})`);
    const u = U[unitKey]!; const path = `/app/u/${u.slug}${sub}`; const search = Object.keys(sp).length ? `?${new URLSearchParams(sp)}` : "";
    const cookie = `${await sessionCookie(user)}${locale === "en" ? "; LOCALE=en" : ""}`;
    let el: unknown;
    // ORACLE-EDIT T1.9b-harness: แก้ค่า async server component ในต้นไม้ก่อนเรนเดอร์ (TripsForbidden ที่หน้าคืนตรง ๆ คงใช้เครื่องหมายเดิมด้านล่าง)
    try { el = await inRequest(path, search, "render", { cookie, "accept-language": locale }, async () => { const raw = await (PG.mod?.default as AnyFn)({ params: Promise.resolve({ unitSlug: u.slug }), searchParams: Promise.resolve(sp) }); return TF.mod?.default && asRec(raw)?.type === TF.mod.default ? raw : resolveAsyncEls(raw); }); }
    catch (e) { return { html: "", err: errMsg(e), digest: String(asRec(e)?.digest ?? "") }; }
    let html = "";
    // TripsForbidden เป็น async server component (getTranslations) — renderToStaticMarkup เรนเดอร์ไม่ได้ ("A component suspended") ⇒ หน้าคืน <TripsForbidden /> ตรง ๆ = ใส่เครื่องหมายแทน (ผลรันรอบ 0 ครั้งที่ 2: PC-2 พัง)
    if (TF.mod?.default && asRec(el)?.type === TF.mod.default) html = `<section data-testid="trips-forbidden" data-qc="synthetic"></section>`;
    else try { html = wrap(el, locale, path, search); } catch (e) { return { html: "", err: `เรนเดอร์ล้ม: ${errMsg(e)}`, digest: String(asRec(e)?.digest ?? "") }; }
    RENDERED.push({ tag: `${rel.split("/").slice(-2).join("/")}${search} ${user}@${unitKey} ${locale}`, html, locale });
    return { html, err: "", digest: "" };
  };
  const setupPage = async (user: string, unitKey: string, step: string | null, locale: "th" | "en" = "th"): Promise<string> => {
    const r = await renderPage(PAGE, "/trips/setup", user, unitKey, step ? { step } : {}, locale);
    ok(!r.err, `หน้า setup throw (${user}@${unitKey} step=${step}): ${r.err.slice(0, 120)} ${r.digest}`); return r.html;
  };
  const productsPage = async (user: string, unitKey: string, sp: Record<string, string> = {}, locale: "th" | "en" = "th"): Promise<string> => {
    const r = await renderPage(PROD_PAGE, "/trips/products", user, unitKey, sp, locale);
    ok(!r.err, `หน้าสินค้า throw (${user}@${unitKey}): ${r.err.slice(0, 120)} ${r.digest}`); return r.html;
  };
  const pageBuilt = () => (existsSync(join(ROOT, PAGE)) ? null : `ไม่มีไฟล์ ${PAGE}`);
  // ORACLE-EDIT รอบ 2 (V1 V9): ขั้นปัจจุบันจาก vm.steps (ขั้นแรกที่ไม่ DONE/DEFAULTED · ครบ = done — §3.1) · ปลายทาง redirect จาก digest NEXT_REDIRECT (แบบ NV-2)
  const currentOf = (steps: Rec[]): string => String(steps.find((x) => x.state !== "DONE" && x.state !== "DEFAULTED")?.key ?? "done");
  const redirectOf = (r: PageOut): string => (/NEXT_REDIRECT/.test(r.digest) ? (r.digest.split(";")[2] ?? "") : `ไม่ redirect (err="${r.err.slice(0, 60)}" html=${r.html.length})`);
  const permLabel = (k: string): string => { const f = fnOf(PERM, "permissionLabel"); return f ? String(f(k)) : k; };

  // ═══════════════ PC ตัวควบคุม ═══════════════
  console.log("\n── PC: ตัวควบคุม ──");
  await st("PC-1", "[db] ฟิกซ์เจอร์: 2 ร้านชั่วคราว · หน่วย TRIPS 24 (ORACLE-EDIT รอบ 1: + t3 t3c · รอบ 2: + 13) · โปรไฟล์ DIVE_SHOP ด้วย applyTemplate เดิม · ร้าน K ไม่มี PaymentProfile/ระบบแชท · ร้าน R มีพร้อมเพย์ 0812345678", async () => {
    needFx();
    eq((await q(`SELECT 1 FROM "PaymentProfile" WHERE "tenantId" = $1`, [tK])).length, 0, "PaymentProfile ร้าน K");
    eq((await q(`SELECT 1 FROM "AppSystem" WHERE "tenantId" = $1`, [tK])).length, 0, "ระบบแชทร้าน K");
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "BusinessUnit" WHERE "tenantId" = ANY($1::text[]) AND type = 'TRIPS'`, [[tK, tR]]))[0]?.n, 24, "หน่วย (ORACLE-EDIT รอบ 2: + 13 หน่วยของ U2 V1–V12 W1–W3)");
    eq((await q(`SELECT 1 FROM "SettingProfile" WHERE "unitId" = $1`, [U.empty!.id])).length, 0, "หน่วยว่างไม่มีโปรไฟล์");
  });
  await st("PC-2", "[page] เครื่องเรนเดอร์หน้า (ตัวควบคุม · หน้าเดิม T1.1): หน้าสินค้าของหน่วยว่าง (เจ้าของ) มี trips-product-empty · ผู้ไม่มีสิทธิ์ trips ⇒ trips-forbidden", async () => {
    needFx();
    ok(has(await productsPage("owner", "empty"), "trips-product-empty"), "หน้าสินค้าว่างไม่มี trips-product-empty");
    ok(has(await productsPage("none", "empty"), "trips-forbidden"), "ผู้ไม่มีสิทธิ์ไม่เห็น trips-forbidden");
  });
  await st("PC-7", "[page] ORACLE-EDIT T1.9b-harness ตัวควบคุมตัวเรนเดอร์ใหม่: (ก) async component ที่โยนข้อผิดจริง ⇒ ล้ม (ไม่กลืน) (ข) คอมโพเนนต์ sync ที่โยนตอนเรนเดอร์ ⇒ ล้ม (ค) async ที่คืนเนื้อ ⇒ HTML มีเนื้อ (ง) หน้าสินค้าจริงของเจ้าของ (มีสิทธิ์นำเข้า) มีเครื่องหมาย ImportEntry = ส่วน async ที่ทำให้แดง", async () => {
    needFx(); ok(RX, renderErr); const Rc = RX!.react; const h = Rc.createElement as AnyFn;
    const Boom = async function QcBoomAsync() { throw new Error("qc-boom-async"); };
    const BoomSync = function QcBoomSync(): never { throw new Error("qc-boom-sync"); };
    const Fine = async function QcFineAsync() { return h("div", { "data-qc": "fine" }, "ok"); };
    const tryRender = async (el: unknown): Promise<string> => { try { return wrap(await resolveAsyncEls(el), "th"); } catch (e) { return `ERR:${errMsg(e)}`; } };
    const a = await tryRender(h("section", null, h(Boom))), b = await tryRender(h("section", null, h(BoomSync))), c = await tryRender(h("section", null, h(Fine)));
    const real = await productsPage("owner", "empty");
    eq([/qc-boom-async/.test(a), /qc-boom-sync/.test(b), /data-qc="fine"/.test(c), /data-qc-async-server="ImportEntry"/.test(real)], [true, true, true, true], "ตัวเรนเดอร์");
  });
  await st("PC-3", "[action] เครื่องเรียก action (ตัวควบคุม · T1.9a): previewSetupBookingAction โดยผู้ไม่มีสิทธิ์ trips ⇒ FORBIDDEN · loadSetupVM ของหน่วย main (เจ้าของ) ⇒ ok steps 4 ขั้น", async () => {
    needFx();
    const r = await runAction("previewSetupBookingAction", "none", "prev", { productId: PROD.PREV!.id }); ok(r.ok === false && r.code === "FORBIDDEN", `none: ${fmt(r)}`);
    eq(asArr((await vmOf("owner", "main")).steps).length, 4, "steps");
  });
  await st("PC-4", "[db] ลายนิ้วมือ + ตัวนับ SQL (ตัวควบคุมของ AC/PV): เพิ่ม/ลบแถว Party ⇒ เห็น · อ่าน ⇒ ไม่มีคำสั่งเขียน · เขียน ⇒ จับได้", async () => {
    needFx();
    const f0 = await fingerprint([tK]); eq(fpDiff(f0, await fingerprint([tK])), [], "ไม่แตะ");
    const pid = await insertRow("Party", { id: rid("py"), tenantId: tK, kind: "PERSON", name: "คิวซี", updatedAt: new Date() });
    ok(fpDiff(f0, await fingerprint([tK])).some((x) => x.startsWith("Party:")), "ไม่เห็นแถวใหม่"); await q(`DELETE FROM "Party" WHERE id = $1`, [pid]);
    const a = await capture(() => prisma.tenant.findFirst({ where: { id: tK }, select: { id: true } })); ok(a.sql.length >= 1 && writesOf(a.sql).length === 0, `อ่าน: ${fmt(a.sql)}`);
    const b = await capture(() => prisma.tenant.update({ where: { id: tK }, data: { name: SHOP_NAME[tK] } })); ok(writesOf(b.sql).length >= 1, `เขียน: ${fmt(b.sql)}`);
  });
  await st("PC-5", "[pure] ตัวตรวจข้อความ (ตัวควบคุมของ TX): ICU ผิดรูป ⇒ จับได้ · plural ถูก ⇒ ผ่าน · ตัวจับอักษรไทย/คำต้องห้ามทำงาน", () => {
    const ct = RX?.intl.createTranslator as AnyFn | undefined; ok(typeof ct === "function", "ไม่มี createTranslator");
    const errs: string[] = []; const t = ct!({ locale: "en", messages: { a: { good: "{n, plural, one {# trip} other {# trips}}", bad: "{n, plural, one {x}" } }, namespace: "a", onError: (e: Any) => errs.push(String(e?.code)) }) as AnyFn;
    eq(t("good", { n: 2 }), "2 trips", "plural"); t("bad", { n: 1 }); ok(errs.length === 1, `ICU ผิดรูปไม่ถูกจับ: ${fmt(errs)}`);
    ok(THAI.test("ทริป") && !THAI.test("Trip"), "THAI"); ok(FORBIDDEN_WORDS.test("ลบเองอัตโนมัติ") && FORBIDDEN_WORDS.test("Test booking") && FORBIDDEN_WORDS.test("shark.in.th/b/x") && !FORBIDDEN_WORDS.test("/book/kata"), "FORBIDDEN_WORDS");
  });

  // ═══════════════ S ขอบเขต · งบ · กติกา ═══════════════
  console.log("\n── S: ขอบเขตไฟล์ §2 รอบ b (เทียบ merge-base กับ session/trips) ──");
  const tip = git(["rev-parse", "--verify", "-q", "session/trips"]).trim();
  const BASE = git(["merge-base", "HEAD", "session/trips"]).trim() || tip;
  const same = (f: string) => !!tip && git(["diff", "--name-only", tip, "--", lit(f)]).trim() === "" && git(["ls-files", "--others", "--exclude-standard", "--", lit(f)]).trim() === "" && git(["ls-files", "--", lit(f)]).trim() !== "";
  const SCOPE_PATHS = ["prisma", "src", "next.config.ts", "scripts"];
  /** ไฟล์ที่ต่างจาก from (ไม่กรอง) — ใช้ทั้งข้อจริงและตัวควบคุม */
  const rawChanged = (from: string, withUntracked: boolean): string[] => [...new Set([...git(["diff", "--name-only", from, "--", ...SCOPE_PATHS]).split("\n"),
    ...(withUntracked ? git(["ls-files", "--others", "--exclude-standard", "--", ...SCOPE_PATHS]).split("\n") : [])].filter(Boolean))];
  const changedFiles = () => rawChanged(BASE, true).filter((f) => !ORACLE_FILES.has(f) && !same(f) && !fromMainMerge(ROOT, f) && !changedOnlyByMainMerge(ROOT, BASE, f) && !fromT18Lane(ROOT, f) && !fromW14b2Lane(ROOT, f));
  const ALLOWED = new Set(B_FILES.map(([f]) => f));
  const scopeBad = (files: string[]) => files.filter((f) => !ALLOWED.has(f));
  const budgetBad = (f: string, add: number, del: number) => { const r = B_FILES.find(([x]) => x === f); return !r || add > r[2] || del > r[1]; };
  const numstat = (f: string): [number, number] => {
    const ns = git(["diff", "--numstat", BASE, "--", lit(f)]).trim().split(/\s+/);
    if (ns[0]) return [Number(ns[0]), Number(ns[1] || 0)];
    return existsSync(join(ROOT, f)) && git(["ls-files", "--", lit(f)]).trim() === "" ? [read(f).split("\n").length, 0] : [0, 0];
  };
  await st("S-1", `ℹ️ scope: [code] ไฟล์ที่แตะ ⊆ ตาราง §2 รอบ b + งบต่อไฟล์ (เทียบ merge-base ${BASE.slice(0, 9)} · ไม่นับไฟล์ที่ตรงกับ session/trips · มาจาก main · เลน T1.8/W1.4b2 · ไฟล์ข้อสอบ) · ตัวควบคุม: ชุดไฟล์จริงจาก git ที่มีไฟล์นอกตาราง ⇒ แดง`, () => scopeInfo("S-1", () => {
    ok(BASE, "ไม่มี session/trips");
    // ตัวควบคุม (1) ตัวจัดกลุ่ม: นอกตาราง/เกินงบ ⇒ แดง · ในงบ ⇒ เขียว
    eq(scopeBad([PS, "src/lib/modules/trips/products.ts", "src/app/app/u/[unitSlug]/trips/layout.tsx"]), ["src/lib/modules/trips/products.ts", "src/app/app/u/[unitSlug]/trips/layout.tsx"], "ตัวควบคุม scopeBad");
    eq([budgetBad(PS, 7, 0), budgetBad(PS, 6, 1), budgetBad(PS, 6, 0), budgetBad(PARTS, 322, 0), budgetBad(PARTS, 321, 0), budgetBad(TRIPS_INDEX, 10, 2)], [true, true, false, true, false, false], "ตัวควบคุม budgetBad"); // ORACLE-EDIT รอบ 4: Parts +270
    // ORACLE-EDIT รอบ 2 (มติรอบ 8 + 9): ขอบงบใหม่ — เกินหนึ่งบรรทัด ⇒ แดง · พอดี ⇒ เขียว · บริการ trips อื่นยังนอกตาราง
    // ORACLE-EDIT รอบ 4 (มติรอบ 12–13): ขอบ onboarding.ts +100/−10 · ข้อความ +290 · จอ +300
    // ORACLE-EDIT รอบ 5 (มติรอบ 14): ขอบ core +40/−4 · onboarding.ts +115/−10
    // ORACLE-EDIT รอบ 6 (มติรอบ 15): core +50/−4 · onboarding.ts +135/−12 · ข้อความ +298 · จอ +345 · หน้า +125
    eq([budgetBad(SVC_CORE, 51, 0), budgetBad(SVC_CORE, 50, 5), budgetBad(SVC_CORE, 50, 4), budgetBad(SVC_MAIN, 136, 0), budgetBad(SVC_MAIN, 135, 13), budgetBad(SVC_MAIN, 135, 12), budgetBad(MSG_TH, 301, 0), budgetBad(MSG_EN, 300, 0), budgetBad(MSG_EN, 300, 1),
      budgetBad(SVC_LABELS, 41, 0), budgetBad(SVC_LABELS, 40, 1), budgetBad(SVC_LABELS, 40, 0), budgetBad(PAGE, 132, 0), budgetBad(PAGE, 131, 0), ...[WIZ, ...STEP_FILES].flatMap((f) => [budgetBad(f, 352, 0), budgetBad(f, 351, 0)])],
      [true, true, false, true, true, false, true, false, true, true, true, false, true, false, ...[WIZ, ...STEP_FILES].flatMap(() => [true, false])], "ตัวควบคุมงบรอบ 8 + 9");
    eq(scopeBad(["src/lib/modules/trips/onboarding-actions.ts", "src/lib/modules/trips/prices.ts", SVC_MAIN, SVC_LABELS, "src/lib/modules/trips/onboarding-labels2.ts", "src/components/trips/setup-labels.ts"]), ["src/lib/modules/trips/onboarding-actions.ts", "src/lib/modules/trips/prices.ts", "src/lib/modules/trips/onboarding-labels2.ts", "src/components/trips/setup-labels.ts"], "ตัวควบคุม scopeBad บริการ (รอบ 2: ไฟล์ใหม่ที่อนุญาตมีไฟล์เดียว)");
    // ตัวควบคุม (2) เส้น git จริง: จากก่อน T1.9a (พ่อของ commit แรกที่มี onboarding.ts) ⇒ เห็น onboarding.ts ⇒ scopeBad แดง
    // ORACLE-EDIT รอบ 1: onboarding.ts อยู่ในตารางแล้ว (ข้อยกเว้น R1+T3) ⇒ ตัวควบคุมใช้ onboarding-actions.ts (ไฟล์รอบ a เท่านั้น)
    const firstA = git(["log", "--format=%H", "--diff-filter=A", tip || "HEAD", "--", "src/lib/modules/trips/onboarding-actions.ts"]).trim().split("\n").pop() ?? "";
    ok(firstA, "หา commit ที่เพิ่ม onboarding-actions.ts ไม่ได้ (ตัวควบคุม)");
    const ctl = rawChanged(`${firstA}^`, false); ok(ctl.includes("src/lib/modules/trips/onboarding-actions.ts") && scopeBad(ctl).includes("src/lib/modules/trips/onboarding-actions.ts"), `ตัวควบคุม git: ${fmt(ctl.slice(0, 5))}`);
    // ORACLE-EDIT รอบ 3 (มติรอบ 11): ไฟล์ข้อสอบที่ผู้เขียนข้อสอบแก้บนเลน (ORACLE_FILES ⊇ T19_ORACLE · รวม qc-trips-a1.4a1.mts ของ 59e3139d2) ไม่นับ —
    //   แต่ยกเว้นได้เฉพาะเมื่อทุก commit (ไม่นับ merge) ที่แตะไฟล์นั้นตั้งแต่ merge-base เป็น commit ข้อสอบ ("qc(") · ผู้สร้างแตะไฟล์ข้อสอบ ⇒ แดง
    const touchers = (f: string) => git(["log", "--no-merges", "--format=%s", `${BASE}..HEAD`, "--", lit(f)]).split("\n").filter(Boolean);
    const oracleOnly = (f: string) => touchers(f).every((x) => /^qc\(/.test(x));
    ok(ORACLE_FILES.has("scripts/qc-trips-a1.4a1.mts") && !ORACLE_FILES.has("scripts/trips-fixture.mts") && !ORACLE_FILES.has(INV), "ตัวควบคุม ORACLE_FILES");
    eq(scopeBad(["scripts/qc-trips-a1.4a1.mts", "src/lib/modules/trips/products.ts", "scripts/trips-fixture.mts"].filter((f) => !ORACLE_FILES.has(f))), ["src/lib/modules/trips/products.ts", "scripts/trips-fixture.mts"], "ตัวควบคุม: ไฟล์ไม่ใช่ข้อสอบที่ผู้สร้างแตะยังถูกจับ");
    ok(touchers(SVC_MAIN).length > 0 && !oracleOnly(SVC_MAIN) && touchers(INV).length > 0 && !oracleOnly(INV) && oracleOnly("scripts/qc-trips-a1.4a1.mts"), `ตัวควบคุม oracleOnly: ${fmt(touchers(INV).map((x) => x.slice(0, 20)))}`);
    const forged = rawChanged(BASE, false).filter((f) => ORACLE_FILES.has(f) && !same(f) && !fromMainMerge(ROOT, f) && !changedOnlyByMainMerge(ROOT, BASE, f) && !oracleOnly(f));
    ok(forged.length === 0, `ไฟล์ข้อสอบถูกแตะโดย commit ที่ไม่ใช่ข้อสอบ: ${forged.map((f) => `${f} (${touchers(f).filter((x) => !/^qc\(/.test(x)).map((x) => x.slice(0, 30)).join(" | ")})`).join(", ")}`);
    // ข้อจริง
    const ch = changedFiles(); const out = scopeBad(ch); ok(out.length === 0, `แตะไฟล์นอกขอบเขต: ${out.slice(0, 8).join(", ")}`);
    const over = ch.map((f) => { const [a, d] = numstat(f); return budgetBad(f, a, d) ? `${f} +${a}/−${d}` : ""; }).filter(Boolean); ok(over.length === 0, `เกินงบ: ${over.join(" · ")}`);
    INFO.push(`S-1 ไฟล์รอบ b ที่แตะ: ${ch.join(", ") || "ยังไม่มี"}`);
    // ORACLE-EDIT รอบ 6 (มติรอบ 15): ผลรวมบรรทัดที่เพิ่มในไฟล์จอตัวช่วย (หน้า · Wizard · Step* · Parts) ตั้งแต่ commit มติรอบ 15 (ad4464abd) ≤ 45 · ตัวควบคุม: 46 ⇒ แดง · 45 ⇒ เขียว
    const R15 = "ad4464abd"; const r9CapOk = (n: number) => Number.isFinite(n) && n <= 51; eq([r9CapOk(52), r9CapOk(51)], [false, true], "ตัวควบคุมเพดานรวม r9+r10 (รอบ 7: 45 + 6)");
    const r15Full = git(["rev-parse", "--verify", `${R15}^{commit}`]).trim(); ok(r15Full && git(["merge-base", r15Full, "HEAD"]).trim() === r15Full, `ไม่มี commit มติรอบ 15 ${R15} ในประวัติ HEAD`);
    const r9Add = NEW_UI.map((f) => Number(git(["diff", "--numstat", R15, "HEAD", "--", lit(f)]).trim().split(/\s+/)[0] || 0)).reduce((a, b) => a + b, 0);
    INFO.push(`S-1 ส่วนเพิ่มจอตัวช่วยตั้งแต่มติรอบ 15: +${r9Add} (≤ 51)`); ok(r9CapOk(r9Add), `จอตัวช่วยเพิ่ม +${r9Add} ตั้งแต่ ${R15} (เพดานรวม 45 + 6)`);
  }));
  /** ProductsScreen: เพิ่มอย่างเดียว · ทุกบรรทัดที่เพิ่มอยู่ในกล่องว่าง (ตั้งแต่ list.items.length === 0 ถึง ") : (") หรือเป็นการประกาศ/รับ prop canSetup · ปุ่มอยู่ในกล่อง */
  const psSpotIssues = (lines: string[], added: Set<number>, deleted: number): string[] => {
    const iss: string[] = []; if (deleted > 0) iss.push(`ลบ ${deleted} บรรทัด`);
    const start = lines.findIndex((l) => /list\.items\.length\s*===\s*0\s*\?/.test(l)); const end = start < 0 ? -1 : lines.findIndex((l, i) => i > start && /^\s*\)\s*:\s*\(/.test(l));
    if (start < 0 || end < 0) return [...iss, "หากล่องว่าง (list.items.length === 0 ? … ) : () ไม่เจอ"];
    for (const n of added) { const l = lines[n - 1] ?? ""; if (!(n > start + 1 && n <= end + 1) && !/canSetup/.test(l)) iss.push(`บรรทัด ${n} อยู่นอกกล่องว่าง: ${l.trim().slice(0, 60)}`); }
    if (![...added].some((n) => n > start + 1 && n <= end + 1 && /trips-product-setup/.test(lines[n - 1] ?? ""))) iss.push("ไม่มีปุ่ม trips-product-setup ในกล่องว่าง");
    return iss;
  };
  await st("S-2", "[code] ProductsScreen.tsx แตะเฉพาะจุดที่ใบอนุญาต (M-1): เพิ่มอย่างเดียว ≤ 6 บรรทัด · ทุกบรรทัดอยู่ในกล่องว่าง หรือเป็น prop canSetup · ปุ่ม trips-product-setup อยู่ในกล่อง · ตัวควบคุม: บรรทัดนอกกล่อง ⇒ แดง", async () => {
    // ตัวควบคุมบนซอร์สปัจจุบัน
    const lines = read(PS).split("\n"); const s0 = lines.findIndex((l) => /list\.items\.length\s*===\s*0\s*\?/.test(l)); ok(s0 >= 0, "หากล่องว่างในซอร์สไม่เจอ (ตัวควบคุม)");
    ok(psSpotIssues(lines, new Set([3]), 0).some((x) => x.includes("นอกกล่อง")) && psSpotIssues(lines, new Set([s0 + 2]), 1).some((x) => x.includes("ลบ")), "ตัวควบคุม psSpotIssues ไม่แดง");
    // ล้างข้อขอบเขต 8 ธ.ค. 2569 — ด่าน = สภาพปัจจุบัน: ปุ่ม trips-product-setup อยู่ในกล่องว่าง (list.items.length === 0 ? … ) : () และ ProductsScreen รับ prop canSetup
    const e0 = lines.findIndex((l, i) => i > s0 && /^\s*\)\s*:\s*\(/.test(l)); ok(e0 > s0, "หาปลายกล่องว่างในซอร์สไม่เจอ");
    ok(lines.slice(s0 + 1, e0 + 1).some((l) => /trips-product-setup/.test(l)), `${NB}: ไม่มีปุ่ม trips-product-setup ในกล่องว่างของ ProductsScreen.tsx`);
    ok(/\bcanSetup\b/.test(stripComments(read(PS))), "ProductsScreen.tsx ไม่มี prop canSetup");
    // "แตะเฉพาะจุด · เพิ่มอย่างเดียว ≤ 6 บรรทัด เทียบ merge-base" ขึ้นกับ diff ⇒ ข้อมูล
    await scopeInfo("S-2", () => {
    const d = git(["diff", "-U0", BASE, "--", lit(PS)]);
    ok(d.trim(), `${NB}: ProductsScreen.tsx ยังไม่ถูกแตะ (ต้องมีปุ่ม trips-product-setup)`);
    const added = new Set<number>(); let deleted = 0;
    for (const m of d.matchAll(/^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)) { const dl = m[1] === undefined ? 1 : Number(m[1]); deleted += dl; const s = Number(m[2]); const n = m[3] === undefined ? 1 : Number(m[3]); for (let i = 0; i < n; i++) added.add(s + i); }
    ok(added.size <= 6, `เพิ่ม ${added.size} บรรทัด (≤ 6)`);
    const iss = psSpotIssues(lines, added, deleted); ok(iss.length === 0, iss.join(" · "));
    });
  });
  await st("S-3", "ℹ️ scope: [code] ตัวช่วยเลน trips-lane-t19: T19B_FILES = ตาราง B_FILES ของข้อสอบนี้ · ตัวควบคุมของตัวช่วยผ่าน (ปฏิเสธนอกตาราง/เกินงบ ทั้งรอบ a และ b) · T19_ORACLE มีข้อสอบนี้", () => scopeInfo("S-3", () => {
    eq(T19B_FILES.map((x) => [...x]), B_FILES, "งบในตัวช่วยเลน"); ok(t19ControlOk(ROOT), "ตัวควบคุมตัวช่วยเลน T1.9"); ok(T19_ORACLE.includes("scripts/qc-trips-t1.9b.mts"), "T19_ORACLE");
    ok(!t19bBudgetOk(PS, 7, 0) && t19bBudgetOk(PS, 6, 0) && !t19bBudgetOk(SVC_LABELS, 41, 0) && t19bBudgetOk(SVC_LABELS, 40, 0), "t19bBudgetOk");
  }));
  await st("S-4", "ℹ️ scope: [code] ห้ามแตะ (§2): prisma/ · src/lib/core/ · components/settings/ · systems.ts · actions/systems.ts · payment/ · modules/chat/ · platform/ · app/book/ · บริการ trips ทั้งโมดูล (รวม onboarding*.ts · TRIPS_NAV · defs) · trips/layout.tsx · ฟิกซ์เจอร์/seed", () => scopeInfo("S-4", () => {
    const re = [/^prisma\//, /^src\/lib\/core\//, /^src\/components\/settings\//, /^src\/lib\/systems\.ts$/, /^src\/lib\/actions\/systems\.ts$/, /^src\/lib\/payment\//, /^src\/lib\/modules\/chat\//, /^src\/lib\/platform\//, /^src\/app\/book\//,
      /^src\/lib\/modules\/trips\//, /^src\/app\/app\/u\/\[unitSlug\]\/trips\/layout\.tsx$/, /^scripts\/(trips-fixture|seed-trips-qc)\.mts$/];
    eq([re.some((x) => x.test("src/lib/modules/trips/onboarding.ts")), re.some((x) => x.test(PS))], [true, false], "ตัวควบคุมตัวจับ");
    // ORACLE-EDIT รอบ 1 (มติรอบ 5 R1 + รอบ 6 T3): onboarding-core.ts / onboarding.ts ได้รับยกเว้นเฉพาะเมื่ออยู่ในงบ — เกินงบ/ไฟล์บริการอื่น ⇒ แดง
    // ORACLE-EDIT รอบ 2 (มติรอบ 8 + 9): งบ +30/−4 · +62/−6 · + ไฟล์ใหม่ onboarding-labels.ts ≤ +40 (V11 · บริสุทธิ์ — ตรวจที่ V11)
    const svcExempt = (f: string, a: number, d: number) => (f === SVC_CORE || f === SVC_MAIN || f === SVC_LABELS) && !budgetBad(f, a, d);
    // ORACLE-EDIT รอบ 3 (มติรอบ 10/11): onboarding.ts ≤ +75/−8 · รอบ 4 (มติรอบ 13): ≤ +100/−10 — +101/−0 · +100/−11 ⇒ ไม่ยกเว้น
    // ORACLE-EDIT รอบ 5 (มติรอบ 14): onboarding.ts ≤ +115/−10 · core ≤ +40/−4 — +116/−0 · +115/−11 · +40/−5 ⇒ ไม่ยกเว้น
    // ORACLE-EDIT รอบ 6 (มติรอบ 15): onboarding.ts ≤ +135/−12 · core ≤ +50/−4
    eq([svcExempt(SVC_MAIN, 135, 12), svcExempt(SVC_MAIN, 136, 0), svcExempt(SVC_MAIN, 135, 13), svcExempt(SVC_CORE, 50, 5), svcExempt(SVC_LABELS, 40, 0), svcExempt(SVC_LABELS, 41, 0), svcExempt("src/lib/modules/trips/onboarding-actions.ts", 1, 0), svcExempt("src/lib/modules/trips/prices.ts", 0, 0), svcExempt(SVC_CORE, 51, 0), svcExempt(SVC_CORE, 50, 4)],
      [true, false, false, false, true, false, false, false, false, true], "ตัวควบคุมข้อยกเว้น R1+T3 · รอบ 8 + 9 + 10");
    const hit = changedFiles().filter((f) => re.some((x) => x.test(f)) && !svcExempt(f, ...numstat(f))); ok(hit.length === 0, `แตะ: ${hit.slice(0, 6).map((f) => `${f} +${numstat(f).join("/−")}`).join(", ")}`);
  }));

  // ═══════════════ SC กติกาโค้ดของไฟล์จอใหม่ ═══════════════
  await group("SC", "กติกาโค้ดของไฟล์จอใหม่ (§1.2 M-3 · §2 · X-6 X-14 · §5)", () => { const miss = NEW_UI.filter((f) => !existsSync(join(ROOT, f))); return miss.length ? `ไม่มีไฟล์ ${miss.join(", ")}` : null; }, async () => {
    const src = (f: string) => stripComments(read(f));
    await st("SC-1", "[code] คอมโพเนนต์/หน้าไม่ลากฐานข้อมูล: ไม่ import @/lib/core/db · @prisma/client · facade @/lib/modules/trips หรือบริการ onboarding.ts (ค่า) ในคอมโพเนนต์ — คอมโพเนนต์เรียก onboarding-actions เท่านั้น (import type ได้)", () => {
      const bad: string[] = [];
      for (const f of [...NEW_UI, PS]) for (const m of read(f).matchAll(/^\s*import\s+(type\s+)?[^;]*?from\s*["']([^"']+)["']/gm)) {
        if (m[1]) continue; const s = m[2] ?? "";
        if (/^@\/lib\/core\/db|^@prisma\/client$/.test(s) || (f !== PAGE && /^@\/lib\/modules\/trips(\/index|\/onboarding)?$/.test(s))) bad.push(`${f} → ${s}`); // facade/บริการ (ค่า) ลาก db — กติกาเดียวกับ t1.1 S-7
      }
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("SC-2", "[code] หน้า setup/page.tsx: requireUnit + loadSetupVM (บริการ T1.9a) · ไม่เรียก next-intl/server · ไม่ใช้ raw prisma", () => {
      const s = src(PAGE); ok(/requireUnit\(/.test(s), "ไม่เรียก requireUnit"); ok(/loadSetupVM\(/.test(s), "ไม่เรียก loadSetupVM"); ok(!/next-intl\/server/.test(s), "ใช้ next-intl/server (ข้อสอบเรนเดอร์ไม่ได้ · หน้า trips อื่นไม่ใช้)"); ok(!/\bprisma\./.test(s), "raw prisma");
    });
    await st("SC-3", "[code] token ของคำขอ (M-3): SetupWizard ใช้ sessionStorage คีย์ trips-setup-token:<unitId> ห่อ try · ไม่มี applySetupTypeAction ในขั้น 2 (X-14 กดการ์ด = ลิงก์ ?step=1&pick=)", () => {
      const all = NEW_UI.map(src).join("\n");
      ok(/trips-setup-token:/.test(all) && /sessionStorage/.test(all), "ไม่มีคีย์ sessionStorage trips-setup-token:");
      ok(/try\s*\{[^}]*sessionStorage/.test(all), "การอ่าน/เขียน sessionStorage ไม่ห่อ try");
      ok(!/applySetupTypeAction/.test(src(C + "SetupStepProduct.tsx")), "ขั้น 2 เรียก applySetupTypeAction เอง"); ok(/pick=/.test(all), "ไม่มีลิงก์ ?step=1&pick=");
    });
    await st("SC-4", "[code] ไม่มีข้อความตายตัวต้องห้ามในซอร์สจอใหม่ (/b/ · อัตโนมัติ · การจองทดสอบ · ผู้ช่วย AI · LIFF) และไม่มีอักษรไทยตายตัวในคอมโพเนนต์ (ทุกข้อความผ่าน messages)", () => {
      const bad = NEW_UI.filter((f) => FORBIDDEN_WORDS.test(src(f)) || /ผู้ช่วย AI|AI assistant/i.test(src(f))); ok(bad.length === 0, `มีคำต้องห้าม: ${bad.join(", ")}`);
      const thai = NEW_UI.filter((f) => f !== PAGE && THAI.test(src(f).replace(/import[^;]+;/g, ""))); ok(thai.length === 0, `มีอักษรไทยตายตัว: ${thai.join(", ")}`);
    });
  });

  // ═══════════════ TX ข้อความ ═══════════════
  await group("TX", "ข้อความ trips.setup.* th/en (§5 · P11 · ICU · คำต้องห้าม)", () => (hasSetupMsgs() ? null : "ยังไม่มีคีย์ setup.* ใน src/messages/th/trips.json"), async () => {
    const setupKeys = (f: Record<string, string>) => Object.keys(f).filter((k) => k.startsWith("setup.") || k.startsWith("products.setupCta")).sort();
    await st("TX-1", "[code] คีย์ setup.* + products.setupCta* ของ th = en", () => { const a = setupKeys(FTH), b = setupKeys(FEN); eq(a.filter((k) => !b.includes(k)), [], "มีใน th ไม่มีใน en"); eq(b.filter((k) => !a.includes(k)), [], "มีใน en ไม่มีใน th"); });
    await st("TX-2", `[code] คีย์ตาม §5 ครบ (${REQ_KEYS.length} + ${REQ_WITH_SUB.length} ฐานที่มีคีย์ย่อย + err.<รหัส> ทุกตัวของ SETUP_ERROR_CODES + products.setupCta.label/.hint) · R3 รูป .label เท่านั้น`, () => {
      // ORACLE-EDIT รอบ 1 (มติรอบ 5 R3): คีย์ที่เป็นทั้งค่าและมีคีย์ย่อย ⇒ รูปเดียว `<ฐาน>.label` + `<ฐาน>.<ย่อย>` (ไม่รับ .title/.text/.name/.cta/baseHint/hint.<x>) · ไม่มีคีย์ย่อย ⇒ ค่าที่ฐานตรง ๆ
      const r3Miss = (lang: Record<string, string>): string[] => {
        const m: string[] = [];
        for (const [b, subs] of REQ_WITH_SUB) { const k = `setup.${b}`; if (subs.length ? typeof lang[`${k}.label`] !== "string" : typeof lang[k] !== "string") m.push(subs.length ? `${k}.label` : k); for (const s of subs) if (typeof lang[`${k}.${s}`] !== "string") m.push(`${k}.${s}`); }
        for (const k of ["products.setupCta.label", "products.setupCta.hint"]) if (typeof lang[k] !== "string") m.push(k);
        return m;
      };
      // ตัวควบคุม R3: ทุกคีย์ครบแต่ photos ใช้ .title + photosHint ⇒ แดง 2 คีย์
      const fake: Record<string, string> = { ...FTH, "setup.photos.title": "x", "setup.photosHint": "y" }; delete fake["setup.photos.label"]; delete fake["setup.photos.hint"];
      eq(r3Miss(fake).sort(), ["setup.photos.hint", "setup.photos.label"], "ตัวควบคุม R3");
      const miss: string[] = [];
      for (const lang of [FTH, FEN]) {
        for (const k of REQ_KEYS) if (typeof lang[`setup.${k}`] !== "string") miss.push(`setup.${k}`);
        miss.push(...r3Miss(lang));
        ok(SETUP_CODES.length >= 19, `อ่าน SETUP_ERROR_CODES ไม่ได้ (${OCORE.err.slice(0, 60)})`); for (const c of SETUP_CODES) if (typeof lang[`setup.err.${c}`] !== "string") miss.push(`setup.err.${c}`);
      }
      ok(miss.length === 0, `ขาด ${[...new Set(miss)].length}: ${[...new Set(miss)].slice(0, 14).join(", ")}`);
    });
    await st("TX-3", "[code] ภาษาอังกฤษไม่มีอักษรไทย (setup.* + products.setupCta*) · ไม่ว่าง", () => {
      const bad = setupKeys(FEN).filter((k) => THAI.test(FEN[k] ?? "") || !(FEN[k] ?? "").trim()); ok(bad.length === 0, `${bad.length}: ${bad.slice(0, 8).join(", ")}`);
    });
    await st("TX-4", "[code] ICU ถูกรูปทั้งสองภาษา (createTranslator ของ next-intl · ใส่ค่าทุกอาร์กิวเมนต์) · พหูพจน์อังกฤษ (one/other) ใน created · hasProducts · แถบพับ \"ระบบจะตั้งให้ N ข้อ\" · คำเตือน otherActiveProducts (P11)", () => {
      const ct = RX?.intl.createTranslator as AnyFn; const errs: string[] = [];
      for (const [lang, F, M] of [["th", FTH, TH], ["en", FEN, EN]] as const) {
        const t = ct({ locale: lang, messages: { trips: M }, namespace: "trips", onError: (e: Any) => errs.push(`${lang}:${String(e?.message ?? e).slice(0, 80)}`) }) as AnyFn;
        for (const k of setupKeys(F)) { const args: Rec = {}; for (const m of (F[k] ?? "").matchAll(/\{\s*(\w+)\s*(,\s*(\w+))?/g)) { const nm = m[1]!; if (args[nm] === 2) continue; args[nm] = /^(plural|number|selectordinal)$/.test(m[3] ?? "") || /^(n|count|pct|days|min|minPax|last4)$/.test(nm) ? 2 : "X"; } try { t(k, args); } catch (e) { errs.push(`${lang}:${k}:${errMsg(e).slice(0, 60)}`); } }
      }
      ok(errs.length === 0, `ICU ผิด: ${errs.slice(0, 5).join(" · ")}`);
      const fold = keysByPhrase(/ระบบจะตั้งให้[^"]*\{\s*n/), warn = keysByPhrase(/เปิดรับจองพร้อมกัน/);
      ok(fold.length >= 1 && warn.length >= 1, `ไม่มีคีย์ P11: แถบพับ ${fmt(fold)} · คำเตือน otherActiveProducts ${fmt(warn)}`);
      const plural = (k: string) => /\{\s*\w+\s*,\s*plural\s*,[\s\S]*\bone\s*\{[\s\S]*\bother\s*\{/.test(FEN[k] ?? "");
      const bad = ["setup.created", "setup.hasProducts", ...fold, ...warn].filter((k) => !plural(k)); ok(bad.length === 0, `en ไม่ใช้ plural one/other: ${bad.join(", ")}`);
    });
    await st("TX-5", "[code] คำต้องห้ามไม่อยู่ในข้อความของใบ (§5 · §13ซ17 · P2 P9): อัตโนมัติ/automatic · การันตี/guarantee · การจองทดสอบ/test booking · /b/ · LIFF · ระยะเวลาคืนเงิน", () => {
      const bad = [...setupKeys(FTH).map((k) => [k, FTH[k]] as const), ...setupKeys(FEN).map((k) => [k, FEN[k]] as const)].filter(([, v]) => FORBIDDEN_WORDS.test(v ?? "")).map(([k, v]) => `${k}="${(v ?? "").slice(0, 40)}"`);
      ok(bad.length === 0, bad.slice(0, 6).join(" · "));
    });
    await st("TX-6", "[code] err.<รหัส> ทุกตัวมีข้อความเฉพาะ (ไม่ซ้ำ common.failed/ข้อความกลาง · ไม่ใช่ตัวรหัสเอง) · ข้อความไทยของรหัสต่างกันอย่างน้อยเท่าจำนวนรหัส − 2", () => {
      const generic = new Set([FTH["common.failed"], FTH["error.title"], FTH["errors.generic"]].filter(Boolean));
      const bad = SETUP_CODES.filter((c) => { const v = FTH[`setup.err.${c}`] ?? ""; return !v.trim() || generic.has(v) || v.includes(c); }); ok(bad.length === 0, `ข้อความกลาง/ว่าง/มีรหัสดิบ: ${bad.join(", ")}`);
      const uniq = new Set(SETUP_CODES.map((c) => FTH[`setup.err.${c}`])); ok(uniq.size >= SETUP_CODES.length - 2, `ข้อความซ้ำกันมาก (${uniq.size}/${SETUP_CODES.length})`);
    });
    await st("TX-7", "[code] P11 ข้อความใหม่ตามภาพ 14ข อยู่ใต้ setup.* (หาจากเนื้อความ · ทั้ง th/en): หัว \"ระบบจะตั้งให้จากแม่แบบ\" · \"หลังเปิดร้าน\" · \"แก้ในหน้าสินค้า\" · \"จัดการบัญชีรับเงิน\" · \"ให้เจ้าของร้านหรือผู้จัดการตั้ง\" · \"ข้ามไปก่อน\" · \"ไปตั้งพร้อมเพย์\" · \"ร้านพร้อมขายแล้ว\" · หมายเหตุใต้ตารางยกเลิก · คำเตือน otherActiveProducts", () => {
      const phrases: [string, RegExp][] = [["หัวการ์ดแม่แบบ", /ระบบจะตั้งให้จากแม่แบบ/], ["หลังเปิดร้าน", /หลังเปิดร้าน/], ["แก้ในหน้าสินค้า", /^แก้ในหน้าสินค้า/], ["จัดการบัญชีรับเงิน", /จัดการบัญชีรับเงิน/],
        ["ให้เจ้าของร้านหรือผู้จัดการตั้ง", /ให้เจ้าของร้านหรือผู้จัดการตั้ง/], ["ข้ามไปก่อน (ปุ่มรอง)", /^ข้ามไปก่อน$/], ["ไปตั้งพร้อมเพย์", /^(ไป)?ตั้งพร้อมเพย์\s*›?$/], ["ร้านพร้อมขายแล้ว", /ร้านพร้อมขายแล้ว/], ["หมายเหตุตารางยกเลิก", /ประกาศธุรกิจนำเที่ยว/], ["otherActiveProducts", /เปิดรับจองพร้อมกัน/]];
      const miss = phrases.filter(([, re]) => { const ks = keysByPhrase(re); return !ks.length || ks.every((k) => !FEN[k] || THAI.test(FEN[k] ?? "")); }).map(([n]) => n);
      ok(miss.length === 0, `ไม่พบ (หรือ en ขาด/มีไทย): ${miss.join(", ")}`);
    });
    await st("TX-8", "[code] ป้ายการ์ดค่าเริ่มต้น 12 แถว (§1.2 ตาราง · P11 \"ป้ายแถวที่ยังไม่มี 7 แถว\") มีทั้ง th/en ในไฟล์ trips.json (คีย์ใดก็ได้ · en ไม่มีไทย)", () => {
      const labels = ["ช่วงอายุเด็ก", "ถือที่ระหว่างจ่าย", "ปิดรับจอง", "ขั้นต่ำออกเดินทาง", "จ่ายตอนจอง", "ยกเลิกโดยลูกค้า", "ร้านยกเลิกรอบ", "ข้อมูลผู้เดินทาง", "เอกสารก่อนเดินทาง", "ใบเสร็จ/ใบกำกับ", "แจ้งเตือนลูกค้า", "ภาษาหน้าจอง"];
      const miss = labels.filter((l) => { const ks = Object.keys(FTH).filter((k) => (FTH[k] ?? "").trim() === l); return !ks.length || ks.every((k) => !FEN[k] || THAI.test(FEN[k] ?? "")); });
      ok(miss.length === 0, `ไม่มีป้าย (ค่าตรงตัว) หรือ en ขาด: ${miss.join(", ")}`);
    });
    await st("TX-9", "[code] ข้อความหลักตรงความหมายของใบ: pay.allSystems บอก \"ทุกระบบ\"/\"every system\" · preview.note บอกว่าเป็นตัวอย่าง (\"ตัวอย่าง\"/\"preview\") · preview.real บอก \"จองจริง\"/\"real booking\" · open.noReceiver บอกให้ตั้งพร้อมเพย์ · link.allUnits \"ทุกทริป\"", () => {
      const chk: [string, RegExp, RegExp][] = [["pay.allSystems", /ทุกระบบ/, /every system/i], ["preview.note", /ตัวอย่าง/, /preview/i], ["preview.real", /จองจริง/, /real booking/i], ["open.noReceiver", /พร้อมเพย์/, /PromptPay/], ["link.allUnits", /ทุกทริป/, /all/i]];
      const bad = chk.filter(([k, a, b]) => !a.test(FTH[`setup.${k}`] ?? "") || !b.test(FEN[`setup.${k}`] ?? "")).map(([k]) => k); ok(bad.length === 0, bad.join(", "));
    });
    // ═══ ORACLE-EDIT รอบ 1 (ผู้เขียนข้อสอบ · มติรอบ 5 R8 · รอบ 6 T4) ═══
    await st("TX-10", "[code] R8 + T4 ข้อความตรงตัว: ปุ่มข้ามขั้น \"ข้ามไปก่อน\" · STAFF ขั้น 3 \"ให้เจ้าของร้านหรือผู้จัดการตั้ง\" (ไม่ใช่ \"…ทำขั้นนี้\") · หมายเหตุใต้ตารางยกเลิกไม่มีวงเล็บตัวอย่าง (ไม่มี \"(\" · \"48\" · \"ฟรีถึง\") · แถวใบเสร็จ th/en ร้านเป็นประธาน (X-9)", () => {
      const exact = (v: string) => Object.keys(FTH).filter((k) => k.startsWith("setup.") && (FTH[k] ?? "").trim() === v);
      const bad: string[] = [];
      if (!exact("ข้ามไปก่อน").some((k) => FEN[k] && !THAI.test(FEN[k] ?? ""))) bad.push("ไม่มีคีย์ \"ข้ามไปก่อน\" (th/en)");
      if (!exact("ให้เจ้าของร้านหรือผู้จัดการตั้ง").some((k) => FEN[k] && !THAI.test(FEN[k] ?? ""))) bad.push("ไม่มีคีย์ \"ให้เจ้าของร้านหรือผู้จัดการตั้ง\" (th/en)");
      const note = exact("ตามประกาศธุรกิจนำเที่ยว · ร้านเดย์ทริปส่วนมากตั้งผ่อนกว่านี้"); if (!note.length) bad.push("หมายเหตุใต้ตารางยกเลิกไม่ตรงคำ R8");
      for (const k of keysByPhrase(/ประกาศธุรกิจนำเที่ยว/)) for (const v of [FTH[k] ?? "", FEN[k] ?? ""]) if (/[()（）]|48|ฟรีถึง|free (until|up to)/i.test(v)) bad.push(`${k} มีตัวอย่างในวงเล็บ: "${v.slice(0, 60)}"`);
      const rc = exact("ร้านออกเอกสารรับเงินทุกงวด รวมมัดจำ"); if (!rc.some((k) => (FEN[k] ?? "").trim() === "The shop issues a receipt for every payment, including deposits")) bad.push(`แถวใบเสร็จ T4 ไม่ตรงคำ th/en (${fmt(rc)})`);
      ok(bad.length === 0, bad.join(" · "));
    });
  });

  // ═══════════════ UI หน้า /trips/setup ═══════════════
  await group("UI", "หน้า /trips/setup ทุกขั้น (§3.5 §7 §13 · P1–P3 P5–P9 · ด่านสิทธิ์ §3.2 ระดับหน้า)", pageBuilt, async () => {
    const src = uiSrc();
    await st("UI-1", `[code] testid §3.5 อยู่ในซอร์สจอ: ตายตัว ${TESTIDS_FIXED.length} + แพตเทิร์น ${TESTID_PATTERNS.length} (+ trips-product-setup)`, () => {
      const miss = [...TESTIDS_FIXED, PRODUCT_SETUP_ID].filter((t) => !testidInSrc(src, t)); const missP = TESTID_PATTERNS.filter((p) => !patternInSrc(src, p));
      ok(miss.length === 0 && missP.length === 0, `ขาด: ${[...miss, ...missP.map((p) => `${p}*`)].slice(0, 14).join(", ")}`);
    });
    await st("UI-2", "[page] ขั้น 1 (เจ้าของ · หน่วย DIVE_SHOP): trips-setup data-step=1 data-template=DIVE_SHOP · แถบขั้น data-state = vm.steps · การ์ด 4 ใบ เลือก DIVE_SHOP ใบเดียว · ATTRACTION data-disabled=true · ข้าม ⇒ /trips/products · ไม่มีกล่อง owner-only", async () => {
      needFx(); const vm = await vmOf("owner", "main"); const h = await setupPage("owner", "main", "1"); const root = byTestid(h, "trips-setup");
      ok(root, "ไม่มี trips-setup"); eq([attrOf(root, "data-step"), attrOf(root, "data-template")], ["1", "DIVE_SHOP"], "data-step/data-template");
      ok(has(h, "trips-setup-steps"), "ไม่มีแถบขั้น"); eq([1, 2, 3, 4].map((k) => attrOf(byTestid(h, `trips-setup-step-${k}`), "data-state")), asArr(vm.steps).map((s) => s.state), "data-state ของขั้น");
      eq(TYPES.map((k) => attrOf(byTestid(h, `trips-setup-type-${k}`), "data-selected")), ["true", "false", "false", "false"], "data-selected");
      eq(TYPES.map((k) => attrOf(byTestid(h, `trips-setup-type-${k}`), "data-disabled")), ["false", "false", "false", "true"], "data-disabled (ATTRACTION เร็ว ๆ นี้)");
      ok(unent(byTestid(h, "trips-setup-type-ATTRACTION")).includes(tpl("th", "setup.type.soon")), "การ์ดตั๋วไม่มีป้าย เร็ว ๆ นี้");
      ok(hrefsOf(byTestid(h, "trips-setup-skip")).some((x) => x.endsWith(`/app/u/${U.main!.slug}/trips/products`)) || (attrOf(byTestid(h, "trips-setup-skip"), "href") ?? "").endsWith("/trips/products"), "ข้ามไปก่อนไม่ชี้ /trips/products");
      ok(!has(h, "trips-setup-owner-only"), "เจ้าของเห็นกล่อง owner-only");
    });
    await st("UI-3", "[page] ขั้น 1 การ์ดค่าเริ่มต้น (P3 · §13ก · E6): 12 แถว trips-setup-default-<คีย์> ลำดับตามใบ · data-differs = vm.defaults[].differs · แต่ละแถวลิงก์ /trips/settings?section=<หมวด> · แถวร้านยกเลิกรอบมี 100% ไม่มีคำต้องห้าม (P2) · แจ้งเตือน = defaults.msgOff (X-4)", async () => {
      needFx(); const vm = await vmOf("owner", "main"); const h = await setupPage("owner", "main", "1"); const box = byTestid(h, "trips-setup-defaults"); ok(box, "ไม่มี trips-setup-defaults");
      eq(testidsWithPrefix(box, "trips-setup-default-"), DEFAULT_ROW_KEYS.map((k) => `trips-setup-default-${k}`), "แถว/ลำดับ");
      const rows = asArr(vm.defaults); eq(DEFAULT_ROW_KEYS.map((k) => attrOf(byTestid(box, `trips-setup-default-${k}`), "data-differs")), DEFAULT_ROW_KEYS.map((k) => String(!!rows.find((r) => r.key === k)?.differs)), "data-differs");
      const badLink = DEFAULT_ROW_KEYS.filter((k) => { const sec = String(rows.find((r) => r.key === k)?.section ?? ""); return !hrefsOf(byTestid(box, `trips-setup-default-${k}`)).some((x) => x.includes("/trips/settings?section=") && (!sec || x.includes(`section=${sec}`))); });
      ok(badLink.length === 0, `แถวไม่มีลิงก์ section: ${badLink.join(", ")}`);
      const shop = unent(byTestid(box, "trips-setup-default-trips.cancel.shopCancelOptions")); ok(/100\s?%/.test(shop) && !FORBIDDEN_WORDS.test(shop) && !/เครดิต|credit/i.test(shop), `ร้านยกเลิกรอบ: "${shop}"`);
      ok(unent(byTestid(box, "trips-setup-default-trips.msg.enabled")).includes(tpl("th", "setup.defaults.msgOff")), "แถวแจ้งเตือนไม่ใช่ defaults.msgOff");
      ok(!FORBIDDEN_WORDS.test(unent(box)), "การ์ดค่าเริ่มต้นมีคำต้องห้าม");
    });
    await st("UI-4", "[page] ขั้น 1 หน่วยไม่มีโปรไฟล์ไม่มีสินค้า: ไม่มีการ์ดถูกเลือก (§1.1 ค่าเริ่ม) · ผู้จัดการ (หน่วย main): กล่อง trips-setup-owner-only มีข้อความ type.ownerOnly · ปุ่มต่อไปยังกดได้ (§13ก2)", async () => {
      needFx(); const h0 = await setupPage("owner", "empty", "1"); eq(TYPES.map((k) => attrOf(byTestid(h0, `trips-setup-type-${k}`), "data-selected")).filter((x) => x === "true").length, 0, "การ์ดที่ถูกเลือก (ไม่มีโปรไฟล์)");
      const h = await setupPage("manager", "main", "1"); const oo = byTestid(h, "trips-setup-owner-only"); ok(oo && unent(oo).includes(tpl("th", "setup.type.ownerOnly")), "ไม่มีกล่อง owner-only/ข้อความ");
      const nx = byTestid(h, "trips-setup-next"); ok(nx && !isDisabled(nx), "ปุ่มต่อไปของผู้จัดการถูกปิด");
    });
    await st("UI-5", "[page] ขั้น 2 ฟอร์มว่าง (X-16 · m-11 · X-14 X-15 · X-6): ช่องว่างหมดยกเว้นวันเริ่ม = พรุ่งนี้ · f-adult data-vat = vm.vatLabel · f-child มี data-derived · การ์ด DAY_TOUR ลิงก์ ?step=1&pick=DAY_TOUR · บรรทัด f.horizon (n = vm.horizonDays) · รูป = ปิด \"สร้างทริปก่อน\" ไม่มีลิงก์ · Excel data-soon=true ไม่มีลิงก์ · license ตาม vm · ไม่มี \"สร้างรอบล่วงหน้า\"/ผู้ช่วย AI", async () => {
      needFx(); const vm = await vmOf("owner", "main"); const h = await setupPage("owner", "main", "2"); const form = byTestid(h, "trips-setup-form"); ok(form, "ไม่มี trips-setup-form");
      for (const id of ["title", "adult", "capacity", "start", "end"]) { const ins = inputsIn(byTestid(h, `trips-setup-f-${id}`)); ok(ins.length >= 1, `f-${id} ไม่มีช่องกรอก`); ok(ins.every((x) => !/\svalue="[^"]+"/.test(x)), `f-${id} มีค่าเริ่ม: ${ins[0]?.slice(0, 80)}`); }
      ok(byTestid(h, "trips-setup-f-from").includes(`value="${TOMORROW}"`), `วันเริ่มไม่ใช่พรุ่งนี้ ${TOMORROW}`);
      eq(attrOf(byTestid(h, "trips-setup-f-adult"), "data-vat"), String(vm.vatLabel), "data-vat"); ok(attrOf(byTestid(h, "trips-setup-f-child"), "data-derived") !== null, "f-child ไม่มี data-derived");
      const day = byTestid(h, "trips-setup-type-DAY_TOUR"); ok(hrefsOf(day).some((x) => /[?&]step=1\b/.test(x) && /[?&]pick=DAY_TOUR\b/.test(x)) || /step=1&(amp;)?pick=DAY_TOUR/.test(day), "การ์ด DAY_TOUR ไม่ใช่ลิงก์ ?step=1&pick=DAY_TOUR");
      ok(unent(h).includes(tpl("th", "setup.f.horizon", { n: vm.horizonDays })), `ไม่มีบรรทัด "${tpl("th", "setup.f.horizon", { n: vm.horizonDays })}"`);
      const ph = byTestid(h, "trips-setup-photos"); ok(ph && hrefsOf(ph).length === 0 && unent(ph).includes(subKeyOf(FTH, "setup.photos", "first") ? FTH[subKeyOf(FTH, "setup.photos", "first")!]! : "∅"), "แถวรูปก่อนสร้างต้องปิด + photos.first");
      const im = byTestid(h, "trips-setup-import"); eq([attrOf(im, "data-soon"), hrefsOf(im).length], ["true", 0], "แถว Excel");
      eq(has(h, "trips-setup-license"), vm.licenseNotice === true, "กล่องกฎหมายตาม vm.licenseNotice");
      ok(!/สร้างรอบล่วงหน้า|ผู้ช่วย AI/.test(unent(h)), "มี \"สร้างรอบล่วงหน้า\"/ผู้ช่วย AI");
      ok(has(h, "trips-setup-next") && has(h, "trips-setup-back"), "ไม่มีปุ่มต่อไป/ย้อนกลับ");
    });
    await st("UI-6", "[page] ขั้น 2 STAFF ไม่มีสิทธิ์ราคา (P7 · §3.2): trips-setup-missing-perm มีป้ายสิทธิ์ trips.price.edit · ปุ่มต่อไปปิด · ไม่มีกล่อง partial", async () => {
      needFx(); const h = await setupPage("noprice", "main", "2"); const mp = byTestid(h, "trips-setup-missing-perm"); ok(mp, "ไม่มี trips-setup-missing-perm");
      ok(unent(mp).includes(permLabel("trips.price.edit")), `ไม่บอกสิทธิ์ที่ขาด "${permLabel("trips.price.edit")}": ${unent(mp).slice(0, 100)}`);
      const nx = byTestid(h, "trips-setup-next"); ok(!nx || isDisabled(nx), "ปุ่มต่อไปยังกดได้"); ok(!has(h, "trips-setup-partial"), "มีกล่อง partial");
      ok(!has(h, "trips-setup-skip-step"), "P7: STAFF ขาดสิทธิ์ขั้น 2 มีปุ่มข้ามขั้น (trips-setup-skip-step)"); // ORACLE-EDIT รอบ 1 (R8 testid ใหม่ ⇒ P7 ตรวจได้)
    });
    await st("UI-7", "[page] ขั้น 2 ทริปค้าง (§1.2 · ข2 · P6): trips-setup-pending-product มีชื่อทริป + trips-setup-resume · หน่วยมีทริปครบ: trips-setup-has-products = hasProducts n=1", async () => {
      needFx(); const h = await setupPage("owner", "pend", "2"); const pp = byTestid(h, "trips-setup-pending-product"); ok(pp && unent(pp).includes(PROD.PEND!.title), "ไม่มีการ์ดทริปค้าง/ชื่อทริป"); ok(has(h, "trips-setup-resume"), "ไม่มีปุ่มทำต่อ");
      const ct = RX?.intl.createTranslator as AnyFn; const t = ct({ locale: "th", messages: { trips: TH }, namespace: "trips", onError: () => undefined }) as AnyFn;
      const h2 = await setupPage("owner", "full", "2"); const hp = byTestid(h2, "trips-setup-has-products"); ok(hp && unent(hp).includes(String(t("setup.hasProducts", { n: 1 }))), `ไม่มี "${String(t("setup.hasProducts", { n: 1 }))}"`);
    });
    await st("UI-8", "[page] ขั้น 3 ยังไม่มีผู้รับ (เจ้าของ · ผู้จัดการ): trips-setup-promptpay มี pay.allSystems ก่อนช่องกรอกแรก (D-6) + ช่องเลข · LINE data-state=NONE + ลิงก์ /app/settings/systems · STAFF: missing-perm ในส่วนพร้อมเพย์ ไม่มีช่องกรอก", async () => {
      needFx();
      for (const who of ["owner", "manager"]) {
        const h = await setupPage(who, "main", "3"); const pp = byTestid(h, "trips-setup-promptpay"); ok(pp, `${who}: ไม่มี trips-setup-promptpay`);
        const at = pp.indexOf(FTH["setup.pay.allSystems"] ?? "∅"), inp = pp.search(/<(input|textarea)\b(?![^>]*type="hidden")/); ok(at >= 0 && inp > at, `${who}: pay.allSystems ต้องอยู่ก่อนช่องกรอก (at ${at} · input ${inp})`);
        const ln = byTestid(h, "trips-setup-line"); eq(attrOf(ln, "data-state"), "NONE", `${who}: LINE`); ok(hrefsOf(ln).some((x) => x.endsWith("/app/settings/systems")), `${who}: ไม่มีลิงก์ /app/settings/systems`);
        ok(unent(ln).includes(FTH["setup.line.note"] ?? "∅"), `${who}: ไม่มี line.note`);
      }
      const hs = await setupPage("noprice", "main", "3"); const ps = byTestid(hs, "trips-setup-promptpay"); ok(ps && has(ps, "trips-setup-missing-perm"), "STAFF: ไม่มี missing-perm ในส่วนพร้อมเพย์"); eq(inputsIn(ps).length, 0, "STAFF: มีช่องกรอก");
      // ORACLE-EDIT รอบ 1 (มติรอบ 5 R8): ข้อความ STAFF ขั้น 3 = "ให้เจ้าของร้านหรือผู้จัดการตั้ง" (ไม่ใช่ missingPerm "…ทำขั้นนี้")
      const mpt = unent(byTestid(ps, "trips-setup-missing-perm")); ok(mpt.includes("ให้เจ้าของร้านหรือผู้จัดการตั้ง") && !mpt.includes("ทำขั้นนี้"), `STAFF ขั้น 3: "${mpt.slice(0, 80)}"`);
    });
    await st("UI-9", "[page] ขั้น 3 มีผู้รับแล้ว (ร้าน R · ง2): trips-setup-receiver data-source=PROFILE · เลขปิดบัง ลงท้าย 5678 · ไม่มีเลขเต็มทั้งหน้า · ไม่มีช่องกรอกในส่วนพร้อมเพย์ · ลิงก์ /app/settings/payment", async () => {
      needFx(); const h = await setupPage("rowner", "rmain", "3"); const rc = byTestid(h, "trips-setup-receiver"); ok(rc, "ไม่มี trips-setup-receiver");
      eq(attrOf(rc, "data-source"), "PROFILE", "data-source"); ok(unent(rc).includes("5678"), "ไม่มี 4 ตัวท้าย"); ok(!h.includes("0812345678") && !h.includes("081-234-5678"), "มีเลขพร้อมเพย์เต็มใน HTML");
      eq(inputsIn(byTestid(h, "trips-setup-promptpay")).length, 0, "มีช่องกรอก"); ok(hrefsOf(byTestid(h, "trips-setup-promptpay")).some((x) => x.endsWith("/app/settings/payment")), "ไม่มีลิงก์ /app/settings/payment");
    });
    await st("UI-10", "[page] ขั้น 4 ไม่มีผู้รับ (จ1 · D-8): ลิงก์ = /book/<ร้าน> (ไม่มี /b/) · copy/qr/preview-btn · trips-setup-open ปิด data-blocked=NO_RECEIVER · รายการทำต่อ 10 แถวลำดับ §1.5 data-state = vm.todo · SOON ไม่มีลิงก์ TODO มีลิงก์ · ปุ่มเสร็จ", async () => {
      needFx(); const vm = await vmOf("owner", "main"); const h = await setupPage("owner", "main", "4");
      const lk = byTestid(h, "trips-setup-link"); ok(lk && (unent(lk).includes(`/book/${SHOP_SLUG[tK]}`) || lk.includes(`/book/${SHOP_SLUG[tK]}`)), "ลิงก์ไม่ใช่ /book/<ร้าน>"); ok(!/\/b\//.test(h), "มี /b/");
      for (const id of ["trips-setup-copy", "trips-setup-qr", "trips-setup-preview-btn", "trips-setup-done"]) ok(has(h, id), `ไม่มี ${id}`);
      // ORACLE-EDIT รอบ 1 (มติรอบ 5 R8): trips-setup-done = ปุ่มเสร็จขั้น 4 เท่านั้น (1 ตัว · <a>/<button> · ข้อความ next.done) · ขั้น 4 ยังไม่มีหัว trips-setup-done-title
      eq(h.split(`data-testid="trips-setup-done"`).length - 1, 1, "จำนวน trips-setup-done"); const dn = byTestid(h, "trips-setup-done");
      ok(/^<(a|button)\b/.test(dn) && unent(dn) === (FTH["setup.next.done"] ?? "∅"), `trips-setup-done ไม่ใช่ปุ่มเสร็จ: ${dn.slice(0, 100)}`); ok(!has(h, "trips-setup-done-title"), "ขั้น 4 มีหัว trips-setup-done-title");
      const op = byTestid(h, "trips-setup-open"); ok(op && isDisabled(op), "ปุ่มเปิดรับจองไม่ปิด"); eq(attrOf(op, "data-blocked"), "NO_RECEIVER", "data-blocked");
      const todo = byTestid(h, "trips-setup-todo"); eq(testidsWithPrefix(todo, "trips-setup-todo-"), TODO_KEYS.map((k) => `trips-setup-todo-${k}`), "รายการทำต่อ/ลำดับ");
      const vt = asArr(vm.todo); eq(TODO_KEYS.map((k) => attrOf(byTestid(todo, `trips-setup-todo-${k}`), "data-state")), TODO_KEYS.map((k) => String(vt.find((x) => x.key === k)?.state)), "data-state รายการทำต่อ");
      const soonLinked = TODO_KEYS.filter((k) => vt.find((x) => x.key === k)?.state === "SOON" && hrefsOf(byTestid(todo, `trips-setup-todo-${k}`)).length > 0); ok(soonLinked.length === 0, `SOON มีลิงก์: ${soonLinked.join(", ")}`);
      const todoNoLink = TODO_KEYS.filter((k) => vt.find((x) => x.key === k)?.state === "TODO" && hrefsOf(byTestid(todo, `trips-setup-todo-${k}`)).length === 0); ok(todoNoLink.length === 0, `TODO ไม่มีลิงก์: ${todoNoLink.join(", ")}`);
    });
    await st("UI-11", "[page] ขั้น 4 ร้านมีผู้รับ (E5 · P11 · OQ38): หน่วยที่มีสินค้า ACTIVE อื่น 1 ตัว ⇒ ปุ่มเปิดกดได้ + คำเตือน \"…อีก 1 รายการจะเปิดรับจองพร้อมกัน\" (ICU n=1) · หน่วยทริปเดียว ⇒ ไม่มีคำเตือน · shopContact ว่าง ⇒ trips-setup-contact มี 2 ช่อง + contact.public", async () => {
      needFx(); const vm = await vmOf("rowner", "other"); eq(vm.otherActiveProducts, 1, "ฟิกซ์เจอร์ otherActiveProducts");
      const wk = keysByPhrase(/เปิดรับจองพร้อมกัน/); ok(wk.length, "ไม่มีคีย์คำเตือน otherActiveProducts (P11)");
      const ct = RX?.intl.createTranslator as AnyFn; const t = ct({ locale: "th", messages: { trips: TH }, namespace: "trips", onError: () => undefined }) as AnyFn; const warn = String(t(wk[0]!, { n: 1 }));
      const h = await setupPage("rowner", "other", "4"); const op = byTestid(h, "trips-setup-open"); ok(op && !isDisabled(op), "ปุ่มเปิดรับจองถูกปิดทั้งที่มีผู้รับ");
      ok(unent(h).includes(warn), `ไม่มีคำเตือน "${warn}"`);
      const c = byTestid(h, "trips-setup-contact"); ok(c && inputsIn(c).length >= 2 && unent(c).includes(FTH["setup.contact.public"] ?? "∅"), "กล่องช่องทางติดต่อ");
      const h1 = await setupPage("rowner", "rone", "4"); eq((await vmOf("rowner", "rone")).otherActiveProducts, 0, "ฟิกซ์เจอร์ rone"); ok(!unent(h1).includes(head(FTH[wk[0]!] ?? "∅").slice(0, 12) || "∅∅"), "หน่วยทริปเดียวมีคำเตือน");
    });
    // ORACLE-EDIT รอบ 2 (มติรอบ 8 V9 · รอบ 9): ?step=done ⇒ ร้านยังไม่ครบ = redirect ไปขั้นปัจจุบัน (ไม่ขึ้นหน้าเสร็จ) · ร้านครบ (rdone: ผู้รับ + ACTIVE + เปิดจองออนไลน์) = หน้าเสร็จ
    await st("UI-12", "[page] ?step=done (ฉ · V9): ร้านยังไม่ครบ (full · main) ⇒ redirect ?step=<ขั้นปัจจุบันจาก vm.steps> ไม่มี done-title · ร้านครบ (rdone) ⇒ หัว trips-setup-done-title \"ร้านพร้อมขายแล้ว\" + รายการทำต่อ 10 แถว · data-step=done · trips-setup-done = ปุ่มเสร็จเท่านั้น", async () => {
      needFx();
      for (const unit of ["full", "main"]) {
        const cur = currentOf(asArr((await vmOf("owner", unit)).steps)); ok(cur !== "done", `ฟิกซ์เจอร์ ${unit} ต้องยังไม่ครบ`);
        const r = await renderPage(PAGE, "/trips/setup", "owner", unit, { step: "done" }); eq(redirectOf(r), `/app/u/${U[unit]!.slug}/trips/setup?step=${cur}`, `${unit}: ?step=done (ยังไม่ครบ) ⇒ redirect`); ok(!has(r.html, "trips-setup-done-title"), `${unit}: ขึ้นหน้าเสร็จ`);
      }
      eq(currentOf(asArr((await vmOf("rowner", "rdone")).steps)), "done", "ฟิกซ์เจอร์ rdone ต้องครบ");
      const h = await setupPage("rowner", "rdone", "done"); ok(has(h, "trips-setup-done-title") && has(h, "trips-setup-todo"), "ไม่มี done-title/todo");
      const ttl = byTestid(h, "trips-setup-done-title"); ok(/^<h[1-6]\b/.test(ttl) && unent(ttl).includes("ร้านพร้อมขายแล้ว") && !/data-testid="trips-setup-done"/.test(ttl), `หัวหน้าเสร็จ: ${ttl.slice(0, 100)}`);
      ok(h.split(`data-testid="trips-setup-done"`).length - 1 <= 1 && (!has(h, "trips-setup-done") || (/^<(a|button)\b/.test(byTestid(h, "trips-setup-done")) && unent(byTestid(h, "trips-setup-done")) === (FTH["setup.next.done"] ?? "∅"))), "trips-setup-done ไม่ใช่ปุ่มเสร็จ");
      eq(attrOf(byTestid(h, "trips-setup"), "data-step"), "done", "data-step"); eq(testidsWithPrefix(byTestid(h, "trips-setup-todo"), "trips-setup-todo-").length, 10, "จำนวนแถว");
    });
    await st("UI-13", "[page] ด่านเข้า (§3.2 · §8.2): ผู้ไม่มีสิทธิ์ trips ⇒ ไม่มี trips-setup (TripsForbidden/notFound) · STAFF ดูสินค้าอย่างเดียว ⇒ loadSetupVM FORBIDDEN ⇒ ไม่มีฟอร์ม/ปุ่มเขียน", async () => {
      needFx();
      for (const who of ["none", "view"]) {
        const r = await renderPage(PAGE, "/trips/setup", who, "main", { step: "2" });
        ok(!has(r.html, "trips-setup-form") && !has(r.html, "trips-setup-next"), `${who}: เห็นฟอร์ม/ปุ่ม`);
        ok(has(r.html, "trips-forbidden"), `${who}: ไม่ใช่ TripsForbidden (${r.err.slice(0, 60)} ${r.digest})`); // ORACLE-EDIT รอบ 1 (มติรอบ 6 T2 ถอน R7): ดูอย่างเดียว ⇒ TripsForbidden เท่านั้น (ไม่รับ notFound)
      }
    });
    // ═══ ORACLE-EDIT รอบ 1 (ผู้เขียนข้อสอบ · มติรอบ 5 R8 · รอบ 6 T2 T4) ═══
    await st("UI-16", "[page] R8 ปุ่มข้ามขั้น 3: trips-setup-skip-step ข้อความ \"ข้ามไปก่อน\" (ไม่ใช่ \"ข้ามขั้นนี้\") ชี้ ?step=4 · ภาษาอังกฤษไม่มีอักษรไทย · ข้าม (หัว) trips-setup-skip ยังชี้ /trips/products", async () => {
      needFx(); const h = await setupPage("owner", "main", "3"); const sk = byTestid(h, "trips-setup-skip-step"); ok(sk, "ไม่มี trips-setup-skip-step ในขั้น 3");
      ok(unent(sk) === "ข้ามไปก่อน", `ข้อความ "${unent(sk)}"`); ok((attrOf(sk, "href") ?? hrefsOf(sk)[0] ?? "").includes("step=4"), `href ${attrOf(sk, "href")}`);
      const he = await setupPage("owner", "main", "3", "en"); const se = unent(byTestid(he, "trips-setup-skip-step")); ok(se && !THAI.test(se), `en: "${se}"`);
      const s2 = byTestid(await setupPage("owner", "full", "2"), "trips-setup-skip-step"); INFO.push(`UI-16 ขั้น 2 (มีทริปแล้ว ข3) trips-setup-skip-step ข้อความ "${unent(s2)}" (R8 ไม่ระบุขั้น 2 ชัด — §13ข3 ใช้ "ข้ามขั้นนี้")`);
    });
    await st("UI-17", "[page] T2 ผู้มีสิทธิ์เขียนบางขั้น (STAFF product.edit+departure.edit ไม่มีราคา/ค่าตั้ง/รับเงิน) เห็นจอ: ขั้น 1 กล่อง owner-only · ขั้น 2 ฟอร์มจาง+เหตุ (UI-6) · ขั้น 3 เหตุ (UI-8) · ขั้น 4 ปุ่มเปิดรับจองปิด data-blocked=NO_PERM + ข้อความ open.noPerm", async () => {
      needFx(); const h1 = await setupPage("noprice", "main", "1"); ok(has(h1, "trips-setup") && has(h1, "trips-setup-owner-only"), "ขั้น 1: ไม่มีจอ/กล่อง owner-only");
      const h4 = await setupPage("noprice", "main", "4"); ok(has(h4, "trips-setup"), "ขั้น 4: ไม่มีจอ"); const op = byTestid(h4, "trips-setup-open");
      ok(op && isDisabled(op), "ปุ่มเปิดรับจองไม่ปิด"); eq(attrOf(op, "data-blocked"), "NO_PERM", "data-blocked"); ok(unent(h4).includes(head(FTH["setup.open.noPerm"] ?? "∅")), `ไม่มีเหตุ open.noPerm "${head(FTH["setup.open.noPerm"] ?? "")}"`);
    });
    await st("UI-18", "[page] T4 แถวใบเสร็จในการ์ดค่าเริ่มต้น: th = ข้อความตัวช่วยที่ร้านเป็นประธาน (ไม่ใช่ป้ายทะเบียนเปล่า) · en = ข้อความอังกฤษ ไม่มีอักษรไทย (ป้ายทะเบียนไม่ถูกเรนเดอร์)", async () => {
      needFx(); const key = "trips.tax.invoiceOnEachPayment"; const vm = await vmOf("owner", "main"); const v = asArr(vm.defaults).find((r) => r.key === key)?.value; eq(v, true, "ฟิกซ์เจอร์: ค่า DIVE_SHOP");
      const reg = String(asRec(fnOf(SETI, "getDef")?.(key))?.labelTh ?? "∅"); const recTh = "ร้านออกเอกสารรับเงินทุกงวด รวมมัดจำ", recEn = "The shop issues a receipt for every payment, including deposits";
      const th = unent(byTestid(byTestid(await setupPage("owner", "main", "1"), "trips-setup-defaults"), `trips-setup-default-${key}`)); ok(th.includes(recTh), `th: "${th}"`); ok(!th.split(recTh).join(" ").includes(reg), `th มีป้ายทะเบียน "${reg}" นอกข้อความตัวช่วย: "${th}"`);
      const en = unent(byTestid(byTestid(await setupPage("owner", "main", "1", "en"), "trips-setup-defaults"), `trips-setup-default-${key}`)); ok(en.includes(recEn) && !THAI.test(en), `en: "${en}"`);
    });
    await st("UI-14", "[page] ภาษาอังกฤษ (LOCALE=en · ภาพ ก/ง ที่ 390): ขั้น 1–4 ของเจ้าของไม่มีอักษรไทยในก้อน trips-setup (ตัดข้อมูลร้าน/หน่วย/ทริปที่ผู้ใช้ตั้ง และการ์ดค่าเริ่มต้นซึ่งป้ายช่องผู้เดินทางมาจากทะเบียน — ดู wo-notes) · ป้ายขั้นเป็น step.<n> ของ en", async () => {
      needFx(); const bad: string[] = [];
      for (const [who, unit, step] of [["owner", "main", "1"], ["owner", "main", "2"], ["owner", "main", "3"], ["owner", "main", "4"], ["rowner", "other", "4"]] as const) {
        const h = await setupPage(who, unit, step, "en"); let root = byTestid(h, "trips-setup"); ok(root, `${step}: ไม่มี trips-setup`);
        const dflt = byTestid(root, "trips-setup-defaults"); if (dflt) root = root.replace(dflt, "");
        let txt = unent(root); for (const d of [...USER_DATA].sort((a, b) => b.length - a.length)) txt = txt.split(d).join(" ");
        const m = txt.match(/[\u0E00-\u0E7F][^A-Za-z0-9]{0,30}/); if (m) bad.push(`${who}@${unit} ขั้น ${step}: "${m[0].slice(0, 30)}"`);
        if (step === "1") ok(unent(byTestid(h, "trips-setup-steps")).includes(FEN["setup.step.1"] ?? "∅"), "ป้ายขั้นไม่ใช่ภาษาอังกฤษ");
      }
      ok(bad.length === 0, bad.join(" · "));
    });
    await st("UI-15", "[page] P8 ไม่มีรหัสดิบบนจอ: ทุกหน้าที่เรนเดอร์ในกลุ่มนี้ (th/en) ไม่มีรหัสผิดพลาด (SETUP_ERROR_CODES · NO_DEPARTURE · SLUG_TAKEN …) ในข้อความที่มองเห็น (ไม่นับค่าใน data-*) · ไม่มีคำต้องห้าม", () => {
      ok(RENDERED.length >= 10, `เรนเดอร์น้อยเกิน (${RENDERED.length})`);
      const codes = [...SETUP_CODES, "NO_DEPARTURE", "NO_PAX_TYPE", "SLUG_TAKEN", "PUBLISH_INCOMPLETE", "HORIZON_OFF", "NO_DURATION"];
      const bad: string[] = [];
      for (const r of RENDERED.filter((x) => x.tag.startsWith("setup/page"))) { const tx = unent(r.html); const c = codes.find((x) => new RegExp(`\\b${x}\\b`).test(tx)); if (c) bad.push(`${r.tag}: ${c}`); if (FORBIDDEN_WORDS.test(tx)) bad.push(`${r.tag}: คำต้องห้าม "${tx.match(FORBIDDEN_WORDS)?.[0]}"`); }
      ok(bad.length === 0, bad.slice(0, 5).join(" · "));
    });
  });

  // ═══════════════ EN ทางเข้าในหน้าสินค้าว่าง ═══════════════
  await group("EN", "ทางเข้าหลัก: ปุ่มตัวช่วยในหน้าสินค้าว่าง (M-1 · §1.0 · §13ช)", () => (read(PS).includes(PRODUCT_SETUP_ID) ? null : `ProductsScreen.tsx ยังไม่มี ${PRODUCT_SETUP_ID}`), async () => {
    await st("EN-1", "[page] เจ้าของ หน่วยไม่มีสินค้าเลย ไม่กรอง: trips-product-setup ลิงก์ /app/u/<slug>/trips/setup · ข้อความ products.setupCta + hint · ข้อความว่างเดิม (products.empty) ยังอยู่ · ปุ่ม + เพิ่ม ยังอยู่", async () => {
      needFx(); const h = await productsPage("owner", "empty"); const b = byTestid(h, PRODUCT_SETUP_ID); ok(b, "ไม่มีปุ่ม");
      const href = hrefsOf(b)[0] ?? attrOf(b, "href") ?? ""; ok(href.endsWith(`/app/u/${U.empty!.slug}/trips/setup`), `href = ${href}`);
      const cta = FTH[baseKeyOf(FTH, "products.setupCta") ?? ""] ?? "∅", hint = FTH[subKeyOf(FTH, "products.setupCta", "hint") ?? ""] ?? "∅"; ok(unent(h).includes(cta) && unent(h).includes(hint), "ไม่มีข้อความ setupCta/hint");
      ok(unent(byTestid(h, "trips-product-empty")).includes(FTH["products.empty"] ?? "∅"), "ข้อความว่างเดิมหาย"); ok(has(h, "trips-product-add"), "ปุ่ม + เพิ่ม หาย");
    });
    await st("EN-2", "[page] ไม่แสดงปุ่ม: STAFF ดูอย่างเดียว (canSetup false) · หน่วยมีแต่สินค้า ARCHIVED (counts รวม ARCHIVED ≠ 0) · กรอง ?q= · หน่วยมีสินค้า", async () => {
      needFx();
      ok(!has(await productsPage("view", "empty"), PRODUCT_SETUP_ID), "STAFF ดูอย่างเดียวเห็นปุ่ม");
      ok(!has(await productsPage("owner", "arch"), PRODUCT_SETUP_ID), "หน่วยมีแต่ ARCHIVED เห็นปุ่ม");
      ok(!has(await productsPage("owner", "arch", { archived: "1" }), PRODUCT_SETUP_ID), "?archived=1 เห็นปุ่ม");
      ok(!has(await productsPage("owner", "empty", { q: "zz" }), PRODUCT_SETUP_ID), "กรอง ?q= เห็นปุ่ม");
      ok(!has(await productsPage("owner", "full"), PRODUCT_SETUP_ID), "หน่วยมีสินค้าเห็นปุ่ม");
    });
    await st("EN-3", "[page] ภาษาอังกฤษ: ปุ่มเป็น products.setupCta ของ en ไม่มีอักษรไทย", async () => {
      needFx(); const b = unent(byTestid(await productsPage("owner", "empty", {}, "en"), PRODUCT_SETUP_ID)); ok(b && !THAI.test(b) && b.includes(FEN[baseKeyOf(FEN, "products.setupCta") ?? ""] ?? "∅"), `ปุ่ม en: "${b}"`);
    });
    await st("EN-4", "[code] หน้าสินค้าส่ง canSetup จาก loadSetupGate (บริการ T1.9a) ไม่คิดสิทธิ์เอง", () => { const s = stripComments(read(PROD_PAGE)); ok(/loadSetupGate\(/.test(s) && /canSetup/.test(s), "products/page.tsx ไม่เรียก loadSetupGate/ส่ง canSetup"); });
  });

  // ═══════════════ NV เมนูหน่วย + redirect ═══════════════
  await group("NV", "ทางเข้ารอง: UNIT_NAV.TRIPS + redirect /trips (D-11)", pageBuilt, async () => {
    await st("NV-1", "[code] UNIT_NAV.TRIPS มีลิงก์ /trips/setup (ตัวช่วยเปิดร้าน) · ลิงก์เดิม /trips/products /trips/settings ยังอยู่", () => {
      const s = read(UNIT_PAGE); const m = /TRIPS:\s*\[([\s\S]*?)\]/.exec(s); ok(m, "ไม่มี UNIT_NAV.TRIPS");
      ok(/["']\/trips\/setup["']/.test(m![1] ?? ""), "ไม่มี /trips/setup"); ok(/\/trips\/products/.test(m![1] ?? "") && /\/trips\/settings/.test(m![1] ?? ""), "ลิงก์เดิมหาย");
    });
    await st("NV-2", "[page] /trips: หน่วยไม่มี TripProduct สถานะใดเลย ⇒ redirect /trips/setup · หน่วยมีแต่ ARCHIVED / มีสินค้า ⇒ redirect /trips/products (เดิม)", async () => {
      needFx(); const dest = async (unit: string) => { const r = await renderPage(TRIPS_INDEX, "/trips", "owner", unit); return /NEXT_REDIRECT/.test(r.digest) ? (r.digest.split(";")[2] ?? "") : `ไม่ redirect (${r.err.slice(0, 40)})`; };
      const [e, a, f] = [await dest("empty"), await dest("arch"), await dest("full")];
      ok(e.endsWith(`/app/u/${U.empty!.slug}/trips/setup`), `หน่วยว่าง ⇒ ${e}`); ok(a.endsWith("/trips/products"), `หน่วย ARCHIVED ⇒ ${a}`); ok(f.endsWith("/trips/products"), `หน่วยมีสินค้า ⇒ ${f}`);
    });
    await st("NV-3", "[page] /trips/products ไม่ redirect แม้หน่วยว่าง (ข้อสอบ/ฉาก T1.1 ใช้หน้าสินค้าว่าง)", async () => {
      needFx(); const r = await renderPage(PROD_PAGE, "/trips/products", "owner", "empty"); ok(!r.err && has(r.html, "trips-product-empty"), `หน้าสินค้าว่าง: ${r.err.slice(0, 80)} ${r.digest}`);
    });
  });

  // ═══════════════ AC ด่านสิทธิ์ชั้น action ═══════════════
  console.log("\n── AC: ด่านสิทธิ์ต่อขั้นชั้น server action (§3.2 · §3.4 — action ที่จอเรียก · ข้อถดถอย: เขียวได้ก่อนมีจอ) ──");
  await st("AC-1", "[action] ผู้ไม่มีสิทธิ์ trips: ทั้ง 5 action ⇒ FORBIDDEN · ไม่มีแถวใดเปลี่ยน", async () => {
    needFx(); const f0 = await fingerprint([tK]);
    const rs = [await runAction("applySetupTypeAction", "none", "main", { businessType: "DAY_TOUR", confirmChange: true }), await runAction("createSetupProductAction", "none", "main", { clientToken: `t19b${hex(8)}`, titleTh: "x", adultPriceSatang: 100_000, childPriceSatang: null, capacity: 10, startHhmm: "08:00", endHhmm: "12:00", rule: { kind: "DAILY" }, dateFrom: TOMORROW }),
      await runAction("saveSetupPromptpayAction", "none", "main", { promptpayId: "0899999999" }), await runAction("openSetupBookingAction", "none", "prev", { productId: PROD.PREV!.id }), await runAction("previewSetupBookingAction", "none", "prev", { productId: PROD.PREV!.id })];
    eq(rs.map((r) => r.code), ["FORBIDDEN", "FORBIDDEN", "FORBIDDEN", "FORBIDDEN", "FORBIDDEN"], "รหัส"); eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
  });
  await st("AC-2", "[action] ขั้น 2 STAFF มี product.edit + departure.edit ไม่มี price.edit ⇒ FORBIDDEN details.missing มี trips.price.edit · ไม่มีแถวใหม่ (ด่านรวมเป็นด่านเดียวของราคา)", async () => {
    needFx(); const f0 = await fingerprint([tK]);
    const r = await runAction("createSetupProductAction", "noprice", "main", { clientToken: `t19b${hex(8)}`, titleTh: "ทริปห้ามสร้าง", adultPriceSatang: 100_000, childPriceSatang: null, capacity: 10, startHhmm: "08:00", endHhmm: "12:00", rule: { kind: "DAILY" }, dateFrom: TOMORROW });
    ok(r.ok === false && r.code === "FORBIDDEN" && fmt(asRec(r.details)?.missing).includes("trips.price.edit"), fmt(r)); eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
  });
  await st("AC-3", "[action] ขั้น 1 ผู้จัดการ ⇒ OWNER_ONLY (โปรไฟล์ไม่เปลี่ยน) · ขั้น 3 STAFF ⇒ FORBIDDEN ไม่มี PaymentProfile · ขั้น 4 STAFF ดูอย่างเดียว ⇒ FORBIDDEN", async () => {
    needFx(); const f0 = await fingerprint([tK]);
    eq((await runAction("applySetupTypeAction", "manager", "main", { businessType: "DAY_TOUR", confirmChange: true })).code, "OWNER_ONLY", "ผู้จัดการ");
    eq((await runAction("saveSetupPromptpayAction", "noprice", "main", { promptpayId: "0899999999" })).code, "FORBIDDEN", "STAFF พร้อมเพย์");
    eq((await runAction("openSetupBookingAction", "view", "prev", { productId: PROD.PREV!.id })).code, "FORBIDDEN", "STAFF เปิดขาย");
    eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
  });

  // ═══ ORACLE-EDIT รอบ 1 (ผู้เขียนข้อสอบ · มติรอบ 6 T3 · เงิน): ชั้น action ที่จอเรียก — ไม่มีราคาแทน 1 สตางค์ ═══
  const T3_FORM: Rec = { childPriceSatang: null, capacity: 10, startHhmm: "08:00", endHhmm: "12:00", rule: { kind: "DAILY" }, dateFrom: TOMORROW };
  const priceRowsOf = (pid: string) => q(`SELECT id, "paxTypeId", "amountMinor", "optionId", "seasonId", "departureId", currency, "updatedAt"::text AS u FROM "TripPrice" WHERE "productId" = $1 ORDER BY id`, [pid]);
  const oneSatang = async () => (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripPrice" WHERE "tenantId" = $1 AND "amountMinor" <= 1`, [tK]))[0]?.n ?? -1;
  await st("AC-4", "[action] T3 createSetupProductAction ไม่ส่งราคา: สร้างใหม่ ⇒ INVALID_INPUT ไม่เขียน · ทำต่อทริปไม่มีราคา ⇒ INVALID_INPUT ไม่เขียน · ทำต่อทริปมีราคาฐาน ⇒ ok แถวราคาเดิมทุกคอลัมน์ไม่เปลี่ยน · priceKept ADULT 350000 · ไม่มีแถวราคา ≤ 1 สตางค์", async () => {
    needFx();
    const f0 = await fingerprint([tK]);
    const a = await runAction("createSetupProductAction", "owner", "t3", { clientToken: `t19b${hex(10)}`, titleTh: "สร้างใหม่ไม่มีราคา", ...T3_FORM }); ok(a.ok === false && a.code === "INVALID_INPUT", `สร้างใหม่: ${fmt(a)}`);
    const b = await runAction("createSetupProductAction", "owner", "t3", { resumeProductId: PROD.T3N!.id, titleTh: PROD.T3N!.title, ...T3_FORM }); ok(b.ok === false && b.code === "INVALID_INPUT", `ทำต่อไม่มีราคา: ${fmt(b)}`);
    eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน (สองคำขอที่ถูกปฏิเสธ)");
    const p0 = await priceRowsOf(PROD.T3P!.id); eq(p0.map((x) => x.amountMinor), [350_000], "ฟิกซ์เจอร์ราคาฐาน");
    const c = await runAction("createSetupProductAction", "owner", "t3", { resumeProductId: PROD.T3P!.id, titleTh: PROD.T3P!.title, ...T3_FORM }); ok(c.ok === true, `ทำต่อมีราคา: ${fmt(c)}`);
    eq(c.priceKept, [{ code: "ADULT", amountSatang: 350_000 }], "priceKept"); eq(await priceRowsOf(PROD.T3P!.id), p0, "แถวราคาหลังทำต่อ"); eq(await oneSatang(), 0, "แถวราคา ≤ 1 สตางค์ในร้าน");
  });
  // ข้อค้นพบ 4 (บันทึกข้อเท็จจริง · ไม่ตัดสิน): จอขั้น 2 ทริปค้างที่มีราคาแล้ว — มีช่องราคาผู้ใหญ่ให้แก้ไหม · ค่าที่กรอกถูกส่งไหม
  for (const [unit, pk] of [["pend", "PEND"], ["t3c", "T3C"]] as const) {
    try {
      const vm = await vmOf("owner", unit); const h = await setupPage("owner", unit, "2"); const card = byTestid(h, "trips-setup-pending-product");
      const ad = byTestid(card, "trips-setup-f-adult"); const ch = byTestid(card, "trips-setup-f-child");
      INFO.push(`ข้อค้นพบ 4 · ${unit} (childPct=${fmt(vm.childPct)} · missing=${fmt(asRec(vm.firstProduct)?.missing)} · ราคาฐาน ${PROD[pk]!.title} มี): การ์ดทริปค้าง${card ? "มี" : "ไม่มี"} · ช่องราคาผู้ใหญ่ ${ad ? `มี (input ${inputsIn(ad).length} · disabled=${/\sdisabled/.test(inputsIn(ad)[0] ?? "")} · ป้าย "${unent(ad).slice(0, 40)}")` : "ไม่มี"} · ช่องราคาเด็ก ${ch ? "มี" : "ไม่มี"} · ช่องทั้งหมดในการ์ด ${inputsIn(card).length}`);
    } catch (e) { INFO.push(`ข้อค้นพบ 4 · ${unit}: ตรวจไม่ได้ (${errMsg(e)})`); }
  }


  // ═══════════════ R2 · มติรอบ 7–9 (U2 · V1–V12 · W1–W3) — ORACLE-EDIT รอบ 2 (ผู้เขียนข้อสอบ) ═══════════════
  console.log("\n── R2: มติรอบ 7–9 (U2 · V1–V12 · W1–W3 · หนี้) ──");
  const WIZ_M = existsSync(join(ROOT, WIZ)) ? await tryImport("@/components/trips/SetupWizard") : { mod: null, err: `ไม่มีไฟล์ ${WIZ}` };
  const ctT = (l: "th" | "en") => (RX?.intl.createTranslator as AnyFn)({ locale: l, messages: { trips: l === "th" ? TH : EN }, namespace: "trips", onError: () => undefined }) as AnyFn;
  const card2 = async (user: string, unit: string) => byTestid(await setupPage(user, unit, "2"), "trips-setup-pending-product");
  const priceByCode = (pid: string) => q<{ code: string; amountMinor: number }>(`SELECT pt.code, p."amountMinor" FROM "TripPrice" p JOIN "TripPaxType" pt ON pt.id = p."paxTypeId" WHERE p."productId" = $1 ORDER BY pt.code`, [pid]);
  const titleOf = async (pid: string) => (await q<{ t: unknown }>(`SELECT title AS t FROM "TripProduct" WHERE id = $1`, [pid]))[0]?.t;
  const clientFiles = NEW_UI.filter((f) => f !== PAGE);

  await st("U2-1", "[page] U2 + W1 การ์ดทำต่อ 4 กรณี (ทริปมีราคา/ไม่มี × หน่วยมี/ไม่มีราคาเด็กตั้งต้น · เข้าแบบ ?step=2): มีราคา ⇒ ไม่มีช่องกรอกราคาผู้ใหญ่และไม่มีช่องราคาเด็ก (f-adult อ่านอย่างเดียว) · ไม่มีราคา ⇒ มีช่องผู้ใหญ่ · ไม่มีราคา + ไม่มีราคาเด็กตั้งต้น ⇒ มีช่องราคาเด็ก (บริการบังคับ) · ตัวควบคุม: vm.childPct ของหน่วยตรงกรณี", async () => {
    needFx(); const bad: string[] = [];
    for (const [unit, priced, childDefault] of [["u2pd", true, true], ["u2pn", true, false], ["u2nd", false, true], ["u2nn", false, false]] as const) {
      const vm = await vmOf("owner", unit); eq(typeof vm.childPct === "number", childDefault, `ตัวควบคุม ${unit}: childPct ${fmt(vm.childPct)}`);
      const c = await card2("owner", unit); if (!c) { bad.push(`${unit}: ไม่มีการ์ดทำต่อ`); continue; }
      const ad = inputsIn(byTestid(c, "trips-setup-f-adult")).length, ch = inputsIn(byTestid(c, "trips-setup-f-child")).length;
      if (priced && (ad || ch)) bad.push(`${unit} (มีราคา): ช่องผู้ใหญ่ ${ad} · ช่องเด็ก ${ch}`);
      if (!priced && !ad) bad.push(`${unit} (ไม่มีราคา): ไม่มีช่องราคาผู้ใหญ่`);
      if (!priced && !childDefault && !ch) bad.push(`${unit} (ไม่มีราคา · ไม่มีราคาเด็กตั้งต้น): ไม่มีช่องราคาเด็ก (บริการตอบ INVALID_INPUT)`);
      INFO.push(`U2-1 ${unit}: ช่องผู้ใหญ่ ${ad} · ช่องเด็ก ${ch} · ช่องทั้งการ์ด ${inputsIn(c).length}`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("W1-1", "[service] W1 ทำต่อทริปที่มีราคาผู้ใหญ่แล้ว แม้ผู้เรียกส่งราคาเด็ก (123,400 สตางค์) ⇒ ok · ไม่มีแถว CHILD · แถวราคาเดิมไม่เปลี่ยน (หน่วยมี/ไม่มีราคาเด็กตั้งต้น) · ตัวควบคุม: ทริปไม่มีราคา + ส่งผู้ใหญ่ + เด็ก ⇒ เขียน CHILD จริง", async () => {
    needFx();
    for (const [unit, pk] of [["u2pd", "U2PD"], ["u2pn", "U2PN"]] as const) {
      const p0 = await priceByCode(PROD[pk]!.id); eq(p0.map((x) => x.code), ["ADULT"], `ฟิกซ์เจอร์ ${pk}`);
      const r = await svc("createSetupProduct", CTX("owner"), { unitId: U[unit]!.id, resumeProductId: PROD[pk]!.id, titleTh: PROD[pk]!.title, ...T3_FORM, childPriceSatang: 123_400 });
      ok(r.ok === true, `${pk}: ${fmt(r)}`); eq(await priceByCode(PROD[pk]!.id), p0, `${pk}: แถวราคาหลังทำต่อ (ห้ามมี CHILD)`);
    }
    const r = await svc("createSetupProduct", CTX("owner"), { unitId: U.u2nn!.id, resumeProductId: PROD.U2NN!.id, titleTh: PROD.U2NN!.title, ...T3_FORM, adultPriceSatang: 300_000, childPriceSatang: 150_000 });
    ok(r.ok === true, `ตัวควบคุม U2NN: ${fmt(r)}`); eq((await priceByCode(PROD.U2NN!.id)).map((x) => [x.code, Number(x.amountMinor)]), [["ADULT", 300_000], ["CHILD", 150_000]], "ตัวควบคุม: ทริปไม่มีราคา ⇒ เขียน ADULT + CHILD");
  });
  await st("V6-1", "[page] V6 ทริปร่างไม่มีชื่อไทย (w2): การ์ดทำต่อมีช่อง trips-setup-f-title ให้กรอก · ตัวควบคุม: ทริปมีชื่อไทย (w2t) ไม่มีช่องชื่อ", async () => {
    needFx(); const c = await card2("owner", "w2"); ok(c, "ไม่มีการ์ดทำต่อ"); ok(inputsIn(byTestid(c, "trips-setup-f-title")).length === 1, "ไม่มีช่องชื่อในการ์ด");
    const ct = await card2("owner", "w2t"); ok(ct && !has(ct, "trips-setup-f-title"), "ตัวควบคุม: ทริปมีชื่อไทยแต่มีช่องชื่อ");
  });
  await st("W2-1", "[service] W2 ทำต่อทริปร่างไม่มีชื่อไทย ⇒ ชื่อที่ส่งถูกบันทึกเป็น title.th · ภาษาอื่นคงเดิม · ทริปมีชื่อไทยแล้ว (ส่งชื่ออื่น) ⇒ title ไม่เปลี่ยนเลย", async () => {
    needFx();
    const r = await svc("createSetupProduct", CTX("owner"), { unitId: U.w2!.id, resumeProductId: PROD.W2N!.id, titleTh: "ชื่อไทยใหม่ W2", ...T3_FORM }); ok(r.ok === true, `w2: ${fmt(r)}`);
    eq(await titleOf(PROD.W2N!.id), { en: "English only W2", th: "ชื่อไทยใหม่ W2" }, "title หลังทำต่อ (ไม่มีชื่อไทย)");
    const t0 = await titleOf(PROD.W2T!.id);
    const r2 = await svc("createSetupProduct", CTX("owner"), { unitId: U.w2t!.id, resumeProductId: PROD.W2T!.id, titleTh: "ชื่ออื่นที่ไม่ควรเขียน", ...T3_FORM }); ok(r2.ok === true, `w2t: ${fmt(r2)}`);
    eq(await titleOf(PROD.W2T!.id), t0, "title ของทริปที่มีชื่อไทยแล้ว"); eq(t0, { th: "ชื่อเดิม W2T", en: "Old W2T" }, "ฟิกซ์เจอร์ w2t");
  });
  await st("W3-1", "[page] W3 จำนวนชนิดข้อความบนการ์ดค่าเริ่มต้น = ชุดของรายการทำต่อ (TRIPS_MSG_KINDS_A): w3a เปิดเฉพาะชนิดนอกชุด ⇒ การ์ด defaults.msgOff + รายการทำต่อ messages TODO · w3b เปิด confirmation + นอกชุด ⇒ การ์ด msgOn n=1 + messages DONE · ตัวควบคุม: ค่าจริงมี true 1/2 ช่อง (นับทุกช่องจะได้ 1/2 ≠ 0/1)", async () => {
    needFx(); ok(MSG_A.length >= 1 && MSG_OUTSIDE && !MSG_A.includes(MSG_OUTSIDE), `ฟิกซ์เจอร์: ชุด A ${fmt(MSG_A)} · นอกชุด "${MSG_OUTSIDE}"`);
    const bad: string[] = [];
    for (const [unit, nA, nAll, todo] of [["w3a", 0, 1, "TODO"], ["w3b", 1, 2, "DONE"]] as const) {
      const vm = await vmOf("owner", unit); const v = asRec(asArr(vm.defaults).find((r) => r.key === "trips.msg.enabled")?.value) ?? {};
      eq([MSG_A.filter((k) => v[k] === true).length, Object.values(v).filter((x) => x === true).length], [nA, nAll], `ตัวควบคุม ${unit}: ค่าที่มีผล`);
      const row = unent(byTestid(byTestid(await setupPage("owner", unit, "1"), "trips-setup-defaults"), "trips-setup-default-trips.msg.enabled"));
      const want = nA ? String(ctT("th")("setup.v.msgOn", { n: nA })) : tpl("th", "setup.defaults.msgOff"); if (!row.includes(want)) bad.push(`${unit}: การ์ด "${row}" ต้องมี "${want}"`);
      if (nAll && !nA && row.includes(String(ctT("th")("setup.v.msgOn", { n: nAll })))) bad.push(`${unit}: การ์ดนับชนิดนอกชุด`);
      const st4 = attrOf(byTestid(byTestid(await setupPage("owner", unit, "4"), "trips-setup-todo"), "trips-setup-todo-messages"), "data-state"); if (st4 !== todo) bad.push(`${unit}: รายการทำต่อ messages ${st4} ต้อง ${todo}`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("V1-1", "[page] V1 เข้าแบบไม่มี ?step= ⇒ redirect ไป ?step=<ขั้นปัจจุบันจาก vm.steps> (empty=1 · main=2 · full=3 · rdone=done) · เข้าด้วย ?step=<ปัจจุบัน> ⇒ ไม่ redirect (ครั้งเดียว) data-step ตรง", async () => {
    needFx(); const bad: string[] = [];
    for (const [who, unit, want] of [["owner", "empty", "1"], ["owner", "main", "2"], ["owner", "full", "3"], ["rowner", "rdone", "done"]] as const) {
      const cur = currentOf(asArr((await vmOf(who, unit)).steps)); if (cur !== want) bad.push(`ฟิกซ์เจอร์ ${unit}: ขั้นปัจจุบัน ${cur} ≠ ${want}`);
      const r = await renderPage(PAGE, "/trips/setup", who, unit, {}); const to = redirectOf(r); if (to !== `/app/u/${U[unit]!.slug}/trips/setup?step=${cur}`) bad.push(`${unit}: ไม่มี ?step= ⇒ ${to}`);
      const r2 = await renderPage(PAGE, "/trips/setup", who, unit, { step: cur }); if (r2.err || r2.digest) bad.push(`${unit}: ?step=${cur} ⇒ ${r2.err.slice(0, 60)} ${r2.digest}`); else if (attrOf(byTestid(r2.html, "trips-setup"), "data-step") !== cur) bad.push(`${unit}: data-step ${attrOf(byTestid(r2.html, "trips-setup"), "data-step")}`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("V1-2", "[code] V1 จอไม่กระโดดขั้นเองหลัง action สำเร็จ: ไฟล์ขั้น 1–4 ไม่มี router.push/replace · location.* · redirect() — การเปลี่ยนขั้นมีแต่ลิงก์ ?step= ที่ผู้ใช้กด · หลังสำเร็จเรียกได้แค่ router.refresh() · ตัวควบคุม: ซอร์สปลอมที่ router.push ⇒ จับได้", () => {
    const NAV = /\brouter\s*\.\s*(push|replace)\s*\(|\b(window\.)?location\s*\.\s*(href|assign|replace)\b|\bredirect\s*\(/;
    ok(NAV.test("if (r.ok) router.push(`${base}/setup?step=2`);") && NAV.test("window.location.href = x") && !NAV.test("router.refresh();"), "ตัวควบคุม");
    const hit = clientFiles.filter((f) => NAV.test(stripComments(read(f)))); ok(hit.length === 0, `นำทางเอง: ${hit.join(", ")}`);
  });
  await st("V1-3", "[action+page] V1 ขั้น 1 → 2 (หน่วย v1 ว่าง): ไม่มี ?step= ⇒ ?step=1 · applySetupTypeAction DAY_TOUR ok ⇒ เรนเดอร์ ?step=1 ซ้ำ (ที่ router.refresh ได้) ยัง data-step=1 · การ์ด DAY_TOUR ถูกเลือก · createSetupProductAction ok (สร้างรอบ ≥ 1) ⇒ ?step=2 ยัง data-step=2 · จอขั้น 2 แสดงแถบ setup.created ด้วยจำนวนจากผล action (ตรวจซอร์ส — สถานะ client)", async () => {
    needFx();
    eq(redirectOf(await renderPage(PAGE, "/trips/setup", "owner", "v1", {})), `/app/u/${U.v1!.slug}/trips/setup?step=1`, "ก่อนเลือกประเภท");
    const a = await runAction("applySetupTypeAction", "owner", "v1", { businessType: "DAY_TOUR" }); ok(a.ok === true, `applySetupTypeAction: ${fmt(a)}`);
    const h1 = await setupPage("owner", "v1", "1"); eq(attrOf(byTestid(h1, "trips-setup"), "data-step"), "1", "data-step หลังเลือกประเภท"); eq(attrOf(byTestid(h1, "trips-setup-type-DAY_TOUR"), "data-selected"), "true", "การ์ด DAY_TOUR");
    const c = await runAction("createSetupProductAction", "owner", "v1", { clientToken: `t19bv1${hex(8)}`, titleTh: "ทริปตรึงขั้น", adultPriceSatang: 120_000, childPriceSatang: 60_000, capacity: 10, startHhmm: "08:00", endHhmm: "12:00", rule: { kind: "DAILY" }, dateFrom: TOMORROW });
    ok(c.ok === true && Number(c.departuresCreated) >= 1, `createSetupProductAction: ${fmt(c)}`);
    const h2 = await setupPage("owner", "v1", "2"); eq(attrOf(byTestid(h2, "trips-setup"), "data-step"), "2", "data-step หลังสร้างทริป");
    const src = stripComments(read(C + "SetupStepProduct.tsx")); ok(/setCreated\(\s*\{\s*n:\s*r\.departuresCreated/.test(src) && /t\(\s*"setup\.created"\s*,\s*\{\s*n:\s*created\.n\s*\}\s*\)/.test(src) && /role="status"/.test(src), "ซอร์สขั้น 2: แถบ setup.created ไม่ได้มาจากผล action");
    INFO.push("V1-3 แถบ \"สร้างรอบแล้ว N รอบ\" เป็นสถานะ client หลังกด — ข้อสอบเรนเดอร์ฝั่งเซิร์ฟเวอร์ตรวจได้ระดับซอร์ส · การกดจริงในเบราว์เซอร์ = นักล่า");
  });
  await st("V2-1", "[page] V2 ขั้น 4 ทริปร่าง: trips-setup-open-product ใต้ปุ่มเปิดรับจองบอกชื่อทริป = vm.firstProduct (ข้อความ setup.open.willPublish) · rsc (ทริปเดียว) · other (ทริปร่างเก่าสุดที่พร้อม OTH1) · ภาษาอังกฤษไม่มีอักษรไทยนอกชื่อทริป", async () => {
    needFx(); const bad: string[] = [];
    for (const [unit, pk] of [["rsc", "RSC"], ["other", "OTH1"]] as const) {
      const vm = await vmOf("rowner", unit); eq(asRec(vm.firstProduct)?.id, PROD[pk]!.id, `ตัวควบคุม ${unit}: firstProduct`);
      const h = await setupPage("rowner", unit, "4"); const op = byTestid(h, "trips-setup-open-product"); const want = String(ctT("th")("setup.open.willPublish", { name: PROD[pk]!.title }));
      if (!op || unent(op) !== want) bad.push(`${unit}: "${unent(op)}" ต้อง "${want}"`);
      if (op && h.indexOf('data-testid="trips-setup-open-product"') < h.indexOf('data-testid="trips-setup-open"')) bad.push(`${unit}: ชื่อทริปอยู่ก่อนปุ่ม`);
      const e = unent(byTestid(await setupPage("rowner", unit, "4", "en"), "trips-setup-open-product")).split(PROD[pk]!.title).join(" "); if (!e || THAI.test(e)) bad.push(`${unit} en: "${e}"`);
    }
    ok(bad.length === 0, bad.join(" · "));
  });
  await st("V1-4", "[action+page] V1 ขั้น 4 (rsc · ร้านยืนยันเอง): ก่อนเปิด ปุ่มกดได้ ไม่มีแถบสำเร็จ · openSetupBookingAction ok (SHOP_CONFIRMS) ⇒ ทริปที่ V2 บอกชื่อ (RSC) เป็น ACTIVE · เรนเดอร์ ?step=4 ซ้ำ ⇒ ยัง data-step=4 · แถบสำเร็จ ✓ + open.doneConfirm (ไม่ใช่ open.done) · ไม่ขึ้นหน้าเสร็จ · ไม่มี ?step= ⇒ redirect ?step=done", async () => {
    needFx();
    const h0 = await setupPage("rowner", "rsc", "4"); const op0 = byTestid(h0, "trips-setup-open"); ok(op0 && !isDisabled(op0), `ปุ่มเปิดก่อนเปิดถูกปิด (${attrOf(op0, "data-blocked")})`); ok(!unent(h0).includes(tpl("th", "setup.open.doneConfirm")), "มีแถบสำเร็จก่อนเปิด");
    const r = await runAction("openSetupBookingAction", "rowner", "rsc", { productId: PROD.RSC!.id, contact: { phone: "0811112222", line: null } }); ok(r.ok === true && r.confirmMode === "SHOP_CONFIRMS", `open: ${fmt(r)}`);
    eq((await q<{ s: string }>(`SELECT status AS s FROM "TripProduct" WHERE id = $1`, [PROD.RSC!.id]))[0]?.s, "ACTIVE", "ทริปที่ถูกเปิดขาย");
    const h = await setupPage("rowner", "rsc", "4"); eq(attrOf(byTestid(h, "trips-setup"), "data-step"), "4", "data-step หลังเปิด");
    const bar = [...h.matchAll(/<p\b[^>]*role="status"[^>]*>([\s\S]*?)<\/p>/g)].map((m) => unent(m[1] ?? "")); ok(bar.some((x) => x.includes(`✓ ${tpl("th", "setup.open.doneConfirm")}`)), `แถบสำเร็จ: ${fmt(bar)}`);
    ok(!bar.some((x) => x.includes(`✓ ${tpl("th", "setup.open.done")}`) && !x.includes(tpl("th", "setup.open.doneConfirm"))), "แถบสำเร็จเป็นข้อความโหมดยืนยันอัตโนมัติ"); ok(!has(h, "trips-setup-done-title"), "ขึ้นหน้าเสร็จทั้งที่ ?step=4");
    eq(redirectOf(await renderPage(PAGE, "/trips/setup", "rowner", "rsc", {})), `/app/u/${U.rsc!.slug}/trips/setup?step=done`, "ไม่มี ?step= หลังครบ");
  });
  await st("V3-1", "[page] V3 เปิดลิงก์ ?step=1&pick=<ประเภท> ไม่เขียนอะไร: หน่วยไม่มีโปรไฟล์ (empty · pick=DAY_TOUR) + หน่วยมีโปรไฟล์ (main · pick=LIVEABOARD) + ผู้จัดการ ⇒ 0 คำสั่งเขียนระหว่างเรนเดอร์ (ยกเว้น Session) · ลายนิ้วมือทุกตารางของทั้งสองร้านเท่าเดิม · ไม่ redirect", async () => {
    needFx(); const f0 = await fingerprint([tK, tR]); const outs: PageOut[] = [];
    const { sql } = await capture(async () => { for (const [who, unit, pick] of [["owner", "empty", "DAY_TOUR"], ["owner", "main", "LIVEABOARD"], ["manager", "main", "DAY_TOUR"]] as const) outs.push(await renderPage(PAGE, "/trips/setup", who, unit, { step: "1", pick })); });
    ok(outs.every((o) => !o.err && !o.digest && has(o.html, "trips-setup")), `เรนเดอร์: ${fmt(outs.map((o) => o.err || o.digest))}`);
    eq(writesOf(sql).filter((x) => !/"Session"/.test(x)), [], "คำสั่งเขียน"); eq(fpDiff(f0, await fingerprint([tK, tR])), [], "แถวเปลี่ยน");
  });
  await st("V4-1", "[page] V4 ทริปค้าง + ขาดสิทธิ์ (STAFF ไม่มีราคา · pend): ปุ่มทำต่อปิด + aria-describedby ชี้กล่องเหตุที่มีอยู่จริงและบอกสิทธิ์ที่ขาด (ป้าย trips.price.edit) · ไม่มีปุ่มข้ามขั้น (trips-setup-skip-step) ทั้งหน้า", async () => {
    needFx(); const h = await setupPage("noprice", "pend", "2"); const c = byTestid(h, "trips-setup-pending-product"); ok(c, "ไม่มีการ์ดทำต่อ");
    const b = byTestid(c, "trips-setup-resume"); ok(b && isDisabled(b), "ปุ่มทำต่อไม่ปิด"); const why = attrOf(b, "aria-describedby"); ok(why, "ปุ่มไม่มี aria-describedby");
    const box = (() => { const i = h.indexOf(`id="${why}"`); if (i < 0) return ""; const st0 = h.lastIndexOf("<", i); const tag = /^<(\w+)/.exec(h.slice(st0))?.[1] ?? "div"; const end = h.indexOf(`</${tag}>`, i); return h.slice(st0, end); })();
    ok(box && unent(box).includes(permLabel("trips.price.edit")), `กล่องเหตุ (${why}): "${unent(box).slice(0, 100)}"`); ok(!has(h, "trips-setup-skip-step"), "มีปุ่มข้ามขั้น");
  });
  await st("V5-1", "[page] V5 การ์ดทำต่อถามเฉพาะที่ขาด: ทริปมีตัวเลือก + กฎรอบแล้ว (v5 · ขาดแค่ราคา/รอบ) ⇒ ไม่มีช่องความจุ/เวลาเริ่ม/จบ/วันที่/กฎ · ตัวควบคุม: ทริปไม่มีกฎรอบ (pend) ⇒ มีช่องความจุ", async () => {
    needFx(); const vm = await vmOf("owner", "v5"); ok(!fmt(asRec(vm.firstProduct)?.missing).includes("SCHEDULE") && !fmt(asRec(vm.firstProduct)?.missing).includes("OPTION"), `ฟิกซ์เจอร์ v5 missing ${fmt(asRec(vm.firstProduct)?.missing)}`);
    const c = await card2("owner", "v5"); ok(c, "ไม่มีการ์ดทำต่อ"); const got = ["capacity", "start", "end", "from", "rule"].filter((k) => has(c, `trips-setup-f-${k}`)); eq(got, [], "ช่องรอบในการ์ด");
    ok(inputsIn(byTestid(await card2("owner", "pend"), "trips-setup-f-capacity")).length === 1, "ตัวควบคุม: pend ไม่มีช่องความจุ");
  });
  await st("V7-1", "[page] V7 แม่แบบ LIVEABOARD (lb) ขั้น 2: ไม่มีฟอร์ม trips-setup-form · ไม่มีปุ่มเปิดฟอร์ม (addNew) · ไม่มีช่องกรอก · มีเหตุ setup.liveaboard.later · ตัวควบคุม: vm.template = LIVEABOARD", async () => {
    needFx(); eq(asRec((await vmOf("owner", "lb")).template)?.key, "LIVEABOARD", "ตัวควบคุม");
    const h = await setupPage("owner", "lb", "2"); const root = byTestid(h, "trips-setup");
    ok(!has(h, "trips-setup-form") && !unent(root).includes(tpl("th", "setup.addNew")) && inputsIn(root).length === 0, `ฟอร์มเปิด/มีช่อง ${inputsIn(root).length}`); ok(unent(root).includes(tpl("th", "setup.liveaboard.later")), "ไม่มีเหตุ liveaboard.later");
  });
  await st("V8-1", "[page] V8 ร้านมีแถว PaymentProfile ที่ใช้ไม่ได้ (เลข \"123\"): ขั้น 3 ไม่ขึ้น ✓ (ไม่มี trips-setup-receiver · step-3 ไม่ DONE · มีเหตุ err.NO_RECEIVER) · ขั้น 4 ปุ่มเปิด data-blocked=NO_RECEIVER — สองขั้นตรงกัน · ตัวควบคุม: เลขใช้ได้ ⇒ ขั้น 3 ✓ ขั้น 4 ไม่ NO_RECEIVER", async () => {
    needFx(); const orig = (await q<{ p: string }>(`SELECT "promptpayId" AS p FROM "PaymentProfile" WHERE "tenantId" = $1`, [tR]))[0]?.p; ok(orig === "0812345678", `ฟิกซ์เจอร์ ${orig}`);
    const view = async () => { const h3 = await setupPage("rowner", "rone", "3"), h4 = await setupPage("rowner", "rone", "4"); return { rc: has(h3, "trips-setup-receiver"), s3: attrOf(byTestid(h3, "trips-setup-step-3"), "data-state"), why: unent(byTestid(h3, "trips-setup-promptpay")).includes(tpl("th", "setup.err.NO_RECEIVER")), blk: attrOf(byTestid(h4, "trips-setup-open"), "data-blocked") }; };
    const good = await view(); ok(good.rc && good.s3 === "DONE" && good.blk !== "NO_RECEIVER", `ตัวควบคุม: ${fmt(good)}`);
    try {
      await q(`UPDATE "PaymentProfile" SET "promptpayId" = '123' WHERE "tenantId" = $1`, [tR]);
      const v = await view(); ok(!v.rc && v.s3 !== "DONE" && v.why && v.blk === "NO_RECEIVER", `ขั้น 3/4 กับโปรไฟล์ใช้ไม่ได้ (ต้อง ไม่มี ✓ · step-3 ไม่ DONE · มีเหตุ NO_RECEIVER · ขั้น 4 NO_RECEIVER): ${fmt(v)}`);
    } finally { await q(`UPDATE "PaymentProfile" SET "promptpayId" = $2 WHERE "tenantId" = $1`, [tR, orig]); }
  });
  await st("V10-1", "[code+render] V10 ไฟล์จอไม่มี new Date() / Date.now() (วันที่ทุกตัวคิดจาก vm.today) · เรนเดอร์ SetupWizard ด้วย vm.today = 2031-05-10 ⇒ วันเริ่ม 2031-05-11 (min ตรง) · ตัวควบคุม: ตัวจับเจอ new Date() ในซอร์สปลอม", async () => {
    const NOW = /\bnew\s+Date\s*\(\s*\)|\bDate\s*\.\s*now\s*\(/; ok(NOW.test("const d = new Date();") && NOW.test("Date.now()") && !NOW.test("new Date(`${today}T00:00:00Z`)"), "ตัวควบคุม");
    const hit = clientFiles.filter((f) => NOW.test(stripComments(read(f)))); ok(hit.length === 0, `ใช้นาฬิกาเครื่องตอนเรนเดอร์: ${hit.join(", ")}`);
    needFx(); ok(typeof WIZ_M.mod?.default === "function", `โหลด SetupWizard ไม่ได้ (${WIZ_M.err.slice(0, 80)})`);
    const vm = await vmOf("owner", "main"); const h = render(WIZ_M.mod?.default, { vm: { ...vm, today: "2031-05-10", current: 2 }, unitSlug: U.main!.slug, pick: null });
    const fr = inputsIn(byTestid(h, "trips-setup-f-from"))[0] ?? ""; ok(/\svalue="2031-05-11"/.test(fr) && /\smin="2031-05-11"/.test(fr), `ช่องวันเริ่ม: ${fr}`);
  });
  await st("V11-1", "[code] V11 client component ไม่ import ทะเบียนค่าตั้ง: ไฟล์จอ (ยกเว้น page) ไม่มี import ค่าจาก @/lib/core/settings* · ไม่มี getDef · ไม่ import ค่าจาก onboarding-core/onboarding (ลากทะเบียน · import type ได้) · onboarding-labels.ts บริสุทธิ์ (import type เท่านั้น · ≤ 40 บรรทัด · ไม่มีคำสั่งระดับบนนอก export) · ตัวควบคุม: บรรทัด import getDef ปลอม ⇒ จับได้", () => {
    const valImports = (src: string) => [...src.matchAll(/^\s*import\s+(type\s+)?([^;]*?)\s*from\s*["']([^"']+)["']/gm)].filter((m) => !m[1] && !/^\{\s*type\s[^,}]*\}$/.test((m[2] ?? "").trim())).map((m) => m[3] ?? "").concat([...src.matchAll(/^\s*import\s+["']([^"']+)["']/gm)].map((m) => m[1] ?? ""));
    const BAD = (spec: string) => /^@\/lib\/core\/settings(\/|$)/.test(spec) || /^@\/lib\/modules\/trips\/onboarding(-core)?$/.test(spec);
    ok(valImports(`import { getDef } from "@/lib/core/settings";\nimport type { SetupVM } from "@/lib/modules/trips/onboarding-core";`).filter(BAD).length === 1, "ตัวควบคุม");
    const bad = clientFiles.flatMap((f) => { const s0 = stripComments(read(f)); return [...valImports(s0).filter(BAD).map((x) => `${f} → ${x}`), ...(/\bgetDef\b/.test(s0) ? [`${f}: getDef`] : [])]; }); ok(bad.length === 0, bad.join(" · "));
    const lab = read(SVC_LABELS); ok(lab, `ไม่มี ${SVC_LABELS}`); const ls = stripComments(lab);
    ok(valImports(ls).length === 0, `onboarding-labels.ts import ค่า: ${valImports(ls).join(", ")}`); ok(lab.split("\n").length <= 41, `ยาว ${lab.split("\n").length} บรรทัด`);
    const top = ls.split("\n").filter((l) => /^\S/.test(l) && !/^(import\s+type|export\s+(type|function|const)\b|\}|\/\/)/.test(l)); ok(top.length === 0, `คำสั่งระดับบน: ${top.slice(0, 3).join(" | ")}`);
  });
  await st("V12-1", "[page] V12 a11y: ลิงก์แถบขั้น 4 ตัวมี aria-label ไม่ว่าง ไม่ซ้ำ · ช่องเวลาเริ่ม/จบ aria-label ไม่ซ้ำ · ทุก aria-describedby ในทุกหน้าที่เรนเดอร์ชี้ id ที่มีในหน้าเดียวกัน · ไม่มี \"null%\"/\"undefined\"/\"NaN\" ในข้อความที่มองเห็น", async () => {
    needFx(); const h = await setupPage("owner", "main", "2"); const bad: string[] = [];
    const al = [1, 2, 3, 4].map((k) => { const li = byTestid(h, `trips-setup-step-${k}`); return /<a\b[^>]*\saria-label="([^"]*)"/.exec(li)?.[1] ?? ""; }); if (al.some((x) => !x.trim()) || new Set(al).size !== 4) bad.push(`แถบขั้น aria-label ${fmt(al)}`);
    const tl = ["start", "end"].map((k) => /\saria-label="([^"]*)"/.exec(inputsIn(byTestid(byTestid(h, "trips-setup-form"), `trips-setup-f-${k}`))[0] ?? "")?.[1] ?? ""); if (tl.some((x) => !x.trim()) || tl[0] === tl[1]) bad.push(`เวลา aria-label ${fmt(tl)}`);
    ok(RENDERED.length >= 20, `เรนเดอร์น้อยเกิน (${RENDERED.length})`);
    for (const r of RENDERED.filter((x) => x.tag.startsWith("setup/page"))) {
      for (const m of r.html.matchAll(/\saria-describedby="([^"]+)"/g)) for (const id of (m[1] ?? "").split(/\s+/)) if (!r.html.includes(` id="${id}"`)) bad.push(`${r.tag}: aria-describedby="${id}" ไม่มีเป้า`);
      const tx = unent(r.html); const m2 = /null\s?%|\bundefined\b|\bNaN\b/.exec(tx); if (m2) bad.push(`${r.tag}: "${tx.slice(Math.max(0, m2.index - 20), m2.index + 20)}"`);
    }
    ok(bad.length === 0, [...new Set(bad)].slice(0, 6).join(" · "));
  });
  await st("V12-2", "[code] V12 ไม่เขียนโดเมนตายตัว: ข้อความ setup.* (th/en) ไม่มี shark.in.th / http(s):// / ชื่อโดเมน · ซอร์สจอไม่มี \"shark.in.th\" · ตัวควบคุม: ตัวจับเจอ \"shark.in.th/book/x\"", () => {
    const DOM = /shark\.in\.th|https?:\/\/|\b[a-z0-9-]+\.(com|co\.th|in\.th|net|org)\b/i; ok(DOM.test("ลิงก์ shark.in.th/book/x") && !DOM.test("/book/{slug}"), "ตัวควบคุม");
    const bad = [...Object.keys(FTH).filter((k) => k.startsWith("setup.") && DOM.test(FTH[k] ?? "")).map((k) => `th:${k}`), ...Object.keys(FEN).filter((k) => k.startsWith("setup.") && DOM.test(FEN[k] ?? "")).map((k) => `en:${k}`), ...NEW_UI.filter((f) => /shark\.in\.th/.test(stripComments(read(f))))];
    ok(bad.length === 0, bad.slice(0, 6).join(", "));
  });
  await st("V12-3", "[render] V12 QR เป็น URL เต็มเสมอ: vm.booking.bookUrl สัมพัทธ์ (\"/book/x\" = APP_URL ว่าง) ⇒ trips-setup-qr ไม่มีรูป + ข้อความ setup.link.noQr · URL เต็ม (https://qc-trips.invalid/book/…) ⇒ ไม่มีข้อความ noQr · ลิงก์ที่แสดงคือ bookUrl จริง", async () => {
    needFx(); ok(typeof WIZ_M.mod?.default === "function", `โหลด SetupWizard ไม่ได้ (${WIZ_M.err.slice(0, 80)})`); const vm = await vmOf("owner", "main"); const bk = asRec(vm.booking) ?? {};
    ok(String(bk.bookUrl).startsWith(`${ORIGIN}/book/`), `ฟิกซ์เจอร์ bookUrl ${fmt(bk.bookUrl)}`); const noQr = tpl("th", "setup.link.noQr");
    const rel = byTestid(render(WIZ_M.mod?.default, { vm: { ...vm, current: 4, booking: { ...bk, bookUrl: "/book/x" } }, unitSlug: U.main!.slug, pick: null }), "trips-setup-qr"); ok(rel && !/<img\b/.test(rel) && unent(rel).includes(noQr), `ลิงก์สัมพัทธ์: ${rel.slice(0, 160)}`);
    const abs = render(WIZ_M.mod?.default, { vm: { ...vm, current: 4 }, unitSlug: U.main!.slug, pick: null }); ok(!unent(byTestid(abs, "trips-setup-qr")).includes(noQr) && unent(byTestid(abs, "trips-setup-link")).includes(String(bk.bookUrl).replace(/^https?:\/\//, "")), "URL เต็ม: มี noQr หรือไม่แสดงลิงก์จริง");
  });

  // ═══════════════ PV ลองเป็นลูกค้า ═══════════════
  console.log("\n── PV: ลองเป็นลูกค้า (P4 P9 · OQ102) ──");
  let PREVIEW: Rec | null = null;
  await st("PV-1", "[action] P9: previewSetupBookingAction (เจ้าของ · สินค้า DRAFT มีรอบ) ⇒ ok · ลายนิ้วมือทุกตารางของร้านก่อน/หลังเท่ากัน (ไม่มีการจอง/ที่ถือ/ข้อความ/ตัวนับ) · 0 คำสั่งเขียนระหว่างเรียก · ไม่มีเลขจอง/ลิงก์จ่ายเงินในผล", async () => {
    needFx(); const f0 = await fingerprint([tK]);
    const { r, sql } = await capture(() => runAction("previewSetupBookingAction", "owner", "prev", { productId: PROD.PREV!.id }));
    ok(r.ok === true, `preview: ${fmt(r)}`); PREVIEW = asRec(r.preview);
    eq(writesOf(sql).filter((s) => !/"Session"/.test(s)), [], "คำสั่งเขียน"); eq(fpDiff(f0, await fingerprint([tK])), [], "แถวเปลี่ยน");
    ok(!/"(code|bookingCode|token|payUrl|qr)"\s*:/.test(JSON.stringify(PREVIEW)), `ผลมีเลขจอง/ลิงก์จ่าย: ${fmt(Object.keys(PREVIEW ?? {}))}`);
  });
  const PARTS_M = existsSync(join(ROOT, PARTS)) ? await tryImport("@/components/trips/SetupParts") : { mod: null, err: `ไม่มีไฟล์ ${PARTS}` };
  await group("PV", "การ์ด \"ลูกค้าจะเห็นแบบนี้\" (P4 P9 · §13จ4) — SetupPreviewCard({ preview })", () => (typeof PARTS_M.mod?.SetupPreviewCard === "function" ? null : `ไม่มี SetupPreviewCard ใน SetupParts.tsx (${PARTS_M.err.slice(0, 80) || "ไม่ส่งออก"})`), async () => {
    await st("PV-3", "[render] ภาษาไทย: ก้อน trips-setup-preview มี preview.note + preview.real · ผู้ใหญ่ 2 × 3,500 · เด็ก 1 × 2,450 · รวม 9,450 · ปิดรับ 18:00 · ถือที่ 15 · ไม่มี QR (trips-setup-qr) · ไม่มีคำ การจองทดสอบ · ไม่มีปุ่ม/ฟอร์มจ่ายเงิน", () => {
      ok(PREVIEW, "ไม่มีผล preview จาก PV-1"); const h = byTestid(render(PARTS_M.mod?.SetupPreviewCard, { preview: PREVIEW }, "th"), "trips-setup-preview"); ok(h, "ไม่มี trips-setup-preview"); const t = unent(h);
      for (const s of [FTH["setup.preview.note"] ?? "∅", FTH["setup.preview.real"] ?? "∅", "3,500", "2,450", "9,450", "18:00", "15"]) ok(t.includes(s), `ไม่มี "${s}": ${t.slice(0, 160)}`);
      ok(!has(h, "trips-setup-qr") && !/การจองทดสอบ|test booking/i.test(t) && !/<form\b/.test(h), "มี QR/คำต้องห้าม/ฟอร์ม");
    });
    await st("PV-4", "[render] P4 ภาษาอังกฤษ: ก้อน trips-setup-preview ไม่มีอักษรไทย (ปิดรับตามภาษาจอ · ป้ายคนจาก labelEn) · มี 18:00 + preview.note ของ en", () => {
      ok(PREVIEW, "ไม่มีผล preview จาก PV-1"); const h = byTestid(render(PARTS_M.mod?.SetupPreviewCard, { preview: PREVIEW }, "en"), "trips-setup-preview"); ok(h, "ไม่มี trips-setup-preview"); const t = unent(h);
      ok(!THAI.test(t), `มีอักษรไทย: "${t.match(/[\u0E00-\u0E7F][^A-Za-z0-9]{0,30}/)?.[0]}"`); ok(t.includes("18:00") && t.includes(FEN["setup.preview.note"] ?? "∅"), `ไม่มี 18:00/preview.note: ${t.slice(0, 160)}`);
    });
    // ORACLE-EDIT รอบ 1 (ผู้เขียนข้อสอบ · มติรอบ 4 P4 + รอบ 5 R1): ปิดรับประกอบจากค่าดิบ preview.cutoff ตามภาษาจอ — ไม่ใช่ cutoffText (ไทยตายตัว)
    await st("PV-5", "[render] P4/R1: ผล preview มี cutoff ดิบ { daysBefore, atMin } · การ์ด th/en = ข้อความ preview.cutoff ของภาษานั้นจากค่าดิบ · ตัวควบคุม: เปลี่ยนค่าดิบเป็น 17:00 · 2 วัน (cutoffText เดิม 18:00) ⇒ การ์ดตามค่าดิบ ไม่มี 18:00", () => {
      ok(PREVIEW, "ไม่มีผล preview จาก PV-1"); const c = asRec(PREVIEW!.cutoff); ok(c && typeof c.daysBefore === "number" && typeof c.atMin === "number", `ไม่มี cutoff ดิบ: ${fmt(PREVIEW!.cutoff)}`);
      const ct = RX?.intl.createTranslator as AnyFn; const tr = (l: "th" | "en") => ct({ locale: l, messages: { trips: l === "th" ? TH : EN }, namespace: "trips", onError: () => undefined }) as AnyFn;
      const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
      const want = (l: "th" | "en", d: number, m: number) => String(d === 0 ? tr(l)("setup.preview.cutoffSameDay", { hm: hm(m) }) : tr(l)("setup.preview.cutoff", { hm: hm(m), days: d }));
      const card = (pv: Rec, l: "th" | "en") => unent(byTestid(render(PARTS_M.mod?.SetupPreviewCard, { preview: pv }, l), "trips-setup-preview"));
      for (const l of ["th", "en"] as const) { const w = want(l, c!.daysBefore as number, c!.atMin as number); ok(card(PREVIEW!, l).includes(w), `${l}: ไม่มี "${w}"`); }
      const alt = { ...PREVIEW!, cutoff: { daysBefore: 2, atMin: 17 * 60 } };
      for (const l of ["th", "en"] as const) { const t = card(alt, l); ok(t.includes(want(l, 2, 17 * 60)) && !t.includes("18:00"), `ตัวควบคุม ${l}: "${t.slice(0, 200)}"`); }
      eq(String(PREVIEW!.cutoffText ?? "").includes("18:00"), true, "cutoffText เดิม (ไทย) ยังอยู่ (R1 ไม่เปลี่ยนพฤติกรรมเดิม)");
    });
  });

  // ═══════════════ ER ข้อความผิดพลาด ═══════════════
  await group("ER", "ข้อความผิดพลาดบนจอ (P8 · §5 err.*) — useSetupErrText()", () => (typeof PARTS_M.mod?.useSetupErrText === "function" ? null : `ไม่มี useSetupErrText ใน SetupParts.tsx (${PARTS_M.err.slice(0, 80) || "ไม่ส่งออก"})`), async () => {
    const errText = (out: Rec, locale: "th" | "en"): string => {
      const hook = PARTS_M.mod?.useSetupErrText as AnyFn;
      const Probe = () => (RX?.react.createElement as AnyFn)("p", { "data-testid": "qc-probe" }, String(((hook as AnyFn)() as AnyFn)(out)));
      return unent(render(Probe, {}, locale));
    };
    await st("ER-1", "[render] ทุกรหัสของ SETUP_ERROR_CODES ⇒ ข้อความ setup.err.<รหัส> (ส่วนก่อน {) ทั้ง th/en · en ไม่มีไทย · ไม่มีรหัสดิบ", () => {
      const bad: string[] = [];
      for (const c of SETUP_CODES) for (const l of ["th", "en"] as const) { const t = errText({ ok: false, code: c, details: { missing: ["trips.price.edit"], minPax: 2, changes: [], stage: "SCHEDULE", cause: "SLUG_TAKEN" } }, l); const want = head(tpl(l, `setup.err.${c}`)); if (!t.includes(want) || t.includes(c) || (l === "en" && THAI.test(t))) bad.push(`${l}:${c}="${t.slice(0, 40)}"`); }
      ok(bad.length === 0, bad.slice(0, 5).join(" · "));
    });
    await st("ER-2", "[render] P8: รหัสที่ไม่มีใน err.* (รหัสของบริการเดิม เช่น SLUG_TAKEN · QC_UNKNOWN_CODE) ⇒ ข้อความ err.BUSY · ไม่แสดงรหัสดิบ", () => {
      for (const c of ["SLUG_TAKEN", "QC_UNKNOWN_CODE"]) for (const l of ["th", "en"] as const) { const t = errText({ ok: false, code: c }, l); ok(t.includes(head(tpl(l, "setup.err.BUSY"))) && !t.includes(c), `${l}:${c} ⇒ "${t}"`); }
    });
  });

  // ═══════════════ IV ทะเบียนปุ่ม ═══════════════
  const invRows = (raw: string): Rec[] => { try { return asArr(asRec(JSON.parse(raw))?.rows); } catch { return []; } };
  const SETUP_PAGE_ROUTE = "/app/u/[unitSlug]/trips/setup";
  await group("IV", "ทะเบียนปุ่ม scripts/trips-ui-inventory.json (S-12 ของ t1.1 · §2)", () => (invRows(read(INV)).some((r) => r.page === SETUP_PAGE_ROUTE) ? null : `ยังไม่มีแถวของ ${SETUP_PAGE_ROUTE}`), async () => {
    const rows = invRows(read(INV)); const mine = rows.filter((r) => r.page === SETUP_PAGE_ROUTE || r.testid === PRODUCT_SETUP_ID);
    await st("IV-1", "[code] แถวใหม่ถูกสคีมา (kind · roles ⊆ owner/editor/viewer · wo T1.9/T1.9b · system TRIPS · expect.type)", () => {
      const kinds = ["button", "link", "menu", "tab", "toggle", "drag", "form", "filter", "input", "textarea", "select", "notice"];
      const bad = mine.filter((r) => typeof r.testid !== "string" || !kinds.includes(String(r.kind)) || !Array.isArray(r.roles) || !(r.roles as unknown[]).length || !(r.roles as unknown[]).every((x) => ["owner", "editor", "viewer"].includes(String(x)))
        || !/^T1\.9b?$/.test(String(r.wo)) || r.system !== "TRIPS" || !asRec(r.expect)?.type);
      ok(bad.length === 0, `แถวพิการ ${bad.length}: ${fmt(bad[0])}`);
    });
    await st("IV-2", "[code] ครอบ testid §3.5 ทุกตัวบนหน้า /trips/setup (ตายตัว + แพตเทิร์น *) · แถว trips-product-setup บนหน้า /trips/products", () => {
      const ids = rows.filter((r) => r.page === SETUP_PAGE_ROUTE).map((r) => String(r.testid));
      const miss = [...TESTIDS_FIXED.filter((t) => !ids.includes(t)), ...TESTID_PATTERNS.filter((p) => !ids.includes(`${p}*`)).map((p) => `${p}*`)]; ok(miss.length === 0, `ไม่มีแถว: ${miss.slice(0, 12).join(", ")}`);
      ok(rows.some((r) => r.testid === PRODUCT_SETUP_ID && r.page === "/app/u/[unitSlug]/trips/products"), "ไม่มีแถว trips-product-setup บน /trips/products");
    });
    await st("IV-3", "[code] ไม่มีแถวผี: testid ของแถวใหม่อยู่ในซอร์สจอ (แพตเทิร์น * = ส่วนนำหน้า)", () => {
      const src = uiSrc(); const ghost = mine.map((r) => String(r.testid)).filter((t) => (t.endsWith("*") ? !src.includes(t.slice(0, -1)) : !src.includes(t))); ok(ghost.length === 0, `แถวผี: ${ghost.slice(0, 8).join(", ")}`);
    });
    await st("IV-4", "ℹ️ scope: [code] แถวเดิมไม่ถูกแก้/ลบ (เทียบ merge-base) · แถวที่เพิ่มเป็นของ /trips/setup หรือ trips-product-setup เท่านั้น", () => scopeInfo("IV-4", () => {
      const base = invRows(git(["show", `${BASE}:${INV}`])); ok(base.length > 0, "อ่านทะเบียนที่ BASE ไม่ได้");
      const key = (r: Rec) => JSON.stringify(r); const now = new Set(rows.map(key)); const gone = base.filter((r) => !now.has(key(r))); ok(gone.length === 0, `แถวเดิมถูกแก้/ลบ ${gone.length}: ${fmt(gone[0])}`);
      const bset = new Set(base.map(key)); const extra = rows.filter((r) => !bset.has(key(r)) && r.page !== SETUP_PAGE_ROUTE && r.testid !== PRODUCT_SETUP_ID); ok(extra.length === 0, `แถวใหม่นอกขอบเขต: ${fmt(extra[0])}`);
    }));
  });


  // ═══════════════ ORACLE-EDIT รอบ 4 (ผู้เขียนข้อสอบ · 4 ธ.ค. 2569 · มติรอบ 12 X1 X3–X7 + รอบ 13 X1 แก้) ═══════════════
  //   ร้านชั่วคราวที่สาม tX (ไม่แตะร้าน K/R · PC-1 นับเฉพาะ K/R) · เครื่องเรนเดอร์ "สด": หน้าจริง (server component) → คอมโพเนนต์ client จริง → กดปุ่มจริง (onClick/onChange ของ element)
  //   → action จริงในขอบเขตคำขอ → เรนเดอร์ซ้ำด้วยสถานะที่ค้างไว้ (useState ของ SetupStepProduct/SetupStepType/SetupStepLink เก็บในที่เก็บของข้อสอบ) · router.refresh() = โหลดหน้าใหม่ (vm ใหม่ · สถานะ client คงอยู่)
  //   window.sessionStorage ปลอม (Map) มีอยู่เฉพาะช่วงกดปุ่มแบบ sync ⇒ token ของตัวช่วยจริง (useSetupToken) ถูกอ่าน/ล้างตามที่เบราว์เซอร์ทำ
  const tX = rid("tx");
  const SSP_M = await tryImport("@/components/trips/SetupStepProduct"), SST_M = await tryImport("@/components/trips/SetupStepType"), SSL_M = await tryImport("@/components/trips/SetupStepLink");
  const compOf = (m: { mod: Rec | null }): AnyFn | null => { const d = m.mod?.default; return typeof d === "function" ? (d as AnyFn) : typeof asRec(d)?.default === "function" ? (asRec(d)!.default as AnyFn) : null; };
  const SSP = compOf(SSP_M), SST = compOf(SST_M), SSL = compOf(SSL_M);
  const JR: Rec[] = (() => { const out: Rec[] = []; for (const n of ["react/jsx-runtime", "react/jsx-dev-runtime"]) { try { out.push(req(n) as Rec); } catch { /* */ } } return out; })();
  const LIVE = { on: false, props: [] as Rec[], inside: null as null | { store: unknown[]; i: number }, captured: new Map<unknown, Rec>(), stores: new Map<unknown, unknown[]>(), wrapped: new Map<unknown, AnyFn>() };
  const wrapLive = (C: AnyFn) => LIVE.wrapped.set(C, (...a: unknown[]) => {
    const props = asRec(a[0]) ?? {}; const store = LIVE.stores.get(C) ?? []; LIVE.stores.set(C, store); LIVE.captured.set(C, props);
    const prev = LIVE.inside; LIVE.inside = { store, i: 0 };
    try { return C(props); } finally { LIVE.inside = prev; }
  });
  const SSPAY = compOf(await tryImport("@/components/trips/SetupStepPay")); // ORACLE-EDIT รอบ 6 (Z5): สถานะของขั้น 3 (เลขพร้อมเพย์ · ข้อความผิด) ต้องค้างข้ามการเรนเดอร์ซ้ำ
  for (const C of [SSP, SST, SSL, SSPAY]) if (C) wrapLive(C);
  /** คอมโพเนนต์ภายใน (ไม่ส่งออก) ที่ถือสถานะของปุ่ม — จับจากชื่อฟังก์ชันตอนสร้าง element (LinkCard ของ SetupStepLink: สถานะ copied) */
  const LIVE_INNER = new Set(["LinkCard"]);
  const ORIG: { useState?: AnyFn; jsx: [Rec, string, AnyFn][] } = { jsx: [] };
  const livePatch = (on: boolean) => {
    const R = RX?.react as Rec | undefined; if (!R || LIVE.on === on) return;
    if (on) {
      ORIG.useState = R.useState as AnyFn;
      R.useState = (init: unknown) => {
        const ctx = LIVE.inside; if (!ctx) return (ORIG.useState as AnyFn)(init);
        const i = ctx.i++, store = ctx.store;
        if (!(i in store)) store[i] = typeof init === "function" ? (init as AnyFn)() : init;
        return [store[i], (v: unknown) => { store[i] = typeof v === "function" ? (v as AnyFn)(store[i]) : v; }];
      };
      for (const m of JR) for (const n of ["jsx", "jsxs", "jsxDEV"]) {
        const f = m[n]; if (typeof f !== "function") continue; ORIG.jsx.push([m, n, f as AnyFn]);
        m[n] = (type: unknown, props: unknown, ...rest: unknown[]) => { const p = asRec(props); if (LIVE.on && p) LIVE.props.push(p); if (LIVE.on && typeof type === "function" && LIVE_INNER.has(type.name) && !LIVE.wrapped.has(type)) wrapLive(type as AnyFn); return (f as AnyFn)(LIVE.on ? (LIVE.wrapped.get(type) ?? type) : type, props, ...rest); };
      }
    } else {
      if (ORIG.useState) R.useState = ORIG.useState;
      for (const [m, n, f] of ORIG.jsx) m[n] = f; ORIG.jsx = [];
    }
    LIVE.on = on;
  };
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  type Live = { user: string; unitKey: string; locale: "th" | "en"; sp: Record<string, string>; el: unknown; refresh: boolean; storage: Map<string, string>; html: string; pre: string };
  const liveWrap = (s: Live): string => {
    const ce = RX?.react.createElement as AnyFn; const router = { push() {}, replace() {}, refresh() { s.refresh = true; }, back() {}, forward() {}, prefetch() {} };
    const u = U[s.unitKey]!; const path = `/app/u/${u.slug}/trips/setup`;
    const messages = { ...(s.locale === "th" ? COMMON_TH : COMMON_EN), trips: s.locale === "th" ? TH : EN };
    const intl = ce(RX?.intl.NextIntlClientProvider, { locale: s.locale, messages, timeZone: "Asia/Bangkok", onError: () => undefined }, s.el);
    const sp = ce(asRec(RX?.hcc.SearchParamsContext)?.Provider, { value: new URLSearchParams(s.sp) }, ce(asRec(RX?.hcc.PathnameContext)?.Provider, { value: path }, intl));
    LIVE.props = [];
    s.html = String((RX?.rds.renderToStaticMarkup as AnyFn)(ce(asRec(RX?.arc.AppRouterContext)?.Provider, { value: router }, sp)));
    return s.html;
  };
  const liveLoad = async (s: Live) => {
    const PG = await pageMod(PAGE); ok(typeof PG.mod?.default === "function", `${NB}: โหลดหน้า ${PAGE} ไม่ได้`);
    const u = U[s.unitKey]!; const path = `/app/u/${u.slug}/trips/setup`; const search = `?${new URLSearchParams(s.sp)}`;
    const cookie = `${await sessionCookie(s.user)}${s.locale === "en" ? "; LOCALE=en" : ""}`;
    s.el = await inRequest(path, search, "render", { cookie, "accept-language": s.locale }, () => (PG.mod?.default as AnyFn)({ params: Promise.resolve({ unitSlug: u.slug }), searchParams: Promise.resolve(s.sp) }));
    ok(s.el, "หน้าไม่คืน element"); s.refresh = false;
  };
  const liveOpen = async (user: string, unitKey: string, sp: Record<string, string>, locale: "th" | "en" = "th"): Promise<Live> => {
    ok(SSP && SST && SSL && JR.length, `เครื่องเรนเดอร์สดไม่พร้อม (${SSP_M.err.slice(0, 60)})`);
    livePatch(true); LIVE.stores.clear(); LIVE.captured.clear();
    const s: Live = { user, unitKey, locale, sp, el: null, refresh: false, storage: new Map(), html: "", pre: "" }; await liveLoad(s); liveWrap(s); return s;
  };
  /** ตัวแปรของเบราว์เซอร์ที่ปุ่มใช้ — มีเฉพาะช่วงกดแบบ sync (token.get/clear · ทางสำรองของปุ่มคัดลอก) */
  const withBrowser = <T,>(s: Live, f: () => T): T => {
    const g = globalThis as unknown as Rec; const saved = { window: g.window, document: g.document, navigator: Object.getOwnPropertyDescriptor(g, "navigator") };
    const ss = { getItem: (k: string) => s.storage.get(k) ?? null, setItem: (k: string, v: string) => { s.storage.set(k, String(v)); }, removeItem: (k: string) => { s.storage.delete(k); } };
    g.window = { sessionStorage: ss, getSelection: () => ({ selectAllChildren() {} }) };
    g.document = { createElement: () => ({ style: {}, select() {}, remove() {}, value: "" }), body: { appendChild() {} }, execCommand: () => false };
    Object.defineProperty(g, "navigator", { value: {}, configurable: true, writable: true });
    try { return f(); } finally {
      if (saved.window === undefined) delete g.window; else g.window = saved.window;
      if (saved.document === undefined) delete g.document; else g.document = saved.document;
      if (saved.navigator) Object.defineProperty(g, "navigator", saved.navigator); else delete g.navigator;
    }
  };
  const propsByTid = (id: string): Rec | null => { for (let i = LIVE.props.length - 1; i >= 0; i--) if (LIVE.props[i]!["data-testid"] === id) return LIVE.props[i]!; return null; };
  const kids = (p: Rec | null): Rec[] => { const out: Rec[] = []; const walk = (c: unknown) => { if (Array.isArray(c)) c.forEach(walk); else { const e = asRec(c); const pp = asRec(e?.props); if (pp) { out.push(pp); walk(pp.children); } } }; walk(p?.children); return out; };
  const textOfKids = (c: unknown): string => (Array.isArray(c) ? c.map(textOfKids).join("") : typeof c === "string" || typeof c === "number" ? String(c) : "");
  const liveType = (id: string, value: string) => { const p = propsByTid(id); const inp = [p, ...kids(p)].find((x) => typeof x?.onChange === "function"); ok(inp, `ไม่มีช่อง ${id}`); (inp!.onChange as AnyFn)({ target: { value }, currentTarget: { value } }); };
  const livePress = (p: Rec | null | undefined, what: string) => { ok(p && typeof p.onClick === "function", `ไม่มีปุ่ม ${what}`); (p!.onClick as AnyFn)({ preventDefault() {}, stopPropagation() {}, currentTarget: {}, target: {} }); };
  /** กดปุ่มในขอบเขตคำขอ (action ที่ปุ่มเรียกอ่านคุกกี้ของผู้ใช้) */
  const liveClickAct = async (s: Live, p: Rec | null | undefined, what: string) => {
    const cookie = await sessionCookie(s.user); const u = U[s.unitKey]!;
    await withBrowser(s, () => inRequest(`/app/u/${u.slug}/trips/setup`, "", "action", { cookie }, () => livePress(p, what)));
  };
  /** เรนเดอร์ซ้ำจนเงื่อนไขจริง (action จบ) · refresh ที่ขอไว้ ⇒ โหลดหน้าใหม่ก่อนคืน */
  const settle = async (s: Live, done: (h: string) => boolean, ms = 120_000): Promise<string> => {
    const t0 = Date.now();
    for (;;) {
      let h = liveWrap(s);
      if (done(h)) { s.pre = h; if (s.refresh) { await liveLoad(s); h = liveWrap(s); } return h; }
      if (Date.now() - t0 > ms) throw new AssertFail(`รอผลเกิน ${ms / 1000} วิ`);
      await sleep(100);
    }
  };
  const TR = (l: "th" | "en") => (RX?.intl.createTranslator as AnyFn)({ locale: l, messages: { trips: l === "th" ? TH : EN }, namespace: "trips", onError: () => undefined }) as (k: string, v?: Rec) => string;
  const creating = (l: "th" | "en") => TR(l)("setup.creating");
  const idle = (l: "th" | "en") => (h: string) => !unent(h).includes(creating(l));
  type UiForm = { title: string; adult: string; child?: string; capacity: string; start: string; end: string; weekly?: number[]; from?: string };
  const liveFill = (s: Live, f: UiForm) => {
    liveType("trips-setup-f-title", f.title); liveType("trips-setup-f-adult", f.adult); if (f.child !== undefined) liveType("trips-setup-f-child", f.child);
    liveType("trips-setup-f-capacity", f.capacity); liveType("trips-setup-f-start", f.start); liveType("trips-setup-f-end", f.end);
    if (f.from !== undefined) liveType("trips-setup-f-from", f.from);
    if (f.weekly) {
      const wk = TR(s.locale)("setup.f.weekly"); livePress(kids(propsByTid("trips-setup-f-rule")).find((x) => textOfKids(x.children) === wk), "รายสัปดาห์"); liveWrap(s);
      for (const d of f.weekly) { livePress(propsByTid(`trips-setup-f-weekday-${d}`), `วัน ${d}`); liveWrap(s); }
    }
    liveWrap(s);
  };
  /** กด "ต่อไป" ของขั้น 2 → html ทันทีหลังกด (ระหว่างรอ) + html หลัง action จบ */
  const liveSubmit = async (s: Live): Promise<{ busy: string; after: string }> => {
    await liveClickAct(s, propsByTid("trips-setup-next"), "trips-setup-next"); const busy = liveWrap(s);
    return { busy, after: await settle(s, idle(s.locale)) };
  };
  const tokKey = (unitKey: string) => `trips-setup-token:${U[unitKey]!.id}`;
  const tokX = () => `${randomBytes(12).toString("hex")}`.replace(/^[0-9]/, "q");
  const okBar = (h: string) => [...byTestid(h, "trips-setup-form").matchAll(/<p role="status"[^>]*>[\s\S]*?<\/p>/g)].map((m) => unent(m[0])).join(" | ");
  const prodsIn = async (unitKey: string) => q<{ id: string; slug: string; title: Rec; status: string }>(`SELECT id, slug, title, status FROM "TripProduct" WHERE "unitId" = $1 ORDER BY "createdAt", id`, [U[unitKey]!.id]);
  const futureDeps = async (pid: string) => Number((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripDeparture" WHERE "productId" = $1 AND "startsAt" > now() AND status <> 'CANCELLED'`, [pid]))[0]?.n ?? 0);
  const shapeOf = async (pid: string) => (await q<{ o: number; s: number; p: number; d: number; dup: number }>(`SELECT
      (SELECT count(*)::int FROM "TripOption" WHERE "productId" = $1 AND active) AS o,
      (SELECT count(*)::int FROM "TripSchedule" WHERE "productId" = $1 AND "pausedAt" IS NULL) AS s,
      (SELECT count(*)::int FROM "TripPrice" p JOIN "TripPaxType" x ON x.id = p."paxTypeId" WHERE p."productId" = $1 AND x.code = 'ADULT' AND p."optionId" IS NULL AND p."seasonId" IS NULL AND p."departureId" IS NULL) AS p,
      (SELECT count(*)::int FROM "TripDeparture" WHERE "productId" = $1 AND status <> 'CANCELLED') AS d,
      (SELECT count(*)::int FROM (SELECT 1 FROM "TripDeparture" WHERE "productId" = $1 AND status <> 'CANCELLED' GROUP BY "startsAt" HAVING count(*) > 1) z) AS dup`, [pid]))[0];
  const SVCF = (o: Rec = {}): Rec => ({ titleTh: "ทริปคิวซี X1", adultPriceSatang: 120_000, childPriceSatang: null, capacity: 12, startHhmm: "09:00", endHhmm: "11:00", rule: { kind: "DAILY" }, dateFrom: TOMORROW, ...o });
  const UIF = (o: Partial<UiForm> = {}): UiForm => ({ title: "ทริปคิวซี X1", adult: "1200", capacity: "12", start: "09:00", end: "11:00", ...o });
  const XCTX = () => CTX("xowner");
  let XFX = "";
  const needX = () => { ok(!XFX, `ไม่มีฟิกซ์เจอร์ร้าน tX (${XFX})`); ok(U.x1a && USR.xowner, "ไม่มีฟิกซ์เจอร์ร้าน tX"); };
  try {
    await insertRow("Tenant", { id: tX, name: "ร้านคิวซี X1 ทดสอบ", slug: `${SLUG}${STAMP}-x`, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(tX); USER_DATA.push("ร้านคิวซี X1 ทดสอบ");
    await mkUser(tX, "xowner", "OWNER");
    for (const k of ["x1a", "x1b", "x1c", "x1d", "x1e", "x1f", "x1g", "x1h", "x2s", "x2h", "x2r", "x3", "x4", "x5"]) /* ORACLE-EDIT รอบ 5: + x1g (หน่วยทิ้งของ X1f-1/2) · รอบ 6: + x1h (Z4 จอ) x2s x2h x2r (Z2) x3 (Z3) */ { await mkUnit(tX, k, `หน่วยคิวซี ${k}`); await applyCore(tX, U[k]!.id, USR.xowner!.id, "DIVE_SHOP"); }
    await mkUnit(tX, "xnew", "หน่วยคิวซี ยังไม่เลือกประเภท");
    // ORACLE-EDIT รอบ 6 (Z5): ร้านใหม่ 2 ร้าน (ไม่มี PaymentProfile) สำหรับผู้แพ้พร้อมเพย์ th/en
    for (const [i, uk, ok2] of [[1, "zp1", "zq1"], [2, "zp2", "zq2"]] as const) { const t = rid(`tz${i}`); await insertRow("Tenant", { id: t, name: `ร้านคิวซี Z5 ${i}`, slug: `${SLUG}${STAMP}-z${i}`, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(t); USER_DATA.push(`ร้านคิวซี Z5 ${i}`); await mkUser(t, ok2, "OWNER"); await mkUnit(t, uk, `หน่วยคิวซี ${uk}`); await applyCore(t, U[uk]!.id, USR[ok2]!.id, "DIVE_SHOP"); }
  } catch (e) { XFX = errMsg(e); console.log(`  ⚠️ ตั้งร้าน tX ไม่สำเร็จ: ${XFX}`); }

  await group("X1a", "X1 เล่นซ้ำ: token เดิม + ข้อมูลเดิม ⇒ สำเร็จแบบเล่นซ้ำ (มติรอบ 13)", pageBuilt, async () => {
    const tA = tokX(); let pid = ""; let STALE_A: unknown = null;
    await st("X1a-1", "[service] สร้างด้วย token แล้วส่งซ้ำ token เดิม + ข้อมูลเดิม ⇒ ok · resumed:true · productId เดิม · departuresCreated 0 · departuresTotal = รอบอนาคตจริง · title = ชื่อที่บันทึก · titleDiffers false · ลายนิ้วมือทั้งร้านไม่เปลี่ยน · ตัวควบคุม: ครั้งแรก resumed:false สร้างรอบ ≥ 1", async () => {
      needX(); STALE_A = (await liveOpen("xowner", "x1a", { step: "2" }, "th")).el; // หน้าที่เปิดไว้ก่อนสร้าง (ใช้ที่ X1a-2)
      const r1 = await svc("createSetupProduct", XCTX(), { unitId: U.x1a!.id, clientToken: tA, ...SVCF() });
      ok(r1.ok === true && r1.resumed === false && Number(r1.departuresCreated) > 0, `ครั้งแรก: ${fmt(r1)}`); pid = String(r1.productId);
      const f0 = await fingerprint([tX]); const r2 = await svc("createSetupProduct", XCTX(), { unitId: U.x1a!.id, clientToken: tA, ...SVCF() });
      eq([r2.ok, r2.resumed, r2.productId, r2.departuresCreated, r2.titleDiffers], [true, true, pid, 0, false], "ผลเล่นซ้ำ");
      eq(r2.departuresTotal, await futureDeps(pid), "departuresTotal = รอบจริง"); eq(asRec(r2.title)?.th, "ทริปคิวซี X1", "title");
      eq(fpDiff(f0, await fingerprint([tX])), [], "แถวเปลี่ยน"); eq((await prodsIn("x1a")).length, 1, "จำนวนสินค้า");
    });
    let busyHtml = "";
    for (const locale of ["th", "en"] as const) await st(`X1a-${locale === "th" ? 2 : 3}`, `[render+action] ${locale}: หน้าขั้น 2 ที่เปิดค้าง (ก่อนสร้าง) · sessionStorage มี token ที่สร้างไปแล้ว · กรอกข้อมูลเดิมแล้วกด "ต่อไป" ⇒ แถบ ✓ "ทริป "<ชื่อที่บันทึก>" สร้างไว้แล้ว · มีรอบ N รอบ" (N จริง) · ไม่มี "สร้างรอบแล้ว 0 รอบ"/ข้อความ TOKEN_DONE · ไม่มีสินค้าที่สอง`, async () => {
      needX(); const unit = locale === "th" ? "x1a" : "x1b";
      const n0 = (await prodsIn(unit)).length; const s = await liveOpen("xowner", unit, { step: "2" }, locale); if (locale === "th") { ok(STALE_A, "X1a-1 ไม่ได้เปิดหน้า"); s.el = STALE_A; liveWrap(s); } ok(has(s.html, "trips-setup-form"), "หน้าขั้น 2 ไม่มีฟอร์ม (ตัวควบคุม)");
      const tok = locale === "th" ? tA : tokX(); const title = locale === "th" ? "ทริปคิวซี X1" : "QC replay trip EN";
      let p = pid;
      if (locale === "en") { const r1 = await svc("createSetupProduct", XCTX(), { unitId: U.x1b!.id, clientToken: tok, ...SVCF({ titleTh: title }) }); ok(r1.ok === true, `สร้าง en: ${fmt(r1)}`); p = String(r1.productId); }
      s.storage.set(tokKey(unit), tok); liveFill(s, UIF({ title }));
      const { busy, after } = await liveSubmit(s); if (locale === "th") busyHtml = busy;
      const n = await futureDeps(p); ok(n > 0, "ไม่มีรอบ (ตัวควบคุม)");
      const bar = okBar(after); const want = TR(locale)("setup.replayed", { title, n });
      ok(bar.includes(want), `แถบ: "${bar}" ต้องมี "${want}"`);
      ok(!unent(after).includes(head(TR(locale)("setup.created", { n: 0 }))) && !unent(after).includes(head(TR(locale)("setup.err.TOKEN_DONE"))), `มีข้อความสร้าง/TOKEN_DONE: ${bar}`);
      eq((await prodsIn(unit)).length, n0 + (locale === "en" ? 1 : 0), "จำนวนสินค้า (ไม่มีตัวที่สองจากการกด)");
    });
    await st("X1a-4", "[render] X3: ระหว่างรอ action ปุ่ม \"ต่อไป\" แสดง setup.creating และถูกปิด (html ทันทีหลังกดของ X1a-2) · หลังจบไม่มีคำ creating", () => {
      ok(busyHtml, "ไม่มี html ระหว่างรอ (X1a-2 ไม่ได้กด)"); const b = byTestid(busyHtml, "trips-setup-next");
      ok(unent(b).includes(creating("th")) && isDisabled(b), `ปุ่มระหว่างรอ: ${b.slice(0, 200)}`);
    });
  });

  let STALE_B: unknown = null;
  await group("X1b", "X1 ต่างแค่ชื่อ ⇒ เล่นซ้ำ · ชื่อที่บันทึกไม่เปลี่ยน · titleDiffers (มติรอบ 13)", pageBuilt, async () => {
    await st("X1b-1", "[service] token เดิม + ข้อมูลเดิมแต่ชื่ออื่น ⇒ ok · resumed:true · productId เดิม · departuresTotal จริง · title.th = ชื่อเดิม · titleDiffers:true · ชื่อในฐานไม่เปลี่ยน · ลายนิ้วมือทั้งร้านไม่เปลี่ยน", async () => {
      needX(); const t = tokX(); const r1 = await svc("createSetupProduct", XCTX(), { unitId: U.x1b!.id, clientToken: t, ...SVCF({ titleTh: "ชื่อเดิม X1B" }) }); ok(r1.ok === true, `สร้าง: ${fmt(r1)}`);
      const f0 = await fingerprint([tX]); const r2 = await svc("createSetupProduct", XCTX(), { unitId: U.x1b!.id, clientToken: t, ...SVCF({ titleTh: "ชื่อใหม่ X1B" }) });
      eq([r2.ok, r2.resumed, r2.productId, r2.departuresCreated, r2.titleDiffers, asRec(r2.title)?.th], [true, true, r1.productId, 0, true, "ชื่อเดิม X1B"], "ผล");
      eq(r2.departuresTotal, await futureDeps(String(r1.productId)), "departuresTotal"); eq(fpDiff(f0, await fingerprint([tX])), [], "แถวเปลี่ยน");
      eq(asRec((await prodsIn("x1b")).find((p) => p.id === r1.productId)?.title)?.th, "ชื่อเดิม X1B", "ชื่อในฐาน");
    });
    for (const locale of ["th", "en"] as const) await st(`X1b-${locale === "th" ? 2 : 3}`, `[render+action] ${locale}: กรอกชื่ออื่น token เดิม ⇒ แถบ "ทริป "<ชื่อเดิม>" สร้างไว้แล้ว · N รอบ" + บรรทัด setup.replayTitle (ชื่อที่กรอกครั้งนี้ไม่ได้ถูกบันทึก) + ลิงก์ไปหน้าสินค้าของทริปนั้น (?p=<id>) · ไม่มีสินค้าใหม่`, async () => {
      needX(); const t = tokX(); const old = `ชื่อเดิม X1B ${locale}`;
      const s = await liveOpen("xowner", "x1c", { step: "2" }, locale); if (STALE_B) { s.el = STALE_B; liveWrap(s); } else STALE_B = s.el; ok(has(s.html, "trips-setup-form"), "หน้าขั้น 2 ไม่มีฟอร์ม (ตัวควบคุม · หน้าที่เปิดก่อนสร้าง)");
      const r1 = await svc("createSetupProduct", XCTX(), { unitId: U.x1c!.id, clientToken: t, ...SVCF({ titleTh: old, adultPriceSatang: 150_000 }) }); ok(r1.ok === true, `สร้าง: ${fmt(r1)}`);
      const n0 = (await prodsIn("x1c")).length;
      s.storage.set(tokKey("x1c"), t); liveFill(s, UIF({ title: `ชื่อที่กรอกใหม่ ${locale}`, adult: "1500" }));
      const { after } = await liveSubmit(s); const n = await futureDeps(String(r1.productId)); const form = byTestid(after, "trips-setup-form"); const tx = unent(form);
      ok(okBar(after).includes(TR(locale)("setup.replayed", { title: old, n })), `แถบ: "${okBar(after)}"`);
      ok(tx.includes(TR(locale)("setup.replayTitle")), `ไม่มีบรรทัด replayTitle: ${tx.slice(-300)}`);
      const href = `/app/u/${U.x1c!.slug}/trips/products?p=${encodeURIComponent(String(r1.productId))}`; ok(hrefsOf(form).includes(href), `ไม่มีลิงก์ ${href}: ${fmt(hrefsOf(form))}`);
      eq((await prodsIn("x1c")).length, n0, "จำนวนสินค้า");
      eq(asRec((await prodsIn("x1c")).find((p) => p.id === r1.productId)?.title)?.th, old, "ชื่อในฐาน");
    });
  });

  await group("X1c", "X1 ข้อมูลต่าง ⇒ NOT_RESUMABLE ไม่เขียนอะไร · จอแสดง TOKEN_DONE ไม่ใช่แถบสำเร็จ (มติรอบ 13)", pageBuilt, async () => {
    const tC = tokX(); let made = ""; let STALE_EL: unknown = null;
    const VARS: [string, string, Rec, Partial<UiForm>][] = [
      ["1", "ราคาผู้ใหญ่", { adultPriceSatang: 130_000 }, { adult: "1300" }],
      ["2", "ความจุ", { capacity: 13 }, { capacity: "13" }],
      ["3", "เวลา (เริ่มต่าง ความยาวเท่าเดิม)", { startHhmm: "10:00", endHhmm: "12:00" }, { start: "10:00", end: "12:00" }],
      ["4", "กฎวัน (WEEKLY)", { rule: { kind: "WEEKLY", weekdays: [1, 3] } }, { weekly: [1, 3] }],
      ["5", "วันเริ่ม", { dateFrom: ymdAdd(TOMORROW, 1) }, { from: ymdAdd(TOMORROW, 1) }],
    ];
    for (const [n, what, svcO, uiO] of VARS) await st(`X1c-${n}`, `[service+render+action] token เดิม (สร้างครบแล้ว) + ${what} ต่าง ⇒ บริการ NOT_RESUMABLE · ลายนิ้วมือทั้งร้านไม่เปลี่ยน · จอ (หน้าขั้น 2 ที่เปิดค้าง) แสดง setup.err.TOKEN_DONE · ไม่มีแถบ ✓ · ลายนิ้วมือไม่เปลี่ยนหลังกด`, async () => {
      needX();
      if (!made) { const s0 = await liveOpen("xowner", "x5", { step: "2" }, "th"); ok(has(s0.html, "trips-setup-form"), "ไม่มีฟอร์ม"); STALE_EL = s0.el; const r1 = await svc("createSetupProduct", XCTX(), { unitId: U.x5!.id, clientToken: tC, ...SVCF({ titleTh: "ทริป X1C" }) }); ok(r1.ok === true && Number(r1.departuresCreated) > 0, `สร้าง: ${fmt(r1)}`); made = String(r1.productId); }
      const f0 = await fingerprint([tX]); const r = await svc("createSetupProduct", XCTX(), { unitId: U.x5!.id, clientToken: tC, ...SVCF({ titleTh: "ทริป X1C", ...svcO }) });
      ok(r.ok === false && r.code === "NOT_RESUMABLE", `บริการ: ${fmt(r)}`); eq(fpDiff(f0, await fingerprint([tX])), [], "แถวเปลี่ยน (บริการ)");
      // หน้าที่เปิดค้างตั้งแต่ก่อนสร้าง (element ของหน้าที่โหลดตอนหน่วยยังว่าง · vm เดิม) — แบบเบราว์เซอร์ที่ยังไม่ได้รีโหลด
      const s = await liveOpen("xowner", "x5", { step: "2" }, "th"); s.el = STALE_EL; liveWrap(s);
      ok(has(s.html, "trips-setup-form"), "หน้าค้าง (vm ก่อนสร้าง) ไม่มีฟอร์ม");
      s.storage.set(tokKey("x5"), tC); liveFill(s, UIF({ title: "ทริป X1C", ...uiO }));
      const f1 = await fingerprint([tX]); const { after } = await liveSubmit(s); const tx = unent(after);
      ok(tx.includes(head(TR("th")("setup.err.TOKEN_DONE"))), `ไม่มี TOKEN_DONE: ${tx.slice(-300)}`);
      ok(okBar(after) === "" && okBar(s.pre) === "", `มีแถบสำเร็จ: "${okBar(s.pre)}" / "${okBar(after)}"`); eq(fpDiff(f1, await fingerprint([tX])), [], "แถวเปลี่ยน (จอ)");
      eq((await prodsIn("x5")).length, 1, "จำนวนสินค้า");
    });
  });

  await group("X1d", "X1 ลำดับของนักล่า (reload2.mjs): token ค้าง → รีโหลด → \"เพิ่มทริปใหม่ด้วยตัวช่วย\" ⇒ token ใหม่ ⇒ ทริปที่สองถูกสร้างจริง", pageBuilt, async () => {
    await st("X1d-1", "[render+action] สร้างทริป A ด้วย token tA (คำตอบหาย · tA ค้างใน sessionStorage) → โหลดหน้าใหม่ ⇒ การ์ดมีทริปแล้ว + ปุ่มเพิ่มทริปใหม่ (ไม่มีฟอร์ม) · ตัวควบคุม: token ของจอก่อนกด = tA · กดปุ่ม ⇒ tA ถูกล้าง ฟอร์มเปิด · กรอกทริป B (ชื่อ/ราคาอื่น) กดต่อไป ⇒ token ใหม่ ≠ tA · สินค้า 2 ตัว แต่ละตัวมีรอบของตัวเอง · แถบ setup.created ด้วยจำนวนรอบของ B · ไม่มี TOKEN_DONE", async () => {
      needX(); const s = await liveOpen("xowner", "x1d", { step: "2" }, "th"); ok(has(s.html, "trips-setup-form"), "หน่วยว่างไม่มีฟอร์ม (ตัวควบคุม)");
      const tA = tokX(); s.storage.set(tokKey("x1d"), tA);
      const rA = await svc("createSetupProduct", XCTX(), { unitId: U.x1d!.id, clientToken: tA, ...SVCF({ titleTh: "ทริปรีโหลดระหว่างส่ง" }) }); ok(rA.ok === true && Number(rA.departuresCreated) > 0, `สร้าง A: ${fmt(rA)}`);
      await liveLoad(s); let h = liveWrap(s);
      ok(has(h, "trips-setup-has-products") && !has(h, "trips-setup-form"), `หลังรีโหลด: has-products=${has(h, "trips-setup-has-products")} form=${has(h, "trips-setup-form")}`);
      const tokObj = asRec(LIVE.captured.get(SSP)?.token); ok(typeof tokObj?.get === "function", "ไม่มี token ใน props ของ SetupStepProduct");
      eq(withBrowser(s, () => (tokObj!.get as AnyFn)()), tA, "ตัวควบคุม: token ของจอก่อนกดปุ่ม (ค้างจาก sessionStorage)");
      const addNew = TR("th")("setup.addNew"); const btn = LIVE.props.find((p) => typeof p.onClick === "function" && textOfKids(p.children).includes(addNew));
      withBrowser(s, () => livePress(btn, "เพิ่มทริปใหม่ด้วยตัวช่วย")); h = liveWrap(s);
      ok(has(h, "trips-setup-form"), "กดเพิ่มทริปใหม่แล้วไม่มีฟอร์ม"); ok(s.storage.get(tokKey("x1d")) !== tA, `token เดิมยังอยู่: ${s.storage.get(tokKey("x1d"))}`);
      liveFill(s, UIF({ title: "ทริปที่สองคนละชื่อ", adult: "999" }));
      let sent = ""; const tokNow = asRec(LIVE.captured.get(SSP)?.token); sent = String(withBrowser(s, () => (tokNow!.get as AnyFn)())); ok(sent && sent !== tA, `token ที่จะส่ง = ${sent} (ต้องไม่ใช่ tA)`);
      const { after } = await liveSubmit(s);
      const ps = await prodsIn("x1d"); eq(ps.map((p) => asRec(p.title)?.th).sort(), ["ทริปที่สองคนละชื่อ", "ทริปรีโหลดระหว่างส่ง"].sort(), "สินค้าในหน่วย");
      const nA = await futureDeps(String(rA.productId)); const pB = ps.find((p) => asRec(p.title)?.th === "ทริปที่สองคนละชื่อ")!; const nB = await futureDeps(pB.id);
      ok(nA > 0 && nB > 0, `รอบ A=${nA} B=${nB}`); eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripPrice" WHERE "productId" = $1 AND "amountMinor" = 99900`, [pB.id]))[0]?.n, 1, "ราคาของ B");
      ok(okBar(after).includes(TR("th")("setup.created", { n: nB })), `แถบ: "${okBar(after)}" (B มี ${nB} รอบ)`);
      ok(!unent(after).includes(head(TR("th")("setup.err.TOKEN_DONE"))), "มี TOKEN_DONE");
    });
  });

  await group("X1e", "X1 คำขอซ้ำพร้อมกัน (token เดียวกัน ข้อมูลเดียวกัน · 10 คู่)", () => (fnOf(ONB, "createSetupProduct") ? null : "ไม่มี createSetupProduct"), async () => {
    await st("X1e-1", "[service] 10 คู่ · แต่ละคู่ยิงพร้อมกัน ⇒ สินค้า 1 ตัวต่อคู่ · ผลทั้งสองเป็น ok (สร้าง 1 + เล่นซ้ำ) หรือหนึ่งในนั้นเป็นข้อผิดที่ลองใหม่ได้ (BUSY · PART_FAILED) · ไม่มีคู่ที่ resumed:false สองตัว · สินค้าครบ: ตัวเลือกเปิด 1 · กฎรอบที่ไม่พัก 1 · ราคาฐานผู้ใหญ่ 1 · รอบ > 0 ไม่ซ้อน", async () => {
      needX(); const bad: string[] = [];
      for (let i = 0; i < 10; i++) {
        const t = tokX(); const title = `X1E คู่ ${i}`; const inp = { unitId: U.x1e!.id, clientToken: t, ...SVCF({ titleTh: title }) };
        const rs = await Promise.all([svc("createSetupProduct", XCTX(), inp), svc("createSetupProduct", XCTX(), inp)]);
        const ps = (await prodsIn("x1e")).filter((p) => asRec(p.title)?.th === title);
        const oks = rs.filter((r) => r.ok === true); const errs = rs.filter((r) => r.ok !== true);
        if (ps.length !== 1) { bad.push(`คู่ ${i}: สินค้า ${ps.length}`); continue; }
        if (!(oks.length === 2 || (oks.length === 1 && ["BUSY", "PART_FAILED"].includes(String(errs[0]?.code))))) bad.push(`คู่ ${i}: ${fmt(rs.map((r) => r.ok === true ? `ok resumed=${r.resumed}` : r.code ?? r.e))}`);
        if (oks.filter((r) => r.resumed === false).length > 1) bad.push(`คู่ ${i}: resumed:false สองตัว`);
        const sh = await shapeOf(ps[0]!.id); if (!sh || sh.o !== 1 || sh.s !== 1 || sh.p !== 1 || sh.d < 1 || sh.dup !== 0) bad.push(`คู่ ${i}: ไม่ครบ/ซ้อน ${fmt(sh)}`);
      }
      ok(bad.length === 0, bad.slice(0, 4).join(" · "));
    });
  });

  // ORACLE-EDIT รอบ 5 (ผู้เขียนข้อสอบ · มติรอบ 14 Y1): 0 รอบต้องถูกปฏิเสธก่อนเขียน — INVALID_INPUT details.field = "dateFrom" · ลายนิ้วมือทั้งร้านไม่เปลี่ยน
  //   X1f-1 บริการที่ขอบหน้าต่าง (รายวัน + รายสัปดาห์ที่วันไม่ตก) + ตัวควบคุมเลื่อนวันเริ่มเร็วขึ้น 1 สัปดาห์ ⇒ สร้างได้ > 0 รอบ
  //   X1f-2 ตัวตรวจก่อนเขียน ⇔ ตัวสร้างรอบ: 28 ชุด (กฎ × วันเริ่มใกล้ขอบ) สร้างจริงในหน่วยทิ้ง (x1g) · ค่าคาดหมาย = นับวันเองแบบอิสระ (ไม่ import ตัวสร้าง)
  //          รับ ⇒ จำนวนรอบจริงในฐาน = ค่าคาดหมาย ≥ 1 (ยืนยันตัวนับอิสระกับตัวสร้างจริง) · ปฏิเสธ ⇒ ค่าคาดหมาย = 0 + ไม่มีสินค้าใหม่
  //   X1f-3 จอ: ช่องวันเริ่ม aria-invalid + ข้อความใต้ช่อง · ค่าที่กรอกคงอยู่ · ไม่มีแถบ ✓ · แก้วันแล้วกดอีกครั้ง ⇒ สร้างได้
  const wdOf = (ymd: string) => new Date(Date.parse(`${ymd}T00:00:00Z`)).getUTCDay(); // 0 = อาทิตย์ (ตรงกับปุ่ม trips-setup-f-weekday-*)
  /** ตัวนับอิสระ: วันใน [from, toEx) ที่ตรงกฎ (ไม่มีข้อยกเว้น · ไม่มี dateTo) */
  const expectDays = (from: string, toEx: string, weekdays: number[] | null) => { let n = 0; for (let d = from; d < toEx; d = ymdAdd(d, 1)) if (!weekdays || weekdays.includes(wdOf(d))) n++; return n; };
  const horizonOf = async (unitKey: string) => { const h = (await vmOf("xowner", unitKey)).horizonDays; ok(typeof h === "number" && h >= 10, `horizonDays ต้องเป็นตัวเลข ≥ 10 (ได้ ${fmt(h)})`); return h as number; };
  const valIn = (id: string) => { const p = propsByTid(id); const inp = [p, ...kids(p)].find((x) => typeof x?.onChange === "function"); return inp ? String(inp.value ?? "") : `<ไม่มีช่อง ${id}>`; };
  await group("X1f", "X1 กฎวัน + วันเริ่มที่ให้ 0 รอบ ⇒ ปฏิเสธก่อนเขียน ชี้ช่องวันเริ่ม (มติรอบ 14 Y1)", pageBuilt, async () => {
    await st("X1f-1", "[service] ขอบหน้าต่าง (วันนี้ + horizonDays): (ก) รายวัน วันเริ่ม = ขอบ (ข) รายสัปดาห์ วันเริ่ม = ขอบ − 3 วันที่เลือกไม่ตกใน 3 วันนั้น ⇒ INVALID_INPUT · details.field = dateFrom · ลายนิ้วมือทั้งร้าน (ทุกตารางที่มี tenantId รวม AuditLog OutboxEvent) ไม่เปลี่ยน · ไม่มีสินค้าใหม่ · ตัวควบคุม: ข้อมูลเดียวกันวันเริ่มเร็วขึ้น 1 สัปดาห์ ⇒ ok · รอบในฐาน > 0", async () => {
      needX(); const H = await horizonOf("x1g"); const today = ymdBkk(new Date()); const E = ymdAdd(today, H);
      const fp0 = await fingerprint([tX]); for (const t of ["TripProduct", "TripOption", "TripPrice", "TripSchedule", "TripDeparture", "AuditLog", "OutboxEvent"]) ok(t in fp0, `ลายนิ้วมือไม่ครอบตาราง ${t} (ตัวควบคุม)`);
      const d3 = [ymdAdd(E, -3), ymdAdd(E, -2), ymdAdd(E, -1)].map(wdOf); const miss = [0, 1, 2, 3, 4, 5, 6].find((w) => !d3.includes(w))!;
      const CASES: [string, Rec][] = [["รายวัน ขอบ", { dateFrom: E }], [`รายสัปดาห์ [${miss}] ขอบ−3`, { dateFrom: ymdAdd(E, -3), rule: { kind: "WEEKLY", weekdays: [miss] } }]];
      for (const [what, o] of CASES) {
        const n0 = (await prodsIn("x1g")).length; const f0 = await fingerprint([tX]);
        const r = await svc("createSetupProduct", XCTX(), { unitId: U.x1g!.id, clientToken: tokX(), ...SVCF({ titleTh: `X1F ${what}`, ...o }) });
        ok(r.ok === false && r.code === "INVALID_INPUT" && asRec(r.details)?.field === "dateFrom", `${what}: ได้ ${fmt(r)}`);
        // ORACLE-EDIT รอบ 6 (มติรอบ 15 Z4): รายสัปดาห์ 0 รอบ ⇒ reason NO_WEEKDAY_IN_WINDOW · รายวัน ⇒ ไม่มี reason (ข้อความเดิม)
        eq(asRec(r.details)?.reason, asRec(o.rule)?.kind === "WEEKLY" ? "NO_WEEKDAY_IN_WINDOW" : undefined, `${what}: details.reason`);
        eq(fpDiff(f0, await fingerprint([tX])), [], `${what}: แถวเปลี่ยน`); eq((await prodsIn("x1g")).length, n0, `${what}: สินค้าใหม่`);
        const c = await svc("createSetupProduct", XCTX(), { unitId: U.x1g!.id, clientToken: tokX(), ...SVCF({ titleTh: `X1F ${what} ตัวควบคุม`, ...o, dateFrom: ymdAdd(String(o.dateFrom), -7) }) });
        ok(c.ok === true && Number(c.departuresCreated) > 0, `${what} ตัวควบคุม (เร็วขึ้น 7 วัน): ${fmt(c)}`); ok((await futureDeps(String(c.productId))) > 0, `${what} ตัวควบคุม: ไม่มีรอบในฐาน`);
      }
    });
    await st("X1f-2", "[service] ตัวตรวจก่อนเขียน ⇔ ตัวสร้างรอบ: 28 ชุด = วันเริ่ม ขอบ−k (k ∈ 0,1,2,3,5,6,7) × กฎ {รายวัน · รายสัปดาห์ [วันของวันเริ่ม] · รายสัปดาห์ [วันของขอบ] · รายสัปดาห์ [วันของขอบ, วันถัดขอบ]} สร้างจริงในหน่วยทิ้ง · ค่าคาดหมายนับเองแบบอิสระ ⇒ รับ ⇔ คาดหมาย ≥ 1 · รับ ⇒ รอบจริงในฐาน = คาดหมาย · ปฏิเสธ ⇒ INVALID_INPUT dateFrom + ไม่มีสินค้าใหม่ · ตัวควบคุม: มีทั้งชุดที่รับและที่ปฏิเสธ (รวมรายสัปดาห์ที่วันเริ่มไม่ใช่ขอบ)", async () => {
      needX(); const H = await horizonOf("x1g"); const today = ymdBkk(new Date()); const E = ymdAdd(today, H);
      const bad: string[] = []; let acc = 0, rej = 0, rejWeeklyInside = 0, n = 0;
      for (const k of [0, 1, 2, 3, 5, 6, 7]) {
        const from = ymdAdd(E, -k);
        const RULES: [string, number[] | null][] = [["รายวัน", null], ["สัปดาห์[วันเริ่ม]", [wdOf(from)]], ["สัปดาห์[ขอบ]", [wdOf(E)]], ["สัปดาห์[ขอบ,ขอบ+1]", [wdOf(E), wdOf(ymdAdd(E, 1))]]];
        for (const [rn, wds] of RULES) {
          n++; const want = expectDays(from, E, wds); const tag = `k=${k} ${rn}`;
          const n0 = (await prodsIn("x1g")).length;
          const r = await svc("createSetupProduct", XCTX(), { unitId: U.x1g!.id, clientToken: tokX(), ...SVCF({ titleTh: `X1F2 ${tag}`, dateFrom: from, rule: wds ? { kind: "WEEKLY", weekdays: wds } : { kind: "DAILY" } }) });
          if (r.ok === true) {
            acc++; const got = await futureDeps(String(r.productId));
            if (want < 1) bad.push(`${tag}: ตัวตรวจรับ แต่คาดหมาย 0 (รอบจริง ${got})`); else if (got !== want) bad.push(`${tag}: รอบจริง ${got} ≠ คาดหมาย ${want}`);
          } else {
            rej++; if (wds && k > 0) rejWeeklyInside++;
            if (!(r.code === "INVALID_INPUT" && asRec(r.details)?.field === "dateFrom")) bad.push(`${tag}: ปฏิเสธด้วย ${fmt(r)}`);
            if (asRec(r.details)?.reason !== (wds ? "NO_WEEKDAY_IN_WINDOW" : undefined)) bad.push(`${tag}: reason ${fmt(asRec(r.details)?.reason)} (มติรอบ 15 Z4)`); // ORACLE-EDIT รอบ 6
            if (want > 0) bad.push(`${tag}: ตัวตรวจปฏิเสธ แต่คาดหมาย ${want} รอบ`);
            if ((await prodsIn("x1g")).length !== n0) bad.push(`${tag}: ปฏิเสธแต่มีสินค้าใหม่`);
          }
        }
      }
      INFO.push(`X1f-2 ตัวตรวจก่อนเขียน ⇔ ตัวสร้างรอบ: ${n} ชุด · รับ ${acc} · ปฏิเสธ ${rej} (รายสัปดาห์ที่วันเริ่มไม่ใช่ขอบ ${rejWeeklyInside}) · ไม่ตรง ${bad.length}`);
      ok(n >= 20 && acc > 0 && rej > 0 && rejWeeklyInside > 0, `ตัวควบคุม: ${n} ชุด · รับ ${acc} · ปฏิเสธ ${rej} · รายสัปดาห์ในหน้าต่าง ${rejWeeklyInside}`);
      ok(bad.length === 0, bad.slice(0, 6).join(" · "));
    });
    await st("X1f-3", "[render+action] จอ: วันเริ่ม = max ของช่องวัน (ขอบ) กด \"ต่อไป\" ⇒ ไม่มีสินค้าใหม่ · ไม่มีแถบ ✓ · ช่อง trips-setup-f-from aria-invalid=\"true\" (ช่องเดียว) + ข้อความ setup.fe.from ใต้ช่อง (trips-setup-fe-from) · ค่าที่กรอก (ชื่อ ราคา ความจุ เวลา วันเริ่ม) คงอยู่ · แก้วันเริ่มเป็นพรุ่งนี้แล้วกดอีกครั้ง ⇒ สร้างทริปที่มีรอบ > 0 + แถบ ✓", async () => {
      needX(); const s = await liveOpen("xowner", "x1f", { step: "2" }, "th"); ok(has(s.html, "trips-setup-form"), "ไม่มีฟอร์ม");
      const fromInp = [propsByTid("trips-setup-f-from"), ...kids(propsByTid("trips-setup-f-from"))].find((x) => x?.type === "date" || typeof x?.max === "string"); const edge = String(fromInp?.max ?? ""); ok(/^\d{4}-\d{2}-\d{2}$/.test(edge), `ช่องวันไม่มี max: ${fmt(fromInp)}`);
      const F = UIF({ title: "ทริปศูนย์รอบ X1F", adult: "1234", capacity: "9", start: "08:30", end: "10:45", from: edge });
      const n0 = (await prodsIn("x1f")).length; const f0 = await fingerprint([tX]);
      liveFill(s, F); const { after } = await liveSubmit(s); const form = byTestid(after, "trips-setup-form");
      eq((await prodsIn("x1f")).length, n0, "สินค้าใหม่"); eq(fpDiff(f0, await fingerprint([tX])), [], "แถวเปลี่ยน");
      ok(!unent(after).includes(TR("th")("setup.err.tokenDoneNotSaved")), "ข้อผิด INVALID_INPUT แสดง tokenDoneNotSaved (มติรอบ 16 Z3b · ตัวควบคุม)"); // ORACLE-EDIT รอบ 7
      ok(form, "หลังกดไม่มีฟอร์ม"); ok(okBar(after) === "" && okBar(s.pre) === "", `มีแถบ ✓: "${okBar(s.pre)}" / "${okBar(after)}"`);
      ok(/aria-invalid="true"/.test(byTestid(form, "trips-setup-f-from")), "trips-setup-f-from ไม่มี aria-invalid=\"true\"");
      eq((form.match(/aria-invalid="true"/g) ?? []).length, 1, "จำนวนช่องที่ aria-invalid");
      const ids = [...form.matchAll(/id="(trips-setup-fe-[a-z]+)"/g)].map((m) => m[1]); eq(ids, ["trips-setup-fe-from"], "ข้อความรายช่องที่แสดง");
      eq(decode(/id="trips-setup-fe-from"[^>]*>([^<]*)</.exec(form)?.[1] ?? ""), TR("th")("setup.fe.from"), "ข้อความใต้ช่องวันเริ่ม");
      ok(byTestid(form, "trips-setup-f-from").includes('id="trips-setup-fe-from"'), "ข้อความวันเริ่มไม่อยู่ใต้ช่องวันเริ่ม");
      // ORACLE-EDIT รอบ 6 (มติรอบ 15 Z1ค): ราคาผู้ใหญ่นอกช่อง (ไม่ได้โฟกัส) แสดงมีจุลภาค "1,234" · ระหว่างโฟกัสแสดงค่าที่พิมพ์ "1234" · ค่าที่ส่งไม่เปลี่ยน (ตรวจราคาในฐานหลังสร้าง)
      eq(["trips-setup-f-title", "trips-setup-f-adult", "trips-setup-f-capacity", "trips-setup-f-start", "trips-setup-f-end", "trips-setup-f-from"].map(valIn), [F.title, "1,234", F.capacity, F.start, F.end, edge], "ค่าที่กรอกหลังถูกปฏิเสธ (ผู้ใหญ่นอกช่อง = มีจุลภาค)");
      const adultInp = () => [propsByTid("trips-setup-f-adult"), ...kids(propsByTid("trips-setup-f-adult"))].find((x) => typeof x?.onChange === "function");
      ok(typeof adultInp()?.onFocus === "function" && typeof adultInp()?.onBlur === "function", "ช่องผู้ใหญ่ไม่มี onFocus/onBlur");
      (adultInp()!.onFocus as AnyFn)({ target: {}, currentTarget: {} }); liveWrap(s); eq(valIn("trips-setup-f-adult"), F.adult, "ผู้ใหญ่ระหว่างโฟกัส (ค่าที่พิมพ์)");
      (adultInp()!.onBlur as AnyFn)({ target: {}, currentTarget: {} }); liveWrap(s); eq(valIn("trips-setup-f-adult"), "1,234", "ผู้ใหญ่หลังออกจากช่อง");
      liveType("trips-setup-f-from", TOMORROW); liveWrap(s); eq(valIn("trips-setup-f-from"), TOMORROW, "แก้วันเริ่ม");
      const r2 = await liveSubmit(s); const ps = await prodsIn("x1f"); const nd = ps.length === n0 + 1 ? await futureDeps(ps[ps.length - 1]!.id) : 0;
      ok(ps.length === n0 + 1 && nd > 0 && okBar(r2.after) !== "", `หลังแก้วัน: สินค้า ${ps.length - n0} · รอบ ${nd} · แถบ="${okBar(r2.after)}" · ข้อความ="${unent(byTestid(r2.after, "trips-setup-form")).slice(-200)}"`);
      eq((await q<{ a: string }>(`SELECT p."amountMinor"::text AS a FROM "TripPrice" p JOIN "TripPaxType" x ON x.id = p."paxTypeId" WHERE p."productId" = $1 AND x.code = 'ADULT' AND p."optionId" IS NULL AND p."seasonId" IS NULL AND p."departureId" IS NULL`, [ps[ps.length - 1]!.id])).map((r) => r.a), ["123400"], "ราคาผู้ใหญ่ที่ส่ง (Z1ค: ค่าที่ส่งไม่เปลี่ยน)"); // ORACLE-EDIT รอบ 6
    });
  });

  // ═══════════════ X4 ข้อผิดรายช่อง ═══════════════
  // ORACLE-EDIT รอบ 6 (มติรอบ 15 Z4): จอ รายสัปดาห์ 0 รอบ ⇒ ข้อความ setup.fe.fromWeekday ใต้ช่องวันเริ่ม (รายวันคง setup.fe.from — X1f-3)
  await group("X1g", "Z4 จอ: รายสัปดาห์ที่วันไม่ตกในช่วง ⇒ ข้อความ fromWeekday (มติรอบ 15)", pageBuilt, async () => {
    await st("X1g-1", "[render+action] หน่วย x1h · วันเริ่ม = ขอบ − 3 · รายสัปดาห์วันที่ไม่ตกใน 3 วันนั้น ⇒ ไม่มีสินค้าใหม่ · ลายนิ้วมือไม่เปลี่ยน · trips-setup-f-from aria-invalid · ข้อความใต้ช่อง = setup.fe.fromWeekday (ไม่ใช่ setup.fe.from) · ตัวควบคุม: เลือกเพิ่มวันของวันเริ่ม ⇒ สร้างได้ > 0 รอบ", async () => {
      needX(); const s = await liveOpen("xowner", "x1h", { step: "2" }, "th"); ok(has(s.html, "trips-setup-form"), "ไม่มีฟอร์ม");
      const fromInp = [propsByTid("trips-setup-f-from"), ...kids(propsByTid("trips-setup-f-from"))].find((x) => typeof x?.max === "string"); const edge = String(fromInp?.max ?? ""); ok(/^\d{4}-\d{2}-\d{2}$/.test(edge), "ช่องวันไม่มี max");
      const from = ymdAdd(edge, -3); const d3 = [0, 1, 2].map((i) => wdOf(ymdAdd(from, i))); const miss = [0, 1, 2, 3, 4, 5, 6].find((w) => !d3.includes(w))!;
      const n0 = (await prodsIn("x1h")).length; const f0 = await fingerprint([tX]);
      liveFill(s, UIF({ title: "ทริปรายสัปดาห์ X1G", from, weekly: [miss] })); const { after } = await liveSubmit(s); const form = byTestid(after, "trips-setup-form");
      eq((await prodsIn("x1h")).length, n0, "สินค้าใหม่"); eq(fpDiff(f0, await fingerprint([tX])), [], "แถวเปลี่ยน");
      ok(/aria-invalid="true"/.test(byTestid(form, "trips-setup-f-from")), "trips-setup-f-from ไม่มี aria-invalid");
      const msg = decode(/id="trips-setup-fe-from"[^>]*>([^<]*)</.exec(form)?.[1] ?? ""); eq(msg, TR("th")("setup.fe.fromWeekday"), "ข้อความใต้ช่องวันเริ่ม"); ok(msg !== TR("th")("setup.fe.from"), "ใช้ข้อความรายวัน");
      livePress(propsByTid(`trips-setup-f-weekday-${wdOf(from)}`), "วันของวันเริ่ม"); liveWrap(s);
      const r2 = await liveSubmit(s); const ps = await prodsIn("x1h"); ok(ps.length === n0 + 1 && (await futureDeps(ps[ps.length - 1]!.id)) > 0 && okBar(r2.after) !== "", `ตัวควบคุม: สินค้า ${ps.length - n0} · แถบ "${okBar(r2.after)}"`);
    });
  });

  const X4: [string, string, Rec, Partial<UiForm>, string[], string][] = [
    ["title", "ชื่อ 161 ตัว", { titleTh: "ก".repeat(161) }, { title: "ก".repeat(161) }, ["titleTh"], "server"],
    ["adult", "ราคาผู้ใหญ่ ฿1,000,000", { adultPriceSatang: 100_000_000 }, { adult: "1000000" }, ["adultPriceSatang"], "server"],
    ["child", "ราคาเด็ก ฿1,000,000", { childPriceSatang: 100_000_000 }, { child: "1000000" }, ["childPriceSatang"], "server"],
    ["capacity", "ความจุ 1000", { capacity: 1000 }, { capacity: "1000" }, ["capacity"], "client"],
    ["time", "เวลาไม่ลง 15 นาที (08:10)", { startHhmm: "08:10", endHhmm: "11:00" }, { start: "08:10" }, ["startHhmm", "endHhmm"], "client"],
    ["days", "รายสัปดาห์ไม่เลือกวัน", { rule: { kind: "WEEKLY", weekdays: [] } }, { weekly: [] }, ["rule"], "client"],
    ["from", "วันเริ่มเกินช่วงเปิดขาย", { dateFrom: ymdAdd(TODAY, 91) }, { from: ymdAdd(TODAY, 91) }, ["dateFrom"], "server"],
  ];
  await group("X4", "X4 ข้อผิด INVALID_INPUT ชี้ช่อง (มติรอบ 12)", pageBuilt, async () => {
    for (const [i, [k, what, svcO, , fields]] of X4.entries()) await st(`X4-${i + 1}`, `[service] ${k}: ${what} ⇒ INVALID_INPUT · details.field ∈ ${fields.join("|")} · ไม่เขียนอะไร`, async () => {
      needX(); const f0 = await fingerprint([tX]); const r = await svc("createSetupProduct", XCTX(), { unitId: U.x4!.id, clientToken: tokX(), ...SVCF(svcO) });
      ok(r.ok === false && r.code === "INVALID_INPUT" && fields.includes(String(asRec(r.details)?.field)), `ได้ ${fmt(r)}`); eq(fpDiff(f0, await fingerprint([tX])), [], "แถวเปลี่ยน");
    });
    for (const [i, [k, what, , uiO, , path]] of X4.entries()) await st(`X4-${i + 8}`, `[render${path === "server" ? "+action" : ""}] ${what} ⇒ ฟอร์มขั้น 2 ทำเครื่องหมายเฉพาะช่อง ${k}: aria-invalid="true" ในก้อน trips-setup-f-${k === "time" ? "start/end" : k === "days" ? "rule (ข้อความเท่านั้น)" : k} เท่านั้น · ข้อความ setup.fe.${k} ใต้ช่อง (id trips-setup-fe-${k}) เป็นข้อความรายช่องเดียว · ไม่สร้างสินค้า`, async () => {
      needX(); const n0 = (await prodsIn("x4")).length; const s = await liveOpen("xowner", "x4", { step: "2" }, "th"); ok(has(s.html, "trips-setup-form"), "ไม่มีฟอร์ม");
      liveFill(s, UIF({ title: `ทริป X4 ${k}`, ...uiO })); const { after } = await liveSubmit(s); const form = byTestid(after, "trips-setup-form");
      const ids = [...form.matchAll(/id="(trips-setup-fe-[a-z]+)"/g)].map((m) => m[1]); eq(ids, [`trips-setup-fe-${k}`], "ข้อความรายช่องที่แสดง");
      const msg = /id="trips-setup-fe-[a-z]+"[^>]*>([^<]*)</.exec(form)?.[1] ?? ""; eq(decode(msg), TR("th")(`setup.fe.${k}`), "ข้อความใต้ช่อง");
      const holders = k === "time" ? ["trips-setup-f-start", "trips-setup-f-end"] : k === "days" ? [] : [`trips-setup-f-${k}`];
      for (const id of holders) ok(/aria-invalid="true"/.test(byTestid(form, id)), `${id} ไม่มี aria-invalid="true"`);
      eq((form.match(/aria-invalid="true"/g) ?? []).length, holders.length, "จำนวนช่องที่ aria-invalid");
      if (k === "days") ok(byTestid(form, "trips-setup-f-rule").includes(`id="trips-setup-fe-days"`), "ข้อความวันไม่อยู่ในกลุ่มวัน");
      eq((await prodsIn("x4")).length, n0, "สินค้าใหม่");
    });
    await st("X4-15", "[render] กติกา 15 นาที (setup.f.timeRule) อยู่ใต้ช่องเวลา (หลัง trips-setup-f-end ก่อน trips-setup-f-rule) ทั้ง th/en · en ไม่มีอักษรไทย", async () => {
      needX();
      for (const l of ["th", "en"] as const) {
        const h = byTestid(await setupPageX(l), "trips-setup-form"); const t = TR(l)("setup.f.timeRule"); const i = h.indexOf(t.replace(/&/g, "&amp;")), e = h.indexOf('data-testid="trips-setup-f-end"'), r = h.indexOf('data-testid="trips-setup-f-rule"');
        ok(t && !t.startsWith("setup.") && i > e && e > 0 && i < r, `${l}: ตำแหน่ง timeRule=${i} end=${e} rule=${r}`); if (l === "en") ok(!THAI.test(t), "en มีไทย");
      }
    });
  });
  async function setupPageX(l: "th" | "en"): Promise<string> { const r = await renderPage(PAGE, "/trips/setup", "xowner", "x4", { step: "2" }, l); ok(!r.err, `หน้า throw: ${r.err.slice(0, 100)}`); return r.html; }

  // ═══════════════ XV: X3 X5 X6 X7 (ที่ตรวจได้จาก html/ซอร์ส) ═══════════════
  await group("XV", "X3 X5 X6 X7 จาก html ที่เรนเดอร์ (มติรอบ 12–13)", pageBuilt, async () => {
    await st("XV-1", "[code] X3: ป้ายระหว่างรอ setup.creating มีทั้ง th/en (ต่างจากป้าย next.3 · en ไม่มีไทย) · ข้อความ NET (หมดเวลา/เน็ตหลุด) มี · ซอร์สขั้น 2 ใช้ creating ทั้งปุ่มสร้างและปุ่มทำต่อ", () => {
      for (const l of ["th", "en"] as const) { const c = TR(l)("setup.creating"); ok(c && !c.startsWith("setup.") && c !== TR(l)("setup.next.3") && (l === "th" || !THAI.test(c)), `${l}: creating="${c}"`); ok(!TR(l)("setup.err.NET").startsWith("setup."), `${l}: ไม่มี err.NET`); }
      const src = stripComments(read(C + "SetupStepProduct.tsx")); eq((src.match(/t\("setup\.creating"\)/g) ?? []).length >= 2, true, "creating ในปุ่มสร้าง + ปุ่มทำต่อ");
    });
    for (const l of ["th", "en"] as const) await st(`XV-2${l}`, `[render+action] X5 ${l}: เจ้าของกดการ์ดประเภทอื่นบนหน่วยที่มีแม่แบบ ⇒ แผ่นยืนยัน trips-setup-type-confirm มีปุ่ม 2 ปุ่ม (ยกเลิก · เปลี่ยน) ไม่มีปุ่มปิด · ค่าในแต่ละแถวอ่านออก: ไม่ใช่ "…" ล้วน · ไม่มี "… → …" · ไม่มี ✓ · ไม่เขียนอะไร`, async () => {
      needX(); const f0 = await fingerprint([tX]); const s = await liveOpen("xowner", "x4", { step: "1" }, l);
      await liveClickAct(s, propsByTid("trips-setup-type-DAY_TOUR"), "การ์ด DAY_TOUR"); const h = await settle(s, (x) => has(x, "trips-setup-type-confirm") || !isDisabled(byTestid(x, "trips-setup-type-DAY_TOUR")), 60_000);
      const dlg = byTestid(h, "trips-setup-type-confirm"); ok(dlg, `ไม่มีแผ่นยืนยัน: ${unent(h).slice(0, 200)}`);
      const btns = [...dlg.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)].map((m) => unent(m[1] ?? "")); eq(btns.length, 2, `ปุ่มในแผ่น (${fmt(btns)})`); ok(!btns.some((b) => /^(ปิด|close|×|✕)$/i.test(b)), `มีปุ่มปิด: ${fmt(btns)}`);
      const rows = testidsWithPrefix(dlg, "trips-setup-type-change-"); ok(rows.length > 0, "ไม่มีแถวเปลี่ยน");
      const bad: string[] = [];
      for (const id of rows) { const fr = byTestid(dlg, id); const dds = [...fr.matchAll(/<dd\b[^>]*>([\s\S]*?)<\/dd>/g)].map((m) => unent(m[1] ?? "")).filter((x) => x !== "→"); const t = unent(fr);
        if (dds.some((x) => x === "" || /^…$|^\.\.\.$/.test(x.replace(/^→\s*/, ""))) || /…\s*→\s*…/.test(t) || /✓/.test(t)) bad.push(`${id}: ${t.slice(0, 80)}`); }
      ok(bad.length === 0, bad.slice(0, 3).join(" · ")); eq(fpDiff(f0, await fingerprint([tX])), [], "แถวเปลี่ยน (เปิดแผ่นยืนยันไม่เขียน)");
    });
    await st("XV-3", "[render] X6 สกุลเงินนำหน้า: ช่องราคาผู้ใหญ่/เด็กของขั้น 2 มีตัวนำหน้า th \"฿\" · en \"THB\" (en ไม่มี ฿) อยู่ก่อน <input> · ยอดในการ์ดตัวอย่าง th \"฿9,450\" · en \"THB 9,450\"", async () => {
      needX();
      for (const [l, cur] of [["th", "฿"], ["en", "THB"]] as const) {
        const h = await setupPageX(l);
        for (const id of ["trips-setup-f-adult", "trips-setup-f-child"]) { const fr = byTestid(h, id); const i = fr.indexOf("<input"); const pre = unent(fr.slice(0, i)); ok(i > 0 && pre.endsWith(cur) && (l === "th" || !fr.includes("฿")), `${l} ${id}: ก่อนช่อง="${pre.slice(-30)}"`); }
      }
      ok(PREVIEW, "ไม่มีผล preview จาก PV-1"); const pc = PARTS_M.mod?.SetupPreviewCard;
      ok(unent(render(pc, { preview: PREVIEW }, "th")).includes("฿9,450"), "th ไม่มี ฿9,450"); const en = unent(render(pc, { preview: PREVIEW }, "en")); ok(/THB\s?9,450/.test(en) && !en.includes("฿"), `en: ${en.slice(0, 200)}`);
    });
    await st("XV-4", "[page] X6: การ์ดทริปค้าง (ข2 · หน่วย pend) ไม่มีปุ่ม \"ข้ามขั้นนี้\" (trips-setup-skip-step / ข้อความ setup.skipStep) · ตัวควบคุม: หน่วยมีทริปครบ (full) ยังมีปุ่มนั้น", async () => {
      needFx(); const h = await setupPage("owner", "pend", "2"); ok(has(h, "trips-setup-pending-product"), "ไม่มีการ์ดทริปค้าง (ตัวควบคุม)");
      ok(!has(h, "trips-setup-skip-step") && !unent(h).includes(FTH["setup.skipStep"] ?? "∅"), "มีปุ่มข้ามขั้นนี้");
      ok(has(await setupPage("owner", "full", "2"), "trips-setup-skip-step"), "ตัวควบคุม: หน่วยมีทริปครบไม่มีปุ่มข้ามขั้นนี้");
    });
    for (const l of ["th", "en"] as const) await st(`XV-5${l}`, `[page] X7 ${l}: หัวการ์ดค่าเริ่มต้นกับแถบพับใช้กาลเดียวกัน — ยังไม่เลือกประเภท (หน่วย xnew) ทั้งคู่ "จะ"/"will" · เลือกแล้ว (หน่วย x4) ทั้งคู่ "แล้ว"/ไม่มี "will" · ข้อความสองสถานะต่างกัน`, async () => {
      needX(); const parts = async (unit: string) => { const r = await renderPage(PAGE, "/trips/setup", "xowner", unit, { step: "1" }, l); ok(!r.err, r.err); const c = byTestid(r.html, "trips-setup-defaults"); ok(c, `${unit}: ไม่มีการ์ดค่าเริ่มต้น`); return { title: unent(/<h2\b[^>]*>([\s\S]*?)<\/h2>/.exec(c)?.[1] ?? ""), fold: unent(/<button\b[^>]*aria-expanded[^>]*>([\s\S]*?)<\/button>/.exec(c)?.[1] ?? "") }; };
      const will = await parts("xnew"), done = await parts("x4"); const all = fmt({ will, done });
      ok(will.title && will.fold && done.title && done.fold, `อ่านหัว/แถบพับไม่ได้: ${all}`);
      if (l === "th") ok(/จะ/.test(will.title) && /จะ/.test(will.fold) && /แล้ว/.test(done.title) && /แล้ว/.test(done.fold) && !/จะ/.test(done.fold), all);
      else ok(/\bwill\b/i.test(will.title) && /\bwill\b/i.test(will.fold) && !/\bwill\b/i.test(done.title) && !/\bwill\b/i.test(done.fold), all);
      ok(will.fold !== done.fold, `แถบพับสองสถานะเหมือนกัน: ${all}`);
      // ORACLE-EDIT รอบ 5 (มติรอบ 14 Y3): ข้อความต้นทางของแถบพับสองสถานะต่างกันในภาษานี้ (n เดียวกัน) — ไทยต่างอยู่แล้ว · อังกฤษต้องต่างด้วย
      for (const n of [1, 12]) { const a = TR(l)("setup.defaults.fold", { n }), d = TR(l)("setup.defaults.foldDone", { n }); ok(a && d && !a.startsWith("setup.") && !d.startsWith("setup.") && a !== d, `${l} n=${n}: fold="${a}" foldDone="${d}"`); }
    });
    await st("XV-6", "[pure] X7 setup.v.cutoff: en 1 ⇒ \"1 day\" (ไม่ใช่ \"1 days\") · 2 ⇒ \"2 days\" · th มีตัวคั่น \"18:00 · 1 วันก่อน\" · ตัวควบคุม: แถวปิดรับของการ์ดค่าเริ่มต้น (หน่วย x4 en) = ข้อความจากค่าจริง", async () => {
      const en1 = TR("en")("setup.v.cutoff", { hm: "18:00", days: 1 }), en2 = TR("en")("setup.v.cutoff", { hm: "18:00", days: 2 }), th1 = TR("th")("setup.v.cutoff", { hm: "18:00", days: 1 });
      ok(/\b1 day\b/.test(en1) && !/1 days/.test(en1) && /\b2 days\b/.test(en2), `en: "${en1}" · "${en2}"`); ok(th1.includes("18:00 · 1 วันก่อน"), `th: "${th1}"`);
      needX(); const vm = await vmOf("xowner", "x4"); const c = asRec(asArr(vm.defaults).find((d) => d.key === "trips.sell.cutoff")?.value);
      if (c && typeof c.daysBefore === "number" && c.daysBefore > 0 && typeof c.atMin === "number") {
        const hm = `${String(Math.floor(c.atMin / 60)).padStart(2, "0")}:${String(c.atMin % 60).padStart(2, "0")}`; const want = TR("en")("setup.v.cutoff", { hm, days: c.daysBefore });
        const r = await renderPage(PAGE, "/trips/setup", "xowner", "x4", { step: "1" }, "en"); ok(unent(byTestid(r.html, "trips-setup-default-trips.sell.cutoff")).includes(want), `แถวปิดรับ en ไม่มี "${want}"`);
      }
    });
    await st("XV-7", "[render+action] X7 ปุ่มคัดลอกบน http (ไม่มี navigator.clipboard · execCommand ล้ม) ⇒ แสดง setup.link.manual (role=status) · คีย์มีทั้ง th/en · en ไม่มีไทย · ซอร์สเลือกข้อความลิงก์ให้ (selectAllChildren/Range)", async () => {
      for (const l of ["th", "en"] as const) { const m = TR(l)("setup.link.manual"); ok(m && !m.startsWith("setup.") && (l === "th" || !THAI.test(m)), `${l}: "${m}"`); }
      ok(/selectAllChildren|createRange|\.select\(\)/.test(stripComments(read(C + "SetupStepLink.tsx"))), "ไม่มีทางเลือกข้อความให้");
      needFx(); const s = await liveOpen("rowner", "rsc", { step: "4" }, "th"); ok(has(s.html, "trips-setup-copy"), "ไม่มีปุ่มคัดลอก (ตัวควบคุม)");
      const cp = propsByTid("trips-setup-copy"); const btn = typeof cp?.onClick === "function" ? cp : kids(cp).find((x) => typeof x.onClick === "function");
      withBrowser(s, () => livePress(btn, "คัดลอก")); const h = liveWrap(s);
      ok(unent(h).includes(TR("th")("setup.link.manual")), `ไม่มีข้อความทางสำรอง: ${unent(byTestid(h, "trips-setup-link")).slice(0, 200)}`);
    });
  });

  // ═══════════════ ORACLE-EDIT รอบ 6 (ผู้เขียนข้อสอบ · มติรอบ 15 Z1–Z5) ═══════════════
  const RULING15 = {
    horizonOff: { th: "ร้านนี้ปิดการสร้างรอบล่วงหน้าไว้ ตัวช่วยจึงสร้างรอบให้ไม่ได้ — เปิดที่ ตั้งค่า › การขาย แล้วกลับมาทำต่อ", en: "This shop has turned off creating departures in advance, so the helper cannot create departures — turn it on in Settings › Selling, then come back" },
    fromWeekday: { th: "วันที่เลือกออกไม่มีในช่วงเปิดขาย — เลื่อนวันเริ่มให้เร็วขึ้น หรือเลือกวันเพิ่ม", en: "None of the selected days falls within the sales window — start earlier or pick more days" },
    lostNotSaved: { th: "เลขที่คุณกรอกไม่ได้ถูกบันทึก", en: "The number you entered was not saved" },
  } as const;
  const RULING16 = { tokenDoneNotSaved: { th: "ค่าที่แก้ครั้งนี้ไม่ได้ถูกบันทึก — แก้ได้ที่หน้าสินค้า", en: "The values you just changed were not saved — edit them on the product page" } } as const; // ORACLE-EDIT รอบ 7
  const hzSet = async (unitKey: string, value: unknown) => {
    const u = U[unitKey]!; await pool.query(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = 'trips.sell.departureHorizonDays' AND scope = 'UNIT' AND "scopeId" = $2`, [u.tenant, u.id]);
    if (value !== undefined) await insertRow("SettingValue", { id: rid("sv"), tenantId: u.tenant, key: "trips.sell.departureHorizonDays", scope: "UNIT", scopeId: u.id, value: JSON.stringify(value), effectiveFrom: new Date("1970-01-01T00:00:00Z"), updatedAt: new Date() });
  };
  const classOf = (frag: string) => (/^<\w+\b[^>]*\sclass="([^"]*)"/.exec(frag)?.[1] ?? "").split(/\s+/).filter(Boolean);
  await group("Z", "มติรอบ 15 Z1–Z5 (จอ 390 · ร้านปิดการสร้างรอบล่วงหน้า · ไม่มีทริปซ้ำหลัง TOKEN_DONE · ข้อความ/ช่อง · ผู้แพ้พร้อมเพย์)", pageBuilt, async () => {
    await st("Z-0", "[code] คีย์ใหม่ setup.err.horizonOff · setup.fe.fromWeekday · setup.pay.lostNotSaved · setup.err.STATE_CONFLICT มีทั้ง th/en · ข้อความ horizonOff/fromWeekday/lostNotSaved ตรงตัวตามมติ · en ไม่มีอักษรไทย · STATE_CONFLICT อยู่ใน SETUP_ERROR_CODES (คำต้องห้าม = TX-5)", () => {
      for (const l of ["th", "en"] as const) {
        for (const k of ["horizonOff", "fromWeekday", "lostNotSaved"] as const) { const key = k === "fromWeekday" ? "setup.fe.fromWeekday" : k === "lostNotSaved" ? "setup.pay.lostNotSaved" : "setup.err.horizonOff"; eq(TR(l)(key), RULING15[k][l], `${l} ${key}`); }
        const sc = TR(l)("setup.err.STATE_CONFLICT"); ok(sc && !sc.startsWith("setup."), `${l}: ไม่มี setup.err.STATE_CONFLICT`);
        if (l === "en") for (const k of ["setup.err.horizonOff", "setup.fe.fromWeekday", "setup.pay.lostNotSaved", "setup.err.STATE_CONFLICT"]) ok(!THAI.test(TR("en")(k)), `en ${k} มีอักษรไทย`);
      }
      ok(SETUP_CODES.includes("STATE_CONFLICT"), "SETUP_ERROR_CODES ไม่มี STATE_CONFLICT");
      for (const l of ["th", "en"] as const) eq(TR(l)("setup.err.tokenDoneNotSaved"), RULING16.tokenDoneNotSaved[l], `${l} setup.err.tokenDoneNotSaved (มติรอบ 16 Z3b)`); ok(!THAI.test(TR("en")("setup.err.tokenDoneNotSaved")), "en tokenDoneNotSaved มีอักษรไทย"); // ORACLE-EDIT รอบ 7
    });
    // ORACLE-EDIT รอบ 7 (มติรอบ 16 Z1b): ป้ายราคาเด็กเป็นบรรทัดช่วยใต้ช่องทุกความกว้าง — ไม่มีคลาสลอยที่ breakpoint ใดเลย
    const POS = /^(absolute|fixed|sticky|inset-|-?top-|-?right-|-?bottom-|-?left-|-m[tblrxy]?-)/;
    const floatsAt = (cls: string[]) => cls.filter((c) => POS.test(c.split(":").pop() ?? ""));
    const rowAt = (cls: string[]) => cls.filter((c) => /^(flex-row|grid-cols-)/.test(c.split(":").pop() ?? ""));
    await st("Z1-1", "[page] Z1b ป้าย \"70% ของผู้ใหญ่\" ทุกความกว้าง: ลำดับ DOM ช่องก่อนป้าย · กล่องเป็น flex-col ไม่มี flex-row/grid-cols ที่ breakpoint ใด · ป้ายไม่มีคลาสลอย (absolute/fixed/sticky/inset/top/right/bottom/left/margin ลบ) ทั้งแบบไม่มีและมี prefix (sm: md: lg: xl: …) · th/en · ตัวควบคุม: ป้ายสมมุติ sm:absolute · lg:absolute lg:right-2 · กล่อง lg:flex-row ⇒ ถูกจับ", async () => {
      eq([floatsAt(["text-sm", "sm:absolute"]), floatsAt(["lg:absolute", "lg:right-2", "text-sm"]), floatsAt(["text-sm", "sm:px-1.5"]), rowAt(["flex", "flex-col", "lg:flex-row"])], [["sm:absolute"], ["lg:absolute", "lg:right-2"], [], ["lg:flex-row"]], "ตัวควบคุมตัวจับ");
      needX();
      for (const l of ["th", "en"] as const) {
        const h = await setupPageX(l); const blk = byTestid(byTestid(h, "trips-setup-form"), "trips-setup-f-child"); ok(blk, `${l}: ไม่มี trips-setup-f-child`);
        const pct = (await vmOf("xowner", "x4")).childPct; ok(typeof pct === "number", "หน่วย x4 ไม่มี childPct (ตัวควบคุม)");
        const hint = TR(l)("setup.f.childPct", { pct }).replace(/&/g, "&amp;"); const hi = blk.indexOf(hint); ok(hi > 0, `${l}: ไม่มีป้าย "${hint}"`);
        const ii = blk.indexOf("<input"); ok(ii > 0 && ii < hi, `${l}: ป้ายอยู่ก่อนช่อง (input ${ii} · ป้าย ${hi})`);
        const hcls = classOf(blk.slice(blk.lastIndexOf("<span", hi))); const bcls = classOf(blk.slice(blk.indexOf("<span"))); // กล่องแรกในป้ายช่องเด็ก (ห่อ BahtInput + ป้าย)
        eq(floatsAt(hcls), [], `${l}: คลาสลอยของป้าย (ทุก breakpoint)`);
        ok(bcls.includes("flex-col") && rowAt(bcls).length === 0, `${l}: กล่องช่องเด็กไม่ซ้อนลงทุกความกว้าง: ${bcls.join(" ")}`);
        eq(floatsAt(bcls).filter((c) => c !== "relative"), [], `${l}: คลาสลอยของกล่อง`);
      }
    });
    await st("Z1-2", "[page] Z1(ข) ช่องเวลา: input ของ trips-setup-f-start/f-end มี w-full min-w-0 · padding แนวนอน ≤ px-1.5 · ไม่มีความกว้างตายตัว (w-[…]/min-w-[…]/w-<n>) · ป้ายห่อ min-w-0 flex-1 (การตัดตัวอักษรจริงเป็นพิกเซลวัดไม่ได้โดยไม่มีเบราว์เซอร์ — ตรวจที่นักล่า/ผู้คุม)", async () => {
      needX(); const form = byTestid(await setupPageX("th"), "trips-setup-form");
      for (const id of ["trips-setup-f-start", "trips-setup-f-end"]) {
        const lab = byTestid(form, id); const lc = classOf(lab); ok(lc.includes("min-w-0") && lc.includes("flex-1"), `${id}: ป้ายห่อ ${lc.join(" ")}`);
        const ic = classOf(lab.slice(lab.indexOf("<input"))); ok(ic.includes("w-full") && ic.includes("min-w-0"), `${id}: input ${ic.join(" ")}`);
        const px = ic.filter((c) => /^px-/.test(c)); ok(px.length > 0 && px.every((c) => ["px-0", "px-0.5", "px-1", "px-1.5"].includes(c)), `${id}: padding แนวนอน ${px.join(" ") || "(ค่าเดิมของ .input)"}`);
        eq(ic.filter((c) => /^(min-w-\[|w-\[|w-\d|min-w-[1-9])/.test(c)), [], `${id}: ความกว้างตายตัว`);
      }
    });
    // ── Z2 ──
    let z2Html = ""; void z2Html;
    await st("Z2-1", "[service] ร้านปิดการสร้างรอบล่วงหน้า (หน่วย x2s · departureHorizonDays = null) · สร้างใหม่ (token ใหม่ · รายวันและรายสัปดาห์) ⇒ STATE_CONFLICT · details.reason = HORIZON_OFF · ลายนิ้วมือทั้งร้านไม่เปลี่ยน · ไม่มีสินค้าใหม่ · ตัวควบคุม: คืนค่า horizon (ลบค่าของหน่วย ⇒ ค่าแม่แบบ) ข้อมูลเดียวกัน ⇒ ok · รอบ > 0 · หน้า setup ขั้น 2 data-state = DONE", async () => {
      needX(); await hzSet("x2s", null); ok((await vmOf("xowner", "x2s")).horizonDays === null, "ตัวควบคุม: vm.horizonDays ไม่เป็น null หลังตั้ง");
      const INP: Rec[] = [SVCF({ titleTh: "ทริป Z2 รายวัน" }), SVCF({ titleTh: "ทริป Z2 รายสัปดาห์", rule: { kind: "WEEKLY", weekdays: [0, 1, 2, 3, 4, 5, 6] } })];
      for (const o of INP) {
        const f0 = await fingerprint([tX]); const r = await svc("createSetupProduct", XCTX(), { unitId: U.x2s!.id, clientToken: tokX(), ...o });
        ok(r.ok === false && r.code === "STATE_CONFLICT" && asRec(r.details)?.reason === "HORIZON_OFF", `${o.titleTh}: ${fmt(r)}`);
        eq(fpDiff(f0, await fingerprint([tX])), [], `${o.titleTh}: แถวเปลี่ยน`);
      }
      eq((await prodsIn("x2s")).length, 0, "สินค้าในหน่วย");
      await hzSet("x2s", undefined); const c = await svc("createSetupProduct", XCTX(), { unitId: U.x2s!.id, clientToken: tokX(), ...INP[0]! });
      ok(c.ok === true && (await futureDeps(String(c.productId))) > 0, `ตัวควบคุม (คืน horizon): ${fmt(c)}`);
      const h = (await renderPage(PAGE, "/trips/setup", "xowner", "x2s", { step: "2" }, "th")).html; eq(attrOf(byTestid(h, "trips-setup-step-2"), "data-state"), "DONE", "ตัวควบคุม: ขั้น 2 เสร็จเมื่อมีทริปที่มีรอบ");
    });
    for (const l of ["th", "en"] as const) await st(`Z2-2${l}`, `[render+action] ${l}: หน่วย x2h (horizon null) กรอกฟอร์มแล้วกด "ต่อไป" ⇒ ข้อความ setup.err.horizonOff ตรงตัวตามมติ · ไม่มีสินค้า · ลายนิ้วมือไม่เปลี่ยน · ค่าที่กรอกคงอยู่ · ไม่มีปุ่ม/การ์ด "ทำต่อ" (trips-setup-resume · trips-setup-pending-product) · ไม่มีแถบ ✓ · หลังโหลดหน้าใหม่ ขั้น 2 data-state ≠ DONE และยังมีฟอร์ม`, async () => {
      needX(); await hzSet("x2h", null); const s = await liveOpen("xowner", "x2h", { step: "2" }, l); ok(has(s.html, "trips-setup-form"), "ไม่มีฟอร์ม");
      const F = UIF({ title: `ทริป Z2 จอ ${l}`, adult: "2500", capacity: "8", start: "07:45", end: "12:15", from: TOMORROW });
      const f0 = await fingerprint([tX]); liveFill(s, F); const { after } = await liveSubmit(s);
      ok(unent(after).includes(RULING15.horizonOff[l]), `ไม่มีข้อความ horizonOff: ${unent(byTestid(after, "trips-setup-form")).slice(-300)}`);
      eq((await prodsIn("x2h")).length, 0, "สินค้าในหน่วย"); eq(fpDiff(f0, await fingerprint([tX])), [], "แถวเปลี่ยน");
      ok(!has(after, "trips-setup-resume") && !has(after, "trips-setup-pending-product") && !has(s.pre, "trips-setup-resume"), "มีปุ่ม/การ์ดทำต่อ");
      ok(okBar(after) === "" && okBar(s.pre) === "", `มีแถบ ✓: "${okBar(after)}"`);
      ok(!unent(after).includes(RULING16.tokenDoneNotSaved[l]), "ข้อผิดอื่น (HORIZON_OFF) แสดง tokenDoneNotSaved (มติรอบ 16 Z3b · ตัวควบคุม)"); // ORACLE-EDIT รอบ 7
      eq(["trips-setup-f-title", "trips-setup-f-adult", "trips-setup-f-capacity", "trips-setup-f-start", "trips-setup-f-end", "trips-setup-f-from"].map(valIn), [F.title, "2,500", F.capacity, F.start, F.end, TOMORROW], "ค่าที่กรอกหลังถูกปฏิเสธ");
      await liveLoad(s); const h2 = liveWrap(s); ok(attrOf(byTestid(h2, "trips-setup-step-2"), "data-state") !== "DONE", `หลังโหลดใหม่ขั้น 2 = ${attrOf(byTestid(h2, "trips-setup-step-2"), "data-state")}`);
      ok(has(h2, "trips-setup-form") && !has(h2, "trips-setup-pending-product"), "หลังโหลดใหม่ไม่มีฟอร์ม/มีการ์ดทริปค้าง");
    });
    await st("Z2-3", "[service · สังเกต] ทำต่อทริปครึ่งทาง (หน่วย x2r · DRAFT มีตัวเลือก+ราคา ไม่มีกฎรอบ) ภายใต้ horizon null ⇒ ไม่ผ่านจุดตรวจใหม่ (ผลไม่ใช่ STATE_CONFLICT/HORIZON_OFF) · ไม่ throw · ผลเป็นรหัสในชุด SETUP_ERROR_CODES หรือ ok · ไม่มีสินค้าใหม่ · บันทึกผลที่เห็นใน INFO", async () => {
      needX(); await hzSet("x2r", null); const p = await mkProd("Z2R", "x2r", { status: "DRAFT" });
      const r = await svc("createSetupProduct", XCTX(), { unitId: U.x2r!.id, resumeProductId: p.id, ...SVCF({ titleTh: p.title }) });
      const sh = await shapeOf(p.id); const n = await futureDeps(p.id);
      INFO.push(`Z2-3 ทำต่อภายใต้ horizon null: ${fmt(r.ok === true ? { ok: true, resumed: r.resumed, departuresCreated: r.departuresCreated, departuresTotal: r.departuresTotal } : { ok: false, code: r.code, details: r.details })} · กฎรอบ ${sh?.s} · รอบ ${n}`);
      ok(r.ok !== "THROW" && r.ok !== "NONE", `throw: ${fmt(r)}`); ok(!(r.code === "STATE_CONFLICT" && asRec(r.details)?.reason === "HORIZON_OFF"), "ทางทำต่อถูกจุดตรวจใหม่ปฏิเสธ (มติ: ทำต่อเหมือนเดิม)");
      ok(r.ok === true || SETUP_CODES.includes(String(r.code)), `รหัสนอกชุด: ${fmt(r)}`); eq((await prodsIn("x2r")).length, 1, "สินค้าในหน่วย");
    });
    // ── Z3 ──
    await st("Z3-1", "[render+action] ลำดับ: เปิดขั้น 2 (ว่าง) · สร้างด้วย token tA (คำตอบหาย) · แก้ราคาผู้ใหญ่ · กด \"ต่อไป\" ⇒ TOKEN_DONE · ปุ่มหลัก trips-setup-next = ลิงก์ ?step=3 (ไม่มี onClick) · กดปุ่มหลักอีกครั้ง (ถ้ากดได้) ⇒ ทริปชื่อนั้นยัง 1 แถว · ตัวควบคุม: กด \"เพิ่มทริปใหม่ด้วยตัวช่วย\" ⇒ token ใหม่ ≠ tA · กรอก/กด ⇒ ทริปที่สองถูกสร้าง (รอบ > 0 · แถบ ✓)", async () => {
      needX(); const s = await liveOpen("xowner", "x3", { step: "2" }, "th"); ok(has(s.html, "trips-setup-form"), "ไม่มีฟอร์ม");
      const T = "ทริป Z3 คำตอบหาย"; const tA = tokX(); s.storage.set(tokKey("x3"), tA);
      const r1 = await svc("createSetupProduct", XCTX(), { unitId: U.x3!.id, clientToken: tA, ...SVCF({ titleTh: T }) }); ok(r1.ok === true, `สร้าง: ${fmt(r1)}`);
      const count = async () => (await prodsIn("x3")).filter((p) => asRec(p.title)?.th === T).length;
      liveFill(s, UIF({ title: T, adult: "1300" })); const a1 = await liveSubmit(s);
      ok(unent(a1.after).includes(head(TR("th")("setup.err.TOKEN_DONE"))), `ไม่มี TOKEN_DONE: ${unent(a1.after).slice(-300)}`); eq(await count(), 1, "หลังกดครั้งแรก");
      // ORACLE-EDIT รอบ 7 (มติรอบ 16 Z3b): ข้อความเดิม + " · " + setup.err.tokenDoneNotSaved (ตรงตัวตามมติ)
      const tdWant = `${TR("th")("setup.err.TOKEN_DONE")} · ${RULING16.tokenDoneNotSaved.th}`; ok(unent(a1.after).includes(tdWant), `ไม่มี "${tdWant}": ${unent(a1.after).slice(-400)}`);
      let h = liveWrap(s); const nx = propsByTid("trips-setup-next"); const nh = byTestid(h, "trips-setup-next");
      ok(nh.startsWith("<a") && (attrOf(nh, "href") ?? "").endsWith("/trips/setup?step=3"), `ปุ่มหลักหลัง TOKEN_DONE: ${nh.slice(0, 160)}`);
      if (typeof nx?.onClick === "function") { await liveClickAct(s, nx, "ปุ่มหลัก"); await settle(s, idle("th")); }
      ok(typeof nx?.onClick !== "function", "ปุ่มหลักยังเป็นปุ่มสั่งสร้าง (onClick)"); eq(await count(), 1, "หลังกดปุ่มหลักอีกครั้ง");
      eq((await prodsIn("x3")).length, 1, "สินค้าทั้งหน่วย");
      const addNew = TR("th")("setup.addNew"); const btn = LIVE.props.find((p) => typeof p.onClick === "function" && textOfKids(p.children).includes(addNew)); ok(btn, "ไม่มีปุ่มเพิ่มทริปใหม่ด้วยตัวช่วย");
      withBrowser(s, () => livePress(btn, "เพิ่มทริปใหม่ด้วยตัวช่วย")); h = liveWrap(s); ok(has(h, "trips-setup-form") && typeof propsByTid("trips-setup-next")?.onClick === "function", "กดเพิ่มทริปใหม่แล้วไม่มีฟอร์ม/ปุ่มสร้าง");
      ok(s.storage.get(tokKey("x3")) !== tA, "token เดิมยังอยู่หลังกดเพิ่มทริปใหม่");
      liveFill(s, UIF({ title: "ทริป Z3 ทริปที่สอง", adult: "900" })); const a2 = await liveSubmit(s);
      const ps = await prodsIn("x3"); const p2 = ps.find((p) => asRec(p.title)?.th === "ทริป Z3 ทริปที่สอง");
      ok(ps.length === 2 && p2 && (await futureDeps(p2.id)) > 0 && okBar(a2.after) !== "", `ตัวควบคุม: สินค้า ${ps.length} · แถบ "${okBar(a2.after)}"`); eq(await count(), 1, "ทริปชื่อแรกยัง 1");
    });
    // ── Z4 ──
    await st("Z4-1", "[service] เวลาจบก่อนเวลาเริ่ม (11:00 → 09:00) ⇒ INVALID_INPUT · details.field = endHhmm · ไม่เขียนอะไร · ตัวควบคุม: เวลาจบเท่าเวลาเริ่ม ⇒ endHhmm เช่นกัน · เวลาถูก ⇒ ok", async () => {
      needX();
      for (const [st0, en0] of [["11:00", "09:00"], ["10:00", "10:00"]] as const) {
        const f0 = await fingerprint([tX]); const r = await svc("createSetupProduct", XCTX(), { unitId: U.x4!.id, clientToken: tokX(), ...SVCF({ titleTh: `Z4 ${st0}-${en0}`, startHhmm: st0, endHhmm: en0 }) });
        ok(r.ok === false && r.code === "INVALID_INPUT" && asRec(r.details)?.field === "endHhmm", `${st0}→${en0}: ${fmt(r)}`); eq(fpDiff(f0, await fingerprint([tX])), [], "แถวเปลี่ยน");
      }
    });
    // ── Z5 ──
    for (const [l, uk, ok2] of [["th", "zp1", "zq1"], ["en", "zp2", "zq2"]] as const) await st(`Z5-${l}`, `[render+action] ${l}: ร้านใหม่ไม่มีบัญชีรับเงิน · เปิดขั้น 3 แท็บหนึ่ง · อีกแท็บตั้งพร้อมเพย์ก่อน (บริการ) · แท็บแรกกรอกเลขอื่นกดบันทึก ⇒ ข้อความ setup.err.RECEIVER_EXISTS + " · " + setup.pay.lostNotSaved (ตรงตัวตามมติ) ทั้งก่อนและหลังโหลดสถานะใหม่ · เลขในฐาน = เลขของผู้ชนะ`, async () => {
      needX(); ok(U[uk] && USR[ok2], `ไม่มีฟิกซ์เจอร์ร้าน ${uk}`); ok(SSPAY, "โหลด SetupStepPay ไม่ได้ (เครื่องเรนเดอร์สด)"); const tid = U[uk]!.tenant;
      const s = await liveOpen(ok2, uk, { step: "3" }, l); const pp = byTestid(s.html, "trips-setup-promptpay"); ok(pp && inputsIn(pp).length >= 1, `ขั้น 3 ไม่มีช่องพร้อมเพย์: ${unent(pp).slice(0, 200)}`);
      const w = await svc("saveSetupPromptpay", CTX(ok2), { unitId: U[uk]!.id, promptpayId: "0811111111" }); ok(w.ok === true, `ผู้ชนะ: ${fmt(w)}`);
      const inp = kids(propsByTid("trips-setup-promptpay")).find((x) => x.inputMode === "numeric" && typeof x.onChange === "function"); ok(inp, "ไม่มีช่องเลข");
      (inp!.onChange as AnyFn)({ target: { value: "0822222222" }, currentTarget: { value: "0822222222" } }); liveWrap(s);
      const save = TR(l)("setup.pay.save"); const sb = kids(propsByTid("trips-setup-promptpay")).find((x) => typeof x.onClick === "function" && textOfKids(x.children).includes(save));
      const lost = RULING15.lostNotSaved[l]; const ex = head(TR(l)("setup.err.RECEIVER_EXISTS"));
      const direct = await runAction("saveSetupPromptpayAction", ok2, uk, { promptpayId: "0833333333" }); // ตัวควบคุม: action เดียวกันจากคำขอตรง ⇒ RECEIVER_EXISTS
      await liveClickAct(s, sb, "บันทึก"); const h0 = liveWrap(s); const busy0 = /disabled/.test(/<button\b[^>]*>[^<]*<\/button>\s*<\/section>/.exec(byTestid(h0, "trips-setup-promptpay"))?.[0] ?? "");
      let after = ""; try { after = await settle(s, (x) => unent(x).includes(lost) || unent(x).includes(ex) || has(x, "trips-setup-receiver"), 60_000); } catch (e) {
        throw new AssertFail(`${errMsg(e)} · action ตรง: ${fmt(direct)} · ปุ่มหลังกด disabled=${busy0} · จอ: "${unent(byTestid(liveWrap(s), "trips-setup-promptpay")).slice(0, 300)}" · ฐาน: ${fmt(await q(`SELECT "promptpayId" FROM "PaymentProfile" WHERE "tenantId" = $1`, [tid]))}`);
      }
      const want = `${TR(l)("setup.err.RECEIVER_EXISTS", { min: "", stage: "" })} · ${lost}`;
      ok(unent(s.pre).includes(want), `ก่อนโหลดใหม่ไม่มี "${want}": ${unent(byTestid(s.pre, "trips-setup-promptpay")).slice(0, 300)}`);
      ok(unent(after).includes(want), `หลังโหลดสถานะใหม่ไม่มี "${want}": ${unent(byTestid(after, "trips-setup-promptpay")).slice(0, 300)}`);
      eq((await q<{ p: string }>(`SELECT "promptpayId" AS p FROM "PaymentProfile" WHERE "tenantId" = $1`, [tid])).map((r) => r.p), ["0811111111"], "เลขในฐาน");
    });
  });

  livePatch(false); // ORACLE-EDIT รอบ 4: คืน useState/jsx เดิม
  await st("PC-6", "[db] ไม่มีคำขอใดออกนอกเครื่องตลอดการรัน", () => { eq(BLOCKED, [], "คำขอออกนอก"); });
  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const left = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]); const lu = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "User" WHERE email LIKE $1`, [`${EMAIL_PREFIX}%`]); console.log(`  ฟิกซ์เจอร์ค้างหลังลบ: ${left[0]?.n ?? "?"} ร้าน · ${lu[0]?.n ?? "?"} ผู้ใช้`); } catch { /* */ }
  try { const dbm = await tryImport("@/lib/core/db"); const p = asRec(dbm.mod?.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } catch { /* */ }
  await pool.end().catch(() => undefined);
  try { await qcPrisma.$disconnect(); } catch { /* */ }
  globalThis.fetch = REAL_FETCH;
  for (const [k, v] of Object.entries(ENV_SAVED)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
}

const failed = cks.filter((c) => c.res === "FAIL"), skipped = cks.filter((c) => c.res === "SKIP");
const passed = cks.length - failed.length - skipped.length;
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-(\d+|X)$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
const notBuilt = failed.filter((c) => c.why.includes(NB)).map((c) => c.id);
const broken = failed.filter((c) => !notBuilt.includes(c.id) && (/^PC-/.test(c.id) || /-X$/.test(c.id) || c.id === "FATAL")).map((c) => c.id);
const otherRed = failed.filter((c) => !notBuilt.includes(c.id) && !broken.includes(c.id)).map((c) => c.id);
console.log(`\n===== QC TRIPS T1.9b · ตัวช่วยเปิดร้าน (จอ · ทางเข้า · ข้อความ · ทะเบียนปุ่ม) =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} · ข้าม ${skipped.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`แดง "ยังไม่สร้าง": ${notBuilt.join(" ") || "ไม่มี"} · พัง (ข้อสอบ/ฟิกซ์เจอร์): ${broken.join(" ") || "ไม่มี"} · แดงอื่น: ${otherRed.join(" ") || "ไม่มี"}`);
for (const i of INFO) console.log(`ℹ️ ${i}`);
console.log(`\nเหลือให้ด่านภาพ (ผู้คุม · visual-trips.mts ฉาก §8.3 เทียบ 14ข · P10: setup-step2 เทียบ ข0) + นักล่าเบราว์เซอร์ (§8.2): 390 ไม่เลื่อนแนวนอน · ปุ่มติดล่าง · การ์ดค่าเริ่มต้นพับ · ดับเบิลคลิก/รีโหลด/ปิดแท็บ ⇒ ทริปเดียว · ฉีดล้มหลังสร้างสินค้า ⇒ กล่อง partial · ลองเป็นลูกค้าไม่มีการจองในจอการจอง`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), notBuilt, broken, otherRed, skipped: skipped.map((c) => c.id), groups: groupsOut })}`);
process.exit(exitCode);
