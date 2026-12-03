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
/** [ไฟล์, ลบได้สูงสุด, เพิ่มได้สูงสุด] — ตาราง §2 รอบ b (ไฟล์ใหม่ = [ไฟล์, 0, บรรทัดสูงสุด]) · visual-trips −2 · ทะเบียนปุ่ม 0/600 = งบชั่วคราวของผู้เขียนข้อสอบ (ใบไม่ให้ตัวเลข · รอผู้คุม) */
const B_FILES: [string, number, number][] = [
  [PAGE, 0, 70], [TRIPS_INDEX, 2, 10], [UNIT_PAGE, 0, 1], [PROD_PAGE, 0, 6], [PS, 0, 6], [WIZ, 0, 220],
  [STEP_FILES[0], 0, 220], [STEP_FILES[1], 0, 220], [STEP_FILES[2], 0, 220], [STEP_FILES[3], 0, 220], [PARTS, 0, 200],
  [MSG_TH, 0, 260], [MSG_EN, 0, 260], [INV, 0, 600], [VIS, 2, 50], // ORACLE-EDIT รอบ 1: ข้อความ ≤ +260/−0 (มติรอบ 6 T1)
  [SVC_CORE, 2, 16], [SVC_MAIN, 2, 20], // ORACLE-EDIT รอบ 1: ข้อยกเว้นบริการรอบ b (มติรอบ 5 R1 + รอบ 6 T3 · รวมทั้งรอบ)
];
/** ไฟล์ของผู้เขียนข้อสอบ/ผู้คุม (ไม่นับเป็นการแตะของ builder) */
const ORACLE_FILES = new Set<string>([...T19_ORACLE, "scripts/qc-trips-t1.9b.mts", "scripts/trips-lane-t19.mts"]);
/** §3.5 testid ตายตัว */
const TESTIDS_FIXED = ["trips-setup", "trips-setup-skip", "trips-setup-steps", "trips-setup-type-confirm", "trips-setup-owner-only", "trips-setup-form",
  "trips-setup-f-title", "trips-setup-f-adult", "trips-setup-f-child", "trips-setup-f-capacity", "trips-setup-f-start", "trips-setup-f-end", "trips-setup-f-rule", "trips-setup-f-from",
  "trips-setup-photos", "trips-setup-import", "trips-setup-defaults", "trips-setup-license", "trips-setup-next", "trips-setup-back", "trips-setup-partial", "trips-setup-resume",
  "trips-setup-pending-product", "trips-setup-has-products", "trips-setup-missing-perm", "trips-setup-receiver", "trips-setup-promptpay", "trips-setup-line", "trips-setup-link",
  "trips-setup-copy", "trips-setup-qr", "trips-setup-open", "trips-setup-contact", "trips-setup-preview-btn", "trips-setup-preview", "trips-setup-todo", "trips-setup-done"];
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
  const mkProd = async (key: string, unitKey: string, o: { status?: string; withPrice?: boolean; created?: Date } = {}) => {
    const u = U[unitKey]!; const id = rid(`p${key}`), opt = rid(`o${key}`), slug = `t19bqc-${key.toLowerCase()}-${STAMP}`, title = `ทริปทดสอบ ${key}`;
    const status = o.status ?? "ACTIVE";
    await insertRow("TripProduct", { id, tenantId: u.tenant, unitId: u.id, slug, productType: "TOUR", sourceKind: "OWN", status, title: JSON.stringify({ th: title, en: `Test ${key}` }),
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
  const renderPage = async (rel: string, sub: string, user: string, unitKey: string, sp: Record<string, string> = {}, locale: "th" | "en" = "th"): Promise<PageOut> => {
    const PG = await pageMod(rel); ok(typeof PG.mod?.default === "function", `${NB}: โหลดหน้า ${rel} ไม่ได้ (${PG.err.slice(0, 100)})`); ok(RX, `เรนเดอร์ไม่ได้ (${renderErr})`);
    const u = U[unitKey]!; const path = `/app/u/${u.slug}${sub}`; const search = Object.keys(sp).length ? `?${new URLSearchParams(sp)}` : "";
    const cookie = `${await sessionCookie(user)}${locale === "en" ? "; LOCALE=en" : ""}`;
    let el: unknown;
    try { el = await inRequest(path, search, "render", { cookie, "accept-language": locale }, () => (PG.mod?.default as AnyFn)({ params: Promise.resolve({ unitSlug: u.slug }), searchParams: Promise.resolve(sp) })); }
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
  const permLabel = (k: string): string => { const f = fnOf(PERM, "permissionLabel"); return f ? String(f(k)) : k; };

  // ═══════════════ PC ตัวควบคุม ═══════════════
  console.log("\n── PC: ตัวควบคุม ──");
  await st("PC-1", "[db] ฟิกซ์เจอร์: 2 ร้านชั่วคราว · หน่วย TRIPS 11 (ORACLE-EDIT รอบ 1: + t3 t3c) · โปรไฟล์ DIVE_SHOP ด้วย applyTemplate เดิม · ร้าน K ไม่มี PaymentProfile/ระบบแชท · ร้าน R มีพร้อมเพย์ 0812345678", async () => {
    needFx();
    eq((await q(`SELECT 1 FROM "PaymentProfile" WHERE "tenantId" = $1`, [tK])).length, 0, "PaymentProfile ร้าน K");
    eq((await q(`SELECT 1 FROM "AppSystem" WHERE "tenantId" = $1`, [tK])).length, 0, "ระบบแชทร้าน K");
    eq((await q<{ n: number }>(`SELECT count(*)::int AS n FROM "BusinessUnit" WHERE "tenantId" = ANY($1::text[]) AND type = 'TRIPS'`, [[tK, tR]]))[0]?.n, 11, "หน่วย");
    eq((await q(`SELECT 1 FROM "SettingProfile" WHERE "unitId" = $1`, [U.empty!.id])).length, 0, "หน่วยว่างไม่มีโปรไฟล์");
  });
  await st("PC-2", "[page] เครื่องเรนเดอร์หน้า (ตัวควบคุม · หน้าเดิม T1.1): หน้าสินค้าของหน่วยว่าง (เจ้าของ) มี trips-product-empty · ผู้ไม่มีสิทธิ์ trips ⇒ trips-forbidden", async () => {
    needFx();
    ok(has(await productsPage("owner", "empty"), "trips-product-empty"), "หน้าสินค้าว่างไม่มี trips-product-empty");
    ok(has(await productsPage("none", "empty"), "trips-forbidden"), "ผู้ไม่มีสิทธิ์ไม่เห็น trips-forbidden");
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
  await st("S-1", `[code] ไฟล์ที่แตะ ⊆ ตาราง §2 รอบ b + งบต่อไฟล์ (เทียบ merge-base ${BASE.slice(0, 9)} · ไม่นับไฟล์ที่ตรงกับ session/trips · มาจาก main · เลน T1.8/W1.4b2 · ไฟล์ข้อสอบ) · ตัวควบคุม: ชุดไฟล์จริงจาก git ที่มีไฟล์นอกตาราง ⇒ แดง`, () => {
    ok(BASE, "ไม่มี session/trips");
    // ตัวควบคุม (1) ตัวจัดกลุ่ม: นอกตาราง/เกินงบ ⇒ แดง · ในงบ ⇒ เขียว
    eq(scopeBad([PS, "src/lib/modules/trips/products.ts", "src/app/app/u/[unitSlug]/trips/layout.tsx"]), ["src/lib/modules/trips/products.ts", "src/app/app/u/[unitSlug]/trips/layout.tsx"], "ตัวควบคุม scopeBad");
    eq([budgetBad(PS, 7, 0), budgetBad(PS, 6, 1), budgetBad(PS, 6, 0), budgetBad(PARTS, 201, 0), budgetBad(TRIPS_INDEX, 10, 2)], [true, true, false, true, false], "ตัวควบคุม budgetBad");
    // ORACLE-EDIT รอบ 1: ขอบงบใหม่ (R1+T3 · T1) — เกิน ⇒ แดง · พอดี ⇒ เขียว · บริการ trips อื่นยังนอกตาราง
    eq([budgetBad(SVC_CORE, 17, 0), budgetBad(SVC_CORE, 16, 3), budgetBad(SVC_CORE, 16, 2), budgetBad(SVC_MAIN, 21, 0), budgetBad(SVC_MAIN, 20, 3), budgetBad(SVC_MAIN, 20, 2), budgetBad(MSG_TH, 261, 0), budgetBad(MSG_EN, 260, 0), budgetBad(MSG_EN, 260, 1)],
      [true, true, false, true, true, false, true, false, true], "ตัวควบคุมงบ R1+T3 · T1");
    eq(scopeBad(["src/lib/modules/trips/onboarding-actions.ts", "src/lib/modules/trips/prices.ts", SVC_MAIN]), ["src/lib/modules/trips/onboarding-actions.ts", "src/lib/modules/trips/prices.ts"], "ตัวควบคุม scopeBad บริการ");
    // ตัวควบคุม (2) เส้น git จริง: จากก่อน T1.9a (พ่อของ commit แรกที่มี onboarding.ts) ⇒ เห็น onboarding.ts ⇒ scopeBad แดง
    // ORACLE-EDIT รอบ 1: onboarding.ts อยู่ในตารางแล้ว (ข้อยกเว้น R1+T3) ⇒ ตัวควบคุมใช้ onboarding-actions.ts (ไฟล์รอบ a เท่านั้น)
    const firstA = git(["log", "--format=%H", "--diff-filter=A", tip || "HEAD", "--", "src/lib/modules/trips/onboarding-actions.ts"]).trim().split("\n").pop() ?? "";
    ok(firstA, "หา commit ที่เพิ่ม onboarding-actions.ts ไม่ได้ (ตัวควบคุม)");
    const ctl = rawChanged(`${firstA}^`, false); ok(ctl.includes("src/lib/modules/trips/onboarding-actions.ts") && scopeBad(ctl).includes("src/lib/modules/trips/onboarding-actions.ts"), `ตัวควบคุม git: ${fmt(ctl.slice(0, 5))}`);
    // ข้อจริง
    const ch = changedFiles(); const out = scopeBad(ch); ok(out.length === 0, `แตะไฟล์นอกขอบเขต: ${out.slice(0, 8).join(", ")}`);
    const over = ch.map((f) => { const [a, d] = numstat(f); return budgetBad(f, a, d) ? `${f} +${a}/−${d}` : ""; }).filter(Boolean); ok(over.length === 0, `เกินงบ: ${over.join(" · ")}`);
    INFO.push(`S-1 ไฟล์รอบ b ที่แตะ: ${ch.join(", ") || "ยังไม่มี"}`);
  });
  /** ProductsScreen: เพิ่มอย่างเดียว · ทุกบรรทัดที่เพิ่มอยู่ในกล่องว่าง (ตั้งแต่ list.items.length === 0 ถึง ") : (") หรือเป็นการประกาศ/รับ prop canSetup · ปุ่มอยู่ในกล่อง */
  const psSpotIssues = (lines: string[], added: Set<number>, deleted: number): string[] => {
    const iss: string[] = []; if (deleted > 0) iss.push(`ลบ ${deleted} บรรทัด`);
    const start = lines.findIndex((l) => /list\.items\.length\s*===\s*0\s*\?/.test(l)); const end = start < 0 ? -1 : lines.findIndex((l, i) => i > start && /^\s*\)\s*:\s*\(/.test(l));
    if (start < 0 || end < 0) return [...iss, "หากล่องว่าง (list.items.length === 0 ? … ) : () ไม่เจอ"];
    for (const n of added) { const l = lines[n - 1] ?? ""; if (!(n > start + 1 && n <= end + 1) && !/canSetup/.test(l)) iss.push(`บรรทัด ${n} อยู่นอกกล่องว่าง: ${l.trim().slice(0, 60)}`); }
    if (![...added].some((n) => n > start + 1 && n <= end + 1 && /trips-product-setup/.test(lines[n - 1] ?? ""))) iss.push("ไม่มีปุ่ม trips-product-setup ในกล่องว่าง");
    return iss;
  };
  await st("S-2", "[code] ProductsScreen.tsx แตะเฉพาะจุดที่ใบอนุญาต (M-1): เพิ่มอย่างเดียว ≤ 6 บรรทัด · ทุกบรรทัดอยู่ในกล่องว่าง หรือเป็น prop canSetup · ปุ่ม trips-product-setup อยู่ในกล่อง · ตัวควบคุม: บรรทัดนอกกล่อง ⇒ แดง", () => {
    // ตัวควบคุมบนซอร์สปัจจุบัน
    const lines = read(PS).split("\n"); const s0 = lines.findIndex((l) => /list\.items\.length\s*===\s*0\s*\?/.test(l)); ok(s0 >= 0, "หากล่องว่างในซอร์สไม่เจอ (ตัวควบคุม)");
    ok(psSpotIssues(lines, new Set([3]), 0).some((x) => x.includes("นอกกล่อง")) && psSpotIssues(lines, new Set([s0 + 2]), 1).some((x) => x.includes("ลบ")), "ตัวควบคุม psSpotIssues ไม่แดง");
    const d = git(["diff", "-U0", BASE, "--", lit(PS)]);
    ok(d.trim(), `${NB}: ProductsScreen.tsx ยังไม่ถูกแตะ (ต้องมีปุ่ม trips-product-setup)`);
    const added = new Set<number>(); let deleted = 0;
    for (const m of d.matchAll(/^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)) { const dl = m[1] === undefined ? 1 : Number(m[1]); deleted += dl; const s = Number(m[2]); const n = m[3] === undefined ? 1 : Number(m[3]); for (let i = 0; i < n; i++) added.add(s + i); }
    ok(added.size <= 6, `เพิ่ม ${added.size} บรรทัด (≤ 6)`);
    const iss = psSpotIssues(lines, added, deleted); ok(iss.length === 0, iss.join(" · "));
  });
  await st("S-3", "[code] ตัวช่วยเลน trips-lane-t19: T19B_FILES = ตาราง B_FILES ของข้อสอบนี้ · ตัวควบคุมของตัวช่วยผ่าน (ปฏิเสธนอกตาราง/เกินงบ ทั้งรอบ a และ b) · T19_ORACLE มีข้อสอบนี้", () => {
    eq(T19B_FILES.map((x) => [...x]), B_FILES, "งบในตัวช่วยเลน"); ok(t19ControlOk(ROOT), "ตัวควบคุมตัวช่วยเลน T1.9"); ok(T19_ORACLE.includes("scripts/qc-trips-t1.9b.mts"), "T19_ORACLE");
    ok(!t19bBudgetOk(PS, 7, 0) && t19bBudgetOk(PS, 6, 0), "t19bBudgetOk");
  });
  await st("S-4", "[code] ห้ามแตะ (§2): prisma/ · src/lib/core/ · components/settings/ · systems.ts · actions/systems.ts · payment/ · modules/chat/ · platform/ · app/book/ · บริการ trips ทั้งโมดูล (รวม onboarding*.ts · TRIPS_NAV · defs) · trips/layout.tsx · ฟิกซ์เจอร์/seed", () => {
    const re = [/^prisma\//, /^src\/lib\/core\//, /^src\/components\/settings\//, /^src\/lib\/systems\.ts$/, /^src\/lib\/actions\/systems\.ts$/, /^src\/lib\/payment\//, /^src\/lib\/modules\/chat\//, /^src\/lib\/platform\//, /^src\/app\/book\//,
      /^src\/lib\/modules\/trips\//, /^src\/app\/app\/u\/\[unitSlug\]\/trips\/layout\.tsx$/, /^scripts\/(trips-fixture|seed-trips-qc)\.mts$/];
    eq([re.some((x) => x.test("src/lib/modules/trips/onboarding.ts")), re.some((x) => x.test(PS))], [true, false], "ตัวควบคุมตัวจับ");
    // ORACLE-EDIT รอบ 1 (มติรอบ 5 R1 + รอบ 6 T3): onboarding-core.ts / onboarding.ts ได้รับยกเว้นเฉพาะเมื่ออยู่ในงบ (+16/−2 · +20/−2) — เกินงบ/ไฟล์บริการอื่น ⇒ แดง
    const svcExempt = (f: string, a: number, d: number) => (f === SVC_CORE || f === SVC_MAIN) && !budgetBad(f, a, d);
    eq([svcExempt(SVC_MAIN, 20, 2), svcExempt(SVC_MAIN, 21, 0), svcExempt(SVC_CORE, 16, 3), svcExempt("src/lib/modules/trips/onboarding-actions.ts", 1, 0), svcExempt("src/lib/modules/trips/prices.ts", 0, 0)], [true, false, false, false, false], "ตัวควบคุมข้อยกเว้น R1+T3");
    const hit = changedFiles().filter((f) => re.some((x) => x.test(f)) && !svcExempt(f, ...numstat(f))); ok(hit.length === 0, `แตะ: ${hit.slice(0, 6).map((f) => `${f} +${numstat(f).join("/−")}`).join(", ")}`);
  });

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
    await st("UI-12", "[page] ?step=done (ฉ): trips-setup-done + รายการทำต่อ 10 แถว · data-step=done", async () => {
      needFx(); const h = await setupPage("owner", "full", "done"); ok(has(h, "trips-setup-done-title") && has(h, "trips-setup-todo"), "ไม่มี done-title/todo");
      // ORACLE-EDIT รอบ 1 (มติรอบ 5 R8): หัวหน้าเสร็จ = trips-setup-done-title ("ร้านพร้อมขายแล้ว" · ไม่ใช่ trips-setup-done) · trips-setup-done ถ้ามี = ปุ่มเสร็จเท่านั้น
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
    await st("IV-4", "[code] แถวเดิมไม่ถูกแก้/ลบ (เทียบ merge-base) · แถวที่เพิ่มเป็นของ /trips/setup หรือ trips-product-setup เท่านั้น", () => {
      const base = invRows(git(["show", `${BASE}:${INV}`])); ok(base.length > 0, "อ่านทะเบียนที่ BASE ไม่ได้");
      const key = (r: Rec) => JSON.stringify(r); const now = new Set(rows.map(key)); const gone = base.filter((r) => !now.has(key(r))); ok(gone.length === 0, `แถวเดิมถูกแก้/ลบ ${gone.length}: ${fmt(gone[0])}`);
      const bset = new Set(base.map(key)); const extra = rows.filter((r) => !bset.has(key(r)) && r.page !== SETUP_PAGE_ROUTE && r.testid !== PRODUCT_SETUP_ID); ok(extra.length === 0, `แถวใหม่นอกขอบเขต: ${fmt(extra[0])}`);
    });
  });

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
