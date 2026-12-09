// QC — TRIPS T1.10a · นำเข้า Excel/CSV เข้าโมดูลทัวร์: แกนนำเข้า + ชนิด PRODUCTS (สินค้า/ตัวเลือก/ราคาปลีก) + DEPARTURES (รอบเดี่ยว)
// oracle ของผู้เขียนข้อสอบ รอบ 0 — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้เขียนข้อสอบ/ผู้คุม)
// ใบสั่ง: ledger/trips-briefs/T1.10.md (§2 แบบข้อมูล · §3 ย้อนกลับ · §4 เดาคอลัมน์ · §5 ไฟล์/PDPA/สิทธิ์ · §6 สัญญา · §7 ไฟล์ตัวอย่าง)
//   + "มติผู้คุม รอบ 1" ท้ายใบ (ชนะตัวใบ): รอบ a เท่านั้น · ไม่มีงานรายนาที (apply ทีละ ≤ 100 แถว · maxRows 500) · ไม่มีย้อนบางส่วน
//   · ย้อนชุดค้าง APPLYING เมื่อ claim หมดอายุ (M6) · externalRef + unique ข้ามชุด (M5) · ย้อนรอบแล้วเวลาเดิม ⇒ แถวผิดอ่านเข้าใจ (M4)
//   · คีย์ imp_<batchId>_<rowNo> (B4) + เรียกบริการในนามผู้เริ่มชุด · อะแดปเตอร์ไฟล์เดียว trips/import-file.ts → dorm/import-parse (M9)
//   · เพดานเซลล์ 1,000 + ล้างอักขระควบคุม · ไม่มีเงิน/การจอง (รอบ c)/เอเจนซี่ (T1.10b)/จอ (รอบ d)
//   + scratchpad/t1.10/review-brief.md (M4–M9 · m1 · ข้อตรวจที่ใบขาด ข้อ 8 9)
//
// กลุ่ม (ป้ายระดับ: [pure] [service] [code]):
//   PC ตัวควบคุม (เขียวก่อนมีงาน · "ทองไฟล์" ของตัวอ่านหอ)   MG migration §2   CF ค่าตั้ง/สิทธิ์/ทะเบียนขอบเขต   CR กติกาโค้ด
//   F อะแดปเตอร์ไฟล์ (pure)   FU ไฟล์ขาเข้าผ่านบริการ   U ตัวแปลงค่า/ตัวเดา (pure)   G เดาคอลัมน์ผ่านบริการ   PV ตรวจแห้ง
//   AP ยืนยัน/apply   DU กันซ้ำข้ามชุด   UN ย้อนกลับ   AU สิทธิ์/แยกร้าน/หน่วย   CSV ไฟล์แถวผิด   PG ลบตามกำหนด   FT fitness
//   กลุ่มที่ของยังไม่มี ⇒ แดงข้อเดียว "<กลุ่ม>-0 ยังไม่สร้าง" (notBuilt) · ข้อสอบ/ฟิกซ์เจอร์พัง ⇒ broken (PC-* · *-X · FATAL)
//
// คำแนะนำของผู้เขียนข้อสอบ (ใบไม่ตรึง ⇒ ข้อสอบตรึงค่าที่สมเหตุผลที่สุด · ผู้คุมรับ/แก้):
//   OD-1 ฟังก์ชันส่งออกผ่าน facade `@/lib/modules/trips`: uploadTripImport guessTripImport previewTripImport applyTripImport undoTripImport
//        getTripImport listTripImports tripImportIssuesCsv + purgeTripImports (งานลบตามกำหนด · เรียกตอนใช้งานในรอบ a)
//        ทุกตัว (ctx {tenantId, actorUserId}, input, opts?: { now?: Date; put?: (path,data,type)=>Promise<void>; del?: ()=>Promise<number> })
//        put/del ส่งต่อให้ uploadFile/deleteFileAsset (แบบ dorm/import.ts:1063,1085) · เวลาทุกช่องของชุดมาจาก opts.now
//   OD-2 mapping = Record<ดัชนีคอลัมน์ (สตริง "0","1",…), คีย์ช่อง | "IGNORE"> (รูปเดียวกับ ImportMapping ของหอ)
//        คีย์ช่อง PRODUCTS: productName* productType option time duration adultPrice* childPrice productCode
//        DEPARTURES: product* option date* time* capacity* minPax  (* = บังคับ · ทะเบียนใน import-fields.ts `TRIP_IMPORT_FIELDS[kind][]` {key, required, aliases})
//   OD-3 rowNo = ลำดับแถวข้อมูลเริ่ม 1 (ไม่นับหัว · ตรงการนับใน §7) · idemKey = `imp_<batchId>_<rowNo>`
//   OD-4 previewTripImport options.skipRows?: number[] ⇒ แถวนั้น action SKIPPED (ทาง "ข้าม" ของ §7 ข้อ 1)
//   OD-5 apply: done/failed = ยอดสะสมของชุด · ชุดค้าง APPLYING: idempotencyKey เดิม = ผู้ถือ claim ทำต่อได้ · คีย์อื่นระหว่าง claim มีชีวิต ⇒ BUSY
//        · claim หมดอายุ ⇒ ใครที่มีสิทธิ์ครบทำต่อได้ (เรียกบริการในนามผู้เริ่ม) · ผู้เริ่มไม่ใช่สมาชิกแล้ว ⇒ ok:false ไม่สร้างอะไร
//   OD-6 ย้อนชุดค้าง APPLYING (M6): แถวที่ยังไม่ DONE ⇒ status SKIPPED
//   OD-7 ตัวกั้น "สินค้าถูกแก้หลังนำเข้า" ห้ามเทียบ updatedAt (นาฬิกาฐาน) กับ committedAt (opts.now) ตรง ๆ — เทียบกับค่าที่จดตอนสร้าง
//   OD-8 ชนิดนอกรอบ a (BOOKINGS AGENTS AGENT_RATES PRICES SUPPLIER_COSTS) ที่ uploadTripImport ⇒ INVALID_INPUT
//   OD-9 issue ในแถว = { code, reason (ไทย), reasonEn } · รหัสที่ตรึง: CELL_TOO_LONG (หอ) · PAST_DEPARTURE (บริการรอบ) · SLOT_CANCELLED_BEFORE (M4)
//   OD-10 ตัวแปลง pure ใน import-core.ts: toArabicDigits parseTimeMin parsePaxCount parsePercentBp guessTripColumns(kind, headers)
//         อะแดปเตอร์ import-file.ts: parseTripImportFile(data, opts) (รูปผลเดียวกับ parseImportFile ของหอ · ค่าในเซลล์ล้างแล้ว) + cleanImportCell
//   OD-12 (มติผู้คุมรอบ 2) วันที่ชื่อเดือนไทย: import-core.ts `parseThaiMonthDate(s) → "YYYY-MM-DD" | null` · วัน + ชื่อเดือนย่อ/เต็ม + ปี 4 หลัก (≥ 2400 = พ.ศ.)
//         · เลขไทยได้ · ปี 2 หลัก/ไม่มีปี ⇒ null ⇒ ตรวจแห้งเป็นแถว MUST_FIX อ่านเข้าใจ · ช่องวันที่ของ DEPARTURES ลองรูปนี้ก่อน/หลัง parseThaiDate ของหอ
//   OD-11 เวลาออกในไฟล์ PRODUCTS ไม่มีที่เก็บในโมเดล (TripOption ไม่มี departTimeMin) ⇒ ข้อสอบตรวจแค่ตัวแปลง ไม่ตรวจที่เก็บ
//
// 🔴 นาฬิกา: บริการรับ opts.now = NOW0 (2026-12-08 10:00 เวลาไทย = "วันนี้" ของ §7) · เวลาหมดอายุ/ลบตามกำหนดคิดจากค่าที่อ่านจากฐาน
// 🔴 ร้านชั่วคราว slug `trips-t110a-*` (ผู้ใช้ `trips-t110a-*@qc.invalid`) ลบใน finally + กวาดค้างตอนเริ่ม
// 🔴 ไฟล์ทดสอบสร้างในหน่วยความจำ (CSV/XLSX เขียนเอง บน node:zlib แบบ qc-svc-d.4) · ที่เก็บไฟล์ = ตัวปลอมฉีดผ่าน opts.put/del · fetch ออกนอกถูกปิด
// 🔴 ฉีดล้ม: trigger ชั่วคราว `t110qc_fail_*` ผูก tenantId ร้านชั่วคราว · ถอดหลังข้อ + finally + กวาดค้างตอนเริ่ม
// 🔴 fitness: รันสำเนาโฟลเดอร์ชั่วคราว (ลิงก์ไฟล์จริง + ไฟล์ละเมิด) ใน os.tmpdir — ไม่เขียนอะไรใต้ src/
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-t1.10a.mts   (ห้าม timeout ครอบ · ห้าม kill กลางคัน)
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import * as zlib from "node:zlib";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";
import { scopeInfo } from "./trips-scope-info.mjs"; // ORACLE-EDIT (ผู้คุม · TRIPS-PROCESS-LEAN §2): ข้อขอบเขตแบบ diff = ข้อมูล ไม่ใช่ด่าน

const LABEL = "qc-trips-t1.10a";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.CI) { console.error(`🔴 ${LABEL}: ห้าม export CI (with-gate-lock ข้าม flock)`); process.exit(4); }
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
pg.defaults.parseInputDatesAsUTC = true;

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

import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
const qcPrisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
(globalThis as unknown as { prisma?: unknown }).prisma = qcPrisma;

// ═══════════════ harness (แบบ qc-trips-t1.9) ═══════════════
type Res = "PASS" | "FAIL" | "SKIP";
const cks: { id: string; res: Res; why: string }[] = [];
class AssertFail extends Error {}
const NB = "ยังไม่สร้าง (not built)";
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 280);
const fmt = (v: unknown): string => { try { return (JSON.stringify(v) ?? String(v)).slice(0, 360); } catch { return String(v); } };
const ok = (cond: unknown, why: string): void => { if (!cond) throw new AssertFail(why); };
const eq = (act: unknown, exp: unknown, what: string): void => { if (!isDeepStrictEqual(act, exp)) throw new AssertFail(`${what}: ได้ ${fmt(act)} ต้องเป็น ${fmt(exp)}`); };
const nb = (cond: unknown, what: string): void => { if (!cond) throw new AssertFail(`${NB}: ${what}`); };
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
  try { miss = need(); } catch (e) { miss = errMsg(e); }
  if (miss) { record(`${g}-0`, `${title} — ยังไม่สร้าง`, "FAIL", `${NB}: ${miss}`); return; }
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
const rid = (p: string) => `t110qc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-t110a-";
const EMAIL_PREFIX = "trips-t110a-";
const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const NOW0 = BKK("2026-12-08", "10:00");
const bkkYmd = (d: Date) => new Date(d.getTime() + 7 * HOUR).toISOString().slice(0, 10);
const ymdAdd = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const endOfBkkDay = (ymd: string) => new Date(Date.parse(`${ymd}T23:59:59.999+07:00`));
const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : d ? new Date(String(d)).toISOString() : null);
const THAI_RE = /[\u0E00-\u0E7F]/;
const FORMULA_START = /^[=+\-@＝＋－＠\t\r]/;

// ═══════════════ สเปก (ใบ §6 §8 + มติ) ═══════════════
const M = "src/lib/modules/trips/";
const IMPORT = M + "import.ts", CORE = M + "import-core.ts", FIELDS = M + "import-fields.ts", ADAPTER = M + "import-file.ts";
const IMPORT_FILES = [IMPORT, CORE, FIELDS, ADAPTER];
const SERVICES = ["uploadTripImport", "guessTripImport", "previewTripImport", "applyTripImport", "undoTripImport", "getTripImport", "listTripImports", "tripImportIssuesCsv"] as const;
const KINDS_ALL = ["PRODUCTS", "DEPARTURES", "BOOKINGS", "AGENTS", "AGENT_RATES", "PRICES", "SUPPLIER_COSTS"];
const STATUS_MIN = ["DRAFT", "APPLYING", "APPLIED", "UNDOING", "UNDONE", "PREVIEW"];
const PROD_REQ = ["adultPrice", "productName"], DEP_REQ = ["capacity", "date", "product", "time"];
const MIG_RE = /_trips_t110_import$/;
const PERM_IMPORTER: Record<string, boolean> = { "trips.import": true, "trips.product.view": true, "trips.product.edit": true, "trips.product.publish": true, "trips.price.edit": true,
  "trips.departure.view": true, "trips.departure.edit": true, "trips.departure.status": true };

// ═══════════════ ไฟล์ทดสอบ: CSV · windows-874 · UTF-16LE · XLSX (เขียนเอง · แบบ qc-svc-d.4) ═══════════════
const csvField = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v); // ดิบ — ไม่ทำให้เป็นกลาง (ไฟล์ต้องมีเซลล์อันตรายจริง)
const toCsvText = (headers: string[], rows: string[][], delim = ",") => [headers, ...rows].map((r) => r.map(csvField).join(delim)).join("\r\n") + "\r\n";
const enc = (s: string) => new Uint8Array(Buffer.from(s, "utf8"));
const csvBytes = (headers: string[], rows: string[][], bom = true) => enc((bom ? "\uFEFF" : "") + toCsvText(headers, rows));
const cp874 = (s: string) => new Uint8Array([...s].map((ch) => { const c = ch.codePointAt(0)!; if (c < 0x80) return c; if (c >= 0x0e01 && c <= 0x0e5b) return c - 0x0e00 + 0xa0; return 0x3f; }));
const utf16 = (s: string) => new Uint8Array(Buffer.from("\uFEFF" + s, "utf16le"));
const crc32 = (b: Uint8Array): number => (zlib as Any).crc32(b) >>> 0;
type ZipEntry = { name: string; data: Uint8Array; deflate?: boolean };
function zipBytes(entries: ZipEntry[]): Uint8Array {
  const parts: Buffer[] = [], central: Buffer[] = [];
  let off = 0;
  for (const e of entries) {
    const nameB = Buffer.from(e.name, "utf8"), raw = Buffer.from(e.data);
    const comp = e.deflate ? zlib.deflateRawSync(raw) : raw;
    const crc = crc32(raw);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(e.deflate ? 8 : 0, 8);
    lh.writeUInt32LE(0, 10); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nameB.length, 26); lh.writeUInt16LE(0, 28);
    parts.push(lh, nameB, comp);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(e.deflate ? 8 : 0, 10);
    ch.writeUInt32LE(0, 12); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nameB.length, 28);
    ch.writeUInt16LE(0, 30); ch.writeUInt16LE(0, 32); ch.writeUInt16LE(0, 34); ch.writeUInt16LE(0, 36); ch.writeUInt32LE(0, 38); ch.writeUInt32LE(off, 42);
    central.push(ch, nameB);
    off += lh.length + nameB.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10); eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat([...parts, cd, eocd]));
}
/** ตัวคลาย zip ของข้อสอบเอง (ตัวควบคุมของตัวเขียน) */
function unzipSelf(b: Uint8Array): Record<string, Buffer> {
  const buf = Buffer.from(b);
  const eo = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const n = buf.readUInt16LE(eo + 10), cdOff = buf.readUInt32LE(eo + 16);
  const out: Record<string, Buffer> = {};
  let p = cdOff;
  for (let i = 0; i < n; i++) {
    const method = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), el = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), lo = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nl).toString("utf8");
    const lnl = buf.readUInt16LE(lo + 26), lel = buf.readUInt16LE(lo + 28);
    const comp = buf.subarray(lo + 30 + lnl + lel, lo + 30 + lnl + lel + csize);
    const data = method === 8 ? zlib.inflateRawSync(comp) : Buffer.from(comp);
    if (crc32(data) !== crc) throw new Error(`crc ไม่ตรง ${name}`);
    out[name] = data;
    p += 46 + nl + el + cl;
  }
  return out;
}
const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const colRef = (i: number) => { let s = ""; let n = i + 1; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
type XCell = string | { n: number } | { f: string; v: string } | { inline: string };
/** XLSX: ชีตละ { name, rows (แถวแรก = หัว) } · ข้อความ → sharedStrings · เลขล้วน (ไม่มีศูนย์นำ) → ตัวเลข · {f,v} = สูตร + ค่าแคช */
function xlsxBytes(sheets: { name: string; rows: XCell[][] }[], opts: { deflate?: boolean } = {}): Uint8Array {
  const sst: string[] = [];
  const sIdx = (s: string) => { let i = sst.indexOf(s); if (i < 0) { sst.push(s); i = sst.length - 1; } return i; };
  const cellXml = (c: XCell, ref: string) => {
    if (typeof c === "object" && "n" in c) return `<c r="${ref}"><v>${c.n}</v></c>`;
    if (typeof c === "object" && "f" in c) return `<c r="${ref}"><f>${xmlEsc(c.f)}</f><v>${xmlEsc(c.v)}</v></c>`;
    if (typeof c === "object" && "inline" in c) return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEsc(c.inline)}</t></is></c>`;
    if (c === "") return "";
    if (/^(0|[1-9]\d*)(\.\d+)?$/.test(c)) return `<c r="${ref}"><v>${Number(c)}</v></c>`;
    return `<c r="${ref}" t="s"><v>${sIdx(c)}</v></c>`;
  };
  const sheetXml = (rows: XCell[][]) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows
    .map((r, ri) => `<row r="${ri + 1}">${r.map((c, ci) => cellXml(c, `${colRef(ci)}${ri + 1}`)).join("")}</row>`).join("")}</sheetData></worksheet>`;
  const sheetsXml = sheets.map((s) => sheetXml(s.rows));
  const entries: ZipEntry[] = [
    { name: "[Content_Types].xml", data: enc(`<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>`) },
    { name: "_rels/.rels", data: enc(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`) },
    { name: "xl/workbook.xml", data: enc(`<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xmlEsc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`) },
    { name: "xl/_rels/workbook.xml.rels", data: enc(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`) },
    ...sheetsXml.map((x, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: enc(x), deflate: !!opts.deflate })),
  ];
  entries.push({ name: "xl/sharedStrings.xml", data: enc(`<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sst.length}" uniqueCount="${sst.length}">${sst.map((s) => `<si><t xml:space="preserve">${xmlEsc(s)}</t></si>`).join("")}</sst>`), deflate: !!opts.deflate });
  return zipBytes(entries);
}
/** ตัวแยก CSV ของข้อสอบเอง (อ่านไฟล์แถวผิดที่ระบบส่งออก) */
function parseCsvSelf(text: string): string[][] {
  const s = text.replace(/^\uFEFF/, ""); const out: string[][] = []; let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; continue; }
    if (c === '"') q = true; else if (c === ",") { row.push(cell); cell = ""; } else if (c === "\n" || c === "\r") { if (c === "\r" && s[i + 1] === "\n") i++; row.push(cell); out.push(row); row = []; cell = ""; } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); out.push(row); }
  return out.filter((r) => r.some((x) => x !== ""));
}

// ── ไฟล์ตัวอย่างของใบ §7 (ข้อ 1 สินค้า · ข้อ 2 รอบ) ──
const P7_H = ["ชื่อทัวร์", "ตัวเลือก", "เวลาออก", "ระยะเวลา", "ผู้ใหญ่", "เด็ก"];
const P7_R = [["เกาะพีพี", "เต็มวัน", "08.30", "8 ชม.", "฿2,500.00", "๑๘๐๐"], ["เกาะพีพี", "ครึ่งวัน", "13:00", "4:00", "1500", ""], ['=HYPERLINK("x")', "เต็มวัน", "8:00", "8", "abc", ""]];
const P7 = csvBytes(P7_H, P7_R);
const P7_CLEAN = csvBytes(P7_H, P7_R.slice(0, 2));
const D7_H = ["สินค้า", "ตัวเลือก", "วันเดินทาง", "เวลา", "ที่นั่ง", "ขั้นต่ำ"];
const D7_R: XCell[][] = [
  ["เกาะพีพี", "เต็มวัน", "15/01/2570", "08:30", { f: "20*2", v: "40" }, "10"], // 1 CREATE (ที่นั่งเป็นสูตร ⇒ ค่าแคช 40)
  ["เกาะพีพี", "เต็มวัน", "15/1/70", { inline: "8.30" }, "40", ""], //               2 SKIP_EXISTS (ซ้ำในไฟล์)
  ["เกาะพีพี", "เต็มวัน", "31/02/2570", "08:30", "40", ""], //                       3 MUST_FIX วันไม่มีจริง
  ["เกาะพีพี", "เต็มวัน", "10/12/2569", "08:30", "40", ""], //                       4 CREATE (หลังวันนี้ 8 ธ.ค.)
  ["เกาะพีพี", "เต็มวัน", "16/01/2570", "08:30", "40", "50"], //                     5 MUST_FIX ขั้นต่ำ > ที่นั่ง
  ["เกาะพีพี", "เต็มวัน", "01/12/2569", "08:30", "40", ""], //                       6 MUST_FIX ผ่านไปแล้ว (PAST_DEPARTURE)
  ["เกาะพีพี", "เต็มวัน", "15/01/2573", "08:30", "40", ""], //                       7 MUST_FIX เกินขอบฟ้า 730 วัน
  ["เกาะสิมิลัน", "เต็มวัน", "20/01/2570", "08:30", "40", ""], //                    8 MUST_FIX ไม่มีสินค้า
];
const D7 = xlsxBytes([{ name: "รอบ", rows: [D7_H, ...D7_R] }, { name: "หมายเหตุ", rows: [["ข้อความ"], ["ไฟล์จากร้านเดิม"]] }]);
const D7_CLEAN_R = [D7_R[0], D7_R[1], D7_R[3]];
const D7_CLEAN = xlsxBytes([{ name: "รอบ", rows: [D7_H, ...D7_CLEAN_R] }]);
const S0115 = "2027-01-15T01:30:00.000Z", S1210 = "2026-12-10T01:30:00.000Z";
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
/** รอบ n แถว วันเดียว เวลาห่าง 5 นาทีจาก 06:00 */
const depRows = (n: number, ymdBE = "01/02/2570", cap = "20") => Array.from({ length: n }, (_, i) => ["เกาะพีพี", "เต็มวัน", ymdBE, hhmm(360 + 5 * i), cap, ""]);
const BOMB = (() => zipBytes([
  { name: "[Content_Types].xml", data: enc("<Types/>") },
  { name: "xl/workbook.xml", data: enc(`<workbook xmlns:r="r"><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>`) },
  { name: "xl/_rels/workbook.xml.rels", data: enc(`<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>`) },
  { name: "xl/worksheets/sheet1.xml", data: new Uint8Array(Buffer.alloc(40_000_000, 0x41)), deflate: true },
]))();
const ZIP600 = zipBytes([
  { name: "xl/workbook.xml", data: enc(`<workbook xmlns:r="r"><sheets><sheet name="S" sheetId="1" r:id="rId1"/></sheets></workbook>`) },
  { name: "xl/_rels/workbook.xml.rels", data: enc(`<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>`) },
  { name: "xl/worksheets/sheet1.xml", data: enc(`<worksheet><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>ชื่อทัวร์</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>x</t></is></c></row></sheetData></worksheet>`) },
  ...Array.from({ length: 598 }, (_, i) => ({ name: `xl/media/p${i}.xml`, data: enc("<x/>") })),
]);
const OLE = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0, 0, 0, 0, 0]);
const PDF = enc("%PDF-1.4\n%\u00e2\u00e3\n1 0 obj\n");
/** อักขระควบคุม/สลับทิศ/ความกว้างศูนย์ตามมติ M9 (ไม่รวม \t \n) */
const CTRL = ["\u0000", "\u0007", "\u000B", "\u001F", "\u007F", "\u0085", "\u009F", "\u202A", "\u202E", "\u2066", "\u2069", "\u200B", "\u200F"];
const CTRL_RE = /[\u0000-\u0008\u000B-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069\u200B-\u200F]/;

// ═══════════════ pg + ร้านชั่วคราว ═══════════════
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, params: unknown[] = []) => {
  for (let i = 0; ; i++) {
    try { return (await pool.query<T>(sql, params)).rows; } catch (e) { if (i < 2 && /P1001|ECONNRESET|terminat|timeout/i.test(errMsg(e))) { await new Promise((r) => setTimeout(r, 1500)); continue; } throw e; }
  }
};
type ColRow = { column_name: string; data_type: string; udt_name: string; is_nullable: string; column_default: string | null };
const cols = async (t: string) => q<ColRow>(`SELECT column_name, data_type, udt_name, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [t]);
const colCache = new Map<string, ColRow[]>();
const colsC = async (t: string) => { if (!colCache.has(t)) colCache.set(t, await cols(t)); return colCache.get(t) ?? []; };
async function insertRow(table: string, vals: Rec): Promise<string> {
  const c0 = await colsC(table); if (!c0.length) throw new AssertFail(`ยังไม่มีตาราง ${table}`);
  const v: Rec = { ...vals }; const names = new Set(c0.map((c) => c.column_name));
  for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of c0) {
    if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue;
    const t = c.data_type;
    if (c.column_name === "id") { v.id = rid("id"); continue; }
    if (c.column_name === "updatedAt" || c.column_name === "createdAt") { v[c.column_name] = new Date(); continue; }
    if (t === "text" || t.startsWith("character")) { v[c.column_name] = `qc${hex(4)}`; continue; }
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
/** ลายนิ้วมือทุกตารางที่มี tenantId (จำนวนแถว + updatedAt ล่าสุด) + ตัวนับรอบ — เทียบก่อน/หลัง */
async function fingerprint(tids: string[]): Promise<Record<string, string>> {
  if (!TENANT_TABLES.length) await loadTenantTables();
  const parts = TENANT_TABLES.map((x) => `SELECT '${x.t}' AS t, count(*)::text || '|' || coalesce(${x.upd ? `max("updatedAt")::text` : "''"}, '') AS v FROM "${x.t}" WHERE "tenantId" = ANY($1::text[])`);
  const out: Record<string, string> = {};
  for (let i = 0; i < parts.length; i += 60) for (const r of await q<{ t: string; v: string }>(parts.slice(i, i + 60).join(" UNION ALL "), [tids])) out[r.t] = r.v;
  const dep = await q<{ v: string }>(`SELECT coalesce(sum(sold)::text, '') || '|' || coalesce(sum(held)::text, '') || '|' || coalesce(string_agg(status, ',' ORDER BY id), '') AS v FROM "TripDeparture" WHERE "tenantId" = ANY($1::text[])`, [tids]);
  out["#departures"] = dep[0]?.v ?? "";
  return out;
}
const fpDiff = (a: Record<string, string>, b: Record<string, string>) => Object.keys({ ...a, ...b }).filter((k) => a[k] !== b[k]).map((k) => `${k}: ${a[k]} → ${b[k]}`);
const fpTables = (d: string[]) => [...new Set(d.map((x) => x.split(":")[0]))].sort();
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
/** trigger ฉีดล้มชั่วคราว: BEFORE <ops> ON <table> เมื่อ tenantId ตรงร้านชั่วคราว ∧ เงื่อนไข */
const INJECTED = new Set<string>();
async function inject(table: string, tenant: string, cond = "TRUE", ops = "INSERT OR UPDATE"): Promise<() => Promise<void>> {
  ok(/^t110qc[a-z0-9]+$/.test(tenant), "ฉีดล้มได้เฉพาะร้านชั่วคราว");
  const fn = `t110qc_fail_${table.toLowerCase()}`;
  await pool.query(`CREATE OR REPLACE FUNCTION ${fn}() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN IF NEW."tenantId" = '${tenant}' AND (${cond}) THEN RAISE EXCEPTION 't110qc injected failure'; END IF; RETURN NEW; END $f$`);
  await pool.query(`DROP TRIGGER IF EXISTS ${fn} ON "${table}"`);
  await pool.query(`CREATE TRIGGER ${fn} BEFORE ${ops} ON "${table}" FOR EACH ROW EXECUTE FUNCTION ${fn}()`);
  INJECTED.add(`${table}|${fn}`);
  return async () => { await pool.query(`DROP TRIGGER IF EXISTS ${fn} ON "${table}"`); await pool.query(`DROP FUNCTION IF EXISTS ${fn}()`); INJECTED.delete(`${table}|${fn}`); };
}
async function sweepTriggers() {
  for (const r of await q<{ tg: string; tb: string }>(`SELECT t.tgname AS tg, c.relname AS tb FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid WHERE t.tgname LIKE 't110qc_fail_%' AND NOT t.tgisinternal`)) await pool.query(`DROP TRIGGER IF EXISTS ${r.tg} ON "${r.tb}"`);
  for (const r of await q<{ f: string }>(`SELECT proname AS f FROM pg_proc WHERE proname LIKE 't110qc_fail_%'`)) await pool.query(`DROP FUNCTION IF EXISTS ${r.f}()`);
}

// ═══════════════ fitness ในสำเนาชั่วคราว ═══════════════
const TMP_DIRS: string[] = [];
/** สร้างรากสำเนา: ลิงก์ทุกอย่างของ ROOT · เปิดโฟลเดอร์บนเส้นทางของไฟล์ที่เพิ่ม/แทน · คัดลอก scripts/fitness.mts (ROOT ของมัน = สำเนา) */
function mirrorRoot(files: Record<string, string>): string {
  const tmp = mkdtempSync(join(tmpdir(), "t110qc-fit-")); TMP_DIRS.push(tmp);
  const open = new Set<string>(["scripts"]);
  for (const f of Object.keys(files)) { const parts = f.split("/"); for (let i = 1; i < parts.length; i++) open.add(parts.slice(0, i).join("/")); }
  const walk = (rel: string) => {
    mkdirSync(join(tmp, rel), { recursive: true });
    for (const e of readdirSync(join(ROOT, rel))) {
      const r = rel ? `${rel}/${e}` : e;
      if (open.has(r)) walk(r);
      else if (r in files) writeFileSync(join(tmp, r), files[r]);
      else if (r === "scripts/fitness.mts") copyFileSync(join(ROOT, r), join(tmp, r));
      else symlinkSync(join(ROOT, r), join(tmp, r));
    }
  };
  walk("");
  for (const [f, c] of Object.entries(files)) if (!existsSync(join(tmp, f))) writeFileSync(join(tmp, f), c);
  return tmp;
}
function runFitness(root: string): string {
  try { return execFileSync("pnpm", ["exec", "tsx", join(root, "scripts/fitness.mts")], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 300_000, maxBuffer: 64 * 1024 * 1024 }); }
  catch (e) { const x = e as { stdout?: string; stderr?: string }; return `${x.stdout ?? ""}\n${x.stderr ?? ""}`; }
}
const fitLines = (out: string, pat: RegExp) => out.split("\n").filter((l) => /\[[A-Z0-9.]+\]/.test(l) && pat.test(l));
const VIOL = `import { parseImportFile } from "@/lib/modules/dorm/import-parse";\nexport const t110qcViolator = parseImportFile;\n`;

const tenantIds: string[] = [];
let exitCode = 1;

try {
  try { await sweepTriggers(); const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id); if (stale.length) await cleanupTenants(stale); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const TRI = await tryImport("@/lib/modules/trips");
  const IMP = existsSync(join(ROOT, IMPORT)) ? await tryImport("@/lib/modules/trips/import") : { mod: null, err: "ไม่มีไฟล์ import.ts" };
  const ICORE = existsSync(join(ROOT, CORE)) ? await tryImport("@/lib/modules/trips/import-core") : { mod: null, err: "ไม่มีไฟล์ import-core.ts" };
  const IFLD = existsSync(join(ROOT, FIELDS)) ? await tryImport("@/lib/modules/trips/import-fields") : { mod: null, err: "ไม่มีไฟล์ import-fields.ts" };
  const IFILE = existsSync(join(ROOT, ADAPTER)) ? await tryImport("@/lib/modules/trips/import-file") : { mod: null, err: "ไม่มีไฟล์ import-file.ts" };
  const DPARSE = await tryImport("@/lib/modules/dorm/import-parse");
  const SETI = await tryImport("@/lib/core/settings");
  const fnOf = (m: { mod: Rec | null }, n: string): AnyFn | null => (typeof m.mod?.[n] === "function" ? (m.mod[n] as AnyFn) : null);
  const needSvc = (...ns: string[]) => () => {
    const miss = ns.filter((n) => !fnOf(TRI, n));
    if (!miss.length) return null;
    const inImp = miss.filter((n) => fnOf(IMP, n));
    return `facade trips ไม่มี ${miss.join(", ")}${inImp.length ? ` (มีใน import.ts แต่ไม่ส่งออกผ่าน index.ts: ${inImp.join(", ")})` : ""}`;
  };
  const needMod = (m: { mod: Rec | null; err: string }, file: string, ...ns: string[]) => () => (!m.mod ? `${file} (${m.err.slice(0, 100)})` : ns.filter((n) => !fnOf(m, n)).length ? `ไม่มี ${ns.filter((n) => !fnOf(m, n)).join(", ")} ใน ${file}` : null);
  const PUTS: { path: string; bytes: number; type: string }[] = [];
  const putRec = async (path: string, data: Uint8Array, contentType: string) => { PUTS.push({ path, bytes: data?.length ?? -1, type: contentType }); };
  const delRec = async () => 200;
  /** เรียกบริการนำเข้าผ่าน facade — ไม่มี ⇒ แดงแบบ notBuilt · throw ⇒ { ok: "THROW" } (สัญญา: ไม่ throw ออก facade) */
  const svc = async (n: string, ctx: Rec, input: Rec, opts: Rec = { now: NOW0 }): Promise<Rec> => {
    const f = fnOf(TRI, n); if (!f) throw new AssertFail(`${NB}: facade ไม่มี ${n}`);
    try { const r = await f(ctx, input, opts); return asRec(r) ?? (typeof r === "string" ? { ok: true, csv: r } : Array.isArray(r) ? { ok: true, items: r } : { ok: "NONE", r }); } catch (e) { return { ok: "THROW", e: errMsg(e) }; }
  };
  const ext = async (n: string, ...a: unknown[]): Promise<Rec> => {
    const f = fnOf(TRI, n); if (!f) throw new AssertFail(`ไม่มี ${n} ใน facade trips (${TRI.err.slice(0, 80)})`);
    try { return asRec(await f(...a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; }
  };
  const codeOf = (r: Rec | null | undefined) => (r?.ok === true ? "OK" : r?.ok === false ? String(r.code) : `?${fmt(r).slice(0, 80)}`);
  const okR = (r: Rec, what: string) => ok(r.ok === true, `${what}: ${fmt(r)}`);
  const codeR = (r: Rec, code: string | string[], what: string) => { const cs = Array.isArray(code) ? code : [code]; ok(r.ok === false && cs.includes(String(r.code)), `${what}: ต้อง ${cs.join("|")} ได้ ${fmt(r)}`); };
  const reasonsOk = (r: Rec, what: string) => ok(typeof r.reason === "string" && THAI_RE.test(r.reason as string) && typeof r.reasonEn === "string" && (r.reasonEn as string).trim().length > 0, `${what}: ต้องมี reason ไทย + reasonEn ได้ ${fmt(r)}`);
  const pvRows = (r: Rec) => asArr(r.rows);
  const rowOf = (r: Rec, n: number) => pvRows(r).find((x) => Number(x.rowNo) === n) ?? null;
  const issuesOf = (x: Rec | null) => asArr(x?.issues);
  const issueCodes = (x: Rec | null) => issuesOf(x).map((i) => String(i.code));

  // ═══════════════ ฟิกซ์เจอร์ ═══════════════
  const tA = rid("ta"), tB = rid("tb");
  const U: Record<string, string> = {};
  const USR: Record<string, string> = {};
  const PP: Record<string, { pid: string; oid: string }> = {};
  let setupErr = "";
  const actorOf = (role: string, userId: string) => ({ role, unitAccess: ["*"], permissions: {}, userId });
  const setRaw = async (tenant: string, key: string, scopeId: string, value: unknown, scope = "UNIT") => {
    await pool.query(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = $2 AND scope = $3 AND "scopeId" = $4`, [tenant, key, scope, scopeId]);
    await insertRow("SettingValue", { id: rid("sv"), tenantId: tenant, key, scope, scopeId, value: JSON.stringify(value), effectiveFrom: new Date("1970-01-01T00:00:00Z"), updatedAt: new Date() });
  };
  const unsetRaw = (tenant: string, key: string, scopeId: string) => pool.query(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = $2 AND "scopeId" = $3`, [tenant, key, scopeId]);
  const mkUser = async (tenant: string, key: string, role: string, perms: Record<string, boolean> = {}) => {
    const u = rid(`u${key}`);
    await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${key}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${key}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify(perms), acceptedAt: new Date(), invitedAt: new Date(), updatedAt: new Date() });
    USR[key] = u; return u;
  };
  const mkUnit = async (tenant: string, key: string, name: string, type = "TRIPS") => {
    const id = rid(`n${key}`);
    await insertRow("BusinessUnit", { id, tenantId: tenant, type, status: "ACTIVE", name, slug: `${SLUG}${key.toLowerCase()}-${STAMP}`, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    U[key] = id; return id;
  };
  const C = (user: string, tenant = tA) => ({ tenantId: tenant, actorUserId: USR[user] });
  /** สินค้าตั้งต้น "เกาะพีพี" + ตัวเลือก "เต็มวัน" 480 นาที ผ่านบริการเดิม (ไม่เขียนตารางตรง) */
  const mkPhiPhi = async (unitKey: string) => {
    const cp = await ext("createProduct", C("owner"), { unitId: U[unitKey], productType: "TOUR", slug: `t110qc-pp-${unitKey}-${STAMP}`.toLowerCase(), title: { th: "เกาะพีพี", en: "Phi Phi" } });
    const pid = String(cp.id ?? asRec(cp.value)?.id ?? ""); ok(cp.ok === true && pid, `createProduct ${unitKey}: ${fmt(cp)}`);
    const co = await ext("createOption", C("owner"), { unitId: U[unitKey], productId: pid, name: { th: "เต็มวัน", en: "Full day" }, durationMin: 480 });
    const oid = String(co.id ?? asRec(co.value)?.id ?? ""); ok(co.ok === true && oid, `createOption ${unitKey}: ${fmt(co)}`);
    PP[unitKey] = { pid, oid }; return PP[unitKey];
  };
  const UNIT_KEYS = ["pc", "pm", "pu", "pb", "pe", "pdep", "pdu", "pdto", "pctl", "ppg", "pfmt", "dm", "da", "dc", "dk", "ds", "df", "dx", "dg", "du", "dbk", "dexp", "duc", "dfmt", "dmax", "dpv", "fu", "au", "au2",
    // ORACLE-EDIT T1.10a รอบตรวจซ้ำ (ผู้เขียนข้อสอบ · คำสั่งผู้คุม): หน่วยของกลุ่ม RV
    "rv1", "rvu", "rvad", "rvp", "rvo", "rvo2", "r500", "rvcol", "rvdup", "rvov",
    "tx1", "tx2", "tx3", "tx4", "tx5", "tx6", "tx7", "tx8"]; // ORACLE-EDIT รอบตรวจซ้ำ (มติรอบ 3): หน่วยของ T-1…T-8
  const DEP_UNITS = ["pc", "dm", "da", "dc", "dk", "ds", "df", "dx", "dg", "du", "dbk", "dexp", "duc", "dfmt", "dpv", "au", "rv1", "rvu", "rvad", "rvp", "r500", "rvcol", "rvdup", "rvov", "tx2", "tx5"];
  try {
    await loadTenantTables();
    await insertRow("Tenant", { id: tA, name: "ร้านทัวร์นำเข้า T110", slug: `${SLUG}${STAMP}-a`, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(tA);
    await insertRow("Tenant", { id: tB, name: "ร้านอื่น T110", slug: `${SLUG}${STAMP}-b`, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(tB);
    await mkUser(tA, "owner", "OWNER");
    await mkUser(tA, "imp", "STAFF", PERM_IMPORTER);
    await mkUser(tA, "imp2", "STAFF", PERM_IMPORTER);
    await mkUser(tA, "imp3", "STAFF", PERM_IMPORTER);
    await mkUser(tA, "impr", "STAFF", PERM_IMPORTER);
    await mkUser(tA, "impg", "STAFF", PERM_IMPORTER); await mkUser(tA, "impg2", "STAFF", PERM_IMPORTER); // ORACLE-EDIT รอบตรวจซ้ำ: ผู้เริ่มชุดที่จะถูกถอด (T-1 T-5)
    await mkUser(tA, "noimp", "STAFF", Object.fromEntries(Object.entries(PERM_IMPORTER).filter(([k]) => k !== "trips.import")));
    await mkUser(tA, "nodown", "STAFF", { "trips.import": true, "trips.product.view": true, "trips.departure.view": true });
    await mkUser(tA, "noprice", "STAFF", Object.fromEntries(Object.entries(PERM_IMPORTER).filter(([k]) => k !== "trips.price.edit")));
    await mkUser(tB, "bowner", "OWNER");
    for (const k of UNIT_KEYS) await mkUnit(tA, k, `หน่วย ${k}`);
    await mkUnit(tA, "bk", "หน่วยจองคิว", "BOOKING");
    await mkUnit(tB, "b", "หน่วยร้านอื่น");
    for (const k of UNIT_KEYS) { const r = await (fnOf(SETI, "applyTemplate") as AnyFn)(actorOf("OWNER", USR.owner), { tenantId: tA }, { unitId: U[k], domain: "trips", templateKey: "DIVE_SHOP", overwrite: "KEEP_CUSTOM" }); ok(asRec(r)?.ok === true, `applyTemplate ${k}: ${fmt(r)}`); }
    { const r = await (fnOf(SETI, "applyTemplate") as AnyFn)(actorOf("OWNER", USR.bowner), { tenantId: tB }, { unitId: U.b, domain: "trips", templateKey: "DIVE_SHOP", overwrite: "KEEP_CUSTOM" }); ok(asRec(r)?.ok === true, `applyTemplate b: ${fmt(r)}`); }
    for (const k of DEP_UNITS) await mkPhiPhi(k);
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needFx = () => ok(!setupErr && U.pm && USR.owner, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`);
  const depsOf = (unit: string) => q<{ id: string; startsAt: Date; capacity: number; minPax: number | null; status: string; endsAt: Date; productId: string; optionId: string | null }>(`SELECT id, "startsAt", "endsAt", capacity, "minPax", status, "productId", "optionId" FROM "TripDeparture" WHERE "unitId" = $1 ORDER BY "startsAt", id`, [unit]);
  const prodsOf = (unit: string) => q<{ id: string; status: string; title: Any; productType: string; slug: string }>(`SELECT id, status, title, "productType", slug FROM "TripProduct" WHERE "unitId" = $1 ORDER BY "createdAt", id`, [unit]);
  const optsOf = (pid: string) => q<{ id: string; name: Any; durationMin: number | null; active: boolean }>(`SELECT id, name, "durationMin", active FROM "TripOption" WHERE "productId" = $1 ORDER BY "sortOrder", id`, [pid]);
  const pricesOf = (pid: string) => q<{ code: string | null; amountMinor: number; optionId: string | null }>(`SELECT pt.code, p."amountMinor", p."optionId" FROM "TripPrice" p LEFT JOIN "TripPaxType" pt ON pt.id = p."paxTypeId" WHERE p."productId" = $1`, [pid]);
  const batchDb = async (id: string) => (await q<Any>(`SELECT * FROM "TripImportBatch" WHERE id = $1`, [String(id)]))[0] ?? null;
  const batchesOf = (unit: string) => q<Any>(`SELECT * FROM "TripImportBatch" WHERE "unitId" = $1 ORDER BY "createdAt", id`, [unit]);
  const rowsDb = (batchId: string) => q<Any>(`SELECT * FROM "TripImportRow" WHERE "batchId" = $1 ORDER BY "rowNo"`, [String(batchId)]);
  const auditOf = (tenant: string, action: string) => q<{ actorId: string | null; targetId: string | null; after: Any }>(`SELECT "actorId", "targetId", after FROM "AuditLog" WHERE "tenantId" = $1 AND action = $2 ORDER BY "createdAt"`, [tenant, action]);
  const thOf = (v: Any) => String(asRec(v)?.th ?? "");

  // ── ตัวเรียกบริการนำเข้า ──
  const up = (user: string, unitKey: string, kind: string, data: Uint8Array, fileName: string, extra: Rec = {}, tenant = tA, now = NOW0) =>
    svc("uploadTripImport", C(user, tenant), { unitId: U[unitKey], kind, fileName, data, ...extra }, { now, put: putRec, del: delRec });
  const gs = (user: string, unitKey: string, batchId: unknown) => svc("guessTripImport", C(user), { unitId: U[unitKey], batchId });
  const OPTS0 = { dateFormat: "BE_DMY", onExisting: "SKIP" };
  const pv = (user: string, unitKey: string, batchId: unknown, mapping: unknown, options: Rec = {}, now = NOW0) =>
    svc("previewTripImport", C(user), { unitId: U[unitKey], batchId, mapping, options: { ...OPTS0, ...options } }, { now });
  const ap = (user: string, unitKey: string, batchId: unknown, previewHash: unknown, key: string, now = NOW0) =>
    svc("applyTripImport", C(user), { unitId: U[unitKey], batchId, previewHash, idempotencyKey: key }, { now, put: putRec, del: delRec });
  const ud = (user: string, unitKey: string, batchId: unknown, now = NOW0, reason = "นำเข้าไฟล์ผิดรอบ ขอย้อนกลับ") => svc("undoTripImport", C(user), { unitId: U[unitKey], batchId, reason }, { now, del: delRec });
  const idk = () => `qc${hex(8)}`;
  /** อัปโหลด → เดา → ตรวจแห้ง (mapping ที่เดาได้) */
  const flowPv = async (user: string, unitKey: string, kind: string, data: Uint8Array, fileName: string, options: Rec = {}, extra: Rec = {}) => {
    const u = await up(user, unitKey, kind, data, fileName, extra); okR(u, `upload ${unitKey}`);
    const g = await gs(user, unitKey, u.batchId); okR(g, `guess ${unitKey}`);
    const p = await pv(user, unitKey, u.batchId, g.mapping, options); okR(p, `preview ${unitKey}`);
    return { u, g, p, batchId: String(u.batchId) };
  };
  /** อัปโหลด → เดา → ตรวจแห้ง → ยืนยัน (เรียกซ้ำด้วยคีย์เดิมจน APPLIED · ≤ 5 รอบ) */
  const flowAp = async (user: string, unitKey: string, kind: string, data: Uint8Array, fileName: string, options: Rec = {}) => {
    const f = await flowPv(user, unitKey, kind, data, fileName, options);
    const key = idk(); let a: Rec = {};
    for (let i = 0; i < 5; i++) { a = await ap(user, unitKey, f.batchId, f.p.previewHash, key); if (!(a.ok === true && a.status === "APPLYING")) break; }
    okR(a, `apply ${unitKey}`); eq(a.status, "APPLIED", `สถานะหลังยืนยัน ${unitKey}`);
    return { ...f, a, key };
  };

  // ═══════════════ PC ตัวควบคุม ═══════════════
  console.log("\n── PC: ตัวควบคุม ──");
  await st("PC-1", "[service] ฟิกซ์เจอร์: ร้าน A (หน่วย TRIPS 29 + BOOKING 1 · โปรไฟล์ DIVE_SHOP) + ร้าน B · สินค้าตั้งต้น เกาะพีพี/เต็มวัน 480 นาทีผ่าน createProduct/createOption", async () => {
    needFx();
    eq((await q(`SELECT "templateKey" FROM "SettingProfile" WHERE "unitId" = $1 AND domain = 'trips'`, [U.pm]))[0]?.templateKey, "DIVE_SHOP", "โปรไฟล์ pm");
    eq(Object.keys(PP).sort(), [...DEP_UNITS].sort(), "สินค้าตั้งต้นครบทุกหน่วยรอบ");
    eq((await optsOf(PP.dm.pid)).map((o) => [thOf(o.name), o.durationMin]), [["เต็มวัน", 480]], "ตัวเลือกตั้งต้น");
  });
  await st("PC-2", "[service] บริการปลายทางเดิมทำงาน: createDeparture 15/1/2570 08:30 ⇒ 01:30Z · ซ้ำ ⇒ DUPLICATE_DEPARTURE · ผ่านแล้ว ⇒ PAST_DEPARTURE · ขั้นต่ำ>ที่นั่ง/เกิน 730 วัน ⇒ INVALID_INPUT · cancelDeparture ⇒ CANCELLED แล้วสร้างเวลาเดิมไม่ได้ (ข้อเท็จจริง M4)", async () => {
    needFx(); const u = U.pc, p = PP.pc, c = C("owner");
    const base = { unitId: u, productId: p.pid, optionId: p.oid, localDate: "2027-01-15", departTimeMin: 510, capacity: 40 };
    const d1 = await ext("createDeparture", c, { ...base, minPax: 10 }, { now: NOW0 }); okR(d1, "createDeparture");
    const row = (await depsOf(u)).find((x) => x.id === d1.id); eq([iso(row?.startsAt), row?.capacity, row?.minPax, iso(row?.endsAt)], [S0115, 40, 10, "2027-01-15T09:30:00.000Z"], "รอบ");
    eq(codeOf(await ext("createDeparture", c, base, { now: NOW0 })), "DUPLICATE_DEPARTURE", "ซ้ำ");
    eq(codeOf(await ext("createDeparture", c, { ...base, localDate: "2026-12-01" }, { now: NOW0 })), "PAST_DEPARTURE", "ผ่านแล้ว");
    eq(codeOf(await ext("createDeparture", c, { ...base, localDate: "2027-01-16", minPax: 50 }, { now: NOW0 })), "INVALID_INPUT", "ขั้นต่ำ > ที่นั่ง");
    eq(codeOf(await ext("createDeparture", c, { ...base, localDate: "2030-01-15" }, { now: NOW0 })), "INVALID_INPUT", "เกินขอบฟ้า");
    okR(await ext("cancelDeparture", c, { unitId: u, departureId: d1.id, reason: "ตัวควบคุม T110" }, { now: NOW0 }), "cancelDeparture");
    eq((await depsOf(u)).find((x) => x.id === d1.id)?.status, "CANCELLED", "สถานะหลังยกเลิก");
    eq(codeOf(await ext("createDeparture", c, base, { now: NOW0 })), "DUPLICATE_DEPARTURE", "เวลาเดิมหลังยกเลิก (M4)");
  });
  await st("PC-3", "[service] บริการสินค้าเดิมทำงาน: setPrice (SellCtx STAFF) ADULT ต่อ option · updateProduct · archiveProduct ⇒ ARCHIVED (แถวไม่หาย)", async () => {
    needFx(); const u = U.pc;
    const cp = await ext("createProduct", C("owner"), { unitId: u, productType: "TOUR", slug: `t110qc-pc2-${STAMP}`.toLowerCase(), title: { th: "ตัวควบคุมราคา" } }); okR(cp, "createProduct");
    const pid = String(cp.id); const co = await ext("createOption", C("owner"), { unitId: u, productId: pid, name: { th: "เช้า" }, durationMin: 240 }); okR(co, "createOption");
    const adult = (await q<{ id: string }>(`SELECT id FROM "TripPaxType" WHERE "productId" = $1 AND code = 'ADULT'`, [pid]))[0]?.id;
    const sp = await ext("setPrice", { tenantId: tA, unitId: u, channel: "COUNTER", actor: { kind: "STAFF", userId: USR.owner }, now: NOW0 }, { productId: pid, optionId: co.id, paxTypeId: adult, seasonId: null, departureId: null, cabinTypeId: null, currency: "THB", amountMinor: 250_000 });
    okR(sp, "setPrice"); eq(await pricesOf(pid), [{ code: "ADULT", amountMinor: 250_000, optionId: String(co.id) }], "ราคา");
    okR(await ext("updateProduct", C("owner"), { unitId: u, productId: pid, title: { th: "ตัวควบคุมราคา ใหม่" } }), "updateProduct");
    // ข้อเท็จจริง: สินค้ามีราคา ⇒ archiveProduct ต้อง confirm + เหตุผล ≥ 10 ตัวอักษร (CONFIRM_REQUIRED) — ตัวย้อนชุดสินค้าต้องส่งเอง
    codeR(await ext("archiveProduct", C("owner"), { unitId: u, productId: pid }), "CONFIRM_REQUIRED", "archiveProduct ไม่ยืนยัน");
    okR(await ext("archiveProduct", C("owner"), { unitId: u, productId: pid, confirm: true, reason: "ตัวควบคุมของข้อสอบ T1.10a" }), "archiveProduct");
    eq((await prodsOf(u)).find((x) => x.id === pid)?.status, "ARCHIVED", "สถานะ");
  });
  const DP = (n: string) => fnOf(DPARSE, n);
  await st("PC-4", "[pure] ทองไฟล์ 1 — ตัวอ่านของหอ parseImportFile อ่านไฟล์สินค้า §7 (CSV UTF-8 BOM): หัว 6 · แถว 3 ค่าดิบตรงไฟล์ (สูตรยังดิบ · เลขไทยยังดิบ) · no-BOM/windows-874/UTF-16LE ได้ผลเดียวกัน", () => {
    const f = DP("parseImportFile"); ok(f, `ไม่มี parseImportFile (${DPARSE.err})`);
    const want = { ok: true, format: "CSV", headers: P7_H, rows: P7_R };
    const pick = (r: Any) => ({ ok: r?.ok, format: r?.format, headers: r?.headers, rows: r?.rows });
    eq(pick(f!(P7)), want, "BOM");
    const t = toCsvText(P7_H, P7_R);
    eq(pick(f!(enc(t))), want, "ไม่มี BOM");
    eq(pick(f!(utf16(t))), want, "UTF-16LE");
    eq(pick(f!(cp874(toCsvText(P7_H.slice(0, 2), P7_R.slice(0, 2).map((r) => r.slice(0, 2)))))), { ok: true, format: "CSV", headers: P7_H.slice(0, 2), rows: P7_R.slice(0, 2).map((r) => r.slice(0, 2)) }, "windows-874");
  });
  await st("PC-5", "[pure] ทองไฟล์ 2 — XLSX รอบ §7 (2 ชีต · สูตร ⇒ ค่าแคช · inlineStr · เลข ⇒ สตริง): ชีตแรก 'รอบ' 8 แถว · sheets [[รอบ,8],[หมายเหตุ,1]] · เลือกชีต 'หมายเหตุ' ได้ · ชีตไม่มี ⇒ SHEET_NOT_FOUND", () => {
    const f = DP("parseImportFile"); ok(f, "ไม่มี parseImportFile");
    const r = f!(D7) as Any;
    const flat = D7_R.map((row) => row.map((c) => (typeof c === "string" ? c : "v" in c ? c.v : "inline" in c ? c.inline : String((c as { n: number }).n))));
    eq({ ok: r?.ok, format: r?.format, sheet: r?.sheet, headers: r?.headers, rows: r?.rows }, { ok: true, format: "XLSX", sheet: "รอบ", headers: D7_H, rows: flat }, "ชีตแรก");
    eq((r?.sheets ?? []).map((s: Any) => [s.name, s.rowCount]), [["รอบ", 8], ["หมายเหตุ", 1]], "sheets");
    eq((f!(D7, { sheet: "หมายเหตุ" }) as Any)?.rows, [["ไฟล์จากร้านเดิม"]], "ชีตที่ 2");
    eq((f!(D7, { sheet: "ไม่มี" }) as Any)?.code, "SHEET_NOT_FOUND", "ชีตไม่มี");
  });
  await st("PC-6", "[pure] ทองไฟล์ 3 — ไฟล์ร้าย: .xls OLE/PDF ⇒ UNSUPPORTED_FORMAT · zip bomb 40 MB ⇒ UNSAFE_FILE < 5 วิ · zip 600 รายการ ⇒ UNSAFE_FILE · ว่าง/หัวอย่างเดียว ⇒ EMPTY_FILE (ข้อความหอพูดถึง 'ห้อง' ⇒ อะแดปเตอร์ต้องแปลงเอง) · อักขระควบคุมผ่านตัวอ่านหอโดยไม่ถูกล้าง (อะแดปเตอร์ต้องล้างเอง)", () => {
    const f = DP("parseImportFile"); ok(f, "ไม่มี parseImportFile");
    const c = (b: Uint8Array) => String((f!(b) as Any)?.code ?? "OK");
    const t0 = Date.now(); const bomb = c(BOMB); const ms = Date.now() - t0;
    eq([c(OLE), c(PDF), bomb, c(ZIP600), c(enc("")), c(csvBytes(P7_H, []))], ["UNSUPPORTED_FORMAT", "UNSUPPORTED_FORMAT", "UNSAFE_FILE", "UNSAFE_FILE", "EMPTY_FILE", "EMPTY_FILE"], "รหัส");
    ok(ms < 5000, `bomb ${ms} ms`);
    ok(/ห้อง/.test(String((f!(enc("")) as Any)?.reason)), "ข้อความ EMPTY ของหอเปลี่ยนแล้ว — ปรับข้อ F-3 ตาม");
    const raw = (f!(csvBytes(P7_H, [[`เกาะ${CTRL.join("")}พีพี`, "เต็มวัน", "08:30", "8 ชม.", "2500", ""]])) as Any)?.rows?.[0]?.[0] ?? "";
    ok(CTRL_RE.test(raw), `ตัวอ่านหอล้างอักขระควบคุมเองแล้ว (${fmt(raw)}) — ข้อ F-2 ยังต้องเขียว`);
  });
  await st("PC-7", "[pure] ทองไฟล์ 4 — ตัวแปลงของหอ: parseThaiDate '15/01/2570' '15/1/70' ⇒ 2027-01-15 · '31/02/2570' ⇒ null · '20/01/2027' CE_DMY ⇒ 2027-01-20 · parseMoneySatang '฿2,500.00' 250000 '4500 บาท' 450000 · เลขไทย '๑๘๐๐' ⇒ null (อะแดปเตอร์ต้องแปลงก่อน)", () => {
    const d = DP("parseThaiDate"), m = DP("parseMoneySatang"); ok(d && m, "ไม่มีตัวแปลงหอ");
    eq([d!("15/01/2570"), d!("15/1/70"), d!("31/02/2570"), d!("20/01/2027", "CE_DMY"), d!("2027-01-15")], ["2027-01-15", "2027-01-15", null, "2027-01-20", "2027-01-15"], "วันที่");
    eq([m!("฿2,500.00"), m!("4500 บาท"), m!("4,500.00"), m!("๑๘๐๐"), m!("abc"), m!("4.505")], [250_000, 450_000, 450_000, null, null, null], "เงิน");
  });
  await st("PC-8", "[pure] ตัวเขียนไฟล์ของข้อสอบ: zip คลายกลับได้ CRC ถูก · bomb < 200 KB คลาย ≥ 40 MB · ZIP600 มี 601 รายการ · ตัวแยก CSV ของข้อสอบอ่าน quote ได้", () => {
    const x = unzipSelf(D7); ok(x["xl/worksheets/sheet1.xml"] && x["xl/worksheets/sheet2.xml"], "ชีต");
    const n = Object.values(unzipSelf(BOMB)).reduce((a, b) => a + b.length, 0); ok(BOMB.length < 200_000 && n >= 40_000_000, `bomb ${BOMB.length}/${n}`);
    eq(Object.keys(unzipSelf(ZIP600)).length, 601, "ZIP600");
    eq(parseCsvSelf(`a,"b,""c"""\r\n'=x,y\r\n`), [["a", 'b,"c"'], ["'=x", "y"]], "CSV");
  });
  await st("PC-9", "[service] ลายนิ้วมือทุกตาราง: แตะ ⇒ ต่าง · ไม่แตะ ⇒ เท่า · ฉีดล้ม trigger กันการเขียน TripDeparture ของร้านชั่วคราวได้แล้วถอดได้", async () => {
    needFx();
    const f0 = await fingerprint([tA]); eq(fpDiff(f0, await fingerprint([tA])), [], "ไม่แตะ");
    const pid = await insertRow("Party", { id: rid("py"), tenantId: tA, kind: "PERSON", name: "คิวซี", updatedAt: new Date() });
    ok(fpDiff(f0, await fingerprint([tA])).some((x) => x.startsWith("Party:")), "ไม่เห็นแถวใหม่"); await q(`DELETE FROM "Party" WHERE id = $1`, [pid]);
    const off = await inject("TripDeparture", tA, `NEW."localDate" = '2027-02-02'`, "INSERT");
    const r = await ext("createDeparture", C("owner"), { unitId: U.pc, productId: PP.pc.pid, optionId: PP.pc.oid, localDate: "2027-02-02", departTimeMin: 510, capacity: 10 }, { now: NOW0 });
    await off(); ok(r.ok !== true, `trigger ไม่กัน: ${fmt(r)}`);
    okR(await ext("createDeparture", C("owner"), { unitId: U.pc, productId: PP.pc.pid, optionId: PP.pc.oid, localDate: "2027-02-02", departTimeMin: 510, capacity: 10 }, { now: NOW0 }), "หลังถอด");
  });
  await st("PC-10", "[code] fitness ในสำเนาชั่วคราวทำงาน: สำเนาไม่มีไฟล์ละเมิด ⇒ F2.1 ✅ · ไฟล์ทัวร์ import dorm/import-parse ตรง ⇒ F2.1 ❌ หรือข้อของอะแดปเตอร์ ❌ (ตัวควบคุมของ FT)", () => {
    const clean = runFitness(mirrorRoot({}));
    ok(fitLines(clean, /\[F2\.1\]/).some((l) => l.includes("✅")), `สำเนาสะอาด F2.1: ${fmt(fitLines(clean, /\[F2\.1\]/))} ${clean.slice(-300)}`);
    const bad = runFitness(mirrorRoot({ "src/lib/modules/trips/zz-t110qc-violator.ts": VIOL }));
    const f21 = fitLines(bad, /\[F2\.1\]/), adp = fitLines(bad, /import-file/);
    ok(f21.some((l) => l.includes("❌")) || adp.some((l) => l.includes("❌")), `ไม่จับไฟล์ละเมิด: F2.1=${fmt(f21)} adapter=${fmt(adp)}`);
  });

  // ═══════════════ MG migration §2 ═══════════════
  const migDir = () => readdirSync(join(ROOT, "prisma/migrations")).find((d) => MIG_RE.test(d)) ?? "";
  await group("MG", "migration ขยาย TripImportBatch + TripImportRow (§2 · เพิ่มอย่างเดียว · M5 externalRef)", () => (migDir() ? null : "ไม่มีโฟลเดอร์ migration *_trips_t110_import"), async () => {
    const dir = migDir(); const sql = read(`prisma/migrations/${dir}/migration.sql`);
    const bcol = async () => new Map((await cols("TripImportBatch")).map((c) => [c.column_name, c]));
    await st("MG-1", "[code] โฟลเดอร์ migration ใหม่ 1 ชุด + down.sql ข้าง ๆ (ไม่รันอัตโนมัติ) · ชื่อ 20270205000000_trips_t110_import", () => {
      eq(readdirSync(join(ROOT, "prisma/migrations")).filter((d) => MIG_RE.test(d)), ["20270205000000_trips_t110_import"], "โฟลเดอร์");
      ok(sql.trim(), "migration.sql ว่าง"); ok(existsSync(join(ROOT, `prisma/migrations/${dir}/down.sql`)), "ไม่มี down.sql");
      ok(/DROP\s+TABLE[^;]*"TripImportRow"/i.test(read(`prisma/migrations/${dir}/down.sql`)), "down.sql ไม่ทิ้ง TripImportRow");
    });
    await st("MG-2", "[code] เพิ่มอย่างเดียว: DROP ที่ยอมได้มีแค่ CHECK kind/status (สร้างใหม่ชื่อเดิม) + fileId DROP NOT NULL · ไม่แตะ migration เดิม", async () => {
      const drops = stripComments(sql).split(";").filter((s) => /\bDROP\b/i.test(s)).map((s) => s.replace(/\s+/g, " ").trim());
      const bad = drops.filter((s) => !/DROP CONSTRAINT (IF EXISTS )?"TripImportBatch_(kind|status)_check"/i.test(s) && !/ALTER COLUMN "fileId" DROP NOT NULL/i.test(s));
      eq(bad, [], "คำสั่ง DROP นอกข้อยกเว้น");
      // ORACLE-EDIT (ผู้คุม · TRIPS-PROCESS-LEAN §2): ส่วน diff "migration เดิมถูกแก้/ลบ" เทียบ merge-base = ข้อมูล (ℹ️ scope) ไม่ใช่ด่าน · ตรวจ DROP ข้างบนยังเป็นด่าน
      await scopeInfo("MG-2", () => {
        const tip = git(["merge-base", "HEAD", "origin/session/trips"]).trim();
        ok(tip, "หา merge-base ไม่ได้");
        eq(git(["diff", "--name-only", "--diff-filter=MD", tip, "--", "prisma/migrations"]).trim(), "", "migration เดิมถูกแก้/ลบ");
      });
    });
    await st("MG-3", "[service] TripImportBatch มีคอลัมน์ใหม่ครบ §2 · fileId NULL ได้ · mapping/createdRefs/version คงอยู่", async () => {
      const m = await bcol();
      const need = ["fileHash", "fileName", "format", "sheet", "rowCount", "columnCount", "parsed", "proposal", "options", "previewHash", "summary", "version", "claimToken", "claimUntil", "createdById", "committedAt", "undoneAt", "undoneById", "undoReason", "lastError", "parsedPurgedAt", "mapping", "createdRefs"];
      eq(need.filter((c) => !m.has(c)), [], "คอลัมน์ที่ขาด");
      eq(m.get("fileId")?.is_nullable, "YES", "fileId nullable");
      eq([m.get("parsed")?.udt_name, m.get("version")?.udt_name], ["jsonb", "int4"], "ชนิด parsed/version");
    });
    await st("MG-4", "[service] ตาราง TripImportRow: tenantId unitId batchId rowNo action severity issues refType refId status idemKey externalRef", async () => {
      const m = new Map((await cols("TripImportRow")).map((c) => [c.column_name, c]));
      eq(["tenantId", "unitId", "batchId", "rowNo", "action", "severity", "issues", "refType", "refId", "status", "idemKey", "externalRef"].filter((c) => !m.has(c)), [], "คอลัมน์ที่ขาด");
      eq(m.get("externalRef")?.is_nullable, "YES", "externalRef nullable");
    });
    const checkDefs = async (t: string) => (await q<{ n: string; d: string }>(`SELECT conname AS n, pg_get_constraintdef(oid) AS d FROM pg_constraint WHERE conrelid = $1::regclass AND contype = 'c'`, [`"${t}"`]));
    const vals = (d: string) => [...d.matchAll(/'([A-Z_]+)'/g)].map((x) => x[1]).sort();
    await st("MG-5", "[service] CHECK ใน TripImportBatch: kind = 7 ชนิด (ชื่อเดิม) · status ⊇ DRAFT APPLYING APPLIED UNDOING UNDONE PREVIEW (ชื่อเดิม) · rowCount ≥ 0 · format IN (CSV, XLSX)", async () => {
      const cs = await checkDefs("TripImportBatch");
      eq(vals(cs.find((c) => c.n === "TripImportBatch_kind_check")?.d ?? ""), [...KINDS_ALL].sort(), "kind");
      const stv = vals(cs.find((c) => c.n === "TripImportBatch_status_check")?.d ?? ""); eq(STATUS_MIN.filter((s) => !stv.includes(s)), [], "status ที่ขาด");
      ok(cs.some((c) => /"rowCount"\s*>=\s*0/.test(c.d)), `rowCount: ${fmt(cs.map((c) => c.d))}`);
      ok(cs.some((c) => /format/.test(c.d) && vals(c.d).join(",") === "CSV,XLSX"), `format: ${fmt(cs.map((c) => c.d))}`);
    });
    const idx = async (t: string) => q<{ n: string; d: string }>(`SELECT indexname AS n, indexdef AS d FROM pg_indexes WHERE schemaname = current_schema() AND tablename = $1`, [t]);
    const colsOfIdx = (d: string) => (/\(([^)]*)\)/.exec(d)?.[1] ?? "").split(",").map((s) => s.trim().replace(/"/g, ""));
    await st("MG-6", "[service] ดัชนี: UNIQUE (unitId, kind, fileHash) · partial UNIQUE (unitId) WHERE status IN (APPLYING, UNDOING) · Row UNIQUE (batchId, rowNo) · Row (tenantId, refType, refId) · partial UNIQUE …externalRef… WHERE externalRef IS NOT NULL", async () => {
      const b = await idx("TripImportBatch"), r = await idx("TripImportRow");
      const has = (xs: { d: string }[], cs: string[], uniq: boolean, where?: RegExp) => xs.some((x) => isDeepStrictEqual(colsOfIdx(x.d), cs) && /UNIQUE/i.test(x.d) === uniq && (!where || where.test(x.d)));
      ok(has(b, ["unitId", "kind", "fileHash"], true), `fileHash: ${fmt(b.map((x) => x.d))}`);
      ok(has(b, ["unitId"], true, /WHERE.*APPLYING.*UNDOING|WHERE.*UNDOING.*APPLYING/i), `ทีละชุดต่อหน่วย: ${fmt(b.map((x) => x.d))}`);
      ok(has(r, ["batchId", "rowNo"], true), `batchId,rowNo: ${fmt(r.map((x) => x.d))}`);
      ok(has(r, ["tenantId", "refType", "refId"], false), `refId: ${fmt(r.map((x) => x.d))}`);
      ok(r.some((x) => /UNIQUE/i.test(x.d) && colsOfIdx(x.d).includes("externalRef") && colsOfIdx(x.d).includes("unitId") && /WHERE/i.test(x.d) && /"externalRef" IS NOT NULL/i.test(x.d)), `externalRef: ${fmt(r.map((x) => x.d))}`);
    });
    await st("MG-7", "[service] ข้อจำกัดทำงานจริง: ชุดที่ 2 ของหน่วยเดียวกันเป็น APPLYING พร้อมกันไม่ได้ · status 'BOGUS' ไม่ได้ (แถวทดสอบลบทันที)", async () => {
      needFx();
      const base = { tenantId: tA, unitId: U.pc, kind: "PRODUCTS", mapping: "{}", createdRefs: "[]", fileName: "qc.csv", format: "CSV", rowCount: 0, columnCount: 0, updatedAt: new Date() };
      const a = await insertRow("TripImportBatch", { ...base, id: rid("bt"), status: "APPLYING", fileHash: hex(16) });
      let second = false, bogus = false;
      try { await insertRow("TripImportBatch", { ...base, id: rid("bt"), status: "APPLYING", fileHash: hex(16) }); second = true; } catch { /* ถูก */ }
      try { await insertRow("TripImportBatch", { ...base, id: rid("bt"), status: "BOGUS", fileHash: hex(16) }); bogus = true; } catch { /* ถูก */ }
      await q(`DELETE FROM "TripImportBatch" WHERE "unitId" = $1`, [U.pc]);
      ok(a && !second && !bogus, `APPLYING ซ้อน=${second} BOGUS=${bogus}`);
    });
  });

  // ═══════════════ CF ค่าตั้ง · สิทธิ์ · ทะเบียนขอบเขต ═══════════════
  const getDef = fnOf(SETI, "getDef");
  await group("CF", "ค่าตั้ง trips.import.* · สิทธิ์ trips.import · ทะเบียน TripImportRow: unit", () => (getDef && asRec(getDef("trips.import.maxRows")) ? null : "ไม่มีคีย์ trips.import.maxRows ในทะเบียนค่าตั้ง"), async () => {
    const dv = (k: string) => { const d = asRec(getDef!(k)); const df = asRec(d?.defaults) ?? {}; return { d, v: df._fallback ?? df.DIVE_SHOP }; };
    const sp = (k: string, v: unknown) => !!(asRec(dv(k).d)?.schema as { safeParse?: (x: unknown) => { success: boolean } } | undefined)?.safeParse?.(v).success;
    await st("CF-1", "[pure] ค่าเริ่ม (มติ): maxRows 500 · maxFileBytes 2,000,000 · undoDays 7 · keepFileDays 30", () => {
      eq(["maxRows", "maxFileBytes", "undoDays", "keepFileDays"].map((k) => dv(`trips.import.${k}`).v), [500, 2_000_000, 7, 30], "ค่าเริ่ม");
    });
    await st("CF-2", "[pure] ช่วง: maxRows 10–5000 · maxFileBytes ≤ 10,000,000 · undoDays 0–30 · keepFileDays 0–90", () => {
      eq([sp("trips.import.maxRows", 9), sp("trips.import.maxRows", 10), sp("trips.import.maxRows", 5000), sp("trips.import.maxRows", 5001)], [false, true, true, false], "maxRows");
      eq([sp("trips.import.maxFileBytes", 10_000_000), sp("trips.import.maxFileBytes", 10_000_001)], [true, false], "maxFileBytes");
      eq([sp("trips.import.undoDays", -1), sp("trips.import.undoDays", 0), sp("trips.import.undoDays", 30), sp("trips.import.undoDays", 31)], [false, true, true, false], "undoDays");
      eq([sp("trips.import.keepFileDays", 0), sp("trips.import.keepFileDays", 90), sp("trips.import.keepFileDays", 91)], [true, true, false], "keepFileDays");
    });
    await st("CF-3", "[code] สิทธิ์ใหม่ 'trips.import' ในโมดูล trips ของ core/permissions.ts (เพิ่มอย่างเดียว)", () => {
      ok(/"trips\.import"\s*:/.test(read("src/lib/core/permissions.ts")), "ไม่มี trips.import");
    });
    await st("CF-4", "[code] core/scope.ts ลงทะเบียน TripImportRow: unit (บรรทัดเดียว)", () => { ok(/\bTripImportRow:\s*unit\b/.test(read("src/lib/core/scope.ts")), "ไม่มี TripImportRow: unit"); });
  });

  // ═══════════════ CR กติกาโค้ด ═══════════════
  await group("CR", "กติกาโค้ด (§6 · §8 · มติ M9/รอบ a)", () => (existsSync(join(ROOT, IMPORT)) ? null : "ไม่มี import.ts"), async () => {
    const src = (f: string) => stripComments(read(f));
    await st("CR-1", "[code] ไม่มีการเขียนตารางธุรกิจตรงในไฟล์นำเข้า (tripProduct/tripOption/tripPrice/tripPaxType/tripDeparture .create/update/upsert/delete · INSERT/UPDATE/DELETE ดิบ) — สร้าง/ย้อนผ่านบริการเดิมเท่านั้น", () => {
      const bad = IMPORT_FILES.flatMap((f) => [...src(f).matchAll(/\.(tripProduct|tripOption|tripPrice|tripPaxType|tripDeparture|tripSchedule)\s*\.\s*(create|createMany|update|updateMany|upsert|delete|deleteMany)\b|(INSERT\s+INTO|UPDATE|DELETE\s+FROM)\s+"Trip(Product|Option|Price|PaxType|Departure|Schedule)"/gi)].map((m) => `${f}: ${m[0]}`));
      eq(bad, [], "เขียนตรง");
    });
    await st("CR-2", "[code] import-core.ts / import-fields.ts บริสุทธิ์: ไม่ import prisma/db/tenantDb/settings/storage/โมดูลอื่น · ไม่แตะ env/fetch/ไฟล์", () => {
      for (const f of [CORE, FIELDS]) {
        const s = src(f); ok(s, `ไม่มี ${f}`);
        const specs = [...s.matchAll(/^\s*import\s+(?!type\b)[^;]*?from\s+["']([^"']+)["']/gm)].map((m) => m[1]);
        eq(specs.filter((x) => !/^\.\/import-(fields|core)$/.test(x) && x !== "zod"), [], `${f} import`);
        ok(!/\bprisma\b|tenantDb\(|process\.env|fetch\(|readFileSync|writeFileSync/.test(s), `${f} มี I/O`);
      }
    });
    await st("CR-3", "[code] เส้นทัวร์→หอ: ไฟล์ trips ที่ import โมดูล dorm มีแค่ import-file.ts และเป้า = '@/lib/modules/dorm/import-parse' เท่านั้น (ไม่ผ่าน dorm/index)", () => {
      const files = readdirSync(join(ROOT, M)).filter((f) => /\.tsx?$/.test(f));
      const hits = files.flatMap((f) => [...read(M + f).matchAll(/(?:from\s+|import\(\s*)["'](@\/lib\/modules\/dorm[^"']*)["']/g)].map((m) => `${f}→${m[1]}`));
      ok(hits.length > 0, "import-file.ts ไม่ได้ใช้ตัวอ่านของหอ");
      eq(hits.filter((h) => h !== "import-file.ts→@/lib/modules/dorm/import-parse"), [], "เส้นเถื่อน");
    });
    await st("CR-4", "[code] ไม่ใช้ของที่ผูกหอ (M9): headerGuess · IMPORT_FIELDS · importTemplateCsv ไม่อยู่ในไฟล์ trips", () => {
      const files = readdirSync(join(ROOT, M)).filter((f) => /\.tsx?$/.test(f));
      eq(files.filter((f) => /\b(headerGuess|IMPORT_FIELDS|importTemplateCsv)\b/.test(src(M + f))), [], "ไฟล์ที่ใช้");
    });
    await st("CR-5", "[code] นอกรอบ a: ไฟล์นำเข้าไม่เรียก bookTripsNow/recordTripPayment/การจอง/เงิน · ไม่ import agency · ไม่ลงทะเบียนงานรายนาที (M8)", () => {
      const s = IMPORT_FILES.map(src).join("\n");
      // ORACLE-EDIT T1.10c (ผู้เขียนข้อสอบ รอบตรวจซ้ำ c · ใบสรุป T1.10c c.4/c.5): ชนิด BOOKINGS เรียก bookTripsNow/cancelTripBooking ได้ (ทางการจอง/ย้อนการจอง)
      //   — เงิน (recordTripPayment · requestTripRefund ตรง) · agency · minute-jobs ยังห้ามทั้งไฟล์ · ทางสินค้า/รอบ (plan/row ของ PRODUCTS DEPARTURES) ยังห้ามเรียกบริการการจอง
      eq([...s.matchAll(/\b(recordTripPayment|requestTripRefund\w*)\b|@\/lib\/modules\/agency|minute-jobs/g)].map((m) => m[0]), [], "อ้างถึง");
      const imp = src(IMPORT); const bodyOf = (name: string) => { const i = imp.search(new RegExp(`function\\s+${name}\\b`)); if (i < 0) return ""; const j = imp.slice(i + 10).search(/\n(export\s+)?(async\s+)?function\s/); return imp.slice(i, j < 0 ? undefined : i + 10 + j); };
      const prodDep = ["planProducts", "planDepartures", "productRow", "departureRow"].map((n) => [n, bodyOf(n)] as const);
      ok(prodDep.every(([, b]) => b.length > 0), `หาฟังก์ชันทางสินค้า/รอบไม่พบ: ${prodDep.filter(([, b]) => !b).map(([n]) => n).join(", ")}`);
      eq(prodDep.filter(([, b]) => /\b(bookTripsNow|cancelTripBooking|decideTripRefund|executeTripRefund|withdrawTripRefund)\b/.test(b)).map(([n]) => n), [], "ทางสินค้า/รอบเรียกบริการการจอง");
      ok(!/trips\.import/.test(read("src/lib/platform/minute-jobs.ts")), "minute-jobs มีงานนำเข้า");
    });
    await st("CR-6", "ℹ️ scope: [code] ไม่แก้โค้ดของหอ (มติ: อะแดปเตอร์ฝั่งทัวร์เท่านั้น) · ไม่แตะไฟล์ต้องห้าม §8 (products/departures/prices/onboarding/booking/money/capacity)", () => scopeInfo("CR-6", () => { // ORACLE-EDIT (ผู้คุม · TRIPS-PROCESS-LEAN §2): ข้อ diff เทียบ merge-base = ข้อมูล ไม่ใช่ด่าน (กฎ import ข้ามโมดูลจริง = CR-3 + fitness F2.5 ยังเป็นด่าน)
      const tip = git(["merge-base", "HEAD", "origin/session/trips"]).trim(); ok(tip, "ไม่มี merge-base");
      const ch = [...new Set([...git(["diff", "--name-only", tip, "--", "src/lib/modules/dorm", ...["products.ts", "departures.ts", "prices.ts", "onboarding.ts", "onboarding-core.ts", "booking.ts", "booking-core.ts", "money.ts", "money-core.ts", "money-math.ts", "refund.ts", "quota.ts", "capacity.ts", "capacity-core.ts", "capacity-service.ts"].map((f) => M + f), "src/proxy.ts"]).split("\n").filter(Boolean)])];
      eq(ch, [], "ไฟล์ต้องห้ามที่ถูกแก้");
    }));
  });

  // ═══════════════ F อะแดปเตอร์ไฟล์ (pure) ═══════════════
  await group("F", "อะแดปเตอร์ไฟล์ trips/import-file.ts (M9: ล้างอักขระควบคุม · รหัส/ข้อความทัวร์)", needMod(IFILE, ADAPTER, "parseTripImportFile"), async () => {
    const P = (b: Uint8Array, o?: Rec) => (fnOf(IFILE, "parseTripImportFile") as AnyFn)(b, o) as Any;
    await st("F-1", "[pure] ไฟล์สินค้า §7 ⇒ ok CSV หัว 6 แถว 3 · เซลล์ที่ไม่ใช่สูตรเท่าทองไฟล์ · BOM/ไม่มี BOM/UTF-16/windows-874 เท่ากัน", () => {
      const r = P(P7); ok(r?.ok === true && r.format === "CSV", fmt(r)); eq(r.headers, P7_H, "หัว");
      eq(r.rows.slice(0, 2), P7_R.slice(0, 2), "แถว 1–2"); eq(r.rows.length, 3, "จำนวนแถว");
      const t = toCsvText(P7_H, P7_R.slice(0, 2));
      eq([P(enc(t))?.rows, P(utf16(t))?.rows], [P7_R.slice(0, 2), P7_R.slice(0, 2)], "รหัสอักขระ");
      eq(P(cp874(toCsvText(["ชื่อทัวร์"], [["เกาะพีพี"]])))?.rows, [["เกาะพีพี"]], "windows-874");
    });
    await st("F-2", "[pure] อักขระควบคุม/สลับทิศ/ความกว้างศูนย์ (U+0000–0008 · 000B–001F · 007F–009F · 202A–202E · 2066–2069 · 200B–200F) ถูกตัดทั้งหัวและเซลล์ · \\t \\n ในเซลล์คงไว้", () => {
      const r = P(csvBytes([`\u200Bชื่อทัวร์${CTRL.join("")}`, "ตัวเลือก"], [[`เกาะ${CTRL.join("")}พีพี`, "เช้า\nบ่าย\tเย็น"]]));
      ok(r?.ok === true, fmt(r)); eq(r.headers, ["ชื่อทัวร์", "ตัวเลือก"], "หัว"); eq(r.rows, [["เกาะพีพี", "เช้า\nบ่าย\tเย็น"]], "เซลล์");
      const x = P(xlsxBytes([{ name: "S", rows: [["ชื่อทัวร์"], [{ inline: `ก\u202Eข\u0007ค` }]] }])); eq(x?.rows, [["กขค"]], "XLSX");
      const cl = fnOf(IFILE, "cleanImportCell"); nb(cl, "ไม่มี cleanImportCell ใน import-file.ts"); eq(cl!(`a${CTRL.join("")}b\tc`), "ab\tc", "cleanImportCell");
    });
    await st("F-3", "[pure] ไฟล์ร้าย ⇒ รหัสเดิม + reason ไทยของทัวร์ (ไม่มีคำว่า 'ห้อง') + reasonEn: OLE/PDF UNSUPPORTED_FORMAT · bomb/ZIP600 UNSAFE_FILE · ว่าง/หัวอย่างเดียว EMPTY_FILE · ชีตไม่มี SHEET_NOT_FOUND", () => {
      const cases: [Uint8Array, string, Rec?][] = [[OLE, "UNSUPPORTED_FORMAT"], [PDF, "UNSUPPORTED_FORMAT"], [BOMB, "UNSAFE_FILE"], [ZIP600, "UNSAFE_FILE"], [enc(""), "EMPTY_FILE"], [csvBytes(P7_H, []), "EMPTY_FILE"], [D7, "SHEET_NOT_FOUND", { sheet: "ไม่มี" }]];
      for (const [b, code, o] of cases) { const r = P(b, o); ok(r?.ok === false && r.code === code, `${code}: ${fmt(r)}`); reasonsOk(r, code); ok(!/ห้อง/.test(String(r.reason)), `${code} ยังใช้ข้อความหอ: ${r.reason}`); }
    });
    await st("F-4", "[pure] XLSX: ชีตแรกโดยปริยาย · เลือกชีตได้ · สูตรใช้ค่าแคช (ไม่คำนวณ) · 2 ชีตรายงาน sheets", () => {
      const r = P(D7); ok(r?.ok === true && r.format === "XLSX" && r.sheet === "รอบ", fmt(r)); eq(r.rows[0][4], "40", "สูตร ⇒ ค่าแคช");
      eq((r.sheets ?? []).map((s: Any) => s.name), ["รอบ", "หมายเหตุ"], "sheets"); eq(P(D7, { sheet: "หมายเหตุ" })?.rows, [["ไฟล์จากร้านเดิม"]], "ชีต 2");
    });
  });

  // ═══════════════ U ตัวแปลง/ตัวเดา (pure) ═══════════════
  await group("U", "ตัวแปลงค่า + ตัวเดาคอลัมน์ใน import-core.ts (OD-10 · §4)", needMod(ICORE, CORE, "toArabicDigits", "parseTimeMin", "parsePaxCount", "parsePercentBp", "guessTripColumns"), async () => {
    const F = (n: string) => fnOf(ICORE, n) as AnyFn;
    await st("U-1", "[pure] toArabicDigits: '๑๒๓๐' ⇒ '1230' · ปน 'รอบ ๘.๓๐ น.' ⇒ 'รอบ 8.30 น.' · ไม่มีเลขไทย = เดิม", () => {
      eq([F("toArabicDigits")("๑๒๓๐"), F("toArabicDigits")("รอบ ๘.๓๐ น."), F("toArabicDigits")("abc 12")], ["1230", "รอบ 8.30 น.", "abc 12"], "ผล");
    });
    await st("U-2", "[pure] parseTimeMin (นาทีของวัน 0–1439): 08:30 8.30 0830 '8:30 น.' 8.30am ๘:๓๐ ⇒ 510 · 13:00 ⇒ 780 · 8.30pm ⇒ 1230 · 00:00 ⇒ 0 · 23:59 ⇒ 1439 · 25:00 8:75 '' =1 abc ⇒ null", () => {
      const f = F("parseTimeMin");
      eq(["08:30", "8.30", "0830", "8:30 น.", "8.30am", "๘:๓๐", "13:00", "8.30pm", "00:00", "23:59"].map((x) => f(x)), [510, 510, 510, 510, 510, 510, 780, 1230, 0, 1439], "ถูกรูป");
      eq(["25:00", "8:75", "", "=1", "abc", "24:00"].map((x) => f(x)), [null, null, null, null, null, null], "ผิดรูป");
    });
    await st("U-3", "[pure] parsePaxCount 0–999 จำนวนเต็ม: '40' '๔๐' ⇒ 40 · '0' ⇒ 0 · '999' ⇒ 999 · '1000' '4.5' '-1' 'abc' '' ⇒ null", () => {
      const f = F("parsePaxCount"); eq(["40", "๔๐", "0", "999", "1000", "4.5", "-1", "abc", ""].map((x) => f(x)), [40, 40, 0, 999, null, null, null, null, null], "ผล");
    });
    await st("U-4", "[pure] parsePercentBp: '10%' '10' ⇒ 1000 · '12.5%' ⇒ 1250 · '๕%' ⇒ 500 · 'abc' '' ⇒ null", () => {
      const f = F("parsePercentBp"); eq(["10%", "10", "12.5%", "๕%", "abc", ""].map((x) => f(x)), [1000, 1000, 1250, 500, null, null], "ผล");
    });
    await st("U-5", "[pure] guessTripColumns: หัวสินค้า §7 ไทย ⇒ productName option time duration adultPrice childPrice · หัวรอบ §7 ⇒ product option date time capacity minPax", () => {
      const f = F("guessTripColumns");
      eq(f("PRODUCTS", P7_H), { 0: "productName", 1: "option", 2: "time", 3: "duration", 4: "adultPrice", 5: "childPrice" }, "PRODUCTS");
      eq(f("DEPARTURES", D7_H), { 0: "product", 1: "option", 2: "date", 3: "time", 4: "capacity", 5: "minPax" }, "DEPARTURES");
    });
    await st("U-6", "[pure] ทะเบียนช่อง TRIP_IMPORT_FIELDS (import-fields.ts): ช่องบังคับ PRODUCTS = productName adultPrice · DEPARTURES = product date time capacity", () => {
      const reg = asRec(IFLD.mod?.TRIP_IMPORT_FIELDS); nb(reg, `ไม่มี TRIP_IMPORT_FIELDS (${IFLD.err.slice(0, 80)})`);
      const req = (k: string) => asArr(reg![k]).filter((x) => x.required === true).map((x) => String(x.key)).sort();
      eq([req("PRODUCTS"), req("DEPARTURES")], [PROD_REQ, DEP_REQ], "ช่องบังคับ");
    });
    // ORACLE-EDIT T1.10a รอบ 0b (มติผู้คุมรอบ 2): วันที่ชื่อเดือนไทย — อะแดปเตอร์ทัวร์แปลงเอง (ตัวอ่านหอไม่รองรับ)
    await st("U-7", "[pure] parseThaiMonthDate (OD-12): '15 ม.ค. 2570' '15 มกราคม 2570' '15 ม.ค. 2027' '๑๕ ม.ค. ๒๕๗๐' '15 ม.ค.2570' ⇒ 2027-01-15 · '1 ก.พ. 2570' ⇒ 2027-02-01 · '31 ธันวาคม 2569' ⇒ 2026-12-31 · '29 ก.พ. 2571' (2028 อธิกสุรทิน) ⇒ 2028-02-29 · ปี 2 หลัก '15 ม.ค. 70' · '31 ก.พ. 2570' · ไม่มีปี · เดือนไม่รู้จัก · '' ⇒ null", () => {
      const f = fnOf(ICORE, "parseThaiMonthDate"); nb(f, "ไม่มี parseThaiMonthDate ใน import-core.ts");
      eq(["15 ม.ค. 2570", "15 มกราคม 2570", "15 ม.ค. 2027", "๑๕ ม.ค. ๒๕๗๐", "15 ม.ค.2570", "1 ก.พ. 2570", "31 ธันวาคม 2569", "29 ก.พ. 2571", "1 พ.ย. 2570", "2 มิถุนายน 2570"].map((x) => f!(x)),
        ["2027-01-15", "2027-01-15", "2027-01-15", "2027-01-15", "2027-01-15", "2027-02-01", "2026-12-31", "2028-02-29", "2027-11-01", "2027-06-02"], "รูปที่ไม่กำกวม");
      eq(["15 ม.ค. 70", "31 ก.พ. 2570", "15 ม.ค.", "15 มค 2570x", "15 xyz 2570", "", "=15 ม.ค. 2570"].map((x) => f!(x)), [null, null, null, null, null, null, null], "ผิดรูป/กำกวม");
    });
  });

  // ═══════════════ FU ไฟล์ขาเข้าผ่านบริการ ═══════════════
  await group("FU", "ไฟล์ขาเข้าผ่าน uploadTripImport (§5 · มติ maxRows 500)", needSvc("uploadTripImport"), async () => {
    needFx();
    await st("FU-1", "[service] ชนิดจากไบต์ไม่ใช่นามสกุล: CSV ชื่อ .xlsx ⇒ ok CSV · XLSX ชื่อ .csv ⇒ ok XLSX · OLE ชื่อ .xlsx / PDF ชื่อ .csv ⇒ UNSUPPORTED_FORMAT ไม่มีชุดใหม่", async () => {
      const a = await up("imp", "fu", "PRODUCTS", P7, "สินค้า.xlsx"); okR(a, "CSV ชื่อ xlsx");
      const b = await up("imp", "fu", "DEPARTURES", D7, "รอบ.csv"); okR(b, "XLSX ชื่อ csv");
      eq([(await batchDb(String(a.batchId)))?.format, (await batchDb(String(b.batchId)))?.format], ["CSV", "XLSX"], "format ในฐาน");
      const n0 = (await batchesOf(U.fu)).length;
      const c = await up("imp", "fu", "PRODUCTS", OLE, "เก่า.xlsx"), d = await up("imp", "fu", "PRODUCTS", PDF, "สินค้า.csv");
      codeR(c, "UNSUPPORTED_FORMAT", "OLE"); codeR(d, "UNSUPPORTED_FORMAT", "PDF"); reasonsOk(c, "OLE");
      eq((await batchesOf(U.fu)).length, n0, "ชุดใหม่หลังไฟล์ผิด");
    });
    await st("FU-2", "[service] zip bomb ⇒ UNSAFE_FILE < 10 วิ · zip 600 รายการ ⇒ UNSAFE_FILE · ไม่มีชุด/FileAsset ใหม่", async () => {
      const n0 = (await batchesOf(U.fu)).length, f0 = (await q(`SELECT 1 FROM "FileAsset" WHERE "tenantId" = $1`, [tA])).length;
      const t0 = Date.now(); const a = await up("imp", "fu", "PRODUCTS", BOMB, "bomb.xlsx"); const ms = Date.now() - t0;
      codeR(a, "UNSAFE_FILE", "bomb"); ok(ms < 10_000, `${ms} ms`); codeR(await up("imp", "fu", "PRODUCTS", ZIP600, "many.xlsx"), "UNSAFE_FILE", "600 รายการ");
      eq([(await batchesOf(U.fu)).length, (await q(`SELECT 1 FROM "FileAsset" WHERE "tenantId" = $1`, [tA])).length], [n0, f0], "ชุด/ไฟล์");
    });
    await st("FU-3", "[service] ไฟล์ว่าง/หัวอย่างเดียว ⇒ EMPTY_FILE (ข้อความทัวร์ ไม่มี 'ห้อง') · 61 คอลัมน์ ⇒ TOO_MANY_COLUMNS · ชีตไม่มี ⇒ SHEET_NOT_FOUND · ชนิดที่ยังไม่รองรับ (PRICES SUPPLIER_COSTS AGENTS · ORACLE-EDIT T1.10c) ⇒ INVALID_INPUT (OD-8)", async () => {
      const e1 = await up("imp", "fu", "PRODUCTS", enc(""), "ว่าง.csv"), e2 = await up("imp", "fu", "PRODUCTS", csvBytes(P7_H, []), "หัว.csv");
      codeR(e1, "EMPTY_FILE", "ว่าง"); codeR(e2, "EMPTY_FILE", "หัวอย่างเดียว"); ok(!/ห้อง/.test(String(e2.reason)), `ข้อความหอ: ${e2.reason}`); reasonsOk(e2, "EMPTY");
      const h61 = Array.from({ length: 61 }, (_, i) => `c${i}`); codeR(await up("imp", "fu", "PRODUCTS", csvBytes(h61, [h61.map(() => "1")]), "กว้าง.csv"), "TOO_MANY_COLUMNS", "61");
      codeR(await up("imp", "fu", "DEPARTURES", xlsxBytes([{ name: "รอบ", rows: [D7_H, D7_R[0]] }]), "รอบ2.xlsx", { sheet: "ไม่มีชีตนี้" }), "SHEET_NOT_FOUND", "ชีต");
      codeR(await up("imp", "fu", "PRICES", P7, "ราคา.csv"), "INVALID_INPUT", "PRICES"); /* ORACLE-EDIT T1.10c (รอบตรวจซ้ำ c): BOOKINGS รองรับแล้วในรอบ c ⇒ ชนิดที่ยังไม่รองรับอื่นยังต้อง INVALID_INPUT */ codeR(await up("imp", "fu", "SUPPLIER_COSTS", P7, "ต้นทุน.csv"), "INVALID_INPUT", "SUPPLIER_COSTS"); codeR(await up("imp", "fu", "AGENTS", P7, "ag.csv"), "INVALID_INPUT", "AGENTS");
    });
    await st("FU-4", "[service] maxRows ค่าเริ่ม 500: 501 แถว ⇒ TOO_MANY_ROWS · 500 ผ่าน · หน่วยตั้ง 10: 11 ⇒ TOO_MANY_ROWS ไม่มีชุด · 10 ผ่าน (rowCount 10)", async () => {
      codeR(await up("imp", "dmax", "DEPARTURES", csvBytes(D7_H, depRows(501)), "501.csv"), "TOO_MANY_ROWS", "501");
      okR(await up("imp", "dmax", "DEPARTURES", csvBytes(D7_H, depRows(500)), "500.csv"), "500");
      await setRaw(tA, "trips.import.maxRows", U.dmax, 10);
      try {
        const n0 = (await batchesOf(U.dmax)).length;
        codeR(await up("imp", "dmax", "DEPARTURES", csvBytes(D7_H, depRows(11, "02/02/2570")), "11.csv"), "TOO_MANY_ROWS", "11"); eq((await batchesOf(U.dmax)).length, n0, "ชุดใหม่");
        const ok10 = await up("imp", "dmax", "DEPARTURES", csvBytes(D7_H, depRows(10, "03/02/2570")), "10.csv"); okR(ok10, "10"); eq((await batchDb(String(ok10.batchId)))?.rowCount, 10, "rowCount");
      } finally { await unsetRaw(tA, "trips.import.maxRows", U.dmax); }
    });
    await st("FU-5", "[service] maxFileBytes หน่วย 10,000: ไฟล์ ~12 KB ⇒ FILE_TOO_LARGE ไม่มี FileAsset/ชุด · ~8 KB ผ่าน", async () => {
      await setRaw(tA, "trips.import.maxFileBytes", U.dmax, 10_000);
      try {
        const pad = (n: number) => csvBytes(D7_H, depRows(n, "04/02/2570").map((r) => [...r.slice(0, 5), "หมายเหตุยาวสำหรับเติมขนาดไฟล์"]));
        let big = pad(10), small = pad(10); for (let n = 10; big.length <= 12_000; n += 5) big = pad(n); for (let n = 10; pad(n + 5).length < 8_000; n += 5) small = pad(n + 5);
        const f0 = (await q(`SELECT 1 FROM "FileAsset" WHERE "tenantId" = $1`, [tA])).length, n0 = (await batchesOf(U.dmax)).length;
        codeR(await up("imp", "dmax", "DEPARTURES", big, "ใหญ่.csv"), "FILE_TOO_LARGE", `ใหญ่ ${big.length}`);
        eq([(await q(`SELECT 1 FROM "FileAsset" WHERE "tenantId" = $1`, [tA])).length, (await batchesOf(U.dmax)).length], [f0, n0], "ไฟล์/ชุด");
        okR(await up("imp", "dmax", "DEPARTURES", small, "เล็ก.csv"), `เล็ก ${small.length}`);
      } finally { await unsetRaw(tA, "trips.import.maxFileBytes", U.dmax); }
    });
    await st("FU-6", "[service] ผลอัปโหลด: batchId · duplicate false · sheets · headers 6 · samples · proposal (= mapping ที่เดา) · ฐาน: fileHash sha256 hex 64 · fileName · rowCount 3 · columnCount 6 · status DRAFT · createdById = ผู้อัป · ไฟล์ต้นฉบับเข้าที่เก็บ private ผ่าน put ที่ฉีด (fileId → FileAsset)", async () => {
      const p0 = PUTS.length; const r = await up("imp", "fu", "PRODUCTS", csvBytes(P7_H, [...P7_R, ["เกาะเฮ", "เช้า", "09:00", "3:00", "900", ""]]), "สินค้าใหม่.csv"); okR(r, "upload");
      eq([r.duplicate, Array.isArray(r.sheets), asArr(r.headers).length || (r.headers as unknown[])?.length, Array.isArray(r.samples) || !!asRec(r.samples), !!asRec(r.proposal)], [false, true, 6, true, true], "รูปผล");
      eq(asRec(r.proposal)?.["4"], "adultPrice", "proposal ช่องผู้ใหญ่");
      const b = await batchDb(String(r.batchId));
      eq([/^[0-9a-f]{64}$/.test(String(b?.fileHash)), b?.fileName, b?.rowCount, b?.columnCount, b?.status, b?.createdById, b?.kind], [true, "สินค้าใหม่.csv", 4, 6, "DRAFT", USR.imp, "PRODUCTS"], "แถวชุด");
      ok(PUTS.length > p0 && b?.fileId, `ไม่เก็บไฟล์ผ่าน put (${PUTS.length - p0} ครั้ง · fileId ${b?.fileId})`);
      eq((await q(`SELECT 1 FROM "FileAsset" WHERE id = $1 AND "tenantId" = $2`, [b.fileId, tA])).length, 1, "FileAsset");
    });
  });

  // ═══════════════ G เดาคอลัมน์ผ่านบริการ ═══════════════
  await group("G", "เดาคอลัมน์ guessTripImport + จับคู่ของผู้ใช้ (§4 · OD-2)", needSvc("uploadTripImport", "guessTripImport", "previewTripImport"), async () => {
    needFx();
    const guessOf = async (kind: string, headers: string[], row: string[]) => { const u = await up("imp", "pfmt", kind, csvBytes(headers, [row]), `g-${hex(3)}.csv`); okR(u, "upload"); const g = await gs("imp", "pfmt", u.batchId); okR(g, "guess"); return g; };
    await st("G-1", "[service] PRODUCTS หัวไทย §7 ⇒ mapping ตรงเฉลย · required = [adultPrice, productName] · ไม่มีช่องว่าง unmatched", async () => {
      const g = await guessOf("PRODUCTS", P7_H, P7_R[0]);
      eq(g.mapping, { 0: "productName", 1: "option", 2: "time", 3: "duration", 4: "adultPrice", 5: "childPrice" }, "mapping");
      eq((g.required as unknown[] ?? []).map(String).sort(), PROD_REQ, "required"); ok(Array.isArray(g.unmatched), `unmatched: ${fmt(g.unmatched)}`);
    });
    await st("G-2", "[service] คำพ้องอังกฤษ/ไทย: Tour Option Time Duration Adult Child SKU ⇒ productName option time duration adultPrice childPrice productCode · 'โปรแกรม' 'รหัส' ⇒ productName productCode · 'product' ⇒ productName", async () => {
      eq((await guessOf("PRODUCTS", ["Tour", "Option", "Time", "Duration", "Adult", "Child", "SKU"], ["Phi Phi", "Full", "08:30", "8:00", "2500", "1800", "PP1"])).mapping,
        { 0: "productName", 1: "option", 2: "time", 3: "duration", 4: "adultPrice", 5: "childPrice", 6: "productCode" }, "อังกฤษ");
      eq((await guessOf("PRODUCTS", ["โปรแกรม", "รหัส", "ผู้ใหญ่"], ["พีพี", "PP2", "2500"])).mapping, { 0: "productName", 1: "productCode", 2: "adultPrice" }, "ไทย");
      eq((await guessOf("PRODUCTS", ["product", "adult"], ["พีพี", "2500"])).mapping, { 0: "productName", 1: "adultPrice" }, "product");
    });
    await st("G-3", "[service] DEPARTURES หัว §7 ⇒ product option date time capacity minPax · อังกฤษ product date time seats ⇒ product date time capacity · 'จำนวนที่' 'capacity' ⇒ capacity", async () => {
      eq((await guessOf("DEPARTURES", D7_H, ["เกาะพีพี", "เต็มวัน", "15/01/2570", "08:30", "40", "10"])).mapping, { 0: "product", 1: "option", 2: "date", 3: "time", 4: "capacity", 5: "minPax" }, "ไทย");
      eq((await guessOf("DEPARTURES", ["product", "date", "time", "seats"], ["พีพี", "15/01/2570", "08:30", "40"])).mapping, { 0: "product", 1: "date", 2: "time", 3: "capacity" }, "อังกฤษ");
      eq((await guessOf("DEPARTURES", ["วันเดินทาง", "จำนวนที่"], ["15/01/2570", "40"])).mapping, { 0: "date", 1: "capacity" }, "จำนวนที่");
      eq((await guessOf("DEPARTURES", ["capacity", "date"], ["40", "15/01/2570"])).mapping, { 0: "capacity", 1: "date" }, "capacity");
    });
    await st("G-4", "[service] PDPA: หัว passport · 'Passport No' · บัตรประชาชน · แพ้ · โรค ⇒ IGNORE บังคับ · ช่องเดียวกันใช้ครั้งเดียว (ผู้ใหญ่ซ้ำ ⇒ คอลัมน์หลังไม่จับ) · หัวไม่รู้จัก ⇒ ไม่จับคู่", async () => {
      const m = asRec((await guessOf("PRODUCTS", ["ชื่อทัวร์", "passport", "Passport No", "บัตรประชาชน", "แพ้", "โรค", "ผู้ใหญ่", "ผู้ใหญ่", "สีเรือ"], ["พีพี", "AA1234567", "AB7654321", "1103700000001", "กุ้ง", "หอบ", "2500", "2600", "ฟ้า"])).mapping) ?? {};
      eq([m["1"], m["2"], m["3"], m["4"], m["5"]], ["IGNORE", "IGNORE", "IGNORE", "IGNORE", "IGNORE"], "PDPA");
      eq([m["0"], m["6"]], ["productName", "adultPrice"], "จับคู่"); ok(m["7"] === undefined || m["7"] === "IGNORE", `ผู้ใหญ่ซ้ำ: ${m["7"]}`); ok(m["8"] === undefined || m["8"] === "IGNORE", `สีเรือ: ${m["8"]}`);
    });
    await st("G-5", "[service] ผู้ใช้จับคู่เอง: หัว 'คอลัมน์ A/B/C' เดาไม่ได้ ⇒ ส่ง mapping เอง ⇒ ตรวจแห้งได้ (แถว CREATE) · ขาดช่องบังคับ ⇒ MAPPING_INCOMPLETE · ช่องเดียวสองคอลัมน์ ⇒ INVALID_INPUT", async () => {
      const u = await up("imp", "pfmt", "PRODUCTS", csvBytes(["คอลัมน์ A", "คอลัมน์ B", "คอลัมน์ C"], [["เกาะไม้ท่อน", "เช้า", "1200"]]), "เอง.csv"); okR(u, "upload");
      const g = await gs("imp", "pfmt", u.batchId); okR(g, "guess"); eq(Object.values(asRec(g.mapping) ?? {}).filter((v) => v !== "IGNORE"), [], "เดาไม่ได้");
      const p = await pv("imp", "pfmt", u.batchId, { 0: "productName", 1: "option", 2: "adultPrice" }); okR(p, "preview เอง"); eq(rowOf(p, 1)?.action, "CREATE", "แถว 1");
      const miss = await pv("imp", "pfmt", u.batchId, { 0: "productName", 1: "option" }); codeR(miss, "MAPPING_INCOMPLETE", "ขาด adultPrice"); reasonsOk(miss, "MAPPING_INCOMPLETE");
      codeR(await pv("imp", "pfmt", u.batchId, { 0: "productName", 1: "productName", 2: "adultPrice" }), "INVALID_INPUT", "ช่องซ้ำ");
      codeR(await pv("imp", "pfmt", u.batchId, { 0: "productName", 2: "adultPrice", 7: "option" }), "INVALID_INPUT", "คอลัมน์ไม่มีจริง");
    });
  });

  // ═══════════════ PV ตรวจแห้ง ═══════════════
  await group("PV", "ตรวจแห้ง previewTripImport (§1 · §7 · OD-3 OD-4 OD-9)", needSvc("uploadTripImport", "guessTripImport", "previewTripImport", "applyTripImport"), async () => {
    needFx();
    await st("PV-1", "[service] ไฟล์สินค้า §7: summary rows 3 · mustFix 1 · ready+warn 2 · แถว 1–2 CREATE · แถว 3 MUST_FIX (ราคา 'abc' + ชื่อเป็นสูตร) ทุกเหตุมี reason ไทย + reasonEn · ชื่อสะท้อนกลับเป็นกลาง", async () => {
      const { p } = await flowPv("imp", "pm", "PRODUCTS", P7, "สินค้า §7.csv");
      const s = asRec(p.summary) ?? {}; eq([s.rows, s.mustFix, Number(s.ready) + Number(s.warn)], [3, 1, 2], "summary");
      eq([rowOf(p, 1)?.action, rowOf(p, 2)?.action, rowOf(p, 3)?.severity], ["CREATE", "CREATE", "MUST_FIX"], "แถว");
      const is3 = issuesOf(rowOf(p, 3)); ok(is3.length >= 1, "แถว 3 ไม่มีเหตุ"); for (const i of is3) reasonsOk(i, `issue ${i.code}`);
      ok(typeof p.previewHash === "string" && (p.previewHash as string).length >= 16, `previewHash: ${p.previewHash}`);
      ok(!/(^|[^'])=HYPERLINK/.test(JSON.stringify(p)), "ค่าสูตรสะท้อนกลับไม่เป็นกลาง");
    });
    await st("PV-2", "[service] ไฟล์รอบ §7 (XLSX 8 แถว): 1 CREATE · 2 SKIP_EXISTS (ซ้ำในไฟล์) · 3 MUST_FIX วันไม่มีจริง · 4 CREATE (10 ธ.ค. หลังวันนี้) · 5 MUST_FIX ขั้นต่ำ>ที่นั่ง · 6 MUST_FIX PAST_DEPARTURE · 7 MUST_FIX เกินขอบฟ้า · 8 MUST_FIX ไม่มีสินค้า", async () => {
      const { p } = await flowPv("imp", "dm", "DEPARTURES", D7, "รอบ §7.xlsx");
      eq([1, 2, 3, 4, 5, 6, 7, 8].map((n) => rowOf(p, n)?.action === "CREATE" || rowOf(p, n)?.action === "SKIP_EXISTS" ? rowOf(p, n)?.action : rowOf(p, n)?.severity),
        ["CREATE", "SKIP_EXISTS", "MUST_FIX", "CREATE", "MUST_FIX", "MUST_FIX", "MUST_FIX", "MUST_FIX"], "ผลต่อแถว");
      ok(issueCodes(rowOf(p, 6)).includes("PAST_DEPARTURE"), `แถว 6: ${fmt(issueCodes(rowOf(p, 6)))}`);
      for (const n of [3, 5, 7, 8]) for (const i of issuesOf(rowOf(p, n))) reasonsOk(i, `แถว ${n} ${i.code}`);
      eq(asRec(p.summary)?.rows, 8, "summary.rows");
    });
    await st("PV-3", "[service] ตรวจแห้งไม่เขียนอะไรนอกตารางนำเข้า: ลายนิ้วมือก่อน/หลัง preview ต่างได้แค่ TripImportBatch/TripImportRow · อัปโหลดต่างได้แค่ TripImportBatch/TripImportRow/FileAsset/AuditLog/OutboxEvent", async () => {
      const f0 = await fingerprint([tA]);
      const u = await up("imp", "dpv", "DEPARTURES", D7_CLEAN, "รอบ-fp.xlsx"); okR(u, "upload");
      const f1 = await fingerprint([tA]); eq(fpTables(fpDiff(f0, f1)).filter((t) => !["TripImportBatch", "TripImportRow", "FileAsset", "AuditLog", "OutboxEvent"].includes(t)), [], "อัปโหลดเขียน");
      const g = await gs("imp", "dpv", u.batchId); okR(g, "guess");
      const p = await pv("imp", "dpv", u.batchId, g.mapping); okR(p, "preview");
      eq(fpTables(fpDiff(f1, await fingerprint([tA]))).filter((t) => !["TripImportBatch", "TripImportRow"].includes(t)), [], "ตรวจแห้งเขียน");
    });
    await st("PV-4", "[service] previewHash: ข้อมูลเดิม/mapping เดิม ⇒ เท่าเดิม · เปลี่ยน dateFormat/onExisting ⇒ เปลี่ยน", async () => {
      const b = (await batchesOf(U.dpv)).at(-1); ok(b, "ไม่มีชุด"); const g = await gs("imp", "dpv", b.id);
      const h = async (o: Rec = {}) => String((await pv("imp", "dpv", b.id, g.mapping, o)).previewHash);
      const h1 = await h(), h2 = await h(), h3 = await h({ dateFormat: "CE_DMY" }), h4 = await h({ onExisting: "BLOCK" });
      eq([h1 === h2, h1 !== h3, h1 !== h4], [true, true, true], `hash ${h1}/${h2}/${h3}/${h4}`);
    });
    await st("PV-5", "[service] วันที่หลายรูป (BE_DMY): '2027-01-20' · '๒๐/๐๑/๒๕๗๐' (เลขไทย) · Excel serial · '21/1/70' ⇒ ไม่ติด MUST_FIX · '20/01/2027' ใน BE_DMY ⇒ MUST_FIX แต่ใน CE_DMY ⇒ ผ่าน · '03/04/2570' (สลับได้) ⇒ WARN · ที่นั่ง '๔๐' ผ่าน", async () => {
      const serial = String(Math.round((Date.parse("2027-01-22T00:00:00Z") - Date.UTC(1899, 11, 30)) / DAY));
      const rows = [["เกาะพีพี", "เต็มวัน", "2027-01-20", "07:00", "40", ""], ["เกาะพีพี", "เต็มวัน", "๒๐/๐๑/๒๕๗๐", "07:30", "๔๐", ""], ["เกาะพีพี", "เต็มวัน", serial, "08:00", "40", ""],
        ["เกาะพีพี", "เต็มวัน", "21/1/70", "08:30", "40", ""], ["เกาะพีพี", "เต็มวัน", "20/01/2027", "09:00", "40", ""], ["เกาะพีพี", "เต็มวัน", "03/04/2570", "09:30", "40", ""]];
      const { p, u, g } = await flowPv("imp", "dfmt", "DEPARTURES", csvBytes(D7_H, rows), "วันที่.csv");
      eq([1, 2, 3, 4].map((n) => rowOf(p, n)?.severity !== "MUST_FIX"), [true, true, true, true], `แถว 1–4: ${fmt(pvRows(p).map((r) => [r.rowNo, r.severity, issueCodes(r)]))}`);
      eq(rowOf(p, 5)?.severity, "MUST_FIX", "ปี ค.ศ. ใน BE_DMY"); eq(rowOf(p, 6)?.severity, "WARN", "วันสลับได้");
      const ce = await pv("imp", "dfmt", u.batchId, g.mapping, { dateFormat: "CE_DMY" }); okR(ce, "CE_DMY"); ok(rowOf(ce, 5)?.severity !== "MUST_FIX", `CE_DMY แถว 5: ${fmt(rowOf(ce, 5))}`);
    });
    await st("PV-6", "[service] ราคา: '4,500.00' '฿4500' '4500 บาท' '๔๕๐๐' ⇒ ผ่าน · '4.505' '-100' 'สี่พัน' ⇒ MUST_FIX", async () => {
      const rows = ["4,500.00", "฿4500", "4500 บาท", "๔๕๐๐", "4.505", "-100", "สี่พัน"].map((v, i) => [`ทัวร์ราคา ${i}`, "เช้า", "08:00", "3:00", v, ""]);
      const { p } = await flowPv("imp", "pfmt", "PRODUCTS", csvBytes(P7_H, rows), "ราคา.csv");
      eq([1, 2, 3, 4, 5, 6, 7].map((n) => rowOf(p, n)?.severity === "MUST_FIX"), [false, false, false, false, true, true, true], `แถว: ${fmt(pvRows(p).map((r) => [r.rowNo, r.severity]))}`);
    });
    await st("PV-7", "[service] rows คืนไม่เกิน 200 แถวแรก · summary.rows นับทั้งไฟล์ (205)", async () => {
      const { p } = await flowPv("imp", "dpv", "DEPARTURES", csvBytes(D7_H, depRows(205, "05/02/2570")), "205.csv");
      eq([asRec(p.summary)?.rows, pvRows(p).length <= 200, Number(pvRows(p)[0]?.rowNo)], [205, true, 1], "rows");
    });
    await st("PV-8", "[service] มีแถว MUST_FIX ⇒ applyTripImport = HAS_MUST_FIX ไม่สร้างอะไร (ไม่มีสินค้าใหม่) · skipRows [3] (OD-4) ⇒ แถว 3 SKIPPED · mustFix 0", async () => {
      const b = (await batchesOf(U.pm)).at(-1); ok(b, "ไม่มีชุด PV-1"); const g = await gs("imp", "pm", b.id);
      const p = await pv("imp", "pm", b.id, g.mapping); const n0 = (await prodsOf(U.pm)).length;
      const a = await ap("imp", "pm", b.id, p.previewHash, idk()); codeR(a, "HAS_MUST_FIX", "apply"); reasonsOk(a, "HAS_MUST_FIX"); eq((await prodsOf(U.pm)).length, n0, "สินค้าใหม่");
      const s = await pv("imp", "pm", b.id, g.mapping, { skipRows: [3] }); okR(s, "skipRows"); eq([rowOf(s, 3)?.action, asRec(s.summary)?.mustFix], ["SKIPPED", 0], "ข้ามแถว 3");
    });
    await st("PV-9", "[service] เซลล์ 1,001 ตัวอักษร ⇒ แถว MUST_FIX รหัส CELL_TOO_LONG (อัปโหลดสำเร็จ ไม่ 500) · ไฟล์มี \\u0000/U+202E อัปโหลด/ตรวจแห้งสำเร็จ แถวไม่ติด MUST_FIX", async () => {
      const { p } = await flowPv("imp", "pctl", "PRODUCTS", csvBytes(P7_H, [["ก".repeat(1001), "เช้า", "08:00", "3:00", "900", ""]]), "ยาว.csv");
      ok(issueCodes(rowOf(p, 1)).includes("CELL_TOO_LONG") && rowOf(p, 1)?.severity === "MUST_FIX", `แถว: ${fmt(rowOf(p, 1))}`);
      const c = await flowPv("imp", "pctl", "PRODUCTS", csvBytes(P7_H, [[`เกาะ\u0000ราชา\u202E`, `เช้า\u200B`, "08:00", "3:00", "900", ""]]), "ควบคุม.csv");
      ok(rowOf(c.p, 1)?.severity !== "MUST_FIX", `แถว: ${fmt(rowOf(c.p, 1))}`); ok(!CTRL_RE.test(JSON.stringify(c.p).replace(/\\u[0-9a-f]{4}/gi, (m) => String.fromCharCode(parseInt(m.slice(2), 16)))), "พรีวิวยังมีอักขระควบคุม");
    });
    // ORACLE-EDIT T1.10a รอบ 0b (มติผู้คุมรอบ 2): วันที่ชื่อเดือนไทยผ่านตรวจแห้ง
    await st("PV-10", "[service] วันที่ชื่อเดือนไทย: '15 ม.ค. 2570' · '16 มกราคม 2570' · '17 ม.ค. 2027' ⇒ CREATE ไม่ติด MUST_FIX · ปี 2 หลัก '18 ม.ค. 70' ⇒ MUST_FIX เหตุไทย + reasonEn (อ่านเข้าใจ ไม่ใช่ 500)", async () => {
      const rows = [["เกาะพีพี", "เต็มวัน", "15 ม.ค. 2570", "06:00", "30", ""], ["เกาะพีพี", "เต็มวัน", "16 มกราคม 2570", "06:00", "30", ""], ["เกาะพีพี", "เต็มวัน", "17 ม.ค. 2027", "06:00", "30", ""], ["เกาะพีพี", "เต็มวัน", "18 ม.ค. 70", "06:00", "30", ""]];
      const { p } = await flowPv("imp", "dfmt", "DEPARTURES", csvBytes(D7_H, rows), "เดือนไทย.csv");
      eq([1, 2, 3].map((n) => rowOf(p, n)?.action), ["CREATE", "CREATE", "CREATE"], `แถว 1–3: ${fmt(pvRows(p).map((r) => [r.rowNo, r.action, r.severity, issueCodes(r)]))}`);
      eq(rowOf(p, 4)?.severity, "MUST_FIX", "ปี 2 หลัก"); ok(issuesOf(rowOf(p, 4)).length > 0, "แถว 4 ไม่มีเหตุ"); for (const i of issuesOf(rowOf(p, 4))) reasonsOk(i, `แถว 4 ${i.code}`);
    });
  });

  // ═══════════════ AP ยืนยัน ═══════════════
  await group("AP", "ยืนยัน applyTripImport (§6 · มติ ≤100/คำขอ · B4 · M6 · OD-5)", needSvc("uploadTripImport", "guessTripImport", "previewTripImport", "applyTripImport"), async () => {
    needFx();
    await st("AP-1", "[service] สินค้า §7 (2 แถวสะอาด): สินค้า 1 ชิ้น DRAFT 'เกาะพีพี' TOUR · ตัวเลือก เต็มวัน 480 / ครึ่งวัน 240 · ราคา ADULT 250000/150000 · CHILD 180000 (เลขไทย) เฉพาะเต็มวัน · ผ่าน createProduct/createOption/setPrice · ชุด APPLIED · แถว DONE มี refId · audit trips.import.applied", async () => {
      const f = await flowAp("imp", "pm", "PRODUCTS", P7_CLEAN, "สินค้าสะอาด.csv");
      const ps = (await prodsOf(U.pm)).filter((x) => thOf(x.title) === "เกาะพีพี"); eq(ps.map((x) => [x.status, x.productType]), [["DRAFT", "TOUR"]], "สินค้า");
      const os = await optsOf(ps[0].id); eq(os.map((o) => [thOf(o.name), o.durationMin]), [["เต็มวัน", 480], ["ครึ่งวัน", 240]], "ตัวเลือก");
      const oid = (n: string) => os.find((o) => thOf(o.name) === n)?.id;
      const pr = (await pricesOf(ps[0].id)).map((x) => `${x.code}|${x.optionId === oid("เต็มวัน") ? "เต็มวัน" : x.optionId === oid("ครึ่งวัน") ? "ครึ่งวัน" : x.optionId}|${x.amountMinor}`).sort();
      eq(pr, ["ADULT|ครึ่งวัน|150000", "ADULT|เต็มวัน|250000", "CHILD|เต็มวัน|180000"], "ราคา");
      const b = await batchDb(f.batchId); eq([b.status, !!b.committedAt], ["APPLIED", true], "ชุด");
      const rs = await rowsDb(f.batchId); eq(rs.map((r: Any) => [r.rowNo, r.status, !!r.refId]), [[1, "DONE", true], [2, "DONE", true]], "แถว");
      ok((await auditOf(tA, "trips.import.applied")).length >= 1, "ไม่มี audit trips.import.applied");
      ok((await auditOf(tA, "trips.import.uploaded")).length >= 1, "ไม่มี audit trips.import.uploaded");
    });
    await st("AP-2", "[service] รอบ §7 (XLSX สะอาด 3 แถว · ที่นั่งเป็นสูตร): รอบ 2 รอบผ่าน createDeparture — 2027-01-15 01:30Z cap 40 min 10 · 2026-12-10 01:30Z cap 40 · แถว 2 SKIP_EXISTS ไม่สร้าง · idemKey = imp_<batchId>_<rowNo> ทุกแถว (B4)", async () => {
      const f = await flowAp("imp", "da", "DEPARTURES", D7_CLEAN, "รอบสะอาด.xlsx");
      const ds = (await depsOf(U.da)).filter((d) => d.status !== "CANCELLED");
      eq(ds.map((d) => [iso(d.startsAt), d.capacity, d.optionId === PP.da.oid]), [[S1210, 40, true], [S0115, 40, true]], "รอบ");
      eq(ds.find((d) => iso(d.startsAt) === S0115)?.minPax, 10, "ขั้นต่ำ");
      const rs = await rowsDb(f.batchId);
      eq(rs.map((r: Any) => [r.rowNo, r.action, r.status]), [[1, "CREATE", "DONE"], [2, "SKIP_EXISTS", rs[1]?.status], [3, "CREATE", "DONE"]], "แถว");
      ok(rs[1]?.status !== "DONE" || !rs[1]?.refId || rs[1].refId === ds.find((d) => iso(d.startsAt) === S0115)?.id, "แถวข้ามชี้รอบอื่น");
      eq(rs.map((r: Any) => r.idemKey), rs.map((r: Any) => `imp_${f.batchId}_${r.rowNo}`), "idemKey");
      eq(new Set(rs.filter((r: Any) => r.status === "DONE").map((r: Any) => r.refId)).size, 2, "refId ไม่ซ้ำ");
    });
    await st("AP-3", "[service] ยืนยันซ้ำ (ชุด APPLIED · คีย์เดิม/คีย์ใหม่) ⇒ ok APPLIED ผลเดิม ไม่มีรอบใหม่", async () => {
      const b = (await batchesOf(U.da)).at(-1); const n0 = (await depsOf(U.da)).length;
      const a1 = await ap("imp", "da", b.id, b.previewHash, idk()), a2 = await ap("imp", "da", b.id, b.previewHash, idk());
      eq([codeOf(a1), a1.status, codeOf(a2), a2.status, (await depsOf(U.da)).length], ["OK", "APPLIED", "OK", "APPLIED", n0], "ซ้ำ");
    });
    await st("AP-4", "[service] ยืนยันพร้อมกัน 2 ทาง (คนละคีย์) ⇒ ผล ⊆ {ok, BUSY} อย่างน้อย 1 ok · สร้างรอบครั้งเดียว (2 รอบ) · ชุด APPLIED", async () => {
      const f = await flowPv("imp", "dc", "DEPARTURES", D7_CLEAN, "พร้อมกัน.xlsx");
      const rs = await Promise.all([ap("imp", "dc", f.batchId, f.p.previewHash, idk()), ap("imp2", "dc", f.batchId, f.p.previewHash, idk())]);
      const cs = rs.map((r) => codeOf(r)); ok(cs.every((c) => c === "OK" || c === "BUSY") && cs.includes("OK"), `ผล: ${fmt(rs)}`);
      let b = await batchDb(f.batchId); for (let i = 0; i < 3 && b.status !== "APPLIED"; i++) { await ap("imp", "dc", f.batchId, f.p.previewHash, idk()); b = await batchDb(f.batchId); }
      eq([(await depsOf(U.dc)).length, b.status], [2, "APPLIED"], "รอบ/สถานะ");
    });
    await st("AP-5", "[service] ทีละ ≤ 100 แถว (มติ M8): 105 แถว ⇒ ครั้งแรก APPLYING done ≤ 100 (= แถว DONE ในฐาน) · claim มีชีวิต + คีย์อื่น ⇒ BUSY · คีย์เดิมทำต่อ ⇒ APPLIED done 105 · รอบ 105 ไม่ซ้ำ", async () => {
      const f = await flowPv("imp", "dk", "DEPARTURES", csvBytes(D7_H, depRows(105)), "105.csv"); const key = idk();
      const a1 = await ap("imp", "dk", f.batchId, f.p.previewHash, key); okR(a1, "ครั้งแรก");
      const done1 = (await rowsDb(f.batchId)).filter((r: Any) => r.status === "DONE").length;
      eq([a1.status, done1 <= 100, done1 > 0, a1.done], ["APPLYING", true, true, done1], "ครั้งแรก");
      await q(`UPDATE "TripImportBatch" SET "claimUntil" = '2100-01-01' WHERE id = $1`, [f.batchId]); // ORACLE-EDIT รอบตรวจซ้ำ (มติรอบ 3 N6): ไม่แตะ claimToken — คีย์เดิมรับช่วงได้เมื่อไม่มีตัวรัน
      codeR(await ap("imp2", "dk", f.batchId, f.p.previewHash, idk()), "BUSY", "คีย์อื่นระหว่าง claim");
      let a: Rec = {}; for (let i = 0; i < 3; i++) { a = await ap("imp", "dk", f.batchId, f.p.previewHash, key); if (a.status !== "APPLYING") break; }
      okR(a, "ทำต่อ"); eq([a.status, a.done, (await depsOf(U.dk)).length, (await rowsDb(f.batchId)).filter((r: Any) => r.status === "DONE").length], ["APPLIED", 105, 105, 105], "ครบ");
    });
    await st("AP-6", "[service] ข้อมูลเปลี่ยนหลังตรวจแห้ง (สร้างรอบของแถว 1 ด้วยมือ) ⇒ STALE_PREVIEW ไม่สร้างอะไร · ตรวจแห้งใหม่ ⇒ แถว 1 SKIP_EXISTS ยืนยันได้ (รอบรวม 2)", async () => {
      const f = await flowPv("imp", "ds", "DEPARTURES", D7_CLEAN, "stale.xlsx");
      okR(await ext("createDeparture", C("owner"), { unitId: U.ds, productId: PP.ds.pid, optionId: PP.ds.oid, localDate: "2027-01-15", departTimeMin: 510, capacity: 40 }, { now: NOW0 }), "สร้างมือ");
      const a = await ap("imp", "ds", f.batchId, f.p.previewHash, idk()); codeR(a, "STALE_PREVIEW", "apply"); reasonsOk(a, "STALE_PREVIEW");
      eq([(await depsOf(U.ds)).length, (await rowsDb(f.batchId)).filter((r: Any) => r.status === "DONE").length], [1, 0], "ไม่สร้าง");
      const p2 = await pv("imp", "ds", f.batchId, f.g.mapping); eq(rowOf(p2, 1)?.action, "SKIP_EXISTS", "แถว 1 ใหม่");
      const a2 = await ap("imp", "ds", f.batchId, p2.previewHash, idk()); okR(a2, "apply ใหม่"); eq((await depsOf(U.ds)).length, 2, "รอบรวม");
    });
    await st("AP-7", "[service] แถวล้มระหว่างทาง (ฉีดล้มการเขียนรอบ 15 ม.ค.) ⇒ แถวนั้น FAILED พร้อมเหตุ · ชุด APPLIED failed 1 · แถวอื่น DONE · audit trips.import.row.failed", async () => {
      const f = await flowPv("imp", "df", "DEPARTURES", D7_CLEAN, "fail.xlsx");
      const off = await inject("TripDeparture", tA, `NEW."unitId" = '${U.df}' AND NEW."localDate" = '2027-01-15'`, "INSERT");
      let a: Rec; try { a = await ap("imp", "df", f.batchId, f.p.previewHash, idk()); } finally { await off(); }
      okR(a, "apply"); eq([a.status, a.failed], ["APPLIED", 1], "ผล");
      const rs = await rowsDb(f.batchId); eq([rs[0]?.status, rs[2]?.status], ["FAILED", "DONE"], "แถว");
      ok(asArr(rs[0]?.issues).length > 0 || asRec(rs[0]?.issues), `แถว FAILED ไม่มีเหตุ: ${fmt(rs[0]?.issues)}`);
      eq((await depsOf(U.df)).map((d) => iso(d.startsAt)), [S1210], "รอบที่สร้าง"); ok((await auditOf(tA, "trips.import.row.failed")).length >= 1, "ไม่มี audit row.failed");
    });
    await st("AP-8", "[service] ล้มกลางแถวหลังบริการ commit ก่อนจดผล (ฉีดล้มการเขียน TripImportRow แถว 2) → claim หมดอายุ → พนักงานคนที่ 2 ทำต่อ ⇒ ไม่มีรอบซ้ำ · แถวครบ DONE ชี้รอบเดียวกัน (ไม่มีรอบกำพร้า) · ทุกรอบสร้างในนามผู้เริ่มชุด (audit actor)", async () => {
      const rows = depRows(4, "06/02/2570"); const f = await flowPv("imp", "dx", "DEPARTURES", csvBytes(D7_H, rows), "crash.csv");
      const off = await inject("TripImportRow", tA, `NEW."batchId" = '${f.batchId}' AND NEW."rowNo" = 2 AND NEW.status <> 'PLANNED'`, "UPDATE"); // ORACLE-EDIT รอบตรวจซ้ำ (มติรอบ 3 N4): ล้มเฉพาะตอนจดผล (หลังบริการ commit) — การจด attemptAt ผ่านได้
      let a1: Rec; try { a1 = await ap("imp", "dx", f.batchId, f.p.previewHash, idk()); } finally { await off(); }
      INFO.push(`AP-8 ผลครั้งล้ม: ${codeOf(a1)} ${fmt(a1).slice(0, 120)}`);
      await q(`UPDATE "TripImportBatch" SET "claimUntil" = '2000-01-01' WHERE id = $1 AND status = 'APPLYING'`, [f.batchId]);
      let a: Rec = {}; for (let i = 0; i < 3; i++) { a = await ap("imp2", "dx", f.batchId, f.p.previewHash, idk()); if (a.status !== "APPLYING") break; }
      okR(a, "ทำต่อ"); eq(a.status, "APPLIED", "สถานะ");
      const ds = (await depsOf(U.dx)).filter((d) => d.status !== "CANCELLED"); const rs = await rowsDb(f.batchId);
      eq([ds.length, rs.map((r: Any) => r.status)], [4, ["DONE", "DONE", "DONE", "DONE"]], "รอบ/แถว");
      eq([...new Set(rs.map((r: Any) => r.refId))].sort(), ds.map((d) => d.id).sort(), "refId = รอบทั้งหมด");
      const actors = (await auditOf(tA, "trips.departure.create")).filter((x) => ds.some((d) => d.id === x.targetId)).map((x) => x.actorId);
      eq([actors.length, [...new Set(actors)]], [4, [USR.imp]], "ผู้กระทำ");
      ok((await auditOf(tA, "trips.import.resumed")).some((x) => x.targetId === f.batchId), "ไม่มี audit trips.import.resumed (มติรอบ 3)"); // ORACLE-EDIT รอบตรวจซ้ำ
    });
    await st("AP-9", "[service] ผู้เริ่มชุดไม่ใช่สมาชิกแล้ว (103 แถว · ค้าง APPLYING · claim หมดอายุ) ⇒ ผู้อื่นทำต่อ ok:false ไม่สร้างรอบเพิ่ม · ย้อนชุดค้างได้ (M6): 100 รอบ CANCELLED · แถวที่ยังไม่ทำ SKIPPED (OD-6) · ชุด UNDONE", async () => {
      const f = await flowPv("imp3", "dg", "DEPARTURES", csvBytes(D7_H, depRows(103, "07/02/2570")), "gone.csv");
      const a1 = await ap("imp3", "dg", f.batchId, f.p.previewHash, idk()); okR(a1, "ครั้งแรก"); eq(a1.status, "APPLYING", "ค้าง");
      const n1 = (await depsOf(U.dg)).length; const done1 = (await rowsDb(f.batchId)).filter((r: Any) => r.status === "DONE").length;
      await q(`DELETE FROM "Membership" WHERE "userId" = $1 AND "tenantId" = $2`, [USR.imp3, tA]);
      await q(`UPDATE "TripImportBatch" SET "claimUntil" = '2000-01-01' WHERE id = $1`, [f.batchId]);
      const a2 = await ap("imp2", "dg", f.batchId, f.p.previewHash, idk()); ok(a2.ok === false, `ทำต่อแทนผู้ออกไปแล้วได้: ${fmt(a2)}`); eq((await depsOf(U.dg)).length, n1, "รอบเพิ่ม");
      const u = await ud("imp2", "dg", f.batchId); okR(u, "ย้อน"); eq(u.status, "UNDONE", "ผลย้อน");
      const ds = await depsOf(U.dg); eq([ds.length, ds.every((d) => d.status === "CANCELLED")], [done1, true], "รอบหลังย้อน");
      const rs = await rowsDb(f.batchId); eq([rs.filter((r: Any) => r.status === "UNDONE").length, rs.filter((r: Any) => r.status === "SKIPPED").length], [done1, 103 - done1], "แถว");
      eq((await batchDb(f.batchId)).status, "UNDONE", "ชุด");
    });
    await st("AP-10", "[service] ชื่อมีอักขระควบคุม (\\u0000 U+202E U+200B) ⇒ สินค้าที่สร้างชื่อ 'เกาะราชา' ตัวเลือก 'เช้า' (ไม่ 500)", async () => {
      await flowAp("imp", "pctl", "PRODUCTS", csvBytes(P7_H, [[`เกาะ\u0000ราชา\u202E`, `เช้า\u200B`, "08:00", "3:00", "900", ""]]), "ควบคุม2.csv");
      const ps = (await prodsOf(U.pctl)).filter((x) => thOf(x.title).startsWith("เกาะ")); eq(ps.map((x) => thOf(x.title)), ["เกาะราชา"], "ชื่อ");
      eq((await optsOf(ps[0].id)).map((o) => thOf(o.name)), ["เช้า"], "ตัวเลือก");
    });
  });

  // ═══════════════ DU กันซ้ำข้ามชุด ═══════════════
  await group("DU", "กันซ้ำ: ไฟล์เดิม (sha256) · แก้ 1 เซลล์แล้วอัปใหม่ (M5) · onExisting", needSvc("uploadTripImport", "guessTripImport", "previewTripImport", "applyTripImport"), async () => {
    needFx();
    await st("DU-1", "[service] ไฟล์เดิมชนิดเดิมหน่วยเดิม ⇒ ชุดเดิม duplicate:true · พร้อมกัน 2 ทาง ⇒ ชุดเดียวในฐาน · ไฟล์เดิมคนละชนิด ⇒ คนละชุด", async () => {
      const bytes = csvBytes(P7_H, [["เกาะซ้ำ", "เช้า", "08:00", "3:00", "900", ""]]);
      const a = await up("imp", "pdu", "PRODUCTS", bytes, "ซ้ำ.csv"); okR(a, "ครั้งแรก");
      const b = await up("imp", "pdu", "PRODUCTS", bytes, "ซ้ำ (1).csv"); okR(b, "ครั้งสอง"); eq([b.batchId, b.duplicate], [a.batchId, true], "ชุดเดิม");
      const bytes2 = csvBytes(P7_H, [["เกาะซ้ำสอง", "เช้า", "08:00", "3:00", "900", ""]]);
      const rs = await Promise.all([up("imp", "pdu", "PRODUCTS", bytes2, "x.csv"), up("imp2", "pdu", "PRODUCTS", bytes2, "x.csv")]);
      ok(rs.every((r) => r.ok === true || r.code === "BUSY"), `พร้อมกัน: ${fmt(rs)}`);
      eq((await q(`SELECT 1 FROM "TripImportBatch" WHERE "unitId" = $1 AND kind = 'PRODUCTS'`, [U.pdu])).length, 2, "จำนวนชุด");
      const c = await up("imp", "pdu", "DEPARTURES", bytes, "ซ้ำ.csv"); okR(c, "ชนิดอื่น"); ok(c.batchId !== a.batchId, "ชนิดอื่นได้ชุดเดิม");
    });
    await st("DU-2", "[service] สินค้า: นำเข้าแล้วแก้ 1 เซลล์ (ราคาเด็ก) อัปใหม่ ⇒ ชุดใหม่ · ตรวจแห้งแถวเดิม SKIP_EXISTS · ยืนยันแล้วไม่มีสินค้า/ตัวเลือก/ราคาใหม่", async () => {
      await flowAp("imp", "pdu", "PRODUCTS", P7_CLEAN, "สินค้า.csv");
      const ps0 = await prodsOf(U.pdu); const o0 = (await Promise.all(ps0.map((p) => optsOf(p.id)))).flat().length; const pr0 = (await Promise.all(ps0.map((p) => pricesOf(p.id)))).flat().length;
      const edited = csvBytes(P7_H, [[...P7_R[0].slice(0, 5), "๑๙๐๐"], P7_R[1]]);
      const f = await flowPv("imp", "pdu", "PRODUCTS", edited, "สินค้า (แก้).csv"); ok(f.u.duplicate !== true, "ไฟล์แก้แล้วต้องเป็นชุดใหม่");
      eq([rowOf(f.p, 1)?.action, rowOf(f.p, 2)?.action], ["SKIP_EXISTS", "SKIP_EXISTS"], "แถว");
      const a = await ap("imp", "pdu", f.batchId, f.p.previewHash, idk()); okR(a, "apply");
      const ps1 = await prodsOf(U.pdu);
      eq([ps1.length, (await Promise.all(ps1.map((p) => optsOf(p.id)))).flat().length, (await Promise.all(ps1.map((p) => pricesOf(p.id)))).flat().length], [ps0.length, o0, pr0], "สินค้า/ตัวเลือก/ราคา");
    });
    await st("DU-3", "[service] onExisting BLOCK ⇒ แถวที่มีแล้ว action BLOCKED · ยืนยัน = HAS_MUST_FIX", async () => {
      const f = await flowPv("imp", "pdu", "PRODUCTS", csvBytes(P7_H, [[...P7_R[0].slice(0, 5), "๒๐๐๐"]]), "บล็อก.csv", { onExisting: "BLOCK" });
      eq(rowOf(f.p, 1)?.action, "BLOCKED", "แถว"); codeR(await ap("imp", "pdu", f.batchId, f.p.previewHash, idk()), "HAS_MUST_FIX", "apply");
    });
    await st("DU-4", "[service] รอบ: แก้ 1 เซลล์ (ขั้นต่ำ) อัปใหม่ ⇒ ชุดใหม่ · รอบเดิม SKIP_EXISTS · ไม่มีรอบใหม่", async () => {
      const n0 = (await depsOf(U.da)).length;
      const edited = xlsxBytes([{ name: "รอบ", rows: [D7_H, ["เกาะพีพี", "เต็มวัน", "15/01/2570", "08:30", "40", "12"], D7_R[3]] }]);
      const f = await flowPv("imp", "da", "DEPARTURES", edited, "รอบ (แก้).xlsx"); eq([rowOf(f.p, 1)?.action, rowOf(f.p, 2)?.action], ["SKIP_EXISTS", "SKIP_EXISTS"], "แถว");
      okR(await ap("imp", "da", f.batchId, f.p.previewHash, idk()), "apply"); eq((await depsOf(U.da)).length, n0, "รอบใหม่");
    });
  });

  // ═══════════════ UN ย้อนกลับ ═══════════════
  await group("UN", "ย้อนกลับทั้งชุด undoTripImport (§3 · มติ: ไม่มีย้อนบางส่วน · M4 M6)", needSvc("uploadTripImport", "previewTripImport", "applyTripImport", "undoTripImport"), async () => {
    needFx();
    await st("UN-1", "[service] ย้อนชุดสินค้า ⇒ archiveProduct (ARCHIVED · แถวไม่หาย · ตัวเลือกยังอยู่) · แถว UNDONE · ชุด UNDONE + undoneAt/undoneById/undoReason · audit trips.import.undone · ย้อนซ้ำ ⇒ ok UNDONE ผลเดิม", async () => {
      const f = await flowAp("imp", "pu", "PRODUCTS", P7_CLEAN, "ย้อน.csv");
      const u = await ud("imp", "pu", f.batchId); okR(u, "ย้อน"); eq(u.status, "UNDONE", "ผล");
      const ps = await prodsOf(U.pu); eq(ps.map((p) => p.status), ["ARCHIVED"], "สินค้า"); eq((await optsOf(ps[0].id)).length, 2, "ตัวเลือก");
      const b = await batchDb(f.batchId); eq([b.status, !!b.undoneAt, b.undoneById, b.undoReason], ["UNDONE", true, USR.imp, "นำเข้าไฟล์ผิดรอบ ขอย้อนกลับ"], "ชุด");
      eq((await rowsDb(f.batchId)).map((r: Any) => r.status), ["UNDONE", "UNDONE"], "แถว");
      ok((await auditOf(tA, "trips.import.undone")).length >= 1, "ไม่มี audit trips.import.undone");
      const u2 = await ud("imp", "pu", f.batchId); okR(u2, "ย้อนซ้ำ"); eq([u2.status, (await prodsOf(U.pu)).map((p) => p.status)], ["UNDONE", ["ARCHIVED"]], "ซ้ำ");
    });
    await st("UN-2", "[service] ย้อนชุดรอบ ⇒ cancelDeparture (CANCELLED ไม่ลบ) · อัปไฟล์เดิมอีก ⇒ ชุดเดิมกลับเป็น DRAFT (M5) · ตรวจแห้งใหม่ ⇒ แถวเวลาเดิม MUST_FIX SLOT_CANCELLED_BEFORE เหตุอ่านเข้าใจ (M4) · ไฟล์แก้ 1 เซลล์ก็เช่นกัน", async () => {
      const f = await flowAp("imp", "du", "DEPARTURES", D7_CLEAN, "ย้อนรอบ.xlsx");
      const u = await ud("imp", "du", f.batchId); okR(u, "ย้อน");
      const ds = await depsOf(U.du); eq([ds.length, ds.every((d) => d.status === "CANCELLED")], [2, true], "รอบ");
      const again = await up("imp", "du", "DEPARTURES", D7_CLEAN, "ย้อนรอบ.xlsx"); okR(again, "อัปซ้ำ"); eq([again.batchId, again.duplicate, (await batchDb(f.batchId)).status], [f.batchId, true, "DRAFT"], "เปิดชุดเดิม");
      const p = await pv("imp", "du", f.batchId, f.g.mapping); okR(p, "ตรวจแห้งใหม่");
      for (const n of [1, 3]) { const r = rowOf(p, n); ok(r?.severity === "MUST_FIX" && issueCodes(r).includes("SLOT_CANCELLED_BEFORE"), `แถว ${n}: ${fmt(r)}`); for (const i of issuesOf(r)) reasonsOk(i, `แถว ${n}`); }
      const edited = xlsxBytes([{ name: "รอบ", rows: [D7_H, ["เกาะพีพี", "เต็มวัน", "15/01/2570", "08:30", "40", "12"]] }]);
      const g2 = await flowPv("imp", "du", "DEPARTURES", edited, "ย้อนรอบแก้.xlsx"); ok(issueCodes(rowOf(g2.p, 1)).includes("SLOT_CANCELLED_BEFORE"), `ไฟล์แก้: ${fmt(rowOf(g2.p, 1))}`);
    });
    await st("UN-3", "[service] ตัวกั้นสินค้า: มีรอบนอกชุด (สร้างมือ) ⇒ UNDO_BLOCKED + blockers[] มี PRODUCT_IN_USE · ไม่มีอะไรถูกย้อน (ลายนิ้วมือนอกตารางนำเข้าเท่าเดิม · สินค้ายัง DRAFT)", async () => {
      const f = await flowAp("imp", "pb", "PRODUCTS", P7_CLEAN, "กั้น.csv");
      const ps = await prodsOf(U.pb); const opt = (await optsOf(ps[0].id))[0];
      okR(await ext("createDeparture", C("owner"), { unitId: U.pb, productId: ps[0].id, optionId: opt.id, localDate: "2027-01-25", departTimeMin: 510, capacity: 20 }, { now: NOW0 }), "รอบนอกชุด");
      const f0 = await fingerprint([tA]);
      const u = await ud("imp", "pb", f.batchId); codeR(u, "UNDO_BLOCKED", "ย้อน"); reasonsOk(u, "UNDO_BLOCKED");
      ok(asArr(u.blockers).some((x) => x.code === "PRODUCT_IN_USE"), `blockers: ${fmt(u.blockers)}`);
      eq(fpTables(fpDiff(f0, await fingerprint([tA]))).filter((t) => !["TripImportBatch", "TripImportRow", "AuditLog"].includes(t)), [], "ถูกย้อนครึ่ง");
      eq([(await prodsOf(U.pb)).map((p) => p.status), (await batchDb(f.batchId)).status], [["DRAFT"], "APPLIED"], "สถานะ");
    });
    await st("UN-4", "[service] ตัวกั้นสินค้า: ถูกแก้หลังนำเข้า (updateProduct) ⇒ UNDO_BLOCKED PRODUCT_IN_USE (OD-7) · สินค้าไม่ถูกแก้ ⇒ ย้อนได้ (ชุด pu แสดงแล้ว)", async () => {
      const f = await flowAp("imp", "pe", "PRODUCTS", P7_CLEAN, "แก้หลัง.csv");
      const ps = await prodsOf(U.pe); okR(await ext("updateProduct", C("owner"), { unitId: U.pe, productId: ps[0].id, title: { th: "เกาะพีพี (แก้แล้ว)" } }), "updateProduct");
      const u = await ud("imp", "pe", f.batchId); codeR(u, "UNDO_BLOCKED", "ย้อน"); ok(asArr(u.blockers).some((x) => x.code === "PRODUCT_IN_USE"), `blockers: ${fmt(u.blockers)}`);
      eq((await prodsOf(U.pe)).map((p) => p.status), ["DRAFT"], "สินค้า");
    });
    await st("UN-5", "[service] ชุดลูก: ชุดรอบที่นำเข้าลงสินค้าที่นำเข้า ⇒ ย้อนชุดสินค้า UNDO_BLOCKED (DEPENDENT_BATCH หรือ PRODUCT_IN_USE) · ย้อนชุดรอบก่อนแล้วย้อนสินค้าได้", async () => {
      const fp = await flowAp("imp", "pdep", "PRODUCTS", P7_CLEAN, "แม่.csv");
      const fd = await flowAp("imp", "pdep", "DEPARTURES", csvBytes(D7_H, [["เกาะพีพี", "เต็มวัน", "26/01/2570", "08:30", "30", ""]]), "ลูก.csv");
      eq((await depsOf(U.pdep)).length, 1, "รอบของชุดลูก");
      const u = await ud("imp", "pdep", fp.batchId); codeR(u, "UNDO_BLOCKED", "ย้อนแม่"); ok(asArr(u.blockers).some((x) => ["DEPENDENT_BATCH", "PRODUCT_IN_USE"].includes(String(x.code))), `blockers: ${fmt(u.blockers)}`);
      okR(await ud("imp", "pdep", fd.batchId), "ย้อนลูก");
      const u2 = await ud("imp", "pdep", fp.batchId); okR(u2, "ย้อนแม่หลังลูก"); eq((await prodsOf(U.pdep)).map((p) => p.status), ["ARCHIVED"], "สินค้า");
    });
    await st("UN-6", "[service] ตัวกั้นรอบ: มีที่ถูกถือ/ขาย (held = 1) ⇒ UNDO_BLOCKED DEPARTURE_SOLD ไม่มีรอบใดถูกยกเลิก · คืนเป็น 0 ⇒ ย้อนได้ทั้งชุด", async () => {
      const f = await flowAp("imp", "dbk", "DEPARTURES", D7_CLEAN, "ขายแล้ว.xlsx");
      const ds = await depsOf(U.dbk); await q(`UPDATE "TripDeparture" SET held = 1 WHERE id = $1`, [ds[0].id]);
      try {
        const u = await ud("imp", "dbk", f.batchId); codeR(u, "UNDO_BLOCKED", "ย้อน"); ok(asArr(u.blockers).some((x) => x.code === "DEPARTURE_SOLD"), `blockers: ${fmt(u.blockers)}`);
        eq((await depsOf(U.dbk)).map((d) => d.status === "CANCELLED"), [false, false], "ถูกยกเลิกครึ่ง");
      } finally { await q(`UPDATE "TripDeparture" SET held = 0 WHERE id = $1`, [ds[0].id]); }
      okR(await ud("imp", "dbk", f.batchId), "ย้อนหลังคืน"); eq((await depsOf(U.dbk)).map((d) => d.status), ["CANCELLED", "CANCELLED"], "รอบ");
    });
    await st("UN-7", "[service] กำหนดวันย้อน (undoDays 7 · สิ้นวันเวลาไทยของวัน committedAt + 7): หลังเส้น 1 วิ ⇒ UNDO_EXPIRED · ก่อนเส้น 1 ชม. ⇒ ย้อนได้", async () => {
      const f = await flowAp("imp", "dexp", "DEPARTURES", D7_CLEAN, "หมดเวลา.xlsx");
      const c = (await batchDb(f.batchId)).committedAt as Date; ok(c, "ไม่มี committedAt"); const dl = endOfBkkDay(ymdAdd(bkkYmd(new Date(c)), 7));
      const late = await ud("imp", "dexp", f.batchId, new Date(dl.getTime() + 1000)); codeR(late, "UNDO_EXPIRED", "หลังเส้น"); reasonsOk(late, "UNDO_EXPIRED");
      eq((await depsOf(U.dexp)).map((d) => d.status === "CANCELLED"), [false, false], "หลังเส้นไม่แตะ");
      okR(await ud("imp", "dexp", f.batchId, new Date(dl.getTime() - HOUR)), "ก่อนเส้น");
    });
    await st("UN-8", "[service] ย้อนพร้อมกัน 2 ทาง ⇒ ผล ⊆ {ok UNDONE, BUSY} อย่างน้อย 1 ok · ทุกรอบ CANCELLED · audit ยกเลิกต่อรอบ = 1", async () => {
      const f = await flowAp("imp", "duc", "DEPARTURES", D7_CLEAN, "ย้อนพร้อม.xlsx");
      const rs = await Promise.all([ud("imp", "duc", f.batchId), ud("imp2", "duc", f.batchId)]);
      ok(rs.every((r) => (r.ok === true && r.status === "UNDONE") || r.code === "BUSY") && rs.some((r) => r.ok === true), `ผล: ${fmt(rs)}`);
      if ((await batchDb(f.batchId)).status !== "UNDONE") okR(await ud("imp", "duc", f.batchId), "ย้อนต่อ");
      const ds = await depsOf(U.duc); eq(ds.map((d) => d.status), ["CANCELLED", "CANCELLED"], "รอบ");
      for (const d of ds) eq((await q(`SELECT 1 FROM "AuditLog" WHERE "tenantId" = $1 AND "targetId" = $2 AND action ILIKE '%cancel%'`, [tA, d.id])).length, 1, `audit ยกเลิก ${d.id}`);
    });
    await st("UN-9", "[service] ชุด DRAFT ⇒ NOT_APPLIED · เหตุผล < 3 ตัวอักษร ⇒ INVALID_INPUT", async () => {
      const u = await up("imp", "duc", "DEPARTURES", csvBytes(D7_H, depRows(1, "08/02/2570")), "ร่าง.csv"); okR(u, "upload");
      codeR(await ud("imp", "duc", u.batchId), "NOT_APPLIED", "DRAFT");
      codeR(await svc("undoTripImport", C("imp"), { unitId: U.duc, batchId: u.batchId, reason: "ab" }), "INVALID_INPUT", "เหตุผลสั้น");
    });
  });

  // ═══════════════ AU สิทธิ์ · แยกร้าน/หน่วย ═══════════════
  await group("AU", "สิทธิ์ trips.import + สิทธิ์บริการปลายทาง · แยกร้าน/หน่วย · DTO (§5)", needSvc("uploadTripImport", "guessTripImport", "previewTripImport", "applyTripImport", "getTripImport", "listTripImports"), async () => {
    needFx();
    await st("AU-1", "[service] ไม่มี trips.import ⇒ อัปโหลด FORBIDDEN (หรือ NOT_FOUND แบบหอ) ไม่มีชุด", async () => {
      const n0 = (await batchesOf(U.au)).length; codeR(await up("noimp", "au", "PRODUCTS", P7_CLEAN, "x.csv"), ["FORBIDDEN", "NOT_FOUND"], "noimp"); eq((await batchesOf(U.au)).length, n0, "ชุด");
    });
    await st("AU-2", "[service] มี trips.import แต่ขาดสิทธิ์ปลายทาง: ตรวจแห้ง PRODUCTS ⇒ FORBIDDEN (ไม่มี product.edit/price.edit) · ไม่มี price.edit ⇒ PRODUCTS FORBIDDEN แต่ DEPARTURES ผ่าน", async () => {
      const u = await up("imp", "au", "PRODUCTS", P7_CLEAN, "au.csv"); okR(u, "upload"); const g = await gs("imp", "au", u.batchId);
      codeR(await pv("nodown", "au", u.batchId, g.mapping), "FORBIDDEN", "nodown"); codeR(await pv("noprice", "au", u.batchId, g.mapping), "FORBIDDEN", "noprice");
      const d = await up("imp", "au", "DEPARTURES", D7_CLEAN, "au.xlsx"); const gd = await gs("imp", "au", d.batchId); okR(await pv("noprice", "au", d.batchId, gd.mapping), "noprice DEPARTURES");
    });
    await st("AU-3", "[service] ถอนสิทธิ์ปลายทางระหว่างตรวจแห้ง→ยืนยัน (สมาชิกภาพสด) ⇒ ยืนยัน FORBIDDEN ไม่สร้างอะไร", async () => {
      const f = await flowPv("impr", "au", "PRODUCTS", csvBytes(P7_H, [["เกาะถอนสิทธิ์", "เช้า", "08:00", "3:00", "900", ""]]), "ถอน.csv");
      await q(`UPDATE "Membership" SET permissions = $2 WHERE "userId" = $1`, [USR.impr, JSON.stringify(Object.fromEntries(Object.entries(PERM_IMPORTER).filter(([k]) => k !== "trips.product.edit")))]);
      const n0 = (await prodsOf(U.au)).length; codeR(await ap("impr", "au", f.batchId, f.p.previewHash, idk()), "FORBIDDEN", "apply"); eq((await prodsOf(U.au)).length, n0, "สินค้าใหม่");
    });
    await st("AU-4", "[service] ร้านอื่น/หน่วยอื่น ⇒ NOT_FOUND ข้อความเดียวกับ id ไม่มีจริง: ร้าน B ด้วยหน่วย A · ร้าน B ด้วยหน่วยตัวเอง · ร้าน A หน่วย au2 · id สุ่ม · หน่วย BOOKING อัปโหลด ⇒ NOT_FOUND", async () => {
      const b = (await batchesOf(U.au)).at(-1); ok(b, "ไม่มีชุด");
      const get = (ctx: Rec, unitId: string, batchId: string) => svc("getTripImport", ctx, { unitId, batchId });
      const rs = [await get(C("bowner", tB), U.au, b.id), await get(C("bowner", tB), U.b, b.id), await get(C("owner"), U.au2, b.id), await get(C("owner"), U.au, "t110qcnosuchbatch000")];
      eq(rs.map((r) => codeOf(r)), ["NOT_FOUND", "NOT_FOUND", "NOT_FOUND", "NOT_FOUND"], "รหัส"); eq(new Set(rs.map((r) => String(r.reason))).size, 1, `ข้อความต่างกัน: ${fmt(rs.map((r) => r.reason))}`);
      codeR(await svc("previewTripImport", C("bowner", tB), { unitId: U.b, batchId: b.id, mapping: {}, options: OPTS0 }), "NOT_FOUND", "preview ข้ามร้าน");
      codeR(await svc("undoTripImport", C("bowner", tB), { unitId: U.b, batchId: b.id, reason: "ข้ามร้าน" }), "NOT_FOUND", "undo ข้ามร้าน");
      codeR(await up("owner", "bk", "PRODUCTS", P7_CLEAN, "bk.csv"), "NOT_FOUND", "หน่วย BOOKING");
      const lst = await svc("listTripImports", C("owner"), { unitId: U.au2 }); okR(lst, "list"); eq(asArr(lst.items ?? lst.batches).length, 0, "รายการหน่วย au2");
    });
    await st("AU-5", "[service] DTO ไม่มีข้อมูลส่วนบุคคลเต็ม: คอลัมน์เบอร์ 0812345678 ⇒ ไม่มีเลขเต็มใน upload/guess/preview/get/list (ปิดเป็น 081-xxx-5678) · ไม่มีคีย์ parsed · คอลัมน์ passport ถูก IGNORE", async () => {
      const bytes = csvBytes([...P7_H, "เบอร์ผู้ประสาน", "passport"], [["เกาะพีดีพีเอ", "เช้า", "08:00", "3:00", "900", "", "0812345678", "AA1234567"]]);
      const u = await up("imp", "pdto", "PRODUCTS", bytes, "pdpa.csv"); okR(u, "upload"); const g = await gs("imp", "pdto", u.batchId); okR(g, "guess");
      eq(asRec(g.mapping)?.["7"], "IGNORE", "passport");
      const p = await pv("imp", "pdto", u.batchId, g.mapping); okR(p, "preview");
      const gt = await svc("getTripImport", C("imp"), { unitId: U.pdto, batchId: u.batchId }); okR(gt, "get");
      const ls = await svc("listTripImports", C("imp"), { unitId: U.pdto }); okR(ls, "list");
      for (const [n, r] of [["upload", u], ["guess", g], ["preview", p], ["get", gt], ["list", ls]] as [string, Rec][]) {
        const s = JSON.stringify(r); ok(!s.includes("0812345678") && !s.includes("081-234-5678"), `${n} มีเบอร์เต็ม`); ok(!/"parsed"\s*:/.test(s), `${n} มีคีย์ parsed`);
      }
      ok(JSON.stringify(u.samples).includes("081-xxx-5678"), `samples ไม่ปิดเบอร์ตามรูปหอ: ${fmt(u.samples)}`);
    });
  });

  // ═══════════════ CSV ไฟล์แถวผิด ═══════════════
  await group("CSV", "ไฟล์แถวผิด tripImportIssuesCsv (กัน CSV injection · §5)", needSvc("uploadTripImport", "previewTripImport", "tripImportIssuesCsv"), async () => {
    needFx();
    await st("CSV-1", "[service] ชุดสินค้า §7 ⇒ CSV มีแถว 3 พร้อมเหตุไทย · ไม่มีเซลล์ขึ้นต้นด้วย = + - @ tab CR · ชื่อสูตรออกมาเป็น '=HYPERLINK… · มี BOM (เปิดใน Excel ไทยได้)", async () => {
      const b = (await batchesOf(U.pm)).find((x: Any) => x.kind === "PRODUCTS" && x.rowCount === 3); ok(b, "ไม่มีชุด PV-1");
      const r = await svc("tripImportIssuesCsv", C("imp"), { unitId: U.pm, batchId: b.id }); okR(r, "csv");
      const text = String(r.csv ?? r.content ?? r.text ?? ""); ok(text.startsWith("\uFEFF"), "ไม่มี BOM");
      const t = parseCsvSelf(text); ok(t.length >= 2, `แถว: ${t.length}`);
      eq(t.flat().filter((c) => FORMULA_START.test(c)), [], "เซลล์สูตร");
      ok(t.some((row) => row.some((c) => c.startsWith("'=HYPERLINK"))), `ไม่เห็นชื่อที่เป็นกลาง: ${fmt(t.slice(0, 3))}`);
      ok(t.slice(1).some((row) => row.some((c) => THAI_RE.test(c) && !/^'?=/.test(c))), "ไม่มีเหตุไทย");
    });
  });

  // ═══════════════ PG ลบตามกำหนด ═══════════════
  await group("PG", "ลบข้อมูลตามกำหนด (มติ: ไฟล์ต้นฉบับ + ข้อมูลที่แยกแล้ว · max(undoDays, keepFileDays) = 30 วัน · ร่างค้าง > 7 วัน)", needSvc("uploadTripImport", "applyTripImport", "purgeTripImports"), async () => {
    needFx();
    await st("PG-1", "[service] purgeTripImports: ก่อนครบ 30 วันหลังปิดชุด ⇒ ไม่ล้างชุดที่ปิด (ร่างอายุ > 7 วันถูกลบ) · หลัง 30 วัน ⇒ parsed/proposal = NULL · parsedPurgedAt ตั้ง · FileAsset ของไฟล์หาย (ผ่าน del ที่ฉีด) · issues ของแถวถูกล้าง · ชุด/แถว/สถานะยังอยู่", async () => {
      const f = await flowAp("imp", "ppg", "PRODUCTS", P7_CLEAN, "ลบ.csv");
      const draft = await up("imp", "ppg", "PRODUCTS", csvBytes(P7_H, [["ร่างค้าง", "เช้า", "08:00", "3:00", "900", ""]]), "ร่าง.csv"); okR(draft, "ร่าง");
      const b0 = await batchDb(f.batchId); ok(b0.fileId && b0.parsed !== null && b0.committedAt, `ชุดก่อนลบ: fileId=${b0.fileId} parsed=${b0.parsed !== null}`);
      const closed = new Date(b0.committedAt).getTime();
      await q(`UPDATE "TripImportBatch" SET "createdAt" = $2, "updatedAt" = $2 WHERE id = $1 AND status = 'DRAFT'`, [String(draft.batchId), new Date(closed - DAY)]); // ร่างอายุ 30 วัน ณ t1
      const t1 = new Date(closed + 29 * DAY);
      okR(await svc("purgeTripImports", { tenantId: tA }, { unitId: U.ppg }, { now: t1, del: delRec }), "ครั้งแรก");
      const b1 = await batchDb(f.batchId); eq([b1.parsed !== null, b1.parsedPurgedAt, await batchDb(String(draft.batchId))], [true, null, null], "ก่อนครบ: ชุดปิดคงเดิม · ร่างถูกลบ");
      okR(await svc("purgeTripImports", { tenantId: tA }, { unitId: U.ppg }, { now: new Date(closed + 31 * DAY), del: delRec }), "ครั้งที่สอง");
      const b2 = await batchDb(f.batchId); eq([b2.status, b2.parsed, b2.proposal, !!b2.parsedPurgedAt], ["APPLIED", null, null, true], "หลังครบ");
      eq((await q(`SELECT 1 FROM "FileAsset" WHERE id = $1`, [b0.fileId])).length, 0, "ไฟล์ต้นฉบับ");
      const rs = await rowsDb(f.batchId); eq([rs.length, rs.every((r: Any) => r.issues === null || isDeepStrictEqual(r.issues, []) || isDeepStrictEqual(r.issues, {}))], [2, true], "แถว");
    });
  });

  // ═══════════════ RV ตรวจซ้ำ: จุดที่ผู้สร้างตัดสินเอง (wo-notes T1.10a) + ข้อที่ยังไม่มี ═══════════════
  // ORACLE-EDIT T1.10a รอบตรวจซ้ำ (ผู้เขียนข้อสอบ · คำสั่งผู้คุม 9 ธ.ค.): RV-1…RV-12
  await group("RV", "ตรวจซ้ำ: การตัดสินของผู้สร้าง (ก–ฉ) + 500 แถว · คอลัมน์เกิน/สลับ · ซ้ำในไฟล์ · ชุดทับกันพร้อมกัน · คิวรีก่อนลง", needSvc("uploadTripImport", "guessTripImport", "previewTripImport", "applyTripImport", "undoTripImport", "getTripImport", "listTripImports", "tripImportIssuesCsv", "purgeTripImports"), async () => {
    needFx();
    const prodSnap = async (pid: string) => ({ p: (await q<Any>(`SELECT status, "updatedAt", title FROM "TripProduct" WHERE id = $1`, [pid]))[0], o: (await optsOf(pid)).map((o) => [thOf(o.name), o.durationMin, o.active]), pr: (await pricesOf(pid)).map((x) => `${x.code}|${x.optionId}|${x.amountMinor}`).sort() });
    let rv1Batch = "";
    await st("RV-1", "[service] (ก) สินค้าที่มีอยู่แล้ว ⇒ ทั้งแถว SKIP_EXISTS ไม่เพิ่มตัวเลือก/ราคาให้ของเดิม (ตัวเลือก 'ครึ่งวัน' ในไฟล์ไม่ถูกเพิ่ม) · สินค้าใหม่ในไฟล์เดียวกันถูกสร้าง · ย้อนชุดแล้วสินค้าเดิมไม่ถูกแตะ (สถานะ/updatedAt/ตัวเลือก/ราคาเท่าเดิม)", async () => {
      const before = await prodSnap(PP.rv1.pid);
      const f = await flowPv("imp", "rv1", "PRODUCTS", csvBytes(P7_H, [["เกาะพีพี", "ครึ่งวัน", "13:00", "4:00", "1500", ""], ["เกาะใหม่ อาร์วี", "เช้า", "08:00", "3:00", "900", ""]]), "มีแล้ว.csv");
      eq([rowOf(f.p, 1)?.action, rowOf(f.p, 2)?.action], ["SKIP_EXISTS", "CREATE"], "แผน"); rv1Batch = f.batchId;
      const a = await ap("imp", "rv1", f.batchId, f.p.previewHash, idk()); okR(a, "apply"); eq(a.status, "APPLIED", "สถานะ");
      eq(await prodSnap(PP.rv1.pid), before, "สินค้าเดิมหลังนำเข้า");
      eq((await prodsOf(U.rv1)).map((x) => [thOf(x.title), x.status]), [["เกาะพีพี", "DRAFT"], ["เกาะใหม่ อาร์วี", "DRAFT"]], "สินค้าในหน่วย");
      okR(await ud("imp", "rv1", f.batchId), "ย้อน");
      eq(await prodSnap(PP.rv1.pid), before, "สินค้าเดิมหลังย้อน");
      eq((await prodsOf(U.rv1)).map((x) => x.status), ["DRAFT", "ARCHIVED"], "สินค้าใหม่ถูกเก็บ");
    });
    await st("RV-2", "[service] (ข · มติรอบ 3 N3) slug สินค้าใหม่ผูก TripImportRow.id ของแถวผู้สร้าง (ไม่ใช่ batchId+rowNo · ไม่ใช้รหัสสินค้าในไฟล์)", async () => {
      ok(rv1Batch, "ไม่มีชุด RV-1");
      const rowId = String((await q<{ id: string }>(`SELECT id FROM "TripImportRow" WHERE "batchId" = $1 AND "rowNo" = 2 ORDER BY "createdAt" DESC LIMIT 1`, [rv1Batch]))[0]?.id ?? "");
      const np = (await prodsOf(U.rv1)).find((x) => thOf(x.title) === "เกาะใหม่ อาร์วี"); ok(rowId && np?.slug.includes(rowId.toLowerCase().replace(/[^a-z0-9]/g, "")), `slug ${np?.slug} ไม่มี row.id ${rowId}`);
      ok(!np?.slug.includes(rv1Batch.toLowerCase()), `slug ยังผูก batchId: ${np?.slug}`);
    });
    await st("RV-3", "[service] (ค · มติรอบ 3 N2) บริการล้มกลางการย้อน (ฉีดล้มการยกเลิกรอบของแถว 2) ⇒ UNDO_BLOCKED partial:true เหตุบอกตามจริง · หยุดย้อน: ชุดกลับ APPLIED (ไม่ค้าง UNDOING) · แถว 3 UNDONE · audit undo_halted · ถอดแล้วเรียกย้อนซ้ำ ⇒ UNDONE ครบ · ไม่มีรอบใดถูกยกเลิกซ้ำ", async () => {
      const f = await flowAp("imp", "rvu", "DEPARTURES", csvBytes(D7_H, depRows(3, "09/02/2570")), "ย้อนครึ่ง.csv");
      const rs = await rowsDb(f.batchId); const dep2 = rs.find((r: Any) => r.rowNo === 2)?.refId; ok(dep2, "ไม่มีรอบแถว 2");
      const off = await inject("TripDeparture", tA, `NEW.id = '${dep2}' AND NEW.status = 'CANCELLED'`, "UPDATE");
      let u1: Rec; try { u1 = await ud("imp", "rvu", f.batchId); } finally { await off(); }
      codeR(u1, "UNDO_BLOCKED", "ย้อนครั้งแรก"); eq(u1.partial, true, "partial"); for (const b of asArr(u1.blockers)) reasonsOk(b, "blocker");
      ok(!/ยังไม่ได้เปลี่ยน|ไม่ได้เปลี่ยนอะไร/.test(String(u1.reason)), `ข้อความบอกว่าไม่ได้เปลี่ยนอะไร: ${u1.reason}`);
      const b1 = await batchDb(f.batchId); eq([b1.status, b1.lastError !== null], ["APPLIED", true], "หยุดย้อน");
      ok((await auditOf(tA, "trips.import.undo_halted")).some((x) => x.targetId === f.batchId), "ไม่มี audit trips.import.undo_halted");
      eq((await rowsDb(f.batchId)).map((r: Any) => r.status), ["DONE", "DONE", "UNDONE"], "แถวหลังครั้งแรก");
      const u2 = await ud("imp", "rvu", f.batchId); okR(u2, "ย้อนซ้ำ"); eq(u2.status, "UNDONE", "ผล");
      const ds = await depsOf(U.rvu); eq(ds.map((d) => d.status), ["CANCELLED", "CANCELLED", "CANCELLED"], "รอบ");
      for (const d of ds) eq((await q(`SELECT 1 FROM "AuditLog" WHERE "tenantId" = $1 AND "targetId" = $2 AND action ILIKE '%cancel%'`, [tA, d.id])).length, 1, `audit ยกเลิก ${d.id}`);
    });
    // (ง) 103 แถว: ครั้งแรก 100 · ระหว่างค้าง มีรอบในช่องเวลาของแถว 101 (คนอื่นสร้าง) และ 102 (ผู้เริ่มชุดสร้างมือ)
    let adB = "", adKey = "", adHash = "", otherDep = "", selfDep = "";
    await st("RV-4", "[service] (ง) ทำต่อหลังค้าง: รอบในช่องเวลาเดียวกันที่ผู้อื่นสร้าง (เจ้าของร้าน) ⇒ ไม่ถูกรับเป็นของแถว (แถว FAILED EXISTS_NOT_OURS เหตุอ่านเข้าใจ) · ย้อนชุดแล้วรอบนั้นยังไม่ถูกยกเลิก", async () => {
      const f = await flowPv("imp", "rvad", "DEPARTURES", csvBytes(D7_H, depRows(103, "10/02/2570")), "รับรอบ.csv"); adB = f.batchId; adKey = idk(); adHash = String(f.p.previewHash);
      const a1 = await ap("imp", "rvad", adB, adHash, adKey); okR(a1, "ครั้งแรก"); eq(a1.status, "APPLYING", "ค้าง");
      const mk = async (user: string, min: number) => { const r = await ext("createDeparture", C(user), { unitId: U.rvad, productId: PP.rvad.pid, optionId: PP.rvad.oid, localDate: "2027-02-10", departTimeMin: min, capacity: 20 }, { now: NOW0 }); okR(r, `สร้างมือ ${user}`); return String(r.id); };
      otherDep = await mk("owner", 360 + 5 * 100); selfDep = await mk("imp", 360 + 5 * 101);
      let a: Rec = {}; for (let i = 0; i < 3; i++) { a = await ap("imp", "rvad", adB, adHash, adKey); if (a.status !== "APPLYING") break; }
      okR(a, "ทำต่อ"); eq(a.status, "APPLIED", "สถานะ");
      const r101 = (await rowsDb(adB)).find((r: Any) => r.rowNo === 101);
      eq([r101?.status, r101?.refId ?? null], ["FAILED", null], "แถว 101");
      ok(issueCodes({ issues: r101?.issues }).includes("EXISTS_NOT_OURS"), `เหตุ: ${fmt(r101?.issues)}`); for (const i of asArr(r101?.issues)) if (i.code === "EXISTS_NOT_OURS") reasonsOk(i, "EXISTS_NOT_OURS");
    });
    await st("RV-5", "[service] (ง) รอบที่ผู้เริ่มชุดสร้างมือเองในช่องเวลาของแถวที่ค้าง (ไม่ได้มาจากการนำเข้า) ⇒ ต้องไม่ถูกรับเป็นของแถว (ไม่งั้นย้อนชุดจะยกเลิกรอบที่สร้างมือ) · ย้อนชุดแล้วรอบมือทั้งสองยังเปิด", async () => {
      ok(adB && selfDep && otherDep, "ไม่มีชุด RV-4");
      const r102 = (await rowsDb(adB)).find((r: Any) => r.rowNo === 102);
      ok(r102?.status === "FAILED" && issueCodes({ issues: r102?.issues }).includes("EXISTS_NOT_OURS"), `แถว 102 (มติรอบ 3 N4 ไม่มี attemptAt ⇒ FAILED EXISTS_NOT_OURS): ${r102?.status} ${fmt(r102?.issues)}`);
      const adopted = r102?.status === "DONE" && r102?.refId === selfDep;
      const u = await ud("imp2", "rvad", adB); okR(u, "ย้อน");
      const st2 = (await q<{ id: string; status: string }>(`SELECT id, status FROM "TripDeparture" WHERE id = ANY($1::text[])`, [[otherDep, selfDep]])).map((x) => [x.id === otherDep ? "owner" : "self", x.status]).sort();
      INFO.push(`RV-5 แถว 102: ${r102?.status} refId=${r102?.refId === selfDep ? "รอบมือของผู้เริ่ม" : r102?.refId} · หลังย้อน ${fmt(st2)}`);
      eq(st2, [["owner", "OPEN"], ["self", "OPEN"]], `รอบมือหลังย้อน (แถว 102 ${adopted ? "ถูกรับเป็นของแถว" : r102?.status})`);
    });
    await st("RV-6", "[service] (จ) ไม่มี trips.import ⇒ getTripImport / listTripImports / tripImportIssuesCsv = NOT_FOUND (ข้อความเดียวกับ id ไม่มีจริง)", async () => {
      const b = (await batchesOf(U.au)).at(-1); ok(b, "ไม่มีชุด");
      const rs = [await svc("getTripImport", C("noimp"), { unitId: U.au, batchId: b.id }), await svc("listTripImports", C("noimp"), { unitId: U.au }), await svc("tripImportIssuesCsv", C("noimp"), { unitId: U.au, batchId: b.id }), await svc("getTripImport", C("owner"), { unitId: U.au, batchId: "t110qcnosuchbatch000" })];
      eq(rs.map((r) => codeOf(r)), ["NOT_FOUND", "NOT_FOUND", "NOT_FOUND", "NOT_FOUND"], "รหัส"); eq(new Set(rs.map((r) => String(r.reason))).size, 1, `ข้อความ: ${fmt(rs.map((r) => r.reason))}`);
    });
    await st("RV-7", "[service] (ฉ) ลบตามกำหนดตอนอัปโหลด: ลบเฉพาะหน่วยของตัวเอง (ร่างเก่าของหน่วยอื่นอยู่ครบ) · ชุด APPLYING/UNDOING เก่า 60 วัน: แถว+สถานะคงเดิม · parsed ถูกล้าง (มติรอบ 8 ข้อ 3 · purgeTripImports ตรงด้วย)", async () => {
      const mkRaw = async (unitKey: string, status: string) => insertRow("TripImportBatch", { id: rid("bt"), tenantId: tA, unitId: U[unitKey], kind: "DEPARTURES", status, mapping: "{}", createdRefs: "[]", fileName: "raw.csv", format: "CSV", fileHash: hex(16), rowCount: 1, columnCount: 1, parsed: JSON.stringify({ headers: ["x"], rows: [["y"]] }), claimUntil: status === "DRAFT" ? null : new Date("2000-01-01"), createdAt: new Date(NOW0.getTime() - 60 * DAY), updatedAt: new Date(NOW0.getTime() - 60 * DAY) });
      const draftO = await mkRaw("rvo", "DRAFT"), applying = await mkRaw("rvo2", "APPLYING"), undoing = await mkRaw("rvo", "UNDOING");
      okR(await up("imp", "rvp", "DEPARTURES", csvBytes(D7_H, depRows(1, "13/03/2570")), "ลบ-แยกหน่วย.csv"), "อัปโหลดหน่วยอื่น");
      eq((await q(`SELECT 1 FROM "TripImportBatch" WHERE id = $1`, [draftO])).length, 1, "ร่างเก่าของหน่วยอื่น");
      okR(await svc("purgeTripImports", { tenantId: tA }, { unitId: U.rvo }, { now: new Date(NOW0.getTime() + 90 * DAY), del: delRec }), "purge rvo");
      okR(await svc("purgeTripImports", { tenantId: tA }, { unitId: U.rvo2 }, { now: new Date(NOW0.getTime() + 90 * DAY), del: delRec }), "purge rvo2");
      const left = await q<Any>(`SELECT id, status, parsed IS NOT NULL AS p FROM "TripImportBatch" WHERE id = ANY($1::text[]) ORDER BY status`, [[applying, undoing, draftO]]);
      // ORACLE-EDIT T1.10d (ผู้คุม · มติรอบ 8 ข้อ 3 · PDPA): รายการค้างที่ claim หมดอายุและเงียบเกินกำหนดเก็บ ⇒ แถวและ status คงเดิม แต่ข้อมูลที่อ่านจากไฟล์ (parsed) ถูกล้าง
      eq(left.map((x: Any) => [x.status, x.p]), [["APPLYING", false], ["UNDOING", false]], "เหลือ (ร่างเก่าของ rvo ลบได้ · APPLYING/UNDOING แถว+สถานะคงอยู่ · parsed ถูกล้าง)");
      await q(`DELETE FROM "TripImportBatch" WHERE id = ANY($1::text[])`, [[applying, undoing]]);
    });
    await st("RV-8", "[service] (ฉ) ลบข้อมูลก่อนพ้นกำหนดย้อนไม่ได้ทำให้ย้อนพัง: keepFileDays 0 (ลบหลัง undoDays 7 วัน) · purge ที่ committedAt + 7 วัน (ยังอยู่ในกำหนดย้อน) แล้วย้อน ⇒ ok · รอบ CANCELLED ครบ", async () => {
      await setRaw(tA, "trips.import.keepFileDays", U.rvp, 0);
      try {
        const f = await flowAp("imp", "rvp", "DEPARTURES", csvBytes(D7_H, depRows(2, "11/02/2570")), "ลบแล้วย้อน.csv");
        const c = new Date((await batchDb(f.batchId)).committedAt).getTime(); const dl = endOfBkkDay(ymdAdd(bkkYmd(new Date(c)), 7)).getTime();
        const t = Math.min(c + 7 * DAY + 1000, dl - 1000);
        okR(await svc("purgeTripImports", { tenantId: tA }, { unitId: U.rvp }, { now: new Date(t), del: delRec }), "purge");
        const b = await batchDb(f.batchId); INFO.push(`RV-8 ล้างแล้ว=${!!b.parsedPurgedAt} ณ committedAt+${((t - c) / DAY).toFixed(2)} วัน`);
        const u = await ud("imp", "rvp", f.batchId, new Date(t)); okR(u, "ย้อนหลังล้าง");
        eq((await depsOf(U.rvp)).map((d) => d.status), ["CANCELLED", "CANCELLED"], "รอบ");
      } finally { await unsetRaw(tA, "trips.import.keepFileDays", U.rvp); }
    });
    await st("RV-9", "[service] 500 แถว (เพดานค่าเริ่ม): ยืนยันซ้ำด้วยคีย์เดิมจน APPLIED · ≥ 5 คำขอ · แถว DONE 500 · รอบ 500 ไม่ซ้ำ · เวลารวมเป็น INFO", async () => {
      const rows = Array.from({ length: 500 }, (_, i) => ["เกาะพีพี", "เต็มวัน", `${12 + Math.floor(i / 100)}/02/2570`, hhmm(360 + 5 * (i % 100)), "20", ""]);
      const t0 = Date.now(); const f = await flowPv("imp", "r500", "DEPARTURES", csvBytes(D7_H, rows), "500.csv"); const tPv = Date.now() - t0;
      const key = idk(); let a: Rec = {}; let calls = 0; const t1 = Date.now(); const per: number[] = [];
      for (let i = 0; i < 25; i++) { const s0 = Date.now(); a = await ap("imp", "r500", f.batchId, f.p.previewHash, key); per.push(Date.now() - s0); calls++; if (!(a.ok === true && a.status === "APPLYING")) break; }
      const tAp = Date.now() - t1;
      INFO.push(`RV-9 500 แถว: อัปโหลด+เดา+ตรวจแห้ง ${tPv} ms · ยืนยัน ${calls} คำขอ ${tAp} ms (ต่อคำขอ ${per.join("/")} ms)`);
      okR(a, "apply"); eq([a.status, a.done, a.failed], ["APPLIED", 500, 0], "ผล"); ok(calls >= 5, `คำขอ ${calls}`); ok(Math.max(...per) <= 25_000, `คำขอนานสุด ${Math.max(...per)} ms`);
      const ds = await depsOf(U.r500); eq([ds.length, new Set(ds.map((d) => iso(d.startsAt))).size], [500, 500], "รอบ");
    });
    await st("RV-10", "[service] คอลัมน์เกิน + ลำดับสลับ (หมายเหตุ · ที่นั่ง · เวลา · ผู้ติดต่อ · วันเดินทาง · ตัวเลือก · สินค้า · สีเรือ) ⇒ เดาถูก คอลัมน์เกินไม่จับ · รอบสร้างถูกค่า", async () => {
      const H = ["หมายเหตุ", "ที่นั่ง", "เวลา", "ผู้ติดต่อ", "วันเดินทาง", "ตัวเลือก", "สินค้า", "สีเรือ"];
      const f = await flowPv("imp", "rvcol", "DEPARTURES", csvBytes(H, [["ลมแรง", "25", "07:15", "คุณเอ", "20/02/2570", "เต็มวัน", "เกาะพีพี", "ฟ้า"]]), "สลับ.csv");
      const m = asRec(f.g.mapping) ?? {}; eq([m["1"], m["2"], m["4"], m["5"], m["6"]], ["capacity", "time", "date", "option", "product"], "จับคู่");
      ok([m["0"], m["3"], m["7"]].every((v) => v === undefined || v === "IGNORE"), `คอลัมน์เกิน: ${fmt(m)}`);
      okR(await ap("imp", "rvcol", f.batchId, f.p.previewHash, idk()), "apply");
      eq((await depsOf(U.rvcol)).map((d) => [iso(d.startsAt), d.capacity]), [["2027-02-20T00:15:00.000Z", 25]], "รอบ");
    });
    await st("RV-11", "[service] แถวซ้ำในไฟล์เดียว: สินค้าชื่อ+ตัวเลือกซ้ำ / รอบเวลาเดียวกันสองแถว ⇒ แถวหลังไม่ใช่ CREATE มีเหตุไทย+อังกฤษ ชี้แถวแรก · ยืนยันแล้วสร้างครั้งเดียว (ราคาจากแถวแรก)", async () => {
      const fp = await flowPv("imp", "rvdup", "PRODUCTS", csvBytes(P7_H, [["เกาะซ้ำในไฟล์", "เช้า", "08:00", "3:00", "900", ""], ["เกาะซ้ำในไฟล์", "เช้า", "08:00", "3:00", "950", ""]]), "ซ้ำสินค้า.csv");
      const fd = await flowPv("imp", "rvdup", "DEPARTURES", csvBytes(D7_H, [["เกาะพีพี", "เต็มวัน", "21/02/2570", "08:00", "20", ""], ["เกาะพีพี", "เต็มวัน", "21/02/2570", "8.00", "30", ""]]), "ซ้ำรอบ.csv");
      for (const [n, f] of [["สินค้า", fp], ["รอบ", fd]] as [string, Any][]) {
        const r2 = rowOf(f.p, 2); ok(r2?.action !== "CREATE" && issuesOf(r2).length > 0, `${n} แถว 2: ${fmt(r2)}`); for (const i of issuesOf(r2)) reasonsOk(i, `${n} แถว 2`);
        ok(issuesOf(r2).some((i) => /1/.test(String(i.reason))), `${n} เหตุไม่ชี้แถวแรก: ${fmt(issuesOf(r2))}`);
        okR(await ap("imp", "rvdup", f.batchId, f.p.previewHash, idk()), `${n} apply`);
      }
      const np = (await prodsOf(U.rvdup)).filter((x) => thOf(x.title) === "เกาะซ้ำในไฟล์"); eq(np.length, 1, "สินค้า");
      eq([(await optsOf(np[0].id)).length, (await pricesOf(np[0].id)).map((x) => `${x.code}|${x.amountMinor}`)], [1, ["ADULT|90000"]], "ตัวเลือก/ราคา");
      eq((await depsOf(U.rvdup)).map((d) => [iso(d.startsAt), d.capacity]), [["2027-02-21T01:00:00.000Z", 20]], "รอบ");
    });
    await st("RV-12", "[service] ยืนยันสองชุดต่างไฟล์ที่มีแถวทับกันพร้อมกัน ⇒ ผล ⊆ {ok, BUSY, STALE_PREVIEW} · ตรวจแห้งใหม่แล้วยืนยันจนครบ ⇒ 3 ช่องเวลา ไม่มีรอบซ้ำ · ทุกรอบมีแถว DONE ชี้ 1 แถวพอดี", async () => {
      const A = await flowPv("imp", "rvov", "DEPARTURES", csvBytes(D7_H, [["เกาะพีพี", "เต็มวัน", "22/02/2570", "08:00", "20", ""], ["เกาะพีพี", "เต็มวัน", "22/02/2570", "09:00", "20", ""]]), "ทับ-ก.csv");
      const B = await flowPv("imp2", "rvov", "DEPARTURES", csvBytes(D7_H, [["เกาะพีพี", "เต็มวัน", "22/02/2570", "09:00", "20", ""], ["เกาะพีพี", "เต็มวัน", "22/02/2570", "10:00", "20", ""]]), "ทับ-ข.csv");
      const rs = await Promise.all([ap("imp", "rvov", A.batchId, A.p.previewHash, idk()), ap("imp2", "rvov", B.batchId, B.p.previewHash, idk())]);
      ok(rs.every((r) => ["OK", "BUSY", "STALE_PREVIEW"].includes(codeOf(r))), `พร้อมกัน: ${fmt(rs)}`); INFO.push(`RV-12 พร้อมกัน: ${rs.map((r) => `${codeOf(r)}${r.status ? `/${r.status}` : ""}`).join(" · ")}`);
      for (const [user, x] of [["imp", A], ["imp2", B]] as [string, Any][]) {
        for (let i = 0; i < 6; i++) {
          const b = await batchDb(x.batchId); if (b.status === "APPLIED") break;
          if (b.status === "DRAFT") { const p = await pv(user, "rvov", x.batchId, x.g.mapping); okR(p, "ตรวจแห้งใหม่"); await ap(user, "rvov", x.batchId, p.previewHash, idk()); }
          else await ap(user, "rvov", x.batchId, x.p.previewHash, String(b.applyKey ?? idk()));
        }
        eq((await batchDb(x.batchId)).status, "APPLIED", `ชุด ${user}`);
      }
      const ds = (await depsOf(U.rvov)).filter((d) => d.status !== "CANCELLED"); eq(ds.map((d) => iso(d.startsAt)), ["2027-02-22T01:00:00.000Z", "2027-02-22T02:00:00.000Z", "2027-02-22T03:00:00.000Z"], "ช่องเวลา");
      for (const d of ds) eq((await q(`SELECT 1 FROM "TripImportRow" WHERE "refId" = $1 AND status = 'DONE'`, [d.id])).length, 1, `แถวชี้ ${iso(d.startsAt)}`);
    });
    await st("RV-13", "[service] ℹ️ คิวรีก่อนลง migration (ฐานเลนนี้): คอลัมน์ NOT NULL ใหม่ที่ไม่มีค่าเริ่ม + จำนวนแถว TripImportBatch นอกร้านทดสอบ (ต้อง 0 ก่อนลงฐานอื่น)", async () => {
      const sql = read(`prisma/migrations/${readdirSync(join(ROOT, "prisma/migrations")).find((d) => MIG_RE.test(d)) ?? "x"}/migration.sql`);
      const nn = [...sql.matchAll(/ADD COLUMN "(\w+)"[^,;]*NOT NULL(?![^,;]*DEFAULT)/g)].map((m) => m[1]);
      const n = (await q<{ n: number }>(`SELECT count(*)::int AS n FROM "TripImportBatch" WHERE "tenantId" <> ALL($1::text[])`, [tenantIds]))[0]?.n;
      INFO.push(`RV-13 คอลัมน์ NOT NULL ไม่มีค่าเริ่มใน TripImportBatch: ${nn.join(", ") || "ไม่มี"} ⇒ ทุกฐานต้อง SELECT count(*) FROM "TripImportBatch" = 0 ก่อนลง · ฐานเลน l1 ตอนนี้ (นอกร้านทดสอบ) = ${n}`);
      eq(nn.sort(), ["fileHash", "fileName", "format"], "คอลัมน์ NOT NULL ไม่มีค่าเริ่ม (ตรงที่ผู้สร้างจด)");
    });
  });

  // ═══════════════ TX ข้อตรวจของผู้ตรวจโค้ด T-1…T-8 (มติผู้คุมรอบ 3 N1–N6 · m-3 m-4) ═══════════════
  // ORACLE-EDIT T1.10a รอบตรวจซ้ำ (ผู้เขียนข้อสอบ · มติรอบ 3)
  await group("TX", "ข้อตรวจผู้ตรวจโค้ด T-1…T-8 (มติรอบ 3)", needSvc("uploadTripImport", "guessTripImport", "previewTripImport", "applyTripImport", "undoTripImport"), async () => {
    needFx();
    const expire = (batchId: string) => q(`UPDATE "TripImportBatch" SET "claimUntil" = '2000-01-01' WHERE id = $1`, [batchId]);
    const nameRows = (n: number, pre: string) => Array.from({ length: n }, (_, i) => [`${pre} ${i + 1}`, "เช้า", "08:00", "3:00", "900", ""]);
    await st("TX-1", "[service] T-1 (N1) PRODUCTS ค้าง APPLYING + ถอดผู้เริ่มชุด ⇒ ผู้อื่นย้อนได้ UNDONE · สินค้าที่สร้างทั้งหมด ARCHIVED · หน่วยนำเข้าชุดใหม่ได้", async () => {
      const f = await flowPv("impg", "tx1", "PRODUCTS", csvBytes(P7_H, nameRows(105, "ทัวร์ค้าง")), "ค้าง.csv");
      const a1 = await ap("impg", "tx1", f.batchId, f.p.previewHash, idk()); okR(a1, "ครั้งแรก"); eq(a1.status, "APPLYING", "ค้าง");
      await q(`DELETE FROM "Membership" WHERE "userId" = $1 AND "tenantId" = $2`, [USR.impg, tA]); await expire(f.batchId);
      const u = await ud("imp2", "tx1", f.batchId); okR(u, "ย้อน"); eq(u.status, "UNDONE", "ผล");
      const ps = await prodsOf(U.tx1); ok(ps.length > 0, "ไม่มีสินค้าที่สร้าง"); eq(ps.filter((p) => p.status !== "ARCHIVED").map((p) => thOf(p.title)), [], "สินค้ายังไม่ถูกเก็บ");
      await flowAp("imp", "tx1", "PRODUCTS", csvBytes(P7_H, nameRows(2, "ทัวร์ชุดใหม่")), "ใหม่.csv");
    });
    await st("TX-2", "[service] T-2 (N2) ย้อน partial → มีคนถือที่รอบที่ยังไม่ถูกยกเลิก → ย้อนซ้ำ ⇒ UNDO_BLOCKED DEPARTURE_SOLD · ชุดกลับ APPLIED (ไม่ค้าง UNDOING) · audit undo_halted · ข้อความไม่บอก 'ยังไม่ได้เปลี่ยนอะไร' · ดัชนี running ถูกปล่อย (ชุดใหม่ของหน่วย apply ได้)", async () => {
      const f = await flowAp("imp", "tx2", "DEPARTURES", csvBytes(D7_H, depRows(3, "23/02/2570")), "ย้อนค้าง.csv");
      const rs = await rowsDb(f.batchId); const d1 = rs.find((r: Any) => r.rowNo === 1)?.refId, d2 = rs.find((r: Any) => r.rowNo === 2)?.refId;
      const off = await inject("TripDeparture", tA, `NEW.id = '${d2}' AND NEW.status = 'CANCELLED'`, "UPDATE");
      let u1: Rec; try { u1 = await ud("imp", "tx2", f.batchId); } finally { await off(); }
      codeR(u1, "UNDO_BLOCKED", "ย้อนครั้งแรก");
      await q(`UPDATE "TripDeparture" SET held = 1 WHERE id = $1`, [d1]);
      try {
        const u2 = await ud("imp", "tx2", f.batchId); codeR(u2, "UNDO_BLOCKED", "ย้อนซ้ำ"); ok(asArr(u2.blockers).some((x) => x.code === "DEPARTURE_SOLD"), `blockers: ${fmt(u2.blockers)}`);
        for (const r of [u1, u2]) ok(!/ยังไม่ได้เปลี่ยน|ไม่ได้เปลี่ยนอะไร/.test(String(r.reason)), `ข้อความ: ${r.reason}`);
        eq((await batchDb(f.batchId)).status, "APPLIED", "ชุดไม่ค้าง UNDOING");
        ok((await auditOf(tA, "trips.import.undo_halted")).some((x) => x.targetId === f.batchId), "ไม่มี audit undo_halted");
        await flowAp("imp", "tx2", "DEPARTURES", csvBytes(D7_H, depRows(1, "24/02/2570")), "ชุดใหม่.csv");
      } finally { await q(`UPDATE "TripDeparture" SET held = 0 WHERE id = $1`, [d1]); }
    });
    await st("TX-3", "[service] T-3 (N3) PRODUCTS ยืนยัน → ย้อน → อัปไฟล์เดิม (เปิดกลับ) → ตรวจแห้ง CREATE → ยืนยัน ⇒ DONE ทุกแถว failed 0 (= ผลตรวจแห้ง) · สินค้าใหม่ DRAFT ของเดิม ARCHIVED · ประวัติแถวรอบก่อน (ชี้สินค้าเดิม) ยังอยู่", async () => {
      const bytes = csvBytes(P7_H, [["เกาะกลับมา", "เช้า", "08:00", "3:00", "900", ""], ["เกาะกลับมา", "บ่าย", "13:00", "3:00", "800", ""]]);
      const f = await flowAp("imp", "tx3", "PRODUCTS", bytes, "กลับมา.csv"); const oldPid = (await prodsOf(U.tx3))[0]?.id; ok(oldPid, "ไม่มีสินค้ารอบแรก");
      okR(await ud("imp", "tx3", f.batchId), "ย้อน");
      const again = await up("imp", "tx3", "PRODUCTS", bytes, "กลับมา.csv"); okR(again, "อัปซ้ำ"); eq(again.batchId, f.batchId, "ชุดเดิม");
      const g = await gs("imp", "tx3", again.batchId); const p = await pv("imp", "tx3", again.batchId, g.mapping); okR(p, "ตรวจแห้ง"); eq([rowOf(p, 1)?.action, rowOf(p, 2)?.action], ["CREATE", "CREATE"], "แผน");
      const a = await ap("imp", "tx3", again.batchId, p.previewHash, idk()); okR(a, "ยืนยัน"); eq([a.status, a.failed], ["APPLIED", 0], "ผล");
      const ps = await prodsOf(U.tx3); eq(ps.map((x) => x.status).sort(), ["ARCHIVED", "DRAFT"], "สินค้า");
      const hist = (await q(`SELECT 1 FROM "TripImportRow" WHERE "refId" = $1`, [oldPid])).length + (JSON.stringify(await batchDb(f.batchId)).includes(oldPid) ? 1 : 0);
      ok(hist > 0, "ประวัติแถวรอบก่อนหาย (ไม่มีอะไรชี้สินค้าเดิม)");
    });
    await st("TX-4", "[service] T-4 (N5ก) ฉีดล้ม setPrice ของแถวผู้สร้าง ⇒ แถว FAILED ผูก refId สินค้าที่สร้างแล้ว · ย้อน ⇒ สินค้านั้น ARCHIVED · นำเข้าไฟล์แก้แล้วไม่ติด PRODUCT_EXISTS (แถว CREATE)", async () => {
      const off = await inject("TripPrice", tA, `NEW."amountMinor" = 777700`, "INSERT OR UPDATE");
      let f: Any; try { f = await flowAp("imp", "tx4", "PRODUCTS", csvBytes(P7_H, [["เกาะราคาล้ม", "เช้า", "08:00", "3:00", "7777", ""]]), "ราคาล้ม.csv"); } finally { await off(); }
      const r = (await rowsDb(f.batchId))[0]; const pid = (await prodsOf(U.tx4))[0]?.id;
      eq([r?.status, r?.refType, r?.refId, f.a.failed], ["FAILED", "TripProduct", pid, 1], "แถว");
      okR(await ud("imp", "tx4", f.batchId), "ย้อน"); eq((await prodsOf(U.tx4)).map((x) => x.status), ["ARCHIVED"], "สินค้า");
      const g = await flowPv("imp", "tx4", "PRODUCTS", csvBytes(P7_H, [["เกาะราคาล้ม", "เช้า", "08:00", "3:00", "7000", ""]]), "ราคาแก้.csv");
      eq(rowOf(g.p, 1)?.action, "CREATE", `นำเข้าใหม่: ${fmt(rowOf(g.p, 1))}`);
    });
    await st("TX-5", "[service] T-5 (N5ข) บริการ commit แล้วเขียนผลแถวล้ม (แบบ AP-8) + ถอดผู้เริ่มชุด → ผู้อื่นย้อน ⇒ UNDONE · ไม่มีรอบ OPEN กำพร้าในหน่วย", async () => {
      const f = await flowPv("impg2", "tx5", "DEPARTURES", csvBytes(D7_H, depRows(4, "25/02/2570")), "กำพร้า.csv");
      const off = await inject("TripImportRow", tA, `NEW."batchId" = '${f.batchId}' AND NEW."rowNo" = 2 AND NEW.status <> 'PLANNED'`, "UPDATE");
      try { await ap("impg2", "tx5", f.batchId, f.p.previewHash, idk()); } finally { await off(); }
      ok((await depsOf(U.tx5)).length >= 2, `บริการไม่ได้ commit รอบแถว 2 (${(await depsOf(U.tx5)).length})`);
      await q(`DELETE FROM "Membership" WHERE "userId" = $1 AND "tenantId" = $2`, [USR.impg2, tA]); await expire(f.batchId);
      const u = await ud("imp2", "tx5", f.batchId); okR(u, "ย้อน"); eq(u.status, "UNDONE", "ผล");
      eq((await depsOf(U.tx5)).filter((d) => d.status !== "CANCELLED").map((d) => iso(d.startsAt)), [], "รอบ OPEN กำพร้า");
    });
    await st("TX-6", "[service] T-6 (N6) คีย์เดิม 2 คำขอพร้อมกันบน PRODUCTS 5 ตัวเลือก ⇒ ผล ⊆ {ok, BUSY} · ยืนยันจนครบ ⇒ ตัวเลือก 5 ชื่อไม่ซ้ำ (TripOption ต่อ (สินค้า, ชื่อ) = 1)", async () => {
      const f = await flowPv("imp", "tx6", "PRODUCTS", csvBytes(P7_H, ["ก", "ข", "ค", "ง", "จ"].map((o) => ["เกาะหลายตัวเลือก", `รอบ${o}`, "08:00", "3:00", "900", ""])), "หลายตัวเลือก.csv");
      const key = idk(); const rs = await Promise.all([ap("imp", "tx6", f.batchId, f.p.previewHash, key), ap("imp", "tx6", f.batchId, f.p.previewHash, key)]);
      ok(rs.every((r) => ["OK", "BUSY"].includes(codeOf(r))), `ผล: ${fmt(rs)}`);
      for (let i = 0; i < 5 && (await batchDb(f.batchId)).status !== "APPLIED"; i++) await ap("imp", "tx6", f.batchId, f.p.previewHash, key);
      eq((await batchDb(f.batchId)).status, "APPLIED", "ชุด");
      const ps = await prodsOf(U.tx6); eq(ps.length, 1, "สินค้า");
      const names = (await optsOf(ps[0].id)).map((o) => thOf(o.name)).sort(); eq(names, ["รอบก", "รอบข", "รอบค", "รอบง", "รอบจ"], "ตัวเลือก");
    });
    await st("TX-7", "[service] T-7 (m-3) คอลัมน์ 'Passport No' ⇒ ค่าไม่อยู่ใน TripImportBatch.parsed (หลังอัปโหลด) · คอลัมน์ที่ไม่ได้จับคู่ ⇒ ค่าไม่อยู่ใน parsed หลังตรวจแห้ง", async () => {
      const f = await flowPv("imp", "tx7", "PRODUCTS", csvBytes([...P7_H, "Passport No", "สีเรือ"], [["เกาะพาสปอร์ต", "เช้า", "08:00", "3:00", "900", "", "ZZ9876543", "ม่วงคิวซีหนึ่งสิบ"]]), "pp.csv");
      const txt = String((await q<{ t: string }>(`SELECT coalesce(parsed::text, '') AS t FROM "TripImportBatch" WHERE id = $1`, [f.batchId]))[0]?.t ?? "");
      ok(!txt.includes("ZZ9876543"), "เลขพาสปอร์ตอยู่ใน parsed"); ok(!txt.includes("ม่วงคิวซีหนึ่งสิบ"), "ค่าคอลัมน์ไม่จับคู่อยู่ใน parsed");
      ok(txt.includes("เกาะพาสปอร์ต"), "parsed ไม่มีข้อมูลที่จับคู่ (ตัวควบคุม)");
    });
    await st("TX-8", "[service] T-8 (m-4) ชุด UNDONE อายุ 10 วัน → อัปไฟล์เดิม (เปิดกลับ DRAFT) → ผู้อื่นอัปไฟล์อื่นในหน่วยเดียวกัน ⇒ ชุดที่เปิดกลับยังอยู่ · ตรวจแห้ง/ยืนยันได้", async () => {
      const bytes = csvBytes(P7_H, [["เกาะเปิดกลับ", "เช้า", "08:00", "3:00", "900", ""]]);
      const f = await flowAp("imp", "tx8", "PRODUCTS", bytes, "เปิดกลับ.csv"); okR(await ud("imp", "tx8", f.batchId), "ย้อน");
      const old = new Date(NOW0.getTime() - 10 * DAY);
      await q(`UPDATE "TripImportBatch" SET "createdAt" = $2, "updatedAt" = $2, "committedAt" = $2, "undoneAt" = $2 WHERE id = $1`, [f.batchId, old]);
      const again = await up("imp", "tx8", "PRODUCTS", bytes, "เปิดกลับ.csv"); okR(again, "อัปซ้ำ"); eq([again.batchId, (await batchDb(f.batchId))?.status], [f.batchId, "DRAFT"], "เปิดกลับ");
      okR(await up("imp2", "tx8", "PRODUCTS", csvBytes(P7_H, [["เกาะไฟล์อื่น", "เช้า", "08:00", "3:00", "900", ""]]), "อื่น.csv"), "ผู้อื่นอัปโหลด");
      ok(await batchDb(f.batchId), "ชุดที่เปิดกลับถูกลบ");
      const g = await gs("imp", "tx8", f.batchId); const p = await pv("imp", "tx8", f.batchId, g.mapping); okR(p, "ตรวจแห้ง");
      const a = await ap("imp", "tx8", f.batchId, p.previewHash, idk()); okR(a, "ยืนยัน"); eq(a.status, "APPLIED", "ผล");
    });
  });

  // ═══════════════ FT fitness (มติ M9 · ตรวจหลังผู้สร้าง commit) ═══════════════
  const fitSrc = read("scripts/fitness.mts");
  await group("FT", "fitness: เส้น trips→dorm + ข้อแบบ F2.2 ตรึงไฟล์ต้นทาง import-file.ts → เป้า dorm/import-parse เท่านั้น", () => (/"trips→dorm"/.test(fitSrc) && /import-file/.test(fitSrc) ? null : "fitness.mts ยังไม่มีเส้น trips→dorm/ข้อของ import-file"), async () => {
    let real = "";
    await st("FT-1", "[code] ต้นไม้จริง: F2.1 ✅ และทุกบรรทัดของข้ออะแดปเตอร์ (มีคำว่า import-file) ✅", () => {
      real = runFitness(ROOT); const f21 = fitLines(real, /\[F2\.1\]/), adp = fitLines(real, /import-file/);
      ok(f21.length && f21.every((l) => l.includes("✅")), `F2.1: ${fmt(f21)}`); ok(adp.length && adp.every((l) => l.includes("✅")), `ข้ออะแดปเตอร์: ${fmt(adp)}`);
    });
    await st("FT-2", "[code] จับได้จริง 1: ไฟล์ทัวร์อื่น import dorm/import-parse ตรง ⇒ ข้ออะแดปเตอร์ ❌ (ระบุไฟล์ละเมิด)", () => {
      const out = runFitness(mirrorRoot({ "src/lib/modules/trips/zz-t110qc-violator.ts": VIOL })); const adp = fitLines(out, /import-file/);
      ok(adp.some((l) => l.includes("❌") && /zz-t110qc-violator/.test(l)), `ไม่จับ: ${fmt(adp)}`);
    });
    await st("FT-3", "[code] จับได้จริง 2: import-file.ts import เป้าอื่นของหอ (@/lib/modules/dorm/import) ⇒ ข้ออะแดปเตอร์ ❌", () => {
      const orig = read(ADAPTER); ok(orig, "ไม่มี import-file.ts");
      const out = runFitness(mirrorRoot({ [ADAPTER]: `import "@/lib/modules/dorm/import";\n${orig}` })); const adp = fitLines(out, /import-file/);
      ok(adp.some((l) => l.includes("❌")), `ไม่จับ: ${fmt(adp)}`);
    });
  });

  await st("PC-11", "[service] ปิดท้าย: ไม่มีคำขอออกนอกเครื่องตลอดการรัน · trigger ฉีดล้มถูกถอดหมด", async () => {
    eq(BLOCKED, [], "คำขอออกนอก"); eq((await q(`SELECT 1 FROM pg_trigger WHERE tgname LIKE 't110qc_fail_%'`)).length, 0, "trigger ค้าง");
  });
  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { await sweepTriggers(); } catch (e) { console.log(`  ⚠️ ถอด trigger: ${errMsg(e)}`); }
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  for (const d of TMP_DIRS) { try { rmSync(d, { recursive: true, force: true }); } catch { /* */ } }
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
console.log(`\n===== QC TRIPS T1.10a · นำเข้า Excel/CSV (แกน + สินค้า + รอบเดี่ยว) =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} · ข้าม ${skipped.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`แดง "ยังไม่สร้าง": ${notBuilt.join(" ") || "ไม่มี"} · พัง (ข้อสอบ/ฟิกซ์เจอร์): ${broken.join(" ") || "ไม่มี"} · แดงอื่น: ${otherRed.join(" ") || "ไม่มี"}`);
for (const i of INFO) console.log(`ℹ️ ${i}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), notBuilt, broken, otherRed, skipped: skipped.map((c) => c.id), groups: groupsOut })}`);
process.exit(exitCode);
