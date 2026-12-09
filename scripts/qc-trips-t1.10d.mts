// QC — TRIPS T1.10 รอบ d · จอนำเข้า Excel/CSV (ภาพ 07-import* · มติผู้คุม รอบ 7 + รอบแก้เดียว มติรอบ 8) — ชุดของผู้สร้าง (ระดับเบา)
// r2 (มติรอบ 8): V-6 ข้อ 1 · V-7 ข้อ 2 · J-2 ข้อ 3 · V-8 ข้อ 10 · V-9 ข้อ 13 · B-5 ข้อ 5 · B-6 ข้อ 6 · B-7 ข้อ 7 · B-8 ข้อ 9 (+ B-2 ครอบข้อ 8 11 12)
// กลุ่ม: C ซอร์ส/ทะเบียน (action · i18n · ค่าตั้ง · งานลบ · ทางเข้า) · V VM + บริการ (ฐาน QC · ร้านชั่วคราว) · J งานลบตามกำหนด (รันจริง)
//   · B เซิร์ฟเวอร์จริง (--base http://127.0.0.1:3241): เดินเส้นนำเข้าการจองจากไฟล์จริงบนหน้าเว็บ · ไฟล์ใช้ไม่ได้ · ผู้อ่านอย่างเดียว · ยิง action ตรง
// 🔴 ร้านชั่วคราว slug `trips-t110d-*` (ลบใน finally + กวาดค้างตอนเริ่ม) · ไม่แตะร้าน seed · ไฟล์ทดสอบสร้างเอง (scratchpad/t1.10d/files)
// 🔴 ไฟล์ต้นฉบับที่เซิร์ฟเวอร์อัปโหลดจริง (ข้อ B) ⇒ ลบผ่าน deleteFileAsset ของแอปก่อนลบร้าน (ไม่ทิ้งไฟล์กำพร้า)
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-t1.10d.mts [--base http://127.0.0.1:3241]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import { execFileSync } from "node:child_process";
import * as zlib from "node:zlib";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-t1.10d";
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
const rid = (p: string) => `t110dqc${p}${hex(5)}`;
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
const SHOTS_ONLY = argOf("--shots-only");
if (BASE && !/^http:\/\/127\.0\.0\.1:\d+$/.test(BASE)) { console.error(`🔴 ${LABEL}: --base ต้องเป็น http://127.0.0.1:<port>`); process.exit(2); }
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");

// ═══════════════ ไฟล์ทดสอบ (เขียนเอง) ═══════════════
const enc = (s: string) => new Uint8Array(Buffer.from(s, "utf8"));
const csvField = (v: string) => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
const csvBytes = (rows: string[][]) => enc("﻿" + rows.map((r) => r.map(csvField).join(",")).join("\r\n") + "\r\n");
const crc32 = (b: Uint8Array): number => (zlib as Any).crc32(b) >>> 0;
function zipBytes(entries: { name: string; data: Uint8Array }[]): Uint8Array {
  const parts: Buffer[] = [], central: Buffer[] = [];
  let off = 0;
  for (const e of entries) {
    const nameB = Buffer.from(e.name, "utf8"), raw = Buffer.from(e.data), comp = zlib.deflateRawSync(raw), crc = crc32(raw);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(0, 10); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nameB.length, 26); lh.writeUInt16LE(0, 28);
    parts.push(lh, nameB, comp);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(0, 12); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nameB.length, 28);
    ch.writeUInt16LE(0, 30); ch.writeUInt16LE(0, 32); ch.writeUInt16LE(0, 34); ch.writeUInt16LE(0, 36); ch.writeUInt32LE(0, 38); ch.writeUInt32LE(off, 42);
    central.push(ch, nameB);
    off += lh.length + nameB.length + comp.length;
  }
  const cd = Buffer.concat(central), eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10); eocd.writeUInt32LE(cd.length, 12); eocd.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat([...parts, cd, eocd]));
}
const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const colRef = (i: number) => String.fromCharCode(65 + i);
/** XLSX ชีตเดียว · ข้อความ → sharedStrings · ตัวเลขล้วน → ตัวเลข */
function xlsxBytes(sheet: string, rows: string[][]): Uint8Array {
  const sst: string[] = [];
  const sIdx = (s: string) => { let i = sst.indexOf(s); if (i < 0) { sst.push(s); i = sst.length - 1; } return i; };
  const cell = (c: string, ref: string) => (c === "" ? "" : /^(0|[1-9]\d*)$/.test(c) ? `<c r="${ref}"><v>${c}</v></c>` : `<c r="${ref}" t="s"><v>${sIdx(c)}</v></c>`);
  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${rows.map((r, ri) => `<row r="${ri + 1}">${r.map((c, ci) => cell(c, `${colRef(ci)}${ri + 1}`)).join("")}</row>`).join("")}</sheetData></worksheet>`;
  return zipBytes([
    { name: "[Content_Types].xml", data: enc(`<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/></Types>`) },
    { name: "_rels/.rels", data: enc(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`) },
    { name: "xl/workbook.xml", data: enc(`<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xmlEsc(sheet)}" sheetId="1" r:id="rId1"/></sheets></workbook>`) },
    { name: "xl/_rels/workbook.xml.rels", data: enc(`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/></Relationships>`) },
    { name: "xl/worksheets/sheet1.xml", data: enc(sheetXml) },
    { name: "xl/sharedStrings.xml", data: enc(`<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sst.length}" uniqueCount="${sst.length}">${sst.map((s) => `<si><t xml:space="preserve">${xmlEsc(s)}</t></si>`).join("")}</sst>`) },
  ]);
}
const FILES = join(ROOT, "scratchpad", "t1.10d", "files");
mkdirSync(FILES, { recursive: true });

// ═══════════════ C: ซอร์ส/ทะเบียน ═══════════════
console.log(`\n===== ${LABEL} · ${new Date().toISOString()} =====\n── C: ซอร์ส/ทะเบียน ──`);
const M = "src/lib/modules/trips/";
const ACT = read(M + "import-actions.ts");
const PAGES = ["", "/new", "/[batchId]"].map((p) => `src/app/app/u/[unitSlug]/trips/import${p}/page.tsx`);
const COMP = ["ImportParts", "ImportHistory", "ImportUpload", "ImportBatch", "ImportUndo", "ImportEntry"].map((n) => `src/components/trips/import/${n}.tsx`);
await st("C-1", "server action ทุกตัว: \"use server\" · requireUnit → หน่วย TRIPS → assertCan trips.import → บริการ (unitId จาก slug) · ไฟล์จำกัดขนาดแข็งก่อนอ่านไบต์", () => {
  ok(/^"use server";/.test(ACT), "ไม่มี use server");
  const names = [...ACT.matchAll(/export async function (\w+)\(unitSlug: string/g)].map((m) => m[1]);
  eq(names, ["uploadTripImportAction", "previewTripImportAction", "applyTripImportAction", "undoTripImportAction"], "action");
  eq((ACT.match(/const g = await guard\(unitSlug\);\n\s+if \(isFail\(g\)\) return g;/g) ?? []).length, 4, "ทุก action ผ่าน guard");
  ok(/assertCan\(m, \{ module: "trips", action: "trips\.import", unitId: unit\.id \}\)/.test(ACT) && /unit\.type !== "TRIPS"/.test(ACT), "guard");
  ok(/file\.size > HARD_MAX_BYTES/.test(ACT) && ACT.indexOf("file.size > HARD_MAX_BYTES") < ACT.indexOf("file.arrayBuffer()"), "จำกัดขนาดก่อนอ่าน");
  ok(!/unitId:\s*i\.unitId|input\.unitId/.test(ACT), "รับ unitId จากผู้เรียก");
});
await st("C-2", "i18n ไทย+อังกฤษ trips.import คีย์ตรงกัน · ไทยไม่มีคำว่า \"ชุด\"/dry run/batch/mapping · ไม่มีชื่อโดเมนแพลตฟอร์มตายตัวในไฟล์ใหม่", () => {
  const th = R(JSON.parse(read("src/messages/th/trips.json")).import), en = R(JSON.parse(read("src/messages/en/trips.json")).import);
  const keys = (o: Rec, p = ""): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === "object" ? keys(v as Rec, `${p}${k}.`) : [`${p}${k}`])).sort();
  eq(keys(th), keys(en), "คีย์ th/en");
  ok(keys(th).length >= 150, `คีย์น้อย ${keys(th).length}`);
  const vals = (o: Rec): string[] => Object.values(o).flatMap((v) => (v && typeof v === "object" ? vals(v as Rec) : [String(v)]));
  eq(vals(th).filter((s) => /ชุด|dry ?run|batch|mapping/i.test(s)), [], "คำเทคนิคในไทย");
  const src = [...PAGES, ...COMP, M + "import-actions.ts", "src/app/app/u/[unitSlug]/trips/import/template/[kind]/route.ts", "src/app/app/u/[unitSlug]/trips/import/[batchId]/issues/route.ts"].map(read).join("\n");
  eq(src.match(/shark\.in\.th|https?:\/\/[a-z0-9.-]+\.(com|th|app|io)\b/gi) ?? [], [], "โดเมนตายตัว");
});
await st("C-3", "มติรอบ 7: ไม่มีการ์ดเอเจนซี่ (ซ่อน) · ทางเข้า 3 หน้า + รายการทำต่อเมื่อพร้อม · ค่าตั้งหมวด import (แสดง MB) · ไม่เพิ่มแท็บ · ไม่แตะ proxy", async () => {
  const comps = COMP.map(read).join("\n");
  ok(!/AGENTS|AGENT_RATES/.test(comps), "การ์ดเอเจนซี่ยังอยู่");
  for (const [p, k] of [["products", "PRODUCTS"], ["departures", "DEPARTURES"], ["bookings", "BOOKINGS"]]) ok(new RegExp(`canImportTripKind\\(ctx, \\{ unitId: unit\\.id, kind: "${k}" \\}\\)`).test(read(`src/app/app/u/[unitSlug]/trips/${p}/page.tsx`)), `ทางเข้า ${p} (ต่อชนิด · มติรอบ 8 ข้อ 6)`);
  const sh = (await import("@/components/trips/trips-shared")) as unknown as Rec;
  eq((sh.TRIPS_NAV_KEYS as string[]).length, 6, "แท็บ");
  ok(A(sh.TRIPS_SETTINGS_SECTIONS).some((s) => s.key === "import" && isDeepStrictEqual(s.groups, ["import"])), "หมวดค่าตั้ง import");
  ok(/"trips\.import\.maxFileBytes": "BYTES_MB"/.test(read(M + "screens.ts")), "MB");
  const oc = (await import("@/lib/modules/trips/onboarding-core")) as unknown as Rec;
  const todo = A((oc.setupTodoOf as AnyFn)({ hasProfile: false, unitPath: "/app/u/x", products: [], bookingEnabled: false, line: "NONE", lineHref: "/l", acceptedMembers: 1, hasReceiver: false, contactAny: false, msgAnyEnabled: false }));
  const imp = todo.find((x) => x.key === "import");
  eq([imp?.state, imp?.href], ["TODO", "/app/u/x/trips/import"], "รายการทำต่อเมื่อพร้อม");
});
await st("C-4", "งานลบตามกำหนด: ลงทะเบียนในงานรายชั่วโมง (/api/cron/hourly · best-effort) · ไม่อยู่ในตัวจัดคิวรายนาที (CR-5 ของ t1.10a) · ไฟล์นำเข้า 4 ไฟล์ไม่อ้าง minute-jobs", () => {
  const hr = stripComments(read("src/app/api/cron/hourly/route.ts"));
  ok(/runTripImportPurge\(new Date\(\), \{ deadline: Date\.now\(\) \+ 20_000 \}\)/.test(hr) && /try \{\s*const r = await \(await import\("@\/lib\/modules\/trips"\)\)\.runTripImportPurge/.test(hr), "ไม่ลงทะเบียนในงานรายชั่วโมง");
  ok(!/trips\.import|TripImport/i.test(read("src/lib/platform/minute-jobs.ts")), "อยู่ใน minute-jobs");
  eq(["import.ts", "import-core.ts", "import-fields.ts", "import-file.ts"].filter((f) => /minute-jobs/.test(read(M + f))), [], "ไฟล์นำเข้าอ้าง minute-jobs");
});
await st("C-5", "ข้อความต้นทาง (มติรอบ 7 ข้อ 3): REFUND_STATE ไม่มีสถานะดิบ/รหัสคำขอ · CUTOFF_PASSED ไม่มีคีย์ค่าตั้ง · อังกฤษของรหัสปลายทางไม่มีรหัสดิบ · EMPTY_FILE ครอบการจอง · ข้อความผู้ใช้ไม่มีคำว่า \"ชุด\"", async () => {
  const src = read(M + "import.ts");
  ok(!/สถานะ \$\{cur\?\.status|request \$\{cur\.id\}|คำขอคืนเงิน \$\{cur\.id\}/.test(src), "REFUND_STATE ดิบ");
  ok(!/perChannel|trips\.sell\.cutoff/.test(src.split("\n").find((l) => /^\s+CUTOFF_PASSED: \[/.test(l)) ?? "perChannel"), "CUTOFF ภาษาเทคนิค");
  ok(!/\$\{I\.SERVICE_ERROR\[1\]\} \(\$\{code\}\)/.test(src), "รหัสดิบในอังกฤษ");
  const F = (await import("@/lib/modules/trips/import-file")) as unknown as Rec;
  const e = R((F.parseTripImportFile as AnyFn)(enc("﻿a,b\r\n"), { maxRows: 10 }));
  ok(e.code === "EMPTY_FILE" && /การจอง/.test(String(e.reason)) && /bookings/.test(String(e.reasonEn)), fmt(e));
  const strs = [...stripComments(src).matchAll(/(["`])((?:(?!\1)[^\\\n]|\\.)*[ก-๙](?:(?!\1)[^\\\n]|\\.)*)\1/g)].map((m) => m[2]).filter((s) => /ชุด/.test(s));
  eq(strs, [], "ข้อความที่ยังมีคำว่า ชุด");
  // r2 (มติรอบ 8 ข้อ 13) ▸ อังกฤษไม่มีคำว่า batch · เหตุผลยกเลิกจากการย้อนไม่มีรหัสดิบ · purgeUnit มี orderBy · ลิงก์อนุมัติตรง · ไม่มีกิ่ง FORBIDDEN ที่ไม่มีวันเกิด
  const enStrs = [...stripComments(src).matchAll(/(["`])((?:(?!\1)[^\\\n]|\\.)*)\1/g)].map((m) => m[2]).filter((s) => /\bbatch\b/i.test(s) && /\s/.test(s) && !/[ก-๙]/.test(s));
  eq(enStrs, [], "ข้อความอังกฤษที่ยังมีคำว่า batch");
  ok(/const why = `ย้อนการนำเข้าไฟล์ "\$\{safeEcho\(b0\.fileName, 80\)\}"`/.test(src) && !/\$\{b0\.id\}/.test(src), "เหตุผลยกเลิกจากการย้อน");
  ok(/take: 500,/.test(src) && /orderBy: \[\{ committedAt: "asc" \}, \{ id: "asc" \}\]/.test(src), "purgeUnit orderBy");
  const comps = COMP.map(read).join("\n");
  ok(/href="\/app\/approvals"/.test(comps) && !/approvals\?r=/.test(comps), "ลิงก์คำขออนุมัติ");
  eq(PAGES.filter((p) => /TripsForbidden|"FORBIDDEN"/.test(read(p))), [], "กิ่ง FORBIDDEN ในหน้า");
});

// ═══════════════ V/J: ฐาน QC ═══════════════
console.log("\n── V: VM + บริการ (ร้านชั่วคราว) ──");
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await pool.query<T>(sql, p)).rows;
const SLUG = "trips-t110d-";
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
/** แทรกแถวดิบ (ช่องบังคับที่ไม่ได้ส่ง ⇒ ค่ากลาง) — แบบ qc-trips-t1.10c */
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
    if (t === "text" || t.startsWith("character")) { v[c.column_name] = `qc${hex(4)}`; continue; }
    v[c.column_name] = ["integer", "bigint", "numeric", "double precision", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? "2027-01-01 00:00:00" : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const keys = Object.keys(v);
  await q(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => v[k]));
  return String(v.id ?? "");
}
const tenantIds: string[] = [];
async function dropRemoteFiles(tids: string[]) {
  if (!tids.length) return;
  const fs = await q<{ id: string; tenantId: string }>(`SELECT id, "tenantId" FROM "FileAsset" WHERE "tenantId" = ANY($1::text[])`, [tids]);
  if (!fs.length) return;
  const S = (await import("@/lib/storage/service")) as unknown as Rec;
  for (const f of fs) await Promise.resolve((S.deleteFileAsset as AnyFn)({ tenantId: f.tenantId }, f.id)).catch(() => undefined);
}
async function cleanup() {
  const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
  const tids = [...new Set([...tenantIds, ...stale])];
  if (tids.length) {
    await dropRemoteFiles(tids);
    const tables = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
    let pending = tables;
    for (let i = 0; i < 10 && pending.length; i++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
    if (pending.length) console.log(`  ⚠️ ลบไม่หมด: ${pending.join(", ")}`);
    await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]);
  }
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE 'trips-t110d-%'`)).map((r) => r.id);
  if (us.length) { for (const t of ["Membership", "Session"]) await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]).catch(() => undefined); await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]); }
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let BR: any = null;
let exit = 1;
const HOUR = 3_600_000, DAY = 86_400_000;
try {
  await cleanup();
  const T = rid("t"), T2 = rid("t2");
  const U: Record<string, string> = {};
  const USR: Record<string, string> = {};
  for (const [t, n] of [[T, "a"], [T2, "b"]] as const) {
    await q(`INSERT INTO "Tenant" (id, name, slug, status, "updatedAt") VALUES ($1, $2, $3, 'ACTIVE', now())`, [t, `ทดสอบ T1.10d ${n}`, `${SLUG}${STAMP}-${n}`]);
    tenantIds.push(t);
  }
  const mkUnit = async (tenant: string, key: string) => {
    const id = rid(`u${key}`); U[key] = id;
    await q(`INSERT INTO "BusinessUnit" (id, "tenantId", type, status, name, slug, settings, "updatedAt") VALUES ($1, $2, 'TRIPS', 'ACTIVE', $3, $4, $5, now())`, [id, tenant, `ทัวร์ ${key}`, `${SLUG}${key}-${STAMP}`, JSON.stringify({ timezone: "Asia/Bangkok" })]);
    return id;
  };
  const mkUser = async (tenant: string, k: string, role: string, perms: Record<string, boolean>) => {
    const id = rid(`us${k}`); USR[k] = id;
    await q(`INSERT INTO "User" (id, email, name, "updatedAt") VALUES ($1, $2, $3, now())`, [id, `trips-t110d-${k}-${STAMP}@qc.invalid`, `มะลิ ${k}`]);
    await q(`INSERT INTO "Membership" (id, "userId", "tenantId", role, "unitAccess", permissions, "acceptedAt", "updatedAt") VALUES ($1, $2, $3, $4, '["*"]', $5, now(), now())`, [rid("mb"), id, tenant, role, JSON.stringify(perms)]);
  };
  for (const k of ["a", "v", "w", "j", "x", "y"]) await mkUnit(T, k);
  await mkUnit(T2, "o");
  await mkUser(T, "own", "OWNER", {});
  await mkUser(T, "ro", "STAFF", { "trips.import": true, "trips.booking.view": true });
  await mkUser(T, "vw", "STAFF", { "trips.booking.view": true, "trips.product.view": true });
  await mkUser(T, "nb", "STAFF", { "trips.import": true, "trips.product.view": true, "trips.product.edit": true, "trips.price.edit": true }); // r2: นำเข้าสินค้าได้ · ไม่มีสิทธิ์ดูการจอง
  await mkUser(T2, "own2", "OWNER", {});
  const SETI = (await import("@/lib/core/settings")) as unknown as Rec;
  for (const k of ["a", "v", "w", "j", "x", "y"]) { const r = R(await (SETI.applyTemplate as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: USR.own }, { tenantId: T }, { unitId: U[k], domain: "trips", templateKey: "DIVE_SHOP", overwrite: "KEEP_CUSTOM" })); ok(r.ok === true, `applyTemplate ${k} ${fmt(r)}`); }
  const ctx = (k: string, tenant = T) => ({ tenantId: tenant, actorUserId: USR[k]! });
  const TRI = (await import("@/lib/modules/trips")) as unknown as Rec;
  const fn = (n: string) => TRI[n] as AnyFn;
  /** สินค้า ACTIVE "เกาะราชา" ตัวเลือก "เต็มวัน" 480 นาที · ผู้ใหญ่ 350000 เด็ก 245000 สตางค์ */
  const mkProd = async (unitKey: string) => {
    const id = rid("p"), o = rid("o"), unitId = U[unitKey];
    await insertRow("TripProduct", { id, tenantId: T, unitId, slug: `raya-${unitKey}-${STAMP}`, productType: "TOUR", sourceKind: "OWN", status: "ACTIVE", title: JSON.stringify({ th: "เกาะราชา" }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, publishedAt: new Date("2026-01-01"), updatedAt: new Date() });
    await insertRow("TripOption", { id: o, tenantId: T, unitId, productId: id, name: JSON.stringify({ th: "เต็มวัน" }), durationMin: 480, sortOrder: 1, active: true, updatedAt: new Date() });
    for (const [i, code, amt] of [[0, "ADULT", 350000], [1, "CHILD", 245000], [2, "INFANT", 0]] as const) {
      const pt = await insertRow("TripPaxType", { id: rid("pt"), tenantId: T, unitId, productId: id, code, label: JSON.stringify({ th: code }), countsCapacity: code !== "INFANT", active: true, sortOrder: i, updatedAt: new Date() });
      await insertRow("TripPrice", { id: rid("pr"), tenantId: T, unitId, productId: id, optionId: null, paxTypeId: pt, cabinTypeId: null, seasonId: null, departureId: null, currency: "THB", amountMinor: amt, weekdayMask: null, priority: 0, updatedAt: new Date() });
    }
    return { id, o };
  };
  const today = new Date(Date.now() + 7 * HOUR).toISOString().slice(0, 10);
  const depYmd = new Date(Date.parse(`${today}T00:00:00Z`) + 40 * DAY).toISOString().slice(0, 10);
  const beDate = (ymd: string) => `${ymd.slice(8, 10)}/${ymd.slice(5, 7)}/${Number(ymd.slice(0, 4)) + 543}`;
  const mkDep = async (unitKey: string, p: { id: string; o: string }, cap: number) => {
    const r = R(await fn("createDeparture")(ctx("own"), { unitId: U[unitKey], productId: p.id, optionId: p.o, localDate: depYmd, departTimeMin: 510, capacity: cap }));
    ok(r.ok === true && r.id, `createDeparture ${fmt(r)}`);
    return String(r.id);
  };
  const H_B = ["ลูกค้า", "โทร", "ทัวร์", "แบบ", "วันเดินทาง", "เวลา", "ผู้ใหญ่", "เด็ก", "มัดจำ", "เลขที่จอง", "สถานะชำระ", "Passport No."];
  const bRows = (p: string) => [
    [`สมชาย ${p}`, `08${String(Date.now()).slice(-8)}`, "เกาะราชา", "เต็มวัน", beDate(depYmd), "08:30", "2", "1", "0", `${p}-001`, "ค้าง", "AA1234567"],
    [`Jane ${p}`, "", "เกาะราชา", "เต็มวัน", beDate(depYmd), "8.30", "2", "", "0", `${p}-002`, "ค้าง", ""],
    [`วิชัย ${p}`, "", "เกาะราชา", "เต็มวัน", beDate(depYmd), "0830", "2", "", "0", `${p}-003`, "ค้าง", ""],
    [`ต้น ${p}`, "", "เกาะราชา", "เต็มวัน", beDate(depYmd), "08:30", "1", "", "0", `${p}-001`, "ค้าง", ""],
    [`สุดา ${p}`, "", "เกาะราชา", "เต็มวัน", beDate(depYmd), "08:30", "1", "", "จ่ายแล้ว", `${p}-005`, "โอนแล้ว", ""],
  ];
  const pA = await mkProd("a");
  const depA = await mkDep("a", pA, 6);
  const pV = await mkProd("v");
  await mkDep("v", pV, 6);

  const flowPv = async (unitKey: string, data: Uint8Array, name: string, options: Rec = {}) => {
    const u = R(await fn("uploadTripImport")(ctx("own"), { unitId: U[unitKey], kind: "BOOKINGS", fileName: name, data }, { put: async () => undefined, del: async () => 200 }));
    ok(u.ok === true, `upload ${fmt(u)}`);
    const g = R(await fn("guessTripImport")(ctx("own"), { unitId: U[unitKey], batchId: u.batchId }));
    const p = R(await fn("previewTripImport")(ctx("own"), { unitId: U[unitKey], batchId: u.batchId, mapping: g.mapping, options: { dateFormat: "BE_DMY", onExisting: "SKIP", ...options } }));
    ok(p.ok === true, `preview ${fmt(p)}`);
    return { u, g, p, batchId: String(u.batchId) };
  };

  await st("V-1", "loadTripImportVM: ค่าตั้ง (ค่าเริ่ม) · สิทธิ์ต่อชนิด (เจ้าของครบ · trips.import อย่างเดียว ⇒ นำเข้า/ย้อนไม่ได้สักชนิด) · ไม่มี trips.import / ร้านอื่น ⇒ NOT_FOUND · canOpenTripImport ตรงกัน", async () => {
    const o = R(await fn("loadTripImportVM")(ctx("own"), { unitId: U.a })); ok(o.ok === true, fmt(o));
    const vm = R(o.vm);
    eq(vm.settings, { maxRows: 500, bookingsMaxRows: 200, maxFileBytes: 2_000_000, undoDays: 7, keepFileDays: 30, draftKeepDays: 7 }, "ค่าตั้ง");
    eq([R(vm.caps).kinds, R(vm.caps).undo, R(vm.caps).override, vm.timezone], [{ PRODUCTS: true, DEPARTURES: true, BOOKINGS: true }, { PRODUCTS: true, DEPARTURES: true, BOOKINGS: true }, true, "Asia/Bangkok"], "เจ้าของ");
    const r = R(R(await fn("loadTripImportVM")(ctx("ro"), { unitId: U.a })).vm);
    eq([R(r.caps).kinds, R(r.caps).undo], [{ PRODUCTS: false, DEPARTURES: false, BOOKINGS: false }, { PRODUCTS: false, DEPARTURES: false, BOOKINGS: false }], "trips.import อย่างเดียว");
    eq([R(await fn("loadTripImportVM")(ctx("vw"), { unitId: U.a })).code, R(await fn("loadTripImportVM")(ctx("own2", T2), { unitId: U.a })).code], ["NOT_FOUND", "NOT_FOUND"], "ไม่มีสิทธิ์/ร้านอื่น");
    const K = ((await import("@/lib/modules/trips/import")) as unknown as Rec).canImportTripKind as AnyFn;
    eq([await K(ctx("own"), { unitId: U.a, kind: "BOOKINGS" }), await K(ctx("ro"), { unitId: U.a, kind: "BOOKINGS" }), await K(ctx("own"), { unitId: U.a, kind: "AGENTS" }), await K(ctx("vw"), { unitId: U.a, kind: "PRODUCTS" })], [true, false, false, false], "สิทธิ์ของชนิด (action อัปโหลด)");
    eq([await fn("canOpenTripImport")(ctx("own"), { unitId: U.a }), await fn("canOpenTripImport")(ctx("ro"), { unitId: U.a }), await fn("canOpenTripImport")(ctx("vw"), { unitId: U.a }), await fn("canOpenTripImport")(ctx("own2", T2), { unitId: U.a })], [true, true, false, false], "ทางเข้า");
  });
  await st("V-2", "ไฟล์ตัวอย่างต่อชนิด: BOM · หัว = ป้ายไทยของทะเบียน · ไม่มีเซลล์ขึ้นต้นสูตร · อัปกลับเข้าระบบแล้วเดาคอลัมน์ครบช่องบังคับ · ชนิดไม่รู้จัก/ผู้ไม่มีสิทธิ์ ⇒ NOT_FOUND", async () => {
    const F = (await import("@/lib/modules/trips/import-fields")) as unknown as Rec;
    for (const kind of ["PRODUCTS", "DEPARTURES", "BOOKINGS"]) {
      const r = R(await fn("tripImportTemplateCsv")(ctx("own"), { unitId: U.w, kind })); ok(r.ok === true, `${kind} ${fmt(r)}`);
      const csv = String(r.csv); ok(csv.startsWith("﻿"), "BOM");
      const lines = csv.replace(/^﻿/, "").trim().split("\r\n");
      eq(lines.length, 3, `${kind} แถว`);
      const head = lines[0]!.split(",");
      ok(head.every((h) => A(R(F.TRIP_IMPORT_FIELDS)[kind]).some((f) => f.labelTh === h.replace(/^"|"$/g, ""))), `${kind} หัว ${head}`);
      ok(!lines.some((l) => l.split(",").some((c) => /^[=+\-@]/.test(c))), "สูตร");
      const u = R(await fn("uploadTripImport")(ctx("own"), { unitId: U.w, kind, fileName: `t-${kind}.csv`, data: enc(csv) }, { put: async () => undefined, del: async () => 200 }));
      ok(u.ok === true, `อัปกลับ ${fmt(u)}`);
      const g = R(await fn("guessTripImport")(ctx("own"), { unitId: U.w, batchId: u.batchId }));
      eq(g.unmatched, [], `${kind} ช่องบังคับที่เดาไม่ได้`);
    }
    eq([R(await fn("tripImportTemplateCsv")(ctx("own"), { unitId: U.w, kind: "AGENTS" })).code, R(await fn("tripImportTemplateCsv")(ctx("vw"), { unitId: U.w, kind: "BOOKINGS" })).code], ["NOT_FOUND", "NOT_FOUND"], "ปฏิเสธ");
  });
  let flowA: Awaited<ReturnType<typeof flowPv>> | null = null;
  await st("V-3", "ผลตรวจของจอ (มติรอบ 7 ข้อ 4): แถวมีจำนวนคน · ยอด (= ราคาระบบ) · ชื่อผู้จอง · NOT_ENOUGH_SEATS บอกจำนวนที่เหลือ · แฮชเท่าเดิมเมื่อตรวจซ้ำ (ส่วนอ่านไม่แตะแฮช)", async () => {
    flowA = await flowPv("a", xlsxBytes("ม.ค.", [H_B, ...bRows("BKA")]), "การจองเดิม.xlsx");
    const rows = A(flowA.p.rows);
    const r2 = rows.find((r) => r.rowNo === 1)!, r3 = rows.find((r) => r.rowNo === 3)!;
    eq([r2.pax, r2.gross, r2.booker, rows.find((r) => r.rowNo === 2)!.gross], [3, 2 * 350000 + 245000, "สมชาย BKA", 700000], "แถว 1/2");
    const seat = A(r3.issues).find((i) => i.code === "NOT_ENOUGH_SEATS");
    ok(seat && /เหลือ 1 ที่/.test(String(seat.reason)) && /1/.test(String(seat.reasonEn)), `ที่นั่ง ${fmt(r3.issues)}`);
    ok(A(flowA.p.batchIssues).some((i) => i.code === "MONEY_COLUMN_UNMAPPED"), "เตือนคอลัมน์เงิน");
    const again = R(await fn("previewTripImport")(ctx("own"), { unitId: U.a, batchId: flowA.batchId, mapping: flowA.g.mapping, options: { dateFormat: "BE_DMY", onExisting: "SKIP" } }));
    eq(again.previewHash, flowA.p.previewHash, "แฮชคงที่");
  });
  await st("V-4", "getTripImport ของร่าง: ตัวอย่าง (ปิดเบอร์ · คอลัมน์อ่อนไหวว่าง) · การเดา · ชีต · ชื่อ+บทบาทผู้ทำ · วันลบร่าง = สร้าง + 7 วัน · รายการไม่มี samples (ข้อมูลบุคคล)", async () => {
    ok(flowA, "ไม่มีชุด V-3");
    const v = R(await fn("getTripImport")(ctx("own"), { unitId: U.a, batchId: flowA!.batchId })); ok(v.ok === true, fmt(v));
    const s = v.samples as string[][];
    ok(Array.isArray(s) && s[0]![0] === "สมชาย BKA" && !s.flat().some((x) => /08\d{8}/.test(x)) && s[11]!.length === 0, `ตัวอย่าง ${fmt(s)}`);
    eq([R(v.proposal)["0"], (v.sheets as Rec[])[0]?.name, v.createdByName, v.createdByRole], ["bookerName", "ม.ค.", "มะลิ own", "OWNER"], "VM");
    eq(Date.parse(String(v.draftExpiresAt)) - Date.parse(String(v.createdAt)), 7 * DAY, "วันลบร่าง");
    const l = R(await fn("listTripImports")(ctx("own"), { unitId: U.a }));
    const it = A(l.items).find((x) => x.batchId === flowA!.batchId)!;
    eq(["samples" in it, "rows" in it, it.createdByName, it.skipped, it.kept, it.undone, it.halted], [false, false, "มะลิ own", 3, 0, 0, null], "รายการ (ร่าง: แถวต้องแก้ 3 แถวนับเป็นข้าม · จอแสดง – สำหรับร่าง)");
  });
  await st("V-5", "ตัวกั้น DEPENDENT_BATCH มีรหัสการนำเข้า + ชื่อไฟล์ · ข้อความบอกชื่อไฟล์ ไม่มีรหัสดิบ · ไม่มีคำว่า \"ชุด\"", async () => {
    const put = { put: async () => undefined, del: async () => 200 };
    const H_P = ["ชื่อทัวร์", "ตัวเลือก", "ระยะเวลา", "ผู้ใหญ่"];
    const up = R(await fn("uploadTripImport")(ctx("own"), { unitId: U.j, kind: "PRODUCTS", fileName: "สินค้า-ทดสอบ.csv", data: csvBytes([H_P, [`ทัวร์ใหม่ ${STAMP}`, "เต็มวัน", "8 ชม.", "1500"]]) }, put)); ok(up.ok === true, fmt(up));
    const gp = R(await fn("guessTripImport")(ctx("own"), { unitId: U.j, batchId: up.batchId }));
    const pp = R(await fn("previewTripImport")(ctx("own"), { unitId: U.j, batchId: up.batchId, mapping: gp.mapping, options: {} })); ok(pp.ok === true, fmt(pp));
    const ap = R(await fn("applyTripImport")(ctx("own"), { unitId: U.j, batchId: up.batchId, previewHash: pp.previewHash, idempotencyKey: `qc${hex(6)}` }, put)); eq(ap.status, "APPLIED", `สินค้า ${fmt(ap)}`);
    const H_D = ["สินค้า", "ตัวเลือก", "วันเดินทาง", "เวลา", "ที่นั่ง"];
    const ud = R(await fn("uploadTripImport")(ctx("own"), { unitId: U.j, kind: "DEPARTURES", fileName: "รอบ-ลูก.csv", data: csvBytes([H_D, [`ทัวร์ใหม่ ${STAMP}`, "เต็มวัน", beDate(depYmd), "09:00", "10"]]) }, put)); ok(ud.ok === true, fmt(ud));
    const gd = R(await fn("guessTripImport")(ctx("own"), { unitId: U.j, batchId: ud.batchId }));
    const pd = R(await fn("previewTripImport")(ctx("own"), { unitId: U.j, batchId: ud.batchId, mapping: gd.mapping, options: {} })); ok(pd.ok === true, fmt(pd));
    const ad = R(await fn("applyTripImport")(ctx("own"), { unitId: U.j, batchId: ud.batchId, previewHash: pd.previewHash, idempotencyKey: `qc${hex(6)}` }, put)); eq(ad.status, "APPLIED", `รอบ ${fmt(ad)}`);
    const u = R(await fn("undoTripImport")(ctx("own"), { unitId: U.j, batchId: up.batchId, reason: "ทดสอบตัวกั้น" }, put));
    const b = A(u.blockers).find((x) => x.code === "DEPENDENT_BATCH");
    ok(u.code === "UNDO_BLOCKED" && b, `ตัวกั้น ${fmt(u)}`);
    eq([b!.batchId, b!.fileName, String(b!.reason).includes(String(ud.batchId)), /รอบ-ลูก\.csv/.test(String(b!.reason)), /ชุด/.test(String(b!.reason) + String(u.reason))], [ud.batchId, "รอบ-ลูก.csv", false, true, false], "ตัวกั้น");
  });

  // ═══ r2 (มติรอบ 8) ═══
  const putS = { put: async () => undefined, del: async () => 200 };
  const setRaw = async (tenant: string, key: string, scopeId: string, value: unknown) => {
    await pool.query(`DELETE FROM "SettingValue" WHERE "tenantId" = $1 AND key = $2 AND scope = 'UNIT' AND "scopeId" = $3`, [tenant, key, scopeId]);
    await insertRow("SettingValue", { id: rid("sv"), tenantId: tenant, key, scope: "UNIT", scopeId, value: JSON.stringify(value), effectiveFrom: new Date("1970-01-01T00:00:00Z"), updatedAt: new Date() });
  };
  const pY = await mkProd("y");
  await mkProd("x");
  await st("V-6", "มติรอบ 8 ข้อ 1: getTripImport ของการนำเข้าการจอง · ผู้ไม่มี trips.booking.view ⇒ ตัดชื่อผู้จอง/ยอด/รหัสการจอง/รายการ/เหตุ/ตัวอย่างที่เซิร์ฟเวอร์ (เหลือเลขแถว+สถานะ · personalHidden) · ผู้มีสิทธิ์ดูการจองยังเห็น (ตัวควบคุม)", async () => {
    ok(flowA, "ไม่มีชุด V-3");
    const hid = R(await fn("getTripImport")(ctx("nb"), { unitId: U.a, batchId: flowA!.batchId })); ok(hid.ok === true, fmt(hid));
    const rows = A(hid.rows);
    eq([hid.personalHidden, "samples" in hid, rows.length, rows.every((r) => r.booker === null && r.gross === null && r.pax === null && r.refCode === null && r.refId === null && r.label === "" && A(r.issues).length === 0 && typeof r.rowNo === "number" && typeof r.status === "string")], [true, false, 5, true], "ตัดที่เซิร์ฟเวอร์");
    ok(!/BKA|สมชาย|เกาะราชา/.test(JSON.stringify(hid)), `ข้อมูลจากไฟล์หลุด ${fmt(hid).slice(0, 200)}`);
    const ro = R(await fn("getTripImport")(ctx("ro"), { unitId: U.a, batchId: flowA!.batchId }));
    ok(ro.ok === true && ro.personalHidden === undefined && A(ro.rows).some((r) => r.booker === "สมชาย BKA") && Array.isArray(ro.samples), `ตัวควบคุม ${fmt(ro).slice(0, 200)}`);
    const pr = R(await fn("uploadTripImport")(ctx("nb"), { unitId: U.a, kind: "PRODUCTS", fileName: "nb-สินค้า.csv", data: csvBytes([["ชื่อทัวร์", "ตัวเลือก", "ระยะเวลา", "ผู้ใหญ่"], [`ทัวร์ nb ${STAMP}`, "เต็มวัน", "8 ชม.", "1500"]]) }, putS));
    const pv = R(await fn("getTripImport")(ctx("nb"), { unitId: U.a, batchId: pr.batchId }));
    ok(pv.ok === true && pv.personalHidden === undefined && Array.isArray(pv.samples), "การนำเข้าสินค้าไม่ถูกตัด");
  });
  await st("V-7", "มติรอบ 8 ข้อ 2: ตัวอย่างค่าขั้นจับคู่ปิดบังอีเมลเสมอ (s•••@example.com · อีเมลกลางข้อความ) · วันที่จริงแสดงตามจริง · '12-34-5678' / '2027-02-30' (ไม่ใช่วันที่จริง) ถูกปิด · เบอร์ปิดตามเดิม · ตัวปิดบังของหอไม่เปลี่ยน", async () => {
    const H = ["ชื่อผู้จอง", "อีเมล", "วันเดินทาง", "รหัส"];
    const data = csvBytes([H, ["สมชาย", "somchai@example.com", "2027-01-16", "12-34-5678"], ["Jane", "Jane.Doe@mail.co.th", "16/01/2570", "0812345678"], ["x", "ติดต่อ a@b.co หรือโทร", "2027-02-30", ""]]);
    const u = R(await fn("uploadTripImport")(ctx("own"), { unitId: U.y, kind: "BOOKINGS", fileName: `อีเมล-${STAMP}.csv`, data }, putS)); ok(u.ok === true, fmt(u));
    const sm = u.samples as string[][];
    eq(sm[1], ["s•••@example.com", "J•••@mail.co.th", "ติดต่อ a•••@b.co หรือโทร"], "อีเมล");
    eq(sm[2]!.slice(0, 2), ["2027-01-16", "16/01/2570"], "วันที่จริง");
    ok(sm[2]![2] !== "2027-02-30" && sm[3]![0] !== "12-34-5678" && sm[3]![1] === "081-xxx-5678", `ไม่ใช่วันที่จริง/เบอร์ ${fmt(sm)}`);
    const g = R(await fn("getTripImport")(ctx("own"), { unitId: U.y, batchId: u.batchId }));
    eq((g.samples as string[][])[1], sm[1], "getTripImport ปิดเหมือนกัน");
    ok(!JSON.stringify(g).includes("somchai@") && !JSON.stringify(g).includes("Jane.Doe@"), "อีเมลเต็มหลุด");
    const D = (await import("@/lib/modules/dorm/import-parse")) as unknown as Rec;
    eq([(D.maskPersonal as AnyFn)("somchai@example.com"), (D.safeEcho as AnyFn)("somchai@example.com")], ["somchai@example.com", "somchai@example.com"], "ตัวปิดบังของหอคงพฤติกรรมเดิม");
  });
  await st("V-8", "มติรอบ 8 ข้อ 10: วันที่ serial ของ Excel อ่านได้ทุกรูปวันที่ (พ.ศ./ค.ศ./ISO) · ISO ยังไม่รับ 16/01/2027 · ตรวจแห้งรอบจาก .xlsx (serial เป็นตัวเลข) รูป ISO ⇒ ไม่มี DATE_INVALID", async () => {
    const F = (await import("@/lib/modules/trips/import-file")) as unknown as Rec;
    const serial = String(Math.round((Date.parse(`${depYmd}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / DAY));
    eq(["BE_DMY", "CE_DMY", "ISO"].map((f) => (F.parseTripDate as AnyFn)(serial, f)), [depYmd, depYmd, depYmd], `serial ${serial}`);
    eq([(F.parseTripDate as AnyFn)(depYmd, "ISO"), (F.parseTripDate as AnyFn)("16/01/2027", "ISO")], [depYmd, null], "ISO เดิม");
    const u = R(await fn("uploadTripImport")(ctx("own"), { unitId: U.y, kind: "DEPARTURES", fileName: `serial-${STAMP}.xlsx`, data: xlsxBytes("รอบ", [["สินค้า", "ตัวเลือก", "วันเดินทาง", "เวลา", "ที่นั่ง"], ["เกาะราชา", "เต็มวัน", serial, "07:00", "10"]]) }, putS)); ok(u.ok === true, fmt(u));
    const g = R(await fn("guessTripImport")(ctx("own"), { unitId: U.y, batchId: u.batchId }));
    const pv = R(await fn("previewTripImport")(ctx("own"), { unitId: U.y, batchId: u.batchId, mapping: g.mapping, options: { dateFormat: "ISO" } })); ok(pv.ok === true, fmt(pv));
    const r1 = A(pv.rows)[0]!;
    eq([r1.action, A(r1.issues).map((i) => i.code).filter((c) => /DATE/.test(String(c)))], ["CREATE", []], `แถว ${fmt(r1)}`);
    void pY;
  });
  await st("V-9", "มติรอบ 8 ข้อ 13: ไฟล์ข้อความที่ตั้งชื่อ .xlsx ⇒ UNSUPPORTED_FORMAT (อ่านไฟล์ชนิดนี้ไม่ได้) ไม่ใช่ EMPTY_FILE · ไบต์เดียวกันชื่อ .csv ⇒ EMPTY_FILE (ตัวควบคุม) · CSV มีข้อมูลที่ตั้งชื่อ .xlsx ยังรับ (FU-1 เดิม)", async () => {
    const txt = enc("hello this is not a spreadsheet\n");
    const a = R(await fn("uploadTripImport")(ctx("own"), { unitId: U.y, kind: "PRODUCTS", fileName: "ข้อความ.xlsx", data: txt }, putS));
    const b = R(await fn("uploadTripImport")(ctx("own"), { unitId: U.y, kind: "PRODUCTS", fileName: "ข้อความ.csv", data: txt }, putS));
    eq([a.code, b.code], ["UNSUPPORTED_FORMAT", "EMPTY_FILE"], "รหัส");
    ok(/อ่านไฟล์ชนิดนี้ไม่ได้/.test(String(a.reason)), String(a.reason));
    const c = R(await fn("uploadTripImport")(ctx("own"), { unitId: U.y, kind: "PRODUCTS", fileName: "csv-จริง.xlsx", data: csvBytes([["ชื่อทัวร์", "ตัวเลือก", "ระยะเวลา", "ผู้ใหญ่"], [`v9 ${STAMP}`, "เต็มวัน", "8 ชม.", "1000"]]) }, putS));
    eq([c.ok, c.format], [true, "CSV"], "CSV ชื่อ .xlsx");
  });

  console.log("\n── J: งานลบตามกำหนด (รันจริง) ──");
  await st("J-1", "runTripImportPurge: ลบไฟล์+ข้อมูลจากไฟล์ของการนำเข้าที่พ้นกำหนด · ลบร่างค้าง > 7 วัน · ไม่แตะของที่ยังไม่ถึงกำหนด · ไม่แตะร้านอื่น (tenantIds) · ไฟล์ที่ลบผ่านตัวลบของงาน", async () => {
    const mk = async (tenant: string, unitId: string, status: string, ago: number, parsed = true) => {
      const id = rid("b");
      await insertRow("TripImportBatch", { id, tenantId: tenant, unitId, kind: "BOOKINGS", status, fileHash: hex(16), fileName: "x.csv", format: "CSV", rowCount: 1, columnCount: 1, parsed: parsed ? JSON.stringify({ headers: ["ชื่อ"], rows: [["สมชาย"]] }) : null, mapping: "{}", createdRefs: "[]", createdAt: new Date(Date.now() - ago), committedAt: status === "DRAFT" ? null : new Date(Date.now() - ago), updatedAt: new Date() });
      return id;
    };
    const unitO = U.o;
    const oldApplied = await mk(T, U.j, "APPLIED", 40 * DAY), freshApplied = await mk(T, U.j, "APPLIED", 2 * DAY), oldDraft = await mk(T, U.j, "DRAFT", 8 * DAY), freshDraft = await mk(T, U.j, "DRAFT", 1 * DAY);
    const otherOld = await mk(T2, unitO, "APPLIED", 40 * DAY);
    const dels: string[] = [];
    const job = (await import("@/lib/modules/trips/jobs")) as unknown as Rec;
    const r = R(await (job.runTripImportPurge as AnyFn)(new Date(), { tenantIds: [T], storage: { del: async (p: string) => { dels.push(p); return 200; } } }));
    ok(Number(r.purged) >= 1 && Number(r.draftsDeleted) >= 1 && A(r.failed).length === 0, `ผลงาน ${fmt(r)}`);
    const st0 = async (id: string) => (await q<Rec>(`SELECT status, "parsedPurgedAt", parsed FROM "TripImportBatch" WHERE id = $1`, [id]))[0] ?? null;
    const [a, f, d, fd, o] = [await st0(oldApplied), await st0(freshApplied), await st0(oldDraft), await st0(freshDraft), await st0(otherOld)];
    eq([!!a?.parsedPurgedAt && a?.parsed === null, !!f?.parsedPurgedAt, d, !!fd, !!o?.parsedPurgedAt, o?.parsed !== null], [true, false, null, true, false, true], "ผล (เก่า ลบ · ใหม่ คง · ร่างเก่า หาย · ร่างใหม่ คง · ร้านอื่น คง)");
    const r2 = R(await (job.runTripImportPurge as AnyFn)(new Date(), { tenantIds: [T2] }));
    ok(r2.purged === 1 && !!(await st0(otherOld))?.parsedPurgedAt, `ร้านอื่นเมื่อถึงรอบของร้านนั้น ${fmt(r2)}`);
  });

  await st("J-2", "มติรอบ 8 ข้อ 3: การนำเข้าค้าง APPLYING ที่ claim หมดอายุ + เงียบเกิน max(undoDays, keepFileDays) ⇒ งานลบไฟล์+parsed · status/claimToken/version/แถวไม่เปลี่ยน · logOps 1 ครั้ง (รันซ้ำไม่ซ้ำ) · claim ยังไม่หมด/ยังไม่ถึงกำหนด ⇒ คง · ทำต่อ ⇒ FILE_PURGED อ่านได้ · ย้อนรอบที่สร้างแล้วได้ตามแผนเดิม", async () => {
    const ud = R(await fn("uploadTripImport")(ctx("own"), { unitId: U.y, kind: "DEPARTURES", fileName: `ค้าง-${STAMP}.csv`, data: csvBytes([["สินค้า", "ตัวเลือก", "วันเดินทาง", "เวลา", "ที่นั่ง"], ["เกาะราชา", "เต็มวัน", beDate(depYmd), "10:00", "10"]]) }, putS)); ok(ud.ok === true, fmt(ud));
    const gd = R(await fn("guessTripImport")(ctx("own"), { unitId: U.y, batchId: ud.batchId }));
    const pd = R(await fn("previewTripImport")(ctx("own"), { unitId: U.y, batchId: ud.batchId, mapping: gd.mapping, options: {} })); ok(pd.ok === true, fmt(pd));
    const ad = R(await fn("applyTripImport")(ctx("own"), { unitId: U.y, batchId: ud.batchId, previewHash: pd.previewHash, idempotencyKey: `qc${hex(6)}` }, putS)); eq(ad.status, "APPLIED", fmt(ad));
    const sid = String(ud.batchId);
    await q(`UPDATE "TripImportBatch" SET status = 'APPLYING', "committedAt" = NULL, "claimToken" = 'idle-qcj2', "claimUntil" = now() - interval '1 hour', "updatedAt" = now() - interval '40 days' WHERE id = $1`, [sid]);
    const mk = async (unitId: string, claimUntil: Date, idleDays: number) => insertRow("TripImportBatch", { id: rid("b"), tenantId: T, unitId, kind: "BOOKINGS", status: "APPLYING", fileHash: hex(16), fileName: "x.csv", format: "CSV", rowCount: 1, columnCount: 1, parsed: JSON.stringify({ headers: ["ชื่อ"], rows: [["สมชาย"]] }), mapping: "{}", createdRefs: "[]", claimToken: `qc${hex(4)}`, claimUntil, createdAt: new Date(Date.now() - 50 * DAY), updatedAt: new Date(Date.now() - idleDays * DAY) });
    // ดัชนี UNIQUE "หนึ่งงานที่กำลังทำต่อหน่วย" ⇒ ตัวควบคุมอยู่คนละหน่วย
    const alive = await mk(U.j, new Date(Date.now() + HOUR), 40), recent = await mk(U.w, new Date(Date.now() - HOUR), 2);
    const snap = async (id: string) => (await q<Rec>(`SELECT status, version, "claimToken", "fileId", "parsedPurgedAt", parsed IS NULL AS gone FROM "TripImportBatch" WHERE id = $1`, [id]))[0]!;
    const b0 = await snap(sid);
    const rows0 = await q<Rec>(`SELECT "rowNo", status, "refId" FROM "TripImportRow" WHERE "batchId" = $1 ORDER BY "rowNo"`, [sid]);
    const job = (await import("@/lib/modules/trips/jobs")) as unknown as Rec;
    const del = async () => 200;
    R(await (job.runTripImportPurge as AnyFn)(new Date(), { tenantIds: [T], storage: { del } }));
    const b1 = await snap(sid);
    eq([b1.status, b1.version, b1.claimToken, b1.fileId, !!b1.parsedPurgedAt, b1.gone, b0.fileId !== null], ["APPLYING", b0.version, "idle-qcj2", null, true, true, true], "การนำเข้าค้างถูกล้าง (status/claim/version คง)");
    eq(await q<Rec>(`SELECT "rowNo", status, "refId" FROM "TripImportRow" WHERE "batchId" = $1 ORDER BY "rowNo"`, [sid]), rows0, "แถว/แผนย้อนไม่เปลี่ยน");
    eq([(await snap(alive)).gone, (await snap(recent)).gone], [false, false], "claim ยังไม่หมด / ยังไม่ถึงกำหนด ⇒ คง");
    R(await (job.runTripImportPurge as AnyFn)(new Date(), { tenantIds: [T], storage: { del } }));
    const logs = await q<Rec>(`SELECT level, detail FROM "OpsEvent" WHERE source = 'trips.importPurge' AND "tenantId" = $1 AND detail LIKE $2`, [T, `%${sid}%`]);
    eq(logs.length, 1, "logOps 1 ครั้งต่อรายการ");
    const ap = R(await fn("applyTripImport")(ctx("own"), { unitId: U.y, batchId: sid, previewHash: String(pd.previewHash), idempotencyKey: `qc${hex(6)}` }, putS));
    eq([ap.ok, ap.code, /ลบตามกำหนด/.test(String(ap.reason)), String(ap.reasonEn).length > 10], [false, "FILE_PURGED", true, true], `ทำต่อ ${fmt(ap)}`);
    const un = R(await fn("undoTripImport")(ctx("own"), { unitId: U.y, batchId: sid, reason: "ค้างนานเกิน ทดสอบ" }, putS));
    eq([un.ok, un.status], [true, "UNDONE"], `ย้อน ${fmt(un)}`);
    eq((await q<Rec>(`SELECT status FROM "TripDeparture" WHERE id = $1`, [rows0[0]!.refId]))[0]?.status, "CANCELLED", "รอบที่สร้างแล้วถูกยกเลิกตามแผนเดิม");
  });

  // ═══ B: เซิร์ฟเวอร์จริง ═══
  console.log("\n── B: เซิร์ฟเวอร์จริง (--base) ──");
  const skipNoBase = () => { if (!BASE) throw new SkipErr("ไม่มี --base"); };
  const sess = async (k: string, tenant = T, locale = "th") => {
    const token = `t110dqc${randomBytes(24).toString("base64url")}`;
    await q(`INSERT INTO "Session" (id, "userId", "tokenHash", "userAgent", "idleExpiresAt", "expiresAt") VALUES ($1, $2, $3, 't110dqc', now() + interval '2 hours', now() + interval '2 hours')`, [rid("se"), USR[k], createHash("sha256").update(token).digest("hex")]);
    return `shark_session=${token}; shark_tenant=${tenant}; LOCALE=${locale}`;
  };
  const slugOf = (k: string) => `${SLUG}${k}-${STAMP}`;
  const page = (k: string, rest = "") => `/app/u/${slugOf(k)}/trips/import${rest}`;
  const get = async (path: string, cookie: string) => { const t0 = Date.now(); const r = await fetch(`${BASE}${path}`, { headers: { cookie }, redirect: "manual" }); return { s: r.status, b: await r.text(), ms: Date.now() - t0 }; };
  const browser = async () => (BR ??= await ((await import("/root/dive3d/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js" as string)) as { default: { launch(o: object): Promise<unknown> } }).default.launch({ executablePath: "/usr/bin/chromium-browser", headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", `--user-data-dir=/tmp/chr-t110d-qcb-${process.pid}`] }));
  const tid = (k: string) => `[data-testid="${k}"]`;
  const openAs = async (k: string, path: string, width = 1440) => {
    const b = await browser(); const c = await b.createBrowserContext(); const p = await c.newPage();
    await p.setViewport({ width, height: 1000 });
    const ck = (await sess(k)).split("; ").map((kv: string) => { const [name, ...v] = kv.split("="); return { name, value: v.join("="), domain: "127.0.0.1", path: "/" }; });
    await p.setCookie(...ck);
    await p.goto(`${BASE}${path}`, { waitUntil: "networkidle2", timeout: 120_000 });
    return { p, close: () => c.close() };
  };
  const waitFor = async (p: Any, sel: string, ms = 60_000) => { await p.waitForSelector(sel, { timeout: ms }); };
  const waitText = async (p: Any, sel: string, re: RegExp, ms = 60_000) => {
    const t0 = Date.now(); let last = "";
    while (Date.now() - t0 < ms) { last = await p.evaluate((s: string) => document.querySelector(s)?.textContent ?? "", sel); if (re.test(last)) return last; await sleep(300); }
    throw new AssertFail(`รอ ${sel} ${re} ได้ "${last.slice(0, 160)}"`);
  };
  const batchesOf = async (unitKey: string) => q<Rec>(`SELECT id, status, "fileName" FROM "TripImportBatch" WHERE "unitId" = $1 ORDER BY "createdAt"`, [U[unitKey]]);

  await st("B-1", "หน้าจริง: เจ้าของ ⇒ /import 200 (ประวัติ) · /import/new 200 · ทางเข้าบนหน้าสินค้า/รอบ/การจอง (data-kind) · ผู้ไม่มี trips.import ⇒ /import 404 และไม่มีปุ่มทางเข้า · ผู้มีแค่ trips.import ⇒ ดูอย่างเดียว + /import/new 404 · คำขอแรกของหน้านำเข้า < 8 วิ", async () => {
    skipNoBase();
    const co = await sess("own"), cv = await sess("vw"), cr = await sess("ro");
    const first = await get(page("v"), co);
    console.log(`  ℹ️ คำขอแรกของ /import (หน่วยใหม่): ${first.ms} ms`);
    eq(first.s, 200, "สถานะ /import");
    ok(first.ms < 8000, `คำขอแรก ${first.ms} ms`);
    ok(/data-testid="trips-import"/.test(first.b) && /trips-import-empty/.test(first.b), "หน้าประวัติ (ว่าง)");
    eq((await get(page("v", "/new"), co)).s, 200, "/new");
    for (const [p, kind] of [["products", "PRODUCTS"], ["departures", "DEPARTURES"], ["bookings", "BOOKINGS"]]) {
      const h = await get(`/app/u/${slugOf("v")}/trips/${p}`, co);
      ok(new RegExp(`data-testid="trips-import-entry"[^>]*data-kind="${kind}"|data-kind="${kind}"[^>]*data-testid="trips-import-entry"`).test(h.b), `ทางเข้า ${p}`);
    }
    const nf = (r: { s: number; b: string }) => (r.s === 404 || /name="next-error" content="not-found"|NEXT_HTTP_ERROR_FALLBACK;404/.test(r.b)) && !/data-testid="trips-import(-upload)?"/.test(r.b);
    const [v1, v2] = [await get(page("v"), cv), await get(page("v", "/new"), cv)];
    eq([nf(v1), nf(v2)], [true, true], `ผู้ไม่มีสิทธิ์ ⇒ หน้าไม่พบ (สถานะ ${v1.s}/${v2.s})`);
    ok(!/trips-import-entry/.test((await get(`/app/u/${slugOf("v")}/trips/bookings`, cv)).b), "ปุ่มทางเข้าของผู้ไม่มีสิทธิ์");
    const ro = await get(page("v"), cr);
    ok(ro.s === 200 && /data-readonly="true"/.test(ro.b) && !/trips-import-new/.test(ro.b), "ดูอย่างเดียว");
    ok(nf(await get(page("v", "/new"), cr)), "ดูอย่างเดียว /new");
    ok(nf(await get(`/app/u/${slugOf("o")}/trips/import`, co)), "หน่วยของร้านอื่น");
  });
  await st("B-2", "เดินเส้นนำเข้าการจองจากไฟล์ .xlsx จริงบนหน้าเว็บ: อัปโหลด → จับคู่ (เดาให้ · Passport ล็อก) → ตรวจ (ป้ายเงิน/ข้อความเตือน/รายงาน · ต้องแก้ 3) → ข้าม 3 แถว + ติ๊กยืนยัน → ตรวจใหม่ → นำเข้า → เห็นการจองในรายการจองจริง → ย้อน 2 ขั้น → การจองยกเลิก + ที่นั่งคืน", async () => {
    skipNoBase();
    const file = join(FILES, `การจองเดิม-${STAMP}.xlsx`);
    writeFileSync(file, xlsxBytes("ม.ค.", [H_B, ...bRows("BKV")]));
    const { p, close } = await openAs("own", page("v", "/new?kind=BOOKINGS"));
    try {
      await waitFor(p, tid("trips-import-money-note"));
      ok(await p.$eval(tid("trips-import-kind-BOOKINGS"), (e: Element) => e.getAttribute("aria-pressed")) === "true", "ชนิดที่เลือกล่วงหน้า");
      eq(await p.$$eval('[data-testid^="trips-import-kind-"]', (es: Element[]) => es.map((e) => e.getAttribute("data-testid"))), ["trips-import-kind-PRODUCTS", "trips-import-kind-DEPARTURES", "trips-import-kind-BOOKINGS"], "การ์ด (เอเจนซี่ซ่อน)");
      const inp = await p.$(tid("trips-import-pick")); await inp.uploadFile(file);
      await waitFor(p, tid("trips-import-map-table"));
      eq(await p.$eval(tid("trips-import-map-0"), (e: HTMLSelectElement) => e.value), "bookerName", "เดาคอลัมน์");
      eq(await p.$eval(tid("trips-import-map-11"), (e: HTMLSelectElement) => [e.disabled, e.getAttribute("data-sensitive")].join()), "true,true", "Passport ล็อก");
      ok(!(await p.content()).includes("AA1234567"), "เลขพาสปอร์ตบนจอ");
      eq(await p.$eval(tid("trips-import-required"), (e: Element) => e.getAttribute("data-missing")), "0", "ช่องบังคับ");
      await p.click(tid("trips-import-check"));
      await waitFor(p, tid("trips-import-preview"), 90_000);
      for (const n of ["trips-import-money-note", "trips-import-reminder-note", "trips-import-report-note", "trips-import-batch-issue-MONEY_COLUMN_UNMAPPED"]) ok(await p.$(tid(n)), `ไม่มี ${n}`);
      eq(await p.$eval(tid("trips-import-summary"), (e: Element) => e.getAttribute("data-mustfix")), "3", "ต้องแก้");
      // r2 (มติรอบ 8 ข้อ 12) ▸ วันที่ในบรรทัดรายละเอียดตามภาษา ไม่ใช่ ISO
      const lbl = await p.$eval(`${tid("trips-import-prow")}[data-row="1"]`, (e: Element) => e.textContent ?? "");
      ok(!/\d{4}-\d{2}-\d{2}/.test(lbl) && /(อา|จ|อ|พ|พฤ|ศ|ส)\. \d{1,2} \S+ 25\d\d/.test(lbl), `วันที่ในรายละเอียด: ${lbl}`);
      ok(await p.$eval(tid("trips-import-apply"), (e: HTMLButtonElement) => e.disabled), "ปุ่มนำเข้าต้องปิด");
      for (const r of [3, 4, 5]) await p.click(`${tid("trips-import-skip-row")}[data-row="${r}"]`);
      await p.click(`${tid("trips-import-no-prior-payment")} input`);
      ok(await p.$eval(tid("trips-import-apply"), (e: HTMLButtonElement) => e.disabled), "ปุ่มนำเข้าต้องปิดจนกดตรวจใหม่");
      await p.click(tid("trips-import-recheck"));
      await waitText(p, tid("trips-import-summary"), /./);
      await p.waitForFunction((s: string) => { const e = document.querySelector(s) as HTMLButtonElement | null; return !!e && !e.disabled; }, { timeout: 90_000 }, tid("trips-import-apply"));
      eq(await p.$eval(tid("trips-import-summary"), (e: Element) => [e.getAttribute("data-mustfix"), e.getAttribute("data-skip")].join()), "0,3", "หลังข้าม");
      await p.click(tid("trips-import-apply"));
      await waitFor(p, tid("trips-import-result"), 120_000);
      const links = await p.$$eval(tid("trips-import-created-link"), (es: Element[]) => es.map((e) => e.textContent?.trim() ?? ""));
      eq(links.length, 2, "ลิงก์การจองที่สร้าง");
      const bks = await q<Rec>(`SELECT code, status, channel, "grossSatang", "paidSatang" FROM "TripBooking" WHERE "unitId" = $1 ORDER BY code`, [U.v]);
      eq(bks.map((b) => [b.status, b.channel, b.paidSatang]), [["CONFIRMED", "IMPORT", 0], ["CONFIRMED", "IMPORT", 0]], "การจองในฐาน");
      eq(links.sort(), bks.map((b) => String(b.code)).sort(), "รหัสการจองบนจอ");
      eq(Number((await q<Rec>(`SELECT sold FROM "TripDeparture" WHERE "unitId" = $1`, [U.v]))[0]!.sold), 5, "ที่นั่งขาย (3+2)");
      const resultUrl = p.url();
      const goto = await p.$eval(tid("trips-import-goto-bookings"), (e: Element) => (e as HTMLAnchorElement).href);
      ok(/\/trips\/bookings\?/.test(goto) && /ch=IMPORT/.test(goto), `ลิงก์ไปหน้าการจอง ${goto}`);
      await p.goto(goto, { waitUntil: "networkidle2", timeout: 120_000 });
      await waitFor(p, tid("trips-bk"));
      const t0 = Date.now(); let html = "";
      while (Date.now() - t0 < 30_000) { html = await p.content(); if (bks.every((b) => html.includes(String(b.code)))) break; await sleep(500); }
      ok(bks.every((b) => html.includes(String(b.code))), `การจองไม่อยู่ในรายการจองจริง (${goto})`);
      // r2 (มติรอบ 8 ข้อ 11) ▸ ตัวอ่านรายการการจองรองรับกรองช่องทาง IMPORT อยู่แล้ว ⇒ ตัวกรองคงค่า (ไม่ถูกทิ้ง)
      eq(await p.$eval('select[name="ch"]', (e: HTMLSelectElement) => e.value), "IMPORT", "ตัวกรองช่องทางบนหน้าการจอง");
      await p.goto(resultUrl, { waitUntil: "networkidle2", timeout: 120_000 });
      await waitFor(p, tid("trips-import-undo"));
      await p.click(tid("trips-import-undo"));
      await waitFor(p, tid("trips-import-undo-dialog"));
      await p.type(tid("trips-import-undo-reason"), "นำเข้าผิดไฟล์ ทดสอบ");
      await p.click(tid("trips-import-undo-confirm"));
      await waitFor(p, tid("trips-import-undo-confirm-n"));
      ok(await p.$eval(tid("trips-import-undo-confirm"), (e: HTMLButtonElement) => e.disabled), "ยืนยันขั้น 2 ต้องปิดก่อนพิมพ์");
      await p.type(tid("trips-import-undo-confirm-n"), "2");
      await p.click(tid("trips-import-undo-confirm"));
      await waitFor(p, tid("trips-import-undo-done"), 120_000);
      // r2 (มติรอบ 8 ข้อ 8) ▸ router.refresh ⇒ ผลด้านหลังเป็น "ย้อนแล้ว" แต่กล่องย้อน + ข้อความยืนยันยังอยู่ (key ไม่ผูกสถานะ)
      await waitFor(p, tid("trips-import-undone"), 60_000);
      await sleep(1500);
      ok((await p.$(tid("trips-import-undo-done"))) && (await p.$(tid("trips-import-undo-dialog"))), "ข้อความยืนยันการย้อนหายหลังรีเฟรช");
      const after = await q<Rec>(`SELECT status FROM "TripBooking" WHERE "unitId" = $1`, [U.v]);
      eq([after.map((b) => b.status), Number((await q<Rec>(`SELECT sold FROM "TripDeparture" WHERE "unitId" = $1`, [U.v]))[0]!.sold), (await batchesOf("v")).map((b) => b.status)], [["CANCELLED", "CANCELLED"], 0, ["UNDONE"]], "หลังย้อน");
      eq(Number((await q<Rec>(`SELECT count(*)::int AS n FROM "TripMoneyEvent" WHERE "tenantId" = $1`, [T]))[0]!.n), 0, "เหตุการณ์เงิน");
    } finally { await close(); }
  });
  await st("B-8", "มติรอบ 8 ข้อ 9: ประวัติของการนำเข้าที่ย้อนแล้วแสดง \"ย้อน n\" (ไม่ใช่ \"สร้าง 0\") — ไทย + อังกฤษ", async () => {
    skipNoBase();
    const bs = await batchesOf("v");
    const undone = bs.find((b) => b.status === "UNDONE");
    ok(undone, `ไม่มีการนำเข้าที่ย้อนแล้วจาก B-2 ${fmt(bs)}`);
    for (const [loc, re] of [["th", /ย้อน 2/], ["en", /Undone 2/]] as const) {
      const h = await get(page("v"), await sess("own", T, loc));
      const row = new RegExp(`data-batch-id="${undone!.id}"[\\s\\S]*?</tr>`).exec(h.b)?.[0] ?? "";
      ok(/data-testid="trips-import-undone-n"/.test(row) && re.test(row.replace(/<!-- -->/g, "")), `${loc}: ${row.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 300)}`);
    }
  });
  await st("B-3", "ไฟล์ใช้ไม่ได้บนหน้าเว็บ: PDF ตั้งชื่อ .xlsx ⇒ UNSUPPORTED_FORMAT · CSV มีแต่หัว ⇒ EMPTY_FILE (ข้อความครอบการจอง) · ไม่มีการนำเข้าใหม่ · ไฟล์เดิมซ้ำ ⇒ ป้ายไฟล์เดิม + เปิดรายการเดิม", async () => {
    skipNoBase();
    const pdf = join(FILES, `ปลอม-${STAMP}.xlsx`), empty = join(FILES, `ว่าง-${STAMP}.csv`);
    writeFileSync(pdf, Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"));
    writeFileSync(empty, csvBytes([H_B]));
    const n0 = (await batchesOf("v")).length;
    const { p, close } = await openAs("own", page("v", "/new?kind=BOOKINGS"));
    try {
      const up = async (f: string) => { const inp = await p.$(tid("trips-import-pick")); await inp.uploadFile(f); };
      await up(pdf);
      await waitFor(p, `${tid("trips-import-error")}[data-code="UNSUPPORTED_FORMAT"]`);
      await up(empty);
      await waitFor(p, `${tid("trips-import-error")}[data-code="EMPTY_FILE"]`);
      ok(/การจอง/.test(await p.$eval(tid("trips-import-error"), (e: Element) => e.textContent ?? "")), "ข้อความ EMPTY");
      eq((await batchesOf("v")).length, n0, "การนำเข้าใหม่");
      // ไฟล์เดิมของ B-2 (ย้อนแล้ว ⇒ เปิดเป็นร่างเดิม) — ไฟล์ที่นำเข้าแล้ว (ชุด J) ใช้ผ่าน API ไม่ได้บนจอ ⇒ ตรวจว่าไม่มีการนำเข้าใหม่
      const again = join(FILES, `การจองเดิม-${STAMP}.xlsx`);
      if (existsSync(again)) {
        await up(again);
        try { await p.waitForFunction(() => location.pathname.split("/").pop() !== "new", { timeout: 60_000 }); }
        catch { throw new AssertFail(`ไฟล์เดิมไม่เปิดรายการเดิม: ${await p.evaluate(() => document.querySelector('[data-testid="trips-import-error"],[data-testid="trips-import-duplicate"]')?.textContent ?? "(ไม่มีข้อความ)")}`); }
        eq((await batchesOf("v")).length, n0, "ไฟล์เดิมสร้างซ้ำ");
      }
    } finally { await close(); }
  });
  await st("B-4", "ยิง server action ตรงทาง HTTP: จับคำขออัปโหลด (multipart) และตรวจ จากหน้าเจ้าของ แล้วยิงซ้ำด้วยคุกกี้ผู้ไม่มี trips.import / ผู้มีแค่ trips.import ⇒ FORBIDDEN และไม่มีการนำเข้าใหม่ · ตัวควบคุม: คำขอเดียวกันของเจ้าของสร้างการนำเข้า 1 รายการ", async () => {
    skipNoBase();
    const { p, close } = await openAs("own", page("w", "/new?kind=BOOKINGS"));
    const caps: { id: string; body: string; headers: Record<string, string>; url: string }[] = [];
    try {
      p.on("request", (r: Any) => { const h = r.headers(); if (r.method() === "POST" && h["next-action"]) caps.push({ id: h["next-action"], body: "", headers: h, url: r.url(), r } as Any); });
      const f = join(FILES, `action-${STAMP}.csv`);
      writeFileSync(f, csvBytes([H_B, ...bRows("BKW").slice(0, 1)]));
      const inp = await p.$(tid("trips-import-pick")); await inp.uploadFile(f);
      await waitFor(p, tid("trips-import-map-table"));
      await p.click(tid("trips-import-check"));
      await waitFor(p, tid("trips-import-preview"), 90_000);
      for (const c of caps as Any[]) c.body = (await c.r.fetchPostData().catch(() => undefined)) ?? c.r.postData() ?? "";
    } finally { await close(); }
    ok(caps.length >= 2 && caps.every((c) => c.body), `จับคำขอไม่ได้ ${caps.length} ${caps.map((c) => c.body.length)}`);
    writeFileSync(join(FILES, "cap-upload.txt"), caps[0]!.body); writeFileSync(join(FILES, "cap-preview.txt"), caps[1]!.body);
    /** multipart ที่จับได้ไม่มีไบต์ของไฟล์ (Chromium ไม่ส่ง) ⇒ ประกอบใหม่ด้วยชื่อช่องเดิมทุกช่อง + ไฟล์ของชุดตรวจในช่องที่มี filename */
    const fileBytes = csvBytes([H_B, ...bRows("BKW").slice(0, 1)]);
    const bodyOf = (c: { body: string; headers: Record<string, string> }): { body: BodyInit; ct?: string } => {
      const m = /boundary=(.+)$/.exec(c.headers["content-type"] ?? "");
      if (!m) return { body: c.body, ct: c.headers["content-type"] ?? "text/plain;charset=UTF-8" };
      const fd = new FormData();
      for (const part of c.body.split(`--${m[1]}`)) {
        const h = /name="([^"]+)"(?:; filename="([^"]*)")?/.exec(part);
        if (!h) continue;
        const val = part.split("\r\n\r\n").slice(1).join("\r\n\r\n").replace(/\r\n$/, "");
        if (h[2] !== undefined) fd.append(h[1]!, new Blob([fileBytes], { type: "text/csv" }), h[2] || "f.csv");
        else fd.append(h[1]!, val);
      }
      return { body: fd };
    };
    const replay = async (c: { id: string; body: string; headers: Record<string, string>; url: string }, cookie: string) => {
      const b = bodyOf(c);
      const res = await fetch(c.url, { method: "POST", headers: { origin: BASE, "next-action": c.id, ...(b.ct ? { "content-type": b.ct } : {}), accept: "text/x-component", cookie }, body: b.body });
      return { s: res.status, t: await res.text() };
    };
    const n0 = (await batchesOf("w")).length;
    const out: string[] = [];
    for (const k of ["vw", "ro"]) for (const c of caps.slice(0, 2)) { const r = await replay(c, await sess(k)); if (!/FORBIDDEN/.test(r.t)) out.push(`${k} ${r.s} ${r.t.slice(0, 160)}`); }
    eq(out, [], "ผลที่ไม่ใช่ FORBIDDEN");
    eq((await batchesOf("w")).length, n0, "ไม่มีการนำเข้าใหม่");
    const good = await replay(caps[0]!, await sess("own"));
    ok(/"ok":true,"batchId"/.test(good.t) && (await batchesOf("w")).length === n0 + 1, `ตัวควบคุม (เจ้าของ) ${good.s} ${good.t.slice(0, 400)}`);
  });
  await st("B-5", "มติรอบ 8 ข้อ 5: ไฟล์ใหญ่เกินค่าตั้ง ⇒ เบราว์เซอร์ตรวจก่อนส่ง (2.4 MB ที่ค่าเริ่ม 2 MB · 11 MB ที่ตั้ง 10 MB) แสดง \"ไฟล์ใหญ่เกิน\" ไม่ยิงคำขอ · คำขอถูกตัด (เกินเพดานคำขอ) ⇒ \"ไฟล์ใหญ่เกิน\" ไม่ใช่ \"ลองอีกครั้ง\" · ตัวควบคุม: ไฟล์เล็กที่คำขอล้ม ⇒ ข้อความทั่วไป", async () => {
    skipNoBase();
    await setRaw(T, "trips.import.maxFileBytes", U.x, 10_000_000);
    const big = (n: number, name: string) => { const f = join(FILES, `${name}-${STAMP}.csv`); const head = "ชื่อทัวร์,ตัวเลือก,ระยะเวลา,ผู้ใหญ่\r\n"; const line = "ทัวร์ทดสอบขนาดไฟล์,เต็มวัน,8 ชม.,1500\r\n"; writeFileSync(f, head + line.repeat(Math.ceil(n / Buffer.byteLength(line)))); return f; };
    const f24 = big(2_400_000, "ใหญ่24"), f11 = big(11_000_000, "ใหญ่11"), f5 = big(5_000_000, "ใหญ่5"), f1 = big(1_000, "เล็ก");
    const n0 = [(await batchesOf("w")).length, (await batchesOf("x")).length];
    const run = async (unit: string, file: string, cut: boolean, body = "Request body exceeded 10MB") => {
      const { p, close } = await openAs("own", page(unit, "/new?kind=PRODUCTS"));
      let posts = 0;
      try {
        await p.setRequestInterception(true);
        p.on("request", (r: Any) => { if (r.method() === "POST" && r.headers()["next-action"]) { posts++; if (cut) return void r.respond({ status: 500, contentType: "text/plain", body }); } return void r.continue(); });
        const inp = await p.$(tid("trips-import-pick")); await inp.uploadFile(file);
        await waitFor(p, tid("trips-import-error"), 120_000);
        return { code: await p.$eval(tid("trips-import-error"), (e: Element) => e.getAttribute("data-code")), text: await p.$eval(tid("trips-import-error"), (e: Element) => e.textContent ?? ""), posts };
      } finally { await close(); }
    };
    const a = await run("w", f24, false), b = await run("x", f11, false), c = await run("x", f5, true), d = await run("x", f1, true, "Internal Server Error");
    eq([a.code, a.posts, /ใหญ่เกิน 2 MB/.test(a.text)], ["FILE_TOO_LARGE", 0, true], `2.4 MB ค่าเริ่ม ${a.text}`);
    eq([b.code, b.posts, /ใหญ่เกิน 10 MB/.test(b.text)], ["FILE_TOO_LARGE", 0, true], `11 MB ${b.text}`);
    eq([c.code, c.posts >= 1, /ใหญ่เกินที่ระบบรับส่งได้/.test(c.text), /ลองอีกครั้ง/.test(c.text)], ["FILE_TOO_LARGE", true, true, false], `5 MB ถูกตัด ${c.text}`);
    eq([d.code, d.posts >= 1, /ลองอีกครั้ง/.test(d.text)], ["UNAVAILABLE", true, true], `ตัวควบคุมไฟล์เล็ก ${d.text}`);
    eq([(await batchesOf("w")).length, (await batchesOf("x")).length], n0, "ไม่มีการนำเข้าใหม่");
  });
  await st("B-6", "มติรอบ 8 ข้อ 6: ปุ่มทางเข้าเฉพาะผู้นำเข้าชนิดนั้นได้ (trips.import + booking.view ไม่มีปุ่มบนหน้าการจอง · นำเข้าสินค้าได้ ⇒ มีปุ่มบนหน้าสินค้า) · ร่างที่ทำต่อไม่ได้: ไม่มี \"เลือกไฟล์อื่น\"/ปุ่มตรวจ/ข้อความ \"ขั้นต่อไประบบจะตรวจ\" · เจ้าของยังเห็น (ตัวควบคุม)", async () => {
    skipNoBase();
    ok(flowA, "ไม่มีชุด V-3");
    const [co, cr, cn] = [await sess("own"), await sess("ro"), await sess("nb")];
    const bk = await get(`/app/u/${slugOf("a")}/trips/bookings`, cr);
    ok(bk.s === 200 && /data-testid="trips-bk"/.test(bk.b) && !/trips-import-entry/.test(bk.b), `หน้าการจองของผู้ดูอย่างเดียว ${bk.s}`);
    ok(/data-testid="trips-import-entry"[^>]*data-kind="BOOKINGS"|data-kind="BOOKINGS"[^>]*data-testid="trips-import-entry"/.test((await get(`/app/u/${slugOf("a")}/trips/bookings`, co)).b), "ตัวควบคุม: เจ้าของมีปุ่ม");
    const pr = await get(`/app/u/${slugOf("a")}/trips/products`, cn);
    ok(/data-kind="PRODUCTS"/.test(pr.b) && /trips-import-entry/.test(pr.b), "ผู้นำเข้าสินค้าได้ ⇒ ปุ่มบนหน้าสินค้า");
    ok(!/trips-import-entry/.test((await get(`/app/u/${slugOf("a")}/trips/bookings`, cn)).b), "ผู้นำเข้าสินค้าได้ ⇒ ไม่มีปุ่มบนหน้าการจอง");
    // ข้อความบนจอตรวจจากข้อความที่มองเห็น (HTML ดิบมีชุดข้อความของแอปฝังอยู่)
    const seen = async (k: string) => {
      const { p, close } = await openAs(k, page("a", `/${flowA!.batchId}`));
      try {
        await waitFor(p, tid("trips-import-mapping"));
        return { text: await p.evaluate(() => document.body.innerText), other: !!(await p.$(tid("trips-import-other-file"))), check: !!(await p.$(tid("trips-import-check"))), ro: !!(await p.$(tid("trips-import-map-readonly"))) };
      } finally { await close(); }
    };
    const ro = await seen("ro");
    eq([ro.other, ro.check, ro.ro, /ขั้นต่อไประบบจะตรวจ|เลือกไฟล์อื่น/.test(ro.text)], [false, false, true, false], "ร่างของผู้อื่น (ทำต่อไม่ได้)");
    const own = await seen("own");
    eq([own.other, own.check, own.ro, /ขั้นต่อไประบบจะตรวจ/.test(own.text)], [true, true, false, true], "ตัวควบคุม: เจ้าของ");
  });
  await st("B-7", "มติรอบ 8 ข้อ 7: claim ยังไม่หมดอายุ ⇒ หน้า (โหลดใหม่/แท็บอื่น) แสดง \"กำลังนำเข้า\" อัปเดตเอง ไม่ใช่ขั้น 2/ทำต่อ · claim หมด ⇒ ทำต่อ · แท็บที่ได้ BUSY มีลิงก์ \"ดูผล/รีเฟรช\" แล้วแสดงผลเองเมื่ออีกฝั่งนำเข้าเสร็จ · เบราว์เซอร์ที่เพิ่งกดนำเข้า (ป้ายในเครื่อง) รีเฟรชระหว่างตรวจซ้ำ ⇒ \"กำลังนำเข้า\" (ป้ายหมดอายุ ⇒ ขั้น 2)", async () => {
    skipNoBase();
    const H_P = ["ชื่อทัวร์", "ตัวเลือก", "ระยะเวลา", "ผู้ใหญ่"];
    const draftP = async (name: string) => {
      const u = R(await fn("uploadTripImport")(ctx("own"), { unitId: U.x, kind: "PRODUCTS", fileName: `${name}.csv`, data: csvBytes([H_P, [`${name} ${STAMP}`, "เต็มวัน", "8 ชม.", "1500"]]) }, putS)); ok(u.ok === true, fmt(u));
      const g = R(await fn("guessTripImport")(ctx("own"), { unitId: U.x, batchId: u.batchId }));
      const pv = R(await fn("previewTripImport")(ctx("own"), { unitId: U.x, batchId: u.batchId, mapping: g.mapping, options: {} })); ok(pv.ok === true, fmt(pv));
      return String(u.batchId);
    };
    const co = await sess("own");
    // (ก) สถานะจากเซิร์ฟเวอร์
    const d1 = await draftP("ค้างclaim");
    await q(`UPDATE "TripImportBatch" SET status = 'APPLYING', "claimToken" = $2, "claimUntil" = now() + interval '2 minutes', "applyActorId" = $3, "applyKey" = 'qckeyb7xx' WHERE id = $1`, [d1, `qc${hex(8)}`, USR.own]);
    const live = await get(page("x", `/${d1}`), co);
    ok(/data-testid="trips-import-progress"[^>]*data-live="true"|data-live="true"[^>]*data-testid="trips-import-progress"/.test(live.b) && !/trips-import-continue|trips-import-mapping/.test(live.b), "claim มีชีวิต ⇒ กำลังนำเข้า");
    await q(`UPDATE "TripImportBatch" SET "claimUntil" = now() - interval '1 minute' WHERE id = $1`, [d1]);
    ok(/trips-import-continue/.test((await get(page("x", `/${d1}`), co)).b), "claim หมด ⇒ ทำต่อ");
    await q(`UPDATE "TripImportBatch" SET status = 'DRAFT', "claimToken" = NULL, "claimUntil" = NULL, "applyActorId" = NULL, "applyKey" = NULL WHERE id = $1`, [d1]);
    // (ข) แท็บที่แพ้การแข่ง (ถือล็อกของหน่วยไว้แทนอีกแท็บ)
    const d2 = await draftP("แข่ง");
    const lock = await pool.connect();
    const { p, close } = await openAs("own", page("x", `/${d2}`));
    try {
      await p.click(tid("trips-import-check"));
      await waitFor(p, tid("trips-import-preview"), 90_000);
      await p.waitForFunction((sel: string) => { const e = document.querySelector(sel) as HTMLButtonElement | null; return !!e && !e.disabled; }, { timeout: 60_000 }, tid("trips-import-apply"));
      // (หลังตรวจเสร็จ) ล็อกแบบธุรกรรม (ใช้ได้ทั้งต่อฐานตรงและผ่านตัวรวมการเชื่อมต่อ) — ถือไว้จนกว่าจะ COMMIT
      await lock.query("BEGIN");
      await lock.query(`SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, [`trips.import:${U.x}`]);
      await p.click(tid("trips-import-apply"));
      try { await waitFor(p, `${tid("trips-import-error")}[data-code="BUSY"]`, 60_000); }
      catch { throw new AssertFail(`ไม่ได้ BUSY: ${(await p.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 300)}`); }
      ok(await p.$(tid("trips-import-refresh")), "ไม่มีลิงก์ดูผล/รีเฟรช");
      await lock.query("COMMIT");
      const hash = String((await q<Rec>(`SELECT "previewHash" FROM "TripImportBatch" WHERE id = $1`, [d2]))[0]!.previewHash);
      const ap = R(await fn("applyTripImport")(ctx("own"), { unitId: U.x, batchId: d2, previewHash: hash, idempotencyKey: `qc${hex(6)}` }, putS)); eq(ap.status, "APPLIED", fmt(ap));
      await waitFor(p, tid("trips-import-result"), 45_000);
    } finally { await lock.query("ROLLBACK").catch(() => undefined); lock.release(); await close(); }
    // (ค) ป้ายในเครื่อง: เพิ่งกดนำเข้าแล้วรีเฟรช (ยังเป็นร่างบนเซิร์ฟเวอร์)
    const d3 = await draftP("รีเฟรช");
    const t2 = await openAs("own", page("x", `/${d3}`));
    try {
      await t2.p.evaluate((id: string) => window.localStorage.setItem(`trips-import-run:${id}`, String(Date.now())), d3);
      await t2.p.reload({ waitUntil: "networkidle2" });
      await waitFor(t2.p, tid("trips-import-running-elsewhere"), 30_000);
      ok(!(await t2.p.$(tid("trips-import-mapping"))), "ยังแสดงขั้น 2");
      await t2.p.evaluate((id: string) => window.localStorage.setItem(`trips-import-run:${id}`, String(Date.now() - 600_000)), d3);
      await t2.p.reload({ waitUntil: "networkidle2" });
      await waitFor(t2.p, tid("trips-import-mapping"), 30_000);
      ok(!(await t2.p.$(tid("trips-import-running-elsewhere"))), "ป้ายหมดอายุยังแสดงกำลังนำเข้า");
    } finally { await t2.close(); }
  });
  // ═══ --shots: ฟิกซ์เจอร์ของภาพคู่ MOCKUP | RENDER (ไม่ใช่ข้อตรวจ · ลบพร้อมร้านชั่วคราว) ═══
  if (SHOTS && BASE) {
    console.log("\n── shots: ฟิกซ์เจอร์ภาพคู่ ──");
    await mkUnit(T, "s"); await mkUnit(T, "e");
    await (SETI.applyTemplate as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: USR.own }, { tenantId: T }, { unitId: U.s, domain: "trips", templateKey: "DIVE_SHOP", overwrite: "KEEP_CUSTOM" });
    const pS = await mkProd("s");
    await mkDep("s", pS, 24);
    const put = { put: async () => undefined, del: async () => 200 };
    const flow = async (kind: string, name: string, data: Uint8Array, opts: Rec = {}, apply = true) => {
      const u = R(await fn("uploadTripImport")(ctx("own"), { unitId: U.s, kind, fileName: name, data }, put)); ok(u.ok === true, `shots upload ${name} ${fmt(u)}`);
      if (!apply) return String(u.batchId);
      const g = R(await fn("guessTripImport")(ctx("own"), { unitId: U.s, batchId: u.batchId }));
      const pv = R(await fn("previewTripImport")(ctx("own"), { unitId: U.s, batchId: u.batchId, mapping: g.mapping, options: { dateFormat: "BE_DMY", onExisting: "SKIP", ...opts } })); ok(pv.ok === true, `shots preview ${name} ${fmt(pv)}`);
      const a = R(await fn("applyTripImport")(ctx("own"), { unitId: U.s, batchId: u.batchId, previewHash: pv.previewHash, idempotencyKey: `qc${hex(6)}` }, put)); ok(a.status === "APPLIED", `shots apply ${name} ${fmt(a)}`);
      return String(u.batchId);
    };
    const H_P = ["ชื่อทัวร์", "ตัวเลือก", "ระยะเวลา", "ผู้ใหญ่", "เด็ก"];
    const tr = await flow("PRODUCTS", "ทดลอง.csv", csvBytes([H_P, [`สิมิลัน ${STAMP}`, "เต็มวัน", "8 ชม.", "2500", "1800"]]));
    R(await fn("undoTripImport")(ctx("own"), { unitId: U.s, batchId: tr, reason: "ราคาผิดทั้งไฟล์" }, put));
    await flow("DEPARTURES", "รอบ-ธค-มีค.csv", csvBytes([["สินค้า", "ตัวเลือก", "วันเดินทาง", "เวลา", "ที่นั่ง"], ...[1, 2, 3].map((d) => ["เกาะราชา", "เต็มวัน", beDate(new Date(Date.parse(`${depYmd}T00:00:00Z`) + d * DAY).toISOString().slice(0, 10)), "08:30", "24"])]));
    const H_S = ["ลูกค้า", "โทร", "ทัวร์", "แบบ", "วันเดินทาง", "เวลา", "ผู้ใหญ่", "เด็ก", "ราคารวม", "มัดจำ", "เลขที่จอง", "สถานะชำระ", "Passport No."];
    const row = (n: string, ph: string, a: string, c: string, ref: string, paid = "0") => [n, ph, "เกาะราชา", "เต็มวัน", beDate(depYmd), "08:30", a, c, "", paid, ref, "ค้าง", ""];
    const applied = await flow("BOOKINGS", "การจองเดิม-ม.ค.2570.xlsx", xlsxBytes("ม.ค.", [H_S, row("สมชาย ใจดี", "0812345678", "2", "1", "BK-0401"), row("Jane Doe", "+66 89 000 0000", "4", "", "BK-0402"), row("Lisa Park", "", "2", "2", "BK-0403")]), { noPriorPayment: true });
    const draft = await flow("BOOKINGS", "การจอง-ก.พ.2570.xlsx", xlsxBytes("ก.พ.", [H_S, row("วิชัย ทองดี", "0860004411", "3", "", "BK-0501"), row("กมล ศรีสุข", "", "2", "", "BK-0502", "5000"), row("สุดา พรมมา", "", "2", "", "BK-0503", "จ่ายแล้ว"), row("ต้น อินทร์แก้ว", "", "1", "", "BK-0501"), row("Mark Lee", "", "1", "", "BK-0505"), row("ปิยะ แสงทอง", "", "1", "", "BK-0402")]), {}, false);
    const draftEn = await flow("BOOKINGS", "bookings-en.xlsx", xlsxBytes("Sheet1", [["Tour", "Date", "Pickup", "Guest", "Pax", "Allergy"], ["Raya Island", "2027-01-16", "08:30", "Jane Doe", "2", "nuts"], ["Raya Island", "2027-01-16", "08:30", "Tom Ng", "4", ""]]), {}, false);
    const prodDraft = await flow("PRODUCTS", "สินค้าทั้งหมด.xlsx", xlsxBytes("สินค้า", [["ชื่อทัวร์", "ตัวเลือก", "ระยะเวลา", "ผู้ใหญ่", "เด็ก"], ["เกาะราชา", "เต็มวัน", "8 ชม.", "3500", "2450"], ["=HYPERLINK(\"x\")", "เต็มวัน", "8", "abc", ""], [`เกาะไม้ท่อน ${STAMP}`, "ครึ่งวัน", "4:00", "1500", ""]]), {}, false);
    // r2 ▸ ฉาก J: การนำเข้าสินค้าที่ claim ยังมีชีวิต (กำลังนำเข้า) · G2: ไฟล์ 2.4 MB (เกินค่าเริ่ม 2 MB)
    const running = await flow("PRODUCTS", "สินค้า-กำลังนำเข้า.csv", csvBytes([["ชื่อทัวร์", "ตัวเลือก", "ระยะเวลา", "ผู้ใหญ่"], [`ทัวร์ยาว ${STAMP}`, "เต็มวัน", "8 ชม.", "1500"], [`ทัวร์สั้น ${STAMP}`, "ครึ่งวัน", "4 ชม.", "900"]]), {}, false);
    {
      const g = R(await fn("guessTripImport")(ctx("own"), { unitId: U.s, batchId: running }));
      R(await fn("previewTripImport")(ctx("own"), { unitId: U.s, batchId: running, mapping: g.mapping, options: {} }));
      await q(`UPDATE "TripImportBatch" SET status = 'APPLYING', "claimToken" = $2, "claimUntil" = now() + interval '40 minutes', "applyActorId" = $3, "applyKey" = 'qcshotsrun' WHERE id = $1`, [running, `qc${hex(8)}`, USR.own]);
    }
    const bigF = join(FILES, "การจอง-ใหญ่.csv");
    writeFileSync(bigF, "ลูกค้า,ทัวร์\r\n" + "สมชาย,เกาะราชา\r\n".repeat(Math.ceil(2_400_000 / Buffer.byteLength("สมชาย,เกาะราชา\r\n"))));
    const pdf = join(FILES, "ข้อมูลลูกค้า.xlsx");
    writeFileSync(pdf, Buffer.from("%PDF-1.4\n%%EOF\n"));
    const cfg = { base: BASE, out: argOf("--shots-out") || "pairs", cookies: { th: await sess("own"), en: await sess("own", T, "en"), ro: await sess("ro") }, slug: { s: slugOf("s"), e: slugOf("e") }, ids: { draft, draftEn, applied, prodDraft, running }, files: { pdf, big: bigF }, ...(SHOTS_ONLY ? { only: SHOTS_ONLY.split(",") } : {}) };
    try { execFileSync(process.execPath, [join(ROOT, "scratchpad/t1.10d/shots.mjs"), JSON.stringify(cfg)], { stdio: "inherit", timeout: 40 * 60_000 }); } catch (e) { console.log(`  ⚠️ shots: ${errMsg(e)}`); }
  }
  exit = cks.every((c) => c.ok) ? 0 : 1;
} catch (e) {
  console.log(`  ❌ [FATAL] ${errMsg(e)} ${e instanceof Error ? String(e.stack).split("\n").slice(1, 4).join(" | ") : ""}`);
  cks.push({ id: "FATAL", ok: false });
  exit = 1;
} finally {
  if (BR) await BR.close().catch(() => undefined);
  try { await cleanup(); console.log("  🧹 ลบร้านชั่วคราว/ผู้ใช้/ไฟล์ที่ชุดนี้สร้างแล้ว"); } catch (e) { console.log(`  ⚠️ ลบข้อมูลชุดตรวจไม่สำเร็จ: ${errMsg(e)}`); exit = 1; }
  await pool.end().catch(() => undefined);
}
const pass = cks.filter((c) => c.ok && !c.skip).length, skipped = cks.filter((c) => c.skip).map((c) => c.id);
console.log(`\n===== สรุป ${LABEL}: ผ่าน ${pass}/${cks.length}${skipped.length ? ` · ข้าม ${skipped.length}` : ""} =====`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed: pass, failed: cks.filter((c) => !c.ok).map((c) => c.id), skipped, base: BASE || null })}`);
process.exit(exit);
