// QC — TRIPS T1.8a · ข้อความถึงลูกค้าทริปผ่าน notifyCustomer (ยืนยัน · เตือนวันก่อนเดินทาง · งวดจ่าย) + แม่แบบ/ด่าน/ตัวอย่าง + รายการข้อความต่อการจอง
// oracle ของผู้เขียนข้อสอบ — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้คุม)
// ใบสั่ง: ledger/trips-briefs/T1.8.md รอบ 1 (§3 ไฟล์/งบ · §4 พฤติกรรม · §4.10 หน้าสัมผัส · มติ C-1..C-12 · R1–R10)
//
// กลุ่ม (ป้ายระดับในชื่อข้อ: [pure] [service] [job] [action] [page] [code]):
//   PC ตัวควบคุม (เขียวตั้งแต่ก่อนมีงาน)   S ขอบเขต/กติกาโค้ด (รันได้วันนี้)
//   P บริสุทธิ์   GW ประตู platform   C ยืนยัน   M เตือนวันก่อนเดินทาง   D งวดจ่าย   R ผู้รับ (R1)   X PDPA   E ซ้ำ/พร้อมกัน
//   J งาน (ลองซ้ำ · จังหวะ)   G ไม่ส่งของใบอื่น   T แม่แบบ   L รายการข้อความต่อการจอง   PF SQL/EXPLAIN
//   U มติรอบ 4 (T2/T3)   V มติรอบ 5 (V1–V9 · ORACLE-EDIT รอบ 5)   Y ข้อเพิ่มของผู้ตรวจโค้ด (รอบ 5)   W มติรอบ 6 (W1–W6 · ORACLE-EDIT รอบ 6)
//   กลุ่มฟีเจอร์ที่ยังไม่มีของ ⇒ แดงข้อเดียว "<กลุ่ม>-0 ยังไม่สร้าง" (ไม่รันข้อย่อย)
//
// 🔴 ไม่มีข้อความจริงออกไปเด็ดขาด (แบบ qc-svc-b.9.mts:142–175): ตัวจำลอง LINE node:http 127.0.0.1 + LINE_API_BASE + ครอบ fetch (โฮสต์นอกเครื่อง ⇒ 503 + จด)
//    + ด่าน: APP_ENV ≠ production · LINE_API_BASE ชี้ 127.0.0.1 · การเชื่อมต่อ LINE ของร้านทดสอบทุกแถวมี token ขึ้นต้น `qct18tok` (ไม่ใช่ token จริง)
//    ตัวส่งจริงของแชทใช้ LINE_API_BASE เฉพาะเมื่อไม่ใช่ prod และขึ้นต้น http://127.0.0.1: (chat/line.ts:15–26)
// 🔴 นาฬิกา: [service]/[job] ส่ง now จำลองเสมอ · NOW0 = 2027-03-01 10:00 เวลาไทย · รอบ D1 = 2027-03-02 08:00 · งานเรียกด้วย tenantIds เสมอ
// 🔴 ร้านชั่วคราว slug `trips-t18-*` · ลบใน finally + กวาดค้างตอนเริ่ม · ค่าคาดหวังคิดเองจากฟิกซ์เจอร์
// 🔴 ฟิกซ์เจอร์ย่อ: การจอง "ช่องทางสาธารณะ" สร้างด้วย bookTripsNow (STAFF) แล้วตั้ง channel = 'WEB' ตรงในฐาน (การจับคู่ Party จากเบอร์ที่พิมพ์เกิดจริงใน bookTripsNow)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-t1.8.mts   (ห้าม timeout ครอบ · ห้าม kill กลางคัน)
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { isDeepStrictEqual } from "node:util";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { changedOnlyByMainMerge, fromMainMerge } from "./trips-main-merge.mjs";
import { fromW14b2Lane, w14b2ControlOk } from "./trips-lane-w14b2.mjs"; import { fromW15Lane } from "./trips-lane-w15.mjs"; /* ORACLE-EDIT W1.5a รอบ 0 (ผู้เขียนข้อสอบ · คู่ fromW14b2Lane): ไฟล์ของใบ W1.5a บนเลน l2 ในงบ §2.1 */ // ORACLE-EDIT W1.4b2 รอบ 6 (ถดถอยเลน): ไฟล์ของใบ W1.4b2 บนเลน l2 ไม่ใช่ของใบนี้
import { fromT16a2Lane } from "./trips-lane-t16a2.mjs"; // ORACLE-EDIT T1.6a2 (ผู้เขียนข้อสอบ · มติ a2-1 A5): ไฟล์ของใบ T1.6a2 บนเลน (ยังไม่รวม session/trips) ไม่ใช่ของใบนี้ — อยู่ในงบ [a2] ของ T1.6 §1 + A5 เท่านั้น (ตัวควบคุมในตัวช่วย)
import { fromT16bLane } from "./trips-lane-t16b.mjs"; // ORACLE-EDIT T1.6b1 รอบ 1 (ผู้เขียนข้อสอบ · มติรอบ 2 ข.4): ไฟล์ของใบ T1.6b1 บนเลน (ในงบ §8.1 + มติรอบ 3–4 · ไฟล์ข้อสอบของใบ) ไม่ใช่ของใบนี้ — ตัวควบคุมในตัวช่วย
import { fromT19Lane } from "./trips-lane-t19.mjs"; // ORACLE-EDIT T1.9a รอบ 1 (ถดถอยเลน · ผู้เขียนข้อสอบ): ไฟล์ของใบ T1.9a บนเลน l3 (ยังไม่รวม session/trips) ไม่ใช่ของใบนี้ — อยู่ในงบ §2 ของ T1.9 เท่านั้น (ตัวควบคุมในตัวช่วย)
import { fromA14Lane } from "./trips-lane-a14.mjs"; // ORACLE-EDIT A1.4a1 รอบ 1 (ผู้เขียนข้อสอบ · มติ §11): ไฟล์ของใบ A1.4a1 บนเลน l4 (ยังไม่รวม session/trips) ไม่ใช่ของใบนี้ — อยู่ในตาราง/งบ §5.2 ของ A1.4 เท่านั้น (ตัวควบคุมในตัวช่วย)

const LABEL = "qc-trips-t1.8";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;

// ═══════════════ ตัวจำลอง LINE + ครอบ fetch (คัดแบบ qc-svc-b.9.mts:142–175) ═══════════════
type FakeReq = { method: string; path: string; json: Any; token: string; retryKey: string; status: number };
const FAKE: FakeReq[] = [];
let FAKE_MODE: "ok" | "429" | "500" = "ok";
/** ORACLE-EDIT (รอบ 5 · มติ V4): token ของ OA ที่ตัวจำลองตอบ 429 (โควตาเต็ม) เฉพาะ OA นั้น — OA อื่นยังตอบปกติ */
const FAKE_QUOTA = new Set<string>();
const server = createServer((req, res) => {
  const chunks: Buffer[] = [];
  req.on("data", (c: Buffer) => chunks.push(c));
  req.on("end", () => {
    const raw = Buffer.concat(chunks);
    const path = (req.url ?? "").split("?")[0] ?? "";
    let json: Any = null;
    if (String(req.headers["content-type"] ?? "").includes("json")) { try { json = JSON.parse(raw.toString("utf8")); } catch { json = null; } }
    const rec: FakeReq = { method: req.method ?? "", path, json, token: String(req.headers.authorization ?? "").replace(/^Bearer\s+/i, ""), retryKey: String(req.headers["x-line-retry-key"] ?? ""), status: 0 };
    FAKE.push(rec);
    const send = (code: number, obj: unknown) => { rec.status = code; if (res.writableEnded) return; res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };
    if (req.method === "POST" && path === "/v2/bot/message/push") {
      if (FAKE_MODE === "429" || FAKE_QUOTA.has(rec.token)) return send(429, { message: "quota" });
      if (FAKE_MODE === "500") return send(500, { message: "err" });
      return send(200, { sentMessages: [{ id: `fm${FAKE.length}` }] });
    }
    if (req.method === "GET" && path.startsWith("/v2/bot/profile/")) return send(200, { displayName: "ลูกค้าคิวซี", userId: path.split("/").pop() });
    return send(200, {});
  });
});
await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
const FAKE_BASE = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const ENV_SAVED: Record<string, string | undefined> = {};
const envSet = (k: string, v: string) => { if (!(k in ENV_SAVED)) ENV_SAVED[k] = process.env[k]; process.env[k] = v; };
envSet("LINE_API_BASE", FAKE_BASE);
envSet("APP_URL", "https://qc-trips.invalid"); // ลิงก์เต็มของข้อความ · โดเมน .invalid ไม่มีวันออกเน็ต
if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) envSet("SESSION_SECRET", `qc-t18-${randomBytes(24).toString("hex")}`);
const REAL_FETCH = globalThis.fetch;
const BLOCKED: string[] = [];
globalThis.fetch = (async (input: Any, init?: Any): Promise<Response> => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : String(input?.url ?? "");
  let host = "";
  try { host = new URL(url).hostname; } catch { /* ไม่ใช่ URL */ }
  if (host === "127.0.0.1" || host === "localhost" || host.endsWith(".neon.tech")) return REAL_FETCH(input, init);
  BLOCKED.push(host.slice(0, 80));
  return new Response(JSON.stringify({ message: "blocked by qc" }), { status: 503, headers: { "content-type": "application/json" } });
}) as typeof fetch;
const mark = () => FAKE.length;
const pushesSince = (m: number) => FAKE.slice(m).filter((r) => r.path === "/v2/bot/message/push");
const textOf = (r: FakeReq): string => { const m = r.json?.messages?.[0]; return typeof m?.text === "string" ? m.text : typeof m?.altText === "string" ? m.altText : ""; };

// ═══════════════ ตัวนับคำสั่ง SQL (แบบ qc-trips-t1.7a2 PF-3) ═══════════════
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { scopeInfo } from "./trips-scope-info.mjs"; // ledger/TRIPS-PROCESS-LEAN.md §2: ข้อขอบเขต (diff/งบ/ตัวช่วยเลน) เป็นข้อมูล ไม่ใช่ด่าน
let sqlLog: string[] = [];
let counting = false;
/** ORACLE-EDIT (รอบ 5 · มติ V2/V6): คำสั่ง + ค่าพารามิเตอร์ (ตรวจว่าร้าน/สินค้าใดอยู่ในคิวรี) — เก็บเฉพาะระหว่าง captureFull */
let sqlFull: { query: string; params: string }[] = [];
const qcPrisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }), log: [{ emit: "event", level: "query" }] });
(qcPrisma as unknown as { $on: (e: string, cb: (ev: { query: string; params?: string }) => void) => void }).$on("query", (ev) => { if (counting) { sqlLog.push(ev.query); sqlFull.push({ query: ev.query, params: String(ev.params ?? "") }); } });
(globalThis as unknown as { prisma?: unknown }).prisma = qcPrisma;
const realSql = () => sqlLog.filter((x) => !/^\s*(BEGIN|COMMIT|ROLLBACK|DEALLOCATE|SET|SAVEPOINT|RELEASE)\b/i.test(x));
const capture = async <T,>(f: () => Promise<T>): Promise<{ r: T; sql: string[] }> => { sqlLog = []; counting = true; try { const r = await f(); return { r, sql: realSql() }; } finally { counting = false; } };
const captureFull = async <T,>(f: () => Promise<T>): Promise<{ r: T; sql: string[]; full: { query: string; params: string }[] }> => { sqlFull = []; const c = await capture(f); return { ...c, full: sqlFull.slice() }; };

// ═══════════════ harness ═══════════════
type Res = "PASS" | "FAIL" | "SKIP";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 280);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 300); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const record = (id: string, name: string, res: Res, why: string) => {
  cks.push({ id, res, why });
  console.log(`  ${res === "PASS" ? "✅" : res === "FAIL" ? "❌" : "⏭️ "} [${id}] ${name}${res !== "PASS" && why ? ` — ${why}` : ""}`);
};
const st = async (id: string, name: string, fn: () => unknown | Promise<unknown>) => {
  try { await fn(); record(id, name, "PASS", ""); } catch (e) { record(id, name, "FAIL", e instanceof AssertFail ? e.message : `throw: ${errMsg(e)}`); }
};
/** กลุ่มฟีเจอร์: ของที่ต้องมีขาด ⇒ แดงข้อเดียว `<g>-0` "ยังไม่สร้าง" แล้วข้ามทั้งกลุ่ม */
const group = async (g: string, title: string, need: () => string | null, body: () => Promise<void>) => {
  console.log(`\n── ${g}: ${title} ──`);
  const miss = need();
  if (miss) { record(`${g}-0`, `${title} — ยังไม่สร้าง`, "FAIL", `ยังไม่สร้าง (not built): ${miss}`); return; }
  try { await body(); } catch (e) { record(`${g}-X`, "กลุ่มล้มกลางทาง", "FAIL", errMsg(e)); }
};
const asRec = (v: unknown): Rec | null => (v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : null);
const asArr = (v: unknown): Rec[] => (Array.isArray(v) ? v.map((x) => asRec(x) ?? {}) : []);
const read = (rel: string) => (existsSync(join(ROOT, rel)) ? readFileSync(join(ROOT, rel), "utf8") : "");
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
const tryImport = async (spec: string): Promise<{ mod: Rec | null; err: string }> => { try { return { mod: asRec(await import(spec)), err: "" }; } catch (e) { return { mod: null, err: errMsg(e) }; } };
const git = (args: string[]) => { try { return execFileSync("git", ["-C", ROOT, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }); } catch { return ""; } };
const STAMP = `${Date.now().toString(36)}${randomBytes(2).toString("hex")}`;
const hex = (n = 6) => randomBytes(n).toString("hex");
const rid = (p: string) => `t18qc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-t18-";
const EMAIL_PREFIX = "trips-t18-";
const TOKEN_PREFIX = "qct18tok";
const HOUR = 3_600_000, MIN = 60_000;
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const JST = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+09:00`);
const TH_PHONE_RE = /(\+?66|0)[689]\d{8}/; // = notify-customer.ts:90
const walk = (rel: string): string[] => {
  const abs = join(ROOT, rel); if (!existsSync(abs)) return [];
  const out: string[] = [];
  for (const n of readdirSync(abs)) { const p = join(rel, n); if (statSync(join(ROOT, p)).isDirectory()) out.push(...walk(p)); else out.push(p); }
  return out;
};

// ═══════════════ สเปก (ใบสั่ง §3) ═══════════════
const GATE = "src/lib/platform/notify-customer.ts";
const DEFS = "src/lib/core/settings/defs/trips.ts";
const NCORE = "src/lib/modules/trips/notify-core.ts";
const NSVC = "src/lib/modules/trips/notify.ts";
const JOBS = "src/lib/modules/trips/jobs.ts";
const MANI = "src/lib/modules/trips/manifest.ts";
const TSET = "src/lib/modules/trips/trips-settings.ts";
const BSCR = "src/lib/modules/trips/booking-screens.ts";
const FACADE = "src/lib/modules/trips/index.ts";
const CONSUMERS = "src/lib/outbox-consumers.ts";
const MINUTE = "src/lib/platform/minute-jobs.ts";
const DRAWER = "src/components/trips/BookingDrawer.tsx";
const PREVIEW = "src/components/trips/TripsMsgPreview.tsx";
const TSCREEN = "src/components/trips/TripsSettings.tsx";
const MSG_TH = "src/messages/th/trips.json", MSG_EN = "src/messages/en/trips.json";
/** [ไฟล์, ลบได้สูงสุด, เพิ่มได้สูงสุด]
 *  ORACLE-EDIT (รอบ 5 · มติรอบ 5 "งบไฟล์เพิ่มสำหรับ V1–V10" ledger/trips-briefs/T1.8.md:272 — รวมงบมติรอบ 4 T2 แล้ว):
 *  notify-customer.ts +31/−4 · notify-core.ts 240 · notify.ts 420 · jobs.ts +210 · booking-screens.ts +46 · BookingDrawer.tsx +48
 *  ORACLE-EDIT (รอบ 6 · มติรอบ 6 "งบเพิ่ม"): BookingDrawer.tsx +60 · notify.ts 450 · notify-core.ts 270 · booking-screens.ts +56 · TripsSettings.tsx +30 · trips-settings.ts +45 ·
 *  jobs.ts +220 · ข้อความ th/en +30 เดิม +20 = +50 ต่อไฟล์ · defs/trips.ts +8/−4 (คงเดิม · เฉพาะป้าย) */
const LIMITED: [string, number, number][] = [[GATE, 4, 31], [DEFS, 4, 8], [NCORE, 0, 270], [NSVC, 0, 450], [JOBS, 2, 220], [MANI, 2, 30], [TSET, 2, 45], [BSCR, 2, 56], [FACADE, 0, 8],
  [CONSUMERS, 2, 4], [MINUTE, 0, 8], [DRAWER, 2, 60], [PREVIEW, 0, 90], [TSCREEN, 2, 30], [MSG_TH, 0, 50], [MSG_EN, 0, 50]];
const NEW_FILES = [NCORE, NSVC, PREVIEW];
const KINDS_A = ["confirmation", "reminder1Day", "paymentDue"] as const;
const OTHER_KINDS = ["docsMissing", "pickupInfo", "departureChanged", "waitlistOffer", "abandonedBooking", "refunded", "reviewRequest"] as const;
const NOW0 = BKK("2027-03-01", "10:00");
const D1 = "2027-03-02", D5 = "2027-03-05";

// ═══════════════ pg + ร้านชั่วคราว ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 12 });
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
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    if (t === "text" || t.startsWith("character")) { v[c.column_name] = `qc${hex(4)}`; continue; }
    if (t === "USER-DEFINED") { v[c.column_name] = (await q<{ l: string }>(`SELECT e.enumlabel AS l FROM pg_enum e JOIN pg_type ty ON ty.oid = e.enumtypid WHERE ty.typname = $1 ORDER BY e.enumsortorder LIMIT 1`, [c.udt_name]))[0]?.l ?? null; continue; }
    v[c.column_name] = ["integer", "bigint", "numeric", "double precision", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? "2027-01-01 00:00:00" : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => v[k]));
  return String(v.id ?? "");
}
async function cleanupTenants(tids: string[]) {
  if (!tids.length) return;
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
let exitCode = 1;

try {
  try { const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id); if (stale.length) await cleanupTenants(stale); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const TRI = await tryImport("@/lib/modules/trips"), TR = TRI.mod;
  const SETI = await tryImport("@/lib/core/settings");
  const GWI = await tryImport("@/lib/platform/notify-customer");
  const CHI = await tryImport("@/lib/modules/chat");
  const PTI = await tryImport("@/lib/modules/party");
  const DBI = await tryImport("@/lib/core/db");
  const NCI = existsSync(join(ROOT, NCORE)) ? await tryImport("@/lib/modules/trips/notify-core") : { mod: null, err: "ไม่มีไฟล์" };
  const prisma = asRec(DBI.mod?.prisma) as Any;
  const fnOf = (m: { mod: Rec | null; err: string }, n: string): AnyFn | null => (typeof m.mod?.[n] === "function" ? (m.mod[n] as AnyFn) : null);
  const call = async (m: { mod: Rec | null; err: string }, n: string, ...a: unknown[]): Promise<Rec> => {
    const f = fnOf(m, n); if (!f) throw new AssertFail(`ไม่มี ${n} (${m.err.slice(0, 80)})`);
    try { return asRec(await f(...a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; }
  };

  // ═══════════════ ฟิกซ์เจอร์ ═══════════════
  const tA = rid("ta"), tB = rid("tb"), uA = rid("ua"), uT = rid("ut"), uB = rid("ub"), SA = `${SLUG}${STAMP}-a`;
  const OWNER: Rec = {}, OWNER_B: Rec = {};
  let ownerUser = "", staffNoPerm = "";
  const PRD: Record<string, { id: string; opt: string; unit: string; adult: string }> = {};
  const DEP: Record<string, string> = {};
  const PTY: Record<string, string> = {};
  const CC: Record<string, string> = {};
  const BK: Record<string, string> = {};
  let conn = "", sysChat = "", connB = "";
  const VICTIM_PHONE = `08${String(10_000_000 + (parseInt(hex(3), 16) % 89_999_999)).slice(0, 8)}`;
  const NAMES: string[] = [], PHONES: string[] = [VICTIM_PHONE];
  let setupErr = "";
  const setV = async (changes: Rec[], tenant = tA, actor: Rec = OWNER) => {
    const f = fnOf(SETI, "setSettings"); if (!f) throw new AssertFail("ไม่มี setSettings");
    const r = asRec(await f(actor, { tenantId: tenant }, changes, { ackLegalWarn: true })) ?? {};
    if (r.ok !== true) throw new AssertFail(`setSettings: ${fmt(r)}`);
  };
  const mkProd = async (key: string, unit: string, tenant: string, title: Rec) => {
    const id = rid(`p${key}`), opt = rid(`o${key}`);
    await insertRow("TripProduct", { id, tenantId: tenant, unitId: unit, slug: `t18qc-${key.toLowerCase()}-${STAMP}`, productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify(title),
      body: JSON.stringify({ summary: { th: `สรุป ${key}` } }), currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2027-01-01T00:00:00Z"), updatedAt: new Date() });
    await insertRow("TripOption", { id: opt, tenantId: tenant, unitId: unit, productId: id, name: JSON.stringify({ th: "ร่วมกลุ่ม", en: "Join-in" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    const adult = await insertRow("TripPaxType", { id: rid("pt"), tenantId: tenant, unitId: unit, productId: id, code: "ADULT", label: JSON.stringify({ th: "ผู้ใหญ่", en: "Adult" }), ageMin: 12, ageMax: null, countsCapacity: true, active: true, sortOrder: 0, updatedAt: new Date() });
    await insertRow("TripPrice", { id: rid("pr"), tenantId: tenant, unitId: unit, productId: id, optionId: null, paxTypeId: adult, cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: 150_000, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PRD[key] = { id, opt, unit, adult };
  };
  const mkDep = async (tag: string, key: string, tenant: string, startsAt: Date, localDate: string, status = "OPEN") => {
    const p = PRD[key]; const id = rid("d");
    await insertRow("TripDeparture", { id, tenantId: tenant, unitId: p.unit, productId: p.id, optionId: p.opt, scheduleId: null, localDate, startsAt, endsAt: new Date(startsAt.getTime() + 8 * HOUR),
      status, capacity: 40, sold: 0, held: 0, reserved: 0, minPax: null, cutoffAt: startsAt, version: 0, updatedAt: new Date() });
    DEP[tag] = id; return id;
  };
  const staffCtx = (unit: string, tenant = tA, actorId = ownerUser) => ({ tenantId: tenant, unitId: unit, channel: "COUNTER", actor: { kind: "STAFF", userId: actorId }, now: new Date(NOW0.getTime() - HOUR) });
  /** ขายจริงผ่าน bookTripsNow (STAFF · PAY_LATER ⇒ CONFIRMED) · booker = { partyId } หรือ { name, phone } */
  const book = async (tag: string, key: string, depTag: string, booker: Rec, tenant = tA) => {
    const p = PRD[key]; const ctx = staffCtx(p.unit, tenant, tenant === tA ? ownerUser : String(OWNER_B.userId));
    const line = { productKind: "TRIP", unitId: p.unit, productId: p.id, slotId: DEP[depTag], optionId: p.opt, pax: [{ paxTypeId: p.adult, qty: 2 }] };
    const qt = await call(TRI, "quoteTrips", ctx, { lines: [line] }); const qv = asRec(qt.value);
    ok(qt.ok === true && qv, `quoteTrips ${tag}: ${fmt(qt)}`);
    const r = await call(TRI, "bookTripsNow", ctx, { idempotencyKey: `t18_${tag}_${hex(6)}`, quoteId: qv?.quoteId, quoteExpiresAt: qv?.expiresAt, booker, pay: { method: "PAY_LATER" }, quote: { lines: [line] } });
    ok(r.ok === true, `bookTripsNow ${tag}: ${fmt(r)}`);
    const b = asArr(r.value)[0]; BK[tag] = String(b?.bookingId ?? ""); ok(BK[tag], `ไม่มี bookingId ${tag}`);
    return BK[tag];
  };
  const contact = async (tag: string, partyId: string | null, lang: string | null, extra: Rec = {}, tenant = tA, c = conn) => {
    const row = await prisma.chatContact.create({ data: { tenantId: tenant, systemId: sysChat, channel: "LINE", channelConnectionId: c, externalUserId: `Uqct18${tag}${hex(8)}`, partyId, lang, ...extra } });
    CC[tag] = row.id; return row.id;
  };
  const linkCode = async (bookingId: string, ccId: string, purpose = "TRIP_BOOKING") =>
    insertRow("ChatLinkCode", { id: rid("lc"), tenantId: tA, connectionId: conn, purpose, refId: bookingId, codeHash: hex(16), codeLast4: "0000", expiresAt: new Date(NOW0.getTime() + 24 * HOUR), usedAt: new Date(NOW0.getTime() - HOUR), usedByChatContactId: ccId, createdAt: new Date() });
  try {
    if (!prisma) throw new AssertFail(`ไม่มี prisma (${DBI.err})`);
    await insertRow("Tenant", { id: tA, name: "ร้านทดสอบ T1.8", slug: SA, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(tA);
    await insertRow("Tenant", { id: tB, name: "ร้านทดสอบ T1.8 B", slug: `${SLUG}${STAMP}-b`, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(tB);
    await insertRow("BusinessUnit", { id: uA, tenantId: tA, type: "TRIPS", status: "ACTIVE", name: "หน่วยภูเก็ต", slug: `${SLUG}a-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    await insertRow("BusinessUnit", { id: uT, tenantId: tA, type: "TRIPS", status: "ACTIVE", name: "หน่วยโอกินาวา", slug: `${SLUG}t-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Tokyo" }), updatedAt: new Date() });
    await insertRow("BusinessUnit", { id: uB, tenantId: tB, type: "TRIPS", status: "ACTIVE", name: "หน่วย B", slug: `${SLUG}b-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    for (const [t, holder, key] of [[tA, OWNER, "o"], [tB, OWNER_B, "ob"]] as const) {
      const u = rid(`u${key}`);
      await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${key}-${STAMP}@qc.invalid`, name: "ผู้ทดสอบ", updatedAt: new Date() });
      await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: t, role: "OWNER", unitAccess: JSON.stringify(["*"]), permissions: "{}", acceptedAt: new Date(), updatedAt: new Date() });
      Object.assign(holder, { role: "OWNER", unitAccess: ["*"], permissions: {}, userId: u });
      if (key === "o") ownerUser = u;
      await insertRow("PaymentProfile", { id: rid("pp"), tenantId: t, promptpayId: "0812345678", displayName: `ร้าน T18 ${STAMP}`, updatedAt: new Date() });
    }
    staffNoPerm = rid("us");
    await insertRow("User", { id: staffNoPerm, email: `${EMAIL_PREFIX}s-${STAMP}@qc.invalid`, name: "พนักงานทดสอบ", updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: staffNoPerm, tenantId: tA, role: "STAFF", unitAccess: JSON.stringify([uA]), permissions: JSON.stringify({ "trips.booking.view": true }), acceptedAt: new Date(), updatedAt: new Date() });
    await mkProd("R", uA, tA, { th: "ทริปราชา {ลิงก์} ทดสอบ", en: "Racha {ลิงก์} trip" }); // วงเล็บปีกกาในชื่อสินค้า (ต้องไม่ถูกแทนค่า)
    await mkProd("T", uT, tA, { th: "ทริปโอกินาวา", en: "Okinawa trip" });
    await mkProd("B", uB, tB, { th: "ทริปร้าน B", en: "Shop B trip" });
    await mkDep("D1", "R", tA, BKK(D1, "08:00"), D1); await mkDep("D5", "R", tA, BKK(D5, "08:00"), D5);
    await mkDep("DT", "T", tA, JST(D1, "08:00"), D1); await mkDep("DB", "B", tB, BKK(D1, "08:00"), D1);
    // LINE OA (ตัวจำลอง) + ผู้ติดต่อ (แบบ qc-svc-b.9:407–441)
    sysChat = (await prisma.appSystem.create({ data: { tenantId: tA, type: "CHAT", name: `qc-t18-chat-${STAMP}` } })).id;
    conn = (await prisma.chatChannelConnection.create({ data: { tenantId: tA, systemId: sysChat, type: "LINE", displayName: `qc-t18-a-${STAMP}`, externalAccountId: `qc-t18-a-${STAMP}`, credentials: { channelAccessToken: `${TOKEN_PREFIX}A${hex(6)}`, channelSecret: `qct18secA${hex(6)}` }, meta: { basicId: "@qct18a" } } })).id;
    const sysB = (await prisma.appSystem.create({ data: { tenantId: tB, type: "CHAT", name: `qc-t18-chat-b-${STAMP}` } })).id;
    connB = (await prisma.chatChannelConnection.create({ data: { tenantId: tB, systemId: sysB, type: "LINE", displayName: `qc-t18-b-${STAMP}`, externalAccountId: `qc-t18-b-${STAMP}`, credentials: { channelAccessToken: `${TOKEN_PREFIX}B${hex(6)}`, channelSecret: `qct18secB${hex(6)}` }, meta: { basicId: "@qct18b" } } })).id;
    const msgSet = (t: string, u: string, c: string) => [
      { key: "messaging.lineConnectionId", scope: "UNIT", scopeId: u, value: c },
      { key: "messaging.quietHours", scope: "UNIT", scopeId: u, value: { start: "21:00", end: "08:00" } },
      { key: "messaging.channelOrder", scope: "UNIT", scopeId: u, value: ["LINE", "WEB_LINK"] },
    ].map((x) => ({ ...x, _t: t }));
    await setV(msgSet(tA, uA, conn).map(({ _t, ...x }) => x)); await setV(msgSet(tA, uT, conn).map(({ _t, ...x }) => x));
    await setV(msgSet(tB, uB, connB).map(({ _t, ...x }) => x), tB, OWNER_B);
    // Party: P1 (th) · P2 (en) · P3 (ไม่มี LINE) · P4 (บล็อก) · PV (เจ้าของเบอร์จริง มี LINE · R1) · POLD (ถูกรวมเข้า P1)
    const mkParty = async (tag: string, phone?: string) => { const name = `คุณ${tag}ทดสอบ${STAMP}`; NAMES.push(name); const id = await insertRow("Party", { id: rid("py"), tenantId: tA, kind: "PERSON", name, ...(phone ? { phone, phoneNorm: phone } : {}), updatedAt: new Date() }); PTY[tag] = id; return id; };
    for (const t of ["P1", "P2", "P3", "P4", "POLD"]) await mkParty(t);
    const pv = await call(PTI, "safeFindOrCreate", tA, { name: `คุณจริงทดสอบ${STAMP}`, phone: VICTIM_PHONE }); NAMES.push(`คุณจริงทดสอบ${STAMP}`);
    PTY.PV = typeof (pv as Any) === "string" ? (pv as Any) : String((pv as Any)?.id ?? "");
    if (!PTY.PV) { const r = await q<{ id: string }>(`SELECT id FROM "Party" WHERE "tenantId" = $1 AND name = $2`, [tA, `คุณจริงทดสอบ${STAMP}`]); PTY.PV = r[0]?.id ?? ""; }
    ok(PTY.PV, "สร้าง Party เจ้าของเบอร์ไม่ได้");
    await pool.query(`UPDATE "Party" SET "mergedIntoId" = $2 WHERE id = $1`, [PTY.POLD, PTY.P1]);
    await contact("C1", PTY.P1, "th"); await contact("C2", PTY.P2, "en"); await contact("C4", PTY.P4, "th", { blockedAt: new Date("2027-01-01T00:00:00Z") });
    await contact("CV", PTY.PV, "th"); await contact("CX", null, "en"); await contact("CO", PTY.POLD, "th");
    // การจอง: K1 (P1 หน้าร้าน) · K2 (P2 หน้าร้าน) · K3 (P3) · K4 (P4) · KM (POLD = Party ที่ถูกรวม) · KW (เว็บ พิมพ์เบอร์ของ PV) · KL (เว็บ + รหัสผูก CX) · KT (หน่วยโตเกียว) · KB (ร้าน B)
    for (const [tag, party] of [["K1", "P1"], ["K2", "P2"], ["K3", "P3"], ["K4", "P4"], ["KM", "POLD"]] as const) await book(tag, "R", "D1", { name: `คุณ${party}ทดสอบ${STAMP}`, partyId: PTY[party] });
    await book("KW", "R", "D1", { name: `คนพิมพ์เบอร์ ${STAMP}`, phone: VICTIM_PHONE }); NAMES.push(`คนพิมพ์เบอร์ ${STAMP}`);
    await book("KL", "R", "D1", { name: `ลูกค้าเว็บ ${STAMP}`, phone: `06${hex(4).replace(/\D/g, "1").slice(0, 8).padEnd(8, "2")}` }); NAMES.push(`ลูกค้าเว็บ ${STAMP}`);
    await pool.query(`UPDATE "TripBooking" SET channel = 'WEB' WHERE id = ANY($1::text[])`, [[BK.KW, BK.KL]]);
    await linkCode(BK.KL, CC.CX);
    await book("KT", "T", "DT", { name: `คุณP1ทดสอบ${STAMP}`, partyId: PTY.P1 });
    // การจองทั้งหมดสร้าง "เมื่อวาน" ตามนาฬิกาจำลอง (ก่อนจุดเตือน)
    await pool.query(`UPDATE "TripBooking" SET "createdAt" = $2 WHERE "tenantId" = $1`, [tA, new Date(NOW0.getTime() - 20 * HOUR)]);
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needFx = () => ok(!setupErr && BK.K1, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`);
  const logRows = async (tenant = tA) => q<{ dedupeKey: string; status: string; messageKey: string; domain: string; partyId: string | null; at: Date }>(`SELECT "dedupeKey", status, "messageKey", domain, "partyId", at FROM "ServiceMessageLog" WHERE "tenantId" = $1 ORDER BY at`, [tenant]);
  const tripRows = async () => (await logRows()).filter((r) => r.domain === "trips");

  // ═══════════════ PC ตัวควบคุม ═══════════════
  console.log("\n── PC: ตัวควบคุม ──");
  await st("PC-1", "[service] ฟิกซ์เจอร์: 2 ร้าน · หน่วย Bangkok/Tokyo · การจอง 8 รายการ CONFIRMED · ผู้ติดต่อ LINE 6 ราย", async () => {
    needFx();
    const rows = await q<{ id: string; status: string; channel: string }>(`SELECT id, status, channel FROM "TripBooking" WHERE id = ANY($1::text[])`, [Object.values(BK)]);
    eq(rows.length, 8, "จำนวนการจอง"); ok(rows.every((r) => r.status === "CONFIRMED"), `สถานะ: ${fmt(rows.map((r) => r.status))}`);
    eq(rows.filter((r) => r.channel === "WEB").length, 2, "การจองช่องทางเว็บ");
  });
  await st("PC-2", "[service] ด่านความปลอดภัย: APP_ENV ≠ production · LINE_API_BASE = ตัวจำลอง 127.0.0.1 · การเชื่อมต่อ LINE ของร้านทดสอบทุกแถว token ขึ้นต้น qct18tok", async () => {
    ok(process.env.APP_ENV !== "production" && process.env.VERCEL_ENV !== "production", "production");
    ok(process.env.LINE_API_BASE === FAKE_BASE && FAKE_BASE.startsWith("http://127.0.0.1:"), "LINE_API_BASE");
    const cs = await prisma.chatChannelConnection.findMany({ where: { tenantId: { in: tenantIds } }, select: { credentials: true, type: true } });
    ok(cs.length >= 2, "ไม่มีการเชื่อมต่อทดสอบ");
    for (const c of cs) ok(String(asRec(c.credentials)?.channelAccessToken ?? "").startsWith(TOKEN_PREFIX), "มี token ที่ไม่ใช่ของข้อสอบ");
  });
  await st("PC-3", "[service] ตัวจำลองรับ push จริงจาก facade แชท (pushLineMessagesToContact) · token ของข้อสอบ", async () => {
    needFx(); const m = mark();
    const r = await call(CHI, "pushLineMessagesToContact", { tenantId: tA }, { chatContactId: CC.C1, connectionId: conn, messages: [{ type: "text", text: "qc ping" }] });
    ok(r.ok === true, fmt(r)); const p = pushesSince(m); eq(p.length, 1, "push"); ok(p[0]?.token.startsWith(TOKEN_PREFIX), "token");
  });
  await st("PC-4", "[service] ประตูเดิม: notifyCustomer domain rooms (ข้ามเวลาเงียบ) ⇒ SENT ผ่านตัวจำลอง 1 ครั้ง · เรียกซ้ำ ⇒ duplicate", async () => {
    needFx(); const m = mark(); const key = `qc:tqe:pc:${"abcdefgh".split("").sort(() => Math.random() - 0.5).join("")}`;
    const inp = { unitId: uA, domain: "rooms", messageKey: "bill", chatContactId: CC.C1, vars: {}, dedupeKey: key, at: NOW0, bypassQuiet: true };
    const r1 = await call(GWI, "notifyCustomer", { tenantId: tA }, inp); eq(r1.status, "SENT", `ผล ${fmt(r1)}`);
    const r2 = await call(GWI, "notifyCustomer", { tenantId: tA }, inp); ok(r2.duplicate === true, fmt(r2));
    eq(pushesSince(m).length, 1, "push");
  });
  await st("PC-5", "[service] ข้อเท็จจริงของ R2: กุญแจที่มีช่วงเหมือนเบอร์ (tb0812345678…) ⇒ VALIDATION · ไม่เขียนแถว · ไม่ส่ง", async () => {
    needFx(); const m = mark(); const key = "trips:tb0812345678ab00:confirmation";
    ok(TH_PHONE_RE.test(key), "ตัวอย่างต้องตรงรูปเบอร์");
    const r = await call(GWI, "notifyCustomer", { tenantId: tA }, { unitId: uA, domain: "rooms", messageKey: "bill", chatContactId: CC.C1, vars: {}, dedupeKey: key, at: NOW0, bypassQuiet: true });
    eq([r.status, r.error], ["FAILED", "VALIDATION"], "ผล"); eq(pushesSince(m).length, 0, "push");
    eq((await logRows()).filter((x) => x.dedupeKey === key).length, 0, "แถว log");
  });
  await st("PC-6", "[service] ข้อเท็จจริงของ R1: การจองเว็บที่พิมพ์เบอร์ของคนอื่น ⇒ bookerPartyId = Party เจ้าของเบอร์ ซึ่งมีผู้ติดต่อ LINE บน OA ของหน่วย", async () => {
    needFx(); const r = await q<{ p: string }>(`SELECT "bookerPartyId" AS p FROM "TripBooking" WHERE id = $1`, [BK.KW]);
    eq(r[0]?.p, PTY.PV, "Party ของการจองเว็บ");
    ok((await prisma.chatContact.count({ where: { tenantId: tA, partyId: PTY.PV, channelConnectionId: conn } })) === 1, "Party นั้นมี LINE");
  });
  await st("PC-7", "[pure] ข้อเท็จจริงของ R6: renderTemplate เมื่อแม่แบบ en ว่าง ⇒ ข้อความไทย", () => {
    const f = fnOf(SETI, "renderTemplate"); ok(f, "ไม่มี renderTemplate");
    eq(f!({ type: "template" }, { th: "สวัสดี {ร้าน}", en: "" }, { ร้าน: "X" }, "en"), "สวัสดี X", "ข้อความ");
  });

  // ═══════════════ S ขอบเขต / กติกาโค้ด (รันได้วันนี้) ═══════════════
  console.log("\n── S: ขอบเขตไฟล์และกติกาโค้ด ──");
  const tip = git(["rev-parse", "--verify", "-q", "session/trips"]).trim();
  const BASE = git(["merge-base", "HEAD", "session/trips"]).trim() || tip;
  const same = (f: string) => !!tip && git(["diff", "--name-only", tip, "--", f]).trim() === "" && git(["ls-files", "--others", "--exclude-standard", "--", f]).trim() === "" && git(["ls-files", "--", f]).trim() !== "";
  const changedFiles = () => [...new Set([...git(["diff", "--name-only", BASE, "--", "prisma", "src", "next.config.ts", "scripts/fitness.mts", "scripts/trips-fixture.mts", "scripts/seed-trips-qc.mts"]).split("\n"),
    ...git(["ls-files", "--others", "--exclude-standard", "--", "prisma", "src"]).split("\n")].filter(Boolean))].filter((f) => !same(f) && !fromMainMerge(ROOT, f) && !changedOnlyByMainMerge(ROOT, BASE, f) && !fromW14b2Lane(ROOT, f) && !fromW15Lane(ROOT, f) && !fromT16a2Lane(ROOT, f) && !fromT16bLane(ROOT, f) /* ORACLE-EDIT T1.6b1 รอบ 1 (ข.4) */ && !fromT19Lane(ROOT, f) && !fromA14Lane(ROOT, f)); // ORACLE-EDIT W1.4b2 รอบ 6: ไฟล์ของ W1.4b2 ในงบ (หลังรวม T1.8a เข้าเลน l2)
  const numstat = (f: string): [number, number] => {
    const ns = git(["diff", "--numstat", BASE, "--", f]).trim().split(/\s+/);
    if (ns[0]) return [Number(ns[0]), Number(ns[1] || 0)];
    return existsSync(join(ROOT, f)) && git(["ls-files", "--", f]).trim() === "" ? [read(f).split("\n").length, 0] : [0, 0];
  };
  await st("S-1", `ℹ️ scope: [code] ไฟล์ที่แตะ ⊆ ใบสั่ง §3 + งบต่อไฟล์ (เทียบ merge-base ${BASE.slice(0, 9)} · ไม่นับไฟล์ที่ตรงกับ session/trips/มาจาก main)`, () => scopeInfo("S-1", () => {
    const allowed = new Set(LIMITED.map(([f]) => f)); ok(w14b2ControlOk(ROOT), "ตัวควบคุม: ตัวช่วย W1.4b2 ต้องปฏิเสธไฟล์นอกตาราง/เกินงบ"); // ORACLE-EDIT W1.4b2 รอบ 6
    const bad = changedFiles().filter((f) => !allowed.has(f));
    ok(bad.length === 0, `แตะไฟล์นอกขอบเขต: ${bad.slice(0, 6).join(", ")}`);
    for (const [f, maxDel, maxAdd] of LIMITED) { if (same(f) || fromW14b2Lane(ROOT, f) || fromW15Lane(ROOT, f) || fromT16a2Lane(ROOT, f) || fromT19Lane(ROOT, f) || fromA14Lane(ROOT, f)) continue; /* ORACLE-EDIT W1.4b2 รอบ 6: ส่วนที่ต่างจาก session/trips เป็นของ W1.4b2 และอยู่ในงบ §2 ของ W1.4b2 */ const [add, del] = numstat(f); ok(add <= maxAdd && del <= maxDel, `${f}: +${add} −${del} (จำกัด +${maxAdd} −${maxDel})`); }
  }));
  await st("S-2", "ℹ️ scope: [code] ไม่มี migration · ไม่แตะ prisma/ · src/lib/core/** แตะได้เฉพาะ defs/trips.ts · ไม่มีคีย์สิทธิ์ใหม่ (permissions.ts ตรงกับ session/trips)", () => scopeInfo("S-2", () => {
    const bad = changedFiles().filter((f) => f.startsWith("prisma/") || (f.startsWith("src/lib/core/") && f !== DEFS));
    ok(bad.length === 0, `แตะ: ${bad.slice(0, 4).join(", ")}`); ok(same("src/lib/core/permissions.ts") || fromA14Lane(ROOT, "src/lib/core/permissions.ts") /* ORACLE-EDIT A1.4a1 รอบ 2 (มติ §13): ไฟล์ของ A1.4a1 ในงบ §5.2 (fromA14Lane · เกินงบ/นอกตาราง ⇒ ยังนับ) */, "permissions.ts เปลี่ยน");
  }));
  await st("S-3", "ℹ️ scope: [code] ไม่มี event ใหม่: automation/labels.ts · webhooks/labels.ts ตรงกับ session/trips · outbox-consumers ไม่มีคีย์ travelled/cancel_choice/paid_after_expiry ใหม่", () => scopeInfo("S-3", () => {
    ok(["src/lib/automation/labels.ts", "src/lib/webhooks/labels.ts"].every((f) => same(f) || fromA14Lane(ROOT, f)) /* ORACLE-EDIT A1.4a1 รอบ 2 (มติ §13): ไฟล์ของ A1.4a1 ในงบ §5.2 (fromA14Lane · เกินงบ/นอกตาราง ⇒ ยังนับ) */, "ทะเบียน label เปลี่ยน");
    const a14c = fromA14Lane(ROOT, CONSUMERS); // ORACLE-EDIT A1.4a1 รอบ 2 (มติ §13): consumer ของ event A1.4 §5.8 (agency.allotment.released) เมื่อไฟล์อยู่ในงบ A1.4 เท่านั้น — บรรทัดอื่นยังตรวจ
    // ORACLE-EDIT A1.4a2 รอบ 2 (มติ §18): + consumer ของ a2 agency.request.created|decided|expired — เฉพาะเมื่อไฟล์อยู่ในงบ A1.4 (a14c) · consumer ใหม่อื่นยังแดง (ตัวควบคุมข้างล่าง)
    const a14Line = (c: boolean, l: string) => c && /^\+\s*"agency\.(allotment\.released|request\.(created|decided|expired))":/.test(l);
    const keep = (c: boolean, ls: string[]) => ls.filter((l) => l.startsWith("+") && !l.startsWith("+++") && !a14Line(c, l));
    const ctlLines = ['+  "agency.request.created": withAutomation(async () => {}),', '+  "agency.request.approved": withAutomation(async () => {}),', '+  "trips.waitlist.offered": withAutomation(async () => {}),'];
    ok(isDeepStrictEqual(keep(true, ctlLines), ctlLines.slice(1)) && keep(false, ctlLines).length === 3, "ตัวควบคุม: ตัวกรอง a2 ต้องข้ามเฉพาะ 3 event ของ a2 และเฉพาะเมื่อในงบ");
    const added = keep(a14c, git(["diff", "-U0", BASE, "--", CONSUMERS]).split("\n"));
    ok(!added.some((l) => /trips\.booking\.(travelled|cancel_choice|paid_after_expiry)|trips\.(waitlist|refund|departure)\./.test(l)), `บรรทัดใหม่: ${added.slice(0, 2).join(" | ").slice(0, 200)}`);
    ok(added.every((l) => /trips\.booking\.confirmed|trips\.payment\.due_soon|onTripsNotifyEvent|^\+\s*$|^\+\s*\/\//.test(l)), "บรรทัดที่เพิ่มนอก 2 consumer");
  }));
  await st("S-4", "[code] ไฟล์ใหม่ของใบไม่เรียกตัวส่ง LINE ตรง · ไม่ import modules/member|crm|chat · ไม่มี Flex", () => {
    for (const f of [NCORE, NSVC, JOBS]) {
      const s = stripComments(read(f)); if (!s) continue;
      ok(!/push(Line)?Messages?|replyFlex|api\.line\.me|sendLineToParty|lineCall\(/.test(s), `${f}: เรียกตัวส่ง LINE ตรง`);
      ok(!/@\/lib\/modules\/(member|crm|chat)\b/.test(s), `${f}: import โมดูลต้องห้าม`);
      ok(!/["']flex["']|\bflex\s*:/.test(s), `${f}: มี Flex (R7)`);
    }
  });
  await st("S-5", "[code] notify-core.ts บริสุทธิ์: ไม่มี prisma/db · ไม่มี Date.now() · ไม่มี new Date() ไม่มีอาร์กิวเมนต์ (ไม่มีไฟล์ = ผ่านโดยว่าง)", () => {
    const s = stripComments(read(NCORE)); if (!s) return;
    ok(!/@\/lib\/core\/db|prisma|tenantDb/.test(s), "แตะฐาน"); ok(!/Date\.now\(\)|new Date\(\s*\)/.test(s), "อ่านเวลาเครื่อง");
  });
  await st("S-6", "[code] notify-core.ts/notify.ts (ไฟล์ใหม่ของใบ · ทั้งไฟล์) + ℹ️ scope: บรรทัดที่เพิ่มใน jobs/booking-screens/manifest — ไม่มี AT TIME ZONE · ไม่มี LIKE/startsWith บน dedupeKey (R10)", async () => {
    // ORACLE-EDIT (r2): ไฟล์ที่มีอยู่ก่อนใบ (jobs.ts มี AT TIME ZONE ของ T0.8 runPdpaPurge ตั้งแต่ d13923f8e · ตรงกับ session/trips) ⇒ ตรวจเฉพาะบรรทัดที่ใบนี้เพิ่ม · ไฟล์ใหม่ ⇒ ทั้งไฟล์
    // TRIPS-PROCESS-LEAN §2 (แยกข้อ): ไฟล์ใหม่ของใบ (notify-core.ts · notify.ts — เพิ่มใน 29d1d36a0) ⇒ ตรวจทั้งไฟล์ตอนนี้เสมอ (เดิมว่างบนฐานหลังรวมเพราะ merge-base = HEAD)
    const T18_RULE = (f: string, s: string) => { ok(!/AT TIME ZONE/i.test(s), `${f}: AT TIME ZONE`); ok(!/dedupeKey"?\s*(LIKE|ILIKE)|dedupeKey\s*:\s*\{\s*(startsWith|contains)/i.test(s), `${f}: อ่าน dedupeKey แบบคำนำ`); };
    for (const f of [NCORE, NSVC]) { ok(read(f), `ยังไม่มี ${f}`); T18_RULE(f, stripComments(read(f))); }
    //   ไฟล์ที่มีอยู่ก่อนใบ (jobs/booking-screens/manifest) ⇒ "บรรทัดที่เพิ่มเทียบ merge-base" = diff ⇒ ข้อมูล
    await scopeInfo("S-6", () => { for (const f of [JOBS, BSCR, MANI]) {
      if (!read(f) || same(f)) continue;
      const isNew = !BASE || !git(["ls-tree", "--name-only", BASE, "--", f]).trim();
      const s = stripComments(isNew ? read(f) : git(["diff", "-U0", BASE, "--", f]).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).map((l) => l.slice(1)).join("\n"));
      T18_RULE(f, s);
    } });
  });
  await st("S-7", "ℹ️ scope: [code] ประตู: ทุกบรรทัดที่เปลี่ยนอยู่ในบล็อกรั้ว `// TRIPS T1.8 ▸ … ◂` (C-2) · ไม่เปลี่ยน = ผ่าน", () => scopeInfo("S-7", () => {
    if (same(GATE)) return;
    const now = read(GATE).split("\n");
    const inFence = (i: number) => { let open = false; for (let k = 0; k <= i; k++) { if (/TRIPS T1\.8 ▸/.test(now[k] ?? "")) open = true; if (/◂/.test(now[k] ?? "") && /TRIPS T1\.8|^\s*\/\/\s*◂/.test(now[k] ?? "") && k < i) open = false; } return open || /TRIPS T1\.8/.test(now[i] ?? ""); };
    const hunks = git(["diff", "-U0", BASE, "--", GATE]).split("\n").filter((l) => l.startsWith("@@"));
    for (const h of hunks) {
      const m = /\+(\d+)(?:,(\d+))?/.exec(h); if (!m) continue; const start = Number(m[1]) - 1, n = m[2] === undefined ? 1 : Number(m[2]);
      if (n === 0) { ok(inFence(Math.max(0, start)), `ลบบรรทัดนอกรั้วแถว ${start + 1}`); continue; }
      for (let i = start; i < start + n; i++) ok(inFence(i) || !(now[i] ?? "").trim(), `บรรทัด ${i + 1} นอกรั้ว: ${(now[i] ?? "").trim().slice(0, 80)}`);
    }
  }));
  await st("S-8", "ℹ️ scope: [code] ใบ a ไม่แตะชนิด abandonedBooking/reviewRequest และแม่แบบของใบอื่น (R5 · §8)", () => scopeInfo("S-8", () => {
    for (const f of [NCORE, NSVC, JOBS, CONSUMERS]) {
      if (same(f)) continue;
      const added = (existsSync(join(ROOT, f)) && git(["ls-files", "--", f]).trim() === "" ? read(f) : git(["diff", "-U0", BASE, "--", f]).split("\n").filter((l) => l.startsWith("+")).join("\n"));
      const hit = OTHER_KINDS.filter((k) => new RegExp(`["'\`]${k}["'\`]`).test(stripComments(added)));
      ok(hit.length === 0, `${f}: ${hit.join(", ")}`);
    }
  }));

  // ═══════════════ กลุ่มฟีเจอร์ ═══════════════
  const NC = NCI.mod;
  const ncFn = (n: string) => (NC && typeof NC[n] === "function" ? (NC[n] as AnyFn) : null);
  const trFn = (n: string) => (TR && typeof TR[n] === "function" ? (TR[n] as AnyFn) : null);
  const needCore = () => (!NC ? `${NCORE} (${NCI.err.slice(0, 60)})` : ["keyId", "tripsMsgKey", "reminderWindow", "checkTripsMsgTemplate", "renderTripsPreview"].filter((n) => !ncFn(n)).map((n) => `notify-core.${n}`).join(", ") || null);
  const needSvc = () => ["notifyTripBooking", "onTripsNotifyEvent"].filter((n) => !trFn(n)).map((n) => `facade trips.${n}`).join(", ") || null;
  const needJob = () => (!trFn("runCustomerMessages") ? "facade trips.runCustomerMessages" : null);
  const needGateTrips = async () => { const r = await call(GWI, "notifyCustomer", { tenantId: tA }, { unitId: uA, domain: "trips", messageKey: "confirmation", chatContactId: CC.C1, vars: {}, dedupeKey: `trips:qc:probe${STAMP.replace(/\d/g, "x")}`, at: NOW0, bypassQuiet: true }); await pool.query(`DELETE FROM "ServiceMessageLog" WHERE "tenantId" = $1 AND "dedupeKey" LIKE 'trips:qc:probe%'`, [tA]); return r.error === "VALIDATION" ? "ประตูไม่รับ domain trips" : null; };
  const gateTripsMissing = setupErr ? "ฟิกซ์เจอร์ไม่สำเร็จ" : await needGateTrips().catch((e) => errMsg(e));
  FAKE.length = 0; // ข้อลองประตูข้างบนอาจส่งจริงถึงตัวจำลอง — ไม่นับ
  const enableKinds = async (unit: string, kinds: Rec) => setV([{ key: "trips.msg.enabled", scope: "UNIT", scopeId: unit, value: { ...Object.fromEntries([...KINDS_A, ...OTHER_KINDS, "minNotMet", "insuranceMissing", "licenseExpiring", "pdpaRequestDue"].map((k) => [k, false])), ...kinds } }]);
  const notify = (bookingId: string, kind: string, now: Date, extra: Rec = {}, unit = uA, tenant = tA) => call(TRI, "notifyTripBooking", { tenantId: tenant, unitId: unit }, { bookingId, kind, ...extra }, { now });
  const runJob = (now: Date, extra: Rec = {}) => call(TRI, "runCustomerMessages", now, { tenantIds: [tA], ...extra });
  const keyOf = (kind: string, p: Rec): string => String(ncFn("tripsMsgKey")?.(kind, p) ?? "");
  /** ORACLE-EDIT (r2): เวลาเงียบ 1 นาทีที่ห่างเวลาเครื่องตอนนี้ 12 ชม. (เวลาไทย) ⇒ เส้นที่อ่านเวลาเครื่อง (consumer) ไม่ตกเวลาเงียบไม่ว่ารันกี่โมง */
  const farQuiet = () => { const t = new Date(Date.now() + 7 * HOUR + 12 * HOUR); const hm = (d: Date) => `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`; return { start: hm(t), end: hm(new Date(t.getTime() + MIN)) }; };
  const resetLog = async () => pool.query(`DELETE FROM "ServiceMessageLog" WHERE "tenantId" = ANY($1::text[]) AND domain = 'trips'`, [tenantIds]);

  await group("P", "ตัวช่วยบริสุทธิ์ (notify-core)", needCore, async () => {
    await st("P-1", "[pure] keyId แทนตัวเลขด้วย A–J · ไม่มีตัวเลขเหลือ · แปลงกลับได้ไม่ชน · อักขระนอก [a-z0-9_-] ⇒ null", () => {
      const f = ncFn("keyId")!;
      eq(f("tb0812345678ab00"), "tbAIBCDEFGHIabAA", "แปลง"); ok(f("ab1") !== f("ab2") && f("a1b") !== f("ab1"), "ชนกัน"); eq(f("AB?"), null, "อักขระนอกชุด");
    });
    await st("P-2", "[pure] tripsMsgKey: id รูปเบอร์ (tb0812345678…) ⇒ กุญแจไม่ตรง TH_PHONE_RE · ไม่มีตัวเลข · ≤ 200 · รูป §4.5 ครบ 3 ชนิด", () => {
      const f = ncFn("tripsMsgKey")!;
      const ks = [f("confirmation", { bookingId: "tb0812345678ab00" }), f("reminder1Day", { bookingId: "tb0812345678ab00", departureId: "td0899999999zz00", travelDate: "2027-03-02" }), f("paymentDue", { bookingId: "tb0812345678ab00", dueId: "tp0612345678", eventId: "cm0912345678" })].map(String);
      // ORACLE-EDIT (r2 · มติผู้คุม P-2): ส่วน "ชนิด" (ช่องที่ 3) = ชื่อคงที่จากทะเบียน (reminder1Day มีเลขได้) · ส่วน id/วันที่ต้องไม่มีตัวเลข
      //   · กุญแจทั้งเส้นต้องผ่านตัวกรองจริงของประตู (DEDUPE_RE + TH_PHONE_RE ของ notify-customer.ts:97–98) — เดิม `!/\d/` ทั้งเส้นขัดกับรูป §4.5 เอง
      const GATE_DEDUPE_RE = /^[A-Za-z0-9:._-]+$/; // = notify-customer.ts:97
      for (const [i, k] of ks.entries()) {
        const seg = k.split(":"); const kind = KINDS_A[i];
        ok(seg[0] === "trips" && seg[2] === kind, `รูปกุญแจ ${k}`);
        ok(seg.filter((_, j) => j !== 2).every((x) => !/\d/.test(x)), `ส่วน id/วันที่มีตัวเลข ${k}`);
        ok(!TH_PHONE_RE.test(k) && GATE_DEDUPE_RE.test(k) && k.length <= 200, `กุญแจไม่ผ่านตัวกรองของประตู ${k}`);
        ok(k.startsWith("trips:tbAIBCDEFGHIabAA:"), `คำนำ ${k}`);
      }
      ok(ks[0] === "trips:tbAIBCDEFGHIabAA:confirmation" && ks[1].split(":").length === 5 && ks[2].split(":").length === 5, fmt(ks));
      ok(f("reminder1Day", { bookingId: "tbaa", departureId: "dd", travelDate: "2027-03-02" }) !== f("reminder1Day", { bookingId: "tbaa", departureId: "dd", travelDate: "2027-03-05" }), "วันต่าง กุญแจต้องต่าง");
    });
    await st("P-3", "[pure] reminderWindow: รอบ 2027-03-02 Bangkok ⇒ [2027-03-01 17:00+07, 2027-03-02 00:00+07) · Tokyo ⇒ เวลาญี่ปุ่น", () => {
      const f = ncFn("reminderWindow")!;
      const a = asRec(f(D1, "Asia/Bangkok")); eq([(a?.from as Date)?.toISOString(), (a?.to as Date)?.toISOString()], [BKK("2027-03-01", "17:00").toISOString(), BKK(D1, "00:00").toISOString()], "Bangkok");
      const b = asRec(f(D1, "Asia/Tokyo")); eq([(b?.from as Date)?.toISOString(), (b?.to as Date)?.toISOString()], [JST("2027-03-01", "17:00").toISOString(), JST(D1, "00:00").toISOString()], "Tokyo");
    });
    await st("P-4", "[pure] checkTripsMsgTemplate: คำต้องห้าม · {ลิงก์} บังคับ · ยาวเกิน · ไทยในอังกฤษ · มติ W4 คำเดี่ยว+normalize (5 ทางเลี่ยงของนักล่าถูกปฏิเสธ) · ค่าเริ่ม 3 ชนิด (th/en) ผ่าน", () => {
      const f = (k: string, v: unknown) => asRec(ncFn("checkTripsMsgTemplate")!(k, v)) ?? {};
      const codes = (r: Rec) => asArr(r.issues).map((i) => i.code);
      ok(codes(f("confirmation", { th: "คืนเงินอัตโนมัติ {ลิงก์}" })).includes("FORBIDDEN_TERM"), "อัตโนมัติ");
      ok(codes(f("confirmation", { th: "ok {ลิงก์}", en: "refund within 7 days {ลิงก์}" })).includes("FORBIDDEN_TERM"), "refund within");
      ok(codes(f("confirmation", { th: "ยืนยันทันที {ลิงก์}" })).includes("FORBIDDEN_TERM"), "ยืนยันทันที");
      // ORACLE-EDIT (รอบ 6 · มติ W4): เดิม "'ทันที' นอกวลีคืนเงิน/ยืนยันต้องผ่าน" (R9) — มติ W4 ห้ามคำเดี่ยว ไม่ใช้ระยะห่างระหว่างคำ ⇒ ต้องถูกปฏิเสธ
      ok(codes(f("reminder1Day", { th: "พรุ่งนี้เจอกัน ติดต่อร้านได้ทันที {ลิงก์}" })).includes("FORBIDDEN_TERM"), "W4: 'ทันที' คำเดี่ยว");
      // 5 ทางเลี่ยงที่นักล่าพบ (ช่องว่างแทรก · คำแทรกยาว · อักขระความกว้างศูนย์ · คำแทรกอังกฤษ · คำพ้อง right away)
      for (const [loc, text] of [["th", "ยืนยัน ทันที"], ["th", "ยืนยันการจองของท่านแล้วทันที"], ["th", "อัต\u200Bโนมัติ"], ["en", "confirm your dive trip booking immediately"], ["en", "we refund you right away"]] as const) {
        const v = loc === "th" ? { th: `${text} {ลิงก์}`, en: "" } : { th: "ข้อความ {ลิงก์}", en: `${text} {ลิงก์}` };
        ok(codes(f("confirmation", v)).includes("FORBIDDEN_TERM"), `W4 ทางเลี่ยง (${loc}): ${JSON.stringify(text)}`);
      }
      for (const w of ["instantly", "Automatically", "guaranteed", "การันตี", "รับประกัน"]) ok(codes(f("paymentDue", { th: "ข้อความ {ลิงก์}", en: `pay ${w} {ลิงก์}` })).includes("FORBIDDEN_TERM") || codes(f("paymentDue", { th: `${w} {ลิงก์}`, en: "" })).includes("FORBIDDEN_TERM"), `W4 คำเดี่ยว ${w}`);
      eq(f("reminder1Day", { th: "พรุ่งนี้เจอกัน ติดต่อร้านได้ตลอด {ลิงก์}", en: "See you tomorrow, contact the shop any time {ลิงก์}" }).ok, true, "ตัวควบคุม: ข้อความปกติต้องผ่าน");
      ok(codes(f("reminder1Day", { th: "พรุ่งนี้เจอกัน" })).includes("LINK_REQUIRED"), "ไม่มีลิงก์");
      ok(codes(f("paymentDue", { th: `${"ก".repeat(1001)}{ลิงก์}` })).includes("TOO_LONG"), "ยาว");
      ok(codes(f("confirmation", { th: "x {ลิงก์}", en: "Booked at ร้าน {ลิงก์}" })).includes("THAI_IN_EN"), "ไทยใน en"); eq(f("confirmation", { th: "x {ลิงก์}", en: "Booked {ร้าน} {ลิงก์}" }).ok, true, "{ร้าน} ใน en ผ่าน");
      const getDef = fnOf(SETI, "getDef")!; for (const k of KINDS_A) eq(f(k, asRec(getDef(`trips.msg.${k}`))?.defaults && asRec(asRec(getDef(`trips.msg.${k}`))?.defaults)?._fallback).ok, true, `ค่าเริ่ม ${k}`);
    });
    await st("P-5", "[pure] renderTripsPreview: วงเล็บปีกกาในค่าตัวแปร (ชื่อสินค้า) ไม่ถูกแทนซ้ำ · en ว่าง ⇒ ไทย · แม่แบบผิด ⇒ fallback true + ข้อความมาตรฐาน", () => {
      const f = (v: unknown, loc: string) => asRec(ncFn("renderTripsPreview")!("confirmation", v, { สินค้า: "ทริป {ลิงก์}", ลิงก์: "https://x/y", ร้าน: "ร้าน" }, loc)) ?? {};
      const a = f({ th: "{สินค้า} {ลิงก์}", en: "{สินค้า} {ลิงก์}" }, "th"); eq(a.text, "ทริป {ลิงก์} https://x/y", "ไม่แทนซ้ำ"); eq(a.fallback, false, "fallback");
      eq(f({ th: "ไทย {ลิงก์}", en: "" }, "en").text, "ไทย https://x/y", "en ว่าง ⇒ ไทย");
      const c = f({ th: "คืนเงินอัตโนมัติ {ลิงก์}" }, "th"); eq(c.fallback, true, "fallback"); ok(!String(c.text).includes("อัตโนมัติ"), "ยังใช้ข้อความต้องห้าม");
    });
  });

  await group("GW", "ประตู platform (เพิ่มอย่างเดียว · R8)", () => gateTripsMissing, async () => {
    await st("GW-1", "[service] domain trips ⇒ แม่แบบ trips.msg.confirmation · domain 'trip' ⇒ VALIDATION", async () => {
      await resetLog(); const m = mark();
      const r = await call(GWI, "notifyCustomer", { tenantId: tA }, { unitId: uA, domain: "trips", messageKey: "confirmation", chatContactId: CC.C1, vars: { ร้าน: "ร้านคิวซี", ลิงก์: "https://qc-trips.invalid/x" }, dedupeKey: "trips:qc:gwone", at: NOW0, bypassQuiet: true });
      eq(r.status, "SENT", fmt(r)); ok(textOf(pushesSince(m)[0]!).includes("ร้านคิวซี"), "ข้อความไม่ใช่แม่แบบ trips");
      const r2 = await call(GWI, "notifyCustomer", { tenantId: tA }, { unitId: uA, domain: "trip", messageKey: "confirmation", chatContactId: CC.C1, vars: {}, dedupeKey: "trips:qc:gwtwo", at: NOW0 }); eq(r2.error, "VALIDATION", fmt(r2));
    });
    await st("GW-2", "[service] scope.productId: แม่แบบชั้น PRODUCT ชนะชั้น UNIT · ไม่ส่ง scope ⇒ ชั้น UNIT", async () => {
      await setV([{ key: "trips.msg.confirmation", scope: "UNIT", scopeId: uA, value: { th: "หน่วย {ลิงก์}", en: "" } }, { key: "trips.msg.confirmation", scope: "PRODUCT", scopeId: PRD.R.id, value: { th: "สินค้า {ลิงก์}", en: "" } }]);
      const m = mark(); const base = { unitId: uA, domain: "trips", messageKey: "confirmation", chatContactId: CC.C1, vars: { ลิงก์: "L" }, at: NOW0, bypassQuiet: true };
      await call(GWI, "notifyCustomer", { tenantId: tA }, { ...base, scope: { productId: PRD.R.id }, dedupeKey: "trips:qc:gwp" });
      await call(GWI, "notifyCustomer", { tenantId: tA }, { ...base, dedupeKey: "trips:qc:gwu" });
      eq(pushesSince(m).map(textOf), ["สินค้า L", "หน่วย L"], "ข้อความ");
    });
    await st("GW-3", "[service] localized.en: ผู้ติดต่อ en + แม่แบบ en ไม่ว่าง ⇒ ตัวแปร en · แม่แบบ en ว่าง ⇒ ข้อความไทย + ตัวแปรไทย (R6) · ผู้ติดต่อ th ⇒ ไทย", async () => {
      await setV([{ key: "trips.msg.confirmation", scope: "UNIT", scopeId: uA, value: { th: "ไทย {วันเดินทาง} {ลิงก์}", en: "EN {วันเดินทาง} {ลิงก์}" } }]);
      await pool.query(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = 'trips.msg.confirmation' AND scope = 'PRODUCT'`, [tA]).catch(() => undefined);
      const base = { unitId: uA, domain: "trips", messageKey: "confirmation", vars: { วันเดินทาง: "อ. 2 มี.ค.", ลิงก์: "Lth" }, localized: { en: { vars: { วันเดินทาง: "Tue 2 Mar", ลิงก์: "Len" } } }, at: NOW0, bypassQuiet: true };
      let m = mark(); await call(GWI, "notifyCustomer", { tenantId: tA }, { ...base, chatContactId: CC.C2, dedupeKey: "trips:qc:gwen" }); eq(pushesSince(m).map(textOf), ["EN Tue 2 Mar Len"], "en");
      await setV([{ key: "trips.msg.confirmation", scope: "UNIT", scopeId: uA, value: { th: "ไทย {วันเดินทาง} {ลิงก์}", en: "" } }]);
      m = mark(); await call(GWI, "notifyCustomer", { tenantId: tA }, { ...base, chatContactId: CC.C2, dedupeKey: "trips:qc:gwenempty" }); eq(pushesSince(m).map(textOf), ["ไทย อ. 2 มี.ค. Lth"], "en ว่าง ⇒ ไทยทั้งข้อความ");
      m = mark(); await call(GWI, "notifyCustomer", { tenantId: tA }, { ...base, chatContactId: CC.C1, dedupeKey: "trips:qc:gwth" }); eq(pushesSince(m).map(textOf), ["ไทย อ. 2 มี.ค. Lth"], "th");
    });
    await st("GW-4", "[code] ผู้เรียกเดิม (booking-notify · dorm-* · booking-waitlist · modules/dorm) ตรงกับ session/trips · refs ใช้ spread แบบมีเงื่อนไข", () => {
      for (const f of ["src/lib/platform/booking-notify.ts", "src/lib/platform/dorm-line.ts", "src/lib/platform/dorm-pay.ts", "src/lib/platform/dorm-announce.ts", "src/lib/platform/booking-waitlist.ts", "src/lib/modules/dorm/dunning.ts", "src/lib/modules/dorm/parcel.ts"]) ok(same(f), `${f} เปลี่ยน`);
      ok(/\.\.\.\(\s*input\.scope\?\.productId\s*\?/.test(read(GATE).replace(/\s+/g, " ")), "refs ไม่ได้ใช้ spread แบบมีเงื่อนไข");
    });
  });

  const needFeature = () => needCore() ?? needSvc() ?? (gateTripsMissing || null);
  await group("C", "ยืนยันการจอง", needFeature, async () => {
    await resetLog(); await enableKinds(uA, { confirmation: true });
    await pool.query(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = 'trips.msg.confirmation'`, [tA]).catch(() => undefined);
    await st("C-1", "[service] K1 (หน้าร้าน · P1 th) ⇒ push 1 · ลิงก์ https://qc-trips.invalid/book/<slug>/my/<token> · ไม่มีชื่อ/เบอร์ · ข้อความธรรมดา", async () => {
      const m = mark(); const r = await notify(BK.K1, "confirmation", NOW0); eq(r.status, "SENT", fmt(r));
      const p = pushesSince(m); eq(p.length, 1, "push"); eq(p[0]?.json?.messages?.[0]?.type, "text", "ชนิดข้อความ");
      const tok = fnOf(TRI, "bookingPublicToken")?.(BK.K1) as string | undefined;
      ok(textOf(p[0]!).includes(`https://qc-trips.invalid/book/${SA}/my/${tok ?? "?"}`), `ลิงก์: ${textOf(p[0]!).slice(0, 200)}`);
      ok(!NAMES.some((n) => textOf(p[0]!).includes(n)) && !PHONES.some((x) => textOf(p[0]!).includes(x)), "มีข้อมูลบุคคล");
      eq(r.dedupeKey, keyOf("confirmation", { bookingId: BK.K1 }), "กุญแจ");
    });
    await st("C-2", "[service] K2 (P2 en) ⇒ ข้อความอังกฤษ · ลิงก์มี ?lang=en · ไม่มีอักษรไทยนอกชื่อร้าน/สินค้า", async () => {
      const m = mark(); await notify(BK.K2, "confirmation", NOW0); const t = textOf(pushesSince(m)[0] ?? ({} as FakeReq));
      ok(/\?lang=en/.test(t), t.slice(0, 200)); ok(!/[฀-๿]/.test(t.replace("ร้านทดสอบ T1.8", "").replace(/Racha \{ลิงก์\} trip/, "")), `ไทย: ${t.slice(0, 200)}`);
    });
    await st("C-3", "[service] ชื่อสินค้ามี {ลิงก์} ⇒ ออกตามตัวอักษร ไม่ถูกแทนเป็นลิงก์", async () => {
      const rows = (await tripRows()).filter((x) => x.dedupeKey === keyOf("confirmation", { bookingId: BK.K1 })); ok(rows.length === 1, "ไม่มีแถว C-1");
      const last = FAKE.filter((x) => x.path === "/v2/bot/message/push").map(textOf).find((t) => t.includes("ทริปราชา")) ?? ""; ok(last.includes("ทริปราชา {ลิงก์} ทดสอบ"), last.slice(0, 200));
    });
    await st("C-4", "[service] เวลาเงียบ: 23:30 ของการจองที่สร้าง 23:10 ⇒ ส่ง · สร้าง 20:00 ⇒ SKIPPED_QUIET + retryAt 08:00", async () => {
      await resetLog(); const night = BKK("2027-03-01", "23:30");
      await pool.query(`UPDATE "TripBooking" SET "createdAt" = $2 WHERE id = $1`, [BK.K1, BKK("2027-03-01", "23:10")]);
      await pool.query(`UPDATE "TripBooking" SET "createdAt" = $2 WHERE id = $1`, [BK.K2, BKK("2027-03-01", "20:00")]);
      try { // ORACLE-EDIT (r2): คืนฟิกซ์เจอร์ใน finally (กันแดงลาม)
        const a = await notify(BK.K1, "confirmation", night), b = await notify(BK.K2, "confirmation", night);
        eq(a.status, "SENT", fmt(a)); eq(b.status, "SKIPPED_QUIET", fmt(b)); eq(new Date(String(b.retryAt)).toISOString(), BKK("2027-03-02", "08:00").toISOString(), "retryAt");
      } finally { await pool.query(`UPDATE "TripBooking" SET "createdAt" = $2 WHERE "tenantId" = $1`, [tA, new Date(NOW0.getTime() - 20 * HOUR)]); }
    });
    await st("C-5", "[service] สถานะ HOLD/CANCELLED · ช่องทาง OTA/IMPORT ⇒ ไม่เรียกประตู (ไม่มีแถว · ไม่มี push)", async () => {
      await resetLog(); const m = mark();
      for (const [col, val] of [["status", "HOLD"], ["status", "CANCELLED"], ["channel", "OTA"], ["channel", "IMPORT"]] as const) {
        const prev = (await q<Rec>(`SELECT "${col}" AS v FROM "TripBooking" WHERE id = $1`, [BK.K3]))[0]?.v;
        await pool.query(`UPDATE "TripBooking" SET "${col}" = $2 WHERE id = $1`, [BK.K3, val]);
        try { const r = await notify(BK.K3, "confirmation", NOW0); ok(!["SENT", "NO_CHANNEL", "SENDING"].includes(String(r.status)), `${col}=${val}: ${fmt(r)}`); }
        finally { await pool.query(`UPDATE "TripBooking" SET "${col}" = $2 WHERE id = $1`, [BK.K3, prev]); } // ORACLE-EDIT (r2): คืนฟิกซ์เจอร์ใน finally (กันแดงลาม)
      }
      eq(pushesSince(m).length, 0, "push"); eq((await tripRows()).length, 0, "แถว log");
    });
    await st("C-6", "[service] สวิตช์หลัก: confirmation ปิด ⇒ DISABLED และไม่มีคำสั่ง SQL ใดแตะ ServiceMessageLog (ไม่เรียกประตูเลย) · ปิดชั้นสินค้าแม้เปิดชั้นหน่วย ⇒ ไม่ส่ง", async () => {
      await resetLog(); await enableKinds(uA, { confirmation: false });
      const { r, sql } = await capture(() => notify(BK.K1, "confirmation", NOW0)); eq(r.status, "DISABLED", fmt(r));
      ok(!sql.some((s) => /ServiceMessageLog/.test(s)), "แตะ ServiceMessageLog");
      await enableKinds(uA, { confirmation: true });
      await setV([{ key: "trips.msg.enabled", scope: "PRODUCT", scopeId: PRD.R.id, value: Object.fromEntries([...KINDS_A, ...OTHER_KINDS, "minNotMet", "insuranceMissing", "licenseExpiring", "pdpaRequestDue"].map((k) => [k, false])) }]);
      try { eq((await notify(BK.K1, "confirmation", NOW0)).status, "DISABLED", "ชั้นสินค้า"); }
      finally { await pool.query(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = 'trips.msg.enabled' AND scope = 'PRODUCT'`, [tA]); } // ORACLE-EDIT (r2): คืนฟิกซ์เจอร์ใน finally (กันแดงลาม)
    });
    await st("C-7", "[service] ค่าเริ่มของทะเบียน: หน่วยที่ไม่เคยตั้ง T69 ⇒ ไม่ส่งชนิดใดเลย (R5)", async () => {
      const getDef = fnOf(SETI, "getDef")!; const d = asRec(asRec(getDef("trips.msg.enabled"))?.defaults) ?? {};
      for (const [tpl, v] of Object.entries(d)) for (const [k, on] of Object.entries(asRec(v) ?? {})) ok(on === false, `ค่าเริ่ม ${tpl}.${k} = ${on}`);
      eq((await notify(BK.KT, "confirmation", NOW0, {}, uT)).status, "DISABLED", "หน่วยโตเกียว (ไม่ได้ตั้ง)");
    });
  });

  await group("R", "ผู้รับ (R1)", needFeature, async () => {
    await resetLog(); await enableKinds(uA, { confirmation: true, reminder1Day: true, paymentDue: true });
    await st("R-1", "[service] การจองเว็บที่พิมพ์เบอร์ของ PV (Party มี LINE) ⇒ ไม่ส่งถึง PV · NO_RECIPIENT · ไม่มีแถว log", async () => {
      const m = mark(); const r = await notify(BK.KW, "confirmation", NOW0);
      eq(r.status, "NO_RECIPIENT", fmt(r)); eq(pushesSince(m).length, 0, "push");
      ok(!(await tripRows()).some((x) => x.partyId === PTY.PV), "มีแถวของ PV");
    });
    await st("R-2", "[service] การจองเว็บที่มีรหัสผูก (ผู้ติดต่อไม่มี Party) ⇒ ส่งถึงผู้ติดต่อนั้น (ส่ง chatContactId อย่างเดียว · ภาษา en)", async () => {
      const m = mark(); const r = await notify(BK.KL, "confirmation", NOW0); eq(r.status, "SENT", fmt(r));
      const p = pushesSince(m); eq(p.length, 1, "push"); const ext = (await prisma.chatContact.findFirst({ where: { id: CC.CX }, select: { externalUserId: true } }))?.externalUserId;
      eq(p[0]?.json?.to, ext, "ผู้รับ");
    });
    await st("R-3", "[service] Party ที่ถูกรวม (POLD → P1) ⇒ ส่งถึงผู้ติดต่อของ P1 ไม่ใช่ของ POLD", async () => {
      const m = mark(); const r = await notify(BK.KM, "confirmation", NOW0); eq(r.status, "SENT", fmt(r));
      const ext = (await prisma.chatContact.findFirst({ where: { id: CC.C1 }, select: { externalUserId: true } }))?.externalUserId; eq(pushesSince(m)[0]?.json?.to, ext, "ผู้รับ");
    });
    await st("R-4", "[service] P3 ไม่มี LINE (หน้าร้าน) ⇒ แถว NO_CHANNEL · ไม่มี push", async () => {
      const m = mark(); const r = await notify(BK.K3, "confirmation", NOW0); eq(r.status, "NO_CHANNEL", fmt(r)); eq(pushesSince(m).length, 0, "push");
    });
    await st("R-5", "[service] ข้ามร้าน: ctx ร้าน B + การจองร้าน A ⇒ NOT_FOUND · ไม่มีแถวในร้านใด", async () => {
      const before = (await logRows(tB)).length + (await tripRows()).length; const r = await notify(BK.K1, "confirmation", NOW0, {}, uB, tB);
      eq(r.status, "NOT_FOUND", fmt(r)); eq((await logRows(tB)).length + (await tripRows()).length, before, "แถว");
    });
    await st("R-6", "[service] รหัสผูกของการจองเว็บ แต่ผู้ติดต่อผูก Party อื่น (ไม่ใช่ผู้จอง) ⇒ ไม่ใช้ผู้ติดต่อนั้น", async () => {
      await resetLog(); await linkCode(BK.KW, CC.C1); const m = mark(); const r = await notify(BK.KW, "confirmation", NOW0);
      ok(r.status !== "SENT", fmt(r)); eq(pushesSince(m).length, 0, "push");
      await pool.query(`DELETE FROM "ChatLinkCode" WHERE "tenantId" = $1 AND "refId" = $2`, [tA, BK.KW]);
    });
  });

  await group("M", "เตือนวันก่อนเดินทาง", () => needFeature() ?? needJob(), async () => {
    await resetLog(); await enableKinds(uA, { reminder1Day: true }); await enableKinds(uT, { reminder1Day: true });
    const remK1 = () => keyOf("reminder1Day", { bookingId: BK.K1, departureId: DEP.D1, travelDate: D1 });
    await st("M-1", "[job] 16:45 ⇒ ไม่ส่ง · 17:00 ⇒ ส่ง K1 ครั้งเดียว · 17:15 ⇒ ไม่เพิ่ม", async () => {
      const m = mark(); await runJob(BKK("2027-03-01", "16:45")); ok(!(await tripRows()).some((x) => x.dedupeKey === remK1()), "ส่งก่อน 17:00");
      await runJob(BKK("2027-03-01", "17:00")); await runJob(BKK("2027-03-01", "17:15"));
      eq((await tripRows()).filter((x) => x.dedupeKey === remK1() && x.status === "SENT").length, 1, "SENT");
      ok(pushesSince(m).length >= 1, "push");
    });
    await st("M-2", "[job] จองหลังจุดเตือน (createdAt 17:30 วันก่อน) ⇒ ไม่เตือน", async () => {
      await resetLog(); await pool.query(`UPDATE "TripBooking" SET "createdAt" = $2 WHERE id = $1`, [BK.K2, BKK("2027-03-01", "17:30")]);
      await runJob(BKK("2027-03-01", "18:00")); ok(!(await tripRows()).some((x) => x.dedupeKey.includes(String(ncFn("keyId")!(BK.K2)))), "เตือน K2");
      await pool.query(`UPDATE "TripBooking" SET "createdAt" = $2 WHERE id = $1`, [BK.K2, new Date(NOW0.getTime() - 20 * HOUR)]);
    });
    await st("M-3", "[service] วันเดินทาง 09:00 ⇒ ไม่ส่ง 'พรุ่งนี้' (BAD_STATE หรือ SKIPPED_PRECHECK_TOO_LATE)", async () => {
      await resetLog(); const r = await notify(BK.K1, "reminder1Day", BKK(D1, "09:00")); ok(r.status !== "SENT", fmt(r));
    });
    await st("M-4", "[service] ย้ายรอบระหว่าง claim กับ ส่ง (กุญแจของ D1 · การจองอยู่ D5 แล้ว) ⇒ ยับยั้ง (SKIPPED_PRECHECK_* · ไม่มี push)", async () => {
      await resetLog(); await pool.query(`UPDATE "TripBooking" SET "departureId" = $2, "travelDate" = $3 WHERE id = $1`, [BK.K4, DEP.D5, D5]);
      try { // ORACLE-EDIT (r2): คืนฟิกซ์เจอร์ใน finally (กันแดงลาม)
        const m = mark(); const r = await notify(BK.K4, "reminder1Day", BKK("2027-03-01", "17:00"), { departureId: DEP.D1, travelDate: D1 });
        ok(r.status !== "SENT", fmt(r)); eq(pushesSince(m).length, 0, "push");
      } finally { await pool.query(`UPDATE "TripBooking" SET "departureId" = $2, "travelDate" = $3 WHERE id = $1`, [BK.K4, DEP.D1, D1]); }
    });
    await st("M-5", "[job] คำขอคืนเงินเปิด ⇒ รอบนี้ไม่เตือนและไม่เขียนแถว · คำขอถูกปฏิเสธภายหลัง ⇒ รอบถัดไปเตือนได้ (R4)", async () => {
      // ORACLE-EDIT (r2): ฟิกซ์เจอร์ต้องผ่าน CHECK ของตาราง (by · reasonKind · choice — migration 20270201000100_trips:958–961) · ลบคำขอใน finally (คำขอเปิดค้าง ⇒ HELD ลามกลุ่ม D)
      await resetLog(); const rq = await insertRow("TripRefundRequest", { id: rid("rq"), tenantId: tA, unitId: uA, bookingId: BK.K1, status: "REQUESTED", by: "STAFF", reasonKind: "CUSTOMER", choice: "MONEY", updatedAt: new Date() });
      try {
        await runJob(BKK("2027-03-01", "17:00")); ok(!(await tripRows()).some((x) => x.dedupeKey === remK1()), "มีแถวขณะคำขอเปิด");
        await pool.query(`UPDATE "TripRefundRequest" SET status = 'REJECTED' WHERE id = $1`, [rq]);
        await runJob(BKK("2027-03-01", "17:15")); eq((await tripRows()).filter((x) => x.dedupeKey === remK1() && x.status === "SENT").length, 1, "หลังปฏิเสธ");
      } finally { await pool.query(`DELETE FROM "TripRefundRequest" WHERE id = $1`, [rq]); }
    });
    await st("M-6", "[job] รอบถูกร้านยกเลิก ⇒ ไม่เตือน", async () => {
      // ORACLE-EDIT (r2): เดิมนับแถวเตือนทั้งร้าน — 17:00 ไทย = 19:00 JST อยู่ในหน้าต่างของ KT (หน่วยโตเกียว เปิด reminder1Day ตั้งแต่ต้นกลุ่ม) ⇒ 1 แถวเสมอ
      //   ⇒ นับเฉพาะกุญแจของรอบ D1 + ตัวควบคุมบวก: KT ต้องถูกเตือนในรอบงานเดียวกัน (งานรันจริง) · คืนรอบเป็น OPEN ใน finally (กันแดงลาม M-8 D X E T L)
      await resetLog(); await pool.query(`UPDATE "TripDeparture" SET status = 'CANCELLED' WHERE id = $1`, [DEP.D1]);
      try {
        await runJob(BKK("2027-03-01", "17:00")); const rows = (await tripRows()).filter((x) => x.messageKey === "reminder1Day");
        const d1 = String(ncFn("keyId")!(DEP.D1));
        eq(rows.filter((x) => x.dedupeKey.includes(`:${d1}:`)).length, 0, "แถวเตือนของรอบที่ยกเลิก");
        ok(rows.some((x) => x.dedupeKey === keyOf("reminder1Day", { bookingId: BK.KT, departureId: DEP.DT, travelDate: D1 })), "ตัวควบคุม: KT (รอบที่ยังเปิด) ต้องถูกเตือนในรอบงานเดียวกัน");
      } finally { await pool.query(`UPDATE "TripDeparture" SET status = 'OPEN' WHERE id = $1`, [DEP.D1]); }
    });
    await st("M-7", "[job] หน่วยโตเกียว: 16:30 JST ⇒ ไม่ส่ง · 17:00 JST (= 15:00 ไทย) ⇒ ส่ง (เขตเวลาหน่วย)", async () => {
      await resetLog(); const k = keyOf("reminder1Day", { bookingId: BK.KT, departureId: DEP.DT, travelDate: D1 });
      await runJob(JST("2027-03-01", "16:30")); ok(!(await tripRows()).some((x) => x.dedupeKey === k), "ส่งก่อนเวลา");
      await runJob(JST("2027-03-01", "17:00")); ok((await tripRows()).some((x) => x.dedupeKey === k && x.status === "SENT"), "ไม่ส่ง");
    });
    await st("M-8", "[service] ไม่มีจุดรับ/จุดนัด ⇒ ข้อความกลาง 'ร้านจะแจ้งเวลารับ' · ไม่มีตัวแปรว่าง", async () => {
      await resetLog(); const m = mark(); await notify(BK.K1, "reminder1Day", BKK("2027-03-01", "17:00"), { departureId: DEP.D1, travelDate: D1 });
      ok(textOf(pushesSince(m)[0] ?? ({} as FakeReq)).includes("ร้านจะแจ้งเวลารับ"), "ข้อความกลาง");
    });
  });

  await group("D", "งวดจ่ายใกล้ครบ (R3)", needFeature, async () => {
    await resetLog(); await enableKinds(uA, { paymentDue: true });
    // ORACLE-EDIT (r2): consumer ไม่มี now (สัญญา §4.10 onTripsNotifyEvent(evt)) ⇒ อ่านเวลาเครื่อง · paymentDue เคารพเวลาเงียบ (§4.2) ⇒ D-1..D-3 ขึ้นกับนาฬิกาจริง
    //   ⇒ ระหว่าง D-1..D-3 ตั้งเวลาเงียบของหน่วยเป็นช่วง 1 นาทีที่ห่างเวลาจริง 12 ชม. (farQuiet) และ dueAt ≥ เวลาจริง + 7 วัน · คืน 21:00–08:00 ใน finally
    //   · พฤติกรรมเวลาเงียบของ paymentDue ตรวจแบบกำหนดได้ใน D-4 (now จำลอง ผ่าน notifyTripBooking)
    const dueAt = new Date(Math.max(BKK("2027-03-01", "20:00").getTime(), Date.now() + 7 * 24 * HOUR));
    const due = await insertRow("TripPaymentDue", { id: rid("due"), tenantId: tA, unitId: uA, bookingId: BK.K1, seq: 91, kind: "BALANCE", dueAt, amountSatang: 100_000, vatableSatang: 0, passThroughSatang: 0, paidSatang: 40_000, status: "PARTLY_PAID", updatedAt: new Date() });
    const evt = (id: string) => ({ id, tenantId: tA, unitId: uA, type: "trips.payment.due_soon", payload: { dueId: due, bookingId: BK.K1, amountSatang: 999_999, dueAt: dueAt.toISOString() } });
    await setV([{ key: "messaging.quietHours", scope: "UNIT", scopeId: uA, value: farQuiet() }]);
    try {
    await st("D-1", "[service] consumer due_soon ⇒ push 1 · กุญแจ = …:paymentDue:<due>:<evt.id> · ยอดค้างจากข้อมูลสด ฿600.00 (ไม่ใช่ payload)", async () => {
      const m = mark(); await call(TRI, "onTripsNotifyEvent", evt("cmqcevtone"));
      eq(pushesSince(m).length, 1, "push"); ok(textOf(pushesSince(m)[0]!).includes("600.00") && !textOf(pushesSince(m)[0]!).includes("9,999"), textOf(pushesSince(m)[0]!).slice(0, 200));
      ok((await tripRows()).some((x) => x.dedupeKey === keyOf("paymentDue", { bookingId: BK.K1, dueId: due, eventId: "cmqcevtone" })), "กุญแจ");
    });
    await st("D-2", "[service] event เดิมซ้ำ ⇒ ไม่เพิ่ม · event ใหม่ (id อื่น) ⇒ อีก 1", async () => {
      const m = mark(); await call(TRI, "onTripsNotifyEvent", evt("cmqcevtone")); eq(pushesSince(m).length, 0, "ซ้ำ");
      await call(TRI, "onTripsNotifyEvent", evt("cmqcevttwo")); eq(pushesSince(m).length, 1, "ใหม่");
    });
    await st("D-3", "[service] งวดจ่ายครบก่อนส่ง ⇒ ไม่ส่ง · สกุลเงินไม่ใช่ THB ⇒ ไม่ส่ง · collectMode AGENT ⇒ ไม่ส่ง", async () => {
      const m = mark();
      await pool.query(`UPDATE "TripPaymentDue" SET status = 'PAID', "paidSatang" = "amountSatang" WHERE id = $1`, [due]); await call(TRI, "onTripsNotifyEvent", evt("cmqcevtpaid"));
      await pool.query(`UPDATE "TripPaymentDue" SET status = 'PARTLY_PAID', "paidSatang" = 40000 WHERE id = $1`, [due]);
      await pool.query(`UPDATE "TripBooking" SET currency = 'USD' WHERE id = $1`, [BK.K1]); await call(TRI, "onTripsNotifyEvent", evt("cmqcevtusd")); await pool.query(`UPDATE "TripBooking" SET currency = 'THB' WHERE id = $1`, [BK.K1]);
      await pool.query(`UPDATE "TripBooking" SET "collectMode" = 'AGENT' WHERE id = $1`, [BK.K1]); await call(TRI, "onTripsNotifyEvent", evt("cmqcevtagt")); await pool.query(`UPDATE "TripBooking" SET "collectMode" = 'SHOP' WHERE id = $1`, [BK.K1]);
      eq(pushesSince(m).length, 0, "push");
      // ORACLE-EDIT (r2): ตัวควบคุมบวกหลังคืนค่า — event ใหม่ของงวดเดิมต้องส่งได้ (กันข้อนี้ผ่านแบบว่างเปล่า)
      const m2 = mark(); await call(TRI, "onTripsNotifyEvent", evt("cmqcevtctl")); eq(pushesSince(m2).length, 1, "ตัวควบคุม: หลังคืนค่าต้องส่งได้");
    });
    } finally {
      await pool.query(`UPDATE "TripPaymentDue" SET status = 'PARTLY_PAID', "paidSatang" = 40000 WHERE id = $1`, [due]).catch(() => undefined);
      await pool.query(`UPDATE "TripBooking" SET currency = 'THB', "collectMode" = 'SHOP' WHERE id = $1`, [BK.K1]).catch(() => undefined);
      await setV([{ key: "messaging.quietHours", scope: "UNIT", scopeId: uA, value: { start: "21:00", end: "08:00" } }]).catch(() => undefined);
    }
    // ORACLE-EDIT (r2): ข้อใหม่ — เวลาเงียบของ paymentDue แบบกำหนดได้ (now จำลอง · เวลาเงียบ 21:00–08:00 จริงของหน่วย)
    await st("D-4", "[service] paymentDue เคารพเวลาเงียบ: 23:00 ⇒ SKIPPED_QUIET + retryAt 08:00 ไม่มี push · กุญแจเดิมหลัง 08:00 ⇒ SENT 1", async () => {
      const night = BKK("2027-02-28", "23:00"), morning = BKK("2027-03-01", "08:30"); ok(morning.getTime() < dueAt.getTime(), "dueAt");
      const x = { dueId: due, eventId: "cmqcevtquiet" }; const m = mark();
      const a = await notify(BK.K1, "paymentDue", night, x); eq(a.status, "SKIPPED_QUIET", fmt(a)); eq(new Date(String(a.retryAt)).toISOString(), BKK("2027-03-01", "08:00").toISOString(), "retryAt");
      eq(pushesSince(m).length, 0, "push ในเวลาเงียบ");
      const b = await notify(BK.K1, "paymentDue", morning, x); eq(b.status, "SENT", fmt(b)); eq(b.dedupeKey, a.dedupeKey, "กุญแจเดิม"); eq(pushesSince(m).length, 1, "push หลังเวลาเงียบ");
    });
  });

  await group("X", "PDPA · ข้อมูลส่วนบุคคล", needFeature, async () => {
    await resetLog(); await enableKinds(uA, { confirmation: true });
    await st("X-1", "[service] ผู้ติดต่อบล็อก (P4) ⇒ SKIPPED_CONSENT · ไม่มี push", async () => {
      const m = mark(); const r = await notify(BK.K4, "confirmation", NOW0); eq(r.status, "SKIPPED_CONSENT", fmt(r)); eq(pushesSince(m).length, 0, "push");
    });
    await st("X-2", "[service] booker.erased (ลบจาก CRM/สมาชิก · bookerPartyId ยังอยู่) ⇒ ไม่ส่ง · piiPurgedAt ⇒ ไม่ส่ง", async () => {
      await pool.query(`UPDATE "TripBooking" SET "policySnapshot" = "policySnapshot" || '{"booker":{"v":1,"erased":true}}'::jsonb WHERE id = $1`, [BK.K2]);
      const m = mark(); ok((await notify(BK.K2, "confirmation", NOW0)).status !== "SENT", "erased");
      await pool.query(`UPDATE "TripBooking" SET "piiPurgedAt" = $2 WHERE id = $1`, [BK.K3, NOW0]); ok((await notify(BK.K3, "confirmation", NOW0)).status !== "SENT", "purged");
      eq(pushesSince(m).length, 0, "push");
    });
    await st("X-3", "[service] แถว ServiceMessageLog · OutboxEvent · AuditLog ของร้านไม่มีชื่อ/เบอร์ของฟิกซ์เจอร์ · ไม่มี token", async () => {
      const tok = String(fnOf(TRI, "bookingPublicToken")?.(BK.K1) ?? "zz");
      for (const t of ["ServiceMessageLog", "OutboxEvent", "AuditLog"]) {
        const s = JSON.stringify(await q(`SELECT * FROM "${t}" WHERE "tenantId" = $1`, [tA]).catch(() => []));
        ok(!NAMES.some((n) => s.includes(n)) && !PHONES.some((p) => s.includes(p)) && !s.includes(tok), `${t} มีข้อมูลบุคคล/token`);
      }
    });
  });

  await group("E", "ซ้ำ · พร้อมกัน", needFeature, async () => {
    await resetLog(); await enableKinds(uA, { confirmation: true });
    const ev = { id: "cmqcconfone", tenantId: tA, unitId: uA, type: "trips.booking.confirmed", payload: { bookingId: BK.K1, unitId: uA, departureId: DEP.D1, status: "CONFIRMED", channel: "COUNTER", amountSatang: 300_000 } };
    // ORACLE-EDIT (r2): E-1/E-2 ผ่าน consumer (เวลาเครื่อง) ⇒ เวลาเงียบ farQuiet ระหว่างกลุ่ม · คืน 21:00–08:00 ใน finally (เวลาเงียบของ confirmation ตรวจแบบกำหนดได้ใน C-4 · J-2)
    await setV([{ key: "messaging.quietHours", scope: "UNIT", scopeId: uA, value: farQuiet() }]);
    try {
    await st("E-1", "[service] consumer event เดียวกัน 2 ครั้งติด ⇒ push 1", async () => { const m = mark(); await call(TRI, "onTripsNotifyEvent", ev); await call(TRI, "onTripsNotifyEvent", ev); eq(pushesSince(m).length, 1, "push"); });
    await st("E-2", "[service] 8 ทางพร้อมกัน (consumer + notifyTripBooking) ⇒ push 1 · แถว SENT 1", async () => {
      await resetLog(); const m = mark();
      await Promise.all([...Array.from({ length: 4 }, () => call(TRI, "onTripsNotifyEvent", ev)), ...Array.from({ length: 4 }, () => notify(BK.K1, "confirmation", NOW0))]);
      eq(pushesSince(m).length, 1, "push"); eq((await tripRows()).filter((x) => x.status === "SENT").length, 1, "SENT");
    });
    await st("E-3", "[service] ตัวจำลองตอบ 500 ⇒ FAILED (ลองซ้ำได้) · 429 ⇒ QUOTA จบ + audit messaging.line.quota", async () => {
      await resetLog(); FAKE_MODE = "500"; const a = await notify(BK.K1, "confirmation", NOW0); FAKE_MODE = "429"; const b = await notify(BK.KM, "confirmation", NOW0); FAKE_MODE = "ok";
      eq(a.status, "FAILED", fmt(a)); ok(b.status === "FAILED" || b.status === "QUOTA", fmt(b));
      ok((await tripRows()).some((x) => x.status === "QUOTA"), "ไม่มีแถว QUOTA");
    });
    } finally { FAKE_MODE = "ok"; await setV([{ key: "messaging.quietHours", scope: "UNIT", scopeId: uA, value: { start: "21:00", end: "08:00" } }]).catch(() => undefined); }
  });

  await group("J", "งาน: ลองซ้ำ · จังหวะ (R10)", () => needFeature() ?? needJob(), async () => {
    await resetLog(); await enableKinds(uA, { confirmation: true });
    const k1 = keyOf("confirmation", { bookingId: BK.K1 });
    // ORACLE-EDIT (r2): bookTripsNow เขียน OutboxEvent `trips.booking.confirmed:<K1>` ไว้แล้ว (booking.ts:1102) ⇒ เดิม INSERT ชน unique (tenantId, idempotencyKey)
    //   ⇒ ใช้แถวจริงของ K1 (payload จริง) ย้าย createdAt เป็น NOW0−2ชม. · event ชนิดลองซ้ำของการจองอื่นย้ายออกนอกหน้าต่าง 48 ชม. (ไม่ขึ้นกับนาฬิกาจริง) · ไม่มีแถวจริง ⇒ INSERT กุญแจไม่ซ้ำ
    await pool.query(`UPDATE "OutboxEvent" SET "createdAt" = $2 WHERE "tenantId" = $1 AND type IN ('trips.booking.confirmed', 'trips.payment.due_soon')`, [tA, new Date(NOW0.getTime() - 30 * 24 * HOUR)]).catch(() => undefined);
    const obReal = (await q<{ id: string }>(`UPDATE "OutboxEvent" SET "createdAt" = $3 WHERE "tenantId" = $1 AND "idempotencyKey" = $2 RETURNING id`, [tA, `trips.booking.confirmed:${BK.K1}`, new Date(NOW0.getTime() - 2 * HOUR)]).catch(() => []))[0]?.id ?? "";
    const ob = obReal || await insertRow("OutboxEvent", { id: rid("ob"), tenantId: tA, unitId: uA, type: "trips.booking.confirmed", idempotencyKey: `qc:t18:j:${hex(6)}`, payload: JSON.stringify({ bookingId: BK.K1, unitId: uA }), status: "DONE", createdAt: new Date(NOW0.getTime() - 2 * HOUR), updatedAt: new Date() }).catch(() => "");
    await st("J-1", "[job] แถว FAILED อายุ 30 นาที ⇒ ไม่ลอง · 61 นาที ⇒ ส่ง (ห่าง ≥ 60 นาที)", async () => {
      ok(ob, "ตั้ง OutboxEvent ไม่ได้");
      await insertRow("ServiceMessageLog", { id: rid("sl"), tenantId: tA, unitId: uA, domain: "trips", messageKey: "confirmation", dedupeKey: k1, channel: "LINE", status: "FAILED", at: new Date(NOW0.getTime() - 30 * MIN) });
      const m = mark(); await runJob(NOW0); eq(pushesSince(m).length, 0, "30 นาที");
      await pool.query(`UPDATE "ServiceMessageLog" SET at = $3 WHERE "tenantId" = $1 AND "dedupeKey" = $2`, [tA, k1, new Date(NOW0.getTime() - 61 * MIN)]);
      await runJob(NOW0); eq(pushesSince(m).length, 1, "61 นาที");
    });
    await st("J-2", "[job] SKIPPED_QUIET ⇒ ลองเมื่อพ้นเวลาเงียบ · ในเวลาเงียบ ⇒ ไม่ลอง", async () => {
      await resetLog(); await insertRow("ServiceMessageLog", { id: rid("sl"), tenantId: tA, unitId: uA, domain: "trips", messageKey: "confirmation", dedupeKey: k1, channel: "NONE", status: "SKIPPED_QUIET", at: BKK("2027-03-01", "22:00") });
      const m = mark(); await runJob(BKK("2027-03-01", "23:00")); eq(pushesSince(m).length, 0, "ในเวลาเงียบ"); await runJob(BKK("2027-03-02", "08:15")); eq(pushesSince(m).length, 1, "หลังเวลาเงียบ");
    });
    await st("J-3", "[job] ไม่เริ่มครั้งแรกของ confirmation: การจองยืนยันแล้วที่ไม่มีแถว log ⇒ งานไม่ส่ง (เปิดใช้ครั้งแรกไม่ย้อนหลัง)", async () => {
      await resetLog(); const m = mark(); await runJob(NOW0); eq(pushesSince(m).filter((p) => /ยืนยัน|confirm/i.test(textOf(p))).length, 0, "ส่งย้อนหลัง");
      eq((await tripRows()).filter((x) => x.messageKey === "confirmation").length, 0, "แถว");
    });
    await st("J-4", "[job] tenantIds = [] ⇒ ไม่ทำอะไร · signal aborted ⇒ more = true ไม่ส่ง", async () => {
      const a = await call(TRI, "runCustomerMessages", NOW0, { tenantIds: [] }); eq(Number(a.units ?? 0), 0, fmt(a));
      const ac = new AbortController(); ac.abort(); const b = await runJob(BKK("2027-03-01", "17:00"), { signal: ac.signal }); ok(b.more === true || Number(b.units ?? 0) === 0, fmt(b));
    });
    await st("J-5", "[code] ลงทะเบียน trips.customerMessages ทุก 15 นาทีใน minute-jobs.ts", () => {
      const s = read(MINUTE).replace(/\s+/g, " "); ok(/name: "trips\.customerMessages", everyMinutes: 15/.test(s), "ไม่พบ");
    });
  });

  await group("G", "ไม่ส่งของใบอื่น (T1.6b · W1.4b2 · W1.4c · T1.8b)", needFeature, async () => {
    await resetLog(); await enableKinds(uA, { confirmation: true, reminder1Day: true, paymentDue: true, abandonedBooking: true, reviewRequest: true, departureChanged: true, waitlistOffer: true, refunded: true });
    await st("G-1", "[service] event ชนิด departure.cancelled · refund.done · waitlist.offered · hold.expired · booking.expired ⇒ onTripsNotifyEvent ไม่ส่งอะไร", async () => {
      const m = mark();
      for (const type of ["trips.departure.cancelled", "trips.refund.done", "trips.waitlist.offered", "trips.hold.expired", "trips.booking.expired", "trips.booking.paid_after_expiry", "trips.booking.cancel_choice_offered"])
        await call(TRI, "onTripsNotifyEvent", { id: `cmqc${type.replace(/[^a-z]/g, "")}`, tenantId: tA, unitId: uA, type, payload: { bookingId: BK.K1, departureId: DEP.D1, unitId: uA } });
      eq(pushesSince(m).length, 0, "push");
    });
    await st("G-2", "[service] notifyTripBooking ชนิดนอก a (abandonedBooking · reviewRequest · departureChanged · …) ⇒ ไม่เรียกประตู", async () => {
      const m = mark(); for (const k of OTHER_KINDS) { const r = await notify(BK.K1, k, NOW0); ok(!["SENT", "NO_CHANNEL", "SKIPPED_QUIET", "SENDING"].includes(String(r.status)), `${k}: ${fmt(r)}`); }
      eq(pushesSince(m).length, 0, "push");
    });
    await st("G-3", "[job] การจอง EXPIRED เงิน 0 ของเว็บที่มีรหัสผูก ⇒ งานไม่ส่งข้อความตามจองค้าง (ย้ายไป T1.8b)", async () => {
      await pool.query(`UPDATE "TripBooking" SET status = 'EXPIRED' WHERE id = $1`, [BK.KL]);
      try { const m = mark(); await runJob(BKK("2027-03-01", "12:00")); eq(pushesSince(m).length, 0, "push"); }
      finally { await pool.query(`UPDATE "TripBooking" SET status = 'CONFIRMED' WHERE id = $1`, [BK.KL]); } // ORACLE-EDIT (r2): คืนฟิกซ์เจอร์ใน finally (กันแดงลาม)
    });
    await st("G-4", "[service] หลังทุกกลุ่ม: แถว log ของ domain trips มี messageKey ⊆ {confirmation, reminder1Day, paymentDue}", async () => {
      const ks = [...new Set((await q<{ k: string }>(`SELECT DISTINCT "messageKey" AS k FROM "ServiceMessageLog" WHERE "tenantId" = $1 AND domain = 'trips' AND "dedupeKey" NOT LIKE 'trips:qc:%'`, [tA])).map((r) => r.k))];
      ok(ks.every((k) => (KINDS_A as readonly string[]).includes(k)), fmt(ks));
    });
  });

  await group("T", "แม่แบบ: writeVia · ด่านบันทึก · ข้อความมาตรฐานแทน (R9)", () => needCore() ?? (fnOf(TRI, "saveTripsSettings") ? null : "saveTripsSettings"), async () => {
    const save = (actor: string, changes: Rec[]) => call(TRI, "saveTripsSettings", { tenantId: tA, actorUserId: actor }, { unitId: uA, changes });
    await st("T-1", "[action] ทางกลาง: writeViaIssues ปฏิเสธ trips.msg.enabled และ trips.msg.<3 ชนิด> (saveSettingsAction/resetSettingAction ใช้ตัวนี้ · actions.ts:52,61)", () => {
      const f = fnOf(SETI, "writeViaIssues")!; const keys = ["trips.msg.enabled", ...KINDS_A.map((k) => `trips.msg.${k}`)];
      eq(asArr(f(keys)).map((i) => i.key).sort(), [...keys].sort(), "คีย์ที่ถูกปฏิเสธ");
    });
    await st("T-2", "[action] saveTripsSettings (OWNER): แม่แบบมี 'คืนเงินอัตโนมัติ' ⇒ VALIDATION ไม่บันทึก · ลบ {ลิงก์} ⇒ VALIDATION · ข้อความถูก ⇒ บันทึกได้", async () => {
      const a = await save(ownerUser, [{ key: "trips.msg.confirmation", scope: "UNIT", scopeId: uA, value: { th: "คืนเงินอัตโนมัติ {ลิงก์}", en: "" } }]); eq(a.code, "VALIDATION", fmt(a));
      const b = await save(ownerUser, [{ key: "trips.msg.reminder1Day", scope: "UNIT", scopeId: uA, value: { th: "พรุ่งนี้เจอกัน", en: "" } }]); eq(b.code, "VALIDATION", fmt(b));
      const c = await save(ownerUser, [{ key: "trips.msg.confirmation", scope: "UNIT", scopeId: uA, value: { th: "{ร้าน} ยืนยันแล้ว {ลิงก์}", en: "" } }]); eq(c.ok, true, fmt(c));
    });
    await st("T-3", "[action] STAFF ที่ไม่มี trips.settings.* ⇒ PERMISSION", async () => {
      const r = await save(staffNoPerm, [{ key: "trips.msg.confirmation", scope: "UNIT", scopeId: uA, value: { th: "x {ลิงก์}", en: "" } }]); eq(r.code, "PERMISSION", fmt(r));
    });
    await st("T-4", "[service] แม่แบบต้องห้ามที่เข้าทางเครื่องยนต์ตรง ⇒ ตอนส่งใช้ข้อความมาตรฐาน · ลิ้นชักแสดง fallback", async () => {
      ok(!needFeature(), "ยังไม่มีบริการ"); await resetLog(); await enableKinds(uA, { confirmation: true });
      await setV([{ key: "trips.msg.confirmation", scope: "UNIT", scopeId: uA, value: { th: "คืนเงินอัตโนมัติ {ลิงก์}", en: "" } }]);
      try { // ORACLE-EDIT (r2): คืนฟิกซ์เจอร์ใน finally (กันแดงลาม)
        const m = mark(); const r = await notify(BK.K1, "confirmation", NOW0); const t = textOf(pushesSince(m)[0] ?? ({} as FakeReq)); ok(t && !t.includes("อัตโนมัติ"), `${fmt(r)} ${t.slice(0, 200)}`);
        const vm = await call(TRI, "loadBookingDetailVM", { tenantId: tA, actorUserId: ownerUser }, { unitId: uA, bookingId: BK.K1 }, { now: NOW0 });
        ok(asArr(asRec(vm.vm)?.messages).some((x) => x.kind === "confirmation" && x.fallback === true), fmt(asRec(vm.vm)?.messages));
      } finally { await pool.query(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = 'trips.msg.confirmation'`, [tA]); }
    });
  });

  await group("L", "รายการข้อความต่อการจอง (R10)", () => needFeature(), async () => {
    await st("L-1", "[service] loadBookingDetailVM.messages: K1 หลังส่ง ⇒ confirmation SENT · K3 ⇒ NO_CHANNEL · การจองอื่นไม่ปน", async () => {
      await resetLog(); await enableKinds(uA, { confirmation: true }); await pool.query(`UPDATE "TripBooking" SET "piiPurgedAt" = NULL WHERE id = $1`, [BK.K3]);
      await notify(BK.K1, "confirmation", NOW0); await notify(BK.K3, "confirmation", NOW0);
      const vm = async (b: string) => asArr(asRec((await call(TRI, "loadBookingDetailVM", { tenantId: tA, actorUserId: ownerUser }, { unitId: uA, bookingId: b }, { now: NOW0 })).vm)?.messages);
      eq((await vm(BK.K1)).map((x) => [x.kind, x.status]), [["confirmation", "SENT"]], "K1"); eq((await vm(BK.K3)).map((x) => [x.kind, x.status]), [["confirmation", "NO_CHANNEL"]], "K3");
      eq((await vm(BK.KM)).length, 0, "KM");
    });
    await st("L-2", "[page] BookingDrawer มี data-testid trips-bk-msgs · คีย์ข้อความ bk.msg.* ครบทั้ง th/en · อังกฤษไม่มีอักษรไทย", () => {
      ok(/data-testid="trips-bk-msgs"/.test(read(DRAWER)), "testid");
      const th = asRec(JSON.parse(read(MSG_TH) || "{}"))?.bk as Rec | undefined, en = asRec(JSON.parse(read(MSG_EN) || "{}"))?.bk as Rec | undefined;
      ok(asRec(th?.msg) && asRec(en?.msg), "ไม่มี bk.msg"); ok(!/[฀-๿]/.test(JSON.stringify(en?.msg)), "อังกฤษมีอักษรไทย");
      ok(!/อัตโนมัติ|automatic/i.test(JSON.stringify(th?.msg) + JSON.stringify(en?.msg)), "คำต้องห้าม");
    });
  });

  await group("PF", "SQL · EXPLAIN", () => needFeature(), async () => {
    await st("PF-1", "[service] notifyTripBooking confirmation (ซ้ำ = แคชอุ่น) ≤ 14 คำสั่ง · ทุกคำสั่งบน ServiceMessageLog มี dedupeKey แบบตรงตัว/IN", async () => {
      await resetLog(); await notify(BK.K1, "confirmation", NOW0);
      const { sql } = await capture(() => notify(BK.K1, "confirmation", NOW0)); ok(sql.length <= 14, `${sql.length} คำสั่ง`);
      for (const s of sql.filter((x) => /ServiceMessageLog/.test(x))) ok(/"dedupeKey"\s*(=|IN)/.test(s) || /^\s*(INSERT|UPDATE)/i.test(s), s.slice(0, 160));
    });
    await st("PF-2", "[service] EXPLAIN การอ่านรายการข้อความต่อการจอง ⇒ ใช้ดัชนี ServiceMessageLog_tenantId_dedupeKey_key (ไม่ Seq Scan)", async () => {
      const { sql } = await capture(() => call(TRI, "loadBookingDetailVM", { tenantId: tA, actorUserId: ownerUser }, { unitId: uA, bookingId: BK.K1 }, { now: NOW0 }));
      const s = sql.find((x) => /FROM "public"\."ServiceMessageLog"|FROM "ServiceMessageLog"/.test(x)); ok(s, "ไม่มีคิวรีอ่าน log");
      const keys = [keyOf("confirmation", { bookingId: BK.K1 })];
      await pool.query("SET enable_seqscan = off").catch(() => undefined);
      const plan = (await q<{ "QUERY PLAN": string }>(`EXPLAIN SELECT "dedupeKey", status, at FROM "ServiceMessageLog" WHERE "tenantId" = $1 AND "dedupeKey" = ANY($2::text[])`, [tA, keys])).map((r) => r["QUERY PLAN"]).join("\n");
      await pool.query("SET enable_seqscan = on").catch(() => undefined);
      ok(/ServiceMessageLog_tenantId_dedupeKey_key/.test(plan), plan.slice(0, 200)); ok(/IN \(|= ANY|"dedupeKey" =/.test(s!), `คิวรีจริงไม่ใช้รายการกุญแจ: ${s!.slice(0, 160)}`);
    });
    await st("PF-3", "[job] งานต่อหน่วยที่ไม่มีงาน ≤ 4 คำสั่ง (เทียบหน่วยโตเกียวที่ปิดทุกชนิด)", async () => {
      await enableKinds(uT, {}); const { r, sql } = await capture(() => call(TRI, "runCustomerMessages", NOW0, { tenantIds: [tA] }));
      ok(asRec(r), fmt(r)); ok(sql.length <= 4 * 3 + 6, `${sql.length} คำสั่ง (2 หน่วย + ค่าตั้ง)`);
    });
  });

  // ═══════════════ U: มติรอบ 4 T2 (สวิตช์ T69 ชั้นสินค้าชนะในงาน trips.customerMessages) + T3 (ข้อความกำกับใต้ตัวอย่าง) — ORACLE-EDIT r3 (เขียนจากใบ §4.3 §4.6 + มติ T2/T3) ═══════════════
  //   ฟิกซ์เจอร์ของกลุ่ม: หน่วย uP (Bangkok · OA เดียวกับร้าน A) + สินค้า UA UB UC + การจอง KA KB KC (P1 หน้าร้าน ⇒ ผู้ติดต่อ C1) · ตั้งในกลุ่มเอง (ไม่กระทบกลุ่มก่อนหน้า/PF-3) · คืนค่าตั้งใน finally
  //   S1 = หน่วยปิดทุกชนิด · UA เปิด 3 ชนิด · UB/UC ไม่ตั้ง (ตามหน่วย)   S2 = หน่วยเปิด 3 ชนิด · UC ปิดทุกชนิด · UA/UB ไม่ตั้ง
  await group("U", "งาน: สวิตช์ชั้นสินค้าชนะ (มติ T2) · ข้อความกำกับตัวอย่าง (มติ T3)", () => needFeature() ?? needJob(), async () => {
    const uP = rid("up"); const KX: Record<string, string> = {}; const DUE: Record<string, string> = {}; const EVT: Record<string, string> = {};
    const ALL_KINDS = [...KINDS_A, ...OTHER_KINDS, "minNotMet", "insuranceMissing", "licenseExpiring", "pdpaRequestDue"];
    const tbl = (on: readonly string[]) => Object.fromEntries(ALL_KINDS.map((k) => [k, on.includes(k)]));
    const setUnit = (on: readonly string[]) => setV([{ key: "trips.msg.enabled", scope: "UNIT", scopeId: uP, value: tbl(on) }]);
    const setProd = (p: string, on: readonly string[]) => setV([{ key: "trips.msg.enabled", scope: "PRODUCT", scopeId: PRD[p].id, value: tbl(on) }]);
    const clearProds = () => pool.query(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = 'trips.msg.enabled' AND scope = 'PRODUCT' AND "scopeId" = ANY($2::text[])`, [tA, ["UA", "UB", "UC"].filter((p) => PRD[p]).map((p) => PRD[p].id)]);
    const S1 = async () => { await clearProds(); await setUnit([]); await setProd("UA", KINDS_A); };
    const S2 = async () => { await clearProds(); await setUnit(KINDS_A); await setProd("UC", []); };
    const remKey = (t: string) => keyOf("reminder1Day", { bookingId: KX[t], departureId: DEP[`U${t}`], travelDate: D1 });
    const confKey = (t: string) => keyOf("confirmation", { bookingId: KX[t] });
    const dueKey = (t: string) => keyOf("paymentDue", { bookingId: KX[t], dueId: DUE[t], eventId: EVT[t] });
    const uRows = async () => { const keys = new Set(["A", "B", "C"].flatMap((t) => [remKey(t), confKey(t), dueKey(t)])); return (await tripRows()).filter((r) => keys.has(r.dedupeKey)); };
    const rowOf = async (k: string) => (await uRows()).find((r) => r.dedupeKey === k);
    const clearU = async () => { const ks = ["A", "B", "C"].flatMap((t) => [remKey(t), confKey(t), dueKey(t)]); await pool.query(`DELETE FROM "ServiceMessageLog" WHERE "tenantId" = $1 AND "dedupeKey" = ANY($2::text[])`, [tA, ks]); };
    const seedRow = (k: string, kind: string, status: string, at: Date) => insertRow("ServiceMessageLog", { id: rid("sl"), tenantId: tA, unitId: uP, domain: "trips", messageKey: kind, dedupeKey: k, channel: status === "FAILED" ? "LINE" : "NONE", status, at });
    try {
      await insertRow("BusinessUnit", { id: uP, tenantId: tA, type: "TRIPS", status: "ACTIVE", name: "หน่วยพังงา", slug: `${SLUG}p-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
      await setV([{ key: "messaging.lineConnectionId", scope: "UNIT", scopeId: uP, value: conn }, { key: "messaging.quietHours", scope: "UNIT", scopeId: uP, value: { start: "21:00", end: "08:00" } }, { key: "messaging.channelOrder", scope: "UNIT", scopeId: uP, value: ["LINE", "WEB_LINK"] }]);
      for (const t of ["A", "B", "C"]) {
        await mkProd(`U${t}`, uP, tA, { th: `ทริปพังงา ${t}`, en: `Phang Nga ${t}` }); await mkDep(`U${t}`, `U${t}`, tA, BKK(D1, "08:00"), D1);
        KX[t] = await book(`KU${t}`, `U${t}`, `U${t}`, { name: `คุณP1ทดสอบ${STAMP}`, partyId: PTY.P1 });
        DUE[t] = await insertRow("TripPaymentDue", { id: rid("due"), tenantId: tA, unitId: uP, bookingId: KX[t], seq: 92, kind: "BALANCE", dueAt: BKK("2027-03-01", "20:00"), amountSatang: 100_000, vatableSatang: 0, passThroughSatang: 0, paidSatang: 40_000, status: "PARTLY_PAID", updatedAt: new Date() });
        EVT[t] = await insertRow("OutboxEvent", { id: rid("ev"), tenantId: tA, unitId: uP, type: "trips.payment.due_soon", idempotencyKey: `qc:t18:u:${t}:${hex(6)}`, payload: JSON.stringify({ dueId: DUE[t], bookingId: KX[t], amountSatang: 60_000, dueAt: BKK("2027-03-01", "20:00").toISOString() }), status: "DONE", createdAt: new Date(NOW0.getTime() - 2 * HOUR), updatedAt: new Date() });
      }
      await pool.query(`UPDATE "TripBooking" SET "createdAt" = $2 WHERE id = ANY($1::text[])`, [Object.values(KX), new Date(NOW0.getTime() - 20 * HOUR)]);
      // ที่มาของการลองซ้ำ confirmation = OutboxEvent จริงของ bookTripsNow ⇒ ย้ายเข้าหน้าต่าง 48 ชม. ของ NOW0
      const moved = await q<{ id: string }>(`UPDATE "OutboxEvent" SET "createdAt" = $3 WHERE "tenantId" = $1 AND "idempotencyKey" = ANY($2::text[]) RETURNING id`, [tA, Object.values(KX).map((b) => `trips.booking.confirmed:${b}`), new Date(NOW0.getTime() - 2 * HOUR)]);
      eq(moved.length, 3, "OutboxEvent confirmed ของ KA KB KC");

      await st("U-1", "[job] หน่วยปิดชั้นหน่วย + สินค้า UA เปิด reminder1Day + UB ไม่ตั้ง ⇒ KA ได้เตือน (SENT) · KB ไม่มีแถว (ไม่เรียกประตู)", async () => {
        await clearU(); await S1(); await runJob(BKK("2027-03-01", "17:00"));
        eq((await rowOf(remKey("A")))?.status, "SENT", "KA (ตัวควบคุมบวก: สินค้าเปิด ⇒ สแกนหน่วยที่ปิดชั้นหน่วย)");
        eq(await rowOf(remKey("B")), undefined, "KB (สินค้าไม่ตั้ง ⇒ ตามหน่วยที่ปิด)"); eq(await rowOf(remKey("C")), undefined, "KC");
      });
      await st("U-2", "[job] หน่วยเปิด + สินค้า UC ปิด ⇒ KC ไม่มีแถว (งานไม่เรียกประตู) · KB (ตามหน่วย) ได้เตือน · notifyTripBooking ตรง KC ⇒ DISABLED", async () => {
        await clearU(); await S2(); await runJob(BKK("2027-03-01", "17:00"));
        eq((await rowOf(remKey("B")))?.status, "SENT", "KB (ตัวควบคุมบวก)"); eq(await rowOf(remKey("C")), undefined, "KC (สินค้าปิด)");
        eq((await notify(KX.C, "reminder1Day", BKK("2027-03-01", "17:30"), { departureId: DEP.UC, travelDate: D1 }, uP)).status, "DISABLED", "บริการตรง KC");
        eq(await rowOf(remKey("C")), undefined, "KC หลังเรียกตรง");
      });
      await st("U-3", "[job] ลองซ้ำ confirmation (FAILED ≥ 60 นาที) ตัดสินด้วยสินค้าของการจอง ทั้งสองทิศ: S1 ⇒ KA ส่ง KB ไม่ · S2 ⇒ KB ส่ง KC ไม่", async () => {
        const old = new Date(NOW0.getTime() - 61 * MIN);
        await clearU(); await S1(); await seedRow(confKey("A"), "confirmation", "FAILED", old); await seedRow(confKey("B"), "confirmation", "FAILED", old);
        await runJob(NOW0);
        eq((await rowOf(confKey("A")))?.status, "SENT", "S1 KA (หน่วยปิด · สินค้าเปิด ⇒ ลองซ้ำ)");
        const b = await rowOf(confKey("B")); eq([b?.status, b?.at?.toISOString()], ["FAILED", old.toISOString()], "S1 KB (ไม่ถูกเรียก)");
        await clearU(); await S2(); await seedRow(confKey("B"), "confirmation", "FAILED", old); await seedRow(confKey("C"), "confirmation", "FAILED", old);
        await runJob(NOW0);
        eq((await rowOf(confKey("B")))?.status, "SENT", "S2 KB (ตัวควบคุมบวก)");
        const c = await rowOf(confKey("C")); eq([c?.status, c?.at?.toISOString()], ["FAILED", old.toISOString()], "S2 KC (หน่วยเปิด · สินค้าปิด ⇒ ไม่ถูกเรียก)");
      });
      await st("U-4", "[job] ลองซ้ำ paymentDue (SKIPPED_QUIET) ตัดสินด้วยสินค้าของการจอง ทั้งสองทิศ: S1 ⇒ KA ส่ง KB ไม่ · S2 ⇒ KB ส่ง KC ไม่", async () => {
        const night = BKK("2027-02-28", "22:00");
        await clearU(); await S1(); await seedRow(dueKey("A"), "paymentDue", "SKIPPED_QUIET", night); await seedRow(dueKey("B"), "paymentDue", "SKIPPED_QUIET", night);
        await runJob(NOW0);
        eq((await rowOf(dueKey("A")))?.status, "SENT", "S1 KA"); eq((await rowOf(dueKey("B")))?.status, "SKIPPED_QUIET", "S1 KB");
        await clearU(); await S2(); await seedRow(dueKey("B"), "paymentDue", "SKIPPED_QUIET", night); await seedRow(dueKey("C"), "paymentDue", "SKIPPED_QUIET", night);
        await runJob(NOW0);
        eq((await rowOf(dueKey("B")))?.status, "SENT", "S2 KB (ตัวควบคุมบวก)"); eq((await rowOf(dueKey("C")))?.status, "SKIPPED_QUIET", "S2 KC");
      });
      await st("U-5", "[job] เวลาเงียบยังเป็นของหน่วย: S1 · 23:00 ในเวลาเงียบของหน่วย ⇒ KA (SKIPPED_QUIET) ไม่ถูกลอง · เปลี่ยนเวลาเงียบของหน่วยเป็น 02:00–03:00 ⇒ 23:00 ลองส่งได้", async () => {
        try {
          await clearU(); await S1(); await seedRow(confKey("A"), "confirmation", "SKIPPED_QUIET", BKK("2027-03-01", "21:30"));
          await runJob(BKK("2027-03-01", "23:00")); eq((await rowOf(confKey("A")))?.status, "SKIPPED_QUIET", "ในเวลาเงียบของหน่วย");
          await setV([{ key: "messaging.quietHours", scope: "UNIT", scopeId: uP, value: { start: "02:00", end: "03:00" } }]);
          await runJob(BKK("2027-03-01", "23:00")); eq((await rowOf(confKey("A")))?.status, "SENT", "ตัวควบคุมบวก: นอกเวลาเงียบของหน่วย");
        } finally { await setV([{ key: "messaging.quietHours", scope: "UNIT", scopeId: uP, value: { start: "21:00", end: "08:00" } }]); }
      });
      await st("U-6", "[job] งบคิวรี: ค่าตั้งชั้นสินค้าไม่อ่านต่อการจอง — การจองในหน้าต่างเตือน 1 กับ 4 (สินค้าปิดทั้งหมด) ⇒ คำสั่งที่แตะค่าตั้ง/สินค้าเท่ากัน · รวมต่างกัน ≤ 1", async () => {
        const extra: string[] = [];
        try {
          await clearU(); await clearProds(); await setUnit(["reminder1Day"]); for (const p of ["UA", "UB", "UC"]) await setProd(p, []);
          for (let i = 0; i < 3; i++) extra.push(await book(`KUX${i}`, "UC", "UC", { name: `คุณP1ทดสอบ${STAMP}`, partyId: PTY.P1 }));
          await pool.query(`UPDATE "TripBooking" SET "createdAt" = $2 WHERE id = ANY($1::text[])`, [extra, new Date(NOW0.getTime() - 20 * HOUR)]);
          await pool.query(`UPDATE "TripBooking" SET "travelDate" = $2 WHERE id = ANY($1::text[])`, [[KX.A, KX.B], D5]); // เหลือ KC ตัวเดียวในหน้าต่าง
          await pool.query(`UPDATE "TripBooking" SET "travelDate" = $2 WHERE id = ANY($1::text[])`, [extra, D5]);
          const isSet = (s: string) => /"SettingValue"|"SettingProfile"|"TripProduct"/.test(s);
          const one = await capture(() => runJob(BKK("2027-03-01", "17:00")));
          await pool.query(`UPDATE "TripBooking" SET "travelDate" = $2 WHERE id = ANY($1::text[])`, [extra, D1]); // KC + 3 = 4 ในหน้าต่าง
          const four = await capture(() => runJob(BKK("2027-03-01", "17:00")));
          ok(one.sql.filter(isSet).length > 0, "ตัวควบคุม: งานต้องอ่านค่าตั้ง");
          ok((await tripRows()).every((r) => !Object.values(KX).concat(extra).some((b) => r.dedupeKey.includes(String(ncFn("keyId")!(b))))), "สินค้าปิดทั้งหมด ⇒ ไม่มีแถวของหน่วย uP");
          eq(four.sql.filter(isSet).length, one.sql.filter(isSet).length, "คำสั่งค่าตั้ง/สินค้า 4 การจอง vs 1");
          ok(four.sql.length <= one.sql.length + 1, `คำสั่งรวม 4 การจอง ${four.sql.length} vs 1 การจอง ${one.sql.length}`);
        } finally {
          await pool.query(`UPDATE "TripBooking" SET "travelDate" = $2 WHERE id = ANY($1::text[])`, [[KX.A, KX.B, KX.C], D1]);
          if (extra.length) await pool.query(`UPDATE "TripBooking" SET status = 'CANCELLED' WHERE id = ANY($1::text[])`, [extra]);
        }
      });
      await st("U-7", "[page] มติ T3: ใต้ตัวอย่างข้อความมีข้อความกำกับ 'ตัวอย่าง — ข้อความจริงใช้ชื่อร้าน' (th) + คู่ภาษาอังกฤษไม่มีอักษรไทย · จอใช้คีย์นั้น", () => {
        const th = asRec(asRec(asRec(JSON.parse(read(MSG_TH) || "{}"))?.settings)?.msgPreview) ?? {}, en = asRec(asRec(asRec(JSON.parse(read(MSG_EN) || "{}"))?.settings)?.msgPreview) ?? {};
        ok(typeof th.title === "string", "ตัวควบคุม: settings.msgPreview มีอยู่");
        const k = Object.keys(th).find((x) => /ข้อความจริงใช้ชื่อร้าน/.test(String(th[x]))); ok(k, "ไม่มีข้อความกำกับภาษาไทย");
        ok(typeof en[k!] === "string" && String(en[k!]).trim() && !/[฀-๿]/.test(String(en[k!])) && /shop/i.test(String(en[k!])), `อังกฤษ: ${fmt(en[k!])}`);
        ok(read(PREVIEW).includes(`settings.msgPreview.${k}`), "TripsMsgPreview ไม่ได้ใช้คีย์ข้อความกำกับ");
      });
    } finally {
      await clearProds().catch(() => undefined);
      await pool.query(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = 'trips.msg.enabled' AND scope = 'UNIT' AND "scopeId" = $2`, [tA, uP]).catch(() => undefined);
    }
  });

  // ═══════════════ V: มติรอบ 5 (V1–V9) + Y: ข้อเพิ่มของผู้ตรวจโค้ด — ORACLE-EDIT รอบ 5 (ผู้เขียนข้อสอบอิสระ · เขียนจากมติ T1.8.md:260–272 ไม่ใช่จากโค้ด) ═══════════════
  //   นาฬิกา: ทุกข้อใช้นาฬิกาจำลองล้วน ยกเว้น V-3 ที่ใช้นาฬิกาเครื่องล้วน (ประตูตัดสิน SENDING ค้างด้วยนาฬิกาเครื่อง notify-customer.ts claim) — ไม่ผสมกันในข้อเดียว
  //   ฟิกซ์เจอร์ทุกข้อติดคำนำหน้าของตัวเอง (qc:t18:v1: · tbqcv · trips-t18-…-v*) และคืนสภาพใน finally
  const tokOf = async (c: string) => String(asRec((await prisma.chatChannelConnection.findFirst({ where: { id: c }, select: { credentials: true } }))?.credentials)?.channelAccessToken ?? "");
  const vmOf = async (bookingId: string, unit = uA) => call(TRI, "loadBookingDetailVM", { tenantId: tA, actorUserId: ownerUser }, { unitId: unit, bookingId }, { now: NOW0 });
  const evtCreatedAt = async (idem: string) => (await q<{ c: Date }>(`SELECT "createdAt" AS c FROM "OutboxEvent" WHERE "tenantId" = $1 AND "idempotencyKey" = $2`, [tA, idem]))[0]?.c ?? null;
  const setEvtCreatedAt = (idem: string, at: Date) => pool.query(`UPDATE "OutboxEvent" SET "createdAt" = $3 WHERE "tenantId" = $1 AND "idempotencyKey" = $2`, [tA, idem, at]);
  const seedLog = (unit: string, key: string, kind: string, status: string, at: Date) => insertRow("ServiceMessageLog", { id: rid("sl"), tenantId: tA, unitId: unit, domain: "trips", messageKey: kind, dedupeKey: key, channel: status === "FAILED" ? "LINE" : "NONE", status, at });
  const rowByKey = async (key: string) => (await logRows()).find((r) => r.dedupeKey === key);

  await group("V", "มติรอบ 5 (V1–V3 · V5–V9)", () => needFeature() ?? needJob(), async () => {
    const k1 = keyOf("confirmation", { bookingId: BK.K1 });
    const k1Idem = `trips.booking.confirmed:${BK.K1}`;

    await st("V-1", "[job] มติ V1: event ลองซ้ำในหน้าต่าง 48 ชม. 1,051 ตัว · ตัวใหม่สุด (K1 confirmation) มีแถว FAILED อายุ 61 นาที ⇒ ถูกลองซ้ำ SENT (push 1) · ตัวควบคุม: ก่อนมีแถว ⇒ ไม่ส่ง", async () => {
      await resetLog(); await enableKinds(uA, { confirmation: true });
      const prefix = `qc:t18:v1:${STAMP}:`; const prev = await evtCreatedAt(k1Idem);
      try {
        ok(prev, "ไม่มี OutboxEvent confirmed ของ K1 (ฟิกซ์เจอร์)");
        // 1,050 event ชุดเดียว (INSERT…SELECT · idempotencyKey ไม่ซ้ำด้วยคำนำหน้าของข้อ) · การจองสมมุติ (ไม่มีแถว log ⇒ ไม่ถูกเรียก) · เก่ากว่า K1
        await pool.query(`INSERT INTO "OutboxEvent" (id, "tenantId", "unitId", type, "idempotencyKey", payload, status, "createdAt")
          SELECT 't18qcvone' || $5::text || g, $1, $2, 'trips.booking.confirmed', $3::text || g, jsonb_build_object('bookingId', 'tbqcvone' || g, 'unitId', $2::text), 'DONE', $4::timestamp + g * interval '1 second' FROM generate_series(1, 1050) g`,
          [tA, uA, prefix, new Date(NOW0.getTime() - 47 * HOUR), STAMP.toLowerCase()]);
        await setEvtCreatedAt(k1Idem, new Date(NOW0.getTime() - 30 * MIN)); // K1 = ใหม่สุดในหน้าต่าง
        const win = await q<{ n: number; newest: string }>(`SELECT count(*)::int AS n, (array_agg("idempotencyKey" ORDER BY "createdAt" DESC, id DESC))[1] AS newest FROM "OutboxEvent" WHERE "tenantId" = $1 AND type IN ('trips.booking.confirmed', 'trips.payment.due_soon') AND "createdAt" >= $2 AND "createdAt" <= $3`, [tA, new Date(NOW0.getTime() - 48 * HOUR), NOW0]);
        ok((win[0]?.n ?? 0) > 1000 && win[0]?.newest === k1Idem, `ฟิกซ์เจอร์: event ในหน้าต่าง ${fmt(win[0])}`);
        const m = mark(); await runJob(NOW0); eq(pushesSince(m).length, 0, "ตัวควบคุม: ยังไม่มีแถว log ⇒ ไม่เริ่มครั้งแรก");
        await seedLog(uA, k1, "confirmation", "FAILED", new Date(NOW0.getTime() - 61 * MIN));
        await runJob(NOW0);
        eq(pushesSince(m).length, 1, "push หลังมีแถว FAILED"); eq((await rowByKey(k1))?.status, "SENT", "แถว K1");
      } finally {
        await pool.query(`DELETE FROM "OutboxEvent" WHERE "tenantId" = $1 AND "idempotencyKey" LIKE $2`, [tA, `${prefix}%`]);
        if (prev) await setEvtCreatedAt(k1Idem, prev);
      }
    });

    await st("V-2", "[job] มติ V2: ร้าน N = 3 และ 5 · รอบงานติดกันห่าง 15 นาที N รอบ (2 จุดเริ่ม) ⇒ ทุกร้านได้เป็นร้านแรกอย่างน้อยหนึ่งครั้ง · ตัวควบคุม: ทุกรอบงานเห็นครบ N ร้าน", async () => {
      // ระดับพฤติกรรม: งานรับ tenantIds ⇒ จำกัดเฉพาะร้านทดสอบได้ · "ร้านแรก" = ร้านแรกที่งานอ่านสินค้า (คิวรี TripProduct ต่อร้าน · พารามิเตอร์ = tenantId)
      //   ร้านแรกของรอบคือร้านที่ได้งบก่อนเมื่องบหมดกลางรอบ ⇒ ครอบทุกร้านใน N รอบ = ร้านท้ายแถวไม่อดตลอด
      const mk = async (n: number) => { const ids: string[] = []; for (let i = 0; i < n; i++) { const t = rid(`tv${n}${i}`), u = rid(`uv${n}${i}`);
        await insertRow("Tenant", { id: t, name: `ร้านหมุน ${n}-${i}`, slug: `${SLUG}${STAMP}-v${n}${i}`, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(t);
        await insertRow("BusinessUnit", { id: u, tenantId: t, type: "TRIPS", status: "ACTIVE", name: `หน่วยหมุน ${n}-${i}`, slug: `${SLUG}v${n}${i}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() }); ids.push(t); } return ids; };
      for (const n of [3, 5]) {
        const ids = await mk(n);
        for (const base of [BKK("2027-03-03", "10:00"), BKK("2027-03-04", "13:07")]) {
          const firsts: string[] = [];
          for (let k = 0; k < n; k++) {
            const { r, full } = await captureFull(() => call(TRI, "runCustomerMessages", new Date(base.getTime() + k * 15 * MIN), { tenantIds: [...ids].reverse() }));
            const order = full.filter((x) => /"TripProduct"/.test(x.query)).map((x) => ids.find((t) => x.params.includes(t))).filter((x): x is string => !!x);
            eq(new Set(order).size, n, `ตัวควบคุม N=${n} รอบ ${k}: ร้านที่งานอ่าน (${fmt(r)})`);
            firsts.push(order[0]);
          }
          eq(new Set(firsts).size, n, `N=${n} เริ่ม ${base.toISOString()}: ร้านแรกของแต่ละรอบ ${fmt(firsts.map((f) => ids.indexOf(f)))}`);
        }
      }
    });

    await st("V-3", "[job] มติ V3: แถว SENDING อายุ 1 นาที ⇒ งานไม่เรียกประตู (ไม่มีคิวรีข้อเท็จจริงของการจอง · ไม่มี push) · อายุ 3 นาที ⇒ งานเรียกประตูซ้ำ ยึดคืน และ SENT", async () => {
      // นาฬิกาเครื่องล้วนในข้อนี้: RN จุดเดียว · แถว log/event/เวลาเงียบคิดจาก RN · ประตูตัดสิน "ค้าง > 2 นาที" ด้วยนาฬิกาเครื่อง ⇒ จำลองเวลาไม่ได้
      //   ไม่ขึ้นกับเวลาของวัน: เวลาเงียบของหน่วย = farQuiet (ห่าง RN 12 ชม.) · เปิดเฉพาะ confirmation (ไม่มีหน้าต่างเตือน) · event อยู่ในหน้าต่าง 48 ชม. ของ RN
      const RN = new Date(); const prev = await evtCreatedAt(k1Idem);
      await resetLog(); await enableKinds(uA, { confirmation: true }); await setV([{ key: "messaging.quietHours", scope: "UNIT", scopeId: uA, value: farQuiet() }]);
      try {
        ok(prev, "ไม่มี OutboxEvent confirmed ของ K1");
        await setEvtCreatedAt(k1Idem, new Date(RN.getTime() - 2 * HOUR));
        const at1 = new Date(RN.getTime() - 1 * MIN); await seedLog(uA, k1, "confirmation", "SENDING", at1);
        const isFacts = (s: string) => /"TripRefundRequest"/.test(s); // คิวรีข้อเท็จจริงของ notifyTripBooking (เรียกทุกครั้งที่งานเรียกบริการ)
        let m = mark(); const a = await capture(() => runJob(RN));
        eq(a.sql.filter(isFacts).length, 0, "อายุ 1 นาที: งานเรียกบริการ"); eq(pushesSince(m).length, 0, "อายุ 1 นาที: push");
        const r1 = await rowByKey(k1); eq([r1?.status, r1?.at?.toISOString()], ["SENDING", at1.toISOString()], "อายุ 1 นาที: แถวต้องไม่ถูกแตะ");
        await pool.query(`UPDATE "ServiceMessageLog" SET at = $3 WHERE "tenantId" = $1 AND "dedupeKey" = $2`, [tA, k1, new Date(RN.getTime() - 3 * MIN)]);
        m = mark(); const b = await capture(() => runJob(RN));
        ok(b.sql.filter(isFacts).length > 0, "ตัวควบคุม: อายุ 3 นาที งานต้องเรียกบริการ"); eq(pushesSince(m).length, 1, "อายุ 3 นาที: push"); eq((await rowByKey(k1))?.status, "SENT", "อายุ 3 นาที: แถว");
      } finally {
        await setV([{ key: "messaging.quietHours", scope: "UNIT", scopeId: uA, value: { start: "21:00", end: "08:00" } }]).catch(() => undefined);
        if (prev) await setEvtCreatedAt(k1Idem, prev);
      }
    });

    await st("V-5", "[service] มติ V5: tripBookingMessages ล้ม (ฉีดความล้มที่ ServiceMessageLog.findMany ของ tenantDb) ⇒ loadBookingDetailVM ยัง ok · messages = [] · ตัวควบคุม: ไม่ฉีด ⇒ มีรายการ", async () => {
      // ฉีดที่ไคลเอนต์ prisma ของข้อสอบ (globalThis.prisma = qcPrisma): tenantDb() เรียก prisma.$extends ทุกครั้ง ⇒ ครอบ $extends ชั่วคราวให้ต่อ extension ที่โยนเฉพาะ serviceMessageLog.findMany
      await resetLog(); await enableKinds(uA, { confirmation: true }); eq((await notify(BK.K1, "confirmation", NOW0)).status, "SENT", "ฟิกซ์เจอร์ K1");
      const base = asArr(asRec((await vmOf(BK.K1)).vm)?.messages); eq(base.map((x) => [x.kind, x.status]), [["confirmation", "SENT"]], "ตัวควบคุม: ไม่ฉีด");
      const P = qcPrisma as Any; const orig = P.$extends; let fault = false;
      // ไคลเอนต์ที่ extend แล้วอ่าน $extends จากตัวฐาน (ตัวที่ครอบ) ⇒ ใช้ this และต่อ extension ฉีดด้วย orig ตรง (ไม่วนกลับเข้าตัวครอบ)
      P.$extends = function (this: unknown, ...a: unknown[]) { const c = orig.apply(this ?? P, a); return fault ? orig.call(c, { query: { serviceMessageLog: { async findMany() { throw new Error("qc-t18-fault"); } } } }) : c; };
      try {
        fault = true;
        const tdb = fnOf(DBI, "tenantDb")!; let threw = false; try { await (tdb({ tenantId: tA }) as Any).serviceMessageLog.findMany({ where: { tenantId: tA, dedupeKey: { in: [k1] } } }); } catch { threw = true; }
        ok(threw, "ตัวควบคุม: การฉีดต้องทำให้ serviceMessageLog.findMany ของ tenantDb ล้ม");
        const r = await vmOf(BK.K1); ok(r.ok === true, `ลิ้นชักต้องเปิดได้: ${fmt(r)}`);
        eq(asArr(asRec(r.vm)?.messages), [], "messages เมื่อรายการล้ม");
      } finally { fault = false; P.$extends = orig; }
    });

    await st("V-10", "[service] มติ V5: ร้านมี event due_soon ของงวดอื่น 120 ตัว (ก่อนและหลัง) ⇒ ลิ้นชักของ KM ยังเห็นข้อความงวดของตัวเอง (paymentDue SENT) · คีย์ event รูปเดียวกับ money.ts `trips.payment.due_soon:<dueId>:<d>`", async () => {
      await resetLog(); const prefix = `trips.payment.due_soon:tpqcvfive${STAMP.replace(/\d/g, "x")}`; let due = ""; let evId = "";
      try {
        due = await insertRow("TripPaymentDue", { id: rid("due"), tenantId: tA, unitId: uA, bookingId: BK.KM, seq: 93, kind: "BALANCE", dueAt: BKK("2027-03-01", "20:00"), amountSatang: 100_000, vatableSatang: 0, passThroughSatang: 0, paidSatang: 40_000, status: "PARTLY_PAID", updatedAt: new Date() });
        evId = rid("evf");
        await insertRow("OutboxEvent", { id: evId, tenantId: tA, unitId: uA, type: "trips.payment.due_soon", idempotencyKey: `trips.payment.due_soon:${due}:2`, payload: JSON.stringify({ dueId: due, bookingId: BK.KM, amountSatang: 60_000, dueAt: BKK("2027-03-01", "20:00").toISOString() }), status: "DONE", createdAt: new Date(NOW0.getTime() - 3 * HOUR) });
        await pool.query(`INSERT INTO "OutboxEvent" (id, "tenantId", "unitId", type, "idempotencyKey", payload, status, "createdAt")
          SELECT 't18qcvfive' || $5::text || g, $1, $2, 'trips.payment.due_soon', $3::text || g || ':2', jsonb_build_object('dueId', 'tpqcvfive' || g, 'bookingId', 'tbqcvfive' || g, 'amountSatang', 1), 'DONE', $4::timestamp + (g - 60) * interval '1 minute' FROM generate_series(1, 120) g`,
          [tA, uA, prefix, new Date(NOW0.getTime() - 3 * HOUR), STAMP.toLowerCase()]);
        const key = keyOf("paymentDue", { bookingId: BK.KM, dueId: due, eventId: evId }); ok(key, "กุญแจ");
        await seedLog(uA, key, "paymentDue", "SENT", new Date(NOW0.getTime() - 2 * HOUR));
        ok((await rowByKey(key))?.status === "SENT", "ตัวควบคุม: แถว log ของงวด KM มีอยู่");
        const r = await vmOf(BK.KM); ok(r.ok === true, fmt(r));
        eq(asArr(asRec(r.vm)?.messages).map((x) => [x.kind, x.status]), [["paymentDue", "SENT"]], "messages ของ KM");
      } finally {
        await pool.query(`DELETE FROM "OutboxEvent" WHERE "tenantId" = $1 AND ("idempotencyKey" LIKE $2 OR id = $3)`, [tA, `${prefix}%`, evId]);
        if (due) await pool.query(`DELETE FROM "TripPaymentDue" WHERE id = $1`, [due]);
        await resetLog();
      }
    });

    await st("V-6", "[service] มติ V6: ประตูจริง domain rooms (ผู้ติดต่อ en · แม่แบบ en ไม่ว่าง) ส่ง localized.en ⇒ ไม่มีผล (ตัวแปรชุดหลัก) · ตัวควบคุม: domain trips ⇒ ใช้ตัวแปร en · [code] เงื่อนไข domain === \"trips\" อยู่ในรั้ว", async () => {
      const k = STAMP.replace(/\d/g, "x");
      const vars = { tenantName: "ผู้เช่า", roomNo: "ROOMTH", unitName: "หน่วย", period: "P", amount: "1", dueDate: "D", payLink: "https://qc-trips.invalid/p" };
      let m = mark();
      const r = await call(GWI, "notifyCustomer", { tenantId: tA }, { unitId: uA, domain: "rooms", messageKey: "bill", chatContactId: CC.C2, vars, localized: { en: { vars: { roomNo: "ROOMEN" } } }, dedupeKey: `qc:tqe:vsix:${k}`, at: NOW0, bypassQuiet: true });
      eq(r.status, "SENT", fmt(r)); const t = textOf(pushesSince(m)[0] ?? ({} as FakeReq));
      ok(/the bill for room/i.test(t), `ตัวควบคุม: ข้อความต้องเป็นแม่แบบอังกฤษ: ${t.slice(0, 160)}`); ok(t.includes("ROOMTH") && !t.includes("ROOMEN"), `rooms ใช้ localized: ${t.slice(0, 160)}`);
      await setV([{ key: "trips.msg.confirmation", scope: "UNIT", scopeId: uA, value: { th: "ไทย {วันเดินทาง} {ลิงก์}", en: "EN {วันเดินทาง} {ลิงก์}" } }]);
      try {
        m = mark(); await call(GWI, "notifyCustomer", { tenantId: tA }, { unitId: uA, domain: "trips", messageKey: "confirmation", chatContactId: CC.C2, vars: { วันเดินทาง: "TH", ลิงก์: "Lth" }, localized: { en: { vars: { วันเดินทาง: "ENDATE", ลิงก์: "Len" } } }, dedupeKey: `trips:qc:vsix${k}`, at: NOW0, bypassQuiet: true });
        eq(pushesSince(m).map(textOf), ["EN ENDATE Len"], "ตัวควบคุม: trips ใช้ตัวแปร en");
      } finally { await pool.query(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = 'trips.msg.confirmation'`, [tA]); }
      const line = read(GATE).split("\n").find((l) => /a\.vars\[k\]\s*=\s*v/.test(l) && /locale === "en"/.test(l)) ?? ""; // บรรทัดที่เอาตัวแปร en (localized) ไปแทน
      ok(/input\.domain === "trips"/.test(line), `[code] บรรทัดใช้ localized ต้องมีเงื่อนไข domain trips: ${line.trim().slice(0, 160)}`);
    });

    await st("V-11", "[service] มติ V6/R8: ผู้เรียกเดิม (domain rooms) ไม่ส่ง scope ⇒ คิวรีค่าตั้งไม่มี productId (refs = { unitId } ตรงตัว) · ตัวควบคุม: ส่ง scope.productId ⇒ id สินค้าอยู่ในพารามิเตอร์", async () => {
      const k = STAMP.replace(/\d/g, "x");
      const base = { unitId: uA, domain: "rooms", messageKey: "bill", chatContactId: CC.C1, vars: {}, at: NOW0, bypassQuiet: true };
      const a = await captureFull(() => call(GWI, "notifyCustomer", { tenantId: tA }, { ...base, dedupeKey: `qc:tqe:vsixb:${k}` }));
      const setQ = (f: { query: string; params: string }[]) => f.filter((x) => /"SettingValue"/.test(x.query));
      ok(setQ(a.full).some((x) => x.params.includes(uA)), `ตัวควบคุม: คิวรีค่าตั้งต้องมี unitId (${setQ(a.full).length} คิวรี)`);
      ok(!a.full.some((x) => x.params.includes(PRD.R.id)), "ไม่ส่ง scope แต่มี productId ในคิวรี");
      const b = await captureFull(() => call(GWI, "notifyCustomer", { tenantId: tA }, { ...base, scope: { productId: PRD.R.id }, dedupeKey: `qc:tqe:vsixc:${k}` }));
      ok(setQ(b.full).some((x) => x.params.includes(PRD.R.id)), "ตัวควบคุม: ส่ง scope.productId ต้องเห็นในคิวรีค่าตั้ง");
    });

    await st("V-7", "[service] มติ V7: K1 collectMode = AGENT · agentAccountId ว่าง · ไม่มี snapshot เอเจนซี่ ⇒ AGENCY_RULE ไม่มีแถว ไม่มี push · ตัวควบคุม: คืน SHOP ⇒ SENT", async () => {
      await resetLog(); await enableKinds(uA, { confirmation: true });
      const f = (await q<{ a: unknown; g: string | null; c: string }>(`SELECT "policySnapshot"->'policy'->'agency' AS a, "agentAccountId" AS g, "collectMode" AS c FROM "TripBooking" WHERE id = $1`, [BK.K1]))[0];
      ok(f && f.a === null && f.g === null && f.c === "SHOP", `ฟิกซ์เจอร์ K1: ${fmt(f)}`);
      await pool.query(`UPDATE "TripBooking" SET "collectMode" = 'AGENT' WHERE id = $1`, [BK.K1]);
      try {
        const m = mark(); const r = await notify(BK.K1, "confirmation", NOW0);
        eq(r.status, "AGENCY_RULE", fmt(r)); eq(pushesSince(m).length, 0, "push"); eq((await tripRows()).length, 0, "แถว log");
      } finally { await pool.query(`UPDATE "TripBooking" SET "collectMode" = 'SHOP' WHERE id = $1`, [BK.K1]); }
      eq((await notify(BK.K1, "confirmation", NOW0)).status, "SENT", "ตัวควบคุม: SHOP ⇒ ส่ง");
    });

    await st("V-8", "[pure+action] มติ V8: ตัวแปรที่ไม่รู้จัก ⇒ checkTripsMsgTemplate UNKNOWN_VAR (th และ en) · ตัวอย่าง fallback · saveTripsSettings VALIDATION · ตัวควบคุม: ตัวแปรที่รู้จัก ⇒ ผ่าน/บันทึกได้", async () => {
      const chk = (v: unknown) => asRec(ncFn("checkTripsMsgTemplate")!("confirmation", v)) ?? {};
      const codes = (r: Rec) => asArr(r.issues).map((i) => i.code);
      ok(codes(chk({ th: "สวัสดี {ชื่อลูกค้า} {ลิงก์}", en: "" })).includes("UNKNOWN_VAR"), fmt(chk({ th: "สวัสดี {ชื่อลูกค้า} {ลิงก์}", en: "" })));
      ok(codes(chk({ th: "ok {ลิงก์}", en: "Hi {customerName} {ลิงก์}" })).includes("UNKNOWN_VAR"), "en");
      eq(chk({ th: "สวัสดี {ร้าน} {ลิงก์}", en: "Hi {ร้าน} {ลิงก์}" }).ok, true, "ตัวควบคุม: ตัวแปรที่รู้จัก");
      const pv = (v: unknown) => asRec(ncFn("renderTripsPreview")!("confirmation", v, { ร้าน: "ร้าน", ลิงก์: "https://x/y" }, "th")) ?? {};
      eq(pv({ th: "สวัสดี {ชื่อลูกค้า} {ลิงก์}", en: "" }).fallback, true, "ตัวอย่าง fallback"); eq(pv({ th: "สวัสดี {ร้าน} {ลิงก์}", en: "" }).fallback, false, "ตัวควบคุม: ตัวอย่าง");
      const save = (value: unknown) => call(TRI, "saveTripsSettings", { tenantId: tA, actorUserId: ownerUser }, { unitId: uA, changes: [{ key: "trips.msg.confirmation", scope: "UNIT", scopeId: uA, value }] });
      try {
        eq((await save({ th: "สวัสดี {ชื่อลูกค้า} {ลิงก์}", en: "" })).code, "VALIDATION", "บันทึกตัวแปรที่ไม่รู้จัก");
        eq((await save({ th: "สวัสดี {ร้าน} {ลิงก์}", en: "" })).ok, true, "ตัวควบคุม: บันทึกตัวแปรที่รู้จัก");
      } finally { await pool.query(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = 'trips.msg.confirmation'`, [tA]); }
    });

    await st("V-12", "[service] มติ V8: แม่แบบมีตัวแปรที่ไม่รู้จักหลุดเข้าฐานทางอื่น (INSERT ตรง SettingValue) ⇒ ตอนส่งใช้ข้อความมาตรฐาน (push 1 · ไม่มีชื่อตัวแปรแปลก · มีลิงก์) · ลิ้นชัก fallback = true", async () => {
      await resetLog(); await enableKinds(uA, { confirmation: true });
      await pool.query(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = 'trips.msg.confirmation'`, [tA]);
      await insertRow("SettingValue", { id: rid("sv"), tenantId: tA, key: "trips.msg.confirmation", scope: "UNIT", scopeId: uA, value: JSON.stringify({ th: "แปลก {ชื่อลูกค้า} {ลิงก์}", en: "" }), updatedAt: new Date() });
      try {
        const m = mark(); const r = await notify(BK.K1, "confirmation", NOW0); eq(r.status, "SENT", fmt(r));
        const p = pushesSince(m); eq(p.length, 1, "push"); const t = textOf(p[0]!);
        ok(!t.includes("ชื่อลูกค้า") && !t.startsWith("แปลก"), `ยังใช้แม่แบบเสีย: ${t.slice(0, 160)}`); ok(t.includes("https://qc-trips.invalid/book/"), `ข้อความมาตรฐานต้องมีลิงก์: ${t.slice(0, 160)}`);
        ok(asArr(asRec((await vmOf(BK.K1)).vm)?.messages).some((x) => x.kind === "confirmation" && x.fallback === true), "ลิ้นชัก fallback");
      } finally { await pool.query(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = 'trips.msg.confirmation'`, [tA]); }
    });

    await st("V-13", "[service] มติ V8: ผู้จองถูกลบ 3 แบบ (piiPurgedAt · bookerPartyId null · ป้าย booker.erased) ⇒ vm.erased = true · ตัวควบคุม: K1 ⇒ false", async () => {
      const prev = await q<{ id: string; pp: Date | null; bp: string | null; snap: unknown }>(`SELECT id, "piiPurgedAt" AS pp, "bookerPartyId" AS bp, "policySnapshot" AS snap FROM "TripBooking" WHERE id = ANY($1::text[])`, [[BK.K2, BK.K3, BK.K4]]);
      try {
        await pool.query(`UPDATE "TripBooking" SET "piiPurgedAt" = $2 WHERE id = $1`, [BK.K3, NOW0]);
        await pool.query(`UPDATE "TripBooking" SET "bookerPartyId" = NULL WHERE id = $1`, [BK.K4]);
        await pool.query(`UPDATE "TripBooking" SET "piiPurgedAt" = NULL, "policySnapshot" = COALESCE("policySnapshot", '{}'::jsonb) || '{"booker":{"v":1,"erased":true}}'::jsonb WHERE id = $1`, [BK.K2]);
        const er = async (b: string) => { const r = await vmOf(b); ok(r.ok === true, `${b}: ${fmt(r)}`); return asRec(r.vm)?.erased; };
        eq(await er(BK.K1), false, "ตัวควบคุม K1"); eq(await er(BK.K3), true, "piiPurgedAt"); eq(await er(BK.K4), true, "bookerPartyId null"); eq(await er(BK.K2), true, "booker.erased");
      } finally {
        for (const p of prev) await pool.query(`UPDATE "TripBooking" SET "piiPurgedAt" = $2, "bookerPartyId" = $3, "policySnapshot" = $4 WHERE id = $1`, [p.id, p.pp, p.bp, p.snap === null ? null : JSON.stringify(p.snap)]);
      }
    });

    await st("V-9", "[code] มติ V9: notify.ts ไม่มี static import ของ notify-customer (มี import() ที่จุดเรียก) · กราฟ import แบบ static จาก facade trips (index.ts) ไม่ถึง next/server และไม่ถึง notify-customer", () => {
      // ระดับโค้ด (เหตุ): พิสูจน์ด้วยการโหลดจริงต้องใช้โพรเซสใหม่ (โพรเซสนี้โหลด chat/notify-customer ไปแล้ว) ซึ่งต้องรัน tsx ซ้อนใน cgroup เดียวกัน ⇒ เดินกราฟ static แทน (ข้าม import type / export type / import())
      const s = stripComments(read(NSVC));
      ok(/import\(\s*["']@\/lib\/platform\/notify-customer["']\s*\)/.test(s), "ตัวควบคุม: ต้องมี import() ของ notify-customer ที่จุดเรียก");
      const specsOf = (src: string): string[] => {
        const t = stripComments(src); const out: string[] = [];
        for (const m of t.matchAll(/(?:^|[\n;])\s*(import|export)\s+(type\s+)?([^;'"]*?)\s*from\s*["']([^"']+)["']/g)) if (!m[2]) out.push(m[4]);
        for (const m of t.matchAll(/(?:^|[\n;])\s*import\s*["']([^"']+)["']/g)) out.push(m[1]);
        return out;
      };
      ok(!specsOf(read(NSVC)).includes("@/lib/platform/notify-customer"), "notify.ts มี static import ของ notify-customer");
      const resolveSpec = (from: string, spec: string): string | null => {
        const base = spec.startsWith("@/") ? join("src", spec.slice(2)) : spec.startsWith(".") ? join(dirname(from), spec) : null; if (!base) return null;
        for (const c of [base, `${base}.ts`, `${base}.tsx`, `${base}.mts`, base.replace(/\.m?js$/, ".ts"), join(base, "index.ts"), join(base, "index.tsx")]) if (existsSync(join(ROOT, c)) && statSync(join(ROOT, c)).isFile()) return c;
        return null;
      };
      const parent = new Map<string, string>([[FACADE, ""]]); const queue = [FACADE]; const bare = new Map<string, string>(); const unresolved: string[] = [];
      while (queue.length) {
        const f = queue.shift()!;
        for (const sp of specsOf(read(f))) {
          if (!sp.startsWith("@/") && !sp.startsWith(".")) { if (!bare.has(sp)) bare.set(sp, f); continue; }
          const r = resolveSpec(f, sp); if (!r) { unresolved.push(`${f} → ${sp}`); continue; }
          if (!parent.has(r)) { parent.set(r, f); queue.push(r); }
        }
      }
      const chain = (f: string) => { const out = [f]; let p = parent.get(f); while (p) { out.unshift(p); p = parent.get(p); } return out.join(" → "); };
      ok(parent.size > 20 && parent.has(NSVC) && parent.has("src/lib/modules/trips/booking.ts"), `ตัวควบคุม: กราฟต้องเห็น notify.ts และ booking.ts (${parent.size} ไฟล์ · resolve ไม่ได้ ${unresolved.slice(0, 3).join(" | ")})`);
      const ns = [...bare.keys()].filter((b) => b === "next/server" || b.startsWith("next/server/"));
      ok(!ns.length, `กราฟ static ของ facade ถึง next/server: ${ns.map((b) => chain(bare.get(b)!)).join(" | ").slice(0, 400)}`);
      ok(!parent.has(GATE), `กราฟ static ของ facade ถึง notify-customer: ${parent.has(GATE) ? chain(GATE).slice(0, 400) : ""}`);
    });
  });

  // ═══════════════ W: มติรอบ 6 (W1–W6) — ORACLE-EDIT รอบ 6 (เขียนจากมติ T1.8.md "มติรอบ 6" · ภาพจริงของ W1/W3/W6 เป็นของนักล่า) ═══════════════
  await group("W", "มติรอบ 6 (W1–W6)", () => needFeature() ?? needJob(), async () => {
    const k1IdemW = `trips.booking.confirmed:${BK.K1}`;
    const NMOD = await tryImport("@/lib/modules/trips/notify");
    const reachOf = async (bookingId: string, unit = uA) => { const r = await vmOf(bookingId, unit); ok(r.ok === true, `ลิ้นชัก ${bookingId}: ${fmt(r)}`); return asRec(r.vm)?.messagesReach; };
    const clearProdEnabled = () => pool.query(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = 'trips.msg.enabled' AND scope = 'PRODUCT' AND "scopeId" = $2`, [tA, PRD.R.id]);

    await st("W-1", "[code] มติ W1: ป้ายสถานะข้อความในลิ้นชัก (trips-bk-msg-status) ตัดบรรทัดได้ — whitespace-normal + break-words + max-w-full · ไม่ใช้ Pill กลาง (nowrap) ในก้อนข้อความ · ตัวควบคุม: ก้อน trips-bk-msgs มีอยู่", () => {
      const s = read(DRAWER); const i = s.indexOf('data-testid="trips-bk-msgs"'); ok(i > 0, "ตัวควบคุม: ไม่มีก้อน trips-bk-msgs");
      const sec = s.slice(i, s.indexOf("</Section>", i)); ok(/data-testid="trips-bk-msg-status"/.test(sec), "ไม่มี trips-bk-msg-status");
      ok(!/<Pill\b/.test(sec), "ก้อนข้อความยังใช้ Pill กลาง (whitespace-nowrap)");
      const cls = (/data-testid="trips-bk-msg-status"\s+className=\{`\$\{(\w+)\}/.exec(sec) ?? [])[1]; ok(cls, "หา className ของป้ายไม่เจอ");
      const def = (new RegExp(`const ${cls} = "([^"]+)"`).exec(s) ?? [])[1] ?? "";
      for (const c of ["whitespace-normal", "break-words", "max-w-full", "min-w-0"]) ok(def.split(/\s+/).includes(c), `${cls} ไม่มี ${c}: ${def}`);
      ok(!/nowrap|truncate/.test(def), `${cls} มี nowrap/truncate`);
      const en = asRec(asRec(asRec(JSON.parse(read(MSG_EN) || "{}"))?.bk)?.msg)?.st as Rec | undefined; ok(String(en?.NO_CHANNEL ?? "").length > 40, `ตัวควบคุม: ข้อความอังกฤษยาวของ NO_CHANNEL (${fmt(en?.NO_CHANNEL)})`);
    });

    await st("W-2", "[service] มติ W2: reach ของลิ้นชัก — K1 หน้าร้านมี LINE ⇒ null · KL เว็บมีรหัสผูก ⇒ null · KW เว็บไม่มีรหัสผูก ⇒ NO_RECIPIENT · เอเจนซี่ ⇒ AGENCY · สวิตช์ปิด (หน่วย/สินค้า) ⇒ OFF · เปิดลิ้นชักไม่เขียนแถว · ข้อความ th/en ตามมติ", async () => {
      await resetLog(); await clearProdEnabled(); await enableKinds(uA, { confirmation: true });
      try {
        eq(await reachOf(BK.K1), null, "K1 (มีช่องทาง ⇒ ไม่ขึ้น)"); eq(await reachOf(BK.KL), null, "KL (รหัสผูก ⇒ ไม่ขึ้น)");
        eq(await reachOf(BK.KW), "NO_RECIPIENT", "KW"); eq((await tripRows()).length, 0, "เปิดลิ้นชักต้องไม่เขียนแถว");
        await pool.query(`UPDATE "TripBooking" SET "collectMode" = 'AGENT' WHERE id = $1`, [BK.K1]);
        try { eq(await reachOf(BK.K1), "AGENCY", "เอเจนซี่ (collectMode AGENT)"); } finally { await pool.query(`UPDATE "TripBooking" SET "collectMode" = 'SHOP' WHERE id = $1`, [BK.K1]); }
        await enableKinds(uA, {}); eq(await reachOf(BK.KW), "OFF", "สวิตช์หน่วยปิดทุกชนิด (แม้ไม่มีช่องทาง ⇒ OFF ไม่ใช่ NO_RECIPIENT)");
        await enableKinds(uA, { paymentDue: true }); eq(await reachOf(BK.KW), "NO_RECIPIENT", "ตัวควบคุม: ชนิดใดชนิดหนึ่งเปิด ⇒ NO_RECIPIENT");
        await setV([{ key: "trips.msg.enabled", scope: "PRODUCT", scopeId: PRD.R.id, value: Object.fromEntries([...KINDS_A, ...OTHER_KINDS, "minNotMet", "insuranceMissing", "licenseExpiring", "pdpaRequestDue"].map((k) => [k, false])) }]);
        eq(await reachOf(BK.KW), "OFF", "หน่วยเปิด · สินค้าปิดทุกชนิด ⇒ OFF");
        eq((await tripRows()).length, 0, "ทั้งข้อไม่เขียนแถว");
        const th = asRec(asRec(asRec(JSON.parse(read(MSG_TH) || "{}"))?.bk)?.msg)?.reach as Rec | undefined, en = asRec(asRec(asRec(JSON.parse(read(MSG_EN) || "{}"))?.bk)?.msg)?.reach as Rec | undefined;
        ok(/ไม่มีช่องทาง LINE/.test(String(th?.NO_RECIPIENT)) && /ติดต่อเอง/.test(String(th?.NO_RECIPIENT)) && /ยังไม่เปิดข้อความแจ้งเตือน/.test(String(th?.OFF)) && /เอเจนซี่เป็นผู้แจ้งลูกค้า/.test(String(th?.AGENCY)), `ข้อความไทย ${fmt(th)}`);
        ok(["OFF", "AGENCY", "NO_RECIPIENT"].every((k) => String(en?.[k] ?? "").trim() && !/[฀-๿]/.test(String(en?.[k]))), `ข้อความอังกฤษ ${fmt(en)}`);
        ok(/data-testid="trips-bk-msg-reach"/.test(read(DRAWER)) && /bk\.msg\.reach\./.test(read(DRAWER)), "[code] ลิ้นชักไม่แสดง reach");
      } finally { await clearProdEnabled(); }
    });

    await st("W-3", "[service] มติ W2: งบคิวรีของรายการข้อความเพิ่ม ≤ 2 เทียบสูตรของโค้ดก่อน W2 — ไม่มีแถว log: ฐาน = งวด + (outbox เมื่อมีงวด) + log · มีแถว: ฐาน + ค่าตั้ง 2", async () => {
      // ฐานเทียบนับจากโค้ดก่อน W2 (3e8d6d706 bookingMessagesOf): คิวรีงวด → (มีงวด ⇒ outbox) → log → ไม่มีแถวคืนเลย · มีแถว ⇒ + ค่าตั้ง (แถว + โปรไฟล์ = 2)
      const f = fnOf(NMOD, "tripBookingMessages"); ok(f, `ไม่มี tripBookingMessages (${NMOD.err.slice(0, 80)})`);
      await resetLog(); await enableKinds(uA, { confirmation: true });
      const bk = async (id: string) => (await q<{ productId: string; departureId: string; d: string }>(`SELECT "productId", "departureId", to_char("travelDate", 'YYYY-MM-DD') AS d FROM "TripBooking" WHERE id = $1`, [id]))[0];
      const run = async (id: string) => { const b = await bk(id); return capture(() => f!({ tenantId: tA, unitId: uA }, { id, productId: b.productId, departureId: b.departureId, travelDate: b.d }) as Promise<unknown>); };
      const base0 = async (id: string) => 2 + ((await q(`SELECT 1 FROM "TripPaymentDue" WHERE "bookingId" = $1 LIMIT 1`, [id])).length ? 1 : 0);
      const a = await run(BK.KL); ok(asRec(a.r) && Array.isArray(asRec(a.r)?.messages), `ผล ${fmt(a.r)}`); const ba = await base0(BK.KL);
      ok(a.sql.length <= ba + 2, `ไม่มีแถว: ${a.sql.length} คำสั่ง (ฐาน ${ba} + 2)`);
      eq((await notify(BK.K3, "confirmation", NOW0)).status, "NO_CHANNEL", "ฟิกซ์เจอร์ K3");
      const b = await run(BK.K3); eq(asArr(asRec(b.r)?.messages).length, 1, "ตัวควบคุม: K3 มีแถว 1"); const bb = (await base0(BK.K3)) + 2;
      ok(b.sql.length <= bb + 2, `มีแถว: ${b.sql.length} คำสั่ง (ฐาน ${bb} + 2)`);
      console.log(`  ℹ️  W-3 คำสั่งจริง: ไม่มีแถว ${a.sql.length} (ฐาน ${ba}) · มีแถว ${b.sql.length} (ฐาน ${bb})`);
    });

    await st("W-4", "[service] มติ W2+V5: รายการข้อความล้ม ⇒ ลิ้นชักยังเปิด · messages [] · messagesReach null · ตัวควบคุม: ไม่ฉีด ⇒ KW reach NO_RECIPIENT", async () => {
      await resetLog(); await enableKinds(uA, { confirmation: true }); eq(await reachOf(BK.KW), "NO_RECIPIENT", "ตัวควบคุม");
      const P = qcPrisma as Any; const orig = P.$extends; let fault = false;
      P.$extends = function (this: unknown, ...a: unknown[]) { const c = orig.apply(this ?? P, a); return fault ? orig.call(c, { query: { serviceMessageLog: { async findMany() { throw new Error("qc-t18-fault"); } } } }) : c; };
      try {
        fault = true; const r = await vmOf(BK.KW); ok(r.ok === true, `ลิ้นชักต้องเปิดได้: ${fmt(r)}`);
        eq([asArr(asRec(r.vm)?.messages).length, asRec(r.vm)?.messagesReach], [0, null], "messages/reach เมื่อล้ม");
      } finally { fault = false; P.$extends = orig; }
    });

    await st("W-5", "[service] ข้อสังเกตผู้สร้าง W2 (รายงานผลตามจริง · ผู้คุมตัดสิน): KW มีรหัสผูกที่ใช้แล้วแต่ผู้ติดต่อ (C1) เป็น Party อื่น ⇒ ตอนส่งไม่ส่ง (ไม่ใช่ SENT · ไม่มี push) · บันทึกว่าลิ้นชักบอก reach อะไร", async () => {
      await resetLog(); await enableKinds(uA, { confirmation: true });
      await linkCode(BK.KW, CC.C1);
      try {
        const m = mark(); const r = await notify(BK.KW, "confirmation", NOW0);
        ok(r.status !== "SENT", fmt(r)); eq(pushesSince(m).length, 0, "push");
        const reach = await reachOf(BK.KW);
        eq(reach, "NO_RECIPIENT", "ลิ้นชักต้องบอกว่าไม่มีช่องทาง (ORACLE-EDIT ผู้คุม 2 ธ.ค. · มติรอบ 7 X1: ตัดสินด้วยตรรกะเดียวกับตอนส่ง)");
        console.log(`  ℹ️  W-5 ผลจริง: ตอนส่ง status=${String(r.status)} · ลิ้นชัก messagesReach=${fmt(reach)} (${reach === "NO_RECIPIENT" ? "ตรงกับตอนส่ง" : "ไม่บอกว่าไม่มีช่องทาง ทั้งที่ตอนส่งข้ามผู้ติดต่อนั้น"})`);
      } finally { await pool.query(`DELETE FROM "ChatLinkCode" WHERE "tenantId" = $1 AND "refId" = $2`, [tA, BK.KW]); }
    });

    await st("W-6", "[service+code] มติ W3: หน่วยมีสินค้า 7 ตัว · 6 ตัวตั้งค่าข้อความของตัวเอง (บางตัว 2 คีย์) ⇒ VM productOverrides ให้สินค้าไม่ซ้ำ 6 ตัวพร้อมชื่อ · จอ: จำนวนไม่ซ้ำ + ชื่อไม่เกิน 5 + \"และอีก N\" · ข้อความ th/en ตามมติ", async () => {
      const uW = rid("uw"); const keys: string[] = [];
      await insertRow("BusinessUnit", { id: uW, tenantId: tA, type: "TRIPS", status: "ACTIVE", name: "หน่วยตรัง", slug: `${SLUG}w-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
      for (let i = 1; i <= 7; i++) { await mkProd(`W${i}`, uW, tA, { th: `ทริปตรัง ${i}`, en: `Trang ${i}` }); keys.push(`W${i}`); }
      const tbl = (on: boolean) => Object.fromEntries([...KINDS_A, ...OTHER_KINDS, "minNotMet", "insuranceMissing", "licenseExpiring", "pdpaRequestDue"].map((k) => [k, on]));
      await setV(keys.slice(0, 6).map((k) => ({ key: "trips.msg.confirmation", scope: "PRODUCT", scopeId: PRD[k].id, value: { th: `ตรัง {ลิงก์}`, en: "" } })));
      await setV([{ key: "trips.msg.enabled", scope: "PRODUCT", scopeId: PRD.W1.id, value: tbl(false) }]);
      const r = await call(TRI, "loadTripsSettingsVM", { tenantId: tA, actorUserId: ownerUser }, { unitId: uW }, { now: NOW0 }); ok(r.ok === true, fmt(r));
      const po = asArr(asRec(r.vm)?.productOverrides).filter((o) => String(o.key).startsWith("trips.msg."));
      const ids = [...new Set(po.map((o) => String(o.productId)))];
      eq(ids.sort(), keys.slice(0, 6).map((k) => PRD[k].id).sort(), "สินค้าที่ตั้งค่าข้อความเอง (ไม่ซ้ำ · ไม่รวม W7)");
      ok(po.every((o) => /^ทริปตรัง \d$/.test(String(o.titleTh))), `ชื่อสินค้า ${fmt(po.map((o) => o.titleTh))}`);
      const s = read(TSCREEN).replace(/\s+/g, " ");
      ok(/data-testid="trips-settings-msg-own-products"/.test(s), "[code] ไม่มี testid");
      ok(/productOverrides\.filter\(\(o\) => o\.key\.startsWith\("trips\.msg\."\)\)/.test(s) && /new Map\(/.test(s), "[code] จำนวนต้องนับสินค้าไม่ซ้ำจาก productOverrides คีย์ trips.msg.*");
      ok(/\.slice\(0, 5\)/.test(s) && /settings\.msgPreview\.ownMore", \{ n: msgOwn\.length - 5 \}/.test(s) && /msgOwn\.length > 5/.test(s), "[code] ชื่อไม่เกิน 5 แล้ว 'และอีก N'");
      ok(/vm\.scope === "UNIT"/.test(s), "[code] แสดงเฉพาะชั้นหน่วย");
      const th = asRec(asRec(asRec(JSON.parse(read(MSG_TH) || "{}"))?.settings)?.msgPreview) ?? {}, en = asRec(asRec(asRec(JSON.parse(read(MSG_EN) || "{}"))?.settings)?.msgPreview) ?? {};
      eq(th.ownProducts, "สินค้า {n} รายการตั้งค่าข้อความของตัวเอง — การเปลี่ยนที่นี่ไม่มีผลกับสินค้านั้น", "ข้อความไทย (มติ W3)"); eq(th.ownMore, "และอีก {n}", "และอีก N");
      ok(/\{n\}/.test(String(en.ownProducts)) && /\{n\}/.test(String(en.ownMore)) && !/[฀-๿]/.test(String(en.ownProducts) + String(en.ownMore)), `อังกฤษ ${fmt([en.ownProducts, en.ownMore])}`);
    });

    await st("W-7", "[service] มติ W5: ลิงก์ในข้อความไทยมี ?lang=th (K1 · ผู้ติดต่อ th) · ตัวควบคุม: ข้อความอังกฤษ (KL · CX en) มี ?lang=en", async () => {
      await resetLog(); await enableKinds(uA, { confirmation: true });
      const tok = String(fnOf(TRI, "bookingPublicToken")?.(BK.K1) ?? "?");
      let m = mark(); eq((await notify(BK.K1, "confirmation", NOW0)).status, "SENT", "K1");
      const t = textOf(pushesSince(m)[0] ?? ({} as FakeReq)); ok(t.includes(`https://qc-trips.invalid/book/${SA}/my/${tok}?lang=th`), `ลิงก์ไทย: ${t.slice(0, 200)}`);
      m = mark(); eq((await notify(BK.KL, "confirmation", NOW0)).status, "SENT", "KL"); ok(/\/my\/[^\s?]+\?lang=en/.test(textOf(pushesSince(m)[0] ?? ({} as FakeReq))), "ตัวควบคุม en");
    });

    await st("W-8", "[pure+code] มติ W5: ปัญหาของแม่แบบแสดงตามภาษาของหน้า — tripsTplIssueText(i, 'en') ไม่มีอักษรไทยนอก {…}/«…» ทุกรหัส · 'th' เป็นไทย · ตัวอย่างข้อความใช้ useLocale()", () => {
      const f = fnOf(NCI, "tripsTplIssueText"); ok(f, "ไม่มี tripsTplIssueText");
      const issues = [{ code: "FORBIDDEN_TERM", term: "ทันที", locale: "th" }, { code: "LINK_REQUIRED", locale: "en" }, { code: "TOO_LONG", locale: "th" }, { code: "THAI_IN_EN", locale: "en" }, { code: "UNKNOWN_VAR", term: "ชื่อลูกค้า", locale: "th" }];
      for (const i of issues) {
        const en = String(f!(i, "en")), th = String(f!(i, "th"));
        ok(en.trim() && !/[฀-๿]/.test(en.replace(/\{[^}]*\}|«[^»]*»/g, "")), `${i.code} en: ${en}`);
        ok(/[฀-๿]/.test(th.replace(/\{[^}]*\}|«[^»]*»/g, "")), `${i.code} th: ${th}`);
      }
      const s = read(PREVIEW).replace(/\s+/g, " "); ok(/useLocale\(\)/.test(s) && /tripsTplIssueText\(i, locale\)/.test(s), "[code] TripsMsgPreview ไม่ได้ใช้ภาษาของหน้า");
    });

    await st("W-9", "[service] มติ W5: ลิ้นชักแสดงเวลาของแต่ละข้อความตามเขตเวลาร้าน — แถว at 2027-03-01T03:00Z ⇒ หน่วย Bangkok '2027-03-01 10:00' · หน่วย Tokyo '2027-03-01 12:00' · [code] testid trips-bk-msg-at", async () => {
      await resetLog(); const at = new Date("2027-03-01T03:00:00.000Z");
      await seedLog(uA, keyOf("confirmation", { bookingId: BK.K1 }), "confirmation", "SENT", at);
      await insertRow("ServiceMessageLog", { id: rid("sl"), tenantId: tA, unitId: uT, domain: "trips", messageKey: "confirmation", dedupeKey: keyOf("confirmation", { bookingId: BK.KT }), channel: "LINE", status: "SENT", at });
      const one = async (b: string, u: string) => asArr(asRec((await vmOf(b, u)).vm)?.messages).map((x) => [x.kind, x.atLocal]);
      eq(await one(BK.K1, uA), [["confirmation", "2027-03-01 10:00"]], "Bangkok"); eq(await one(BK.KT, uT), [["confirmation", "2027-03-01 12:00"]], "Tokyo");
      ok(/data-testid="trips-bk-msg-at"[^>]*>\s*\{m\.atLocal\}/.test(read(DRAWER)), "[code] ลิ้นชักไม่แสดง atLocal");
      await resetLog();
    });

    await st("W-10", "[job] มติ W5: ตัวนับ rows ของงานแยกสถานะตรงกับแถวที่งานเขียนจริงในรอบนั้น (เตือน 17:00 + ลองซ้ำ FAILED) · ตัวควบคุม: มีอย่างน้อย 3 สถานะ", async () => {
      await resetLog(); await enableKinds(uA, { confirmation: true, reminder1Day: true });
      const prev = await evtCreatedAt(k1IdemW);
      try {
        await setEvtCreatedAt(k1IdemW, new Date(NOW0.getTime() - 2 * HOUR));
        await seedLog(uA, keyOf("confirmation", { bookingId: BK.K1 }), "confirmation", "FAILED", new Date(NOW0.getTime() - 61 * MIN));
        const r = await runJob(BKK("2027-03-01", "17:00"));
        const written: Record<string, number> = {}; for (const x of await tripRows()) written[x.status] = (written[x.status] ?? 0) + 1;
        ok(Object.keys(written).length >= 3, `ตัวควบคุม: สถานะที่เขียน ${fmt(written)}`);
        ok(written.SENT >= 2 && (written.NO_CHANNEL ?? 0) >= 1, `ตัวควบคุม: ต้องมี SENT (เตือน + ลองซ้ำ) และ NO_CHANNEL ${fmt(written)}`);
        eq(asRec(r.rows), written, "rows ของงาน vs แถวที่เขียนจริง");
      } finally { if (prev) await setEvtCreatedAt(k1IdemW, prev); await resetLog(); }
    });

    await st("W-11", "[pure] มติ W6: ตาราง trips.msg.enabled — ป้ายของ 11 ชนิดที่ยังไม่ส่งมี \"(ยังไม่เปิดใช้)\" · 3 ชนิดที่ส่งไม่มี · คำอธิบาย en มี \"(not available yet)\" · [code] จอมีบรรทัด trips-settings-msg-notyet", () => {
      const d = asRec(fnOf(SETI, "getDef")!("trips.msg.enabled")); const fields = asRec(asRec(d?.tableTh)?.fields) ?? {};
      const ks = Object.keys(fields); eq(ks.length, 14, `ตัวควบคุม: จำนวนชนิดในตาราง ${fmt(ks)}`);
      const notYet = ks.filter((k) => !(KINDS_A as readonly string[]).includes(k));
      eq(notYet.length, 11, "11 ชนิด");
      for (const k of notYet) { const f = asRec(fields[k]) ?? {}; ok(String(f.labelTh).includes("(ยังไม่เปิดใช้)") && String(f.shortTh ?? f.labelTh).includes("(ยังไม่เปิดใช้)"), `${k}: ${fmt([f.labelTh, f.shortTh])}`); }
      for (const k of KINDS_A) { const f = asRec(fields[k]) ?? {}; ok(f.labelTh && !String(f.labelTh).includes("ยังไม่เปิดใช้") && !String(f.shortTh ?? "").includes("ยังไม่เปิดใช้"), `${k} ต้องไม่มีป้าย: ${fmt([f.labelTh, f.shortTh])}`); }
      const en = asRec(asRec(asRec(JSON.parse(read(MSG_EN) || "{}"))?.settings)?.msgPreview) ?? {}; ok(String(en.notYet ?? "").includes("(not available yet)"), `en ${fmt(en.notYet)}`);
      ok(/data-testid="trips-settings-msg-notyet"/.test(read(TSCREEN)), "[code] testid");
    });
  });

  // ── V-4 + Y-3: หน่วย uQ ที่มี OA ของตัวเอง (connQ · token แยก) ──
  await group("V4", "มติ V4 (โควตา OA ต่อหน่วย) + ผู้ติดต่อบน OA ของหน่วยอื่น", () => needFeature() ?? needJob(), async () => {
    const uQ = rid("uq"); const KQ: string[] = []; let connQ = "", tokQ = "", tokA = "";
    try {
      await insertRow("BusinessUnit", { id: uQ, tenantId: tA, type: "TRIPS", status: "ACTIVE", name: "หน่วยกระบี่", slug: `${SLUG}q-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
      tokQ = `${TOKEN_PREFIX}Q${hex(6)}`; tokA = await tokOf(conn);
      connQ = (await prisma.chatChannelConnection.create({ data: { tenantId: tA, systemId: sysChat, type: "LINE", displayName: `qc-t18-q-${STAMP}`, externalAccountId: `qc-t18-q-${STAMP}`, credentials: { channelAccessToken: tokQ, channelSecret: `qct18secQ${hex(6)}` }, meta: { basicId: "@qct18q" } } })).id;
      await setV([{ key: "messaging.lineConnectionId", scope: "UNIT", scopeId: uQ, value: connQ }, { key: "messaging.quietHours", scope: "UNIT", scopeId: uQ, value: { start: "21:00", end: "08:00" } }, { key: "messaging.channelOrder", scope: "UNIT", scopeId: uQ, value: ["LINE", "WEB_LINK"] }]);
      await contact("CQ", PTY.P1, "th", {}, tA, connQ); // P1 มีผู้ติดต่อบน OA ของ uQ (P2 ไม่มี — ใช้ใน Y-3)
      await mkProd("Q", uQ, tA, { th: "ทริปกระบี่", en: "Krabi trip" }); await mkDep("DQ", "Q", tA, BKK(D1, "08:00"), D1);
      for (let i = 1; i <= 3; i++) KQ.push(await book(`KQ${i}`, "Q", "DQ", { name: `คุณP1ทดสอบ${STAMP}`, partyId: PTY.P1 }));
      await pool.query(`UPDATE "TripBooking" SET "createdAt" = $2 WHERE id = ANY($1::text[])`, [KQ, new Date(NOW0.getTime() - 20 * HOUR)]);
      for (const b of [...KQ, BK.K1]) await setEvtCreatedAt(`trips.booking.confirmed:${b}`, new Date(NOW0.getTime() - 2 * HOUR));
      ok(tokA.startsWith(TOKEN_PREFIX) && tokQ !== tokA, "token ของ OA สองตัว");
      const seedFailed = async () => { for (const b of KQ) await seedLog(uQ, keyOf("confirmation", { bookingId: b }), "confirmation", "FAILED", new Date(NOW0.getTime() - 61 * MIN)); await seedLog(uA, keyOf("confirmation", { bookingId: BK.K1 }), "confirmation", "FAILED", new Date(NOW0.getTime() - 61 * MIN)); };

      await st("V-4", "[job] มติ V4: OA ของ uQ ตอบโควตาเต็ม ⇒ คำขอ LINE ของ uQ ≤ 1 ต่อรอบงาน ทั้ง (ก) 17:00 เตือน 3 + ลองซ้ำ 3 ในรอบเดียว (ข) 10:00 ลองซ้ำ 3 · แถว QUOTA 1 ที่เหลือไม่ถูกแตะ · หน่วย uA ร้านเดียวกันยังส่งได้", async () => {
        await enableKinds(uQ, { confirmation: true, reminder1Day: true }); await enableKinds(uA, { confirmation: true, reminder1Day: true });
        FAKE_QUOTA.add(tokQ);
        try {
          await resetLog(); await seedFailed();
          let m = mark(); await runJob(BKK("2027-03-01", "17:00"));
          let p = pushesSince(m);
          eq(p.filter((x) => x.token === tokQ).length, 1, "(ก) คำขอ LINE ของ uQ (ตัวควบคุมล่าง: ต้องลองจริง 1)");
          ok(p.some((x) => x.token === tokA && x.status === 200), "(ก) ตัวควบคุม: uA ร้านเดียวกันยังส่งได้");
          const qRows = (await logRows()).filter((r) => KQ.some((b) => r.dedupeKey.includes(String(ncFn("keyId")!(b)))));
          eq(qRows.filter((r) => r.status === "QUOTA").length, 1, `(ก) แถว QUOTA ของ uQ ${fmt(qRows.map((r) => r.status))}`);
          await resetLog(); await seedFailed();
          m = mark(); await runJob(NOW0);
          p = pushesSince(m);
          eq(p.filter((x) => x.token === tokQ).length, 1, "(ข) คำขอ LINE ของ uQ ในรอบลองซ้ำ");
          ok(p.some((x) => x.token === tokA && x.status === 200), "(ข) ตัวควบคุม: uA ลองซ้ำ K1 ส่งได้");
          const qr = (await logRows()).filter((r) => KQ.some((b) => r.dedupeKey === keyOf("confirmation", { bookingId: b })));
          eq(qr.map((r) => r.status).sort(), ["FAILED", "FAILED", "QUOTA"], "(ข) สถานะแถวของ uQ");
        } finally { FAKE_QUOTA.clear(); }
      });

      await st("Y-3", "[service] ผู้ตรวจโค้ด: P2 มีผู้ติดต่อ LINE เฉพาะบน OA ของ uA · การจองหน้าร้านของ P2 บน uQ ⇒ NO_CHANNEL ไม่มี push · ตัวควบคุม: P1 (มีผู้ติดต่อบน OA ของ uQ) ⇒ SENT ด้วย token ของ uQ", async () => {
        await resetLog(); await enableKinds(uQ, { confirmation: true });
        const kp2 = await book("KQP2", "Q", "DQ", { name: `คุณP2ทดสอบ${STAMP}`, partyId: PTY.P2 });
        let m = mark(); const r = await notify(kp2, "confirmation", NOW0, {}, uQ); eq(r.status, "NO_CHANNEL", fmt(r)); eq(pushesSince(m).length, 0, "push");
        m = mark(); const c = await notify(KQ[0], "confirmation", NOW0, {}, uQ); eq(c.status, "SENT", fmt(c)); eq(pushesSince(m).map((x) => x.token), [tokQ], "ตัวควบคุม: ส่งผ่าน OA ของ uQ");
      });
    } finally { FAKE_QUOTA.clear(); await resetLog().catch(() => undefined); }
  });

  await group("Y", "ข้อเพิ่มจากผู้ตรวจโค้ด", () => needFeature() ?? needJob(), async () => {
    await st("Y-1", "[job+service] รอบที่ร้านยกเลิกผ่าน cancelDepartureWithBookings จริง ⇒ การจองบนรอบนั้นไม่ได้เตือนก่อนเดินทาง (งาน 17:00) และไม่ได้เตือนงวด · ตัวควบคุม: ก่อนยกเลิกเตือนงวดส่งได้ · K1 (รอบเปิด) ได้เตือนในรอบงานเดียวกัน", async () => {
      await resetLog(); await enableKinds(uA, { reminder1Day: true, paymentDue: true });
      const dep = await mkDep("DC", "R", tA, BKK(D1, "13:00"), D1); // เวลาต่างจาก D1 (unique productId+optionId+startsAt)
      const kc = await book("KC1", "R", "DC", { name: `คุณP1ทดสอบ${STAMP}`, partyId: PTY.P1 });
      await pool.query(`UPDATE "TripBooking" SET "createdAt" = $2 WHERE id = $1`, [kc, new Date(NOW0.getTime() - 20 * HOUR)]);
      const due = await insertRow("TripPaymentDue", { id: rid("due"), tenantId: tA, unitId: uA, bookingId: kc, seq: 94, kind: "BALANCE", dueAt: BKK("2027-03-01", "20:00"), amountSatang: 100_000, vatableSatang: 0, passThroughSatang: 0, paidSatang: 40_000, status: "PARTLY_PAID", updatedAt: new Date() });
      let m = mark(); const pre = await notify(kc, "paymentDue", NOW0, { dueId: due, eventId: "cmqcycpre" }); eq(pre.status, "SENT", `ตัวควบคุม: ก่อนยกเลิก ${fmt(pre)}`);
      const ver = Number((await q<{ v: number }>(`SELECT version AS v FROM "TripDeparture" WHERE id = $1`, [dep]))[0]?.v ?? 0);
      const c = await call(TRI, "cancelDepartureWithBookings", { tenantId: tA, actorUserId: ownerUser }, { unitId: uA, departureId: dep, expectedVersion: ver, kind: "EXTERNAL", reason: "คลื่นลมแรง ประกาศเตือนภัย", confirmBookings: 1, idempotencyKey: `cd${hex(6)}` }, { now: NOW0 });
      ok(c.ok === true, `ยกเลิกรอบ: ${fmt(c)}`); eq((await q<{ s: string }>(`SELECT status AS s FROM "TripDeparture" WHERE id = $1`, [dep]))[0]?.s, "CANCELLED", "สถานะรอบ");
      m = mark(); const post = await notify(kc, "paymentDue", BKK("2027-03-01", "12:00"), { dueId: due, eventId: "cmqcycpost" });
      ok(!["SENT", "SENDING", "SKIPPED_QUIET", "FAILED"].includes(String(post.status)), `เตือนงวดหลังยกเลิกรอบ: ${fmt(post)}`); eq(pushesSince(m).length, 0, "push เตือนงวด");
      await runJob(BKK("2027-03-01", "17:00"));
      const rows = await tripRows();
      eq(rows.filter((r) => r.messageKey === "reminder1Day" && r.dedupeKey.includes(String(ncFn("keyId")!(kc)))).length, 0, "แถวเตือนของการจองบนรอบที่ยกเลิก");
      ok(rows.some((r) => r.dedupeKey === keyOf("reminder1Day", { bookingId: BK.K1, departureId: DEP.D1, travelDate: D1 }) && r.status === "SENT"), "ตัวควบคุม: K1 ได้เตือนในรอบงานเดียวกัน");
    });

    await st("Y-2", "[service] ผู้ตรวจโค้ด: ChatLinkCode ของร้าน B ที่ refId = การจองเว็บของร้าน A (KW) ⇒ NO_RECIPIENT ไม่มี push · ตัวควบคุม: รหัสผูกของร้าน A (ผู้ติดต่อ CX) ⇒ SENT", async () => {
      await resetLog(); await enableKinds(uA, { confirmation: true });
      const sysB = (await prisma.appSystem.findFirst({ where: { tenantId: tB, type: "CHAT" }, select: { id: true } }))?.id; ok(sysB, "ระบบแชทร้าน B");
      const ccB = (await prisma.chatContact.create({ data: { tenantId: tB, systemId: sysB, channel: "LINE", channelConnectionId: connB, externalUserId: `Uqct18YB${hex(8)}`, partyId: null, lang: "th" } })).id;
      await insertRow("ChatLinkCode", { id: rid("lc"), tenantId: tB, connectionId: connB, purpose: "TRIP_BOOKING", refId: BK.KW, codeHash: hex(16), codeLast4: "0000", expiresAt: new Date(NOW0.getTime() + 24 * HOUR), usedAt: new Date(NOW0.getTime() - HOUR), usedByChatContactId: ccB, createdAt: new Date() });
      try {
        let m = mark(); const r = await notify(BK.KW, "confirmation", NOW0); eq(r.status, "NO_RECIPIENT", fmt(r)); eq(pushesSince(m).length, 0, "push");
        await linkCode(BK.KW, CC.CX);
        m = mark(); const c = await notify(BK.KW, "confirmation", NOW0); eq(c.status, "SENT", `ตัวควบคุม: ${fmt(c)}`);
        const ext = (await prisma.chatContact.findFirst({ where: { id: CC.CX }, select: { externalUserId: true } }))?.externalUserId; eq(pushesSince(m).map((x) => x.json?.to), [ext], "ผู้รับ");
      } finally { await pool.query(`DELETE FROM "ChatLinkCode" WHERE "refId" = $1 AND "tenantId" = ANY($2::text[])`, [BK.KW, [tA, tB]]); }
    });
    // ผู้ตรวจโค้ด "ผู้รับ lang = en กับแม่แบบ en ว่าง ⇒ ข้อความไทย" ครอบแล้วโดย GW-3 (ประตูจริง ผู้ติดต่อ C2 en + แม่แบบ en ว่าง ⇒ ข้อความไทย + ตัวแปรไทย) — ไม่ซ้ำ
  });

  // ═══════════════ ปิดท้าย ═══════════════
  await st("PC-8", "[service] ไม่มีคำขอใดออกนอกเครื่องตลอดการรัน (BLOCKED ว่าง) · ทุก push ไปที่ตัวจำลองด้วย token ของข้อสอบ", () => {
    eq(BLOCKED, [], "คำขอออกนอก"); ok(FAKE.filter((x) => x.path === "/v2/bot/message/push").every((x) => x.token.startsWith(TOKEN_PREFIX)), "token");
  });
  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const left = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]); console.log(`  ฟิกซ์เจอร์ค้างหลังลบ: ${left[0]?.n ?? "?"} ร้าน`); } catch { /* */ }
  try { const dbm = await tryImport("@/lib/core/db"); const p = asRec(dbm.mod?.prisma); const dc = p?.$disconnect; if (typeof dc === "function") await (dc as AnyFn).call(p); } catch { /* */ }
  await pool.end().catch(() => undefined);
  try { await qcPrisma.$disconnect(); } catch { /* */ }
  globalThis.fetch = REAL_FETCH;
  for (const [k, v] of Object.entries(ENV_SAVED)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  await new Promise<void>((r) => server.close(() => r()));
}

const failed = cks.filter((c) => c.res === "FAIL"), skipped = cks.filter((c) => c.res === "SKIP");
const passed = cks.length - failed.length - skipped.length;
const groupsOut: Record<string, string> = {};
for (const c of cks) { const g = c.id.replace(/-(\d+|X)$/, ""); const [p0, t0] = (groupsOut[g] ?? "0/0").split("/").map(Number); groupsOut[g] = `${(p0 ?? 0) + (c.res === "PASS" ? 1 : 0)}/${(t0 ?? 0) + 1}`; }
const notBuilt = failed.filter((c) => /^ยังไม่สร้าง/.test(c.why)).map((c) => c.id);
const otherRed = failed.filter((c) => !notBuilt.includes(c.id)).map((c) => c.id);
console.log(`\n===== QC TRIPS T1.8a · ข้อความถึงลูกค้าทริป =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} · ข้าม ${skipped.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`แดง "ยังไม่สร้าง": ${notBuilt.join(" ") || "ไม่มี"} · แดงอื่น: ${otherRed.join(" ") || "ไม่มี"}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), notBuilt, otherRed, skipped: skipped.map((c) => c.id), groups: groupsOut })}`);
process.exit(exitCode);
