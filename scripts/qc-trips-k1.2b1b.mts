// QC — TRIPS K1.2 รอบ b1b (เบา) · จอตั๋วฝั่งร้าน: ฉากไม่ระบุวัน (B1#3 B2#4 B4#3 B5#4–#5) + B8 เช็กอิน + หนี้ b1a (บันทึกบางส่วน · แผงหายเมื่อย้ายรอบ)
// ภาพ ledger/design-trips/26-ticket-shop-{events,sessions,types,sell,checkin,en} · ใบ K1.2-current §8.4.1 แถว b1b · §8.2.4–§8.2.5 (a3)
// ชุดของผู้สร้าง (≤ 25 ข้อ · โครงเดียวกับ qc-trips-k1.2b1a) — N = ไม่ใช้เบราว์เซอร์ · F/B = เซิร์ฟเวอร์จริง (--base) · E ปิดท้าย
//   ไม่มี --base ⇒ ข้อ F/B ข้ามทั้งหมด (ไม่สร้างฟิกซ์เจอร์) · --shots <dir> = ภาพ 360/1024/1440 ทุกฉาก (ไทย + อังกฤษ)
// 🔴 ร้านชั่วคราว slug `trips-k12b1b-*` ลบใน finally + กวาดค้างตอนเริ่ม · ไม่ยิงเครือข่ายออก (นอกจาก --base 127.0.0.1)
// 🔴 ค่าที่คาดบนจอมาจากตัวอ่าน a2v (loadTicketListVM · loadTicketEventVM) + validityOf (สูตรเดียวกับบริการ) ที่เรียกตรงในชุดนี้ — ไม่คิดสูตรเอง
// 🔴 เช็กอิน: ผลบนจอเทียบแถว TicketAdmission ในฐาน (entries · status · checkedInBy) ทุกแบบ
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-k1.2b1b.mts [--base http://127.0.0.1:<port>] [--shots <dir>] [--ids N-1,B-3]
//
// ═══ สัญญา data-testid (จอ b1b · เพิ่มจาก b1a) ═══
// ร่วม: ticket-tabs / ticket-settings-tabs (3 แท็บ อีเวนต์ · เช็กอิน · ค่าตั้งตั๋ว) · ticket-event-settings
// B1: ticket-create-mode-OPEN_DATED (label ⇔ สวิตช์เปิด / div aria-disabled ⇔ ปิด) · ticket-create-od-{from,to,settings} · ticket-create-law
// B2#4: ticket-periods · ticket-period-row [data-session data-status data-first data-last data-sold data-held data-left data-cap data-orders] · ticket-period-{span,cutoff,bar,status,add,dialog,from,to,capacity,submit,off,skipped}
// B3: ticket-panel-moved · ticket-panel-outside
// B4#3: ticket-type-row [data-valid-days data-max-entries] · ticket-type-valid · ticket-type-{validdays,maxentries,example,example-row [data-from data-to],law}
// B5#4–5: ticket-sell-valid · ticket-sell-valid-line [data-from data-to data-n] · ticket-sell-od-off
// B8: ticket-checkin-page [data-event] · ticket-checkin-desc [data-checked data-total] · ticket-checkin-scope · ticket-checkin-noperm · ticket-checkin(-form [data-inflight]|-code|-submit)
//     ticket-checkin-dup [data-code data-kind data-n] · ticket-checkin-again · ticket-checkin-event-missing · ticket-checkin-last [data-seq data-code] · ticket-checkin-result [data-code data-ticket data-entries data-max data-first] · ticket-checkin-entries · ticket-checkin-recent(-row [data-code data-ticket])
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { isDeepStrictEqual } from "node:util";
import { AsyncLocalStorage } from "node:async_hooks";
import pg from "pg";
import { loadTripsQcEnv } from "./trips-qc-env.mjs";

const LABEL = "qc-trips-k1.2b1b";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;
pg.types.setTypeParser(1114, (s: string) => new Date(`${s.replace(" ", "T")}Z`));

type Rec = Record<string, unknown>;
type AnyFn = (...a: unknown[]) => unknown;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const cks: { id: string; ok: boolean; skip?: boolean }[] = [];
class AssertFail extends Error {}
class SkipErr extends Error {}
const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/\s+/g, " ").slice(0, 300);
const fmt = (v: unknown) => { try { return String(JSON.stringify(v)).slice(0, 400); } catch { return String(v); } };
const ok = (c: unknown, why: string) => { if (!c) throw new AssertFail(why); };
const eq = (a: unknown, b: unknown, what: string) => { if (!isDeepStrictEqual(a, b)) throw new AssertFail(`${what}: ได้ ${fmt(a)} ต้องเป็น ${fmt(b)}`); };
const R = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const A = (v: unknown): Rec[] => (Array.isArray(v) ? (v as Rec[]) : []);
const hex = (n = 4) => randomBytes(n).toString("hex");
const STAMP = `${Date.now().toString(36)}${hex(2)}`;
const rid = (p: string) => `k12b1b${p}${hex(5)}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const argOf = (k: string) => { const i = process.argv.indexOf(k); return i > 0 ? String(process.argv[i + 1] ?? "") : ""; };
const ONLY_IDS = argOf("--ids").split(",").filter(Boolean);
const st = async (id: string, name: string, fn: () => unknown) => {
  if (ONLY_IDS.length && !ONLY_IDS.includes(id)) { cks.push({ id, ok: true, skip: true }); return; }
  try { await fn(); cks.push({ id, ok: true }); console.log(`  ✅ [${id}] ${name}`); }
  catch (e) {
    if (e instanceof SkipErr) { cks.push({ id, ok: true, skip: true }); console.log(`  ⏭️  [${id}] ${name} — ข้าม: ${e.message}`); return; }
    cks.push({ id, ok: false }); console.log(`  ❌ [${id}] ${name} — ${e instanceof AssertFail ? e.message : `throw: ${errMsg(e)} ${e instanceof Error ? String(e.stack).split("\n").slice(1, 3).join(" | ") : ""}`}`);
  }
};
const BASE = argOf("--base").replace(/\/$/, "");
if (BASE && !/^http:\/\/127\.0\.0\.1:\d+$/.test(BASE)) { console.error(`🔴 ${LABEL}: --base ต้องเป็น http://127.0.0.1:<port>`); process.exit(2); }
const SHOTS = argOf("--shots");
const KEEP = process.argv.includes("--keep");
const sha256hex = (s: string) => createHash("sha256").update(s).digest("hex");
const TODAY = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
const addD = (ymd: string, n: number) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const TH = (ymd: string, hm: string) => new Date(`${ymd}T${hm}:00+07:00`);
const TOM = addD(TODAY, 1);
const ymdOf = (d: Date | string) => new Date(new Date(d).getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const walk = (dir: string): string[] => { const abs = join(ROOT, dir); if (!existsSync(abs)) return []; return readdirSync(abs).flatMap((x) => { const p = join(abs, x); return statSync(p).isDirectory() ? walk(relative(ROOT, p)) : [relative(ROOT, p)]; }); };
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

// ── ไฟล์ของรอบ b1b ──
const CHECKIN_PAGE = "src/app/app/u/[unitSlug]/ticket/checkin/page.tsx";
const B1B_FILES = ["src/components/ticket/CheckinForm.tsx", "src/components/ticket/PeriodsTab.tsx", "src/components/ticket/TicketTabs.tsx", "src/components/ticket/SellPanel.tsx", "src/components/ticket/TypesTab.tsx", "src/components/ticket/SessionPanel.tsx", "src/components/ticket/SessionsTable.tsx", "src/components/ticket/CreateEventDialog.tsx", "src/components/ticket/EventList.tsx", "src/components/ticket/EventHeader.tsx", "src/components/ticket/ErrorNotice.tsx", "src/components/ticket/EventScreen.tsx", CHECKIN_PAGE, "src/app/app/u/[unitSlug]/ticket/event/[id]/page.tsx"];
const ACTIONS = "src/lib/modules/ticket/actions.ts";
const BASE_REF = "751ecdaa3"; // session/trips ที่แตกกิ่ง b1b

const flat = (o: unknown, p = ""): Record<string, string> => { const out: Record<string, string> = {}; for (const [k, v] of Object.entries(R(o))) { const key = p ? `${p}.${k}` : k; if (typeof v === "string") out[key] = v; else Object.assign(out, flat(v, key)); } return out; };
const TH_MSG = JSON.parse(read("src/messages/th/ticket.json")) as Rec, EN_MSG = JSON.parse(read("src/messages/en/ticket.json")) as Rec;
const FTH = flat(TH_MSG), FEN = flat(EN_MSG);

let BR: Any = null;
const PAGE_ERRORS: string[] = [];
let exit = 1;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 8 });
pool.on("error", () => undefined);
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await pool.query<T>(sql, p)).rows;
const n1 = async (sql: string, p: unknown[] = []) => Number(R((await q(sql, p))[0]).n ?? -1);
const SLUG = "trips-k12b1b-", EMAIL = "trips-k12b1b-";
const tenantIds: string[] = [];
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string) => { if (!colCache.has(t)) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1`, [t])); return colCache.get(t) ?? []; };
async function ins(table: string, vals: Rec): Promise<string> {
  const v: Rec = { ...vals }; const cs = await cols(table); const names = new Set(cs.map((c) => c.column_name)); for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const c of cs) { if (c.column_name in v || c.is_nullable === "YES" || c.column_default !== null) continue; const t = c.data_type; if (c.column_name === "id") { v.id = rid("id"); continue; }
    v[c.column_name] = c.column_name.endsWith("At") || t.startsWith("timestamp") ? new Date() : t === "text" ? `qc${hex(4)}` : t === "integer" ? 0 : t === "boolean" ? false : t === "jsonb" ? "{}" : null; }
  const keys = Object.keys(v); await pool.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`, keys.map((k) => { const x = v[k]; return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}
async function cleanup() {
  await pool.query(`DROP TRIGGER IF EXISTS qc_k12b1b_capfail ON "TicketSession"`).catch(() => undefined); await pool.query(`DROP FUNCTION IF EXISTS qc_k12b1b_capfail()`).catch(() => undefined);
  const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
  const tids = [...new Set([...tenantIds, ...stale])];
  if (tids.length) {
    let pending = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
    for (let i = 0; i < 14 && pending.length; i++) { const next: string[] = []; for (const t of pending) { try { await pool.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); } catch { next.push(t); } } pending = next; }
    if (pending.length) console.log(`  ⚠️ ลบไม่หมด ${pending.join(", ")}`);
    await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]).catch((e: unknown) => console.log(`  ⚠️ ลบร้าน: ${errMsg(e)}`));
  }
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Session", "Membership"]) await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]).catch(() => undefined); await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]).catch(() => undefined); }
  tenantIds.length = 0;
}

try {
  await cleanup();

  // ═══════════════ N: ไม่ใช้เบราว์เซอร์ ═══════════════
  console.log("\n── N: ไฟล์ข้อความ · โค้ดจอ · action · ขอบเขตไฟล์ ──");
  await st("N-1", "ข้อความ b1b ครบ th + en และ ICU ถูกรูป: checkin.* (ผล 7 แบบ + ไม่ทราบผล) · err.{NOT_YET,EXPIRED,ALREADY,VOID,UNPAID,WRONG_EVENT,SESSION_OVERLAP} · FORBIDDEN.OPEN_DATED_NOT_ENABLED · VALIDATION.{END_REQUIRED,CUTOFF_OUTSIDE_WINDOW} · tabs.settings · tabs.event.periods · law.* · period.* · sell.od* · คีย์ที่โค้ด b1b ใช้ (รวมคีย์ในนิพจน์เงื่อนไข) มีจริง", () => {
    const need = ["tabs.settings", "tabs.event.periods", "law.title", "law.create", "law.types", "list.rowOd", "list.nextWindow", "event.settings", "event.odDesc", "sell.odOffTitle", "sell.odOffText", "sell.validLine", "sell.validNoRefund", "sell.step1Od", "period.add", "period.cutoffEnd", "panel.moved", "panel.outside", "types.validCol", "types.validDays", "types.maxEntries"];
    for (const k of ["pass", "passEntry", "passLast", "already", "alreadyMulti", "firstAt", "notYet", "validFrom", "window", "expired", "expiredSub", "void", "unpaid", "wrongEvent", "notFound", "unknown", "unknownSingle", "unknownMulti", "unknownGeneric", "dupIgnored", "again", "eventMissing", "noPerm", "recent"]) need.push(`checkin.${k}`);
    for (const c of ["NOT_YET", "EXPIRED", "ALREADY", "VOID", "UNPAID", "WRONG_EVENT", "SESSION_OVERLAP", "FORBIDDEN.OPEN_DATED_NOT_ENABLED", "VALIDATION.END_REQUIRED", "VALIDATION.CUTOFF_OUTSIDE_WINDOW", "AUTH_REQUIRED"]) need.push(`err.${c}.title`, `err.${c}.hint`);
    eq(need.filter((k) => !FTH[k] || !FEN[k]), [], "คีย์ที่ขาด");
    eq(Object.keys(FTH).filter((k) => !(k in FEN)).concat(Object.keys(FEN).filter((k) => !(k in FTH))), [], "คีย์ไม่ตรงกันสองภาษา");
    // ผลตรวจโค้ด M1 (มติผู้คุม): ข้อความคำตอบหายห้ามอ้างกันนับซ้ำแบบเหมารวม · เข้าครั้งเดียว = ถ้าขึ้น "ซ้ำ" แปลว่าบันทึกแล้ว · หลายครั้ง = ตรวจจำนวนครั้งก่อนสแกนใหม่ · ข้อความกลางมีทั้งสอง
    ok(!/กันนับซ้ำ/.test(["checkin.unknown", "checkin.unknownSingle", "checkin.unknownMulti", "checkin.unknownGeneric"].map((k) => FTH[k]).join(" ")), "ไม่อ้างกันนับซ้ำ");
    ok(/ถ้าขึ้น "ซ้ำ" แปลว่าครั้งก่อนบันทึกแล้ว/.test(FTH["checkin.unknownSingle"] ?? "") && /ตรวจจำนวนครั้งที่ใช้ก่อนสแกนใหม่/.test(FTH["checkin.unknownMulti"] ?? "") && /ถ้าขึ้น "ซ้ำ"/.test(FTH["checkin.unknownGeneric"] ?? "") && /ตรวจจำนวนครั้งที่ใช้ก่อนสแกนใหม่/.test(FTH["checkin.unknownGeneric"] ?? ""), "ข้อความคำตอบหายตามชนิดบัตร");
    ok(/\{total, plural,/.test(FEN["checkin.descEvent"] ?? ""), "plural อังกฤษของยอดรวม (m5)");
    ok(/ซ้ำ/.test(FTH["checkin.already"] ?? "") && /ซ้ำ/.test(FTH["checkin.alreadyMulti"] ?? ""), "ALREADY = ซ้ำ");
    const ct = (createRequire(import.meta.url)("next-intl") as Rec).createTranslator as AnyFn; const errs: string[] = [];
    for (const [lang, F, M] of [["th", FTH, TH_MSG], ["en", FEN, EN_MSG]] as const) {
      const t = ct({ locale: lang, messages: { ticket: M }, namespace: "ticket", onError: (e: Any) => errs.push(`${lang}:${String(e?.message ?? e).slice(0, 80)}`) }) as Any;
      for (const k of need) { const args: Rec = { b: (c: unknown) => c }; for (const m of (F[k] ?? "").matchAll(/\{\s*(\w+)\s*(,\s*(\w+))?/g)) { if (args[m[1]!] === 2) continue; args[m[1]!] = /^(plural|number)$/.test(m[3] ?? "") ? 2 : "X"; } try { if (/<b>/.test(F[k] ?? "")) t.rich(k, args); else t(k, args); } catch (e) { errs.push(`${lang}:${k}:${errMsg(e).slice(0, 60)}`); } }
    }
    ok(errs.length === 0, `ICU ผิด: ${errs.slice(0, 5).join(" · ")}`);
    // คีย์ที่โค้ดใช้: t("…") + t(cond ? "…" : "…")
    const missing: string[] = [];
    for (const f of B1B_FILES) {
      const src = stripComments(read(f)); const ns = new Map<string, string>();
      for (const m of src.matchAll(/const\s+(\w+)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations)\(\s*"([^"]+)"\s*\)/g)) ns.set(m[1]!, m[2]!);
      for (const [v, n] of ns) for (const m of src.matchAll(new RegExp(`\\b${v}(?:\\.rich|\\.has)?\\(\\s*(?:[^"(),]+\\?\\s*)?"([^"$]+)"(?:\\s*:\\s*"([^"$]+)")?`, "g"))) for (const k of [m[1], m[2]].filter(Boolean) as string[]) { const full = `${n}.${k}`.replace(/^ticket\./, ""); if (!(full in FTH) || !(full in FEN)) missing.push(`${f.split("/").pop()}:${full}`); }
    }
    eq(missing, [], "คีย์ที่โค้ดใช้แต่ไฟล์ไม่มี");
  });
  await st("N-2", "เช็กอิน (โค้ด): checkInAction = enter() → checkInAs เท่านั้น (ไม่ write/revalidate · ไม่เรียกแกน checkIn) · ฟอร์มเรียกผ่าน callSafe · ไม่ปิดช่องระหว่างรอ (สแกนติดกันได้) · ผลการสแกนล่าสุดชนะ · โฟกัสกลับหลังทุกผล · หน้าไม่มีฟอร์มเมื่อไม่มี ticket.checkin.scan · ฟอร์มเดิมใต้ app/ ถูกลบ · ไม่มีอักษรไทยในโค้ด", () => {
    const a = stripComments(read(ACTIONS)); const i = a.indexOf("export async function checkInAction"); const body = a.slice(i);
    ok(i > 0 && /if \(!\(await getAuth\(\)\)\) return \{ ok: false, code: "AUTH_REQUIRED"/.test(body) && /const e = await enter\(unitSlug, input\);\s*const r = await checkInAs\(e\.ctx, e\.input\);/.test(body) && !/write\(|refresh\(|\bcheckIn\(/.test(body), "action → checkInAs (+ AUTH_REQUIRED m3)");
    ok(/if \(!r\.ok && r\.code === "WRONG_EVENT"\) return \{ ok: false, code: r\.code, reason: r\.reason \};/.test(body), "WRONG_EVENT ไม่ส่งข้อมูลตั๋ว (m2)");
    const f = stripComments(read("src/components/ticket/CheckinForm.tsx"));
    ok(/callSafe\(\(\) => checkInAction\(unitSlug, \{ code, \.\.\.\(eventId \? \{ eventId \} : \{\}\) \}\)\)/.test(f) && !/await checkInAction\(/.test(f), "callSafe");
    ok(!/disabled=\{/.test(f) && /el\.value = "";\s*focus\(\);/.test(f), "ไม่ปิดช่อง · ล้างช่อง + โฟกัสทันที");
    ok(/useEffect\(\(\) => \{\s*focus\(\);[^}]*\}, \[last, dup\]\)/.test(f), "โฟกัสหลังทุกผล");
    ok(/if \(pendingCodes\.current\.has\(code\)\) return setDup/.test(f) && /if \(ok && Date\.now\(\) - ok\.at < DUP_MS\) return setDup/.test(f) && /const DUP_MS = 3_000;/.test(f) && /onClick=\{\(\) => send\(dup\.code\)\}/.test(f), "กันส่งซ้อน/ซ้ำ 3 วิ + ปุ่มเข้าอีกครั้ง (M1)");
    ok(/setLast\(\(cur\) => \(!cur \|\| seq >= cur\.seq \? scan : cur\)\)/.test(f), "ผลล่าสุดชนะ");
    ok(/"UNKNOWN_RESULT"/.test(f) && /checkin\.unknown/.test(f), "ไม่ทราบผล");
    const pg0 = stripComments(read(CHECKIN_PAGE));
    ok(/const canScan = gate\.can\("ticket\.checkin\.scan"\)/.test(pg0) && /\{canScan \? <CheckinForm/.test(pg0) && /ticketUnitGate\(ctx, \{ unitId: unit\.id \}\)/.test(pg0), "หน้า: ด่านหน่วย + สิทธิ์สแกน");
    ok(!existsSync(join(ROOT, "src/app/app/u/[unitSlug]/ticket/checkin/CheckinForm.tsx")), "ฟอร์มเดิมถูกแทน");
    const bad: string[] = []; for (const g of [...walk("src/components/ticket").filter((x) => /\.tsx?$/.test(x)), CHECKIN_PAGE, ACTIONS]) stripComments(read(g)).split("\n").forEach((l, j) => { if (/[ก-ฺเ-๛]/.test(l)) bad.push(`${g.split("/").pop()}:${j + 1}`); });
    eq(bad, [], "อักษรไทยในโค้ด");
  });
  await st("N-3", "ไม่ระบุวัน (โค้ด): ตัวอย่าง/วันใช้ได้ก่อนขายเรียก validityOf จาก ticket/validity (สูตรเดียว · ไม่คิดวันเอง) ด้วย \"ตอนนี้\" จากเซิร์ฟเวอร์ (prop now) · ฟอร์มสร้าง/เพิ่มช่วงส่ง endAt = 00:00 ไทยของวันถัดจากวันสุดท้าย · ทุก action ผ่าน callSafe · ไม่เรียกคำสั่งแกน · ทุกจุดที่แสดง/ขายแบบไม่ระบุวันผูกกับ openDatedEnabled ของตัวอ่าน", () => {
    const sell = stripComments(read("src/components/ticket/SellPanel.tsx")), types = stripComments(read("src/components/ticket/TypesTab.tsx")), cr = stripComments(read("src/components/ticket/CreateEventDialog.tsx")), per = stripComments(read("src/components/ticket/PeriodsTab.tsx")), pnl = stripComments(read("src/components/ticket/SessionPanel.tsx"));
    for (const [n, s] of [["SellPanel", sell], ["TypesTab", types]] as const) { ok(/import \{ validityOf \} from "@\/lib\/modules\/ticket\/validity";/.test(s) && /validityOf\(\{ now: /.test(s), `${n}: validityOf`); ok(!/validDays\s*[-+*]|\*\s*86_?400_?000/.test(s), `${n}: คิดวันเอง`); ok(/new Date\(now\)|Date\.parse\(now\)/.test(s), `${n}: now จากเซิร์ฟเวอร์`); }
    ok(!/new Date\(\)/.test(sell + types), "ไม่ใช้นาฬิกาเครื่องลูกค้า");
    ok(/thMidnightIso\(addDays\(odTo, 1\)\)/.test(cr) && /thMidnightIso\(addDays\(to, 1\)\)/.test(per) && /thMidnightIso\(addDays\(f\.end, 1\)\)/.test(pnl), "endAt = วันถัดจากวันสุดท้าย 00:00 ไทย");
    ok(/odEnabled \? \(/.test(cr) && /const od = odEnabled && mode === "OPEN_DATED"/.test(cr) && /saleMode: od \? "OPEN_DATED" : "SESSION"/.test(cr), "สร้าง: สวิตช์ปิด = ไม่มีทางส่ง OPEN_DATED");
    ok(/const canAdd = vm\.perms\.canSessions && evOpen && vm\.openDatedEnabled/.test(per) && /const odOff = od && !vm\.openDatedEnabled/.test(sell) && /if \(odOff\)/.test(sell), "ช่วง/ขาย ผูกสวิตช์");
    const all = [...B1B_FILES, ...walk("src/components/ticket")].map((f) => stripComments(read(f))).join("\n");
    eq([...all.matchAll(/\b(createOrder|markPaid|cancelOrder|checkIn|setChannelQuota|createEvent|addTicketType|updateTicketType|setEventStatus|archiveEvent|deactivateTicketType)\(/g)].map((m) => m[1]), [], "คำสั่งแกน");
    eq(B1B_FILES.filter((f) => /await [a-zA-Z]+Action\(/.test(stripComments(read(f)))), [], "เรียก action ไม่ผ่าน callSafe");
  });
  await st("N-4", "แท็บสามหน้าเดียวกัน: TicketTabs (อีเวนต์ → เช็กอิน → ค่าตั้งตั๋ว · href /ticket · /ticket/checkin · /ticket/settings) ใช้ในรายการ · เช็กอิน · ค่าตั้ง · หน้าอีเวนต์มีลิงก์ค่าตั้งรายอีเวนต์ (?scope=PRODUCT&id=)", () => {
    const tt = stripComments(read("src/components/ticket/TicketTabs.tsx"));
    ok(/\{ href: base, label: t\("tabs\.events"\) \},\s*\{ href: `\$\{base\}\/slips`, label: t\("tabs\.slips"\), badge: slips \},\s*\{ href: `\$\{base\}\/checkin`, label: t\("tabs\.checkin"\) \},\s*\{ href: `\$\{base\}\/settings`, label: t\("tabs\.settings"\) \}/.test(tt), "ลำดับ/ปลายทางแท็บ");
    for (const f of ["src/components/ticket/EventList.tsx", CHECKIN_PAGE, "src/app/app/u/[unitSlug]/ticket/settings/page.tsx"]) ok(/<TicketTabs unitSlug=\{unitSlug\}/.test(stripComments(read(f))) && !/<ModuleTabs/.test(stripComments(read(f))), `${f}: TicketTabs`);
    ok(/settings\?scope=PRODUCT&id=\$\{ev\.id\}/.test(stripComments(read("src/components/ticket/EventHeader.tsx"))), "ลิงก์ค่าตั้งรายอีเวนต์");
  });
  await st("N-5", "ตัวช่วยวันของจอ = สูตร validity.ts: lastDayOf(endsAt) = วันไทยของ endsAt − 1 ms · thMidnightIso = 00:00 ไทย · ตัวอย่างภาพ 26 (ซื้อ 11 ธ.ค. 2569 ช่วง 1 ม.ค.–31 มี.ค. validDays 3 ⇒ 1–3 ม.ค. · validTo 2027-01-03T17:00Z)", async () => {
    const F = R(await import("@/components/ticket/fmt")), V = R(await import("@/lib/modules/ticket/validity"));
    const lastDayOf = F.lastDayOf as AnyFn, mid = F.thMidnightIso as AnyFn, vo = V.validityOf as AnyFn;
    eq([lastDayOf("2027-03-31T17:00:00.000Z"), lastDayOf("2027-04-01T00:00:00.000Z"), mid("2027-01-01"), mid("x")], ["2027-03-31", "2027-04-01", "2026-12-31T17:00:00.000Z", null], "lastDayOf/thMidnightIso");
    const v = R(vo({ now: new Date("2026-12-11T03:20:00Z"), startsAt: new Date(String(mid("2027-01-01"))), endsAt: new Date(String(mid("2027-04-01"))), validDays: 3 }));
    eq([ymdOf(v.validFrom as Date), v.lastDay, (v.validTo as Date).toISOString(), lastDayOf((v.validTo as Date).toISOString())], ["2027-01-01", "2027-01-03", "2027-01-03T17:00:00.000Z", "2027-01-03"], "ตัวอย่างภาพ 26");
  });
  await st("N-6", "ไฟล์ต้องห้าม (§8.4.4) ไม่ถูกแตะเทียบฐาน b1b: ticket/** ยกเว้น actions.ts · (store) · api · core · components/settings · pos/trips/agency/liveaboard · prisma · qc-*.mts เดิม (ยกเว้น b1a ที่ผู้คุมอนุญาต + ชุดนี้) · i18n · .env*", () => {
    const base = execFileSync("git", ["merge-base", "HEAD", BASE_REF], { cwd: ROOT }).toString().trim();
    const changed = execFileSync("git", ["diff", "--name-only", base], { cwd: ROOT }).toString().split("\n").filter(Boolean);
    const untracked = execFileSync("git", ["ls-files", "--others", "--exclude-standard"], { cwd: ROOT }).toString().split("\n").filter(Boolean).filter((f) => !f.startsWith("scratchpad/"));
    const all = [...new Set([...changed, ...untracked])];
    const forbidden = all.filter((f) =>
      (f.startsWith("src/lib/modules/ticket/") && f !== ACTIONS) || f.startsWith("src/app/(store)/") || f.startsWith("src/app/api/") || f.startsWith("src/lib/core/") || f.startsWith("src/components/settings/") ||
      /^src\/lib\/modules\/(pos|trips|agency|liveaboard)\//.test(f) || /^src\/components\/(pos|trips|agent|booking|book)\//.test(f) || f.startsWith("prisma/") ||
      (/^scripts\/qc-.*\.mts$/.test(f) && f !== "scripts/qc-trips-k1.2b1a.mts" && f !== "scripts/qc-trips-k1.2b1b.mts") || f.startsWith("src/i18n/") || /(^|\/)\.env/.test(f) || f === "scripts/fitness.mts" || f === "scripts/with-gate-lock.sh");
    eq(forbidden, [], "ไฟล์ต้องห้ามที่ถูกแตะ");
  });
  await st("N-7", "หนี้ b1a (โค้ด): แผงรอบ — แก้เวลาออกนอกช่วงวันที่ดู ⇒ router.replace ไปช่วงวันของรอบใหม่ + moved=<id> (แผงไม่หาย) · ตาราง/ช่วงแสดงแถบ ticket-panel-moved (วันที่ใหม่) · รอบที่เลือกอยู่นอกช่วง ⇒ ticket-panel-outside + ลิงก์ (ไม่หายเงียบ)", () => {
    const pnl = stripComments(read("src/components/ticket/SessionPanel.tsx"));
    const loopAt = pnl.indexOf("for (const [i, st] of steps.entries())"), moveAt = pnl.indexOf("followMove(movedTo)");
    ok(loopAt > 0 && moveAt > loopAt && /const navigated = timeSaved && movedTo \? followMove\(movedTo\) : false;/.test(pnl) && (pnl.match(/followMove\(movedTo\)/g) ?? []).length === 1 && /moved: s\.id/.test(pnl) && /router\.replace\(/.test(pnl), "แผงตามรอบ · เปลี่ยน URL หลังลูปจบเท่านั้น (M2)");
    for (const f of ["src/components/ticket/SessionsTable.tsx", "src/components/ticket/PeriodsTab.tsx"]) { const s = stripComments(read(f)); ok(/const outside = !!selected && !!vm\.panel && !panelSession;/.test(s) && /const panelSession = found \?\? \(selected && vm\.panel && kept\?\.id === selected \? kept : null\);/.test(s) && /ticket-panel-outside/.test(s) && /moved === panelSession\.id/.test(s) && /ticket-panel-moved/.test(s), `${f}: แจ้งย้าย/นอกช่วง`); }
  });

  // ═══════════════ F ฟิกซ์เจอร์ ═══════════════
  console.log("\n── F: ฟิกซ์เจอร์ ──");
  const SVC = R(await import("@/lib/modules/ticket/service")), FAC = R(await import("@/lib/modules/ticket")), SET = R(await import("@/lib/core/settings"));
  const svc = async (n: string, ...a: unknown[]): Promise<Rec> => { const f = SVC[n] ?? FAC[n]; if (typeof f !== "function") throw new AssertFail(`ไม่มี ${n}`); return R(await (f as AnyFn)(...a)); };
  const validityOf = FAC.validityOf as (i: Rec) => { validFrom: Date; validTo: Date; lastDay: string } | null;
  type World = { tA: string; uA: string; slugA: string; U: Record<string, string>; S1: string; S1t: string[]; OD: string; ODt: string[]; s: Record<string, string>; k: Record<string, string> };
  let W: World | null = null; let worldErr = "";
  const setOd = async (w: { tA: string; uA: string; U: Record<string, string> }, on: boolean) => { const r = R(await (SET.setSettings as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: w.U.own }, { tenantId: w.tA }, [{ key: "ticket.sell.openDatedEnabled", scope: "UNIT", scopeId: w.uA, value: on }], { ackLegalWarn: true })); if (r.ok !== true) throw new Error(`setSettings OD ${fmt(r)}`); };
  const codesOf = async (orderId: string) => (await q<{ code: string }>(`SELECT code FROM "TicketAdmission" WHERE "orderId" = $1 ORDER BY code`, [orderId])).map((r) => r.code);
  const adm = async (code: string) => R((await q(`SELECT entries, "maxEntries", status::text AS status, "checkedInBy", "checkedInAt", "validFrom", "validTo" FROM "TicketAdmission" WHERE code = $1`, [code]))[0]);
  const buildWorld = async (): Promise<World> => {
    const tA = rid("tA"), uA = rid("uA");
    await ins("Tenant", { id: tA, name: "อควาเรียมอันดามัน (QC b1b)", slug: `${SLUG}${STAMP}`, updatedAt: new Date() }); tenantIds.push(tA);
    const slugA = `${SLUG}a-${STAMP}`;
    await ins("BusinessUnit", { id: uA, tenantId: tA, type: "TICKET", name: "อควาเรียมอันดามัน", slug: slugA, settings: "{}", updatedAt: new Date() });
    const U: Record<string, string> = {}; const P = (...k: string[]) => Object.fromEntries(k.map((x) => [x, true]));
    for (const [tag, role, perms] of [["own", "OWNER", {}], ["scan", "STAFF", P("ticket.checkin.scan")], ["sell", "STAFF", P("ticket.order.create")]] as const) {
      const id = rid(`u${tag}`); U[tag] = id;
      await ins("User", { id, email: `${EMAIL}${tag}-${STAMP}@shark.local`, name: `ผู้ทดสอบ ${tag}`, updatedAt: new Date() });
      await ins("Membership", { id: rid("mb"), userId: id, tenantId: tA, role, unitAccess: JSON.stringify(role === "OWNER" ? ["*"] : [uA]), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() });
    }
    const C = { tenantId: tA, unitId: uA }; const ctx = { tenantId: tA, actorUserId: U.own };
    await setOd({ tA, uA, U }, true);
    // S1 แบบรอบเวลา: พรุ่งนี้ 10:00–17:00 ทุกชั่วโมง · ความจุ 50 · ผู้ใหญ่ 40/รอบ
    const ev = await svc("createEvent", C, { name: "อควาเรียมรอบชมปกติ", venue: "ชั้น 1 อาคารหลัก", startAt: TH(TOM, "10:00"), endAt: TH(TOM, "11:00") });
    const S1 = String(ev.id); const S1t = [String((await svc("addTicketType", C, S1, { name: "ผู้ใหญ่", priceSatang: 35_000, quota: 40, sortOrder: 1 })).id)];
    await svc("publishEvent", C, S1);
    const r1 = await svc("createSessions", ctx, { unitId: uA, eventId: S1, mode: "SLOTS", slots: ["11:00", "12:00", "13:00", "14:00", "15:00", "16:00", "17:00"].map((hm) => ({ startsAt: TH(TOM, hm).toISOString(), endsAt: new Date(TH(TOM, hm).getTime() + 3_600_000).toISOString() })), capacity: 50 });
    if (r1.ok !== true) throw new Error(`createSessions ${fmt(r1)}`);
    const sid = async (eventId: string, at: Date) => String((await q<{ id: string }>(`SELECT id FROM "TicketSession" WHERE "eventId" = $1 AND "startsAt" = $2`, [eventId, at]))[0]?.id ?? "");
    const s: Record<string, string> = {}; for (const hm of ["10:00", "11:00", "12:00", "16:00", "17:00"]) s[`T${hm.slice(0, 2)}`] = await sid(S1, TH(TOM, hm));
    // OD แบบไม่ระบุวัน (สร้างผ่าน createEventAs ขณะสวิตช์เปิด): W1 = [วันนี้−5, วันนี้+30) (เริ่มแล้ว) · W2 = [+40, +70)
    const od = await svc("createEventAs", ctx, { unitId: uA, name: "บัตรผ่านอควาเรียม 3 วัน", venue: "อาคารหลัก", saleMode: "OPEN_DATED", startAt: TH(addD(TODAY, -5), "00:00").toISOString(), endAt: TH(addD(TODAY, 30), "00:00").toISOString(), types: [{ name: "ผู้ใหญ่ 3 วัน", nameEn: "Adult 3-day pass", priceSatang: 79_000, quota: 400, validDays: 3, maxEntries: 3 }, { name: "เด็ก", priceSatang: 45_000, quota: 100 }, { name: "บัตรช่างภาพ", priceSatang: 10_000, quota: 50, maxEntries: 30 }] });
    if (od.ok !== true) throw new Error(`createEventAs OD ${fmt(od)}`);
    const OD = String(od.eventId), ODt = A(od.typeIds).map(String);
    const pub = await svc("setEventStatusAs", ctx, { unitId: uA, eventId: OD, status: "PUBLISHED" }); if (pub.ok !== true) throw new Error(`publish OD ${fmt(pub)}`);
    s.W1 = await sid(OD, TH(addD(TODAY, -5), "00:00"));
    const w2 = await svc("createSessions", ctx, { unitId: uA, eventId: OD, mode: "SLOTS", slots: [{ startsAt: TH(addD(TODAY, 40), "00:00").toISOString(), endsAt: TH(addD(TODAY, 70), "00:00").toISOString() }], capacity: 500 });
    if (w2.ok !== true) throw new Error(`createSessions W2 ${fmt(w2)}`); s.W2 = String(R(A(w2.created)[0]).sessionId);
    await pool.query(`UPDATE "TicketSession" SET capacity = 500 WHERE id = $1`, [s.W1]);
    const order = async (eventId: string, sessionId: string, typeId: string, qty: number, paid: boolean, buyer = "คุณมาลัย ทองดี") => { const r = await svc("createOrder", C, { eventId, sessionId, buyerName: buyer, lines: [{ ticketTypeId: typeId, qty }], channel: "STAFF", markPaid: paid }); if (r.ok !== true) throw new Error(`createOrder ${fmt(r)}`); return String(r.orderId); };
    const k: Record<string, string> = {};
    const single = await codesOf(await order(S1, s.T10, S1t[0]!, 3, true)); [k.K1, k.K1b, k.K1c] = single;
    const shotS = await codesOf(await order(S1, s.T12, S1t[0]!, 6, true, "คุณช่างภาพ")); shotS.forEach((c, i) => (k[`KS${i}`] = c));
    const multi = await codesOf(await order(OD, s.W1, ODt[0]!, 3, true, "Mr. Tanaka")); [k.K3, k.KX, k.KM] = multi;
    [k.KC] = await codesOf(await order(OD, s.W1, ODt[1]!, 1, true));
    [k.KN] = await codesOf(await order(OD, s.W2, ODt[0]!, 1, true)); // ช่วงอนาคต ⇒ NOT_YET จริง
    [k.KP] = await codesOf(await order(OD, s.W1, ODt[2]!, 1, true, "คุณช่างภาพ")); // maxEntries 30 (ภาพผ่านหลายครั้ง)
    const vo = await order(S1, s.T11, S1t[0]!, 1, true); [k.KV] = await codesOf(vo); await svc("cancelOrder", C, vo);
    [k.KU] = await codesOf(await order(S1, s.T11, S1t[0]!, 1, false));
    // หมดอายุ (ฉีด): ช่วงใช้ได้ของ KX จบเมื่อวาน
    await pool.query(`UPDATE "TicketAdmission" SET "validFrom" = $2, "validTo" = $3 WHERE code = $1`, [k.KX, TH(addD(TODAY, -4), "00:00"), TH(TODAY, "00:00")]);
    return { tA, uA, slugA, U, S1, S1t, OD, ODt, s, k };
  };
  if (BASE) { try { W = await buildWorld(); } catch (e) { worldErr = errMsg(e); } }
  const world = (): World => { if (!BASE) throw new SkipErr("ไม่มี --base"); if (!W) throw new AssertFail(`ฟิกซ์เจอร์ไม่สำเร็จ: ${worldErr}`); return W; };
  const ctxOf = (w: World, who = "own") => ({ tenantId: w.tA, actorUserId: w.U[who] });
  const listVM = async (w: World) => R(await (FAC.loadTicketListVM as AnyFn)(ctxOf(w), { unitId: w.uA }));
  const eventVM = async (w: World, input: Rec) => R(await (FAC.loadTicketEventVM as AnyFn)(ctxOf(w), { unitId: w.uA, ...input }));
  const ODR = { from: TODAY, to: addD(TODAY, 61) }; // ช่วงวันที่หน้าอีเวนต์แบบไม่ระบุวันใช้ (62 วันจากวันนี้)
  await st("F-1", "ฟิกซ์เจอร์: สวิตช์เปิด · S1 รอบเวลา 8 รอบ · OD สร้างด้วย createEventAs (W1 เริ่มแล้ว · W2 อนาคต) · ตั๋วเช็กอินครบทุกแบบ (ผ่าน · หลายครั้ง · ยังไม่ถึง · หมดอายุ · ยกเลิก · ยังไม่จ่าย) · VM อ่านได้ openDatedEnabled true", async () => {
    const w = world(); const vm = await eventVM(w, { eventId: w.OD, ...ODR }); ok(vm.ok === true, fmt(vm));
    eq([vm.openDatedEnabled, R(vm.event).saleMode, A(vm.sessions).map((x) => x.id).sort()], [true, "OPEN_DATED", [w.s.W1, w.s.W2].sort()], "VM OD");
    eq([R(await adm(w.k.K3)).maxEntries, R(await adm(w.k.KV)).status, R(await adm(w.k.KN)).entries, ymdOf(R(await adm(w.k.KN)).validFrom as Date)], [3, "VOID", 0, addD(TODAY, 40)], "ตั๋วฟิกซ์เจอร์");
  });

  // ═══════════════ เบราว์เซอร์ ═══════════════
  const sess = async (w: World, who: string, loc = "th") => {
    const token = `k12b1b${randomBytes(24).toString("base64url")}`;
    await ins("Session", { id: rid("se"), userId: w.U[who], tokenHash: sha256hex(token), userAgent: "k12b1bqc", idleExpiresAt: new Date(Date.now() + 2 * 3_600_000), expiresAt: new Date(Date.now() + 2 * 3_600_000) });
    return [{ name: "shark_session", value: token }, { name: "shark_tenant", value: w.tA }, { name: "LOCALE", value: loc }];
  };
  const exe = (() => { const d = join(process.env.HOME ?? "/root", ".cache/ms-playwright"); try { const c = readdirSync(d).filter((x) => x.startsWith("chromium-")).map((x) => join(d, x, "chrome-linux/chrome")).find((p) => existsSync(p)); if (c) return c; } catch { /* */ } return existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : "/usr/bin/chromium-browser"; })();
  const browser = async () => (BR ??= await (createRequire(import.meta.url)("/root/dive3d/node_modules/puppeteer-core") as Any).launch({ executablePath: exe, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"], ...(exe.includes("/snap/") ? { userDataDir: `/root/snap/chromium/common/k12b1b-${STAMP}` } : {}) }));
  const page = async (w: World, o: { w?: number; who?: string; loc?: string } = {}): Promise<Any> => {
    const b = await browser(); const c = await b.createBrowserContext(); const p = await c.newPage();
    await p.setViewport({ width: o.w ?? 1440, height: 900, deviceScaleFactor: 1 });
    const ck = (await sess(w, o.who ?? "own", o.loc ?? "th")).map((x) => ({ ...x, domain: "127.0.0.1", path: "/" }));
    if (typeof c.setCookie === "function") await c.setCookie(...ck); else await p.setCookie(...ck);
    p.setDefaultTimeout(45_000); const logs: string[] = []; p.on("pageerror", (e: Error) => logs.push(errMsg(e))); (p as Rec).__logs = logs; (p as Rec).__ctx = c;
    return p;
  };
  const close = async (p: Any) => { const logs = (p.__logs ?? []) as string[]; PAGE_ERRORS.push(...logs); if (logs.length) console.log(`     ↳ pageerror: ${logs.slice(0, 3).join(" | ")}`); await p.__ctx.close().catch(() => undefined); };
  const tid = (k: string) => `[data-testid="${k}"]`;
  const go = async (p: Any, url: string) => { await p.goto(`${BASE}${url}`, { waitUntil: "networkidle0" }); };
  const txt = async (p: Any, sel: string) => String(await p.$eval(sel, (e: Any) => e.innerText)).replace(/\s+/g, " ");
  const count = async (p: Any, sel: string) => Number((await p.$$(sel)).length);
  const attrs = async (p: Any, sel: string, names: string[]) => p.$$eval(sel, (es: Any[], ns: string[]) => es.map((e) => Object.fromEntries(ns.map((n) => [n, e.getAttribute(`data-${n}`)]))), names) as Promise<Rec[]>;
  const setVal = async (p: Any, sel: string, v: string, nth = 0) => { const hs = await p.$$(sel); ok(hs[nth], `ไม่มี ${sel}[${nth}]`); await hs[nth].evaluate((el: Any, val: string) => { const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; (Object.getOwnPropertyDescriptor(proto, "value") as Any).set.call(el, val); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }, v); };
  const click = async (p: Any, sel: string, nth = 0) => { const hs = await p.$$(sel); ok(hs[nth], `ไม่มี ${sel}[${nth}]`); await hs[nth].click(); };
  const waitIdle = async (p: Any) => { await p.waitForNetworkIdle({ idleTime: 400, timeout: 30_000 }).catch(() => undefined); };
  const overflowOf = async (p: Any) => p.evaluate(() => { const Wd = document.documentElement.clientWidth; return [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > Wd + 1 && getComputedStyle(e).position !== "fixed" && !e.closest("[class*='overflow-x-auto'],[class*='overflow-auto'],[class*='overflow-hidden']") && !e.closest("details:not([open]) > :not(summary)"); }).length; }) as Promise<number>;
  const dbNow = async () => (await q<{ n: Date }>(`SELECT clock_timestamp() AS n`))[0]!.n;
  const audits = async (w: World, action: string, since: Date) => q<{ actorId: string | null; targetId: string | null; after: Any }>(`SELECT "actorId", "targetId", after FROM "AuditLog" WHERE "tenantId" = $1 AND action = $2 AND "createdAt" >= $3 ORDER BY "createdAt"`, [w.tA, action, since]);
  const L = (w: World) => `/app/u/${w.slugA}/ticket`;
  const EVU = (w: World, ev: string, qs = "") => `/app/u/${w.slugA}/ticket/event/${ev}${qs}`;
  const CI = (w: World, ev?: string) => `/app/u/${w.slugA}/ticket/checkin${ev ? `?event=${ev}` : ""}`;
  const shotsTaken: { name: string; width: number; over: number }[] = [];
  const shoot = async (w: World, name: string, url: string, o: { who?: string; loc?: string; act?: (p: Any) => Promise<void> } = {}) => {
    for (const width of [1440, 1024, 360]) {
      const p = await page(w, { w: width, who: o.who, loc: o.loc });
      try { await go(p, url); if (o.act) { await o.act(p); await waitIdle(p); await sleep(300); } const over = await overflowOf(p); shotsTaken.push({ name, width, over }); if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `${name}-${width}.png`), fullPage: true }); } }
      catch (e) { shotsTaken.push({ name, width, over: -1 }); console.log(`  ⚠️ ภาพ ${name}-${width}: ${errMsg(e)}`); } finally { await close(p); }
    }
  };
  /** สแกนหนึ่งครั้ง (พิมพ์ + Enter แบบเครื่องสแกน) แล้วรอผลของการสแกนนี้ */
  const scan = async (p: Any, code: string) => {
    const seq0 = Number(await p.$eval(tid("ticket-checkin-form"), () => Number(document.querySelector('[data-testid="ticket-checkin-last"]')?.getAttribute("data-seq") ?? 0)).catch(() => 0));
    await p.focus(tid("ticket-checkin-code")); await p.keyboard.type(code); await p.keyboard.press("Enter");
    await p.waitForFunction((s: number) => Number(document.querySelector('[data-testid="ticket-checkin-last"]')?.getAttribute("data-seq") ?? 0) > s, { timeout: 30_000 }, seq0);
    return R((await attrs(p, tid("ticket-checkin-last"), ["code", "seq"]))[0]);
  };
  /** สแกนที่จอควรไม่ส่ง (M1) — รอแถบ ticket-checkin-dup นับเพิ่ม */
  const scanDup = async (p: Any, code: string) => {
    const n0 = Number(await p.evaluate(() => document.querySelector('[data-testid="ticket-checkin-dup"]')?.getAttribute("data-n") ?? 0));
    await p.focus(tid("ticket-checkin-code")); await p.keyboard.type(code); await p.keyboard.press("Enter");
    await p.waitForFunction((n: number) => Number(document.querySelector('[data-testid="ticket-checkin-dup"]')?.getAttribute("data-n") ?? 0) > n, { timeout: 10_000 }, n0);
    return R((await attrs(p, tid("ticket-checkin-dup"), ["code", "kind", "n"]))[0]);
  };
  /** นับคำขอ server action (POST + next-action) ที่ออกจากหน้า */
  const countActions = (p: Any) => { const box = { n: 0 }; p.on("request", (r: Any) => { if (r.method() === "POST" && Object.keys(r.headers()).some((k) => k.toLowerCase() === "next-action")) box.n++; }); return box; };
  const lastSeq = async (p: Any) => Number(await p.evaluate(() => document.querySelector('[data-testid="ticket-checkin-last"]')?.getAttribute("data-seq") ?? 0));
  const result = async (p: Any) => R((await attrs(p, tid("ticket-checkin-result"), ["code", "ticket", "entries", "max", "first"]))[0]);
  const focused = async (p: Any) => p.evaluate(() => document.activeElement?.getAttribute("data-testid") ?? null);
  const shot1 = async (p: Any, name: string) => { if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `${name}-1440.png`), fullPage: true }); } };

  console.log("\n── B: จอบนเบราว์เซอร์ ──");
  await st("B-1", "B1 สวิตช์เปิด: แท็บ 3 ตัว (อีเวนต์ · เช็กอิน · ค่าตั้งตั๋ว → /ticket/settings) · การ์ด OD = VM (data-*) + \"ช่วงใช้ได้\" · กล่องสร้างเลือกไม่ระบุวันได้ + คำเตือน ⚖️ → createEventAs OPEN_DATED (audit โดย OWNER · ช่วงแรก [วันแรก 00:00 ไทย, วันถัดจากวันสุดท้าย 00:00 ไทย))", async () => {
    const w = world(); const vm = await listVM(w); ok(vm.ok === true && vm.openDatedEnabled === true, fmt(vm)); const since = await dbNow(); const p = await page(w);
    try {
      await go(p, L(w)); await p.waitForSelector(tid("ticket-list"));
      const tabs = await p.$$eval(`${tid("ticket-tabs")} a`, (as: Any[]) => as.map((a) => [a.innerText.trim(), new URL(a.href).pathname]));
      eq(tabs, [["อีเวนต์", L(w)], ["สลิป", `${L(w)}/slips`], ["เช็กอิน", `${L(w)}/checkin`], ["ค่าตั้งตั๋ว", `${L(w)}/settings`]], "แท็บ");
      const e = A(vm.events).find((x) => x.id === w.OD) ?? {}; const card = R((await attrs(p, `${tid("ticket-event-card")}[data-event="${w.OD}"]`, ["mode", "open", "sold", "left", "types"]))[0]);
      eq(card, { mode: "OPEN_DATED", open: String(e.openSessions), sold: String(e.sold), left: String(e.stillForSale), types: String(e.typeCount) }, "การ์ด OD = VM");
      ok((await txt(p, `${tid("ticket-event-card")}[data-event="${w.OD}"]`)).includes("ช่วงใช้ได้"), "ข้อความช่วงใช้ได้");
      await click(p, tid("ticket-create-open")); await p.waitForSelector(tid("ticket-create-dialog"));
      eq(await p.$eval(tid("ticket-create-mode-OPEN_DATED"), (x: Any) => [x.tagName, x.getAttribute("aria-disabled"), x.querySelector("input")?.disabled]), ["LABEL", null, false], "ตัวเลือกไม่ระบุวันเปิด");
      await click(p, `${tid("ticket-create-mode-OPEN_DATED")} input`); await p.waitForSelector(tid("ticket-create-od-from")); await p.waitForSelector(tid("ticket-create-law"));
      ok((await txt(p, tid("ticket-create-law"))).includes("ข้อกฎหมายยังไม่ยืนยัน"), "คำเตือน OQ261");
      await shot1(p, "b1-03-create-od");
      await setVal(p, tid("ticket-create-name"), "บัตรผ่าน QC b1b"); await setVal(p, tid("ticket-create-od-from"), addD(TODAY, 1)); await setVal(p, tid("ticket-create-od-to"), addD(TODAY, 10));
      const n = await count(p, tid("ticket-create-type")); for (let i = 0; i < n; i++) { await setVal(p, tid("ticket-create-type-price"), "100", i); await setVal(p, tid("ticket-create-type-quota"), "10", i); }
      const names = await p.$$(tid("ticket-create-type-name")); for (const [i, h] of names.entries()) if (await h.evaluate((x: Any) => x.tagName === "INPUT")) await setVal(p, tid("ticket-create-type-name"), `ประเภท ${i}`, i);
      await click(p, tid("ticket-create-submit")); await p.waitForSelector(tid("ticket-event"), { timeout: 60_000 });
      const ev = R((await q(`SELECT id, "saleMode" FROM "TicketEvent" WHERE "tenantId" = $1 AND name = $2`, [w.tA, "บัตรผ่าน QC b1b"]))[0]); eq(ev.saleMode, "OPEN_DATED", "saleMode");
      const ss = await q<{ startsAt: Date; endsAt: Date }>(`SELECT "startsAt", "endsAt" FROM "TicketSession" WHERE "eventId" = $1`, [ev.id]);
      eq(ss.map((x) => [x.startsAt.toISOString(), x.endsAt.toISOString()]), [[TH(addD(TODAY, 1), "00:00").toISOString(), TH(addD(TODAY, 11), "00:00").toISOString()]], "ช่วงแรก");
      const au = await audits(w, "ticket.event.create", since); eq([au.length, au[0]?.actorId, R(au[0]?.after).saleMode], [1, w.U.own, "OPEN_DATED"], "audit");
      await pool.query(`UPDATE "TicketEvent" SET "archivedAt" = now() WHERE id = $1`, [ev.id]); // ไม่ให้ปนการ์ดข้ออื่น
    } finally { await close(p); }
  });
  await st("B-2", "B2 #4 แท็บช่วงใช้ได้: ป้ายแท็บ \"ช่วงใช้ได้\" · แถวทุกช่วง = loadTicketEventVM (วันแรก · วันสุดท้าย · ขาย · ถือ · เหลือ · ความจุ · ออเดอร์) · ปิดขายว่าง = \"ถึงวันสุดท้ายของช่วง\" · เพิ่มช่วงทับ ⇒ SESSION_OVERLAP ข้อความมีวันของช่วงเดิม · เพิ่มช่วงไม่ทับ ⇒ createSessions (audit · แถวในฐาน) + แผงของช่วงใหม่เปิด", async () => {
    const w = world(); const vm = await eventVM(w, { eventId: w.OD, ...ODR }); const since = await dbNow(); const p = await page(w);
    try {
      await go(p, EVU(w, w.OD)); await p.waitForSelector(tid("ticket-periods"));
      eq(await txt(p, tid("ticket-tab-sessions")), "ช่วงใช้ได้", "ป้ายแท็บ");
      const rows = await attrs(p, tid("ticket-period-row"), ["session", "first", "last", "sold", "held", "left", "cap", "orders"]);
      const want = [...A(vm.sessions)].sort((a, b) => String(a.startsAt).localeCompare(String(b.startsAt))).map((x) => ({ session: x.id, first: x.localDate, last: x.lastDay, sold: String(x.sold), held: String(x.held), left: String(x.left), cap: String(x.capacity ?? ""), orders: String(x.orderCount) }));
      eq(rows, want, "แถว = VM");
      eq(A(vm.sessions).find((x) => x.id === w.s.W1)?.lastDay, addD(TODAY, 29), "วันสุดท้าย W1 (endsAt − 1 ms)");
      ok((await txt(p, `${tid("ticket-period-row")}[data-session="${w.s.W1}"] ${tid("ticket-period-cutoff")}`)).includes("ถึงวันสุดท้ายของช่วง"), "ปิดขายว่าง");
      await click(p, tid("ticket-period-add")); await p.waitForSelector(tid("ticket-period-dialog"));
      await setVal(p, tid("ticket-period-from"), addD(TODAY, 10)); await setVal(p, tid("ticket-period-to"), addD(TODAY, 12)); await click(p, tid("ticket-period-submit"));
      await p.waitForSelector(`${tid("ticket-period-dialog")} ${tid("ticket-error")}[data-code="SESSION_OVERLAP"]`);
      const e = await txt(p, `${tid("ticket-period-dialog")} ${tid("ticket-error")}`); ok(e.includes("ทับกับช่วง") && /\d{4}/.test(e), `ข้อความทับ ${e}`);
      await p.waitForFunction((s: string) => (document.querySelector(s) as Any)?.disabled === false, {}, tid("ticket-period-submit")); await setVal(p, tid("ticket-period-from"), addD(TODAY, 80)); await setVal(p, tid("ticket-period-to"), addD(TODAY, 90)); await setVal(p, tid("ticket-period-capacity"), "300"); await click(p, tid("ticket-period-submit"));
      await p.waitForSelector(tid("ticket-panel"), { timeout: 60_000 });
      const nw = R((await q(`SELECT id, "startsAt", "endsAt", capacity FROM "TicketSession" WHERE "eventId" = $1 AND "startsAt" = $2`, [w.OD, TH(addD(TODAY, 80), "00:00")]))[0]);
      eq([R(nw).endsAt instanceof Date ? (nw.endsAt as Date).toISOString() : null, nw.capacity, await p.$eval(tid("ticket-panel"), (x: Any) => x.getAttribute("data-session"))], [TH(addD(TODAY, 91), "00:00").toISOString(), 300, nw.id], "ช่วงใหม่ + แผง");
      eq((await audits(w, "ticket.session.create", since)).map((a) => a.actorId), [w.U.own], "audit");
      w.s.W3 = String(nw.id);
    } finally { await close(p); }
  });
  await st("B-3", "B3 แผงช่วงใช้ได้: ช่วงที่มีคนซื้อ (W2) ⇒ ช่วงล็อก \"แก้ช่วงไม่ได้\" · ช่วงว่าง (W3) แก้วันสุดท้าย ⇒ updateSession (endsAt = 00:00 ไทยของวันถัดไป) · ปิดขายหลังวันสุดท้าย ⇒ CUTOFF_OUTSIDE_WINDOW (ข้อความ th) ไม่บันทึก", async () => {
    const w = world(); if (!w.s.W3) throw new AssertFail("ต้องมี W3 จาก B-2"); const p = await page(w);
    try {
      await go(p, EVU(w, w.OD, `?tab=sessions&session=${w.s.W2}`)); await p.waitForSelector(tid("ticket-panel-time-locked"));
      ok((await txt(p, tid("ticket-panel"))).includes("จึงแก้ช่วงไม่ได้"), "ช่วงล็อก");
      const url = EVU(w, w.OD, `?tab=sessions&from=${addD(TODAY, 80)}&to=${addD(TODAY, 100)}&session=${w.s.W3}`);
      await go(p, url); await p.waitForSelector(tid("ticket-panel-end"));
      eq(await p.$eval(tid("ticket-panel-end"), (x: Any) => [x.type, x.value]), ["date", addD(TODAY, 90)], "ช่องวันสุดท้าย");
      await setVal(p, tid("ticket-panel-end"), addD(TODAY, 92)); await click(p, tid("ticket-panel-save")); await p.waitForSelector(tid("ticket-panel-saved"), { timeout: 30_000 });
      eq(((R((await q(`SELECT "endsAt" FROM "TicketSession" WHERE id = $1`, [w.s.W3]))[0]).endsAt) as Date).toISOString(), TH(addD(TODAY, 93), "00:00").toISOString(), "endsAt ใหม่");
      await go(p, url); await p.waitForSelector(tid("ticket-panel-cutoff-default")); await click(p, tid("ticket-panel-cutoff-default"));
      await setVal(p, tid("ticket-panel-cutoff"), `${addD(TODAY, 95)}T12:00`); await click(p, tid("ticket-panel-save"));
      await p.waitForFunction(() => /เวลาปิดขายต้องหลังวันแรกและไม่เกินวันสุดท้าย/.test(document.body.innerText), { timeout: 30_000 });
      eq(R((await q(`SELECT "cutoffAt" FROM "TicketSession" WHERE id = $1`, [w.s.W3]))[0]).cutoffAt, null, "ไม่บันทึก cutoff");
      await shot1(p, "b3-10-od-cutoff-outside");
    } finally { await close(p); }
  });
  await st("B-4", "B4 #3 ประเภท OD: คอลัมน์ \"ใช้ได้ · เข้าได้\" = vm.types (validDays · maxEntries) · กล่องแก้มี validDays/maxEntries + ตัวอย่างวัน (data-from/to = validityOf ช่วงอ้างอิงเดียวกับบริการ) + ⚖️ · บันทึก validDays 2 ⇒ updateTicketTypeAs (audit ticket.type.update · ค่าในฐาน)", async () => {
    const w = world(); const vm = await eventVM(w, { eventId: w.OD, ...ODR }); const since = await dbNow(); const p = await page(w);
    try {
      await go(p, EVU(w, w.OD, "?tab=types")); await p.waitForSelector(tid("ticket-types"));
      eq(await attrs(p, tid("ticket-type-row"), ["type", "valid-days", "max-entries"]), A(vm.types).map((x) => ({ type: x.id, "valid-days": x.validDays === null ? "" : String(x.validDays), "max-entries": String(x.maxEntries) })), "แถว = VM");
      ok((await txt(p, `${tid("ticket-type-row")}[data-type="${w.ODt[0]}"] ${tid("ticket-type-valid")}`)).includes("3 วัน · 3 ครั้ง"), "ข้อความใช้ได้");
      await click(p, `${tid("ticket-type-row")}[data-type="${w.ODt[0]}"] ${tid("ticket-type-edit")}`); await p.waitForSelector(tid("ticket-type-validdays"));
      await setVal(p, tid("ticket-type-validdays"), "2"); await sleep(300);
      const ex = R((await attrs(p, tid("ticket-type-example-row"), ["from", "to"]))[0]);
      const win = A(vm.sessions).filter((x) => x.status !== "CANCELLED" && Date.parse(String(x.endsAt)) > Date.now()).sort((a, b) => String(a.startsAt).localeCompare(String(b.startsAt)))[0]!;
      const v = validityOf({ now: new Date(), startsAt: new Date(String(win.startsAt)), endsAt: new Date(String(win.endsAt)), validDays: 2 });
      eq(ex, { from: v ? ymdOf(v.validFrom) : "", to: v?.lastDay ?? "" }, "ตัวอย่างวันนี้ = validityOf");
      ok(await count(p, tid("ticket-type-law")) === 1, "⚖️");
      await shot1(p, "b4-03-types-od-edit");
      await click(p, tid("ticket-type-save")); await p.waitForFunction(() => !document.querySelector('[data-testid="ticket-type-dialog"]'), { timeout: 60_000 });
      eq(R((await q(`SELECT "validDays", "maxEntries" FROM "TicketType" WHERE id = $1`, [w.ODt[0]]))[0]), { validDays: 2, maxEntries: 3 }, "ค่าในฐาน");
      eq((await audits(w, "ticket.type.update", since)).length, 1, "audit");
    } finally { await close(p); }
  });
  await st("B-5", "B5 #4 ขาย OD (สวิตช์เปิด): เลือกช่วงใช้ได้ (W1 W2 W3 = VM) · \"ใช้ได้ … · เข้าได้ n ครั้ง\" ก่อนกด = validityOf ต่อประเภท · จองไว้ ⇒ sellAtCounterAs · ตั๋วที่ได้ validFrom/validTo/maxEntries ตรงกับที่จอบอก", async () => {
    const w = world(); const p = await page(w);
    try {
      await go(p, EVU(w, w.OD, `?tab=sell&session=${w.s.W1}`)); await p.waitForSelector(tid("ticket-sell-form"));
      const vm = await eventVM(w, { eventId: w.OD, ...ODR, sessionId: w.s.W1 });
      eq((await attrs(p, tid("ticket-sell-slot"), ["session"])).map((x) => x.session).sort(), A(vm.sessions).map((x) => x.id).sort(), "ช่วงในรายการ = VM");
      await setVal(p, tid("ticket-sell-qty"), "1", 0); await sleep(300);
      const line = R((await attrs(p, tid("ticket-sell-valid-line"), ["from", "to", "n"]))[0]);
      const W1 = A(vm.sessions).find((x) => x.id === w.s.W1)!; const ty = A(vm.types).find((x) => x.id === w.ODt[0])!;
      const v = validityOf({ now: new Date(), startsAt: new Date(String(W1.startsAt)), endsAt: new Date(String(W1.endsAt)), validDays: ty.validDays as number | null });
      eq(line, { from: v ? ymdOf(v.validFrom) : "", to: v?.lastDay ?? "", n: String(ty.maxEntries) }, "วันใช้ได้ก่อนกด = validityOf");
      ok((await txt(p, tid("ticket-sell-valid"))).includes("หมดอายุแล้วไม่คืนเงิน"), "คำเตือนไม่คืนเงิน");
      await shot1(p, "b5-04-sell-od");
      await setVal(p, tid("ticket-sell-buyer"), "Mr. Tanaka"); await click(p, tid("ticket-sell-reserve")); await p.waitForSelector(tid("ticket-sell-ok"), { timeout: 60_000 });
      const oid = String(await p.$eval(`${tid("ticket-sell-ok")} [data-order]`, (x: Any) => x.getAttribute("data-order")));
      const a = R((await q(`SELECT "validFrom", "validTo", "maxEntries" FROM "TicketAdmission" WHERE "orderId" = $1`, [oid]))[0]);
      eq([ymdOf(a.validFrom as Date), ymdOf(new Date((a.validTo as Date).getTime() - 1)), a.maxEntries], [line.from, line.to, Number(line.n)], "ตั๋วในฐาน = ที่จอบอก");
    } finally { await close(p); }
  });
  await st("B-6", "สวิตช์ปิด (QA3-5): รายการ = ป้าย \"ปิดการขายแบบนี้อยู่\" · กล่องสร้าง = ตัวเลือกปิด aria-disabled + ลิงก์ค่าตั้ง · ช่วงใช้ได้ = ไม่มีปุ่มเพิ่ม + แถบเหตุ · ขาย = ฟอร์มซ่อน + \"ยังขายตั๋วไม่ระบุวันไม่ได้\" · เช็กอินตั๋ว OD เดิมยังผ่าน (entries 1/3 ในฐาน)", async () => {
    const w = world(); await setOd(w, false); const p = await page(w);
    try {
      await go(p, L(w)); await p.waitForSelector(tid("ticket-list"));
      ok((await txt(p, `${tid("ticket-event-card")}[data-event="${w.OD}"] ${tid("ticket-event-chip")}`)).includes("ปิดการขายแบบนี้อยู่"), "ป้ายการ์ด");
      await click(p, tid("ticket-create-open")); await p.waitForSelector(tid("ticket-create-dialog"));
      eq(await p.$eval(tid("ticket-create-mode-OPEN_DATED"), (x: Any) => [x.getAttribute("aria-disabled"), x.querySelector("input")?.disabled, !!x.querySelector('[data-testid="ticket-create-od-settings"]')]), ["true", true, true], "ตัวเลือกปิด + ลิงก์ค่าตั้ง");
      await shot1(p, "b1-02-create-od-off");
      await go(p, EVU(w, w.OD)); await p.waitForSelector(tid("ticket-period-off")); eq(await count(p, tid("ticket-period-add")), 0, "ไม่มีปุ่มเพิ่มช่วง");
      await go(p, EVU(w, w.OD, `?tab=sell&session=${w.s.W1}`)); await p.waitForSelector(tid("ticket-sell-od-off"));
      eq([await count(p, tid("ticket-sell-form")), (await txt(p, tid("ticket-sell-od-off"))).includes("ยังขายตั๋วไม่ระบุวันไม่ได้")], [0, true], "ฟอร์มขายซ่อน");
      await shot1(p, "b5-05-sell-od-off");
      await go(p, CI(w)); await p.waitForSelector(tid("ticket-checkin-code"));
      eq((await scan(p, w.k.K3)).code, "OK", "เช็กอินตั๋วเดิมยังได้"); eq([R(await adm(w.k.K3)).entries, (await result(p)).entries], [1, "1"], "entries 1");
    } finally { await close(p); await setOd(w, true); }
  });
  await st("B-7", "B8 #1 ผ่าน (เข้าครั้งเดียว) → สแกนซ้ำทันที (< 3 วิ) ⇒ จอไม่ส่ง กล่องผลยังเป็น \"ผ่าน\" + แถบ \"สแกนซ้ำ — ไม่นับ\" (M1) → สแกนซ้ำหลัง 3 วิ ⇒ \"ซ้ำ\" (ALREADY) พร้อมเวลาเข้าครั้งแรก ไม่ใช่ข้อผิด · ฐาน entries 1 · CHECKED_IN · checkedInBy = ผู้สแกน (สิทธิ์สแกนอย่างเดียว) · ช่องรหัสโฟกัสกลับหลังทุกผลและว่าง · หัวหน้าอีเวนต์นับ = VM", async () => {
    const w = world(); const p = await page(w, { who: "scan" });
    try {
      await go(p, CI(w, w.S1)); await p.waitForSelector(tid("ticket-checkin-code"));
      const vm0 = await eventVM(w, { eventId: w.S1, from: TODAY, to: TODAY }); eq(await p.$eval(tid("ticket-checkin-desc"), (x: Any) => [x.getAttribute("data-checked"), x.getAttribute("data-total")]), [String(R(vm0.summary).checkedIn), String(R(vm0.summary).admissionsTotal)], "หัว = VM");
      eq((await scan(p, w.k.K1)).code, "OK", "ผ่าน"); const r1 = await result(p); eq([r1.ticket, r1.max], [w.k.K1, "1"], "ผล");
      ok((await txt(p, tid("ticket-checkin-result"))).includes("ผ่าน"), "ข้อความผ่าน");
      eq([await focused(p), await p.$eval(tid("ticket-checkin-code"), (x: Any) => x.value)], ["ticket-checkin-code", ""], "โฟกัสกลับ + ช่องว่าง");
      const a1 = R(await adm(w.k.K1)); eq([a1.entries, a1.status, a1.checkedInBy], [1, "CHECKED_IN", w.U.scan], "ฐานหลังผ่าน");
      await shot1(p, "b8-01-pass");
      const seq1 = await lastSeq(p); const d1 = await scanDup(p, w.k.K1);
      eq([d1.code, d1.kind, await lastSeq(p), R((await attrs(p, tid("ticket-checkin-last"), ["code"]))[0]).code, await count(p, tid("ticket-checkin-again")), await focused(p)], [w.k.K1, "recent", seq1, "OK", 0, "ticket-checkin-code"], "สแกนซ้ำทันที ⇒ ไม่ส่ง · ผลผ่านคงอยู่ · ไม่มีปุ่มเข้าอีก (เข้าครั้งเดียว)");
      await shot1(p, "b8-07-dup-kept-pass");
      await sleep(3_200);
      eq((await scan(p, w.k.K1)).code, "ALREADY", "ซ้ำ"); const r2 = await result(p); ok(r2.first, "มีเวลาเข้าครั้งแรก");
      const t2 = await txt(p, tid("ticket-checkin-result")); ok(t2.includes("ซ้ำ") && t2.includes("เข้าครั้งแรก"), `ข้อความซ้ำ ${t2}`);
      eq([await count(p, `${tid("ticket-checkin-last")} ${tid("ticket-error")}`), await focused(p)], [0, "ticket-checkin-code"], "ไม่ใช่กล่องข้อผิด + โฟกัส");
      eq(R(await adm(w.k.K1)).entries, 1, "ฐานไม่นับซ้ำ");
      await shot1(p, "b8-04-already");
    } finally { await close(p); }
  });
  await st("B-8", "M1 ส่งรหัสเดียวกัน 2 ครั้งติดกัน (< 300 ms ก่อนคำตอบแรก) ⇒ บริการถูกเรียก 1 ครั้ง (นับคำขอ server action) · ตั๋วเข้าครั้งเดียว entries 1 ผลผ่านอยู่บนจอ · บัตรหลายครั้ง (KM 3 ครั้ง) ใช้ไป 1 ไม่ใช่ 2 · สแกนซ้ำใน 3 วิ ⇒ ปุ่ม \"เข้าอีกครั้ง\" → ยืนยันแล้วจึงนับ 2/3", async () => {
    const w = world(); const p = await page(w, { who: "scan" }); const calls = countActions(p);
    const dbl = (code: string) => p.evaluate((c: string) => { const el = document.querySelector('[data-testid="ticket-checkin-code"]') as HTMLInputElement; const f = el.form as HTMLFormElement; const set = (Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value") as Any).set; const t0 = performance.now(); set.call(el, c); f.requestSubmit(); set.call(el, c); f.requestSubmit(); return performance.now() - t0; }, code) as Promise<number>;
    const settle = () => p.waitForFunction(() => document.querySelector('[data-testid="ticket-checkin-form"]')?.getAttribute("data-inflight") === "0" && !!document.querySelector('[data-testid="ticket-checkin-last"]'), { timeout: 30_000 });
    try {
      await go(p, CI(w)); await p.waitForSelector(tid("ticket-checkin-code")); await sleep(300); calls.n = 0;
      const ms1 = await dbl(w.k.K1b); await settle(); await sleep(500);
      eq([ms1 < 300, calls.n, R(await adm(w.k.K1b)).entries, R((await attrs(p, tid("ticket-checkin-last"), ["code"]))[0]).code, R((await attrs(p, tid("ticket-checkin-dup"), ["kind"]))[0]).kind], [true, 1, 1, "OK", "pending"], "ตั๋วเข้าครั้งเดียว: เรียกครั้งเดียว · ผ่านอยู่บนจอ");
      await shot1(p, "b8-07-double-scan");
      calls.n = 0; const ms2 = await dbl(w.k.KM); await settle(); await sleep(500);
      eq([ms2 < 300, calls.n, R(await adm(w.k.KM)).entries, (await result(p)).entries], [true, 1, 1, "1"], "บัตรหลายครั้ง: ใช้ไป 1 ไม่ใช่ 2");
      const d = await scanDup(p, w.k.KM); eq([d.kind, await count(p, tid("ticket-checkin-again")), calls.n, R(await adm(w.k.KM)).entries], ["recent", 1, 1, 1], "สแกนซ้ำใน 3 วิ ⇒ ไม่ส่ง + ปุ่มยืนยัน");
      await shot1(p, "b8-10-again-confirm");
      const seq0 = await lastSeq(p); await click(p, tid("ticket-checkin-again")); await p.waitForFunction((s0: number) => Number(document.querySelector('[data-testid="ticket-checkin-last"]')?.getAttribute("data-seq") ?? 0) > s0, { timeout: 30_000 }, seq0);
      eq([calls.n, R(await adm(w.k.KM)).entries, (await result(p)).entries, await focused(p)], [2, 2, "2", "ticket-checkin-code"], "ยืนยันเข้าอีกครั้ง ⇒ นับ 2/3");
    } finally { await close(p); }
  });
  await st("B-9", "B8 #2–#4 เข้าได้หลายครั้ง (maxEntries 3 · ต่อจาก B-6 = 1/3): ครั้งที่ 2/3 (ใช้ได้ถึง · เหลืออีก 1) · 3/3 ครั้งสุดท้าย · ครั้งที่ 4 ⇒ ซ้ำ \"ใช้ครบ 3 ครั้งแล้ว\" · ฐาน entries 3 CHECKED_IN", async () => {
    const w = world(); const p = await page(w, { who: "scan" });
    try {
      await go(p, CI(w)); await p.waitForSelector(tid("ticket-checkin-code"));
      eq((await scan(p, w.k.K3)).code, "OK", "2/3"); eq([(await result(p)).entries, (await result(p)).max], ["2", "3"], "2/3"); const t2 = await txt(p, tid("ticket-checkin-result")); ok(t2.includes("เข้าครั้งที่") && t2.includes("ใช้ได้ถึง") && t2.includes("เหลืออีก 1 ครั้ง"), t2);
      await shot1(p, "b8-02-entry-2of3"); await sleep(3_200); // ผ่านเมื่อสักครู่ ⇒ จอไม่ส่งภายใน 3 วิ (M1)
      eq((await scan(p, w.k.K3)).code, "OK", "3/3"); ok((await txt(p, tid("ticket-checkin-result"))).includes("ครั้งสุดท้าย"), "ครั้งสุดท้าย"); await shot1(p, "b8-03-last-entry"); await sleep(3_200);
      eq((await scan(p, w.k.K3)).code, "ALREADY", "ครั้งที่ 4"); ok((await txt(p, tid("ticket-checkin-result"))).includes("ใช้ครบ 3 ครั้งแล้ว"), "ใช้ครบ");
      const a = R(await adm(w.k.K3)); eq([a.entries, a.status], [3, "CHECKED_IN"], "ฐาน");
    } finally { await close(p); }
  });
  await st("B-10", "B8 #5–#6 + ผลไม่ผ่านอื่น: ยังไม่ถึงวันใช้ (ใช้ได้ตั้งแต่ = validFrom) · หมดอายุ (ใช้ได้ถึง = วันก่อน validTo) · ยกเลิกแล้ว (VOID) · ยังไม่จ่าย (UNPAID) · ไม่พบ · งานอื่น (?event= · ไม่มีข้อมูลตั๋วงานอื่นบนจอ m2) · ?event= ผิด ⇒ แถบ \"ไม่พบงานนี้\" (m1) — ทุกแบบฐาน entries ไม่เปลี่ยน", async () => {
    const w = world(); const p = await page(w, { who: "scan" });
    try {
      await go(p, CI(w)); await p.waitForSelector(tid("ticket-checkin-code"));
      const KN = R(await adm(w.k.KN)), KX = R(await adm(w.k.KX));
      eq((await scan(p, w.k.KN)).code, "NOT_YET", "ยังไม่ถึง"); const tn = await txt(p, tid("ticket-checkin-result")); ok(tn.includes("ยังไม่ถึงวันใช้") && tn.includes(String(Number(ymdOf(KN.validFrom as Date).slice(8, 10)))), tn); await shot1(p, "b8-05-not-yet");
      eq((await scan(p, w.k.KX)).code, "EXPIRED", "หมดอายุ"); const tx = await txt(p, tid("ticket-checkin-result")); ok(tx.includes("ตั๋วหมดอายุ") && tx.includes(String(Number(ymdOf(new Date((KX.validTo as Date).getTime() - 1)).slice(8, 10)))), tx); await shot1(p, "b8-06-expired");
      eq((await scan(p, w.k.KV)).code, "VOID", "ยกเลิก"); eq((await scan(p, w.k.KU)).code, "UNPAID", "ยังไม่จ่าย"); eq((await scan(p, "TK-NOPE0000")).code, "NOT_FOUND", "ไม่พบ");
      await go(p, CI(w, w.S1)); await p.waitForSelector(tid("ticket-checkin-scope")); eq((await scan(p, w.k.KC)).code, "WRONG_EVENT", "งานอื่น");
      const we = await result(p); eq([we.entries, we.max, we.first], ["", "", ""], "WRONG_EVENT ไม่มีข้อมูลตั๋วงานอื่นใน data-* (m2)");
      await go(p, CI(w, "tke_nope_qc")); await p.waitForSelector(tid("ticket-checkin-event-missing")); eq([await count(p, tid("ticket-checkin-scope")), await p.$eval(tid("ticket-checkin-page"), (x: Any) => x.getAttribute("data-event"))], [0, ""], "?event= ผิด ⇒ แถบแจ้ง + เช็กอินทุกงาน (m1)");
      eq(await Promise.all([w.k.KN, w.k.KX, w.k.KV, w.k.KU, w.k.KC].map(async (c) => R(await adm(c)).entries)), [0, 0, 0, 0, 0], "ฐานไม่เปลี่ยน");
    } finally { await close(p); }
  });
  await st("B-11", "สิทธิ์: ผู้ขายอย่างเดียว (ไม่มี ticket.checkin.scan) ⇒ หน้าเช็กอินแถบดูอย่างเดียว ไม่มีฟอร์ม · เรียกตัวห่อ checkInAs ตรง (ทางเดียวที่ action ใช้) ⇒ FORBIDDEN ไม่แตะฐาน · เซสชันหมดระหว่างสแกน ⇒ \"เซสชันหมดอายุ — ล็อกอินใหม่\" (AUTH_REQUIRED · m3) ไม่ใช่ไม่ทราบผล · ฐานไม่เปลี่ยน", async () => {
    const w = world(); const p = await page(w, { who: "sell" });
    try {
      await go(p, CI(w)); await p.waitForSelector(tid("ticket-checkin-noperm")); eq(await count(p, tid("ticket-checkin-form")), 0, "ไม่มีฟอร์ม");
      const r = await svc("checkInAs", ctxOf(w, "sell"), { unitId: w.uA, code: w.k.K1c }); eq([r.ok, r.code], [false, "FORBIDDEN"], "FORBIDDEN"); eq(R(await adm(w.k.K1c)).entries, 0, "ฐานไม่เปลี่ยน");
      await shot1(p, "b8-08-noperm");
    } finally { await close(p); }
    const p2 = await page(w, { who: "scan" });
    try {
      await go(p2, CI(w)); await p2.waitForSelector(tid("ticket-checkin-code"));
      await pool.query(`DELETE FROM "Session" WHERE "userId" = $1 AND "userAgent" = 'k12b1bqc'`, [w.U.scan]);
      eq((await scan(p2, w.k.K1c)).code, "AUTH_REQUIRED", "เซสชันหมด");
      ok((await txt(p2, tid("ticket-checkin-last"))).includes("ล็อกอินใหม่"), "ข้อความล็อกอินใหม่"); eq(R(await adm(w.k.K1c)).entries, 0, "ฐานไม่เปลี่ยน");
    } finally { await close(p2); }
  });
  await st("B-12", "คำตอบหาย (ตัดคำตอบหลังเซิร์ฟเวอร์ทำแล้ว · CDP Fetch ขั้น Response) ⇒ \"ไม่ทราบผล\" + ข้อความกลาง (เข้าครั้งเดียว/หลายครั้ง · ไม่อ้างกันนับซ้ำ) · ฐานนับแล้ว 1 · สแกนใหม่ ⇒ ซ้ำ (ไม่นับเพิ่ม) · โฟกัสกลับ", async () => {
    const w = world(); const p = await page(w, { who: "scan" });
    try {
      await go(p, CI(w)); await p.waitForSelector(tid("ticket-checkin-code"));
      const cdp = await p.createCDPSession(); let cut = true;
      await cdp.send("Fetch.enable", { patterns: [{ urlPattern: "*", requestStage: "Response" }] });
      cdp.on("Fetch.requestPaused", (e: Any) => { const h = R(e.request?.headers); const isAction = e.request?.method === "POST" && Object.keys(h).some((k) => k.toLowerCase() === "next-action"); if (cut && isAction) { cut = false; void cdp.send("Fetch.failRequest", { requestId: e.requestId, errorReason: "ConnectionReset" }).catch(() => undefined); } else void cdp.send("Fetch.continueRequest", { requestId: e.requestId }).catch(() => undefined); });
      eq((await scan(p, w.k.K1c)).code, "UNKNOWN_RESULT", "ไม่ทราบผล"); const tu = await txt(p, tid("ticket-checkin-result")); ok(tu.includes("ไม่ทราบผล") && tu.includes("ตรวจจำนวนครั้งที่ใช้ก่อนสแกนใหม่") && !tu.includes("กันนับซ้ำ"), `ข้อความกลาง (จอยังไม่รู้ชนิดบัตร) ${tu}`);
      await sleep(500); eq([R(await adm(w.k.K1c)).entries, await focused(p)], [1, "ticket-checkin-code"], "เซิร์ฟเวอร์นับแล้ว + โฟกัส");
      await shot1(p, "b8-09-unknown");
      await cdp.send("Fetch.disable");
      eq((await scan(p, w.k.K1c)).code, "ALREADY", "สแกนใหม่ = ซ้ำ"); eq(R(await adm(w.k.K1c)).entries, 1, "ไม่นับเพิ่ม");
    } finally { await close(p); }
  });
  await st("B-13", "หนี้ b1a ข้อ 1: แผงรอบ S1 T10 (ขาย 3) ความจุ 45 + โควตาผู้ใหญ่ 1 ⇒ \"บันทึกได้บางส่วน\" แล้วภายใน 5 วิ ปุ่มบันทึกกดได้ (ไม่ disabled) และไม่ใช่ \"กำลังบันทึก…\" · กดซ้ำได้จริง (ผลตอบกลับใหม่)", async () => {
    const w = world(); const p = await page(w);
    try {
      await go(p, EVU(w, w.S1, `?tab=sessions&from=${TOM}&to=${TOM}&session=${w.s.T10}`)); await p.waitForSelector(tid("ticket-panel"));
      const ai = (await attrs(p, tid("ticket-panel-type"), ["type"])).map((r) => r.type).indexOf(w.S1t[0]); ok(ai >= 0, "แถวผู้ใหญ่");
      await setVal(p, tid("ticket-panel-capacity"), "45"); await setVal(p, tid("ticket-panel-type-quota"), "1", ai); await click(p, tid("ticket-panel-save"));
      await p.waitForSelector(tid("ticket-panel-partial"), { timeout: 30_000 }); const t0 = Date.now();
      await p.waitForFunction(() => { const b = document.querySelector('[data-testid="ticket-panel-save"]') as HTMLButtonElement | null; return !!b && !b.disabled && !/กำลังบันทึก/.test(b.innerText); }, { timeout: 5_000 }).catch(() => undefined);
      const st0 = await p.$eval(tid("ticket-panel-save"), (b: Any) => [b.disabled, b.innerText.trim()]); const ms = Date.now() - t0;
      eq(st0, [false, "บันทึก"], `ปุ่มหลังบันทึกบางส่วน (${ms} ms)`);
      eq(await n1(`SELECT capacity AS n FROM "TicketSession" WHERE id = $1`, [w.s.T10]), 45, "ความจุบันทึกแล้ว");
      await click(p, tid("ticket-panel-save")); await p.waitForSelector(`${tid("ticket-panel")} ${tid("ticket-error")}[data-code="QUOTA_BELOW_SOLD"]`, { timeout: 30_000 });
      await p.waitForFunction(() => { const b = document.querySelector('[data-testid="ticket-panel-save"]') as HTMLButtonElement | null; return !!b && !b.disabled; }, { timeout: 5_000 });
      console.log(`     ↳ ปุ่มกลับมากดได้หลัง ${ms} ms`);
    } finally { await close(p); }
  });
  await st("B-14", "หนี้ b1a ข้อ 2: แผง T17 (ไม่มีคนซื้อ) ดูช่วงพรุ่งนี้ วันเดียว · แก้เวลาไป +20 วัน ⇒ แผงยังอยู่ (รอบเดิม) · URL เลื่อนช่วงวันไปวันใหม่ · แถบ \"ย้ายรอบไป …\" · ฐาน startsAt ใหม่ · ลิงก์รอบนอกช่วง ⇒ แถบ ticket-panel-outside", async () => {
    const w = world(); const p = await page(w); const nd = addD(TODAY, 20);
    try {
      await go(p, EVU(w, w.S1, `?tab=sessions&from=${TOM}&to=${TOM}&session=${w.s.T17}`)); await p.waitForSelector(tid("ticket-panel-start"));
      await setVal(p, tid("ticket-panel-start"), `${nd}T17:00`); await setVal(p, tid("ticket-panel-end"), `${nd}T18:00`); await click(p, tid("ticket-panel-save"));
      await p.waitForSelector(tid("ticket-panel-moved"), { timeout: 30_000 }); await waitIdle(p);
      const u = new URL(p.url()); eq([u.searchParams.get("from"), u.searchParams.get("session"), await p.$eval(tid("ticket-panel"), (x: Any) => x.getAttribute("data-session"))], [nd, w.s.T17, w.s.T17], "แผงตามรอบ");
      ok((await txt(p, tid("ticket-panel-moved"))).includes(String(Number(nd.slice(8, 10)))), "วันที่ย้ายไป");
      eq(((R((await q(`SELECT "startsAt" FROM "TicketSession" WHERE id = $1`, [w.s.T17]))[0]).startsAt) as Date).toISOString(), TH(nd, "17:00").toISOString(), "ฐาน");
      await shot1(p, "b3-11-moved");
      await go(p, EVU(w, w.S1, `?tab=sessions&from=${TOM}&to=${TOM}&session=${w.s.T17}`)); await p.waitForSelector(tid("ticket-panel-outside")); eq(await count(p, tid("ticket-panel")), 0, "นอกช่วง = แถบแจ้ง");
    } finally { await close(p); }
  });
  await st("B-16", "M2: แผง T16 (ไม่มีคนซื้อ) แก้เวลาไป +30 วัน (นอกช่วงที่ดู) + ความจุ 33 ในครั้งเดียว · ขั้นความจุล้ม (ฉีดตัวกระตุ้นบนแถวรอบนี้ — ต่ำกว่าขายแล้วทำไม่ได้เพราะรอบที่มีคนซื้อแก้เวลาไม่ได้) ⇒ แถบ \"บันทึกได้บางส่วน\" (บันทึกแล้ว: เวลารอบ · ยังไม่ได้บันทึก: ความจุ) + แถบย้ายรอบ + ช่องความจุยังเป็น 33 · URL ย้ายไปวันใหม่ · ฐาน: เวลาใหม่ ความจุเดิม", async () => {
    const w = world(); const id = w.s.T16; const nd = addD(TODAY, 30); const before = R((await q(`SELECT capacity FROM "TicketSession" WHERE id = $1`, [id]))[0]).capacity; const p = await page(w);
    await pool.query(`CREATE OR REPLACE FUNCTION qc_k12b1b_capfail() RETURNS trigger LANGUAGE plpgsql AS $f$ BEGIN IF NEW.id = '${id.replace(/'/g, "")}' AND NEW.capacity IS DISTINCT FROM OLD.capacity THEN RAISE EXCEPTION 'qc_k12b1b_capfail'; END IF; RETURN NEW; END $f$`);
    await pool.query(`DROP TRIGGER IF EXISTS qc_k12b1b_capfail ON "TicketSession"`); await pool.query(`CREATE TRIGGER qc_k12b1b_capfail BEFORE UPDATE ON "TicketSession" FOR EACH ROW EXECUTE FUNCTION qc_k12b1b_capfail()`);
    try {
      await go(p, EVU(w, w.S1, `?tab=sessions&from=${TOM}&to=${TOM}&session=${id}`)); await p.waitForSelector(tid("ticket-panel-start"));
      await setVal(p, tid("ticket-panel-start"), `${nd}T16:00`); await setVal(p, tid("ticket-panel-end"), `${nd}T17:00`); await setVal(p, tid("ticket-panel-capacity"), "33"); await click(p, tid("ticket-panel-save"));
      await p.waitForSelector(tid("ticket-panel-partial"), { timeout: 45_000 }); await p.waitForSelector(tid("ticket-panel-moved"), { timeout: 30_000 }); await waitIdle(p); await sleep(500);
      const part = await txt(p, tid("ticket-panel-partial")); const saved = await p.$eval(`${tid("ticket-panel-partial")} [data-saved]`, (x: Any) => x.getAttribute("data-saved"));
      ok(part.includes("บันทึกได้บางส่วน") && (await txt(p, tid("ticket-panel-unsaved"))).includes("ความจุ"), `แถบบางส่วน ${part}`); eq(saved, "เวลารอบ/ปิดขาย", "บันทึกแล้ว = เวลา");
      const u = new URL(p.url()); eq([u.searchParams.get("from"), u.searchParams.get("moved"), await p.$eval(tid("ticket-panel"), (x: Any) => x.getAttribute("data-session")), await p.$eval(tid("ticket-panel-capacity"), (x: Any) => x.value)], [nd, id, id, "33"], "ย้ายรอบ + แผงเดิม + ค่าในช่องยังอยู่");
      const row = R((await q(`SELECT "startsAt", capacity FROM "TicketSession" WHERE id = $1`, [id]))[0]); eq([(row.startsAt as Date).toISOString(), row.capacity], [TH(nd, "16:00").toISOString(), before], "ฐาน: เวลาใหม่ ความจุเดิม");
      await shot1(p, "b3-12-moved-partial");
    } finally { await close(p); await pool.query(`DROP TRIGGER IF EXISTS qc_k12b1b_capfail ON "TicketSession"`).catch(() => undefined); await pool.query(`DROP FUNCTION IF EXISTS qc_k12b1b_capfail()`).catch(() => undefined); }
  });
  await st("B-15", "ภาพทุกฉาก b1b 360/1024/1440 (ไทย + อังกฤษ) ไม่มีเลื่อนแนวนอน · อังกฤษไม่มีคีย์ดิบ/อักษรไทยนอกข้อมูลร้าน · ไม่มี pageerror ทั้งชุด", async () => {
    const w = world();
    const scanAct = (code: string) => async (p: Any) => { await p.waitForSelector(tid("ticket-checkin-code")); await scan(p, code); };
    await shoot(w, "b1-01-list-od", L(w)); await shoot(w, "b1-03-create-od", L(w), { act: async (p) => { await click(p, tid("ticket-create-open")); await click(p, `${tid("ticket-create-mode-OPEN_DATED")} input`); } });
    await shoot(w, "b2-04-periods", EVU(w, w.OD)); await shoot(w, "b3-od-panel", EVU(w, w.OD, `?tab=sessions&session=${w.s.W2}`));
    await shoot(w, "b4-03-types-od", EVU(w, w.OD, "?tab=types"), { act: async (p) => { await click(p, `${tid("ticket-type-row")}[data-type="${w.ODt[0]}"] ${tid("ticket-type-edit")}`); await p.waitForSelector(tid("ticket-type-example")); } });
    await shoot(w, "b5-04-sell-od", EVU(w, w.OD, `?tab=sell&session=${w.s.W1}`), { act: async (p) => { await setVal(p, tid("ticket-sell-qty"), "2", 0); } });
    await shoot(w, "b8-01-pass", CI(w, w.S1), { who: "scan", act: async (p) => { await p.waitForSelector(tid("ticket-checkin-code")); const i = shotsTaken.length % 6; await scan(p, w.k[`KS${i}`]!); } });
    await shoot(w, "b8-02-multi", CI(w), { who: "scan", act: scanAct(w.k.KP) });
    await shoot(w, "b8-04-already", CI(w), { who: "scan", act: scanAct(w.k.K3) });
    await shoot(w, "b8-05-not-yet", CI(w), { who: "scan", act: scanAct(w.k.KN) });
    await shoot(w, "b8-06-expired", CI(w), { who: "scan", act: scanAct(w.k.KX) });
    for (const [n, u, act] of [["en-b1-list", L(w), undefined], ["en-b2-periods", EVU(w, w.OD), undefined], ["en-b5-sell-od", EVU(w, w.OD, `?tab=sell&session=${w.s.W1}`), undefined], ["en-b8-checkin", CI(w), scanAct(w.k.KN)], ["en-b8-multi", CI(w), scanAct(w.k.KP)]] as const) await shoot(w, n, u, { loc: "en", who: n.startsWith("en-b8") ? "scan" : "own", act });
    const shopText = ["บัตรผ่านอควาเรียม 3 วัน", "อควาเรียมรอบชมปกติ", "ชั้น 1 อาคารหลัก", "อาคารหลัก", "ผู้ใหญ่ 3 วัน", "บัตรช่างภาพ", "ผู้ใหญ่", "เด็ก", "คุณมาลัย ทองดี", "คุณช่างภาพ", "อควาเรียมอันดามัน (QC b1b)", "อควาเรียมอันดามัน", "ผู้ทดสอบ own", "ผู้ทดสอบ scan"].sort((a, b) => b.length - a.length);
    const p = await page(w, { loc: "en", who: "own" });
    try {
      for (const [u, scope] of [[EVU(w, w.OD), "ticket-event"], [EVU(w, w.OD, `?tab=sell&session=${w.s.W1}`), "ticket-event"], [EVU(w, w.OD, "?tab=types"), "ticket-event"], [CI(w), "ticket-checkin-page"]] as const) {
        await go(p, u); await p.waitForSelector(tid(scope));
        if (scope === "ticket-checkin-page") await scan(p, w.k.KN);
        const screen = String(await p.$eval(tid(scope), (e: Any) => e.innerText));
        ok(!/\b(err|panel|sell|types|period|checkin|law|tabs)\.[a-zA-Z]+/.test(screen), `คีย์ดิบ: ${screen.match(/\b(err|panel|sell|types|period|checkin|law|tabs)\.[a-zA-Z]+/)?.[0]}`);
        let rest = screen; for (const x of shopText) rest = rest.split(x).join(" ");
        eq(rest.split("\n").filter((l) => /[ก-ฺเ-๛]/.test(l)).slice(0, 5), [], `อักษรไทยบนจออังกฤษ (${u})`);
      }
    } finally { await close(p); }
    eq(shotsTaken.filter((s) => s.over !== 0), [], "ภาพล้นแนวนอน/ถ่ายไม่ได้");
    eq([...new Set(PAGE_ERRORS)], [], "pageerror ระหว่างทั้งชุด");
    ok(shotsTaken.length >= 45, `ภาพ ${shotsTaken.length}`);
  });

  // ═══════════════ E ปิดท้าย ═══════════════
  console.log("\n── E: ปิดท้าย ──");
  if (KEEP && W) { console.log(`KEEP ${JSON.stringify({ slugA: W.slugA, tA: W.tA, U: W.U, S1: W.S1, OD: W.OD, s: W.s, k: W.k })}`); exit = 0; throw new Error("KEEP"); }
  await st("E-1", "ลบร้านชั่วคราว ⇒ ไม่เหลือร้าน/ผู้ใช้/อีเวนต์ของชุด", async () => {
    if (!W) throw new SkipErr("ไม่ได้สร้างฟิกซ์เจอร์"); const t = W.tA;
    if (BR) { await BR.close().catch(() => undefined); BR = null; }
    await cleanup();
    eq([await n1(`SELECT count(*)::int n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]), await n1(`SELECT count(*)::int n FROM "TicketEvent" WHERE "tenantId" = $1`, [t]), await n1(`SELECT count(*)::int n FROM "User" WHERE email LIKE $1`, [`${EMAIL}%`])], [0, 0, 0], "ค้าง");
  });
  exit = cks.some((c) => !c.ok) ? 1 : 0;
} catch (e) {
  if (!(KEEP && e instanceof Error && e.message === "KEEP")) { console.log(`  💥 ${errMsg(e)} ${e instanceof Error ? String(e.stack).split("\n").slice(1, 5).join(" | ") : ""}`); cks.push({ id: "FATAL", ok: false }); }
} finally {
  if (BR) await BR.close().catch(() => undefined);
  if (!KEEP) try { await cleanup(); const left = (await q(`SELECT 1 FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).length; console.log(`  🧹 ล้างข้อมูลชุดนี้แล้ว (ร้านค้าง ${left})`); } catch (e) { console.log(`  ⚠️ ล้าง: ${errMsg(e)}`); }
  try { const m = R(await import("@/lib/core/db")); const p = R(m.prisma); if (typeof p.$disconnect === "function") await (p.$disconnect as AnyFn).call(p); } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const passed = cks.filter((c) => c.ok && !c.skip).length, failed = cks.filter((c) => !c.ok).map((c) => c.id), skipped = cks.filter((c) => c.skip).map((c) => c.id);
console.log(`\n${LABEL}: ${passed}/${cks.length} ผ่าน${skipped.length ? ` · ข้าม ${skipped.join(", ")}` : ""}${failed.length ? ` · แดง ${failed.join(", ")}` : ""}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed, skipped })}`);
process.exit(exit || (failed.length ? 1 : 0));
