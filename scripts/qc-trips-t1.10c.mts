// QC — TRIPS T1.10c · นำเข้าการจองล่วงหน้า (ชนิด BOOKINGS) 🔴 เงิน/ที่นั่ง · ระดับเต็ม
// oracle ของผู้เขียนข้อสอบ รอบ 0 — builder ห้ามแก้ไฟล์นี้ (แย้ง = wo-notes · ORACLE-EDIT เฉพาะผู้เขียนข้อสอบ/ผู้คุม)
// ใบสั่ง: ledger/trips-briefs/T1.10.md หัวข้อ "T1.10c — ใบสรุปปัจจุบัน" (c.1–c.15) + "มติผู้คุม รอบ 4" (V1–V5 + MINOR + ข้อตรวจเพิ่ม 8 ข้อ · ชนะใบสรุป)
//   + scratchpad/t1.10/review-brief.md (B1–B4 · M1–M3 · M10 · M11) + scratchpad/t1.10/review-brief-c.md (C-B1 · C-M1…C-M4 · C-m1…C-m3)
//
// กลุ่ม: PC ตัวควบคุม + ข้อพิสูจน์ c.15 บนโค้ดปัจจุบัน (ต้องเขียวก่อนมีงาน)   P0 การจองช่องทางอื่นต้องได้ผลเดิมกับงานเลยกำหนด (เขียวทั้งก่อน/หลัง)
//   BJ งานเลยกำหนดกับการจอง IMPORT (V3 · c.9)   BF ช่องของไฟล์/เดาคอลัมน์ (c.2)   BP ตรวจแห้งต่อแถว (c.3 c.6 c.7 V4 MINOR)
//   BA ยืนยัน (c.4 · B4 · M11 · เลขคิดมือ c.11)   BU ย้อน 3 ขั้น (c.5 · V1 V2)   BC ข้อมูลบุคคลหลังลบตามกำหนด (V5)   PC-11 ค่าคงที่ปิดท้าย
//   กลุ่มที่ของยังไม่มี ⇒ แดงข้อเดียว "<กลุ่ม>-0 ยังไม่สร้าง" · ตัวควบคุม/P0/ข้อสอบพัง ⇒ broken
// 🔴 นาฬิกา: บริการรับ opts.now / SellCtx.now = NOW0 (2026-12-09 10:00 เวลาไทย) · ไม่พึ่งนาฬิกาจริง
// 🔴 ร้านชั่วคราว slug `trips-t110c-*` ลบใน finally + กวาดค้างตอนเริ่ม · trigger ชั่วคราว `t110cqc_fail_*` ผูก tenantId ร้านชั่วคราว
// 🔴 ไม่มีคำขอออกนอกเครื่อง · ไฟล์ทดสอบสร้างในหน่วยความจำ · ที่เก็บไฟล์ฉีดผ่าน opts.put/del (OD-1 ของรอบ a)
// คำแนะนำของผู้เขียนข้อสอบ OF-n อยู่ท้ายไฟล์
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-t1.10c.mts   (ห้าม timeout ครอบ · ห้าม kill กลางคัน)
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

const LABEL = "qc-trips-t1.10c";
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
const rid = (p: string) => `t110cqc${p}${Date.now().toString(36)}${hex(3)}`.toLowerCase();
const SLUG = "trips-t110c-";
const EMAIL_PREFIX = "trips-t110c-";
const MIN = 60_000, HOUR = 3_600_000, DAY = 86_400_000;
const BKK = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const NOW0 = BKK("2026-12-09", "10:00");
const bkkYmd = (d: Date) => new Date(d.getTime() + 7 * HOUR).toISOString().slice(0, 10);
const ymdAdd = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const endOfBkkDay = (ymd: string) => new Date(Date.parse(`${ymd}T23:59:59.999+07:00`));
const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : d ? new Date(String(d)).toISOString() : null);
const THAI_RE = /[\u0E00-\u0E7F]/;
const FORMULA_START = /^[=+\-@＝＋－＠\t\r]/;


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
  ok(/^t110cqc[a-z0-9]+$/.test(tenant), "ฉีดล้มได้เฉพาะร้านชั่วคราว");
  const fn = `t110cqc_fail_${table.toLowerCase()}`;
  await pool.query(`CREATE OR REPLACE FUNCTION ${fn}() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN IF NEW."tenantId" = '${tenant}' AND (${cond}) THEN RAISE EXCEPTION 't110cqc injected failure'; END IF; RETURN NEW; END $f$`);
  await pool.query(`DROP TRIGGER IF EXISTS ${fn} ON "${table}"`);
  await pool.query(`CREATE TRIGGER ${fn} BEFORE ${ops} ON "${table}" FOR EACH ROW EXECUTE FUNCTION ${fn}()`);
  INJECTED.add(`${table}|${fn}`);
  return async () => { await pool.query(`DROP TRIGGER IF EXISTS ${fn} ON "${table}"`); await pool.query(`DROP FUNCTION IF EXISTS ${fn}()`); INJECTED.delete(`${table}|${fn}`); };
}
async function sweepTriggers() {
  for (const r of await q<{ tg: string; tb: string }>(`SELECT t.tgname AS tg, c.relname AS tb FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid WHERE t.tgname LIKE 't110cqc_fail_%' AND NOT t.tgisinternal`)) await pool.query(`DROP TRIGGER IF EXISTS ${r.tg} ON "${r.tb}"`);
  for (const r of await q<{ f: string }>(`SELECT proname AS f FROM pg_proc WHERE proname LIKE 't110cqc_fail_%'`)) await pool.query(`DROP FUNCTION IF EXISTS ${r.f}()`);
}


/** trigger ผลข้างเคียงชั่วคราว (AFTER <ops>): จำลองเหตุการณ์แทรก เช่น ขายหน้าร้านระหว่างยืนยัน · รับเงินระหว่างตัวกั้นกับขั้น ① — ชื่อขึ้นต้น t110cqc_fail_ ให้ตัวกวาดเก็บ */
async function sideEffect(table: string, tenant: string, cond: string, stmt: string, ops = "UPDATE"): Promise<() => Promise<void>> {
  ok(/^t110cqc[a-z0-9]+$/.test(tenant), "ผลข้างเคียงได้เฉพาะร้านชั่วคราว");
  const fn = `t110cqc_fail_side_${table.toLowerCase()}`;
  await pool.query(`CREATE OR REPLACE FUNCTION ${fn}() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN IF NEW."tenantId" = '${tenant}' AND (${cond}) THEN ${stmt}; END IF; RETURN NEW; END $f$`);
  await pool.query(`DROP TRIGGER IF EXISTS ${fn} ON "${table}"`);
  await pool.query(`CREATE TRIGGER ${fn} AFTER ${ops} ON "${table}" FOR EACH ROW EXECUTE FUNCTION ${fn}()`);
  return async () => { await pool.query(`DROP TRIGGER IF EXISTS ${fn} ON "${table}"`); await pool.query(`DROP FUNCTION IF EXISTS ${fn}()`); };
}

// ═══════════════ สเปก (ใบสรุป T1.10c + มติผู้คุมรอบ 4) ═══════════════
const M = "src/lib/modules/trips/";
const IMPORT = M + "import.ts";
const BOOK_REQ = ["adults", "bookerName", "date", "product", "time"];
const H_B = ["สินค้า", "ตัวเลือก", "วันเดินทาง", "เวลา", "ชื่อผู้จอง", "โทร", "อีเมล", "ผู้ใหญ่", "เด็ก", "ราคาผู้ใหญ่", "ราคาเด็ก", "ราคารวม", "รับแล้ว", "เลขที่จอง", "เอเจนซี่", "หมายเหตุ"];
const MAP_B = { 0: "product", 1: "option", 2: "date", 3: "time", 4: "bookerName", 5: "phone", 6: "email", 7: "adults", 8: "children", 9: "adultPrice", 10: "childPrice", 11: "total", 12: "paid", 13: "externalRef", 14: "agency", 15: "note" };
type BRow = { date?: string; time?: string; product?: string; option?: string; name?: string; phone?: string; email?: string; a?: string; c?: string; ap?: string; cp?: string; total?: string; paid?: string; ref?: string; agency?: string; note?: string };
let phoneSeq = 0;
const freshPhone = () => { phoneSeq++; return `09${String(10_000_000 + ((Date.now() % 9_000_000) + phoneSeq * 7_919) % 89_999_999).padStart(8, "0").slice(-8)}`; };
const brow = (o: BRow): string[] => [o.product ?? "เกาะพีพี", o.option ?? "เต็มวัน", o.date ?? "15/01/2570", o.time ?? "08:30", o.name ?? `ลูกค้านำเข้า ${hex(2)}`, o.phone ?? freshPhone(), o.email ?? "", o.a ?? "1", o.c ?? "", o.ap ?? "", o.cp ?? "", o.total ?? "", o.paid ?? "", o.ref ?? "", o.agency ?? "", o.note ?? ""];
const bcsv = (rows: BRow[], headers = H_B) => csvBytes(headers, rows.map(brow));
const ADULT = 250_000, CHILD = 180_000;
const OVR_REASON = "IMPORT: ราคาจากไฟล์นำเข้าของร้าน"; // เหตุราคาแก้มือต้อง ≥ 10 อักษร (บริการ: REASON_REQUIRED) — ใบ c.7 เขียน reason:"IMPORT"
const PERM_IMP: Record<string, boolean> = { "trips.import": true, "trips.product.view": true, "trips.departure.view": true, "trips.booking.view": true, "trips.booking.create": true, "trips.seat.sell": true, "trips.price.override": true,
  "trips.booking.cancel": true, "trips.refund.request": true, "trips.refund.approve": true, "trips.refund.execute": true, "trips.departure.edit": true, "trips.departure.status": true, "trips.product.edit": true, "trips.price.edit": true };
const without = (...ks: string[]) => Object.fromEntries(Object.entries(PERM_IMP).filter(([k]) => !ks.includes(k)));
const LIVE = ["CONFIRMED", "PART_PAID", "PAID", "PENDING", "HOLD"];
const OPEN_REQ = ["REQUESTED", "QUOTED", "APPROVED", "EXECUTING", "FAILED"];
const PII_RE = (vals: string[]) => vals.filter(Boolean);

const tenantIds: string[] = [];
/** รอบที่ข้อสอบตั้งตัวนับด้วย SQL (ไม่เข้าค่าคงที่ sold = Σ ที่นั่ง) */
const RAW_DEPS = new Set<string>();
/** การจองนำเข้าที่ข้อสอบรับเงินจริงเอง (RX-1) — ไม่เข้าค่าคงที่ "การจอง IMPORT ไม่มี TripMoneyEvent" (เงินไม่ได้มาจากตัวนำเข้า) */
const PAID_BY_TEST = new Set<string>();
let exitCode = 1;
process.on("unhandledRejection", (e) => { record("FATAL", "unhandledRejection", "FAIL", errMsg(e)); });

try {
  try { await sweepTriggers(); const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id); if (stale.length) await cleanupTenants(stale); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ กวาดค้าง: ${errMsg(e)}`); }

  const TRI = await tryImport("@/lib/modules/trips");
  const IFLD = await tryImport("@/lib/modules/trips/import-fields");
  const NCORE = await tryImport("@/lib/modules/trips/notify-core");
  const SETI = await tryImport("@/lib/core/settings");
  const APV = await tryImport("@/lib/modules/approval/service");
  const fnOf = (m: { mod: Rec | null }, n: string): AnyFn | null => (typeof m.mod?.[n] === "function" ? (m.mod[n] as AnyFn) : null);
  const fieldsReg = asRec(IFLD.mod?.TRIP_IMPORT_FIELDS);
  const bookingsBuilt = () => !!(fieldsReg && Array.isArray(fieldsReg.BOOKINGS));
  const needBookings = () => (bookingsBuilt() ? (fnOf(TRI, "uploadTripImport") ? null : "facade ไม่มี uploadTripImport") : "TRIP_IMPORT_FIELDS.BOOKINGS ยังไม่มี (import-fields.ts)");
  const jobsSrc = stripComments(read(M + "jobs.ts"));
  const needJobs = () => (/'IMPORT'|"IMPORT"/.test(jobsSrc) ? null : "jobs.ts ยังไม่แยกช่องทาง IMPORT (c.9 · V3)");
  const PUTS: number[] = [];
  const putRec = async (_p: string, d: Uint8Array) => { PUTS.push(d.length); };
  const delRec = async () => 200;
  const svc = async (n: string, ctx: Rec, input: Rec, opts: Rec = { now: NOW0 }): Promise<Rec> => {
    const f = fnOf(TRI, n); if (!f) throw new AssertFail(`${NB}: facade ไม่มี ${n}`);
    try { const r = await f(ctx, input, opts); return asRec(r) ?? (typeof r === "string" ? { ok: true, csv: r } : { ok: "NONE", r }); } catch (e) { return { ok: "THROW", e: errMsg(e) }; }
  };
  const ext = async (n: string, ...a: unknown[]): Promise<Rec> => {
    const f = fnOf(TRI, n); if (!f) throw new AssertFail(`ไม่มี ${n} ใน facade trips (${TRI.err.slice(0, 80)})`);
    try { return asRec(await f(...a)) ?? { ok: "NONE" }; } catch (e) { return { ok: "THROW", e: errMsg(e) }; }
  };
  const codeOf = (r: Rec | null | undefined) => (r?.ok === true ? "OK" : r?.ok === false ? String(r.code) : `?${fmt(r).slice(0, 80)}`);
  const okR = (r: Rec, what: string) => ok(r.ok === true, `${what}: ${fmt(r)}`);
  const codeR = (r: Rec, code: string | string[], what: string) => { const cs = Array.isArray(code) ? code : [code]; ok(r.ok === false && cs.includes(String(r.code)), `${what}: ต้อง ${cs.join("|")} ได้ ${fmt(r)}`); };
  const V = (r: Rec, what: string): Rec => { okR(r, what); return asRec(r.value) ?? {}; };
  const reasonsOk = (r: Rec, what: string) => ok(typeof r.reason === "string" && THAI_RE.test(r.reason as string) && typeof r.reasonEn === "string" && (r.reasonEn as string).trim().length > 0, `${what}: ต้องมี reason ไทย + reasonEn ได้ ${fmt(r)}`);
  const pvRows = (r: Rec) => asArr(r.rows);
  const rowOf = (r: Rec, n: number) => pvRows(r).find((x) => Number(x.rowNo) === n) ?? null;
  const issuesOf = (x: Rec | null) => asArr(x?.issues);
  const codes = (x: Rec | null) => issuesOf(x).map((i) => String(i.code));
  const mustFix = (x: Rec | null, code: string, what: string) => { ok(x?.severity === "MUST_FIX" && codes(x).includes(code), `${what}: ต้อง MUST_FIX ${code} ได้ ${fmt(x)}`); for (const i of issuesOf(x)) reasonsOk(i, `${what} ${i.code}`); };

  // ═══════════════ ฟิกซ์เจอร์ ═══════════════
  const tA = rid("ta"), tB = rid("tb");
  const U: Record<string, string> = {};
  const USR: Record<string, string> = {};
  const PRD: Record<string, { id: string; opt: string; pt: Record<string, string> }> = {};
  let setupErr = "";
  const actorOf = (role: string, userId: string) => ({ role, unitAccess: ["*"], permissions: {}, userId });
  const setRaw = async (tenant: string, key: string, scopeId: string, value: unknown, scope = "UNIT") => {
    await pool.query(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = $2 AND scope = $3 AND "scopeId" = $4`, [tenant, key, scope, scopeId]);
    await insertRow("SettingValue", { id: rid("sv"), tenantId: tenant, key, scope, scopeId, value: JSON.stringify(value), effectiveFrom: new Date("1970-01-01T00:00:00Z"), updatedAt: new Date() });
  };
  const mkUser = async (tenant: string, key: string, role: string, perms: Record<string, boolean> = {}) => {
    const u = rid(`u${key}`);
    await insertRow("User", { id: u, email: `${EMAIL_PREFIX}${key}-${STAMP}@qc.invalid`, name: `ผู้ทดสอบ ${key}`, updatedAt: new Date() });
    await insertRow("Membership", { id: rid("mb"), userId: u, tenantId: tenant, role, unitAccess: JSON.stringify(["*"]), permissions: JSON.stringify(perms), acceptedAt: new Date(), invitedAt: new Date(), updatedAt: new Date() });
    USR[key] = u; return u;
  };
  const mkUnit = async (tenant: string, key: string, type = "TRIPS", tz = "Asia/Bangkok") => {
    const id = rid(`n${key}`);
    await insertRow("BusinessUnit", { id, tenantId: tenant, type, status: "ACTIVE", name: `หน่วย ${key}`, slug: `${SLUG}${key.toLowerCase()}-${STAMP}`, settings: JSON.stringify({ timezone: tz }), updatedAt: new Date() });
    U[key] = id; return id;
  };
  /** สินค้า ACTIVE "เกาะพีพี" · ตัวเลือก "เต็มวัน" 480 นาที · ผู้ใหญ่ 250000 · เด็ก 180000 (แถวดิบแบบ qc-trips-t0.7) */
  const mkProd = async (key: string, tenant: string, currency = "THB", withChild = true) => {
    const id = rid(`p${key}`), o = rid(`o${key}`); const unitId = U[key];
    await insertRow("TripProduct", { id, tenantId: tenant, unitId, slug: `t110cqc-${key}-${STAMP}`.toLowerCase().replace(/[^a-z0-9-]/g, ""), productType: currency === "THB" ? "TOUR" : "LIVEABOARD" /* CHECK TripProduct_thb_unless_liveaboard */, sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: "เกาะพีพี" }), body: "{}", currency, deepDive: false, crossBorder: false, publishedAt: new Date("2026-01-01"), updatedAt: new Date() });
    await insertRow("TripOption", { id: o, tenantId: tenant, unitId, productId: id, name: JSON.stringify({ th: "เต็มวัน" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    const pt: Record<string, string> = {};
    for (const [i, code] of (withChild ? ["ADULT", "CHILD", "INFANT"] : ["ADULT", "INFANT"]).entries()) pt[code] = await insertRow("TripPaxType", { id: rid(`pt${code}`), tenantId: tenant, unitId, productId: id, code, label: JSON.stringify({ th: code }), countsCapacity: code !== "INFANT", active: true, sortOrder: i, updatedAt: new Date() });
    for (const [code, amount] of [["ADULT", ADULT], ["CHILD", CHILD], ["INFANT", 0]] as const) if (pt[code]) await insertRow("TripPrice", { id: rid("pr"), tenantId: tenant, unitId, productId: id, optionId: null, paxTypeId: pt[code], cabinTypeId: null, seasonId: null, departureId: null, currency, amountMinor: amount, weekdayMask: null, priority: 0, updatedAt: new Date() });
    PRD[key] = { id, opt: o, pt }; return PRD[key];
  };
  const C = (user: string, tenant = tA) => ({ tenantId: tenant, actorUserId: USR[user] });
  const sell = (user: string, unitKey: string, channel = "COUNTER", now: Date = NOW0, tenant = tA): Rec => ({ tenantId: tenant, unitId: U[unitKey], channel, actor: { kind: "STAFF", userId: USR[user] }, now, locale: "th" });
  /** รอบผ่าน createDeparture (ได้ cutoffAt จริง) แล้วตั้งตัวนับด้วย SQL ตามเลขคิดมือ */
  const mkDep = async (unitKey: string, ymd: string, hm: string, cap: number, ctr: { sold?: number; held?: number; reserved?: number } = {}, now: Date = NOW0): Promise<string> => {
    const p = PRD[unitKey]; const [h, m] = hm.split(":").map(Number);
    const r = await ext("createDeparture", C("owner"), { unitId: U[unitKey], productId: p.id, optionId: p.opt, localDate: ymd, departTimeMin: h * 60 + m, capacity: cap }, { now });
    ok(r.ok === true && r.id, `createDeparture ${unitKey} ${ymd} ${hm}: ${fmt(r)}`);
    if (ctr.sold || ctr.held || ctr.reserved) RAW_DEPS.add(String(r.id));
    if (ctr.sold || ctr.held || ctr.reserved) await q(`UPDATE "TripDeparture" SET sold = $2, held = $3, reserved = $4 WHERE id = $1`, [r.id, ctr.sold ?? 0, ctr.held ?? 0, ctr.reserved ?? 0]);
    return String(r.id);
  };
  const lineOf = (unitKey: string, dep: string, a: number, c = 0): Rec => {
    const p = PRD[unitKey];
    return { productKind: "TRIP", unitId: U[unitKey], productId: p.id, slotId: dep, optionId: p.opt, pax: [["ADULT", a], ["CHILD", c]].filter(([, n]) => Number(n) > 0).map(([code, n]) => ({ paxTypeId: p.pt[String(code)], qty: Number(n) })) };
  };
  let bkN = 0;
  /** จองผ่านบริการจริง (quoteTrips → bookTripsNow · PAY_LATER) */
  const bookNow = async (o: { user?: string; unit: string; dep: string; a: number; c?: number; channel?: string; now?: Date; key?: string; overrides?: Rec[]; canOverride?: boolean; booker?: Rec; approvals?: Rec[] }): Promise<{ r: Rec; req: Rec; ctx: Rec; id: string }> => {
    const ctx = sell(o.user ?? "owner", o.unit, o.channel ?? "COUNTER", o.now ?? NOW0);
    const lines = [lineOf(o.unit, o.dep, o.a, o.c ?? 0)];
    const qopts: Rec = { ...(o.overrides ? { overrides: o.overrides } : {}), ...(o.canOverride ? { canOverride: true } : {}), ...(o.approvals ? { overrideApprovals: o.approvals } : {}) };
    const qv = await ext("quoteTrips", ctx, { lines }, qopts);
    if (qv.ok !== true) return { r: qv, req: {}, ctx, id: "" };
    const quote = asRec(qv.value) ?? {};
    bkN++;
    const req: Rec = { quote: { lines }, quoteId: quote.quoteId, quoteExpiresAt: quote.expiresAt, idempotencyKey: o.key ?? `t110cbk${hex(5)}`, booker: o.booker ?? { name: `ลูกค้าหน้าร้าน ${bkN}`, phone: freshPhone() }, pay: { method: "PAY_LATER" },
      ...(o.overrides ? { priceOverrides: o.overrides } : {}), ...(o.approvals ? { overrideApprovals: o.approvals } : {}) };
    const r = await ext("bookTripsNow", ctx, req, o.canOverride ? { canOverride: true } : {});
    return { r, req, ctx, id: r.ok === true ? String(asArr(r.value)[0]?.bookingId ?? "") : "" };
  };
  const bk = async (id: string): Promise<Rec> => (await q<Rec>(`SELECT * FROM "TripBooking" WHERE id = $1`, [id]))[0] ?? {};
  const dep = async (id: string): Promise<Rec> => (await q<Rec>(`SELECT capacity, sold, held, reserved, status FROM "TripDeparture" WHERE id = $1`, [id]))[0] ?? {};
  const dues = (bid: string) => q<Rec>(`SELECT * FROM "TripPaymentDue" WHERE "bookingId" = $1 ORDER BY seq`, [bid]);
  const moneyEvs = (bid: string) => q<Rec>(`SELECT * FROM "TripMoneyEvent" WHERE "bookingId" = $1`, [bid]);
  const reqs = (bid: string) => q<Rec>(`SELECT * FROM "TripRefundRequest" WHERE "bookingId" = $1 ORDER BY "createdAt", id`, [bid]);
  const bookingsOnDep = (depId: string) => q<Rec>(`SELECT * FROM "TripBooking" WHERE "departureId" = $1 ORDER BY "createdAt", id`, [depId]);
  const seatsLive = async (depId: string) => Number((await q<{ n: string }>(`SELECT coalesce(sum(i.qty), 0)::text AS n FROM "TripBookingItem" i JOIN "TripBooking" b ON b.id = i."bookingId" JOIN "TripPaxType" pt ON pt.id = i."paxTypeId"
    WHERE b."departureId" = $1 AND i.kind = 'SEAT' AND pt."countsCapacity" AND b.status = ANY($2::text[])`, [depId, ["CONFIRMED", "PART_PAID", "PAID"]]))[0]?.n ?? -1);
  const payable = (b: Rec) => Number(asRec(asRec(b.policySnapshot)?.totals)?.payableSatang ?? b.grossSatang ?? -1);
  const cancelReq = (user: string, unitKey: string, bookingId: string, key: string, reason = "IMPORT_UNDONE:qc", now: Date = NOW0) =>
    ext("cancelTripBooking", sell(user, unitKey, "COUNTER", now), { bookingId, mode: "EXECUTE", reasonKind: "SHOP_FAULT", reason, choice: "MONEY", idempotencyKey: key }, { refund: { canRequest: true, canDecide: true } });
  try {
    await loadTenantTables();
    await insertRow("Tenant", { id: tA, name: "ร้านทัวร์นำเข้าการจอง T110c", slug: `${SLUG}${STAMP}-a`, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(tA);
    await insertRow("Tenant", { id: tB, name: "ร้านอื่น T110c", slug: `${SLUG}${STAMP}-b`, status: "ACTIVE", updatedAt: new Date() }); tenantIds.push(tB);
    await mkUser(tA, "owner", "OWNER"); await mkUser(tA, "owner2", "OWNER");
    await mkUser(tA, "imp", "STAFF", PERM_IMP); await mkUser(tA, "imp2", "STAFF", PERM_IMP); await mkUser(tA, "impg", "STAFF", PERM_IMP); await mkUser(tA, "impo", "STAFF", PERM_IMP);
    await mkUser(tA, "noover", "STAFF", without("trips.price.override")); await mkUser(tA, "nosell", "STAFF", without("trips.seat.sell")); await mkUser(tA, "nocreate", "STAFF", without("trips.booking.create"));
    await mkUser(tA, "noexec", "STAFF", without("trips.refund.execute"));
    await mkUser(tB, "bowner", "OWNER");
    const UNITS = ["pc", "auto", "jA", "jN", "bf", "bk1", "bk2", "bap", "bc", "bcut", "bcc", "bx", "bu", "bua", "bu3", "bu4", "bub", "buv", "bu7", "bdep", "bpii", "bph", "bperm", "bcon", "bres", "bidc",
      "rwa", "rwp", "rwseq", "rwc", "rwe", "jT", "r200", // ORACLE-EDIT T1.10c รอบตรวจซ้ำ: หน่วยของกลุ่ม RW
      "rx1", "rx2", "rx3", "rx4", "rx6", "rx7", "rx8", "rx9"]; // ORACLE-EDIT T1.10c รอบตรวจซ้ำ (มติรอบ 6): หน่วยของกลุ่ม RX
    for (const k of UNITS) await mkUnit(tA, k);
    await mkUnit(tA, "usd"); await mkUnit(tB, "b"); await mkUnit(tA, "tzla", "TRIPS", "America/Los_Angeles"); await mkUnit(tA, "tzki", "TRIPS", "Pacific/Kiritimati");
    for (const k of [...UNITS, "usd", "tzla", "tzki"]) { const r = await (fnOf(SETI, "applyTemplate") as AnyFn)(actorOf("OWNER", USR.owner), { tenantId: tA }, { unitId: U[k], domain: "trips", templateKey: "DIVE_SHOP", overwrite: "KEEP_CUSTOM" }); ok(asRec(r)?.ok === true, `applyTemplate ${k}: ${fmt(r)}`); }
    for (const k of [...UNITS, "tzla", "tzki"]) await mkProd(k, tA);
    await mkProd("usd", tA, "USD");
    // ค่าตั้งหน่วย (ก่อนจอง ⇒ อยู่ใน snapshot): อนุมัติคืนอัตโนมัติ · งานเลยกำหนด
    for (const k of ["auto", "bua", "bub"]) await setRaw(tA, "trips.cancel.autoApproveUpTo", U[k], 100_000);
    for (const k of ["jA", "jN"]) await setRaw(tA, "trips.pay.overdueGraceHours", U[k], 0);
    await setRaw(tA, "trips.pay.overdueAction", U.jA, "AUTO_RELEASE");
    await setRaw(tA, "trips.cancel.autoApproveUpTo", U.rx4, 100_000);
    for (const k of ["jT", "tzla", "tzki"]) { await setRaw(tA, "trips.pay.overdueGraceHours", U[k], 0); await setRaw(tA, "trips.pay.overdueAction", U[k], "AUTO_RELEASE"); }
    // สายอนุมัติราคาแก้มือของหน่วย bap (ผู้อนุมัติ = เจ้าของ)
    const cp = fnOf(APV, "createPolicy"); ok(cp, `ไม่มี approval.createPolicy (${APV.err})`);
    await cp!({ tenantId: tA }, { name: "อนุมัติราคานำเข้า T110c", entityType: "trips.price_override", unitId: U.bap, steps: [{ order: 1, approverRole: "OWNER" }] });
  } catch (e) { setupErr = errMsg(e); console.log(`  ⚠️ ตั้งร้านชั่วคราวไม่สำเร็จ: ${setupErr}`); }
  const needFx = () => ok(!setupErr && U.pc && USR.owner, `ไม่มีฟิกซ์เจอร์ (${setupErr || "ยังไม่ตั้ง"})`);

  // ── ตัวเรียกบริการนำเข้า (สัญญารอบ a · OD-1) ──
  const OPTS0: Rec = { dateFormat: "BE_DMY", onExisting: "SKIP", noPriorPayment: true };
  const up = (user: string, unitKey: string, data: Uint8Array, fileName = `จอง-${hex(3)}.csv`, kind = "BOOKINGS", now: Date = NOW0) =>
    svc("uploadTripImport", C(user), { unitId: U[unitKey], kind, fileName, data }, { now, put: putRec, del: delRec });
  const gs = (user: string, unitKey: string, batchId: unknown) => svc("guessTripImport", C(user), { unitId: U[unitKey], batchId });
  const pv = (user: string, unitKey: string, batchId: unknown, mapping: unknown, options: Rec = {}, now: Date = NOW0) =>
    svc("previewTripImport", C(user), { unitId: U[unitKey], batchId, mapping, options: { ...OPTS0, ...options } }, { now });
  const ap = (user: string, unitKey: string, batchId: unknown, previewHash: unknown, key: string, now: Date = NOW0) =>
    svc("applyTripImport", C(user), { unitId: U[unitKey], batchId, previewHash, idempotencyKey: key }, { now, put: putRec, del: delRec });
  const ud = (user: string, unitKey: string, batchId: unknown, o: { partial?: boolean; now?: Date; reason?: string } = {}) =>
    svc("undoTripImport", C(user), { unitId: U[unitKey], batchId, reason: o.reason ?? "นำเข้าการจองผิดไฟล์ ขอย้อน", ...(o.partial !== undefined ? { partial: o.partial } : {}) }, { now: o.now ?? NOW0, del: delRec });
  const idk = () => `qc${hex(8)}`;
  const flowPv = async (user: string, unitKey: string, rows: BRow[], options: Rec = {}, headers = H_B) => {
    const u = await up(user, unitKey, bcsv(rows, headers)); okR(u, `upload ${unitKey}`);
    const g = await gs(user, unitKey, u.batchId); okR(g, `guess ${unitKey}`);
    const p = await pv(user, unitKey, u.batchId, g.mapping, options); okR(p, `preview ${unitKey}`);
    return { u, g, p, batchId: String(u.batchId) };
  };
  const applyAll = async (user: string, unitKey: string, batchId: string, hash: unknown, key = idk(), now: Date = NOW0) => {
    let a: Rec = {}; for (let i = 0; i < 8; i++) { a = await ap(user, unitKey, batchId, hash, key, now); if (!(a.ok === true && a.status === "APPLYING")) break; } return a;
  };
  const flowAp = async (user: string, unitKey: string, rows: BRow[], options: Rec = {}) => {
    const f = await flowPv(user, unitKey, rows, options);
    const a = await applyAll(user, unitKey, f.batchId, f.p.previewHash); okR(a, `apply ${unitKey}`); eq(a.status, "APPLIED", `สถานะ ${unitKey}`);
    return { ...f, a };
  };
  const rowsDb = (batchId: string) => q<Any>(`SELECT * FROM "TripImportRow" WHERE "batchId" = $1 ORDER BY "rowNo"`, [batchId]);
  const batchDb = async (id: string) => (await q<Any>(`SELECT * FROM "TripImportBatch" WHERE id = $1`, [id]))[0] ?? null;
  const rowBooking = async (batchId: string, rowNo: number) => String((await rowsDb(batchId)).find((r: Any) => r.rowNo === rowNo)?.refId ?? "");
  const expire = (batchId: string) => q(`UPDATE "TripImportBatch" SET "claimUntil" = '2000-01-01' WHERE id = $1`, [batchId]);

  // ═══════════════ PC ตัวควบคุม + ข้อพิสูจน์ c.15 (บนโค้ดปัจจุบัน) ═══════════════
  console.log("\n── PC: ตัวควบคุม + พิสูจน์ c.15 ──");
  await st("PC-1", "[service] ฟิกซ์เจอร์: ร้าน A (หน่วย TRIPS 27 + usd · โปรไฟล์ DIVE_SHOP · สินค้า ACTIVE ผู้ใหญ่ 250000 เด็ก 180000) + ร้าน B · สายอนุมัติราคาแก้มือของหน่วย bap", async () => {
    needFx();
    eq((await q(`SELECT "templateKey" FROM "SettingProfile" WHERE "unitId" = $1 AND domain = 'trips'`, [U.bk1]))[0]?.templateKey, "DIVE_SHOP", "โปรไฟล์");
    eq((await q<{ c: string; a: number }>(`SELECT pt.code AS c, p."amountMinor" AS a FROM "TripPrice" p JOIN "TripPaxType" pt ON pt.id = p."paxTypeId" WHERE p."productId" = $1 ORDER BY pt.code`, [PRD.bk1.id])).map((r) => [r.c, r.a]), [["ADULT", ADULT], ["CHILD", CHILD], ["INFANT", 0]], "ราคา");
    eq((await q(`SELECT 1 FROM "ApprovalPolicy" WHERE "tenantId" = $1 AND "entityType" = 'trips.price_override' AND "unitId" = $2`, [tA, U.bap])).length, 1, "สายอนุมัติ");
  });
  await st("PC-2", "[service] รอบ a ยังทำงาน: นำเข้า DEPARTURES ผ่าน upload → guess → preview → apply ⇒ APPLIED + รอบใหม่ 1 รอบ (สินค้าต้องมีก่อน ⇒ ใช้หน่วย pc)", async () => {
    needFx();
    const u = await up("imp", "pc", csvBytes(["สินค้า", "ตัวเลือก", "วันเดินทาง", "เวลา", "ที่นั่ง"], [["เกาะพีพี", "เต็มวัน", "20/02/2570", "07:00", "30"]]), "รอบ.csv", "DEPARTURES"); okR(u, "upload");
    const g = await gs("imp", "pc", u.batchId); const p = await svc("previewTripImport", C("imp"), { unitId: U.pc, batchId: u.batchId, mapping: g.mapping, options: { dateFormat: "BE_DMY", onExisting: "SKIP" } }); okR(p, "preview");
    const a = await applyAll("imp", "pc", String(u.batchId), p.previewHash); okR(a, "apply"); eq(a.status, "APPLIED", "สถานะ");
    eq((await q(`SELECT 1 FROM "TripDeparture" WHERE "unitId" = $1 AND "localDate" = '2027-02-20'`, [U.pc])).length, 1, "รอบ");
  });
  await st("PC-3", "[service] การจองหน้าร้านปกติ (COUNTER · PAY_LATER): CONFIRMED · ผู้ใหญ่2 เด็ก1 ⇒ ยอด 680000 · sold +3 · งวดรวม 680000 · ไม่มี TripMoneyEvent · channel COUNTER", async () => {
    needFx(); const d = await mkDep("pc", "2027-01-15", "08:30", 40);
    const b = await bookNow({ unit: "pc", dep: d, a: 2, c: 1 }); okR(b.r, "bookTripsNow");
    const row = await bk(b.id);
    eq([row.status, payable(row), row.paidSatang, row.channel, (await dep(d)).sold], ["CONFIRMED", 680_000, 0, "COUNTER", 3], "การจอง");
    eq((await dues(b.id)).reduce((s, x) => s + Number(x.amountSatang), 0), 680_000, "งวด"); eq((await moneyEvs(b.id)).length, 0, "TripMoneyEvent");
  });
  // c.15 ข้อ 1–2: คำขอคืนเงินยอด 0 แบบ 3 ขั้นกับการจองช่องทาง IMPORT ที่ยังไม่จ่าย
  await st("PC-4", "[service] พิสูจน์ c.15 ข้อ 1–2: การจองช่องทาง IMPORT (STAFF · PAY_LATER) ⇒ CONFIRMED · cancelTripBooking EXECUTE SHOP_FAULT ⇒ คำขอยอด 0 สถานะ QUOTED · decide APPROVE (expectedAmountSatang 0) ⇒ APPROVED 0 · execute ⇒ การจอง CANCELLED refunded 0 · ที่นั่งคืนครบ · งวด CANCELLED · ไม่มี TripMoneyEvent · ไม่มีคำขอเปิด", async () => {
    needFx(); const d = await mkDep("pc", "2027-01-16", "08:30", 40, { sold: 30, held: 2, reserved: 3 });
    const b = await bookNow({ user: "imp", unit: "pc", dep: d, a: 2, c: 1, channel: "IMPORT" }); okR(b.r, "bookTripsNow IMPORT");
    eq([(await bk(b.id)).status, (await bk(b.id)).channel, (await dep(d)).sold], ["CONFIRMED", "IMPORT", 33], "หลังจอง");
    const c1 = V(await cancelReq("imp", "pc", b.id, `t110cpc4${hex(4)}`), "ขั้น ① cancelTripBooking");
    const rq = (await reqs(b.id))[0]; ok(rq, "ไม่มีคำขอคืนเงิน"); eq([rq.status, rq.amountSatang, rq.reasonKind, rq.by, c1.requestId], ["QUOTED", 0, "SHOP_FAULT", "STAFF", rq.id], "คำขอ");
    const dv = V(await ext("decideTripRefund", sell("owner", "pc"), { requestId: rq.id, decision: "APPROVE", expectedAmountSatang: 0, idempotencyKey: `t110cd${hex(4)}` }), "ขั้น ② decide");
    eq([dv.status, dv.amountSatang], ["APPROVED", 0], "หลังอนุมัติ");
    V(await ext("executeTripRefund", sell("owner", "pc"), { requestId: rq.id, idempotencyKey: `t110cx${hex(4)}` }), "ขั้น ③ execute");
    const after = await bk(b.id);
    eq([after.status, after.refundedSatang, (await dep(d)).sold, (await dep(d)).held, (await dep(d)).reserved], ["CANCELLED", 0, 30, 2, 3], "หลัง execute");
    eq((await dues(b.id)).map((x) => x.status), (await dues(b.id)).map(() => "CANCELLED"), "งวด"); eq((await moneyEvs(b.id)).length, 0, "TripMoneyEvent");
    eq((await reqs(b.id)).filter((r) => OPEN_REQ.includes(String(r.status))).length, 0, "คำขอเปิด"); eq((await reqs(b.id))[0]?.status, "DONE", "คำขอจบ");
  });
  await st("PC-5", "[service] พิสูจน์ c.15 (autoApprove): หน่วยตั้ง autoApproveUpTo 100000 ⇒ คำขอยอด 0 ได้ APPROVED ทันที (ข้ามขั้น ②) · execute ⇒ CANCELLED ที่นั่งคืน", async () => {
    needFx(); const d = await mkDep("auto", "2027-01-16", "08:30", 40);
    const b = await bookNow({ user: "imp", unit: "auto", dep: d, a: 2, channel: "IMPORT" }); okR(b.r, "book");
    V(await cancelReq("imp", "auto", b.id, `t110cpc5${hex(4)}`), "ขั้น ①");
    const rq = (await reqs(b.id))[0]; eq([rq?.status, rq?.amountSatang], ["APPROVED", 0], "อนุมัติอัตโนมัติ");
    V(await ext("executeTripRefund", sell("owner", "auto"), { requestId: rq.id, idempotencyKey: `t110cx${hex(4)}` }), "execute");
    eq([(await bk(b.id)).status, (await dep(d)).sold, (await moneyEvs(b.id)).length], ["CANCELLED", 0, 0], "หลัง execute");
  });
  await st("PC-6", "[service] พิสูจน์ c.15 (B4 replay): bookTripsNow คำขอไบต์เดิม คีย์เดิม หลัง quote หมดอายุ ⇒ คืนการจองเดิม (ไม่จองซ้ำ · sold คงเดิม) · ผู้ทำต่อคนอื่น (namespace ต่าง) ⇒ ไม่ได้การจองเดิม = เหตุที่ต้องเรียกในนามผู้เริ่ม · คำขอเปลี่ยน 1 ช่อง ⇒ IDEMPOTENCY_CONFLICT", async () => {
    needFx(); const d = await mkDep("pc", "2027-01-17", "08:30", 40);
    const key = `imp_t110cqcbatch_${hex(3)}`;
    const b = await bookNow({ user: "imp", unit: "pc", dep: d, a: 2, channel: "IMPORT", key }); okR(b.r, "book");
    const late = { ...b.ctx, now: new Date(Date.parse(String(b.req.quoteExpiresAt)) + 2 * HOUR) };
    const r2 = await ext("bookTripsNow", late, b.req, {}); okR(r2, "replay หลังหมดอายุ");
    eq([String(asArr(r2.value)[0]?.bookingId), (await dep(d)).sold, (await bookingsOnDep(d)).length], [b.id, 2, 1], "replay");
    const r3 = await ext("bookTripsNow", late, { ...b.req, booker: { name: "คนอื่น", phone: freshPhone() } }, {}); codeR(r3, "IDEMPOTENCY_CONFLICT", "คำขอเปลี่ยน");
    const other = await ext("bookTripsNow", { ...late, actor: { kind: "STAFF", userId: USR.imp2 } }, b.req, {});
    ok(other.ok !== true || String(asArr(other.value)[0]?.bookingId) !== b.id, `ผู้อื่นได้การจองเดิม: ${fmt(other)}`);
    INFO.push(`PC-6 ผู้อื่นเรียกคีย์เดิมไบต์เดิมหลังหมดอายุ ⇒ ${codeOf(other)} (namespace ผูกผู้เรียก — B4)`);
    eq((await bookingsOnDep(d)).filter((x) => LIVE.includes(String(x.status))).length, 1, "จองซ้ำ");
  });
  await st("PC-7", "[service] พิสูจน์ c.15 ข้อ 3: quoteId เมื่อมี override (canOverride ทั้งสองฝั่ง) ตรงกับที่ prepareCore คิดใหม่ ⇒ จองได้ · 2,600 ⇒ ยอด 1040000 · 2,250 (= เพดาน 10 % พอดี) ⇒ 900000 ไม่ต้องอนุมัติ · 2,249.99 ⇒ ต้องอนุมัติ (ไม่จอง)", async () => {
    needFx(); const d = await mkDep("pc", "2027-01-18", "08:30", 40);
    const ov = (u: number) => [{ itemRef: "seat:ADULT", unitMinor: u, reason: OVR_REASON }]; // ข้อค้นพบ: เหตุ "IMPORT" (6 อักษร) ⇒ VALIDATION REASON_REQUIRED (≥ 10)
    const hi = await bookNow({ user: "imp", unit: "pc", dep: d, a: 4, channel: "IMPORT", overrides: ov(260_000), canOverride: true }); okR(hi.r, "override ขึ้น");
    const fl = await bookNow({ user: "imp", unit: "pc", dep: d, a: 4, channel: "IMPORT", overrides: ov(225_000), canOverride: true }); okR(fl.r, "override เท่าเพดาน");
    eq([payable(await bk(hi.id)), payable(await bk(fl.id))], [1_040_000, 900_000], "ยอด");
    const lo = await bookNow({ user: "imp", unit: "pc", dep: d, a: 4, channel: "IMPORT", overrides: ov(224_999), canOverride: true });
    ok(lo.r.ok !== true, `ต่ำกว่าเพดานจองได้โดยไม่อนุมัติ: ${fmt(lo.r)}`); INFO.push(`PC-7 ต่ำกว่าเพดาน 1 สตางค์ ⇒ ${codeOf(lo.r)} ${fmt(asRec(lo.r)?.details ?? lo.r).slice(0, 160)}`);
    const nop = await bookNow({ user: "imp", unit: "pc", dep: d, a: 1, channel: "IMPORT", overrides: ov(260_000), canOverride: false });
    ok(nop.r.ok !== true, "override ไม่มี canOverride จองได้");
  });
  await st("PC-8", "[pure] c.8 กันถดถอย: msgEligibility ช่องทาง IMPORT ⇒ confirmation / paymentDue = BAD_STATE · reminder1Day ไม่ถูกกันด้วยช่องทาง (ส่งได้ในหน้าต่างถ้าร้านเปิด) · COUNTER confirmation ส่งได้ (ตัวควบคุม)", () => {
    const f = fnOf(NCORE, "msgEligibility"); ok(f, `ไม่มี msgEligibility (${NCORE.err})`);
    const facts = (channel: string, extra: Rec = {}): Rec => ({ status: "CONFIRMED", channel, depCancelled: false, erased: false, openRefund: false, createdAt: new Date("2027-01-01T00:00:00Z"), agentAccountId: null, agencyWho: null, collectMode: "SHOP", currency: "THB",
      window: { from: new Date("2027-01-14T10:00:00Z"), to: new Date("2027-01-14T17:00:00Z") }, due: { status: "OPEN", outstandingSatang: 1000, dueAt: new Date("2027-01-20T00:00:00Z") }, ...extra });
    const at = new Date("2027-01-14T12:00:00Z");
    eq([f!("confirmation", facts("IMPORT"), at), f!("paymentDue", facts("IMPORT"), at), f!("reminder1Day", facts("IMPORT"), at), f!("confirmation", facts("COUNTER"), at)], ["BAD_STATE", "BAD_STATE", null, null], "ผล");
  });
  await st("PC-9", "[service] ℹ️ c.15 ข้อ 4: เวลา quoteTrips 100 ครั้ง (รอบเดียวกัน · จำนวนคนต่างกัน) — คาดเวลา 500 แถว", async () => {
    needFx(); const d = await mkDep("pc", "2027-01-19", "08:30", 60);
    const t0 = Date.now(); let bad = 0;
    for (let i = 0; i < 100; i++) { const r = await ext("quoteTrips", sell("imp", "pc", "IMPORT"), { lines: [lineOf("pc", d, 1 + (i % 4), i % 2)] }, {}); if (r.ok !== true) bad++; }
    const ms = Date.now() - t0; INFO.push(`PC-9 quoteTrips 100 ครั้ง ${ms} ms ⇒ 500 แถว ≈ ${Math.round(ms * 5 / 1000)} วิ (ไม่มีแคช) · เพดานใบ 20 วิ`); eq(bad, 0, "quote ล้ม");
  });
  await st("PC-10", "[service] ตัวช่วยข้อสอบ: trigger ผลข้างเคียง (AFTER UPDATE) เพิ่ม sold ได้จริงแล้วถอดได้ · ฉีดล้ม BEFORE กันการเขียนได้ (ตัวควบคุมของ BA/BU)", async () => {
    needFx(); const d = await mkDep("pc", "2027-01-21", "08:30", 20); RAW_DEPS.add(d);
    const off = await sideEffect("TripDeparture", tA, `NEW.id = '${d}' AND NEW.capacity = 21 AND OLD.capacity <> 21`, `UPDATE "TripDeparture" SET sold = sold + 1 WHERE id = '${d}'`);
    try { await q(`UPDATE "TripDeparture" SET capacity = 21 WHERE id = $1`, [d]); } finally { await off(); } eq((await dep(d)).sold, 1, "ผลข้างเคียง");
    const off2 = await inject("TripDeparture", tA, `NEW.id = '${d}' AND NEW.capacity = 22`, "UPDATE"); let blocked = false;
    try { await q(`UPDATE "TripDeparture" SET capacity = 22 WHERE id = $1`, [d]); } catch { blocked = true; } finally { await off2(); } ok(blocked, "ฉีดล้มไม่กัน");
  });

  // ═══════════════ P0 การจองช่องทางอื่นต้องได้ผลเดิม (ตรึงบนโค้ดปัจจุบัน · ต้องเขียวทั้งก่อน/หลังผู้สร้าง) ═══════════════
  console.log("\n── P0: งานเลยกำหนด/ลองซ้ำ/ปล่อยที่ กับการจองที่ไม่ใช่ IMPORT ──");
  const P0: Record<string, string> = {};
  await st("P0-1", "[service] COUNTER PAY_LATER ในหน่วยผ่อนผัน 0: AUTO_RELEASE (jA) และ NOTIFY_SHOP (jN) · runPaymentDue หลังกำหนด (ก่อนวันเดินทาง) ⇒ งวดที่ dueAt ≤ now เป็น OVERDUE ทั้งสองหน่วย · jA มีคำขอปล่อยที่ของระบบ 1 ใบ · jN ไม่มีคำขอ · การจองไม่ถูกยกเลิก", async () => {
    needFx();
    P0.depA = await mkDep("jA", "2026-12-20", "08:00", 30); P0.depN = await mkDep("jN", "2026-12-20", "08:00", 30);
    const a = await bookNow({ unit: "jA", dep: P0.depA, a: 2 }); okR(a.r, "จอง jA"); const n = await bookNow({ unit: "jN", dep: P0.depN, a: 2 }); okR(n.r, "จอง jN");
    P0.bA = a.id; P0.bN = n.id;
    const run = new Date(NOW0.getTime() + 2 * HOUR);
    const r = asRec(await (fnOf(TRI, "runPaymentDue") as AnyFn)(run, { tenantIds: [tA] })) ?? {}; INFO.push(`P0-1 runPaymentDue: overdue=${r.overdue} autoReleased=${r.autoReleased} failed=${fmt(r.failed)}`);
    for (const [k, b] of [["jA", a.id], ["jN", n.id]] as const) {
      const ds = await dues(b); ok(ds.length > 0, `${k} ไม่มีงวด`);
      const late = ds.filter((x) => new Date(x.dueAt as string).getTime() <= run.getTime()); ok(late.length > 0, `${k} ไม่มีงวดที่ถึงกำหนด (ฟิกซ์เจอร์)`);
      eq(late.map((x) => x.status), late.map(() => "OVERDUE"), `${k} งวด`);
    }
    const rA = await reqs(a.id); eq([rA.length, rA[0]?.by, (await reqs(n.id)).length], [1, "SYSTEM", 0], "คำขอปล่อยที่");
    eq([(await bk(a.id)).status, (await bk(n.id)).status], ["CONFIRMED", "CONFIRMED"], "การจอง");
  });
  await st("P0-2", "[service] รันซ้ำ (คิวลองยื่นซ้ำ) ⇒ ไม่มีอะไรเปลี่ยน: งวด/คำขอ/สถานะเท่าเดิม", async () => {
    ok(P0.bA, "ไม่มีข้อมูล P0-1");
    const snap = async () => fmt([await dues(P0.bA), await dues(P0.bN), (await reqs(P0.bA)).map((x) => x.status), (await reqs(P0.bN)).length, (await bk(P0.bA)).status].map((x) => (Array.isArray(x) ? x.map((y: Any) => (asRec(y) ? [y.id, y.status, y.paidSatang] : y)) : x)));
    const s0 = await snap(); await (fnOf(TRI, "runPaymentDue") as AnyFn)(new Date(NOW0.getTime() + 3 * HOUR), { tenantIds: [tA] }); eq(await snap(), s0, "หลังรันซ้ำ");
  });

  // ═══════════════ BJ งานอัตโนมัติกับการจองนำเข้า (V3) ═══════════════
  await group("BJ", "งานเลยกำหนดกับการจอง IMPORT (มติรอบ 4 V3 · c.9)", needJobs, async () => {
    needFx(); const J: Record<string, string> = {};
    await st("BJ-1", "[service] การจอง IMPORT ค้างจ่ายก่อนวันเดินทาง ⇒ runPaymentDue: ไม่ OVERDUE · ไม่มีคำขอปล่อยที่ (แม้ AUTO_RELEASE) · การจอง COUNTER คู่กันในรอบงานเดียวกัน ⇒ OVERDUE + คำขอ (ผลเดิม)", async () => {
      J.depA = await mkDep("jA", "2026-12-22", "08:00", 30);
      const im = await bookNow({ user: "imp", unit: "jA", dep: J.depA, a: 2, channel: "IMPORT" }); okR(im.r, "จอง IMPORT"); J.imp = im.id;
      const co = await bookNow({ unit: "jA", dep: J.depA, a: 1 }); okR(co.r, "จอง COUNTER"); J.co = co.id;
      await (fnOf(TRI, "runPaymentDue") as AnyFn)(new Date(NOW0.getTime() + 2 * HOUR), { tenantIds: [tA] });
      eq([(await dues(im.id)).some((x) => x.status === "OVERDUE"), (await reqs(im.id)).length], [false, 0], "IMPORT");
      eq([(await dues(co.id)).some((x) => x.status === "OVERDUE"), (await reqs(co.id)).length], [true, 1], "COUNTER");
    });
    await st("BJ-2", "[service] หลังวันเดินทาง ⇒ การจอง IMPORT เป็น OVERDUE · ไม่มีคำขอปล่อยที่แม้ร้านตั้ง AUTO_RELEASE · รันซ้ำ (คิวลองยื่นซ้ำ) ก็ไม่มีคำขอ · การจองยัง CONFIRMED", async () => {
      ok(J.imp, "ไม่มีข้อมูล BJ-1");
      const after = BKK("2026-12-23", "10:00");
      await (fnOf(TRI, "runPaymentDue") as AnyFn)(after, { tenantIds: [tA] }); await (fnOf(TRI, "runPaymentDue") as AnyFn)(new Date(after.getTime() + HOUR), { tenantIds: [tA] });
      eq([(await dues(J.imp)).some((x) => x.status === "OVERDUE"), (await reqs(J.imp)).length, (await bk(J.imp)).status], [true, 0, "CONFIRMED"], "IMPORT หลังเดินทาง");
    });
    await st("BJ-3", "[service] ผลเดิมของช่องทางอื่นหลังแก้ jobs.ts: P0 (COUNTER) ยังเหมือนเดิม · การจอง IMPORT ใน jN (NOTIFY) ก่อนวันเดินทาง ไม่ OVERDUE", async () => {
      const d = await mkDep("jN", "2026-12-24", "08:00", 30); const im = await bookNow({ user: "imp", unit: "jN", dep: d, a: 1, channel: "IMPORT" }); okR(im.r, "จอง");
      await (fnOf(TRI, "runPaymentDue") as AnyFn)(new Date(NOW0.getTime() + 2 * HOUR), { tenantIds: [tA] });
      eq((await dues(im.id)).some((x) => x.status === "OVERDUE"), false, "IMPORT jN");
      eq([(await reqs(P0.bA)).length, (await reqs(P0.bN)).length], [1, 0], "P0 คงเดิม");
    });
  });

  // ═══════════════ BF ช่องของไฟล์ + เดาคอลัมน์ (c.2) ═══════════════
  await group("BF", "ช่องของไฟล์ BOOKINGS + เดาคอลัมน์ (c.2 · OF-1)", needBookings, async () => {
    needFx();
    const guessOf = async (headers: string[]) => { const u = await up("imp", "bf", csvBytes(headers, [headers.map((_, i) => `v${i}`)])); okR(u, "upload"); const g = await gs("imp", "bf", u.batchId); okR(g, "guess"); return g; };
    await st("BF-1", "[pure] TRIP_IMPORT_FIELDS.BOOKINGS: ช่องครบ 16 · บังคับ = adults bookerName date product time", () => {
      const fs = asArr(fieldsReg!.BOOKINGS); eq(fs.map((f) => String(f.key)).sort(), Object.values(MAP_B).sort(), "ช่อง");
      eq(fs.filter((f) => f.required === true).map((f) => String(f.key)).sort(), BOOK_REQ, "บังคับ");
    });
    await st("BF-2", "[service] หัวไทยของไฟล์ตัวอย่าง ⇒ mapping ตรง 16 ช่อง · required ตามใบ", async () => {
      const g = await guessOf(H_B); eq(g.mapping, MAP_B, "mapping"); eq((g.required as unknown[] ?? []).map(String).sort(), BOOK_REQ, "required");
    });
    await st("BF-3", "[service] คำพ้องอังกฤษ: product option date time customer phone email adults children 'adult price' 'child price' total paid ref agency note ⇒ ครบ 16", async () => {
      eq((await guessOf(["product", "option", "date", "time", "customer", "phone", "email", "adults", "children", "adult price", "child price", "total", "paid", "ref", "agency", "note"])).mapping, MAP_B, "อังกฤษ");
    });
    await st("BF-4", "[service] 'ราคา' เปล่าไม่เดาเป็น adultPrice · 'มัดจำ' 'จ่ายแล้ว' ⇒ paid · 'ลูกค้า' ⇒ bookerName · 'pax' ⇒ adults", async () => {
      const m = asRec((await guessOf(["ราคา", "มัดจำ", "ลูกค้า", "pax"])).mapping) ?? {};
      ok(m["0"] !== "adultPrice", `ราคาเปล่า ⇒ ${m["0"]}`); eq([m["1"], m["2"], m["3"]], ["paid", "bookerName", "adults"], "คำพ้อง");
      eq(asRec((await guessOf(["จ่ายแล้ว"])).mapping)?.["0"], "paid", "จ่ายแล้ว");
    });
  });

  // ═══════════════ BP ตรวจแห้งต่อแถว (c.3 · c.6 · c.7 · V4 · MINOR) ═══════════════
  await group("BP", "ตรวจแห้งต่อแถว BOOKINGS", needBookings, async () => {
    needFx(); const D: Record<string, string> = {};
    D.A = await mkDep("bk1", "2027-01-15", "08:30", 40, { sold: 30, held: 2, reserved: 3 });
    D.B = await mkDep("bk1", "2027-01-16", "08:30", 40);
    await st("BP-1", "[service] เลขคิดมือ c.11 ข้อ 1: รอบ A ว่าง 5 (sold30 held2 res3) · แถว1 ผู้ใหญ่2 เด็ก1 (ไม่มีราคา ⇒ WARN SYSTEM_PRICE) ผ่าน · แถว2 ผู้ใหญ่3 ⇒ NOT_ENOUGH_SEATS (สะสมตามลำดับ) · แถว3 รับแล้ว '5,000' ⇒ PRIOR_PAYMENT_NOT_SUPPORTED", async () => {
      const { p } = await flowPv("imp", "bk1", [{ a: "2", c: "1" }, { a: "3" }, { a: "1", paid: "5,000" }]);
      ok(rowOf(p, 1)?.severity !== "MUST_FIX" && rowOf(p, 1)?.action === "CREATE", `แถว1: ${fmt(rowOf(p, 1))}`); ok(codes(rowOf(p, 1)).includes("SYSTEM_PRICE"), `แถว1 ไม่เตือนราคาระบบ: ${fmt(rowOf(p, 1))}`);
      mustFix(rowOf(p, 2), "NOT_ENOUGH_SEATS", "แถว2"); mustFix(rowOf(p, 3), "PRIOR_PAYMENT_NOT_SUPPORTED", "แถว3");
    });
    await st("BP-2", "[service] ช่องรับแล้ว: 'จ่ายแล้ว' / '✓' (ไม่ใช่ตัวเลข) ⇒ MUST_FIX (ไม่ตีเป็น 0 · OF-4) · '0' ⇒ ผ่าน", async () => {
      const { p } = await flowPv("imp", "bk1", [{ date: "16/01/2570", paid: "จ่ายแล้ว" }, { date: "16/01/2570", paid: "✓" }, { date: "16/01/2570", paid: "0" }]);
      mustFix(rowOf(p, 1), "PAID_INVALID", "จ่ายแล้ว"); mustFix(rowOf(p, 2), "PAID_INVALID", "✓"); // ORACLE-EDIT รอบตรวจซ้ำ c (ซ): รหัสของผู้สร้าง ok(rowOf(p, 3)?.severity !== "MUST_FIX", `'0': ${fmt(rowOf(p, 3))}`);
    });
    await st("BP-3", "[service] ไม่ติ๊ก noPriorPayment ⇒ previewHash ต่างจากติ๊ก · ยืนยัน = HAS_MUST_FIX ไม่สร้างการจอง · ติ๊กแล้วยืนยันได้", async () => {
      const f = await flowPv("imp", "bk1", [{ date: "16/01/2570" }], { noPriorPayment: false });
      const h1 = String(f.p.previewHash); const n0 = (await bookingsOnDep(D.B)).length;
      codeR(await ap("imp", "bk1", f.batchId, h1, idk()), "HAS_MUST_FIX", "ไม่ติ๊ก"); eq((await bookingsOnDep(D.B)).length, n0, "การจอง");
      ok(asArr(f.p.batchIssues).some((i) => i.severity === "MUST_FIX" && i.code === "NO_PRIOR_PAYMENT_UNCONFIRMED"), `batchIssues: ${fmt(f.p.batchIssues)}`); // ORACLE-EDIT รอบตรวจซ้ำ c (ซ)
      const p2 = await pv("imp", "bk1", f.batchId, f.g.mapping, { noPriorPayment: true }); okR(p2, "ติ๊ก"); ok(String(p2.previewHash) !== h1, "previewHash ไม่รวม noPriorPayment");
    });
    await st("BP-4", "[service] หัวคอลัมน์เรื่องเงินที่ไม่ได้จับคู่ ('ยอดค้าง' 'สถานะชำระ') ⇒ WARN ระดับชุด (batchIssues · OF-3) ก่อนติ๊ก noPriorPayment", async () => {
      const u = await up("imp", "bk1", csvBytes([...H_B.filter((h) => h !== "รับแล้ว"), "ยอดค้าง", "สถานะชำระ"], [[...brow({ date: "16/01/2570" }).filter((_, i) => i !== 12), "1000", "ค้าง"]])); okR(u, "upload");
      const g = await gs("imp", "bk1", u.batchId); const p = await pv("imp", "bk1", u.batchId, g.mapping); okR(p, "preview");
      const bi = asArr(p.batchIssues); ok(bi.some((i) => i.severity === "WARN" && i.code === "MONEY_COLUMN_UNMAPPED"), `batchIssues: ${fmt(p.batchIssues)}`); for (const i of bi) reasonsOk(i, "batchIssue");
    });
    await st("BP-5", "[service] ตัวกั้นเดียวกับบริการ (M3): รอบพรุ่งนี้ 08:30 นำเข้า 18:05 ⇒ CUTOFF_PASSED · รอบผ่านแล้ว ⇒ DEPARTURE_PAST · ไม่มีรอบเวลานี้ ⇒ DEPARTURE_NOT_FOUND · ผู้ใหญ่ 51 ⇒ PAX_INVALID · 0 คน ⇒ PAX_INVALID · สินค้า USD ⇒ CURRENCY_NOT_THB · ไม่มีประเภทเด็กแต่มีเด็ก ⇒ PAX_TYPE_MISSING · ไม่มีสินค้า ⇒ PRODUCT_NOT_FOUND", async () => {
      const at = BKK("2026-12-09", "18:05");
      await mkDep("bcut", "2026-12-10", "08:30", 40); await mkDep("bcut", "2026-12-09", "09:00", 40, {}, BKK("2026-12-09", "08:00")); /* ORACLE-EDIT รอบตรวจซ้ำ c: สร้างรอบ 09:00 ก่อนเวลาออก (บั๊กฟิกซ์เจอร์ที่ผู้สร้างรายงาน · ยืนยันแล้ว) */ await mkDep("bcut", "2027-01-20", "08:30", 80);
      const u = await up("imp", "bcut", bcsv([{ date: "10/12/2569" }, { date: "09/12/2569", time: "09:00" }, { date: "20/01/2570", time: "10:00" }, { date: "20/01/2570", a: "51" }, { date: "20/01/2570", a: "0" }, { date: "20/01/2570", product: "เกาะไม่มีจริง" }]), "ตัวกั้น.csv", "BOOKINGS", at); okR(u, "upload");
      const g = await gs("imp", "bcut", u.batchId); const p = await pv("imp", "bcut", u.batchId, g.mapping, {}, at); okR(p, "preview");
      mustFix(rowOf(p, 1), "CUTOFF_PASSED", "cut-off"); mustFix(rowOf(p, 2), "DEPARTURE_PAST", "ผ่านแล้ว"); mustFix(rowOf(p, 3), "DEPARTURE_NOT_FOUND", "ไม่มีรอบ");
      mustFix(rowOf(p, 4), "PAX_INVALID", "51 คน"); mustFix(rowOf(p, 5), "PAX_INVALID", "0 คน"); mustFix(rowOf(p, 6), "PRODUCT_NOT_FOUND", "ไม่มีสินค้า");
      await mkDep("usd", "2027-01-20", "08:30", 40);
      const pu = await flowPv("imp", "usd", [{ date: "20/01/2570" }]); mustFix(rowOf(pu.p, 1), "CURRENCY_NOT_THB", "USD");
    });
    await st("BP-6", "[service] ราคา (เลขคิดมือ c.11 ข้อ 2): 2,250 ⇒ ผ่าน · 2,249.99 ในหน่วยไม่มีสายอนุมัติ ⇒ PRICE_APPROVAL_NO_POLICY · ราคารวม '9,001' ผ่าน · '9,002' ⇒ TOTAL_MISMATCH · ผู้ไม่มีสิทธิ์แก้ราคา + 2,600 ⇒ NO_OVERRIDE_PERMISSION", async () => {
      const { p } = await flowPv("imp", "bk1", [{ date: "16/01/2570", a: "4", ap: "2,250" }, { date: "16/01/2570", a: "4", ap: "2,249.99" }, { date: "16/01/2570", a: "4", ap: "2,250", total: "9,001" }, { date: "16/01/2570", a: "4", ap: "2,250", total: "9,002" }]);
      ok(rowOf(p, 1)?.severity !== "MUST_FIX", `2,250: ${fmt(rowOf(p, 1))}`); mustFix(rowOf(p, 2), "PRICE_APPROVAL_NO_POLICY", "ต่ำกว่าเพดาน"); ok(rowOf(p, 3)?.severity !== "MUST_FIX", `9,001: ${fmt(rowOf(p, 3))}`); mustFix(rowOf(p, 4), "TOTAL_MISMATCH", "9,002");
      const n = await flowPv("noover", "bk1", [{ date: "16/01/2570", a: "1", ap: "2,600" }]); mustFix(rowOf(n.p, 1), "NO_OVERRIDE_PERMISSION", "ไม่มีสิทธิ์");
    });
    await st("BP-7", "[service] ราคาต่ำกว่าเพดานในหน่วยที่มีสายอนุมัติ ⇒ PRICE_NEEDS_APPROVAL (WARN ระหว่างรอ) + ApprovalRequest trips.price_override ยอด 899996 ยื่นโดยผู้ตรวจแห้ง · แถวที่ 2 tuple เดียวกัน ⇒ PRICE_APPROVAL_SHARED", async () => {
      const d = await mkDep("bap", "2027-01-16", "08:30", 40);
      const { p } = await flowPv("imp", "bap", [{ date: "16/01/2570", a: "4", ap: "2,249.99" }, { date: "16/01/2570", a: "4", ap: "2,249.99" }]);
      ok(codes(rowOf(p, 1)).includes("PRICE_NEEDS_APPROVAL"), `แถว1: ${fmt(rowOf(p, 1))}`); mustFix(rowOf(p, 2), "PRICE_APPROVAL_SHARED", "แถว2");
      const ar = await q<Rec>(`SELECT * FROM "ApprovalRequest" WHERE "tenantId" = $1 AND "entityType" = 'trips.price_override' AND "unitId" = $2`, [tA, U.bap]);
      eq([ar.length, Number(ar[0]?.amountSatang), ar[0]?.requestedById, ar[0]?.status], [1, 899_996, USR.imp, "PENDING"], "คำขออนุมัติ"); void d;
    });
    await st("BP-8", "[service] ลูกค้า (V4): เบอร์ของลูกค้าเดิม 2 คน (เก่าสุด 'สมหญิง ใจดี') แถวชื่อ 'สมชาย ใจดี' ⇒ PHONE_OTHER_CUSTOMER (เทียบคนเก่าสุด) · ติ๊ก samePartyRows ⇒ ลดเป็น WARN · แถวชื่อ 'สมหญิง ใจดี' ⇒ ผ่าน · เบอร์ใหม่เดียวกัน 2 ชื่อในไฟล์ ⇒ MUST_FIX · เบอร์ 5 หลัก ⇒ PHONE_INVALID", async () => {
      await mkDep("bph", "2027-01-16", "08:30", 40); // ORACLE-EDIT รอบตรวจซ้ำ c: หน่วย bph ไม่มีรอบ (บั๊กฟิกซ์เจอร์ที่ผู้สร้างรายงาน · ยืนยันแล้ว)
      const ph = freshPhone();
      await insertRow("Party", { id: rid("py"), tenantId: tA, kind: "PERSON", name: "สมหญิง ใจดี", phone: ph, phoneNorm: ph, createdAt: new Date("2025-01-01"), updatedAt: new Date() });
      await insertRow("Party", { id: rid("py"), tenantId: tA, kind: "PERSON", name: "สมชาย ใจดี", phone: ph, phoneNorm: ph, createdAt: new Date("2026-01-01"), updatedAt: new Date() });
      const np = freshPhone();
      const f = await flowPv("imp", "bph", [{ date: "16/01/2570", name: "สมชาย ใจดี", phone: ph }, { date: "16/01/2570", name: "สมหญิง ใจดี", phone: ph }, { date: "16/01/2570", name: "ก้อง", phone: np }, { date: "16/01/2570", name: "เก่ง", phone: np }, { date: "16/01/2570", phone: "12345" }]);
      mustFix(rowOf(f.p, 1), "PHONE_OTHER_CUSTOMER", "เบอร์คนอื่น"); ok(rowOf(f.p, 2)?.severity !== "MUST_FIX", `ชื่อตรงคนเก่าสุด: ${fmt(rowOf(f.p, 2))}`);
      ok([rowOf(f.p, 3), rowOf(f.p, 4)].some((r) => r?.severity === "MUST_FIX" && codes(r).includes("PHONE_SHARED_NAMES")), `เบอร์ใหม่ 2 ชื่อ (PHONE_SHARED_NAMES): ${fmt([rowOf(f.p, 3), rowOf(f.p, 4)])}`); mustFix(rowOf(f.p, 5), "PHONE_INVALID", "เบอร์สั้น");
      const p2 = await pv("imp", "bph", f.batchId, f.g.mapping, { samePartyRows: [1] }); okR(p2, "ติ๊ก"); eq(rowOf(p2, 1)?.severity, "WARN", "ติ๊กแล้ว");
      ok(!JSON.stringify(f.p).includes(ph), "พรีวิวมีเบอร์เต็ม");
    });
    await st("BP-9", "[service] ซ้ำ: เลขที่จองเดิมซ้ำในไฟล์ ⇒ แถวหลัง MUST_FIX · ไม่มี ref + (รอบ·เบอร์·จำนวน) ซ้ำ ⇒ WARN POSSIBLE_DUPLICATE", async () => {
      const ph = freshPhone();
      const { p } = await flowPv("imp", "bk1", [{ date: "16/01/2570", ref: "BK-001" }, { date: "16/01/2570", ref: "BK-001" }, { date: "16/01/2570", phone: ph, a: "2" }, { date: "16/01/2570", phone: ph, a: "2" }]);
      mustFix(rowOf(p, 2), "REF_DUP_IN_FILE", "ref ซ้ำ"); ok(codes(rowOf(p, 4)).includes("POSSIBLE_DUPLICATE") || codes(rowOf(p, 3)).includes("POSSIBLE_DUPLICATE"), `ซ้ำแบบไม่มี ref: ${fmt([rowOf(p, 3), rowOf(p, 4)])}`);
    });
    await st("BP-10", "[service] ตรวจแห้งไม่เขียนข้อมูลธุรกิจ: ลายนิ้วมือต่างได้แค่ TripImportBatch/TripImportRow (+ ApprovalRequest/AuditLog/OutboxEvent เมื่อยื่นอนุมัติ) · ที่นั่งไม่เปลี่ยน · ไม่มี TripBooking/SellBasket/Party ใหม่", async () => {
      const u = await up("imp", "bk1", bcsv([{ date: "16/01/2570", a: "2" }, { date: "15/01/2570", a: "1" }])); okR(u, "upload"); const g = await gs("imp", "bk1", u.batchId);
      const f0 = await fingerprint([tA]); okR(await pv("imp", "bk1", u.batchId, g.mapping), "preview");
      eq(fpTables(fpDiff(f0, await fingerprint([tA]))).filter((t) => !["TripImportBatch", "TripImportRow", "ApprovalRequest", "AuditLog", "OutboxEvent"].includes(t)), [], "ตารางที่เปลี่ยน");
    });
  });

  // ═══════════════ BA ยืนยัน (c.4 · B4 · M11) ═══════════════
  await group("BA", "ยืนยันการนำเข้าการจอง (bookTripsNow ช่องทาง IMPORT ในนามผู้เริ่มชุด)", needBookings, async () => {
    needFx(); const D: Record<string, string> = {};
    D.A = await mkDep("bk2", "2027-01-15", "08:30", 40, { sold: 30, held: 2, reserved: 3 });
    D.B = await mkDep("bk2", "2027-01-16", "08:30", 40);
    let a1Batch = "";
    await st("BA-1", "[service] เลขคิดมือ c.11 ข้อ 1: ข้ามแถว 2–3 ยืนยัน ⇒ การจอง 1 รายการ channel IMPORT CONFIRMED paid 0 ยอด 680000 · sold 30→33 held 2 reserved 3 · งวดเปิดรวม 680000 · TripMoneyEvent 0 · แถว DONE refType TripBooking · ผู้สร้าง (audit) = ผู้เริ่มชุด", async () => {
      const f = await flowPv("imp", "bk2", [{ a: "2", c: "1", name: "สมชาย นำเข้า", ref: "BK-001", agency: "ABC Travel", note: "ลูกค้า VIP โทร 0812345678" }, { a: "3" }, { a: "1", paid: "5,000" }], { skipRows: [2, 3] });
      const a = await applyAll("imp", "bk2", f.batchId, f.p.previewHash); okR(a, "apply"); eq([a.status, a.done], ["APPLIED", 1], "ผล"); a1Batch = f.batchId;
      const bid = await rowBooking(f.batchId, 1); const b = await bk(bid);
      eq([b.channel, b.status, b.paidSatang, payable(b), (await dep(D.A)).sold, (await dep(D.A)).held, (await dep(D.A)).reserved], ["IMPORT", "CONFIRMED", 0, 680_000, 33, 2, 3], "การจอง/ที่นั่ง");
      eq((await dues(bid)).filter((x) => ["OPEN", "PARTLY_PAID"].includes(String(x.status))).reduce((s, x) => s + Number(x.amountSatang), 0), 680_000, "งวดเปิด");
      eq((await moneyEvs(bid)).length, 0, "TripMoneyEvent"); eq((await rowsDb(f.batchId))[0]?.refType, "TripBooking", "refType");
      const au = await q<Rec>(`SELECT "actorId" FROM "AuditLog" WHERE "tenantId" = $1 AND "targetId" = $2 ORDER BY "createdAt" LIMIT 1`, [tA, bid]); eq(au[0]?.actorId, USR.imp, "ผู้สร้าง");
    });
    await st("BA-2", "[service] M11: คอลัมน์เอเจนซี่ไม่ทำให้มี linkId/agentAccountId/agentUserId/agentRef · agentDiscountSatang 0 · meta แถวไม่มีชื่อ/เบอร์/อีเมล/หมายเหตุ/ข้อความเอเจนซี่ (V5)", async () => {
      ok(a1Batch, "ไม่มีชุด BA-1"); const b = await bk(await rowBooking(a1Batch, 1));
      eq([b.linkId, b.agentAccountId, b.agentUserId, b.agentRef, b.agentDiscountSatang], [null, null, null, null, 0], "เอเจนซี่");
      const metaTxt = JSON.stringify((await rowsDb(a1Batch)).map((r: Any) => r.meta));
      for (const s of PII_RE(["สมชาย", "ABC Travel", "VIP", "0812345678", "081-234-5678"])) ok(!metaTxt.includes(s), `meta มี "${s}"`);
    });
    await st("BA-3", "[service] เลขคิดมือ c.11 ข้อ 2: 2,250 ⇒ ยอด 900000 ไม่ต้องอนุมัติ · 2,600 ⇒ 1040000 (override เหตุ IMPORT) · ที่นั่งรอบ B = 8", async () => {
      const f = await flowAp("imp", "bk2", [{ date: "16/01/2570", a: "4", ap: "2,250" }, { date: "16/01/2570", a: "4", ap: "2,600" }]);
      eq([payable(await bk(await rowBooking(f.batchId, 1))), payable(await bk(await rowBooking(f.batchId, 2))), (await dep(D.B)).sold], [900_000, 1_040_000, 8], "ยอด/ที่นั่ง");
    });
    await st("BA-4", "[service] สายอนุมัติ: 2,249.99 ⇒ ยืนยันไม่ได้ (HAS_MUST_FIX) จนเจ้าของอนุมัติ · อนุมัติแล้วตรวจแห้งใหม่ ⇒ ยืนยันได้ ยอด 899996 · คำอนุมัติใช้ครั้งเดียว", async () => {
      const d = await mkDep("bap", "2027-01-17", "08:30", 40);
      const f = await flowPv("imp", "bap", [{ date: "17/01/2570", a: "4", ap: "2,249.99" }]);
      codeR(await ap("imp", "bap", f.batchId, f.p.previewHash, idk()), "HAS_MUST_FIX", "ก่อนอนุมัติ");
      const ar = (await q<Rec>(`SELECT id FROM "ApprovalRequest" WHERE "tenantId" = $1 AND "unitId" = $2 AND status = 'PENDING' ORDER BY "createdAt" DESC LIMIT 1`, [tA, U.bap]))[0]; ok(ar, "ไม่มีคำขออนุมัติ");
      const dr = asRec(await (fnOf(APV, "decide") as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: USR.owner }, { tenantId: tA }, String(ar!.id), { decision: "APPROVED" })) ?? {}; ok(dr.ok === true, `อนุมัติ: ${fmt(dr)}`);
      const p2 = await pv("imp", "bap", f.batchId, f.g.mapping); okR(p2, "ตรวจแห้งใหม่"); ok(rowOf(p2, 1)?.severity !== "MUST_FIX", `หลังอนุมัติ: ${fmt(rowOf(p2, 1))}`);
      const a = await applyAll("imp", "bap", f.batchId, p2.previewHash); okR(a, "apply"); eq(payable(await bk(await rowBooking(f.batchId, 1))), 899_996, "ยอด"); void d;
    });
    await st("BA-5", "[service] เลขคิดมือ c.11 ข้อ 3: รอบ C cap 20 sold 18 · แถวผู้ใหญ่2 ผ่านตรวจแห้ง · ขายหน้าร้าน 1 ที่แทรกหลังเริ่มยืนยัน (trigger) ⇒ แถว FAILED NOT_ENOUGH_SEATS · sold 19 (ไม่ใช่ 21) · ชุด APPLIED failed 1", async () => {
      const dC = await mkDep("bc", "2027-01-18", "08:30", 20, { sold: 18 });
      const f = await flowPv("imp", "bc", [{ date: "18/01/2570", a: "2" }]);
      const off = await sideEffect("TripImportBatch", tA, `NEW.id = '${f.batchId}' AND NEW.status = 'APPLYING' AND OLD.status = 'DRAFT'`, `UPDATE "TripDeparture" SET sold = sold + 1 WHERE id = '${dC}'`);
      let a: Rec; try { a = await applyAll("imp", "bc", f.batchId, f.p.previewHash); } finally { await off(); }
      okR(a, "apply"); eq([a.status, a.failed, (await dep(dC)).sold], ["APPLIED", 1, 19], "ผล");
      const r = (await rowsDb(f.batchId))[0]; eq(r?.status, "FAILED", "แถว"); ok(JSON.stringify(r?.issues).includes("NOT_ENOUGH_SEATS"), `เหตุ: ${fmt(r?.issues)}`);
      eq((await bookingsOnDep(dC)).length, 0, "การจอง");
    });
    await st("BA-6", "[service] ยิงพร้อมกัน (c.13 ข้อ 1): ยืนยัน 50 แถว ∥ ขายหน้าร้าน 15 ราย รอบเดียวกัน cap 55 ⇒ sold ≤ 55 · sold = Σ ที่นั่งการจองที่ยังอยู่ · แถวแพ้ = FAILED NOT_ENOUGH_SEATS (ไม่ขายเกิน)", async () => {
      const d = await mkDep("bcon", "2027-01-19", "08:30", 55);
      const f = await flowPv("imp", "bcon", Array.from({ length: 50 }, () => ({ date: "19/01/2570", a: "1" })));
      const [a] = await Promise.all([applyAll("imp", "bcon", f.batchId, f.p.previewHash), ...Array.from({ length: 15 }, () => bookNow({ unit: "bcon", dep: d, a: 1 }))]);
      okR(a, "apply"); const dr = await dep(d); const live = await seatsLive(d);
      ok(Number(dr.sold) <= 55, `ขายเกิน ${dr.sold}`); eq(Number(dr.sold), live, "sold = Σ ที่นั่ง");
      const rs = await rowsDb(f.batchId); for (const r of rs.filter((x: Any) => x.status === "FAILED")) ok(JSON.stringify(r.issues).includes("NOT_ENOUGH_SEATS"), `แถว ${r.rowNo}: ${fmt(r.issues)}`);
      INFO.push(`BA-6 sold=${dr.sold} นำเข้า DONE=${rs.filter((x: Any) => x.status === "DONE").length} FAILED=${rs.filter((x: Any) => x.status === "FAILED").length}`);
    });
    await st("BA-7", "[service] B4: ล้มหลัง bookTripsNow commit ก่อนเขียนผลแถว 2 → claim หมดอายุ → ผู้ใช้คนที่สองทำต่อ (quote หมดอายุแล้ว) ⇒ แถวครบ DONE · การจองของแถว 2 มีรายการเดียว · meta.req ถูกจดก่อนเรียกบริการ", async () => {
      const d = await mkDep("bres", "2027-01-20", "08:30", 40);
      const f = await flowPv("imp", "bres", [{ date: "20/01/2570", a: "1" }, { date: "20/01/2570", a: "2" }, { date: "20/01/2570", a: "1" }]);
      const off = await inject("TripImportRow", tA, `NEW."batchId" = '${f.batchId}' AND NEW."rowNo" = 2 AND NEW.status <> 'PLANNED'`, "UPDATE");
      try { await ap("imp", "bres", f.batchId, f.p.previewHash, idk()); } finally { await off(); }
      const r2 = (await rowsDb(f.batchId)).find((r: Any) => r.rowNo === 2); ok(asRec(asRec(r2?.meta)?.req)?.quoteId, `ไม่มี meta.req ก่อนเรียกบริการ: ${fmt(r2?.meta)}`);
      await expire(f.batchId);
      const later = new Date(NOW0.getTime() + 2 * HOUR);
      const a = await applyAll("imp2", "bres", f.batchId, f.p.previewHash, idk(), later); okR(a, "ทำต่อ"); eq(a.status, "APPLIED", "สถานะ");
      const rs = await rowsDb(f.batchId); eq(rs.map((r: Any) => r.status), ["DONE", "DONE", "DONE"], "แถว");
      eq([(await bookingsOnDep(d)).length, (await dep(d)).sold, new Set(rs.map((r: Any) => r.refId)).size], [3, 4, 3], "การจอง/ที่นั่ง");
    });
    await st("BA-8", "[service] ทำต่อแล้วบริการตอบ IDEMPOTENCY_CONFLICT (meta.req ถูกแก้หลังล้ม) ⇒ แถว FAILED เหตุ NEEDS_REVIEW · ไม่ลองคีย์ใหม่ · ไม่มีการจองที่สอง", async () => {
      const d = await mkDep("bidc", "2027-01-21", "08:30", 40);
      const f = await flowPv("imp", "bidc", [{ date: "21/01/2570", a: "1" }, { date: "21/01/2570", a: "2" }]);
      const off = await inject("TripImportRow", tA, `NEW."batchId" = '${f.batchId}' AND NEW."rowNo" = 2 AND NEW.status <> 'PLANNED'`, "UPDATE");
      try { await ap("imp", "bidc", f.batchId, f.p.previewHash, idk()); } finally { await off(); }
      await q(`UPDATE "TripImportRow" SET meta = jsonb_set(meta, '{req,quoteExpiresAt}', to_jsonb('2099-01-01T00:00:00.000Z'::text)) WHERE "batchId" = $1 AND "rowNo" = 2 AND meta ? 'req'`, [f.batchId]);
      await expire(f.batchId);
      const a = await applyAll("imp2", "bidc", f.batchId, f.p.previewHash); okR(a, "ทำต่อ");
      const r2 = (await rowsDb(f.batchId)).find((r: Any) => r.rowNo === 2);
      eq(r2?.status, "FAILED", "แถว 2"); ok(JSON.stringify(r2?.issues).includes("NEEDS_REVIEW"), `เหตุ: ${fmt(r2?.issues)}`);
      eq([(await bookingsOnDep(d)).length, (await dep(d)).sold], [2, 3], "ไม่มีการจองที่สอง");
    });
    await st("BA-9", "[service] ผู้เริ่มชุดเสียสิทธิ์แก้ราคาหลัง bookTripsNow commit (แถวมี override) แล้วผู้อื่นทำต่อ ⇒ ไม่เกิดการจองที่สอง · แถวนั้น FAILED NEEDS_REVIEW", async () => {
      const d = await mkDep("bperm", "2027-01-22", "08:30", 40);
      const f = await flowPv("impo", "bperm", [{ date: "22/01/2570", a: "2", ap: "2,600" }]);
      const off = await inject("TripImportRow", tA, `NEW."batchId" = '${f.batchId}' AND NEW."rowNo" = 1 AND NEW.status <> 'PLANNED'`, "UPDATE");
      try { await ap("impo", "bperm", f.batchId, f.p.previewHash, idk()); } finally { await off(); }
      await q(`UPDATE "Membership" SET permissions = $2 WHERE "userId" = $1`, [USR.impo, JSON.stringify(without("trips.price.override"))]); await expire(f.batchId);
      await applyAll("imp2", "bperm", f.batchId, f.p.previewHash);
      const r1 = (await rowsDb(f.batchId))[0];
      eq([(await bookingsOnDep(d)).length <= 1, r1?.status], [true, "FAILED"], "ผล"); ok(JSON.stringify(r1?.issues).includes("NEEDS_REVIEW"), `เหตุ: ${fmt(r1?.issues)}`);
    });
    await st("BA-10", "[service] ไฟล์แก้ 1 เซลล์ (หมายเหตุ) อัปใหม่ ⇒ แถวที่มีเลขที่จองเดิมเป็น SKIP_EXISTS · ไม่มีการจองใหม่", async () => {
      ok(a1Batch, "ไม่มีชุด BA-1"); const n0 = (await bookingsOnDep(D.A)).length;
      const f = await flowPv("imp", "bk2", [{ a: "2", c: "1", name: "สมชาย นำเข้า", ref: "BK-001", agency: "ABC Travel", note: "แก้หมายเหตุ" }]);
      eq(rowOf(f.p, 1)?.action, "SKIP_EXISTS", "แถว"); okR(await applyAll("imp", "bk2", f.batchId, f.p.previewHash), "apply"); eq((await bookingsOnDep(D.A)).length, n0, "การจอง");
    });
  });

  // ═══════════════ BU ย้อน 3 ขั้นต่อแถว (V1 V2 · c.5) ═══════════════
  await group("BU", "ย้อนชุดการจองนำเข้า: คำขอคืนเงินยอด 0 → อนุมัติ → execute", needBookings, async () => {
    needFx();
    const imp1 = async (unitKey: string, ymd: string, rows: BRow[], cap = 40, ctr: { sold?: number; held?: number; reserved?: number } = {}) => {
      const d = await mkDep(unitKey, ymd, "08:30", cap, ctr); const be = ymd.split("-"); const thai = `${be[2]}/${be[1]}/${Number(be[0]) + 543}`;
      const f = await flowAp("imp", unitKey, rows.map((r) => ({ date: thai, ...r }))); return { d, f, ids: await Promise.all(rows.map((_, i) => rowBooking(f.batchId, i + 1))) };
    };
    await st("BU-1", "[service] เลขคิดมือ c.11 ข้อ 1 ย้อน: คำขอ 0 → APPROVED → DONE · sold 33→30 · การจอง CANCELLED refunded 0 · งวด CANCELLED · TripMoneyEvent 0 · คำขอเปิด 0 · Party ยังอยู่ · แถว UNDONE meta.undo.step DONE · ชุด UNDONE", async () => {
      const x = await imp1("bu", "2027-01-15", [{ a: "2", c: "1", name: "ลูกค้าย้อน" }], 40, { sold: 30, held: 2, reserved: 3 });
      const partyId = String((await bk(x.ids[0])).partyId ?? "");
      const u = await ud("imp", "bu", x.f.batchId); okR(u, "ย้อน"); eq(u.status, "UNDONE", "ผล");
      const b = await bk(x.ids[0]); const rq = await reqs(x.ids[0]);
      eq([b.status, b.refundedSatang, (await dep(x.d)).sold, (await dep(x.d)).held, (await dep(x.d)).reserved], ["CANCELLED", 0, 30, 2, 3], "การจอง/ที่นั่ง");
      eq([rq.length, rq[0]?.status, rq[0]?.amountSatang, (await moneyEvs(x.ids[0])).length], [1, "DONE", 0, 0], "คำขอ/เงิน");
      eq((await dues(x.ids[0])).map((d) => d.status), (await dues(x.ids[0])).map(() => "CANCELLED"), "งวด");
      if (partyId) eq((await q(`SELECT 1 FROM "Party" WHERE id = $1`, [partyId])).length, 1, "Party");
      const r = (await rowsDb(x.f.batchId))[0]; eq([r?.status, asRec(asRec(r?.meta)?.undo)?.step], ["UNDONE", "DONE"], "แถว");
    });
    await st("BU-2", "[service] หน่วย autoApproveUpTo 100000 ⇒ ย้อนได้ (ข้ามขั้น ② แต่ยังตรวจยอด 0 ก่อน execute) · ไม่มี TripMoneyEvent", async () => {
      const x = await imp1("bua", "2027-01-15", [{ a: "2" }]); const u = await ud("imp", "bua", x.f.batchId); okR(u, "ย้อน");
      eq([(await bk(x.ids[0])).status, (await dep(x.d)).sold, (await moneyEvs(x.ids[0])).length, (await reqs(x.ids[0]))[0]?.status], ["CANCELLED", 0, 0, "DONE"], "ผล");
    });
    const killStep = async (unitKey: string, ymd: string, cond: (bid: string) => string) => {
      const x = await imp1(unitKey, ymd, [{ a: "1" }]); const bid = x.ids[0];
      const off = await inject("TripRefundRequest", tA, cond(bid), "UPDATE");
      let u1: Rec; try { u1 = await ud("imp", unitKey, x.f.batchId); } finally { await off(); }
      INFO.push(`${unitKey} ย้อนครั้งแรกล้ม: ${codeOf(u1)}`); ok(u1.ok !== true, `ย้อนครั้งแรกไม่ล้ม: ${fmt(u1)}`);
      await q(`UPDATE "TripImportBatch" SET "claimUntil" = '2000-01-01' WHERE id = $1 AND status = 'UNDOING'`, [x.f.batchId]);
      const u2 = await ud("imp2", unitKey, x.f.batchId); okR(u2, "ผู้ย้อนคนที่สองทำต่อ"); eq(u2.status, "UNDONE", "ผล");
      eq([(await reqs(bid)).length, (await reqs(bid))[0]?.status, (await bk(bid)).status, (await dep(x.d)).sold, (await moneyEvs(bid)).length], [1, "DONE", "CANCELLED", 0, 0], "คำขอใบเดียว");
    };
    await st("BU-3", "[service] ฆ่าหลังขั้น ① (อนุมัติล้ม) แล้วผู้ย้อนคนที่สองทำต่อ ⇒ คำขอใบเดียว · ย้อนครบ", () => killStep("bu3", "2027-01-15", (bid) => `NEW."bookingId" = '${bid}' AND NEW.status = 'APPROVED'`));
    await st("BU-4", "[service] ฆ่าหลังขั้น ② (execute ล้ม) แล้วผู้ย้อนคนที่สองทำต่อ ⇒ คำขอใบเดียว · ย้อนครบ", () => killStep("bu4", "2027-01-16", (bid) => `NEW."bookingId" = '${bid}' AND NEW.status IN ('EXECUTING', 'DONE')`));
    await st("BU-5", "[service] V1 (C-B1): autoApprove 100000 + มีเงินเข้าการจองแทรกระหว่างตัวกั้นกับขั้น ① (paidSatang 50000 ผ่าน trigger) · ย้อนบางส่วน ⇒ ไม่มี TripMoneyEvent REFUNDED · การจองยัง CONFIRMED · ไม่มีคำขอเปิด (ถอนแล้ว) · แถว KEPT (REFUND_NOT_ZERO หรือ BOOKING_PAID)", async () => {
      const x = await imp1("bub", "2027-01-15", [{ a: "2" }]); const bid = x.ids[0];
      const off = await sideEffect("TripImportBatch", tA, `NEW.id = '${x.f.batchId}' AND NEW.status = 'UNDOING' AND OLD.status <> 'UNDOING'`, `UPDATE "TripBooking" SET "paidSatang" = 50000 WHERE id = '${bid}'`);
      let u: Rec; try { u = await ud("imp", "bub", x.f.batchId, { partial: true }); } finally { await off(); }
      INFO.push(`BU-5 ผลย้อน: ${codeOf(u)} ${fmt(u).slice(0, 160)}`);
      eq([(await moneyEvs(bid)).filter((e) => e.kind === "REFUNDED").length, (await bk(bid)).status, (await reqs(bid)).filter((r) => OPEN_REQ.includes(String(r.status))).length], [0, "CONFIRMED", 0], "ไม่มีคืนเงินปลอม");
      const r = (await rowsDb(x.f.batchId))[0]; eq(r?.status, "KEPT", "แถว"); ok(/REFUND_NOT_ZERO|BOOKING_PAID/.test(JSON.stringify([r?.issues, r?.meta])), `เหตุ: ${fmt([r?.issues, r?.meta])}`);
      await q(`UPDATE "TripBooking" SET "paidSatang" = 0 WHERE id = $1`, [bid]);
    });
    await st("BU-6", "[service] V2 (C-M1): คำขอคืนเงินที่พนักงานอื่นยื่นเองด้วยเหตุ 'IMPORT_UNDONE:<batchId>' ⇒ ไม่ถูกรับไปทำต่อ · ย้อนติดตัวกั้น (REFUND_IN_PROGRESS) · คำขอนั้นไม่ถูก execute", async () => {
      const x = await imp1("buv", "2027-01-15", [{ a: "1" }]); const bid = x.ids[0];
      V(await cancelReq("owner", "buv", bid, `t110cfake${hex(4)}`, `IMPORT_UNDONE:${x.f.batchId}`), "พนักงานอื่นยื่น");
      const u = await ud("imp", "buv", x.f.batchId); codeR(u, "UNDO_BLOCKED", "ย้อน"); ok(JSON.stringify(u.blockers).includes("REFUND_IN_PROGRESS"), `blockers: ${fmt(u.blockers)}`);
      eq([(await reqs(bid)).length, (await reqs(bid))[0]?.status, (await bk(bid)).status], [1, "QUOTED", "CONFIRMED"], "คำขอไม่ถูกแตะ");
    });
    await st("BU-7", "[service] V2: ผู้ย้อนคนแรก execute เสร็จแต่ยังไม่เขียนแถว (ฉีดล้มการเขียนแถว) → ผู้ย้อนคนที่สองทำต่อ ⇒ แถว UNDONE (ไม่ halt) · คำขอใบเดียว DONE", async () => {
      const x = await imp1("bu7", "2027-01-15", [{ a: "1" }]); const bid = x.ids[0];
      const off = await inject("TripImportRow", tA, `NEW."batchId" = '${x.f.batchId}' AND NEW.status = 'UNDONE'`, "UPDATE");
      try { await ud("imp", "bu7", x.f.batchId); } finally { await off(); }
      eq([(await bk(bid)).status, (await reqs(bid))[0]?.status], ["CANCELLED", "DONE"], "execute สำเร็จแล้ว");
      await q(`UPDATE "TripImportBatch" SET "claimUntil" = '2000-01-01' WHERE id = $1`, [x.f.batchId]);
      const u = await ud("imp2", "bu7", x.f.batchId); okR(u, "ทำต่อ"); eq([u.status, (await rowsDb(x.f.batchId))[0]?.status, (await reqs(bid)).length], ["UNDONE", "UNDONE", 1], "ผล");
    });
    await st("BU-8", "[service] สิทธิ์ผู้ย้อน: ไม่มี trips.refund.execute ⇒ FORBIDDEN ไม่มีคำขอใหม่ · ผู้นำเข้าไม่มี trips.seat.sell / trips.booking.create ⇒ ตรวจแห้ง FORBIDDEN", async () => {
      const x = await imp1("bu", "2027-01-16", [{ a: "1" }]);
      codeR(await ud("noexec", "bu", x.f.batchId), "FORBIDDEN", "ไม่มี execute"); eq((await reqs(x.ids[0])).length, 0, "คำขอ");
      const u = await up("imp", "bu", bcsv([{ date: "16/01/2570" }])); const g = await gs("imp", "bu", u.batchId);
      codeR(await pv("nosell", "bu", u.batchId, g.mapping), "FORBIDDEN", "ไม่มี seat.sell"); codeR(await pv("nocreate", "bu", u.batchId, g.mapping), "FORBIDDEN", "ไม่มี booking.create");
    });
    await st("BU-9", "[service] ชุด DEPARTURES ที่มีการจองนำเข้าลงอยู่ ⇒ ย้อนไม่ได้ (DEPARTURE_SOLD) จนย้อนชุดการจอง · ย้อนชุดการจองแล้วย้อนชุดรอบได้", async () => {
      const du = await up("imp", "bdep", csvBytes(["สินค้า", "ตัวเลือก", "วันเดินทาง", "เวลา", "ที่นั่ง"], [["เกาะพีพี", "เต็มวัน", "25/01/2570", "08:30", "30"]]), "รอบ.csv", "DEPARTURES"); okR(du, "upload รอบ");
      const dg = await gs("imp", "bdep", du.batchId); const dp = await pv("imp", "bdep", du.batchId, dg.mapping); const da = await applyAll("imp", "bdep", String(du.batchId), dp.previewHash); okR(da, "รอบ");
      const fb = await flowAp("imp", "bdep", [{ date: "25/01/2570", a: "2" }]);
      const u1 = await ud("imp", "bdep", du.batchId); codeR(u1, "UNDO_BLOCKED", "ย้อนรอบก่อน"); ok(JSON.stringify(u1.blockers).includes("DEPARTURE_SOLD"), `blockers: ${fmt(u1.blockers)}`);
      okR(await ud("imp", "bdep", fb.batchId), "ย้อนการจอง"); okR(await ud("imp", "bdep", du.batchId), "ย้อนรอบหลัง");
    });
  });

  // ═══════════════ BC ข้อมูลบุคคลหลังลบตามกำหนด (V5 · c.13 ข้อ 14) ═══════════════
  await group("BC", "ข้อมูลบุคคล: meta สะอาด · หลัง purge ไม่มีชื่อ/เบอร์/อีเมล/หมายเหตุ/เอเจนซี่ในชุด", needBookings, async () => {
    needFx();
    await st("BC-1", "[service] นำเข้า → purge (committedAt + 31 วัน) ⇒ parsed ถูกล้าง · ไม่มีชื่อ/เบอร์/อีเมล/หมายเหตุ/ข้อความเอเจนซี่ใน TripImportBatch/TripImportRow ทุกคอลัมน์ · การจองยังอยู่", async () => {
      await mkDep("bpii", "2027-01-15", "08:30", 40);
      const ph = freshPhone(); const vals = ["มาลี ทดสอบลบ", ph, "malee.qc@example.invalid", "โน้ตลับ 0899999999", "เอเจนซี่ลับ จำกัด"];
      const f = await flowAp("imp", "bpii", [{ name: vals[0], phone: ph, email: vals[2], note: vals[3], agency: vals[4] }]);
      const c = new Date((await batchDb(f.batchId)).committedAt).getTime();
      okR(await svc("purgeTripImports", { tenantId: tA }, { unitId: U.bpii }, { now: new Date(c + 31 * DAY), del: delRec }), "purge");
      const txt = JSON.stringify([await batchDb(f.batchId), await rowsDb(f.batchId)]);
      for (const v of vals) ok(!txt.includes(v), `ยังมี "${v}" ในชุด/แถว`);
      eq((await bk(await rowBooking(f.batchId, 1))).status, "CONFIRMED", "การจอง");
    });
  });

  // ═══════════════ RW ตรวจซ้ำรอบ c: จุดที่ผู้สร้างตัดสินเอง (wo-notes T1.10c) + มติรอบ 5 ═══════════════
  // ORACLE-EDIT T1.10c รอบตรวจซ้ำ (ผู้เขียนข้อสอบ · คำสั่งผู้คุม): RW-1…RW-14
  await group("RW", "ตรวจซ้ำรอบ c: ที่นั่ง/ราคา/รอบเปลี่ยนหลังตรวจแห้ง · ตราประทับ meta.req · ลองซ้ำ · พร้อมกัน · ย้อนรับช่วง · V3 เขตเวลา · 200 แถว", needBookings, async () => {
    needFx();
    await st("RW-1", "[service] (ก) แถวที่ตรวจแห้งเป็น MUST_FIX (ที่นั่งไม่พอ) ยังกันการยืนยัน แม้ที่นั่งว่างภายหลัง ⇒ ยืนยันไม่ได้ (HAS_MUST_FIX/STALE_PREVIEW) ไม่มีการจอง", async () => {
      const d = await mkDep("rwa", "2027-01-24", "08:30", 2, { sold: 2 });
      const f = await flowPv("imp", "rwa", [{ date: "24/01/2570", a: "1" }]); mustFix(rowOf(f.p, 1), "NOT_ENOUGH_SEATS", "ตรวจแห้ง");
      await q(`UPDATE "TripDeparture" SET sold = 0 WHERE id = $1`, [d]);
      codeR(await ap("imp", "rwa", f.batchId, f.p.previewHash, idk()), ["HAS_MUST_FIX", "STALE_PREVIEW"], "ยืนยัน"); eq((await bookingsOnDep(d)).length, 0, "การจอง");
    });
    await st("RW-2", "[service] (ก) ราคาระบบเปลี่ยนหลังตรวจแห้ง (ผู้ใหญ่ 250000 → 260000) ⇒ ไม่มีการจองด้วยราคาเก่า (STALE_PREVIEW หรือจองด้วยราคาใหม่)", async () => {
      const d = await mkDep("rwp", "2027-01-24", "08:30", 40);
      const f = await flowPv("imp", "rwp", [{ date: "24/01/2570", a: "2" }]);
      await q(`UPDATE "TripPrice" SET "amountMinor" = 260000 WHERE "productId" = $1 AND "paxTypeId" = $2`, [PRD.rwp.id, PRD.rwp.pt.ADULT]);
      const a = await applyAll("imp", "rwp", f.batchId, f.p.previewHash); INFO.push(`RW-2 ราคาเปลี่ยน ⇒ ${codeOf(a)}${a.status ? `/${a.status} done=${a.done}` : ""}`);
      eq((await bookingsOnDep(d)).filter((b) => payable(b) === 500_000).length, 0, "จองด้วยราคาเก่า");
      for (const b of await bookingsOnDep(d)) eq(payable(b), 520_000, "ราคาที่จอง");
    });
    await st("RW-3", "[service] (ก) รอบถูกยกเลิกหลังตรวจแห้ง ⇒ ไม่มีการจองบนรอบที่ยกเลิก · cut-off ผ่านระหว่างตรวจแห้งกับยืนยัน (ยืนยัน 18:05 วันก่อนเดินทาง) ⇒ ไม่มีการจอง (แถว FAILED CUTOFF_PASSED หรือชุดปฏิเสธ)", async () => {
      const dX = await mkDep("rwa", "2027-01-25", "08:30", 40);
      const fx = await flowPv("imp", "rwa", [{ date: "25/01/2570", a: "1" }]);
      okR(await ext("cancelDeparture", C("owner"), { unitId: U.rwa, departureId: dX, reason: "ทดสอบยกเลิกหลังตรวจแห้ง" }, { now: NOW0 }), "ยกเลิกรอบ");
      const ax = await applyAll("imp", "rwa", fx.batchId, fx.p.previewHash); INFO.push(`RW-3 รอบยกเลิก ⇒ ${codeOf(ax)}${ax.status ? `/${ax.status}` : ""}`);
      eq((await bookingsOnDep(dX)).filter((b) => LIVE.includes(String(b.status))).length, 0, "การจองบนรอบยกเลิก");
      const dC = await mkDep("rwa", "2026-12-10", "08:30", 40);
      const fc = await flowPv("imp", "rwa", [{ date: "10/12/2569", a: "1" }]); ok(rowOf(fc.p, 1)?.severity !== "MUST_FIX", `ตรวจแห้ง 10:00: ${fmt(rowOf(fc.p, 1))}`);
      const ac = await applyAll("imp", "rwa", fc.batchId, fc.p.previewHash, idk(), BKK("2026-12-09", "18:05")); INFO.push(`RW-3 cut-off ผ่าน ⇒ ${codeOf(ac)}${ac.status ? `/${ac.status}` : ""}`);
      eq((await bookingsOnDep(dC)).length, 0, "การจองหลัง cut-off");
      const r = (await rowsDb(fc.batchId))[0]; if (r?.status === "FAILED") ok(JSON.stringify(r.issues).includes("CUTOFF_PASSED"), `เหตุ: ${fmt(r.issues)}`);
    });
    await st("RW-4", "[service] (ค) bookTripsNow ล้มภายในครั้งแรก (ฉีดล้มการเขียน TripBooking ครั้งเดียวผ่าน sequence) ⇒ ไม่จองซ้ำ · แถว DONE ⇔ มีการจอง 1 รายการ", async () => {
      const d = await mkDep("rwseq", "2027-01-24", "08:30", 40);
      const f = await flowPv("imp", "rwseq", [{ date: "24/01/2570", a: "2" }]);
      await pool.query(`CREATE SEQUENCE IF NOT EXISTS t110cqc_fail_seq`);
      await pool.query(`CREATE OR REPLACE FUNCTION t110cqc_fail_seqbk() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN IF NEW."tenantId" = '${tA}' AND NEW."departureId" = '${d}' AND nextval('t110cqc_fail_seq') = 1 THEN RAISE EXCEPTION 't110cqc injected once'; END IF; RETURN NEW; END $f$`);
      await pool.query(`CREATE TRIGGER t110cqc_fail_seqbk BEFORE INSERT ON "TripBooking" FOR EACH ROW EXECUTE FUNCTION t110cqc_fail_seqbk()`);
      let a: Rec; try { a = await applyAll("imp", "rwseq", f.batchId, f.p.previewHash); } finally { await pool.query(`DROP TRIGGER IF EXISTS t110cqc_fail_seqbk ON "TripBooking"`); await pool.query(`DROP FUNCTION IF EXISTS t110cqc_fail_seqbk()`); await pool.query(`DROP SEQUENCE IF EXISTS t110cqc_fail_seq`); }
      const r = (await rowsDb(f.batchId))[0]; const n = (await bookingsOnDep(d)).length; INFO.push(`RW-4 ล้มครั้งแรก ⇒ ชุด ${codeOf(a)}/${a.status} แถว ${r?.status} การจอง ${n}`);
      ok(n <= 1, `จองซ้ำ ${n}`); eq(r?.status === "DONE", n === 1, `แถว ${r?.status} ไม่ตรงการจอง ${n}`); if (n === 1) eq(r?.refId, (await bookingsOnDep(d))[0]?.id, "refId");
    });
    await st("RW-5", "[service] (ข) ตราประทับ meta.reqSeal: แก้ meta.req หลังล้ม (priceOverrides ถูกเติม) ⇒ ทำต่อแถวนั้น FAILED NEEDS_REVIEW · ไม่มีการจองที่สอง", async () => {
      const d = await mkDep("rwseq", "2027-01-26", "08:30", 40);
      const f = await flowPv("imp", "rwseq", [{ date: "26/01/2570", a: "1" }, { date: "26/01/2570", a: "2" }]);
      const off = await inject("TripImportRow", tA, `NEW."batchId" = '${f.batchId}' AND NEW."rowNo" = 2 AND NEW.status <> 'PLANNED'`, "UPDATE");
      try { await ap("imp", "rwseq", f.batchId, f.p.previewHash, idk()); } finally { await off(); }
      await q(`UPDATE "TripImportRow" SET meta = jsonb_set(meta, '{req,priceOverrides}', '[{"itemRef":"seat:ADULT","unitMinor":1,"reason":"แก้ไขโดยไม่ได้รับอนุญาต"}]'::jsonb) WHERE "batchId" = $1 AND "rowNo" = 2 AND meta ? 'req'`, [f.batchId]);
      await expire(f.batchId); await applyAll("imp2", "rwseq", f.batchId, f.p.previewHash);
      const r2 = (await rowsDb(f.batchId)).find((r: Any) => r.rowNo === 2); eq(r2?.status, "FAILED", "แถว 2"); ok(JSON.stringify(r2?.issues).includes("NEEDS_REVIEW"), `เหตุ: ${fmt(r2?.issues)}`);
      eq([(await bookingsOnDep(d)).length, (await bookingsOnDep(d)).some((b) => payable(b) < 100_000)], [2, false], "ไม่มีการจองที่สอง/ราคาปลอม");
    });
    await st("RW-6", "[service] (ง) ตรวจแห้งใหม่ ∥ ยืนยัน บนชุดเดียวกันพร้อมกัน แล้วทำจนจบ ⇒ การจองต่อแถว 1 รายการ · ไม่มีซ้ำ · ยืนยัน 2 คีย์พร้อมกัน (ชุดใหม่) ⇒ ผล ⊆ {ok, BUSY} การจองครั้งเดียว", async () => {
      const d = await mkDep("rwc", "2027-01-24", "08:30", 60);
      const f = await flowPv("imp", "rwc", [{ date: "24/01/2570", a: "1" }, { date: "24/01/2570", a: "2" }, { date: "24/01/2570", a: "1" }]);
      const rs = await Promise.all([pv("imp", "rwc", f.batchId, f.g.mapping), ap("imp", "rwc", f.batchId, f.p.previewHash, idk())]); INFO.push(`RW-6 ตรวจแห้ง∥ยืนยัน: ${rs.map((r) => `${codeOf(r)}${r.status ? `/${r.status}` : ""}`).join(" · ")}`);
      for (let i = 0; i < 6; i++) { const b = await batchDb(f.batchId); if (b.status === "APPLIED") break; if (b.status === "DRAFT") { const p = await pv("imp", "rwc", f.batchId, f.g.mapping); await ap("imp", "rwc", f.batchId, p.previewHash, idk()); } else { await expire(f.batchId); await ap("imp", "rwc", f.batchId, b.previewHash, idk()); } }
      eq([(await batchDb(f.batchId)).status, (await bookingsOnDep(d)).length, (await dep(d)).sold], ["APPLIED", 3, 4], "ชุด 1");
      const g = await flowPv("imp", "rwc", [{ date: "24/01/2570", a: "1" }, { date: "24/01/2570", a: "1" }]);
      const rr = await Promise.all([ap("imp", "rwc", g.batchId, g.p.previewHash, idk()), ap("imp2", "rwc", g.batchId, g.p.previewHash, idk())]);
      ok(rr.every((r) => ["OK", "BUSY"].includes(codeOf(r))), `ผล: ${fmt(rr)}`);
      for (let i = 0; i < 4 && (await batchDb(g.batchId)).status !== "APPLIED"; i++) { await expire(g.batchId); await ap("imp", "rwc", g.batchId, g.p.previewHash, idk()); }
      eq([(await bookingsOnDep(d)).length, (await dep(d)).sold, await seatsLive(d)], [5, 6, 6], "ชุด 2");
    });
    await st("RW-7", "[service] (จ) ย้อน: execute ล้มตอนจบ (ฉีดล้มคำขอ → DONE) ⇒ ผู้ย้อนคนอื่นรับช่วงจนจบ: UNDONE · คำขอใบเดียว · การจอง CANCELLED · ที่นั่งคืน · ไม่มีเงิน", async () => {
      const d = await mkDep("rwe", "2027-01-24", "08:30", 40);
      const f = await flowAp("imp", "rwe", [{ date: "24/01/2570", a: "2" }]); const bid = await rowBooking(f.batchId, 1);
      const off = await inject("TripRefundRequest", tA, `NEW."bookingId" = '${bid}' AND NEW.status = 'DONE'`, "UPDATE");
      let u1: Rec; try { u1 = await ud("imp", "rwe", f.batchId); } finally { await off(); }
      INFO.push(`RW-7 ครั้งแรก: ${codeOf(u1)} · คำขอ ${(await reqs(bid)).map((r) => r.status).join(",")} · ชุด ${(await batchDb(f.batchId)).status}`);
      await q(`UPDATE "TripImportBatch" SET "claimUntil" = '2000-01-01' WHERE id = $1 AND status = 'UNDOING'`, [f.batchId]);
      const u2 = await ud("imp2", "rwe", f.batchId); okR(u2, "รับช่วง"); eq(u2.status, "UNDONE", "ผล");
      eq([(await reqs(bid)).length, (await reqs(bid))[0]?.status, (await bk(bid)).status, (await dep(d)).sold, (await moneyEvs(bid)).length], [1, "DONE", "CANCELLED", 0, 0], "ผล");
    });
    await st("RW-8", "[service] (จ) คำอนุมัติราคาที่ APPROVED ถูกใช้ไปแล้ว (การจองหน้าร้านใช้ก่อน) ⇒ ยืนยันชุดไม่สร้างการจองราคาต่ำกว่าเพดานอีก (ใบเดียวใช้ได้ครั้งเดียว)", async () => {
      const d = await mkDep("bap", "2027-01-27", "08:30", 40);
      const f = await flowPv("imp", "bap", [{ date: "27/01/2570", a: "4", ap: "2,249.99" }]);
      const ar = (await q<Rec>(`SELECT id FROM "ApprovalRequest" WHERE "tenantId" = $1 AND "unitId" = $2 AND status = 'PENDING' ORDER BY "createdAt" DESC LIMIT 1`, [tA, U.bap]))[0]; ok(ar, "ไม่มีคำขออนุมัติ");
      const dr = asRec(await (fnOf(APV, "decide") as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: USR.owner }, { tenantId: tA }, String(ar!.id), { decision: "APPROVED" })) ?? {}; ok(dr.ok === true, `อนุมัติ: ${fmt(dr)}`);
      const p2 = await pv("imp", "bap", f.batchId, f.g.mapping); okR(p2, "ตรวจแห้งใหม่");
      const ov = [{ itemRef: "seat:ADULT", unitMinor: 224_999, reason: OVR_REASON }];
      const ctr = await bookNow({ user: "owner", unit: "bap", dep: d, a: 4, overrides: ov, canOverride: true, approvals: [{ approvalId: String(ar!.id), itemRef: "seat:ADULT", unitMinor: 224_999, resolvedMinor: ADULT }] });
      okR(ctr.r, "หน้าร้านใช้คำอนุมัติ");
      const a = await applyAll("imp", "bap", f.batchId, p2.previewHash); INFO.push(`RW-8 ยืนยันหลังคำอนุมัติถูกใช้ ⇒ ${codeOf(a)}${a.status ? `/${a.status} failed=${a.failed}` : ""}`);
      eq((await bookingsOnDep(d)).filter((b) => payable(b) === 899_996).length, 1, "การจองราคาต่ำกว่าเพดาน (หน้าร้านเท่านั้น)");
    });
    await st("RW-9", "[service] (ฉ) V3 เขตเวลาหน่วย (ไทย): วันเดินทาง = วันนี้ (ยังไม่ผ่าน) ⇒ ไม่ OVERDUE · วันถัดไป ⇒ OVERDUE ไม่มีคำขอปล่อยที่ (AUTO_RELEASE)", async () => {
      const d = await mkDep("jT", "2026-12-20", "08:00", 30); const b = await bookNow({ user: "imp", unit: "jT", dep: d, a: 1, channel: "IMPORT" }); okR(b.r, "จอง");
      await (fnOf(TRI, "runPaymentDue") as AnyFn)(BKK("2026-12-20", "20:00"), { tenantIds: [tA] });
      eq((await dues(b.id)).some((x) => x.status === "OVERDUE"), false, "วันเดินทาง = วันนี้");
      await (fnOf(TRI, "runPaymentDue") as AnyFn)(BKK("2026-12-21", "00:30"), { tenantIds: [tA] });
      eq([(await dues(b.id)).some((x) => x.status === "OVERDUE"), (await reqs(b.id)).length, (await bk(b.id)).status], [true, 0, "CONFIRMED"], "วันถัดไป");
    });
    await st("RW-10", "[service] (ฉ) หน่วยเขตเวลา America/Los_Angeles: วันเดินทาง (ท้องถิ่น) 20 ธ.ค. · 18:00 LA (= 21 ธ.ค. UTC) ⇒ ยังไม่ OVERDUE · 21 ธ.ค. 18:00 LA ⇒ OVERDUE ไม่มีคำขอปล่อยที่", async () => {
      const d = await mkDep("tzla", "2026-12-20", "08:00", 30); const b = await bookNow({ user: "imp", unit: "tzla", dep: d, a: 1, channel: "IMPORT" }); okR(b.r, "จอง");
      eq((await q<{ d: string }>(`SELECT to_char("travelDate", 'YYYY-MM-DD') AS d FROM "TripBooking" WHERE id = $1`, [b.id]))[0]?.d, "2026-12-20", "travelDate ท้องถิ่น");
      await (fnOf(TRI, "runPaymentDue") as AnyFn)(new Date("2026-12-21T02:00:00Z"), { tenantIds: [tA] });
      eq((await dues(b.id)).some((x) => x.status === "OVERDUE"), false, "ท้องถิ่นยังเป็นวันเดินทาง");
      await (fnOf(TRI, "runPaymentDue") as AnyFn)(new Date("2026-12-22T02:00:00Z"), { tenantIds: [tA] });
      eq([(await dues(b.id)).some((x) => x.status === "OVERDUE"), (await reqs(b.id)).length], [true, 0], "วันถัดไปท้องถิ่น");
    });
    await st("RW-11", "[service] เพดาน BOOKINGS 200 แถว/ชุด (มติรอบ 5): 201 แถว ⇒ TOO_MANY_ROWS เหตุไทย/อังกฤษ · 200 แถวอัปโหลดได้", async () => {
      const rows = (n: number) => Array.from({ length: n }, () => ({ date: "24/01/2570", a: "1" }));
      const r = await up("imp", "r200", bcsv(rows(201))); codeR(r, "TOO_MANY_ROWS", "201"); reasonsOk(r, "TOO_MANY_ROWS");
    });
    await st("RW-12", "[service] (ช) ℹ️ 200 แถวจริง: ตรวจแห้ง (เวลา) + ยืนยันจนครบ (จำนวนคำขอ/เวลา) ⇒ การจอง 200 · sold 200 · ไม่มีแถวตก", async () => {
      const d = await mkDep("r200", "2027-01-24", "08:30", 250);
      const t0 = Date.now(); const f = await flowPv("imp", "r200", Array.from({ length: 200 }, () => ({ date: "24/01/2570", a: "1" }))); const tPv = Date.now() - t0;
      const key = idk(); let a: Rec = {}; let calls = 0; const per: number[] = []; const t1 = Date.now();
      for (let i = 0; i < 20; i++) { const s0 = Date.now(); a = await ap("imp", "r200", f.batchId, f.p.previewHash, key); per.push(Date.now() - s0); calls++; if (!(a.ok === true && a.status === "APPLYING")) break; }
      INFO.push(`RW-12 200 แถว: อัปโหลด+เดา+ตรวจแห้ง ${tPv} ms · ยืนยัน ${calls} คำขอ ${Date.now() - t1} ms (ต่อคำขอ ${per.join("/")} ms)`);
      okR(a, "apply"); eq([a.status, a.done, a.failed, (await bookingsOnDep(d)).length, (await dep(d)).sold], ["APPLIED", 200, 0, 200, 200], "ผล");
    });
  });

  // ═══════════════ RX ข้อตรวจผู้ตรวจโค้ดเงิน/ที่นั่ง 8 ข้อ + X7 X8 (มติผู้คุมรอบ 6) ═══════════════
  // ORACLE-EDIT T1.10c รอบตรวจซ้ำ (ผู้เขียนข้อสอบ · มติรอบ 6 X1–X8)
  await group("RX", "มติรอบ 6: ไม่จองซ้ำหลังย้อนบางส่วน · ผลไม่ชัดไม่ทิ้งการจองกำพร้า · ถอนคำขอต้องตรวจผล · เขตเวลา · ราคาเปลี่ยนก่อนทำต่อ · BOOKING_CHANGED · คำขอถูกถอน", needBookings, async () => {
    needFx();
    const savedSecret = process.env.SESSION_SECRET;
    const crashRow = async (unitKey: string, batchId: string, hash: unknown, rowNo: number, user = "imp") => {
      const off = await inject("TripImportRow", tA, `NEW."batchId" = '${batchId}' AND NEW."rowNo" = ${rowNo} AND NEW.status <> 'PLANNED'`, "UPDATE");
      try { await ap(user, unitKey, batchId, hash, idk()); } finally { await off(); }
      await expire(batchId);
    };
    await st("RX-1", "[service] X1: ย้อน partial (แถว 1 KEPT เพราะรับเงินจริง 500 บาท) → อัปไฟล์เดิม / ไฟล์แก้ 1 เซลล์ ⇒ แถว 1 SKIP_EXISTS · ไม่มีการจองที่สอง · ที่นั่งไม่ถูกตัดซ้ำ", async () => {
      const d = await mkDep("rx1", "2027-01-24", "08:30", 40);
      const rows = [{ date: "24/01/2570", a: "1", ref: "RX1-001", name: "ลูกค้าจ่ายแล้ว" }, { date: "24/01/2570", a: "1", ref: "RX1-002" }];
      const f = await flowAp("imp", "rx1", rows); const b1 = await rowBooking(f.batchId, 1);
      PAID_BY_TEST.add(b1); V(await ext("recordTripPayment", sell("owner", "rx1"), { bookingId: b1, amountSatang: 50_000, tender: "PROMPTPAY", idempotencyKey: `t110crx1${hex(4)}` }), "รับเงินจริง");
      const u = await ud("imp", "rx1", f.batchId, { partial: true }); okR(u, "ย้อน partial");
      eq([(await rowsDb(f.batchId)).map((r: Any) => r.status), (await dep(d)).sold], [["KEPT", "UNDONE"], 1], "หลังย้อน");
      for (const [n, bytes] of [["ไฟล์เดิม", bcsv(rows)], ["ไฟล์แก้", bcsv([{ ...rows[0], note: "แก้หมายเหตุ" }, rows[1]])]] as const) {
        const up2 = await svc("uploadTripImport", C("imp"), { unitId: U.rx1, kind: "BOOKINGS", fileName: `${n}.csv`, data: bytes }, { now: NOW0, put: putRec, del: delRec }); okR(up2, n);
        const g = await gs("imp", "rx1", up2.batchId); const p = await pv("imp", "rx1", up2.batchId, g.mapping); okR(p, `${n} ตรวจแห้ง`);
        eq(rowOf(p, 1)?.action, "SKIP_EXISTS", `${n} แถว 1`);
        if (n === "ไฟล์เดิม") okR(await applyAll("imp", "rx1", String(up2.batchId), p.previewHash), `${n} ยืนยัน`);
      }
      const live = (await bookingsOnDep(d)).filter((b) => LIVE.includes(String(b.status)));
      eq([live.filter((b) => b.id === b1).length, live.length, (await dep(d)).sold, await seatsLive(d)], [1, 2, 2, 2], "การจอง/ที่นั่ง");
    });
    await st("RX-2", "[service] X2: บริการ commit แล้วผลไม่ชัดตอนทำต่อ (BUSY SERVER_KEY_MISSING) ⇒ แถวไม่ FAILED ref ว่าง (DONE ผูกการจองเดิม หรือคง PLANNED) · แถวที่ยังไม่เคยจองและผลไม่ชัด ⇒ คง PLANNED · ทำต่อจนจบ ⇒ การจองต่อแถว 1 · ย้อนแล้วที่นั่งคืนครบ ไม่มีการจองกำพร้า", async () => {
      const d = await mkDep("rx2", "2027-01-24", "08:30", 40);
      const f = await flowPv("imp", "rx2", [{ date: "24/01/2570", a: "1" }, { date: "24/01/2570", a: "2" }, { date: "24/01/2570", a: "1" }]);
      await crashRow("rx2", f.batchId, f.p.previewHash, 2);
      delete process.env.SESSION_SECRET;
      try { await ap("imp2", "rx2", f.batchId, f.p.previewHash, idk()); } finally { if (savedSecret === undefined) delete process.env.SESSION_SECRET; else process.env.SESSION_SECRET = savedSecret; }
      const mid = await rowsDb(f.batchId); INFO.push(`RX-2 ผลไม่ชัด ⇒ แถว ${mid.map((r: Any) => `${r.rowNo}:${r.status}${r.refId ? "+ref" : ""}`).join(" ")}`);
      const bookedIds = (await bookingsOnDep(d)).map((b) => String(b.id));
      for (const r of mid) { if (r.status === "FAILED") ok(r.refId && bookedIds.includes(r.refId), `แถว ${r.rowNo} FAILED ไม่ผูกการจอง`); if (r.rowNo === 3) ok(["PLANNED", "DONE"].includes(r.status), `แถว 3 (ยังไม่เคยจอง) ⇒ ${r.status}`); }
      await expire(f.batchId); const a = await applyAll("imp2", "rx2", f.batchId, f.p.previewHash); okR(a, "ทำต่อ"); eq(a.status, "APPLIED", "สถานะ");
      const rs = await rowsDb(f.batchId); eq([rs.map((r: Any) => r.status), new Set(rs.map((r: Any) => r.refId)).size, (await bookingsOnDep(d)).length, (await dep(d)).sold], [["DONE", "DONE", "DONE"], 3, 3, 4], "หลังทำต่อ");
      okR(await ud("imp", "rx2", f.batchId), "ย้อน"); eq([(await dep(d)).sold, (await bookingsOnDep(d)).filter((b) => LIVE.includes(String(b.status))).length], [0, 0], "ไม่มีการจองกำพร้า");
    });
    await st("RX-3", "[service] X2: ตราประทับเสียหลังบริการ commit ⇒ แถว 2 FAILED NEEDS_REVIEW แต่คง refId ของการจองที่มี + externalRef · อัปไฟล์แก้ 1 เซลล์ ⇒ แถว 2 SKIP_EXISTS ไม่สร้างซ้ำ", async () => {
      const d = await mkDep("rx3", "2027-01-24", "08:30", 40);
      const rows = [{ date: "24/01/2570", a: "1", ref: "RX3-1" }, { date: "24/01/2570", a: "2", ref: "RX3-2" }];
      const f = await flowPv("imp", "rx3", rows); await crashRow("rx3", f.batchId, f.p.previewHash, 2);
      const booked = (await bookingsOnDep(d)).find((b) => payable(b) === 500_000); ok(booked, "บริการไม่ได้ commit แถว 2");
      await q(`UPDATE "TripImportRow" SET meta = jsonb_set(meta, '{req,quoteExpiresAt}', to_jsonb('2099-01-01T00:00:00.000Z'::text)) WHERE "batchId" = $1 AND "rowNo" = 2 AND meta ? 'req'`, [f.batchId]);
      await applyAll("imp2", "rx3", f.batchId, f.p.previewHash);
      const r2 = (await rowsDb(f.batchId)).find((r: Any) => r.rowNo === 2);
      eq([r2?.status, r2?.refId, !!r2?.externalRef], ["FAILED", booked!.id, true], "แถว 2 คงร่องรอย"); ok(JSON.stringify(r2?.issues).includes("NEEDS_REVIEW"), `เหตุ: ${fmt(r2?.issues)}`);
      const g = await flowPv("imp", "rx3", [rows[0], { ...rows[1], note: "แก้" }]); eq(rowOf(g.p, 2)?.action, "SKIP_EXISTS", "อัปใหม่ แถว 2");
      okR(await applyAll("imp", "rx3", g.batchId, g.p.previewHash), "ยืนยัน"); eq((await bookingsOnDep(d)).length, 2, "ไม่สร้างซ้ำ");
    });
    await st("RX-4", "[service] X3: คำขอคืนเงินของการย้อนมียอด > 0 (ยอดถูกแก้หลังยื่น · autoApprove) และถอนล้ม ⇒ ไม่มีแถว KEPT ที่บอกว่าถอนแล้ว ขณะคำขอยัง APPROVED > 0 · ชุดหยุดย้อน (ไม่ UNDONE) ด้วย REFUND_STATE · ไม่มีเงินคืน", async () => {
      const d = await mkDep("rx4", "2027-01-24", "08:30", 40);
      const f = await flowAp("imp", "rx4", [{ date: "24/01/2570", a: "2" }]); const bid = await rowBooking(f.batchId, 1);
      const offA = await sideEffect("TripRefundRequest", tA, `NEW."bookingId" = '${bid}' AND NEW."amountSatang" = 0`, `UPDATE "TripRefundRequest" SET "amountSatang" = 5000 WHERE id = NEW.id`, "INSERT");
      const offW = await inject("TripRefundRequest", tA, `NEW."bookingId" = '${bid}' AND NEW.status = 'WITHDRAWN'`, "UPDATE");
      let u: Rec; try { u = await ud("imp", "rx4", f.batchId, { partial: true }); } finally { await offA(); await offW(); }
      const rq = (await reqs(bid))[0]; const r = (await rowsDb(f.batchId))[0]; const b = await batchDb(f.batchId);
      INFO.push(`RX-4 ผล ${codeOf(u)} · คำขอ ${rq?.status}/${rq?.amountSatang} · แถว ${r?.status} · ชุด ${b.status}`);
      eq([rq?.status, rq?.amountSatang], ["APPROVED", 5000], "คำขอ (ถอนล้ม)");
      ok(r?.status !== "KEPT" && r?.status !== "UNDONE", `แถวรายงาน ${r?.status} ขณะคำขอยังเปิด`); ok(b.status !== "UNDONE" && b.status !== "UNDOING", `ชุด ${b.status}`);
      ok(/REFUND_STATE/.test(JSON.stringify([u, b.lastError])), `ไม่มี REFUND_STATE: ${fmt([u, b.lastError])}`);
      eq([(await moneyEvs(bid)).filter((e) => e.kind === "REFUNDED").length, (await bk(bid)).status, (await dep(d)).sold], [0, "CONFIRMED", 2], "เงิน/ที่นั่ง");
    });
    await st("RX-5", "[service] X: เขตเวลาหน่วย America/Los_Angeles และ Pacific/Kiritimati: การจอง IMPORT วันเดินทาง 20 ธ.ค. (ท้องถิ่น) · 23:59 ท้องถิ่นของวันนั้น ⇒ ไม่ OVERDUE · 00:00 ของวันถัดไป ⇒ OVERDUE · ไม่มีคำขอปล่อยที่ (AUTO_RELEASE)", async () => {
      const cases: [string, string, string][] = [["tzki", "2026-12-20T09:59:00Z", "2026-12-20T10:00:00Z"], ["tzla", "2026-12-21T07:59:00Z", "2026-12-21T08:00:00Z"]];
      for (const [k, before, after] of cases) {
        const dd = await mkDep(k, "2026-12-20", "07:00", 30); const b = await bookNow({ user: "imp", unit: k, dep: dd, a: 1, channel: "IMPORT" }); okR(b.r, `จอง ${k}`);
        eq((await q<{ d: string }>(`SELECT to_char("travelDate", 'YYYY-MM-DD') AS d FROM "TripBooking" WHERE id = $1`, [b.id]))[0]?.d, "2026-12-20", `${k} travelDate`);
        await (fnOf(TRI, "runPaymentDue") as AnyFn)(new Date(before), { tenantIds: [tA] }); eq((await dues(b.id)).some((x) => x.status === "OVERDUE"), false, `${k} 23:59`);
        await (fnOf(TRI, "runPaymentDue") as AnyFn)(new Date(after), { tenantIds: [tA] });
        eq([(await dues(b.id)).some((x) => x.status === "OVERDUE"), (await reqs(b.id)).length], [true, 0], `${k} 00:00 วันถัดไป`);
      }
    });
    await st("RX-6", "[service] X4: ร้านเปลี่ยนราคาระหว่างชุดค้าง APPLYING กับการทำต่อ ⇒ แถวที่เหลือ FAILED PRICE_CHANGED_SINCE_PREVIEW · ไม่มีการจองที่ยอดต่างจากพรีวิว", async () => {
      const d = await mkDep("rx6", "2027-01-24", "08:30", 40);
      const f = await flowPv("imp", "rx6", [{ date: "24/01/2570", a: "2" }, { date: "24/01/2570", a: "2" }, { date: "24/01/2570", a: "2" }]);
      const off = await inject("TripImportRow", tA, `NEW."batchId" = '${f.batchId}' AND NEW."rowNo" = 2`, "UPDATE");
      try { await ap("imp", "rx6", f.batchId, f.p.previewHash, idk()); } finally { await off(); }
      await q(`UPDATE "TripPrice" SET "amountMinor" = 270000 WHERE "productId" = $1 AND "paxTypeId" = $2`, [PRD.rx6.id, PRD.rx6.pt.ADULT]); await expire(f.batchId);
      await applyAll("imp", "rx6", f.batchId, f.p.previewHash);
      const rs = await rowsDb(f.batchId); INFO.push(`RX-6 แถว ${rs.map((r: Any) => `${r.rowNo}:${r.status}`).join(" ")}`);
      eq((await bookingsOnDep(d)).filter((b) => payable(b) !== 500_000).map((b) => payable(b)), [], "การจองยอดต่างพรีวิว");
      for (const r of rs.filter((x: Any) => x.rowNo > 1)) { eq(r.status, "FAILED", `แถว ${r.rowNo}`); ok(JSON.stringify(r.issues).includes("PRICE_CHANGED_SINCE_PREVIEW"), `แถว ${r.rowNo}: ${fmt(r.issues)}`); }
    });
    await st("RX-7", "[service] X5: การย้อนหยุดหลังจด actor ก่อนยื่นคำขอสำเร็จ (ฉีดล้มการสร้างคำขอ) → การจองถูกแก้ (version ขยับ) → ย้อนต่อ ⇒ UNDO_BLOCKED BOOKING_CHANGED · การจองยัง CONFIRMED ไม่มีคำขอ", async () => {
      await mkDep("rx7", "2027-01-24", "08:30", 40);
      const f = await flowAp("imp", "rx7", [{ date: "24/01/2570", a: "1" }]); const bid = await rowBooking(f.batchId, 1);
      const off = await inject("TripRefundRequest", tA, `NEW."bookingId" = '${bid}'`, "INSERT");
      let u1: Rec; try { u1 = await ud("imp", "rx7", f.batchId); } finally { await off(); }
      ok(u1.ok !== true, `ย้อนครั้งแรกไม่หยุด: ${fmt(u1)}`); INFO.push(`RX-7 ครั้งแรก ${codeOf(u1)} · meta.undo ${fmt(asRec((await rowsDb(f.batchId))[0]?.meta)?.undo)}`);
      await q(`UPDATE "TripBooking" SET version = version + 1, "updatedAt" = now() WHERE id = $1`, [bid]);
      await q(`UPDATE "TripImportBatch" SET "claimUntil" = '2000-01-01' WHERE id = $1`, [f.batchId]);
      const u2 = await ud("imp", "rx7", f.batchId); codeR(u2, "UNDO_BLOCKED", "ย้อนต่อ"); ok(JSON.stringify(u2).includes("BOOKING_CHANGED"), `เหตุ: ${fmt(u2)}`);
      eq([(await bk(bid)).status, (await reqs(bid)).length], ["CONFIRMED", 0], "การจอง/คำขอ");
    });
    await st("RX-8", "[service] X6: คำขอ 0 บาทของการย้อนถูกพนักงานถอน → ย้อน partial ⇒ แถวนั้น KEPT REFUND_WITHDRAWN_BY_OTHER · แถวอื่น UNDONE · ชุด UNDONE (ไม่ HALT ทั้งชุด)", async () => {
      const d = await mkDep("rx8", "2027-01-24", "08:30", 40);
      const f = await flowAp("imp", "rx8", [{ date: "24/01/2570", a: "1" }, { date: "24/01/2570", a: "1" }]); const b1 = await rowBooking(f.batchId, 1);
      const off = await inject("TripRefundRequest", tA, `NEW."bookingId" = '${b1}' AND NEW.status = 'APPROVED'`, "UPDATE");
      try { await ud("imp", "rx8", f.batchId, { partial: true }); } finally { await off(); }
      const rq = (await reqs(b1))[0]; ok(rq && rq.status === "QUOTED", `คำขอแถว 1: ${fmt(rq?.status)}`);
      V(await ext("withdrawTripRefund", sell("owner", "rx8"), { requestId: rq!.id, reason: "พนักงานถอนเอง", idempotencyKey: `t110cw${hex(4)}` }), "พนักงานถอน");
      await q(`UPDATE "TripImportBatch" SET "claimUntil" = '2000-01-01' WHERE id = $1`, [f.batchId]);
      const u = await ud("imp", "rx8", f.batchId, { partial: true }); okR(u, "ย้อน partial ต่อ"); eq(u.status, "UNDONE", "ชุด");
      const rs = await rowsDb(f.batchId); eq(rs.map((r: Any) => r.status), ["KEPT", "UNDONE"], "แถว"); ok(JSON.stringify([rs[0]?.issues, rs[0]?.meta]).includes("REFUND_WITHDRAWN_BY_OTHER"), `เหตุ: ${fmt([rs[0]?.issues, rs[0]?.meta])}`);
      eq([(await bk(b1)).status, (await dep(d)).sold], ["CONFIRMED", 1], "การจองที่เก็บไว้");
    });
    await st("RX-9", "[service] X7: createdRefs ของชุด BOOKINGS ที่ยืนยันแล้วไม่ว่าง (ผูกการจองที่สร้าง) · X8: ตรวจแห้งพร้อมกัน 2 คำขอบนแถวที่ต้องอนุมัติ ⇒ คำขออนุมัติ PENDING ของ tuple นี้ ≤ 1 (ไม่มีกำพร้าจากร่างที่แพ้ CAS)", async () => {
      await mkDep("rx9", "2027-01-24", "08:30", 40);
      const f = await flowAp("imp", "rx9", [{ date: "24/01/2570", a: "1" }]); const bid = await rowBooking(f.batchId, 1);
      const cr = (await batchDb(f.batchId)).createdRefs; ok(JSON.stringify(cr).includes(bid), `createdRefs: ${fmt(cr)}`);
      const dd = await mkDep("bap", "2027-01-28", "08:30", 40); void dd;
      const u = await up("imp", "bap", bcsv([{ date: "28/01/2570", a: "4", ap: "2,249.99" }])); okR(u, "upload"); const g = await gs("imp", "bap", u.batchId);
      const t0 = String((await q<{ t: string }>(`SELECT now()::text AS t`))[0]?.t);
      const rs = await Promise.all([pv("imp", "bap", u.batchId, g.mapping), pv("imp", "bap", u.batchId, g.mapping)]); INFO.push(`RX-9 ตรวจแห้งพร้อมกัน: ${rs.map((r) => codeOf(r)).join(" · ")}`);
      const pend = await q<Rec>(`SELECT id FROM "ApprovalRequest" WHERE "tenantId" = $1 AND "unitId" = $2 AND status = 'PENDING' AND "createdAt" >= $3::timestamptz`, [tA, U.bap, t0]);
      ok(pend.length <= 1, `คำขออนุมัติ PENDING ${pend.length}`);
    });
  });

  // ═══════════════ ค่าคงที่ปิดท้าย ═══════════════
  await st("PC-11", "[service] ค่าคงที่ปิดท้าย: ทุกรอบของร้าน A sold ≤ capacity · รอบที่ตั้งตัวนับจาก 0 (ไม่ได้ตั้งด้วย SQL) sold = Σ ที่นั่งการจองที่ยังอยู่ · การจอง IMPORT ไม่มี TripMoneyEvent · ไม่มีคำขอออกนอก · trigger ถูกถอดหมด", async () => {
    needFx();
    eq((await q(`SELECT id FROM "TripDeparture" WHERE "tenantId" = $1 AND sold > capacity`, [tA])).length, 0, "ขายเกิน");
    eq((await q(`SELECT e.id FROM "TripMoneyEvent" e JOIN "TripBooking" b ON b.id = e."bookingId" WHERE b."tenantId" = $1 AND b.channel = 'IMPORT' AND NOT (b.id = ANY($2::text[]))`, [tA, [...PAID_BY_TEST]])).length, 0, "เงินของการจองนำเข้า (ไม่นับที่ข้อสอบรับเงินเอง · ORACLE-EDIT รอบตรวจซ้ำ c)");
    const clean = await q<{ id: string }>(`SELECT d.id FROM "TripDeparture" d WHERE d."tenantId" = $1 AND d.held = 0 AND d.reserved = 0 AND d."unitId" = ANY($2::text[])`, [tA, [U.pc, U.jA, U.jN, U.bcon, U.bres, U.bidc, U.bu3, U.bu4, U.bua, U.bu7, U.rwc, U.rwe, U.rwseq, U.r200, U.jT, U.tzla, U.tzki, U.rx1, U.rx2, U.rx3, U.rx6, U.rx7, U.rx8, U.rx9]]);
    const bad: string[] = []; for (const d of clean.filter((x) => !RAW_DEPS.has(x.id))) { const r = await dep(d.id); if (Number(r.sold) !== (await seatsLive(d.id))) bad.push(`${d.id}: sold ${r.sold} ≠ ${await seatsLive(d.id)}`); }
    eq(bad, [], "sold = Σ ที่นั่ง");
    eq(BLOCKED, [], "คำขอออกนอก"); eq((await q(`SELECT 1 FROM pg_trigger WHERE tgname LIKE 't110cqc_fail_%'`)).length, 0, "trigger ค้าง");
  });
  exitCode = cks.some((c) => c.res !== "PASS") ? 1 : 0;
} catch (e) {
  record("FATAL", "ข้อสอบล้มกลางทาง (ไม่ควรเกิด)", "FAIL", errMsg(e));
  exitCode = 1;
} finally {
  try { await sweepTriggers(); } catch (e) { console.log(`  ⚠️ ถอด trigger: ${errMsg(e)}`); }
  try { await cleanupTenants(tenantIds); await cleanupUsers(); } catch (e) { console.log(`  ⚠️ cleanup: ${errMsg(e)}`); }
  try { const left = await q<{ n: number }>(`SELECT count(*)::int AS n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]); console.log(`  ฟิกซ์เจอร์ค้างหลังลบ: ${left[0]?.n ?? "?"} ร้าน`); } catch { /* */ }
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
const broken = failed.filter((c) => !notBuilt.includes(c.id) && (/^(PC|P0)-/.test(c.id) || /-X$/.test(c.id) || c.id === "FATAL")).map((c) => c.id);
const otherRed = failed.filter((c) => !notBuilt.includes(c.id) && !broken.includes(c.id)).map((c) => c.id);
console.log(`\n===== QC TRIPS T1.10c · นำเข้าการจองล่วงหน้า (BOOKINGS · เงิน/ที่นั่ง) =====\nผ่าน ${passed}/${cks.length} · ไม่ผ่าน ${failed.length} · ข้าม ${skipped.length}`);
console.log(`ต่อกลุ่ม: ${Object.entries(groupsOut).map(([g, v]) => `${g} ${v}`).join(" · ")}`);
console.log(`แดง "ยังไม่สร้าง": ${notBuilt.join(" ") || "ไม่มี"} · พัง (ข้อสอบ/ฟิกซ์เจอร์/ตัวควบคุม): ${broken.join(" ") || "ไม่มี"} · แดงอื่น: ${otherRed.join(" ") || "ไม่มี"}`);
for (const i of INFO) console.log(`ℹ️ ${i}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed: failed.map((c) => c.id), notBuilt, broken, otherRed, skipped: skipped.map((c) => c.id), groups: groupsOut })}`);
process.exit(exitCode);

/* ═══════════════ คำแนะนำของผู้เขียนข้อสอบ (OF-n · ใบสรุป T1.10c / มติรอบ 4 ไม่ตรึง ⇒ ข้อสอบตรึงค่าที่สมเหตุผลที่สุด · ผู้คุมรับ/แก้) ═══════════════
 OF-1 คีย์ช่อง BOOKINGS = ชื่อในตาราง c.2 ตรงตัว: product option date time bookerName phone email adults children adultPrice childPrice total paid externalRef agency note
      (บังคับ adults bookerName date product time) · "ราคา" เปล่าไม่เดา · "มัดจำ" "จ่ายแล้ว" ⇒ paid · "pax" ⇒ adults · "ลูกค้า" ⇒ bookerName
 OF-2 options ของ previewTripImport เพิ่ม noPriorPayment: boolean · samePartyRows: number[] (rowNo) · ใช้ skipRows เดิมของรอบ a · ทุกตัวอยู่ใน previewHash
 OF-3 ผลตรวจแห้งมี batchIssues: { code, severity, reason, reasonEn }[] (ปัญหาระดับชุด) · หัวคอลัมน์เงินที่ไม่จับคู่ ⇒ WARN MONEY_COLUMN_UNMAPPED · ไม่ติ๊ก noPriorPayment ⇒ ยืนยันได้ HAS_MUST_FIX
 OF-4 ช่องรับแล้วมีค่าไม่ใช่ตัวเลข ("จ่ายแล้ว" "✓") ⇒ MUST_FIX PAID_INVALID (ตรึงหลังรอบตรวจซ้ำ c) · ตัวเลข > 0 ⇒ PRIOR_PAYMENT_NOT_SUPPORTED · "0" ผ่าน
 OF-5 เบอร์ใหม่เดียวกันหลายชื่อในไฟล์ ⇒ MUST_FIX PHONE_SHARED_NAMES (ตรึงหลังรอบตรวจซ้ำ c) · ref ซ้ำในไฟล์ ⇒ REF_DUP_IN_FILE · ไม่ติ๊ก noPriorPayment ⇒ batchIssues MUST_FIX NO_PRIOR_PAYMENT_UNCONFIRMED · เลือก Party เก่าสุดของเบอร์ (createdAt) ก่อนเทียบชื่อ
 OF-6 รหัสแถวที่ตรึง: SYSTEM_PRICE(WARN) NOT_ENOUGH_SEATS PRIOR_PAYMENT_NOT_SUPPORTED CUTOFF_PASSED DEPARTURE_PAST DEPARTURE_NOT_FOUND PAX_INVALID PRODUCT_NOT_FOUND CURRENCY_NOT_THB
      PRICE_APPROVAL_NO_POLICY PRICE_NEEDS_APPROVAL PRICE_APPROVAL_SHARED TOTAL_MISMATCH NO_OVERRIDE_PERMISSION PHONE_OTHER_CUSTOMER PHONE_INVALID POSSIBLE_DUPLICATE · STATUS ⇒ DEPARTURE_CLOSED · STARTED ⇒ DEPARTURE_PAST
      (ใบเขียน "รอบผ่านไปแล้ว" ทั้ง PAST_DEPARTURE ของรอบ a และ DEPARTURE_PAST ของ c.3 — ข้อสอบตรึง DEPARTURE_PAST ตาม c.3 สำหรับ BOOKINGS)
 OF-7 แถว FAILED ตอนยืนยันมีเหตุใน issues (code NOT_ENOUGH_SEATS · CUTOFF_PASSED · NEEDS_REVIEW) · meta.req = { quoteId, quoteExpiresAt, priceOverrides?, overrideApprovals? } จดก่อนเรียกบริการ
 OF-8 meta.undo = { step: REQUESTED|APPROVED|DONE, requestId, actor } · แถวติดตัวกั้นตอน partial = KEPT เหตุใน issues หรือ meta (REFUND_NOT_ZERO / BOOKING_PAID / …)
 OF-9 undoTripImport input เพิ่ม partial?: boolean (ค่าเริ่ม false) · ตัวกั้นของ BOOKINGS อยู่ใน blockers[].code (BOOKING_PAID BOOKING_CHANGED BOOKING_TRAVELLED DEPARTURE_CANCELLED REFUND_IN_PROGRESS)
 OF-10 คำขอคืนเงินของการย้อน: by STAFF · reasonKind SHOP_FAULT · amount 0 · ผู้ย้อนคนที่สองรับคำขอเดิมไปทำต่อ (คำขอต่อการจอง = 1 ใบ)
 OF-11 ราคาต่ำกว่าเพดาน: ตรวจแห้งยื่น ApprovalRequest entityType trips.price_override ยอด = unitMinor × qty · requestedById = ผู้ตรวจแห้ง · ทางอนุมัติ = approval.decide ของผู้อื่น
 OF-13 เหตุของ priceOverrides ที่ตัวนำเข้าส่ง ต้อง ≥ 10 อักษร (บริการตอบ VALIDATION REASON_REQUIRED กับ "IMPORT") — ข้อสอบไม่ตรึงข้อความ
 OF-12 นาฬิกา: บริการทุกตัวรับ opts.now · การทดสอบ cut-off ใช้ now = 18:05 ของวันก่อนเดินทาง
*/
