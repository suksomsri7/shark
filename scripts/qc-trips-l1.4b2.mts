// QC — TRIPS L1.4 รอบ b2 (เบา · จอ + ข้อมูลส่วนบุคคล) · ผังเตียงของรอบ ฝั่งร้าน: B4 ขายแยกเตียง/แชร์ · B4c กล่องยืนยันแชร์ · B6 สถานะผิด · B7 แผงรอบ
// (ภาพ ledger/design-trips/08b-berth-sales* · ใบ L1.4-current §6.2 แถว B4 B4c B6 B7 · §4.4 · §4.7 · §4.8) — โครงเดียวกับ qc-trips-l1.4b1.mts
// N = ไม่ใช้เบราว์เซอร์ (ขอบเขตไฟล์ · ข้อความ · ตัวห่อ · เพศไม่ลง URL/storage/log/data-* · ด่านสิทธิ์) · F ฟิกซ์เจอร์ผ่านบริการจริง ·
//   B = เซิร์ฟเวอร์จริง (--base) · E ปิดท้าย · ไม่มี --base ⇒ ข้อ B ข้าม · --shots <dir> = ภาพทุกฉาก 360/1024/1440
// 🔴 ร้านชั่วคราว slug `trips-l14b2-*` ลบใน finally + กวาดค้างตอนเริ่ม · ไม่ยิงเครือข่ายออก (นอกจาก --base 127.0.0.1)
// 🔴 ค่าที่คาดอ่านจากบริการ (loadBerthMapVM · REASON_TH) และฐาน (TripHold · TripUnit.shareSex · TripDeparture.held · AuditLog) — ไม่คิดเอง
// เบราว์เซอร์: puppeteer-core จาก /root/dive3d
// รัน: bash scripts/iso.sh bash scripts/qc-trips.sh bash scripts/with-gate-lock.sh pnpm exec tsx scripts/qc-trips-l1.4b2.mts [--base http://127.0.0.1:<port>] [--shots <dir>] [--ids N-1,B-2]
//
// ═══ สัญญา data-testid (จอ b2 · เพิ่มจาก b1) ═══
// berth-book-pax [data-mode] · berth-mode [data-v WHOLE|BERTH] · berth-bybed · berth-bed-pick [data-unit data-on] · berth-bybed-notready · berth-bybed-needsshop · berth-bybed-nosex · berth-bybed-large
// berth-sexbox · berth-sex [data-unit] · berth-sex-opt [data-i 0=ชาย 1=หญิง 2=ไม่ระบุ] (ไม่มีค่าเพศใน data-*) · berth-sex-why · berth-sex-x [data-busy] · berth-only-sex · berth-sex-list
// berth-share-dialog [data-why] · berth-share-go · berth-share-cancel · berth-share-whole · berth-share-unknown · berth-to-whole · berth-sell-free · berth-open-hold
// แผงรอบ: trips-dep-notonsale (ข้อความใหม่) · trips-dep-openmap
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

const LABEL = "qc-trips-l1.4b2";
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
const rid = (p: string) => `l14b2${p}${hex(5)}`;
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

// ── ไฟล์ของรอบ b2 ──
const PAGE_DIR = "src/app/app/u/[unitSlug]/trips/departures/[departureId]/berths";
const COMP_DIR = "src/components/trips/berths";
const PANEL = "src/components/trips/DeparturePanel.tsx";
const SCREEN_FILES = [...walk(PAGE_DIR), ...walk(COMP_DIR)].filter((f) => /\.tsx?$/.test(f));
const CLIENT_FILES = SCREEN_FILES.filter((f) => /^\s*["']use client["']/.test(read(f)));
const ALLOWED = [
  /^src\/app\/app\/u\/\[unitSlug\]\/trips\/departures\/\[departureId\]\/berths\//,
  /^src\/components\/trips\/berths\//,
  /^src\/components\/trips\/DeparturePanel\.tsx$/,
  /^src\/messages\/(th|en)\/trips\.json$/,
  /^scripts\/qc-trips-l1\.4b2\.mts$/,
  /^scripts\/qc-trips-l1\.(3b|4b1)\.mts$/, // ORACLE-EDIT ที่ผู้คุมอนุญาต (บรรทัดเดียวต่อไฟล์ · ตรวจด้านล่าง)
  /^ledger\/wo-notes\/trips-L1\.4b2\.md$/,
];
const FORBIDDEN_RE = [/^src\/lib\/modules\//, /^prisma\//, /^scripts\/fitness\.mts$/, /^src\/lib\/core\//, /^src\/lib\/platform\//, /^\.env/];
const BASE_SHA = "767f5d492"; // session/trips หลังรวม L1.4 b1

let BR = null as Any;
let exit = 1;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 6 });
pool.on("error", () => undefined);
type Qy = pg.Pool | pg.ClientBase;
const q = async <T extends pg.QueryResultRow = Rec>(sql: string, p: unknown[] = []) => (await pool.query<T>(sql, p)).rows;
const n1 = async (sql: string, p: unknown[] = []) => Number(R((await q(sql, p))[0]).n ?? -1);
const SLUG = "trips-l14b2-", EMAIL = "trips-l14b2-";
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
const flat = (o: unknown, p = ""): string[] => Object.entries(R(o)).flatMap(([k, v]) => (v && typeof v === "object" && !Array.isArray(v) ? flat(v, `${p}${k}.`) : [`${p}${k}`]));
const getK = (o: unknown, path: string): unknown => path.split(".").reduce<unknown>((x, k) => R(x)[k], o);
const SHARE_REASONS = ["SHARE_NOT_READY", "SHARE_GENDER", "SHARE_NEEDS_SHOP", "SEX_REQUIRED", "SEX_NOT_NEEDED", "SHARE_INFANT"] as const;

try {
  await cleanup();

  // ═══════════════ N: ไม่ใช้เบราว์เซอร์ ═══════════════
  console.log("\n── N: ไฟล์ · ข้อความ · ตัวห่อ · เพศ · ด่าน ──");
  await st("N-1", "ขอบเขตไฟล์จากฐาน session/trips (รวมที่ยังไม่ commit): หน้า berths/** · components/trips/berths/** · DeparturePanel.tsx (B7 ข้อยกเว้น) · messages trips.json · ชุดตรวจนี้ · wo-notes b2 — ไม่แตะ src/lib/modules · prisma · fitness · core · platform · .env", () => {
    const base = execFileSync("git", ["merge-base", "HEAD", BASE_SHA], { cwd: ROOT }).toString().trim();
    const changed = execFileSync("git", ["diff", "--name-only", base], { cwd: ROOT }).toString().split("\n").filter(Boolean);
    const untracked = execFileSync("git", ["ls-files", "--others", "--exclude-standard", "--", "src", "scripts", "ledger", "prisma"], { cwd: ROOT }).toString().split("\n").filter(Boolean);
    const all = [...new Set([...changed, ...untracked])];
    eq(all.filter((f) => FORBIDDEN_RE.some((re) => re.test(f))), [], "ไฟล์ต้องห้าม");
    eq(all.filter((f) => !ALLOWED.some((re) => re.test(f))), [], "ไฟล์นอกขอบเขต");
    const panelDiff = execFileSync("git", ["diff", base, "--", PANEL], { cwd: ROOT }).toString();
    const minus = panelDiff.split("\n").filter((l) => /^-[^-]/.test(l)); ok(minus.length <= 2, `แผงรอบแก้เกินจำเป็น (ลบ ${minus.length} บรรทัด)`);
    // ORACLE-EDIT ที่ผู้คุมอนุญาต: l1.4b1 N-6 = 1 บรรทัด · l1.3b B-19 (1 บรรทัด) + B-32 (เลือกเคบินให้ quoteTrips รอบเตียง · ≤ 5 บรรทัด) — ทุกบรรทัดที่เพิ่มของ l1.3b ต้องอยู่ในสองข้อนั้น (มีคำ ORACLE-EDIT หรืออยู่ใต้คอมเมนต์ B-32)
    const nb = execFileSync("git", ["diff", "--numstat", base, "--", "scripts/qc-trips-l1.4b1.mts"], { cwd: ROOT }).toString().trim(); ok(!nb || /^1\t1\t/.test(nb), `ORACLE-EDIT l1.4b1 เกินหนึ่งบรรทัด: ${nb}`);
    const n3 = execFileSync("git", ["diff", "--numstat", base, "--", "scripts/qc-trips-l1.3b.mts"], { cwd: ROOT }).toString().trim().split("\t").map(Number); ok(!n3[0] || (n3[0] <= 5 && n3[1] <= 2), `ORACLE-EDIT l1.3b เกินขอบเขต: ${n3.join("/")}`);
  });
  await st("N-2", "ข้อความ th/en ครบคู่ (lvb.berth.* + lvb.dep.*) · ทุก t(\"lvb.…\") ในจอ+แผงรอบมีจริง · คีย์ b2 ครบ (err แชร์ 6 · shareConfirm 3 why · sex.label/why · bybed) · ไทยของเหตุแชร์ = REASON_TH ของบริการ · ข้อความเหตุผลเก็บเพศทำเครื่องหมายว่าเป็นตัวแทน · ไม่มีโควตา/เอเจนซี่/ชื่อแพลตฟอร์ม/อัตโนมัติ", () => {
    const TH = JSON.parse(read("src/messages/th/trips.json")), EN = JSON.parse(read("src/messages/en/trips.json"));
    for (const part of ["berth", "dep"]) {
      const th = R(R(TH.lvb)[part]), en = R(R(EN.lvb)[part]); const kt = flat(th), ke = flat(en);
      eq(kt.filter((k) => !ke.includes(k)), [], `${part}: มีใน th ไม่มีใน en`); eq(ke.filter((k) => !kt.includes(k)), [], `${part}: มีใน en ไม่มีใน th`);
      eq(kt.filter((k) => !String(getK(th, k) ?? "").trim() || !String(getK(en, k) ?? "").trim()), [], `${part}: ข้อความว่าง`);
    }
    const lvbTh = R(TH.lvb), all = flat(lvbTh);
    const used = new Set<string>();
    for (const f of [...SCREEN_FILES, PANEL]) for (const m of read(f).matchAll(/t\(\s*"lvb\.([A-Za-z0-9_.]+)"/g)) used.add(m[1]);
    eq([...used].filter((k) => !all.includes(k)), [], "คีย์ที่โค้ดใช้แต่ไม่มี");
    const need = [...SHARE_REASONS.map((x) => `berth.err.${x}`), "berth.err.nothingDone", ...["SHOP_CONFIRM", "UNKNOWN_SEX", "UNSPECIFIED"].flatMap((x) => [`berth.shareConfirm.title.${x}`, `berth.shareConfirm.body.${x}`, `berth.share.why.${x}`]),
      "berth.shareConfirm.go", "berth.shareConfirm.hidden", "berth.sex.label", "berth.sex.why", "berth.sex.xFirst", "berth.sex.xBusy", "berth.share.onlyRoom.M", "berth.share.onlyRoom.F", "berth.bybed.toWhole", "berth.bybed.largeNote", "dep.counterSale", "dep.openMap"];
    eq(need.filter((k) => !all.includes(k)), [], "คีย์ b2");
    const cap = read("src/lib/modules/trips/capacity.ts");
    for (const r of SHARE_REASONS) { const m = cap.match(new RegExp(`\\n\\s+${r}: "([^"]+)"`)); ok(m, `ไม่พบ REASON_TH.${r}`); eq(getK(lvbTh, `berth.err.${r}`), (m as RegExpMatchArray)[1], `ไทยของ ${r} = REASON_TH`); }
    ok(/ข้อความตัวแทน/.test(String(getK(lvbTh, "berth.sex.why"))) && /placeholder/i.test(String(getK(R(EN.lvb), "berth.sex.why"))), "เหตุผลเก็บเพศต้องทำเครื่องหมายว่าเป็นข้อความตัวแทน (รอ OQ262)");
    ok(/ขายได้ที่หน้าร้าน/.test(String(getK(lvbTh, "dep.counterSale"))), "ป้ายแผงรอบใหม่");
    const txt = [...flat(R(lvbTh.berth)).map((k) => `${getK(lvbTh.berth, k)} ${getK(R(EN.lvb).berth, k)}`), String(getK(lvbTh, "dep.counterSale")), String(getK(lvbTh, "dep.openMap"))].join("\n");
    ok(!/โควตา|quota|allot|เอเจนซี่|agency/i.test(txt), "โควตา/เอเจนซี่"); ok(!/shark/i.test(txt), "ชื่อแพลตฟอร์ม"); ok(!/อัตโนมัติ|automatic/i.test(txt), "อัตโนมัติ");
  });
  await st("N-3", "ทุกจุดเรียก server action ใน client component ผ่าน guarded(() => …Action(…)) · คีย์กันซ้ำของถือ/จองเลย/ยืนยันอยู่ครบ · กล่องยืนยันแชร์ส่งคำขอเดิม + confirmShare (คีย์ใหม่เพราะลายเซ็นคำขอเปลี่ยน)", () => {
    ok(CLIENT_FILES.length >= 4, `client ${CLIENT_FILES.join(",")}`);
    const bad: string[] = [];
    for (const f of CLIENT_FILES) {
      const src = stripComments(read(f)).split("\n").filter((l) => !/^\s*import\b/.test(l)).join("\n");
      const calls = [...src.matchAll(/\b(\w+Action)\s*\(/g)].length, wrapped = [...src.matchAll(/guarded\(\s*\(\)\s*=>\s*\w+Action\s*\(/g)].length;
      if (calls !== wrapped) bad.push(`${f}: เรียก ${calls} ห่อ ${wrapped}`);
    }
    eq(bad, [], "เรียก action นอกตัวห่อ");
    const bb = stripComments(read(`${COMP_DIR}/BerthBook.tsx`));
    ok(/const reqSig = `\$\{JSON\.stringify\(send\)\}/.test(bb) && /confirmShare: true as const/.test(bb), "คำขอยืนยันแชร์ = คำขอเดิม + confirmShare · ลายเซ็นคีย์จากคำขอที่ส่งจริง");
  });
  await st("N-4", "⚖️ เพศไม่ลง URL/searchParams/storage/log/data-*: จอไม่มี localStorage/sessionStorage/URLSearchParams/router/console · ไม่มี data-* ผูกค่าเพศ · ขอราคาไม่ส่งเพศ (bodyOf(false) · linesOf(…, false)) · action ของหน้าไม่ log · ผลผิดส่ง details แชร์เฉพาะ why", () => {
    const bad: string[] = [];
    for (const f of SCREEN_FILES) {
      const s = stripComments(read(f));
      for (const re of [/localStorage|sessionStorage|indexedDB/, /URLSearchParams|useSearchParams|router\.(push|replace)|history\.(push|replace)State/, /console\.\w+\(/, /document\.cookie/]) if (re.test(s)) bad.push(`${f}:${re.source}`);
      for (const m of s.matchAll(/data-(?!testid)[\w-]+=\{([^}]*)\}/g)) if (/sex|Sex/.test(m[1])) bad.push(`${f}: ${m[0].slice(0, 60)}`);
    }
    eq(bad, [], "ทางรั่วของเพศ");
    const bb = stripComments(read(`${COMP_DIR}/BerthBook.tsx`)); ok(/const sig = JSON\.stringify\(bodyOf\(false\)\)/.test(bb) && /quoteCabinsAction\(unitSlug, \{ departureId: map\.header\.departureId, picks: JSON\.parse\(sig\)/.test(bb), "ขอราคาต้องใช้คำขอที่ไม่มีเพศ");
    const a = stripComments(read(`${PAGE_DIR}/actions.ts`));
    ok(/export async function quoteCabinsAction[\s\S]*?linesOf\(m\.map, s\.unit\.id, picks, false\)/.test(a), "action ขอราคาไม่ใส่เพศ");
    ok(!/console\.|logger\.|\blog\(/.test(a), "action ของหน้าไม่ log");
    ok(/if \(d\.why === "UNKNOWN_SEX" \|\| d\.why === "SHOP_CONFIRM" \|\| d\.why === "UNSPECIFIED"\) keep\.why = d\.why;/.test(a) && !/keep\.(unitIds|berthSex|sex)\b/.test(a), "details แชร์เฉพาะ why");
    // m5: ข้อความบริการทุกทางของ errText ผ่านตัวกรองคำบอกเพศเดียวกัน (ชาย/หญิง/male/female)
    const ui = stripComments(read(`${COMP_DIR}/berth-ui.ts`));
    const et = ui.match(/export function errText\([\s\S]*?\n\}/)?.[0] ?? "";
    ok(et.length > 0 && !/messageTh/.test(et) && /svcMsg\(f\)/.test(et), "errText ใช้ messageTh นอกตัวกรอง");
    ok(/const SEX_WORD = \/ชาย\|หญิง\|male\|female\/i;/.test(ui) && /function svcMsg\(f: Fail\): string \| null \{\s*return f\.messageTh && !SEX_WORD\.test\(f\.messageTh\) \? f\.messageTh : null;/.test(ui), "ตัวกรองคำบอกเพศ");
    const allClient = CLIENT_FILES.filter((f) => !f.endsWith("berth-ui.ts")).map((f) => stripComments(read(f))).join("\n"); ok(!/messageTh/.test(allClient), "จอใช้ messageTh ตรง (ต้องผ่าน errText)");
  });
  await st("N-5", "server action ของหน้า: ตรวจสิทธิ์ก่อนเรียกบริการทุกตัว · ไม่รับ tenant/unit/actor/ราคาจาก client · picks แยกเตียงตรวจรูป (เพศ M/F/X เฉพาะเตียงที่เลือก · ไม่ซ้ำ) · ผังเข้า client ตัด shareSex/allowedSex/why/จำนวนผู้ไม่ทราบเพศเมื่อไม่มี passenger.view (ตัดซ้ำจากบริการ)", () => {
    const s = stripComments(read(`${PAGE_DIR}/actions.ts`));
    const fns = [...s.matchAll(/export async function (\w+)\(([^)]*)\)[^{]*\{([\s\S]*?)\n\}/g)];
    const SVC = /(quoteTrips|holdTripsAction|confirmTripsAction|bookTripsNowAction|extendHoldAction|releaseHoldAction|loadBerthMapAction|rawMap|mapFor|holdOnMap)\(/;
    const bad: string[] = [];
    for (const [, name, , body] of fns) { if (name === "loadBerthsAction") continue; const iPerm = body.search(/if \(!s\.has\("trips\.[\w.]+"\)/), iSvc = body.search(SVC); if (iPerm < 0 || iSvc < 0 || iPerm > iSvc) bad.push(name); }
    eq(bad, [], "เรียกบริการก่อนตรวจสิทธิ์"); ok(fns.length >= 7, `จำนวน action ${fns.length}`);
    ok(!/(x|input)\.(tenantId|unitId|actor|actorUserId|productId|optionId|priceOverrides|unitMinor|amount)\b/.test(s), "รับค่าต้องห้ามจาก client");
    ok(/v\.sex !== "M" && v\.sex !== "F" && v\.sex !== "X"/.test(s) && /!units\.includes\(v\.unitId\)/.test(s) && /sex\.some\(\(z\) => z\.unitId === v\.unitId\)/.test(s), "ตรวจรูปเพศต่อเตียง");
    ok(/if \(!canPax\) return \{ \.\.\.base, allowedSex: null, unknownSexOccupants: null \}/.test(s) && /canPax && "shareSex" in b/.test(s) && /allowedSex: canPax \? x\.allowedSex : null/.test(s), "ตัดข้อมูลเพศตามสิทธิ์");
  });
  await st("N-6", "จอไม่วาดของที่ห้าม: โควตา/ALLOTTED · เอเจนซี่/agentName · ชื่อแขก · ยอดเงินรายเคบิน · ย้าย/อัปเกรด · ชื่อแพลตฟอร์ม · มือถือไม่มีแยกเตียง (modeOf: narrow ⇒ WHOLE)", () => {
    const all = SCREEN_FILES.map((f) => stripComments(read(f))).join("\n").replace(/data-testid="[^"]*"/g, "");
    for (const re of [/ALLOTTED|quota|โควตา/i, /agentName|agency/i, /passengerName|guestName/, /\bshark\b/i, /upgrade|moveCabin/i]) ok(!re.test(all), `พบ ${re.source}`);
    ok(/const modeOf = \(id: string\): "WHOLE" \| "BERTH" => \(!narrow && /.test(stripComments(read(`${COMP_DIR}/BerthBook.tsx`))), "มือถือต้องเป็นทั้งห้องเสมอ");
  });

  // ═══════════════ F ฟิกซ์เจอร์ ═══════════════
  console.log("\n── F: ฟิกซ์เจอร์ (ร้าน · เรือ · ผัง · 4 รอบตามค่าตั้งแชร์ · ผู้เข้าพักเดิมผ่านบริการ) ──");
  const TR = R(await import("@/lib/modules/trips"));
  const SETI = R(await import("@/lib/core/settings"));
  const DCORE = R(await import("@/lib/modules/trips/liveaboard/deckplan-core"));
  const CAP = R(await import("@/lib/modules/trips/capacity"));
  const BLT = R(await import("@/lib/modules/trips/liveaboard/berths"));
  type World = { tA: string; uA: string; slug: string; U: Record<string, string>; dep: Record<"A" | "B" | "C" | "D" | "E", string>; prod: Rec; cab: Record<string, string>; types: Record<string, string>; vessel: string };
  let W = null as World | null;
  let worldErr = "";
  const SC = (w: World, who = "own") => ({ tenantId: w.tA, unitId: w.uA, channel: "COUNTER", actor: { kind: "STAFF", userId: w.U[who] } });
  const setS = async (w: World, changes: Rec[]) => { const r = R(await (SETI.setSettings as AnyFn)({ role: "OWNER", unitAccess: ["*"], permissions: {}, userId: w.U.own }, { tenantId: w.tA }, changes, { ackLegalWarn: true })); if (r.ok !== true) throw new Error(`setSettings ${fmt(r)}`); };
  const depSet = (dep: string, key: string, value: unknown): Rec => ({ key, scope: "DEPARTURE", scopeId: dep, value });
  const unitsOf = async (dep: string, cabinId: string) => q<{ id: string; code: string; kind: string; status: string; holdId: string | null; shareSex: string | null }>(`SELECT u.id, b.code, b."bedKind" kind, u.status, u."holdId", u."shareSex" FROM "TripUnit" u JOIN "VesselBerth" b ON b.id = u."berthId" WHERE u."departureId" = $1 AND u."cabinId" = $2 ORDER BY u."sortKey"`, [dep, cabinId]);
  const bline = (w: World, dep: string, units: string[], o: { sex?: string; whole?: string[]; qty?: number } = {}) => ({ productKind: "TRIP", unitId: w.uA, productId: String(w.prod.id), slotId: dep, optionId: String(w.prod.opt), pax: [{ paxTypeId: String(w.prod.adult), qty: o.qty ?? units.length }], extras: [], ...(o.whole ? { wholeCabinIds: o.whole } : { unitIds: units }), ...(o.sex ? { berthSex: units.map((u) => ({ unitId: u, sex: o.sex })) } : {}) });
  const svcHold = async (w: World, l: Rec) => {
    const qv = R(await (TR.quoteTrips as AnyFn)(SC(w), { lines: [l] }, {})); if (qv.ok !== true) throw new Error(`ราคา ${fmt(qv)}`);
    const h = R(await (TR.holdTrips as AnyFn)(SC(w), { quote: { lines: [l] }, quoteId: R(qv.value).quoteId, quoteExpiresAt: R(qv.value).expiresAt, idempotencyKey: `qcb2${hex(8)}`, holdPurpose: "SHOP_CONFIRM" }, {}));
    if (h.ok !== true) throw new Error(`ถือ ${fmt(h)}`); return String((R(h.value).holdIds as string[])[0]);
  };
  const buildWorld = async (): Promise<World> => {
    const tA = rid("t"), uA = rid("u"), slug = `${SLUG}u-${STAMP}`, U: Record<string, string> = {};
    await ins(pool, "Tenant", { id: tA, name: "อันดามันไดฟ์ (QC L1.4b2)", slug: `${SLUG}${STAMP}`, updatedAt: new Date() }); tenantIds.push(tA);
    await ins(pool, "BusinessUnit", { id: uA, tenantId: tA, type: "TRIPS", name: "ทริปเรือ", slug, settings: JSON.stringify({ timezone: "Asia/Bangkok" }), updatedAt: new Date() });
    const mkUser = async (tag: string, role: string, perms: Rec) => { const id = rid(`u${tag}`); await ins(pool, "User", { id, email: `${EMAIL}${tag}-${STAMP}@shark.local`, name: `พนักงาน ${tag}`, updatedAt: new Date() }); await ins(pool, "Membership", { id: rid("mb"), userId: id, tenantId: tA, role, unitAccess: JSON.stringify(role === "OWNER" ? ["*"] : [uA]), permissions: JSON.stringify(perms), acceptedAt: new Date(), updatedAt: new Date() }); U[tag] = id; };
    const SELL = { "trips.departure.view": true, "trips.seat.sell": true, "trips.booking.create": true };
    await mkUser("own", "OWNER", {});
    await mkUser("view", "STAFF", { "trips.departure.view": true });
    await mkUser("sell", "STAFF", SELL); // ขายได้ · ไม่มีสิทธิ์ดูผู้เดินทาง
    await mkUser("pax", "STAFF", { ...SELL, "trips.passenger.view": true }); // ขายได้ + ดูผู้เดินทาง (เห็นเพศ/allowedSex)
    const w0 = { tA, uA, U } as World;
    const unitSet = (key: string, value: unknown): Rec => ({ key, scope: "UNIT", scopeId: uA, value });
    await setS(w0, [
      unitSet("trips.sell.departureHorizonDays", 365), unitSet("trips.tax.vatRegistered", { registered: true, thresholdSatang: 180_000_000, warnAtPct: 90 }), unitSet("trips.pay.depositPct", 30), unitSet("trips.pay.depositBase", "TRIP_ONLY"),
      unitSet("trips.pay.balanceDueDaysBefore", 20), unitSet("trips.pay.overdueAction", "AUTO_RELEASE"), unitSet("trips.pay.overdueGraceHours", 0), unitSet("trips.sell.holdMinutes", 30),
      unitSet("trips.cancel.autoApproveUpTo", 100_000_000), unitSet("trips.cancel.shopCancelRefund", { EXTERNAL: 50, MIN_NOT_MET: 100, SHOP_FAULT: 100 }), unitSet("trips.cancel.moveFreeWithinDays", 60),
    ]);
    // เรือ + ผัง v1: ดาดฟ้า 1 = D1 (TWIN เหมาเท่านั้น) · ดาดฟ้า 2 = S1–S4 (BUNK ขายแยกเตียงได้ · 2 เตียงหลัก)
    const c = await pool.connect();
    const cab: Record<string, string> = {}, types: Record<string, string> = {};
    let vessel = "", ver = "";
    try {
      await c.query("BEGIN");
      vessel = rid("ves");
      await ins(c, "Vessel", { id: vessel, tenantId: tA, unitId: uA, code: `QC${hex(2).toUpperCase()}`, name: { th: "MV อันดามัน เอ็กซ์พลอเรอร์", en: "MV Andaman Explorer" }, status: "ACTIVE", maxGuests: 40, photoFileIds: [], resourceId: null, homePort: "ท่าเรือทับละมุ", updatedAt: new Date() });
      for (const [k, th, en] of [["D", "ดีลักซ์", "Deluxe"], ["S", "สแตนดาร์ด", "Standard"]] as const) { const id = rid("typ"); await ins(c, "VesselCabinType", { id, tenantId: tA, unitId: uA, vesselId: vessel, code: k, name: { th, en }, basePriceMinor: 100_000, currency: "THB", photoFileIds: [], sortOrder: 0, status: "ACTIVE", updatedAt: new Date() }); types[k] = id; }
      ver = rid("ver");
      await ins(c, "VesselDeckPlanVersion", { id: ver, tenantId: tA, unitId: uA, vesselId: vessel, version: 1, status: "DRAFT", updatedAt: new Date() });
      const spec = [
        { code: "D1", deck: 1, type: "D", bedType: "TWIN_OR_DOUBLE", sell: false, berths: [["1", "SINGLE"], ["2", "SINGLE"]] },
        ...["S1", "S2", "S3", "S4"].map((code) => ({ code, deck: 2, type: "S", bedType: "BUNK", sell: true, berths: [["1", "BUNK_LOWER"], ["2", "BUNK_UPPER"]] })),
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
        for (const [i, [bc, kind]] of s.berths.entries()) await ins(c, "VesselBerth", { id: rid("bt"), tenantId: tA, unitId: uA, versionId: ver, cabinId: cid, berthKey: rid("bk"), code: bc, sortOrder: i, sortKey: `${pad(s.deck, 3)}|${pad(so, 4)}|${pad(i, 2)}`, bedKind: kind, sellable: true, updatedAt: new Date() });
      }
      await c.query(`UPDATE "VesselDeckPlanVersion" SET status = 'PUBLISHED', "publishedAt" = now(), "effectiveFrom" = '2026-01-01', "berthCount" = (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = $1), "sellableBerthCount" = (SELECT count(*)::int FROM "VesselBerth" b WHERE b."versionId" = $1 AND b.sellable) WHERE id = $1`, [ver]);
      await c.query("COMMIT");
    } catch (e) { await c.query("ROLLBACK").catch(() => undefined); throw e; } finally { c.release(); }
    const pid = rid("prd"), opt = rid("opt"), adult = rid("pt"), child = rid("pt"), infant = rid("pt");
    await ins(pool, "TripProduct", { id: pid, tenantId: tA, unitId: uA, slug: `l14b2-${hex(5)}`, productType: "LIVEABOARD", sourceKind: "OWN", status: "DRAFT", title: JSON.stringify({ th: "สิมิลัน 4 วัน 3 คืน", en: "Similan 4D3N" }), body: "{}", currency: "THB", deepDive: false, crossBorder: false, vesselId: vessel, updatedAt: new Date() });
    await ins(pool, "TripOption", { id: opt, tenantId: tA, unitId: uA, productId: pid, name: JSON.stringify({ th: "ห้องรวม" }), durationMin: null, nights: 3, sortOrder: 1, active: true, updatedAt: new Date() });
    for (const [id, code, th, en, cc, so] of [[adult, "DIVER", "นักดำน้ำ", "Diver", true, 0], [child, "NONDIVER", "ไม่ดำน้ำ", "Non-diver", true, 1], [infant, "INFANT", "ทารก", "Infant", false, 2]] as const)
      await ins(pool, "TripPaxType", { id, tenantId: tA, unitId: uA, productId: pid, code, label: JSON.stringify({ th, en }), countsCapacity: cc, active: true, sortOrder: so, updatedAt: new Date() });
    const price = (paxTypeId: string | null, cabinTypeId: string | null, amountMinor: number) => ins(pool, "TripPrice", { id: rid("pr"), tenantId: tA, unitId: uA, productId: pid, optionId: null, paxTypeId, cabinTypeId, seasonId: null, departureId: null, currency: "THB", amountMinor, weekdayMask: null, priority: 0, updatedAt: new Date() });
    await price(adult, null, 100_000); await price(child, null, 80_000); await price(infant, null, 0);
    await price(null, types.D, 3_290_000); await price(child, types.D, 2_890_000); await price(infant, types.D, 0);
    await price(null, types.S, 2_790_000); await price(child, types.S, 2_390_000); await price(infant, types.S, 0);
    await ins(pool, "TripExtra", { id: rid("xp"), tenantId: tA, unitId: uA, productId: pid, kind: "PARK_FEE", basis: "PER_PAX", mandatory: true, priceMinor: 180_000, currency: "THB", commissionable: false, discountable: false, passThrough: true, taxKind: "NONE", name: JSON.stringify({ th: "ค่าอุทยาน", en: "Park fee" }), active: true, updatedAt: new Date() });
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
    const dep = { A: await mkDep(45), B: await mkDep(46), C: await mkDep(47), D: await mkDep(48), E: await mkDep(49) };
    const w: World = { tA, uA, slug, U, dep, prod: { id: pid, opt, adult, child, infant }, cab, types, vessel };
    const lower = async (d: string, code: string) => (await unitsOf(d, cab[code]))[0].id;
    // A = ค่าเริ่ม (เพศเดียวกัน · สวิตช์ปิด): S2 มีผู้เข้าพักเพศไม่ทราบ (ถือตอน T31=ANY) ⇒ ต้องพนักงานยืนยัน UNKNOWN_SEX · S3 ถือทั้งห้อง (หนี้ b1 ป้ายเต็ม)
    await setS(w, [depSet(dep.A, "trips.pax.cabinSharing", "ANY")]); await svcHold(w, bline(w, dep.A, [await lower(dep.A, "S2")])); await setS(w, [depSet(dep.A, "trips.pax.cabinSharing", "SAME_GENDER")]);
    await svcHold(w, bline(w, dep.A, [], { whole: [cab.S3], qty: 2 }));
    // B = แชร์ได้ทุกคน (ANY)
    await setS(w, [depSet(dep.B, "trips.pax.cabinSharing", "ANY")]);
    // C = เพศเดียวกัน + เปิดเก็บเพศ: S4 ผู้เข้าพักเพศไม่ทราบ (ถือตอน ANY) · S2 หญิง · S3 ไม่ระบุ (คนแรกของห้องว่าง · OC-1 ถือได้ทันที)
    await setS(w, [depSet(dep.C, "trips.pax.cabinSharing", "ANY")]); await svcHold(w, bline(w, dep.C, [await lower(dep.C, "S4")]));
    await setS(w, [depSet(dep.C, "trips.pax.cabinSharing", "SAME_GENDER"), depSet(dep.C, "trips.pax.cabinShareBySex", true)]);
    await svcHold(w, bline(w, dep.C, [await lower(dep.C, "S2")], { sex: "F" })); await svcHold(w, bline(w, dep.C, [await lower(dep.C, "S3")], { sex: "X" }));
    // D = ร้านยืนยันทีละคน (SHOP_CONFIRM): S2 มีผู้เข้าพัก
    await setS(w, [depSet(dep.D, "trips.pax.cabinSharing", "SHOP_CONFIRM")]); await svcHold(w, bline(w, dep.D, [await lower(dep.D, "S2")]));
    // E (รอบแก้ M1/M2) = เพศเดียวกัน + เปิดเก็บเพศ: S3 ผู้เข้าพักเพศไม่ทราบ (ถือตอน ANY) · S2 ไม่ระบุ (X) · S1 ว่าง
    await setS(w, [depSet(dep.E, "trips.pax.cabinSharing", "ANY")]); await svcHold(w, bline(w, dep.E, [await lower(dep.E, "S3")]));
    await setS(w, [depSet(dep.E, "trips.pax.cabinSharing", "SAME_GENDER"), depSet(dep.E, "trips.pax.cabinShareBySex", true)]);
    await svcHold(w, bline(w, dep.E, [await lower(dep.E, "S2")], { sex: "X" }));
    return w;
  };
  try { W = await buildWorld(); } catch (e) { worldErr = errMsg(e); console.log(`  ⚠️ ฟิกซ์เจอร์: ${worldErr}`); }
  const world = (): World => { if (!W) throw new SkipErr(`ไม่มีฟิกซ์เจอร์${worldErr ? ` (${worldErr})` : ""}`); return W; };
  const svcMap = async (w: World, dep: string, who = "own", canPax = false) => {
    const BM = R(await import("@/lib/modules/trips/liveaboard/berth-map"));
    const r = R(await (BM.loadBerthMapVM as AnyFn)(SC(w, who), { unitId: w.uA, departureId: dep }, { canViewBookings: true, canViewPassengers: canPax }));
    ok(r.ok === true, `loadBerthMapVM ${fmt(r)}`); return R(r.value);
  };
  const cabOf = (vm: Rec, code: string) => A(vm.decks).flatMap((d) => A(d.cabins)).find((c) => c.code === code) ?? {};
  const heldOf = async (dep: string) => n1(`SELECT held n FROM "TripDeparture" WHERE id = $1`, [dep]);
  const holdsN = async (dep: string) => n1(`SELECT count(*)::int n FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE'`, [dep]);
  await st("F-1", "ฟิกซ์เจอร์ผ่านบริการจริง: A S1 = NOT_READY · A S2 = NEEDS_SHOP · B S1 = OPEN · C S2 allowedSex F (เฉพาะผู้ดูผู้เดินทาง) · C S3 UNSPECIFIED · C S4 UNKNOWN_SEX · D S2 SHOP_CONFIRM · เพศในฐาน C S2=F S3=X S4=null", async () => {
    const w = world();
    const a = await svcMap(w, w.dep.A), b = await svcMap(w, w.dep.B), cP = await svcMap(w, w.dep.C, "own", true), cN = await svcMap(w, w.dep.C), d = await svcMap(w, w.dep.D, "own", true);
    eq([R(R(cabOf(a, "S1").sale).berths).state, R(R(cabOf(a, "S2").sale).berths).state, R(R(cabOf(b, "S1").sale).berths).state], ["NOT_READY", "NEEDS_SHOP", "OPEN"], "ป้ายแยกเตียง A/B");
    eq([R(cabOf(cP, "S2").share).allowedSex, R(cabOf(cN, "S2").share).allowedSex, R(cabOf(cP, "S3").share).why, R(cabOf(cP, "S4").share).why, R(cabOf(d, "S2").share).why], ["F", null, "UNSPECIFIED", "UNKNOWN_SEX", "SHOP_CONFIRM"], "อนุพันธ์แชร์");
    eq([(await unitsOf(w.dep.C, w.cab.S2))[0].shareSex, (await unitsOf(w.dep.C, w.cab.S3))[0].shareSex, (await unitsOf(w.dep.C, w.cab.S4))[0].shareSex], ["F", "X", null], "เพศในฐาน");
  });

  // ═══════════════ B เบราว์เซอร์ ═══════════════
  const sess = async (w: World, who: string, loc = "th") => {
    const token = `l14b2${randomBytes(24).toString("base64url")}`;
    await ins(pool, "Session", { id: rid("se"), userId: w.U[who], tokenHash: sha256hex(token), userAgent: "l14b2qc", idleExpiresAt: new Date(Date.now() + 2 * 3_600_000), expiresAt: new Date(Date.now() + 2 * 3_600_000) });
    return [{ name: "shark_session", value: token }, { name: "shark_tenant", value: w.tA }, { name: "LOCALE", value: loc }];
  };
  const cookieStr = (ck: { name: string; value: string }[]) => ck.map((c) => `${c.name}=${c.value}`).join("; ");
  const exe = (() => { const d = join(process.env.HOME ?? "/root", ".cache/ms-playwright"); try { const c = readdirSync(d).filter((x) => x.startsWith("chromium-")).map((x) => join(d, x, "chrome-linux/chrome")).find((p) => existsSync(p)); if (c) return c; } catch { /* */ } return existsSync("/usr/bin/google-chrome") ? "/usr/bin/google-chrome" : "/usr/bin/chromium-browser"; })();
  const browser = async () => (BR ??= await (createRequire(import.meta.url)("/root/dive3d/node_modules/puppeteer-core") as Any).launch({ executablePath: exe, headless: true, args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"] }));
  const PAGE_ERRORS: string[] = [];
  type Cap = { url: string; headers: Record<string, string>; body: string; resp?: string; ctype?: string };
  const page = async (w: World, o: { w?: number; who?: string; loc?: string; caps?: Cap[] } = {}): Promise<Any> => {
    const b = await browser(); const c = await b.createBrowserContext(); const p = await c.newPage();
    await p.setViewport({ width: o.w ?? 1440, height: 900, deviceScaleFactor: 1 });
    const ck = (await sess(w, o.who ?? "own", o.loc ?? "th")).map((x) => ({ ...x, domain: "127.0.0.1", path: "/" }));
    if (typeof c.setCookie === "function") await c.setCookie(...ck); else await p.setCookie(...ck);
    p.setDefaultTimeout(45_000); const logs: string[] = [];
    p.on("pageerror", (e: Error) => logs.push(errMsg(e)));
    p.on("console", (m: Any) => { if (m.type() === "error" && /hydrat|#418|#423|#425/i.test(String(m.text()))) logs.push(`console: ${String(m.text()).slice(0, 160)}`); });
    if (o.caps) {
      const caps = o.caps;
      p.on("request", (r: Any) => { const h = r.headers() as Record<string, string>; if (h["next-action"]) caps.push({ url: r.url(), headers: h, body: String(r.postData() ?? "") }); });
      p.on("response", async (r: Any) => { const h = r.request().headers() as Record<string, string>; if (!h["next-action"]) return; const body = String(r.request().postData() ?? ""); const cp = caps.find((x) => x.body === body && !x.resp); if (cp) { try { cp.resp = await r.text(); cp.ctype = String(r.headers()["content-type"] ?? ""); } catch { /* */ } } });
    }
    (p as Rec).__logs = logs; (p as Rec).__ctx = c;
    return p;
  };
  const close = async (p: Any) => { const logs = (p.__logs ?? []) as string[]; if (logs.length) { PAGE_ERRORS.push(...logs); console.log(`     ↳ pageerror: ${logs.slice(0, 3).join(" | ")}`); } await p.__ctx.close().catch(() => undefined); };
  const tid = (k: string) => `[data-testid="${k}"]`;
  const cabSel = (code: string) => `${tid("berth-cabin")}[data-cabin="${code}"]`;
  const URL_ = (w: World, dep: string) => `/app/u/${w.slug}/trips/departures/${dep}/berths`;
  const go = async (p: Any, w: World, dep: string) => { await p.goto(`${BASE}${URL_(w, dep)}`, { waitUntil: "networkidle0" }); await p.waitForSelector(tid("berth-screen")); await sleep(300); };
  const txt = async (p: Any, sel: string) => String(await p.$eval(sel, (e: Any) => e.innerText)).replace(/\s+/g, " ");
  const count = async (p: Any, sel: string) => Number((await p.$$(sel)).length);
  const attr = async (p: Any, sel: string, a: string) => p.$eval(sel, (e: Any, n: string) => e.getAttribute(n), a) as Promise<string | null>;
  const until = async <T,>(fn: () => Promise<T>, pred: (v: T) => boolean, what: string, ms = 25_000): Promise<T> => { const t0 = Date.now(); let v = await fn(); while (!pred(v) && Date.now() - t0 < ms) { await sleep(300); v = await fn(); } if (!pred(v)) throw new AssertFail(`${what}: ${fmt(v)}`); return v; };
  const overflowOf = async (p: Any) => p.evaluate(() => { const Wd = document.documentElement.clientWidth; return [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > Wd + 1 && getComputedStyle(e).position !== "fixed" && !e.closest("[class*='overflow-x-auto'],[class*='overflow-auto'],[class*='overflow-hidden'],[role='dialog']"); }).length; }) as Promise<number>;
  const overflowSample = async (p: Any) => p.evaluate(() => { const Wd = document.documentElement.clientWidth; return [...document.querySelectorAll("body *")].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.right > Wd + 1 && getComputedStyle(e).position !== "fixed"; }).slice(-3).map((e) => `${e.tagName.toLowerCase()}[${Math.round(e.getBoundingClientRect().right)}] ${String((e as HTMLElement).innerText ?? "").slice(0, 40)}`).join(" | "); }) as Promise<string>;
  const replay = async (c: Cap, cookie: string, body = c.body): Promise<{ status: number; text: string; ctype: string }> => {
    const h: Record<string, string> = { cookie };
    for (const k of ["next-action", "next-router-state-tree", "content-type", "accept"]) if (c.headers[k]) h[k] = c.headers[k] as string;
    const r = await fetch(c.url, { method: "POST", headers: h, body }); return { status: r.status, text: (await r.text()).slice(0, 4000), ctype: String(r.headers.get("content-type") ?? "") };
  };
  const need = () => { if (!BASE) throw new SkipErr("ไม่มี --base"); return world(); };
  const CAPS: Cap[] = [];
  /** ข้อความทั้งกล่อง (หัวข้อของ Dialog อยู่นอก berth-share-dialog) */
  const dlgTxt = async (p: Any) => String(await p.$eval(tid("berth-share-dialog"), (e: Any) => (e.closest('[role="dialog"]') ?? e).innerText)).replace(/\s+/g, " ");
  const quoteOk = (p: Any) => p.waitForSelector(`${tid("berth-quote")}[data-state="ok"]`);
  const bedSel = (u: string) => `${tid("berth-bed-pick")}[data-unit="${u}"]`;
  const sexSel = (u: string, i: 0 | 1 | 2) => `${tid("berth-sex")}[data-unit="${u}"] ${tid("berth-sex-opt")}[data-i="${i}"]`;
  /** ห้องที่มีผู้เข้าพักแล้ว: แตะ → แผง hold → "ขายเตียงที่ว่าง" → กล่องแยกเตียง */
  const sellFree = async (p: Any, code: string) => { await p.click(cabSel(code)); await p.waitForSelector(tid("berth-sell-free")); await p.click(tid("berth-sell-free")); await p.waitForSelector(`${tid("berth-book-pax")}[data-mode="BERTH"]`); };
  /** ห้องว่าง: แตะ → กล่องจอง → สลับเป็นแยกเตียง */
  const byBed = async (p: Any, code: string) => { await p.click(cabSel(code)); await p.waitForSelector(`${tid("berth-mode")}[data-v="BERTH"]`); await p.click(`${tid("berth-mode")}[data-v="BERTH"]`); await p.waitForSelector(`${tid("berth-book-pax")}[data-mode="BERTH"]`); };
  const second = async (dep: string, code: string) => (await unitsOf(dep, W?.cab[code] ?? ""))[1].id;
  const first = async (dep: string, code: string) => (await unitsOf(dep, W?.cab[code] ?? ""))[0].id;
  console.log("\n── B: จอบนเบราว์เซอร์ ──");

  await st("B-1", "B4 ① ค่าเริ่ม (รอบ A · ผู้ขาย): S1 ห้องว่าง ⇒ ปุ่ม \"แยกเตียง\" กดไม่ได้ + ป้าย \"ขายแยกเตียงยังไม่เปิด — จองทั้งห้อง\" · การ์ด S2 ป้ายต้องพนักงานยืนยัน (data-state NEEDS_SHOP) · หนี้ b1: S3 ถือทั้งห้อง (ไม่มีเตียงว่าง) ⇒ ไม่มีป้ายแยกเตียง/\"เต็ม\"", async () => {
    const w = need(); const p = await page(w, { who: "sell" });
    try {
      await go(p, w, w.dep.A);
      eq(await attr(p, `${cabSel("S2")} ${tid("berth-share")}`, "data-state"), "NEEDS_SHOP", "ป้าย S2");
      const head = await txt(p, tid("berth-share-mode")); ok(head.includes("แยกเตียง: เพศเดียวกัน") && !head.includes("เปิดเก็บเพศแล้ว"), `ป้ายหัวแยกเตียง: ${head}`);
      eq(await count(p, `${cabSel("S3")} ${tid("berth-share")}`), 0, "S3 ไม่มีป้ายแยกเตียง"); ok(!/เต็ม/.test(await txt(p, cabSel("S3"))), "S3 มีคำว่าเต็ม");
      await p.click(cabSel("S1")); await p.waitForSelector(tid("berth-bybed-notready"));
      eq(await p.$eval(`${tid("berth-mode")}[data-v="BERTH"]`, (e: Any) => e.disabled), true, "ปุ่มแยกเตียงต้องกดไม่ได้");
      ok((await txt(p, tid("berth-bybed-notready"))).includes("ขายแยกเตียงยังไม่เปิด — จองทั้งห้อง"), "ข้อความ ①");
      eq((p.__logs as string[]).length, 0, "pageerror");
    } finally { await close(p); }
  });

  const shots: { name: string; width: number; over: number }[] = [];
  const shoot = async (name: string, o: { who?: string; loc?: string; dep: "A" | "B" | "C" | "D"; url?: (w: World) => string; widths?: number[]; viewport?: boolean; act?: (p: Any, width: number) => Promise<void> }) => {
    const w = world();
    for (const width of o.widths ?? [1440, 1024, 360]) {
      const p = await page(w, { w: width, who: o.who, loc: o.loc });
      try {
        if (o.url) { await p.goto(`${BASE}${o.url(w)}`, { waitUntil: "networkidle0" }); await sleep(400); } else await go(p, w, w.dep[o.dep]);
        if (o.act) { await o.act(p, width); await sleep(500); }
        const over = await overflowOf(p); shots.push({ name, width, over }); if (over) console.log(`     ↳ ล้น ${name}-${width}: ${await overflowSample(p)}`);
        if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: join(SHOTS, `${name}-${width}.png`), fullPage: !o.viewport }); }
      } catch (e) { shots.push({ name, width, over: -1 }); console.log(`  ⚠️ ภาพ ${name}-${width}: ${errMsg(e)}`); } finally { await close(p); }
    }
  };
  await st("B-2", "ภาพทุกฉาก (ก่อนเขียนฐาน): B1 ผังแชร์ (ผู้ดูผู้เดินทาง) · B4 ① ② ③ ④ก · B4c · B6 · B7 แผงรอบ · มือถือ · อังกฤษ — 360/1024/1440 ไม่ล้น · ไม่มี pageerror · มือถือไม่มีช่องเพศ/กล่องแชร์", async () => {
    need(); const e0 = PAGE_ERRORS.length;
    await shoot("b4-01-map-share", { dep: "C", who: "pax", act: async (p) => { ok((await txt(p, tid("berth-share-mode"))).includes("เปิดเก็บเพศแล้ว"), "ป้ายหัว: เปิดเก็บเพศ"); ok(!/ไม่ทราบเพศ · มีผู้เข้าพักไม่ทราบเพศ/.test(await txt(p, cabSel("S4"))), "ป้าย S4 ซ้ำคำ"); await p.click(cabSel("S2")); await p.waitForSelector(tid("berth-holdpanel")); } });
    await shoot("b4-02-notready", { dep: "A", act: async (p) => { await p.click(cabSel("S1")); await p.waitForSelector(tid("berth-book")); } });
    await shoot("b4-03-any", { dep: "B", widths: [1440, 1024], act: async (p) => { await byBed(p, "S1"); await p.click(bedSel(await first(W?.dep.B ?? "", "S1"))); await quoteOk(p); } });
    await shoot("b4-04-sex", { dep: "C", who: "pax", widths: [1440, 1024], act: async (p) => { await sellFree(p, "S2"); const u = await second(W?.dep.C ?? "", "S2"); await p.click(bedSel(u)); await p.click(sexSel(u, 1)); await quoteOk(p); ok(await count(p, tid("berth-only-sex")), "ป้ายรับเฉพาะ"); } });
    await shoot("b4-05-x-first", { dep: "C", widths: [1440], act: async (p) => { await byBed(p, "S1"); const u = await first(W?.dep.C ?? "", "S1"); await p.click(bedSel(u)); await p.click(sexSel(u, 2)); await p.waitForSelector(`${tid("berth-sex-x")}[data-busy="0"]`); } });
    await shoot("b4c-06-unknown", { dep: "C", who: "pax", widths: [1440, 1024], viewport: true, act: async (p) => { await sellFree(p, "S4"); const u = await second(W?.dep.C ?? "", "S4"); await p.click(bedSel(u)); await p.click(sexSel(u, 1)); await quoteOk(p); await p.click(tid("berth-hold-btn")); await p.waitForSelector(`${tid("berth-share-dialog")}[data-why="UNKNOWN_SEX"]`); } });
    await shoot("b6-07-gender", { dep: "C", widths: [1440, 1024], act: async (p) => { await sellFree(p, "S2"); const u = await second(W?.dep.C ?? "", "S2"); await p.click(bedSel(u)); await p.click(sexSel(u, 0)); await quoteOk(p); await p.click(tid("berth-hold-btn")); await p.waitForSelector(tid("berth-book-error")); } });
    await shoot("b7-08-panel", { dep: "A", url: (w) => `/app/u/${w.slug}/trips/departures?view=trips&dep=${w.dep.A}`, act: async (p) => { await p.waitForSelector(tid("trips-dep-openmap")); } });
    await shoot("b4-09-mobile", { dep: "C", who: "pax", widths: [360], act: async (p) => { await p.click(cabSel("S1")); await p.waitForSelector(tid("berth-book")); eq([await count(p, tid("berth-mode")), await count(p, tid("berth-sexbox")), await count(p, tid("berth-bybed-large")), await count(p, tid("berth-bybed-large-map"))], [0, 0, 1, 1], "มือถือ: ไม่มีสลับ/ช่องเพศ · มีหมายเหตุจอใหญ่ (กล่อง + ผัง)"); } });
    await shoot("b4-10-en", { dep: "C", who: "pax", loc: "en", widths: [1440, 1024], act: async (p) => { await sellFree(p, "S2"); ok(/Women only|takes women/i.test(await txt(p, tid("berth-only-sex"))), "อังกฤษ"); } });
    eq(shots.filter((s) => s.over !== 0), [], "ภาพล้นแนวนอน/ถ่ายไม่ได้"); eq(shots.length, 21, "จำนวนภาพ (3 ฉาก × 3 · 5 ฉาก × 2 · 2 ฉาก × 1)");
    eq(PAGE_ERRORS.slice(e0), [], "pageerror/hydration");
  });

  await st("B-3", "B4 ② แชร์ได้ทุกคน (รอบ B · ผู้ขาย) ถือแยกเตียงจริง: S1 → แยกเตียง → เลือก S1-1 · ไม่มีช่องเพศ · ถือ ⇒ TripHold ACTIVE ครอบเตียงเดียว · TripUnit HELD shareSex NULL · ตัวนับ held +1 · ห้องเหลือเตียงว่าง 1", async () => {
    const w = need(); const p = await page(w, { who: "sell", caps: CAPS }); const u = await first(w.dep.B, "S1");
    const h0 = await heldOf(w.dep.B), n0 = await holdsN(w.dep.B);
    try {
      await go(p, w, w.dep.B); await byBed(p, "S1"); await p.click(bedSel(u));
      eq([await count(p, tid("berth-sexbox")), await count(p, tid("berth-bybed-nosex"))], [0, 1], "ไม่มีช่องเพศ");
      await quoteOk(p); await p.click(tid("berth-hold-btn"));
      await until(() => holdsN(w.dep.B), (v) => v === n0 + 1, "มี hold ใหม่");
      const h = R((await q(`SELECT "unitIds" FROM "TripHold" WHERE "departureId" = $1 AND status = 'ACTIVE' ORDER BY "createdAt" DESC LIMIT 1`, [w.dep.B]))[0]); eq(h.unitIds, [u], "เตียงของ hold");
      const row = (await unitsOf(w.dep.B, w.cab.S1))[0]; eq([row.status, row.shareSex], ["HELD", null], "TripUnit");
      eq(await heldOf(w.dep.B), h0 + 1, "ตัวนับ held");
      eq(R(R(cabOf(await svcMap(w, w.dep.B), "S1").sale).berths).free, 1, "เตียงว่างของ S1");
      await p.waitForSelector(tid("berth-toast")); eq((p.__logs as string[]).length, 0, "pageerror");
    } finally { await close(p); }
  });

  await st("B-4", "B4 ③ เพศเดียวกัน + เปิดเก็บเพศ (รอบ C · ผู้ดูผู้เดินทาง) ถือแยกเตียงจริง: S1 → เลือก S1-2 → เลือก \"หญิง\" · ข้อความเหตุผล ⚖️ (ตัวแทน) · ถือ ⇒ shareSex = F ในฐาน · held +1 · เพศไม่อยู่ใน URL/localStorage/sessionStorage · คำขอราคาไม่มี berthSex · คำขอถือมี berthSex", async () => {
    const w = need(); const caps: Cap[] = []; const p = await page(w, { who: "pax", caps }); const u = await second(w.dep.C, "S1");
    const h0 = await heldOf(w.dep.C);
    try {
      await go(p, w, w.dep.C); await byBed(p, "S1"); await p.click(bedSel(u)); await p.waitForSelector(tid("berth-sexbox"));
      ok((await txt(p, tid("berth-sex-why"))).includes("ข้อความตัวแทน"), "เหตุผลการเก็บเพศ (ตัวแทน)");
      await p.click(sexSel(u, 1)); await quoteOk(p); await p.click(tid("berth-hold-btn"));
      await until(async () => (await unitsOf(w.dep.C, w.cab.S1))[1], (r) => r.status === "HELD", "S1-2 ถือแล้ว");
      eq((await unitsOf(w.dep.C, w.cab.S1))[1].shareSex, "F", "shareSex"); eq(await heldOf(w.dep.C), h0 + 1, "ตัวนับ held");
      const store = String(await p.evaluate(() => JSON.stringify({ l: { ...localStorage }, s: { ...sessionStorage }, u: location.href })));
      ok(!/berthSex|shareSex|"sex"|[?&][^=]*sex/i.test(store) && !/[?&].*=(M|F|X)\b/.test(store), `เพศในที่เก็บ/URL: ${store.slice(0, 200)}`);
      const qReq = caps.filter((c) => /"picks"/.test(c.body) && !/idempotencyKey/.test(c.body)), hReq = caps.filter((c) => /idempotencyKey/.test(c.body) && /"picks"/.test(c.body));
      ok(qReq.length > 0 && hReq.length > 0, `จับคำขอ ราคา ${qReq.length} ถือ ${hReq.length}`);
      ok(qReq.every((c) => !/berthSex|"sex"/.test(c.body)), "คำขอราคาส่งเพศ"); ok(hReq.some((c) => /berthSex/.test(c.body)), "คำขอถือไม่มีเพศ");
      CAPS.push(...hReq.map((c) => ({ ...c })));
      eq((p.__logs as string[]).length, 0, "pageerror");
    } finally { await close(p); }
  });

  await st("B-5", "⚖️ ผู้ไม่มี trips.passenger.view (รอบ C): HTML/props ไม่มี shareSex · allowedSex M/F · why · จำนวนผู้ไม่ทราบเพศ · ไม่มีป้าย \"ห้องนี้รับเฉพาะ…\" · ไม่มีรายการเพศรายเตียง — ตัวควบคุมบวก: ผู้ดูผู้เดินทางเห็นทั้งหมดใน HTML และป้าย", async () => {
    const w = need();
    const html = async (who: string) => { const r = await fetch(`${BASE}${URL_(w, w.dep.C)}`, { headers: { cookie: cookieStr(await sess(w, who)) } }); ok(r.status === 200, `status ${r.status}`); return r.text(); };
    const pos = await html("pax"), neg = await html("sell");
    const RE = { sex: /shareSex/, allowed: /allowedSex\\?"\s*:\s*\\?"[MF]/, why: /\\?"why\\?"\s*:\s*\\?"(UNKNOWN_SEX|UNSPECIFIED|SHOP_CONFIRM)/, unk: /unknownSexOccupants\\?"\s*:\s*\d/ };
    eq(Object.fromEntries(Object.entries(RE).map(([k, re]) => [k, re.test(pos)])), { sex: true, allowed: true, why: true, unk: true }, "ตัวควบคุมบวก (ผู้ดูผู้เดินทาง)");
    eq(Object.fromEntries(Object.entries(RE).map(([k, re]) => [k, re.test(neg)])), { sex: false, allowed: false, why: false, unk: false }, "ผู้ไม่มีสิทธิ์ดูผู้เดินทาง");
    const p = await page(w, { who: "sell" });
    try {
      await go(p, w, w.dep.C); await p.click(cabSel("S2")); await p.waitForSelector(tid("berth-holdpanel")); eq(await count(p, tid("berth-sex-list")), 0, "เพศรายเตียงบนแผง");
      await p.click(tid("berth-sell-free")); await p.waitForSelector(tid("berth-bybed")); eq(await count(p, tid("berth-only-sex")), 0, "ป้ายรับเฉพาะ");
      const dom = String(await p.content()); ok(!RE.sex.test(dom) && !RE.allowed.test(dom), "DOM มีค่าเพศ");
    } finally { await close(p); }
  });

  await st("B-6", "B4c UNSPECIFIED จริง (รอบ C S3 มีผู้ไม่ระบุเพศ · ผู้ขาย): เลือก S3-2 ชาย → ถือ ⇒ กล่องยืนยัน data-why UNSPECIFIED (ไม่ถือ) → ยืนยัน ⇒ ถือสำเร็จ · shareSex = M · AuditLog share_confirmed why UNSPECIFIED ไม่มีค่าเพศ", async () => {
    const w = need(); const p = await page(w, { who: "sell" }); const u = await second(w.dep.C, "S3"); const n0 = await holdsN(w.dep.C);
    try {
      await go(p, w, w.dep.C); await sellFree(p, "S3"); await p.click(bedSel(u)); await p.click(sexSel(u, 0)); await quoteOk(p); await p.click(tid("berth-hold-btn"));
      await p.waitForSelector(`${tid("berth-share-dialog")}[data-why="UNSPECIFIED"]`); eq(await holdsN(w.dep.C), n0, "ยังไม่ถือก่อนยืนยัน");
      ok((await txt(p, tid("berth-share-dialog"))).includes("ไม่แสดงเพศของผู้เข้าพักคนอื่น"), "บอกว่าไม่แสดงเพศผู้อื่น");
      await p.click(tid("berth-share-go"));
      await until(async () => (await unitsOf(w.dep.C, w.cab.S3))[1], (r) => r.status === "HELD", "S3-2 ถือแล้ว");
      eq((await unitsOf(w.dep.C, w.cab.S3))[1].shareSex, "M", "shareSex");
      const au = await q<{ a: string }>(`SELECT "after"::text a FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.berth.share_confirmed' AND "after"->>'cabinId' = $2 AND "after"->>'departureId' = $3`, [w.tA, w.cab.S3, w.dep.C]);
      eq(au.length, 1, "audit ยืนยันแชร์"); ok(/UNSPECIFIED/.test(au[0].a) && !/"[MFX]"|sex/i.test(au[0].a), `audit: ${au[0].a}`);
      eq((p.__logs as string[]).length, 0, "pageerror");
    } finally { await close(p); }
  });

  await st("B-7", "B4c UNKNOWN_SEX จริง (รอบ C S4): ผู้ดูผู้เดินทางเห็นคำเตือน \"ตรวจรายชื่อก่อนยืนยัน\" + จำนวนผู้ไม่ทราบเพศ · ผู้ขายเห็นคำเตือนแต่ไม่มีจำนวน · ยกเลิก ⇒ ไม่ถือ (ฐานไม่เปลี่ยน)", async () => {
    const w = need(); const u = await second(w.dep.C, "S4"); const n0 = await holdsN(w.dep.C);
    for (const who of ["pax", "sell"]) {
      const p = await page(w, { who });
      try {
        await go(p, w, w.dep.C); await sellFree(p, "S4"); await p.click(bedSel(u)); await p.click(sexSel(u, 1)); await quoteOk(p); await p.click(tid("berth-hold-btn"));
        await p.waitForSelector(`${tid("berth-share-dialog")}[data-why="UNKNOWN_SEX"]`);
        ok((await dlgTxt(p)).includes("ตรวจรายชื่อก่อนยืนยัน"), "คำเตือน");
        eq(await count(p, tid("berth-share-unknown")), who === "pax" ? 1 : 0, `จำนวนผู้ไม่ทราบเพศ (${who})`);
        await p.click(tid("berth-share-cancel")); await sleep(400); eq(await count(p, tid("berth-share-dialog")), 0, "ปิดกล่อง");
        eq((p.__logs as string[]).length, 0, "pageerror");
      } finally { await close(p); }
    }
    eq(await holdsN(w.dep.C), n0, "ไม่ถือ"); eq((await unitsOf(w.dep.C, w.cab.S4))[1].status, "FREE", "S4-2 ว่าง");
  });

  await st("B-8", "B4c SHOP_CONFIRM จริง (รอบ D S2 · ผู้ขาย): แยกเตียงไม่มีช่องเพศ → ถือ ⇒ กล่องยืนยัน SHOP_CONFIRM → ยืนยัน ⇒ S2-2 HELD shareSex NULL · audit why SHOP_CONFIRM · ค่าเพศว่างทั้งรอบ D", async () => {
    const w = need(); const p = await page(w, { who: "sell" }); const u = await second(w.dep.D, "S2");
    try {
      await go(p, w, w.dep.D); await sellFree(p, "S2"); await p.click(bedSel(u)); eq(await count(p, tid("berth-sexbox")), 0, "ไม่มีช่องเพศ");
      await quoteOk(p); await p.click(tid("berth-hold-btn")); await p.waitForSelector(`${tid("berth-share-dialog")}[data-why="SHOP_CONFIRM"]`); await p.click(tid("berth-share-go"));
      await until(async () => (await unitsOf(w.dep.D, w.cab.S2))[1], (r) => r.status === "HELD", "S2-2 ถือแล้ว");
      eq(await n1(`SELECT count(*)::int n FROM "TripUnit" WHERE "departureId" = $1 AND "shareSex" IS NOT NULL`, [w.dep.D]), 0, "ไม่เก็บเพศ");
      eq(await n1(`SELECT count(*)::int n FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.berth.share_confirmed' AND "after"->>'why' = 'SHOP_CONFIRM'`, [w.tA]), 1, "audit");
      eq((p.__logs as string[]).length, 0, "pageerror");
    } finally { await close(p); }
  });

  await st("B-9", "B4c UNKNOWN_SEX แบบสวิตช์ปิด (รอบ A S2 ผู้เข้าพักเดิมไม่ทราบเพศ · ผู้ขาย): ไม่มีช่องเพศ · ป้ายต้องพนักงานยืนยันในกล่อง → ถือ ⇒ กล่องยืนยัน → ยืนยัน ⇒ ถือสำเร็จ shareSex NULL", async () => {
    const w = need(); const p = await page(w, { who: "sell" }); const u = await second(w.dep.A, "S2");
    try {
      await go(p, w, w.dep.A); await sellFree(p, "S2"); await p.click(bedSel(u));
      eq([await count(p, tid("berth-sexbox")), await count(p, tid("berth-bybed-needsshop"))], [0, 1], "ไม่มีช่องเพศ · มีป้ายต้องยืนยัน");
      await quoteOk(p); await p.click(tid("berth-hold-btn")); await p.waitForSelector(`${tid("berth-share-dialog")}[data-why="UNKNOWN_SEX"]`); await p.click(tid("berth-share-go"));
      await until(async () => (await unitsOf(w.dep.A, w.cab.S2))[1], (r) => r.status === "HELD", "S2-2 ถือแล้ว"); eq((await unitsOf(w.dep.A, w.cab.S2))[1].shareSex, null, "ไม่เก็บเพศ");
      eq((p.__logs as string[]).length, 0, "pageerror");
    } finally { await close(p); }
  });

  let GENDER_CAP = null as Cap | null;
  await st("B-10", "B6 จริง: SHARE_GENDER (รอบ C S2 มีผู้หญิง · ผู้ขายเลือกชาย) ⇒ ข้อความบริการ \"ห้องนี้รับผู้เข้าพักเพศอื่น\" + \"ยังไม่ได้ถือหรือจองอะไร\" ไม่มีคำว่าชาย/หญิง · คำตอบของ action ไม่มีค่าเพศ · ฐานไม่เปลี่ยน · SHARE_INFANT (รอบ B S3 + ทารก) ⇒ ข้อผิดในราคา + ปุ่มเปลี่ยนเป็นจองทั้งห้อง ⇒ กลับเป็นทั้งห้อง", async () => {
    const w = need(); const caps: Cap[] = []; const n0 = await holdsN(w.dep.C);
    const p = await page(w, { who: "sell", caps }); const u = await second(w.dep.C, "S2");
    try {
      await go(p, w, w.dep.C); await sellFree(p, "S2"); await p.click(bedSel(u)); await p.click(sexSel(u, 0)); await quoteOk(p); await p.click(tid("berth-hold-btn"));
      await p.waitForSelector(tid("berth-book-error")); const e = await txt(p, tid("berth-book-error"));
      ok(e.includes(String(R(CAP.REASON_TH).SHARE_GENDER)) && e.includes("ยังไม่ได้ถือหรือจองอะไร"), `ข้อความ: ${e}`); ok(!/ชาย|หญิง/.test(e), "ข้อความบอกเพศ");
      // คำตอบดิบของ action ถือ: ยิงคำขอเดิมซ้ำ (คีย์ใหม่ · ผลเดิม SHARE_GENDER · ไม่มีการเขียน) ด้วย session ผู้ขาย — เบราว์เซอร์ไม่ให้อ่านตัวคำตอบสตรีมของ action
      const hq = caps.find((c) => /idempotencyKey/.test(c.body)); ok(hq, "จับคำขอถือ");
      const rr = await replay(hq as Cap, cookieStr(await sess(w, "sell")), (hq as Cap).body.replace(/"idempotencyKey":"[^"]+"/, `"idempotencyKey":"qcb2g${hex(6)}"`));
      ok(/SHARE_GENDER/.test(rr.text) && !/shareSex|berthSex|allowedSex|"sex"/.test(rr.text), `คำตอบ: ${rr.text.slice(0, 200)}`);
      GENDER_CAP = { ...(hq as Cap), resp: rr.text, ctype: rr.ctype };
      eq(await holdsN(w.dep.C), n0, "ไม่ถือ");
    } finally { await close(p); }
    const p2 = await page(w, { who: "sell" });
    try {
      await go(p2, w, w.dep.B); await byBed(p2, "S3"); await p2.click(bedSel(await first(w.dep.B, "S3")));
      await p2.click(`${tid("berth-pax-inc")}[data-cabin="S3"][data-pax="INFANT"]`);
      await p2.waitForSelector(`${tid("berth-quote-error")}[data-reason="SHARE_INFANT"]`);
      ok((await txt(p2, tid("berth-quote-error"))).includes("ยังไม่ได้ถือหรือจองอะไร"), "บอกว่ายังไม่ได้ทำอะไร");
      await p2.click(tid("berth-to-whole")); await p2.waitForSelector(`${tid("berth-book-pax")}[data-cabin="S3"][data-mode="WHOLE"]`);
      eq((p2.__logs as string[]).length, 0, "pageerror");
    } finally { await close(p2); }
  });

  await st("B-11", "B6 จำลอง (ดักคำตอบของ action ถือ · ไม่ถึงเซิร์ฟเวอร์): BERTH_TAKEN(เตียงปิด) · CABIN_WHOLE_ONLY · MIXED_CABIN_TYPES · BERTH_PAX_MISMATCH · PRICE_MISSING · CABIN_CHANGED · MULTI_CABIN_SPLIT_REQUIRED · SHARE_NOT_READY · SEX_REQUIRED · SEX_NOT_NEEDED · EXTRA_PAX_INVALID · SHARE_NEEDS_SHOP(why) ⇒ ไทย = messageTh (เหตุ §4.8) / messages · ทุกข้อบอกว่ายังไม่ได้ถือหรือจองอะไร · อังกฤษจาก messages · ฐานไม่เปลี่ยน", async () => {
    const w = need(); const cp = GENDER_CAP; ok(cp && cp.resp, "ไม่มีคำตอบต้นแบบจาก B-10");
    const TH = R(R(R(JSON.parse(read("src/messages/th/trips.json")).lvb).berth)), EN = R(R(R(JSON.parse(read("src/messages/en/trips.json")).lvb).berth));
    const RT = R(CAP.REASON_TH), BL = R(BLT.BERTH_LINE_TH);
    const cases: { code: string; reason: string; details?: Rec; svc?: string; th: string; en: string; dialog?: string }[] = [
      { code: "BERTH_TAKEN", reason: "", details: { status: "BLOCKED" }, th: String(R(TH.err).BERTH_BLOCKED), en: String(R(EN.err).BERTH_BLOCKED) },
      { code: "VALIDATION", reason: "CABIN_WHOLE_ONLY", svc: String(BL.CABIN_WHOLE_ONLY), th: String(BL.CABIN_WHOLE_ONLY), en: String(R(EN.err).CABIN_WHOLE_ONLY) },
      { code: "VALIDATION", reason: "MIXED_CABIN_TYPES", th: String(R(TH.err).MIXED_CABIN_TYPES), en: String(R(EN.err).MIXED_CABIN_TYPES) },
      { code: "VALIDATION", reason: "BERTH_PAX_MISMATCH", th: String(R(TH.err).BERTH_PAX_MISMATCH), en: String(R(EN.err).BERTH_PAX_MISMATCH) },
      { code: "VALIDATION", reason: "PRICE_MISSING", th: String(R(TH.err).PRICE_MISSING), en: String(R(EN.err).PRICE_MISSING) },
      { code: "PRICE_CHANGED", reason: "CABIN_CHANGED", th: String(R(TH.book).cabinChanged), en: String(R(EN.book).cabinChanged) },
      { code: "VALIDATION", reason: "MULTI_CABIN_SPLIT_REQUIRED", th: String(R(TH.err).MULTI_CABIN_SPLIT_REQUIRED), en: String(R(EN.err).MULTI_CABIN_SPLIT_REQUIRED) },
      ...(["SHARE_NOT_READY", "SEX_REQUIRED", "SEX_NOT_NEEDED"] as const).map((r) => ({ code: r === "SHARE_NOT_READY" ? "SLOT_CLOSED" : "VALIDATION", reason: r, svc: String(RT[r]), th: String(RT[r]), en: String(R(EN.err)[r]) })),
      { code: "VALIDATION", reason: "EXTRA_PAX_INVALID", svc: "ประเภทผู้เดินทางของเตียงเสริมไม่อยู่ในรายการ", th: "ประเภทผู้เดินทางของเตียงเสริมไม่อยู่ในรายการ", en: String(R(EN.err).EXTRA_PAX_INVALID) },
      { code: "SLOT_CLOSED", reason: "SHARE_NEEDS_SHOP", details: { why: "UNSPECIFIED" }, th: "", en: "", dialog: "UNSPECIFIED" },
    ];
    /** แทนวัตถุผลผิด {"ok":false,…} ในคำตอบต้นแบบ (จับวงเล็บให้ครบ · ไม่แตะส่วนอื่นของคำตอบ) */
    const forge = (c: (typeof cases)[number]) => {
      const src = String(cp?.resp); const i = src.indexOf('{"ok":false'); let d = 0, j = i;
      for (; j < src.length; j++) { const ch = src[j]; if (ch === '"') { j++; while (j < src.length && src[j] !== '"') { if (src[j] === "\\") j++; j++; } continue; } if (ch === "{") d++; else if (ch === "}") { d--; if (d === 0) break; } }
      const obj = { ok: false, code: c.code, ...(c.svc ? { messageTh: c.svc } : {}), ...(c.reason ? { reason: c.reason } : {}), ...(c.details ? { details: c.details } : {}) };
      return `${src.slice(0, i)}${JSON.stringify(obj)}${src.slice(j + 1)}`;
    };
    ok(String(cp?.resp).includes('{"ok":false'), `รูปคำตอบต้นแบบ: ${String(cp?.resp).slice(0, 160)}`);
    const n0 = await n1(`SELECT count(*)::int n FROM "TripHold" WHERE "tenantId" = $1`, [w.tA]);
    for (const loc of ["th", "en"] as const) {
      const p = await page(w, { who: "sell", loc }); let cur = cases[0]; let hits = 0;
      try {
        await p.setRequestInterception(true);
        p.on("request", (r: Any) => { const h = r.headers() as Record<string, string>; if (h["next-action"] && h["next-action"] === cp?.headers["next-action"]) { hits++; void r.respond({ status: 200, contentType: cp?.ctype || "text/x-component", body: forge(cur) }); } else void r.continue(); });
        await go(p, w, w.dep.B); await byBed(p, "S4"); await p.click(bedSel(await first(w.dep.B, "S4"))); await quoteOk(p);
        const bad: string[] = []; let prev = "";
        for (const c of loc === "th" ? cases : cases.filter((x) => x.code === "BERTH_TAKEN" || x.reason === "CABIN_WHOLE_ONLY" || x.reason === "SEX_REQUIRED" || x.reason === "CABIN_CHANGED")) {
          cur = c;
          await until(() => p.$eval(tid("berth-hold-btn"), (e: Any) => e.disabled) as Promise<boolean>, (v) => v === false, "ปุ่มถือ");
          // คลิกแล้วต้องมีคำขอถือถูกดักจริง (กันคลิกหลุดระหว่างจอเรนเดอร์ใหม่) — ไม่ถึง ⇒ คลิกซ้ำครั้งเดียว
          const h0 = hits; await p.click(tid("berth-hold-btn"));
          if (!(await until(async () => hits, (v) => v > h0, "ส่งคำขอถือ", 8_000).catch(() => null))) { await sleep(500); await p.click(tid("berth-hold-btn")); await until(async () => hits, (v) => v > h0, `ส่งคำขอถือ ${c.reason || c.code}`); }
          if (c.dialog) { await p.waitForSelector(`${tid("berth-share-dialog")}[data-why="${c.dialog}"]`); await p.click(tid("berth-share-cancel")); await sleep(300); continue; }
          const sel = tid("berth-book-error");
          const got = await until(async () => ((await count(p, sel)) ? txt(p, sel) : ""), (v) => v.length > 0 && v !== prev, `ข้อความ ${c.reason || c.code}`); prev = got;
          const want = loc === "th" ? c.th : c.en; const done = loc === "th" ? /ยังไม่ได้ถือ|ไม่ได้ถืออะไร/ : /nothing was held/i;
          if (!got.includes(want) || !done.test(got)) bad.push(`${c.reason || c.code}: ${got.slice(0, 120)}`);
          if (c.reason === "CABIN_CHANGED") { await quoteOk(p); }
        }
        eq(bad, [], `ข้อความ (${loc})`);
        eq((p.__logs as string[]).length, 0, "pageerror");
      } finally { await close(p); }
    }
    eq(await n1(`SELECT count(*)::int n FROM "TripHold" WHERE "tenantId" = $1`, [w.tA]), n0, "ไม่มี hold ใหม่ (คำขอไม่ถึงเซิร์ฟเวอร์)");
  });

  await st("B-12", "ผู้ไม่มีสิทธิ์ขาย (ดูรอบอย่างเดียว) ยิง action ถือแยกเตียงพร้อมเพศตรง ⇒ FORBIDDEN ฐานไม่เปลี่ยน · ผู้ขายยิงคำขอที่เพศชี้เตียงนอกคำขอ ⇒ ปฏิเสธ (INVALID_INPUT) · ผู้ดูอย่างเดียวไม่เห็นกล่องจอง/ปุ่มขายเตียงที่ว่าง", async () => {
    const w = need(); const hc = CAPS.find((c) => /berthSex/.test(c.body)); ok(hc, "ไม่มีคำขอถือที่จับจาก B-4");
    const n0 = await n1(`SELECT count(*)::int n FROM "TripHold" WHERE "tenantId" = $1`, [w.tA]);
    const freeU = (await unitsOf(w.dep.C, w.cab.S4))[1].id;
    const body = (hc as Cap).body.replace(/"idempotencyKey":"[^"]+"/, `"idempotencyKey":"qcb2x${hex(6)}"`).replace(/"unitIds":\["[^"]+"\]/, `"unitIds":["${freeU}"]`).replace(/"berthSex":\[\{"unitId":"[^"]+"/, `"berthSex":[{"unitId":"${freeU}"`);
    const r1 = await replay(hc as Cap, cookieStr(await sess(w, "view")), body); ok(/"FORBIDDEN"/.test(r1.text), `ผู้ดู: ${r1.status} ${r1.text.slice(0, 200)}`);
    const body2 = body.replace(/"berthSex":\[\{"unitId":"[^"]+"/, `"berthSex":[{"unitId":"${(await unitsOf(w.dep.C, w.cab.S4))[0].id}"`);
    const r2 = await replay(hc as Cap, cookieStr(await sess(w, "sell")), body2); ok(/INVALID_INPUT/.test(r2.text), `เพศนอกคำขอ: ${r2.status} ${r2.text.slice(0, 200)}`);
    eq(await n1(`SELECT count(*)::int n FROM "TripHold" WHERE "tenantId" = $1`, [w.tA]), n0, "ไม่มี hold ใหม่");
    const p = await page(w, { who: "view" });
    try { await go(p, w, w.dep.C); await p.click(cabSel("S2")); await p.waitForSelector(tid("berth-holdpanel")); eq([await count(p, tid("berth-sell-free")), await count(p, tid("berth-book"))], [0, 0], "ปุ่มขาย"); } finally { await close(p); }
  });

  await st("B-13", "B7 แผงรอบ (L1.3 b): รอบเตียงแสดง \"ขายได้ที่หน้าร้าน · หน้าจองออนไลน์ยังไม่เปิด\" (ไม่ใช่ป้าย OQ259 เดิม) · ปุ่ม \"เปิดผังเตียง\" ⇒ หน้า berths ของรอบนั้น", async () => {
    const w = need(); const p = await page(w, { who: "sell" });
    try {
      await p.goto(`${BASE}/app/u/${w.slug}/trips/departures?view=trips&dep=${w.dep.A}`, { waitUntil: "networkidle0" }); await p.waitForSelector(tid("trips-dep-openmap"));
      const label = await txt(p, tid("trips-dep-notonsale")); ok(label.includes("ขายได้ที่หน้าร้าน") && !label.includes("รอระบบจองเตียง"), `ป้าย: ${label}`);
      ok(String(await attr(p, tid("trips-dep-openmap"), "href")).endsWith(`/trips/departures/${w.dep.A}/berths`), "ลิงก์");
      await p.click(tid("trips-dep-openmap")); await p.waitForSelector(tid("berth-screen")); eq(await attr(p, tid("berth-screen"), "data-departure"), w.dep.A, "เปิดผังของรอบ");
      eq((p.__logs as string[]).length, 0, "pageerror");
    } finally { await close(p); }
  });

  await st("B-14", "มือถือ 360 (รอบ C · ผู้ดูผู้เดินทาง): แตะห้องที่มีผู้เข้าพัก ⇒ แผง hold ไม่มีปุ่มขายเตียงที่ว่าง · ต่ออายุ/ปล่อยยังมี · ไม่มีช่องเพศ/กล่องแชร์ทั้งหน้า", async () => {
    const w = need(); const p = await page(w, { who: "pax", w: 360 });
    try {
      await go(p, w, w.dep.C); await p.click(cabSel("S4")); await p.waitForSelector(tid("berth-holdpanel"));
      eq([await count(p, tid("berth-sell-free")), await count(p, tid("berth-sexbox")), await count(p, tid("berth-share-dialog")), await count(p, tid("berth-release"))], [0, 0, 0, 1], "มือถือ");
      eq((p.__logs as string[]).length, 0, "pageerror");
    } finally { await close(p); }
  });

  await st("B-15", "M1 ถือทีละห้อง (รอบ E · ผู้ขาย): S2 (ผู้ไม่ระบุเพศ) + S3 (ผู้ไม่ทราบเพศ) แยกเตียงในคำขอเดียว ⇒ กล่องยืนยันห้อง S2 หัวข้อ UNSPECIFIED → ยืนยัน · กล่องห้อง S3 หัวข้อ UNKNOWN_SEX \"ตรวจรายชื่อก่อนยืนยัน\" → ยกเลิก ⇒ ผลกลางทางบอก ถือแล้ว S2 · ยังไม่ได้ถือ S3 · ฐานมี hold ใหม่ห้องเดียว (S2-2) · audit ยืนยันเฉพาะ S2 · จองเลยปิด", async () => {
    const w = need(); const p = await page(w, { who: "sell" });
    const n0 = await holdsN(w.dep.E), u2 = await second(w.dep.E, "S2"), u3 = await second(w.dep.E, "S3");
    try {
      await go(p, w, w.dep.E); await sellFree(p, "S2"); await p.click(bedSel(u2)); await p.click(sexSel(u2, 0));
      await p.click(cabSel("S3")); await p.waitForSelector(`${tid("berth-book-pax")}[data-cabin="S3"][data-mode="BERTH"]`); await p.click(bedSel(u3)); await p.click(sexSel(u3, 0));
      await quoteOk(p); await p.waitForSelector(tid("berth-seq-note")); eq(await p.$eval(tid("berth-booknow-btn"), (e: Any) => e.disabled), true, "จองเลยปิดเมื่อหลายห้องแยกเตียง");
      await p.click(tid("berth-hold-btn"));
      await p.waitForSelector(`${tid("berth-share-dialog")}[data-why="UNSPECIFIED"]`); ok((await dlgTxt(p)).includes("S2") && !(await dlgTxt(p)).includes("S3"), "กล่องแรกต้องเป็นห้อง S2 เท่านั้น");
      await p.click(tid("berth-share-go"));
      await p.waitForSelector(`${tid("berth-share-dialog")}[data-why="UNKNOWN_SEX"]`); const d2 = await dlgTxt(p);
      ok(d2.includes("ตรวจรายชื่อก่อนยืนยัน") && d2.includes("S3") && !d2.includes("S2"), `กล่องที่สอง: ${d2.slice(0, 160)}`);
      eq((await unitsOf(w.dep.E, w.cab.S2))[1].status, "HELD", "S2-2 ถือแล้วก่อนกล่องที่สอง");
      await p.click(tid("berth-share-cancel"));
      await p.waitForSelector(tid("berth-seq-result")); eq([await attr(p, tid("berth-seq-result"), "data-held"), await attr(p, tid("berth-seq-result"), "data-left")], ["S2", "S3"], "ผลกลางทาง");
      ok((await count(p, tid("berth-error"))) === 1 && /ถือแล้ว: S2 · ยังไม่ได้ถือ: S3/.test(await txt(p, tid("berth-error"))), "ป้ายระดับหน้า");
      eq(await holdsN(w.dep.E), n0 + 1, "hold ใหม่ห้องเดียว"); eq((await unitsOf(w.dep.E, w.cab.S3))[1].status, "FREE", "S3-2 ยังว่าง");
      eq((await q<{ c: string }>(`SELECT "after"->>'cabinId' c FROM "AuditLog" WHERE "tenantId" = $1 AND action = 'trips.berth.share_confirmed' AND "after"->>'cabinId' = ANY($2::text[]) AND "after"->>'departureId' = $3`, [w.tA, [w.cab.S2, w.cab.S3], w.dep.E])).map((r) => r.c), [w.cab.S2], "audit ยืนยันเฉพาะ S2");
      eq((p.__logs as string[]).length, 0, "pageerror");
    } finally { await close(p); }
  });

  await st("B-16", "M2 เพศในห้องเดียวกันไม่ตรงกัน (รอบ E S1 ห้องว่าง · ผู้ดูผู้เดินทาง): สองเตียง ชาย + ไม่ระบุ ⇒ ข้อความของจอ \"ห้องแชร์รับเพศเดียวกัน\" · ปุ่มถือปิด · ไม่มีคำขอถือถึงเซิร์ฟเวอร์ · ปุ่มเปลี่ยนเป็นจองทั้งห้อง ⇒ ทั้งห้อง", async () => {
    const w = need(); const caps: Cap[] = []; const p = await page(w, { who: "pax", caps }); const [a, b] = await unitsOf(w.dep.E, w.cab.S1);
    try {
      await go(p, w, w.dep.E); await byBed(p, "S1"); await p.click(bedSel(a.id)); await p.click(bedSel(b.id)); await p.click(sexSel(a.id, 0)); await p.click(sexSel(b.id, 2));
      await p.waitForSelector(`${tid("berth-sex-mismatch")}[data-cabin="S1"]`); ok((await txt(p, tid("berth-sex-mismatch"))).includes("ห้องแชร์รับเพศเดียวกัน"), "ข้อความของจอ");
      await quoteOk(p); await sleep(400); eq(await p.$eval(tid("berth-hold-btn"), (e: Any) => e.disabled), true, "ปุ่มถือปิด");
      eq(caps.filter((c) => /idempotencyKey/.test(c.body)).length, 0, "ไม่มีคำขอถือ");
      await p.click(`${tid("berth-sex-mismatch")} ${tid("berth-to-whole")}`); await p.waitForSelector(`${tid("berth-book-pax")}[data-cabin="S1"][data-mode="WHOLE"]`);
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
