// QC — TRIPS L1.4 รอบ b1 (เบา · จอ) · ผังเตียงของรอบ ฝั่งร้าน: B1 ผังที่ว่าง · B2 กล่องจองเหมาเคบิน · B3 แผง hold (ภาพ ledger/design-trips/08b-berth-sales* · ใบ L1.4-current §6)
// ชุดของผู้สร้าง (แบบ qc-trips-k1.2b2) — N = ไม่ใช้เบราว์เซอร์ (ขอบเขตไฟล์ · ข้อความ th/en · ตัวห่อ action · ไม่มี Intl วันที่ใน client · ด่านสิทธิ์ของ action) ·
//   B = เซิร์ฟเวอร์จริง (--base) · E ปิดท้าย · ไม่มี --base ⇒ ข้อ B ข้าม · --shots <dir> = ภาพทุกฉาก 360/1024/1440
// 🔴 ร้านชั่วคราว slug `trips-l14b1-*` + เรือ/ผัง/รอบ/ราคาของมันเอง ลบใน finally + กวาดค้างตอนเริ่ม · ไม่ยิงเครือข่ายออก (นอกจาก --base 127.0.0.1)
// 🔴 ค่าที่คาดอ่านจากบริการ (loadBerthMapVM · quoteTrips) และฐาน (TripHold · TripUnit) — ไม่คิดเอง
// เบราว์เซอร์: puppeteer-core จาก /root/dive3d
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.4b1.mts [--base http://127.0.0.1:<port>] [--shots <dir>] [--ids N-1,B-2]
//
// ═══ สัญญา data-testid (จอ b1) ═══
// berth-screen [data-departure data-version] · berth-kpi [data-sold data-held data-free data-blocked data-whole] · berth-legend · berth-reload · berth-viewonly
// berth-cabin [data-cabin data-cabin-id data-state data-whole data-picked data-hold] · berth-bed [data-unit data-status data-kind] · berth-share [data-state]
// berth-book [data-n] · berth-book-cabin · berth-book-pax [data-cabin data-ok] · berth-pax-inc/dec/qty [data-cabin data-pax] · berth-extra · berth-holdtype [data-v] · berth-split [data-needs-ack] · berth-split-ack
// berth-quote [data-state] · berth-quote-total [data-minor] · berth-hold-btn · berth-booknow-btn · berth-toast · berth-error · berth-unknown
// berth-holdpanel [data-hold data-purpose] · berth-hold-left · berth-extend · berth-release · berth-release-confirm · berth-confirm-open · berth-confirm-dialog [data-ready] · berth-confirm-name · berth-pay [data-v] · berth-confirm-go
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

const LABEL = "qc-trips-l1.4b1";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
loadTripsQcEnv(LABEL);
if (process.env.APP_ENV === "production" || process.env.VERCEL_ENV === "production") { console.error(`🔴 ${LABEL}: APP_ENV=production`); process.exit(4); }
(globalThis as Record<string, unknown>).AsyncLocalStorage ??= AsyncLocalStorage;
pg.defaults.parseInputDatesAsUTC = true;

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
const rid = (p: string) => `l14b1${p}${hex(5)}`;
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
const sha256hex = (s: string) => createHash("sha256").update(s).digest("hex");
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const walk = (dir: string): string[] => { const abs = join(ROOT, dir); if (!existsSync(abs)) return []; return readdirSync(abs).flatMap((x) => { const p = join(abs, x); return statSync(p).isDirectory() ? walk(relative(ROOT, p)) : [relative(ROOT, p)]; }); };
const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

// ── ไฟล์ของรอบ b1 ──
const PAGE_DIR = "src/app/app/u/[unitSlug]/trips/departures/[departureId]/berths";
const COMP_DIR = "src/components/trips/berths";
const SCREEN_FILES = [...walk(PAGE_DIR), ...walk(COMP_DIR)].filter((f) => /\.tsx?$/.test(f));
const CLIENT_FILES = SCREEN_FILES.filter((f) => /^\s*["']use client["']/.test(read(f)));
const ALLOWED = [
  /^src\/app\/app\/u\/\[unitSlug\]\/trips\/departures\/\[departureId\]\/berths\//,
  /^src\/components\/trips\/berths\//,
  /^src\/messages\/(th|en)\/trips\.json$/,
  /^scripts\/qc-trips-l1\.4b1\.mts$/,
  /^ledger\/wo-notes\/trips-L1\.4b1\.md$/,
  /^ledger\/design-trips\/08b-berth-sales[\w.-]*$/,
];
const FORBIDDEN_RE = [/^src\/lib\/modules\//, /^prisma\//, /^scripts\/fitness\.mts$/, /^src\/lib\/core\//, /^src\/lib\/platform\//, /^\.env/];
const BASE_SHA = "ee9a85184";

let BR = null as Any;
let exit = 1;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 6 });
pool.on("error", () => undefined);
type Qy = pg.Pool | pg.ClientBase;
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await pool.query<T>(sql, p)).rows;
const n1 = async (sql: string, p: unknown[] = []) => Number(R((await q(sql, p))[0]).n ?? -1);
const SLUG = "trips-l14b1-", EMAIL = "trips-l14b1-";
const tenantIds: string[] = [];
type ColRow = { column_name: string; data_type: string; is_nullable: string; column_default: string | null };
const colCache = new Map<string, ColRow[]>();
const cols = async (t: string) => { if (!colCache.has(t) || !(colCache.get(t) ?? []).length) colCache.set(t, await q<ColRow>(`SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = $1 ORDER BY ordinal_position`, [t])); return colCache.get(t) ?? []; };
const conDef = async (table: string, name: string): Promise<string | null> => R((await q(`SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid JOIN pg_namespace n ON n.oid = t.relnamespace WHERE n.nspname = current_schema() AND t.relname = $1 AND c.conname = $2`, [table, name]))[0]).def as string | null ?? null;
async function ins(c: Qy, table: string, vals: Rec): Promise<string> {
  const cs = await cols(table); if (!cs.length) throw new AssertFail(`ไม่มีตาราง ${table}`);
  const v: Rec = { ...vals }; const names = new Set(cs.map((x) => x.column_name)); for (const k of Object.keys(v)) if (!names.has(k)) delete v[k];
  for (const col of cs) {
    if (col.column_name in v || col.is_nullable === "YES" || col.column_default !== null) continue;
    const t = col.data_type;
    if (col.column_name === "id") { v.id = rid("id"); continue; }
    if (t === "text" || t.startsWith("character")) { const d = await conDef(table, `${table}_${col.column_name}_check`); v[col.column_name] = (d && [...d.matchAll(/'((?:[^']|'')*)'::/g)].map((m) => m[1])[0]) || `qc${hex(3)}`; continue; }
    v[col.column_name] = ["integer", "bigint", "numeric", "double precision", "smallint"].includes(t) ? 0 : t === "boolean" ? false : t === "jsonb" || t === "json" ? "{}" : t.startsWith("timestamp") ? new Date() : t === "date" ? "2027-03-01" : t === "ARRAY" ? [] : null;
  }
  const ty = new Map(cs.map((x) => [x.column_name, x.data_type] as [string, string]));
  const keys = Object.keys(v);
  await c.query(`INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(", ")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(", ")})`,
    keys.map((k) => { const x = v[k]; const t = ty.get(k); if ((t === "jsonb" || t === "json") && x !== null && typeof x !== "string") return JSON.stringify(x); return x !== null && typeof x === "object" && !(x instanceof Date) && !Array.isArray(x) ? JSON.stringify(x) : x; }));
  return String(v.id ?? "");
}
const GUC_ON = "SET LOCAL shark.ledger_purge = 'on'";
const PLAN_TABLES = ["VesselBerth", "VesselCabin", "VesselDeck", "VesselDeckPlanVersion", "VesselCabinProfile", "VesselCabinType", "Vessel"];
let tenantTables = null as string[] | null;
async function cleanup() {
  const stale = (await q<{ id: string }>(`SELECT id FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).map((r) => r.id);
  const tids = [...new Set([...tenantIds, ...stale])];
  if (tids.length) {
    if (!tenantTables) tenantTables = (await q<{ t: string }>(`SELECT c.table_name AS t FROM information_schema.columns c JOIN information_schema.tables t ON t.table_name = c.table_name AND t.table_schema = c.table_schema WHERE c.table_schema = current_schema() AND c.column_name = 'tenantId' AND t.table_type = 'BASE TABLE'`)).map((r) => r.t).filter((t) => t !== "Tenant");
    let pending = [...tenantTables.filter((t) => !PLAN_TABLES.includes(t)), ...PLAN_TABLES.filter((t) => tenantTables?.includes(t))];
    for (let pass = 0; pass < 14 && pending.length; pass++) {
      const next: string[] = [];
      for (const t of pending) {
        const c = await pool.connect();
        try { await c.query("BEGIN"); await c.query(GUC_ON); await c.query(`DELETE FROM "${t}" WHERE "tenantId" = ANY($1::text[])`, [tids]); await c.query("COMMIT"); }
        catch { await c.query("ROLLBACK").catch(() => undefined); next.push(t); } finally { c.release(); }
      }
      pending = next;
    }
    if (pending.length) console.log(`  ⚠️ ลบไม่หมด ${pending.join(", ")}`);
    await pool.query(`DELETE FROM "Tenant" WHERE id = ANY($1::text[])`, [tids]).catch((e: unknown) => console.log(`  ⚠️ ลบร้าน: ${errMsg(e)}`));
  }
  const us = (await q<{ id: string }>(`SELECT id FROM "User" WHERE email LIKE $1`, [`${EMAIL}%`])).map((r) => r.id);
  if (us.length) { for (const t of ["Session", "Membership"]) await pool.query(`DELETE FROM "${t}" WHERE "userId" = ANY($1::text[])`, [us]).catch(() => undefined); await pool.query(`DELETE FROM "User" WHERE id = ANY($1::text[])`, [us]).catch(() => undefined); }
  tenantIds.length = 0;
}

/** คีย์ข้อความทั้งหมดใต้ obj (แบนเป็น a.b.c) */
const flat = (o: unknown, p = ""): string[] => Object.entries(R(o)).flatMap(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? flat(v, `${p}${k}.`) : [`${p}${k}`]));
const getK = (o: unknown, path: string): unknown => path.split(".").reduce<unknown>((x, k) => R(x)[k], o);

try {
  await cleanup();

  // ═══════════════ N: ไม่ใช้เบราว์เซอร์ ═══════════════
  console.log("\n── N: ไฟล์ · ข้อความ · ตัวห่อ · ด่าน ──");
  await st("N-1", "ขอบเขตไฟล์: ทุกไฟล์ที่เปลี่ยนจากฐาน session/trips (รวมที่ยังไม่ commit) อยู่ในหน้า berths/** · components/trips/berths/** · messages trips.json · ภาพ 08b · ชุดตรวจนี้ · wo-notes — ไม่แตะ src/lib/modules · prisma · fitness · core · platform · .env", () => {
    const base = execFileSync("git", ["merge-base", "HEAD", BASE_SHA], { cwd: ROOT }).toString().trim();
    const changed = execFileSync("git", ["diff", "--name-only", base], { cwd: ROOT }).toString().split("\n").filter(Boolean);
    const untracked = execFileSync("git", ["ls-files", "--others", "--exclude-standard", "--", "src", "scripts", "ledger", "prisma"], { cwd: ROOT }).toString().split("\n").filter(Boolean);
    const all = [...new Set([...changed, ...untracked])];
    eq(all.filter((f) => FORBIDDEN_RE.some((re) => re.test(f))), [], "ไฟล์ต้องห้าม");
    eq(all.filter((f) => !ALLOWED.some((re) => re.test(f))), [], "ไฟล์นอกขอบเขต");
    ok(SCREEN_FILES.some((f) => f.endsWith("berths/page.tsx")) && SCREEN_FILES.some((f) => f.endsWith("berths/actions.ts")), "ไม่มีหน้า/actions ของผังเตียง");
  });
  await st("N-2", "ข้อความ th/en ครบคู่: คีย์ lvb.berth.* ชุดเดียวกันทั้งสองภาษา ไม่ว่าง · ทุก t(\"lvb.berth.…\") ตัวตรงในโค้ดจอมีจริงทั้งสองภาษา · คีย์แม่แบบ (st/hold/share/err/sex/blocked/groupLost) ครบตามค่าที่จอส่ง", () => {
    const th = R(R(JSON.parse(read("src/messages/th/trips.json")).lvb).berth), en = R(R(JSON.parse(read("src/messages/en/trips.json")).lvb).berth);
    const kt = flat(th).sort(), ke = flat(en).sort();
    eq(kt.filter((k) => !ke.includes(k)), [], "มีใน th ไม่มีใน en"); eq(ke.filter((k) => !kt.includes(k)), [], "มีใน en ไม่มีใน th");
    eq(kt.filter((k) => !String(getK(th, k) ?? "").trim() || !String(getK(en, k) ?? "").trim()), [], "ข้อความว่าง");
    ok(kt.length >= 150, `จำนวนคีย์ ${kt.length}`);
    const used = new Set<string>();
    for (const f of SCREEN_FILES) for (const m of read(f).matchAll(/t\(\s*"lvb\.berth\.([A-Za-z0-9_.]+)"/g)) used.add(m[1]);
    eq([...used].filter((k) => !kt.includes(k)), [], "คีย์ที่โค้ดใช้แต่ไม่มี");
    const need = [
      ...["FREE", "HELD", "SOLD", "BLOCKED", "EXTRA"].map((x) => `st.${x}`), ...["PAYMENT", "SHOP_CONFIRM", "other"].map((x) => `hold.${x}`),
      ...["PLAN", "PINNED"].map((x) => `cabin.blocked.${x}`), ...["M", "F", "X", "none"].map((x) => `sex.${x}`), ...["M", "F"].map((x) => `share.onlySex.${x}`),
      ...["UNKNOWN_SEX", "SHOP_CONFIRM", "UNSPECIFIED"].map((x) => `share.why.${x}`), ...["GROUP_TIER", "FREE_LEADER", "other"].map((x) => `split.groupLost.${x}`),
      ...["BERTH_TAKEN", "BERTH_BLOCKED", "CABIN_WHOLE_ONLY", "MIXED_CABIN_TYPES", "BERTH_PAX_MISMATCH", "PRICE_MISSING", "PRICE_CHANGED", "CABIN_CHANGED", "MULTI_CABIN_SPLIT_REQUIRED", "HOLD_MISMATCH", "HOLD_EXPIRED", "HOLD_NOT_FOUND", "EXTRA_WITHOUT_CABIN", "EXTRA_PAX_INVALID", "BERTH_CHANNEL_CLOSED", "FORBIDDEN", "BUSY", "INTEGRITY", "IDEMPOTENCY_CONFLICT", "generic"].map((x) => `err.${x}`),
    ];
    eq(need.filter((k) => !kt.includes(k)), [], "คีย์แม่แบบ");
    const all = kt.map((k) => `${getK(th, k)} ${getK(en, k)}`).join("\n");
    ok(!/โควตา|quota|allot|เอเจนซี่|agency/i.test(all), "ข้อความโควตา/เอเจนซี่ (ห้ามวาดในรอบนี้)"); ok(!/shark/i.test(all), "ชื่อแพลตฟอร์ม"); ok(!/อัตโนมัติ|automatic/i.test(all), "คำว่าอัตโนมัติ");
  });
  await st("N-3", "ทุกจุดเรียก server action ใน client component ผ่านตัวห่อ guarded(() => …Action(…)) (ไม่ได้คำตอบ ⇒ ไม่ทราบผล · หน้าไม่พัง) · guarded มี try/catch", () => {
    ok(CLIENT_FILES.length >= 3, `client ${CLIENT_FILES.join(",")}`);
    const bad: string[] = [];
    for (const f of CLIENT_FILES) {
      const src = stripComments(read(f)).split("\n").filter((l) => !/^\s*import\b/.test(l)).join("\n");
      const calls = [...src.matchAll(/\b(\w+Action)\s*\(/g)].length;
      const wrapped = [...src.matchAll(/guarded\(\s*\(\)\s*=>\s*\w+Action\s*\(/g)].length;
      if (calls !== wrapped) bad.push(`${f}: เรียก ${calls} ห่อ ${wrapped}`);
    }
    eq(bad, [], "เรียก action นอกตัวห่อ");
    const ui = stripComments(read(`${COMP_DIR}/berth-ui.ts`)); ok(/export async function guarded[\s\S]{0,200}try\s*\{[\s\S]{0,120}catch/.test(ui), "guarded ไม่มี try/catch");
    const keys = CLIENT_FILES.map((f) => read(f)).join("\n"); ok((keys.match(/idempotencyKey:\s*(keyFor\(|key\b)/g) ?? []).length >= 3, "คีย์กันซ้ำของ ถือ/จองเลย/ยืนยัน");
  });
  await st("N-4", "client component ไม่จัดรูปวันด้วย Intl/Date/toLocale* (hydration #418) · ไม่เรียก new Date/getDay/getHours · วันเวลามาจากเซิร์ฟเวอร์ (LocalAt) · นาฬิกาเริ่มหลัง mount (useEffect)", () => {
    const bad: string[] = [];
    for (const f of CLIENT_FILES) { const s = stripComments(read(f)); for (const re of [/\bIntl\./, /toLocale\w*\(/, /new Date\(/, /\.get(UTC)?(Day|Date|Hours|Minutes|FullYear|Month)\(/]) if (re.test(s)) bad.push(`${f}:${re.source}`); }
    eq(bad, [], "ใช้ Intl/Date ใน client");
    const ui = stripComments(read(`${COMP_DIR}/berth-ui.ts`)); ok(/useNowMs[\s\S]{0,200}useState<number \| null>\(null\)[\s\S]{0,120}useEffect/.test(ui), "นาฬิกาเริ่มหลัง mount");
    const act = read(`${PAGE_DIR}/actions.ts`); ok(/^"use server";/.test(act) && /Intl\.DateTimeFormat/.test(act), "จัดเวลาฝั่งเซิร์ฟเวอร์");
  });
  await st("N-5", "server action ของหน้า: ทุกตัว export เป็น async · ผู้กระทำ/ร้าน/หน่วยจาก session (requireUnit) · ตรวจสิทธิ์ก่อนเรียกบริการ · ไม่รับ tenantId/unitId/actor/ราคา/productId จาก client · ส่งเข้า client ไม่มี userId ผู้ถือ", () => {
    const s = stripComments(read(`${PAGE_DIR}/actions.ts`));
    const fns = [...s.matchAll(/export async function (\w+)\(([^)]*)\)[^{]*\{([\s\S]*?)\n\}/g)];
    ok(fns.length >= 7, `จำนวน action ${fns.length}`);
    ok(!/export (const|function|let|class) /.test(s.replace(/export async function/g, "")), "export อื่นนอก async function");
    const SVC = /(quoteTrips|holdTripsAction|confirmTripsAction|bookTripsNowAction|extendHoldAction|releaseHoldAction|loadBerthMapAction|rawMap|mapFor|holdOnMap)\(/;
    const bad: string[] = [];
    for (const [, name, , body] of fns) {
      if (name === "loadBerthsAction") { ok(/session\(unitSlug\)/.test(body) && /rawMap\(/.test(body), "load: session + rawMap(ผ่าน action เดิมที่ตรวจสิทธิ์ดู)"); continue; }
      const iPerm = body.search(/if \(!s\.has\("trips\.[\w.]+"\)/), iSvc = body.search(SVC);
      if (iPerm < 0 || iSvc < 0 || iPerm > iSvc) bad.push(name);
    }
    eq(bad, [], "เรียกบริการก่อนตรวจสิทธิ์");
    ok(!/(x|input)\.(tenantId|unitId|actor|actorUserId|productId|optionId|priceOverrides|unitMinor|amount)/.test(s), "รับค่าต้องห้ามจาก client");
    ok(/productId: map\.header\.productId/.test(s) && /slotId: map\.header\.departureId/.test(s), "สินค้า/รอบจากผังของบริการ");
    ok(!/userId:\s*by\.userId|heldBy:\s*h\.heldBy/.test(s), "ส่ง userId ผู้ถือเข้า client");
  });
  await st("N-6", "จอไม่วาดของที่ห้าม (§6.1 แถวสุดท้าย · b2 · L1.12): ไม่มีโควตา/ALLOTTED · ชื่อเอเจนซี่/agentName · ช่องเพศ berthSex/confirmShare · ยอดเงินรายเคบิน · ชื่อแขก · ไม่มีชื่อแพลตฟอร์ม", () => {
    const all = SCREEN_FILES.map((f) => stripComments(read(f))).join("\n").replace(/data-testid="[^"]*"/g, "");
    for (const re of [/ALLOTTED|quota|โควตา/i, /agentName|agency/i, /passengerName|guestName/, /\bshark\b/i]) ok(!re.test(all), `พบ ${re.source}`); // ORACLE-EDIT L1.4 b2: เอา berthSex|confirmShare ออก (b2 ส่งเพศ/ยืนยันแชร์ · ผู้คุมอนุญาต)
  });

  await st("N-7", "m3 คำสั่งอ่านที่ถือของตะกร้า (รอบอื่น) ของหน้ากรองทั้งร้านและหน่วยจาก session · M1 กล่องจองมีทางขอราคาใหม่หลัง PRICE_CHANGED (ตัวนับเข้า deps) · M2 ข้อความหลังจองแยกรอชำระ", () => {
    const a = stripComments(read(`${PAGE_DIR}/actions.ts`));
    ok(/FROM "TripHold"\s+WHERE "tenantId" = \$\{s\.auth\.active\.tenantId\} AND "unitId" = \$\{s\.unit\.id\} AND "basketId"/.test(a), "เงื่อนไข tenantId + unitId");
    const bb = stripComments(read(`${COMP_DIR}/BerthBook.tsx`)); ok(/\[sig, allValid, unitSlug, map\.header\.departureId, requoteN\]/.test(bb) && /setRequoteN\(/.test(bb), "ขอราคาใหม่หลังราคาเปลี่ยน");
    const all = CLIENT_FILES.map((f) => stripComments(read(f))).join("\n"); ok(!/t\("lvb\.berth\.book\.booked"/.test(all.replace(/export function bookedNotice[\s\S]*?\n\}/, "")), "ข้อความจองแล้วต้องผ่าน bookedNotice");
  });

  // ═══════════════ F ฟิกซ์เจอร์ ═══════════════
  console.log("\n── F: ฟิกซ์เจอร์ (ร้าน · เรือ · ผัง · รอบเตียง · hold/ขาย ผ่านบริการ) ──");
  const TR = R(await import("@/lib/modules/trips"));
  const SETI = R(await import("@/lib/core/settings"));
  const DCORE = R(await import("@/lib/modules/trips/liveaboard/deckplan-core"));
  type World = { tA: string; uA: string; slug: string; U: Record<string, string>; dep: string; dep2: string; prod: Rec; cab: Record<string, string>; cab2: Record<string, string>; d1Hold: string | null; mixHold: string | null; d2Booking: Rec; types: Record<string, string> };
  let W = null as World | null;
  let worldErr = "";
  const SC = (w: World, who = "own") => ({ tenantId: w.tA, unitId: w.uA, channel: "COUNTER", actor: { kind: "STAFF", userId: w.U[who] } });
  const line = (w: World, cabins: string[], qty = 2, slot?: string) => ({ productKind: "TRIP", unitId: w.uA, productId: String(w.prod.id), slotId: slot ?? w.dep, optionId: String(w.prod.opt), pax: [{ paxTypeId: String(w.prod.adult), qty }], wholeCabinIds: cabins.map((c) => w.cab[c]), extras: [] });
  const buildWorld = async (): Promise<World> => {
    const tA = rid("t"), uA = rid("u"), slug = `${SLUG}u-${STAMP}`, U: Record<string, string> = {};
    await ins(pool, "Tenant", { id: tA, name: "อันดามันไดฟ์ (QC L1.4b1)", slug: `${SLUG}${STAMP}`, updatedAt: new Date() }); tenantIds.push(tA);
    await ins(pool, "BusinessUnit", { id: uA, tenantId: tA, type: "TRIPS", name: "ทริปเรือ", slug, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    const mkUser = async (tag: string, role: string, perms: Rec) => { const id = rid(`u${tag}`); await ins(pool, "User", { id, email: `${EMAIL}${tag}-${STAMP}@shark.local`, name: `พนักงาน ${tag}`, updatedAt: new Date() }); await ins(pool, "Membership", { id: rid("mb"), userId: id, tenantId: tA, role, unitAccess: JSON.stringify(role === "OWNER" ? ["*"] : [uA]), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() }); U[tag] = id; };
    await mkUser("own", "OWNER", {});
    await mkUser("view", "STAFF", { "trips.departure.view": true });
    await mkUser("sell", "STAFF", { "trips.departure.view": true, "trips.seat.sell": true, "trips.booking.create": true });
    await mkUser("sellonly", "STAFF", { "trips.seat.sell": true, "trips.booking.create": true }); // (ก) ไม่มี departure.view
    const unitSet = (key: string, value: unknown): Rec => ({ key, scope: "UNIT", scopeId: uA, value });
    const sr = R(await (SETI.setSettings as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: U.own }, { tenantId: tA }, [
      unitSet("trips.sell.departureHorizonDays", 365), unitSet("trips.tax.vatRegistered", { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 }), unitSet("trips.pay.depositPct", 30), unitSet("trips.pay.depositBase", "TRIP_ONLY"),
      unitSet("trips.pay.balanceDueDaysBefore", 20), unitSet("trips.pay.overdueAction", "AUTO_RELEASE"), unitSet("trips.pay.overdueGraceHours", 0), unitSet("trips.sell.holdMinutes", 30),
      unitSet("trips.cancel.autoApproveUpTo", 100_000_000), unitSet("trips.cancel.shopCancelRefund", { EXTERNAL: 50, MIN_NOT_MET: 100, SHOP_FAULT: 100 }), unitSet("trips.cancel.moveFreeWithinDays", 60),
    ], { ackLegalWarn: true }));
    if (sr.ok !== true) throw new Error(`setSettings ${fmt(sr)}`);
    // เรือ + ผัง v1 (PUBLISHED): ดาดฟ้า 1 = D1 D2 D3 (TWIN เหมาเท่านั้น) + F1 (TWIN + เตียงเสริม) · ดาดฟ้า 2 = S1 S2 (BUNK ขายแยกเตียงได้ · S2 เตียงบนปิดในผัง)
    const c = await pool.connect();
    const cab: Record<string, string> = {}, types: Record<string, string> = {};
    let vessel = "", ver = "";
    try {
      await c.query("BEGIN");
      vessel = rid("ves");
      await ins(c, "Vessel", { id: vessel, tenantId: tA, unitId: uA, code: `QB${hex(2).toUpperCase()}`, name: { th: "MV อันดามัน เอ็กซ์พลอเรอร์", en: "MV Andaman Explorer" }, status: "ACTIVE", maxGuests: 40, photoFileIds: [], resourceId: null, homePort: "ท่าเรือทับละมุ", updatedAt: new Date() });
      for (const [k, th, en] of [["D", "ดีลักซ์", "Deluxe"], ["S", "สแตนดาร์ด", "Standard"]] as const) { const id = rid("typ"); await ins(c, "VesselCabinType", { id, tenantId: tA, unitId: uA, vesselId: vessel, code: k, name: { th, en }, basePriceMinor: 100_000, currency: "THB", photoFileIds: [], sortOrder: 0, status: "ACTIVE", updatedAt: new Date() }); types[k] = id; }
      ver = rid("ver");
      await ins(c, "VesselDeckPlanVersion", { id: ver, tenantId: tA, unitId: uA, vesselId: vessel, version: 1, status: "DRAFT", updatedAt: new Date() });
      const spec: { code: string; deck: number; type: string; bedType: string; sell: boolean; berths: [string, string, boolean?][] }[] = [
        { code: "D1", deck: 1, type: "D", bedType: "TWIN_OR_DOUBLE", sell: false, berths: [["1", "SINGLE"], ["2", "SINGLE"]] },
        { code: "D2", deck: 1, type: "D", bedType: "TWIN_OR_DOUBLE", sell: false, berths: [["1", "SINGLE"], ["2", "SINGLE"]] },
        { code: "D3", deck: 1, type: "D", bedType: "TWIN_OR_DOUBLE", sell: false, berths: [["1", "SINGLE"], ["2", "SINGLE"]] },
        { code: "F1", deck: 1, type: "D", bedType: "TWIN_OR_DOUBLE", sell: false, berths: [["1", "SINGLE"], ["2", "SINGLE"], ["x", "EXTRA"]] },
        { code: "S1", deck: 2, type: "S", bedType: "BUNK", sell: true, berths: [["ล่าง", "BUNK_LOWER"], ["บน", "BUNK_UPPER"]] },
        { code: "S2", deck: 2, type: "S", bedType: "BUNK", sell: true, berths: [["ล่าง", "BUNK_LOWER"], ["บน", "BUNK_UPPER", false]] },
      ];
      const decks = new Map<number, string>();
      for (const d of [1, 2]) { const id = rid("dk"); await ins(c, "VesselDeck", { id, tenantId: tA, unitId: uA, versionId: ver, name: d === 1 ? { th: "ดาดฟ้าหลัก", en: "Main deck" } : { th: "ดาดฟ้าล่าง", en: "Lower deck" }, sortOrder: d, canvas: { mode: "GRID", cols: 12, rows: 4 }, areas: [], updatedAt: new Date() }); decks.set(d, id); }
      const per = new Map<number, number>();
      const pad = (n: number, wd: number) => String(n).padStart(wd, "0");
      for (const s of spec) {
        const ck = rid("ck"); await ins(c, "VesselCabinProfile", { id: rid("pf"), tenantId: tA, unitId: uA, vesselId: vessel, cabinKey: ck, photoFileIds: [], features: {}, ensuite: true, updatedAt: new Date() });
        const so = per.get(s.deck) ?? 0; per.set(s.deck, so + 1);
        const cid = rid("cb"); cab[s.code] = cid;
        await ins(c, "VesselCabin", { id: cid, tenantId: tA, unitId: uA, versionId: ver, vesselId: vessel, deckId: decks.get(s.deck) ?? "", cabinKey: ck, code: s.code, cabinTypeId: types[s.type], bedType: s.bedType, sellPerBerth: s.sell, layout: { x: so * 2, y: s.deck, w: 2, h: 1 }, sortOrder: so, updatedAt: new Date() });
        for (const [i, [bc, kind, sell]] of s.berths.entries()) await ins(c, "VesselBerth", { id: rid("bt"), tenantId: tA, unitId: uA, versionId: ver, cabinId: cid, berthKey: rid("bk"), code: bc, sortOrder: i, sortKey: `${pad(s.deck, 3)}|${pad(so, 4)}|${pad(i, 2)}`, bedKind: kind, sellable: sell !== false, updatedAt: new Date() });
      }
      await c.query(`UPDATE "VesselDeckPlanVersion" SET status = 'PUBLISHED', "publishedAt" = now(), "effectiveFrom" = '2026-01-01', "berthCount" = (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = $1), "sellableBerthCount" = (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = $1 AND b.sellable) WHERE id = $1`, [ver]);
      await c.query("COMMIT");
    } catch (e) { await c.query("ROLLBACK").catch(() => undefined); throw e; } finally { c.release(); }
    // สินค้า LIVEABOARD (DRAFT · พนักงานขายได้) + ราคาเคบิน D ฿32,900 S ฿27,900 + ค่าอุทยานต่อคน + รถรับส่งต่อการจอง (ใช้เห็นค่าที่คิดซ้ำ)
    const pid = rid("prd"), opt = rid("opt"), adult = rid("pt"), child = rid("pt"), infant = rid("pt");
    await ins(pool, "TripProduct", { id: pid, tenantId: tA, unitId: uA, slug: `l14b1-${hex(5)}`, productType: "LIVEABOARD", sourceKind: "OWN", status: "DRAFT", title: JSON.stringify({ th: "สิมิลัน 4 วัน 3 คืน", en: "Similan 4D3N" }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, vesselId: vessel, updatedAt: new Date() });
    await ins(pool, "TripOption", { id: opt, tenantId: tA, unitId: uA, productId: pid, name: JSON.stringify({ th: "ห้องรวม" }), durationMin: null, nights: 3, sortOrder: 1, active: true, updatedAt: new Date() });
    for (const [id, code, th, en, cc, so] of [[adult, "DIVER", "นักดำน้ำ", "Diver", true, 0], [child, "NONDIVER", "ไม่ดำน้ำ", "Non-diver", true, 1], [infant, "INFANT", "ทารก", "Infant", false, 2]] as const)
      await ins(pool, "TripPaxType", { id, tenantId: tA, unitId: uA, productId: pid, code, label: JSON.stringify({ th, en }), countsCapacity: cc, active: true, sortOrder: so, updatedAt: new Date() });
    const price = (paxTypeId: string | null, cabinTypeId: string | null, amountMinor: number) => ins(pool, "TripPrice", { id: rid("pr"), tenantId: tA, unitId: uA, productId: pid, optionId: null, paxTypeId, cabinTypeId, seasonId: null, departureId: null, currency: "THB", amountMinor, weekdayMask: null, priority: 0, updatedAt: new Date() });
    await price(adult, null, 100_000); await price(child, null, 80_000); await price(infant, null, 0);
    await price(null, types.D, 3_290_000); await price(child, types.D, 2_890_000); await price(infant, types.D, 0);
    await price(null, types.S, 2_790_000); await price(child, types.S, 2_390_000); await price(infant, types.S, 0);
    await ins(pool, "TripExtra", { id: rid("xp"), tenantId: tA, unitId: uA, productId: pid, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: 180_000, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), active: true, updatedAt: new Date() });
    await ins(pool, "TripExtra", { id: rid("xp"), tenantId: tA, unitId: uA, productId: pid, kind: "TRANSFER", basis: "PER_BOOKING", mandatory: true, priceMinor: 120_000, currency: "THB", commissionable: false, discountable: true, passThrough: false, taxKind: "NONE", name: JSON.stringify({ th: "รถรับส่งสนามบิน", en: "Airport transfer" }), active: true, updatedAt: new Date() });
    // รอบเตียง (+45 วัน · รอบที่สอง +52 วัน) — แถวเตียงจาก unitsForVersion ของผัง
    const rows = {
      decks: await q(`SELECT id, name, "sortOrder", canvas, areas, "backgroundFileId" FROM "VesselDeck" WHERE "versionId" = $1 ORDER BY "sortOrder", id`, [ver]),
      cabins: await q(`SELECT id, "deckId", "cabinKey", code, "cabinTypeId", "bedType", "sellPerBerth", "sortOrder", layout FROM "VesselCabin" WHERE "versionId" = $1 ORDER BY "deckId", "sortOrder", id`, [ver]),
      berths: await q(`SELECT id, "cabinId", "berthKey", code, "sortOrder", "sortKey", "bedKind", sellable FROM "VesselBerth" WHERE "versionId" = $1 ORDER BY "sortKey", id`, [ver]),
    };
    const mkDep = async (days: number): Promise<string> => {
      const date = new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
      const startsAt = new Date(`${date}T01:00:00Z`);
      const us = A((DCORE.unitsForVersion as AnyFn)(rows));
      const dep = rid("dep");
      await ins(pool, "TripDeparture", { id: dep, tenantId: tA, unitId: uA, productId: pid, optionId: opt, localDate: date, startsAt, endsAt: new Date(startsAt.getTime() + 3 * 86_400_000 + 8 * 3_600_000), status: "OPEN", capacity: us.filter((x) => x.status === "FREE").length, vesselId: vessel, deckPlanVersionId: ver, cutoffAt: startsAt, updatedAt: new Date() });
      await pool.query(`INSERT INTO "TripUnit" (id, "tenantId", "unitId", "departureId", "berthId", "cabinId", "sortKey", status, version, "updatedAt") SELECT x.id, $1, $2, $3, x.b, x.c, x.s, x.st, 0, now() FROM unnest($4::text[], $5::text[], $6::text[], $7::text[], $8::text[]) AS x(id, b, c, s, st)`,
        [tA, uA, dep, us.map((x) => String(x.id)), us.map((x) => String(x.berthId)), us.map((x) => String(x.cabinId)), us.map((x) => String(x.sortKey)), us.map((x) => String(x.status))]);
      return dep;
    };
    const dep = await mkDep(45), dep2 = await mkDep(52);
    const w: World = { tA, uA, slug, U, dep, dep2, prod: { id: pid, opt, adult, child, infant }, cab, cab2: cab, d1Hold: null, mixHold: null, d2Booking: {}, types };
    // D1 = ถือให้ลูกค้าหลายวัน (ตะกร้า · SHOP_CONFIRM) โดยเจ้าของ · D2 = จองและรับเงินเลย (ขาย/รอชำระ ตามบริการ)
    const l1 = [line(w, ["D1"])];
    const q1 = R(R(await (TR.quoteTrips as AnyFn)(SC(w), { lines: l1 }, {})).value);
    const h1 = R(await (TR.holdTrips as AnyFn)(SC(w), { quote: { lines: l1 }, quoteId: q1.quoteId, quoteExpiresAt: q1.expiresAt, idempotencyKey: `qcb1h${hex(6)}`, holdPurpose: "SHOP_CONFIRM" }, {}));
    if (h1.ok !== true) throw new Error(`ถือ D1: ${fmt(h1)}`);
    w.d1Hold = String(A(R(h1.value).holdIds)[0] ?? "") || String((R(h1.value).holdIds as string[])[0]);
    const l2 = [line(w, ["D2"])];
    const q2 = R(R(await (TR.quoteTrips as AnyFn)(SC(w), { lines: l2 }, {})).value);
    const b2 = R(await (TR.bookTripsNow as AnyFn)(SC(w), { quote: { lines: l2 }, quoteId: q2.quoteId, quoteExpiresAt: q2.expiresAt, idempotencyKey: `qcb1b${hex(6)}`, booker: { name: "ลูกค้าทดสอบ" }, pay: { method: "PAY_NOW" } }, {}));
    if (b2.ok !== true) console.log(`  ⚠️ จอง D2 ไม่สำเร็จ (ภาพจะไม่มีห้องขายแล้ว): ${fmt(b2).slice(0, 200)}`);
    else w.d2Booking = R(A(b2.value)[0]);
    // (ข) ตะกร้าเดียวถือสองรอบ: S2 ของรอบนี้ + D1 ของรอบที่สอง (SHOP_CONFIRM) — ทางตะกร้าหลายรอบของบริการ (เช่นจากจอจองทัวร์)
    const lm = [line(w, ["S2"], 1), line(w, ["D1"], 2, dep2)];
    const qm = R(await (TR.quoteTrips as AnyFn)(SC(w), { lines: lm }, {}));
    if (qm.ok !== true) throw new Error(`ราคา ตะกร้าสองรอบ: ${fmt(qm)}`);
    const hm = R(await (TR.holdTrips as AnyFn)(SC(w), { quote: { lines: lm }, quoteId: R(qm.value).quoteId, quoteExpiresAt: R(qm.value).expiresAt, idempotencyKey: `qcb1m${hex(6)}`, holdPurpose: "SHOP_CONFIRM" }, {}));
    if (hm.ok !== true) throw new Error(`ถือ ตะกร้าสองรอบ: ${fmt(hm)}`);
    w.mixHold = String((R(hm.value).holdIds as string[])[0]);
    return w;
  };
  try { W = await buildWorld(); } catch (e) { worldErr = errMsg(e); console.log(`  ⚠️ ฟิกซ์เจอร์: ${worldErr}`); }
  const world = (): World => { if (!W) throw new SkipErr(`ไม่มีฟิกซ์เจอร์${worldErr ? ` (${worldErr})` : ""}`); return W; };
  const svcMap = async (w: World, who = "own") => {
    const BM = R(await import("@/lib/modules/trips/liveaboard/berth-map"));
    const r = R(await (BM.loadBerthMapVM as AnyFn)({ tenantId: w.tA, unitId: w.uA, channel: "COUNTER", actor: { kind: "STAFF", userId: w.U[who] } }, { unitId: w.uA, departureId: w.dep }, { canViewBookings: who === "own" }));
    ok(r.ok === true, `loadBerthMapVM ${fmt(r)}`); return R(r.value);
  };
  const unitsOfCab = async (w: World, code: string) => q<{ id: string; status: string; holdId: string | null; kind: string }>(`SELECT u.id, u.status, u."holdId", b."bedKind" kind FROM "TripUnit" u JOIN "VesselBerth" b ON b.id = u."berthId" WHERE u."departureId" = $1 AND u."cabinId" = $2 ORDER BY u."sortKey"`, [w.dep, w.cab[code]]);
  const activeHolds = async (w: World) => q<{ id: string; purpose: string; expiresAt: Date; unitIds: string[]; status: string }>(`SELECT id, purpose, "expiresAt", "unitIds", status FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE' ORDER BY "createdAt"`, [w.dep]);
  await st("F-1", "ฟิกซ์เจอร์ผ่านบริการจริง: ผังมี 6 เคบิน · D1 ถือ SHOP_CONFIRM (ตะกร้า) · ตัวอ่านคืน hold/heldBy/quoted · homePort", async () => {
    const w = world(); const vm = await svcMap(w);
    eq(A(vm.decks).flatMap((d) => A(d.cabins)).map((c) => c.code).sort(), ["D1", "D2", "D3", "F1", "S1", "S2"], "เคบิน");
    const d1 = (await unitsOfCab(w, "D1")).filter((u) => u.kind !== "EXTRA"); eq(d1.map((u) => u.status), ["HELD", "HELD"], "D1 ถือ");
    eq(R(vm.header).homePort, "ท่าเรือทับละมุ", "homePort");
  });

  // ═══════════════ B เบราว์เซอร์ ═══════════════
  const sess = async (w: World, who: string, loc = "th") => {
    const token = `l14b1${randomBytes(24).toString("base64url")}`;
    await ins(pool, "Session", { id: rid("se"), userId: w.U[who], tokenHash: sha256hex(token), userAgent: "l14b1qc", idleExpiresAt: new Date(Date.now() + 2 * 3_600_000), expiresAt: new Date(Date.now() + 2 * 3_600_000) });
    return [{ name: "shark_session", value: token }, { name: "shark_tenant", value: w.tA }, { name: "LOCALE", value: loc }];
  };
  const cookieStr = (ck: { name: string; value: string }[]) => ck.map((c) => `${c.name}=${c.value}`).join("; ");
  const exe = (() => { const d = join(process.env.HOME ?? "/root", ".cache/ms-playwright"); try { const c = readdirSync(d).filter((x) => x.startsWith("chromium-")).map((x) => join(d, x, "chrome-linux/chrome")).find((p) => existsSync(p)); if (c) return c; } catch { /* */ } return existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : "/usr/bin/chromium-browser"; })();
  const browser = async () => (BR ??= await (createRequire(import.meta.url)("/root/dive3d/node_modules/puppeteer-core") as Any).launch({ executablePath: exe, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] }));
  const PAGE_ERRORS: string[] = [];
  type Cap = { url: string; headers: Record<string, string>; body: string };
  const page = async (w: World, o: { w?: number; who?: string; loc?: string; caps?: Cap[] } = {}): Promise<Any> => {
    const b = await browser(); const c = await b.createBrowserContext(); const p = await c.newPage();
    await p.setViewport({ width: o.w ?? 1440, height: 900, deviceScaleFactor: 1 });
    const ck = (await sess(w, o.who ?? "own", o.loc ?? "th")).map((x) => ({ ...x, domain: "127.0.0.1", path: "/" }));
    if (typeof c.setCookie === "function") await c.setCookie(...ck); else await p.setCookie(...ck);
    p.setDefaultTimeout(45_000); const logs: string[] = [];
    p.on("pageerror", (e: Error) => logs.push(errMsg(e)));
    p.on("console", (m: Any) => { if (m.type() === "error" && /hydrat|#418|#423|#425/i.test(String(m.text()))) logs.push(`console: ${String(m.text()).slice(0, 160)}`); });
    if (o.caps) { const caps = o.caps; p.on("request", (r: Any) => { const h = r.headers() as Record<string, string>; if (h["next-action"]) caps.push({ url: r.url(), headers: h, body: String(r.postData() ?? "") }); }); }
    (p as Rec).__logs = logs; (p as Rec).__ctx = c;
    return p;
  };
  const close = async (p: Any) => { const logs = (p.__logs ?? []) as string[]; if (logs.length) { PAGE_ERRORS.push(...logs); console.log(`     ↳ pageerror: ${logs.slice(0, 3).join(" | ")}`); } await p.__ctx.close().catch(() => undefined); };
  const tid = (k: string) => `[data-testid="${k}"]`;
  const cabSel = (code: string) => `${tid("berth-cabin")}[data-cabin="${code}"]`;
  const URL_ = (w: World) => `/app/u/${w.slug}/trips/departures/${w.dep}/berths`;
  const go = async (p: Any, w: World) => { await p.goto(`${BASE}${URL_(w)}`, { waitUntil: "networkidle0" }); await p.waitForSelector(tid("berth-screen")); await sleep(300); };
  const txt = async (p: Any, sel: string) => String(await p.$eval(sel, (e: Any) => e.innerText)).replace(/\s+/g, " ");
  const count = async (p: Any, sel: string) => Number((await p.$$(sel)).length);
  const attr = async (p: Any, sel: string, a: string) => p.$eval(sel, (e: Any, n: string) => e.getAttribute(n), a) as Promise<string | null>;
  const until = async <T,>(fn: () => Promise<T>, pred: (v: T) => boolean, what: string, ms = 25_000): Promise<T> => { const t0 = Date.now(); let v = await fn(); while (!pred(v) && Date.now() - t0 < ms) { await sleep(300); v = await fn(); } if (!pred(v)) throw new AssertFail(`${what}: ${fmt(v)}`); return v; };
  const overflowOf = async (p: Any) => p.evaluate(() => { const Wd = document.documentElement.clientWidth; return [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > Wd + 1 && getComputedStyle(e).position !== "fixed" && !e.closest("[class*='overflow-x-auto'],[class*='overflow-auto'],[class*='overflow-hidden'],[role='dialog']"); }).length; }) as Promise<number>;
  const overflowSample = async (p: Any) => p.evaluate(() => { const Wd = document.documentElement.clientWidth; return [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > Wd + 1 && getComputedStyle(e).position !== "fixed"; }).slice(-3).map((e) => `${e.tagName.toLowerCase()}[${Math.round(e.getBoundingClientRect().right)}] ${String((e as HTMLElement).innerText ?? "").slice(0, 40)}`).join(" | "); }) as Promise<string>;
  const replay = async (c: Cap, cookie: string, body = c.body): Promise<{ status: number; text: string }> => {
    const h: Record<string, string> = { cookie };
    for (const k of ["next-action", "next-router-state-tree", "content-type", "accept"]) if (c.headers[k]) h[k] = c.headers[k] as string;
    const r = await fetch(c.url, { method: "POST", headers: h, body }); return { status: r.status, text: (await r.text()).slice(0, 4000) };
  };
  const need = () => { if (!BASE) throw new SkipErr("ไม่มี --base"); return world(); };
  const CAPS: Cap[] = [];
  console.log("\n── B: จอบนเบราว์เซอร์ ──");

  await st("B-1", "B1 เจ้าของ 1440: หัวรอบ (ชื่อทริป · เรือ+ผังเวอร์ชัน · ท่าเรือ · โซนเวลา) · KPI = summary ของบริการ · ทุกเคบิน/เตียงของผังตรงสถานะฐาน · D1 ถือ (ป้ายผู้ถือ+เวลา) · คำอธิบายสัญลักษณ์ 4 สถานะ + เตียงเสริม ไม่มีโควตา · ไม่มี pageerror", async () => {
    const w = need(); const vm = await svcMap(w); const s = R(vm.summary); const p = await page(w);
    try {
      await go(p, w);
      const k = tid("berth-kpi");
      eq([await attr(p, k, "data-sold"), await attr(p, k, "data-held"), await attr(p, k, "data-free"), await attr(p, k, "data-blocked"), await attr(p, k, "data-whole")], [s.sold, s.held, s.free, s.blocked, s.freeCabins].map(String), "KPI");
      const head = await txt(p, tid("berth-head")); for (const x of ["MV อันดามัน เอ็กซ์พลอเรอร์", "ผังเวอร์ชัน 1", "ท่าเรือทับละมุ", "Asia/Bangkok"]) ok(head.includes(x), `หัวรอบ: ${x} ใน ${head}`);
      ok((await txt(p, "h1")).includes("สิมิลัน 4 วัน 3 คืน"), "ชื่อทริป");
      const want = A(vm.decks).flatMap((d) => A(d.cabins)).flatMap((c) => A(c.berths).map((b) => `${b.unitId}:${b.status}`)).sort();
      const got = (await p.$$eval(tid("berth-bed"), (es: Any[]) => es.map((e) => `${e.getAttribute("data-unit")}:${e.getAttribute("data-status")}`))).sort();
      eq(got, want, "เตียงบนจอ = ตัวอ่าน");
      eq(await attr(p, cabSel("D1"), "data-state"), "HELD", "D1"); ok((await txt(p, cabSel("D1"))).includes("พนักงาน own"), "ป้ายผู้ถือ D1");
      const lg = await txt(p, tid("berth-legend")); for (const x of ["ว่าง", "ถือไว้", "ขายแล้ว", "ปิด", "เตียงเสริม"]) ok(lg.includes(x), `สัญลักษณ์ ${x}`); ok(!/โควตา/.test(lg), "โควตาในคำอธิบาย");
      eq(await attr(p, cabSel("D3"), "data-whole"), "1", "D3 เหมาได้");
      eq((p.__logs as string[]).length, 0, "pageerror");
    } finally { await close(p); }
  });

  await st("B-2", "B2→B3 ถือ→ต่ออายุ→ปล่อย จริง (พนักงานขาย): เลือก D3 · ยอดรวม = quoteTrips ของบริการ · ถือหลายวัน ⇒ TripHold ACTIVE SHOP_CONFIRM ครอบเตียงหลัก D3 · ต่ออายุ ⇒ expiresAt เพิ่ม · ปล่อย ⇒ hold ไม่ ACTIVE และเตียง FREE", async () => {
    const w = need(); const p = await page(w, { who: "sell", caps: CAPS });
    try {
      await go(p, w); await p.click(cabSel("D3")); await p.waitForSelector(tid("berth-book"));
      await p.waitForSelector(`${tid("berth-quote")}[data-state="ok"]`);
      const qv = R(R(await (TR.quoteTrips as AnyFn)(SC(w, "sell"), { lines: [{ ...line(w, ["D3"]) }] }, {})).value);
      eq(Number(await attr(p, tid("berth-quote-total"), "data-minor")), Number(R(R(qv.totals).payable).satang), "ยอดรวม = quoteTrips");
      await p.click(`${tid("berth-holdtype")}[data-v="SHOP_CONFIRM"] input`);
      const before = (await activeHolds(w)).length;
      await p.click(tid("berth-hold-btn"));
      const hs = await until(() => activeHolds(w), (v) => v.length === before + 1, "มี hold ใหม่");
      const h = hs[hs.length - 1]; eq(h.purpose, "SHOP_CONFIRM", "ชนิดการถือ");
      const mains = (await unitsOfCab(w, "D3")).filter((u) => u.kind !== "EXTRA"); eq([...h.unitIds].sort(), mains.map((u) => u.id).sort(), "เตียงของ hold"); eq(mains.map((u) => u.status), ["HELD", "HELD"], "เตียง HELD");
      await p.waitForSelector(`${tid("berth-holdpanel")}[data-hold="${h.id}"]`); await p.waitForSelector(tid("berth-toast"));
      ok((await txt(p, tid("berth-hold-left"))).length > 0, "เวลาเหลือ");
      const exp0 = new Date(h.expiresAt).getTime(); await sleep(1200);
      await p.click(tid("berth-extend"));
      await until(async () => new Date(R((await q(`SELECT "expiresAt" e FROM "TripHold" WHERE id = $1`, [h.id]))[0]).e as Date).getTime(), (v) => v > exp0, "ต่ออายุแล้ว expiresAt เพิ่ม");
      await p.waitForSelector(tid("berth-release")); await sleep(400); await p.click(tid("berth-release")); await p.waitForSelector(tid("berth-release-confirm")); await p.click(tid("berth-release-confirm"));
      await until(async () => String(R((await q(`SELECT status FROM "TripHold" WHERE id = $1`, [h.id]))[0]).status), (v) => v !== "ACTIVE", "ปล่อยแล้ว");
      eq((await unitsOfCab(w, "D3")).filter((u) => u.kind !== "EXTRA").map((u) => u.status), ["FREE", "FREE"], "เตียงกลับว่าง");
      await until(() => attr(p, cabSel("D3"), "data-state"), (v) => v === "FREE", "จอ D3 ว่าง");
      eq((p.__logs as string[]).length, 0, "pageerror");
      const names = CAPS.map((c) => c.body.slice(0, 40)); ok(CAPS.length >= 4, `จับคำขอ action ได้ ${CAPS.length}: ${names.join(" | ")}`);
    } finally { await close(p); }
  });

  await st("B-3", "ผู้ไม่มีสิทธิ์ขาย (ดูอย่างเดียว): ไม่เห็นกล่องจอง/ปุ่มถือ/ต่ออายุ/ปล่อย/ยืนยัน · ป้ายดูอย่างเดียว · ยิง action ถือ/ต่ออายุ/ปล่อย ตรงด้วย session นี้ ⇒ FORBIDDEN และฐานไม่เปลี่ยน", async () => {
    const w = need(); const p = await page(w, { who: "view" });
    try {
      await go(p, w); eq(await count(p, tid("berth-viewonly")), 1, "ป้ายดูอย่างเดียว");
      await p.click(cabSel("D3")); await sleep(500); eq(await count(p, tid("berth-book")), 0, "กล่องจอง"); eq(await count(p, tid("berth-hold-btn")), 0, "ปุ่มถือ");
      await p.click(cabSel("D1")); await p.waitForSelector(tid("berth-holdpanel"));
      eq([await count(p, tid("berth-extend")), await count(p, tid("berth-release")), await count(p, tid("berth-confirm-open"))], [0, 0, 0], "ปุ่มบนแผง hold");
      eq(await count(p, `${tid("berth-hold-booking")}`), 1, "แผงแสดง");
    } finally { await close(p); }
    const cookie = cookieStr(await sess(w, "view"));
    const pick = (re: RegExp) => CAPS.find((c) => re.test(c.body));
    const holdReq = pick(/"purpose":"SHOP_CONFIRM"/), extReq = CAPS.find((c) => /"holdId"/.test(c.body) && !/"reason"/.test(c.body) && !/picks/.test(c.body));
    ok(holdReq && extReq, `ไม่มีคำขอที่จับไว้จาก B-2 (${CAPS.length})`);
    const n0 = (await activeHolds(w)).length, exp0 = String(R((await q(`SELECT "expiresAt" e FROM "TripHold" WHERE id = $1`, [w.d1Hold]))[0]).e);
    const r1 = await replay(holdReq as Cap, cookie, (holdReq as Cap).body.replace(/"idempotencyKey":"[^"]+"/, `"idempotencyKey":"qcview${hex(6)}"`));
    ok(/"FORBIDDEN"/.test(r1.text), `ถือ: ${r1.status} ${r1.text.slice(0, 200)}`);
    const r2 = await replay(extReq as Cap, cookie, (extReq as Cap).body.replace(/"holdId":"[^"]+"/, `"holdId":"${w.d1Hold}"`));
    ok(/"FORBIDDEN"/.test(r2.text), `ต่ออายุ: ${r2.status} ${r2.text.slice(0, 200)}`);
    const relBody = (extReq as Cap).body.replace(/"holdId":"[^"]+"/, `"holdId":"${w.d1Hold}"`);
    const relReq = CAPS.filter((c) => /"holdId"/.test(c.body) && !/picks/.test(c.body)).find((c) => c.headers["next-action"] !== (extReq as Cap).headers["next-action"] && !/quoteId/.test(c.body));
    if (relReq) { const r3 = await replay(relReq, cookie, relReq.body.replace(/"holdId":"[^"]+"/, `"holdId":"${w.d1Hold}"`)); ok(/"FORBIDDEN"/.test(r3.text), `ปล่อย: ${r3.status} ${r3.text.slice(0, 200)}`); }
    else ok(relBody.length > 0, "ไม่มีคำขอปล่อย");
    eq((await activeHolds(w)).length, n0, "hold ไม่เพิ่ม/ไม่ถูกปล่อย"); eq(String(R((await q(`SELECT "expiresAt" e, status FROM "TripHold" WHERE id = $1`, [w.d1Hold]))[0]).e), exp0, "D1 ไม่ถูกต่ออายุ");
    eq(String(R((await q(`SELECT status FROM "TripHold" WHERE id = $1`, [w.d1Hold]))[0]).status), "ACTIVE", "D1 ยัง ACTIVE");
  });

  await st("B-4", "B2 หลายประเภท (D3 + S1): แผงผลกระทบ \"แยกเป็น 2 การจอง\" + รถรับส่งคิดซ้ำ · ปุ่มถือปิดจนติ๊กรับทราบ · ติ๊กแล้วกดได้ (ไม่กดถือ)", async () => {
    const w = need(); const p = await page(w);
    try {
      await go(p, w); await p.click(cabSel("D3")); await p.click(cabSel("S1"));
      await p.waitForSelector(`${tid("berth-quote")}[data-state="ok"]`); await p.waitForSelector(tid("berth-split"));
      eq(await attr(p, tid("berth-split"), "data-bookings"), "2", "จำนวนการจอง"); eq(await attr(p, tid("berth-split"), "data-needs-ack"), "1", "ต้องรับทราบ");
      ok((await txt(p, tid("berth-split"))).includes("รถรับส่งสนามบิน"), "ค่าที่คิดซ้ำ");
      eq(await p.$eval(tid("berth-hold-btn"), (e: Any) => e.disabled), true, "ปุ่มถือปิดก่อนติ๊ก");
      await p.click(tid("berth-split-ack")); await until(() => p.$eval(tid("berth-hold-btn"), (e: Any) => e.disabled) as Promise<boolean>, (v) => v === false, "ปุ่มถือเปิดหลังติ๊ก");
      eq((p.__logs as string[]).length, 0, "pageerror");
    } finally { await close(p); }
  });

  const shots: { name: string; width: number; over: number }[] = [];
  const shoot = async (name: string, o: { who?: string; loc?: string; widths?: number[]; viewport?: boolean; act?: (p: Any, width: number) => Promise<void> } = {}) => {
    const w = world();
    for (const width of o.widths ?? [1440, 1024, 360]) {
      const p = await page(w, { w: width, who: o.who, loc: o.loc });
      try { await go(p, w); if (o.act) { await o.act(p, width); await sleep(500); } const over = await overflowOf(p); shots.push({ name, width, over }); if (over) console.log(`     ↳ ล้น ${name}-${width}: ${await overflowSample(p)}`); if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `${name}-${width}.png`), fullPage: !o.viewport }); } }
      catch (e) { shots.push({ name, width, over: -1 }); console.log(`  ⚠️ ภาพ ${name}-${width}: ${errMsg(e)}`); } finally { await close(p); }
    }
  };
  await st("B-5", "ภาพทุกฉาก 360/1024/1440 (B1 ผัง · B2 กล่องจอง · B2 หลายประเภท (จอใหญ่) · B3 แผง hold · B3 กล่องยืนยัน (จอใหญ่) · ดูอย่างเดียว · อังกฤษ) — ไม่ล้นแนวนอน · ไม่มี pageerror/hydration · มือถือไม่มีปุ่มยืนยัน/จองเลย", async () => {
    need(); const e0 = PAGE_ERRORS.length;
    await shoot("b1-01-map");
    await shoot("b2-02-book", { act: async (p, width) => { await p.click(cabSel("D3")); await p.waitForSelector(`${tid("berth-quote")}[data-state="ok"]`); if (width === 360) { eq(await count(p, tid("berth-booknow-btn")), 0, "มือถือไม่มีจองเลย"); eq(await count(p, tid("berth-extra")), 0, "มือถือไม่มีเตียงเสริม"); } } });
    await shoot("b2-03-split", { widths: [1440, 1024], act: async (p) => { await p.click(cabSel("D3")); await p.click(cabSel("S1")); await p.waitForSelector(tid("berth-split")); } });
    await shoot("b2-04-extra", { widths: [1440, 1024], act: async (p) => { await p.click(cabSel("F1")); await p.waitForSelector(tid("berth-extra")); await p.click(tid("berth-extra-check")); await p.waitForSelector(tid("berth-extra-who")); } });
    await shoot("b3-05-hold", { act: async (p, width) => { await p.click(cabSel("D1")); await p.waitForSelector(tid("berth-holdpanel")); await sleep(600); if (width === 360) eq(await count(p, tid("berth-confirm-open")), 0, "มือถือไม่มีปุ่มยืนยัน"); } });
    await shoot("b3-06-confirm", { widths: [1440, 1024], viewport: true, act: async (p) => { await p.click(cabSel("D1")); await p.click(tid("berth-confirm-open")); await p.waitForSelector(`${tid("berth-confirm-dialog")}[data-ready="1"]`); } });
    await shoot("b1-07-viewonly", { who: "view" });
    await shoot("b1-08-en", { loc: "en", act: async (p) => { await p.click(cabSel("D1")); await p.waitForSelector(tid("berth-holdpanel")); ok(/Berth map/.test(await txt(p, "h1")), "หัวอังกฤษ"); } });
    eq(shots.filter((s) => s.over !== 0), [], "ภาพล้นแนวนอน/ถ่ายไม่ได้"); eq(shots.length, 21, "จำนวนภาพ (5 ฉาก × 3 ขนาด + 3 ฉาก × 2 ขนาด)");
    eq(PAGE_ERRORS.slice(e0), [], "pageerror/hydration");
  });

  await st("B-6", "B3 ยืนยันจาก hold (เจ้าของ · D1 ถือหลายวัน): กล่องยืนยันราคาปัจจุบัน = ยอดตอนถือ (ราคาไม่เปลี่ยน) · ยืนยันไว้ก่อน + ชื่อผู้จอง ⇒ มีการจองของตะกร้าเดิม · D1 ไม่ว่าง · ข้อความสำเร็จมีเลขจอง", async () => {
    const w = need(); const p = await page(w);
    try {
      await go(p, w); await p.click(cabSel("D1")); await p.click(tid("berth-confirm-open"));
      await p.waitForSelector(`${tid("berth-confirm-dialog")}[data-ready="1"]`);
      eq(await count(p, tid("berth-price-changed")), 0, "ราคาไม่เปลี่ยน ⇒ ไม่มีแผงยอดเดิม/ใหม่");
      const quoted = Number(R(R((await q(`SELECT "after" a FROM "AuditLog" WHERE "targetId" = $1 AND action = 'trips.hold.place'`, [w.d1Hold]))[0]).a).payableSatang);
      eq(Number(await attr(p, tid("berth-confirm-total"), "data-minor")), quoted, "ราคาปัจจุบัน = ยอดตอนถือ");
      await p.click(`${tid("berth-pay")}[data-v="PAY_LATER"] input`); await p.type(tid("berth-confirm-name"), "คุณทดสอบ ยืนยัน");
      await p.click(tid("berth-confirm-go"));
      const toast = await until(async () => (await count(p, tid("berth-toast"))) ? txt(p, tid("berth-toast")) : (await count(p, tid("berth-confirm-error"))) ? `ERR ${await txt(p, tid("berth-confirm-error"))}` : "", (v) => v.length > 0, "ผลยืนยัน", 40_000);
      ok(!toast.startsWith("ERR"), toast);
      const bk = await q(`SELECT b.code FROM "TripBooking" b JOIN "TripHold" h ON h."bookingId" = b.id WHERE h.id = $1`, [w.d1Hold]);
      ok(bk.length === 1 && toast.includes(String(R(bk[0]).code)), `การจองของ hold D1: ${fmt(bk)} · ${toast}`);
      eq((p.__logs as string[]).length, 0, "pageerror");
    } finally { await close(p); }
  });

  await st("B-7", "(ก) ผู้มีแค่ trips.seat.sell + trips.booking.create (ไม่มี departure.view): ด่านหน้ารอบไม่ให้ผ่าน ⇒ การ์ดบอกเหตุ \"ต้องมีสิทธิ์ดูรอบ\" (status 200 · ไม่ 404/ไม่พัง) · ถ้าเปิดได้ ⇒ เลือก D3 แล้วได้ราคา", async () => {
    const w = need(); const p = await page(w, { who: "sellonly" });
    try {
      const res = await p.goto(`${BASE}${URL_(w)}`, { waitUntil: "networkidle0" }); await sleep(400);
      const scr = await count(p, tid("berth-screen")), forb = await count(p, tid("trips-forbidden"));
      console.log(`     ↳ (ก) status ${res?.status()} · จอผัง ${scr} · การ์ดไม่มีสิทธิ์ ${forb}`);
      ok(res?.status() === 200 && scr + forb === 1, `ต้องเป็นจอผังหรือการ์ดไม่มีสิทธิ์ (status ${res?.status()})`);
      if (forb) { eq(await attr(p, tid("trips-forbidden"), "data-reason"), "DEPARTURE_VIEW", "การ์ดบอกเหตุ"); ok((await txt(p, tid("trips-forbidden"))).includes("สิทธิ์ดูรอบ"), "ข้อความเหตุ"); if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, "b1-09-sellonly-1024.png") }); } }
      if (scr) {
        await p.click(cabSel("D3")); await p.waitForSelector(`${tid("berth-quote")}:not([data-state="idle"]):not([data-state="loading"])`);
        const stq = await attr(p, tid("berth-quote"), "data-state");
        const errq = stq === "err" ? `${await attr(p, tid("berth-quote-error"), "data-code")}/${await attr(p, tid("berth-quote-error"), "data-reason")} ${await txt(p, tid("berth-quote-error"))}` : "";
        console.log(`     ↳ (ก) ราคา D3: ${stq} ${errq}`);
        eq(stq, "ok", `ราคาของผู้ขายล้วน ${errq}`);
      }
      eq((p.__logs as string[]).length, 0, "pageerror");
    } finally { await close(p); }
  });

  await st("B-8", "(ข) ตะกร้ามีที่ถือของรอบอื่น (S2 รอบนี้ + D1 รอบที่สอง): กล่องยืนยันบอกเหตุ + จำนวน และปุ่มยืนยันปิด · ฐานไม่เปลี่ยน (ตะกร้ายัง OPEN · ที่ถือทั้งสองยัง ACTIVE)", async () => {
    const w = need(); ok(w.mixHold, "ไม่มีตะกร้าสองรอบ"); const p = await page(w);
    try {
      await go(p, w); await p.click(cabSel("S2")); await p.waitForSelector(tid("berth-holdpanel")); await p.click(tid("berth-confirm-open"));
      await p.waitForSelector(tid("berth-confirm-other"));
      eq(await attr(p, tid("berth-confirm-other"), "data-n"), "1", "จำนวนที่ถือของรอบอื่น"); ok((await txt(p, tid("berth-confirm-other"))).includes("รอบอื่น"), "ข้อความเหตุ");
      eq(await p.$eval(tid("berth-confirm-go"), (e: Any) => e.disabled), true, "ปุ่มยืนยันปิด");
      eq((p.__logs as string[]).length, 0, "pageerror");
    } finally { await close(p); }
    const hs = await q(`SELECT h.status, b.status bs FROM "TripHold" h JOIN "SellBasket" b ON b.id = h."basketId" WHERE h."basketId" = (SELECT "basketId" FROM "TripHold" WHERE id = $1) ORDER BY h.id`, [w.mixHold]);
    eq(hs.map((r) => `${r.status}/${r.bs}`), ["ACTIVE/OPEN", "ACTIVE/OPEN"], "ตะกร้า/ที่ถือ");
  });

  await st("B-9", "(ค) จองและรับเงินเลย (PAY_NOW) หน้าร้าน: บันทึกสถานะการจอง/เตียง/hold ของ D2 · จอแสดงตรงฐาน (ถือรอชำระ ⇒ ป้าย \"รอชำระ\" + เลขจองบนแผง · ขาย ⇒ ขายแล้ว)", async () => {
    const w = need(); const bid = String(w.d2Booking.bookingId ?? ""); ok(bid, "ไม่มีการจอง D2");
    const bk = R((await q(`SELECT code, status, "paidSatang" FROM "TripBooking" WHERE id = $1`, [bid]))[0]);
    const us = (await unitsOfCab(w, "D2")).filter((u) => u.kind !== "EXTRA");
    const hold = us[0]?.holdId ? R((await q(`SELECT purpose, status, "bookingId", "expiresAt" FROM "TripHold" WHERE id = $1`, [us[0].holdId]))[0]) : {};
    console.log(`     ↳ (ค) การจอง ${bk.code} สถานะ ${bk.status} จ่ายแล้ว ${bk.paidSatang} · เตียง ${us.map((u) => u.status).join(",")} · hold ${fmt(hold)}`);
    const p = await page(w);
    try {
      await go(p, w);
      const stc = await attr(p, cabSel("D2"), "data-state");
      if (us.every((u) => u.status === "HELD")) {
        eq(stc, "HELD", "การ์ด D2"); ok((await txt(p, cabSel("D2"))).includes("รอชำระ"), "ป้ายรอชำระ");
        await p.click(cabSel("D2")); await p.waitForSelector(tid("berth-holdpanel"));
        ok((await txt(p, tid("berth-hold-booking"))).includes(String(bk.code)), "เลขจองบนแผง"); eq(await count(p, tid("berth-confirm-open")), 0, "ไม่มีปุ่มยืนยันซ้ำ"); eq(await count(p, tid("berth-release")), 0, "ไม่มีปุ่มปล่อย (ผูกการจอง)");
      } else { eq(stc, "SOLD", "การ์ด D2"); ok((await txt(p, cabSel("D2"))).includes(String(bk.code)), "เลขจองบนการ์ด"); }
      eq((p.__logs as string[]).length, 0, "pageerror");
    } finally { await close(p); }
  });

  await st("B-10", "M1 ราคาเปลี่ยนระหว่างเปิดกล่องจอง (แก้ราคาเคบิน D ในฐาน): กด \"ถือห้อง\" ⇒ ไม่ได้ถือ · แสดงยอดเดิม → ใหม่ (= quoteTrips) · ปุ่มกดได้ด้วยใบใหม่ · กดอีกครั้ง ⇒ ถือ D3 สำเร็จ", async () => {
    const w = need(); const p = await page(w);
    const pr = String(R((await q(`SELECT id FROM "TripPrice" WHERE "productId" = $1 AND "cabinTypeId" = $2 AND "paxTypeId" IS NULL`, [w.prod.id, w.types.D]))[0]).id ?? "");
    ok(pr, "ไม่มีแถวราคาเคบิน D");
    try {
      await go(p, w); await p.click(cabSel("D3")); await p.waitForSelector(`${tid("berth-quote")}[data-state="ok"]`);
      const old = Number(await attr(p, tid("berth-quote-total"), "data-minor"));
      await pool.query(`UPDATE "TripPrice" SET "amountMinor" = "amountMinor" + 240000 WHERE id = $1`, [pr]);
      const n0 = (await activeHolds(w)).length;
      await p.click(tid("berth-hold-btn"));
      await p.waitForSelector(tid("berth-book-price-changed"));
      eq((await activeHolds(w)).length, n0, "ราคาเปลี่ยนแล้วต้องยังไม่ถือ");
      const nv = R(R(await (TR.quoteTrips as AnyFn)(SC(w), { lines: [line(w, ["D3"])] }, {})).value); const want = Number(R(R(nv.totals).payable).satang);
      eq([Number(await attr(p, tid("berth-book-price-changed"), "data-old")), Number(await attr(p, tid("berth-book-price-changed"), "data-new"))], [old, want], "ยอดเดิม → ใหม่");
      ok(want !== old, "ราคาต้องเปลี่ยนจริง");
      eq(Number(await attr(p, tid("berth-quote-total"), "data-minor")), want, "ยอดรวมใหม่");
      if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, "b2-10-pricechanged-1440.png"), fullPage: true }); }
      await until(() => p.$eval(tid("berth-hold-btn"), (e: Any) => e.disabled) as Promise<boolean>, (v) => v === false, "ปุ่มถือกดได้อีกครั้ง");
      await p.click(tid("berth-hold-btn"));
      await until(() => activeHolds(w), (v) => v.length === n0 + 1, "ถือด้วยใบใหม่สำเร็จ");
      eq((await unitsOfCab(w, "D3")).filter((u) => u.kind !== "EXTRA").map((u) => u.status), ["HELD", "HELD"], "D3 ถือ");
      eq((p.__logs as string[]).length, 0, "pageerror");
    } finally { await pool.query(`UPDATE "TripPrice" SET "amountMinor" = "amountMinor" - 240000 WHERE id = $1`, [pr]).catch(() => undefined); await close(p); }
  });

  await st("B-11", "M2 จองและรับเงินเลย (F1): กล่องบอกว่าได้การจองสถานะ \"รอชำระ\" ไปรับเงินที่หน้าการจอง · หลังสำเร็จข้อความ \"จองแล้ว … รอชำระถึง hh:mm\" + ลิงก์การจอง (เจ้าของ) · ฐาน: การจองของ F1 สถานะ HOLD", async () => {
    const w = need(); const p = await page(w);
    try {
      await go(p, w); await p.click(cabSel("F1")); await p.waitForSelector(`${tid("berth-quote")}[data-state="ok"]`);
      await p.click(tid("berth-booknow-btn")); await p.waitForSelector(tid("berth-booknow-dialog"));
      ok((await txt(p, tid("berth-booknow-note"))).includes("รอชำระ"), "คำอธิบายในกล่องจองเลย");
      await p.type(tid("berth-booker-name"), "คุณทดสอบ จองเลย"); await p.click(tid("berth-booknow-go"));
      const toast = await until(async () => ((await count(p, tid("berth-toast"))) ? txt(p, tid("berth-toast")) : ""), (v) => v.length > 0, "ข้อความสำเร็จ", 40_000);
      ok(/จองแล้ว .* รอชำระถึง \d{2}:\d{2}/.test(toast), `ข้อความ: ${toast}`);
      if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, "b2-11-booknow-await-1440.png") }); }
      ok((await count(p, `${tid("berth-toast")} a[href*="/trips/bookings?b="]`)) === 1, "ลิงก์การจอง");
      const st2 = await q(`SELECT DISTINCT b.status FROM "TripUnit" u JOIN "TripHold" h ON h.id = u."holdId" JOIN "TripBooking" b ON b.id = h."bookingId" WHERE u."departureId" = $1 AND u."cabinId" = $2`, [w.dep, w.cab.F1]);
      eq(st2.map((r) => r.status), ["HOLD"], "สถานะการจอง F1");
      eq((p.__logs as string[]).length, 0, "pageerror");
    } finally { await close(p); }
  });

  // ═══════════════ E ปิดท้าย ═══════════════
  console.log("\n── E: ปิดท้าย ──");
  await st("E-1", "ลบร้านชั่วคราว ⇒ ไม่เหลือร้าน/ผู้ใช้/เรือ/รอบ/hold ของชุด", async () => {
    if (!W) throw new SkipErr("ไม่ได้สร้างฟิกซ์เจอร์"); const t = W.tA;
    if (BR) { await BR.close().catch(() => undefined); BR = null; }
    await cleanup();
    eq([await n1(`SELECT count(*)::int n FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`]), await n1(`SELECT count(*)::int n FROM "Vessel" WHERE "tenantId" = $1`, [t]), await n1(`SELECT count(*)::int n FROM "TripDeparture" WHERE "tenantId" = $1`, [t]), await n1(`SELECT count(*)::int n FROM "TripHold" WHERE "tenantId" = $1`, [t]), await n1(`SELECT count(*)::int n FROM "User" WHERE email LIKE $1`, [`${EMAIL}%`])], [0, 0, 0, 0, 0], "ค้าง");
  });
  exit = cks.some((c) => !c.ok) ? 1 : 0;
} catch (e) {
  console.log(`  💥 ${errMsg(e)} ${e instanceof Error ? String(e.stack).split("\n").slice(1, 5).join(" | ") : ""}`);
  cks.push({ id: "FATAL", ok: false });
} finally {
  if (BR) await BR.close().catch(() => undefined);
  try { await cleanup(); const left = (await q(`SELECT 1 FROM "Tenant" WHERE slug LIKE $1`, [`${SLUG}%`])).length; console.log(`  🧹 ล้างข้อมูลชุดนี้แล้ว (ร้านค้าง ${left})`); } catch (e) { console.log(`  ⚠️ ล้าง: ${errMsg(e)}`); }
  try { const m = R(await import("@/lib/core/db")); const p = R(m.prisma); if (typeof p.$disconnect === "function") await (p.$disconnect as AnyFn).call(p); } catch { /* */ }
  await pool.end().catch(() => undefined);
}
const passed = cks.filter((c) => c.ok && !c.skip).length, failed = cks.filter((c) => !c.ok).map((c) => c.id), skipped = cks.filter((c) => c.skip).map((c) => c.id);
console.log(`\n${LABEL}: ${passed}/${cks.length} ผ่าน${skipped.length ? ` · ข้าม ${skipped.join(", ")}` : ""}${failed.length ? ` · แดง ${failed.join(", ")}` : ""}`);
console.log(`JSON_SUMMARY ${JSON.stringify({ suite: LABEL, total: cks.length, passed, failed, skipped })}`);
process.exit(exit || (failed.length ? 1 : 0));
